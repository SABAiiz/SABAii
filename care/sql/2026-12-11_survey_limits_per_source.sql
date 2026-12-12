-- โปรเจกต์ Supabase ของแบบสอบถาม care/study (ไม่ใช่โปรเจกต์ sabaii) — เขียน 11 ธ.ค. 2026 · ยังไม่ได้ apply
--   แทนของเดิม 2 ไฟล์ (2026-12-02_survey_rate_limit.sql · 2026-12-02_care_code_throttle.sql) โดยไม่เปลี่ยนชื่อฟังก์ชัน/ทริกเกอร์
--
-- ปัญหาของเดิม
--   1) _survey_rate_limit: เพดาน 30 แถว / 10 นาที "รวมทุกคน" → คนเดียวยิง 30 แถว = คนตอบจริงทั้งหมดส่งไม่ได้ (ปิดแบบสอบถามได้ด้วยสคริปต์เดียว)
--   2) _care_ok: ล็อกเดียวทั้งระบบ + รอ 1.5 วิ "ขณะถือล็อก" เมื่อรหัสผิด → คนเดายิงรหัสผิดรัว ๆ = ทีมงานที่ใส่รหัสถูกต้องต่อคิวไม่จบ
--      และทุกคำขอที่ต่อคิวถือ connection ของ PostgREST ไว้ → connection เต็มได้
--
-- แก้
--   • "ที่มา" ของคำขอ = แฮช SHA-256 ของ IP (cf-connecting-ip → x-real-ip → ตัวแรกของ x-forwarded-for) + วันที่ — ไม่เก็บ IP จริง
--     (ไม่มี header = ที่มา 'unknown' ใช้เพดานรวมกันเหมือนเดิม)
--   • แบบสอบถาม: ที่มาเดียวกันส่งได้ ≤ 5 แถว / 10 นาที / ตาราง · เพดานรวมทั้งระบบ ≤ 300 แถว / 10 นาที / ตาราง (กันน้ำท่วมจาก IP ปลอม)
--     ไม่ใช้ล็อกรวม (ล็อกเฉพาะที่มา) · error เดิม 54000 → หน้าเว็บไม่ต้องแก้
--   • รหัสทีม: ล็อกเฉพาะที่มา แบบ "ไม่รอ" (pg_try_advisory_xact_lock) — มีคำขอจากที่มาเดียวกันค้างอยู่ = ตอบ 28000 ทันที ไม่ต่อคิว
--     รหัสผิด = รอ 1.5 วิ (ถือล็อกของที่มานั้นเท่านั้น) → ที่มาเดียวเดาได้ ≤ ~1 ครั้ง/1.5 วิ · ทีมงานจาก IP อื่นไม่ต้องรอ
--     รหัสถูกไม่เสียเวลาเลย · error เดิม (28000 invalid code) หน้าเว็บไม่ต้องแก้
-- ข้อจำกัด: ผู้โจมตีที่มีหลาย IP (หรือปลอม header ได้ถ้าเรียกไม่ผ่าน Cloudflare) ยังเดาขนานได้ — รหัสทีมควรยาวสุ่ม 16+ ตัวเหมือนเดิม
--   (นับครั้งผิดแบบถาวรทำในฟังก์ชันที่ raise ไม่ได้ เพราะ error = rollback ทั้งธุรกรรม)
-- ทดสอบในเครื่อง (Postgres 16) ด้วยตารางจำลอง: ดูรายงานของ session

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ที่มาของคำขอ (แฮช ไม่ใช่ IP จริง)
create or replace function private.req_source() returns text
language plpgsql stable set search_path = '' as $f$
declare h jsonb; ip text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  ip := btrim(coalesce(h->>'cf-connecting-ip', h->>'x-real-ip', split_part(h->>'x-forwarded-for', ',', 1), ''));
  if ip = '' then return 'unknown'; end if;
  return encode(sha256(convert_to(ip || '|' || current_date::text, 'UTF8')), 'hex');
end $f$;
revoke all on function private.req_source() from public, anon, authenticated;

create table if not exists private.survey_hits (
  tbl  text        not null,
  src  text        not null,
  at   timestamptz not null default now()
);
create index if not exists survey_hits_src on private.survey_hits (tbl, src, at);
create index if not exists survey_hits_at on private.survey_hits (tbl, at);
revoke all on private.survey_hits from public, anon, authenticated;

-- ---------------------------------------------------------------- 1) แบบสอบถาม (ทริกเกอร์เดิมเรียกฟังก์ชันนี้อยู่แล้ว)
create or replace function public._survey_rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $f$
declare s text := private.req_source(); n_src int; n_all int; cap int;
begin
  perform pg_advisory_xact_lock(hashtext('sabaii_survey_rate|' || tg_table_name || '|' || s));
  select count(*) into n_src from private.survey_hits where tbl = tg_table_name and src = s and at > now() - interval '10 minutes';
  select count(*) into n_all from private.survey_hits where tbl = tg_table_name and at > now() - interval '10 minutes';
  cap := case when s = 'unknown' then 30 else 5 end;
  if n_src >= cap or n_all >= 300 then
    raise exception 'ส่งแบบสอบถามเข้ามามากเกินไป ลองใหม่อีกสักครู่' using errcode = '54000';
  end if;
  insert into private.survey_hits (tbl, src) values (tg_table_name, s);
  delete from private.survey_hits where tbl = tg_table_name and at < now() - interval '1 day';
  return new;
end $f$;
revoke all on function public._survey_rate_limit() from public, anon, authenticated;

-- ทริกเกอร์ (มีอยู่แล้วในฐานจริง · สร้างใหม่ให้แน่ใจ — รันซ้ำได้)
drop trigger if exists survey_rate_limit on public.study_survey_responses;
create trigger survey_rate_limit before insert on public.study_survey_responses for each row execute function public._survey_rate_limit();
drop trigger if exists survey_rate_limit on public.care_survey_responses;
create trigger survey_rate_limit before insert on public.care_survey_responses for each row execute function public._survey_rate_limit();

-- ---------------------------------------------------------------- 2) รหัสทีม (_care_code_check = ตัวเช็กเดิม ไม่แตะค่าแฮช)
create or replace function public._care_ok(p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $f$
begin
  if not pg_try_advisory_xact_lock(hashtext('sabaii_care_gate|' || private.req_source())) then
    raise exception 'invalid code' using errcode = '28000';   -- ที่มานี้มีคำขอค้างอยู่ = ไม่ต่อคิว
  end if;
  begin
    perform public._care_code_check(p_code);
  exception when others then
    perform pg_sleep(1.5);
    raise;
  end;
end $f$;
revoke all on function public._care_ok(text) from public, anon, authenticated;
