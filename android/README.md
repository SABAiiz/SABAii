# แอป Android (TWA) ของ SABAii

ไฟล์ `twa-manifest.json` ตั้งค่าครบแล้ว (ตรวจด้วย `@bubblewrap/core` 1.28.1 และสร้างโปรเจกต์ได้ปกติ):
package `app.sabaii` · โดเมน **`www.sabaii.app`** (`sabaii.app` เด้งไป www ด้วย 308 ถ้าใช้โดเมนที่ไม่มี www แอปจะยืนยันโดเมนไม่ผ่าน) · เปิด `/app/#home` · แจ้งเตือนผ่านแอป (notification delegation) · ปุ่มลัด 4 อัน · รับแชร์จากแอปอื่น

## สร้างไฟล์ .aab (บนคอมที่มี Node 18 ขึ้นไป)
```bash
cd android
```
สร้างกุญแจอัปโหลด ทำครั้งเดียวเท่านั้น ตั้งรหัสผ่านแล้วจดเก็บไว้ ถ้ากุญแจหรือรหัสหาย จะอัปเดตแอปไม่ได้จนกว่าจะขอ Google รีเซ็ต
```bash
keytool -genkeypair -v -keystore android.keystore -alias sabaii -keyalg RSA -keysize 2048 -validity 10000
```
สร้างโปรเจกต์ Android จากไฟล์ตั้งค่า (ครั้งแรก Bubblewrap จะถามว่าจะให้ติดตั้ง JDK และ Android SDK ให้ไหม ตอบ Yes)
```bash
npx @bubblewrap/cli update --skipVersionUpgrade
```
ใส่วิดเจ็ต (ใกล้ส่ง · จดงาน · แถบจดงานบนจอล็อก · ปุ่มแผงตั้งค่าด่วน) ลงในโปรเจกต์ที่เพิ่งสร้าง: ต้องรันหลัง `update` ทุกครั้ง เพราะ `update` สร้างโปรเจกต์ใหม่ทับ
```bash
node widget/apply.mjs
```
```bash
npx @bubblewrap/cli build
```
ได้ `app-release-bundle.aab` สำหรับอัปโหลดขึ้น Play Console

**ห้าม commit** `android.keystore` และไฟล์ที่สร้างขึ้น (`.gitignore` กันไว้แล้ว) เก็บกุญแจสำรองไว้นอกเครื่องอีกที่หนึ่ง

## วิดเจ็ต (`widget/`)
โค้ด native ทั้งหมดอยู่ใน `widget/` (Java · layout · manifest-snippet.xml) แก้ที่นี่ ไม่แก้ใน `app/` ที่สร้างขึ้น
- ต้องใช้ฟังก์ชันหลังบ้าน `supabase/migrations/20261216_0029_widget.sql` (ใช้กับฐานข้อมูลจริงก่อนปล่อยแอป)
- เชื่อม: แตะวิดเจ็ต → `LinkActivity` สุ่มรหัสครั้งเดียว → แอปเปิด `#/widget-link?n=…` → กด "เชื่อมวิดเจ็ตกับบัญชีนี้" → กลับมาที่ `sabaii-widget://link`
- ลองบนเครื่องจริงก่อนส่ง Play: `./gradlew assembleDebug` แล้วลง `app/build/outputs/apk/debug/app-debug.apk` ผ่าน USB (`adb install`)

## อัปเดตรุ่นถัดไป
เนื้อหาแอปอัปเดตผ่านเว็บเอง ไม่ต้องส่ง Play ใหม่ ส่งใหม่เฉพาะตอนเปลี่ยนไอคอน ชื่อ สี ปุ่มลัด หรือวิดเจ็ต (`widget/`): เพิ่ม `appVersionCode` ทีละ 1 แล้วรัน `update` กับ `build` อีกรอบ
