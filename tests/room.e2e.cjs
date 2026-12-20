// แท็บห้อง (0.24 · แทนสมุด) ในเบราว์เซอร์จริง — Supabase ปลอมที่ทำ room_* แบบในฐานข้อมูลจริง (supabase/migrations/20261130_0006_rooms.sql)
//   node tests/room.e2e.cjs [โฟลเดอร์เก็บภาพ]
// ยังไม่มีห้อง → สร้างห้อง → รหัสเชิญ → เพื่อนเข้า (รูปโปรไฟล์ + จุดสถานะ) → การ์ดของห้อง → ติ๊กกำลังทำ/เสร็จ → เพิ่มการ์ด → เพิ่มเข้างานของฉัน
// → รหัสผิด → สมาชิก → ออกจากห้อง · สมุดยังเปิดได้จากหน้าฉัน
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
let page; // 0.53.69 สลับห้องผ่านแผ่น (ชื่อห้อง ⌄)
const switchTo = async id => { await page.click('.rm-switch-open'); await new Promise(r => setTimeout(r, 450)); await page.locator(`.rsw-row[data-room="${id}"]`).click(); await new Promise(r => setTimeout(r, 900)); };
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
const id = () => '00000000-0000-4000-8000-' + String(++seq).padStart(12, '0'); // uuid เหมือนของจริง: 0.53.64 แอปโหลดรูปห้องเฉพาะที่อยู่ <uuid>/<ไฟล์>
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
      if (!member(r.id)) db.members.push({ room: r.id, user: uid }); return brief(r); }
    case 'room_leave': db.members = db.members.filter(m => !(m.room === b.p_room && m.user === uid)); return null;
    case 'room_view': {
      if (!member(b.p_room)) return err('ไม่ได้อยู่ในห้องนี้', '42501', 403);
      const r = db.rooms.find(x => x.id === b.p_room), mem = db.members.filter(m => m.room === r.id);
      const hd = mem.some(m => m.user === r.head) ? r.head : mem[0]?.user;
      const me = mrec(r.id, uid);
      return { room: { id: r.id, name: r.name, code: r.code, kind: r.kind || 'class', theme: r.theme || {}, my_notify: mrec(r.id, uid).notify || 'all', my_chat_notify: mrec(r.id, uid).chat || 'mention', my_snooze: mrec(r.id, uid).snooze || null, head: hd, is_head: hd === uid, my_role: roleIn(r.id, uid), muted_until: me.muted ? '2099-01-01T00:00:00Z' : null },
        members: mem.map(m => ({ id: m.user, name: db.profiles[m.user].name, avatar: db.profiles[m.user].avatar, me: m.user === uid, head: m.user === hd, role: m.user === hd ? 'head' : m.role || 'member', muted: !!m.muted, seen: db.profiles[m.user].seen })),
        cards: db.cards.filter(c => c.room === r.id && (c.state !== 'hidden' || modIn(r.id, uid))).map(c => ({ id: c.id, title: c.title, subject: c.subject, due_date: c.due, mine: c.by === uid, by: db.profiles[c.by]?.name, by_id: c.by,
          state: c.state, source: c.source || null, yes: db.votes.filter(v => v.card === c.id && v.vote === 'yes').map(v => v.user), no: db.votes.filter(v => v.card === c.id && v.vote === 'no').length,
          my_vote: db.votes.find(v => v.card === c.id && v.user === uid)?.vote || null,
          kind: c.kind || 'task', at_time: c.time || null, place: c.place || null, owners: c.owners || [], created_at: c.created_at || null,
          going: db.status.filter(x => x.card === c.id && x.status === 'going').map(x => x.user), cant: db.status.filter(x => x.card === c.id && x.status === 'cant').length,
          note: c.note || null, photo: c.photo || null, tint: c.tint || null, done_by: db.status.filter(x => x.card === c.id && x.status === 'done').map(x => x.user),
          done: db.status.filter(s => s.card === c.id && s.status === 'done').length, doing: db.status.filter(s => s.card === c.id && s.status === 'doing').map(s => s.user),
          status: db.status.find(s => s.card === c.id && s.user === uid)?.status || 'todo' })) };
    }
    case 'room_card_add': { if (!member(b.p_room)) return err('ไม่ได้อยู่ในห้องนี้', '42501', 403); if (mrec(b.p_room, uid).muted) return err('ตอนนี้ยังเพิ่มการ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)');
      if (b.p_kind === 'event' && !b.p_due) return err('นัดต้องมีวัน');
      const grp = db.rooms.find(r => r.id === b.p_room).kind === 'group';
      const c = { id: id(), room: b.p_room, by: uid, title: b.p_title, subject: b.p_subject, due: b.p_due, source: b.p_source, photo: b.p_photo || null, tint: b.p_tint || null,
        kind: b.p_kind || 'task', time: b.p_time || null, place: b.p_place || null, owners: (b.p_owners || []).filter(u => mrec(b.p_room, u)), at: ++db.clock, created_at: new Date().toISOString(),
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
    case 'room_card_edit': { const c = db.cards.find(x => x.id === b.p_card); if (!c || (c.by !== uid && !modIn(c.room, uid))) return err('แก้ได้เฉพาะคนเพิ่มการ์ด หัวห้อง และผู้ดูแล', '42501', 403);
      Object.assign(c, { title: b.p_title, subject: b.p_subject || null, due: b.p_due || null, edited_at: new Date().toISOString() }); db.edits = (db.edits || 0) + 1; return null; }
    case 'room_card_note': { const c = db.cards.find(x => x.id === b.p_card); if (!c || (c.by !== uid && !modIn(c.room, uid))) return err('แก้ได้เฉพาะคนเพิ่มการ์ด หัวห้อง และผู้ดูแล', '42501', 403); c.note = (b.p_note || '').trim() || null; return null; }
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
    if (p === '/functions/v1/ai-task') { // 0.65 AI ปลอม: ตอบเฉพาะชื่องานที่เทสต์รู้จัก · อื่น ๆ = ไม่มีงาน (แอปใช้ตัวแกะในเครื่อง)
      const t = (req.postDataJSON() || {}).text || '';
      const one = o => ({ note: '', tasks: [{ title: t, subject: '', type: 'homework', due_date: '', due_time: '', details: '', ...o }] });
      const out = t === 'สอบย่อยบทที่ 4' ? one({ subject: 'เคมี', due_date: ymd(9), details: '• บทที่ 4 ทั้งบท' })
        : t === 'ท่องศัพท์ unit 6' ? one({ subject: 'ฟิสิกส์', due_date: ymd(2), details: '• หน้า 40–42' })
        : /^(ระบำไทย|นาฏศิลป์)/.test(t) ? one({ subject: 'นาฏศิลป์' }) : {}; // 0.65.1 วิชาที่ไม่มีในรายการวิชาของเครื่อง
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(out) });
    }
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
  page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // 0.51 ตั้งค่าห้องเป็นหน้าเต็ม #/room/set
  const openSet = async () => { if (!await page.locator('.rs-hd').count()) { await page.locator('.rm-set').click(); await wait(500); } };
  const closeSet = async () => { if (await page.locator('.rs-hd').count()) { await page.goBack(); await wait(500); } };
  const shot = async name => { if (SHOTS) { await wait(450); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  const toastText = () => page.evaluate(() => document.querySelector('#toast.show')?.textContent || '');
  // 0.53.72 ช่องวันส่งเป็นปุ่มเปิดปฏิทินของแอป → แตะเลือกเหมือนคนใช้ (เลื่อนเดือนถ้าวันอยู่เดือนถัดไป) · อ่านค่าจาก .value ของปุ่ม
  const pickDay = async (sel, d) => { const [y, m, n] = d.split('-').map(Number), day = page.locator(`.pk-day[aria-label^="${n} ${MON[m - 1]} ${y + 543}"]`); await page.click(sel); await page.waitForSelector('.pk.show .pk-grid'); for (let k = 0; k < 12 && !await day.count(); k++) await page.click('.pk-nav[aria-label="เดือนถัดไป"]'); await day.click(); await page.waitForSelector('.pk', { state: 'detached' }); };
  const valOf = sel => page.locator(sel).evaluate(e => e.value);
  const pickClock = async (sel, t) => { const [hh, mm] = t.split(':').map(Number); await page.click(sel); await page.waitForSelector('.pk.show .pk-hours'); await page.click(`.pk-hours [data-v="${hh}"]`); await page.click(`.pk-mins [data-v="${mm}"]`); await page.locator('.pk-foot .btn.primary').click(); await page.waitForSelector('.pk', { state: 'detached' }); };
  // เมนูล่างหลบตอนเลื่อนลง → เลื่อนกลับบนสุดก่อนแตะ (เหมือนผู้ใช้จริง)
  const navTo = async r => { await page.evaluate(() => { const p = document.querySelector('#page'); p.scrollTop = 0; p.dispatchEvent(new Event('scroll')); }); await wait(250); await page.locator(`#nav a[data-r="${r}"]`).click(); };

  await page.goto(BASE + '#/home');
  await page.waitForFunction(() => window.__sabaii?.state && (document.querySelector('#ob-skip') || window.__sabaii.state.prefs.onboarded)); // แบบสอบถามเปิดหลังซิงก์รอบแรกเสร็จ (เครื่องช้า = ช้า) → รอจนขึ้นจริง ไม่นับเวลา
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await page.waitForSelector('#onboard', { state: 'detached' }); }
  await page.evaluate(() => window.__sabaii.addTasks([{ title: 'ตั้งวิชา', subject_name: 'ฟิสิกส์' }, { title: 'x', subject_name: 'ภาษาไทย' }, { title: 'y', subject_name: 'ภาษาอังกฤษ' }]));
  check('เมนูล่าง: ช่องที่ 3 = ห้อง (ไม่มีสมุดแล้ว)', await page.locator('#nav a[data-r="room"]').innerText() === 'ห้อง' && await page.locator('#nav a[data-r="notebook"]').count() === 0);
  await navTo('room');
  await page.waitForSelector('.rm-join0');
  check('0.66.1 ยังไม่มีห้อง → รูปงาน 3 ใบ + "คนเดียวจด ทั้งห้องได้งาน" + สแกน QR/ใส่รหัส + สร้างห้อง', await page.locator('.rm-j0pics img').count() === 3 && (await page.locator('.rm-join0 h2').innerText()).includes('ทั้งห้องได้งาน') && await page.locator('#rm-join0').count() === 1 && await page.locator('#rm-create0').count() === 1 && await page.locator('#nav a[data-r="room"][aria-current="page"]').count() === 1 && await page.evaluate(() => [...document.querySelectorAll('.rm-j0pics img')].every(i => i.complete && i.naturalWidth > 0)));
  await shot('room-1-empty');

  // รหัสผิด

  await page.click('#rm-join0'); await wait(400); await page.fill('#rm-code', 'zzzzz9'); await page.click('#rm-join-go'); await wait(400);
  check('รหัสผิด → บอกว่าไม่เจอห้อง (ตัวพิมพ์เล็กกลายเป็นใหญ่)', (await toastText()).includes('ไม่เจอห้องนี้') && await page.inputValue('#rm-code') === 'ZZZZZ9');
  await page.keyboard.press('Escape'); await wait(350);


  // สร้างห้อง
  await page.locator('#rm-create0').click(); await wait(350);
  await page.fill('#rm-name', 'ม.4/2'); await page.click('#rm-create-go'); await wait(700);
  const code = await page.locator('.qr-code span').allInnerTexts();
  check('สร้างห้อง → กล่องชวนเพื่อนโชว์รหัส 6 ตัว', code.join('').length === 6, code.join(''));
  await shot('room-2-invite');
  await page.keyboard.press('Escape'); await wait(400);
  check('ห้องใหม่ยังไม่มีการ์ด → บอกให้เพิ่ม', (await page.locator('.rm-empty b').innerText()).includes('ยังไม่มีการ์ด'));

  // เพื่อนเข้าห้อง + มีการ์ดจากเพื่อน (ทำในฐานข้อมูลปลอมแทนเครื่องเพื่อน)
  const room = db.rooms[0];
  for (const f of ['f1', 'f2', 'f3', 'f4', 'f5']) rpc('room_join', { p_code: room.code }, f);
  const c1 = rpc('room_card_add', { p_room: room.id, p_title: 'แบบฝึกหัด 3.2 ข้อ 1–10', p_subject: 'ฟิสิกส์', p_due: ymd(1) }, 'f1');
  rpc('room_card_add', { p_room: room.id, p_title: 'Unit 5 Workbook', p_subject: 'อังกฤษ', p_due: ymd(3) }, 'f4');
  rpc('room_card_add', { p_room: room.id, p_title: 'เรียงความ ความทรงจำ', p_subject: 'ไทย', p_due: ymd(6) }, 'f5');
  db.cards.forEach(c => { c.state = 'live'; }); // การ์ดของเพื่อนที่ยืนยันกันไปแล้ว
  db.cards.find(c => c.id === c1).note = '• ทำในสมุด เขียนวิธีทำด้วย\n• ส่งคาบแรกหน้าห้อง\n\nเริ่มยังไง\n☐ เปิดหนังสือหน้า 42'; // 0.61 รายละเอียด
  for (const [u, s] of [['f1', 'done'], ['f2', 'doing'], ['f3', 'doing'], ['f5', 'done']]) rpc('room_card_set', { p_card: c1, p_status: s }, u);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(900);
  const tab = async k => { await page.evaluate(k => document.querySelector(`.rm2-tabs [data-tab="${k}"]`)?.click(), k); await wait(300); };
  const mem = name => page.locator('.rm2-people .rm-memrow', { hasText: name });
  check('0.66 หน้าห้อง: ปกรูป + ชื่อห้อง ⌄ + วงสตอรี่ + ปุ่มแชทข้างปุ่มโพสต์ (0.68 เจ้าของ: "ให้มีหน้าแชทด้วยสิ" · ไม่มีอ่านด้วยกัน) + แท็บ ฟีด งาน คน ไฟล์ (เริ่มที่ฟีด)', await page.locator('.rm-cover.rm2 .rm2-ph').count() === 1 && await page.locator('.rm-sto').count() === 1 && await page.locator('.rm2-acts .rm-q').count() === 2 && await page.locator('.rm2-acts #ch-open').count() === 1 && await page.locator('.rm2-acts .rm-add').count() === 1 && await page.locator('.rm-q.study').count() === 0 && (await page.locator('.rm2-tabs button').allInnerTexts()).map(t => t.replace(/\d+/g, '').trim()).join() === 'ฟีด,งาน,คน,ไฟล์' && await page.locator('.rm2-tabs [data-tab="feed"][aria-selected="true"]').count() === 1);
  check('0.67 ทุกโพสต์มีปุ่มคุยในแถวปุ่ม · ยังไม่มีใครคุย = ไม่มีบรรทัด "ตอบกลับ" ว่าง ๆ (การ์ดกระชับ)', await page.locator('.rm2-post').count() > 0 && await page.locator('.rm2-post .rp-b.talk').count() === await page.locator('.rm2-post').count() && await page.locator('.rm2-post .ch-talk.x0').count() === 0);
  { const hs = await page.locator('.rm2-post').evaluateAll(ps => ps.map(p => Math.round(p.getBoundingClientRect().height)));
    check('0.67 โพสต์ไม่ใหญ่เกิน: ทุกใบสูงไม่เกินครึ่งจอ', hs.every(x => x <= 844 / 2), hs.join(', ')); }
  { const x = await page.evaluate(() => { const ps = [...document.querySelectorAll('.rx-list > .rm2-post')];
      return { n: ps.length, av: ps.every(p => p.querySelector('.rx-av') && p.querySelector('.rx-main')), box: ps.some(p => getComputedStyle(p).boxShadow !== 'none'), done: ps.map(p => p.querySelector('.rp-b.done b')?.textContent).join() }; });
    check('0.67.1 ฟีดแบบไทม์ไลน์ X: แผ่นเดียว โพสต์เป็นแถว (รูปโปรไฟล์ซ้าย) ไม่มีการ์ดแยกใบ · ไอคอนส่งแล้วบอก x/ห้อง', x.n === 3 && x.av && !x.box && /^\d+\/6(,\d+\/6)*$/.test(x.done), JSON.stringify(x)); }
  { const ring = await page.locator('.rm-sto .sy-r.new').first().evaluate(r => { const i = r.firstElementChild, a = r.getBoundingClientRect(), b = i.getBoundingClientRect(), cs = getComputedStyle(i);
      return { bg: getComputedStyle(r).backgroundImage, gap: a.width - b.width, shadow: cs.boxShadow }; });
    check('0.67 วงยังไม่ดูเห็นสีรุ้งจริง (ไม่มีเงาสีพื้นทับวง · วงหนา 3px รอบรูป)', /gradient/.test(ring.bg) && ring.gap >= 6 && ring.shadow === 'none', JSON.stringify(ring)); }
  check('0.66 ฟีด: ทุกงานเป็นโพสต์ (ไม่มีการ์ดพระเอก) · มีปุ่มคุย/ส่งแล้ว/LINE/ใส่งานฉัน · ท้ายฟีด "ตามทันห้องแล้ว"', await page.locator('.rm-hero').count() === 0 && await page.locator('.rm2-post').count() === 3 && await page.locator('.rm2-post .rp-b.done').count() === 3 && await page.locator('.rm2-post a.rp-b.line').count() === 3 && await page.locator('.rm2-post .rp-mine').count() === 3 && (await page.locator('.rp-end').innerText()).includes('ตามทันห้องแล้ว'));
  check('0.66 วงสตอรี่: เพื่อน 3 คนโพสต์งาน ยังไม่ได้ดู (วงรุ้ง) + วงชวนเพื่อน', await page.locator('.rm-sto .sy-r.new').count() === 3 && await page.locator('.rm-sto .sy-inv').count() === 1);
  check('0.54 แท็บงานมีเลขแดง = งานที่ฉันยังไม่เสร็จ 3', (await page.locator('.rm2-tabs [data-tab="tasks"] .rm2-tn').innerText()) === '3');
  await shot('room-3a-feed');
  await page.locator('.rm-sto .sy-ring[data-by]').first().click(); await page.waitForSelector('.sy-v'); await wait(400);
  check('0.66 แตะวง → สตอรี่งานเต็มจอ (1/1) · ปุ่มส่งแล้ว + ใส่งานฉัน + ถามคนโพสต์', (await page.locator('.sy-count').textContent()) === '1/1' && await page.locator('.sy-done').count() === 1 && await page.locator('.sy-mine').count() === 1 && /^ตอบ/.test(await page.locator('.sy-ask').getAttribute('placeholder')));
  await shot('room-3b-new');
  await page.keyboard.press('Escape'); await wait(450);
  check('0.66 ดูแล้ว → วงนั้นเป็นสีเทา (เหลือวงรุ้ง 2)', await page.locator('.rm-sto .sy-r.new').count() === 2);
  { // 0.67 แถบเวลาแบบ IG: เส้นบนค่อย ๆ เต็ม · แตะค้าง = หยุด · ครบเวลา = ไปวงของเพื่อนคนถัดไปเอง · จบคนสุดท้าย = ปิด
    await page.locator('.rm-sto .sy-ring[data-by]').first().click(); await page.waitForSelector('.sy-v'); await wait(1200);
    const fill = () => page.evaluate(() => { const m = getComputedStyle(document.querySelector('.sy-bars i.cur > b')).transform; return m === 'none' ? 1 : +m.split(/[(,]/)[1]; });
    const f1 = await fill(), who1 = await page.locator('.sy-who b').innerText();
    check('0.67 สตอรี่: เส้นเวลาด้านบนค่อย ๆ เต็ม', f1 > 0.1 && f1 < 0.6, f1.toFixed(2));
    const st = await page.locator('.sy-stage').boundingBox();
    await page.mouse.move(st.x + st.width / 2, st.y + st.height / 2); await page.mouse.down(); await wait(400);
    const p1 = await fill(); await wait(900); const p2 = await fill();
    check('0.67 แตะค้างบนรูป = หยุดเวลา + ซ่อนปุ่ม', Math.abs(p2 - p1) < 0.02 && await page.locator('.sy-v.held').count() === 1, `${p1.toFixed(2)} → ${p2.toFixed(2)}`);
    await page.mouse.up(); await wait(200);
    check('0.67 ปล่อยนิ้วหลังแตะค้าง = ไม่ข้ามไปชิ้นถัดไป', (await page.locator('.sy-who b').innerText()) === who1 && await page.locator('.sy-v.held').count() === 0);
    await page.waitForFunction(w => document.querySelector('.sy-who b')?.textContent !== w, who1, { timeout: 9000 }).catch(() => {});
    const who2 = await page.locator('.sy-who b').innerText().catch(() => '');
    check('0.67 ครบเวลา → ไปสตอรี่ของเพื่อนคนถัดไปเอง (แบบ IG)', who2 && who2 !== who1, `${who1} → ${who2}`);
    await page.waitForSelector('.sy-v', { state: 'detached', timeout: 15000 }).catch(() => {});
    check('0.67 ดูจบคนสุดท้าย → ปิดเอง · วงที่ดูแล้วเป็นสีเทาหมด', await page.locator('.sy-v').count() === 0 && await page.locator('.rm-sto .sy-r.new').count() === 0); await wait(300);
  }
  if (SHOTS) for (const v of ['x']) { // 0.67.1 ภาพเทียบการ์ดตัวหนังสือ 3 แบบ
    await page.evaluate(v => { localStorage.setItem('sabaii.rpt', v); localStorage.setItem('sabaii.rmnew', '{}'); document.dispatchEvent(new Event('visibilitychange')); }, v); await wait(1200);
    await page.mouse.move(195, 600); await page.mouse.wheel(0, 760); await shot('room-671-text-' + v); await page.mouse.wheel(0, -3000); await wait(300);
  }
  if (SHOTS) { // 0.67 ภาพหน้าจอ: ฟีดที่มีรูปกระดานจริง (ภาพเฉพาะตอนเก็บภาพ · ไม่มีผลกับเทสต์อื่น)
    const keep = db.cards.map(c => [c, c.photo, c.at]), pics = ['board.jpg', 'sheet.jpg'];
    db.cards.filter(c => c.room === room.id).slice(0, 2).forEach((c, k) => { const key = `${room.id}/shot${k}.jpg`, buf = fs.readFileSync(path.join(ROOT, 'assets/landing/photos', pics[k]));
      db.photos = { ...(db.photos || {}), [key]: buf, [key.replace(/\.jpg$/, '.s.jpg')]: buf }; c.photo = key; });
    await page.evaluate(() => { localStorage.removeItem('sabaii.rmnew'); document.dispatchEvent(new Event('visibilitychange')); }); await wait(1800);
    await shot('room-67-feed-photos');
    await page.mouse.move(195, 600); await page.mouse.wheel(0, 820); await shot('room-67-feed-photos-2'); await page.mouse.wheel(0, -3000); await wait(300);
    await page.locator('.rm-sto .sy-ring[data-by]').first().click(); await page.waitForSelector('.sy-v'); await wait(2600); await shot('room-67-story-timer');
    await page.keyboard.press('Escape'); await wait(400);
    keep.forEach(([c, ph]) => { c.photo = ph; });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(900);
  }
  await tab('people');
  check('เพื่อนเข้าห้อง 6 คน → แท็บคน: รายชื่อครบ 6 คน (รูปโปรไฟล์จริง · ไม่มีรูป = ตัวอักษร)', await page.locator('.rm2-people .rm-memrow').count() === 6 && await page.locator('.rm2-people img').count() >= 3);
  check('จุดสถานะ: กำลังทำ 2 · ออนไลน์ 2 (มายด์ + ฉัน) · ออฟไลน์ 2', await page.locator('.rm2-people .rm-dot.doing').count() === 2 && await page.locator('.rm2-people .rm-dot.off').count() === 2 && await page.locator('.rm2-people .rm-dot.on').count() === 2 && (await mem('ต้น').innerText()).includes('ทำ แบบฝึกหัด 3.2'));
  await shot('room-3c-people');
  await tab('tasks');
  const first = page.locator('.rm-card', { hasText: 'แบบฝึกหัด 3.2' }).first();
  check('0.66 แท็บงาน: ไม่มีการ์ดพระเอก · แถวบอก "ส่งแล้ว 2/6" + วงติ๊กของฉันทางขวา', await page.locator('.rm-hero').count() === 0 && (await first.innerText()).includes('ส่งแล้ว 2/6') && await first.locator('.rm-tick').count() === 1);

  await shot('room-3-board');

  // ติ๊กของฉัน
  await first.click(); await wait(400);
  await shot('room-4-card');
  check('0.61 แผ่นการ์ดโชว์รายละเอียด (ข้อ • + ช่องติ๊ก)', (await page.locator('.rm-sheet .rm-notebody').innerText()).includes('ส่งคาบแรกหน้าห้อง') && await page.locator('.rm-sheet .rm-nck').count() === 1);
  await page.locator('.rm-seg button', { hasText: 'กำลังทำ' }).click(); await wait(800);
  check('ติ๊ก "กำลังทำ" → การ์ดย้ายไปคอลัมน์กำลังทำ', db.status.some(s => s.user === ME && s.status === 'doing') && await page.locator('.rm-lanes button[aria-selected="true"]').innerText().then(t => t.startsWith('ต้องทำ')) && await page.locator('.rm-card').count() === 2);
  await page.locator('.rm-lanes button', { hasText: 'กำลังทำ' }).click(); await wait(200);
  await page.locator('.rm-card').first().click(); await wait(400);
  await page.locator('.rm-seg button', { hasText: 'เสร็จ' }).click(); await wait(300);
  check('ติ๊ก "เสร็จ" → บอกว่าห้องเสร็จแล้วกี่คน', (await toastText()).includes('เสร็จแล้ว! ห้องเสร็จ 3/6'));
  await wait(700);
  await page.locator('.rm-lanes button', { hasText: 'เสร็จ' }).click(); await wait(200);
  check('คอลัมน์เสร็จมีการ์ดนั้น (ขีดฆ่า)', await page.locator('.rm-card.isdone').count() === 1);

  // เพิ่มเข้างานของฉัน
  await page.locator('.rm-card').first().click(); await wait(400);
  await page.locator('.rm-sheet-actions .btn.ghost:not(.rm-edit)').click(); await wait(500);
  const mine = await page.evaluate(id => window.__sabaii.state.tasks.filter(t => t.draft_key === 'room:' + id).map(t => t.title), c1);
  check('เพิ่มเข้างานของฉัน → งานส่วนตัวพร้อมวิชาและกำหนดส่ง', mine.length === 1 && mine[0].startsWith('แบบฝึกหัด'));
  check('0.61 รายละเอียดของการ์ดตามไปในงานฉัน', await page.evaluate(id => (window.__sabaii.state.tasks.find(t => t.draft_key === 'room:' + id)?.description || '').includes('☐ เปิดหนังสือหน้า 42'), c1));
  await page.locator('.rm-card').first().click(); await wait(400);
  check('เพิ่มแล้ว → บอก "อยู่ในงานฉันแล้ว" แทนปุ่มใส่ (0.57.28 · ไม่ซ้ำ)', (await page.locator('.rm-sheet-actions .rm-inmine').innerText()).includes('อยู่ในงานฉันแล้ว') && await page.locator('.rm-sheet-actions .btn', { hasText: 'ใส่งานฉัน' }).count() === 0);
  await page.keyboard.press('Escape'); await wait(350);

  // เพิ่มการ์ด
  await page.locator('.rm-lanes button', { hasText: 'ต้องทำ' }).click(); await wait(200);
  await page.locator('.rm-add').click(); await wait(350); await page.click('#rm-add-detail'); await wait(400);
  await page.fill('#rm-card-title', 'สอบย่อยบทที่ 4');
  await page.locator('.rm-chips button', { hasText: 'ฟิสิกส์' }).click();
  await pickDay('#rm-card-due', ymd(4));
  await shot('room-5-add');
  await page.click('#rm-card-go'); await wait(800);
  check('เพิ่มการ์ดให้ทั้งห้อง → ขึ้นในต้องทำ', db.cards.some(c => c.title === 'สอบย่อยบทที่ 4' && c.subject === 'ฟิสิกส์' && c.by === ME) && (await page.locator('.rm-cards').innerText()).includes('สอบย่อยบทที่ 4'));
  const sq = db.cards.find(c => c.title === 'สอบย่อยบทที่ 4');
  check('0.65 AI ไม่ทับวิชา/วันที่เลือกเอง · เติมรายละเอียดที่ยังว่างให้', sq?.subject === 'ฟิสิกส์' && sq?.due === ymd(4) && sq?.note === '• บทที่ 4 ทั้งบท', JSON.stringify(sq));
  // 0.65 พิมพ์แค่ชื่อ → หยุดพิมพ์ → AI เติมวิชา วันส่ง รายละเอียดให้เอง
  await page.locator('.rm-add').click(); await wait(350); await page.click('#rm-add-detail'); await wait(400);
  await page.fill('#rm-card-title', 'ท่องศัพท์ unit 6'); await wait(1800);
  check('0.65 เพิ่มการ์ด: พิมพ์ชื่อแล้ว AI เติมวิชา · วันส่ง · รายละเอียด', await page.locator('.rm-chips button[aria-pressed="true"]', { hasText: 'ฟิสิกส์' }).count() === 1
    && (await valOf('#rm-card-due')) === ymd(2) && (await page.inputValue('#rm-card-note')) === '• หน้า 40–42');
  await shot('room-5a-add-ai');
  await page.click('#rm-card-go'); await wait(900);
  const ts = db.cards.find(c => c.title === 'ท่องศัพท์ unit 6');
  check('0.65 การ์ดที่ AI ช่วยเติม → ห้องได้วิชา วันส่ง รายละเอียดครบ', ts?.subject === 'ฟิสิกส์' && ts?.due === ymd(2) && ts?.note === '• หน้า 40–42', JSON.stringify(ts));
  // 0.38 จดครั้งเดียว ได้ทั้งงานฉันและห้อง: ปุ่มเพิ่มการ์ด → 4 แบบเหมือนหน้าแรก → พิมพ์ภาษาพูด → การ์ดของห้อง + งานของฉัน ผูกกัน
  await page.locator('.rm-add').click(); await wait(400);
  check('เพิ่มการ์ด → เลือกจดได้ 4 แบบ (ถ่ายรูปกระดาน · พูด · พิมพ์ · แนบรูป) + แบบละเอียด', await page.locator('.rm-pk').count() === 4 && await page.locator('#rm-add-detail').count() === 1);
  await page.locator('.rm-pk.pk-txt').click(); await page.waitForSelector('#add-text'); await wait(500);
  check('กล่องพิมพ์งาน: บันทึกไปที่ งานฉัน + ห้องนี้ (เลือกไว้แล้ว)', await page.locator('.sh-chip.on').count() === 2 && (await page.locator('#add-save').innerText()).includes('ส่งให้ห้อง'));
  await page.fill('#add-text', 'เคมี ใบงานเรื่องโมล ส่งพรุ่งนี้'); await wait(300);
  await page.click('#add-save'); await wait(1500);
  const shc = db.cards.find(c => c.title === 'ใบงานเรื่องโมล');
  const smine = await page.evaluate(() => window.__sabaii.state.tasks.filter(t => t.title === 'ใบงานเรื่องโมล').map(t => t.draft_key));
  check('ส่งแล้ว → การ์ดของห้อง (วิชา + วันส่งจากที่พิมพ์) + งานของฉันผูกกับการ์ด', !!shc && shc.subject === 'เคมี' && shc.due === ymd(1) && smine.length === 1 && smine[0] === 'room:' + shc?.id, JSON.stringify(smine));
  await page.locator('.rm-add').click(); await wait(400); await page.locator('.rm-pk.pk-txt').click(); await page.waitForSelector('#add-text'); await wait(500);
  await page.locator('.sh-chip[data-t="mine"]').click(); await wait(200);
  await page.fill('#add-text', 'เคมี ใบงานเรื่องโมล ส่งพรุ่งนี้'); await page.click('#add-save'); await wait(1500);
  check('ส่งงานเดิมซ้ำ (ไม่ใส่งานฉัน) → ห้องไม่ได้การ์ดซ้ำ', db.cards.filter(c => c.title === 'ใบงานเรื่องโมล').length === 1);
  // 0.39.1 แชร์การบ้านจาก LINE → งานฉัน + ห้องล่าสุด เลือกไว้ให้แล้ว → ได้การ์ดทุกข้อ
  await page.goto(BASE + '?share_text=' + encodeURIComponent('📢 แจ้งการบ้าน\n1️⃣ คณิต ใบงาน 9 ส่งพรุ่งนี้\n2️⃣ ไทย อ่านบทที่ 6 สรุป ส่งพรุ่งนี้'));
  await page.waitForSelector('#add-text', { timeout: 8000 }).catch(() => {}); await wait(800);
  check('แชร์จาก LINE: เลือกงานฉัน + ห้องไว้แล้ว · แยก 2 งาน', await page.locator(`.sh-chip.on[data-room="${room.id}"]`).count() === 1 && await page.locator('.sh-chip.on[data-t="mine"]').count() === 1
    && await page.locator('.qpreview .qrow').count() === 2 && (await page.locator('#add-save').innerText()).includes('ส่งให้ห้อง'));
  await shot('room-5c-share-line');
  await page.click('#add-save'); await wait(1800);
  check('แชร์จาก LINE → การ์ดในห้องครบ 2 ใบ + งานฉัน 2 งาน', ['ใบงาน 9', 'อ่านบทที่ 6 สรุป'].every(t => db.cards.some(c => c.title === t && c.room === room.id))
    && (await page.evaluate(() => window.__sabaii.state.tasks.filter(t => /ใบงาน 9|อ่านบทที่ 6/.test(t.title) && !t.deleted_at).length)) === 2, JSON.stringify(db.cards.map(c => c.title)));
  // 0.65.1 การ์ดที่ยัง "ไม่ระบุวิชา" (ของฉัน/ฉันเป็นหัวห้อง) → เปิดห้อง = AI อ่านชื่อแล้วใส่วิชาให้เอง
  rpc('room_card_add', { p_room: room.id, p_title: 'นาฏศิลป์', p_subject: null, p_due: ymd(1) });
  await page.goto(BASE + '#/room'); await page.reload(); await wait(2500);
  const ns = db.cards.find(c => c.title === 'นาฏศิลป์');
  check('0.65.1 การ์ดไม่ระบุวิชา → AI ใส่วิชาให้ (วิชาที่ไม่มีในรายการก็ได้)', ns?.subject === 'นาฏศิลป์' && !(await page.locator('.rm-card', { hasText: 'นาฏศิลป์' }).first().innerText()).includes('ไม่ระบุวิชา'), JSON.stringify(ns));
  const edits = db.edits; await page.reload(); await wait(1500);
  check('0.65.1 ลองการ์ดละครั้ง (เปิดห้องซ้ำไม่เรียก AI/แก้ซ้ำ)', db.edits === edits);
  // 0.65.1 เพิ่มการ์ด: AI ตอบวิชาที่ไม่มีในชิป → เพิ่มชิปวิชานั้นแล้วเลือกให้
  await page.locator('.rm-add').click(); await wait(350); await page.click('#rm-add-detail'); await wait(400);
  await page.fill('#rm-card-title', 'ระบำไทย'); await wait(1800);
  check('0.65.1 เพิ่มการ์ด: วิชาที่ไม่มีในชิป (นาฏศิลป์) → ขึ้นชิปและเลือกให้', await page.locator('.rm-chips button[aria-pressed="true"]', { hasText: 'นาฏศิลป์' }).count() === 1);
  await page.click('#rm-card-go'); await wait(900);
  check('0.65.1 การ์ด "ระบำไทย" ได้วิชานาฏศิลป์', db.cards.find(c => c.title === 'ระบำไทย')?.subject === 'นาฏศิลป์');
  // 0.31 ถ่ายรูปกระดาน → หน้าการ์ดของทั้งห้อง
  await page.locator('.rm-add').click(); await wait(400); await page.click('#rm-add-detail'); await wait(400);
  await page.click('#rm-card-photo'); await page.waitForSelector('#cam');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#cam-album')]);
  await chooser.setFiles(path.join(ROOT, 'assets/landing/photos/chalk.jpg')); await page.waitForSelector('.rm-shot-img', { timeout: 5000 }).catch(() => {}); await wait(300);
  check('ถ่ายรูปกระดานในกล่องเพิ่มการ์ด → เห็นรูปย่อ · ที่มาเปลี่ยนเป็นกระดาน', await page.locator('.rm-shot-img').count() === 1 && await page.locator('.rm-srcs [data-src="board"][aria-pressed="true"]').count() === 1);
  await page.fill('#rm-card-title', 'สรุปบทชีวะ'); await page.click('#rm-card-go'); await wait(1200);
  const pc0 = db.cards.find(c => c.title === 'สรุปบทชีวะ');
  check('อัปโหลดรูปไปโฟลเดอร์ของห้อง + สีพื้นจากรูป → การ์ดมีรูปย่อ', !!pc0 && pc0.photo?.startsWith(room.id + '/') && /^#[0-9a-f]{6}$/i.test(pc0.tint || '') && !!db.photos?.[pc0.photo] && await page.evaluate(() => [...document.querySelectorAll('.rm-th')].some(e => e.style.backgroundImage.includes('blob:'))));

  // 0.55 สถานะของฉัน: ห้องกับงานฉันเป็นอันเดียวกัน · ค้นหา/เลือกวิชา · ป้าย "ของฉัน" แยกจากวงแหวน "ทั้งห้อง"
  const myTask = t => page.evaluate(x => window.__sabaii.state.tasks.find(k => k.title === x && !k.deleted_at && String(k.draft_key || '').startsWith('room:')), t);
  check('0.55 เสร็จในห้องแล้ว → งานฉันที่ผูกไว้เป็น "เสร็จ" ตาม', (await myTask('แบบฝึกหัด 3.2 ข้อ 1–10'))?.status === 'done');
  const mole = await myTask('ใบงานเรื่องโมล');
  await page.evaluate(id => window.__sabaii.patchTask(id, { status: 'done' }), mole.id);
  await page.evaluate(() => { location.hash = '#/home'; }); await wait(500); await page.evaluate(() => { location.hash = '#/room'; }); await wait(1800);
  check('0.55 ติ๊กเสร็จใน "งานฉัน" → ในห้องฉันก็ส่งแล้ว (เพื่อนเห็นวงแหวนขึ้น)', db.status.some(x => x.card === shc.id && x.user === ME && x.status === 'done'));
  await tab('feed');
  const feedTxt = await page.locator('.rm2-feed').innerText();
  check('0.56.4 ฟีด: งานที่ฉันส่งแล้วไม่แสดง (ยังอยู่ในแท็บงาน › เสร็จ)', !feedTxt.includes('ใบงานเรื่องโมล') && !feedTxt.includes('แบบฝึกหัด 3.2') && await page.locator('.rm2-post').count() > 0);
  await shot('room-feed-nodone');
  await tab('tasks');
  check('0.66 แถวงานมีวงติ๊ก "ฉันส่งแล้ว" (แทนวงแหวนทั้งห้อง)', await page.locator('.rm-card .rm-tick').count() > 0 && await page.locator('.rm-card .rm-tick.on').count() === 0);
  check('0.55 ยังไม่อยู่ในงานฉัน = ปุ่ม "+ ใส่งานฉัน" บนการ์ด', await page.locator('.rm-card .rm-my.add').count() > 0);
  await page.fill('#rm-q', 'สอบย่อย'); await wait(700);
  check('0.55 ค้นหางานในห้อง → เหลือแค่ที่ตรง', (await page.locator('.rm-cards .rm-card').count()) === 1 && (await page.locator('.rm-cards').innerText()).includes('สอบย่อยบทที่ 4') && await page.locator('#rm-q:focus').count() === 1);
  await page.fill('#rm-q', ''); await wait(700);
  await page.locator('.rm-fchip', { hasText: 'ฟิสิกส์' }).click(); await wait(400);
  check('0.55 เลือกวิชา → เหลือแค่การ์ดวิชานั้น', (await page.locator('.rm-cards .rm-card').allInnerTexts()).every(t => t.includes('ฟิสิกส์')) && await page.locator('.rm-cards .rm-card').count() >= 1);
  await shot('room-55-find');
  await page.locator('.rm-fchip', { hasText: 'ทุกวิชา' }).click(); await wait(300);
  await page.locator('.rm-card', { hasText: 'สอบย่อยบทที่ 4' }).first().click(); await wait(450);
  await page.locator('.rm-sheet-actions .btn.danger').click(); await wait(450);
  check('0.55 ลบการ์ด → บอกว่างานในงานฉันของทุกคนยังอยู่', (await page.locator('.confirm .rm-keep').innerText()).includes('ยังอยู่'));
  await shot('room-55-delete');
  await page.locator('.confirm .btn.ghost').click(); await wait(300);

  // 0.34.1 แตะรูปกระดาน → เต็มจอ ซูมได้ · เพิ่มเข้างานของฉัน → รูปตามไปเป็นโน้ต
  await page.locator('.rm-card', { hasText: 'สรุปบทชีวะ' }).first().click(); await wait(500);
  await page.locator('.rm-sheet .rm-photo').click(); await wait(400);
  check('แตะรูปกระดานในการ์ด → เปิดเต็มจอ', await page.locator('.viewer img').count() === 1 && (await page.locator('.viewer img').getAttribute('src')).startsWith('blob:'));
  const vb = await page.locator('.viewer').boundingBox();
  await page.mouse.dblclick(vb.x + vb.width / 2, vb.y + vb.height / 2); await wait(400);
  const zs = () => page.evaluate(() => { const m = getComputedStyle(document.querySelector('.viewer img')).transform; return m === 'none' ? 1 : new DOMMatrix(m).a; });
  check('แตะสองครั้ง → ซูมเข้า', await zs() > 2 && await page.locator('.viewer.zoomed').count() === 1, String(await zs()));
  await page.mouse.dblclick(vb.x + vb.width / 2, vb.y + vb.height / 2); await wait(400);
  await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await page.mouse.wheel(0, -400); await wait(200);
  check('แตะสองครั้งอีกที → คืนขนาด · ล้อเมาส์ซูมได้', await zs() > 1.5);
  const z0 = await zs();
  await page.evaluate(() => { // สองนิ้วถ่าง (pointer แบบ touch)
    const v = document.querySelector('.viewer'), cx = innerWidth / 2, cy = innerHeight / 2;
    const ev = (type, id, x) => v.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: cy, bubbles: true }));
    ev('pointerdown', 11, cx - 40); ev('pointerdown', 12, cx + 40);
    ev('pointermove', 11, cx - 80); ev('pointermove', 12, cx + 80);
    ev('pointerup', 11, cx - 80); ev('pointerup', 12, cx + 80);
  }); await wait(300);
  check('สองนิ้วถ่าง → ซูมเพิ่ม (มือถือ)', await zs() > z0 * 1.6, `${z0.toFixed(2)} → ${(await zs()).toFixed(2)}`);
  await page.keyboard.press('Escape'); await wait(300);
  check('Esc → ปิดรูป กลับมาที่การ์ดเดิม', await page.locator('.viewer').count() === 0 && await page.locator('.rm-sheet').count() === 1);
  await page.locator('.rm-sheet-actions .btn.ghost:not(.rm-edit)').click(); await wait(1200);
  const pimg = await page.evaluate(id => { const s = window.__sabaii; const t = s.state.tasks.find(t => t.draft_key === 'room:' + id); return t ? s.state.attachments.filter(a => a.task_id === t.id && a.kind === 'image' && a.blob instanceof Blob).length : -1; }, pc0.id);
  check('เพิ่มการ์ดมีรูปเข้างานของฉัน → รูปกระดานเป็นโน้ตของงานนั้น', pimg === 1, String(pimg));
  // งานที่เพิ่มไปก่อนรุ่นนี้ (ไม่มีรูป) → เปิดห้องแล้วเติมรูปให้เอง ครั้งเดียว
  rpc('room_card_add', { p_room: room.id, p_title: 'ใบงานภาพกระดาน', p_subject: 'ชีววิทยา', p_due: null, p_photo: pc0.photo }, 'f2');
  const oldC = db.cards.find(c => c.title === 'ใบงานภาพกระดาน');
  await page.evaluate(id => window.__sabaii.addTasks([{ title: 'ใบงานภาพกระดาน', subject_name: 'ชีววิทยา', draft_key: 'room:' + id }]), oldC.id);
  push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(1500);
  const oimg = await page.evaluate(id => { const s = window.__sabaii; const t = s.state.tasks.find(t => t.draft_key === 'room:' + id); return t ? s.state.attachments.filter(a => a.task_id === t.id && a.kind === 'image').length : -1; }, oldC.id);
  check('งานจากห้องที่เพิ่มไว้ก่อนแล้วไม่มีรูป → เปิดห้องแล้วรูปกระดานขึ้นในโน้ต', oimg === 1, String(oimg));

  // 0.24.1 ช่องสด
  const join = rt.joins.at(-1);
  check('ช่องสด: ต่อช่องของห้อง ใช้ token ผู้ใช้ · presence key = id ของฉัน · บอกว่าออนไลน์ (track)', !!join && join.topic === 'realtime:sabaii-room-' + room.id && join.payload.access_token === SESSION.access_token && join.payload.config.presence.key === ME && rt.tracks >= 1);
  check('ช่องสด: เพิ่ม/ติ๊กการ์ด → บอกเพื่อนในห้อง (broadcast cards)', rt.casts >= 3, String(rt.casts));
  push('presence_diff', { joins: { f4: meta() }, leaves: { f1: meta() } }); await wait(300);
  await tab('people'); const dot = name => mem(name).locator('.rm-dot').getAttribute('class');
  check('ช่องสด: ปั้นเปิดแอป → เขียวทันที (ทั้งที่เข้าล่าสุด 5 ชม.ก่อน) · มายด์ปิดแอป → เทาทันที', (await dot('ปั้น')).includes('on') && (await dot('มายด์')).includes('off')); await tab('tasks');
  rpc('room_card_add', { p_room: room.id, p_title: 'ใบงานเคมี', p_subject: 'เคมี', p_due: ymd(2) }, 'f2');
  const before = views; push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(700);
  check('ช่องสด: เพื่อนเพิ่มการ์ด → ขึ้นทันทีไม่ต้องรอ 30 วิ', views > before && (await page.locator('.rm-cards').innerText()).includes('ใบงานเคมี'));
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(300);
  const closedHidden = rt.closed;
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(900);
  check('ช่องสด: สลับไปแอปอื่น → ปิดช่อง (เพื่อนเห็นเทา) · กลับมา → ต่อใหม่', closedHidden >= 1 && rt.joins.length >= 2);
  await navTo('tasks'); await wait(400);
  push('presence_diff', { joins: { f5: meta() }, leaves: {} }); push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(800);
  check('อยู่หน้าอื่น → ห้องไม่ไปวาดทับหน้านั้น', await page.locator('.rm-cards').count() === 0 && await page.evaluate(() => location.hash) === '#/tasks');
  await navTo('room'); await wait(600);
  await shot('room-7-live');

  // สมาชิก
  await page.locator('.rm-online').click(); await wait(400);
  const groups = await page.locator('.rm-members .rm-grp').allInnerTexts();
  check('0.66 สมาชิก: รายชื่อธรรมดา หัวห้องและทีม / สมาชิก', groups.map(s => s.trim()).join('|') === 'หัวห้องและทีม · 1|สมาชิก · 5', groups.join('|'));
  await shot('room-6-members');
  await page.keyboard.press('Escape'); await wait(350);

  // 0.66 อ่านด้วยกันถูกเอาออก (เจ้าของ: "ลบหน้านั่งด้วยกันออก")
  await navTo('room'); await wait(500);
  push('presence_diff', { joins: { f1: { metas: [{ phx_ref: 'y', study: { what: 'ใบงานเคมี', since: Date.now() - 31 * 60e3, paused: false } }] } }, leaves: {} }); await wait(400);
  check('0.66 ไม่มีปุ่ม/แถบอ่านด้วยกัน แม้เพื่อนรุ่นเก่ากำลังนั่งอ่าน', await page.locator('.rm-q.study').count() === 0 && await page.locator('#study-bar').count() === 0);
  const myCard = db.cards.find(c => c.title === 'Unit 5 Workbook'); rpc('room_card_set', { p_card: myCard.id, p_status: 'done' }, ME);

  // 0.27 หัวห้อง
  await tab('people'); check('หัวห้อง: คนสร้าง = หัวห้อง (มงกุฎบนหน้าฉัน + "หัวห้อง" ท้ายแถว)', await page.locator('.rm-headtag').count() === 0 && await mem('(ฉัน)').locator('.rm-crown').count() === 1 && (await mem('(ฉัน)').locator('.rm-mrole').innerText()) === 'หัวห้อง'); await tab('tasks');
  await page.locator('.rm-invite').click(); await wait(400);
  check('กล่องชวนเพื่อน: คิวอาร์ของห้อง (ลิงก์ #/join/รหัส) + รหัส · ไม่มีเมนูจัดการปนแล้ว', await page.locator('.qr-art svg path').count() >= 1 && /^แชร์ QR/.test(await page.locator('.rm-invite').getAttribute('aria-label')) && await page.locator('.rm-manage').count() === 0);
  await page.keyboard.press('Escape'); await wait(400);
  await openSet();
  check('0.51 ตั้งค่าห้องเป็นหน้าเต็ม: โลโก้+ชื่อบนสุด · ปุ่มลัด 4 (แจ้งเตือน สมาชิก ตกแต่ง แชร์ QR) · ชื่อ ประเภท รหัส (หัวห้อง) · ออกจากห้อง',
    page.url().endsWith('#/room/set') && await page.locator('.rs-tile').count() === 4 && await page.locator('#rm-decor').count() === 1 && await page.locator('#rs-rename, #rs-kind, #rs-code').count() === 3 && await page.locator('#rs-leave').count() === 1 && await page.locator('#nav').isVisible());
  await shot('room-36-settings');
  await page.click('#rs-code'); await wait(400);
  await page.locator('.cbox .btn', { hasText: 'เปลี่ยนรหัส' }).click(); await page.waitForFunction(() => [...document.querySelectorAll('.qr-code span')].map(e => e.textContent).join('') === 'NEW7CD', null, { timeout: 8000 }).catch(() => {}); // รอผล ไม่นับเวลา
  check('เปลี่ยนรหัสเชิญ → รหัสใหม่ขึ้นในกล่อง', (await page.locator('.qr-code span').allInnerTexts()).join('') === 'NEW7CD' && room.code === 'NEW7CD');
  await page.keyboard.press('Escape'); await wait(400);
  check('0.51 ปิดคิวอาร์ → ยังอยู่หน้าตั้งค่า รหัสใหม่ขึ้นแล้ว', (await page.locator('.rs-code span').allInnerTexts()).join('') === 'NEW7CD');
  await page.click('#rs-rename'); await wait(400);
  await page.fill('#rm-rename', 'ม.4/2 ห้องคิง'); await page.click('#rm-rename-go'); await wait(800);
  check('0.51 เปลี่ยนชื่อ → หัวหน้าตั้งค่าเปลี่ยนตาม', (await page.locator('.rs-name').innerText()) === 'ม.4/2 ห้องคิง');
  await closeSet();
  check('เปลี่ยนชื่อห้อง', room.name === 'ม.4/2 ห้องคิง' && (await page.locator('.rm-title h1').innerText()).endsWith('ม.4/2 ห้องคิง'));
  // 0.42 ตกแต่งห้อง (แถบบน) + คิวอาร์สีตามธีม
  check('0.42 แถบบนเต็มจอ (ไม่ใช่การ์ด) · ยังไม่ตกแต่ง = ชุดปกติ + โลโก้ตามประเภทห้อง', await page.locator('.rm-cover.th-base.rm2').count() === 1 && await page.locator('.rm-logo svg').count() === 1 && (await page.locator('.rm-logo').innerText()).trim() === '' /* 0.53.68 โลโก้อัตโนมัติเป็น SVG แล้ว */
    && await page.evaluate(() => { const r = document.querySelector('.rm-cover').getBoundingClientRect(); return r.left <= 0 && r.right >= innerWidth && r.top <= 0; }));
  await shot('room-29-cover-base');
  if (process.env.ROOM_DEV) { await require(path.resolve(process.env.ROOM_DEV))({ page, db, room, wait, shot, SHOTS, check }); await browser.close(); return; }
  for (const th of ['sky', 'peach', 'mint', 'grape', 'night', 'paper', 'lemon']) {
    await openSet(); await page.click('#rm-decor'); await wait(450);
    await page.click(`.rt-sw[data-theme="${th}"]`); await wait(150);
    if (th === 'grape') await shot('room-30-decor');
    await page.click('#rt-save'); await wait(700); await closeSet();
    await shot('room-31-theme-' + th);
  }
  check('0.42 ตกแต่งห้อง → แถบบนเปลี่ยนตามชุด (ทุกคนเห็น: เก็บที่ห้อง)', room.theme?.p === 'lemon' && await page.locator('.rm-cover.th-lemon.deco-dot').count() === 1);
  // โลโก้ห้อง: อีโมจิ → รูป (ตัดเป็นสี่เหลี่ยม อัปโหลดเข้าโฟลเดอร์ของห้อง)
  // 0.53.68 ตั้งแต่ 0.53.23 แตะโลโก้ = โปรไฟล์กลุ่ม (หัวห้องมีปุ่ม "ตกแต่ง" ในนั้น) — เดิมแตะแล้วเข้าตกแต่งตรง ๆ
  const openDecorViaLogo = async () => { await page.locator('.rm-logo-btn').click(); await wait(450); await page.locator('.gp-act', { hasText: 'ตกแต่ง' }).click(); await page.waitForSelector('.rt-emojis'); await wait(300); };
  await openDecorViaLogo();
  await page.click('.rt-emojis [data-emoji="🚀"]'); await page.click('#rt-save'); await wait(700); await closeSet();
  check('0.42 เปลี่ยนโลโก้ห้องเป็นอีโมจิ (แตะโลโก้ → โปรไฟล์กลุ่ม → ตกแต่ง)', room.theme?.emoji === '🚀' && room.theme?.p === 'lemon' && await page.locator('.rm-logo i svg').count() === 1);
  await openDecorViaLogo();
  const [lgc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#rt-logo-photo')]);
  // 0.51 ตราโรงเรียนรูปสูง พื้นใส (เดิมโดนตัดกลาง ยอดกับแถบล่างหาย)
  await lgc.setFiles(path.join(__dirname, 'fixtures/tall-crest.png')); await page.waitForSelector('.cp.show');
  // 0.53.71 ปรับรูปก่อนใช้ (เจ้าของ: "ให้ภาพตอนใส่รูปมันมีการปรับได้เหมือนตั้งรูปโปรไฟล์แอปต่างๆ"): ตั้งต้นเต็มกรอบ → ซูมออกสุดเพื่อเอาทั้งตรา
  check('0.53.71 เลือกรูปโลโก้ → หน้าปรับรูป (ซูม หมุน ใช้รูปนี้)', await page.locator('.cp .cp-zoom').isVisible() && +await page.inputValue('.cp-zoom') > 0 && await page.locator('.cp .cp-tool').count() === 3);
  await page.fill('.cp-zoom', '0'); await page.click('.cp-ok'); await page.waitForSelector('.cp', { state: 'detached' }); await page.waitForSelector('.rt-lgph:not([disabled])'); await wait(1200);
  await page.click('#rt-save'); await wait(900); await closeSet();
  const whole = await page.evaluate(async () => {
    const im = document.querySelector('.rm-logo.ph img'); if (!im) return null; await im.decode().catch(() => {});
    const c = document.createElement('canvas'), n = 100; c.width = c.height = n; const x = c.getContext('2d'); x.drawImage(im, 0, 0, n, n);
    const row = y => { const d = x.getImageData(0, y, n, 1).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] < 150) ink++; return ink; };
    return { top: row(2), mid: row(50), low: row(80), under: row(94), corner: [...x.getImageData(1, 1, 1, 1).data].slice(0, 3) };
  });
  check('0.51 โลโก้รูปสูง ซูมออกสุด → ได้ทั้งรูป (ไม่ตัดยอด/ฐาน) · ขอบที่เหลือเติมสีขาว (พื้นใส)', !!whole && whole.top === 0 && whole.mid > 10 && whole.low > 30 && whole.under === 0 && whole.corner.every(v => v > 225), JSON.stringify(whole));
  check('0.42 โลโก้ห้องเป็นรูป → อยู่ในโฟลเดอร์ของห้อง · แถบบนใช้รูป', String(room.theme?.logo || '').startsWith(room.id + '/') && await page.locator('.rm-logo.ph img').count() === 1);
  if (SHOTS) { await page.setViewportSize({ width: 1280, height: 800 }); await shot('room-35-wide-logo'); await page.setViewportSize({ width: 390, height: 844 }); await wait(300); }
  await page.locator('.rm-invite').click(); await wait(500);
  check('0.42 แชร์ QR: เต็มจอ · คิวอาร์สีตามธีม · ไอคอนห้องกลางคิวอาร์ · ปุ่มแชร์รูป/LINE/คัดลอก · หัวห้องเห็นปุ่มเปลี่ยนสี',
    await page.locator('.qr-full .qr-art svg linearGradient').count() === 1 && await page.locator('.qr-mid .rlogo.ph img').count() === 1 && await page.locator('.qr-pass .qr-logo').count() === 1 && await page.locator('.qr-acts > *').count() === 3 && await page.locator('.qr-deco').count() === 1);
  await shot('room-32-qr-lemon');
  // เครื่องที่แชร์ไฟล์ได้ (มือถือ · Chrome บน Windows) = แผ่นแชร์ของเครื่อง · แชร์ไม่ได้ = บันทึกไฟล์ → ลองทั้งสองทาง ไม่ขึ้นกับเครื่องที่รันเทสต์
  await page.evaluate(() => { window.__sh = null; navigator.canShare = d => !!d?.files?.length; navigator.share = async d => { window.__sh = { name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, text: d.text || '' }; }; });
  await page.click('#qr-share'); await page.waitForFunction(() => window.__sh, null, { timeout: 8000 }).catch(() => {});
  const sh = await page.evaluate(() => window.__sh);
  check('0.42 แชร์รูปคิวอาร์ (เครื่องแชร์ไฟล์ได้) → ส่งรูป PNG ของห้องให้แผ่นแชร์ของเครื่อง', sh?.name === 'SABAii-NEW7CD.png' && sh.type === 'image/png' && sh.size > 1000, JSON.stringify(sh));
  await page.waitForSelector('#qr-share:not([disabled])'); await page.evaluate(() => { navigator.canShare = () => false; });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('#qr-share')]);
  check('0.42 แชร์รูปคิวอาร์ (เครื่องแชร์ไฟล์ไม่ได้) → ได้ไฟล์รูป PNG ของห้อง', !!dl && /^SABAii-NEW7CD\.png$/.test(dl.suggestedFilename()));
  if (dl && SHOTS) await dl.saveAs(`${SHOTS}/room-34-qr-share.png`);
  await page.keyboard.press('Escape'); await wait(400);
  await openSet(); await page.click('#rm-decor'); await wait(450); await page.click('.rt-sw[data-theme="night"]'); await page.click('#rt-save'); await wait(700); await closeSet();
  await page.locator('.rm-invite').click(); await wait(500);
  await shot('room-33-qr-night');
  check('0.42 กดย้อนกลับของเครื่อง = ปิดคิวอาร์', await page.goBack().then(() => wait(400)).then(() => page.locator('.qr-full').count()) === 0);
  await page.locator('.rm-online').click(); await wait(400);
  check('รายชื่อสมาชิก: ฉันมีป้ายหัวห้อง · คนอื่นมีปุ่ม ⋯ จัดการ', (await page.locator('.rm-memrow', { hasText: '(ฉัน)' }).innerText()).includes('หัวห้อง') && await page.locator('.rm-memmore').count() === 5);
  await page.locator('.rm-memrow', { hasText: 'จ๋า' }).locator('.rm-memmore').click(); await wait(500);
  await page.click('#rm-kick'); await wait(400); await page.locator('.cbox .btn', { hasText: 'เอาออก' }).click(); await wait(900);
  await tab('people'); check('เอาจ๋าออกจากห้อง', !db.members.some(m => m.user === 'f5') && await mem('จ๋า').count() === 0); await tab('tasks');
  // 0.28 ยศแบบ Discord + การ์ดรอยืนยัน
  const setRoleVia = async (name, r) => { await page.locator('.rm-online').click(); await wait(400); await page.locator('.rm-memrow', { hasText: name }).locator('.rm-memmore').click(); await wait(500); await page.click('#rm-role-' + r); await wait(800); };
  await setRoleVia('มายด์', 'mod');
  await setRoleVia('ต้น', 'scribe');
  await tab('people'); check('ตั้งยศ: มายด์ = ผู้ดูแล 🛡️ · ต้น = คนจด ✏️ (ป้ายบนรูป)', mrec(room.id, 'f1').role === 'mod' && mrec(room.id, 'f2').role === 'scribe' && (await mem('มายด์').locator('.rm-badge').getAttribute('title')) === 'ผู้ดูแล' && (await mem('ต้น').locator('.rm-badge').getAttribute('title')) === 'คนจด'); await tab('tasks');
  await page.locator('.rm-online').click(); await wait(400);
  const g2 = await page.locator('.rm-members .rm-grp').allInnerTexts();
  check('0.66 รายชื่อ: หัวห้อง ผู้ดูแล คนจด อยู่กลุ่มหัวห้องและทีม · ที่เหลือสมาชิก (ออฟไลน์เป็นแถวจาง)', g2.map(s => s.trim()).join('|') === 'หัวห้องและทีม · 3|สมาชิก · 2' && await page.locator('.rm-memrow.off').count() === 1, g2.join('|'));
  await shot('room-12-roles');
  await page.keyboard.press('Escape'); await wait(350);
  const pc = rpc('room_card_add', { p_room: room.id, p_title: 'ท่องกลอน 10 บท', p_subject: 'ไทย', p_due: ymd(5), p_source: 'teacher' }, 'f3');
  const sc = rpc('room_card_add', { p_room: room.id, p_title: 'Lab ไทเทรต', p_subject: 'เคมี', p_due: ymd(4), p_source: 'board' }, 'f2');
  push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(800);
  await page.locator('.rm-lanes button', { hasText: 'ต้องทำ' }).click(); await wait(200);
  check('สมาชิก (น้ำ) เพิ่ม → การ์ด "รอยืนยัน 0/2" อยู่บนสุด มีปุ่มครูสั่งจริง/ไม่มีงานนี้ · คนจด (ต้น) เพิ่ม → ขึ้นเลย', db.cards.find(c => c.id === pc).state === 'pending' && db.cards.find(c => c.id === sc).state === 'live'
    && (await page.locator('.rm-card').first().getAttribute('class')).includes('pending') && (await page.locator('.rm-card.pending', { hasText: 'ท่องกลอน' }).locator('.rm-ptag').innerText()) === 'ยืนยัน 0/2' && await page.locator('.rm-card.pending', { hasText: 'ท่องกลอน' }).locator('.rm-vbtn').count() === 2);
  await shot('room-13-pending');
  await page.locator('.rm-card.pending', { hasText: 'ท่องกลอน' }).locator('.rm-vbtn.yes').click(); await wait(800);
  check('หัวห้องกด "ครูสั่งจริง" ครั้งเดียว → การ์ดขึ้นให้ทั้งห้อง', db.cards.find(c => c.id === pc).state === 'live' && (await toastText()).includes('ขึ้นให้ทั้งห้อง') && await page.locator('.rm-card.pending', { hasText: 'ท่องกลอน' }).count() === 0);
  const fc = rpc('room_card_add', { p_room: room.id, p_title: 'ส่งรายงาน 50 หน้า พรุ่งนี้', p_subject: 'ไทย', p_due: ymd(1) }, 'f3');
  push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(800);
  await page.locator('.rm-card.pending', { hasText: 'ส่งรายงาน' }).click(); await wait(400);
  await page.click('#rm-vote-no'); await wait(800);
  check('งานปลอม: หัวห้องกด "ไม่มีงานนี้" → ซ่อน (หัวห้อง/ผู้ดูแลยังเห็นแบบจาง)', db.cards.find(c => c.id === fc).state === 'hidden' && await page.locator('.rm-card.hidden').count() === 1);
  await page.locator('.rm-online').click(); await wait(400);
  await page.locator('.rm-memrow', { hasText: 'ปั้น' }).locator('.rm-memmore').click(); await wait(500);
  await page.click('#rm-mute-7'); await wait(800);
  check('ปิดสิทธิ์เพิ่มการ์ดของปั้น 7 วัน', mrec(room.id, 'f4').muted === true);
  await page.locator('.rm-add').click(); await wait(400); await page.click('#rm-add-detail'); await wait(400);
  await page.fill('#rm-card-title', 'แบบฝึกหัด 3.2'); await page.locator('.rm-form .rm-chips:not(.rm-srcs) button', { hasText: 'ฟิสิกส์' }).click(); await pickDay('#rm-card-due', ymd(1));
  await page.click('#rm-card-go'); await wait(400);
  check('เพิ่มซ้ำ → บอกว่ามีการ์ดคล้ายกันแล้ว (ไม่เพิ่ม)', await page.locator('.rm-dup:not([hidden])').count() === 1 && (await page.locator('.rm-dup').innerText()).includes('แบบฝึกหัด 3.2 ข้อ 1–10') && !db.cards.some(c => c.title === 'แบบฝึกหัด 3.2'));
  await shot('room-14-dup');
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'ทิ้ง' }).click(); await page.waitForFunction(() => !document.querySelector('.modal, .confirm')); // 0.73.0 พิมพ์ค้าง = ถามก่อน

  await page.locator('.rm-online').click(); await wait(400);
  await page.locator('.rm-memrow', { hasText: 'มายด์' }).locator('.rm-memmore').click(); await wait(500);
  await page.click('#rm-make-head'); await wait(400); await page.locator('.cbox .btn', { hasText: 'ตั้งเป็นหัวห้อง' }).click(); await wait(900);
  await tab('people'); check('ตั้งมายด์เป็นหัวห้อง → ป้ายหัวห้องของฉันหายไป · มงกุฎอยู่ที่มายด์', room.head === 'f1' && await mem('(ฉัน)').locator('.rm-crown').count() === 0 && await mem('มายด์').locator('.rm-crown').count() === 1); await tab('tasks');
  await shot('room-11-head');

  // สมุดยังอยู่ (เปิดจากหน้าฉัน)
  await navTo('me'); await wait(500); await page.click('#me-set'); await wait(600); // 0.54.1 สมุดอยู่ในหน้าตั้งค่า (#/me/set)
  await page.locator('.list-btn', { hasText: 'สมุดจด · โปรเจกต์' }).click(); await wait(600);
  check('หน้าฉัน › สมุดจด · โปรเจกต์ → หน้าสมุดเดิม (เมนูล่างอยู่ที่ "ฉัน")', await page.evaluate(() => location.hash) === '#/notebook' && await page.locator('.nb-cards').count() === 1 && await page.locator('#nav a[data-r="me"][aria-current="page"]').count() === 1);

  // ออกจากห้อง
  await navTo('room'); await wait(600);
  await openSet();
  await page.click('#rs-leave'); await wait(450);
  await page.locator('.cbox .btn', { hasText: 'ออกจากห้อง' }).click(); await wait(900);
  check('ออกจากห้อง → กลับหน้าชวนสร้าง/เข้าห้อง', await page.locator('.rm-join0').count() === 1 && !db.members.some(m => m.user === ME));

  // 0.32 หลายห้อง (แถบห้อง A) · ชมรม (นัด + ไปแน่/ไปไม่ได้) · กลุ่ม (ใครทำส่วนไหน) · แจ้งเตือนของห้อง
  await page.locator('#rm-create0').click(); await wait(400);
  check('สร้างห้อง: เลือกได้ 3 แบบ ห้องเรียน · ชมรม · กลุ่ม (ค่าเริ่มต้นห้องเรียน)', await page.locator('.rm-type').count() === 3 && await page.locator('.rm-type[data-kind="class"][aria-checked="true"]').count() === 1);
  await page.click('.rm-type[data-kind="club"]'); await page.fill('#rm-name', 'ชมรมดนตรี'); await shot('room-20-kinds');
  await page.click('#rm-create-go'); await wait(700); await page.keyboard.press('Escape'); await wait(400);
  const club = db.rooms.find(r => r.name === 'ชมรมดนตรี');
  await page.click('.rm-switch-open'); await wait(450);
  check('0.53.69 สร้างชมรม → ห้องเป็นแบบชมรม · มีห้องเดียว = แตะชื่อห้อง ⌄ เห็นแผ่นสลับห้อง 1 ห้อง + ปุ่ม "สร้างห้อง" · ไม่มีแถบอ่านด้วยกัน', club?.kind === 'club' && await page.locator('.rsw-row').count() === 1 && (await page.locator('.rsw-add').innerText()).includes('สร้างห้อง') && await page.locator('#study-bar').isHidden());
  await page.keyboard.press('Escape'); await wait(400);
  await openSet();
  await page.click('#rs-add'); await wait(450); await page.locator('.rm-switch .btn.primary').click(); await wait(450);
  await page.click('.rm-type[data-kind="group"]'); await page.fill('#rm-name', 'โปรเจกต์ฟิสิกส์'); await page.click('#rm-create-go'); await wait(700); await page.keyboard.press('Escape'); await wait(400);
  const grp = db.rooms.find(r => r.name === 'โปรเจกต์ฟิสิกส์');
  check('0.53.69 ไม่มีแถบชิปห้องบนสุดแล้ว · ชื่อห้องมี ⌄', await page.locator('.rm-pill').count() === 0 && await page.locator('.rm-switch-open .rm-dd').count() === 1);
  await page.click('.rm-switch-open'); await wait(450);
  check('0.53.69 มี 2 ห้อง → แผ่นสลับห้อง: ห้องที่อยู่ขึ้นก่อน มีขีดถูก', await page.locator('.rsw-row').count() === 2 && (await page.locator('.rsw-row.cur').innerText()).includes('โปรเจกต์ฟิสิกส์') && await page.locator('.rsw-row.cur .rsw-ck').count() === 1);
  await shot('room-21a-switch'); await page.keyboard.press('Escape'); await wait(400);
  for (const f of ['f1', 'f2']) { rpc('room_join', { p_code: club.code }, f); rpc('room_join', { p_code: grp.code }, f); }
  rpc('room_set_role', { p_room: club.id, p_user: 'f1', p_role: 'mod' });
  const ev = rpc('room_card_add', { p_room: club.id, p_title: 'ซ้อมใหญ่ก่อนงานกีฬาสี', p_due: ymd(2), p_kind: 'event', p_time: '16:00', p_place: 'ห้องดนตรี ตึก 3' }, 'f1');
  rpc('room_card_add', { p_room: club.id, p_title: 'ส่งคลิปซ้อมเพลงที่ 2', p_due: ymd(1) }, 'f1');
  push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(900);
  check('0.53.69 เพื่อนเพิ่มของในชมรม → เลขแดง 2 ข้างชื่อห้อง ⌄ · จุดแดงที่แท็บห้อง', (await page.locator('.rm-ddn').innerText().catch(() => '')) === '2' && await page.locator('#nav a[data-r="room"].has-dot').count() === 1);
  await page.click('.rm-switch-open'); await wait(450);
  const clubRow = page.locator(`.rsw-row[data-room="${club.id}"]`);
  check('0.53.69 แผ่นสลับห้อง: ชมรมบอก "งานใหม่ 2" + เลขแดง 2', (await clubRow.locator('.rsw-st').innerText()) === 'งานใหม่ 2' && (await clubRow.locator('.rsw-n').innerText()) === '2');
  await shot('room-21-pills');
  const seen0 = db.seenCalls || 0;
  await clubRow.click(); await wait(900);
  check('0.53.69 แตะชมรมในแผ่น → สลับทันที · แผ่นปิด · เลขแดงหาย (บอกเซิร์ฟเวอร์ว่าเห็นแล้ว) · จุดแดงหาย', (await page.locator('.rm-title h1').innerText()).includes('ชมรมดนตรี') && await page.locator('.rsw').count() === 0 && await page.locator('.rm-ddn').count() === 0 && (db.seenCalls || 0) > seen0 && await page.locator('#nav a[data-r="room"].has-dot').count() === 0);
  const evp = page.locator('.rm2-post', { hasText: 'ซ้อมใหญ่ก่อนงานกีฬาสี' });
  await tab('feed');
  check('0.66 ชมรม: นัดเป็นโพสต์ในฟีด (วัน เวลา ที่ไหน) + ปุ่มไปแน่/ไปไม่ได้', (await evp.innerText()).includes('16:00 · ห้องดนตรี ตึก 3') && await evp.locator('.rp-rsvp button').count() === 2);
  await evp.locator('.rp-rsvp .go').click(); await wait(800);
  check('กด "ไปแน่" → บันทึก · ปุ่มเป็นสีเขียว', db.status.some(x => x.card === ev && x.user === ME && x.status === 'going') && await page.locator('.rm2-post', { hasText: 'ซ้อมใหญ่ก่อนงานกีฬาสี' }).locator('.go[aria-pressed="true"]').count() === 1);
  await shot('room-22-club');
  await page.locator('.rm-add').click(); await wait(400); await page.click('#rm-add-detail'); await wait(400);
  check('ชมรม: กล่องเพิ่มมี งาน/นัด · ไม่มีวิชาและ "รู้มาจากไหน"', await page.locator('.rm-ckind button').count() === 2 && await page.locator('.rm-srcs').count() === 0 && (await page.locator('.modal-title, .sheet h2, h2').first().innerText().catch(() => '')).length >= 0);
  await page.click('.rm-ckind [data-ck="event"]'); await page.fill('#rm-card-title', 'ประชุมชมรม'); await pickDay('#rm-card-due', ymd(4)); await pickClock('#rm-card-time', '12:30'); await page.fill('#rm-card-place', 'ใต้ตึก 2');
  await shot('room-23-add-event');
  await page.click('#rm-card-go'); await wait(800);
  const pe = db.cards.find(c => c.title === 'ประชุมชมรม');
  check('เพิ่มนัด → การ์ดนัด (วัน เวลา ที่ไหน) ขึ้นทันที (ประธาน)', pe?.kind === 'event' && pe.time === '12:30' && pe.place === 'ใต้ตึก 2' && pe.state === 'live' && (await page.locator('.rm2-post', { hasText: 'ประชุมชมรม' }).innerText()).includes('12:30'));
  await openSet(); await page.click('#rs-notify'); await wait(450);
  await page.click('.rm-notify [data-n="near"]'); await wait(600);
  check('แจ้งเตือนของห้องนี้ → ใกล้ส่ง (ของฉันคนเดียว)', mrec(club.id, ME).notify === 'near' && await page.locator('.rm-notify [data-n="near"][aria-pressed="true"]').count() === 1);
  // 0.40 แจ้งเตือนแชท + พักห้อง + กันปั่น
  check('แชท: ค่าเริ่มต้น = เรียกฉัน (ไม่เด้งทุกข้อความ)', await page.locator('.rm-cnotify [data-n="mention"][aria-pressed="true"]').count() === 1);
  check('มีคำอธิบาย "กันคนมาปั่นยังไง"', (await page.locator('.rm-safe').textContent()).includes('ไม่โชว์ข้อความแชท'));
  await page.click('.rm-cnotify [data-n="off"]'); await wait(500);
  check('ปิดแชทของห้องนี้ได้ (ของฉันคนเดียว)', mrec(club.id, ME).chat === 'off' && await page.locator('.rm-cnotify [data-n="off"][aria-pressed="true"]').count() === 1);
  await page.click('#rm-snz1'); await wait(600);
  const snz = mrec(club.id, ME).snooze;
  check('พักห้องนี้ 1 ชม. → ขึ้น "พักอยู่ถึง …" + ปุ่มเลิกพัก', !!snz && Math.abs(new Date(snz) - Date.now() - 3600e3) < 60e3 && (await page.locator('.rm-snz.on').innerText()).includes('พักเตือนถึง'));
  await page.click('.rm-safe summary'); await page.locator('.rm-safe').scrollIntoViewIfNeeded();
  await shot('room-25-notify');
  await page.click('#rm-unsnooze'); await wait(600);
  check('เลิกพัก → กลับมาเด้งตามปกติ', mrec(club.id, ME).snooze === null && await page.locator('#rm-snz2').count() === 1);
  await page.keyboard.press('Escape'); await wait(500);
  check('0.51 ปิดกล่องแจ้งเตือน → แถวสรุปในหน้าตั้งค่าอัปเดต (งาน: ใกล้ส่ง · แชท: ปิด)', (await page.locator('#rs-notify small').innerText()) === 'งาน: ใกล้ส่ง · แชท: ปิด');
  await page.click('#rs-snooze'); await wait(600);
  check('0.51 สวิตช์พักห้องนี้ → พักถึง 7 โมงเช้า · กดอีกที = เลิกพัก', !!mrec(club.id, ME).snooze && await page.locator('#rs-snooze[aria-checked="true"]').count() === 1);
  await page.click('#rs-snooze'); await wait(600);
  check('0.51 เลิกพักจากสวิตช์', mrec(club.id, ME).snooze === null && await page.locator('#rs-snooze[aria-checked="false"]').count() === 1);
  await closeSet();
  check('0.51 ย้อนกลับจากตั้งค่า → กลับหน้าห้อง', await page.locator('.rm-cover').count() === 1);
  // กลุ่ม
  await switchTo(grp.id);
  await page.locator('.rm-add').click(); await wait(400); await page.click('#rm-add-detail'); await wait(400);
  check('กลุ่ม: กล่องเพิ่มมี "ใครทำ" (สมาชิกทุกคน)', await page.locator('.rm-owners-pick button').count() === 3);
  await page.fill('#rm-card-title', 'ทำการทดลอง + ถ่ายรูป'); await pickDay('#rm-card-due', ymd(9));
  await page.locator('.rm-owners-pick button', { hasText: 'ต้น' }).click();
  await page.click('#rm-card-go'); await wait(800);
  const reachToast = await toastText(); await shot('room-reach');
  check('กลุ่ม: เพิ่มแล้วบอกว่าเด้งบอกเพื่อนกี่คน + ใครยังไม่เปิดแจ้งเตือน', reachToast.includes('เด้งบอกเพื่อน 1 คน') && reachToast.includes('มายด์ ยังไม่เปิดแจ้งเตือน'), reachToast);
  const gc = db.cards.find(c => c.title === 'ทำการทดลอง + ถ่ายรูป'); await tab('tasks');
  check('กลุ่ม: การ์ดขึ้นทันที (ไม่ต้องโหวต) · มีชื่อคนทำบนการ์ด', gc?.state === 'live' && gc.owners.join() === 'f2' && (await page.locator('.rm-card', { hasText: 'ทำการทดลอง' }).locator('.rm-own').innerText()) === 'ต้น');
  const fc2 = rpc('room_card_add', { p_room: grp.id, p_title: 'เขียนบทนำ', p_due: ymd(8) }, 'f1');
  push('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); await wait(900);
  check('กลุ่ม: สมาชิกธรรมดาเพิ่ม → ขึ้นเลย ไม่มีรอยืนยัน', db.cards.find(c => c.id === fc2).state === 'live' && await page.locator('.rm-card.pending').count() === 0);
  await page.locator('.rm-card', { hasText: 'เขียนบทนำ' }).click(); await wait(450);
  await page.click('#rm-own'); await wait(800);
  check('"ฉันทำส่วนนี้" → ชื่อฉันขึ้นบนการ์ด', db.cards.find(c => c.id === fc2).owners.includes(ME) && (await page.locator('.rm-card', { hasText: 'เขียนบทนำ' }).locator('.rm-own').innerText()) === 'ฉัน');
  await shot('room-24-group');
  await page.evaluate(id => { location.hash = '#/room/' + id; }, club.id); await wait(1000);
  check('แตะแจ้งเตือน (#/room/<id>) → เปิดห้องนั้น', (await page.locator('.rm-title h1').innerText()).includes('ชมรมดนตรี') && await page.evaluate(() => location.hash) === '#/room');
  await switchTo(grp.id);
  await page.evaluate(id => { location.hash = '#/room/' + id + '/chat'; }, club.id); await wait(1400);
  check('แตะแจ้งเตือนแชท (#/room/<id>/chat) → เปิดห้องนั้น + เปิดแชท', (await page.locator('.rm-title h1').innerText()).includes('ชมรมดนตรี') && await page.locator('#chat.show').count() === 1);
  check('หัวแชทมีกระดิ่ง · ปิดแชทห้องนี้อยู่ = 🔕', (await page.locator('#ch-bell').getAttribute('aria-label')) === 'แจ้งเตือนแชท: ปิดอยู่' && await page.locator('#ch-bell.off svg').count() === 1); // 0.53.68 กระดิ่งเป็นไอคอน (0.50)
  await page.click('#ch-bell'); await wait(450);
  await page.click('.rm-cnotify [data-n="mention"]'); await wait(500);
  check('กดกระดิ่งในแชท → ตั้งได้ตรงนั้น · กระดิ่งเปลี่ยนเป็น 🔔', mrec(club.id, ME).chat === 'mention' && await page.locator('#ch-bell:not(.off)').count() === 1);
  await shot('room-26-chat-bell');

  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} ผ่าน`);
  process.exit(pass === results.length ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
