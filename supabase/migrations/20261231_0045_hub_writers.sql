-- SABAii 0.99.107: หลังบ้าน (/hub/) รู้ว่าใครจดงานบ้าง · จดบ่อยแค่ไหน · จดด้วยอะไร · ใครเปิดแอปแต่ไม่จด · ใครเคยจดแล้วหยุด
-- รันซ้ำได้ · อ่านอย่างเดียว ไม่สร้างตาราง ไม่แก้ฟังก์ชันเดิม · ต้องรัน 0034 มาก่อน (ยังไม่รัน 0039 ก็ใช้ได้)
-- เฉพาะผู้ดูแลระบบ · คืนแต่จำนวน เวลา และวิธีจด ไม่คืนชื่องาน ชื่อวิชา โน้ต รูป หรืออีเมล
--
-- "จดเอง" = งานที่คนนั้นลงมือจด: พิมพ์ พูด ฟังครู รูป เขียนโน้ต และงานที่จดลงห้องโดยไม่เก็บสำเนาไว้เอง
--   ไม่นับ: งานตัวอย่าง · งานที่ Classroom ส่งเข้ามาเอง (gc) · งานที่กดรับมาจากห้อง (took)
--   แถว "คนที่จดงาน" ในหน้าการใช้งาน/ภาพรวมนับ gc กับ took ด้วย ตัวเลขจึงไม่จำเป็นต้องเท่ากัน
do $$ begin
  if to_regprocedure('private.day0(date)') is null then raise exception 'ต้องรันไฟล์ 20261226_0034_dev_hub_pages.sql ก่อน'; end if;
end $$;

-- ================================================================ 1) งานทุกชิ้นพร้อมวิธีจด (ของคนเดียว หรือทุกคนถ้าไม่ใส่)
create or replace function private.hub_work(p_user uuid default null)
returns table (user_id uuid, id text, c timestamptz, way text) language plpgsql stable security definer set search_path = '' as $$
declare v_auto uuid[] := '{}';
begin
  -- การ์ดที่ระบบเอาขึ้นห้องจาก Classroom เอง ไม่ใช่คนจด
  if to_regclass('private.room_classroom_cards') is not null then
    select coalesce(array_agg(x.card_id) filter (where x.card_id is not null), '{}') into v_auto from private.room_classroom_cards x where x.auto;
  end if;
  return query
  with t as materialized (
    select i.user_id as u, i.id as i, private.safe_ts(i.data->>'created_at') as at, coalesce(i.data->>'source', 'manual') as s, coalesce(i.data->>'draft_key', '') as k
    from public.items i where i.kind = 'task' and not i.deleted and i.data->>'source' is distinct from 'sample' and (p_user is null or i.user_id = p_user))
  select t.u, t.i, t.at, case when t.s = 'classroom' or t.i like 't\_gc%' then 'gc'
      when t.s = 'manual' and t.k like 'room:%' then 'took' -- งานที่จดเองแล้วส่งเข้าห้องก็ได้คีย์ room: แต่ source เป็นวิธีจดจริง
      when t.s = 'text' and t.k like 'note-%' then 'note'
      when t.s in ('text', 'photo', 'voice', 'teacher') then t.s else 'other' end
  from t where t.at <= now()
  union all
  select r.created_by, null::text, r.created_at, 'room' from public.room_cards r
  where r.created_by is not null and (p_user is null or r.created_by = p_user) and r.created_at <= now() and not (r.id = any (v_auto))
    and not exists (select 1 from public.items i where i.user_id = r.created_by and i.kind = 'task' and i.data->>'draft_key' = 'room:' || r.id::text);
end $$;

