-- SABAii 0.99.52: หลังบ้านของนักพัฒนา (/hub/) รอบแรก = หน้าวันนี้ · บั๊ก · รายงาน
-- รันซ้ำได้ · แอปใช้ได้ทั้งก่อนและหลังรันไฟล์นี้ (cloud.touch ถอยไปแบบเดิมเอง)
-- เพิ่มอย่างเดียว: ฐานข้อมูลจริงมีของ hub เก่าค้างอยู่ (hub_log, hub_reports, hub_report_act ...) → ใช้ชื่อที่ไม่ชน ไม่ลบไม่แก้ของเก่า
--   เทสต์จำลองสภาพนั้นที่ tests/hub-db.test.mjs (tests/db/live-extra.sql)
--
-- สิทธิ์: ทุกฟังก์ชัน hub_* เช็ก private.is_admin() (profiles.role = 'admin') ในฐานข้อมูลทุกครั้งที่เรียก
--   ตารางทั้งหมดอยู่ใน schema private = เรียกผ่าน API ตรง ๆ ไม่ได้ · ไม่มีฟังก์ชันไหนคืนอีเมล หรืออ่านแชท/โน้ต/รูปที่ไม่ถูกรายงาน
--   เปิดดูเนื้อหาที่ถูกรายงาน · ซ่อน · คืน · ปิดเรื่อง · เปลี่ยนสถานะบั๊ก = จดใน private.hub_journal ทุกครั้ง
-- เก็บเพิ่ม: วันไหนใครเปิดแอป (ไม่มีรายละเอียดว่าทำอะไร) 90 วัน · ยอดบั๊กรายวันแบบไม่มีชื่อคน 90 วัน

-- ================================================================ 1) ตาราง
create table if not exists private.daily_activity (
  day      date        not null,
  user_id  uuid        not null references auth.users (id) on delete cascade,
  first_at timestamptz not null default now(),
  version  text,
  primary key (day, user_id)
);
create index if not exists daily_activity_user on private.daily_activity (user_id);
-- ใครเริ่มใช้รุ่นไหนเมื่อไหร่ → เวลาออกรุ่น + จำนวนคนต่อรุ่น
create table if not exists private.version_users (
  version  text        not null,
  user_id  uuid        not null references auth.users (id) on delete cascade,
  first_at timestamptz not null default now(),
  primary key (version, user_id)
);
create index if not exists version_users_user on private.version_users (user_id);
-- ยอดบั๊กรายวัน (ไม่มีชื่อคน) · ของดิบใน client_errors เก็บ 7 วัน
create table if not exists private.bug_days (
  day     date    not null,
  sig     text    not null,
  version text    not null default '',
  n       integer not null,
  people  integer not null,
  primary key (day, sig, version)
);
create table if not exists private.hit_days (day date primary key, hit integer not null);
create table if not exists private.bug_marks (
  sig      text        primary key check (sig ~ '^[0-9a-f]{32}$'),
  state    text        not null check (state in ('fixed', 'ignored')),
  fixed_in text        check (fixed_in is null or fixed_in ~ '^\d{1,3}\.\d{1,3}\.\d{1,3}$'),
  message  text,
  by_user  uuid        references auth.users (id) on delete set null,
  at       timestamptz not null default now()
);
-- ของที่ผู้ดูแลระบบซ่อนไว้ · ยังมีแถวอยู่ = เจ้าของ/หัวห้องเปิดกลับเองไม่ได้
create table if not exists private.hub_holds (
  kind      text        not null check (kind in ('message', 'card', 'note', 'profile')),
  target_id text        not null,
  owner     uuid        references auth.users (id) on delete cascade,
  saved     jsonb       not null default '{}',
  by_user   uuid        references auth.users (id) on delete set null,
  at        timestamptz not null default now(),
  primary key (kind, target_id)
);
create index if not exists hub_holds_owner on private.hub_holds (owner);
create table if not exists private.hub_journal (
  id      bigint      generated always as identity primary key,
  at      timestamptz not null default now(),
  by_user uuid        references auth.users (id) on delete set null,
  action  text        not null,
  kind    text,
  target  text,
  detail  text
);
create index if not exists hub_journal_target on private.hub_journal (kind, target, at desc);
alter table private.daily_activity enable row level security;
alter table private.version_users enable row level security;
alter table private.bug_days enable row level security;
alter table private.hit_days enable row level security;
alter table private.bug_marks enable row level security;
alter table private.hub_holds enable row level security;
alter table private.hub_journal enable row level security;
revoke all on private.daily_activity, private.version_users, private.bug_days, private.hit_days, private.bug_marks, private.hub_holds, private.hub_journal from public, anon, authenticated;
create index if not exists items_task_updated on public.items (updated_at) where kind = 'task';

