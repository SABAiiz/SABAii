# SABAii บน Google Play (TWA)

ร่างวันที่ 3 ธ.ค. 2569 · แอปเปิด `https://www.sabaii.app/app/` ในแอปเปลือก Android (Trusted Web Activity)

## 0. ต้องทำก่อนส่งตรวจ

| # | เรื่อง | สถานะ |
|---|---|---|
| 1 | ใส่ SHA-256 ใน `.well-known/assetlinks.json` แทน `REPLACE_WITH_PLAY_APP_SIGNING_KEY_SHA256` | **เสร็จ 29 ธ.ค.** ใส่คีย์ App Signing ทั้งคลาสสิกและหลังควอนตัมแล้ว ถ้าเปลี่ยนคีย์ต้องแก้ไฟล์นี้ด้วย |
| 2 | รายงานและบล็อกผู้ใช้ (นโยบาย User Generated Content) | **เสร็จ 0.41** มีปุ่มรายงานที่คำตอบใต้งาน การ์ดห้อง โน้ตที่แชร์ และโปรไฟล์ · บล็อกจากคำตอบหรือโปรไฟล์ · ดูรายชื่อที่บล็อกได้ที่ ฉัน › บัญชี › คนที่บล็อก · ถูกรายงานครบ 3 คนซ่อนทันที |
| 3 | ข้อตกลงการใช้งานที่ผู้ใช้ต้องยอมรับก่อนโพสต์ | **เสร็จ 0.41** หน้า `/terms/` · ทุกคนถูกถามครั้งเดียวก่อนโพสต์ในห้องครั้งแรก (0.99.34 เอาข้อความในหน้าเข้าสู่ระบบออก ไม่บันทึกแทนผู้ใช้แล้ว) · ลิงก์อยู่ในกล่องบัญชี · บันทึกรุ่นที่ยอมรับไว้ที่ `profiles.terms_version` |
| 4 | นโยบายความเป็นส่วนตัวตรงกับแอปจริง | **เสร็จ 0.41** เพิ่มเรื่องห้อง แชท เพื่อน โน้ตที่แชร์ การแจ้งเตือน รายงาน/บล็อก และ error log |
| 5 | ลบบัญชีแล้วลบให้หมด | **เสร็จ 0.41** ลบข้อความแชทและรูปในห้องด้วย การ์ดห้องยังอยู่แต่ไม่มีชื่อและรูป · `/data-deletion/` บอกครบแล้วว่าอะไรถูกลบและอะไรยังอยู่ |
| 6 | บัญชีทดสอบสำหรับผู้ตรวจ (App content › App access) | **เสร็จ 6 ธ.ค.** อีเมล `play-review@sabaii.app` · รหัสผ่านอยู่กับเจ้าของ (ไม่เก็บใน repo) · หน้าเข้าสู่ระบบ: ดำเนินการต่อด้วยอีเมล → ใส่อีเมลนี้ → ช่องรหัสผ่านขึ้นแทนการส่งรหัส (เฉพาะอีเมลนี้ · บัญชีอื่นไม่มีรหัสผ่านในระบบ) · มีงาน 11 ชิ้น ห้องตัวอย่าง การ์ด 3 ใบ และแชทพร้อมคำถาม/คำตอบที่เลือก · **ต้อง deploy โค้ดหน้าเข้าสู่ระบบก่อนส่งตรวจ** |
| 7 | ผู้ตรวจรายงาน | **ต้องทำประจำ** เปิด Supabase › Table Editor › `content_reports` (filter `status = open`) อย่างน้อยวันละครั้ง ตามที่หน้าแอปบอกว่า "ตรวจภายใน 24 ชั่วโมง" · จัดการแล้วตั้ง `status` เป็น `actioned` หรือ `dismissed` และ `handled_at` |

### ตรวจรายงาน (ผู้ดูแลระบบ)
```sql
select id, created_at, kind, reason, details, snapshot, target_user, room_id
from public.content_reports where status = 'open' order by created_at;
-- ลบข้อความ: update public.room_messages set deleted_at = now() where id = '<target_id>';
-- คืนข้อความที่ถูกซ่อนเพราะโดนรายงาน 3 คนแต่ไม่ผิด: update public.room_messages set deleted_at = null where id = '<target_id>';
-- ปิดรายงาน: update public.content_reports set status = 'actioned', handled_at = now() where id = <id>;
```

