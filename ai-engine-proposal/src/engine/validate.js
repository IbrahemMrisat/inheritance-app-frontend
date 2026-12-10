// Independent post-calculation checks. These re-derive invariants from the
// result object only, so a bug in one engine branch is caught here instead of
// reaching the user. Also compares an LLM's independent answer to the engine.

import { Fr, ZERO, ONE, sum } from './fraction.js';

export function validateResult(result, inputCanonical) {
  const problems = [];
  if (result.status === 'invalid' || result.status === 'unsupported') return { ok: true, problems };

  const heirs = result.heirs;
  const ids = new Set(heirs.map(h => h.id));
  for (const h of inputCanonical) if (!ids.has(h.id)) problems.push(`heir ${h.id} missing from result`);

  const resolved = heirs.filter(h => h.share !== null);
  const unresolved = heirs.filter(h => h.share === null);
  for (const h of resolved) {
    const s = Fr.of(h.share);
    if (s.cmp(ZERO) < 0 || s.cmp(ONE) > 0) problems.push(`${h.id} share out of range: ${h.share}`);
    if (h.status === 'excluded' && !s.isZero()) problems.push(`${h.id} excluded but has share ${h.share}`);
    if (!Fr.of(h.perHead).mul(h.count).eq(s)) problems.push(`${h.id} per-head × count ≠ class share`);
  }
  if (!unresolved.length) {
    const total = sum(resolved.map(h => Fr.of(h.share))).add(Fr.of(result.baytAlMal));
    if (!total.eq(ONE)) problems.push(`shares sum to ${total}, expected 1`);
    const siham = resolved.reduce((a, h) => a + h.siham, 0);
    const expectedSiham = Number(ONE.sub(Fr.of(result.baytAlMal)).mul(BigInt(result.finalBase)).n);
    if (siham !== expectedSiham) problems.push(`siham sum ${siham} ≠ ${expectedSiham}`);
  }
  for (const h of resolved) {
    if ((h.id === 'husband' || h.id === 'wife') && /radd/.test(h.basis ?? '') && !result.flags.some(f => f.code === 'SCHOOL_VARIANT_SPOUSE_RADD'))
      problems.push('spouse received radd without the school-variant flag');
  }
  if (result.awl && result.heirs.some(h => h.basis === 'asaba' && h.share !== '0')) problems.push('residuary received a share in an awl case');
  return { ok: problems.length === 0, problems };
}

// Compare an independent (blind) LLM analysis with the engine, heir by heir.
// The LLM never sees the engine's answer, so agreement is real corroboration and
// disagreement is a signal to route the case to human review.
export function compareWithEngine(engineResult, llmShares, llmExcluded = []) {
  const diffs = [];
  for (const h of engineResult.heirs) {
    if (h.share === null) continue;
    const llm = llmShares[h.id];
    const engineShare = Fr.of(h.share);
    if (llm === undefined) {
      if (!engineShare.isZero() && !llmExcluded.includes(h.id)) diffs.push({ id: h.id, engine: h.share, llm: 'missing' });
      else if (engineShare.isZero() === false) diffs.push({ id: h.id, engine: h.share, llm: 'excluded' });
      continue;
    }
    let llmFr;
    try { llmFr = Fr.of(String(llm)); } catch { diffs.push({ id: h.id, engine: h.share, llm: String(llm) }); continue; }
    if (!llmFr.eq(engineShare)) diffs.push({ id: h.id, engine: h.share, llm: llmFr.toString() });
  }
  for (const id of Object.keys(llmShares)) if (!engineResult.heirs.some(h => h.id === id)) diffs.push({ id, engine: 'not_an_heir_in_input', llm: String(llmShares[id]) });
  return { agree: diffs.length === 0, diffs };
}
