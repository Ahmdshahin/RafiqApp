// يجهّز مساجد منطقة كاملة مرة واحدة: استعلام واحد من OpenStreetMap ← ملف SQL يُشغَّل في Supabase بعد supabase/mosques.sql
//   node tools/mosques-seed.mjs egypt        →  supabase/seed/mosques-egypt.sql
// بعدها تتولى دالة mosque-cells التحديث. لا يغيّر مربعاً مُلئ من قبل، وآمن لإعادة التشغيل.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const Mosques = require('../web/core/mosques.js'), Overpass = require('../web/infra/overpass.js');

// [جنوب، غرب، شمال، شرق] على حدود المربعات (مضاعفات ٠٫٢). ما وقع في المستطيل من دول الجوار يدخل معه، فالمربعات كاملة.
const REGIONS = { egypt: [22, 24.6, 31.8, 37] };
const region = process.argv[2], box = REGIONS[region];
if (!box) { console.error('المناطق: ' + Object.keys(REGIONS).join('، ')); process.exit(1); }

const inBox = m => m.lat >= box[0] && m.lat < box[2] && m.lng >= box[1] && m.lng < box[3];
const opt = { budget: 200000, hedge: 60000, whole: true, headers: { 'User-Agent': 'mosque-cells/1.0' } };
let data = null;
for (let i = 0; !data; i++) {
  try { data = await Overpass.run(Mosques.boxQuery(box, 180), opt); }
  catch (e) {
    console.log(`محاولة ${i + 1}: ${e.message}`);
    if (i === 5) process.exit(1);
    await new Promise(r => setTimeout(r, 20000 * 2 ** i));   // مزدحم: ننتظر ضعف المدة كل مرة
  }
}
const list = Mosques.parse(data).filter(inBox);
if (!list.length) { console.error('لا نتائج'); process.exit(1); }
const cells = [], [s, w, n, e] = box.map(v => Math.round(v * 5));
for (let la = s; la < n; la++) for (let ln = w; ln < e; ln++) cells.push(`${la}_${ln}`);

const q = v => `'${String(v).replaceAll("'", "''")}'`;
const lines = list.sort((a, b) => (a.id < b.id ? -1 : 1))
  .map(m => `(${q(m.id)},${q(Mosques.cellOf(m.lat, m.lng))},${m.lat},${m.lng},${q(m.name)},${q(m.street)})`);
const sql = `-- مولَّد: node tools/mosques-seed.mjs ${region} — شغّله مرة واحدة بعد supabase/mosques.sql
-- ${list.length} مسجد في ${cells.length} مربع. البيانات © مساهمو OpenStreetMap، برخصة ODbL.
begin;
insert into public.mosques (id, cell, lat, lng, name, street) values
${lines.join(',\n')}
on conflict (id) do nothing;
insert into public.mosque_cells as k (cell, fetched_at)
select la || '_' || ln, ${q(new Date().toISOString())}::timestamptz from generate_series(${s}, ${n - 1}) la, generate_series(${w}, ${e - 1}) ln
on conflict (cell) do update set fetched_at = excluded.fetched_at where k.fetched_at is null;
commit;
`;
mkdirSync(new URL('../supabase/seed/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../supabase/seed/mosques-${region}.sql`, import.meta.url), sql);
console.log(`✓ ${list.length} مسجد، ${list.filter(m => m.name).length} باسم، ${cells.length} مربع، ${Math.round(Buffer.byteLength(sql) / 1024)} ك.ب`);
