"""ภาพไดคัทพื้นใส → สติกเกอร์ขาวดำขอบขาว: python3 sticker.py in.png out.webp [ตัดขวาที่ 0-1] [ตัดซ้าย]
COLOR=1 = คงสีเดิม · TH=60 = เก็บส่วนที่ตัวลบพื้นหลังไม่แน่ใจ (0-255) · SIZE=1400 = ขนาดสูงสุด"""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as N
im = Image.open(sys.argv[1]).convert('RGBA'); k = int(os.getenv('SIZE', 1000)); im.thumbnail((k, int(k * 1.3))); a = np.asarray(im).astype(float); m = a[..., 3] > int(os.getenv('TH', 150)); h, w = m.shape
if len(sys.argv) > 3: m[:, int(w * float(sys.argv[3])):] = 0
if len(sys.argv) > 4: m[:, :int(w * float(sys.argv[4]))] = 0
m = N.binary_opening(m, iterations=4); l, n = N.label(m); m = l == 1 + np.argmax(N.sum(m, l, range(1, n + 1))); m = N.binary_closing(np.pad(m, 20), iterations=9)[20:-20, 20:-20]; m = N.binary_fill_holes(N.gaussian_filter(m.astype(float), 2.5) > .5)
P = 26; pad = lambda x, v=0: np.pad(x, ((P, 0), (P, P)), constant_values=v)
g = a[..., :3] @ [.3, .59, .11]; lo, hi = np.percentile(g[m], [2, 98]); g = np.clip((g - lo) / (hi - lo), 0, 1); g = np.clip((g ** .85 - .5) * 1.2 + .53, 0, 1) * 255
m = pad(m); g = pad(g); soft = np.clip(N.gaussian_filter(m.astype(float), 1.2), 0, 1); edge = N.distance_transform_edt(~m); o = np.clip(14 - edge, 0, 1)
ch = [pad(a[..., i]) for i in range(3)] if os.getenv('COLOR') else [g] * 3; gap = pad(a[..., 3] < 40); ch = [np.where(gap, 255, x) for x in ch]; r = [x * soft + 255 * (1 - soft) for x in ch]; ys, xs = np.where(o > 0); out = np.dstack([*r, o * 255]).astype(np.uint8)[ys.min():, xs.min():xs.max() + 1]
Image.fromarray(out).save(sys.argv[2], quality=90); print(sys.argv[2], out.shape)
