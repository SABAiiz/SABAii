// โปรไฟล์แบบไอจี (0.25) ในเบราว์เซอร์จริง — Supabase ปลอมที่ทำ profile_* friend_* note_* แบบในฐานข้อมูลจริง (supabase/migrations/20261201_0007_profiles_social.sql)
//   node tests/profile.e2e.cjs [โฟลเดอร์เก็บภาพ]
// หน้าฉัน › โปรไฟล์ของฉัน → ตั้ง @ชื่อ (ซ้ำ/ผิดรูปแบบ) → โน้ตในเครื่อง → แชร์รูปลงโปรไฟล์ (อัปโหลด + note_share) → โปรไฟล์เพื่อน (ล็อก → แอด → ยอมรับ → เห็นโน้ต)
// → เก็บโน้ตของเพื่อน → คำขอเป็นเพื่อนที่เข้ามา → ค้นชื่อ → ห้อง: แตะหน้าเพื่อน = โปรไฟล์ (เห็นโน้ตเพราะอยู่ห้องเดียวกัน)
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
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const PHOTOS = path.join(ROOT, 'assets/landing/photos');

// ---------------------------------------------------------------- ฐานข้อมูลปลอม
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
function rpc(name, b, me = ME) {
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
    case 'room_mine': return db.rooms.filter(r => db.members.some(([x, u]) => x === r.id && u === me)).map(r => ({ ...r, members: db.members.filter(([x]) => x === r.id).length }));
    case 'room_view': return { room: db.rooms[0], cards: [], members: db.members.map(([, u]) => ({ ...person(u), me: u === me, seen: new Date().toISOString() })) };
  }
  return {};
}
// เพื่อนแชร์โน้ตไว้ก่อนแล้ว
db.shared.push({ id: 'n-f1a', owner: 'f1', att: 'b_chalk', kind: 'image', subject: 'ฟิสิกส์', title: 'แบบฝึกหัด 3.2', at: '2026-11-29T10:00:00Z' },
  { id: 'n-f1b', owner: 'f1', att: 'b_txt', kind: 'text', body: 'สรุปบท 3 ชีวะ\nเซลล์พืชมีผนังเซลล์ · เซลล์สัตว์ไม่มี', subject: 'ชีวะ', title: 'สรุปชีวะ', at: '2026-11-28T10:00:00Z' },
  { id: 'n-f1c', owner: 'f1', att: 'b_math', kind: 'image', subject: 'คณิต', title: 'กราฟ', at: '2026-11-27T10:00:00Z' },
  { id: 'n-f2a', owner: 'f2', att: 'c_sticky', kind: 'image', subject: 'ไทย', title: 'เรียงความ', at: '2026-11-29T09:00:00Z' });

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
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => { ws.onMessage(() => {}); });
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname);
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m && m[1] !== 'sync_push') {
      const out = rpc(m[1], req.postDataJSON() || {});
      if (out && out.status && out.body) return route.fulfill({ status: out.status, contentType: 'application/json', headers: cors, body: JSON.stringify(out.body) });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: out == null ? '' : JSON.stringify(out) });
    }
    const up = p.match(/^\/storage\/v1\/object\/attachments\/([^/]+)\/(.+)$/);
    if (up && req.method() === 'POST') { db.uploads.push(up[1] + '/' + up[2]); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{}' }); }
    const dl = p.match(/^\/storage\/v1\/object\/authenticated\/attachments\/([^/]+)\/(.+)$/);
    if (dl) {
      const [owner, id] = [dl[1], dl[2]], s = db.shared.find(x => x.owner === owner && x.att === id);
      if (owner !== ME && !(s && canView(ME, owner)) || !files[owner + '/' + id]) return route.fulfill({ status: 400, contentType: 'application/json', headers: cors, body: '{"error":"not_found"}' });
      return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: fs.readFileSync(path.join(PHOTOS, files[owner + '/' + id])) });
    }
    const body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = async name => { if (SHOTS) { await wait(500); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  const toastText = () => page.evaluate(() => document.querySelector('#toast.show')?.textContent || '');

  await page.goto(BASE + '#/home');
  await page.waitForFunction(() => window.__sabaii?.state && (document.querySelector('#ob-skip') || window.__sabaii.state.prefs.onboarded)); // แบบสอบถามเปิดหลังซิงก์รอบแรกเสร็จ (เครื่องช้า = ช้า) → รอจนขึ้นจริง ไม่นับเวลา
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await page.waitForSelector('#onboard', { state: 'detached' }); }
  // โน้ตในเครื่อง: รูป 2 + ข้อความ 1
  await page.evaluate(async () => {
    const s = window.__sabaii;
    const [t1, t2] = await s.addTasks([{ title: 'แบบฝึกหัด 3.2', subject_name: 'ฟิสิกส์' }, { title: 'เรียงความ ความทรงจำ', subject_name: 'ภาษาไทย' }]);
    for (const [t, f] of [[t1, 'chalk'], [t2, 'notes']]) { const blob = await (await fetch(`assets/landing/photos/${f}.jpg`)).blob(); await s.addAttachment(t.id, { kind: 'image', blob, mime_type: 'image/jpeg', size: blob.size }); }
    await s.addAttachment(t1.id, { kind: 'text', text: 'v = u + at\nความเร่ง = ความเร็วที่เปลี่ยน / เวลา' });
  });

  await page.locator('#nav a[data-r="me"]').click(); await wait(500);
  await page.evaluate(() => { location.hash = '#/profile'; }); await page.waitForSelector('.pf-top'); // 0.54.1 หน้าฉันคือโปรไฟล์แล้ว (ไม่มีปุ่ม "ดูโปรไฟล์") · #/profile ยังเปิดได้
  check('หน้าฉัน › โปรไฟล์ของฉัน → หน้าโปรไฟล์ (เมนูล่างอยู่ที่ "ฉัน") · ยังไม่ตั้งชื่อ = ชวนตั้ง @ชื่อ', await page.evaluate(() => location.hash) === '#/profile' && await page.locator('#nav a[data-r="me"][aria-current="page"]').count() === 1 && await page.locator('.pf-nudge').count() === 1);
  check('ตารางโน้ต = โน้ตในเครื่องทุกชิ้น (รูป 2 · ข้อความ 1) · สถิติ โน้ต 3', await page.locator('.pf-grid .pf-tile').count() === 3 && await page.locator('.pf-grid .pf-tile.txt').count() === 1 && (await page.locator('.pf-stats .pf-stat').first().innerText()).startsWith('3'));
  await shot('pf-1-mine-new');

  // ตั้ง @ชื่อ
  await page.locator('.pf-btns .pbtn', { hasText: 'แก้โปรไฟล์' }).click(); await wait(350);
  await page.fill('#pf-user', 'Mind.K!');
  check('พิมพ์ชื่อ: ตัวใหญ่เป็นเล็ก ตัดอักษรที่ใช้ไม่ได้', await page.inputValue('#pf-user') === 'mind.k');
  await page.click('#pf-save'); await wait(400);
  check('ชื่อซ้ำ → บอกว่ามีคนใช้แล้ว', (await toastText()).includes('มีคนใช้แล้ว'));
  await page.fill('#pf-user', 'minnie.m4'); await page.fill('#pf-bio', 'ม.4/2 · สายวิทย์'); await page.click('#pf-save'); await wait(700);
  check('ตั้งชื่อแล้ว → หัวหน้าเป็น @minnie.m4 · คำแนะนำตัวขึ้น · ไม่ชวนตั้งชื่อแล้ว', await page.locator('.pf-head h1').innerText() === '@minnie.m4' && (await page.locator('.pf-who').innerText()).includes('สายวิทย์') && await page.locator('.pf-nudge').count() === 0);

  // แชร์รูปลงโปรไฟล์
  const imgTile = page.locator('.pf-grid .pf-tile:not(.txt)').first();
  await imgTile.click(); await wait(400);
  await shot('pf-2-share');
  check('0.57.39 แตะโน้ต → เลื่อนดูได้ทุกชิ้น เปิดตรงชิ้นที่แตะ', await page.locator('.pf-post').count() === 3);
  await page.locator('.pf-post', { has: page.locator('.pf-pic') }).first().locator('.pf-do').click(); await wait(800); await page.goBack(); await wait(300);
  const sharedNow = db.shared.find(s => s.owner === ME);
  check('แชร์ลงโปรไฟล์ → อัปโหลดรูปก่อน แล้วบันทึกว่าแชร์ (วิชา + ชื่องาน)', !!sharedNow && db.uploads.includes(ME + '/' + sharedNow.att) && sharedNow.kind === 'image' && !!sharedNow.title, JSON.stringify(sharedNow));
  check('ชิ้นที่แชร์มีป้ายแชร์บนรูป', await page.locator('.pf-grid .pf-tile .pf-sh').count() === 1);
  await page.locator('.pf-grid .pf-tile.txt').click(); await wait(400); await page.locator('.pf-post', { has: page.locator('.pf-bigtxt') }).locator('.pf-do').click(); await wait(700); await page.goBack(); await wait(300);
  check('แชร์โน้ตข้อความได้ (ข้อความอยู่ในแถว ไม่ต้องอัปโหลด)', db.shared.some(s => s.owner === ME && s.kind === 'text' && s.body.startsWith('v = u + at')));
  await shot('pf-3-mine');

  // โปรไฟล์เพื่อน (ยังไม่ใช่เพื่อน · ไม่อยู่ห้องเดียวกัน)
  await page.evaluate(() => { location.hash = '#/profile/@mind.k'; }); await page.waitForSelector('.pf-top'); await wait(300);
  check('โปรไฟล์คนอื่น (@ชื่อ): ยังไม่ใช่เพื่อน → ล็อกโน้ต · ปุ่มแอดเพื่อน · เมนูล่างอยู่ที่ "ห้อง"', await page.locator('.pf-lock').count() === 1 && await page.locator('.pf-btns .pbtn.p').innerText() === 'แอดเพื่อน' && await page.locator('#nav a[data-r="room"][aria-current="page"]').count() === 1);
  await shot('pf-4-locked');
  await page.locator('.pf-btns .pbtn.p').click(); await wait(700);
  check('แอดเพื่อน → ส่งคำขอ (ต้องรออีกฝ่ายยอมรับ)', rel(ME, 'f1') === 'sent' && (await page.locator('.pf-btns').innerText()).includes('ขอแล้ว') && await page.locator('.pf-lock').count() === 1);
  pair(ME, 'f1').status = 'accepted'; // มายด์กดยอมรับในเครื่องของมายด์
  // โปรไฟล์จำไว้ 20 วิ → เปิดแอปใหม่ให้โหลดสด
  await page.reload(); await page.waitForSelector('.pf-top'); await wait(1200);
  check('มายด์ยอมรับแล้ว → เพื่อนกัน · เห็นโน้ตที่แชร์ 3 ชิ้น · รูปโหลดจากไฟล์ของมายด์', (await page.locator('.pf-btns').innerText()).includes('เพื่อนกัน') && await page.locator('.pf-grid .pf-tile').count() === 3 && await page.evaluate(() => [...document.querySelectorAll('.pf-grid .pf-tile:not(.txt)')].every(e => e.style.backgroundImage.startsWith('url("blob:'))));
  await shot('pf-5-friend');
  await page.locator('.pf-grid .pf-tile').first().click(); await wait(600);
  await shot('pf-6-friend-note');
  await page.locator('.pf-post .pf-do').first().click(); await wait(600);
  check('เก็บโน้ตของเพื่อน', db.saved.some(v => v.u === ME && v.n === 'n-f1a'));

  // คำขอเป็นเพื่อนที่เข้ามา + ค้นชื่อ
  db.friends.push({ a: 'f3', b: ME, by: 'f3', status: 'pending' });
  await page.evaluate(() => { location.hash = '#/profile'; }); await page.reload(); await page.waitForSelector('.pf-top'); await wait(800);
  check('มีคนขอเป็นเพื่อน → ตัวเลขแดงที่ปุ่มเพื่อน + แถว "คำขอเป็นเพื่อน 1" · ไม่มีคำว่าแอดเพื่อนในโปรไฟล์ตัวเอง', await page.locator('.pf-badge').innerText() === '1' && (await page.locator('.pf-nudge.req').innerText()).includes('คำขอเป็นเพื่อน 1') && !(await page.locator('.pf-btns').innerText()).includes('แอดเพื่อน'));
  await page.locator('.pf-tabs button', { hasText: 'เก็บไว้' }).click(); await wait(700);
  check('แท็บเก็บไว้ = โน้ตของเพื่อนที่กดเก็บ', await page.locator('.pf-grid .pf-tile').count() === 1);
  await page.locator('.pf-addf').click(); await wait(900);
  check('กล่องเพื่อน: คำขอ 1 · เพื่อน 1 (มายด์) · การ์ด @ชื่อของฉัน', (await page.locator('.pf-flist').innerText()).includes('คำขอเป็นเพื่อน · 1') && (await page.locator('.pf-flist').innerText()).includes('มายด์') && (await page.locator('.pf-mycard').innerText()).includes('@minnie.m4'));
  await page.fill('#pf-q', '@ton'); await wait(800);
  check('ค้น @ton → เจอต้น มีปุ่มแอด', (await page.locator('.pf-found').innerText()).includes('ต้น') && await page.locator('.pf-found .pbtn.p').count() === 1);
  await shot('pf-7-friends');
  await page.locator('.pf-flist .pbtn.p', { hasText: 'ยอมรับ' }).click(); await wait(800);
  check('ยอมรับคำขอของน้ำ → เป็นเพื่อนกัน', rel(ME, 'f3') === 'friend' && (await page.locator('.pf-flist').innerText()).includes('เพื่อนกัน'));
  await page.keyboard.press('Escape'); await wait(350);

  // 0.66 ห้อง › คน = รายชื่อธรรมดา · ไม่มีการ์ดเพื่อนแล้ว (เจ้าของ: "ลบออกไร้ประโยชน์")
  await page.locator('#nav a[data-r="room"]').click(); await page.waitForSelector('.rm2-tabs'); await wait(400);
  await page.evaluate(() => document.querySelector('.rm2-tabs [data-tab="people"]')?.click()); await wait(300);
  // 0.68 รวมสาย: แตะเพื่อนในรายชื่อ = หน้าโปรไฟล์ (0.57.32 เจ้าของ: "ให้มันเปิดไปดูโปรไฟล์คนอื่นได้ด้วย") · ไม่มีการ์ดเพื่อนเด้งเหมือนเดิม
  const tonRow = page.locator('.rm2-people .rm-memrow', { hasText: 'ต้น' }), tonSt = await tonRow.locator('.rm-mtx small').count();
  await shot('pf-7b-room-friend');
  await tonRow.locator('.rm-memgo').click(); await page.waitForSelector('.pf-top'); await wait(400);
  check('0.68 ห้อง › คน: แถวต้น = ชื่อ + สถานะ · แตะแล้วไปหน้าโปรไฟล์ของต้น (มีเรื่องในห้อง) · ไม่มีการ์ดเพื่อน', tonSt === 1 && /^#\/profile\//.test(await page.evaluate(() => location.hash)) && (await page.locator('.pf-who b').innerText()).includes('ต้น') && await page.locator('.pf-room').count() === 1 && await page.locator('.rmc').count() === 0 && await page.locator('.modal.show').count() === 0);
  await page.goBack(); await page.waitForSelector('.rm2-people .rm-memrow');
  check('0.68 ย้อนกลับจากโปรไฟล์ → ห้อง แท็บคนเดิม', await page.evaluate(() => location.hash) === '#/room' && await page.locator('.rm2-tabs [data-tab="people"][aria-selected="true"]').count() === 1);

  // 0.54.1 หน้าฉัน = ของเราคนเดียว: ไม่มีเพื่อน @ชื่อ แอดเพื่อน · ไฟ · งานที่ต้องส่ง · โน้ตแยกวิชา · รูป = สตอรี่สรุปสัปดาห์
  await page.evaluate(() => { location.hash = '#/me'; }); await page.reload(); await page.waitForSelector('.me5'); await wait(1000);
  const meTx = await page.locator('.me5').innerText();
  check('0.54.1 หน้าฉัน: ไม่มีเพื่อน/@ชื่อ/แอดเพื่อน', !meTx.includes('@minnie') && !meTx.includes('แอดเพื่อน') && !/เพื่อน\s*\d|\d\s*เพื่อน/.test(meTx));
  check('0.80 หน้าฉัน: ไฟ (ส่งทันติดกัน) บนการ์ด + สัปดาห์นี้ 7 วง', (await page.locator('.me93-fire').innerText()).includes('ส่งทันติดกัน') && await page.locator('.me93-wk i').count() === 7);
  await page.locator('.me10-door[aria-label="โน้ต"]').click(); await page.locator('.modal .me6-sj').first().waitFor();
  check('0.54.1 หน้าฉัน: โน้ตของฉันแยกวิชา (3 ชิ้น)', await page.locator('.me6-sj').count() >= 1 && /3\s*โน้ต/.test(await page.locator('.me10-stats').innerText()));
  await shot('pf-8-me');
  await page.locator('.me6-sj').first().click(); await page.waitForSelector('.me4-notes'); await wait(300);
  check('0.54.1 แตะวิชา → โน้ตทั้งวิชา', await page.locator('.me4-nt').count() >= 1);
  await page.keyboard.press('Escape'); await wait(400);
  await page.click('#me-story'); await page.waitForSelector('.rcp.show'); await wait(300);
  check('0.54.1 แตะรูปเรา → สตอรี่สรุปสัปดาห์ 4 แผ่น', await page.locator('.rcp-bars i').count() === 4);
  await shot('pf-8b-story');
  await page.click('.rcp-tap.r'); await wait(300);
  check('0.54.1 แตะขวา → แผ่นที่ 2 (วิชาที่ขยันที่สุด)', (await page.locator('.rcp-k').innerText()).includes('วิชาที่ขยันที่สุด'));
  await page.click('.rcp-tap.r'); await wait(300); await shot('pf-8c-story-fire');
  await page.click('.rcp-x'); await wait(400);
  check('0.54.1 ปิดสตอรี่ → กลับหน้าฉัน', await page.locator('.rcp').count() === 0 && await page.locator('.me5').count() === 1);
  await page.click('#me-set'); await wait(600);
  check('0.54.1 ปุ่มเฟือง → หน้าตั้งค่า #/me/set (ตั้งค่าเดิมครบ · เมนูล่างยังอยู่ที่ "ฉัน")', await page.evaluate(() => location.hash) === '#/me/set' && await page.locator('.mlist').count() >= 3 && await page.locator('#nav a[data-r="me"][aria-current="page"]').count() === 1);
  await shot('pf-9-settings');
  await page.locator('.me3-sethead .iconbtn').click(); await wait(600);
  check('0.54.1 กลับจากตั้งค่า → หน้าฉัน', await page.locator('.me5').count() === 1);
  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' | '));
  await browser.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} ผ่าน`);
  process.exit(pass === results.length ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
