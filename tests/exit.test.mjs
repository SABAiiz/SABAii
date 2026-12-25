// 0.88 ท่าออก + ของที่เก็บเฉพาะเครื่อง
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const read = f => readFileSync(f, 'utf8'), kit = read('src/ui/kit.js');
const src = kit.slice(kit.indexOf('const DEPTH = '), kit.indexOf('export function exitSwap')).replace(/const trail = .*\n/, '').replace('path = trail', 'path').replace('export ', '');
const isExit = new Function(src + '; return isExit;')();
test('going up or back counts as leaving; going deeper or switching tabs does not', () => {
  const p = ['#/tasks']; assert.equal(isExit('#/task/1', p), false); assert.equal(isExit('#/tasks', p), true); assert.equal(isExit('#/room', p), false); assert.equal(isExit('#/home', p), false);
  const q = ['#/me']; assert.equal(isExit('#/me/set', q), false); assert.equal(isExit('#/me/edit', q), false); assert.equal(isExit('#/me/set', q), true); assert.equal(isExit('#/me', q), true); assert.equal(isExit('#/me', q), false);
  const r = ['#/room']; isExit('#/profile/f1', r); assert.equal(isExit('#/room', r), true);
});
test('the card picture stays on this device, and a day shows how many tasks are due', () => {
  assert.match(read('src/data/sync.js'), /LOCAL_PREFS = new Set\(\['seeded', 'card_bg', 'slip_bg'\]\)/); assert.match(read('src/features/home.js'), /n > 9 \? '9\+' : String\(n\)/);
});
test('writing by hand never drops the end of a note that is too long', () => { assert.match(read('src/features/noteedit.js'), /await close\(\); if \(closed\) openSketch\(/); });
test('every name main.js uses from kit.js is imported (a missing one kills the whole menu)', () => {
  const main = read('src/main.js'), imported = new Set([...main.matchAll(/import \{([^}]*)\} from/g)].flatMap(m => m[1].split(',').map(x => x.trim().split(/\s+as\s+/).pop())));
  const exported = [...kit.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map(m => m[1]); const body = main.replace(/\/\/.*$/gm, '').replace(/import [^;]+;/g, '');
  const missing = exported.filter(n => n.length > 2 && new RegExp(`(?<![.\\w'"])${n}\\(`).test(body) && !imported.has(n) && !new RegExp(`(?:const|let|function) ${n}\\b`).test(body)); assert.deepEqual(missing, []);
});
test('on localhost the app takes files from disk first, never a half-edited cached copy', () => { assert.match(read('sw.js'), /localhost\|127[\s\S]{0,120}cache: 'no-cache'/); });
test('writing on the note page: works offline, saves only strokes it changed, and keeps the ink out of the typed text', () => {
  const sw = read('sw.js'), ink = read('src/features/noteink.js'); for (const f of ['./src/ui/ink.js', './src/features/noteink.js']) assert.ok(sw.includes(`'${f}'`), f);
  assert.match(ink, /savePage\(\{ \.\.\.was, ink: true, strokes: list,[^;]*, last, was\)/); assert.match(read('src/features/sketch.js'), /import \{ drawStroke, pathOf \} from '\.\.\/ui\/ink\.js'/);
});
test('library cards: a pinned card can trade places with a plain one, and a refused drop says why', () => {
  const t = read('src/features/tasks.js'); assert.match(t, /same = all\.filter\(c => grpKey\(c\.dataset\.grp\) === mine\)/); assert.match(t, /patchTask\(id, \{ pinned_at: pin \?/); assert.match(t, /if \(d\.over && pin === null\) toast\(/); assert.match(t, /import \{ app, S, task,/);
});
test('in the device frame the mouse scrolls like a finger, but leaves drawing, typing and self-dragging parts alone', () => {
  const k = read('src/ui/kit.js'); assert.match(k, /NO_PAN_Y = 'input, textarea, select, canvas/); assert.match(k, /if \(!document\.documentElement\.dataset\.dv \|\| e\.pointerType !== 'mouse'/); assert.match(k, /touchAction/);
});
test('a floating message in the notebook never swallows the pen', () => {
  assert.match(read('src/styles/app.css'), /body\.sk-on #toast#toast \{ pointer-events: none; \} body\.sk-on #toast#toast button \{ pointer-events: auto; \}/);
});
