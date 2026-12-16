// 0.60 งานที่จดจากจอล็อก Android (widget_add) → แกะวิชา/วันส่งตอนเปิดแอป
import test from 'node:test';
import assert from 'node:assert/strict';
import { needsParse, quickPatch } from '../src/domain/quick.js';

const subjects = [{ id: 's_m', name: 'คณิตศาสตร์', aliases: ['คณิต', 'เลข'] }, { id: 's_t', name: 'ภาษาไทย', aliases: ['ไทย'] }];
const quick = (raw, extra = {}) => ({ id: 't_w1', title: raw, raw, needs_parse: true, created_at: '2026-12-16T13:00:00.000Z', type: 'homework', due_date: null, due_time: null, subject_id: null, ...extra });

test('needsParse: only live tasks flagged true', () => {
  assert.equal(needsParse(quick('x')), true);
  assert.equal(needsParse(quick('x', { needs_parse: false })), false);
  assert.equal(needsParse(quick('x', { deleted_at: '2026-12-16' })), false);
  assert.equal(needsParse({ title: 'ปกติ' }), false);
});

test('quickPatch: subject + "พรุ่งนี้" counted from when it was noted', () => {
  const p = quickPatch(quick('คณิต ใบงาน 7 ส่งพรุ่งนี้'), subjects);
  assert.equal(p.needs_parse, false);
  assert.equal(p.subject_id, 's_m');
  assert.equal(p.due_date, '2026-12-17');
  assert.ok(!/พรุ่งนี้/.test(p.title), p.title);
});

test('quickPatch: exam word sets the type', () => {
  assert.equal(quickPatch(quick('สอบย่อยไทย ศุกร์'), subjects).type, 'exam');
});

test('quickPatch: nothing to read keeps the typed title and only clears the flag', () => {
  const p = quickPatch(quick('อ่านหนังสือ'), subjects);
  assert.equal(p.needs_parse, false);
  assert.equal(p.title, 'อ่านหนังสือ');
  assert.equal(p.due_date, undefined);
});

test('quickPatch: never overwrites what the student already set in the app', () => {
  const p = quickPatch(quick('คณิต ส่งพรุ่งนี้', { subject_id: 's_t', due_date: '2026-12-20' }), subjects);
  assert.equal(p.subject_id, undefined);
  assert.equal(p.due_date, undefined);
});
