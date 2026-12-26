-- สภาพฐานข้อมูลจริงก่อน 0033 (ใช้ในเทสต์เท่านั้น ห้ามรันบนของจริง): hub เก่า 10 ธ.ค. 69 สามไฟล์จากกิ่ง claude/happy-faraday-e2adr2 + ตัวเก็บสถิติของ Northdesk
-- ไม่เคยเข้า main แต่ของค้างอยู่จริง (เช็ก 26 ธ.ค. 69: มี app_notice app_switches hub_reports และไม่มี public.client_errors)
alter table auth.users add column if not exists banned_until timestamptz; create table if not exists auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, factor_type text, status text); create table if not exists auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid); create table if not exists auth.refresh_tokens (id bigint, user_id text, session_id uuid);
-- SABAii Hub (10 ธ.ค. 69): ศูนย์ควบคุมของเจ้าของ → https://www.sabaii.app/hub/
--   เปิดได้เฉพาะบัญชีที่ profiles.role = 'admin' (เช็กในฐานข้อมูลทุกฟังก์ชัน ไม่พึ่งหน้าเว็บ)
--   หลักความเป็นส่วนตัว: hub เห็นแต่ "ตัวเลขรวม" — ไม่เปิดอ่านงาน/โน้ต/แชทส่วนตัวของเด็ก
--   เนื้อหาที่เห็นได้มีแค่สิ่งที่ถูกรายงาน (snapshot ใน content_reports ซึ่งแอดมินอ่านได้อยู่แล้วตั้งแต่ 0019)
--
--   app_notice           ประกาศ 1 อัน โชว์บนแอปของทุกคน (เปิด/ปิด/หมดเวลาเอง)
--   private.hub_log      บันทึกทุกอย่างที่ทำจาก hub (ใคร ทำอะไร เมื่อไร)
--   hub_overview()       ตัวเลขทั้งหมด: เป้าหมายแอป (งานที่จด/ส่ง/ส่งทัน) · ผู้ใช้ · ห้อง · แจ้งเตือน · รายงาน · การลบบัญชี
--   hub_reports(status)  รายงานเนื้อหา รวมตามชิ้น
--   hub_report_act(...)  ซ่อน / คืน / เอาออก / ไม่ผิด
--   hub_notice_set(...)  ตั้งหรือปิดประกาศ
--   app_notice_get()     แอปดึงประกาศ (ทุกคน)

-- ---------------------------------------------------------------- ประกาศ
create table if not exists public.app_notice (
  id          smallint    primary key default 1 check (id = 1),
  body        text        check (body is null or char_length(body) between 1 and 300),
  tone        text        not null default 'info' check (tone in ('info', 'warn')),
  until_at    timestamptz,
  updated_at  timestamptz not null default now()
);
comment on table public.app_notice is 'SABAii hub: the single in-app announcement. Read via app_notice_get(); written via hub_notice_set() (admins).';
alter table public.app_notice enable row level security;
revoke all on public.app_notice from anon, authenticated;
insert into public.app_notice (id) values (1) on conflict do nothing;

create table if not exists private.hub_log (
  id      bigint      generated always as identity primary key,
  actor   uuid        references auth.users (id) on delete set null,
  action  text        not null check (char_length(action) <= 40),
  detail  jsonb       check (detail is null or pg_column_size(detail) < 8192),
  at      timestamptz not null default now()
);
create index if not exists hub_log_at on private.hub_log (at desc);

create or replace function private.hub_guard()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return (select auth.uid());
end $$;
revoke all on function private.hub_guard() from public, anon, authenticated;

