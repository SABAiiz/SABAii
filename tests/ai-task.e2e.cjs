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
  if (/quota/.test(body.text)) return { status: 403, body: { message: 'วันนี้ใช้ AI ครบแล้ว พรุ่งนี้ใช้ได้อีกนะ', limit: true } };
  if (/ใบงาน7/.test(body.text)) return { status: 200, body: { note: '', tasks: [
    { title: 'ใบงานที่ 7', subject: 'คณิตศาสตร์', type: 'homework', due_date: ymd(2), due_time: '', details: '• ทำใบงานที่ครูแจกในคาบ', steps: ['หยิบใบงานที่ 7 ออกมา', 'ทำข้อง่ายก่อน 3 ข้อ'] }] } };
  return { status: 200, body: { note: '', tasks: [
    { title: 'แบบฝึก 2.3 ข้อ 1–10', subject: 'คณิตศาสตร์', type: 'homework', due_date: ymd(3), due_time: '', details: '• ทำลงสมุด\n• เขียนวิธีทำด้วย', steps: ['เปิดหนังสือบท 2.3', 'ทำข้อ 1–3 ก่อน'] },
    { title: 'Workbook หน้า 32–33', subject: 'อังกฤษ', type: 'homework', due_date: ymd(1), due_time: '16:00', details: '• ส่งก่อน 16:00', steps: ['เปิด workbook หน้า 32'] },
    { title: 'รายงานกลุ่มเรื่องพืช', subject: 'วิทยาศาสตร์', type: 'project', due_date: ymd(5), due_time: '', details: '• กลุ่ม 4–5 คน\n• พิมพ์ A4\n• ส่งใน Classroom', steps: ['ตั้งกลุ่มในไลน์', 'แบ่งหัวข้อกัน'] }] } };
}

