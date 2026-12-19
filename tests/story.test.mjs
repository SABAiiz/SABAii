import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/features/story.js', import.meta.url), 'utf8');
const pure = src.split('\n').filter(l => /^export const (storyMs|commits|cubeAt)/.test(l)).join('\n');
const { storyMs, commits, cubeAt } = await import('data:text/javascript,' + encodeURIComponent(pure));

test('story timing: photos 7 s, text between 5 and 9 s by length', () => {
  assert.equal(storyMs({ photo: 'x' }), 7000); assert.equal(storyMs({ title: 'สอบ' }), 5000); assert.equal(storyMs({ title: 'ก'.repeat(900) }), 9000);
});
test('story swipe: long drag or a quick flick changes person, a small or reversed one does not', () => {
  assert.ok(commits(-150, 375, 0)); assert.ok(commits(-40, 375, -.8)); assert.ok(!commits(-40, 375, 0)); assert.ok(!commits(-60, 375, .9)); assert.ok(!commits(6, 375, 2));
});
test('story cube: both faces meet on the same edge at every step', () => {
  for (const p of [0, .2, .5, .9]) { // แผ่นออกอยู่ที่ -p หมุนรอบขอบขวา · แผ่นเข้าอยู่ที่ 1-p หมุนรอบขอบซ้าย → ขอบอยู่ที่ (1-p)·100% ทั้งคู่
    const a = cubeAt(-p), b = cubeAt(1 - p), x = s => +s.transform.match(/translateX\((-?[\d.]+)%/)[1];
    assert.equal(a.transformOrigin, '100% 50%'); assert.equal(b.transformOrigin, '0 50%'); assert.ok(Math.abs(x(a) + 100 - x(b)) < .01);
  }
});
