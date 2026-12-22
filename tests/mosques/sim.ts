// محاكاة دالة ملء المربعات (supabase/functions/mosque-cells) مع ملف supabase/mosques.sql نفسه في Postgres داخل الذاكرة (PGlite)
//   deno run -A tests/mosques/sim.ts
// OpenStreetMap وهمي، ولا يُستدعى خادم حقيقي. تُستبدل createClient فقط، وتُلتقط الدالة من Deno.serve.
import { PGlite } from 'npm:@electric-sql/pglite@0.5.17';
const root = new URL('../../', import.meta.url), fn = new URL('supabase/functions/mosque-cells/', root);
const db = new PGlite();
await db.exec('create role anon; create role authenticated; create role service_role bypassrls;'
  + 'alter default privileges in schema public grant all on tables to anon, authenticated, service_role;'
  + 'alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;');   // مثل Supabase
const sql = await Deno.readTextFile(new URL('supabase/mosques.sql', root));
await db.exec(sql); await db.exec(sql);   // آمن لإعادة التشغيل

const as = async (role: string, q: string, args: any[] = []) => {
  await db.exec(`set role ${role}`);
  try { return (await db.query(q, args)).rows as any[]; } finally { await db.exec('reset role'); }
};
(globalThis as any).fakeClient = { rpc: async (name: string, p: any) => {
  const ks = Object.keys(p);
  const val = (k: string) => k === 'p_upsert' || k === 'p_replaced' ? JSON.stringify(p[k]) : p[k];
  try { return { data: (await as('service_role', `select public.${name}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, ks.map(val)))[0].r, error: null }; }
  catch (e) { return { data: null, error: { message: String(e) } }; }
} };
let handler: (r: Request) => Promise<Response>, bg: Promise<unknown> = Promise.resolve();
(Deno as any).serve = (h: any) => { handler = h; };
(globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => { bg = p; } };
let OSM: any[] | 'partial' | 'down' = [], asked = 0, agent = '';
(globalThis as any).fetch = async (_u: string, o: any) => {
  asked++; agent = o.headers['User-Agent'];
  if (OSM === 'down') throw new Error('offline');
  if (OSM === 'partial') return Response.json({ elements: [node(1)], remark: 'runtime error: Query timed out' });
  return Response.json({ elements: OSM });
};
const src = (await Deno.readTextFile(new URL('index.ts', fn))).replace(/\r\n/g, '\n')
  .replace(/import \{ createClient \}[^\n]*\n/, '').replace(/const supa = createClient\([^\n]*\n/, 'const supa: any = (globalThis as any).fakeClient;\n')
  .replace("'./mosques.js'", `'${new URL('mosques.js', fn).href}'`).replace("'./overpass.js'", `'${new URL('overpass.js', fn).href}'`);
const tmp = await Deno.makeTempFile({ suffix: '.ts' });
await Deno.writeTextFile(tmp, src);
console.log = ((log) => (...a: any[]) => { if (String(a[0]).match(/^[✓✗\n]/)) log(...a); })(console.log);
console.error = () => {};
await import('file:///' + tmp.replace(/\\/g, '/'));

const CELL = '150_156';   // القاهرة: 30.0–30.2 × 31.2–31.4
const node = (id: number, o: any = {}) => ({ type: 'node', id, lat: 30.1, lon: 31.3 + id / 1000, tags: { name: 'مسجد ' + id }, ...o });
const post = async (body: unknown) => { const r = await handler(new Request('http://x', { method: 'POST', body: JSON.stringify(body) })); await bg; return r; };
const read = async (cells = [CELL]) => (await as('anon', 'select public.mosques_in_cells($1) as r', [cells]))[0].r;
const age = (d: number) => db.query(`update public.mosque_cells set fetched_at = now() - make_interval(days => $1), attempted_at = now() - make_interval(days => $1)`, [d]);
const ids = async () => (await read()).mosques.map((m: any) => m[0]).sort().join(' ');
let failed = 0;
const check = (n: string, ok: boolean, d: unknown = '') => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} ${n}${ok ? '' : ' — ' + JSON.stringify(d)}`); };

check('مربع لم يُملأ: لا يظهر في القائمة', (await read()).cells.length === 0);
OSM = 'down'; await post({ cells: [CELL] });
check('OpenStreetMap متوقف: المربع يبقى غير مملوء', (await read()).cells.length === 0);
let n = asked; OSM = [node(1)]; await post({ cells: [CELL] });
check('بعد فشل: لا محاولة أخرى خلال ساعة', asked === n);
await db.exec("update public.mosque_cells set attempted_at = now() - interval '2 hours'");
OSM = [node(1), node(2), node(3, { lat: 30.25 })];
const r1 = await post({ cells: [CELL] });
check('الملء: يرد فوراً ٢٠٢ ويخزّن، وما مركزه خارج المربع لا يُحسب', r1.status === 202 && await ids() === 'node/1 node/2', await ids());
check('المربع حديث، والقراءة بلا حساب تعمل', JSON.stringify((await read()).cells) === `[{"cell":"${CELL}","stale":false}]`, await read());
check('يعرّف نفسه لخوادم OpenStreetMap باسم عام', agent === 'mosque-cells/1.0');
n = asked; await post({ cells: [CELL] });
check('مربع حديث لا يُجلب ثانية', asked === n);

await age(31);
check('بعد ٣٠ يوماً: قديم، ومساجده تظهر حتى يُحدَّث', (await read()).cells[0].stale === true && await ids() === 'node/1 node/2');
OSM = 'partial'; await post({ cells: [CELL] });
check('رد جزئي من OpenStreetMap لا يغيّر شيئاً', await ids() === 'node/1 node/2' && (await read()).cells[0].stale === true);
await age(31); OSM = [node(1, { tags: { name: 'النور' } }), node(4)]; await post({ cells: [CELL] });
check('تحديث: جديد يُضاف، واسم يتعدّل، والمختفي مرة واحدة يبقى', await ids() === 'node/1 node/2 node/4' && (await read()).mosques.some((m: any) => m[3] === 'النور'));
await age(31); await post({ cells: [CELL] });
check('المختفي مرتين يُخفى', await ids() === 'node/1 node/4');
check('ولا يُحذف من الجدول', (await db.query("select 1 from public.mosques where id = 'node/2' and hidden")).rows.length === 1);
await age(31); OSM = [node(1, { tags: { name: 'النور' } }), node(2), node(4)]; await post({ cells: [CELL] });
check('عاد إلى OpenStreetMap: يظهر من جديد', await ids() === 'node/1 node/2 node/4');
await age(31); OSM = [{ type: 'way', id: 9, center: { lat: 30.1001, lon: 31.301 }, tags: { name: 'النور' } }, node(2), node(4)]; await post({ cells: [CELL] });
const rep = (await db.query("select replaced_by from public.mosques where id = 'node/1'")).rows as any[];
check('أُعيد رسمه برقم جديد: يُخفى القديم فوراً ويُربط بالجديد', await ids() === 'node/2 node/4 way/9' && rep[0].replaced_by === 'way/9', [await ids(), rep]);

// أسماء من مصادر أخرى
await age(31); OSM = [node(2, { tags: {} }), node(4), { type: 'way', id: 9, center: { lat: 30.1001, lon: 31.301 }, tags: { name: 'النور' } }]; await post({ cells: [CELL] });
await db.exec("insert into public.mosque_names values ('node/2', 'مسجد الهدى', 'wikidata', 'Q1'), ('node/4', 'اسم آخر', 'wikidata', 'Q2')");
const row = async (id: string) => (await read()).mosques.find((m: any) => m[0] === id);
check('بلا اسم في OpenStreetMap: الاسم من المصدر الآخر ومعه مصدره', (await row('node/2'))[3] === 'مسجد الهدى' && (await row('node/2'))[5] === 'wikidata', await row('node/2'));
check('وله اسم في OpenStreetMap: هو الأولى', (await row('node/4'))[3] === 'مسجد 4' && (await row('node/4'))[5] === '');
await age(31); await post({ cells: [CELL] });
check('التحديث لا يمسح الاسم المضاف', (await row('node/2'))[3] === 'مسجد الهدى');
await db.exec("delete from public.mosque_names where source = 'wikidata'");
check('حذف مصدر كامل يعيده بلا اسم', (await row('node/2'))[3] === '' && (await row('node/2'))[5] === '');

n = asked;
check('طلب بلا مربعات صالحة: ٤٠٠', (await post({ cells: ['x', 5, null, '999_1'] })).status === 400 && (await post(null)).status === 400 && asked === n);
OSM = []; await post({ cells: ['1_1', '1_2', '1_3', '1_4', '1_5', '1_6'] });
check('٤ مربعات على الأكثر في الطلب', asked === n + 4, asked - n);
check('مربع بلا مساجد: مملوء وفارغ', (await read(['1_1'])).cells.length === 1 && (await read(['1_1'])).mosques.length === 0);
await db.exec("insert into public.mosque_cells select '2_' || g, null, now() from generate_series(1, 500) g");
n = asked; await post({ cells: ['3_3'] });
check('حدّ ٥٠٠ محاولة في اليوم', asked === n);

const denied = async (role: string, q: string) => { try { await as(role, q); return false; } catch (e) { return /permission denied/.test(String(e)); } };
for (const role of ['anon', 'authenticated']) {
  check(`${role}: لا قراءة مباشرة ولا كتابة ولا دوال الخادم`,
    await denied(role, 'select * from public.mosques') && await denied(role, "insert into public.mosques (id, cell, lat, lng) values ('a', 'b', 1, 1)")
    && await denied(role, 'select * from public.mosque_cells') && await denied(role, 'select * from public.mosque_names') && await denied(role, "select public.mosque_cell_claim('1_1')")
    && await denied(role, "select public.mosque_cell_apply('1_1', '[]', '{}', '[]')"));
}
await Deno.remove(tmp);
console.log(failed ? `\n${failed} فشل` : '\n✓ كل الفحوص نجحت');
Deno.exit(failed ? 1 : 0);
