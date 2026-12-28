// 0.99.95 พูดงานในแอปจริง (ไมค์จำลอง): เลือกคำที่ตัวถอดเสียงเสนอมาหลายแบบ · เลขที่พูดเป็นคำ · หลายงาน · ครูพูด · บันทึกแล้วข้อมูลถูก
//   node tests/voice-accuracy.e2e.cjs · SHOTS=โฟลเดอร์ = เก็บภาพ
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${ok || extra === '' ? '' : '  — ' + extra}`); };
(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  if (process.env.THEME) await ctx.addInitScript(t => localStorage.setItem('sabaii.theme', t), process.env.THEME);
  await ctx.addInitScript(() => {
    globalThis.webkitSpeechRecognition = globalThis.SpeechRecognition = class {
      start() { globalThis.__mic = this; setTimeout(() => this.onstart?.(), 20); }
      stop() { setTimeout(() => this.onend?.(), 20); } abort() { this.onend?.(); }
    };
    globalThis.__say = (...alts) => { const r = alts.map(transcript => ({ transcript })); r.isFinal = true; __mic.onresult({ results: [r] }); };
  });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(1500);
  await p.locator('#ob-skip').click().catch(() => {}); await wait(1000);
  const open = async mode => {
    await p.evaluate(async () => { const { listenTask } = await import('/src/features/listen.js'); listenTask(); }); await p.waitForSelector('#listen-toggle'); await wait(500);
    await p.locator('.lmode button').nth(mode).click(); await wait(400);
  };
  const rows = () => p.evaluate(() => [...document.querySelectorAll('.qpreview .qrow')].map(r => ({ title: r.querySelector('b').textContent, info: r.querySelector('small').textContent })));

  await open(0);
  check('ขอหลายแบบจากตัวถอดเสียง', await p.evaluate(() => __mic.maxAlternatives) === 4);
  await p.evaluate(() => __say('คนิดใบงานเจ็ดส่งพรุ่งนี้ครับ', 'คณิตใบงานเจ็ดส่งพรุ่งนี้ครับ')); await wait(300);
  let r = await rows();
  check('ได้ยิน "คนิด" แต่เลือก "คณิต" · ใบงานเจ็ด → 7 · ไม่มี "ครับ" ค้าง', r.length === 1 && r[0].title === 'ใบงาน 7' && /คณิต/.test(r[0].info) && /พรุ่งนี้/.test(r[0].info), JSON.stringify(r));
  await p.evaluate(() => __say('คณิตหน้าสี่สิบห้าส่งพรุ่งนี้แล้วก็สอบเคมีวันศุกร์')); await wait(300);
  r = await rows();
  check('พูดสองงานติดกัน = สองงาน', r.length === 2 && r[0].title === 'หน้า 45' && r[1].title === 'สอบ' && /เคมี/.test(r[1].info), JSON.stringify(r));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'voice-self.png') });
  await p.locator('#add-save').click(); await wait(1500);
  const saved = await p.evaluate(() => new Promise(res => { const q = indexedDB.open('sabaii'); q.onsuccess = () => { const a = q.result.transaction('tasks').objectStore('tasks').getAll(); a.onsuccess = () => res(a.result.map(t => [t.title, t.type, !!t.subject_id, !!t.due_date])); }; }));
  check('บันทึกลงเครื่องถูก', saved.some(t => t[0] === 'หน้า 45' && t[2] && t[3]) && saved.some(t => t[0] === 'สอบ' && t[1] === 'exam' && t[2] && t[3]), JSON.stringify(saved));

  await open(1);
  await p.evaluate(() => __say('โอเควันนี้พอแค่นี้การบ้านทำใบงานที่ห้าส่งพรุ่งนี้นะคะ อย่าลืมเอาสมุดมาวันศุกร์')); await wait(300);
  r = await rows();
  check('ครูพูด: ได้สองงาน ตัดคำพูดเล่นออก', r.length === 2 && r[0].title === 'ทำใบงานที่ 5' && r[1].title === 'เอาสมุดมา', JSON.stringify(r));
  check('ไม่มีคำอธิบายเล็ก ๆ ใต้งานและท้ายหน้า', !(await p.locator('.lquote, .lnote').count()));
  if (SHOTS) { await wait(5000); await p.screenshot({ path: path.join(SHOTS, `voice-teacher-${process.env.THEME || 'light'}.png`) }); }
  await p.evaluate(() => __say('วันนี้เราเรียนเรื่องแรงโน้มถ่วงเข้าใจกันไหม')); await wait(300);
  check('ครูถามเฉย ๆ = ไม่มีงาน', !(await rows()).length, JSON.stringify(await rows()));
  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(bad ? `ตก ${bad} ข้อ` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
