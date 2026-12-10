// Orchestrates one inheritance case:
//   1. deterministic input validation + relation resolution        (code)
//   2. LLM classification ONLY for unrecognized relation strings   (cheap model)
//   3. calculation + independent validation                        (code, authoritative)
//   4. rule-anchored reference retrieval                           (code)
//   5. explanation of the verified result                          (model chosen by complexity)
//   6. blind second opinion for complex cases                      (different, stronger model)
//   7. final backend checks, then a response the current frontend already understands
//
// AI_PROVIDER=none runs steps 1, 3, 4, 7 only (zero AI cost).

import { runDeterministic } from './engine/pipeline.js';
import { compareWithEngine } from './engine/validate.js';
import { label } from './engine/heirs.js';
import { RULES } from './engine/rules.js';
import { plan, taskConfig } from './ai/modelRouter.js';
import { relationClassificationPrompt } from './ai/prompts/relationClassification.js';
import { inheritanceAnalysisPrompt } from './ai/prompts/inheritanceAnalysis.js';
import { inheritanceExplanationPrompt } from './ai/prompts/inheritanceExplanation.js';
import { checkExplanation } from './ai/explanationCheck.js';
import { passagesForRules, citations, loadIndex } from './retrieval/referenceIndex.js';

// The AI SDKs are loaded only when AI is enabled, so AI_PROVIDER=none needs no
// API keys, no network access and none of the provider npm packages.
const generateJSON = async (...a) => (await import('./ai/aiService.js')).generateJSON(...a);

export async function analyzeCase(raw, { env = process.env, index = loadIndex(), log = () => {} } = {}) {
  const aiOff = env.AI_PROVIDER === 'none';
  const ai = []; // telemetry for every model call
  const track = (task, r) => ai.push({ task, provider: r.provider, model: r.model, latencyMs: r.latencyMs, usage: r.usage, costUsd: r.costUsd });

  // 1-2. resolve relations (LLM only for strings the table does not know)
  let det = runDeterministic(raw);
  if (det.status === 'needs_ai_classification') {
    if (aiOff) return respond(raw, { ...det, status: 'needs_clarification' }, { ai });
    const cfg = taskConfig('classify_relation', env);
    try {
      const r = await generateJSON({ ...cfg, prompt: relationClassificationPrompt, input: { items: det.unknown } });
      track('classify_relation', r);
      const overrides = {};
      for (const it of r.data.items) if (it.heir_id !== 'unknown' && it.heir_id !== 'not_a_relative' && it.confidence !== 'low') overrides[it.row] = it.heir_id;
      det = runDeterministic(raw, { resolvedOverrides: overrides });
      if (det.status === 'needs_ai_classification') return respond(raw, { ...det, status: 'needs_clarification' }, { ai });
    } catch (err) {
      log('classify_relation failed', err.message);
      return respond(raw, { ...det, status: 'needs_clarification' }, { ai, errors: [err.message] });
    }
  }
  if (['needs_clarification', 'invalid', 'unsupported', 'validation_failed'].includes(det.status)) return respond(raw, det, { ai });

  // 4. references for exactly the rules that fired
  const refs = passagesForRules(det.rulesApplied, index);
  const cites = citations(det.rulesApplied, index);
  const route = plan(det, env);

  // 5. explanation (never allowed to change numbers)
  let explanation = null;
  if (!aiOff) {
    try {
      const r = await generateJSON({ ...route.explain, prompt: inheritanceExplanationPrompt, input: { result: det, references: refs.passages } });
      track('explain', r);
      const chk = checkExplanation(r.data, det);
      if (chk.ok) explanation = { ...r.data, source: 'llm', model: r.model };
      else log('explanation rejected', chk);
    } catch (err) { log('explain failed', err.message); }
  }
  if (!explanation) explanation = traceExplanation(det);

  // 6. blind independent review for complex cases, by a different model
  let review = null;
  if (!aiOff && route.independentReview) {
    const rc = route.independentReview;
    if (rc.provider === route.explain.provider && rc.model === route.explain.model) {
      review = { status: 'skipped', reason: 'review model must differ from explanation model' };
    } else {
      try {
        const r = await generateJSON({ ...rc, prompt: inheritanceAnalysisPrompt, input: { heirs: raw.heirs, notes: raw.notes, references: refs.passages } });
        track('independent_review', r);
        const llmShares = {}; const llmExcluded = [];
        for (const h of r.data.heirs) h.excluded ? llmExcluded.push(h.heir_id) : (llmShares[h.heir_id] = h.class_share);
        const cmp = compareWithEngine(det, llmShares, llmExcluded);
        review = { status: cmp.agree ? 'agrees' : 'disagrees', model: r.model, decision: r.data.decision, diffs: cmp.diffs };
        if (!cmp.agree || r.data.decision !== 'answered') {
          det.flags.push({ code: 'INDEPENDENT_REVIEW_DISAGREES', severity: 'review', message_ar: 'المراجعة المستقلة بنموذج آخر لم تتطابق مع الحساب؛ يُنصح بعرض المسألة على متخصص' });
          if (det.status === 'ok') det.status = 'ok_with_review';
        }
      } catch (err) {
        review = { status: 'unavailable', error: err.message };
      }
    }
  }

  // 7. final backend check
  if (!det.validation.ok) det.status = 'validation_failed';
  if (refs.missing.length) det.flags.push({ code: 'REFERENCES_NOT_ANCHORED', severity: 'info', message_ar: `لم تُربط بعد بصفحات المرجع: ${refs.missing.join('، ')}` });

  return respond(raw, det, { ai, explanation, review, citations: cites, route });
}

