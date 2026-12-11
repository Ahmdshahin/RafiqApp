// اختبارات وحدة لطبقة النواة (web/core) — بلا متصفح ولا مكتبات: node --test tests/unit
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// ملفات النواة سكربتات عادية تتشارك النطاق العام كما في المتصفح؛ نحمّلها في سياق واحد
const ctxVm = vm.createContext({});
for (const f of ['dates.js', 'scoring.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/core', f), 'utf8'), ctxVm, { filename: f });
}
const D = vm.runInContext('({ addDays, weekStart, periodStart, periodEnd, shiftPeriod, periodKeys, dateOf })', ctxVm);
const Scoring = vm.runInContext('Scoring', ctxVm);
// الكائنات القادمة من سياق vm لها نماذج أولية مختلفة؛ نقارن قيمها فقط
const plain = o => JSON.parse(JSON.stringify(o));

/* ---------- كتالوج صغير يحاكي بنية البنود ---------- */
const it = (id, type, extra = {}) => ({ id, type, good: false, ram: false, ...extra });
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const prayerItems = PRAYERS.map(id => it(id, 'prayer', { ex: true }));
const quran = it('quran', 'pages', { ex: true });
const witr = it('witr', 'check', { tr: true });
const taraweeh = it('taraweeh', 'check', { ram: true });
const tasbeeh = it('tasbeeh', 'count', { min: 33, full: 100 });
const sadaqa = it('sadaqa', 'times', { good: true });
const SECTIONS = [
  { name: 'الصلوات', items: prayerItems },
  { name: 'الورد', items: [quran, witr, tasbeeh] },
  { name: 'رمضان', ram: true, items: [taraweeh] },
  { name: 'الخير', good: true, items: [sadaqa] },
];
const ALL = SECTIONS.flatMap(s => s.items);
const BY_ID = Object.fromEntries(ALL.map(i => [i.id, i]));
const DAILY = ALL.filter(i => !i.good);

function makeCtx({ days = {}, settings = {}, startDate = '2026-01-01', today = '2026-12-31', ramadan = [] } = {}) {
  return {
    settings: { gender: 'male', ramadanAuto: true, quranTarget: 2, targets: {}, ...settings },
    startDate, today,
    getDay: k => days[k] || { v: {} },
    hijriMonth: k => (ramadan.includes(k) ? 9 : 1),
    catalog: { DAILY, BY_ID, SECTIONS, PRAYERS },
  };
}

/* ---------- التواريخ ---------- */
test('الأسبوع يبدأ السبت', () => {
  assert.equal(D.weekStart('2026-12-09'), '2026-12-05'); // الأربعاء ← السبت
  assert.equal(D.weekStart('2026-12-05'), '2026-12-05');
  assert.equal(D.weekStart('2026-12-04'), '2026-11-28'); // الجمعة آخر الأسبوع السابق
});

test('حدود الشهر والتنقل بين الفترات', () => {
  assert.equal(D.periodStart('month', '2026-02-17'), '2026-02-01');
  assert.equal(D.periodEnd('month', '2028-02-01'), '2028-02-29'); // سنة كبيسة
  assert.equal(D.shiftPeriod('month', '2026-01-01', -1), '2025-12-01');
  assert.equal(D.periodKeys('week', '2026-12-05').length, 7);
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
});

/* ---------- القواعد ---------- */
test('اكتمال البند حسب نوعه', () => {
  const c = makeCtx({ settings: { quranTarget: 3 } });
  assert.equal(Scoring.isDone(c, tasbeeh, 33), false); // أقل من عدد الإكمال
  assert.equal(Scoring.isDone(c, tasbeeh, 100), true);
  assert.equal(Scoring.isDone(c, quran, 2), false);
  assert.equal(Scoring.isDone(c, quran, 3), true);
  assert.equal(Scoring.isDone(c, it('x', 'counter'), { n: 50, d: false }), false);
  assert.equal(Scoring.isDone(c, it('x', 'counter'), { n: 50, d: true }), true);
  assert.equal(Scoring.isDone(c, BY_ID.fajr, undefined), false);
});

test('هدف الورد صفر يُعامَل كصفحة واحدة', () => {
  const c = makeCtx({ settings: { quranTarget: 0 } });
  assert.equal(Scoring.isDone(c, quran, 1), true);
});

