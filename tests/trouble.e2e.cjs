// 0.99.71 บอกตอนมีปัญหา: ห้องหายไป · ซิงก์ไม่ผ่าน · แจ้งเตือนของงานที่ลบแล้ว · เปิดข้อมูลไม่ได้
//   node tests/trouble.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2], BASE = 'https://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const room = (id, name) => ({ id, name, code: 'K4M2AX', members: 1, kind: 'class', theme: {}, notify: 'all', fresh: 0 });

async function open(browser, { broken = false } = {}) {
  const srv = { rooms: [room('r1', 'ม.4/2'), room('r2', 'ชมรมหุ่นยนต์')], fail: 0, items: [], breakDb: broken };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); }, typeof SESSION === 'string' ? SESSION : JSON.stringify(SESSION));
  await ctx.route(BASE + '**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    let body = fs.readFileSync(f);
    if (srv.breakDb && f.endsWith('src/main.js')) body = body.toString().replace('await store.load();', "throw new Error('Internal error opening backing store');");
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body });
  });
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname, headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return json({});
    if (p === '/rest/v1/items') return srv.fail ? json({ code: 'XX000', message: 'server broke' }, 400) : json(srv.items.filter(i => i.seq > Number((new URL(req.url()).searchParams.get('seq') || '').replace('gt.', ''))));
    if (p.endsWith('/rpc/sync_push')) return json(0);
    if (p.endsWith('/rpc/room_mine')) return json(srv.rooms);
    if (p.endsWith('/rpc/room_leave')) { const id = req.postDataJSON().p_room; srv.rooms = srv.rooms.filter(r => r.id !== id); return json(null); }
    if (p.endsWith('/rpc/room_view')) { const r = srv.rooms.find(x => x.id === req.postDataJSON().p_room);
      return r ? json({ room: { ...r, my_notify: 'all', my_chat_notify: 'mention' }, members: [{ id: 'test-user', name: 'มินนี่', avatar: null, me: true, head: false, role: 'member' }], cards: [] }) : json({ code: '42501', message: 'ไม่ได้อยู่ในห้องนี้' }, 403); }
    return json(p.includes('/rpc/') ? null : []);
  });
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, () => {});
  const page = await ctx.newPage(); page.setDefaultTimeout(6000); srv.errors = []; page.on('pageerror', e => srv.errors.push(e.message));
  return { ctx, page, srv };
}

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const { page, srv } = await open(browser);
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/trouble-${n}.png` }); };
  const theme = async (p, t) => { await p.evaluate(t => { localStorage.setItem('sabaii.theme', t); window.sabaiiTheme.apply(); }, t); await wait(700); };
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await wait(900); };
  const toast = () => page.locator('#toast').textContent();
  const quiet = () => page.evaluate(() => { const t = document.querySelector('#toast'); t.classList.remove('show'); t.textContent = ''; });
  const sync = () => page.evaluate(async () => { document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 700)); });
  await page.goto(BASE + '#/home'); await page.waitForFunction(() => window.__sabaii);
  await page.locator('#ob-skip').click({ timeout: 9000 }); await wait(2000);

  // ---- แจ้งเตือนของงานที่ลบแล้ว
  const id = await page.evaluate(async () => { const s = window.__sabaii; const [a, b] = await s.addTasks([{ title: 'ใบงานสมการ', draft_key: 'a' }, { title: 'งานอื่น', draft_key: 'b' }]); await s.removeTask(a.id); return a.id; });
  await go('#/note/' + id);
  check('งานที่ลบแล้ว: บอกว่าถูกลบ + ปุ่มกู้คืน', /งานนี้ถูกลบไปแล้ว/.test(await toast()) && /กู้คืน/.test(await toast()), await toast());
  await shot(page, 'deleted'); await theme(page, 'dark'); await shot(page, 'deleted-dark'); await theme(page, 'light');
  await page.locator('#toast button').click(); await wait(800);
  check('กู้คืนจากแจ้งเตือน: งานกลับมา', await page.evaluate(id => !window.__sabaii.state.tasks.find(t => t.id === id).deleted_at, id));
  await quiet(); await go('#/note/ไม่มีจริง%'); await wait(600);
  check('ไม่มีงานนี้เลย: บอก ไม่เปิดงานอื่น', /ไม่เจองานนี้/.test(await toast()), await toast());
  // งานที่เพิ่งจดจากอีกเครื่อง: ยังไม่มีในเครื่อง → ซิงก์แล้วเปิด
  const row = await page.evaluate(id => { const t = structuredClone(window.__sabaii.state.tasks.find(t => t.id === id)); t.id = 'far-1'; t.title = 'งานจากมือถืออีกเครื่อง'; t.updated_at = new Date().toISOString(); return t; }, id);
  srv.items = [{ kind: 'task', id: 'far-1', data: row, deleted: false, seq: 5, updated_at: row.updated_at }];
  await quiet(); await go('#/note/far-1'); await wait(1200);
  check('งานจากอีกเครื่อง: ซิงก์ก่อนแล้วเปิด ไม่บอกว่าไม่เจอ', await page.evaluate(() => window.__sabaii.state.tasks.some(t => t.id === 'far-1')) && !/ไม่เจอ/.test(await toast()), await toast());

  // ---- ซิงก์ไม่ผ่าน
  await go('#/home'); await quiet(); srv.fail = 1; await sync();
  const chip = page.locator('.net-chip.warn:visible');
  check('ซิงก์ล้มครั้งเดียว: ยังไม่กวน', await chip.count() === 0);
  await sync();
  check('ซิงก์ล้มสองรอบ: ป้ายขึ้น แตะได้สูง 44px', await chip.count() === 1 && (await chip.locator('button').boundingBox()).height >= 44, await chip.textContent().catch(() => ''));
  await wait(400); await shot(page, 'sync'); await theme(page, 'dark'); await shot(page, 'sync-dark'); await theme(page, 'light');
  await chip.locator('button').click(); await wait(700);
  check('แตะป้าย: เห็นสาเหตุ', await page.locator('.modal').count() === 1); await shot(page, 'sync-why');
  await page.keyboard.press('Escape'); await wait(600); await sync();
  check('เรื่องเดิม: ไม่ขึ้นซ้ำ', await chip.count() === 0);
  await go('#/me/set'); check('ตั้งค่า: สถานะซิงก์เป็นสีแดง', await page.locator('#me-sync.bad').count() === 1);
  srv.fail = 0; await sync(); check('ซิงก์ผ่านแล้ว: กลับเป็นปกติ', await page.locator('#me-sync.bad').count() === 0);
  await page.locator('.list-btn', { hasText: 'แจ้งปัญหา' }).click(); await wait(600);
  check('แจ้งปัญหา: มีอีเมล + ลิงก์เขียน', /^mailto:.+@.+subject=/.test(await page.locator('.modal a.btn.primary').getAttribute('href'))); await shot(page, 'help');
  await theme(page, 'dark'); await shot(page, 'help-dark'); await theme(page, 'light'); await page.keyboard.press('Escape'); await wait(600);

  // ---- ห้องหายไป
  await go('#/room'); await wait(900); await quiet();
  srv.rooms = srv.rooms.filter(r => r.id !== 'r1');
  await go('#/home'); await wait(300); await go('#/room/r1'); await wait(1300);
  check('โดนเอาออก: บอกชื่อห้อง', /ไม่ได้อยู่ในห้อง ม\.4\/2 แล้ว/.test(await toast()), await toast());
  check('โดนเอาออก: ห้องที่เหลือขึ้นแทน', /ชมรมหุ่นยนต์/.test(await page.locator('#page').textContent()));
  await shot(page, 'room'); await theme(page, 'dark'); await shot(page, 'room-dark'); await theme(page, 'light');
  check('หน้าไม่พัง', !srv.errors.length, srv.errors.join(' | '));

  // ---- เปิดข้อมูลไม่ได้
  const f = await open(browser, { broken: true }); await f.page.goto(BASE + '#/home'); await f.page.locator('.fatal').waitFor(); await wait(900);
  check('เปิดข้อมูลไม่ได้: มีลองอีกครั้ง + แจ้งปัญหา', await f.page.locator('.fatal button').isVisible() && /backing/.test(await f.page.locator('.fatal a').getAttribute('href')));
  await shot(f.page, 'fatal'); await theme(f.page, 'dark'); await shot(f.page, 'fatal-dark');
  f.srv.breakDb = false; await f.page.locator('.fatal button').click(); await f.page.waitForFunction(() => window.__sabaii, null, { timeout: 8000 }).catch(() => {});
  check('ลองอีกครั้งแล้วเปิดได้', await f.page.evaluate(() => !!window.__sabaii && !document.querySelector('.fatal')));

  // ---- 0.99.78 Safari อ่านฐานพลาดชั่วคราวตอนเปิดแอป (WebKit 282093) → ลองใหม่เอง ไม่ขึ้นหน้าเปิดไม่ได้
  const g = await open(browser);
  await g.page.addInitScript(() => { const real = IDBObjectStore.prototype.getAll, seen = new Set(); window.missed = 0;
    IDBObjectStore.prototype.getAll = function (...a) { if (!seen.has(this.name)) { seen.add(this.name); window.missed++; throw new DOMException('Error looking up record in object store by key range', 'UnknownError'); } return real.apply(this, a); }; });
  await g.page.goto(BASE + '#/home'); await g.page.waitForFunction(() => window.__sabaii || document.querySelector('.fatal'));
  check('อ่านฐานพลาดครั้งแรก: แอปเปิดได้เอง', await g.page.evaluate(() => window.missed >= 6 && !!window.__sabaii && !document.querySelector('.fatal')) && !g.srv.errors.length, g.srv.errors.join(' | '));
  await browser.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
