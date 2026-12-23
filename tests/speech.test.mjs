// ครูพูดยาว ๆ → หลายงาน (src/domain/speech.js) · รัน: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { tasksFromSpeech, splitSpeech, addSpeech, joinHeard } from '../src/domain/speech.js';

const NOW = new Date(2026, 10, 18, 11, 48); // พ. 18 พ.ย. 2569
const SUBJ = [{ id: 's_phy', name: 'ฟิสิกส์', aliases: ['ฟิสิก'] }, { id: 's_math', name: 'คณิตศาสตร์', aliases: ['คณิต', 'เลข'] }];
const run = t => tasksFromSpeech(t, { now: NOW, subjects: SUBJ });

test('ครูสั่ง 2 งานในประโยคเดียว → 2 งาน + วัน/เวลา + ประโยคที่ครูพูด', () => {
  const r = run('โอเค วันนี้พอแค่นี้ การบ้านนะ แบบฝึกหัด 4.3 ข้อ 1 ถึง 15 ไม่ต้องทำข้อ 9 นะ ส่งวันศุกร์ก่อนแปดโมง แล้วก็อาทิตย์หน้าสอบย่อยบทที่ 4 วันอังคาร ออกเรื่องโพรเจกไทล์กับวงกลม 10 คะแนน');
  assert.equal(r.length, 2);
  assert.equal(r[0].title, 'แบบฝึกหัด 4.3 ข้อ 1–15 ไม่ต้องทำข้อ 9');
  assert.equal(r[0].due_date, '2026-11-20');
  assert.equal(r[0].due_time, '08:00');
  assert.match(r[0].raw, /ไม่ต้องทำข้อ 9/);
  assert.equal(r[1].type, 'exam');
  assert.equal(r[1].due_date, '2026-11-24', '"อาทิตย์หน้า … วันอังคาร" = อังคารของสัปดาห์หน้า');
  assert.match(r[1].title, /^สอบย่อยบทที่ 4/);
});
test('คำพูดทั่วไปที่ไม่ใช่งาน → ไม่ได้งาน', () => {
  assert.deepEqual(run('โอเคทุกคน วันนี้พอแค่นี้นะครับ'), []);
  assert.deepEqual(run(''), []);
});
test('ท่อนที่มีแค่วันส่ง → ต่อท้ายงานก่อนหน้า ไม่เป็นงานใหม่', () => {
  const r = run('การบ้านคณิตทำใบงาน 9 แล้วก็ส่งวันศุกร์นะ');
  assert.equal(r.length, 1);
  assert.equal(r[0].subject_id, 's_math');
  assert.equal(r[0].due_date, '2026-11-20');
});
test('ช่วงหน้า/ข้อ เขียนสั้นลง · ของที่ต้องเอามาเป็นงาน · "คิดเลข" ไม่ใช่วิชาคณิต', () => {
  const r = run('อ่านหน้า 40 ถึง 52 มาก่อนคาบหน้า อย่าลืมเอาเครื่องคิดเลขมาวันพฤหัส');
  assert.equal(r.length, 2);
  assert.match(r[0].title, /หน้า 40–52/);
  assert.equal(r[0].due_date, null, 'ไม่บอกวัน = ไม่เดา');
  assert.equal(r[1].title, 'เอาเครื่องคิดเลขมา');
  assert.equal(r[1].due_date, '2026-11-19');
  assert.equal(r[1].subject_id, null);
});
test('splitSpeech ตัดที่คำเชื่อม', () => {
  assert.deepEqual(splitSpeech('ทำ A แล้วก็ทำ B อีกอย่างทำ C'), ['ทำ A', 'ทำ B', 'ทำ C']);
});

