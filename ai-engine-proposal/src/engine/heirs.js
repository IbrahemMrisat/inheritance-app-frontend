// Canonical heir identifiers. The LLM and the relation normalizer may only
// emit these IDs; anything else is rejected before calculation.

export const HEIRS = {
  husband:              { ar: 'زوج',                 gender: 'm', max: 1, kind: 'spouse' },
  wife:                 { ar: 'زوجة',                gender: 'f', max: 4, kind: 'spouse' },
  father:               { ar: 'أب',                  gender: 'm', max: 1, kind: 'ascendant' },
  mother:               { ar: 'أم',                  gender: 'f', max: 1, kind: 'ascendant' },
  grandfather:          { ar: 'جد (أبو الأب)',       gender: 'm', max: 1, kind: 'ascendant' },
  grandmother_paternal: { ar: 'جدة (أم الأب)',       gender: 'f', max: 1, kind: 'ascendant' },
  grandmother_maternal: { ar: 'جدة (أم الأم)',       gender: 'f', max: 1, kind: 'ascendant' },
  son:                  { ar: 'ابن',                 gender: 'm', kind: 'descendant' },
  daughter:             { ar: 'بنت',                 gender: 'f', kind: 'descendant' },
  sons_son:             { ar: 'ابن ابن',             gender: 'm', kind: 'descendant' },
  sons_daughter:        { ar: 'بنت ابن',             gender: 'f', kind: 'descendant' },
  full_brother:         { ar: 'أخ شقيق',             gender: 'm', kind: 'sibling' },
  full_sister:          { ar: 'أخت شقيقة',           gender: 'f', kind: 'sibling' },
  paternal_brother:     { ar: 'أخ لأب',              gender: 'm', kind: 'sibling' },
  paternal_sister:      { ar: 'أخت لأب',             gender: 'f', kind: 'sibling' },
  maternal_brother:     { ar: 'أخ لأم',              gender: 'm', kind: 'sibling' },
  maternal_sister:      { ar: 'أخت لأم',             gender: 'f', kind: 'sibling' },
  full_nephew:          { ar: 'ابن أخ شقيق',         gender: 'm', kind: 'collateral' },
  paternal_nephew:      { ar: 'ابن أخ لأب',          gender: 'm', kind: 'collateral' },
  full_uncle:           { ar: 'عم شقيق',             gender: 'm', kind: 'collateral' },
  paternal_uncle:       { ar: 'عم لأب',              gender: 'm', kind: 'collateral' },
  full_cousin:          { ar: 'ابن عم شقيق',         gender: 'm', kind: 'collateral' },
  paternal_cousin:      { ar: 'ابن عم لأب',          gender: 'm', kind: 'collateral' },

  // ذوو الأرحام (supported only when a single relation type inherits alone)
  daughters_son:        { ar: 'ابن بنت',             gender: 'm', kind: 'dhawu_arham' },
  daughters_daughter:   { ar: 'بنت بنت',             gender: 'f', kind: 'dhawu_arham' },
  sisters_son:          { ar: 'ابن أخت',             gender: 'm', kind: 'dhawu_arham' },
  sisters_daughter:     { ar: 'بنت أخت',             gender: 'f', kind: 'dhawu_arham' },
  brothers_daughter:    { ar: 'بنت أخ',              gender: 'f', kind: 'dhawu_arham' },
  maternal_brothers_son:{ ar: 'ابن أخ لأم',          gender: 'm', kind: 'dhawu_arham' },
  maternal_grandfather: { ar: 'جد لأم (أبو الأم)',   gender: 'm', kind: 'dhawu_arham' },
  paternal_aunt:        { ar: 'عمة',                 gender: 'f', kind: 'dhawu_arham' },
  maternal_uncle:       { ar: 'خال',                 gender: 'm', kind: 'dhawu_arham' },
  maternal_aunt:        { ar: 'خالة',                gender: 'f', kind: 'dhawu_arham' },
  maternal_uncle_paternal_side: { ar: 'عم لأم',      gender: 'm', kind: 'dhawu_arham' },
  uncles_daughter:      { ar: 'بنت عم',              gender: 'f', kind: 'dhawu_arham' },
};

// Relatives recognized but deliberately NOT calculated by the engine yet.
// Their presence makes the case `unsupported` rather than silently wrong.
export const UNSUPPORTED = {
  sons_sons_son:      'ابن ابن الابن وما نزل (يحتاج قواعد تعدد درجات الفروع و«القريب المبارك»)',
  sons_sons_daughter: 'بنت ابن الابن وما نزلت',
  great_grandfather:  'الجد الأعلى (أبو أب الأب)',
  great_grandmother:  'الجدة العليا',
  fathers_uncle:      'عم الأب وأبناؤه',
  mawla:              'مولى العتاقة أو الموالاة',
};

export const HEIR_IDS = Object.keys(HEIRS);
export const label = (id) => HEIRS[id]?.ar ?? UNSUPPORTED[id] ?? id;