## 1. Manifest (`manifest.webmanifest`) — แก้แล้ว

| ช่อง | ค่า | หมายเหตุ |
|---|---|---|
| `id` | `/app/` | ค่าเดียวกับที่ Chrome คำนวณให้เครื่องที่ติดตั้งไว้แล้ว ผู้ใช้เดิมจึงไม่ได้แอปซ้ำ |
| `start_url` | `./#home` → `/app/#home` | อยู่ใน scope |
| `scope` | `./` → `/app/` | หน้า login ของ Google/Facebook/Apple อยู่นอก scope จะเปิดเป็นแถบ Custom Tab แล้วกลับเข้าแอปเอง ซึ่งเป็นพฤติกรรมปกติ |
| `display` | `standalone` | |
| ไอคอน | `any` 192/512 + **`maskable` 192/512 ใหม่** | เดิมไอคอนเดียวกันตั้งเป็น `any maskable` และหนังสือเกือบชนขอบวงที่ launcher ตัด ไอคอน maskable ใหม่ย่อภาพเหลือ 80% บนพื้นขาว |
| `theme_color` | `#FFFFFF` (เดิม `#0B1B4D`) | ให้ตรงกับ `<meta name="theme-color">` และหัวแอปที่เป็นสีขาว ถ้าใช้สีกรมท่า แถบสถานะใน TWA จะเป็นสีกรมท่าทับหัวแอปสีขาว |
| `background_color` | `#FFFFFF` | สีพื้นหน้า splash |
| `categories`, `dir` | `education, productivity`, `ltr` | |

ตรวจใน Chromium โดยเสิร์ฟ `dist/` พร้อม header ของ `vercel.json`: Chromium ไม่แจ้ง installability error และ CSP ไม่บล็อก manifest เทสต์เดิมผ่านทั้งหมด (share-in, shortcuts, offline, instant-load) คำเตือนเรื่อง `enctype` ของ share_target มีมาตั้งแต่ก่อนแก้และไม่ร้ายแรง เพราะ share_target ใช้ GET

## 2. Digital Asset Links

- ไฟล์ `.well-known/assetlinks.json` ใน repo จะถูก `scripts/build-site.sh` คัดลอกไปที่ `dist/.well-known/` เสิร์ฟที่ `https://www.sabaii.app/.well-known/assetlinks.json` (**ต้องเป็น www** เพราะ `sabaii.app` เด้งไป www ด้วย 308 และ Google ไม่ตามการเด้งตอนยืนยันโดเมน)
- `vercel.json` ตั้ง `Content-Type: application/json` และ cache 5 นาที ไฟล์มีนามสกุล `.json` จึงไม่โดน `trailingSlash` redirect (ไฟล์ manifest ก็ใช้แบบเดียวกันอยู่)
- **package name: `app.sabaii`** (เจ้าของเลือกเมื่อ 6 ธ.ค. 2569 แทน `app.sabaii.twa` ที่ Bubblewrap เสนอ) ต้องตรงกับใน Bubblewrap และ**เปลี่ยนไม่ได้หลังอัปโหลดขึ้น Play ครั้งแรก** ตอน `bubblewrap init` ต้องแก้ช่อง Package ID เอง เพราะค่าเริ่มต้นจะเป็น `app.sabaii.twa`
- SHA-256 ที่ต้องใส่:
  1. Play Console › Setup › App integrity › **App signing key certificate** (ตัวนี้ต้องมี เพราะเป็นกุญแจที่ใช้เซ็น APK ที่ผู้ใช้ดาวน์โหลด)
  2. **Upload key certificate** (ใส่ด้วยถ้าจะติดตั้ง APK ที่ build เองลงเครื่องเพื่อทดสอบ)

  ใส่ได้หลายค่าใน `sha256_cert_fingerprints` รูปแบบ `AA:BB:…` ตัวพิมพ์ใหญ่
