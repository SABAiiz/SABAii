// 0.99.73 เตือนสองส่วน (อัตโนมัติ + ตั้งเวลาเอง) ในเบราว์เซอร์จริง — Supabase/AI/PushManager ปลอม · นาฬิกาตั้งไว้ จันทร์ 4 ม.ค. 2027 16:30
//   node tests/remind-auto.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), BASE = 'https://sabaii.test/', SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const results = [], wait = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra && !ok ? '  — ' + extra : ''}`); };
const NOW = new Date('2027-01-04T16:30:00+07:00');

async function device(browser, { ready = true, dark = false, lang = '' } = {}) {
  const calls = [], errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', reducedMotion: 'reduce' });
  const session = { ...SESSION, expires_at: NOW.getTime() + 9e8 };
  await ctx.addInitScript(({ s, dark, lang }) => {
    localStorage.setItem('sabaii-auth', s);
    for (const [k, v] of Object.entries({ 'sabaii-onboarded': '1', 'sabaii-terms:test-user': '2026-12-03', 'sabaii-push-asked': '1', 'sabaii-push': '1' })) localStorage.setItem(k, v);
    if (dark) localStorage.setItem('sabaii.theme', 'dark'); if (lang) localStorage.setItem('sabaii.lang', lang);
    const sub = { endpoint: 'https://push.example/dev1', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'P', auth: 'A' } }; }, async unsubscribe() { return true; } };
    if (!window.PushManager) window.PushManager = function () {};
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    if (navigator.serviceWorker) Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve({ pushManager: { getSubscription: async () => sub, subscribe: async () => sub } }) });
  }, { s: JSON.stringify(session), dark, lang });
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
    return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname, h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: h });
    const body = req.postData() ? JSON.parse(req.postData()) : null; calls.push({ p, body });
    const json = (v, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: h, body: JSON.stringify(v) });
    if (p === '/rest/v1/rpc/remind_ready') return ready ? json(true) : json({ message: 'no function' }, 404);
    if (p === '/functions/v1/ai-task') return json({ plans: Object.fromEntries(body.tasks.map(t => [t.id, /โมเดล/.test(t.title) ? { min: 240, lead: [4], morning: true, step: 'ซื้อดินน้ำมัน' } : { min: 30, lead: [], morning: false, step: '' }])) });
    if (p === '/rest/v1/items') return json([]);
    if (p === '/rest/v1/rpc/sync_push') return json(0);
    return json({});
  });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  const page = await ctx.newPage();
  await page.clock.install({ time: NOW });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/me/set'); await page.waitForSelector('.mlist');
  await page.locator('#ob-skip').click(); await page.locator('#onboard').waitFor({ state: 'hidden' });
  const add = list => page.evaluate(async l => (await window.__sabaii.addTasks(l)).map(t => t.id), list);
  const open = async id => { await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await page.evaluate(i => window.__ui.openNotes(i), id); await wait(700); await page.click('#note-clock'); await wait(500); };
  const close = async () => { await page.keyboard.press('Escape'); await wait(350); };
  const shot = async n => { if (SHOTS) { await wait(300); await page.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const text = s => page.locator(s).first().textContent().then(x => x.replace(/\s+/g, ' ').trim(), () => '');
  return { ctx, page, calls, errors, add, open, close, shot, text };
}
const SEED = [
  { title: 'โมเดลเซลล์พืช', subject_name: 'ชีววิทยา', type: 'homework', due_date: '2027-01-11', description: 'ทำจากดินน้ำมัน ส่งพร้อมป้ายชื่อ' },
  { title: 'ใบงาน 7', subject_name: 'คณิตศาสตร์', type: 'homework', due_date: '2027-01-06' },
  { title: 'บท 3 พันธะเคมี', subject_name: 'เคมี', type: 'exam', due_date: '2027-01-08' },
  { title: 'งานครู Classroom', type: 'homework', due_date: '2027-01-07', source: 'classroom' },
];

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());

  const main = async () => {
    const A = await device(browser), { page } = A;
    const [model, sheet7, exam] = await A.add(SEED);
    await wait(300); await page.clock.runFor(20_000); await wait(700);
    const ai = A.calls.filter(c => c.p === '/functions/v1/ai-task');
    check('จดงานแล้ว AI ดูให้เองครั้งเดียวเป็นชุด · งานจาก Classroom ไม่ส่งไป', ai.length === 1 && ai[0].body.mode === 'remind' && ai[0].body.tasks.length === 3 && !JSON.stringify(ai[0].body).includes('งานครู'), JSON.stringify(ai.map(c => c.body)));
    await page.evaluate(i => window.__sabaii.patchTask(i, { description: 'x' }), sheet7); await page.clock.runFor(20_000); await wait(300);
    check('แก้รายละเอียด = ไม่ถาม AI ซ้ำ', A.calls.filter(c => c.p === '/functions/v1/ai-task').length === 1);

    await A.open(model);
    const rows = await A.text('.tr-auto p');
    check('งานใหญ่: ล่วงหน้า 4 วัน · คืนก่อนส่ง · เช้าวันส่ง ในบรรทัดเดียว', /^พฤ\. 19:00 · อา\. 17:30 · 11 ม\.ค\. 06:30$/.test(rows), rows);
    check('มีครบสองส่วน: เตือนอัตโนมัติ · ตั้งเวลาเอง · ป้ายใต้ปุ่มบอกรอบต่อไป', await A.text('.tr-auto h3') === 'เตือนอัตโนมัติ' && await A.text('.tr-own h3') === 'ตั้งเวลาเอง' && (await A.text('#note-clock b')).includes('19:00'));
    const fit = await page.evaluate(() => { const m = document.querySelector('.modal.show, .modal'), r = m.getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.width <= innerWidth; });
    check('ไม่ล้นจอ', fit); await A.shot('1-two-parts'); await A.close();

    // ---- ชนกัน ----
    await A.open(sheet7);
    check('การบ้านปกติ = คืนก่อนส่งครั้งเดียว', await A.text('.tr-auto p') === 'พรุ่งนี้ 19:00', await A.text('.tr-auto p'));
    await page.fill('#tr-text', 'พรุ่งนี้ 2 ทุ่ม'); await page.click('#tr-set'); await wait(500);
    check('ตั้งเองคืนเดียวกัน → หลบให้เงียบ ๆ ไม่มีข้อความเพิ่ม', !(await page.locator('#tr-note').count()) && await A.text('#tr-ok') === 'พรุ่งนี้ 20:00', await A.text('#tr-ok')); await A.shot('2-clash');
    await page.click('#tr-done'); await wait(350); await page.click('#note-clock'); await wait(400);
    check('เปิดดูอีกครั้ง: อัตโนมัติบอกว่าใช้เวลาที่ตั้งเอง · เวลาที่ตั้งเองอยู่ครบ', /ใช้เวลาที่ตั้งเองแทน/.test(await A.text('.tr-auto')) && /พรุ่งนี้ 20:00/.test(await A.text('.tr-cur')), await A.text('.tr-auto')); await A.shot('3-manual-wins');
    await A.close();
    await A.open(exam);
    await page.fill('#tr-text', 'พรุ่งนี้ 20:05'); await page.click('#tr-set'); await wait(400);
    check('ตั้งใกล้กับที่ตั้งเองของงานอื่น → บอกชื่องาน', /ใกล้กับที่ตั้งเตือน "ใบงาน 7" ไว้ 20:00/.test(await A.text('#tr-note')), await A.text('#tr-note'));
    await page.click('#tr-done'); await wait(350); await page.click('#note-clock'); await wait(400);
    await page.click('#tr-clear'); await wait(400); await page.click('#note-clock'); await wait(400);
    check('ลบเวลาที่ตั้งเอง → อัตโนมัติกลับมาเอง', !(await page.locator('.tr-cur').count()) && (await A.text('.tr-auto p')).split(' · ').length === 2, await A.text('.tr-auto'));
    await page.click('#tr-auto'); await wait(400);
    check('ปิดเฉพาะงานนี้ → เหลือเฉพาะที่ตั้งเอง', !(await page.locator('.tr-auto p').count()) && await page.evaluate(i => window.__sabaii.state.tasks.find(t => t.id === i).remind_off, exam) === true);
    await page.click('#tr-auto'); await wait(400); check('เปิดกลับได้', (await A.text('.tr-auto p')).split(' · ').length === 2); await A.close();

    // ---- ตั้งค่า ----
    await page.goto(BASE + '#/me/set'); await page.waitForSelector('.mlist'); await wait(300);
    await page.locator('.list-btn', { hasText: 'การแจ้งเตือน' }).click(); await wait(400);
    check('หน้าตั้งค่า: สวิตช์อัตโนมัติ', await page.locator('#nt-auto').getAttribute('aria-checked') === 'true'); await A.shot('4-settings');
    await page.click('#nt-auto'); await wait(400);
    check('ปิดทั้งแอป → เก็บในบัญชี', await page.evaluate(() => window.__sabaii.state.prefs.remind_auto) === 'off');
    await page.clock.runFor(3000); await wait(500);
    check('ค่าปิดซิงก์ขึ้นบัญชี (เซิร์ฟเวอร์อ่านจากตรงนี้)', A.calls.some(c => c.p === '/rest/v1/rpc/sync_push' && (c.body.p_items || []).some(i => i.kind === 'pref' && i.id === 'remind_auto' && i.data?.value === 'off')));
    check('ไม่มี error ใน console', !A.errors.length, A.errors.join(' | ')); await A.ctx.close();
  };
  const old = async () => {
    const B = await device(browser, { ready: false }), { page } = B, [id] = await B.add([SEED[1]]);
    await page.clock.runFor(20_000); await B.open(id);
    check('เซิร์ฟเวอร์ยังไม่พร้อม → ไม่โชว์ส่วนอัตโนมัติ ไม่เรียก AI', !(await page.locator('.tr-auto, .tr-own h3').count()) && await page.locator('#tr-text').isVisible() && !B.calls.some(c => c.p === '/functions/v1/ai-task'));
    check('แบบเดิม: ไม่มี error', !B.errors.length, B.errors.join(' | ')); await B.ctx.close();
  };
  const dark = async () => {
    const D = await device(browser, { dark: true }), { page } = D, [id] = await D.add(SEED);
    await wait(300); await page.clock.runFor(20_000); await wait(500); await D.open(id); await D.shot('5-dark'); await D.close();
    // จอ 360 ทั้งไทยและอังกฤษ: ไม่มีอะไรล้นกล่องตั้งเวลาเอง
    await page.setViewportSize({ width: 360, height: 740 });
    const over = () => page.evaluate(() => { const b = document.querySelector('.tr-own').getBoundingClientRect(); return [...document.querySelectorAll('.tr-own button, .tr-own input, .tr-auto p, .tr-kinds button')].filter(e => { const r = e.getBoundingClientRect(); return r.right > b.right || r.left < b.left || (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1); }).map(e => e.textContent || e.id); });
    await D.open(id); check('จอ 360 ไทย ไม่ล้น', !(await over()).length, (await over()).join()); await D.shot('7-360'); await D.close();
    await page.evaluate(() => localStorage.setItem('sabaii.lang', 'en')); await page.reload(); await wait(500); await D.open(id);
    check('จอ 360 อังกฤษ ไม่ล้น · แปลครบ', !(await over()).length && !/[ก-๙]/.test(await D.text('.tr-own')), (await over()).join() + await D.text('.tr-own')); await D.shot('8-360-en'); await D.close();
    await page.evaluate(() => localStorage.removeItem('sabaii.lang')); await page.reload(); await page.setViewportSize({ width: 390, height: 844 }); await wait(300);
    await page.goto(BASE + '#/me/set'); await page.waitForSelector('.mlist'); await wait(300); await page.locator('.list-btn', { hasText: 'การแจ้งเตือน' }).click(); await wait(400); await D.shot('6-dark-settings');
    check('ธีมมืด: ไม่มี error', !D.errors.length, D.errors.join(' | ')); await D.ctx.close();
  };
  await Promise.all([main(), old(), dark()].map(p => p.catch(e => check('รันจนจบ', false, e.message))));
  await browser.close();
  const ok = results.filter(Boolean).length; console.log(`\nรวม ${ok}/${results.length} ผ่าน`); process.exit(ok === results.length ? 0 : 1);
})();
