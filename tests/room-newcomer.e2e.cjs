// 0.46 เพื่อนใหม่เข้าห้อง + แก้การ์ด — Supabase ปลอมแบบ tests/room.e2e.cjs (+ แก้การ์ด · joined_at · edited_at ตาม migration 0022)
//   node tests/room-newcomer.e2e.cjs [โฟลเดอร์เก็บภาพ]
// ห้องมีงานเก่าเลยกำหนด + งานที่ยังทัน → เข้าห้องจากลิงก์ → ถามใส่งานที่ยังทันเข้างานฉัน → งานเก่าพับไว้ → แก้การ์ด → งานฉันเปลี่ยนตาม
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const BASE = 'https://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ME = SESSION.user.id;

// รูปโปรไฟล์ปลอม (แทนรูปจาก Google/Facebook)
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const now = () => new Date().toISOString(), ago = min => new Date(Date.now() - min * 60e3).toISOString();
const MON = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };

// ---------------------------------------------------------------- ฐานข้อมูลปลอม
const db = { rooms: [], members: [], cards: [], status: [], profiles: {
  [ME]: { name: 'มินนี่', avatar: face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), seen: now() },
  f1: { name: 'มายด์', avatar: face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), seen: ago(2) },
  f2: { name: 'ต้น', avatar: face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), seen: ago(5) },
  f3: { name: 'น้ำ', avatar: face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), seen: ago(9) },
  f4: { name: 'ปั้น', avatar: null, seen: ago(300) },
  f5: { name: 'จ๋า', avatar: face('#FDE2EC', '#5A2E1A', '#F4C7A8', '#E86FA0'), seen: ago(1500) } } };
