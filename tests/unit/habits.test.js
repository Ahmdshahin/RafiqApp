// «عاداتي» (web/core/habits.js): التكرار، والسجل، والتذكير، والدمج بين جهازين، ونسخة الخادم
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({});
for (const f of ['dates.js', 'habits.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/core', f), 'utf8'), ctx, { filename: f });
const H = vm.runInContext('Habits', ctx);
const plain = o => JSON.parse(JSON.stringify(o));
const T = '2026-12-22';   // الثلاثاء
const FRI = '2026-12-25';
const mk = o => ({ id: 'abcd', u: 1, name: 'أتصل بأمي', f: 'day', from: '2026-10-01', ...o });
const doc = (...hs) => H.clean({ list: hs });
const one = o => doc(mk(o)).list[0];
const logs = (id, ...ks) => Object.fromEntries(ks.map(k => [k, { v: { ['h:' + id]: 1 } }]));

test('البيانات غير المفهومة تُترك، والناقصة تُكمَّل', () => {
  assert.deepEqual(plain(H.clean(null)), { list: [] });
  assert.equal(doc(mk({ id: '"><b' }), mk({ name: '  ' }), mk({ from: 'x' }), 5).list.length, 0);
  assert.equal(one({ f: 'days', d: [] }).f, 'day');
  assert.equal(one({ f: 'week', n: 99 }).n, 6);
  assert.equal(one({ f: 'month', n: 0, r: 'asr' }).r, '');          // تذكير الشهر «قرب نهايته» فقط
  assert.deepEqual(plain(one({ f: 'days', d: [5, 6, 9, 5] }).d), [6, 5]);
});

test('ما يظهر في اليوم: المطلوب أولاً، والجمعة لا تظهر الثلاثاء إلا إن سُجّلت', () => {
  const d = doc(mk({ id: 'week', f: 'week' }), mk({ id: 'frid', f: 'days', d: [5] }), mk({ id: 'dail' }), mk({ id: 'newx', from: FRI }));
  const ids = (days, k) => plain(H.forDay(d, days, k).map(h => h.id));
  assert.deepEqual(ids({}, T), ['dail', 'week']);
  assert.deepEqual(ids({}, FRI), ['frid', 'dail', 'newx', 'week']);
  assert.deepEqual(ids(logs('frid', T), T), ['frid', 'dail', 'week']);
  assert.deepEqual(ids({}, '2026-09-30'), []);
});

test('مرات في الأسبوع (السبت–الجمعة) والشهر: التقدّم داخل الفترة فقط', () => {
  const w = one({ f: 'week', n: 2 });
  assert.deepEqual(plain(H.state(w, logs('abcd', '2026-12-18', '2026-12-19'), T)), { logged: false, have: 1, need: 2, last: '2026-12-19', full: false });
  assert.equal(H.state(w, logs('abcd', '2026-12-19', T), T).full, true);
  const m = one({ f: 'month', n: 1 });
  assert.equal(H.state(m, logs('abcd', '2026-11-30'), T).have, 0);
});

test('الإيقاف المؤقت: تختفي ولا تُحسب، والاستئناف في اليوم نفسه كأنه لم يكن', () => {
  const h = H.pause(one({}), T);
  assert.equal(H.paused(h), true);
  assert.equal(H.forDay({ list: [h] }, {}, T).length, 0);
  assert.equal(H.forDay({ list: [h] }, {}, '2026-12-21').length, 1);
  assert.deepEqual(plain(H.resume(h, T).off), []);
  const back = H.resume(h, FRI);
  assert.equal(H.paused(back), false);
  assert.deepEqual(H.history(back, {}, '2026-12-26').cells.slice(-6).map(c => c.state).join(), 'off,pause,pause,pause,off,now');
});

test('السجل: قبل البداية لا يُحسب، والحالي لا يُحسب حتى يتم', () => {
  const h = one({ f: 'week', from: '2026-12-08' });   // بدأت وسط أسبوع ٥–١١
  let r = H.history(h, logs('abcd', '2026-12-15'), T);
  assert.equal(r.cells.length, 12);
  assert.deepEqual(plain(r.cells.slice(-4).map(c => c.state)), ['pre', 'pre', 'on', 'now']);
  assert.deepEqual([r.done, r.of], [1, 1]);
  r = H.history(h, logs('abcd', '2026-12-09', T), T);
  assert.deepEqual(plain(r.cells.slice(-3).map(c => c.state)), ['on', 'off', 'on']);
  assert.deepEqual([r.done, r.of], [2, 3]);
  const f = H.history(one({ f: 'days', d: [5] }), {}, T).cells;
  assert.ok(f.every(c => new Date(c.s + 'T12:00:00Z').getUTCDay() === 5));
});

