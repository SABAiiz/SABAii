// ใส่วิดเจ็ต SABAii ลงในโปรเจกต์ Android ที่ Bubblewrap สร้าง (รันหลัง `bubblewrap update` ทุกครั้ง · รันซ้ำได้)
//   node widget/apply.mjs            (จากโฟลเดอร์ android/)
//   คัดลอก widget/java → app/src/main/java/app/sabaii/ · widget/res → app/src/main/res/
//   ใส่ receiver/service/activity จาก widget/manifest-snippet.xml ก่อน </application> · เพิ่มสิทธิ์ที่ต้องใช้
import { cpSync, existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const main = join(root, 'app/src/main');
const manifestPath = join(main, 'AndroidManifest.xml');
if (!existsSync(manifestPath)) {
  console.error('ไม่พบ app/src/main/AndroidManifest.xml — รัน `npx @bubblewrap/cli update --skipVersionUpgrade` ในโฟลเดอร์ android/ ก่อน');
  process.exit(1);
}

const javaDir = join(main, 'java/app/sabaii');
mkdirSync(javaDir, { recursive: true });
for (const f of readdirSync(join(here, 'java'))) cpSync(join(here, 'java', f), join(javaDir, f));
cpSync(join(here, 'res'), join(main, 'res'), { recursive: true });
if (!existsSync(join(javaDir, 'LauncherActivity.java'))) console.warn('คำเตือน: ไม่พบ LauncherActivity.java — Links.java เปิดแอปผ่าน app.sabaii.LauncherActivity');

let m = readFileSync(manifestPath, 'utf8');
m = m.replace(/\n?\s*<!-- SABAii widget: start[\s\S]*?<!-- SABAii widget: end -->/, '');
const snippet = readFileSync(join(here, 'manifest-snippet.xml'), 'utf8').trimEnd();
if (!m.includes('</application>')) { console.error('AndroidManifest.xml ไม่มี </application>'); process.exit(1); }
m = m.replace('</application>', `${snippet}\n    </application>`);
for (const p of ['android.permission.INTERNET', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.POST_NOTIFICATIONS']) {
  if (!m.includes(`"${p}"`)) m = m.replace(/(<manifest[^>]*>)/, `$1\n    <uses-permission android:name="${p}" />`);
}
writeFileSync(manifestPath, m);
console.log('ใส่วิดเจ็ต SABAii แล้ว: ใกล้ส่ง (4×2) · จดงาน (2×2) · แถบจดงานบนจอล็อก · ปุ่ม "จดงาน" ในแผงตั้งค่าด่วน');
