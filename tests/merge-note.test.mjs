import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const grab = (file, name) => { const s = readFileSync(new URL('../src/features/' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), i = s.indexOf('export function ' + name); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
const { mergeNote, alike } = await import('data:text/javascript,' + encodeURIComponent(grab('noteedit.js', 'mergeNote') + grab('add.js', 'alike')));
const L = (...x) => x.join('\n');

test('two edits of the same note keep both sides and never drop a line someone typed', () => {
  assert.equal(mergeNote('a', L('a', 'ฉัน'), L('a', 'เพื่อน')), L('a', 'เพื่อน', 'ฉัน'));
  assert.equal(mergeNote(L('a', 'b', 'c'), L('a', 'b2', 'c'), L('a', 'b', 'c', 'd')), L('a', 'b', 'c', 'd', 'b2'));
  assert.equal(mergeNote('a', 'a1', 'a2'), L('a2', 'a1'));
});
test('one side unchanged, or both equal: take the changed one as it is', () => {
  assert.equal(mergeNote('a', 'a', 'b'), 'b'); assert.equal(mergeNote('a', 'b', 'a'), 'b'); assert.equal(mergeNote('a', 'x', 'x'), 'x');
  assert.equal(mergeNote(L('a', 'b'), L('a', 'b', 'c'), 'a'), L('a', 'c')); // อีกฝั่งลบ b ฝั่งนี้เพิ่ม c
});
test('titles being edited count as the same task, a different task does not', () => {
  assert.ok(alike('ใบงาน', 'ใบงาน 3') > .5); assert.ok(alike('ใบงานเลขหน้า 12', 'อ่านบทที่ 3ใบงานเลขหน้า 12') > .5);
  assert.ok(alike('ใบงานเก่า', 'ท่องศัพท์ Unit 5') <= .5); assert.equal(alike('', 'x'), 0);
});
