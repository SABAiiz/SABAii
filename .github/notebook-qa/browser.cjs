const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHmac } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const test = require('node:test');
const { chromium, devices, _android } = require('playwright');
const { SESSION } = require('../../tests/fake-login.cjs');

const uid = '00000000-0000-0000-0000-000000000001';
const encoding = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const message = encoding({ alg: 'HS256', typ: 'JWT' }) + '.' + encoding({
  role: 'authenticated', sub: uid, exp: Math.floor(Date.now() / 1000) + 3600,
});
const token = message + '.' + createHmac('sha256', process.env.QA_JWT_SECRET).update(message).digest('base64url');
const session = { ...SESSION, access_token: token, user: { ...SESSION.user, id: uid } };
const rest = 'http://127.0.0.1:3000';
const supabase = 'https://mojdvfzalfemenpxsoub.supabase.co';
const expected = { strokes: ['first', 'offline-A'], text: 'updated-B' };
const stroke = id => ({ id, t: 'pen', c: '#000000', w: 3, p: [15, 15, 0.5, 20, 20, 0.5] });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function latest(id) {
  const response = await fetch(rest + '/rpc/sync_page_read', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ p_id: id, p_mutation: null }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  return await response.json();
}

async function eventually(check) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.fail('condition did not become true');
}