-- ================================================================ 2) เปิดแอป → จดว่าวันนี้ใช้ + รุ่นอะไร
--   ชื่อใหม่ app_opened แล้วเรียก touch_last_seen() ตัวเดิมต่อ: ฐานข้อมูลจริงอาจมีระบบอื่น (Northdesk) เก็บสถิติในนั้นอยู่ ห้ามทับ
create or replace function public.app_opened(p_version text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); v text := case when p_version ~ '^\d{1,3}\.\d{1,3}\.\d{1,3}$' then p_version end;
begin
  if me is null then return; end if;
  perform public.touch_last_seen();
  insert into private.daily_activity as d (day, user_id, version) values ((now() at time zone 'Asia/Bangkok')::date, me, v)
  on conflict (day, user_id) do update set version = excluded.version where excluded.version is not null and d.version is distinct from excluded.version;
  -- เลขรุ่นมาจากเครื่องผู้ใช้ (ปลอมได้) → คนละไม่เกิน 30 รุ่นต่อวัน กันตารางบวม
  if v is not null and (select count(*) from private.version_users where user_id = me and first_at > now() - interval '1 day') < 30 then
    insert into private.version_users (version, user_id) values (v, me) on conflict do nothing;
  end if;
end $$;
revoke all on function public.app_opened(text) from public, anon;
grant execute on function public.app_opened(text) to authenticated;

-- ================================================================ 3) บั๊กตัวเดียวกัน = ลายเซ็นเดียวกัน (ข้อความที่ตัดเลข/รหัส/ลิงก์ออก + ไฟล์แรกของแอปที่พัง)
--   ไม่ใช้เลขบรรทัด: ออกรุ่นใหม่บรรทัดเลื่อน = ไม่นับเป็นบั๊กใหม่
create or replace function private.bug_file(p_stack text)
returns text language sql immutable set search_path = '' as $$ select substring(p_stack from 'src/([A-Za-z0-9_/-]+\.js)'); $$;
create or replace function private.bug_sig(p_message text, p_stack text)
returns text language sql immutable set search_path = '' as $$
  select md5(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(p_message, '')),
      'https?://[^\s''")]+', 'url', 'g'), '[0-9a-f]{8}-[0-9a-f-]{27}', 'id', 'g'), 'evaluating ''[a-z_$][\w$]{0,2}\.', 'evaluating ''_.', 'g'), '\d+', '#', 'g')
    || '|' || coalesce(private.bug_file(p_stack), ''));
$$;
revoke all on function private.bug_file(text), private.bug_sig(text, text) from public, anon, authenticated;
-- hub เก่า (10 ธ.ค. 69 · รันบนฐานข้อมูลจริงแต่ไม่เคยเข้า main) ลบตารางนี้ทิ้งไปแล้ว → สร้างคืนแบบ 0017
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  version text, route text, message text not null, stack text, ua text, online boolean
);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
create index if not exists client_errors_at on public.client_errors (at desc);
create index if not exists client_errors_user on public.client_errors (user_id, at desc);
alter table public.client_errors add column if not exists sig text;
update public.client_errors set sig = private.bug_sig(message, stack) where sig is null;
create index if not exists client_errors_sig on public.client_errors (sig, at desc);

