// اختبارات قواعد دمج المزامنة (web/core/merge.js): تثبّت سلوك sync.js كما كان قبل الاستخراج
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/core/merge.js'), 'utf8'), ctx, { filename: 'merge.js' });
const Merge = vm.runInContext('Merge', ctx);
const plain = o => JSON.parse(JSON.stringify(o));

test('اليوم: نسخة الخادم الأحدث تحلّ محل الجهاز بكل حقولها', () => {
  const r = Merge.day({ v: { fajr: 'alone' }, u: 100 }, { v: { fajr: 'first' }, excuse: true, travel: true, excuseOff: true, r: { q: 1 } }, 200);
  assert.deepEqual(plain(r), { take: { v: { fajr: 'first' }, u: 200, excuse: true, excuseOff: true, travel: true, r: { q: 1 } } });
});

test('اليوم: لا نسخة على الجهاز = تؤخذ نسخة الخادم', () => {
  assert.deepEqual(plain(Merge.day(undefined, { v: { quran: 3 } }, 5)), { take: { v: { quran: 3 }, u: 5 } });
});

test('اليوم: نفس الوقت = متطابقان، ونسخة الجهاز الأحدث تبقى', () => {
  assert.deepEqual(plain(Merge.day({ v: {}, u: 7 }, { v: { x: 1 } }, 7)), { same: true });
  assert.deepEqual(plain(Merge.day({ v: {}, u: 9 }, { v: { x: 1 } }, 7)), { keep: true });
});

test('اليوم: وقت الخادم نصّ أو فارغ يُعامل رقماً', () => {
  assert.deepEqual(plain(Merge.day({ v: {}, u: 1 }, { v: {} }, '20')).take.u, 20);
  assert.deepEqual(plain(Merge.day({ v: {} }, null, null)), { same: true });   // يوم بلا وقت على الجهاز (0) وصف بلا وقت (0)
});

test('اليوم: r ليس كائناً يُهمل عند الأخذ، ويُرفع كما هو', () => {
  assert.equal(plain(Merge.day(null, { v: {}, r: 'x' }, 1)).take.r, undefined);
  assert.deepEqual(plain(Merge.dayToData({ v: { a: 1 }, u: 3, r: 'x', pending: 1 })), { v: { a: 1 }, r: 'x' });
});

test('اليوم: الرفع يحمل الحقول المعروفة فقط، ويوم غير موجود يُرفع فارغاً', () => {
  assert.deepEqual(plain(Merge.dayToData({ v: { fajr: 'first' }, u: 5, excuse: true, travel: false })), { v: { fajr: 'first' }, excuse: true });
  assert.deepEqual(plain(Merge.dayToData(undefined)), { v: {} });
});

test('الإعدادات: الأحدث يفوز، والحقول المحلية غير الموجودة على الخادم تبقى', () => {
  assert.deepEqual(plain(Merge.settings({ a: 1, b: 2 }, 10, { b: 3 }, 20)), { settings: { a: 1, b: 3 }, u: 20 });
  assert.equal(Merge.settings({ a: 1 }, 20, { a: 2 }, 20), null);
  assert.equal(Merge.settings({ a: 1 }, 30, { a: 2 }, 20), null);
});

test('تقدّم الأدوات: جهاز جديد يأخذ نسخة الخادم ولا يمسحها', () => {
  assert.equal(Merge.tool(0, 1000), 'take');
  assert.equal(Merge.tool(undefined, 1000), 'take');
  assert.equal(Merge.tool(2000, 1000), 'push');
  assert.equal(Merge.tool(1000, 1000), 'same');
  assert.equal(Merge.tool(500, 0), 'push');   // لا شيء على الخادم بعد
});
