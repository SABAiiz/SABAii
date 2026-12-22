// 0.89 วาดเส้นหมึก — ใช้ร่วมกันระหว่างสมุด (sketch.js) กับการเขียนบนหน้าโน้ต (noteink.js)
import * as G from '../domain/pages.js';
export function pathOf(ctx, p) {
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  if (p.length === 6) { ctx.lineTo(p[3], p[4]); return; }
  for (let i = 3; i < p.length - 3; i += 3) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 3]) / 2, (p[i + 1] + p[i + 4]) / 2);
  ctx.lineTo(p[p.length - 3], p[p.length - 2]);
}
export function drawStroke(ctx, s, dark = false) {
  const p = s.p;
  if (!p.length) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = s.c;
  if (s.t === 'hl') { ctx.globalAlpha = dark ? .5 : .42; ctx.globalCompositeOperation = dark ? 'screen' : 'multiply'; ctx.lineCap = 'butt'; }
  if (p.length === 3) { ctx.beginPath(); ctx.arc(p[0], p[1], G.inkWidth(s.w, p[2]) / 2, 0, 7); ctx.fill(); ctx.restore(); return; }
  const o = s.t === 'pen' && !s.sh && G.inkOutline(p, s.w);
  if (o) {
    // หมึก: เติมสีระหว่างขอบซ้าย/ขวา (หนา-บางตามแรงกด/ความเร็ว หัวท้ายเรียว)
    const { L, R, rad, P } = o, n = L.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n - 1; i++) { const m = mid(L[i], L[i + 1]); ctx.quadraticCurveTo(L[i][0], L[i][1], m[0], m[1]); }
    ctx.lineTo(L[n - 1][0], L[n - 1][1]);
    ctx.arc(P[n - 1][0], P[n - 1][1], rad[n - 1], Math.atan2(L[n - 1][1] - P[n - 1][1], L[n - 1][0] - P[n - 1][0]), Math.atan2(R[n - 1][1] - P[n - 1][1], R[n - 1][0] - P[n - 1][0]), true);
    for (let i = n - 2; i > 0; i--) { const m = mid(R[i], R[i - 1]); ctx.quadraticCurveTo(R[i][0], R[i][1], m[0], m[1]); }
    ctx.lineTo(R[0][0], R[0][1]);
    ctx.arc(P[0][0], P[0][1], rad[0], Math.atan2(R[0][1] - P[0][1], R[0][0] - P[0][0]), Math.atan2(L[0][1] - P[0][1], L[0][0] - P[0][0]), true);
    ctx.fill();
  } else if (s.sh) { // รูปทรง: มุมคม ไม่ปัดโค้ง
    ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (let i = 3; i < p.length; i += 3) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  } else { ctx.lineWidth = s.w; pathOf(ctx, p); ctx.stroke(); }
  ctx.restore();
}
