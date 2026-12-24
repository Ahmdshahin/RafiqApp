'use strict';
// متى يُطوى قسم في «اليوم» — node --test tests/unit/*.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/core/fold.js'), 'utf8'), ctx);
const Fold = vm.runInContext('Fold', ctx);
const m = o => Fold.mode({ time: 'any', total: 3, left: 3, fard: true, fardDone: false, extra: false, pastDay: false, ...o });
test('حسب الوقت', () => {
  assert.equal(m({ time: 'now' }), 'open'); assert.equal(m({ time: 'next' }), 'open'); assert.equal(m({ time: 'any' }), 'open');
  assert.equal(m({ time: 'up' }), 'up');
  assert.equal(m({ time: 'past' }), 'fard'); assert.equal(m({ time: 'past', fardDone: true, left: 2 }), 'part'); assert.equal(m({ time: 'past', fard: false }), 'part');
});
test('المكتمل سطر في كل وقت، ويوم سابق ناقص مفتوح', () => {
  for (const time of ['now', 'past', 'up', 'any']) assert.equal(m({ time, left: 0, fardDone: true }), 'ok');
  assert.equal(m({ time: 'past', pastDay: true }), 'open'); assert.equal(m({ time: 'past', pastDay: true, left: 0 }), 'ok');
});
test('لا بنود محسوبة: مفتوح، وأعمال الخير مطوية', () => {
  assert.equal(m({ time: 'up', total: 0, left: 0 }), 'open'); assert.equal(m({ time: 'past', total: 0, left: 0 }), 'open');
  assert.equal(m({ extra: true, total: 0, left: 0 }), 'extra');
});
test('لا يُطوى والمستخدم في الصفحة', () => {
  assert.equal(m({ time: 'now', left: 0, seen: 'open' }), 'open'); assert.equal(m({ time: 'past', seen: 'open' }), 'open');
  assert.equal(m({ time: 'past', fardDone: true, left: 2, seen: 'fard' }), 'fard'); assert.equal(m({ time: 'now', seen: 'up' }), 'open');
});
test('اختيار المستخدم يغلب', () => {
  assert.equal(m({ time: 'up', manual: 'open' }), 'open'); assert.equal(m({ left: 0, manual: 'open' }), 'open');
  assert.equal(m({ time: 'now', manual: 'closed', seen: 'open' }), 'part'); assert.equal(m({ extra: true, manual: 'open' }), 'open');
});
test('النصوص', () => {
  assert.equal(Fold.rest([]), ''); assert.equal(Fold.rest(['أ', 'ب']), 'باقٍ: أ، ب'); assert.equal(Fold.rest(['أ', 'ب', 'ج', 'د']), 'باقٍ: أ، ب و2 غيرها');
  assert.deepEqual([1, 2, 3].map(Fold.count), ['بند واحد', 'بندان', '3 بنود']);
});
