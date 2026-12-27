import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/boot.js', import.meta.url), 'utf8');

function makeBoot({ gated = false, login = false } = {}) {
  let time = 0;
  const timers = [];
  const marks = new Map();
  const coverClasses = new Set();
  const rootClasses = new Set(gated ? ['gated'] : []);
  const bar = { setAttribute() {} };
  const fill = { style: {} };
  const cover = {
    classList: coverClasses,
    querySelector(selector) { return selector === '.bt-bar' ? bar : fill; },
    parentNode: { removeChild() {} },
  };
  const document = {
    documentElement: { classList: { contains: name => rootClasses.has(name), add: name => rootClasses.add(name), remove: name => rootClasses.delete(name) } },
    readyState: 'complete',
    fonts: { ready: new Promise(() => {}) },
    getElementById: id => id === 'boot' ? cover : id === 'login' && login ? {} : null,
    querySelectorAll: () => [],
  };
  runInNewContext(source, {
    document, window: {},
    performance: { mark: name => marks.set(name, time) },
    setTimeout(fn, delay) { timers.push({ fn, at: time + delay }); },
  });
  function tick(until) {
    while (timers.some(t => t.at <= until)) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers.shift();
      time = next.at;
      next.fn();
    }
    time = until;
  }
  return { tick, marks, coverClasses };
}

test('sign-in buttons can be reached while external fonts are pending', () => {
  const boot = makeBoot({ gated: true, login: true });
  boot.tick(0);
  assert.equal(boot.marks.get('boot:out'), 0);
  assert.equal(boot.coverClasses.has('out'), true);
  assert.equal(boot.marks.has('boot:fonts'), false);
});

test('signed-in startup retains its existing font-loading path', () => {
  const boot = makeBoot();
  boot.tick(1499);
  assert.equal(boot.coverClasses.has('out'), false);
  boot.tick(1500);
  assert.equal(boot.marks.get('boot:fonts'), 1500);
  assert.equal(boot.marks.get('boot:out'), 1500);
});

test('กฎหน้าเปิดที่ฝังใน index.html ตรงกับ app.css · dark.css อยู่หลัง app.css', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/styles/app.css', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  const css = html.match(/<style id="boot-css">([\s\S]*?)<\/style>/)[1].replace(/\s+/g, ' ');
  const rules = css.split('@media')[0].replace(/:root \{[^}]*\}/, '').match(/[^{}]+\{(?:[^{}]|\{[^}]*\})*\}/g).map(r => r.trim());
  assert.ok(rules.length >= 10);
  for (const r of rules) assert.ok(app.includes(r), r);
  assert.ok(html.indexOf('id="boot"') < html.indexOf('rel="stylesheet" href="src/styles/app.css"') && html.indexOf('rel="stylesheet" href="src/styles/app.css"') < html.indexOf('id="dark-css"'));
});
