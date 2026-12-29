// ภาพหน้าจอสำหรับ Google Play (ขั้น 1: ถ่ายหน้าจอดิบจากแอปจริง)
//   node scripts/play-shots.cjs <โฟลเดอร์ภาพดิบ>
// บัญชีปลอม + Supabase ปลอม (tests/fake-login.cjs) · ข้อมูลตัวอย่างทั้งหมด ไม่แตะข้อมูลจริง ไม่มีชื่อ/หน้าคนจริง
// จอ 390×800 ที่ DPR 3 → ภาพ 1170×2400 แล้วไปจัดหน้าเป็น 1080×1920 ด้วย scripts/play-compose.py
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const { execFileSync } = require('child_process');
const { SESSION } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'play-'));
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const W = 390, H = 800, DPR = 3;
const NOW = new Date('2026-12-07T09:40:00Z'); // จ. 7 ธ.ค. 69 16:40 เวลาไทย
const ymd = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
const ago = m => new Date(NOW - m * 60e3).toISOString();
const ME = SESSION.user.id;

// ── ห้องตัวอย่าง (เหมือน scripts/room-styles.cjs) · หน้าเพื่อนเป็นภาพวาด ไม่ใช่คนจริง
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const P = [[ME, 'มินนี่', face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), 'head', 0], ['f1', 'มายด์', face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), 'mod', 2],
  ['f2', 'ต้น', face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), 'scribe', 5], ['f3', 'น้ำ', face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), 'member', 9],
  ['f4', 'ปั้น', face('#FFF4D6', '#2A1A10', '#E8B48C', '#E0A21B'), 'member', 300], ['f5', 'จ๋า', face('#FDE2EC', '#5A2E1A', '#F4C7A8', '#E86FA0'), 'member', 1500]];
const card = (id, title, subject, due, by, extra = {}) => ({ id, title, subject, due_date: due, created_at: ago(by === 'f1' ? 30 : 3000), mine: by === ME, by_id: by, by: P.find(p => p[0] === by)[1],
  state: 'live', source: null, yes: [], no: 0, my_vote: null, done: 0, doing: [], status: 'todo', ...extra });
