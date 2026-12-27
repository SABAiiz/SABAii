// 0.99.80 รายละเอียดงานแบบ Classroom + ปกงาน (เซิร์ฟเวอร์และภาพจาก Google ปลอม)
//   node tests/brief.e2e.cjs [โฟลเดอร์เก็บภาพ]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { SESSION, noTour } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), BASE = 'https://sabaii.test/', SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const results = [], wait = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const ymd = n => new Date(Date.now() + n * 864e5 + 7 * 36e5).toISOString().slice(0, 10);
const sheet = (title, tint) => `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1040"><rect width="800" height="1040" fill="${tint}"/><rect x="50" y="50" width="700" height="940" fill="#fff"/><text x="100" y="140" font-size="46" font-weight="700" fill="#16213d" font-family="sans-serif">${title}</text>${[...Array(9)].map((_, i) => `<text x="100" y="${230 + i * 82}" font-size="30" fill="#33415c" font-family="sans-serif">${i + 1}. ${i + 2}x + ${i * 3 + 1} = ${i * 7 + 12}</text><path d="M420 ${234 + i * 82}h280" stroke="#b9c3d8" stroke-width="2"/>`).join('')}</svg>`;
const PHOTO = fs.readFileSync(path.join(ROOT, 'assets/card/book-open.jpg')); // ภาพแทนปกคลิป
const LONG = 'ให้นักเรียนทำใบงานเรื่องสมการเชิงเส้นลงในสมุด\n\n1. อ่านตัวอย่างในหนังสือหน้า 84–86 ก่อนเริ่มทำ\n2. ทำข้อ 1–9 แสดงวิธีทำทุกข้อ ไม่แสดงวิธีทำไม่ให้คะแนน\n3. ข้อที่เป็นโจทย์ปัญหา ให้เขียนสิ่งที่โจทย์ให้มาและสิ่งที่โจทย์ถามก่อน\n4. ถ่ายรูปสมุดทุกหน้าให้เห็นชัด แล้วส่งใน Classroom\n5. ใครไม่เข้าใจให้ดูคลิปที่แนบไว้ หรือดูเพิ่มที่ https://example.com/linear-equation.\n\nส่งช้าหักวันละ 1 คะแนน มีปัญหาให้ถามครูในคาบหรือหลังเลิกเรียนที่ห้องพักครูคณิตศาสตร์ อาคาร 3 ชั้น 2';

