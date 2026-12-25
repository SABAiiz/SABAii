"""ต่อเสียงดิบ 3 ท่อน (voice/) → voice.m4a + voice-map.js : บีบช่วงเงียบยาว เร่ง SP เท่า แทรกช่วงว่างให้ภาพ
clip.html เรียก v(ท่อน, วินาทีในไฟล์ดิบ) ได้เวลาในคลิป แก้ตรงนี้แล้วรันใหม่ ภาพเลื่อนตามเอง"""
import subprocess as sp, json, re, os
os.chdir(os.path.dirname(os.path.abspath(__file__))); SP = 1.05; KEEP = .36
F = {1: 'voice/1-keng.mp3', 2: 'voice/2-bas.mp3', 3: 'voice/3-keng.mp3'}
# (ท่อน, เริ่ม, จบ, เว้นต่อท้ายกี่วิในคลิป)
PARTS = [(1, 0, 8.03, .5), (1, 8.04, 12.19, .95), (1, 12.2, 13.5, .7), (1, 13.55, 18.25, .5), (1, 18.3, 19.85, .15), (2, 0, 4.05, .1), (3, 0, 6.1, 2.1), (3, 7.45, 18, .65), (3, 18.1, 20.6, .4), (3, 20.65, 25.92, 0)]
seg = []
for f, a, b, gap in PARTS:
    o = sp.run(['ffmpeg', '-hide_banner', '-i', F[f], '-af', 'silencedetect=n=-38dB:d=0.4', '-f', 'null', '-'], capture_output=True, text=True).stderr
    cur = a
    for s, e in re.findall(r'silence_start: ([\d.]+).*?silence_end: ([\d.]+)', o, re.S):
        s, e = float(s), float(e)
        if s > cur and e < b and (f, round(s)) != (3, 23): seg.append((f, cur, s + KEEP / 2, 0)); cur = e - KEEP / 2
    seg.append((f, cur, b, gap))
t = 0; M = []; fl = []
for i, (f, a, b, g) in enumerate(seg):
    M.append([f, round(a, 3), round(b, 3), round(t, 3)]); d = (b - a) / SP; t += d + g
    fl.append(f"[{f-1}:a]atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={SP},afade=t=in:d=0.008,apad=whole_dur={d+g}[s{i}]")
fl.append(''.join(f'[s{i}]' for i in range(len(seg))) + f'concat=n={len(seg)}:v=0:a=1,acompressor=threshold=-30dB:ratio=3:attack=5:release=150:makeup=2[o]')
sp.run(['ffmpeg', '-v', 'error', '-y', *sum((['-i', x] for x in F.values()), []), '-filter_complex', ';'.join(fl), '-map', '[o]', '-c:a', 'aac', '-b:a', '160k', 'voice.m4a'], check=True)
open('voice-map.js', 'w').write(f'// สร้างโดย voice.py\nconst SP = {SP}, M = {json.dumps(M)};\nexport const VEND = {t:.3f}, v = (f, x) => {{ const m = M.filter(m => m[0] === f), s = m.findLast(m => x >= m[1]) || m[0]; return +(s[3] + (Math.min(x, s[2]) - s[1]) / SP).toFixed(3); }};\n')
print('ยาว', round(t, 2))
