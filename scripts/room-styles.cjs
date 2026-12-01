// ภาพเปรียบเทียบหน้าตาห้อง 0.30 (ตอนนี้ · ก เรียบตามแอป · ข สีสดแบบหน้าแรก · ค มืดแบบ Discord) บนแอปจริง ข้อมูลชุดเดียวกัน
//   node scripts/room-styles.cjs [โฟลเดอร์ภาพ] [แบบ:การ์ด,…  เช่น a:card,a:row]   (Supabase + ช่องสดปลอม · ไม่แตะข้อมูลจริง)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || fs.mkdtempSync(path.join(require('os').tmpdir(), 'rs-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ME = SESSION.user.id;
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const ago = m => new Date(Date.now() - m * 60e3).toISOString();
const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
const P = [[ME, 'มินนี่', face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), 'head', 0], ['f1', 'มายด์', face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), 'mod', 2],
  ['f2', 'ต้น', face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), 'scribe', 5], ['f3', 'น้ำ', face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), 'member', 9],
  ['f4', 'ปั้น', null, 'member', 300], ['f5', 'จ๋า', face('#FDE2EC', '#5A2E1A', '#F4C7A8', '#E86FA0'), 'member', 1500]];
const card = (id, title, subject, due, by, extra = {}) => ({ id, title, subject, due_date: due, created_at: ago(by === 'f1' ? 30 : 3000), mine: by === ME, by_id: by, by: P.find(p => p[0] === by)[1],
  state: 'live', source: null, yes: [], no: 0, my_vote: null, done: 0, doing: [], status: 'todo', ...extra });
const VIEW = {
  room: { id: 'room-m42', name: 'ม.4/2', code: 'K4M21X', head: ME, is_head: true, my_role: 'head', muted_until: null },
  members: P.map(([id, name, avatar, role, m]) => ({ id, name, avatar, username: null, me: id === ME, head: role === 'head', role, muted: false, seen: ago(m) })),
  cards: [
    card('c0', 'ท่องกลอน 10 บท', 'ไทย', ymd(5), 'f3', { state: 'pending', source: 'board', yes: ['f2'], photo: 'room-m42/board.jpg' }),
    card('c1', 'Unit 5 Workbook', 'อังกฤษ', ymd(3), 'f4', { done: 3, photo: 'room-m42/sheet.jpg', tint: '#333646' }),
    card('c2', 'แบบฝึกหัด 3.2 ข้อ 1–10', 'ฟิสิกส์', ymd(1), 'f1', { done: 2, doing: ['f2', 'f3'], done_by: ['f5', 'f4'], photo: 'room-m42/chalk.jpg', tint: '#4D3A2D' }),
    card('c3', 'สอบย่อยบทที่ 4', 'คณิต', ymd(4), 'f1', { created_at: ago(30) }),
    card('c4', 'โครงงานวิทย์ กลุ่ม 3', 'ชีวะ', null, 'f2', { done: 1 }),
  ],
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => { try { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => ws.onMessage(raw => {
    const m = JSON.parse(raw);
    if (m.event !== 'phx_join') return;
    ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
    ws.send(JSON.stringify({ topic: m.topic, event: 'presence_state', payload: Object.fromEntries([ME, 'f1', 'f2', 'f3'].map(k => [k, { metas: [{ phx_ref: 'x' }] }])) }));
  }));
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const ph = p.match(/^\/storage\/v1\/object\/authenticated\/room-photos\/room-m42\/(\w+\.jpg)$/);
    if (ph) return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: fs.readFileSync(path.join(ROOT, 'assets/landing/photos', ph[1])) });
    const body = p === '/rest/v1/rpc/room_mine' ? [{ id: 'room-m42', name: 'ม.4/2', code: 'K4M21X', members: 6, head: true }] : p === '/rest/v1/rpc/room_view' ? VIEW
      : p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state); await wait(700);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }
  await page.evaluate(() => document.querySelectorAll('#toast').forEach(e => e.remove()));
  const shots = [];
  const CONF = (process.argv[3] || 'a:card,a:row').split(',').map(x => x.split(':'));
  for (const [v, rc] of CONF) {
    await page.evaluate(([v, rc]) => Promise.all([window.__sabaii.setPref('room_style', v), window.__sabaii.setPref('room_card', rc || 'card')]), [v, rc]);
    await page.evaluate(() => { location.hash = '#/room'; }); await page.waitForSelector('.rm-banner'); await wait(900);
    await page.evaluate(() => { document.querySelector('#toast')?.classList.remove('show'); document.querySelector('#page').scrollTop = 0; }); await wait(250);
    const top = path.join(OUT, `rs-${v}-${rc || 'card'}-1.png`); await page.screenshot({ path: top });
    await page.evaluate(() => { document.querySelector('#page').scrollTop = 560; }); await wait(350);
    const low = path.join(OUT, `rs-${v}-${rc || 'card'}-2.png`); await page.screenshot({ path: low });
    shots.push([v, top, low]);
    await page.evaluate(() => { location.hash = '#/tasks'; }); await wait(300);
  }
  await browser.close();
  console.log(JSON.stringify(shots));
})();