test('أيام العذر للإناث فقط، والسفر يُسقط بنود السفر', () => {
  const day = { v: {}, excuse: true, travel: true };
  const male = makeCtx(), female = makeCtx({ settings: { gender: 'female' } });
  assert.equal(Scoring.applicable(male, BY_ID.fajr, day), true);
  assert.equal(Scoring.applicable(female, BY_ID.fajr, day), false);
  assert.equal(Scoring.applicable(male, witr, day), false);
});

test('بنود رمضان تظهر في رمضان فقط وحين يكون التفعيل التلقائي مشغّلاً', () => {
  const k = '2026-03-01';
  assert.equal(Scoring.visibleOn(makeCtx({ ramadan: [k] }), taraweeh, k), true);
  assert.equal(Scoring.visibleOn(makeCtx(), taraweeh, k), false);
  assert.equal(Scoring.visibleOn(makeCtx({ ramadan: [k], settings: { ramadanAuto: false } }), taraweeh, k), false);
});

test('البند المُلغى من المستهدفات لا يُحسب، وبنود الخير لا تدخل النسبة', () => {
  const c = makeCtx({ settings: { targets: { witr: false } } });
  assert.equal(Scoring.counts(c, witr, '2026-05-01', { v: {} }), false);
  assert.equal(Scoring.counts(c, sadaqa, '2026-05-01', { v: {} }), false);
});

/* ---------- المقاييس ---------- */
test('نسبة اليوم والفترة', () => {
  const days = { '2026-05-01': { v: { fajr: 'first', dhuhr: 'alone', quran: 2, witr: true } } };
  const c = makeCtx({ days });
  assert.deepEqual(plain(Scoring.dayProgress(c, '2026-05-01')), { done: 4, total: 8 });
  assert.equal(Scoring.overallRate(c, ['2026-05-01', '2026-05-02']), 4 / 16);
  assert.equal(Scoring.overallRate(c, ['2025-05-01']), null); // قبل تاريخ البداية
  assert.equal(Scoring.loggedDays(c, ['2026-05-01', '2026-05-02']), 1);
});

test('إحصاء الصلوات: المسجد والقضاء', () => {
  const days = { '2026-05-01': { v: { fajr: 'first', dhuhr: 'jamaa', asr: 'alone', maghrib: 'qada' } } };
  const s = Scoring.prayerStats(makeCtx({ days }), ['2026-05-01']);
  assert.equal(s.app, 5);
  assert.equal(s.performed, 4);
  assert.equal(s.commit, 4 / 5);
  assert.equal(s.mosque, 2 / 4);
  assert.equal(s.qada, 1);
  assert.equal(s.per.isha, 0);
});

test('الورد: الصفحات مقابل الهدف، ولا يتجاوز ١٠٠٪', () => {
  const days = { '2026-05-01': { v: { quran: 10 } }, '2026-05-02': { v: {} } };
  const q = Scoring.quranStats(makeCtx({ days, settings: { quranTarget: 4 } }), ['2026-05-01', '2026-05-02']);
  assert.deepEqual(plain(q), { pages: 10, goal: 8, rate: 1 });
});

test('مجموع المرات يعدّ القيم المنطقية مرة واحدة', () => {
  const days = { '2026-05-01': { v: { sadaqa: 3 } }, '2026-05-02': { v: { sadaqa: true } } };
  assert.equal(Scoring.sumTimes(makeCtx({ days }), 'sadaqa', ['2026-05-01', '2026-05-02']), 4);
});

