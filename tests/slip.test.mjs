import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, STICKERS, STAMPS, W, MAX_ST, cleanLook, lookFor, keepLook, slipDue, wrapWords, FORMS, colorsOf, fadeColor, subjectTint, dueParts } from '../src/domain/slip.js';

const len = s => [...s].length;
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('ทุกสีของสลิปอ่านออก: บนหัวสลิป และบนกระดาษขาว', () => {
  for (const [k, [, head, , on, ink]] of Object.entries(COLORS)) {
    assert.ok(ratio(head, on) >= 4.5, `${k} หัว ${ratio(head, on).toFixed(2)}`);
    assert.ok(ratio('#FFFFFF', ink) >= 4.5, `${k} กระดาษ ${ratio('#FFFFFF', ink).toFixed(2)}`);
  }
  for (const [k, c] of Object.entries(STAMPS)) assert.ok(ratio('#FFFFFF', c) >= 4.5, k);
  for (const [k, [, c]] of Object.entries(STICKERS)) assert.ok(ratio('#FFFFFF', c) >= 1.9, `${k} ${ratio('#FFFFFF', c).toFixed(2)}`);
});
test('วันบนสลิปเป็นวันที่เต็ม ไม่ใช่ "พรุ่งนี้"', () => {
  assert.deepEqual(slipDue({ type: 'homework', due_date: '2026-12-25', due_time: '16:00' }), { label: 'กำหนดส่ง', day: 'วันศุกร์ 25 ธันวาคม 2569', time: '16:00 น.' });
  assert.deepEqual(slipDue({ type: 'exam', due_date: null, due_time: '09:00' }), { label: 'วันสอบ', day: 'ยังไม่กำหนดวัน', time: '' });
});
test('ตัดบรรทัดตามคำไทย ไม่มีตัวหาย ไม่เกินความกว้าง', () => {
  const s = 'ทำแบบฝึกหัดคณิตศาสตร์บทที่สามหน้ายี่สิบแล้วส่งครูก่อนเที่ยง', { lines, cut } = wrapWords(s, 18, len);
  assert.equal(cut, false); assert.equal(lines.join(''), s); assert.ok(lines.length > 2 && lines.every(l => len(l) <= 18));
  assert.ok(lines.every(l => !/^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(l)), 'สระหรือวรรณยุกต์ไม่ขึ้นต้นบรรทัด');
  const url = 'https://classroom.google.com/c/NjQ4MDkxMjM0NTY3/a/details'; assert.equal(wrapWords(url, 20, len).lines.join(''), url);
  assert.deepEqual(wrapWords('ก\n\n\n\nข', 10, len).lines, ['ก', '', 'ข']);
});
test('ข้อความยาวเกินโควตาลงท้ายด้วย … และยังไม่ล้นบรรทัด', () => {
  const { lines, cut } = wrapWords('อ่านหนังสือสอบวิชาชีววิทยาเรื่องเซลล์และการแบ่งเซลล์ให้จบทั้งบท', 14, len, 2);
  assert.equal(cut, true); assert.equal(lines.length, 2); assert.ok(lines[1].endsWith('…') && len(lines[1]) <= 14);
});
test('ค่าตกแต่งแปลก ๆ จากเครื่องอื่นไม่ทำให้สลิปพัง', () => {
  const k = cleanLook({ c: 'nope', p: 5, n: 9, m: 'ก'.repeat(500), pics: 'x', st: [{ i: 'star', x: 'z', y: -4, s: 99, r: 1e9 }, { i: '__proto__' }, null, { t: 'ด่วน', x: 5000, y: 10 }] });
  assert.equal(k.c, 'photo'); assert.equal(k.p, 'plain'); assert.equal(k.n, ''); assert.equal(k.m.length, 120); assert.equal(k.pics, null);
  assert.deepEqual(k.st, [{ i: 'star', x: W / 2, y: 0, s: 2.4, r: 180 }, { t: 'ด่วน', x: W, y: 10, s: 1, r: 0 }]);
  assert.equal(cleanLook({ st: Array(40).fill({ i: 'cat' }) }).st.length, MAX_ST); assert.equal(cleanLook(null).c, 'photo');
});
test('สี ลาย ชื่อ ใช้ต่อกับงานถัดไป · ข้อความกับสติกเกอร์อยู่กับงานเดิม · จำแค่ 24 งาน', () => {
  let s = keepLook(null, 'a', cleanLook({ c: 'pink', p: 'dots', n: 'นัท', m: 'สู้', st: [{ i: 'cat' }], pics: ['1'] }));
  const b = lookFor(s, 'b'); assert.deepEqual([b.c, b.p, b.n, b.m, b.st.length, b.pics], ['pink', 'dots', 'นัท', '', 0, null]);
  assert.deepEqual([lookFor(s, 'a').m, lookFor(s, 'a').st.length, lookFor(s, 'a').pics], ['สู้', 1, ['1']]);
  for (let i = 0; i < 40; i++) s = keepLook(s, 't' + i, lookFor(s, 't' + i));
  assert.equal(Object.keys(s.by).length, 24); assert.ok(s.by.t39 && !s.by.a);
  const full = cleanLook({ m: 'ก'.repeat(120), n: 'ก'.repeat(30), pics: Array(4).fill('x'.repeat(36)), st: Array(12).fill({ t: 'อย่าลืม', x: 1000.55, y: 3000.55, s: 1.25, r: -12 }) });
  let big = null; for (let i = 0; i < 40; i++) big = keepLook(big, 'x'.repeat(34) + i, full); assert.ok(Buffer.byteLength(JSON.stringify(big)) < 55000, String(Buffer.byteLength(JSON.stringify(big))));
});
test('0.99.37 แบบการ์ด: ของใหม่ = รูปอยู่บน สีตามรูป · งานที่แต่งไว้ตั้งแต่มีแต่สลิป = ยังเป็นสลิป', () => {
  assert.deepEqual([lookFor(null, 'a').f, lookFor(null, 'a').c], ['top', 'photo']);
  const old = { c: 'red', p: 'dots', n: 'นัท', by: { a: { c: 'red', p: 'dots' } } }; assert.deepEqual([lookFor(old, 'a').f, lookFor(old, 'a').c, lookFor(old, 'a').p], ['slip', 'red', 'dots']); assert.deepEqual([lookFor(old, 'b').f, lookFor(old, 'b').c, lookFor(old, 'b').n], ['top', 'photo', 'นัท']);
  const s = keepLook(null, 'a', cleanLook({ f: 'full', at: 'mid', bg: 'me:x1', to: 'มายด์', n: 'นัท' })), b = lookFor(s, 'b');
  assert.deepEqual([b.f, b.at, b.bg, b.n, b.to], ['full', 'mid', '', 'นัท', '']); assert.deepEqual([lookFor(s, 'a').to, lookFor(s, 'a').bg], ['มายด์', 'me:x1']);
  const bad = cleanLook({ f: 'constructor', at: 'x', bg: 'javascript:1', fy: 'z', c: '__proto__' }); assert.deepEqual([bad.f, bad.at, bad.bg, bad.fy, bad.c], ['top', 'low', '', 40, 'photo']);
  assert.equal(colorsOf(cleanLook({ f: 'slip' })), COLORS.blue); assert.equal(Object.keys(FORMS).length, 5); assert.equal(cleanLook({ bg: 't:words' }).bg, 't:words');
});
test('0.99.37 สีที่รูปจางลงไปหา: เข้มเสมอ ตัวหนังสือขาวอ่านชัดทุกรูป', () => {
  for (const c of [[255, 255, 255], [0, 0, 0], [250, 200, 40], [40, 180, 90], [150, 110, 80]]) { const f = fadeColor(Array(4 * 4).fill([...c, 255]).flat(), 4), k = colorsOf(cleanLook({}), f); assert.match(f, /^#[0-9A-F]{6}$/); assert.ok(ratio(f, '#FFFFFF') >= 12, `${c} ${f}`); assert.deepEqual([k[1], k[3]], [f, '#FFFFFF']); }
});
test('0.99.37 วันแบบใบปฏิทิน', () => {
  assert.deepEqual(dueParts({ type: 'homework', due_date: '2026-12-25', due_time: '16:00' }), { top: 'ส่งวันศุกร์', d: '25', month: 'ธันวาคม', short: 'ธ.ค. 69', year: '2569', time: '16:00 น.' });
  assert.equal(dueParts({ type: 'exam', due_date: '2026-12-25' }).top, 'สอบวันศุกร์'); assert.equal(dueParts({ type: 'activity', due_date: '2026-12-25' }).top, 'วันศุกร์'); assert.equal(dueParts({ due_date: null }), null);
});
test('0.99.37 งานไม่มีรูปใช้สีวิชา: ขาวอ่านออกทุกสี สีที่เสียใช้ฟ้าของแอป', () => {
  for (const c of ['#FFE066', '#0A6CF1', '#7C3AED', '#F5A623', '#ffffff']) { const { lit, deep } = subjectTint(c); assert.ok(ratio(lit, '#FFFFFF') >= 4.5, c); assert.ok(ratio(deep, '#FFFFFF') >= 14, c); }
  assert.deepEqual(subjectTint('javascript:1'), subjectTint(null));
});
