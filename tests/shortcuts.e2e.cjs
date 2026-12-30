// 0.34 ปุ่มลัด (กดค้างไอคอนบนหน้าจอโฮม, Android) — manifest + ลิงก์ #/add/<แบบ> ในเบราว์เซอร์จริง (Playwright)
//   node tests/shortcuts.e2e.cjs [โฟลเดอร์เก็บภาพ]
// ถ่ายรูปกระดาน: เปิดโดยไม่มีการแตะ → กล้องในแอปขึ้นทันที → ถ่าย → กล่องเพิ่มงานพร้อมรูป · ยกเลิก/ย้อนกลับได้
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

(async () => {
  // manifest: 4 ปุ่มลัด · ไอคอนมีจริง · ลิงก์อยู่ใต้ scope
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  const sc = m.shortcuts || [];
  check('manifest: ปุ่มลัด 4 อย่าง ตามลำดับ', sc.map(s => s.name).join(',') === 'ถ่ายรูปกระดาน,พูดเพิ่มงาน,พิมพ์งาน,ใกล้ส่ง');
  check('manifest: ไอคอนปุ่มลัดมีไฟล์จริง', sc.every(s => s.icons?.length && s.icons.every(i => fs.existsSync(path.join(ROOT, i.src)))));
  check('manifest: ลิงก์ปุ่มลัดอยู่ในแอป (./#/…)', sc.every(s => s.url.startsWith('./#/')));

  const browser = require('./fake-login.cjs').noTour(await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.grantPermissions(['camera'], { origin: 'https://sabaii.test' });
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

  // เปิดแอปครั้งแรก: ผ่านแบบสอบถามก่อน (ยังไม่ผ่าน = ปุ่มลัดพาไปหน้าหลักเฉย ๆ ไม่เปิดกล่องทับแบบสอบถาม)
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('.tiles'); await wait(600);
  check('ยังไม่ผ่านแบบสอบถาม: ไม่เปิดกล่องเพิ่มงานทับ', (await page.locator('#onboard').count()) === 1 && (await page.locator('#add-text').count()) === 0);
  await page.click('#ob-skip'); await wait(400);

  // แนบรูป (วิดเจ็ต Android): เปิดกล่องเพิ่มงานที่มีปุ่มแนบรูป
  await page.goto(BASE + '#/add/photo'); await page.waitForSelector('#add-text', { timeout: 8000 }).catch(() => {});
  await wait(500);
  const add = page.locator('.modal .qimg-add');
  check('แนบรูปจากวิดเจ็ต: เห็นปุ่มเพิ่มรูปในกล่องเพิ่มงาน', await add.isVisible());
  const picker = await Promise.all([page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), add.click({ timeout: 4000 }).catch(() => {})]);
  check('แตะปุ่มเพิ่มรูป = คลังรูปเปิด', !!picker[0]);
  await shot('sc-00-photo');
  await page.reload(); await page.waitForSelector('.tiles'); await wait(400);

  // ถ่ายรูปกระดาน
  await page.goto(BASE + '#/add/camera');
  await page.waitForSelector('#cam', { timeout: 8000 }).catch(() => {});
  check('ถ่ายรูปกระดาน: กล้องในแอปขึ้นเอง (ไม่ต้องแตะ)', await page.locator('#cam').isVisible());
  check('ถ่ายรูปกระดาน: ลิงก์กลับเป็น #/home', await page.evaluate(() => location.hash) === '#/home');
  await page.waitForFunction(() => !document.querySelector('#cam-shut')?.disabled, null, { timeout: 8000 }).catch(() => {});
  check('ถ่ายรูปกระดาน: ภาพสดจากกล้อง · ปุ่มถ่ายกดได้', await page.evaluate(() => document.querySelector('.cam-video').videoWidth > 0 && !document.querySelector('#cam-shut').disabled));
  await wait(300); await shot('sc-01-camera');
  await page.click('#cam-shut');
  await page.waitForSelector('#cam-use', { state: 'visible', timeout: 5000 }).catch(() => {});
  check('ถ่ายแล้ว: เห็นรูปก่อน · ถ่ายใหม่ได้', await page.locator('.cm-still').isVisible() && await page.locator('#cam-again').isVisible());
  await page.click('#cam-again'); await wait(300); await page.click('#cam-shut'); await page.click('#cam-use');
  await page.waitForSelector('#add-text', { timeout: 8000 }).catch(() => {});
  await wait(500); // หน้ากล้องค่อย ๆ จางออก
  check('ถ่ายแล้ว: กล้องปิด · กล่องเพิ่มงานเปิดพร้อมรูป', (await page.locator('#cam').count()) === 0 && await page.locator('#add-text').isVisible() && await page.locator('.modal .qimg img').count() === 1);
  const live = await page.evaluate(() => [...document.querySelectorAll('video')].some(v => v.srcObject?.getTracks?.().some(t => t.readyState === 'live')));
  check('ถ่ายแล้ว: ปิดกล้องจริง (ไม่มีกล้องค้าง)', !live);
  await page.fill('#add-text', 'ฟิสิกส์ แบบฝึก 4.1 ส่งศ.');
  await wait(300); await shot('sc-02-add-with-photo');
  await page.click('#add-save');
  await wait(600);
  const t = await page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at));
  check('บันทึก: ได้งาน 1 งาน', t.length === 1 && /ฟิสิกส์|แบบฝึก/.test(t[0].title + t[0].subject_name), JSON.stringify(t.map(x => x.title)));
  const att = await page.evaluate(id => window.__sabaii.attachmentsOf(id).filter(a => a.kind === 'image').length, t[0]?.id).catch(() => -1);
  check('บันทึก: รูปที่ถ่ายติดไปกับงาน', att === 1);

  // ยกเลิก / ปุ่มย้อนกลับ
  await page.goto(BASE + '#/add/camera'); await page.waitForSelector('#cam');
  await page.click('#cam-cancel'); await wait(500);
  check('ยกเลิกกล้อง: กลับหน้าหลัก ไม่มีกล่องค้าง', (await page.locator('#cam').count()) === 0 && (await page.locator('.modal.show').count()) === 0 && await page.locator('.tiles').isVisible());
  await page.goto(BASE + '#/add/camera'); await page.waitForSelector('#cam');
  await page.goBack(); await wait(500);
  check('ปุ่มย้อนกลับของเครื่อง: ปิดกล้อง', (await page.locator('#cam').count()) === 0);

  // 0.57.21 แตะปุ่ม "ถ่ายรูป" ในหน้าหลัก = กล้องในแอป ไม่เด้งไปกล้องของเครื่อง
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles');
  const chooser = page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
  await page.locator('.tile', { hasText: 'ถ่ายรูป' }).click();
  check('แตะปุ่มถ่ายรูปในแอป: กล้องในแอปขึ้น ไม่เปิดช่องเลือกไฟล์', !(await chooser) && (await page.locator('#cam').count()) === 1);
  await page.click('#cam-cancel'); await wait(400);

  // กล้องใช้ไม่ได้ → ปุ่มแตะเดียวเปิดกล้องของเครื่อง
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx2.addInitScript(s => { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1');
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); }, JSON.stringify(SESSION));
  await ctx2.route('https://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx2.route('https://*.supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + '#/home'); await p2.waitForSelector('.tiles'); await wait(500); if (await p2.locator('#ob-skip').count()) { await p2.click('#ob-skip'); await wait(400); }
  await p2.goto(BASE + '#/add/camera'); await p2.waitForSelector('#cam');
  await p2.waitForSelector('#cam-native', { state: 'visible', timeout: 5000 }).catch(() => {});
  check('ไม่ให้สิทธิ์กล้อง: มีปุ่มเปิดกล้องของเครื่องแทน', await p2.locator('#cam-native').isVisible());
  if (SHOTS) await p2.screenshot({ path: `${SHOTS}/sc-03-camera-denied.png` });
  const ch2 = p2.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
  await p2.click('#cam-native');
  check('แตะปุ่มนั้น: เปิดกล้องของเครื่อง', !!(await ch2));
  await ctx2.close();

  // พิมพ์งาน · พูดเพิ่มงาน · ใกล้ส่ง
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text', { timeout: 8000 }).catch(() => {});
  check('พิมพ์งาน: กล่องพิมพ์เปิดเอง', await page.locator('#add-text').isVisible() && !/ชื่องาน \(ไม่ใส่ก็ได้\)/.test(await page.getAttribute('#add-text', 'placeholder') || ''));
  await page.goto(BASE + '#/add/voice'); await page.waitForSelector('#listen-toggle', { timeout: 8000 }).catch(() => {});
  check('พูดเพิ่มงาน: กล่องฟังเสียงเปิดเอง', await page.locator('#listen-toggle').isVisible());
  await wait(300); await shot('sc-04-voice');
  await page.goto(BASE + '#/tasks'); await wait(800);
  check('ใกล้ส่ง: เปิดหน้างาน', await page.locator('#nav a[data-r="tasks"][aria-current="page"]').count() === 1);

  check('ไม่มี error ในหน้า', errors.length === 0, errors.join(' | '));
  await browser.close();
  const fail = results.filter(x => !x).length;
  console.log(`\n${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})();
