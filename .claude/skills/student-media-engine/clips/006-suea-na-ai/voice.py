"""voice/raw.mp3 → voice.m4a + voice-map.js · บีบช่วงเงียบ แล้วเว้นตรงจุดเฉลย · clip.html ใช้ v(วินาทีในไฟล์ดิบ)"""
import subprocess as sp, json, os
os.chdir(os.path.dirname(os.path.abspath(__file__))); SP = 1.05
# ช่วงพูดในไฟล์ดิบ (เริ่ม, จบ, เว้นต่อท้ายกี่วิ)
P = [(0, 1.66, .16), (1.87, 3.63, .36), (3.98, 5.36, .45), (5.94, 7.0, .2), (7.28, 9.15, .38), (9.62, 13.63, .4), (14.09, 15.64, .3), (15.95, 17.4, .65), (17.88, 19.2, .4), (19.6, 21.42, .85), (21.9, 23.2, .4), (23.7, 25.75, .28), (26.13, 28.0, .3), (28.38, 30.25, .5), (30.58, 32.95, .42), (33.6, 35.78, .5), (36.32, 37.72, .22), (37.84, 39.12, .4), (39.58, 40.83, .4), (41.25, 42.97, .38), (43.28, 44.51, .5), (44.92, 45.59, .2), (45.74, 46.95, .45), (47.38, 49.68, 1.1)]
t = 0; M = []; fl = []
for i, (a, b, g) in enumerate(P):
    M.append([a, b, round(t, 3)]); d = (b - a) / SP + g; t += d
    fl.append(f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={SP},afade=t=in:d=0.02,afade=t=out:st={(b-a)/SP-.04}:d=0.04,apad=whole_dur={d}[s{i}]")
fl.append(''.join(f'[s{i}]' for i in range(len(P))) + f'concat=n={len(P)}:v=0:a=1,acompressor=threshold=-30dB:ratio=3:attack=5:release=150:makeup=2[o]')
sp.run(['ffmpeg', '-v', 'error', '-y', '-i', 'voice/raw.mp3', '-filter_complex', ';'.join(fl), '-map', '[o]', '-c:a', 'aac', '-b:a', '160k', 'voice.m4a'], check=True)
open('voice-map.js', 'w').write(f'// สร้างโดย voice.py\nconst M = {json.dumps(M)};\nexport const VEND = {t:.3f}, v = x => {{ const s = M.findLast(m => x >= m[0]) || M[0]; return +(s[2] + (Math.min(x, s[1]) - s[0]) / {SP}).toFixed(3); }};\n')
print('ยาว', round(t, 2), M)
