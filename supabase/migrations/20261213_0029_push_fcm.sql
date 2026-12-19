-- SABAii 0.53.71: แจ้งเตือนในแอป Android แท้ (Firebase Cloud Messaging)
--   ต้องรันหลัง 20261211_0026_security_hardening.sql (ขยาย private.push_endpoint_ok ของ 0026 ให้รับ fcm: · constraint push_subs_endpoint_host ของ 0026 เรียกฟังก์ชันนี้ จึงตามไปเอง)
--   เครื่องที่เป็นแอปแท้ = แถวเดิมใน push_subs แต่ endpoint = 'fcm:<token ของ FCM>' · p256dh/auth = '' (ไม่ใช้)
--   → push_due / push_room_due / push_chat_due / push_subs_of / push_mark_sent / push_drop ใช้ได้เหมือนเดิมทั้งหมด
--   Edge Function push-reminders เห็นคำนำหน้า fcm: แล้วส่งผ่าน FCM HTTP v1 (กุญแจ: secret FIREBASE_SERVICE_ACCOUNT)
--   ไม่ได้เปิดช่องให้ยิง URL อื่น: token ของ FCM เป็นแค่ตัวอักษร ไม่ใช่ที่อยู่ · เซิร์ฟเวอร์ส่งไปที่ fcm.googleapis.com เสมอ

-- token ของ FCM: ตัวอักษร ตัวเลข - _ : ยาวราว 150–250 ตัว
alter table public.push_subs drop constraint if exists push_subs_endpoint_check;
alter table public.push_subs add constraint push_subs_endpoint_check
  check (char_length(endpoint) < 1000 and (endpoint like 'https://%' or endpoint ~ '^fcm:[A-Za-z0-9_:-]{20,400}$'));

create or replace function private.push_endpoint_ok(p text)
returns boolean language sql immutable set search_path = '' as $$
  -- เว็บ: รายชื่อเดียวกับ 0026 (บริการ push จริงเท่านั้น) · แอป Android แท้: fcm:<token>
  select p is not null and char_length(p) < 1000 and (
    p ~ ('^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com'
      || '|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]*$')
    or p ~ '^fcm:[A-Za-z0-9_:-]{20,400}$');
$$;
revoke all on function private.push_endpoint_ok(text) from public, anon, authenticated;
