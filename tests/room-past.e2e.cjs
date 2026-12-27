// 0.99.48 การ์ดของห้องที่เลยวันแล้ว: สอบออกจากฟีดทันที · การบ้านออกหลังเลย 24 ชม. · เลขแดงไม่นับ · ยังดูได้ในแท็บงาน
//   node tests/room-past.e2e.cjs [โฟลเดอร์เก็บภาพ]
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
const mk = (id, title, subject, n, x = {}) => ({ id, title, subject, due_date: day(n), mine: false, by: 'เพื่อน1', by_id: 'f1', state: 'live', yes: [], no: 0, kind: 'task', owners: [],
  created_at: old(60 * 24 * 4), going: [], cant: 0, note: null, photo: null, done_by: [], done: 0, doing: [], status: 'todo', likes: 0, liked: false, ...x });
const cards = [mk('exam', 'สอบภาษาอังกฤษครูแอน อย่าลืมอ่านหนังสือ', 'อังกฤษ', -1), mk('exam0', 'สอบย่อยบทที่ 4', 'ฟิสิกส์', 0), mk('exam9', 'Quiz คำศัพท์', 'อังกฤษ', -9),
  mk('hw1', 'ใบงานเมื่อวาน', 'ชีวะ', -1), mk('hw2', 'ใบงานสองวันก่อน', 'เคมี', -2), mk('hwdo', 'รายงานที่กำลังทำ', 'สังคม', -5, { status: 'doing' }),
  mk('next', 'เคลียชีทภาษาไทยถึงหน้า 34', 'ไทย', 3)];
