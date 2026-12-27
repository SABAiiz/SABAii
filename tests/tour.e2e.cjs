// 0.99.77 ทัวร์สอนใช้: เข้าแอปครั้งแรกเปิดเอง · ทุกฉากหาของจริงที่ส่องเจอ · ของที่ส่อง การ์ด และปุ่มข้ามไม่ล้น ไม่บังกัน
//   node tests/tour.e2e.cjs [โฟลเดอร์เก็บภาพ]
//   เทสต์นี้ตก = มีหน้าไหนเปลี่ยนไปแล้วทัวร์ยังเก่าอยู่ → แก้ SCENES ใน src/features/tour.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch(), { tour: true });
  const run = async ({ tag, w, h, dark, tasks, want }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    if (dark) await ctx.addInitScript(() => { try { localStorage.setItem('sabaii.theme', 'dark'); } catch {} });
    await ctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('#onboard'); await wait(400);
    if (tasks) await p.evaluate(() => window.__sabaii.addSamples());
    await p.click(tasks ? '#ob-next' : '#ob-skip');
    const opened = await p.waitForSelector('#tour .tr-card', { timeout: 5000 }).then(() => true, () => false);
    check(`${tag}: ${tasks ? 'ทำ' : 'ข้าม'}แบบสอบถามแล้ว ทัวร์เปิดเอง`, opened);
    if (!opened) return ctx.close();
    const seen = [], wrong = [];
    for (let k = 0, n = await p.locator('.tr-dots i').count(); k < n; k++) {
      await wait(1100);
      const g = await p.evaluate(() => {
        const box = e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        const skip = document.getElementById('tour-skip'), sb = box(skip), card = box(document.querySelector('.tr-card:not(.out)'));
        return { id: document.getElementById('tour').dataset.scene, lit: !document.querySelector('.tr-hole').classList.contains('none'), hash: location.hash, card,
          over: !(sb.r <= card.l || sb.l >= card.r || sb.b <= card.t || sb.t >= card.b) };
      });
      seen.push(g.id);
      if (!g.lit && !['intro', 'end'].includes(g.id)) wrong.push(g.id + ' ไม่เจอของที่ส่อง');
      if (g.card.t < 0 || g.card.b > h || g.card.l < 0 || g.card.r > w) wrong.push(g.id + ' การ์ดล้นจอ');
      if (g.over && g.id !== 'end') wrong.push(g.id + ' การ์ดบังปุ่มข้าม');
      if ((g.id === 'lib' && g.hash !== '#/tasks') || (g.id === 'room' && g.hash !== '#/room')) wrong.push(g.id + ' อยู่ผิดหน้า ' + g.hash);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `tour-${tag}-${k}-${g.id}.png`) });
      if (g.id === 'room' && !tasks) { // ย้อนกลับข้ามหน้าได้
        await p.click('.tr-prev'); await wait(1300);
        check(`${tag}: ย้อนจากห้องกลับมาคลังได้`, await p.evaluate(() => location.hash === '#/tasks' && document.getElementById('tour').dataset.scene === 'lib'));
        await p.click('#tour-next'); await wait(1300);
      }
      const old = g.id; await p.click('#tour-next');
      if (k < n - 1) await p.waitForFunction(id => document.getElementById('tour')?.dataset.scene !== id, old, { timeout: 6000 });
    }
    await wait(900);
    check(`${tag}: ฉากครบตามลำดับ`, seen.join() === want, seen.join());
    check(`${tag}: ทุกฉากส่องเจอของจริง ไม่ล้น ไม่บังกัน`, !wrong.length, wrong.join(' | '));
    check(`${tag}: จบแล้วกลับหน้าแรก จำว่าดูแล้ว`, await p.evaluate(() => location.hash === '#/home' && !document.getElementById('tour') && window.__sabaii.state.prefs.toured === true && !window.__ui.homeState().noteMode));
    await p.reload(); await p.waitForSelector('.tiles'); await wait(1500);
    check(`${tag}: เปิดแอปรอบสอง ทัวร์ไม่โผล่ซ้ำ`, !(await p.locator('#tour').count()));
    check(`${tag}: ไม่มีข้อผิดพลาด`, !errors.length, errors.join(' | '));
    await ctx.close();
  };
  /** กดข้ามตอนฉากกำลังเปลี่ยนไปหน้าอื่น = หยุดเลย ไม่ลากไปหน้านั้นทีหลัง */
  const skipMid = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('#onboard'); await wait(400); await p.click('#ob-skip'); await p.waitForSelector('#tour .tr-card'); await wait(600);
    for (const id of ['add', 'type', 'empty']) { await p.click('#tour-next'); await p.waitForFunction(i => document.getElementById('tour').dataset.scene === i, id); await wait(500); }
    await p.evaluate(() => { document.querySelector('.tr-card:not(.out) #tour-next').click(); setTimeout(() => document.getElementById('tour-skip').click(), 120); });
    await wait(2500);
    check('กดข้ามระหว่างเปลี่ยนฉาก: อยู่หน้าแรก ทัวร์ปิด ไม่มีข้อผิดพลาด', !errors.length && await p.evaluate(() => location.hash === '#/home' && !document.getElementById('tour') && !document.body.classList.contains('tour-on')), errors.join(' | '));
    await ctx.close();
  };
  const NEW = 'intro,add,type,empty,lib,room,end', FULL = 'intro,add,type,list,pull,start,clock,lib,room,end';
  await Promise.all([
    skipMid(),
    run({ tag: 'new', w: 390, h: 844, want: NEW }),
    run({ tag: 'dark', w: 390, h: 844, dark: true, tasks: true, want: FULL }),
    run({ tag: 'small', w: 320, h: 568, tasks: true, want: FULL }),
  ]);
  await browser.close();
  console.log(bad ? `ตก ${bad} ข้อ` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