- หลัง deploy ให้ตรวจด้วย:
  `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://www.sabaii.app&relation=delegate_permission/common.handle_all_urls`

### สร้างแอปด้วย Bubblewrap
ใช้ `android/twa-manifest.json` ที่ตั้งค่าไว้แล้ว ทำตาม `android/README.md` ไม่ต้องรัน `init` เอง (ถ้ารัน `init` เอง ค่าเริ่มต้นจะได้ package ผิด)
ค่าที่ตั้งไว้: Package ID `app.sabaii` · โดเมน `www.sabaii.app` · ชื่อ `SABAii` · `standalone` · **Notification delegation: เปิด** (Android 13 ขึ้นไปต้องขอสิทธิ์แจ้งเตือน และต้องเปิดตัวนี้ Web Push ถึงเด้งเป็นการแจ้งเตือนของแอป SABAii) · สีแถบสถานะและแถบนำทาง `#FFFFFF`
ได้ `app-release-bundle.aab` สำหรับอัปโหลด และควรเปิด Play App Signing

## 3. ข้อความร้านค้า

### ชื่อแอป (ไม่เกิน 30 ตัวอักษร)
- TH: **SABAii – จดงาน ไม่พลาดส่ง** (25)
- EN: **SABAii: Homework & Due Dates** (28)

### คำอธิบายสั้น (ไม่เกิน 80)
- TH: ถ่ายรูปกระดาน พูด หรือพิมพ์ ก็เพิ่มงานได้ เห็นชัดว่าต้องทำอะไร ไม่พลาดกำหนดส่ง (78)
- EN: Snap the board, speak or type to add homework. Know what is due—never miss it. (78)

### คำอธิบายยาว — ภาษาไทย
```
SABAii ช่วยให้จดงานที่ครูสั่งได้ในไม่กี่วินาที แล้วบอกว่าวันนี้ต้องทำอะไรก่อน จะได้ไม่ลืมส่งอีก

เพิ่มงานได้ 3 แบบ
• ถ่ายรูป: ถ่ายกระดาน ใบงาน หรือสมุดเพื่อนเก็บไว้กับงาน
• พูด: พูดเองทีละงาน หรือเปิดโหมด "ครูกำลังสั่งงาน" ให้ฟังท้ายคาบ แล้วแยกเป็นงานให้
• พิมพ์: พิมพ์ภาษาพูดได้เลย เช่น "การบ้านคณิต ส่งวันศุกร์" แอปอ่านวิชาและวันส่งให้

รู้ว่าต้องทำอะไร
• หน้าแรกบอกงานที่ใกล้ส่งที่สุดก่อน
• แจ้งเตือนก่อนถึงกำหนด ตั้งเวลาเตือนเองได้
• งานแต่ละชิ้นมีหน้าโน้ตของตัวเอง เก็บรูป ข้อความ และสมุดจดที่เขียนด้วยนิ้วหรือปากกาได้

เรียนกับเพื่อนในห้อง
• สร้างห้องให้เพื่อนเข้าด้วยรหัส แล้วใช้กระดานงานของห้องร่วมกัน
• ถามการบ้านใต้งานนั้นเลย แล้วเลือกคำตอบที่ใช้ได้
• แชร์โน้ตให้เพื่อน และเก็บโน้ตดี ๆ ของเพื่อนไว้อ่าน

ใช้ง่ายแม้มือไม่ว่าง
• โหมดโบกมือ: เปลี่ยนหน้าโน้ตได้ด้วยการโบกมือหน้ากล้อง ภาพประมวลผลในเครื่อง ไม่บันทึก ไม่ส่งออก
• ใช้ได้แม้ไม่มีเน็ต แล้วซิงก์เมื่อกลับมาออนไลน์
• เข้าสู่ระบบด้วย Google, Facebook, Apple หรืออีเมล งานตามไปทุกเครื่อง

ความเป็นส่วนตัว
ไม่มีโฆษณา ไม่ขายข้อมูล ไม่มีตัวติดตาม ลบบัญชีและข้อมูลได้เองในแอป
นโยบาย: https://sabaii.app/privacy/
```

