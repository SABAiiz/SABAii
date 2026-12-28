// ถ่ายหน้าจอแอปจริงให้หนังเปิดตัว → build/app/*.jpg + build/shots.json
//   node clips/006-film/capture.cjs   (ข้อมูลตัวอย่างชุดเดียวกับ scripts/play-shots.cjs)
// บัญชีปลอม + Supabase ปลอม (tests/fake-login.cjs) · ข้อมูลตัวอย่างทั้งหมด ไม่แตะข้อมูลจริง ไม่มีชื่อ/หน้าคนจริง
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { execFileSync } = require('child_process');
const { SESSION } = require('../../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'build/app');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const W = 390, H = 844, DPR = 3;
const NOW = new Date(process.env.CLIP_NOW || '2026-12-07T09:40:00Z'); // จ. 7 ธ.ค. 69 16:40 เวลาไทย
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
  room: { id: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c', name: 'ม.4/2', code: 'K4M21X', head: ME, is_head: true, my_role: 'head', muted_until: null, theme: { photo: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c/class.jpg' } },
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
    case 'room_mine': return [{ id: '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c', name: 'ม.4/2', code: 'K4M21X', members: 6, head: true, kind: 'class', fresh: 0, theme: VIEW.room.theme }];
    case 'room_view': return VIEW;
    case 'room_card_vote': { const c = VIEW.cards.find(c => c.id === 'c0'); c.yes = ['f2', ME]; c.my_vote = 'yes'; c.state = 'live'; return 'live'; } // ครบสองคน = ขึ้นให้ทั้งห้อง
    case 'room_chat_unread': return { '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c': { n: 2, at: 1 } };
    case 'room_chat_channels': return CH.map(c => ({ ...c, card: null, ask: null, unread: c.id === 'ch-gen' ? 2 : 0, mention: c.id === 'ch-gen' ? 1 : 0,
      last: (m => m && { by: m.by, body: m.body, photo: false, at: m.at })(MSG.filter(m => m.ch === c.id).at(-1)) }));
    case 'room_chat_list': return MSG;
    default: return null;
  }
}

// ── งานของฉัน (รูป = ภาพจาก Unsplash ในหน้าแนะนำ ไม่มีหน้าคน)
const TASKS = [
  { title: 'แบบฝึกหัด 4.3 ข้อ 1–15', subject_name: 'ฟิสิกส์', due: 0, due_time: '08:00', photo: 'chalk' },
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
    if (p.includes('/rpc/sync_page_')) return route.fulfill({ status: 503, headers: cors, body: '{}' }); // ตัวจำลองไม่มีสมุดบนเซิร์ฟเวอร์: ตอบว่าติดต่อไม่ได้ แอปเก็บในเครื่องต่อ (ตอบว่าง = แอปนึกว่าเส้นถูกลบจากอีกเครื่อง)
    const body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : p.startsWith('/rest/v1/rpc/') ? [] : p.startsWith('/rest/v1/') ? [] : {};
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
}


