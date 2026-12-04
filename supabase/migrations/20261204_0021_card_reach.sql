-- 0.45 คนเพิ่มการ์ดรู้ว่าแจ้งเตือนถึงเพื่อนกี่คน (เจ้าของ: "อยากให้มันแจ้งเตือนด้วยเวลาเพิ่มงาน" → เลือกข้อ 2)
--   room_card_reach(การ์ด) → { now: จำนวนเพื่อนที่จะได้เด้งรอบถัดไป, quiet: ได้แต่ตอนนี้ช่วงเงียบ/พักอยู่ (ไม่เด้ง),
--                            off: [ชื่อเพื่อน] ที่ยังไม่เปิดแจ้งเตือนในเครื่องเลย }
--   กติกาเดียวกับ push_room_due: rn: = ตั้ง "ทุกอย่าง" · ra: = ถูกมอบการ์ด (ปิด = ไม่ส่ง) · คนเพิ่มไม่นับ
--   ไม่บอกตัวเลือกของใคร (ใครตั้งปิด = ไม่นับ ไม่ขึ้นชื่อ) · ดูได้เฉพาะคนในห้อง และการ์ดที่ขึ้นแล้ว
create or replace function public.room_card_reach(p_card uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with c as (
    select c.* from public.room_cards c where c.id = p_card and c.state = 'live' and private.room_member(c.room_id)
  ), m as (
    select m.user_id, m.notify, m.snooze_until,
      exists (select 1 from public.room_card_owners o where o.card_id = c.id and o.user_id = m.user_id) as own,
      (select ps.tz from public.push_subs ps where ps.user_id = m.user_id order by ps.updated_at desc limit 1) as tz
    from c join public.room_members m on m.room_id = c.room_id
    where m.user_id is distinct from c.created_by and m.user_id <> (select auth.uid())
  ), w as (
    select m.*, case when m.own then m.notify <> 'off' else m.notify = 'all' end as wants from m
  )
  select case when not exists (select 1 from c) then null else jsonb_build_object(
    'now', (select count(*) from w where wants and tz is not null and not private.push_quiet(now() at time zone tz, snooze_until, now())),
    'quiet', (select count(*) from w where wants and tz is not null and private.push_quiet(now() at time zone tz, snooze_until, now())),
    'off', coalesce((select jsonb_agg(coalesce(nullif(p.display_name, ''), 'เพื่อน') order by p.display_name)
                     from w left join public.profiles p on p.id = w.user_id where w.wants and w.tz is null), '[]'::jsonb)) end;
$$;
revoke all on function public.room_card_reach(uuid) from public, anon;
grant execute on function public.room_card_reach(uuid) to authenticated;
