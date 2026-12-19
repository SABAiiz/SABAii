// 0.57.18 คลัง: กดค้างแล้วลากจัดลำดับเอง (กฎล้วน อยู่ที่ domain/tasks.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOrder, mergeOrder, moveId } from '../src/domain/tasks.js';

test('ยังไม่เคยจัด = ตามวันส่งเหมือนเดิม', () => {
  for (const none of [undefined, null, [], ['ลบไปแล้ว'], 'พัง', { 0: 'a' }]) assert.deepEqual(applyOrder(['a', 'b', 'c'], none), ['a', 'b', 'c']);
});
test('จัดไว้ = ตามที่จัด · งานที่ลบไปแล้วหรือซ้ำไม่โผล่', () => {
  assert.deepEqual(applyOrder(['a', 'b', 'c'], ['c', 'x', 'a', 'c', 'b']), ['c', 'a', 'b']);
});
test('งานใหม่แทรกต่อจากงานที่ส่งก่อนหน้ามัน · ส่งเร็วสุด = บนสุด', () => {
  assert.deepEqual(applyOrder(['a', 'ใหม่', 'b', 'c'], ['c', 'a', 'b']), ['c', 'a', 'ใหม่', 'b']);
  assert.deepEqual(applyOrder(['ใหม่', 'a', 'b'], ['b', 'a']), ['ใหม่', 'b', 'a']);
  assert.deepEqual(applyOrder(['a', 'n1', 'n2', 'b'], ['b', 'a']), ['b', 'a', 'n1', 'n2']);
});
test('ลากตอนกรองวิชา/ค้นหา: งานที่มองไม่เห็นอยู่ที่เดิม', () => {
  assert.deepEqual(mergeOrder(['a', 'ซ่อน1', 'b', 'ซ่อน2', 'c'], ['c', 'a', 'b']), ['c', 'ซ่อน1', 'a', 'ซ่อน2', 'b']);
  assert.deepEqual(mergeOrder(['a', 'b'], ['b', 'ไม่มีแล้ว', 'a']), ['b', 'a']);
});
test('ย้ายไปตำแหน่งใหม่: ลงล่าง ขึ้นบน ไม่เกินขอบ', () => {
  assert.deepEqual(moveId(['a', 'b', 'c', 'd'], 'a', 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveId(['a', 'b', 'c', 'd'], 'd', 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveId(['a', 'b'], 'a', 9), ['b', 'a']);
  assert.deepEqual(moveId(['a', 'b'], 'x', 0), ['a', 'b']);
});
