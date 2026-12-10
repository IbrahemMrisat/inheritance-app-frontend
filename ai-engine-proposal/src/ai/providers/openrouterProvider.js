// OpenRouter: OpenAI-compatible gateway to many models.
// Privacy defaults: deny providers that may train on prompts, and request
// zero-data-retention endpoints. Free (`:free`) endpoints often cannot satisfy
// these, so requests to them will fail closed instead of leaking case data.
// Set OPENROUTER_ALLOW_DATA_COLLECTION=true only for synthetic test data.
import OpenAI from 'openai';
import { ProviderError } from './normalized.js';

export function createOpenRouterProvider({ apiKey = process.env.OPENROUTER_API_KEY } = {}) {
  if (!apiKey) throw new ProviderError('openrouter', 'config', 'OPENROUTER_API_KEY is not set');
  const client = new OpenAI({ apiKey, baseURL: 'https://openrouter.ai/api/v1', maxRetries: 2, timeout: 180_000 });
  const allowCollection = process.env.OPENROUTER_ALLOW_DATA_COLLECTION === 'true';

  return {
    name: 'openrouter',
    async generateJSON({ model, system, user, schema, schemaName = 'result', maxTokens = 16000, effort = 'medium' }) {
      const t0 = Date.now();
      let resp;
      try {
        resp = await client.chat.completions.create({
          model,
          max_tokens: maxTokens,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } },
          reasoning: { effort },
          provider: allowCollection
            ? { require_parameters: true }
            : { require_parameters: true, data_collection: 'deny', zdr: true },
        });
      } catch (err) {
        const kind = err instanceof OpenAI.RateLimitError ? 'rate_limit' : err instanceof OpenAI.AuthenticationError ? 'auth'
          : err instanceof OpenAI.BadRequestError ? 'bad_request' : err instanceof OpenAI.APIError ? 'api' : 'network';
        throw new ProviderError('openrouter', kind, err.message, err);
      }
      const latencyMs = Date.now() - t0;
      const choice = resp.choices?.[0];
      if (choice?.finish_reason === 'length') throw new ProviderError('openrouter', 'truncated', 'length');
      const u = resp.usage ?? {};
      const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
      return {
        provider: 'openrouter', model: resp.model ?? model, rawText: choice?.message?.content ?? '', latencyMs, stopReason: choice?.finish_reason ?? null,
        usage: {
          inputTokens: (u.prompt_tokens ?? 0) - cached,
          cachedInputTokens: cached,
          cacheWriteTokens: 0,
          outputTokens: u.completion_tokens ?? 0,
          reasoningTokens: u.completion_tokens_details?.reasoning_tokens ?? null,
          reportedCostUsd: u.cost ?? null,
        },
      };
    },
  };
}
