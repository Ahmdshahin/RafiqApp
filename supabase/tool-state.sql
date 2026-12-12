-- ============================================================
-- رفيق — مزامنة تقدّم الأدوات بين الأجهزة
-- (الختمة والعلامات وموضع القراءة في المصحف، المسبحة، الأربعون النووية، المكتبة، الرقية)
-- شغّل هذا الملف مرة واحدة من: Supabase ← SQL Editor ← New query ← Run
-- آمن لإعادة التشغيل (لا يحذف بيانات موجودة).
-- قبل تشغيله يعمل التطبيق كما هو: التقدّم يبقى على الجهاز فقط.
-- ============================================================

-- صف واحد لكل مستخدم ولكل أداة: key مثل 'quran' أو 'tasbeeh'، والبيانات كما تحفظها الأداة على الجهاز
create table if not exists public.tool_state (
  user_id            uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  key                text   not null check (char_length(key) between 1 and 40),
  data               jsonb  not null default '{}'::jsonb,
  client_updated_at  bigint not null default 0,   -- وقت آخر تعديل على الجهاز (ملّي ثانية): الأحدث يفوز
  updated_at         timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.tool_state enable row level security;

drop policy if exists "own tool state" on public.tool_state;
create policy "own tool state" on public.tool_state
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.tool_state from anon;
grant select, insert, update, delete on public.tool_state to authenticated;

-- الدالة نفسها المعرّفة في schema.sql
drop trigger if exists touch_tool_state on public.tool_state;
create trigger touch_tool_state before update on public.tool_state
  for each row execute function public.rafiq_touch_updated_at();