-- แปลงข้อความในงาน (jsonb) เป็นเวลา/วันที่ — ค่าเพี้ยนไม่ทำให้ทั้งหน้าพัง
create or replace function private.try_ts(p text)
returns timestamptz language plpgsql immutable set search_path = '' as $$
begin return nullif(p, '')::timestamptz; exception when others then return null; end $$;
create or replace function private.try_date(p text)
returns date language plpgsql immutable set search_path = '' as $$
begin return case when p ~ '^\d{4}-\d{2}-\d{2}$' then p::date end; exception when others then return null; end $$;
revoke all on function private.try_ts(text), private.try_date(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- ตัวเลขทั้งหมด
create or replace function public.hub_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Bangkok')::date;
  out jsonb;
begin
  perform private.hub_guard();
  -- บัญชีผู้ตรวจของ Google Play มีงานตัวอย่าง ไม่นับเป็นนักเรียนจริง
  with t as (
    select i.user_id,
           private.try_ts(i.data->>'created_at') created,
           private.try_ts(i.data->>'completed_at') completed,
           private.try_date(i.data->>'due_date') due,
           coalesce(i.data->>'status', 'todo') status
    from public.items i
    join public.profiles p on p.id = i.user_id
    where i.kind = 'task' and not i.deleted
      and coalesce(p.email, '') <> 'play-review@sabaii.app')
  select jsonb_build_object(
    'today', today,
    'goal', (select jsonb_build_object(
        'noted_7d',     count(*) filter (where created > now() - interval '7 days'),
        'noted_prev',   count(*) filter (where created between now() - interval '14 days' and now() - interval '7 days'),
        'done_7d',      count(*) filter (where status = 'done' and completed > now() - interval '7 days'),
        'done_prev',    count(*) filter (where status = 'done' and completed between now() - interval '14 days' and now() - interval '7 days'),
        'due_7d',       count(*) filter (where due between today - 7 and today - 1),
        'due_7d_done',  count(*) filter (where due between today - 7 and today - 1 and status = 'done'),
        'ontime_7d',    count(*) filter (where due between today - 7 and today - 1 and status = 'done'
                                           and (completed at time zone 'Asia/Bangkok')::date <= due),
        'overdue_now',  count(*) filter (where status <> 'done' and due < today and due >= today - 30),
        'kids_overdue', count(distinct user_id) filter (where status <> 'done' and due < today and due >= today - 30),
        'kids_noting_7d', count(distinct user_id) filter (where created > now() - interval '7 days'),
        'open_now',     count(*) filter (where status <> 'done'),
        'all',          count(*))
      from t),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
        'd', d,
        'noted',  (select count(*) from t where (created at time zone 'Asia/Bangkok')::date = d),
        'done',   (select count(*) from t where status = 'done' and (completed at time zone 'Asia/Bangkok')::date = d),
        'signup', (select count(*) from public.profiles where (created_at at time zone 'Asia/Bangkok')::date = d)
      ) order by d), '[]'::jsonb)
      from generate_series(today - 13, today, interval '1 day') g(dd), lateral (select dd::date d) x),
    'users', (select jsonb_build_object(
        'total',     count(*),
        'new_7d',    count(*) filter (where created_at > now() - interval '7 days'),
        'active_1d', count(*) filter (where last_seen_at > now() - interval '1 day'),
        'active_7d', count(*) filter (where last_seen_at > now() - interval '7 days'),
        'active_30d',count(*) filter (where last_seen_at > now() - interval '30 days'),
        'onboarded', count(*) filter (where onboarded_at is not null),
        'admins',    count(*) filter (where role = 'admin'))
      from public.profiles),
    'rooms', jsonb_build_object(
        'total',      (select count(*) from public.rooms),
        'active_7d',  (select count(distinct room_id) from (
                          select room_id from public.room_cards where created_at > now() - interval '7 days'
                          union all select room_id from public.room_messages where created_at > now() - interval '7 days') z),
        'cards_7d',   (select count(*) from public.room_cards where created_at > now() - interval '7 days'),
        'msgs_7d',    (select count(*) from public.room_messages where created_at > now() - interval '7 days' and deleted_at is null),
        'members',    (select count(distinct user_id) from public.room_members)),
    'social', jsonb_build_object(
        'friends',       (select count(*) from public.friendships where status = 'accepted'),
        'shared_notes',  (select count(*) from public.shared_notes),
        'blocks',        (select count(*) from public.user_blocks)),
    'push', jsonb_build_object(
        'devices',   (select count(*) from public.push_subs),
        'people',    (select count(distinct user_id) from public.push_subs),
        'sent_24h',  (select count(*) from public.push_sent where sent_at > now() - interval '1 day'),
        'last_sent', (select max(sent_at) from public.push_sent)),
    'reports', jsonb_build_object(
        'open',      (select count(*) from public.content_reports where status = 'open'),
        'open_items',(select count(distinct (kind, target_id)) from public.content_reports where status = 'open'),
        'week',      (select count(*) from public.content_reports where created_at > now() - interval '7 days')),
    'leaving', jsonb_build_object(
        'total',   (select count(*) from private.deleted_accounts),
        'd30',     (select count(*) from private.deleted_accounts where deleted_at > now() - interval '30 days'),
        'recent',  (select coalesce(jsonb_agg(jsonb_build_object('at', deleted_at, 'age', account_age_days, 'items', items_count, 'reason', reason) order by deleted_at desc), '[]'::jsonb)
                    from (select * from private.deleted_accounts order by deleted_at desc limit 8) r)),
    'notice', (select to_jsonb(n) - 'id' from public.app_notice n where id = 1),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action, 'detail', l.detail,
                       'who', coalesce(p.display_name, p.username, 'แอดมิน')) order by l.at desc), '[]'::jsonb)
            from (select * from private.hub_log order by at desc limit 30) l
            left join public.profiles p on p.id = l.actor),
    'me', (select jsonb_build_object('name', coalesce(display_name, username, email)) from public.profiles where id = (select auth.uid())),
    'at', now()
  ) into out;
  return out;
