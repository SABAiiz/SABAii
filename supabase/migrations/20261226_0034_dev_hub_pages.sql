-- SABAii 0.99.53: หลังบ้านของนักพัฒนา (/hub/) รอบสอง = หน้าผู้ใช้ · การใช้งาน · ระบบ
-- รันซ้ำได้ · ต้องรัน 0033 มาก่อน · แอปและหลังบ้านรอบแรกใช้ได้ตามเดิมทั้งก่อนและหลังรันไฟล์นี้
-- เพิ่มอย่างเดียว ไม่ลบไม่ทับของ hub เก่าที่ค้างบนฐานข้อมูลจริง (hub_users, hub_user_set ...)
--
-- สิทธิ์: ทุกฟังก์ชันเช็ก private.hub_need_admin() ก่อนทำอย่างอื่น · ตารางทั้งหมดอยู่ใน schema private
--   ค้นหาบัญชี · เปิดดูบัญชี · ดูอีเมลเต็ม = จดใน private.hub_journal ทุกครั้ง (kind = 'account')
--   อีเมลปิดบางส่วนเสมอ ยกเว้น hub_person_email · ไม่มีฟังก์ชันไหนคืนชื่องาน แชท โน้ต หรือรูป คืนแต่จำนวน
-- เก็บเพิ่ม (ไม่มีชื่อคน): ผลการส่งแจ้งเตือนต่อวัน · ขนาดฐานข้อมูล/รูปต่อวัน

-- ================================================================ 1) ที่เก็บ
create table if not exists private.push_days (
  day    date    primary key,
  rounds integer not null default 0, -- รอบที่ตัวส่งตอบกลับปกติ
  bad    integer not null default 0, -- รอบที่ตัวส่งไม่ตอบ/ตอบผิดพลาด
  sent   integer not null default 0,
  gone   integer not null default 0, -- เครื่องที่เลิกรับแล้ว (ไม่ใช่ปัญหา)
  failed integer not null default 0
);
create table if not exists private.push_fails (day date not null, why text not null, n integer not null, primary key (day, why));
create table if not exists private.size_days (
  day     date    primary key,
  db      bigint,
  files   bigint,
  mau     integer,
  devices integer
);
create table if not exists private.hub_clock (name text primary key, at timestamptz not null);
alter table private.push_days enable row level security;
alter table private.push_fails enable row level security;
alter table private.size_days enable row level security;
alter table private.hub_clock enable row level security;
revoke all on private.push_days, private.push_fails, private.size_days, private.hub_clock from public, anon, authenticated;

-- ================================================================ 2) เก็บสถิติทุกชั่วโมง
--   ตัวส่งแจ้งเตือน (Edge Function) ตอบ {"checked":..,"sent":..,"gone":..,"errors":[..]} ทุกรอบ แต่ pg_net เก็บคำตอบไว้แค่ 6 ชั่วโมง → บวกเข้ายอดรายวันไว้
create or replace function private.push_why(p text)
returns text language sql immutable set search_path = '' as $$
  select case when p ~ 'fcm-not-configured' then 'fcm-key'
    when p ~* 'timeout|timed out|abort' then 'timeout'
    when p ~ '^compose ' then 'compose'
    when p ~ '^error fcm [0-9]{3}' then 'fcm ' || substring(p from '^error fcm ([0-9]{3})')
    when p ~ '^error [0-9]{3}' then 'web ' || substring(p from '^error ([0-9]{3})')
    else 'other' end;
