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
def bark():
    f = lambda: np.tanh(2.2 * sweep(620, 260, .13) * (1 + .6 * np.sin(2 * np.pi * 95 * tt(.13)))) * env(int(.13 * SR), .004, 14) + .35 * noise(.13, 500, 3200) * env(int(.13 * SR), .002, 26)
    return join((0, f()), (.21, .9 * f()))
def howl():  # หมาป่าหอน: ไต่ขึ้น ค้าง แล้วไหลลง
    s = 2.3; t = tt(s); f = np.interp(t, [0, .35, .7, 1.7, s], [260, 520, 610, 590, 330]) * (1 + .012 * np.sin(2 * np.pi * 5.2 * t)); p = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(p) + .32 * np.sin(2 * p) + .1 * np.sin(3 * p)) * np.minimum(1, t * 6) * np.minimum(1, (s - t) * 2); return x + sum(np.pad(x, (int(k * .23 * SR), 0))[:len(x)] * .3 ** k for k in (1, 2))
def crunch(): return join(*[(i * .13 + rng.random() * .03, noise(.09, 900, 8000) * env(int(.09 * SR), .001, 34) * (1 - .1 * i)) for i in range(5)])
def trombone(): return join(*[(i * .34, np.tanh(1.6 * tone(f, .9 if i == 3 else .32, 1.6 if i == 3 else 4, (1, .7, .5, .35, .2), .03))) for i, f in enumerate((233.08, 220, 207.65, 196))])
SFX.update({'bark': (.55, bark), 'howl': (.42, howl), 'crunch': (.6, crunch), 'trombone': (.3, trombone), 'step': (.35, lambda: tone(190, .06, 45, (1, .4))),
  'cricket': (.16, lambda: join(*[(i * .06, tone(4300, .045, 30)) for i in range(5)])),
  'sad': (.16, lambda: join(*[(i * .5, tone(f, 1.1, 2.6, (1, .5, .25), .06)) for i, f in enumerate((587.33, 523.25, 466.16, 440, 392))])), 'beep': (.2, lambda: tone(980, 1.3, .8)), 'snore': (.3, lambda: noise(1.1, 90, 420) * np.sin(np.pi * np.linspace(0, 1, int(1.1 * SR))) ** 2 * (.6 + .4 * np.sign(np.sin(2 * np.pi * 27 * tt(1.1))))),
  'squeak': (.4, lambda: join((0, sweep(900, 1700, .08) * env(int(.08 * SR), .004, 12)), (.1, sweep(1600, 800, .1) * env(int(.1 * SR), .004, 12)))) })
def waa():  # คนด่าผ่านโทรศัพท์แบบการ์ตูน: แว้ ๆ ๆ ฟังไม่เป็นคำ
    o = []; t0 = 0
    for i, (s, f) in enumerate(((.2, 330), (.34, 420), (.12, 0), (.15, 380), (.15, 350), (.15, 400), (.17, 440), (.16, 410), (.5, 520))):
        if f:
            t = tt(s); p = 2 * np.pi * np.cumsum(f * (1 + .18 * np.sin(np.pi * t / s)) * (1 + .02 * np.sin(2 * np.pi * 7 * t))) / SR; m = .25 + .75 * np.sin(np.pi * t / s)  # ปากเปิดปิด = เสียงแหลมเข้าออก
            o.append((t0, np.tanh(1.5 * sum(np.sin(k * p) * (1 if k == 1 else m ** (k / 2)) / k ** .7 for k in range(1, 8))) * np.minimum(1, t * 60) * np.minimum(1, (s - t) * 40)))
        t0 += s + .02
    return join(*o)
SFX['waa'] = (.34, waa)
SFX.update({'dingdong': (.4, lambda: join((0, tone(659.25, 1.1, 3.2, (1, .25, .08))), (.42, tone(523.25, 1.5, 2.6, (1, .25, .08))))),  # ประกาศบนเครื่องบิน
  'sizzle': (.3, lambda: noise(1.6, 2600, 12000) * np.minimum(1, tt(1.6) * 9) * np.exp(-1.5 * tt(1.6)) * (.7 + .3 * rng.random(int(1.6 * SR)))), 'knock': (.7, lambda: join(*[(i * .17, sweep(210, 90, .1) * env(int(.1 * SR), .001, 34)) for i in range(3)])),
  'boing': (.45, lambda: np.sin(2 * np.pi * np.cumsum(210 + 150 * np.sin(2 * np.pi * 9 * tt(.9)) * np.exp(-2.5 * tt(.9))) / SR) * env(int(.9 * SR), .003, 4)), 'cash': (.4, lambda: join((0, tone(1568, .3, 10, (1, .4))), (.09, tone(2093, .6, 6, (1, .4)))))})
def finger():  # นิ้วถูกระจกเปียก
    n = int(.17 * SR); e = np.sin(np.pi * np.arange(n) / n) ** .8; f = 620 + rng.random() * 380
    return e * (.55 * noise(.17, 1400, 5200)[:n] + .3 * sweep(f, f * (1.25 if rng.random() > .5 else .8), .17)[:n])
