// SABAii Hub (/hub/) + ประกาศในแอป — Playwright · Supabase ปลอม · เสิร์ฟจาก dist/ (รัน sh scripts/build-site.sh ก่อน)
//   node tests/hub.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const DIST = path.join(__dirname, '..', 'dist');
const BASE = 'https://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };

const day = i => new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10);
const OVERVIEW = {
  at: new Date().toISOString(), me: { name: 'nado' }, today: day(13),
  goal: { all: 121, due_7d: 44, done_7d: 14, noted_7d: 56, open_now: 72, done_prev: 35, ontime_7d: 10, noted_prev: 51, due_7d_done: 12, overdue_now: 45, kids_overdue: 11, kids_noting_7d: 13 },
  days: [15, 3, 2, 15, 9, 4, 34, 7, 6, 2, 0, 7, 3, 0].map((noted, i) => ({ d: day(i), noted, done: [9, 0, 2, 9, 9, 3, 3, 5, 3, 5, 0, 0, 1, 0][i], signup: 1 })),
  users: { total: 24, admins: 1, new_7d: 16, active_1d: 6, active_7d: 23, onboarded: 18, active_30d: 24 },
  rooms: { total: 3, members: 11, msgs_7d: 15, cards_7d: 6, active_7d: 3 },
  social: { blocks: 0, friends: 2, shared_notes: 2 },
  push: { people: 6, devices: 8, sent_24h: 1, last_sent: new Date(Date.now() - 5 * 36e5).toISOString() },
  reports: { open: 3, open_items: 2, week: 3 },
  leaving: { d30: 1, total: 1, recent: [{ at: new Date(Date.now() - 2 * 864e5).toISOString(), age: 6, items: 4, reason: 'ใช้ไม่เป็น' }] },
  notice: { body: null, tone: 'info', until_at: null, updated_at: new Date().toISOString() },
  log: [],
  switches: { chat: { on: true }, rooms_new: { on: true } },
  errors: { open: 1, new_24h: 1, people_24h: 2 }, suspended: 0,
};
const REPORTS = [
  { kind: 'message', target: 'm1', count: 2, reasons: ['bully'], details: ['ด่าเพื่อนในห้อง'], snapshot: { body: 'แกมันโง่ที่สุดในห้อง' }, status: 'open', room: 'ม.2/3', author: { name: 'ต้น', username: 'ton', reported: 3 }, hidden: false, last: new Date().toISOString() },
  { kind: 'card', target: 'c1', count: 1, reasons: ['spam'], details: [], snapshot: { title: 'กดลิงก์นี้รับเงินฟรี', subject: 'คณิต' }, status: 'open', room: 'ม.2/3', author: { name: 'บอท', reported: 1 }, hidden: true, last: new Date(Date.now() - 3600e3).toISOString() },
];

