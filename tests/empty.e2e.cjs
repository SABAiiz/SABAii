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

  check('หน้าแรกว่าง: บรรทัดเดียว ไม่มีหัวข้อ/ปุ่ม', await page.locator('.pane-home .blank').textContent() === 'ยังไม่มีงาน' && await page.locator('.pane-home :is(.sec, .btn, .trow)').count() === 0);
  await shot('home');
  await go('#/tasks');
  check('คลังว่าง: บรรทัดเดียว ไม่มีการ์ด ปุ่ม แท็บ', await page.locator('.kl-wrap .blank').textContent() === 'ยังไม่มีงาน' && await page.locator('.kl-wrap :is(.btn, .kl-card, .kl-tabs)').count() === 0);
  await page.evaluate(() => window.__sabaii.addSamples()); await wait(900);
  check('คลัง: มีงานแล้ว บอร์ดกับแท็บขึ้น', await page.locator('.kl-card').count() === 6 && await page.locator('.kl-tabs').count() === 1 && await page.locator('.kl-wrap .blank').count() === 0);
  await go('#/home');
  check('หน้าแรก: มีงานแล้ว หัวข้อ "ใกล้ส่ง" กับรายการขึ้น', await page.locator('.pane-home .trow').count() === 3 && await page.locator('.pane-home .sec h2').textContent() === 'ใกล้ส่ง');
  await page.evaluate(async () => { for (const t of window.__sabaii.state.tasks) await window.__sabaii.patchTask(t.id, { status: 'done' }); }); await wait(500);
  check('หน้าแรก: ส่งครบ = "ไม่มีงานค้าง"', await page.locator('.pane-home .blank').textContent() === 'ไม่มีงานค้าง');
  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' / '));
  await browser.close();
  console.log(bad ? `ตก ${bad}` : 'ผ่านหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
