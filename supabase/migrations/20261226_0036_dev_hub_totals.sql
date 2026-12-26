-- SABAii 0.99.54: หลังบ้าน (/hub/) ภาพรวมในหน้าวันนี้ = วันนี้ · 7 วัน · 30 วัน · ทั้งหมด
--   อ่านอย่างเดียว ไม่สร้างตาราง ไม่แก้ข้อมูล · รันซ้ำได้ · ต้องรัน 0034 มาก่อน · เช็กแอดมินก่อนทำอย่างอื่น · คืนแต่ยอดรวม ไม่มีชื่อคน
--   ช่วงก่อนหน้าตัดที่เวลาเดียวกัน (วันนี้ยังไม่จบ) · ค่าที่ยังรู้ไม่ได้ = null ไม่ใช่ 0
do $$ begin
  if to_regprocedure('private.day0(date)') is null then raise exception 'ต้องรันไฟล์ 20261226_0034_dev_hub_pages.sql ก่อน'; end if;
end $$;

create or replace function public.hub_totals()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; started date := (select min(day) from private.daily_activity); rows jsonb; act jsonb; ai jsonb; safe jsonb;
begin
  perform private.hub_need_admin();
  -- 1) เรื่องที่มีเวลาเกิดชัด: นับเป็นครั้ง และนับแบบไม่ซ้ำ (คน / ห้อง)
  with ev as materialized (
    select 'signups' as k, id::text as who, created_at as c from public.profiles
    union all select 'tasks', user_id::text, private.safe_ts(data->>'created_at') from public.items where kind = 'task' and not deleted and data->>'source' is distinct from 'sample'
    union all select 'msgs', room_id::text, created_at from public.room_messages where user_id is not null
    union all select 'cards', room_id::text, created_at from public.room_cards where created_by is not null
    union all select 'gone', id::text, deleted_at from private.deleted_accounts),
  m as materialized (
    select k, who, c, false as uniq from ev where k <> 'cards' and c <= now()
    union all select 'writers', who, c, true from ev where k = 'tasks' and c <= now()
    union all select 'rooms', who, c, true from ev where k in ('msgs', 'cards') and c <= now()),
  w as (select n, private.day0(today - n + 1) as a, private.day0(today - 2 * n + 1) as b, now() - make_interval(days => n) as e from (values (1), (7), (30)) v(n)),
  names as (select unnest(array['signups', 'tasks', 'writers', 'rooms', 'msgs', 'gone']) as k),
  x as (select names.k, w.n,
      (select case when bool_or(m.uniq) then count(distinct m.who) else count(*) end from m where m.k = names.k and m.c >= w.a) as now_n,
      (select case when bool_or(m.uniq) then count(distinct m.who) else count(*) end from m where m.k = names.k and m.c >= w.b and m.c < w.e) as prev_n from names cross join w),
  dd as (select k, (c at time zone 'Asia/Bangkok')::date as d, case when bool_or(uniq) then count(distinct who) else count(*) end as n from m where c >= private.day0(today - 29) group by 1, 2)
  select jsonb_object_agg(names.k, jsonb_build_object(
      'now', (select jsonb_agg(x.now_n order by x.n) from x where x.k = names.k), 'prev', (select jsonb_agg(x.prev_n order by x.n) from x where x.k = names.k),
      'all', case names.k when 'rooms' then (select count(*) from public.rooms) when 'writers' then (select count(distinct who) from m where m.k = 'writers') else (select count(*) from m where m.k = names.k) end,
      'days', (select jsonb_agg(coalesce(dd.n, 0) order by g) from generate_series(0, 29) g left join dd on dd.k = names.k and dd.d = today - 29 + g))) into rows from names;
  -- 2) คนใช้: ช่วงนี้รู้จาก last_seen_at (มีมาตั้งแต่ต้น) · ช่วงก่อนหน้าและรายวันรู้ได้ตั้งแต่เริ่มเก็บรายวันเท่านั้น
  select jsonb_build_object(
      'now', (select jsonb_agg((select count(*) from public.profiles where last_seen_at >= private.day0(today - n + 1)) order by n) from (values (1), (7), (30)) v(n)),
      'prev', (select jsonb_agg(case when started < today - 2 * n + 1 then (select count(distinct user_id) from private.daily_activity where day >= today - 2 * n + 1 and first_at < now() - make_interval(days => n)) end order by n) from (values (1), (7), (30)) v(n)),
      'all', (select count(*) from public.profiles where last_seen_at is not null),
      'days', (select jsonb_agg(case when g = 29 then (select count(*) from public.profiles where last_seen_at >= private.day0(today))
          when today - 29 + g > started then (select count(*) from private.daily_activity where day = today - 29 + g) end order by g) from generate_series(0, 29) g)) into act;
  -- 3) AI: เก็บเป็นยอดต่อวัน ไม่มีเวลา และเก็บราว 30 วัน → วันนี้ (ยังไม่จบ) กับ 30 วันก่อนหน้าเทียบไม่ได้ ไม่มียอดทั้งหมด
  select jsonb_build_object(
      'now', (select jsonb_agg((select coalesce(sum(least(u.n, 40)), 0) from private.ai_usage u where u.day > today - v.n) order by v.n) from (values (1), (7), (30)) v(n)),
      'prev', jsonb_build_array(null, (select coalesce(sum(least(n, 40)), 0) from private.ai_usage where day <= today - 7 and day > today - 14), null), 'all', null,
      'days', (select jsonb_agg((select coalesce(sum(least(n, 40)), 0) from private.ai_usage where day = today - 29 + g) order by g) from generate_series(0, 29) g)) into ai;
  -- 4) ใช้ได้โดยไม่เจอบั๊ก (%): คน-วันที่ไม่เจอ ÷ คน-วันที่ใช้รุ่นที่ส่งบั๊กได้ (0.99.52 ขึ้นไป)
  with d as (select a.day, count(*)::int as rep from private.daily_activity a where a.version is not null and a.day > today - 60 group by a.day),
  hit as (select h.day, h.hit from private.hit_days h where h.day > today - 60 and h.day < today - 5
      union all select (at at time zone 'Asia/Bangkok')::date, count(distinct user_id) from public.client_errors where at >= private.day0(today - 5) group by 1),
  r as (select d.day, d.rep, least(coalesce(hit.hit, 0), d.rep) as hit from d left join hit using (day))
  select jsonb_build_object(
      'now', (select jsonb_agg((select round(100 - 100.0 * sum(r.hit) / nullif(sum(r.rep), 0), 1) from r where r.day > today - n) order by n) from (values (1), (7), (30)) v(n)),
      'prev', (select jsonb_agg(case when started < today - 2 * n + 1 then (select round(100 - 100.0 * sum(r.hit) / nullif(sum(r.rep), 0), 1) from r where r.day > today - 2 * n and r.day <= today - n) end order by n) from (values (1), (7), (30)) v(n)),
      'all', null,
      'days', (select jsonb_agg((select round(100 - 100.0 * r.hit / r.rep, 1) from r where r.day = today - 29 + g) order by g) from generate_series(0, 29) g)) into safe;
  return jsonb_build_object('now', now(), 'started', started, 'rows', rows || jsonb_build_object('active', act, 'ai', ai, 'safe', safe));
end $$;
revoke all on function public.hub_totals() from public, anon;
grant execute on function public.hub_totals() to authenticated;
