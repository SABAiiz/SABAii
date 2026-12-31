"""ตัวตัดคลิปยาว: อ่าน ep.json ในโฟลเดอร์งาน (รูปแบบอยู่ใน ../SKILL.md)
  cut.py plan            → build/plan.json + build/cards.json (แล้วรัน cards.cjs) พิมพ์เวลาทุกท่อน
  cut.py still 12,95.5   → build/still.jpg  ดูภาพนิ่งที่วินาทีของคลิปที่ตัดแล้ว
  cut.py part i/N        → build/part-ii.mp4      cut.py mix → build/mix.m4a"""
import sys,json,os,glob,gzip,subprocess,bisect,wave,numpy as np,cv2
from PIL import Image
cv2.setNumThreads(1); KIT=os.path.dirname(os.path.abspath(__file__)); W,H,F,SR=1920,1080,30,48000; K=SR//F
NAVY=np.float32([10,17,40]); T=lambda f:f"{int(f/F)//60}:{f/F%60:04.1f}"
E=json.load(open('ep.json')); os.makedirs('build',exist_ok=True)
CURVE=E.get('curve') or ('0/0 0.22/0.31 0.5/0.6 0.8/0.86 1/1' if E.get('filter') else '0/0 0.25/0.31 0.6/0.67 1/1')

