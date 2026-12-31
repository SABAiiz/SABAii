"""ถอดเสียงไทยทั้งไฟล์ พร้อมเวลาและช่วงเงียบ:  seq 0 2 | xargs -P3 -I@ python3 listen.py @/3 ; cat build/words-*.txt > build/words.txt
แต่ละบรรทัด: [เริ่ม-จบ] คำพูด «วินาที» · ·0.6· = เงียบ 0.6 วิ  (เวลาคลาดได้ ~0.1 วิ ตัวถอดเสียงฟังผิดได้ ต้องอ่านทวนก่อนทำซับ)
listen.py mix ไฟล์.m4a = ฟังคลิปที่ผสมเสียงแล้ว"""
import sys,os,wave,subprocess,numpy as np,sherpa_onnx as so
M=os.environ.get('SABAII_MODELS',os.path.expanduser('~/.cache/sabaii-podcast'))+'/sherpa-onnx-zipformer-thai-2024-06-20/'
R=so.OfflineRecognizer.from_transducer(encoder=M+'encoder-epoch-12-avg-5.int8.onnx',decoder=M+'decoder-epoch-12-avg-5.onnx',joiner=M+'joiner-epoch-12-avg-5.int8.onnx',tokens=M+'tokens.txt',num_threads=1)
def rec(a):
    z=R.create_stream(); z.accept_waveform(16000,np.r_[np.zeros(3200,np.float32),a*min(8,.7/max(1e-3,np.abs(a).max())),np.zeros(6400,np.float32)]); R.decode_stream(z); return z.result
def load(p): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-map','0:a','-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,np.float32)
if __name__=='__main__':
    os.makedirs('build',exist_ok=True)
    if sys.argv[1]=='mix':
        x=load(sys.argv[2]); q,Q=0,1; out=None
    else: q,Q=map(int,sys.argv[1].split('/')); x=load('a16.wav'); out=open(f'build/words-{q:02d}.txt','w')
    n=len(x)//320; lv=20*np.log10(x[:n*320].reshape(-1,320).std(1)+1e-6); T=len(x)/16000; a,b=T*q/Q,T*(q+1)/Q
    on=lv>-48; seg=[]; t=int(a*50)          # ท่อนพูด คั่นด้วยเงียบ ≥ 0.7 วิ ท่อนละไม่เกิน 12 วิ
    while t<int(b*50) and t<n:
        if not on[t]: t+=1; continue
        s=t; last=t
        while t<n and t-last<35 and t-s<600: last=t if on[t] else last; t+=1
        seg.append((s/50,(last+1)/50)); t=last+1
    for s,e in seg:
        if e-s<.3: continue
        r=rec(x[int(max(0,s-.1)*16000):int((e+.1)*16000)]); l=''; k=-9.; gap=[]; c=0
        for i in range(int(s*50),int(e*50)+1):
            if i<n and not on[i]: c+=1
            else:
                if c>=14: gap.append((i/50,c/50))
                c=0
        for u,w in zip(r.timestamps,r.tokens):
            u=s-.3+u
            while gap and gap[0][0]<=u+.05: l+=f' ·{gap.pop(0)[1]:.1f}· '
            if u-k>=1: l+=f'«{u:.1f}»'; k=u
            l+=w
        l=f'[{s:.2f}-{e:.2f}] {l}'; print(l,file=out or sys.stdout,flush=True)
