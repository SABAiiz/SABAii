// 0.60 วิดเจ็ต Android — ฝั่งเว็บ (Playwright)
//   node tests/widget.e2e.cjs [โฟลเดอร์เก็บภาพ]
//   1) แตะวิดเจ็ตที่ยังไม่เชื่อม → แอปเปิด #/widget-link?n=… → กล่อง "เชื่อมวิดเจ็ต" → กด → widget_link() → intent:// กลับแอป native พร้อม n เดิม + กุญแจ
//   2) งานที่จดจากจอล็อก (needs_parse) ดึงลงมาแล้ว → แอปแกะวิชา/วันส่งให้ แล้วส่งขึ้นบัญชีพร้อมปิดธง
//   3) ลิงก์ผิดรูป (n สั้น/มีอักษรแปลก) = ไม่เปิดกล่อง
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
  const browser = await chromium.launch();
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
  check('ไม่มี error ในหน้า', errors.length === 0, errors.join(' | '));

  await browser.close();
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} ผ่าน`);
  process.exit(ok === results.length ? 0 : 1);
})();
