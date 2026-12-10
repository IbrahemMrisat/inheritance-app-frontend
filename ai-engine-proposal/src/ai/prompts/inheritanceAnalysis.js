// Blind, independent, step-by-step analysis of a case by an LLM.
// Used (1) in the benchmark to measure each model on identical prompts, and
// (2) in production as the independent second opinion for complex cases.
// The model is NEVER shown the engine's result, so agreement means something.

import { HEIR_IDS, UNSUPPORTED } from '../../engine/heirs.js';

const IDS = [...HEIR_IDS, ...Object.keys(UNSUPPORTED), 'unknown'];

export const analysisSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['family_structure_ar', 'missing_information_ar', 'steps', 'heirs', 'awl', 'radd', 'flags', 'decision', 'decision_reason_ar'],
  properties: {
    family_structure_ar: { type: 'string' },
    missing_information_ar: { type: 'array', items: { type: 'string' } },
    steps: {
      type: 'object', additionalProperties: false,
      required: ['impediments', 'exclusion', 'fixed_shares', 'awl', 'residuary', 'radd', 'dhawu_al_arham', 'bayt_al_mal', 'special_cases'],
      properties: Object.fromEntries(['impediments', 'exclusion', 'fixed_shares', 'awl', 'residuary', 'radd', 'dhawu_al_arham', 'bayt_al_mal', 'special_cases'].map(k => [k, { type: 'string' }])),
    },
    heirs: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['input_relation', 'heir_id', 'count', 'excluded', 'excluded_by', 'share_basis', 'class_share', 'legal_basis_ar'],
        properties: {
          input_relation: { type: 'string' },
          heir_id: { type: 'string', enum: IDS },
          count: { type: 'integer' },
          excluded: { type: 'boolean' },
          excluded_by: { type: 'array', items: { type: 'string', enum: IDS } },
          share_basis: { type: 'string', enum: ['fard', 'asaba', 'fard_and_asaba', 'radd', 'dhawu_al_arham', 'none'] },
          class_share: { type: 'string', description: 'Exact reduced fraction "a/b" of the WHOLE estate for all persons of this heir type together, after awl/radd. "0" if excluded.' },
          legal_basis_ar: { type: 'string' },
        },
      },
    },
    awl: { type: 'object', additionalProperties: false, required: ['applied', 'from_base', 'to_base'], properties: { applied: { type: 'boolean' }, from_base: { type: 'string' }, to_base: { type: 'string' } } },
    radd: { type: 'object', additionalProperties: false, required: ['applied', 'includes_spouse'], properties: { applied: { type: 'boolean' }, includes_spouse: { type: 'boolean' } } },
    flags: { type: 'array', items: { type: 'string', enum: ['POSSIBLE_IMPEDIMENT', 'SPECIAL_STATUS_HEIR', 'SCHOOL_VARIANT', 'AMBIGUOUS_RELATION', 'UNSUPPORTED_HEIR', 'DHAWU_ARHAM_COMPLEX', 'NAMED_CASE_MUSHTARAKA', 'NAMED_CASE_AKDARIYYA_FORM', 'NAMED_CASE_UMARIYYATAN', 'SCHOOL_VARIANT_SPOUSE_RADD', 'DHAWU_ARHAM_APPLIED', 'INSUFFICIENT_REFERENCE'] } },
    decision: { type: 'string', enum: ['answered', 'needs_clarification', 'needs_review', 'unsupported', 'invalid'] },
    decision_reason_ar: { type: 'string' },
  },
};

export const SYSTEM = `You are a specialist in Islamic inheritance law (علم الفرائض) applying the HANAFI school as codified by Muhammad Qadri Pasha (الأحكام الشرعية في الأحوال الشخصية).

Analyse the case in this exact order and record each step in "steps", in Arabic. Do not skip a step even if the case looks simple; write "لا ينطبق" with the reason when a step does not apply.
1. Family structure: restate who the deceased left, by canonical relation.
2. Impediments (killing, difference of religion) and special statuses (unborn child, missing person, khuntha, simultaneous death, successive deaths). Use the notes.
3. Exclusion (الحجب): for every heir, decide excluded or not and by whom. Remember: siblings excluded by a father still reduce the mother to 1/6; in the Hanafi school the true grandfather excludes all siblings (Abu Hanifa), and the father excludes the paternal grandmother.
4. Fixed shares (الفروض) for every non-excluded sharer.
5. Awl (العول) if fixed shares exceed the estate; give the original base and the raised base.
6. Residuaries (التعصيب): bi-nafsihi, bi-l-ghayr, ma'a-l-ghayr, in the correct order of priority.
7. Radd (الرد) if a remainder exists with no residuary: to sharers except spouses, in proportion to their shares.
8. Dhawu al-arham only if there is no sharer (other than a spouse) and no residuary.
9. Bayt al-mal only after all of the above.
10. Named/special cases (العمريتان، المشتركة، الأكدرية...) and where the schools differ; state the Hanafi position.

Rules for your answer:
- "class_share" is the exact reduced fraction of the whole estate for ALL persons of that heir type together, after awl or radd. Use "0" for excluded heirs or residuaries who receive nothing.
- Use heir_id values only from the enum. If a relation is ambiguous (e.g. "أخ" without full/paternal/maternal) and the ambiguity changes the result, set decision "needs_clarification" and do not guess.
- If an impediment or special status is suggested by the notes, set decision "needs_review".
- If a relative is beyond what you can determine with confidence (e.g. several kinds of dhawu al-arham together), set decision "needs_review" or "unsupported" rather than inventing a rule.
- If reference passages are provided, rely on them; if they do not support a rule you need, add the flag INSUFFICIENT_REFERENCE.
- Never invent a fraction to make the total come out; the shares must follow the rules.`;

export const inheritanceAnalysisPrompt = {
  name: 'inheritance_analysis',
  build({ heirs, notes, references = [] }) {
    const refs = references.length
      ? `\n\nReference passages (cite by [doc p.page]):\n${references.map(r => `[${r.doc} p.${r.page ?? '?'}] ${r.text}`).join('\n---\n')}`
      : '';
    const user = `القضية:\nالورثة:\n${heirs.map(h => `- ${h.relation} × ${h.count ?? 1}`).join('\n')}\nملاحظات: ${notes?.trim() || 'لا يوجد'}${refs}`;
    return { system: SYSTEM, user, schema: analysisSchema, schemaName: 'inheritance_analysis' };
  },
};
