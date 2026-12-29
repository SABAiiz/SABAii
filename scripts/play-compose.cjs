// ภาพสำหรับ Google Play (ขั้น 2: จัดหน้า) — ภาพหน้าจอ 1080×1920 (TH + EN) + Feature graphic 1024×500
//   node scripts/play-compose.cjs <โฟลเดอร์ภาพดิบจาก play-shots.cjs> <โฟลเดอร์ผลลัพธ์>
// แบบแรกที่เจ้าของเลือก (29 ธ.ค. 69): พื้นขาว + ก้อนสีพาสเทล หัวข้อจัดกลาง บรรทัดสองสีรุ้ง · ใบละเรื่องเดียว ดึงของสำคัญในจอออกมาขยาย (pop)
// เรื่องที่เล่า: งานมีโน้ตในตัว → จดทันตอนหมดคาบ → แชร์ → สรุปอ่านสอบ → รู้ว่าทำอะไรก่อน → ห้องช่วยเช็ก → ถามเพื่อน → หาเจอทั้งหมด
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const RAW = process.argv[2], OUT = process.argv[3];
if (!RAW || !OUT) { console.error('ใช้: node scripts/play-compose.cjs <raw> <out>'); process.exit(1); }

// [ชื่อไฟล์, หัวข้อ TH, รอง TH, หัวข้อ EN, รอง EN, สีก้อนหลัก]
const SHOTS = [
  ['note', 'การบ้านทุกงาน\nมีโน้ตในตัว', 'รูป โน้ต วันส่ง อยู่ครบในหน้าเดียว', 'Every task has\nits own notes', 'Photos, notes and due date on one page', '#6F7CF6'],
  ['listen', 'ครูสั่งเร็ว\nก็จดทัน', 'ให้แอปฟังท้ายคาบ แล้วแยกเป็นงานให้', 'Teacher talks fast?\nYou still get it all', 'It listens, then splits out each task', '#A07BF2'],
  ['share', 'ส่งงานให้เพื่อน\nเป็นการ์ดสวย ๆ', 'เลือกแบบ เปลี่ยนสี ใส่สติกเกอร์ได้', 'Share homework\nas a pretty card', 'Pick a style, a color and stickers', '#F2A97A'],
  ['sketch', 'สรุปเอง\nไว้อ่านก่อนสอบ', 'เขียน วาด ไฮไลต์ ในสมุดของแต่ละวิชา', 'Your own summary,\nready for the test', 'Write, draw and highlight by subject', '#E58FB4'],
  ['home', 'เปิดมาก็รู้\nว่าต้องทำอะไรก่อน', 'งานใกล้ส่งขึ้นก่อนเสมอ', 'Open it and know\nwhat to do first', 'The most urgent work is always on top', '#6F7CF6'],
  ['room', 'ทั้งห้องช่วยกันเช็ก\nงานที่ครูสั่ง', 'ชวนเพื่อนเข้าห้องด้วยรหัส', 'The whole class\nkeeps track together', 'Invite classmates with a code', '#A07BF2'],
  ['chat', 'ติดข้อไหน\nถามเพื่อนได้เลย', 'เลือกคำตอบที่ใช่ไว้ให้ทุกคนเห็น', 'Stuck on one?\nAsk your classmates', 'Mark the best answer for everyone', '#F2A97A'],
  ['klang', 'โน้ตทุกวิชา\nหาเจอในที่เดียว', 'รูปกระดานไม่จมอยู่ในแกลเลอรีแล้ว', 'All your notes\nin one place', 'No more digging through your camera roll', '#E58FB4'],
];
const b64 = f => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,` + fs.readFileSync(f).toString('base64');
const raw = n => b64(path.join(RAW, n + '.png'));
const F = f => b64(path.join(ROOT, 'assets/fonts', f)).replace('image/jpeg', 'font/woff2');
const FONTS = fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8').replace(/url\(\.\.\/\.\.\/assets\/fonts\/([^)]+)\)/g, (_, f) => `url(${F(f)})`);

const RAINBOW = 'linear-gradient(90deg,#5B6BF5 0%,#9A6CF0 36%,#DB5A90 70%,#E2743A 100%)';
const sky = c => `<i class="blob" style="width:1000px;height:1000px;left:-420px;top:-340px;background:${c}"></i><i class="blob" style="width:820px;height:820px;right:-380px;top:300px;background:#E58FB4;opacity:.36"></i><i class="blob" style="width:1000px;height:760px;left:-240px;bottom:-240px;background:#A07BF2;opacity:.36"></i>`;
const head = t => { const [a, b] = t.split('\n'); return `${a}<br><span class="rb">${b}</span>`; };

const CSS = FONTS + `
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;font-family:Anuphan,sans-serif;position:relative;background:#fff;color:#0B1B4D}
.blob{position:absolute;border-radius:50%;filter:blur(90px);opacity:.55}
.t{position:absolute;left:0;right:0;top:100px;text-align:center}
.rb{background:${RAINBOW};-webkit-background-clip:text;background-clip:text;color:transparent;padding:.12em .05em;margin:-.12em -.05em;-webkit-box-decoration-break:clone}
h1{font-size:112px;line-height:1.2;font-weight:700;letter-spacing:-2px}
h1.en{font-size:104px;letter-spacing:-3px;line-height:1.1}
p{margin-top:24px;font-size:44px;font-weight:500;color:#3D4770}
.scr{position:absolute;border-radius:60px;overflow:hidden;background:#fff;box-shadow:0 40px 100px rgba(40,30,110,.22),0 0 0 2px rgba(11,27,77,.06)}
.scr img{display:block;width:100%}
.pop{position:absolute;border-radius:52px;background:#fff;padding:14px;box-shadow:0 44px 90px -10px rgba(50,34,130,.42),0 0 0 2px rgba(11,27,77,.05)}
.pop div{border-radius:40px;overflow:hidden;position:relative}.pop img{position:absolute;max-width:none}
.card{position:absolute;border-radius:34px;overflow:hidden;box-shadow:0 36px 80px -14px rgba(50,34,130,.45)}
.card img{display:block;width:100%}
`;
const scr = (n, css) => `<div class="scr" style="${css}"><img src="${raw(n)}"></div>`;
const card = (n, css) => `<div class="card" style="${css}"><img src="${raw(n)}"></div>`;
/** ตัดส่วนหนึ่งของจอดิบ (พิกัดในภาพ 1170×2400) มาขยายเป็นการ์ดลอย กว้าง w px */
const pop = (n, [x, y, cw, ch], w, css) => { const k = w / cw; return `<div class="pop" style="${css}"><div style="width:${w}px;height:${ch * k}px"><img src="${raw(n)}" style="width:${1170 * k}px;left:${-x * k}px;top:${-y * k}px"></div></div>`; };
const PHONE = 'left:150px;width:780px;top:530px';
const LAYOUT = {
  note: () => scr('note', PHONE) + pop('note', [30, 1660, 1110, 440], 950, 'left:51px;top:1484px'),
  listen: () => scr('listen', PHONE) + pop('listen', [30, 1300, 1110, 460], 950, 'left:51px;top:1420px'),
  share: () => card('card-hand', 'left:590px;width:580px;top:560px;transform:rotate(6deg)') + card('card-top', 'left:480px;width:660px;top:1240px;transform:rotate(4deg)') + card('card-pop', 'left:70px;width:600px;top:590px;transform:rotate(-4deg)'),
  sketch: () => scr('sketch', 'left:110px;width:860px;top:530px') + pop('sketch', [45, 2180, 1080, 190], 960, 'left:46px;top:1640px'),
  home: () => scr('home', PHONE) + pop('home', [20, 1575, 1130, 510], 950, 'left:51px;top:1452px'),
  room: () => scr('room', PHONE) + pop('room', [45, 1392, 1082, 352], 950, 'left:51px;top:1442px'),
  chat: () => scr('chat', PHONE) + pop('chat', [20, 612, 960, 660], 950, 'left:51px;top:938px'),
  klang: () => scr('klang-2', 'left:90px;width:900px;top:530px'),
};
function page([name, th, thSub, en, enSub, tint], lang) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${sky(tint)}
  <div class="t"><h1 class="${lang}">${head(lang === 'en' ? en : th)}</h1><p>${lang === 'en' ? enSub : thSub}</p></div>${LAYOUT[name]()}</body></html>`;
}

const FEATURE = () => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{width:1024px;height:500px}
.blob{zoom:.55}
.l{position:absolute;left:60px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;width:480px}
.logo{display:flex;align-items:center;gap:16px;font-size:46px;font-weight:700;letter-spacing:-1px}
.logo img{width:72px;height:72px;border-radius:18px}
h1{font-size:66px;line-height:1.18;margin-top:22px;white-space:nowrap}p{font-size:27px;margin-top:14px}
.scr{border-radius:28px}.card{border-radius:16px}.pop{padding:6px;border-radius:24px}.pop div{border-radius:18px}
</style></head><body>
${sky('#6F7CF6')}<div class="l"><div class="logo"><img src="${b64(path.join(ROOT, 'icon-512.png'))}">SABAii</div><h1>จดงาน เก็บโน้ต<br><span class="rb">ไม่พลาดส่ง</span></h1><p>ถ่ายรูป พูด หรือพิมพ์ แล้วแชร์ให้เพื่อน</p></div>
${card('card-hand', 'left:760px;width:240px;top:120px;transform:rotate(8deg)')}${scr('note', 'left:570px;width:270px;top:40px')}${pop('note', [30, 1660, 1110, 440], 330, 'left:534px;top:345px')}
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
