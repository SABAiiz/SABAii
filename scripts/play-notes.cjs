// ภาพดิบของหน้าโน้ต (เรียกจาก play-shots.cjs) — แอปจริง ข้อมูลตัวอย่าง
const path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));

// โน้ตกระดาษที่ทำขึ้นเอง (แทนรูปที่นักเรียนถ่ายสมุดตัวเอง)
const dots = (a, r, c) => a.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
const cell = (bg, inner, cap, cap2) => `<figure><svg viewBox="0 0 200 170"><rect x="2" y="2" width="196" height="166" rx="18" fill="${bg}" stroke="#0B1B4D" stroke-width="2.6"/><path d="M100 14v122" stroke="#0B1B4D" stroke-width="3" stroke-dasharray="9 8"/>${inner}<path d="M66 152c22-5 44-5 68 0m-11-9l12 9-13 8" fill="none" stroke="#E45465" stroke-width="3.4" stroke-linecap="round"/></svg><b>${cap}</b><i>${cap2}</i></figure>`;
const PAPER = `<style>*{margin:0;box-sizing:border-box}body{width:430px}
.p{width:430px;height:900px;padding:112px 30px 0 34px;color:#0B1B4D;font-family:"Playpen Thai",Mali;background:#FFFDF6 repeating-linear-gradient(transparent 0 33px,#CFE0F2 33px 34.5px)}
h1{font-size:33px;line-height:1.25;font-weight:700}h1 span{background:linear-gradient(transparent 52%,#FFE14D 52% 92%,transparent 92%)}
em{font-style:normal;color:#0A6CF1;font-size:16px}.r{display:flex;gap:16px;margin:18px 0 14px}figure{flex:1;text-align:center}svg{display:block;width:100%}b{display:block;font-size:23px;margin-top:6px}i{font-style:normal;font-size:13.5px;color:#46547A}
li{font-size:22px;line-height:42px;list-style:none}li:before{content:"✓ ";color:#16B76A}u{text-decoration:none;color:#E45465}</style>
<div class="p"><em>ชีวะ บทที่ 2</em><h1><span>การลำเลียงสาร</span></h1><div class="r">${
  cell('#DDEBF8', dots([[22, 34], [40, 56], [28, 84], [52, 30], [62, 74], [46, 108], [76, 48], [78, 100], [24, 120], [130, 50], [160, 86], [138, 116]], 5.4, '#0A6CF1'), 'การแพร่', '')}${
  cell('#E0F5E8', dots([[22, 34], [40, 48], [30, 72], [58, 34], [52, 66], [74, 84], [38, 100], [66, 112], [20, 116], [120, 104]], 4, '#3E8FD0') + dots([[130, 36], [164, 54], [138, 76], [170, 96], [146, 120], [56, 86]], 9, '#16B76A'), 'ออสโมซิส', '')}</div>
<li>ทั้งคู่ <u>ไม่ใช้พลังงาน</u></li><li>ออสโมซิส = เฉพาะน้ำ</li></div>`;

module.exports = async ({ ctx, page, out, due }) => {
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
  await page.evaluate(() => window.__ui.setSnap(2)); await wait(700);
  await hide.evaluate(n => n.remove());
};