-- เหมือนเดิม (0017) + เก็บลายเซ็น + แยกโควตาของคนที่ยังไม่เข้าสู่ระบบ (ยิงขยะโดยไม่มีบัญชี = ไม่กินที่ของบั๊กจากผู้ใช้จริง)
create or replace function public.log_client_error(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); m text; s text; cap10 int := 100; cap24 int := 1600;
begin
  if me is null then cap10 := 30; cap24 := 400; end if;
  if jsonb_typeof(p) is distinct from 'object' or coalesce(btrim(p->>'msg'), '') = '' then return; end if;
  if (select count(*) from public.client_errors where at > now() - interval '10 minutes' and (user_id is null) = (me is null)) >= cap10 then return; end if;
  if (select count(*) from public.client_errors where at > now() - interval '1 day' and (user_id is null) = (me is null)) >= cap24 then return; end if;
  if me is not null and (select count(*) from public.client_errors where user_id = me and at > now() - interval '1 hour') >= 20 then return; end if;
  m := left(p->>'msg', 300); s := left(p->>'stack', 1000);
  insert into public.client_errors (user_id, version, route, message, stack, ua, online, sig)
  values (me, case when p->>'v' ~ '^\d{1,3}\.\d{1,3}\.\d{1,3}$' then p->>'v' end, left(p->>'route', 40), m, s, left(p->>'ua', 200),
          case when p->>'online' in ('true', 'false') then (p->>'online')::boolean end, private.bug_sig(m, s));
end $$;
revoke all on function public.log_client_error(jsonb) from public;
grant execute on function public.log_client_error(jsonb) to anon, authenticated;

-- สรุปยอดรายวันของ 6 วันที่จบแล้ว + ล้างของเก่า (cron ทุกคืน 00:11 เวลาไทย)
create or replace function private.hub_roll()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  insert into private.bug_days as b (day, sig, version, n, people)
  select (e.at at time zone 'Asia/Bangkok')::date, e.sig, coalesce(e.version, ''), count(*), count(distinct e.user_id)
  from public.client_errors e
  where e.sig is not null and e.at >= (today - 6)::timestamp at time zone 'Asia/Bangkok' and e.at < today::timestamp at time zone 'Asia/Bangkok'
  group by 1, 2, 3
  on conflict (day, sig, version) do update set n = excluded.n, people = excluded.people;
  insert into private.hit_days (day, hit)
  select d::date, (select count(distinct e.user_id) from public.client_errors e
                   where e.at >= d at time zone 'Asia/Bangkok' and e.at < (d + interval '1 day') at time zone 'Asia/Bangkok')
  from generate_series((today - 6)::timestamp, (today - 1)::timestamp, interval '1 day') d
  on conflict (day) do update set hit = excluded.hit;
  delete from public.client_errors where at < now() - interval '7 days';
  delete from private.bug_days where day < today - 90;
  delete from private.hit_days where day < today - 90;
  delete from private.daily_activity where day < today - 90;
  delete from private.version_users where first_at < now() - interval '90 days';
  delete from private.hub_journal where at < now() - interval '365 days';
end $$;
revoke all on function private.hub_roll() from public, anon, authenticated;
select cron.schedule('sabaii-hub-roll', '11 17 * * *', $$select private.hub_roll()$$);

-- ================================================================ 4) อ่าน: หน้าวันนี้ + บั๊ก
create or replace function private.hub_need_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'หน้านี้สำหรับผู้ดูแลระบบเท่านั้น' using errcode = '42501'; end if;
  return (select auth.uid());
end $$;
create or replace function private.safe_ts(p text)
returns timestamptz language plpgsql stable set search_path = '' as $$
begin return p::timestamptz; exception when others then return null; end $$;

