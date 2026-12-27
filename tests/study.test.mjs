// แบบสอบถาม: คำถามตามกลุ่ม · สรุปผลในหลังบ้าน (กฎล้วน ไม่ต่อฐานข้อมูล)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Q, SHOTS, flow } from '../study/questions.js';
import { survey, surveyCsv } from '../hub/stats.js';
const ids = (s, a) => flow(s, a).map(q => q.id), at = '2026-12-27T00:00:00Z', row = (answers, source = 'app', contact = null) => ({ at, source, answers, contact });

test('ถามตามคน: ในแอปไม่ถามว่าใช้ไหม · เลิกใช้ถามเหตุผล · ภาพครบทุกหน้า', () => {
  assert.equal(new Set(Q.map(q => q.id)).size, Q.length); assert.equal(ids('app', {})[0], 'shot-home'); assert.ok(ids('app', {}).includes('miss')); assert.equal(ids(null, {})[0], 'uses');
  assert.ok(ids(null, { uses: 'now' }).includes('miss')); assert.equal(ids('line', { uses: 'quit' })[1], 'quit'); assert.ok(!ids(null, { uses: 'never' }).includes('quit'));
  for (const u of ['now', 'quit', 'never']) { const f = flow(null, { uses: u }); assert.ok(f.every(q => q?.t && q.bg && q.q)); assert.equal(f.filter(q => q.shot).length, 6); assert.equal(f.at(-1).id, 'contact'); }
  for (const s of SHOTS) assert.ok(fs.statSync(new URL(`../study/shots/${s.id}.webp`, import.meta.url)).size < 130e3, s.id);
});
test('ชอบหน้าไหน: % ไม่นับคนไม่เคยใช้ · เหตุผลนับเฉพาะคนที่ไม่ชอบ · เรียงจากชอบมาก', () => {
  const v = survey([row({ shots: { home: 'no', room: 'love' }, why: { home: 'confuse', room: 'ugly' } }), row({ shots: { home: 'love', room: 'love' }, why: { home: 'ugly' } }), row({ shots: { home: 'skip', timer: 'skip' } })], 'app');
  assert.deepEqual(v.shots.map(s => [s.id, s.n, s.skip, s.parts[0].p, s.why]), [['room', 2, 0, 100, ''], ['home', 2, 1, 50, 'งง 1'], ['timer', 0, 1, 0, '']]);
  assert.equal(v.notes.find(x => x.k === 'ไม่ชอบสุด').t, 'หน้าหลัก 50% เพราะงง');
});
test('สรุป: แยกกลุ่ม เปอร์เซ็นต์ถูก คนตอบน้อย = เตือนและไม่ขึ้นสีแดง', () => {
  const few = [row({ miss: 'no', less: 'new' }), row({ uses: 'now', miss: 'very', less: 'lots' }, 'line'), row({ uses: 'never', late: 'n2' }, null)], a = survey(few, 'app');
  assert.equal(a.n, 2); assert.equal(survey(few, 'out').n, 1); assert.equal(a.notes[0].k, 'ระวัง'); assert.match(a.notes.find(x => x.k === 'ขาดได้ไหม').t, /^50%/); assert.match(a.notes.find(x => x.k === 'ลืมส่งงาน').t, /^100%/); assert.notEqual(a.notes.find(x => x.k === 'ขาดได้ไหม').tone, 'low');
  const many = survey(Array.from({ length: 12 }, (_, i) => row({ miss: i < 3 ? 'very' : 'no', annoy: ['slow', 'slow', 'bug'], wtp: i ? 'w0' : 'w49' })), 'app');
  assert.equal(many.notes.find(x => x.k === 'ขาดได้ไหม').tone, 'low'); assert.equal(many.charts.find(c => c.id === 'annoy').rows[0].v, 12); assert.ok(!many.notes.some(x => x.k === 'ระวัง'));
});
test('คำตอบแปลกปลอมไม่ทำหน้าพัง และ CSV ไม่กลายเป็นสูตร', () => {
  const odd = [row({ miss: { a: 1 }, annoy: 'slow', level: ['m13'], shots: { home: 'constructor', room: 5 }, why: 'x', wish: { x: 1 }, wtp: 'toString' }), row({ wish: '=HYPERLINK("x")', level: 'm13', shots: ['love'] }, 'app', '@line'), row({ shots: null })];
  const v = survey(odd, 'app'); assert.deepEqual(v.charts.map(c => c.id), ['level']); assert.deepEqual(v.shots, []); assert.equal(v.wish.length, 1); assert.equal(v.wish[0].level, 'ม.1–3');
  assert.match(surveyCsv(odd), /"'=HYPERLINK\(""x""\)"/); assert.match(surveyCsv(odd), /"'@line"/);
});
