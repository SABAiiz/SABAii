import sys,glob,subprocess,numpy as np,sherpa_onnx
m=glob.glob('asr/*')[0]
r=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=glob.glob(m+'/encoder*5.onnx')[0],decoder=glob.glob(m+'/decoder*5.onnx')[0],joiner=glob.glob(m+'/joiner*5.onnx')[0],tokens=m+'/tokens.txt')
x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1],'-f','f32le','-ac','1','-ar','16000','-'],capture_output=True).stdout,np.float32)
import re
o=subprocess.run(['ffmpeg','-hide_banner','-i',sys.argv[1],'-af','silencedetect=n=-38dB:d=0.3','-f','null','-'],capture_output=True,text=True).stderr
S=[(float(a),float(b)) for a,b in re.findall(r'silence_start: ([\d.-]+).*?silence_end: ([\d.]+)',o,re.S)]
c=0;P=[]
for a,b in S+[(len(x)/16000,)*2]:
    if a-c>.15:P.append((max(0,c-.1),a+.1))
    c=b
for a,b in P:
    s=r.create_stream();s.accept_waveform(16000,np.concatenate([np.zeros(4800,np.float32),x[int(a*16000):int(b*16000)],np.zeros(4800,np.float32)]));r.decode_stream(s)
    print(f'{a+.1:.2f}-{b-.1:.2f}',' '.join(f'{t}@{a-.3+u:.2f}' for t,u in zip(s.result.tokens,s.result.timestamps)))
