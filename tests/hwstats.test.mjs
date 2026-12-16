// 0.61 ภาพรวมการส่งงานในหน้าฉัน (hwStats ใน src/features/recap.js)
globalThis.window = globalThis; globalThis.addEventListener = () => {};
import test from 'node:test';
import assert from 'node:assert/strict';
const { hwStats } = await import('../src/features/recap.js');

test('hwStats: สัปดาห์นี้ · เดือนนี้ตรงเวลา/ช้า · 6 สัปดาห์ · เฉลี่ย · ไม่นับสอบ/ตัวอย่าง', () => {
  const T = (o) => ({ id: Math.random() + '', title: 'x', type: 'homework', status: 'todo', source: 'text', ...o });
const tasks = [
  T({ due_date: '2026-12-14', status: 'done', completed_at: '2026-12-13T05:00:00Z' }),          // this week, on time
  T({ due_date: '2026-12-16' }),                                                                  // this week open
  T({ due_date: '2026-12-10', status: 'done', completed_at: '2026-12-12T05:00:00Z' }),          // late, this month
  T({ due_date: '2026-12-11' }),                                                                  // overdue open
  T({ due_date: '2026-12-15', type: 'exam' }),                                                    // exam ignored
  T({ due_date: '2026-12-15', source: 'sample' }),                                                // sample ignored
];
const st = hwStats(tasks, '2026-12-16');
assert.equal(st.week.total, 2); assert.equal(st.week.done, 1);
assert.equal(st.month.n, 2); assert.equal(st.month.on, 1); assert.equal(st.month.late, 1);
assert.equal(st.weeks.length, 6); assert.equal(st.weeks[5].n, 0); assert.equal(st.weeks[4].n, 2);
assert.equal(st.late, 1); assert.equal(st.early, -0.5);

});
