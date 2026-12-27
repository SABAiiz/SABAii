import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { liveClasses, purgeCss } from '../scripts/css-purge.mjs';
import { minifyCss } from '../scripts/optimize-app.mjs';

const root = new URL('..', import.meta.url).pathname;

test('ตัดเฉพาะคลาสที่ไม่มีโค้ดใช้ · ชื่อที่โค้ดต่อเองยังอยู่', () => {
  const live = liveClasses("h('div.card', x); h(`b.tone-${t}`); el.className = 'm-' + kind; h(`i.${size}-box`)");
  for (const c of ['card', 'tone-late', 'm-photo', 'big-box']) assert.equal(live(c), true, c);
  assert.equal(live('old-hero'), false);
  const css = purgeCss('.card,.old-hero{a:b}.old-hero .card{a:b}.card:not(.old-hero){a:b}[title="x{.old-hero,"]{a:b}@media print{.old-hero{a:b}}@media print{.card{a:b}}@keyframes k{from{a:b}}@import "x";p{a:b}', live).replace(/\n/g, '');
  assert.equal(css, '.card{a:b}.card:not(.old-hero){a:b}[title="x{.old-hero,"]{a:b}@media print{.card{a:b}}@keyframes k{from{a:b}}@import "x";p{a:b}');
});

test('app.css จริง: ทุกอย่างที่เหลือเหมือนเดิม และเล็กลงจริง', () => {
  const walk = d => readdirSync(d).flatMap(n => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
  const live = liveClasses([join(root, 'index.html'), ...walk(join(root, 'src')).filter(f => f.endsWith('.js'))].map(f => readFileSync(f, 'utf8')).join('\n'));
  const css = minifyCss(readFileSync(join(root, 'src/styles/app.css'), 'utf8')), lean = purgeCss(css, live), all = () => true;
  assert.equal(purgeCss(css, all).replace(/\s/g, ''), css.replace(/\s/g, ''), 'ไม่ตัดอะไร = ได้ไฟล์เดิมทุกตัวอักษร');
  assert.ok(lean.length < css.length * .95);
  assert.equal(lean.split('{').length, lean.split('}').length);
});
