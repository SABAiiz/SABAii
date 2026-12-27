// 0.99.67 คลัง: วงกลมไม่เกิน 6 · หน้ารวมทุกห้อง (Playwright · เซิร์ฟเวอร์ปลอม)
//   node tests/rooms-all.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), BASE = 'https://sabaii.test/', SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const results = [], wait = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const NAMES = ['4/16', 'SABAii', 'ชมรมถ่ายภาพ', 'กลุ่มโครงงานชีวะ เรื่องระบบนิเวศในโรงเรียน', 'ติวคณิต', 'English club', 'กีฬาสีฟ้า', 'วงดนตรี'];

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  await Promise.all(['light', 'dark'].map(async theme => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.addInitScript(([s, t]) => { try { localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii.theme', t); } catch {} }, [JSON.stringify(SESSION), theme]);
    await ctx.route('https://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const now = new Date().toISOString(); let count = 0, classroom = false;
    const mine = () => NAMES.slice(0, count).map((name, i) => ({ id: 'r' + i, name, code: 'K4M2A' + 'ABCDEFGHJ'[i], members: 4 + i, kind: ['class', 'club', 'group'][i % 3], theme: i % 2 ? null : {}, notify: 'all', fresh: i === 6 ? 2 : 0 }));
    await ctx.route('https://*.supabase.co/**', route => {
      const req = route.request(), p = new URL(req.url()).pathname, headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
      let body = null, status = 200;
      if (p === '/rest/v1/items') body = [];
      else if (p === '/rest/v1/rpc/classroom_status') { if (!classroom) { status = 404; body = { code: 'PGRST202', message: 'not found' }; } }
      else if (p === '/rest/v1/rpc/room_mine') body = mine();
      else if (p === '/rest/v1/rpc/room_create') { count++; body = mine()[count - 1]; }
      else if (p === '/rest/v1/rpc/room_view') {
        const r = mine().find(x => x.id === req.postDataJSON().p_room);
        body = r ? { room: { ...r, theme: r.theme || {}, my_notify: 'all', my_chat_notify: 'mention', head: SESSION.user.id, is_head: true, my_role: 'head', muted_until: null }, members: [{ id: SESSION.user.id, name: 'ฉัน', avatar: null, me: true, head: true, role: 'head', muted: false, seen: now }], cards: [] } : null;
      }
      route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
    });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const shot = async n => { if (SHOTS) { await wait(500); await page.screenshot({ path: `${SHOTS}/${theme}-${n}.png` }); } };
    const tag = s => `[${theme}] ${s}`;
    const hub = async (n, gc = false) => { count = n; classroom = gc; await page.goto('about:blank'); await page.goto(BASE + '#/tasks'); await page.waitForSelector('.hb-doors'); await wait(1300); if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(700); } return page.locator('.hb-door > span:last-child').allTextContents(); };

    let d = await hub(4);
    check(tag('4 ห้อง: 6 วงกลมพอดี อันสุดท้าย "ห้องใหม่"'), d.length === 6 && d[5] === 'ห้องใหม่', d.join(' | '));
    await page.locator('.hb-door').last().click(); await page.waitForSelector('.rm-switch');
    check(tag('กด "ห้องใหม่" = กล่องเพิ่มห้อง'), true);
    d = await hub(5);
    check(tag('5 ห้อง: ยัง 6 วงกลม อันสุดท้าย "+1 ดูทั้งหมด"'), d.length === 6 && d[5] === 'ดูทั้งหมด' && (await page.textContent('#hb-all .hb-dic')) === '+1', d.join(' | '));
    d = await hub(8, true);
    check(tag('8 ห้อง + Classroom: 6 วงกลม "+5"'), d.length === 6 && d[1] === 'Classroom' && (await page.textContent('#hb-all .hb-dic')) === '+5', d.join(' | '));
    await page.evaluate(() => document.querySelector('.hb-doors').scrollIntoView({ block: 'center' })); await shot('hub');
    await page.click('#hb-all'); await page.waitForSelector('.rl-card'); await wait(600);
    const rows = await page.locator('.rl-card .rsw-tx b').allTextContents();
    check(tag('หน้ารวม: ครบทุกห้อง · ห้องที่มีงานใหม่ขึ้นก่อน'), rows.length === 8 && rows[0] === 'กีฬาสีฟ้า', rows.join(' | '));
    check(tag('หน้ารวม: ไม่ล้นแนวนอน · เมนูล่างอยู่ที่คลัง'), await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth <= p.clientWidth && document.querySelector('#nav a[aria-current]').dataset.r === 'tasks'; }));
    await shot('rooms');
    await page.click('[data-room="r4"]'); await page.waitForFunction(() => location.hash === '#/room' && document.querySelector('#page').textContent.includes('ติวคณิต'));
    check(tag('แตะห้อง = เข้าห้องนั้น'), true);
    await page.goBack(); await page.waitForSelector('.rl-card'); await wait(400);
    check(tag('ย้อนกลับ = หน้ารวม'), true);
    await page.click('.rl-page .btn.primary'); await page.fill('#rm-name', 'วงดนตรี'); count = 7; await page.click('#rm-create-go');
    await page.waitForFunction(() => location.hash === '#/room'); await wait(1200);
    check(tag('สร้างห้องจากหน้ารวม = พาไปห้องใหม่'), await page.evaluate(() => location.hash === '#/room' && document.querySelector('#page').textContent.includes('วงดนตรี')));
    await shot('created');
    await hub(8); await page.click('#hb-all'); await page.waitForSelector('.rl-card'); await page.click('.me3-sethead .iconbtn'); await page.waitForSelector('.hb-doors');
    check(tag('ปุ่มกลับ = คลัง'), true);
    check(tag('ไม่มีข้อผิดพลาด'), !errors.length, errors.join(' / '));
    await ctx.close();
  }));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