end $$;
revoke all on function public.hub_overview() from public, anon;
grant execute on function public.hub_overview() to authenticated;

-- ---------------------------------------------------------------- รายงาน (รวมตามชิ้น)
create or replace function public.hub_reports(p_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.hub_guard();
  if p_status not in ('open', 'done') then raise exception 'bad status' using errcode = '22023'; end if;
  return (
    select coalesce(jsonb_agg(g order by (g->>'last') desc), '[]'::jsonb) from (
      select jsonb_build_object(
        'kind', r.kind, 'target', r.target_id,
        'count', count(*), 'reasons', jsonb_agg(distinct r.reason),
        'details', coalesce(jsonb_agg(r.details) filter (where r.details is not null), '[]'::jsonb),
        'snapshot', (array_agg(r.snapshot order by r.created_at desc))[1],
        'status', (array_agg(r.status order by r.created_at desc))[1],
        'room', (select x.name from public.rooms x where x.id = (array_agg(r.room_id))[1]),
        'author', (select jsonb_build_object('name', p.display_name, 'username', p.username,
                     'reported', (select count(*) from public.content_reports c where c.target_user = p.id))
                   from public.profiles p where p.id = (array_agg(r.target_user))[1]),
        'hidden', case r.kind
            when 'message' then (select m.deleted_at is not null from public.room_messages m where m.id::text = r.target_id)
            when 'card'    then (select c.state = 'hidden' from public.room_cards c where c.id::text = r.target_id)
            when 'note'    then not exists (select 1 from public.shared_notes s where s.id::text = r.target_id)
            else null end,
        'first', min(r.created_at), 'last', max(r.created_at)) g
      from public.content_reports r
      where (p_status = 'open' and r.status = 'open') or (p_status = 'done' and r.status <> 'open' and r.handled_at > now() - interval '30 days')
      group by r.kind, r.target_id
      limit 200) q);
end $$;
revoke all on function public.hub_reports(text) from public, anon;
grant execute on function public.hub_reports(text) to authenticated;

-- hide    ซ่อนข้อความ/การ์ด (คืนได้) · โน้ต = เลิกแชร์ (โน้ตต้นฉบับในเครื่องเด็กยังอยู่) · โปรไฟล์ = ล้างชื่อ/รูป/คำแนะนำตัว
-- restore คืนข้อความ/การ์ดที่ซ่อน แล้วปิดรายงานว่า "ไม่ผิด"
-- dismiss ไม่ผิด ปิดรายงาน ไม่แตะเนื้อหา
create or replace function public.hub_report_act(p_kind text, p_target text, p_action text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard(); n int := 0;
begin
  if p_kind not in ('message', 'card', 'note', 'profile') or p_action not in ('hide', 'restore', 'dismiss') then
    raise exception 'bad action' using errcode = '22023'; end if;
  if p_action = 'hide' then
    if p_kind = 'message' then update public.room_messages set deleted_at = coalesce(deleted_at, now()) where id::text = p_target;
    elsif p_kind = 'card' then update public.room_cards set state = 'hidden' where id::text = p_target;
    elsif p_kind = 'note' then delete from public.shared_notes where id::text = p_target;
    else update public.profiles set display_name = null, avatar_url = null, bio = null where id::text = p_target;
    end if;
  elsif p_action = 'restore' then
    if p_kind = 'message' then update public.room_messages set deleted_at = null where id::text = p_target;
    elsif p_kind = 'card' then update public.room_cards set state = 'live' where id::text = p_target and state = 'hidden';
    else raise exception 'คืนได้เฉพาะข้อความและการ์ด' using errcode = 'P0001';
    end if;
  end if;
  update public.content_reports
     set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end, handled_at = now()
   where kind = p_kind and target_id = p_target and (status = 'open' or p_action = 'restore');
  get diagnostics n = row_count;
  insert into private.hub_log (actor, action, detail)
  values (me, 'report_' || p_action, jsonb_build_object('kind', p_kind, 'target', p_target, 'reports', n));
  return jsonb_build_object('ok', true, 'reports', n);
end $$;
revoke all on function public.hub_report_act(text, text, text) from public, anon;
grant execute on function public.hub_report_act(text, text, text) to authenticated;

-- ---------------------------------------------------------------- ประกาศ
create or replace function public.hub_notice_set(p_body text, p_tone text default 'info', p_hours integer default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard(); b text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if p_tone not in ('info', 'warn') then raise exception 'bad tone' using errcode = '22023'; end if;
  if char_length(b) > 300 then raise exception 'ประกาศยาวเกิน 300 ตัวอักษร' using errcode = 'P0001'; end if;
  if p_hours is not null and (p_hours < 1 or p_hours > 24 * 60) then raise exception 'bad hours' using errcode = '22023'; end if;
  update public.app_notice
     set body = b, tone = p_tone, until_at = case when p_hours is null then null else now() + make_interval(hours => p_hours) end, updated_at = now()
   where id = 1;
  insert into private.hub_log (actor, action, detail)
  values (me, case when b is null then 'notice_off' else 'notice_on' end, jsonb_build_object('body', b, 'tone', p_tone, 'hours', p_hours));
  return (select to_jsonb(n) - 'id' from public.app_notice n where id = 1);
end $$;
revoke all on function public.hub_notice_set(text, text, integer) from public, anon;
grant execute on function public.hub_notice_set(text, text, integer) to authenticated;

create or replace function public.app_notice_get()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('body', n.body, 'tone', n.tone, 'v', extract(epoch from n.updated_at)::bigint)
  from public.app_notice n
  where n.id = 1 and n.body is not null and (n.until_at is null or n.until_at > now());
$$;
revoke all on function public.app_notice_get() from public;
grant execute on function public.app_notice_get() to anon, authenticated;

-- บันทึก hub เก็บ 1 ปี
select cron.schedule('sabaii-purge-hub-log', '41 20 * * *',
  $$delete from private.hub_log where at < now() - interval '365 days'$$);
-- SABAii Hub ขั้น 2 (10 ธ.ค. 69): ให้ hub "รู้ครบ คุมครบ"
--   app_switches          สวิตช์ฉุกเฉินทั้งแอป: แชท · สร้างห้องใหม่ (ปิด = ทุกคนทำไม่ได้ทันที ข้อความบอกเด็กตรง ๆ)
--   private.client_errors ปัญหาที่เกิดในเครื่องเด็ก (แอปส่งมาเอง: ข้อความ error + รุ่น + หน้า — ไม่มีเนื้อหางาน/โน้ต)
--   log_client_error()    แอปเรียก · คนละไม่เกิน 30 ครั้ง/วัน · รวมเป็น 1 แถวต่อปัญหา
--   hub_errors() / hub_error_set()      ดู / ทำเครื่องหมายว่าแก้แล้ว / ไม่สนใจ
--   hub_users(q) / hub_user_set(...)    ค้นหาผู้ใช้ · ระงับ/เลิกระงับ (auth.users.banned_until + ตัด session) · ตั้ง/เลิกผู้ดูแล
--   hub_switch_set()       เปิด/ปิดสวิตช์
--   hub_overview()         เพิ่ม: สวิตช์ · ปัญหาใหม่ · คนที่ถูกระงับ
-- ทุกฟังก์ชันของ hub เช็ก private.hub_guard() (role = admin) · ทุกการกระทำลง private.hub_log

-- ---------------------------------------------------------------- สวิตช์
create table if not exists public.app_switches (
  key        text        primary key check (key in ('chat', 'rooms_new')),
  on_        boolean     not null default true,
  note       text        check (note is null or char_length(note) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.app_switches enable row level security;
revoke all on public.app_switches from anon, authenticated;
insert into public.app_switches (key) values ('chat'), ('rooms_new') on conflict do nothing;

create or replace function private.switch_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select on_ from public.app_switches where key = p_key), true);
$$;
revoke all on function private.switch_on(text) from public, anon, authenticated;

-- ใส่ด่านสวิตช์ที่ต้นฟังก์ชัน (ถ้าสร้างฟังก์ชันเหล่านี้ใหม่ใน migration หลังจากนี้ ต้องใส่ด่านเดิมกลับด้วย)
do $mig$
declare
  fns text[][] := array[
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)', 'chat', 'ตอนนี้ปิดแชทชั่วคราว ลองใหม่ภายหลัง'],
    ['public.room_create(text,text)', 'rooms_new', 'ตอนนี้ปิดการสร้างห้องใหม่ชั่วคราว ลองใหม่ภายหลัง']];
  def text; i int;
begin
  for i in 1 .. array_length(fns, 1) loop
    def := pg_get_functiondef(fns[i][1]::regprocedure);
    if position('private.switch_on(' in def) > 0 then continue; end if;
    if (length(def) - length(replace(def, E'\nbegin', ''))) / 6 <> 1 then
      raise exception 'migration 0027: หา begin ใน % ไม่เจอหรือเจอหลายที่', fns[i][1]; end if;
    execute replace(def, E'\nbegin', E'\nbegin\n  if not private.switch_on(''' || fns[i][2] || ''') then raise exception ''' || fns[i][3] || ''' using errcode = ''P0001''; end if;');
  end loop;
end $mig$;

create or replace function public.hub_switch_set(p_key text, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard();
begin
  if p_key not in ('chat', 'rooms_new') or p_on is null then raise exception 'bad switch' using errcode = '22023'; end if;
  update public.app_switches set on_ = p_on, updated_at = now() where key = p_key;
  insert into private.hub_log (actor, action, detail) values (me, 'switch', jsonb_build_object('key', p_key, 'on', p_on));
  return (select jsonb_object_agg(key, jsonb_build_object('on', on_, 'at', updated_at)) from public.app_switches);
end $$;
revoke all on function public.hub_switch_set(text, boolean) from public, anon;
grant execute on function public.hub_switch_set(text, boolean) to authenticated;

-- ---------------------------------------------------------------- ปัญหาในเครื่องเด็ก
create table if not exists private.client_errors (
  fp         text        primary key,
  message    text        not null,
  stack      text,
  version    text,
  page       text,
  ua         text,
  count      integer     not null default 1,
  status     text        not null default 'open' check (status in ('open', 'fixed', 'ignored')),
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now()
);
create index if not exists client_errors_last on private.client_errors (last_at desc);
create table if not exists private.client_error_seen (
  fp      text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  n       integer not null default 1,
  primary key (fp, user_id, day)
);
create index if not exists client_error_seen_user_day on private.client_error_seen (user_id, day);

create or replace function public.log_client_error(p_message text, p_stack text default null, p_version text default null, p_page text default null, p_ua text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); msg text := left(btrim(coalesce(p_message, '')), 300); f text;
begin
  if me is null or msg = '' then return; end if;
  if (select coalesce(sum(n), 0) from private.client_error_seen where user_id = me and day = current_date) >= 30 then return; end if;
  -- ปัญหาเดียวกัน = ข้อความเดียวกัน (ตัดตัวเลข/รหัสที่เปลี่ยนทุกครั้งออก) + บรรทัดแรกของ stack
  f := md5(regexp_replace(msg, '[0-9a-f]{8,}|\d+', '#', 'g') || '|' || coalesce(regexp_replace(split_part(left(p_stack, 2000), E'\n', 2), ':\d+:\d+', '', 'g'), ''));
  insert into private.client_errors as e (fp, message, stack, version, page, ua)
  values (f, msg, left(p_stack, 2000), left(p_version, 20), left(p_page, 80), left(p_ua, 160))
  on conflict (fp) do update set count = e.count + 1, last_at = now(), version = excluded.version, page = excluded.page, ua = excluded.ua,
    stack = coalesce(excluded.stack, e.stack),
    status = case when e.status = 'fixed' and excluded.version is distinct from e.version then 'open' else e.status end; -- แก้แล้วแต่รุ่นใหม่ยังเจอ = กลับมาเปิด
  insert into private.client_error_seen as s (fp, user_id) values (f, me)
  on conflict (fp, user_id, day) do update set n = s.n + 1;
end $$;
revoke all on function public.log_client_error(text, text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text, text) to authenticated;

create or replace function public.hub_errors(p_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.hub_guard();
  if p_status not in ('open', 'fixed', 'ignored') then raise exception 'bad status' using errcode = '22023'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'fp', e.fp, 'message', e.message, 'stack', e.stack, 'version', e.version, 'page', e.page, 'ua', e.ua,
      'count', e.count, 'first', e.first_at, 'last', e.last_at, 'status', e.status,
      'people', (select count(distinct s.user_id) from private.client_error_seen s where s.fp = e.fp),
      'people_7d', (select count(distinct s.user_id) from private.client_error_seen s where s.fp = e.fp and s.day > current_date - 7))
    order by e.last_at desc), '[]'::jsonb)
    from (select * from private.client_errors where status = p_status order by last_at desc limit 100) e);
end $$;
revoke all on function public.hub_errors(text) from public, anon;
grant execute on function public.hub_errors(text) to authenticated;

create or replace function public.hub_error_set(p_fp text, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard();
begin
  if p_status not in ('open', 'fixed', 'ignored') then raise exception 'bad status' using errcode = '22023'; end if;
  update private.client_errors set status = p_status where fp = p_fp;
  insert into private.hub_log (actor, action, detail)
  values (me, 'error_' || p_status, jsonb_build_object('message', (select left(message, 120) from private.client_errors where fp = p_fp)));
end $$;
revoke all on function public.hub_error_set(text, text) from public, anon;
grant execute on function public.hub_error_set(text, text) to authenticated;

-- ปัญหาที่ไม่เกิดมา 90 วันลบเอง
select cron.schedule('sabaii-purge-client-errors', '47 20 * * *',
  $$delete from private.client_error_seen where day < current_date - 90; delete from private.client_errors where last_at < now() - interval '90 days'$$);

-- ---------------------------------------------------------------- ผู้ใช้
create or replace function private.hub_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.display_name, 'username', p.username, 'email', p.email, 'avatar', p.avatar_url,
    'role', p.role, 'providers', p.providers, 'created', p.created_at, 'last_seen', p.last_seen_at,
    'onboarded', p.onboarded_at is not null,
    'suspended', coalesce(u.banned_until > now(), false),
    'tasks', (select count(*) from public.items i where i.user_id = p.id and i.kind = 'task' and not i.deleted),
    'done', (select count(*) from public.items i where i.user_id = p.id and i.kind = 'task' and not i.deleted and i.data->>'status' = 'done'),
    'rooms', (select count(*) from public.room_members m where m.user_id = p.id),
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and (f.a = p.id or f.b = p.id)),
    'reported', (select count(*) from public.content_reports c where c.target_user = p.id),
    'push', exists (select 1 from public.push_subs s where s.user_id = p.id))
  from public.profiles p left join auth.users u on u.id = p.id where p.id = p_id;
$$;
revoke all on function private.hub_user_json(uuid) from public, anon, authenticated;

-- ค้นจากชื่อ / @ชื่อผู้ใช้ / อีเมล · ว่าง = คนที่เปิดแอปล่าสุด · "!" = คนที่ถูกระงับ · "@admin" = ผู้ดูแล
create or replace function public.hub_users(p_q text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_q, '')));
begin
  perform private.hub_guard();
  return (select coalesce(jsonb_agg(private.hub_user_json(x.id) order by x.ord), '[]'::jsonb) from (
    select p.id, row_number() over (order by p.last_seen_at desc nulls last, p.created_at desc) ord
    from public.profiles p left join auth.users u on u.id = p.id
    where case
      when q = '' then true
      when q = '!' then u.banned_until > now()
      when q = '@admin' then p.role = 'admin'
      else lower(coalesce(p.display_name, '')) like '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%'
        or coalesce(p.username, '') like replace(replace(ltrim(q, '@'), '%', '\%'), '_', '\_') || '%'
        or lower(coalesce(p.email, '')) like '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%'
        or p.id::text = q
    end
    order by p.last_seen_at desc nulls last, p.created_at desc
    limit 40) x);
end $$;
revoke all on function public.hub_users(text) from public, anon;
grant execute on function public.hub_users(text) to authenticated;

create or replace function public.hub_user_set(p_user uuid, p_action text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard();
begin
  if p_action not in ('suspend', 'unsuspend', 'make_admin', 'remove_admin') then raise exception 'bad action' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'ไม่เจอผู้ใช้นี้' using errcode = 'P0002'; end if;
  if p_user = me and p_action in ('suspend', 'remove_admin') then raise exception 'ทำกับบัญชีตัวเองไม่ได้' using errcode = 'P0001'; end if;
  if p_action = 'suspend' then
    if (select role from public.profiles where id = p_user) = 'admin' then raise exception 'เลิกเป็นผู้ดูแลก่อน แล้วค่อยระงับ' using errcode = 'P0001'; end if;
    update auth.users set banned_until = 'infinity' where id = p_user;
    delete from auth.sessions where user_id = p_user;          -- หลุดจากทุกเครื่องภายใน ~1 ชม. (token ที่ออกไปแล้วหมดอายุ)
    delete from public.push_subs where user_id = p_user;       -- ไม่เด้งแจ้งเตือนต่อ
  elsif p_action = 'unsuspend' then
    update auth.users set banned_until = null where id = p_user;
  elsif p_action = 'make_admin' then
    update public.profiles set role = 'admin' where id = p_user;
  else
    update public.profiles set role = 'user' where id = p_user;
  end if;
  insert into private.hub_log (actor, action, detail)
  values (me, 'user_' || p_action, jsonb_build_object('user', p_user,
    'name', (select coalesce(display_name, username, email) from public.profiles where id = p_user)));
  return private.hub_user_json(p_user);
end $$;
revoke all on function public.hub_user_set(uuid, text) from public, anon;
grant execute on function public.hub_user_set(uuid, text) to authenticated;

-- ---------------------------------------------------------------- ภาพรวม: เพิ่มสวิตช์ · ปัญหา · ระงับ
do $mig$
declare def text := pg_get_functiondef('public.hub_overview()'::regprocedure);
  old text := $o$    'me', (select$o$;
begin
  if position('''switches''' in def) > 0 then return; end if;
  if position(old in def) = 0 then raise exception 'migration 0027: ไม่เจอจุดแทรกใน hub_overview'; end if;
  execute replace(def, old, $n$    'switches', (select jsonb_object_agg(key, jsonb_build_object('on', on_, 'at', updated_at)) from public.app_switches),
    'errors', jsonb_build_object(
        'open',     (select count(*) from private.client_errors where status = 'open'),
        'new_24h',  (select count(*) from private.client_errors where status = 'open' and first_at > now() - interval '1 day'),
        'people_24h', (select count(distinct user_id) from private.client_error_seen where day >= current_date - 1)),
    'suspended', (select count(*) from auth.users where banned_until > now()),
$n$ || old);
end $mig$;
-- SABAii Hub ขั้น 3 (10 ธ.ค. 69): ความปลอดภัย
--   1) Hub ต้องยืนยันรหัส 2 ชั้น (TOTP · aal2 ใน JWT) ทุกคำสั่ง — บัญชีผู้ดูแลหลุด (รหัสอีเมล/Google ถูกขโมย) ก็ยังคุมแอปไม่ได้
--      ทำมือถือหาย: ลบวิธีเดิมด้วย SQL `delete from auth.mfa_factors where user_id = '<id>'` แล้วตั้งใหม่ใน /hub/
--   2) จำกัดการจัดการบัญชีจาก Hub 20 ครั้ง/ชม. ต่อผู้ดูแล (บัญชีหลุดก็ไล่ระงับทั้งแอปไม่ได้ในทีเดียว)
--   3) ลบระบบเก็บ error เก่าที่ค้าง (public.log_client_error(jsonb) — คนไม่ล็อกอินก็เรียกได้ ไม่มีโค้ดใช้ · ตารางว่าง)
--   4) ปัญหาในเครื่องเด็กเก็บ 7 วัน ตามนโยบายความเป็นส่วนตัว (/privacy/ "ข้อผิดพลาดของแอป … เก็บ 7 วัน")

create or replace function private.hub_guard()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then
    raise exception 'mfa required' using errcode = '42501';
  end if;
  return (select auth.uid());
end $$;
revoke all on function private.hub_guard() from public, anon, authenticated;

do $mig$
declare def text := pg_get_functiondef('public.hub_user_set(uuid,text)'::regprocedure);
  old text := $o$  if not exists (select 1 from public.profiles where id = p_user) then$o$;
begin
  if position('hub_user_rate' in def) > 0 then return; end if;
  if position(old in def) = 0 then raise exception 'migration 0028: ไม่เจอจุดแทรกใน hub_user_set'; end if;
  execute replace(def, old, $n$  -- hub_user_rate: ไม่เกิน 20 ครั้ง/ชม.
  if (select count(*) from private.hub_log where actor = me and action like 'user\_%' and at > now() - interval '1 hour') >= 20 then
    raise exception 'จัดการบัญชีครบ 20 ครั้งในชั่วโมงนี้แล้ว รอสักพัก' using errcode = 'P0001'; end if;
$n$ || old);
end $mig$;

-- ระบบเก่า: ลบเฉพาะเมื่อยังว่างจริง
do $mig$
begin
  if to_regprocedure('public.log_client_error(jsonb)') is not null then
    drop function public.log_client_error(jsonb);
  end if;
  if to_regclass('public.client_errors') is not null then
    if exists (select 1 from public.client_errors) then
      raise notice 'public.client_errors มีข้อมูล — ไม่ลบตาราง';
    else
      drop table public.client_errors;
    end if;
  end if;
end $mig$;

select cron.schedule('sabaii-purge-client-errors', '47 20 * * *',
  $$delete from private.client_error_seen where day < current_date - 7; delete from private.client_errors where last_at < now() - interval '7 days'$$);
-- ---------------- Northdesk (northdesk/db/analytics.sql)
create schema if not exists northdesk;
create table if not exists northdesk.daily_activity (
  day date not null,
  account uuid not null references auth.users(id) on delete cascade,
  primary key (day, account)
);
create or replace function public.touch_last_seen()
returns void language sql volatile security definer set search_path = '' as $$
  with actor as (select auth.uid() as id)
  update public.profiles set last_seen_at = now()
  where id = (select id from actor) and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');

  insert into northdesk.daily_activity (day, account)
  select (now() at time zone 'Asia/Bangkok')::date, a.id
  from public.profiles a where a.id = (select auth.uid())
  on conflict do nothing;
$$;
revoke all on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;
