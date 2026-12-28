// ลิงก์ชวนเข้าห้อง (#/join/รหัส) จากมุมเพื่อนที่ถูกชวน (0.40.1) — ฐานข้อมูลปลอมชุดเดียวกับ room.e2e.cjs
//   node tests/join-link.e2e.cjs
// ยังไม่เข้าระบบ → เข้าระบบ → เข้าห้องเลย (0.99.94) · เข้าระบบอยู่แล้ว → กล่องเข้าห้อง ต้องกดเอง · เปิดจาก LINE → ปุ่มเปิดใน Chrome/Safari · ผู้ใช้เดิม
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
      return { ...brief(r), kind: r.kind || 'class', notify: m.notify || 'all', fresh }; });
    case 'room_seen': { const m = mrec(b.p_room, uid); if (m) m.seen = ++db.clock; db.seenCalls = (db.seenCalls || 0) + 1; return null; }
    case 'room_create': { const r = { id: id(), name: b.p_name.trim(), code: 'K4M2' + (seq % 10) + 'X', head: uid, kind: b.p_kind || 'class' }; db.rooms.push(r); db.members.push({ room: r.id, user: uid, seen: ++db.clock }); return brief(r); }
    case 'room_set_kind': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.rooms.find(r => r.id === b.p_room).kind = b.p_kind; return null;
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
      return { room: { id: r.id, name: r.name, code: r.code, kind: r.kind || 'class', my_notify: mrec(r.id, uid).notify || 'all', my_chat_notify: mrec(r.id, uid).chat || 'mention', my_snooze: mrec(r.id, uid).snooze || null, head: hd, is_head: hd === uid, my_role: roleIn(r.id, uid), muted_until: me.muted ? '2099-01-01T00:00:00Z' : null },
        members: mem.map(m => ({ id: m.user, name: db.profiles[m.user].name, avatar: db.profiles[m.user].avatar, me: m.user === uid, head: m.user === hd, role: m.user === hd ? 'head' : m.role || 'member', muted: !!m.muted, seen: db.profiles[m.user].seen })),
        cards: db.cards.filter(c => c.room === r.id && (c.state !== 'hidden' || modIn(r.id, uid))).map(c => ({ id: c.id, title: c.title, subject: c.subject, due_date: c.due, mine: c.by === uid, by: db.profiles[c.by]?.name,
          state: c.state, source: c.source || null, yes: db.votes.filter(v => v.card === c.id && v.vote === 'yes').map(v => v.user), no: db.votes.filter(v => v.card === c.id && v.vote === 'no').length,
          my_vote: db.votes.find(v => v.card === c.id && v.user === uid)?.vote || null,
          kind: c.kind || 'task', at_time: c.time || null, place: c.place || null, owners: c.owners || [], created_at: c.created_at || null,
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
    case 'room_card_delete': { const c = db.cards.find(x => x.id === b.p_card); if (c && (c.by === uid || modIn(c.room, uid))) db.cards = db.cards.filter(x => x !== c); return null; }
    case 'room_rename': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.rooms.find(r => r.id === b.p_room).name = b.p_name; return null;
    case 'room_code_reset': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); return (db.rooms.find(r => r.id === b.p_room).code = 'NEW7CD');
    case 'room_kick': if (!modIn(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.members = db.members.filter(m => !(m.room === b.p_room && m.user === b.p_user)); return null;
    case 'room_head_transfer': if (!isHead(b.p_room, uid)) return err('ทำได้เฉพาะหัวห้อง', '42501', 403); db.rooms.find(r => r.id === b.p_room).head = b.p_user; return null;
  }
  return {};
}

// ---------------------------------------------------------------- เทสต์
async function main() {
  const browser = await chromium.launch();
  db.rooms.push({ id: 'r1', name: 'ม.3/2', code: 'AB12CD', head: 'f1', kind: 'class' });
  db.members.push({ room: 'r1', user: 'f1' }, { room: 'r1', user: 'f2' });
  db.profiles[ME] = { name: 'เพื่อนใหม่', avatar: null, seen: now() };
  const reset = () => { db.members = db.members.filter(m => m.user !== ME); };
  async function context({ signedIn, onboarded, ua }) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', ...(ua ? { userAgent: ua } : {}) });
    // ใส่ค่าเริ่มต้นแค่ครั้งแรกของแท็บ (reload แล้วไม่ทับของที่แอปเขียนเอง)
    await ctx.addInitScript(([s, si, ob]) => { try { if (!sessionStorage.getItem('t-init')) { sessionStorage.setItem('t-init', 1); if (si) localStorage.setItem('sabaii-auth', s); if (ob) localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-push-asked', '1'); } } catch {} }, [JSON.stringify(SESSION), signedIn, onboarded]);
    await ctx.route('https://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
      if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await ctx.route('https://*.supabase.co/**', route => {
      const req = route.request(), p = new URL(req.url()).pathname;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      const m = p.match(/^\/rest\/v1\/rpc\/(room_\w+)$/);
      if (m) { const out = rpc(m[1], req.postDataJSON() || {});
        if (out && out.status && out.body) return route.fulfill({ status: out.status, contentType: 'application/json', headers: cors, body: JSON.stringify(out.body) });
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: out == null ? '' : JSON.stringify(out) }); }
      const body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : {};
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    });
    await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => ws.onMessage(raw => { const m = JSON.parse(raw); if (m.event === 'phx_join') ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } })); }));
    const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
    return page;
  }
  const state = page => page.evaluate(() => ({ hash: location.hash, login: !!document.getElementById('login'), onboard: !!document.querySelector('#onboard:not(.out)'),
    code: document.querySelector('.modal #rm-code')?.value || '', saved: localStorage.getItem('sabaii-join'), tour: document.body.classList.contains('tour-on'), ask: !!document.querySelector('.pa') }));
  const signIn = async page => { await page.evaluate(s => { localStorage.setItem('sabaii-auth', s); sessionStorage.setItem('sabaii-just-in', '1'); history.replaceState(null, '', location.pathname + '#/home'); }, JSON.stringify(SESSION)); await page.reload(); await wait(1800); };
  const finishOnboarding = async page => {
    for (let i = 0; i < 12 && (await state(page)).onboard; i++) {
      const st = await page.getAttribute('#onboard', 'data-step');
      if (st === 'name') await page.locator('#onboard input').first().fill('บีม');
      if (st === 'samples') await page.locator('#onboard .ob-body button').first().click({ timeout: 2000 }).catch(() => {});
      await page.click('#ob-next', { timeout: 3000 }); await wait(800);
    }
    await wait(1200);
  };
  const joinNow = async page => { await page.click('#rm-join-go', { timeout: 4000 }).catch(() => {}); await wait(1200); return db.members.some(m => m.room === 'r1' && m.user === ME); };

  // 1) เพื่อนใหม่ยังไม่เข้าระบบ · ข้ามแบบสอบถาม
  { reset(); const page = await context({ signedIn: false, onboarded: false });
    await page.goto(BASE + '?openExternalBrowser=1#/join/ab12cd'); await wait(1200);
    let s = await state(page);
    check('ยังไม่เข้าระบบ: เห็นหน้าเข้าสู่ระบบ + จำรหัสไว้ (ตัวเล็กก็ได้)', s.login && s.saved === 'AB12CD', JSON.stringify(s));
    check('เบราว์เซอร์ธรรมดา: ไม่มีกล่องเตือน LINE', await page.locator('.lg-inapp').count() === 0);
    check('หน้าเข้าสู่ระบบบอกว่าเพื่อนชวน (คิวอาร์ไม่มีชื่อห้อง)', /เพื่อนชวนคุณเข้าห้อง/.test(await page.innerText('#lg-title')));
    await page.goto('about:blank'); await page.goto(BASE + '?openExternalBrowser=1&room=' + encodeURIComponent('ม.3/2') + '#/join/AB12CD'); await wait(1200);
    check('ลิงก์จากไลน์: บอกชื่อห้อง', await page.innerText('#lg-title') === 'เพื่อนชวนเข้าห้อง ม.3/2'); if (SHOTS) await page.screenshot({ path: SHOTS + '/login.png' });
    await page.click('#acc-email'); await signIn(page); await wait(700);
    s = await state(page);
    check('เข้าสู่ระบบแล้ว → เข้าห้องเลย ไม่มีแบบสอบถาม ไม่มีกล่องให้กดซ้ำ', !s.onboard && !s.code && !s.saved && s.hash === '#/room' && !s.tour && db.members.some(m => m.room === 'r1' && m.user === ME), JSON.stringify(s));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/in-room.png' });
    check('ไม่มีอะไรค้างในเครื่อง', await page.evaluate(() => !['sabaii-join', 'sabaii-join-ok', 'sabaii-join-name'].some(k => localStorage.getItem(k))));
    check('ไม่มีข้อผิดพลาด (1)', !page.errors.length, page.errors.join(' | '));
    await page.context().close(); }

  // 1ข) ตกลงไว้กับรหัสอื่น หรือห้องไม่มีแล้ว → ไม่เข้าห้องเอง ขึ้นกล่องให้ลองใหม่
  for (const [why, code, ok] of [['รหัสที่ตกลงไว้เป็นคนละห้อง', 'AB12CD', 'ZZ99ZZ'], ['ห้องไม่มีแล้ว', 'ZZ99ZZ', 'ZZ99ZZ']]) { reset(); const page = await context({ signedIn: true, onboarded: true });
    await page.addInitScript(([c, o]) => { if (!sessionStorage.getItem('t-j')) { sessionStorage.setItem('t-j', 1); localStorage.setItem('sabaii-join', c); localStorage.setItem('sabaii-join-ok', o); } }, [code, ok]);
    await page.goto(BASE); await wait(2200); const s = await state(page);
    check(why + ' → กล่องเข้าห้อง ไม่ได้เข้าเอง', s.code === code && !db.members.some(m => m.user === ME), JSON.stringify(s)); await page.context().close(); }

  // 2) เข้าระบบอยู่แล้วแต่ยังไม่เคยตั้งค่า: ข้ามแบบสอบถาม กล่องเข้าห้องขึ้นเลย (ไม่ได้ผ่านหน้าเข้าสู่ระบบ = ต้องกดเข้าห้องเอง)
  { reset(); const page = await context({ signedIn: true, onboarded: false });
    await page.goto(BASE + '#/join/AB12CD'); await wait(1800);
    const s = await state(page);
    check('ไม่มีแบบสอบถาม · กล่องเข้าห้องขึ้น · ไม่มีทัวร์ทับ', !s.onboard && s.hash === '#/room' && s.code === 'AB12CD' && !s.tour && !s.ask, JSON.stringify(s));
    check('กด "เข้าห้อง" → เข้าห้องจริง (2)', await joinNow(page));
    await page.evaluate(() => document.querySelectorAll('.modal.show').forEach(m => m.remove()));
    await page.evaluate(() => { location.hash = '#/home'; }); await wait(1500);
    check('เข้าห้องเสร็จแล้วกลับหน้าหลัก → ทัวร์สอนใช้เปิดตอนนี้', (await state(page)).tour);
    check('ไม่มีข้อผิดพลาด (2)', !page.errors.length, page.errors.join(' | '));
    await page.context().close(); }

  // 3) ไม่มีลิงก์ชวน: ทำแบบสอบถามจบ → หน้าหลัก · 0.99.77 ทัวร์สอนใช้เปิดเอง
  { const page = await context({ signedIn: true, onboarded: false });
    await page.goto(BASE + '#/home'); await wait(1500);
    await finishOnboarding(page);
    const s = await state(page);
    check('ไม่มีลิงก์ชวน: จบแบบสอบถาม → หน้าหลัก · ทัวร์สอนใช้เปิดเอง', s.hash === '#/home' && s.tour, JSON.stringify(s));
    await page.context().close(); }

  // 4) เปิดลิงก์ในแอป LINE (เบราว์เซอร์ในแอป — Google ไม่ให้เข้าสู่ระบบ)
  { const page = await context({ signedIn: false, onboarded: false, ua: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.21.0' });
    await page.goto(BASE + '#/join/AB12CD'); await wait(1200);
    const href = await page.getAttribute('#lg-external', 'href').catch(() => null);
    check('ใน LINE: มีปุ่ม "เปิดใน Chrome / Safari" พาไปพร้อมรหัสห้อง', href === BASE + 'index.html?openExternalBrowser=1#/join/AB12CD' || href === BASE + '?openExternalBrowser=1#/join/AB12CD', href);
    await page.context().close(); }

  // 5) ผู้ใช้เดิม: ลิงก์ที่ปุ่ม "ชวน" สร้าง → เปิด → กล่องเข้าห้อง · อยู่แล้ว = บอกว่าอยู่แล้ว
  { reset(); const page = await context({ signedIn: true, onboarded: true });
    await page.goto(BASE + '#/join/AB12CD'); await wait(1800);
    if ((await state(page)).onboard) await page.click('#ob-skip').then(() => wait(1200));
    let s = await state(page);
    check('ผู้ใช้เดิม: กล่องเข้าห้องใส่รหัสให้แล้ว', s.code === 'AB12CD', JSON.stringify(s));
    check('กด "เข้าห้อง" → เข้าห้องจริง (5)', await joinNow(page));
    await page.locator('[aria-label*="ชวนเพื่อน"]').first().click({ timeout: 3000 }).catch(() => {}); await wait(600); // 0.42 ปุ่มแชร์ QR
    const line = await page.locator('.qr-acts a[href*="line.me"]').getAttribute('href').catch(() => '');
    const msg = decodeURIComponent((line || '').split('text=')[1] || '');
    check('ลิงก์ที่ส่งทาง LINE = …?openExternalBrowser=1#/join/AB12CD', msg.includes('?openExternalBrowser=1&room=' + encodeURIComponent('ม.3/2') + '#/join/AB12CD'), msg.split('\n')[1]);
    await page.keyboard.press('Escape'); await wait(300);
    await page.goto(BASE + '?openExternalBrowser=1#/join/AB12CD'); await wait(1800);
    s = await state(page);
    const tt = await page.evaluate(() => document.querySelector('#toast')?.textContent || '');
    check('เปิดลิงก์ซ้ำตอนอยู่ในห้องแล้ว → บอกว่าอยู่แล้ว ไม่มีกล่อง · ?… หายจากแถบที่อยู่', !s.code && /อยู่ในห้อง/.test(tt) && !(await page.evaluate(() => location.search)), tt);
    check('ไม่มีข้อผิดพลาด (5)', !page.errors.length, page.errors.join(' | '));
    await page.context().close(); }

  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} ผ่าน`);
  if (results.some(r => !r)) process.exit(1);
}
main().catch(e => { console.error(e); process.exit(1); });
