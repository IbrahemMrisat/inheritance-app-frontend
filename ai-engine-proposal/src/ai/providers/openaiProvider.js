// OpenAI via the Responses API. (The Assistants API the current backend used
// was shut down by OpenAI on 2026-08-26; Responses is its replacement.)
import OpenAI from 'openai';
import { ProviderError } from './normalized.js';

export function createOpenAIProvider({ apiKey = process.env.OPENAI_API_KEY, reasoning = process.env.OPENAI_REASONING !== 'off' } = {}) {
  if (!apiKey) throw new ProviderError('openai', 'config', 'OPENAI_API_KEY is not set');
  const client = new OpenAI({ apiKey, maxRetries: 2, timeout: 120_000 });

  return {
    name: 'openai',
    async generateJSON({ model, system, user, schema, schemaName = 'result', maxTokens = 16000, effort = 'medium' }) {
      const t0 = Date.now();
      let resp;
      try {
        resp = await client.responses.create({
          model,
          instructions: system,
          input: user,
          max_output_tokens: maxTokens,
          ...(reasoning ? { reasoning: { effort } } : {}),
          text: { format: { type: 'json_schema', name: schemaName, schema, strict: true } },
          store: false,
        });
      } catch (err) {
        const kind = err instanceof OpenAI.RateLimitError ? 'rate_limit' : err instanceof OpenAI.AuthenticationError ? 'auth'
          : err instanceof OpenAI.BadRequestError ? 'bad_request' : err instanceof OpenAI.APIError ? 'api' : 'network';
        throw new ProviderError('openai', kind, err.message, err);
      }
      const latencyMs = Date.now() - t0;
      if (resp.status === 'incomplete') throw new ProviderError('openai', 'truncated', resp.incomplete_details?.reason ?? 'incomplete');
      const u = resp.usage ?? {};
      const cached = u.input_tokens_details?.cached_tokens ?? 0;
      return {
        provider: 'openai', model: resp.model, rawText: resp.output_text ?? '', latencyMs, stopReason: resp.status,
        usage: {
          inputTokens: (u.input_tokens ?? 0) - cached,
          cachedInputTokens: cached,
          cacheWriteTokens: 0,
          outputTokens: u.output_tokens ?? 0,
          reasoningTokens: u.output_tokens_details?.reasoning_tokens ?? null,
        },
      };
    },
  };
}
