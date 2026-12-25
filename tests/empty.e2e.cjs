// หน้าแรกกับคลังตอนยังไม่มีข้อมูล (0.99.33) · node tests/empty.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/empty-${n}.png` }); };
  const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await wait(700); };
  await page.goto('http://sabaii.test/#/home');
  await page.locator('#ob-skip').click(); await wait(500);

  const btn = (box, name) => page.locator(box).getByRole('button', { name, exact: true });
  const look = box => page.locator(box + ' .nw').evaluate(e => { const c = getComputedStyle(e), b = getComputedStyle(e.querySelector('b')), k = getComputedStyle(e.querySelector('.nw-acts button')); return [c.backgroundColor, c.borderRadius, c.boxShadow, Math.round(e.getBoundingClientRect().width), b.fontSize, k.height, k.backgroundColor].join(); });
  check('หน้าแรกว่าง: การ์ดเดียว ข้อความเดียว ไม่มีหัว "ใกล้ส่ง"', await page.locator('.pane-home .nw > b').textContent() === 'ยังไม่มีงาน' && await page.locator('.pane-home .sec').count() === 0);
  const homeLook = await look('.pane-home');
  await shot('home');
  await btn('.pane-home .nw', 'เพิ่มงานใหม่').click(); await page.fill('#add-text', 'คณิต ใบงาน 7 ส่งพรุ่งนี้'); await page.locator('#add-save').click(); await wait(900);
  check('หน้าแรก: เพิ่มแล้วงานขึ้น หัว "ใกล้ส่ง" กลับมา', await page.locator('.pane-home .trow').count() === 1 && await page.locator('.pane-home .sec h2').textContent() === 'ใกล้ส่ง');
  await page.evaluate(async () => { for (const t of [...window.__sabaii.state.tasks]) await window.__sabaii.removeTask(t.id); });
  await go('#/tasks');
  check('คลังว่าง: การ์ดหน้าตาเดียวกับหน้าแรกทุกค่า (สี มุม เงา กว้าง ตัวหนังสือ ปุ่ม)', await look('.kl-wrap') === homeLook, homeLook);
  await btn('.kl-wrap .nw', 'ลองงานตัวอย่าง').click(); await wait(900);
  check('คลัง: งานตัวอย่างขึ้นบอร์ด', await page.locator('.kl-card').count() === 6);
  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' / '));
  await browser.close();
  console.log(bad ? `ตก ${bad}` : 'ผ่านหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
