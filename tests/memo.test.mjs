// 0.20 โหมดท่องจำ
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoCovers, coverAt, coverColor, nextExam } from '../src/domain/memo.js';

const hl = (id, x0, x1, y, c = '#FFE14D') => ({ id, t: 'hl', c, w: 34, p: [x0, y, .5, x1, y, .5] });
const pen = (id, x0, x1, y) => ({ id, t: 'pen', c: '#000', w: 6, p: [x0, y, .5, x1, y, .5] });

test('ไฮไลต์ = แถบปิด · ปากกาธรรมดาไม่ปิด · สองเส้นติดกันบรรทัดเดียว = แถบเดียว · เรียงตามลำดับอ่าน', () => {
  const page = { strokes: [hl('b', 400, 600, 500), pen('p', 0, 900, 300), hl('a', 100, 300, 200), hl('a2', 310, 380, 205)], texts: [] };
  const cs = memoCovers(page);
  assert.equal(cs.length, 2);
  assert.deepEqual(cs[0].ids.sort(), ['a', 'a2']);
  assert.deepEqual(cs[1].ids, ['b']);
  assert.ok(cs[0].x0 < 100 && cs[0].x1 > 380);
});
test('ไฮไลต์คนละบรรทัด = คนละแถบ · ข้อความมีพื้นสี = แถบ · ข้อความว่างไม่นับ', () => {
  const page = { strokes: [hl('a', 100, 300, 200), hl('b', 100, 300, 260)], texts: [
    { id: 't1', x: 100, y: 600, w: 400, s: 40, c: '#000', v: 'V = IR', bg: '#D3ECFF' },
    { id: 't2', x: 100, y: 800, w: 400, s: 40, c: '#000', v: '  ', bg: '#D3ECFF' },
    { id: 't3', x: 100, y: 900, w: 400, s: 40, c: '#000', v: 'ไม่มีพื้น' }] };
  const cs = memoCovers(page);
  assert.equal(cs.length, 3);
  assert.equal(cs[2].ids[0], 't1');
  assert.equal(coverAt(cs, 300, 620)?.ids[0], 't1');
  assert.equal(coverAt(cs, 900, 900), null);
  assert.equal(coverColor('#ffe14d'), '#F2B705');
});
test('id ของแถบคงที่ (เปิดค้างไว้แล้ววาดเพิ่มก็ไม่หลุด)', () => {
  const p1 = { strokes: [hl('a', 100, 300, 200)], texts: [] };
  const p2 = { strokes: [hl('a', 100, 300, 200), hl('z', 700, 800, 900)], texts: [] };
  assert.equal(memoCovers(p1)[0].id, memoCovers(p2)[0].id);
});
test('สอบใกล้สุดของวิชา ภายใน 14 วัน', () => {
  const tasks = [
    { id: 1, type: 'exam', subject_id: 's', due_date: '2026-12-05', status: 'todo' },
    { id: 2, type: 'exam', subject_id: 's', due_date: '2026-12-02', status: 'todo' },
    { id: 3, type: 'exam', subject_id: 's', due_date: '2026-12-01', status: 'done' },
    { id: 4, type: 'homework', subject_id: 's', due_date: '2026-11-30', status: 'todo' },
    { id: 5, type: 'exam', subject_id: 'x', due_date: '2026-11-30', status: 'todo' },
  ];
  assert.deepEqual(nextExam(tasks, 's', '2026-11-29'), { task: tasks[1], days: 3 });
  assert.equal(nextExam(tasks, 's', '2026-12-20'), null);
  assert.equal(nextExam(tasks, null, '2026-11-29'), null);
});