def wipe(): return join(*[(i * .115, noise(.13, 500 + 250 * (i % 2), 3600) * np.sin(np.pi * np.arange(int(.13 * SR)) / int(.13 * SR))) for i in range(10)])
SFX.update({'finger': (.17, finger), 'wipe': (.36, wipe), 'drip': (.42, lambda: join((0, sweep(700, 1750, .06) * env(int(.06 * SR), .002, 26)), (.13, .3 * sweep(800, 1700, .05) * env(int(.05 * SR), .002, 30)))),
  'steam': (.3, lambda: noise(1.1, 1500, 9000) * np.sin(np.pi * tt(1.1) / 1.1) ** 2), 'shutter': (.7, lambda: join((0, noise(.03, 900, 9000) * env(int(.03 * SR), .001, 60)), (.09, noise(.05, 600, 7000) * env(int(.05 * SR), .001, 50)))),
  'chime': (.22, lambda: join(*[(i * .09, tone(f, 1.6, 3, (1, .2, .06))) for i, f in enumerate((880, 1318.5, 1760))]))})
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
    if kind == 'm-silly':  # ดีดกวน ๆ ย่อง ๆ (พิซซิคาโต + ทูบา)
        me = (0, None, 3, None, 7, 6, 3, None, 5, None, 8, None, 7, 3, 2, None); ba = (0, 7, 0, 7, 5, 0, 7, 7)
        for i in range(n):
            x = i * .25; m = me[i % 16]
            if m is not None: P.append((x, .2 * tone(392 * 2 ** (m / 12), .22, 17, (1, .5, .22, .1))))
            if i % 2 == 0: P.append((x, .38 * tone(65.41 * 2 ** (ba[i // 2 % 8] / 12), .3, 9, (1, .6, .35, .2), .012)))
            if i % 4 == 2: P += [(x, .13 * clap()), (x, .1 * hat())]
    if kind == 'm-cabin':  # ในเครื่องบิน: เสียงลมเครื่องยนต์กับแพดนุ่ม ๆ
        t = tt(L); r = noise(min(L, 8), 60, 420); r = np.tile(r, int(np.ceil(L / 8)) + 1)[:len(t)]; P.append((0, .1 * r * np.minimum(1, t * 2)))
        for i in range(int(L / 2) + 1):
            c = ((261.63, 329.63, 392, 493.88), (220, 261.63, 329.63, 392), (174.61, 220, 261.63, 329.63), (196, 246.94, 293.66, 349.23))[i % 4]; P += [(i * 2 + j * .5, .07 * tone(f, 1.6, 2, (1, .3, .1), .02)) for j, f in enumerate(c)]
    if kind == 'm-cook':  # รายการอาหาร: กีตาร์สับ ๆ กลองแห้ง
        ch = [(293.66, 369.99, 440), (246.94, 293.66, 369.99), (196, 246.94, 293.66), (220, 277.18, 329.63)]; ba = (73.42, 61.74, 49, 55)
        for i in range(n):
            x = i * .25; c = i // 4 % 4; k = i % 4; P += [(x + j * .125, .05 * hat()) for j in (0, 1)]
            if k in (0, 2): P.append((x, .34 * tone(ba[c] * (1.5 if k else 1), .32, 8, (1, .5, .2), .008)))
            if k in (1, 3): P += [(x, .075 * tone(f, .16, 20, (1, .5, .25))) for f in ch[c]] + [(x, .14 * clap())]
            if i % 8 in (2, 5, 7): P.append((x + .125, .07 * tone(ch[c][i % 3] * 2, .25, 11, (1, .4, .2))))
    if kind == 'm-doc':  # สารคดี: เครื่องสายช้า ๆ กับกลองไกล ๆ
        ch = [(110, 164.81, 220, 261.63), (87.31, 174.61, 220, 261.63), (130.81, 196, 261.63, 329.63), (98, 146.83, 196, 246.94)]; bar = 2.5
        for i in range(int(L / bar) + 1):
            t = tt(bar + .6); e = np.minimum(1, t / .5) * np.minimum(1, (bar + .6 - t) / .6)
            P.append((i * bar, .06 * e * sum(np.sin(2 * np.pi * f * t + .5 * np.sin(2 * np.pi * 5 * t + f)) + .3 * np.sin(4 * np.pi * f * t) for f in ch[i % 4]))); P.append((i * bar, .3 * sweep(80, 45, .5) * env(int(.5 * SR), .004, 7)))
            P += [(i * bar + j * .625, .07 * tone(ch[i % 4][(j + 1) % 4] * 2, .8, 4, (1, .3, .1))) for j in range(4)]
    if kind == 'm-steam':  # เปียโนนุ่ม ๆ ในห้องน้ำ มีเสียงก้อง
        ch = [(174.61, 261.63, 329.63, 440), (164.81, 246.94, 329.63, 392), (146.83, 220, 349.23, 440), (196, 246.94, 293.66, 440)]
        for i in range(int(L / 3) + 1):
            c = ch[i % 4]; P.append((i * 3, .2 * tone(c[0] / 2, 3, 1.1, (1, .3), .03)))
            for j, k in enumerate((0, 2, 1, 3, 2, 1)):
                for e, v in ((0, 1), (.31, .35), (.62, .16)): P.append((i * 3 + j * .5 + e, .13 * v * tone(c[k], 1.8, 2.6, (1, .28, .08), .008)))
    x = join(*P)[:int(L * SR)]; f = int(.03 * SR); x[-f:] *= np.linspace(1, 0, f); return x
for c in d['cues']:
    if c[0] >= d['duration']: continue  # คิวที่เลยจบคลิป
    if c[1].startswith('m-'): put(c[0], music(c[1], c[0], c[2]))
    else: g, fn = SFX[c[1]]; put(c[0], fn(), g)
x = np.tanh(mixb[:N] * .8); f = int(.12 * SR); x[-f:] *= np.linspace(1, 0, f)
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.repeat((x * 32000).astype('<i2'), 2).tobytes()); w.close()
