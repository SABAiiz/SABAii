"""ภาพปกจากฟุตเทจจริง: ตัดเฟรมคมสุด ครอปเต็มจอ แล้วปรับสีให้เท่ากับคลิปที่เสร็จแล้ว
python3 cover.py covers.json   ({"clip":"out.mp4","clip_at":[30,150,280],"items":[{"src":"4k.mov","at":17.6,"x":0.06,"size":[1080,1440],...}]})
x = ขอบซ้ายของกรอบ (สัดส่วน 0-1) · กรอบสูงเต็มภาพเสมอ · ได้ build/cover-<n>.png ให้ cover.cjs ใช้ต่อ"""
import cv2, json, subprocess, sys, os, numpy as np
from scipy.interpolate import PchipInterpolator as PI
C = json.load(open(sys.argv[1])); Q = [.5, 3, 10, 25, 40, 55, 70, 85, 95, 99]; os.makedirs('build', exist_ok=True)
def grab(f, t, d=.2):
    w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip().strip(',').split(',')[:2])
    b = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(max(0, t - d / 2)), '-t', str(d), '-i', f, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    F = np.frombuffer(b, np.uint8).reshape(-1, h, w, 3); return F[int(np.argmax([cv2.Laplacian(cv2.resize(i, (1280, 720), interpolation=cv2.INTER_AREA), cv2.CV_32F).var() for i in F]))]
def crop(a, it): h, w = a.shape[:2]; W, H = it.get('size', [1080, 1440]); c = round(h * W / H); x = min(max(0, round(it['x'] * w)), w - c); return a[:, x:x + c]
raw = [crop(cv2.imread(i['src']) if i['src'].lower().endswith(('jpg', 'png')) else grab(i['src'], i['at']), i) for i in C['items']]
fit = [a[:int(a.shape[0] * .83)][::5, ::5].reshape(-1, 3) for a, i in zip(raw, C['items']) if i.get('grade', True)]
if fit:
    clip = np.concatenate([(lambda g: g[int(g.shape[0] * .06):int(g.shape[0] * .83)][::3, ::3].reshape(-1, 3))(grab(C['clip'], t)) for t in C['clip_at']]); fit = np.concatenate(fit); L = []   # เว้นมุมชื่อกับแถบซับ
    for c in range(3):
        x, k = np.unique(np.percentile(fit[:, c], Q), return_index=True); y = np.percentile(clip[:, c], Q)[k]; k = (x > 0) & (x < 255); L.append(PI(np.r_[0, x[k], 255], np.maximum.accumulate(np.r_[0, y[k], 255]))(np.arange(256)))
for n, (a, it) in enumerate(zip(raw, C['items']), 1):
    if it.get('grade', True):
        o = np.stack([L[c][a[..., c]] for c in range(3)], -1).astype(np.float32); o = 255 * (o / 255) ** .91; g = (o @ np.float32([.114, .587, .299]))[..., None]; a = np.clip(g + (o - g) * 1.32, 0, 255).astype(np.uint8)
    cv2.imwrite(f'build/cover-{n}.png', a); print(f'build/cover-{n}.png', a.shape)
