// 0.99.37 รูปในหน้างาน: ที่ว่างรอบรูปต่อเนื่องกับขอบรูป ไม่มีรอยตัด · รูปพื้นขาวปุ่มบนอ่านออก — node tests/photo-edge.e2e.cjs (SHOT=โฟลเดอร์ = เก็บภาพ)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra !== '' ? '  — ' + extra : ''}`); };
// ชื่อ, กว้าง, สูง, ปุ่มบนต้องเป็นสีเข้มไหม
const PICS = [['โลโก้พื้นดำ', 900, 900, false], ['โลโก้พื้นขาว', 900, 900, true], ['รูปถ่าย', 1200, 900, false], ['ชีทสูง', 900, 1500, true]];
(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  for (const [theme, size] of [['light', 'phone'], ['dark', 'phone'], ['light', 'tablet']]) {
    const tab = size === 'tablet', W = tab ? 1024 : 390, H = tab ? 768 : 844;
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: process.env.SHOT ? 2 : 1, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    await ctx.addInitScript(([t, tab]) => { localStorage.setItem('sabaii.theme', t); if (tab) localStorage.setItem('sabaii.size', 'tablet'); }, [theme, tab]);
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(900); await p.locator('#ob-skip').click().catch(() => {}); await wait(5500); // รอป้าย "พร้อมแล้ว" หาย
    for (const [name, w, h, ink] of PICS) {
      const tag = `${theme} ${size} ${name}`;
      await p.evaluate(async ([name, w, h]) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
        if (name.startsWith('โลโก้')) { x.fillStyle = name.endsWith('ดำ') ? '#000' : '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#0A4DF1'; x.fillRect(w * .2, h * .2, w * .6, h * .28); x.fillStyle = '#0B2A7A'; x.fillRect(w * .2, h * .52, w * .6, h * .28); }
        else if (name === 'รูปถ่าย') { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#2f5d46'); g.addColorStop(.5, '#3f7a5b'); g.addColorStop(1, '#6b4a2f'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = '#e8efe9'; x.lineWidth = 6; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(60, 40 + i * 100); x.bezierCurveTo(300, i * 100, 500, 90 + i * 100, 1000, 40 + i * 100); x.stroke(); } x.fillStyle = '#c9b18a'; x.fillRect(0, 0, 90, h); }
        else { x.fillStyle = '#f4f3ef'; x.fillRect(0, 0, w, h); x.fillStyle = '#333'; for (let y = 90; y < h; y += 60) x.fillRect(80, y, 500 + y % 240, 12); }
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)), st = window.__sabaii;
        await st.addTasks([{ title: name, type: 'homework', due_date: '2020-01-01' }]);
        const t = st.state.tasks.find(t => t.title === name); await st.addAttachment(t.id, { kind: 'image', blob, mime_type: 'image/jpeg', size: blob.size }); window.__ui.openNotes(t.id);
      }, [name, w, h]); await wait(2200);
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${tag.replace(/ /g, '-')}.png` });
      const o = await p.evaluate(n => { const it = [...document.querySelectorAll('#stage .npage[data-id]')].find(e => window.__sabaii.state.tasks.find(t => t.id === e.dataset.id)?.title === n).querySelector('.nitem.photo'), r = it.querySelector('.nph').getBoundingClientRect(), s = document.getElementById('sheet').getBoundingClientRect(); return { cls: it.className, top: r.top, bottom: r.bottom, left: r.left, sheet: s.top, ink: document.body.classList.contains('nv-ink'), btn: getComputedStyle(document.getElementById('note-back')).color }; }, name);
      check(`${tag}: ปุ่มบน${ink ? 'สีเข้ม' : 'สีขาว'}`, o.ink === ink && (o.btn === 'rgb(22, 18, 58)') === ink, o.btn);
      // รอยตัด = สีเฉลี่ยของแถวเปลี่ยนวูบตรงเส้นขอบรูป
      const jump = async (y, from, to) => {
        const b = (await p.screenshot({ clip: { x: from, y: Math.round(y) - 5, width: to - from, height: 10 } })).toString('base64');
        return p.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = i.width; c.height = i.height; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, half = c.height / 2; let sum = 0;
          for (let px = 0; px < c.width; px++) { let g = 0; for (let k = 0; k < 3; k++) g = Math.max(g, Math.abs(d[((half - 3) * c.width + px) * 4 + k] - d[((half + 2) * c.width + px) * 4 + k])); sum += g; } return Math.round(sum / c.width); }, b);
      };
      const flat = name.startsWith('โลโก้');
      if (tab && !flat) continue;
      if (o.top > 90) { const v = await jump(o.top, 20, W - 40); check(`${tag}: ขอบบนไม่มีรอยตัด`, v <= 6, v); }
      if (o.bottom < o.sheet - 8) { const v = await jump(o.bottom, 20, W - 40); check(`${tag}: ขอบล่างไม่มีรอยตัด`, v <= 6, v); }
    }
    check(`${theme} ${size}: ไม่มี error`, !errors.length, errors.join()); await ctx.close();
  }
  await browser.close(); console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
