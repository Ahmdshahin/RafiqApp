'use strict';
// القاعدة النورانية: المحتوى والتقدّم، وشروط الإطلاق — node --test tests/unit/*.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const web = f => path.join(__dirname, '../../web', f), read = f => fs.readFileSync(web(f), 'utf8');
const ctx = vm.createContext({}); vm.runInContext(read('core/noorania.js'), ctx);
const N = vm.runInContext('Noorania', ctx), data = JSON.parse(read('data/noorania.json')), L = N.lessons(data), plain = x => JSON.parse(JSON.stringify(x));
const base = s => s.replace(/[^ء-ي]/g, '');

test('17 درساً، وأعدادها كما في الثابت size، وكل صوت موجود في الكراسة', () => {
  assert.equal(L.length, 17); for (const l of L) assert.equal(l.groups.length, l.size, l.name);
  const have = new Set(N.clips(data)); assert.equal(have.size, 503);
  const used = new Set(L.flatMap(l => l.groups.flatMap(g => g.v.flatMap(v => [v.clip, ...(v.spell || [])]))).filter(Boolean));
  assert.deepEqual([...used].filter(x => !have.has(x)), []); assert.deepEqual([...have].filter(x => !used.has(x) && !x.startsWith('03-')), []);
});
test('كل شكل من حرف مجموعته، وصوته هو نصه في الكراسة', () => {
  const sec = Object.fromEntries(data.sections.map(s => [s.file, s.items])), text = id => sec[id.slice(0, 2)][Number(id.slice(3)) - 1][0];
  const hamza = c => (/[أإء]/.test(c) ? 'ء' : c);
  for (const n of [4, 5, 7, 8]) for (const g of L[n - 1].groups) for (const v of g.v) {
    assert.equal(hamza(base(v.t)[0]), g.g, `${n}: ${g.g} ${v.t}`); assert.equal(hamza(base(text(v.clip))[0]), g.g, `${n}: ${g.g} ← ${text(v.clip)}`);
    if (v.spell) assert.equal(hamza(text(v.spell[0]).replace('ـ', '')), g.g);
  }
  assert.equal(L[4].groups[1].v[2].say, 'بَاءْ ضَمَّتَان');
});
test('كلمات الدروس من نص المصحف حرفياً', () => {
  const q = JSON.parse(read('data/quran.json')), words = new Set(q.text.flat().flatMap(a => a.split(' ')));
  for (const n of [6, 9, 11, 13, 14, 15, 16]) for (const g of L[n - 1].groups) assert.ok(words.has(g.g), g.g);
  const ayat = new Set(q.text.flat()); for (const g of L[16].groups) assert.ok(ayat.has(g.g), g.g);
});
test('مقاطع الكلمة', () => {
  for (const [w, s] of [['جَنَّةٞ', 'جَنْ نَ ةٌ'], ['ضَآلّٗا', 'ضَآلْ لًا'], ['شَيۡءٖ', 'شَيْ ءٍ'], ['يَزَّكَّىٰ', 'يَزْ زَكْ كَىٰ'], ['كِتَٰبٞ', 'كِ تَٰ بٌ'], ['فَحَدِّثۡ', 'فَ حَدْ دِثْ']]) assert.equal(N.syllables(w).join(' '), s);
});
test('التقدّم: وسم، وعدّ، ودمج بلا ضياع، وبيانات تالفة', () => {
  let d = N.clean(null); d = N.mark(d, 3, 0, 1, 10); d = N.mark(d, 3, 1, 2, 11);
  assert.deepEqual(plain(N.tally(d, L[2])), { done: 1, review: 1, total: 14, full: false });
  const a = N.mark({ ...d, at: [3, 1, 11] }, 3, 0, 0, 20), b = N.mark({ ...d, at: [4, 2, 30] }, 4, 2, 1, 15), m = N.merge(a, b);
  assert.deepEqual(plain(m), { m: { '3-0': [0, 20], '3-1': [2, 11], '4-2': [1, 15] }, at: [4, 2, 30] }); assert.deepEqual(plain(N.merge(b, a)), plain(m)); assert.deepEqual(plain(N.merge(m, null)), plain(m));
  assert.deepEqual(plain(N.clean({ m: { x: 1, '1-1': [9, 1], '1-2': 'a' }, at: [99, 0, 1] })), { m: {}, at: null });
});
test('اختبرني: أربعة أشكال مختلفة، والصحيح بينها', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const l of L.slice(0, 16)) for (let i = 0; i < 30; i++) { const q = N.question(l, rnd); assert.equal(new Set(q.opts.map(o => o.t)).size, 4); assert.ok(q.opts.includes(q.right)); }
});
test('شروط الإطلاق: لا تظهر للمستخدمين بلا صوت كامل وإذن الميكروفون وسطر الخصوصية', () => {
  if (!/const NOORANIA_LIVE = true/.test(read('noorania.js'))) return;
  const idx = JSON.parse(read('audio/noorania/index.json')).clips, miss = N.clips(data).filter(x => !idx[x] || !fs.existsSync(web(`audio/noorania/${x}.mp3`)));
  assert.deepEqual(miss, []); assert.match(read('vercel.json'), /microphone=\(self\)/); assert.match(read('privacy.html'), /القاعدة النورانية/);
});
