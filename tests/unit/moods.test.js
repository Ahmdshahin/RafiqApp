'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { Moods, normAr } = require('../../web/core/moods.js');
const web = f => fs.readFileSync(path.join(__dirname, '../../web', f), 'utf8');
const duas = JSON.parse(web('data/duas.json')), cats = [...web('dua.js').matchAll(/\{ id: '([\w-]+)', title: '[^']+', hint/g)].map(m => m[1]);
const first = q => Moods.find(q).moods.map(m => m.id);

test('كل مرجع في الفهرس موجود في الأدعية', () => {
  for (const m of Moods.LIST) for (const ref of m.items) {
    const id = ref.slice(2);
    assert.ok(ref[0] === 'v' ? duas.verses[id] : ref[0] === 's' ? duas.hisn[id] : cats.includes(id), `${m.id}: ${ref}`);
  }
});
test('الكلمات مكتوبة بالشكل الموحّد وتقود إلى حالها', () => {
  for (const m of Moods.LIST) for (const w of m.words) { if (w === 'موت') continue;   /* وحدها تطلب المساعدة: الاختبار الأخير */ assert.equal(normAr(w), w); assert.ok(first(w).includes(m.id), `${w} ← ${m.id}`); }
});
test('كلام الناس', () => {
  for (const [q, id] of [['أشعر بالقلق', 'worry'], ['أنا مخنوق أوي', 'worry'], ['حزينة', 'sad'], ['عليّا ديون كتير', 'debt'], ['عندي امتحان بكرة', 'hard'],
    ['خايف من المدير', 'fear'], ['والدتي مريضة', 'sick'], ['بالحزن', 'sad'], ['أذنبت ذنباً', 'guilt'], ['مسافر بكرة', 'travel'], ['توفي جدي', 'death'], ['متعصب', 'anger'], ['الحمد لله نجحت', 'thanks'], ['أمي على فراش الموت', 'death']])
    assert.ok(first(q).includes(id), `${q}: ${first(q)}`);
  assert.deepEqual(first('zzz'), []); assert.deepEqual(first(''), []); assert.deepEqual(first('في'), []);
});
test('كلام اليأس لا يصل أبداً إلى أدعية الموت أو المرض، ويطلب المساعدة', () => {
  for (const q of ['عايز أموت', 'عاوزة اموت', 'نفسي أموت', 'أتمنى الموت', 'مش عايز أعيش', 'هنتحر', 'أفكر في الانتحار', 'هقتل نفسي', 'كرهت حياتي', 'زهقت من الحياة', 'مش قادر أكمل', 'بفكر في الموت', 'خايف أموت', 'أؤذي نفسي', 'أفكر في إيذاء نفسي', 'بأذي نفسي', 'أكره حياتي', 'ما أبغى أعيش', 'موت']) {
    const r = Moods.find(q);
    assert.ok(r.urgent, q); assert.deepEqual(r.moods.map(m => m.id), ['worry'], q);
  }
  for (const q of ['يأس', 'يائس', 'محبط', 'مكتئبة']) assert.ok(!first(q).some(x => ['death', 'graves', 'sick'].includes(x)), q);
  assert.ok(!Moods.LIST.some(m => m.items.includes('s:51') || m.items.includes('s:52') || m.items.includes('c:sick') || m.items.includes('c:dead')));
  for (const q of ['توفي أبي', 'عندي امتحان', 'أمي على فراش الموت', 'خايف من الموت']) assert.equal(Moods.find(q).urgent, false, q);
});