### Full description — English
```
SABAii lets you capture homework in seconds and shows what to do first, so you stop missing due dates.

Three ways to add homework
• Snap it: photograph the board, a worksheet or a friend's notes and keep it with the task.
• Say it: speak one task at a time, or turn on "Teacher is assigning" to listen at the end of class and split it into tasks.
• Type it: write naturally, like "math homework due Friday", and SABAii picks out the subject and the due date.

Know what is next
• Home shows the most urgent work first.
• Reminders before things are due, at a time you choose.
• Every task has its own note page for photos, text and handwritten notes.

Study with your class
• Create a room, invite classmates with a code and share one homework board.
• Ask questions right under a task and mark the best answer.
• Share notes with friends and save great notes from others.

Hands busy? Still works
• Wave mode: flip note pages by waving at the camera. Video is processed on your device and never saved or uploaded.
• Works offline and syncs when you are back online.
• Sign in with Google, Facebook, Apple or email; your work follows you to any device.

Privacy
No ads, no data selling, no trackers. Delete your account and data any time in the app.
Policy: https://sabaii.app/privacy/
```

ข้อมูลอื่นในหน้าร้าน: หมวด **Education** · อีเมลติดต่อ brutalprojectee@gmail.com · เว็บไซต์ https://sabaii.app · นโยบาย https://sabaii.app/privacy/

## 4. ภาพที่ต้องเตรียม

**ถ่ายใหม่ทั้งชุด 29 ธ.ค. 2569 (0.99.103 หน้าตาปัจจุบัน ไม่มีแชทห้อง):** `docs/play-store/th/` และ `docs/play-store/en/` (1080×1920 อย่างละ 8 ภาพ) + `docs/play-store/feature-graphic.jpg` (1024×500) · ทำใหม่ได้ด้วย `node scripts/play-shots.cjs <raw>` แล้ว `node scripts/play-compose.cjs <raw> docs/play-store` (ได้ PNG แปลงเป็น JPG เอง) · ข้อมูลตัวอย่าง บัญชีปลอม ไม่มีหน้าคนจริง

| ภาพ | ขนาด | จำนวน |
|---|---|---|
| ไอคอนแอป | 512×512 PNG ไม่เกิน 1 MB (ใช้ `icon-512.png` ได้เลย Play จะตัดมุมโค้งให้เอง) | 1 |
| Feature graphic | 1024×500 JPG/PNG ไม่โปร่งใส | 1 (บังคับ) |
| ภาพหน้าจอโทรศัพท์ | 9:16 แนะนำ 1080×1920 PNG/JPG | อย่างน้อย 2 ภาพ แนะนำ 8 (ต้องมีอย่างน้อย 4 ภาพที่กว้าง 1080 ขึ้นไป ถึงจะได้ขึ้นในหน้าแนะนำ) |
| ภาพหน้าจอแท็บเล็ต 7" / 10" | ไม่บังคับ | ข้ามได้ |

ภาพหน้าจอที่ควรมี (ใส่หัวข้อสั้น ๆ บนภาพทั้ง TH และ EN ใช้ข้อมูลตัวอย่าง ห้ามมีชื่อหรือรูปของคนจริง):
1. **หน้าแรก**: งานใกล้ส่ง + การ์ดวิชา — "รู้ทันทีว่าต้องทำอะไรก่อน"
2. **ถ่ายรูปกระดาน**: กล้องในแอปกำลังถ่ายกระดาน — "ถ่ายกระดาน = จดงานเสร็จ"
3. **พูดเพิ่มงาน**: โหมดครูกำลังสั่งงาน กำลังแยกออกมาเป็นหลายงาน — "ฟังครูสั่ง แยกงานให้เอง"
4. **พิมพ์ภาษาพูด**: "รายงานไทย ส่งพฤหัสหน้า" แอปจับวิชาและวันส่งได้ — "พิมพ์เหมือนแชทเพื่อน"
5. **หน้าโน้ตงาน**: รูปกระดาน + สมุดจดลายมือ — "ทุกงานมีโน้ตของตัวเอง"
6. **ห้อง**: กระดานงานของห้อง — "ทั้งห้องเห็นงานเดียวกัน"
7. **คำตอบใต้งาน**: มีคำถามและคำตอบที่ใช้ได้ — "ถามการบ้านใต้งานนั้นเลย" (0.99.103 ลบแชทห้อง ภาพเดิม `07-chat.jpg` ห้ามใช้แล้ว)
8. **การแจ้งเตือน**: การแจ้งเตือนบนหน้าจอล็อก + หน้าตั้งค่า — "เตือนก่อนถึงวันส่ง"

