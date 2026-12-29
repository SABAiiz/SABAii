// ภาพดิบของหน้าโน้ต สมุด และการ์ดแชร์ (เรียกจาก play-shots.cjs) — แอปจริง ข้อมูลตัวอย่าง
const path = require('path'), fs = require('fs');
const wait = ms => new Promise(r => setTimeout(r, ms));

// โน้ตกระดาษที่ทำขึ้นเอง (แทนรูปที่นักเรียนถ่ายสมุดตัวเอง)
const dots = (a, r, c) => a.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
const cell = (bg, inner, cap, cap2) => `<figure><svg viewBox="0 0 200 170"><rect x="2" y="2" width="196" height="166" rx="18" fill="${bg}" stroke="#0B1B4D" stroke-width="2.6"/><path d="M100 14v122" stroke="#0B1B4D" stroke-width="3" stroke-dasharray="9 8"/>${inner}<path d="M66 152c22-5 44-5 68 0m-11-9l12 9-13 8" fill="none" stroke="#E45465" stroke-width="3.4" stroke-linecap="round"/></svg><b>${cap}</b><i>${cap2}</i></figure>`;
const PAPER = `<style>*{margin:0;box-sizing:border-box}body{width:430px}
.p{width:430px;height:900px;padding:112px 30px 0 34px;color:#0B1B4D;font-family:"Playpen Thai",Mali;background:#FFFDF6 repeating-linear-gradient(transparent 0 33px,#CFE0F2 33px 34.5px)}
h1{font-size:29px;line-height:1.25;font-weight:700}h1 span{background:linear-gradient(transparent 52%,#FFE14D 52% 92%,transparent 92%)}
em{font-style:normal;color:#0A6CF1;font-size:16px}.r{display:flex;gap:16px;margin:18px 0 14px}figure{flex:1;text-align:center}svg{display:block;width:100%}b{display:block;font-size:18px;margin-top:4px}i{font-style:normal;font-size:13.5px;color:#46547A}
li{font-size:17.5px;line-height:34px;list-style:none}li:before{content:"✓ ";color:#16B76A}u{text-decoration:none;color:#E45465}</style>
<div class="p"><em>ชีวะ บทที่ 2</em><h1><span>การลำเลียงสารผ่านเซลล์</span></h1><div class="r">${
  cell('#DDEBF8', dots([[22, 34], [40, 56], [28, 84], [52, 30], [62, 74], [46, 108], [76, 48], [78, 100], [24, 120], [130, 50], [160, 86], [138, 116]], 5.4, '#0A6CF1'), 'การแพร่', 'สารมาก → สารน้อย')}${
  cell('#E0F5E8', dots([[22, 34], [40, 48], [30, 72], [58, 34], [52, 66], [74, 84], [38, 100], [66, 112], [20, 116], [120, 104]], 4, '#3E8FD0') + dots([[130, 36], [164, 54], [138, 76], [170, 96], [146, 120], [56, 86]], 9, '#16B76A'), 'ออสโมซิส', 'น้ำมาก → น้ำน้อย')}</div>
<li>ทั้งคู่ <u>ไม่ใช้พลังงาน</u></li><li>ออสโมซิส = เฉพาะน้ำ</li><li><u>ออกสอบแน่!</u> ยกตัวอย่าง 2 ข้อ</li></div>`;

