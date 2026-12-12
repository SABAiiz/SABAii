// 0.53.68 รุ่นใหม่ขึ้น (skipWaiting) ระหว่างที่หน้าเก่ายังเปิดอยู่ → หน้าเก่า import() ไฟล์ทีหลังต้องได้ชุดเดิมของมัน ไม่ปนรุ่น
// หน้าใหม่ได้ชุดล่าสุด · หน้าเก่าปิดไปแล้ว = ลบชุดเก่าทิ้ง
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('0.53.68 an open old page keeps loading modules from its own cache after an update', async () => {
  const base = 'https://app.test/', code = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const CACHE = code.match(/const CACHE = '([^']+)'/)[1], OLD = 'sabaii-v0.0.1';
  const store = new Map(); // name → Map(url → body)
  const mk = name => { if (!store.has(name)) store.set(name, new Map()); const m = store.get(name);
    return { match: async u => m.has(u) ? new Response(m.get(u)) : undefined, put: async (u, r) => { m.set(String(u.url || u), await r.text()); }, addAll: async rs => { for (const r of rs) m.set(r.url, 'new:' + r.url); } }; };
  mk(OLD).put(base + 'src/features/sketch.js', new Response('old sketch'));
  mk('sabaii-fonts');
  let windows = [{ id: 'old-page' }];
  const listeners = {};
  runInNewContext(code, {
    URL, Response, Request, Headers, console,
    self: { location: { href: base + 'sw.js' }, addEventListener: (n, f) => { listeners[n] = f; }, skipWaiting: async () => {},
      clients: { matchAll: async () => windows, claim: async () => {} } },
    caches: { open: async n => mk(n), keys: async () => [...store.keys()], delete: async n => store.delete(n) },
    fetch: async () => new Response('network'),
  });
  const wait = async fn => { let p; fn({ waitUntil: v => { p = v; } }); await p; };
  await wait(e => listeners.install(e));
  await wait(e => listeners.activate(e));
  assert.ok(store.has(OLD), 'old cache kept while the old page is open');
  const get = async (url, opts = {}) => { let r, w = []; listeners.fetch({ request: { url, method: 'GET', headers: new Headers(), ...opts }, clientId: opts.clientId, respondWith: v => { r = v; }, waitUntil: v => w.push(v) }); const t = await (await r).text(); await Promise.all(w); return t; };
  assert.equal(await get(base + 'src/features/sketch.js', { clientId: 'old-page' }), 'old sketch');
  assert.equal(await get(base + 'src/features/sketch.js', { clientId: 'new-page' }), 'new:' + base + 'src/features/sketch.js');
  // หน้าเก่าโหลดใหม่ (ปิดไปแล้ว) → เปิดหน้าใหม่ = เก็บกวาดชุดเก่า
  windows = [{ id: 'new-page' }];
  assert.equal(await get(base, { mode: 'navigate' }), 'new:' + base + 'index.html');
  assert.equal(store.has(OLD), false, 'old cache removed once no page uses it');
  assert.ok(store.has(CACHE) && store.has('sabaii-fonts'));
});
