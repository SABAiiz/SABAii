-- SABAii Hub ขั้น 3 (10 ธ.ค. 69): ความปลอดภัย
--   1) Hub ต้องยืนยันรหัส 2 ชั้น (TOTP · aal2 ใน JWT) ทุกคำสั่ง — บัญชีผู้ดูแลหลุด (รหัสอีเมล/Google ถูกขโมย) ก็ยังคุมแอปไม่ได้
--      ทำมือถือหาย: ลบวิธีเดิมด้วย SQL `delete from auth.mfa_factors where user_id = '<id>'` แล้วตั้งใหม่ใน /hub/
--   2) จำกัดการจัดการบัญชีจาก Hub 20 ครั้ง/ชม. ต่อผู้ดูแล (บัญชีหลุดก็ไล่ระงับทั้งแอปไม่ได้ในทีเดียว)
--   3) ลบระบบเก็บ error เก่าที่ค้าง (public.log_client_error(jsonb) — คนไม่ล็อกอินก็เรียกได้ ไม่มีโค้ดใช้ · ตารางว่าง)
--   4) ปัญหาในเครื่องเด็กเก็บ 7 วัน ตามนโยบายความเป็นส่วนตัว (/privacy/ "ข้อผิดพลาดของแอป … เก็บ 7 วัน")

create or replace function private.hub_guard()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then
    raise exception 'mfa required' using errcode = '42501';
  end if;
  return (select auth.uid());
end $$;
revoke all on function private.hub_guard() from public, anon, authenticated;

do $mig$
declare def text := pg_get_functiondef('public.hub_user_set(uuid,text)'::regprocedure);
  old text := $o$  if not exists (select 1 from public.profiles where id = p_user) then$o$;
begin
  if position('hub_user_rate' in def) > 0 then return; end if;
  if position(old in def) = 0 then raise exception 'migration 0028: ไม่เจอจุดแทรกใน hub_user_set'; end if;
  execute replace(def, old, $n$  -- hub_user_rate: ไม่เกิน 20 ครั้ง/ชม.
  if (select count(*) from private.hub_log where actor = me and action like 'user\_%' and at > now() - interval '1 hour') >= 20 then
    raise exception 'จัดการบัญชีครบ 20 ครั้งในชั่วโมงนี้แล้ว รอสักพัก' using errcode = 'P0001'; end if;
$n$ || old);
end $mig$;

-- ระบบเก่า: ลบเฉพาะเมื่อยังว่างจริง
do $mig$
begin
  if to_regprocedure('public.log_client_error(jsonb)') is not null then
    drop function public.log_client_error(jsonb);
  end if;
  if to_regclass('public.client_errors') is not null then
    if exists (select 1 from public.client_errors) then
      raise notice 'public.client_errors มีข้อมูล — ไม่ลบตาราง';
    else
      drop table public.client_errors;
    end if;
  end if;
end $mig$;

select cron.schedule('sabaii-purge-client-errors', '47 20 * * *',
  $$delete from private.client_error_seen where day < current_date - 7; delete from private.client_errors where last_at < now() - interval '7 days'$$);
