// 0.99.103 ตัดเสียงจากไมค์เป็นท่อน ๆ ตามจังหวะพูด (คำนวณล้วน ไม่แตะเบราว์เซอร์ → tests/voice-seg.test.mjs)
//   ความดังที่นับว่า "มีคนพูด" ปรับตามเสียงรอบข้างเอง: ห้องเงียบ = เสียงเบา ๆ ก็จับ · ห้องดัง = ต้องดังกว่าพื้นหลัง
export const RATE = 16000;
const LOW = .0032;          // เบากว่านี้ = ไม่ใช่เสียงพูดแน่
const PRE = .35, HANG = .75; // เก็บก่อนเริ่มพูด (พยางค์แรกไม่ขาด) · เงียบเท่านี้ = จบท่อน
const MIN = .18, SOFT = 9, MAX = 15; // สั้นกว่านี้ = เสียงกระแทก · เกิน SOFT = ตัดที่ช่วงเบา · ห้ามเกิน MAX

export const rms = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return a.length ? Math.sqrt(s / a.length) : 0; };
/** ความดัง → 0..1 สำหรับแท่งเสียง (หูคนได้ยินเป็นสเกลเดซิเบล) */
export const loudness = r => Math.max(0, Math.min(1, (20 * Math.log10(r + 1e-7) + 56) / 40));

/** ลดความถี่เป็น 16 kHz แบบเฉลี่ย · จำเศษข้ามก้อน เสียงจึงต่อกันสนิท */
export function downsampler(from, to = RATE) {
  const step = from / to; let pos = 0, sum = 0, n = 0;
  return input => {
    if (step <= 1) return Float32Array.from(input);
    const out = [];
    for (let i = 0; i < input.length; i++) { sum += input[i]; n++; pos++; if (pos >= step) { out.push(sum / n); pos -= step; sum = n = 0; } }
    return Float32Array.from(out);
  };
}

/** push(ก้อนเสียง 16 kHz) → { voiced, level } · onSegment(เสียงหนึ่งท่อน) · flush() = ปล่อยที่ค้างอยู่ */
export function segmenter({ onSegment, rate = RATE }) {
  let talking = false, buf = [], voiced = 0, hush = 0, hot = 0, sent = 0, top = 0;
  const past = []; // ความดัง 3 วิล่าสุด → ค่าเบาสุด = เสียงรอบข้าง
  const sec = a => a.length / rate, total = () => buf.reduce((s, c) => s + sec(c.a), 0);
  const emit = list => { const n = list.reduce((s, c) => s + c.a.length, 0), all = new Float32Array(n); let at = 0; for (const c of list) { all.set(c.a, at); at += c.a.length; } sent++; onSegment(all); };
  const keep = s => { let t = total(); while (buf.length > 1 && t - sec(buf[0].a) >= s) t -= sec(buf.shift().a); };
  return {
    push(a) {
      const r = rms(a), d = sec(a); top = Math.max(top, r);
      past.push({ r, d }); let span = past.reduce((s, p) => s + p.d, 0); while (span - past[0].d > 3) span -= past.shift().d;
      const floor = span < 1 ? LOW / 2 : Math.min(...past.map(p => p.r)), on = Math.max(LOW, floor * 1.8);
      buf.push({ a, r });
      if (!talking) {
        hot = r > on ? hot + d : 0;
        if (hot >= .06) { talking = true; voiced = hot; hush = 0; }
        else keep(sent || top < LOW / 3 ? PRE : MAX); // ยังไม่เคยจับได้เลย = เก็บไว้ก่อน เผื่อเสียงเบากว่าเกณฑ์ (flush ส่งให้)
        if (talking) { let t = 0, i = buf.length; while (i > 0 && t < PRE + hot) t += sec(buf[--i].a); buf = buf.slice(i); }
      } else {
        if (r > on * .6) { voiced += d; hush = 0; } else hush += d;
        const len = total();
        if (hush >= HANG) { if (voiced >= MIN) emit(buf); talking = false; hot = 0; keep(PRE); }
        else if (len >= MAX || (len >= SOFT && hush >= .2)) { // พูดยาวไม่หยุด: ตัดตรงที่เบาสุดในช่วงท้าย คำไม่ขาดกลาง
          let t = 0, cut = buf.length - 1; for (let i = buf.length - 1; i > 0 && t < 2.5; i--) { t += sec(buf[i].a); if (buf[i].r < buf[cut].r) cut = i; }
          emit(buf.slice(0, cut + 1)); buf = buf.slice(cut + 1); voiced = MIN; hush = 0;
        }
      }
      return { voiced: talking && hush < .3, talking, level: loudness(r) };
    },
    flush() {
      if (talking ? voiced >= MIN / 2 : !sent && top > LOW / 3 && total() > .4) emit(buf);
      talking = false; buf = []; hot = 0;
    },
  };
}

/** เสียง 16 kHz → ไฟล์ WAV · เสียงเบาถูกขยายให้ดังพอดีก่อนส่ง (ครูอยู่ไกล พูดเบา) */
export function toWav(a, rate = RATE) {
  let peak = 0; for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
  const gain = peak ? Math.min(24, .85 / peak) : 1, v = new DataView(new ArrayBuffer(44 + a.length * 2));
  const word = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  word(0, 'RIFF'); v.setUint32(4, 36 + a.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, a.length * 2, true);
  for (let i = 0; i < a.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, a[i] * gain)) * 32767), true);
  return new Uint8Array(v.buffer);
}
