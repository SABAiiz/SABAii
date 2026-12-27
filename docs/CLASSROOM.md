# เปิดใช้ Google Classroom (0.99.66)

ทำครั้งเดียว ตามลำดับ · ห้ามส่ง Client secret ในแชทหรือใส่ใน repo ใส่ที่ Supabase อย่างเดียว

## 1. Google Cloud (console.cloud.google.com)

ใช้โปรเจกต์เดียวกับปุ่มเข้าสู่ระบบด้วย Google ได้ แต่แนะนำ**แยกโปรเจกต์** เพราะตอนรอตรวจ หน้าเตือนของ Google จะไม่ไปกระทบคนที่แค่เข้าสู่ระบบ

1. APIs & Services › Library › ค้น **Google Classroom API** › Enable
2. Google Auth Platform (OAuth consent screen)
   - Audience: **External**
   - Branding: ชื่อ SABAii · หน้าเว็บ `https://sabaii.app` · ความเป็นส่วนตัว `https://sabaii.app/privacy/` · ข้อตกลง `https://sabaii.app/terms/` · Authorized domain `sabaii.app`
   - Data access › Add scopes: `openid` · `email` · `.../auth/classroom.courses.readonly` · `.../auth/classroom.coursework.me.readonly`
   - Audience › **Publish app** (In production) — ถ้าค้างที่ Testing การเชื่อมจะหลุดทุก 7 วัน
3. Clients › Create client › **Web application**
   - Authorized redirect URIs ใส่ทั้งสองอัน: `https://www.sabaii.app/app/` และ `https://sabaii.app/app/`
   - ได้ Client ID กับ Client secret

## 2. Supabase (โปรเจกต์ sabaii)

1. Edge Functions › Secrets เพิ่ม `CLASSROOM_CLIENT_ID` และ `CLASSROOM_CLIENT_SECRET`
2. Deploy ฟังก์ชัน (ทั้งคู่ **ปิด Verify JWT** ตัวฟังก์ชันตรวจสิทธิ์เอง)

```bash
supabase functions deploy classroom --no-verify-jwt --project-ref mojdvfzalfemenpxsoub
```

```bash
supabase functions deploy push-reminders --no-verify-jwt --project-ref mojdvfzalfemenpxsoub
```

3. **ทำท้ายสุด** SQL Editor › วางทั้งไฟล์ `supabase/migrations/20261226_0037_classroom.sql` › Run (รันซ้ำได้)
   - รันเสร็จ ปุ่ม Classroom จะขึ้นในหน้าแรก คลัง และตั้งค่าของทุกคนทันที (ก่อนหน้านี้ไม่มีใครเห็น)

## 3. ลอง

เปิด `https://www.sabaii.app/app/#/classroom` › เชื่อม · ตอนยังไม่ผ่านการตรวจ Google ขึ้นหน้า "Google hasn't verified this app" กด Advanced › Go to SABAii

## 4. ขอตรวจจาก Google (ก่อนเปิดให้ทุกคน)

ยังไม่ตรวจ = เชื่อมได้รวมไม่เกิน 100 คน และเห็นหน้าเตือน · Google Auth Platform › Verification Center › ส่งพร้อมวิดีโอสั้นที่เห็นตั้งแต่กดเชื่อมจนงานเข้าแอป และเหตุผลของแต่ละสิทธิ์:

- `classroom.courses.readonly` — To list the student's active classes and match each class to a subject in the student's planner. The student can also choose which classes to link to a class group inside SABAii.
- `classroom.coursework.me.readonly` — To add the student's own assignments (title, due date, instructions) to their planner and mark them done after they turn them in. If the student explicitly links a class to a group in SABAii, the title, class name, instructions and due date of whole-class assignments are shown to that group's members. Submission status, attachments and individually assigned work are never shared. SABAii never edits or submits coursework.

## ผูกห้องกับ Classroom (0.99.81)

งานของวิชาที่ผูกไว้ขึ้นห้องเอง · ทำตามลำดับนี้ ไม่ทำ = แอปทำงานแบบเดิม ไม่มีใครเห็นปุ่มผูก:

1. ขึ้นหน้า `/privacy/` รุ่นใหม่ก่อน (กฎ Limited Use: ส่งข้อมูลต่อได้เฉพาะฟีเจอร์ที่ผู้ใช้เห็นชัดและยินยอม · เปลี่ยนวิธีใช้ = ให้ยอมรับนโยบายใหม่ก่อน → อยู่เหนือปุ่มผูก) · เคยส่งตรวจไปแล้ว = แจ้งการใช้ที่เพิ่มด้วย
2. deploy ฟังก์ชัน `classroom` ใหม่ (คำสั่งเดิมข้างบน) · รุ่นนี้จดว่างานไหนครูสั่งทั้งห้อง (`gc.all`) งานที่ไม่รู้ = ไม่ขึ้นห้อง
3. SQL Editor › วาง `supabase/migrations/20261227_0039_room_classroom.sql` › Run (รันซ้ำได้)

ใครผูกอะไรอยู่: `select r.name, l.name, l.created_at from private.room_classroom l join public.rooms r on r.id = l.room_id;`

## บัญชีโรงเรียน

นักเรียนอายุต่ำกว่า 18 ที่ใช้บัญชีโรงเรียน เชื่อมไม่ได้จนกว่าผู้ดูแลระบบของโรงเรียนอนุญาต: admin.google.com › Security › Access and data control › API controls › Manage app access › เพิ่มแอปด้วย Client ID › Trusted (หรือเลือกเฉพาะสิทธิ์ Classroom) · ในแอปมีปุ่มคัดลอกข้อความส่งให้ครู

## ดูว่าทำงานไหม

- คนที่เชื่อม: `select state, count(*), max(synced_at) from private.classroom_links group by 1;`
- `blocked` = โรงเรียน/Google ไม่ให้อ่าน · `revoked` = ต้องเชื่อมใหม่ · `retry` = ลองใหม่เอง (เว้นนานขึ้นเรื่อย ๆ ไม่เกิน 24 ชม.)
- เปลี่ยน Client secret = ทุกคนต้องเชื่อมใหม่ (กุญแจเข้ารหัสทำจาก secret นี้)
