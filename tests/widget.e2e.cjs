// 0.60 วิดเจ็ต Android — ฝั่งเว็บ (Playwright)
//   node tests/widget.e2e.cjs [โฟลเดอร์เก็บภาพ]
//   1) แตะวิดเจ็ตที่ยังไม่เชื่อม → แอปเปิด #/widget-link?n=… → กล่อง "เชื่อมวิดเจ็ต" → กด → widget_link() → intent:// กลับแอป native พร้อม n เดิม + กุญแจ
//   2) งานที่จดจากจอล็อก (needs_parse) ดึงลงมาแล้ว → แอปแกะวิชา/วันส่งให้ แล้วส่งขึ้นบัญชีพร้อมปิดธง
//   3) ลิงก์ผิดรูป (n สั้น/มีอักษรแปลก) = ไม่เปิดกล่อง
//   4) 0.60.3 ตั้งค่า › วิดเจ็ตหน้าจอ: เดสก์ท็อป/iPhone = บอกว่ามีในแอป Android · Android = ปุ่มเปิดวิดเจ็ต → intent://start · ไม่มีแอป = #/widget?app=0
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
const KEY = 'ab'.repeat(32), NONCE = 'Zx9_-abcdefghijklmnopqrstuvwxyz12';

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => {
    try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); } catch {}
  }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const calls = [], pushed = [];
  const quick = { id: 't_wquick1', title: 'คณิต ใบงาน 7 ส่งพรุ่งนี้', raw: 'คณิต ใบงาน 7 ส่งพรุ่งนี้', needs_parse: true, source: 'quick', type: 'homework', status: 'todo',
    subject_id: null, due_date: null, due_time: null, description: '', place: '', created_at: '2026-12-16T13:00:00.000Z', updated_at: '2026-12-16T13:00:00.000Z', completed_at: null, deleted_at: null };
  let served = false;
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    calls.push(p);
    let body = {};
    if (p === '/rest/v1/items') { body = served ? [] : [{ kind: 'task', id: quick.id, data: quick, deleted: false, updated_at: quick.updated_at, seq: 5 }]; served = true; }
    else if (p === '/rest/v1/rpc/sync_push') { const items = req.postDataJSON()?.p_items || []; pushed.push(...items); body = items.length; }
    else if (p === '/rest/v1/rpc/widget_link') body = KEY;
    else if (p.startsWith('/rest/v1/rpc/')) body = null;
    route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  const errors = [], navs = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (r.url().startsWith('intent:')) navs.push(r.url()); });
  page.on('console', m => { const t = m.text(); const u = t.match(/intent:\/\/\S+/); if (u) navs.push(u[0]); });
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };

  // 2) งานจากจอล็อก
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(2500);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(600); }
  const up = pushed.filter(x => x.kind === 'task' && x.id === quick.id).pop();
  check('งานจากจอล็อก: ส่งขึ้นบัญชีหลังแกะ (ปิดธง needs_parse)', !!up && up.data.needs_parse === false, up ? JSON.stringify({ t: up.data.title, d: up.data.due_date, s: up.data.subject_id }) : 'ไม่ได้ส่ง');
  check('งานจากจอล็อก: ได้วันส่ง 17 ธ.ค. (พรุ่งนี้ของวันที่จด)', up?.data.due_date === '2026-12-17');
  check('งานจากจอล็อก: ได้วิชาคณิต', !!up?.data.subject_id);
  check('งานจากจอล็อก: ชื่องานไม่มีคำว่า "ส่งพรุ่งนี้" แล้ว', !!up && !/พรุ่งนี้/.test(up.data.title), up?.data.title);

  // 3) ลิงก์ผิดรูป
  await page.goto(BASE + '#/widget-link?n=short'); await wait(900);
  check('ลิงก์เชื่อมผิดรูป: ไม่เปิดกล่อง', (await page.locator('#wl-go').count()) === 0);

  // 1) เชื่อมวิดเจ็ต
  await page.goto(BASE + '#/widget-link?n=' + NONCE); await page.waitForSelector('#wl-go', { timeout: 8000 }).catch(() => {});
  check('เปิดจากวิดเจ็ต: กล่องเชื่อมวิดเจ็ตขึ้น', (await page.locator('#wl-go').count()) === 1);
  check('เปิดจากวิดเจ็ต: แถบที่อยู่กลับเป็น #/home (รหัสไม่ค้างในประวัติ)', (await page.evaluate(() => location.hash)) === '#/home');
  await shot('widget-link');
  await page.click('#wl-go'); await wait(1200);
  check('กดเชื่อม: เรียก widget_link()', calls.includes('/rest/v1/rpc/widget_link'));
  // Chrome บนเดสก์ท็อปไม่มีแอป Android ให้เปิด: เห็นแค่ข้อความเตือนที่ตัดส่วน #Intent ทิ้ง → เช็กส่วนหัวจากข้อความนั้น และรูปแบบเต็มจาก intentUrl()
  const intent = navs.find(u => u.startsWith('intent://link'));
  check('กดเชื่อม: เปิด intent กลับแอป native พร้อม n เดิม + กุญแจ', !!intent && intent.includes('n=' + NONCE) && intent.includes('k=' + KEY), intent || 'ไม่พบ intent');
  const full = await page.evaluate(async ([n, k]) => (await import('/src/features/widget.js')).intentUrl(n, k), [NONCE, KEY]);
  check('intent ระบุ scheme sabaii-widget และ package app.sabaii', full.endsWith('#Intent;scheme=sabaii-widget;package=app.sabaii;end'), full);

  // 4) ตั้งค่า › วิดเจ็ตหน้าจอ
  const openRow = async () => {
    await page.goto(BASE + '#/me/set'); await page.waitForSelector('.mlist'); await wait(400);
    await page.locator('button.list-btn', { hasText: 'วิดเจ็ตหน้าจอ' }).click(); await wait(500);
  };
  await openRow();
  check('ตั้งค่า: มีแถววิดเจ็ตหน้าจอ เปิดกล่องได้', (await page.locator('.wl-box').count()) === 1);
  check('ตั้งค่า (ไม่ใช่ Android): บอกว่ามีในแอป Android ไม่มีปุ่มเปิด', (await page.locator('.wl-note').count()) === 1 && (await page.locator('#wl-start').count()) === 0);
  await shot('widget-setup-desktop');
  const asAndroid = () => page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36' }));
  await asAndroid(); await page.goto(BASE + '#/home'); await page.reload();
  await openRow();
  check('ตั้งค่า (Android): มีปุ่มเปิดวิดเจ็ต + วิธีวางเอง', (await page.locator('#wl-start').count()) === 1 && (await page.locator('.wl-how').count()) === 1);
  await shot('widget-setup-android');
  navs.length = 0;
  await page.click('#wl-start'); await wait(900);
  check('ตั้งค่า (Android): กดแล้วเปิด intent://start ให้แอป native', navs.some(u => u.startsWith('intent://start')), navs.join(' | ') || 'ไม่พบ intent');
  const su = await page.evaluate(async () => (await import('/src/features/widget.js')).startUrl('https://www.sabaii.app/app/#/widget?app=0'));
  check('intent://start มี package app.sabaii + ทางกลับเมื่อไม่มีแอป', su === 'intent://start#Intent;scheme=sabaii-widget;package=app.sabaii;S.browser_fallback_url=https%3A%2F%2Fwww.sabaii.app%2Fapp%2F%23%2Fwidget%3Fapp%3D0;end', su);
  await page.goto(BASE + '#/widget?app=0'); await page.waitForSelector('#wl-noapp', { timeout: 8000 }).catch(() => {});
  check('ไม่มีแอป (#/widget?app=0): บอกว่าเครื่องนี้ยังไม่มีแอป SABAii', (await page.locator('#wl-noapp').count()) === 1 && (await page.locator('#wl-start').count()) === 0);
  check('ไม่มีแอป: แถบที่อยู่กลับเป็น #/me/set', (await page.evaluate(() => location.hash)) === '#/me/set');
  await page.goto(BASE + '#/widget'); await page.waitForSelector('#wl-start', { timeout: 8000 }).catch(() => {});
  check('ลิงก์ #/widget (ส่งให้เพื่อน): เปิดกล่องวิดเจ็ต', (await page.locator('#wl-start').count()) === 1);
  await wait(500); await page.locator('.wl-off').last().click(); await wait(600);
  check('ปิดวิดเจ็ตทุกเครื่อง: เรียก widget_unlink()', calls.includes('/rest/v1/rpc/widget_unlink'));

  check('ไม่มี error ในหน้า', errors.length === 0, errors.join(' | '));

  await browser.close();
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} ผ่าน`);
  process.exit(ok === results.length ? 0 : 1);
})();
