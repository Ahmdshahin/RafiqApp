// اختبارات المواسم (web/core/seasons.js) بتقويم هجري مُصطنع معروف الحدود
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctxVm = vm.createContext({});
for (const f of ['dates.js', 'scoring.js', 'hilal.js', 'seasons.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/core', f), 'utf8'), ctxVm, { filename: f });
}
const { addDays } = vm.runInContext('({ addDays })', ctxVm);
const Seasons = vm.runInContext('Seasons', ctxVm);
const Scoring = vm.runInContext('Scoring', ctxVm);
const plain = o => JSON.parse(JSON.stringify(o));

// تقويم مصطنع: 2027-01-01 = ١ رجب ١٤٤٨؛ رجب ٣٠، شعبان ٢٩، رمضان ٣٠، شوال ٢٩
const START = '2027-01-01';
const MONTHS = [[7, 30], [8, 29], [9, 30], [10, 29], [11, 30]];
const H = {};
{
  let k = addDays(START, -29);
  for (let d = 1; d <= 29; d++, k = addDays(k, 1)) H[k] = { y: 1448, m: 6, d };
  for (const [m, len] of MONTHS) for (let d = 1; d <= len; d++, k = addDays(k, 1)) H[k] = { y: 1448, m, d };
}
const keyOfH = (m, d) => Object.keys(H).find(k => H[k].m === m && H[k].d === d);
const hijri = k => H[k] || { y: 1447, m: 1, d: 1 };

function makeCtx({ days = {}, settings = {}, startDate = '2026-01-01' } = {}) {
  return {
    hijri, startDate,
    getDay: k => days[k] || { v: {} },
    settings: { gender: 'male', ramadanAuto: true, targets: {}, ...settings },
  };
}

test('طول الشهر وبدايته', () => {
  const c = makeCtx();
  assert.equal(Seasons.monthLength(c, keyOfH(8, 10)), 29);
  assert.equal(Seasons.monthLength(c, keyOfH(9, 30)), 30);
  assert.equal(Seasons.monthStart(c, keyOfH(9, 17)), keyOfH(9, 1));
});

test('المواسم: رجب، شعبان، رمضان والعشر الأواخر ونافذة زكاة الفطر', () => {
  const c = makeCtx();
  const i = (m, d) => Seasons.info(c, keyOfH(m, d));
  assert.equal(i(7, 1).rajab, true);
  assert.equal(i(8, 29).shaban, true);
  assert.equal(i(9, 19).last10, false);
  assert.equal(i(9, 20).last10, true);
  assert.equal(i(9, 27).fitr, false);
  assert.equal(i(9, 28).fitr, true);
  assert.equal(i(10, 1).fitr, true);
  assert.equal(i(10, 2).fitr, false);
  // إيقاف وضع رمضان يُخفي بطاقات رمضان كلها
  const off = makeCtx({ settings: { ramadanAuto: false } });
  assert.equal(Seasons.info(off, keyOfH(9, 25)).ramadan, false);
  assert.equal(Seasons.info(off, keyOfH(9, 29)).fitr, false);
});

test('الأيام المتبقية على رمضان', () => {
  const c = makeCtx();
  assert.equal(Seasons.daysToRamadan(c, keyOfH(8, 29)), 1);
  assert.equal(Seasons.daysToRamadan(c, keyOfH(8, 1)), 29);
  assert.equal(Seasons.daysToRamadan(c, keyOfH(10, 5)), null);
  assert.ok(Seasons.daysToRamadan(c, keyOfH(6, 20), 385) > 62);
});

test('خطة الختم: الوِرد المقترح يُعاد توزيعه على الأيام الباقية', () => {
  const k1 = keyOfH(9, 1), k10 = keyOfH(9, 10);
  const days = {};
  for (let k = k1; k <= k10; k = addDays(k, 1)) days[k] = { v: { quran: 10 } };
  const p = Seasons.khatma(makeCtx({ days }), k10);
  assert.equal(p.read, 100);
  assert.equal(p.left, 504);
  assert.equal(p.daysLeft, 20);
  assert.equal(p.perDay, Math.ceil((504 + 10) / 21)); // يشمل ما قُرئ اليوم
  assert.equal(Seasons.khatma(makeCtx(), keyOfH(8, 5)), null);
  // أول يوم بلا قراءة: ٦٠٤ على ٣٠ يوماً
  assert.equal(Seasons.khatma(makeCtx(), k1).perDay, 21);
});

test('الختم المكتمل', () => {
  const days = { [keyOfH(9, 2)]: { v: { quran: 604 } } };
  const p = Seasons.khatma(makeCtx({ days }), keyOfH(9, 3));
  assert.equal(p.done, true);
  assert.equal(p.perDay, 0);
});

