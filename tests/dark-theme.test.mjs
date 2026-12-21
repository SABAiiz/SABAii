// 0.57.31 โหมดมืด: dark.css สร้างจาก app.css · แก้สีแล้วลืมรันสคริปต์ = เทสต์นี้บอก
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, darkCss, glassify } from '../scripts/dark-theme.mjs';

const dark = (css, vars = []) => darkCss(css, new Set(vars)).split('\n').slice(1).join('\n');

test('dark.css is up to date (run: node scripts/dark-theme.mjs)', () => {
  assert.ok(readFileSync('src/styles/dark.css', 'utf8').replace(/\r\n/g, '\n') === build(), 'dark.css ไม่ตรงกับ app.css → รัน node scripts/dark-theme.mjs');
});
test('white text stays white while a white surface turns dark', () => {
  const out = dark('.a { background: #fff; color: #0B1B4D; } .b { background: #0A6CF1; color: #fff; }');
  assert.match(out, /\.a \{ background: #13161D; color: #E5EAF4; \}/);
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
  assert.match(dark('.f { background: linear-gradient(rgba(238,243,252,0), #EEF3FC); }'), /linear-gradient\(rgba\(8,10,16,0\), #080A10\)/);
});

// 0.68.1 หัวตั้งค่าเคยสว่างกว่าพื้นหน้า 2 รอบ (รอบสองเพราะรวมสาขาแล้วกฎที่แรงกว่าทับ) → ทุกกฎของหัวหน้าที่ติดบนต้องเป็นสีพื้นหน้า
test('sticky page headers have exactly the page colour in the dark, in every rule that styles them', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/styles/dark.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = []; let seen = 0;
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const one of sel.split(',')) {
    if (!/\.(me3-sethead|pf-head|kl-head|pf-tabs)$/.test(one.trim())) continue;
    const bg = body.match(/background:\s*([^;]+)/)?.[1].trim(); if (!bg || bg === 'none') continue;
    if (bg.startsWith('rgba(14,29,64')) continue; // 0.82 กระจกเบลอทับของที่เลื่อนผ่าน (dark-glass.css) สีเดียวกันทุกหน้า
    seen++; if (bg !== '#091229') bad.push(one.trim() + ' → ' + bg);
  }
  for (const part of ['#page > .rs-hd.dk { background: #091229', '.rm2-ph:not(.has) { background: #091229']) assert.ok(css.includes(part), part + ' (room settings header, room cover without a photo)');
  assert.ok(seen >= 4, 'header rules were found: ' + seen); assert.deepEqual(bad, []);
});

// 0.82 ธีมมืดแบบกระจก
test('grey blocks turn into glass, colours that mean something stay', () => {
  assert.equal(glassify('.a { background: #13161D; }'), '.a { background: var(--g1); }'); assert.equal(glassify('.a { background-color: #13161D; }'), '.a { background-color: var(--g1c); }');
  assert.match(glassify('.a { background: #222730; }'), /background: rgba\(255,255,255,0\.\d+\)/);
  for (const c of ['#0A6CF1', '#E2453A', '#2A2000']) assert.equal(glassify(`.a { background: ${c}; }`), `.a { background: ${c}; }`);
});
test('no page or card is left as a solid grey block in the built dark theme', () => {
  assert.deepEqual(build().match(/background(?:-color)?: #(?:13161D|1E2128|080A10)\b/g), null); assert.match(build(), /--scene: url\("data:image\/webp/);
});
