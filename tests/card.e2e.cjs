// 0.99.37 การ์ดงาน: รูปอยู่บน · อยู่ในรูป · สลิป · ใส่รูปเอง · ถึงใคร · จำค่า · บันทึกรูป (Playwright)
//   node tests/card.e2e.cjs
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), BASE = 'http://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(400);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(400); }
  const [id, id2] = await page.evaluate(async () => { const s = window.__sabaii, a = await s.addTasks([{ title: 'กลับบ้าน', subject_name: 'ภาษาไทย', due_date: '2026-12-01', draft_key: 'c1' }, { title: 'อีกงาน', due_date: null, draft_key: 'c2' }]); await s.addAttachment(a[0].id, { kind: 'text', text: 'หน้า 20' }); return a.map(t => t.id); });
  const open = async x => { await page.evaluate(x => import('./src/features/slip.js').then(m => m.openSlip(x)), x); await page.waitForFunction(() => document.querySelector('.slp-paper canvas')?.height > 400); await wait(500); };
  const shut = async () => { await page.locator('.modal .mhead .iconbtn').click(); await wait(500); };
  const tab = async n => { await page.locator('.slp-tabs button', { hasText: n }).click(); await wait(150); };
  const print = () => page.evaluate(() => { const c = document.querySelector('.slp-paper canvas'), px = new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer); let v = 0; for (const x of px) v = Math.imul(v, 31) + x | 0; return `${c.height}:${v}`; }); // ทั้งใบทุกจุด (ภาพย่อ 24 จุดมองไม่เห็นตัวหนังสือเล็ก)
  const look = x => page.evaluate(x => window.__sabaii.state.prefs.slip?.by?.[x], x);

  await open(id);
  check('เปิดครั้งแรก = ป๊อปอัป', await page.locator('.slp-forms button[aria-pressed="true"]').innerText() === 'ป๊อปอัป');
  const still = await print(); await wait(400); check('ไม่แก้อะไร การ์ดไม่เปลี่ยน', await print() === still);
  const seen = new Set([await print()]);
  for (const f of ['สมุดในมือ', 'สมุดกาง', 'สลิป', 'อยู่ในรูป', 'รูปอยู่บน']) { await page.locator('.slp-forms button', { hasText: f }).click(); await wait(600); seen.add(await print()); }
  check('6 แบบ ได้รูปต่างกันจริง', seen.size === 6, String(seen.size));

  await tab('รูป'); let was = await print(); const pick = page.waitForEvent('filechooser'); await page.click('#slp-bg-add'); await (await pick).setFiles(path.join(ROOT, 'assets/klang/cover-class.jpg')); await wait(1500);
  check('ใส่รูปเอง: ขึ้นบนการ์ด', await print() !== was && (await look(id)).bg.startsWith('me:'), (await look(id)).bg);
  check('รูปที่ใส่เองไม่อยู่ในคิวซิงก์และไฟล์สำรอง', await page.evaluate(async () => (await import('./src/data/sync.js')).LOCAL_PREFS.has('slip_bg') && window.__sabaii.state.prefs.slip_bg.length === 1 && !('slip_bg' in JSON.parse(window.__sabaii.exportJSON()).prefs)));
  was = await print(); await page.locator('#slp-fy').fill('95'); await wait(800); check('เลื่อนรูปในกรอบได้', await print() !== was && (await look(id)).fy === 95);

  await tab('แบบ'); await page.locator('.slp-forms button', { hasText: 'อยู่ในรูป' }).click(); await wait(600);
  const over = await page.evaluate(() => { const m = document.querySelector('.modal .mbody'); return m.scrollHeight - m.clientHeight; });
  check('จอ 390×844: ตัวเลือกเห็นครบ ไม่โดนปุ่มล่างบัง', over <= 1, String(over));
  const fits = () => page.evaluate(() => { const v = document.querySelector('.slp-view').getBoundingClientRect(), p = document.querySelector('.slp-paper').getBoundingClientRect(); return p.top >= v.top - 1 && p.bottom <= v.bottom + 1 && p.left >= v.left && p.right <= v.right; });
  for (const f of ['ป๊อปอัป', 'สมุดในมือ', 'สมุดกาง', 'รูปอยู่บน', 'สลิป', 'อยู่ในรูป']) { await page.locator('.slp-forms button', { hasText: f }).click(); await wait(500); check(`เห็นการ์ดทั้งใบ: ${f}`, await fits()); }
  check('แบบที่เลือกอยู่เห็นเต็มใบในแถวเลื่อน', await page.evaluate(() => { const b = document.querySelector('.slp-forms [aria-pressed="true"]').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }));
  await page.locator('.slp-forms button', { hasText: 'สมุดในมือ' }).click(); await wait(500); was = await print(); await tab('สี'); await page.locator('[aria-label="สีปากกา"] [aria-label="แดง"]').click(); await wait(500); check('สมุด: แถบสีเป็นสีปากกา เปลี่ยนแล้วหมึกเปลี่ยน', await print() !== was && (await look(id)).c === 'red'); await tab('แบบ');
  was = await print(); await page.locator('.slp-forms button', { hasText: 'กลางรูป' }).click(); await wait(600); check('ย้ายข้อความมากลางรูป', await print() !== was);
  check('จำว่าข้อความอยู่กลางรูป', (await look(id)).f === 'full' && (await look(id)).at === 'mid');
  await tab('สี'); const desk = () => page.evaluate(() => getComputedStyle(document.querySelector('.slp-view')).backgroundColor), d0 = await desk();
  was = await print(); await page.getByRole('button', { name: 'กรมท่า' }).click(); await wait(600); check('เปลี่ยนสี ฉากหลังเปลี่ยนตาม', await print() !== was && await desk() !== d0);
  await tab('ข้อความ'); was = await print(); await page.fill('#slp-to', 'มายด์'); await wait(900); check('ใส่ "ถึง" แล้วขึ้นบนการ์ด', await print() !== was && (await look(id)).to === 'มายด์');
  await page.evaluate(() => { const m = document.querySelector('.modal'); m.classList.add('kb'); m.style.setProperty('--vvh', '508px'); }); await page.fill('#slp-msg', 'อย่าลืมนะ'); await wait(800);
  check('แป้นพิมพ์ขึ้น: การ์ดเลื่อนตามข้อความที่พิมพ์ ช่องพิมพ์ไม่โดนบัง', await page.evaluate(() => { const v = document.querySelector('.slp-view'), f = document.querySelector('.mfoot').getBoundingClientRect(), i = document.querySelector('#slp-msg').getBoundingClientRect(); return v.scrollTop > 0 && i.bottom <= f.top + 1; }));
  await page.evaluate(() => { const m = document.querySelector('.modal'); m.classList.remove('kb'); m.style.setProperty('--vvh', innerHeight + 'px'); });
  const dl = page.waitForEvent('download'); await page.click('#slp-save'); const f = await dl, size = fs.statSync(await f.path()).size; check('บันทึกรูปได้ไฟล์ jpg', /\.jpg$/.test(f.suggestedFilename()) && size > 30000, `${f.suggestedFilename()} ${size}`);
  await shut();

  await open(id2); check('งานถัดไปใช้แบบเดิม', await page.locator('.slp-forms button[aria-pressed="true"]').innerText() === 'กลางรูป');
  await tab('รูป'); check('งานที่ไม่มีรูป = ไม่หยิบรูปที่ใส่ในงานอื่นมาให้เอง แต่ยังเลือกได้', await page.locator('.slp-bg[aria-label^="รูปที่ใส่เอง"][aria-pressed="true"]').count() === 0 && await page.locator('.slp-bg[aria-label^="รูปที่ใส่เอง"]').count() === 1);
  await page.getByRole('button', { name: 'ไม่ใส่รูป' }).click(); await wait(600); check('ไม่ใส่รูปก็ได้', (await look(id2)).bg === 'none'); await shut();
  await page.evaluate(async id => { const s = window.__sabaii, blob = await (await fetch('/assets/klang/cover-notes.jpg')).blob(); await s.addAttachment(id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' }); }, id2);
  await open(id2); await tab('รูป'); await page.locator('.slp-bg[aria-label="รูปของงาน 1"]').click(); await wait(600); check('ใช้รูปของงานเองได้', (await look(id2)).bg.startsWith('n:')); await shut();
  await open(id); await tab('รูป'); await page.getByRole('button', { name: 'ลบรูปนี้' }).click(); await wait(700); check('ลบรูปที่ใส่เองแล้วการ์ดยังเปิดได้', await page.locator('.slp-bg img').count() === 0 && (await print()).length > 5); await shut();
  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
