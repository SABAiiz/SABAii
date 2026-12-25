// 0.99.21 ชื่อโน้ตจากปุ่ม ＋ ในคลัง: ใส่รูปก่อนแล้วค่อยเขียนทีหลัง ชื่อต้องไม่ค้างว่า "โน้ตใหม่" (Playwright)
//   node tests/note-title.e2e.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), BASE = 'http://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(400);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }

  const tasks = () => page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at));
  const title = async id => (await tasks()).find(t => t.id === id)?.title;
  const open = id => page.evaluate(async id => { const m = await import('./src/features/noteedit.js'); m.openNoteEditor(id, window.__sabaii.state.attachments.filter(a => a.task_id === id && a.kind === 'text').pop() || null); }, id).then(() => page.waitForSelector('#ned.in')).then(() => wait(200));
  const shut = async () => { await page.click('#ned .ned-done'); await page.waitForSelector('#ned', { state: 'detached' }); await wait(200); };
  const write = v => page.locator('#ned .ned-body .ned-t').first().fill(v);
  const fresh = async () => {
    await page.evaluate(() => { location.hash = '#/tasks'; }); await page.waitForSelector('.hb-plus'); await wait(400);
    const had = new Set((await tasks()).map(t => t.id));
    await page.click('.hb-plus'); await wait(400);
    await page.locator('.modal').getByRole('button', { name: 'เขียนโน้ต' }).click(); await page.waitForSelector('#ned .ned-ht'); await wait(300);
    return (await tasks()).find(t => !had.has(t.id)).id;
  };
  const photo = async () => {
    const pick = page.waitForEvent('filechooser'); await page.locator('#ned .ned-tool', { hasText: 'รูป' }).click();
    await (await pick).setFiles(path.join(ROOT, 'icon-192.png')); await page.waitForSelector('#ned .ned-pi:not(.add)');
  };

  let id = await fresh(); await photo(); await write('ถ่ายแล้วเขียนเลย'); await shut();
  check('ใส่รูปแล้วเขียนในรอบเดียว → ชื่อเป็นบรรทัดแรก', await title(id) === 'ถ่ายแล้วเขียนเลย', await title(id));

  id = await fresh(); await photo(); await shut();
  check('มีแต่รูป: การ์ดยังอยู่', !!await title(id));
  await open(id); await write('สรุปชีวะ บท 3'); await shut();
  check('ใส่รูปแล้วออก กลับมาเขียน → ชื่อไม่ค้าง "โน้ตใหม่"', await title(id) === 'สรุปชีวะ บท 3', await title(id));
  await open(id); await write('แก้บรรทัดแรก'); await shut();
  check('มีชื่อแล้ว: แก้เนื้อหาไม่เปลี่ยนชื่อ', await title(id) === 'สรุปชีวะ บท 3', await title(id));

  // แอปถูกระบบปิดกลางทาง (เช่นตอนกล้องเปิด): เนื้อหาเก็บแล้ว แต่ยังไม่ทันตั้งชื่อ
  id = await fresh(); await shut().catch(() => {});
  id = (await page.evaluate(async () => { const [t] = await window.__sabaii.addTasks([{ title: 'โน้ตใหม่', due_date: null, source: 'text', draft_key: 'note-killed' }]); await window.__sabaii.addAttachment(t.id, { kind: 'text', text: 'เขียนไว้แล้ว' }); return t.id; }));
  await open(id); await shut();
  check('โน้ตเก่าที่ชื่อค้าง: เปิดแล้วปิด → ได้ชื่อจากที่เขียนไว้', await title(id) === 'เขียนไว้แล้ว', await title(id));
  await page.evaluate(id => window.__sabaii.patchTask(id, { title: 'โน้ตใหม่' }), id);
  await open(id); const box = page.locator('#ned .ned-ht'), can = await box.count() === 1;
  if (can) await box.fill('ตั้งเอง'); await shut();
  check('โน้ตที่ชื่อค้าง: พิมพ์หัวข้อเองได้', can && await title(id) === 'ตั้งเอง', await title(id));

  // ชื่อค้างแต่เป็นการ์ดที่มีรูป: ลบข้อความต้องไม่ลบทั้งการ์ด
  id = await fresh(); await photo(); await shut(); await open(id); await write('ลบฉัน'); await wait(700);
  await page.click('#ned [aria-label="ลบโน้ตนี้"]'); await page.waitForSelector('#ned', { state: 'detached' }); await wait(300);
  check('เปิดซ้ำแล้วกดลบโน้ต → รูปและการ์ดยังอยู่', await title(id) === 'โน้ตใหม่' && await page.evaluate(id => window.__sabaii.state.attachments.some(a => a.task_id === id && a.kind === 'image'), id));

  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close();
  const bad = results.filter(x => !x).length; console.log(`\n${results.length - bad}/${results.length}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
