// Explains a VERIFIED engine result. The model receives the numbers and the
// rule trace and is told it cannot change them; explanationCheck.js then
// rejects any explanation that mentions a fraction or heir not in the result.

import { RULES } from '../../engine/rules.js';

export const inheritanceExplanationPrompt = {
  name: 'inheritance_explanation',
  build({ result, references = [] }) {
    const fired = result.rulesApplied;
    const rules = fired.map(id => `${id}: ${RULES[id].title_ar} — الدليل: ${RULES[id].basis}`).join('\n');
    const heirLines = result.heirs.map(h => `${h.id} (${h.label} × ${h.count}): ${h.status}, النصيب ${h.share ?? 'غير محسوم'}${h.perHead && h.count > 1 ? `، لكل فرد ${h.perHead}` : ''}${h.excludedBy?.length ? `، محجوب بـ ${h.excludedBy.join('، ')}` : ''}`).join('\n');
    const refText = references.length
      ? references.map(r => `[${r.ruleId}] ${r.doc}${r.page ? ` ص${r.page}` : ''}: ${r.text}`).join('\n---\n')
      : 'لا توجد مقاطع مرجعية مسترجعة.';
    return {
      system: `أنت تشرح نتيجة مسألة ميراث حسبها محرك حسابي موثَّق على المذهب الحنفي.
- لا تغيّر أي نصيب ولا تقترح توزيعاً آخر. الأرقام المعطاة نهائية.
- اذكر فقط الكسور الواردة في النتيجة.
- استند في كل خطوة إلى معرّف قاعدة من القائمة المعطاة فقط (rule_id).
- إذا لم تكن المقاطع المرجعية كافية لقاعدة ما فاذكر ذلك في caveats_ar ولا تخترع نصاً أو رقم صفحة.
- اكتب بالعربية الفصحى الواضحة لغير المتخصص.`,
      user: `الورثة والنتيجة:\n${heirLines}\nأصل المسألة: ${result.asl}${result.awl ? `، عالت إلى ${result.awl.to}` : ''}${result.radd ? '، وفيها رد' : ''}\nالتصحيح: ${result.finalBase}\n\nالقواعد المطبقة:\n${rules}\n\nتنبيهات المحرك:\n${result.flags.map(f => `${f.code}: ${f.message_ar}`).join('\n') || 'لا يوجد'}\n\nالمقاطع المرجعية:\n${refText}`,
      schemaName: 'inheritance_explanation',
      schema: {
        type: 'object', additionalProperties: false, required: ['summary_ar', 'steps', 'caveats_ar'],
        properties: {
          summary_ar: { type: 'string' },
          steps: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['rule_id', 'text_ar'], properties: { rule_id: { type: 'string', enum: fired.length ? fired : ['NONE'] }, text_ar: { type: 'string' } } },
          },
          caveats_ar: { type: 'array', items: { type: 'string' } },
        },
      },
    };
  },
};
