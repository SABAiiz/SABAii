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
