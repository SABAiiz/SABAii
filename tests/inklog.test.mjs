// 0.91 ลายมือบนหน้าโน้ต: สองเครื่องเขียนพร้อมกัน + เลิกทำ ต้องไม่ทำเส้นของใครหาย
import test from 'node:test';
import assert from 'node:assert/strict';
import { inkLog, mergeStrokes } from '../src/domain/inklog.js';

const s = id => ({ id, t: 'pen', c: '#000', w: 9, p: [1, 2, .5] }), ids = l => l.map(x => x.id).join(' ');

test('strokes from the other device join mine instead of being deleted by my next save', () => {
  const log = inkLog([s('a')]), base = log.list;
  log.add(s('mine')); log.adopt(base, [s('a'), s('theirs')]);
  assert.equal(ids(log.list), 'a theirs mine');
  assert.equal(ids(mergeStrokes([s('a'), s('theirs')], log.list, [s('a'), s('theirs')])), 'a theirs mine');
});

test('a stroke the other device erased goes away; one I erased does not come back', () => {
  const log = inkLog([s('a'), s('b'), s('c')]), base = log.list;
  log.rubbed(log.take(['b'])); log.adopt(base, [s('b'), s('c')]);
  assert.equal(ids(log.list), 'c');
});

test('undo removes only my last stroke and keeps what arrived in between', () => {
  const log = inkLog(); log.add(s('one')); log.adopt([], [s('ipad')]); log.add(s('two'));
  assert.ok(log.undo()); assert.equal(ids(log.list), 'ipad one');
  assert.ok(log.undo()); assert.equal(ids(log.list), 'ipad');
  assert.equal(log.undo(), false); assert.equal(log.canUndo, false);
});

test('undoing an eraser stroke puts every line back in its place', () => {
  const log = inkLog(['a', 'b', 'c', 'd', 'e'].map(s)), gone = [...log.take(['b', 'd'])]; gone.push(...log.take(['a', 'e'])); log.rubbed(gone);
  assert.equal(ids(log.list), 'c'); log.undo(); assert.equal(ids(log.list), 'a b c d e');
});

test('an unfinished eraser stroke can be put back without touching undo', () => {
  const log = inkLog(['a', 'b'].map(s)); log.back(log.take(['a'])); assert.equal(ids(log.list), 'a b'); assert.equal(log.canUndo, false);
});

test('adopting the same strokes reports no change', () => {
  const a = s('a'), log = inkLog([a]); assert.equal(log.adopt([a], [a]), false); assert.equal(log.adopt([a], [a, s('b')]), true);
});
