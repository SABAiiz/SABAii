import sys,json
import numpy as np
from PIL import Image
pre,out=sys.argv[1:3]; ONLY='paper' in sys.argv[3:]; # paper = แก้แค่เนื้อกระดาษ เขียนเฉพาะชั้น paper กับ cal
n=pre+'base'; lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
s=np.asarray(Image.open(n+'.png').convert('RGB')).astype(float)/255; m=lin(np.asarray(Image.open(n+'-id.png').convert('RGB')).astype(float)/255)
W,C,K=m[...,0],m[...,1],m[...,2]; P=np.minimum(W,C); P[P<.02]=0; C=C-P
def clean(col,a): # ขอบ: ใช้สีข้างในของชิ้นนั้น ไม่ให้สีพื้นติดมา
    c=col.copy(); ok=a>.985; 
    for _ in range(4):
        acc=np.zeros_like(c); cnt=np.zeros(a.shape)
        for dy in(-1,0,1):
            for dx in(-1,0,1): r=np.roll(ok,(dy,dx),(0,1)); acc+=np.roll(c,(dy,dx),(0,1))*r[...,None]; cnt+=r
        new=(~ok)&(cnt>0); c[new]=(acc[new]/cnt[new][:,None]); ok=ok|new
    return c
tone=lambda c:np.clip(np.clip(c,0,1)**.86*1.05,0,.99) # ยกเงาบนกระดาษให้ใส ไม่หม่น
def save(col,a,name,q): im=np.dstack([np.clip(col,0,1),np.clip(a,0,1)]); Image.fromarray((im*255+.5).astype('uint8'),'RGBA').save(f'{out}-{name}.webp',quality=q,alpha_quality=90,method=6)
g=s.mean(2); floor=(W+C+K)<.01
wa=np.clip(W+K,0,1); save(tone(clean(s,wa)),wa,'paper',95)
save(tone(clean(s,K)),K,'cal',86)
if ONLY: sys.exit()
cg=clean(np.repeat(np.clip(g*1.13,0,1)[...,None],3,2),C); save(cg,np.clip(C,0,1),'cover',80)
# พื้น: เหลือแสงกับเงาอย่างเดียว · ใต้สมุดเติมให้เรียบ
f=g.copy(); H,Wd=f.shape
for y in range(H):
    row=floor[y]
    if row.any() and not row.all(): xs=np.arange(Wd); f[y]=np.interp(xs,xs[row],g[y][row])
ref=np.percentile(g[floor],88); f=np.clip(f/ref,0,1)**.62; sm=lambda r:np.convolve(np.pad(r,120,mode='edge'),np.ones(241)/241,'valid')
top=sm(f[:12].mean(0)); bot=sm(f[-12:].mean(0))
for i in range(60): q=i/60; f[i]=top*(1-q)+f[i]*q; f[-1-i]=bot*(1-q)+f[-1-i]*q   # ขอบบน/ล่างเรียบ ยืดต่อได้ไม่เป็นริ้ว
Image.fromarray((f*255+.5).astype('uint8'),'L').save(f'{out}-floor.jpg',quality=88,optimize=True)
rgb=lambda k:np.asarray(Image.open(pre+k+'.png').convert('RGB')).astype(float)/255
# หน้าสมุดที่บังโคนรูป
o=lin(rgb('occ-id')); Pv=np.minimum(o[...,0],o[...,1]); occ=np.clip(o[...,0]-Pv,0,1); occ[:700]=0; Image.fromarray((np.dstack([occ*0]*3+[occ])*255+.5).astype('uint8'),'RGBA').save(out+'-occ.webp',quality=60,alpha_quality=92,method=6)
# เงาของรูปแต่ละทรง = ฉากที่มีแผ่น ÷ สมุดเปล่า
blur=lambda a,n=1:sum(np.roll(a,(y,x),(0,1)) for y in range(-n,n+1) for x in range(-n,n+1))/(2*n+1)**2
for k in(('q0','q1') if pre.endswith('t') else ('p0','p1','p2')):
    b=lin(rgb(k+'-id')); A=np.minimum(b[...,0],b[...,1]); q=np.clip(rgb(k).mean(2)/np.maximum(s.mean(2),.02),0,1)
    cal=np.maximum(K,b[...,2])>.01; x0=np.where(cal.any(0))[0]; y0=np.where(cal.any(1))[0]; hole=np.zeros_like(cal); hole[y0[0]-34:y0[-1]+4,x0[0]-4:x0[-1]+5]=True # ปฏิทินกับห่วง: เติมเงาทับ ไม่งั้นเห็นเป็นเงาผีตอนแอปยืดเงา
    q=blur(q); ok=(blur(A,2)<.01)&~hole; q=np.where(ok,q,0); c=ok.astype(float)
    for _ in range(70): q2,c2=blur(q,2),blur(c,2); new=(c<.5)&(c2>.01); q=np.where(new,q2/np.maximum(c2,.01),q); c=np.maximum(c,new)
    q=np.where(c>.5,q,1); a=np.clip((1-blur(q)-.025)/.975,0,1)*.85; h,w=a.shape; a[:40]*=np.linspace(0,1,40)[:,None]; a[-40:]*=np.linspace(1,0,40)[:,None]
    a=np.asarray(Image.fromarray((a*255+.5).astype('uint8')).resize((w//2,h//2),Image.LANCZOS)); Image.fromarray(np.dstack([a*0]*3+[a]),'RGBA').save(f'{out}-{k}.webp',quality=60,alpha_quality=75,method=6)
