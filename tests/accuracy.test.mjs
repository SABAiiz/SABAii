// 0.99.95 ความแม่นของตัวแกะข้อความห้ามถอยหลัง (ชุดข้อความ + เฉลยอยู่ใน tests/accuracy/) · ดูตัวเลขเต็ม: node tests/accuracy/score.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { score, SUBJECTS, NOW } from './accuracy/score.mjs';
import { draftsFromText, settleDrafts } from '../src/domain/parse.js';
import { draftsFromVoice, pickHeard, joinHeard } from '../src/domain/speech.js';
import { spokenNumbers } from '../src/domain/thai-words.js';

const opts = { now: NOW, subjects: SUBJECTS };
const titles = (s, f = draftsFromText) => f(s, opts).map(d => d.title);

test('ชุดฝึก: ไม่พลาดงานเลย และถูกทั้งข้อ ≥ 97%', () => { const r = score('train'); assert.equal(r.core, 100); assert.ok(r.all >= 97, `ได้ ${r.all}%`); });
test('ชุดสอบ: ไม่ต่ำกว่าที่วัดไว้ตอน 0.99.95 (87.0% · ไม่พลาดงาน 91.3%)', () => { const r = score('test'); assert.ok(r.all >= 87, `ได้ ${r.all}%`); assert.ok(r.core >= 91.3, `ได้ ${r.core}%`); });

test('ชื่องานธรรมดาต้องอยู่ครบ ไม่โดนตัดเป็นคำเกริ่น วัน หรือเลข', () => {
  for (const s of ['ชีวิตประจำวัน', 'การเอาชนะใจตนเอง', 'ศึกษาสถานะของสสาร', 'ข้อห้ามในห้องแลป', 'อ่านสามก๊ก', 'รูปสี่เหลี่ยมคางหมู', 'เก้าอี้ดนตรี', 'จันทบุรี', 'พุทธประวัติ', 'เสาธง', 'มีนาคม', 'มีดโกน',
    'จดหมายถึงแม่', 'เรียนพิเศษ', 'นักเรียนดีเด่น', 'แล้วแต่ครู', 'ไปหาหมอ', 'Monday blues', 'sun and moon', 'ด้วยรักและห่วงใย', 'หน้าที่พลเมือง', 'อ่านหนังสือ']) {
    assert.deepEqual(titles(s), [s]); assert.deepEqual(titles(s, draftsFromVoice), [s]);
  }
  assert.deepEqual(titles('สอบวันจันทร์: ฟิสิกส์ เคมี ชีวะ'), ['สอบ', 'สอบ', 'สอบ'], '"เคมี" ไม่ใช่ "เค" + "มี"');
});
test('เลขที่พูดเป็นคำ → ตัวเลข', () => {
  assert.equal(spokenNumbers('หน้าสี่สิบห้าข้อหนึ่งถึงสิบ'), 'หน้า 45 ข้อ 1–10');
  assert.equal(spokenNumbers('แบบฝึกหัดสองจุดสาม'), 'แบบฝึกหัด 2.3');
  assert.equal(spokenNumbers('หน้าร้อยยี่สิบ'), 'หน้า 120');
  assert.equal(spokenNumbers('ข้อห้าม สามารถ สี่เหลี่ยม หกล้ม'), 'ข้อห้าม สามารถ สี่เหลี่ยม หกล้ม');
});
test('ตัวถอดเสียงเสนอหลายแบบ → เลือกแบบที่เป็นเรื่องงาน แต่ไม่ทิ้งอันแรกถ้าดีพอกัน', () => {
  assert.equal(pickHeard(['คนิดใบงาน 7 ส่งวันศุกร์', 'คณิตใบงาน 7 ส่งวันศุกร์'], SUBJECTS, NOW), 'คณิตใบงาน 7 ส่งวันศุกร์');
  assert.equal(pickHeard(['คณิตใบงาน 7 ส่งวันศุกร์', 'ฟิสิกส์ใบงาน 7 ส่งวันศุกร์'], SUBJECTS, NOW), 'คณิตใบงาน 7 ส่งวันศุกร์');
  assert.equal(pickHeard(['สวัสดี'], SUBJECTS, NOW), 'สวัสดี'); assert.equal(pickHeard([], SUBJECTS, NOW), '');
  assert.equal(joinHeard(['คนิด', 'คนิด ใบงาน 7'], ['คณิต', '']), 'คนิด ใบงาน 7', 'Android: ชิ้นที่โตขึ้นยังแทนที่ของเดิม ไม่ซ้ำ');
  assert.equal(joinHeard(['คนิด', 'ใบงาน 7'], ['คณิต', '']), 'คณิต ใบงาน 7');
});
test('AI + ตัวแกะในเครื่อง: วันที่เขียนไว้ชัดเชื่อเครื่อง · ที่เหลือเชื่อ AI', () => {
  const local = draftsFromText('คณิต ใบงาน 7 ส่งศุกร์หน้า', opts), ai = (o = {}) => ({ title: 'ใบงานที่ 7', subject_id: 'math', type: 'homework', due_date: '2026-12-04', due_time: null, description: '• ทำลงสมุด', ...o });
  const [d] = settleDrafts([ai()], local);
  assert.equal(d.due_date, '2026-12-11', 'ศุกร์หน้า = ศุกร์ของสัปดาห์หน้า'); assert.equal(d.title, 'ใบงานที่ 7'); assert.equal(d.description, '• ทำลงสมุด');
  assert.equal(settleDrafts([ai()], draftsFromText('คณิต ใบงาน 7', opts))[0].due_date, '2026-12-04', 'เครื่องไม่เจอวัน = ใช้ของ AI');
  assert.deepEqual(settleDrafts([], local), local); assert.deepEqual(settleDrafts(undefined, local), local);
  const two = draftsFromText('คณิต หน้า 5 ส่งศุกร์\nไทย เรียงความ ส่งจันทร์', opts);
  assert.deepEqual(settleDrafts([ai({ subject_id: 'thai', due_date: null }), ai()], two).map(x => x.due_date), ['2026-12-07', '2026-12-04'], 'AI สลับลำดับ = จับคู่ด้วยวิชา');
});
