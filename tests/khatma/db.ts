// قاعدة الختمة الجماعية في الذاكرة (PGlite) من ملف supabase/khatma.sql نفسه، بمستخدمين تجريبيين — لا خادم حقيقي
//   يستعملها sql.ts، ويشغّلها browser_test.py كخادم محلي:  deno run -A tests/khatma/db.ts <المنفذ>
import { PGlite } from 'npm:@electric-sql/pglite@0.5.17';
export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const NAMES = ['', 'أحمد', 'منى', 'خالد', 'سارة'];

export async function boot() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);   // مثل Supabase
  const sql = await Deno.readTextFile(new URL('../../supabase/khatma.sql', import.meta.url));
  await db.exec(sql); await db.exec(sql);   // آمن لإعادة التشغيل
  for (let n = 1; n <= 20; n++) await db.query('insert into auth.users values ($1, $2)', [id(n), { first_name: NAMES[n] || 'عضو' + n, last_name: n === 3 ? 'النجّار' : '', email: 'secret@example.invalid' }]);
  const as = async (role: string, uid: string, q: string, args: any[] = []) => {
    await db.exec(`set role ${role}; select set_config('request.uid', '${uid}', false)`);
    try { return (await db.query(q, args)).rows as any[]; } finally { await db.exec("reset role; select set_config('request.uid', '', false)"); }
  };
  const rpc = async (role: string, uid: string, fn: string, p: Record<string, unknown> = {}) => {
    const ks = Object.keys(p);
    return (await as(role, uid, `select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, ks.map(k => p[k])))[0].r;
  };
  return { db, as, rpc };
}

if (import.meta.main) {
  const { db, rpc } = await boot();
  let busy: Promise<unknown> = Promise.resolve();   // اتصال واحد: طلب بعد طلب
  Deno.serve({ port: Number(Deno.args[0]), hostname: '127.0.0.1', onListen: () => console.log('ready') }, async req => {
    const fn = new URL(req.url).pathname.slice(1), uid = req.headers.get('x-uid') || '', body = await req.json().catch(() => ({}));
    const run = busy.then(async () => {
      try {
        if (fn === 'sql') { await db.exec(body.q); return Response.json(null); }
        return Response.json(await rpc(uid ? 'authenticated' : 'anon', uid, fn, body));
      } catch (e: any) { return Response.json({ code: e.code, message: e.message }, { status: 400 }); }
    });
    busy = run;
    return await run;
  });
}
