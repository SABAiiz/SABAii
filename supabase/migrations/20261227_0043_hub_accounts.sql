-- SABAii 0.99.92: หลังบ้าน (/hub/) หน้าผู้ใช้ = รายชื่อบัญชี วันนี้ · 7 วัน · ทั้งหมด
-- รันซ้ำได้ · อ่านอย่างเดียว ไม่แตะตารางหรือฟังก์ชันเดิม · ต้องรัน 0034 มาก่อน
-- เฉพาะผู้ดูแลระบบ · นับแบบเดียวกับแถว "คนใช้" ในหน้าวันนี้ (วันตามเวลาไทย) · ไม่คืนอีเมลหรือสิ่งที่ผู้ใช้เขียน
-- n = [วันนี้, 7 วัน, ทั้งหมด] · rows เรียงคนที่เปิดล่าสุดก่อน คนไม่เคยเปิดอยู่ท้าย ดังนั้นแต่ละช่วง = n แถวแรก
create or replace function public.hub_accounts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; t0 timestamptz;
begin
  perform private.hub_need_admin();
  t0 := private.day0(today);
  return jsonb_build_object('now', now(),
    'n', (select jsonb_build_array(count(*) filter (where last_seen_at >= t0), count(*) filter (where last_seen_at >= private.day0(today - 6)), count(*)) from public.profiles),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.display_name, 'username', z.username, 'role', z.role, 'seen', z.last_seen_at, 'new', z.created_at >= t0, 'version', a.version)
        order by z.last_seen_at desc nulls last, z.created_at desc, z.id), '[]'::jsonb)
      from (select p.id, p.display_name, p.username, p.role, p.last_seen_at, p.created_at from public.profiles p order by p.last_seen_at desc nulls last, p.created_at desc, p.id limit 500) z
      left join lateral (select d.version from private.daily_activity d where d.user_id = z.id and d.version is not null order by d.day desc limit 1) a on true));
end $$;
revoke all on function public.hub_accounts() from public, anon;
grant execute on function public.hub_accounts() to authenticated;
