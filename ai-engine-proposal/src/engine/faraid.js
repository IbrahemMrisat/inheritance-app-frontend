// Deterministic Islamic inheritance engine (Hanafi, following Qadri Pasha's
// codification). This module is the single source of truth for shares.
// LLMs never compute or modify these numbers; they only classify input and
// explain the engine's trace.

import { Fr, ZERO, ONE, sum, lcm } from './fraction.js';
import { HEIRS, UNSUPPORTED, label } from './heirs.js';
import { rule } from './rules.js';

export const DEFAULT_OPTIONS = {
  school: 'hanafi',
  // Later Hanafi scholars (and most modern codes) return the remainder to a
  // spouse when no other heir or dhawu al-arham exists. Classical position:
  // remainder goes to Bayt al-Mal. Always flagged for reference confirmation.
  spouseRaddWhenAlone: true,
};

const SIBLINGS = ['full_brother', 'full_sister', 'paternal_brother', 'paternal_sister', 'maternal_brother', 'maternal_sister'];
const DESC = ['son', 'daughter', 'sons_son', 'sons_daughter'];

// Residuary ranks: [male id, female id that becomes asaba with him or null]
const ASABA_RANKS = [
  ['son', 'daughter'],
  ['sons_son', 'sons_daughter'],
  ['father', null],
  ['grandfather', null],
  ['full_brother', 'full_sister'],
  ['paternal_brother', 'paternal_sister'],
  ['full_nephew', null],
  ['paternal_nephew', null],
  ['full_uncle', null],
  ['paternal_uncle', null],
  ['full_cousin', null],
  ['paternal_cousin', null],
];

