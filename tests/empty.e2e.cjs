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
  const live = () => page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at).length);
  await page.goto('http://sabaii.test/#/home');
  await page.locator('#ob-skip').click(); await wait(500);

  const line = page.locator('.he-list button').first(), text = await line.locator('b').textContent();
  check('หน้าแรก: ทุกประโยคตัวอย่างแกะวันได้จริง', (await page.locator('.he-list small').allTextContents()).every(x => /^(ส่ง|สอบ)/.test(x)), (await page.locator('.he-list button').allTextContents()).join(' | '));
  await line.click();
  check('หน้าแรก: แตะประโยค = ช่องพิมพ์มีประโยคนั้น ยังไม่บันทึกเอง', await page.locator('#add-text').inputValue() === text && await live() === 0);
  await page.locator('#add-save').click(); await wait(600);
  check('หน้าแรก: บันทึกแล้วเป็นงานจริง ตัวอย่างหายไป', await live() === 1 && await page.locator('.pane-home .trow').count() === 1 && await page.locator('.he').count() === 0);
  await page.locator('.pane-home .tdone').click(); await wait(1200);
  check('หน้าแรก: ส่งครบ = "ไม่มีงานค้างแล้ว" ไม่สอนซ้ำ', await page.locator('.he h2').textContent() === 'ไม่มีงานค้างแล้ว' && await page.locator('.he-list').count() === 0);
  await shot('home-done');
  await page.locator('.he-more').click(); await wait(800);
  check('หน้าแรก: ลิงก์พาไปแท็บ "ส่งแล้ว"', await page.locator('.kl-tabs [aria-pressed="true"]').textContent() === 'ส่งแล้ว' && await page.locator('.kl-card').count() === 1);

  await page.evaluate(async () => { for (const t of [...window.__sabaii.state.tasks]) await window.__sabaii.removeTask(t.id); });
  await go('#/tasks');
  check('คลังว่าง: พิน 2 ใบ ไม่มีแท็บกรอง', await page.locator('.k0-pin').count() === 2 && await page.locator('.kl-tabs').count() === 0);
  await page.locator('.k0-pin.tx').click();
  check('คลังว่าง: พินพิมพ์เปิดช่องพิมพ์', await page.locator('#add-text').isVisible());
  await page.keyboard.press('Escape'); await wait(600);
  const chooser = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
  await page.locator('.k0-pin.ph').click();
  check('คลังว่าง: พินถ่ายรูปเปิดกล้อง', !!(await Promise.race([chooser, page.locator('#cam').waitFor({ timeout: 3000 }).then(() => true, () => null)])));
  await page.reload(); await page.waitForSelector('.k0');
  await page.locator('.k0-more').click(); await wait(900);
  check('คลังว่าง: ใส่งานตัวอย่าง = 6 งานขึ้นบอร์ด แท็บกลับมา', await page.locator('.kl-card').count() === 6 && await page.locator('.kl-tabs').count() === 1);
  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' / '));
  await browser.close();
  console.log(bad ? `ตก ${bad}` : 'ผ่านหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