module.exports = async ({ ctx, page, out, W, H, DPR, due }) => {
  const save = async name => { await page.evaluate(() => { document.querySelector('#toast')?.classList.remove('show'); document.activeElement?.blur(); }); await wait(400); await page.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const lab = await ctx.newPage(); await lab.setViewportSize({ width: 430, height: 900 });
  await lab.goto('https://sabaii.test/src/styles/fonts.css');
  await lab.setContent('<link rel="stylesheet" href="https://sabaii.test/src/styles/fonts.css">' + PAPER); await lab.waitForLoadState('load'); await lab.evaluate(() => document.fonts.ready); await wait(500);
  const photo = (await lab.locator('.p').screenshot({ type: 'jpeg', quality: 94 })).toString('base64'); await lab.close(); await page.bringToFront();

  const id = await page.evaluate(async ([b64, due]) => {
    const st = window.__sabaii, [t] = await st.addTasks([{ title: 'สรุปการลำเลียงสาร', subject_name: 'ชีววิทยา', type: 'homework', due_date: due, due_time: '08:00', source: 'photo', draft_key: 'play-note' }]);
    const blob = await (await fetch('data:image/jpeg;base64,' + b64)).blob();
    await st.addAttachment(t.id, { kind: 'image', blob, thumbnail: blob, size: blob.size, mime_type: 'image/jpeg' });
    await st.addAttachment(t.id, { kind: 'text', text: 'ยกตัวอย่างการแพร่กับออสโมซิสอย่างละ 1 ข้อ ส่งในคาบ' });
    return t.id;
  }, [photo, due]); await wait(500);
  const hide = await page.addStyleTag({ content: '#toast, .t-plate { display: none !important; }' });
  await page.evaluate(id => window.__ui.openNotes(id), id); await wait(1300);
  await page.evaluate(() => window.__ui.setSnap(0)); await wait(900); await save('note');
  await page.evaluate(() => window.__ui.setSnap(1)); await wait(900); await save('note-mid');
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(700);

  // การ์ดแชร์: หน้าในแอป + ตัวการ์ดล้วน ๆ จากแบบต่าง ๆ
  const cards = [['แบบฝึกหัด 4.3', 'ป๊อปอัป', 'pop'], ['โครงงานวิทย์', 'สมุดกาง', 'book'], ['สรุปการลำเลียงสาร', 'สมุดในมือ', 'hand'], ['รายงานวรรณคดี', 'รูปอยู่บน', 'top']];
  for (const [title, look, name] of cards) {
    await page.evaluate(q => import('/src/features/slip.js').then(m => m.openSlip(window.__sabaii.state.tasks.find(t => t.title.startsWith(q)).id)), title);
    await page.waitForFunction(() => document.querySelector('.slp-paper canvas')?.height > 400); await wait(700);
    await page.locator('.slp-forms button', { hasText: look }).click(); await wait(1500);
    if (name === 'pop') await save('share');
    fs.writeFileSync(path.join(out, `card-${name}.png`), Buffer.from(await page.evaluate(() => document.querySelector('.slp-paper canvas').toDataURL('image/png').split(',')[1]), 'base64')); console.log('card', name);
    await page.locator('.modal .mhead .iconbtn').click(); await wait(700);
  }

  // สมุด: หน้าสรุปที่มีลายมือ ปากกาเน้น รูปทรง ลูกศร สติกเกอร์ (ของจริงในแอปทุกชิ้น)
  await page.evaluate(async () => {
    const st = window.__sabaii, G = await import('/src/domain/pages.js'), { openSketch } = await import('/src/features/sketch.js');
    const book = await st.addBook({ title: 'ชีววิทยา', paper: 'dots' }), pg = st.pagesOf(book.id)[0];
    const pen = (pts, c = '#0B1B4D', w = 6, t = 'pen') => ({ id: G.pid('s'), t, c, w, p: pts.flatMap(([x, y], i) => [x, y, .45 + .2 * Math.sin(i / 3)]) });
    const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    const ring = (cx, cy, rx, ry, k = 0) => curve(46, u => { const a = -2 + u * 6.7, z = 1 + .03 * Math.sin(a * 3 + k) + u * .03; return [cx + rx * z * Math.cos(a), cy + ry * z * Math.sin(a)]; });
    const line = (x0, y0, x1, y1, wob = 4) => curve(18, u => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + wob * Math.sin(u * 7)]);
    const box = (k, x, y, w, h, v, c, f = 'tint', s = 36) => ({ id: G.pid('h'), k, x, y, w, h, r: 0, c, f, sw: f === 'solid' ? 0 : 3, v, s });
    const text = (x, y, w, v, s, c = '#0B1B4D', o = {}) => ({ id: G.pid('t'), x, y, w, s, c, v, ...o });
    const dots = (list, r, c) => list.map(([x, y]) => pen(curve(12, u => [x + r * .5 * Math.cos(u * 6.6), y + r * .5 * Math.sin(u * 6.6)]), c, r));
    const cellA = ring(250, 640, 170, 150), cellB = ring(745, 640, 170, 150, 2);
    await st.savePage({ ...pg, paper: 'dots',
      texts: [text(60, 200, 880, 'การลำเลียงสาร', 74, '#0B1B4D', { b: true }), text(100, 820, 320, 'การแพร่', 46, '#0A6CF1', { b: true, al: 'c' }), text(585, 820, 320, 'ออสโมซิส', 46, '#0C8A50', { b: true, al: 'c' }),
        text(80, 1340, 600, 'ออกสอบ! ท่องให้ได้', 48, '#E45465', { b: true }), text(770, 1290, 160, '🔥', 110)],
      shapes: [box('round', 60, 320, 880, 110, 'สารเคลื่อนจากที่มาก ไปที่น้อย', '#0A6CF1', 'solid', 42), box('round', 60, 930, 425, 330, 'สารทุกชนิด\nเช่น กลิ่นน้ำหอม\nกระจายในห้อง', '#0A6CF1', 'tint', 38), box('round', 515, 930, 425, 330, 'เฉพาะน้ำ\nเช่น แช่ผักในน้ำ\nแล้วผักกรอบ', '#16B76A', 'tint', 38)], lines: [],
      strokes: [pen(line(62, 262, 560, 257, 3), '#FFE14D', 44, 'hl'), pen(cellA, '#0A6CF1', 8), pen(cellB, '#16B76A', 8),
        ...[0, 1, 2, 3, 4].flatMap(i => [pen(line(250, 520 + i * 52, 250, 548 + i * 52, 1), '#0B1B4D', 6), pen(line(745, 520 + i * 52, 745, 548 + i * 52, 1), '#0B1B4D', 6)]),
        ...dots([[140, 590], [175, 650], [130, 700], [200, 580], [205, 710], [170, 535], [215, 640], [320, 610], [350, 690]], 15, '#0A6CF1'), ...dots([[640, 590], [665, 660], [630, 700], [700, 570], [700, 720], [710, 640], [800, 720]], 13, '#0A6CF1'), ...dots([[800, 580], [850, 640], [810, 660], [865, 700]], 28, '#16B76A'),
        pen(curve(20, u => [205 + 110 * u, 470 - 30 * Math.sin(u * 3.1)]), '#E45465', 8), pen([[292, 446], [304, 456], [316, 470], [302, 476], [288, 482]], '#E45465', 8), pen(curve(20, u => [700 + 110 * u, 470 - 30 * Math.sin(u * 3.1)]), '#E45465', 8), pen([[787, 446], [799, 456], [811, 470], [797, 476], [783, 482]], '#E45465', 8),
        pen(line(84, 1412, 500, 1406, 5), '#E45465', 8)] });
    await openSketch(book.id, pg.id);
  }); await page.waitForSelector('#sk.in'); await wait(1300); await save('sketch');
  await page.locator('.sk-close').click(); await page.waitForSelector('#sk', { state: 'detached' }); await wait(500);
  await hide.evaluate(n => n.remove());
};
