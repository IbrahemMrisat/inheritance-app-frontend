// Deterministic guard on LLM explanations: any fraction the explanation states
// must be one the engine produced (shares, per-head shares, standard furud,
// bases). Otherwise the explanation is discarded and the plain engine trace is
// shown instead.

import { Fr } from '../engine/fraction.js';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toLatin = (s) => s.replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d)).replace(/[⁄∕]/g, '/');

export function checkExplanation(expl, result) {
  const allowed = new Set(['1/2', '1/4', '1/8', '2/3', '1/3', '1/6', '1', '0']);
  for (const h of result.heirs) { if (h.share) allowed.add(norm(h.share)); if (h.perHead) allowed.add(norm(h.perHead)); }
  for (const t of result.trace) for (const m of toLatin(t.text_ar).matchAll(/(\d+)\s*\/\s*(\d+)/g)) allowed.add(norm(`${m[1]}/${m[2]}`));
  const text = toLatin([expl.summary_ar, ...expl.steps.map(s => s.text_ar), ...expl.caveats_ar].join('\n'));
  const bad = [];
  for (const m of text.matchAll(/(\d+)\s*\/\s*(\d+)/g)) {
    const f = norm(`${m[1]}/${m[2]}`);
    if (f && !allowed.has(f)) bad.push(m[0]);
  }
  const unknownRules = expl.steps.filter(s => !result.rulesApplied.includes(s.rule_id)).map(s => s.rule_id);
  return { ok: bad.length === 0 && unknownRules.length === 0, unexpectedFractions: [...new Set(bad)], unknownRules };
}

function norm(s) { try { return Fr.of(s).toString(); } catch { return null; } }
