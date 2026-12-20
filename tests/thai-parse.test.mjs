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

// 0.39 วางข้อความจาก LINE: ประโยคยาวหลายวิชา = หลายงาน · ข้อแบบอีโมจิ · ก๊อปทั้งแชต
import { draftsFromText } from '../src/domain/parse.js';
const SUBJ = [['s1', 'คณิตศาสตร์', ['คณิต', 'เลข']], ['s2', 'ภาษาไทย', ['ไทย']], ['s3', 'ภาษาอังกฤษ', ['อังกฤษ']], ['s4', 'วิทยาศาสตร์', ['วิทย์']], ['s8', 'สังคมศึกษา', ['สังคม']]]
  .map(([id, name, aliases]) => ({ id, name, aliases }));
const L = s => draftsFromText(s, { now: NOW, subjects: SUBJ }).map(d => [d.title, d.subject_id, d.due_date]);

test('LINE: one run-on sentence with three subjects = three tasks', () => {
  assert.deepEqual(L('พรุ่งนี้ส่งการบ้านคณิตหน้า 20 ไทยเขียนเรียงความ 1 หน้าส่งศุกร์ แล้วก็อังกฤษท่องศัพท์ 20 คำสอบจันทร์'), [
    ['หน้า 20', 's1', '2026-12-03'], ['เขียนเรียงความ 1 หน้า', 's2', '2026-12-04'], ['ท่องศัพท์ 20 คำสอบ', 's3', '2026-12-07']]);
});
test('LINE: a leading due day applies to every task that has none', () => {
  assert.deepEqual(L('พรุ่งนี้ส่ง คณิตหน้า 20 ไทยใบงาน 3'), [['หน้า 20', 's1', '2026-12-03'], ['ใบงาน 3', 's2', '2026-12-03']]);
});
test('LINE: emoji bullets and a header line', () => {
  assert.deepEqual(L('📢 แจ้งการบ้าน\n1️⃣ คณิต ใบงาน 7 ส่งพน.\n2️⃣ สังคม ทำแผนที่ ส่งศุกร์\n📌 วิทย์ สอบย่อยบท 2 วันจันทร์').map(x => x[0]),
    ['ใบงาน 7', 'ทำแผนที่', 'สอบย่อยบท 2']);
});
test('LINE: copied chat log drops time and sender', () => {
  assert.deepEqual(L('2026.12.02 Wednesday\n10:32\tมิ้นท์\tการบ้านคณิตหน้า 45 ส่งพรุ่งนี้\n10:33\tมิ้นท์\tไทยอ่านบท 5 ส่งศุกร์'),
    [['หน้า 45', 's1', '2026-12-03'], ['อ่านบท 5', 's2', '2026-12-04']]);
});
test('LINE: a subject word inside a task is not a new task', () => {
  assert.equal(L('อังกฤษ แปลบทความเรื่องอาหารไทย ส่งศุกร์').length, 1);
  assert.equal(L('คณิต ทำข้อ 1-10 เฉพาะเลขคี่ ส่งพรุ่งนี้').length, 1);
  assert.equal(L('อังกฤษ เขียนเรียงความเกี่ยวกับสังคมไทย ส่งศุกร์').length, 1);
  assert.equal(L('ไทย อ่านหนังสือ คณิต').length, 1);
  assert.deepEqual(L('การบ้านวันนี้ คณิตหน้า 20').map(x => x[0]), ['หน้า 20']);
});

