-- SABAii 0.99.87: หลังบ้าน (/hub/) หน้าผู้ใช้ = วันนี้ใครใช้บ้าง
-- รันซ้ำได้ · อ่านอย่างเดียว ไม่แตะตารางหรือฟังก์ชันเดิม · ต้องรัน 0034 มาก่อน
-- เฉพาะผู้ดูแลระบบ · นับแบบเดียวกับแถว "คนใช้" ในหน้าวันนี้ (เปิดแอปตั้งแต่เที่ยงคืนเวลาไทย) · ไม่คืนอีเมลหรือสิ่งที่ผู้ใช้เขียน
create or replace function public.hub_active()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Bangkok')::date; t0 timestamptz;
begin
  perform private.hub_need_admin();
  t0 := private.day0(today);
  return jsonb_build_object('now', now(), 'total', (select count(*) from public.profiles where last_seen_at >= t0),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.display_name, 'username', z.username, 'role', z.role, 'seen', z.last_seen_at, 'new', z.created_at >= t0, 'version', a.version)
        order by z.last_seen_at desc, z.id), '[]'::jsonb)
      from (select p.id, p.display_name, p.username, p.role, p.last_seen_at, p.created_at from public.profiles p where p.last_seen_at >= t0 order by p.last_seen_at desc, p.id limit 200) z
      left join private.daily_activity a on a.user_id = z.id and a.day = today));
end $$;
revoke all on function public.hub_active() from public, anon;
grant execute on function public.hub_active() to authenticated;
