-- ============================================================
-- رفيق — الختمة الجماعية
-- شغّل هذا الملف مرة واحدة بعد schema.sql من: Supabase ← SQL Editor ← New query ← Run
-- آمن لإعادة التشغيل (لا يحذف بيانات موجودة). قبل تشغيله يعمل بقية التطبيق كما هو.
--
-- الخصوصية: لا وصول مباشر لأي جدول هنا. كل قراءة وكتابة بدوال تتحقق أولاً أن السائل عضو أو صاحب الختمة،
-- ولا تُرجع عن أي شخص إلا اسمه الأول واسم المستخدم وأجزاءه. لا بريد ولا رقم حساب ولا سجلّ عبادة.
-- الأخطاء رموز قصيرة (limit, taken…) يترجمها web/core/khatma.js
-- ============================================================

create table if not exists public.khatma_users (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  username   text not null unique check (username ~ '^[a-z][a-z0-9._-]{2,19}$'),   -- يُنشأ تلقائياً (khatma_ensure)
  changed_at timestamptz,                            -- آخر تغيير له بيد صاحبه (null: لم يغيّره بعد)
  findable  boolean not null default false            -- الظهور في البحث واستقبال الدعوات: مغلق حتى يختاره
);
create table if not exists public.khatma_blocks (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users (id) on delete cascade,
  blocked   uuid not null references auth.users (id) on delete cascade,
  unique (user_id, blocked)
);
create table if not exists public.khatmas (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid references auth.users (id) on delete set null,
  name         text not null check (char_length(name) between 2 and 40),
  split        int  not null check (split in (30, 60)),
  due          date,
  return_days  int  check (return_days between 1 and 30),   -- null: الجزء المحجوز لا يعود وحده
  max_members  int  not null check (max_members between 2 and 60),
  token        text unique,                                  -- رمز رابط الدعوة (null: الرابط موقوف)
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create table if not exists public.khatma_members (
  id         bigint generated always as identity primary key,   -- هو ما يراه التطبيق بدل رقم الحساب
  khatma_id  uuid not null references public.khatmas (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  via        text not null check (via in ('owner', 'link', 'invite')),
  joined_at  timestamptz not null default now(),
  banned     boolean not null default false,
  n_done     boolean not null default false,          -- إشعار عند إتمام أي جزء
  n_late     boolean not null default true,           -- تذكير بجزئي قبل أن يعود متاحاً
  n_end      boolean not null default true,           -- إشعار عند الختام
  unique (khatma_id, user_id)
);
create index if not exists khatma_members_user on public.khatma_members (user_id);
create table if not exists public.khatma_parts (
  khatma_id  uuid not null references public.khatmas (id) on delete cascade,
  n          int  not null,
  user_id    uuid references auth.users (id) on delete set null,   -- حساب محذوف: يبقى المقروء مقروءاً بلا اسم
  taken_at   timestamptz not null default now(),
  done_at    timestamptz,
  late_sent  boolean not null default false,
  primary key (khatma_id, n)
);
create table if not exists public.khatma_invites (
  id          bigint generated always as identity primary key,
  khatma_id   uuid not null references public.khatmas (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  by_user     uuid not null references auth.users (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at  timestamptz not null default now(),
  unique (khatma_id, user_id)
);
create index if not exists khatma_invites_user on public.khatma_invites (user_id) where status = 'pending';
-- إشعارات تنتظر دالة push-reminders. ما أُرسل لكل جهاز يُسجَّل في push_sent الموجود
create table if not exists public.khatma_notices (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  khatma_id   uuid not null references public.khatmas (id) on delete cascade,
  kind        text not null check (kind in ('invite', 'late', 'done', 'end')),
  data        jsonb not null,
  created_at  timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['khatma_users', 'khatma_blocks', 'khatmas', 'khatma_members', 'khatma_parts', 'khatma_invites', 'khatma_notices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- دوال داخلية (لا يستدعيها التطبيق) ----------
create or replace function public.khatma_uid() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'signin'; end if;
  return (select auth.uid());
end $$;

-- الاسم المعروض: الاسم الأول
create or replace function public.khatma_name(p_user uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select left(coalesce(nullif(trim(m ->> 'first_name'), ''),
      nullif(split_part(trim(coalesce(m ->> 'full_name', m ->> 'name')), ' ', 1), '')), 24)
    from (select raw_user_meta_data as m from auth.users where id = p_user) u), 'مستخدم رفيق');
$$;
create or replace function public.khatma_user(p_user uuid) returns text language sql stable security definer set search_path = '' as $$
  select username from public.khatma_users where user_id = p_user;
$$;

-- اسم بالعربية ← حروف إنجليزية (أحمد شاهين ← ahmed_shahin): الأسماء الشائعة من قائمة، والباقي حرفاً بحرف
create or replace function public.khatma_latin(p text) returns text language sql immutable set search_path = '' as $$
  select coalesce(string_agg(w, '_' order by n), '') from (
    select t.n, coalesce(d.en, regexp_replace(translate(
        replace(replace(replace(replace(replace(regexp_replace(t.x, '^ال', 'el'), 'ش', 'sh'), 'خ', 'kh'), 'غ', 'gh'), 'ث', 'th'), 'ذ', 'dh'),
        'ابتجحدرزسصضطظعفقكلمنهوي', 'abtghdrzssdtzafkklmnhoi'), '[^a-z0-9]', '', 'g')) as w
    from regexp_split_to_table(translate(regexp_replace(lower(trim(coalesce(p, ''))), '[ً-ْـ]', '', 'g'), 'أإآىة', 'اااية'), '\s+') with ordinality t(x, n)
    left join (values ('احمد','ahmed'), ('محمد','mohamed'), ('محمود','mahmoud'), ('مصطفي','mostafa'), ('علي','ali'), ('عمر','omar'), ('عمرو','amr'),
      ('خالد','khaled'), ('حسن','hassan'), ('حسين','hussein'), ('ابراهيم','ibrahim'), ('يوسف','youssef'), ('كريم','karim'), ('طارق','tarek'),
      ('سعد','saad'), ('سعيد','saeed'), ('عبدالله','abdullah'), ('عبدالرحمن','abdelrahman'), ('عبد','abd'), ('الله','allah'), ('الرحمن','elrahman'),
      ('فاطمة','fatma'), ('مريم','mariam'), ('عائشة','aisha'), ('خديجة','khadija'), ('نور','nour'), ('سارة','sara'), ('مني','mona'), ('هدي','hoda'),
      ('ايمان','eman'), ('زينب','zeinab'), ('ام','umm'), ('ابو','abu')) d(ar, en) on d.ar = t.x) s where w <> '';
$$;

-- ينشئ اسم المستخدم أول مرة: من الاسم الأول وحده (أعضاء الختمة يرونه، فلا اسم عائلة ولا بريد)، ومعه رقم إن كان مأخوذاً
create or replace function public.khatma_ensure(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare b text; i int := 0;
begin
  if exists (select 1 from public.khatma_users where user_id = p_user) then return; end if;
  b := public.khatma_latin(public.khatma_name(p_user));
  b := regexp_replace(coalesce(b, ''), '^[^a-z]+', '');
  if char_length(b) < 3 or public.khatma_name(p_user) = 'مستخدم رفيق' or b in ('rafiq', 'admin', 'support') then b := 'user'; i := 1; end if;
  loop
    insert into public.khatma_users (user_id, username)
    values (p_user, case when i = 0 then left(b, 20) else left(b, 15) || (1000 + floor(random() * 9000))::int end) on conflict do nothing;
    exit when exists (select 1 from public.khatma_users where user_id = p_user) or i > 50;
    i := i + 1;
  end loop;
end $$;

-- هل الجزء مشغول: مقروء، أو محجوز ولم تنتهِ مدته
create or replace function public.khatma_busy(p public.khatma_parts, p_days int) returns boolean language sql stable set search_path = '' as $$
  select p.done_at is not null or (p.user_id is not null and (p_days is null or p.taken_at + make_interval(days => p_days) > now()));
$$;

create or replace function public.khatma_token() returns text language sql volatile set search_path = '' as $$
  select left(replace(gen_random_uuid()::text, '-', ''), 16);
$$;

create or replace function public.khatma_check_limit(p_user uuid) returns void language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('khatma' || p_user, 0));   -- طلبان معاً لا يتجاوزان الحد
  if (select count(*) from public.khatma_members m join public.khatmas k on k.id = m.khatma_id
      where m.user_id = p_user and not m.banned and k.finished_at is null) >= 10 then raise exception 'limit'; end if;
end $$;

-- يقفل صف الختمة ويتأكد أن السائل عضو (أو صاحبها)
create or replace function public.khatma_open(p_id uuid, p_owner boolean default false) returns public.khatmas language plpgsql set search_path = '' as $$
declare k public.khatmas;
begin
  select * into k from public.khatmas where id = p_id for update;
  if k.id is null or not exists (select 1 from public.khatma_members where khatma_id = p_id and user_id = public.khatma_uid() and not banned)
    or (p_owner and k.owner is distinct from public.khatma_uid()) then raise exception 'gone'; end if;
  return k;
end $$;

create or replace function public.khatma_add(p_k public.khatmas, p_user uuid, p_via text) returns void language plpgsql set search_path = '' as $$
declare m public.khatma_members;
begin
  select * into m from public.khatma_members where khatma_id = p_k.id and user_id = p_user;
  if m.id is not null and not m.banned then return; end if;                       -- عضو بالفعل
  if p_k.finished_at is not null then raise exception 'finished'; end if;
  if m.banned and p_via = 'link' then raise exception 'banned'; end if;
  if (select count(*) from public.khatma_members where khatma_id = p_k.id and not banned) >= p_k.max_members then raise exception 'full'; end if;
  perform public.khatma_check_limit(p_user);
  perform public.khatma_ensure(p_user);
  insert into public.khatma_members (khatma_id, user_id, via) values (p_k.id, p_user, p_via)
  on conflict (khatma_id, user_id) do update set banned = false, via = excluded.via, joined_at = now();
end $$;

create or replace function public.khatma_send_invite(p_k public.khatmas, p_user uuid) returns void language plpgsql set search_path = '' as $$
declare me uuid := public.khatma_uid(); st text;
begin
  if exists (select 1 from public.khatma_members where khatma_id = p_k.id and user_id = p_user and not banned) then raise exception 'member'; end if;
  select status into st from public.khatma_invites where khatma_id = p_k.id and user_id = p_user;
  if st = 'declined' then raise exception 'declined'; end if;                      -- من رفض لا يُلحّ عليه
  if st = 'pending' then return; end if;
  if st is null and (select count(*) from public.khatma_invites where by_user = me and created_at > now() - interval '1 day') >= 60 then raise exception 'invites'; end if;
  insert into public.khatma_invites (khatma_id, user_id, by_user) values (p_k.id, p_user, me)
  on conflict (khatma_id, user_id) do update set status = 'pending', by_user = me;
  if st is null then                                                               -- إلغاء ثم إعادة لا يرسل إشعاراً ثانياً
    insert into public.khatma_notices (user_id, khatma_id, kind, data)
    values (p_user, p_k.id, 'invite', jsonb_build_object('khatma', p_k.name, 'split', p_k.split, 'who', public.khatma_name(me)));
  end if;
end $$;

create or replace function public.khatma_remove(p_k uuid, p_user uuid, p_ban boolean) returns void language sql set search_path = '' as $$
  delete from public.khatma_parts where khatma_id = p_k and user_id = p_user and done_at is null;   -- المقروء يبقى
  delete from public.khatma_invites where khatma_id = p_k and user_id = p_user;
  delete from public.khatma_notices where khatma_id = p_k and user_id = p_user;
  update public.khatma_members set banned = true where khatma_id = p_k and user_id = p_user and p_ban;
  delete from public.khatma_members where khatma_id = p_k and user_id = p_user and not p_ban;
$$;

create or replace function public.khatma_brief(k public.khatmas, p_user uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', k.id, 'name', k.name, 'split', k.split, 'due', k.due, 'returnDays', k.return_days, 'max', k.max_members,
    'finishedAt', k.finished_at, 'isOwner', k.owner is not distinct from p_user and p_user is not null,
    'ownerName', case when k.owner is not null then public.khatma_name(k.owner) end,
    'members', (select count(*) from public.khatma_members m where m.khatma_id = k.id and not m.banned),
    'done', (select count(*) from public.khatma_parts p where p.khatma_id = k.id and p.done_at is not null),
    'free', k.split - (select count(*) from public.khatma_parts p where p.khatma_id = k.id and public.khatma_busy(p, k.return_days)),
    'mine', coalesce((select jsonb_agg(p.n order by p.n) from public.khatma_parts p
      where p.khatma_id = k.id and p.user_id = p_user and p.done_at is null and public.khatma_busy(p, k.return_days)), '[]'::jsonb));
$$;

-- ---------- دوال التطبيق ----------
-- كل ما في «ختماتي»: ختماتي، ودعواتي، وظهوري في البحث، والمحظورون
create or replace function public.khatma_home() returns jsonb language sql volatile security definer set search_path = '' as $$
  select public.khatma_ensure(public.khatma_uid());
  select jsonb_build_object(
    'me', (select jsonb_build_object('findable', u.findable, 'username', u.username,
        'nextChange', case when u.changed_at + interval '60 days' > now() then u.changed_at + interval '60 days' end,
        'blocked', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', public.khatma_name(b.blocked)) order by b.id)
          from public.khatma_blocks b where b.user_id = me.id), '[]'::jsonb))
      from (select public.khatma_uid() as id) me join public.khatma_users u on u.user_id = me.id),
    'khatmas', coalesce((select jsonb_agg(public.khatma_brief(k, x.user_id) order by k.finished_at desc nulls first, k.created_at desc)
      from public.khatma_members x join public.khatmas k on k.id = x.khatma_id
      where x.user_id = public.khatma_uid() and not x.banned and (k.finished_at is null or k.finished_at > now() - interval '90 days')), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(public.khatma_brief(k, i.user_id) || jsonb_build_object('from', public.khatma_name(i.by_user), 'fromUser', public.khatma_user(i.by_user)) order by i.created_at desc)
      from public.khatma_invites i join public.khatmas k on k.id = i.khatma_id
      where i.user_id = public.khatma_uid() and i.status = 'pending' and k.finished_at is null), '[]'::jsonb));
$$;

create or replace function public.khatma_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas; own boolean;
begin
  select * into k from public.khatmas where id = p_id;
  if k.id is null or not exists (select 1 from public.khatma_members where khatma_id = p_id and user_id = me and not banned) then raise exception 'gone'; end if;
  own := k.owner is not distinct from me;
  return public.khatma_brief(k, me) || jsonb_build_object(
    'token', k.token,
    'prefs', (select jsonb_build_object('done', n_done, 'late', n_late, 'end', n_end) from public.khatma_members where khatma_id = p_id and user_id = me),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('n', p.n, 'done', p.done_at is not null, 'me', coalesce(p.user_id = me, false), 'at', p.taken_at,
        'name', case when p.user_id is not null then public.khatma_name(p.user_id) end) order by p.n)
      from public.khatma_parts p where p.khatma_id = p_id and public.khatma_busy(p, k.return_days)), '[]'::jsonb),
    'people', (select jsonb_agg(jsonb_build_object('id', m.id, 'name', public.khatma_name(m.user_id), 'username', public.khatma_user(m.user_id), 'me', m.user_id = me, 'owner', m.user_id = k.owner,
        'done', (select count(*) from public.khatma_parts p where p.khatma_id = p_id and p.user_id = m.user_id and p.done_at is not null),
        'parts', coalesce((select jsonb_agg(p.n order by p.n) from public.khatma_parts p
          where p.khatma_id = p_id and p.user_id = m.user_id and p.done_at is null and public.khatma_busy(p, k.return_days)), '[]'::jsonb))
        || case when own then jsonb_build_object('via', m.via, 'joined', m.joined_at) else '{}'::jsonb end
        order by (m.user_id = me) desc, m.joined_at)
      from public.khatma_members m where m.khatma_id = p_id and not m.banned),
    'invites', case when own then coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', public.khatma_name(i.user_id), 'status', i.status,
        'username', public.khatma_user(i.user_id)) order by i.created_at desc)
      from public.khatma_invites i where i.khatma_id = p_id and i.status <> 'cancelled'), '[]'::jsonb) end);
