// ห้องทดลอง: แอปจริงใน Chrome ต่อกับหลังบ้านจำลองที่มีห้อง เพื่อน โพสต์ แชท สตอรี่ โปรไฟล์ครบ — กดอะไรก็ไม่ถึงข้อมูลจริง
//   ใช้ใน tests/long-use.e2e.cjs และใช้ลองเองได้:
//     const { open } = require('./lab.cjs'); const L = await open({ theme: 'dark', size: 'tablet' });
//     await L.go('#/room'); await L.page.click('.sy-ring[data-by="f1"]'); L.problems(); await L.close();
//   L = { page, ctx, browser, db, calls, go, tap, wait, toast, shot, problems, friendSays, offline, slow, fail, close }
//   ที่อยู่แอปคือ https://sabaii.test/ (ดักไว้ในเบราว์เซอร์) · คำสั่งหลังบ้านที่ยังไม่ได้จำลองจะขึ้นใน problems() ว่า "unmocked"
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = process.env.SABAII_TEST_APP ? path.resolve(process.env.SABAII_TEST_APP) : path.join(__dirname, '..'), BASE = 'https://sabaii.test/', ME = SESSION.user.id, RID = '11111111-1111-4111-8111-111111111111';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
const CSP = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers.flatMap(x => x.headers).find(x => x.key === 'Content-Security-Policy' && /wasm-unsafe-eval/.test(x.value)).value;
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const PHOTOS = path.join(ROOT, 'assets/landing/photos');