export function calculate(input, opts = {}) {
  const options = { ...DEFAULT_OPTIONS, ...opts };
  const trace = [];
  const flags = [];
  const rulesApplied = new Set();
  const note = (ruleId, text_ar) => { trace.push({ ruleId, text_ar }); if (ruleId) rulesApplied.add(ruleId); };
  const flag = (code, severity, message_ar, ruleId) => flags.push({ code, severity, message_ar, ...(ruleId ? { ruleId } : {}) });

  // ---------- 0. Input validation ----------
  const counts = {};
  const errors = [];
  for (const h of input) {
    const id = h.id;
    const count = h.count ?? 1;
    if (UNSUPPORTED[id]) { flag('UNSUPPORTED_HEIR', 'blocker', `الوارث «${UNSUPPORTED[id]}» غير مدعوم في المحرك حالياً ويحتاج مراجعة متخصص`); continue; }
    if (!HEIRS[id]) { errors.push(`صلة قرابة غير معروفة: ${id}`); continue; }
    if (!Number.isInteger(count) || count < 1) { errors.push(`عدد غير صالح لـ ${label(id)}: ${count}`); continue; }
    counts[id] = (counts[id] ?? 0) + count;
  }
  for (const [id, c] of Object.entries(counts)) {
    if (HEIRS[id].max && c > HEIRS[id].max) errors.push(`لا يمكن أن يكون عدد «${label(id)}» أكثر من ${HEIRS[id].max}`);
  }
  if (counts.husband && counts.wife) errors.push('لا يجتمع زوج وزوجة في ورثة متوفى واحد');
  if (errors.length) return { status: 'invalid', errors, flags, trace, heirs: [] };
  if (flags.some(f => f.severity === 'blocker')) return { status: 'unsupported', errors: [], flags, trace, heirs: [] };

  const n = (id) => counts[id] ?? 0;
  const has = (id) => n(id) > 0;
  const hasAny = (ids) => ids.some(has);

  const descendant = hasAny(DESC);
  const maleDescendant = has('son') || has('sons_son');
  const femaleDescendant = has('daughter') || has('sons_daughter');
  const siblingCount = SIBLINGS.reduce((a, id) => a + n(id), 0);

  note('PRE_ESTATE_ORDER', 'يُفترض أن التركة المحسوبة هي الصافي بعد التجهيز وسداد الديون وتنفيذ الوصية في حدود الثلث.');

  // ---------- 1. Exclusion (الحجب) ----------
  const excluded = {}; // id -> { by: [ids], ruleId }
  const exclude = (id, by, ruleId, text) => {
    if (!has(id) || excluded[id]) return;
    excluded[id] = { by, ruleId };
    note(ruleId, `${label(id)}: محجوب — ${text}`);
  };

  if (has('son')) {
    exclude('sons_son', ['son'], 'HAJB_SONS_SON_BY_SON', 'يحجبه الابن');
    exclude('sons_daughter', ['son'], 'HAJB_SONS_SON_BY_SON', 'يحجبها الابن');
  }
  if (n('daughter') >= 2 && !has('sons_son')) {
    exclude('sons_daughter', ['daughter'], 'HAJB_SONS_DAUGHTER_BY_TWO_DAUGHTERS', 'استكملت البنات الثلثين ولا معصِّب لها');
  }
  if (has('father')) exclude('grandfather', ['father'], 'HAJB_GRANDFATHER_BY_FATHER', 'يحجبه الأب');
  if (has('mother')) {
    exclude('grandmother_paternal', ['mother'], 'HAJB_GRANDMOTHERS_BY_MOTHER', 'تحجبها الأم');
    exclude('grandmother_maternal', ['mother'], 'HAJB_GRANDMOTHERS_BY_MOTHER', 'تحجبها الأم');
  }
  if (has('father')) exclude('grandmother_paternal', ['father'], 'HAJB_PATERNAL_GM_BY_FATHER', 'يحجبها الأب (المذهب الحنفي)');

  const matBlockers = [...DESC.filter(has), ...['father', 'grandfather'].filter(id => has(id) && !excluded[id])];
  if (matBlockers.length) {
    exclude('maternal_brother', matBlockers, 'HAJB_MATERNAL_SIBLINGS', `يحجبه: ${matBlockers.map(label).join('، ')}`);
    exclude('maternal_sister', matBlockers, 'HAJB_MATERNAL_SIBLINGS', `يحجبها: ${matBlockers.map(label).join('، ')}`);
  }

  // Find the residuary group: highest rank present.
  const activeGrandfather = has('grandfather') && !excluded.grandfather;
  let asabaRank = -1;
  let asabaMembers = [];
  let asabaKind = null; // 'binafs' | 'bilghayr' | 'maalghayr'
  for (let r = 0; r < ASABA_RANKS.length; r++) {
    const [m, f] = ASABA_RANKS[r];
    const maleHere = has(m) && !excluded[m];
    if (m === 'grandfather' && !activeGrandfather) continue;
    if (maleHere) {
      asabaRank = r;
      asabaMembers = [m];
      if (f && has(f) && !(f === 'sons_daughter' && excluded[f] && excluded[f].by.includes('son'))) {
        // a sons_son re-activates a sons_daughter excluded only by two daughters
        if (excluded[f]) delete excluded[f];
        asabaMembers.push(f);
        asabaKind = 'bilghayr';
      } else asabaKind = 'binafs';
      break;
    }
    // sisters with female descendants become residuaries (عصبة مع الغير)
    if ((f === 'full_sister' || f === 'paternal_sister') && has(f) && femaleDescendant) {
      const blocked = maleDescendant || has('father') || activeGrandfather || (f === 'paternal_sister' && (has('full_brother') || has('full_sister')));
      if (!blocked) { asabaRank = r; asabaMembers = [f]; asabaKind = 'maalghayr'; break; }
    }
  }

  // Siblings are excluded by male descendants, father and (Hanafi) grandfather.
  const sibBlockers = ['son', 'sons_son', 'father'].filter(has);
  if (sibBlockers.length) {
    for (const id of ['full_brother', 'full_sister', 'paternal_brother', 'paternal_sister'])
      exclude(id, sibBlockers, 'HAJB_SIBLINGS_BY_DESC_AND_FATHER', `يحجبه: ${sibBlockers.map(label).join('، ')}`);
  }
  if (activeGrandfather) {
    for (const id of ['full_brother', 'full_sister', 'paternal_brother', 'paternal_sister'])
      exclude(id, ['grandfather'], 'HAJB_SIBLINGS_BY_GRANDFATHER', 'يحجبه الجد على مذهب أبي حنيفة');
    if (SIBLINGS.slice(0, 4).some(has)) flag('SCHOOL_VARIANT_GRANDFATHER_SIBLINGS', 'info', 'حجب الإخوة بالجد قول أبي حنيفة؛ والصاحبان والجمهور يقولون بالمقاسمة', 'HAJB_SIBLINGS_BY_GRANDFATHER');
  }
  // Paternal siblings excluded by a full brother or a full sister acting as residuary.
  if (has('full_brother') && !excluded.full_brother) {
    exclude('paternal_brother', ['full_brother'], 'HAJB_PATERNAL_SIBLINGS', 'يحجبه الأخ الشقيق');
    exclude('paternal_sister', ['full_brother'], 'HAJB_PATERNAL_SIBLINGS', 'يحجبها الأخ الشقيق');
  }
  if (asabaKind === 'maalghayr' && asabaMembers[0] === 'full_sister') {
    exclude('paternal_brother', ['full_sister'], 'HAJB_PATERNAL_SIBLINGS', 'تحجبه الأخت الشقيقة لأنها عصبة مع الغير');
    exclude('paternal_sister', ['full_sister'], 'HAJB_PATERNAL_SIBLINGS', 'تحجبها الأخت الشقيقة لأنها عصبة مع الغير');
  }
  if (n('full_sister') >= 2 && !has('paternal_brother') && !excluded.full_sister) {
    exclude('paternal_sister', ['full_sister'], 'HAJB_PATERNAL_SISTER_BY_TWO_FULL', 'استكملت الشقيقات الثلثين ولا معصِّب لها');
  }
  // Lower-ranked male residuaries (rank >= 4) are excluded by the residuary group.
  if (asabaRank >= 0) {
    for (let r = Math.max(asabaRank + 1, 4); r < ASABA_RANKS.length; r++) {
      const [m] = ASABA_RANKS[r];
      exclude(m, asabaMembers, 'HAJB_ASABA_ORDER', `يحجبه العاصب الأقرب: ${asabaMembers.map(label).join(' و')}`);
    }
  }
  // Nephews/uncles/cousins are excluded by any father/son line or male sibling even when those take as residuary
  const rankOf = (id) => ASABA_RANKS.findIndex(([m]) => m === id);
  for (const id of ['full_nephew', 'paternal_nephew', 'full_uncle', 'paternal_uncle', 'full_cousin', 'paternal_cousin']) {
    if (!has(id) || excluded[id]) continue;
    const higher = ASABA_RANKS.slice(0, rankOf(id)).map(([m]) => m).filter(m => has(m) && !excluded[m]);
    if (higher.length) exclude(id, higher, 'HAJB_ASABA_ORDER', `يحجبه: ${higher.map(label).join('، ')}`);
  }

  const active = (id) => has(id) && !excluded[id];

  // Dhawu al-arham are excluded by any non-spouse sharer or any residuary.
  const dhawuIds = Object.keys(counts).filter(id => HEIRS[id].kind === 'dhawu_arham');
  const primaryHeirs = Object.keys(counts).filter(id => HEIRS[id].kind !== 'dhawu_arham' && HEIRS[id].kind !== 'spouse' && active(id));
  if (dhawuIds.length && primaryHeirs.length) {
    for (const id of dhawuIds) exclude(id, primaryHeirs, 'HAJB_DHAWU_ARHAM', 'لوجود صاحب فرض أو عاصب');
  }

  // ---------- 2. Fixed shares (الفروض) ----------
  const fard = {}; // id -> Fr (class total)
  const setFard = (id, f, ruleId, text) => { fard[id] = Fr.of(f); note(ruleId, `${label(id)}: ${text}`); };

  if (active('husband')) setFard('husband', descendant ? '1/4' : '1/2', 'FARD_HUSBAND', descendant ? 'الربع لوجود الفرع الوارث' : 'النصف لعدم الفرع الوارث');
  if (active('wife')) setFard('wife', descendant ? '1/8' : '1/4', 'FARD_WIFE', descendant ? 'الثمن لوجود الفرع الوارث' : 'الربع لعدم الفرع الوارث');
  const spouse = active('husband') ? 'husband' : active('wife') ? 'wife' : null;

  let umariyya = false;
  if (active('mother')) {
    if (descendant || siblingCount >= 2) {
      setFard('mother', '1/6', 'FARD_MOTHER_SIXTH', descendant ? 'السدس لوجود الفرع الوارث' : `السدس لوجود ${siblingCount} من الإخوة/الأخوات (ولو كانوا محجوبين)`);
    } else if (spouse && active('father')) {
      umariyya = true;
      const third = ONE.sub(fard[spouse]).div(3);
      setFard('mother', third, 'UMARIYYATAN', `ثلث الباقي بعد فرض ${label(spouse)} = ${third}`);
      flag('NAMED_CASE_UMARIYYATAN', 'info', 'هذه إحدى المسألتين العمريتين', 'UMARIYYATAN');
    } else {
      setFard('mother', '1/3', 'FARD_MOTHER_THIRD', 'الثلث لعدم الفرع الوارث وعدم الجمع من الإخوة');
      if (spouse && activeGrandfather) {
        note('MOTHER_WITH_GRANDFATHER', 'الأم مع الجد وأحد الزوجين تأخذ ثلث الكل');
        flag('SCHOOL_VARIANT_MOTHER_GRANDFATHER', 'info', 'للأم ثلث الكل مع الجد عند أبي حنيفة ومحمد، وعن أبي يوسف ثلث الباقي', 'MOTHER_WITH_GRANDFATHER');
      }
    }
  }

  for (const p of ['father', 'grandfather']) {
    if (!active(p)) continue;
    if (descendant) setFard(p, '1/6', p === 'father' ? 'FARD_FATHER_SIXTH' : 'FARD_GRANDFATHER_SIXTH', 'السدس لوجود الفرع الوارث');
  }

  const gms = ['grandmother_paternal', 'grandmother_maternal'].filter(active);
  if (gms.length) {
    const each = new Fr(1, 6).div(gms.length);
    for (const g of gms) setFard(g, each, 'FARD_GRANDMOTHER', gms.length > 1 ? 'تشترك مع الجدة الأخرى في السدس' : 'السدس');
  }

  const inAsaba = (id) => asabaMembers.includes(id);

  if (active('daughter') && !inAsaba('daughter')) {
    setFard('daughter', n('daughter') === 1 ? '1/2' : '2/3', 'FARD_DAUGHTERS', n('daughter') === 1 ? 'النصف للبنت الواحدة' : 'الثلثان للبنتين فأكثر');
  }
  if (active('sons_daughter') && !inAsaba('sons_daughter')) {
    if (n('daughter') === 1) setFard('sons_daughter', '1/6', 'TAKMILA_SONS_DAUGHTER', 'السدس تكملة للثلثين مع البنت الواحدة');
    else if (!has('daughter')) setFard('sons_daughter', n('sons_daughter') === 1 ? '1/2' : '2/3', 'FARD_SONS_DAUGHTERS', n('sons_daughter') === 1 ? 'النصف' : 'الثلثان');
  }
  if (active('full_sister') && !inAsaba('full_sister')) {
    setFard('full_sister', n('full_sister') === 1 ? '1/2' : '2/3', 'FARD_FULL_SISTERS', n('full_sister') === 1 ? 'النصف' : 'الثلثان');
  }
  if (active('paternal_sister') && !inAsaba('paternal_sister')) {
    if (n('full_sister') === 1 && active('full_sister')) setFard('paternal_sister', '1/6', 'TAKMILA_PATERNAL_SISTER', 'السدس تكملة للثلثين مع الشقيقة الواحدة');
    else if (!has('full_sister')) setFard('paternal_sister', n('paternal_sister') === 1 ? '1/2' : '2/3', 'FARD_PATERNAL_SISTERS', n('paternal_sister') === 1 ? 'النصف' : 'الثلثان');
  }
  const mats = ['maternal_brother', 'maternal_sister'].filter(active);
  const matCount = mats.reduce((a, id) => a + n(id), 0);
  if (matCount) {
    const total = matCount === 1 ? new Fr(1, 6) : new Fr(1, 3);
    for (const id of mats) setFard(id, total.mul(new Fr(n(id), matCount)), 'FARD_MATERNAL_SIBLINGS', matCount === 1 ? 'السدس' : 'يشتركون في الثلث بالتساوي');
  }

  // Asl al-mas'ala (base) from the original fixed shares.
  const fardIds = Object.keys(fard);
  const fardSum = sum(fardIds.map(id => fard[id]));
  let asl = fardIds.reduce((a, id) => lcm(a, fard[id].d), 1n);

  // ---------- 3. Awl / residue / radd / dhawu al-arham / bayt al-mal ----------
  const share = {}; // id -> Fr (class total), final
  const basis = {}; // id -> string
  let awl = null, radd = null, baytAlMal = ZERO;

  // Residuaries get nothing when the fixed shares exhaust the estate; a father or
  // grandfather who also holds a fixed share keeps that share.
  const noteNoResidue = () => {
    const pure = asabaMembers.filter(id => !fard[id]);
    const withFard = asabaMembers.filter(id => fard[id]);
    if (pure.length) note('ASABA_NO_RESIDUE', `${pure.map(label).join(' و')}: لا شيء لاستغراق الفروض التركة`);
    for (const id of withFard) note('ASABA_NO_RESIDUE', `${label(id)}: يأخذ فرضه فقط، ولا يبقى له شيء بالتعصيب`);
  };

  if (fardSum.cmp(ONE) > 0) {
    const awlTo = fardSum.mul(asl);
    awl = { from: asl.toString(), to: awlTo.toString() };
    note('AWL', `مجموع الفروض ${fardSum} أكبر من الواحد، فتعول المسألة من ${asl} إلى ${awlTo}`);
    for (const id of fardIds) { share[id] = fard[id].div(fardSum); basis[id] = 'fard_awl'; }
    for (const id of asabaMembers) if (!fard[id]) { share[id] = ZERO; basis[id] = 'asaba_no_residue'; }
    if (asabaMembers.length) noteNoResidue();
  } else {
    for (const id of fardIds) { share[id] = fard[id]; basis[id] = 'fard'; }
    const residue = ONE.sub(fardSum);
    if (asabaMembers.length) {
      if (residue.isZero()) {
        for (const id of asabaMembers) { share[id] = share[id] ?? ZERO; basis[id] = basis[id] ?? 'asaba_no_residue'; }
        noteNoResidue();
      } else {
        const ruleId = asabaKind === 'bilghayr' ? 'ASABA_BILGHAYR' : asabaKind === 'maalghayr' ? 'ASABA_MAALGHAYR' : 'ASABA_BINAFS';
        const weight = (id) => BigInt(n(id)) * (asabaKind === 'bilghayr' && HEIRS[id].gender === 'm' ? 2n : 1n);
        const totalW = asabaMembers.reduce((a, id) => a + weight(id), 0n);
        for (const id of asabaMembers) {
          const part = residue.mul(new Fr(weight(id), totalW));
          share[id] = (share[id] ?? ZERO).add(part);
          basis[id] = fard[id] ? 'fard_and_asaba' : 'asaba';
        }
        if ((asabaMembers[0] === 'father' || asabaMembers[0] === 'grandfather') && fard[asabaMembers[0]]) {
          note('FATHER_FARD_AND_ASABA', `${label(asabaMembers[0])}: السدس فرضاً والباقي ${residue} تعصيباً لوجود الفرع الوارث المؤنث فقط`);
        } else {
          note(ruleId, `الباقي ${residue} لـ ${asabaMembers.map(label).join(' و')} تعصيباً${asabaKind === 'bilghayr' ? ' للذكر مثل حظ الأنثيين' : ''}`);
        }
      }
      if (asaba_mushtaraka(counts, excluded, share, asabaMembers)) {
        flag('NAMED_CASE_MUSHTARAKA', 'info', 'هذه المسألة المشتركة؛ لا يشارك الأشقاء أولاد الأم عند الحنفية خلافاً للمالكية والشافعية', 'MUSHTARAKA_HANAFI');
        rulesApplied.add('MUSHTARAKA_HANAFI');
      }
    } else if (!residue.isZero()) {
      const raddIds = fardIds.filter(id => HEIRS[id].kind !== 'spouse');
      const activeDhawu = dhawuIds.filter(active);
      if (raddIds.length) {
        const pool = spouse ? ONE.sub(fard[spouse]) : ONE;
        const raddSum = sum(raddIds.map(id => fard[id]));
        for (const id of raddIds) { share[id] = pool.mul(fard[id].div(raddSum)); basis[id] = 'fard_radd'; }
        radd = { toSpouse: false, remainder: residue.toString() };
        note('RADD', `يبقى ${residue} ولا عاصب، فيُرد على ${raddIds.map(label).join(' و')} بنسبة فروضهم${spouse ? ` بعد فرض ${label(spouse)} الذي لا يُرد عليه` : ''}`);
      } else if (activeDhawu.length) {
        const pool = spouse ? ONE.sub(fard[spouse]) : ONE;
        if (activeDhawu.length === 1) {
          share[activeDhawu[0]] = pool; basis[activeDhawu[0]] = 'dhawu_arham';
          note('DHAWU_ARHAM', `لا صاحب فرض (غير الزوجين) ولا عاصب، فيرث ${label(activeDhawu[0])} من ذوي الأرحام الباقي ${pool}`);
          flag('DHAWU_ARHAM_APPLIED', 'review', 'ورّث المحرك ذوي الأرحام؛ يُستحسن مراجعة النتيجة مع المرجع', 'DHAWU_ARHAM');
        } else {
          for (const id of activeDhawu) { share[id] = null; basis[id] = 'dhawu_arham_unresolved'; }
          flag('DHAWU_ARHAM_COMPLEX', 'blocker', 'تعدد أصناف ذوي الأرحام يحتاج تطبيق طريقة أهل القرابة وخلاف أبي يوسف ومحمد؛ غير مدعوم آلياً ويحتاج مراجعة متخصص', 'DHAWU_ARHAM');
          rulesApplied.add('DHAWU_ARHAM');
        }
      } else if (spouse) {
        if (options.spouseRaddWhenAlone) {
          share[spouse] = ONE; basis[spouse] = 'fard_radd_spouse';
          radd = { toSpouse: true, remainder: residue.toString() };
          note('RADD_ON_SPOUSE', `لا وارث غير ${label(spouse)}، فيُرد عليه الباقي ${residue} على قول متأخري الحنفية`);
        } else {
          baytAlMal = residue;
          note('BAYT_AL_MAL', `الباقي ${residue} لبيت المال على أصل المذهب`);
        }
        flag('SCHOOL_VARIANT_SPOUSE_RADD', 'review', 'الرد على أحد الزوجين مسألة خلافية في المذهب؛ يجب تأكيد القول المعتمد من مرجع قدري باشا', 'RADD_ON_SPOUSE');
      }
    }
  }

  if (fardIds.length === 0 && asabaMembers.length === 0 && !dhawuIds.some(active)) {
    baytAlMal = ONE;
    note('BAYT_AL_MAL', 'لا وارث، فالتركة لبيت المال بعد مراتب المستحقين غير الورثة');
    flag('NO_HEIRS', 'review', 'لا يوجد وارث؛ تُراجع مراتب الاستحقاق الأخرى قبل بيت المال', 'BAYT_AL_MAL');
  }

  if (activeGrandfather && has('mother') && spouse && !descendant && SIBLINGS.slice(0, 2).some(has)) {
    flag('NAMED_CASE_AKDARIYYA_FORM', 'info', 'صورة المسألة الأكدرية؛ لا تنطبق عند الحنفية لأن الجد يحجب الأخت', 'AKDARIYYA_NOT_APPLICABLE');
    rulesApplied.add('AKDARIYYA_NOT_APPLICABLE');
  }
  for (const r of rulesApplied) if (rule(r).schoolVariant && !flags.some(f => f.ruleId === r)) {
    flag('SCHOOL_VARIANT', 'info', `قاعدة خلافية مطبقة على المذهب الحنفي: ${rule(r).title_ar}`, r);
  }

  // ---------- 4. Assemble result with tashih (تصحيح) ----------
  const heirs = Object.keys(counts).map(id => {
    const c = n(id);
    if (excluded[id]) return { id, label: label(id), count: c, status: 'excluded', excludedBy: excluded[id].by, ruleId: excluded[id].ruleId, share: '0', perHead: '0', percent: '0.00' };
    const s = share[id];
    if (s === undefined) return { id, label: label(id), count: c, status: 'excluded', excludedBy: [], ruleId: 'ASABA_NO_RESIDUE', share: '0', perHead: '0', percent: '0.00' };
    if (s === null) return { id, label: label(id), count: c, status: 'unresolved', basis: basis[id], share: null, perHead: null, percent: null };
    const perHead = s.div(c);
    return {
      id, label: label(id), count: c,
      status: s.isZero() ? 'zero_residue' : 'inherits',
      basis: basis[id], share: s.toString(), perHead: perHead.toString(), percent: s.toPercent(), perHeadPercent: perHead.toPercent(),
    };
  });

  const resolved = heirs.filter(h => h.share !== null);
  const finalBase = resolved.filter(h => h.perHead !== '0').reduce((a, h) => lcm(a, Fr.of(h.perHead).d), 1n);
  for (const h of resolved) h.siham = h.perHead === '0' ? 0 : Number(Fr.of(h.perHead).mul(finalBase).n) * h.count;

  const blocker = flags.some(f => f.severity === 'blocker');
  const review = flags.some(f => f.severity === 'review');
  return {
    status: blocker ? 'needs_review' : review ? 'ok_with_review' : 'ok',
    school: options.school,
    heirs,
    asl: asl.toString(),
    awl,
    radd,
    umariyya,
    baytAlMal: baytAlMal.toString(),
    finalBase: finalBase.toString(),
    rulesApplied: [...rulesApplied],
    flags,
    trace,
    errors: [],
  };
}

function asaba_mushtaraka(counts, excluded, share, asabaMembers) {
  return !!counts.husband && (!!counts.mother || !!counts.grandmother_paternal || !!counts.grandmother_maternal) &&
    ((counts.maternal_brother ?? 0) + (counts.maternal_sister ?? 0)) >= 2 && asabaMembers.includes('full_brother') &&
    share.full_brother?.isZero();
}
