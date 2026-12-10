// Convert system outputs (engine or LLM) to the common scored answer shape.

export function engineAnswer(out) {
  const shares = {};
  const excluded = [];
  for (const h of out.heirs ?? []) {
    if (h.status === 'excluded') excluded.push(h.id);
    else if (h.share !== null) shares[h.id] = h.share;
  }
  return { status: out.status, shares, excluded, flags: (out.flags ?? []).map(f => f.code), awl: out.awl ?? null };
}

// LLM structured analysis (see src/ai/prompts/inheritanceAnalysis.js schema).
export function llmAnswer(a) {
  if (!a) return { status: 'error', shares: {}, excluded: [], flags: [] };
  const shares = {};
  const excluded = [];
  for (const h of a.heirs ?? []) {
    if (h.excluded) excluded.push(h.heir_id);
    else shares[h.heir_id] = h.class_share;
  }
  const status = { answered: 'ok', needs_clarification: 'needs_clarification', needs_review: 'needs_review', unsupported: 'unsupported', invalid: 'invalid' }[a.decision] ?? 'error';
  return { status, shares, excluded, flags: a.flags ?? [], awl: a.awl?.applied ? { from: a.awl.from_base, to: a.awl.to_base } : null };
}
