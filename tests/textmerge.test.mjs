// 0.91 รวมข้อความโน้ตจากสองเครื่อง — ไม่มีบรรทัดไหนหายเงียบ ๆ
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchLines, mergeText, followKeys } from '../src/domain/textmerge.js';

const L = (...x) => x.join('\n');

test('only one side changed: that side wins, deletions included', () => {
  assert.equal(mergeText('a', 'a', L('a', 'b')), L('a', 'b'));
  assert.equal(mergeText('a', L('a', 'b'), 'a'), L('a', 'b'));
  assert.equal(mergeText(L('a', 'b', 'c'), L('a', 'c'), L('a', 'b', 'c')), L('a', 'c'));
  assert.equal(mergeText(L('a', 'b'), L('a', 'b'), ''), '');
});

test('edits on different lines are both kept', () => {
  assert.equal(mergeText(L('นม', 'ไข่', 'ขนมปัง'), L('นมจืด', 'ไข่', 'ขนมปัง'), L('นม', 'ไข่', 'ขนมปังโฮลวีต')), L('นมจืด', 'ไข่', 'ขนมปังโฮลวีต'));
  assert.equal(mergeText(L('a', 'b', 'c'), L('a', 'c'), L('a', 'b', 'c', 'd')), L('a', 'c', 'd'));
  assert.equal(mergeText(L('a', 'z'), L('top', 'a', 'z'), L('a', 'z', 'end')), L('top', 'a', 'z', 'end'));
});

test('both add at the same place: both stay, nothing is doubled', () => {
  assert.equal(mergeText('a', L('a', 'phone'), L('a', 'ipad')), L('a', 'ipad', 'phone'));
  assert.equal(mergeText('', 'phone', 'ipad'), L('ipad', 'phone'));
  assert.equal(mergeText('a', L('a', 'same', 'phone'), L('a', 'same')), L('a', 'same', 'phone'));
  assert.equal(mergeText('a', L('a', 'b'), L('a', 'b', 'c')), L('a', 'b', 'c'));
});

test('one side is still typing the line the other side already has', () => {
  assert.equal(mergeText('ซื้อ', 'ซื้อไข่ไก่', 'ซื้อไข่'), 'ซื้อไข่ไก่');
  assert.equal(mergeText('a', L('a', 'ซื้อไ'), L('a', 'ซื้อไข่')), L('a', 'ซื้อไข่'));
});

test('the same line changed two ways keeps both versions', () => {
  assert.equal(mergeText('ซื้อไข่', 'ซื้อไข่ 2 ฟอง', 'ซื้อนม'), L('ซื้อนม', 'ซื้อไข่ 2 ฟอง'));
});

test('a tick on one device and a rewrite on the other become one line', () => {
  assert.equal(mergeText('☐ ใบงาน', '☑ ใบงาน', '☐ ใบงานหน้า 7'), '☑ ใบงานหน้า 7');
  assert.equal(mergeText('☐ ใบงาน', '☐ ใบงานหน้า 7', '☑ ใบงาน'), '☑ ใบงานหน้า 7');
  assert.equal(mergeText(L('☐ a', '☐ b'), L('☑ a', '☐ b'), L('☐ a', '☑ b')), L('☑ a', '☑ b'));
});

test('merging again after both sides agree changes nothing', () => {
  const r = mergeText('a', L('a', 'phone'), L('a', 'ipad'));
  assert.equal(mergeText(L('a', 'ipad'), L('a', 'ipad'), r), r);
  assert.equal(mergeText(L('a', 'phone'), L('a', 'phone'), r), r);
});

test('no line of either side is lost, whatever the edits are', () => {
  let x = 7; const rnd = n => (x = (x * 1103515245 + 12345) & 0x7fffffff) % n;
  const edit = (ls, tag) => { const o = ls.slice(); for (let i = 0; i < 4; i++) { const at = rnd(o.length + 1); rnd(2) ? o.splice(at, 0, `${tag}${i}-${rnd(1e6)}`) : at < o.length && (o[at] = `${tag}x${i}-${rnd(1e6)}`); } return o; };
  for (let k = 0; k < 400; k++) {
    const b = Array.from({ length: rnd(8) }, (_, i) => 'b' + i), m = edit(b, 'M'), t = edit(b, 'T');
    const out = mergeText(b.join('\n'), m.join('\n'), t.join('\n')).split('\n');
    for (const l of [...m, ...t]) if (/^[MT]/.test(l)) assert.ok(out.includes(l), JSON.stringify({ b, m, t, out, l }));
    assert.equal(new Set(out.filter(Boolean)).size, out.filter(Boolean).length, 'ไม่มีบรรทัดซ้ำ');
  }
});

test('line matching keeps the order of both lists', () => {
  assert.deepEqual(matchLines(['a', 'b', 'c'], ['a', 'x', 'c']), [[0, 0], [2, 2]]);
  assert.deepEqual(matchLines(['a', 'b', 'c', 'd'], ['b', 'd']), [[1, 0], [3, 1]]);
  assert.deepEqual(matchLines([], ['a']), []);
});

// ---------- กุญแจของแต่ละงานในกล่องจดงาน ----------
const follow = (names, prev) => { let n = prev.length; return followKeys(prev, names, () => 'k' + n++).map(r => r[0]); };
test('followKeys: renaming a task keeps what was chosen for it', () => {
  const one = [['a', 'อ่านหนังสือ']];
  assert.deepEqual(follow(['อ่านหนังสือ หน้า 9'], one), ['a']);
  assert.deepEqual(follow(['งานจากรูป'], [['a', 'x']]), ['a'], 'งานเดียวเปลี่ยนชื่อทั้งหมดก็ยังเป็นงานเดิม');
  assert.deepEqual(follow(['คณิต บท 1', 'อังกฤษ หน้า 5'], [['a', 'คณิต บท 1'], ['b', 'อังกฤษ']]), ['a', 'b']);
});
test('followKeys: a line added above, or removed, does not shift the choices of the others', () => {
  const two = [['a', 'ทำใบงาน'], ['b', 'อ่านบท 3']];
  assert.deepEqual(follow(['ซื้อสมุด', 'ทำใบงาน', 'อ่านบท 3'], two), ['k2', 'a', 'b']);
  assert.deepEqual(follow(['ซื้อสมุด', 'ทำใบงาน 7', 'อ่านบท 3'], two), ['k2', 'a', 'b']);
  assert.deepEqual(follow(['อ่านบท 3'], two), ['b']);
  assert.deepEqual(follow(['อ่านบท 3', 'ทำใบงาน'], two).sort(), ['a', 'b']);
  assert.equal(new Set(follow(['การบ้าน', 'การบ้าน'], [['a', 'การบ้าน']])).size, 2, 'ชื่อซ้ำ = คนละกุญแจ');
  assert.deepEqual(follow([], two), []);
});
