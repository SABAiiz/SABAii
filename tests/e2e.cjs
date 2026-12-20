// ทดสอบแอปจริงในเบราว์เซอร์ (Playwright/Chromium) — ไม่ต้องเปิดเซิร์ฟเวอร์ (ส่งไฟล์จากโฟลเดอร์ให้เบราว์เซอร์ตรง ๆ)
//   node tests/e2e.cjs [โฟลเดอร์เก็บภาพ]
//   ถ้าอยากทดสอบผ่านเซิร์ฟเวอร์จริง (รวม service worker): SABAII_URL=http://localhost:8765/ node tests/e2e.cjs
// ครอบคลุมสเปกข้อ 15: A เพิ่มงาน · B หลายงาน · C ไมค์ไม่ได้ · D ออฟไลน์/เปิดใหม่ · E ปฏิทิน · G หลายขนาดจอ · H กันข้อความหาย
// + โครงใหม่ 0.4: ชั้นโน้ตหน้างาน · แผ่นล่าง 3 ระดับ · เมนูล่างหลบเอง · การ์ดวิชา · หน้าวิชา · ปักหมุด · ลบ/กู้คืน · งานตัวอย่าง
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const REAL = process.env.SABAII_URL;
const BASE = REAL || 'http://sabaii.test/';
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.task': 'application/octet-stream', '.webmanifest': 'application/manifest+json' };
const SHOTS = process.argv[2] || null;
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${extra ? '  — ' + extra : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = require('./fake-login.cjs').autoSignIn(await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--disable-features=MediaFoundationD3D11VideoCapture'] })); // กล้องปลอม (ภาพทดสอบ ไม่มีมือ) สำหรับโหมดโบกมือ
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: REAL ? 'allow' : 'block' });
  await ctx.clock.setFixedTime(new Date('2026-11-16T09:40:00Z')); // จ. 16 พ.ย. 69 16:40 เวลาไทย — ตรึงวัน ผลจะไม่เปลี่ยนตามวันที่รัน
  if (!REAL) await ctx.route('http://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (/[\\/]$/.test(f)) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/home');
  await page.waitForSelector('.tiles');
  await page.waitForSelector('#ob-skip').catch(() => {}); // แบบสอบถามเปิดหลังซิงก์รอบแรกเสร็จ (เครื่องช้า = ช้า) → รอจนขึ้นจริง ไม่นับเวลา
  // 0.5: ครั้งแรกมีแบบสอบถามก่อนเข้าแอป — ข้ามได้ (เทสต์ส่วนใหญ่ใช้ค่าตั้งต้น · ทดสอบแบบสอบถามเต็มท้ายไฟล์)
  check('0.5 ครั้งแรก: มีแบบสอบถามก่อนเข้าแอป + ปุ่มข้าม', await page.locator('#onboard').isVisible() && await page.locator('#ob-skip').isVisible());
  await page.locator('#ob-skip').click(); await page.waitForSelector('#onboard', { state: 'detached' });
  check('0.5 ข้ามแล้ว: เข้าแอปได้ · ธีมโน้ต "เรียบ"', (await page.locator('#onboard').count()) === 0 && await page.evaluate(() => window.__sabaii.state.prefs.onboarded === true && document.body.classList.contains('nt-clean')));
  const shot = async n => { if (!SHOTS) return; await page.evaluate(() => document.getElementById('toast')?.classList.remove('show')); await wait(300); await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  // ขึ้นหน้าหลักแล้วรอแผ่นหยุดไหลจริง (นิ่ง 4 เฟรม) — แตะตอนแผ่นยังเคลื่อน Playwright จะเลื่อนหน้าหาปุ่มเอง แล้วเมนูล่างหลบเพราะนึกว่าผู้ใช้เลื่อนลง
  const goHome = async () => { await page.evaluate(() => { window.__still = [null, 0]; window.__ui.setSnap(2); }); await page.waitForFunction(() => { const y = document.getElementById('sheet').getBoundingClientRect().top, w = window.__still; w[1] = y === w[0] ? w[1] + 1 : 0; w[0] = y; return w[1] >= 4 && y < innerHeight / 2; }, null, { polling: 'raf' }); };
  const tasks = () => page.evaluate(() => window.__sabaii.state.tasks.filter(t => !t.deleted_at));
  const ui = () => page.evaluate(() => window.__ui.homeState());
  const typeAdd = async text => { await page.locator('.tile', { hasText: 'พิมพ์' }).click(); await page.fill('#add-text', text); };
  const pressed = () => page.locator('.qchip[aria-pressed="true"]').allTextContents();

  // หน้าแรกว่าง
  check('หน้าแรกว่าง: "วันนี้ยังไม่มีงานที่ต้องทำ" + ปุ่มเพิ่ม', await page.getByText('วันนี้ยังไม่มีงานที่ต้องทำ').isVisible() && await page.getByRole('button', { name: '+ เพิ่มงานใหม่' }).isVisible());
  check('ปุ่มเพิ่มงานครบ 4 แบบตามภาพวาด', (await page.locator('.tile b').allTextContents()).join(',') === 'พูด,แนบรูป,พิมพ์,ถ่ายรูป');
  await shot('01-home-empty');

  // A: พิมพ์งานเดียว
  await typeAdd('คณิตทำแบบฝึกหัดหน้า 20 ส่งวันศุกร์');
  const pA = await pressed();
  check('A ไม่มีหน้าตรวจสอบแยก: พิมพ์แล้วเห็นผลทันที · ชิปวิชา "คณิตศาสตร์" + วันศุกร์ถูกเลือกให้', pA.includes('คณิตศาสตร์') && pA.some(x => /ศ\. 20/.test(x)), pA.join(','));
  const dueA = await page.locator('.qrow small').textContent();
  check('A ไม่ระบุเวลา → ไม่เดาเวลาให้', dueA === 'ส่งศุกร์', dueA);
  await shot('02-quick-add');
  await page.locator('#add-save').click();
  await wait(400);
  check('A งานโผล่ในหน้าแรก', (await page.locator('.pane-home .trow').count()) === 1);

  // B: หลายงาน + กดบันทึกรัว ๆ ต้องไม่ได้งานซ้ำ
  await typeAdd('ไทย ทำใบงานบทที่ 2 ส่งพรุ่งนี้\nอังกฤษ ท่องศัพท์วันศุกร์\nวิทย์ ทำรายงานส่งสัปดาห์หน้า');
  check('B แยกได้ 3 งาน', (await page.locator('.qrow').count()) === 3);
  const save3 = page.getByRole('button', { name: 'บันทึก 3 งาน' });
  await save3.click(); await save3.click({ force: true }).catch(() => {});
  await wait(500);
  check('B บันทึกครบ ไม่ซ้ำ (รวม 4 งาน)', (await tasks()).length === 4);
  const rows = await page.locator('.pane-home .trow b').allTextContents();
  check('งานแนะนำเรียงตามกำหนดส่ง (ไทยพรุ่งนี้มาก่อน)', /ใบงานบทที่ 2/.test(rows[0]), rows.join(' | '));
  await shot('03-home-list');

  // แตะชิปแทนกรอก: "พน." = พรุ่งนี้ · แตะวิชาอื่น → เปลี่ยน
  await typeAdd('คณิต ใบงาน 7 ส่งพน.');
  check('"ส่งพน." → ชิปพรุ่งนี้ถูกเลือก · ชื่องาน "ใบงาน 7"', (await pressed()).includes('พรุ่งนี้') && (await page.locator('.qrow b').textContent()) === 'ใบงาน 7');
  await page.locator('.qchip', { hasText: /^ไทย$/ }).click();
  check('แตะชิปวิชาไทย → เปลี่ยนวิชา', (await pressed()).includes('ไทย'));
  await shot('02b-quick-add');
  // 0.53.72 "วันอื่น" = ปฏิทินของแอปเอง (แทนช่องวันที่ของเครื่อง): เปิดมายังไม่เปลี่ยนวัน · เลื่อนเดือนไปกลับได้ไม่ปิด · วันที่ผ่านแล้วกดไม่ได้ → แตะวันแล้วปิดเอง ได้วันนั้น
  await page.click('.qpick'); await page.waitForSelector('.pk.show .pk-grid');
  const pkMonth = () => page.locator('.pk-month').textContent(), mon0 = await pkMonth(), pastOff = await page.locator('.pk-day[aria-label^="15 พฤศจิกายน 2569"]').isDisabled();
  await page.click('.pk-nav[aria-label="เดือนถัดไป"]'); const mon1 = await pkMonth(); await page.click('.pk-nav[aria-label="เดือนก่อน"]');
  const stillOpen = mon0 === 'พฤศจิกายน 2569' && mon1 === 'ธันวาคม 2569' && (await pkMonth()) === mon0 && pastOff && (await pressed()).includes('พรุ่งนี้');
  await page.click('.pk-day[aria-label^="30 พฤศจิกายน 2569"]'); await page.waitForSelector('.pk', { state: 'detached' });
  check('0.53.72 ปฏิทินวันอื่น: เลื่อนเดือนระหว่างเปิดไม่ปิดปฏิทิน · แตะวันแล้วปิดเอง ได้วันสัปดาห์หน้า', stillOpen && (await pressed()).some(x => /30/.test(x)) && !(await pressed()).includes('พรุ่งนี้'), `${mon0} → ${mon1} · ${(await pressed()).join(',')}`);
  await page.locator('.qchip', { hasText: /^พรุ่งนี้$/ }).click();
  await page.locator('#add-save').click(); await wait(400);
  const q7 = (await tasks()).find(t => t.title === 'ใบงาน 7');
  check('บันทึกด้วยปุ่มเดียว · วิชา/วันตามชิป', !!q7 && q7.due_date === '2026-11-17' && (await page.evaluate(id => window.__sabaii.state.subjects.find(s => s.id === id)?.name, q7.subject_id)) === 'ภาษาไทย');
  await page.evaluate(id => window.__sabaii.purgeTask(id), q7.id); await wait(200);

  // H: พิมพ์ค้างแล้วกดย้อนกลับ ต้องถามก่อนทิ้ง
  await page.locator('.tile', { hasText: 'พิมพ์' }).click();
  await page.fill('#add-text', 'ข้อความที่ยังไม่บันทึก');
  await page.goBack(); await wait(250);
  check('H กดย้อนกลับตอนพิมพ์ค้าง → ถามก่อนทิ้ง', await page.getByText('ทิ้งข้อความที่พิมพ์ไว้?').isVisible());
  await page.getByRole('button', { name: 'กลับไปแก้ต่อ' }).click(); await page.waitForSelector('.confirm', { state: 'detached' });
  check('H เลือกแก้ต่อ → ข้อความยังอยู่', (await page.inputValue('#add-text')) === 'ข้อความที่ยังไม่บันทึก');
  await page.locator('.modal').getByRole('button', { name: 'ปิด' }).click();
  await page.getByRole('button', { name: 'ทิ้ง', exact: true }).click();
  await wait(400);
  check('H ยืนยันทิ้ง → กล่องปิด', (await page.locator('.modal').count()) === 0);

  // ถ่ายรูป → งานใหม่ที่มีรูปเป็นโน้ตแรก
  const jpg = await page.screenshot({ type: 'jpeg', quality: 60, clip: { x: 0, y: 0, width: 300, height: 400 } });
  await page.locator('.tile', { hasText: 'ถ่ายรูป' }).click(); await page.waitForSelector('#cam');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#cam-album')]);
  await fc.setFiles({ name: 'board.jpg', mimeType: 'image/jpeg', buffer: jpg });
  await page.waitForSelector('.modal .preview');
  await page.fill('#add-text', 'ฟิสิกส์ แบบฝึกหัด 4.1 ข้อ 1-15 ส่งศุกร์ 8.00');
  check('ถ่ายรูป: แยกวิชา + เวลา 08:00 ที่พิมพ์มา', (await pressed()).includes('ฟิสิกส์') && /08:00/.test(await page.locator('.qrow small').textContent()));
  await page.locator('#add-save').click(); await wait(500);
  const phy = (await tasks()).find(t => /4\.1/.test(t.title));
  { const u = await ui(); check('0.22.8 งานที่เพิ่งจด (มีรูป) = ชั้นแรกของหน้าแรกทันที + ป้าย "ใหม่" · งานเดิมไม่หลุด', u.pages[0] === phy.id && u.cur === 0 && u.pages.length === Math.min(4, (await tasks()).length) && await page.locator('.pane-home .trow').first().locator('.tag.new').isVisible(), JSON.stringify(u.pages)); }
  check('ถ่ายรูป: รูปเก็บเป็นโน้ตของงาน', (await page.evaluate(id => window.__sabaii.attachmentsOf(id).filter(a => a.kind === 'image' && a.blob).length, phy.id)) === 1);

  // ดึงแผ่นลง → โหมดโน้ต
  const g = await page.locator('.grab').boundingBox();
  await page.mouse.move(195, g.y + 6); await page.mouse.down(); await page.mouse.move(195, 780, { steps: 12 }); await page.mouse.up();
  await wait(600);
  let st = await ui();
  check('ดึงแผ่นลง → โหมดโน้ต', st.noteMode && st.snapIdx === 0);
  // 0.42 ดึงลง = หน้างานทีละงานเหมือนเดิม · ปุ่มที่ 2 "คลัง" = คลังโน้ตแบบบอร์ด (เจ้าของ: "ให้เป็นปุ่มที่2ของหน้าโน้ตแบบเป็นคลัง")
  check('0.42 ดึงลง = หน้างาน (ไม่ใช่คลัง) · มีปุ่มคลังข้างปุ่มย้อนกลับ', !st.wall && await page.locator('.pane-note .fstart').isVisible() && await page.locator('#note-lib').isVisible());
  await shot('04a-detail');
  await page.click('#note-lib'); await wait(600); st = await ui();
  check('0.42 กดคลัง → คลังโน้ต 2 คอลัมน์ · โน้ตใหม่สุด (รูปฟิสิกส์) อยู่บนซ้าย · ปุ่มคลังหลบ', st.wall && await page.locator('#wall .wall-col').count() === 2
    && await page.locator('#wall .wall-col').first().locator('.pin').first().getAttribute('data-id') === phy.id && !(await page.locator('#note-lib').isVisible()) && await page.locator('#wall .lb-all', { hasText: 'คลังโน้ต' }).count() > 0);
  await shot('04a-wall');
  await page.fill('#lb-q', 'ไม่มีคำนี้แน่ๆ'); await wait(200);
  check('0.42 คลัง: ค้นหาไม่เจอ = บอกว่าไม่เจอ · ล้างคำค้นแล้วโน้ตกลับมา', await page.locator('#wall .lb-none').isVisible() && await page.locator('#wall .pin').count() === 0
    && await page.click('#wall .lb-x').then(() => wait(200)).then(() => page.locator('#wall .pin').count()) > 0);
  check('0.42 คลังเป็นหน้าแยก: ซ่อนแผ่นล่าง · มีแถบปุ่มลอย (กลับ · ค้นหา · ถ่ายโน้ต)', await page.locator('.lb-dock button').count() === 3 && !(await page.locator('#sheet').isVisible()));
  await page.locator(`#wall .pin[data-id="${phy.id}"]`).first().click(); await wait(700);
  st = await ui();
  check('0.42 แตะโน้ตในคลัง → หน้างานนั้น (รูปใหญ่ + แผ่นงาน)', !st.wall && st.pages[st.cur] === phy.id && await page.locator('.pane-note .fstart').isVisible());
  check('โหมดโน้ต: เมนูล่างหลบ + ปุ่ม "เริ่มทำ" · โครงเดียวกันตั้งแต่ก่อนเริ่ม (หน้าปก + กล่องโน้ต)', (await page.locator('#nav.away').count()) === 1 && await page.locator('.pane-note .fstart').isVisible() && await page.locator('.pane-note .fpane.is-todo .fpaper').isVisible());
  await page.locator('.pane-note .fstart').click(); await wait(300);
  check('"ทำเลย" = เริ่มทำ (จับเวลา) ไม่ติ๊กเสร็จ', (await tasks()).filter(t => t.status === 'done').length === 0 && (await tasks()).filter(t => t.status === 'doing').length === 1 && await page.locator('.pane-note .timer').isVisible());
  check('0.71 เครื่องมือโน้ตมีชื่อใต้ไอคอน (เขียน · รูป · เสียง · สมุด) · หัวกล่อง "โน้ต"', (await page.locator('.pane-note .ftool small').allInnerTexts()).join() === 'เขียน,รูป,เสียง,สมุด' && (await page.locator('.pane-note .fpaper header > span').first().innerText()).trim() === 'โน้ต');
  await page.getByRole('button', { name: 'เพิ่มโน้ตเขียน' }).click();
  // 0.57 หน้าโน้ตเต็มจอ: พิมพ์แล้วบันทึกเอง · Enter + "รายการ" = ช่องติ๊ก · เสร็จ = ปิด
  await page.waitForSelector('#ned.in');
  await page.keyboard.type('ครูบอกทำแค่ข้อคี่'); await page.keyboard.press('Enter');
  await page.locator('.ned-tool', { hasText: 'รายการ' }).click(); await page.keyboard.type('ข้อ 1');
  await page.locator('.ned-done').click(); await wait(500);
  check('0.57 หน้าโน้ตเต็มจอ: บันทึกเอง + บรรทัดติ๊ก', (await page.evaluate(() => window.__sabaii.state.attachments.filter(a => a.kind === 'text').map(a => a.text))).includes('ครูบอกทำแค่ข้อคี่\n☐ ข้อ 1') && (await page.locator('#ned').count()) === 0);
  await page.evaluate(() => document.querySelector('.pane-note .fck-b')?.click()); await wait(400);
  check('0.57 ติ๊กจากแผ่นล่างได้เลย', (await page.evaluate(() => window.__sabaii.state.attachments.filter(a => a.kind === 'text').map(a => a.text))).includes('ครูบอกทำแค่ข้อคี่\n☑ ข้อ 1'));
  check('จดโน้ต → ขึ้นในชั้นโน้ต', await page.locator('.npage').first().locator('.nitem.sticky', { hasText: 'ครูบอกทำแค่ข้อคี่' }).isVisible());
  await shot('04-notes');
  // 0.17 โหมดลงมือทำ: ปก = รูปโน้ต บนพื้นสีจากรูป · เส้นเวลา · พัก/ทำต่อ · ทำเสร็จแล้ว · กระดาษโน้ต
  check('0.17 กำลังทำ: ทั้งจอเปลี่ยน (เส้นเวลา + ปุ่มพัก + ปุ่มทำเสร็จ + กระดาษโน้ต)', await page.evaluate(() => document.body.classList.contains('focus-on')) && await page.locator('.pane-note .fprog').isVisible() && await page.locator('.pane-note .fplay[aria-label="พัก"]').isVisible() && await page.locator('.pane-note .ffinish').isVisible() && await page.locator('.pane-note .fpaper').isVisible());
  await page.locator('.pane-note .fplay').click(); await wait(300);
  const pausedAt = await page.locator('.pane-note .ftimes span').first().textContent();
  await wait(1300);
  check('0.17 พัก: เวลาหยุด · ป้ายพักอยู่ · ปุ่มทำต่อ', (await page.locator('.pane-note .ftimes span').first().textContent()) === pausedAt && (await tasks()).some(t => t.paused_at) && await page.locator('.pane-note .fstate.paused').isVisible() && await page.locator('.pane-note .fplay[aria-label="ทำต่อ"]').isVisible());
  await page.locator('.pane-note .fplay').click(); await wait(300);
  check('0.17 ทำต่อ: ป้ายกลับเป็นกำลังทำ · จดเวลาพักไว้หักออก', await page.locator('.pane-note .fstate:not(.paused)').isVisible() && (await tasks()).some(t => t.status === 'doing' && !t.paused_at && Number.isFinite(t.paused_ms)));
  await page.locator('.pane-note .ffinish', { hasText: 'ทำเสร็จแล้ว' }).click(); await wait(400); // 0.53.68 ชื่อปุ่มซ้ำกับปุ่มติ๊กบนการ์ด (6 ปุ่ม) → เจาะที่หน้าโน้ต
  check('0.17 ทำเสร็จ: ตราปั๊มบนโน้ต + ป้ายเสร็จแล้ว + ปุ่มงานถัดไป · อยู่หน้างานเดิม', await page.locator('.npage .nstamp').isVisible() && await page.locator('.pane-note .fstate.ok').isVisible() && await page.locator('.pane-note .fnextbtn').isVisible() && (await ui()).cur === 0);
  check('ทำเสร็จแล้ว → เสร็จ + มีปุ่มเลิกทำ', (await tasks()).filter(t => t.status === 'done').length === 1 && await page.locator('#toast button', { hasText: 'เลิกทำ' }).isVisible());
  await page.locator('#toast button', { hasText: 'เลิกทำ' }).click(); await wait(300);
  check('เลิกทำ → กลับมาเป็นกำลังทำ', (await tasks()).filter(t => t.status === 'done').length === 0);
  // ปัดไปงานถัดไป
  { const u = await ui(), ts = await tasks(); check('เลิกทำ → ยังอยู่ที่งานเดิม (ไม่เด้งไปงานอื่น)', u.cur === 0 && ts.find(t => t.id === u.pages[0])?.status === 'doing'); }
  await page.keyboard.press('ArrowDown'); await wait(900);
  st = await ui();
  check('ปัดขึ้น → งานที่ 2 · แผ่นล่างเปลี่ยนตาม', st.cur === 1 && (await page.locator('.pane-note h2').textContent()) !== '', await page.locator('.pane-note h2').textContent());
  // ย้อนกลับของเครื่อง = ออกจากโหมดโน้ต
  await page.goBack(); await wait(500);
  check('0.42 ย้อนกลับจากหน้างานที่เปิดจากคลัง → กลับคลังโน้ต', (await ui()).noteMode && (await ui()).wall);
  await page.goBack(); await wait(500);
  check('0.42 ย้อนกลับจากคลัง → หน้างาน (ยังอยู่โหมดโน้ต)', (await ui()).noteMode && !(await ui()).wall);
  await page.goBack(); await wait(500);
  check('ปุ่มย้อนกลับของเครื่อง → แผ่นขึ้น เมนูล่างกลับมา', !(await ui()).noteMode && (await page.locator('#nav.away').count()) === 0);

  // C: ไมโครโฟนใช้ไม่ได้ → พิมพ์แทนได้
  await page.evaluate(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; });
  await page.locator('.tile', { hasText: 'พูด' }).click();
  await wait(300);
  check('C เสียงใช้ไม่ได้ → หน้าพูดยังเปิด บอกว่าฟังไม่ได้ ให้พิมพ์/วางแทน', /ฟังเสียงไม่ได้.*พิมพ์หรือวาง/.test(await page.locator('.lstatus').textContent()) && await page.locator('#listen-toggle').isHidden());
  await page.fill('#add-text', 'การบ้านนะ แบบฝึก 2.1 ส่งพรุ่งนี้ แล้วก็อ่านหน้า 10 ถึง 12');
  await page.locator('.lmode button', { hasText: 'ครูกำลังสั่งงาน' }).click(); await wait(200);
  check('C พิมพ์/วางสิ่งที่ครูพูดแทน → แยกงานได้เหมือนกัน (2 งาน)', (await page.locator('.lrow').count()) === 2);
  await page.locator('.lmode button', { hasText: 'ฉันพูดเอง' }).click(); await wait(100);
  await page.fill('#add-text', '');
  await page.keyboard.press('Escape'); await wait(400);

  // ปักหมุด + ลบ/กู้คืน
  const eng = (await tasks()).find(t => /ศัพท์/.test(t.title));
  await page.evaluate(id => window.__ui.openNotes(id), eng.id); await wait(700);
  await page.getByRole('button', { name: 'แก้ไขงาน' }).click();
  // 0.53.72 ปักหมุด = สวิตช์ในกล่องแก้ไข กดแล้วปักทันที ไม่ปิดกล่อง
  const pinSw = page.getByRole('switch', { name: /ปักหมุดงานนี้/ }), pin0 = await pinSw.getAttribute('aria-checked');
  await pinSw.click(); await page.waitForFunction(id => !!window.__sabaii.state.tasks.find(t => t.id === id)?.pinned_at, eng.id);
  check('0.53.72 ปักหมุด: สวิตช์ปิด → เปิด · กล่องแก้ไขยังเปิดอยู่', pin0 === 'false' && (await pinSw.getAttribute('aria-checked')) === 'true' && await page.locator('#e-title').isVisible());
  await page.locator('.modal').getByRole('button', { name: 'ปิด' }).click(); await page.waitForSelector('.modal', { state: 'detached' });
  await goHome();
  check('ปักหมุด → ขึ้นบนสุดของงานแนะนำ', /ศัพท์/.test(await page.locator('.pane-home .trow b').first().textContent()));
  await page.evaluate(id => window.__ui.openNotes(id), eng.id); await wait(600);
  await page.getByRole('button', { name: 'แก้ไขงาน' }).click();
  await page.locator('.modal').getByRole('button', { name: 'ลบ', exact: true }).click();
  await page.waitForFunction(id => !window.__sabaii.state.tasks.some(t => t.id === id && !t.deleted_at), eng.id); await page.locator('#toast.show', { hasText: 'ลบงานแล้ว' }).getByRole('button', { name: 'เลิกทำ' }).waitFor(); // 0.57.13 ลบเลยไม่ถามยืนยัน มีปุ่มเลิกทำแทน
  check('0.57.13 ลบงาน → หายจากรายการทันที ไม่ถามยืนยัน · มีปุ่มเลิกทำ', !(await tasks()).some(t => t.id === eng.id) && await page.locator('.confirm').count() === 0);
  await page.locator('#toast button', { hasText: 'เลิกทำ' }).click(); await wait(300);
  check('เลิกทำ → งานกลับมา', (await tasks()).some(t => t.id === eng.id));
  // 0.53.68 แก้แค่เวลา (ไม่แตะชื่อ) แล้วกดย้อนกลับ → ต้องถามก่อนทิ้ง · แก้ต่อแล้วค่ายังอยู่
  await page.evaluate(id => window.__ui.openNotes(id), eng.id); await wait(600);
  await page.getByRole('button', { name: 'แก้ไขงาน' }).click(); await wait(300);
  // 0.53.72 ช่องเวลาเป็นปุ่มเปิดนาฬิกาของแอป → แตะชั่วโมง + นาที + ตกลง
  await page.click('#e-time'); await page.waitForSelector('.pk.show .pk-hours'); await page.click('.pk-hours [data-v="19"]'); await page.click('.pk-mins [data-v="30"]'); await page.locator('.pk-foot .btn.primary').click(); await page.waitForSelector('.pk', { state: 'detached' });
  await page.goBack(); await wait(300);
  check('0.53.68 แก้ไขงาน: แก้เวลาอย่างเดียวแล้วย้อนกลับ → ถามก่อนทิ้ง', await page.getByText('ทิ้งข้อความที่พิมพ์ไว้?').isVisible());
  await page.getByRole('button', { name: 'กลับไปแก้ต่อ' }).click(); await page.waitForSelector('.confirm', { state: 'detached' });
  check('0.53.68 แก้ไขงาน: เลือกแก้ต่อ → เวลาที่แก้ยังอยู่', (await page.locator('#e-time').evaluate(b => b.value)) === '19:30');
  await page.locator('.modal').getByRole('button', { name: 'ปิด' }).click();
  await page.getByRole('button', { name: 'ทิ้ง', exact: true }).click(); await wait(400);
  check('0.53.68 แก้ไขงาน: ทิ้ง → เวลาเดิมไม่เปลี่ยน', (await tasks()).find(t => t.id === eng.id).due_time !== '19:30' && (await page.locator('.modal').count()) === 0);
  // 0.53.68 พิมพ์ 2 งานชื่อเดียวกัน → กางชิปทีละงาน ไม่กางคู่ (เดิมใช้ชื่องานเป็นกุญแจ)
  await goHome();
  await page.locator('.tile', { hasText: 'พิมพ์' }).click(); await page.fill('#add-text', 'คณิต การบ้าน ส่งพรุ่งนี้\nไทย การบ้าน ส่งศุกร์'); await wait(300);
  const qn = await page.locator('.qrow').count();
  if (qn === 2) await page.locator('.qrow .qmain').first().click(); await wait(200);
  check('0.53.68 เพิ่มเร็ว: 2 งานชื่อซ้ำ → แตะงานแรก กางแค่งานแรก', qn === 2 && (await page.locator('.qrow.open').count()) === 1 && (await page.locator('.qrow').first().getAttribute('class')).includes('open'), `${qn} แถว`);
  await page.locator('.modal').getByRole('button', { name: 'ปิด' }).click();
  await page.getByRole('button', { name: 'ทิ้ง', exact: true }).click(); await wait(400);
  await goHome();

  // E: หน้าคลัง (0.58 แบบ Pinterest) · บน: SABAii + ค้นหา + ＋ แถวเดียว · แท็บตัวหนังสือแถวเดียว (สถานะ + วิชา) · บอร์ด 2 คอลัมน์ ประกาศเป็นการ์ดในบอร์ด
  await page.locator('#nav a[data-r="tasks"]').click();
  await page.waitForSelector('.kl-card');
  // 0.70 คลัง = ศูนย์กลาง: ปกใหญ่ (ของจาก SABAii) + ช่องค้นบนปก + ＋ · ประตูแหล่ง (ของฉัน + ห้อง) · หัว "ของที่จดไว้ทั้งหมด" · ประกาศไม่อยู่ในบอร์ดแล้ว
  check('คลัง: ปกใหญ่ + ค้นหา + ＋ · ประตู "ของฉัน" · แท็บสถานะ 3 อัน + วิชา แถวเดียว · บอร์ด 2 คอลัมน์ ไม่มีการ์ดประกาศ · ไม่มีปฏิทิน', await page.locator('.hb-slide').count() >= 3 && await page.locator('.hb-sq').isVisible() && await page.locator('.hb-plus').count() === 1 && (await page.locator('.hb-door').first().textContent()).includes('ของฉัน') && (await page.locator('.hb-allh').textContent()) === 'ของที่จดไว้ทั้งหมด' && await page.locator('.kl-tabs button').count() >= 3 && await page.locator('.kl-promo').count() === 0 && await page.locator('.kl-col').count() === 2 && (await page.locator('.cal, .month').count()) === 0);
  check('คลัง: เปิดมาอยู่บนสุด (ปกเห็นทั้งใบ ไม่โดนดึงลงไปที่แท็บ)', await page.evaluate(() => document.getElementById('page').scrollTop) === 0);
  const cardIds = await page.locator('.kl-card:not(.kl-promo)').evaluateAll(els => els.sort((a, b) => a.dataset.k - b.dataset.k).map(e => e.dataset.id));
  const ts0 = await tasks(), byId = id => ts0.find(t => t.id === id);
  const firstDone = cardIds.findIndex(id => byId(id).status === 'done');
  // 0.57.18 ปักหมุดอยู่บนสุดเสมอ · 0.58 ลำดับ: ใกล้ส่ง (วันนี้/พรุ่งนี้) → เลยกำหนด (เพิ่งเลยก่อน) → ถัดไป → ส่งแล้ว
  const td = await page.evaluate(() => new Date().toLocaleDateString('sv-SE')), tm = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); });
  const rk = t => t.status === 'done' ? 3 : t.pinned_at ? -1 : !t.due_date ? 2 : t.due_date < td ? 1 : t.due_date <= tm ? 0 : 2;
  const rks = cardIds.map(id => rk(byId(id))), lateDues = cardIds.filter(id => rk(byId(id)) === 1).map(id => byId(id).due_date);
  check('คลัง: ปักหมุดก่อน → ใกล้ส่ง → เลยกำหนด (ใหม่ก่อน) → ถัดไป → ส่งแล้วอยู่ท้าย', cardIds[0] === eng.id && await page.locator(`.kl-card.is-pin[data-id="${eng.id}"] .kl-pinned`).count() === 1 && cardIds.length === ts0.length && rks.every((r, k) => !k || rks[k - 1] <= r) && lateDues.every((d, k) => !k || lateDues[k - 1] >= d) && (firstDone < 0 || cardIds.slice(firstDone).every(id => byId(id).status === 'done')), cardIds.length + '/' + ts0.length + ' ' + rks.join(''));
  const coverOk = await page.locator('.hb-slide').evaluateAll(els => Promise.all(els.map(e => { const u = getComputedStyle(e).backgroundImage.match(/url\("?([^")]+)/)?.[1]; return new Promise(r => { const im = new Image(); im.onload = () => r([u, im.naturalWidth > 0]); im.onerror = () => r([u, false]); im.src = u; }); })));
  check('คลัง: รูปปกโหลดได้ทุกใบ · อยู่ใน assets/', coverOk.length >= 3 && coverOk.every(([u, ok]) => ok && /\/assets\/klang\//.test(u)), JSON.stringify(coverOk.map(([u, ok]) => [u.split('/').pop(), ok])));
  // 0.57 การ์ดข้อความ = 3 ระดับ: ป้ายวันส่ง → ชื่อ → ตัวอย่าง ≤3 บรรทัด · ไม่มีติ๊ก/หัวข้อ/รูปบนหน้าการ์ด · ชื่อไม่ทับป้าย
  const notesF = await page.locator('.kl-pin:has(.m-note)').evaluateAll(els => els.map(m => { const c = m.querySelector('.kl-chip'), t = m.querySelector('.m-note .kl-ntitle'), p = m.querySelector('.kl-nprev');
    const cs = p && getComputedStyle(p), lh = p ? parseFloat(cs.lineHeight) : 0, pad = p ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 0, R = e => e.getBoundingClientRect();
    return { title: !!t?.textContent.trim(), below: R(t).top >= R(c).bottom - 1, prev: !p || R(p).top >= R(t).bottom - 1, lines: p ? Math.round((R(p).height - pad) / lh) : 0 }; }));
  check('คลัง: การ์ดข้อความเรียง ป้าย → ชื่อ → ตัวอย่าง ≤3 บรรทัด ไม่ทับกัน', notesF.length > 0 && notesF.every(n => n.title && n.below && n.prev && n.lines <= 3), JSON.stringify(notesF.slice(0, 3)));
  await shot('05-tasks');
  const firstId = cardIds[0];
  await page.locator(`.kl-card[data-id="${firstId}"] .kl-chk`).click(); await wait(900);
  check('คลัง: ติ๊กที่การ์ด → ส่งแล้ว', (await tasks()).find(t => t.id === firstId).status === 'done');
  await page.locator('#toast button', { hasText: 'เลิกทำ' }).click(); await wait(400);
  check('คลัง: เลิกทำ → งานกลับมายังไม่ส่ง', (await tasks()).find(t => t.id === firstId).status !== 'done');
  await page.locator(`.kl-card[data-id="${firstId}"] .kl-chk`).click(); await wait(900);
  await page.locator(`.kl-card[data-id="${firstId}"] .kl-chk.is-on`).click(); await wait(400);
  check('คลัง: กดผิด → แตะติ๊กเขียวอีกที งานกลับเป็นยังไม่ส่ง', (await tasks()).find(t => t.id === firstId).status !== 'done' && await page.locator(`.kl-card[data-id="${firstId}"] .kl-chk.is-on`).count() === 0);
  await page.locator('.kl-tabs button', { hasText: 'ส่งแล้ว' }).click(); await wait(300);
  check('คลัง: แท็บส่งแล้ว → เหลือแต่งานที่ส่งแล้ว', (await page.locator('.kl-card').evaluateAll(els => els.map(e => e.dataset.id))).every(id => byId(id).status === 'done'));
  await page.locator('.kl-tabs button', { hasText: 'ทั้งหมด' }).click(); await wait(300);
  const fri = (await tasks()).find(t => /หน้า 20/.test(t.title));
  await page.locator('.hb-sq').click(); await wait(300);
  await page.locator('#kl-q').fill('หน้า 20'); await page.waitForFunction(() => document.querySelectorAll('.kl-card:not(.fk-bye)').length === 1 && !document.querySelector('.hb'), null, { timeout: 5000 }).catch(() => {}); // รอบอร์ดวาดผลค้นหาเสร็จ (มีหน่วงตอนพิมพ์)
  // fk-bye = เงาของการ์ดที่กำลังจางออก (0.28 วิ) ไม่ใช่ผลค้นหา
  const found = await page.evaluate(() => ({ q: document.getElementById('kl-q')?.value, cards: [...document.querySelectorAll('.kl-card:not(.fk-bye)')].map(e => e.dataset.id + ' ' + e.className), hb: document.querySelectorAll('.hb').length, hash: location.hash, said: document.querySelector('.kl-found')?.textContent }));
  check('คลัง: ค้นหา → เหลือเฉพาะงานที่ตรง · ปก/ประตูซ่อน', found.cards.length === 1 && found.cards[0].startsWith(fri.id) && found.hb === 0, JSON.stringify({ ...found, want: fri.id }));
  await page.locator('.kl-scancel').click(); await wait(400);
  check('คลัง: ยกเลิกค้นหา → ปก + ประตูกลับมา', await page.locator('.hb-cover').count() === 1 && await page.locator('.hb-door').count() >= 2);
  await page.evaluate(() => document.querySelector('.hb-track').scrollLeft = 0); await wait(200);
  await page.locator('.hb-slide').first().click(); await wait(400);
  check('คลัง: แตะปก "สตอรี่งานจากเพื่อน" พาไปหน้าในแอป (ห้อง)', /#\/room/.test(page.url()));
  // 0.58 ปุ่ม ＋ ในคลัง → เขียนโน้ต: หน้าโน้ตเต็มจอ ตั้งหัวข้อได้ · ปิดโดยไม่เขียน = ไม่เหลือการ์ดเปล่า
  await page.locator('#nav a[data-r="tasks"]').click(); await page.waitForSelector('.kl-card');
  const nBefore = (await tasks()).length;
  await page.locator('.hb-plus').click(); await wait(400);
  await page.locator('.modal').getByRole('button', { name: 'เขียนโน้ต' }).click(); await page.waitForSelector('#ned .ned-ht'); await wait(300);
  await page.locator('#ned .ned-done').click(); await wait(800);
  check('0.58 คลัง: ＋ เขียนโน้ต แล้วปิดเลย → ไม่เหลือการ์ดเปล่า', (await tasks()).length === nBefore);
  await page.locator('.hb-plus').click(); await wait(400);
  await page.locator('.modal').getByRole('button', { name: 'เขียนโน้ต' }).click(); await page.waitForSelector('#ned .ned-ht'); await wait(300);
  await page.keyboard.type('สูตรเคมี'); await page.keyboard.press('Enter'); await page.keyboard.type('n = m / M'); await wait(700);
  await page.locator('#ned .ned-done').click(); await wait(900);
  const made = (await tasks()).find(t => t.title === 'สูตรเคมี');
  check('0.58 คลัง: ＋ เขียนโน้ต → การ์ดใหม่ชื่อ "สูตรเคมี" อยู่ในคลัง', !!made && await page.locator(`.kl-card[data-id="${made?.id}"]`).count() === 1);
  if (made) await page.evaluate(id => window.__sabaii.removeTask(id), made.id);
  await page.locator('#nav a[data-r="tasks"]').click(); await page.waitForSelector('.kl-card');
  await shot('06-tasks-month');
  // 0.49.1 แตะการ์ด = หน้างานนั้นจริง ๆ (ไม่ใช่หน้าโน้ต) · ติ๊กส่งได้ในหน้า · กลับมาบอร์ดเดิม
  const kp = cardIds.find(id => byId(id).status !== 'done');
  await page.locator(`.kl-card[data-id="${kp}"] .kl-open`).click(); await wait(600);
  check('0.49.1 คลัง: แตะการ์ด → หน้างาน (ภาพใหญ่ · ชื่องาน · ปุ่มส่งแล้ว) ไม่ใช่หน้าโน้ต', page.url().includes('#/task/') && await page.locator('.kp-title').textContent() === byId(kp).title && await page.locator('.kp-hero').isVisible() && !(await page.evaluate(() => document.body.classList.contains('note-mode'))));
  await page.locator('.kp-done').click(); await wait(700);
  check('0.49.1 หน้างาน: กด "ส่งงานนี้แล้ว" → ส่งแล้ว', (await tasks()).find(t => t.id === kp).status === 'done' && await page.locator('.kp-done.is-on').count() === 1);
  await page.locator('.kp-done').click(); await wait(400);
  await page.locator('.kp-back').click(); await wait(500);
  check('0.49.1 หน้างาน: ปุ่มกลับ → บอร์ดคลัง · งานกลับเป็นยังไม่ส่ง', /#\/tasks/.test(page.url()) && await page.locator('.kl-card').count() > 0 && (await tasks()).find(t => t.id === kp).status !== 'done');
  // 0.9.9: แท็บสมุด — การ์ดวิชาแบบ B (ไอคอนวิชา) · ค้นในโน้ต · แตะการ์ด = หน้าวิชา
  await page.evaluate(() => { location.hash = '#/notebook'; }); // 0.24: สมุดเปิดจากหน้าฉัน (ช่องที่ 3 = ห้อง)
  await page.waitForSelector('.nb-cards');
  const nVis = await page.evaluate(() => window.__sabaii.state.subjects.filter(s => !s.hidden).length);
  check('0.9.9 สมุด: การ์ดวิชาครบทุกวิชาที่ไม่ได้ซ่อน + มีไอคอน', (await page.locator('.nb-card').count()) === nVis && (await page.locator('.nb-card .si').count()) === nVis, String(nVis));
  check('0.24 เมนูล่าง 4 ช่อง (ห้องแทนสมุด) · หน้าสมุดอยู่ใต้ "ฉัน"', (await page.locator('#nav a').count()) === 4 && (await page.locator('#nav a[data-r="room"]').count()) === 1 && (await page.locator('#nav a[data-r="me"][aria-current="page"]').count()) === 1);
  await page.locator('#nb-q').fill('4.1');
  check('0.9.9 ค้นในสมุด → เจองานที่มีคำนั้น · การ์ดวิชาซ่อน', (await page.locator('.nb-hit').count()) >= 1 && !(await page.locator('.nb-grid').isVisible()));
  await page.locator('#nb-q').fill(''); await page.locator('#nb-q').dispatchEvent('input');
  await shot('06b-notebook');
  await page.locator('.nb-card', { hasText: 'ฟิสิกส์' }).click();
  await page.locator('.sv-tabs button', { hasText: 'งาน' }).click(); // 0.11: หน้าวิชาเปิดที่แท็บโน้ต
  await page.waitForSelector('#page .tcard');
  check('หน้าวิชาฟิสิกส์: ภาพย่อจากรูปที่ถ่าย', (await page.locator('.tcard .strip .mini').count()) >= 1 && (await page.locator('.tcard .strip .mini .nitem.photo').count()) === 1);
  await shot('07-subject');
  await page.getByRole('button', { name: 'เปิดโน้ตเต็มจอ' }).click(); await wait(700);
  check('เปิดโน้ตเต็มจอ → หน้าแรกโหมดโน้ตที่งานนั้น', (await ui()).noteMode && /4\.1/.test(await page.locator('.pane-note h2').textContent()));
  await page.locator('.npage .nitem.photo .zoom').first().click({ force: true });
  check('แตะรูป → ดูเต็มจอ', await page.locator('.viewer').isVisible());
  await page.locator('.viewer').click();
  await page.locator('#note-back').click(); await wait(400);

  // หน้าฉัน
  await page.locator('#nav a[data-r="me"]').click();
  await page.waitForSelector('.me5');
  const meSt = await page.locator('.me10-stats').innerText(), meDoor = n => page.locator(`.me10-door[aria-label="${n}"]`);
  check('0.80 หน้าฉัน: สถิติ 3 ช่อง (ไฟสูงสุด ส่งตรงเวลา โน้ต) · ประตู 8 บาน', await page.locator('.me10-st').count() === 3 && ['ไฟสูงสุด', 'ส่งตรงเวลา', 'โน้ต'].every(x => meSt.includes(x)) && await page.locator('.me10-door').count() === 8, meSt);
  check('0.59 หน้าฉัน: สัปดาห์นี้ 7 วง · มีวันนี้ 1 วง', await page.locator('.me93-wk i').count() === 7 && await page.locator('.me93-wk i.td').count() === 1);
  await meDoor('หัวงาน').click(); check('0.80 หน้าฉัน: ยังไม่ใส่ชื่อจริง กดหัวงาน = ไปหน้าแก้โปรไฟล์', await page.waitForSelector('.me5e', { timeout: 5000 }).then(() => true, () => false)); await page.locator('.me5e-x').click(); await page.waitForSelector('.me5');
  check('0.58.0 หน้าฉัน: ไม่มีแถบงานถัดไป (ซ้ำหน้าหลัก)', await page.locator('.me4-keep').count() === 0);
  await page.click('#me-edit'); await page.waitForSelector('.me5e'); await wait(200);
  check('0.58.1 แก้โปรไฟล์: เลือกรูป · ถ่ายรูป (ไม่มีตัวการ์ตูนแล้ว)', await page.locator('#me-pick-btn').isVisible() && await page.locator('#me-cam-btn').isVisible() && !(await page.locator('.me5e').innerText()).includes('ตัวการ์ตูน'));
  await page.setInputFiles('#me-pick', path.join(__dirname, 'fixtures/tall-crest.png')); await wait(500);
  check('0.58.1 เลือกรูป → เห็นรูปใหม่ทันที (ยังไม่บันทึก)', /^data:image\/jpeg/.test(await page.locator('.me5e-pv img').getAttribute('src') || ''));
  await page.fill('#me-name', 'ต้นกล้า');
  await page.selectOption('#me-grade', 'ม.4'); await page.fill('#me-room', '2'); await page.fill('#me-no', '12'); await page.fill('#me-full', 'ณัฐวุฒิ ใจดี');
  await shot('me-edit');
  await page.click('#me-save'); await page.waitForSelector('.me5'); await wait(300);
  const av = await page.evaluate(() => window.__sabaii.state.prefs.avatar);
  check('0.58.1 บันทึก: รูปที่เลือก (สี่เหลี่ยม 256px ในเครื่อง) + ชื่อเล่น', av?.kind === 'photo' && /^data:image\/jpeg/.test(av.data) && await page.locator('.me93-name').innerText() === 'ต้นกล้า' && await page.locator('.me5-av img').count() === 1, av?.kind);
  const sq = await page.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = window.__sabaii.state.prefs.avatar.data; }));
  check('0.58.1 รูปถูกตัดเป็นสี่เหลี่ยมจัตุรัส', sq[0] === sq[1] && sq[0] <= 256, sq.join('x'));
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copied = t; } } })); // เว็บทดสอบเป็น http ไม่มี clipboard จริง
  await meDoor('หัวงาน').click(); await page.waitForFunction(() => window.__copied, null, { timeout: 5000 }).catch(() => {});
  check('0.59 กดหัวงาน = คัดลอก "ชื่อจริง ชั้น/ห้อง เลขที่"', (await page.evaluate(() => window.__copied)) === 'ณัฐวุฒิ ใจดี ม.4/2 เลขที่ 12');
  await shot('me-page');
  await page.click('#me-edit'); await page.waitForSelector('.me5e');
  await page.click('#me-nophoto'); await page.click('#me-save'); await page.waitForSelector('.me5'); await wait(300);
  check('0.58.1 ไม่ใช้รูป → ตัวอักษรแรกของชื่อ', await page.locator('.me5-av img').count() === 0 && (await page.locator('.me5-av .mav').innerText()).trim() === 'ต');

  await page.click('#me-set'); await page.waitForSelector('.mlist');
  await page.locator('.list-btn', { hasText: 'งานตัวอย่าง' }).click(); await wait(300);
  check('ใส่งานตัวอย่าง 6 งาน', (await tasks()).filter(t => t.source === 'sample').length === 6);
  await page.locator('.list-btn', { hasText: 'งานตัวอย่าง' }).click();
  await page.getByRole('button', { name: 'ลบงานตัวอย่าง' }).click(); await wait(300);
  check('ลบงานตัวอย่าง งานจริงยังอยู่', (await tasks()).filter(t => t.source === 'sample').length === 0 && (await tasks()).length === 5);
  await page.locator('.list-btn', { hasText: 'วิชาของฉัน' }).click();
  // 0.57.19 ไม่มีปุ่มซ่อน (ตา) แล้ว · ถังขยะ = เอาออก: ไม่มีงานผูก = ลบจริง กดเลิกทำได้ · มีงานผูก = แค่ไม่โชว์ แตะเพิ่มกลับได้
  const sjOf = n => page.evaluate(n => { const x = window.__sabaii.state.subjects.find(s => s.name === n); return x ? (x.hidden ? 'hidden' : 'on') : 'none'; }, n);
  const sjIs = (n, v) => page.waitForFunction(([n, v]) => { const x = window.__sabaii.state.subjects.find(s => s.name === n); return (x ? (x.hidden ? 'hidden' : 'on') : 'none') === v; }, [n, v], { timeout: 5000 }).catch(() => {});
  await page.getByRole('button', { name: 'เอา สังคมศึกษา ออก' }).click(); await sjIs('สังคมศึกษา', 'none'); const sj1 = await sjOf('สังคมศึกษา');
  await page.locator('#toast button', { hasText: 'เลิกทำ' }).click(); await sjIs('สังคมศึกษา', 'on');
  check('0.57.19 วิชา: เอาวิชาที่ไม่มีงานออก = ลบ · เลิกทำแล้วกลับมา', sj1 === 'none' && (await sjOf('สังคมศึกษา')) === 'on', sj1);
  await page.getByRole('button', { name: 'เอา ฟิสิกส์ ออก' }).click(); await sjIs('ฟิสิกส์', 'hidden'); const sj2 = await sjOf('ฟิสิกส์'), phyKeeps = (await tasks()).some(t => t.id === phy.id && t.subject_id);
  await page.getByRole('button', { name: 'เพิ่ม ฟิสิกส์ กลับ' }).click(); await sjIs('ฟิสิกส์', 'on');
  check('0.57.19 วิชา: เอาวิชาที่มีงานออก = ไม่โชว์ในตัวเลือก งานเดิมยังอยู่ · แตะเพิ่มกลับได้', sj2 === 'hidden' && phyKeeps && (await sjOf('ฟิสิกส์')) === 'on', sj2);
  await page.keyboard.press('Escape'); await wait(300);
  await shot('08-me');

  // D: ออฟไลน์ เพิ่มงาน → เปิดใหม่ งานยังอยู่
  await page.mouse.move(195, 300); await page.mouse.wheel(0, -2000); await wait(400); // หน้าฉันยาว เลื่อนลงแล้วเมนูล่างหลบ → เลื่อนกลับขึ้นก่อน
  await page.locator('#nav a[data-r="home"]').click(); await wait(300);
  await ctx.setOffline(true);
  await typeAdd('เคมี ทำแลป ส่งพุธ');
  await page.locator('#add-save').click(); await wait(300);
  await ctx.setOffline(false);
  await page.reload(); await page.waitForSelector('.pane-home .trow');
  const n = (await tasks()).length;
  check('D เพิ่มตอนออฟไลน์ → เปิดใหม่งานยังอยู่ (6 งาน)', n === 6, String(n));
  check('0.5 เปิดใหม่ไม่ถามแบบสอบถามซ้ำ', (await page.locator('#onboard').count()) === 0);
  check('D รูปยังอยู่หลังเปิดใหม่', (await page.evaluate(() => window.__sabaii.state.attachments.filter(a => a.kind === 'image' && a.blob).length)) === 1);

  // G: หลายขนาดจอ ไม่มีเลื่อนแนวนอน + ไม่มีคำ null/undefined หลุด
  for (const r of ['home', 'tasks', 'me']) {
    await page.goto(BASE + '#/' + r); await page.waitForSelector('.tiles'); await wait(250);
    for (const w of [320, 360, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width: w, height: 812 }); await wait(60);
      const over = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById('page').scrollWidth, document.getElementById('pane-home').scrollWidth) - Math.min(window.innerWidth, document.getElementById('page').clientWidth || window.innerWidth));
      if (over > 0) check(`G ${r} กว้าง ${w}px ไม่มีเลื่อนแนวนอน`, false, `${over}px`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const txt = await page.evaluate(r => (r === 'home' ? document.getElementById('pane-home') : document.getElementById('page')).innerText, r);
    check(`G หน้า ${r}: ทุกขนาดจอไม่ล้น · ไม่มี false/null/undefined/NaN หลุด`, !results.some(x => !x.ok && x.name.startsWith(`G ${r} `)) && !/\b(false|null|undefined|NaN)\b/.test(txt));
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(BASE + '#/home'); await page.waitForSelector('.tiles'); await wait(300);
  await shot('09-home-375');

  // 0.57.31 โหมดมืด: ค่าเริ่มต้น = สว่าง (เครื่องตั้งมืด หรือค่าธีมเก่าค้างอยู่ ก็ยังสว่าง) · เลือก มืด เองที่ ตั้งค่า › ธีมสี
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => window.__sabaii.setPref('theme', 'dark'));
  await page.goto(BASE + '#/me/set'); await page.waitForSelector('.mlist'); await wait(200);
  const bgOf = () => page.evaluate(() => getComputedStyle(document.getElementById('page')).backgroundColor), lum = c => Math.max(...c.match(/\d+/g).slice(0, 3).map(Number)), minL = c => Math.min(...c.match(/\d+/g).slice(0, 3).map(Number));
  const thSeg = t => page.locator('.mseg[aria-label="ธีมสี"] button', { hasText: t }), bg = await bgOf();
  check('0.57.31 ธีมสี: ค่าเริ่มต้นสว่าง แม้เครื่องเป็นโหมดมืด + มีค่าธีมเก่าค้าง · เมนูมี 3 แบบ', /^rgb\(/.test(bg) && minL(bg) >= 200 && (await page.locator('.mseg[aria-label="ธีมสี"] button').allInnerTexts()).join() === 'สว่าง,มืด,ตามเครื่อง' && (await thSeg('สว่าง').getAttribute('aria-pressed')) === 'true', bg);
  await thSeg('มืด').click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark' && document.querySelector('.mseg[aria-label="ธีมสี"] button:nth-child(2)')?.getAttribute('aria-pressed') === 'true');
  const bgD = await bgOf(); await thSeg('สว่าง').click(); await page.waitForFunction(() => document.documentElement.dataset.theme !== 'dark' && document.querySelector('.mseg[aria-label="ธีมสี"] button')?.getAttribute('aria-pressed') === 'true');
  check('0.57.31 เลือกมืด → พื้นมืดจริง · เลือกสว่าง → กลับพื้นเดิม', lum(bgD) < 60 && (await bgOf()) === bg, `${bgD} → ${await bgOf()}`);
  await page.emulateMedia({ colorScheme: 'light' });

  // นิ้ว (จอสัมผัสจริงผ่าน CDP): แผ่นตามนิ้ว · แตะเฉย ๆ ไม่ขยับ · ดันขึ้นสุดชิดขอบจอบน · เต็มจอแล้วดึงลงจากรายการได้
  {
    const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    if (!REAL) await tctx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (/[\\/]$/.test(f)) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const tp = await tctx.newPage();
    tp.on('pageerror', e => errors.push('touch: ' + e.message));
    await tp.goto(BASE + '#/home'); await tp.waitForSelector('.tiles');
    await tp.locator('#ob-skip').click(); await wait(300);
    await tp.evaluate(() => window.__sabaii.addSamples()); await wait(500);
    check('งานแนะนำไม่เกิน 3 งาน (มี 6 งาน) · ใต้รายการเว้นว่าง', (await tp.locator('.pane-home .trow').count()) === 3 && (await tp.locator('.pane-home a.more, .pane-home p.muted.center').count()) === 0);
    check('ชั้นโน้ตมีแค่ 3 งานเดียวกัน', (await tp.evaluate(() => window.__ui.homeState().pages.length)) === 3);
    await tp.fill('#home-q', 'ขุนช้าง');
    check('ค้นหา → เจองานที่อยู่นอก 3 อันดับได้', (await tp.locator('.pane-home .trow').count()) === 1 && await tp.getByText('ผลการค้นหา').isVisible());
    await tp.fill('#home-q', ''); await tp.locator('#home-q').blur();
    const late = await tp.evaluate(() => window.__sabaii.state.tasks.find(t => /ขุนช้าง/.test(t.title)).id);
    await tp.evaluate(id => window.__ui.openNotes(id), late); await wait(1200); // แอปเช็กตำแหน่งซ้ำที่ 900ms (goPage) แล้วอาจพาไปงานอื่น → ดูหลังจากนั้น ไม่ใช่ระหว่างเลื่อน
    const lateH2 = await tp.locator('.pane-note h2').textContent(); await tp.evaluate(() => window.__ui.setSnap(2)); // กลับหน้าแรกเสมอ ข้อนี้ตกแล้วข้อถัดไปไม่ตกตาม
    check('เปิดโน้ตงานนอก 3 อันดับ (จากหน้าวิชา) → เปิดได้ แล้วกลับหน้าแรกหายไป', /ขุนช้าง/.test(lateH2) && await tp.evaluate(() => window.__ui.homeState().pages.length) === 3, lateH2);
    await wait(400);
    const cdp = await tctx.newCDPSession(tp);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const sheetTop = () => tp.evaluate(() => Math.round(document.getElementById('sheet').getBoundingClientRect().top));
    const tst = () => tp.evaluate(() => window.__ui.homeState());
    const swipe = async (x, y0, y1, { steps = 14, mid } = {}) => {
      await touch('touchStart', x, y0);
      for (let i = 1; i <= steps; i++) { await touch('touchMove', x, y0 + (y1 - y0) * i / steps); await wait(16); if (mid && i === Math.floor(steps / 2)) await mid(y0 + (y1 - y0) * i / steps); }
      await touch('touchEnd'); await wait(500);
    };
    const g0 = await tp.locator('.grab').boundingBox();
    await touch('touchStart', 195, g0.y + 8); await touch('touchEnd'); await wait(400);
    check('นิ้ว: แตะที่จับเฉย ๆ แผ่นไม่ขยับ (ต้องลาก)', (await tst()).snapIdx === 2);
    let follow = null;
    await swipe(195, g0.y + 8, 820, { mid: async y => { for (let k = 0; k < 40; k++) { follow = [Math.round(y), await sheetTop()]; if (Math.abs(follow[1] - (follow[0] - 8)) <= 12) break; await wait(25); } } });
    check('นิ้ว: ลากที่จับลง แผ่นตามนิ้วระหว่างลาก', follow && Math.abs(follow[1] - (follow[0] - 8)) <= 12, follow?.join(' → '));
    check('นิ้ว: ลากลงสุด → โหมดโน้ต', (await tst()).noteMode);
    await tp.screenshot({ path: SHOTS ? `${SHOTS}/10-touch-notes.png` : '/dev/null' }).catch(() => {});
    check('0.42 นิ้ว: ลากลงสุด = หน้างาน · แตะปุ่มคลัง = คลังโน้ต', !(await tst()).wall && await (async () => { for (let k = 0; k < 2 && !(await tst()).wall; k++) { const b = await tp.locator('#note-lib').boundingBox(); await touch('touchStart', b.x + b.width / 2, b.y + b.height / 2); await touch('touchEnd'); await wait(600); } return (await tst()).wall && await tp.locator('#wall .pin').count() > 0; })());
    // แตะแรกหลังปัดด้วย CDP: Chrome ยังนับว่ามีการเลื่อนค้าง (fling) → แตะแรก = หยุดเลื่อน ไม่เกิด click (เหมือนแตะหยุดรายการที่กำลังไหลบนมือถือ) → แตะซ้ำได้
    for (let k = 0; k < 2 && (await tst()).wall; k++) { const b = await tp.locator('#wall .pin').first().boundingBox(); await touch('touchStart', b.x + b.width / 2, b.y + 30); await touch('touchEnd'); await wait(700); }
    check('0.42 นิ้ว: แตะโน้ตในคลัง → หน้างาน', !(await tst()).wall && await tp.locator('.pane-note .fctl').isVisible());
    const cta = await tp.locator('.pane-note .fctl button').first().boundingBox();
    await swipe(195, cta.y + 20, 4, { steps: 18 });
    const top = await sheetTop();
    check('0.57.33 นิ้ว: ดันแผ่นงานขึ้น (เริ่มบนปุ่มหลัก) → รายละเอียดเต็มจอ ยังอยู่หน้าโน้ต', (await tst()).noteMode && (await tst()).detail && top === 0, `top=${top}`);
    check('นิ้ว: ลากผ่านปุ่มแล้ว ปุ่มไม่ถูกกด', (await tp.evaluate(() => window.__sabaii.state.tasks.filter(t => t.status === 'doing').length)) === 0);
    await tp.screenshot({ path: SHOTS ? `${SHOTS}/11-touch-top.png` : '/dev/null' }).catch(() => {});
    await swipe(195, 20, 700); // ดึงแผ่นรายละเอียดลง แล้วปัดที่แถบเหนือแผ่น = หน้าหลัก (ป้าย "ปัดขึ้น · หน้าหลัก" ไม่โชว์ในหน้าโน้ตแบบใหม่แล้ว)
    const noPeek = !(await tp.locator('#note-peek').isVisible()) && (await tst()).noteMode, hz = await tp.locator('.home-zone').boundingBox(); await swipe(195, hz.y + hz.height / 2, 120);
    check('0.57.35 นิ้ว: ไม่มีป้ายค้างจอ · ปัดขึ้นที่แถบเหนือแผ่น → หน้าหลัก', noPeek && (await tst()).snapIdx === 2 && !(await tst()).noteMode);
    await swipe(195, 330, 700);
    check('นิ้ว: เต็มจอแล้วดึงลงจากรายการ (อยู่บนสุด) → แผ่นลงตามนิ้ว', (await tst()).snapIdx < 2, `snap=${(await tst()).snapIdx}`);
    // 0.9.6: ลากนิ้วบนเมนูล่าง → เม็ดตามนิ้ว ปล่อยตรงไหนไปหน้านั้น · แตะเฉย ๆ ยังใช้ได้
    await tp.evaluate(() => window.__ui.setSnap(2)); await wait(500);
    const nb = await tp.locator('#nav').boundingBox(), ny = nb.y + nb.height / 2;
    await touch('touchStart', nb.x + nb.width / 8, ny);
    for (let i = 1; i <= 12; i++) { await touch('touchMove', nb.x + nb.width / 8 + nb.width * .5 * i / 12, ny); await wait(16); }
    const midDrag = await tp.evaluate(() => document.getElementById('nav').classList.contains('drag') && document.querySelector('#nav a[data-r="room"]').classList.contains('over'));
    await touch('touchEnd'); await wait(600);
    check('นิ้ว: ลากบนเมนูล่างจากหน้าหลักไปช่อง "ห้อง" → เม็ดตามนิ้ว ปล่อยแล้วไปหน้าห้อง', midDrag && await tp.evaluate(() => location.hash === '#/room'));
    await tp.locator('#nav a[data-r="tasks"]').tap(); await wait(500);
    check('นิ้ว: แตะเมนูเฉย ๆ ยังเปลี่ยนหน้าได้', await tp.evaluate(() => location.hash === '#/tasks'));
    await tctx.close();
  }

  // 0.4.2: หน้าฉัน — ดึงงานอัตโนมัติ (ยังไม่เปิด) + ปุ่มพูดเริ่มที่โหมดไหน
  await page.keyboard.press('Escape'); await wait(300);
  await page.evaluate(() => { location.hash = '#/me/set'; }); await wait(500);
  check('ฉัน: ไม่มีของที่ยังใช้ไม่ได้ ("เร็ว ๆ นี้") ให้รก · ข้อมูลของฉันรวมสำรอง/กู้คืน/ความเป็นส่วนตัวไว้กล่องเดียว', await page.locator('.soon-tile').count() === 0 && await page.locator('.list-btn', { hasText: 'ข้อมูลของฉัน' }).count() === 1);
  await page.locator('.list-btn', { hasText: 'ข้อมูลของฉัน' }).click(); await wait(400);
  check('ข้อมูลของฉัน: สำรอง · กู้คืน · ความเป็นส่วนตัว · แบบสอบถามเริ่มต้น', await page.locator('.mdata .list-btn').count() === 4);
  await page.keyboard.press('Escape'); await wait(400);
  const segOn = () => page.locator('.mseg:has(button[aria-label="ฉันพูดเอง"]) button[aria-pressed="true"]').getAttribute('aria-label'); // 0.53.68 หน้าฉันมี .mseg หลายแถวแล้ว
  const modeBefore = await segOn();
  await page.locator('.mseg button', { hasText: 'ฟังครู' }).click(); await wait(400);
  check('ฉัน: ปุ่มพูดเริ่มที่ สลับในแถว ฉันพูดเอง → ครูกำลังสั่งงาน', modeBefore === 'ฉันพูดเอง' && (await segOn()) === 'ครูกำลังสั่งงาน'
    && await page.evaluate(() => window.__sabaii.state.prefs.listen_mode === 'teacher'));

  // 0.4.2: ฟังครู — เสียงปลอม: รอบแรกพูดแล้วเบราว์เซอร์ตัดเอง (เงียบ) · รอบต่อไปรอจนกดหยุด
  await page.evaluate(() => {
    window.__fakeSR = { starts: 0 };
    const Fake = class {
      start() {
        const n = ++window.__fakeSR.starts;
        if (n === 1) {
          const text = 'โอเค วันนี้พอแค่นี้ การบ้านนะ แบบฝึกหัด 4.3 ข้อ 1 ถึง 15 ไม่ต้องทำข้อ 9 นะ ส่งวันศุกร์ก่อนแปดโมง แล้วก็อาทิตย์หน้าสอบย่อยบทที่ 4 วันอังคาร ออกเรื่องโพรเจกไทล์กับวงกลม 10 คะแนน';
          setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: text }], { isFinal: true })] }), 60);
          setTimeout(() => this.onend?.(), 160);
        }
      }
      stop() { setTimeout(() => this.onend?.(), 10); }
      abort() { setTimeout(() => this.onend?.(), 10); }
    };
    for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, k, { value: Fake, configurable: true, writable: true });
  });
  await page.evaluate(() => { location.hash = '#/home'; }); await wait(600);
  check('หน้าแรก: ปุ่มจดงานมีแค่ชื่อ · คำอธิบายอยู่ในป้ายของโปรแกรมอ่านจอ', await page.locator('.tile small').count() === 0 && (await page.locator('.tile', { hasText: 'พูด' }).getAttribute('aria-label')).includes('พูดเอง หรือฟังครู'));
  await page.locator('.tile', { hasText: 'พูด' }).click(); await wait(900);
  check('ฟังครู: เปิดมาที่โหมดที่ตั้งไว้ · เบราว์เซอร์ตัดแล้วฟังต่อเอง', (await page.locator('.lmode [aria-pressed="true"]').textContent()) === 'ครูกำลังสั่งงาน'
    && (await page.evaluate(() => window.__fakeSR.starts)) >= 2 && (await page.locator('.lstatus').textContent()).includes('กำลังฟัง'));
  check('ฟังครู: แยกได้ 2 งาน · โชว์คำที่ครูพูด', (await page.locator('.lrow').count()) === 2 && (await page.locator('.lquote').first().textContent()).includes('ไม่ต้องทำข้อ 9'));
  await shot('12-listen-teacher');
  await page.locator('.qchips .qchip').first().click(); await wait(200);
  const cls = await page.locator('.qchips .qchip[aria-pressed="true"]').textContent();
  await page.locator('#add-save').click(); await wait(700);
  const tt = (await tasks()).filter(t => t.source === 'teacher');
  const att = await page.evaluate(ids => window.__sabaii.state.attachments.filter(a => ids.includes(a.task_id) && a.kind === 'text').map(a => a.text), tt.map(t => t.id));
  const hw = tt.find(t => /4\.3/.test(t.title)), ex = tt.find(t => t.type === 'exam');
  check('ฟังครู: บันทึก 2 งาน วัน/เวลาถูก · วิชาของคาบใช้กับทุกงาน', tt.length === 2 && hw?.due_date === '2026-11-20' && hw?.due_time === '08:00' && ex?.due_date === '2026-11-24'
    && tt.every(t => t.subject_id && t.subject_id === tt[0].subject_id), `${cls} · ${tt.map(t => `${t.title}/${t.due_date}`).join(' | ')}`);
  check('ฟังครู: ทุกงานมีโน้ต "ครูพูด" เก็บประโยคจริง', att.length === 2 && att.every(a => a.startsWith('ครูพูด')) && att.some(a => a.includes('ไม่ต้องทำข้อ 9')));
  check('ฟังครู: ปิดแล้วหยุดฟัง (ไม่ฟังค้าง)', await page.evaluate(() => { const n = window.__fakeSR.starts; return new Promise(r => setTimeout(() => r(window.__fakeSR.starts === n), 600)); }));
  await page.fill('#home-q', 'แบบฝึกหัด 4.3'); await wait(300);
  check('หน้าแรก: งานจากฟังครูมีป้าย "ฟังครู"', (await page.locator('.pane-home .trow .tag.teach').count()) >= 1);
  await page.fill('#home-q', ''); await wait(200);

  // 0.5: แบบสอบถามเต็ม (เครื่องใหม่) → ค่าที่ตอบลงข้อมูลจริงของแอป · หน้าโน้ต 6 แบบ
  {
    const octx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await octx.clock.setFixedTime(new Date('2026-11-16T09:40:00Z'));
    if (!REAL) await octx.route('http://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (/[\\/]$/.test(f)) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const op = await octx.newPage();
    op.on('pageerror', e => errors.push('onboard: ' + e.message));
    await op.goto(BASE + '#/home'); await op.waitForSelector('#onboard'); await wait(400);
    // 0.53.68 ครั้งแรกเหลือข้อเดียว (เลือกวิชา) แล้วเข้าแอปเลย — ชื่อ/ธีม/งานตัวอย่าง ไปอยู่ในแบบสอบถามใหม่ (หน้าฉัน)
    const nextBtn = op.locator('#ob-next');
    await op.locator('.ob-chip', { hasText: 'เคมี' }).click();
    await op.locator('.ob-addbtn').click(); await op.fill('#ob-newsubj', 'ประวัติศาสตร์'); await op.press('#ob-newsubj', 'Enter'); await wait(200);
    check('แบบสอบถาม: เพิ่มวิชาเองได้ · เลือกแล้ว 8 วิชา', (await op.locator('.ob-chip[aria-pressed="true"]').count()) === 8 && (await nextBtn.textContent()) === 'เริ่มจดงาน · 8 วิชา', await nextBtn.textContent());
    await nextBtn.click(); await wait(700);
    const got = await op.evaluate(() => { const s = window.__sabaii.state; return { p: s.prefs, hidden: s.subjects.filter(x => x.hidden).map(x => x.name), extra: s.subjects.some(x => x.name === 'ประวัติศาสตร์' && !x.hidden), samples: s.tasks.filter(t => t.source === 'sample').length, ob: !!document.getElementById('onboard'), tour: !!document.getElementById('tour') }; });
    check('แบบสอบถาม: คำตอบลงข้อมูลจริง (ซ่อนวิชา · เพิ่มวิชา · ปุ่มพูดเริ่มที่ "ฉันพูดเอง") · เข้าหน้าแรกเลย ไม่เปิดทัวร์ทับ', got.hidden.join() === 'เคมี' && got.extra
      && got.p.listen_mode !== 'teacher' && got.samples === 0 && got.p.onboarded === true && !got.ob && !got.tour, JSON.stringify(got));
    await op.evaluate(async () => { const s = window.__sabaii; await s.addSamples(); await s.setPref('display_name', 'มิ้นท์'); }); await wait(400);
    await op.evaluate(() => import('./src/features/tour.js').then(m => m.startTour()));
    // 0.23 สอนใช้งาน: ทำแบบสอบถามจบ → ทัวร์ทับแอปจริง · ส่องของจริงทีละฉาก · ฉากโน้ตดึงแผ่นลงเอง · จบแล้วกลับหน้าแรก ไม่โผล่ซ้ำ
    await op.waitForSelector('#tour .tr-card'); await wait(900);
    const scenes = await op.locator('.tr-dots i').count(), seen = [];
    for (let k = 0; k < scenes; k++) {
      seen.push(await op.evaluate(() => [document.getElementById('tour').dataset.scene, document.body.classList.contains('note-mode')].join(':')));
      await op.click('#tour-next'); await wait(k === scenes - 1 ? 500 : 950);
    }
    // 0.57.33 แผ่นครึ่งจอที่มีงาน = หน้าโน้ตแล้ว (รูป + การ์ดงาน) → ฉาก pull อยู่ในหน้าโน้ตตั้งแต่ครึ่งจอ
    check('สอนใช้งาน: 10 ฉาก · มีฉากปุ่มคลังโน้ต (มีงานตัวอย่าง) · ฉากโน้ตอยู่ในหน้าโน้ตจริง · จบแล้วปิดเอง กลับหน้าแรก · จำว่าดูแล้ว', scenes === 10
      && seen.join() === 'intro:false,add:false,add2:false,list:false,pull:true,lib:true,start:true,clock:true,nav:false,end:false'
      && !(await op.locator('#tour').count()) && await op.evaluate(() => window.__sabaii.state.prefs.toured === true && !window.__ui.homeState().noteMode), seen.join());
    // ทุกสถานะ: ชื่องาน + ปุ่มอยู่ในแผ่นล่างครบ ไม่ล้น (จอ 320 และ 390) · 0.70.3 ธีมเดียว
    await op.evaluate(() => window.__ui.setSnap(0)); await wait(700);
    const tid = await op.evaluate(() => window.__ui.homeState().pages[0]);
    const bad = [];
    for (const w of [320, 390]) {
      await op.setViewportSize({ width: w, height: w === 320 ? 640 : 844 }); await wait(200);
      for (const v of ['clean']) for (const st of ['todo', 'doing', 'done']) {
        await op.evaluate(([id, st]) => window.__sabaii.patchTask(id, st === 'todo' ? { status: 'todo' } : st === 'doing' ? { status: 'doing', started_at: new Date().toISOString(), paused_at: null, paused_ms: 0 } : { status: 'done', spent_sec: 600 }), [tid, st]);
        await op.evaluate(id => window.__ui.openNotes(id), tid); await wait(450);
        const r = await op.evaluate(() => { const sh = document.getElementById('sheet').getBoundingClientRect(), pn = document.getElementById('pane-note');
          const out = [...pn.querySelectorAll('button, h2')].filter(el => { const b = el.getBoundingClientRect(); return b.width && (b.bottom > sh.bottom - 2 || b.right > sh.right + 1 || b.left < sh.left - 1); }).length;
          return { out, h2: pn.querySelector('h2')?.textContent || '', over: document.documentElement.scrollWidth - innerWidth }; });
        if (r.out || !r.h2 || r.over > 0) bad.push(`${w}px ${v}/${st}: ${JSON.stringify(r)}`);
      }
    }
    await op.evaluate(id => window.__sabaii.patchTask(id, { status: 'todo' }), tid);
    check('หน้าโน้ต 3 สถานะ: ชื่องานและปุ่มอยู่ในแผ่นครบ (จอ 320 และ 390)', bad.length === 0, bad.join(' | '));
    await op.setViewportSize({ width: 390, height: 844 });
    // หน้าฉัน: ไม่มีให้เลือกธีมโน้ตแล้ว (0.70.3) · ทำแบบสอบถามใหม่ได้ (ค่าเดิมเติมไว้ให้)
    await op.evaluate(() => window.__ui.setSnap(2)); await wait(500);
    await op.evaluate(() => { location.hash = '#/me/set'; }); await wait(500);
    await op.evaluate(() => window.__sabaii.setPref('note_theme', 'night')); await wait(300);
    check('ฉัน: ไม่มีแถว "ธีมโน้ต" · ค่าธีมเก่าที่ค้างอยู่ไม่มีผล หน้าโน้ตเป็นธีมเรียบ', (await op.locator('.list-btn', { hasText: 'ธีมโน้ต' }).count()) === 0
      && await op.evaluate(() => document.body.classList.contains('nt-clean') && !document.body.classList.contains('nt-night')));
    await op.locator('.list-btn', { hasText: 'ดูวิธีใช้แอป' }).click(); await op.waitForSelector('#tour .tr-card'); await wait(700);
    check('ฉัน: "ดูวิธีใช้แอป" เปิดทัวร์ที่หน้าแรก · Esc = ข้าม', await op.evaluate(() => location.hash === '#/home')
      && await op.keyboard.press('Escape').then(() => wait(500)).then(() => op.locator('#tour').count()) === 0);
    await op.evaluate(() => { location.hash = '#/me/set'; }); await wait(500);
    await op.locator('.list-btn', { hasText: 'ข้อมูลของฉัน' }).click(); await wait(450);
    await op.locator('.list-btn', { hasText: 'ตอบแบบสอบถามเริ่มต้นใหม่' }).click(); await wait(700);
    await op.locator('#ob-next').click(); await wait(350);
    check('ฉัน: ทำแบบสอบถามใหม่ → ชื่อเดิมเติมไว้ · ข้าม = ไม่เปลี่ยนอะไร', (await op.inputValue('#ob-name')) === 'มิ้นท์'
      && await op.locator('#ob-skip').click().then(() => wait(400)).then(() => op.evaluate(() => !document.getElementById('onboard') && window.__sabaii.state.prefs.display_name === 'มิ้นท์')));
    await octx.close();
  }

  // 0.22 ปุ่มนาฬิกาในหน้าโน้ต (เสิร์ฟผ่าน https://sabaii-hand.test)
  {
    const hctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await hctx.route('https://sabaii-hand.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (/[\\/]$/.test(f)) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const hp = await hctx.newPage();
    hp.on('pageerror', e => errors.push('hand: ' + e.message));
    hp.on('console', m => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push('hand: ' + m.text()); });
    await hp.goto('https://sabaii-hand.test/#/home'); await hp.waitForSelector('#onboard'); await hp.click('#ob-skip'); await wait(300);
    await hp.evaluate(async () => { await window.__sabaii.addSamples(); const s = window.__sabaii; const id = s.state.tasks.find(t => t.title.startsWith('แบบฝึกหัดบทที่ 3')).id; await s.addAttachment(id, { kind: 'text', text: 'โน้ตที่สอง' }); }); await wait(400);
    // ปุ่มนาฬิกา (ตั้งเตือนงานนี้) อยู่มุมขวาบน
    const clockOpacity = () => hp.evaluate(() => +getComputedStyle(document.getElementById('note-clock')).opacity);
    const hiddenAtHome = (await clockOpacity()) === 0;
    await hp.evaluate(() => window.__ui.setSnap(0)); await wait(700);
    check('หน้าโน้ต: ไม่มีปุ่มมือแล้ว · ปุ่มนาฬิกาโผล่เฉพาะตอนดูโน้ต', hiddenAtHome && (await clockOpacity()) === 1 && !(await hp.locator('#note-hand').count()));
    await hctx.close();
  }

  check('ไม่มี error ใน console', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter(r => !r.ok).length;
  console.log(`\nรวม ${results.length - fail}/${results.length} ผ่าน`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
