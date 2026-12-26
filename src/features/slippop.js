// 0.99.55 การ์ดงานแบบ "ป๊อปอัป" (เจ้าของ: "ไม่ใช่ของจริง แต่มันสวยมาก" · เพื่อน: "เป็นสมุดก่อน แล้วเป็นของในมัน")
// 0.99.61 รูปของเราตั้งขึ้นจากสมุดเอง ไม่มีกรอบ มุมโค้งต่อเนื่องแบบ iPhone · รายละเอียดชิดซ้ายใต้สมุด (เจ้าของตีตก: กรอบขาว · กระดาษยาวไหลลงมา · กองข้อความจัดกลาง)
//   สมุด 3 มิติเรนเดอร์ไว้ก่อนเป็นชั้น ๆ (scripts/card3d/) พื้นกับปกย้อมตามสีการ์ด
//   ชั้น: floor = แสงเงาบนพื้น (multiply) · cover = ปก+หัวปฏิทิน (ย้อมสี) · paper = กระดาษ ดินสอ · cal = ปฏิทิน · occ = หน้าสมุดที่บังโคนรูป · p0 p1 p2 = เงาของรูปแนวนอน จัตุรัส แนวตั้ง
import { tr } from '../i18n.js';
import { ic, subjLogo } from '../ui/kit.js';
import { W, glue, coverOf, wrapWords, wordsOf, noteLines, mix } from '../domain/slip.js';
import { box, balance, paintIcon, who, sign, attachOn } from './slipdraw.js';

const FH = 1250, BASE = 844.6, FOOT = 1118, CAL = [730.3, 723.9, 939.9]; // ฉากสูง FH · รูปตั้งที่ BASE · ขอบล่างสมุด FOOT
const SHAPES = [['p0', 729.8, 522], ['p1', 617.8, 617.8], ['p2', 477, 701.4]], SUNK = 40; // SUNK = โคนรูปที่จมในสมุด
const PARTS = { floor: 'jpg', cover: 'webp', paper: 'webp', cal: 'webp', occ: 'webp', p0: 'webp', p1: 'webp', p2: 'webp' }, got = {}, INK = '#16204A';
export const loadPop = () => Promise.all(Object.entries(PARTS).map(([p, ext]) => got[p] || new Promise(done => { const g = new Image(); g.onload = () => { got[p] = g; done(); }; g.onerror = () => done(); g.src = `assets/card/pop-${p}.${ext}`; })));
const F = (w, s) => `${w} ${s}px Anuphan, "Noto Sans Thai", sans-serif`;
const sheet = (w, h, fn) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; fn(k); return c; };
/** มุมโค้งต่อเนื่องแบบ iPhone (โค้งเริ่มก่อนถึงมุม ไม่ใช่วงกลมตัดตรง) */
function smooth(k, w, h, r) {
  const a = r * 1.52866, pts = [[1.08849, 0, .86841, 0, .63149, .07491], [.37282, .16906, .16906, .37282, .07491, .63149], [0, .86841, 0, 1.08849, 0, 1.52866]].map(p => p.map(v => v * r));
  k.beginPath(); k.moveTo(a, 0);
  [[w - a, 0, (x, y) => [w - x, y]], [w, h - a, (x, y) => [w - y, h - x]], [a, h, (x, y) => [x, h - y]], [0, a, (x, y) => [y, x]]].forEach(([x, y, at], i) => { k.lineTo(x, y); for (const p of pts) k.bezierCurveTo(...at(p[0], p[1]), ...at(p[2], p[3]), ...at(p[4], p[5])); });
  k.closePath();
}
/** ขนาดรูปที่ตั้ง: พื้นที่ใกล้กันทุกทรง ไม่ตัดรูป (เว้นรูปยาวเกิน 1:2.2) */
function stand(img) { const r = img ? Math.min(2.2, Math.max(.46, img.width / img.height)) : 1.4; let h = Math.sqrt(392000 / r), w = h * r; const s = Math.min(1, 830 / w, 702 / h); return [w * s, h * s]; }

/** รายละเอียดใต้สมุด: ชื่องานเป็นหัว ข้อความชิดซ้าย เลขข้อเยื้องออกมา ทั้งก้อนอยู่กลางการ์ด · งานสั้นตัวใหญ่ */
function details(m, size, wide, least) {
  const items = noteLines(m.text), MAX = 24;
  const set = px => {
    const out = [], body = F(400, px), ind = items.some(i => i.mark) ? Math.round(px * 1.62) : 0; let y = 0;
    if (m.detail) { let z = Math.round(px * 1.16); const tw = () => wordsOf(m.detail).some(q => size(q, F(700, z)) > wide); while (z > px && tw()) z -= 2; wrapWords(glue(m.detail), wide, s => size(s, F(700, z)), 3).lines.forEach(l => { y += z * 1.34; out.push({ t: l, f: F(700, z), x: 0, y, a: 1 }); }); y += px * .14; }
    let was = ''; for (const i of items) { if (!i.text) { y += px * .6; continue; } if (was && !i.mark) y += px * .34; was = i.mark; const x = i.mark ? ind : 0; wrapWords(glue(i.text), wide - x, s => size(s, body)).lines.forEach((l, n) => { y += px * (n ? 1.36 : i.mark ? 1.7 : 1.5); out.push({ t: l, f: body, x, y, a: .94, mark: n ? '' : i.mark }); }); }
    return { out, px, h: y };
  };
  let v = set(54); if (v.out.length > 4) v = set(48); if (v.out.length > 9) v = set(43);
  if (v.out.length > MAX) { v.out.length = MAX; const e = v.out.at(-1); e.t += '…'; v.h = e.y; }
  const w = Math.max(least, ...v.out.map(o => o.x + size(o.t, o.f))); return { ...v, x: Math.max(0, (wide - w) / 2) };
}

