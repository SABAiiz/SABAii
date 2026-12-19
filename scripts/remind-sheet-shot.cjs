// ภาพหน้า "จะให้เตือนตอนไหน" ของจริง (มืด/สว่าง) → ไฟล์ที่ส่งเป็นอาร์กิวเมนต์
//   node scripts/remind-sheet-shot.cjs <out-dir> [tag]   (Supabase ปลอมจาก tests/fake-login.cjs)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { signedIn } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || ROOT, TAG = process.argv[3] || 'now';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function run(theme, state) {
  const browser = await chromium.launch();
  const ctx = await signedIn(await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' }));
  await ctx.addInitScript(th => { try { localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii.theme', th); } catch {}
    // ไมค์ปลอม: กำลังฟังค้างไว้
    window.webkitSpeechRecognition = window.SpeechRecognition = class { start() {} stop() {} abort() {} };
  }, theme);
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state);
  await wait(800);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(300); }
  const id = await page.evaluate(async () => {
    const s = window.__sabaii;
    const [t] = await s.addTasks([{ title: 'ใบงานลำดับเลขคณิต', subject_name: 'คณิตศาสตร์' }]);
    const blob = await (await fetch('assets/landing/photos/class.jpg')).blob();
    await s.addAttachment(t.id, { kind: 'image', blob, mime_type: 'image/jpeg', size: blob.size });
    return t.id;
  });
  await page.evaluate(i => window.__ui.openNotes(i), id); await wait(1200);
  await page.evaluate(async i => { const m = await import('/src/features/notify.js'); m.taskRemindModal(window.__sabaii.state.tasks.find(t => t.id === i)); }, id);
  await wait(900);
  if (state === 'done') { await page.click('.tr-ex button'); await wait(900); }
  const f = path.join(OUT, `remind-${TAG}-${theme}-${state}.png`);
  await page.screenshot({ path: f });
  await browser.close();
  console.log(f);
}
(async () => { for (const th of ['dark', 'light']) for (const st of ['listen', 'done']) await run(th, st); })().catch(e => { console.error(e); process.exit(1); });
