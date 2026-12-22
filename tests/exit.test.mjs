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
  assert.match(read('src/data/sync.js'), /LOCAL_PREFS = new Set\(\['seeded', 'card_bg'\]\)/); assert.match(read('src/features/home.js'), /'\+' \+ \(n > 9 \? '9' : n\)/);
});
test('writing by hand never drops the end of a note that is too long', () => { assert.match(read('src/features/noteedit.js'), /await close\(\); if \(!closed\) return;/); });
test('every name main.js uses from kit.js is imported (a missing one kills the whole menu)', () => {
  const main = read('src/main.js'), imported = new Set([...main.matchAll(/import \{([^}]*)\} from/g)].flatMap(m => m[1].split(',').map(x => x.trim().split(/\s+as\s+/).pop())));
  const exported = [...kit.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map(m => m[1]); const body = main.replace(/\/\/.*$/gm, '').replace(/import [^;]+;/g, '');
  const missing = exported.filter(n => n.length > 2 && new RegExp(`(?<![.\\w'"])${n}\\(`).test(body) && !imported.has(n) && !new RegExp(`(?:const|let|function) ${n}\\b`).test(body)); assert.deepEqual(missing, []);
});
test('on localhost the app takes files from disk first, never a half-edited cached copy', () => { assert.match(read('sw.js'), /localhost\|127[\s\S]{0,120}cache: 'no-cache'/); });
