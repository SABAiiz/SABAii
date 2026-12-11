import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const assets = {
  '/': ['lib/page.html', 'text/html; charset=utf-8'],
  '/app.css': ['public/app.css', 'text/css'],
  '/app.js': ['public/app.js', 'application/javascript']
};
const server = createServer(async (request, response) => {
  const asset = assets[request.url];
  if (!asset) return response.writeHead(404).end();
  const [name, type] = asset;
  const body = await readFile(new URL('../' + name, import.meta.url));
  response.writeHead(200, { 'content-type': type }).end(body);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
const date = '2026-12-06T12:30:00.123456Z';
const health = { checkedAt: date, database: 'reachable', notebookApi: 'available', scheduler: { active: true, status: 'failed', at: date } };
const report = { id: '71', kind: 'message', reason: 'spam', status: 'open', created_at: date };
const excerpt = '<b>reported text</b>';
const start = 'http://127.0.0.1:' + server.address().port;

try {
  browser = await chromium.launch({ executablePath: process.env.NORTHDESK_CHROMIUM });
  for (const [width, role] of [[1200, 'moderator'], [360, 'viewer']]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    const errors = [];
    const entries = [];
    let status = 'open';
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/console?*', async route => {
      const request = route.request();
      const params = new URL(request.url()).searchParams;
      switch (params.get('action')) {
        case 'overview':
          return route.fulfill({ json: { open: Number(status === 'open'), reviewed: entries.length, role, health, recent: role === 'moderator' ? entries : undefined } });
        case 'reports':
          return route.fulfill({ json: { items: [status, 'all'].includes(params.get('status')) ? [{ ...report, status }] : [], next: null } });
        case 'health':
          return route.fulfill({ json: health });
        case 'analytics': {
          const span = Number(params.get('days'));
          const points = Array.from({ length: span }, (_, index) => ({
            day: new Date(Date.parse(date) - (span - 1 - index) * 86400000).toISOString().slice(0, 10),
            active: index > 1 ? index + 1 : null,
            signins: index % 5
          }));
          return route.fulfill({ json: { since: points[2].day, points } });
        }
        case 'detail':
          assert.equal(role, 'moderator');
          return route.fulfill({ json: { ...report, status, excerpt } });
        case 'review': {
          const body = request.postDataJSON();
          assert.equal(request.method(), 'POST');
          assert.deepEqual(body, { id: '71', outcome: 'actioned', version: date });
          status = body.outcome;
          entries.push({ actor: 'moderator@example.test', report_id: '71', outcome: status, at: date });
          return route.fulfill({ json: { status } });
        }
        case 'audit':
          return route.fulfill({ json: { items: entries, next: null } });
        default:
          return route.fulfill({ status: 404 });
      }
    });

    await page.goto(start);
    await page.getByRole('heading', { name: 'รายงานที่รอตรวจ' }).waitFor();
    await page.getByText('รอบล่าสุดล้มเหลว').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (role === 'moderator') {
      await page.getByRole('button', { name: 'ดูรายละเอียดรายงาน 71' }).click();
      await page.getByText(excerpt, { exact: true }).waitFor();
      assert.equal(await page.locator('dialog b').count(), 0);
      await page.getByRole('button', { name: 'บันทึกว่าจัดการแล้ว' }).click();
      await page.getByText('บันทึกผลตรวจแล้ว', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'เปิดประวัติทั้งหมด' }).click();
      await page.getByText('moderator@example.test').waitFor();
    } else {
      assert.equal(await page.getByRole('button', { name: 'ดูรายละเอียดรายงาน 71' }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'ประวัติการจัดการ' }).count(), 0);
    }
    await page.getByRole('button', { name: 'สถานะบริการ' }).click();
    await page.getByText('รอบล่าสุดล้มเหลว').waitFor();
    await page.getByRole('button', { name: 'สถิติการใช้งาน' }).click();
    await page.getByRole('img', { name: 'กราฟการใช้งานและการเข้าสู่ระบบรายวัน' }).waitFor();
    await page.getByRole('button', { name: '7 วัน' }).click();
    await page.getByText('ดูตัวเลขรายวัน', { exact: true }).click();
    assert.equal(await page.locator('.usage-table tbody tr').count(), 7);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Passed', role, width + 'px');
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