$$;
create or replace function private.push_answer(p text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare j jsonb;
begin
  j := p::jsonb;
  if jsonb_typeof(j->'checked') = 'number' and jsonb_typeof(j->'sent') = 'number' then return j; end if;
  return null;
exception when others then return null; end $$;

create or replace function private.push_collect()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t0 timestamptz; t1 timestamptz := now() - interval '1 minute';
begin
  insert into private.hub_clock (name, at) values ('push', now() - interval '6 hours') on conflict do nothing;
  select at into t0 from private.hub_clock where name = 'push' for update; -- สองคนเปิดพร้อมกัน = ไม่นับซ้ำ
  if t1 <= t0 then return; end if;
  with r as materialized (
    select (created at time zone 'Asia/Bangkok')::date as day, coalesce(timed_out, false) or error_msg is not null or status_code is null or status_code >= 300 as bad, private.push_answer(content) as j
    from net._http_response where created > t0 and created <= t1
  ), f as (
    insert into private.push_fails as x (day, why, n)
    select r.day, private.push_why(e), count(*) from r cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.j->'errors') = 'array' then r.j->'errors' else '[]'::jsonb end) e
    where not r.bad group by 1, 2
    on conflict (day, why) do update set n = x.n + excluded.n
  )
  insert into private.push_days as d (day, rounds, bad, sent, gone, failed)
  select day, count(*) filter (where not bad), count(*) filter (where bad), coalesce(sum((j->>'sent')::int) filter (where not bad), 0), coalesce(sum((j->>'gone')::int) filter (where not bad), 0),
         coalesce(sum(case when jsonb_typeof(j->'errors') = 'array' then jsonb_array_length(j->'errors') else 0 end) filter (where not bad), 0)
  from r where bad or j is not null group by day
  on conflict (day) do update set rounds = d.rounds + excluded.rounds, bad = d.bad + excluded.bad, sent = d.sent + excluded.sent, gone = d.gone + excluded.gone, failed = d.failed + excluded.failed;
  update private.hub_clock set at = t1 where name = 'push';
end $$;

create or replace function private.size_collect()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; b_db bigint; b_files bigint;
begin
  begin select sum(pg_database_size(oid)) into b_db from pg_catalog.pg_database; -- วิธีเดียวกับหน้า Usage ของ Supabase
  exception when others then b_db := pg_database_size(current_database()); end;
  select coalesce(sum((metadata->>'size')::bigint), 0) into b_files from storage.objects;
  insert into private.size_days (day, db, files, mau, devices)
  values (today, b_db, b_files, (select count(*) from public.profiles where greatest(last_seen_at, last_sign_in_at) > now() - interval '30 days'), (select count(*) from public.push_subs))
  on conflict (day) do update set db = excluded.db, files = excluded.files, mau = excluded.mau, devices = excluded.devices;
end $$;

create or replace function private.hub_collect()
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.push_collect();
  perform private.size_collect();
  delete from private.push_days where day < current_date - 365;
  delete from private.push_fails where day < current_date - 90;
  delete from private.size_days where day < current_date - 365;
end $$;
select cron.schedule('sabaii-hub-collect', '23 * * * *', $$select private.hub_collect()$$);

-- ================================================================ 3) ตัวช่วย
create or replace function private.day0(p date)
returns timestamptz language sql immutable set search_path = '' as $$ select p::timestamp at time zone 'Asia/Bangkok'; $$;
-- pondxxxx@gmail.com → po•••@gmail.com
create or replace function private.mask_email(p text)
returns text language sql immutable set search_path = '' as $$
  select case when p is null or position('@' in p) = 0 then null
    else left(p, case when position('@' in p) > 4 then 2 else 1 end) || '•••' || substring(p from position('@' in p)) end;
$$;
-- ข้อความที่คนอื่นพิมพ์/ข้อความ error → ตัดอีเมลกับเลขยาวออก
create or replace function private.scrub(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(p, '[^\s()=,]+@[^\s()=,]+', '[อีเมล]', 'g'), '\d{7,}', '[เลข]', 'g');
$$;
create or replace function private.push_kind(p text)
returns text language sql immutable set search_path = '' as $$
  select case when p like 'fcm:%' then 'app' when p ~ '^https://([a-z0-9-]+\.)*push\.apple\.com/' then 'apple' when p ~ '^https://(fcm|android)\.googleapis\.com/' then 'chrome'
    when p ~ '^https://updates\.push\.services\.mozilla\.com/' then 'firefox' when p ~ '^https://([a-z0-9-]+\.)*notify\.windows\.com/' then 'windows' else 'other' end;