// 0.53.68 วัน/เวลาที่เคยผิด (ศ. 11 ธ.ค. 2569 10:00)
const FRI = new Date(2026, 11, 11, 10, 0);
const DF = (s, now = FRI) => { const r = findDate(s, now); return r && toYMD(r.date); };
test('0.53.68 "X หน้า" = วัน X ของสัปดาห์หน้า (สัปดาห์เริ่มจันทร์) · "X นี้" นับวันนี้', () => {
  assert.equal(DF('ส่งจันทร์หน้า'), '2026-12-14');
  assert.equal(DF('ส่งวันอังคารหน้า'), '2026-12-15');
  assert.equal(DF('ส่งศุกร์หน้า'), '2026-12-18');
  assert.equal(DF('ส่งจันทร์หน้า', new Date(2026, 11, 13)), '2026-12-14');
  assert.equal(DF('ส่งพุธหน้า', new Date(2026, 11, 9)), '2026-12-16');
  assert.equal(DF('ส่งวันศุกร์นี้'), '2026-12-11');
  assert.equal(DF('เสาร์นี้'), '2026-12-12');
  assert.equal(DF('ส่งศุกร์'), '2026-12-18'); // งานพิมพ์เฉย ๆ วันเดียวกับวันนี้ = สัปดาห์หน้า (เหมือนเดิม)
  assert.equal(DF('ส่งศุกร์หน้า 20'), '2026-12-18');
});
test('0.53.68 ตัวเลขหลังเดือนไม่ใช่ปี ถ้าไม่ใช่ 60–99/25xx/20xx หรือตามด้วยลักษณนาม', () => {
  assert.equal(DF('คณิต ส่ง 15 ธ.ค. 20 ข้อ'), '2026-12-15');
  assert.equal(parseTask('คณิต ส่ง 15 ธ.ค. 20 ข้อ', { now: FRI }).due_date, '2026-12-15');
  assert.equal(DF('ส่ง 15 ธ.ค. 70 ข้อ'), '2026-12-15');
  assert.equal(DF('ส่ง 2 ม.ค. 70'), '2027-01-02');
  assert.equal(DF('ส่ง 14 ธ.ค. 2569'), '2026-12-14');
  assert.equal(DF('ส่ง 14 ธ.ค. 2027'), '2027-12-14');
});
test('0.53.68 ไม่บอกปี: ย้อนไม่เกิน ~2 เดือน = ปีนี้ (เลยกำหนด) · เก่ากว่านั้น = ปีหน้า', () => {
  assert.equal(DF('ส่ง 28 ธ.ค.', new Date(2027, 0, 3)), '2026-12-28');
  assert.equal(DF('ส่ง 2 ม.ค.', new Date(2026, 11, 28)), '2027-01-02');
  assert.equal(DF('ส่ง 1 ต.ค.'), '2027-10-01');
  assert.equal(DF('ส่ง 1 พ.ย.'), '2026-11-01');
  assert.equal(DF('ส่ง 29 ก.พ.', new Date(2027, 0, 10)), null);
});
test('0.53.68 "วันที่ N": 1–31 · ไม่ล้นไปเดือนถัดไป', () => {
  assert.equal(DF('ส่งวันที่ 31', new Date(2026, 10, 15)), '2026-12-31');
  assert.equal(DF('ส่งวันที่ 30', new Date(2027, 1, 10)), '2027-03-30');
  assert.equal(DF('ส่งวันที่ 5'), '2027-01-05');
  assert.equal(DF('ส่งวันที่ 11'), '2026-12-11');
  assert.equal(DF('ส่งวันที่ 0'), null);
  assert.equal(DF('ส่งวันที่ 45'), null);
});
test('0.53.68 สอบถาม/latest/contest ไม่ใช่สอบ', () => {
  assert.equal(parseTask('แบบฝึกหัด ถ้าไม่เข้าใจสอบถามครู ส่งพรุ่งนี้', { now: FRI }).type, 'homework');
  assert.equal(parseTask('essay latest version ส่งพรุ่งนี้', { now: FRI }).type, 'homework');
  assert.equal(parseTask('contest poster finally ส่งพรุ่งนี้', { now: FRI }).type, 'homework');
  assert.equal(parseTask('สอบย่อย ส่งพรุ่งนี้', { now: FRI }).type, 'exam');
  assert.equal(parseTask('English test พรุ่งนี้', { now: FRI }).type, 'exam');
  assert.equal(parseTask('final exam พรุ่งนี้', { now: FRI }).type, 'exam');
});
test('0.53.68 "ข้อ 1/2" "ห้อง 4/2" "ม. 4/2" ไม่ใช่วันที่', () => {
  assert.equal(DF('ทำข้อ 1/2 ถึง 5'), null);
  assert.equal(DF('ทำข้อ1/2'), null);
  assert.equal(DF('ห้อง 4/2 ทำแบบฝึกหัด'), null);
  assert.equal(DF('ส่งที่ ม. 4/2'), null);
  assert.equal(DF('ส่ง 18/12'), '2026-12-18');
});
test('0.53.68 เวลา: หกทุ่ม = 23:59 · ตี 12 = 00:00 · ex 3.15 ไม่ใช่เวลา', () => {
  assert.equal(T('ส่ง 6 ทุ่ม'), '23:59');
  assert.equal(T('หกทุ่ม'), '23:59');
  assert.equal(T('ห้าทุ่มครึ่ง'), '23:30');
  assert.equal(T('ตี 12'), '00:00');
  assert.equal(T('ตีห้าครึ่ง'), '05:30');
  assert.equal(T('คณิต ex 3.15 ส่งพรุ่งนี้'), null);
  assert.equal(T('ทำ Ex.3.15'), null);
  assert.equal(T('no. 2.10'), null);
  assert.equal(T('p.4.12'), null);
  assert.equal(T('stop 3.15'), '03:15');
});
test('0.53.68 "ศุกร์หน้า 2 ทุ่ม" = สัปดาห์หน้า ไม่ใช่หน้า 2', () => {
  assert.equal(DF('ส่งศุกร์หน้า 2 ทุ่ม'), '2026-12-18');
  assert.equal(DF('ส่งศุกร์หน้า 20:00'), '2026-12-18');
});

test('0.72 ประเภทจากข้อความ: สอบ · กิจกรรม · เตือนอื่นๆ', () => {
  const ty = s => parseTask(s, { now: NOW }).type;
  assert.equal(ty('สอบเก็บคะแนนคณิต ศุกร์'), 'exam');
  assert.equal(ty('ซ้อมกีฬาสี พรุ่งนี้ 4 โมงเย็น'), 'activity');
  assert.equal(ty('อย่าลืมเอาชุดพละมา พรุ่งนี้'), 'reminder');
  assert.equal(ty('เตือนจ่ายค่าบำรุง'), 'reminder');
  assert.equal(ty('ใบงาน 7 ส่งพรุ่งนี้'), 'homework');
});
