// แบบสอบถาม /study/ ในเบราว์เซอร์จริง · เซิร์ฟเวอร์จำลอง ไม่ต่อเน็ต · node tests/study.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2], BASE = 'https://sabaii.test/study/';
const CSP = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers.find(h => h.source.startsWith('/study/')).headers.find(h => h.key === 'Content-Security-Policy').value;
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' && !ok ? '  — ' + x : ''}`); };
(async () => {
  const b = await chromium.launch(), sent = [], net = { status: 204, body: '' };
  const open = async (q = '', t = 'light') => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, colorScheme: t, isMobile: true, hasTouch: true });
    await ctx.route('**/*', r => {
      const u = new URL(r.request().url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (u.host === 'sabaii.test') { let f = path.join(ROOT, u.pathname); if (f.endsWith('/')) f += 'index.html'; return fs.existsSync(f) ? r.fulfill({ contentType: { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' }[path.extname(f)] || 'text/html', headers: { 'content-security-policy': CSP }, body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); }
      if (!u.host.endsWith('supabase.co')) return r.abort();
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
      sent.push([u.host.slice(0, 4), u.pathname.split('/').pop(), r.request().postDataJSON()]); const main = u.host.startsWith('mojd');
      return r.fulfill({ status: main ? net.status : 201, headers: cors, contentType: 'application/json', body: main ? net.body : '' });
    });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text())) p.errs.push(m.text()); }); await p.goto(BASE + q); return p;
  };
  const h = p => p.locator('h1, h2').first().innerText(), shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const step = p => p.locator('.segs').getAttribute('aria-label'), go = async (p, act) => { const was = await step(p); await act(); await p.waitForFunction(w => document.querySelector('.segs')?.getAttribute('aria-label') !== w, was); };
  const tap = (p, name) => go(p, () => p.getByRole('button', { name, exact: true }).click()), next = p => go(p, () => p.locator('.go').click()), big = p => p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('button,a,input')].filter(b => b.getBoundingClientRect().height < 44).length]);
  try {
    let p = await open('?src=app'); await shot(p, 'study-start'); await p.getByRole('button', { name: 'เริ่ม' }).click(); check('ในแอป: เริ่มที่หน้าจอแรก ภาพขึ้นจริง', await step(p) === 'ข้อ 1 จาก 14' && await p.locator('.shot img').evaluate(async i => { await i.decode(); return i.naturalWidth === 624; }), await step(p)); await shot(p, 'study-shot');
    check('ภาพไม่ยืด', await p.locator('.shot img').evaluate(i => Math.abs(i.clientWidth / i.clientHeight - 624 / 1350) < .01)); check('ปุ่มกดง่าย ไม่ล้นจอ', String(await big(p)) === '0,0', String(await big(p)));
    await p.getByRole('button', { name: 'ไม่ชอบ', exact: true }).click(); check('ไม่ชอบ = ถามต่อว่าตรงไหน', await h(p) === 'ไม่ชอบตรงไหน'); await shot(p, 'study-why'); await tap(p, 'งง');
    await go(p, async () => { const b = p.getByRole('button', { name: 'ชอบ', exact: true }); await b.dblclick(); }); check('กดรัวไม่ข้ามข้อ', await step(p) === 'ข้อ 3 จาก 14', await step(p));
    await go(p, () => p.getByRole('button', { name: 'ย้อนกลับ' }).click()); check('ย้อนกลับ: คำตอบเดิมยังเลือกอยู่', await p.locator('.love').getAttribute('aria-pressed') === 'true'); await tap(p, 'ชอบ');
    await tap(p, 'ไม่เคยใช้'); await tap(p, 'เฉย ๆ'); await tap(p, 'ชอบ'); await tap(p, 'ชอบ'); await shot(p, 'study-best'); await tap(p, 'สมุด'); check('หน้าที่เลือกตามมาในข้อถัดไป', /notebook/.test(await p.locator('.peek img').getAttribute('src'))); await shot(p, 'study-miss');
    await tap(p, 'เสียดายมาก'); await tap(p, 'น้อยลงเยอะ'); const chip = n => p.getByRole('button', { name: n, exact: true }); await chip('ช้า').click(); await chip('มีบั๊ก').click(); check('เลือกครบ 2 = ข้ออื่นกดไม่ได้', await chip('จดยุ่งยาก').isDisabled()); await chip('ไม่มีเลย').click(); check('ไม่มีเลย = ล้างข้ออื่น', await p.locator('.chip[aria-pressed=true]').count() === 1); await next(p);
    check('ข้อเขียนเอง: ข้ามได้ และปุ่มเปลี่ยนตามที่พิมพ์', await p.locator('.go').innerText() === 'ข้าม' && (await p.fill('#txt', 'ตารางเรียน'), await p.locator('.go').innerText()) === 'ต่อไป'); await shot(p, 'study-wish');
    await p.reload(); check('รีเฟรชแล้วคำตอบยังอยู่', await p.inputValue('#txt') === 'ตารางเรียน'); await next(p); await tap(p, 'ม.4–6'); await tap(p, 'ไม่จ่าย');
    net.status = 400; net.body = '{"code":"54000","message":"x"}'; await p.locator('.go').click(); await p.waitForFunction(() => /ส่งเยอะ/.test(document.querySelector('.err')?.textContent)); check('คนส่งเยอะ = บอกให้รอ ส่งใหม่ได้', await p.locator('.go').isEnabled());
    net.status = 204; net.body = ''; await p.locator('.go').click(); await p.getByText('ขอบคุณ!').waitFor(); await shot(p, 'study-done'); const s = sent.at(-1);
    check('ส่งเข้าฐานข้อมูลหลัก ครบทุกข้อ', s[0] === 'mojd' && s[1] === 'study_send' && s[2].p_source === 'app' && s[2].p_contact === null && JSON.stringify(s[2].p_answers) === JSON.stringify({ v: 3, shots: { home: 'no', listen: 'love', timer: 'skip', library: 'meh', notebook: 'love', room: 'love' }, why: { home: 'confuse' }, best: 'notebook', miss: 'very', less: 'lots', annoy: ['none'], wish: 'ตารางเรียน', level: 'm46', wtp: 'w0' }), JSON.stringify(s));
    check('ในแอป: ไม่มีข้อผิดพลาด', !p.errs.length, p.errs.join(' | ')); await p.context().close();

    net.status = 404; net.body = '{"code":"PGRST202"}'; p = await open('?src=line', 'dark'); await shot(p, 'study-start-dark'); await p.getByRole('button', { name: 'เริ่ม' }).click(); await tap(p, 'เลิกแล้ว'); check('เลิกใช้ = ถามเหตุผลต่อ', await h(p) === 'ทำไมถึงเลิก'); await p.getByRole('button', { name: 'ลืมเปิด' }).click(); await next(p);
    check('คนไม่ใช้: ถามว่าอยากใช้ไหม', await p.locator('.feel button').count() === 3 && await p.getByRole('button', { name: 'อยากใช้', exact: true }).isVisible()); await shot(p, 'study-shot-dark'); for (let k = 0; k < 6; k++) await tap(p, 'อยากใช้'); await tap(p, 'ห้อง'); await tap(p, '1–2 ครั้ง'); await p.getByRole('button', { name: 'ผัดไปเรื่อย' }).click(); await shot(p, 'study-pains-dark'); await next(p); await tap(p, 'ม.1–3'); await tap(p, '30–49 บาท');
    await p.fill('#cval', ' @me '); await p.locator('.go').click(); await p.getByText('ขอบคุณ!').waitFor(); const o = sent.at(-1); check('ยังไม่รัน 0042 = เข้าโปรเจกต์เดิมแทน ไม่หาย', o[0] === 'yunb' && o[2].answers.quit[0] === 'forget' && o[2].contact === '@me' && o[2].consent === true, JSON.stringify(o));
    await p.getByRole('button', { name: 'ตอบอีกคน' }).click(); check('ตอบอีกคน = เริ่มใหม่หมด', await p.evaluate(() => JSON.parse(localStorage.study_v3).a.uses === undefined)); check('คนทั่วไป: ไม่มีข้อผิดพลาด', !p.errs.length, p.errs.join(' | ')); await p.context().close();
    p = await open(); for (const [w, ht] of [[320, 568], [390, 560], [844, 390], [1280, 800]]) { await p.setViewportSize({ width: w, height: ht }); await p.evaluate(() => localStorage.setItem('study_v3', '{"a":{"uses":"now"},"i":7}')); await p.reload(); const z = await p.locator('.pick button').last().evaluate(e => { e.scrollIntoView(); const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; }); check(`จอ ${w}x${ht}: ถึงตัวเลือกสุดท้าย ไม่ล้น`, z); }
    await p.goto('about:blank'); await p.goto(BASE + '#team'); await p.waitForURL(/team\.html/); check('ผลชุดเก่ายังเปิดได้ด้วยรหัสทีม', await p.locator('#code').isVisible() && !p.errs.length, p.errs.join(' | ')); await p.context().close();
  } catch (e) { bad++; console.log('ตก    ล้มกลางทาง — ' + e.message); } finally { await b.close(); }
  console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
