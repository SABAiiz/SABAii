import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

/* 0.57.40 หน้าโปรไฟล์เคยเปิดไม่ขึ้นเพราะ import ชื่อที่ไฟล์ปลายทางไม่ได้ export (แคชของเครื่องที่ทดสอบบังไว้) → ตรวจทุกไฟล์จากของจริงบนดิสก์ */
const root = new URL('../src/', import.meta.url);
const files = readdirSync(root, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.js'));
const code = new Map(files.map(f => [f, readFileSync(new URL(f, root), 'utf8')]));
const names = s => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').split(',').map(x => x.trim()).filter(Boolean);
function exportsOf(f, seen = new Set()) {
  const s = code.get(f), out = new Set(); if (!s || seen.has(f)) return out; seen.add(f);
  for (const m of s.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class)\s+([\w$]+)/gm)) out.add(m[1]);
  for (const m of s.matchAll(/^export\s+(?:const|let|var)\s+([\s\S]*?);?\s*$/gm)) { if (m[1].startsWith('{')) names(m[1].slice(1, m[1].indexOf('}'))).forEach(n => out.add(n.split(':').pop().trim())); else for (const v of m[1].matchAll(/(?:^|,\s*)([\w$]+)\s*=/g)) out.add(v[1]); }
  for (const m of s.matchAll(/^export\s*\{([^}]*)\}/gm)) names(m[1]).forEach(n => out.add(n.split(/\s+as\s+/).pop()));
  for (const m of s.matchAll(/^export\s*\*\s*from\s*['"]([^'"]+)['"]/gm)) exportsOf(resolve(f, m[1]), seen).forEach(n => out.add(n));
  if (/^export\s+default/m.test(s)) out.add('default');
  return out;
}
const resolve = (from, spec) => new URL(spec, 'http://x/' + from).pathname.slice(1);

test('every name imported between app files is really exported', () => {
  const bad = []; let seen = 0;
  for (const [f, s] of code) for (const m of s.matchAll(/^\s*(?:import|export)\s*(?:([\w$]+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*['"](\.[^'"]+)['"]/gm)) {
    const to = resolve(f, m[3]); if (!existsSync(new URL(to, root))) { bad.push(`${f} → ${to} (no such file)`); continue; }
    if (!code.has(to)) continue; const have = exportsOf(to); seen++;
    for (const n of names(m[2] || '')) { const k = n.split(/\s+as\s+/)[0]; if (!have.has(k)) bad.push(`${f} imports ${k} from ${to}`); }
  }
  assert.ok(seen > 60, 'imports were read: ' + seen); assert.deepEqual(bad, []);
});
