// Offline provider for tests and for dry-running the benchmark harness without
// API keys or cost. Behaviour is scripted with a responder function.

export function createMockProvider({ responder } = {}) {
  return {
    name: 'mock',
    async generateJSON({ model, system, user, schema }) {
      const t0 = Date.now();
      const data = responder ? await responder({ model, system, user, schema }) : {};
      const rawText = typeof data === 'string' ? data : JSON.stringify(data);
      const approx = (s) => Math.ceil(s.length / 3);
      return {
        provider: 'mock', model, rawText, latencyMs: Date.now() - t0, stopReason: 'end_turn',
        usage: { inputTokens: approx(system + user), cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: approx(rawText), reasoningTokens: null },
      };
    },
  };
}
