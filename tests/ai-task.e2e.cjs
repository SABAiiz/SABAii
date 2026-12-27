// 0.61 ผู้ช่วย AI จัดงาน + รายละเอียดต่องาน + แชร์ข้อความ/รูปแบบ POST (sw.js → Cache → ?share=1)
//   AI ปลอม: /functions/v1/ai-task ตอบตามข้อความที่ส่งมา · ไม่เรียก Claude จริง
//   node tests/ai-task.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const BASE = 'https://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' }); };
const LINE_MSG = 'ครูฝากบอกนะทุกคน 🙏\nคณิต ทำแบบฝึก 2.3 ข้อ1-10 ลงสมุด เขียนวิธีทำด้วย ส่งพฤหัส\nอังกฤษ workbook p.32-33 ส่ง พรุ่งนี้ ก่อน 4 โมง\nวิทย์ทำรายงานกลุ่มเรื่องพืช 4-5 คน พิมพ์ A4 ส่งใน classroom 20 ธ.ค.';

const calls = [];
function fakeAI(body) {
  calls.push(body);
  const one = (o = {}) => ({ status: 200, body: { note: '', tasks: [{ title: body.text, subject: '', type: 'homework', due_date: '', due_time: '', details: '', ...o }] } });
  if (/quota/.test(body.text)) return { status: 403, body: { message: 'วันนี้ใช้ AI ครบแล้ว พรุ่งนี้ใช้ได้อีกนะ', limit: true } };
  if (/ใบงาน 9/.test(body.text)) return one({ title: 'ใบงานที่ 9', subject: 'คณิตศาสตร์', due_date: ymd(1), details: '• ทำในสมุด' });
  if (/ใบงาน7/.test(body.text)) return one({ title: 'ใบงานที่ 7', subject: 'คณิตศาสตร์', due_date: ymd(2), details: '• ทำใบงานที่ครูแจกในคาบ\n• ส่งพรุ่งนี้' });
  if (/ครูฝาก/.test(body.text)) return { status: 200, body: { note: '', tasks: [
    { title: 'แบบฝึก 2.3 ข้อ 1–10', subject: 'คณิตศาสตร์', type: 'homework', due_date: ymd(3), due_time: '', details: '• ทำลงสมุด\n• เขียนวิธีทำด้วย' },
    { title: 'Workbook หน้า 32–33', subject: 'อังกฤษ', type: 'homework', due_date: ymd(1), due_time: '16:00', details: '• ส่งก่อน 16:00\n• ทำในเล่ม' },
    { title: 'รายงานกลุ่มเรื่องพืช', subject: 'วิทยาศาสตร์', type: 'project', due_date: ymd(5), due_time: '', details: '• กลุ่ม 4–5 คน\n• พิมพ์ A4\n• ส่งใน Classroom' }] } };
  return one();
}

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); } catch {} }, JSON.stringify(SESSION));
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await ctx.route('https://*.supabase.co/**', async r => {
    const req = r.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (p === '/functions/v1/ai-task') { await wait(300); const o = fakeAI(req.postDataJSON() || {}); return r.fulfill({ status: o.status, contentType: 'application/json', headers: cors, body: JSON.stringify(o.body) }); }
    r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: p === '/rest/v1/rpc/sync_push' ? '0' : '[]' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = async n => { if (SHOTS) { await wait(300); await page.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const tasks = () => page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at).map(t => ({ title: t.title, description: t.description, due_date: t.due_date, due_time: t.due_time, type: t.type, subject: window.__sabaii.state.subjects.find(s => s.id === t.subject_id)?.name || null })));

  await page.goto(BASE + '#/home'); await page.waitForFunction(() => window.__sabaii?.state); await wait(500);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }
  await page.evaluate(() => window.__sabaii.addTasks([{ title: 'a', subject_name: 'คณิตศาสตร์' }, { title: 'b', subject_name: 'ภาษาอังกฤษ' }, { title: 'c', subject_name: 'วิทยาศาสตร์' }]));
  await page.evaluate(() => { for (const t of window.__sabaii.state.tasks) window.__sabaii.store?.removeTask?.(t.id); });
  await wait(300);
  const base = (await tasks()).length;

  // 1) พิมพ์ชื่อสั้น ๆ → หยุดพิมพ์ → AI เติมวิชา วันส่ง รายละเอียดให้เอง (ไม่มีปุ่ม ไม่มีป้าย AI · ชื่อตามที่พิมพ์)
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'ใบงาน7'); await wait(200);
  check('ไม่มีปุ่ม AI / ไม่มีคำว่า AI ในกล่อง', await page.locator('#add-ai').count() === 0 && !(await page.locator('.modal, .sheet, body').first().innerText()).includes('AI'));
  check('งานเดียว: ไม่โชว์ชื่อซ้ำใต้ช่องพิมพ์', await page.locator('.qpreview .qrow b').count() === 0);
  await shot('ai-01-typed');
  await wait(1700);
  check('หยุดพิมพ์ → ถาม AI เอง 1 ครั้ง (พร้อมวิชาของนักเรียน + วันนี้)', calls.length === 1 && calls[0].subjects?.includes('คณิตศาสตร์') && /^\d{4}-\d{2}-\d{2}$/.test(calls[0].today || ''));
  check('AI เลือกวิชาคณิต + วันส่งให้ (ชิปติดเอง)', (await page.locator('.qchip[aria-pressed="true"]').allTextContents()).join('|').includes('คณิต'));
  check('รายละเอียดเป็นตัวหนังสือธรรมดา · ไม่มีบรรทัดวันส่งซ้ำ · ไม่มีขั้นตอนที่ AI แต่ง', (await page.locator('.qdesc-v').innerText()).includes('ทำใบงานที่ครูแจก') && !(await page.locator('.qdesc-v').innerText()).includes('ส่งพรุ่งนี้') && !(await page.locator('.qpreview').innerText()).includes('☐'));
  await shot('ai-02-filled');
  await page.click('.qdesc-v'); await wait(150);
  await page.fill('.qdesc', (await page.inputValue('.qdesc')) + '\nส่งที่โต๊ะครู');
  await page.click('#add-save'); await wait(700);
  let t = await tasks();
  const t1 = t.find(x => x.title === 'ใบงาน7');
  check('บันทึก: ชื่อตามที่พิมพ์ · วิชา · วันส่ง · รายละเอียดที่แก้เอง', t1 && t1.subject === 'คณิตศาสตร์' && t1.due_date === ymd(2) && t1.description === '• ทำใบงานที่ครูแจกในคาบ\nส่งที่โต๊ะครู', JSON.stringify(t1));

  // 2) เลือกชิปเองก่อน AI ตอบ = ของผู้ใช้ชนะ · AI ไม่รู้วัน → ใช้วันที่ตัวแกะในเครื่องอ่านได้
  calls.length = 0;
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'ใบงาน7'); await wait(100);
  await page.locator('.qchip', { hasText: 'ไทย' }).first().click(); await wait(1800);
  check('แตะวิชาเองก่อน AI ตอบ → ยังเป็นวิชาที่เลือกเอง', (await page.locator('.qchip[aria-pressed="true"]').allTextContents()).join('|').includes('ไทย'));
  await page.keyboard.press('Escape'); await wait(300);
  if (await page.locator('.btn', { hasText: 'ทิ้ง' }).count()) await page.locator('.btn', { hasText: 'ทิ้ง' }).first().click();
  await wait(600); await page.goto(BASE + '#/home'); await wait(300);
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text'); await wait(400);
  await page.fill('#add-text', 'คณิต ใบงาน 8 ส่งพรุ่งนี้'); await wait(1700);
  check('AI ไม่รู้วิชา/วัน → ใช้ที่ตัวแกะอ่านได้ (คณิต · พรุ่งนี้)', (await page.locator('.qchip[aria-pressed="true"]').allTextContents()).join('|').includes('พรุ่งนี้') && (await page.locator('.qchip[aria-pressed="true"]').allTextContents()).join('|').includes('คณิต'));
  check('ไม่มีรายละเอียด → ลิงก์ "+ รายละเอียด"', await page.locator('.qmore').isVisible());
  await page.click('.qmore'); await wait(150);
  await page.fill('.qdesc', 'ทำหน้า 12–13 ส่งในคาบ');
  await shot('ai-03-manual-detail');
  await page.click('#add-save'); await wait(600);
  t = await tasks();
  check('ใส่รายละเอียดเองก็บันทึกได้', t.some(x => x.title.includes('ใบงาน 8') && x.description === 'ทำหน้า 12–13 ส่งในคาบ'));
  await page.goto(BASE + '#/task/' + await page.evaluate(() => window.__sabaii.state.tasks.find(t => t.title.includes('ใบงาน 8'))?.id)); await wait(700);
  check('หน้างานโชว์รายละเอียด', (await page.locator('#page').innerText()).includes('ทำหน้า 12–13'));
  await shot('ai-04-task-page');

  // 3) แชร์ข้อความยาวจาก LINE → AI อ่านเองเลย ไม่ต้องกด
  calls.length = 0;
  await page.goto(BASE + '?share_text=' + encodeURIComponent(LINE_MSG));
  await page.waitForSelector('#add-text', { timeout: 8000 }); await wait(1200);
  const rows = await page.locator('.qpreview .qrow b').allTextContents();
  check('แชร์จาก LINE: AI อ่านเอง (ไม่ต้องกด) แยก 3 งาน ตัดคำทักทายทิ้ง', calls.length === 1 && rows.length === 3 && !rows.some(r => /ครูฝาก/.test(r)), JSON.stringify(rows));
  const dl = await page.locator('.qpreview .qdline').allTextContents();
  check('แต่ละงานมีบรรทัดรายละเอียดสั้น ๆ · ไม่ซ้ำวันส่ง', dl.length === 3 && dl[1] === 'ทำในเล่ม', JSON.stringify(dl));
  await shot('ai-05-line-share');
  await page.locator('.qpreview .qmain').nth(2).click(); await wait(200);
  check('แตะงาน → เห็นรายละเอียดของงานนั้น', (await page.locator('.qdesc-v').innerText()).includes('พิมพ์ A4'));
  await shot('ai-06-line-open');
  await page.click('#add-save'); await wait(800);
  t = await tasks();
  const wb = t.find(x => x.title.startsWith('Workbook'));
  check('บันทึก 3 งาน: เวลาส่ง 16:00 · ประเภทงานกลุ่ม · รายละเอียดครบ', wb?.due_time === '16:00' && wb.description === '• ทำในเล่ม' && t.find(x => x.title.includes('พืช'))?.type === 'project' && t.find(x => x.title.includes('พืช'))?.description.includes('ส่งใน Classroom'), JSON.stringify(wb));

  // 4) แชร์แบบ POST (ข้อความ + รูป จาก LINE/แอปโน้ต): sw.js เก็บไว้ใน Cache → ./?share=1
  calls.length = 0;
  await page.evaluate(async () => {
    const c = await caches.open('sabaii-share'), b = new URL('./', location.href);
    await c.put(new URL('./__share/text', b).href, new Response('ใบงาน7 quiz'));
    const cv = Object.assign(document.createElement('canvas'), { width: 400, height: 300 }); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#123'; g.font = '40px sans-serif'; g.fillText('ใบงาน 7', 60, 150);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.8));
    await c.put(new URL('./__share/image', b).href, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } }));
  });
  await page.goto(BASE + '?share=1');
  await page.waitForSelector('#add-text', { timeout: 8000 }); await wait(1200);
  check('แชร์รูป+ข้อความ: เปิดกล่องพร้อมรูปและข้อความ', await page.locator('.mbody .qimg img').count() === 1 && (await page.inputValue('#add-text')) === 'ใบงาน7 quiz');
  check('รูปที่แชร์มา: AI อ่านรูปด้วย (ส่งรูปไป)', calls.length === 1 && (calls[0].image || '').length > 1000);
  check('อ่านแล้วลบของที่แชร์ออกจากเครื่อง', await page.evaluate(async () => !(await (await caches.open('sabaii-share')).match(new URL('./__share/text', location.href).href))));
  check('ลิงก์สะอาด (ไม่มี ?share=1 ค้าง)', await page.evaluate(() => !location.search));
  await shot('ai-07-share-photo');
  await page.keyboard.press('Escape'); await wait(300);
  if (await page.locator('.btn', { hasText: 'ทิ้ง' }).count()) await page.locator('.btn', { hasText: 'ทิ้ง' }).first().click();

  // 5) AI ใช้ไม่ได้ (โควตาหมด/ล้ม) → เงียบ ๆ ใช้ตัวแกะในเครื่อง · บันทึกได้ปกติ
  await page.goto(BASE + '#/home'); await wait(300);
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'quota test ส่งพรุ่งนี้'); await wait(1800);
  check('AI ใช้ไม่ได้ → ไม่มีข้อความเตือนเด้ง · ยังมีวันส่งจากตัวแกะ · บันทึกได้', !(await page.evaluate(() => document.querySelector('#toast.show')?.textContent || '')) && (await page.locator('.qchip[aria-pressed="true"]').allTextContents()).join('|').includes('พรุ่งนี้') && await page.locator('#add-save').isEnabled());


  // 5b) 0.65 พูดงาน: ฉันพูดเอง → AI จัดชื่อ วิชา วันส่ง รายละเอียด · ครูพูด → แยกหลายงาน + เก็บที่ครูพูดทั้งหมดเป็นโน้ต
  page.once('dialog', d => d.accept().catch(() => {}));
  await page.goto('about:blank'); await page.goto(BASE + '#/home'); await page.waitForFunction(() => window.__sabaii?.state); await wait(500);
  const vBase = (await tasks()).length;
  await page.evaluate(() => { location.hash = '#/add/voice'; }); await page.waitForSelector('.modal.show #add-text'); await wait(600);
  await page.evaluate(() => { const b = [...document.querySelectorAll('.lmode button')].find(x => x.textContent === 'ฉันพูดเอง'); if (b?.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.fill('#add-text', 'เลขใบงาน 9 ส่งพรุ่งนี้นะ'); await wait(1800);
  check('0.65 พูดงาน (ฉันพูดเอง): AI ตั้งชื่องาน + รายละเอียด', /ใบงานที่ 9/.test(await page.textContent('.qpreview')) && /ทำในสมุด/.test(await page.textContent('.qpreview')), await page.textContent('.qpreview'));
  await shot('ai-09-voice-self');
  await page.click('#add-save'); await wait(1200);
  const v1 = (await tasks()).find(t => t.title === 'ใบงานที่ 9');
  check('0.65 พูดงาน → บันทึกพร้อมวิชา วันส่ง รายละเอียด', v1?.subject === 'คณิตศาสตร์' && v1?.due_date === ymd(1) && v1?.description === '• ทำในสมุด', JSON.stringify(v1));
  await page.evaluate(() => { location.hash = '#/home'; }); await wait(300);
  await page.evaluate(() => { location.hash = '#/add/voice'; }); await page.waitForSelector('.modal.show #add-text'); await wait(600);
  await page.evaluate(() => [...document.querySelectorAll('.lmode button')].find(x => x.textContent === 'ครูกำลังสั่งงาน')?.click()); await wait(300);
  await page.fill('#add-text', LINE_MSG); await wait(1800);
  check('0.65 ครูพูด: AI แยก 3 งาน พร้อมรายละเอียด', await page.locator('.qpreview .lrow').count() === 3 && /ทำลงสมุด/.test(await page.textContent('.qpreview')));
  await shot('ai-10-voice-teacher');
  await page.click('#add-save'); await wait(1500);
  const vt = (await tasks()).filter(t => ['แบบฝึก 2.3 ข้อ 1–10', 'Workbook หน้า 32–33', 'รายงานกลุ่มเรื่องพืช'].includes(t.title));
  const notes = await page.evaluate(() => window.__sabaii.state.tasks.filter(t => t.title === 'รายงานกลุ่มเรื่องพืช').flatMap(t => (window.__sabaii.state.attachments || []).filter(a => a.task_id === t.id).map(a => a.text || '')));
  check('0.65 ครูพูด → 3 งาน + รายละเอียด · โน้ตเก็บที่ครูพูดทั้งหมด', vt.length >= 3 && vt.every(t => t.description) && (await tasks()).length === vBase + 4 && (!notes.length || notes.some(n => n.includes('วิทย์ทำรายงานกลุ่ม'))), JSON.stringify(notes).slice(0, 200));

  // 6) 0.62.1 iPhone: คีย์บอร์ดขึ้น (พื้นที่มองเห็นเหลือ 480px) → กล่อง "พิมพ์งาน" ต้องอยู่เหนือคีย์บอร์ด ไม่จมใต้คีย์บอร์ด
  page.once('dialog', d => d.accept().catch(() => {}));
  await page.goto('about:blank'); await page.goto(BASE + '#/home'); await page.waitForFunction(() => window.__sabaii?.state); await wait(500);
  await page.evaluate(() => {
    const t = new EventTarget(); t.height = innerHeight; t.offsetTop = 0; t.width = innerWidth;
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => t });
    window.__kb = h => { t.height = h; t.dispatchEvent(new Event('resize')); };
  });
  await page.evaluate(() => window.__sabaii.addTask ? window.__sabaii.addTask('text') : (location.hash = '#/add/text'));
  await page.waitForSelector('.modal.show #add-text'); await wait(400);
  await page.evaluate(() => window.__kb(480)); await wait(100);
  const kbBox = await page.evaluate(() => { const r = document.querySelector('.modal.show').getBoundingClientRect(); const t = document.querySelector('#add-text').getBoundingClientRect(); return { bottom: Math.round(r.bottom), top: Math.round(r.top), taTop: Math.round(t.top), taBottom: Math.round(t.bottom) }; });
  check('คีย์บอร์ดขึ้น: กล่องพิมพ์งานอยู่เหนือคีย์บอร์ด เห็นช่องพิมพ์', kbBox.bottom <= 481 && kbBox.top >= 0 && kbBox.taTop >= kbBox.top && kbBox.taBottom <= 481, JSON.stringify(kbBox));
  await shot('ai-08-keyboard');
  await page.evaluate(() => window.__kb(innerHeight)); await wait(100);
  check('คีย์บอร์ดลง: กล่องกลับไปชิดล่าง', await page.evaluate(() => Math.round(document.querySelector('.modal.show').getBoundingClientRect().bottom) === innerHeight));
  check('ไม่มี error ในหน้า', errors.length === 0, errors.join(' | '));
  await browser.close();
  const fail = results.filter(x => !x).length;
  console.log(`\n${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
