// USD per 1M tokens. `verified` = taken from the provider's own documentation.
// Unverified rows come from third-party aggregators (Dec 2026) and MUST be
// checked against the provider's pricing page before using them for budgeting.
// Add rows for whatever models you benchmark; unpriced models report cost: null.

export const PRICING = {
  // Anthropic (verified against Anthropic's model table, cached 2026-11-03)
  'claude-opus-5-5':   { input: 4.00, output: 20.00, cacheRead: 0.20, cacheWrite: 5.00, verified: true },
  'claude-sonnet-5-5': { input: 2.00, output: 10.00, cacheRead: 0.10, cacheWrite: 2.50, verified: true },
  'claude-haiku-5-5':  { input: 0.10, output: 0.50,  cacheRead: null, cacheWrite: null, verified: true, note: 'prompts <=100K tokens; cache rates not listed - priced at input rate' },
  'claude-fable-5-2':  { input: 8.00, output: 40.00, cacheRead: 0.20, cacheWrite: 10.00, verified: true },

  // Google Gemini (UNVERIFIED - third-party sources disagree; check ai.google.dev/gemini-api/docs/pricing)
  'gemini-3.1-pro':        { input: 2.00, output: 12.00, cacheRead: null, cacheWrite: null, verified: false, note: '<=200K prompt; $4/$18 above' },
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.50,  cacheRead: null, cacheWrite: null, verified: false },

  // OpenAI (UNVERIFIED - third-party aggregators; check developers.openai.com/api/docs/pricing)
  'gpt-5-mini': { input: 0.25, output: 2.00, cacheRead: null, cacheWrite: null, verified: false },
  'gpt-5-nano': { input: 0.05, output: 0.40, cacheRead: 0.005, cacheWrite: null, verified: false },

  // Open-weight via OpenRouter/hosts (UNVERIFIED, prices vary by upstream host)
  'deepseek/deepseek-v4-flash': { input: 0.14, output: 0.28, cacheRead: null, cacheWrite: null, verified: false },
};

export function costUsd(model, usage) {
  if (usage?.reportedCostUsd != null) return usage.reportedCostUsd;
  const key = Object.keys(PRICING).find(k => model === k || model?.startsWith(k));
  const p = key && PRICING[key];
  if (!p) return null;
  const M = 1e6;
  return (
    usage.inputTokens * p.input +
    usage.cachedInputTokens * (p.cacheRead ?? p.input) +
    (usage.cacheWriteTokens ?? 0) * (p.cacheWrite ?? p.input) +
    usage.outputTokens * p.output
  ) / M;
}
