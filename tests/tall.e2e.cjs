// 0.99.46 ไอโฟนเต็มจอที่ iOS บอกความสูงขาดไป 47px (จอ 844 แต่บอก 797): หน้าแอปต้องยาวถึงขอบล่างจริง — node tests/tall.e2e.cjs
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }, wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' ? '  — ' + x : ''}`); };
(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  await Promise.all([['dark', 797, 47], ['light', 797, 47], ['dark', 844, 47], ['dark', 797, 0]].map(async ([th, vh, top]) => {
    const name = `${th} ${vh}/${top}`, short = vh === 797 && top > 0;
    const ctx = await browser.newContext({ viewport: { width: 390, height: vh }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'th-TH', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    await ctx.addInitScript(t => { localStorage.setItem('sabaii.theme', t); Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); }, th);
    const p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: 34, bottomMax: 34 } });
    await p.goto('http://sabaii.test/#home'); await p.waitForSelector('.tiles'); await wait(1300); await p.locator('#ob-skip').click().catch(() => {}); await wait(1200);
    const geo = () => p.evaluate(() => { const b = s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }; return { cls: document.documentElement.className, sheet: b('#sheet'), page: document.getElementById('page').hidden ? null : b('#page'), nav: b('#nav') }; });
    const end = short ? 844 : vh, navEnd = short ? 785 : null; // เมนูอยู่เหนือขอบล่างที่ iOS บอก 12px
    let g = await geo(); check(`${name} หน้าหลัก: เต็มตั้งแต่ขอบบนถึงขอบล่างของเครื่อง`, g.sheet[0] === 0 && g.sheet[1] === end && /\btall\b/.test(g.cls) === short, JSON.stringify(g));
    for (const r of ['tasks', 'room', 'me']) { await p.evaluate(x => { location.hash = '#/' + x; }, r); await wait(700); g = await geo(); check(`${name} ${r}: เต็มถึงขอบล่าง เมนูอยู่ในจอ`, g.page[0] === 0 && g.page[1] === end && g.nav[1] <= vh && (!navEnd || g.nav[1] === navEnd), JSON.stringify(g)); }
    for (const r of ['tasks', 'room', 'me']) { await p.evaluate(x => { location.hash = '#/' + x; }, r); await wait(400); check(`${name} ${r}: ไม่มีม่านทับขอบล่าง`, await p.evaluate(() => getComputedStyle(document.getElementById('page'), '::after').display === 'none')); }
    if (short) {
      if (process.env.SHOT) { await p.evaluate(() => { location.hash = '#/tasks'; }); await wait(600); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await p.evaluate(() => document.documentElement.classList.add('x')); await p.screenshot({ path: `${process.env.SHOT}/tall-${th}.png` }); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 797, screenWidth: 390, screenHeight: 844, deviceScaleFactor: 1, mobile: true }); await wait(300); }
      // กล่องล่าง/ม่านทับจอ ถึงขอบล่างจริง · แตะช่องพิมพ์ (คีย์บอร์ดขึ้น) = กลับไปยึดขอบที่ iOS บอก
      await p.evaluate(() => { location.hash = '#/home'; }); await wait(500); await p.locator('.tiles > *', { hasText: 'พิมพ์' }).first().tap(); await wait(900);
      const box = () => p.evaluate(() => { const m = document.querySelector('.modal'), s = document.querySelector('.mscrim'); return m && { typing: document.documentElement.classList.contains('typing'), modal: Math.round(m.getBoundingClientRect().bottom), scrim: Math.round(s.getBoundingClientRect().bottom) }; });
      await p.evaluate(() => document.activeElement?.blur()); await wait(400); let m = await box(); check(`${name} กล่องเพิ่มงาน: ถึงขอบล่างจริง`, m && m.modal === 844 && m.scrim === 844, JSON.stringify(m));
      await p.locator('.modal textarea, .modal input').first().focus(); await wait(400); m = await box(); check(`${name} กำลังพิมพ์: กล่องอยู่เหนือคีย์บอร์ดตามเดิม`, m.typing && m.modal === 797, JSON.stringify(m)); await p.reload(); await p.waitForSelector('.tiles'); await wait(1800);
      // iOS ขยายจอตามทีหลัง: ต้องไม่สลับไปมา
      await p.evaluate(() => { window.__n = 0; new MutationObserver(() => window.__n++).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); location.hash = '#/me'; });
      await p.setViewportSize({ width: 390, height: 844 }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: 34, bottomMax: 34 } }); await wait(900);
      g = await geo(); const n = await p.evaluate(() => window.__n); check(`${name} iOS บอกความสูงถูกทีหลัง: ยังเต็มจอ ไม่กระพริบ`, g.page[1] === 844 && !/\bshort\b/.test(g.cls) && n <= 3, JSON.stringify([n, g]));
      await p.evaluate(() => { location.hash = '#/home'; }); await wait(600); g = await geo(); check(`${name} กลับหน้าหลัก: เต็มจอ`, g.sheet[0] === 0 && g.sheet[1] === 844, JSON.stringify(g));
    }
    check(`${name}: ไม่มี error`, !er.length, er.join()); await ctx.close();
  }));
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
