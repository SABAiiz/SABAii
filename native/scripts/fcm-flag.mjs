// มี native/android/app/google-services.json (จาก Firebase) → ใส่ fcm.json ในไฟล์แอป = เปิดการแจ้งเตือนในแอป (src/native.js)
//   ไม่มี = ไม่ใส่ · แอปไม่เรียก Firebase (ไม่มีไฟล์นี้แล้วเรียก = แอปเด้งปิด)
import { existsSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const flag = join(here, '..', '..', 'dist', 'app', 'fcm.json');
if (existsSync(join(here, '..', 'android', 'app', 'google-services.json'))) { writeFileSync(flag, '{"on":true}\n'); console.log('FCM: เปิด (พบ google-services.json)'); }
else { rmSync(flag, { force: true }); console.log('FCM: ปิด (ยังไม่มี native/android/app/google-services.json)'); }
