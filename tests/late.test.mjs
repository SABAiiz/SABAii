// 0.99.25 งานเลยกำหนดออกจากรายการเอง + บั๊กที่แก้พร้อมกัน
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isExpired, isLive, isDated, updateTask } from '../src/domain/tasks.js';
import { toYMD, fromYMD, addDaysYMD, daysBetween } from '../src/domain/dates.js';
import { parseTask } from '../src/domain/thai-parse.js';
import { parseRemind } from '../src/domain/remind-parse.js';
import { createStore } from '../src/data/store.js';
import { memoryDB } from '../src/data/db.js';

const T = x => ({ id: 'a', title: 'a', type: 'homework', status: 'todo', due_date: '2026-11-16', ...x });
const at = s => +new Date(s);
test('เลยกำหนดเกิน 24 ชม. = ออกจากรายการ', () => {
  assert.equal(isExpired(T({ due_time: '08:00' }), at('2026-11-17T07:59:00')), false);
  assert.equal(isExpired(T({ due_time: '08:00' }), at('2026-11-17T08:01:00')), true);
  assert.equal(isExpired(T(), at('2026-11-17T23:59:00')), false); // ไม่ระบุเวลา = นับจากสิ้นวัน
  assert.equal(isExpired(T(), at('2026-11-18T00:00:00')), true);
});
test('ไม่มีวันส่ง / ปักหมุด / กำลังทำ / ส่งแล้ว / ลบแล้ว = ไม่แตะ', () => {
  for (const x of [{ due_date: null }, { pinned_at: '2026-11-01T00:00:00Z' }, { status: 'doing' }, { status: 'done' }, { deleted_at: '2026-11-17T00:00:00Z' }])
    assert.equal(isExpired(T(x), at('2026-12-25T00:00:00')), false);
});
test('เลิกทำหลังย้อนงานที่ส่งแล้ว = เวลาส่งเดิม', () => {
  const done = updateTask(T(), { status: 'done' }, '2026-11-10T03:00:00Z'), back = updateTask(done, { status: 'todo' }, '2026-11-16T03:00:00Z');
  assert.equal(back.completed_at, null);
  assert.equal(updateTask(back, { status: 'done', completed_at: done.completed_at }, '2026-11-16T03:00:05Z').completed_at, '2026-11-10T03:00:00Z');
});
test('อีก/ภายใน N วัน อาทิตย์ เดือน', () => {
  const p = (s, d = '2026-11-16T10:00:00') => { const r = parseTask(s, { now: new Date(d) }); return [r.title, r.due_date]; };
  assert.deepEqual(p('เรียงความ ส่งอีก 2 อาทิตย์'), ['เรียงความ', '2026-11-30']);
  assert.deepEqual(p('เรียงความ ส่งอีกสองสัปดาห์'), ['เรียงความ', '2026-11-30']);
  assert.deepEqual(p('เรียงความ ส่งภายใน 3 วัน'), ['เรียงความ', '2026-11-19']);
  assert.deepEqual(p('เรียงความ ส่งอีกอาทิตย์นึง'), ['เรียงความ', '2026-11-23']);
  assert.deepEqual(p('เรียงความ ส่งอีก 1 เดือน', '2027-01-31T10:00:00'), ['เรียงความ', '2027-02-28']);
  // ของเดิมต้องไม่เปลี่ยน
  assert.equal(p('เรียงความ ส่งวันอาทิตย์')[1], '2026-11-22');
  assert.equal(p('เรียงความ ส่งภายในวันศุกร์')[1], '2026-11-20');
  assert.equal(p('เรียงความ ส่งภายในวันที่ 20')[1], '2026-11-20');
  assert.equal(p('เรียงความ ส่งอาทิตย์หน้า')[1], '2026-11-23');
  assert.equal(toYMD(parseRemind('อีก 2 วัน', new Date('2026-11-16T10:00:00')).at), '2026-11-18');
});
test('ลบวิชาแล้วเลิกทำ = ชื่อย่อและ id เดิม', async () => {
  const s = createStore(memoryDB()); await s.load();
  const m = s.state.subjects[0]; await s.deleteSubject(m.id); await s.restoreSubject(m);
  assert.deepEqual(s.state.subjects.find(x => x.id === m.id), m);
});
// recap.js ต้องใช้หน้าเว็บ → ดึงเฉพาะส่วนที่เป็นฟังก์ชันล้วน
const src = readFileSync(new URL('../src/features/recap.js', import.meta.url), 'utf8');
const pure = src.slice(src.indexOf('const counts'), src.indexOf('/** โน้ตของฉันแยกวิชา')).replace(/export /g, '');
const { fireOf, nextToSend } = new Function('isLive', 'isDated', 'toYMD', 'fromYMD', 'addDaysYMD', 'daysBetween', 'S', 'today', pure + 'return { fireOf, nextToSend };')(isLive, isDated, toYMD, fromYMD, addDaysYMD, daysBetween);
test('ไฟ: กิจกรรม/เตือนที่ผ่านไปแล้วไม่ทำให้ดับ และไม่นับเป็นงานเลยกำหนด', () => {
  const ok = T({ status: 'done', completed_at: new Date('2026-11-10T10:00:00').toISOString() });
  const past = ['activity', 'reminder', 'exam'].map(type => T({ type, due_date: '2026-11-15' }));
  assert.equal(fireOf([ok, ...past], '2026-11-18').n, 1);
  assert.equal(nextToSend(past, '2026-11-18').late.length, 0);
  assert.equal(fireOf([ok, T({ due_date: '2026-11-15' })], '2026-11-18').n, 0); // การบ้านที่ลืมส่งยังดับ
});
test('ไฟ: ส่งตอนตีห้าหลังมีงานอื่นเลยกำหนดเมื่อคืน = ติดใหม่', () => {
  const early = T({ status: 'done', due_date: '2026-11-17', completed_at: new Date('2026-11-17T05:30:00').toISOString() });
  assert.equal(fireOf([T(), early], '2026-11-18').n, 1);
});
