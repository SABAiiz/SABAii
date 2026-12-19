// ภาพจอหน้าโน้ตงาน (ธีมเรียบ ภาพเต็มจอ) สำหรับหน้า "พร้อมแล้ว!" ตอนจบแบบสอบถาม → assets/onboard/note-page.jpg
// ใช้รูปโน้ตจริง + ชื่องาน/วิชาที่ตรงกับรูป
// ใช้: node scripts/onboard-note-shot.cjs   (ต้องมี playwright + รูปใน assets/landing/photos/)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = { clean: ['notes.jpg', 'สรุปบทที่ 2 ระบบหายใจ', 'วิทยา', 'todo'] }; // 0.70.3 ธีมเดียว
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
(async () => {
  const browser = require(path.join(ROOT, 'tests/fake-login.cjs')).autoSignIn(await chromium.launch());
  for (const [theme, [photo, title, subj, status]] of Object.entries(SHOTS)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 440 / 390, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await ctx.clock.install({ time: new Date('2026-11-28T12:40:00Z') });
    await ctx.route('http://sabaii.test/**', r => {
      let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html';
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const p = await ctx.newPage();
    await p.goto('http://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await p.click('#ob-skip'); await p.waitForTimeout(300);
    const id = await p.evaluate(async ([theme, photo, title, subj, status]) => {
      const s = window.__sabaii; await s.setPref('note_theme', theme);
      const sub = s.state.subjects.find(x => x.name.includes(subj));
      const [t] = await s.addTasks([{ title, subject_id: sub?.id || null, due_date: '2026-11-29', est_min: 25 }]);
      const b = await (await fetch('assets/landing/photos/' + photo)).blob();
      await s.addAttachment(t.id, { kind: 'image', blob: b, mime_type: 'image/jpeg', size: b.size });
      await s.addAttachment(t.id, { kind: 'text', text: 'ครูบอกทำแค่ข้อคี่ · ส่งในห้อง' });
      if (status === 'doing') await s.patchTask(t.id, { status: 'doing', started_at: new Date(Date.now() - 9 * 60e3).toISOString(), paused_at: null, paused_ms: 0 });
      return t.id;
    }, [theme, photo, title, subj, status]);
    await p.evaluate(id => window.__ui.openNotes(id), id); await p.waitForTimeout(1200);
    await p.evaluate(() => document.getElementById('toast')?.classList.remove('show')); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(ROOT, 'assets/onboard/note-page.jpg'), type: 'jpeg', quality: 82 });
    await ctx.close();
    console.log('ok', theme);
  }
  await browser.close();
})();
