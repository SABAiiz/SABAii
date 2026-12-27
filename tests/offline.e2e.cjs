const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright');
const { SESSION } = require('./fake-login.cjs');

const ROOT = path.resolve(process.env.SABAII_TEST_APP || path.join(__dirname, '..'));
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
};
const TIMEOUT = 8000;

async function localApp(t) {
  let online = true;
  const server = http.createServer(async (request, response) => {
    if (!online) return request.socket.destroy();
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const file = path.resolve(ROOT, './' + (pathname === '/app/' ? 'index.html' : pathname.slice(5)));
    if (!pathname.startsWith('/app/') || !file.startsWith(ROOT + path.sep)) return response.writeHead(404).end();
    try {
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const url = `${origin}/app/#/home`;
  const browser = require('./fake-login.cjs').noTour(await chromium.launch({ executablePath: process.env.SABAII_CHROMIUM_PATH, args: ['--disable-dev-shm-usage'] }));
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'allow' });
  ctx.setDefaultTimeout(TIMEOUT);
  await ctx.addInitScript(session => localStorage.setItem('sabaii-auth', session), JSON.stringify(SESSION));
  const pushes = [];
  await ctx.route('**/*', route => {
    const req = route.request(), destination = new URL(req.url());
    if (destination.origin === origin) return route.continue();
    if (!online || !destination.hostname.endsWith('.supabase.co')) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const push = destination.pathname === '/rest/v1/rpc/sync_push';
    if (push) pushes.push(...req.postDataJSON().p_items);
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: push ? '0' : '[]' });
  });
  const sessions = new Map();
  const applyNetwork = session => session.send('Network.overrideNetworkState', {
    offline: !online, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  });
  const setOnline = async value => {
    online = value;
    await ctx.setOffline(!value);
    await Promise.all([...sessions.values()].map(applyNetwork));
  };
  const open = async () => {
    const page = await ctx.newPage();
    const session = await ctx.newCDPSession(page);
    sessions.set(page, session);
    page.on('close', () => sessions.delete(page));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await applyNetwork(session);
    await page.locator('button.tile', { hasText: 'พิมพ์' }).waitFor();
    return page;
  };
  const page = await open();
  await page.locator('#ob-skip').click();
  await page.locator('#onboard').waitFor({ state: 'hidden' });
  return { page, open, pushes, setOnline };
}

test('installed app reopens without network, retains offline edits and syncs when connectivity returns', async t => {
  const { page, open, pushes, setOnline } = await localApp(t);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await setOnline(false);
  await page.close();
  const offline = await open();
  await offline.locator('button.tile', { hasText: 'พิมพ์' }).click();
  await offline.locator('#add-text').fill('แบบฝึกหัดออฟไลน์');
  await offline.locator('#add-save').click();
  await offline.locator('.trow button.main', { hasText: 'แบบฝึกหัดออฟไลน์' }).click();
  await offline.getByRole('button', { name: 'แก้ไขงาน' }).click();
  await offline.locator('#e-title').fill('แบบฝึกหัดแก้ไขแล้ว');
  await offline.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await offline.locator('.pane-note .fstart').click();
  await offline.getByRole('button', { name: 'ทำเสร็จแล้ว', exact: true }).click();
  await offline.locator('.pane-note .fstate.ok').waitFor();
  if (process.env.SABAII_OFFLINE_SCREENSHOT) await offline.screenshot({ path: process.env.SABAII_OFFLINE_SCREENSHOT });
  await offline.close();
  const reopened = await open();
  assert.equal(await reopened.evaluate(() => fetch('/network-probe').then(() => true, () => false)), false);
  const saved = await reopened.evaluate(() => window.__sabaii.state.tasks.map(({ title, status }) => ({ title, status })));
  assert.deepEqual(saved, [{ title: 'แบบฝึกหัดแก้ไขแล้ว', status: 'done' }]);
  assert.equal(pushes.filter(item => item.kind === 'task').length, 0);
  await setOnline(true);
  const deadline = Date.now() + TIMEOUT;
  while (!pushes.some(item => item.kind === 'task') && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual(pushes.filter(item => item.kind === 'task').map(item => item.data.title), ['แบบฝึกหัดแก้ไขแล้ว']);
  assert.equal(pushes.find(item => item.kind === 'task').data.status, 'done');
});

test('retrying a failed image write attaches the image to the already-saved task without duplicating it', async t => {
  const { page } = await localApp(t);
  const image = await page.screenshot({ type: 'jpeg', clip: { x: 0, y: 0, width: 200, height: 200 } });
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'), page.locator('button.tile', { hasText: 'แนบรูป' }).click(),
  ]);
  await chooser.setFiles({ name: 'fixture.jpg', mimeType: 'image/jpeg', buffer: image });
  await page.locator('#add-text').fill('ใบงานแนบรูป');
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    window.failAttachment = true;
    IDBObjectStore.prototype.put = function (value, ...rest) {
      if (this.name === 'attachments' && window.failAttachment) throw new DOMException('Storage full in test', 'QuotaExceededError');
      return put.call(this, value, ...rest);
    };
  });
  await page.locator('#add-save').click();
  await page.waitForFunction(() => document.querySelector('#add-save:not(:disabled)') && document.querySelector('#toast.show'));
  assert.doesNotMatch(await page.locator('#toast').textContent(), /บันทึก \d+ งานแล้ว/);
  assert.deepEqual(await page.evaluate(() => [window.__sabaii.state.tasks.length, window.__sabaii.state.attachments.length]), [1, 0]);
  await page.evaluate(() => { window.failAttachment = false; });
  await page.locator('#add-save').click();
  await page.locator('#add-save').waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => [window.__sabaii.state.tasks.length, window.__sabaii.state.attachments.filter(n => n.kind === 'image').length]), [1, 1]);
  assert.match(await page.locator('#toast').textContent(), /บันทึก 1 งานแล้ว/);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__sabaii);
  assert.deepEqual(await page.evaluate(() => [window.__sabaii.state.tasks.length, window.__sabaii.state.attachments.filter(n => n.blob instanceof Blob).length]), [1, 1]);
});
