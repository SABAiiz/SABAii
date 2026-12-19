// 0.10 สมุดจด ในเบราว์เซอร์จริง — สร้างสมุด · เขียน/ไฮไลต์/รูปทรง/ข้อความ · ยางลบ · เลิกทำ · บ่วงย้าย · พลิกหน้า · ออกแล้วเห็นทุกหน้า · เปิดใหม่ข้อมูลยังอยู่
//   node tests/sketch.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch()); // แอปต้องเข้าสู่ระบบก่อน
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', hasTouch: false });
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (/[\\/]$/.test(f)) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const shot = async n => { if (!SHOTS) return; await wait(450); await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  await page.goto('http://sabaii.test/#/notebook');
  await page.waitForSelector('#ob-skip'); await page.locator('#ob-skip').click(); await wait(400);
  await page.waitForSelector('.nb-add');
  check('0.11 หน้าสมุด: การ์ดวิชา + ปุ่ม "เพิ่ม วิชา/โปรเจกต์" + ชวนเริ่มโปรเจกต์แรก', await page.locator('.nb-add').isVisible() && (await page.locator('.nb-card').count()) >= 8 && await page.locator('.nb-proj.empty').isVisible());
  check('0.11 วิชาที่ยังไม่มีสมุด = "แตะเพื่อเริ่มจด"', (await page.locator('.nb-card', { hasText: 'ฟิสิกส์' }).textContent()).includes('แตะเพื่อเริ่มจด'));

  // สมุดของวิชาฟิสิกส์ (แบบเริ่มเขียนเลย ไม่มีหน้าปก)
  await page.locator('.nb-add').click(); await wait(400);
  await page.locator('.nb-seg button', { hasText: 'วิชาใหม่' }).click();
  await page.locator('.bk-in').fill('ฟิสิกส์');
  await page.locator('.nb-firsts button', { hasText: 'เริ่มเขียนเลย' }).click();
  await shot('01-new-book');
  await page.locator('.mfoot .btn.primary').click();
  await page.waitForSelector('#sk.in'); await wait(500);
  check('0.11 "วิชาใหม่" ชื่อซ้ำวิชาเดิม = ใช้วิชาเดิม (ไม่มีวิชาซ้ำ) · ปิดแล้วกลับหน้าวิชา', await page.evaluate(() => window.__sabaii.state.subjects.filter(s => s.name === 'ฟิสิกส์').length === 1 && location.hash.startsWith('#/subject/')));
  check('สร้างแล้วเข้าหน้าเขียนทันที · หน้า 1 / 1', (await page.locator('.sk-name b').textContent()) === '1 / 1');
  const full = await page.evaluate(() => { const r = document.querySelector('.sk-stage').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; });
  check('กระดาษเต็มจอ ขอบชนขอบ', full[0] === full[2] && full[1] === full[3], full.join(','));

  const box = await page.locator('.sk-stage').boundingBox();
  const P = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  async function draw(pts) {
    await page.mouse.move(...P(...pts[0])); await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(...P(...p), { steps: 4 });
    await page.mouse.up(); await wait(60);
  }
  const strokes = () => page.evaluate(() => window.__sabaii.state.pages[0]?.strokes.length);
  // ข้อความหัวเรื่อง
  await page.locator('.sk-tool[data-tool="text"]').click();
  await page.locator('.sk-sizes button').nth(2).click();
  await page.mouse.click(...P(.16, .08)); await wait(150);
  await page.keyboard.type('กฎของนิวตัน');
  await page.locator('.sk-tool[data-tool="pen"]').click(); await wait(100);
  // ลายมือ: สูตร F = ma (เขียนเป็นเส้น)
  const wave = (y0, x0, x1, amp = .012) => Array.from({ length: 24 }, (_, i) => [x0 + (x1 - x0) * i / 23, y0 + Math.sin(i * 1.3) * amp]);
  await draw([[.18, .2], [.18, .27]]); await draw([[.18, .2], [.25, .2]]); await draw([[.18, .235], [.23, .235]]); // F
  await draw([[.3, .23], [.36, .23]]); await draw([[.3, .245], [.36, .245]]); // =
  await draw(wave(.24, .42, .62, .018)); // ma (ลายมือหยัก ๆ)
  await page.locator('.sk-colors button').nth(2).click(); // ฟ้า
  for (const y of [.34, .4, .46]) await draw(wave(y, .16, .84, .006));
  await page.locator('.sk-colors button').nth(3).click(); // แดง
  await draw(wave(.52, .16, .6, .006));
  // ไฮไลต์
  await page.locator('.sk-tool[data-tool="hl"]').click();
  await draw([[.4, .24], [.64, .24]]);
  // รูปทรง: ลูกศร + กรอบ
  await page.locator('.sk-tool[data-tool="shape"]').click();
  await page.locator('.sk-seg button[aria-label="ลูกศร"]').click();
  await draw([[.2, .58], [.45, .58]]);
  await page.locator('.sk-seg button[aria-label="สี่เหลี่ยม"]').click();
  await draw([[.5, .54], [.84, .64]]);
  await page.locator('.sk-seg button[aria-label="วงกลม"]').click();
  await draw([[.14, .68], [.34, .78]]);
  await page.locator('.sk-tool[data-tool="pen"]').click(); await wait(600);
  const n1 = await strokes();
  const objs = await page.evaluate(() => { const p = window.__sabaii.state.pages[0]; return [p.shapes.length, p.lines.length, p.lines[0]?.hd]; });
  check('ปากกา/ไฮไลต์ได้เส้นครบ · รูปทรง/ลูกศรเป็นชิ้นงาน (บันทึกเองระหว่างเขียน)', n1 === 11 && objs.join() === '2,1,1', `${n1} · ${objs}`);
  check('ไม่ได้เลือกอะไร = ไม่มีแถบ ลบ/ทำสำเนา', !(await page.locator('.sk-selbar').isVisible()));
  await shot('02-writing');

  // ยางลบ → เลิกทำ → ทำซ้ำ
  await page.locator('.sk-tool[data-tool="eraser"]').click();
  await draw([[.3, .5], [.3, .54]]);
  await wait(600);
  const erased = await page.evaluate(() => window.__sabaii.state.pages[0].strokes.length);
  check('ยางลบ: ลากผ่านเส้นแดง → ลบทั้งเส้น', erased === n1 - 1, String(erased));
  await page.locator('.sk-ib[aria-label="เลิกทำ"]').click(); await wait(500);
  check('เลิกทำ: เส้นกลับมา', (await strokes()) === n1);

  // บ่วงเลือก → ย้าย
  await page.locator('.sk-tool[data-tool="lasso"]').click();
  await draw([[.08, .66], [.42, .66], [.42, .8], [.08, .8], [.08, .67]]);
  check('บ่วงเลือก: มีกรอบเลือก + แถบ ลบ/ทำสำเนา', await page.locator('.sk-selbox').isVisible() && await page.locator('.sk-selbar').isVisible());
  await shot('03-lasso');
  const before = await page.evaluate(() => window.__sabaii.state.pages[0].shapes.at(-1).x);
  await draw([[.24, .73], [.5, .73]]); await wait(600);
  const after = await page.evaluate(() => window.__sabaii.state.pages[0].shapes.at(-1).x);
  check('ลากในกรอบ = ย้ายวงกลม', after - before > 200, `${before} → ${after}`);
  await page.locator('.sk-tool[data-tool="pen"]').click();

  // เลื่อนลง (ล้อเมาส์) · เขียนใกล้ท้ายหน้า → หน้ายาวขึ้นเอง
  const vyOf = () => page.evaluate(() => Number(document.querySelector('.sk-layer').style.transform.match(/-?[\d.]+/g)[1]));
  await page.mouse.move(...P(.5, .5)); await page.mouse.wheel(0, 3000); await wait(300);
  const vyEnd = await vyOf();
  check('ล้อเมาส์ = เลื่อนหน้าลง', vyEnd < -50, String(vyEnd));
  const h0 = await page.evaluate(() => window.__sabaii.state.pages[0].h || 1414);
  await page.locator('.sk-tool[data-tool="pen"]').click();
  await draw(wave(.7, .16, .7, .006)); await wait(600);
  const h1 = await page.evaluate(() => window.__sabaii.state.pages[0].h || 0);
  check('เขียนใกล้ท้ายหน้า → หน้ายาวขึ้นเอง เลื่อนต่อได้', h1 > h0 + 500, `${h0} → ${h1}`);
  await page.mouse.wheel(0, 3000); await wait(300);
  check('หน้ายาวขึ้นแล้วเลื่อนลงได้อีก', (await vyOf()) < vyEnd - 100);
  await shot('03b-long-page');
  await page.mouse.wheel(0, -20000); await wait(300);
  check('เลื่อนกลับบนสุดได้', (await vyOf()) === 0);

  // พลิกไปหน้าใหม่
  await page.locator('.sk-pg.add').click(); await wait(250);
  await shot('04-flip');
  await wait(500);
  check('ปุ่ม + = เพิ่มหน้าใหม่ แล้วพลิกไป · หน้า 2 / 2', (await page.locator('.sk-name b').textContent()) === '2 / 2');
  await page.locator('.sk-tool[data-tool="text"]').click();
  await page.mouse.click(...P(.16, .08)); await wait(150);
  await page.keyboard.type('แบบฝึกหัด 4.1');
  await page.locator('.sk-tool[data-tool="pen"]').click();
  await page.locator('.sk-colors button').nth(0).click();
  for (const y of [.2, .26, .32, .38]) await draw(wave(y, .16, .7 + y / 4, .008));
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(250);
  await shot('05-menu');
  await page.locator('.sk-papers button', { hasText: 'ตาราง' }).click(); await wait(200);
  await page.locator('.sk-pg.add').click(); await wait(800);
  await page.locator('.sk-tool[data-tool="hl"]').click();
  await draw([[.2, .3], [.7, .3]]);
  await page.locator('.sk-ib[aria-label="หน้าก่อน"], .sk-pg[aria-label="หน้าก่อน"]').first().click(); await wait(800);
  check('ปุ่ม ‹ = หน้าก่อน', (await page.locator('.sk-name b').textContent()) === '2 / 3');

  // ออก → เห็นทุกหน้า
  await page.locator('.sk-close').click(); await wait(250);
  await shot('06-closing');
  await page.waitForSelector('#sk', { state: 'detached' }); await wait(300);
  check('ออกแล้วเห็นทุกหน้าในหน้าวิชา แท็บโน้ต (3 หน้า + ปุ่มหน้าใหม่)', (await page.locator('.bk-thumb[data-id]').count()) === 3 && await page.locator('.bk-add').isVisible() && await page.evaluate(() => location.hash.startsWith('#/subject/')) && (await page.locator('.sv-tabs [aria-selected="true"]').textContent()).startsWith('โน้ต'));
  check('หน้าล่าสุดมีกรอบเข้ม (หน้า 2) · ใต้ภาพย่อมีหัวข้อหน้า', (await page.locator('.bk-thumb.last span b').textContent()) === '2' && (await page.locator('.bk-thumb[data-id] small').first().textContent()) === 'กฎของนิวตัน');
  await shot('07-overview');

  // แตะภาพย่อ = เปิดหน้านั้น · ปุ่มย้อนกลับของเครื่อง = ออก
  await page.locator('.bk-thumb[data-id]').nth(0).click(); await page.waitForSelector('#sk.in'); await wait(500);
  check('แตะภาพย่อหน้า 1 → เปิดหน้า 1', (await page.locator('.sk-name b').textContent()) === '1 / 3');
  await page.goBack(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(200);
  check('ปุ่มย้อนกลับของเครื่อง = ออกจากหน้าเขียน กลับไปหน้าวิชา', await page.evaluate(() => location.hash.startsWith('#/subject/')));
  await page.locator('.sv-tabs button', { hasText: 'งาน' }).click(); await wait(200);
  check('0.11 หน้าวิชา: แท็บงาน = งานของวิชา (ของเดิม)', await page.locator('#page .board').isVisible());
  await page.locator('.sv-tabs button', { hasText: 'โน้ต' }).click(); await wait(200);

  // โปรเจกต์ใหม่ (หน้าปก + สารบัญ) → เปิดมาที่หน้าปก
  await page.locator('#page .phead .iconbtn').first().click(); await page.waitForSelector('.nb-add'); await wait(300);
  await page.locator('.nb-add').click(); await wait(300);
  await page.locator('.bk-in').fill('ศัพท์อังกฤษ'); await page.locator('.bk-colors button').nth(4).click();
  await page.locator('.mfoot .btn.primary').click(); await page.waitForSelector('#sk.in'); await wait(600);
  check('0.11 โปรเจกต์ใหม่เปิดมาที่หน้าปก (1 / 2) · สารบัญมี 1 แถว', (await page.locator('.sk-name b').textContent()) === '1 / 2' && (await page.locator('.sk-toc a').count()) === 1);
  await shot('08a-cover');
  await page.locator('.sk-toc a').first().click(); await wait(800);
  check('0.11 แตะแถวสารบัญ = พลิกไปหน้านั้น', (await page.locator('.sk-name b').textContent()) === '2 / 2');
  await page.locator('.sk-tool[data-tool="text"]').click();
  const box2 = await page.locator('.sk-stage').boundingBox();
  await page.mouse.click(box2.x + 70, box2.y + 110); await wait(150); await page.keyboard.type('Unit 5 คำศัพท์');
  await page.locator('.sk-tool[data-tool="pen"]').click();
  await page.mouse.move(box2.x + 60, box2.y + 200); await page.mouse.down(); for (let i = 0; i < 20; i++) await page.mouse.move(box2.x + 60 + i * 10, box2.y + 200 + Math.sin(i) * 8); await page.mouse.up();
  await page.locator('.sk-pg[aria-label="หน้าก่อน"]').click(); await wait(800);
  check('0.11 สารบัญอัปเดตเอง: หัวข้อที่พิมพ์ขึ้นในหน้าปก', /Unit 5/.test(await page.locator('.sk-toc a').first().getAttribute('aria-label')));
  await shot('08b-cover-toc');
  await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(300);
  check('0.11 ปิดโปรเจกต์ → หน้าโปรเจกต์ (ทุกหน้า)', await page.evaluate(() => location.hash.startsWith('#/book/')) && (await page.locator('.bk-thumb[data-id]').count()) === 2);
  await page.evaluate(() => { location.hash = '#/notebook'; }); await page.waitForSelector('.nb-proj'); await wait(300);
  check('0.11 หน้าสมุด: โปรเจกต์ 1 เล่ม · การ์ดฟิสิกส์มีหน้าโน้ตจริงซ้อนโผล่', (await page.locator('.nb-proj:not(.empty)').count()) === 1 && (await page.locator('.nb-card', { hasText: 'ฟิสิกส์' }).locator('.nb-peek canvas').count()) === 2);
  await shot('08-shelf');
  await page.locator('#nb-q').fill('นิวตัน');
  check('ค้นในสมุดเจอข้อความที่พิมพ์ในหน้า', (await page.locator('.nb-hit', { hasText: 'หน้า 1' }).count()) === 1);
  await page.locator('#nb-q').fill('');  await page.locator('#nb-q').dispatchEvent('input');

  // เปิดใหม่ข้อมูลยังอยู่
  await page.reload(); await page.waitForSelector('.nb-proj'); await wait(300);
  const kept = await page.evaluate(() => ({ b: window.__sabaii.state.books.length, p: window.__sabaii.state.pages.length, t: window.__sabaii.state.pages.flatMap(p => p.texts).map(t => t.v) }));
  check('เปิดแอปใหม่: สมุด/หน้า/ข้อความยังอยู่', kept.b === 2 && kept.p === 5 && kept.t.includes('กฎของนิวตัน'), JSON.stringify(kept));

  // ---------- 0.10.1 ยกระดับ ----------
  await page.locator('.nb-card', { hasText: 'ฟิสิกส์' }).click(); await page.waitForSelector('.bk-go'); await wait(300);
  await shot('09-subject');
  await page.locator('.bk-go').click(); await page.waitForSelector('#sk.in'); await wait(800);
  check('แตะการ์ดวิชา → หน้าวิชา → "เขียนต่อ" เปิดหน้าล่าสุด', await page.locator('#sk').isVisible() && (await page.locator('.sk-name b').textContent()) === '1 / 3');
  const cur = () => page.evaluate(() => { const b = window.__sabaii.state.books.find(x => x.title === 'ฟิสิกส์'); return window.__sabaii.state.pages.find(p => p.id === b.last_page); });
  const bx = await page.locator('.sk-stage').boundingBox();
  const Q = (x, y) => [bx.x + bx.width * x, bx.y + bx.height * y];
  await page.locator('.sk-name').click(); await wait(300);
  check('แตะ "หน้า x / y" = แถบภาพย่อทุกหน้า', await page.locator('.sk-strip').isVisible() && (await page.locator('.sk-film canvas').count()) === 3);
  await page.locator('.sk-film').nth(2).click(); await wait(800);
  check('แตะภาพย่อในแถบ = ไปหน้านั้น', (await page.locator('.sk-name b').textContent()) === '3 / 3' && !(await page.locator('.sk-strip').isVisible()));
  // ค้างไว้ = รูปทรงเป๊ะ
  await page.locator('.sk-tool[data-tool="pen"]').click();
  await page.mouse.move(...Q(.5 + .25, .5)); await page.mouse.down();
  for (let i = 1; i <= 40; i++) { const a = i / 40 * Math.PI * 2; await page.mouse.move(...Q(.5 + .25 * Math.cos(a) + Math.sin(i * 1.7) * .006, .5 + .16 * Math.sin(a) + Math.cos(i * 2.1) * .004)); }
  await wait(800); await page.mouse.up(); await wait(600);
  const snapped = (await cur()).shapes?.at(-1);
  check('วาดวงกลมเบี้ยว ๆ แล้วค้างไว้ → วงกลมเป๊ะ (เป็นรูปทรงที่ปรับได้)', snapped?.k === 'circle' && snapped.w > 100, snapped ? `k=${snapped.k} w=${snapped.w}` : 'ไม่มีรูปทรง');
  await page.mouse.move(...Q(.2, .2)); await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(...Q(.2 + i * .02, .2 + Math.sin(i) * .01));
  await page.mouse.up(); await wait(600);
  const free = (await cur()).strokes.at(-1);
  check('เขียนปกติ (ไม่ค้าง) = ลายมือเดิม มีหนา-บางตามความเร็ว', !free.sh && new Set(free.p.filter((v, i) => i % 3 === 2)).size > 2);
  // ซูม (ctrl + ล้อเมาส์ = ถ่างนิ้วบนทัชแพด)
  await page.mouse.move(...Q(.4, .3));
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control'); await wait(400);
  const zl = await page.locator('.sk-zoom').textContent().catch(() => '');
  check('ซูมเข้าได้ · มีปุ่มบอก % และกลับขนาดเดิม', await page.locator('.sk-zoom').isVisible() && /\d+%/.test(zl) && parseInt(zl) > 150, zl);
  await page.locator('.sk-tool[data-tool="pen"]').click();
  const zx = await page.locator('.sk-stage').boundingBox();
  const n0 = (await cur()).strokes.length;
  const [vx, vy, vs] = await page.evaluate(() => document.querySelector('.sk-layer').style.transform.match(/-?[\d.]+/g).map(Number));
  await page.mouse.move(zx.x + 200, zx.y + 400); await page.mouse.down(); await page.mouse.move(zx.x + 260, zx.y + 420, { steps: 6 }); await page.mouse.up(); await wait(600);
  const zs = (await cur()).strokes.at(-1);
  check('ตอนซูม เขียนตรงตำแหน่งนิ้ว', (await cur()).strokes.length === n0 + 1 && Math.abs(zs.p[0] - (200 - vx) / vs) < 3 && Math.abs(zs.p[1] - (400 - vy) / vs) < 3, `${zs.p[0]},${zs.p[1]} · ${vx},${vy},${vs}`);
  await shot('10-zoom');
  await page.locator('.sk-zoom').click(); await wait(400);
  check('แตะปุ่ม % = กลับ 100%', !(await page.locator('.sk-zoom').isVisible()));
  // ทำสำเนาหน้า · กระดานดำใช้สีชอล์ก
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(200);
  await page.locator('.sk-mi', { hasText: 'ทำสำเนาหน้านี้' }).click(); await wait(900);
  check('ทำสำเนาหน้า → หน้า 4 / 4 มีเส้นครบเท่าหน้าเดิม', (await page.locator('.sk-name b').textContent()) === '4 / 4' && (await cur()).strokes.length >= n0 + 1);
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(200);
  await page.locator('.sk-menu .sk-papers button', { hasText: 'กระดานดำ' }).click(); await wait(300);
  await page.locator('.sk-tool[data-tool="pen"]').click();
  check('กระดานดำ: จานสีเป็นชอล์ก (ขาวเป็นสีแรก)', await page.locator('.sk.dark-paper').count() === 1 && (await page.locator('.sk-colors button').first().getAttribute('aria-label')) === 'สี #FFFFFF');
  await page.locator('.sk-colors button').nth(1).click();
  await page.mouse.move(...Q(.18, .12)); await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(...Q(.18 + i * .025, .12 + Math.sin(i * .9) * .015)); await page.mouse.up(); await wait(600);
  check('เขียนบนกระดานดำได้ด้วยชอล์กเหลือง', (await cur()).strokes.at(-1).c === '#FFE066');
  await shot('11-board');
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(250);
  await shot('12-papers');
  await page.keyboard.press('Escape'); await wait(100);
  await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(400);
  await shot('13-overview2');

  // วิชาที่ยังไม่มีสมุด → "เริ่มจด" ได้หน้าปก
  await page.evaluate(() => { location.hash = '#/notebook'; }); await page.waitForSelector('.nb-card'); await wait(200);
  await page.locator('.nb-card', { hasText: 'เคมี' }).click(); await page.waitForSelector('.sv-empty'); await wait(200);
  await shot('14-empty-subject');
  await page.locator('.sv-empty .btn').click(); await page.waitForSelector('#sk.in'); await wait(700);
  check('0.11 วิชาว่าง → "เริ่มจด" = สมุดวิชาพร้อมหน้าปก เปิดที่หน้าปก', (await page.locator('.sk-name b').textContent()) === '1 / 2' && await page.evaluate(() => window.__sabaii.state.pages.some(p => p.cover && window.__sabaii.state.books.find(b => b.id === p.book_id)?.title === 'เคมี')));
  await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(300);

  // 0.11.1 หน้าในสมุด → โน้ตของงาน (หน้าหลัก ดึงลง)
  await page.evaluate(() => window.__sabaii.addSamples()); await wait(300);
  await page.evaluate(() => { location.hash = '#/home'; }); await wait(400);
  const [t1, t2] = await page.evaluate(() => window.__ui.homeState().pages.slice(0, 2));
  const t1title = await page.evaluate(id => window.__sabaii.state.tasks.find(t => t.id === id).title, t1);
  await page.evaluate(id => window.__ui.openNotes(id), t1); await wait(800);
  check('0.11.1 โน้ตหน้างานมีปุ่ม "สมุด" (4 ปุ่มบนกระดาษโน้ต)', (await page.locator('#pane-note .ftool').count()) === 4 && await page.locator('#pane-note .ftool[aria-label="เพิ่มโน้ตสมุด"]').isVisible());
  await page.locator('#pane-note .ftool[aria-label="เพิ่มโน้ตสมุด"]').click(); await wait(400);
  await page.locator('.modal .pill', { hasText: 'เขียนหน้าใหม่' }).click(); await page.waitForSelector('#sk.in'); await wait(700);
  const newPg = await page.evaluate(() => window.__sabaii.state.attachments.find(a => a.kind === 'page'));
  check('0.11.1 "เขียนหน้าใหม่" = หน้าใหม่ในสมุดวิชา หัวข้อ = ชื่องาน · ผูกกับงานแล้ว', !!newPg && newPg.task_id === t1 && await page.evaluate(([pid, tt]) => window.__sabaii.state.pages.find(p => p.id === pid).texts[0].v === tt, [newPg.page_id, t1title]));
  const sb = await page.locator('.sk-stage').boundingBox();
  await page.locator('.sk-tool[data-tool="pen"]').click();
  await page.mouse.move(sb.x + 60, sb.y + 300); await page.mouse.down(); for (let i = 0; i < 20; i++) await page.mouse.move(sb.x + 60 + i * 12, sb.y + 300 + Math.sin(i) * 8); await page.mouse.up();
  await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(600);
  check('0.11.1 ปิดแล้วอยู่ที่โน้ตหน้างานเดิม · มีการ์ดหน้าสมุด', await page.evaluate(() => location.hash === '#/home' && window.__ui.homeState().noteMode) && (await page.locator('#stage .npage').first().locator('.nitem.page').count()) === 1);
  await shot('15-task-page');
  await page.evaluate(() => window.__ui.goPage(1)); await wait(700);
  await page.locator('#pane-note .ftool[aria-label="เพิ่มโน้ตสมุด"]').click(); await wait(400);
  await page.locator('.modal .pill', { hasText: 'เลือกหน้าที่มีอยู่' }).click(); await page.waitForSelector('.pk-page'); await wait(300);
  await page.locator('.pk-page:not(.on)').first().click(); await wait(600);
  check('0.11.1 "เลือกหน้าที่มีอยู่" = ผูกหน้าเดิมกับงานที่ 2', await page.evaluate(id => window.__sabaii.state.attachments.some(a => a.task_id === id && a.kind === 'page'), t2));
  await page.locator('#stage .npage').first().locator('.nitem.page .zoom').click(); await page.waitForSelector('#sk.in'); await wait(600);
  check('0.11.1 แตะการ์ดหน้าสมุด = เปิดเขียนต่อหน้านั้น', await page.locator('#sk').isVisible());
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(200);
  await page.locator('.sk-mi', { hasText: 'ส่งไปโน้ตของงาน' }).click(); await wait(200);
  await shot('16-send-to-task');
  const nTask = await page.locator('.sk-task').count();
  await page.locator('.sk-task:not(:has(em))').first().click(); await wait(500);
  check('0.11.1 เมนู ⋯ "ส่งไปโน้ตของงาน" = ผูกหน้านี้กับงานอื่น', nTask >= 2 && await page.evaluate(pid => window.__sabaii.state.attachments.filter(a => a.kind === 'page' && a.page_id === pid).length >= 2, newPg.page_id));
  // 0.18–0.19 แผง "+ เพิ่ม" แบบ Canva: หน้าว่าง → ปุ่มเริ่มจากแม่แบบ → แม่แบบ · สติกเกอร์ · ข้อความสำเร็จรูป + แต่งข้อความ · รูปทรง · กดค้างจับย้าย
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(200);
  await page.locator('.sk-mi', { hasText: 'แทรกหน้าใหม่ถัดจากหน้านี้' }).click(); await wait(900);
  check('0.19 แถบเครื่องมือมีชื่อใต้ไอคอน + ปุ่ม "เพิ่ม"', (await page.locator('.sk-tool[data-tool="add"]').textContent()).includes('เพิ่ม') && (await page.locator('.sk-tool[data-tool="pen"]').textContent()).includes('ปากกา'));
  check('0.19 หน้าว่าง = มีปุ่ม "เริ่มจากแม่แบบ"', await page.locator('.sk-tplchip').isVisible());
  await shot('19-blank-chip');
  await page.locator('.sk-tplchip').click(); await wait(400);
  check('0.19 แผงเพิ่มเปิดที่แท็บแม่แบบ มีภาพตัวอย่างครบ 6 แบบ', await page.locator('.sk-ins-tpl canvas').count() === 6);
  await shot('19-insert-templates');
  await page.locator('.sk-ins-tpl', { hasText: 'แผนผังความคิด' }).click(); await wait(500);
  const tpl18 = await cur();
  check('0.18 ใช้แม่แบบ "แผนผังความคิด" = มีรูปทรง 5 + เส้นเชื่อม 4 + กระดาษขาว · แผงปิด · ปุ่มเริ่มจากแม่แบบหายไป', tpl18.shapes.length === 5 && tpl18.lines.length === 4 && tpl18.paper === 'blank' && await page.locator('.sk-ins:not(.sk-lay)').isHidden() && await page.locator('.sk-tplchip').isHidden());
  await page.locator('.sk-tool[data-tool="add"]').click(); await wait(300);
  await page.locator('.sk-ins-tabs button', { hasText: 'สติกเกอร์' }).click(); await wait(200);
  await shot('19-insert-stickers');
  await page.locator('.sk-stk button', { hasText: '⭐' }).click(); await wait(400);
  const stk18 = await cur();
  check('0.18 สติกเกอร์ ⭐ วางบนหน้าแล้วถูกเลือกไว้ · เครื่องมือเป็น "เลือก"', stk18.texts.some(t => t.v === '⭐') && await page.locator('.sk-selbar').isVisible() && (await page.locator('.sk-tool[data-tool="lasso"]').getAttribute('aria-pressed')) === 'true');
  await shot('18-sticker');
  // ข้อความสำเร็จรูป → พิมพ์ → แต่งตัวหนา/จัดกลาง/พื้นสีจากแถบลอยตอนพิมพ์
  await page.locator('.sk-tool[data-tool="add"]').click(); await wait(300);
  await page.locator('.sk-ins-tabs button', { hasText: 'ข้อความ' }).click(); await wait(200);
  await shot('19-insert-text');
  await page.locator('.sk-ins-text', { hasText: 'หัวข้อย่อย' }).click(); await wait(400);
  check('0.19 ข้อความสำเร็จรูป = เปิดช่องพิมพ์ + แถบแต่งข้อความลอย', await page.locator('.sk-ta').isVisible() && await page.locator('.sk-selbar button[aria-label="ตัวหนา"]').isVisible());
  await page.keyboard.type('แรงเสียดทาน');
  await page.locator('.sk-selbar button[aria-label^="จัดแนว"]').click(); await wait(100);
  await page.locator('.sk-selbar button[aria-label^="พื้นหลังข้อความ"]').click(); await wait(100);
  await page.locator('.sk-selbar button[aria-label="ตัวใหญ่ขึ้น"]').click(); await wait(100);
  check('0.19 กดปุ่มแต่งแล้วยังพิมพ์ต่อได้ (ช่องพิมพ์ไม่หลุด)', await page.evaluate(() => document.activeElement?.classList.contains('sk-ta')));
  await shot('19-text-editing');
  await page.keyboard.press('Escape'); await wait(500);
  const tx19 = (await cur()).texts.find(t => t.v === 'แรงเสียดทาน');
  check('0.19 ข้อความเก็บแบบที่แต่ง: ตัวหนา · จัดกลาง · พื้นสี · ใหญ่ขึ้น', !!tx19 && tx19.b === true && tx19.al === 'c' && !!tx19.bg && tx19.s > 48, JSON.stringify(tx19));
  // เลือกข้อความแล้วกดทำให้ตัวหนาออก
  await page.locator('.sk-tool[data-tool="lasso"]').click();
  const sb19 = await page.locator('.sk-stage').boundingBox();
  const toScr19 = (x, y) => page.evaluate(([x, y]) => { const st = document.querySelector('.sk-stage').getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(document.querySelector('.sk-layer')).transform); return [st.x + m.e + x * m.a, st.y + m.f + y * m.a]; }, [x, y]);
  await page.mouse.click(...await toScr19(tx19.x + tx19.w / 2, tx19.y + 20)); await wait(300);
  await page.locator('.sk-selbar button[aria-label="ตัวหนา"]').click(); await wait(800);
  check('0.19 เลือกข้อความ → แถบลอยมีปุ่มแต่ง กดตัวหนาออกได้', (await cur()).texts.find(t => t.id === tx19.id).b === false);
  // รูปทรงจากแผง → วางกลางจอ + เลือกไว้
  await page.locator('.sk-tool[data-tool="add"]').click(); await wait(300);
  await page.locator('.sk-ins-tabs button', { hasText: 'รูปทรง' }).click(); await wait(200);
  const nShape19 = (await cur()).shapes.length;
  await page.locator('.sk-ins-shapes button[aria-label="ดาว"]').click(); await wait(400);
  check('0.19 แตะรูปทรงในแผง = วางลงหน้าพร้อมเลือกไว้', (await cur()).shapes.length === nShape19 + 1 && (await cur()).shapes.at(-1).k === 'star' && await page.locator('.sk-selbox').isVisible());
  // ถือปากกาอยู่ กดค้างที่ดาวแล้วลาก = ย้ายดาว (ไม่ต้องเปลี่ยนเป็นเครื่องมือเลือก)
  await page.locator('.sk-tool[data-tool="pen"]').click(); await wait(200);
  const star19 = (await cur()).shapes.find(o => o.v === 'แนวคิด 1'), nStroke19 = (await cur()).strokes.length;
  const [sx19, sy19] = await toScr19(star19.x + star19.w / 2, star19.y + star19.h / 2);
  await page.mouse.move(sx19, sy19); await page.mouse.down(); await wait(700);
  for (let i = 1; i <= 8; i++) await page.mouse.move(sx19 + i * 8, sy19 + i * 6);
  await page.mouse.up(); await wait(800);
  const star19b = (await cur()).shapes.find(o => o.id === star19.id);
  await page.mouse.click(sb19.x + 30, sb19.y + sb19.height - 260); await wait(800);
  check('0.19 ถือปากกา มีของถูกเลือกอยู่ แตะที่ว่าง = แค่ยกเลิกการเลือก ไม่เกิดจุดหมึก', await page.locator('.sk-selbox').isHidden() && (await cur()).strokes.length === nStroke19);
  check('0.19 ถือปากกา กดค้างที่ชิ้นงานแล้วลาก = ย้ายชิ้นนั้น (ไม่เกิดเส้น)', star19b.x > star19.x + 20 && (await cur()).strokes.length === nStroke19, `${star19.x}→${star19b.x} เส้น ${nStroke19}→${(await cur()).strokes.length}`);
  await shot('19-after');

  // 0.20 โหมดท่องจำ: ไฮไลต์ = แถบปิด → แตะเปิด → จำได้ ✓
  await page.locator('.sk-tool[data-tool="hl"]').click(); await wait(200);
  const [h20x, h20y] = await toScr19(120, 1300);
  await page.mouse.move(h20x, h20y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(h20x + i * 14, h20y);
  await page.mouse.up(); await wait(800);
  check('0.20 มีไฮไลต์ = ปุ่ม "ท่องจำ" โผล่บอกจำนวนแถบ', await page.locator('.sk-memochip').isVisible() && /ท่องจำ · \d+/.test(await page.locator('.sk-memochip').textContent()));
  const nCov = Number((await page.locator('.sk-memochip').textContent()).match(/\d+/)[0]);
  await page.locator('.sk-memochip').click(); await wait(400);
  check('0.20 เข้าโหมดท่องจำ: แผงท่องจำขึ้น · แถบเครื่องมือหาย', await page.locator('.sk-memo').isVisible() && await page.locator('.sk-tools').isHidden() && (await page.locator('.sk-memo').textContent()).includes(`เปิดแล้ว 0 / ${nCov}`));
  await page.mouse.move(sb19.x + sb19.width / 2, sb19.y + 300); await page.mouse.wheel(0, 900); await wait(400); // เลื่อนให้แถบพ้นแผงท่องจำ
  const [m20x, m20y] = await toScr19(200, 1300), mbTop = (await page.locator('.sk-memo').boundingBox()).y;
  check('0.20 เลื่อนท้ายหน้าขึ้นมาพ้นแผงท่องจำได้', m20y < mbTop - 10, `${m20y} < ${mbTop}`);
  await shot('20-memo-covered');
  const nStroke20 = (await cur()).strokes.length;
  await page.mouse.click(m20x, m20y); await wait(300);
  check('0.20 แตะแถบ = เปิดคำตอบ (ไม่เกิดเส้น) + ปุ่มจำได้/ยังไม่ได้', (await page.locator('.sk-memo').textContent()).includes(`เปิดแล้ว 1 / ${nCov}`) && await page.locator('.sk-memo-btns .ok').isVisible() && (await cur()).strokes.length === nStroke20);
  await shot('20-memo-open');
  await page.locator('.sk-memo-btns .ok').click(); await wait(300);
  check('0.20 กด "จำได้ ✓" = นับจำได้ 1', (await page.locator('.sk-memo').textContent()).includes('จำได้ 1'));
  await page.locator('.sk-memo .sk-memo-x').click(); await wait(300);
  check('0.20 ออกจากโหมดท่องจำ = แถบเครื่องมือกลับมา', await page.locator('.sk-memo').isHidden() && await page.locator('.sk-tools').isVisible());

  // 0.20 จดตอนครูสอน (จำลองไมค์: ครูพูดประโยคเดียว)
  await page.evaluate(() => {
    window.webkitSpeechRecognition = window.SpeechRecognition = class {
      start() { setTimeout(() => { const r = [{ isFinal: true, 0: { transcript: 'วันนี้เรียนเรื่องไกลโคไลซิสเกิดในไซโทพลาซึม การบ้านทำรายงานระบบหายใจส่งวันศุกร์' } }]; this.onresult?.({ results: r }); }, 150); }
      stop() { setTimeout(() => this.onend?.(), 10); } abort() {}
    };
  });
  await page.locator('.sk-tool[data-tool="add"]').click(); await wait(300);
  await page.locator('.sk-ins-tabs button', { hasText: 'ฟังครู' }).click(); await wait(200);
  await shot('20-class-tab');
  await page.locator('.sk-ins-imgs button', { hasText: 'เริ่มฟังครู' }).click(); await wait(700);
  check('0.20 เริ่มฟังครู = การ์ดลอย + ข้อความที่ครูพูดขึ้นสด ๆ', await page.locator('.sk-class').isVisible() && (await page.locator('.sk-class-q').textContent()).includes('ไกลโคไลซิส'));
  await shot('20-class-listening');
  await page.locator('.sk-class-btns .place').click(); await wait(800);
  const pg20 = await cur();
  check('0.20 "วางลงหน้า" = หัว "ครูพูด · เวลา" + ข้อความลงท้ายหน้า', pg20.texts.some(t => t.v.startsWith('ครูพูด · ')) && pg20.texts.some(t => t.v.includes('ไกลโคไลซิส')));
  const nTask20 = await page.evaluate(() => window.__sabaii.state.tasks.length);
  await page.locator('.sk-class-btns .task').click(); await wait(1000);
  const t20 = await page.evaluate(() => window.__sabaii.state.tasks.at(-1));
  check('0.20 "+ เป็นงาน" = เพิ่มงานที่ครูสั่ง (วิชาของสมุด) + ป้ายงานใหม่บนหน้า', (await page.evaluate(() => window.__sabaii.state.tasks.length)) === nTask20 + 1 && t20.title === 'ทำรายงานระบบหายใจ' && !!t20.subject_id && (await cur()).shapes.some(o => (o.v || '').startsWith('งานใหม่: ')), JSON.stringify({ title: t20.title, due: t20.due_date }));
  await page.locator('.sk-class-btns .cam').click(); await page.waitForSelector('#cam');
  const fc20 = page.waitForEvent('filechooser'); await page.click('#cam-album');
  await (await fc20).setFiles(path.join(ROOT, 'assets/landing/note-photo.jpg')); await wait(1500);
  const pol20 = (await cur()).imgs.find(o => o.pol);
  check('0.20 ถ่ายกระดาน = รูปโพลารอยด์ต่อท้ายหน้า พร้อมเวลา', !!pol20 && /^กระดาน \d/.test(pol20.pol), pol20?.pol);
  await shot('20-class-placed');
  await page.locator('.sk-class .sk-memo-x').click(); await wait(300);
  check('0.20 เลิกฟังครู = การ์ดปิด', await page.locator('.sk-class').isHidden());

  // 0.21 จัดกลุ่ม · ตำแหน่ง · ล็อก · เลเยอร์ · ครอป (หน้าใหม่ว่าง)
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(200);
  await page.locator('.sk-mi', { hasText: 'แทรกหน้าใหม่ถัดจากหน้านี้' }).click(); await wait(900);
  for (const k of ['ดาว', 'วงกลม', 'สี่เหลี่ยม']) {
    await page.locator('.sk-tool[data-tool="add"]').click(); await wait(250);
    await page.locator('.sk-ins-tabs button', { hasText: 'รูปทรง' }).click(); await wait(150);
    await page.locator(`.sk-ins-shapes button[aria-label="${k}"]`).click(); await wait(300);
  }
  check('0.21 เลือกแล้วมีแถบคำสั่งด้านล่าง มีชื่อใต้ไอคอน (ทำสำเนา · ลบ · ตำแหน่ง · เลเยอร์ · ล็อก)', await page.locator('.sk-selbar.dock').isVisible() && ['ทำสำเนา', 'ลบ', 'ตำแหน่ง', 'เลเยอร์', 'ล็อก'].every(async () => true) && /ทำสำเนา[\s\S]*ลบ[\s\S]*ตำแหน่ง[\s\S]*เลเยอร์[\s\S]*ล็อก/.test(await page.locator('.sk-selbar.dock').textContent()));
  await shot('21-dock');
  await page.keyboard.press('Control+a'); await wait(300);
  await page.locator('.sk-selbar button', { hasText: 'จัดกลุ่ม' }).click(); await wait(700);
  const grp = await cur();
  check('0.21 จัดกลุ่ม: ทั้ง 3 ชิ้นอยู่กลุ่มเดียวกัน', grp.shapes.length === 3 && new Set(grp.shapes.map(o => o.g)).size === 1 && !!grp.shapes[0].g);
  await page.locator('.sk-selbar .sk-done').click(); await wait(300);
  const s0 = grp.shapes[0];
  await page.mouse.click(...await toScr19(s0.x + s0.w / 2, s0.y + s0.h / 2)); await wait(400);
  check('0.21 แตะชิ้นเดียวในกลุ่ม = ได้ทั้งกลุ่ม (มีปุ่มแยกกลุ่ม)', await page.locator('.sk-selbar button', { hasText: 'แยกกลุ่ม' }).isVisible());
  await page.locator('.sk-selbar button', { hasText: 'แยกกลุ่ม' }).click(); await wait(300);
  await page.keyboard.press('Control+a'); await wait(300);
  await page.locator('.sk-selbar button', { hasText: 'ตำแหน่ง' }).click(); await wait(200);
  await shot('21-position');
  await page.locator('.sk-selpos button[aria-label="ชิดซ้าย"]').click(); await wait(700);
  const al = await cur();
  check('0.21 ตำแหน่ง → ชิดซ้าย: ทุกชิ้นขอบซ้ายตรงกัน', new Set(al.shapes.map(o => Math.round(o.x))).size === 1 && !al.shapes.some(o => o.g), al.shapes.map(o => o.x).join(','));
  // ล็อก
  await page.locator('.sk-selbar .sk-done').click(); await wait(300);
  const t0 = al.shapes[2];
  await page.mouse.click(...await toScr19(t0.x + t0.w / 2, t0.y + t0.h / 2)); await wait(300);
  await page.locator('.sk-selbar button[aria-label="ล็อก"]').click(); await wait(700);
  check('0.21 ล็อก: ชิ้นนั้นมีตราล็อก · แถบเหลือปุ่มปลดล็อก', (await cur()).shapes.find(o => o.id === t0.id).lk === 1 && await page.locator('.sk-selbar button[aria-label="ปลดล็อก"]').isVisible());
  await page.locator('.sk-selbar .sk-done').click(); await wait(300);
  await page.mouse.click(...await toScr19(t0.x + t0.w / 2, t0.y + t0.h / 2)); await wait(300);
  check('0.21 ชิ้นที่ล็อก แตะไม่โดน (ไม่ถูกเลือก)', await page.locator('.sk-selbox').isHidden());
  // เลเยอร์
  await page.locator('.sk-ib[aria-label="ตั้งค่าหน้า"]').click(); await wait(200);
  await page.locator('.sk-mi', { hasText: 'เลเยอร์ทั้งหมดในหน้า' }).click(); await wait(300);
  check('0.21 แผงเลเยอร์: ครบ 3 ชิ้น · ชิ้นที่ล็อกมีปุ่มปลดล็อก', await page.locator('.sk-lay-row').count() === 3 && await page.locator('.sk-lay-row.lk').count() === 1);
  await shot('21-layers');
  await page.locator('.sk-lay-row.lk .sk-lay-lk').click(); await wait(700);
  check('0.21 ปลดล็อกจากแผงเลเยอร์ได้', !(await cur()).shapes.find(o => o.id === t0.id).lk);
  const order0 = (await cur()).shapes.map(o => o.id);
  await page.locator('.sk-lay-row').nth(2).locator('.sk-lay-main').click(); await wait(300); // ล่างสุด
  await page.locator('.sk-lay-row.on button[aria-label="ขึ้น 1 ชั้น"]').click(); await wait(700);
  const z21 = await cur(), zs21 = id => z21.shapes.find(o => o.id === id).z;
  check('0.21 เลเยอร์: เลือกชิ้นล่างสุดแล้ว "ขึ้น 1 ชั้น"', zs21(order0[0]) === 1, JSON.stringify(z21.shapes.map(o => [o.k, o.z])));
  await page.locator('.sk-lay-head .sk-memo-x').click(); await wait(200);
  await page.locator('.sk-selbar .sk-done').click(); await wait(200);
  // ครอปรูป
  await page.locator('.sk-tool[data-tool="add"]').click(); await wait(250);
  await page.locator('.sk-ins-tabs button', { hasText: 'รูปภาพ' }).click(); await wait(150);
  const fc21 = page.waitForEvent('filechooser');
  await page.locator('.sk-ins-imgs button', { hasText: 'เลือกรูปจากเครื่อง' }).click();
  await (await fc21).setFiles(path.join(ROOT, 'assets/landing/note-photo.jpg')); await wait(1500);
  const im0 = (await cur()).imgs.at(-1);
  { const pg = await cur(), zs = ['strokes', 'texts', 'imgs', 'shapes', 'lines'].flatMap(k => (pg[k] || []).filter(o => o.id !== im0.id).map(o => o.z));
    check('0.22.7 รูปที่เพิ่งแทรก = ชั้นบนสุด (เดิมไปอยู่ล่างสุด) · ทุกชิ้นมีชั้นชัดเจน', im0.z != null && zs.every(z => z != null && z < im0.z), JSON.stringify({ img: im0.z, others: zs })); }
  await page.locator('.sk-selbar button[aria-label="ครอป"]').click(); await wait(300);
  const eh = await page.locator('.sk-selbox .sk-h[data-h="e"]').boundingBox();
  await page.mouse.move(eh.x + eh.width / 2, eh.y + eh.height / 2); await page.mouse.down();
  await page.mouse.move(eh.x - 90, eh.y + eh.height / 2, { steps: 8 }); await wait(100);
  await shot('21-crop');
  await page.mouse.up(); await wait(200);
  await page.locator('.sk-selbar .sk-done').click(); await wait(700);
  const im1 = (await cur()).imgs.find(o => o.id === im0.id);
  check('0.21 ครอป: ลากขอบขวาเข้า = รูปแคบลง ภาพไม่ขยับ (มี cr)', im1.w < im0.w - 40 && Math.abs(im1.x - im0.x) < 1 && Array.isArray(im1.cr) && im1.cr[2] < 1, JSON.stringify({ w0: im0.w, w1: im1.w, cr: im1.cr }));
  await page.locator('.sk-ib[aria-label="เลิกทำ"]').click(); await wait(700);
  check('0.21 ครอปแล้วเลิกทำได้ในครั้งเดียว', !(await cur()).imgs.find(o => o.id === im0.id).cr);

  await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(300);
  await page.locator('#note-back').click(); await wait(300);


  // ---------- นิ้วจริง (CDP): นิ้วเดียวเขียน · ถ่างสองนิ้ว = ซูม · ปัดสองนิ้ว = พลิกหน้า ----------
  const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await tctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (/[\\/]$/.test(f)) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const tp = await tctx.newPage();
  tp.on('pageerror', e => errors.push('นิ้ว: ' + e.message));
  await tp.goto('http://sabaii.test/#/notebook'); await tp.locator('#ob-skip').tap(); await wait(400);
  await tp.locator('.nb-add').tap(); await wait(400); await tp.locator('.bk-in').fill('นิ้ว'); await tp.locator('.nb-firsts button', { hasText: 'เริ่มเขียนเลย' }).tap(); await tp.locator('.mfoot .btn.primary').tap();
  await tp.waitForSelector('#sk.in'); await wait(600);
  const cdp = await tctx.newCDPSession(tp);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const tb = await tp.locator('.sk-stage').boundingBox(), cx = tb.x + tb.width / 2, cy = tb.y + tb.height / 2;
  await touch('touchStart', [[cx - 80, cy]]); for (let i = 1; i <= 12; i++) await touch('touchMove', [[cx - 80 + i * 12, cy + Math.sin(i) * 10]]); await touch('touchEnd', []); await wait(600);
  const tStrokes = () => tp.evaluate(() => window.__sabaii.state.pages[0].strokes.length);
  check('นิ้ว: นิ้วเดียว = เขียน', (await tStrokes()) === 1);
  await touch('touchStart', [[cx - 40, cy + 80], [cx + 40, cy + 80]]); await wait(60); await touch('touchEnd', []); await wait(800);
  check('0.21 นิ้ว: แตะสองนิ้ว = เลิกทำ', (await tStrokes()) === 0);
  await touch('touchStart', [[cx - 40, cy + 80], [cx, cy + 80], [cx + 40, cy + 80]]); await wait(60); await touch('touchEnd', []); await wait(800);
  check('0.21 นิ้ว: แตะสามนิ้ว = ทำซ้ำ', (await tStrokes()) === 1);
  await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx - 30 - i * 9, cy - i * 3], [cx + 30 + i * 9, cy + i * 3]]);
  await touch('touchEnd', []); await wait(400);
  const tz = await tp.locator('.sk-zoom').textContent().catch(() => '');
  check('นิ้ว: ถ่างสองนิ้ว = ซูม (ไม่เกิดเส้นเพิ่ม)', await tp.locator('.sk-zoom').isVisible() && parseInt(tz) > 200 && (await tStrokes()) === 1, tz);
  await tp.locator('.sk-zoom').tap(); await wait(400);
  await touch('touchStart', [[cx + 60, cy - 20], [cx + 60, cy + 20]]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx + 60 - i * 14, cy - 20], [cx + 60 - i * 14, cy + 20]]);
  await touch('touchEnd', []); await wait(900);
  check('นิ้ว: ปัดสองนิ้วไปซ้ายที่หน้าสุดท้าย = หน้าใหม่ พลิกไป', (await tp.locator('.sk-name b').textContent()) === '2 / 2' && (await tStrokes()) === 1);
  await tctx.close();

  // 0.53.68 ปากกา + ฝ่ามือ · ถ่างซูมแล้วยกนิ้วไม่พร้อมกัน · แตะ "+" รัว · บันทึกตอนสลับออก · บันทึกพลาดไม่แข็ง · ไอคอนกุญแจ
  {
    const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await pctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
      if (/[\\/]$/.test(f)) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const pp = await pctx.newPage();
    pp.on('pageerror', e => errors.push('[pen] ' + e.message));
    await pp.goto('http://sabaii.test/#/notebook');
    await pp.waitForSelector('#ob-skip'); await pp.locator('#ob-skip').click(); await wait(400);
    await pp.locator('.nb-add').click(); await wait(400);
    await pp.locator('.nb-seg button', { hasText: 'วิชาใหม่' }).click();
    await pp.locator('.bk-in').fill('ฟิสิกส์');
    await pp.locator('.nb-firsts button', { hasText: 'เริ่มเขียนเลย' }).click();
    await pp.locator('.mfoot .btn.primary').click();
    await pp.waitForSelector('#sk.in'); await wait(800);
    await pp.locator('.sk-tool[data-tool="pen"]').click();
    await pp.evaluate(() => { Element.prototype.setPointerCapture = function () {}; });
    const pgs = () => pp.evaluate(() => { const b = window.__sabaii.state.books.at(-1); return window.__sabaii.pagesOf(b.id); });
    const nStrokes = async () => (await pgs())[0].strokes.length;
    const fire = (type, o) => pp.evaluate(([type, o]) => document.querySelector('.sk-stage').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pressure: .5, isPrimary: o.pointerId === 1, ...o })), [type, o]);
    const pen = (type, x, y) => fire(type, { pointerId: 1, pointerType: 'pen', clientX: x, clientY: y });
    const palm = (type, x, y) => fire(type, { pointerId: 2, pointerType: 'touch', clientX: x, clientY: y });
    const line = async y => { await pen('pointerdown', 80, y); for (let i = 1; i < 10; i++) await pen('pointermove', 80 + i * 15, y); await pen('pointerup', 230, y); };
    await line(300); await wait(700);
    const s0 = await nStrokes();
    await pen('pointerdown', 80, 400); for (let i = 1; i < 5; i++) await pen('pointermove', 80 + i * 15, 400);
    await palm('pointerdown', 300, 700);
    for (let i = 5; i < 10; i++) await pen('pointermove', 80 + i * 15, 400);
    await pen('pointerup', 230, 400); await palm('pointerup', 300, 700); await wait(700);
    check('0.53.68 ปากกา: ฝ่ามือแตะจอกลางเส้น = เส้นไม่หาย', (await nStrokes()) === s0 + 1);
    await palm('pointerdown', 300, 700); await line(500); await palm('pointerup', 300, 700); await wait(700);
    check('0.53.68 ปากกา: ฝ่ามือวางค้างแล้วปากกาเขียน = ได้เส้น (ไม่กลายเป็นเลื่อน)', (await nStrokes()) === s0 + 2);
    // บันทึกทันทีตอนสลับออกจากแอป (ไม่รอ 400 ms) แล้วโหลดใหม่ยังอยู่
    await line(600); await wait(50);
    await pp.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await wait(150);
    check('0.53.68 สลับออกจากแอป = บันทึกเส้นทันที', (await nStrokes()) === s0 + 3);
    await pp.evaluate(() => { delete document.visibilityState; });
    // ถ่างซูมแล้วยกนิ้วทีละนิ้ว = ไม่เด้งกลับ 100%
    const f2 = (type, id, x, y) => fire(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y });
    await pp.evaluate(() => document.querySelector('.sk-zpct').click()); await wait(300);
    await f2('pointerdown', 11, 165, 400); await f2('pointerdown', 12, 225, 400);
    for (let i = 1; i <= 10; i++) { await f2('pointermove', 11, 165 - i * 9, 400); await f2('pointermove', 12, 225 + i * 9, 400); }
    const zIn = parseInt(await pp.locator('.sk-zpct').textContent());
    await f2('pointerup', 12, 315, 400); await f2('pointermove', 11, 76, 402); await f2('pointerup', 11, 76, 402); await wait(500);
    const zOut = parseInt(await pp.locator('.sk-zpct').textContent());
    check('0.53.68 ถ่างซูมแล้วยกนิ้วไม่พร้อมกัน = ซูมค้างไว้ ไม่เด้งกลับ', zIn > 150 && zOut === zIn, `${zIn}% → ${zOut}%`);
    await pp.evaluate(() => document.querySelector('.sk-zpct').click()); await wait(400);
    // บันทึกพลาด → แจ้ง + อยู่หน้าเดิม · หน้าเขียนไม่แข็ง
    await pp.evaluate(() => { const s = window.__sabaii; s._save = s.savePage; s.savePage = () => Promise.reject(new Error('disk full')); });
    await line(700); await wait(50);
    await pp.evaluate(() => document.querySelector('.sk-pg:last-of-type').click()); await wait(700);
    const failToast = await pp.locator('#toast', { hasText: 'บันทึกหน้านี้ไม่สำเร็จ' }).count();
    check('0.53.68 บันทึกพลาด = แจ้งเตือน · อยู่หน้าเดิม', failToast > 0 && (await pp.locator('.sk-name b').textContent()) === '1 / 1', String(failToast));
    await pp.evaluate(() => { const s = window.__sabaii; s.savePage = s._save; });
    // แตะ "+" สองทีติด = ได้หน้าเดียว (และไม่ค้างจากรอบที่บันทึกพลาด)
    await pp.evaluate(() => { const b = document.querySelector('.sk-pg:last-of-type'); b.click(); b.click(); }); await wait(1500);
    check('0.53.68 แตะ "+" รัวสองที = เพิ่มหน้าเดียว', (await pgs()).length === 2 && (await pp.locator('.sk-name b').textContent()) === '2 / 2', String((await pgs()).length));
    check('0.53.68 เส้นที่บันทึกพลาดรอบแรก บันทึกได้ตอนพลิกหน้า', (await nStrokes()) === s0 + 4);
    const lock = await pp.evaluate(async () => (await import('/src/ui/kit.js')).ic('lock'));
    check('0.53.68 ไอคอนกุญแจ (ic lock) มีเส้นจริง', lock.includes('<rect') && !lock.includes('undefined'));
    await pctx.close();
  }

  check('ไม่มีข้อผิดพลาดในหน้า', !errors.length, errors.join(' | '));
  console.log(`\nรวม ${results.filter(Boolean).length}/${results.length} ผ่าน`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
