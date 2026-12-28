// โปสเตอร์ชวนเพื่อนใช้ SABAii (A4 · พื้นขาว ประหยัดหมึก) → docs/promo/poster.pdf · poster.png
//   node scripts/poster.cjs
// คิวอาร์พาไปหน้าแนะนำ · ช่องรหัสห้อง 6 ช่องเว้นไว้เขียนด้วยปากกา · คิวอาร์ของแต่ละห้องอยู่ในแอป: ห้อง › ปุ่มคิวอาร์
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs/promo'), LINK = 'https://www.sabaii.app/?openExternalBrowser=1';
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const fonts = [...fs.readFileSync(path.join(ROOT, 'src/styles/fonts.css'), 'utf8').matchAll(/@font-face\s*{[^}]*anuphan[^}]*}/gi)].map(m => m[0].replace(/url\(["']?[^)"']*?(anuphan[^)"']+)["']?\)/g, 'url(/assets/fonts/$1)')).join('\n');
const html = `<!doctype html><html lang="th"><meta charset="utf-8"><style>${fonts}
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0}
body{width:794px;height:1123px;position:relative;overflow:hidden;background:#fff;color:#0B1B4D;font-family:Anuphan,sans-serif}
.brand{position:absolute;left:56px;top:48px;display:flex;align-items:center;gap:10px;font-weight:700;font-size:25px}.brand img{width:40px}
h1{position:absolute;left:56px;top:112px;font-size:87px;line-height:1.24;font-weight:700;letter-spacing:-.02em}
.sub{position:absolute;left:56px;top:352px;font-size:27px;line-height:1.5;color:#3E4B73}
.phone{position:absolute;right:56px;top:478px;width:322px;height:697px;border:9px solid #0B1B4D;border-radius:50px;overflow:hidden}.phone img{width:100%;display:block}
.qr{position:absolute;left:56px;top:478px;width:304px}.qr svg{width:304px;height:304px;display:block;margin-left:-29px}
.qr b{display:block;font-size:29px;line-height:1.4;margin-top:2px}.qr p{font-size:20px;color:#3E4B73}
.code{position:absolute;left:56px;bottom:62px}.code b{font-size:23px}.code div{display:flex;gap:7px;margin-top:10px}.code i{width:45px;height:60px;border:2.5px solid #0A6CF1;border-radius:10px}
</style><body><div class="brand"><img src="/icon-192.png">SABAii</div>
<h1>จดการบ้านคนเดียว<br>เห็นกันทั้งห้อง</h1><p class="sub">รวมการบ้านกับวันสอบของห้องไว้ที่เดียว<br>ไม่ต้องไล่หาในแชต</p>
<div class="qr"><div id="q"></div><b>สแกนแล้วเริ่มได้เลย</b><p>ใช้ฟรี ไม่ต้องโหลด</p></div>
<div class="code"><b>รหัสห้องเรา</b><div>${'<i></i>'.repeat(6)}</div></div>
<div class="phone"><img src="/src/landing/shots/room.webp"></div></body></html>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  await p.route('https://poster.test/**', r => { const u = decodeURIComponent(new URL(r.request().url()).pathname); if (u === '/') return r.fulfill({ contentType: 'text/html', body: html }); const f = path.join(ROOT, u); return fs.existsSync(f) ? r.fulfill({ contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
  await p.goto('https://poster.test/'); await p.evaluate(async link => { const m = await import('/src/ui/qr.js'); document.getElementById('q').innerHTML = m.qrSvg(link); await document.fonts.ready; }, LINK); await p.waitForTimeout(300);
  fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: OUT + '/poster.png' }); await p.pdf({ path: OUT + '/poster.pdf', width: '210mm', height: '297mm', printBackground: true, pageRanges: '1' }); await b.close();
})();
