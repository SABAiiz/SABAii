// แจ้งเตือนรายวิชา (0.16) ในเบราว์เซอร์จริง (Playwright) — Supabase ปลอม + PushManager ปลอม (เบราว์เซอร์ทดสอบส่ง push จริงไม่ได้)
//   node tests/notify.e2e.cjs [โฟลเดอร์เก็บภาพ]
// หน้าฉัน › การแจ้งเตือน: วิชาละบรรทัด 19:00 → เปิด → ส่งเครื่องขึ้นเซิร์ฟเวอร์ → เปลี่ยนเวลาคณิต · ปิดอังกฤษ → ขึ้นบัญชี (sync) → ทดสอบ → ปิด
// iPhone ที่ยังไม่เพิ่มลงหน้าจอโฮม → บอกวิธีเพิ่ม ไม่ขออนุญาต
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const BASE = 'https://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PUBLIC_KEY = 'B' + 'A'.repeat(86); // รูปแบบเดียวกับกุญแจ VAPID จริง (65 ไบต์)
const calls = [];

async function device(browser, opts = {}, ask = false) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', ...opts });
  await ctx.grantPermissions(['notifications'], { origin: 'https://sabaii.test' });
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); } catch {} }, JSON.stringify(SESSION));
  if (!ask) await ctx.addInitScript(() => { try { localStorage.setItem('sabaii-push-asked', '1'); } catch {} }); // ถามครั้งแรกไปแล้ว (เทสต์แยกด้านล่าง)
  // PushManager ปลอม: subscribe คืนเครื่องสมมติ · นับการยกเลิก
  await ctx.addInitScript(() => {
    const sub = { endpoint: 'https://push.example/dev1', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'P256', auth: 'AUTH' } }; },
      async unsubscribe() { window.__unsub = (window.__unsub || 0) + 1; sessionStorage.removeItem('fake-sub'); return true; } };
    // เบราว์เซอร์จริงจำการสมัครไว้ข้ามการเปิดใหม่ → จำลองด้วย sessionStorage
    let current = sessionStorage.getItem('fake-sub') ? sub : null;
    const pushManager = { getSubscription: async () => current, subscribe: async o => { window.__keyBytes = o.applicationServerKey.length; current = sub; sessionStorage.setItem('fake-sub', '1'); return sub; } };
    if (!window.PushManager) window.PushManager = function PushManager() {};
    // Chromium แบบไม่มีจอ ตอบ "denied" เสมอแม้ให้สิทธิ์แล้ว → จำลองผู้ใช้กด "อนุญาต"
    Object.defineProperty(Notification, 'permission', { get: () => sessionStorage.getItem('fake-perm') || 'default' });
    Notification.requestPermission = async () => { sessionStorage.setItem('fake-perm', 'granted'); return 'granted'; };
    if (navigator.serviceWorker) Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve({ pushManager }) });
  });
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    if (p.startsWith('/rest/v1/rpc/push_') || p.startsWith('/functions/') || p === '/rest/v1/rpc/sync_push') calls.push({ p, body, auth: req.headers().authorization });
    const json = v => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(v) });
    if (p === '/rest/v1/rpc/push_public_key') return json(PUBLIC_KEY);
    if (p === '/rest/v1/rpc/push_subscribe' || p === '/rest/v1/rpc/push_unsubscribe') return route.fulfill({ status: 204, headers: cors });
    if (p === '/functions/v1/push-reminders') return json({ devices: 1, sent: 1, results: ['sent'] });
    if (p === '/rest/v1/items') return json([]);
    if (p === '/rest/v1/rpc/sync_push') return json(0);
    return json({});
  });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/me/set');
  await page.waitForSelector('.mlist');
  await page.locator('#ob-skip').click();
  await page.locator('#onboard').waitFor({ state: 'hidden' });
  return { ctx, page, errors };
}
const rowValue = page => page.locator('.list-btn', { hasText: 'การแจ้งเตือน' }).locator('.lv').textContent();
const openRow = async page => { await page.locator('.list-btn', { hasText: 'การแจ้งเตือน' }).click(); await wait(400); };
const rowValueAt = page => page.evaluate(() => (localStorage.getItem('sabaii-push') === '1' ? 'เปิด' : 'ปิด'));
// 0.53.68 ตั้งแต่ 0.50 ไม่ถามตอนเปิดแอป — ถามหลังบันทึกงานแรกที่มีวันส่ง (add.js) → จดงานก่อน แล้วรอกล่อง
const saveDated = async page => {
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(300);
  await page.locator('.tile', { hasText: 'พิมพ์' }).click(); await page.fill('#add-text', 'คณิต ใบงาน 7 ส่งพรุ่งนี้'); await wait(200);
  await page.click('#add-save'); await wait(2400);
};
const shot = async (page, n) => { if (SHOTS) { await wait(350); await page.screenshot({ path: `${SHOTS}/${n}.png` }); } };

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const A = await device(browser);
  const { page } = A;
  const pushed = () => calls.filter(c => c.p === '/rest/v1/rpc/sync_push').flatMap(c => c.body.p_items || []);

  check('หน้าฉัน: แถว "การแจ้งเตือน" = ปิด · ไม่มีการ์ด "เร็ว ๆ นี้" ของแจ้งเตือนแล้ว', (await rowValue(page)) === 'ปิด' && !(await page.locator('.soon-tile', { hasText: 'การแจ้งเตือน' }).count()));
  await openRow(page);
  check('0.23.1 กล่อง = สวิตช์เดียว (ปิดอยู่) · ไม่มีรายการเวลาวิชาแล้ว · ไม่มีปุ่มลองส่ง', (await page.locator('#nt-sw').getAttribute('aria-checked')) === 'false'
    && !(await page.locator('.rm-row').count()) && !(await page.locator('#nt-test').count()) && /ปุ่ม "แจ้งเตือน"/.test(await page.locator('.rm-note').textContent()));
  await shot(page, 'nt-1-off');
  await page.click('#nt-sw'); await wait(800);
  const sub1 = calls.find(c => c.p === '/rest/v1/rpc/push_subscribe');
  check('เปิด → ขอกุญแจสาธารณะ → subscribe (65 ไบต์) → ส่งเครื่องขึ้นเซิร์ฟเวอร์ในนามผู้ใช้', calls.some(c => c.p === '/rest/v1/rpc/push_public_key') && (await page.evaluate(() => window.__keyBytes)) === 65
    && sub1 && sub1.body.p_endpoint === 'https://push.example/dev1' && sub1.body.p_p256dh === 'P256' && sub1.body.p_auth === 'AUTH' && sub1.body.p_tz === 'Asia/Bangkok' && /^Bearer /.test(sub1.auth), JSON.stringify(sub1));
  check('เปิดแล้ว: สวิตช์ = เปิด · มีปุ่มลองส่ง', (await page.locator('#nt-sw').getAttribute('aria-checked')) === 'true' && await page.locator('#nt-test').isVisible());
  await shot(page, 'nt-2-on');

  await page.click('#nt-test'); await wait(600);
  const t = calls.find(c => c.p === '/functions/v1/push-reminders');
  check('ลองส่ง → เรียก Edge Function พร้อม token ผู้ใช้ { test: true }', t && t.body.test === true && /^Bearer /.test(t.auth));
  await page.keyboard.press('Escape'); await wait(400);
  check('หน้าฉัน: แถว = "เปิด"', (await rowValue(page)) === 'เปิด', await rowValue(page));

  const before = calls.filter(c => c.p === '/rest/v1/rpc/push_subscribe').length;
  await page.reload(); await page.waitForSelector('.mlist'); await wait(1200);
  check('เปิดแอปใหม่ → ส่งข้อมูลเครื่องซ้ำเงียบ ๆ · ยังเปิดอยู่', calls.filter(c => c.p === '/rest/v1/rpc/push_subscribe').length === before + 1 && (await rowValue(page)) === 'เปิด');
  await openRow(page);
  await page.click('#nt-sw'); await wait(600);
  check('ปิดสวิตช์ → ลบเครื่องจากเซิร์ฟเวอร์ + ยกเลิกในเบราว์เซอร์ · สวิตช์ปิด · ปุ่มลองส่งหาย', calls.some(c => c.p === '/rest/v1/rpc/push_unsubscribe' && c.body.p_endpoint === 'https://push.example/dev1')
    && (await page.evaluate(() => window.__unsub)) === 1 && (await page.locator('#nt-sw').getAttribute('aria-checked')) === 'false' && !(await page.locator('#nt-test').count()));
  await page.keyboard.press('Escape'); await wait(400);
  check('แถว = ปิด', (await rowValue(page)) === 'ปิด');

  // ---- 0.22 ปุ่มนาฬิกาในหน้าโน้ตงาน (แทนปุ่มมือ) = แตะแล้วพูด/พิมพ์บอกเวลา (แบบ 1) ----
  const tid = await page.evaluate(async () => {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const ymd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    const [t] = await window.__sabaii.addTasks([{ title: 'ความทรงจำ', subject_name: 'ภาษาไทย', due_date: ymd }]);
    return t.id;
  });
  const remindOfTask = () => page.evaluate(id => window.__sabaii.state.tasks.find(t => t.id === id).remind_at, tid);
  // คิดเวลาในเบราว์เซอร์ (เขตเวลา Asia/Bangkok) ไม่ใช่ใน Node
  const local = iso => page.evaluate(iso => { const d = new Date(iso); return `${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, iso);
  const expect = (H, M) => page.evaluate(([H, M]) => { const d = new Date(); d.setHours(H, M, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return d.toISOString(); }, [H, M]);
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(500);
  await page.evaluate(id => window.__ui.openNotes(id), tid); await wait(1200);
  check('หน้าโน้ต: ไม่มีปุ่มมือ · มีปุ่มนาฬิกา (ยังไม่ตั้ง = ไม่มีเวลาติด)', !(await page.locator('#note-hand').count()) && await page.locator('#note-clock').isVisible() && !(await page.locator('#note-clock b').count()));

  // 0.99.9 แถบบนแบบ IG: ย้อนกลับ | แจ้งเตือน แชร์ | คลัง · ไม่ทับกัน กดโดนจริงทุกปุ่ม
  const barOf = () => page.evaluate(() => ['note-back', 'note-clock', 'note-share', 'note-lib'].map(i => { const e = document.getElementById(i), r = e.getBoundingClientRect(); return { x: r.x, r: r.right, t: e.textContent, hit: e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; }));
  const barOk = b => b[1].t === 'แจ้งเตือน' && b[2].t === 'แชร์' && b.every((x, i) => x.hit && (!i || x.x >= b[i - 1].r));
  const bar = await barOf();
  check('แถบบนหน้าโน้ต: แจ้งเตือน · แชร์ เป็นตัวหนังสือกลางแถบ ไม่ทับปุ่มข้าง ๆ', barOk(bar), JSON.stringify(bar));
  await page.evaluate(() => { document.documentElement.dataset.size = 'tablet'; }); await wait(300);
  const barT = await barOf();
  check('0.99.10 ตั้งขนาดจอ "ไอแพด" บนมือถือ → แถบบนไม่ซ้อนกัน', barOk(barT), JSON.stringify(barT));
  await page.evaluate(() => { document.documentElement.dataset.size = 'phone'; }); await wait(300);

  // พูด: เครื่องทดสอบไม่มีไมค์ → SpeechRecognition ปลอม ตอบ "สองทุ่ม"
  await page.evaluate(() => {
    window.__heard = 'สองทุ่ม';
    window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.__listening = (window.__listening || 0) + 1;
      setTimeout(() => { const r = [{ transcript: window.__heard }]; r.isFinal = true; this.onresult?.({ results: [r] }); }, 300); }
      stop() { setTimeout(() => this.onend?.(), 10); } abort() { setTimeout(() => this.onend?.(), 10); } };
  });
  const subsBefore = calls.filter(c => c.p === '/rest/v1/rpc/push_subscribe').length;
  await page.click('#note-clock'); await wait(150);
  check('แตะนาฬิกา → "จะให้เตือนตอนไหน" เริ่มฟังทันที (ไมค์กะพริบ) + ตัวอย่าง 4 คำ + ช่องพิมพ์', (await page.evaluate(() => window.__listening)) === 1 && await page.locator('#tr-mic.on').isVisible()
    && /กำลังฟัง/.test(await page.locator('.tr-st').textContent()) && (await page.locator('.tr-ex button').count()) === 4 && await page.locator('#tr-text').isVisible());
  await shot(page, 'tr-1-listen');
  await wait(900);
  const ra = await remindOfTask();
  check('พูด "สองทุ่ม" → ตั้งให้เลย 20:00 (ผ่านแล้ว = พรุ่งนี้) · ขึ้น "จะเตือน …" · ยังไม่เปิดแจ้งเตือน = มีปุ่มเปิด (พูดขออนุญาตเองไม่ได้)', ra === await expect(20, 0)
    && /จะเตือน (วันนี้|พรุ่งนี้) 20:00/.test(await page.locator('#tr-ok').textContent()) && await page.locator('#tr-enable').isVisible(), ra && await local(ra));
  await shot(page, 'tr-2-heard');
  await page.click('#tr-enable'); await wait(800);
  check('แตะ "เปิดการแจ้งเตือนให้เด้ง" → ลงทะเบียนเครื่อง · ปุ่มนาฬิกามีเวลาติด 20:00', calls.filter(c => c.p === '/rest/v1/rpc/push_subscribe').length === subsBefore + 1 && (await rowValueAt(page)) === 'เปิด'
    && (await page.locator('#note-clock b').textContent()).endsWith('20:00'));
  await shot(page, 'tr-3-badge');
  await wait(2200);
  check('ขึ้นบัญชี (sync): งานมี remind_at', pushed().some(i => i.kind === 'task' && i.id === tid && i.data?.remind_at === ra));

  // พิมพ์ / ตัวอย่าง / ฟังไม่ออก
  await page.evaluate(() => { window.__heard = 'อะไรนะ'; });
  await page.click('#note-clock'); await wait(2400);
  check('เปิดอีกครั้ง: บอก "ตอนนี้จะเตือน … 20:00" · พูดไม่เข้าใจ = บอกตรง ๆ ไม่ตั้งมั่ว', /ตอนนี้จะเตือน .*20:00/.test(await page.locator('.tr-cur').textContent())
    && /ยังไม่เข้าใจ/.test(await page.locator('.tr-st').textContent()) && (await remindOfTask()) === ra, `${await page.locator('.tr-cur').textContent().catch(() => '-')} | ${await page.locator('.tr-st').textContent()}`);
  await page.fill('#tr-text', 'อีก 30 นาที'); const tType = Date.now(); await page.click('#tr-set'); await wait(500);
  const typed = Date.parse(await remindOfTask()) - tType;
  check('พิมพ์ "อีก 30 นาที" → ตั้ง ≈ 30 นาทีจากตอนนี้ · เปิดแจ้งเตือนอยู่ = ปุ่ม "เรียบร้อย"', typed > 29 * 60000 && typed < 31 * 60000 && await page.locator('#tr-done').isVisible());
  await page.click('#tr-done'); await wait(400);
  await page.click('#note-clock'); await wait(1000);
  await page.locator('.tr-ex button', { hasText: 'พรุ่งนี้เช้า' }).click(); await wait(500);
  const morning = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 0, 0, 0); return d.toISOString(); });
  check('แตะตัวอย่าง "พรุ่งนี้เช้า" → พรุ่งนี้ 07:00', (await remindOfTask()) === morning, await local(await remindOfTask()));
  await page.click('#tr-done'); await wait(400);
  await page.click('#note-clock'); await wait(600);
  await page.click('#tr-clear'); await wait(600);
  check('ไม่เตือนงานนี้ → remind_at ว่าง · เวลาบนปุ่มหาย', (await remindOfTask()) === null && !(await page.locator('#note-clock b').count()));
  // แตะแจ้งเตือน "ถึงเวลาทำ …" → #/note/<id> = เปิดหน้าโน้ตงานนั้น
  await page.goto(BASE + '#/me/set'); await page.waitForSelector('.mlist'); await wait(300);
  await page.goto(BASE + '#/note/' + tid); await wait(1800);
  check('ลิงก์จากแจ้งเตือน #/note/<id> → เปิดหน้าโน้ตของงานนั้น', await page.evaluate(() => document.body.classList.contains('note-mode')) && /ความทรงจำ/.test(await page.locator('#pane-note .ft h2').textContent()) && /#\/home$/.test(page.url()));

  // ---- 0.23.1 ถามครั้งแรก: กล่องแบบระบบ "อนุญาต / ไม่อนุญาต" ----
  const Q = await device(browser, {}, true);
  await wait(1800);
  const askedAtOpen = await Q.page.locator('.pa').count();
  await saveDated(Q.page);
  check('เปิดแอปเฉย ๆ ไม่ถาม · บันทึกงานแรกที่มีวันส่ง → กล่อง "เตือนก่อนส่ง…ไหม?" + ปุ่มไว้ทีหลัง/เตือนฉัน', !askedAtOpen && await Q.page.locator('.pa').isVisible() && await Q.page.locator('#pa-yes').isVisible() && await Q.page.locator('#pa-no').isVisible());
  await shot(Q.page, 'pa-1-ask');
  const nSub = calls.filter(c => c.p === '/rest/v1/rpc/push_subscribe').length;
  await Q.page.click('#pa-yes'); await wait(900);
  { const r = await Q.page.evaluate(() => { const t = window.__sabaii.state.tasks.find(x => x.title === 'ใบงาน 7'), d = t.remind_at && new Date(t.remind_at); return { d: !!d, future: d > new Date(), h: d && d.getHours(), auto: t.remind_auto, toast: document.getElementById('toast').textContent }; });
    check('0.99.27 แตะ "เตือนฉัน" → ตั้งเวลาเตือนให้งานนั้นจริง (หนึ่งทุ่มก่อนวันส่ง · เลยแล้ว = 7 โมงเช้าวันส่ง) + บอกเวลา', r.d && r.future && [19, 7].includes(r.h) && r.auto === true && /จะเตือน/.test(r.toast), JSON.stringify(r)); }
  await Q.page.goto(BASE + '#/me/set'); await Q.page.waitForSelector('.mlist'); await wait(300);
  check('แตะ "อนุญาต" → ขออนุญาตของระบบ → ลงทะเบียนเครื่อง · กล่องหาย · แถว = เปิด', calls.filter(c => c.p === '/rest/v1/rpc/push_subscribe').length === nSub + 1
    && !(await Q.page.locator('.pa').count()) && (await rowValue(Q.page)) === 'เปิด');
  await Q.page.reload(); await Q.page.waitForSelector('.mlist'); await wait(1800);
  check('เปิดแอปครั้งต่อไป → ไม่ถามซ้ำ', !(await Q.page.locator('.pa').count()));
  const R = await device(browser, {}, true);
  await wait(1800); await saveDated(R.page); await R.page.click('#pa-no'); await wait(500);
  await R.page.goto(BASE + '#/me/set'); await R.page.waitForSelector('.mlist'); await wait(300);
  check('แตะ "ไม่อนุญาต" → ปิดกล่อง ไม่ขออนุญาต · แถว = ปิด', !(await R.page.locator('.pa').count()) && (await R.page.evaluate(() => sessionStorage.getItem('fake-perm'))) === null && (await rowValue(R.page)) === 'ปิด');
  await R.page.reload(); await R.page.waitForSelector('.mlist'); await wait(1800);
  check('ไม่อนุญาตแล้ว → ไม่ถามซ้ำ (เปิดเองได้ที่หน้าฉัน)', !(await R.page.locator('.pa').count()));

  // iPhone (Safari ไม่ได้เพิ่มลงหน้าจอโฮม)
  const I = await device(browser, { ...devices['iPhone 13'], serviceWorkers: 'block' }, true);
  await openRow(I.page);
  check('iPhone ยังไม่เพิ่มลงหน้าจอโฮม → บอกวิธีเพิ่ม 3 ขั้น · สวิตช์กดไม่ได้', await I.page.locator('.nios').isVisible() && (await I.page.locator('.nios li').count()) === 3
    && await I.page.locator('#nt-sw').isDisabled());
  await shot(I.page, 'nt-3-ios');

  check('ไม่มี error ใน console', !A.errors.length && !I.errors.length && !Q.errors.length && !R.errors.length, [...A.errors, ...I.errors, ...Q.errors, ...R.errors].join(' | '));
  check('iPhone ที่ยังไม่เพิ่มลงหน้าจอโฮม → ไม่ถาม (ขออนุญาตไม่ได้)', !(await I.page.locator('.pa').count()));
  await browser.close();
  const ok = results.filter(Boolean).length;
  console.log(`\nรวม ${ok}/${results.length} ผ่าน`);
  process.exit(ok === results.length ? 0 : 1);
})();
