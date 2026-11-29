// 0.18 แม่แบบหน้า + สติกเกอร์
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/domain/pages.js';
import { TEMPLATES, buildTemplate, applyTemplate, STICKERS, stickerText } from '../src/domain/templates.js';

test('ทุกแม่แบบ: อยู่ในหน้ากระดาษ · มีป้ายแก้ได้ · เส้นเชื่อมติดรูปทรงที่มีจริง · id ไม่ซ้ำ', () => {
  for (const t of TEMPLATES) {
    const b = buildTemplate(t.id);
    assert.ok(G.PAPERS[b.paper], t.id + ' กระดาษ');
    const ids = [...b.texts, ...b.shapes, ...b.lines].map(o => o.id);
    assert.equal(new Set(ids).size, ids.length, t.id + ' id ซ้ำ');
    for (const s of b.shapes) {
      assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= G.PAGE_W && s.y + s.h <= G.PAGE_H, `${t.id} ${s.v} เกินหน้า`);
      assert.ok(G.SHAPE_KINDS[s.k]);
    }
    for (const l of b.lines) for (const e of [l.a, l.b]) if (e.to) assert.ok(b.shapes.some(s => s.id === e.to), t.id + ' เส้นติดรูปที่ไม่มี');
  }
  assert.equal(buildTemplate('nope'), null);
});
test('ใช้แม่แบบซ้ำ = id ใหม่ทุกครั้ง · หน้าว่างเปลี่ยนกระดาษ · หน้ามีของเติมต่อไม่ทับ', () => {
  const a = buildTemplate('summary'), b = buildTemplate('summary');
  assert.notEqual(a.shapes[0].id, b.shapes[0].id);
  const empty = G.blankPage('b', 0, 'lined');
  const p1 = applyTemplate(empty, 'mindmap', true);
  assert.equal(p1.paper, 'blank'); assert.ok(p1.shapes.length && p1.lines.length && !G.isBlank(p1));
  const inked = { ...empty, texts: [{ id: 'x', x: 10, y: 10, w: 100, s: 30, c: '#000', v: 'เดิม' }] };
  const p2 = applyTemplate(inked, 'summary', false);
  assert.equal(p2.paper, 'lined'); assert.equal(p2.texts[0].v, 'เดิม'); assert.ok(p2.texts.length > 1);
  assert.equal(applyTemplate(empty, 'nope'), empty);
});
test('สติกเกอร์: วางกึ่งกลางที่ขอ · ไม่หลุดขอบหน้า', () => {
  assert.ok(STICKERS.every(g => g.items.length));
  const t = stickerText('⭐', 500, 700);
  assert.equal(t.v, '⭐'); assert.ok(Math.abs(t.x + t.w / 2 - 500) < 2);
  const edge = stickerText('สำคัญ', 990, 5, true);
  assert.ok(edge.x + edge.w <= G.PAGE_W && edge.y >= 10);
});
