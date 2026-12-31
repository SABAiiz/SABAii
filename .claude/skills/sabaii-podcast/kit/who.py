"""หาหน้าซ้าย/ขวาและใครขยับปาก:  seq 0 3 | xargs -P4 -I@ python3 who.py @/4  → build/who-*.json  [วินาที, Lx,Ly,Lปาก, Rx,Ry,Rปาก] (พิกัดเป็นสัดส่วน 0-1)
ใช้เฉพาะคลิปสองคนนั่งซ้าย-ขวา กล้องนิ่ง · python3 who.py show = สรุปทุก 5 วิ"""
import os,sys; os.environ['GLOG_minloglevel']='2'
import json,glob,subprocess,numpy as np
def data(): return sorted(sum((json.load(open(f)) for f in glob.glob('build/who-*.json')),[]))
if __name__=='__main__' and sys.argv[1]=='show':
    D=data(); z=lambda r,k:np.std([v[k] for v in r if v[k] is not None] or [0])
    for t in range(0,int(D[-1][0])+1,5):
        r=[v for v in D if t<=v[0]<t+5]
        if r: l,q=z(r,3)*100,z(r,6)*100; print(f'{t:5d}s L {l:4.1f} R {q:4.1f}','L' if l>max(.8,q*1.5) else 'R' if q>max(1.2,l*1.5) else '?')
elif __name__=='__main__':
    import mediapipe as mp
    from mediapipe.tasks import python as T
    from mediapipe.tasks.python import vision as V
    q,Q=map(int,sys.argv[1].split('/')); os.makedirs('build',exist_ok=True); p=os.environ.get('SABAII_MODELS',os.path.expanduser('~/.cache/sabaii-podcast'))+'/face.task'
    dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0','talk.mp4'],capture_output=True,text=True).stdout); a=dur*q/Q
    F=[V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=p),num_faces=1,min_face_detection_confidence=.3,min_face_presence_confidence=.3)) for _ in 'LR']
    r=subprocess.Popen(['ffmpeg','-v','error','-threads','1','-ss',f'{a:.3f}','-t',f'{dur/Q:.3f}','-i','talk.mp4','-vf','fps=6,scale=1280:720','-an','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE); out=[]; j=0
    while len(b:=r.stdout.read(1280*720*3))==1280*720*3:
        f=np.frombuffer(b,np.uint8).reshape(720,1280,3); row=[round(a+j/6,2)]; j+=1
        for k,x0 in enumerate((40,640)):
            g=F[k].detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(f[:,x0:x0+600]))).face_landmarks
            if g: l=np.array([(z.x*600+x0,z.y*720) for z in g[0]]); row+=[float(l[:,0].mean()/1280),float(l[:,1].mean()/720),float(np.linalg.norm(l[13]-l[14])/np.linalg.norm(l[10]-l[152]))]
            else: row+=[None]*3
        out.append(row)
    json.dump(out,open(f'build/who-{q:02d}.json','w')); print(q,len(out),flush=True); os._exit(0)
