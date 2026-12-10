import { GoogleGenAI } from '@google/genai';
import { ProviderError } from './normalized.js';

const LEVEL = { low: 'LOW', medium: 'MEDIUM', high: 'HIGH' };

export function createGeminiProvider({ apiKey = process.env.GEMINI_API_KEY } = {}) {
  if (!apiKey) throw new ProviderError('gemini', 'config', 'GEMINI_API_KEY is not set');
  const ai = new GoogleGenAI({ apiKey });

  return {
    name: 'gemini',
    async generateJSON({ model, system, user, schema, maxTokens = 16000, effort = 'medium' }) {
      const t0 = Date.now();
      let resp;
      try {
        resp = await ai.models.generateContent({
          model,
          contents: user,
          config: {
            systemInstruction: system,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            maxOutputTokens: maxTokens,
            // Older Gemini models take thinkingBudget instead; set GEMINI_THINKING=off to omit.
            ...(process.env.GEMINI_THINKING === 'off' ? {} : { thinkingConfig: { thinkingLevel: LEVEL[effort] ?? 'MEDIUM' } }),
          },
        });
      } catch (err) {
        const status = err?.status ?? err?.code;
        const kind = status === 429 ? 'rate_limit' : status === 401 || status === 403 ? 'auth' : status === 400 ? 'bad_request' : status ? 'api' : 'network';
        throw new ProviderError('gemini', kind, err.message, err);
      }
      const latencyMs = Date.now() - t0;
      const finish = resp.candidates?.[0]?.finishReason;
      if (finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT') throw new ProviderError('gemini', 'refusal', finish);
      if (finish === 'MAX_TOKENS') throw new ProviderError('gemini', 'truncated', 'MAX_TOKENS');
      const u = resp.usageMetadata ?? {};
      const cached = u.cachedContentTokenCount ?? 0;
      return {
        provider: 'gemini', model, rawText: resp.text ?? '', latencyMs, stopReason: finish ?? null,
        usage: {
          inputTokens: (u.promptTokenCount ?? 0) - cached,
          cachedInputTokens: cached,
          cacheWriteTokens: 0,
          // Gemini bills thinking tokens as output; candidatesTokenCount excludes them.
          outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
          reasoningTokens: u.thoughtsTokenCount ?? null,
        },
      };
    },
  };
}