let admin = true, notice = null; const calls = [];
// รหัส 2 ชั้นปลอม: token ระดับ aal1 ตอนเริ่ม · ยืนยันรหัส 123456 แล้วได้ token aal2
const jwt = aal => 'h.' + Buffer.from(JSON.stringify({ sub: SESSION.user.id, aal })).toString('base64url') + '.s';
let factors = [];
const USERS = [
  { id: 'u1', name: 'มิ้นท์', username: 'mint', email: 'mint@example.com', avatar: null, role: 'user', providers: ['google'], created: '2026-11-28T10:00:00Z', last_seen: new Date(Date.now() - 600e3).toISOString(), suspended: false, tasks: 26, done: 13, rooms: 2, friends: 1, reported: 0, push: true, onboarded: true },
  { id: 'u2', name: 'ต้น', username: 'ton', email: 'ton@example.com', avatar: null, role: 'user', providers: ['email'], created: '2026-12-01T10:00:00Z', last_seen: new Date(Date.now() - 2 * 864e5).toISOString(), suspended: false, tasks: 4, done: 0, rooms: 1, friends: 0, reported: 3, push: false, onboarded: true },
];
const ERRORS = [{ fp: 'f1', message: "TypeError: Cannot read properties of undefined (reading 'due_date')", stack: 'TypeError\n    at draw (home.js:10:5)', version: '0.53.0', page: '#/home', ua: 'Chrome Android (แอปที่ติดตั้ง)', count: 7, people: 2, people_7d: 2, first: new Date(Date.now() - 3600e3).toISOString(), last: new Date(Date.now() - 600e3).toISOString(), status: 'open' }];
async function supa(route) {
  const req = route.request(), p = new URL(req.url()).pathname;
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  calls.push([p, body]);
  const aal2 = (req.headers()['authorization'] || '').includes(jwt('aal2').split('.')[1]);
  if (p.startsWith('/rest/v1/rpc/hub_') && !admin) return json(403, { code: '42501', message: 'admin only' });
  if (p.startsWith('/rest/v1/rpc/hub_') && !aal2) return json(403, { code: '42501', message: 'mfa required' });
  if (p === '/auth/v1/user') return json(200, { id: SESSION.user.id, factors });
  if (p === '/auth/v1/factors' && req.method() === 'POST') { factors = [{ id: 'fac1', factor_type: 'totp', status: 'unverified' }]; return json(200, { id: 'fac1', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="4" height="4"/><rect x="6" y="6" width="4" height="4"/></svg>', secret: 'ABCDEFGHIJKL', uri: 'otpauth://totp/SABAii:test?secret=ABCDEFGHIJKL' } }); }
  if (p === '/auth/v1/factors/fac1/challenge') return json(200, { id: 'ch1' });
  if (p === '/auth/v1/factors/fac1/verify') {
    if (body.code !== '123456') return json(422, { error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
    factors = [{ id: 'fac1', factor_type: 'totp', status: 'verified' }];
    return json(200, { access_token: jwt('aal2'), refresh_token: 'RT2', expires_in: 3600, user: { id: SESSION.user.id, email: SESSION.user.email } });
  }
  if (p === '/rest/v1/rpc/hub_overview') return json(200, { ...OVERVIEW, notice: notice ? { ...notice } : OVERVIEW.notice });
  if (p === '/rest/v1/rpc/hub_reports') return json(200, body.p_status === 'open' ? REPORTS : []);
  if (p === '/rest/v1/rpc/hub_report_act') return json(200, { ok: true, reports: 2 });
  if (p === '/rest/v1/rpc/hub_notice_set') { notice = body.p_body ? { body: body.p_body, tone: body.p_tone, until_at: null, updated_at: new Date().toISOString() } : null; return json(200, notice || OVERVIEW.notice); }
  if (p === '/rest/v1/rpc/hub_switch_set') { OVERVIEW.switches[body.p_key] = { on: body.p_on }; return json(200, OVERVIEW.switches); }
  if (p === '/rest/v1/rpc/hub_users') return json(200, body.p_q === '!' ? USERS.filter(u => u.suspended) : USERS.filter(u => !body.p_q || (u.name + u.username + u.email).includes(body.p_q)));
  if (p === '/rest/v1/rpc/hub_user_set') { const u = USERS.find(x => x.id === body.p_user); u.suspended = body.p_action === 'suspend'; return json(200, u); }
  if (p === '/rest/v1/rpc/hub_errors') return json(200, ERRORS.filter(e => e.status === body.p_status));
  if (p === '/rest/v1/rpc/hub_error_set') { ERRORS.find(e => e.fp === body.p_fp).status = body.p_status; return json(200, null); }
  if (p === '/rest/v1/rpc/log_client_error') return json(200, null);
  if (p === '/rest/v1/rpc/app_notice_get') return json(200, notice ? { body: notice.body, tone: notice.tone, v: 42 } : null);
  if (p === '/rest/v1/items') return json(200, []);
  if (p === '/rest/v1/rpc/sync_push') return json(200, 0);
  if (p === '/rest/v1/profiles') return json(200, [{ id: SESSION.user.id, onboarded_at: '2026-12-01T00:00:00Z', display_name: 'ทดสอบ', role: admin ? 'admin' : 'user' }]);
  return json(200, {});
}
async function serve(route) {
  const u = new URL(route.request().url());
  let f = path.join(DIST, decodeURIComponent(u.pathname));
  if (!f.startsWith(DIST)) return route.fulfill({ status: 403 });
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'not found' });
  route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
}
async function context(browser, signedIn) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' });
  await ctx.route('https://sabaii.test/**', serve);
  await ctx.route('https://*.supabase.co/**', supa);
  if (!SHOTS) await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' })); // เก็บภาพ = ใช้ฟอนต์จริง
  if (signedIn) await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('sabaii-auth', s); sessionStorage.setItem('seeded', '1'); } } catch {} }, JSON.stringify({ ...SESSION, access_token: jwt('aal1') }));
  return ctx;
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } };

