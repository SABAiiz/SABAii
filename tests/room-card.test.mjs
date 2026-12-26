// 0.99.46 การ์ดของห้องที่เลยวันแล้ว
import test from 'node:test';
import assert from 'node:assert/strict';
import { examPassed, offFeed } from '../src/domain/room-card.js';
const T = '2026-12-26', C = (title, due_date, x = {}) => ({ title, due_date, status: 'todo', kind: 'task', ...x });
test('สอบ: พ้นวันสอบแล้วออกเลย · วันสอบยังอยู่', () => {
  assert.equal(examPassed(C('สอบภาษาอังกฤษ', '2026-12-25'), T), true);
  assert.equal(offFeed(C('สอบภาษาอังกฤษ', '2026-12-25'), T), true);
  assert.equal(offFeed(C('สอบภาษาอังกฤษ', T), T), false);
  assert.equal(examPassed(C('ใบสอบถามผู้ปกครอง', '2026-12-25'), T), false); // สอบถาม ≠ สอบ
});
test('การบ้าน: เลยเมื่อวานยังอยู่ · เลยครบ 24 ชม. ออก · กำลังทำ/ไม่มีวันส่งไม่ออก', () => {
  assert.equal(offFeed(C('ใบงาน', '2026-12-25'), T), false);
  assert.equal(offFeed(C('ใบงาน', '2026-12-24'), T), true);
  assert.equal(offFeed(C('ใบงาน', '2026-12-01', { status: 'doing' }), T), false);
  assert.equal(offFeed(C('ใบงาน', null), T), false);
});
test('นัด: พ้นวันแล้วออก และไม่นับเป็นสอบ', () => {
  const e = C('ติวสอบ', '2026-12-25', { kind: 'event' });
  assert.equal(offFeed(e, T), true); assert.equal(examPassed(e, T), false);
});
