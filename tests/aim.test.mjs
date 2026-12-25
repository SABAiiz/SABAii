// 0.99.19 นับถอยหลังบนหน้าฉัน: เลือกเอง > สอบที่ใกล้ที่สุด
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// aim.js ต้องใช้หน้าเว็บ → ดึงเฉพาะส่วนที่เป็นฟังก์ชันล้วนมาทดสอบ
const src = readFileSync(new URL('../src/features/aim.js', import.meta.url), 'utf8');
const pure = src.slice(src.indexOf('const byDate'), src.indexOf('const later')).replace(/export /g, '');
const { countTask, countable } = new Function('isLive', pure + 'return { countTask, countable };')(t => !t.deleted_at);
const T = (id, type, due_date, x = {}) => ({ id, type, due_date, status: 'todo', ...x });
const td = '2026-12-25';
const list = [T('hw', 'homework', '2026-12-26'), T('e2', 'exam', '2027-01-09'), T('e1', 'exam', '2026-12-30'), T('old', 'exam', '2026-12-20'), T('nodate', 'exam', null), T('smp', 'exam', '2026-12-26', { source: 'sample' })];
test('ไม่ได้เลือก = สอบที่ใกล้ที่สุด (ไม่ใช่การบ้าน ไม่ใช่สอบที่ผ่านไปแล้ว)', () => assert.equal(countTask(list, td, null).id, 'e1'));
test('เลือกงานเอง = งานนั้น แม้ไม่ใช่สอบ', () => assert.equal(countTask(list, td, 'hw').id, 'hw'));
test('งานที่เลือกเสร็จ / ผ่านวัน / ลบแล้ว = กลับไปสอบที่ใกล้ที่สุด', () => {
  assert.equal(countTask(list.map(t => t.id === 'hw' ? { ...t, status: 'done' } : t), td, 'hw').id, 'e1');
  assert.equal(countTask(list, td, 'old').id, 'e1');
  assert.equal(countTask(list, td, 'gone').id, 'e1');
});
test('รายการให้เลือก: งานไม่มีวันอยู่ท้าย · ไม่มีงานตัวอย่าง', () => assert.deepEqual(countable(list, td).map(t => t.id), ['hw', 'e1', 'e2', 'nodate']));
