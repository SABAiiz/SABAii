# python3 meme.py <คลิปที่เอาเพลง.mp4> [--still]  (รัน matte.py กับ text.cjs ก่อน)
# มีมกล่องขาว + หน้าแอปแปะโง่ๆ แทนลูกกลมฟ้า · ของคนอื่นอยู่ใน build/ ไม่ขึ้น git
import sys,os,subprocess as sp,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
D=os.path.dirname(os.path.abspath(__file__));A=D+'/../008-launch/build/app/';R=D+'/../../';os.makedirs(D+'/build',exist_ok=True)
SONG=sys.argv[1];STILL='--still' in sys.argv;N=525;CW,CH,CY=576,410,360;K=1080/576;MH=int(CH*K)//2*2;Y0=700;BOX=262
F=np.load(D+'/build/film.npy');M=np.load(D+'/build/rvm.npy').astype(np.float32)/255;IN=np.load(D+'/build/in.npy').astype(np.float32)/255  # จาก matte.py
# ── รูปแอป → ลูกกลม ──
def sq(im,x=0,y=0,w=None):
    w=w or min(im.size);return im.crop((x,y,x+w,y+w)).resize((640,640),Image.LANCZOS)
def op(n):return Image.open(A+n).convert('RGB')
def fit(im,bg):
    c=Image.new('RGB',(640,640),bg);s=640*.86/max(im.size);im=im.resize((int(im.width*s),int(im.height*s)),Image.LANCZOS);c.paste(im,((640-im.width)//2,(640-im.height)//2));return c
_m=Image.new('L',(2560,2560),0);ImageDraw.Draw(_m).ellipse((8,8,2552,2552),fill=255);_m=_m.resize((640,640),Image.LANCZOS)
_i=Image.new('L',(2560,2560),0);ImageDraw.Draw(_i).ellipse((72,72,2488,2488),fill=255);_i=_i.resize((640,640),Image.LANCZOS)
def ball(im):
    im=im if im.size==(640,640) else im.resize((640,640))
    b=Image.new('RGB',(640,640),(70,205,255));b.paste(im,(0,0),_i);return np.dstack([np.asarray(b),np.asarray(_m)])
home,room,chat,lis,lib,pull,noti=[op(n) for n in('home.jpg','room.jpg','chat.jpg','listen.jpg','lib54.jpg','../notes/pull45.jpg','notify.jpg')]
W=(255,255,255);T=[op(f't{i}.jpg') for i in range(4)];tile=[ball(sq(t,(t.width-433)//2 if i<3 else 60,0,433)) for i,t in enumerate(T)]
B=dict(home=ball(sq(home,0,170)),room=ball(sq(room,0,480)),chat=ball(sq(chat,0,820)),lis=ball(sq(lis,0,330)),pull=ball(sq(pull,0,1240)),noti=ball(sq(noti,120,1880,640)),
  qr=ball(fit(op('qr-card.jpg'),W)),sk=ball(sq(op('sk53.jpg'),420,0)),icon=ball(fit(Image.open(R+'icon-512.png').convert('RGBA').convert('RGB'),W)),
  c1=ball(sq(lib,10,540,560)),c2=ball(sq(lib,590,540,560)),c3=ball(sq(lib,590,1390,560)),c4=ball(sq(lib,10,1480,560)),t0=tile[0],t1=tile[1],t2=tile[2],t3=tile[3])
SRC=dict(home=sq(home,0,170),room=sq(room,0,480),c1=sq(lib,10,540,560))
SM=['t0','c1','icon','t1','c3','t2','c4','t3','c2','qr']
card=Image.new('L',(1170*2,1000*2),0);ImageDraw.Draw(card).rounded_rectangle((0,0,2339,2300),90,fill=255);card=card.resize((1170,1000),Image.LANCZOS)
LIS=np.dstack([np.asarray(lis.crop((0,215,1170,1215))),np.asarray(card)]);LIS[:9,:,:3]=LIS[:,:9,:3]=LIS[:,-9:,:3]=(70,205,255)
def pm(im):q=im.astype(np.float32);return np.dstack([q[...,:3]*q[...,3:]/255,q[...,3:]])
_c={}
def tex(n,rx,sh=0.):  # ลูกกลมจากรูปแอป · sh = เลื่อนเนื้อหาในลูก (ลูกโผล่มาแค่ขอบก็ยังเห็นหน้าแอป)
    z=1 if rx*K>230 else 2 if rx*K>110 else 4 if rx*K>50 else 8;k=(n,z,round(sh*40))
    if k not in _c:
        b=B[n]
        if abs(sh)>.01:
            c=np.asarray(SRC[n]).copy();d=int(sh*320);c=np.roll(c,d,1);c[:,:max(d,0)]=c[:,max(d,0):max(d,0)+1];b=ball(Image.fromarray(c))
        _c[k]=cv2.resize(pm(b),(640//z,)*2,interpolation=cv2.INTER_AREA)
    return _c[k]
def lay(L,t,x,y,w,h,rot=0.,a=1.):  # วางรูป (premult) กลางที่ x,y กว้าง w สูง h ในพิกัดหนัง 576x410
    if w<2 or h<2:return
    x,y,w,h=x*K,y*K,w*K,h*K;R0=int(np.hypot(w,h)/2)+3;x0,x1,y0,y1=max(0,int(x-R0)),min(1080,int(x+R0)),max(0,int(y-R0)),min(MH,int(y+R0))
    if x1<=x0 or y1<=y0:return
    th,tw=t.shape[:2];c,s=np.cos(rot),np.sin(rot);A=np.float32([[w/tw*c,-h/th*s,x-x0-w/2*c+h/2*s],[w/tw*s,h/th*c,y-y0-w/2*s-h/2*c]])
    im=cv2.warpAffine(t,A,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR)*a;r=L[y0:y1,x0:x1];r[:]=im+r*(1-im[...,3:]/255)
def key(f,ks):ks=np.array(ks,float);return [float(np.interp(f,ks[:,0],ks[:,j])) for j in range(1,ks.shape[1])]
# ── ป้ายการบ้าน (จาก text.cjs ถ่ายที่ 3 เท่า) ──
import glob
CH_={k:[pm(np.asarray(Image.open(p).convert('RGBA'))) for p in sorted(glob.glob(D+f'/build/chip/{k}*.png'))] for k in 'ab'};_h={}
def chip(L,k,i,x,y,z,a=1.):  # z = ขนาดเทียบ 1 เท่าบนจอจริง
    t=CH_[k][i%len(CH_[k])];q=1 if z>1.4 else 2 if z>.75 else 3
    if (k,i,q) not in _h:_h[k,i,q]=cv2.resize(t,(t.shape[1]//q,t.shape[0]//q),interpolation=cv2.INTER_AREA)
    lay(L,_h[k,i,q],x,y,t.shape[1]/3*z/K,t.shape[0]/3*z/K,0.,a)
# ── ตำแหน่งจริงของแต่ละชิ้น (วัดจากเฟรมจริง) เฟรม,x,y,รัศมี ──
RING0=[(0,400,245,164),(9,406,248,160),(18,397,251,156),(28,371,260,153)]
DISC0=[(0,93,244,56,74),(9,108,245,56,74),(18,108,248,54,72),(28,90,250,51,69)]
BIG=[(29,-44,140,238),(38,-55,140,238),(46,-76,142,236),(50,-104,150,200),(54,-102,155,167),(62,-104,150,167),(78,-104,140,167),(94,-110,130,167),(104,-107,128,167),(112,-102,128,167),(122,-79,129,167),(132,-51,131,167),(142,-15,140,167),(150,13,145,167),(158,49,148,167),(164,71,150,167),(168,80,147,167),(172,94,149,167),(176,106,153,167),(182,124,156,167),(188,144,163,168),(194,157,167,168),(200,167,168,168),(206,169,168,169),(209,171,168,174),(212,186,176,185),(215,198,181,200),(218,202,180,205),(221,212,180,210),(224,227,179,229),(227,291,205,230),(230,342,250,226),(233,360,261,224),(237,363,261,223),(241,364,254,223),(246,358,251,225),(251,352,248,231),(257,340,243,236),(263,318,238,234),(269,318,240,235)]
DISC=[(29,550,226,77,105),(38,553,226,77,105),(46,547,226,77,108),(54,553,222,77,110),(62,545,218,77,114),(86,543,217,77,114),(90,537,216,77,114),(93,533,220,76,110),(95,526,262,46,62),(97,505,330,4,4)]
PAN=[(93,500,335,20),(95,345,326,240),(97,320,323,300),(100,304,317,300),(104,270,315,300),(112,224,302,300),(122,221,281,305),(132,273,264,312),(142,360,249,312),(150,399,235,312),(158,445,225,312),(164,481,220,312),(168,502,207,312),(172,521,205,312),(176,549,203,312),(182,600,203,312)]
BACK=[(270,286,306,107),(282,285,306,106),(290,286,308,105),(300,291,308,107),(310,290,308,106),(320,287,306,107),(330,282,306,107),(337,277,306,106),(343,271,306,106)]
SPH=[(344,288,232,292),(350,289,232,294),(352,307,257,260),(353,307,289,226),(354,301,308,224)]
FRONT=[[(366,-20,300,46),(368,18,310,46),(370,75,317,46),(373,129,366,48),(376,165,374,48),(380,205,370,46),(386,230,364,45),(395,258,352,44),(407,322,346,44)],[(368,590,366,50),(370,563,369,50),(373,501,377,50),(376,457,374,48),(380,457,382,47),(386,460,376,46),(395,475,364,45),(407,524,352,45)],[(383,-46,346,44),(386,4,340,44),(395,35,346,44),(407,97,346,44)]]
MID=[[(373,-45,60,42),(376,17,88,42),(380,77,126,42),(386,111,132,41),(395,150,138,40),(407,212,138,39)],[(371,322,-40,40),(373,329,49,40),(376,332,100,38),(380,336,144,36),(386,361,156,35),(395,382,152,34),(407,432,156,34)],[(376,600,150,40),(380,566,162,40),(386,563,168,40),(395,561,174,40),(400,590,172,40),(407,640,170,40)]]
BURST=[(427,740,120,105),(429,655,108,105),(431,564,98,105),(433,500,86,108),(435,390,83,110),(437,249,77,112),(439,70,71,114),(441,-125,66,116)]
HOLO=[(503,650,-60,112),(508,560,3,112),(511,511,23,112),(514,458,43,112),(517,418,60,111),(520,392,65,109),(524,362,74,106)]
# ── ลูกแสงเล็ก: หาแกนสว่างจริงทุกเฟรม แล้วต่อเป็นเส้นทางด้วยความเร็ว ──
def peaks(f,sc):
    c=F[f].astype(np.float32);v=np.clip(np.minimum(c[...,1],c[...,2])*1.05-c[...,0],0,None)*np.clip((235-c[...,0])/60,0,1);d=cv2.GaussianBlur(v,(0,0),sc)-cv2.GaussianBlur(v,(0,0),sc*3.2)
    k=int(sc*5)|1;m=(d==cv2.dilate(d,np.ones((k,k))))&(d>(9 if sc>4 else 11))&(cv2.GaussianBlur(M[f],(0,0),3)<.35);y,x=np.nonzero(m);return np.stack([x,y,d[y,x]],1).astype(float)
def tracks(a,b,sc,gate,rev=False):
    fr=list(range(a,b))[::-1 if rev else 1];tr=[];gv=np.zeros(2);mdl=None
    for i,f in enumerate(fr):
        P=peaks(f,sc);live=[t for t in tr if f_age(t,i)<=9];pred=[]
        if i:  # การเคลื่อนกล้องรวม (เลื่อน+ซูม) จาก optical flow
            g0,g1=[cv2.cvtColor(F[q],cv2.COLOR_RGB2GRAY) for q in(fr[i-1],f)];p=cv2.goodFeaturesToTrack(g0,150,.01,12,mask=(M[fr[i-1]]<.2).astype(np.uint8)*255);mdl=None
            if p is not None:
                q,st,_=cv2.calcOpticalFlowPyrLK(g0,g1,p,None,winSize=(31,31),maxLevel=4);k=st.ravel()>0
                if k.sum()>8:mdl=cv2.estimateAffinePartial2D(p[k],q[k],ransacReprojThreshold=3)[0]
        for t in live:
            x=np.array(t['p'][-1]);own=x+t['v'];cam=mdl@np.r_[x,1] if mdl is not None else own;pred.append(own if len(t['p'])>3 else cam)
        used=set();cand=sorted((np.hypot(*(P[j,:2]-pred[n])),n,j) for n in range(len(live)) for j in range(len(P)));done=set()
        for dist,n,j in cand:
            if dist>gate or n in done or j in used:continue
            t=live[n];done.add(n);used.add(j);w=P[j,:2];t['v']=.5*t['v']+.5*(w-t['p'][-1]) if len(t['p'])>1 else w-t['p'][-1];t['p'].append(tuple(w));t['hit'].append(i)
        for n,t in enumerate(live):
            if n not in done:t['p'].append(tuple(pred[n]))
        for j in range(len(P)):
            if not(429<=f<=440) and j not in used and all(np.hypot(*(P[j,:2]-pred[n]))>gate*1.3 for n in range(len(live))):tr.append(dict(i0=i,p=[tuple(P[j,:2])],v=np.zeros(2),hit=[i]))
    out=[]
    for t in tr:
        if len(t['hit'])<6:continue
        n=t['hit'][-1]-t['i0']+1;p=np.array(t['p'][:n]);h=np.array(t['hit'])-t['i0'];p=np.stack([np.interp(np.arange(n),h,p[h,c]) for c in(0,1)],1)
        w=np.array([1,2,3,2,1.]);pp=np.pad(p,((2,2),(0,0)),mode='reflect',reflect_type='odd');p=np.stack([np.convolve(pp[:,c],w/w.sum(),'valid') for c in(0,1)],1)
        m=min(6,n-1);v0=(p[m]-p[0])/m;v1=(p[-1]-p[-1-m])/m;E=14;f0,f1=fr[t['i0']],fr[t['hit'][-1]]
        def edge(q,v,ff):  # ต่อเส้นทางเฉพาะตอนลูกกำลังออกนอกจอ เข้าหลังตัวเขา หรือโดนลูกใหญ่บัง
            z=q+v*3;x,y=np.clip(z,0,[CW-1,CH-1]).astype(int);return min(z[0],z[1],CW-z[0],CH-z[1])<38 or M[ff][max(0,y-22):y+22,max(0,x-26):x+26].max()>.4 or 428<=ff<=443
        A0,A1=edge(p[0],-v0,f0),edge(p[-1],v1,f1);p=np.vstack([p[0]-v0*np.arange(E,0,-1)[:,None],p,p[-1]+v1*np.arange(1,E+1)[:,None]]);fs=[t['i0']-E+q for q in range(len(p))];ok=lambda z:(z>=E or A0) and (z<E+n or A1)
        d={(b-1-q if rev else a+q):p[z] for z,q in enumerate(fs) if 0<=q<b-a and ok(z)};out.append(dict(p=d,core=(min(f0,f1),max(f0,f1)),q=len(t['hit'])/n))
    return out
def f_age(t,i):return i-t['hit'][-1]
TE=tracks(408,N,7,24);TD=tracks(357,408,4,15,rev=True)
def core(t,rr):  # ลูกแสงจริงมีแกนสว่างกว่าขอบรอบๆ ชัดเจน
    o=[]
    for f in range(t['core'][0],t['core'][1]+1,3):
        x,y=np.round(t['p'][f]).astype(int)
        if not(rr<x<CW-rr and rr<y<CH-rr):continue
        g=F[f][y-rr:y+rr+1,x-rr:x+rr+1,1].astype(float);yy,xx=np.mgrid[-rr:rr+1,-rr:rr+1];d=np.hypot(xx,yy);o.append(np.percentile(g[d<6],90)-np.median(g[(d>rr*.8)&(d<=rr)]))
    return float(np.median(o)) if o else 99.
def dedupe(T,dm):  # ห้ามสองลูกทับจุดเดียว: ช่วงที่เห็นจริงชนะช่วงที่ต่อเอา แล้วค่อยดูความยาว
    T.sort(key=lambda t:t['core'][0]-t['core'][1])
    for i,t in enumerate(T):
        for u in T[:i]:
            for f in [f for f in t['p'] if f in u['p']]:
                if np.hypot(*(u['p'][f]-t['p'][f]))<dm(f):
                    a,b=(t['core'][0]<=f<=t['core'][1]),(u['core'][0]<=f<=u['core'][1]);del (u if a and not b else t)['p'][f]
    return [t for t in T if len(t['p'])>5]
for t in TE:t['c']=core(t,34)
if STILL:print(sorted(round(t['c']) for t in TE))
TE=[t for t in TE if t['p'] and t['c']>float(os.environ.get('TH','31'))]
TE=dedupe(TE,lambda f:58);TD=dedupe([t for t in TD if t['q']>.45 and t['core'][1]-t['core'][0]>=16],lambda f:float(np.interp(f,[357,366,376,407],[62,54,46,42])))
ZD=lambda f:float(np.interp(f,[344,353,354,357,366,376,407],[1.3,.95,.95,1.5,1.3,1.08,1.0]))
def clash(t,u):  # ป้ายกว้างกว่าลูกกลม เลือกเฉพาะดวงที่ป้ายไม่ชนกันตลอดทาง
    return sum(abs(t['p'][f][0]-u['p'][f][0])<90*ZD(f) and abs(t['p'][f][1]-u['p'][f][1])<29*ZD(f) for f in t['p'] if f in u['p'])>2
_k=[]
for t in TD:
    if not any(clash(t,u) for u in _k):_k.append(t)
TD=_k;print('ลูกแสง ห้อง',len(TD),'ท้าย',len(TE))
def solid(t,f):  # ช่วงที่ต่อเส้นทางเอง: โผล่ได้เฉพาะริมจอ หลังตัวเขา หรือตอนลูกใหญ่บัง
    if t['core'][0]<=f<=t['core'][1] or 429<=f<=440:return True
    x,y=t['p'][f];return min(x,y,CW-x,CH-y)<14 or M[f][int(y),int(x)]>.25
for t in TE:t['p']={f:p for f,p in t['p'].items() if solid(t,f)}
TE.sort(key=lambda t:min(t['p']))  # เรียงตามเวลาโผล่ ป้ายที่อยู่พร้อมกันจะไม่ซ้ำ
RD=lambda f:float(np.interp(f,[354,357,366,376,407],[25,27,23,19,17]))
START=[(i,t) for i,t in enumerate(TD) if 357 in t['p'] and t['p'][357][1]<230 and not(abs(t['p'][357][0]-290)<125 and t['p'][357][1]>125)]
def at(t,f):
    a=int(np.floor(f));p,q=t['p'].get(a),t['p'].get(a+1)
    if p is None:return None
    return p if q is None else p+(q-p)*(f-a)
def layers(f):  # คืน (หลังตัวคน, หน้าตัวคน)
    H=np.zeros((MH,1080,4),np.float32);G=np.zeros_like(H)
    def b(L,n,x,y,rx,ry=None,sh=0.,rot=0.,a=1.):lay(L,tex(n,rx,sh),x,y,2*rx,2*(ry or rx),rot,a)
    if f<28.99:
        x,y,rx,ry=key(f,DISC0);b(H,'chat',x,y,rx,ry);x,y,r=key(f,RING0);b(H,'home',x,y,r,sh=-.22)
    elif f<269.99:
        if f<97:x,y,rx,ry=key(f,DISC);b(H,'qr',x,y,rx,ry)
        x,y,r=key(f,BIG);lo,hi=max(0,x-r),min(576,x+r);sh=((lo+hi)/2-x)/r;n='home' if f<54 else 'c1' if f<128 else 'room' if f<200 else 'home';b(H,n,x,y,r,sh=round(sh*20)/20*.9 if abs(sh)>.06 else 0)
        if 93<f<182:x,y,w=key(f,PAN);h=w*1000/1170;lay(G,LT,x+w/2,y+h/2,w,h)
    elif f<343.99:x,y,r=key(f,BACK);b(H,'home',x,y,r,sh=-.18)
    elif f<356.99:
        x,y,r=key(f,SPH)
        for i,t in START:
            p=t['p'][357];u=np.array([(p[0]-288)/330,(p[1]-235)/265]);u*=min(1,.9/max(np.hypot(*u),1e-6));s=np.array([x,y])+u*r;g=np.clip((f-354)/3,0,1);s=s+(p-s)*g;chip(G,'a',i,s[0],s[1],ZD(f))
    elif f<407.99:
        for i,t in enumerate(TD):
            p=at(t,f)
            if p is not None:chip(H,'a',i,p[0],p[1],ZD(f))
        for T,L,o in((MID,H,0),(FRONT,G,3)):
            for i,k in enumerate(T):
                if f>=k[0][0]:x,y,r=key(f,k);b(L,('c2','t3','lis','home','icon','room')[i+o],x,y,r)
    else:
        for i,t in enumerate(TE):
            p=at(t,f)
            if p is not None:chip(H,'b',i,p[0],p[1],1.0)
        if f>=503:x,y,r=key(f,HOLO);b(H,'home',x,y,r)
        if 427<=f<441:x,y,r=key(int(f+1e-6),BURST);chip(G,'b',5,x,y,2.6)
    return H,G
LT=cv2.resize(pm(LIS),(585,500),interpolation=cv2.INTER_AREA)
def frame(f):
    o=cv2.resize(F[f],(1080,MH),interpolation=cv2.INTER_LANCZOS4).astype(np.float32);up=lambda m:cv2.resize(m,(1080,MH),interpolation=cv2.INTER_CUBIC).clip(0,1)[...,None]
    fast=46<=f<54 or 92<=f<98 or 209<=f<232 or 351<=f<376 or 427<=f<441;hi=next(c for c in(28,269,343,407,524) if f<=c)+.98
    NS=10 if 353<=f<360 or 427<=f<441 else 6
    qs=[min(f+j*.5/NS,hi) for j in range(NS)] if fast else [f];A=[layers(q) for q in qs];H=sum(a[0] for a in A)/len(A);G=sum(a[1] for a in A)/len(A)
    m=M[f:f+3].max(0) if 356<=f<359 else M[f]
    if 205<=f<270:  # เขาอยู่ในลูก: เห็นคนกับมือทะลุออกมา
        c=F[f].astype(np.float32);skin=cv2.GaussianBlur(np.clip((c[...,0]-62)/45,0,1),(0,0),1.6)*.9;a=max(0,f-206);w=5 if 240<f<258 else 2;I=IN[max(0,a-w):a+w+1].max(0)
        if f<229:skin[:95,:230]=0
        else:skin=skin*np.clip(cv2.GaussianBlur(I,(0,0),9)*2.2,0,1)
        m=np.maximum(np.maximum(m,skin),cv2.GaussianBlur(np.clip(I*1.25,0,1),(0,0),1))
        H=H*(np.interp(f,[205,226],[1,.84]))
    ha=H[...,3:]/255*(1-up(m));o=o*(1-ha)+H[...,:3]*(1-up(m))
    if 93<=f<102:hand=M[f]*np.clip((F[f][...,0].astype(np.float32)-70)/40,0,1);G=G*(1-up(cv2.GaussianBlur(hand,(0,0),1)))
    o=o*(1-G[...,3:]/255)+G[...,:3]
    return o.clip(0,255).astype(np.uint8)
# ── กล่องข้อความ ──
bg=Image.new('RGB',(1080,1920));bg.paste(Image.open(D+'/build/text.png').convert('RGB'),(0,Y0-BOX))  # node text.cjs
bg=np.asarray(bg)
def lambda_full(f):return full(f).tobytes()
def full(f):c=bg.copy();c[Y0:Y0+MH]=frame(f);return c
if STILL:
    q=[int(x) for x in sys.argv[sys.argv.index("--still")+1].split(",")];C=int(os.environ.get("C","6"))
    o=Image.new('RGB',(C*324,-(-len(q)//C)*234))
    for k,f in enumerate(q):
        if os.environ.get('RAW'):  # เช็กตำแหน่ง: วาดวงทับภาพต้นฉบับ
            im=Image.fromarray(np.clip(F[f]*1.3,0,255).astype(np.uint8));e=ImageDraw.Draw(im)
            for t in(TE if f>=408 else TD):
                if f in t['p']:x,y=t['p'][f];z=37 if f>=408 else RD(f);e.ellipse((x-z,y-z,x+z,y+z),outline=(255,60,60) if t['core'][0]<=f<=t['core'][1] else (255,230,0),width=3)
        else:im=Image.fromarray(frame(f))
        im=im.resize((320,228));ImageDraw.Draw(im).text((4,2),str(f),fill=W,font_size=20,stroke_width=2,stroke_fill=(0,0,0));o.paste(im,((k%C)*324,(k//C)*234))
    o.save(D+'/build/'+os.environ.get('OUT','st')+'.jpg',quality=86);sys.exit()
# ── เพลง: ยืดช่วงเงียบ ให้ดรอปลงตอนกล้องตัดหาหน้า (11.47) แล้วระเบิดตอนกางแขน ──
sr=48000;m=np.frombuffer(sp.run(['ffmpeg','-v','error','-i',SONG,'-vn','-ar',str(sr),'-ac','2','-f','f32le','-'],stdout=sp.PIPE).stdout,np.float32).reshape(-1,2)
L=int(3.304*sr);e=int(4.90*sr);x=int(.02*sr);segs=[m[int(.1*sr):e+x],m[e-L:e+x],m[e-L:e+x],m[e-L+L:e+int(8*sr)]];mus=segs[0].copy();w=np.linspace(0,1,x)[:,None]
for s in segs[1:]:mus=np.vstack([mus[:-x],mus[-x:]*(1-w)+s[:x]*w,s[x:]])
mus=mus[:int(N/30*sr)].copy();q=int(.12*sr);mus[-q:]*=np.linspace(1,0,q)[:,None];mus.astype('<f4').tofile(D+'/build/mus.f32')
V=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','-']
p=sp.Popen(V+['-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',D+'/009-2067-silent.mp4'],stdin=sp.PIPE)
cv2.setNumThreads(1);import multiprocessing as mp
with mp.get_context('fork').Pool(4) as pool:
    for b in pool.imap(lambda_full,range(N),chunksize=5):p.stdin.write(b)
p.stdin.close();assert p.wait()==0
sp.run(['ffmpeg','-v','error','-y','-i',D+'/009-2067-silent.mp4','-f','f32le','-ar',str(sr),'-ac','2','-i',D+'/build/mus.f32','-c:v','copy','-af','loudnorm=I=-14:TP=-1.5:LRA=11','-ar','48000','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',D+'/009-2067.mp4'],check=True)
