// การ์ดแชร์ลง IG Story (0.17) — ปุ่มแชร์ในชั้นโน้ต · รูป 1080×1920 · บันทึกรูปได้เมื่อแชร์ไฟล์ไม่ได้ · ป้าย "พิเศษ" ในตัวเลือกหน้าโน้ต
//   node tests/share.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), BASE = 'http://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', acceptDownloads: true });
  await ctx.clock.setFixedTime(new Date('2026-11-16T09:40:00Z'));
  await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/home');
  await page.waitForSelector('#ob-skip'); await page.locator('#ob-skip').click(); await wait(400);
  await page.evaluate(() => window.__sabaii.addSamples()); await wait(500);

  // เข้าชั้นโน้ต
  await page.evaluate(() => window.__ui.openNotes(window.__ui.homeState().pages[0] || window.__sabaii.state.tasks[0].id)); await wait(700);
  check('ชั้นโน้ต: มีปุ่มแชร์ลอย', await page.locator('#note-share').isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/share-01-note.png` });
  const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 844 }); await wait(300);
    const [sh, hand, chip] = await Promise.all(['#note-share', '#note-hand', '#note-chip'].map(s => page.locator(s).boundingBox()));
    check(`จอ ${w}: ปุ่มแชร์ไม่ทับปุ่มมือ/ป้ายวิชา`, !overlap(sh, hand) && !overlap(sh, chip), JSON.stringify({ sh, chip }));
  }
  await page.setViewportSize({ width: 390, height: 844 }); await wait(300);

  await page.locator('#note-share').click();
  await page.waitForSelector('.sc-prev', { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('.sc-prev')?.complete && document.querySelector('.sc-prev').naturalWidth > 0);
  const nat = await page.evaluate(() => { const i = document.querySelector('.sc-prev'); return [i.naturalWidth, i.naturalHeight]; });
  check('รูปการ์ดขนาด Story 1080×1920', nat[0] === 1080 && nat[1] === 1920, nat.join('×'));
  check('มีปุ่มบันทึกรูป', await page.locator('#sc-save').isVisible());
  if (SHOTS) {
    await wait(400); await page.screenshot({ path: `${SHOTS}/share-02-modal.png` });
    const b64 = await page.evaluate(async () => { const r = await fetch(document.querySelector('.sc-prev').src); const b = await r.blob(); return new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(b); }); });
    fs.writeFileSync(`${SHOTS}/share-card.png`, Buffer.from(b64, 'base64'));
  }
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.locator('#sc-save').click()]);
  check('บันทึกรูป = ดาวน์โหลดไฟล์ .png', !!dl && /\.png$/.test(dl.suggestedFilename()), dl?.suggestedFilename());

  // ป้าย "พิเศษ" ในตัวเลือกหน้าโน้ต
  await page.keyboard.press('Escape'); await wait(400);
  await page.evaluate(() => { location.hash = '#/me'; }); await wait(600);
  await page.locator('button', { hasText: 'หน้าโน้ตงาน' }).first().click(); await wait(500);
  const tiers = await page.locator('.stylepick .tier').count();
  check('ตัวเลือกหน้าโน้ต: ป้าย "พิเศษ" 3 แบบ · ยังเลือกได้ทุกแบบ', tiers === 3, String(tiers));

  check('ไม่มีข้อผิดพลาดในหน้า', errors.length === 0, errors.join(' | '));
  await browser.close();
  const bad = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} ผ่าน`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
