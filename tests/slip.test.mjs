import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, STICKERS, STAMPS, W, MAX_ST, cleanLook, lookFor, keepLook, slipDue, wrapWords, FORMS, colorsOf, frameOf, photoColor, dueParts, inviteLines } from '../src/domain/slip.js';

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
  assert.equal(k.c, 'blue'); assert.equal(k.p, 'plain'); assert.equal(k.n, ''); assert.equal(k.m.length, 120); assert.equal(k.pics, null);
  assert.deepEqual(k.st, [{ i: 'star', x: W / 2, y: 0, s: 2.4, r: 180 }, { t: 'ด่วน', x: W, y: 10, s: 1, r: 0 }]);
  assert.equal(cleanLook({ st: Array(40).fill({ i: 'cat' }) }).st.length, MAX_ST); assert.equal(cleanLook(null).c, 'blue');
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
test('0.99.37 แบบการ์ด: ของใหม่ = จดหมาย · งานที่แต่งไว้ตั้งแต่มีแต่สลิป = ยังเป็นสลิป', () => {
  assert.equal(lookFor(null, 'a').f, 'letter'); assert.equal(lookFor({ c: 'red', by: { a: { c: 'red', p: 'dots' } } }, 'a').f, 'slip'); assert.equal(lookFor({ c: 'red', by: { a: { c: 'red' } } }, 'b').f, 'letter');
  const s = keepLook(null, 'a', cleanLook({ f: 'invite', fr: 'wave', bg: 'sky', to: 'มายด์', n: 'นัท' })), b = lookFor(s, 'b');
  assert.deepEqual([b.f, b.fr, b.bg, b.n, b.to], ['invite', 'wave', 'sky', 'นัท', '']); assert.equal(lookFor(s, 'a').to, 'มายด์');
  const bad = cleanLook({ f: 'constructor', fr: 'x', bg: 'javascript:1', fit: 9, pc: 'red', c: 'photo' }); assert.deepEqual([bad.f, bad.fr, bad.bg, bad.fit, bad.pc, bad.c], ['letter', null, '', 'show', '', 'blue']);
  for (const f of Object.keys(FORMS)) assert.ok(frameOf(cleanLook({ f }))); assert.equal(frameOf(cleanLook({ f: 'slip', fr: 'air' })), 'none');
});
test('0.99.37 สีจากรูป: ตัวหนังสือขาวบนการ์ดอ่านออกทุกรูป', () => {
  for (const t of ['rgb(155, 140, 39)', 'rgb(250, 250, 250)', 'rgb(0, 0, 0)', 'rgb(40, 180, 90)', null]) { const [, main, tint, on] = colorsOf(cleanLook({ c: 'photo', pc: photoColor(t) })); assert.ok(ratio(main, on) >= 4.5, `${t} ${main}`); assert.ok(ratio(tint, '#0B1B4D') >= 7); }
});
test('0.99.37 วันแยกช่อง และบรรทัดเชิญ', () => {
  assert.deepEqual(dueParts({ due_date: '2026-12-25', due_time: '16:00' }), { dow: 'วันศุกร์', d: '25', month: 'ธันวาคม', year: '2569', time: '16:00' }); assert.equal(dueParts({ due_date: null }), null);
  assert.deepEqual(inviteLines('homework', 'ไทย', ''), ['ขอเชิญ', 'ร่วมทำการบ้านวิชาไทย']); assert.deepEqual(inviteLines('exam', '', 'มายด์'), ['เรียนเชิญ มายด์', 'ร่วมชะตาสอบ']); assert.deepEqual(inviteLines('reminder', '', ''), ['ฝากเตือน', '']);
});
