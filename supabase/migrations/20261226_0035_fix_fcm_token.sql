-- SABAii 0.99.53: แอป Android แท้เปิดรับแจ้งเตือนไม่ได้
--   0029 ใช้ {20,400} ใน regex แต่ Postgres รับตัวนับซ้ำได้ไม่เกิน 255 → บันทึก token ของแอปทุกครั้ง = error 2201B (เว็บไม่กระทบ เพราะเงื่อนไข https ผ่านก่อน)
--   แก้: เช็กตัวอักษรด้วย regex เช็กความยาวด้วย char_length · กฎเท่าเดิม · รันซ้ำได้ · ไม่แตะข้อมูลที่มีอยู่
create or replace function private.push_endpoint_ok(p text)
returns boolean language sql immutable set search_path = '' as $$
  -- เว็บ: รายชื่อเดียวกับ 0026 (บริการ push จริงเท่านั้น) · แอป Android แท้: fcm:<token>
  select p is not null and char_length(p) < 1000 and (
    p ~ ('^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com'
      || '|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]*$')
    or (char_length(p) between 24 and 404 and p ~ '^fcm:[A-Za-z0-9_:-]+$'));
$$;
revoke all on function private.push_endpoint_ok(text) from public, anon, authenticated;

alter table public.push_subs drop constraint if exists push_subs_endpoint_check;
alter table public.push_subs add constraint push_subs_endpoint_check
  check (char_length(endpoint) < 1000 and (endpoint like 'https://%' or (char_length(endpoint) between 24 and 404 and endpoint ~ '^fcm:[A-Za-z0-9_:-]+$')));
