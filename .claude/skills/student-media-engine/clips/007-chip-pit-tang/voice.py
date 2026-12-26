"""voice/raw.mp3 → voice.m4a + voice-map.js · บีบช่วงเงียบ แล้วเว้นตรงจุดเฉลย · clip.html ใช้ v(วินาทีในไฟล์ดิบ)"""
import subprocess as sp, json, os
os.chdir(os.path.dirname(os.path.abspath(__file__))); SP = 1.05
# ช่วงพูดในไฟล์ดิบ (เริ่ม, จบ, เว้นต่อท้ายกี่วิ)
P = [(0,1.5,.14),(1.63,2.48,.5),(3.18,4.66,.42),(5.63,6.78,.14),(6.95,7.86,.36),(8.4,11.42,.36),(12.01,13.84,.26),(14.21,15.22,.42),(15.82,17.62,.36),(18.03,20.09,.42),(20.62,21.39,.2),(21.68,23.2,.22),(23.47,24.83,.4),(25.45,27.14,.45),(27.78,28.81,.7),(29.39,30.28,.5),(30.82,32.28,.26),(32.63,34.52,.4),(34.95,36.34,.6),(36.6,37.22,.95),(37.73,39.17,.36),(39.58,41.05,.22),(41.35,43.04,.26),(43.37,44.72,.5),(45.25,45.81,.22),(46.1,47.76,.26),(48.07,49.1,.3),(49.45,50.64,.4),(51.14,52.25,.3),(52.6,54.65,1.1)]
t = 0; M = []; fl = []
for i, (a, b, g) in enumerate(P):
    M.append([a, b, round(t, 3)]); d = (b - a) / SP + g; t += d
    fl.append(f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={SP},afade=t=in:d=0.02,afade=t=out:st={(b-a)/SP-.04}:d=0.04,apad=whole_dur={d}[s{i}]")
fl.append(''.join(f'[s{i}]' for i in range(len(P))) + f'concat=n={len(P)}:v=0:a=1,acompressor=threshold=-30dB:ratio=3:attack=5:release=150:makeup=2[o]')
sp.run(['ffmpeg', '-v', 'error', '-y', '-i', 'voice/raw.mp3', '-filter_complex', ';'.join(fl), '-map', '[o]', '-c:a', 'aac', '-b:a', '160k', 'voice.m4a'], check=True)
open('voice-map.js', 'w').write(f'// สร้างโดย voice.py\nconst M = {json.dumps(M)};\nexport const VEND = {t:.3f}, v = x => {{ const s = M.findLast(m => x >= m[0]) || M[0]; return +(s[2] + (Math.min(x, s[1]) - s[0]) / {SP}).toFixed(3); }};\n')
print('ยาว', round(t, 2), M)
