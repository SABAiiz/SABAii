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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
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
  const print = () => page.evaluate(() => { const c = document.querySelector('.slp-paper canvas'), q = document.createElement('canvas'); q.width = q.height = 24; q.getContext('2d').drawImage(c, 0, 0, 24, 24); return c.height + ':' + q.toDataURL(); });
  const look = x => page.evaluate(x => window.__sabaii.state.prefs.slip?.by?.[x], x);

  await open(id);
  check('เปิดครั้งแรก = รูปอยู่บน', await page.locator('.slp-forms button[aria-pressed="true"]').innerText() === 'รูปอยู่บน');
  const seen = new Set([await print()]);
  for (const f of ['สลิป', 'อยู่ในรูป', 'รูปอยู่บน']) { await page.locator('.slp-forms button', { hasText: f }).click(); await wait(600); seen.add(await print()); }
  await page.locator('.slp-forms button', { hasText: 'ชื่อเด่น' }).click(); await wait(700); seen.add(await print()); await page.locator('.slp-forms button', { hasText: 'ทั้งใบ' }).click(); await wait(700); seen.add(await print());
  check('5 แบบ ได้รูปต่างกันจริง', seen.size === 5, String(seen.size));
  // ปัดการ์ดด้วยนิ้ว = เปลี่ยนแบบ ใบที่ปัดมาคือใบที่จะส่ง
  const cdp = await ctx.newCDPSession(page), box = await page.locator('.slp-view').boundingBox(), touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: Math.round(box.y + box.height / 2) }] }), swipe = async d => { const x = 195 - d / 2; await touch('touchStart', x); for (let i = 1; i <= 16; i++) { await touch('touchMove', x + d * i / 16); await wait(12); } await touch('touchEnd'); };
  const at = () => page.evaluate(() => { const v = document.querySelector('.slp-view').getBoundingClientRect(), p = document.querySelector('.slp-paper').getBoundingClientRect(); return { f: document.querySelector('.slp-slide.on').dataset.f, off: Math.round(p.x + p.width / 2 - v.x - v.width / 2), chip: document.querySelector('.slp-forms button[aria-pressed="true"]').innerText }; });
  await swipe(-190); await wait(900); const s1 = await at(); check('ปัดซ้าย = แบบถัดไป ใบอยู่กลางจอ ชื่อแบบตรงกัน', s1.f === 'title' && Math.abs(s1.off) <= 2 && s1.chip === 'ชื่อเด่น' && (await look(id)).f === 'title', JSON.stringify(s1));
  await swipe(190); await wait(900); const s2 = await at(); check('ปัดกลับได้', s2.f === 'whole' && Math.abs(s2.off) <= 2, JSON.stringify(s2));
  await page.locator('.slp-forms button', { hasText: 'รูปอยู่บน' }).click(); await wait(900); const s3 = await at(); check('แตะชื่อแบบ = เลื่อนไปใบนั้น', s3.f === 'top' && Math.abs(s3.off) <= 2, JSON.stringify(s3));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); const went = []; for (const n of ['สลิป', 'ทั้งใบ', 'อยู่ในรูป', 'รูปอยู่บน']) { await page.locator('.slp-forms button', { hasText: n }).click(); await wait(1500); const v = await at(); went.push(v.chip === n && Math.abs(v.off) <= 2); } await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); check('เครื่องช้า: แตะแบบไหนได้แบบนั้น', went.every(Boolean), went.join(' '));
  check('ใบข้าง ๆ วาดครบ', await page.evaluate(() => [...document.querySelectorAll('.slp-slide:not(.on) .slp-mini')].every(c => c.height > 200)));

  await tab('รูป'); let was = await print(); const pick = page.waitForEvent('filechooser'); await page.click('#slp-bg-add'); await (await pick).setFiles(path.join(ROOT, 'assets/klang/cover-class.jpg')); await wait(1500);
  check('ใส่รูปเอง: ขึ้นบนการ์ด', await print() !== was && (await look(id)).bg.startsWith('me:'), (await look(id)).bg);
  check('รูปที่ใส่เองไม่อยู่ในคิวซิงก์และไฟล์สำรอง', await page.evaluate(async () => (await import('./src/data/sync.js')).LOCAL_PREFS.has('slip_bg') && window.__sabaii.state.prefs.slip_bg.length === 1 && !('slip_bg' in JSON.parse(window.__sabaii.exportJSON()).prefs)));
  was = await print(); await page.locator('#slp-fy').fill('95'); await wait(800); check('เลื่อนรูปในกรอบได้', await print() !== was && (await look(id)).fy === 95);

  await tab('แบบ'); await page.locator('.slp-forms button', { hasText: 'อยู่ในรูป' }).click(); await wait(600);
  const over = await page.evaluate(() => { const m = document.querySelector('.modal .mbody'); return m.scrollHeight - m.clientHeight; });
  check('จอ 390×844: ตัวเลือกเห็นครบ ไม่โดนปุ่มล่างบัง', over <= 1, String(over));
  was = await print(); await page.getByRole('button', { name: 'ข้อความตรงกลาง' }).click(); await wait(600); check('ย้ายข้อความมากลางรูป', await print() !== was);
  was = await print(); await page.getByRole('button', { name: 'กรมท่า' }).click(); await wait(600); check('เปลี่ยนสี', await print() !== was);
  await tab('ข้อความ'); was = await print(); await page.fill('#slp-to', 'มายด์'); await wait(900); check('ใส่ "ถึง" แล้วขึ้นบนการ์ด', await print() !== was && (await look(id)).to === 'มายด์');
  const dl = page.waitForEvent('download'); await page.click('#slp-save'); const f = await dl, size = fs.statSync(await f.path()).size; check('บันทึกรูปได้ไฟล์ jpg', /\.jpg$/.test(f.suggestedFilename()) && size > 30000, `${f.suggestedFilename()} ${size}`);
  await shut();

  await open(id2); check('งานถัดไปใช้แบบเดิม', await page.locator('.slp-forms button[aria-pressed="true"]').innerText() === 'อยู่ในรูป');
  await tab('รูป'); check('งานที่ไม่มีรูป = ไม่หยิบรูปของงานอื่นมาใส่เอง', await page.locator('.slp-bg[aria-pressed="true"][aria-label^="รูปที่ใส่เอง"]').count() === 0 && await page.locator('.slp-bg[aria-label^="รูปที่ใส่เอง"]').count() === 1);
  await shut(); await page.evaluate(id => window.__sabaii.addAttachment(id, { kind: 'text', text: 'อ่านบทที่ 2\nสรุปลงสมุด' }), id2); await open(id2); await tab('รูป');
  const pages = await page.evaluate(async () => { const { textPage } = await import('./src/features/slipdraw.js'); return ['เก', 'a', '\n', 'ก'.repeat(300), 'abandon ability absent achieve\nadmire adopt advice afford', 'ทำข้อ 1–20 หน้า 58\nส่งก่อนเข้าแถว', 'อ่านหนังสือสอบทุกบท '.repeat(60)].map(t => { const p = textPage(t), c = document.createElement('canvas'); c.width = 1080; c.height = 1200; const k = c.getContext('2d'); p.paint(k, '#000'); const d = k.getImageData(0, 0, 1080, 1200).data; let l = 1080, r = 0, b = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { const x = (i >> 2) % 1080; l = Math.min(l, x); r = Math.max(r, x); b = Math.max(b, (i >> 2) / 1080 | 0); } return { ok: Number.isFinite(p.sheet) && p.sheet <= 1000 && (!r || (l >= 60 && r <= 1020)) && b <= p.sheet + 40, sheet: p.sheet, l, r, b, whole: p.whole }; }); });
  check('ข้อความทุกความยาวไม่ล้นขอบการ์ด', pages.every(p => p.ok) && !pages.at(-1).whole, JSON.stringify(pages));
  check('งานที่มีแต่ข้อความ = ข้อความนั้นเป็นพื้นหลัง', await page.locator('.slp-bg[aria-label="ข้อความของงาน"][aria-pressed="true"]').count() === 1);
  await page.getByRole('button', { name: 'ไม่ใส่รูป' }).click(); await wait(600); check('ไม่ใส่รูปก็ได้ และไม่มีแบบทั้งใบให้เลือก', (await look(id2)).bg === 'none' && await page.locator('.slp-slide[data-f="whole"]').isHidden()); await shut();
  await page.evaluate(async id => { const s = window.__sabaii, blob = await (await fetch('/assets/klang/cover-notes.jpg')).blob(); await s.addAttachment(id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' }); }, id2);
  await open(id2); await tab('รูป'); await page.locator('.slp-bg[aria-label="รูปของงาน 1"]').click(); await wait(600); check('ใช้รูปของงานเองได้', (await look(id2)).bg.startsWith('n:')); await shut();
  await open(id); await tab('รูป'); await page.getByRole('button', { name: 'ลบรูปนี้' }).click(); await wait(700); check('ลบรูปที่ใส่เองแล้วการ์ดยังเปิดได้', await page.locator('.slp-bg img').count() === 0 && (await print()).length > 50); await shut();
  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close(); console.log(`${results.filter(Boolean).length}/${results.length}`); process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