# ---------------------------------------------------------------- วางไทม์ไลน์
def plan():
    w=wave.open('a16.wav'); A=np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768
    db=lambda t,h=.04:20*np.log10(A[max(0,int((t-h/2)*16000)):int((t+h/2)*16000)].std()+1e-6)
    snap=lambda t:min((db(u)+25*abs(u-t),u) for u in np.arange(max(.02,t-.12),t+.121,.01))[1]   # จุดเงียบสุดรอบ ๆ
    who=sorted(sum((json.load(open(f)) for f in glob.glob('build/who-*.json')),[])); WT=[r[0] for r in who]
    base=E.get('people',{'L':[.30,.27],'R':[.62,.23]}); Zm=E.get('zoom',1.68)
    def face(a,b,s):
        k=1 if s=='L' else 4; r=[v[k:k+2] for v in who[bisect.bisect_left(WT,a):bisect.bisect_right(WT,b)] if v[k] is not None]
        return np.median(r,0).tolist() if len(r)>2 else base[s]
    def box(m,a,b,e=0.):
        z=dict(W=1.,L=Zm,R=Zm)[m] if m!='W+' else 1.12; z+=e; c=1/z
        if m in 'LR': f=face(a,b,m); x,y=f[0]-c*(.5 if m=='L' else .44),f[1]-c*.42
        else: x,y=(1-c)*.45,0.
        return [min(max(0,x),1-c),min(max(0,y),1-c),c]
    P=dict(shots=[],voice=[],subs=[],txt=[],mus=[]); o=0; cards=[]
    def shot(n,**k):
        nonlocal o; P['shots'].append(dict(o=o,n=n,**k)); o+=n; return o-n
    def clip(a,b,m='W',caps=True,**k):
        n=b-a; e=.025*min(1,n/120) if k.pop('push',1) else 0; q=shot(n,k='talk',a=a,box=box(m,a/F,b/F),box1=box(m,a/F,b/F,e),**k); P['voice'].append(dict(at=q,a=a,n=n,caps=caps)); return q
    def bed(b,n,**k): return shot(n,k='bed',bed=b,**k)
    def card(kind,**k): p=f'build/c{len(cards):03d}.png'; cards.append(dict(out=p,kind=kind,**k)); return p
    def txt(a,b,p,**k): P['txt'].append(dict(a=round(a),b=round(b),png=p,**k))
    def music(a,b,off=0,fi=.4,fo=1.,up=-8): P['mus'].append(dict(a=a,b=b,off=off,fi=fi,fo=fo,up=up))
    def caption(a,b,t): P['subs'].append([round(a),round(b),t])
    def flip(c,cap):
        q=clip(round(c[0]*F),round(c[1]*F),'W',False,push=0)
        if cap: n=round((c[1]-c[0])*F); caption(q+min(20,n*.15),q+min(52,n*.4),cap)
    # เปิด: คว่ำกระดาน → ภาพใกล้ → ชื่อเรื่อง
    m0=None; hide=[]
    for s in E.get('opening',[]):
        if 'clip' in s: flip(s['clip'],s.get('cap')); continue
        n=round(s['len']*F); b=dict(s['bed']); m0=o if m0 is None else m0
        if 'title' in s: b.setdefault('dim',.28); txt(o+4,o+n,card('title',t=s['title']))
        bed(b,n)
    open_end=o
    if m0 is not None: music(m0,o+10,fi=.15,fo=.7)
    # ช่วงคุย
    tight=E.get('tighten',.45); pm=None; num=0; rows=[]
    for part in E['parts']:
        if part.get('q'):
            num+=1; a=o; n=round(part.get('len',4.6)*F); b=dict(part['bed']); b.setdefault('dim',.42); bed(b,n); txt(a+8,o-3,card('question',n=num,t=part['q'])); music(a,o+14,off=num*7.5%40,fi=.5,fo=1.1); hide.append((a-2,o)); pm=None; rows.append((a,'— '+part['q']))
        for a,b,m in part['talk']:
            a,b=snap(a),snap(b); Kp=[(a,b)]
            if tight:
                t=a+.25
                while t<b-.25:
                    if db(t)<-48:
                        u=t
                        while u<b and db(u)<-48: u+=.01
                        if u-t>=tight and u<b-.9 and t-Kp[-1][0]>=.9: x,y=Kp.pop(); Kp+=[(x,t+.08),(u-.08,y)]
                        t=u
                    t+=.01
            for x,y in Kp:
                x,y=round(x*F),round(y*F)
                if y-x<8: continue
                mm=m
                if pm and pm[0]==m and pm[1]!=x and min(y-x,pm[2])>=27: mm='W' if m in 'LR' else 'W+' if m=='W' else 'W'   # กระโดดภาพ → เปลี่ยนขนาดภาพกลบรอยตัด
                if pm and pm[0]==mm and pm[1]==x: s,v=P['shots'][-1],P['voice'][-1]; s['n']+=y-x; v['n']+=y-x; o+=y-x; s['box']=box(mm,s['a']/F,y/F); s['box1']=box(mm,s['a']/F,y/F,.025*min(1,s['n']/120))
                else: clip(x,y,mm); rows.append((o-(y-x),f'{mm:2} {x/F:.2f}-{y/F:.2f}'))
                pm=(mm,y,y-x)
    # จบ: คว่ำกระดานอีกรอบ → ตัดรัว → ค่อย ๆ ปิด มีข้อความทับหน้าคน
    Z=E.get('ending'); end=o
    if Z:
        flip(Z['clip'],Z.get('cap')); mz=o; Q=Z.get('quick',[])
        for i,b in enumerate(Q): bed(b,16 if i==len(Q)-1 else 9)
        a,b=[round(v*F) for v in Z['close']]; end=clip(a,b,'W',False,fout=66,dim=.34,dimat=16,dimn=16); shot(34,k='black'); txt(end+20,o-2,card('title',t=Z['title'],big=1)); music(max(0,mz-4),o,fi=.1,fo=3.,up=-7)
    P['N']=o
    def at(t,must=True):
        f=t*F; h=[v['at']+f-v['a'] for v in P['voice'] if v['a']-1<=f<v['a']+v['n']+1]
        if not h and must: sys.exit(f'วินาที {t} ในต้นฉบับถูกตัดออกไปแล้ว')
        return h[0] if h else None
    # ซับ
    C=sorted(map(tuple,E.get('caps',[])))
    for v in P['voice']:
        if not v['caps']: continue
        for i,(t,x) in enumerate(C):
            e=min(C[i+1][0] if i+1<len(C) else t+5,t+7); a,b=max(t*F-1,v['a']),min(e*F-1,v['a']+v['n'])
            if x and b-a>7 and not(b-a<15 and (e-t)*F>24): caption(v['at']+a-v['a'],v['at']+b-v['a'],x)
    P['subs'].sort(); S=[]
    for q in P['subs']:
        if S and S[-1][2]==q[2] and q[0]-S[-1][1]<=1: S[-1][1]=q[1]
        else: S.append(q)
    for p,q in zip(S,S[1:]): p[1]=min(p[1],q[0])
    pid={x:card('sub',t=x) for x in dict.fromkeys(q[2] for q in S)}; P['subs']=[[a,b,x,pid[x]] for a,b,x in S]
    # รูปข้างกระดาน ชื่อคน หมายเหตุ
    for c in E.get('over',[]):
        q=at(c['at']); n=round(c.get('len',2.9)*F); k={u:v for u,v in c.items() if u not in('at','len','img','frames')}
        if 'name' in c: txt(q+4,q+n,card('name',**k),slide=1)
        elif 'note' in c: txt(q,q+n,card('note',**k))
        elif 'frames' in c:
            fs=sorted(glob.glob(c['frames'])); assert fs,c['frames']; txt(q,q+n,[card('pic',img=f,**{**k,'rot':c.get('rot',0)}) for f in fs],slide=1,step=c.get('step',11))
        else: txt(q,q+n,card('pic',img=c['img'],**k),slide=1)
        rows.append((q,'รูป/ข้อความ '+str(c.get('img') or c.get('frames') or c.get('name') or c.get('note'))))
    # ภาพเต็มจอทับช่วงพูด: ขอบที่ใกล้รอยตัดเดิม ≤12 เฟรม ย้ายไปตรงรอยตัด กันภาพแวบ
    for c in E.get('full',[]):
        a=round(at(c['at'])); b=a+round(c.get('len',2.8)*F); cs=[s['o'] for s in P['shots']]
        a,b=[min((x for x in cs if abs(x-v)<=12),key=lambda x:abs(x-v),default=v) for v in (a,b)]; X=[]
        for s in P['shots']:
            u,v=max(a,s['o']),min(b,s['o']+s['n'])
            if u>=v: X.append(s); continue
            assert s['k']=='talk',('ภาพเต็มจอซ้อนกัน',c)
            if s['o']<u: X.append({**s,'n':u-s['o'],'zn':s['n']})
            if v<s['o']+s['n']: d=v-s['o']; X.append({**s,'o':v,'n':s['n']-d,'a':s['a']+d})
        X.append(dict(o=a,n=b-a,k='bed',bed=c['bed'])); P['shots']=sorted(X,key=lambda z:z['o']); rows.append((a,'เต็มจอ '+str(c['bed'].get('img') or c['bed'].get('src'))))
    for s in P['shots']:
        if s['k']=='bed' and s['bed'].get('text'): txt(s['o']+10,s['o']+s['n']-2,card('side',t=s['bed']['text']))
        if s['k']=='bed' and s['bed'].get('text'): hide.append((s['o'],s['o']+s['n']))
    # ชื่อแอปจาง ๆ มุมขวาบน: หลังชื่อเรื่องจนถึงตอนจบ ซ่อนตอนขึ้นคำถาม
    if E.get('logo'):
        wm=card('mark',t=E['logo']); p=open_end
        for a,b in sorted(hide)+[(end+6,0)]:
            if a-p>20: txt(p,a,wm)
            p=max(p,b)
    S=P['shots']; assert all(a['o']+a['n']==b['o'] for a,b in zip(S,S[1:])) and sum(s['n'] for s in S)==o
    json.dump(P,open('build/plan.json','w'),ensure_ascii=False); json.dump(cards,open('build/cards.json','w'),ensure_ascii=False)
    for a,t in sorted(rows,key=lambda r:r[0]): print(T(a),t)
    print('ยาว',T(o),'· ช็อตสั้นกว่า 0.5 วิ (ไม่นับตอนตัดรัว):',[T(s['o']) for s in S if s['n']<15 and s['o']<end-150],'· ซับเร็วเกินอ่าน:',[(T(a),x) for a,b,x,_ in P['subs'] if len(x)/((b-a)/F)>26])
    cap=np.zeros(o+1,bool); quiet=[]
    for a,b,*_ in P['subs']: cap[a:b]=1
    for v in P['voice']:
        if not v['caps']: continue
        c=0
        for i in range(v['n']+1):
            if i<v['n'] and not cap[min(o,v['at']+i)] and db((v['a']+i)/F)>-42: c+=1
            elif c and (i==v['n'] or cap[min(o,v['at']+i)]):
                if c>=18: quiet.append((T(v['at']+i),f"ต้นฉบับ {(v['a']+i)/F:.1f}"))
                c=0
    print('มีคนพูดแต่ไม่มีซับ (คนดูจะคิดว่าเสียงหาย):',quiet)
    ev=sorted([0,end]+[s['o'] for s in S if s['k']=='bed']+[t['a'] for t in P['txt'] if t.get('slide')]); print('ช่วงที่มีแต่คนคุยนานเกิน 40 วิ:',[(T(a),T(b)) for a,b in zip(ev,ev[1:]) if b-a>40*F])

