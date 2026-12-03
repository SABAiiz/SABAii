-- 0.34.2 โน้ตที่แชร์ไว้แล้วถูกลบ (ลบโน้ต/ลบงานถาวร) → เลิกแชร์อัตโนมัติ
--   เดิม: ลบในเครื่อง → ไฟล์ใน Storage หาย แต่แถว shared_notes ยังอยู่ → เพื่อน/คนในห้องยังอ่านโน้ตข้อความได้ครบ
--   (รูปเป็นช่องว่าง) และเจ้าของกดเลิกแชร์ไม่ได้ เพราะโน้ตไม่ขึ้นในโปรไฟล์ตัวเองแล้ว
--   แก้ที่ฐานข้อมูล: แถว attachment ถูกตั้ง deleted (มาจาก sync_push ของเครื่องไหนก็ได้ · ลบตอนออฟไลน์แล้วซิงก์ทีหลังก็ได้)
--   → ลบ shared_notes ของโน้ตนั้น (saved_notes ของคนอื่นหายตามแบบเดียวกับ note_unshare)
create or replace function private.unshare_deleted_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shared_notes where owner = new.user_id and attachment_id = new.id;
  return null;
end $$;
revoke all on function private.unshare_deleted_note() from public, anon, authenticated;

drop trigger if exists unshare_deleted_note on public.items;
create trigger unshare_deleted_note
  after insert or update of deleted on public.items
  for each row when (new.kind = 'attachment' and new.deleted)
  execute function private.unshare_deleted_note();
