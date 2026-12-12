-- private.room_mod_folder(name) — ใช้ใน storage policy "room-photos: delete own or mod" (20261203_0019_safety.sql)
--   แต่ไม่มี migration ไหนสร้างไว้ → replay migration ใหม่ทั้งชุดล้มที่ 0019 (ฐานข้อมูลจริงน่าจะสร้างไว้นอก repo แล้ว)
--   ไฟล์นี้ชื่อเรียงก่อน 0019 (…_0018b_… < …_0019_…) · create or replace = รันซ้ำในฐานจริงได้ไม่พัง
--   ความหมาย: ชื่อไฟล์ "<room id>/<ไฟล์>" ในบัคเก็ต room-photos → ฉันเป็นหัวห้อง/ผู้ดูแลของห้องนั้นไหม (ชื่อผิดรูป = ไม่ใช่ · ไม่ error)
create or replace function private.room_mod_folder(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare rid uuid;
begin
  begin rid := split_part(p_name, '/', 1)::uuid; exception when others then return false; end;
  return coalesce(private.room_role(rid) in ('head', 'mod'), false);
end $$;
revoke all on function private.room_mod_folder(text) from public, anon;
grant execute on function private.room_mod_folder(text) to authenticated;
