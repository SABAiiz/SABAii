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
};
const REPORTS = [
  { kind: 'message', target: 'm1', count: 2, reasons: ['bully'], details: ['ด่าเพื่อนในห้อง'], snapshot: { body: 'แกมันโง่ที่สุดในห้อง' }, status: 'open', room: 'ม.2/3', author: { name: 'ต้น', username: 'ton', reported: 3 }, hidden: false, last: new Date().toISOString() },
  { kind: 'card', target: 'c1', count: 1, reasons: ['spam'], details: [], snapshot: { title: 'กดลิงก์นี้รับเงินฟรี', subject: 'คณิต' }, status: 'open', room: 'ม.2/3', author: { name: 'บอท', reported: 1 }, hidden: true, last: new Date(Date.now() - 3600e3).toISOString() },
];

let admin = true, notice = null; const calls = [];
async function supa(route) {
  const req = route.request(), p = new URL(req.url()).pathname;
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  calls.push([p, body]);
  if (p.startsWith('/rest/v1/rpc/hub_') && !admin) return json(403, { code: '42501', message: 'admin only' });
  if (p === '/rest/v1/rpc/hub_overview') return json(200, { ...OVERVIEW, notice: notice ? { ...notice } : OVERVIEW.notice });
  if (p === '/rest/v1/rpc/hub_reports') return json(200, body.p_status === 'open' ? REPORTS : []);
  if (p === '/rest/v1/rpc/hub_report_act') return json(200, { ok: true, reports: 2 });
  if (p === '/rest/v1/rpc/hub_notice_set') { notice = body.p_body ? { body: body.p_body, tone: body.p_tone, until_at: null, updated_at: new Date().toISOString() } : null; return json(200, notice || OVERVIEW.notice); }
  if (p === '/rest/v1/rpc/app_notice_get') return json(200, notice ? { body: notice.body, tone: notice.tone, v: 42 } : null);
  if (p === '/rest/v1/items') return json(200, []);
  if (p === '/rest/v1/rpc/sync_push') return json(200, 0);
  if (p === '/rest/v1/profiles') return json(200, [{ id: SESSION.user.id, onboarded_at: '2026-12-01T00:00:00Z', display_name: 'ทดสอบ' }]);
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
  if (signedIn) await ctx.addInitScript(s => { try { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); } catch {} }, JSON.stringify(SESSION));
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
  await shot(page, 'hub-0-not-admin');
  await ctx.close();

  // แอดมิน
  admin = true;
  ctx = await context(browser, true); page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + 'hub/');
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

  await page.click('a[data-t=notice]');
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
  check('ไม่มี error ในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  const ok = results.every(Boolean);
  console.log(`\n${results.filter(Boolean).length}/${results.length} ผ่าน`);
  process.exit(ok ? 0 : 1);
})();
