// ความนิ่งของห้อง แชท สตอรี่ (0.73.0) — บั๊กที่เจอตอนให้คนลองกด/พิมพ์จริงทั้งเน็ตดีและเน็ตแย่ ต้องไม่กลับมา
//   node tests/stability-room.e2e.cjs [คำในชื่อกลุ่ม]
const { open } = require('./lab.cjs');
const want = process.argv[2] || '', results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra !== '' && !ok ? '  — ' + extra : ''}`); };
const n = (L, name) => L.calls.filter(c => c[0] === name).length, last = (L, name) => L.calls.filter(c => c[0] === name).at(-1)?.[1];
const post = (L, t) => L.page.locator('.rx-list article', { hasText: t }).first();
const calm = async L => { Object.assign(L.net, { delay: 0, slow: {}, fail: null, lose: null, refuse: null }); await L.offline(false); for (let i = 0; i < 5 && await L.page.locator('.confirm, .modal.show, .sy-v, #chat.show').count(); i++) { await L.page.keyboard.press('Escape'); await L.wait(350); } await L.go('#/room'); await L.page.locator('.rx-list article').first().waitFor(); };
const inChat = async L => { await L.page.locator('#ch-open').click(); await L.page.locator('#chat.show #ch-in').waitFor(); await L.page.locator('#chat .ch-msg').first().waitFor(); };
const back = async L => { await L.page.goBack(); await L.page.waitForFunction(() => !document.querySelector('#chat')); };
const value = L => L.page.locator('#ch-in').inputValue();

const GROUPS = {
  async 'แชท: สิ่งที่พิมพ์อยู่กับหัวข้อของมัน'(L) {
    const { page } = L;
    L.chat.chans.push({ id: 'ch-hw', room: L.RID, name: 'การบ้าน', locked: false, post_role: 'all', pos: 1 }); await L.push('chat', { ch: 'ch-gen' });
    await inChat(L); await L.until(() => page.locator('.ch-tab').count().then(c => c >= 2));
    // เพื่อนส่งมาระหว่างพิมพ์
    await page.locator('#ch-in').click(); const words = ['หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก'];
    for (const w of words) { await page.keyboard.type(w, { delay: 15 }); L.friendSays('ch-gen', 'f2', 'แทรก ' + w); await L.wait(140); }
    await L.until(() => page.locator('.ch-msg', { hasText: 'แทรก หก' }).count());
    check('เพื่อนส่งข้อความรัวระหว่างพิมพ์ ตัวหนังสือไม่หาย โฟกัสยังอยู่', await value(L) === words.join('') && await page.evaluate(() => document.activeElement?.id === 'ch-in'), await value(L));
    // หัวข้ออื่น
    await page.locator('.ch-tab', { hasText: 'การบ้าน' }).click(); await L.wait(500);
    check('สลับหัวข้อ: ช่องพิมพ์ของหัวข้อใหม่ว่าง', await value(L) === '');
    await page.locator('#ch-in').fill('ของหัวข้อการบ้าน'); await page.locator('.ch-tab', { hasText: 'ทั่วไป' }).click(); await L.wait(500);
    check('กลับหัวข้อเดิม: ที่พิมพ์ค้างไว้กลับมา', await value(L) === words.join(''), await value(L));
    await back(L); await inChat(L);
    check('ปิดแชทแล้วเปิดใหม่: ที่พิมพ์ค้างไว้ยังอยู่', await value(L) === words.join(''), await value(L));
    await page.locator('#ch-in').fill(''); await page.keyboard.press('Escape').catch(() => {});
    // แก้ข้อความแล้วสลับหัวข้อ
    await page.locator('#ch-in').fill('ข้อความของฉัน'); await page.locator('#ch-send').click(); await L.until(() => L.chat.msgs.some(m => m.body === 'ข้อความของฉัน')); await L.until(() => page.locator('.ch-pend').count().then(c => !c));
    await page.locator('#ch-in').fill('ร่างก่อนแก้'); await page.locator('.ch-msg', { hasText: 'ข้อความของฉัน' }).locator('.ch-text').click(); await page.getByRole('button', { name: 'แก้ไข', exact: false }).or(page.getByRole('menuitem', { name: 'แก้ไข' })).first().click(); await L.until(() => value(L).then(v => v === 'ข้อความของฉัน'));
    const s0 = n(L, 'room_chat_send'); await page.locator('.ch-tab', { hasText: 'การบ้าน' }).click(); await L.wait(500);
    check('กำลังแก้ข้อความแล้วสลับหัวข้อ: ข้อความเก่าไม่ตามไปเป็นข้อความใหม่', await value(L) === 'ของหัวข้อการบ้าน' && n(L, 'room_chat_send') === s0, await value(L));
    await page.locator('.ch-tab', { hasText: 'ทั่วไป' }).click(); await L.wait(500);
    check('กลับมา: ที่พิมพ์ค้างไว้ก่อนกดแก้ยังอยู่ ไม่อยู่ในโหมดแก้แล้ว', await value(L) === 'ร่างก่อนแก้' && await page.locator('.ch-bar').count() === 0, await value(L));
    await page.locator('#ch-in').fill('');
    // รูปที่แนบ
    const pick = page.waitForEvent('filechooser'); await page.locator('.ch-plus').click(); await (await pick).setFiles(require('path').join(__dirname, '..', 'assets/landing/photos/sticky.jpg')); await page.locator('.ch-shot img').waitFor();
    await page.locator('.ch-tab', { hasText: 'การบ้าน' }).click(); await L.wait(500);
    check('รูปที่แนบไว้ไม่ตามไปหัวข้ออื่น', await page.locator('.ch-shot').count() === 0); await page.locator('#ch-in').fill('');
    await page.locator('.ch-tab', { hasText: 'ทั่วไป' }).click(); await page.locator('.ch-shot img').waitFor(); await page.locator('.ch-shot button').click();
    // เลื่อนอ่านของเก่า
    for (let i = 0; i < 30; i++) L.say('ch-gen', 'f2', 'ยาว ' + i); L.friendSays('ch-gen', 'f2', 'ล่าสุด'); await L.until(() => page.locator('.ch-msg', { hasText: 'ล่าสุด' }).count());
    const seen = () => page.evaluate(() => { const l = document.querySelector('.ch-list'), t = l.getBoundingClientRect().top; return [...l.querySelectorAll('.ch-msg')].find(e => e.getBoundingClientRect().top >= t)?.dataset.id; });
    await page.evaluate(() => { const l = document.querySelector('.ch-list'); l.scrollTop = Math.max(0, l.scrollHeight - l.clientHeight - 600); l.dispatchEvent(new Event('scroll')); }); await L.wait(200); const top0 = await seen();
    for (let i = 0; i < 3; i++) { L.friendSays('ch-gen', 'f1', 'ใหม่ ' + i); await L.until(() => page.locator('.ch-msg', { hasText: 'ใหม่ ' + i }).count()); }
    check('กำลังอ่านข้อความเก่า: ข้อความใหม่เข้ามา จอไม่ขยับ', await seen() === top0);
    await back(L);
  },
  async 'แชท: ส่งไปถูกที่ ไม่ซ้ำ ไม่หาย'(L) {
    const { page } = L;
    // สลับห้องแล้วเปิดแชททันทีตอนเน็ตช้า
    const sw = async id => { await page.locator('.rm-switch-open').click(); await page.locator(`.rsw-row[data-room="${id}"]`).click(); };
    await sw('room-b'); await L.until(() => page.locator('.rm-title h1').innerText().then(t => /ดนตรี/.test(t))); await L.wait(800); await sw(L.RID); await L.until(() => page.locator('.rm-title h1').innerText().then(t => /4\/2/.test(t))); await L.wait(800);
    L.net.delay = 1500; await sw('room-b'); await L.until(() => page.locator('.rm-title h1').innerText().then(t => /ดนตรี/.test(t))); await page.locator('#ch-open').click(); await page.locator('#chat.show #ch-in').waitFor({ timeout: 20000 });
    await page.locator('#ch-in').fill('ถึงชมรม'); await page.locator('#ch-send').click(); await L.until(() => L.chat.msgs.some(m => m.body === 'ถึงชมรม'));
    check('สลับห้องตอนเน็ตช้าแล้วเปิดแชททันที: ข้อความไปห้องที่เห็นอยู่', L.chat.msgs.find(m => m.body === 'ถึงชมรม')?.ch === 'chB-gen', L.chat.msgs.find(m => m.body === 'ถึงชมรม')?.ch);
    L.net.delay = 0; await L.wait(1800); check('แชทไม่ปิดเองหลังห้องโหลดเสร็จ', await page.locator('#chat.show').count() === 1);
    await back(L); await sw(L.RID); await page.locator('.rx-list article').first().waitFor();
    // แตะสองโพสต์ติดกัน
    L.net.slow = { room_chat_card: 900 }; await post(L, 'สอบย่อยไฟฟ้า').locator('.rx-txt').click(); await L.wait(250); await post(L, 'อ่านบทที่ 5').locator('.rx-txt').click(); await page.locator('#chat.show #ch-in').waitFor(); await L.wait(1100);
    const title = await page.locator('.chx-title').innerText(); await page.locator('#ch-in').fill('ใต้โพสต์ไหน'); await page.locator('#ch-send').click(); await L.until(() => L.chat.msgs.some(m => m.body === 'ใต้โพสต์ไหน'));
    const where = L.chat.chans.find(c => c.id === L.chat.msgs.find(m => m.body === 'ใต้โพสต์ไหน')?.ch)?.card; check('แตะสองโพสต์ติดกัน: คอมเมนต์อยู่ใต้โพสต์ที่เห็น', L.db.cards.find(c => c.id === where)?.title === title.trim(), `${where} · ${title}`); await back(L);
    // แตะโพสต์แล้วไปหน้าอื่น
    L.net.slow = { room_chat_card: 900 }; L.chat.chans = L.chat.chans.filter(c => c.card !== 'c3'); await post(L, 'สรุปบทที่ 4').locator('.rx-txt').click(); await page.locator('#nav a[data-r="home"]').dispatchEvent('click'); await L.until(() => page.evaluate(() => location.hash === '#/home')); await L.wait(1500);
    check('แตะโพสต์แล้วไปหน้าหลัก: แชทไม่เด้งทับ', await page.locator('#chat').count() === 0); await calm(L);
    // คำตอบหาย แล้วกดส่งใหม่
    await inChat(L); L.net.lose = 'room_chat_send'; await page.locator('#ch-in').fill('ถึงแล้วแต่ไม่รู้'); await page.locator('#ch-send').click(); await page.locator('.ch-pend.bad').waitFor(); await page.locator('.ch-msg', { hasText: 'ถึงแล้วแต่ไม่รู้' }).locator('.ch-text').click(); await L.until(() => page.locator('.ch-pend').count().then(c => !c));
    check('คำตอบหายระหว่างทางแล้วกดส่งใหม่: ไม่ได้ข้อความซ้ำ', L.chat.msgs.filter(m => m.body === 'ถึงแล้วแต่ไม่รู้').length === 1 && await page.locator('.ch-msg', { hasText: 'ถึงแล้วแต่ไม่รู้' }).count() === 1, L.chat.msgs.filter(m => m.body === 'ถึงแล้วแต่ไม่รู้').length);
    for (let i = 0; i < 2; i++) { await page.locator('#ch-in').fill('ซ้ำโดยตั้งใจ'); await page.locator('#ch-send').click(); await L.until(() => L.chat.msgs.filter(m => m.body === 'ซ้ำโดยตั้งใจ').length === i + 1); } check('ตั้งใจส่งคำเดิมสองครั้ง: ได้ทั้งสอง', L.chat.msgs.filter(m => m.body === 'ซ้ำโดยตั้งใจ').length === 2);
    // เซิร์ฟเวอร์ปฏิเสธ
    L.net.refuse = 'room_chat_send'; await page.locator('#ch-in').fill('โดนปฏิเสธ'); await page.locator('#ch-send').click(); await L.until(() => value(L).then(v => v === 'โดนปฏิเสธ')); check('ส่งแล้วถูกปฏิเสธ: ข้อความกลับมาอยู่ในช่อง', await value(L) === 'โดนปฏิเสธ', await value(L)); await page.locator('#ch-in').fill('');
    L.net.slow = { room_chat_send: 500 }; L.net.refuse = 'room_chat_send'; await page.locator('#ch-in').fill('ข้อความแรก'); await page.locator('#ch-send').click(); await page.locator('#ch-in').fill('ข้อสอง'); await L.until(() => page.locator('.ch-pend.bad').count()); check('ถูกปฏิเสธทั้งที่พิมพ์ข้อความใหม่แล้ว: ข้อความเดิมค้างให้ลองใหม่ ของใหม่อยู่ครบ', await value(L) === 'ข้อสอง' && await page.locator('.ch-msg', { hasText: 'ข้อความแรก' }).locator('.ch-pend.bad').count() === 1); L.net.slow = {}; await page.locator('.ch-msg', { hasText: 'ข้อความแรก' }).locator('.ch-text').click(); await L.until(() => L.chat.msgs.some(m => m.body === 'ข้อความแรก')); await page.locator('#ch-in').fill('');
    await L.offline(true); for (let i = 0; i < 2; i++) { await page.locator('#ch-in').fill('555'); await page.locator('#ch-send').click(); await L.until(() => page.locator('.ch-pend.bad').count().then(c => c === i + 1)); } await L.offline(false); await L.wait(300); for (let i = 1; i >= 0; i--) { await page.locator('.ch-msg', { has: page.locator('.ch-pend.bad') }).first().locator('.ch-text').click(); await L.until(() => page.locator('.ch-pend').count().then(c => c === i)); } check('ออฟไลน์ส่งคำเดียวกันสองครั้ง แล้วลองใหม่ทั้งคู่: ถึงทั้งสอง', L.chat.msgs.filter(m => m.body === '555').length === 2, L.chat.msgs.filter(m => m.body === '555').length);
    await page.locator('.ch-msg', { hasText: 'ใครทำแบบฝึกหัด' }).locator('.ch-text').click(); await page.getByRole('menuitem', { name: 'ตอบกลับ' }).or(page.getByRole('button', { name: 'ตอบกลับ' })).first().click(); await page.locator('#ch-in').fill('ตอบต้น'); await page.locator('.ch-msg', { hasText: 'ซ้ำโดยตั้งใจ' }).first().locator('.ch-text').click(); await page.getByRole('menuitem', { name: 'แก้ไข' }).or(page.getByRole('button', { name: 'แก้ไข' })).first().click(); await page.locator('.ch-bar button').click(); check('ตอบกลับค้างไว้ ไปแก้ข้อความอื่นแล้วยกเลิก: ยังเป็นการตอบกลับ', await value(L) === 'ตอบต้น' && /ต้น/.test(await page.locator('.ch-bar').innerText().catch(() => ''))); await page.locator('#ch-in').fill(''); await page.locator('.ch-bar button').click().catch(() => {});
    // แตะแถบแจ้งเตือนทับปุ่มกลับ
    await page.evaluate(async () => (await import('/src/ui/kit.js')).toast('แตะเพื่อซ่อน')); await page.locator('#toast.show').waitFor(); await L.wait(350); const tb = await page.locator('#toast .t-app').boundingBox(); await page.touchscreen.tap(tb.x + 12, tb.y + tb.height / 2); await L.wait(500); check('แตะแถบแจ้งเตือน: ซ่อนอย่างเดียว ไม่ไปโดนปุ่มกลับข้างใต้', await page.locator('#toast.show').count() === 0 && await page.locator('#chat.show').count() === 1);
    // แก้ช้าแล้วพิมพ์ใหม่
    await page.locator('.ch-msg', { hasText: 'ถึงแล้วแต่ไม่รู้' }).locator('.ch-text').click(); await page.getByRole('menuitem', { name: 'แก้ไข' }).or(page.getByRole('button', { name: 'แก้ไข' })).first().click(); await page.locator('#ch-in').fill('แก้แล้ว'); L.net.slow = { room_chat_edit: 900 }; await page.locator('#ch-send').click(); await page.locator('.ch-bar button').click(); await page.locator('#ch-in').fill('ของใหม่'); await L.until(() => L.chat.msgs.some(m => m.body === 'แก้แล้ว')); await L.wait(1000); check('กำลังบันทึกที่แก้ แล้วยกเลิกมาพิมพ์ใหม่: ของใหม่ไม่ถูกล้าง', await value(L) === 'ของใหม่', await value(L)); await page.locator('#ch-in').fill('');
    await back(L);
    // ชิปตอบเร็ว
    await post(L, 'แบบฝึกหัด 3.2').locator('.rx-txt').click(); await page.locator('#chat.show .ch-chips').waitFor(); await L.wait(400); const c0 = L.chat.msgs.length; await page.locator('.ch-chip', { hasText: 'ส่งวันไหน' }).dblclick(); await L.until(() => L.chat.msgs.length > c0); await L.wait(600); check('แตะปุ่มตอบเร็วสองที: ส่งครั้งเดียว', L.chat.msgs.length === c0 + 1, L.chat.msgs.length - c0); await back(L);
  },
  async 'ปุ่มย้อนกลับปิดชั้นบนสุด'(L) {
    const { page } = L;
    await inChat(L); await page.locator('#ch-bell').click(); await page.locator('.modal.show').waitFor(); await page.goBack(); await page.waitForFunction(() => !document.querySelector('.modal')); check('กล่องที่เปิดทับแชท: ย้อนกลับปิดกล่อง แชทยังอยู่', await page.locator('#chat.show').count() === 1); await back(L);
    await L.go('#/room/set'); await page.locator('#rs-leave').click(); await page.locator('.confirm').waitFor(); await page.goBack(); await page.waitForFunction(() => !document.querySelector('.confirm')); check('กล่องยืนยันออกจากห้อง: ย้อนกลับ = ยกเลิก หน้าไม่ถอย ยังอยู่ในห้อง', await page.evaluate(() => location.hash) === '#/room/set' && L.db.members.some(m => m.room === L.RID && m.user === L.ME) && !n(L, 'room_leave'));
    await page.goBack(); await L.until(() => page.evaluate(() => location.hash === '#/room')); check('แล้วย้อนอีกครั้งกลับหน้าห้อง (ไม่มีประวัติเกิน)', await page.evaluate(() => location.hash) === '#/room', await page.evaluate(() => location.hash));
    await page.locator('.rm-add').click(); await page.locator('#rm-add-detail').click().catch(() => {}); await L.wait(400); if (await page.locator('.modal.show').count()) await page.keyboard.press('Escape');
  },
  async 'สตอรี่'(L) {
    const { page } = L, ring = async id => { await page.locator(`.sy-ring[data-by="${id}"]`).click(); await page.locator('.sy-v').waitFor(); await page.waitForFunction(() => !document.querySelector('.sy-cube').getAnimations().length); }, who = () => page.locator('.sy-who b').last().innerText();
    const swipe = async (x1, x2, y = 380) => { await page.mouse.move(x1, y); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(x1 + (x2 - x1) * i / 8, y); await L.wait(16); } await page.mouse.up(); await L.wait(650); };
    await ring('f4'); check('นัดในสตอรี่: สถานที่ขึ้นครั้งเดียว', (await page.locator('.sy-due').innerText()).split('ห้องสมุด').length === 2, await page.locator('.sy-due').innerText()); await page.locator('.sy-rsvp .go').click(); await L.until(() => L.db.status.some(s => s.card === 'c7' && s.status === 'going')); check('กดไปแน่ในสตอรี่: ปุ่มขึ้นว่าเลือกแล้ว', await page.locator('.sy-rsvp .go').getAttribute('aria-pressed') === 'true'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-v'));
    await ring('f1'); await page.locator('.sy-ask').fill('ข้อ 7 ทำยังไง'); await page.locator('.sy-stage').click({ position: { x: 300, y: 300 } }); await page.locator('.sy-v').evaluate(e => e.focus()); await page.locator('.sy-v:not(.typing)').waitFor(); const at = await page.locator('.sy-count').innerText(); await page.keyboard.press('ArrowRight'); await L.wait(150); await page.keyboard.press('ArrowLeft'); await L.wait(150);
    check('พิมพ์ตอบค้างไว้แล้วไปชิ้นอื่น กลับมายังอยู่', await page.locator('.sy-ask').inputValue() === 'ข้อ 7 ทำยังไง' && await page.locator('.sy-count').innerText() === at, await page.locator('.sy-ask').inputValue());
    L.net.slow = { room_chat_send: 700 }; L.net.refuse = null; L.net.fail = /room_chat_send/; await page.locator('.sy-ask').focus(); await page.keyboard.press('Enter'); await page.locator('.sy-v').evaluate(e => e.focus()); await page.locator('.sy-v:not(.typing)').waitFor(); await page.keyboard.press('ArrowRight'); await L.wait(1500); await page.keyboard.press('ArrowLeft'); await L.wait(200); check('ส่งตอบไม่สำเร็จหลังเลื่อนไปแล้ว: ข้อความกลับมาให้ส่งใหม่', await page.locator('.sy-ask').inputValue() === 'ข้อ 7 ทำยังไง', await page.locator('.sy-ask').inputValue()); L.net.fail = null; await page.locator('.sy-ask').fill(''); await page.locator('.sy-v').evaluate(e => e.focus()); await page.locator('.sy-v:not(.typing)').waitFor();
    await page.locator('.sy-next').click(); await L.wait(150); const k0 = await page.locator('.sy-count').innerText(); await page.keyboard.press('ArrowLeft'); await L.wait(200); check('คลิกแล้วปุ่มลูกศรบนคีย์บอร์ดยังใช้ได้', await page.locator('.sy-count').innerText() !== k0, k0);
    // เพื่อนลบโพสต์
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-v')); await ring('f2'); L.net.slow = { room_card_set: 1200 }; await page.locator('.sy-done').click(); await swipe(60, 330); const w2 = await who(); check('กดส่งแล้วปัดไปคนอื่นระหว่างรอ: ปุ่มของคนนั้นกดได้', !/ต้น/.test(w2) && await page.locator('.sy-p').last().locator('.sy-done, .sy-rsvp button').first().isEnabled(), w2); await L.until(() => L.db.status.some(s => s.card === 'c4' && s.user === L.ME)); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-v'));
    await ring('f3'); L.db.cards = L.db.cards.filter(c => c.id !== 'c5'); L.push('cards', {}); check('เพื่อนลบโพสต์ระหว่างดู: ปุ่มส่ง/ตอบหายเอง', await L.until(() => page.locator('.sy-sent', { hasText: 'ไม่อยู่ในห้องแล้ว' }).count(), 9000)); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-v'));
    // นิ้วที่สอง
    await ring('f1'); const c = await L.ctx.newCDPSession(page), t = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    await t('touchStart', [[200, 400, 0]]); for (const x of [185, 165, 150]) { await t('touchMove', [[x, 400, 0]]); await L.wait(20); } await t('touchStart', [[150, 400, 0], [280, 430, 1]]); await t('touchMove', [[148, 400, 0], [285, 430, 1]]); await t('touchEnd', []); await L.wait(700); const tilt = await page.locator('.sy-p').evaluateAll(p => p.map(x => x.style.transform).filter(Boolean)); check('แตะนิ้วที่สองระหว่างปัด: จอไม่เอียงค้าง', tilt.length === 0 && await page.locator('.sy-p').count() === 1, tilt.join()); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-v'));
  },
  async 'โพสต์งานให้ห้อง'(L) {
    const { page } = L; await page.locator('.rm-add').click(); await page.locator('#rm-add-detail').click(); await page.locator('#rm-card-title').fill('ใบงานเน็ตหลุด'); await L.offline(true); await page.locator('#rm-card-go').click(); await L.until(async () => /ต่อเน็ต/.test(await L.toast())); await L.until(() => page.locator('#rm-card-go').isEnabled()); await L.offline(false);
    L.net.slow = { room_view: 600 }; await page.locator('#rm-card-title').press('Enter'); await L.wait(80); await page.locator('#rm-card-title').press('Enter'); await L.until(() => L.db.cards.some(c => c.title === 'ใบงานเน็ตหลุด')); await L.wait(1500); L.net.slow = {}; check('โพสต์ใหม่หลังเน็ตหลุด กด Enter สองที: ได้ใบเดียว', L.db.cards.filter(c => c.title === 'ใบงานเน็ตหลุด').length === 1, L.db.cards.filter(c => c.title === 'ใบงานเน็ตหลุด').length);
    await L.until(() => page.locator('.modal').count().then(c => !c)); await L.wait(400); await page.locator('.rm-add').click(); await page.locator('#rm-add-detail').click(); await page.locator('#rm-card-title').fill('คำตอบหาย'); L.net.lose = 'room_card_add'; await page.locator('#rm-card-go').click(); await L.until(() => page.locator('#rm-card-go').isEnabled()); await L.wait(300); await page.locator('#rm-card-go').click(); await page.locator('#rm-dup-confirm').waitFor(); check('คำตอบหายแล้วกดโพสต์อีก: บอกว่ามีแล้ว ไม่ซ้ำ', L.db.cards.filter(c => c.title === 'คำตอบหาย').length === 1); await page.locator('#rm-dup-confirm').click();
    const open2 = async () => { await L.until(() => page.locator('.modal').count().then(c => !c)); await L.wait(350); await page.locator('.rm-add').click(); await page.locator('#rm-add-detail').click(); await page.locator('#rm-card-title').waitFor(); };
    await open2(); await page.locator('#rm-card-title').fill('จะหายไหม'); await page.goBack(); await page.locator('.confirm').waitFor({ timeout: 3000 }).catch(() => {}); check('กล่องเพิ่มการ์ดมีของพิมพ์ค้าง: ย้อนกลับแล้วถามก่อน', await page.locator('.confirm').count() === 1 && await page.locator('#rm-card-title').inputValue() === 'จะหายไหม');
    await page.getByRole('button', { name: 'ทิ้ง' }).click(); await open2(); await page.locator('#rm-card-title').fill('ใบช้า'); L.net.slow = { room_card_add: 1500 }; await page.locator('#rm-card-go').click(); await L.wait(150); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'ทิ้ง' }).click(); await open2(); await page.locator('#rm-card-title').fill('ใบต่อไป'); await L.until(() => L.db.cards.some(c => c.title === 'ใบช้า')); await L.wait(900); L.net.slow = {}; check('การ์ดก่อนหน้าเพิ่มเสร็จช้า: ไม่ไปปิดกล่องใหม่ที่กำลังพิมพ์', await page.locator('#rm-card-title').count() === 1 && await page.locator('#rm-card-title').inputValue() === 'ใบต่อไป');
    L.net.slow = { room_card_add: 1200 }; await page.locator('#rm-card-go').click(); await L.until(() => page.locator('#rm-card-go').innerText().then(t => /กำลังเพิ่ม/.test(t))); await page.keyboard.press('Escape'); await page.locator('.confirm').waitFor(); await L.until(() => page.locator('.modal').count().then(c => !c)); await L.wait(500); L.net.slow = {};
    check('เพิ่มเสร็จระหว่างที่ถามว่าจะทิ้งไหม: กล่องถามปิดเอง ปุ่มย้อนกลับไม่ค้าง', await page.locator('.confirm').count() === 0 && await page.evaluate(() => !history.state?.modal && !history.state?.confirm), await page.evaluate(() => JSON.stringify(history.state)));
    await open2(); L.net.delay = 900; await page.locator('#rm-card-title').fill('ไม่เอาแล้ว'); await page.locator('#rm-card-go').click(); await L.wait(120); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'ทิ้ง' }).click(); await L.wait(4500); L.net.delay = 0; check('กดเพิ่มแล้วทิ้งทันทีตอนยังรอ: ไม่ถูกโพสต์', !L.db.cards.some(c => c.title === 'ไม่เอาแล้ว'));
  },
  async 'สร้างห้อง'(L) {
    const { page } = L; await page.locator('.rm-switch-open').click(); await page.locator('.rsw-add .primary').click(); await page.locator('#rm-name').fill('ห้องใหม่'); L.net.slow = { room_create: 500 }; const r0 = L.db.rooms.length;
    await page.locator('#rm-name').press('Enter'); await page.locator('#rm-name').press('Enter').catch(() => {}); await L.until(() => L.db.rooms.length > r0); await L.wait(900); check('กด Enter สองทีตอนสร้างห้อง: ได้ห้องเดียว', L.db.rooms.length === r0 + 1, L.db.rooms.length - r0);
  },
  async 'ห้อง: เลข ปุ่ม และการเชื่อมต่อ'(L) {
    const { page } = L, b = post(L, 'แบบฝึกหัด 3.2').locator('.rp-b.done'), t0 = (await b.innerText()).trim();
    await L.offline(true); for (let i = 0; i < 3; i++) { await b.click(); await L.wait(500); } check('แตะส่งแล้วตอนออฟไลน์หลายครั้ง: ตัวเลขไม่เพิ่มเอง', (await b.innerText()).trim() === t0 && await b.getAttribute('aria-pressed') !== 'true', `${t0} → ${await b.innerText()}`); await L.offline(false); await L.wait(800);
    await page.locator('[data-tab="tasks"]').click(); await page.locator('#rm-q').click(); await page.keyboard.type('โม', { delay: 40 }); await L.wait(300); L.push('cards', {}); await L.wait(150); await page.keyboard.type('ล', { delay: 40 }); await L.wait(500); check('ห้องโหลดใหม่ระหว่างพิมพ์ค้นหา: คำไม่ขาด', await page.locator('#rm-q').inputValue() === 'โมล', await page.locator('#rm-q').inputValue()); await page.locator('#rm-q').fill(''); await page.locator('[data-tab="feed"]').click();
    // ห้องโหลดรอบใหม่ระหว่างที่กล่องถามค้างอยู่ / คำตอบเก่ามาถึงหลังการแก้
    const views = () => L.calls.filter(c => c[0] === 'room_view').length, reload = async () => { const k = views(); L.push('cards', {}); await L.until(() => views() > k); };
    await L.go('#/room'); await page.locator('.rm-set').click(); await page.locator('#rs-code').waitFor(); await L.wait(300); await page.click('#rs-code'); await page.locator('.cbox').waitFor(); await reload(); await L.wait(500); await page.locator('.cbox .btn', { hasText: 'เปลี่ยนรหัส' }).click(); await page.locator('.qr-code').waitFor(); await L.wait(900);
    const qr = await page.evaluate(() => [...document.querySelectorAll('.qr-code span')].map(e => e.textContent).join('')); check('เปลี่ยนรหัสเชิญตอนห้องเพิ่งโหลดใหม่: คิวอาร์โชว์รหัสใหม่ ไม่ใช่รหัสที่ใช้ไม่ได้แล้ว', qr === L.db.rooms[0].code && qr === 'NEW7CD', `${qr} · จริง ${L.db.rooms[0].code}`); await page.keyboard.press('Escape'); await L.wait(400);
    L.net.late = { room_view: 1500 }; await reload(); await page.click('#rs-snooze'); await L.wait(2200); L.net.late = null; await L.wait(1800); check('พักห้องตอนคำตอบเก่ากำลังมา: สวิตช์ไม่เด้งกลับ', await page.locator('#rs-snooze').getAttribute('aria-checked') === 'true'); await page.click('#rs-snooze'); await L.go('#/room');
    await inChat(L); L.dropSocket(); L.say('ch-gen', 'f2', 'ส่งตอนสายหลุด'); check('ช่องสดหลุดแล้วต่อใหม่: ข้อความที่ส่งระหว่างนั้นขึ้นเอง', await L.until(() => page.locator('.ch-msg', { hasText: 'ส่งตอนสายหลุด' }).count(), 9000));
    L.db.members = L.db.members.filter(m => m.user !== L.ME); L.push('cards', {}); check('โดนเอาออกจากทุกห้องตอนอยู่ในแชท: แชทปิดพร้อมบอกเหตุผล', await L.until(async () => !await page.locator('#chat').count() && /ไม่ได้อยู่ในห้องนี้แล้ว/.test(await L.toast()), 9000), await L.toast());
  },
};
(async () => {
  for (const [name, run] of Object.entries(GROUPS)) {
    if (want && !name.includes(want)) continue;
    console.log('\n' + name); const L = await open({ start: '#/room' }); L.page.setDefaultTimeout(15000);
    try { await L.page.locator('.rx-list article').first().waitFor(); await run(L); } catch (e) { check(name + ': ทำจนจบ', false, e.message.split('\n').slice(0, 4).join(' ')); await L.shot(require('path').join(require('os').tmpdir(), 'stability-room.png')).catch(() => {}); }
    check('ไม่มี error', L.problems().length === 0, L.problems().slice(0, 3).join(' | ')); await L.close();
  }
  const bad = results.filter(x => !x).length; console.log(`\nรวม ${results.length - bad}/${results.length} ผ่าน`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('Error:', e); process.exit(2); });
