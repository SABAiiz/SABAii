# ระบบผู้ใช้ (Supabase "sabaii") — ขั้น 3

Migration: `supabase/migrations/20261128_0003_users.sql` (ขึ้นเซิร์ฟเวอร์แล้ว 28 พ.ย. 2026 ชื่อ `users_profiles`)

## โครง

| ส่วน | หน้าที่ | ใครเห็น/แก้ได้ |
|---|---|---|
| `public.profiles` | 1 แถว/บัญชี สร้างเองตอนสมัคร (trigger บน `auth.users`) · ชื่อ/รูปจาก Google/Facebook/Apple ครั้งแรก · อีเมล + วิธีเข้า (providers) ตามบัญชีเสมอ · นับการเข้าสู่ระบบ · `last_seen_at` | อ่าน: เจ้าของ + แอดมิน · แก้: เจ้าของ เฉพาะ `display_name avatar_url locale timezone onboarded_at terms_version terms_accepted_at` |
| `public.account_events` | ประวัติ: `sign_up` `sign_in` `provider_linked` `email_changed` · ล้างเองหลัง 180 วัน (pg_cron `sabaii-purge-account-events`) | อ่าน: เจ้าของ + แอดมิน · เขียน: trigger เท่านั้น |
| `private.deleted_accounts` | สถิติการลบบัญชี (อายุบัญชี · วิธีเข้า · จำนวนงาน · เหตุผล) ไม่มีอีเมล/ชื่อ/id | ไม่มีใครอ่านผ่าน API (ดูใน SQL editor) |
| `delete_my_account(p_reason?)` | ลบบัญชี + ข้อมูลทั้งหมด (cascade) · เหตุผลไม่บังคับ | ผู้ใช้ที่เข้าสู่ระบบ |
| `touch_last_seen()` | เรียกตอนเปิดแอป → รู้ว่าใคร active (เขียนจริงอย่างมาก 1 ครั้ง/10 นาที) | ผู้ใช้ที่เข้าสู่ระบบ |
| `admin_user_stats()` | ผู้ใช้ทั้งหมด · ใหม่ 7 วัน · active 1/7/30 วัน · ทำแบบสอบถามแล้ว · แยกตามวิธีเข้า · ลบบัญชี 30 วัน | แอดมินเท่านั้น |
| `custom_access_token_hook` | ใส่ `app_role` ใน JWT | Supabase Auth (ต้องเปิดเอง ดูด้านล่าง) |

กันพัง: trigger บน `auth.users` ห่อด้วย exception — เขียนโปรไฟล์ไม่ได้ การเข้าสู่ระบบยังผ่าน (แค่ log warning)

ฝั่งแอป (`src/data/cloud.js`): `cloud.profile()` · `cloud.updateProfile(patch)` · `cloud.touch()` · `cloud.accountEvents()` · `cloud.deleteAccount(reason)`

## ตั้งแอดมิน (ทำใน SQL editor)

```sql
update public.profiles set role = 'admin' where email = 'อีเมลของคุณ';
select public.admin_user_stats(); -- ต้องเรียกในนามผู้ใช้ที่เป็นแอดมิน (ผ่านแอป/REST)
```

## ตั้งในแดชบอร์ด (SQL ทำให้ไม่ได้)

