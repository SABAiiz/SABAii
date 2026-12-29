-- SABAii 0.99.102: ถอดเสียงพูด (edge function ai-task mode 'hear') นับโควตาแยกจากการจดงานและการวางแผนเตือน
-- รันซ้ำได้ · ต้องรัน 0030 มาก่อน · ไม่เก็บเสียงหรือข้อความ เก็บแค่จำนวนท่อนต่อวัน
-- 1 ครั้ง = เสียงพูดหนึ่งท่อน (ไม่เกิน ~15 วิ) · 400 ท่อน = ฟังครูได้มากกว่าหนึ่งคาบเต็ม
alter table private.ai_usage add column if not exists hear int not null default 0;
create or replace function public.ai_take_hear(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare used int;
begin
  insert into private.ai_usage (user_id, day, hear) values (p_user, (now() at time zone 'Asia/Bangkok')::date, 1)
    on conflict (user_id, day) do update set hear = private.ai_usage.hear + 1
    returning hear into used;
  return used <= 400;
end $$;
revoke all on function public.ai_take_hear(uuid) from public, anon, authenticated;
grant execute on function public.ai_take_hear(uuid) to service_role;