function traceExplanation(det) {
  return {
    source: 'engine_trace',
    summary_ar: det.heirs.filter(h => h.status === 'inherits').map(h => `${h.label}${h.count > 1 ? ` (${h.count})` : ''}: ${h.share}`).join('، '),
    steps: det.trace.filter(t => t.ruleId).map(t => ({ rule_id: t.ruleId, text_ar: t.text_ar })),
    caveats_ar: det.flags.map(f => f.message_ar),
  };
}

// Response = legacy fields the current CaseDetail.tsx renders + a richer `analysis` object.
function respond(raw, det, { ai = [], explanation = null, review = null, citations = null, route = null, errors = [] }) {
  const heirs = det.status === 'validation_failed' ? [] : det.heirs ?? [];
  const legacy = {
    shares: heirs.map(h => ({
      relation: h.count > 1 ? `${h.label} (${h.count})` : h.label,
      fraction: h.share ?? '—',
      percent: h.percent == null ? '—' : `${h.percent}%`,
    })),
    // The old frontend shows only shares/basis/calculation_details, so any
    // warning that changes how the result may be used goes into `basis`.
    basis: [warningMessage(det), explanation?.summary_ar ?? statusMessage(det)].filter(Boolean).join('\n'),
    calculation_details: explanation ? explanation.steps.map(s => `• ${s.text_ar}`).join('\n') : '',
  };
  return {
    ...legacy,
    analysis: {
      status: det.status,
      school: 'hanafi',
      heirs,
      asl: det.asl, awl: det.awl, radd: det.radd, finalBase: det.finalBase, baytAlMal: det.baytAlMal,
      assumptions: det.assumptions ?? [],
      flags: det.flags ?? [],
      ambiguous: det.ambiguous ?? null,
      alternatives: det.alternatives ?? null,
      errors: [...(det.errors ?? []), ...errors],
      rules: (det.rulesApplied ?? []).map(id => ({ id, title_ar: RULES[id].title_ar })),
      citations,
      explanation,
      independentReview: review,
      routing: route ? { complexity: route.complexity, reasons: route.reasons } : null,
      aiUsage: ai,
      aiCostUsd: ai.some(a => a.costUsd == null) ? null : ai.reduce((s, a) => s + a.costUsd, 0),
    },
  };
}

function warningMessage(det) {
  if (!['needs_review', 'ok_with_review'].includes(det.status)) return '';
  const msgs = (det.flags ?? []).filter(f => f.severity === 'blocker' || f.severity === 'review').map(f => f.message_ar);
  const head = det.status === 'needs_review'
    ? '⚠ نتيجة مبدئية لا يُعتمد عليها قبل مراجعة متخصص:'
    : '⚠ يُنصح بمراجعة متخصص:';
  return [head, ...msgs.map(m => `• ${m}`)].join('\n');
}

function statusMessage(det) {
  switch (det.status) {
    case 'needs_clarification': return `يرجى توضيح صلة القرابة: ${(det.ambiguous ?? det.unknown ?? []).map(a => `«${a.text}»`).join('، ')}`;
    case 'invalid': return (det.errors ?? []).join('؛ ');
    case 'unsupported': return 'تحتوي المسألة على ورثة لا يدعمهم الحساب الآلي حالياً؛ يرجى مراجعة متخصص.';
    case 'validation_failed': return 'تعذّر التحقق من صحة النتيجة؛ لم تُعرض أنصبة.';
    default: return '';
  }
}

export { label };
