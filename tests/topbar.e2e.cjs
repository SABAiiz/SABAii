// แถบเวลาของไอโฟน ธีมมืด: ต้องไม่เคยถูกสั่งเป็นสีขาว และไม่มีชั้นขาวตรึงชิดขอบบน ตั้งแต่วินาทีเปิดแอป — node tests/topbar.e2e.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra !== '' ? '  — ' + extra : ''}`); };
(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 797 }, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await ctx.addInitScript(t => {
      localStorage.setItem('sabaii.theme', t); window.__seen = [];
      const look = () => {
        const m = document.querySelector('meta[name="theme-color"]'), b = document.getElementById('boot');
        if (m && b) {
          const s = 'bar ' + m.content + ' | boot ' + getComputedStyle(b).backgroundColor + ' / ' + getComputedStyle(b, '::before').backgroundColor + ' | html ' + getComputedStyle(document.documentElement).backgroundColor;
          if (window.__seen.at(-1) !== s) window.__seen.push(s);
        }
        requestAnimationFrame(look);
      }; requestAnimationFrame(look);
    }, theme);
    const p = await ctx.newPage();
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(1500);
    const seen = await p.evaluate(() => window.__seen);
    if (theme === 'dark') {
      check('มืด: แถบเวลาเป็นสีเข้มตั้งแต่เปิด', seen.length > 0 && seen.every(s => s.startsWith('bar #0D1015') && s.endsWith('html rgb(13, 16, 21)')), seen.join('\n        '));
      check('มืด: หน้าเปิดแอปไม่มีสีขาวที่ตัวกล่องตรึง แต่ยังเห็นเป็นขาว', seen.every(s => /boot rgba\(0, 0, 0, 0\) \/ rgb\(255, 255, 255\)/.test(s)));
    } else check('สว่าง: แถบเวลาขาวเหมือนเดิม', seen.length > 0 && seen.every(s => s.startsWith('bar #FFFFFF')), seen.at(-1));
    await p.locator('#ob-skip').click().catch(() => {});
    for (const r of ['home', 'tasks', 'room', 'me']) {
      await p.evaluate(x => { location.hash = '#/' + x; }, r); await wait(1200);
      const o = await p.evaluate(() => {
        const c = e => getComputedStyle(e).backgroundColor, lum = s => { const n = s.match(/[\d.]+/g).map(Number); return n[3] === 0 ? null : (n[0] + n[1] + n[2]) / 3; };
        const top = [...document.querySelectorAll('body *')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && ['fixed', 'sticky'].includes(getComputedStyle(e).position) && (b => b.width > 200 && b.height > 0 && b.top <= 6)(e.getBoundingClientRect())).map(e => ({ el: e.id || e.className, bg: c(e), l: lum(c(e)) }));
        return { html: c(document.documentElement), body: c(document.body), bar: document.querySelector('meta[name="theme-color"]').content, top };
      });
      if (theme === 'dark') check(`มืด #/${r}: ขอบบนไม่มีชั้นสีขาว`, o.bar === '#0D1015' && o.html === 'rgb(13, 16, 21)' && o.body === 'rgb(13, 16, 21)' && o.top.every(t => t.l === null || t.l < 60), JSON.stringify(o));
    }
    await ctx.close();
  }
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
