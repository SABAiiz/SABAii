import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('every icon named in the app exists in the icon set', () => {
  const root = new URL('../src/', import.meta.url), kit = readFileSync(new URL('ui/kit.js', root), 'utf8');
  const from = kit.indexOf('const P = {'), set = kit.slice(from, kit.indexOf('\n};', from));
  const have = new Set([...set.matchAll(/(?:^|[\s,{])'?([a-z][\w-]*)'?:\s*['"`]</gim)].map(m => m[1])), missing = [];
  assert.ok(have.size > 40, 'icon set was read');
  for (const dir of ['', 'ui/', 'features/']) for (const f of readdirSync(new URL(dir || './', root)).filter(f => f.endsWith('.js')))
    for (const [, name] of readFileSync(new URL(dir + f, root), 'utf8').matchAll(/\bic\('([\w-]+)'\)/g)) if (!have.has(name)) missing.push(dir + f + ': ' + name);
  assert.deepEqual(missing, []);
});
