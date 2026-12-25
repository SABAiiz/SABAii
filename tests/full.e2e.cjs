// 0.99.40 ไอโฟนเต็มจอ (ไอคอนจาก /full/): ไม่มีแถบสี รูปถึงขอบบนจริง ปุ่มไม่มุดใต้เวลา — node tests/full.e2e.cjs
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }, wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' ? '  — ' + x : ''}`); };
(async () => {
  const page = fs.readFileSync(path.join(ROOT, 'full/index.html'), 'utf8');
  check('/full/ ตั้งโหมดเต็มจอ และเปิดแอปจาก manifest เดิม', /status-bar-style" content="black-translucent"/.test(page) && /href="\/app\/manifest\.webmanifest"/.test(page) && !fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('black-translucent'));
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  await Promise.all(['dark', 'light'].map(async th => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'th-TH', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    await ctx.addInitScript(t => { localStorage.setItem('sabaii.theme', t); Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); }, th);
    const p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, topMax: 47, bottom: 34, bottomMax: 34 } });
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(1300); await p.locator('#ob-skip').click().catch(() => {}); await wait(5500); // ข้อความต้อนรับหายก่อน
    const see = async (n, sel) => {
      const o = await p.evaluate(s => { const top = [...document.querySelectorAll(s)].filter(e => e.checkVisibility()).map(e => Math.round(e.getBoundingClientRect().top)); return { full: document.documentElement.classList.contains('full'), strip: !!document.getElementById('topbar-tone'), edge: document.getElementById('page').style.getPropertyValue('--edge'), min: Math.min(...top) }; }, sel);
      check(`${th} ${n}: ไม่มีแถบ ปุ่มอยู่ใต้เวลา`, o.full && !o.strip && !o.edge && o.min >= 47, JSON.stringify(o));
      if (process.env.SHOT) { await p.evaluate(() => { const d = document.createElement('div'); d.id = 'clk'; d.style = 'position:fixed;top:14px;left:44px;right:30px;z-index:2147483600;color:#fff;font:600 17px sans-serif;display:flex;justify-content:space-between'; d.innerHTML = '<span>21:23</span><span>5G 73</span>'; document.documentElement.append(d); }); await p.screenshot({ path: `${process.env.SHOT}/f-${th}-${n}.png`, clip: { x: 0, y: 0, width: 390, height: 420 } }); await p.evaluate(() => document.getElementById('clk').remove()); }
    };
    await see('home', '#pane-home button');
    await p.evaluate(() => { location.hash = '#/tasks'; }); await wait(900); await see('tasks', '.hb-search');
    check(`${th} คลัง: รูปปกถึงขอบบนสุด`, await p.evaluate(() => document.querySelector('.hb-cover').getBoundingClientRect().top <= 0));
    await p.evaluate(() => { location.hash = '#/room'; }); await wait(900);
    await p.evaluate(() => { const d = document.createElement('header'); d.className = 'rm-cover rm2'; d.innerHTML = '<div class="rm2-ph has"><img src="assets/klang/cover-class.jpg" alt=""><div class="rm2-cir"><button class="rm2-c">Q</button></div></div>'; document.getElementById('page').prepend(d); }); await wait(300);
    await see('room', '.rm2-c'); check(`${th} ห้อง: รูปปกถึงขอบบนสุด`, await p.evaluate(() => document.querySelector('.rm2-ph').getBoundingClientRect().top <= 0));
    await p.evaluate(() => { location.hash = '#/me'; }); await wait(900); await see('me', '#page button');
    await p.evaluate(async () => { location.hash = '#/home'; const st = window.__sabaii, bl = await (await fetch('assets/klang/cover-class.jpg')).blob(); await st.addTasks([{ title: 'งานรูป', type: 'homework', due_date: '2027-01-01' }]); const t = st.state.tasks.find(t => t.title === 'งานรูป'); await st.addAttachment(t.id, { kind: 'image', blob: bl, mime_type: 'image/jpeg', size: bl.size }); window.__ui.openNotes(t.id); }); await wait(1300); await see('note', '#note-back');
    check(`${th}: ไม่มี error`, !er.length, er.join()); await ctx.close();
  }));
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