export function pop(c, m, img) {
  const [bg, cover] = coverOf(m.look.c), on = m.colors[3], P = 64, wide = W - P * 2, rows = [], [pw, ph] = stand(img), top = BASE - ph, left = (W - pw) / 2;
  // ข้อความบนพื้นสี: คืออะไร → เมื่อไหร่
  let y = 74; const size = (s, f) => { c.font = f; return c.measureText(s).width; };
  const put = (t, w, big, small, max, lh, gap, a = 1) => { let z = big; const full = () => wrapWords(glue(t), wide, s => size(s, F(w, z)), max); while (z > small && (full().cut || wordsOf(t).some(q => size(q, F(w, z)) > wide))) z -= 2; y += rows.length ? gap : 0; for (const l of balance(glue(t), wide, s => size(s, F(w, z)), max)) { y += z * lh; rows.push([l, F(w, z), y - z * (lh - 1) * .5 - z * .16, a]); } };
  put(m.head, 700, 164, 76, 2, 1.16, 0); if (img || !m.parts) put(m.when || m.due.day, 600, 66, 50, 2, 1.3, 8);
  if (m.at) put(m.at, 500, 50, 42, 2, 1.32, 2, .92); if (m.detail && !m.text) put(m.detail, 400, 50, 42, 3, 1.32, 2, .92);
  const by = who(m), oy = Math.round(y + 54 - top), foot = oy + FOOT, note = [], info = m.text ? details(m, size, wide, Math.min(wide, 124 + Math.max(size(by, F(600, 42)), size(tr`SABAii แอปจดการบ้าน  sabaii.app`, F(400, 34))))) : null, axis = info ? P + info.x : 0, iy = foot + 40; y = info ? iy + info.h : foot;
  y += m.msg ? 74 : info ? 58 : 40; if (m.msg) for (const l of (info ? wrapWords(glue(m.msg), W - 40 - axis, s => size(s, F(500, 46)), 6).lines : balance(glue(m.msg), wide, s => size(s, F(500, 46)), 6))) { y += 60; note.push([l, y - 14]); }
  const endY = y + (by ? 130 : 84), more = attachOn(m, endY + 60), H = Math.round(m.pics.length ? more.y + 20 : endY + 56), R = Math.min(pw, ph) * .135;
  /** รูปของเรา: ไม่มีกรอบ · ไม่มีรูป = วันตัวใหญ่ · ไม่มีทั้งคู่ = ไอคอนวิชา */
  const face = z => sheet(pw * z, ph * z, k => {
    k.scale(z, z); smooth(k, pw, ph, R); k.save(); k.clip(); const seen = ph - SUNK;
    if (img) { const s = Math.max(pw / img.width, ph / img.height), iw = img.width * s, ih = img.height * s; k.drawImage(img, (pw - iw) / 2, (ph - ih) / 2, iw, ih); }
    else { k.fillStyle = '#fff'; k.fillRect(0, 0, pw, ph); k.fillStyle = INK; k.textAlign = 'center';
      if (m.parts) { const mid = seen / 2 - 14; k.font = F(600, 58); k.fillText(m.parts.top, pw / 2, mid - 124); k.font = F(700, 244); k.fillText(m.parts.d, pw / 2, mid + 88); k.font = F(600, 58); k.fillText(m.parts.month, pw / 2, mid + 178); } else paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), pw / 2 - 120, seen / 2 - 120, 240, INK, '#fff'); }
    // แสงจากซ้ายบน + เงาตรงโคนที่เสียบในสมุด
    const g = k.createLinearGradient(0, 0, pw * .6, ph); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(11,18,50,.10)'); k.fillStyle = g; k.fillRect(0, 0, pw, ph);
    const b = k.createLinearGradient(0, ph - 130, 0, ph - 20); b.addColorStop(0, 'rgba(11,18,50,0)'); b.addColorStop(1, `rgba(11,18,50,${img ? .3 : .13})`); k.fillStyle = b; k.fillRect(0, ph - 130, pw, 130);
    k.restore();
    if (got.occ) { k.globalCompositeOperation = 'destination-out'; k.drawImage(got.occ, left, top, pw, ph, 0, 0, pw, ph); }
  });
  const dyed = z => sheet(W * z, FH * z, k => { const p = got.cover; if (!p) return; k.scale(z, z); k.drawImage(p, 0, 0, W, FH); k.globalCompositeOperation = 'multiply'; k.fillStyle = cover; k.fillRect(0, 0, W, FH); k.globalCompositeOperation = 'destination-in'; k.drawImage(p, 0, 0, W, FH); });
  return { H, desk: bg, crop: false, spots: [[150, oy + top + 150], [930, oy + top + 110], [150, foot - 190], [600, foot - 110]], draw(k) {
    const z = Math.min(1, Math.hypot(k.getTransform().a, k.getTransform().b) || 1), tint = dyed(z), layer = n => got[n] && k.drawImage(got[n], 0, oy, W, FH);
    const fl = got.floor && sheet(W * z, FH * z, q => { q.drawImage(got.floor, 0, 0, W * z, FH * z); q.globalCompositeOperation = 'screen'; q.fillStyle = mix(bg, '#000000', .35); q.fillRect(0, 0, W * z, FH * z); });
    k.fillStyle = bg; k.fillRect(0, 0, W, H);
    if (fl) { k.save(); k.globalCompositeOperation = 'multiply'; if (oy > 0) k.drawImage(fl, 0, 0, fl.width, 1, 0, 0, W, oy + 1); k.save(); k.beginPath(); k.rect(0, oy > 0 ? oy + 1 : 0, W, FH - 2); k.clip(); k.drawImage(fl, 0, oy, W, FH); k.restore(); if (H > oy + FH) k.drawImage(fl, 0, fl.height - 2, fl.width, 1, 0, oy + FH - 1, W, H - oy - FH + 1); k.restore(); }
    k.drawImage(tint, 0, oy, W, FH); layer('paper');
    // เงาของรูป: ใช้ทรงที่ใกล้ที่สุด ยืดรอบโคนรูปให้เท่ารูปจริง
    const [sn, sw, shh] = SHAPES.reduce((a, b) => Math.abs(Math.log(b[1] / b[2] * ph / pw)) < Math.abs(Math.log(a[1] / a[2] * ph / pw)) ? b : a), sx = pw / sw, sy = ph / shh; const g = got[sn], gx = W / 2 * (1 - sx), gy = oy + BASE * (1 - sy); if (g) { k.drawImage(g, gx, gy, W * sx, FH * sy); if (gx > 0) k.drawImage(g, g.width - 2, 0, 1, g.height, W - gx - .5, gy, gx + 1, FH * sy); }
    k.drawImage(face(z), left, oy + top, pw, ph); layer('cal'); const [a0, b0, a1] = CAL, cw = a1 - a0; k.save(); k.beginPath(); k.rect(a0 - 2, oy + b0 - 2, cw + 4, 62); k.clip(); k.drawImage(tint, 0, oy, W, FH); k.restore();
    // ปฏิทินเล็ก
    const cx = (a0 + a1) / 2, cy = oy + b0 + 58; k.textAlign = 'center'; k.fillStyle = INK;
    if (img && m.parts) { k.font = F(700, 96); k.fillText(m.parts.d, cx, cy + 88); k.font = F(600, 32); k.fillText(m.parts.month, cx, cy + 132); }
    else if (img || !m.parts) { k.font = F(600, 34); k.fillText(tr`ยังไม่`, cx, cy + 70); k.fillText(tr`กำหนดวัน`, cx, cy + 112); }
    else paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), cx - 52, cy + 24, 104, INK, '#fff');
    k.fillStyle = on; for (const [l, f, ly, a] of rows) { k.font = f; k.globalAlpha = a; k.fillText(l, W / 2, ly); }
    if (info) { k.textAlign = 'left'; for (const o of info.out) { const x = P + info.x, ly = iy + o.y - info.px * .3; k.font = o.f; k.globalAlpha = o.a; k.fillText(o.t, x + o.x, ly); if (!o.mark) continue; const d = info.px * 1.22, my = ly - info.px * .33;
      if (o.mark === '•') { k.globalAlpha = .8; k.beginPath(); k.arc(x + d / 2, my, info.px * .13, 0, 7); k.fill(); continue; }
      k.globalAlpha = .17; box(k, x, my - d / 2, d, d, d * .34); k.fill(); k.globalAlpha = 1; k.font = F(700, info.px * .74); k.textAlign = 'center'; k.fillText(o.mark, x + d / 2, my + info.px * .26); k.textAlign = 'left'; } k.textAlign = 'center'; }
    k.globalAlpha = 1; k.font = F(500, 46); if (info) k.textAlign = 'left'; for (const [l, ly] of note) k.fillText(l, axis || W / 2, ly); k.textAlign = 'center';
    more.draw(k); if (info) sign(k, endY, on, on, true, by, axis); else sign(k, endY, on, on, false, by);
  } };
}