$$;

-- ================================================================ 4) หน้าผู้ใช้
create or replace function public.hub_people()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; started date := (select min(day) from private.daily_activity); mon date; wins jsonb; weeks jsonb; ways jsonb;
begin
  perform private.hub_need_admin();
  mon := today - (extract(isodow from today)::int - 1);
  -- ช่วงก่อนหน้าตัดที่เวลาเดียวกัน (วันนี้ยังไม่จบ) · คนใช้ของช่วงก่อนหน้ารู้ได้เมื่อเก็บครบช่วงนั้นแล้วเท่านั้น
  select jsonb_agg(jsonb_build_object('n', w.n,
      'new', (select count(*) from public.profiles where created_at >= private.day0(today - w.n + 1)),
      'new_prev', (select count(*) from public.profiles where created_at >= private.day0(today - 2 * w.n + 1) and created_at < now() - make_interval(days => w.n)),
      'active', (select count(*) from public.profiles where last_seen_at >= private.day0(today - w.n + 1)),
      'back', (select count(*) from public.profiles where last_seen_at >= private.day0(today - w.n + 1) and created_at < private.day0(today - w.n + 1)),
      'active_prev', case when started < today - 2 * w.n + 1 then
         (select count(distinct user_id) from private.daily_activity where day >= today - 2 * w.n + 1 and first_at < now() - make_interval(days => w.n)) end,
      'prev_from', case when started is not null then started + 2 * w.n end) order by w.n)
    into wins from (values (1), (7), (30)) w(n);
  -- รุ่นสมัครรายสัปดาห์ (จันทร์–อาทิตย์) · first = จดงานจริงภายใน 7 วันแรก (ไม่นับงานตัวอย่าง) · back = เปิดแอปในวันที่ 7–13 หลังสมัคร
  with p as (select id, created_at, (created_at at time zone 'Asia/Bangkok')::date as d from public.profiles where created_at >= private.day0(mon - 63)),
  x as (select mon - 7 * ((mon - p.d + 6) / 7) as wk, p.id,
      exists (select 1 from public.items i where i.user_id = p.id and i.kind = 'task' and not i.deleted and i.data->>'source' is distinct from 'sample'
              and coalesce(private.safe_ts(i.data->>'created_at'), i.updated_at) < p.created_at + interval '7 days') as first,
      exists (select 1 from private.daily_activity a where a.user_id = p.id and a.day between p.d + 7 and p.d + 13) as back
    from p)
  select jsonb_agg(jsonb_build_object('from', g::date, 'n', coalesce(c.n, 0), 'first', coalesce(c.f, 0), 'first_done', g::date + 13 < today,
      'back', coalesce(c.b, 0), 'back_done', g::date + 19 < today, 'back_kept', coalesce(started < g::date + 7, false)) order by g desc)
    into weeks from generate_series((mon - 63)::timestamp, mon::timestamp, interval '7 days') g
    left join (select wk, count(*) as n, count(*) filter (where first) as f, count(*) filter (where back) as b from x group by wk) c on c.wk = g::date;
  select coalesce(jsonb_agg(jsonb_build_object('p', y.p, 'n', y.n, 'new', y.a, 'prev', y.b) order by y.n desc), '[]'::jsonb) into ways from (
    select u.p, count(*) as n, count(*) filter (where q.created_at >= private.day0(today - 29)) as a,
           count(*) filter (where q.created_at >= private.day0(today - 59) and q.created_at < now() - interval '30 days') as b
    from public.profiles q cross join lateral unnest(case when cardinality(q.providers) > 0 then q.providers else array['?'] end) u(p) group by u.p) y;
  return jsonb_build_object('now', now(), 'started', started, 'total', (select count(*) from public.profiles),
    'quiet', (select count(*) from public.profiles where coalesce(last_seen_at, last_sign_in_at, created_at) < private.day0(today - 29)),
    'windows', wins, 'weeks', weeks, 'ways', ways,
    'gone', jsonb_build_object('n', (select count(*) from private.deleted_accounts where deleted_at >= private.day0(today - 29)),
      'prev', (select count(*) from private.deleted_accounts where deleted_at >= private.day0(today - 59) and deleted_at < now() - interval '30 days'),
      'fresh', (select count(*) from private.deleted_accounts where deleted_at >= private.day0(today - 29) and account_age_days <= 1),
      'rows', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (select deleted_at as at, account_age_days as age, items_count as items, providers, left(private.scrub(reason), 200) as reason
        from private.deleted_accounts where deleted_at >= private.day0(today - 59) order by deleted_at desc limit 12) r)),
    'log', (select coalesce(jsonb_agg(l), '[]'::jsonb) from (select h.at, h.action, coalesce(h.detail, t.display_name, private.mask_email(t.email)) as detail, coalesce(p.display_name, 'ผู้ดูแล') as who
       from private.hub_journal h left join public.profiles p on p.id = h.by_user left join public.profiles t on t.id::text = h.target where h.kind = 'account' order by h.id desc limit 12) l));
