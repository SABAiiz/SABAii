"""ฟังแทนหู: แบ่งเสียงเป็นวรรคพร้อมเวลา แล้วถอดเป็นข้อความไทย
python3 clips/engine/listen.py <ไฟล์เสียงหรือ mp4> [ระดับเงียบ dB = -38] [เงียบนานสุด วิ = 0.18]
  ไฟล์ดิบจาก ElevenLabs → ได้เวลา [เริ่ม, จบ] ทีละวรรคไปใส่ voice/plan.json · mp4 ที่เสร็จแล้วใช้ -70 0.5 → เช็กว่าเพลงกลบคำไหน
ติดตั้งครั้งแรก (โหลด ~700MB): pip install sherpa-onnx · แตก sherpa-onnx-zipformer-thai-2024-06-20.tar.bz2 (GitHub releases ของ k2-fsa/sherpa-onnx, แท็ก asr-models) ไว้ที่ $ASR (ไม่ตั้ง = /tmp/asr)
คำที่ถอดได้เพี้ยนเล็กน้อยเป็นปกติ โดยเฉพาะท่อนสั้น ให้ดูว่าครบบรรทัดไหม"""
import sys, os, re, glob, subprocess, numpy as np, sherpa_onnx
M = glob.glob(os.environ.get('ASR', '/tmp/asr') + '/sherpa*thai*/')[0]; g = lambda p: glob.glob(M + p)[0]
r = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=g('encoder*int8*'), decoder=g('decoder*5.onnx'), joiner=g('joiner*int8*'), tokens=M + 'tokens.txt', num_threads=4)
f, db, d = (sys.argv[1:] + ['-38', '0.18'][len(sys.argv) - 2:])[:3]; SR = 16000
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
o = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-vn', '-af', f'silencedetect=noise={db}dB:d={d}', '-f', 'null', '-'], capture_output=True, text=True).stderr
A = [float(v) for v in re.findall(r'silence_start: (-?[\d.]+)', o)]; B = [float(v) for v in re.findall(r'silence_end: ([\d.]+)', o)]; end = len(x) / SR; t = 0; pad = np.zeros(4800, np.float32)
for a, b in zip(A + [end], B + [end]):
    if a - t > .05:
        s = r.create_stream(); s.accept_waveform(SR, np.concatenate([pad, x[int(max(0, t - .05) * SR):int((a + .08) * SR)], pad])); r.decode_stream(s); print(f'{t:6.2f} {a:6.2f}  {s.result.text}')
    t = b
