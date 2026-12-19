// ภาพหน้าจอ คลัง + ฉัน (ก่อน/หลังปรับ) · บัญชีปลอม + ข้อมูลตัวอย่าง ไม่แตะข้อมูลจริง
//   node scripts/klang-me-shots.cjs <โฟลเดอร์> [prefix]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '.', PRE = process.argv[3] || '';
const ART = process.env.ART || '';            // (เลิกใช้ 0.57 · คลังมีแบบเดียวแล้ว)
const ALLPHOTO = !!process.env.ALLPHOTO;      // จำลอง: ทุกงานมีรูป
const XDIR = process.env.XDIR || '';          // รูปเพิ่ม (โฟลเดอร์) เสิร์ฟที่ /__x/
const PHOTOS = ['chalk', 'math', 'sheet', 'notes', 'desk', 'sticky', 'board', 'class', 'hands'];
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const NOW = new Date('2026-12-14T09:40:00Z');
const ymd = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
// ใกล้เคียงข้อมูลจริงของผู้ใช้: งานพิมพ์ที่เลยกำหนดหลายชิ้น + งานรูป + ส่งแล้ว
const TASKS = [
  { title: 'สอบย่อยไฟฟ้า', subject_name: 'ฟิสิกส์', due: -22, type: 'exam', text: 'ห้อง 412 · บทที่ 2–3' },
  { title: 'ใบงานลำดับเลขคณิต', subject_name: 'คณิตศาสตร์', due: -21 },
  { title: 'สรุปเรื่องขุนช้างขุนแผน 1 หน้า', subject_name: 'ภาษาไทย', due: -17 },
  { title: 'แบบฝึกหัด 4.3 ข้อ 1–15', subject_name: 'ฟิสิกส์', due: 0, due_time: '08:00', photo: 'chalk' },
  { title: 'ใบงานที่ 7 สมการ', subject_name: 'คณิตศาสตร์', due: 1, photo: 'math' },
  { title: 'Unit 5 Workbook หน้า 42–45', subject_name: 'ภาษาอังกฤษ', due: 2, photo: 'sheet' },
  { title: 'สรุปบทที่ 3 ระบบนิเวศ', subject_name: 'ชีววิทยา', due: 3, photo: 'notes' },
  { title: 'ท่องกลอน 10 บท', subject_name: 'ภาษาไทย', due: 5 },
  { title: 'แผนที่ทวีปเอเชีย', subject_name: 'สังคมศึกษา', due: 8, photo: 'desk' },
  { title: 'โครงงานวิทย์ กลุ่ม 3', subject_name: 'ชีววิทยา', due: null, photo: 'sticky' },
  { title: 'แบบฝึกหัด 3.1', subject_name: 'ฟิสิกส์', due: -3, done: true, photo: 'board' },
  { title: 'Unit 4 Vocabulary', subject_name: 'ภาษาอังกฤษ', due: -2, done: true },
];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.clock.install({ time: NOW }); await ctx.clock.resume();
  await ctx.addInitScript(([a, d]) => { try { if (a) localStorage.setItem('sabaii.klart', a); if (d) localStorage.setItem('sabaii.kldark', d); } catch {} }, [ART, process.env.DARK || '']);
  await ctx.addInitScript(v => { try { if (v) localStorage.setItem('sabaii.klv', v); } catch {} }, process.env.KLV || '');
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    const u = decodeURIComponent(new URL(r.request().url()).pathname);
    if (u.startsWith('/__x/')) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync(path.join(XDIR, u.slice(5))) });
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => ws.onMessage(() => {}));
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const body = p === '/rest/v1/rpc/sync_push' ? 0 : p.startsWith('/rest/v1/') ? [] : {};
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
      if (t.photo) { const blob = await (await fetch(t.photo.includes('/') ? t.photo : `/assets/landing/photos/${t.photo}.jpg`)).blob(); await st.addAttachment(saved.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' }); }
      if (t.text) await st.addAttachment(saved.id, { kind: 'text', text: t.text });
      if (t.done) await st.patchTask(saved.id, { status: 'done', completed_at: new Date(Date.now() - 86400e3 * 2).toISOString() });
    }
  }, [ALLPHOTO ? TASKS.map((t, i) => ({ ...t, photo: i < PHOTOS.length ? PHOTOS[i] : `/__x/p${[4, 5, 1][i - PHOTOS.length]}.jpg` })) : TASKS, TASKS.map(t => t.due == null ? null : ymd(t.due))]);
  await wait(400);
  const shot = async name => { await page.evaluate(() => document.querySelectorAll('#toast').forEach(e => e.classList.remove('show'))); await wait(400); await page.screenshot({ path: path.join(OUT, PRE + name + '.png') }); console.log('shot', name); };
  const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await wait(1200); };
  const scroll = async y => { await page.evaluate(y => { const p = document.querySelector('#page'); if (p) p.scrollTop = y; }, y); await wait(600); };
  await go('#/tasks'); await shot('klang-1'); await scroll(700); await shot('klang-2');
  await go('#/me'); await scroll(0); await shot('me-1'); await scroll(700); await shot('me-2');
  await browser.close();
})();
