// 0.57.31 โหมดมืด: dark.css สร้างจาก app.css · แก้สีแล้วลืมรันสคริปต์ = เทสต์นี้บอก
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, darkCss } from '../scripts/dark-theme.mjs';

const dark = (css, vars = []) => darkCss(css, new Set(vars)).split('\n').slice(1).join('\n');

test('dark.css is up to date (run: node scripts/dark-theme.mjs)', () => {
  assert.ok(readFileSync('src/styles/dark.css', 'utf8').replace(/\r\n/g, '\n') === build(), 'dark.css ไม่ตรงกับ app.css → รัน node scripts/dark-theme.mjs');
});
test('white text stays white while a white surface turns dark', () => {
  const out = dark('.a { background: #fff; color: #0B1B4D; } .b { background: #0A6CF1; color: #fff; }');
  assert.match(out, /\.a \{ background: #171D2B; color: #E0EAFF; \}/);
  assert.match(out, /\.b \{ background: #0A6CF1; color: #fff; \}/);
});
test('one token used as text and as a fill gets a value for each job', () => {
  const out = dark(':root { --ink: #0B1B4D; } .t { color: var(--ink); } .f { background: var(--ink); }');
  assert.match(out, /\.t \{ color: var\(--ink-f\); \}/); assert.match(out, /\.f \{ background: var\(--ink-b\); \}/);
  assert.match(out, /--ink-l: #0B1B4D/);
});
test('dark text on a bright fill, colours set by code and layout rules are left alone', () => {
  assert.match(dark('.y { background: #FFC21A; color: #3A2A00; }'), /color: #3A2A00/);
  assert.match(dark('.s { background: var(--c); color: var(--tink); }', ['--c', '--tink']), /background: var\(--c\); color: var\(--tink\)/);
  assert.match(dark('.s { color: var(--c); }', ['--c']), /color: color-mix\(in oklab, var\(--c\) 58%, #FFFFFF\)/); // subject colour as text: lifted so it reads on dark
  assert.equal(dark('.l { padding: 4px; border-radius: 8px; }').trim(), '');
});
test('rules keep their media query, order and specificity', () => {
  const out = dark('@media (min-width: 700px) { .m { color: #0B1B4D; } } .m.on { border: 0; }');
  assert.match(out, /@media \(min-width: 700px\) \{\n\.m \{/); assert.ok(out.indexOf('.m.on { border: 0; }') > out.indexOf('.m {'));
});
test('the page colour and fades to it stay the page colour, so a fade never shows as a band', () => {
  assert.match(dark('.f { background: linear-gradient(rgba(238,243,252,0), #EEF3FC); }'), /linear-gradient\(rgba\(15,20,32,0\), #0F1420\)/);
});