const VIEW = {
  room: { id: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c', name: 'ม.4/2', code: 'K4M21X', head: ME, is_head: true, my_role: 'head', muted_until: null },
  members: P.map(([id, name, avatar, role, m]) => ({ id, name, avatar, username: null, me: id === ME, head: role === 'head', role, muted: false, seen: ago(m) })),
  cards: [
    card('c2', 'แบบฝึกหัด 3.2 ข้อ 1–10', 'ฟิสิกส์', ymd(1), 'f1', { done: 2, doing: ['f2', 'f3'], done_by: ['f5', 'f4'], photo: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c/chalk.jpg', tint: '#4D3A2D' }),
    card('c1', 'Unit 5 Workbook', 'อังกฤษ', ymd(3), 'f4', { done: 3, photo: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c/sheet.jpg', tint: '#333646' }),
    card('c3', 'สอบย่อยบทที่ 4', 'คณิต', ymd(4), 'f1', { created_at: ago(30) }),
    card('c0', 'ท่องกลอน 10 บท', 'ไทย', ymd(5), 'f3', { state: 'pending', source: 'board', yes: ['f2'], photo: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c/notes.jpg' }),
    card('c4', 'โครงงานวิทย์ กลุ่ม 3', 'ชีวะ', null, 'f2', { done: 1 }),
  ],
};

// ── แชทห้องตัวอย่าง (รูปแบบเดียวกับ tests/chat.e2e.cjs)
const CH = [{ id: 'ch-gen', name: 'ทั่วไป', locked: false, pos: 0 }, { id: 'ch-hw', name: 'การบ้าน', locked: false, pos: 1 }, { id: 'ch-ann', name: 'ประกาศ', locked: true, post_role: 'mod', pos: 2 }];
let seq = 0, at = NOW - 95 * 60e3;
const MSG = [];
const say = (by, body, x = {}) => { const m = { id: 'm' + (++seq), ch: 'ch-gen', by, body, photo: null, reply: null, mentions: [], at: new Date(at += 4 * 60e3).toISOString(), edited: false, deleted: false, q: false, best: null, reactions: [], ...x }; MSG.push(m); return m; };
say('f2', 'ใครทำแบบฝึกหัด 3.2 เสร็จแล้วบ้าง');
const q = say('f3', 'ข้อ 7 ต้องใช้สูตรไหนอะ งงมาก 😭', { q: true });
const a = say('f1', 'ใช้ v = u + at ก่อน แล้วค่อยแทนหา s นะ ดูตัวอย่างหน้า 58', { reactions: [{ e: '🙏', n: 3, me: true }, { e: '🔥', n: 2, me: false }] });
q.best = a.id;
say('f3', 'เข้าใจแล้ว ขอบคุณมาก!', { reply: { id: a.id, by: 'f1', body: a.body, photo: false } });
say('f2', '@มินนี่ ครูบอกเลื่อนส่งเป็นวันศุกร์ใช่ไหม', { mentions: [ME] });
say(ME, 'ใช่ ครูเพิ่งบอกในคาบ ส่งศุกร์ก่อน 8 โมง', { reactions: [{ e: '👍', n: 4, me: false }] });
function rpc(name) {
  switch (name) {
    case 'room_mine': return [{ id: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c', name: 'ม.4/2', code: 'K4M21X', members: 6, head: true, kind: 'class', fresh: 0 }];
    case 'room_view': return VIEW;
    case 'room_chat_unread': return { '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c': { n: 2, at: 1 } };
    case 'room_chat_channels': return CH.map(c => ({ ...c, card: null, ask: null, unread: c.id === 'ch-gen' ? 2 : 0, mention: c.id === 'ch-gen' ? 1 : 0,
      last: (m => m && { by: m.by, body: m.body, photo: false, at: m.at })(MSG.filter(m => m.ch === c.id).at(-1)) }));
    case 'room_chat_list': return MSG;
    default: return null;
  }
}

// ── งานของฉัน (รูป = ภาพจาก Unsplash ในหน้าแนะนำ ไม่มีหน้าคน)
const TASKS = [
  { title: 'แบบฝึกหัด 4.3 ข้อ 1–15', subject_name: 'ฟิสิกส์', due: 0, due_time: '20:00', photo: 'chalk' },
  { title: 'ใบงานที่ 7 สมการ', subject_name: 'คณิตศาสตร์', due: 1, photo: 'math' },
  { title: 'Unit 5 Workbook หน้า 42–45', subject_name: 'ภาษาอังกฤษ', due: 2, photo: 'sheet' },
  { title: 'สรุปบทที่ 3 ระบบนิเวศ', subject_name: 'ชีววิทยา', due: 3, photo: 'notes' },
  { title: 'สอบย่อยบทที่ 4', subject_name: 'คณิตศาสตร์', due: 4, type: 'exam' },
  { title: 'รายงานวรรณคดี ขุนช้างขุนแผน', subject_name: 'ภาษาไทย', due: 5, photo: 'study' },
  { title: 'ท่องกลอน 10 บท', subject_name: 'ภาษาไทย', due: 6 },
  { title: 'โครงงานวิทย์ กลุ่ม 3', subject_name: 'ชีววิทยา', due: 9, photo: 'sticky' },
  { title: 'แผนที่ทวีปเอเชีย', subject_name: 'สังคมศึกษา', due: 8, photo: 'desk' },
  { title: 'แบบฝึกหัด 3.1', subject_name: 'ฟิสิกส์', due: -2, done: true, photo: 'notes' },
];

async function serve(ctx) {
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
    const ph = p.match(/^\/storage\/v1\/object\/authenticated\/room-photos\/4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c\/(\w+)(?:\.s)?\.jpg$/);
    if (ph) return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: cors, body: fs.readFileSync(path.join(ROOT, 'assets/landing/photos', ph[1] + '.jpg')) });
    const r = p.match(/^\/rest\/v1\/rpc\/(\w+)$/), out = r && rpc(r[1]);
    if (out) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(out) });
    const body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : p.startsWith('/rest/v1/rpc/') ? [] : p.startsWith('/rest/v1/') ? [] : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
}

(async () => {
  // กล้องปลอม = วิดีโอรูปกระดาน (ให้โหมดถ่ายกระดานเห็นกระดานจริง ไม่ใช่ภาพทดสอบสีเขียว)
  const y4m = path.join(OUT, 'cam.y4m');
  if (!fs.existsSync(y4m)) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', path.join(ROOT, 'assets/landing/photos/chalk.jpg'),
    '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,format=yuv420p', '-t', '2', '-r', '10', y4m]);
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.clock.install({ time: NOW });
  await ctx.clock.resume();
  await ctx.addInitScript(s => { try {
    if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s);
    localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1');
  } catch {} }, JSON.stringify(SESSION));
  await serve(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('pageerror', e.message));
  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state); await wait(800);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(500); }
  await page.evaluate(() => window.__sabaii.setPref('display_name', 'มินนี่'));
  await page.evaluate(() => window.__sabaii.setPref('toured', true)); await wait(300);
  await page.evaluate(() => document.getElementById('tour')?.remove());

  // ใส่งานตัวอย่าง + รูป
  await page.evaluate(async ([tasks, days]) => {
    const st = window.__sabaii;
    for (const [i, t] of tasks.entries()) {
      const [saved] = await st.addTasks([{ title: t.title, subject_name: t.subject_name, type: t.type || 'homework', due_date: days[i], due_time: t.due_time || null, source: t.photo ? 'photo' : 'text', draft_key: 'demo-' + i }]);
      if (t.photo) {
        const blob = await (await fetch(`/assets/landing/photos/${t.photo}.jpg`)).blob();
        await st.addAttachment(saved.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' });
      }
      if (t.done) await st.patchTask(saved.id, { status: 'done', done_at: new Date().toISOString() });
    }
  }, [TASKS, TASKS.map(t => ymd(t.due))]);
  await wait(400);

  const clean = () => page.evaluate(() => document.querySelectorAll('#toast').forEach(e => e.classList.remove('show')));
  const shot = async (name, opts = {}) => { if (ONLY && !ONLY.includes(name)) return; await clean(); await wait(350); await page.screenshot({ path: path.join(OUT, name + '.png'), ...opts }); console.log('shot', name); };
  const go = async (hash, sel) => { await page.evaluate(h => { location.hash = h; }, hash); if (sel) await page.waitForSelector(sel); await wait(900); };
  const esc = async () => { await page.keyboard.press('Escape'); await wait(500); };

  // หน้าโน้ต สมุด การ์ดแชร์ · รันแค่ชุดนี้: node scripts/play-shots.cjs <out> notes
  if (!ONLY || ONLY.includes('notes')) await require('./play-notes.cjs')({ ctx, page, out: OUT, due: ymd(1) });
  if (ONLY && ONLY.join() === 'notes') return browser.close();

  await go('#/home');
  await page.waitForFunction(() => /ส่ง/.test([...document.querySelectorAll('.tile')].find(t => t.textContent.includes('พิมพ์สั้น'))?.textContent.replace(/พิมพ์.*/, '') || ''), null, { timeout: 9000 }).catch(() => {});
  await shot('home');
  await go('#/tasks'); await shot('klang');
  await page.evaluate(() => { const p = document.querySelector('#page'); const t = [...p.querySelectorAll('h1,h2,h3,b,strong')].find(e => e.textContent.trim() === 'ของที่จดไว้ทั้งหมด'); p.scrollTop += (t ? t.getBoundingClientRect().top : 900) - 24; }); await wait(1200); await shot('klang-2');

  // หน้าโน้ตของงานที่มีรูป
  const tid = await page.evaluate(() => window.__sabaii.state.tasks.find(t => t.title.startsWith('แบบฝึกหัด 4.3')).id);
  await go('#/task/' + tid); await shot('task');

  // พิมพ์งาน
  await go('#/home');
  await page.locator('.tile', { hasText: 'พิมพ์' }).click(); await wait(500);
  await page.fill('#add-text', 'รายงานไทย ส่งพฤหัสหน้า');
  await page.locator('#add-text').blur(); await wait(400);
  await shot('type');
  await esc(); if (await page.locator('.modal').count()) { await page.getByRole('button', { name: /ทิ้ง|ไม่บันทึก|ออก/ }).first().click().catch(() => {}); await wait(400); }

  // ฟังครู
  await page.evaluate(() => window.__sabaii.setPref('listen_mode', 'teacher'));
  await page.evaluate(() => {
    const Fake = class {
      start() {
        if (window.__srDone) return; window.__srDone = true;
        const text = 'โอเค การบ้านนะ แบบฝึกหัด 4.3 ข้อ 1 ถึง 15 ไม่ต้องทำข้อ 9 นะ ส่งวันศุกร์ก่อนแปดโมง แล้วก็อาทิตย์หน้าสอบย่อยบทที่ 4 วันอังคาร ออกเรื่องโพรเจกไทล์กับวงกลม';
        setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal: true })] }), 60);
      }
      stop() { setTimeout(() => this.onend?.(), 10); }
      abort() { setTimeout(() => this.onend?.(), 10); }
    };
    for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, k, { value: Fake, configurable: true, writable: true });
  });
  await page.locator('.tile', { hasText: 'พูด' }).click(); await wait(1200);
  await shot('listen');
  await esc(); if (await page.locator('.modal').count()) { await page.getByRole('button', { name: /ทิ้ง|ไม่บันทึก|ออก/ }).first().click().catch(() => {}); await wait(400); }

  // กล้องในแอป (ปุ่มลัด ถ่ายกระดาน)
  await page.evaluate(() => { location.hash = '#/add/camera'; location.reload(); });
  await page.waitForFunction(() => window.__sabaii?.state); await page.waitForSelector('#cam-shut:not([disabled])', { timeout: 8000 }).catch(() => {}); await wait(1500);
  await shot('camera');
  await esc(); if (await page.locator('.modal').count()) { await page.getByRole('button', { name: /ทิ้ง|ไม่บันทึก|ออก/ }).first().click().catch(() => {}); await wait(400); }

  // ห้อง
  await go('#/room', '.rm-cards');
  await page.evaluate(() => { document.querySelector('#page').scrollTop = 0; }); await wait(3500); await shot('room');
  await page.evaluate(() => { document.querySelector('#page').scrollTop = 420; }); await wait(1500); await shot('room-2');

  await page.evaluate(() => { document.querySelector('#page').scrollTop = 0; }); await wait(300);
  await page.click('#ch-open'); await page.waitForSelector('#chat.show .ch-msg'); await wait(900);
  await page.evaluate(() => { const l = document.querySelector('#chat .ch-list, #chat [class*=list]'); if (l) l.scrollTop = 1e6; }); await wait(300);
  await shot('chat');
  await esc();

  await go('#/me'); await shot('me');
  await browser.close();
  console.log('out', OUT);
})();
