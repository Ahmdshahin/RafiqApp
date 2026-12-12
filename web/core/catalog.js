'use strict';
/*
 * رفيق — كتالوج البنود: أقسام جدول اليوم وبنوده (بيانات خالصة، بلا واجهة ولا تخزين).
 * يُحمَّل قبل core/scoring.js و app.js، وتستعمله كل الطبقات للقراءة فقط.
 */
/* ============================================================
 * البنود
 * type: prayer | check | count | pages | counter | times
 * ex: يُستثنى من النسبة في أيام العذر
 * tr: يُستثنى من النسبة في السفر
 * after: من أذكار بعد الصلاة (للتأشير الجماعي)
 * ============================================================ */
const SECTIONS = [
  { id: 'ramadan', name: 'رمضان', ram: true, items: [
    { id: 'fast_ramadan', name: 'صيام رمضان', type: 'check', ex: 1, tr: 1 },
    { id: 'taraweeh', name: 'صلاة التراويح', type: 'count', min: 2, max: 20, step: 2, ex: 1 },
  ]},
  // العشر الأواخر: تظهر من ٢٠ رمضان، ولا تدخل في النسبة (انظر ui/seasons.js)
  { id: 'last10', name: 'العشر الأواخر', ram: true, l10: true, good: true, items: [
    { id: 'qadr_dua', name: 'دعاء ليلة القدر', type: 'check' },
    { id: 'itikaf', name: 'الاعتكاف', type: 'check' },
  ]},
  { id: 'fajr', name: 'الفجر', items: [
    { id: 'wake', name: 'أذكار الاستيقاظ', type: 'check' },
    { id: 'fajr_sunnah', name: 'سنة الفجر', type: 'count', min: 2, max: 2, step: 2, ex: 1 },
    { id: 'fajr', name: 'صلاة الفجر', type: 'prayer', ex: 1 },
    { id: 'fajr_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
    { id: 'morning', name: 'أذكار الصباح', type: 'check' },
  ]},
  { id: 'duha', name: 'الضحى', items: [
    { id: 'duha', name: 'صلاة الضحى', type: 'count', min: 2, max: 12, step: 2, ex: 1 },
  ]},
  { id: 'dhuhr', name: 'الظهر', items: [
    { id: 'dhuhr_pre', name: 'السنة القبلية', type: 'count', min: 2, max: 4, full: 4, step: 2, ex: 1, tr: 1 },
    { id: 'dhuhr', name: 'صلاة الظهر', type: 'prayer', ex: 1 },
    { id: 'dhuhr_post', name: 'السنة البعدية', type: 'count', min: 2, max: 4, step: 2, ex: 1, tr: 1 },
    { id: 'dhuhr_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
  ]},
  // سنن الجمعة: تظهر يوم الجمعة فقط ولا تدخل في النسبة؛ «الغسل والتبكير» لمن تلزمه الجمعة (jm) — انظر Scoring.isJumuah
  { id: 'friday', name: 'سنن الجمعة', good: true, fri: true, items: [
    { id: 'fri_ghusl', name: 'الغسل والتبكير', type: 'check', jm: 1, sub: 'والإنصات للخطبة' },
    { id: 'fri_kahf', name: 'سورة الكهف', type: 'check', sub: 'نورٌ ما بين الجمعتين' },
    { id: 'fri_dua', name: 'دعاء ساعة الإجابة', type: 'check', sub: 'آخر ساعة بعد العصر' },
  ]},
  { id: 'asr', name: 'العصر', items: [
    { id: 'asr', name: 'صلاة العصر', type: 'prayer', ex: 1 },
    { id: 'asr_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
    { id: 'evening', name: 'أذكار المساء', type: 'check' },
  ]},
  { id: 'maghrib', name: 'المغرب', items: [
    { id: 'maghrib', name: 'صلاة المغرب', type: 'prayer', ex: 1 },
    { id: 'maghrib_post', name: 'السنة البعدية', type: 'count', min: 2, max: 2, step: 2, ex: 1, tr: 1 },
    { id: 'maghrib_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
  ]},
  { id: 'isha', name: 'العشاء', items: [
    { id: 'isha', name: 'صلاة العشاء', type: 'prayer', ex: 1 },
    { id: 'isha_post', name: 'السنة البعدية', type: 'count', min: 2, max: 2, step: 2, ex: 1, tr: 1 },
    { id: 'isha_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
  ]},
  { id: 'night', name: 'قيام الليل والوتر', items: [
    { id: 'qiyam', name: 'قيام الليل', type: 'check', ex: 1 },
    { id: 'witr', name: 'الوتر', type: 'count', min: 1, max: 11, step: 2, ex: 1 },
    { id: 'sleep', name: 'أذكار النوم', type: 'check' },
  ]},
  { id: 'general', name: 'أعمال اليوم العامة', items: [
    { id: 'quran', name: 'الورد القرآني', type: 'pages' },
    { id: 'dhikr', name: 'الذكر والتسبيح', type: 'counter' },
    { id: 'istighfar', name: 'الاستغفار', type: 'counter' },
    { id: 'salawat', name: 'الصلاة على النبي ﷺ', type: 'counter' },
  ]},
  // قضاء رمضان: يظهر ما دام عليك أيام قضاء (أو سجّلت قضاءً في هذا اليوم)، ولا يدخل في النسبة
  { id: 'qada', name: 'قضاء رمضان', good: true, items: [
    { id: 'fast_qada', name: 'صيام قضاء', type: 'check', ex: 1 },
  ]},
  { id: 'good', name: 'أعمال الخير', good: true, items: [
    { id: 'sadaqa', name: 'الصدقة', type: 'times' },
    { id: 'rahim', name: 'صلة الرحم', type: 'times' },
    { id: 'birr', name: 'بر الوالدين', type: 'times' },
    { id: 'ihsan', name: 'الإحسان', type: 'times' },
    { id: 'sick', name: 'زيارة مريض', type: 'times' },
    { id: 'fast_vol', name: 'صيام تطوع', type: 'check' },
  ]},
];

const ITEMS = [];
const BY_ID = {};
for (const sec of SECTIONS) {
  for (const it of sec.items) {
    it.section = sec;
    it.good = !!sec.good;
    it.ram = !!sec.ram;
    it.l10 = !!sec.l10;
    it.fri = !!sec.fri;
    const generic = ['أذكار بعد الصلاة', 'السنة القبلية', 'السنة البعدية'].includes(it.name);
    it.label = generic ? `${it.name} (${sec.name})` : it.name;
    ITEMS.push(it);
    BY_ID[it.id] = it;
  }
}
const DAILY = ITEMS.filter(i => !i.good);
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_OPTS = [
  ['first', 'جماعة أولى'],
  ['jamaa', 'جماعة'],
  ['alone', 'فرادى'],
  ['qada', 'قضاء'],
];
