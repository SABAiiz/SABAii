// ภาพสำหรับ Google Play (ขั้น 2: จัดหน้า) — ภาพหน้าจอ 1080×1920 (TH + EN) + Feature graphic 1024×500
//   node scripts/play-compose.cjs <โฟลเดอร์ภาพดิบจาก play-shots.cjs> <โฟลเดอร์ผลลัพธ์>
// พื้นสีเต็มใบ ใบละสี · หัวข้อชิดซ้าย · หน้าโน้ตนำ การ์ดแชร์ตาม · ภาพในจอทั้งหมดถ่ายจากแอปจริง
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const RAW = process.argv[2], OUT = process.argv[3];
if (!RAW || !OUT) { console.error('ใช้: node scripts/play-compose.cjs <raw> <out>'); process.exit(1); }

// [ชื่อไฟล์, แบบจัดหน้า, ภาพดิบ, หัวข้อ TH, รอง TH, หัวข้อ EN, รอง EN, สีพื้น, สีตัวหนังสือ]
const INK = '#0B1B4D';
const SHOTS = [
  ['note', 'one', ['note'], 'โน้ตของทุกงาน\nอยู่กับงานนั้นเลย', 'รูป ข้อความ และวันส่ง เปิดหน้าเดียวเจอ', 'Every task has\nits own notes', 'Photos, text and due date on one page', '#0A5CE0', '#fff'],
  ['share', 'cards', ['card-hand', 'card-pop', 'card-top'], 'แชร์งานให้เพื่อน\nเป็นการ์ดสวย ๆ', 'เลือกแบบ เปลี่ยนสี ใส่สติกเกอร์ได้', 'Share homework\nas a pretty card', 'Pick a style, a color and stickers', '#FFCF45', INK],
  ['sketch', 'one', ['sketch'], 'เขียน วาด สรุป\nในสมุดของวิชา', 'ปากกา ไฮไลต์ รูปทรง และสติกเกอร์', 'Write, draw and\nsum it all up', 'Pens, highlighters, shapes and stickers', '#D9CCFF', INK],
  ['add', 'two', ['camera', 'listen'], 'ถ่ายกระดาน\nหรือให้ฟังครูสั่ง', 'จดทันก่อนหมดคาบ', 'Snap the board or\nlet it listen', 'Catch it all before the bell', '#0B7A4B', '#fff'],
  ['home', 'one', ['home'], 'เปิดมาก็รู้ว่า\nต้องทำอะไรก่อน', 'งานใกล้ส่งขึ้นก่อนเสมอ', 'Open it and know\nwhat to do first', 'The most urgent work is always on top', '#BDEBD2', INK],
  ['room', 'one', ['room'], 'ทั้งห้อง\nเห็นงานเดียวกัน', 'ชวนเพื่อนเข้าห้องด้วยรหัส', 'One board for\nthe whole class', 'Invite classmates with a code', '#FFC3D3', INK],
  ['chat', 'one', ['chat'], 'งงข้อไหน\nถามเพื่อนในห้อง', 'เลือกคำตอบที่ใช่ไว้ให้ทุกคนดู', 'Stuck? Ask\nyour classmates', 'Mark the best answer for everyone', '#FFD0AE', INK],
  ['klang', 'one', ['klang-2'], 'โน้ตทุกวิชา\nหาเจอในที่เดียว', 'แยกตามวิชา เห็นวันส่งทุกงาน', 'All your notes\nin one place', 'Sorted by subject, with every due date', '#0A5CE0', '#fff'],
];
const b64 = f => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,` + fs.readFileSync(f).toString('base64');
const raw = n => b64(path.join(RAW, n + '.png'));
const F = f => b64(path.join(ROOT, 'assets/fonts', f)).replace('image/jpeg', 'font/woff2');
const FONTS = fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8').replace(/url\(\.\.\/\.\.\/assets\/fonts\/([^)]+)\)/g, (_, f) => `url(${F(f)})`);

const CSS = FONTS + `
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;font-family:Anuphan,sans-serif;position:relative}
.t{position:absolute;left:84px;right:60px;top:104px}
h1{font-size:118px;line-height:1.2;font-weight:700;letter-spacing:-2px;white-space:pre-line}
h1.en{font-size:112px;letter-spacing:-3px;line-height:1.1}
p{margin-top:24px;font-size:44px;font-weight:500;opacity:.82}
.scr{position:absolute;border-radius:76px;overflow:hidden;border:14px solid #0A1230;background:#0A1230;box-shadow:0 50px 90px -20px rgba(6,14,48,.45)}
.scr img{display:block;width:100%;border-radius:62px}
.card{position:absolute;border-radius:34px;overflow:hidden;box-shadow:0 36px 70px -16px rgba(60,34,0,.5)}
.card img{display:block;width:100%}
`;
const scr = (n, css) => `<div class="scr" style="${css}"><img src="${raw(n)}"></div>`;
const card = (n, css) => `<div class="card" style="${css}"><img src="${raw(n)}"></div>`;
const LAYOUT = {
  one: ([a]) => scr(a, 'left:84px;width:912px;top:540px'),
  two: ([a, b]) => scr(a, 'left:-70px;width:640px;top:540px') + scr(b, 'left:430px;width:690px;top:760px'),
  cards: ([hand, pop, top]) => card(hand, 'left:590px;width:580px;top:560px;transform:rotate(6deg)') + card(top, 'left:480px;width:660px;top:1240px;transform:rotate(4deg)') + card(pop, 'left:70px;width:600px;top:590px;transform:rotate(-4deg)'),
};
function page([, layout, raws, th, thSub, en, enSub, bg, fg], lang) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body style="background:${bg};color:${fg}">
  <div class="t"><h1 class="${lang}">${lang === 'en' ? en : th}</h1><p>${lang === 'en' ? enSub : thSub}</p></div>${LAYOUT[layout](raws)}</body></html>`;
}

const FEATURE = () => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{width:1024px;height:500px;background:#0A5CE0;color:#fff}
.l{position:absolute;left:60px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;width:480px}
.logo{display:flex;align-items:center;gap:16px;font-size:46px;font-weight:700;letter-spacing:-1px}
.logo img{width:72px;height:72px;border-radius:18px}
h1{font-size:66px;line-height:1.18;margin-top:22px}p{font-size:27px;margin-top:14px}
.scr{border-width:7px;border-radius:38px}.scr img{border-radius:31px}.card{border-radius:16px}
</style></head><body>
<div class="l"><div class="logo"><img src="${b64(path.join(ROOT, 'icon-512.png'))}">SABAii</div><h1>จดงาน เก็บโน้ต
ไม่พลาดส่ง</h1><p>ถ่ายรูป พูด หรือพิมพ์ แล้วแชร์ให้เพื่อน</p></div>
${card('card-hand', 'left:760px;width:240px;top:120px;transform:rotate(8deg)')}${scr('note', 'left:560px;width:262px;top:44px')}
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  for (const l of ['th', 'en']) fs.rmSync(path.join(OUT, l), { recursive: true, force: true });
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
  await pg.setContent(FEATURE(), { waitUntil: 'networkidle' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(OUT, 'feature-graphic.png') });
  await browser.close();
})();