# ---------------------------------------------------------------- ภาพ
def reader(src,t,n,vf):
    i=json.loads(subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height:stream_side_data=rotation','-of','json',src],capture_output=True,text=True).stdout)['streams'][0]; w,h=i['width'],i['height']
    if any(abs(int(d.get('rotation',0)))%180==90 for d in i.get('side_data_list',[])): w,h=h,w
    p=subprocess.Popen(['ffmpeg','-v','error','-threads','1','-ss',f'{max(0,t-.0005):.4f}','-i',src,'-frames:v',str(n),'-vf',vf,'-an','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE,bufsize=w*h*3); g=None
    try:
        for _ in range(n):
            q=p.stdout.read(w*h*3); g=np.frombuffer(q,np.uint8).reshape(h,w,3) if len(q)==w*h*3 else g; assert g is not None,(src,t,'ไม่มีภาพตรงนี้'); yield g
    finally: p.stdout.close(); p.kill(); p.wait()
def lut():
    if E.get('filter') is not True: return E.get('filter') or None
    f='build/filter-off.cube'
    if not os.path.exists(f): open(f+str(os.getpid()),'wb').write(gzip.open(KIT+'/filter-off.cube.gz').read()); os.replace(f+str(os.getpid()),f)
    return f
def cutout(g,b,sh=.38):
    h,w=g.shape[:2]; x,y,c=b[0]*w,b[1]*h,b[2]*w; ch=c*H/W
    if ch>h: c*=h/ch; ch=h; x+=(b[2]*w-c)/2
    x=min(max(0,x),w-c); y=min(max(0,y),h-ch); k=W/c
    if k<.8: o=cv2.resize(g[int(y):int(np.ceil(y+ch)),int(x):int(np.ceil(x+c))],(W,H),interpolation=cv2.INTER_AREA).astype(np.float32); return o
    o=cv2.warpAffine(g,np.array([[k,0,-x*k+(k-1)/2],[0,k,-y*k+(k-1)/2]]),(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101).astype(np.float32)
    if k>1.05: o+=sh*(o-cv2.GaussianBlur(o,(0,0),.75*min(k,3)))
    return o
def framed(im,side,u):
    """รูปทั้งใบบนพื้นเบลอ: mid = กลางจอ เว้นที่ให้ซับ · left = ชิดซ้าย เว้นขวาไว้ใส่ข้อความ"""
    h,w=im.shape[:2]; c=min(h,int(w*9/16)); bg=cv2.GaussianBlur(cv2.resize(im[(h-c)//2:(h+c)//2],(W,H)),(0,0),38).astype(np.float32)*.42
    k=min((1160 if side=='mid' else 960)/w,(870 if side=='mid' else 960)/h)*(1+.02*u); cx,cy=(W/2,460) if side=='mid' else (560,540); q=cv2.resize(im,(int(w*k),int(h*k)),interpolation=cv2.INTER_AREA); qh,qw=q.shape[:2]; x,y=int(cx-qw/2),max(10,int(cy-qh/2)); q=q[:H-y-10]; qh=q.shape[0]
    bg[y-8:y+qh+8,x-8:x+qw+8]=255; bg[y:y+qh,x:x+qw]=q; return bg
def frames(P,a,b):
    N=P['N']; rng=[np.random.default_rng(i).normal(0,1.2,(H,W,1)).astype(np.float32) for i in range(6)]; C={}; L=lut()
    def png(p):
        if p not in C:
            if len(C)>16: C.pop(next(iter(C)))
            im=np.asarray(Image.open(p).convert('RGBA')); al=im[...,3]; r=np.where(al.any(1))[0]; c=np.where(al.any(0))[0]; im=im[r[0]:r[-1]+1,c[0]:c[-1]+1].astype(np.float32); im[...,3]/=255; im[...,:3]*=im[...,3:]; C[p]=(im,int(c[0]),int(r[0]))
        return C[p]
    def over(o,p,dy=0,al=1.):
        r,x,y=png(p); y+=dy; r=r[:max(0,H-y)]; h,w=r.shape[:2]; o[y:y+h,x:x+w]=o[y:y+h,x:x+w]*(1-r[...,3:]*al)+r[...,:3]*al
    for s in P['shots']:
        u,v=max(a,s['o']),min(b,s['o']+s['n'])
        if u>=v: continue
        k0=u-s['o']; m=v-u; B=s.get('bed',{}); still=None
        if s['k']=='talk': it=reader('talk.mp4',(s['a']+k0)/F,m,(f'lut3d={L},' if L else '')+f"curves=all='{CURVE}'")
        elif s['k']=='black': it=(None for _ in range(m))
        elif 'img' in B: still=np.asarray(Image.open(B['img']).convert('RGB')); it=(still for _ in range(m))
        elif B['src']=='talk.mp4': it=reader('talk.mp4',B['at']+k0/F,m,(f'lut3d={L},' if L else '')+f"curves=all='{CURVE}'")
        else: it=reader(B['src'],B['at']+k0/F,m,f"fps=30,curves=all='{B.get('curve','0/0 0.25/0.33 0.6/0.69 1/1')}'")
        for n,g in zip(range(u,v),it):
            j=n-s['o']; t=min(1,j/max(1,s.get('zn',s['n'])-1))
            if g is None: o=np.zeros((H,W,3),np.float32)
            elif s['k']=='talk': o=cutout(g,[p+(q-p)*t for p,q in zip(s['box'],s['box1'])])
            elif B.get('fit'): o=framed(g,B['fit'],t)
            else: f=B.get('from',[0,0,1]); o=cutout(g,[p+(q-p)*t for p,q in zip(f,B.get('to',f))],.2)
            d=s.get('dim',B.get('dim'))
            if d: o*=1-d*min(1,max(0,j+1-s.get('dimat',0))/s.get('dimn',12))
            if s.get('fout') and j>=s['n']-s['fout']: o*=(s['n']-1-j)/s['fout']
            o+=rng[n%6]
            for p,q,_,f in P['subs']:
                if p<=n<q: over(o,f)
            for x in P['txt']:
                if x['a']<=n<x['b']:
                    f=x['png']; f=f if isinstance(f,str) else f[min(len(f)-1,(n-x['a'])//x['step'])]
                    if x.get('slide'): z=min(1,(n-x['a']+1)/9); over(o,f,int(round(34*(1-z)**3)),min(1,(n-x['a']+1)/6,(x['b']-n)/7))
                    else: over(o,f,0,min(1,(n-x['a']+1)/8,(x['b']-n)/12))
            yield n,np.clip(o,0,255).astype(np.uint8)

# ---------------------------------------------------------------- เสียง: เสียงจริง + เพลง (หลบเสียงพูด) ไม่มีเอฟเฟกต์ เจ้าของใส่เอง
def mix():
    from scipy.io import wavfile
    from scipy.ndimage import uniform_filter1d,maximum_filter1d,percentile_filter
    P=json.load(open('build/plan.json')); N=P['N']*K; raw=lambda p,*z:np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,*z,'-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32)
    x=raw('a48.wav','-ac','1'); db=lambda y:20*np.log10(np.sqrt((y**2).mean())+1e-7); v=np.zeros(N,np.float32); f=int(.012*SR); V=P['voice']; hot=[]; used=np.zeros(P['N']+1,bool)
    for i,q in enumerate(V):
        a,n,o=q['a']*K,q['n']*K,q['at']*K; y=np.array(x[a:a+n]); used[q['at']:q['at']+q['n']]=1; p=V[i-1] if i else None; w=V[i+1] if i+1<len(V) else None
        if not(p and p['a']+p['n']==q['a'] and p['at']+p['n']==q['at']):
            y[:f]*=np.linspace(0,1,f); hot+=[('เข้า',T(q['at']),q['a']/F)] if db(x[max(0,a-960):a+960])>-32 else []
        if not(w and q['a']+q['n']==w['a'] and q['at']+q['n']==w['at']):
            y[-f:]*=np.linspace(1,0,f); hot+=[('ออก',T(q['at']+q['n']),(q['a']+q['n'])/F)] if db(x[a+n-960:a+n+960])>-32 else []
        v[o:o+len(y)]+=y[:N-o]
    # ยกเสียงคนที่ไกลไมค์
    B=int(.05*SR); M=N//B; Ld=10*np.log10(percentile_filter((v[:M*B].reshape(M,B)**2).mean(1)+1e-12,75,size=24)); sp=Ld>-46; md=np.median(Ld[sp]); ga=uniform_filter1d(np.where(sp,np.clip(md-2.5-Ld,0,9),0),8); v*=10**(np.interp(np.arange(N),np.arange(M)*B+B/2,ga)/20).astype(np.float32)
    # เสียงบรรยากาศจริงเบา ๆ ตรงที่ไม่มีคนพูด
    q=np.array([db(x[i:i+2*SR]) for i in range(0,len(x)-2*SR,SR)]); i=int(np.argsort(q)[len(q)//50])*SR; rt=np.array(x[i:i+2*SR]); G=int(.25*SR); z=np.linspace(0,1,G); lp=rt[:-G].copy(); lp[:G]=lp[:G]*z+rt[-G:]*(1-z); v+=np.tile(lp,N//len(lp)+1)[:N]*uniform_filter1d(np.repeat(~used[:P['N']],K).astype(np.float32),int(.06*SR))
    AF="highpass=f=85,afftdn=nr=9:nf=-48:tn=1,atrim=start=0.025,asetpts=PTS-STARTPTS,acompressor=threshold=-22dB:ratio=2.2:attack=12:release=160:makeup=2,dynaudnorm=f=400:g=21:m=4:p=0.7,apad=pad_dur=0.1"
    ff=lambda y,af:np.frombuffer(subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac',str(1 if y.ndim==1 else 2),'-i','-','-af',af,'-ar',str(SR),'-f','f32le','-'],input=y.astype(np.float32).tobytes(),capture_output=True).stdout,np.float32)
    def lufs(y): r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar',str(SR),'-ac',str(1 if y.ndim==1 else 2),'-i','-','-af','ebur128=framelog=quiet','-f','null','-'],input=y.astype(np.float32).tobytes(),capture_output=True).stderr.decode(); return float(r.split(' I:')[-1].split()[0])
    v=ff(v,AF)[:N].copy(); v=np.r_[v,np.zeros(N-len(v),np.float32)]; v*=10**((-15.2-lufs(v))/20)
    # ให้ทุกประโยคดังใกล้กัน
    lv=lambda y:10*np.log10(np.percentile((y[:len(y)//1200*1200].reshape(-1,1200)**2).mean(1),80)+1e-9); R=[(a*K,b*K) for a,b,*_ in P['subs'] if b-a>4]
    if R:
        LV=np.array([lv(v[a:b]) for a,b in R]); md=np.median(LV); gg=np.zeros(N//480+1,np.float32)
        for (a,b),l in zip(R,LV): gg[a//480:b//480+1]=np.clip(md-1-l,0,7) if l<md-1 else -np.clip(l-md-1.5,0,3)
        v*=10**(np.interp(np.arange(N),np.arange(len(gg))*480,uniform_filter1d(gg,9))/20).astype(np.float32); v*=10**((-15.2-lufs(v))/20)
    # พยางค์ที่เบาจนหาย (คนนั่งไกลไมค์): ยกทีละพยางค์ + อากาศจริงบาง ๆ ใต้เสียงพูด คำจะได้ไม่หล่นหายไปในความเงียบ
    L_=20*np.log10(np.sqrt(uniform_filter1d(v**2,2880))[::240]+1e-7); R_=L_-np.percentile(L_[L_>-45],85); G_=np.where((R_<-11)&(R_>-40),np.clip((-11-R_)*.65,0,11),0)*np.clip((R_+40)/8,0,1)
    v*=10**(np.interp(np.arange(N),np.arange(len(G_))*240,uniform_filter1d(G_,7))/20).astype(np.float32); air=np.tile(lp,N//len(lp)+1)[:N]; v+=(air*10**((-52-db(air))/20)*uniform_filter1d(np.repeat(used[:P['N']],K).astype(np.float32),int(.3*SR))).astype(np.float32); v*=10**((-15.2-lufs(v))/20)
    # เพลง
    bd=raw(E.get('music',KIT+'/music-hope.m4a'),'-ac','2').reshape(-1,2); h=480; e=np.sqrt(uniform_filter1d(v**2,2400)[::h]); on=maximum_filter1d((20*np.log10(e+1e-7)>-34).astype(np.float32),21); du=np.empty_like(on); s=0.
    for i,z in enumerate(on): s+=(z-s)*(.18 if z>s else .035); du[i]=s
    du=np.interp(np.arange(N),np.arange(len(du))*h,du); m=np.zeros((N,2),np.float32)
    for q in P['mus']:
        a,b=q['a']*K,min(N,q['b']*K); n=b-a; i=(np.arange(n)+int(q['off']*SR))%len(bd); t=np.arange(n)/SR; env=np.clip(t/q['fi'],0,1)*np.clip((n/SR-t)/q['fo'],0,1); m[a:b]+=(bd[i]*(env*10**((q['up']+(-19-q['up'])*du[a:b])/20))[:,None]).astype(np.float32)
    mx=np.stack([v,v],1)+m; g=-14-lufs(mx)
    for _ in range(3):
        y=ff(mx,f'volume={g:.2f}dB,alimiter=limit=0.84:attack=3:release=80:level=false').reshape(-1,2); d=-14-lufs(y)
        if abs(d)<.25: break
        g+=min(d,4)
    wavfile.write('build/mix.wav',SR,y); subprocess.run(['ffmpeg','-v','error','-y','-i','build/mix.wav','-c:a','aac','-b:a','224k','build/mix.m4a'],check=True); os.remove('build/mix.wav')
    print('เสียง LUFS',round(lufs(y),1),'· รอยตัดที่ตรงกับเสียงพูด (วินาทีต้นฉบับ ควรขยับ):',hot)

if __name__=='__main__':
    c=sys.argv[1]
    if c=='plan': plan()
    elif c=='mix': mix()
    else:
        P=json.load(open('build/plan.json'))
        if c=='still':
            I=[]
            for t in sys.argv[2].split(','): n=min(P['N']-1,int(float(t)*F)); g=cv2.resize(next(frames(P,n,n+1))[1],(640,360),interpolation=cv2.INTER_AREA); cv2.putText(g,T(n),(6,22),0,.6,(255,0,0),2); I.append(g)
            while len(I)%4 and len(I)>4: I.append(np.zeros_like(I[0]))
            k=min(4,len(I)); Image.fromarray(np.vstack([np.hstack(I[i:i+k]) for i in range(0,len(I),k)])).save(sys.argv[3] if len(sys.argv)>3 else 'build/still.jpg',quality=90)
        else:
            q,Q=map(int,sys.argv[2].split('/')); a,b=P['N']*q//Q,P['N']*(q+1)//Q; f=f'build/part-{q:02d}.mp4'
            e=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(F),'-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','20','-maxrate','5200k','-bufsize','10400k','-threads','1','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-f','mp4',f+'.tmp'],stdin=subprocess.PIPE); c=0
            for _,o in frames(P,a,b): e.stdin.write(o.tobytes()); c+=1
            e.stdin.close(); assert e.wait()==0 and c==b-a,(c,b-a); os.replace(f+'.tmp',f)
