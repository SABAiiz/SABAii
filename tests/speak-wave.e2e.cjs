// คลื่นเสียงในกล่อง "พูด" หน้าหลัก: ขยับจริง หยุดเมื่อถูกบัง และนิ่งเมื่อตั้งลดการเคลื่อนไหว — node tests/speak-wave.e2e.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS; // SHOTS=โฟลเดอร์ = เก็บภาพไว้ดูด้วยตา
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra !== '' ? '  — ' + extra : ''}`); };
const bars = p => p.evaluate(() => [...document.querySelectorAll('.ta-wave i')].map(e => +e.getBoundingClientRect().height.toFixed(2)));
const moved = async p => { const a = await bars(p); await wait(350); const b = await bars(p); return a.filter((v, i) => Math.abs(v - b[i]) > .5).length; };
(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  for (const [theme, reducedMotion] of [['dark', 'no-preference'], ['light', 'no-preference'], ['dark', 'reduce']]) {
    const tag = theme + (reducedMotion === 'reduce' ? ' ลดการเคลื่อนไหว' : '');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await ctx.addInitScript(t => localStorage.setItem('sabaii.theme', t), theme);
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(1500);
    await p.locator('#ob-skip').click().catch(() => {}); await wait(1200);
    const n = (await bars(p)).length, m = await moved(p);
    if (reducedMotion === 'reduce') check(`${tag}: คลื่นนิ่ง`, n === 23 && m === 0, `${m}/${n} แท่ง`);
    else {
      check(`${tag}: คลื่นขยับเกือบทุกแท่ง`, n === 23 && m >= 15, `${m}/${n} แท่ง`);
      const box = await p.evaluate(() => { const w = document.querySelector('.ta-wave').getBoundingClientRect(), i = document.querySelector('.ta-speak .ti-ic').getBoundingClientRect(), l = document.querySelector('.ta-wave i:last-child').getBoundingClientRect(), b = document.querySelector('.tile[data-art="speak"] b').getBoundingClientRect(); return { คลื่นบน: w.top, ไมค์ล่าง: i.bottom, แท่งท้าย: l.right, กรอบขวา: w.right, คลื่นล่าง: w.bottom, ชื่อบน: b.top }; });
      check(`${tag}: คลื่นไม่ชนไมค์ ไม่ล้นกรอบ ไม่ทับชื่อ`, box.คลื่นบน >= box.ไมค์ล่าง && box.แท่งท้าย <= box.กรอบขวา && box.คลื่นล่าง < box.ชื่อบน, JSON.stringify(box));
      if (SHOTS) for (let i = 0; i < 6; i++) { await p.locator('.tile[data-art="speak"]').screenshot({ path: path.join(SHOTS, `${theme}-${i}.png`), animations: 'allow' }); await wait(150); }
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${theme}-full.png`), animations: 'allow' });
      await p.locator('.tile[data-art="speak"]').click(); await p.waitForSelector('.modal'); await wait(900);
      check(`${tag}: เปิดกล่องพูดแล้วคลื่นข้างหลังหยุด`, await moved(p) === 0);
      await p.keyboard.press('Escape'); await p.waitForSelector('.modal', { state: 'detached' }); await wait(500);
      check(`${tag}: ปิดกล่องแล้วขยับต่อ`, await moved(p) >= 15);
      await p.evaluate(() => { location.hash = '#/me'; }); await wait(1200);
      check(`${tag}: อยู่หน้าอื่นคลื่นหยุด`, await moved(p) === 0);
    }
    check(`${tag}: ไม่มี error`, !errors.length, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(bad ? `ตก ${bad} ข้อ` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
