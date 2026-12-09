// 0.50 ป้ายวิชา: ตัวหนังสืออ่านได้ ≥4.5:1 บนพื้นสีวิชาจาง 12% — ทุกสีตั้งต้น + สีที่ผู้ใช้อาจเลือกเอง (เหลืองสด)
import test from 'node:test';
import assert from 'node:assert/strict';

// kit.js แตะ window/history ตอนโหลด → ใส่ของปลอมพอให้ import ได้ในเทสต์ node
Object.assign(globalThis, {
  window: { addEventListener() {} }, addEventListener() {},
  document: { createElement: () => ({}), addEventListener() {} },
  history: { state: null, pushState() {}, replaceState() {} }, location: { hash: '' },
});
const { inkOf } = await import('../src/ui/kit.js');
const { SUBJECT_COLORS } = await import('../src/data/store.js');

const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const tint = h => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * .12 + 255 * .88).toString(16).padStart(2, '0')).join('');
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

test('0.50 inkOf: every subject colour reaches 4.5:1 on its own badge tint', () => {
  for (const c of [...SUBJECT_COLORS, '#69778F', '#FFD000', '#00FF66']) {
    const ink = inkOf(c);
    assert.ok(ratio(ink, tint(c)) >= 4.5, `${c} → ${ink} = ${ratio(ink, tint(c)).toFixed(2)}`);
  }
});
test('0.50 inkOf: a colour that already passes comes back unchanged', () => {
  assert.equal(inkOf('#0B1B4D'), '#0B1B4D');
});
