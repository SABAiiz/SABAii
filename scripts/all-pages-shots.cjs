// ภาพหน้าจอทุกหน้าของแอป (หน้าหลัก · โน้ต · เพิ่มงาน · คลัง · หน้างาน · เขียนโน้ต · ห้อง · ตั้งค่าห้อง · ฉัน · ตั้งค่า)
//   node scripts/all-pages-shots.cjs <โฟลเดอร์> [prefix]   · บัญชีปลอม + Supabase ปลอม ไม่แตะข้อมูลจริง
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '.', PRE = process.argv[3] || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const NOW = new Date('2026-12-14T09:40:00Z');
const ymd = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
const ago = m => new Date(NOW.getTime() - m * 60e3).toISOString();
const ME = SESSION.user.id;
const TASKS = [
  { title: 'สอบย่อยไฟฟ้า', subject_name: 'ฟิสิกส์', due: -2, type: 'exam', text: 'ห้อง 412 · บทที่ 2–3' },
  { title: 'ใบงานลำดับเลขคณิต', subject_name: 'คณิตศาสตร์', due: -1, text: 'ทำข้อ 1–20 หน้า 58\nส่งก่อนเข้าแถวพรุ่งนี้\nข้อ 15 ยังไม่เข้าใจ ถามมายด์' },
  { title: 'แบบฝึกหัด 4.3 ข้อ 1–15', subject_name: 'ฟิสิกส์', due: 0, due_time: '08:00', photo: 'chalk' },
  { title: 'ใบงานที่ 7 สมการ', subject_name: 'คณิตศาสตร์', due: 1, photo: 'math' },
  { title: 'Unit 5 Workbook หน้า 42–45', subject_name: 'ภาษาอังกฤษ', due: 2, photo: 'sheet' },
  { title: 'สรุปบทที่ 3 ระบบนิเวศ', subject_name: 'ชีววิทยา', due: 3, photo: 'notes', more: ['class'], text2: 'ผู้ผลิต → ผู้บริโภคขั้นที่ 1 → ขั้นที่ 2\nสอบถามครูเรื่องสายใยอาหาร' },
  { title: 'ท่องกลอน 10 บท', subject_name: 'ภาษาไทย', due: 5 },
  { title: 'แผนที่ทวีปเอเชีย', subject_name: 'สังคมศึกษา', due: 8, text: '☑ ซื้อกระดาษ A3\n☐ ระบายสีภูมิภาค\n☐ ใส่ชื่อประเทศ\n☐ ติดบอร์ดหน้าห้อง' },
  { title: 'โครงงานวิทย์ กลุ่ม 3', subject_name: 'ชีววิทยา', due: null, photo: 'sticky' },
  { title: 'แบบฝึกหัด 3.1', subject_name: 'ฟิสิกส์', due: -3, done: true, photo: 'board' },
  { title: 'Unit 4 Vocabulary', subject_name: 'ภาษาอังกฤษ', due: -2, done: true },
];
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const P = [[ME, 'มินนี่', face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), 'head', 0], ['f1', 'มายด์', face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), 'mod', 2],
  ['f2', 'ต้น', face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), 'scribe', 5], ['f3', 'น้ำ', face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), 'member', 9],
  ['f4', 'ปั้น', null, 'member', 300], ['f5', 'จ๋า', face('#FDE2EC', '#5A2E1A', '#F4C7A8', '#E86FA0'), 'member', 1500]];
const card = (id, title, subject, due, by, extra = {}) => ({ id, title, subject, due_date: due, created_at: ago(by === 'f1' ? 30 : 3000), mine: by === ME, by_id: by, by: P.find(p => p[0] === by)[1],
  state: 'live', source: null, yes: [], no: 0, my_vote: null, done: 0, doing: [], status: 'todo', ...extra });
