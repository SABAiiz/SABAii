#!/bin/sh
# สร้างเว็บสำหรับขึ้น Vercel (ไม่ต้องติดตั้งอะไร ใช้แค่ cp):
#   dist/            = หน้าแนะนำ (landing.html → index.html)
#   dist/app/        = แอปทั้งตัว (service worker คุมเฉพาะ /app/ ไม่ยุ่งกับหน้าแนะนำ)
# ปุ่ม "ลองใช้เลย" ในหน้าแนะนำ → app/?from=landing → แบบสอบถามเริ่มที่ข้อ 1 ในแท็บเดิม
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/app dist/src
sed -e 's|<meta name="sabaii-app" content="[^"]*">|<meta name="sabaii-app" content="app/?from=landing">|' -e 's|<link rel="manifest" href="manifest.webmanifest">|<link rel="manifest" href="app/manifest.webmanifest">|' landing.html > dist/index.html
cp -R src/landing dist/src/landing
cp -R assets icon-192.png icon-512.png apple-touch-icon.png favicon.png dist/
cp index.html manifest.webmanifest sw.js icon-192.png icon-512.png icon-maskable-192.png icon-maskable-512.png apple-touch-icon.png favicon.png dist/app/
cp -R src assets dist/app/
rm -rf dist/app/src/landing
cp -R hub dist/hub   # 0.99.52 หลังบ้านของนักพัฒนา → /hub/ (ไม่มีลิงก์จากแอป · สิทธิ์เช็กในฐานข้อมูล)
mkdir -p dist/src/data dist/src/styles && cp src/data/cloud.js dist/src/data/ && cp src/i18n.js dist/src/ && cp src/styles/fonts.css dist/src/styles/   # ที่ /hub/ เรียกใช้
# 0.53.64 เปิดแอปเร็วขึ้น: modulepreload + CSS เล็กลง (scripts/optimize-app.mjs) · ไม่มี node / ล้ม = ใช้ไฟล์เดิม เว็บไม่พัง
if command -v node >/dev/null 2>&1; then node scripts/optimize-app.mjs dist/app dist/hub/maps || { echo 'optimize skipped'; cp index.html dist/app/index.html; cp src/styles/app.css dist/app/src/styles/app.css; }; fi
# 0.33 แอปเปิดจากชุดที่เก็บในเครื่อง (ไม่รอเน็ต) → ไฟล์ไหนเปลี่ยน ต้องให้ sw.js เปลี่ยนด้วย ไม่งั้นผู้ใช้ไม่ได้รุ่นใหม่
#   ต่อท้ายชื่อแคชด้วยลายนิ้วมือของไฟล์ทั้งชุด กันลืมขึ้นเลข CACHE
# 0.70.4 ลายนิ้วมือรายไฟล์ใส่ใน HASHES ของ sw.js → รุ่นใหม่คัดลอกไฟล์ที่ไม่เปลี่ยนจากเครื่อง ไม่โหลดซ้ำ (ชื่อไฟล์ต้องไม่มี " | & \)
hashes=$(cd dist/app && find . -type f ! -name sw.js | LC_ALL=C sort | while IFS= read -r f; do
  case "$f" in *[\"\|\&\\]*) continue;; esac
  printf '"%s":"%s",' "$f" "$(cksum < "$f" | cut -d' ' -f1)"
done)
sed -i.bak "s|^const HASHES = {};|const HASHES = {${hashes%,}};|" dist/app/sw.js && rm dist/app/sw.js.bak
grep -q '^const HASHES = {"' dist/app/sw.js || echo 'sw hashes skipped (every update downloads all files)'
stamp=$(cd dist/app && find . -type f ! -name sw.js | LC_ALL=C sort | xargs cat | cksum | cut -d' ' -f1)
sed -i.bak "s|^const CACHE = '\([^']*\)';|const CACHE = '\1-$stamp';|" dist/app/sw.js && rm dist/app/sw.js.bak
cp -R care dist/care   # แบบสอบถาม "เสียงคนดูแล" (SPU AI Hackathon) → /care/
cp -R study dist/study   # แบบสอบถาม "เสียงนักเรียน" (SABAii) → /study/
cp -R privacy dist/privacy   # นโยบายความเป็นส่วนตัว → /privacy/ (ใส่ใน Meta/Google)
cp -R data-deletion dist/data-deletion   # วิธีลบบัญชี → /data-deletion/ (ใส่ใน Meta)
cp -R full dist/full   # หน้าเพิ่มไอคอนแบบเต็มจอบนไอโฟน → /full/
cp -R terms dist/terms   # ข้อตกลงการใช้งาน (กติกาห้อง/แชท) → /terms/ (Google Play: User Generated Content)
cp -R .well-known dist/.well-known   # Digital Asset Links → แอป Android (TWA) บน Google Play เปิดเต็มจอ ไม่มีแถบ URL
echo "built dist/ ($(find dist -type f | wc -l | tr -d ' ') files)"
