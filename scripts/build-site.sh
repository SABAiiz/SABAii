#!/bin/sh
# สร้างเว็บสำหรับขึ้น Vercel (ไม่ต้องติดตั้งอะไร ใช้แค่ cp):
#   dist/            = หน้าแนะนำ (landing.html → index.html)
#   dist/app/        = แอปทั้งตัว (service worker คุมเฉพาะ /app/ ไม่ยุ่งกับหน้าแนะนำ)
# ปุ่ม "ลองใช้เลย" ในหน้าแนะนำ → app/?from=landing → แบบสอบถามเริ่มที่ข้อ 1 ในแท็บเดิม
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/app dist/src
sed -e 's|<meta name="sabaii-app" content="[^"]*">|<meta name="sabaii-app" content="app/?from=landing">|' landing.html > dist/index.html
cp -R src/landing dist/src/landing
cp -R assets icon-192.png icon-512.png apple-touch-icon.png favicon.png dist/
cp index.html manifest.webmanifest sw.js icon-192.png icon-512.png icon-maskable-192.png icon-maskable-512.png apple-touch-icon.png favicon.png dist/app/
cp -R src assets dist/app/
rm -rf dist/app/src/landing
# 0.53.64 เปิดแอปเร็วขึ้น: modulepreload + CSS เล็กลง (scripts/optimize-app.mjs) · ไม่มี node / ล้ม = ใช้ไฟล์เดิม เว็บไม่พัง
if command -v node >/dev/null 2>&1; then node scripts/optimize-app.mjs dist/app || { echo 'optimize skipped'; cp index.html dist/app/index.html; cp src/styles/app.css dist/app/src/styles/app.css; }; fi
# ป้ายเวอร์ชันทดลองแสดงเฉพาะ Preview ของ branch alt
if [ "${VERCEL_ENV:-}" = preview ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = alt ]; then
  node --input-type=module <<'ALT_BADGE'
import { readFileSync, writeFileSync } from 'node:fs';

const index = 'dist/app/index.html';
const version = readFileSync('dist/app/src/main.js', 'utf8')
  .match(/^globalThis\.SABAII_VERSION\s*=\s*'([\w.-]+)'/m)?.[1];
if (!version) throw new Error('Could not read the SABAii version for the ALT badge');

const styles = `<style>
    #sabaii-alt {
      position: fixed;
      z-index: 1010;
      top: calc(env(safe-area-inset-top, 0px) + 3px);
      left: 50%;
      transform: translateX(-50%);
      padding: 2px 8px;
      border: 1px solid #D6E4FC;
      border-radius: 999px;
      background: #EFF5FF;
      color: #184582;
      font: 650 12px/1.35 Anuphan, system-ui, sans-serif;
      white-space: nowrap;
      pointer-events: none;
    }
    body:not(.note-mode, .sk-on, .ob-open) #page { top: 25px; }
    body:not(.note-mode, .sk-on, .ob-open) #sheet.full .grab { padding-top: calc(32px + env(safe-area-inset-top, 0px)); }
    body:not(.note-mode, .sk-on, .ob-open) #sheet.full .pane-home { top: calc(78px + env(safe-area-inset-top, 0px)); }
    #login { padding-top: max(34px, calc(env(safe-area-inset-top, 0px) + 28px)); }
    html:not(.gated) body:is(.note-mode, .sk-on, .ob-open) #sabaii-alt { display: none; }
  </style>`;

const html = readFileSync(index, 'utf8')
  .replace('<title>SABAii.com</title>', '<title>SABAii ALT</title>')
  .replace('</head>', `  ${styles}\n</head>`)
  .replace('<body>', `<body>\n  <div id="sabaii-alt">ALT · เก็บงานในเครื่อง · v${version}</div>`);
writeFileSync(index, html);
ALT_BADGE
fi
# 0.33 แอปเปิดจากชุดที่เก็บในเครื่อง (ไม่รอเน็ต) → ไฟล์ไหนเปลี่ยน ต้องให้ sw.js เปลี่ยนด้วย ไม่งั้นผู้ใช้ไม่ได้รุ่นใหม่
#   ต่อท้ายชื่อแคชด้วยลายนิ้วมือของไฟล์ทั้งชุด กันลืมขึ้นเลข CACHE
stamp=$(cd dist/app && find . -type f ! -name sw.js | LC_ALL=C sort | xargs cat | cksum | cut -d' ' -f1)
sed -i.bak "s|^const CACHE = '\([^']*\)';|const CACHE = '\1-$stamp';|" dist/app/sw.js && rm dist/app/sw.js.bak
cp -R care dist/care   # แบบสอบถาม "เสียงคนดูแล" (SPU AI Hackathon) → /care/
cp -R study dist/study   # แบบสอบถาม "เสียงนักเรียน" (SABAii) → /study/
cp -R privacy dist/privacy   # นโยบายความเป็นส่วนตัว → /privacy/ (ใส่ใน Meta/Google)
cp -R data-deletion dist/data-deletion   # วิธีลบบัญชี → /data-deletion/ (ใส่ใน Meta)
cp -R terms dist/terms   # ข้อตกลงการใช้งาน (กติกาห้อง/แชท) → /terms/ (Google Play: User Generated Content)
cp -R .well-known dist/.well-known   # Digital Asset Links → แอป Android (TWA) บน Google Play เปิดเต็มจอ ไม่มีแถบ URL
echo "built dist/ ($(find dist -type f | wc -l | tr -d ' ') files)"