test('القضاء: الباقي يقل بكل يوم مسجّل من يوم كتابة العدد', () => {
  const s = keyOfH(8, 3);
  const days = { [keyOfH(8, 4)]: { v: { fast_qada: true } }, [keyOfH(8, 6)]: { v: { fast_qada: true } } };
  const c = makeCtx({ days, settings: { qada: { n: 5, since: s, y: 1447 } } });
  assert.equal(Seasons.qadaLeft(c, keyOfH(8, 3)), 5);
  assert.equal(Seasons.qadaLeft(c, keyOfH(8, 5)), 4);
  assert.equal(Seasons.qadaLeft(c, keyOfH(8, 10)), 3);
  assert.equal(Seasons.qadaLeft(makeCtx(), keyOfH(8, 10)), 0);
});

test('القضاء: كتابة العدد ثم تسجيل صوم اليوم نفسه يخصمه', () => {
  const today = keyOfH(8, 6);
  const days = {};
  const settings = {};
  const c = makeCtx({ days, settings });
  c.settings.qada = plain(Seasons.setQada(c, 3, today));
  assert.equal(Seasons.qadaLeft(c, today), 3);
  days[today] = { v: { fast_qada: true } };       // سجّل قضاء اليوم بعد كتابة العدد
  assert.equal(Seasons.qadaLeft(c, today), 2);
});

test('القضاء: تعديل العدد في يوم سُجّل صومه لا يخصمه مرتين', () => {
  const today = keyOfH(8, 6);
  const days = { [today]: { v: { fast_qada: true } } };
  const settings = {};
  const c = makeCtx({ days, settings });
  c.settings.qada = plain(Seasons.setQada(c, 3, today));   // صام اليوم ثم كتب «بقي ٣»
  assert.equal(Seasons.qadaLeft(c, today), 3);
  delete days[today];                                     // ألغى تسجيل اليوم: لم يصمه إذن
  assert.equal(Seasons.qadaLeft(c, today), 4);
  assert.equal(Seasons.setQada(c, 99, today).n, 30);
});

test('القضاء: سنة رمضان المقضي، وبقاء السجل بعد الإتمام', () => {
  const c = makeCtx();
  assert.equal(Seasons.lastRamadanYear(c, keyOfH(8, 6)), 1447);   // في شعبان: رمضان الماضي
  assert.equal(Seasons.lastRamadanYear(c, keyOfH(10, 8)), 1448);  // في شوال: رمضان الذي انتهى
  const settings = { qada: plain(Seasons.setQada(c, 0, keyOfH(10, 8))) };
  const c2 = makeCtx({ settings });
  assert.equal(Seasons.qadaFor(c2, 1448), true);
  assert.equal(Seasons.qadaFor(c2, 1449), false);
  assert.equal(Seasons.qadaLeft(c2, keyOfH(10, 9)), 0);
});

test('اقتراح القضاء من أيام العذر والسفر في رمضان الماضي', () => {
  const days = {
    [keyOfH(9, 3)]: { v: {}, excuse: true },
    [keyOfH(9, 4)]: { v: {}, excuse: true },
    [keyOfH(9, 6)]: { v: {}, excuseOff: true },   // العذر يستمر وحده: ٣ و٤ و٥ ثم انتهى
    [keyOfH(9, 8)]: { v: {}, travel: true },
    [keyOfH(9, 9)]: { v: { fast_ramadan: true }, travel: true },   // صام مع السفر
  };
  const female = Seasons.lastRamadanMissed(makeCtx({ days, settings: { gender: 'female' } }), keyOfH(10, 10));
  assert.deepEqual(plain(female), { y: 1448, missed: 4, total: 30 });
  // العذر لا يُحتسب لحسابات الذكور
  assert.equal(Seasons.lastRamadanMissed(makeCtx({ days }), keyOfH(10, 10)).missed, 1);
  // قبل أي رمضان مسجّل
  assert.equal(Seasons.lastRamadanMissed(makeCtx({ startDate: keyOfH(7, 1) }), keyOfH(8, 1)), null);
});

test('صيام التطوع في شعبان', () => {
  const days = { [keyOfH(7, 29)]: { v: { fast_vol: true } }, [keyOfH(8, 2)]: { v: { fast_vol: true } }, [keyOfH(8, 5)]: { v: { fast_vol: true } } };
  assert.equal(Seasons.shabanFasts(makeCtx({ days }), keyOfH(8, 10)), 2);
});

test('بنود العشر الأواخر تظهر من اليوم العشرين فقط', () => {
  const item = { id: 'qadr_dua', type: 'check', good: true, ram: true, l10: true };
  const c = { ...makeCtx(), hijriMonth: k => hijri(k).m };
  assert.equal(Scoring.visibleOn(c, item, keyOfH(9, 19)), false);
  assert.equal(Scoring.visibleOn(c, item, keyOfH(9, 20)), true);
  assert.equal(Scoring.counts(c, item, keyOfH(9, 25), { v: {} }), false); // خارج النسبة
});