const room = { id: 'r1', name: 'ม.5/2', code: 'K4M2AX', kind: 'class', theme: {}, my_notify: 'all', my_chat_notify: 'mention', head: ME, is_head: true, my_role: 'head', muted_until: null };
const SHOTS = process.argv[2];

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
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
    if (name === 'room_view') { out = JSON.parse(JSON.stringify({ room, members: people, cards })); }
    if (name === 'room_card_set') { await wait(300); const c = cards.find(c => c.id === b.p_card); c.status = b.p_status; c.done_by = b.p_status === 'done' ? [ME] : []; c.done = c.done_by.length; out = null; }
    if (name === 'room_seen' || name === 'room_chat_read') out = null;
    if (name === 'room_chat_card') out = 'ch-' + b.p_card;
    if (name === 'room_chat_channels') out = cards.map(c => ({ id: 'ch-' + c.id, name: c.title, locked: false, pos: 1000, card: c.id, unread: 0, mention: 0, last: null }));
    if (name === 'room_chat_list') out = [];
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: out == null ? '' : JSON.stringify(out) }).catch(() => {});
  });
  let topic; const M = { metas: [{ phx_ref: 'x' }] };
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => { ws.onMessage(raw => { const m = JSON.parse(raw); if (m.event !== 'phx_join') return; topic = m.topic;
    ws.send(JSON.stringify({ topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } })); ws.send(JSON.stringify({ topic, event: 'presence_state', payload: { [ME]: M } })); }); });

  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
  await page.goto('https://sabaii.test/#/room');
  await page.waitForSelector('.rx'); await wait(2500);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }

  await page.evaluate(() => document.querySelector('#toast')?.classList.remove('show')); await wait(400);
  const shot = async n => { if (!SHOTS) return; for (const t of ['light', 'dark']) { await page.evaluate(t => window.sabaiiTheme.apply(t), t); await wait(700); await page.screenshot({ path: path.join(SHOTS, `${n}-${t}.png`) }); } await page.evaluate(() => window.sabaiiTheme.apply('light')); await wait(300); };
  const feed = () => page.locator('.rx-list [data-card]').evaluateAll(x => x.map(e => e.dataset.card).sort().join());
  const tabN = async () => Number(await page.locator('[data-tab="tasks"] .rm2-tn').innerText());

  check('ฟีด: สอบที่ผ่านแล้วกับการบ้านที่เลย 24 ชม. ไม่อยู่ · สอบวันนี้ เลยเมื่อวาน กำลังทำ ยังอยู่', await feed() === 'exam0,hw1,hwdo,next', await feed());
  check('เลขแดงนับเท่ากับงานในฟีด', await tabN() === 4, await tabN());
  check('สตอรี่ของเพื่อนไม่มีสอบที่ผ่านแล้ว', await page.locator('.rm-sto .sy-ring').count() === 2);
  check('ท้ายฟีดบอกว่างานเลยกำหนดอยู่ไหน', (await page.locator('.rp-end').innerText()).includes('เลยกำหนด 1 งาน'), await page.locator('.rp-end').innerText());
  await shot('1-feed');
  await page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = p.scrollHeight; }); await shot('2-feed-end');

  await page.evaluate(() => { document.querySelector('#page').scrollTop = 0; document.querySelector('[data-tab="tasks"]').click(); }); await wait(500);
  const late = await page.locator('.rm-sec.rs-late + .rm-group').innerText();
  check('แท็บงาน: เลยกำหนดมีแต่การบ้าน', late.includes('ใบงานเมื่อวาน') && late.includes('ใบงานสองวันก่อน') && !/สอบ|Quiz/.test(late), late.replace(/\n/g, ' '));
  check('เลขที่ "ต้องทำ" ไม่นับสอบที่ผ่านแล้ว', (await page.locator('.rm-lanes [aria-selected="true"] sup').getAttribute('aria-label') || await page.locator('.rm-lanes [aria-selected="true"] sup').innerText()).includes('4'));
  const fold = page.locator('#rm-past');
  check('สอบที่ผ่านแล้วพับไว้ท้ายสุด', (await fold.innerText()).includes('สอบที่ผ่านไปแล้ว · 2') && await page.locator('#rm-pastlist').isHidden());
  await fold.scrollIntoViewIfNeeded(); await fold.click(); await wait(600);
  const past = page.locator('#rm-pastlist');
  check('แตะแล้วกาง · เมื่อวานก่อน · ไม่มีวงติ๊ก ไม่แดง', /ภาษาอังกฤษ[^]*เมื่อวาน[^]*Quiz/.test(await past.innerText()) && await past.locator('.rm-tick, .late').count() === 0, (await past.innerText()).replace(/\n/g, ' '));
  check('ชื่องานในแถวพับกว้างเต็มแถว (ไม่มีวงติ๊กก็ไม่โดนบีบ)', (await past.locator('.rm-ct').first().boundingBox()).width > 250);
  await page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = p.scrollHeight; }); await shot('3-tasks-open');
  await fold.click(); await wait(600); check('แตะอีกทีพับ', await past.isHidden());
  await page.evaluate(() => { document.querySelector('#page').scrollTop = 0; document.querySelector('.rm-findbtn').click(); }); await wait(200);
  await page.locator('#rm-q').fill('quiz'); await wait(700);
  check('ค้นหาเจอสอบเก่าแล้วเห็นเลย ไม่ต้องกางเอง', await page.locator('.rm-oldc', { hasText: 'Quiz' }).isVisible());
  await page.locator('.rm-findbtn').click(); await wait(600);

  // หน้าโพสต์: สอบที่ผ่านแล้วไม่ใช่ "เลยกำหนด"
  await fold.click(); await wait(500); await past.locator('.rm-card').first().click(); await page.click('#rm-talk'); await page.waitForSelector('.chx-due'); await wait(400);
  check('หน้าโพสต์ของสอบ: ไม่แดง ไม่ขึ้นว่าเลยกำหนด', await page.locator('.chx-due.late').count() === 0 && await page.locator('.chx-due').innerText() === 'สอบไปแล้ว เมื่อวาน', await page.locator('.chx-due').innerText());

  // ฟีดว่าง: ยังมีงานเลยกำหนดที่ไม่ได้ส่ง = ไม่บอกว่าส่งครบ
  const reopen = async keep => { const all = cards.splice(0); cards.push(...all.filter(c => keep.includes(c.id))); await page.reload(); await page.waitForSelector('[data-tab="feed"]'); await wait(2500); await page.evaluate(() => document.querySelector('[data-tab="feed"]').click()); await wait(400); return page.locator('.rm-empty').innerText(); };
  let t = await reopen(['exam', 'hw2']); check('ฟีดว่างแต่มีงานค้าง → บอกว่าอยู่ไหน', t.includes('ไม่มีงานใหม่ในฟีด') && t.includes('1 งาน'), t.replace(/\n/g, ' '));
  t = await reopen(['exam']); check('เหลือแต่สอบที่ผ่านแล้ว → ไม่มีงานค้าง', t.includes('ไม่มีงานค้างแล้ว'), t.replace(/\n/g, ' '));
  check('ไม่มี error ในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(`\nผ่าน ${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
