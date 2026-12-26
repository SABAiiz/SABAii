// ป้ายและชิ้นส่วนจอแอปที่ใช้เป็นพื้นผิวในฉาก 3 มิติ → build/tex/*.png  (จอทั้งหมดตัดจากภาพถ่ายแอปจริงของ ../006-film/build/app)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../..'), O = path.join(__dirname, 'build/tex');
const SIGN = { type: 'พิมพ์', listen: 'ฟังครู', camera: 'ถ่ายกระดาน', cal: 'ปฏิทิน', home: 'งานใกล้ส่ง', lib: 'คลังแยกวิชา', sketch: 'สมุดจด', timer: 'จับเวลา', room: 'ห้องเรา', gate: 'เข้าห้อง', roof: 'เตือนก่อนลืม' };
const CROP = { typebox: ['type35', 0, 98, 390, 746], row1: ['type36', 24, 566, 342, 58], row2: ['type36', 24, 633, 342, 58], row3: ['type36', 24, 700, 342, 58],
  listen: ['listen', 0, 70, 390, 774], camera: ['camera', 0, 0, 390, 844], cal: ['cal', 21, 441, 348, 321], home: ['home', 0, 0, 390, 844], near: ['home', 20, 562, 350, 202], dhome: ['d-home', 0, 0, 390, 844],
  subj: ['notebook', 18, 165, 354, 400], klang: ['klang', 0, 0, 390, 844], sketch: ['sketch', 0, 0, 390, 844], doing: ['doing', 8, 590, 374, 188], vote: ['room2', 17, 46, 356, 113], room: ['room', 0, 0, 390, 844], chat: ['chat', 0, 0, 390, 844], ans: ['chat', 47, 373, 272, 93],
  qr: ['qr', 34, 182, 322, 428], notify: ['notify', 16, 658, 358, 83] };
(async () => {
  fs.mkdirSync(O, { recursive: true }); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1300 }, deviceScaleFactor: 1 });
  await p.route('http://b.test/**', r => { const u = new URL(r.request().url()).pathname; if (u === '/') return r.fulfill({ contentType: 'text/html', body: '<link rel=stylesheet href=/src/styles/fonts.css><body style="margin:0;background:transparent">' }); const f = path.join(R, u); fs.existsSync(f) ? r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
  await p.goto('http://b.test/');
  for (const [k, s] of Object.entries(SIGN)) { await p.evaluate(s => { document.body.innerHTML = `<div id=x style="width:1000px;height:260px;display:grid;place-items:center;background:#fff;color:#0B1B4D;font:700 150px Anuphan;line-height:1.5;white-space:nowrap">${s}</div>`; }, s); await p.evaluate(() => document.fonts.ready); await p.locator('#x').screenshot({ path: path.join(O, 's-' + k + '.png') }); }
  for (const [k, [f, x, y, w, h]] of Object.entries(CROP)) { const z = w > 380 ? 2 : 3; await p.evaluate(async ([f, x, y, w, h, z]) => { document.body.innerHTML = `<div id=x style="position:relative;overflow:hidden;width:${w * z}px;height:${h * z}px"><img src="/clips/006-film/build/app/${f}.jpg" style="position:absolute;width:${390 * z}px;left:${-x * z}px;top:${-y * z}px"></div>`; await document.querySelector('img').decode(); }, [f, x, y, w, h, z]); await p.locator('#x').screenshot({ path: path.join(O, k + '.png') }); }
  await b.close();
})();
