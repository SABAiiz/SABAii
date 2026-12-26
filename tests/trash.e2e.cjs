// 0.99.67 งานที่ลบ · ที่เก็บเต็ม · ส่งครบทุกงาน · node tests/trash.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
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
  page.on('pageerror', e => errors.push(e.message));
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/trash-${n}.png` }); };
  const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await wait(700); };
  await page.goto('http://sabaii.test/#/home');
  await page.locator('#ob-skip').click(); await wait(500);

  const toast = () => page.locator('#toast').textContent();
  const theme = async t => { await page.evaluate(t => { localStorage.setItem('sabaii.theme', t); window.sabaiiTheme.apply(); document.querySelector('#toast')?.classList.remove('show'); }, t); await wait(900); };
  const openTrash = async () => { await go('#/me/set'); await page.locator('.list-btn', { hasText: 'ข้อมูลของฉัน' }).click(); await wait(450); await page.locator('.mdata .list-btn', { hasText: 'งานที่ลบ' }).click(); await wait(800); };

  // ยังไม่เคยลบอะไร
  await openTrash();
  check('งานที่ลบ: ว่าง = บอกว่าไม่มี', /ไม่มีงานที่ลบ/.test(await page.locator('.trash').textContent()));
  await page.keyboard.press('Escape'); await wait(500);

  // ลบ → กู้คืน
  await page.evaluate(async () => { const s = window.__sabaii;
    const [a] = await s.addTasks([{ title: 'ใบงานที่ 7 สมการ', subject_name: 'คณิตศาสตร์', draft_key: 'x1' }]); await s.addAttachment(a.id, { kind: 'text', text: 'ทำข้อ 1–20' });
    const [b] = await s.addTasks([{ title: 'รายงานระบบนิเวศในป่าชายเลน พร้อมภาพประกอบและบรรณานุกรมอย่างน้อย 5 รายการ', subject_name: 'ชีววิทยา', draft_key: 'x2' }]);
    await s.removeTask(a.id); await s.patchTask(b.id, { deleted_at: new Date(Date.now() - 3 * 86400000).toISOString() }); });
  await openTrash();
  check('งานที่ลบ: ขึ้นครบ ลบล่าสุดก่อน', (await page.locator('.trash .rp-brow b').allTextContents())[0] === 'ใบงานที่ 7 สมการ' && await page.locator('.trash .rp-brow').count() === 2);
  check('งานที่ลบ: บอกวันที่ลบกับวันที่เหลือ', /ลบวันนี้ · เหลือ 30 วัน/.test(await page.locator('.trash .rp-brow').first().textContent()), await page.locator('.trash .rp-brow').first().textContent());
  check('งานที่ลบ: ไม่ล้นจอ', await page.locator('.trash').evaluate(e => e.scrollWidth <= e.clientWidth));
  if (SHOTS) { await theme('light'); await shot('list'); await theme('dark'); await shot('list-dark'); await theme('light'); }
  await page.locator('.trash .pbtn').first().click(); await wait(500);
  check('กู้คืน: งานกับโน้ตกลับมา · แถวหาย', await page.evaluate(() => { const s = window.__sabaii, t = s.state.tasks.find(x => x.draft_key === 'x1'); return !t.deleted_at && s.attachmentsOf(t.id).length === 1; }) && await page.locator('.trash .rp-brow').count() === 1);
  check('งานที่ลบ: ป้ายวิชาไม่ยืด', await page.locator('.trash .badge').first().evaluate(e => e.offsetWidth === e.offsetHeight));
  check('งานที่ลบหลายวันแล้ว: "ลบเมื่อ …"', /ลบเมื่อ .+ · เหลือ 27 วัน/.test(await page.locator('.trash .rp-brow').textContent()));
  await shot('restored');
  await page.locator('#toast button', { hasText: 'เปิดดู' }).click(); await wait(1200);
  check('กู้คืน › เปิดดู: ไปหน้างาน', /#\/task\//.test(page.url()) && /ใบงานที่ 7 สมการ/.test(await page.locator('#page').textContent()));

  // ส่งครบ
  await page.evaluate(async () => { for (const t of window.__sabaii.state.tasks.filter(t => !t.deleted_at)) await window.__sabaii.patchTask(t.id, { status: 'done', completed_at: new Date().toISOString() }); });
  await go('#/home'); await wait(3500);
  check('ส่งครบ: การ์ดบอกว่าส่งครบ ไม่ชวนลองงานตัวอย่าง ปุ่มเพิ่มงานยังอยู่', await page.locator('.pane-home .nw > b').textContent() === 'ส่งครบทุกงานแล้ว' && await page.locator('.pane-home .nw-try').count() === 0 && await page.locator('.pane-home .nw-acts button').count() === 1);
  if (SHOTS) { await shot('alldone'); await theme('dark'); await shot('alldone-dark'); await theme('light'); }

  // ที่เก็บเต็ม
  await page.evaluate(() => { const put = IDBObjectStore.prototype.put; window.full = true; IDBObjectStore.prototype.put = function (...a) { if (window.full) throw new DOMException('The current transaction exceeded its quota limitations.', 'QuotaExceededError'); return put.apply(this, a); }; });
  await page.locator('button.tile', { hasText: 'พิมพ์' }).click(); await page.fill('#add-text', 'คณิต ใบงาน 9 ส่งพรุ่งนี้'); await page.locator('#add-save').click(); await wait(700);
  check('ที่เก็บเต็ม: บอกเป็นไทย ที่พิมพ์ไว้ยังอยู่', /ที่เก็บในเครื่องเต็ม/.test(await toast()) && !/quota/.test(await toast()) && /ใบงาน 9/.test(await page.inputValue('#add-text')), await toast());
  if (SHOTS) { await shot('full');  }
  await page.evaluate(() => { window.full = false; }); await page.locator('#add-save').click(); await wait(900);
  check('ที่เก็บว่างแล้ว: กดบันทึกอีกครั้งได้ งานไม่ซ้ำ', await page.evaluate(() => window.__sabaii.state.tasks.filter(t => /ใบงาน 9/.test(t.title)).length) === 1);
  await wait(3500); errors.length = 0;
  await page.evaluate(() => { window.full = true; }); await page.locator('.pane-home .trow button').last().click(); await wait(900);
  check('ที่เก็บเต็มตอนติ๊กส่ง: ไม่เงียบ', /ที่เก็บในเครื่องเต็ม/.test(await toast()), await toast());
  check('ข้อผิดพลาดที่หลุดมีแค่ที่เก็บเต็ม', errors.every(e => /ที่เก็บในเครื่องเต็ม|quota/.test(e)), errors.join(' / '));
  await browser.close();
  console.log(bad ? `ตก ${bad}` : 'ผ่านหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
