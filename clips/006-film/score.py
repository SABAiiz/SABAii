"""เพลงและเสียงประกอบหนังเปิดตัว สังเคราะห์เองล้วน ไม่มีลิขสิทธิ์: python3 score.py cues.json out.wav   (120 BPM · บีบแฟลตเมเจอร์)"""
import json, sys, wave
import numpy as np
SR = 48000; rng = np.random.default_rng(6); d = json.load(open(sys.argv[1])); D = d['duration']; N = int(D * SR); PAD = SR * 5
new = lambda: np.zeros((2, N + PAD))
T = lambda s: np.arange(int(s * SR)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def env(t, a, k): return np.minimum(t / a, 1) * np.exp(-k * t)
def put(bus, t, x, g=1., pan=0.):
    i = int(t * SR); x = np.atleast_2d(x)[:, :max(0, bus.shape[1] - i)]
    if i < 0: return
    bus[0, i:i + x.shape[1]] += g * np.cos((pan + 1) * np.pi / 4) * 1.414 * x[0]; bus[1, i:i + x.shape[1]] += g * np.sin((pan + 1) * np.pi / 4) * 1.414 * x[-1]
def noise(s, lo, hi):
    n = int(s * SR); X = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); X *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    x = np.fft.irfft(X, n); return x / (np.abs(x).max() + 1e-9)
def sweep(a, b, s, p=1): t = T(s); return np.sin(2 * np.pi * np.cumsum(a * (b / a) ** ((t / s) ** p)) / SR)
def fade(x, a=.005, b=.03): n = x.shape[-1]; r = np.ones(n); i, j = int(a * SR), int(b * SR); r[:i] = np.linspace(0, 1, i); r[-j:] *= np.linspace(1, 0, j); return x * r
def reverb(x, s=2.6, dark=5000):
    n = int(s * SR); t = np.arange(n) / SR; out = np.zeros_like(x)
    for c in range(2):
        ir = noise(s, 180, dark) * np.exp(-t * 6.2 / s); ir[:int(.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum()); L = x.shape[1] + n
        out[c] = np.fft.irfft(np.fft.rfft(x[c], L) * np.fft.rfft(ir, L), L)[:x.shape[1]]
    return out
# ── เครื่องดนตรี
KICK = np.tanh(1.7 * sweep(170, 45, .34, .45) * env(T(.34), .001, 9)) ; CLAP = .5 * sum(np.roll(np.pad(noise(.2, 900, 8000) * env(T(.2), .001, 24), (0, 1440)), int(o * SR)) for o in (0, .011, .023))
HAT = noise(.06, 8000, 17000) * env(T(.06), .001, 65); OHAT = noise(.25, 7000, 16000) * env(T(.25), .001, 16)
def add(a, b): n = max(len(a), len(b)); return np.pad(a, (0, n - len(a))) + np.pad(b, (0, n - len(b)))
def pluck(m, s=.9, br=1.):
    t = T(s); f = hz(m); return fade(sum(np.sin(2 * np.pi * f * h * t * (1 + .0004 * h)) / h * np.exp(-t * (3.2 + 2.6 * h / br)) for h in range(1, 9)) * np.minimum(t / .003, 1))
def pad(m, s, br=1.):
    t = T(s); o = np.zeros((2, len(t)))
    for v, (dt, p) in enumerate(((-.09, 0), (.07, 1), (-.03, 1), (.1, 0), (0, .5))):
        x = sum(np.sin(2 * np.pi * hz(m + dt) * h * t + rng.random() * 6.28) / h ** (1.5 / br) for h in range(1, 8)); o[0] += x * (1 - p * .8); o[1] += x * (.2 + p * .8)
    return o * np.minimum(1, t / .12) * np.minimum(1, (s - t) / .25) / 5
def bass(m, s): t = T(s); return fade(np.tanh(1.5 * (np.sin(2 * np.pi * hz(m) * t) + .45 * np.sin(4 * np.pi * hz(m) * t) + .2 * np.sin(6 * np.pi * hz(m) * t) * np.exp(-6 * t))) * env(t, .006, 2.2))
def lead(m, s):
    t = T(s); f = hz(m) * (1 + .004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / .3)); ph = 2 * np.pi * np.cumsum(f) / SR; return fade((np.sin(ph) + .35 * np.sin(2 * ph) + .22 * np.sin(3 * ph) + .08 * np.sin(5 * ph)) * env(t, .012, 1.6), .01, .08)