ถ่ายภาพหน้าจอที่ 360×640 แบบ deviceScaleFactor 3 จะได้ 1080×1920 พอดี ระวังภาพจากมือถือจอยาว 20:9 เพราะ Play รับเฉพาะภาพที่ด้านยาวไม่เกิน 2 เท่าของด้านสั้น และต้องไม่มีแถบ URL ติดมาในภาพ

## 5. Data safety

ส่วนที่หนึ่ง (Data collection and security)
- เก็บหรือแชร์ข้อมูลประเภทที่ต้องประกาศไหม → **ใช่**
- ข้อมูลทั้งหมดเข้ารหัสระหว่างส่งไหม → **ใช่** (HTTPS/WSS ไป Supabase และ Vercel เท่านั้น)
- มีวิธีให้ผู้ใช้ขอลบข้อมูลไหม → **ใช่** ในแอป (ฉัน › บัญชี › ลบบัญชี) และ URL `https://sabaii.app/data-deletion/` (ต้องแก้ข้อ 0.4 ให้เสร็จก่อน)
- แชร์ข้อมูลให้บุคคลที่สามไหม → **ไม่** (Supabase และ Vercel เป็นผู้ให้บริการที่ทำงานแทนเรา ซึ่ง Play ไม่นับว่าเป็นการแชร์)

ส่วนที่สอง: ข้อมูลที่เก็บ

| ประเภทใน Play | ของจริงในแอป | บังคับ/เลือกได้ | วัตถุประสงค์ |
|---|---|---|---|
| Personal info › **Name** | `profiles.display_name` (จาก Google/Facebook/Apple หรือชื่อที่ตั้งเอง) | บังคับ | App functionality, Account management |
| Personal info › **Email address** | `profiles.email` / auth | บังคับ | Account management |
| Personal info › **User IDs** | รหัสบัญชี Supabase และรหัสบัญชีของ Google/Facebook/Apple | บังคับ | Account management, App functionality |
| Photos and videos › **Photos** | รูปที่แนบในงาน รูปในห้องและคำตอบใต้งาน และรูปโปรไฟล์จากผู้ให้บริการ login | เลือกได้ | App functionality |
| Messages › **Other in-app messages** | คำตอบใต้งานในห้อง (`room_messages` · รวมข้อความแชทห้องเก่าก่อน 0.99.103), reaction | เลือกได้ | App functionality |
| App activity › **Other user-generated content** | งาน วิชา โน้ต สมุดจด การ์ดห้อง โน้ตที่แชร์ คำตอบตอนเริ่มใช้ รายงานที่ส่ง (เหตุผล + รายละเอียด) | เลือกได้ | App functionality, Fraud prevention/security (รายงาน) |
| App activity › **App interactions** | `sign_in_count`, `last_seen_at`, `account_events` (เก็บ 180 วัน), สถิติรวมของผู้ดูแล, รายการคนที่บล็อก | บังคับ | Account management, Analytics, App functionality |
| App info and performance › **Crash logs** / **Diagnostics** | `client_errors` (ข้อความ error, รุ่นแอป, user agent · เก็บ 7 วัน) | บังคับ | Analytics (แก้บั๊ก) |
| Device or other IDs | endpoint และกุญแจ Web Push (`push_subs`) | เลือกได้ | App functionality (การแจ้งเตือน) |
| App activity › **Other user-generated content** | งานจาก Google Classroom ของคนที่กดเชื่อม (`items` id ขึ้นต้น `t_gc`) + อีเมลบัญชีที่เชื่อม (0.99.66) | เลือกได้ | App functionality |

