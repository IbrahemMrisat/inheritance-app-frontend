// Deterministic case preparation: relation resolution, ambiguity enumeration,
// notes screening, calculation and validation. No LLM involved here.

import { resolveRelation, screenNotes } from './relations.js';
import { calculate } from './faraid.js';
import { validateResult } from './validate.js';
import { label } from './heirs.js';

const MAX_INTERPRETATIONS = 27;

export function prepareInput(raw) {
  const rows = (raw.heirs ?? []).map((h, i) => ({ row: i, text: h.relation ?? h.id, count: h.count ?? 1, ...resolveRelation(h.relation ?? h.id) }));
  return {
    rows,
    unknown: rows.filter(r => r.status === 'unknown'),
    ambiguous: rows.filter(r => r.status === 'ambiguous'),
    noteFlags: screenNotes(raw.notes),
  };
}

function combos(rows) {
  let out = [[]];
  for (const r of rows) {
    const opts = r.status === 'resolved' ? [r.id] : r.candidates;
    out = out.flatMap(c => opts.map(o => [...c, o]));
    if (out.length > MAX_INTERPRETATIONS) return null;
  }
  return out;
}

// Share per input row so that different readings can be compared.
function rowShares(rows, assignment, result) {
  return rows.map((r, i) => {
    const id = assignment[i];
    const h = result.heirs.find(x => x.id === id);
    if (!h || h.perHead === null) return null;
    // a row's share = per-head share × that row's count
    const [n, d = '1'] = h.perHead.split('/');
    return `${BigInt(n) * BigInt(r.count)}/${d}`;
  });
}

const norm = (f) => { if (f === null) return 'null'; const [n, d] = f.split('/').map(BigInt); const g = (a, b) => (b ? g(b, a % b) : a); const k = g(n, d) || 1n; return `${n / k}/${d / k}`; };

export function runDeterministic(raw, { resolvedOverrides = {} } = {}) {
  const prep = prepareInput(raw);
  for (const r of prep.rows) if (resolvedOverrides[r.row]) Object.assign(r, { status: 'resolved', id: resolvedOverrides[r.row], resolvedBy: 'ai_classifier' });
  const unknown = prep.rows.filter(r => r.status === 'unknown');
  if (unknown.length) return { status: 'needs_ai_classification', unknown, prep };

  const assignments = combos(prep.rows);
  if (!assignments) return { status: 'needs_clarification', reason: 'too_many_ambiguities', ambiguous: prep.rows.filter(r => r.status === 'ambiguous'), prep };

  const runs = assignments.map(a => {
    const canonical = prep.rows.map((r, i) => ({ id: a[i], count: r.count }));
    const result = calculate(canonical);
    const validation = validateResult(result, canonical);
    return { assignment: a, canonical, result, validation, rowShares: result.status === 'invalid' || result.status === 'unsupported' ? null : rowShares(prep.rows, a, result) };
  });

  const ambiguous = prep.rows.filter(r => r.status === 'ambiguous');
  let chosen = runs[0];
  let assumptions = [];
  if (runs.length > 1) {
    const sig = (r) => JSON.stringify([r.result.status, r.rowShares?.map(norm)]);
    const distinct = new Set(runs.map(sig));
    if (distinct.size > 1) {
      return {
        status: 'needs_clarification',
        reason: 'ambiguous_relations_change_result',
        ambiguous: ambiguous.map(r => ({ row: r.row, text: r.text, candidates: r.candidates.map(id => ({ id, label: label(id) })) })),
        alternatives: runs.map(r => ({ interpretation: r.assignment.map(label), status: r.result.status, rowShares: r.rowShares })),
        prep,
      };
    }
    assumptions = ambiguous.map(r => ({ row: r.row, text: r.text, note_ar: `«${r.text}» يحتمل: ${r.candidates.map(label).join(' / ')}، والنتيجة واحدة في جميع الاحتمالات` }));
  }

  const result = chosen.result;
  const extraFlags = prep.noteFlags.map(f => ({ code: f.code, severity: f.code === 'ESTATE_DEDUCTIONS' ? 'info' : 'blocker', message_ar: noteMessage(f), kind: f.kind }));
  for (const r of prep.rows) if (r.resolvedBy === 'ai_classifier') extraFlags.push({ code: 'RELATION_INTERPRETED_BY_AI', severity: 'review', message_ar: `فُسّرت «${r.text}» آلياً على أنها «${label(r.id)}»؛ يرجى التأكد`, row: r.row });
  const flags = [...result.flags, ...extraFlags];
  let status = result.status;
  if (status !== 'invalid' && status !== 'unsupported') {
    if (flags.some(f => f.severity === 'blocker')) status = 'needs_review';
    else if (flags.some(f => f.severity === 'review') && status === 'ok') status = 'ok_with_review';
    if (!chosen.validation.ok) status = 'validation_failed';
  }
  return { ...result, status, flags, assumptions, canonical: chosen.canonical, validation: chosen.validation, prep };
}

function noteMessage(f) {
  return {
    homicide: 'الملاحظات تشير إلى احتمال مانع القتل؛ لا تُعتمد النتيجة قبل التحقق',
    religion: 'الملاحظات تشير إلى احتمال اختلاف الدين، وهو مانع من الإرث؛ لا تُعتمد النتيجة قبل التحقق',
    unborn: 'يوجد حمل؛ تُوقف القسمة أو يُحفظ للحمل الأوفر من نصيبي الذكر والأنثى، وهذا خارج نطاق الحساب الآلي',
    missing: 'يوجد وارث مفقود؛ له أحكام خاصة خارج نطاق الحساب الآلي',
    intersex: 'يوجد وارث خنثى؛ له أحكام خاصة خارج نطاق الحساب الآلي',
    simultaneous_death: 'قد تكون وفاة جماعية (الغرقى والهدمى)؛ لا توارث بينهم عند الحنفية ويحتاج تحققاً',
    munasakha: 'يبدو أن وارثاً توفي قبل القسمة (المناسخات)؛ يجب حساب كل تركة على حدة',
    debt_or_will: 'تُخرج الديون ثم الوصية (في حدود الثلث) قبل تطبيق هذه الأنصبة',
  }[f.kind];
}