create or replace function private.hub_bug_rows()
returns jsonb language sql stable security definer set search_path = '' as $$
  with e as (
    select * from public.client_errors where at > now() - interval '7 days' and sig is not null
  ), g as (
    select sig, count(*) as n, count(distinct user_id) as people, count(*) filter (where user_id is null) as anon,
      count(*) filter (where at > now() - interval '24 hours') as n24, count(distinct user_id) filter (where at > now() - interval '24 hours') as people24,
      min(at) as first_at, max(at) as last_at, count(*) filter (where online = false) as offline
    from e group by sig
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'sig', g.sig, 'n', g.n, 'people', g.people, 'anon', g.anon, 'n24', g.n24, 'people24', g.people24, 'first_at', g.first_at, 'last_at', g.last_at, 'offline', g.offline,
    'msg', l.message, 'stack', l.stack, 'stack_v', l.version, 'file', private.bug_file(l.stack),
    'versions', (select jsonb_agg(jsonb_build_object('v', x.version, 'n', x.n, 'people', x.p, 'anon', x.a, 'last_at', x.t)) from
       (select version, count(*) as n, count(distinct user_id) as p, count(*) filter (where user_id is null) as a, max(at) as t from e where e.sig = g.sig and version is not null group by version) x),
    'routes', (select jsonb_agg(jsonb_build_object('r', x.route, 'n', x.n) order by x.n desc) from (select route, count(*) as n from e where e.sig = g.sig and route is not null group by route) x),
    'uas', (select jsonb_agg(jsonb_build_object('ua', x.ua, 'n', x.n, 'people', x.p) order by x.n desc) from
       (select ua, count(*) as n, count(distinct user_id) as p from e where e.sig = g.sig group by ua order by 2 desc limit 12) x),
    'slots', (select jsonb_agg(jsonb_build_array(x.t, x.n) order by x.t) from
       (select floor(extract(epoch from at) / 1800)::bigint * 1800 as t, count(*) as n from e where e.sig = g.sig and at > now() - interval '24 hours' group by 1) x),
    'days', (select jsonb_agg(jsonb_build_array(x.d, x.n) order by x.d) from
       (select (at at time zone 'Asia/Bangkok')::date as d, count(*) as n from e where e.sig = g.sig group by 1) x),
    'old', (select case when count(*) > 0 then jsonb_build_object('n', sum(b.n), 'first', min(b.day), 'versions', jsonb_agg(distinct b.version)) end
            from private.bug_days b where b.sig = g.sig and b.day < ((now() - interval '7 days') at time zone 'Asia/Bangkok')::date),
    'state', k.state, 'fixed_in', k.fixed_in, 'mark_at', k.at) order by g.people24 desc, g.n24 desc, g.last_at desc), '[]'::jsonb)
  from (select * from g order by people24 desc, n24 desc, last_at desc limit 100) g
  cross join lateral (select e.message, e.stack, e.version from e where e.sig = g.sig order by (e.stack is not null) desc, e.at desc limit 1) l
  left join private.bug_marks k on k.sig = g.sig;
$$;

create or replace function private.hub_versions()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('v', x.version, 'at', x.at, 'people', x.people) order by x.ord desc), '[]'::jsonb) from
    (select v.version, min(v.first_at) as at, count(*) as people, string_to_array(v.version, '.')::int[] as ord
     from private.version_users v join public.profiles p on p.id = v.user_id
     group by v.version having count(*) >= 2 or bool_or(p.role = 'admin') order by 4 desc limit 12) x;
$$;

-- คืนตัวเลข 15 วัน: *_now = นับถึงเวลานี้ของวันนั้น (เทียบวันนี้ที่ยังไม่จบกับวันก่อน ๆ ได้ตรงกัน)
create or replace function public.hub_today()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; tod time := (now() at time zone 'Asia/Bangkok')::time;
        t0 timestamptz := ((now() at time zone 'Asia/Bangkok')::date - 14)::timestamp at time zone 'Asia/Bangkok'; days jsonb; jobs jsonb; net jsonb;