1. **Authentication → Hooks → Customize Access Token** → เลือก `public.custom_access_token_hook` (ไม่เปิดก็ไม่มีอะไรพัง แค่ JWT ไม่มี `app_role`)
2. **Authentication → URL Configuration**: Site URL = โดเมนจริง · Redirect URLs ใส่ทุกหน้าที่ `returnUrl()` คืน (เช่น `https://<โดเมน>/app/` และ `http://localhost:*/**` ตอนพัฒนา)
3. **Authentication → Providers → Email**: เปิด · OTP length 6 · OTP expiry 600 วินาที · ปิด "Confirm email" ไม่ต้อง (OTP ยืนยันในตัว)
4. **Authentication → Emails → SMTP**: ตั้ง SMTP ของตัวเอง (เช่น Resend) — SMTP ของ Supabase ส่งได้แค่ไม่กี่ฉบับ/ชั่วโมง ใช้จริงไม่พอ · แก้แม่แบบ "Magic Link" ให้แสดง `{{ .Token }}` เป็นภาษาไทย
5. **Authentication → Rate Limits**: ส่ง OTP ต่อชั่วโมงให้พอกับผู้ใช้จริง · Sign-ins/verifications ต่อ 5 นาที ค่าเดิมพอ
6. **Authentication → Attack Protection**: เปิด CAPTCHA (Turnstile) เมื่อเริ่มมีคนใช้เยอะ (ต้องเพิ่ม token ในฝั่งแอปด้วย)
7. **Authentication → Sessions**: (แผน Pro) ตั้ง inactivity timeout ได้ถ้าต้องการ
8. ระงับผู้ใช้: Authentication → Users → ⋯ → Ban user (ใช้ `banned_until` ของ Supabase เอง ต่ออายุ token ไม่ได้)

## ทดสอบที่ทำแล้ว (ในฐานข้อมูลจริง ย้อนกลับหมด)

สมัคร → โปรไฟล์ขึ้นเอง · เข้าสู่ระบบ 2 ครั้ง + ผูก Facebook → นับ 2 · providers ถูก · เหตุการณ์ 4 แถว · ผู้ใช้เห็นแค่ของตัวเอง · แก้ชื่อ (ตัดช่องว่าง) + เขตเวลาได้ · แก้ role / เขตเวลามั่ว / insert เอง / เรียกสถิติแอดมิน → ถูกปฏิเสธ · แอดมินเห็นทุกคน + สถิติ · hook ใส่ `app_role` · ลบบัญชี → ข้อมูลหายหมด + สถิติเก็บเหตุผล

## หลังบ้าน `/hub/` (0.99.52 · migration `20261226_0033_dev_hub.sql`)

1. รันไฟล์ migration ใน SQL editor (รันซ้ำได้) → 2. ตั้งแอดมินตามหัวข้อ "ตั้งแอดมิน" → 3. เปิด `https://www.sabaii.app/hub/` (เข้าแอปในเบราว์เซอร์เดียวกันอยู่แล้ว = เข้าให้เอง · ไม่งั้นใช้รหัสทางอีเมล)

| ส่วน | หน้าที่ |
|---|---|
| `hub_today()` `hub_report_list()` `hub_report(kind, id)` `hub_report_set(kind, id, hide/restore/close)` `hub_bug_mark(sig, fixed/ignored/open, version?)` | ใช้โดย `/hub/` · เช็ก `private.is_admin()` ทุกครั้ง |
| `app_opened(version)` | แอปเรียกตอนเปิด (0.99.52) → จดวัน+รุ่น แล้วเรียก `touch_last_seen()` เดิมต่อ |
| `private.daily_activity` `private.version_users` | วันไหนใครเปิดแอป · ใครใช้รุ่นไหน · 90 วัน · ลบบัญชี = หายด้วย |
| `private.bug_days` `private.hit_days` `private.bug_marks` | ยอดบั๊กรายวันไม่มีชื่อคน 90 วัน · สถานะบั๊ก |
| `private.hub_holds` | ของที่ผู้ดูแลซ่อน (หัวห้อง/เจ้าของเปิดกลับเองไม่ได้จนกว่าจะกดคืน) |
| `private.hub_journal` | ใครเปิดดู ซ่อน คืน ปิด อะไรเมื่อไหร่ · 1 ปี |
| cron `sabaii-hub-roll` | ทุกคืน 00:11 สรุปยอดรายวัน + ล้างของเก่า |

### รอบสอง: ผู้ใช้ · การใช้งาน · ระบบ (0.99.53 · migration `20261226_0034_dev_hub_pages.sql`)