ทุกประเภท: เก็บแบบ **ไม่ ephemeral** · ผู้ใช้ **ขอลบได้**

**ไม่ต้องประกาศ**
- Location: เก็บแค่เขตเวลา (`Asia/Bangkok`) ไม่นับเป็นข้อมูลตำแหน่ง
- Audio: ตั้งแต่ 0.99.103 แอป**ส่ง**เสียงช่วงที่พูดผ่านเซิร์ฟเวอร์ของเราไป Gemini เพื่อแปลงเป็นข้อความ เมื่อ Chrome แปลงเองไม่ได้ (ไม่เก็บไฟล์เสียง) → ต้องแก้แบบฟอร์ม Data safety: Audio › Voice or sound recordings = Collected, Processed ephemerally, App functionality, Optional
- Camera ในโหมดโบกมือ: ประมวลผลในเครื่อง ไม่ส่งออก
- Contacts, Financial info, Health, Web browsing, Advertising ID: ไม่มี (ไม่มีโฆษณาและไม่มี SDK วิเคราะห์ข้อมูล)

## 6. Content rating (แบบสอบถาม IARC)

- หมวด: **Reference, News, or Educational** (ถ้าระบบให้เลือก "Social" ก็ใช้ได้ แต่ Education ตรงกับแอปมากกว่า)
- ความรุนแรง เลือด เนื้อหาทางเพศ ภาษาหยาบ ยาเสพติด แอลกอฮอล์ การพนัน ความกลัว → **ไม่** ทุกข้อ
- **ผู้ใช้สื่อสารหรือแลกเปลี่ยนเนื้อหากันได้ไหม → ใช่** (คำตอบใต้งานในห้อง แชร์โน้ต รูป · ลบแชทห้องแล้วก็ยังต้องตอบ "ใช่")
- แชร์ตำแหน่งปัจจุบันของผู้ใช้ให้คนอื่นไหม → ไม่
- ซื้อของดิจิทัลในแอปไหม → ไม่
- มีเนื้อหาที่ไม่ได้กรองจากอินเทอร์เน็ตไหม → ไม่ (เฉพาะที่ผู้ใช้ในห้องเดียวกันโพสต์)

ผลที่น่าจะได้: **Everyone / PEGI 3 / IARC 3+** พร้อมป้าย **"Users Interact"**

### Child safety standards (App content)
แอปที่ผู้ใช้คุยกันได้ต้องประกาศมาตรฐานป้องกันการล่วงละเมิดเด็ก ให้ตอบดังนี้:
- URL มาตรฐานที่เผยแพร่: `https://sabaii.app/terms/` (ข้อ 2 ห้ามเนื้อหาล่วงละเมิดเด็กเด็ดขาด และข้อ 4 แจ้งเจ้าหน้าที่)
- มีวิธีให้ผู้ใช้รายงานในแอป: **มี** (รายงาน → "เนื้อหาทางเพศ หรือไม่เหมาะกับนักเรียน")
- ผู้ติดต่อเรื่องนี้: brutalprojectee@gmail.com

### กลุ่มเป้าหมาย (Target audience) — เรื่องที่เจ้าของต้องเลือก
แนะนำให้เลือก **13–15, 16–17, 18+** โดยไม่เลือกช่วงอายุต่ำกว่า 13 เพราะถ้าเลือก จะเข้าโปรแกรม Families ซึ่งมีข้อกำหนดเพิ่มเรื่องการคุยกันระหว่างผู้ใช้ การเข้าสู่ระบบด้วย Facebook และการรีวิว ถ้าต้องการให้เด็ก ป.ปลาย ใช้ ต้องวางแผนเรื่องนี้แยกต่างหาก

ข้อที่ต้องตอบเพิ่มใน App content: Ads → **ไม่มีโฆษณา** · Government app → ไม่ใช่ · Financial features → ไม่มี · Health → ไม่ใช่ · News → ไม่ใช่
