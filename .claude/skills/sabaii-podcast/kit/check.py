"""ตรวจ build/out.mp4 ก่อนส่ง: จำนวนเฟรม ภาพดำ/ค้าง ภาพกับเสียงตรงกัน + แผ่นภาพรวม build/sheet-*.jpg (ต้องเปิดดูเองทุกแผ่น)"""
import json,subprocess,re,wave,numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.signal import correlate
P=json.load(open('build/plan.json')); f='build/out.mp4'
run=lambda *c:subprocess.run(c,capture_output=True)
def basic():
    s=json.loads(run('ffprobe','-v','error','-count_packets','-show_entries','stream=nb_read_packets,duration,width:format=size','-of','json',f).stdout); v,a=s['streams']
    return ['เฟรมครบ',int(v['nb_read_packets'])==P['N'],'ภาพ-เสียงยาวต่างกัน',round(float(v['duration'])-float(a['duration']),2),'ขนาด MB',round(int(s['format']['size'])/1e6)]
def black():
    r=run('ffmpeg','-hide_banner','-nostats','-i',f,'-an','-vf','scale=320:-2,blackdetect=d=0.2:pix_th=0.06,freezedetect=n=0.0005:d=0.8','-f','null','-').stderr.decode(); return ['ดำ',re.findall(r'black_start:\S+ black_end:\S+',r),'ค้าง',re.findall(r'freeze_start: \S+',r)]
def sync():
    w=wave.open('a16.wav'); X=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768; y=np.frombuffer(run('ffmpeg','-v','error','-i',f,'-map','0:a','-ac','1','-ar','16000','-f','f32le','-').stdout,np.float32); R=[]
    for v in P['voice']:
        if v['n']<25: continue
        m=min(32000,int(v['n']/30*16000)); a=X[int(v['a']/30*16000):][:m]; o=int(v['at']/30*16000); s=max(0,o-3200); b=y[s:o+m+3200]
        if len(b)>len(a): R.append(((int(np.argmax(np.abs(correlate(b,a,'valid'))))-(o-s))/16,round(o/16000,1)))
    r=np.array(R); md=np.median(r[:,0]); return ['เสียงเหลื่อม ms',round(float(md),1),'ท่อนที่ผิดจากกลุ่ม',[t for t in R if abs(t[0]-md)>15]]
def sheet(i): d=P['N']/30/4; run('ffmpeg','-v','error','-y','-ss',str(i*d),'-t',str(d),'-i',f,'-vf',f'fps=40/{d:.3f},scale=300:-1,tile=8x5','-frames:v','1',f'build/sheet-{i}.jpg'); return [f'build/sheet-{i}.jpg']
with ThreadPoolExecutor(4) as p:
    for r in [p.submit(g) for g in (basic,black,sync)]+[p.submit(sheet,i) for i in range(4)]: print(*r.result())
