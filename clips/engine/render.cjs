// เรนเดอร์คลิป: node clips/engine/render.cjs <โฟลเดอร์คลิป> [--still 1.2,3.4 | every0.8 [--safe]]
//   --audio = แก้แต่เสียง ใช้เฟรมเดิม · --only 32,35.5 = ถ่ายใหม่เฉพาะช่วงวินาทีนั้น (ความยาวคลิปต้องเท่าเดิม)
//   ใส่เสียงพากย์: วางไฟล์ในโฟลเดอร์คลิป แล้วเพิ่ม "voice": "voice.m4a" ใน clip.json (เพลงหรี่ลงเองตอนมีคนพูด)
//   clip.html ต้องมี window.ready (promise) · window.seek(t) · window.CUES (เสียง)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { spawnSync, spawn } = require('child_process');
const R = path.join(__dirname, '../..'), dir = path.resolve(process.argv[2]), B = path.join(dir, 'build');
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || true; };
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'clip.json'), 'utf8')); let N = Math.round(cfg.duration * cfg.fps); // คลิปที่มี window.END ใช้ความยาวจากหน้าเว็บแทน duration
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1); };
(async () => {
  const b = await chromium.launch();
  const open = async () => {
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); p.on('pageerror', e => { console.error(e); process.exit(1); });
    await p.route('http://clip.test/**', r => { const u = decodeURIComponent(new URL(r.request().url()).pathname); const f = [dir, path.join(R, 'clips'), R].map(d => path.join(d, u)).find(f => fs.existsSync(f)); if (!f) { console.error('ไม่มีไฟล์', u); return r.fulfill({ status: 404, body: '' }); } r.fulfill({ status: 200, contentType: T[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    await p.goto('http://clip.test/clip.html'); await p.evaluate(() => window.ready); const E = await p.evaluate(() => window.END); if (E) { cfg.duration = E; N = Math.round(E * cfg.fps); } return p;
  };
  const still = arg('--still');
  if (still) {
    const p = await open(); if (arg('--safe')) await p.evaluate(() => { const d = document.createElement('div'); d.className = 'safe'; document.body.append(d); });
    const ts = still.startsWith('every') ? Array.from({ length: Math.ceil(cfg.duration / +still.slice(5)) }, (_, i) => +(i * still.slice(5)).toFixed(2)) : still.split(','), fs2 = [];
    for (const t of ts) { await p.evaluate(t => window.seek(t), +t); const f = path.join(B, `still-${t}.png`); await p.screenshot({ path: f }); fs2.push('-i', f); }
    run('ffmpeg', ['-v', 'error', '-y', ...fs2, '-filter_complex', ts.length > 8 ? ts.map((_, i) => `[${i}]scale=240:-1[a${i}]`).join(';') + ';' + ts.map((_, i) => `[a${i}]`).join('') + `xstack=inputs=${ts.length}:fill=white:layout=${ts.map((_, i) => `${i % 9 * 244}_${(i / 9 | 0) * 432}`).join('|')}` : (ts.length > 1 ? `hstack=${ts.length},` : '') + `scale=${Math.min(2000, 420 * ts.length)}:-1`, path.join(B, 'stills.png')]);
    return b.close();
  }
  const F = path.join(B, 'frames'); const A = process.argv.includes('--audio'), O = arg('--only')?.split(',').map(x => x * cfg.fps); if (!A && !O) fs.rmSync(F, { recursive: true, force: true }); fs.mkdirSync(F, { recursive: true });
  let next = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: Math.min(4, require('os').cpus().length) }, async (_, w) => {
    const p = await open();
    if (!w) fs.writeFileSync(path.join(B, 'cues.json'), JSON.stringify({ duration: cfg.duration, cues: await p.evaluate(() => window.CUES) }));
    while (!A && next < N) { const i = next++; if (O && (i < O[0] || i > O[1])) continue; await p.evaluate(t => window.seek(t), i / cfg.fps); await p.screenshot({ path: path.join(F, String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 96 }); }
  }));
  await b.close(); console.log(cfg.duration, 'วิ ·', N, 'เฟรม', Math.round((Date.now() - t0) / 1000), 'วิ');
  run('python3', [path.join(__dirname, 'audio.py'), path.join(B, 'cues.json'), path.join(B, 'audio.wav')]);
  const LOUD = 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000', mp4 = path.join(dir, path.basename(dir) + '.mp4');
  run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(cfg.fps), '-i', path.join(F, '%05d.jpg'), '-i', path.join(B, 'audio.wav'), ...(cfg.voice ? ['-i', path.join(dir, cfg.voice), '-filter_complex', `[2:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=80,loudnorm=I=-16:TP=-2,aresample=48000,apad,atrim=0:${cfg.duration},asplit[v][k];[1:a]aresample=48000,volume=.7[m];[m][k]sidechaincompress=threshold=.02:ratio=8:attack=15:release=300[d];[d][v]amix=inputs=2:normalize=0,${LOUD}[a]`, '-map', '0:v', '-map', '[a]'] : ['-af', LOUD]), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', mp4]);
  run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,r_frame_rate', '-of', 'compact', mp4]);
})();
