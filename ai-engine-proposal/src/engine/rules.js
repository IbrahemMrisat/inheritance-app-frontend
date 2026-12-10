// Rule catalog. Every decision the engine makes cites one of these IDs.
//
// `basis` is the primary textual evidence (Qur'an / Sunnah / consensus) as
// commonly cited in Hanafi faraid manuals. `refs` holds anchors into the
// project's own reference documents (a1150n.pdf - Qadri Pasha, moarith.pdf).
// Page numbers are intentionally NULL until someone maps them against the real
// PDFs: the system must never print a page number it has not verified.
//
// `schoolVariant: true` marks rules where the schools differ. The engine
// follows the Hanafi position (Qadri Pasha's code is Hanafi), and the result
// always carries a flag so the explanation can say so explicitly.

export const RULES = {
  // ---------- Preconditions ----------
  PRE_IMPEDIMENTS: {
    title_ar: 'موانع الإرث (القتل، اختلاف الدين، الرق)',
    basis: 'حديث «لا يرث القاتل شيئاً» وحديث «لا يرث المسلم الكافر ولا الكافر المسلم» (متفق عليه)',
    refs: [{ doc: 'a1150n.pdf', section: 'موانع الإرث', page: null }],
  },
  PRE_ESTATE_ORDER: {
    title_ar: 'الحقوق المتعلقة بالتركة: التجهيز ثم الديون ثم الوصية ثم الإرث',
    basis: 'قوله تعالى: ﴿مِن بَعْدِ وَصِيَّةٍ يُوصِي بِهَا أَوْ دَيْنٍ﴾ [النساء: 11]',
    refs: [{ doc: 'a1150n.pdf', section: 'الحقوق المتعلقة بالتركة', page: null }],
  },

  // ---------- Fixed shares (الفروض) ----------
  FARD_HUSBAND: {
    title_ar: 'فرض الزوج: النصف، والربع مع الفرع الوارث',
    basis: '﴿وَلَكُمْ نِصْفُ مَا تَرَكَ أَزْوَاجُكُمْ إِن لَّمْ يَكُن لَّهُنَّ وَلَدٌ فَإِن كَانَ لَهُنَّ وَلَدٌ فَلَكُمُ الرُّبُعُ﴾ [النساء: 12]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الزوج', page: null }],
  },
  FARD_WIFE: {
    title_ar: 'فرض الزوجة أو الزوجات: الربع، والثمن مع الفرع الوارث، يشتركن فيه',
    basis: '﴿وَلَهُنَّ الرُّبُعُ مِمَّا تَرَكْتُمْ إِن لَّمْ يَكُن لَّكُمْ وَلَدٌ فَإِن كَانَ لَكُمْ وَلَدٌ فَلَهُنَّ الثُّمُنُ﴾ [النساء: 12]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الزوجة', page: null }],
  },
  FARD_FATHER_SIXTH: {
    title_ar: 'فرض الأب: السدس مع الفرع الوارث',
    basis: '﴿وَلِأَبَوَيْهِ لِكُلِّ وَاحِدٍ مِّنْهُمَا السُّدُسُ مِمَّا تَرَكَ إِن كَانَ لَهُ وَلَدٌ﴾ [النساء: 11]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الأب', page: null }],
  },
  FARD_GRANDFATHER_SIXTH: {
    title_ar: 'فرض الجد الصحيح: السدس مع الفرع الوارث، ويقوم مقام الأب عند عدمه',
    basis: 'الإجماع على قيام الجد مقام الأب عند عدمه في الجملة',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الجد', page: null }],
  },
  FARD_MOTHER_THIRD: {
    title_ar: 'فرض الأم: الثلث عند عدم الفرع الوارث وعدم الجمع من الإخوة',
    basis: '﴿فَإِن لَّمْ يَكُن لَّهُ وَلَدٌ وَوَرِثَهُ أَبَوَاهُ فَلِأُمِّهِ الثُّلُثُ﴾ [النساء: 11]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الأم', page: null }],
  },
  FARD_MOTHER_SIXTH: {
    title_ar: 'فرض الأم: السدس مع الفرع الوارث أو اثنين فأكثر من الإخوة والأخوات',
    basis: '﴿فَإِن كَانَ لَهُ إِخْوَةٌ فَلِأُمِّهِ السُّدُسُ﴾ [النساء: 11]؛ والإخوة يحجبونها حجب نقصان ولو كانوا محجوبين بالأب',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الأم', page: null }],
  },
  UMARIYYATAN: {
    title_ar: 'المسألتان العُمَريّتان (الغرّاوان): للأم ثلث الباقي بعد فرض أحد الزوجين مع الأب',
    basis: 'قضاء عمر بن الخطاب رضي الله عنه ووافقه جمهور الصحابة',
    refs: [{ doc: 'a1150n.pdf', section: 'العمريتان', page: null }],
  },
  MOTHER_WITH_GRANDFATHER: {
    title_ar: 'الأم مع الجد وأحد الزوجين: لها ثلث الكل (لا ثلث الباقي)',
    basis: 'قول أبي حنيفة ومحمد؛ وعن أبي يوسف رواية بثلث الباقي',
    schoolVariant: true,
    refs: [{ doc: 'a1150n.pdf', section: 'الجد مع الأم', page: null }],
  },
  FARD_GRANDMOTHER: {
    title_ar: 'فرض الجدة أو الجدات: السدس يشتركن فيه',
    basis: 'حديث المغيرة بن شعبة ومحمد بن مسلمة: أعطاها رسول الله ﷺ السدس (أبو داود والترمذي)',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الجدة', page: null }],
  },
  FARD_DAUGHTERS: {
    title_ar: 'فرض البنت: النصف للواحدة، والثلثان للاثنتين فأكثر',
    basis: '﴿فَإِن كُنَّ نِسَاءً فَوْقَ اثْنَتَيْنِ فَلَهُنَّ ثُلُثَا مَا تَرَكَ وَإِن كَانَتْ وَاحِدَةً فَلَهَا النِّصْفُ﴾ [النساء: 11]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - البنات', page: null }],
  },
  FARD_SONS_DAUGHTERS: {
    title_ar: 'فرض بنت الابن: النصف أو الثلثان عند عدم البنات',
    basis: 'قياساً على البنات بالإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - بنات الابن', page: null }],
  },
  TAKMILA_SONS_DAUGHTER: {
    title_ar: 'بنت الابن مع البنت الواحدة: السدس تكملة للثلثين',
    basis: 'قضاء ابن مسعود: «للابنة النصف، ولابنة الابن السدس تكملة الثلثين» (البخاري)',
    refs: [{ doc: 'a1150n.pdf', section: 'بنات الابن مع البنت', page: null }],
  },
  FARD_FULL_SISTERS: {
    title_ar: 'فرض الأخت الشقيقة: النصف للواحدة والثلثان للاثنتين فأكثر',
    basis: '﴿إِنِ امْرُؤٌ هَلَكَ لَيْسَ لَهُ وَلَدٌ وَلَهُ أُخْتٌ فَلَهَا نِصْفُ مَا تَرَكَ ... فَإِن كَانَتَا اثْنَتَيْنِ فَلَهُمَا الثُّلُثَانِ﴾ [النساء: 176]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الأخوات الشقيقات', page: null }],
  },
  FARD_PATERNAL_SISTERS: {
    title_ar: 'فرض الأخت لأب: النصف أو الثلثان عند عدم الشقيقات',
    basis: 'آية الكلالة [النساء: 176] بالإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - الأخوات لأب', page: null }],
  },
  TAKMILA_PATERNAL_SISTER: {
    title_ar: 'الأخت لأب مع الشقيقة الواحدة: السدس تكملة للثلثين',
    basis: 'قياساً على بنت الابن مع البنت، بالإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'الأخوات لأب مع الشقيقة', page: null }],
  },
  FARD_MATERNAL_SIBLINGS: {
    title_ar: 'فرض أولاد الأم: السدس للواحد، والثلث للاثنين فأكثر بالتساوي ذكوراً وإناثاً',
    basis: '﴿وَإِن كَانَ رَجُلٌ يُورَثُ كَلَالَةً أَوِ امْرَأَةٌ وَلَهُ أَخٌ أَوْ أُخْتٌ فَلِكُلِّ وَاحِدٍ مِّنْهُمَا السُّدُسُ فَإِن كَانُوا أَكْثَرَ مِن ذَلِكَ فَهُمْ شُرَكَاءُ فِي الثُّلُثِ﴾ [النساء: 12]',
    refs: [{ doc: 'a1150n.pdf', section: 'أصحاب الفروض - أولاد الأم', page: null }],
  },

  // ---------- Residuaries (التعصيب) ----------
  ASABA_BINAFS: {
    title_ar: 'العصبة بالنفس: يأخذ الأقرب جهةً ثم درجةً ثم قوةً ما بقي بعد الفروض',
    basis: 'حديث «ألحقوا الفرائض بأهلها فما بقي فلأولى رجل ذكر» (متفق عليه)',
    refs: [{ doc: 'a1150n.pdf', section: 'العصبات - العصبة بالنفس', page: null }],
  },
  ASABA_BILGHAYR: {
    title_ar: 'العصبة بالغير: البنت وبنت الابن والأخت مع أخيها، للذكر مثل حظ الأنثيين',
    basis: '﴿يُوصِيكُمُ اللَّهُ فِي أَوْلَادِكُمْ لِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ﴾ [النساء: 11]، ﴿وَإِن كَانُوا إِخْوَةً رِّجَالًا وَنِسَاءً فَلِلذَّكَرِ مِثْلُ حَظِّ الْأُنثَيَيْنِ﴾ [النساء: 176]',
    refs: [{ doc: 'a1150n.pdf', section: 'العصبات - العصبة بالغير', page: null }],
  },
  ASABA_MAALGHAYR: {
    title_ar: 'العصبة مع الغير: الأخوات الشقيقات أو لأب مع البنات أو بنات الابن',
    basis: 'قضاء ابن مسعود في البخاري: «وما بقي فللأخت»',
    refs: [{ doc: 'a1150n.pdf', section: 'العصبات - العصبة مع الغير', page: null }],
  },
  FATHER_FARD_AND_ASABA: {
    title_ar: 'الأب أو الجد مع الفرع الوارث المؤنث فقط: السدس فرضاً والباقي تعصيباً',
    basis: 'آية النساء 11 مع حديث «فما بقي فلأولى رجل ذكر»',
    refs: [{ doc: 'a1150n.pdf', section: 'الأب صاحب فرض وتعصيب', page: null }],
  },
  ASABA_NO_RESIDUE: {
    title_ar: 'العاصب يسقط إذا استغرقت الفروض التركة',
    basis: 'مقتضى حديث «فما بقي فلأولى رجل ذكر»',
    refs: [{ doc: 'a1150n.pdf', section: 'العصبات', page: null }],
  },

  // ---------- Exclusion (الحجب) ----------
  HAJB_SONS_SON_BY_SON: {
    title_ar: 'يحجب الابنُ ابنَ الابن وبنتَ الابن',
    basis: 'الأقرب درجة يحجب الأبعد من جهته',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب', page: null }],
  },
  HAJB_SONS_DAUGHTER_BY_TWO_DAUGHTERS: {
    title_ar: 'تسقط بنت الابن باستكمال البنات الثلثين ما لم يعصّبها ابن ابن',
    basis: 'استكمال فرض البنات الثلثين، بالإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - بنات الابن', page: null }],
  },
  HAJB_GRANDFATHER_BY_FATHER: {
    title_ar: 'يحجب الأبُ الجدَّ',
    basis: 'الأقرب يحجب الأبعد',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب', page: null }],
  },
  HAJB_GRANDMOTHERS_BY_MOTHER: {
    title_ar: 'تحجب الأمُّ الجداتِ مطلقاً، والقُربى تحجب البُعدى',
    basis: 'الإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - الجدات', page: null }],
  },
  HAJB_PATERNAL_GM_BY_FATHER: {
    title_ar: 'يحجب الأبُ الجدةَ من جهته (أم الأب)',
    basis: 'مذهب الحنفية والمالكية والشافعية؛ وعند الحنابلة ترث معه',
    schoolVariant: true,
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - الجدات', page: null }],
  },
  HAJB_MATERNAL_SIBLINGS: {
    title_ar: 'يحجب أولادَ الأم الفرعُ الوارث مطلقاً والأصلُ الوارث المذكر (الأب والجد)',
    basis: 'آية الكلالة [النساء: 12]: الكلالة من لا ولد له ولا والد',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - أولاد الأم', page: null }],
  },
  HAJB_SIBLINGS_BY_DESC_AND_FATHER: {
    title_ar: 'يحجب الإخوةَ الأشقاء ولأب: الابنُ وابنُ الابن والأبُ',
    basis: 'الإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - الإخوة', page: null }],
  },
  HAJB_SIBLINGS_BY_GRANDFATHER: {
    title_ar: 'الجد يحجب الإخوة والأخوات مطلقاً (مذهب أبي حنيفة)',
    basis: 'قول أبي بكر الصديق وابن عباس، وعليه الفتوى عند الحنفية؛ وقال الصاحبان والجمهور بالمقاسمة',
    schoolVariant: true,
    refs: [{ doc: 'a1150n.pdf', section: 'الجد والإخوة', page: null }],
  },
  HAJB_PATERNAL_SIBLINGS: {
    title_ar: 'يحجب الإخوةَ لأب: الأخُ الشقيق، والأختُ الشقيقة إذا صارت عصبة مع الغير',
    basis: 'الأقوى قرابة يحجب الأضعف في الجهة والدرجة الواحدة',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - الإخوة لأب', page: null }],
  },
  HAJB_PATERNAL_SISTER_BY_TWO_FULL: {
    title_ar: 'تسقط الأخت لأب باستكمال الشقيقات الثلثين ما لم يعصّبها أخ لأب',
    basis: 'الإجماع',
    refs: [{ doc: 'a1150n.pdf', section: 'الحجب - الأخوات لأب', page: null }],
  },
  HAJB_ASABA_ORDER: {
    title_ar: 'العاصب الأقرب يحجب العاصب الأبعد (البنوة ثم الأبوة ثم الأخوة ثم العمومة)',
    basis: 'حديث «فلأولى رجل ذكر»',
    refs: [{ doc: 'a1150n.pdf', section: 'ترتيب العصبات', page: null }],
  },
  HAJB_DHAWU_ARHAM: {
    title_ar: 'لا يرث ذوو الأرحام مع صاحب فرض (غير الزوجين) ولا مع عاصب',
    basis: 'المذهب الحنفي في توريث ذوي الأرحام',
    refs: [{ doc: 'a1150n.pdf', section: 'ذوو الأرحام', page: null }],
  },

  // ---------- Adjustments ----------
  AWL: {
    title_ar: 'العَوْل: زيادة السهام على أصل المسألة فتنقص الأنصبة بنسبتها',
    basis: 'قضاء عمر بن الخطاب رضي الله عنه بمشورة الصحابة',
    refs: [{ doc: 'a1150n.pdf', section: 'العول', page: null }],
  },
  RADD: {
    title_ar: 'الرد: يُرد الباقي على أصحاب الفروض بنسبة فروضهم عدا الزوجين',
    basis: 'مذهب الحنفية والحنابلة؛ وقوله تعالى ﴿وَأُولُو الْأَرْحَامِ بَعْضُهُمْ أَوْلَى بِبَعْضٍ﴾ [الأنفال: 75]',
    refs: [{ doc: 'a1150n.pdf', section: 'الرد', page: null }],
  },
  RADD_ON_SPOUSE: {
    title_ar: 'الرد على أحد الزوجين عند عدم غيره من الورثة وذوي الأرحام',
    basis: 'أفتى به متأخرو الحنفية لفساد بيت المال؛ والأصل في المذهب أنه لا يُرد على الزوجين',
    schoolVariant: true,
    refs: [{ doc: 'a1150n.pdf', section: 'الرد على الزوجين', page: null }],
  },
  DHAWU_ARHAM: {
    title_ar: 'توريث ذوي الأرحام عند عدم أصحاب الفروض (غير الزوجين) والعصبات',
    basis: '﴿وَأُولُو الْأَرْحَامِ بَعْضُهُمْ أَوْلَى بِبَعْضٍ﴾ [الأنفال: 75]؛ وحديث «الخال وارث من لا وارث له»',
    refs: [{ doc: 'a1150n.pdf', section: 'ذوو الأرحام', page: null }],
  },
  BAYT_AL_MAL: {
    title_ar: 'بيت المال: يؤول إليه ما لا مستحق له بعد استيفاء مراتب المستحقين',
    basis: 'المذهب الحنفي: بعد ذوي الأرحام ومولى الموالاة والمقر له بالنسب والموصى له بما زاد على الثلث',
    refs: [{ doc: 'a1150n.pdf', section: 'بيت المال', page: null }],
  },

  // ---------- Named / special cases ----------
  MUSHTARAKA_HANAFI: {
    title_ar: 'المسألة المشتركة (الحِماريّة): لا يشارك الأشقاءُ أولادَ الأم عند الحنفية',
    basis: 'قول عمر الأول وعلي وابن مسعود، وبه أخذ الحنفية والحنابلة؛ وقال المالكية والشافعية بالتشريك',
    schoolVariant: true,
    refs: [{ doc: 'a1150n.pdf', section: 'المسألة المشتركة', page: null }],
  },
  AKDARIYYA_NOT_APPLICABLE: {
    title_ar: 'المسألة الأكدرية لا ترد عند الحنفية لأن الجد يحجب الأخت',
    basis: 'مبني على قول أبي حنيفة في حجب الإخوة بالجد',
    schoolVariant: true,
    refs: [{ doc: 'a1150n.pdf', section: 'الأكدرية', page: null }],
  },
};

export function rule(id) {
  const r = RULES[id];
  if (!r) throw new Error(`Unknown rule id: ${id}`);
  return { id, ...r };
}
