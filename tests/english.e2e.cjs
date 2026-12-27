// 0.99.63 ใช้แอปเป็นภาษาอังกฤษล้วน: สลับที่หน้าเข้าสู่ระบบ / ลิงก์ ?lang=en / ตั้งค่า · ทุกหน้าหลักต้องไม่มีตัวไทยเหลือ (นอกจากชื่อภาษาบนปุ่มสลับ)
//   node tests/english.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { signedIn } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2] || null, BASE = 'http://sabaii.test/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const results = [], check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
/** ตัวไทยที่เห็นหรือโปรแกรมอ่านหน้าจออ่าน (ไอคอนวิชาภาษาไทยเป็นรูปตัว ก) */
const thai = p => p.evaluate(() => {
  const TH = /[\u0e00-\u0e7f]/, out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (TH.test(n.data) && !n.parentElement.closest('svg, noscript, script, [lang="th"]')) out.push(n.data.trim());
  for (const a of ['aria-label', 'placeholder', 'title', 'alt']) for (const e of document.querySelectorAll(`[${a}]`)) if (TH.test(e.getAttribute(a))) out.push(`${a}: ${e.getAttribute(a)}`);
  return [...new Set(out)];
});

(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch()), errors = [];
  const open = async (dark, inside) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-US', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', isMobile: true, hasTouch: true });
    await ctx.route(BASE + '**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    if (inside) { await signedIn(ctx); await ctx.addInitScript(() => { const s = JSON.parse(localStorage.getItem('sabaii-auth')); s.user.name = 'Alex Kim'; localStorage.setItem('sabaii-auth', JSON.stringify(s)); }); }
    if (dark) await ctx.addInitScript(() => localStorage.setItem('sabaii.theme', 'dark'));
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    return p;
  };
  const shot = async (p, n) => { if (!SHOTS) return; await p.evaluate(() => document.getElementById('toast')?.classList.remove('show')); await wait(500); await p.screenshot({ path: `${SHOTS}/${n}.png` }); };

  // หน้าเข้าสู่ระบบ: เริ่มเป็นไทยแม้เครื่องตั้งอังกฤษ · แตะแล้วเป็นอังกฤษทั้งหน้า · แตะกลับได้
  for (const dark of [false, true]) {
    const p = await open(dark, false), t = dark ? 'dark' : 'light';
    await p.goto(BASE); await p.waitForSelector('#lg-title'); await wait(500);
    if (!dark) check('ค่าเริ่มต้นเป็นไทย ไม่โหลดพจนานุกรม', await p.textContent('#lg-title') === 'ยินดีต้อนรับสู่ SABAii' && await p.evaluate(() => !globalThis.SABAII_EN && document.documentElement.lang === 'th'));
    const mid = () => p.evaluate(() => { const a = document.querySelector('.lg-top img').getBoundingClientRect(), b = document.querySelector('.lg-top > span').getBoundingClientRect(); return Math.round((a.left + b.right) / 2 - innerWidth / 2); });
    if (!dark) check('โลโก้ยังอยู่กลางจอ (ปุ่มภาษาไม่ดัน)', Math.abs(await mid()) <= 1, String(await mid()));
    await shot(p, `${t}-0-login-th`);
    await Promise.all([p.waitForNavigation(), p.click('.lg-lang')]); await p.waitForSelector('#lg-title'); await wait(500);
    const left = await thai(p); check(`หน้าเข้าสู่ระบบเป็นอังกฤษล้วน (${t})`, await p.textContent('#lg-title') === 'Welcome to SABAii' && !left.length && await p.evaluate(() => document.documentElement.lang === 'en'), left.join(' | '));
    await shot(p, `${t}-1-login`);
    if (!dark) { await Promise.all([p.waitForNavigation(), p.click('.lg-lang')]); await p.waitForSelector('#lg-title'); check('แตะ "ภาษาไทย" กลับเป็นไทย', await p.textContent('#lg-title') === 'ยินดีต้อนรับสู่ SABAii'); }
    await p.context().close();
  }

  const walk = async dark => {
    const p = await open(dark, true), t = dark ? 'dark' : 'light', bad = [];
    const see = async n => { await wait(500); const l = await thai(p); if (l.length) bad.push(`${n}: ${l.join(' | ')}`); await shot(p, `${t}-${n}`); };
    await p.goto(BASE + '?lang=en#/home'); await p.waitForSelector('#onboard'); await wait(600);
    if (!dark) check('ลิงก์ ?lang=en เปิดเป็นอังกฤษ และลบออกจากที่อยู่', !/lang=/.test(p.url()) && await p.evaluate(() => localStorage.getItem('sabaii.lang') === 'en'));
    await see('2-subjects'); await p.click('#ob-skip'); await wait(900); await see('3-home-empty');
    const add = async (text, n) => { await p.locator('.tile').nth(2).click(); await p.fill('#add-text', text); await wait(300); if (n) await see(n); await p.click('#add-save'); await wait(700); };
    await add('Maths worksheet 7 due tomorrow by 4pm', '4-type');
    await add('Science quiz next Tuesday'); await add('English essay due Friday');
    const got = await p.evaluate(() => { const s = window.__sabaii.state, d = new Date(); d.setDate(d.getDate() + 1); const x = s.tasks.find(t => t.title === 'Worksheet 7'); return x && [s.subjects.find(y => y.id === x.subject_id)?.name, x.due_time, x.due_date === d.toLocaleDateString('sv-SE')].join(); });
    if (!dark) check('พิมพ์อังกฤษ: แยกวิชา วัน เวลา (เก็บวิชาเป็นชื่อเดิม)', got === 'คณิตศาสตร์,16:00,true', got);
    await see('5-home');
    for (const [n, h] of [['6-library', '#/tasks'], ['7-room', '#/room'], ['8-me', '#/me'], ['9-settings', '#/me/set'], ['10-edit', '#/me/edit'], ['11-notebook', '#/notebook']]) { await p.evaluate(x => { location.hash = x; }, h); await wait(900); await see(n); }
    const ids = await p.evaluate(() => { const s = window.__sabaii.state; return [s.subjects[0].id, s.tasks.find(t => t.title === 'Worksheet 7').id]; });
    await p.evaluate(x => { location.hash = '#/subject/' + x; }, ids[0]); await wait(900); await see('12-subject');
    await p.evaluate(x => { location.hash = '#/note/' + x; }, ids[1]); await wait(1200); await see('13-note');
    check(`ทุกหน้าหลักไม่มีตัวไทยเหลือ (${t})`, !bad.length, bad.join(' ‖ '));
    if (dark) return p.context().close();
    // สลับกลับในตั้งค่า
    await p.evaluate(() => { location.hash = '#/me/set'; }); await p.waitForSelector('.mrow-lang'); await wait(500);
    await Promise.all([p.waitForNavigation(), p.locator('.mrow-lang button[lang="th"]').click()]); await p.waitForSelector('#nav a span, #nav a'); await wait(1200);
    check('ตั้งค่า › ภาษา: สลับกลับเป็นไทย งานยังอยู่ครบ', await p.evaluate(() => !globalThis.SABAII_EN && window.__sabaii.state.tasks.filter(t => !t.deleted_at).length === 3) && (await p.textContent('#nav')).includes('คลัง'));
    await p.context().close();
  };
  await Promise.all([walk(false), walk(true)]);
  check('ไม่มี error', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(`${results.filter(Boolean).length}/${results.length} ผ่าน`); process.exit(results.every(Boolean) ? 0 : 1);
})();
