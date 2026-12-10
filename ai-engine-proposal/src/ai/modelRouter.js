// Complexity-based routing. Complexity is computed DETERMINISTICALLY from the
// engine's own result (which rules fired, flags, ambiguity), not by asking a
// model to rate itself. Model choices per task come from configuration.

const DEFAULTS = {
  // task:            [provider, model, effort]
  classify_relation:  ['anthropic', 'claude-haiku-5-5', 'low'],
  explain_simple:     ['anthropic', 'claude-haiku-5-5', 'low'],
  explain_complex:    ['anthropic', 'claude-sonnet-5-5', 'medium'],
  independent_review: ['anthropic', 'claude-opus-5-5', 'high'],
};

export function taskConfig(task, env = process.env) {
  const up = task.toUpperCase();
  const [p, m, e] = DEFAULTS[task];
  return {
    provider: env[`AI_${up}_PROVIDER`] ?? env.AI_PROVIDER ?? p,
    model: env[`AI_${up}_MODEL`] ?? (env[`AI_${up}_PROVIDER`] || env.AI_PROVIDER ? env.AI_MODEL : undefined) ?? m,
    effort: env[`AI_${up}_EFFORT`] ?? e,
  };
}

const COMPLEX_RULES = new Set([
  'AWL', 'RADD', 'RADD_ON_SPOUSE', 'UMARIYYATAN', 'MOTHER_WITH_GRANDFATHER', 'TAKMILA_SONS_DAUGHTER', 'TAKMILA_PATERNAL_SISTER',
  'ASABA_MAALGHAYR', 'HAJB_SIBLINGS_BY_GRANDFATHER', 'HAJB_SONS_DAUGHTER_BY_TWO_DAUGHTERS', 'HAJB_PATERNAL_SISTER_BY_TWO_FULL',
  'MUSHTARAKA_HANAFI', 'AKDARIYYA_NOT_APPLICABLE', 'DHAWU_ARHAM', 'BAYT_AL_MAL', 'FATHER_FARD_AND_ASABA', 'ASABA_NO_RESIDUE',
]);

/** Returns { level: 'simple'|'intermediate'|'complex', reasons: [] } */
export function assessComplexity(result) {
  const reasons = [];
  const fired = result.rulesApplied ?? [];
  const special = fired.filter(r => COMPLEX_RULES.has(r));
  if (special.length) reasons.push(...special.map(r => `rule:${r}`));
  for (const f of result.flags ?? []) if (f.severity !== 'info' || f.code.startsWith('SCHOOL_VARIANT') || f.code.startsWith('NAMED_CASE')) reasons.push(`flag:${f.code}`);
  const heirTypes = (result.heirs ?? []).length;
  if (heirTypes >= 5) reasons.push(`heir_types:${heirTypes}`);
  if ((result.assumptions ?? []).length) reasons.push('ambiguity_resolved_by_enumeration');

  const level = reasons.some(r => r.startsWith('flag:') || ['rule:AWL', 'rule:RADD_ON_SPOUSE', 'rule:DHAWU_ARHAM', 'rule:MUSHTARAKA_HANAFI'].includes(r)) || reasons.length >= 3
    ? 'complex' : reasons.length ? 'intermediate' : 'simple';
  return { level, reasons };
}

/** Which AI calls a case needs. The engine always runs; AI only explains / cross-checks. */
export function plan(result, env = process.env) {
  const { level, reasons } = assessComplexity(result);
  const crossCheck = env.AI_INDEPENDENT_REVIEW ?? 'complex'; // never | complex | always
  return {
    complexity: level,
    reasons,
    explain: taskConfig(level === 'simple' ? 'explain_simple' : 'explain_complex', env),
    independentReview: crossCheck === 'always' || (crossCheck === 'complex' && level === 'complex') ? taskConfig('independent_review', env) : null,
  };
}
