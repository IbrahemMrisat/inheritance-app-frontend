// Deterministic mapping from free-text Arabic relations to canonical heir IDs.
// Runs BEFORE any LLM. An LLM is only consulted for strings this table cannot
// resolve, and even then its answer must be one of the canonical IDs.

export function normalizeArabic(s) {
  return String(s ?? '')
    .replace(/[ً-ٰٟـ]/g, '') // harakat, dagger alif, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[()\-_,،.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map(w => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w.startsWith('لل') ? w.slice(1) : w))
    .join(' ');
}

// Keys are normalized forms. Values: a canonical id, or an array of possible ids (ambiguous).
const RAW = {
  'زوج': 'husband', 'زوجه': 'wife', 'زوجات': 'wife',
  'اب': 'father', 'والد': 'father', 'ابو': 'father',
  'ام': 'mother', 'والده': 'mother',
  'جد': 'grandfather', 'جد لاب': 'grandfather', 'ابو اب': 'grandfather', 'جد صحيح': 'grandfather', 'جد من جهه اب': 'grandfather',
  'جد لام': 'maternal_grandfather', 'ابو ام': 'maternal_grandfather', 'جد من جهه ام': 'maternal_grandfather',
  'جده': ['grandmother_paternal', 'grandmother_maternal'], 'جدات': ['grandmother_paternal', 'grandmother_maternal'],
  'جده لاب': 'grandmother_paternal', 'ام اب': 'grandmother_paternal', 'جده من جهه اب': 'grandmother_paternal',
  'جده لام': 'grandmother_maternal', 'ام ام': 'grandmother_maternal', 'جده من جهه ام': 'grandmother_maternal',
  'ابن': 'son', 'ابناء': 'son', 'اولاد ذكور': 'son',
  'بنت': 'daughter', 'ابنه': 'daughter', 'بنات': 'daughter',
  'ابن ابن': 'sons_son', 'ابن الابن': 'sons_son',
  'بنت ابن': 'sons_daughter', 'ابنه ابن': 'sons_daughter',
  'حفيد': ['sons_son', 'daughters_son'], 'حفيده': ['sons_daughter', 'daughters_daughter'],
  'ابن بنت': 'daughters_son', 'بنت بنت': 'daughters_daughter',
  'اخ شقيق': 'full_brother', 'اخ': ['full_brother', 'paternal_brother', 'maternal_brother'], 'اخوه': ['full_brother', 'paternal_brother', 'maternal_brother'],
  'اخ لاب': 'paternal_brother', 'اخ من اب': 'paternal_brother',
  'اخ لام': 'maternal_brother', 'اخ من ام': 'maternal_brother',
  'اخت شقيقه': 'full_sister', 'اخت': ['full_sister', 'paternal_sister', 'maternal_sister'], 'اخوات': ['full_sister', 'paternal_sister', 'maternal_sister'],
  'اخت لاب': 'paternal_sister', 'اخت من اب': 'paternal_sister',
  'اخت لام': 'maternal_sister', 'اخت من ام': 'maternal_sister',
  'ابن اخ شقيق': 'full_nephew', 'ابن اخ لاب': 'paternal_nephew', 'ابن اخ': ['full_nephew', 'paternal_nephew', 'maternal_brothers_son'],
  'ابن اخ لام': 'maternal_brothers_son',
  'بنت اخ': 'brothers_daughter', 'ابن اخت': 'sisters_son', 'بنت اخت': 'sisters_daughter',
  'عم شقيق': 'full_uncle', 'عم لاب': 'paternal_uncle', 'عم': ['full_uncle', 'paternal_uncle', 'maternal_uncle_paternal_side'], 'عم لام': 'maternal_uncle_paternal_side',
  'ابن عم شقيق': 'full_cousin', 'ابن عم لاب': 'paternal_cousin', 'ابن عم': ['full_cousin', 'paternal_cousin'],
  'بنت عم': 'uncles_daughter',
  'عمه': 'paternal_aunt', 'خال': 'maternal_uncle', 'خاله': 'maternal_aunt',
  'ابن ابن ابن': 'sons_sons_son', 'بنت ابن ابن': 'sons_sons_daughter',
  'ابو اب اب': 'great_grandfather', 'جد اب': 'great_grandfather',
};

const TABLE = new Map(Object.entries(RAW).map(([k, v]) => [normalizeArabic(k), v]));

// English and canonical ids are accepted too (for API clients and tests).
import { HEIRS, UNSUPPORTED } from './heirs.js';
for (const id of [...Object.keys(HEIRS), ...Object.keys(UNSUPPORTED)]) TABLE.set(id, id);

export function resolveRelation(text) {
  const key = normalizeArabic(text);
  const hit = TABLE.get(key) ?? TABLE.get(String(text).trim());
  if (!hit) return { text, status: 'unknown', candidates: [] };
  if (Array.isArray(hit)) return { text, status: 'ambiguous', candidates: hit };
  return { text, status: 'resolved', id: hit };
}

// Notes screening. Keyword hits never decide anything; they force human review
// and give the LLM (if used) a specific question to examine.
const NOTE_PATTERNS = [
  { code: 'POSSIBLE_IMPEDIMENT', kind: 'homicide', re: /قتل|قاتل|تسبب في (وفا|موت)/ },
  { code: 'POSSIBLE_IMPEDIMENT', kind: 'religion', re: /مسيحي|نصران|يهود|غير مسلم|مرتد|ارتد|كافر|ملحد|بوذي|هندوس/ },
  { code: 'SPECIAL_STATUS_HEIR', kind: 'unborn', re: /حامل|حمل|جنين/ },
  { code: 'SPECIAL_STATUS_HEIR', kind: 'missing', re: /مفقود|مختف|لا يعرف مكانه/ },
  { code: 'SPECIAL_STATUS_HEIR', kind: 'intersex', re: /خنثي|خنثى/ },
  { code: 'SPECIAL_STATUS_HEIR', kind: 'simultaneous_death', re: /غرق|حادث واحد|ماتوا معا|توفوا معا|الهدم/ },
  { code: 'SUCCESSIVE_DEATHS', kind: 'munasakha', re: /توفي بعده|مات بعده|توفيت بعده|ثم توفي|قبل القسمه/ },
  { code: 'ESTATE_DEDUCTIONS', kind: 'debt_or_will', re: /دين|ديون|وصيه|اوصي/ },
];

export function screenNotes(notes) {
  const t = normalizeArabic(notes);
  if (!t) return [];
  return NOTE_PATTERNS.filter(p => p.re.test(t)).map(p => ({ code: p.code, kind: p.kind }));
}
