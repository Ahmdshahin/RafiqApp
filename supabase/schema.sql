-- ============================================================
-- رفيق — جداول مزامنة السجلات
-- شغّل هذا الملف مرة واحدة من: Supabase ← SQL Editor ← New query ← Run
-- آمن لإعادة التشغيل (لا يحذف بيانات موجودة).
--
-- كل مستخدم يرى ويعدّل صفوفه فقط (Row Level Security).
-- ============================================================

-- إعدادات كل مستخدم (البنود المستهدفة، الأهداف، الألوان، نوع الحساب...)
create table if not exists public.user_settings (
  user_id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings           jsonb  not null default '{}'::jsonb,
  start_date         date,
  client_updated_at  bigint not null default 0,   -- وقت آخر تعديل على الجهاز (ملّي ثانية) لحل التعارض
  updated_at         timestamptz not null default now()
);

-- سجل كل يوم: صف واحد لكل مستخدم ولكل يوم
create table if not exists public.day_records (
  user_id            uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  day                date   not null,
  data               jsonb  not null default '{}'::jsonb,   -- { v: {...البنود}, excuse?, travel? }
  client_updated_at  bigint not null default 0,
  updated_at         timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.user_settings enable row level security;
alter table public.day_records   enable row level security;

-- السياسات: المستخدم المسجّل يصل لصفوفه فقط
drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own days" on public.day_records;
create policy "own days" on public.day_records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- لا وصول لغير المسجّلين
revoke all on public.user_settings from anon;
revoke all on public.day_records   from anon;
grant select, insert, update, delete on public.user_settings to authenticated;
grant select, insert, update, delete on public.day_records   to authenticated;

-- تحديث updated_at تلقائياً
create or replace function public.rafiq_touch_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_user_settings on public.user_settings;
create trigger touch_user_settings before update on public.user_settings
  for each row execute function public.rafiq_touch_updated_at();

drop trigger if exists touch_day_records on public.day_records;
create trigger touch_day_records before update on public.day_records
  for each row execute function public.rafiq_touch_updated_at();
