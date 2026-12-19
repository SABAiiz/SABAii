# แอป Android แท้ของ SABAii (Capacitor)

ไฟล์แอปทั้งหมด (`dist/app`) อยู่ในตัวแอป เปิดด้วย WebView ของเครื่อง ไม่มีแถบ Chrome ไม่พึ่ง Digital Asset Links เปิดได้แม้ออฟไลน์
ต่างจากแผน TWA ใน `../android/` (แอปเปลือกที่เปิด www.sabaii.app ผ่าน Chrome) ใช้ทางใดทางหนึ่งเท่านั้น เพราะทั้งคู่ใช้ package `app.sabaii`

## เครื่องมือ (ติดตั้งครั้งเดียว)
- Node 24 ขึ้นไป
- JDK 21: `winget install Microsoft.OpenJDK.21`
- Android SDK: command-line tools ไว้ที่ `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest` แล้วรัน `sdkmanager --licenses` กับ `sdkmanager "platform-tools" "platforms;android-37" "build-tools;37.0.0"`
- ตั้ง `JAVA_HOME` (โฟลเดอร์ JDK) และ `ANDROID_HOME` (`%LOCALAPPDATA%\Android\Sdk`)

## สร้าง APK ทดสอบ
```sh
cd native
npm install
npm run apk
```
ได้ `native/android/app/build/outputs/apk/debug/app-debug.apk` ลงมือถือได้เลย (เปิด "ติดตั้งแอปที่ไม่รู้จัก")
`npm run apk` = สร้างเว็บใหม่ (`scripts/build-site.sh`) → คัดลอกเข้าแอป (`cap sync`) → build

**แก้โค้ดเว็บแล้วต้อง build แอปใหม่ทุกครั้ง** แอปแท้ไม่อัปเดตตามเว็บเอง ผู้ใช้ได้รุ่นใหม่เมื่อส่งแอปขึ้น Play รอบใหม่ (เพิ่ม `versionCode` ใน `android/app/build.gradle`)

## เจ้าของต้องทำ
1. **Supabase › Authentication › URL Configuration › Redirect URLs** เพิ่ม `app.sabaii://login`
   ถ้าไม่เพิ่ม: กดเข้าด้วย Google/Facebook ในแอปแล้วจะเด้งไปเว็บแทนที่จะกลับเข้าแอป (เข้าด้วยอีเมลใช้ได้ปกติ)
2. **กุญแจเซ็นแอปสำหรับ Play** (ทำเอง เก็บรหัสเอง ห้าม commit):
   `keytool -genkeypair -v -keystore sabaii-release.jks -alias sabaii -keyalg RSA -keysize 2048 -validity 10000`
   แล้ว build ตัวส่ง Play ด้วย `cd android && gradlew.bat bundleRelease` (ตั้งค่า signingConfigs ใน `app/build.gradle` หรือเซ็นผ่าน Android Studio)
3. ถ้าเคยตั้ง TWA ใน Play Console ด้วย `app.sabaii` ไว้แล้ว: แอปนี้ใช้ package เดียวกัน ส่งแทนได้เลย ไม่ต้องใช้ `assetlinks.json`

## เปิดการแจ้งเตือนในแอป (Firebase Cloud Messaging) — เจ้าของทำ 4 ขั้น
1. **สร้างโปรเจกต์ Firebase** ที่ console.firebase.google.com (ไม่ต้องเปิด Analytics) › Add app › Android › package `app.sabaii`
   ดาวน์โหลด `google-services.json` วางที่ `native/android/app/google-services.json`
2. **กุญแจให้เซิร์ฟเวอร์ส่งแจ้งเตือน:** Firebase › Project settings › Service accounts › Generate new private key (ได้ไฟล์ JSON)
   Supabase › Edge Functions › Secrets › เพิ่ม `FIREBASE_SERVICE_ACCOUNT` = เนื้อไฟล์ JSON ทั้งไฟล์
   **ไฟล์นี้เป็นความลับ** ห้าม commit ห้ามส่งในแชท ลบจากเครื่องหลังใส่ใน Supabase แล้ว