dry, wet, duck, drums = new(), new(), new(), new()
CH = [(58, (58, 62, 65, 72)), (57, (57, 60, 65, 72)), (55, (58, 62, 65, 69)), (51, (55, 58, 62, 67))]  # B♭ · F/A · Gm9 · E♭maj7
chord = lambda t: CH[int((t - 8 + 1e-6) // 2) % 4]
# ── 0–8 ความรีบ: เข็มนาฬิกา · เบสเร่ง · หยุดเงียบ
for i in range(4): put(drums, i * .5, noise(.03, 2500, 7000) * env(T(.03), .001, 130), .3, -.4 if i % 2 else .4)
put(dry, 0, fade(np.sin(2 * np.pi * hz(31) * T(2)) + .5 * np.sin(2 * np.pi * hz(43) * T(2)), .6, .05), .1)
t = 2.
while t < 6.5:
    p = (t - 2) / 4.5; st = .25 if t < 4 else .125; m = 31 + (3 if t >= 4 else 0) + (2 if t >= 5.5 else 0)
    put(dry, t, bass(m, .3), .34 + .1 * p); put(wet, t, pluck(m + 36 + (0, 3, 7, 10)[int(t * 8) % 4], .3, .6 + p), .16 + .14 * p, np.sin(t * 9) * .7)
    if (t * 2) % 1 < .01: put(drums, t, KICK, .8)
    put(drums, t, HAT, .1 + .22 * p, .3); t += st
put(wet, 3.5, noise(3, 400, 9000) * np.linspace(0, 1, 3 * SR) ** 2.6, .4); put(dry, 2.5, sweep(110, 880, 4, 1.6) * np.linspace(0, 1, 4 * SR) ** 2, .1)
for q in (6.9, 7.25): put(dry, q, sweep(70, 40, .3) * env(T(.3), .004, 11), .5)
# ── 8–50 หลังเจอแอป
for t in np.arange(8, 46.99, 2):
    r, ns = chord(t); full = 21 <= t < 39 or t >= 42
    for n in ns: put(duck, t, pad(n, 2.2, 1.25 if t >= 42 else 1.05 if full else .9), .13 if full else .15)
    if t < 11 or 39 <= t < 42: put(dry, t, bass(r - 24, 1.9), .4); continue
    for o in (0, .75, 1.25, 1.5) if full else (0, .75, 1.5): put(duck, t + o, bass(r - 24 + (12 if o == 1.5 and full else 0), .5), .5)
for i, t in enumerate(np.arange(8.5, 47, .25)):  # อาร์เพจจิโอ
    _, ns = chord(t); full = 21 <= t < 39 or t >= 42; k = (0, 2, 1, 3, 2, 0, 3, 1)[i % 8]
    put(wet, t, pluck(ns[k] + 12, .8, 1.3 if full else .8), .2 if full else .14, .6 * np.sin(i * 2.1))
    if full: put(wet, t + .125, pluck(ns[(k + 2) % 4] + 24, .4, .8), .07, -.6 * np.sin(i * 2.1))
for i, t in enumerate(np.arange(11, 46.99, .25)):
    full = 21 <= t < 39 or t >= 42; k = i % 8
    if 39 <= t < 42:
        if k == 4: put(drums, t, CLAP, .3)
        continue
    if (k % 2 == 0) if full else k in (0, 5): put(drums, t, KICK, .95)
    if t >= 13 and k in (2, 6) if full else t >= 13 and k == 4: put(drums, t, CLAP, .42); put(wet, t, CLAP, .1)
    put(drums, t + .125, HAT, .2, .35)
    if full: put(drums, t, HAT, .11, -.35); put(drums, t + (.125 if k % 2 == 0 else 0), OHAT, .07, .2)
for a in (20.5, 32.5, 41.5):  # กลองส่ง
    for j in range(4): put(drums, a + j * .125, CLAP, .16 + .08 * j, -.3 + .2 * j)
MEL = [(0, 77, .75), (.75, 74, .25), (1, 72, .5), (1.5, 74, .5), (2, 72, 1), (3, 69, .5), (3.5, 65, .5), (4, 74, .75), (4.75, 72, .25), (5, 70, .5), (5.5, 72, .5), (6, 70, 1), (7, 67, .5), (7.5, 70, .5)]
for a, b, g in ((24, 32.4, .1), (32, 39, .15), (40, 47, .19)):  # ทำนอง
    for o, m, s in MEL:
        if a + o < b and not 39 <= a + o < 42: put(wet, a + o, lead(m, s + .35), g, .12); put(wet, a + o + .375, lead(m, s + .2), g * .3, -.6)
# ── 47–55 เบาลง แล้วปิดด้วยคอร์ดหลัก
for t, ns in ((47, (51, 58, 62, 67)), (48.25, (53, 57, 60, 67)), (49.25, (53, 58, 60, 65))):
    for j, n in enumerate(ns): put(wet, t + j * .04, pluck(n + 12, 2.2, .7), .26, -.4 + .25 * j)
for n in (46, 53, 58, 62, 65, 72): put(wet, 50.5, pad(n, 4.4, 1.1), .14)
put(dry, 50.5, bass(34, 3.6), .5)
for j, n in enumerate((70, 74, 77, 82, 86)): put(wet, 50.5 + j * .125, pluck(n, 2.6, 1), .24, -.6 + .3 * j)
# ── เสียงประกอบภาพ
def key(): return add(noise(.045, 1400 + rng.integers(900), 7000) * env(T(.045), .001, 95), .5 * sweep(240, 150, .03) * env(T(.03), .001, 90))
def whip(): t = T(.42); return noise(.42, 500, 6500) * np.sin(np.pi * (t / .42) ** .6) ** 3
def boom(s=1.5, k=2.6): return np.tanh(2.1 * sweep(105, 32, s, .5) * env(T(s), .002, k))
FX = {'key': (.34, 0, key), 'whip': (.5, .3, whip), 'tap': (.5, .1, lambda: sweep(520, 260, .07) * env(T(.07), .001, 45)), 'pop': (.42, .3, lambda: sweep(360, 940, .09) * env(T(.09), .002, 20)),
  'impact': (.5, .3, lambda: add(boom(.9, 4.5), .35 * noise(.2, 400, 7000) * env(T(.2), .001, 22))),
  'stop': (.75, .8, lambda: boom(1.2, 3.4)), 'drop': (.85, .5, lambda: add(boom(2.2, 1.9), .4 * noise(1.5, 3000, 15000) * env(T(1.5), .001, 3.2))),
  'suck': (.5, .3, lambda: noise(.5, 500, 9000) * (T(.5) / .5) ** 3), 'riser': (.4, .3, lambda: noise(.95, 700, 10000) * (T(.95) / .95) ** 2.6), 'swell': (.16, .4, lambda: noise(1.4, 3000, 13000) * np.sin(np.pi * T(1.4) / 1.4) ** 2),
  'lock': (.6, .5, lambda: noise(.06, 1200, 9000) * env(T(.06), .001, 60) + sweep(900, 420, .06) * env(T(.06), .001, 40)), 'shutter': (.6, .2, lambda: np.concatenate([noise(.035, 2000, 9000) * env(T(.035), .001, 90), np.zeros(int(.05 * SR)), noise(.05, 1200, 7000) * env(T(.05), .001, 70)])),
  **{f'ding{i + 1}': (.3, .7, lambda m=m: pluck(m, 1.2, 1.6)) for i, m in enumerate((82, 86, 89))}}
for t, n, g in d['cues']: a, w, f = FX[n]; x = f(); put(dry, t, x, a * g); put(wet, t, x, a * g * w)
# ── มิกซ์: เสียงพื้นหลบกลองทุกจังหวะ
tt = np.arange(N + PAD) / SR; sc = np.where((tt >= 21) & (tt < 39) | (tt >= 42) & (tt < 47), 1 - .62 * np.exp(-((tt % .5) / .5) * 5), 1); duck *= sc
rv = reverb(wet + duck * .22 + drums * .03) * np.where((tt >= 21) & (tt < 47), .75 + .25 * sc, 1)
mix = dry + duck + drums + wet * .8 + rv * .42
f = np.fft.rfftfreq(mix.shape[1], 1 / SR); mix = np.fft.irfft(np.fft.rfft(mix) * (1 / (1 + (28 / np.maximum(f, .1)) ** 4)), mix.shape[1])[:, :N]
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * .85); e = int(.8 * SR); mix[:, -e:] *= np.linspace(1, 0, e) ** 1.5
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix.T * 31000).astype('<i2').tobytes()); w.close()
