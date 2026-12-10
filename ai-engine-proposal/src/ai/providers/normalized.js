// Normalized provider contract.
//
// Every provider exposes:
//   name: string
//   generateJSON({ model, system, user, schema, schemaName, maxTokens, effort }) ->
//     { provider, model, rawText, latencyMs, stopReason,
//       usage: { inputTokens, cachedInputTokens, cacheWriteTokens, outputTokens, reasoningTokens } }
//
// `inputTokens` is UNCACHED input only (Anthropic semantics); providers that
// report total input subtract the cached part so cost math is uniform.
// `effort` is one of 'low' | 'medium' | 'high' and is mapped per provider.

export class ProviderError extends Error {
  constructor(provider, kind, message, cause) {
    super(`[${provider}:${kind}] ${message}`);
    this.provider = provider;
    this.kind = kind; // config | auth | rate_limit | bad_request | api | network | refusal | truncated | invalid_json | schema
    this.cause = cause;
    this.retryable = kind === 'rate_limit' || kind === 'network' || kind === 'api' || kind === 'invalid_json';
  }
}