end $$;

-- ค้นด้วยต้นอีเมล · @ชื่อผู้ใช้ · ส่วนของชื่อ · คืนไม่เกิน 10 บัญชี
create or replace function public.hub_person_find(p_q text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); q text := lower(btrim(coalesce(p_q, ''))); u text; rows jsonb;
begin
  if char_length(q) < 2 then raise exception 'พิมพ์อย่างน้อย 2 ตัวอักษร' using errcode = '22023'; end if;
  q := left(q, 100); u := ltrim(q, '@');
  select coalesce(jsonb_agg(r), '[]'::jsonb) into rows from (
    select p.id, p.display_name as name, p.username, private.mask_email(p.email) as email, p.providers, p.created_at as created, p.last_seen_at as seen, p.role
    from public.profiles p where starts_with(lower(p.email), q) or (u <> '' and starts_with(p.username, u)) or position(q in lower(p.display_name)) > 0
    order by lower(p.email) = q or p.username = u desc, p.last_seen_at desc nulls last limit 11) r;
  insert into private.hub_journal (by_user, action, kind, detail) values (me, 'find', 'account', case when position('@' in q) > 1 then private.mask_email(q) else left(q, 40) end);
  return jsonb_build_object('rows', (select coalesce(jsonb_agg(e), '[]'::jsonb) from (select e from jsonb_array_elements(rows) with ordinality t(e, i) where i <= 10 order by i) z), 'more', jsonb_array_length(rows) > 10);
end $$;

