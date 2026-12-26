// 0.99.68 งานที่ลบ (กู้คืนได้ 30 วัน) + ข้อความตอนที่เก็บในเครื่องเต็ม
import test from 'node:test';
import assert from 'node:assert/strict';
import { trashOf } from '../src/domain/tasks.js';
import { createStore } from '../src/data/store.js';
import { memoryDB, readable } from '../src/data/db.js';

const NOW = Date.parse('2026-12-26T10:00:00Z'), ago = d => new Date(NOW - d * 86400000).toISOString();

test('ลบล่าสุดก่อน · บอกวันที่เหลือ · เกิน 30 วันไม่ขึ้น · งานที่ยังอยู่ไม่ขึ้น', () => {
  const got = trashOf([{ id: 'a', deleted_at: ago(5) }, { id: 'b', deleted_at: ago(0) }, { id: 'c', deleted_at: ago(29.5) }, { id: 'd', deleted_at: ago(30.1) }, { id: 'e', deleted_at: null }], undefined, NOW);
  assert.deepEqual(got.map(x => [x.t.id, x.left]), [['b', 30], ['a', 25], ['c', 1]]);
});
test('งานที่มีตัวใหม่แทนแล้ว กับการ์ดโน้ตเปล่า ไม่ขึ้น', () => {
  const got = trashOf([{ id: 'old', draft_key: 'room:1', deleted_at: ago(1) }, { id: 'new', draft_key: 'room:1', deleted_at: null },
    { id: 'blank', draft_key: 'note-1', deleted_at: ago(1) }, { id: 'note', draft_key: 'note-2', deleted_at: ago(1) }], id => id === 'note', NOW);
  assert.deepEqual(got.map(x => x.t.id), ['note']);
});
test('ลบแล้วเปิดแอปใหม่ ยังกู้คืนได้ โน้ตกลับมาด้วย', async () => {
  const db = memoryDB(); let s = createStore(db); await s.load();
  const [t] = await s.addTasks([{ title: 'ใบงาน 7', draft_key: 'k1' }]);
  await s.addAttachment(t.id, { kind: 'text', text: 'ข้อ 1–20' });
  await s.removeTask(t.id);
  s = createStore(db); await s.load();
  assert.equal(trashOf(s.state.tasks).length, 1);
  await s.restoreTask(t.id);
  assert.equal(trashOf(s.state.tasks).length, 0);
  assert.equal(s.attachmentsOf(t.id)[0].text, 'ข้อ 1–20');
});
test('ที่เก็บเต็ม = ข้อความไทย ชื่อ error คงเดิม · error อื่นไม่แตะ', () => {
  const e = readable(new DOMException('The current transaction exceeded its quota limitations.', 'QuotaExceededError'));
  assert.equal(e.name, 'QuotaExceededError'); assert.match(e.message, /^ที่เก็บในเครื่องเต็ม/);
  const other = new Error('x'); assert.equal(readable(other), other); assert.equal(readable(null), null);
});