(async () => {
  const browser = noTour(await chromium.launch());
  await Promise.all(['light', 'dark'].map(async theme => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.addInitScript(([s, t]) => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii.theme', t); } catch {} }, [JSON.stringify(SESSION), theme]);
    await ctx.route('https://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const now = new Date().toISOString(), D = id => `https://drive.google.com/file/d/${id}/view?usp=drive_web`;
    const files = [{ n: 'คลิปสอนสมการเชิงเส้น', u: 'https://www.youtube.com/watch?v=abcdefghijk', k: 'video' }, { n: 'ใบงาน 4.3 หน้า 1.jpg', u: D('IMG0000000001'), k: 'file' }, { n: 'เฉลยบางข้อ (เฉพาะห้องเรา).pdf', u: D('PRIV000000001'), k: 'file' }, { n: 'ตอบคำถามท้ายบท', u: 'https://docs.google.com/forms/d/e/1FAIpQLSabcdefgh/viewform', k: 'link' }];
    const base = { type: 'homework', due_time: null, end_time: null, place: '', status: 'todo', est_min: null, created_at: now, updated_at: now, completed_at: null, deleted_at: null, subject_id: 's_t1' };
    const gc = (t, x, fs2) => ({ source: 'classroom', gc: { url: 'https://classroom.google.com/c/MTE/a/Nzc/details', course: 'คณิตศาสตร์ ม.4/2', t, d: ymd(2), h: null, x, files: fs2, done: false } });
    const tasks = [
      { ...base, id: 't_gc1_1', title: 'ใบงาน 4.3 สมการเชิงเส้น', description: LONG, due_date: ymd(2), ...gc('ใบงาน 4.3 สมการเชิงเส้น', LONG, files) },
      { ...base, id: 't_gc1_2', title: 'อ่านบทที่ 5', description: 'อ่านแล้วสรุปลงสมุด', due_date: ymd(3), ...gc('อ่านบทที่ 5', 'อ่านแล้วสรุปลงสมุด', [files[2]]) },
      { ...base, id: 't_gc1_4', title: 'ใบงาน 5.1', subject_id: 's_t1', due_date: ymd(4), ...gc('ใบงาน 5.1', '', [{ n: 'ใบงาน 5.1.jpg', u: 'https://drive.google.com/file/d/IMG0000000004/view', k: 'file' }]) },
      { ...base, id: 't_gc1_3', title: 'ดูคลิปแล้วสรุป', subject_id: 's_t2', description: 'สรุป 5 บรรทัด', due_date: ymd(1), due_time: '16:00', ...gc('ดูคลิปแล้วสรุป', 'สรุป 5 บรรทัด', [{ n: 'คลิปสรุประบบนิเวศ', u: 'https://youtu.be/OLDCLIP0001', k: 'video' }]) },
      { ...base, id: 't_mine', title: 'ท่องสูตร', description: 'หน้า 12', due_date: ymd(4), source: 'text' },
    ];
    let seq = 0; const asked = [];
    await ctx.route('https://*.supabase.co/**', route => {
      const req = route.request(), p = new URL(req.url()).pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      let body = p.startsWith('/rest/v1/rpc/') ? null : {};
      if (p === '/rest/v1/items') body = seq++ ? [] : [['subject', { id: 's_t1', name: 'คณิตศาสตร์', color: '#1769D2', aliases: [], order: 20, hidden: false, created_at: now }], ['subject', { id: 's_t2', name: 'ชีววิทยา', color: '#F4A340', aliases: [], order: 21, hidden: false, created_at: now }], ...tasks.map(x => ['task', x])].map(([kind, x], i) => ({ kind, id: x.id, data: x, deleted: false, updated_at: now, seq: 5 + i }));
      else if (p === '/rest/v1/rpc/sync_push') body = req.postDataJSON().p_items.length;
      else if (p === '/rest/v1/rpc/room_mine') body = [];
      else if (p === '/rest/v1/rpc/classroom_status') body = { email: 'student@school.ac.th', state: 'ok', synced_at: now, courses: [{ id: '1', name: 'คณิตศาสตร์ ม.4/2' }], skip: [] };
      route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    });
    await ctx.route(/^https:\/\/(drive\.google\.com|i\.ytimg\.com|example\.com)\//, r => { const u = r.request().url(); asked.push(u);
      if (u.includes('OLDCLIP0001/hq720')) return r.fulfill({ status: 404, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="#999"/></svg>' });
      if (u.includes('ytimg')) return r.fulfill({ status: 200, contentType: 'image/jpeg', body: PHOTO });
      return u.includes('PRIV') ? r.fulfill({ status: 200, contentType: 'text/html', body: 'sign in' }) : r.fulfill({ status: 200, contentType: 'image/svg+xml', body: u.includes('ytimg') ? sheet('Linear equation', '#2b3a67') : sheet('Worksheet 4.3', '#d8e6ff') }); });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const tag = s => `[${theme}] ${s}`, n = sel => page.locator(sel).count();
    const shot = async (name, full) => { if (!SHOTS) return; await wait(500); if (full) await page.setViewportSize({ width: 390, height: full }); await wait(full ? 300 : 0); await page.screenshot({ path: `${SHOTS}/${theme}-brief-${name}.png` }); if (full) await page.setViewportSize({ width: 390, height: 844 }); };
    const cover = id => page.evaluate(i => globalThis.__sabaii.state.tasks.find(t => t.id === i).cover, id);
    const go = async hash => { await page.evaluate(x => { location.hash = x; }, hash); await wait(500); };
    await page.goto(BASE + '#/home'); await page.waitForFunction(() => globalThis.__sabaii?.state.tasks.some(t => t.id === 't_mine')); await wait(900);
    if (await page.waitForSelector('#ob-skip', { timeout: 4000 }).catch(() => null)) { await page.click('#ob-skip'); await wait(700); }

    await go('#/task/t_gc1_1'); await page.waitForSelector('#page .br-files'); await page.waitForSelector('#page .kp-ph img'); await wait(400);
    check(tag('ปกขึ้นเองจากไฟล์ที่เป็นรูปก่อน'), (await page.locator('#page .kp-ph img').first().getAttribute('src')).includes('IMG0000000001'));
    check(tag('คำสั่งยาว: ขึ้นบรรทัดตามครู ย่อไว้ก่อน'), await page.evaluate(() => { const p = document.querySelector('#page .br-tx'); return p.classList.contains('cut') && p.scrollHeight > p.clientHeight && !document.querySelector('#page .br-more').hidden; }));
    check(tag('ไฟล์แนบครบ 4 · โหลดภาพได้ 2 ที่เหลือเป็นไอคอน'), (await n('#page .br-files li')) === 4 && (await n('#page .br-th.in')) === 2 && (await n('#page .br-th img')) === 2);
    check(tag('ไม่ล้นข้าง'), await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth <= p.clientWidth; }));
    await shot('1-detail', 1500);
    await page.click('#page .br-more'); check(tag('อ่านทั้งหมด: กางครบ ลิงก์แตะได้ ไม่ติดจุดท้าย'), !(await page.locator('#page .br-tx.cut').count()) && (await page.getAttribute('#page .br-tx a', 'href')) === 'https://example.com/linear-equation');
    await page.locator('#page .br-files li', { hasText: '.jpg' }).locator('a').click(); await page.waitForSelector('.viewer img');
    check(tag('แตะรูปแนบ: ดูเต็มจอในแอป ภาพใหญ่'), /sz=w2000/.test(await page.getAttribute('.viewer img', 'src')) && ctx.pages().length === 1); await page.locator('.viewer .fab').click(); await page.waitForFunction(() => !document.querySelector('.viewer')); await wait(300);
    check(tag('ไฟล์อื่น: ลิงก์ไปต้นฉบับ'), (await page.locator('#page .br-files li', { hasText: '.pdf' }).locator('a').getAttribute('href')) === files[2].u);

    await page.click('#kp-cover'); await page.waitForSelector('.cv-grid'); await wait(400);
    check(tag('กล่องปก: ไฟล์ที่มีภาพ + การ์ดชื่องาน · บอกอันที่ใช้อยู่'), (await n('.cv-opt')) === 3 && (await page.getAttribute('.cv-opt[aria-checked="true"]', 'aria-label')).includes('.jpg')); await shot('2-cover');
    await page.locator('.cv-opt').first().click(); await page.waitForFunction(() => document.querySelector('#page .kp-ph img')?.src.includes('ytimg')); check(tag('เลือกคลิปเป็นปก'), (await cover('t_gc1_1')) === 'f:' + files[0].u);
    await wait(400); await page.click('#toast button'); await page.waitForFunction(() => document.querySelector('#page .kp-ph img')?.src.includes('IMG')); check(tag('เลิกทำ: ปกเดิม'), !(await cover('t_gc1_1')));
    await page.click('#kp-cover'); await page.waitForSelector('.cv-grid'); await wait(400); await page.locator('.cv-opt').last().click(); await page.waitForSelector('.kp-note.brief');
    check(tag('การ์ดชื่องาน: ไม่มีรูปปก คำสั่งไม่ซ้ำบนการ์ด'), !(await n('.kp-ph')) && !(await n('.kp-ntext')) && (await n('#page .br-tx')) === 1); await shot('3-card');
    await page.click('#kp-cover'); await page.waitForSelector('#cv-photo'); await wait(400);
    const [pick] = await Promise.all([page.waitForEvent('filechooser'), page.click('#cv-photo')]); await pick.setFiles(path.join(ROOT, 'icon-512.png'));
    await page.waitForFunction(() => /^n:/.test(globalThis.__sabaii.state.tasks.find(t => t.id === 't_gc1_1').cover || '')); await page.waitForFunction(() => document.querySelector('#page .kp-ph img')?.src.startsWith('blob:'));
    check(tag('เลือกรูปจากเครื่อง: เป็นปกทันที'), true);

    await go('#/task/t_gc1_2'); await page.waitForSelector('#page .br-files'); await wait(600);
    check(tag('ไฟล์ที่ไม่ได้แชร์: ไอคอนแทนภาพ ปกเป็นการ์ดชื่องาน'), !(await n('.kp-ph')) && !(await n('#page .br-th img')) && (await n('#page .br-files .one')) === 1 && await page.evaluate(() => document.querySelector('#page .br-more').hidden)); await shot('4-private');
    await go('#/task/t_mine'); await page.waitForFunction(() => /ท่องสูตร/.test(document.querySelector('.kp-note')?.textContent)); check(tag('งานสั้นที่จดเอง: การ์ดเดิม'), !(await n('#page .br')) && /หน้า 12/.test(await page.textContent('.kp-ntext')));
    await page.evaluate(() => globalThis.__sabaii.patchTask('t_gc1_1', { cover: null }).then(() => 0)).catch(() => {});
    await go('#/tasks'); await page.waitForSelector('.kl-pin'); await wait(700); check(tag('คลัง: การ์ดใช้ปกเดียวกัน'), (await n('.kl-pin[data-id="t_gc1_1"] img')) === 1);
    await page.evaluate(() => document.querySelector('.kl-board').scrollIntoView()); await shot('5-board');
    await go('#/home'); await wait(600); check(tag('หน้าแรก: รูปย่อเป็นปกงาน'), (await n('.trow img.thumb')) === 2);
    await page.locator('.trow', { hasText: 'ใบงาน 4.3' }).locator('button.main').click(); await wait(1200); { const b = await page.locator('.pane-note .fctl button').last().boundingBox(), y0 = b.y + 20; await page.mouse.move(195, y0); await page.mouse.down(); for (let i = 1; i <= 14; i++) { await page.mouse.move(195, y0 + (4 - y0) * i / 14); await wait(16); } await page.mouse.up(); await wait(900); await page.evaluate(() => { document.querySelector('.pane-note .fpane').scrollTop = 330; }); } check(tag('หน้าโน้ตงาน: คำสั่งและไฟล์อยู่ครบ'), (await n('.fmore .br-files li')) === 4 && await page.locator('.fmore .br-tx').isVisible()); await shot('6-note');
    // 0.99.82 หน้าโน้ตของงานที่ยังไม่มีโน้ต = รูปปกหรือสีวิชา
    const painted = id => page.waitForFunction(i => { const c = document.querySelector(`.npage[data-id="${i}"] .ncard`); return c && (!c.querySelector('img') || c.matches('.art')); }, id);
    for (const [id, name] of [['t_mine', '7-card-due'], ['t_gc1_4', '7b-card-doc'], ['t_gc1_3', '8-card-link'], ['t_gc1_2', '9-card-long']]) {
      await go('#/home'); await page.evaluate(i => window.__ui.openNotes(i), id); await painted(id); await wait(900); await shot(name);
      check(tag('หน้าโน้ตเปล่า ' + id + ': ปุ่มอยู่เหนือแผ่นงาน แตะได้'), await page.evaluate(i => { const p = document.querySelector(`.npage[data-id="${i}"]`), b = p.querySelector('.nemp-1').getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(); return b.height > 43.5 && b.bottom < s.top; }, id));
    }
    check(tag('มีไฟล์ที่มีภาพ = ใช้ภาพนั้น · ไม่มี = แถวไฟล์'), (await n('.npage[data-id="t_gc1_3"] .ncard.art.wide .nc-play')) === 1 && (await n('.npage[data-id="t_gc1_4"] .ncard.art.tall')) === 1 && (await n('.npage[data-id="t_gc1_2"] .ncard:not(.art) .nc-file')) === 1);
    { await page.evaluate(() => { window.__ui.openNotes('t_gc1_3'); }); await wait(1200); const y = () => page.evaluate(() => { const r = document.querySelector('.npage[data-id="t_gc1_3"] .nc-art').getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(); return Math.round(s.top - r.bottom); }), a = await y(); await page.evaluate(() => window.__ui.setSnap(0, false, false, true)); await wait(900); const b = await y(); check(tag('ดึงแผ่นลง: คลิปเลื่อนตามแผ่น'), Math.abs(a - b) < 3 && a > 0, `${a} → ${b}`); await page.evaluate(() => window.__ui.setSnap(0)); await wait(500); }
    { await page.evaluate(() => window.__ui.openNotes('t_gc1_3')); await wait(900); await page.context().setOffline(true); await page.waitForSelector('.net-chip:not([hidden])'); await wait(400); const g = await page.evaluate(() => { const c = document.querySelector('.npage[data-id="t_gc1_3"] .nc-say').getBoundingClientRect(), n = document.querySelector('.net-chip').getBoundingClientRect(); return Math.round(c.top - n.bottom); }); check(tag('ป้ายออฟไลน์ไม่ทับคำสั่งครู'), g >= 0, `ห่าง ${g}`); await page.context().setOffline(false); await page.waitForSelector('.net-chip', { state: 'hidden', timeout: 5000 }); await page.evaluate(() => window.__ui.setSnap(0)); await wait(400); }
    check(tag('ไฮไลต์ตรงที่ต้องรู้ในคำสั่งครู'), (await page.textContent('.npage[data-id="t_gc1_3"] .nc-say mark')) === '5 บรรทัด');
    await page.evaluate(() => window.__ui.openNotes('t_gc1_4')); await wait(900); await page.click('.npage[data-id="t_gc1_4"] .nc-art'); check(tag('แตะใบงานในหน้าโน้ต: ดูเต็มจอ'), await page.waitForSelector('.viewer img').then(() => true, () => false)); await page.locator('.viewer .fab').click(); await page.waitForFunction(() => !document.querySelector('.viewer')); await page.evaluate(() => window.__ui.openNotes('t_gc1_2')); await wait(900);
    { const b = await page.locator('.npage[data-id="t_gc1_2"] .nemp-2 svg').boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); check(tag('แตะโดนไอคอนในปุ่มจดโน้ต: เปิดหน้าจด'), !!(await page.getByText('พิมพ์หรือเขียนตรงนี้ได้เลย').or(page.getByPlaceholder('พิมพ์หรือเขียนตรงนี้ได้เลย')).first().waitFor({ timeout: 4000 }).then(() => 1, () => 0))); await shot('9b-write'); await page.keyboard.press('Escape'); await wait(500); }
    check(tag('คลิปเก่าไม่มีภาพใหญ่: ใช้ภาพเล็กแทน'), asked.some(u => u.includes('OLDCLIP0001/mqdefault')));
    await page.evaluate(() => globalThis.__sabaii.addAttachment('t_mine', { kind: 'text', text: 'สูตรพื้นที่วงกลม' })); await page.evaluate(() => window.__ui.openNotes('t_mine')); await wait(900); check(tag('มีโน้ตแล้ว: ใช้โน้ตจริงแทนการ์ด'), !(await n('.npage[data-id="t_mine"] .ncard')) && (await n('.npage[data-id="t_mine"] .nitem.sticky')) === 1);
    check(tag('ไม่โหลดรูปจากเว็บนอก Drive/YouTube'), !asked.some(u => u.includes('example.com')));
    check(tag('ไม่มี error'), !errors.length, errors.join(' | '));
    await ctx.close();
  }));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} ผ่าน`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
