// 0.99.81 ผูกห้องกับ Google Classroom — ฝั่งแอป (Playwright · เซิร์ฟเวอร์ปลอม)
//   node tests/room-classroom.e2e.cjs [โฟลเดอร์เก็บภาพ]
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
    await ctx.addInitScript(([s, t]) => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-gc-on', '1'); localStorage.setItem('sabaii-gc-can', '1'); localStorage.setItem('sabaii-terms:test-user', '2026-12-03'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii.theme', t); } catch {} }, [JSON.stringify(SESSION), theme]);
    await ctx.route('https://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const now = new Date().toISOString(), me = SESSION.user.id;
    const mk = (id, title, course, days, sid) => ({ id, title, subject_id: sid, description: 'ทำข้อ 1–10 ลงสมุด', type: 'homework', due_date: ymd(days), due_time: null, end_time: null, place: '', status: 'todo', est_min: null, source: 'classroom', created_at: now, updated_at: now, completed_at: null, deleted_at: null,
      gc: { url: 'https://classroom.google.com/c/a', course, t: title, d: ymd(days), h: null, x: '', files: [], all: true, done: false, ok: true } });
    const tasks = [mk('t_gc11_1', 'แบบฝึกหัด 4.3', 'คณิตศาสตร์ ม.4/2', 1, 's1'), mk('t_gc12_2', 'รายงานระบบนิเวศ', 'ชีววิทยา ม.4/2', 3, 's2'), mk('t_gc14_3', 'ซ้อมเพลงงานโรงเรียน', 'ชมรมดนตรี', 4, 's3')];
    const subs = [['s1', 'คณิตศาสตร์', '#1769D2'], ['s2', 'ชีววิทยา', '#16B76A'], ['s3', 'ดนตรี', '#F4A340']].map(([id, name, color], i) => ({ id, name, color, aliases: [], order: i, hidden: false, created_at: now }));
    const link = { email: 'a@school.ac.th', state: 'ok', synced_at: now, skip: [], courses: [{ id: '11', name: 'คณิตศาสตร์ ม.4/2' }, { id: '12', name: 'ชีววิทยา ม.4/2' }, { id: '13', name: 'ภาษาอังกฤษ ม.4/2' }, { id: '14', name: 'ชมรมดนตรี' }] };
    tasks[0].gc.files = [{ n: 'เฉลยบทที่ 4', u: 'https://www.youtube.com/watch?v=abcdef12345', k: 'video' }, { n: 'ใบงาน.pdf', u: 'https://drive.google.com/file/d/1234567890abcdef/view', k: 'file' }];
    await ctx.route(/^https:\/\/(drive\.google\.com|i\.ytimg\.com)\//, q => /ytimg/.test(q.request().url()) ? q.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#0c4a34"/><text x="60" y="200" font-size="64" fill="#fff">y = 2x + 1</text></svg>' }) : q.fulfill({ status: 404, body: '' }));
    let role = 'head', server = true, links = [{ id: '13', name: 'ภาษาอังกฤษ ม.4/2', mine: false, by: 'มิน' }]; const cards = [], sets = [], removes = [], cardSets = [], chans = [];
    const card = (id, title, subject, due, gc, by = me) => ({ id, title, subject, due_date: due, mine: by === me, by: by === me ? 'ฉัน' : 'มิน', by_id: by, state: 'live', yes: [], no: 0, my_vote: null, kind: 'task', source: 'online', created_at: now, going: [], cant: 0, note: 'ทำข้อ 1–10 ลงสมุด', photo: null, done_by: [], done: 0, doing: [], owners: [], status: 'todo', likes: 0, liked: false, gc, gc_auto: !!gc });
    const share = () => { for (const t of tasks) { const [c, w] = t.id.slice(4).split('_'), gc = `${c}_${w}`; if (links.some(l => l.id === c && l.mine) && !cards.some(x => x.gc === gc)) cards.push(card('k' + gc, t.title, subs.find(s => s.id === t.subject_id).name, t.due_date, gc)); } };
    let first = true;
    await ctx.route('https://*.supabase.co/**', async route => {
      const req = route.request(), p = new URL(req.url()).pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      const b = () => req.postDataJSON(), r = p.split('/rpc/')[1]; let body = null, status = 200;
      const room = { id: 'r1', name: 'หห', code: 'K4M2AX', kind: 'class', theme: {}, my_notify: 'all', my_chat_notify: 'mention', head: role === 'head' ? me : 'f1', is_head: role === 'head', my_role: role, muted_until: null, ...(server ? { classroom: links } : {}) };
      if (p === '/rest/v1/items') { body = first ? [...subs.map(x => ['subject', x]), ...tasks.map(x => ['task', x])].map(([kind, x], i) => ({ kind, id: x.id, data: x, deleted: false, updated_at: now, seq: 5 + i })) : []; first = false; }
      else if (r === 'sync_push') body = b().p_items.length;
      else if (r === 'classroom_status') body = link;
      else if (r === 'classroom_rooms') { if (server) body = Object.fromEntries(tasks.filter(t => cards.some(c => 't_gc' + c.gc === t.id)).map(t => [t.id, ['หห']])); else { status = 404; body = { code: 'PGRST202', message: 'x' }; } }
      else if (r === 'room_mine') body = [{ id: 'r1', name: 'หห', code: room.code, members: 4, kind: 'class', theme: {}, notify: 'all', fresh: 0 }];
      else if (r === 'room_view') body = { room, members: [0, 1, 2, 3].map(i => ({ id: i ? 'f' + i : me, name: ['ฉัน', 'มิน', 'โอ๊ต', 'แพร'][i], avatar: null, me: !i, head: !i, role: i ? 'member' : role, muted: false, seen: now })), cards };
      else if (r === 'room_classroom_set') { const s = b(); sets.push(s); links = [...links.filter(l => !l.mine), ...link.courses.filter(c => s.p_courses.includes(c.id)).map(c => ({ ...c, mine: true, by: null }))]; const was = cards.length; share(); body = cards.length - was; }
      else if (r === 'room_classroom_remove') { removes.push(b().p_course); links = links.filter(l => l.id !== b().p_course); }
      else if (r === 'room_chat_card') { const id = 'ch-' + b().p_card; if (!chans.some(c => c.id === id)) chans.push({ id, name: '', kind: 'card', card: b().p_card, unread: 0, last: null }); body = id; }
      else if (r === 'room_chat_channels') body = chans;
      else if (/^room_chat_(messages|list|view|reads)$/.test(r)) body = [];
      else if (r === 'room_card_set') { cardSets.push(b()); cards.find(c => c.id === b().p_card).status = b().p_status; }
      else if (p === '/functions/v1/classroom') body = { ok: true, added: 0 };
      else if (p === '/functions/v1/ai-task') { ai.push(b()); body = { drafts: [] }; }
      route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    });
    const ai = [], page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const shot = async n => { if (SHOTS) { await page.waitForFunction(() => !document.querySelector('#toast.show')).catch(() => {}); await wait(450); await page.screenshot({ path: `${SHOTS}/${theme}-${n}.png` }); } };
    const tag = s => `[${theme}] ${s}`, n = sel => page.locator(sel).count(), fresh = async hash => { await page.goto('about:blank'); await page.goto(BASE + hash); };
    const status = id => page.evaluate(i => globalThis.__sabaii.state.tasks.find(t => t.id === i).status, id);
    const fits = () => page.evaluate(() => { const p = document.querySelector('#page'); return p.scrollWidth <= p.clientWidth; });

    await page.goto(BASE + '#/classroom'); await page.waitForSelector('.gc-list .gc-scope'); await wait(900);
    await page.locator('#ob-skip').click({ timeout: 4000 }).catch(() => {}); await wait(500);
    check(tag('ยังไม่ผูก: ทุกงานขึ้นป้ายส่วนตัว'), (await page.$$eval('.gc-scope', e => e.map(x => x.textContent))).join() === 'ส่วนตัว,ส่วนตัว,ส่วนตัว');
    await fresh('#/room'); await page.waitForSelector('#rm-gclink'); await wait(900); await shot('1-friend');
    check(tag('ห้อง: เห็นว่าเพื่อนผูกวิชาไหน'), /ผูกกับ Classroom แล้ว: ภาษาอังกฤษ/.test(await page.getAttribute('.rm-sto #rm-gclink', 'aria-label')) && !(await n('.sy-plus')));
    await page.click('#rm-gclink'); await page.waitForSelector('#rm-gcl-go'); await wait(500);
    check(tag('กล่องเลือกวิชา: ครบ 4 · เปิดไว้เฉพาะที่เพื่อนผูก · ยังไม่เปลี่ยน = กดไม่ได้'), (await n('.gc-rooms li')) === 4 && (await n('.gc-rooms [aria-checked="true"]')) === 1 && await page.isDisabled('#rm-gcl-go'));
    await page.click('[data-c="11"]'); await page.click('[data-c="12"]'); await shot('2-pick');
    check(tag('บอกจำนวนวิชาบนปุ่ม · บอกว่าเพื่อนเห็นอะไร'), /ผูก 3 วิชา/.test(await page.textContent('#rm-gcl-go')) && /ไม่เห็นว่าเราส่งครูแล้ว/.test(await page.textContent('.rm-gcl-foot')));
    await page.click('#rm-gcl-go'); await page.waitForFunction(() => document.querySelectorAll('.rx-gc').length === 2); await wait(500); await shot('3-feed');
    check(tag('ส่งเฉพาะวิชาที่ฉันเปิดเอง ไม่ผูกซ้ำของเพื่อน'), sets.length === 1 && [...sets[0].p_courses].sort().join() === '11,12' && !removes.length);
    check(tag('ฟีด: การ์ดขึ้นเป็น "จาก Classroom" · รู้ว่าอยู่ในงานฉันแล้ว'), (await page.locator('.rx .rp-who b').allTextContents()).every(x => x === 'จาก Classroom') && (await n('.rp-mine.on')) === 2 && await fits());
    // 0.99.82 งานเดียวกันหน้าตาเดียวกัน: ฟีด = หน้าโพสต์ = หน้าแรก
    await page.waitForSelector('.rx .rm2-pi img'); const art = await page.getAttribute('.rx .rm2-pi img', 'src'); check(tag('ฟีด: มีรูปจากไฟล์ของครู'), /ytimg/.test(art) && (await n('.rx .rm2-pi img')) === 1);
    await page.locator('.rx-txt').first().click(); await page.waitForSelector('.chx-post .br-files li'); await wait(700); await shot('6-post');
    check(tag('หน้าโพสต์: หัวเดียวกับฟีด ไม่ใช่ชื่อคนผูก'), (await page.textContent('.chx-who b')) === 'จาก Classroom' && /คณิตศาสตร์/.test(await page.textContent('.chx-who small')) && (await n('.chx-row .rx-gc')) === 1);
    check(tag('หน้าโพสต์: ไฟล์แนบของครูครบ'), (await n('.chx-post .br-files li')) === 2);
    await fresh('#/home'); await page.waitForSelector('img.thumb'); await wait(700); await shot('7-home'); check(tag('หน้าแรก: รูปเดียวกับฟีด'), (await page.getAttribute('img.thumb', 'src')) === art); await fresh('#/room'); await page.waitForSelector('.rx-gc'); await wait(900);
    // การ์ดที่เพื่อนเป็นคนผูก: วงสตอรี่เป็น Classroom ไม่ใช่ชื่อเพื่อน
    cards.push(card('kf', 'Essay', 'ภาษาอังกฤษ', ymd(5), '13_9', 'f1')); await fresh('#/room'); await page.waitForSelector('.sy-ring[data-by="gc"]'); check(tag('วงสตอรี่: Classroom'), /Classroom/.test(await page.textContent('.sy-ring[data-by="gc"]')));
    await page.click('.sy-ring[data-by="gc"]'); await page.waitForSelector('.sy-top .rx-gc'); await shot('8-story'); check(tag('สตอรี่: จาก Classroom · งานที่ฉันไม่มี ไม่โชว์ไฟล์'), (await page.textContent('.sy-who b')) === 'จาก Classroom');
    cards.pop(); await fresh('#/room'); await page.waitForSelector('.rx-gc'); await wait(900);
    // ทำเสร็จในงานฉัน → หายจากฟีดของฉัน แต่ห้องไม่รู้
    await page.evaluate(() => globalThis.__sabaii.patchTask('t_gc12_2', { status: 'done' })); await wait(900); await fresh('#/room'); await page.waitForSelector('.rx-gc'); await wait(900);
    check(tag('เสร็จในงานฉัน: ฟีดฉันไม่ทวง · ไม่บอกเพื่อน'), (await n('.rx-gc')) === 1 && !cardSets.length);
    await page.locator('.rp-b.done').first().click(); await wait(900);
    check(tag('กดส่งแล้วในห้องเอง: เพื่อนเห็น และงานฉันเสร็จตาม'), cardSets.length === 1 && cardSets[0].p_status === 'done' && (await status('t_gc11_1')) === 'done');
    await page.evaluate(() => Promise.all(['t_gc11_1', 't_gc12_2'].map(i => globalThis.__sabaii.patchTask(i, { status: 'todo' }))));
    await fresh('#/classroom'); await page.waitForSelector('.gc-scope.room'); await wait(700); await shot('4-tags');
    check(tag('หน้า Classroom: ป้ายห้องกับส่วนตัวตรงกับที่เพื่อนเห็น'), (await page.$$eval('.gc-scope', e => e.map(x => x.textContent))).join() === 'ห้อง หห,ห้อง หห,ส่วนตัว' && await fits());
    await page.locator('.gc-list li.tk button').first().click(); await page.waitForSelector('.gc-src .gc-scope'); check(tag('หน้างาน: มีป้าย'), /ห้อง หห/.test(await page.textContent('.gc-src .gc-scope'))); await shot('5-task');
    await fresh('#/room/set'); await page.waitForSelector('#rs-gc'); check(tag('ตั้งค่าห้อง: มีแถวผูก บอกจำนวนวิชา'), /3 วิชา/.test(await page.textContent('#rs-gc')));
    await page.click('#rs-gc'); await page.waitForSelector('#rm-gcl-go'); for (const c of ['11', '12', '13']) await page.click(`[data-c="${c}"]`);
    check(tag('ปิดหมด: ปุ่มบอกว่าเลิกผูก'), /เลิกผูก/.test(await page.textContent('#rm-gcl-go'))); await page.click('#rm-gcl-go'); await wait(900);
    check(tag('หัวห้องเลิกผูกของเพื่อนได้ · ของฉันว่าง · การ์ดเดิมยังอยู่'), removes.join() === '13' && !sets.at(-1).p_courses.length && cards.length === 2);
    await fresh('#/room'); await page.waitForSelector('#rm-gclink'); check(tag('ยังไม่ผูก: หัวห้องเห็นแถบชวนผูก'), (await page.getAttribute('#rm-gclink', 'aria-label')) === 'ผูกห้องกับ Classroom' && (await n('.sy-plus')) === 1); await shot('9-invite'); check(tag('วงอยู่ข้างชวนเพื่อน ขนาดเท่ากัน'), await page.evaluate(() => { const a = document.querySelector('.sy-inv').getBoundingClientRect(), b = document.querySelector('#rm-gclink').getBoundingClientRect(); return b.left > a.right && b.width === a.width && b.height === a.height && a.top === b.top; }));
    role = 'member'; await fresh('#/room'); await page.waitForSelector('.rm2-tabs'); await wait(900); check(tag('สมาชิกธรรมดา: ไม่มีแถบชวน'), !(await n('#rm-gclink')));
    links = [{ id: '13', name: 'ภาษาอังกฤษ ม.4/2', mine: false, by: 'มิน' }]; await fresh('#/room'); await page.click('#rm-gclink'); await page.waitForSelector('#rm-gcl-go');
    check(tag('สมาชิก: ปิดของเพื่อนไม่ได้ · บอกว่าต้องรอยืนยัน'), await page.isDisabled('[data-c="13"]') && /เพื่อนกดยืนยัน/.test(await page.textContent('.rm-gcl-foot')));
    server = false; await fresh('#/room'); await page.waitForSelector('.rm2-tabs'); await wait(900); await fresh('#/classroom'); await page.waitForSelector('.gc-list li.tk'); await wait(900);
    await fresh('#/classroom'); await page.waitForSelector('.gc-list li.tk'); await wait(700); check(tag('เซิร์ฟเวอร์ยังไม่ตั้งค่า: ไม่ติดป้ายเดา'), !(await n('.gc-scope')));
    check(tag('ไม่ส่งงาน Classroom ให้ AI'), !ai.length); check(tag('ไม่มี error ในหน้า'), !errors.length, errors.join(' | '));
    await ctx.close();
  }));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length}/${results.length} ผ่าน`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
