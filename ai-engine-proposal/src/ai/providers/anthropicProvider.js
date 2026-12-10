import Anthropic from '@anthropic-ai/sdk';
import { ProviderError } from './normalized.js';

// Claude models whose refusals can be rescued server-side by another model.
const FALLBACK_MODELS = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5-[12])$/;

export function createAnthropicProvider({ apiKey = process.env.ANTHROPIC_API_KEY, timeoutMs = 120_000 } = {}) {
  if (!apiKey) throw new ProviderError('anthropic', 'config', 'ANTHROPIC_API_KEY is not set');
  const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 2 });

  return {
    name: 'anthropic',
    async generateJSON({ model, system, user, schema, maxTokens = 16000, effort = 'medium' }) {
      const t0 = Date.now();
      const params = {
        model,
        max_tokens: maxTokens,
        // The system prompt is long and identical across requests: cache it.
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: user }],
        output_config: { effort, format: { type: 'json_schema', schema } },
      };
      let resp;
      try {
        resp = FALLBACK_MODELS.test(model)
          ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
          : await client.messages.create(params);
      } catch (err) {
        if (err instanceof Anthropic.RateLimitError) throw new ProviderError('anthropic', 'rate_limit', err.message, err);
        if (err instanceof Anthropic.AuthenticationError) throw new ProviderError('anthropic', 'auth', err.message, err);
        if (err instanceof Anthropic.BadRequestError) throw new ProviderError('anthropic', 'bad_request', err.message, err);
        if (err instanceof Anthropic.APIError) throw new ProviderError('anthropic', 'api', `${err.status} ${err.message}`, err);
        throw new ProviderError('anthropic', 'network', err.message, err);
      }
      const latencyMs = Date.now() - t0;
      if (resp.stop_reason === 'refusal') throw new ProviderError('anthropic', 'refusal', resp.stop_details?.explanation ?? 'refused');
      if (resp.stop_reason === 'max_tokens') throw new ProviderError('anthropic', 'truncated', 'max_tokens reached');
      const text = resp.content.filter(b => b.type === 'text').map(b => b.text).join('');
      const u = resp.usage;
      return {
        provider: 'anthropic', model: resp.model, rawText: text, latencyMs, stopReason: resp.stop_reason,
        usage: {
          inputTokens: u.input_tokens,
          cachedInputTokens: u.cache_read_input_tokens ?? 0,
          cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
          outputTokens: u.output_tokens,
          reasoningTokens: u.output_tokens_details?.thinking_tokens ?? null,
        },
      };
    },
  };
}
