// เปลี่ยนบัญชีบนเครื่องเดียวกัน (Playwright · Supabase ปลอม แยกข้อมูลตามบัญชี)
//   node tests/switch.e2e.cjs [โฟลเดอร์เก็บภาพ]
// งานเดิมขึ้นบัญชีครบแล้ว = สลับให้เลย ไม่ถาม · ยังมีของค้างส่ง = ถามก่อนเสมอ · งานของสองบัญชีห้ามปนกัน
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), BASE = 'https://sabaii.test/', SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const A = 'mint@example.com', B = 'mind@example.com', cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

// ---------- Supabase ปลอม: token = อีเมล ----------
const rows = { [A]: new Map(), [B]: new Map() }; let seq = 0, pushDown = false;
async function supa(route) {
  const req = route.request(), u = new URL(req.url()), p = u.pathname, who = (req.headers().authorization || '').replace('Bearer ', '');
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  if (p === '/auth/v1/otp') return json(200, {});
  if (p === '/auth/v1/verify') return json(200, { access_token: body.email, refresh_token: 'RT', expires_in: 3600, user: { id: 'id-' + body.email, email: body.email, user_metadata: {} } });
  if (p === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
  if (p === '/rest/v1/items') { const after = Number(u.searchParams.get('seq').replace('gt.', '')); return json(200, [...rows[who].values()].filter(r => r.seq > after).sort((a, b) => a.seq - b.seq)); }
  if (p === '/rest/v1/rpc/sync_push') {
    if (pushDown) return json(503, {});
    for (const it of body.p_items) rows[who].set(it.kind + ':' + it.id, { kind: it.kind, id: it.id, data: it.deleted ? null : it.data, deleted: !!it.deleted, updated_at: it.updated_at, seq: ++seq });
    return json(200, body.p_items.length);
  }
  if (p === '/rest/v1/profiles') return json(200, [{ id: 'id-' + who, onboarded_at: '2026-01-01T00:00:00Z', display_name: who.split('@')[0] }]);
  return json(404, { message: 'not in fake' });
}
const cloudTasks = who => [...rows[who].values()].filter(r => r.kind === 'task' && !r.deleted).map(r => r.data.title).sort().join();

async function newDevice(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('https://*.supabase.co/**', supa);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // กล่องถามขึ้นเมื่อไหร่ก็จับได้ แม้หน้าโหลดใหม่ทันที
  await ctx.exposeFunction('__asked', () => { page.asked++; }); page.asked = 0; page.boots = 0; page.on('load', () => page.boots++);
  await ctx.addInitScript(() => new MutationObserver(() => { const c = document.querySelector('.confirm'); if (c && !c.__seen) { c.__seen = 1; if (/บัญชีอื่น/.test(c.textContent)) window.__asked(); } }).observe(document, { childList: true, subtree: true }));
  return { ctx, page, errors };
}
async function login(page, email) {
  page.asked = 0; page.boots = 0;
  await page.waitForSelector('#login'); await page.click('#acc-email'); await page.fill('#acc-email-in', email); await page.click('#acc-send');
  await page.waitForSelector('#acc-code-in', { state: 'visible' }); await page.fill('#acc-code-in', '12345678');
}
/** รอจนแอปเปิดด้วยบัญชีนี้และเจ้าของข้อมูลในเครื่องตรงกัน · ไม่ถึงใน 8 วิ = false */
const settled = async (page, email) => { for (const end = Date.now() + 8000; Date.now() < end; await wait(150)) if (await ready(page, email)) return true; return false; };
const ready = (page, email) => page.evaluate(async email => {
  if (!window.__sabaii || document.querySelector('#login, .confirm')) return false;
  if (JSON.parse(localStorage.getItem('sabaii-auth') || 'null')?.user?.email !== email) return false;
  const db = await new Promise(res => { const r = indexedDB.open('sabaii'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
  if (!db) return false;
  const all = s => new Promise(res => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); });
  try { const meta = await all('meta'), out = await all('outbox'); return meta.find(m => m.key === 'owner')?.value === 'id-' + email && !out.length; } finally { db.close(); }
}, email).catch(() => false); // หน้ากำลังโหลดใหม่ = ยังไม่พร้อม
const titles = page => page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at).map(t => t.title).sort().join());
const add = (page, title) => page.evaluate(title => window.__sabaii.addTasks([{ title, subject_name: 'คณิตศาสตร์' }]), title);
/** การเข้าสู่ระบบหายไปโดยไม่ได้กดออก (หมดอายุ / ออกที่หลังบ้านซึ่งใช้การเข้าสู่ระบบเดียวกัน) */
const lose = async page => { await page.evaluate(() => localStorage.removeItem('sabaii-auth')); await page.reload(); };

