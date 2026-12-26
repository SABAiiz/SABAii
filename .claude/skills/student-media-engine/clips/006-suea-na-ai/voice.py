"""voice/raw.mp3 → voice.m4a + voice-map.js · บีบช่วงเงียบ แล้วเว้นตรงจุดเฉลย · clip.html ใช้ v(วินาทีในไฟล์ดิบ)"""
import subprocess as sp, json, os
os.chdir(os.path.dirname(os.path.abspath(__file__))); SP = 1.05
# ช่วงพูดในไฟล์ดิบ (เริ่ม, จบ, เว้นต่อท้ายกี่วิ)
P = [(0, 1.3, .2), (1.68, 3.95, .22), (4.16, 6.66, .32), (7.06, 9.92, .3), (10.26, 14.7, .36), (15.12, 17.42, .3), (17.75, 20.4, .4), (20.85, 22.32, .15), (22.44, 23.2, .75), (23.71, 24.7, .4), (24.9, 26.65, .85), (27.08, 30.82, .45), (32.27, 35.2, .9)]
t = 0; M = []; fl = []
for i, (a, b, g) in enumerate(P):
    M.append([a, b, round(t, 3)]); d = (b - a) / SP + g; t += d
    fl.append(f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={SP},afade=t=in:d=0.02,afade=t=out:st={(b-a)/SP-.04}:d=0.04,apad=whole_dur={d}[s{i}]")
fl.append(''.join(f'[s{i}]' for i in range(len(P))) + f'concat=n={len(P)}:v=0:a=1,acompressor=threshold=-30dB:ratio=3:attack=5:release=150:makeup=2[o]')
sp.run(['ffmpeg', '-v', 'error', '-y', '-i', 'voice/raw.mp3', '-filter_complex', ';'.join(fl), '-map', '[o]', '-c:a', 'aac', '-b:a', '160k', 'voice.m4a'], check=True)
open('voice-map.js', 'w').write(f'// สร้างโดย voice.py\nconst M = {json.dumps(M)};\nexport const VEND = {t:.3f}, v = x => {{ const s = M.findLast(m => x >= m[0]) || M[0]; return +(s[2] + (Math.min(x, s[1]) - s[0]) / {SP}).toFixed(3); }};\n')
print('ยาว', round(t, 2), M)
