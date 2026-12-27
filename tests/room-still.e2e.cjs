// 0.99.26 หน้าห้องต้องนิ่ง: เหตุการณ์เบื้องหลัง (เพื่อนเข้าออก · โหลดซ้ำ) ไม่สร้างหน้าใหม่ · แตะแล้วติดเสมอ · ติ๊กแล้วไม่เด้งกลับ
//   node tests/room-still.e2e.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = process.env.SABAII_ROOT || path.join(__dirname, '..'), ME = SESSION.user.id;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const results = [], wait = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra !== '' ? '  — ' + extra : ''}`); };
const day = n => { const d = new Date(Date.now() + n * 864e5); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
const old = min => new Date(Date.now() - min * 60e3 - 5e3).toISOString();

const people = Array.from({ length: 12 }, (_, i) => ({ id: i ? 'f' + i : ME, name: i ? 'เพื่อน' + i : 'ฉัน', avatar: null, me: !i, head: !i, role: i ? 'member' : 'head', muted: false, seen: old(200) }));
const cards = Array.from({ length: 14 }, (_, i) => ({ id: 'c' + i, title: 'งานที่ ' + i, subject: 'ฟิสิกส์', due_date: day(3 + i), mine: false, by: 'เพื่อน' + (i % 11 + 1), by_id: 'f' + (i % 11 + 1), state: 'live', yes: [], no: 0, kind: 'task', owners: [],
  created_at: old(60 * 30 + i * 60), going: [], cant: 0, note: null, photo: null, done_by: [], done: 0, doing: [], status: 'todo', likes: 0, liked: false }));
const room = { id: 'r1', name: 'ม.5/2', code: 'K4M2AX', kind: 'class', theme: {}, my_notify: 'all', my_chat_notify: 'mention', head: ME, is_head: true, my_role: 'head', muted_until: null };
let slowView = 0;

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('https://*.supabase.co/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname, headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const b = req.postDataJSON?.() || {}, name = p.split('/').pop();
    let out = p === '/rest/v1/items' ? [] : name === 'sync_push' ? 0 : {};
    if (name === 'room_mine') out = [{ id: room.id, name: room.name, code: room.code, members: people.length, kind: 'class', theme: {}, notify: 'all', fresh: 0 }];
    if (name === 'room_view') { out = JSON.parse(JSON.stringify({ room, members: people, cards })); if (slowView) await wait(slowView); }
    if (name === 'room_card_set') { await wait(300); const c = cards.find(c => c.id === b.p_card); c.status = b.p_status; c.done_by = b.p_status === 'done' ? [ME] : []; c.done = c.done_by.length; out = null; }
    if (name === 'room_seen') out = null;
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: out == null ? '' : JSON.stringify(out) }).catch(() => {});
  });
  let sock, topic; const M = { metas: [{ phx_ref: 'x' }] };
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => { sock = ws; ws.onMessage(raw => { const m = JSON.parse(raw); if (m.event !== 'phx_join') return; topic = m.topic;
    ws.send(JSON.stringify({ topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } })); ws.send(JSON.stringify({ topic, event: 'presence_state', payload: { [ME]: M } })); }); });
  const push = (event, payload) => sock.send(JSON.stringify({ topic, event, payload }));
  const join = id => push('presence_diff', { joins: { [id]: M }, leaves: {} }), leave = id => push('presence_diff', { joins: {}, leaves: { [id]: M } });
  const poll = () => push('broadcast', { event: 'cards', payload: {} }); // เพื่อนติ๊ก/เพิ่มการ์ด = โหลดใหม่ (ทางเดียวกับทุก 30 วิ)

  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('https://sabaii.test/#/room');
  await page.waitForSelector('.rx'); await wait(2500);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }

  // นับชิ้นที่ถูกสร้างใหม่ในหน้าห้อง
  await page.evaluate(() => { window.__n = 0; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) window.__n += 1 + n.querySelectorAll('*').length; }).observe(document.querySelector('#page'), { childList: true, subtree: true }); });
  const made = async f => { await page.evaluate(() => { window.__n = 0; }); await f(); await wait(900); return page.evaluate(() => window.__n); };
  const total = await page.evaluate(() => document.querySelectorAll('#page *').length);

  await page.evaluate(() => { const s = document.querySelector('.rm-sto'); s.scrollLeft = 160; document.querySelector('#page').scrollTop = 300; });
  let n = await made(async () => { for (const id of ['f1', 'f2', 'f3']) { join(id); await wait(120); } });
  check('เพื่อนเข้าออนไลน์ 3 คน → แก้แค่ตัวเลข ไม่สร้างทั้งหน้า', n > 0 && n < 20, `${n} ชิ้น จากทั้งหน้า ${total}`);
  check('ตัวเลขออนไลน์เปลี่ยนจริง', (await page.locator('.rm-online .on').innerText()) === 'ออนไลน์ 4', await page.locator('.rm-online .on').innerText());
  await wait(3200);
  n = await made(async () => { poll(); });
  check('โหลดซ้ำเบื้องหลัง ข้อมูลเหมือนเดิม → ไม่แตะหน้าเลย', n === 0, `${n} ชิ้น`);
  check('แถววงสตอรี่กับหน้ายังอยู่ตรงที่เลื่อนไว้', await page.evaluate(() => document.querySelector('.rm-sto').scrollLeft === 160 && document.querySelector('#page').scrollTop === 300),
    await page.evaluate(() => document.querySelector('.rm-sto').scrollLeft + ' / ' + document.querySelector('#page').scrollTop));

  // นิ้วแตะค้างอยู่ ระหว่างนั้นหน้าถูกสั่งวาดใหม่ → ปุ่มใต้นิ้วต้องยังอยู่ แตะแล้วติด
  await wait(3200); cards[0].title = 'ชื่อใหม่'; // การ์ดใบที่กำลังกดเปลี่ยนพอดี
  await page.evaluate(() => { document.querySelector('#page').scrollTop = 0; document.querySelector('[data-card="c0"] .rp-b.done').scrollIntoView({ block: 'center' }); });
  const b = await page.locator('[data-card="c0"] .rp-b.done').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); poll(); leave('f1'); await wait(500); await page.mouse.up(); await wait(100);
  const c0 = async () => page.evaluate(() => { const x = document.querySelector('[data-card="c0"] .rp-b.done'); return x ? x.getAttribute('aria-pressed') : 'gone'; });
  check('แตะ "ส่งแล้ว" ระหว่างข้อมูลใหม่มา → แตะติด', await c0() !== 'false', await c0());
  await wait(1500); check('ถึงเซิร์ฟเวอร์จริง', cards[0].status === 'done', cards[0].status);

  // แท็บงาน: ข้อมูลเก่าที่ขอไว้ก่อนแตะ ต้องไม่ทับสิ่งที่เพิ่งกด
  await page.locator('.rm2-tabs [data-tab="tasks"]').click(); await wait(3500);
  slowView = 1500; poll(); await wait(150);
  const tick = page.locator('.rm-card.row', { hasText: 'งานที่ 1' }).first();
  const title = await tick.locator('.rm-tap').innerText(), id = cards.find(c => title.startsWith(c.title)).id;
  await page.evaluate(id => { window.__back = 0; let gone = false; window.__iv = setInterval(() => { const here = !!document.querySelector(`.rm-card.row:not(.fk-bye) .rm-tick[aria-label^="${id} ·"]`); if (!here) gone = true; else if (gone) window.__back++; }, 16); }, title.trim());
  await tick.locator('.rm-tick').click(); await wait(1700); slowView = 0; await wait(2000);
  check('ติ๊กแล้วไม่เด้งกลับมาเป็นยังไม่ส่ง', await page.evaluate(() => { clearInterval(window.__iv); return window.__back; }) === 0 && cards.find(c => c.id === id).status === 'done', `${title.trim()} · เด้งกลับ ${await page.evaluate(() => window.__back)} เฟรม`);

  // ปุ่มที่ใช้ชิ้นเดิมต้องถือข้อมูลล่าสุด (รายละเอียดเปลี่ยน แต่หน้าตาแถวไม่เปลี่ยน)
  const c9 = cards[9]; c9.note = 'อ่านบทที่ 9'; await wait(3200); poll(); await wait(800);
  await page.locator('.rm-card.row', { hasText: 'งานที่ 9' }).click(); await wait(500);
  check('แถวเดิม → เปิดแผ่นแล้วเห็นรายละเอียดล่าสุด', (await page.locator('.modal').innerText()).includes('อ่านบทที่ 9'));
  await page.keyboard.press('Escape'); await wait(400);
  // ค้นหา: พิมพ์ค้างไว้ เพื่อนเข้าออก ช่องต้องไม่หลุด
  await page.locator('.rm-findbtn').click(); await page.locator('#rm-q').click(); await page.keyboard.type('งาน'); await wait(400);
  join('f5'); await wait(300); await page.keyboard.type('ที่ 9'); await wait(500);
  check('พิมพ์ค้นหาต่อได้ระหว่างเพื่อนเข้าออก', await page.locator('#rm-q').inputValue() === 'งานที่ 9' && await page.locator('.rm-card.row:not(.fk-bye)').count() === 1, await page.locator('#rm-q').inputValue());
  check('ไม่มี error ในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(`\nผ่าน ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
