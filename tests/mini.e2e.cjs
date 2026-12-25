// 0.99.29 แถบ "กำลังทำ" เหนือเมนูล่าง: node tests/mini.e2e.cjs [โฟลเดอร์รูป]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log((ok ? 'ผ่าน  ' : 'ตก    ') + name + (extra && !ok ? '  — ' + extra : '')); };

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const errors = [];
  const open = async (opts = {}, init) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', ...opts });
    await ctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://sabaii.test/#/home'); await page.locator('#ob-skip').click(); await wait(400);
    await page.evaluate(() => window.__sabaii.addSamples()); await wait(500);
    return { ctx, page };
  };
  const shot = async (page, n) => { if (SHOTS) { await page.evaluate(() => { document.getElementById('toast')?.style.setProperty('display', 'none'); }); await page.screenshot({ path: `${SHOTS}/${n}.png` }); await page.evaluate(() => { document.getElementById('toast')?.style.setProperty('display', ''); }); } };
  const { ctx, page } = await open();
  const on = () => page.locator('#mini.on').count();
  const start = p => p.evaluate(async () => { const s = window.__sabaii, t = s.state.tasks.find(t => t.title.startsWith('แบบฝึกหัดบทที่ 3')); await s.patchTask(t.id, { status: 'doing', started_at: new Date(Date.now() - 446e3).toISOString(), paused_at: null, paused_ms: 0 }); return t.id; });
  const T = id => page.evaluate(id => { const t = window.__sabaii.state.tasks.find(t => t.id === id); return { status: t.status, paused: !!t.paused_at }; }, id);
  const noteMode = () => page.evaluate(() => document.body.classList.contains('note-mode'));

  check('ไม่มีงานที่กำลังทำ = ไม่มีแถบ', !(await on()));
  const id = await start(page); await page.evaluate(id => window.__ui.openNotes(id), id); await wait(800);
  check('อยู่ในหน้างาน = ไม่มีแถบซ้อน', await noteMode() && !(await on()));
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(800);
  check('ออกมาหน้าหลัก → แถบขึ้น · ชื่องาน + เวลาที่เหลือ · ไม่มีการ์ดใหญ่แล้ว', await on() === 1 && /แบบฝึกหัดบทที่ 3/.test(await page.locator('#mini').innerText()) && /เหลือ 1[67]:\d\d/.test(await page.locator('#mini small').textContent()) && !(await page.locator('.np').count()), await page.locator('#mini').innerText());
  const gap = () => page.evaluate(() => { const m = document.getElementById('mini').getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(); return [n.top - m.bottom, m.left, innerWidth - m.right].map(Math.round); });
  { const g = await gap(); check('แถบอยู่เหนือเมนูล่างพอดี ไม่ทับ · ชิดซ้ายขวาเท่ากัน', g[0] >= 4 && g[0] <= 14 && g[1] === g[2] && g[1] >= 8, g.join()); }
  const t1 = await page.locator('#mini small').textContent(); await wait(1300);
  check('เวลาเดิน', (await page.locator('#mini small').textContent()) !== t1);
  await shot(page, 'mini-1-home');
  for (const r of ['tasks', 'room', 'me']) { await page.locator(`#nav a[data-r="${r}"]`).tap(); await wait(900); check(`หน้า ${r}: แถบตามไป`, await on() === 1); await shot(page, 'mini-2-' + r); }
  // เลื่อนลง: เมนูหลบ แถบลงแทน · สุดหน้าแล้วของล่างสุดไม่โดนบัง
  await page.locator('#nav a[data-r="tasks"]').tap(); await wait(900);
  await page.evaluate(() => { const p = document.getElementById('page'); p.scrollTop = 200; }); await wait(200); await page.evaluate(() => { const p = document.getElementById('page'); p.scrollTop = p.scrollHeight; }); await wait(700);
  { const r = await page.evaluate(() => { const m = document.getElementById('mini').getBoundingClientRect(), last = Math.max(...[...document.querySelectorAll('#page .kl-card')].map(e => e.getBoundingClientRect().bottom)); return { away: document.getElementById('nav').classList.contains('away'), low: innerHeight - m.bottom, clear: m.top - last }; });
    check('เลื่อนลง → เมนูหลบ แถบลงไปแทนที่ · การ์ดใบล่างสุดไม่โดนบัง', r.away && r.low <= 20 && r.clear >= 0, JSON.stringify(r)); }
  await shot(page, 'mini-3-scrolled');
  await page.evaluate(() => { document.getElementById('page').scrollTop = 0; }); await wait(500);
  // พัก / ทำต่อ จากหน้าอื่น
  await page.locator('#mini [aria-label="พัก"]').tap(); await wait(500);
  const p1 = await page.locator('#mini small').textContent(); await wait(1300);
  check('กดพักจากหน้าคลัง → พักจริง เวลาหยุด', (await T(id)).paused && /^พักอยู่/.test(p1) && p1 === await page.locator('#mini small').textContent(), p1);
  await page.locator('#mini [aria-label="ทำต่อ"]').tap(); await wait(500);
  check('ทำต่อ → เวลาเดินต่อ', !(await T(id)).paused && /^เหลือ/.test(await page.locator('#mini small').textContent()));
  // แตะ = เปิดหน้างาน
  await page.locator('#mini .mn-open').tap(); await wait(900);
  check('แตะแถบ → กลับเข้าหน้างานนั้น', await noteMode() && !(await on()) && /แบบฝึกหัดบทที่ 3/.test(await page.locator('.pane-note h2').textContent()));
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(800);
  // ปัดขึ้น = เปิด · ปัดนิดเดียว/ปัดลง = ไม่เปิด
  const cdp = await ctx.newCDPSession(page);
  const swipe = async (dx, dy) => { const b = await page.locator('#mini .mn-open').boundingBox(), x = b.x + 120, y = b.y + 30, pt = (x, y) => [{ x, y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x, y) });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x + dx * i / 8, y + dy * i / 8) }); await wait(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(900); };
  await swipe(0, 24); check('ปัดลงนิดเดียว → ไม่เปิด ไม่ปิด แถบเด้งกลับ', !(await noteMode()) && await on() === 1 && !(await T(id)).paused);
  const undo = async () => { await page.locator('#toast button', { hasText: 'เลิกทำ' }).tap(); await wait(700); };
  for (const [n, x, y] of [['ลง', 0, 70], ['ซ้าย', -115, 4], ['ขวา', 150, 4]]) {
    await swipe(x, y); check(`ปัด${n} → แถบปิด เวลาพัก งานไม่หาย`, !(await on()) && !(await noteMode()) && (await T(id)).paused && (await T(id)).status === 'doing' && !(await page.evaluate(() => document.body.classList.contains('has-mini'))));
    if (n === 'ลง') await shot(page, 'mini-6-closed');
    await undo(); check(`ปัด${n} + เลิกทำ → แถบกลับที่เดิม เวลาเดินต่อ`, await on() === 1 && !(await T(id)).paused && (await gap())[0] >= 4 && await page.evaluate(() => getComputedStyle(document.getElementById('mini')).opacity === '1'));
  }
  await page.locator('#mini [aria-label="พัก"]').tap(); await wait(500); await swipe(0, 70);
  check('พักอยู่แล้วปัดปิดได้', !(await on()) && (await T(id)).paused);
  await page.reload(); await page.waitForSelector('#nav'); await wait(1500);
  check('เปิดแอปใหม่ → ยังปิดอยู่', !(await on()) && (await T(id)).paused);
  await page.evaluate(id => window.__ui.openNotes(id), id); await wait(800); await page.locator('.pane-note button', { hasText: 'ทำต่อ' }).first().tap(); await wait(500);
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(800);
  check('กดทำต่อในหน้างาน → แถบกลับมา', await on() === 1 && !(await T(id)).paused);
  await swipe(0, -90); check('ปัดแถบขึ้น → เข้าหน้างาน', await noteMode());
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(800);
  // เสร็จ + เลิกทำ
  await page.locator('#mini [aria-label^="ทำเสร็จแล้ว"]').tap(); await wait(700);
  check('กดเสร็จ → งานเสร็จ แถบหาย', (await T(id)).status === 'done' && !(await on()) && !(await page.evaluate(() => document.body.classList.contains('has-mini'))));
  await page.locator('#toast button', { hasText: 'เลิกทำ' }).tap(); await wait(700);
  check('เลิกทำ → แถบกลับมา', (await T(id)).status === 'doing' && await on() === 1);
  // เปิดแอปใหม่ แถบยังอยู่ · จอแคบ
  await page.setViewportSize({ width: 320, height: 640 }); await page.reload(); await page.waitForSelector('#mini.on'); await wait(700);
  { const g = await gap(), over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check('เปิดแอปใหม่ยังอยู่ · จอ 320 ไม่ล้น ไม่ทับเมนู', g[0] >= 4 && g[1] === g[2] && over <= 0, g.join() + ' ' + over); }
  await page.setViewportSize({ width: 390, height: 844 });
  // ธีมมืด
  await page.evaluate(() => window.sabaiiTheme.apply('dark')); await wait(600); await shot(page, 'mini-4-dark');
  check('ธีมมืด: แถบไม่ขาว', await page.evaluate(() => getComputedStyle(document.getElementById('mini')).backgroundColor.match(/\d+/g).slice(0, 3).every(v => v < 80)));
  await ctx.close();
  // ไอแพด: เมนูอยู่ซ้าย แถบอยู่ล่างกลางเนื้อหา
  { const { ctx, page } = await open({ viewport: { width: 1024, height: 768 }, isMobile: false }, () => localStorage.setItem('sabaii.size', 'tablet')); await start(page); await wait(900);
    const r = await page.evaluate(() => { const m = document.getElementById('mini').getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(); return { on: document.getElementById('mini').classList.contains('on'), clear: m.left - n.right, low: innerHeight - m.bottom, w: m.width }; });
    check('ไอแพด: แถบไม่ทับเมนูซ้าย อยู่ล่างจอ', r.on && r.clear > 0 && r.low >= 10 && r.low <= 40 && r.w <= 560, JSON.stringify(r)); await shot(page, 'mini-5-tablet'); await ctx.close(); }
  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close();
  const ok = results.filter(Boolean).length; console.log(`\n${ok}/${results.length} ผ่าน`); process.exit(ok === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
