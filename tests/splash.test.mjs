// 0.96 หน้าเปิดแอปพื้นขาวทุกธีม (เจ้าของ) — ตัวสร้างธีมมืดหรือไฟล์แต่งมืดต้องไม่ทาทับ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = f => readFileSync(new URL(`../src/styles/${f}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const WHITE = /^(#fff|#ffffff)$/i;

test('the opening page is white in every theme', () => {
  for (const f of ['app', 'dark', 'dark-soft', 'dark-fix']) for (const m of css(f).matchAll(/([^{}]*#boot(?![\w-])[^{}]*)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').some(s => /#boot::before$/.test(s.trim()))) continue;
    const bg = m[2].match(/background(?:-color)?:\s*([^;]+)/)?.[1].trim();
    if (bg) assert.match(bg, WHITE, `${f}.css: ${m[1].trim()} → ${bg}`);
  }
  for (const f of ['dark']) assert.match(css(f), /#boot::before \{[^}]*background: #fff/, f + '.css ต้องมีกฎพื้นขาว');
});