-- ข้อมูลเท่าที่ใช้หาสาเหตุ: จำนวนและเวลา ไม่มีเนื้อหา
create or replace function public.hub_person(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); p public.profiles; today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  select * into p from public.profiles where id = p_id;
  if p.id is null then raise exception 'ไม่เจอบัญชีนี้ อาจถูกลบไปแล้ว' using errcode = 'P0002'; end if;
  insert into private.hub_journal (by_user, action, kind, target) values (me, 'open', 'account', p_id::text); -- ไม่เก็บชื่อ: ลบบัญชีแล้วต้องไม่เหลือชื่อค้าง
  return jsonb_build_object('now', now(), 'id', p.id, 'name', p.display_name, 'username', p.username, 'email', private.mask_email(p.email), 'role', p.role, 'providers', p.providers,
    'created', p.created_at, 'seen', p.last_seen_at, 'signed', p.last_sign_in_at, 'sign_ins', p.sign_in_count, 'tz', p.timezone,
    'version', (select jsonb_build_object('v', version, 'day', day) from private.daily_activity where user_id = p_id and version is not null order by day desc limit 1),
    'items', (select jsonb_build_object('tasks', count(*) filter (where kind = 'task'), 'done', count(*) filter (where kind = 'task' and data->>'status' = 'done'),
        'remind', count(*) filter (where kind = 'task' and private.safe_ts(data->>'remind_at') > now()), 'subjects', count(*) filter (where kind = 'subject'),
        'synced', max(updated_at)) from public.items where user_id = p_id and not deleted),
    'files', (select jsonb_build_object('n', count(*), 'bytes', coalesce(sum((metadata->>'size')::bigint), 0)) from storage.objects where bucket_id = 'attachments' and owner_id = p_id::text),
    'rooms', (select count(*) from public.room_members where user_id = p_id),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('kind', private.push_kind(endpoint), 'at', created_at) order by created_at desc), '[]'::jsonb) from public.push_subs where user_id = p_id),
    'pushed', (select max(sent_at) from public.push_sent where user_id = p_id),
    'ai', (select coalesce(max(n), 0) from private.ai_usage where user_id = p_id and day = today),
    'events', (select coalesce(jsonb_agg(e), '[]'::jsonb) from (select type, provider, created_at as at from public.account_events where user_id = p_id order by created_at desc limit 6) e),
    'bugs', (select coalesce(jsonb_agg(b), '[]'::jsonb) from (select sig, count(*) as n, max(at) as at, max(left(message, 120)) as msg from public.client_errors where user_id = p_id and sig is not null group by sig order by max(at) desc limit 5) b),
    'log', (select coalesce(jsonb_agg(l), '[]'::jsonb) from (select h.at, h.action, coalesce(w.display_name, 'ผู้ดูแล') as who from private.hub_journal h left join public.profiles w on w.id = h.by_user
       where h.kind = 'account' and h.target = p_id::text order by h.id desc limit 8) l));
end $$;

create or replace function public.hub_person_email(p_id uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); p public.profiles;
begin
  select * into p from public.profiles where id = p_id;
  if p.id is null then raise exception 'ไม่เจอบัญชีนี้ อาจถูกลบไปแล้ว' using errcode = 'P0002'; end if;
  insert into private.hub_journal (by_user, action, kind, target) values (me, 'email', 'account', p_id::text);
  return p.email;
end $$;

