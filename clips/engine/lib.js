// เครื่องมือขยับภาพ: ทุกอย่างคิดจากเวลา t (วินาที) ล้วน ๆ · ห้ามใช้ CSS transition/animation (เฟรมจะไม่ตรง)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const prog = (t, a, d) => clamp((t - a) / d);
export const mix = (a, b, p) => a + (b - a) * p;
export const out = p => 1 - (1 - p) ** 4;                       // พุ่งแล้วหยุด (ใช้กับกล้อง/ของเข้าจอ)
export const inOut = p => p < .5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2;
export const pop = p => p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(11 * p) * (1 - p); // เด้งเกินนิดเดียว
export const shake = (t, at, amp = 18, d = .35) => { const p = (t - at) / d; return p < 0 || p > 1 ? [0, 0] : [Math.sin(p * 41) * amp * (1 - p) ** 2, Math.cos(p * 53) * amp * (1 - p) ** 2]; };
/** กล้อง: คีย์ [[t, ค่า...], ...] → ค่า ณ เวลา t · แต่ละช่วงใช้เวลาเดินทาง move วินาทีก่อนถึงคีย์ */
export const keys = (ks, t, move = .45) => { let v = ks[0].slice(1); for (const k of ks.slice(1)) { const p = inOut(prog(t, k[0] - move / 2, move)); v = v.map((x, i) => mix(x, k[i + 1], p)); } return v; };
export const el = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent.append(e); return e; };
export const show = (e, on) => { e.style.display = on ? '' : 'none'; return on; };
