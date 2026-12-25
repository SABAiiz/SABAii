// 0.99.45 ขอบบนเรียบ: ไอคอนปกติ และไอคอนที่เพิ่มตอนมีโหมดเต็มจอ (หน้าอยู่ใต้เวลา inset 47) — node tests/full.e2e.cjs
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }, wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' ? '  — ' + x : ''}`); };
(async () => {
  check('ไม่มีหน้าไหนขอ black-translucent · /full/ พาไป /app/', ['index.html', 'landing.html', 'full/index.html', 'src/arrive.js'].every(f => !fs.readFileSync(path.join(ROOT, f), 'utf8').includes('black-translucent')) && /url=\/app\//.test(fs.readFileSync(path.join(ROOT, 'full/index.html'), 'utf8')));
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  await Promise.all(['dark', 'light'].flatMap(th => [0, 47].map(async top => {
    const h = 797 + top, name = `${th} ${top ? 'ไอคอนเต็มจอเดิม' : 'ไอคอนปกติ'}`, want = th === 'dark' ? [13, 16, 21] : [255, 255, 255];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'th-TH', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    await ctx.addInitScript(t => { localStorage.setItem('sabaii.theme', t); Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); }, th);
    const p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: 34, bottomMax: 34 } });
    await p.goto('http://sabaii.test/?full=1#/home'); await p.waitForSelector('.tiles'); await wait(1300); await p.setViewportSize({ width: 390, height: h }); // ไอโฟนบางทีบอกว่าหน้าสูงเต็มเครื่องแวบเดียวตอนเปิด แถบต้องไม่หาย (0.99.44 พลาดตรงนี้)
    await p.locator('#ob-skip').click().catch(() => {}); await wait(5500); // ข้อความต้อนรับหายก่อน
    // ทุกจุดตั้งแต่ขอบจอถึงใต้เวลา ต้องเป็นสีหน้าแอปสีเดียว · ปุ่ม/ช่องค้นหาไม่โดนแถบทับ
    const see = async (n, sel) => {
      const shot = (await p.screenshot(process.env.SHOT ? { path: `${process.env.SHOT}/e-${th}-${top}-${n}.png` } : {})).toString('base64');
      const o = await p.evaluate(async ([b, end, want, sel]) => {
        const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0);
        const d = x.getImageData(0, 0, i.width, end).data; let off = 0; for (let j = 0; j < d.length; j++) if (j % 4 < 3) off = Math.max(off, Math.abs(d[j] - want[j % 4]));
        return { off, min: Math.min(...[...document.querySelectorAll(sel)].filter(e => e.checkVisibility()).map(e => Math.round(e.getBoundingClientRect().top))), strip: document.querySelectorAll('#topbar-tone').length };
      }, [shot, top + 3, want, sel]);
      check(`${name} ${n}: ขอบบนสีเดียว ปุ่มอยู่ใต้แถบ`, o.off <= 2 && o.strip === 1 && o.min >= top + 9, JSON.stringify(o));
    };
    await see('home', '#pane-home button');
    await p.evaluate(() => { location.hash = '#/tasks'; }); await wait(1000); await see('tasks', '.hb-search');
    await p.evaluate(() => { const g = document.getElementById('page'); g.append(Object.assign(document.createElement('i'), { id: 'x-tall', style: 'display:block;height:900px' })); g.scrollTop = 150; }); await wait(400); await see('tasks-scroll', '#nav a'); await p.evaluate(() => { document.getElementById('page').scrollTop = 0; document.getElementById('x-tall').remove(); });
    await p.evaluate(() => { location.hash = '#/room'; }); await wait(1000);
    await p.evaluate(() => { const d = document.createElement('header'); d.className = 'rm-cover rm2'; d.innerHTML = '<div class="rm2-ph has"><img src="assets/klang/cover-class.jpg" alt=""><div class="rm2-cir"><button class="rm2-c">Q</button></div></div>'; document.getElementById('page').prepend(d); }); await wait(400); await see('room', '.rm2-c'); check(`${name} ห้อง: ปกเริ่มที่ขอบบนของหน้า`, await p.evaluate(() => Math.abs(document.querySelector('.rm2-ph').getBoundingClientRect().top) <= 1));
    await p.evaluate(() => { location.hash = '#/me'; }); await wait(1000); await see('me', '#page button');
    check(`${name}: ไม่มี error`, !er.length, er.join()); await ctx.close();
  })));
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