end $$;

-- p_copy: «ختمة جديدة بنفس الأعضاء» — يُدعون إليها ولا يُضافون بلا موافقة
create or replace function public.khatma_create(p_name text, p_split int, p_due date, p_return_days int, p_max int, p_copy uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas; m record;
begin
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'name'; end if;
  perform public.khatma_check_limit(me);
  perform public.khatma_ensure(me);
  insert into public.khatmas (owner, name, split, due, return_days, max_members, token)
  values (me, trim(p_name), p_split, p_due, p_return_days, p_max, public.khatma_token()) returning * into k;
  insert into public.khatma_members (khatma_id, user_id, via) values (k.id, me, 'owner');
  if p_copy is not null then
    if not exists (select 1 from public.khatmas where id = p_copy and owner = me) then raise exception 'gone'; end if;
    for m in select user_id from public.khatma_members x where khatma_id = p_copy and not banned and user_id <> me
      and not exists (select 1 from public.khatma_blocks b where b.user_id = x.user_id and b.blocked = me) loop
      perform public.khatma_send_invite(k, m.user_id);
    end loop;
  end if;
  return public.khatma_get(k.id);
end $$;

-- ما يراه من فتح الرابط، حتى بلا حساب: اسم الختمة وصاحبها وتقدّمها فقط
create or replace function public.khatma_peek(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k public.khatmas;
begin
  select * into k from public.khatmas where token = p_token;
  if k.id is null then raise exception 'link'; end if;
  return public.khatma_brief(k, (select auth.uid())) || jsonb_build_object('member', exists (
    select 1 from public.khatma_members where khatma_id = k.id and user_id = (select auth.uid()) and not banned));
end $$;

create or replace function public.khatma_join(p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas;
begin
  select * into k from public.khatmas where token = p_token for update;
  if k.id is null then raise exception 'link'; end if;
  perform public.khatma_add(k, me, 'link');
  update public.khatma_invites set status = 'accepted' where khatma_id = k.id and user_id = me;
  return public.khatma_get(k.id);
end $$;

create or replace function public.khatma_answer(p_id uuid, p_accept boolean, p_block boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas; inviter uuid;
begin
  select * into k from public.khatmas where id = p_id for update;
  select by_user into inviter from public.khatma_invites where khatma_id = p_id and user_id = me and status = 'pending';
  if k.id is null or inviter is null then raise exception 'gone'; end if;
  if p_accept then
    perform public.khatma_add(k, me, 'invite');
    update public.khatma_invites set status = 'accepted' where khatma_id = p_id and user_id = me;
    return public.khatma_get(p_id);
  end if;
  update public.khatma_invites set status = 'declined' where khatma_id = p_id and user_id = me;
  if p_block then
    insert into public.khatma_blocks (user_id, blocked) values (me, inviter) on conflict do nothing;
    update public.khatma_invites set status = 'declined' where user_id = me and by_user = inviter and status = 'pending';
  end if;
  return public.khatma_home();
end $$;

-- take | drop | done | undo — قفل صف الختمة يمنع أن يحجز اثنان الجزء نفسه
create or replace function public.khatma_part(p_id uuid, p_n int, p_action text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas := public.khatma_open(p_id); p public.khatma_parts; d int;
begin
  if k.finished_at is not null then raise exception 'finished'; end if;
  if p_n is null or p_n not between 1 and k.split then raise exception 'unknown'; end if;
  select * into p from public.khatma_parts where khatma_id = p_id and n = p_n;
  if p_action = 'take' then
    if p.n is not null and public.khatma_busy(p, k.return_days) then
      if p.user_id is distinct from me or p.done_at is not null then raise exception 'taken'; end if;
      return public.khatma_get(p_id);
    end if;
    insert into public.khatma_parts (khatma_id, n, user_id) values (p_id, p_n, me)
    on conflict (khatma_id, n) do update set user_id = me, taken_at = now(), done_at = null, late_sent = false;
  elsif p_action = 'drop' and p.done_at is null and (p.user_id = me or k.owner = me) then
    delete from public.khatma_parts where khatma_id = p_id and n = p_n;
  elsif p_action = 'undo' and p.done_at is not null and p.user_id = me then
    update public.khatma_parts set done_at = null, taken_at = now(), late_sent = false where khatma_id = p_id and n = p_n;
  elsif p_action = 'done' and p.done_at is null and p.user_id = me then             -- ولو انتهت المدة ما لم يأخذه غيره
    update public.khatma_parts set done_at = now() where khatma_id = p_id and n = p_n;
    delete from public.khatma_notices where khatma_id = p_id and user_id = me and kind = 'late' and (data ->> 'n')::int = p_n;
    select count(*) into d from public.khatma_parts where khatma_id = p_id and done_at is not null;
    if d = k.split then
      update public.khatmas set finished_at = now() where id = p_id;
      insert into public.khatma_notices (user_id, khatma_id, kind, data)
      select user_id, p_id, 'end', jsonb_build_object('khatma', k.name, 'split', k.split) from public.khatma_members where khatma_id = p_id and not banned and n_end and user_id <> me;
    else
      insert into public.khatma_notices (user_id, khatma_id, kind, data)
      select user_id, p_id, 'done', jsonb_build_object('khatma', k.name, 'split', k.split, 'who', public.khatma_name(me), 'n', p_n, 'done', d)
        from public.khatma_members where khatma_id = p_id and not banned and n_done and user_id <> me;
    end if;
  else raise exception 'not_yours';
  end if;
  return public.khatma_get(p_id);
end $$;

create or replace function public.khatma_leave(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas := public.khatma_open(p_id);
begin
  if k.owner = me then raise exception 'unknown'; end if;                            -- صاحبها ينهيها من الإدارة
  perform public.khatma_remove(p_id, me, false);
  return public.khatma_home();
end $$;

create or replace function public.khatma_prefs(p_id uuid, p_done boolean, p_late boolean, p_end boolean) returns void language sql security definer set search_path = '' as $$
  update public.khatma_members set n_done = p_done, n_late = p_late, n_end = p_end where khatma_id = p_id and user_id = public.khatma_uid() and not banned;
$$;

-- لصاحب الختمة: remove | ban (رقم العضوية) · cancel (رقم الدعوة) · new_link | stop_link | delete
create or replace function public.khatma_manage(p_id uuid, p_action text, p_ref bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.khatmas := public.khatma_open(p_id, true); u uuid;
begin
  if p_action in ('remove', 'ban') then
    select user_id into u from public.khatma_members where id = p_ref and khatma_id = p_id and user_id is distinct from k.owner;
    if u is null then raise exception 'gone'; end if;
    perform public.khatma_remove(p_id, u, p_action = 'ban');
  elsif p_action = 'cancel' then
    update public.khatma_invites set status = 'cancelled' where id = p_ref and khatma_id = p_id and status = 'pending' returning user_id into u;
    delete from public.khatma_notices where khatma_id = p_id and user_id = u and kind = 'invite';
  elsif p_action = 'new_link' then update public.khatmas set token = public.khatma_token() where id = p_id;
  elsif p_action = 'stop_link' then update public.khatmas set token = null where id = p_id;
  elsif p_action = 'delete' then
    delete from public.khatmas where id = p_id;
    return public.khatma_home();
  else raise exception 'unknown';
  end if;
  return public.khatma_get(p_id);
end $$;

-- الظهور في البحث باسم المستخدم
create or replace function public.khatma_me(p_findable boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.khatma_ensure(public.khatma_uid());
  update public.khatma_users set findable = coalesce(p_findable, false) where user_id = public.khatma_uid();
  return public.khatma_home();
end $$;

-- تغيير اسم المستخدم: أول مرة في أي وقت، ثم مرة كل ٦٠ يوماً
create or replace function public.khatma_username(p_username text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); u text := lower(ltrim(trim(coalesce(p_username, '')), '@')); r public.khatma_users;
begin
  perform public.khatma_ensure(me);
  select * into r from public.khatma_users where user_id = me for update;
  if u <> r.username then
    if u !~ '^[a-z][a-z0-9._-]{2,19}$' then raise exception 'username'; end if;
    if u in ('rafiq', 'admin', 'support') then raise exception 'username_taken'; end if;
    if r.changed_at + interval '60 days' > now() then raise exception 'username_wait'; end if;
    update public.khatma_users set username = u, changed_at = now() where user_id = me;
  end if;
  return public.khatma_home();
exception when unique_violation then raise exception 'username_taken';
end $$;

create or replace function public.khatma_unblock(p_ref bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  delete from public.khatma_blocks where id = p_ref and user_id = public.khatma_uid();
  return public.khatma_home();
end $$;

-- بأول اسم المستخدم (٣ أحرف على الأقل)، ولا يظهر إلا من سمح ولم يحظر السائل
create or replace function public.khatma_find(p_q text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('username', username, 'name', public.khatma_name(user_id)) order by username), '[]'::jsonb) from (
    select u.username, u.user_id from public.khatma_users u, lower(ltrim(trim(p_q), '@')) q
    where char_length(q) >= 3 and starts_with(u.username, q) and u.findable and u.user_id <> public.khatma_uid()
      and not exists (select 1 from public.khatma_blocks b where b.user_id = u.user_id and b.blocked = public.khatma_uid())
    order by u.username limit 8) f;
$$;

create or replace function public.khatma_invite(p_id uuid, p_username text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := public.khatma_uid(); k public.khatmas := public.khatma_open(p_id, true); u uuid;
begin
  if k.finished_at is not null then raise exception 'finished'; end if;
  select user_id into u from public.khatma_users x where username = p_username and findable and user_id <> me
    and not exists (select 1 from public.khatma_blocks b where b.user_id = x.user_id and b.blocked = me);
  if u is null then raise exception 'user'; end if;
  perform public.khatma_send_invite(k, u);
  return public.khatma_get(p_id);
end $$;

-- ---------- للخادم (push-reminders): إشعارات آخر يوم ----------
create or replace function public.khatma_notices_due() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  -- الجزء المتأخر: مرة واحدة، قبل أن يعود متاحاً بيوم
  with late as (
    update public.khatma_parts p set late_sent = true
    from public.khatmas k, public.khatma_members m
    where k.id = p.khatma_id and m.khatma_id = p.khatma_id and m.user_id = p.user_id and not m.banned and m.n_late
      and k.finished_at is null and p.done_at is null and not p.late_sent and k.return_days > 1
      and p.taken_at + make_interval(days => k.return_days - 1) <= now() and public.khatma_busy(p, k.return_days)
    returning p.user_id, p.khatma_id, p.n, k.name, k.split)
  insert into public.khatma_notices (user_id, khatma_id, kind, data)
  select user_id, khatma_id, 'late', jsonb_build_object('khatma', name, 'split', split, 'n', n) from late;
  delete from public.khatma_notices where created_at < now() - interval '2 days';
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'user_id', user_id, 'khatma_id', khatma_id, 'kind', kind, 'data', data) order by id)
    from public.khatma_notices where created_at > now() - interval '1 day'), '[]'::jsonb);
end $$;

-- ---------- الصلاحيات: كل الدوال مغلقة، ثم نفتح ما يلزم ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'khatma\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('khatma_home', 'khatma_get', 'khatma_create', 'khatma_peek', 'khatma_join', 'khatma_answer', 'khatma_part', 'khatma_leave',
      'khatma_prefs', 'khatma_manage', 'khatma_me', 'khatma_username', 'khatma_unblock', 'khatma_find', 'khatma_invite') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
grant execute on function public.khatma_peek(text) to anon;
grant execute on function public.khatma_notices_due() to service_role;
