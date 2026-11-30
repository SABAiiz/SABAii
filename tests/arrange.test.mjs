// 0.21 จัดกลุ่ม · ชั้น · จัดตำแหน่ง · ล็อก · ครอป
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/domain/pages.js';

const box = (id, x, y, w = 100, h = 100, extra = {}) => ({ id, k: 'rect', x, y, w, h, r: 0, c: '#000', f: null, sw: 3, v: '', s: 30, ...extra });
const pg = shapes => ({ ...G.blankPage('b', 0), shapes });
const S = (...ids) => ({ ...G.emptySel(), shapes: ids });

test('จัดกลุ่ม: เลือกชิ้นเดียวได้ทั้งกลุ่ม · แยกกลุ่ม · ทำสำเนาได้กลุ่มใหม่', () => {
  let p = G.groupSel(pg([box('a', 0, 0), box('b', 200, 0), box('c', 400, 0)]), S('a', 'b'));
  assert.deepEqual(G.expandGroups(p, S('a')).shapes, ['a', 'b']);
  assert.equal(G.groupState(p, S('a', 'b')), 'one');
  assert.equal(G.groupState(p, S('a', 'c')), 'mixed');
  assert.equal(G.groupState(p, S('c')), 'none');
  const d = G.duplicateSel(p, S('a', 'b'));
  const copies = d.page.shapes.filter(o => d.sel.shapes.includes(o.id));
  assert.equal(new Set(copies.map(o => o.g)).size, 1);
  assert.notEqual(copies[0].g, p.shapes[0].g);
  p = G.ungroupSel(p, S('a', 'b'));
  assert.deepEqual(G.expandGroups(p, S('a')).shapes, ['a']);
});
test('ขึ้น/ลงทีละชั้น', () => {
  const p = pg([box('a', 0, 0), box('b', 0, 0), box('c', 0, 0)]);
  const order = q => G.ordered(q).map(x => x.o.id).join('');
  assert.equal(order(G.restackStep(p, S('a'), true)), 'bac');
  assert.equal(order(G.restackStep(p, S('c'), false)), 'acb');
  assert.equal(order(G.restackStep(p, S('c'), true)), 'abc');
});
test('จัดชิด/กระจาย: หลายชิ้นเทียบกันเอง · ชิ้นเดียวเทียบหน้า · กลุ่มขยับทั้งก้อน', () => {
  const p = pg([box('a', 50, 0), box('b', 300, 200), box('c', 120, 500)]);
  const L = G.alignSel(p, S('a', 'b', 'c'), 'left');
  assert.deepEqual(L.shapes.map(o => o.x), [50, 50, 50]);
  const T = G.alignSel(p, S('a', 'b'), 'top');
  assert.deepEqual(T.shapes.slice(0, 2).map(o => o.y), [0, 0]);
  const C = G.alignSel(p, S('b'), 'hcenter');
  assert.equal(C.shapes[1].x + 50, G.PAGE_W / 2);
  const g = G.groupSel(p, S('a', 'b'));
  const R = G.alignSel(g, S('a', 'b', 'c'), 'right'); // กลุ่ม a+b (ขวาสุด 400) ไม่ขยับภายในกลุ่ม · c ไปชิดขวา
  assert.equal(R.shapes[1].x - R.shapes[0].x, 250);
  const dist = G.distributeSel(pg([box('a', 0, 0), box('b', 150, 0), box('c', 800, 0)]), S('a', 'b', 'c'), 'x');
  assert.equal(dist.shapes[1].x, 400);
});
test('ล็อก: แตะไม่โดน วนเลือกไม่ติด · เลือกจากแผงได้', () => {
  const p = G.lockSel(pg([box('a', 0, 0, 100, 100, { f: 'tint' })]), S('a'), true);
  assert.equal(G.hitItem(p, 50, 50, 5), null);
  assert.equal(G.hitItem(p, 50, 50, 5, undefined, { locked: true })?.o.id, 'a');
  assert.deepEqual(G.lassoPick(p, [-10, -10, 200, -10, 200, 200, -10, 200]).shapes, []);
  assert.equal(G.isLocked(p, S('a')), true);
  assert.equal(G.isLocked(G.lockSel(p, S('a'), false), S('a')), false);
});
test('ครอป: ขยับขอบแล้วภาพไม่เลื่อน · ไม่เกินขอบรูปจริง · ขยายกลับเต็ม = ไม่มี cr', () => {
  const img = { id: 'i', x: 100, y: 100, w: 400, h: 200 };
  const c1 = G.cropTo(img, { x: 200, y: 100, w: 300, h: 200 });
  assert.deepEqual(c1.cr, [.25, 0, .75, 1]);
  assert.equal(c1.x, 200); assert.equal(c1.w, 300);
  assert.deepEqual(G.fullImageBox(c1), { x: 100, y: 100, w: 400, h: 200 });
  const c2 = G.cropTo(c1, { x: 0, y: 0, w: 900, h: 900 });
  assert.equal(c2.cr, undefined); assert.equal(c2.x, 100); assert.equal(c2.w, 400);
});

