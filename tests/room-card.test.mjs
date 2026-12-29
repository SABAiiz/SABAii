// 0.99.48 การ์ดของห้องที่เลยวันแล้ว
import test from 'node:test';
import assert from 'node:assert/strict';
import { dueBeforeJoin, examPassed, isExamCard, offFeed } from '../src/domain/room-card.js';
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
test('ชื่อมีคำว่าสอบแต่มีของต้องส่ง = งาน ไม่หายเหมือนการสอบ', () => {
  for (const t of ['ส่งแก้สอบ', 'การบ้านเตรียมสอบกลางภาค', 'ใบงานเตรียมสอบ', 'สรุปติวสอบ', 'ค่าสอบ', 'ใบสมัครสอบ', 'โครงงาน final', 'final draft essay']) {
    assert.equal(isExamCard(t), false, t); assert.equal(offFeed(C(t, '2026-12-25'), T), false, t);
  }
  for (const t of ['สอบย่อยบทที่ 2', 'สอบกลางภาค', 'Quiz คำศัพท์', 'สอบแก้ตัว']) assert.equal(isExamCard(t), true, t);
});
test('งานก่อนเข้าห้อง: เฉพาะที่วันส่งผ่านไปก่อนวันที่เข้า', () => {
  const c = C('ใบงาน', '2026-12-20', { created_at: '2026-12-10T03:00:00Z' });
  assert.equal(dueBeforeJoin(c, T, '2026-12-22T05:00:00Z'), true);
  assert.equal(dueBeforeJoin(c, T, '2026-12-15T05:00:00Z'), false); // เข้าทันก่อนวันส่ง แล้วลืม = งานค้าง
  assert.equal(dueBeforeJoin(c, T, '2026-12-20T05:00:00Z'), false); // เข้าวันส่งพอดี
  assert.equal(dueBeforeJoin(c, T, null), false);
});
