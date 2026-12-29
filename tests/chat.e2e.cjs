// คำตอบใต้งานของห้อง (หน้าโพสต์) ในเบราว์เซอร์จริง — Supabase + ช่องสดปลอมที่ทำ room_chat_* แบบในฐานข้อมูลจริง (supabase/migrations/20261202_0014_room_chat.sql)
//   node tests/chat.e2e.cjs [โฟลเดอร์เก็บภาพ] [dark] · CHAT_ROLE=member = มุมสมาชิก
// 0.99.102 ลบแชทห้องแล้ว: ไม่มีปุ่ม/หน้าแชท ลิงก์เก่าไม่พัง เลขค้างอ่านไม่ค้าง → เปิดโพสต์ → @ ส่ง อีโมจิ ตอบ แก้ ลบ → สด → ถาม/เลือกคำตอบ → รูป → รายงาน/บล็อก → ชนกัน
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
add('ch-gen', 'f2', 'ข้อ 5 ยากจัง');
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
    case 'room_view': return b.p_room === 'room-b' ? (v => ({ ...v, room: { ...v.room, id: 'room-b', name: 'ชมรมดนตรี', code: 'MUS1CX', kind: 'club' }, cards: [{ ...v.cards[0], id: 'cB', title: 'ซ้อมเพลงเปิดงาน' }] }))(VIEW()) : VIEW();
    case 'room_chat_unread': return {};
    case 'room_chat_channels': return db.chans.filter(c => (c.card === 'cB') === (b.p_room === 'room-b')).map(c => ({ ...c, card: c.card || null,
      ask: (q => q && { id: q.id, by: q.by, body: q.body, at: q.at, answers: db.msgs.filter(a => a.ch === c.id && a.at > q.at && a.by !== q.by).length })(db.msgs.filter(m => m.ch === c.id && m.q && !m.best && !m.deleted).at(-1)), unread: unread(c), mention: db.msgs.filter(m => m.ch === c.id && !m.deleted && m.by !== ME && m.at > (db.reads[ME][c.id] || '') && m.mentions.includes(ME)).length,
      last: (m => m && { by: m.by, body: m.body.slice(0, 80), photo: !!m.photo, at: m.at })(db.msgs.filter(m => m.ch === c.id && !m.deleted).at(-1)) }));
    case 'room_chat_list': return db.msgs.filter(m => m.ch === b.p_channel && (!b.p_before || m.at < b.p_before)).slice(-50).map(json);
    case 'room_chat_read': db.reads[ME][b.p_channel] = [new Date().toISOString(), ...db.msgs.filter(m => m.ch === b.p_channel).map(m => m.at)].sort().at(-1); return null; // เวลาข้อความในเทสต์ล้ำหน้านาฬิกาได้
    case 'room_chat_send': {
      const c = db.chans.find(x => x.id === b.p_channel) || { post_role: 'all' };
      const RK = { member: 0, scribe: 1, mod: 2, head: 3 }, NEED = { all: 0, scribe: 1, mod: 2, head: 3 };
      if (RK[ROLE] < NEED[c.post_role || (c.locked ? 'mod' : 'all')]) return { status: 403, body: { code: '42501', message: 'หัวข้อนี้ยศของคุณยังพิมพ์ไม่ได้ (อ่านและกดอีโมจิได้)' } };
      clock = Math.max(clock, Date.now()); return json(add(b.p_channel, ME, b.p_body, { photo: b.p_photo, reply_to: b.p_reply, mentions: b.p_mentions || [], q: !!b.p_q }));
    }
    case 'room_chat_edit': Object.assign(db.msgs.find(m => m.id === b.p_msg), { body: b.p_body, edited: true }); return null;
    case 'room_chat_delete': Object.assign(db.msgs.find(m => m.id === b.p_msg), { deleted: true }); db.reacts = db.reacts.filter(x => x.msg !== b.p_msg); return null;
    case 'room_chat_react': db.reacts = db.reacts.filter(x => !(x.msg === b.p_msg && x.user === ME && x.e === b.p_emoji)); if (b.p_on) db.reacts.push({ msg: b.p_msg, user: ME, e: b.p_emoji }); return null;
    case 'room_chat_card': { let c = db.chans.find(x => x.card === b.p_card); if (!c) { c = { id: 'ch-card-' + b.p_card, name: 'แบบฝึกหัด 3.2', locked: false, pos: 1000, card: b.p_card }; db.chans.push(c); } return c.id; }
    case 'room_chat_best': db.msgs.find(m => m.id === b.p_q).best = b.p_answer; return null;
    case 'room_card_set': db.cardStatus = b.p_status; return null;
    case 'report_content': return { ok: true, user: db.msgs.find(m => m.id === b.p_id)?.by, hidden: false };
    case 'user_block': db.blocks = b.p_on ? [...new Set([...(db.blocks || []), b.p_user])] : (db.blocks || []).filter(x => x !== b.p_user); return null;
    case 'blocks_mine': return (db.blocks || []).map(id => ({ id, name: P.find(x => x[0] === id)?.[1] }));
  }
  return {};
}