3. **ฐานข้อมูล:** รัน `supabase/migrations/20261213_0029_push_fcm.sql` (ต้องรัน 0028_hardening_followup ก่อน) แล้ว deploy `push-reminders` ใหม่
   ตรวจหลังรัน: `select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.push_subs'::regclass;`
   ต้องเห็น `push_subs_endpoint_check` ที่มี `fcm:` และไม่มีเงื่อนไขอื่นบังคับ `endpoint like 'https://%'` อีก (ถ้ามี = เครื่องแอปบันทึกไม่ได้)
4. **build แอปใหม่:** `npm run apk` จะขึ้น `FCM: เปิด` แล้วลงแอปใหม่ในมือถือ › ฉัน › การแจ้งเตือน › เปิดสวิตช์ › กด "ลองส่ง"

ยังไม่มี `google-services.json` = แอปซ่อนการแจ้งเตือนไว้ (Firebase ไม่ได้เริ่ม · ถ้าเรียกจะทำให้แอปเด้งปิด จึงกันไว้ด้วยไฟล์ `fcm.json` ที่ `scripts/fcm-flag.mjs` ใส่ให้เฉพาะตอนมีไฟล์)

วิธีทำงาน: เครื่องที่เปิดแจ้งเตือนในแอป = แถวใน `push_subs` ที่ `endpoint = 'fcm:<token>'` · แจ้งเตือนทุกแบบที่เว็บมี (เตือนงาน · งานใหม่ในห้อง · มอบงาน · แชท) ส่งถึงแอปด้วยโดยไม่ต้องแก้คำสั่งฐานข้อมูล · `push-reminders` เห็น `fcm:` แล้วส่งผ่าน FCM HTTP v1 แทน Web Push · แตะแจ้งเตือน = เปิดหน้าที่แจ้ง · เปิดแอปอยู่ = ขึ้นแถบในแอป

## ทำงานต่างจากเว็บอย่างไร (`src/native.js`)
| เรื่อง | ในแอปแท้ |
|---|---|
| เข้าด้วย Google / Facebook | Google ไม่ยอมให้เข้าสู่ระบบในตัวแอป → เปิดแผ่นเบราว์เซอร์ของระบบ (Custom Tab) แล้วเด้งกลับ `app.sabaii://login?code=…` แอปแลก code ด้วย PKCE เหมือนเว็บ |
| เข้าด้วยอีเมล | เหมือนเว็บ |
| การแจ้งเตือน | Firebase Cloud Messaging (`@capacitor/push-notifications`) แทน Web Push · ต้องทำ 4 ขั้นด้านบนก่อน |
| พูดเพิ่มงาน / ฟังครู | WebView ไม่มีตัวถอดเสียง → แอปขึ้นข้อความ "เครื่องนี้ใช้พูดไม่ได้" แบบเดียวกับเบราว์เซอร์ที่ไม่รองรับ · ต้องใช้ปลั๊กอินถอดเสียงถ้าจะเปิด |
| กล้อง / ไมค์ | ขอสิทธิ์ตอนใช้ครั้งแรก (CAMERA, RECORD_AUDIO ใน AndroidManifest) |
| service worker | ไม่ลงทะเบียน (ไฟล์อยู่ในแอปแล้ว) |
| ข้อตกลง · ความเป็นส่วนตัว · แบบสอบถาม | ไม่ได้อยู่ในตัวแอป → เปิดจาก www.sabaii.app ในแผ่นเบราว์เซอร์ |
| ปุ่มลัดบนไอคอน / รับแชร์จากแอปอื่น | ยังไม่มี (ของ PWA) |

## ไอคอน
`node native/scripts/icons.mjs` สร้างไอคอนและหน้าเปิดแอปใหม่จาก `icon-512.png` / `icon-maskable-512.png` (รันหลัง `npx cap add android` หรือเมื่อเปลี่ยนโลโก้)
