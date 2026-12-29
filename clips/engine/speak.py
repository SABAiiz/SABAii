"""พากย์ฟรีทั้งคลิป (VoxCPM2 · Apache-2.0 ใช้โปรโมทได้ · เสียงออกแบบจากคำบรรยาย ไม่ได้โคลนใคร)
python3 clips/engine/speak.py <โมเดล VoxCPM2> <โมเดลถอดเสียง> <คลิป> [<คลิป> …] [--redo 3,7]
อ่าน voice.txt: บรรทัดแรก @ชื่อเสียง · บรรทัดละประโยค แบ่งวรรคด้วย | · เขียน SABAii ว่า "สบาย"
→ voice/00.mp3 … + voice/plan.json (เวลาทีละวรรคหาจากการถอดเสียง) แล้วรัน engine/voice.py ต่อ · เว้นท้ายบรรทัดแก้ใน plan.json ได้
ติดตั้ง: pip install torch "numba>=0.61" voxcpm soundfile sherpa-onnx pythainlp"""
import sys, os, re, json, time, difflib, subprocess as sp, numpy as np, torch, soundfile as sf, sherpa_onnx as so
from pythainlp.util import num_to_thaiword as NW, thai_digit_to_arabic_digit as AD
A = sys.argv[1:]; redo = set(); align = '--align' in A  # --align = ไม่อัดใหม่ แค่หาเวลาทีละวรรคจาก mp3 ที่มี
if align: A.remove('--align')
if '--redo' in A: i = A.index('--redo'); redo = {int(x) for x in A[i + 1].split(',')}; del A[i:i + 2]
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f  # torch รุ่นใหม่ตัดออก
if not align: from voxcpm import VoxCPM
M, ASR, *clips = A; torch.set_num_threads(4)
DESIGN = {
  'keng': 'A 20-year-old Thai man, playful and witty TikTok narrator, casual, lively, natural conversational pace',
  'girl': 'A young Thai woman, bright and friendly, telling a funny story to a friend, natural and expressive',
  'bas': 'A Thai teenage boy, deadpan funny, relaxed, talking to classmates',
  'crew': 'A Thai female flight attendant making a cabin announcement, calm, polite, smooth, warm, professional',
  'chef': 'A Thai male TV cooking show host in his thirties, energetic, theatrical, confident, cheerful' }
SAMPLE = 'วันนี้มีเรื่องจะเล่าให้ฟัง เรื่องนี้เกิดขึ้นที่โรงเรียนของเรา ตอนแรกไม่มีใครเชื่อ แต่สุดท้ายทุกคนก็ต้องยอมรับ ว่ามันเป็นเรื่องจริง'
m = None if align else VoxCPM(voxcpm_model_path=M, enable_denoiser=False, optimize=False, device='cpu'); SR = 48000 if align else m.tts_model.sample_rate
g = lambda k: f'{ASR}/{k}-epoch-12-avg-5'
R = so.OfflineRecognizer.from_transducer(encoder=g('encoder') + '.int8.onnx', decoder=g('decoder') + '.onnx', joiner=g('joiner') + '.int8.onnx', tokens=f'{ASR}/tokens.txt', num_threads=2)
cl = lambda s: re.sub(r'[^\u0E00-\u0E7F]|ๆ', '', re.sub(r'\d+', lambda x: NW(int(x[0])), AD(s))).replace('ํา', 'ำ')
def hear(w):  # → ข้อความ, เวลาของตัวอักษรทีละตัว
    x = sp.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'adelay=300,apad=pad_dur=0.3', '-ar', '16000', '-f', 'f32le', '-'], input=w.astype('f4').tobytes(), capture_output=True).stdout
    s = R.create_stream(); s.accept_waveform(16000, np.frombuffer(x, 'f4')); R.decode_stream(s); T, C = '', []
    for k, t in zip(s.result.tokens, s.result.timestamps):
        k = cl(k); T += k; C += [t - .3] * len(k)
    return T, C