begin
  perform private.hub_need_admin();
  with d as (select x::date as day from generate_series((today - 14)::timestamp, today::timestamp, interval '1 day') x),
  act as (select day, count(*) as n, count(*) filter (where (first_at at time zone 'Asia/Bangkok')::time <= tod) as nn, count(*) filter (where version is not null) as rep
          from private.daily_activity where day >= today - 14 group by day),
  hit as (select h.day, h.hit from private.hit_days h where h.day >= today - 14 and h.day < today - 5
          union all
          select (at at time zone 'Asia/Bangkok')::date, count(distinct user_id) from public.client_errors
          where at >= (today - 5)::timestamp at time zone 'Asia/Bangkok' group by 1),
  tk as (select (c at time zone 'Asia/Bangkok')::date as day, count(*) as n, count(*) filter (where (c at time zone 'Asia/Bangkok')::time <= tod) as nn
         from (select private.safe_ts(data->>'created_at') as c from public.items where kind = 'task' and updated_at >= t0 and not deleted) z
         where c >= t0 and c <= now() group by 1),
  su as (select (created_at at time zone 'Asia/Bangkok')::date as day, count(*) as n, count(*) filter (where (created_at at time zone 'Asia/Bangkok')::time <= tod) as nn
         from public.profiles where created_at >= t0 group by 1)
  select jsonb_agg(jsonb_build_object('d', d.day, 'active', act.n, 'active_now', act.nn, 'rep', coalesce(act.rep, 0), 'hit', hit.hit,
           'tasks', coalesce(tk.n, 0), 'tasks_now', coalesce(tk.nn, 0), 'signups', coalesce(su.n, 0), 'signups_now', coalesce(su.nn, 0)) order by d.day)
    into days from d left join act using (day) left join hit using (day) left join tk using (day) left join su using (day);
  begin
    select jsonb_agg(jsonb_build_object('name', j.jobname, 'every', j.schedule, 'on', j.active, 'last_at', r.start_time, 'status', r.status)) into jobs
    from cron.job j left join lateral (select c.start_time, c.status from cron.job_run_details c
      where c.jobid = j.jobid and c.runid > (select max(runid) - 5000 from cron.job_run_details) order by c.runid desc limit 1) r on true
    where j.jobname like 'sabaii-%';
  exception when others then jobs := null; end;
  begin
    select jsonb_build_object('n', count(*), 'bad', count(*) filter (where timed_out or error_msg is not null or status_code is null or status_code >= 300), 'last_at', max(created)) into net
    from net._http_response where created > now() - interval '1 hour';
  exception when others then net := null; end;
  return jsonb_build_object('now', now(), 'days', days, 'started', (select min(day) from private.daily_activity), 'bugs', private.hub_bug_rows(), 'versions', private.hub_versions(),
    'reports', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (select kind, target_id as id, count(distinct reporter) as people, jsonb_agg(distinct reason) as reasons, min(created_at) as first_at, max(created_at) as last_at,
        private.hub_hidden(kind, target_id) as hidden from public.content_reports where status = 'open' group by kind, target_id order by max(created_at) desc limit 50) r),
    'errors', (select jsonb_build_object('user10', count(*) filter (where user_id is not null and at > now() - interval '10 minutes'), 'user24', count(*) filter (where user_id is not null), 'anon24', count(*) filter (where user_id is null))
               from public.client_errors where at > now() - interval '1 day'),
    'jobs', jobs, 'net', net);
end $$;

-- p_state: fixed (แก้แล้วในรุ่น p_version) · ignored (ไม่ใช่บั๊ก) · open (เปิดใหม่)
create or replace function public.hub_bug_mark(p_sig text, p_state text, p_version text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); m text;
begin
  if p_state is null or p_state not in ('fixed', 'ignored', 'open') then raise exception 'สถานะไม่ถูกต้อง' using errcode = '22023'; end if;
  if p_state = 'fixed' and coalesce(p_version, '') !~ '^\d{1,3}\.\d{1,3}\.\d{1,3}$' then raise exception 'ใส่เลขรุ่นแบบ 0.99.52' using errcode = '22023'; end if;
  select message into m from public.client_errors where sig = p_sig order by at desc limit 1;
  if m is null and not exists (select 1 from private.bug_marks where sig = p_sig) then raise exception 'ไม่เจอบั๊กนี้แล้ว' using errcode = 'P0002'; end if;
  if p_state = 'open' then delete from private.bug_marks where sig = p_sig;
  else
    insert into private.bug_marks as b (sig, state, fixed_in, message, by_user) values (p_sig, p_state, case when p_state = 'fixed' then p_version end, m, me)
    on conflict (sig) do update set state = excluded.state, fixed_in = excluded.fixed_in, message = coalesce(excluded.message, b.message), by_user = excluded.by_user, at = now();
  end if;
  insert into private.hub_journal (by_user, action, kind, target, detail) values (me, 'bug_' || p_state, 'bug', p_sig, case when p_state = 'fixed' then p_version end);