/** หลังบ้านจำลองหนึ่งชุด (เปิดกี่หน้าก็แยกกัน) */
function backend() {
  const now = () => new Date().toISOString(), ago = min => new Date(Date.now() - min * 60e3).toISOString();
  const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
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
function roomRpc(name, b, uid = ME) {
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
  return undefined;
}
  const people = (() => {
const P = {
  [ME]: { name: 'มินนี่', avatar: face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), username: null, bio: null },
  f1: { name: 'มายด์', avatar: face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), username: 'mind.k', bio: 'ม.4/2 · อยากเข้าแพทย์' },
  f2: { name: 'ต้น', avatar: face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), username: 'ton_ton', bio: null },
  f3: { name: 'น้ำ', avatar: face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), username: 'nam.nam', bio: null },
};
const db = { friends: [], shared: [], saved: [], rooms: [{ id: 'r1', name: 'ม.4/2', code: 'K4M21X' }], members: [['r1', ME], ['r1', 'f2']], uploads: [] };
const files = { 'f1/b_chalk': 'chalk.jpg', 'f1/b_math': 'math.jpg', 'f2/c_sticky': 'sticky.jpg' };
let seq = 0;
const err = (msg, code = 'P0001', status = 400) => ({ status, body: { code, message: msg } });
const pair = (x, y) => db.friends.find(f => (f.a === x && f.b === y) || (f.a === y && f.b === x));
const rel = (me, u) => me === u ? 'self' : !pair(me, u) ? 'none' : pair(me, u).status === 'accepted' ? 'friend' : pair(me, u).by === me ? 'sent' : 'incoming';
const sameRoom = (x, y) => db.members.some(([r, u]) => u === x && db.members.some(([r2, u2]) => r2 === r && u2 === y));
const canView = (me, o) => me === o || rel(me, o) === 'friend' || sameRoom(me, o);
const person = id => ({ id, name: P[id].name, avatar: P[id].avatar, username: P[id].username });
const noteOut = (s, me) => ({ id: s.id, attachment_id: s.att, kind: s.kind, body: s.body, subject: s.subject, title: s.title, created_at: s.at, saved: db.saved.some(v => v.u === me && v.n === s.id) });
function profRpc(name, b, me = ME) {
  switch (name) {
    case 'profile_set': {
      const u = String(b.p_username || '').toLowerCase().trim();
      if (!/^[a-z0-9._]{3,20}$/.test(u)) return err('ชื่อผู้ใช้ใช้ได้แค่ a-z 0-9 . _ ยาว 3–20 ตัว');
      if (Object.entries(P).some(([id, p]) => id !== me && p.username === u)) return err(`ชื่อ @${u} มีคนใช้แล้ว ลองชื่ออื่น`);
      P[me].username = u; P[me].bio = (b.p_bio || '').trim() || null; return { ...person(me), bio: P[me].bio };
    }
    case 'profile_card': {
      const who = b.p_user || (b.p_username ? Object.keys(P).find(id => P[id].username === b.p_username.replace(/^@/, '').toLowerCase()) : me);
      if (!who || !P[who]) return err('ไม่เจอผู้ใช้นี้', 'P0002');
      const see = canView(me, who);
      return { ...person(who), bio: P[who].bio, relation: rel(me, who), can_view: see,
        friends: db.friends.filter(f => f.status === 'accepted' && (f.a === who || f.b === who)).length,
        shared: db.shared.filter(s => s.owner === who).length,
        incoming: who === me ? db.friends.filter(f => f.status === 'pending' && f.by !== me && (f.a === me || f.b === me)).length : null,
        notes: see ? db.shared.filter(s => s.owner === who).map(s => noteOut(s, me)) : [] };
    }
    case 'user_find': { const q = String(b.p_q).replace(/^@/, '').toLowerCase(); return Object.keys(P).filter(id => P[id].username?.startsWith(q)).map(id => ({ ...person(id), relation: rel(me, id) })); }
    case 'friend_request': {
      const r = rel(me, b.p_user);
      if (r === 'incoming') { pair(me, b.p_user).status = 'accepted'; return 'friend'; }
      if (r !== 'none') return r;
      db.friends.push({ a: me, b: b.p_user, by: me, status: 'pending' }); return 'sent';
    }
    case 'friend_respond': { if (rel(me, b.p_user) !== 'incoming') return rel(me, b.p_user); if (b.p_accept) { pair(me, b.p_user).status = 'accepted'; return 'friend'; } db.friends = db.friends.filter(f => f !== pair(me, b.p_user)); return 'none'; }
    case 'friend_remove': db.friends = db.friends.filter(f => f !== pair(me, b.p_user)); return null;
    case 'friends_mine': {
      const mine = db.friends.filter(f => f.a === me || f.b === me).map(f => ({ ...f, other: f.a === me ? f.b : f.a }));
      return { friends: mine.filter(f => f.status === 'accepted').map(f => person(f.other)), incoming: mine.filter(f => f.status === 'pending' && f.by !== me).map(f => person(f.other)), sent: mine.filter(f => f.status === 'pending' && f.by === me).map(f => person(f.other)) };
    }
    case 'note_share': {
      let s = db.shared.find(x => x.owner === me && x.att === b.p_attachment);
      if (!s) db.shared.unshift(s = { id: 'n' + (++seq), owner: me, att: b.p_attachment, at: new Date().toISOString() });
      Object.assign(s, { kind: b.p_kind, body: b.p_kind === 'text' ? b.p_body : null, subject: b.p_subject, title: b.p_title }); return s.id;
    }
    case 'note_unshare': db.shared = db.shared.filter(s => !(s.owner === me && s.att === b.p_attachment)); return null;
    case 'note_save': {
      const s = db.shared.find(x => x.id === b.p_note);
      if (!s || !canView(me, s.owner)) return err('โน้ตนี้ไม่ได้แชร์ให้คุณเห็นแล้ว', '42501', 403);
      db.saved = db.saved.filter(v => !(v.u === me && v.n === s.id)); if (b.p_on) db.saved.unshift({ u: me, n: s.id }); return b.p_on;
    }
    case 'notes_saved': return db.saved.filter(v => v.u === me).map(v => db.shared.find(s => s.id === v.n)).filter(s => s && canView(me, s.owner)).map(s => ({ ...noteOut(s, me), owner: person(s.owner) }));
  }
  return undefined;
}
    return { P, db, files, rpc: profRpc, canView };
  })();
  // ---------------- แชท ----------------
  const chat = { chans: [], msgs: [], reacts: [], reads: {} }; let cseq = 0, clock = Date.now() - 3 * 3600e3;
  const chanOf = (room, card) => { let c = chat.chans.find(x => x.room === room && x.card === card); if (!c) chat.chans.push(c = { id: 'ch' + (++cseq), room, card, name: db.cards.find(x => x.id === card)?.title || 'ทั่วไป', locked: false, post_role: 'all', pos: 1000 + cseq }); return c; };
  const say = (ch, by, body, extra = {}) => { const m = { id: 'm' + (++cseq), ch, by, body, photo: null, reply_to: null, mentions: [], at: new Date(clock = Math.max(clock + 1000, extra.at || 0)).toISOString(), edited: false, deleted: false, ...extra, ...(extra.at ? { at: new Date(clock).toISOString() } : {}) }; chat.msgs.push(m); return m; };
  const out = m => ({ id: m.id, ch: m.ch, by: m.by, at: m.at, q: !!m.q, best: m.best || null, body: m.deleted ? null : m.body, photo: m.deleted ? null : m.photo, edited: m.edited, deleted: m.deleted, mentions: m.mentions,
    reply: m.reply_to ? (r => r && { id: r.id, by: r.by, body: r.deleted ? null : (r.body || '').slice(0, 120), photo: !!r.photo })(chat.msgs.find(x => x.id === m.reply_to)) : null,
    reactions: [...new Set(chat.reacts.filter(x => x.msg === m.id).map(x => x.e))].map(e => ({ e, n: chat.reacts.filter(x => x.msg === m.id && x.e === e).length, me: chat.reacts.some(x => x.msg === m.id && x.e === e && x.user === ME) })) });
  function chatRpc(name, b) {
    const msg = chat.msgs.find(m => m.id === (b.p_msg || b.p_q)), ch = chat.chans.find(c => c.id === b.p_channel);
    switch (name) {
      case 'room_chat_unread': return {};
      case 'room_chat_reads': return [];
      case 'room_chat_channels': return chat.chans.filter(c => c.room === b.p_room).map(c => { const ms = chat.msgs.filter(m => m.ch === c.id && !m.deleted), l = ms.at(-1), seen = chat.reads[c.id] || ''; return { ...c, card: c.card || null, unread: ms.filter(m => m.by !== ME && m.at > seen).length, mention: ms.filter(m => m.by !== ME && m.at > seen && m.mentions.includes(ME)).length, last: l ? { by: l.by, body: (l.body || '').slice(0, 80), photo: !!l.photo, at: l.at } : null }; });
      case 'room_chat_list': return chat.msgs.filter(m => m.ch === b.p_channel && (!b.p_before || m.at < b.p_before)).slice(-50).map(out);
      case 'room_chat_read': chat.reads[b.p_channel] = new Date().toISOString(); return null;
      case 'room_chat_send': return out(say(b.p_channel, ME, b.p_body, { photo: b.p_photo, reply_to: b.p_reply, mentions: b.p_mentions || [], q: !!b.p_q, at: Date.now() }));
      case 'room_chat_edit': Object.assign(msg, { body: b.p_body, edited: true }); return null;
      case 'room_chat_delete': msg.deleted = true; return null;
      case 'room_chat_react': chat.reacts = chat.reacts.filter(x => !(x.msg === b.p_msg && x.user === ME && x.e === b.p_emoji)); if (b.p_on) chat.reacts.push({ msg: b.p_msg, user: ME, e: b.p_emoji }); return null;
      case 'room_chat_card': { const c = db.cards.find(x => x.id === b.p_card); return c ? chanOf(c.room, c.id).id : null; }
      case 'room_chat_best': msg.best = b.p_answer; return null;
      case 'room_channel_add': { const c = { id: 'ch' + (++cseq), room: b.p_room, name: b.p_name, locked: !!b.p_locked, post_role: b.p_locked ? 'mod' : 'all', pos: cseq }; chat.chans.push(c); return c.id; }
      case 'room_channel_edit': Object.assign(ch, { name: b.p_name }); return null;
      case 'room_channel_post_role': Object.assign(ch, { post_role: b.p_role, locked: ['mod', 'head'].includes(b.p_role) }); return null;
      case 'room_channel_delete': chat.chans = chat.chans.filter(c => c !== ch); return null;
      case 'report_content': return { ok: true, hidden: false };
      case 'user_block': chat.blocks = b.p_on ? [...new Set([...(chat.blocks || []), b.p_user])] : (chat.blocks || []).filter(x => x !== b.p_user); return null;
      case 'blocks_mine': return (chat.blocks || []).map(id => ({ id, name: db.profiles[id]?.name }));
      case 'room_card_like': { const c = db.cards.find(x => x.id === b.p_card); c.liked = b.p_on; return null; }
      case 'room_card_note': { const c = db.cards.find(x => x.id === b.p_card); c.note = b.p_note || null; return null; }
      case 'touch_last_seen': case 'profile_set_avatar': case 'push_public_key': case 'push_subscribe': case 'push_unsubscribe': case 'widget_unlink': case 'widget_link': return null;
    }
    return undefined;
  }
  function rpc(name, b) {
    for (const f of [chatRpc, (n, x) => people.rpc(n, x), roomRpc]) {
      const r = f(name, b);
      if (r === undefined) continue;
      if (name === 'room_view' && r?.cards) for (const c of r.cards) { const d = db.cards.find(x => x.id === c.id); c.liked = !!d.liked; c.likes = (d.likes || 0) + (d.liked ? 1 : 0); }
      return r;
    }
    return undefined;
  }
  // ---------------- ข้อมูลเริ่มต้น: ห้อง ม.4/2 มี 6 คน โพสต์หลายแบบ ----------------
  db.rooms.push({ id: RID, name: 'ม.4/2', code: 'K4M21X', head: ME, kind: 'class', theme: {} }, { id: 'room-b', name: 'ชมรมดนตรี', code: 'MUS1CX', head: 'f1', kind: 'class', theme: {} });
  for (const u of [ME, 'f1', 'f2', 'f3', 'f4', 'f5']) db.members.push({ room: RID, user: u, seen: 0 });
  for (const u of ['f1', ME, 'f2']) db.members.push({ room: 'room-b', user: u, seen: 0 });
  const card = (i, by, title, subject, d, x = {}) => db.cards.push({ id: 'c' + i, room: RID, by, title, subject, due: d == null ? null : ymd(d), state: 'live', at: i, created_at: ago(40 * (14 - i)), photo: null, owners: [], likes: 0, ...x });
  card(1, 'f1', 'แบบฝึกหัด 3.2 ข้อ 1–10', 'ฟิสิกส์', 1, { photo: RID + '/aaaaaaaaaaaa.jpg', note: 'ทำลงสมุด แสดงวิธีทำทุกข้อ', likes: 2 }); card(2, 'f1', 'สอบย่อยไฟฟ้า', 'ฟิสิกส์', 3);
  card(3, 'f1', 'สรุปบทที่ 4 เรื่องคลื่นเสียงและการได้ยิน ทำเป็นแผนผังความคิด 1 หน้า', 'ฟิสิกส์', 5, { note: 'ใช้กระดาษ A4\nระบายสีได้' });
  card(4, 'f2', 'อ่านบทที่ 5', 'ชีววิทยา', 3); card(5, 'f3', 'เรียงความวันพ่อ', 'ภาษาไทย', -2, { photo: RID + '/bbbbbbbbbbbb.jpg' }); card(6, ME, 'ใบงานเรื่องโมล', 'เคมี', 0);
  card(7, 'f4', 'ติวฟิสิกส์ก่อนสอบ', 'ฟิสิกส์', 2, { kind: 'event', time: '16:00', place: 'ห้องสมุด' }); card(8, 'f5', 'ท่องศัพท์ Unit 6', 'ภาษาอังกฤษ', 2, { state: 'pending' });
  db.status.push({ card: 'c1', user: 'f2', status: 'done' }, { card: 'c1', user: 'f3', status: 'done' }, { card: 'c6', user: 'f1', status: 'done' });
  const gen = { id: 'ch-gen', room: RID, name: 'ทั่วไป', locked: false, post_role: 'all', pos: 0 }; chat.chans.push(gen, { id: 'chB-gen', room: 'room-b', name: 'ทั่วไป', locked: false, post_role: 'all', pos: 0 });
  say('ch-gen', 'f2', 'ใครทำแบบฝึกหัด 3.2 เสร็จแล้วบ้าง'); say('ch-gen', 'f1', 'เดี๋ยวคืนนี้มานั่งทำด้วยกันนะ https://sabaii.app/app/'); say('ch-gen', 'f3', '@มินนี่ ครูบอกเลื่อนส่งเป็นวันศุกร์ใช่ไหม', { mentions: [ME] }); say(chanOf(RID, 'c1').id, 'f2', 'ข้อ 7 ทำยังไงอะ');
  people.db.friends.push({ a: ME, b: 'f1', by: 'f1', status: 'accepted' }, { a: 'f3', b: ME, by: 'f3', status: 'pending' }); people.db.rooms = []; people.db.members = [['r', ME], ['r', 'f1'], ['r', 'f2'], ['r', 'f3']];
  people.db.shared.push({ id: 'n-f1a', owner: 'f1', att: 'b_chalk', kind: 'image', subject: 'ฟิสิกส์', title: 'แบบฝึกหัด 3.2', at: ago(600) }, { id: 'n-f1b', owner: 'f1', att: 'b_txt', kind: 'text', body: 'สรุปบท 3 ชีวะ\nเซลล์พืชมีผนังเซลล์', subject: 'ชีววิทยา', title: 'สรุปชีวะ', at: ago(900) });
  return { db, chat, people, rpc, say, chanOf, card, ymd };
}