const SENTENCE = 'ฟิสิกส์แบบฝึกหัด 4.3 ส่งพรุ่งนี้ อังกฤษท่องศัพท์ 20 คำส่งศุกร์ คณิตสอบย่อยบท 3 วันจันทร์';
(async () => {
  const y4m = path.join(OUT, '../cam.y4m');
  if (!fs.existsSync(y4m)) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', path.join(ROOT, 'assets/landing/photos/chalk.jpg'), '-vf', 'scale=1280:960:force_original_aspect_ratio=increase,crop=1280:960,format=yuv420p', '-t', '2', '-r', '10', y4m]);
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
  const shots = {};
  const open = async (theme, seed, v = {}) => {
    const ctx = await browser.newContext({ viewport: { width: v.w || W, height: v.h || H }, deviceScaleFactor: v.dpr || DPR, hasTouch: !v.w, isMobile: !v.w || !!v.m, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.clock.install({ time: NOW }); await ctx.clock.resume();
    await ctx.addInitScript(([s, t]) => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1'); localStorage.setItem('sabaii.theme', t); } catch {} }, [JSON.stringify(SESSION), theme]);
    await ctx.addInitScript(() => new MutationObserver(() => document.getElementById('tour-skip')?.click()).observe(document, { childList: true, subtree: true })); // หน้าสอนใช้ครั้งแรก (0.99.77)
    await serve(ctx);
    const page = await ctx.newPage(); page.on('pageerror', e => console.error('pageerror', e.message));
    await page.goto('https://sabaii.test/#/home'); await page.waitForFunction(() => window.__sabaii?.state); await wait(800);
    if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(500); }
    await page.addStyleTag({ content: '#toast{display:none!important} textarea{resize:none!important}' });
    await page.evaluate(t => { window.__sabaii.setPref('display_name', 'มินนี่'); }, theme);
    if (seed) await page.evaluate(async ([tasks, days]) => {
      const st = window.__sabaii;
      for (const [i, t] of tasks.entries()) {
        const [saved] = await st.addTasks([{ title: t.title, subject_name: t.subject_name, type: t.type || 'homework', due_date: days[i], due_time: t.due_time || null, source: t.photo ? 'photo' : 'text', draft_key: 'demo-' + i }]);
        if (t.photo) { const blob = await (await fetch(`/assets/landing/photos/${t.photo}.jpg`)).blob(); await st.addAttachment(saved.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' }); }
        if (t.done) await st.patchTask(saved.id, { status: 'done', done_at: new Date().toISOString() });
      }
    }, [TASKS, TASKS.map(t => ymd(t.due))]);
    await wait(600);
    const box = s => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }), s);
    const shot = async (name, x = {}) => { await wait(350); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 94 }); shots[name] = x; console.log('shot', name); };
    const go = async (hash, sel) => { await page.evaluate(h => { location.hash = h; }, hash); if (sel) await page.waitForSelector(sel); await wait(1000); };
    const esc = async () => { await page.keyboard.press('Escape'); await wait(500); if (await page.locator('.modal').count()) { await page.getByRole('button', { name: /ทิ้ง|ไม่บันทึก|ออก/ }).first().click().catch(() => {}); await wait(400); } };
    return { page, shot, go, esc, box, ctx };
  };
  // ติดตั้งตัวคัดลอกชิ้นส่วนจริงของแอป (HTML + สไตล์ที่คำนวณแล้ว · รูปในเครื่องฝังมาด้วย)
  const installPart = page => page.evaluate(() => { window.__part = async (el, drop = '') => {
      const fr = document.createElement('iframe'); document.body.append(fr); const D = fr.contentDocument, base = {};
      const def = t => base[t] ||= (() => { const e = D.createElementNS(t === 'svg' || t === 'path' || t === 'circle' || t === 'rect' ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', t); D.body.append(e); const c = fr.contentWindow.getComputedStyle(e), o = {}; for (const k of c) o[k] = c.getPropertyValue(k); return o; })();
      const skip = /^(-webkit-locale|transition|animation|will-change|cursor|inline-size|block-size|perspective-origin|transform-origin|min-|max-|inset|user-select|touch-action|scroll|overscroll|content-vis|view-|caret|outline)/;
      const inh = new Set(['line-height', 'font-size', 'font-weight', 'color', 'white-space', 'white-space-collapse', 'text-wrap-mode', 'text-align', 'letter-spacing', 'text-decoration-line']); // ค่าที่สืบทอดจากแม่: ต้องเขียนเสมอ ไม่งั้นป้ายเล็กเหลื่อม
      const sty = (cs, t) => { const d = def(t); let o = ''; for (const k of cs) { const v = cs.getPropertyValue(k); if ((v !== d[k] || inh.has(k)) && !skip.test(k)) o += `${k}:${v};`; } return o; };
      const go = e => { if (e.nodeType === 3) return document.createTextNode(e.data); if (e.nodeType !== 1 || (drop && e.matches(drop))) return null; const cs = getComputedStyle(e); if (cs.display === 'none') return null;
        const c = e.cloneNode(false); c.removeAttribute('id'); c.removeAttribute('onclick'); c.setAttribute('style', sty(cs, e.localName)); c.dataset.c = e.getAttribute('class') || ''; c.removeAttribute('class');
        const ps = w => { const q = getComputedStyle(e, w); if (!q.content || q.content === 'none' || q.content === 'normal' || q.display === 'none') return; const s = document.createElement('span'); s.setAttribute('style', sty(q, 'span')); s.textContent = q.content.replace(/^"|"$/g, ''); return s; };
        const a = ps('::before'); if (a) c.append(a); if (e.localName === 'textarea') { c.textContent = e.value; return c; } for (const k of e.childNodes) { const x = go(k); if (x) c.append(x); } const z = ps('::after'); if (z) c.append(z); return c; };
      const r = el.getBoundingClientRect(), html0 = go(el).outerHTML; fr.remove(); let html = html0;
      for (const u of new Set(html0.match(/blob:[^"')&\s]+/g) || [])) { const b = await (await fetch(u)).blob(); html = html.split(u).join(await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); })); }
      return { w: r.width, h: r.height, x: r.x, y: r.y, html }; }; });
  const MORE = process.argv.includes('--more');
  if (!MORE && !/--(parts|notes|run)/.test(process.argv.join())) fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });

  // 1 · พิมพ์ประโยคเดียว → แยกเป็นงาน → บันทึก (บัญชีว่าง ให้เห็นงานขึ้นรายการ)
  const typing = async () => { const { page, box, ctx } = await open('light', false); let n = 0; const seq = [];
    const snap = async (kind, len) => { const f = 'type' + String(n++).padStart(2, '0'); await page.screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 94 }); seq.push({ f, kind, n: len, rows: await box('.qmain'), input: (await box('#add-text'))[0], save: (await box('.btn.primary')).pop() }); };
    await snap('home0');
    await page.locator('button', { hasText: 'เพิ่มงานใหม่' }).first().click(); await wait(900); await snap('open', 0);
    const g = [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(SENTENCE)].map(x => x.segment);
    for (let i = 0; i < g.length; i += 2) { await page.keyboard.type(g.slice(i, i + 2).join('')); await wait(160); await snap('type', Math.min(g.length, i + 2)); }
    await wait(700); await snap('typed', g.length);
    await page.locator('.btn.primary', { hasText: 'บันทึก' }).click(); await wait(1500); await snap('home1');
    shots.type = seq; console.log('type', seq.length, 'rows', seq.at(-2).rows.length); await ctx.close(); };

  // 2 · หน้าต่าง ๆ ทั้งธีมสว่างและมืด
  const pages = async theme => {
    const { page, shot, go, esc, box, ctx } = await open(theme, true), k = theme === 'dark' ? 'd-' : '';
    const top = async y => { await page.evaluate(y => { document.querySelector('#page').scrollTop = y; }, y); await wait(400); };
    await go('#/home'); await shot(k + 'home', { tiles: await box('.tile') });
    await go('#/tasks'); await shot(k + 'klang'); await top(620); await shot(k + 'klang2');
    const id = p => page.evaluate(p => window.__sabaii.state.tasks.find(t => t.title.startsWith(p)).id, p);
    for (const [n, p] of [['note1', 'แบบฝึกหัด 4.3'], ['note2', 'ใบงานที่ 7'], ['note3', 'สรุปบทที่ 3']]) { await page.evaluate(i => window.__ui.openNotes(i), await id(p)); await wait(1200); await shot(k + n); }
    await page.evaluate(async i => { await window.__sabaii.patchTask(i, { status: 'doing', started_at: new Date(Date.now() - 9 * 60e3).toISOString() }); }, await id('ใบงานที่ 7')); await page.evaluate(i => window.__ui.openNotes(i), await id('ใบงานที่ 7')); await wait(1200); await shot(k + 'doing');
    await page.evaluate(async i => { await window.__sabaii.patchTask(i, { status: 'todo', started_at: null }); }, await id('ใบงานที่ 7'));
    await go('#/tasks'); await go('#/task/' + await id('ใบงานที่ 7')); await top(0); await shot(k + 'task');
    await go('#/room', '.rm-cards'); await top(0); await shot(k + 'room'); await top(420); await shot(k + 'room2'); await top(0);
    await page.click('#ch-open'); await page.waitForSelector('#chat.show .ch-msg'); await wait(1000); await shot(k + 'chat', { msgs: await box('#chat .ch-msg') }); await esc();
    await go('#/me'); await top(0); await shot(k + 'me'); await top(600); await shot(k + 'me2'); await top(0);
    if (theme === 'light') {
      await go('#/home'); await page.evaluate(() => window.__sabaii.setPref('listen_mode', 'teacher'));
      await page.evaluate(() => { const Fake = class { start() { if (window.__srDone) return; window.__srDone = true; const text = 'โอเค การบ้านนะ แบบฝึกหัด 4.3 ข้อ 1 ถึง 15 ไม่ต้องทำข้อ 9 นะ ส่งวันศุกร์ก่อนแปดโมง แล้วก็อาทิตย์หน้าสอบย่อยบทที่ 4 วันอังคาร ออกเรื่องโพรเจกไทล์กับวงกลม'; setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal: true })] }), 60); } stop() { setTimeout(() => this.onend?.(), 10); } abort() { setTimeout(() => this.onend?.(), 10); } };
        for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, k, { value: Fake, configurable: true, writable: true }); });
      await page.locator('.tile', { hasText: 'พูด' }).click(); await wait(1300); await shot('listen'); await esc();
      await page.evaluate(() => { location.hash = '#/add/camera'; location.reload(); }); await page.waitForFunction(() => window.__sabaii?.state); await page.waitForSelector('#cam-shut:not([disabled])', { timeout: 8000 }).catch(() => {}); await wait(1500); await shot('camera');
      await page.click('#cam-shut').catch(() => {}); await wait(1200); await page.fill('#add-text', 'ฟิสิกส์ แบบฝึก 4.1 ส่งศุกร์').catch(() => {}); await page.locator('#add-text').blur().catch(() => {}); await wait(500); await shot('camera2');
    }
    await ctx.close();
  };

  // 3 · --more: หน้าที่หนัง 007 ใช้เพิ่ม (ปฏิทิน · การเตือน · QR · สมุดเขียน) ไม่ลบภาพเดิม
  const more = async () => {
    const step = async (n, f) => { try { await f(); } catch (e) { console.error('ข้าม', n, e.message.split('\n')[0]); } };
    const one = async f => { const o = await open('light', true); await f(o); await o.ctx.close(); };
    await Promise.all([
      one(async ({ page, shot, go }) => {
        await step('cal', async () => { await go('#/home'); await page.locator('button:visible', { hasText: 'ทั้งหมด' }).first().click(); await wait(1200); await shot('cal'); });
      }),
      one(async ({ page, shot, go }) => {
        await step('notify', async () => {
          await page.addInitScript(() => { // เบราว์เซอร์ไม่มีจอตอบ "ไม่อนุญาต" เสมอ → จำลองผู้ใช้กดอนุญาต แบบเดียวกับ tests/notify.e2e.cjs
            const sub = { endpoint: 'https://push.example/dev1', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'P', auth: 'A' } }; }, unsubscribe: async () => true };
            Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); Notification.requestPermission = async () => 'granted';
            if (!window.PushManager) window.PushManager = function PushManager() {};
            if (navigator.serviceWorker) Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve({ pushManager: { getSubscription: async () => sub, subscribe: async () => sub } }) });
            localStorage.setItem('sabaii-push', '1'); });
          await page.reload(); await page.waitForFunction(() => window.__sabaii?.state); await wait(900);
          await go('#/me/set'); await page.locator('.list-btn', { hasText: 'การแจ้งเตือน' }).click({ timeout: 4000 }); await wait(1000); await shot('notify'); });
        await step('people', async () => { await page.keyboard.press('Escape'); await go('#/room', '.rm-cards'); await page.getByText('คน', { exact: true }).first().click({ timeout: 4000 }); await wait(900); await shot('people'); });
        await step('qr', async () => { await page.locator('.sy-inv').click({ timeout: 4000 }).catch(() => page.locator('[aria-label*="QR ชวนเพื่อน"]').first().click({ timeout: 4000 })); await wait(1500); await shot('qr'); });
      }),
      one(async ({ page, shot, go }) => step('book', async () => {
        await go('#/notebook'); await shot('notebook'); await page.locator('.nb-add').first().click({ timeout: 4000 }); await wait(400); await page.locator('.nb-seg button', { hasText: 'วิชาใหม่' }).click({ timeout: 4000 }).catch(() => {}); await page.locator('.modal input[type=text], .modal input:not([type])').first().fill('ฟิสิกส์', { timeout: 4000 }); await wait(300);
        await page.locator('.nb-firsts button', { hasText: 'เริ่มเขียนเลย' }).click({ timeout: 4000 }).catch(() => {}); await page.locator('.mfoot .btn.primary').click({ timeout: 4000 }); await page.waitForSelector('.sk-stage', { timeout: 6000 }); await wait(900);
        const b = await page.locator('.sk-stage').boundingBox(), P = (x, y) => [b.x + b.width * x, b.y + b.height * y];
        const draw = async pts => { await page.mouse.move(...P(...pts[0])); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(...P(...p), { steps: 3 }); await page.mouse.up(); await wait(60); };
        const arc = (cx, cy, rx, ry, a, z) => Array.from({ length: 22 }, (_, i) => { const t = a + (z - a) * i / 21; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
        await page.locator('.sk-tool[data-tool="text"]').click(); await page.locator('.sk-sizes button').nth(2).click(); await page.mouse.click(...P(.14, .14)); await wait(150); await page.keyboard.type('โพรเจกไทล์');
        await page.locator('.sk-tool[data-tool="pen"]').click(); await wait(100);
        await draw([[.14, .62], [.88, .62]]); await draw([[.16, .3], [.16, .64]]);
        await page.locator('.sk-colors button').nth(2).click(); await draw(arc(.48, .62, .32, .24, Math.PI, Math.PI * 2));
        await page.locator('.sk-colors button').nth(3).click(); await draw([[.16, .62], [.26, .5]]); await draw([[.26, .5], [.215, .51]]); await draw([[.26, .5], [.255, .535]]); await draw([[.48, .38], [.6, .38]]); await draw([[.6, .38], [.57, .365]]); await draw([[.6, .38], [.57, .395]]);
        await page.locator('.sk-tool[data-tool="hl"]').click(); await draw([[.13, .17], [.6, .17]]);
        await page.locator('.sk-tool[data-tool="pen"]').click(); await wait(700); await shot('sketch');
      })),
    ]);
  };

  const ri = process.argv.indexOf('--run'); // --run <ไฟล์.cjs>: สคริปต์ถ่ายของคลิปอื่น ใช้แอปจำลองชุดเดียวกัน
  if (ri > 0) { await require(path.resolve(process.argv[ri + 1]))({ open, wait, installPart, TASKS, arg: process.argv.slice(ri + 2) }); await browser.close(); return; }

  // 4 · --parts <ไฟล์>: ดึงชิ้นส่วนแอปตัวจริง (HTML + สไตล์ที่คำนวณแล้ว) ไปขยับในคลิป ซูมเท่าไรก็คม
  const pi = process.argv.indexOf('--parts');
  if (pi > 0) {
    const { page } = await open('light', false), P = {};
    await installPart(page);
    const part = async (k, loc, drop) => { P[k] = await loc.evaluate((e, d) => window.__part(e, d), drop); console.log('ชิ้น', k, P[k].w, P[k].h, P[k].html.length); };
    await part('add', page.locator('button', { hasText: 'เพิ่มงานใหม่' }).first()); await part('mic', page.locator('.tile', { hasText: 'พูด' }).first());
    await page.locator('button', { hasText: 'เพิ่มงานใหม่' }).first().click(); await wait(900);
    const field = page.locator('#add-text').locator('xpath=..'); await part('field0', field);
    const lines = ['ฟิสิกส์ แบบฝึกหัด 4.3 ส่งพรุ่งนี้', 'อังกฤษ ท่องศัพท์ 20 คำ ส่งศุกร์', 'คณิต สอบย่อยบท 3 วันจันทร์'];
    for (const [i, l] of lines.entries()) { if (i) await page.keyboard.press('Enter'); await page.keyboard.type(l); await wait(400); await part('field' + (i + 1), field); }
    await wait(700); await page.screenshot({ path: path.join(OUT, '../parts-sheet.png') }); await part('save', page.locator('.btn.primary', { hasText: 'บันทึก' }));
    await page.locator('.btn.primary', { hasText: 'บันทึก' }).click(); await wait(1500); await page.screenshot({ path: path.join(OUT, '../parts-home.png') });
    for (let i = 0; i < 3; i++) await part('row' + (i + 1), page.locator('.trow').nth(i));
    fs.writeFileSync(process.argv[pi + 1], JSON.stringify(P)); await browser.close(); return;
  }

  // 5 · --notes <โฟลเดอร์> <light|dark> <ท่า>: ลากนิ้วจริงในแอป ถ่ายทุกเฟรมตามจังหวะ 60fps (pull ดึงหน้าหลักลง · swipe1/2 ปัดเปลี่ยนงาน · up ลากรายละเอียดขึ้น)
  const ni = process.argv.indexOf('--notes');
  if (ni > 0) {
    const PH = '../../../clips/008-launch/build/ph/';
    TASKS.splice(0, TASKS.length, { title: 'แบบฝึกหัด 4.3', subject_name: 'ฟิสิกส์', due: 1, photo: PH + 'phy' }, { title: 'ท่องศัพท์ 20 คำ', subject_name: 'อังกฤษ', due: 4, photo: PH + 'eng' }, { title: 'สอบย่อยบท 3', subject_name: 'คณิตศาสตร์', type: 'exam', due: 7, photo: PH + 'mat' });
    const dir = process.argv[ni + 1], act = process.argv[ni + 3], { page, ctx, go } = await open(process.argv[ni + 2], true); fs.mkdirSync(dir, { recursive: true });
    const cdp = await ctx.newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    let k = 0; const snap = async () => page.screenshot({ path: path.join(dir, act + String(k++).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    const ease = p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2, top = () => page.evaluate(() => Math.round(document.querySelector('#sheet').getBoundingClientRect().top));
    const drag = async (y0, y1, n, film) => { if (film) await snap(); await touch('touchStart', 195, y0); await touch('touchMove', 195, y0 + Math.sign(y1 - y0) * 7); for (let i = 1; i <= n; i++) { await touch('touchMove', 195, y0 + (y1 - y0) * ease(i / n)); await wait(film ? 40 : 16); if (film) await snap(); } await touch('touchEnd'); await wait(900); if (film) await snap(); };
    await go('#/home'); if (act === 'pull') { await page.evaluate(() => { const e = [...document.querySelectorAll('.tile')].find(x => x.textContent.includes('พิมพ์สั้น')); e.replaceWith(e.cloneNode(true)); }); await drag(14, 14 + 574, 44, true); }
    else {
      await drag(14, 14 + 582, 12); const to = n => page.evaluate(n => { const s = document.querySelector('#stage'); s.style.scrollSnapType = 'none'; s.scrollTop = n * innerHeight; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, n);
      const m = /swipe(\d)/.exec(act); if (m) { const a = +m[1] - 1; await to(a); await wait(1200); await snap(); for (let i = 1; i <= 32; i++) { await to(a + ease(i / 32)); await snap(); } await wait(1200); await snap(); }
      if (act === 'up') { await page.evaluate(() => { const s = document.querySelector('#stage'); s.style.scrollSnapType = 'none'; s.scrollTop = 2 * innerHeight; }); await wait(1300); const t = await top(); await drag(t + 64, 64, 44, true); }
      if (act === 'rest') { await snap(); const t = await top(); await drag(t + 64, 64, 14); await snap(); }
    }
    console.log(act, k, 'top', await top()); await browser.close(); return;
  }
  if (MORE) { await more(); await browser.close(); return; }
  await Promise.all([typing(), pages('light'), pages('dark')]);
  fs.writeFileSync(path.join(OUT, '../shots.json'), JSON.stringify(shots)); await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
