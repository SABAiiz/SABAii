"""เตรียมเสียงพากย์: build/voice-raw/<ท่อน>.(wav|mp3) → ตัดเงียบ เร่ง 1.1 เท่า ปรับดังเท่ากัน → build/voice/<ท่อน>.wav + build/voice.json
python3 voice.py [--dummy]   (--dummy = ทำเสียงจำลองตามความยาวบท ไว้ทดสอบจังหวะภาพ ลง build/voice-raw)"""
import subprocess as sp, json, os, sys, wave, re
from concurrent.futures import ThreadPoolExecutor
os.chdir(os.path.dirname(os.path.abspath(__file__))); R, O = 'build/voice-raw', 'build/voice'; os.makedirs(R, exist_ok=True); os.makedirs(O, exist_ok=True)
L = [l.split('\t') for l in sp.run(['node', 'say.mjs'], capture_output=True, text=True, check=True).stdout.splitlines()]
if '--dummy' in sys.argv:
    for k, w, t in L:
        s = max(.5, len(re.sub(r'[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\s]', '', t)) / 12); sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f"sine=f={150 if w == 'keng' else 220}:d={s:.2f}", f'{R}/{k}.wav'], check=True)
T = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.03'
def one(k):
    src = next((f'{R}/{k}{e}' for e in ('.wav', '.mp3') if os.path.exists(f'{R}/{k}{e}')), None)
    if not src: return k, None
    sp.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'{T},areverse,{T},areverse,silenceremove=stop_periods=-1:stop_duration=0.2:stop_threshold=-38dB,atempo=1.1,highpass=f=70,acompressor=threshold=-24dB:ratio=2.5:attack=5:release=120,loudnorm=I=-17:TP=-2,afade=t=in:d=0.01', '-ar', '44100', '-ac', '1', f'{O}/{k}.wav'], check=True)
    w = wave.open(f'{O}/{k}.wav'); return k, round(w.getnframes() / 44100, 3)
with ThreadPoolExecutor(5) as ex: V = dict(ex.map(one, [x[0] for x in L]))
miss = [k for k, v in V.items() if not v]; json.dump({k: v for k, v in V.items() if v}, open('build/voice.json', 'w')); print(len(L) - len(miss), 'ท่อน รวม', round(sum(v or 0 for v in V.values())), 'วิ', 'ขาด', miss[:20])
