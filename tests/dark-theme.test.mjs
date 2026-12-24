// 0.57.31 โหมดมืด: dark.css สร้างจาก app.css · แก้สีแล้วลืมรันสคริปต์ = เทสต์นี้บอก
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, buildSoft, darkCss, glassify, soften, tone } from '../scripts/dark-theme.mjs';

const dark = (css, vars = []) => darkCss(css, new Set(vars)).split('\n').slice(1).join('\n');

test('dark.css and glass.css are up to date (run: node scripts/dark-theme.mjs)', () => {
  for (const [f, make] of [['dark.css', buildSoft], ['glass.css', build]]) assert.ok(readFileSync('src/styles/' + f, 'utf8').replace(/\r\n/g, '\n') === make(), f + ' ไม่ตรงกับ app.css → รัน node scripts/dark-theme.mjs');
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
  const css = readFileSync(new URL('../src/styles/glass.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = []; let seen = 0;
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const one of sel.split(',')) {
    if (!/\.(me3-sethead|pf-head|kl-head|pf-tabs)$/.test(one.trim())) continue;
    const bg = body.match(/background:\s*([^;]+)/)?.[1].trim(); if (!bg || bg === 'none') continue;
    seen++; if (!['#162448', '#1C356B', '#153064'].includes(bg) && !bg.startsWith('linear-gradient(180deg, #1C356B 76%')) bad.push(one.trim() + ' → ' + bg);
  }
  for (const part of ['#page > .rs-hd.dk { background: #162448', '.rm2-ph:not(.has) { background: #162448']) assert.ok(css.includes(part), part + ' (room settings header, room cover without a photo)');
  assert.ok(seen >= 4, 'header rules were found: ' + seen); assert.deepEqual(bad, []);
});

// 0.82 ธีมมืดแบบกระจก
test('grey blocks turn into glass, colours that mean something stay', () => {
  assert.equal(glassify('.a { background: #13161D; }'), '.a { background: var(--g1); }'); assert.equal(glassify('.a { background-color: #13161D; }'), '.a { background-color: var(--g1c); }');
  assert.match(glassify('.a { background: #222730; }'), /background: rgba\(255,255,255,0\.\d+\)/);
  for (const c of ['#0A6CF1', '#E2453A', '#2A2000']) assert.equal(glassify(`.a { background: ${c}; }`), `.a { background: ${c}; }`);
});
test('no page or card is left as a solid grey block in the built dark theme', () => {
  assert.deepEqual(build().match(/background(?:-color)?: #(?:13161D|1E2128|080A10)\b/g), null); assert.match(build(), /--scene: url\("data:image\/svg\+xml/);
});

// 0.83 ธีมมืดจากธีมสว่าง + ธีมกระจกแยกไฟล์
test('the dark theme keeps the light theme\'s shape: page gradient, soft shadows, room colours', () => {
  const css = buildSoft(); assert.match(css, /--app-bg-b: #121624;/); assert.match(css, /--card-shadow: 0 8px 20px/); assert.match(css, /\.rm2-ph:not\(\.has\)[^{]*\{ background: linear-gradient\(180deg, color-mix\(in oklab, var\(--tb/);
  assert.equal(css.match(/background(?:-color)?: #(?:13161D|1E2128|080A10)\b/g), null, 'no near-black block left over from the old dark theme'); assert.ok(!css.includes('--scene') && !css.includes('/*G*/'));
});
test('fixes written for the near-black theme are lifted, glass-only lines are dropped', () => {
  const out = soften('/*G*/ .a { background: #080A10; }\n.b { background: #13161D; color: #E5EAF4; }'); assert.ok(!out.includes('.a')); assert.match(out, /color: #E5EAF4/); assert.ok(!out.includes('#13161D'));
});
test('the switch offers light, dark, glass and follow-device, and both dark files work offline', () => {
  const me = readFileSync('src/features/me.js', 'utf8'), arrive = readFileSync('src/arrive.js', 'utf8'), sw = readFileSync('sw.js', 'utf8'), html = readFileSync('index.html', 'utf8');
  assert.match(me, /light: 'สว่าง', dark: 'มืด', glass: 'กระจก', auto: 'ตามเครื่อง'/); assert.match(arrive, /v === 'glass'/);
  for (const f of ['dark.css', 'glass.css']) { assert.ok(sw.includes(`./src/styles/${f}`)); assert.match(html, new RegExp(`src/styles/${f.replace('.', '\\.')}" id="${f.split('.')[0]}-css" media="not all"`)); }
});
test('the list of a select box has a solid background and light text in both dark themes', () => {
  for (const css of [buildSoft(), build()]) assert.match(css, /select option \{ background: #[0-9A-F]{6}; color: #(E9EEF9|F[0-9A-F]{5}); \}/);
});
test('the dark theme: cards stand clear of the page, and the side bands on a wide screen are the page itself', () => {
  const css = buildSoft(), light = hex => { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const top = css.match(/--app-bg-b: (#[0-9A-F]{6})/)[1], card = css.match(/\.rs-list \{ background: (#[0-9A-F]{6})/)[1];
  assert.ok((light(card) + .05) / (light(top) + .05) > 1.15, `card ${card} on page ${top}`); assert.match(css, /--stage: transparent/);
});
test('dark themes: dimming layers really dim, current-position marks stay white, a room header never keeps the light pastel', () => {
  const last = (css, sel) => css.split('\n').filter(l => l.includes(sel)).at(-1) || '';
  for (const css of [buildSoft(), build()]) {
    assert.match(last(css, '.pmenu-veil {'), /rgba\((3,6,16|0,0,0),/); assert.match(last(css, '.tr-hole {'), /200vmax rgba\((3,6,16|0,0,0),/);
    assert.match(last(css, '.sy-bars i > b {'), /background: #fff/); assert.match(last(css, '.nsegs i.on, body'), /background: #(fff|E[5-9][0-9A-F]{4})/); assert.match(last(css, '.rm-sw::after {'), /#fff/);
  }
  assert.ok(!buildSoft().includes('#page > .rs-hd:not(.has-ph)'), 'a logo or cover photo must not switch the dark header off');
  assert.match(readFileSync('src/styles/app.css', 'utf8'), /nv-a \.nrow \{[^}]*--card-w: 100%/);
});
test('light theme: a picked day that is today, a picked friend and the LINE label are readable', () => {
  const css = readFileSync('src/styles/app.css', 'utf8');
  assert.ok(css.indexOf('.cal-d.today[aria-pressed="true"] { color: #fff; }') > css.lastIndexOf('.cal-d.today { color:'));
  assert.match(css, /\.rm-owners-pick button\[aria-pressed="true"\] \{ background: var\(--ink\); color: #fff; \}/); assert.match(css, /\.qr-btn > \.qr-line \{ color: #fff; \}/);
});
test('glass: the backdrop starts in the header colour, lines are light, and the bar above matches', () => {
  const css = build(), svg = readFileSync('scripts/dark-scene.svg', 'utf8'); assert.match(svg, /<stop offset="0" stop-color="#1C356B"\/><stop offset="\.1" stop-color="#1C356B"\/>/); assert.match(css, /%231C356B/); assert.match(readFileSync('src/arrive.js', 'utf8'), /glass \? '#1C356B'/);
  assert.match(css, /\.list-btn \{ border-bottom-color: rgba\(255,255,255,\.13\); \}/);
});
test('glass: a line darker than the backdrop turns pale, a thick outer ring stays solid, kept areas are left alone', () => {
  assert.equal(glassify('.a { border-top: 1px solid #272130; }'), '.a { border-top: 1px solid rgba(255,255,255,.13); }');
  assert.equal(glassify('.a { box-shadow: 0 0 0 4px #262230; }'), '.a { box-shadow: 0 0 0 4px #223360; }');
  assert.equal(glassify('.a { box-shadow: inset 0 0 0 2px #262230; }'), '.a { box-shadow: inset 0 0 0 2px rgba(255,255,255,.13); }');
  for (const keep of ['.dv { box-shadow: 0 0 0 4px #262230; }', '.st-top { border-top: 1px solid #272130; }', '.cam-x { color: #FF8A7A; }']) assert.equal(glassify(keep), keep);
});
test('0.99 one tone for every grey: neutral greys take it at the same step, meaningful colours, pure white and kept areas do not', () => {
  const t = undefined; // TONE ที่ใช้จริง
  assert.equal(tone('.a { background: #1C1C1E; }', t), '.a { background: #121624; }'); assert.match(tone('.a { background: rgba(28,28,30,0); }', t), /rgba\(18,22,36,0\)/); // ม่านไล่สีต้องจบที่สีพื้นเดียวกัน
  for (const same of ['.a { background: #0A6CF1; color: #fff; }', '.a { color: #FFFFFF; background: rgba(0,0,0,.6); }', '.viewer { background: #2C2C2E; }', '.a { --ink-l: #3A3A3C; }']) assert.equal(tone(same, t), same);
  assert.ok(!tone('body:not(.nt-night) .fstep { background: #38393A; }', t).includes('#38393A'), ':not(.kept) is an ordinary rule');
  const css = buildSoft(), page = css.match(/--app-bg-b: (#[0-9A-F]{6})/)[1]; assert.ok(readFileSync('src/arrive.js', 'utf8').includes(`dark ? '${page}'`), 'the bar above the page has the page colour ' + page);
  assert.equal(css.match(/background(?:-color)?: #(?:1C1C1E|2C2C2E|3A3A3C)\b/g), null, 'no neutral grey block left next to the toned ones');
});
test('the dark theme is not pitch black, and no strong navy or brown blocks are left', () => {
  const css = buildSoft(); const navy = [], brown = [];
  for (const [, hex] of css.matchAll(/background(?:-color)?: #([0-9A-F]{6})\b/g)) { const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)); if (Math.max(r, g, b) < 100 && b - r > 26 && b - g > 14 && Math.abs(r - g) < 14) navy.push(hex); if (r > 45 && r < 110 && g < r * .85 && b < r * .3) brown.push(hex); }
  assert.ok(navy.length < 12, 'navy: ' + navy.length + ' ' + [...new Set(navy)]); assert.ok(brown.length < 6, 'brown: ' + [...new Set(brown)]);
});
test('0.99.2 the finish row of a task page keeps its own class: the share/edit row on top must not squeeze the button', () => {
  const css = readFileSync('src/styles/app.css', 'utf8'), js = readFileSync('src/features/tasks.js', 'utf8');
  assert.equal(css.match(/^\.kp-acts \{/gm).length, 1, '.kp-acts is styled once'); assert.match(css, /^\.kp-acts \{ display: flex;/m);
  assert.equal(js.match(/\.kp-acts'/g).length, 1, 'only the finish row uses .kp-acts');
});
test('0.99.3 the desk around the device frame, its metal edge and the QR screen follow the same tone', () => {
  const css = buildSoft(), blue = x => parseInt(x.slice(5, 7), 16) - parseInt(x.slice(1, 3), 16);
  const desk = css.match(/html\.dv-on\[data-theme="dark"\] body \{ background: (#[0-9A-F]{6})/)[1], metal = css.match(/html\[data-theme="dark"\] \.dv \{[^}]*--metal-l: (#[0-9A-F]{6})/)[1], qr = css.match(/\.qr-full\.plain \.qr-bg \{ background: linear-gradient\(180deg, (#[0-9A-F]{6})/)[1];
  for (const x of [desk, metal, qr]) assert.ok(blue(x) >= 8, 'plain grey left: ' + x);
});
test('0.99.4 the task count of a calendar day sits on the corner: it never pushes the day number, and 10+ is not shown as 9', () => {
  const css = readFileSync('src/styles/app.css', 'utf8'), js = readFileSync('src/features/home.js', 'utf8');
  assert.match(css, /\.cal-d \.cal-n \{ position: absolute;/); assert.doesNotMatch(css, /\.cal-d\.has \{/); assert.match(js, /n > 9 \? '9\+' : String\(n\)/);
});
