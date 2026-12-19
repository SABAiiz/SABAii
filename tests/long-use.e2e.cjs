// ใช้ไปนาน ๆ แล้วยังดีอยู่ไหม: ทำทุกอย่างวนซ้ำหลายรอบในหน้าเดิมไม่รีโหลด + เปิดค้างไว้หลายชั่วโมง (เร่งเวลา)
//   ดู: หน่วยความจำ · ชิ้นส่วนหน้าเว็บ · ตัวฟังเหตุการณ์ · รูปที่ค้างในเครื่อง ต้องไม่โตตามจำนวนรอบ · ไม่ช้าลง · ไม่มีกล่องค้าง · ไม่มี error
//   ห้ามใช้ page.waitForSelector ในไฟล์นี้: มันคืนตัวชี้ที่จับ element ไว้ไม่ปล่อย ทำให้ดูเหมือนแอปรั่ว (ใช้ locator().waitFor())
//   node tests/long-use.e2e.cjs [จำนวนรอบ]
const { open } = require('./lab.cjs');
const ROUNDS = +process.argv[2] || 24, WARM = 4, results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };

/** หนึ่งรอบ = ใช้แอปหนึ่งคาบ: จดงาน ติ๊ก ลบ ดูรูป ห้อง สตอรี่ แชท โปรไฟล์ ตั้งค่า สมุด สลับธีม */
async function round(L, i) {
  const { page } = L, leftover = [];
  const clean = async where => { const n = await page.evaluate(() => [...document.querySelectorAll('.modal, .viewer, .confirm, .sy-v, #chat.show, .pmenu')].map(e => e.className || e.id)); if (n.length) leftover.push(where + ': ' + n.join(',')); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { throw new Error(`รอบ ${i} · ${name}: ${e.message.split('\n').slice(0, 6).join(' ')}`); } };
  await step('จดงาน', async () => { await L.go('#/add/text'); await page.locator('#add-text').fill('งานรอบที่ ' + i + ' ส่งพรุ่งนี้'); await page.waitForTimeout(150); await page.click('#add-save'); await page.waitForFunction(() => !document.querySelector('.modal')); });
  await step('แนบรูปแล้วดูเต็มจอ', async () => { await page.evaluate(async () => { const s = window.__sabaii, t = s.state.tasks.filter(x => !x.deleted_at).at(-1), b = await (await fetch('/assets/landing/note-photo.jpg')).blob(); const a = await s.addAttachment(t.id, { kind: 'image', blob: b, size: b.size, mime_type: b.type }); const [m, sh] = await Promise.all([import('/src/features/add.js'), import('/src/features/shared.js')]); m.viewPhoto(sh.urlOf(a), undefined, { actions: m.photoActions(a) }); }); await page.locator('.viewer img').first().waitFor(); await page.locator('.viewer .fab').click(); await page.waitForFunction(() => !document.querySelector('.viewer')); });
  await step('เขียนโน้ต', async () => { await page.evaluate(async () => { const t = window.__sabaii.state.tasks.filter(x => !x.deleted_at).at(-1); (await import('/src/features/noteedit.js')).openNoteEditor(t.id, null); }); await page.locator('#ned textarea').last().click(); await page.keyboard.type('จดรอบ ' + i); await page.keyboard.press('Enter'); await page.keyboard.type('บรรทัดสอง'); await page.locator('#ned .ned-done').click(); await page.waitForFunction(() => !document.getElementById('ned')); const t = await page.evaluate(() => window.__sabaii.state.attachments.filter(a => a.kind === 'text').at(-1)?.text); if (t !== `จดรอบ ${i}\nบรรทัดสอง`) throw new Error('โน้ตที่เก็บไม่ตรงกับที่พิมพ์: ' + JSON.stringify(t)); });
  await step('ติ๊กเสร็จแล้วลบ', async () => { await page.evaluate(async () => { const s = window.__sabaii, t = s.state.tasks.filter(x => !x.deleted_at).at(-1); await s.patchTask(t.id, { status: 'done' }); await s.removeTask(t.id); await s.purgeTask(t.id); }); });
  await step('คลัง', async () => { await L.go('#/tasks'); await clean('คลัง'); });
  await step('สตอรี่', async () => { await L.go('#/room'); await page.locator('.sy-ring[data-by="f1"]').click(); await page.locator('.sy-v').first().waitFor(); await page.waitForTimeout(350); await page.locator('.sy-next').first().click(); await page.waitForTimeout(450); if (await page.locator('.sy-v').count()) await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.sy-v')); await clean('สตอรี่'); });
  await step('แชท', async () => { await L.go('#/room/' + L.RID + '/chat'); await page.locator('#chat.show #ch-in').first().waitFor(); await page.fill('#ch-in', 'ข้อความรอบ ' + i); await page.click('#ch-send'); await page.waitForFunction(t => [...document.querySelectorAll('.ch-msg')].at(-1)?.textContent.includes(t), 'ข้อความรอบ ' + i); L.friendSays('ch-gen', 'f2', 'ตอบรอบ ' + i); await page.waitForFunction(t => [...document.querySelectorAll('.ch-msg')].at(-1)?.textContent.includes(t), 'ตอบรอบ ' + i); await page.keyboard.press('Escape'); await page.goBack().catch(() => {}); await page.waitForTimeout(250); });
  for (const h of ['#/profile/f1', '#/me', '#/me/set', '#/notebook', '#/home']) await step(h, async () => { await L.go(h); await clean(h); });
  return leftover;
}

module.exports = { round };
if (require.main === module) (async () => {
  let L = await open(); L.page.setDefaultTimeout(30000); const ms = [], left = []; // เครื่องที่งานแน่นก็ยังต้องผ่าน
  let base;
  for (let i = 1; i <= WARM + ROUNDS; i++) { if (i === WARM + 1) base = await L.settled(); const t = Date.now(); left.push(...await round(L, i)); ms.push(Date.now() - t); if (process.env.SOAK_TRACE && i % 4 === 0) console.log(i, JSON.stringify(await L.memory()), ms.at(-1) + 'ms'); }
  const end = await L.settled(), per = k => (end[k] - base[k]) / ROUNDS, mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const early = mid(ms.slice(WARM, WARM + 6)), late = mid(ms.slice(-6));
  check(`ใช้ซ้ำ ${ROUNDS} รอบ: ชิ้นส่วนหน้าเว็บไม่ค้าง`, per('nodes') < 25, `${base.nodes} → ${end.nodes} (รอบละ ${per('nodes').toFixed(1)})`);
  check('ตัวฟังเหตุการณ์ไม่ค้าง', per('listeners') < 4, `${base.listeners} → ${end.listeners} (รอบละ ${per('listeners').toFixed(1)})`);
  check('รูปที่สร้างไว้ในเครื่องถูกคืน', per('blobs') < .25, `${base.blobs} → ${end.blobs}`);
  check('หน่วยความจำไม่โตตามรอบ', per('heap') < .15, `${base.heap} → ${end.heap} MB`);
  check('ไม่ช้าลงเมื่อใช้ไปนาน ๆ', late < early * 1.35 + 150, `รอบแรก ๆ ${early} ms · รอบท้าย ๆ ${late} ms`);
  check('ไม่มีกล่องหรือหน้าทับค้าง', left.length === 0, [...new Set(left)].slice(0, 4).join(' | '));
  check('ไม่มี error ระหว่างใช้', L.problems().length === 0, L.problems().slice(0, 4).join(' | '));
  await L.close();

  // เปิดค้างไว้ในห้อง 6 ชั่วโมง เพื่อนพิมพ์มาเรื่อย ๆ
  L = await open({ clock: true, start: '#/room' }); await L.page.locator('.sy-ring').first().waitFor();
  const b0 = await L.settled(), c0 = L.calls.length;
  for (let h = 0; h < 12; h++) { await L.page.clock.fastForward('30:00'); L.friendSays('ch-gen', 'f2', 'ครึ่งชั่วโมงที่ ' + h); await L.page.waitForTimeout(250); }
  const b1 = await L.settled();
  check('เปิดค้าง 6 ชั่วโมง: หน้ายังอยู่ กดได้ ไม่มี error', await L.page.locator('.sy-ring').count() > 2 && L.problems().length === 0, L.problems().slice(0, 3).join(' | '));
  check('เปิดค้าง 6 ชั่วโมง: ไม่มีของสะสม', b1.nodes - b0.nodes < 120 && b1.listeners - b0.listeners < 30, `${b0.nodes} → ${b1.nodes} · ฟัง ${b0.listeners} → ${b1.listeners} · ถามหลังบ้าน ${L.calls.length - c0} ครั้ง`);
  await L.go('#/home'); check('แล้วยังใช้ต่อได้', await L.page.locator('.tiles').isVisible());
  await L.close();
  const fail = results.filter(x => !x).length; console.log(`\nรวม ${results.length - fail}/${results.length} ผ่าน`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Error:', e.message); process.exit(2); });
