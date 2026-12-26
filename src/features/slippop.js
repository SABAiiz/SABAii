// 0.99.59 การ์ดงานแบบ "ป๊อปอัป" (เจ้าของ: "ไม่ใช่ของจริง แต่มันสวยมาก" · เพื่อน: "เป็นสมุดก่อน แล้วเป็นของในมัน")
//   สมุด 3 มิติเรนเดอร์ไว้ก่อนเป็นชั้น ๆ (scripts/card3d/) รูปของงานขึ้นบนแผ่นที่เด้งจากสมุด ปฏิทินบอกวันจริง · พื้นกับปกย้อมตามสีการ์ด
//   ชั้น: floor = แสงเงาบนพื้น (multiply) · cover = ปก+หัวปฏิทิน (ย้อมสี) · paper = กระดาษ ดินสอ · panel = แผ่นที่เด้ง (หน้ากาก+เงา) · cal = ปฏิทิน
import { ic, subjLogo } from '../ui/kit.js';
import { W, glue, coverOf, wrapWords, wordsOf, mix } from '../domain/slip.js';
import { box, balance, paintIcon, who, sign, attachOn } from './slipdraw.js';

const SCENES = { wide: { h: 1000, panel: [197.8, 106.7, 882.2, 599.6], cal: [730.3, 473.9, 939.9, 692], foot: 868 }, tall: { h: 1250, panel: [289.5, 197.8, 790.5, 849.6], cal: [730.3, 723.9, 939.9, 942], foot: 1118 } };
const PARTS = { floor: 'jpg', cover: 'webp', paper: 'webp', panel: 'webp', cal: 'webp' }, got = {}, INK = '#16204A';
export const loadPop = () => Promise.all(Object.keys(SCENES).flatMap(s => Object.entries(PARTS).map(([p, ext]) => got[s + p] || new Promise(done => { const g = new Image(); g.onload = () => { got[s + p] = g; done(); }; g.onerror = () => done(); g.src = `assets/card/pop-${s}-${p}.${ext}`; }))));
const F = (w, s) => `${w} ${s}px Anuphan, "Noto Sans Thai", sans-serif`;
const sheet = (w, h, fn) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; fn(k); return c; };

