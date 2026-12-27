// แบบสอบถาม: คำถามตามกลุ่ม · สรุปผลในหลังบ้าน (กฎล้วน ไม่ต่อฐานข้อมูล)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Q, flow } from '../study/questions.js';
import { survey, surveyCsv } from '../hub/stats.js';
const ids = (s, a) => flow(s, a).map(q => q.id), at = '2026-12-27T00:00:00Z', row = (answers, source = 'app', contact = null) => ({ at, source, answers, contact });

test('ถามตามคน: ในแอปไม่ถามว่าใช้ไหม · เลิกใช้ถามเหตุผล · ทุกข้อมีจริงและ id ไม่ซ้ำ', () => {
  assert.equal(new Set(Q.map(q => q.id)).size, Q.length); assert.equal(ids('app', {})[0], 'level'); assert.ok(ids('app', {}).includes('miss')); assert.equal(ids(null, {})[0], 'uses');
  assert.ok(ids(null, { uses: 'now' }).includes('miss')); assert.equal(ids('line', { uses: 'quit' })[1], 'quit'); assert.ok(!ids(null, { uses: 'never' }).includes('quit'));
  for (const u of ['now', 'quit', 'never']) { const f = flow(null, { uses: u }); assert.ok(f.every(Boolean) && f.length <= 11 && f.at(-1).id === 'contact'); }
});
test('สรุป: แยกกลุ่ม เปอร์เซ็นต์ถูก คนตอบน้อย = เตือนและไม่ขึ้นสีแดง', () => {
  const few = [row({ miss: 'no', less: 'new' }), row({ uses: 'now', miss: 'very', less: 'lots' }, 'line'), row({ uses: 'never', late: 'n2' }, null)], a = survey(few, 'app');
  assert.equal(a.n, 2); assert.equal(survey(few, 'out').n, 1); assert.equal(a.notes[0].k, 'ระวัง'); assert.match(a.notes.find(x => x.k === 'ขาดได้ไหม').t, /^50%/); assert.match(a.notes.find(x => x.k === 'ลืมส่งงาน').t, /^100%/); assert.ok(a.notes.every(x => !x.tone));
  const many = survey(Array.from({ length: 12 }, (_, i) => row({ miss: i < 3 ? 'very' : 'no', annoy: ['slow', 'slow', 'bug'], wtp: i ? 'w0' : 'w49' })), 'app');
  assert.equal(many.notes.find(x => x.k === 'ขาดได้ไหม').tone, 'low'); assert.equal(many.charts.find(c => c.id === 'annoy').rows[0].v, 12); assert.ok(!many.notes.some(x => x.k === 'ระวัง'));
});
test('คำตอบแปลกปลอมไม่ทำหน้าพัง และ CSV ไม่กลายเป็นสูตร', () => {
  const odd = [row({ miss: { a: 1 }, annoy: 'slow', level: ['m13'], feat: [null, 5, 'constructor'], wish: { x: 1 }, wtp: 'toString' }), row({ wish: '=HYPERLINK("x")', level: 'm13' }, 'app', '@line')];
  const v = survey(odd, 'app'); assert.deepEqual(v.charts.map(c => c.id), ['level']); assert.equal(v.wish.length, 1); assert.equal(v.wish[0].level, 'ม.1–3');
  assert.match(surveyCsv(odd), /"'=HYPERLINK\(""x""\)"/); assert.match(surveyCsv(odd), /"'@line"$/);
});
