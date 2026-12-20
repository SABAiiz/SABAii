import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const grab = (file, name) => { const s = readFileSync(new URL('../src/features/' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), i = s.indexOf('export function ' + name); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
const { mergeNote, alike, cutUrl } = await import('data:text/javascript,' + encodeURIComponent(grab('noteedit.js', 'mergeNote') + grab('add.js', 'alike') + grab('chat.js', 'cutUrl')));
const L = (...x) => x.join('\n');

test('two edits of the same note keep both sides and never drop a line someone typed', () => {
  assert.equal(mergeNote('a', L('a', 'ฉัน'), L('a', 'เพื่อน')), L('a', 'เพื่อน', 'ฉัน'));
  assert.equal(mergeNote(L('a', 'b', 'c'), L('a', 'b2', 'c'), L('a', 'b', 'c', 'd')), L('a', 'b2', 'c', 'd'));
  assert.equal(mergeNote('a', 'a1', 'a2'), L('a2', 'a1'));
});
test('one side unchanged, or both equal: take the changed one as it is', () => {
  assert.equal(mergeNote('a', 'a', 'b'), 'b'); assert.equal(mergeNote('a', 'b', 'a'), 'b'); assert.equal(mergeNote('a', 'x', 'x'), 'x');
  assert.equal(mergeNote(L('a', 'b'), L('a', 'b', 'c'), 'a'), L('a', 'c')); // อีกฝั่งลบ b ฝั่งนี้เพิ่ม c
});
test('each tab ticks its own line: no line is doubled', () => {
  assert.equal(mergeNote(L('☐ a', '☐ b'), L('☑ a', '☐ b'), L('☐ a', '☑ b')), L('☑ a', '☑ b'));
  assert.equal(mergeNote('hel', 'hello', L('hel', 'x')), L('hello', 'x'));
  assert.equal(mergeNote(L('a', 'a', 'b'), L('a', 'b'), L('a', 'a', 'b', 'b')), L('a', 'b', 'b'));
});
test('merging again what is already merged changes nothing', () => {
  const both = mergeNote('a', L('a', 'ฉัน'), L('a', 'เพื่อน'));
  assert.equal(mergeNote(L('a', 'เพื่อน'), both, L('a', 'เพื่อน')), both); assert.equal(mergeNote('a', both, L('a', 'เพื่อน')), both);
});
test('punctuation after a link is not part of it, a matched bracket is', () => {
  for (const [s, url] of [['https://x.co/a)', 'https://x.co/a'], ['https://x.co/a).', 'https://x.co/a'], ['https://en.wikipedia.org/wiki/Foo_(bar)', 'https://en.wikipedia.org/wiki/Foo_(bar)'], ['https://en.wikipedia.org/wiki/Foo_(bar)),', 'https://en.wikipedia.org/wiki/Foo_(bar)'], ['https://x.co/?q=1', 'https://x.co/?q=1'], ['https://x.co/"', 'https://x.co/']])
    assert.deepEqual(cutUrl(s), [url, s.slice(url.length)]);
});
test('titles being edited count as the same task, a different task does not', () => {
  assert.ok(alike('ใบงาน', 'ใบงาน 3') > .5); assert.ok(alike('ใบงานเลขหน้า 12', 'อ่านบทที่ 3ใบงานเลขหน้า 12') > .5);
  assert.ok(alike('ใบงานเก่า', 'ท่องศัพท์ Unit 5') <= .5); assert.equal(alike('', 'x'), 0);
});
