// ภาพสำหรับ Google Play (ขั้น 2: จัดหน้า) — ภาพหน้าจอ 1080×1920 (TH + EN) + Feature graphic 1024×500
//   node scripts/play-compose.cjs <โฟลเดอร์ภาพดิบจาก play-shots.cjs> <โฟลเดอร์ผลลัพธ์>
// พื้นขาว + ก้อนสีสายรุ้งของแบรนด์ (#6F7CF6 → #A07BF2 → #E58FB4 → #F2A97A) เป็นผืนเดียวยาวข้ามทั้ง 8 ใบ ปัดดูแล้วสีต่อกัน (เจ้าของเลือกสายรุ้งแทนสีทึบ 29 ธ.ค. 69) · หัวข้อจัดกลาง บรรทัดสองสีรุ้ง · หน้าโน้ตนำ การ์ดแชร์ตาม · ภาพในจอทั้งหมดถ่ายจากแอปจริง
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const RAW = process.argv[2], OUT = process.argv[3];
if (!RAW || !OUT) { console.error('ใช้: node scripts/play-compose.cjs <raw> <out>'); process.exit(1); }

// [ชื่อไฟล์, แบบจัดหน้า, ภาพดิบ, หัวข้อ TH, รอง TH, หัวข้อ EN, รอง EN]
const SHOTS = [
  ['note', 'one', ['note'], 'โน้ตของทุกงาน\nอยู่กับงานนั้นเลย', 'รูป ข้อความ และวันส่ง เปิดหน้าเดียวเจอ', 'Every task has\nits own notes', 'Photos, text and due date on one page'],
  ['share', 'cards', ['card-hand', 'card-pop', 'card-top'], 'แชร์งานให้เพื่อน\nเป็นการ์ดสวย ๆ', 'เลือกแบบ เปลี่ยนสี ใส่สติกเกอร์ได้', 'Share homework\nas a pretty card', 'Pick a style, a color and stickers'],
  ['sketch', 'one', ['sketch'], 'เขียน วาด สรุป\nในสมุดของวิชา', 'ปากกา ไฮไลต์ รูปทรง และสติกเกอร์', 'Write, draw and\nsum it all up', 'Pens, highlighters, shapes and stickers'],
  ['add', 'two', ['camera', 'listen'], 'ถ่ายกระดาน\nหรือให้ฟังครูสั่ง', 'จดทันก่อนหมดคาบ', 'Snap the board or\nlet it listen', 'Catch it all before the bell'],
  ['home', 'one', ['home'], 'เปิดมาก็รู้ว่า\nต้องทำอะไรก่อน', 'งานใกล้ส่งขึ้นก่อนเสมอ', 'Open it and know\nwhat to do first', 'The most urgent work is always on top'],
  ['room', 'one', ['room'], 'ทั้งห้อง\nเห็นงานเดียวกัน', 'ชวนเพื่อนเข้าห้องด้วยรหัส', 'One board for\nthe whole class', 'Invite classmates with a code'],
  ['chat', 'one', ['chat'], 'งงข้อไหน\nถามเพื่อนในห้อง', 'เลือกคำตอบที่ใช่ไว้ให้ทุกคนดู', 'Stuck? Ask\nyour classmates', 'Mark the best answer for everyone'],
  ['klang', 'one', ['klang-2'], 'โน้ตทุกวิชา\nหาเจอในที่เดียว', 'แยกตามวิชา เห็นวันส่งทุกงาน', 'All your notes\nin one place', 'Sorted by subject, with every due date'],
];
const b64 = f => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,` + fs.readFileSync(f).toString('base64');
const raw = n => b64(path.join(RAW, n + '.png'));
const F = f => b64(path.join(ROOT, 'assets/fonts', f)).replace('image/jpeg', 'font/woff2');
const FONTS = fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8').replace(/url\(\.\.\/\.\.\/assets\/fonts\/([^)]+)\)/g, (_, f) => `url(${F(f)})`);

const RAINBOW = 'linear-gradient(90deg,#5B6BF5 0%,#9A6CF0 36%,#DB5A90 70%,#E2743A 100%)';
// [สี, x, y, ขนาด, ความเข้ม] ในผืนกว้าง 8 × 1080
const BLOBS = Array.from({ length: 9 }, (_, i) => { const c = ['#6F7CF6', '#A07BF2', '#E58FB4', '#F2A97A'], x = i * 1080; return [
  [c[i % 4], x, 120, 1150, .78], [c[(i + 1) % 4], x + 480, 820, 900, .5], [c[(i + 2) % 4], x - 60, 1700, 1100, .72]]; }).flat();
const sky = i => `<div class="sky" style="left:${-i * 1080}px">${BLOBS.map(([c, x, y, z, o]) => `<i style="left:${x - z / 2}px;top:${y - z / 2}px;width:${z}px;height:${z}px;opacity:${o};background:radial-gradient(closest-side,${c},${c}b0 38%,${c}40 70%,${c}00)"></i>`).join('')}</div>`;
const head = t => { const [a, b] = t.split('\n'); return `${a}<br><span class="rb">${b}</span>`; };

const CSS = FONTS + `
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;font-family:Anuphan,sans-serif;position:relative;background:#fff;color:#0B1B4D}
.sky{position:absolute;top:0;width:8640px;height:1920px}.sky i{position:absolute}
.t{position:absolute;left:0;right:0;top:100px;text-align:center}
.rb{background:${RAINBOW};-webkit-background-clip:text;background-clip:text;color:transparent;padding:.12em .05em;margin:-.12em -.05em;-webkit-box-decoration-break:clone}
h1{font-size:118px;line-height:1.2;font-weight:700;letter-spacing:-2px}
h1.en{font-size:112px;letter-spacing:-3px;line-height:1.1}
p{margin-top:24px;font-size:44px;font-weight:500;color:#3D4770}
.scr{position:absolute;border-radius:76px;overflow:hidden;border:12px solid #fff;background:#fff;box-shadow:0 50px 110px -16px rgba(60,40,140,.42),0 0 0 2px rgba(11,27,77,.05)}
.scr img{display:block;width:100%;border-radius:62px}
.card{position:absolute;border-radius:34px;overflow:hidden;box-shadow:0 36px 80px -14px rgba(60,40,140,.5)}
.card img{display:block;width:100%}
`;
const scr = (n, css) => `<div class="scr" style="${css}"><img src="${raw(n)}"></div>`;
const card = (n, css) => `<div class="card" style="${css}"><img src="${raw(n)}"></div>`;
const LAYOUT = {
  one: ([a]) => scr(a, 'left:84px;width:912px;top:540px'),
  two: ([a, b]) => scr(a, 'left:-70px;width:640px;top:540px') + scr(b, 'left:430px;width:690px;top:760px'),
  cards: ([hand, pop, top]) => card(hand, 'left:590px;width:580px;top:560px;transform:rotate(6deg)') + card(top, 'left:480px;width:660px;top:1240px;transform:rotate(4deg)') + card(pop, 'left:70px;width:600px;top:590px;transform:rotate(-4deg)'),
};
function page([, layout, raws, th, thSub, en, enSub], lang, i) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${sky(i)}
  <div class="t"><h1 class="${lang}">${head(lang === 'en' ? en : th)}</h1><p>${lang === 'en' ? enSub : thSub}</p></div>${LAYOUT[layout](raws)}</body></html>`;
}

const FEATURE = () => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{width:1024px;height:500px}
.sky{zoom:.52;top:-120px}
.l{position:absolute;left:60px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;width:480px}
.logo{display:flex;align-items:center;gap:16px;font-size:46px;font-weight:700;letter-spacing:-1px}
.logo img{width:72px;height:72px;border-radius:18px}
h1{font-size:66px;line-height:1.18;margin-top:22px;white-space:nowrap}p{font-size:27px;margin-top:14px}
.scr{border-width:7px;border-radius:38px}.scr img{border-radius:31px}.card{border-radius:16px}
</style></head><body>
${sky(0)}<div class="l"><div class="logo"><img src="${b64(path.join(ROOT, 'icon-512.png'))}">SABAii</div><h1>จดงาน เก็บโน้ต<br><span class="rb">ไม่พลาดส่ง</span></h1><p>ถ่ายรูป พูด หรือพิมพ์ แล้วแชร์ให้เพื่อน</p></div>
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
      await pg.setContent(page(s, lang, i), { waitUntil: 'networkidle' });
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
