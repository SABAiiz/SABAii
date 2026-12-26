// 0.99.40 ไอโฟนเต็มจอ (ไอคอนจาก /full/): ไม่มีแถบสี รูปถึงขอบบนจริง ปุ่มไม่มุดใต้เวลา — node tests/full.e2e.cjs
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }, wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' ? '  — ' + x : ''}`); };
(async () => {
  const page = fs.readFileSync(path.join(ROOT, 'full/index.html'), 'utf8');
  check('/full/ ตั้งโหมดเต็มจอ และเปิด /app/?full=1', /status-bar-style" content="black-translucent"/.test(page) && /href="\/full\/manifest\.webmanifest"/.test(page) && (m => m.start_url === '/app/?full=1#home' && m.display === 'fullscreen' && m.icons.every(i => fs.existsSync(path.join(ROOT, i.src.replace('/app/', '')))))(JSON.parse(fs.readFileSync(path.join(ROOT, 'full/manifest.webmanifest'), 'utf8'))));
  check('แอปและหน้าแนะนำตั้งโหมดเต็มจอเอง (0.99.44)', ['index.html', 'landing.html'].every(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">').length === 2));
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  await Promise.all(['dark', 'light'].map(async th => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'th-TH', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    await ctx.addInitScript(t => { localStorage.setItem('sabaii.theme', t); Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); }, th);
    const p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, topMax: 47, bottom: 34, bottomMax: 34 } });
    await p.goto('http://sabaii.test/?full=1#home'); await p.waitForSelector('.tiles'); await wait(1300); await p.locator('#ob-skip').click().catch(() => {}); await wait(5500); // ข้อความต้อนรับหายก่อน
    const meta = () => p.evaluate(() => document.head.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content || '');
    const foot = () => p.locator('.mfoot').innerText();
    const want = 'black-translucent'; check(`${th}: หน้าแอปขอเต็มจอ`, await meta() === want, await meta());
    await p.goto('http://sabaii.test/?x=1#/me/set'); await p.waitForSelector('.mfoot'); await wait(2500);
    check(`${th}: เปิดรอบหลังไม่มี ?full=1 ก็ยังจำได้ · ท้ายหน้าตั้งค่าบอก "เต็มจอ"`, await meta() === want && /· เต็มจอ 47\/844\/844$/.test(await foot()), await foot());
    await p.evaluate(() => { location.hash = '#/home'; }); await wait(900);
    const see = async (n, sel) => {
      const o = await p.evaluate(s => { const top = [...document.querySelectorAll(s)].filter(e => e.checkVisibility()).map(e => Math.round(e.getBoundingClientRect().top)); return { full: document.documentElement.classList.contains('full'), strip: !!document.getElementById('topbar-tone'), edge: document.getElementById('page').style.getPropertyValue('--edge'), min: Math.min(...top) }; }, sel);
      check(`${th} ${n}: ไม่มีแถบ ปุ่มอยู่ใต้เวลา`, o.full && !o.strip && !o.edge && o.min >= 47, JSON.stringify(o));
      if (process.env.SHOT) { await p.evaluate(() => { const d = document.createElement('div'); d.id = 'clk'; d.style = 'position:fixed;top:14px;left:44px;right:30px;z-index:2147483600;color:#fff;font:600 17px sans-serif;display:flex;justify-content:space-between'; d.innerHTML = '<span>21:23</span><span>5G 73</span>'; document.documentElement.append(d); }); await p.screenshot({ path: `${process.env.SHOT}/f-${th}-${n}.png`, clip: { x: 0, y: 0, width: 390, height: 420 } }); await p.evaluate(() => document.getElementById('clk').remove()); }
    };
    await see('home', '#pane-home button');
    await p.evaluate(() => { location.hash = '#/tasks'; }); await wait(900); await see('tasks', '.hb-search');
    check(`${th} คลัง: รูปปกถึงขอบบนสุด`, await p.evaluate(() => document.querySelector('.hb-cover').getBoundingClientRect().top <= 0));
    // 0.99.43 เลื่อนแล้วรูปยังถึงขอบจอ ไม่มีม่านดำ · พ้นรูปแล้วมีม่านกันตัวหนังสือชนเวลา · ไม่มีกล่องทึบแบบ fixed ชิดขอบบนให้ iOS ดูดสี
    const veil = y => p.evaluate(async y => { const g = document.getElementById('page'); g.scrollTop = y; await new Promise(r => setTimeout(r, 450)); return { under: g.classList.contains('under'), y: g.scrollTop, bottom: Math.round(document.querySelector('.hb-cover').getBoundingClientRect().bottom), h: g.getBoundingClientRect().height }; }, y);
    await p.evaluate(() => { document.getElementById('page').append(Object.assign(document.createElement('i'), { id: 'x-tall', style: 'display:block;height:900px' })); });
    const v1 = await veil(150), v2 = await veil(700), vs = await p.evaluate(() => { const c = getComputedStyle(document.getElementById('page'), '::before'); return { blur: c.backdropFilter, mask: c.maskImage, h: c.height, bg: c.backgroundColor, img: c.backgroundImage }; });
    check(`${th}: หลังเวลาเป็นสีพื้นล้วน ขอบคม ไม่เบลอ`, vs.blur === 'none' && vs.mask === 'none' && vs.h === '47px' && vs.bg === 'rgba(0, 0, 0, 0)' && /^linear-gradient\((rgb\([\d, ]+\)), \1\)$/.test(vs.img), JSON.stringify(vs));
    if (process.env.SHOT) { await veil(150); await p.screenshot({ path: `${process.env.SHOT}/s-${th}.png`, clip: { x: 0, y: 0, width: 390, height: 420 } }); } const v3 = await veil(0);
    check(`${th} คลัง เลื่อน: รูปอยู่ใต้เวลา = ไม่มีม่าน · พ้นรูป = มีม่าน`, v1.y === 150 && !v1.under && v2.under && !v3.under && v1.h === 844, JSON.stringify([v1, v2])); await p.evaluate(() => document.getElementById('x-tall').remove());
    const fix = await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.position === 'fixed' && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.top <= 4 && r.height > 10 && r.width > 350 && !/, 0\)$|transparent/.test(c.backgroundColor); }).map(e => e.id || e.className));
    check(`${th}: ไม่มีกล่องทึบ fixed ชิดขอบบน`, !fix.length, fix.join());
    await p.evaluate(() => { location.hash = '#/room'; }); await wait(900);
    await p.evaluate(() => { const d = document.createElement('header'); d.className = 'rm-cover rm2'; d.innerHTML = '<div class="rm2-ph has"><img src="assets/klang/cover-class.jpg" alt=""><div class="rm2-cir"><button class="rm2-c">Q</button></div></div>'; document.getElementById('page').prepend(d); }); await wait(300);
    await see('room', '.rm2-c'); check(`${th} ห้อง: รูปปกถึงขอบบนสุด`, await p.evaluate(() => document.querySelector('.rm2-ph').getBoundingClientRect().top <= 0));
    // 0.99.44 ใส่รูปขาวล้วนแทนรูปปก: ขอบบนต้องยังขาวล้วน = แอปไม่ทำให้มืดหรือมีสี ทั้งสองธีม
    check(`${th}: ไม่มีเงา/แถบสีทับขอบบนของรูป`, await (async () => {
      await p.evaluate(async () => { const k = document.createElement('canvas'); k.width = k.height = 8; const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 8, 8); document.querySelector('.rm2-ph img').src = k.toDataURL(); await new Promise(r => setTimeout(r, 300)); });
      const shot = (await p.screenshot({ clip: { x: 0, y: 0, width: 20, height: 60 } })).toString('base64');
      return p.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data.every(v => v > 250); }, shot);
    })());
    await p.evaluate(() => { location.hash = '#/me'; }); await wait(900); await see('me', '#page button');
    await p.evaluate(async () => { location.hash = '#/home'; const st = window.__sabaii, bl = await (await fetch('assets/klang/cover-class.jpg')).blob(); await st.addTasks([{ title: 'งานรูป', type: 'homework', due_date: '2027-01-01' }]); const t = st.state.tasks.find(t => t.title === 'งานรูป'); await st.addAttachment(t.id, { kind: 'image', blob: bl, mime_type: 'image/jpeg', size: bl.size }); window.__ui.openNotes(t.id); }); await wait(1300); await see('note', '#note-back');
    // 0.99.45 เต็มจอ: เข้า-ออกหน้างาน สลับเมนู ต้องไม่มีใครสั่งเปลี่ยนสีแถบเวลา (ไอโฟนไล่สี = กระพริบ)
    await p.evaluate(() => { window.__tc = []; const m = document.querySelector('meta[name="theme-color"]'); new MutationObserver(() => window.__tc.push(m.content)).observe(m, { attributes: true }); });
    await p.evaluate(() => { const st = window.__sabaii; window.__ui.showDetail?.(); window.__ui.openNotes(st.state.tasks.find(t => t.title === 'งานรูป').id); }); await wait(900);
    const box = await p.locator('.pane-note .fctl button').first().boundingBox(), tc = await ctx.newCDPSession(p), touch = (type, y) => tc.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] });
    await touch('touchStart', box.y + 20); for (let i = 1; i <= 14; i++) { await touch('touchMove', box.y + 20 - (box.y + 16) * i / 14); await wait(16); } await touch('touchEnd'); await wait(900);
    const det = await p.evaluate(() => window.__ui.homeState().detail); for (const r of ['tasks', 'me', 'home']) { await p.evaluate(x => { location.hash = '#/' + x; }, r); await wait(500); }
    check(`${th}: เข้า-ออกหน้างาน สีแถบไม่ถูกสั่งเปลี่ยน`, det && !(await p.evaluate(() => window.__tc.length)), JSON.stringify([det, await p.evaluate(() => window.__tc)]));
    // 0.99.44 ไอคอนที่เพิ่มจาก /app/ ตรง ๆ ก็เต็มจอ
    const cdp = await ctx.newCDPSession(p), inset = top => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: 34, bottomMax: 34 } });
    const open = async n => { await p.goto(`http://sabaii.test/?x=${n}#/me/set`); await p.waitForSelector('.mfoot'); await wait(2500); };
    const st = () => p.evaluate(() => ({ full: document.documentElement.classList.contains('full'), strip: !!document.getElementById('topbar-tone'), edge: document.documentElement.style.getPropertyValue('--edge') }));
    const isF = o => o.full && !o.strip && !o.edge;
    await p.evaluate(() => localStorage.removeItem('sabaii.full')); await open(2);
    check(`${th}: ไอคอนปกติที่ไอโฟนเปิดเต็มจอให้`, await meta() === want && isF(await st()) && /· เต็มจอ$/.test(await foot()), await foot());
    await inset(0); await open(3); check(`${th}: iOS ไม่บอก inset แต่หน้าสูงเต็มเครื่อง = เต็มจอ`, isF(await st()), JSON.stringify(await st()));
    await p.setViewportSize({ width: 390, height: 797 }); await open(4); const old = await st();
    check(`${th}: ไอคอนเก่าที่ไอโฟนกันแถบเวลาไว้ = แถบสีเดิม`, !old.full && old.strip && !!old.edge && /เต็มจอไม่ติด 0\/797\/\d+$/.test((await foot()).trim()), JSON.stringify(old) + (await foot()));
    await p.setViewportSize({ width: 390, height: 844 }); await wait(400); check(`${th}: รู้ทีหลังว่าเต็มจอ = ถอดแถบ`, isF(await st()), JSON.stringify(await st()));
    const flip = await p.evaluate(() => { const r = []; localStorage.setItem('sabaii.full', '1'); localStorage.removeItem('sabaii.theme'); r.push(window.sabaiiTheme.pref()); window.sabaiiTheme.apply('light'); r.push(window.sabaiiTheme.pref()); return r.join(); });
    check(`${th}: ไอคอน /full/ เริ่มที่มืด เลือกสว่างเองได้`, flip === 'dark,light', flip);
    check(`${th}: ไม่มี error`, !er.length, er.join()); await ctx.close();
  }));
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
