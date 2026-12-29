// ภาพทุกใบของหน้าแนะนำที่มาจากแอป: ถ่ายจากแอปรุ่นปัจจุบัน แล้วเขียนทับที่ใช้อยู่
//   node scripts/landing-shots.cjs [ชื่อภาพ,...]  → src/landing/shots/*.webp + work-photos/biology-sheet.webp + share-card.jpg
//   SHOTS_OUT=study/shots node scripts/landing-shots.cjs home,listen,timer,library,notebook,room = ภาพของแบบสอบถาม /study/
// แอปเปลี่ยนหน้าตาเมื่อไหร่ รันไฟล์นี้ซ้ำ แล้วดูข้อความใน landing.html ว่ายังตรงกับแอป
// บัญชีปลอม + Supabase ปลอม (tests/fake-login.cjs) · ข้อมูลตัวอย่างทั้งหมด ไม่แตะข้อมูลจริง
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, process.env.SHOTS_OUT || 'src/landing/shots'), PHOTOS = path.join(ROOT, 'src/landing/work-photos');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const ONLY = process.argv[2]?.split(',') || null, want = (...n) => !ONLY || n.some(x => ONLY.includes(x));
const DPR = 3, WIDE = process.env.SHOTS_OUT ? 624 : 936; // หน้าแนะนำใช้ภาพกว้าง 936 (คมบนจอ 3x) · /study/ ใช้ 624
const wait = ms => new Promise(r => setTimeout(r, ms));
const NOW = new Date('2026-12-07T09:40:00Z'); // จันทร์ 7 ธ.ค. 69 16:40 เวลาไทย (ตรงกับปฏิทินตัวอย่างใน landing.html)
const ymd = n => new Date(+NOW + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
const ago = m => new Date(NOW - m * 60e3).toISOString();
const ME = SESSION.user.id, ROOM = '4f2a9c1e-7b3d-4e8a-9c21-5d6e7f8a9b0c';

// งานชุดเดียวกับการ์ดบนหน้าแนะนำ
const TASKS = [
  { title: 'สรุปบทที่ 2', subject_name: 'ชีววิทยา', due: 1, due_time: '20:00', photo: 'sheet', text: 'ยกตัวอย่างการแพร่และออสโมซิสอย่างละ 1 กรณี' },
  { title: 'แบบฝึกหัดบทที่ 3', subject_name: 'คณิตศาสตร์', due: 2, photo: 'assets/landing/photos/sheet.jpg' },
  { title: 'แบบฝึกหัด 4.3', subject_name: 'ฟิสิกส์', due: 4, photo: 'assets/landing/photos/chalk.jpg' },
  { title: 'สอบย่อยบทที่ 4', subject_name: 'คณิตศาสตร์', due: 3, type: 'exam', photo: 'assets/landing/photos/math.jpg' },
  { title: 'ส่งรายงานวิชาสังคม', subject_name: 'สังคมศึกษา', due: 7, photo: 'assets/landing/photos/study.jpg' },
  { title: 'ท่องศัพท์ Unit 5', subject_name: 'ภาษาอังกฤษ', due: 8, photo: 'assets/landing/photos/sticky.jpg' },
  { title: 'สรุปบทอ่าน', subject_name: 'ภาษาไทย', due: 9, photo: 'assets/landing/photos/notes.jpg' },
];
const face = (bg, hair, skin, shirt) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${bg}"/><path d="M4 42c1-9 7.5-13 16-13s15 4 16 13z" fill="${shirt}"/><rect x="17" y="22" width="6" height="8" rx="3" fill="${skin}"/><circle cx="20" cy="17.5" r="8" fill="${skin}"/><path d="M10.8 23V16.5c0-6 4-9.8 9.2-9.8s9.2 3.8 9.2 9.8V23c-1 .6-2.2.6-3 0v-6c-1.6-2.8-3.8-4-6.2-4s-4.6 1.2-6.2 4v6c-.8.6-2 .6-3 0z" fill="${hair}"/></svg>`);
const P = [[ME, 'มินนี่', face('#DCEAFF', '#2B1B12', '#F2C9A5', '#0A6CF1'), 'head', 0], ['f1', 'มายด์', face('#FFE3D6', '#1E1410', '#EDB98F', '#F08A5D'), 'mod', 2],
  ['f2', 'ต้น', face('#E2F6EC', '#1A1A1A', '#D9A27A', '#1F8A5B'), 'scribe', 5], ['f3', 'น้ำ', face('#EEE8FF', '#3A2418', '#F5D0B0', '#8B7CF6'), 'member', 9]];
const card = (id, title, subject, due, by, x = {}) => ({ id, title, subject, due_date: due, created_at: ago(30), mine: by === ME, by_id: by, by: P.find(p => p[0] === by)[1],
  state: 'live', source: null, yes: [], no: 0, my_vote: null, done: 0, doing: [], status: 'todo', ...x });
const VIEW = {
  room: { id: ROOM, name: 'ม.4/2', code: 'K4M2PQ', head: ME, is_head: true, my_role: 'head', muted_until: null },
  members: P.map(([id, name, avatar, role, m]) => ({ id, name, avatar, username: null, me: id === ME, head: role === 'head', role, muted: false, seen: ago(m) })),
  cards: [card('c1', 'แบบฝึกหัด 4.3', 'ฟิสิกส์', ymd(4), 'f2', { done: 2, done_by: ['f1', 'f3'], photo: `${ROOM}/chalk.jpg`, tint: '#4D3A2D' }),
    card('c2', 'สอบย่อยบทที่ 4', 'คณิต', ymd(3), 'f1', { created_at: ago(90) }),
    card('c3', 'ท่องศัพท์ Unit 5', 'อังกฤษ', ymd(8), 'f3', { created_at: ago(200), photo: `${ROOM}/sticky.jpg` })],
};
// คำตอบใต้งานของห้อง: ถามการบ้าน แล้วเพื่อนตอบ
const MSG = [['f3', 'ข้อ 7 ต้องใช้สูตรไหนอะ งงมาก 😭', { q: true, best: 'm2' }], ['f1', 'ใช้ v = u + at ก่อน แล้วค่อยแทนหา s นะ ดูตัวอย่างหน้า 58', { reactions: [{ e: '🙏', n: 2, me: true }] }],
  ['f3', 'เข้าใจแล้ว ขอบคุณมาก!'], ['f2', 'ครูบอกเลื่อนส่งเป็นวันศุกร์ใช่ไหม'], [ME, 'ใช่ ครูเพิ่งบอกในคาบ ส่งศุกร์ก่อน 8 โมง', { reactions: [{ e: '👍', n: 3, me: false }] }]]
  .map(([by, body, x], i) => ({ id: 'm' + (i + 1), ch: 'ch-c1', by, body, photo: null, reply: null, mentions: [], at: ago(60 - i * 5), edited: false, deleted: false, q: false, best: null, reactions: [], ...x }));
const CHANNELS = [{ id: 'ch-c1', name: 'แบบฝึกหัด 4.3', locked: false, pos: 0, card: 'c1', ask: null, unread: 0, mention: 0, last: null }];
const RPC = { room_chat_channels: CHANNELS, room_chat_list: MSG, room_mine: [{ id: ROOM, name: 'ม.4/2', code: 'K4M2PQ', members: 4, head: true, kind: 'class', fresh: 0 }], room_view: VIEW, sync_push: 0, room_chat_unread: {} };

// ── ใบงานชีววิทยาที่ทำขึ้นเอง (วาดด้วยฟอนต์ของแอป ตัวเลขกับจุดไม่ขาดเป็นช่องสี่เหลี่ยม)
const dots = a => a.map(([x, y, r = 3.4, c = '#17706C']) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
const cell = (bg, inner, label) => `<figure><svg viewBox="0 0 150 128"><rect width="150" height="128" rx="12" fill="${bg}"/><path d="M75 14v78" stroke="#3E5F5C" stroke-width="2" stroke-dasharray="7 5"/>${inner}<path d="M50 108h46m-7-5l8 5-8 5" fill="none" stroke="#174B47" stroke-width="2.4"/></svg><figcaption>${label}</figcaption></figure>`;
const SHEET = `<div class="sheet"><em>ชีววิทยา บทที่ 2</em><h1>การลำเลียงสารผ่านเซลล์</h1><p>เปรียบเทียบการแพร่และออสโมซิส</p><div class="row">${
  cell('#DDEBF8', dots([[18, 26], [30, 42], [20, 58], [38, 24], [46, 52], [34, 72], [56, 34], [58, 70], [18, 82], [48, 86], [96, 36], [118, 62], [104, 82]]), 'การแพร่')}${
  cell('#E0F2E4', dots([[18, 26], [34, 34], [24, 52], [48, 26], [44, 48], [58, 62], [30, 72], [52, 82], [16, 84], [90, 78]].map(d => [...d, 2.6, '#3E8FD0'])) + dots([[96, 28, 6], [120, 40, 6], [102, 56, 6], [126, 68, 6], [110, 84, 6], [40, 60, 6]]), 'ออสโมซิส')}</div><p>สรุปก่อนสอบ: ยกตัวอย่างอย่างละ 1 กรณี</p></div>`;
const CSS = `*{margin:0;box-sizing:border-box}body{font-family:Anuphan;color:#123B36;background:transparent}
.sheet{width:440px;height:440px;padding:52px 48px 0;background:#F3FCFA repeating-linear-gradient(transparent 0 27px,#DCEFEB 27px 28px)}
.sheet em{display:inline-block;font:600 14px Anuphan;background:#CDECE3;color:#0D6B55;border-radius:8px;padding:4px 11px}.sheet h1{font:700 25px/1.3 Anuphan;margin-top:12px}
.sheet p{font:500 14.5px/1.5 Anuphan;margin-top:4px}.row{display:flex;gap:22px;margin:20px 0 18px}figure{flex:1}figure svg{display:block;width:100%}figcaption{text-align:center;font:600 15px Anuphan;margin-top:7px}
.share{width:1200px;height:630px;background:#E8F0FF;position:relative}.share>*{position:absolute;width:368px;height:423px;border-radius:26px;overflow:hidden;object-fit:cover;top:103px}
.share>.mid{left:416px;top:66px;background:#F3FCFA;box-shadow:0 24px 50px -26px rgba(11,27,77,.4)}.share .sheet{transform:scale(.8364);transform-origin:0 0;height:506px}`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DPR, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  let sheet = Buffer.alloc(0);
  await ctx.route('https://sabaii.test/**', r => {
    const p = decodeURIComponent(new URL(r.request().url()).pathname);
    if (p === '/sheet.jpg') return r.fulfill({ contentType: 'image/jpeg', body: sheet });
    if (p === '/blank') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="stylesheet" href="/src/styles/fonts.css"><body>' });
    let f = path.join(ROOT, p); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });

  // ภาพ PNG → webp/jpg ด้วย canvas ของเบราว์เซอร์ (ไม่ต้องติดตั้งตัวแปลงภาพ)
  const lab = await ctx.newPage(); await lab.goto('https://sabaii.test/blank'); await lab.addStyleTag({ content: CSS });
  const save = async (file, png, w, h, type = 'image/webp', q = .86) => {
    const b64 = await lab.evaluate(async ([src, w, h, type, q]) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode();
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(im, 0, 0, w, h);
      return c.toDataURL(type, q).split(',')[1];
    }, [png.toString('base64'), w, h, type, q]);
    const buf = Buffer.from(b64, 'base64'); if (file) { fs.writeFileSync(file, buf); console.log(path.relative(ROOT, file), buf.length); } return buf;
  };
  const draw = async (html, sel) => { await lab.evaluate(async h => { document.body.innerHTML = h; await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); }, html); await wait(300); return lab.locator(sel).screenshot(); };
  const png = await draw(SHEET, '.sheet');
  sheet = await save('', png, 880, 880, 'image/jpeg', .92);
  await save(path.join(PHOTOS, 'biology-sheet.webp'), png, 440, 440, 'image/webp', .9);
  await lab.setViewportSize({ width: 1200, height: 630 });
  await save(path.join(PHOTOS, 'share-card.jpg'), await draw(`<div class="share"><img src="/assets/landing/photos/chalk.jpg" style="left:60px"><img src="/assets/landing/photos/sheet.jpg" style="left:772px"><div class="mid">${SHEET}</div></div>`, '.share'), 1200, 630, 'image/jpeg', .86);

  await ctx.clock.install({ time: NOW }); await ctx.clock.resume();
  await ctx.addInitScript(s => { try { localStorage.setItem('sabaii-auth', localStorage.getItem('sabaii-auth') || s); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii-tour-done', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.routeWebSocket(/\/realtime\/v1\/websocket/, ws => ws.onMessage(raw => {
    const m = JSON.parse(raw); if (m.event !== 'phx_join') return;
    ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
    ws.send(JSON.stringify({ topic: m.topic, event: 'presence_state', payload: Object.fromEntries([ME, 'f1', 'f2'].map(k => [k, { metas: [{ phx_ref: 'x' }] }])) }));
  }));
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname, headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ headers });
    const ph = p.match(/\/room-photos\/[\w-]+\/(\w+)(?:\.s)?\.jpg$/);
    if (ph) return route.fulfill({ contentType: 'image/jpeg', headers, body: fs.readFileSync(path.join(ROOT, 'assets/landing/photos', ph[1] + '.jpg')) });
    const fn = p.match(/\/rpc\/(\w+)$/)?.[1];
    return route.fulfill({ contentType: 'application/json', headers, body: JSON.stringify(fn ? RPC[fn] ?? [] : p.startsWith('/rest/v1/') ? [] : {}) });
  });

  const page = await ctx.newPage(); page.on('pageerror', e => { console.error('pageerror', e.message); process.exitCode = 1; });
  await page.goto('https://sabaii.test/#/home'); await page.waitForFunction(() => window.__sabaii?.state); await wait(800);
  await page.evaluate(() => window.__sabaii.setPref('toured', true));
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(500); }
  await page.evaluate(async ([tasks, days]) => {
    const st = window.__sabaii; await st.setPref('display_name', 'มินนี่');
    for (const [i, t] of tasks.entries()) {
      const [saved] = await st.addTasks([{ title: t.title, subject_name: t.subject_name, type: t.type || 'homework', due_date: days[i], due_time: t.due_time || null, source: 'photo', draft_key: 'demo-' + i }]);
      const blob = await (await fetch(t.photo === 'sheet' ? '/sheet.jpg' : '/' + t.photo)).blob();
      await st.addAttachment(saved.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' });
      if (t.text) await st.addAttachment(saved.id, { kind: 'text', text: t.text });
    }
  }, [TASKS, TASKS.map(t => ymd(t.due))]);
  await wait(600);

  if (await page.locator('#tour').count()) { await page.locator('#tour').getByRole('button', { name: 'ข้าม' }).first().click(); await wait(700); }
  const shot = async name => { if (!want(name)) return; await page.evaluate(() => { document.querySelector('#toast')?.classList.remove('show'); document.activeElement?.blur(); }); await wait(500); await save(path.join(OUT, name + '.webp'), await page.screenshot(), WIDE, WIDE / 624 * 1350); };
  const go = async (hash, sel) => { await page.evaluate(h => { location.hash = h; }, hash); if (sel) await page.waitForSelector(sel, { timeout: 8000 }); await wait(1300); };
  const theme = async v => { await page.evaluate(v => window.sabaiiTheme.apply(v), v); await wait(900); };
  const type = async text => { await page.fill('#add-text', text); await wait(900); };
  const drop = async () => { await page.fill('#add-text', '').catch(() => {}); await page.keyboard.press('Escape'); await wait(600); const b = page.getByRole('button', { name: /^(ทิ้ง|ไม่บันทึก)/ }); if (await b.count()) await b.first().click(); await wait(600); };
  const id = await page.evaluate(() => window.__sabaii.state.tasks.find(t => t.title === 'สรุปบทที่ 2').id);

  await page.addStyleTag({ content: '#toast, .t-plate, #sheet > .grab { display: none !important; }' }); // ไม่ให้แถบแจ้งเตือนกับที่จับแผ่นติดในภาพ
  if (want('listen')) await page.evaluate(() => { // เสียงครูปลอม: ส่งข้อความเข้าตัวแกะจริงของแอป
    const Fake = class {
      start() { if (window.__sr) return; window.__sr = 1; const t = 'การบ้านนะ แบบฝึกหัด 4.3 ข้อ 1 ถึง 10 ส่งวันศุกร์ก่อนแปดโมง แล้วก็อาทิตย์หน้าสอบย่อยบทที่ 4 วันอังคาร'; setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: true })] }), 60); }
      stop() { setTimeout(() => this.onend?.(), 10); } abort() { this.stop(); }
    };
    for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, k, { value: Fake, configurable: true, writable: true });
    return window.__sabaii.setPref('listen_mode', 'teacher');
  });

  // หน้าหลัก: หน้าแนะนำเว้นว่าง ชื่อ คลื่นเสียง ข้อความที่พิมพ์ (src/landing/landing.js วางของที่ขยับจริงทับ · .live) ตำแหน่งที่พิมพ์ออกมาต้องตรงกับ landing.css · ภาพของ /study/ ยังมีชื่อ
  const homeShot = async name => { if (!want(name)) return; if (process.env.SHOTS_OUT) return shot(name);
    await page.evaluate(() => window.__sabaii.setPref('display_name', 'คุณ')); await wait(600);
    const hide = await page.addStyleTag({ content: 'h1.big .g, .ta-wave, .ta-txt, .ta-caret { visibility: hidden !important; }' });
    console.log(name, JSON.stringify(await page.evaluate(() => Object.fromEntries(['h1.big .g', '.ta-wave', '.ta-in', '.ta-caret'].map(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(), c = getComputedStyle(e); return [q, [r.x, r.y, r.width, r.height, c.font, c.color, c.backgroundColor]]; })))));
    await shot(name); await hide.evaluate(n => n.remove()); await page.evaluate(() => window.__sabaii.setPref('display_name', 'มินนี่')); await wait(600); };
  await homeShot('home');
  // เพิ่มงาน 3 แบบ
  if (want('add')) { await page.locator('.tile', { hasText: 'พิมพ์' }).click(); await wait(600);
    await type('คณิต แบบฝึกหัดบทที่ 3 ส่งพรุ่งนี้\nอังกฤษ สอบคำศัพท์วันจันทร์\nสังคม ส่งรายงานวันศุกร์'); await shot('add'); await drop(); }
  if (want('attach')) { const pick = page.waitForEvent('filechooser'); await page.locator('.tile', { hasText: 'แนบรูป' }).click();
    await (await pick).setFiles({ name: 'sheet.jpg', mimeType: 'image/jpeg', buffer: sheet }); await page.waitForSelector('#add-text'); await wait(900);
    await type('ชีวะ สรุปบทที่ 2 ส่งพรุ่งนี้ 20.00'); await shot('attach'); await drop(); }
  if (want('listen')) { await page.locator('.tile', { hasText: 'พูด' }).click(); await wait(1500); await shot('listen'); await page.locator('.modal .mhead .iconbtn').click(); await wait(500); const b = page.getByRole('button', { name: /^(ทิ้ง|ไม่บันทึก|ออก)/ }); if (await b.count()) await b.first().click(); await wait(500); }
  if (want('calendar')) { await page.locator('.cal-btn').click(); await wait(1500); await shot('calendar'); await page.locator('.cal-btn').click(); await wait(600); }
  // จับเวลา (หน้าโน้ตของงาน กำลังทำอยู่)
  if (want('timer')) { await page.evaluate(id => window.__sabaii.patchTask(id, { status: 'doing', started_at: new Date(Date.now() - 9 * 60e3).toISOString() }), id); await wait(400);
    await page.evaluate(id => window.__ui.openNotes(id), id); await wait(1100); await page.evaluate(() => window.__ui.setSnap(1)); await wait(900); await shot('timer');
    await page.evaluate(id => window.__sabaii.patchTask(id, { status: 'todo', started_at: null }), id); await page.evaluate(() => window.__ui.setSnap(2)); await wait(700); }
  // การ์ดแชร์งาน
  if (want('share')) { await page.evaluate(() => import('/src/features/slip.js').then(m => m.openSlip(window.__sabaii.state.tasks.find(t => t.title === 'แบบฝึกหัด 4.3').id))); await page.waitForFunction(() => document.querySelector('.slp-paper canvas')?.height > 400); await wait(900); await shot('share'); await page.locator('.modal .mhead .iconbtn').click(); await wait(600); }
  // สมุดจด: แม่แบบแผนผังความคิดของแอป ใส่เนื้อหาชีวะ
  if (want('notebook')) { await page.evaluate(async () => {
      const st = window.__sabaii, { buildTemplate } = await import('/src/domain/templates.js'), { openSketch } = await import('/src/features/sketch.js');
      const book = await st.addBook({ title: 'ชีววิทยา', paper: 'dots' }), pg = st.pagesOf(book.id)[0], t = buildTemplate('mindmap');
      t.texts[0].v = 'การลำเลียงสาร'; ['ผ่านเซลล์', 'การแพร่', 'ออสโมซิส', 'ใช้พลังงาน', 'เอนโดไซโทซิส'].forEach((v, i) => { t.shapes[i].v = v; });
      await st.savePage({ ...pg, texts: t.texts, shapes: t.shapes, lines: t.lines, paper: 'dots' }); await openSketch(book.id, pg.id);
    }); await page.waitForSelector('#sk.in'); await wait(1200); await shot('notebook'); await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(400); }
  // คลังทั้งหน้า: เลื่อนถ่ายทีละจอแล้วต่อเป็นภาพยาว ตัดแถบเบลอขอบบนของจอถัดไปทิ้ง (ตอนเลื่อนจริง แถบเมนูล่างหลบไปเอง) เว้นขอบบนเท่า iPhone ที่มีรอยบาก จบที่งานแถวที่ 3
  if (want('library')) { await go('#/tasks'); await page.addStyleTag({ content: ':root { --safe-t: 44px !important; } #nav { display: none !important; }' });
    const at = y => page.evaluate(async y => { const el = document.querySelector('#page'); el.scrollTop = y; await new Promise(r => setTimeout(r, 700)); return el.scrollTop; }, y);
    const end = 2000, parts = []; for (const y of [0, 744, end - 844]) { const t = await at(y); parts.push([t, (await page.screenshot()).toString('base64')]); }
    const url = await lab.evaluate(async ([parts, end, D]) => { const W = 390 * D, H = 844 * D, c = Object.assign(document.createElement('canvas'), { width: W, height: end * D }), k = c.getContext('2d');
      for (const [y, b] of parts) { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const cut = y ? 90 * D : 0; k.drawImage(im, 0, cut, W, H - cut, 0, y * D + cut, W, H - cut); } return c.toDataURL('image/png').split(',')[1]; }, [parts, end, DPR]);
    await save(path.join(OUT, 'library.webp'), Buffer.from(url, 'base64'), 624, end * 1.6, 'image/webp', .82); await at(0); await page.evaluate(() => document.head.lastElementChild.remove()); }
  // ห้อง: ฟีด · สตอรี่ · โพสต์งานกับคำตอบ
  if (want('room', 'story', 'ask')) { await go('#/room', '.rm-sto'); await wait(800); await shot('room');
    if (want('story')) { await page.locator('.sy-ring').first().click(); await wait(900); await shot('story'); await page.keyboard.press('Escape'); await wait(600); }
    if (want('ask')) { await page.locator('.rm2-post', { hasText: 'แบบฝึกหัด 4.3' }).locator('.rx-txt').click(); await page.waitForSelector('#chat.show .ch-msg'); await wait(1500); await page.evaluate(() => { document.querySelector('.ch-list').scrollTop = 1e6; }); await shot('ask'); await page.keyboard.press('Escape'); await wait(500); } }
  if (want('home-dark')) { await theme('dark'); await go('#/home'); await homeShot('home-dark'); }
  await browser.close();
})();
