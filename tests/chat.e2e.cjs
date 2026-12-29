// แชทของห้อง (0.35) ในเบราว์เซอร์จริง — Supabase + ช่องสดปลอมที่ทำ room_chat_* แบบในฐานข้อมูลจริง (supabase/migrations/20261202_0014_room_chat.sql)
//   node tests/chat.e2e.cjs [โฟลเดอร์เก็บภาพ]
// หน้าห้องมีแถว "แชทของห้อง" (เลขยังไม่อ่าน/@) → เปิดแชท → ข้อความ @ถึงฉันเด่น → พิมพ์ @ เลือกเพื่อน → ส่ง → อีโมจิ → ตอบกลับ → แก้ → ลบ
// → เพื่อนส่งมาสด ๆ (broadcast) + กำลังพิมพ์ → ช่องประกาศ 🔒 (สมาชิกพิมพ์ไม่ได้) → หัวห้องเพิ่มช่อง → ปุ่มย้อนกลับปิดแชท
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
// นโยบายความปลอดภัยเดียวกับเว็บจริง (vercel.json) — แชทต้องทำงานได้ภายใต้ CSP แบบเข้ม
const CSP = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers.flatMap(x => x.headers).find(x => x.key === 'Content-Security-Policy' && /wasm-unsafe-eval/.test(x.value)).value;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ME = SESSION.user.id;
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const ago = m => new Date(Date.now() - m * 60e3).toISOString();
const P = [[ME, 'มินนี่', face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), 'head', 0], ['f1', 'มายด์', face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), 'mod', 2],
  ['f2', 'ต้น', face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), 'scribe', 5], ['f3', 'น้ำ', face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), 'member', 9],
  ['f4', 'ปั้น', null, 'member', 300]];
const ROLE = process.env.CHAT_ROLE || 'head';
const VIEW = () => ({
  room: { id: 'room-m42', name: 'ม.4/2', code: 'K4M21X', kind: 'class', head: ROLE === 'head' ? ME : 'f1', is_head: ROLE === 'head', my_role: ROLE, muted_until: null },
  members: P.map(([id, name, avatar, role, m]) => ({ id, name, avatar, me: id === ME, head: id === ME ? ROLE === 'head' : role === 'head', role: id === ME ? ROLE : role, muted: false, seen: ago(m) })),
  cards: db.cards || [{ id: 'c2', title: 'แบบฝึกหัด 3.2 ข้อ 1–10', subject: 'ฟิสิกส์', due_date: ymd(1), created_at: ago(3000), note: 'ทำในสมุด เขียนวิธีทำด้วย\nส่งคาบแรกหน้าห้อง ห้ามลอกเพื่อน', mine: false, by: 'มายด์', state: 'live', source: null, yes: [], no: 0, my_vote: null,
    done: 2, done_by: ['f4', 'f3'], doing: ['f2'], status: db.cardStatus || 'todo', kind: 'task', owners: [] }],
});
const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };

// ---------------------------------------------------------------- แชทปลอม
const db = { chans: [{ id: 'ch-gen', name: 'ทั่วไป', locked: false, pos: 0 }, { id: 'ch-hw', name: 'การบ้าน', locked: false, pos: 1 }, { id: 'ch-ann', name: 'ประกาศ', locked: true, post_role: 'mod', pos: 2 }],
  msgs: [], reacts: [], reads: {}, calls: [] };
let seq = 0, clock = Date.now() - 3 * 3600e3;
const add = (ch, by, body, extra = {}) => { const m = { id: 'm' + (++seq), ch, by, body, photo: null, reply_to: null, mentions: [], at: new Date(clock += 60e3).toISOString(), edited: false, deleted: false, ...extra }; db.msgs.push(m); return m; };
add('ch-gen', 'f2', 'ใครทำแบบฝึกหัด 3.2 เสร็จแล้วบ้าง');
add('ch-gen', 'f2', 'ข้อ 7 งงมาก');
add('ch-gen', 'f1', 'เดี๋ยวคืนนี้มานั่งทำด้วยกันในโต๊ะยาว 1 นะ https://sabaii.app/app/');
add('ch-gen', 'f3', '@มินนี่ ครูบอกเลื่อนส่งเป็นวันศุกร์ใช่ไหม', { mentions: [ME] });
add('ch-hw', 'f2', 'อังกฤษ Unit 5 ส่งพรุ่งนี้');
add('ch-ann', 'f1', 'พรุ่งนี้ใส่ชุดพละมานะทุกคน');
db.reads[ME] = {};
const json = m => ({ id: m.id, ch: m.ch, by: m.by, at: m.at, q: !!m.q, best: m.best || null, body: m.deleted ? null : m.body, photo: m.deleted ? null : m.photo, edited: m.edited, deleted: m.deleted, mentions: m.mentions,
  reply: m.reply_to ? (r => ({ id: r.id, by: r.by, body: r.deleted ? null : r.body.slice(0, 120), photo: !!r.photo }))(db.msgs.find(x => x.id === m.reply_to)) : null,
  reactions: [...new Set(db.reacts.filter(x => x.msg === m.id).map(x => x.e))].map(e => ({ e, n: db.reacts.filter(x => x.msg === m.id && x.e === e).length, me: db.reacts.some(x => x.msg === m.id && x.e === e && x.user === ME) })) });
