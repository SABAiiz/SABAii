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

  const row = w => page.locator(w + ' .addrow');
  check('หน้าแรกว่าง: แถวเพิ่มงานแถวเดียว', await row('.pane-home').count() === 1 && await page.locator('.pane-home :is(.btn, .trow)').count() === 0);
  await shot('home');
  await go('#/tasks');
  check('คลังว่าง: แถวเพิ่มงานแถวเดียว ไม่มีแท็บ', await row('.kl-wrap').count() === 1 && await page.locator('.kl-wrap :is(.btn, .kl-card, .kl-tabs)').count() === 0);
  await row('.kl-wrap').click(); await page.fill('#add-text', 'คณิต ใบงาน 7 ส่งพรุ่งนี้'); await page.locator('#add-save').click(); await wait(900);
  check('คลัง: เพิ่มจากแถวนี้ได้ งานขึ้นบอร์ดแทนแถว แท็บขึ้น', await page.locator('.kl-card').count() === 1 && await page.locator('.kl-tabs').count() === 1 && await row('.kl-wrap').count() === 0);
  await go('#/home');
  check('หน้าแรก: งานขึ้นแทนแถว', await page.locator('.pane-home .trow').count() === 1 && await row('.pane-home').count() === 0);
  await page.locator('.pane-home .tdone').click(); await wait(1200);
  await row('.pane-home').click();
  check('หน้าแรก: ส่งครบแล้ว แถวกลับมา กดแล้วเปิดช่องพิมพ์', await page.locator('#add-text').isVisible());
  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' / '));
  await browser.close();
  console.log(bad ? `ตก ${bad}` : 'ผ่านหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
