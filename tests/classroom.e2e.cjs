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
  const browser = require('./fake-login.cjs').noTour(await chromium.launch());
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
    const COURSES = { courses: [{ id: '11', name: 'คณิตศาสตร์ ม.4/2' }, { id: '12', name: 'ชีววิทยา ม.4/2' }, { id: '13', name: 'English 4' }, { id: '14', name: 'ชมรมถ่ายภาพ' }], skip: [] };
    const room = { id: 'r1', name: 'ม.4/2', code: 'K4M2AX', kind: 'class', theme: {}, my_notify: 'all', my_chat_notify: 'mention', head: SESSION.user.id, is_head: true, my_role: 'head', muted_until: null };
    const people = [0, 1, 2, 3].map(i => ({ id: i ? 'f' + i : SESSION.user.id, name: i ? ['', 'มิน', 'โอ๊ต', 'แพร'][i] : 'ฉัน', avatar: null, me: !i, head: !i, role: i ? 'member' : 'head', muted: false, seen: now }));
    const card = (id, title, subject, due, mine) => ({ id, title, subject, due_date: due, mine, by: mine ? 'ฉัน' : 'มิน', by_id: mine ? SESSION.user.id : 'f1', state: 'live', yes: [], no: 0, my_vote: null, kind: 'task', source: 'teacher', created_at: now, going: [], cant: 0, note: null, photo: null, done_by: [], done: 0, doing: [], status: 'todo', likes: 0, liked: false });
    const cards = [card('c1', 'Unit 5 vocabulary quiz', 'ภาษาอังกฤษ', ymd(5), false)], adds = [];
    let inRoom = false, feed = null; // feed = งานชุดใหม่ที่เซิร์ฟเวอร์ส่งให้รอบถัดไป
    let live = false; // เซิร์ฟเวอร์เปิดระบบ Classroom แล้วหรือยัง
    let link = null, seq = 0, skips = [], startBody = null, fail = null;
    await ctx.route('https://*.supabase.co/**', async route => {
      const req = route.request(), p = new URL(req.url()).pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      let body = {}, status = 200;
      if (p === '/rest/v1/items' && feed) { body = feed; feed = null; }
      else if (p === '/rest/v1/items') body = link && seq++ === 0 ? [...subs.map(x => ['subject', x]), ...tasks.map(x => ['task', x])].map(([kind, x], i) => ({ kind, id: x.id, data: x, deleted: false, updated_at: now, seq: 5 + i })) : [];
      else if (p === '/rest/v1/rpc/sync_push') body = req.postDataJSON().p_items.length;
      else if (p === '/rest/v1/rpc/classroom_skip') { const b = req.postDataJSON(); skips.push(b); link.skip = b.p_skip ? [...link.skip, b.p_course] : link.skip.filter(x => x !== b.p_course); body = null; }
      else if (p === '/rest/v1/rpc/classroom_status') { if (live) body = link; else { status = 404; body = { code: 'PGRST202', message: 'not found' }; } }
      else if (p === '/rest/v1/rpc/room_mine') body = inRoom ? [{ id: 'r1', name: room.name, code: room.code, members: 4, kind: 'class', theme: {}, notify: 'all', fresh: 0 }] : [];
      else if (p === '/rest/v1/rpc/room_view') body = { room, members: people, cards };
      else if (p === '/rest/v1/rpc/room_card_add') { const b = req.postDataJSON(); adds.push(b); body = 'n' + adds.length; cards.push(card(body, b.p_title, b.p_subject, b.p_due, true)); }
      else if (p === '/rest/v1/rpc/room_card_edit') { const b = req.postDataJSON(); Object.assign(cards.find(c => c.id === b.p_card), { due_date: b.p_due, edited_at: now }); body = null; }
      else if (p.startsWith('/rest/v1/rpc/')) body = null;
      else if (p === '/functions/v1/classroom') {
        const b = req.postDataJSON(); calls.push(b);
        if (fail) { status = fail.status; body = { message: fail.message }; }
        else if (b.action === 'start') { startBody = b; body = { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=' + b.state }; }
        else if (b.action === 'finish') { await wait(SHOTS ? 900 : 200); link = { email: 'student@school.ac.th', state: 'ok', synced_at: now, ...COURSES }; body = { ok: true, added: 3 }; }
        else if (b.action === 'sync') body = { ok: true, added: 0 };
        else if (b.action === 'off') { link = null; body = { ok: true }; }
      }
      route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    });
    await ctx.route(/^https:\/\/(drive\.google\.com|i\.ytimg\.com)\//, r => r.fulfill({ status: 403, body: '' }));
    await ctx.route('https://accounts.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'google' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const shot = async n => { if (SHOTS) { await wait(450); await page.screenshot({ path: `${SHOTS}/${theme}-${n}.png` }); } };
    const row = () => page.locator('button.list-btn', { hasText: 'Google Classroom' });
    const tag = s => `[${theme}] ${s}`;

    const fresh = async hash => { await page.goto('about:blank'); await page.goto(BASE + hash); };
    await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(900);
    if (await page.waitForSelector('#ob-skip', { timeout: 4000 }).catch(() => null)) { await page.click('#ob-skip'); await wait(700); }
    check(tag('เซิร์ฟเวอร์ยังไม่เปิดระบบ: ไม่ชวนใครกด'), !(await page.locator('#gc-top, #gc-door').count()));
    live = true; await fresh('#/home'); await page.waitForSelector('#gc-top'); await wait(1400); await shot('0-home');
    check(tag('หน้าแรก: มีแค่ไอคอนเล็กข้างรูปโปรไฟล์ ไม่มีอะไรแทรกในหน้า'), await page.evaluate(() => { const i = document.querySelector('#gc-top').getBoundingClientRect(), a = document.querySelector('.brandrow .avatar').getBoundingClientRect(); return document.querySelector('.tiles').nextElementSibling.matches('.srow') && Math.abs(i.top - a.top) < 1 && i.height === a.height && i.right < a.left && !document.querySelector('#gc-top .gc-badge'); }));
    await fresh('#/tasks'); await page.waitForSelector('#gc-door'); await wait(700);
    await page.evaluate(() => document.querySelector('.hb-doors').scrollIntoView({ block: 'center' })); await shot('0-lib');
    check(tag('คลัง: วงกลม Classroom ต่อจาก "ของฉัน" มี ＋'), await page.evaluate(() => { const d = [...document.querySelectorAll('.hb-door')]; return d[1].id === 'gc-door' && !!d[1].querySelector('.gc-badge'); }));
    await page.click('#gc-door'); await page.waitForSelector('#gc-link:not([disabled])');
    check(tag('คลัง: แตะแล้วเปิดกล่องเชื่อม'), true);
    await fresh('#/home'); await page.click('#gc-top'); await page.waitForSelector('#gc-link:not([disabled])'); await wait(900);
    check(tag('ยังไม่เชื่อม: ภาพ + ปุ่มเชื่อม + บอกบัญชีที่ใช้ ไม่มีรายการอธิบาย · ทางออกถ้าโรงเรียนบล็อก'), !(await page.locator('.wl-pts, .gc-board p').count()) && /อ่านได้อย่างเดียว/.test(await page.textContent('.gc-pick')) && (await page.locator('details.wl-how').count()) === 1);
    await shot('1-connect');
    check(tag('กล่องไม่ล้นแนวนอน'), await page.evaluate(() => { const m = document.querySelector('.modal .mbody'); return m.scrollWidth <= m.clientWidth; }));
    await page.click('#gc-link'); await page.waitForURL(/accounts\.google\.com/);
    check(tag('กดเชื่อม: ไปหน้า Google · state gc. · ส่งแค่ค่าแฮชของรหัสลับ'), /^gc\./.test(startBody.state) && startBody.challenge.length === 43 && !('verifier' in startBody));

    await page.goto(BASE + '?code=EVIL&state=gc.not-mine#/home'); await page.waitForSelector('.tiles'); await wait(900);
    check(tag('ลิงก์กลับที่ไม่ได้เริ่มจากเครื่องนี้: ไม่ส่งไปแลก'), !calls.some(c => c.action === 'finish') && !/code=/.test(page.url()));
    await page.goto(BASE + '#/classroom'); await page.waitForSelector('#gc-link:not([disabled])'); check(tag('#/classroom เปิดกล่องเชื่อม'), true);
    await page.click('#gc-link'); await page.waitForURL(/accounts\.google\.com/);
    await page.goto(BASE + '?code=GOOD&state=' + startBody.state + '&scope=x'); await page.waitForSelector('.gc-slip.ghost'); await shot('2-wait');
    await page.waitForSelector('.gc-in'); await wait(900); await shot('2-got');
    const n = sel => page.locator(sel).count(), gc = id => page.evaluate(i => { const t = globalThis.__sabaii.state.tasks.find(x => x.id === i); return { ...t.gc, gone: !!t.deleted_at }; }, id);
    check(tag('เชื่อมเสร็จ: พาไปหน้า Classroom เห็นงานใหม่เรียงตามวันส่ง'), /#\/classroom$/.test(page.url()) && (await page.textContent('.gc-page h1')) === 'งานใหม่ 3 งาน' && (await page.locator('.gc-in').first().textContent()).includes('แบบฝึกหัด 4.3'));
    const fin = calls.find(c => c.action === 'finish');
    check(tag('กลับจาก Google: แลกรหัสครั้งเดียว · ยังอยู่ในระบบ · ไม่มีรหัสค้างในแถบที่อยู่'), fin.code === 'GOOD' && fin.verifier.length === 64 && calls.filter(c => c.action === 'finish').length === 1 && !/code=/.test(page.url()));
    check(tag('หน้า Classroom ไม่ล้นข้าง · กระดานถึงขอบจอ'), await page.evaluate(() => { const p = document.querySelector('#page'), b = document.querySelector('.gc-page .gc-board').getBoundingClientRect(); return p.scrollWidth <= p.clientWidth && b.left === 0 && b.top <= 0 && b.right === innerWidth; }));
    if (SHOTS) { await page.evaluate(() => { document.querySelector('#page').scrollTop = 9999; }); await shot('2-got-end'); await page.evaluate(() => { document.querySelector('#page').scrollTop = 0; }); }
    await fresh('#/home'); await page.waitForSelector('#gc-top .n'); await wait(700); await shot('3-home');
    check(tag('หน้าแรก: ไอคอนมีเลขงานใหม่'), (await page.textContent('#gc-top .n')) === '3');
    check(tag('งานจาก Classroom ขึ้นหน้าแรกเลย ไม่ต้องรอตรวจ'), await page.evaluate(() => document.querySelector('#pane-home').textContent.includes('แบบฝึกหัด 4.3')));
    await page.click('#gc-top'); await page.waitForSelector('.gc-in');
    await page.locator('.gc-in', { hasText: 'Unit 5' }).locator('.gc-no').click(); await page.waitForFunction(() => document.querySelectorAll('.gc-in').length === 2);
    check(tag('ไม่ใช่ของฉัน: งานออกจากแอป'), (await gc('t_gc13_81')).gone);
    await page.click('#toast button'); await page.waitForFunction(() => document.querySelectorAll('.gc-in').length === 3); check(tag('เลิกทำ: งานกลับมา'), !(await gc('t_gc13_81')).gone);
    await page.locator('.gc-in', { hasText: 'รายงาน' }).locator('.gc-yes').click(); await page.waitForFunction(() => document.querySelectorAll('.gc-in').length === 2); await wait(300);
    check(tag('เก็บไว้: ย้ายไป "ยังไม่ส่ง"'), (await gc('t_gc12_80')).ok === true && /รายงาน/.test(await page.locator('.gc-list').first().textContent())); await shot('3-half');
    await page.locator('.gc-in-t').first().click(); await page.waitForSelector('.gc-src'); await wait(500);
    check(tag('หน้างาน: ลิงก์เปิดใน Classroom'), (await page.getAttribute('.gc-src-h', 'href')) === task.gc.url && (await n('#page .br-files li a')) === 2); await shot('4-task');
    check(tag('เปิดดูงานเฉย ๆ = ยังไม่ตรวจ'), !(await gc('t_gc11_77')).ok);
    await page.goBack(); await page.waitForSelector('.gc-in'); check(tag('ออกจากหน้างาน: ปุ่มเก็บไว้ยังอยู่'), (await n('.gc-in')) === 2);
    await fresh('#/tasks'); await page.waitForSelector('#gc-door'); await wait(700); await page.evaluate(() => document.querySelector('.hb-doors').scrollIntoView({ block: 'center' })); await shot('4-lib');
    check(tag('คลัง: วงกลม Classroom มีเลขงานใหม่'), (await page.textContent('.gc-badge')) === '2');
    await page.click('#gc-door'); await page.waitForSelector('.gc-yes'); await page.click('#gc-all'); await page.waitForFunction(() => !document.querySelector('.gc-in')); await wait(500);
    check(tag('ตรวจครบ: งานทั้งสามอยู่ใน "ยังไม่ส่ง"'), (await page.textContent('.gc-page h1')) === 'ตรวจครบแล้ว' && (await n('.gc-list:not(.rooms):not(.info) li')) === 3); await shot('5-linked');
    const ticks = '.gc-list:not(.rooms):not(.info) li';
    await page.locator('.gc-tick').first().click(); await page.waitForFunction(s => document.querySelectorAll(s).length === 2, ticks); await wait(300); await shot('5-ticked');
    check(tag('ยังไม่ส่ง: ติ๊กเสร็จได้จากแถว'), await page.evaluate(() => globalThis.__sabaii.state.tasks.filter(t => t.gc && t.status === 'done').length === 1));
    await page.click('#toast button'); await page.waitForFunction(s => document.querySelectorAll(s).length === 3, ticks); check(tag('ติ๊กแล้วเลิกทำได้'), true);
    // ส่งให้ห้อง
    inRoom = true; await fresh('#/room'); await page.waitForSelector('.rm2-tabs'); await page.click('[data-tab="tasks"]'); await page.waitForSelector('#rm-gcbar'); await wait(700); await page.evaluate(() => { document.querySelector('#page').scrollTop = 9999; }); await shot('8-room');
    check(tag('ห้อง: บอกจำนวนงานที่ห้องยังไม่มี (ไม่นับที่เพื่อนเพิ่มไว้แล้ว)'), /อีก 2 งาน/.test(await page.textContent('#rm-gcbar')) && !adds.length);
    await page.click('#rm-gcbar'); await page.waitForSelector('#rm-gc-go'); await wait(500);
    check(tag('ห้อง: ครั้งแรกไม่ติ๊กให้เอง ต้องเลือกก่อนส่ง'), await page.isDisabled('#rm-gc-go') && (await n('.rm-offrow')) === 2);
    await page.locator('.rm-offrow').first().click(); await shot('8-pick'); await page.click('#rm-gc-go'); await page.waitForFunction(() => /ส่งให้/.test(document.querySelector('#toast')?.textContent)); await wait(900); await shot('8-sent');
    check(tag('ห้อง: ส่งเฉพาะงานที่เลือก มีวิชา และผูกกับงานเดิม'), adds.length === 1 && adds[0].p_title === 'แบบฝึกหัด 4.3' && adds[0].p_subject === 'คณิตศาสตร์' && await page.evaluate(() => globalThis.__sabaii.state.tasks.find(t => t.id === 't_gc11_77').draft_key === 'room:n1'));
    check(tag('ห้อง: จำห้องเรียนที่เคยส่ง แถบไม่ตื๊อวิชาอื่น'), !(await n('#rm-gcbar')));
    await page.click('.rm-add'); await page.waitForSelector('#rm-gc-pick'); await wait(400); await shot('8-add'); check(tag('ห้อง: ปุ่มโพสต์งานมี "จาก Classroom"'), /1 งาน/.test(await page.textContent('#rm-gc-pick')));
    await fresh('#/classroom'); await page.waitForSelector('#gc-room'); await wait(500); await shot('8-page'); await page.click('#gc-room'); await page.waitForSelector('#rm-gc-go'); check(tag('หน้า Classroom: ปุ่มส่งให้ห้อง'), (await n('.rm-offrow')) === 1);
    await fresh('#/classroom'); await page.waitForSelector('.gc-list');
    // ครูเลื่อนวันของงานที่ส่งเข้าห้องไปแล้ว → แก้วันในห้อง
    await page.evaluate(([was, due]) => { const s = globalThis.__sabaii, t = s.state.tasks.find(x => x.id === 't_gc11_77'); return s.patchTask(t.id, { due_date: due, gc: { ...t.gc, d: due, ok: false, was } }); }, [ymd(1), ymd(4)]); await page.waitForSelector('.gc-yes'); await page.click('.gc-yes');
    await page.waitForFunction(() => /ยังเป็นวันเดิม/.test(document.querySelector('#toast')?.textContent)); await page.click('#toast button'); await wait(500); check(tag('ห้อง: ครูเลื่อนวัน → แก้วันบนการ์ดที่ฉันส่งไว้ได้'), cards.find(c => c.id === 'n1').due_date === ymd(4));
    // เพื่อนส่งงานเดียวกันไว้ในห้อง → "ใส่งานฉัน" ผูกกับงานเดิม ไม่ได้งานซ้ำ
    const linked = await page.evaluate(async () => { const m = await import('./src/features/room.js'), s = globalThis.__sabaii, before = s.state.tasks.length; await m.takeCards([{ id: 'c1', title: 'Unit 5 Vocabulary Quiz', due_date: s.state.tasks.find(t => t.id === 't_gc13_81').due_date }]); return [s.state.tasks.length - before, s.state.tasks.find(t => t.id === 't_gc13_81').draft_key]; });
    check(tag('ห้อง: งานเดียวกันจากเพื่อนไม่ซ้ำกับงาน Classroom'), linked[0] === 0 && linked[1] === 'room:c1');
    // ครูเลื่อนวันส่ง (ตัวดึงใส่ ok:false + was)
    await page.evaluate(was => { const s = globalThis.__sabaii, t = s.state.tasks.find(x => x.id === 't_gc12_80'); return s.patchTask(t.id, { gc: { ...t.gc, ok: false, was } }); }, ymd(1)); await page.waitForSelector('.gc-due s'); await shot('5-moved');
    check(tag('ครูเลื่อนวันส่ง: กลับมาให้ดูอีกครั้ง เห็นวันเดิมขีดฆ่า'), (await n('.gc-due s')) === 1 && /ครูเลื่อนวันส่ง 1 งาน/.test(await page.textContent('.gc-page h1')) && !(await n('.gc-no')));
    await page.click('.gc-yes'); await page.waitForFunction(() => !document.querySelector('.gc-in')); check(tag('รับทราบ: ล้างวันเดิม'), (await gc('t_gc12_80')).was === null);
    check(tag('ห้องเรียน: เป็นแถวเดียว'), !(await n('.rooms li')) && /เปิด 4 จาก 4/.test(await page.textContent('#gc-rooms'))); await page.click('#gc-rooms'); await wait(500);
    await page.click('.each li:nth-child(3) .rm-sw'); await page.waitForFunction(() => document.querySelector('.each li:nth-child(3) .rm-sw').getAttribute('aria-checked') === 'false' && /ลบงานเดิม 1/.test(document.querySelector('#toast')?.textContent)); await shot('5-rooms');
    check(tag('ปิดห้องเรียน: เซิร์ฟเวอร์รู้'), skips.length === 1 && skips[0].p_course === '13' && skips[0].p_skip === true);
    await page.click('#toast button'); await wait(500); check(tag('ลบงานเดิมของห้องที่ปิดได้'), (await gc('t_gc13_81')).gone && !(await gc('t_gc11_77')).gone);
    await page.locator('.modal .mhead button').last().click(); await page.waitForFunction(() => !document.querySelector('.modal') && !document.querySelector('#toast.show'));
    await page.click('#gc-now'); await page.waitForFunction(() => /ไม่มีงานใหม่/.test(document.querySelector('#toast')?.textContent)); check(tag('ดึงงานตอนนี้'), true);

    await page.goto(BASE + '#/me/set'); await wait(700);
    check(tag('ตั้งค่า: บอกว่าเชื่อมแล้ว'), /เชื่อมแล้ว/.test(await row().textContent()));
    await row().click(); await page.waitForSelector('#gc-off');
    check(tag('ตั้งค่า → หน้า Classroom เห็นบัญชีที่ใช้'), /student@school\.ac\.th/.test(await page.textContent('.gc-list.info')));
    await page.click('.gc-back'); await wait(400); check(tag('ปุ่มกลับ: กลับหน้าที่มา'), /#\/me\/set$/.test(page.url())); await row().click();
    await page.click('#gc-off'); await page.locator('.cbox button, .confirm button', { hasText: /^เลิกเชื่อม$/ }).click(); await page.waitForURL(/#\/tasks$/); await wait(500);
    check(tag('เลิกเชื่อม: ถามก่อน · งานที่ดึงมายังอยู่'), calls.at(-1).action === 'off' && await page.evaluate(() => globalThis.__sabaii.state.tasks.some(t => t.id === 't_gc11_77' && !t.deleted_at)));

    for (const [state, sel] of [['blocked', 'details[open] #gc-copy'], ['revoked', '#gc-again']]) {
      link = { email: 'student@school.ac.th', state, synced_at: now, ...COURSES };
      await fresh('#/classroom'); await page.waitForSelector(sel);
      check(tag(`สถานะ ${state}: มีทางไปต่อ`), (await page.locator(sel).count()) === 1); await shot('6-' + state);
    }
    // ห้องเรียนเยอะ: 14 ห้อง 23 งาน (ห้อง 101 มีมากสุด ปิดไว้ 2 ห้อง)
    const NAMES = ['โฮมรูม ม.4/2', 'ประชาสัมพันธ์โรงเรียน', 'ภาษาไทย ม.3/5 (2568)', 'ฟิสิกส์ 1 ม.4/2', 'เคมี 1 ม.4/2', 'สังคมศึกษา ม.4', 'ประวัติศาสตร์ไทย', 'สุขศึกษาและพลศึกษา', 'ศิลปะ ม.3/5 (2568)', 'วิทยาการคำนวณ ม.4', 'ภาษาจีนเพื่อการสื่อสาร', 'แนะแนว ม.4', 'ลูกเสือ ม.3 (2568)', 'คณิตศาสตร์เพิ่มเติม ม.4/2'];
    const many = NAMES.map((name, i) => ({ id: String(100 + i), name })), per = { 101: 7, 103: 5, 104: 4, 109: 4, 113: 3 };
    link = { email: 'student@school.ac.th', state: 'ok', synced_at: now, courses: many, skip: ['102', '112'] };
    let k = 0; const lots = Object.entries(per).flatMap(([c, m]) => Array.from({ length: m }, (_, i) => { const course = NAMES[c - 100], d = ymd(++k % 9 + 1); return { ...task, id: `t_gc${c}_${i}`, title: `งานที่ ${i + 1} ${course}`, due_date: d, due_time: null, gc: { ...task.gc, course, t: `งานที่ ${i + 1} ${course}`, d, h: null, files: [] } }; }));
    feed = [...tasks.map(t => [t, true]), ...lots.map(t => [t, false])].map(([t, deleted], i) => ({ kind: 'task', id: t.id, data: { ...t, updated_at: new Date(Date.now() + 6e4).toISOString() }, deleted, updated_at: now, seq: 900 + i }));
    await fresh('#/classroom'); await page.waitForSelector('#gc-more-new'); await wait(700); await shot('9-new');
    const names = () => page.$$eval('.each li b', b => b.map(x => x.textContent));
    check(tag('งานเยอะ: งานใหม่โชว์ 5 ใบ กดดูที่เหลือได้'), (await n('.gc-in')) === 5 && /อีก 18 งาน/.test(await page.textContent('#gc-more-new')));
    check(tag('ห้องเยอะ: แถวเดียว บอกว่าเปิดกี่ห้อง'), !(await names()).length && /เปิด 12 จาก 14/.test(await page.textContent('#gc-rooms')));
    await page.locator('.gc-yes').first().click(); await wait(600); check(tag('งานเยอะ: เก็บไปใบหนึ่ง ใบถัดไปขึ้นมาแทน'), (await n('.gc-in')) === 5 && /อีก 17 งาน/.test(await page.textContent('#gc-more-new')));
    await page.click('#gc-more-new'); check(tag('งานเยอะ: กดดูหมด'), (await n('.gc-in')) === 22); await page.click('#gc-more-new');
    await page.click('#gc-all'); await page.waitForFunction(() => !document.querySelector('.gc-in')); await wait(700); await shot('9-kept');
    check(tag('งานเยอะ: เก็บทั้งหมด = ครบทุกใบ รวมที่ยังไม่ได้โชว์ · ยังไม่ส่งโชว์ 5'), (await n('.gc-list:not(.rooms):not(.info) li')) === 5 && /อีก 18 งาน/.test(await page.textContent('#gc-more-todo')) && await page.evaluate(() => globalThis.__sabaii.state.tasks.filter(t => /^t_gc1\d\d_/.test(t.id) && t.gc.ok).length === 23));
    await page.click('#gc-rooms'); await wait(300);
    check(tag('ห้องเยอะ: กดดูหมดแล้วแยก มีงาน / ยังไม่มีงาน / ปิดไว้'), (await names()).length === 14 && (await page.$$eval('.gc-sub', e => e.map(x => x.textContent).join())) === 'มีงาน,ยังไม่มีงาน,ปิดไว้' && (await n('ul.each')) === 3);
    await wait(SHOTS ? 3500 : 0); await shot('9-rooms');
    const was = await names(); await page.locator('.each li', { hasText: NAMES[9] }).locator('.rm-sw').click(); await wait(500);
    check(tag('ห้องเยอะ: กดปิดแล้วแถวไม่กระโดด'), (await names()).slice(0, 5).join() === [1, 3, 4, 9, 13].map(i => NAMES[i]).join() && JSON.stringify(await names()) === JSON.stringify(was) && skips.at(-1).p_course === '109' && (await page.locator('.each li', { hasText: NAMES[9] }).locator('.rm-sw').getAttribute('aria-checked')) === 'false');
    check(tag('ห้องเยอะ: ไม่ล้นข้าง'), await page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth <= p.clientWidth; }));
    if (SHOTS) { await page.evaluate(() => { document.querySelector('.modal .mbody').scrollTop = 9999; }); await wait(4500); await shot('9-off'); }
    const every = page.locator('.every .rm-sw'), offs = () => page.locator('.each .rm-sw[aria-checked="false"]').count();
    check(tag('ทุกห้อง: ปิดอยู่บางห้อง = สวิตช์ยังไม่เปิด'), (await every.getAttribute('aria-checked')) === 'false' && (await offs()) === 3);
    const before = [...link.skip].sort().join(); await every.click(); await page.waitForFunction(() => /เปิดทุกห้องแล้ว/.test(document.querySelector('#toast')?.textContent)); check(tag('ทุกห้อง: เปิดหมดในแตะเดียว'), !link.skip.length && !(await offs()));
    await page.click('#toast button'); await page.waitForFunction(() => document.querySelectorAll('.each .rm-sw[aria-checked="false"]').length === 3); check(tag('เลิกทำ: กลับเป็นชุดเดิม ห้องที่ปิดไว้ก่อนยังปิด'), [...link.skip].sort().join() === before);
    await every.click(); await page.waitForFunction(() => document.querySelector('.every .rm-sw').getAttribute('aria-checked') === 'true' && !document.querySelector('.every .rm-sw').disabled); await every.click(); await page.waitForFunction(() => /(^|[^เ])ปิดทุกห้องแล้ว/.test(document.querySelector('#toast')?.textContent));
    check(tag('ทุกห้อง: ปิดหมดในแตะเดียว แถวในหน้าเปลี่ยนตาม'), link.skip.length === 14 && (await offs()) === 14 && /เปิด 0 จาก 14/.test(await page.textContent('#gc-rooms')));
    await page.locator('.modal .mhead button').last().click(); await page.waitForFunction(() => !document.querySelector('.modal')); await wait(300); check(tag('ปิดกล่องแล้วยังอยู่หน้า Classroom'), /#\/classroom$/.test(page.url()));
    await page.click('#gc-room'); await page.waitForSelector('#rm-gc-go'); await wait(500);
    check(tag('ส่งให้ห้อง: แยกตามห้องเรียน'), (await n('.rm-offh')) === 5 && (await n('.rm-offrow')) === 23 && await page.isDisabled('#rm-gc-go'));
    await page.locator('.rm-offh button').first().click(); await shot('9-send'); check(tag('ส่งให้ห้อง: เลือกทั้งห้องเรียนในแตะเดียว'), (await page.locator('.rm-offgrp').first().locator('input:checked').count()) === (await page.locator('.rm-offgrp').first().locator('input').count()) && !(await page.isDisabled('#rm-gc-go')));
    link = { email: 'student@school.ac.th', state: 'revoked', synced_at: now, ...COURSES };
    await fresh('#/home'); await page.waitForSelector('#gc-top .gc-badge'); await shot('7-off');
    check(tag('การเชื่อมหลุด: ไอคอนเตือน แตะแล้วเชื่อมใหม่ได้'), (await page.textContent('#gc-top .gc-badge')) === '!'); await page.click('#gc-top'); await page.waitForSelector('#gc-link'); check(tag('การเชื่อมหลุด: กล่องไม่มีปุ่มเอาไอคอนออก'), !(await page.locator('#gc-hide').count()));
    link = null; await fresh('#/home'); await page.click('#gc-top'); await page.waitForSelector('#gc-hide'); await page.click('#gc-hide'); await wait(500); await fresh('#/home'); await page.waitForSelector('.tiles'); await wait(700);
    check(tag('ไม่ใช้ Classroom: เอาไอคอนออกแล้วไม่กลับมาอีก'), !(await page.locator('#gc-top').count()));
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