end $$;

-- ================================================================ 5) รายงาน: ดู · ซ่อน · คืน · ปิดเรื่อง
-- null = แสดงอยู่ · admin = ผู้ดูแลซ่อน · auto = ซ่อนอยู่ (ระบบ/ในห้อง) · gone = เจ้าของลบหรือเลิกแชร์แล้ว
create or replace function private.hub_hidden(p_kind text, p_id text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare uid uuid; m public.room_messages; st text; held boolean := exists (select 1 from private.hub_holds where kind = p_kind and target_id = p_id);
begin
  begin uid := p_id::uuid; exception when others then return 'gone'; end;
  if p_kind = 'message' then
    select * into m from public.room_messages where id = uid;
    if m.id is null or (m.deleted_at is not null and m.body = '' and m.photo is null) then return 'gone'; end if;
    return case when held then 'admin' when m.deleted_at is not null then 'auto' end;
  elsif p_kind = 'card' then
    select state into st from public.room_cards where id = uid;
    return case when st is null then 'gone' when held then 'admin' when st = 'hidden' then 'auto' end;
  elsif p_kind = 'note' then
    return case when held then 'admin' when not exists (select 1 from public.shared_notes where id = uid) then 'gone' end;
  end if;
  return case when not exists (select 1 from public.profiles where id = uid) then 'gone' when held then 'admin' end;
end $$;

create or replace function public.hub_report_list()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.hub_need_admin();
  return jsonb_build_object('now', now(),
    'rows', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (select kind, target_id as id, count(distinct reporter) as people, jsonb_agg(distinct reason) as reasons, min(created_at) as first_at, max(created_at) as last_at,
       max(handled_at) as handled_at, case when bool_or(status = 'open') then 'open' when bool_or(status = 'actioned') then 'actioned' else 'dismissed' end as status, private.hub_hidden(kind, target_id) as hidden
       from public.content_reports group by kind, target_id order by bool_or(status = 'open') desc, max(created_at) desc limit 200) r),
    'log', (select coalesce(jsonb_agg(l), '[]'::jsonb) from (select h.at, h.action, h.kind, h.target, h.detail, coalesce(p.display_name, 'ผู้ดูแล') as who
       from private.hub_journal h left join public.profiles p on p.id = h.by_user where h.kind <> 'bug' order by h.id desc limit 40) l));
end $$;

-- เปิดดูเนื้อหาที่ถูกรายงาน 1 เรื่อง (ภาพตอนถูกรายงาน) · จดชื่อผู้เปิดทุกครั้ง · ไม่บอกว่าใครเป็นคนรายงาน
create or replace function public.hub_report(p_kind text, p_id text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); r public.content_reports;
begin
  select * into r from public.content_reports where kind = p_kind and target_id = p_id order by created_at desc limit 1;
  if r.id is null then raise exception 'ไม่เจอรายงานนี้แล้ว' using errcode = 'P0002'; end if;
  insert into private.hub_journal (by_user, action, kind, target) values (me, 'view', p_kind, p_id);
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'snapshot', r.snapshot, 'hidden', private.hub_hidden(p_kind, p_id),
    'owner', (select p.display_name from public.profiles p where p.id = r.target_user), 'room', (select x.name from public.rooms x where x.id = r.room_id),
    'reports', (select jsonb_agg(jsonb_build_object('reason', c.reason, 'details', c.details, 'at', c.created_at, 'status', c.status) order by c.created_at) from public.content_reports c where c.kind = p_kind and c.target_id = p_id),
    'others', (select count(distinct (c.kind, c.target_id)) from public.content_reports c where c.target_user = r.target_user and (c.kind, c.target_id) <> (p_kind, p_id)),
    'log', (select coalesce(jsonb_agg(l), '[]'::jsonb) from (select h.at, h.action, coalesce(p.display_name, 'ผู้ดูแล') as who from private.hub_journal h left join public.profiles p on p.id = h.by_user
            where h.kind = p_kind and h.target = p_id order by h.id desc limit 20) l));
