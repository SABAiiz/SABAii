// ภาพสำหรับ Google Play (ขั้น 2: จัดหน้า) — ภาพหน้าจอ 1080×1920 (TH + EN) + Feature graphic 1024×500
//   node scripts/play-compose.cjs <โฟลเดอร์ภาพดิบจาก play-shots.cjs> <โฟลเดอร์ผลลัพธ์>
// พื้นขาว + ก้อนสีพาสเทลสายรุ้งของแบรนด์ (#6F7CF6 → #A07BF2 → #E58FB4 → #F2A97A) · หัวข้อ Anuphan · จอแอปจริงขอบมน ไม่มีกรอบโทรศัพท์
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const RAW = process.argv[2], OUT = process.argv[3];
if (!RAW || !OUT) { console.error('ใช้: node scripts/play-compose.cjs <raw> <out>'); process.exit(1); }

// [ไฟล์ดิบ, หัวข้อ TH (คำใน [] = สีรุ้ง), รอง TH, หัวข้อ EN, รอง EN, สีก้อนหลัก]
const SHOTS = [
  ['note', 'ทุกการบ้าน\n[มีโน้ตในตัว]', 'รูป โน้ต และวันส่งอยู่หน้าเดียวกัน', 'Every task has\n[its own notes]', 'Photo, notes and due date on one page', '#E58FB4'],
  ['home', 'รู้ทันทีว่า\n[ต้องทำอะไรก่อน]', 'งานใกล้ส่งขึ้นก่อนเสมอ', 'Know what\n[to do first]', 'The most urgent work is always on top', '#6F7CF6'],
  ['camera', 'ถ่ายกระดาน\n[= จดงานเสร็จ]', 'รูปเก็บไว้กับงานให้เลย', 'Snap the board.\n[Done.]', 'The photo stays with the task', '#F2A97A'],
  ['listen', 'ฟังครูสั่ง\n[แยกงานให้เอง]', 'เปิดไว้ท้ายคาบ ได้ทีละหลายงาน', 'Listens to your teacher.\n[Splits the tasks.]', 'Turn it on at the end of class', '#A07BF2'],
  ['type', 'พิมพ์เหมือน\n[แชทเพื่อน]', 'อ่านวิชาและวันส่งให้เอง', 'Type it\n[like a text]', 'SABAii picks out subject and due date', '#6F7CF6'],
  ['klang-2', 'งานทุกชิ้น\n[ไม่หลุดสักงาน]', 'แยกตามวิชา เห็นวันส่งทุกงาน', 'Every task.\n[Nothing slips.]', 'Sorted by subject, with every due date', '#E58FB4'],
  ['room', 'ทั้งห้อง\n[เห็นงานเดียวกัน]', 'ชวนเพื่อนเข้าห้องด้วยรหัส', 'One board\n[for the whole class]', 'Invite classmates with a code', '#A07BF2'],
  ['chat', 'ถามการบ้าน\n[เพื่อนในห้อง]', 'เลือกคำตอบที่ใช่ได้', 'Ask your\n[classmates]', 'Mark the best answer', '#F2A97A'],
];
const RAINBOW = 'linear-gradient(90deg,#6F7CF6 0%,#A07BF2 38%,#E58FB4 70%,#F2A97A 100%)';
const b64 = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const head = t => t.split('\n').map(l => l.replace(/\[(.+?)\]/g, '<span class="rb">$1</span>')).join('<br>');

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Anuphan:wght@500;600;700&family=Inter:wght@600;800&display=block');
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;background:#fff;font-family:Anuphan,Inter,sans-serif;position:relative}
.blob{position:absolute;border-radius:50%;filter:blur(90px);opacity:.55}
.t{position:absolute;left:0;right:0;top:118px;text-align:center;color:#0B1B4D}
h1{font-size:96px;line-height:1.16;font-weight:700;letter-spacing:-1px}
h1.en{font-family:Inter,Anuphan,sans-serif;font-weight:800;font-size:86px;letter-spacing:-2.5px;line-height:1.1}
.rb{background:${RAINBOW};-webkit-background-clip:text;background-clip:text;color:transparent;padding:0 .04em}
p{margin-top:26px;font-size:40px;font-weight:500;color:#5B6480}
p.en{font-family:Inter,Anuphan,sans-serif;font-weight:600;font-size:36px}
.scr{position:absolute;left:50%;top:600px;width:860px;transform:translateX(-50%);border-radius:64px;overflow:hidden;
  box-shadow:0 40px 100px rgba(40,30,110,.20),0 0 0 2px rgba(11,27,77,.05)}
.scr img{display:block;width:100%}
`;
function page([raw, th, thSub, en, enSub, tint], lang) {
  const t = lang === 'en' ? en : th, sub = lang === 'en' ? enSub : thSub;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="blob" style="width:900px;height:900px;left:-380px;top:-300px;background:${tint}"></div>
  <div class="blob" style="width:760px;height:760px;right:-360px;top:260px;background:#E58FB4;opacity:.32"></div>
  <div class="blob" style="width:900px;height:700px;left:-200px;bottom:-200px;background:#A07BF2;opacity:.28"></div>
  <div class="t"><h1 class="${lang}">${head(t)}</h1><p class="${lang}">${sub}</p></div>
  <div class="scr"><img src="${b64(path.join(RAW, raw + '.png'))}"></div></body></html>`;
}

const FEATURE = (a, b) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{width:1024px;height:500px}
.blob{filter:blur(70px)}
.l{position:absolute;left:64px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:4px;width:480px}
.logo{display:flex;align-items:center;gap:14px}
.logo img{width:92px;height:92px;border-radius:22px;box-shadow:0 8px 24px rgba(40,30,110,.16)}
.logo b{font-family:Inter,sans-serif;font-size:62px;font-weight:800;letter-spacing:-2px;color:#0B1B4D}
h1{font-size:60px;line-height:1.15;margin-top:18px;color:#0B1B4D}
p{margin-top:14px;font-size:26px}
.ph{position:absolute;width:250px;border-radius:30px;overflow:hidden;box-shadow:0 24px 60px rgba(40,30,110,.22),0 0 0 1px rgba(11,27,77,.05)}
.ph img{display:block;width:100%}
</style></head><body>
<div class="blob" style="width:600px;height:600px;left:-260px;top:-260px;background:#6F7CF6"></div>
<div class="blob" style="width:520px;height:520px;right:-120px;top:-180px;background:#E58FB4;opacity:.45"></div>
<div class="blob" style="width:560px;height:420px;right:120px;bottom:-280px;background:#F2A97A;opacity:.45"></div>
<div class="l"><div class="logo"><img src="${b64(path.join(ROOT, 'icon-512.png'))}"><b>SABAii</b></div>
<h1>จดงาน <span class="rb">ไม่พลาดส่ง</span></h1><p>ถ่ายรูป · พูด · พิมพ์ ก็เพิ่มงานได้</p></div>
<div class="ph" style="left:560px;top:70px"><img src="${b64(path.join(RAW, a + '.png'))}"></div>
<div class="ph" style="left:740px;top:40px"><img src="${b64(path.join(RAW, b + '.png'))}"></div>
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  for (const lang of ['th', 'en']) {
    fs.mkdirSync(path.join(OUT, lang), { recursive: true });
    for (const [i, s] of SHOTS.entries()) {
      await pg.setViewportSize({ width: 1080, height: 1920 });
      await pg.setContent(page(s, lang), { waitUntil: 'networkidle' });
      await pg.evaluate(() => document.fonts.ready);
      const f = path.join(OUT, lang, `${String(i + 1).padStart(2, '0')}-${s[0]}.png`);
      await pg.screenshot({ path: f });
      console.log(f);
    }
  }
  await pg.setViewportSize({ width: 1024, height: 500 });
  await pg.setContent(FEATURE('home', 'room'), { waitUntil: 'networkidle' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(OUT, 'feature-graphic.png') });
  await browser.close();
})();