async function main(browser) { // หลุดจากระบบ → เข้าอีกบัญชี (มีอีกแท็บเปิดค้างอยู่ด้วย)
  const { ctx, page, errors } = await newDevice(browser);
  await page.goto(BASE); await login(page, A); await settled(page, A); await add(page, 'งานของมิ้นท์'); await wait(300);
  check('เตรียม: งานของบัญชีแรกขึ้นบัญชี', await settled(page, A) && cloudTasks(A) === 'งานของมิ้นท์', cloudTasks(A));
  const other = await ctx.newPage(); await other.goto(BASE); await other.waitForFunction(() => window.__sabaii);
  await lose(page); await login(page, B);
  const ok = await settled(page, B);
  check('หลุดจากระบบ → เข้าอีกบัญชี = เปิดแอปเลย ไม่ถาม', ok && !page.asked, `ถาม ${page.asked} · โหลดหน้า ${page.boots}`);
  if (SHOTS) { await wait(800); await page.screenshot({ path: `${SHOTS}/switch-1.png` }); }
  check('ไม่เห็นงานของบัญชีเดิม · ไม่ไหลขึ้นบัญชีใหม่', ok && await titles(page) === '' && cloudTasks(B) === '');
  if (!ok) return;
  await add(page, 'งานของมายด์'); await wait(300); await settled(page, B); await lose(page); await login(page, A);
  check('สลับกลับ = ไม่ถาม · งานเดิมกลับมาครบ', await settled(page, A) && !page.asked && await titles(page) === 'งานของมิ้นท์');
  check('งานสองบัญชีไม่ปนกัน', cloudTasks(A) === 'งานของมิ้นท์' && cloudTasks(B) === 'งานของมายด์', cloudTasks(A) + ' | ' + cloudTasks(B));
  // ----- ยังมีของค้างส่ง -----
  pushDown = true; await add(page, 'ยังไม่ขึ้นบัญชี'); await wait(300); await lose(page); await login(page, B);
  await page.waitForSelector('.confirm');
  check('มีงานค้างส่ง → ยังถามก่อน บอกว่าจะหาย', /ยังไม่ได้ส่งขึ้นบัญชีนั้น/.test(await page.locator('.confirm').textContent()));
  if (SHOTS) { await wait(400); await page.screenshot({ path: `${SHOTS}/switch-2-unsent.png` }); }
  await page.locator('.confirm button').first().click(); pushDown = false; await page.waitForSelector('#login'); await login(page, A);
  check('กดยกเลิก แล้วกลับเข้าบัญชีเดิม → งานที่ค้างไม่หาย ส่งขึ้นบัญชี', await settled(page, A) && cloudTasks(A) === 'งานของมิ้นท์,ยังไม่ขึ้นบัญชี', cloudTasks(A));
  check('ไม่มี error ใน console', !errors.length, errors.join(' | '));
}
async function normal(browser) { // กดออกจากระบบตามปกติ
  const { page } = await newDevice(browser);
  await page.goto(BASE); await login(page, B); await settled(page, B);
  await page.goto(BASE + '#/me/set'); await page.click('#me-out'); await page.locator('.confirm button').last().click();
  await page.waitForFunction(() => document.querySelector('#login') && !window.__sabaii); await wait(300);
  await login(page, 'mint@example.com');
  check('กดออกจากระบบ → เข้าอีกบัญชี = ไม่ถาม', await settled(page, A) && !page.asked, `ถาม ${page.asked}`);
}
(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  try { await main(browser); await normal(browser); } catch (e) { check('รันจบ', false, e.message); }
  await browser.close();
  const ok = results.filter(Boolean).length; console.log(`\nรวม ${ok}/${results.length} ผ่าน`); process.exit(ok === results.length ? 0 : 1);
})();
