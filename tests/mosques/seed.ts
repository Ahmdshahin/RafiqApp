// يشغّل ملفات supabase/seed كلها على Postgres في الذاكرة بعد supabase/mosques.sql، مرتين، ويتأكد من المربعات والحجم
//   deno run -A tests/mosques/seed.ts
import { PGlite } from 'npm:@electric-sql/pglite@0.5.17';
import { createRequire } from 'node:module';
const root = new URL('../../', import.meta.url);
const Mosques = createRequire(import.meta.url)('../../web/core/mosques.js');
const db = new PGlite(), one = async (q: string) => (await db.query(q)).rows[0] as any;
await db.exec('create role anon; create role authenticated; create role service_role;');
await db.exec(await Deno.readTextFile(new URL('supabase/mosques.sql', root)));
let ok = true;
const files = [...Deno.readDirSync(new URL('supabase/seed/', root))].map(f => f.name), names = files.filter(f => f.startsWith('mosque-names'));
for (const f of files.filter(f => !names.includes(f)).map(name => ({ name }))) {
  const sql = await Deno.readTextFile(new URL('supabase/seed/' + f.name, root));
  await db.exec(sql);
  const a = await one('select (select count(*) from public.mosques)::int m, (select count(*) from public.mosque_cells)::int c');
  await db.exec(sql);
  const b = await one('select (select count(*) from public.mosques)::int m, (select count(*) from public.mosque_cells)::int c');
  const rows = (await db.query('select m.*, c.cell as filled from public.mosques m left join public.mosque_cells c using (cell)')).rows as any[];
  const good = a.m > 0 && a.m === b.m && a.c === b.c && rows.every(r => r.filled && Mosques.cellOf(r.lat, r.lng) === r.cell);
  const size = await one("select pg_size_pretty(pg_total_relation_size('public.mosques') + pg_total_relation_size('public.mosque_cells')) s");
  const busy = (await db.query('select cell, count(*)::int n from public.mosques group by 1 order by 2 desc limit 1')).rows[0] as any;
  const cairo = await one(`select jsonb_array_length(public.mosques_in_cells(array['150_156'])->'mosques') n`);
  ok &&= good;
  console.log(`${good ? '✓' : '✗'} ${f.name}: ${b.m} مسجد، ${b.c} مربع، ${size.s} — أزحم مربع ${busy.cell} (${busy.n})، القاهرة ${cairo.n}`);
}
for (const f of names) {
  const sql = await Deno.readTextFile(new URL('supabase/seed/' + f, root));
  await db.exec(sql); await db.exec(sql);
  const r = await one(`select count(*)::int n, count(m.id)::int found, count(*) filter (where m.name <> '')::int named, count(distinct n.source_id)::int ids,
    count(*) filter (where n.name !~ '[ء-ي]' or n.name ~ '^\\s|\\s$' or length(n.name) > 80)::int bad from public.mosque_names n left join public.mosques m on m.id = n.mosque_id`);
  const good = r.n > 0 && r.found === r.n && r.named === 0 && r.ids === r.n && r.bad === 0;
  ok &&= good;
  console.log(`${good ? '✓' : '✗'} ${f}: ${r.n} اسم، كلها لمساجد بلا اسم ${JSON.stringify(r)}`);
}
Deno.exit(ok ? 0 : 1);
