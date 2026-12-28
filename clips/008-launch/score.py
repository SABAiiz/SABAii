"""เพลงและเสียงประกอบคลิปเปิดตัว 008 สังเคราะห์เองล้วน ไม่มีลิขสิทธิ์: python3 score.py cues.json out.wav   (120 BPM · บีบแฟลตเมเจอร์)"""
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
CH = [(50, (62, 66, 69, 76)), (47, (62, 66, 69, 74)), (43, (59, 62, 66, 69)), (45, (61, 64, 69, 71))]  # Dadd9 · Bm7 · Gmaj7 · A6
chord = lambda t: CH[int((t + 1e-6) // 2) % 4]
DROP, SPLIT, PULL, END = 3.5, 7, 10, 61
# ช่วงมีกลอง: เว้นหายใจก่อนฉากใหญ่ทุกครั้ง (คลัง 18.5–19 · สมุด 27.5–30.5 · QR 40.5–42 · ก่อนโลโก้ 59.5)
SEC = [(DROP, 9), (10.75, 18.5), (19.25, 27.5), (30.75, 40.5), (42, 50.5), (51, 59.5)]; HITS = (19.25, 30.75, 42, 51)
on = lambda t: any(a <= t < b for a, b in SEC); tense = lambda t: 27.5 <= t < 30.5 or 40.5 <= t < 42 or 59.5 <= t < END
for t in np.arange(0, D - .1, 2):  # คอร์ดนุ่มทั้งเพลง
    r, ns = chord(t); big = t >= 10
    for n in ns: put(duck, t, pad(n, 2.25, 1.2 if big else .8), .12 if big else .1)
    for o in (0, .75, 1.25, 1.5) if big else (0, .75, 1.5):
        if on(t + o): put(duck, t + o, bass(r - 12 + (12 if o == 1.5 and big else 0), .42), .5)
for i, t in enumerate(np.arange(0, END, .25)):  # พลัคไต่
    _, ns = chord(t); k = (0, 2, 1, 3, 2, 3, 1, 2)[i % 8]; g = .1 + .05 * (t > DROP) + .06 * (t > 10.7)
    if 9 <= t < 10.6 or tense(t): g *= .55
    put(wet, t, pluck(ns[k] + 12, .7, .7 + .5 * (t > DROP)), g, .6 * np.sin(i * 2.1))
    if t > 10.7: put(wet, t + .125, pluck(ns[(k + 2) % 4] + 24, .4, .9), .07, -.6 * np.sin(i * 2.1))
for i, t in enumerate(np.arange(0, END, .25)):
    k = i % 8
    if not on(t): continue
    if k % 2 == 0: put(drums, t, KICK, .85)
    if k in (2, 6) and t > 5: put(drums, t, CLAP, .34); put(wet, t, CLAP, .08)
    put(drums, t + .125, HAT, .16, .35)
    if t > 10.7: put(drums, t, HAT, .1, -.35); put(drums, t + (.125 if k % 2 == 0 else 0), OHAT, .06, .2)
for j in range(4): put(drums, SPLIT - .5 + j * .125, CLAP, .1 + .07 * j, -.3 + .2 * j)
put(wet, 8.9, noise(1.15, 500, 9000) * np.linspace(0, 1, int(1.15 * SR)) ** 2.4, .34); put(dry, 9, sweep(180, 720, 1, 1.5) * np.linspace(0, 1, SR) ** 2, .06)
for a, m in ((10.75, 81), (11.25, 78), (11.75, 76), (12.5, 78), (13, 74), (13.75, 76), (14.5, 78), (15, 81), (15.75, 83), (16, 85)): put(wet, a, lead(m, .55), .1, .1)
M1 = ((0, 81), (.5, 78), (.75, 76), (1.5, 74), (2, 78), (2.75, 74), (3.25, 73), (4, 71), (4.75, 74), (5.25, 78), (6, 76), (6.75, 73), (7.25, 76)); M2 = ((0, 78), (.75, 81), (1.25, 86), (2, 85), (2.75, 81), (3.5, 78), (4, 83), (4.75, 81), (5.5, 78), (6, 76), (6.5, 78), (7, 81), (7.5, 85))
for s0, mel in ((32, M1), (42, None), (48, M2), (52, None)):  # ทำนองเข้าเฉพาะบางช่วง ให้ช่วงอื่นได้พัก
    for a, m in mel or (): put(wet, s0 + a, lead(m, .5), .085, .15); put(wet, s0 + a, pluck(m + 12, .5, 1.1), .04, -.3)
for h in HITS:  # ก่อนเข้าท่อน: ลมไล่ขึ้น + รัวแคลป แล้วลงพร้อมกัน
    put(wet, h - 1, noise(1, 500, 9000) * np.linspace(0, 1, SR) ** 2.4, .22); [put(drums, h - .5 + j * .125, CLAP, .08 + .06 * j, -.3 + .2 * j) for j in range(4)]; put(dry, h, np.tanh(1.6 * sweep(110, 38, .7, .4) * env(T(.7), .002, 5)), .4)
put(wet, 59.6, noise(1.4, 400, 10000) * np.linspace(0, 1, int(1.4 * SR)) ** 2.6, .42); put(dry, 59.6, sweep(160, 900, 1.4, 1.6) * np.linspace(0, 1, int(1.4 * SR)) ** 2, .07)
for j in range(12): put(drums, 60 + j * (1 / 12), CLAP, .03 + .016 * j, .3 * (-1) ** j)
for n in (50, 62, 66, 69, 76, 81): put(wet, END, pluck(n, 2, 1.3), .22, (n % 5 - 2) * .2)
# ── เสียงประกอบ ตามคิวจากภาพ
def S(n):
    if n == 'key': return noise(.022, 1800, 7500) * env(T(.022), .0008, 190) + .35 * sweep(420, 260, .022)
    if n == 'word': return fade(noise(.22, 700, 5000) * np.sin(np.pi * np.linspace(0, 1, int(.22 * SR))) ** 2, .02, .05) * .4
    if n == 'pop': return sweep(300, 760, .09, .5) * env(T(.09), .003, 34)
    if n == 'swap': return add(sweep(520, 980, .07, .5) * env(T(.07), .002, 45), .3 * noise(.09, 3000, 9000) * env(T(.09), .002, 50))
    if n == 'tag': return add(np.sin(2 * np.pi * 1174.7 * T(.22)) * env(T(.22), .002, 20), .6 * np.sin(2 * np.pi * 1760 * T(.22)) * env(T(.22), .002, 24))
    if n == 'click': return add(noise(.02, 1500, 9000) * env(T(.02), .0005, 240), .9 * sweep(260, 110, .07) * env(T(.07), .001, 45))
    if n == 'tick': return noise(.018, 1200, 6000) * env(T(.018), .0005, 220)
    if n == 'open': return add(sweep(180, 620, .28, .6) * env(T(.28), .01, 12), .4 * noise(.35, 600, 6000) * env(T(.35), .02, 11))
    if n == 'split': return add(noise(.3, 900, 9000) * env(T(.3), .002, 17), sweep(150, 52, .32, .5) * env(T(.32), .002, 9))
    if n == 'land': return add(sweep(170, 80, .13) * env(T(.13), .001, 26), .3 * noise(.03, 1500, 7000) * env(T(.03), .001, 120))
    if n == 'impact': return add(np.tanh(1.6 * sweep(120, 36, .8, .4) * env(T(.8), .002, 5)), .3 * noise(.5, 300, 7000) * env(T(.5), .002, 11))
    if n == 'pull': return noise(.72, 250, 3500) * np.linspace(.1, 1, int(.72 * SR)) ** 1.6 * .55
    if n in ('whoosh', 'swipe'):
        d = .5 if n == 'whoosh' else .42; e = np.sin(np.pi * np.linspace(0, 1, int(d * SR)) ** .8) ** 2; return noise(d, 350, 6500) * e * .5
    if n == 'pen': return noise(.2, 2500, 9000) * np.sin(np.pi * np.linspace(0, 1, int(.2 * SR))) ** 1.5 * (.7 + .3 * np.sin(2 * np.pi * 31 * T(.2)))
    if n == 'snap': return add(noise(.03, 1500, 11000) * env(T(.03), .0005, 160), np.pad(.8 * noise(.05, 900, 8000) * env(T(.05), .001, 90), (int(.055 * SR), 0)))
    if n == 'bell': return sum(np.pad(np.sin(2 * np.pi * f * T(.9)) * env(T(.9), .002, 6), (int(o * SR), int((.12 - o) * SR))) for f, o in ((1174.7, 0), (1760, .12)))
    if n == 'logo': return add(sweep(90, 45, .7) * env(T(.7), .003, 5), .25 * np.sin(2 * np.pi * 1174.7 * T(1.4)) * env(T(1.4), .004, 3.5))
G = dict(key=.16, word=.22, pop=.24, swap=.22, tag=.13, click=.75, tick=.4, open=.3, split=.42, land=.4, impact=.8, pull=.4, pen=.13, snap=.6, bell=.16, whoosh=.34, swipe=.42, logo=.55)
SFX = '--sfx' in sys.argv  # ไม่เอาเพลง เหลือแต่เสียงประกอบ (เจ้าของสั่ง 26 ธ.ค. 69)
if SFX: dry, wet, duck, drums = new(), new(), new(), new()
for t, n, g, x in d['cues']: put(dry, t, S(n), G[n] * g, x); put(wet, t, S(n), G[n] * g * .22, x)
# ── ผสม: ทุกกระเดื่องกดคอร์ดลง (ปั๊ม)
n = N + PAD; duckg = np.ones(n)
for t in np.arange(0, END, .5):
    if on(t) and not SFX: i = int(t * SR); L = int(.3 * SR); duckg[i:i + L] = np.minimum(duckg[i:i + L], .35 + .65 * np.linspace(0, 1, L) ** 1.4)
mix = dry + drums + duck * duckg + wet * (.4 + .6 * duckg) + .5 * reverb(wet + .35 * duck)
mix = mix[:, :N]; e = int(.5 * SR); mix[:, -e:] *= np.linspace(1, 0, e) ** 1.5; mix = np.tanh(mix / np.abs(mix).max() * 1.7); mix = mix / np.abs(mix).max() * .89
with wave.open(sys.argv[2], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix.T * 32767).astype('<i2').tobytes())
