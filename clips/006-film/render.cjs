// เรนเดอร์หนังเปิดตัว 1920×1080
//   node clips/006-film/render.cjs --still 1,3.2,7      → build/stills.png (ตรวจภาพ)
//   node clips/006-film/render.cjs [--fps 60]           → 006-film.mp4
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const dir = __dirname, R = path.join(dir, '../..'), B = path.join(dir, 'build'), DUR = 55;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1); };
const open = async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.route('http://film.test/**', r => { const u = decodeURIComponent(new URL(r.request().url()).pathname), f = [dir, R].map(d => path.join(d, u)).find(f => fs.existsSync(f)); if (!f) { console.error('ไม่มีไฟล์', u); return r.fulfill({ status: 404, body: '' }); } r.fulfill({ contentType: T[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await p.goto('http://film.test/clip.html'); await p.evaluate(() => window.ready); return p;
};
(async () => {
  const n = Math.min(4, os.cpus().length), pages = await Promise.all(Array.from({ length: n }, open)), still = arg('--still');
  fs.writeFileSync(path.join(B, 'cues.json'), JSON.stringify({ duration: DUR, cues: await pages[0].evaluate(() => window.CUES) }));
  const fps = +arg('--fps', 60), ts = still ? still.split(',').map(Number) : Array.from({ length: DUR * fps }, (_, i) => i / fps);
  const F = path.join(B, still ? 'stills' : 'frames'); fs.rmSync(F, { recursive: true, force: true }); fs.mkdirSync(F, { recursive: true });
  let next = 0; const t0 = Date.now();
  await Promise.all(pages.map(async p => { while (next < ts.length) { const i = next++; await p.evaluate(t => { window.seek(t); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, ts[i]); await p.screenshot({ path: path.join(F, String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 95 }); if (!still && i % 300 === 0) console.log(i, '/', ts.length, Math.round((Date.now() - t0) / 1000) + 'วิ'); } }));
  await Promise.all(pages.map(p => p.context().browser().close())); console.log(ts.length, 'เฟรม', ((Date.now() - t0) / 1000).toFixed(1), 'วิ');
  if (still) return run('ffmpeg', ['-v', 'error', '-y', '-i', path.join(F, '%05d.jpg'), '-vf', `scale=640:-1,tile=3x${Math.ceil(ts.length / 3)}`, '-frames:v', '1', path.join(B, 'stills.png')]);
  run('python3', [path.join(dir, 'score.py'), path.join(B, 'cues.json'), path.join(B, 'audio.wav')]);
  const mp4 = path.join(dir, '006-film.mp4');
  run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(F, '%05d.jpg'), '-i', path.join(B, 'audio.wav'), '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-t', String(DUR), mp4]);
  run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,r_frame_rate', '-of', 'compact', mp4]);
})();
