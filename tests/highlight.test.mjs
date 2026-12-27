import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight } from '../src/domain/highlight.js';
const hot = s => highlight(s).filter(x => x[1]).map(x => x[0]);
test('ขีดตรงข้อ หน้า บท และจำนวน', () => {
  assert.deepEqual(hot('ทำข้อ 1-8 แสดงวิธีทำทุกข้อ'), ['ข้อ 1-8', 'ทุกข้อ']);
  assert.deepEqual(hot('อ่านบทที่ 5 แล้วตอบคำถามท้ายบทข้อ 1, 3 และ 5'), ['บทที่ 5', 'ข้อ 1, 3 และ 5']);
  assert.deepEqual(hot('อ่านหน้า 84–86 สรุป 5 บรรทัด'), ['หน้า 84–86', '5 บรรทัด']);
  assert.deepEqual(hot('Read pages 12-15 and write 5 sentences'), ['pages 12-15', '5 sentences']);
});
test('ไม่ขีดมั่ว ไม่เกิน 3 ที่ และข้อความครบเหมือนเดิม', () => {
  assert.deepEqual(hot('ท่องสูตรพื้นที่ผิว'), []); assert.deepEqual(hot('ตอบ 3 คำถาม'), []); assert.deepEqual(hot('นำเสนอหน้าชั้น'), []);
  const s = 'ข้อ 1 ข้อ 2\nข้อ 3 ข้อ 4'; assert.equal(hot(s).length, 3); assert.equal(highlight(s).map(x => x[0]).join(''), s); assert.deepEqual(highlight(''), []);
});
