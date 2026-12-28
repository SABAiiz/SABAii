"""เสียงพากย์ฟรี ใช้เชิงพาณิชย์ได้ (Rangsiman TTS 3.0-preview · Apache-2.0 · เสียงสังเคราะห์ ไม่ได้โคลนใคร) → build/voice-raw/<ท่อน>.wav
python3 tts-free.py <โฟลเดอร์โมเดล> [งานที่ i/n] [ท่อน,ท่อน]   มีไฟล์แล้วข้าม
โมเดล: huggingface.co/thasaladev/rangsiman-tts (v3.0-preview) · pip install onnxruntime numpy "pythainlp>=5.0" pythaitts==1.0.0"""
import subprocess as sp, os, sys, re
os.chdir(os.path.dirname(os.path.abspath(__file__))); M = sys.argv[1]; i, n = map(int, (sys.argv[2] if len(sys.argv) > 2 else '0/1').split('/')); only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
sys.path.insert(0, M); from rangsiman_tts import RangsimanTTS
# คำที่โมเดลอ่านผิด (เช่น จบ → จอบอ) ใส่คำอ่าน IPA ตรง ๆ
IPA = {'จบ': 't͡ɕop̚˨˩', 'รูต': 'ruːt̚˦˥', 'เนวีลิส': 'neː˧.wiː˧.lit̚˦˥', 'แอทเทนชัน': 'ʔɛːt̚˦˥.tʰeːn˧.t͡ɕʰan˥˩', 'เรซิดิว': 'reː˧.si˦˥.diw˧', 'มหินทรายุธยา': 'ma˦˥.hin˩˩˦.tʰa˦˥.raː˧.jut̚˦˥.tʰa˦˥.jaː˧', 'นพรัตนราชธานี': 'nop̚˦˥.pʰa˦˥.rat̚˦˥.raːt̚˥˩.t͡ɕʰa˦˥.tʰaː˧.niː˧'}
import rangsiman_g2p as RG, rangsiman_tts as RT; G = RG.g2p(); conv = G.convert
class Fix:
    def convert(self, x): return ' '.join('/' + IPA[p] + '/' if p in IPA else conv(p) for p in re.split('(' + '|'.join(IPA) + ')', x) if p.strip())
RT.g2p = lambda: Fix()
t = RangsimanTTS(threads=4 // n); R = 'build/voice-raw'; os.makedirs(R, exist_ok=True)
VOICE, SPEED = {'keng': 'korn', 'bas': 'kawin'}, 1.18
L = [l.split('\t') for l in sp.run(['node', 'say.mjs'], capture_output=True, text=True, check=True).stdout.splitlines()]
for k, w, x in L[i::n]:
    f = f'{R}/{k}.wav'
    if (only and k not in only) or (not only and os.path.exists(f)): continue
    a, sr = t.synthesize(re.sub(r'\s+', ' ', x), VOICE[w], SPEED, silence=.12); t.save(f, a); print(k, round(len(a) / sr, 2), flush=True)
