// 0.39 วางการบ้านจาก LINE — แชร์เข้าแอป (share_target) + ประโยคยาวหลายวิชาแยกเป็นหลายงาน + แตะ ✕ ตัดข้อที่ไม่เอา
//   node tests/share-in.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const BASE = 'https://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const LINE_MSG = 'การบ้านวันนี้นะทุกคน\n1. คณิต แบบฝึกหัด 2.3 ข้อ 1-10 ส่งพฤหัส\n2. ไทย อ่านบทที่ 4 สรุปครึ่งหน้า ส่งวันศุกร์\n3. อังกฤษ workbook หน้า 32-33 ส่งพรุ่งนี้\n4. วิทย์ รายงานกลุ่มเรื่องพืช ส่ง 15 ธ.ค.';

(async () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  check('manifest: รับข้อความ + รูปที่แชร์มา (share_target POST → ./share-in)', m.share_target?.method === 'POST' && m.share_target.action === './share-in' && m.share_target.params?.text === 'text' && m.share_target.params?.files?.[0]?.name === 'image');

  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('https://*.supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '[]' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };

  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(500);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }

  // แชร์จาก LINE (Android เปิด ./?share_text=…)
  await page.goto(BASE + '?share_text=' + encodeURIComponent(LINE_MSG));
  await page.waitForSelector('#add-text', { timeout: 8000 }).catch(() => {});
  check('แชร์เข้ามา: กล่องพิมพ์งานเปิดเองพร้อมข้อความ', await page.locator('#add-text').isVisible() && (await page.inputValue('#add-text')) === LINE_MSG);
  check('แชร์เข้ามา: ลิงก์สะอาด (ไม่มี ?share_text ค้าง)', await page.evaluate(() => !location.search && location.hash === '#/home'));
  await wait(400);
  const rows = await page.locator('.qpreview .qrow b').allTextContents();
  check('แยกเป็น 4 งาน (ไม่นับบรรทัดหัว)', rows.length === 4, JSON.stringify(rows));
  check('มีบอก "แยกได้ 4 งาน"', /แยกได้ 4 งาน/.test(await page.locator('.qcount').textContent().catch(() => '')));
  check('ปุ่มบันทึกบอกจำนวน', /4/.test(await page.textContent('#add-save')));
  await shot('si-01-shared-from-line');

  await page.locator('.qpreview .qrow .qx').nth(3).click(); await wait(200);
  check('แตะ ✕: เหลือ 3 งาน', (await page.locator('.qpreview .qrow').count()) === 3 && /ตัดออก 1/.test(await page.textContent('.qcount')));
  await shot('si-02-removed-one');
  await page.click('#add-save'); await wait(700);
  const t = await page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at).map(t => t.title));
  check('บันทึก: ได้ 3 งาน ไม่มีงานที่ตัดออก', t.length === 3 && !t.some(x => /พืช/.test(x)), JSON.stringify(t));

  // พิมพ์เองทั้งประโยคยาว
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'พรุ่งนี้ส่งการบ้านคณิตหน้า 20 ไทยเขียนเรียงความ 1 หน้าส่งศุกร์ แล้วก็อังกฤษท่องศัพท์ 20 คำสอบจันทร์'); await wait(300);
  check('ประโยคยาว 3 วิชา = 3 งาน', (await page.locator('.qpreview .qrow').count()) === 3);
  await shot('si-03-run-on');
  await page.locator('.qpreview .qrow .qx').first().click();
  await page.type('#add-text', ' '); await wait(200);
  check('พิมพ์ต่อ: ข้อที่ตัดไว้กลับมา', (await page.locator('.qpreview .qrow').count()) === 3);
  await page.fill('#add-text', 'คณิต ใบงาน 7 ส่งพน.'); await wait(200);
  check('งานเดียว: ไม่มีปุ่ม ✕ มีชิปวิชา/วันเหมือนเดิม', (await page.locator('.qpreview .qx').count()) === 0 && (await page.locator('.qcount').count()) === 0);
  await shot('si-04-single');

  check('ไม่มี error ในหน้า', errors.length === 0, errors.join(' | '));
  await browser.close();
  const fail = results.filter(x => !x).length;
  console.log(`\n${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})();