-- ================================================================ 2) หน้าผู้ใช้: ใครจดงานบ้าง
--   spans = [วันนี้, 7 วัน, 30 วัน] นับจากทุกคน · rows = คนที่ขยับล่าสุดก่อน ไม่เกิน 500 คน
--   n / prev / ways = [วันนี้, 7 วัน, 30 วัน] · days / opens = { ลำดับวัน 0–13 (13 = วันนี้): จำนวน } ใส่เฉพาะวันที่มี · started = เริ่มเก็บว่าใครเปิดแอปวันไหน
create or replace function public.hub_writers()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; started date := (select min(day) from private.daily_activity); res jsonb;
begin
  perform private.hub_need_admin();
  with w as materialized (select h.user_id, h.c, (h.c at time zone 'Asia/Bangkok')::date as d, h.way, h.way in ('gc', 'took') as given from private.hub_work() h),
  a as (select w.user_id, count(*) filter (where d = today) as n1, count(*) filter (where d > today - 7) as n7, count(*) filter (where d > today - 30) as n30,
      count(*) filter (where d <= today - 7 and d > today - 14) as p7, count(*) filter (where d <= today - 30 and d > today - 60) as p30,
      count(distinct d) filter (where d > today - 7) as d7, max(c) as last from w where not given group by 1),
  p as materialized (select f.id, f.display_name, f.username, f.role, f.created_at, f.last_seen_at as seen, coalesce(a.n1, 0) as n1, coalesce(a.n7, 0) as n7, coalesce(a.n30, 0) as n30,
      coalesce(a.p7, 0) as p7, coalesce(a.p30, 0) as p30, coalesce(a.d7, 0) as d7, a.last from public.profiles f left join a on a.user_id = f.id),
  s as (select p.id, v.k, p.last, p.d7, case v.k when 1 then p.n1 when 7 then p.n7 else p.n30 end as n, case v.k when 7 then p.p7 when 30 then p.p30 else 0 end as prev,
      coalesce(p.seen >= private.day0(today - v.k + 1), false) as here from p cross join (values (1), (7), (30)) v(k)),
  r as (select s.*, row_number() over (partition by s.k order by s.n desc) as rk from s),
  sp as (select r.k, jsonb_build_object('k', r.k, 'self', count(*) filter (where n > 0), 'open', count(*) filter (where n = 0 and here), 'never', count(*) filter (where n = 0 and here and last is null),
      'stopped', count(*) filter (where n = 0 and prev > 0), 'tasks', coalesce(sum(n), 0), 'top5', coalesce(sum(n) filter (where rk <= 5), 0), 'steady', count(*) filter (where r.k = 7 and d7 >= 3),
      'ways', (select coalesce(jsonb_object_agg(q.way, q.n), '{}'::jsonb) from (select w.way, count(*) as n from w where w.d > today - r.k group by 1) q)) as j from r group by r.k),
  z as materialized (select p.* from p where p.n30 > 0 or p.p30 > 0 or p.p7 > 0 or p.seen >= private.day0(today - 29) order by greatest(p.last, p.seen) desc nulls last, p.id limit 500),
  dn as (select q.user_id, jsonb_object_agg(q.d - (today - 13), q.n) as j from (select w.user_id, w.d, count(*) as n from w where not given and w.d > today - 14 group by 1, 2) q group by 1),
  op as (select o.user_id, jsonb_agg(o.day - (today - 13)) as j from private.daily_activity o where o.day > today - 14 group by 1),
  wy as (select q.user_id, jsonb_build_array(coalesce(jsonb_object_agg(q.way, q.n1) filter (where q.n1 > 0), '{}'::jsonb), coalesce(jsonb_object_agg(q.way, q.n7) filter (where q.n7 > 0), '{}'::jsonb), jsonb_object_agg(q.way, q.n30)) as j
    from (select w.user_id, w.way, count(*) filter (where w.d = today) as n1, count(*) filter (where w.d > today - 7) as n7, count(*) as n30 from w where w.d > today - 30 group by 1, 2) q group by 1)
  select jsonb_build_object('now', now(), 'today', today, 'started', started, 'spans', (select jsonb_agg(sp.j order by sp.k) from sp),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.display_name, 'username', z.username, 'role', z.role, 'created', z.created_at, 'seen', z.seen, 'last', z.last,
        'n', jsonb_build_array(z.n1, z.n7, z.n30), 'prev', jsonb_build_array(0, z.p7, z.p30), 'days', coalesce(dn.j, '{}'::jsonb), 'opens', coalesce(op.j, '[]'::jsonb), 'ways', coalesce(wy.j, '[{},{},{}]'::jsonb))
        order by greatest(z.last, z.seen) desc nulls last, z.id), '[]'::jsonb) from z left join dn on dn.user_id = z.id left join op on op.user_id = z.id left join wy on wy.user_id = z.id))
    into res;
  return res;
