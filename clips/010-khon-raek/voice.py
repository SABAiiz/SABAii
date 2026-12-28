"""voice/raw.mp3 (ElevenLabs v4 · Mira 0DvLL27RgqOF54UAnhGx) → voice.m4a: ตัดทีละวลีแล้ววางตามเวลาของฉากใน clip.html · เร็วไม่เกิน 1.05 เท่า"""
import subprocess as sp, os
os.chdir(os.path.dirname(os.path.abspath(__file__))); SP = 1.05; END = 31.05
# (เริ่ม, จบ ในไฟล์ดิบ, วางที่วินาทีของคลิป)
P = [(0.06, 2.5, .08), (3.0, 4.38, 2.6), (4.64, 6.3, 4.85), (6.68, 7.63, 6.6), (7.82, 8.56, 7.55), (9.38, 10.02, 11.0), (11.08, 15.48, 12.3), (15.94, 18.7, 16.75), (19.05, 20.96, 20.45), (21.34, 22.5, 23.0), (22.83, 24.06, 24.15), (24.82, 27.2, 25.55), (27.69, 30.16, 28.4)]
f = []
for i, (a, b, at) in enumerate(P):
    d = (b - a) / SP; nx = P[i + 1][2] if i + 1 < len(P) else END; print(f'{at:.2f}-{at + d:.2f} ก่อนวลีถัดไป {nx - at - d:.2f}'); assert at + d <= nx + .02
    f.append(f'[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={SP},afade=t=in:d=0.02,afade=t=out:st={d - .05}:d=0.05,adelay={int(at * 1000)}:all=1[s{i}]')
f.append(''.join(f'[s{i}]' for i in range(len(P))) + f'amix=inputs={len(P)}:normalize=0,acompressor=threshold=-28dB:ratio=3:attack=5:release=150:makeup=2,apad,atrim=0:{END}[o]')
sp.run(['ffmpeg', '-v', 'error', '-y', '-i', 'voice/raw.mp3', '-filter_complex', ';'.join(f), '-map', '[o]', '-c:a', 'aac', '-b:a', '160k', 'voice.m4a'], check=True)
