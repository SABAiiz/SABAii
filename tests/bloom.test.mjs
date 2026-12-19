import { test } from 'node:test';
import assert from 'node:assert/strict';
const { shapeSdf, traceEdge, shapePath, Spring, TAG_ROOM, smin } = await import('../src/ui/bloom.js');
const { awayText } = await import('../src/domain/dates.js');
const S = { cx: 180, cy: 200, hw: 170, hh: 190, r: 26, tag: 1, tw: 96 };

test('the traced edge sits on the shape and reaches the middle, at every badge stage', () => {
  for (const tag of [0, .03, .1, .25, .5, .8, 1, 1.12]) for (const box of [{}, { hw: 40, hh: 20 }, { hw: 8, hh: 5 }]) {
    const s = { ...S, ...box, tag }, d = shapeSdf(s), pts = traceEdge(s);
    for (const [x, y] of pts.slice(0, -1)) assert.ok(Math.abs(d(x, y)) < .15, `tag ${tag} ${JSON.stringify(box)}: ${d(x, y)}`);
    assert.equal(pts.at(-1)[0], s.cx); assert.ok(pts.length < 900);
    assert.ok(!/NaN|Infinity/.test(shapePath(s)));
  }
});
test('the badge grows out of the box as one piece', () => {
  const topAt = tag => Math.min(...traceEdge({ ...S, tag }).map(p => p[1])), edge = S.cy - S.hh;
  assert.ok(Math.abs(topAt(0) - edge) < .2);
  let was = topAt(0); for (let t = .02; t <= 1; t += .02) { const y = topAt(t); assert.ok(y <= was + .2, 'never sinks back'); assert.ok(was - y < 4, `no jump at ${t}`); was = y; }
  assert.ok(Math.abs(edge - topAt(1) - TAG_ROOM) < 4);
  assert.ok(shapeSdf(S)(S.cx, edge - 1) < 0, 'joined, no gap under the badge');
  assert.equal(smin(3, 50, 20), 3);
});
test('springs settle and survive a frozen tab', () => {
  const s = new Spring(0); s.to = 100; s.step(90); assert.ok(Math.abs(s.x) < 100);
  let n = 0; while (!s.rest(.3) && n++ < 200) s.step(1 / 60); assert.equal(s.x, 100); assert.ok(n < 60);
});
test('days-away label', () => {
  assert.deepEqual(['2026-12-18', '2026-12-19', '2026-12-25', '2027-01-01', '2026-12-17', '2026-12-10'].map(d => awayText(d, '2026-12-18')), ['วันนี้', 'พรุ่งนี้', 'อีก 7 วัน', 'อีก 14 วัน', 'เมื่อวาน', '8 วันก่อน']);
});