/** เปิดแอป · size: phone | tablet · theme: light | dark · fresh = ผู้ใช้ใหม่ (เห็นหน้าแนะนำตัว) · clock = เร่งเวลาได้ */
async function open({ size = 'phone', theme = 'light', fresh = false, clock = false, viewport, launch = {}, start = '#/home' } = {}) {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--js-flags=--expose-gc', ...(launch.args || [])], ...launch, ...(launch.args ? { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--js-flags=--expose-gc', ...launch.args] } : {}) });
  const ctx = await browser.newContext({ viewport: viewport || (size === 'tablet' ? { width: 1024, height: 768 } : { width: 390, height: 844 }), deviceScaleFactor: 1, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', hasTouch: true });
  await ctx.grantPermissions(['camera', 'microphone', 'clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
  const B = backend(), calls = [], errors = [], unmocked = new Set(); let sock = null, topic = null, net = { off: false, delay: 0, fail: null, slow: {}, lose: null, refuse: null }; // slow = { ชื่อ rpc: ms } · lose = เซิร์ฟเวอร์ทำแล้วแต่คำตอบหาย (ครั้งเดียว) · refuse = ปฏิเสธ 400 (ครั้งเดียว)
  await ctx.addInitScript(({ s, theme, size, fresh }) => { try { const set = (k, v) => localStorage.getItem(k) ?? localStorage.setItem(k, v); set('sabaii-auth', s); if (!fresh) { set('sabaii-onboarded', '1'); set('sabaii-tour-done', '1'); } set('sabaii-terms:test-user', '2026-12-03'); set('sabaii-push-asked', '1'); set('sabaii.theme', theme); set('sabaii.size', size); } catch {} }, { s: JSON.stringify(SESSION), theme, size, fresh });
  await ctx.route(BASE + '**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (/[\\/]$/.test(f)) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f), headers: f.endsWith('.html') ? { 'content-security-policy': CSP } : {} });
  });
  const online = () => ({ [ME]: { metas: [{ phx_ref: 'x' }] }, f1: { metas: [{ phx_ref: 'y' }] }, f2: { metas: [{ phx_ref: 'z' }] } });
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => { sock = ws; ws.onMessage(raw => { const m = JSON.parse(raw);
    if (m.event === 'heartbeat') return ws.send(JSON.stringify({ topic: 'phoenix', event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
    if (m.event !== 'phx_join') return; topic = m.topic;
    ws.send(JSON.stringify({ topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } })); ws.send(JSON.stringify({ topic, event: 'presence_state', payload: online() })); }); });
  const pages = new Map(); let rev = 0; const files = new Map();
  await ctx.route('https://*.supabase.co/**', async route => {
    const req = route.request(), p = decodeURIComponent(new URL(req.url()).pathname), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    if (net.off) return route.abort('internetdisconnected');
    const only = p.match(/rpc\/(\w+)$/)?.[1], slow = net.delay || net.slow?.[only]; if (slow) await new Promise(r => setTimeout(r, slow));
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: b == null ? '' : JSON.stringify(b) });
    const m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1]; let b = {}; try { b = req.postDataJSON() || {}; } catch {}
    if (m && net.fail?.test(m)) return json({ code: 'XX000', message: 'ระบบขัดข้อง ลองอีกครั้ง' }, 500);
    if (m && net.refuse === m) { net.refuse = null; return json({ code: 'P0001', message: 'ส่งเร็วเกินไป รอสักครู่' }, 400); }
    if (m === 'sync_push') return json(0);
    if (m === 'sync_page_read') { const g = pages.get(b.p_id); return json(g ? { ...g, acknowledged: g.mutation === b.p_mutation } : null); }
    if (m === 'sync_page_write') { const old = pages.get(b.p_id); if ((old?.seq ?? null) !== b.p_expected) return json(null); const s = String(++rev); pages.set(b.p_id, { seq: s, mutation: b.p_mutation, deleted: b.p_body === null, body: b.p_body, data: { ...b.p_data, body_revision: s, has_body: b.p_body !== null } }); return json(s); }
    if (m) { calls.push([m, b]); const o = B.rpc(m, b), late = net.late?.[m]; if (late) await new Promise(r => setTimeout(r, late)); /* คำตอบคิดไว้แล้วแต่ถึงช้า = ของเก่า */ if (net.lose === m) { net.lose = null; return route.abort('connectionreset'); } if (o === undefined) { unmocked.add(m); return json({}); } return o && o.status && o.body ? json(o.body, o.status) : json(o); }
    if (p === '/functions/v1/ai-task') { const t = (b.text || '').split('\n')[0]; return json({ note: '', tasks: t ? [{ title: t, subject: '', type: 'homework', due_date: '', due_time: '', details: '' }] : [] }); }
    const st = p.match(/^\/storage\/v1\/object\/(?:authenticated\/|public\/)?(?!list)([\w-]+)\/(.+)$/);
    if (st) {
      const k = st[1] + '/' + st[2];
      if (['POST', 'PUT'].includes(req.method())) { files.set(k, req.postDataBuffer()); return json({ Key: k }); }
      if (req.method() === 'DELETE') { files.delete(k); return json({}); }
      const demo = /aaaa/.test(k) ? 'chalk.jpg' : /bbbb/.test(k) ? 'sheet.jpg' : B.people.files[st[2]];
      if (files.has(k) || demo) return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: files.get(k) || fs.readFileSync(path.join(PHOTOS, demo)) });
      return json({ error: 'not_found' }, 400);
    }
    if (/^\/storage\/v1\/object\/list/.test(p) || p === '/rest/v1/items') return json([]);
    return json({});
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  if (clock) await page.clock.install(); // เวลาเดินตามจริง แต่เร่งได้: L.page.clock.fastForward('02:00:00')
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  page.on('crash', () => errors.push('crash: หน้าเว็บล่ม'));
  const L = {
    page, ctx, browser, calls, net, ...B, ME, RID, BASE,
    wait: ms => new Promise(r => setTimeout(r, ms)),
    /** ไปหน้าในแอป แล้วรอให้วาดเสร็จ */
    go: async hash => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(450); },
    tap: async (sel, o) => { await page.locator(sel).first().click(o); await page.waitForTimeout(250); },
    toast: () => page.evaluate(() => document.querySelector('#toast.show')?.textContent || ''),
    shot: async file => { await page.screenshot({ path: file }); return file; },
    /** ข้อผิดพลาดที่เจอตั้งแต่เปิด (หน้าเว็บพัง · error ใน console · คำสั่งหลังบ้านที่แล็บยังไม่รู้จัก) */
    problems: () => [...errors, ...[...unmocked].map(x => 'unmocked: ' + x)],
    /** เพื่อนพิมพ์มาในแชท (เข้าทางช่องสดแบบของจริง) */
    friendSays: (ch, by, body, x = {}) => { const m = B.say(ch, by, body, { at: Date.now(), ...x }); if (sock && topic) sock.send(JSON.stringify({ topic, event: 'broadcast', payload: { event: 'chat', type: 'broadcast', payload: { ch } } })); return m; },
    /** ช่องสดหลุดกะทันหัน (แอปต้องต่อใหม่เอง) */
    dropSocket: () => sock?.close({ code: 1011 }),
    /** รอจนเงื่อนไขเป็นจริง (ไม่จริงภายใน ms = คืน false) */
    until: async (f, ms = 12000) => { const t = Date.now(); for (;;) { try { if (await f()) return true; } catch {} if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 60)); } },
    push: (event, payload) => sock?.send(JSON.stringify({ topic, event: 'broadcast', payload: { event, type: 'broadcast', payload } })),
    offline: async on => { net.off = on; await ctx.setOffline(on); },
    /** หน่วยความจำหลังเก็บขยะ: { heap MB, nodes, listeners, blobs } · ใช้หาของที่ค้างเมื่อใช้ไปนาน ๆ */
    /** วัดหลายครั้งแล้วเอาค่าต่ำสุด: จังหวะที่หน้ากำลังวาดใหม่มีทั้งหน้าเก่าและใหม่อยู่พร้อมกันชั่วครู่ ไม่ใช่ของค้าง */
    settled: async () => { let m = await L.memory(); for (let i = 0; i < 4; i++) { await page.waitForTimeout(250); const n = await L.memory(); m = Object.fromEntries(Object.keys(m).map(k => [k, Math.min(m[k], n[k])])); } return m; },
    memory: async () => { const c = L.cdp ||= await ctx.newCDPSession(page); await c.send('HeapProfiler.enable'); for (let i = 0; i < 2; i++) await c.send('HeapProfiler.collectGarbage'); await c.send('Performance.enable'); const g = Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { heap: +(g.JSHeapUsedSize / 1048576).toFixed(1), nodes: g.Nodes, listeners: g.JSEventListeners, blobs: await page.evaluate(() => window.__blobs?.size ?? null) }; },
    close: () => browser.close(),
  };
  await page.addInitScript(() => { const s = window.__blobs = new Set(), c = URL.createObjectURL.bind(URL), v = URL.revokeObjectURL.bind(URL); URL.createObjectURL = b => { const u = c(b); s.add(u); return u; }; URL.revokeObjectURL = u => { s.delete(u); v(u); }; });
  await page.goto(BASE + start); await page.waitForFunction(() => window.__sabaii?.state); await page.waitForFunction(() => !document.documentElement.classList.contains('booting'));
  // หน้าแนะนำตัวโผล่หลังถามบัญชีจากหลังบ้านเสร็จ (ไม่มีเวลาตายตัว) · ยังไม่ข้าม = ทางลัด #/add/… ไม่เปิดกล่อง
  if (!fresh) { if (!await page.evaluate(() => window.__sabaii.state.prefs.onboarded)) { await page.locator('#ob-skip').click({ timeout: 30000 }); await page.waitForFunction(() => window.__sabaii.state.prefs.onboarded && !document.getElementById('onboard'), null, { timeout: 30000 }); } await page.waitForTimeout(200); }
  return L;
}
module.exports = { open, backend, ME, RID, BASE };
