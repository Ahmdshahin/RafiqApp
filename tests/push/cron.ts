// supabase/push-cron.sql على قاعدة في الذاكرة، بنسخ وهمية من pg_cron و pg_net و Vault
//   deno run -A tests/push/cron.ts
import { PGlite } from 'npm:@electric-sql/pglite@0.5.17';
const sql = (await Deno.readTextFile(new URL('../../supabase/push-cron.sql', import.meta.url))).replace(/^create extension.*$/gm, '');
let failed = 0;
const check = (n: string, ok: boolean, d: unknown = '') => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} ${n}${ok ? '' : ' — ' + JSON.stringify(d)}`); };
async function boot(job?: string) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    create schema vault; create table vault.decrypted_secrets (name text unique, decrypted_secret text);
    create function vault.create_secret(s text, n text) returns void language sql as $$ insert into vault.decrypted_secrets values (n, s) $$;
    create schema cron; create table cron.job (jobname text primary key, schedule text, command text); create table cron.job_run_details (end_time timestamptz);
    create function cron.schedule(n text, s text, c text) returns void language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command $$;
    alter table cron.job add jobid int generated always as identity; create function cron.alter_job(job_id int, command text) returns void language sql as $$ update cron.job set command = $2 where jobid = $1 $$;
    create schema net; create table net.sent (url text, headers jsonb);
    create function net.http_post(url text, headers jsonb, timeout_milliseconds int) returns void language sql as $$ insert into net.sent values (url, headers) $$;`);
  if (job) await db.query("insert into cron.job (jobname, schedule, command) values ('rafiq-push', '*/5 * * * *', $1)", [job]);
  return db;
}
const one = async (db: PGlite, q: string) => (await db.query(q)).rows[0] as any;
const URL_ = 'https://abc.supabase.co/functions/v1/push-reminders';

const db = await boot(`select net.http_post(url := '${URL_}', headers := jsonb_build_object('Authorization', 'Bearer aaa.bbb-1.c_c'), timeout_milliseconds := 30000);`);
await db.exec(sql);
const s1 = (await one(db, 'select decrypted_secret as s from vault.decrypted_secrets')).s;
await db.exec(sql);
check('التشغيل مرتين: السر نفسه، ومهمتان فقط', s1.length === 64 && (await one(db, 'select decrypted_secret as s from vault.decrypted_secrets')).s === s1 && (await one(db, 'select count(*)::int as n from cron.job')).n === 2);
const cmd = (await one(db, "select command from cron.job where jobname = 'rafiq-push'")).command;
check('السر ليس مكتوباً في المهمة', !cmd.includes(s1));
await db.exec(cmd);
const sent = await one(db, 'select * from net.sent');
check('المهمة ترسل للرابط نفسه: الترويسة القديمة والسر', sent.url === URL_ && sent.headers.Authorization === 'Bearer aaa.bbb-1.c_c' && sent.headers['x-rafiq-cron'] === s1, sent);
// آخر خطوة في push-setup.md: حذف المفتاح القديم من المهمة
const drop = (await Deno.readTextFile(new URL('../../supabase/push-setup.md', import.meta.url))).match(/select cron\.alter_job[^;]+;/)![0];
await db.exec('delete from net.sent'); await db.exec(drop);
const send = async () => { await db.exec('delete from net.sent'); await db.exec((await one(db, "select command from cron.job where jobname = 'rafiq-push'")).command); return (await one(db, 'select * from net.sent')); };
const after = await send(); await db.exec(sql); const again = await send();
check('بعد حذف المفتاح القديم: السر وحده، وإعادة تشغيل الملف لا تعيده', [after, again].every(x => x.url === URL_ && !('Authorization' in x.headers) && x.headers['x-rafiq-cron'] === s1), [after, again]);
check('مهمة بترويسة غير معروفة: خطأ بلا تغيير', await (await boot(`select net.http_post(url := '${URL_}', headers := '{}');`)).exec(sql).then(() => false, e => /Authorization/.test(e.message)));
const ok = async (v: string) => (await one(db, `select public.rafiq_cron_ok(${v}) as r`)).r;
check('التحقق: الصحيح فقط', await ok(`'${s1}'`) === true && await ok("'x'") === false && await ok("''") === false && await ok('null') === false);
check('لا يستدعيه إلا الخادم', (await one(db, "select has_function_privilege('anon', 'public.rafiq_cron_ok(text)', 'execute') as a, has_function_privilege('authenticated', 'public.rafiq_cron_ok(text)', 'execute') as b, has_function_privilege('service_role', 'public.rafiq_cron_ok(text)', 'execute') as c")).c && !(await one(db, "select has_function_privilege('anon', 'public.rafiq_cron_ok(text)', 'execute') or has_function_privilege('authenticated', 'public.rafiq_cron_ok(text)', 'execute') as x")).x);
check('مشروع جديد بلا رابط: خطأ واضح', await (await boot()).exec(sql).then(() => false, e => /PROJECT_REF/.test(e.message)));
const fresh = await boot(); await fresh.exec(sql.replace('https://PROJECT_REF.', 'https://new.')); await fresh.exec((await one(fresh, "select command from cron.job where jobname = 'rafiq-push'")).command);
const f = await one(fresh, 'select * from net.sent');
check('مشروع جديد: بلا أي مفتاح قديم', f.url.startsWith('https://new.') && !('Authorization' in f.headers) && f.headers['x-rafiq-cron'].length === 64, f);
console.log(failed ? `\n${failed} فشل` : '\n✓ كل الفحوص نجحت'); Deno.exit(failed ? 1 : 0);
