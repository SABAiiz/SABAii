// thai-parse: วัน/เวลาจากข้อความ — กันบั๊กที่เคยเจอ (เวลาโดนอ่านเป็นปี · ดาวอังคาร = วันอังคาร · วันที่ไม่มีจริง ฯลฯ)
import test from 'node:test';
import assert from 'node:assert/strict';
import { findTime, findDate, parseTask } from '../src/domain/thai-parse.js';
import { parseRemind } from '../src/domain/remind-parse.js';
import { toYMD } from '../src/domain/dates.js';

const NOW = new Date(2026, 11, 2, 16, 40); // พ. 2 ธ.ค. 2569 16:40
const D = s => { const r = findDate(s, NOW); return r && toYMD(r.date); };
const T = s => { const r = findTime(s); return r && `${String(r.hh).padStart(2, '0')}:${String(r.mm).padStart(2, '0')}`; };

test('B1: a 2-digit time after "day month" is read as the year', () => {
  assert.equal(D('สอบ 20 ธ.ค. 13:00'), '2026-12-20');
  assert.equal(D('ส่ง 25 ธ.ค. 16.30'), '2026-12-25');
  assert.equal(D('สอบ 15 ม.ค. 10 โมง'), '2027-01-15');
  assert.equal(D('ส่ง ๒๕ ธ.ค. ๑๓.๐๐'), '2026-12-25');
});
test('B1b: reminder "20 ธ.ค. 10 โมง" is rejected as past', () => {
  const r = parseRemind('20 ธ.ค. 10 โมง', NOW);
  assert.ok(r.at, `got ${JSON.stringify(r)}`);
  assert.equal(toYMD(r.at), '2026-12-20');
});
test('B1c: title keeps the date text when a time follows the month', () => {
  assert.equal(parseTask('ส่ง 25 ธ.ค. 16.30 รายงาน', { now: NOW }).title, 'รายงาน');
});

test('B2: planet/moon words are read as weekdays and beat the real due day', () => {
  assert.equal(D('รายงานดาวอังคาร ส่งวันศุกร์'), '2026-12-04');
  assert.equal(D('วาดรูปดวงจันทร์ ส่งศุกร์'), '2026-12-04');
  assert.equal(D('วาดรูปดวงจันทร์'), null);
});

test('B3: "วันนี้" anywhere overrides the explicit due day', () => {
  assert.equal(D('ครูสั่งวันนี้ ส่งวันศุกร์'), '2026-12-04');
});

test('B4: exercise numbers like "1.10" become a due time', () => {
  assert.equal(T('คณิต แบบฝึกหัด 1.10 ส่งพรุ่งนี้'), null);
  assert.equal(T('ทำข้อ 2.15'), null);
});

test('B5: class "ม.4/2" is read as 4 Feb', () => {
  assert.equal(D('ส่งงานที่ห้อง ม.4/2'), null);
});

test('B6: impossible dates silently roll into the next month', () => {
  assert.equal(D('ส่ง 31 พ.ย.'), null);
  assert.equal(D('ส่ง 30 ก.พ.'), null);
});

test('B7: half-hour forms "บ่ายโมงครึ่ง" / "ทุ่มครึ่ง" lose the half hour', () => {
  assert.equal(T('ส่งบ่ายโมงครึ่ง'), '13:30');
  assert.equal(T('ส่งทุ่มครึ่ง'), '19:30');
});

import { tasksFromSpeech } from '../src/domain/speech.js';
test('speech: "อาทิตย์หน้า" + ดาวอังคาร ไม่ใช่วันอังคาร · วันศุกร์ = ศุกร์สัปดาห์หน้า', () => {
  const [t] = tasksFromSpeech('อาทิตย์หน้า ส่งรายงานดาวอังคาร วันศุกร์', { now: NOW });
  assert.equal(t.due_date, '2026-12-11');
});