// 0.20 จดตอนครูสอน: เนื้อหาที่ครูสอนไม่กลายเป็นงาน · เก็บเฉพาะท่อนสั่งงาน
import { tasksFromLecture, assignmentPart } from '../src/domain/speech.js';
test('ฟังครูทั้งคาบ → เฉพาะงานที่ครูสั่ง', () => {
  const now = new Date('2026-11-29T10:00:00+07:00');
  assert.deepEqual(tasksFromLecture('ไมโทคอนเดรียเป็นแหล่งสร้างพลังงานของเซลล์', { now }), []);
  assert.equal(assignmentPart('เนื้อหายาว ๆ'), '');
  const a = tasksFromLecture('วันนี้เรียนเรื่องไกลโคไลซิสเกิดในไซโทพลาซึม การบ้านทำรายงานระบบหายใจส่งวันศุกร์', { now });
  assert.equal(a.length, 1);
  assert.equal(a[0].title, 'ทำรายงานระบบหายใจ');
  assert.equal(a[0].due_date, '2026-12-04');
  const b = tasksFromLecture('โอเคทุกคน การบ้านแบบฝึกหัดหน้า 20 ส่งพรุ่งนี้ แล้วก็สอบย่อยบทที่ 3', { now });
  assert.deepEqual(b.map(d => d.type), ['homework', 'exam']);
});

test('0.91 แก้ข้อความระหว่างฟัง: ที่แก้ไว้อยู่ครบ คำที่ได้ยินต่อมาต่อท้าย', () => {
  assert.equal(addSpeech('', '', 'คณิต ใบงาน 7'), 'คณิต ใบงาน 7');
  assert.equal(addSpeech('เดิม', '', 'คณิต'), 'เดิม คณิต');
  assert.equal(addSpeech('อังกฤษ worksheet 5 หน้า 12', 'อังกฤษ เวิร์คชีท 5', 'อังกฤษ เวิร์คชีท 5 ส่งวันจันทร์'), 'อังกฤษ worksheet 5 หน้า 12 ส่งวันจันทร์');
  assert.equal(addSpeech('เลข ใบงาน 7', 'คณิต ใบงาน เจ็ด', 'คณิต ใบงาน 7'), 'เลข ใบงาน 7', 'ตัวถอดเสียงแก้คำของตัวเอง = ไม่มีคำใหม่');
  assert.equal(addSpeech('เลข หน้า 1', 'คณิต หน้า 1', 'คณิต หน้า 12 ส่งศุกร์'), 'เลข หน้า 12 ส่งศุกร์', 'พูดเลขยังไม่จบ');
  assert.equal(addSpeech('แก้แล้ว', 'page 15', 'page 18 due friday'), 'แก้แล้ว 18 due friday', 'ไม่ตัดกลางตัวเลข');
  assert.equal(addSpeech('ลบหมด', 'ก', 'ก'), 'ลบหมด'); assert.equal(addSpeech('', 'ก ข', 'ก ข ค'), 'ค', 'ลบทิ้งแล้วพูดต่อ');
});

test('0.93 Chrome บน Android ส่งชิ้นที่โตขึ้น: พูดครั้งเดียวต้องได้ข้อความรอบเดียว', () => {
  assert.equal(joinHeard(['คณิต', 'คณิต ใบงาน', 'คณิต ใบงาน 7 ส่งศุกร์']), 'คณิต ใบงาน 7 ส่งศุกร์');
  assert.equal(joinHeard(['คณิต ใบงาน 7', 'คณิตใบงาน 7', 'คณิต ใบงาน 7 ส่ง']), 'คณิต ใบงาน 7 ส่ง', 'เว้นวรรคไม่เหมือนกันก็นับว่าซ้ำ');
  assert.equal(joinHeard(['คณิต ใบงาน 7', ' อังกฤษ อ่านบท 3', ' อังกฤษ อ่านบท 3 ส่งจันทร์']), 'คณิต ใบงาน 7 อังกฤษ อ่านบท 3 ส่งจันทร์', 'ชิ้นท้ายโตขึ้นชิ้นเดียว');
  assert.equal(joinHeard(['คณิต ใบงาน 7', 'ส่งวันศุกร์', '']), 'คณิต ใบงาน 7 ส่งวันศุกร์', 'คอมส่งเฉพาะคำใหม่ = ต่อท้ายตามเดิม');
  assert.equal(joinHeard(['ข้อ', '1', '12']), 'ข้อ 1 12', 'ตัวเลขตัวเดียวไม่ถือว่าซ้ำ'); assert.equal(joinHeard([]), '');
});