end $$;

create or replace function public.hub_report_set(p_kind text, p_id text, p_action text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); uid uuid; now_hidden text; h private.hub_holds; own uuid; sv jsonb; live timestamptz;
begin
  if p_action is null or p_action not in ('hide', 'restore', 'close') then raise exception 'คำสั่งไม่ถูกต้อง' using errcode = '22023'; end if;
  if not exists (select 1 from public.content_reports where kind = p_kind and target_id = p_id) then raise exception 'ไม่เจอรายงานนี้แล้ว' using errcode = 'P0002'; end if;
  uid := p_id::uuid;
  perform pg_advisory_xact_lock(hashtext('hub_report_set:' || p_id));
  now_hidden := private.hub_hidden(p_kind, p_id);
  if p_action <> 'close' and now_hidden = 'gone' then raise exception 'เจ้าของลบไปแล้ว ซ่อนหรือคืนไม่ได้ กดปิดเรื่องได้เลย' using errcode = 'P0001'; end if;

  if p_action = 'hide' and now_hidden is distinct from 'admin' then
    if p_kind = 'message' then
      select user_id into own from public.room_messages where id = uid;
      insert into private.hub_holds (kind, target_id, owner, by_user) values (p_kind, p_id, own, me);
      update public.room_messages set deleted_at = now() where id = uid and deleted_at is null;
    elsif p_kind = 'card' then
      select created_by, jsonb_build_object('state', state) into own, sv from public.room_cards where id = uid;
      insert into private.hub_holds (kind, target_id, owner, saved, by_user) values (p_kind, p_id, own, sv, me);
      update public.room_cards set state = 'hidden' where id = uid and state <> 'hidden';
    elsif p_kind = 'note' then
      select s.owner, to_jsonb(s) || jsonb_build_object('savers', (select coalesce(jsonb_agg(jsonb_build_object('u', v.user_id, 'at', v.created_at)), '[]'::jsonb) from public.saved_notes v where v.note_id = s.id))
        into own, sv from public.shared_notes s where s.id = uid;
      delete from public.shared_notes where id = uid;
      insert into private.hub_holds (kind, target_id, owner, saved, by_user) values (p_kind, p_id, own, sv, me);
    else
      select jsonb_build_object('display_name', display_name, 'username', username, 'bio', bio, 'avatar_url', avatar_url) into sv from public.profiles where id = uid;
      insert into private.hub_holds (kind, target_id, owner, saved, by_user) values (p_kind, p_id, uid, sv, me);
      update public.profiles set display_name = null where id = uid; -- ทริกเกอร์ profiles_hold ล้างช่องที่เหลือ
    end if;
  elsif p_action = 'restore' and now_hidden is not null then
    delete from private.hub_holds where kind = p_kind and target_id = p_id returning * into h;
    if p_kind = 'message' then update public.room_messages set deleted_at = null where id = uid;
    elsif p_kind = 'card' then
      select live_at into live from public.room_cards where id = uid;
      update public.room_cards set state = case when h.saved->>'state' = 'pending' then 'pending' else 'live' end where id = uid;
      update public.room_cards set live_at = coalesce(live, created_at) where id = uid; -- ไม่ให้ทั้งห้องได้แจ้งเตือน "งานใหม่" ซ้ำ
    elsif p_kind = 'note' then
      if exists (select 1 from public.items where user_id = h.owner and kind = 'attachment' and id = h.saved->>'attachment_id' and deleted) then
        raise exception 'เจ้าของลบโน้ตนี้ไปแล้ว คืนไม่ได้ กดปิดเรื่องได้เลย' using errcode = 'P0001'; end if;
      insert into public.shared_notes (id, owner, attachment_id, kind, body, subject, title, created_at)
        select r.id, r.owner, r.attachment_id, r.kind, r.body, r.subject, r.title, r.created_at from jsonb_populate_record(null::public.shared_notes, h.saved - 'savers') r;
      insert into public.saved_notes (user_id, note_id, created_at)
        select x.u, uid, x.at from jsonb_to_recordset(h.saved->'savers') as x(u uuid, at timestamptz) where exists (select 1 from auth.users a where a.id = x.u) on conflict do nothing;
    else
      update public.profiles set display_name = h.saved->>'display_name', bio = h.saved->>'bio', avatar_url = h.saved->>'avatar_url',
        username = case when not exists (select 1 from public.profiles o where o.username = h.saved->>'username' and o.id <> uid) then h.saved->>'username' end where id = uid;
    end if;
  end if;

  now_hidden := private.hub_hidden(p_kind, p_id);
  update public.content_reports set status = case when now_hidden in ('admin', 'auto') then 'actioned' else 'dismissed' end, handled_at = now()
  where kind = p_kind and target_id = p_id and (status = 'open' or p_action <> 'close');
  insert into private.hub_journal (by_user, action, kind, target) values (me, p_action, p_kind, p_id);
  return now_hidden;
