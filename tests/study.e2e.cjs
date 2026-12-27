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
      if (u.host === 'sabaii.test') { let f = path.join(ROOT, u.pathname); if (f.endsWith('/')) f += 'index.html'; return fs.existsSync(f) ? r.fulfill({ contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html', headers: { 'content-security-policy': CSP }, body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); }
      if (!u.host.endsWith('supabase.co')) return r.abort();
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
      sent.push([u.host.slice(0, 4), u.pathname.split('/').pop(), r.request().postDataJSON()]); const main = u.host.startsWith('mojd');
      return r.fulfill({ status: main ? net.status : 201, headers: cors, contentType: 'application/json', body: main ? net.body : '' });
    });
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text())) p.errs.push(m.text()); }); await p.goto(BASE + q); return p;
  };
  const h = p => p.locator('#screen h1, #screen h2').innerText(), next = p => p.locator('#next').click(), shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const pick = async (p, name) => { const was = await h(p); await p.getByLabel(name, { exact: true }).check({ force: true }); if (await p.locator('#screen input[type=checkbox]').count()) await next(p); await p.waitForFunction(w => document.querySelector('#screen h2')?.textContent !== w, was); };
  try {
    let p = await open('?src=app'); check('ในแอป: หัวข้อถามเรื่องแอป', /ช่วยได้จริงไหม/.test(await h(p))); await shot(p, 'study-app'); await next(p); check('ในแอป: 8 ข้อ', /ข้อ 1 จาก 8/.test(await p.locator('.kick').innerText()));
    await next(p); check('ไม่เลือก = บอกให้เลือก', /แตะเลือกคำตอบก่อน/.test(await p.locator('#err').innerText()));
    await pick(p, 'ม.4–6'); await shot(p, 'study-feat'); await pick(p, 'จดงานและดูวันส่ง'); await pick(p, 'น้อยลงมาก'); await pick(p, 'เสียดายมาก'); await pick(p, 'ไม่มี');
    check('ข้อเขียนเอง: ข้ามได้ และปุ่มเปลี่ยนตามที่พิมพ์', await p.locator('#next').innerText() === 'ข้าม' && (await p.fill('#txt', 'ตารางเรียน'), await p.locator('#next').innerText()) === 'ต่อไป'); await shot(p, 'study-wish');
    await p.reload(); check('รีเฟรชแล้วคำตอบยังอยู่', await p.inputValue('#txt') === 'ตารางเรียน'); await next(p); await pick(p, 'ไม่จ่าย ใช้แค่แบบฟรี');
    net.status = 400; net.body = '{"code":"54000","message":"x"}'; await next(p); await p.waitForFunction(() => /พร้อมกันเยอะ/.test(document.getElementById('err').textContent)); check('คนส่งเยอะ = บอกให้รอ คำตอบไม่หาย', sent.length === 1);
    net.status = 204; net.body = ''; await next(p); await p.getByText('ขอบคุณมาก').waitFor(); const s = sent.at(-1); check('ส่งสำเร็จแล้วไม่มีข้อความเตือนค้าง', await p.locator('#err').innerText() === '');
    check('ส่งเข้าฐานข้อมูลหลัก ครบทุกข้อ', s[0] === 'mojd' && s[1] === 'study_send' && s[2].p_source === 'app' && s[2].p_contact === null && JSON.stringify(s[2].p_answers) === JSON.stringify({ v: 2, level: 'm46', feat: ['task'], less: 'lots', miss: 'very', annoy: ['none'], wish: 'ตารางเรียน', wtp: 'w0' }), JSON.stringify(s)); await shot(p, 'study-done'); check('ไม่มี error (รวม CSP)', !p.errs.length, p.errs.join()); await p.context().close();

    net.status = 404; net.body = '{"code":"PGRST202"}'; p = await open('?src=line', 'dark'); check('คนทั่วไป: หัวข้อเดิม', /ลืมส่ง/.test(await h(p))); await shot(p, 'study-out-dark'); await next(p); await shot(p, 'study-uses-dark');
    await pick(p, 'เคยใช้ แต่เลิกแล้ว'); check('เลิกใช้ = ถามเหตุผลต่อ', /เลิกใช้เพราะอะไร/.test(await h(p))); await pick(p, 'ลืมเปิดแอป'); await pick(p, 'ม.1–3'); await pick(p, 'สมุด หรือกระดาษ'); await pick(p, '1–2 ครั้ง'); await pick(p, 'อ่านสอบไม่ทัน');
    check('เลือกเรื่องเดียว = ข้ามข้อหนักสุด', /อยากได้ข้อไหน/.test(await h(p))); await pick(p, 'เตือนก่อนถึงวันส่ง'); await next(p); await pick(p, '30–49 บาท'); await p.fill('#cval', '@me'); await next(p); await p.getByText('ขอบคุณมาก').waitFor();
    const o = sent.at(-1); check('ยังไม่รัน 0042 = เข้าโปรเจกต์เดิมแทน ไม่หาย', o[0] === 'yunb' && o[2].answers.top === 'exam' && o[2].contact === '@me' && o[2].consent === true, JSON.stringify(o)); check('คนทั่วไป: ไม่มี error', !p.errs.length, p.errs.join()); await p.context().close();
    p = await open('#team'); check('ผลชุดเก่ายังเปิดได้ด้วยรหัสทีม', await p.locator('#code').isVisible()); await p.context().close();
  } catch (e) { bad++; console.log('ตก    ล้มกลางทาง — ' + e.message); } finally { await b.close(); }
  console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