/* ---------- شاشة رمضان ---------- */
const Hilal = vm.runInContext('Hilal', ctxVm);
test('ضبط أول رمضان وآخره: ٢٩ أو ٣٠ يوماً في كل احتمال، بلا فجوة', () => {
  for (const s of [-1, 0, 1]) for (const n of [null, 29, 30]) {
    const map = { 1448: { s, n } }, h = k => Hilal.adjust(hijri, k, map), days = Object.keys(H).filter(k => h(k).m === 9);
    assert.ok(days.length === (n || 30 - Math.max(0, s)), `s=${s} n=${n}: ${days.length}`);
    assert.equal(days[0], addDays(keyOfH(9, 1), s));
    assert.deepEqual(days.map(k => h(k).d), days.map((_, i) => i + 1));
    assert.equal(h(addDays(days[0], -1)).m, 8);
    assert.deepEqual(plain(h(addDays(days.at(-1), 1))), { y: 1448, m: 10, d: 1 });
    for (const k of Object.keys(H)) if (![8, 9, 10].includes(H[k].m)) assert.equal(h(k), H[k]);
  }
});
test('بلا ضبط أو بضبط تالف: التقويم كما هو', () => {
  for (const map of [undefined, null, {}, { 1448: { s: 0, n: null } }, { 1448: { s: 9, n: 12 } }, { 1448: 5 }, { 1447: { s: 1 } }])
    for (const k of Object.keys(H)) assert.equal(Hilal.adjust(hijri, k, map), H[k]);
  assert.deepEqual(plain(Hilal.set({ 1447: { s: 1, n: null } }, 1448, { s: -1 })), { 1447: { s: 1, n: null }, 1448: { s: -1, n: null } });
  assert.deepEqual(plain(Hilal.set({ 1448: { s: -1, n: null } }, 1448, { s: 0 })), {});
});
test('ختمتان وثلاث', () => {
  const k = keyOfH(9, 1);
  assert.deepEqual([1, 2, 3, 9].map(n => Seasons.khatma(makeCtx({ settings: { ramKhatma: n } }), k).perDay), [21, 41, 61, 21]);
});
test('الشهر والحصاد: صيام وعذر وسفر وتراويح والعشر', () => {
  const days = { [keyOfH(9, 1)]: { v: { fast_ramadan: 1, taraweeh: 8, quran: 20 } }, [keyOfH(9, 2)]: { v: {}, travel: true }, [keyOfH(9, 3)]: { v: { fast_ramadan: 1 }, travel: true },
    [keyOfH(9, 20)]: { v: { qiyam: 1 } }, [keyOfH(9, 29)]: { v: { taraweeh: 2 } }, [keyOfH(9, 30)]: { v: { taraweeh: 2 } } };
  const c = makeCtx({ days, startDate: START }), m = Seasons.month(c, keyOfH(9, 5), keyOfH(9, 4));
  assert.deepEqual(plain(m.days.slice(0, 5).map(x => x.state)), ['fast', 'ex', 'fast', 'now', 'up']);
  assert.deepEqual([m.fasted, m.missed, m.nights, m.pages], [2, 1, 1, 20]);
  assert.equal(Seasons.past(c, keyOfH(9, 30)).length, 0);
  const p = Seasons.past(c, keyOfH(10, 5));
  assert.deepEqual([p.length, p[0].y, p[0].nights10, p[0].fasted], [1, 1448, 2, 2]);
  assert.equal(Seasons.past(makeCtx({ startDate: START }), keyOfH(10, 5)).length, 0);
});
test('العدّاد: نهاراً وليلاً وبعد منتصف الليل وليلة العيد', () => {
  const c = makeCtx(), at = (k, h) => new Date(`${k}T${h}:00Z`), k = keyOfH(9, 7), pt = { fajr: at(k, '03:00'), maghrib: at(k, '15:00') }, nx = { fajr: at(addDays(k, 1), '03:00') };
  const r = (h, kk = k) => { const x = Seasons.clock(c, kk, at(k, h), pt, nx); return x && [x.to, x.night, x.day]; };
  assert.deepEqual(r('10:00'), ['maghrib', 0, k]);
  assert.deepEqual(r('16:00'), ['fajr', 8, k]);
  assert.deepEqual(r('01:00'), ['fajr', 7, addDays(k, -1)]);
  assert.deepEqual(r('16:00', keyOfH(9, 30)), ['eid', 0, keyOfH(9, 30)]);
  assert.equal(r('10:00', keyOfH(8, 3)), null);
  assert.equal(Seasons.clock(c, k, at(k, '16:00'), pt, null).at, null);
  assert.equal(Seasons.clock(c, k, at(k, '16:00'), null, null), null);
});