-- ================================================================ 5) หน้าการใช้งาน
create or replace function public.hub_usage()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; a0 timestamptz; b0 timestamptz; b1 timestamptz := now() - interval '7 days'; tasks jsonb; rooms jsonb;
begin
  perform private.hub_need_admin();
  a0 := private.day0(today - 6); b0 := private.day0(today - 13); -- 7 วันนี้ เทียบ 7 วันก่อนหน้าที่ตัดเวลาเดียวกัน
  with t as materialized (select user_id, c, (c at time zone 'Asia/Bangkok')::date as d from
      (select user_id, private.safe_ts(data->>'created_at') as c from public.items where kind = 'task' and updated_at >= private.day0(today - 29) and not deleted and data->>'source' is distinct from 'sample') z
      where c >= private.day0(today - 29) and c <= now())
  select jsonb_build_object('days', (select jsonb_agg(jsonb_build_object('d', g::date, 'n', coalesce(k.n, 0), 'people', coalesce(k.u, 0)) order by g) from generate_series((today - 29)::timestamp, today::timestamp, interval '1 day') g
        left join (select d, count(*) as n, count(distinct user_id) as u from t group by d) k on k.d = g::date),
      'n', count(*) filter (where c >= a0), 'prev', count(*) filter (where c >= b0 and c < b1),
      'people', count(distinct user_id) filter (where c >= a0), 'people_prev', count(distinct user_id) filter (where c >= b0 and c < b1)) into tasks from t;
  with x as materialized (select room_id, user_id, created_at as c, true as msg from public.room_messages where created_at >= private.day0(today - 29) and user_id is not null
      union all select room_id, created_by, created_at, false from public.room_cards where created_at >= private.day0(today - 29) and created_by is not null)
  select jsonb_build_object('total', (select count(*) from public.rooms), 'new', (select count(*) from public.rooms where created_at >= a0), 'new_prev', (select count(*) from public.rooms where created_at >= b0 and created_at < b1),
      'quiet', (select count(*) from public.rooms r where r.created_at < private.day0(today - 29) and not exists (select 1 from x where x.room_id = r.id)),
      'n', count(distinct room_id) filter (where c >= a0), 'prev', count(distinct room_id) filter (where c >= b0 and c < b1),
      'people', count(distinct user_id) filter (where c >= a0), 'people_prev', count(distinct user_id) filter (where c >= b0 and c < b1),
      'msgs', count(*) filter (where msg and c >= a0), 'msgs_prev', count(*) filter (where msg and c >= b0 and c < b1),
      'cards', count(*) filter (where not msg and c >= a0), 'cards_prev', count(*) filter (where not msg and c >= b0 and c < b1)) into rooms from x;
  return jsonb_build_object('now', now(), 'tasks', tasks, 'rooms', rooms,
    'ai', (select jsonb_build_object('limit', 40, 'n', coalesce(sum(least(n, 40)) filter (where day > today - 7), 0), 'prev', coalesce(sum(least(n, 40)) filter (where day <= today - 7), 0),
        'people', count(distinct user_id) filter (where day > today - 7), 'people_prev', count(distinct user_id) filter (where day <= today - 7),
        'hit', count(distinct user_id) filter (where day > today - 7 and n > 40), 'hit_prev', count(distinct user_id) filter (where day <= today - 7 and n > 40),
        'hit_today', count(*) filter (where day = today and n > 40),
        'days', (select jsonb_agg(jsonb_build_object('d', g::date, 'n', coalesce(k.n, 0), 'hit', coalesce(k.hit, 0)) order by g) from generate_series((today - 13)::timestamp, today::timestamp, interval '1 day') g
          left join (select day, sum(least(n, 40)) as n, count(*) filter (where n > 40) as hit from private.ai_usage where day > today - 14 group by day) k on k.day = g::date))
      from private.ai_usage where day > today - 14),
    'push', jsonb_build_object('n', (select count(*) from public.push_subs), 'people', (select count(distinct user_id) from public.push_subs),
      'prev', (select devices from private.size_days where day = today - 7), 'new', (select count(*) from public.push_subs where created_at >= a0),
      'active', (select count(*) from public.profiles where last_seen_at >= private.day0(today - 29)),
      'active_on', (select count(*) from public.profiles p where last_seen_at >= private.day0(today - 29) and exists (select 1 from public.push_subs s where s.user_id = p.id)),
      'kinds', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]'::jsonb) from (select private.push_kind(endpoint) as k, count(*) as n from public.push_subs group by 1) z)));
end $$;

-- ================================================================ 6) หน้าระบบ
create or replace function public.hub_system()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; jobs jsonb; push_ok boolean := true;
begin
  perform private.hub_need_admin();
  perform private.size_collect();
  begin perform private.push_collect(); exception when others then push_ok := false; end;
  begin
    select jsonb_agg(jsonb_build_object('name', j.jobname, 'every', j.schedule, 'on', j.active, 'last_at', l.start_time, 'status', l.status, 'ok7', s.ok, 'bad7', s.bad,
        'err', (select left(private.scrub(c.return_message), 200) from cron.job_run_details c where c.jobid = j.jobid and c.status = 'failed' and c.runid > m.x and c.start_time > now() - interval '7 days' order by c.runid desc limit 1)) order by j.jobname)
      into jobs from (select max(runid) - 20000 as x from cron.job_run_details) m cross join cron.job j
      left join lateral (select c.start_time, c.status from cron.job_run_details c where c.jobid = j.jobid and c.runid > m.x order by c.runid desc limit 1) l on true
      left join lateral (select count(*) filter (where c.status = 'succeeded') as ok, count(*) filter (where c.status = 'failed') as bad from cron.job_run_details c
        where c.jobid = j.jobid and c.runid > m.x and c.start_time > now() - interval '7 days') s on true
      where j.jobname like 'sabaii-%';
  exception when others then jobs := null; end;
  return jsonb_build_object('now', now(), 'jobs', jobs,
    'sizes', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'db', db, 'files', files, 'mau', mau) order by day), '[]'::jsonb) from private.size_days where day >= today - 30),
    'tables', (select coalesce(jsonb_agg(big), '[]'::jsonb) from (select n.nspname as s, c.relname as t, pg_total_relation_size(c.oid) as bytes from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'm') and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') order by 3 desc limit 6) big),
    'buckets', (select coalesce(jsonb_agg(b), '[]'::jsonb) from (select bucket_id as id, count(*) as n, coalesce(sum((metadata->>'size')::bigint), 0) as bytes from storage.objects group by 1 order by 3 desc) b),
    'push', case when push_ok then (select jsonb_agg(jsonb_build_object('d', g::date, 'rounds', p.rounds, 'bad', p.bad, 'sent', p.sent, 'gone', p.gone, 'failed', p.failed) order by g)
        from generate_series((today - 13)::timestamp, today::timestamp, interval '1 day') g left join private.push_days p on p.day = g::date) end,
    'fails', (select coalesce(jsonb_agg(f), '[]'::jsonb) from (select why, sum(n)::int as n from private.push_fails where day > today - 7 group by why order by 2 desc limit 5) f),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('v', v, 'n', n) order by string_to_array(v, '.')::int[] desc), '[]'::jsonb) from (select v, count(*) as n from
        (select distinct on (user_id) user_id, version as v from private.daily_activity where day > today - 7 and version is not null order by user_id, day desc) l group by v) z));