| ส่วน | หน้าที่ |
|---|---|
| `hub_people()` `hub_usage()` `hub_system()` | ตัวเลขของแต่ละหน้า · เช็กแอดมินทุกครั้ง · ไม่คืนอีเมลเต็มหรือเนื้อหา |
| `hub_person_find(q)` `hub_person(id)` `hub_person_email(id)` | ค้นหา · ดูบัญชี (จำนวนและเวลา ไม่มีชื่องาน/แชท/โน้ต) · อีเมลเต็ม · จดใน `private.hub_journal` (kind = `account`) ทุกครั้ง |
| `private.push_days` `private.push_fails` | ผลส่งแจ้งเตือนต่อวัน (1 ปี) · ชนิดของสาเหตุ (90 วัน) · อ่านจากคำตอบที่ pg_net เก็บไว้ 6 ชั่วโมง |
| `private.size_days` | ขนาดฐานข้อมูล/รูป คนใช้ 30 วัน จำนวนเครื่อง ต่อวัน · 1 ปี · ไม่มีชื่อคน |
| cron `sabaii-hub-collect` | ทุกชั่วโมง นาทีที่ 23 เก็บสองอย่างข้างบน |

`hub_totals()` (0.99.54 · `20261226_0036_dev_hub_totals.sql`) = ตารางภาพรวมหน้าวันนี้: วันนี้ · 7 วัน · 30 วัน · ทั้งหมด · อ่านอย่างเดียว

`hub_rooms()` (0.99.86 · `20261227_0040_hub_rooms.sql`) = รายชื่อห้องในหน้าการใช้งาน (200 ห้องที่ใช้ล่าสุด) + จำนวนการเชื่อม Google Classroom แยกตามสถานะ · ไม่คืนรหัสห้อง แชท หรือชื่องาน · อ่านอย่างเดียว

`hub_active()` (0.99.87 · `20261227_0041_hub_active.sql`) = ใครเปิดแอปวันนี้ (เวลาไทย · 200 คนล่าสุด) · ไม่คืนอีเมล · อ่านอย่างเดียว · ตั้งแต่ 0.99.92 ใช้เป็นตัวสำรองตอนยังไม่รัน 0043

`hub_accounts()` (0.99.92 · `20261227_0043_hub_accounts.sql`) = รายชื่อบัญชี วันนี้ · 7 วัน · ทั้งหมด (500 คนที่เปิดล่าสุด) · ไม่คืนอีเมล · อ่านอย่างเดียว

`hub_writers()` · `hub_person_work(id)` (0.99.107 · `20261231_0045_hub_writers.sql`) = ใครจดงานบ้าง วันนี้ · 7 วัน · 30 วัน (500 คนที่ขยับล่าสุด) และคนนี้จดยังไง · "จดเอง" ไม่นับงานที่ Classroom ส่งมาหรือกดรับจากห้อง (แยกวิธีจดใน `private.hub_work`) · คืนแต่จำนวน เวลา และวิธีจด ไม่มีชื่องานหรือวิชา · `hub_person_work` จดใน `private.hub_journal` เหมือนการเปิดดูบัญชี

`study_send()` (0.99.90 · `20261227_0042_study.sql`) = รับคำตอบแบบสอบถาม ไม่ต้องล็อกอิน จำกัดความถี่ ไม่จดบัญชี · `hub_study()` = อ่านคำตอบ เฉพาะแอดมิน (2,000 ชุดล่าสุด)

เพดานแผนฟรีอยู่ที่ `PLAN` ใน `hub/stats.js` (เปลี่ยนแผน = แก้ตรงนั้น) · ปริมาณข้อมูลส่งออก (egress) อ่านจากฐานข้อมูลไม่ได้ ต้องดูในหน้า Usage

ถอนแอดมิน: `update public.profiles set role = 'user' where email = '…';` มีผลทันที
