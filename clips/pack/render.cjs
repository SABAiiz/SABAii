// เรนเดอร์คลิปทั้งชุด: node clips/pack/render.cjs [010,011 | 010-030] [--still] [--jobs 4] [--voice]
//   --still = ถ่ายทุกฉาก (กลางฉากกับท้ายฉาก) รวมเป็นแผ่นเดียวต่อคลิป ลง build/still/<id>.jpg พร้อมรายงานคำล้น
//   --voice = ใส่เสียงพากย์จาก build/voice (ทำด้วย say.mjs + voice.py ก่อน) ลง build/out-voice
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process');
const D = __dirname, CL = path.join(D, '..'), B = path.join(D, 'build'), still = process.argv.includes('--still'), voice = process.argv.includes('--voice'), ji = process.argv.indexOf('--jobs'), J = ji > 0 ? +process.argv[ji + 1] : 4, FPS = 30, OUT = voice ? 'out-voice' : 'out';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const sh = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8' }); if (r.status) throw Error(c + ' ' + r.stderr.slice(-400)); return r.stdout; };
(async () => {
  const { ALL } = await import(path.join(D, 'scripts/index.mjs')); let L = ALL;
  const pick = process.argv[2]; if (pick && !pick.startsWith('--')) L = ALL.filter(c => pick.split(',').some(p => { const [a, b] = p.split('-'); return b ? c.id >= a && c.id <= b : c.id === a; }));
  for (const d of [OUT, 'still', 'cues']) fs.mkdirSync(path.join(B, d), { recursive: true });
  const br = await chromium.launch(); let k = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: Math.min(J, L.length) }, async () => {
    const p = await br.newPage({ viewport: { width: 1080, height: 1920 } }); let bad = [];
    p.on('pageerror', e => bad.push('ERR ' + e.message)); const cache = new Map();
    await p.route('http://clip.test/**', r => { const u = decodeURIComponent(new URL(r.request().url()).pathname); const f = [D, CL, path.join(CL, '..')].map(d => path.join(d, u)).find(f => fs.existsSync(f) && fs.statSync(f).isFile()); if (!f) { bad.push('ไม่มีไฟล์ ' + u); return r.fulfill({ status: 404, body: '' }); } r.fulfill({ status: 200, contentType: T[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    while (k < L.length) {
      const c = L[k++]; bad = [];
      try {
        await p.goto('http://clip.test/pack.html?id=' + c.id + (voice ? '&voice' : '')); await p.waitForFunction(() => window.ready || 0, null, { timeout: 15000 }); await p.evaluate(() => window.ready);
        const { D: dur, st, cues, lint } = await p.evaluate(() => ({ D: window.D, st: window.STARTS, cues: window.CUES, lint: window.LINT }));
        const name = `${c.id}-${c.n}`;
        if (still) {
          const ts = []; st.forEach((a, i) => { const b = st[i + 1] ?? dur, w = b - a; if (!i) ts.push(0); if (c.S[i].k === 'app') ts.push(a + w * .3, a + w * .62); if (c.S[i].k === 'toon' || (c.S[i].k === 'meme' && Array.isArray(c.S[i].T))) for (let x = a + 1.2; x < b - 1; x += w / Math.max(2, (c.S[i].B || c.S[i].T).length)) ts.push(x); ts.push(b - .1); });
          const F = []; for (const [i, t] of ts.entries()) { await p.evaluate(t => window.seek(t), t); const f = path.join(B, 'still', `_${c.id}_${i}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 80 }); F.push(f); }
          sh('ffmpeg', ['-v', 'error', '-y', ...F.flatMap(f => ['-i', f]), '-filter_complex', F.map((_, i) => `[${i}]scale=270:480,drawbox=x=0:y=0:w=270:h=480:color=gray:t=1[s${i}]`).join(';') + ';' + F.map((_, i) => `[s${i}]`).join('') + (F.length > 1 ? `hstack=${F.length}` : 'null'), '-q:v', '3', path.join(B, 'still', c.id + '.jpg')]); F.forEach(f => fs.unlinkSync(f));
        } else {
          const cj = path.join(B, 'cues', c.id + '.json'), wav = path.join(B, 'cues', c.id + '.wav'), mp4 = path.join(B, OUT, name + '.mp4'); fs.writeFileSync(cj, JSON.stringify({ duration: dur, cues, vdir: path.join(B, 'voice'), tr: c.tr || 0, seed: +c.id })); sh('python3', [path.join(CL, 'engine/audio.py'), cj, wav]);
          const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-', '-i', wav, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '20', '-preset', 'faster', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', dur, mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
          const done = new Promise((y, n) => ff.on('close', x => x ? n(Error('ffmpeg ' + x)) : y()));
          const f0 = Date.now(); for (let i = 0, N = Math.round(dur * FPS); i < N; i++) { await p.evaluate(t => window.seek(t), i / FPS); const j = await p.screenshot({ type: 'jpeg', quality: 92 }); if (!ff.stdin.write(j)) await new Promise(r => ff.stdin.once('drain', r)); }
          ff.stdin.end(); await done; bad.fps = (dur * FPS / (Date.now() - f0) * 1000).toFixed(1); fs.unlinkSync(wav);
        }
        console.log(name, dur.toFixed(2) + 'วิ', bad.fps ? bad.fps + 'fps' : '', [...bad, ...lint].join(' | ') || 'ok');
      } catch (e) { console.log(c.id, 'พัง', e.message.split('\n')[0], bad.join(' | ')); }
    }
  })); await br.close(); console.log(L.length, 'คลิป', Math.round((Date.now() - t0) / 1000), 'วิ');
})();