end $$;

-- ================================================================ 7) แก้ของรอบแรกเฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด)
do $mig$
declare
  -- งานที่จดวันนี้: ไม่นับงานตัวอย่าง ให้ตรงกับหน้าการใช้งาน
  o text := $o$from public.items where kind = 'task' and updated_at >= t0 and not deleted) z$o$;
  n text := $n$from public.items where kind = 'task' and updated_at >= t0 and not deleted and data->>'source' is distinct from 'sample') z$n$;
  -- ประวัติในหน้ารายงาน: เฉพาะเรื่องรายงาน ไม่ปนการเปิดดูบัญชี
  o2 text := $o$where h.kind <> 'bug' order by$o$;
  n2 text := $n$where h.kind not in ('bug', 'account') order by$n$;
  def text;
begin
  def := pg_get_functiondef('public.hub_today()'::regprocedure);
  if position(n in def) = 0 then
    if position(o in def) = 0 then raise exception 'migration 0034: ไม่เจอข้อความเดิมใน hub_today (รัน 0033 ก่อน)'; end if;
    execute replace(def, o, n);
  end if;
  def := pg_get_functiondef('public.hub_report_list()'::regprocedure);
  if position(n2 in def) = 0 then
    if position(o2 in def) = 0 then raise exception 'migration 0034: ไม่เจอข้อความเดิมใน hub_report_list (รัน 0033 ก่อน)'; end if;
    execute replace(def, o2, n2);
  end if;
end $mig$;

revoke all on function private.push_why(text), private.push_answer(text), private.push_collect(), private.size_collect(), private.hub_collect(), private.day0(date), private.mask_email(text), private.scrub(text), private.push_kind(text)
  from public, anon, authenticated;
revoke all on function public.hub_people(), public.hub_person_find(text), public.hub_person(uuid), public.hub_person_email(uuid), public.hub_usage(), public.hub_system() from public, anon;
grant execute on function public.hub_people(), public.hub_person_find(text), public.hub_person(uuid), public.hub_person_email(uuid), public.hub_usage(), public.hub_system() to authenticated;

-- เริ่มเก็บทันที (วันแรกมีค่าไว้เทียบ) · เก็บไม่ได้ = ไม่ทำให้ไฟล์นี้ล้ม
do $$ begin perform private.hub_collect(); exception when others then raise notice 'ยังเก็บสถิติรอบแรกไม่ได้: %', sqlerrm; end $$;
