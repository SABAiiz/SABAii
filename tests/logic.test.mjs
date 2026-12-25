// 0.99.27 ตรวจตรรกะทั้งแอป: เทสต์กันบั๊กที่เจอรอบนี้กลับมา
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { remindBefore, makeTask, updateTask } from '../src/domain/tasks.js';
import { parseTask } from '../src/domain/thai-parse.js';
import { parseRemind } from '../src/domain/remind-parse.js';

const NOW = new Date(2026, 10, 18, 16, 0); // พ. 18 พ.ย. 69 16:00
const at = (...a) => new Date(...a).toISOString();
const due = text => { const t = parseTask(text, { now: NOW, subjects: [] }); return [t.due_date, t.title]; };
const remind = text => { const d = parseRemind(text, NOW).at; return d ? [d.getDate(), d.getHours(), d.getMinutes()] : null; };

test('เตือนก่อนส่ง: หนึ่งทุ่มวันก่อนส่ง → เลยแล้ว = 7 โมงวันส่ง → เลยหมด = ไม่ตั้ง (ไม่มีวันเป็นอดีต)', () => {
  assert.equal(remindBefore('2026-11-20', NOW), at(2026, 10, 19, 19));
  assert.equal(remindBefore('2026-11-19', NOW), at(2026, 10, 18, 19));
  assert.equal(remindBefore('2026-11-19', new Date(2026, 10, 18, 20)), at(2026, 10, 19, 7));
  assert.equal(remindBefore('2026-11-18', NOW), null);
  assert.equal(remindBefore(null, NOW), null);
});

test('เลื่อนวันส่ง: เวลาที่แอปตั้งให้ขยับตาม · เวลาที่ผู้ใช้ตั้งเองไม่ขยับ · แก้อย่างอื่นไม่แตะ', () => {
  const t = { ...makeTask({ title: 'ก', due_date: '2026-11-20' }), remind_at: at(2026, 10, 19, 19) };
  const auto = { ...t, remind_auto: true };
  assert.equal(updateTask(auto, { due_date: '2026-11-25' }, NOW.toISOString()).remind_at, at(2026, 10, 24, 19));
  assert.equal(updateTask(auto, { due_date: null }, NOW.toISOString()).remind_at, null);
  assert.equal(updateTask(auto, { title: 'ข' }, NOW.toISOString()).remind_at, t.remind_at);
  assert.equal(updateTask(t, { due_date: '2026-11-25' }, NOW.toISOString()).remind_at, t.remind_at);
});

test('"วันศุกร์ที่ 27" = วันที่ 27 ชื่องานไม่มีเศษ · วันไม่ตรงกัน = วันในสัปดาห์ตามเดิม', () => {
  assert.deepEqual(due('รายงาน ส่งวันศุกร์ที่ 27'), ['2026-11-27', 'รายงาน']);
  assert.deepEqual(due('รายงาน ส่งวันศุกร์ที่ 20'), ['2026-11-20', 'รายงาน']);
  assert.deepEqual(due('รายงาน ส่งวันศุกร์ที่ 4 ธันวาคม'), ['2026-12-04', 'รายงาน']);
  assert.deepEqual(due('รายงาน ส่งวันศุกร์'), ['2026-11-20', 'รายงาน']);
});

test('ชื่อเดือนแบบพูด "12 สิงหา" · ชื่อเต็มยังตัดหมด', () => {
  assert.deepEqual(due('พานไหว้แม่ ส่ง 12 สิงหา'), ['2027-08-12', 'พานไหว้แม่']);
  assert.deepEqual(due('พานไหว้แม่ ส่ง 12 สิงหาคม'), ['2027-08-12', 'พานไหว้แม่']);
  assert.deepEqual(due('รายงาน ส่ง 5 ธันวา'), ['2026-12-05', 'รายงาน']);
});

test('ตั้งเตือนด้วยคำพูด: ชั่วโมง + นาที · ตัวเลขเป็นคำทุกจำนวน', () => {
  assert.deepEqual(remind('อีก 1 ชั่วโมง 30 นาที'), [18, 17, 30]);
  assert.deepEqual(remind('อีกหนึ่งชั่วโมงสิบห้านาที'), [18, 17, 15]);
  assert.deepEqual(remind('อีก 1 ชั่วโมง'), [18, 17, 0]);
  assert.deepEqual(remind('อีกชั่วโมงครึ่ง'), [18, 17, 30]);
  assert.deepEqual(remind('อีกสิบสองนาที'), [18, 16, 12]);
  assert.deepEqual(remind('อีกสามสิบห้านาที'), [18, 16, 35]);
  assert.deepEqual(remind('สามทุ่มสิบห้า'), [18, 21, 15]);
  assert.deepEqual(remind('สามทุ่ม'), [18, 21, 0]);
  assert.deepEqual(remind('สองทุ่มครึ่ง'), [18, 20, 30]);
});

test('ตัวเลือกเวลาไม่ปัดนาทีทิ้ง (23:59 เคยกลายเป็น 23:00)', () => {
  assert.doesNotMatch(readFileSync(new URL('../src/features/pickers.js', import.meta.url), 'utf8'), /Math\.round\(mm \/ 5\)/);
});