test('التذكير: في موعده فقط، ولا يأتي لما سُجّل', () => {
  const slots = (o, k) => plain(H.slots(doc(mk(o)), k));
  assert.deepEqual(slots({ r: 'asr' }, T), ['asr']);
  assert.deepEqual(slots({}, T), []);
  assert.deepEqual(slots({ r: 'asr', f: 'days', d: [5] }, T), []);
  assert.deepEqual(slots({ r: 'isha', f: 'week' }, T), []);
  assert.deepEqual(slots({ r: 'isha', f: 'week' }, FRI), ['isha']);
  assert.deepEqual(slots({ r: 'end', f: 'month' }, '2026-12-26'), ['asr']);
  assert.deepEqual(slots({ r: 'end', f: 'month' }, '2026-02-23').length + slots({ r: 'end', f: 'month' }, '2026-12-25').length, 0);
  assert.deepEqual(plain(H.slots(doc(mk({ r: 'end', f: 'month', from: '2026-01-01' })), '2026-02-23')), ['asr']);

  const w = doc(mk({ r: 'asr', f: 'week' }));
  const n = H.notice(w, {}, FRI, 'asr');
  assert.deepEqual([n.title, n.body, n.card, n.actions.length], ['أتصل بأمي', 'آخر يوم في أسبوعك، ولم تسجّلها بعد.', 'habit:abcd', 2]);
  assert.equal(H.notice(w, logs('abcd', '2026-12-20'), FRI, 'asr'), null);
  // ٣ مرات في الأسبوع، سُجّلت مرتين: لا تذكير الخميس، ثم تذكير الجمعة
  const w3 = doc(mk({ r: 'asr', f: 'week', n: 3 })), two = logs('abcd', '2026-12-19', '2026-12-20');
  assert.equal(H.notice(w3, two, '2026-12-24', 'asr'), null);
  assert.equal(H.notice(w3, two, FRI, 'asr').body, 'باقٍ مرة من ٣ قبل نهاية أسبوعك.');
});

test('التذكير: تنبيه واحد لأكثر من عادة، والاسم المخفي لا يخرج', () => {
  const a = mk({ id: 'aaaa', r: 'asr', name: 'رياضة' }), b = mk({ id: 'bbbb', r: 'asr', name: 'سرّ', hide: true });
  assert.deepEqual([H.notice(doc(a, mk({ id: 'cccc', r: 'asr', name: 'قراءة' })), {}, T, 'asr')].map(n => [n.title, n.body])[0], ['عاداتك بعد العصر', 'رياضة، قراءة.']);
  for (const d of [doc(b), doc(a, b)]) assert.ok(!JSON.stringify(H.notice(d, {}, T, 'asr')).includes('سرّ'));
  assert.equal(H.notice(doc(a, b), logs('bbbb', T), T, 'asr').title, 'رياضة');
});

test('الدمج بين جهازين: لا تضيع عادة، والأحدث يفوز، والمحذوف لا يعود', () => {
  const A = { list: [mk({ id: 'aaaa', u: 5 }), mk({ id: 'bbbb', u: 5 })] }, B = { list: [mk({ id: 'aaaa', u: 9, name: 'جديد' }), { id: 'bbbb', u: 8, del: true }, mk({ id: 'cccc' })] };
  const m = H.merge(A, B);
  assert.deepEqual(plain(m), plain(H.merge(B, A)));
  assert.deepEqual(plain(H.live(m).map(h => [h.id, h.name])), [['aaaa', 'جديد'], ['cccc', 'أتصل بأمي']]);
  assert.deepEqual(plain(H.merge(m, null)), plain(m));
});

test('النصوص', () => {
  assert.equal(H.freqText(one({ f: 'days', d: [6, 1] })), 'كل السبت والاثنين');
  assert.equal(H.freqText(one({ f: 'week', n: 3 })), '٣ مرات في الأسبوع');
  assert.equal(H.freqText(one({ f: 'month', n: 2 })), 'مرتان في الشهر');
});

test('نسخة الخادم تعمل وحدها (ومعها dates.js)', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../../supabase/functions/push-reminders/habits.js'), 'utf8');
  const { default: Srv } = await import('data:text/javascript,' + encodeURIComponent(src));
  assert.deepEqual(plain(Srv.slots(Srv.clean({ list: [mk({ r: 'isha', f: 'week' })] }), FRI)), ['isha']);
});