def score(a, b):
    B = [x for x in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks() if x.size > 1]
    if not B: return 0
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() - .05 * (B[0].b > B[0].a + 1) - .05 * (len(b) - B[-1].b - B[-1].size > len(a) - B[-1].a - B[-1].size + 1)
def env(w): h = int(.01 * SR); n = len(w) // h; return 20 * np.log10(np.sqrt(np.mean(w[:n * h].reshape(n, h) ** 2, 1)) + 1e-7)
def cuts(w, ph, T, C):  # [[เริ่ม, จบ], …] ทีละวรรค: หาจุดต่อจากตัวอักษรที่ถอดได้ แล้วเลือกช่วงเงียบที่ใกล้และยาวที่สุด
    e = np.convolve(env(w), np.ones(3) / 3, 'same'); thr = np.median(e[e > e.max() - 18]) - 11; on = np.where(e > thr)[0]; a, b = on[0] / 100, on[-1] / 100 + .03; q = e < thr; S = []; i = on[0]
    while i < on[-1]:
        if q[i]:
            j = i
            while q[j]: j += 1
            if j - i >= 6: S.append((i / 100, j / 100))
            i = j
        i += 1
    P = [a]; full = ''.join(map(cl, ph)); B = difflib.SequenceMatcher(None, full, T, autojunk=False).get_matching_blocks(); k = 0
    for p in ph[:-1]:
        k += len(cl(p)); t = next((C[x.b + max(0, k - x.a)] for x in B if x.size and x.a + x.size > k), a + (b - a) * k / len(full))
        c = [(y - x - .6 * max(0, x - t, t - y), x, y) for x, y in S if x > P[-1] + .1 and y > t - .5 and x < t + .35]
        P += list(max(c)[1:]) if c else [t - .02, t - .02]
    P.append(b); return [[round(float(P[i]), 3), round(float(P[i + 1]), 3)] for i in range(0, len(P), 2)]
here = os.path.dirname(os.path.abspath(__file__)); os.makedirs('/tmp/voxref', exist_ok=True)
for d in clips:
    L = [l.strip() for l in open(f'{d}/voice.txt', encoding='utf8') if l.strip()]; who = L.pop(0)[1:]; ref = f'/tmp/voxref/{who}.wav'; pj = f'{d}/voice/plan.json'; old = json.load(open(pj))['lines'] if os.path.exists(pj) else None; out = []
    if align:
        for i, l in enumerate(L):
            w = np.frombuffer(sp.run(['ffmpeg', '-v', 'error', '-i', f'{d}/voice/{i:02d}.mp3', '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True).stdout, 'f4'); ph = [p.strip() for p in l.split('|')]; T, C = hear(w); c = cuts(w, ph, T, C); o = old[i][2:] if old and i < len(old) else [.4, .3]; out.append([f'{i:02d}', c, *o]); print(f"{score(cl(''.join(ph)), T):.2f} {i} {l} || {T} {c}")
        json.dump({'tempo': json.load(open(pj))['tempo'] if old else 1.05, 'lines': out}, open(pj, 'w'), ensure_ascii=False); continue
    if not os.path.exists(ref): torch.manual_seed(7); sf.write(ref, m.generate(text=f'({DESIGN[who]}){SAMPLE}', cfg_value=2.0, inference_timesteps=10), SR)
    for i, l in enumerate(L):
        if redo and i not in redo: out.append(old[i]); continue
        if not redo and old and i < len(old) and os.path.exists(f'{d}/voice/{i:02d}.mp3'): out.append(old[i]); continue
        ph = [p.strip() for p in l.split('|')]; text = ' ... '.join(ph); a = cl(''.join(ph)); best = (-1,); t0 = time.time()
        for n in range(5 if redo else 3):
            torch.manual_seed(7 + n * 100 + (int(time.time()) if redo else 0)); w = np.asarray(m.generate(text=text, reference_wav_path=ref, cfg_value=2.0, inference_timesteps=10), 'f4'); T, C = hear(w); q = score(a, T)
            if q > best[0]: best = (q, w, T, C)
            if q >= .93: break
        q, w, T, C = best; c = cuts(w, ph, T, C); sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '128k', f'{d}/voice/{i:02d}.mp3'], input=w.tobytes(), check=True)
        out.append([f'{i:02d}', c, old[i][2] if redo else .4, .3]); print(f'{q:.2f} {os.path.basename(d)[:3]}.{i} {time.time() - t0:.0f}s {l} || {T} {c}', flush=True)
        json.dump({'tempo': 1.05, 'lines': out + (old[i + 1:] if redo else [])}, open(pj, 'w'), ensure_ascii=False)
    json.dump({'tempo': 1.05, 'lines': out}, open(pj, 'w'), ensure_ascii=False)
