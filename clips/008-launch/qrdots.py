"""อ่านจุดของ QR จริงจากภาพจอ → build/qr-dots.json (รันหลัง assets.sh)"""
import json, os, numpy as np
from PIL import Image
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build/'); im = np.asarray(Image.open(B + 'app/qr-card.jpg').convert('L')).astype(int)
x0, y0, n, m, D = 103, 321, 41, 700 / 41, []
for r in range(n):
    for c in range(n):
        if (r < 8 and c < 8) or (r < 8 and c > 32) or (r > 32 and c < 8): continue  # มุมสามจุดวาดแยก
        x, y = x0 + (c + .5) * m, y0 + (r + .5) * m
        if 350 < x < 560 and 569 < y < 772: continue  # ไอคอนห้องตรงกลาง
        if im[int(y) - 2:int(y) + 3, int(x) - 2:int(x) + 3].mean() < 110: D.append([c, r])
json.dump(D, open(B + 'qr-dots.json', 'w')); print(len(D), 'จุด')