export function pop(c, m, img) {
  const kind = img && img.height > img.width * 1.08 ? 'tall' : 'wide', sc = SCENES[kind], part = n => got[kind + n], [bg, cover] = coverOf(m.look.c), on = m.colors[3], P = 64, wide = W - P * 2, rows = [];
  // ข้อความบนพื้นสี: คืออะไร → เมื่อไหร่ → ทำอะไร
  let y = 74; const size = (s, f) => { c.font = f; return c.measureText(s).width; };
  const put = (t, w, big, small, max, lh, gap, a = 1) => { let z = big; const full = () => wrapWords(glue(t), wide, s => size(s, F(w, z)), max); while (z > small && (full().cut || wordsOf(t).some(q => size(q, F(w, z)) > wide))) z -= 2; y += rows.length ? gap : 0; for (const l of balance(glue(t), wide, s => size(s, F(w, z)), max)) { y += z * lh; rows.push([l, F(w, z), y - z * (lh - 1) * .5 - z * .16, a]); } };
  put(m.head, 700, 164, 76, 2, 1.16, 0); if (img || !m.parts) put(m.when || m.due.day, 600, 66, 50, 2, 1.3, 8);
  if (m.at) put(m.at, 500, 50, 42, 2, 1.32, 2, .92); if (m.detail) put(m.detail, 400, 50, 42, 3, 1.32, 2, .92); if (m.text) put(m.text, 400, 42, 38, 12, 1.36, 8, .86);
  const oy = Math.round(y + 54 - sc.panel[1]), foot = oy + sc.foot, note = []; y = foot + (m.msg ? 74 : 40); if (m.msg) for (const l of balance(glue(m.msg), wide, s => size(s, F(500, 46)), 6)) { y += 60; note.push([l, y - 14]); }
  const by = who(m), endY = y + (by ? 130 : 84), more = attachOn(m, endY + 60), H = Math.round(m.pics.length ? more.y + 20 : endY + 56);
  const [x0, y0, x1, y1] = sc.panel, pw = x1 - x0, ph = y1 - y0, seen = ph - 44, [a0, b0, a1, b1] = sc.cal, cw = a1 - a0;
  // รูปต้องเห็นเกือบทั้งใบ (กระดาน ใบงาน): ตัดขอบได้ไม่เกิน 8% ที่เหลือเป็นขอบขาวของแผ่น
  const B = 17, bw = pw - B * 2, bh = seen - B, fit = img ? Math.min(Math.max(bw / img.width, bh / img.height), Math.min(bw / img.width, bh / img.height) * 1.08) : 1, iw = img ? img.width * fit : 0, ih = img ? img.height * fit : 0;
  /** บนแผ่นที่เด้ง: รูปของงาน · ไม่มีรูป = วันตัวใหญ่ · ไม่มีทั้งคู่ = ไอคอนวิชา */
  const face = z => sheet(pw * z, ph * z, k => { k.scale(z, z); const icon = m.subject ? subjLogo({ name: m.subject }) : ic('edit');
    if (img) { const w = Math.min(bw, iw), h = Math.min(bh, ih); k.save(); box(k, (pw - w) / 2, B + (bh - h) / 2, w, h, 13); k.clip(); k.drawImage(img, (pw - iw) / 2, B + (bh - ih) * (ih > bh ? m.look.fy / 100 : .5), iw, ih); k.restore(); }
    else if (m.parts) { k.fillStyle = INK; k.textAlign = 'center'; k.font = F(600, 58); k.fillText(m.parts.top, pw / 2, 92); k.font = F(700, 236); k.fillText(m.parts.d, pw / 2, 298); k.font = F(600, 58); k.fillText(m.parts.month, pw / 2, 386); }
    else paintIcon(k, icon, pw / 2 - 120, seen / 2 - 120, 240, INK, '#fff');
    const p = part('panel'); if (p) { k.globalCompositeOperation = 'multiply'; k.drawImage(p, x0, y0, pw, ph, 0, 0, pw, ph); k.globalCompositeOperation = 'destination-in'; k.drawImage(p, x0, y0, pw, ph, 0, 0, pw, ph); } });
  const dyed = z => sheet(W * z, sc.h * z, k => { const p = part('cover'); if (!p) return; k.scale(z, z); k.drawImage(p, 0, 0, W, sc.h); k.globalCompositeOperation = 'multiply'; k.fillStyle = cover; k.fillRect(0, 0, W, sc.h); k.globalCompositeOperation = 'destination-in'; k.drawImage(p, 0, 0, W, sc.h); });
  return { H, desk: bg, crop: ih > bh + 1, spots: [[150, oy + y0 + 150], [930, oy + y0 + 110], [150, foot - 190], [600, foot - 110]], draw(k) {
    const z = Math.min(1, Math.hypot(k.getTransform().a, k.getTransform().b) || 1), fl = part('floor') && sheet(W * z, sc.h * z, q => { q.drawImage(part('floor'), 0, 0, W * z, sc.h * z); q.globalCompositeOperation = 'screen'; q.fillStyle = mix(bg, '#000000', .35); q.fillRect(0, 0, W * z, sc.h * z); }), tint = dyed(z), layer = n => part(n) && k.drawImage(part(n), 0, oy, W, sc.h);
    k.fillStyle = bg; k.fillRect(0, 0, W, H);
    if (fl) { k.save(); k.globalCompositeOperation = 'multiply'; k.drawImage(fl, 0, 0, fl.width, 1, 0, 0, W, oy + 1); k.save(); k.beginPath(); k.rect(0, oy + 1, W, sc.h - 2); k.clip(); k.drawImage(fl, 0, oy, W, sc.h); k.restore(); if (H > oy + sc.h) k.drawImage(fl, 0, fl.height - 2, fl.width, 1, 0, oy + sc.h - 1, W, H - oy - sc.h + 1); k.restore(); }
    k.drawImage(tint, 0, oy, W, sc.h); layer('paper'); if (!part('paper')) { k.fillStyle = '#fff'; box(k, x0, oy + y0, pw, ph, 26); k.fill(); }
    k.drawImage(face(z), x0, oy + y0, pw, ph); layer('cal'); k.save(); k.beginPath(); k.rect(a0 - 2, oy + b0 - 2, cw + 4, 62); k.clip(); k.drawImage(tint, 0, oy, W, sc.h); k.beginPath(); k.restore();
    // ปฏิทินเล็ก
    const cx = (a0 + a1) / 2, cy = oy + b0 + 58; k.textAlign = 'center'; k.fillStyle = INK;
    if (img && m.parts) { k.font = F(700, 96); k.fillText(m.parts.d, cx, cy + 88); k.font = F(600, 32); k.fillText(m.parts.month, cx, cy + 132); }
    else if (img || !m.parts) { k.font = F(600, 34); k.fillText('ยังไม่', cx, cy + 70); k.fillText('กำหนดวัน', cx, cy + 112); }
    else paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), cx - 52, cy + 24, 104, INK, '#fff');
    k.fillStyle = on; for (const [l, f, ly, a] of rows) { k.font = f; k.globalAlpha = a; k.fillText(l, W / 2, ly); } k.globalAlpha = 1; k.font = F(500, 46); for (const [l, ly] of note) k.fillText(l, W / 2, ly);
    more.draw(k); sign(k, endY, on, on, false, by);
  } };
}
