"""เสียงทั้งคลิป สังเคราะห์เองล้วน (ไม่มีลิขสิทธิ์): python3 audio.py cues.json out.wav
cues = [เวลา, ชื่อเสียง] หรือ [เริ่ม, 'm-ชื่อเพลง', จบ] · 120 BPM"""
import json, sys, wave
import numpy as np
SR = 44100; rng = np.random.default_rng(7)
d = json.load(open(sys.argv[1])); N = int(d['duration'] * SR); mixb = np.zeros(N + SR * 4)
tt = lambda s: np.arange(int(s * SR)) / SR
def env(n, a=.003, k=8): t = np.arange(n) / SR; return np.minimum(t / a, 1) * np.exp(-k * t)
def tone(f, s, k=8, h=(1,), a=.003): t = tt(s); return sum(v * np.sin(2 * np.pi * f * (i + 1) * t) for i, v in enumerate(h)) * env(len(t), a, k)
def noise(s, lo, hi):
    n = int(s * SR); X = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); X[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(X, n); return x / (np.abs(x).max() + 1e-9)
def sweep(f0, f1, s): t = tt(s); f = f0 * (f1 / f0) ** (t / s); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def join(*ps):  # (เวลาเริ่ม, เสียง)
    o = np.zeros(max(int(a * SR) + len(x) for a, x in ps))
    for a, x in ps: i = int(a * SR); o[i:i + len(x)] += x
    return o
kick = lambda: sweep(150, 42, .28) * env(int(.28 * SR), .001, 13)
clap = lambda: noise(.18, 900, 7000) * env(int(.18 * SR), .001, 26)
hat = lambda: noise(.05, 7000, 16000) * env(int(.05 * SR), .001, 70)
def boom(): return np.tanh(2.4 * join((0, sweep(95, 30, 1.5) * env(int(1.5 * SR), .002, 2.6)), (0, .5 * noise(.25, 60, 900) * env(int(.25 * SR), .001, 18))))
def rewind():
    s = .75; t = tt(s); wob = np.sin(2 * np.pi * np.cumsum(500 + 1500 * t / s + 350 * np.sign(np.sin(2 * np.pi * 17 * t))) / SR)
    return (.35 * wob + .5 * noise(s, 1500, 9000) * (.6 + .4 * np.sin(2 * np.pi * 22 * t))) * np.minimum(1, (s - t) * 12)
def bell(): t = tt(1.15); return sum(np.sin(2 * np.pi * f * t) * v for f, v in ((1180, 1), (2360, .5), (3150, .4))) * (np.sin(2 * np.pi * 15 * t) > -.3) * np.minimum(1, (1.15 - t) * 5) * .5
def whoosh(): n = int(.35 * SR); return noise(.35, 500, 5000) * np.sin(np.pi * np.arange(n) / n) ** 2
def scratch(): n = int(.24 * SR); return noise(.24, 1200, 5200) * np.abs(np.sin(np.linspace(0, 3 * np.pi, n))) ** .6
SFX = { 'msg': (.55, lambda: join((0, tone(880, .25, 16, (1, .3))), (.07, tone(1318, .4, 11, (1, .25))))), 'send': (.5, lambda: sweep(420, 980, .12) * env(int(.12 * SR), .004, 12)),
  'boom': (1.0, boom), 'rewind': (.4, rewind), 'bell': (.42, bell), 'whoosh': (.4, whoosh), 'scratch': (.6, scratch), 'tap': (.7, lambda: tone(300, .08, 50, (1, .5))),
  'slam': (.85, lambda: np.tanh(1.8 * join((0, sweep(190, 48, .35) * env(int(.35 * SR), .001, 10)), (0, .6 * noise(.12, 500, 6000) * env(int(.12 * SR), .001, 30))))),
  'key': (.2, lambda: noise(.03, 1500 + rng.integers(900), 6500) * env(int(.03 * SR), .001, 110)), 'ding1': (.5, lambda: tone(1046.5, .7, 6, (1, .3, .1))), 'ding2': (.5, lambda: tone(1318.5, .7, 6, (1, .3, .1))), 'ding3': (.5, lambda: tone(1568, .9, 5, (1, .3, .1))),
  'win': (.4, lambda: join(*[(i * .06, tone(f, .7, 5, (1, .3))) for i, f in enumerate((783.99, 1046.5, 1318.5, 1568))])) }
SFX.update({
  'hit': (.6, lambda: np.tanh(1.6 * join((0, sweep(170, 50, .22) * env(int(.22 * SR), .001, 15)), (0, .45 * noise(.07, 1500, 9000) * env(int(.07 * SR), .001, 50))))),
  'tick': (.22, lambda: tone(2100, .04, 90)), 'pop': (.5, lambda: sweep(380, 900, .07) * env(int(.07 * SR), .002, 20)),
  'glitch': (.38, lambda: join(*[(i * .035, noise(.03, 400 + 900 * (i * 5 % 7), 9000) * (.5 + .5 * (i % 2))) for i in range(8)])),
  'riser': (.35, lambda: noise(1.0, 800, 9000) * np.linspace(0, 1, SR) ** 2.5) })
SFX.update({  # โทรศัพท์: tuut = เสียงรอสาย · ringing = มือถือดังพร้อมสั่น
  'tuut': (.3, lambda: np.sin(2 * np.pi * 425 * tt(.75)) * np.minimum(1, np.minimum(tt(.75), .75 - tt(.75)) * 60)),
  'ringing': (.42, lambda: join((0, .5 * noise(.5, 60, 260)), *[(i * .09, tone((1318.5, 1568, 2093)[i % 3], .16, 14, (1, .4, .2))) for i in range(6)])) })
def crackle(): o = np.zeros(int(1.4 * SR)); [o.__iadd__(join((0, np.zeros(len(o))), (rng.uniform(.08, 1.2), rng.uniform(.1, .5) * noise(.02, 2500, 12000) * env(int(.02 * SR), .001, 160)))[:len(o)]) for _ in range(45)]; return o * np.linspace(1, .2, len(o))
SFX.update({  # ปีใหม่: พลุ · พลุไกล ๆ นอกห้อง · หัวใจเต้น · นับถอยหลัง · แตรมอบเหรียญ (010)
  'firework': (.75, lambda: join((0, .9 * sweep(80, 34, .7) * env(int(.7 * SR), .002, 6)), (0, .6 * noise(.5, 80, 1800) * env(int(.5 * SR), .001, 9)), (.1, crackle()))),
  'far': (.3, lambda: join(*[(x, g * noise(.6, 40, 260) * env(int(.6 * SR), .004, 8)) for x, g in ((0, .8), (.35, .5), (.8, 1))])),
  'heart': (.95, lambda: join((0, sweep(75, 42, .16) * env(int(.16 * SR), .004, 20)), (.17, .7 * sweep(66, 38, .16) * env(int(.16 * SR), .004, 20)))),
  'count': (.5, lambda: join((0, tone(880, .16, 18, (1, .4, .2))), (0, .8 * sweep(150, 50, .2) * env(int(.2 * SR), .001, 16)))),
  'fanfare': (.32, lambda: join(*[(a, tone(f, s, 3, (1, .7, .55, .4, .25, .15), .012)) for a, f, s in ((0, 523.25, .2), (.14, 523.25, .2), (.28, 523.25, .2), (.42, 783.99, 1.1), (.42, 659.25, 1.1), (.42, 523.25, 1.1))])) })
def put(t, x, g=1.0):
    i = int(t * SR); x = x[:max(0, len(mixb) - i)]; mixb[i:i + len(x)] += g * x
def music(kind, a, b):
    b = min(b, d['duration']); L = b - a; n = int(np.ceil(L / .25)); P = []
    if kind == 'm-night':
        t = tt(L); P.append((0, .16 * (np.sin(2 * np.pi * 55 * t) + .6 * np.sin(2 * np.pi * 58.3 * t)) * np.minimum(1, t * 3)))
        P += [(i * .5, .22 * tone(1900 if i % 2 else 2300, .03, 120)) for i in range(int(L / .5) + 1)]
    if kind == 'm-class':
        for i in range(n): P += [(i * .25, .1 * hat() * (1 + i / n))] + ([(i * .25, .5 * kick())] if i % 2 == 0 else []) + [(i * .25, .2 * tone(55 * 2 ** ((i // 4) / 12), .22, 9, (1, .6, .4, .3)))]
        P.append((max(0, L - 2), .14 * sweep(200, 1600, 2) * np.linspace(0, 1, 2 * SR) ** 2))
    if kind == 'm-app':
        ch = [(261.6, 329.6, 392, 493.9), (220, 261.6, 329.6, 392), (174.6, 220, 261.6, 329.6), (196, 246.9, 293.7, 349.2)]; ba = (65.4, 55, 43.65, 49)
        for i in range(n):
            c = i // 4 % 4; x = i * .25
            if i % 2 == 0: P.append((x, .62 * kick()))
            if i % 4 == 2: P.append((x, .3 * clap()))
            P += [(x + .125, .1 * hat())]
            if i % 4 in (0, 3): P.append((x, .3 * tone(ba[c], .4, 5, (1, .5, .25))))
            if i % 4 in (0, 1, 3): P += [(x, .055 * tone(f, .45, 6, (1, .45, .25, .1))) for f in ch[c]]
            P.append((x + .0, .06 * tone(ch[c][(i * 3) % 4] * 2, .3, 10, (1, .2))))
    if kind == 'm-drive':  # 808 หนัก แฮตรัว · ใต้เสียงเล่าเรื่อง
        for i in range(n):
            x = i * .25; k = i % 8
            if k in (0, 3, 6): P += [(x, .6 * kick()), (x, .42 * np.tanh(2 * tone((49, 49, 58.27, 43.65)[i // 8 % 4], .6, 3.5, (1, .4, .2))))]
            if k == 4: P.append((x, .36 * clap()))
            P += [(x + j * .125, .1 * hat()) for j in range(2)] + ([(x + j * .0625, .07 * hat()) for j in range(4)] if k == 7 else [])
            P.append((x, .07 * tone((392, 466.16, 587.33, 466.16, 392, 349.23, 466.16, 293.66)[k], .28, 9, (1, .5, .3, .2))))
    if kind == 'm-air':  # โล่ง เหลือแพดกับติ๊กเบา ๆ
        t = tt(L); P.append((0, .05 * sum(np.sin(2 * np.pi * f * t + np.sin(t * 3 + f)) for f in (98, 196, 233.08, 293.66)) * np.minimum(1, t * 2)))
        P += [(i * .5, .12 * tone(1900, .03, 120)) for i in range(int(L / .5) + 1)]
    if kind == 'm-lift':  # เมเจอร์ สว่าง
        ch = [(233.08, 293.66, 349.23, 440), (261.63, 329.63, 392, 466.16), (220, 261.63, 349.23, 440), (293.66, 349.23, 440, 523.25)]; ba = (58.27, 65.41, 43.65, 73.42)
        for i in range(n):
            c = i // 8 % 4; x = i * .25; k = i % 8
            if k in (0, 3, 6): P += [(x, .6 * kick()), (x, .36 * tone(ba[c], .5, 4, (1, .5, .2)))]
            if k == 4: P.append((x, .34 * clap()))
            P += [(x + j * .125, .09 * hat()) for j in range(2)]
            if k in (0, 3, 6): P += [(x, .06 * tone(f, .6, 5, (1, .5, .3, .1))) for f in ch[c]]
            P.append((x, .05 * tone(ch[c][i * 3 % 4] * 2, .3, 9, (1, .3))))
    x = join(*P)[:int(L * SR)]; f = int(.03 * SR); x[-f:] *= np.linspace(1, 0, f); return x
for c in d['cues']:
    if c[0] >= d['duration']: continue  # คิวที่เลยจบคลิป
    if c[1].startswith('m-'): put(c[0], music(c[1], c[0], c[2]))
    else: g, fn = SFX[c[1]]; put(c[0], fn(), g)
x = np.tanh(mixb[:N] * .8); f = int(.12 * SR); x[-f:] *= np.linspace(1, 0, f)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.repeat((x * 32000).astype('<i2'), 2).tobytes()); w.close()