const VIEW = {
  room: { id: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c', name: 'ม.4/2', code: 'K4M21X', head: ME, is_head: true, my_role: 'head', muted_until: null },
  members: P.map(([id, name, avatar, role, m]) => ({ id, name, avatar, username: null, me: id === ME, head: role === 'head', role, muted: false, seen: ago(m) })),
  cards: [
    card('c1', 'Unit 5 Workbook', 'อังกฤษ', ymd(3), 'f4', { done: 3, photo: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c/sheet.jpg' }),
    card('c2', 'แบบฝึกหัด 3.2 ข้อ 1–10', 'ฟิสิกส์', ymd(1), 'f1', { done: 2, doing: ['f2', 'f3'], done_by: ['f5', 'f4'], photo: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c/chalk.jpg' }),
    card('c3', 'สอบย่อยบทที่ 4', 'คณิต', ymd(4), 'f1', { created_at: ago(30) }),
    card('c4', 'โครงงานวิทย์ กลุ่ม 3', 'ชีวะ', null, 'f2', { done: 1 }),
  ],
};
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.clock.install({ time: NOW }); await ctx.clock.resume();
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => ws.onMessage(raw => {
    const m = JSON.parse(raw); if (m.event !== 'phx_join') return;
    ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
    ws.send(JSON.stringify({ topic: m.topic, event: 'presence_state', payload: Object.fromEntries([ME, 'f1', 'f2', 'f3'].map(k => [k, { metas: [{ phx_ref: 'x' }] }])) }));
  }));
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const ph = p.match(/^\/storage\/v1\/object\/authenticated\/room-photos\/4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c\/(\w+)(?:\.s)?\.jpg$/);
    if (ph) return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: fs.readFileSync(path.join(ROOT, 'assets/landing/photos', ph[1] + '.jpg')) });
    const body = p === '/rest/v1/rpc/room_mine' ? [{ id: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c', name: 'ม.4/2', code: 'K4M21X', members: 6, head: true }] : p === '/rest/v1/rpc/room_view' ? VIEW
      : p === '/rest/v1/rpc/sync_push' ? 0 : p.startsWith('/rest/v1/') ? [] : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('pageerror', e.message));
  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state); await wait(800);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(500); }
  await page.evaluate(() => window.__sabaii.setPref('display_name', 'มินนี่'));
  await page.evaluate(async ([tasks, days]) => {
    const st = window.__sabaii;
    for (const [i, t] of tasks.entries()) {
      const [saved] = await st.addTasks([{ title: t.title, subject_name: t.subject_name, type: t.type || 'homework', due_date: days[i], due_time: t.due_time || null, source: t.photo ? 'photo' : 'text', draft_key: 'demo-' + i }]);
      if (t.photo) { const blob = await (await fetch(`/assets/landing/photos/${t.photo}.jpg`)).blob(); await st.addAttachment(saved.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' }); }
      if (t.text) await st.addAttachment(saved.id, { kind: 'text', text: t.text });
      for (const m of t.more || []) { const blob = await (await fetch(`/assets/landing/photos/${m}.jpg`)).blob(); await st.addAttachment(saved.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' }); }
      if (t.text2) await st.addAttachment(saved.id, { kind: 'text', text: t.text2 });
      if (t.done) await st.patchTask(saved.id, { status: 'done', completed_at: new Date(Date.now() - 86400e3 * 2).toISOString() });
    }
  }, [TASKS, TASKS.map(t => t.due == null ? null : ymd(t.due))]);
  await wait(500);
  const want = n => !ONLY.length || ONLY.some(o => n.startsWith(o));
  const shot = async name => { if (!want(name)) return; await page.evaluate(() => document.querySelectorAll('#toast').forEach(e => e.classList.remove('show'))); await wait(450); await page.screenshot({ path: path.join(OUT, PRE + name + '.png') }); console.log('shot', name); };
  const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await wait(1300); };
  const scroll = async y => { await page.evaluate(y => { const p = document.querySelector('#page'); if (p) p.scrollTop = y; }, y); await wait(600); };
  const esc = async () => { await page.keyboard.press('Escape'); await wait(500); };
  await go('#/home'); await shot('01-home');
  // หน้าโน้ต (ดึงแผ่นลง) · งานมีรูป / งานไม่มีรูป / ครึ่งจอ / กำลังทำ
  const idOf = pre => page.evaluate(p => window.__sabaii.state.tasks.find(t => t.title.startsWith(p)).id, pre);
  const note = async (pre, name, snap) => { await page.evaluate(id => window.__ui.openNotes(id), await idOf(pre)); await wait(1100); if (snap != null) { await page.evaluate(n => window.__ui.setSnap(n), snap); await wait(900); } await shot(name); };
  if (process.env.NT) await page.evaluate(v => window.__sabaii.setPref('note_theme', v), process.env.NT);
  if (process.env.PROBE) { await page.evaluate(id => window.__ui.openNotes(id), await idOf(process.env.PROBE_T || 'ใบงานที่ 7')); await wait(1200);
    console.log(JSON.stringify(await page.evaluate(sel => sel.map(q => { const e = document.querySelector(q); if (!e) return [q, null]; const r = e.getBoundingClientRect(), c = getComputedStyle(e);
      return [q, e.className, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), c.backgroundColor, c.backgroundImage.slice(0, 80), c.borderRadius, c.position]; }),
      ['body', '#stage', '.npage', '.npage .wash', '.nrow', '.nitem', '#note-ui', '#note-back', '#note-add', '#note-peek', '#note-clock', '#note-pager', '#sheet', '#sheet .grab', '#pane-note', '.fpane', '.fhead', '.fpane > :nth-child(2)', '.fpane > :nth-child(3)', '.fpaper']), null, 0)); process.exit(0); }
  await note('ใบงานที่ 7', '02a-note-photo');
  await note('ใบงานที่ 7', '02b-note-photo-mid', 1);
  await note('ท่องกลอน', '02c-note-text');
  await note('แบบฝึกหัด 4.3', '02d-note-today');
  await page.evaluate(async id => { await window.__sabaii.patchTask(id, { status: 'doing', started_at: new Date(Date.now() - 9 * 60e3).toISOString() }); }, await idOf('ใบงานที่ 7')); await wait(400);
  await note('ใบงานที่ 7', '02e-note-doing');
  await note('สรุปบทที่ 3', '02f-note-multi');
  if (want('02g')) { await page.evaluate(() => { const r = [...document.querySelectorAll('#stage .npage')].find(p => p.offsetTop - document.querySelector('#stage').scrollTop > -5 && p.offsetTop - document.querySelector('#stage').scrollTop < 5)?.querySelector('.nrow'); if (r) r.scrollLeft = r.scrollWidth; }); await wait(900); await shot('02g-note-multi-last'); }
  await note('สอบย่อย', '02h-note-short');
  await note('ใบงานลำดับ', '02i-note-lines');
  await note('แผนที่', '02j-note-check');
  if (want('02k')) { const b = (await page.evaluate(() => { const st = document.querySelector('#stage'); const pg = [...st.querySelectorAll('.npage')].find(p => Math.abs(p.offsetTop - st.scrollTop) < 5); const r = pg.querySelectorAll('.nck')[1].getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2]; })); await page.mouse.click(b[0], b[1]); await wait(900); await shot('02k-note-check-tap'); }
  await page.evaluate(async id => { await window.__sabaii.patchTask(id, { status: 'todo', started_at: null }); }, await idOf('ใบงานที่ 7'));
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(700);
  try { await page.evaluate(() => window.__sabaii.app?.openNotes?.()); } catch {}
  await go('#/tasks'); await scroll(0); await shot('03-klang'); await scroll(700); await shot('04-klang-2');
  const tid = await page.evaluate(() => window.__sabaii.state.tasks.find(t => t.title.startsWith('ใบงานที่ 7')).id);
  await go('#/task/' + tid); await scroll(0); await shot('05-task'); await scroll(600); await shot('06-task-2');
  const tid2 = await page.evaluate(() => window.__sabaii.state.tasks.find(t => t.title.startsWith('ท่องกลอน')).id);
  await go('#/task/' + tid2); await scroll(0); await shot('07-task-text');
  await go('#/room'); await page.waitForSelector('#page .rm-banner, #page .rm-cover, #page [class*="rm-"]', { timeout: 6000 }).catch(() => {}); await wait(900); await scroll(0); await shot('08-room'); await scroll(600); await shot('09-room-2');
  await go('#/room/set'); await scroll(0); await shot('10-room-set');
  await go('#/me'); await scroll(0); await shot('11-me'); await scroll(700); await shot('12-me-2');
  await go('#/me/set'); await scroll(0); await shot('13-me-set'); await scroll(800); await shot('14-me-set-2');
  await go('#/home'); await wait(600);
  // เปิดกล่องเพิ่มงาน (พิมพ์)
  const addBtn = page.locator('#fab, .fab, [data-add], #add').first();
  if (await addBtn.count()) { await addBtn.click().catch(() => {}); await wait(900); await shot('15-add'); await esc(); }
  await browser.close();
})();
