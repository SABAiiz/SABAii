"""ตรวจเสียงพากย์: ถอดเสียงกลับเป็นข้อความแล้วเทียบกับบท · python3 asr.py <โฟลเดอร์โมเดล sherpa-onnx-zipformer-thai-2024-06-20> → build/asr.tsv เรียงจากเพี้ยนมากสุด"""
import subprocess as sp, os, sys, re, difflib, numpy as np, sherpa_onnx as so
os.chdir(os.path.dirname(os.path.abspath(__file__))); M = sys.argv[1]
f = lambda k: f'{M}/{k}-epoch-12-avg-5.int8.onnx'
r = so.OfflineRecognizer.from_transducer(encoder=f('encoder'), decoder=f'{M}/decoder-epoch-12-avg-5.onnx', joiner=f('joiner'), tokens=f'{M}/tokens.txt', num_threads=2)
L = [l.split('\t') for l in sp.run(['node', 'say.mjs'], capture_output=True, text=True, check=True).stdout.splitlines()]
from pythainlp.util import num_to_thaiword as NW, thai_digit_to_arabic_digit as AD
cl = lambda s: re.sub(r'[^\u0E00-\u0E7F]|ๆ|จุด', '', re.sub(r'\d+', lambda m: NW(int(m[0])), AD(s))).replace('ํา', 'ำ'); O = []
n = sys.argv[2] if len(sys.argv) > 2 else '0/1'; I, N = map(int, n.split('/'))
for k, w, t in L[I::N]:
    p = f'build/voice-raw/{k}.wav'
    if not os.path.exists(p): continue
    x = np.frombuffer(sp.run(['ffmpeg', '-v', 'error', '-i', p, '-af', 'apad=pad_dur=0.3,adelay=200', '-ar', '16000', '-ac', '1', '-f', 's16le', '-'], capture_output=True).stdout, '<i2').astype('f4') / 32768
    s = r.create_stream(); s.accept_waveform(16000, x); r.decode_stream(s); h = s.result.text; O.append((difflib.SequenceMatcher(None, cl(t), cl(h), autojunk=False).ratio(), k, t, h))
O.sort(); open(f'build/asr{I}.tsv', 'w').write('\n'.join(f'{a:.2f}\t{k}\t{t}\t{h}' for a, k, t, h in O)); print(len(O), 'ท่อน เฉลี่ย', round(sum(o[0] for o in O) / len(O), 3)); print('\n'.join(f'{a:.2f} {k} | {t} | {h}' for a, k, t, h in O[:40]))
