"""ต่อเสียงพากย์: python3 clips/engine/voice.py clips/<คลิป>  อ่าน voice/plan.json → voice.m4a + lines.js
plan.json: {"tempo": 1.05, "lines": [[ไฟล์, [[เริ่ม, จบ], …ทีละวรรค (วินาทีในไฟล์ดิบ)], เว้นท้าย, เว้นระหว่างวรรคอย่างน้อย (ไม่ใส่ = ตามเสียงจริง)], …]}
แต่ละบรรทัดปรับความดังเข้าหากัน (เสียงกระซิบไม่จม เสียงตะโกนยังดังกว่านิดหน่อย)"""
import sys, json, subprocess, os
import numpy as np
SR = 48000; d = sys.argv[1]; P = json.load(open(f'{d}/voice/plan.json')); T = P.get('tempo', 1); raw = {}
def load(n):
    if n not in raw: raw[n] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{d}/voice/{n}.mp3', '-af', f'atempo={T}', '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    return raw[n]
out = np.zeros(SR * 120, np.float32); t = 0.; V = []
for n, ph, after, *gap in P['lines']:
    x = load(n); v = np.concatenate([x[int(a / T * SR):int(b / T * SR)] for a, b in ph]); rms = 20 * np.log10(np.sqrt(np.mean(v ** 2)) + 1e-9); g = 10 ** (np.clip((-19 - rms) * .7, -9, 9) / 20)
    row = []
    for i, (a, b) in enumerate(ph):
        a, b = a / T, b / T
        if i: t += max(a - ph[i - 1][1] / T, gap[0] if gap else 0)
        i0, i1 = max(0, int((a - .03) * SR)), int((b + .1) * SR); s = x[i0:i1] * g; k = int(.012 * SR); s = s.copy(); s[:k] *= np.linspace(0, 1, k); s[-4 * k:] *= np.linspace(1, 0, 4 * k)
        o = max(0, int(t * SR) - (int(a * SR) - i0)); out[o:o + len(s)] += s; row.append(round(t, 3)); t += b - a
    V.append(row + [round(t, 3)]); t += after
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '160k', f'{d}/voice.m4a'], input=np.clip(out[:int((t + .3) * SR)], -1, 1).tobytes(), check=True)
open(f'{d}/lines.js', 'w').write('// สร้างโดย engine/voice.py · ทีละบรรทัดตาม voice.txt: [เริ่มวรรค 1, เริ่มวรรค 2, …, จบ] วินาทีในคลิป\nexport const VOICE = ' + json.dumps(V) + ';\n'); print(os.path.basename(d), 'พูดจบที่', V[-1][-1])