test('أيام العذر تستمر وحدها حتى تُنهى، وبحد أقصى', () => {
  const days = {
    '2027-03-01': { v: {}, excuse: true },
    '2027-03-05': { v: {}, excuseOff: true },
    '2027-04-01': { v: {}, excuse: true },
  };
  const ctx = gender => ({ settings: { gender, targets: {} }, getDay: k => days[k] || { v: {} } });
  const f = ctx('female'), info = k => plain(Scoring.excuseInfo(f, k));
  assert.deepEqual(info('2027-02-28'), { on: false, n: 0, capped: false });
  assert.deepEqual(info('2027-03-01'), { on: true, n: 1, capped: false });
  assert.deepEqual(info('2027-03-04'), { on: true, n: 4, capped: false });   // بلا علامة: ورث العذر
  assert.equal(info('2027-03-05').on, false);                                // انتهت
  assert.equal(info('2027-03-10').on, false);
  // بلا إنهاء: ١٥ يوماً ثم يتوقف ويُسأل
  assert.deepEqual(info('2027-04-15'), { on: true, n: 15, capped: false });
  assert.deepEqual(info('2027-04-16'), { on: false, n: 0, capped: true });
  assert.equal(info('2027-04-22').capped, true);
  assert.equal(info('2027-04-23').capped, false);
  // قبل بدء الوراثة: العلامة القديمة لا تمتد لما بعدها
  const old = { settings: { gender: 'female', targets: {} }, getDay: k => (k === '2026-11-01' ? { v: {}, excuse: true } : { v: {} }) };
  assert.equal(Scoring.excuseInfo(old, '2026-11-01').on, true);
  assert.equal(Scoring.excuseInfo(old, '2026-11-02').on, false);
  // علامة قديمة (قبل بدء الوراثة) لا تمتد حتى لما بعد البدء
  const old2 = { settings: { gender: 'female', targets: {} }, getDay: k => (k === '2026-12-09' ? { v: {}, excuse: true } : { v: {} }) };
  assert.equal(Scoring.excuseInfo(old2, '2026-12-10').on, false);
  // فريضة مسجّلة في يوم موروث تنهي العذر
  const logged = { settings: { gender: 'female', targets: {} }, getDay: k => (k === '2027-05-01' ? { v: {}, excuse: true } : k === '2027-05-03' ? { v: { dhuhr: 'jamaa' } } : { v: {} }) };
  assert.equal(Scoring.excuseInfo(logged, '2027-05-02').on, true);
  assert.equal(Scoring.excuseInfo(logged, '2027-05-03').on, false);
  assert.equal(Scoring.excuseInfo(logged, '2027-05-04').on, false);
  // للذكور لا شيء
  assert.equal(Scoring.excuseInfo(ctx('male'), '2027-03-02').on, false);
  // البنود: الصلاة تخرج من النسبة في يوم موروث، والورد يخرج فقط بالإعداد
  const fajr = { id: 'fajr', type: 'prayer', ex: true }, q = { id: 'quran', type: 'pages' };
  assert.equal(Scoring.applicable(f, fajr, { v: {} }, '2027-03-03'), false);
  assert.equal(Scoring.applicable(f, q, { v: {} }, '2027-03-03'), true);
  f.settings.excuseQuran = true;
  assert.equal(Scoring.applicable(f, q, { v: {} }, '2027-03-03'), false);
  assert.equal(Scoring.applicable(f, q, { v: {} }, '2027-03-06'), true);
});

/* ---------- يوم الجمعة ---------- */
test('الجمعة: النافلة القبلية خارج النسبة للرجل غير المسافر فقط، ومن تاريخ البدء', () => {
  const pre = it('dhuhr_pre', 'count', { min: 2, full: 4 });
  const ghusl = it('fri_ghusl', 'check', { good: true, fri: true, jm: true });
  const kahf = it('fri_kahf', 'check', { good: true, fri: true });
  const fri = '2026-12-18', sat = '2026-12-19', oldFri = '2026-12-04';
  const men = makeCtx(), women = makeCtx({ settings: { gender: 'female' } });
  const travel = makeCtx({ days: { [fri]: { v: {}, travel: true } } });
  assert.equal(Scoring.isJumuah(men, fri), true);
  assert.equal(Scoring.isJumuah(men, sat), false);
  assert.equal(Scoring.isJumuah(men, oldFri), false);   // قبل JUMUAH_FROM: لا تتغيّر النسب الماضية
  assert.equal(Scoring.isJumuah(women, fri), false);
  assert.equal(Scoring.isJumuah(travel, fri), false);
  assert.equal(Scoring.counts(men, pre, fri, { v: {} }), false);
  assert.equal(Scoring.counts(men, pre, sat, { v: {} }), true);
  assert.equal(Scoring.counts(men, pre, oldFri, { v: {} }), true);
  assert.equal(Scoring.counts(women, pre, fri, { v: {} }), true);
  assert.equal(Scoring.counts(travel, pre, fri, { v: {}, travel: true }), true);
  // سنن الجمعة: للجميع يوم الجمعة، والغسل والتبكير لمن تلزمه الجمعة
  assert.equal(Scoring.visibleOn(women, kahf, fri), true);
  assert.equal(Scoring.visibleOn(men, kahf, sat), false);
  assert.equal(Scoring.visibleOn(men, ghusl, fri), true);
  assert.equal(Scoring.visibleOn(women, ghusl, fri), false);
  assert.equal(Scoring.visibleOn(travel, ghusl, fri), false);
});
