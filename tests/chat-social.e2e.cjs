// 0.99.100 แชทระดับแอปสากล: เส้นข้อความใหม่ · ที่ตอบถึงเหนือฟอง · ส่งหลายรูป = อัลบั้ม · จำข้อความที่พิมพ์ค้างแยกหัวข้อ · อีโมจิอื่น · ธีมเปลี่ยนสีฟอง · กำลังพิมพ์เป็นฟองท้ายแชท
//   node tests/chat-social.e2e.cjs [โฟลเดอร์เก็บภาพ] [dark]
const path = require('path');
const { boot, db, add, wait, ME } = require('./chat.e2e.cjs');
const results = [], check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const ROOM = 'a1b2c3d4-0000-4000-8000-000000000001';
const PIC = n => path.join(__dirname, '../assets/landing/photos', n + '.jpg');

(async () => {
  const at0 = Date.parse(db.msgs.find(m => m.by === 'f3').at), day1 = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
  const card = x => ({ note: '', mine: false, state: 'live', source: null, yes: [], no: 0, my_vote: null, done: 0, done_by: [], doing: [], status: 'todo', kind: 'task', owners: [], due_date: day1, ...x });
  db.cards = [card({ id: 'c2', title: 'แบบฝึกหัด 3.2 ข้อ 1–10', subject: 'ฟิสิกส์', by: 'มายด์', by_id: 'f1', photo: ROOM + '/abcd1234-sheet-9.jpg', created_at: new Date(at0 + 200e3 + 4e3).toISOString(), done: 2, done_by: ['f3', 'f4'] }),
    card({ id: 'c0', title: 'สรุปบทที่ 4 ครึ่งหน้า', note: 'เขียนด้วยลายมือ ส่งหน้าห้อง', subject: 'ชีววิทยา', by: 'ต้น', by_id: 'f2', created_at: new Date(at0 - 26 * 3600e3).toISOString(), due_date: null }),
    card({ id: 'c9', title: 'งานรอยืนยัน', by: 'น้ำ', by_id: 'f3', state: 'pending', created_at: new Date(at0).toISOString() })];
  const f3 = db.msgs.find(m => m.by === 'f3');
  add('ch-gen', ME, 'ใช่ ครูบอกเมื่อเช้า ส่งวันศุกร์', { reply_to: f3.id });
  add('ch-gen', ME, '😂');
  add('ch-gen', 'f1', 'ดีเลย งั้นเจอกันพรุ่งนี้', { reply_to: f3.id });
  const img = add('ch-gen', 'f1', '', { photo: ROOM + '/abcd1234-board-1.jpg' });
  add('ch-gen', 'f1', '', { photo: ROOM + '/abcd1234-board-2.jpg' }); add('ch-gen', 'f1', '', { photo: ROOM + '/abcd1234-board-3.jpg' });
  add('ch-gen', ME, 'ขอบคุณมาก ชัดสุด ๆ', { reply_to: img.id });
  db.reacts.push({ msg: f3.id, user: ME, e: '👍' }, { msg: f3.id, user: 'f2', e: '👍' }, { msg: img.id, user: 'f2', e: '❤️' });
  const seen = add('ch-gen', 'f2', 'เดี๋ยวเอาข้อ 7 มาถามนะ'); db.reads[ME]['ch-gen'] = db.msgs.at(-2).at;
  for (let i = 1; i <= 24; i++) add('ch-hw', i % 3 ? 'f2' : 'f3', `ข้อ ${i} ได้เท่าไหร่กันบ้าง`);
  db.reads[ME]['ch-hw'] = db.msgs.filter(m => m.ch === 'ch-hw')[1].at;

  const dark = process.argv[3] === 'dark', { browser, page, errs, shot, openRoomChat, castIn, uploads } = await boot({ dark });
  await page.evaluate(() => { location.hash = '#/room'; }); await page.waitForSelector('.rm2-tabs'); await wait(500);
  await openRoomChat('room-m42'); await page.waitForSelector('#chat.show .ch-msg'); await wait(900);

  // เส้นข้อความใหม่ + ที่ตอบถึง + อัลบั้ม
  const after = () => page.evaluate(() => document.querySelector('.ch-new')?.nextElementSibling?.dataset.id);
  check('เส้น "ข้อความใหม่" อยู่ก่อนข้อความแรกที่ยังไม่ได้อ่าน', await after() === seen.id, await after());
  check('ที่ตอบถึงอยู่นอกฟอง เหนือฟอง', await page.evaluate(() => { const q = document.querySelector('.ch-msg.mine .ch-quote.up'), b = q?.closest('.ch-main').querySelector('.ch-bub'); return !!q && !b.contains(q) && q.getBoundingClientRect().top < b.getBoundingClientRect().top; }));
  const qs = await page.locator('.ch-qto').allInnerTexts();
  check('บอกว่าใครตอบใคร', qs.includes('คุณตอบกลับ น้ำ') && qs.includes('ตอบกลับ น้ำ') && qs.includes('คุณตอบกลับ มายด์'), qs.join(' | '));
  check('ตอบรูป = เห็นรูปย่อ', await page.locator('.ch-qb.pic .ch-qpic[src^="blob:"]').count() === 1);
  check('เพื่อนส่ง 3 รูปติดกัน = อัลบั้มเดียว', await page.locator('.ch-alb').count() === 1 && await page.locator('.ch-alb .ch-msg').count() === 3);
  await shot('s1-chat');
  // งานของห้องในแชท
  check('งานของห้องขึ้นในแชทตามเวลา (งานรอยืนยันไม่ขึ้น)', JSON.stringify(await page.$$eval('.ch-post', es => es.map(e => e.dataset.card))) === '["c0","c2"]' && await page.evaluate(() => { const p = document.querySelector('.ch-post[data-card="c2"]'), m = [...document.querySelectorAll('.ch-msg')]; return m.some(x => p.compareDocumentPosition(x) & 2) && m.some(x => p.compareDocumentPosition(x) & 4); }));
  await page.locator('.ch-post[data-card="c2"]').scrollIntoViewIfNeeded(); await wait(500); await shot('s1b-post');
  await page.click('.ch-post[data-card="c2"] .ch-pcard'); await page.waitForSelector('#chat.x.show .chx-title'); await wait(400);
  check('แตะงานในแชท = หน้าโพสต์ของงานนั้น', /แบบฝึกหัด 3.2/.test(await page.textContent('.chx-title')));
  await page.goBack(); await page.waitForSelector('#chat.show:not(.x) .ch-msg'); await wait(700);
  check('กลับจากโพสต์ = แชทเดิม', /ทั่วไป/.test(await page.textContent('.ch-tab.on')));
  await page.evaluate(() => { const l = document.querySelector('.ch-list'); l.scrollTop = 0; }); await wait(400); await shot('s1c-top');
  await page.evaluate(() => { const l = document.querySelector('.ch-list'); l.scrollTop = l.scrollHeight; }); await wait(300);
  await page.evaluate(() => { document.querySelector('.ch-list').scrollTop -= 420; }); await wait(300); await shot('s2-up');
  await page.locator('.ch-alb .ch-msg').nth(1).dispatchEvent('contextmenu'); await page.waitForSelector('.ch-menu.show'); await wait(400);
  check('กดค้างรูปในอัลบั้ม = เมนูของรูปนั้น', await page.locator('.ch-ghost .ch-pic').count() === 1);
  await page.keyboard.press('Escape'); await wait(300);
  await page.click('.ch-jump'); await wait(700);

  // กำลังพิมพ์: ฟองท้ายแชท ไม่บังข้อความล่าสุด
  castIn('typing', { ch: 'ch-gen', id: 'f1' }); await wait(500);
  check('กำลังพิมพ์เป็นฟองต่อท้ายข้อความล่าสุด มองเห็นทั้งคู่', await page.evaluate(() => { const l = document.querySelector('.ch-list'), t = l.querySelector('.ch-typing').getBoundingClientRect(), m = [...l.querySelectorAll('.ch-msg')].at(-1).getBoundingClientRect(), b = l.getBoundingClientRect(); return t.top >= m.bottom && t.bottom <= b.bottom + 1; }));
  await shot('s3-typing');

  // พิมพ์ค้าง: แยกหัวข้อ · ปิดเปิดแชทแล้วยังอยู่
  await page.fill('#ch-in', 'พิมพ์ค้างไว้ก่อน');
  await page.click('.ch-tab:has-text("การบ้าน")'); await wait(900);
  check('สลับหัวข้อ = ช่องพิมพ์ว่าง ข้อความไม่ตามไปผิดหัวข้อ', await page.inputValue('#ch-in') === '');
  const top = await page.evaluate(() => { const l = document.querySelector('.ch-list').getBoundingClientRect(), n = document.querySelector('.ch-new')?.getBoundingClientRect(); return n ? n.top - l.top : -1; });
  check('ค้างอ่านยาวเกินจอ = เริ่มที่เส้นข้อความใหม่ + มีปุ่มไปล่าสุด', top > 0 && top < 140 && await page.locator('.ch-jump:not([hidden])').count() === 1, 'ห่างขอบบน ' + Math.round(top));
  await shot('s4-unread');
  await page.click('.ch-tab:has-text("ทั่วไป")'); await wait(700);
  check('กลับหัวข้อเดิม = ข้อความที่พิมพ์ค้างอยู่', await page.inputValue('#ch-in') === 'พิมพ์ค้างไว้ก่อน');
  await page.click('.ch-back'); await wait(500); await openRoomChat('room-m42'); await page.waitForSelector('#chat.show .ch-msg'); await wait(500);
  check('ปิดแชทแล้วเปิดใหม่ = ข้อความที่พิมพ์ค้างอยู่', await page.inputValue('#ch-in') === 'พิมพ์ค้างไว้ก่อน');
  check('อ่านแล้ว เปิดใหม่ = ไม่มีเส้นข้อความใหม่', await page.locator('.ch-new').count() === 0);
  await page.fill('#ch-in', '');

  // ส่งหลายรูป
  check('ช่องพิมพ์ว่าง: กล้อง คลังรูป หัวใจ', await page.locator('#ch-cam').isVisible() && await page.locator('#ch-gal').isVisible() && await page.locator('.ch-like').isVisible());
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ch-gal')]);
  await fc.setFiles(['math', 'notes', 'sheet'].map(PIC)); await page.waitForFunction(() => document.querySelectorAll('.ch-shot').length === 3);
  await page.locator('.ch-shot button').nth(1).click(); await wait(200);
  check('เลือก 3 รูป เอาออก 1 เหลือ 2', await page.locator('.ch-shot').count() === 2);
  await page.fill('#ch-in', 'เฉลยหน้า 12'); await wait(200); await shot('s5-attach');
  const n0 = db.msgs.length; await page.click('#ch-send'); await page.waitForFunction(() => !document.querySelector('.ch-pend')); await wait(600);
  const sent = db.msgs.slice(n0);
  check('ส่ง 2 รูปเป็นอัลบั้มตามลำดับ แล้วคำที่พิมพ์ตามมา', sent.length === 3 && !!sent[0].photo && !!sent[1].photo && !sent[2].photo && sent[2].body === 'เฉลยหน้า 12' && uploads.length >= 2 && await page.locator('.ch-alb.mine .ch-msg').count() === 2, JSON.stringify(sent.map(m => m.body)));
  const [fc1] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ch-gal')]);
  await fc1.setFiles(PIC('hands')); await page.waitForSelector('.ch-shot'); await page.fill('#ch-in', 'ข้อนี้ทำแบบนี้นะ'); await page.click('#ch-send'); await wait(900);
  check('รูปเดียว + คำ = ฟองเดียว', !!db.msgs.at(-1).photo && db.msgs.at(-1).body === 'ข้อนี้ทำแบบนี้นะ' && db.msgs.length === n0 + 4);
  await shot('s6-sent');

  // เน็ตหลุดตอนส่ง 2 รูป → แตะครั้งเดียวส่งต่อทั้งชุด ตามลำดับ ไม่ซ้ำ
  const n1 = db.msgs.length; await page.context().setOffline(true); await page.route('**/storage/v1/**', r => r.abort());
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ch-gal')]);
  await fc2.setFiles(['desk', 'board'].map(PIC)); await page.waitForFunction(() => document.querySelectorAll('.ch-shot').length === 2);
  await page.click('#ch-send'); await page.waitForFunction(() => document.querySelectorAll('.ch-pend.bad').length === 2, null, { timeout: 15000 }); await shot('s6b-failed');
  await page.unroute('**/storage/v1/**'); await page.context().setOffline(false);
  await page.locator('.ch-pend.bad').first().click(); await page.waitForFunction(() => !document.querySelector('.ch-pend'), null, { timeout: 15000 }); await wait(500);
  check('ส่งไม่ผ่านตอนเน็ตหลุด แตะครั้งเดียว = ส่งต่อครบทั้ง 2 รูป', db.msgs.length === n1 + 2 && db.msgs.slice(n1).every(m => m.photo), String(db.msgs.length - n1));

  // อีโมจิอื่น
  await page.locator('.ch-msg:has-text("เดี๋ยวเอาข้อ 7") .ch-text').click(); await page.waitForSelector('.ch-menu.show'); await wait(500); await shot('s7-menu');
  await page.click('.ch-mmore'); await page.waitForSelector('.modal.show .ch-emos'); await wait(400); await shot('s8-emoji');
  await page.click('.ch-emos button[aria-label="ส่ง 🔥"]'); await wait(700);
  check('เลือกอีโมจิอื่น = เม็ดใต้ข้อความ', db.reacts.some(x => x.msg === seen.id && x.e === '🔥') && await page.locator(`.ch-msg[data-id="${seen.id}"] .ch-rx.me`).count() === 1);

  // ธีม
  await page.click('#ch-wall'); await page.waitForSelector('.ch-sw'); await wait(400);
  const bub = () => page.evaluate(() => getComputedStyle(document.querySelector('.ch-msg.mine:not(.onlypic, .emo) .ch-bub')).backgroundColor), before = await bub();
  await shot('s9-themes'); await page.click('.ch-sw:has-text("ม่วง")'); await wait(200); await page.keyboard.press('Escape'); await wait(500);
  check('เปลี่ยนธีม = สีฟองของฉันเปลี่ยนตาม', await bub() !== before, `${before} → ${await bub()}`);
  await shot('s10-lilac');
  check('ไม่มี error ในหน้า', !errs.length, errs.join(' | '));
  await browser.close();
  const bad = results.filter(x => !x).length; console.log(`\n${results.length - bad}/${results.length} ผ่าน`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
