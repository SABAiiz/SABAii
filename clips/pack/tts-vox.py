"""เสียงพากย์ชุดจริง: VoxCPM2 (openbmb · Apache-2.0 ใช้เชิงพาณิชย์ได้ · เสียงออกแบบจากคำบรรยาย ไม่ได้โคลนใคร) → build/voice-raw/<ท่อน>.wav
python3 tts-vox.py <โฟลเดอร์โมเดล> <โฟลเดอร์โมเดลถอดเสียง> [ท่อน,ท่อน]   มีไฟล์แล้วข้าม · อัดเสร็จถอดเสียงเทียบบททันที เพี้ยนก็อัดใหม่ ไม่เกิน 3 รอบ เก็บรอบที่ดีสุด
เสียงต้นแบบ build/ref/<keng|girl|bas>.wav (หายไปก็สร้างใหม่จาก DESIGN) · pip install voxcpm sherpa-onnx pythainlp"""
import subprocess as sp, os, sys, re, time, difflib, numpy as np, torch, soundfile as sf, sherpa_onnx as so
os.chdir(os.path.dirname(os.path.abspath(__file__))); M, A = sys.argv[1:3]; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
from pythainlp.util import num_to_thaiword as NW, thai_digit_to_arabic_digit as AD
if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f: f
from voxcpm import VoxCPM
torch.set_num_threads(4); m = VoxCPM(voxcpm_model_path=M, enable_denoiser=False, optimize=False, device='cpu'); SR = m.tts_model.sample_rate
DESIGN = {'keng': 'A 20-year-old Thai man, playful and witty TikTok narrator, casual, lively, natural conversational pace', 'girl': 'A young Thai woman, bright and friendly, storytelling to a friend, natural and expressive', 'bas': 'A Thai teenage boy, deadpan funny, relaxed, talking to classmates'}
SAMPLE = 'ใครเป็นคนคิดค้นการบ้าน ขอคุยด้วยหน่อย ในเน็ตบอกว่าชื่อ โรแบร์โต เนวีลิส แต่พอไปค้นจริงๆ ไม่มีหลักฐานเลย สรุปไม่รู้ว่าใครเริ่ม แต่รู้ว่าใครต้องทำ'
f = lambda k: f'{A}/{k}-epoch-12-avg-5'
R = so.OfflineRecognizer.from_transducer(encoder=f('encoder') + '.int8.onnx', decoder=f('decoder') + '.onnx', joiner=f('joiner') + '.int8.onnx', tokens=f'{A}/tokens.txt', num_threads=2)
cl = lambda s: re.sub(r'[^\u0E00-\u0E7F]|ๆ|จุด', '', re.sub(r'\d+', lambda x: NW(int(x[0])), AD(s))).replace('ํา', 'ำ')
def hear(w):
    x = sp.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'adelay=300,apad=pad_dur=0.3', '-ar', '16000', '-f', 'f32le', '-'], input=w.astype('f4').tobytes(), capture_output=True).stdout
    s = R.create_stream(); s.accept_waveform(16000, np.frombuffer(x, 'f4')); R.decode_stream(s); return s.result.text
os.makedirs('build/ref', exist_ok=True); os.makedirs('build/voice-raw', exist_ok=True)
for w, d in DESIGN.items():
    if not os.path.exists(f'build/ref/{w}.wav'): torch.manual_seed(7); sf.write(f'build/ref/{w}.wav', m.generate(text=f'({d}){SAMPLE}', cfg_value=2.0, inference_timesteps=10), SR)
for l in sp.run(['node', 'say.mjs'], capture_output=True, text=True, check=True).stdout.splitlines():
    k, w, t = l.split('\t'); o = f'build/voice-raw/{k}.wav'
    if (only and k not in only) or (not only and os.path.exists(o)): continue
    best, t0 = (-1,), time.time()
    for n in range(3):
        torch.manual_seed(7 + n * 100 + (int(time.time()) if only else 0)); x = m.generate(text=t, reference_wav_path=f'build/ref/{w}.wav', cfg_value=2.0, inference_timesteps=10)
        h = hear(x); q = difflib.SequenceMatcher(None, cl(t), cl(h), autojunk=False).ratio()
        if q > best[0]: best = (q, x, h)
        if q >= .88: break
    sf.write(o, best[1], SR); print('=', f'{best[0]:.2f}', k, w, f'{len(best[1]) / SR:.1f}', f'{time.time() - t0:.0f}s', n + 1, t, '|', best[2], sep='\t', flush=True)
