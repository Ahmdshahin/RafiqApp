// منطق الختمة الجماعية المشترك (web/core/khatma.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../../web/core/khatma.js');

test('حال الأجزاء', () => {
  const c = K.cells({ split: 30, parts: [{ n: 1, done: true, me: true }, { n: 2, done: false, me: true }, { n: 3, done: false, me: false }] });
  assert.equal(c.length, 30);
  assert.deepEqual(c.slice(0, 4).map(x => x.st), ['done', 'mine', 'taken', 'free']);
});
test('أجزائي بالعربية', () => {
  assert.equal(K.mineText(30, []), 'لم تأخذ جزءاً بعد');
  assert.equal(K.mineText(30, [19]), 'جزؤك ١٩');
  assert.equal(K.mineText(30, [4, 5]), 'جزآك ٤ و٥');
  assert.equal(K.mineText(60, [1, 2, 3]), 'أحزابك ١ و٢ و٣');
  assert.equal(K.partsCount(30, 7), '٧ أجزاء');
  assert.equal(K.partsCount(30, 17), '١٧ جزءاً');
});
test('المواعيد', () => {
  assert.equal(K.dueText('2026-12-22', '2026-12-22'), 'الختام اليوم');
  assert.equal(K.dueText('2026-12-24', '2026-12-22'), 'بقي يومان');
  assert.equal(K.dueText('2027-01-05', '2026-12-22'), 'بقي ١٤ يوماً');
  assert.equal(K.dueText('2026-12-20', '2026-12-22'), 'مضى موعد الختام');
  assert.equal(K.dueText(null, '2026-12-22'), '');
  assert.equal(K.daysLeft('2026-12-20T00:00:00Z', 3, Date.parse('2026-12-21T12:00:00Z')), 2);
  assert.equal(K.daysLeft('2026-12-20T00:00:00Z', null, 0), null);
});
test('الرابط: يُقرأ من نص كامل أو رمز، ولا يقبل غيره', () => {
  const l = K.link('https://x.test/', 'abcdef0123456789');
  assert.equal(K.tokenOf(l), 'abcdef0123456789');
  assert.equal(K.tokenOf(' abcdef0123456789 '), 'abcdef0123456789');
  for (const bad of ['', null, 'https://x.test/', '<script>', '?k=abc']) assert.equal(K.tokenOf(bad), '');
});
test('اسم المستخدم', () => {
  assert.equal(K.cleanName(' @Umm.Ahmed '), 'umm.ahmed');
  for (const ok of ['ahmed_shahin', 'a.b-c', 'ali99']) assert.ok(K.validName(ok), ok);
  for (const bad of ['', 'ab', '9ali', 'أحمد', 'a b c', '_ali', 'x'.repeat(21)]) assert.ok(!K.validName(bad), bad);
  const sql = fs.readFileSync(path.join(__dirname, '../../supabase/khatma.sql'), 'utf8');
  assert.equal(sql.split("'^[a-z][a-z0-9._-]{2,19}$'").length - 1, 2, 'الشرط نفسه في الجدول والدالة');
});
test('كل رمز خطأ في القاعدة له رسالة', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../../supabase/khatma.sql'), 'utf8');
  for (const [, code] of sql.matchAll(/raise exception '(\w+)'/g)) assert.ok(K.ERRORS[code], code);
  assert.match(sql, new RegExp(`>= ${K.MAX_ACTIVE} then raise exception 'limit'`), 'الحد نفسه في الواجهة والقاعدة');
  assert.equal(K.errorCode({ message: 'taken' }), 'taken');
  assert.equal(K.errorCode({ message: 'Failed to fetch' }), 'offline');
  assert.equal(K.errorCode({ code: 'PGRST202', message: 'Could not find the function' }), 'setup');
  assert.equal(K.errorCode({ message: 'toString' }), 'unknown');
});
test('نصوص الإشعارات', () => {
  const n = K.notice({ kind: 'late', khatma_id: 'x', data: { khatma: 'ختمة العيلة', split: 30, n: 17 } });
  assert.deepEqual(n, { title: 'الجزء ١٧ في «ختمة العيلة» ينتظرك', body: 'بقي يوم قبل أن يعود متاحاً لغيرك.', tag: 'khatma-late-x', card: 'khatma:x' });
  assert.equal(K.notice({ kind: 'done', khatma_id: 'x', data: { khatma: 'ع', split: 30, n: 13, who: 'محمد', done: 15 } }).body, 'ع: ١٥ من ٣٠.');
});
