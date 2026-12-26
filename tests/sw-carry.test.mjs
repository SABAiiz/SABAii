// 0.70.4 รุ่นใหม่ขึ้น: ไฟล์ที่ลายนิ้วมือ (HASHES) ไม่เปลี่ยน = คัดลอกจากชุดเก่าในเครื่อง โหลดจากเน็ตเฉพาะไฟล์ที่เปลี่ยน
// รูปประกอบ (LAZY) ไม่โหลดตอนติดตั้ง · เก็บเมื่อหน้าใช้ครั้งแรก
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const base = 'https://app.test/app/';
const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

function boot(code, store, fetched) {
  const mk = name => { if (!store.has(name)) store.set(name, new Map()); const m = store.get(name);
    return { match: async u => m.has(String(u.url || u)) ? new Response(m.get(String(u.url || u))) : undefined,
      put: async (u, r) => { m.set(String(u.url || u), await r.text()); },
      addAll: async rs => { for (const r of rs) { fetched.push(r.url); m.set(r.url, 'net:' + r.url); } } }; };
  const listeners = {};
  runInNewContext(code, {
    URL, Response, Request, Headers, console,
    self: { location: { href: base + 'sw.js' }, addEventListener: (n, f) => { listeners[n] = f; }, skipWaiting: async () => {},
      clients: { matchAll: async () => [], claim: async () => {} } },
    caches: { open: async n => mk(n), keys: async () => [...store.keys()], delete: async n => store.delete(n) },
    fetch: async r => { fetched.push(r.url); return new Response('net:' + r.url); },
  });
  return listeners;
}
const install = async l => { let p; l.install({ waitUntil: v => { p = v; } }); await p; };
const build = (version, hashes) => source.replace(/const CACHE = '[^']+'/, `const CACHE = 'sabaii-v${version}'`)
  .replace('const HASHES = {};', 'const HASHES = ' + JSON.stringify(hashes) + ';');

test('0.70.4 an update downloads only the files whose fingerprint changed', async () => {
  const paths = [...new Set([...source.matchAll(/'(\.\/src\/[^']+\.(?:js|css))'/g)].map(m => m[1]))].filter(p => p !== './src/en.js'); // พจนานุกรมอังกฤษไม่อยู่ในชุดติดตั้ง (เทสต์ด้านล่าง)
  const hashes = Object.fromEntries(paths.map(p => [p, '1']));
  const store = new Map();
  let fetched = [];
  await install(boot(build('1', hashes), store, fetched));
  assert.ok(fetched.includes(base + 'src/main.js'));
  assert.equal(fetched.some(u => u.includes('/assets/klang/')), false, 'illustrations are not part of the install');
  fetched = [];
  await install(boot(build('2', { ...hashes, './src/main.js': '2' }), store, fetched));
  const code = fetched.filter(u => u.includes('/src/'));
  assert.deepEqual(code, [base + 'src/main.js'], 'only the changed module comes from the network');
  assert.equal(store.get('sabaii-v2').get(base + 'src/ui/kit.js'), 'net:' + base + 'src/ui/kit.js', 'unchanged file copied from the old cache');
  // without fingerprints (source checkout / artifact) every file is downloaded as before
  fetched = [];
  await install(boot(source.replace(/const CACHE = '[^']+'/, "const CACHE = 'sabaii-v3'"), store, fetched));
  assert.equal(fetched.filter(u => u.includes('/src/')).length, paths.length);
});

test('0.99.62 the English dictionary is installed only on devices that use English', async () => {
  const store = new Map(), fetched = [];
  await install(boot(build('1', {}), store, fetched));
  assert.equal(fetched.some(u => u.endsWith('/src/en.js')), false);
  store.set('sabaii-lang', new Map()); // arrive.js จดไว้ตอนเลือก English
  await install(boot(build('2', {}), store, fetched));
  assert.ok(fetched.includes(base + 'src/en.js')); assert.ok(store.get('sabaii-v2').has(base + 'src/en.js'));
});

test('0.70.4 an illustration is cached the first time a page shows it', async () => {
  const store = new Map(), fetched = [];
  const l = boot(build('1', {}), store, fetched);
  await install(l);
  const url = base + 'assets/klang/cover-desk.jpg';
  const get = async () => { let r; const w = []; l.fetch({ request: { url, method: 'GET', headers: new Headers() }, respondWith: v => { r = v; }, waitUntil: v => w.push(v) }); const t = await (await r).text(); await Promise.all(w); return t; };
  assert.equal(await get(), 'net:' + url);
  const before = fetched.length;
  assert.equal(await get(), 'net:' + url);
  assert.equal(fetched.length, before, 'second view comes from the cache');
});