test('the previous PWA updates with a queued legacy notebook edit via PostgREST', { timeout: 100000 }, async t => {
  let root = path.resolve(process.env.QA_OLD_DIST);
  const newRoot = path.resolve('dist');
  const files = new Map();
  const apiJournal = [];
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.resolve(root, '.' + (pathname === '/app/' ? '/app/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) return res.writeHead(404).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const appURL = 'http://127.0.0.1:' + server.address().port + '/app/';
  const browser = await chromium.launch();
  t.after(() => Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 2000))]));
  let android;
  if (process.env.QA_ANDROID === '1') {
    console.log('Connecting to Android over adb');
    [android] = await _android.devices();
    assert.ok(android, 'Android emulator must be available');
    const port = 'tcp:' + server.address().port;
    execFileSync('adb', ['reverse', port, port]);
    await android.shell('am force-stop com.android.chrome');
    console.log('Android Chrome is ready to launch');
    t.after(() => Promise.race([android.close(), new Promise(resolve => setTimeout(resolve, 2000))]));
  }
  async function device(label) {
    const mobile = label === 'A' && android
      ? await android.launchBrowser({ args: ['--no-first-run', '--no-default-browser-check'] })
      : await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow', locale: 'th-TH' });
    if (label === 'A' && android) console.log('Android Chrome browser context opened');
    let apiBlocked = false;
    await mobile.addInitScript(value => { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', value); }, JSON.stringify(session));
    if (label === 'A' && android) {
      // CDP on Android can omit Blob request bodies. Keep the JSON bytes visible
      // to the Storage fixture while leaving the app's URL and headers intact.
      await mobile.addInitScript(origin => {
        const fetchRequest = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          if (typeof input === 'string' && input.startsWith(origin + '/storage/v1/object/')
              && init?.method === 'POST' && init.body instanceof Blob) {
            return fetchRequest(input, { ...init, body: await init.body.text() });
          }
          return fetchRequest(input, init);
        };
      }, supabase);
    }
    await mobile.route(supabase + '/**', async route => {
      if (apiBlocked) return route.abort('internetdisconnected');
      const req = route.request(), loc = new URL(req.url()), endpoint = loc.pathname;
      const json = (value, status = 200) => route.fulfill({ status, headers: cors, json: value });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (endpoint === '/rest/v1/items' || /^\/rest\/v1\/rpc\/sync_(push|page_read|page_write)$/.test(endpoint)) {
        const response = await fetch(rest + endpoint.slice('/rest/v1'.length) + loc.search, {
          method: req.method(),
          headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'x-client-info': req.headers()['x-client-info'] || '' },
          body: req.postData() ?? undefined,
        });
        const body = await response.text();
        apiJournal.push([label, endpoint, response.status, response.ok ? undefined : body.slice(0, 350), req.headers()['x-client-info']]);
        return route.fulfill({ status: response.status, headers: { ...cors, 'content-type': 'application/json' }, body });
      }
      if (endpoint.startsWith('/storage/v1/object/')) {
        const key = endpoint.replace('/authenticated/', '/');
        if (req.method() === 'POST') {
          const body = req.postData();
          assert.equal(typeof body, 'string', 'Storage fixture must capture the uploaded notebook JSON');
          JSON.parse(body);
          files.set(key, body);
          return json({ Key: key });
        }
        if (req.method() === 'GET' && files.has(key)) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: files.get(key) });
        return json({}, 404);
      }
      if (endpoint === '/rest/v1/profiles') return json([]);
      return json({});
    });
    return {
      block: value => { apiBlocked = value; },
      offline: value => mobile.setOffline(value),
      async open() {
        const page = await mobile.newPage();
        await page.goto(appURL, { waitUntil: 'domcontentloaded' });
        const skip = page.locator('#ob-skip');
        if (await skip.waitFor({ timeout: 3000 }).then(() => true, () => false)) await skip.click();
        await page.locator('button.tile').first().waitFor();
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
        return page;
      },
    };
  }
  const a = await device('A');
  let pageA = await a.open();
  console.log('Old PWA opened on device A');
  const cacheOld = await pageA.evaluate(async () => (await caches.keys()).find(name => name.startsWith('sabaii-v')));
  assert.ok(cacheOld);
  const id = await pageA.evaluate(async first => {
    const store = window.__sabaii;
    const book = await store.addBook({ title: 'Upgrade fixture' });
    const page = store.pagesOf(book.id)[0];
    await store.savePage({ ...page, strokes: [first], texts: [{ id: 'text', v: 'before', x: 20, y: 30, w: 100, s: 16, c: '#000' }] });
    return page.id;
  }, stroke('first'));
  await eventually(async () => files.size > 0 && (await latest(id))?.data?.has_body === true);
  console.log('Legacy page synced');
  a.block(true);
  await a.offline(true);
  await pageA.close();
  pageA = await a.open();
  await pageA.evaluate(async ({ id, queued }) => {
    const store = window.__sabaii, page = store.state.pages.find(p => p.id === id);
    await store.savePage({ ...page, strokes: [...page.strokes, queued] });
  }, { id, queued: stroke('offline-A') });
  await pageA.close();
  pageA = await a.open();
  assert.deepEqual(await pageA.evaluate(id => window.__sabaii.state.pages.find(p => p.id === id).strokes.map(s => s.id), id), ['first', 'offline-A']);
  await pageA.evaluate(() => { window.previousController = navigator.serviceWorker.controller; });

  console.log('Offline edit survived restart');
  root = newRoot;
  const b = await device('B');
  const pageB = await b.open();
  await pageB.waitForFunction(id => window.__sabaii?.state.pages.find(p => p.id === id)?.texts?.[0]?.v === 'before', id);
  await pageB.evaluate(async id => {
    const store = window.__sabaii, page = store.state.pages.find(p => p.id === id);
    await store.savePage({ ...page, texts: page.texts.map(v => ({ ...v, v: 'updated-B' })) });
  }, id);
  await eventually(async () => (await latest(id))?.body?.texts[0]?.v === 'updated-B');

  // An old app can resume while the new worker is still installing. Verify its
  // pull cannot drop queued work after B published the converted page.
  const legacyPullsBefore = apiJournal.filter(([label, endpoint]) => label === 'A' && endpoint === '/rest/v1/items').length;
  a.block(false);
  await a.offline(false);
  await pageA.bringToFront();
  await pageA.evaluate(() => window.dispatchEvent(new Event('online')));
  await eventually(() => apiJournal.filter(([label, endpoint]) => label === 'A' && endpoint === '/rest/v1/items').length > legacyPullsBefore);
  assert.deepEqual(await pageA.evaluate(id => window.__sabaii.state.pages.find(p => p.id === id).strokes.map(s => s.id), id), ['first', 'offline-A']);
  console.log('New cloud revision committed and the old client kept its pending edit');
  const cacheNew = (await readFile(path.join(newRoot, 'app/sw.js'), 'utf8')).match(/const CACHE = '([^']+)'/)[1];
  await pageA.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await pageA.waitForFunction(async expectedCache => {
    const sw = navigator.serviceWorker, active = (await sw.getRegistration())?.active;
    return active?.state === 'activated' && sw.controller === active && sw.controller !== window.previousController
      && (await caches.keys()).includes(expectedCache);
  }, cacheNew);
  await pageA.close();
  a.block(false);
  pageA = await a.open();
  await pageA.bringToFront();
  // A normal reload after the new worker takes control clears the open
  // document's previous module graph without clearing site data.
  await pageA.reload({ waitUntil: 'domcontentloaded' });
  await pageA.locator('button.tile').first().waitFor();
  await pageA.evaluate(() => window.dispatchEvent(new Event('online')));
  try {
    await eventually(async () => (await latest(id))?.body?.strokes.length === 2);
    assert.ok(apiJournal.some(([label, endpoint, , , protocol]) => label === 'A' && endpoint === '/rest/v1/items' && protocol === 'sabaii-notebook-v2'));
  } catch (error) {
    console.log('Gateway', JSON.stringify(apiJournal.slice(-24)));
    console.log('Device A', await pageA.evaluate(async ({ id, cacheNew }) => {
      const db = await new Promise(resolve => { const request = indexedDB.open('sabaii'); request.onsuccess = () => resolve(request.result); });
      const pending = await new Promise(resolve => { const request = db.transaction('outbox').objectStore('outbox').get('page:' + id); request.onsuccess = () => resolve(request.result); });
      db.close();
      const cache = await caches.open(cacheNew);
      const js = await cache.match('/app/src/data/sync.js');
      const fromCache = (await js?.text())?.includes('readPage');
      const fromFetch = (await (await fetch('/app/src/data/sync.js')).text()).includes('readPage');
      return { visibility: document.visibilityState, version: globalThis.SABAII_VERSION, fromCache, fromFetch, caches: await caches.keys(), pending, strokes: window.__sabaii?.state.pages.find(p => p.id === id)?.strokes.map(s => s.id) };
    }, { id, cacheNew }));
    throw error;
  }
  console.log('The upgraded client published the queued edit');
  const remote = await latest(id);
  assert.deepEqual({ strokes: remote.body.strokes.map(s => s.id).sort(), text: remote.body.texts[0].v }, expected);
  const c = await device('C');
  const pageC = await c.open();
  await pageC.waitForFunction(id => window.__sabaii?.state.pages.find(p => p.id === id)?.texts?.[0]?.v === 'updated-B', id);
  const fresh = await pageC.evaluate(id => {
    const p = window.__sabaii.state.pages.find(p => p.id === id);
    return { strokes: p.strokes.map(s => s.id).sort(), text: p.texts[0].v };
  }, id);
  assert.deepEqual(fresh, expected);
});