const unread = c => db.msgs.filter(m => m.ch === c.id && !m.deleted && m.by !== ME && m.at > (db.reads[ME][c.id] || '')).length;
function rpc(name, b) {
  db.calls.push([name, b]);
  switch (name) {
    case 'room_mine': return [{ id: 'room-m42', name: 'ม.4/2', code: 'K4M21X', members: P.length, kind: 'class', fresh: 0 }, ...(db.roomB ? [{ id: 'room-b', name: 'ชมรมดนตรี', code: 'MUS1CX', members: P.length, kind: 'club', fresh: 0 }] : [])];
    case 'room_view': return b.p_room === 'room-b' ? (v => ({ ...v, room: { ...v.room, id: 'room-b', name: 'ชมรมดนตรี', code: 'MUS1CX', kind: 'club' }, cards: [] }))(VIEW()) : VIEW();
    case 'room_chat_unread': return {};
    case 'room_chat_channels': if (b.p_room === 'room-b') return [{ id: 'chB-gen', name: 'ทั่วไป', locked: false, pos: 0, card: null, unread: 0, mention: 0, last: null }];
      return db.chans.map(c => ({ ...c, card: c.card || null,
      ask: (q => q && { id: q.id, by: q.by, body: q.body, at: q.at, answers: db.msgs.filter(a => a.ch === c.id && a.at > q.at && a.by !== q.by).length })(db.msgs.filter(m => m.ch === c.id && m.q && !m.best && !m.deleted).at(-1)), unread: unread(c), mention: db.msgs.filter(m => m.ch === c.id && !m.deleted && m.by !== ME && m.at > (db.reads[ME][c.id] || '') && m.mentions.includes(ME)).length,
      last: (m => m && { by: m.by, body: m.body.slice(0, 80), photo: !!m.photo, at: m.at })(db.msgs.filter(m => m.ch === c.id && !m.deleted).at(-1)) }));
    case 'room_chat_list': return db.msgs.filter(m => m.ch === b.p_channel && (!b.p_before || m.at < b.p_before)).slice(-50).map(json);
    case 'room_chat_read': db.reads[ME][b.p_channel] = new Date().toISOString(); return null;
    case 'room_chat_send': {
      const c = db.chans.find(x => x.id === b.p_channel) || { post_role: 'all' };
      const RK = { member: 0, scribe: 1, mod: 2, head: 3 }, NEED = { all: 0, scribe: 1, mod: 2, head: 3 };
      if (RK[ROLE] < NEED[c.post_role || (c.locked ? 'mod' : 'all')]) return { status: 403, body: { code: '42501', message: 'หัวข้อนี้ยศของคุณยังพิมพ์ไม่ได้ (อ่านและกดอีโมจิได้)' } };
      if (b.p_channel === 'chB-gen') db.sentB = (db.sentB || 0) + 1;
      clock = Math.max(clock, Date.now()); return json(add(b.p_channel, ME, b.p_body, { photo: b.p_photo, reply_to: b.p_reply, mentions: b.p_mentions || [], q: !!b.p_q }));
    }
    case 'room_chat_edit': Object.assign(db.msgs.find(m => m.id === b.p_msg), { body: b.p_body, edited: true }); return null;
    case 'room_chat_delete': Object.assign(db.msgs.find(m => m.id === b.p_msg), { deleted: true }); db.reacts = db.reacts.filter(x => x.msg !== b.p_msg); return null;
    case 'room_chat_react': db.reacts = db.reacts.filter(x => !(x.msg === b.p_msg && x.user === ME && x.e === b.p_emoji)); if (b.p_on) db.reacts.push({ msg: b.p_msg, user: ME, e: b.p_emoji }); return null;
    case 'room_chat_card': { let c = db.chans.find(x => x.card === b.p_card); if (!c) { c = { id: 'ch-card-' + b.p_card, name: 'แบบฝึกหัด 3.2', locked: false, pos: 1000, card: b.p_card }; db.chans.push(c); } return c.id; }
    case 'room_chat_best': db.msgs.find(m => m.id === b.p_q).best = b.p_answer; return null;
    case 'room_card_set': db.cardStatus = b.p_status; return null;
    case 'room_channel_add': { const c = { id: 'ch-' + (++seq), name: b.p_name, locked: !!b.p_locked, post_role: b.p_locked ? 'mod' : 'all', pos: db.chans.length }; db.chans.push(c); return c.id; }
    case 'room_channel_post_role': { const c = db.chans.find(x => x.id === b.p_channel);
      if (ROLE !== 'head' && (b.p_role === 'head' || c.post_role === 'head')) return { status: 403, body: { code: '42501', message: 'ตั้ง "หัวห้องเท่านั้น" ได้เฉพาะหัวห้อง' } };
      Object.assign(c, { post_role: b.p_role, locked: ['mod', 'head'].includes(b.p_role) }); return null; }
    case 'report_content': return { ok: true, user: db.msgs.find(m => m.id === b.p_id)?.by, hidden: false };
    case 'user_block': db.blocks = b.p_on ? [...new Set([...(db.blocks || []), b.p_user])] : (db.blocks || []).filter(x => x !== b.p_user); return null;
    case 'blocks_mine': return (db.blocks || []).map(id => ({ id, name: P.find(x => x[0] === id)?.[1] }));
    case 'room_channel_edit': { const c = db.chans.find(x => x.id === b.p_channel); c.name = b.p_name; if (b.p_locked != null) { c.locked = b.p_locked; c.post_role = b.p_locked ? 'mod' : 'all'; } return null; }
  }
  return {};
}

