-- ============================================================
-- رفيق — جدولة الإشعارات بلا مفاتيح Supabase القديمة (anon / service_role)
-- شغّل هذا الملف من: Supabase ← SQL Editor ← New query ← Run، قبل نشر push-reminders الجديدة. آمن لإعادة التشغيل.
--
-- يولّد سراً عشوائياً داخل Vault (لا يظهر ولا يُنسخ)، ترسله المهمة كل ٥ دقائق، وتسأل الدالة القاعدة: هل هو الصحيح؟
-- المهمة الموجودة تحتفظ برابطها وبترويسة Authorization القديمة، فلا تنقطع الإشعارات قبل نشر الدالة الجديدة ولا بعدها.
-- ============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'rafiq_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'rafiq_cron');
  end if;
end $$;

create or replace function public.rafiq_cron_ok(p_secret text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'rafiq_cron' and decrypted_secret = p_secret);
$$;
revoke all on function public.rafiq_cron_ok(text) from public, anon, authenticated;
grant execute on function public.rafiq_cron_ok(text) to service_role;

do $do$
declare
  old text := (select command from cron.job where jobname = 'rafiq-push');
  -- مشروع جديد بلا مهمة سابقة: بدّل PROJECT_REF
  url text := coalesce(substring(old from 'https://[^'']+/functions/v1/push-reminders'), 'https://PROJECT_REF.supabase.co/functions/v1/push-reminders');
  auth text := substring(old from 'Bearer [A-Za-z0-9._-]+');
begin
  if old is not null and auth is null and old not like '%x-rafiq-cron%' then raise exception 'لم نجد ترويسة Authorization في المهمة الحالية، فلم نغيّر شيئاً'; end if;
  if url like '%PROJECT_REF%' then raise exception 'بدّل PROJECT_REF في هذا الملف برقم مشروعك'; end if;
  perform cron.schedule('rafiq-push', '*/5 * * * *', format($cmd$
    select net.http_post(
      url := %L,
      headers := jsonb_strip_nulls(jsonb_build_object('Content-Type', 'application/json', 'Authorization', %L::text,
        'x-rafiq-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'rafiq_cron'))),
      timeout_milliseconds := 30000   -- الدالة قد تحتاج أكثر من ٥ ثوانٍ عند بدء تشغيلها
    );
  $cmd$, url, auth));
end $do$;

select cron.schedule('rafiq-cleanup', '17 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
