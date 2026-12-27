import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight, tidyLinks, inkOf } from '../src/domain/highlight.js';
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
test('เลขไทย เล่ม/หน้า และคำที่หน้าตาคล้ายแต่คนละความหมาย', () => {
  assert.deepEqual(hot('ทำข้อ ๑-๕ หน้า ๑๒'), ['ข้อ ๑-๕', 'หน้า ๑๒']); assert.deepEqual(hot('หนังสือเล่ม 2 หน้า 15'), ['หน้า 15']); assert.deepEqual(hot('เขียนตอบ 3 ข้อ 10 คะแนน'), ['3 ข้อ']);
  for (const s of ['คำสั่ง 1 ข้อความ', '3 รูปแบบ', '2 หน้าที่', '5 แผ่นดิน', 'หน้าที่ 3 อย่าง', 'เจอกันตอน 5 โมงเย็น', 'ตอน 10 โมง']) assert.deepEqual(hot(s), [], s);
});
test('ลิงก์ยาวเหลือชื่อเว็บ · สีวิชาขาวดำไม่กลืนกระดาษ', () => {
  assert.equal(tidyLinks('ดูที่ https://www.example.com/a/b?id=12 แล้วสรุป'), 'ดูที่ example.com แล้วสรุป');
  assert.equal(inkOf('#FFFFFF'), '#64748B'); assert.equal(inkOf('#1D1E21'), '#64748B'); assert.equal(inkOf('#E2453A'), '#E2453A'); assert.equal(inkOf(undefined), '#0A6CF1');
});
