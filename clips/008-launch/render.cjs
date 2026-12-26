// node clips/008-launch/render.cjs --still 1,3.2  → build/stills.jpg · ไม่ใส่ = เรนเดอร์ทั้งตัว 1080p60 (ช่วงเร็วถ่าย 4 ช็อตต่อเฟรมแล้วเฉลี่ย = เบลอจริง)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const dir = __dirname, R = path.join(dir, '../..'), B = path.join(dir, 'build'), arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1); };
const open = async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.route('http://clip.test/**', r => { const u = decodeURIComponent(new URL(r.request().url()).pathname), f = [dir, R].map(d => path.join(d, u)).find(f => fs.existsSync(f)); if (!f) { console.error('ไม่มีไฟล์', u); return r.fulfill({ status: 404 }); } r.fulfill({ body: fs.readFileSync(f), contentType: T[path.extname(f)] || 'application/octet-stream' }); });
  await p.goto('http://clip.test/clip.html'); await p.evaluate(() => window.ready); return p; };
(async () => {
  const still = arg('--still'), n = Math.min(still || process.argv.includes('--part') ? 1 : 4, os.cpus().length), pages = await Promise.all(Array.from({ length: n }, open)), [D, C, FAST] = await pages[0].evaluate(() => [window.DUR, window.CUES, window.FAST]);
  fs.writeFileSync(path.join(B, 'cues.json'), JSON.stringify({ duration: D, cues: C })); if (process.argv.includes('--cues')) { for (const p of pages) await p.context().browser().close(); return; }
  const part = arg('--part', '0/1').split('/').map(Number), fps = 60, jobs = []; const F = path.join(B, still ? arg('--out', 'stills') : 'frames'); if (still || part[1] === 1) fs.rmSync(F, { recursive: true, force: true }); fs.mkdirSync(F, { recursive: true });
  if (still) still.split(',').forEach((t, i) => jobs.push([+t, String(i).padStart(3, '0')]));
  else { const N = Math.round(D * fps), blk = i => Math.floor(i / 30) % part[1] === part[0]; for (let i = 0; i < N; i++) { if (!blk(i)) continue; // แบ่งเป็นท่อนละครึ่งวิ สลับกันทำ งานหนักเบาเฉลี่ยเท่ากัน
      const t = i / fps, f = FAST.some(([a, b]) => t >= a && t <= b), id = String(i).padStart(4, '0'); if (f) for (let k = 0; k < 4; k++) jobs.push([t + k / 4 * .55 / fps, id + '-' + k]); else jobs.push([t, id]); } }
  let next = 0; const t0 = Date.now();
  await Promise.all(pages.map(async p => { while (next < jobs.length) { const [t, id] = jobs[next++]; await p.evaluate(t => { window.seek(t); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, t); await p.screenshot({ path: path.join(F, id + '.jpg'), type: 'jpeg', quality: 95 }); } }));
  await Promise.all(pages.map(p => p.context().browser().close())); console.log(jobs.length, 'ภาพ', ((Date.now() - t0) / 1000).toFixed(1), 'วิ');
  if (still) run('montage', [path.join(F, '*.jpg'), '-geometry', arg('--size', '640x360') + '+3+3', '-tile', arg('--cols', '3') + 'x', path.join(B, arg('--out', 'stills') + '.jpg')]);
})();
