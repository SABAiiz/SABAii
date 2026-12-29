// ภาพสำหรับ Google Play (ขั้น 2: จัดหน้า) — ภาพหน้าจอ 1080×1920 (TH + EN) + Feature graphic 1024×500
//   node scripts/play-compose.cjs <โฟลเดอร์ภาพดิบจาก play-shots.cjs> <โฟลเดอร์ผลลัพธ์>
// แนวเดียวกับหน้าเว็บ (เจ้าของ: "หน้า preview ยังทำดีกว่านี้" 29 ธ.ค. 69): พื้นขาวหลังตัวหนังสือ สีพาสเทลอยู่หลังเครื่องเท่านั้น หัวข้อสีกรมเน้นฟ้าคำเดียว
// ใบละเครื่องเดียว ไม่มีอะไรทับจอ · ย่อเหลือ 180px แล้วยังต้องอ่านหัวข้อออก
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const RAW = process.argv[2], OUT = process.argv[3];
if (!RAW || !OUT) { console.error('ใช้: node scripts/play-compose.cjs <raw> <out>'); process.exit(1); }

// [ชื่อไฟล์, หัวข้อ TH (คำใน [] = ฟ้า), หัวข้อ EN, สีหลังเครื่อง]
const SHOTS = [
  ['note', 'ทุกการบ้าน\nมี[โน้ต]ในตัว', 'Every task has\nits own [notes]', '#C9D8FF'],
  ['listen', 'ครูสั่งเร็ว\nก็[จดทัน]', 'Catch what\nthe teacher [said]', '#DCCBFF'],
  ['share', '[แชร์]งานให้เพื่อน\nเป็นการ์ด', '[Share] homework\nas a card', '#FFE08A'],
  ['sketch', 'เขียน[สรุป]\nไว้อ่านก่อนสอบ', 'Write [summaries]\nfor the test', '#FFC9DA'],
  ['home', 'เปิดมาก็รู้\nต้อง[ทำอะไรก่อน]', 'See what to\n[do first]', '#C9D8FF'],
  ['room', 'ทั้งห้อง\nเห็น[งานเดียวกัน]', 'One [board] for\nthe whole class', '#DCCBFF'],
];
const b64 = f => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,` + fs.readFileSync(f).toString('base64');
const raw = n => b64(path.join(RAW, n + '.png'));
const F = f => b64(path.join(ROOT, 'assets/fonts', f)).replace('image/jpeg', 'font/woff2');
const FONTS = fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8').replace(/url\(\.\.\/\.\.\/assets\/fonts\/([^)]+)\)/g, (_, f) => `url(${F(f)})`);

const glow = c => `<i class="glow" style="background:radial-gradient(closest-side,${c},${c} 45%,${c}00)"></i>`;
const head = t => t.replace(/\[(.+?)\]/g, '<b>$1</b>').replace('\n', '<br>');

const CSS = FONTS + `
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1920px;overflow:hidden;font-family:Anuphan,sans-serif;position:relative;background:#fff;color:#0B1B4D}
.glow{position:absolute;left:-560px;top:430px;width:2200px;height:2000px}
h1{position:absolute;left:0;right:0;top:120px;text-align:center;font-size:136px;line-height:1.2;font-weight:700;letter-spacing:-3px}
h1.en{font-size:122px;letter-spacing:-4px;line-height:1.14}
h1 b{font-weight:700;color:#0A6CF1}
.scr{position:absolute;border-radius:92px;overflow:hidden;border:18px solid #0B1230;background:#0B1230;box-shadow:0 60px 110px -30px rgba(11,27,77,.45)}
.scr img{display:block;width:100%;border-radius:74px}
.card{position:absolute;border-radius:44px;overflow:hidden;box-shadow:0 60px 110px -30px rgba(11,27,77,.55)}
.card img{display:block;width:100%}
`;
const scr = (n, css) => `<div class="scr" style="${css}"><img src="${raw(n)}"></div>`;
const card = (n, css) => `<div class="card" style="${css}"><img src="${raw(n)}"></div>`;
const LAYOUT = { share: () => card('card-pop', 'left:165px;width:750px;top:590px') };
function page([name, th, en, tint], lang) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${glow(tint)}
  <h1 class="${lang}">${head(lang === 'en' ? en : th)}</h1>${LAYOUT[name] ? LAYOUT[name]() : scr(name, 'left:100px;width:880px;top:560px')}</body></html>`;
}

const FEATURE = () => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}
body{width:1024px;height:500px}
.glow{left:360px;top:-320px;width:1000px;height:1100px}
.l{position:absolute;left:64px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.logo{display:flex;align-items:center;gap:16px;font-size:44px;font-weight:700;letter-spacing:-1px}
.logo img{width:72px;height:72px;border-radius:18px}
h1{position:static;text-align:left;font-size:78px;line-height:1.18;margin-top:24px;letter-spacing:-2px}
.scr{border-width:8px;border-radius:44px}.scr img{border-radius:36px}
</style></head><body>${glow('#C9D8FF')}
<div class="l"><div class="logo"><img src="${b64(path.join(ROOT, 'icon-512.png'))}">SABAii</div><h1>จดงานทัน<br><b>ไม่พลาดส่ง</b></h1></div>
${scr('note', 'left:620px;width:320px;top:56px')}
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
