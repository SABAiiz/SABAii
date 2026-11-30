// ครูพูดยาว ๆ → หลายงาน (src/domain/speech.js) · รัน: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftsFromSpokenText, tasksFromSpeech, splitSpeech, tasksFromLecture, assignmentPart } from '../src/domain/speech.js';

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

test('คำอธิบายในห้องและการยกเลิกงานไม่กลายเป็นร่างงาน', () => {
  const opts = { now: NOW, subjects: SUBJ };
  const phrases = [
    'วันนี้จะอธิบายวิธีเขียนรายงานทางวิทยาศาสตร์ แล้วก็สอบถามข้อสงสัย',
    'วันนี้จะทำแบบฝึกหัดตัวอย่างไปพร้อมกันในห้อง',
    'เซลล์พืชทำหน้าที่สังเคราะห์แสง',
    'วันนี้ไม่มีการบ้านนะครับ',
    'วันนี้ไม่ต้องส่งใบงาน 7',
  ];
  for (const text of phrases) {
    assert.deepEqual(tasksFromLecture(text, opts), [], text);
    assert.deepEqual(run(text), [], text);
  }
  const homework = tasksFromLecture('วันนี้ไม่มีการบ้านคณิต แล้วก็การบ้านฟิสิกส์ทำใบงาน 7 ส่งศุกร์', opts);
  assert.equal(homework.length, 1);
  assert.equal(homework[0].subject_id, 's_phy');
  assert.equal(homework[0].due_date, '2026-11-20');
});

test('ท่อนสอบที่ระบุแค่วันยังเป็นร่างข้อสอบแยกจากงานก่อนหน้า', () => {
  const result = run('คณิต ทำใบงาน 7 ส่งพรุ่งนี้ แล้วก็สอบวันศุกร์');
  assert.deepEqual(result.map(d => [d.type, d.due_date]), [['homework', '2026-11-19'], ['exam', '2026-11-20']]);
});

test('โหมดพูดเองแยกสองวิชาจากประโยคเดียว แต่คงส่วนขยายของงานเดียว', () => {
  const opts = { now: NOW, subjects: SUBJ };
  const tasks = draftsFromSpokenText('คณิต ใบงาน 7 ส่งศุกร์ แล้วก็ฟิสิกส์ ทำแบบฝึก 8 ส่งจันทร์', opts);
  assert.deepEqual(tasks.map(d => [d.title, d.subject_id, d.due_date]), [
    ['ใบงาน 7', 's_math', '2026-11-20'], ['ทำแบบฝึก 8', 's_phy', '2026-11-23'],
  ]);
  const draft = draftsFromSpokenText('คณิต ใบงาน 7 แล้วก็ส่งศุกร์', opts);
  assert.equal(draft.length, 1);
  assert.equal(draft[0].due_date, '2026-11-20');
});
