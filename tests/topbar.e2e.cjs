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
      const k = seen.map(x => x.includes('html rgb(255, 255, 255)') ? 'ขาว' : 'มืด').filter((x, n, a) => x !== a[n - 1]);
      check('มืด: เปิดแอป ขาวแล้วเป็นมืดทีเดียว ไม่สลับไปมา', k[0] === 'ขาว' && k.length <= 2, k.join(' → '));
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
  // 0.99.42 ไอโฟน: แถบที่ให้ iOS ดูดสี ใส่ครั้งเดียวแล้วต้องนิ่ง เปลี่ยนเฉพาะตอนสลับธีม
  await Promise.all(['dark', 'light'].map(async theme => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 797 }, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await ctx.addInitScript(t => { localStorage.setItem('sabaii.theme', t); Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }); }, theme);
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(1500); await p.locator('#ob-skip').click().catch(() => {}); await wait(900);
    // 0.99.42 แถบชิ้นเดียว สีเดียว ไม่ว่าทำอะไร: จับทุกครั้งที่มีการใส่/ถอดแถบ หรือแก้ theme-color
    await p.evaluate(() => { window.__chg = []; window.__one = document.getElementById('topbar-tone'); new MutationObserver(l => l.forEach(m => [...m.addedNodes, ...m.removedNodes].forEach(n => n.id === 'topbar-tone' && window.__chg.push(n.dataset.c)))).observe(document.documentElement, { childList: true }); new MutationObserver(() => window.__chg.push('meta')).observe(document.querySelector('meta[name="theme-color"]'), { attributes: true }); });
    const same = async name => { await wait(500); const o = await p.evaluate(() => { const e = window.__one; return { live: e.isConnected, c: getComputedStyle(e).backgroundColor, chg: window.__chg.join() }; });
      check(`${theme} ${name}: แถบชิ้นเดิม สีเดิม`, o.live && !o.chg && o.c === (theme === 'dark' ? 'rgb(13, 16, 21)' : 'rgb(255, 255, 255)'), JSON.stringify(o)); };
    for (const r of ['home', 'tasks', 'room', 'me']) { await p.evaluate(x => { location.hash = '#/' + x; }, r); await same('#/' + r); }
    // 0.99.39 ปกห้องเป็นรูป + สลับเมนูไปมา: แถบใช้สีหน้า ไม่ใช่สีเฉลี่ยของรูป
    await p.evaluate(() => { location.hash = '#/room'; }); await wait(1200);
    await p.evaluate(() => { const d = document.createElement('div'); d.className = 'rm-cover rm2'; d.innerHTML = '<div class="rm2-ph has"><img src="assets/klang/cover-class.jpg" alt=""></div>'; const pg = document.getElementById('page'); pg.prepend(d); d.style.marginTop = -d.getBoundingClientRect().top + 'px'; });
    await same('ห้องมีรูปปก'); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${theme}-room.png` });
    for (const r of ['tasks', 'home', 'tasks', 'room', 'me']) { await p.locator(`#nav a[data-r="${r}"]`).tap(); await wait(600); if (r === 'tasks' && process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${theme}-tasks.png` }); }
    await same('สลับเมนู'); await p.evaluate(() => { location.hash = '#/tasks'; }); await wait(600); await p.evaluate(() => { document.getElementById('page').scrollTop = 400; }); await same('เลื่อนหน้าคลัง');
    await p.evaluate(() => { document.body.append(Object.assign(document.createElement('div'), { id: 'x-veil', style: 'position:fixed;inset:0;z-index:999;background:rgba(200,30,30,.6)' })); }); await same('ม่านสีทับทั้งจอ'); await p.evaluate(() => { document.getElementById('x-veil').remove(); });
    await p.evaluate(async () => { const st = window.__sabaii; await st.addTasks([{ title: 'งานสี', type: 'homework', due_date: '2020-01-01' }]); window.__ui.openNotes(st.state.tasks.find(t => t.title === 'งานสี').id); }); await same('หน้าโน้ตของงาน');
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${theme}.png` });
    // 0.99.36 งานวิชาไทย (แดง) + รูปกระดาษเทา: พื้นใต้รูปไม่ใช่สีวิชา · แถบไม่เปลี่ยน
    await p.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 900, 0); g.addColorStop(0, '#97a2ab'); g.addColorStop(1, '#a9b2ba'); x.fillStyle = g; x.fillRect(0, 0, 900, 1200);
      x.strokeStyle = '#33383d'; x.lineWidth = 5; for (let y = 60; y < 1200; y += 70) x.strokeRect(70, y, 700, 46);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)), st = window.__sabaii;
      await st.addTasks([{ title: 'ชีทไทย', type: 'homework', due_date: '2020-01-01', subject_id: st.state.subjects.find(s => /ไทย/.test(s.name)).id }]);
      const t = st.state.tasks.find(t => t.title === 'ชีทไทย'); await st.addAttachment(t.id, { kind: 'image', blob, mime_type: 'image/jpeg', size: blob.size }); window.__ui.openNotes(t.id);
    }); await wait(1300);
    const cdp = await ctx.newCDPSession(p), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] });
    const b0 = await p.locator('.pane-note .fctl button').first().boundingBox(); await touch('touchStart', b0.y + 20); for (let i = 1; i <= 14; i++) { await touch('touchMove', b0.y + 20 - (b0.y + 16) * i / 14); await wait(16); } await touch('touchEnd'); await wait(700);
    await same('หน้างานมีรูปชีท');
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${theme}-sheet.png` });
    const fsc = await p.evaluate(() => document.getElementById('sheet').style.getPropertyValue('--fsc')), n = (fsc.match(/\d+/g) || [0, 255]).map(Number);
    check(`${theme} ชีทกระดาษ: พื้นไม่ติดสีวิชา`, await p.evaluate(() => window.__ui.homeState().detail) && Math.max(...n) - Math.min(...n) < 40, fsc);
    await p.locator('.pane-note .fpane').evaluate(e => { e.scrollTop = 60; }); await same('เลื่อนในรูป'); await p.evaluate(() => { location.hash = '#/me'; }); await same('ออกจากงานที่มีรูป');
    await p.evaluate(t => window.sabaiiTheme.apply(t), theme === 'dark' ? 'light' : 'dark'); await wait(500);
    check(`${theme} สลับธีม: เปลี่ยนครั้งเดียว ไม่มีช่วงที่แถบหาย`, await p.evaluate(() => { const e = document.querySelectorAll('#topbar-tone'); return e.length === 1 && e[0] !== window.__one && window.__chg.filter(c => c !== 'meta').length === 2 && e[0].dataset.c === document.querySelector('meta[name="theme-color"]').content; }), await p.evaluate(() => window.__chg.join()));
    check(`${theme}: ไม่มี error`, !errors.length, errors.join()); await ctx.close();
  }));
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
