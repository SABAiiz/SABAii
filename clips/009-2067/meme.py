# python3 meme.py <มีม iron man.mp4> <คลิปที่เอาเพลง.mp4> [--still]
# มีมกล่องขาว + หน้าแอปแปะโง่ๆ แทนลูกกลมฟ้า · ของคนอื่นอยู่ใน build/ ไม่ขึ้น git
import sys,os,subprocess as sp,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
D=os.path.dirname(os.path.abspath(__file__));A=D+'/../008-launch/build/app/';R=D+'/../../';os.makedirs(D+'/build',exist_ok=True)
FILM,SONG=sys.argv[1:3];STILL='--still' in sys.argv;N=525;CW,CH,CY=576,410,360;K=1080/576;MH=int(CH*K)//2*2;Y0=700;BOX=262
raw=sp.run(['ffmpeg','-v','error','-ss','17.5334','-i',FILM,'-vf',f'crop={CW}:{CH}:0:{CY}','-frames:v',str(N),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=sp.PIPE,check=True).stdout
F=np.frombuffer(raw,np.uint8).reshape(-1,CH,CW,3);assert len(F)==N,len(F)
# ── รูปแอป → ลูกกลม ──
def sq(im,x=0,y=0,w=None):
    w=w or min(im.size);return im.crop((x,y,x+w,y+w)).resize((640,640),Image.LANCZOS)
def op(n):return Image.open(A+n).convert('RGB')
def fit(im,bg):
    c=Image.new('RGB',(640,640),bg);s=640*.86/max(im.size);im=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS);c.paste(im,((640-im.width)//2,(640-im.height)//2));return c
_m=Image.new('L',(2560,2560),0);ImageDraw.Draw(_m).ellipse((8,8,2552,2552),fill=255);_m=_m.resize((640,640),Image.LANCZOS)
_i=Image.new('L',(2560,2560),0);ImageDraw.Draw(_i).ellipse((72,72,2488,2488),fill=255);_i=_i.resize((640,640),Image.LANCZOS)
def ball(im):
    b=Image.new('RGB',(640,640),(70,205,255));b.paste(im,(0,0),_i);return np.dstack([np.asarray(b),np.asarray(_m)])
home,room,chat,lis,lib,pull,noti=[op(n) for n in('home.jpg','room.jpg','chat.jpg','listen.jpg','lib54.jpg','../notes/pull45.jpg','notify.jpg')]
W=(255,255,255);T=[op(f't{i}.jpg') for i in range(4)];tile=[ball(sq(t,(t.width-433)//2 if i<3 else 60,0,433)) for i,t in enumerate(T)]
B=dict(home=ball(sq(home,0,170)),room=ball(sq(room,0,480)),chat=ball(sq(chat,0,820)),lis=ball(sq(lis,0,330)),pull=ball(sq(pull,0,1240)),noti=ball(sq(noti,120,1880,640)),
  qr=ball(fit(op('qr-card.jpg'),W)),sk=ball(sq(op('sk53.jpg'),420,0)),icon=ball(fit(Image.open(R+'icon-512.png').convert('RGBA').convert('RGB'),W)),
  c1=ball(sq(lib,10,540,560)),c2=ball(sq(lib,590,540,560)),c3=ball(sq(lib,590,1390,560)),c4=ball(sq(lib,10,1480,560)),t0=tile[0],t1=tile[1],t2=tile[2],t3=tile[3])
SM=['t0','c1','icon','t1','c3','qr','t2','c4','t3','c2','sk','lis']
def paste(o,b,x,y,r,a=1.,rot=0):  # x,y,r = พิกัดภาพหนังเดิม (576x428)
    if r<3:return
    x,y,s=x*K,(y-18)*K,2*r*K/640;c,n=np.cos(rot)*s,np.sin(rot)*s
    M=np.float32([[c,-n,x-320*c+320*n],[n,c,y-320*n-320*c]]);im=cv2.warpAffine(PYR(b,s),M@np.diag([PS(s),PS(s),1]).astype(np.float32),(1080,MH),flags=cv2.INTER_LINEAR)
    al=im[...,3:].astype(np.float32)/255*a;o[:]=(im[...,:3]*a+o*(1-al)).clip(0,255) if 0 else (im[...,:3].astype(np.float32)*a+o*(1-al)).clip(0,255)
_c={}
def PS(s):return 1 if s>.7 else 2 if s>.35 else 4
def PYR(b,s):
    k=(id(b),PS(s))
    if k not in _c:
        q=b.astype(np.float32);q=np.dstack([q[...,:3]*q[...,3:]/255,q[...,3:]]);_c[k]=cv2.resize(q,(640//PS(s),)*2,interpolation=cv2.INTER_AREA).astype(np.uint8)
    return _c[k]
def key(f,ks):
    ks=np.array(ks,float);return [np.interp(f,ks[:,0],ks[:,j]) for j in range(1,ks.shape[1])]
BIG=[(29,60,165,125),(58,35,170,118),(110,30,170,122),(142,30,165,140),(155,48,158,155),(165,82,158,165),(175,105,156,167),(180,120,172,166),(186,134,177,168),(192,151,183,170),(198,168,185,168),(206,166,185,168),(209,174,183,176),(212,183,190,188),(215,195,194,203),(218,198,192,210),(221,201,191,218),(224,228,195,228),(227,291,201,230),(230,346,270,230),(233,362,279,225),(245,363,270,225),(251,355,265,232),(257,342,264,237),(265,330,261,240),(269,318,258,240)]
RING=[(29,545,235,75),(58,535,230,78),(80,530,225,85),(92,535,225,80),(99,565,250,2)]
PAN=[(92,400,440,20),(100,370,395,78),(110,360,385,82),(120,375,372,84),(130,410,365,84),(142,465,355,84),(155,510,352,84),(165,525,358,82),(175,585,358,80),(182,680,358,80)]
BACK=[(270,218,322,95),(290,216,330,98),(330,212,327,100),(343,205,325,102)]
FACE=[(85,95),(205,55),(345,55),(480,100),(55,235),(520,235),(75,370),(500,370)]
RM=[(42,356,48),(262,374,44),(470,364,50),(130,125,36),(545,150,42),(250,80,30),(372,112,34),(425,235,32),(40,70,34),(330,38,28),(500,50,28),(50,225,30),(365,305,30),(195,35,26)]
# ลูกแสงช่วงท้าย: ตามจุดจริงด้วย optical flow
def tracks(a,b):
    G=[cv2.GaussianBlur(cv2.cvtColor(F[i],cv2.COLOR_RGB2GRAY),(0,0),3) for i in range(a,b)];tr=[]
    for i,g in enumerate(G):
        live=[t for t in tr if t['on']]
        if i and live:
            p=np.float32([t['p'][-1] for t in live]).reshape(-1,1,2);q,st,_=cv2.calcOpticalFlowPyrLK(G[i-1],g,p,None,winSize=(41,41),maxLevel=3)
            v=(q-p).reshape(-1,2);med=np.median(v,0)
            for t,n,s,vv in zip(live,q.reshape(-1,2),st.ravel(),v):
                if not s or np.abs(vv-med).max()>6:n=np.array(t['p'][-1])+med
                t['p'].append(tuple(n));x,y=n
                if not(-60<x<636 and -60<y<470):t['on']=False
        on=[t for t in tr if t['on']]
        for n,t in enumerate(on):
            if any(u['on'] and (t['p'][-1][0]-u['p'][-1][0])**2+(t['p'][-1][1]-u['p'][-1][1])**2<74**2 for u in on[:n]):t['on']=False
        c=F[a+i].astype(int);cy=cv2.GaussianBlur(np.clip(np.minimum(c[...,1],c[...,2])-c[...,0],0,255).astype(np.float32),(0,0),5);bg=cv2.GaussianBlur(cy,(0,0),28);d=cy-bg
        pk=(d==cv2.dilate(d,np.ones((61,61))))&(d>22)
        for y,x in zip(*np.nonzero(pk)):
            if x<95 or 22<i<36 and len(live)>3:continue
            if all((x-t['p'][-1][0])**2+(y-t['p'][-1][1])**2>78**2 for t in tr if t['on']):tr.append(dict(s=i+a,p=[(x,y)],on=True))
    return [t for t in tr if len(t['p'])>8]
TR=tracks(408,N);print('ลูกแสง',len(TR))
def frame(f):
    o=cv2.resize(F[f],(1080,MH),interpolation=cv2.INTER_LANCZOS4).astype(np.float32);P=lambda n,*a,**k:paste(o,B[n],*a,**k)
    if f<29:
        P('chat',68,258,62);P('home',*key(f,[(0,240,262,104),(28,252,262,110)]))
    elif f<270:
        if f<99:P('qr',*key(f,RING))
        x,y,r=key(f,BIG);n='home' if f<142 else 'c1' if f<170 else 'lib' if f<206 else 'home';a=np.interp(f,[212,224,269],[1,.45,.45])
        P(n if n!='lib' else 'room',x,y,r,a)
        if f>=92:P('lis',*key(f,PAN))
    elif f<344:P('home',*key(f,BACK))
    elif f<359:
        z=np.interp(f,[344,350,353,358],[1,.97,.76,2.3]);r=np.interp(f,[344,350,353,358],[50,50,42,120])
        for i,(x,y) in enumerate(FACE):P(SM[i],300+(x-300)*z,235+(y-235)*z,r,rot=(i%2-.5)*.3)
    elif f<408:
        z=np.interp(f,[359,365,371,378,407],[1.9,1.55,1.2,1,.96])
        for i,(x,y,r) in enumerate(RM):P(SM[i%12],288+(x-288)*z,214+(y-214)*z,r*z**.6,rot=((i*7)%5-2)*.1)
    else:
        for i,t in enumerate(TR):
            j=f-t['s']
            if 0<=j<len(t['p']):P(SM[(i*5+2)%12],t['p'][j][0],t['p'][j][1]+18,44*min(1,(j+2)/5 if t['s']>408 else 1),rot=((i*7)%5-2)*.08)
    return o.astype(np.uint8)
# ── กล่องข้อความ ──
bg=Image.new('RGB',(1080,1920));bg.paste(Image.open(D+'/build/text.png').convert('RGB'),(0,Y0-BOX))  # node text.cjs
bg=np.asarray(bg)
def full(f):c=bg.copy();c[Y0:Y0+MH]=frame(f);return c
if STILL:
    q=[0,15,28,40,60,85,96,112,130,145,160,175,195,208,216,225,235,250,268,275,320,343,346,353,356,359,364,372,385,400,408,415,425,432,440,450,465,480,500,524];h=384*2//2
    o=Image.new('RGB',(10*220,4*200))
    for k,f in enumerate(q):o.paste(Image.fromarray(full(f)[Y0-BOX:Y0+MH]).resize((216,206)).crop((0,0,216,196)) if 0 else Image.fromarray(frame(f)).resize((216,154)),((k%10)*220,(k//10)*200));ImageDraw.Draw(o).text(((k%10)*220+4,(k//10)*200+158),str(f),fill=W)
    o.save(D+'/build/st.jpg',quality=88);Image.fromarray(full(0)).save(D+'/build/f0.jpg');sys.exit()
# ── เพลง: ยืดช่วงเงียบ ให้ดรอปลงตอนกล้องตัดหาหน้า (11.47) แล้วระเบิดตอนกางแขน ──
sr=48000;m=np.frombuffer(sp.run(['ffmpeg','-v','error','-i',SONG,'-vn','-ar',str(sr),'-ac','2','-f','f32le','-'],stdout=sp.PIPE).stdout,np.float32).reshape(-1,2)
L=int(3.304*sr);e=int(4.90*sr);x=int(.02*sr);segs=[m[int(.1*sr):e+x],m[e-L:e+x],m[e-L:e+x],m[e-L+L:e+int(8*sr)]];mus=segs[0].copy();w=np.linspace(0,1,x)[:,None]
for s in segs[1:]:mus=np.vstack([mus[:-x],mus[-x:]*(1-w)+s[:x]*w,s[x:]])
mus=mus[:int(N/30*sr)].copy();q=int(.12*sr);mus[-q:]*=np.linspace(1,0,q)[:,None];mus.astype('<f4').tofile(D+'/build/mus.f32')
V=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','-']
p=sp.Popen(V+['-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',D+'/009-2067-silent.mp4'],stdin=sp.PIPE)
for f in range(N):p.stdin.write(full(f).tobytes())
p.stdin.close();assert p.wait()==0
sp.run(['ffmpeg','-v','error','-y','-i',D+'/009-2067-silent.mp4','-f','f32le','-ar',str(sr),'-ac','2','-i',D+'/build/mus.f32','-c:v','copy','-af','loudnorm=I=-14:TP=-1.5:LRA=11','-ar','48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',D+'/009-2067.mp4'],check=True)
