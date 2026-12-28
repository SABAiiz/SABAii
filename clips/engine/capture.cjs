// ถ่ายหน้าจอแอปจริง (โค้ดใน repo นี้) ตอนพิมพ์งาน → เฟรม jpg + shots.json ให้ตัวตัดคลิปใช้
//   node clips/engine/capture.cjs <โฟลเดอร์คลิป>   (อ่าน clip.json: { sentence, now })
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../..'), dir = path.resolve(process.argv[2]), out = path.join(dir, 'build/app');
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'clip.json'), 'utf8'));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const STEP = cfg.step || 2; // พิมพ์ทีละกี่ตัวต่อเฟรม (ตั้ง "step" ใน clip.json)
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const b = require(R + '/tests/fake-login.cjs').autoSignIn(await chromium.launch());
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await c.route('http://sabaii.test/**', r => { let f = path.join(R, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: T[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  const p = await c.newPage(); p.on('pageerror', e => { throw e; });
  await p.clock.setFixedTime(new Date(cfg.now));
  await p.goto('http://sabaii.test/#/home'); await p.locator('#ob-skip').click(); await wait(800);
  await p.addStyleTag({ content: '#toast{display:none!important} textarea{resize:none!important}' });
  const shots = [], snap = async (kind, n) => {
    const file = String(shots.length).padStart(3, '0') + '.jpg';
    await p.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 93 });
    const box = s => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }), s);
    shots.push({ file, kind, n, input: (await box('#add-text'))[0], rows: await box('.qmain'), save: (await box('.btn.primary')).pop() });
  };
  await snap('home0');
  await p.locator('button', { hasText: 'เพิ่มงานใหม่' }).first().click(); await wait(900); await snap('open', 0);
  const g = [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(cfg.sentence)].map(x => x.segment);
  for (let i = 0; i < g.length; i += STEP) { await p.keyboard.type(g.slice(i, i + STEP).join('')); await wait(160); await snap('type', Math.min(g.length, i + STEP)); }
  await wait(700); await snap('typed', g.length);
  await p.locator('.btn.primary', { hasText: 'บันทึก' }).click(); await wait(1500); await snap('home1');
  fs.writeFileSync(path.join(dir, 'build/shots.json'), JSON.stringify(shots));
  console.log(shots.length, 'เฟรม · แยกได้', shots.at(-2).rows.length, 'งาน');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