test('0.22.7 ของใหม่ขึ้นชั้นบนสุด: รูปที่แทรกไม่ไปอยู่ล่างสุด · ข้อความใหม่หลังจัดชั้นไม่หายไปใต้รูป', () => {
  const order = q => G.ordered(q).map(x => x.o.id).join(',');
  const txt = id => ({ id, x: 0, y: 0, w: 200, s: 30, c: '#000', v: id });
  const img = id => ({ id, x: 0, y: 0, w: 300, h: 300 });
  // หน้าเก่า (ไม่มี z เลย) = ลำดับเดิมไม่ขยับ
  let p = G.settleZ({ ...G.blankPage('b', 0), texts: [txt('t1')], shapes: [box('s1', 0, 0)] });
  assert.equal(order(p), 's1,t1');
  // แทรกรูป → บนสุด (เดิมไปอยู่ล่างสุดเพราะรูป = ชั้น 0)
  p = G.settleZ({ ...p, imgs: [img('i1')] });
  assert.equal(order(p), 's1,t1,i1');
  // จัดชั้น (ทุกชิ้นได้ z 0..n) แล้วเพิ่มข้อความใหม่ → ต้องอยู่บนรูป ไม่ซ่อนอยู่ข้างใต้
  p = G.restackStep(p, { ...G.emptySel(), texts: ['t1'] }, true);
  p = G.settleZ({ ...p, texts: [...p.texts, txt('t2')], strokes: [{ id: 'k1', c: '#000', w: 3, p: [0, 0, .5, 9, 9, .5] }] });
  assert.deepEqual(order(p).split(',').slice(-2).sort(), ['k1', 't2']);
  // หน้าที่ค้างอาการเดิม (ข้อความใหม่ไม่มี z ใต้รูป) เปิดแล้วข้อความกลับขึ้นมาบนรูป
  const stuck = { ...G.blankPage('b', 0), imgs: [{ ...img('i1'), z: 6 }], texts: [{ ...txt('t1'), z: 0 }, txt('lost')], shapes: [{ ...box('s1', 0, 0), z: 1 }] };
  assert.equal(order(stuck), 't1,s1,lost,i1'); // อาการเดิม: ข้อความใหม่ (ชั้น 4) อยู่ใต้รูป (ชั้น 6)
  assert.equal(order(G.settleZ(stuck)), 't1,s1,i1,lost');
  // ทำสำเนา = ชิ้นใหม่ขึ้นบนสุด (ไม่ซ้อนชั้นเดียวกับต้นฉบับ)
  const d = G.duplicateSel(G.settleZ(stuck), { ...G.emptySel(), texts: ['t1'] });
  const q = G.settleZ(d.page);
  assert.equal(G.ordered(q).at(-1).o.id, d.sel.texts[0]);
  // แม่แบบ (หลายชิ้นใหม่พร้อมกัน) ยังเรียงรูปใต้ข้อความเหมือนเดิม
  const tpl = G.settleZ({ ...G.settleZ(stuck), imgs: [...stuck.imgs, img('i2')], texts: [...G.settleZ(stuck).texts, txt('t3')] });
  assert.ok(G.ordered(tpl).findIndex(x => x.o.id === 'i2') < G.ordered(tpl).findIndex(x => x.o.id === 't3'));
});
