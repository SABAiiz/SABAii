-- โปรเจกต์ Supabase ของแบบสอบถาม care/study (yunbytxtgghizrdqftvj) — apply แล้ว 2 ธ.ค. 2026 ผ่าน Supabase (migration "care_code_throttle")
-- เก็บไว้เป็นบันทึก: โปรเจกต์นี้ไม่มีโฟลเดอร์ migrations ใน repo
--
-- ปัญหา: หน้า care/ · care/admin/ · study/ กันด้วยรหัสทีมเส้นเดียว (เทียบ SHA-256 ใน _care_ok) แต่ลองผิดได้ไม่จำกัด
--   → ยิงเดารหัสผ่าน /rest/v1/rpc/care_survey_results ได้เรื่อย ๆ
-- แก้: ห่อการเช็กเดิมไว้ (ไม่แตะค่าแฮช) · ทุกการเช็กรหัสต่อคิวทีละครั้งทั้งระบบ · ผิด = รอ 1.5 วิ
--   → ยิงพร้อมกันกี่สายก็เดาได้ไม่เกิน ~1 ครั้ง/1.5 วิ · error เดิม (28000 invalid code) หน้าเว็บไม่ต้องแก้
-- ยังควรใช้รหัสทีมยาว ๆ แบบสุ่ม (16+ ตัว) — ตัวหน่วงช่วยได้ แต่รหัสสั้นก็ยังเดาได้ถ้ามีเวลาเป็นวัน
alter function public._care_ok(text) rename to _care_code_check;
revoke all on function public._care_code_check(text) from public, anon, authenticated;

create function public._care_ok(p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $f$
begin
  perform pg_advisory_xact_lock(hashtext('sabaii_care_gate'));
  begin
    perform public._care_code_check(p_code);
  exception when others then
    perform pg_sleep(1.5);
    raise;
  end;
end $f$;
revoke all on function public._care_ok(text) from public, anon, authenticated;
