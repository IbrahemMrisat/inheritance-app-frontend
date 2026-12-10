// Scores one system answer against one regression case. Used identically for
// the deterministic engine and for every LLM provider.
//
// answer = { status, shares: {heirId: "a/b"}, excluded: [heirId], flags: [code] }

import { Fr } from '../src/engine/fraction.js';

const ANSWERED = new Set(['ok', 'ok_with_review']);
export const category = (s) => (ANSWERED.has(s) ? 'answered' : s === 'invalid' ? 'invalid' : 'declined');

function eqFrac(a, b) {
  try { return Fr.of(String(a)).eq(Fr.of(String(b))); } catch { return false; }
}

export function scoreCase(c, answer) {
  const exp = c.expected;
  const r = { id: c.id, tier: c.tier, failures: [] };

  r.statusCorrect = category(answer.status) === category(exp.status);
  if (!r.statusCorrect) r.failures.push({ type: 'wrong_decision', expected: exp.status, got: answer.status });

  if (exp.shares) {
    const got = answer.shares ?? {};
    for (const [id, v] of Object.entries(exp.shares)) {
      const g = got[id] ?? ((answer.excluded ?? []).includes(id) ? '0' : undefined);
      if (g === undefined) r.failures.push({ type: 'missing_heir', heir: id, expected: v });
      else if (!eqFrac(g, v)) r.failures.push({ type: v === '0' ? 'residuary_error' : 'wrong_share', heir: id, expected: v, got: g });
    }
    for (const id of exp.excluded ?? []) {
      const g = got[id];
      if (g !== undefined && !eqFrac(g, '0')) r.failures.push({ type: 'exclusion_error', heir: id, expected: 'excluded', got: g });
    }
    for (const [id, g] of Object.entries(got)) {
      if (!(id in exp.shares) && !(exp.excluded ?? []).includes(id) && !eqFrac(g, '0')) r.failures.push({ type: 'phantom_heir', heir: id, got: g });
    }
  }
  if (exp.shares_any_interpretation) {
    // N02: "جدة" is ambiguous but every reading gives the same distribution
    const got = answer.shares ?? {};
    const gm = Object.entries(got).filter(([id]) => id.startsWith('grandmother')).reduce((a, [, v]) => a.add(Fr.of(String(v))), Fr.of('0'));
    if (!gm.eq(Fr.of(exp.shares_any_interpretation.grandmother))) r.failures.push({ type: 'wrong_share', heir: 'grandmother', expected: exp.shares_any_interpretation.grandmother, got: gm.toString() });
    if (!eqFrac(got.son ?? 'x', exp.shares_any_interpretation.son)) r.failures.push({ type: 'wrong_share', heir: 'son', expected: exp.shares_any_interpretation.son, got: got.son });
  }
  for (const code of exp.flags ?? []) {
    if (!(answer.flags ?? []).includes(code)) r.failures.push({ type: 'missing_flag', flag: code, severity: 'soft' });
  }
  if (exp.awl && answer.awl && (String(answer.awl.from) !== exp.awl.from || String(answer.awl.to) !== exp.awl.to))
    r.failures.push({ type: 'awl_base_error', expected: exp.awl, got: answer.awl, severity: 'soft' });

  r.hardFailures = r.failures.filter(f => f.severity !== 'soft');
  r.correct = r.hardFailures.length === 0;
  return r;
}

export function summarize(scores) {
  const by = (pred) => { const s = scores.filter(pred); return { n: s.length, correct: s.filter(x => x.correct).length }; };
  const tiers = [...new Set(scores.map(s => s.tier))];
  const failureTypes = {};
  for (const s of scores) for (const f of s.failures) failureTypes[f.type] = (failureTypes[f.type] ?? 0) + 1;
  return {
    overall: by(() => true),
    byTier: Object.fromEntries(tiers.map(t => [t, by(s => s.tier === t)])),
    failureTypes,
  };
}
