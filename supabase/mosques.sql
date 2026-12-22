-- ============================================================
-- رفيق — جدول المساجد (نسخة من OpenStreetMap مقسومة مربعات)
-- شغّل هذا الملف مرة واحدة من: Supabase ← SQL Editor ← New query ← Run
-- آمن لإعادة التشغيل (لا يحذف بيانات موجودة). ثم انشر الدالة mosque-cells — انظر supabase/mosques-setup.md
-- قبل تشغيله يعمل التطبيق كما هو: يبحث في OpenStreetMap مباشرة.
-- لا شيء هنا يخص مستخدماً: لا من بحث، ولا أين كان.
-- البيانات © مساهمو OpenStreetMap، برخصة ODbL.
-- ============================================================

create table if not exists public.mosques (
  id           text primary key,                      -- رقم OpenStreetMap: 'node/123' أو 'way/456'
  cell         text not null,                         -- رقم المربع (core/mosques.js: cellOf)
  lat          double precision not null,
  lng          double precision not null,
  name         text not null default '',
  street       text not null default '',
  missing      int  not null default 0,               -- كم تحديثاً متتالياً غاب فيه عن OpenStreetMap
  replaced_by  text,                                  -- أُعيد رسمه برقم جديد: ينتقل ما يخصه إليه
  hidden       boolean not null generated always as (missing >= 2 or replaced_by is not null) stored,
  updated_at   timestamptz not null default now()
);
create index if not exists mosques_cell on public.mosques (cell);

-- أسماء من مصادر أخرى لمساجد بلا اسم في OpenStreetMap (tools/mosques-names.py). منفصلة عن الجدول الأول:
-- فلا يمسحها التحديث، ولا تختلط الرخص، ويُحذف مصدر كامل بسطر: delete from public.mosque_names where source = 'wikidata'
create table if not exists public.mosque_names (
  mosque_id  text primary key,                        -- public.mosques.id
  name       text not null check (name <> ''),
  source     text not null check (source in ('wikidata', 'overture')),
  source_id  text not null                            -- رقمه عندهم
);

create table if not exists public.mosque_cells (
  cell          text primary key,
  fetched_at    timestamptz,                          -- آخر تحديث ناجح (null: لم يُملأ بعد)
  attempted_at  timestamptz                           -- آخر محاولة، نجحت أو لا
);
create index if not exists mosque_cells_attempted on public.mosque_cells (attempted_at);

-- لا وصول مباشر للجداول: القراءة بالدالة التالية، والكتابة للخادم وحده
alter table public.mosques      enable row level security;
alter table public.mosque_cells enable row level security;
alter table public.mosque_names enable row level security;
revoke all on public.mosques, public.mosque_cells, public.mosque_names from anon, authenticated;

create or replace function public.rafiq_mosque_stale(p_at timestamptz)
returns boolean language sql stable set search_path = ''
as $$ select p_at is null or p_at < now() - interval '30 days' $$;

-- القراءة: مساجد حتى ١٢ مربعاً، وأي المربعات مُلئ وأيها قديم.
-- اسم OpenStreetMap أولاً، وإلا فمن المصادر الأخرى ومعه مصدره (العنصر السادس، وإلا فارغ).
-- متاحة بلا حساب عمداً (بخلاف بقية الجداول): خريطة عامة لا تخص أحداً.
create or replace function public.mosques_in_cells(p_cells text[])
returns jsonb language sql stable security definer set search_path = ''
as $$
  with asked as (select distinct c from unnest(p_cells[1:12]) as c)
  select jsonb_build_object(
    'cells', coalesce((select jsonb_agg(jsonb_build_object('cell', k.cell, 'stale', public.rafiq_mosque_stale(k.fetched_at)))
      from public.mosque_cells k join asked on asked.c = k.cell where k.fetched_at is not null), '[]'::jsonb),
    'mosques', coalesce((select jsonb_agg(jsonb_build_array(m.id, m.lat, m.lng, coalesce(nullif(m.name, ''), n.name, ''), m.street,
        case when m.name = '' then coalesce(n.source, '') else '' end))
      from public.mosques m join asked on asked.c = m.cell left join public.mosque_names n on n.mosque_id = m.id where not m.hidden), '[]'::jsonb));
$$;

-- للخادم: يحجز المربع ويعيد صفوفه الحالية، أو null إن كان حديثاً أو حاوله أحد في الساعة الأخيرة أو اكتمل حدّ اليوم.
-- الحدود هنا لا في الدالة: أي أحد يستطيع استدعاءها، ولا نريد إغراق خوادم OpenStreetMap المجانية.
create or replace function public.mosque_cell_claim(p_cell text)
returns jsonb language plpgsql set search_path = ''
as $$
begin
  if (select count(*) from public.mosque_cells where attempted_at > now() - interval '1 day') >= 500 then return null; end if;
  insert into public.mosque_cells as k (cell, attempted_at) values (p_cell, now())
  on conflict (cell) do update set attempted_at = now()
    where public.rafiq_mosque_stale(k.fetched_at)
      and (k.attempted_at is null or k.attempted_at < now() - interval '1 hour');
  if not found then return null; end if;
  return coalesce((select jsonb_agg(to_jsonb(m)) from public.mosques m where m.cell = p_cell), '[]'::jsonb);
end $$;

-- للخادم: يطبّق ناتج المقارنة (core/mosques.js: diff) دفعة واحدة. لا يحذف صفاً أبداً.
create or replace function public.mosque_cell_apply(p_cell text, p_upsert jsonb, p_missing text[], p_replaced jsonb)
returns void language plpgsql set search_path = ''
as $$
begin
  insert into public.mosques as m (id, cell, lat, lng, name, street)
  select x.id, p_cell, x.lat, x.lng, x.name, x.street
    from jsonb_to_recordset(p_upsert) as x(id text, lat double precision, lng double precision, name text, street text)
  on conflict (id) do update set cell = excluded.cell, lat = excluded.lat, lng = excluded.lng, name = excluded.name,
    street = excluded.street, missing = 0, replaced_by = null, updated_at = now();
  update public.mosques set missing = missing + 1, updated_at = now() where id = any (p_missing);
  update public.mosques m set replaced_by = x.by, updated_at = now()
    from jsonb_to_recordset(p_replaced) as x(id text, by text) where m.id = x.id;
  update public.mosque_cells set fetched_at = now() where cell = p_cell;
end $$;

revoke all on function public.rafiq_mosque_stale(timestamptz) from public, anon, authenticated;
revoke all on function public.mosques_in_cells(text[]) from public;
revoke all on function public.mosque_cell_claim(text) from public, anon, authenticated;
revoke all on function public.mosque_cell_apply(text, jsonb, text[], jsonb) from public, anon, authenticated;
grant execute on function public.mosques_in_cells(text[]) to anon, authenticated;
grant execute on function public.rafiq_mosque_stale(timestamptz), public.mosque_cell_claim(text),
  public.mosque_cell_apply(text, jsonb, text[], jsonb) to service_role;
grant select, insert, update on public.mosques, public.mosque_cells to service_role;
