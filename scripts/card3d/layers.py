import sys,json
import numpy as np
from PIL import Image
n,out=sys.argv[1:3]; lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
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
tone=lambda c:np.clip(c*1.075,0,.985)
def save(col,a,name,q): im=np.dstack([np.clip(col,0,1),np.clip(a,0,1)]); Image.fromarray((im*255+.5).astype('uint8'),'RGBA').save(f'{out}-{name}.webp',quality=q,alpha_quality=90,method=6)
g=s.mean(2); floor=(W+C+K)<.01
# พื้น: เหลือแสงกับเงาอย่างเดียว · ใต้สมุดเติมให้เรียบ
f=g.copy(); H,Wd=f.shape
for y in range(H):
    row=floor[y]
    if row.any() and not row.all(): xs=np.arange(Wd); f[y]=np.interp(xs,xs[row],g[y][row])
ref=np.percentile(g[floor],88); f=np.clip(f/ref,0,1)**.62; sm=lambda r:np.convolve(np.pad(r,120,mode='edge'),np.ones(241)/241,'valid')
top=sm(f[:12].mean(0)); bot=sm(f[-12:].mean(0))
for i in range(60): q=i/60; f[i]=top*(1-q)+f[i]*q; f[-1-i]=bot*(1-q)+f[-1-i]*q   # ขอบบน/ล่างเรียบ ยืดต่อได้ไม่เป็นริ้ว
Image.fromarray((f*255+.5).astype('uint8'),'L').save(f'{out}-floor.jpg',quality=88,optimize=True)
wa=np.clip(W+K,0,1); save(tone(clean(s,wa)),wa,'paper',82)
cg=clean(np.repeat(np.clip(g*1.13,0,1)[...,None],3,2),C); save(cg,np.clip(C,0,1),'cover',80)
save(tone(clean(s,K)),K,'cal',84)
save(np.clip(clean(s,P)*1.13,0,1),P,'panel',80)