(async () => {
  const browser = await chromium.launch();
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

  // 1) พิมพ์ชื่อสั้น ๆ → กด AI ช่วยจัด → ชื่อชัด · วิชา · วันส่ง · รายละเอียด + ขั้นแรก
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'ใบงาน7'); await wait(200);
  check('มีปุ่ม "AI ช่วยจัด" ตอนเข้าระบบ', await page.locator('#add-ai').isVisible());
  await shot('ai-01-typed');
  await page.click('#add-ai'); await wait(100);
  check('กำลังอ่าน… (ปุ่มรอ)', (await page.textContent('#add-ai')).includes('กำลังอ่าน'));
  await wait(700);
  check('AI: ชื่องานชัดขึ้น', (await page.locator('.qpreview .qrow b').first().textContent()) === 'ใบงานที่ 7');
  check('AI: ส่งวิชาของนักเรียน + วันนี้ไปด้วย', calls[0]?.subjects?.includes('คณิตศาสตร์') && /^\d{4}-\d{2}-\d{2}$/.test(calls[0]?.today || ''));
  check('งานเดียว: กล่องรายละเอียดกางอยู่ มีข้อ • และช่องติ๊ก', (await page.inputValue('.qdesc')).includes('• ทำใบงาน') && (await page.inputValue('.qdesc')).includes('☐ ทำข้อง่ายก่อน 3 ข้อ'));
  await shot('ai-02-improved');
  await page.fill('.qdesc', (await page.inputValue('.qdesc')) + '\nครูบอกให้ส่งที่โต๊ะ');
  await page.click('#add-save'); await wait(700);
  let t = await tasks();
  const t1 = t.find(x => x.title === 'ใบงานที่ 7');
  check('บันทึก: ได้งานพร้อมวิชา วันส่ง และรายละเอียดที่แก้เอง', t1 && t1.subject === 'คณิตศาสตร์' && t1.due_date === ymd(2) && t1.description.includes('ครูบอกให้ส่งที่โต๊ะ') && t1.description.includes('☐ หยิบใบงาน'), JSON.stringify(t1));

  // 2) พิมพ์ต่อหลัง AI = กลับไปใช้ตัวแกะในเครื่อง · ไม่ใช้ AI = ใส่รายละเอียดเองได้
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'คณิต ใบงาน 8 ส่งพรุ่งนี้'); await wait(200);
  check('ไม่มีรายละเอียด → ปุ่ม "+ รายละเอียด"', await page.locator('.qedit .qlink', { hasText: 'รายละเอียด' }).isVisible());
  await page.locator('.qedit .qlink', { hasText: 'รายละเอียด' }).click(); await wait(150);
  await page.fill('.qdesc', 'ทำหน้า 12–13 ส่งในคาบ');
  await shot('ai-03-manual-detail');
  await page.click('#add-save'); await wait(600);
  t = await tasks();
  check('ใส่รายละเอียดเอง (ไม่ใช้ AI) ก็บันทึกได้', t.some(x => x.title.includes('ใบงาน 8') && x.description === 'ทำหน้า 12–13 ส่งในคาบ'));
  await page.goto(BASE + '#/task/' + await page.evaluate(() => window.__sabaii.state.tasks.find(t => t.title.includes('ใบงาน 8'))?.id)); await wait(700);
  check('หน้างานโชว์รายละเอียด', (await page.locator('#page').innerText()).includes('ทำหน้า 12–13'));
  await shot('ai-04-task-page');

  // 3) แชร์ข้อความยาวจาก LINE → AI อ่านเองเลย ไม่ต้องกด
  calls.length = 0;
  await page.goto(BASE + '?share_text=' + encodeURIComponent(LINE_MSG));
  await page.waitForSelector('#add-text', { timeout: 8000 }); await wait(1200);
  const rows = await page.locator('.qpreview .qrow b').allTextContents();
  check('แชร์จาก LINE: AI อ่านเอง (ไม่ต้องกด) แยก 3 งาน ตัดคำทักทายทิ้ง', calls.length === 1 && rows.length === 3 && !rows.some(r => /ครูฝาก/.test(r)), JSON.stringify(rows));
  check('แต่ละงานมีบรรทัดรายละเอียดสั้น ๆ ใต้ชื่อ', await page.locator('.qpreview .qdline').count() === 3);
  await shot('ai-05-line-share');
  await page.locator('.qpreview .qmain').nth(2).click(); await wait(200);
  check('แตะงาน → แก้รายละเอียดของงานนั้นได้', (await page.inputValue('.qdesc')).includes('พิมพ์ A4'));
  await shot('ai-06-line-open');
  await page.click('#add-save'); await wait(800);
  t = await tasks();
  const wb = t.find(x => x.title.startsWith('Workbook'));
  check('บันทึก 3 งาน: เวลาส่ง 16:00 · ประเภทงานกลุ่ม · รายละเอียดครบ', wb?.due_time === '16:00' && t.find(x => x.title.includes('พืช'))?.type === 'project' && t.find(x => x.title.includes('พืช'))?.description.includes('ส่งใน Classroom'), JSON.stringify(wb));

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
  check('แชร์รูป+ข้อความ: เปิดกล่องพร้อมรูปและข้อความ', await page.locator('.mbody img.preview, img.preview').count() === 1 && (await page.inputValue('#add-text')) === 'ใบงาน7 quiz');
  check('รูปที่แชร์มา: AI อ่านรูปด้วย (ส่งรูปไป)', calls.length === 1 && (calls[0].image || '').length > 1000);
  check('อ่านแล้วลบของที่แชร์ออกจากเครื่อง', await page.evaluate(async () => !(await (await caches.open('sabaii-share')).match(new URL('./__share/text', location.href).href))));
  check('ลิงก์สะอาด (ไม่มี ?share=1 ค้าง)', await page.evaluate(() => !location.search));
  await shot('ai-07-share-photo');
  await page.keyboard.press('Escape'); await wait(300);
  if (await page.locator('.btn', { hasText: 'ทิ้ง' }).count()) await page.locator('.btn', { hasText: 'ทิ้ง' }).first().click();

  // 5) โควตาหมด → บอกเป็นภาษาไทย · ข้อความเดิมยังอยู่
  await page.goto(BASE + '#/home'); await wait(300);
  await page.goto(BASE + '#/add/text'); await page.waitForSelector('#add-text');
  await page.fill('#add-text', 'quota test'); await page.click('#add-ai'); await wait(700);
  check('โควตาหมด → บอกว่าใช้ครบแล้ว · ข้อความยังอยู่ · ยังบันทึกได้', (await page.evaluate(() => document.querySelector('#toast')?.textContent || '')).includes('ใช้ AI ครบแล้ว') && (await page.inputValue('#add-text')) === 'quota test' && await page.locator('#add-save').isEnabled());

  check('ไม่มี error ในหน้า', errors.length === 0, errors.join(' | '));
  await browser.close();
  const fail = results.filter(x => !x).length;
  console.log(`\n${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
