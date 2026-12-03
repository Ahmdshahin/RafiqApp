-- ============================================================
-- رفيق — إشعارات من الخادم (تصل والتطبيق مغلق)
-- شغّل هذا الملف مرة واحدة بعد schema.sql من: Supabase ← SQL Editor ← New query ← Run
-- آمن لإعادة التشغيل. الخطوات كاملة في supabase/push-setup.md
-- ============================================================

-- اشتراك كل جهاز في الإشعارات، مع ما يحتاجه الخادم لحساب المواعيد
create table if not exists public.push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  tz          text not null default 'Africa/Cairo',      -- المنطقة الزمنية للجهاز
  lat         double precision not null,
  lng         double precision not null,
  method      text not null default 'Egyptian',          -- طريقة حساب المواقيت (كما في التطبيق)
  asr_school  text not null default 'std',                -- std | hanafi
  types       jsonb not null default '{}'::jsonb,         -- أنواع التذكيرات المفعّلة
  quiet_from  int,                                         -- ساعة بدء الهدوء (لا تذكيرات بعدها إلا دخول الوقت)
  name        text,                                        -- الاسم الأول للتحية فقط
  updated_at  timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

-- كل مستخدم يدير اشتراكات أجهزته فقط
drop policy if exists "own push" on public.push_subscriptions;
create policy "own push" on public.push_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- سجل ما أُرسل (حتى لا يتكرر التذكير) — للخادم فقط، لا وصول للمستخدمين
create table if not exists public.push_sent (
  sub_id   bigint not null references public.push_subscriptions (id) on delete cascade,
  key      text   not null,             -- مثل 2026-12-04|time-fajr
  sent_at  timestamptz not null default now(),
  primary key (sub_id, key)
);
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- تنظيف السجل القديم (أسبوع) — تستدعيه الدالة نفسها
create or replace function public.rafiq_push_cleanup()
returns void language sql
set search_path = ''
as $$ delete from public.push_sent where sent_at < now() - interval '7 days'; $$;
