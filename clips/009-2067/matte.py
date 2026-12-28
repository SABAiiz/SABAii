# แยกตัวคนออกจากฉาก → build/rvm.npy in.npy (โมเดล RobustVideoMatting: rvm_mobilenetv3_fp32.onnx จาก GitHub releases)
# python3 matte.py <มีม iron man.mp4> <โฟลเดอร์โมเดล>
import sys,subprocess as sp,numpy as np,cv2,onnxruntime as ort,os
from concurrent.futures import ThreadPoolExecutor
FILM,MD=sys.argv[1:3];D=os.path.dirname(os.path.abspath(__file__));N,CW,CH=525,576,410
raw=sp.run(['ffmpeg','-v','error','-ss','17.5334','-i',FILM,'-vf',f'crop={CW}:{CH}:0:360','-frames:v',str(N),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE,check=True).stdout
F=np.frombuffer(raw,np.uint8).reshape(N,CH,CW,3);np.save(D+'/build/film.npy',F)
CUT=[0,29,270,344,408,525];o=ort.SessionOptions();o.intra_op_num_threads=1
def rvm(ab):
    a,b=ab;s=ort.InferenceSession(MD+'/rvm.onnx',o);out={}
    r=[np.zeros((1,1,1,1),np.float32)]*4;idx=list(range(min(a+12,b-1),a,-1))+list(range(a,b)) # วอร์มอัปด้วยเฟรมย้อน
    for f in idx:
        x=cv2.resize(F[f],(864,615),interpolation=cv2.INTER_CUBIC);x=cv2.convertScaleAbs(x,alpha=1.35,beta=12).astype(np.float32).transpose(2,0,1)[None]/255
        _,p,*r=s.run(None,dict(src=x,r1i=r[0],r2i=r[1],r3i=r[2],r4i=r[3],downsample_ratio=np.array([.5],np.float32)));out[f]=cv2.resize(p[0,0],(CW,CH),interpolation=cv2.INTER_AREA)
    return out
def inside(_):  # ช่วงเขาอยู่ในลูกฟ้า: ลดสีฟ้าก่อนแล้วค่อยแยก
    s=ort.InferenceSession(MD+'/rvm.onnx',o);out={};r=[np.zeros((1,1,1,1),np.float32)]*4
    for f in list(range(268,243,-1))+list(range(244,270))+list(range(269,205,-1)):
        c=F[f].astype(np.float32);R,g,b=c[...,0],c[...,1],c[...,2];x=np.dstack([R*2.4,(g-.35*b).clip(0)*2+R*.6,(b-.55*g).clip(0)*.6+R*1.1]).clip(0,255).astype(np.uint8)
        x=cv2.resize(cv2.GaussianBlur(x,(0,0),1),(864,615)).astype(np.float32).transpose(2,0,1)[None]/255
        _,p,*r=s.run(None,dict(src=x,r1i=r[0],r2i=r[1],r3i=r[2],r4i=r[3],downsample_ratio=np.array([.5],np.float32)));out[f]=cv2.resize(p[0,0],(CW,CH))
    return out
with ThreadPoolExecutor(4) as T:
    j=T.submit(inside,0);R={};[R.update(x) for x in T.map(rvm,sorted(zip(CUT,CUT[1:]),key=lambda c:c[0]-c[1]))];I=j.result()
np.save(D+'/build/rvm.npy',(np.stack([R[f] for f in range(N)])*255).astype(np.uint8));np.save(D+'/build/in.npy',(np.stack([I[f] for f in range(206,270)])*255).clip(0,255).astype(np.uint8))