end $$;

-- ของที่ผู้ดูแลซ่อน: หัวห้องกดโชว์การ์ดกลับ · เจ้าของแชร์โน้ตซ้ำ · เจ้าของตั้งชื่อ/รูปใหม่ = ยังซ่อนอยู่จนกว่าผู้ดูแลจะคืน
create or replace function private.hold_card()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state <> 'hidden' and exists (select 1 from private.hub_holds where kind = 'card' and target_id = new.id::text) then new.state := 'hidden'; end if;
  return new;
end $$;
drop trigger if exists room_cards_hold on public.room_cards;
create trigger room_cards_hold before update of state on public.room_cards for each row execute function private.hold_card();
create or replace function private.hold_note()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.hub_holds where kind = 'note' and owner = new.owner and saved->>'attachment_id' = new.attachment_id) then
    raise exception 'โน้ตนี้ถูกผู้ดูแลซ่อนไว้ แชร์ไม่ได้' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists shared_notes_hold on public.shared_notes;
create trigger shared_notes_hold before insert on public.shared_notes for each row execute function private.hold_note();
create or replace function private.hold_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.hub_holds where kind = 'profile' and target_id = new.id::text) then
    new.display_name := null; new.username := null; new.bio := null; new.avatar_url := null; end if;
  return new;
end $$;
drop trigger if exists profiles_hold on public.profiles;
create trigger profiles_hold before update of display_name, username, bio, avatar_url on public.profiles for each row execute function private.hold_profile();

-- รูปที่ถูกรายงาน: ผู้ดูแลเปิดได้เฉพาะไฟล์ที่อยู่ในรายงานเท่านั้น
create or replace function private.hub_can_see(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() and exists (select 1 from public.content_reports c
    where (p_bucket = 'room-photos' and c.kind in ('message', 'card') and c.snapshot->>'photo' = p_name)
       or (p_bucket = 'attachments' and c.kind = 'note' and c.snapshot->>'kind' = 'image' and c.snapshot->>'file' = p_name));
$$;
drop policy if exists "hub: admin reads reported photos" on storage.objects;
create policy "hub: admin reads reported photos" on storage.objects for select to authenticated
  using (bucket_id in ('room-photos', 'attachments') and (select private.is_admin()) and private.hub_can_see(bucket_id, name));

revoke all on function private.hub_need_admin(), private.safe_ts(text), private.hub_bug_rows(), private.hub_versions(), private.hub_hidden(text, text),
  private.hold_card(), private.hold_note(), private.hold_profile() from public, anon, authenticated;
revoke all on function private.hub_can_see(text, text) from public, anon;
grant execute on function private.hub_can_see(text, text) to authenticated;
revoke all on function public.hub_today(), public.hub_bug_mark(text, text, text), public.hub_report_list(), public.hub_report(text, text), public.hub_report_set(text, text, text) from public, anon;
grant execute on function public.hub_today(), public.hub_bug_mark(text, text, text), public.hub_report_list(), public.hub_report(text, text), public.hub_report_set(text, text, text) to authenticated;
