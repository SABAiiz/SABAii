-- โปรเจกต์ Supabase ของแบบสอบถาม care/study (yunbytxtgghizrdqftvj) — apply แล้ว 2 ธ.ค. 2026 (migration "survey_rate_limit")
-- ปัญหา: ใครก็ยิง insert แบบสอบถามได้ไม่จำกัด (ใช้ anon key ในหน้าเว็บ) → ท่วมข้อมูลวิจัย / ปั่นตัวเลขแดชบอร์ด
-- แก้: รับได้ไม่เกิน 30 แถวต่อตารางใน 10 นาทีล่าสุด (นับแยก care / study) · เกิน = error 54000
--   ใช้จริงทั้งหมดมีแค่ ~21 แถวตลอดหลายสัปดาห์ จึงห่างเพดานมาก · ขนาดแต่ละช่องมี CHECK จำกัดอยู่แล้ว
-- ทดสอบแบบ rollback ก่อน apply: แถวที่ 1–30 ผ่าน · แถวที่ 31 ถูกปฏิเสธ · อีกตารางยังส่งได้ปกติ
create function public._survey_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $f$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('sabaii_survey_rate_' || tg_table_name));
  execute format('select count(*) from public.%I where created_at > now() - interval ''10 minutes''', tg_table_name) into n;
  if n >= 30 then raise exception 'ส่งแบบสอบถามเข้ามามากเกินไป ลองใหม่อีกสักครู่' using errcode = '54000'; end if;
  return new;
end $f$;
revoke all on function public._survey_rate_limit() from public, anon, authenticated;
create trigger survey_rate_limit before insert on public.study_survey_responses for each row execute function public._survey_rate_limit();
create trigger survey_rate_limit before insert on public.care_survey_responses for each row execute function public._survey_rate_limit();
