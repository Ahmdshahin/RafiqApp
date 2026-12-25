'use strict';
// شكل الأرقام — node --test tests/unit/*.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/core/digits.js'), 'utf8'), ctx);
const { apply } = vm.runInContext('Digits', ctx);
test('إلى 123', () => {
  for (const [a, b] of [['٦ أيام من ٧', '6 أيام من 7'], ['٢٣٪', '23%'], ['ربع العشر (٢٫٥٪)', 'ربع العشر (2.5%)'], ['٥٠٠٬٠٠٠ ج.م', '500,000 ج.م'], ['٥:٠٢ م', '5:02 م'], ['بلا أرقام ٪ ، ٫', 'بلا أرقام ٪ ، ٫'], ['7 من ٩', '7 من 9']]) assert.equal(apply(a, 'la'), b);
  assert.equal(apply('٣', undefined), '3');
});
test('إلى ١٢٣، والكلمات اللاتينية كما هي', () => {
  for (const [a, b] of [['23%', '٢٣٪'], ['5:02 م', '٥:٠٢ م'], ['74.061', '٧٤٫٠٦١'], ['1,250 صفحة', '١٬٢٥٠ صفحة'], ['28/11', '٢٨/١١'], ['a1@b2.com في 3', 'a1@b2.com في ٣'], ['@mona2', '@mona2'], ['مصر +20', 'مصر +20'], ['(0 / 5)', '(٠ / ٥)']]) assert.equal(apply(a, 'ar'), b);
});
test('ثابت عند التكرار، وذهاب وعودة', () => {
  for (const t of ['٦ من ٧ · 23% · 5:02 · 2.5']) for (const s of ['la', 'ar']) assert.equal(apply(apply(t, s), s), apply(t, s));
  assert.equal(apply(apply('6 من 7 · 2.5% · 1,000', 'ar'), 'la'), '6 من 7 · 2.5% · 1,000');
});