/** เปิดแอปกับหลังบ้านปลอม · dark = ธีมมืด */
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
  // ลิงก์แจ้งเตือนแชทของรุ่นเก่า (#/room/<ห้อง>/chat)
  const openRoomChat = async id => { await page.evaluate(r => { location.hash = '#/room/' + r + '/chat'; }, id); };

  const castIn = (event, payload) => sock.send(JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload } }));

  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state); await wait(600);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }
  return { browser, page, errs, shot, openRoomChat, castIn, casts, uploads, gate, aiCalls };
}
async function main() {
  // แชทห้องเก่า (ก่อน 0.99.102) ยังอยู่ในฐานข้อมูล + โพสต์งาน 2 ใบ
  const day = n => ymd(n), task = x => ({ note: '', mine: false, state: 'live', source: null, yes: [], no: 0, my_vote: null, done: 0, done_by: [], doing: [], status: 'todo', kind: 'task', owners: [], photo: null, created_at: ago(3000), due_date: day(1), ...x });
  const extra = [task({ id: 'c3', title: 'สรุปบทที่ 4 ครึ่งหน้า', subject: 'ชีววิทยา', by: 'ต้น', by_id: 'f2', due_date: day(4) })], base = VIEW().cards;
  Object.defineProperty(db, 'cards', { get: () => [{ ...base[0], status: db.cardStatus || 'todo' }, ...extra].filter(c => c.id !== db.gone) });
  db.chans.push({ id: 'ch-card-c2', name: 'แบบฝึกหัด 3.2', locked: false, pos: 1000, card: 'c2' });
  add('ch-card-c2', 'f2', 'ข้อ 7 งงมาก');
  add('ch-card-c2', 'f1', 'ดูตัวอย่างในนี้ก่อน https://sabaii.app/app/');
  const nam = add('ch-card-c2', 'f3', '@มินนี่ ครูบอกเลื่อนส่งเป็นวันศุกร์ใช่ไหม', { mentions: [ME] });
  db.reads[ME]['ch-card-c2'] = db.msgs.find(m => m.body === 'ข้อ 7 งงมาก').at;

  const { browser, page, errs, shot, openRoomChat, castIn, casts, uploads, gate, aiCalls } = await boot({ dark: process.argv[3] === 'dark' });
  const last = () => page.locator('.ch-msg').last(), msg = t => page.locator('.ch-msg', { has: page.locator('.ch-text', { hasText: t }) });
  const menu = async t => { await msg(t).locator('.ch-text').click(); await page.waitForSelector('.ch-menu.show'); await wait(300); };
  const openPost = async t => { await page.evaluate(() => document.querySelector('.rm2-tabs [data-tab="feed"]')?.click()); await wait(300); await page.locator('.rm2-post', { hasText: t }).locator('.rx-txt').click(); await page.waitForSelector('#chat.show .chx-post'); await wait(700); };
  await page.evaluate(() => { location.hash = '#/room'; });
  await page.waitForSelector('.rm2-tabs', { timeout: 8000 }); await wait(700);

  // ---------------- ไม่มีแชทห้องแล้ว
  check('0.99.102 หน้าห้อง: ไม่มีปุ่มแชท เหลือปุ่มโพสต์งานปุ่มเดียว เต็มแถว', await page.locator('#ch-open').count() === 0 && await page.locator('.rm2-acts .rm-q').count() === 1 && await page.evaluate(() => { const a = document.querySelector('.rm2-acts'); return a.firstElementChild.offsetWidth === a.clientWidth; }));
  check('แท็บห้องยังครบ (ฟีด/งาน/คน/ไฟล์)', await page.locator('.rm2-tabs button').count() === 4);
  const readOf = id => db.calls.some(c => c[0] === 'room_chat_read' && c[1].p_channel === id);
  check('ข้อความแชทห้องเก่าที่ค้างอ่าน = นับว่าอ่านแล้ว (เลขแดงไม่ค้าง) · คำตอบใต้งานยังไม่ถูกนับว่าอ่าน', readOf('ch-gen') && readOf('ch-hw') && readOf('ch-ann') && !readOf('ch-card-c2'));
  await openRoomChat('room-m42'); await wait(900);
  check('ลิงก์แจ้งเตือนแชทเก่า (#/room/<ห้อง>/chat) = เปิดห้องเฉย ๆ ไม่มีหน้าว่าง', await page.locator('#chat').count() === 0 && await page.locator('.rm2-tabs').count() === 1 && await page.evaluate(() => location.hash) === '#/room');
  await shot('1-room');

  // ---------------- เปิดโพสต์จากฟีด
  check('ฟีด: ไอคอนคุยบอกจำนวนที่ยังไม่อ่าน', (await page.locator('.rm2-post', { hasText: 'แบบฝึกหัด 3.2' }).locator('.rp-b.talk b').innerText()) === '2');
  await openPost('แบบฝึกหัด 3.2');
  check('แตะโพสต์ → หน้าโพสต์ (ชื่องาน · เวลา · คนส่ง · ปุ่ม LINE · ช่องตอบ · ไม่มีแท็บหัวข้อ)', /แบบฝึกหัด 3.2/.test(await page.textContent('.chx-title')) && await page.locator('#chat .chx-meta').count() === 1 && /\d+\/\d+/.test(await page.textContent('#chat .rp-b.done'))
    && await page.locator('#chat .rp-b.line').count() === 1 && await page.locator('#ch-in').count() === 1 && await page.locator('.ch-tab').count() === 0);
  check('เส้น "ข้อความใหม่" อยู่ก่อนคำตอบแรกที่ยังไม่ได้อ่าน', await page.evaluate(() => /ดูตัวอย่าง/.test(document.querySelector('.ch-new')?.nextElementSibling?.textContent)));
  check('คำตอบที่ @ถึงฉัน เด่น · ลิงก์กดได้', await page.locator('.ch-msg.atme').count() === 1 && await page.locator('.ch-at.me').count() === 1 && await page.locator('.ch-text a[href^="https://sabaii.app"]').count() === 1);
  const roleTxt = await page.locator('.ch-role').allInnerTexts();
  check('ป้ายยศ = ไอคอน + ชื่อยศ', roleTxt.some(t => t.trim() === 'ผู้ดูแล') && roleTxt.some(t => t.trim() === 'คนจด') && !roleTxt.some(t => /shield|edit/.test(t)), roleTxt.join(' | '));
  check('เปิดแล้ว = อ่านแล้ว', readOf('ch-card-c2'));
  await shot('2-post');

  // ---------------- พิมพ์ @ → ส่ง → อีโมจิ → ตอบกลับ → แก้ → ลบ
  await page.fill('#ch-in', 'ได้เลย @ม'); await page.dispatchEvent('#ch-in', 'input'); await page.waitForSelector('.ch-mention:not([hidden]) button');
  check('พิมพ์ @ = รายชื่อเพื่อนให้เลือก', /มายด์/.test(await page.textContent('.ch-mention')));
  await page.click('.ch-mention button'); await page.type('#ch-in', 'มาด้วย'); await page.click('#ch-send'); await wait(700);
  const sent = db.calls.filter(c => c[0] === 'room_chat_send').at(-1)?.[1];
  check('ส่งคำตอบ + แท็กมายด์ เข้าที่คุยของงานนี้', sent?.p_body === 'ได้เลย @มายด์ มาด้วย' && JSON.stringify(sent?.p_mentions) === '["f1"]' && sent.p_channel === 'ch-card-c2', JSON.stringify(sent));
  check('คำตอบขึ้นในหน้า + บอกเพื่อนผ่านช่องสด', /ได้เลย/.test(await last().textContent()) && casts.some(c => c.event === 'chat'));
  await menu('ครูบอกเลื่อน'); await shot('3-menu');
  await page.click('.ch-mbar button[aria-label="ส่ง 👍"]'); await wait(800);
  check('กดอีโมจิ 👍 = ชิปใต้คำตอบ', await page.locator('.ch-msg.atme .ch-rx.me').count() === 1 && db.reacts.length === 1);
  await menu('ครูบอกเลื่อน'); await page.click('.ch-mmore'); await page.waitForSelector('.modal.show .ch-emos'); await wait(400);
  await page.click('.ch-emos button[aria-label="ส่ง 🔥"]'); await wait(700);
  check('ปุ่ม + = เลือกอีโมจิอื่นได้', db.reacts.some(x => x.msg === nam.id && x.e === '🔥') && await page.locator('.ch-msg.atme .ch-rx.me').count() === 2);
  await msg('ครูบอกเลื่อน').locator('.chx-acts button').nth(1).click(); await wait(500);
  check('ปุ่มหัวใจใต้คำตอบ', db.reacts.some(x => x.msg === nam.id && x.e === '❤️') && await msg('ครูบอกเลื่อน').locator('.chx-acts button.on').count() === 1);
  await msg('ครูบอกเลื่อน').locator('.chx-acts button').first().click(); await wait(400);
  check('ตอบกลับ = แถบ "ตอบ น้ำ"', /ตอบ\s*น้ำ/.test(await page.textContent('.ch-bar')));
  await page.fill('#ch-in', 'ใช่ ศุกร์นี้'); await page.keyboard.press('Enter'); await wait(700);
  check('คำตอบกลับมีกล่องอ้างอิง', /น้ำ/.test(await last().locator('.ch-quote').textContent()) && db.msgs.at(-1).reply_to === nam.id);
  await menu('ใช่ ศุกร์นี้'); check('คำตอบของฉันไม่มีปุ่มรายงาน', await page.locator('.ch-mlist .ch-mi:has-text("รายงาน")').count() === 0);
  await page.click('.ch-mi:has-text("แก้ไข")'); await wait(400); await page.fill('#ch-in', 'ใช่ ศุกร์นี้ 🙌'); await page.click('#ch-send'); await wait(500);
  check('แก้คำตอบ', /🙌/.test(await last().textContent()) && db.msgs.at(-1).edited);
  await menu('ใช่ ศุกร์นี้'); await page.click('.ch-mi:has-text("ยกเลิกการส่ง")'); await page.waitForSelector('.confirm'); await page.click('.confirm .btn.danger'); await wait(500);
  check('ลบ = "ข้อความถูกลบ"', /ข้อความถูกลบ/.test(await last().textContent()));

  // ---------------- สด
  castIn('typing', { ch: 'ch-card-c2', id: 'f1' }); await wait(500);
  check('เพื่อนกำลังพิมพ์ = ต่อท้ายคำตอบล่าสุด ไม่บัง', /มายด์ กำลังพิมพ์/.test(await page.textContent('.ch-typing')) && await page.evaluate(() => document.querySelector('.ch-typing').getBoundingClientRect().top >= [...document.querySelectorAll('.ch-msg')].at(-1).getBoundingClientRect().bottom - 1));
  add('ch-card-c2', 'f1', 'โอเค เจอกัน 2 ทุ่ม', { at: new Date(Math.max(clock, Date.now()) + 1e3).toISOString() }); castIn('chat', { ch: 'ch-card-c2' }); await wait(900);
  check('คำตอบเพื่อนขึ้นทันที · แถบพิมพ์หาย', /เจอกัน 2 ทุ่ม/.test(await last().textContent()) && !/กำลังพิมพ์/.test(await page.textContent('.ch-typing')));
  castIn('chat', { ch: 'ch-gen' }); await wait(500);
  check('ข้อความจากแอปรุ่นเก่าเข้าแชทห้อง = หน้าโพสต์ไม่กระทบ', /เจอกัน 2 ทุ่ม/.test(await last().textContent()));

  // ---------------- ถาม/ตอบ
  check('ปุ่มถามสำเร็จรูป', await page.locator('.ch-chip').count() === 5);
  await page.click('.ch-chip:has-text("ถามข้อ")'); await wait(300);
  check('ถามข้อ = แถบ "กำลังถาม" + ข้อ…', /กำลังถาม/.test(await page.textContent('.ch-bar')) && (await page.inputValue('#ch-in')) === 'ข้อ ');
  await page.type('#ch-in', '9 ทำยังไง หาความเร่งไม่ได้'); await page.keyboard.press('Enter'); await wait(700);
  const q = db.msgs.at(-1);
  check('ส่งเป็นคำถาม', q.q === true && q.body === 'ข้อ 9 ทำยังไง หาความเร่งไม่ได้' && await page.locator('.ch-msg.isq').count() === 1);
  const ans = add('ch-card-c2', 'f1', 'ใช้ v² = u² + 2as นะ', { at: new Date(Date.parse(q.at) + 5e3).toISOString() }); castIn('chat', { ch: q.ch }); await wait(900);
  await menu('v²'); await page.click('.ch-mi.good'); await wait(700);
  check('เลือกคำตอบที่ใช้ได้ = เขียว', q.best === ans.id && await page.locator('.ch-msg.isbest').count() === 1);
  await page.click('.ch-chip:has-text("ส่งวันไหน")'); await wait(700);
  check('ถามส่งวันไหน = แอปตอบจากการ์ด', /SABAii ตอบจากการ์ด/.test(await page.textContent('.ch-auto')) && /ส่งพรุ่งนี้/.test(await page.textContent('.ch-auto')) && /เสร็จแล้ว 2\/5/.test(await page.textContent('.ch-auto')));
  await shot('4-answers');
  await page.click('.ch-chip:has-text("เสร็จแล้ว")'); await wait(900);
  check('เสร็จแล้ว = ติ๊กการ์ด + บอกเพื่อน', db.cardStatus === 'done' && db.msgs.at(-1).body === 'ทำเสร็จแล้ว');

  db.cardStatus = 'todo'; castIn('cards', {}); await wait(900); // งานที่ส่งแล้วไม่อยู่ในฟีด → คืนเป็นยังไม่ส่ง จะได้เปิดจากฟีดต่อ

  // ---------------- รูป
  const pick = async names => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ch-gal')]); await fc.setFiles(names.map(n => path.join(ROOT, 'assets/landing/photos', n + '.jpg'))); await page.waitForFunction(n => document.querySelectorAll('.ch-shot').length === n, names.length); };
  await pick(['math', 'notes', 'sheet']); await page.locator('.ch-shot button').nth(1).click(); await wait(200); await page.fill('#ch-in', 'เฉลยหน้า 12');
  let n0 = db.msgs.length; await page.click('#ch-send'); await page.waitForFunction(() => !document.querySelector('.ch-pend')); await wait(500);
  let got = db.msgs.slice(n0);
  check('เลือก 3 รูป เอาออก 1 → ส่ง 2 รูปตามลำดับ แล้วคำที่พิมพ์', got.length === 3 && !!got[0].photo && !!got[1].photo && !got[2].photo && got[2].body === 'เฉลยหน้า 12' && uploads.length >= 2, String(got.length));
  n0 = db.msgs.length; await page.context().setOffline(true); await page.route('**/storage/v1/**', r => r.abort());
  await pick(['desk', 'board']); await page.click('#ch-send'); await page.waitForFunction(() => document.querySelectorAll('.ch-pend.bad').length === 2, null, { timeout: 15000 });
  await page.unroute('**/storage/v1/**'); await page.context().setOffline(false);
  await page.locator('.ch-pend.bad').first().click(); await page.waitForFunction(() => !document.querySelector('.ch-pend'), null, { timeout: 15000 }); await wait(500);
  check('ส่งไม่ผ่านตอนเน็ตหลุด แตะครั้งเดียว = ส่งต่อครบ ไม่ซ้ำ', db.msgs.length === n0 + 2 && db.msgs.slice(n0).every(m => m.photo), String(db.msgs.length - n0));

  // ---------------- พิมพ์ค้าง · บรรทัดใต้การ์ด · กลับจากโปรไฟล์
  await page.fill('#ch-in', 'พิมพ์ค้างไว้ก่อน'); await page.goBack(); await wait(600);
  check('ย้อนกลับ = กลับฟีด', await page.locator('#chat').count() === 0 && await page.locator('.rx-list').count() === 1);
  await openPost('สรุปบทที่ 4');
  check('โพสต์ที่ยังไม่มีใครตอบ · ข้อความที่ค้างไม่ตามไปผิดงาน', await page.locator('.chx-none').count() === 1 && await page.inputValue('#ch-in') === '' && db.chans.some(c => c.card === 'c3'));
  await page.goBack(); await wait(500); await openPost('แบบฝึกหัด 3.2');
  check('กลับมางานเดิม = ข้อความที่พิมพ์ค้างอยู่ · อ่านแล้วไม่มีเส้นข้อความใหม่', await page.inputValue('#ch-in') === 'พิมพ์ค้างไว้ก่อน' && await page.locator('.ch-new').count() === 0, await page.inputValue('#ch-in') + ' | เส้น ' + await page.locator('.ch-new').count() + ' ก่อน ' + await page.evaluate(() => document.querySelector('.ch-new')?.nextElementSibling?.textContent));
  await page.fill('#ch-in', ''); await msg('v²').locator('.ch-av').click(); await page.waitForFunction(() => location.hash === '#/profile/f1'); await wait(500);
  await page.goBack(); await page.waitForSelector('#chat.show .chx-title', { timeout: 6000 }).catch(() => {}); await wait(500);
  check('แตะรูปเพื่อน = โปรไฟล์ · กดกลับ = โพสต์เดิม', /แบบฝึกหัด 3.2/.test(await page.textContent('.chx-title').catch(() => '')));
  await page.goBack(); await wait(500);
  add('ch-card-c2', 'f2', 'ข้อ 11 ด้วย ใครทำได้บ้าง', { q: true, at: new Date(Date.now() + 9e3).toISOString() }); castIn('chat', { ch: 'ch-card-c2' }); await wait(1200);
  check('คำถามรอคำตอบ = บรรทัดเหลืองใต้โพสต์', await page.locator('.ch-talk.q').count() === 1 && /รอคำตอบ|ตอบแล้ว/.test(await page.textContent('.ch-talk')));
  await page.evaluate(() => { location.hash = '#/room/room-m42/talk/c2'; }); await page.waitForSelector('#chat.show .ch-msg'); await wait(600);
  check('แตะแจ้งเตือนคำตอบ (#/room/<ห้อง>/talk/<การ์ด>) = เปิดโพสต์นั้น', /แบบฝึกหัด 3.2/.test(await page.textContent('.chx-title')));

  // ---------------- กระดิ่ง · เพิ่มเป็นงาน · รายงาน + บล็อก (Google Play: User Generated Content)
  await page.click('#ch-bell'); await page.waitForSelector('.modal.show .rm-cnotify'); await wait(300);
  check('กระดิ่งบนหน้าโพสต์: เตือนคำตอบใต้งาน · ไม่มีคำว่าแชท', /เตือนคำตอบใต้งาน/.test(await page.textContent('.modal.show')) && !/แชท/.test(await page.textContent('.modal.show')));
  await shot('5-bell'); await page.keyboard.press('Escape'); await wait(500);
  await menu('ข้อ 7 งงมาก'); check('เมนูคำตอบของเพื่อน: มีรายงาน + บล็อก', await page.locator('.ch-mi:has-text("รายงาน")').count() === 1 && await page.locator('.ch-mi:has-text("บล็อก ต้น")').count() === 1);
  await page.click('.ch-mi:has-text("เพิ่มเป็นงาน")'); await page.waitForSelector('.modal.show #add-text'); await wait(1200);
  check('คำตอบ → เพิ่มเป็นงาน: กล่องพิมพ์งานมีข้อความ · AI ตั้งชื่องาน', (await page.inputValue('#add-text')) === 'ข้อ 7 งงมาก' && aiCalls.at(-1)?.text === 'ข้อ 7 งงมาก' && /แบบฝึกข้อ 7/.test(await page.textContent('.qpreview')));
  await page.keyboard.press('Escape'); await page.waitForSelector('.confirm'); await page.click('.confirm .btn.danger'); await wait(500);
  await menu('ข้อ 7 งงมาก'); await page.click('.ch-mi:has-text("รายงาน")'); await page.waitForSelector('.rp-reason'); await wait(400);
  check('กล่องรายงาน: ต้องเลือกเหตุผลก่อนส่ง', await page.locator('#rp-send').isDisabled() && await page.locator('.rp-reason').count() === 7);
  await page.click('.rp-reason[data-k="bully"]'); await page.fill('#rp-more', 'ด่าเพื่อนในห้อง'); await page.click('#rp-send'); await page.waitForSelector('.confirm'); await wait(300);
  const rep = db.calls.filter(c => c[0] === 'report_content').at(-1)?.[1];
  check('ส่งรายงาน + เหตุผล + รายละเอียด · ถามต่อว่าจะบล็อกไหม', rep?.p_kind === 'message' && rep.p_id === db.msgs.find(m => m.body === 'ข้อ 7 งงมาก').id && rep.p_reason === 'bully' && rep.p_details === 'ด่าเพื่อนในห้อง' && /บล็อก ต้น/.test(await page.textContent('.confirm')), JSON.stringify(rep));
  await page.click('.confirm .btn.danger'); await wait(900);
  check('บล็อกแล้ว = คำตอบของต้นหาย', (db.blocks || []).includes('f2') && await msg('ข้อ 7 งงมาก').count() === 0);

  // ---------------- 0.53.68 ชนกัน: ส่งระหว่างรายการกำลังโหลด · สลับห้องเร็ว
  for (const late of [false, true]) {
    const txt = late ? 'ชนกันรอบสอง' : 'ชนกันรอบแรก', gs = gate('room_chat_send');
    await page.fill('#ch-in', txt); await page.click('#ch-send'); await wait(200);
    const gl = gate('room_chat_list'); gl.late = late; castIn('chat', { ch: 'ch-card-c2' }); await wait(300);
    gs.open(); await wait(400); gl.open(); await wait(700);
    check(`ส่งระหว่างรายการกำลังโหลด (${late ? 'รายการมีข้อความนี้แล้ว' : 'รายการก่อนส่ง'}) → ขึ้นครั้งเดียว ไม่ค้าง`, await msg(txt).count() === 1 && await msg(txt).locator('.ch-pend').count() === 0);
  }
  // งานที่เปิดอยู่ถูกลบ = ปิดหน้าโพสต์ + บอกเหตุผล (เดิมหน้านี้ตกไปเป็นแชทห้อง)
  db.gone = 'c2'; castIn('cards', {}); await page.waitForFunction(() => !document.querySelector('#chat'), null, { timeout: 6000 }).catch(() => {});
  check('งานที่เปิดอยู่ถูกลบ → ปิดหน้าโพสต์ + บอกว่างานถูกลบ', await page.locator('#chat').count() === 0 && /ถูกลบ/.test(await page.textContent('#toast')) && await page.locator('.rm2-tabs').count() === 1);
  db.gone = null; db.roomB = true; castIn('cards', {}); await wait(1200);
  await page.evaluate(() => import('./src/features/room.js').then(m => m.refreshRoom?.())); await wait(1500); // รายการห้องมีห้อง B
  const toRoom = async id => { await page.click('.rm-switch-open'); await page.waitForSelector(`.rsw-row[data-room="${id}"]`); await wait(400); await page.click(`.rsw-row[data-room="${id}"]`); await wait(1200); };
  await toRoom('room-b'); const ga = gate('room_chat_channels:room-m42'); await toRoom('room-m42'); await toRoom('room-b'); ga.open(); await wait(600);
  await openPost('ซ้อมเพลงเปิดงาน'); await page.fill('#ch-in', 'ห้องชมรม'); await page.click('#ch-send'); await wait(700);
  check('สลับห้อง A→B→A→B เร็ว ๆ → คำตอบเข้างานของห้อง B', db.calls.filter(c => c[0] === 'room_chat_send').at(-1)[1].p_channel === 'ch-card-cB');
  check('ไม่มี error ในหน้า', !errs.length, errs.join(' | '));
  await browser.close();
  const bad = results.filter(x => !x).length;
  console.log(`\n${results.length - bad}/${results.length} ผ่าน`);
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