end $$;

-- ================================================================ 3) หน้าบัญชีเดียว: คนนี้จดยังไง
--   หน้าจอเรียก hub_person ก่อน (จดว่าเปิดดูแล้ว) · เรียกตัวนี้เดี่ยว ๆ = จดให้เหมือนกัน
create or replace function public.hub_person_work(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_need_admin(); today date := (now() at time zone 'Asia/Bangkok')::date; started date := (select min(day) from private.daily_activity); res jsonb;
begin
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'ไม่เจอบัญชีนี้ อาจถูกลบไปแล้ว' using errcode = 'P0002'; end if;
  if not exists (select 1 from private.hub_journal where by_user = me and action = 'open' and kind = 'account' and target = p_id::text and at > now() - interval '10 minutes') then
    insert into private.hub_journal (by_user, action, kind, target) values (me, 'open', 'account', p_id::text);
  end if;
  with w as materialized (select h.id, h.c, h.c at time zone 'Asia/Bangkok' as t, (h.c at time zone 'Asia/Bangkok')::date as d, h.way, h.way in ('gc', 'took') as given from private.hub_work(p_id) h),
  due as (select private.try_date(i.data->>'due_date') as due, i.data->>'status' = 'done' as done, (private.safe_ts(i.data->>'completed_at') at time zone 'Asia/Bangkok')::date as at
    from w join public.items i on i.user_id = p_id and i.kind = 'task' and i.id = w.id where not w.given and i.data->>'deleted_at' is null)
  select jsonb_build_object('now', now(), 'started', started, 'total', count(*) filter (where not given), 'n', count(*) filter (where not given and d > today - 30), 'prev', count(*) filter (where not given and d <= today - 30 and d > today - 60),
    'first', min(c) filter (where not given), 'last', max(c) filter (where not given),
    'ways', (select coalesce(jsonb_object_agg(q.way, q.n), '{}'::jsonb) from (select way, count(*) as n from w where d > today - 30 group by 1) q),
    'hours', (select jsonb_agg(coalesce(q.n, 0) order by g) from generate_series(0, 23) g left join (select extract(hour from t)::int as h, count(*) as n from w where not given and d > today - 60 group by 1) q on q.h = g),
    'days', (select jsonb_agg(jsonb_build_object('d', g::date, 'n', coalesce(q.n, 0), 'open', case when o.day is not null then true when g::date > started then false end) order by g)
      from generate_series((today - 29)::timestamp, today::timestamp, interval '1 day') g left join (select d, count(*) as n from w where not given group by 1) q on q.d = g::date
      left join private.daily_activity o on o.user_id = p_id and o.day = g::date),
    'due', (select jsonb_build_object('ontime', count(*) filter (where done and at <= due), 'late', count(*) filter (where done and at > due), 'over', count(*) filter (where not done and due < today), 'left', count(*) filter (where not done and due >= today)) from due where due is not null))
    into res from w;
  return res;
end $$;

revoke all on function private.hub_work(uuid) from public, anon, authenticated;
revoke all on function public.hub_writers(), public.hub_person_work(uuid) from public, anon;
grant execute on function public.hub_writers(), public.hub_person_work(uuid) to authenticated;