let seq = 0;
const id = () => 'id-' + (++seq);
const err = (msg, code = 'P0001', status = 400) => ({ status, body: { code, message: msg } });
const isHead = (rid, uid) => db.rooms.find(r => r.id === rid)?.head === uid;
const mrec = (rid, uid) => db.members.find(m => m.room === rid && m.user === uid);
const roleIn = (rid, uid) => !mrec(rid, uid) ? null : isHead(rid, uid) ? 'head' : mrec(rid, uid).role || 'member';
const modIn = (rid, uid) => ['head', 'mod'].includes(roleIn(rid, uid));
db.votes = []; db.clock = 0;
function rpc(name, b, uid = ME) {
  const member = rid => db.members.some(m => m.room === rid && m.user === uid);
  const brief = r => ({ id: r.id, name: r.name, code: r.code, members: db.members.filter(m => m.room === r.id).length });
  switch (name) {
    case 'room_mine': return db.members.filter(m => m.user === uid).map(m => { const r = db.rooms.find(x => x.id === m.room);
      const fresh = db.cards.filter(c => c.room === r.id && c.by !== uid && c.state !== 'hidden' && (c.at || 0) > (m.seen || 0)).length;
      return { ...brief(r), kind: r.kind || 'class', theme: r.theme || {}, notify: m.notify || 'all', fresh }; });
    case 'room_seen': { const m = mrec(b.p_room, uid); if (m) m.seen = ++db.clock; db.seenCalls = (db.seenCalls || 0) + 1; return null; }
    case 'room_create': { const r = { id: id(), name: b.p_name.trim(), code: 'K4M2' + (seq % 10) + 'X', head: uid, kind: b.p_kind || 'class' }; db.rooms.push(r); db.members.push({ room: r.id, user: uid, seen: ++db.clock }); return brief(r); }
    case 'room_set_theme': if (roleIn(b.p_room, uid) !== 'head') return err('ตกแต่งห้องได้เฉพาะหัวห้อง', '42501', 403); if (b.p_emoji && /[\x01-\x7f]/.test(b.p_emoji)) return err('อีโมจิไม่ถูกต้อง', '22023', 400); { const t = { p: b.p_preset, photo: b.p_photo || null, logo: b.p_logo || null, emoji: b.p_emoji || null }; db.rooms.find(r => r.id === b.p_room).theme = t; return t; }
    case 'room_set_kind': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.rooms.find(r => r.id === b.p_room).kind = b.p_kind; return null;
    // 0.45 แจ้งเตือนถึงเพื่อนกี่คน: ในเทสต์ = f2 เปิดไว้ · f1 ยังไม่เปิด (ชื่อ) · คนอื่นไม่นับ
    case 'room_card_reach': { const c = db.cards.find(x => x.id === b.p_card); if (!c || c.state !== 'live' || !member(c.room)) return null;
      const others = db.members.filter(m => m.room === c.room && m.user !== c.by && m.user !== uid).map(m => m.user);
      return { now: others.filter(u => u === 'f2').length, quiet: 0, off: others.filter(u => u === 'f1').map(u => db.profiles[u].name) }; }
    case 'room_notify_set': mrec(b.p_room, uid).notify = b.p_level; return null;
    case 'room_chat_notify_set': if (!['all', 'mention', 'off'].includes(b.p_level)) throw new Error('ค่าไม่ถูกต้อง'); mrec(b.p_room, uid).chat = b.p_level; return null;
    case 'room_snooze': { const t = b.p_minutes ? new Date(Date.now() + b.p_minutes * 60e3).toISOString() : null; mrec(b.p_room, uid).snooze = t; return t; }
    case 'room_card_own': { const c = db.cards.find(x => x.id === b.p_card); c.owners = (c.owners || []).filter(u => u !== uid); if (b.p_on) c.owners.push(uid); return null; }
    case 'room_join': { const r = db.rooms.find(x => x.code === String(b.p_code).toUpperCase()); if (!r) return err('ไม่เจอห้องนี้ ลองเช็กรหัสอีกครั้ง', 'P0002');
      if (!member(r.id)) db.members.push({ room: r.id, user: uid, joined: new Date().toISOString() }); return brief(r); }
    case 'room_leave': db.members = db.members.filter(m => !(m.room === b.p_room && m.user === uid)); return null;
    case 'room_view': {
      if (!member(b.p_room)) return err('ไม่ได้อยู่ในห้องนี้', '42501', 403);
      const r = db.rooms.find(x => x.id === b.p_room), mem = db.members.filter(m => m.room === r.id);
      const hd = mem.some(m => m.user === r.head) ? r.head : mem[0]?.user;
      const me = mrec(r.id, uid);
      return { room: { id: r.id, name: r.name, code: r.code, kind: r.kind || 'class', theme: r.theme || {}, my_notify: mrec(r.id, uid).notify || 'all', my_chat_notify: mrec(r.id, uid).chat || 'mention', my_snooze: mrec(r.id, uid).snooze || null, head: hd, is_head: hd === uid, my_role: roleIn(r.id, uid), joined_at: me.joined || null, muted_until: me.muted ? '2099-01-01T00:00:00Z' : null },
        members: mem.map(m => ({ id: m.user, name: db.profiles[m.user].name, avatar: db.profiles[m.user].avatar, me: m.user === uid, head: m.user === hd, role: m.user === hd ? 'head' : m.role || 'member', muted: !!m.muted, seen: db.profiles[m.user].seen })),
        cards: db.cards.filter(c => c.room === r.id && (c.state !== 'hidden' || modIn(r.id, uid))).map(c => ({ id: c.id, title: c.title, subject: c.subject, due_date: c.due, mine: c.by === uid, by: db.profiles[c.by]?.name,
          state: c.state, source: c.source || null, yes: db.votes.filter(v => v.card === c.id && v.vote === 'yes').map(v => v.user), no: db.votes.filter(v => v.card === c.id && v.vote === 'no').length,
          my_vote: db.votes.find(v => v.card === c.id && v.user === uid)?.vote || null,
          kind: c.kind || 'task', at_time: c.time || null, place: c.place || null, owners: c.owners || [], created_at: c.created_at || null, edited_at: c.edited_at || null,
          going: db.status.filter(x => x.card === c.id && x.status === 'going').map(x => x.user), cant: db.status.filter(x => x.card === c.id && x.status === 'cant').length,
          photo: c.photo || null, tint: c.tint || null, done_by: db.status.filter(x => x.card === c.id && x.status === 'done').map(x => x.user),
          done: db.status.filter(s => s.card === c.id && s.status === 'done').length, doing: db.status.filter(s => s.card === c.id && s.status === 'doing').map(s => s.user),
          status: db.status.find(s => s.card === c.id && s.user === uid)?.status || 'todo' })) };
    }
    case 'room_card_add': { if (!member(b.p_room)) return err('ไม่ได้อยู่ในห้องนี้', '42501', 403); if (mrec(b.p_room, uid).muted) return err('ตอนนี้ยังเพิ่มการ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)');
      if (b.p_kind === 'event' && !b.p_due) return err('นัดต้องมีวัน');
      const grp = db.rooms.find(r => r.id === b.p_room).kind === 'group';
      const c = { id: id(), room: b.p_room, by: uid, title: b.p_title, subject: b.p_subject, due: b.p_due, source: b.p_source, photo: b.p_photo || null, tint: b.p_tint || null,
        kind: b.p_kind || 'task', time: b.p_time || null, place: b.p_place || null, owners: (b.p_owners || []).filter(u => mrec(b.p_room, u)), at: ++db.clock,
        state: grp || ['head', 'mod', 'scribe'].includes(roleIn(b.p_room, uid)) ? 'live' : 'pending' }; db.cards.push(c); return c.id; }
    case 'room_card_vote': {
      const c = db.cards.find(x => x.id === b.p_card); if (c.by === uid) return err('โหวตการ์ดที่ตัวเองเพิ่มไม่ได้');
      db.votes = db.votes.filter(v => !(v.card === c.id && v.user === uid)); if (b.p_vote) db.votes.push({ card: c.id, user: uid, vote: b.p_vote });
      const n = v => db.votes.filter(x => x.card === c.id && x.vote === v).length, mod = modIn(c.room, uid);
      if (b.p_vote === 'no' && (mod || n('no') >= 3)) c.state = 'hidden';
      else if (b.p_vote === 'yes' && c.state === 'pending' && (mod || n('yes') >= 2)) c.state = 'live';
      else if (b.p_vote === 'yes' && c.state === 'hidden' && mod) c.state = 'live';
      return c.state;
    }
    case 'room_set_role': if (!modIn(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้องและผู้ดูแล', '42501', 403); mrec(b.p_room, b.p_user).role = b.p_role; return null;
    case 'room_mute': if (!modIn(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้องและผู้ดูแล', '42501', 403); mrec(b.p_room, b.p_user).muted = b.p_days > 0; return null;
    case 'room_card_set': { const ck = db.cards.find(x => x.id === b.p_card); if ((ck.kind === 'event') !== ['todo', 'going', 'cant'].includes(b.p_status) && b.p_status !== 'todo') return err('สถานะไม่ถูกต้อง'); db.status = db.status.filter(s => !(s.card === b.p_card && s.user === uid)); if (b.p_status !== 'todo') db.status.push({ card: b.p_card, user: uid, status: b.p_status }); return null; }
    case 'room_card_edit': { const c = db.cards.find(x => x.id === b.p_card); if (!c || !member(c.room)) return err('ไม่ได้อยู่ในห้องนี้', '42501', 403);
      if (c.by !== uid && !modIn(c.room, uid)) return err('แก้ได้เฉพาะคนเพิ่มการ์ด หัวห้อง และผู้ดูแล', '42501', 403);
      if (!String(b.p_title || '').trim()) return err('ชื่องานยาว 1–120 ตัวอักษร', '22023');
      if (c.state === 'live' && roleIn(c.room, uid) === 'member' && (db.rooms.find(r => r.id === c.room).kind || 'class') !== 'group' && (b.p_title.trim() !== c.title || (b.p_due || null) !== (c.due || null))) return err('การ์ดที่เพื่อนยืนยันแล้ว เปลี่ยนชื่อหรือวันส่งได้เฉพาะหัวห้อง ผู้ดูแล หรือคนจด', '42501', 403); // เหมือนของจริง (migration 0028)
      Object.assign(c, { title: b.p_title.trim(), subject: b.p_subject, due: b.p_due, time: b.p_time, place: b.p_place, edited_at: new Date().toISOString() }); return null; }
    case 'room_card_delete': { const c = db.cards.find(x => x.id === b.p_card); if (c && (c.by === uid || modIn(c.room, uid))) db.cards = db.cards.filter(x => x !== c); return null; }
    case 'room_rename': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.rooms.find(r => r.id === b.p_room).name = b.p_name; return null;
    case 'room_code_reset': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); return (db.rooms.find(r => r.id === b.p_room).code = 'NEW7CD');
    case 'room_kick': if (!modIn(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.members = db.members.filter(m => !(m.room === b.p_room && m.user === b.p_user)); return null;
    case 'room_head_transfer': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.rooms.find(r => r.id === b.p_room).head = b.p_user; return null;
  }
  return {};
}

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (/[\\/]$/.test(f)) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const rp = decodeURIComponent(p).match(/^\/storage\/v1\/object\/(authenticated\/)?room-photos\/(.+)$/);
    if (rp && req.method() === 'POST') { db.photos = { ...(db.photos || {}), [rp[2]]: req.postDataBuffer() }; return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{}' }); }
    if (rp) return db.photos?.[rp[2]] ? route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: db.photos[rp[2]] }) : route.fulfill({ status: 400, headers: cors, body: '{}' });
    const m = p.match(/^\/rest\/v1\/rpc\/(room_\w+)$/);
    if (m && m[1] === 'room_view') views++;
    if (m) {
      const out = rpc(m[1], req.postDataJSON() || {});
      if (out && out.status && out.body) return route.fulfill({ status: out.status, contentType: 'application/json', headers: cors, body: JSON.stringify(out.body) });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: out == null ? '' : JSON.stringify(out) });
    }
    const body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  // ช่องสดปลอม (Supabase Realtime · Phoenix JSON): ตอบ join · ส่งรายชื่อคนออนไลน์ · จดสิ่งที่แอปส่งมา
  const rt = { sock: null, topic: null, joins: [], tracks: 0, track: null, casts: 0, cheers: [], closed: 0, present: [ME, 'f1', 'f2', 'f3'] };
  const meta = () => ({ metas: [{ phx_ref: 'x' }] });
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => {
    rt.sock = ws;
    ws.onMessage(raw => {
      const m = JSON.parse(raw);
      if (m.event === 'phx_join') {
        rt.topic = m.topic; rt.joins.push(m);
        ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
        ws.send(JSON.stringify({ topic: m.topic, event: 'presence_state', payload: Object.fromEntries(rt.present.map(k => [k, meta()])) }));
      } else if (m.event === 'presence' && m.payload?.event === 'track') { rt.tracks++; rt.track = m.payload.payload; }
      else if (m.event === 'broadcast' && m.payload?.event === 'cards') rt.casts++;
      else if (m.event === 'broadcast' && m.payload?.event === 'cheer') rt.cheers.push(m.payload.payload);
    });
    ws.onClose(() => { rt.closed++; });
  });
  const push = (event, payload) => rt.sock.send(JSON.stringify({ topic: rt.topic, event, payload }));
  let views = 0;
  const page = await ctx.newPage();
  // 0.53.72 ช่องวันส่งเป็นปุ่มเปิดปฏิทินของแอป → แตะเลือกเหมือนคนใช้ (เลื่อนเดือนถ้าวันอยู่เดือนถัดไป) · อ่านค่าจาก .value ของปุ่ม
  const pickDay = async (sel, d) => { const [y, m, n] = d.split('-').map(Number), day = page.locator(`.pk-day[aria-label^="${n} ${MON[m - 1]} ${y + 543}"]`); await page.click(sel); await page.waitForSelector('.pk.show .pk-grid'); for (let k = 0; k < 12 && !await day.count(); k++) await page.click('.pk-nav[aria-label="เดือนถัดไป"]'); await day.click(); await page.waitForSelector('.pk', { state: 'detached' }); };
  const valOf = sel => page.locator(sel).evaluate(e => e.value);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = async name => { if (SHOTS) { await wait(450); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  const toastText = () => page.evaluate(() => document.querySelector('#toast.show')?.textContent || '');
  // เมนูล่างหลบตอนเลื่อนลง → เลื่อนกลับบนสุดก่อนแตะ (เหมือนผู้ใช้จริง)
  const navTo = async r => { await page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = 0; p.dispatchEvent(new Event('scroll')); }); await wait(250); await page.locator(`#nav a[data-r="${r}"]`).click(); };

  // ห้องของเพื่อน (สร้างก่อนเราเข้า): งานเลยกำหนด 3 ใบ (ใส่ตั้งแต่ก่อนเราเข้า) + งานที่ยังทัน 3 ใบ
  const long = new Date(Date.now() - 20 * 864e5).toISOString();
  const room = { id: 'room-x', name: '4/16', code: 'W2KYGP', head: 'f1', kind: 'class' }; db.rooms.push(room);
  for (const f of ['f1', 'f2', 'f3', 'f4']) db.members.push({ room: room.id, user: f, joined: long });
  const mk = (by, title, subject, due, extra = {}) => { const c = { id: id(), room: room.id, by, title, subject, due, state: 'live', created_at: long, at: ++db.clock, ...extra }; db.cards.push(c); return c; };
  mk('f1', 'รายงานบทที่ 1', 'ฟิสิกส์', ymd(-12)); mk('f2', 'ใบงานเรื่องเซลล์', 'ชีวะ', ymd(-6)); mk('f1', 'อ่านบทที่ 2', 'ไทย', ymd(-2));
  const soon = mk('f2', 'แบบฝึกหัด 3.2 ข้อ 1–10', 'ฟิสิกส์', ymd(1)); mk('f1', 'Unit 5 Workbook', 'อังกฤษ', ymd(3)); mk('f3', 'เรียงความ ความทรงจำ', 'ไทย', ymd(6));
  const top = () => page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = 0; p.dispatchEvent(new Event('scroll')); });
  const bottom = () => page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = p.scrollHeight; });

  await page.goto(BASE + '?openExternalBrowser=1#/join/' + room.code);
  await page.waitForFunction(() => window.__sabaii?.state && (document.querySelector('#ob-skip') || window.__sabaii.state.prefs.onboarded)); // แบบสอบถามเปิดหลังซิงก์รอบแรกเสร็จ (เครื่องช้า = ช้า) → รอจนขึ้นจริง ไม่นับเวลา
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await page.waitForSelector('#onboard', { state: 'detached' }); }
  await page.waitForSelector('#rm-join-go', { timeout: 8000 }); await wait(400);
  await shot('n1-join');
  await page.click('#rm-join-go');
  await page.waitForSelector('.rm-offer', { timeout: 8000 }); await wait(300);
  const rows = await page.locator('.rm-offrow b').allInnerTexts();
  check('เข้าห้องแล้วถามใส่งานที่ยังไม่ถึงกำหนด 3 งาน (ไม่เอางานเลยกำหนด)', rows.length === 3 && !rows.some(t => /รายงานบทที่ 1|เซลล์|บทที่ 2/.test(t)), rows.join(' | '));
  check('บอกว่างานเลยกำหนดก่อนเข้าห้องไม่ได้ใส่ให้', (await page.locator('.rm-offer').innerText()).includes('ไม่ได้ใส่ให้'));
  await shot('n2-offer');
  await page.locator('.rm-offrow input').nth(2).uncheck();
  check('เอาติ๊กออก 1 → ปุ่มนับใหม่', (await page.locator('#rm-offer-go').innerText()).includes('ใส่ 2 งาน'));
  await page.click('#rm-offer-go'); await wait(700);
  const mine = await page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at && String(t.draft_key || '').startsWith('room:')).map(t => t.title));
  check('ใส่ 2 งานเข้างานฉันแล้ว', mine.length === 2 && mine.includes('แบบฝึกหัด 3.2 ข้อ 1–10'), mine.join(' | '));

  // งานเก่าพับไว้ (0.54 อยู่ในแท็บ งาน)
  await page.evaluate(() => document.querySelector('.rm2-tabs [data-tab="tasks"]')?.click()); await wait(300);
  const txt = await page.locator('.rm-cards').innerText();
  check('งานเลยกำหนดก่อนเข้าห้องไม่ขึ้นแดงด้านบน · พับเป็นแถว "งานก่อนคุณเข้าห้อง · 3"', !await page.locator('.rm-sec.rs-late').count() && (await page.locator('#rm-old').innerText()).includes('งานก่อนคุณเข้าห้อง · 3') && !txt.includes('รายงานบทที่ 1'));
  check('0.66 ไม่มีการ์ดพระเอกแล้ว · งานที่ยังทันอยู่บนสุดของแท็บงาน', await page.locator('.rm-hero').count() === 0 && (await page.locator('.rm-card').first().innerText()).includes('แบบฝึกหัด 3.2'));
  await top(); await shot('n3-board-top');
  await bottom(); await shot('n4-board-folded');
  await page.click('#rm-old'); await wait(300);
  check('แตะแล้วกางงานเก่าได้', (await page.locator('.rm-cards').innerText()).includes('รายงานบทที่ 1'));
  await bottom(); await shot('n5-board-open');

  // การ์ดของเพื่อน (เราเป็นสมาชิกธรรมดา) → ไม่มีปุ่มแก้
  await top(); await wait(250);
  await page.locator('.rm-card', { hasText: 'แบบฝึกหัด 3.2' }).first().click(); await wait(400);
  check('การ์ดของเพื่อน (เราเป็นสมาชิก) → ไม่มีปุ่มแก้ไข', await page.locator('#rm-edit').count() === 0);
  await page.keyboard.press('Escape'); await wait(350);

  // การ์ดของฉัน → แก้
  const mineCard = mk(ME, 'ทำโจทย์หน้า 40', 'คณิต', ymd(2), { created_at: new Date().toISOString() });
  await page.evaluate(id => window.__sabaii.addTasks([{ title: 'ทำโจทย์หน้า 40', subject_name: 'คณิต', due_date: null, draft_key: 'room:' + id }]), mineCard.id);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1000);
  await page.locator('.rm-card', { hasText: 'ทำโจทย์หน้า 40' }).first().click(); await wait(450);
  check('การ์ดของฉัน → มีปุ่มแก้ไข', await page.locator('#rm-edit').count() === 1);
  await shot('n6-card-sheet');
  await page.click('#rm-edit'); await wait(500);
  check('กล่องแก้การ์ดเติมของเดิมไว้', await page.inputValue('#rm-edit-title') === 'ทำโจทย์หน้า 40' && await valOf('#rm-edit-due') === ymd(2));
  // 0.53.64 การ์ดที่ยืนยันแล้ว: สมาชิกธรรมดาเปลี่ยนชื่อ/วันส่งไม่ได้ (ช่องล็อก + บอกเหตุผล) · เป็นคนจดแล้วแก้ได้
  check('0.53.64 สมาชิกธรรมดา + การ์ดยืนยันแล้ว → ชื่อ/วันส่งล็อก บอกว่าใครแก้ได้', await page.locator('#rm-edit-title[readonly]').count() === 1 && await page.locator('#rm-edit-due').isDisabled() && (await page.locator('.rm-form').innerText()).includes('เปลี่ยนชื่อหรือวันส่งได้เฉพาะหัวห้อง ผู้ดูแล หรือคนจด'));
  await page.keyboard.press('Escape'); await wait(400);
  mrec(room.id, ME).role = 'scribe'; await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(1000);
  await page.locator('.rm-card', { hasText: 'ทำโจทย์หน้า 40' }).first().click(); await page.waitForSelector('#rm-edit'); await wait(450);
  await page.click('#rm-edit'); await page.waitForSelector('#rm-edit-title:not([readonly])'); await wait(500);
  await page.fill('#rm-edit-title', 'ทำโจทย์หน้า 40–42'); await pickDay('#rm-edit-due', ymd(4));
  await shot('n7-edit');
  await page.click('#rm-edit-go'); await wait(400);
  const tt = await toastText();
  await wait(600);
  check('บันทึกแล้วการ์ดของห้องเปลี่ยน', mineCard.title === 'ทำโจทย์หน้า 40–42' && mineCard.due === ymd(4));
  check('บอกว่างานในงานฉันเปลี่ยนตามด้วย', tt.includes('เปลี่ยนตาม'), tt);
  const t1 = await page.evaluate(id => window.__sabaii.state.tasks.find(t => t.draft_key === 'room:' + id), mineCard.id);
  check('งานฉันที่ผูกกับการ์ด: ชื่อ + วันส่งเปลี่ยนตาม', t1.title === 'ทำโจทย์หน้า 40–42' && t1.due_date === ymd(4), JSON.stringify({ title: t1.title, due: t1.due_date }));

  mrec(room.id, ME).role = 'member'; // กลับเป็นสมาชิกธรรมดา (หน้าตั้งค่าห้องด้านล่างเช็กแบบสมาชิก)
  // เพื่อนแก้การ์ด (บนเครื่องเพื่อน) → โหลดห้องใหม่ งานฉันเปลี่ยนตาม
  mrec(room.id, 'f2').role = 'scribe'; // การ์ดยืนยันแล้ว: คนแก้ต้องเป็นคนจดขึ้นไป (0028)
  rpc('room_card_edit', { p_card: soon.id, p_title: 'แบบฝึกหัด 3.2 ข้อ 1–15', p_subject: 'ฟิสิกส์', p_due: ymd(2) }, 'f2');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(500);
  const tt2 = await toastText(); await wait(700);
  const t2 = await page.evaluate(id => window.__sabaii.state.tasks.find(t => t.draft_key === 'room:' + id), soon.id);
  check('เพื่อนแก้การ์ด → งานฉันเปลี่ยนตามเอง', t2.title === 'แบบฝึกหัด 3.2 ข้อ 1–15' && t2.due_date === ymd(2), JSON.stringify({ title: t2.title, due: t2.due_date }));
  check('มีข้อความบอกว่าเพื่อนแก้', tt2.includes('เพื่อนแก้'), tt2);
  await top(); await wait(250);
  await page.locator('.rm-card', { hasText: 'แบบฝึกหัด 3.2' }).first().click(); await wait(450);
  check('การ์ดที่ถูกแก้บอกว่า "แก้แล้ว"', (await page.locator('.rm-meta > span > small').innerText()).includes('แก้แล้ว'));
  await page.keyboard.press('Escape'); await wait(350);

  // 0.51 หน้าตั้งค่าห้องของสมาชิกธรรมดา: ไม่มีตกแต่ง/ชื่อ/ประเภท/รหัส · มีแจ้งเตือน สมาชิก แชร์ QR · ออกจากห้อง · ไม่มีแถบชวนนั่ง
  await page.locator('.rm-set').click(); await wait(500);
  check('สมาชิกธรรมดา: ตั้งค่าห้องเห็นแค่ของตัวเอง (ปุ่มลัด 3 · ไม่มีเมนูหัวห้อง) + ออกจากห้อง',
    await page.locator('.rs-tile').count() === 3 && await page.locator('#rm-decor, #rs-rename, #rs-kind, #rs-code').count() === 0 && await page.locator('#rs-leave').count() === 1 && !(await page.locator('.rs-pen').count()));
  await shot('n9-settings-member');
  await page.goBack(); await wait(500);
  check('ย้อนกลับ → หน้าห้อง', await page.locator('.rm-cover').count() === 1);

  // แชร์รูปคิวอาร์: โลโก้ต้องไม่ว่าง (เครื่องทดสอบไม่มีฟอนต์อีโมจิ → ใช้ตัวอักษรแรกของชื่อห้อง)
  await page.evaluate(() => { window.__dl = null; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl = this.href; else o.call(this); }; navigator.canShare = () => false; });
  await page.locator('.rm-invite').click(); await wait(600);
  await page.click('#qr-share'); await page.waitForFunction(() => window.__dl, null, { timeout: 8000 });
  const logo = await page.evaluate(async () => {
    const im = new Image(); im.src = window.__dl; await im.decode();
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(450, 240, 180, 180).data, L = []; for (let i = 0; i < d.length; i += 4) L.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); const avg = L.reduce((a, b) => a + b) / L.length, white = L.filter(v => Math.abs(v - avg) > 50).length;
    return { white, url: c.toDataURL('image/png') };
  });
  check('รูปคิวอาร์ที่แชร์: โลโก้บนมีตัวอักษร/อีโมจิ ไม่ใช่สี่เหลี่ยมว่าง', logo.white > 400, 'จุดที่ต่างจากพื้น ' + logo.white);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'n8-share.png'), Buffer.from(logo.url.split(',')[1], 'base64'));
  // เครื่องที่วาดอีโมจินี้ไม่ได้ (ใช้อักษรที่ไม่มีฟอนต์แทน) → ต้องได้ตัวอักษรแรกของชื่อห้อง ไม่ใช่กล่องว่าง/กล่องเต้าหู้
  await page.keyboard.press('Escape'); await wait(400);
  room.theme = { p: 'navy', emoji: '\u{F0000}' };
  await page.evaluate(() => { window.__dl = null; document.dispatchEvent(new Event('visibilitychange')); }); await wait(1000);
  await page.locator('.rm-invite').click(); await wait(600);
  await page.click('#qr-share'); await page.waitForFunction(() => window.__dl, null, { timeout: 8000 });
  const logo2 = await page.evaluate(async () => {
    const im = new Image(); im.src = window.__dl; await im.decode();
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(450, 240, 180, 180).data, L = []; for (let i = 0; i < d.length; i += 4) L.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); const avg = L.reduce((a, b) => a + b) / L.length, white = L.filter(v => Math.abs(v - avg) > 50).length;
    return { white, url: c.toDataURL('image/png') };
  });
  check('ไม่มีฟอนต์อีโมจิ → ใช้ตัวอักษรแรกของชื่อห้อง (ไม่ว่าง ไม่ใช่กล่อง)', logo2.white > 400, 'จุดที่ต่างจากพื้น ' + logo2.white);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'n9-share-fallback.png'), Buffer.from(logo2.url.split(',')[1], 'base64'));

  check('ไม่มี error ในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  const bad = results.filter(x => !x).length;
  console.log(bad ? `\nตก ${bad} ข้อ` : `\nผ่านทั้งหมด ${results.length} ข้อ`);
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
