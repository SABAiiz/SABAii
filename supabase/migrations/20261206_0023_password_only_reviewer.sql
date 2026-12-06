-- 0.50 ก่อนขึ้น Google Play: รหัสผ่านใช้ได้เฉพาะบัญชีผู้ตรวจของ Play (play-review@sabaii.app)
--   แอปเข้าสู่ระบบด้วย Google / Facebook / Apple / รหัสทางอีเมล เท่านั้น ไม่มีใครต้องมีรหัสผ่าน
--   แต่ Supabase เปิด /auth/v1/signup (อีเมล + รหัสผ่าน) และ /auth/v1/user (ตั้งรหัสผ่าน) ให้เรียกตรงได้
--   กันคนสมัครด้วยอีเมลของคนอื่นแล้วตั้งรหัสผ่านไว้ก่อน (ยึดบัญชีล่วงหน้า): บัญชีอื่นบันทึกรหัสผ่านไม่ได้ ค่าถูกล้างทิ้งเสมอ
create or replace function private.only_reviewer_password()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.encrypted_password, '') <> '' and lower(coalesce(new.email, '')) <> 'play-review@sabaii.app' then
    new.encrypted_password := '';
  end if;
  return new;
end $$;
revoke all on function private.only_reviewer_password() from public, anon, authenticated;

drop trigger if exists sabaii_only_reviewer_password on auth.users;
create trigger sabaii_only_reviewer_password before insert or update of encrypted_password, email on auth.users
  for each row execute function private.only_reviewer_password();