(async () => {
  if (!fs.existsSync(path.join(DIST, 'hub', 'index.html'))) { console.log('รัน sh scripts/build-site.sh ก่อน'); process.exit(1); }
  const browser = await chromium.launch();
  const errors = [];

  // ยังไม่เข้าสู่ระบบ → บอกให้เข้าในแอปก่อน
  let ctx = await context(browser, false), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + 'hub/');
  await page.waitForSelector('.gate h1');
  check('ไม่ได้เข้าสู่ระบบ = หน้าเข้าสู่ระบบก่อน', (await page.textContent('.gate h1')).includes('เข้าสู่ระบบก่อน'));
  check('ไม่ได้เข้าสู่ระบบ = ไม่เรียกข้อมูล hub เลย', !calls.some(([p]) => p.includes('hub_')));
  await ctx.close();

  // บัญชีธรรมดา → ฐานข้อมูลปฏิเสธ → บอกว่าไม่ใช่ผู้ดูแล ไม่โชว์ตัวเลข
  admin = false;
  ctx = await context(browser, true); page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + 'hub/');
  await page.waitForSelector('.gate h1');
  check('ไม่ใช่แอดมิน = ไม่เห็นตัวเลข', (await page.textContent('.gate h1')).includes('ยังไม่ใช่ผู้ดูแล') && !(await page.$('.lead')));
  check('ไม่ใช่แอดมิน = ไม่โชว์แท็บ', await page.isHidden('#tabs'));
  check('ไม่ใช่แอดมิน = ไม่ถูกชวนตั้งรหัส 2 ชั้น', !calls.some(([p]) => p.startsWith('/auth/v1/factors')));
  await shot(page, 'hub-0-not-admin');
  await ctx.close();

  // แอดมิน
  admin = true;
  ctx = await context(browser, true); page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + 'hub/');
  // รหัส 2 ชั้น: ยังไม่เคยตั้ง → หน้าตั้งค่า (QR + ปุ่มเพิ่มในแอป) → รหัสผิด → รหัสถูก → เข้า Hub
  await page.waitForSelector('.gate.setup');
  check('2 ชั้น: แอดมินที่ยังไม่ยืนยัน = ต้องตั้งก่อน ไม่เห็นตัวเลข', !(await page.$('.lead')) && !calls.some(([p]) => p === '/rest/v1/rpc/hub_overview'));
  check('2 ชั้น: มี QR และปุ่มเปิดแอป Authenticator', !!(await page.$('.qr')) && (await page.getAttribute('a[href^="otpauth:"]', 'href')).startsWith('otpauth://'));
  await shot(page, 'hub-7-mfa-setup');
  await page.fill('.otp', '000000'); await page.click('.gate > .acts .btn.ink');
  await page.waitForFunction(() => document.querySelector('.err')?.textContent);
  check('2 ชั้น: รหัสผิด = บอกชัด ไม่เข้า', (await page.textContent('.err')).includes('รหัสไม่ถูก') && !(await page.$('.lead')));
  await page.fill('.otp', '123456'); await page.click('.gate > .acts .btn.ink');
  await page.waitForSelector('.lead .ans');
  check('ภาพรวม: ส่งทัน 10 จาก 44 งาน = 44 ช่อง เต็ม 10', (await page.textContent('.lead .ans')).replace(/\s/g, '') === '10จาก44งาน' && (await page.$$('.cells i')).length === 44 && (await page.$$('.cells i.on')).length === 10);
  check('ภาพรวม: เตือนรายงานค้าง', (await page.textContent('.todo')).includes('ถูกรายงาน 2 ชิ้น'));
  check('ภาพรวม: กราฟ 14 วัน', (await page.$$('.bars > div')).length === 14);
  check('แท็บรายงานมีตัวเลขค้าง', (await page.textContent('#badge')) === '2' && await page.isVisible('#badge'));
  await page.waitForFunction(() => /\d+\.\d+\.\d+/.test(document.querySelector('#sys div:first-child b')?.textContent || ''));
  check('ภาพรวม: รุ่นที่ออนไลน์อยู่อ่านจาก sw.js', (await page.textContent('#sys div:first-child b')) === '0.53.0');
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1200);
  await shot(page, 'hub-1-overview');

  await page.click('a[data-t=reports]');
  await page.waitForSelector('.rep');
  check('รายงาน: 2 ชิ้น', (await page.$$('.rep')).length === 2);
  check('รายงาน: การ์ดที่ซ่อนอยู่มีปุ่มคืน', (await page.$$eval('.rep:nth-child(2) button', b => b.map(x => x.textContent))).includes('คืนให้ทุกคนเห็น'));
  await shot(page, 'hub-2-reports');
  await page.click('.rep:first-child .btn.red');
  await page.waitForFunction(() => document.querySelector('#toast')?.classList.contains('show'));
  const act = calls.find(([p]) => p.endsWith('hub_report_act'));
  check('ซ่อนข้อความ = เรียก hub_report_act ถูกชิ้น', act && act[1].p_kind === 'message' && act[1].p_target === 'm1' && act[1].p_action === 'hide');

  // ผู้ใช้: ค้นหา → แตะ → ระงับ
  page.on('dialog', d => d.accept());
  await page.click('a[data-t=users]');
  await page.waitForSelector('.person');
  check('ผู้ใช้: รายชื่อล่าสุด', (await page.$$('.person')).length === 2);
  await page.fill('.search', 'ton');
  await page.waitForFunction(() => document.querySelectorAll('.person').length === 1);
  await page.click('.person .who');
  await page.waitForSelector('.person.open .detail');
  check('ผู้ใช้: เห็นสรุป (งาน/โดนรายงาน) ไม่เห็นเนื้อหางาน', (await page.textContent('.detail')).includes('3 ครั้ง'));
  await shot(page, 'hub-5-users');
  await page.click('.detail .btn.red');
  await page.waitForSelector('.person .tag.red');
  const us = calls.find(([p]) => p.endsWith('hub_user_set'));
  check('ผู้ใช้: ระงับบัญชีถูกคน', us && us[1].p_user === 'u2' && us[1].p_action === 'suspend');

  await page.click('a[data-t=control]');
  await page.waitForSelector('.toggle');
  await page.click('.sw:first-child .toggle');
  await page.waitForSelector('.sw:first-child .toggle[aria-checked=false]');
  const swc = calls.find(([p]) => p.endsWith('hub_switch_set'));
  check('ควบคุม: ปิดแชททั้งแอป', swc && swc[1].p_key === 'chat' && swc[1].p_on === false);
  await page.waitForSelector('textarea');
  await page.fill('textarea', 'คืนนี้ 20:00 ปิดปรับปรุง 10 นาที งานที่จดไว้ไม่หาย');
  await page.click('.switch button:nth-child(2)');
  check('ประกาศ: ตัวอย่างโชว์ตามที่พิมพ์', (await page.textContent('.phone .notice p')).includes('ปิดปรับปรุง') && await page.$('.phone .notice.warn'));
  await shot(page, 'hub-3-notice');
  await page.click('.btn.ink');
  await page.waitForSelector('.state.live');
  const set = calls.find(([p]) => p.endsWith('hub_notice_set'));
  check('ประกาศ: บันทึกข้อความ + แบบสำคัญ', set && set[1].p_tone === 'warn' && set[1].p_body.includes('ปิดปรับปรุง'));

  await page.click('a[data-t=log]');
  await page.waitForSelector('.timeline');
  check('บันทึก: เหตุผลที่ลบบัญชี', (await page.textContent('main')).includes('ใช้ไม่เป็น'));
  await shot(page, 'hub-4-log');
  await page.click('.todo-link');
  await page.waitForSelector('.rep .code');
  check('ปัญหา: เห็นปัญหาในเครื่องเด็ก', (await page.textContent('.rep .code')).includes('due_date'));
  await shot(page, 'hub-6-errors');
  await page.click('.rep .acts .btn:nth-child(2)');
  await page.waitForSelector('.empty');
  check('ปัญหา: ทำเครื่องหมายแก้แล้ว', calls.some(([p, b]) => p.endsWith('hub_error_set') && b.p_status === 'fixed'));
  await page.click('a[data-t=home]');
  await page.waitForSelector('.lead');

  // แอป: เห็นประกาศ 1 ครั้ง ปิดแล้วไม่เด้งซ้ำ
  const app = await ctx.newPage();
  app.on('pageerror', e => errors.push(e.message));
  await app.goto(BASE + 'app/');
  const got = await app.waitForSelector('#app-notice.show', { timeout: 15000 }).catch(() => null);
  check('แอป: เห็นประกาศ', !!got && (await app.textContent('#app-notice p')).includes('ปิดปรับปรุง'));
  await shot(app, 'app-notice');
  if (got) {
    await app.click('#app-notice button');
    await app.waitForTimeout(400);
    await app.reload();
    await app.waitForTimeout(4500);
    check('แอป: ปิดแล้วไม่เด้งซ้ำ', !(await app.$('#app-notice')));
  }
  // แอปส่งปัญหาในเครื่องไป Hub เอง (ไม่ส่งรหัสงานในที่อยู่)
  await app.evaluate(() => { location.hash = '#/task/0f3c2a1b-1111-2222-3333-444455556666'; setTimeout(() => { throw new Error('ทดสอบพังในเครื่อง'); }); });
  await app.waitForTimeout(800);
  const le = calls.find(([p]) => p.endsWith('log_client_error'));
  check('แอป: ส่งปัญหาไป Hub (รุ่น + หน้า ไม่มีรหัส)', le && le[1].p_message.includes('ทดสอบพังในเครื่อง') && le[1].p_version === '0.53.0' && !/[0-9a-f]{16}/.test(le[1].p_page));
  errors.splice(errors.findIndex(e => e.includes('ทดสอบพังในเครื่อง')) >>> 0, 1);
  // เครื่องใหม่ (ตั้งรหัส 2 ชั้นไว้แล้ว) → ถามรหัส 6 หลัก · ครบ 6 หลักแล้วยืนยันเอง
  const ctx2 = await context(browser, true), p2 = await ctx2.newPage();
  p2.on('pageerror', e => errors.push(e.message));
  await p2.goto(BASE + 'hub/');
  await p2.waitForSelector('.gate .otp');
  check('2 ชั้น: เครื่องใหม่ถามรหัส', (await p2.textContent('.gate h1')).includes('ใส่รหัส 2 ชั้น'));
  await shot(p2, 'hub-8-mfa-code');
  await p2.type('.otp', '123456');
  await p2.waitForSelector('.lead');
  check('2 ชั้น: ใส่ครบ 6 หลักแล้วเข้า Hub เอง', true);
  await ctx2.close();
  check('ไม่มี error ในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(`\n${results.filter(Boolean).length}/${results.length} ผ่าน`);
  process.exit(ok ? 0 : 1);
})();
