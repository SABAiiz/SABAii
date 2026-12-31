"""3:4 ต้องรู้ว่าประโยคไหนใครพูด: python3 spk.py → build/spk.json (เสียงพูด + การขยับปาก) · อ่าน ep.json, a16.wav, build/who-*.json
ใส่ "L"/"R" เป็นช่องที่สามของซับที่แน่ใจไว้คนละ ~10 ประโยค (ดูภาพเอง) ให้มันเรียนเสียง · บรรทัดที่ขึ้น ?? คือก้ำกึ่ง เปิดเฟรมดูแล้วใส่ป้ายเอง"""
import json,wave,sys,numpy as np
from who import data
E=json.load(open('ep.json')); C=sorted(E['caps'],key=lambda c:c[0]); w=wave.open('a16.wav'); x=np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768; M=data(); f=lambda v:np.nan if v is None else v
T=np.array([m[0] for m in M]); mL=np.array([f(m[3]) for m in M],float); mR=np.array([f(m[6]) for m in M],float); K=[t[:2] for p in E['parts'] for t in p['talk']]; sr=16000
def feats(y):      # MFCC + ระดับเสียง + ความก้อง เฉพาะช่วงที่ดัง
    n,h=512,160; F=np.array([y[i:i+n]*np.hanning(n) for i in range(0,len(y)-n,h)])
    if len(F)<5: return np.zeros((0,20))
    P=np.abs(np.fft.rfft(F,1024))**2+1e-9; e=10*np.log10(P.sum(1)); fr=np.fft.rfftfreq(1024,1/sr); hz=700*(10**(np.linspace(2595*np.log10(1+90/700),2595*np.log10(1+7000/700),28)/2595)-1)
    B=np.array([np.clip(np.minimum((fr-hz[i])/(hz[i+1]-hz[i]),(hz[i+2]-fr)/(hz[i+2]-hz[i+1])),0,None) for i in range(26)]); c=np.log(P@B.T)@np.cos(np.pi*np.arange(1,19)[:,None]*(np.arange(26)+.5)/26).T
    r=np.fft.irfft(P,1024); ac=r[:,40:230]; return np.c_[c,np.log(sr/(40+ac.argmax(1)))*8,ac.max(1)/r[:,0]*8][e>np.percentile(e,40)]
R=[]
for i,(t,s,*l) in enumerate(C):
    if not s: continue
    b=min(C[i+1][0] if i+1<len(C) else t+5,t+7); P=[(max(t,u),min(b,v)) for u,v in K if min(b,v)-max(t,u)>.1]
    if not P: continue
    q=np.any([(T>=u)&(T<=v) for u,v in P],0); g=lambda m:np.nanmean(m[q]) if (~np.isnan(m[q])).any() else np.nan; a,c=g(mL),g(mR)
    R.append(dict(t=t,s=s,X=feats(np.concatenate([x[int(u*sr):int(v*sr)] for u,v in P])),m=float(np.log((a+.02)/(c+.02))) if a==a and c==c else 0.,lab=l[0] if l else None))
S=[r for r in R if r['lab'] and len(r['X'])]
if min(sum(r['lab']==k for r in S) for k in 'LR')<5: sys.exit('ใส่ป้าย L/R ให้ซับอย่างน้อยคนละ 5 ประโยคก่อน (10 ขึ้นไปแม่นกว่า) · เลือกจาก who.py show แล้วเปิดภาพยืนยัน')
Z=np.concatenate([r['X'] for r in R]); mu,sd=Z.mean(0),Z.std(0)+1e-6
for r in R: r['X']=(r['X']-mu)/sd
gm=lambda X:(X.mean(0),X.var(0)+.05)
for r in R:
    G=[gm(np.concatenate([q['X'] for q in S if q is not r and q['lab']==k])) for k in 'LR']; g=lambda m:-.5*((r['X']-m[0])**2/m[1]+np.log(m[1])).sum(1); r['v']=float((g(G[0])-g(G[1])).mean()) if len(r['X']) else 0.
A=np.array([[r['v'],r['m'],1] for r in S]); Y=np.array([1. if r['lab']=='L' else -1 for r in S]); wt=np.where(Y>0,1/(Y>0).sum(),1/(Y<0).sum()); w=np.zeros(3)
for _ in range(4000): w+=.5*((wt/(1+np.exp(Y*(A@w)))*Y)[:,None]*A-.002*w/len(Y)).sum(0)
for r in R: r['p']=float(np.dot([r['v'],r['m'],1],w))
print('ตรงกับป้ายที่ใส่เอง',f"{np.mean([(r['p']>0)==(r['lab']=='L') for r in S]):.0%}",'จาก',len(S)); json.dump([[r['t'],r['lab'] or ('L' if r['p']>0 else 'R')] for r in R],open('build/spk.json','w'))
for r in R: print(f"{r['t']:8.2f} {r['lab'] or '-'} {'L' if r['p']>0 else 'R'}{abs(r['p']):4.1f}{' ??' if abs(r['p'])<1 and not r['lab'] else ''} {r['s'][:50]}")
