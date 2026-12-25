// 0.99.22 หน้ารายละเอียดงาน (แผ่นงานเต็มจอ): นิ้ว · แถบย่อ · โน้ตยาว · ความสูงจอไอโฟน — node tests/detail.e2e.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra !== '' ? '  — ' + extra : ''}`); };

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  // ไอโฟน: จอเปลี่ยนขนาดโดยไม่ส่ง resize (กลืนไว้เมื่อ __mute)
  await ctx.addInitScript(() => { for (const t of [window, window.visualViewport]) t.addEventListener('resize', e => { if (window.__mute) e.stopImmediatePropagation(); }, true); });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(400);
  await p.locator('#ob-skip').click(); await wait(300);
  const id = await p.evaluate(async () => {
    const st = window.__sabaii; await st.addTasks([{ title: 'งานทดสอบ', type: 'homework', due_date: '2020-01-01' }]);
    const t = st.state.tasks.find(x => x.title === 'งานทดสอบ');
    await st.addAttachment(t.id, { kind: 'text', text: Array(40).fill('บรรทัดของโน้ตที่ยาวพอสมควร').join('\n') });
    window.__ui.openNotes(t.id); return t.id;
  });
  await wait(1200);
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (y0, y1, x = 195) => { await touch('touchStart', x, y0); for (let i = 1; i <= 14; i++) { await touch('touchMove', x, y0 + (y1 - y0) * i / 14); await wait(16); } await touch('touchEnd'); await wait(700); };
  const st = () => p.evaluate(() => window.__ui.homeState());
  const mini = () => p.locator('.fmini').evaluate(e => getComputedStyle(e).visibility === 'visible');
  const bar = () => p.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
  const top = () => p.evaluate(() => Math.round(document.getElementById('sheet').getBoundingClientRect().top));
  const y = () => p.locator('.pane-note .fpane').evaluate(e => Math.round(e.scrollTop));
  const open = async () => { const b = await p.locator('.pane-note .fctl button').first().boundingBox(); await swipe(b.y + 20, 4); };

  await open();
  check('ดันแผ่นขึ้น → เต็มจอ ปุ่มไม่ถูกกด', (await st()).detail && await top() === 0 && await p.evaluate(i => window.__sabaii.state.tasks.find(t => t.id === i).status, id) !== 'doing');
  check('แถบเวลาของเครื่องเปลี่ยนสีตามงาน', await bar() !== '#FFFFFF', await bar());
  check('บนสุด: ยังไม่มีแถบย่อ', !(await mini()));
  const h0 = await p.locator('.fn-body').evaluate(e => e.offsetHeight); await p.locator('.fn-more').tap(); await wait(200);
  check('โน้ตยาว: กด "แสดงโน้ตทั้งหมด" แล้วกางครบ', await p.locator('.fn-body').evaluate(e => e.offsetHeight) > h0 && await p.locator('.fn-more').count() === 0);
  check('ส่งแล้ว · วันส่ง · เตือน ขึ้นอย่างละที่เดียว', await p.locator('.fpane .fd-done').count() === 1 && await p.locator('.ffacts .ff').count() === 2);
  await swipe(700, 350);
  check('นิ้วปัดขึ้น = เลื่อนทั้งหน้า → แถบย่อขึ้น 2 ปุ่ม', (await st()).detail && await y() > 100 && await mini() && await p.locator('.fmini button').count() === 2, await y());
  const y1 = await y(); await p.locator('.fm-go').tap(); await wait(500);
  check('เริ่มทำจากแถบย่อ → จับเวลา หน้าไม่เด้ง', await p.evaluate(i => window.__sabaii.state.tasks.find(t => t.id === i).status, id) === 'doing' && Math.abs(await y() - y1) < 3 && await p.locator('.fm-go').getAttribute('aria-label') === 'พัก');
  check('กำลังทำ: ไม่มีปุ่มส่งซ้ำกับ "ทำเสร็จแล้ว"', await p.locator('.fpane .fd-done').count() === 0);
  await p.locator('.fpane').evaluate(e => { e.scrollTop = 0; }); await wait(300);
  await swipe(400, 800);
  check('อยู่บนสุดแล้วดึงลงจากเนื้อหา → ปิด สีแถบคืนเดิม', !(await st()).detail && (await st()).noteMode && await bar() === '#FFFFFF');

  await open(); await p.evaluate(() => { window.__mute = true; });
  await p.setViewportSize({ width: 390, height: 797 }); await wait(500);
  check('จอเตี้ยลง 47px โดยไม่มี resize → แผ่นยังชิดขอบบน', await top() === 0, `top=${await top()}`);
  await p.evaluate(() => { window.__mute = false; Object.defineProperty(navigator, 'standalone', { value: true }); for (const [k, v] of [['width', 390], ['height', 844]]) Object.defineProperty(screen, k, { value: v }); });
  const safe = () => p.evaluate(() => document.documentElement.style.getPropertyValue('--safe-t'));
  const s0 = await safe(); await p.setViewportSize({ width: 390, height: 844 }); await wait(500);
  check('แอปบนไอโฟนเต็มจอจริงแต่ไม่บอกแถบเวลา → เว้นให้ · จอปกติไม่เว้น', s0 === '' && await safe() === '47px', await safe());
  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close(); console.log(bad ? `ตก ${bad} ข้อ` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