/** เปิดแอปกับหลังบ้านปลอม (tests/chat-social.e2e.cjs ใช้ด้วย) · dark = ธีมมืด */
async function boot({ dark = false } = {}) {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', hasTouch: true });
  await ctx.addInitScript(s => { try { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1'); } catch {} }, JSON.stringify(SESSION));
  if (dark) await ctx.addInitScript(() => { try { localStorage.setItem('sabaii.theme', 'dark'); } catch {} });
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f), headers: f.endsWith('.html') ? { 'content-security-policy': CSP } : {} });
  });
  let sock = null, topic = null; const casts = [], uploads = [];
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => { sock = ws; ws.onMessage(raw => {
    const m = JSON.parse(raw);
    if (m.event === 'broadcast') casts.push(m.payload);
    if (m.event !== 'phx_join') return;
    topic = m.topic;
    ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
    ws.send(JSON.stringify({ topic: m.topic, event: 'presence_state', payload: Object.fromEntries([ME, 'f1', 'f2', 'f3'].map(k => [k, { metas: [{ phx_ref: 'x' }] }])) }));
  }); });
  // 0.53.68 กั้นคำตอบไว้ก่อน (เทสต์ลำดับเวลาที่ชนกัน): hold[ชื่อ] = { open, late } · late = คิดคำตอบตอนปล่อย (ไม่ใช่ตอนขอ)
  const hold = {}, gate = name => { let open; const p = new Promise(r => { open = r; }); hold[name] = { p, open, late: false }; return hold[name]; };
  const aiCalls = [];
  await ctx.route('https://*.supabase.co/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (p.startsWith('/storage/v1/object/')) { // รูปในแชท: ส่งขึ้น = จำชื่อ · โหลด = รูปตัวอย่างในโปรเจกต์
      if (req.method() !== 'GET') { uploads.push(p); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"Key":"ok"}' }); }
      const pics = ['board', 'math', 'notes', 'sheet', 'desk'], n = [...p.replace('.s.jpg', '.jpg')].reduce((a, c) => a + c.charCodeAt(0), 0) % pics.length;
      return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: fs.readFileSync(path.join(ROOT, 'assets/landing/photos', pics[n] + '.jpg')) });
    }
    if (p === '/functions/v1/ai-task') { aiCalls.push(req.postDataJSON()); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ note: '', tasks: [{ title: 'แบบฝึกข้อ 7', subject: '', type: 'homework', due_date: '', due_time: '', details: '• ทำข้อ 7 ให้เสร็จ' }] }) }); }
    const m = p.match(/^\/rest\/v1\/rpc\/(room_\w+|report_content|user_block|blocks_mine)$/);
    if (m) {
      const body = req.postDataJSON() || {}, key = m[1] === 'room_chat_channels' ? m[1] + ':' + body.p_room : m[1], g = hold[key];
      let out = g?.late ? null : rpc(m[1], body);
      if (g) { delete hold[key]; await g.p; if (g.late) out = rpc(m[1], body); }
      if (out && out.status && out.body) return route.fulfill({ status: out.status, contentType: 'application/json', headers: cors, body: JSON.stringify(out.body) });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: out == null ? '' : JSON.stringify(out) });
    }
    const body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Content Security Policy|Refused to/.test(m.text())) errs.push('CSP: ' + m.text().slice(0, 160)); });
  const shot = async name => { if (SHOTS) { await page.evaluate(() => document.querySelectorAll('#toast').forEach(e => e.classList.remove('show'))); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  // 0.55 ไม่มีปุ่มแชทบนหน้าห้องแล้ว · แชทห้องยังเปิดได้จากลิงก์แจ้งเตือนเก่า (#/room/<ห้อง>/chat)
  const openRoomChat = async id => { await page.evaluate(r => { location.hash = '#/room/' + r + '/chat'; }, id); };

  const castIn = (event, payload) => sock.send(JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload } }));

  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state); await wait(600);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }
  return { browser, page, errs, shot, openRoomChat, castIn, casts, uploads, gate, aiCalls };
}
async function main() {
  const { browser, page, errs, shot, openRoomChat, castIn, casts, gate, aiCalls } = await boot();
  await page.evaluate(() => { location.hash = '#/room'; });
  await page.waitForSelector('.rm2-tabs', { timeout: 8000 }); await wait(600);
  // 0.55 เจ้าของ: "ไม่ต้องใช้ chat แล้ว เหมือน X พิมพ์ใต้เรื่อง" → ไม่มีปุ่มแชทบนหน้าห้อง · ใต้โพสต์ในฟีดมี "ตอบกลับ" เสมอ
  check('0.68 หน้าห้อง: ปุ่มแชท + ปุ่มโพสต์', await page.locator('#ch-open').count() === 1 && await page.locator('.rm2-acts .rm-q').count() === 2);
  check('หน้าห้องเดิมยังอยู่ (แท็บ ฟีด/งาน/คน/ไฟล์ + ปุ่มโพสต์)', await page.locator('.rm2-tabs button').count() === 4 && await page.locator('.rm-add').count() === 1);
  await page.evaluate(() => document.querySelector('.rm2-tabs [data-tab="tasks"]')?.click()); await wait(300);
  await shot('1-room');

  await openRoomChat('room-m42'); await page.waitForSelector('#chat.show .ch-msg'); await wait(500);
  check('เปิดแชท (จากลิงก์แจ้งเตือนเก่า): หัวข้อ ทั่วไป', /ทั่วไป/.test(await page.textContent('.ch-tab.on')) && /ม.4\/2/.test(await page.textContent('.ch-title')));
  check('ข้อความของคนเดียวกันติดกัน = ก้อนเดียว', await page.locator('.ch-msg.join').count() >= 1);
  check('ข้อความที่ @ถึงฉัน เด่น', await page.locator('.ch-msg.atme').count() === 1 && await page.locator('.ch-at.me').count() === 1);
  check('ลิงก์กดได้', await page.locator('.ch-text a[href^="https://sabaii.app"]').count() === 1);
  check('ป้ายยศข้างชื่อ (ผู้ดูแล/คนจด)', await page.locator('.ch-role').count() >= 2);
  const roleTxt = await page.locator('.ch-role').allInnerTexts();
  check('0.53.68 ป้ายยศ = ไอคอน + ชื่อยศ (ไม่พิมพ์ชื่อไอคอน "shield"/"edit" เป็นตัวหนังสือ)', roleTxt.some(t => t.trim() === 'ผู้ดูแล') && roleTxt.some(t => t.trim() === 'คนจด') && !roleTxt.some(t => /shield|edit|crown/.test(t)) && await page.locator('.ch-role svg').count() >= 2, roleTxt.join(','));
  check('อ่านแล้ว = room_chat_read', db.calls.some(c => c[0] === 'room_chat_read' && c[1].p_channel === 'ch-gen'));
  await shot('2-chat');

  // พิมพ์ @ → เลือกเพื่อน → ส่ง
  await page.fill('#ch-in', 'ได้เลย @ม'); await page.dispatchEvent('#ch-in', 'input');
  await page.waitForSelector('.ch-mention:not([hidden]) button');
  check('พิมพ์ @ = รายชื่อเพื่อนให้เลือก', /มายด์/.test(await page.textContent('.ch-mention')));
  await shot('3-mention');
  await page.click('.ch-mention button'); await page.type('#ch-in', 'มาด้วย');
  await page.click('#ch-send'); await wait(700);
  const sent = db.calls.filter(c => c[0] === 'room_chat_send').at(-1)?.[1];
  check('ส่งข้อความ + แท็กมายด์', sent?.p_body === 'ได้เลย @มายด์ มาด้วย' && JSON.stringify(sent?.p_mentions) === '["f1"]', JSON.stringify(sent));
  check('ข้อความขึ้นในแชท + บอกเพื่อนผ่านช่องสด', /ได้เลย/.test(await page.locator('.ch-msg').last().textContent()) && casts.some(c => c.event === 'chat'));

  // อีโมจิ + ตอบกลับ ข้อความของน้ำ
  const nam = page.locator('.ch-msg.atme');
  await nam.locator('.ch-text').click(); await page.waitForSelector('.ch-mbar'); await wait(300);
  await shot('4-actions');
  await page.click('.ch-mbar button[aria-label="ส่ง 👍"]'); await wait(500);
  check('กดอีโมจิ 👍 = ชิปใต้ข้อความ', await page.locator('.ch-msg.atme .ch-rx.me').count() === 1 && db.reacts.length === 1);
  await page.locator('.ch-msg.atme .ch-text').click(); await page.waitForSelector('.ch-mbar'); await wait(300);
  await page.click('.ch-mi:has-text("ตอบกลับ")'); await wait(400);
  check('ตอบกลับ = แถบ "ตอบ น้ำ"', /ตอบ\s*น้ำ/.test(await page.textContent('.ch-bar')));
  await page.fill('#ch-in', 'ใช่ ศุกร์นี้'); await page.keyboard.press('Enter'); await wait(700);
  check('ข้อความตอบกลับมีกล่องอ้างอิง', /น้ำ/.test(await page.locator('.ch-msg').last().locator('.ch-quote').textContent()) && db.msgs.at(-1).reply_to === nam_id());
  function nam_id() { return db.msgs.find(m => m.by === 'f3').id; }

  // แก้ + ลบ ของตัวเอง
  await page.locator('.ch-msg').last().locator('.ch-text').click(); await page.waitForSelector('.ch-mbar'); await wait(300);
  await page.click('.ch-mi:has-text("แก้ไข")'); await wait(400);
  await page.fill('#ch-in', 'ใช่ ศุกร์นี้ 🙌'); await page.click('#ch-send'); await wait(500);
  check('แก้ข้อความ = (แก้ไขแล้ว)', /แก้แล้ว/.test(await page.locator('.ch-msg').last().textContent()) && db.msgs.at(-1).edited);
  await page.locator('.ch-msg').last().locator('.ch-text').click(); await page.waitForSelector('.ch-mbar'); await wait(300);
  await page.click('.ch-mi:has-text("ยกเลิกการส่ง")'); await page.waitForSelector('.confirm'); await page.click('.confirm .btn.danger, .confirm button:has-text("ลบ")'); await wait(500);
  check('ลบ = "ข้อความถูกลบ"', /ข้อความถูกลบ/.test(await page.locator('.ch-msg').last().textContent()));

  // เพื่อนพิมพ์ + ส่งมาสด ๆ
  castIn('typing', { ch: 'ch-gen', id: 'f1' }); await wait(300);
  check('เพื่อนกำลังพิมพ์', /มายด์ กำลังพิมพ์/.test(await page.textContent('.ch-typing')));
  await shot('5-typing');
  add('ch-gen', 'f1', 'โอเค เจอกัน 2 ทุ่ม', { at: new Date(clock + 3600e3).toISOString() }); castIn('chat', { ch: 'ch-gen' }); await wait(900);
  check('ข้อความเพื่อนขึ้นทันที (ช่องสด)', /เจอกัน 2 ทุ่ม/.test(await page.locator('.ch-msg').last().textContent()));
  check('ข้อความใหม่มา = แถบพิมพ์หาย', !/กำลังพิมพ์/.test(await page.textContent('.ch-typing')));
  await shot('6-live');

  // หัวข้อคุย
  check('หัวข้อ 3 อัน + ยังไม่อ่าน', await page.locator('.ch-tab:not(.add)').count() === 3 && await page.locator('.ch-tab.new').count() >= 1);
  await page.click('.ch-tab:has-text("ประกาศ")'); await wait(700);
  check('หัวข้อประกาศ (หัวห้องพิมพ์ได้)', /ประกาศ/.test(await page.textContent('.ch-tab.on')) && await page.locator('#ch-in').count() === (ROLE === 'member' ? 0 : 1));
  await shot('7-announce');
  // 0.42 ยศเลือกได้ว่าใครพิมพ์: แตะแท็บที่เปิดอยู่ซ้ำ → แก้หัวข้อ → "หัวห้องเท่านั้น"
  if (ROLE === 'head' || ROLE === 'mod') {
    await page.click('.ch-tab.on'); await page.waitForSelector('.ch-who'); await wait(300);
    check('0.42 แก้หัวข้อ: เลือกได้ว่าใครพิมพ์ (ประกาศเดิม = ผู้ดูแลขึ้นไป)', await page.locator('.ch-who [data-who="mod"][aria-checked="true"]').count() === 1 && await page.locator('.ch-who button').count() === (ROLE === 'head' ? 4 : 3));
    await shot('7b-who');
    if (ROLE === 'head') { await page.click('.ch-who [data-who="head"]'); await page.click('#ch-cgo'); await wait(800);
      check('0.42 ตั้ง "หัวห้องเท่านั้น" → เก็บที่หัวข้อ · แท็บมี 👑', db.chans.find(c => c.id === 'ch-ann').post_role === 'head' && /หัวห้อง/.test(await page.getAttribute('.ch-tab.on', 'aria-label')) && await page.locator('.ch-tab.on .ch-lk svg').count() === 1); } // 0.53.68 ไอคอนมงกุฎ SVG (0.50)
    else { await page.keyboard.press('Escape'); await wait(350); }
  } else {
    check('0.42 สมาชิก: หัวข้อประกาศพิมพ์ไม่ได้ · บอกว่าใครพิมพ์ได้', await page.locator('#ch-in').count() === 0 && /ผู้ดูแลขึ้นไป/.test(await page.textContent('.ch-compose.off')));
  }
  if (ROLE !== 'member') {
  await page.click('.ch-tab.add'); await page.waitForSelector('#ch-cname'); await page.fill('#ch-cname', 'กีฬาสี'); await page.click('.ch-who [data-who="scribe"]'); await page.click('#ch-cgo'); await wait(900);
  check('0.42 หัวข้อใหม่ "คนจดขึ้นไป" พิมพ์ได้', db.chans.find(c => c.name === 'กีฬาสี')?.post_role === 'scribe');
  check('หัวห้องเพิ่มหัวข้อ กีฬาสี แล้วเข้าไปเลย', db.chans.some(c => c.name === 'กีฬาสี') && /กีฬาสี/.test(await page.textContent('.ch-tab.on')));
  check('หัวข้อว่าง (คนจดขึ้นไป) = บอกว่าใครพิมพ์ได้', /คนจดขึ้นไปพิมพ์ได้/.test(await page.textContent('.ch-list')), (await page.textContent('.ch-list')).slice(0, 120));
  await shot('8-newchan');
  } else check('สมาชิกไม่มีปุ่มเพิ่มหัวข้อ', await page.locator('.ch-tab.add').count() === 0);

  // ---------------- คุยใต้การ์ดงาน
  await page.goBack(); await wait(500);
  check('ยังไม่มีใครคุยเรื่องการ์ด = ไม่มีบรรทัดใต้การ์ด (ไม่รก)', await page.locator('.ch-talk').count() === 0);
  { const tab0 = await page.evaluate(() => document.querySelector('.rm2-tabs [aria-selected="true"]')?.dataset.tab); // 0.67.2 แตะโพสต์ในฟีด = หน้าโพสต์แบบ X: โพสต์เต็ม + เวลา + ตัวเลข + ปุ่มส่งแล้ว/ใส่งานฉัน/LINE + คำตอบข้างล่าง + ช่องตอบ
    await page.evaluate(() => document.querySelector('.rm2-tabs [data-tab="feed"]')?.click()); await wait(500);
    const t = (await page.locator('.rx-list .rx-title').first().innerText().catch(() => '')).trim();
    await page.locator('.rx-list .rx-txt').first().click(); await page.waitForSelector('#chat.show .chx-post', { timeout: 5000 }).catch(() => {}); await wait(700);
    check('0.67.2 แตะโพสต์ในฟีด → หน้าโพสต์แบบ X (ชื่องานเต็ม · เวลา · ตอบกลับ/คนส่ง · ปุ่มส่งแล้ว ใส่งานฉัน LINE · ช่องตอบ)', !!t && (await page.textContent('#chat .chx-title').catch(() => '')) === t
      && await page.locator('#chat .chx-meta').count() === 1 && /\d+\/\d+/.test(await page.textContent('#chat .chx-acts2 .rp-b.done, #chat .chx-acts2 .rp-going'))
      && await page.locator('#chat .chx-acts2 .rp-b.line').count() === 1 && await page.locator('#chat .ch-pmore').count() === 1 && await page.locator('#chat #ch-in').count() === 1, t);
    await shot('16-post-page');
    await page.goBack(); await wait(600);
    check('0.67.2 ย้อนกลับจากหน้าโพสต์ = กลับฟีด', await page.locator('#chat').count() === 0 && await page.locator('.rx-list').count() === 1);
    await page.evaluate(k => document.querySelector(`.rm2-tabs [data-tab="${k}"]`)?.click(), tab0 || 'feed'); await wait(400);
  }
  await page.locator('.rm-hero, .rm-card').first().click(); await page.waitForSelector('#rm-talk'); await wait(300);
  await page.click('#rm-talk'); await page.waitForSelector('#chat.show .ch-chips'); await wait(600);
  check('เปิดที่คุยของการ์ด (0.55 แบบ X): งานเป็นโพสต์ด้านบน ไม่มีแท็บหัวข้อ', /แบบฝึกหัด 3.2/.test(await page.textContent('.chx-post .chx-title')) && await page.locator('.ch-tab').count() === 0);
  check('ปุ่มถามสำเร็จรูป', await page.locator('.ch-chip').count() === 5);
  await shot('9-card-empty');
  await page.click('.ch-chip:has-text("ถามข้อ")'); await wait(300);
  check('ถามข้อ = แถบ "กำลังถาม" + ข้อ…', /กำลังถาม/.test(await page.textContent('.ch-bar')) && (await page.inputValue('#ch-in')) === 'ข้อ ');
  await page.type('#ch-in', '7 ทำยังไง หาความเร่งไม่ได้'); await page.keyboard.press('Enter'); await wait(700);
  const q = db.msgs.at(-1);
  check('ส่งเป็นคำถาม', q.q === true && q.body === 'ข้อ 7 ทำยังไง หาความเร่งไม่ได้' && await page.locator('.ch-msg.isq').count() === 1);
  // เพื่อนตอบ
  const ans = add(q.ch, 'f1', 'ใช้ v² = u² + 2as นะ', { at: new Date(clock + 7200e3).toISOString() });
  castIn('chat', { ch: q.ch }); await wait(900);
  await page.locator('.ch-msg:has-text("v²") .ch-text').click(); await page.waitForSelector('.ch-mi.good'); await wait(300);
  await shot('10-choose');
  await page.click('.ch-mi.good'); await wait(700);
  check('เลือกคำตอบที่ใช้ได้ = เขียว', q.best === ans.id && await page.locator('.ch-msg.isbest').count() === 1);
  await page.click('.ch-chip:has-text("ส่งวันไหน")'); await wait(700);
  check('ถามส่งวันไหน = แอปตอบจากการ์ด', /SABAii ตอบจากการ์ด/.test(await page.textContent('.ch-auto')) && /ส่งพรุ่งนี้/.test(await page.textContent('.ch-auto')) && /เสร็จแล้ว 2\/5/.test(await page.textContent('.ch-auto')));
  await shot('11-card-talk');
  await page.click('.ch-chip:has-text("เสร็จแล้ว")'); await wait(900);
  check('✅ เสร็จแล้ว = ติ๊กการ์ด + บอกเพื่อน', db.cardStatus === 'done' && db.msgs.at(-1).body === 'ทำเสร็จแล้ว');
  await page.goBack(); await wait(800);
  await page.click('.rm-lanes button:has-text("เสร็จ")'); await wait(400);
  check('หน้าห้อง: บรรทัดคุยใต้การ์ด', await page.locator('.ch-talk').count() === 1);
  await shot('12-room-talk');
  // คำถามที่ยังไม่มีคำตอบ = เหลือง "รอคำตอบ"
  add(q.ch, 'f2', 'ข้อ 9 ด้วย ใครทำได้บ้าง', { q: true, at: new Date(clock + 9000e3).toISOString() }); castIn('chat', { ch: q.ch }); await wait(1200);
  check('คำถามรอคำตอบ = บรรทัดเหลืองใต้การ์ด', await page.locator('.ch-talk.q').count() === 1 && /รอคำตอบ|ตอบแล้ว/.test(await page.textContent('.ch-talk')));
  await shot('13-room-ask');
  check('ปุ่มย้อนกลับปิดแชท กลับหน้าห้อง', await page.locator('#chat').count() === 0 && /#\/?room/.test(page.url()));

  // 0.41 รายงาน + บล็อก (Google Play: User Generated Content)
  await openRoomChat('room-m42'); await page.waitForSelector('#chat.show .ch-msg'); await wait(500);
  // 0.65 แชท → งาน: กดข้อความ → "เพิ่มเป็นงาน" → กล่องพิมพ์งานพร้อมข้อความ · AI สรุปชื่องาน + รายละเอียด
  await page.locator('.ch-msg:has-text("ข้อ 7 งงมาก") .ch-text').click(); await page.waitForSelector('.ch-mlist'); await wait(300);
  await page.click('.ch-mlist .ch-mi:has-text("เพิ่มเป็นงาน")'); await page.waitForSelector('.modal.show #add-text'); await wait(1200);
  check('0.65 แชท → เพิ่มเป็นงาน: กล่องพิมพ์งานมีข้อความจากแชท · AI ตั้งชื่องาน + รายละเอียด', (await page.inputValue('#add-text')) === 'ข้อ 7 งงมาก' && aiCalls.at(-1)?.text === 'ข้อ 7 งงมาก'
    && /แบบฝึกข้อ 7/.test(await page.textContent('.qpreview')) && /ทำข้อ 7 ให้เสร็จ/.test(await page.textContent('.qpreview')), await page.textContent('.qpreview'));
  await shot('15-chat-to-task');
  await page.keyboard.press('Escape'); await page.waitForSelector('.confirm'); await page.click('.confirm .btn.danger'); await wait(500);
  await page.locator('.ch-msg:has-text("ข้อ 7 งงมาก") .ch-text').click(); await page.waitForSelector('.ch-mlist'); await wait(300);
  check('เมนูข้อความของเพื่อน: มีรายงาน + บล็อก', await page.locator('.ch-mlist .ch-mi:has-text("รายงาน")').count() === 1 && await page.locator('.ch-mlist .ch-mi:has-text("บล็อก ต้น")').count() === 1);
  await page.click('.ch-mlist .ch-mi:has-text("รายงาน")'); await page.waitForSelector('.rp-reason'); await wait(400);
  check('กล่องรายงาน: ต้องเลือกเหตุผลก่อนส่ง', await page.locator('#rp-send').isDisabled() && await page.locator('.rp-reason').count() === 7);
  await page.click('.rp-reason[data-k="bully"]'); await page.fill('#rp-more', 'ด่าเพื่อนในห้อง');
  await shot('14-report');
  await page.click('#rp-send'); await page.waitForSelector('.confirm'); await wait(300);
  const rep = db.calls.filter(c => c[0] === 'report_content').at(-1)?.[1];
  const target = db.msgs.find(m => m.body === 'ข้อ 7 งงมาก');
  check('ส่งรายงานข้อความ + เหตุผล + รายละเอียด', rep?.p_kind === 'message' && rep?.p_id === target.id && rep?.p_reason === 'bully' && rep?.p_details === 'ด่าเพื่อนในห้อง', JSON.stringify(rep));
  check('รายงานแล้วถามต่อว่าจะบล็อกไหม', /บล็อก ต้น/.test(await page.textContent('.confirm')));
  await page.click('.confirm .btn.danger'); await wait(900);
  check('บล็อกแล้ว = user_block + ข้อความของต้นหายจากแชท', (db.blocks || []).includes('f2') && await page.locator('.ch-msg:has-text("ข้อ 7 งงมาก")').count() === 0);
  check('ข้อความของฉันไม่มีปุ่มรายงาน', await (async () => { await page.locator('.ch-msg.mine .ch-text').first().click(); await page.waitForSelector('.ch-mlist'); const n = await page.locator('.ch-mlist .ch-mi:has-text("รายงาน")').count(); await page.keyboard.press('Escape'); await wait(300); return n === 0; })());
  // 0.53.68 ส่งข้อความระหว่างที่รายการข้อความกำลังโหลด (deliver สลับข้อความรอส่งเป็นแถวจริงก่อนรายการกลับมา)
  for (const late of [false, true]) {
    const txt = late ? 'ชนกันรอบสอง' : 'ชนกันรอบแรก';
    const gs = gate('room_chat_send');
    await page.fill('#ch-in', txt); await page.click('#ch-send'); await wait(200);
    const gl = gate('room_chat_list'); gl.late = late; // late = รายการคิดหลังส่งเสร็จ (มีข้อความนี้แล้ว) · ไม่ late = รายการก่อนส่ง
    castIn('chat', { ch: 'ch-gen' }); await wait(300);
    gs.open(); await wait(400); gl.open(); await wait(700);
    const n = await page.locator('.ch-msg', { hasText: txt }).count(), pend = await page.locator('.ch-msg', { hasText: txt }).locator('.ch-pend').count();
    check(`ส่งระหว่างรายการกำลังโหลด (${late ? 'รายการมีข้อความนี้แล้ว' : 'รายการก่อนส่ง'}) → ขึ้นครั้งเดียว ไม่ค้าง "กำลังส่ง"`, n === 1 && pend === 0, `${n} ข้อความ · ค้าง ${pend}`);
  }
  await page.goBack(); await wait(500);
  // 0.53.68 สลับห้องเร็ว ๆ ระหว่างหัวข้อแชทห้องเดิมยังโหลดไม่เสร็จ → แชทต้องเป็นของห้องที่เปิดอยู่ (เดิมส่งข้อความเข้าห้องเก่า)
  db.roomB = true;
  await page.evaluate(() => import('./src/features/room.js').then(m => m.refreshRoom?.())); await wait(1200);
  const toRoom = async id => { await page.click('.rm-switch-open'); await page.waitForSelector(`.rsw-row[data-room="${id}"]`); await page.click(`.rsw-row[data-room="${id}"]`); await wait(1200); };
  await page.click('.rm-switch-open'); await wait(400); const hasB = await page.locator('.rsw-row[data-room="room-b"]').count(); await page.keyboard.press('Escape'); await wait(400);
  if (!hasB) { await page.evaluate(() => { location.hash = '#/home'; }); await wait(400); await page.evaluate(() => { location.hash = '#/room'; }); await wait(1200); }
  await toRoom('room-b');
  const ga = gate('room_chat_channels:room-m42');
  await toRoom('room-m42');
  await toRoom('room-b');
  ga.open(); await wait(600);
  await openRoomChat('room-b'); await page.waitForSelector('#chat.show'); await wait(600);
  await page.fill('#ch-in', 'ห้องชมรม'); await page.click('#ch-send'); await wait(700);
  const lastSend = db.calls.filter(c => c[0] === 'room_chat_send').at(-1)?.[1];
  check('สลับห้อง A→B→A→B เร็ว ๆ → แชทเป็นของห้อง B · ส่งเข้าห้อง B', lastSend?.p_channel === 'chB-gen' && /ชมรมดนตรี/.test(await page.textContent('.ch-title')), JSON.stringify(lastSend));
  await page.goBack(); await wait(500);
  check('ไม่มี error ในหน้า', !errs.length, errs.join(' | '));
  await browser.close();
  const bad = results.filter(x => !x).length;
  console.log(`\n${results.length - bad}/${results.length} ผ่าน`);
  process.exit(bad ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { boot, db, add, wait, ME };
