// Provider-independent entry point. The rest of the backend calls ONLY this.
// Provider and model are configuration, never code:
//   AI_PROVIDER=anthropic AI_MODEL=claude-sonnet-5-5
// Per-task overrides (see modelRouter.js): AI_<TASK>_PROVIDER / AI_<TASK>_MODEL

import { createAnthropicProvider } from './providers/anthropicProvider.js';
import { createGeminiProvider } from './providers/geminiProvider.js';
import { createOpenAIProvider } from './providers/openaiProvider.js';
import { createOpenRouterProvider } from './providers/openrouterProvider.js';
import { createMockProvider } from './providers/mockProvider.js';
import { ProviderError } from './providers/normalized.js';
import { checkSchema } from './schemaCheck.js';
import { costUsd } from './pricing.js';

const FACTORIES = {
  anthropic: createAnthropicProvider,
  gemini: createGeminiProvider,
  openai: createOpenAIProvider,
  openrouter: createOpenRouterProvider,
  mock: createMockProvider,
};

const cache = new Map();
/** Register a ready-made provider instance (tests, custom gateways). */
export function registerProvider(name, instance) { cache.set(name + '{}', instance); }

export function getProvider(name, opts) {
  const key = name + JSON.stringify(opts ?? {});
  if (!cache.has(key)) {
    const f = FACTORIES[name];
    if (!f) throw new Error(`Unknown AI provider "${name}". Valid: ${Object.keys(FACTORIES).join(', ')}`);
    cache.set(key, f(opts));
  }
  return cache.get(key);
}

/**
 * Run one structured-output call and return parsed, schema-checked JSON with
 * normalized usage and cost. Retries once on invalid JSON / schema mismatch.
 */
export async function generateJSON({ provider, model, prompt, input, effort, maxTokens, providerOptions }) {
  const p = getProvider(provider, providerOptions);
  const { system, user, schema, schemaName } = prompt.build(input);
  let lastErr;
  const attempts = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    let out;
    try {
      out = await p.generateJSON({ model, system, user, schema, schemaName, effort, maxTokens });
    } catch (err) {
      lastErr = err;
      if (err instanceof ProviderError && err.retryable && attempt < 2) continue;
      throw err;
    }
    const cost = costUsd(out.model ?? model, out.usage);
    attempts.push({ latencyMs: out.latencyMs, usage: out.usage, cost });
    let data;
    try { data = JSON.parse(out.rawText); }
    catch { lastErr = new ProviderError(provider, 'invalid_json', out.rawText.slice(0, 200)); continue; }
    const errs = checkSchema(data, schema);
    if (errs.length) { lastErr = new ProviderError(provider, 'schema', errs.slice(0, 5).join('; ')); continue; }
    return { data, provider, model: out.model ?? model, attempts, ...sumAttempts(attempts) };
  }
  lastErr.attempts = attempts;
  throw lastErr;
}

function sumAttempts(attempts) {
  const s = { latencyMs: 0, usage: { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0 }, costUsd: 0 };
  for (const a of attempts) {
    s.latencyMs += a.latencyMs;
    for (const k of Object.keys(s.usage)) s.usage[k] += a.usage[k] ?? 0;
    s.costUsd = s.costUsd === null || a.cost === null ? null : s.costUsd + a.cost;
  }
  return s;
}
