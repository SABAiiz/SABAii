// 0.99.66 Google Classroom — ฝั่งแอป (Playwright · เซิร์ฟเวอร์และ Google ปลอม)
//   node tests/classroom.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), BASE = 'https://sabaii.test/', SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const results = [], wait = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const ymd = n => new Date(Date.now() + n * 864e5 + 7 * 36e5).toISOString().slice(0, 10);

(async () => {
  const browser = await chromium.launch();
  await Promise.all(['light', 'dark'].map(async theme => { // สองธีมพร้อมกัน
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.addInitScript(([s, t]) => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii.theme', t); } catch {} }, [JSON.stringify(SESSION), theme]);
    await ctx.route('https://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const now = new Date().toISOString(), calls = [];
    const task = { id: 't_gc11_77', title: 'แบบฝึกหัด 4.3', subject_id: null, description: 'ทำข้อ 1–10 ลงสมุด เขียนวิธีทำทุกข้อ', type: 'homework', due_date: ymd(1), due_time: '16:00', end_time: null, place: '', status: 'todo', est_min: null, source: 'classroom', created_at: now, updated_at: now, completed_at: null, deleted_at: null,
      gc: { url: 'https://classroom.google.com/c/MTE/a/Nzc/details', course: 'คณิตศาสตร์ ม.4/2', t: 'แบบฝึกหัด 4.3', d: ymd(1), h: '16:00', x: '', done: false, files: [{ n: 'ใบงาน 4.3 สมการเส้นตรง.pdf', u: 'https://drive.google.com/file/d/1/view', k: 'file' }, { n: 'คลิปสอนก่อนทำ', u: 'https://youtu.be/x', k: 'video' }] } };
    const other = (id, title, course, days, url) => ({ ...task, id, title, description: 'อ่านบทที่ 5 แล้วสรุปเป็นแผนผัง', due_date: ymd(days), due_time: null, gc: { ...task.gc, t: title, course, d: ymd(days), h: null, files: [], url: 'https://classroom.google.com/c/' + url } });
    const tasks = [task, other('t_gc12_80', 'รายงานระบบนิเวศในโรงเรียน', 'ชีววิทยา ม.4/2', 3, 'b'), other('t_gc13_81', 'Unit 5 vocabulary quiz', 'English 4', 5, 'c')];
    const subs = [['s_t1', 'คณิตศาสตร์', '#1769D2'], ['s_t2', 'ชีววิทยา', '#16B76A'], ['s_t3', 'ภาษาอังกฤษ', '#F4A340']].map(([id, name, color], i) => ({ id, name, color, aliases: [], order: 20 + i, hidden: false, created_at: now }));
    tasks.forEach((t, i) => { t.subject_id = subs[i].id; });
    let live = false; // เซิร์ฟเวอร์เปิดระบบ Classroom แล้วหรือยัง
    let link = null, seq = 0, startBody = null, fail = null;
    await ctx.route('https://*.supabase.co/**', async route => {
      const req = route.request(), p = new URL(req.url()).pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      let body = {}, status = 200;
      if (p === '/rest/v1/items') body = link && seq++ === 0 ? [...subs.map(x => ['subject', x]), ...tasks.map(x => ['task', x])].map(([kind, x], i) => ({ kind, id: x.id, data: x, deleted: false, updated_at: now, seq: 5 + i })) : [];
      else if (p === '/rest/v1/rpc/sync_push') body = req.postDataJSON().p_items.length;
      else if (p === '/rest/v1/rpc/classroom_status') { if (live) body = link; else { status = 404; body = { code: 'PGRST202', message: 'not found' }; } }
      else if (p.startsWith('/rest/v1/rpc/')) body = null;
      else if (p === '/functions/v1/classroom') {
        const b = req.postDataJSON(); calls.push(b);
        if (fail) { status = fail.status; body = { message: fail.message }; }
        else if (b.action === 'start') { startBody = b; body = { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=' + b.state }; }
        else if (b.action === 'finish') { await wait(SHOTS ? 900 : 200); link = { email: 'student@school.ac.th', state: 'ok', synced_at: now }; body = { ok: true, added: 3 }; }
        else if (b.action === 'sync') body = { ok: true, added: 0 };
        else if (b.action === 'off') { link = null; body = { ok: true }; }
      }
      route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    });
    await ctx.route('https://accounts.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'google' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const shot = async n => { if (SHOTS) { await wait(450); await page.screenshot({ path: `${SHOTS}/${theme}-${n}.png` }); } };
    const row = () => page.locator('button.list-btn', { hasText: 'Google Classroom' });
    const tag = s => `[${theme}] ${s}`;

    const fresh = async hash => { await page.goto('about:blank'); await page.goto(BASE + hash); };
    await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(900);
    if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(700); }
    check(tag('เซิร์ฟเวอร์ยังไม่เปิดระบบ: ไม่ชวนใครกด'), !(await page.locator('#gc-card, #gc-door').count()));
    live = true; await fresh('#/home'); await page.waitForSelector('#gc-card'); await wait(1400); await shot('0-home');
    check(tag('หน้าแรก: การ์ดชวนอยู่ใต้กล่องจดงาน ไม่ล้น'), await page.evaluate(() => { const c = document.querySelector('.gc-card'), t = document.querySelector('.tiles'); return t.nextElementSibling === c && c.scrollWidth <= c.clientWidth && Math.abs(c.getBoundingClientRect().width - t.getBoundingClientRect().width) < 1; }));
    await fresh('#/tasks'); await page.waitForSelector('#gc-door'); await wait(700);
    await page.evaluate(() => document.querySelector('.hb-doors').scrollIntoView({ block: 'center' })); await shot('0-lib');
    check(tag('คลัง: วงกลม Classroom ต่อจาก "ของฉัน" มี ＋'), await page.evaluate(() => { const d = [...document.querySelectorAll('.hb-door')]; return d[1].id === 'gc-door' && !!d[1].querySelector('.gc-badge'); }));
    await page.click('#gc-door'); await page.waitForSelector('#gc-link:not([disabled])');
    check(tag('คลัง: แตะแล้วเปิดกล่องเชื่อม'), true);
    await fresh('#/home'); await page.click('#gc-card'); await page.waitForSelector('#gc-link:not([disabled])'); await wait(900);
    check(tag('ยังไม่เชื่อม: กล่องบอกว่าทำอะไร + ปุ่มเชื่อม + ทางออกถ้าโรงเรียนบล็อก'), (await page.locator('.wl-pts li').count()) === 3 && (await page.locator('details.wl-how').count()) === 1);
    await shot('1-connect');
    check(tag('กล่องไม่ล้นแนวนอน'), await page.evaluate(() => { const m = document.querySelector('.modal .mbody'); return m.scrollWidth <= m.clientWidth; }));
    await page.click('#gc-link'); await page.waitForURL(/accounts\.google\.com/);
    check(tag('กดเชื่อม: ไปหน้า Google · state gc. · ส่งแค่ค่าแฮชของรหัสลับ'), /^gc\./.test(startBody.state) && startBody.challenge.length === 43 && !('verifier' in startBody));

    await page.goto(BASE + '?code=EVIL&state=gc.not-mine#/home'); await page.waitForSelector('.tiles'); await wait(900);
    check(tag('ลิงก์กลับที่ไม่ได้เริ่มจากเครื่องนี้: ไม่ส่งไปแลก'), !calls.some(c => c.action === 'finish') && !/code=/.test(page.url()));
    await page.goto(BASE + '#/classroom'); await page.waitForSelector('#gc-link:not([disabled])'); check(tag('#/classroom เปิดกล่องเชื่อม'), true);
    await page.click('#gc-link'); await page.waitForURL(/accounts\.google\.com/);
    await page.goto(BASE + '?code=GOOD&state=' + startBody.state + '&scope=x'); await page.waitForSelector('.gc-slip.ghost'); await shot('2-wait');
    await page.waitForSelector('#gc-done'); await wait(900); await shot('2-got');
    check(tag('ได้งานแล้ว: โชว์งานจริงที่เพิ่งมา เรียงตามวันส่ง'), (await page.textContent('.gc-board h3')) === 'ได้งานมา 3 งาน' && (await page.locator('button.gc-slip').first().textContent()).includes('แบบฝึกหัด 4.3'));
    const fin = calls.find(c => c.action === 'finish');
    check(tag('กลับจาก Google: แลกรหัสครั้งเดียว · ยังอยู่ในระบบ · ไม่มีรหัสค้างในแถบที่อยู่'), fin.code === 'GOOD' && fin.verifier.length === 64 && calls.filter(c => c.action === 'finish').length === 1 && !/code=/.test(page.url()));
    const slipsIn = await page.evaluate(() => { const b = document.querySelector('.gc-board').getBoundingClientRect(); return [...document.querySelectorAll('.gc-slip')].every(x => { const r = x.getBoundingClientRect(); return r.left >= b.left && r.right <= b.right; }); });
    await page.click('#gc-done'); await wait(600);
    check(tag('แถวงานไม่ล้นกระดาน'), slipsIn);
    check(tag('เชื่อมแล้ว: การ์ดชวนหายจากหน้าแรก'), !(await page.locator('.gc-card').count()));
    check(tag('งานจาก Classroom ขึ้นหน้าแรก'), await page.evaluate(() => document.querySelector('#pane-home').textContent.includes('แบบฝึกหัด 4.3')));
    await shot('3-home');
    await page.goto(BASE + '#/task/t_gc11_77'); await page.waitForSelector('.gc-src'); await wait(500);
    check(tag('หน้างาน: ลิงก์เปิดใน Classroom'), (await page.getAttribute('.gc-src-h', 'href')) === task.gc.url && (await page.locator('.gc-src li a').count()) === 2); await shot('4-task');
    await fresh('#/tasks'); await page.waitForSelector('#gc-door'); await wait(700); await page.evaluate(() => document.querySelector('.hb-doors').scrollIntoView({ block: 'center' })); await shot('4-lib');
    await page.click('#gc-door'); await wait(900);
    check(tag('คลัง: แตะ Classroom แล้วเห็นเฉพาะงานจาก Classroom'), await page.evaluate(() => document.querySelector('.kl-tabs [aria-pressed="true"]').textContent === 'Classroom') && !(await page.locator('.gc-badge').count()));

    await page.goto(BASE + '#/me/set'); await wait(700);
    check(tag('ตั้งค่า: บอกว่าเชื่อมแล้ว'), /เชื่อมแล้ว/.test(await row().textContent()));
    await row().click(); await page.waitForSelector('#gc-now'); await shot('5-linked');
    check(tag('เชื่อมแล้ว: เห็นบัญชีที่ใช้'), /student@school\.ac\.th/.test(await page.textContent('.gc-board')));
    await page.click('#gc-now'); await page.waitForFunction(() => /ไม่มีงานใหม่/.test(document.querySelector('.modal .wl-st').textContent)); check(tag('ดึงงานตอนนี้'), true);
    await page.click('#gc-off'); await wait(700);
    check(tag('เลิกเชื่อม: งานที่ดึงมายังอยู่'), calls.at(-1).action === 'off' && await page.evaluate(() => globalThis.__sabaii.state.tasks.some(t => t.id === 't_gc11_77')) && !/เชื่อมแล้ว/.test(await row().textContent()));

    for (const [state, sel] of [['blocked', 'details[open] #gc-copy'], ['revoked', '#gc-link']]) {
      link = { email: 'student@school.ac.th', state, synced_at: now };
      await fresh('#/classroom'); await page.waitForSelector('#gc-off');
      check(tag(`สถานะ ${state}: มีทางไปต่อ`), (await page.locator(sel).count()) === 1); await shot('6-' + state);
    }
    await fresh('#/home'); await page.waitForSelector('.gc-card.off'); await shot('7-off');
    check(tag('การเชื่อมหลุด: หน้าแรกเตือนให้เชื่อมใหม่'), !(await page.locator('#gc-hide').count()));
    link = null; await fresh('#/home'); await page.waitForSelector('#gc-hide'); await page.click('#gc-hide'); await wait(300); await fresh('#/home'); await page.waitForSelector('.tiles'); await wait(700);
    check(tag('กดปิดการ์ด: ไม่กลับมาอีก'), !(await page.locator('.gc-card').count()));
    link = null; fail = { status: 503, message: 'ยังเปิดใช้ Classroom ไม่ได้ รออัปเดตอีกนิดนะ' };
    await fresh('#/classroom'); await page.waitForSelector('#gc-link:not([disabled])'); await page.click('#gc-link'); await wait(500);
    check(tag('เซิร์ฟเวอร์ยังไม่ตั้งค่า: บอกตรง ๆ กดใหม่ได้'), /ยังเปิดใช้ Classroom ไม่ได้/.test(await page.locator('.modal .wl-st').last().textContent()) && await page.locator('#gc-link').isEnabled());
    check(tag('ไม่มี error ในหน้า'), !errors.length, errors.join(' | '));
    await ctx.close();
  }));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} ผ่าน`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
