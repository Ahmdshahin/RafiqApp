// منطق المساجد المشترك (web/core/mosques.js): المربعات، وقراءة OpenStreetMap، والمقارنة
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../web/core/mosques.js');

const row = (id, o = {}) => ({ id, lat: 30, lng: 31, name: id, street: '', missing: 0, hidden: false, replaced_by: null, ...o });
const osm = (id, o = {}) => { const { lat, lng, name, street } = row(id, o); return { id, lat, lng, name, street }; };

test('المربع: كل نقطة داخل حدود مربعها، مع الإحداثيات السالبة', () => {
  for (const [lat, lng] of [[30.0444, 31.2357], [30, 31.2], [-33.9, 18.4], [40.7, -74.0], [-0.01, -0.01], [89.99, 179.99], [-90, -180]]) {
    const [s, w, n, e] = M.cellBox(M.cellOf(lat, lng));
    assert.ok(s <= lat && lat < n && w <= lng && lng < e, `${lat},${lng}`);
  }
});

test('رقم مربع غير صالح مرفوض', () => {
  for (const c of ['', 'x', '1', '150_156;', '01_2', '-0_5', '450_0', '-451_0', '0_900', '1.5_2']) assert.equal(M.cellBox(c), null, c);
});

test('المربعات القريبة تغطي الدائرة كلها، وتلتف حول خط ١٨٠', () => {
  assert.deepEqual(M.cellsNear(30.1, 31.3, 1500), ['150_156']);
  assert.equal(M.cellsNear(30.2, 31.2, 1500).length, 4);
  for (const [lat, lng] of [[30.0444, 31.2357], [59.9, 10.7], [-6.2, 106.8], [0, 179.99]]) {
    const cells = M.cellsNear(lat, lng, 10000);
    for (let a = 0; a < 360; a += 15) {
      const la = lat + 0.0897 * Math.cos(a * Math.PI / 180), ln = lng + 0.0897 / Math.cos(lat * Math.PI / 180) * Math.sin(a * Math.PI / 180);
      assert.ok(cells.includes(M.cellOf(la, ln)), `${lat},${lng} @${a}`);
    }
    assert.ok(cells.every(c => M.cellBox(c)), 'كلها صالحة');
    assert.ok(cells.length <= 12, 'ضمن حدّ mosques_in_cells');
  }
});

test('قراءة الرد: الاسم العربي أولاً، والأرقام ليست اسماً، ومركز المبنى، بلا تكرار', () => {
  assert.deepEqual(M.parse({ elements: [
    { type: 'node', id: 1, lat: 1, lon: 2, tags: { name: 'Al Noor', 'name:ar': 'النور', 'addr:street': ' شارع ' } },
    { type: 'way', id: 2, center: { lat: 3, lon: 4 }, tags: { name: '١٢٣' } },
    { type: 'node', id: 1, lat: 1, lon: 2 }, { type: 'way', id: 9 },
  ] }), [{ id: 'node/1', lat: 1, lng: 2, name: 'النور', street: 'شارع' }, { id: 'way/2', lat: 3, lng: 4, name: '', street: '' }]);
});

test('المقارنة: جديد، ومعدَّل، ومختفٍ — وما لم يتغيّر لا يُكتب', () => {
  const d = M.diff([row('a'), row('b'), row('c')], [osm('a'), osm('b', { name: 'اسم جديد' }), osm('d', { lat: 30.1 })]);
  assert.deepEqual(d.upsert.map(m => m.id), ['b', 'd']);
  assert.deepEqual(d.missing, ['c']);
  assert.deepEqual(d.replaced, []);
});

test('المقارنة: أُعيد رسمه برقم جديد — الاسم نفسه وأقل من ٥٠ متراً فقط', () => {
  const near = M.diff([row('a', { name: 'النور' })], [osm('w', { name: 'النور', lat: 30.0003 })]);
  assert.deepEqual([near.replaced, near.missing], [[{ id: 'a', by: 'w' }], []]);
  const far = M.diff([row('a', { name: 'النور' })], [osm('w', { name: 'النور', lat: 30.001 })]);
  assert.deepEqual([far.replaced, far.missing], [[], ['a']]);
  const unnamed = M.diff([row('a', { name: '' })], [osm('w', { name: '' })]);
  assert.deepEqual(unnamed.missing, ['a'], 'بلا اسم لا نخمّن');
});

test('المقارنة: العائد بعد غياب يُكتب ليظهر من جديد، والمخفي الغائب لا يُعدّ ثانية', () => {
  const d = M.diff([row('a', { missing: 2, hidden: true }), row('b', { missing: 2, hidden: true })], [osm('a')]);
  assert.deepEqual([d.upsert.map(m => m.id), d.missing], [['a'], []]);
});

test('المقارنة: انخفاض مفاجئ في العدد يُرفض كله', () => {
  const old = Array.from({ length: 20 }, (_, i) => row('m' + i));
  assert.equal(M.diff(old, []), null);
  assert.equal(M.diff(old, old.slice(0, 13).map(m => osm(m.id))), null);
  assert.equal(M.diff(old, old.slice(0, 14).map(m => osm(m.id))).missing.length, 6);
});
