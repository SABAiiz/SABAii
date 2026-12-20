// สมุดจด (0.10) — เขียนในสมุดเหมือนแอปโน้ต: ปากกา · ปากกาเน้น · ยางลบ · บ่วงเลือก/ย้าย/ย่อขยาย · รูปทรง · ข้อความ · รูป · เลิกทำ/ทำซ้ำ · กระดาษ 4 แบบ
// เปลี่ยนหน้าแบบพลิกกระดาษ (ปุ่ม ‹ › · ปัดสองนิ้ว · ใช้ปากกาสไตลัสอยู่ = ปัดนิ้วเดียวได้) · ออก = หน้าเขียนย่อลงไปเป็นภาพย่อในหน้า "ทุกหน้า" ของสมุด
// เส้น/ข้อความเก็บเป็นหน่วยหน้ากระดาษ (domain/pages.js) วาดใหม่ได้ทุกขนาดจอ · ระหว่างเขียนบันทึกเงียบ ๆ ทุก 0.4 วินาที
import { h, ic, put, toast, saveError, settled, confirmBox, openModal, closeModal, onBack, pushBack, dropBack, floatLabel } from '../ui/kit.js';
import { app, S, subj } from './shared.js';
import { pickImage, prepareImage } from './images.js';
import { relDay, toYMD, MONTH_SHORT, beYear } from '../domain/dates.js';
import { startListening, speechEngine } from './voice.js';
import { tasksFromLecture } from '../domain/speech.js';
import { memoCovers, coverAt, coverColor, nextExam } from '../domain/memo.js';
import * as G from '../domain/pages.js';
import { TEMPLATES, applyTemplate, buildTemplate, STICKERS, stickerText, TEXT_PRESETS } from '../domain/templates.js';
import { SUBJECT_COLORS } from '../data/store.js';

const { PAGE_W: PW, PAGE_H: PH } = G;
const FONT = '"Anuphan", sans-serif';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- ไอคอนเครื่องมือ ---------- */
const P = {
  pen: '<path d="M4 20l1.2-4.6L15.6 5a2.1 2.1 0 013 3L8.2 18.4z"/><path d="M13.5 7l3 3"/>',
  hl: '<path d="M9 14l-3 3v3h3l3-3"/><path d="M9 14l6.5-9.5a2 2 0 013 0l1 1a2 2 0 010 3L12 17z"/><path d="M14 20h7"/>',
  eraser: '<path d="M8.5 20H20M4.6 15.2l8.8-8.8a2 2 0 012.8 0l3.4 3.4a2 2 0 010 2.8L13 19.2a2.7 2.7 0 01-3.8 0l-4.6-4.6a2 2 0 010-2.8"/><path d="M9.5 10.3l6.2 6.2"/>',
  lasso: '<path d="M7.5 15.5C4.6 14.4 3 12.6 3 10.5 3 6.9 7 4 12 4s9 2.9 9 6.5-4 6.5-9 6.5c-.9 0-1.8-.1-2.6-.3"/><circle cx="8" cy="17" r="2"/><path d="M8 19c0 1.2-.6 2-2 2"/>',
  shape: '<circle cx="8" cy="8" r="4.5"/><rect x="11.5" y="11.5" width="9" height="9" rx="1.5"/>',
  text: '<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 000 11H13"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  pages: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  down: '<path d="M7 10l5 5 5-5"/>', send: '<path d="M4 12h12M11 6l6 6-6 6"/><path d="M20 5v14"/>', dup: '<rect x="7" y="3" width="13" height="17" rx="2"/><path d="M4 7v12a2 2 0 002 2h9"/><path d="M13.5 9v6M10.5 12h6"/>', zoom: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M8 11h6"/>',
  left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  line: '<path d="M5 19L19 5"/>', arrow: '<path d="M5 19L19 5M10 5h9v9"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>', circle: '<ellipse cx="12" cy="12" rx="8.5" ry="7"/>',
  clear: '<path d="M4 20h16M6 16l10-10M8 6l10 10" opacity=".9"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  // 0.14 ชิ้นงานแบบ Canva
  select: '<path d="M5.5 3.5l12.5 6.3-5.4 1.8 3.7 6.2-2.6 1.5-3.7-6.2-4 4z"/>',
  round: '<rect x="4" y="6" width="16" height="12" rx="4"/>', triangle: '<path d="M12 4.5l8.5 15h-17z"/>', diamond: '<path d="M12 3l9 9-9 9-9-9z"/>',
  hexagon: '<path d="M7.5 4h9l4.5 8-4.5 8h-9L3 12z"/>', star: '<path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z"/>',
  bubble: '<path d="M5 4h14a2 2 0 012 2v8a2 2 0 01-2 2h-8l-4.5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2z"/>', barrow: '<path d="M3 9h10V5l8 7-8 7v-4H3z"/>',
  front: '<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" stroke="none"/><path d="M4 15V6a2 2 0 012-2h9"/>',
  back: '<rect x="4" y="4" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".35" stroke="none"/><rect x="9" y="9" width="11" height="11" rx="2"/>',
  fill0: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M5 19L19 5"/>', fill1: '<rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" fill-opacity=".3"/>',
  fill2: '<rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor"/>',
  straight: '<path d="M4 19L20 5"/>', elbow: '<path d="M4 19h8V5h8"/>', curve: '<path d="M4 19C4 9 20 15 20 5"/>',
  hd0: '<path d="M4 12h16"/>', hd1: '<path d="M4 12h15M14 7l5 5-5 5"/>', hd2: '<path d="M5 12h14M9 7l-5 5 5 5M15 7l5 5-5 5"/>',
  minus: '<path d="M5 12h14"/>',
  // 0.19 แต่งข้อความ + แผงเพิ่ม
  bold: '<path d="M7 4.5h6a3.6 3.6 0 010 7.2H7zM7 11.7h7a3.9 3.9 0 010 7.8H7z" stroke-width="2.4"/>',
  alL: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>', alC: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>', alR: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
  tbg: '<rect x="3" y="5" width="18" height="14" rx="4" fill="currentColor" fill-opacity=".28"/><path d="M8 15l4-8 4 8M9.5 12.5h5"/>',
  tdn: '<path d="M4 18l4-11 4 11M5.5 14h5"/><path d="M15 12h6"/>', tup: '<path d="M4 18l4-11 4 11M5.5 14h5"/><path d="M15 12h6M18 9v6"/>',
  add: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M12 8v8M8 12h8"/>', tpl: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M3.5 9h17M10 9v11.5"/>',
  memo: '<path d="M9.5 4.5a3 3 0 00-3 3 3 3 0 00-2 5.2A3.2 3.2 0 007.7 18a2.8 2.8 0 004.3 1.6V5.6a2.6 2.6 0 00-2.5-1.1z"/><path d="M14.5 4.5a3 3 0 013 3 3 3 0 012 5.2 3.2 3.2 0 01-3.2 5.3 2.8 2.8 0 01-4.3 1.6"/><path d="M12 9.5h2.5M12 14h3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>',
  done: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', group: '<rect x="3.5" y="3.5" width="8" height="8" rx="1.5"/><rect x="12.5" y="12.5" width="8" height="8" rx="1.5"/><path d="M14 3.5h5a1.5 1.5 0 011.5 1.5v5M10 20.5H5A1.5 1.5 0 013.5 19v-5" stroke-dasharray="2 2"/>',
  ungroup: '<rect x="3.5" y="3.5" width="8" height="8" rx="1.5"/><rect x="12.5" y="12.5" width="8" height="8" rx="1.5"/>',
  pos: '<path d="M4 4v16"/><rect x="7" y="6" width="12" height="4" rx="1"/><rect x="7" y="14" width="7" height="4" rx="1"/>',
  layers: '<path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z"/><path d="M3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/>', unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 017.6-1.7"/>',
  crop: '<path d="M6 2.5v13.5a2 2 0 002 2h13.5"/><path d="M2.5 6H16a2 2 0 012 2v13.5"/>',
  up1: '<path d="M12 19V6M6.5 11.5L12 6l5.5 5.5"/>', down1: '<path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/>',
  aleft: '<path d="M4 3.5v17"/><rect x="7" y="6" width="13" height="4.5" rx="1"/><rect x="7" y="13.5" width="8" height="4.5" rx="1"/>',
  ahcenter: '<path d="M12 3.5v17"/><rect x="4.5" y="6" width="15" height="4.5" rx="1"/><rect x="7.5" y="13.5" width="9" height="4.5" rx="1"/>',
  aright: '<path d="M20 3.5v17"/><rect x="4" y="6" width="13" height="4.5" rx="1"/><rect x="9" y="13.5" width="8" height="4.5" rx="1"/>',
  atop: '<path d="M3.5 4h17"/><rect x="6" y="7" width="4.5" height="13" rx="1"/><rect x="13.5" y="7" width="4.5" height="8" rx="1"/>',
  avcenter: '<path d="M3.5 12h17"/><rect x="6" y="4.5" width="4.5" height="15" rx="1"/><rect x="13.5" y="7.5" width="4.5" height="9" rx="1"/>',
  abottom: '<path d="M3.5 20h17"/><rect x="6" y="4" width="4.5" height="13" rx="1"/><rect x="13.5" y="9" width="4.5" height="8" rx="1"/>',
  distx: '<path d="M3.5 4v16M20.5 4v16"/><rect x="9.5" y="7" width="5" height="10" rx="1"/>', disty: '<path d="M4 3.5h16M4 20.5h16"/><rect x="7" y="9.5" width="10" height="5" rx="1"/>',
  sticker: '<path d="M20.5 12A8.5 8.5 0 1112 3.5h8.5z"/><path d="M8.5 13.5s1.2 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01"/>',
  camera: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.4"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
};
export const si = n => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const TOOLS = { pen: 'ปากกา', hl: 'ปากกาเน้น', eraser: 'ยางลบ', lasso: 'เลือก/ย้าย', shape: 'รูปทรง', text: 'ข้อความ', add: 'เพิ่มแม่แบบ ข้อความ รูปทรง สติกเกอร์ รูป' };
const TOOL_SHORT = { pen: 'ปากกา', hl: 'เน้น', eraser: 'ยางลบ', lasso: 'เลือก', shape: 'รูปทรง', text: 'ข้อความ', add: 'เพิ่ม' }; // 0.19 ชื่อใต้ไอคอน
const TOOL_ICON = { lasso: 'select' };
const SHAPES = { ...G.LINE_KINDS, ...G.SHAPE_KINDS };
const lineish = k => k in G.LINE_KINDS;
const FILLS = [[null, 'ไม่มีพื้น', 'fill0'], ['tint', 'พื้นจาง', 'fill1'], ['solid', 'พื้นทึบ', 'fill2']];
const STYLES = [['straight', 'แบบตรง'], ['elbow', 'แบบหักมุม'], ['curve', 'แบบโค้ง']];
const HEADS = [[0, 'ไม่มีหัวลูกศร'], [1, 'หัวลูกศรปลายเดียว'], [2, 'หัวลูกศรสองปลาย']];
const GUIDE = '#E5398D'; // เส้นช่วยจัดแนว
let clip = null; // คัดลอก/วาง (ข้ามหน้าได้)

/* =================== วาดหน้ากระดาษ (ใช้ทั้งหน้าเขียนและภาพย่อ) =================== */
const imgs = new Map(); // id → { el, ready, wait:Set }
function imgEl(o, onload) {
  let c = imgs.get(o.id);
  if (!c && o.blob) {
    const el = new Image();
    c = { el, ready: false, wait: new Set() };
    el.onload = () => { c.ready = true; c.wait.forEach(f => f()); c.wait.clear(); };
    el.src = URL.createObjectURL(o.blob);
    imgs.set(o.id, c); trimImgs();
  }
  if (c && !c.ready && onload) c.wait.add(onload);
  return c?.ready ? c.el : null;
}
// 0.53.68 รูปที่เคยวาดค้างใน Map ตลอด (Image + object URL) → จำกัดจำนวน · ปิดหน้าเขียนแล้วคืนหมด
const IMG_MAX = 40;
function dropImg(id) { const c = imgs.get(id); if (!c) return; imgs.delete(id); if (c.el.src.startsWith('blob:')) URL.revokeObjectURL(c.el.src); }
function trimImgs() { for (const [id, c] of imgs) { if (imgs.size <= IMG_MAX) break; if (c.ready) dropImg(id); } }

function paper(ctx, kind, u, H = PH) {
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, PW, H);
  const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  if (kind === 'lined') {
    ctx.strokeStyle = 'rgba(10,108,241,.2)'; ctx.lineWidth = Math.max(1.6, u * .8);
    for (let y = 170; y < H - 40; y += 52) line(0, y, PW, y);
    ctx.strokeStyle = 'rgba(228,84,101,.42)'; line(118, 0, 118, H);
  } else if (kind === 'grid') {
    for (let i = 0, x = 0; x <= PW; x += 40, i++) { ctx.strokeStyle = i % 5 ? 'rgba(10,108,241,.12)' : 'rgba(10,108,241,.24)'; ctx.lineWidth = Math.max(1.4, u * .7); line(x, 0, x, H); }
    for (let i = 0, y = 0; y <= H; y += 40, i++) { ctx.strokeStyle = i % 5 ? 'rgba(10,108,241,.12)' : 'rgba(10,108,241,.24)'; ctx.lineWidth = Math.max(1.4, u * .7); line(0, y, PW, y); }
  } else if (kind === 'dots') {
    ctx.fillStyle = 'rgba(11,27,77,.26)';
    const r = Math.max(2.2, u * .9);
    for (let y = 40; y < H; y += 40) for (let x = 40; x < PW; x += 40) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  } else if (kind === 'cornell') {
    // คอร์เนลล์: ช่องคำถาม/คีย์เวิร์ดซ้าย · จดบันทึกขวา · สรุปล่าง
    ctx.strokeStyle = 'rgba(10,108,241,.18)'; ctx.lineWidth = Math.max(1.6, u * .8);
    const sy = H - 264; // ช่องสรุปอยู่ท้ายหน้าเสมอ (หน้ายาวขึ้น ช่องจดยาวตาม)
    for (let y = 222; y < sy - 20; y += 52) line(300, y, PW, y);
    for (let y = sy + 100; y < H - 30; y += 52) line(0, y, PW, y);
    ctx.strokeStyle = 'rgba(11,27,77,.32)'; ctx.lineWidth = Math.max(2.6, u * 1.2);
    line(0, 140, PW, 140); line(300, 140, 300, sy); line(0, sy, PW, sy);
    ctx.fillStyle = 'rgba(11,27,77,.3)'; ctx.font = `600 22px ${FONT}`; ctx.textBaseline = 'top';
    ctx.fillText('คำถาม · คีย์เวิร์ด', 28, 158); ctx.fillText('จดบันทึก', 328, 158); ctx.fillText('สรุป', 28, sy + 18);
  } else if (kind === 'todo') {
    ctx.strokeStyle = 'rgba(10,108,241,.18)'; ctx.lineWidth = Math.max(1.6, u * .8);
    ctx.lineJoin = 'round';
    for (let y = 214; y < H - 40; y += 70) {
      line(60, y, PW - 60, y);
      ctx.save(); ctx.strokeStyle = 'rgba(11,27,77,.3)'; ctx.lineWidth = Math.max(2.4, u); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(64, y - 46, 34, 34, 7); else ctx.rect(64, y - 46, 34, 34); ctx.stroke(); ctx.restore();
    }
    ctx.strokeStyle = 'rgba(11,27,77,.32)'; ctx.lineWidth = Math.max(2.6, u * 1.2); line(60, 130, PW - 60, 130);
  } else if (kind === 'board') {
    // กระดานดำ: เขียวเข้ม แสงตรงกลาง รอยชอล์กจาง ๆ
    ctx.fillStyle = '#23443A'; ctx.fillRect(0, 0, PW, H);
    const gr = ctx.createRadialGradient(PW / 2, PH * .4, 60, PW / 2, PH * .45, PH * .8);
    gr.addColorStop(0, 'rgba(255,255,255,.07)'); gr.addColorStop(1, 'rgba(0,0,0,.18)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, PW, H);
    ctx.fillStyle = 'rgba(255,255,255,.025)';
    for (const [x, y, rx, ry] of [[260, 300, 210, 60], [700, 820, 260, 70], [380, 1150, 240, 50], [760, 260, 160, 40]]) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -.2, 0, 7); ctx.fill(); }
  }
}

function pathOf(ctx, p) {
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

const mctx = (() => { let c; return () => c ||= document.createElement('canvas').getContext('2d'); })();
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
/** ตัดบรรทัดภาษาไทยตามคำ (ไม่มีเว้นวรรค) · คำยาวเกินบรรทัดตัดทีละตัวอักษร */
export function wrapText(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = seg ? [...seg.segment(para)].map(x => x.segment) : [...para];
    let line = '';
    for (const w of words) {
      if (ctx.measureText(line + w).width <= maxW || !line) {
        if (!line && ctx.measureText(w).width > maxW) { for (const ch of w) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ''; } line += ch; } }
        else line += w;
      } else { out.push(line.trimEnd()); line = w.trimStart(); }
    }
    out.push(line);
  }
  return out;
}
/** 0.19 แต่งข้อความ: b = ตัวหนา · al = 'c' กลาง | 'r' ขวา (ไม่มี = ซ้าย) · bg = สีพื้นหลังป้าย */
const tfont = t => `${t.b ? 700 : 500} ${t.s}px ${FONT}`;
const textLines = t => { const c = mctx(); c.font = tfont(t); return wrapText(c, t.v || ' ', t.w); };
const textH = t => Math.max(1, textLines(t).length) * t.s * 1.45;

/* =================== หน้าปก + สารบัญอัตโนมัติ (0.11) ===================
   เรียบ ๆ แบบหน้าแรกของสมุดจริง: แถบสีสันปก · ป้ายเล็ก · ชื่อเล่มตัวใหญ่ · เส้นบาง · สารบัญมีจุดนำสายตาถึงเลขหน้า
   สารบัญดึงหัวข้อจากข้อความตัวใหญ่บนสุดของแต่ละหน้าเอง (G.pageTitle) */
/** หน้าตาของเล่ม: สมุดวิชาใช้ชื่อ/สีของวิชา (เปลี่ยนชื่อวิชาแล้วตามเอง) · เล่มอื่นเป็น "โปรเจกต์" */
export function bookFace(b) {
  const s = b?.subject_id && S().subjects.find(x => x.id === b.subject_id);
  return { title: s ? s.name : b?.title || 'สมุดจด', color: s ? s.color : b?.color || '#0B1B4D', kind: s ? 'วิชา' : 'โปรเจกต์', subject: s || null };
}
const thaiDate = iso => { const d = new Date(iso); return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${String(beYear(d.getFullYear())).slice(-2)}`; };
function coverInfo(page) {
  const b = S().books.find(x => x.id === page.book_id);
  if (!b) return null;
  const pages = app.store.pagesOf(b.id);
  return { ...bookFace(b), created: b.created_at, total: pages.length, toc: G.tocOf(pages), year: beYear(new Date(b.created_at).getFullYear()) };
}
const fitText = (ctx, t, w) => { if (ctx.measureText(t).width <= w) return t; while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
const COVER_ROW = 78, COVER_END = PH - 110;
/** ตำแหน่งทุกอย่างบนหน้าปก (หน่วยหน้า) — ใช้ทั้งตอนวาดและตอนทำปุ่มแตะสารบัญ */
export function coverLayout(info) {
  const c = mctx(); c.font = `700 88px ${FONT}`;
  const lines = wrapText(c, info.title, 820).slice(0, 3);
  const titleY = 280, rule = titleY + lines.length * 102 + 30, meta = rule + 34, head = meta + 120; // เว้นบนให้พ้นแถบปุ่มลอย
  const room = Math.max(0, Math.floor((COVER_END - (head + 78)) / COVER_ROW));
  const rows = info.toc.length > room ? info.toc.slice(0, Math.max(0, room - 1)) : info.toc;
  return { lines, titleY, rule, meta, head, rows: rows.map((r, i) => ({ ...r, y: head + 92 + i * COVER_ROW })), more: info.toc.length - rows.length };
}
function drawCover(ctx, info, H) {
  const L = coverLayout(info), ink = '#0B1B4D', mute = '#7A8499';
  ctx.save();
  ctx.fillStyle = info.color; ctx.fillRect(0, 0, 26, H);
  ctx.fillStyle = 'rgba(11,27,77,.08)'; ctx.fillRect(26, 0, 2, H);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = info.color; ctx.font = `700 26px ${FONT}`;
  ctx.fillText(`${info.kind} · ${info.year}`, 96, 236);
  ctx.fillStyle = ink; ctx.font = `700 88px ${FONT}`;
  L.lines.forEach((l, i) => ctx.fillText(l, 92, L.titleY + 72 + i * 102));
  ctx.fillStyle = ink; ctx.fillRect(96, L.rule, 808, 3);
  ctx.fillStyle = mute; ctx.font = `500 28px ${FONT}`;
  ctx.fillText(`เริ่ม ${thaiDate(info.created)}   ·   ${info.total} หน้า`, 96, L.meta + 30);
  ctx.fillStyle = ink; ctx.font = `700 36px ${FONT}`;
  ctx.fillText('สารบัญ', 96, L.head + 34);
  if (!L.rows.length) {
    ctx.fillStyle = mute; ctx.font = `500 28px ${FONT}`;
    ctx.fillText('พิมพ์หัวข้อตัวใหญ่ไว้บนสุดของแต่ละหน้า', 96, L.head + 104);
    ctx.fillText('แล้วสารบัญจะขึ้นตรงนี้เอง', 96, L.head + 146);
  }
  for (const r of L.rows) {
    const y = r.y + 30;
    ctx.fillStyle = info.color; ctx.font = `700 26px Anuphan, ${FONT}`;
    ctx.fillText(String(r.n).padStart(2, '0'), 96, y);
    ctx.font = `500 32px ${FONT}`; ctx.fillStyle = r.title ? ink : mute;
    const t = fitText(ctx, r.title || `หน้า ${r.n}`, 560);
    ctx.fillText(t, 160, y);
    const tw = ctx.measureText(t).width;
    ctx.fillStyle = mute; ctx.font = `600 26px Anuphan, ${FONT}`;
    const num = String(r.n), nw = ctx.measureText(num).width;
    ctx.fillText(num, 904 - nw, y);
    ctx.fillStyle = 'rgba(11,27,77,.28)';
    for (let x = 160 + tw + 20; x < 904 - nw - 18; x += 14) { ctx.beginPath(); ctx.arc(x, y - 8, 2.2, 0, 7); ctx.fill(); }
  }
  if (L.more > 0) { ctx.fillStyle = mute; ctx.font = `500 26px ${FONT}`; ctx.fillText(`และอีก ${L.more} หน้า ดูได้ที่ "ทุกหน้า"`, 160, (L.rows.at(-1)?.y ?? L.head + 40) + COVER_ROW + 30); }
  ctx.restore();
}

/** ความสูงหน้า (หน่วย) — หน้ายาวขึ้นเองเมื่อเขียนใกล้ท้ายหน้า */
export const pageH = p => Math.max(PH, p.h || 0);
const boxes = new WeakMap(); // กรอบของแต่ละเส้น (ไว้ข้ามเส้นที่อยู่นอกจอ)
const boxOf = s => { let b = boxes.get(s); if (!b) boxes.set(s, b = G.strokeBox(s)); return b; };

/* ---------- 0.14 รูปทรง · เส้นเชื่อม · หมุนได้ทุกชิ้น ---------- */
const hex6 = c => /^#[0-9a-f]{6}$/i.test(c || '');
const tintOf = c => hex6(c) ? c + '26' : c;
const lum = c => { if (!hex6(c)) return 0; const n = parseInt(c.slice(1), 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; };
/** สีตัวหนังสือในรูปทรง: พื้นทึบเข้ม = ขาว */
const shapeInk = (o, dark) => o.f === 'solid' ? (lum(o.c) < .62 ? '#FFFFFF' : '#0B1B4D') : dark ? '#FFFFFF' : '#0B1B4D';
const spin = (ctx, cx, cy, r) => { if (r) { ctx.translate(cx, cy); ctx.rotate(r); ctx.translate(-cx, -cy); } };
export function drawShape(ctx, o, dark = false, noText = false) {
  const p = G.shapeOutline(o.k, o.w, o.h);
  ctx.save();
  spin(ctx, o.x + o.w / 2, o.y + o.h / 2, o.r);
  ctx.translate(o.x, o.y);
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath();
  if (o.f) { ctx.fillStyle = o.f === 'solid' ? o.c : tintOf(o.c); ctx.fill(); }
  if (o.sw) { ctx.lineWidth = o.sw; ctx.lineJoin = 'round'; ctx.strokeStyle = o.c; ctx.stroke(); }
  if (o.v && !noText) {
    const [fw, fy] = G.shapeTextArea(o.k);
    ctx.font = `600 ${o.s}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = shapeInk(o, dark);
    const ls = wrapText(ctx, o.v, o.w * fw), lh = o.s * 1.3, y0 = o.h * fy - (ls.length - 1) * lh / 2;
    ls.forEach((l, i) => ctx.fillText(l, o.w / 2, y0 + i * lh));
  }
  ctx.restore();
}
export function drawLine(ctx, page, l) {
  const p = G.linePts(page, l), n = p.length, L = Math.max(18, l.w * 3.2);
  if (n < 4) return;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = l.c; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const q = p.slice();
  const cut = (i, j) => { const dx = q[i] - q[j], dy = q[i + 1] - q[j + 1], d = Math.hypot(dx, dy) || 1, c = Math.min(d * .9, L * .55); q[i] -= dx / d * c; q[i + 1] -= dy / d * c; };
  if (l.hd) cut(n - 2, n - 4);
  if (l.hd === 2) cut(0, 2);
  ctx.lineWidth = l.w; ctx.beginPath(); ctx.moveTo(q[0], q[1]);
  for (let i = 2; i < n; i += 2) ctx.lineTo(q[i], q[i + 1]);
  ctx.stroke();
  const head = (x, y, fx, fy) => {
    const a = Math.atan2(y - fy, x - fx);
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x - L * Math.cos(a - .42), y - L * Math.sin(a - .42)); ctx.lineTo(x - L * Math.cos(a + .42), y - L * Math.sin(a + .42)); ctx.closePath();
    ctx.lineWidth = Math.max(2, l.w * .5); ctx.fill(); ctx.stroke();
  };
  if (l.hd) head(p[n - 2], p[n - 1], p[n - 4], p[n - 3]);
  if (l.hd === 2) head(p[0], p[1], p[2], p[3]);
  ctx.restore();
}
/** 0.20 รูปกระดาน (pol = คำบรรยาย) = กรอบโพลารอยด์ขาว + เทปแปะ · กล่องของรูป = ทั้งกรอบ */
export const polPad = w => ({ p: w * .045, cap: w * .12 });
function drawImg(ctx, o, onImg) {
  const el = imgEl(o, onImg);
  ctx.save(); spin(ctx, o.x + o.w / 2, o.y + o.h / 2, o.r);
  let { x, y, w, h: hh } = o;
  if (o.pol != null) {
    const { p, cap } = polPad(o.w);
    ctx.save(); ctx.shadowColor = 'rgba(11,27,77,.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; ctx.fillStyle = '#fff'; ctx.fillRect(o.x, o.y, o.w, o.h); ctx.restore();
    ctx.fillStyle = '#69778F'; ctx.font = `600 ${Math.round(cap * .36)}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(o.pol, o.x + p, o.y + o.h - cap / 2);
    x += p; y += p; w -= p * 2; hh -= p + cap;
  }
  if (el && o.cr) { const [cx, cy, cw, ch] = o.cr, nw = el.naturalWidth, nh = el.naturalHeight; ctx.drawImage(el, cx * nw, cy * nh, cw * nw, ch * nh, x, y, w, hh); }
  else if (el) ctx.drawImage(el, x, y, w, hh); else { ctx.fillStyle = '#EEF1F6'; ctx.fillRect(x, y, w, hh); }
  if (o.pol != null) { ctx.fillStyle = 'rgba(255,214,102,.78)'; ctx.translate(o.x + o.w / 2, o.y); ctx.rotate(-.06); ctx.fillRect(-o.w * .14, -o.w * .03, o.w * .28, o.w * .06); }
  ctx.restore();
}
function drawText(ctx, t) {
  ctx.save();
  const ls = textLines(t), H = Math.max(1, ls.length) * t.s * 1.45;
  if (t.r) spin(ctx, t.x + t.w / 2, t.y + H / 2, t.r);
  if (t.bg) { // ป้ายพื้นสี: มนรอบกล่องข้อความ
    const p = t.s * .32;
    ctx.fillStyle = t.bg; ctx.beginPath(); ctx.roundRect?.(t.x - p, t.y - p * .5, t.w + p * 2, H + p, p * 1.2) ?? ctx.rect(t.x - p, t.y - p * .5, t.w + p * 2, H + p); ctx.fill();
  }
  ctx.font = tfont(t); ctx.fillStyle = t.c; ctx.textBaseline = 'top';
  ctx.textAlign = t.al === 'c' ? 'center' : t.al === 'r' ? 'right' : 'left';
  const x = t.al === 'c' ? t.x + t.w / 2 : t.al === 'r' ? t.x + t.w : t.x;
  ls.forEach((l, i) => ctx.fillText(l, x, t.y + i * t.s * 1.45 + t.s * .12));
  ctx.restore();
}

/** วาดหน้าทั้งหน้า — ctx ต้องตั้งสเกลเป็นหน่วยหน้ากระดาษไว้แล้ว · u = หน่วยต่อ 1 px บนจอ · view = ช่วง y ที่เห็น (ข้ามของนอกจอ)
 *  ทุกชิ้นวาดตามลำดับชั้น (G.ordered) — เอาไว้หน้าสุด/หลังสุดได้ */
export function drawPage(ctx, page, u, { hide = null, onImg = null, H = pageH(page), view = null } = {}) {
  paper(ctx, page.cover ? 'blank' : page.paper, u, H);
  if (page.cover) { const info = coverInfo(page); if (info) drawCover(ctx, info, H); }
  const dark = !page.cover && G.DARK_PAPERS.includes(page.paper);
  const off = (y0, y1) => view && (y1 < view[0] || y0 > view[1]);
  for (const { k, o } of G.ordered(page)) {
    if (k === 'strokes') { if (view) { const b = boxOf(o); if (off(b.y0, b.y1)) continue; } drawStroke(ctx, o, dark); }
    else if (k === 'imgs') { const m = Math.max(o.w, o.h) / 2; if (off(o.y + o.h / 2 - m, o.y + o.h / 2 + m)) continue; drawImg(ctx, o, onImg); }
    else if (k === 'shapes') drawShape(ctx, o, dark, o.id === hide);
    else if (k === 'lines') drawLine(ctx, page, o);
    else if (o.id !== hide) drawText(ctx, o);
  }
}

/** ภาพย่อหน้ากระดาษ (canvas) */
export function thumb(page, px = 300) {
  // 0.53.68 วาดตามความละเอียดจอ (สูงสุด 2 เท่า · ไม่เกินขนาดหน้าจริง) → ภาพย่อคม ไม่เบลอบนมือถือ
  const W = Math.round(Math.max(px, Math.min(px * Math.min(2, globalThis.devicePixelRatio || 1), PW)));
  const c = h('canvas.pg-thumb', { width: W, height: Math.round(W * PH / PW), 'aria-hidden': 'true' });
  const go = () => { const ctx = c.getContext('2d'); const k = W / PW; ctx.setTransform(k, 0, 0, k, 0, 0); drawPage(ctx, page, 1 / k * (W / 120), { onImg: go }); };
  go();
  return c;
}

/* =================== หน้าเขียน — กระดาษเต็มจอ (0.10.2) ===================
   กระดาษกว้างเต็มจอ ขอบชนขอบ (จอใหญ่กว้างสุด 900 px อยู่กลาง) · แถบปุ่มลอยอยู่บนกระดาษ
   หน้ายาวลงไปได้เรื่อย ๆ เหมือนแอปโน้ต (เขียนใกล้ท้ายหน้า → หน้ายาวขึ้นเอง) · สองนิ้ว = เลื่อน/ซูม/ปัดเปลี่ยนหน้า
   ผืนวาดเท่าจอเสมอ วาดเฉพาะส่วนที่เห็น → ซูมแล้วเส้นคม หน้ายาวแค่ไหนก็ไม่หนัก */
const ed = { open: false };
const pref = () => S().prefs.sketch || {};
const pagesNow = () => app.store.pagesOf(ed.book.id);
const isDark = () => !ed.page?.cover && G.DARK_PAPERS.includes(ed.page?.paper);
const palOf = t => t === 'hl' ? G.HIGHLIGHTS : isDark() ? G.CHALKS : G.INKS;
const bag = t => t !== 'hl' && isDark() ? ed.dcolor : ed.color;
const col = t => bag(t)[t === 'shape' ? 'shape' : t];
const DESK = '#E4E9F1';
const BOTTOM_ROOM = 150; // เลื่อนท้ายหน้าพ้นแถบเครื่องมือได้
/** แผงท่องจำ/การ์ดฟังครูสูงกว่าแถบเครื่องมือ → เลื่อนท้ายหน้าขึ้นมาพ้นแผงได้ */
const botRoom = () => ed.memo || ed.cl ? Math.max(BOTTOM_ROOM, (ed.root?.querySelector('.sk-bottom')?.offsetHeight || 0) + 20) : BOTTOM_ROOM;

/** opts.stay = เปิดจากที่อื่น (เช่นโน้ตหน้างานในหน้าหลัก) → ปิดแล้วอยู่ที่เดิม ไม่พาไปหน้าวิชา/โปรเจกต์ */
export async function openSketch(bookId, pageId = null, fromEl = null, opts = {}) {
  if (ed.open) return;
  const book = S().books.find(b => b.id === bookId);
  if (!book) return;
  const list = app.store.pagesOf(bookId);
  const idx = Math.max(0, list.findIndex(p => p.id === (pageId || book.last_page)));
  const pr = pref();
  Object.assign(ed, {
    open: true, closing: false, book, idx, page: G.settleZ(G.norm(list[idx])), tool: pr.tool || 'pen', shape: SHAPES[pr.shape] ? pr.shape : 'rect',
    saving: null,
    fill: pr.fill ?? null, lstyle: pr.lstyle || 'straight', sideOpen: pr.side !== false, lpad: 0,
    color: { pen: G.INKS[0], hl: G.HIGHLIGHTS[0], shape: G.INKS[0], text: G.INKS[0], ...pr.color },
    dcolor: { pen: G.CHALKS[0], shape: G.CHALKS[0], text: G.CHALKS[0], ...pr.dcolor }, // สีชอล์กบนกระดานดำ
    z: 1, vx: 0, vy: 0, H: pageH(list[idx]),
    size: { pen: 1, hl: 1, text: 1, eraser: 1, shape: 1, ...pr.size },
    sel: null, editing: null, hist: new Map(), saveT: 0, busy: false, adding: false, penSeen: false, stay: !!opts.stay,
  });
  ed.savedPage = ed.page;
  if (ed.tool === 'img' || ed.tool === 'add') ed.tool = 'pen';
  // 0.53.68 สลับแอป/ปิดแท็บ/โหลดใหม่ ระหว่างรอบันทึก 400 ms → บันทึกทันที เส้นไม่หาย
  ed.onHide = e => { if (e.type === 'pagehide' || document.visibilityState === 'hidden') { if (ed.editing) commitText(); flush(); } }; // กล่องข้อความที่พิมพ์ค้างอยู่ก็เก็บด้วย
  document.addEventListener('visibilitychange', ed.onHide); addEventListener('pagehide', ed.onHide);
  build();
  pushBack({ sketch: 1 });
  document.body.classList.add('sk-on');
  layout();
  if (fromEl && !reduced()) zoomFrom(fromEl.getBoundingClientRect());
  else requestAnimationFrame(() => ed.root?.classList.add('in'));
  if (!pr.tipped) setTimeout(() => ed.open && toast('แตะสองนิ้วเพื่อเลิกทำ · กดค้างที่ชิ้นไหนก็ย้ายได้ · แม่แบบ ข้อความ สติกเกอร์อยู่ในปุ่ม "เพิ่ม"'), 900);
  else if (!pr.tipped21) setTimeout(() => ed.open && toast('ใหม่: แตะสองนิ้วเลิกทำ สามนิ้วทำซ้ำ · เลือกชิ้นไหนแล้วมีแถบด้านล่างให้จัดกลุ่ม จัดตำแหน่ง ล็อก หรือครอป'), 900);
  else if (!pr.tipped19) setTimeout(() => ed.open && toast('ใหม่: ปุ่ม "เพิ่ม" แบบ Canva · กดค้างที่ชิ้นไหนก็ย้ายได้ · ข้อความทำตัวหนา จัดกลาง ใส่พื้นสีได้'), 900);
}
onBack(() => { if (!ed.open) return false; closeSketch(true); return true; }, 'sketch');

function build() {
  const b = (cls, name, label, on, extra = {}) => h('button.' + cls, { type: 'button', 'aria-label': label, title: label, html: si(name), onclick: on, ...extra });
  ed.base = h('canvas.sk-base'); ed.ink = h('canvas.sk-ink');
  // กรอบเลือกแบบ Canva: มุม 4 (ย่อขยายคงสัดส่วน) · ขอบ 4 (ยืด) · ปุ่มหมุนใต้กรอบ — ตัวจับเป็นภาพเฉย ๆ แตะจริงคำนวณจากพิกัด (handlesOf)
  ed.selbox = h('div.sk-selbox', { hidden: true }, ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(k => h('i.sk-h', { 'data-h': k })), h('i.sk-rot', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M20 12a8 8 0 11-2.6-5.9"/><path d="M20 4v5h-5"/></svg>' }));
  ed.endA = h('i.sk-end'); ed.endB = h('i.sk-end');
  ed.ends = h('div.sk-ends', { hidden: true }, ed.endA, ed.endB);
  ed.toc = h('div.sk-toc');
  ed.layer = h('div.sk-layer', ed.toc, ed.selbox, ed.ends); // ชั้นเดียวกับหน้ากระดาษ (หน่วยหน้า) — สารบัญแตะได้ · กรอบเลือก · ช่องพิมพ์
  ed.selbar = h('div.sk-selbar', { hidden: true, role: 'toolbar', 'aria-label': 'จัดการสิ่งที่เลือก', onpointerdown: e => e.stopPropagation(), onmousedown: e => { if (ed.editing && e.target.closest('button')) e.preventDefault(); } });
  ed.badge = h('div.sk-badge', { hidden: true });
  ed.zoomB = h('button.sk-zoom', { type: 'button', hidden: true, 'aria-label': 'กลับขนาดเดิม', onclick: () => resetZoom() });
  ed.zpct = h('button.sk-zpct', { type: 'button', 'aria-label': 'กลับ 100%', title: 'กลับ 100%', onclick: () => resetZoom() });
  ed.zbar = h('div.sk-zbar', { role: 'group', 'aria-label': 'ซูม' },
    b('sk-zb', 'minus', 'ซูมออก', () => zoomStep(1 / 1.25)), ed.zpct, b('sk-zb', 'plus', 'ซูมเข้า', () => zoomStep(1.25)), b('sk-zb', 'fit', 'พอดีหน้า', fitPage));
  ed.side = h('aside.sk-side', { hidden: true, 'aria-label': 'ทุกหน้า' });
  ed.sbar = h('i.sk-sbar');
  ed.stage = h('div.sk-stage', ed.base, ed.ink, ed.layer, ed.sbar);
  ed.count = h('b');
  ed.strip = h('div.sk-strip', { hidden: true, role: 'listbox', 'aria-label': 'ทุกหน้า' });
  ed.undoB = b('sk-ib', 'undo', 'เลิกทำ', undo); ed.redoB = b('sk-ib', 'redo', 'ทำซ้ำ', redo);
  ed.prevB = b('sk-pg', 'left', 'หน้าก่อน', () => turn(-1));
  ed.nextB = h('button.sk-pg', { type: 'button', onclick: () => turn(1) });
  ed.opts = h('div.sk-opts', { onmousedown: e => { if (ed.editing && e.target.closest('button')) e.preventDefault(); } }); // แตะสี/ขนาดตอนพิมพ์อยู่ ไม่ให้ช่องพิมพ์หลุด
  ed.tools = h('div.sk-tools', { role: 'toolbar', 'aria-label': 'เครื่องมือ' }, Object.entries(TOOLS).map(([k, l]) =>
    h('button.sk-tool', { type: 'button', 'aria-label': l, title: l, 'data-tool': k, onclick: () => pickTool(k), html: si(TOOL_ICON[k] || k) + `<span>${TOOL_SHORT[k]}</span>` })));
  ed.ins = h('div.sk-ins', { hidden: true, role: 'dialog', 'aria-label': 'เพิ่มลงหน้า', onpointerdown: e => e.stopPropagation() });
  ed.lay = h('div.sk-ins.sk-lay', { hidden: true, role: 'dialog', 'aria-label': 'เลเยอร์', onpointerdown: e => e.stopPropagation() });
  ed.clsCard = h('div.sk-class', { hidden: true, role: 'region', 'aria-label': 'จดตอนครูสอน', onpointerdown: e => e.stopPropagation() });
  ed.memoBar = h('div.sk-memo', { hidden: true, role: 'region', 'aria-label': 'โหมดท่องจำ' });
  ed.memoChip = h('button.sk-memochip', { type: 'button', hidden: true, onclick: () => enterMemo() });
  ed.tplChip = h('button.sk-tplchip', { type: 'button', hidden: true, onclick: () => openInsert('tpl'), html: si('tpl') + '<span>หน้าว่าง · เริ่มจากแม่แบบ</span>' });
  ed.menu = h('div.sk-menu', { hidden: true });
  ed.root = h('div.sk', { id: 'sk', role: 'dialog', 'aria-label': 'สมุด ' + ed.book.title, style: { '--c': ed.book.color } },
    ed.stage, ed.side, ed.selbar, ed.badge, ed.zoomB, ed.zbar,
    h('header.sk-top',
      h('button.sk-ib.sk-close', { type: 'button', 'aria-label': 'กลับ (ดูทุกหน้า)', title: 'กลับ (ดูทุกหน้า)', onclick: () => closeSketch(), html: si('left') }),
      h('div.sk-pages', ed.prevB, h('button.sk-name', { type: 'button', 'aria-label': 'เลือกหน้า', onclick: () => wide() ? toggleSide() : toggleStrip() }, ed.count, h('i', { html: si('down') })), ed.nextB),
      h('span.sk-gap'),
      ed.undoB, ed.redoB, b('sk-ib', 'more', 'ตั้งค่าหน้า', toggleMenu)),
    ed.bottom = h('div.sk-bottom', ed.strip, ed.tplChip, ed.memoBar, ed.clsCard, ed.opts, ed.tools), ed.memoChip,
    ed.menu, ed.ins, ed.lay);
  document.body.append(ed.root);
  bindPointer();
  ed.ro = new ResizeObserver(() => layout());
  ed.ro.observe(ed.stage);
  ed.onKey = e => {
    if (!ed.open || document.querySelector('.confirm')) return;
    if (ed.editing && e.key !== 'Escape') return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (e.key === 'Escape') { if (ed.editing) ed.editing.ta.blur(); else if (ed.crop) endCrop(false); else if (!ed.lay.hidden) closeLayers(); else if (ed.memo) exitMemo(); else if (!ed.ins.hidden) closeInsert(); else if (!ed.menu.hidden) toggleMenu(); else if (!ed.strip.hidden) toggleStrip(); else if (ed.sel) setSel(null); else if (Math.abs(ed.z - 1) > .02) resetZoom(); else closeSketch(); e.preventDefault(); }
    else if (mod && key === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
    else if (mod && key === 'y') { redo(); e.preventDefault(); }
    else if (mod && key === 'c' && ed.sel) { clip = { items: G.copyItems(ed.page, ed.sel), n: 0 }; toast('คัดลอกแล้ว'); e.preventDefault(); }
    else if (mod && key === 'x' && ed.sel) { clip = { items: G.copyItems(ed.page, ed.sel), n: 0 }; selAction('del'); e.preventDefault(); }
    else if (mod && key === 'v' && clip) { pasteClip(); e.preventDefault(); }
    else if (mod && key === 'd' && ed.sel) { selAction('copy'); e.preventDefault(); }
    else if (mod && key === 'a') { selectAll(); e.preventDefault(); }
    else if (mod && key === 'g' && ed.sel) { selAction(e.shiftKey ? 'ungroup' : 'group'); e.preventDefault(); }
    else if (mod && (key === ']' || key === '[') && ed.sel) { selAction(key === ']' ? (e.shiftKey ? 'front' : 'up') : (e.shiftKey ? 'back' : 'down')); e.preventDefault(); }
    else if (mod && (e.key === '=' || e.key === '+')) { zoomStep(1.25); e.preventDefault(); }
    else if (mod && e.key === '-') { zoomStep(1 / 1.25); e.preventDefault(); }
    else if (mod && e.key === '0') { resetZoom(); e.preventDefault(); }
    else if (ed.sel && e.key.startsWith('Arrow')) { nudge(e.key, e.shiftKey ? 20 : 2); e.preventDefault(); }
    else if (e.key === 'ArrowRight') turn(1);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'ArrowDown' || e.key === 'PageDown') scrollBy(e.key === 'ArrowDown' ? 80 : ed.sh * .8);
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') scrollBy(e.key === 'ArrowUp' ? -80 : -ed.sh * .8);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel) selAction('del');
  };
  document.addEventListener('keydown', ed.onKey);
  paintChrome();
}

/* ---------- มุมมอง: ผืนวาดเท่าจอ · หน้ากระดาษเลื่อน/ซูมอยู่ข้างใต้ ---------- */
const sc = () => ed.k * ed.z; // px บนจอต่อ 1 หน่วยหน้ากระดาษ
function layout() {
  if (!ed.open) return;
  const W = ed.stage.clientWidth, Hs = ed.stage.clientHeight;
  if (W <= 0 || Hs <= 0) return;
  ed.sw = W; ed.sh = Hs;
  ed.lpad = sideOn() ? 176 : 0; // จอใหญ่: แผงทุกหน้าทางซ้าย กระดาษอยู่กลางพื้นที่ที่เหลือ
  ed.k = Math.min(W - ed.lpad - (ed.lpad ? 24 : 0), 900) / PW;
  paintSide();
  ed.dpr = Math.min(3, devicePixelRatio || 1);
  for (const c of [ed.base, ed.ink]) { c.width = Math.round(W * ed.dpr); c.height = Math.round(Hs * ed.dpr); }
  fitH();
  setView(ed.z, ed.vx, ed.vy);
  clearInk();
  if (ed.editing) { placeTA(); keepTAInView(); }
}
/** หน้าต้องยาวอย่างน้อยเต็มจอ */
function fitH() { ed.H = Math.max(pageH(ed.page), Math.ceil((ed.sh - BOTTOM_ROOM * .3) / ed.k)); }
const ZMIN = .3, ZMAX = 4;
function clampView(z, vx, vy) {
  const s = ed.k * z, pw = PW * s, ph = ed.H * s, L = ed.lpad || 0, aw = ed.sw - L;
  vx = pw <= aw ? L + (aw - pw) / 2 : Math.max(ed.sw - pw, Math.min(L, vx));
  // ซูมออก (ต่ำกว่า 100%) = เห็นทั้งหน้าลอยบนโต๊ะ มีที่ว่างพ้นแถบปุ่มบน/ล่าง
  const top = z < .999 ? 76 : 0, bot = z < .999 ? 104 : botRoom();
  vy = ph + top + bot <= ed.sh ? Math.max(top, (ed.sh - ph) / 2) : Math.max(ed.sh - ph - bot, Math.min(top, vy));
  return [vx, vy];
}
function setView(z, vx, vy) {
  z = Math.max(ZMIN, Math.min(ZMAX, z));
  [vx, vy] = clampView(z, vx, vy);
  const moved = vy !== ed.vy;
  Object.assign(ed, { z, vx, vy });
  const s = sc();
  ed.layer.style.transform = `translate(${vx}px, ${vy}px) scale(${s})`;
  ed.layer.style.setProperty('--inv', String(1 / s));
  ed.layer.style.height = ed.H + 'px';
  ed.zoomB.hidden = Math.abs(z - 1) <= .02;
  ed.zoomB.innerHTML = si('zoom') + `<span>${Math.round(z * 100)}%</span>`;
  ed.zpct.textContent = Math.round(z * 100) + '%';
  scrollbar(moved);
  requestRedraw();
  if (ed.sel) showSel(); else placeEditBar();
}
function scrollbar(flash) {
  const ph = ed.H * sc();
  if (ph <= ed.sh + 2) { ed.sbar.hidden = true; return; }
  ed.sbar.hidden = false;
  const th = Math.max(36, ed.sh * ed.sh / (ph + BOTTOM_ROOM)), max = ph + BOTTOM_ROOM - ed.sh;
  ed.sbar.style.height = th + 'px';
  ed.sbar.style.transform = `translateY(${(-ed.vy / max) * (ed.sh - th)}px)`;
  if (flash) { ed.sbar.classList.add('show'); clearTimeout(ed.sbarT); ed.sbarT = setTimeout(() => ed.sbar.classList.remove('show'), 700); }
}
/** เลื่อนมุมมองไปทีละนิดแบบนุ่ม ๆ (z, vx, vy ปลายทาง) */
function glide(z, vx, vy, ms = 260) {
  if (reduced()) return setView(z, vx, vy);
  const a = { z: ed.z, vx: ed.vx, vy: ed.vy }, t0 = performance.now();
  cancelAnimationFrame(ed.glideR);
  const f = now => {
    const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
    setView(a.z + (z - a.z) * e, a.vx + (vx - a.vx) * e, a.vy + (vy - a.vy) * e);
    if (t < 1) ed.glideR = requestAnimationFrame(f);
  };
  ed.glideR = requestAnimationFrame(f);
}
function scrollBy(dy) { glide(ed.z, ed.vx, ed.vy - dy, 220); }
function resetZoom() {
  const cy = Math.min(ed.H, Math.max(0, (ed.sh / 2 - ed.vy) / sc())); // คงจุดกลางจอไว้
  glide(1, 0, ed.sh / 2 - cy * ed.k);
}
/** ซูมเข้า/ออกทีละขั้น รอบกลางจอ */
function zoomStep(f) {
  const z = Math.max(ZMIN, Math.min(ZMAX, ed.z * f)), s = ed.k * z, L = ed.lpad || 0;
  const ux = ((ed.sw + L) / 2 - ed.vx) / sc(), uy = (ed.sh / 2 - ed.vy) / sc();
  glide(Math.abs(z - 1) < .04 ? 1 : z, (ed.sw + L) / 2 - ux * s, ed.sh / 2 - uy * s, 200);
}
/** พอดีหน้า: เห็นทั้งหน้าในจอ */
function fitPage() {
  const z = Math.max(ZMIN, Math.min(1, (ed.sh - 190) / (ed.H * ed.k)));
  glide(z, 0, 76);
}
function requestRedraw() { if (ed.rr) return; ed.rr = requestAnimationFrame(() => { ed.rr = 0; redraw(); }); }
const setT = ctx => { const s = sc() * ed.dpr; ctx.setTransform(s, 0, 0, s, ed.vx * ed.dpr, ed.vy * ed.dpr); return ctx; };
function redraw() {
  if (!ed.open || !ed.k) return;
  const ctx = ed.base.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = DESK; ctx.fillRect(0, 0, ed.base.width, ed.base.height);
  setT(ctx);
  if (PW * sc() < ed.sw - 2) { // กระดาษไม่เต็มจอ (ซูมออก/จอใหญ่) = เงาใต้กระดาษ
    ctx.save(); ctx.shadowColor = 'rgba(11,27,77,.18)'; ctx.shadowBlur = 28 * ed.dpr; ctx.shadowOffsetY = 6 * ed.dpr;
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, PW, ed.H); ctx.restore();
  }
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, PW, ed.H); ctx.clip();
  drawPage(ctx, ed.page, 1 / sc(), { hide: ed.editing?.id, onImg: requestRedraw, H: ed.H, view: [-ed.vy / sc() - 60, (ed.sh - ed.vy) / sc() + 60] });
  if (ed.memo) drawMemo(ctx);
  if (ed.crop) drawCropGhost(ctx);
  ctx.restore();
}
function clearInk() { const ctx = ed.ink.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ed.ink.width, ed.ink.height); return setT(ctx); }
/** เขียนใกล้ท้ายหน้า → หน้ายาวขึ้นอีก (เหมือนแอปโน้ต) */
function grow(y) {
  if (y < ed.H - 420) return;
  ed.H = Math.ceil((y + 1100) / 100) * 100;
  ed.page = { ...ed.page, h: ed.H };
  setView(ed.z, ed.vx, ed.vy);
}

/* ---------- แถบเครื่องมือ ---------- */
function paintChrome() {
  const list = pagesNow(), n = list.length, i = ed.idx;
  put(ed.count, `${i + 1} / ${n}`);
  ed.prevB.disabled = i === 0;
  const last = i === n - 1;
  ed.nextB.innerHTML = si(last ? 'plus' : 'right');
  ed.nextB.setAttribute('aria-label', last ? 'เพิ่มหน้าใหม่' : 'หน้าถัดไป'); ed.nextB.title = ed.nextB.getAttribute('aria-label');
  ed.nextB.classList.toggle('add', last);
  const hs = ed.hist.get(ed.page.id);
  ed.undoB.disabled = !hs?.u.length; ed.redoB.disabled = !hs?.r.length;
  ed.tools.querySelectorAll('.sk-tool').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.tool === ed.tool || x.dataset.tool === 'add' && !ed.ins.hidden)));
  ed.tplChip.hidden = !G.isBlank(ed.page) || !!ed.page.cover || !ed.ins.hidden;
  ed.tools.style.setProperty('--pen', col('pen')); ed.tools.style.setProperty('--hl', ed.color.hl);
  ed.root.classList.toggle('dark-paper', isDark());
  ed.root.dataset.tool = ed.tool;
  paintMemoChip();
  if (!ed.strip.hidden) paintStrip();
  paintSide();
  paintToc();
  paintOpts();
}
function paintOpts() {
  const t = ed.tool, kids = [];
  const seg = (list, cur, on, cls = '') => h('div.sk-seg' + cls, list.map(([k, l, ic]) =>
    h('button', { type: 'button', 'aria-label': l, title: l, 'aria-pressed': String(cur === k), html: si(ic || k), onclick: () => { on(k); paintOpts(); } })));
  if (t === 'shape') {
    kids.push(seg(Object.entries(SHAPES), ed.shape, k => { ed.shape = k; setSel(null); }, '.sk-kinds')); // เลือกแบบใหม่ = กำลังจะวาดชิ้นใหม่
    kids.push(lineish(ed.shape) ? seg(STYLES, ed.lstyle, k => { ed.lstyle = k; }) : seg(FILLS, ed.fill, k => { ed.fill = k; }));
  }
  if (['pen', 'hl', 'shape', 'text'].includes(t)) {
    const pal = palOf(t), cur = col(t);
    const set = c => { bag(t)[t] = c; if (ed.editing && t === 'text') { ed.editing.t.c = c; ed.editing.ta.style.color = c; ed.editing.ta.focus({ preventScroll: true }); } paintChrome(); };
    const own = !pal.includes(cur);
    const picker = h('input', { type: 'color', value: own ? cur : pal[0], 'aria-label': 'เลือกสีเอง', oninput: e => set(e.target.value) });
    kids.push(h('div.sk-colors', pal.map(c => h('button', { type: 'button', 'aria-label': 'สี ' + c, 'aria-pressed': String(cur === c), style: { '--sw': c }, onclick: () => set(c) })),
      h('label.sk-own' + (own ? '.on' : ''), { title: 'เลือกสีเอง', style: own ? { '--sw': cur } : null }, picker)));
  }
  if (['pen', 'hl', 'shape', 'text', 'eraser'].includes(t)) {
    const key = t === 'shape' ? 'pen' : t, sz = G.SIZES[key];
    kids.push(h('div.sk-sizes', sz.map((v, i) => h('button', { type: 'button', 'aria-label': ['เล็ก', 'กลาง', 'ใหญ่'][i], 'aria-pressed': String(ed.size[t] === i),
      onclick: () => { ed.size[t] = i; if (ed.editing && t === 'text') { ed.editing.t.s = v; placeTA(); ed.editing.ta.focus({ preventScroll: true }); } paintOpts(); } },
      h('i', { style: { '--d': (t === 'text' ? [9, 13, 18] : t === 'eraser' ? [8, 13, 19] : t === 'hl' ? [8, 12, 17] : [4, 7, 11])[i] + 'px', '--sw': t === 'eraser' ? '#fff' : col(t) } })))));
  }
  if (t === 'lasso' && !ed.sel) kids.push(h('p.sk-hint', 'แตะชิ้นไหนก็จับได้ · วนรอบเพื่อเลือกหลายชิ้น')); // เลือกอยู่ = ซ่อนแถบ ไม่บังปุ่มหมุน
  if (t === 'eraser') kids.push(h('p.sk-hint.sm', 'ลากผ่านเส้นไหน ลบทั้งเส้น'));
  if (t === 'text') kids.push(h('p.sk-hint.sm.tip', 'แตะตรงไหนก็พิมพ์ได้'));
  if (t === 'shape') kids.push(h('p.sk-hint.tip', lineish(ed.shape) ? 'ลากจากรูปทรงหนึ่งไปอีกรูป เส้นจะเกาะและย้ายตาม' : 'ลากเพื่อวาด หรือแตะเพื่อวางขนาดพอดี'));
  put(ed.opts, kids);
  ed.opts.dataset.tool = t;
}
async function pickTool(k) {
  if (ed.editing) commitText();
  if (k === 'add') return ed.ins.hidden ? openInsert() : closeInsert();
  closeInsert();
  if (k !== 'lasso') setSel(null);
  ed.tool = k; paintChrome();
}

/** หน้าปก: แถวสารบัญแตะแล้วพลิกไปหน้านั้น */
function paintToc() {
  const info = ed.page.cover && coverInfo(ed.page);
  put(ed.toc, info ? coverLayout(info).rows.map(r => h('a', { href: '#', role: 'button', style: { top: r.y - 18 + 'px' }, 'aria-label': `ไปหน้า ${r.n}${r.title ? ' ' + r.title : ''}`,
    onclick: e => { e.preventDefault(); turnTo(pagesNow().findIndex(p => p.id === r.id)); } })) : '');
}

/** ปุ่ม "เลิกทำ" ในข้อความลอย: คืนหน้าที่เพิ่งทำ ไม่ใช่หน้าที่เปิดอยู่ตอนกด (0.73.0 เดิมพลิกหน้าแล้วกด = ลบเส้นของหน้าอื่น · ปิดสมุดแล้วกด = พัง)
 *  เรียกหลัง remember() ก่อนเปลี่ยน ed.page */
function undoHere() {
  const id = ed.page.id, hs = ed.hist.get(id), was = hs?.u.at(-1);
  return async () => {
    if (!was) return;
    const open = ed.open && ed.hist.get(id) === hs; // สมุดเล่มเดิมที่ยังเปิดอยู่ (ปิดแล้วเปิดใหม่ = ประวัติคนละชุด ใช้ปุ่มเลิกทำของมันไม่ได้)
    if (open && ed.page?.id === id) { if (hs.u.at(-1) === was) return undo(); hs.u.push(snap(ed.page)); ed.page = { ...ed.page, ...was }; setSel(null); return changed(); }
    const here = ed.open && ed.page?.id === id; if (here) await flush();
    const p = S().pages.find(x => x.id === id); if (!p) return toast('หน้านี้ถูกลบไปแล้ว');
    try {
      const saved = await app.store.savePage({ ...p, ...was }, true);
      if (here && ed.page?.id === id) { remember(); ed.savedPage = ed.page = G.settleZ(G.norm(saved)); setSel(null); redraw(); paintChrome(); }
      else if (open) { if (hs.u.at(-1) === was) hs.u.pop(); else hs.u.push(snap(p)); } // วาดเพิ่มหลังล้าง = ยังกดเลิกทำกลับไปเอาได้
      toast('คืนหน้านั้นให้แล้ว'); } catch (e) { toast(saveError(e)); }
  };
}
/* ---------- ประวัติ (เลิกทำ/ทำซ้ำ) แยกตามหน้า ---------- */
const snap = p => ({ strokes: p.strokes.slice(), texts: p.texts.map(t => ({ ...t })), imgs: p.imgs.map(i => ({ ...i })), shapes: (p.shapes || []).map(o => ({ ...o })), lines: (p.lines || []).map(l => ({ ...l })) });
function remember() {
  let hs = ed.hist.get(ed.page.id);
  if (!hs) ed.hist.set(ed.page.id, hs = { u: [], r: [] });
  hs.u.push(snap(ed.page)); if (hs.u.length > 100) hs.u.shift();
  hs.r = [];
}
function undo() { step('u', 'r'); }
function redo() { step('r', 'u'); }
function step(from, to) {
  if (ed.crop) { endCrop(false); return; } // 0.53.68 เลิกทำตอนครอป = ยกเลิกครอปเฉย ๆ (ไม่ยุ่งกองเลิกทำ/ทำซ้ำ)
  if (ed.editing) commitText();
  const hs = ed.hist.get(ed.page.id);
  if (!hs?.[from].length) return;
  hs[to].push(snap(ed.page));
  ed.page = { ...ed.page, ...hs[from].pop() };
  setSel(null); changed();
}
function changed() { ed.page = G.settleZ(ed.page); redraw(); paintChrome(); queueSave(); } // 0.22.7: ของใหม่ขึ้นชั้นบนสุด
function queueSave() { clearTimeout(ed.saveT); ed.saveT = setTimeout(flush, 150); } // ปิดแท็บทันทีหลังวาด ตัวเก็บตอนปิดทำไม่ทัน → รอให้สั้นที่สุดที่ไม่กวนการลากเส้นต่อ
// 0.53.68 บันทึกพลาด = แจ้ง + คืน false (ไม่โยนต่อ) → ไม่มี rejection ลอย ๆ จากตัวหน่วงเวลา · ของยังค้างในหน้า รอบันทึกรอบหน้า
async function flush(notify = false) {
  clearTimeout(ed.saveT);
  while (ed.saving) await ed.saving.catch(() => {});
  if (!ed.page || ed.page === ed.savedPage) return true;
  const sent = ed.page;
  ed.saving = app.store.savePage(sent, notify, ed.savedPage);
  try {
    const saved = await ed.saving;
    ed.savedPage = ed.page === sent ? saved : sent;
    if (ed.page === sent) ed.page = saved;
    return true;
  } catch (e) {
    console.warn('savePage', e);
    if (ed.open) toast('บันทึกหน้านี้ไม่สำเร็จ · ลองอีกครั้ง');
    return false;
  } finally { ed.saving = null; }
}

/* ---------- นิ้ว/ปากกา/เมาส์ ----------
   นิ้วเดียว/ปากกา/เมาส์ = ใช้เครื่องมือ · สองนิ้ว = เลื่อนขึ้นลง / ถ่างซูม / ปัดซ้ายขวาเปลี่ยนหน้า
   ถ้าใช้ปากกาสไตลัสอยู่ นิ้วเดียว = เลื่อนแทน (มือแตะจอไม่เป็นเส้น)
   0.14: เครื่องมือเลือก = แตะชิ้นไหนก็จับย้ายได้ทันที · มือจับย่อขยาย/หมุน · ย้ายแล้วมีเส้นช่วยจัดแนว (ชิดขอบ/กลางชิ้นอื่น/กลางหน้า) */
const one = ({ k, o }) => ({ ...G.emptySel(), [k]: [o.id] });
function bindPointer() {
  const el = ed.stage, ptrs = new Map();
  let g = null; // ท่าที่กำลังทำ
  let two = null, raf = 0;
  const at = e => { const r = el.getBoundingClientRect(), s = sc(); return [(e.clientX - r.left - ed.vx) / s, (e.clientY - r.top - ed.vy) / s, e.pointerType === 'pen' ? (e.pressure || .5) : null, e.timeStamp]; };
  const center = () => { const v = [...ptrs.values()]; return { cx: v.reduce((s, p) => s + p.x, 0) / v.length, cy: v.reduce((s, p) => s + p.y, 0) / v.length, d: v.length > 1 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0 }; };
  const EDITS = ['move', 'size', 'rot', 'end'];
  const cancel = () => {
    clearTimeout(g?.hold);
    if (g && !EDITS.includes(g.kind)) clearInk();
    if (g && EDITS.includes(g.kind) && g.base) { ed.page = g.base; clearInk(); redraw(); showSel(); }
    if (g?.kind === 'erase' && g.saved) changed();
    badge(null); g = null;
  };
  const live = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paintLive(); }); };
  function anchors(ctx, x, y, hot) {
    const S = sc(), R = 90 / S;
    for (const o of ed.page.shapes) {
      const b = G.itemBox(ed.page, 'shapes', o);
      if (x < b.x0 - R || x > b.x1 + R || y < b.y0 - R || y > b.y1 + R) continue;
      for (const side of ['n', 'e', 's', 'w']) {
        const a = G.anchorOf(o, side), on = hot && hot.to === o.id && hot.side === side;
        ctx.beginPath(); ctx.arc(a.x, a.y, (on ? 8 : 6) / S, 0, 7);
        ctx.fillStyle = on ? '#0A6CF1' : '#fff'; ctx.fill(); ctx.lineWidth = 2 / S; ctx.strokeStyle = '#0A6CF1'; ctx.stroke();
      }
    }
  }
  function paintLive() {
    if (!g) return;
    const ctx = clearInk();
    const S = sc(), dk = isDark();
    if (g.kind === 'ink') { drawStroke(ctx, g.s, dk); if (g.obj?.type === 'line') anchors(ctx, g.obj.b.x, g.obj.b.y, g.obj.hot); }
    else if (g.kind === 'newshape') drawShape(ctx, { k: ed.shape, ...dragBox(g), c: col('shape'), f: ed.fill, sw: G.SIZES.pen[ed.size.shape] }, dk);
    else if (g.kind === 'newline') { drawLine(ctx, ed.page, newLine(g)); anchors(ctx, g.px, g.py, g.hot); }
    else if (g.kind === 'end') anchors(ctx, g.px, g.py, g.hot);
    else if (g.kind === 'move' && (g.gx != null || g.gy != null)) {
      ctx.save(); ctx.strokeStyle = GUIDE; ctx.lineWidth = 1.4 / S; ctx.setLineDash([6 / S, 4 / S]);
      const top = -ed.vy / S, bot = (ed.sh - ed.vy) / S;
      if (g.gx != null) { ctx.beginPath(); ctx.moveTo(g.gx, top); ctx.lineTo(g.gx, bot); ctx.stroke(); }
      if (g.gy != null) { ctx.beginPath(); ctx.moveTo(0, g.gy); ctx.lineTo(PW, g.gy); ctx.stroke(); }
      ctx.restore();
    }
    else if (g.kind === 'erase') { ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, 7); ctx.fillStyle = dk ? 'rgba(255,255,255,.12)' : 'rgba(11,27,77,.08)'; ctx.fill(); ctx.lineWidth = 1.5 / S; ctx.strokeStyle = dk ? 'rgba(255,255,255,.6)' : 'rgba(11,27,77,.45)'; ctx.stroke(); }
    else if (g.kind === 'loop') { ctx.beginPath(); ctx.moveTo(g.p[0], g.p[1]); for (let i = 2; i < g.p.length; i += 2) ctx.lineTo(g.p[i], g.p[i + 1]); ctx.setLineDash([8 / S, 6 / S]); ctx.lineWidth = 1.8 / S; ctx.strokeStyle = dk ? '#74C0FC' : '#0A6CF1'; ctx.stroke(); ctx.fillStyle = 'rgba(10,108,241,.06)'; ctx.fill(); }
  }
  // ท่าเลื่อน/ซูม (สองนิ้ว หรือนิ้วเดียวตอนใช้สไตลัส) — ปล่อยแล้วไหลต่อนิด ๆ
  function panStart() {
    cancelAnimationFrame(ed.glideR); cancelAnimationFrame(ed.flingR);
    const q = center(), r = el.getBoundingClientRect();
    two = { ...q, c0x: q.cx, c0y: q.cy, d0: q.d || 1, z0: ed.z, vx0: ed.vx, vy0: ed.vy, ux: (q.cx - r.left - ed.vx) / sc(), uy: (q.cy - r.top - ed.vy) / sc(), rl: r.left, rt: r.top, mode: null, n: ptrs.size, hist: [] };
  }
  function panMove() {
    const q = center(), dx = q.cx - two.c0x, dy = q.cy - two.c0y, ratio = two.n > 1 && ptrs.size > 1 ? q.d / two.d0 : 1;
    if (!two.mode) {
      if (Math.abs(ratio - 1) > .08) two.mode = 'zoom';
      else if (Math.hypot(dx, dy) > 10) two.mode = Math.abs(dx) > Math.abs(dy) * 1.2 && ed.z <= 1.001 && two.n > 1 ? 'swipe' : 'pan';
    }
    two.hist.push([performance.now(), q.cx, q.cy]); if (two.hist.length > 6) two.hist.shift();
    if (two.mode === 'zoom') { const z = Math.max(ZMIN, Math.min(ZMAX, two.z0 * ratio)), s = ed.k * z; setView(z, q.cx - two.rl - two.ux * s, q.cy - two.rt - two.uy * s); }
    else if (two.mode === 'pan') setView(ed.z, two.vx0 + dx, two.vy0 + dy);
    else if (two.mode === 'swipe') ed.stage.style.setProperty('--drag', Math.max(-70, Math.min(70, dx / 3)) + 'px');
    two.last = q;
  }
  function panEnd() {
    const t = two; two = null;
    ed.stage.style.removeProperty('--drag');
    if (t.mode === 'swipe') { const dx = (t.last?.cx ?? t.c0x) - t.c0x; if (Math.abs(dx) > 50) turn(dx < 0 ? 1 : -1); return; }
    if (t.mode === 'zoom' && Math.abs(ed.z - 1) < .08) { resetZoom(); return; }
    if (t.mode === 'pan' && t.hist.length > 2 && !reduced()) { // ไหลต่อ
      const [a, b] = [t.hist[0], t.hist[t.hist.length - 1]], dt = Math.max(16, b[0] - a[0]);
      let vx = (b[1] - a[1]) / dt * 16, vy = (b[2] - a[2]) / dt * 16;
      if (performance.now() - b[0] > 80) return;
      const f = () => { vx *= .93; vy *= .93; setView(ed.z, ed.vx + vx, ed.vy + vy); if (Math.hypot(vx, vy) > .4) ed.flingR = requestAnimationFrame(f); };
      if (Math.hypot(vx, vy) > 2) ed.flingR = requestAnimationFrame(f);
    }
    if (t.mode === 'pen-swipe') return;
    // 0.21 แตะสองนิ้ว = เลิกทำ · แตะสามนิ้ว = ทำซ้ำ (แบบ GoodNotes/Procreate)
    if (!t.mode && t.n >= 2 && t.t0 && performance.now() - t.t0 < 380 && !ed.memo) {
      const hs = ed.hist.get(ed.page.id);
      if (t.three) { if (hs?.r.length) { redo(); toast('ทำซ้ำแล้ว (แตะสามนิ้ว)'); } }
      else if (hs?.u.length) { undo(); toast('เลิกทำแล้ว (แตะสองนิ้ว)', { label: 'ทำซ้ำ', run: redo }); }
      return;
    }
    if (!t.mode && ed.memo && t.n === 1) { memoTap((t.c0x - t.rl - ed.vx) / sc(), (t.c0y - t.rt - ed.vy) / sc()); return; }
    // นิ้วเดียวตอนใช้สไตลัส: ปัดแรง ๆ ซ้ายขวา = เปลี่ยนหน้า
    if (t.n === 1 && ed.z <= 1.001 && t.last) { const dx = t.last.cx - t.c0x, dy = t.last.cy - t.c0y; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) turn(dx < 0 ? 1 : -1); }
  }

  el.addEventListener('pointerdown', e => {
    if (ed.busy || e.target.closest('.sk-ta, .sk-toc a')) return;
    if (e.pointerType === 'pen') ed.penSeen = true;
    // 0.53.68 กันฝ่ามือ: ใช้ปากกาอยู่ นิ้ว/ฝ่ามือที่แตะตอนปากกาจิ้มจอ = ไม่นับ (ไม่ตัดเส้น) · ปากกาลงตอนฝ่ามือวางค้าง = ทิ้งฝ่ามือ ปากกาเขียนได้
    if (ed.penSeen && e.pointerType === 'touch' && [...ptrs.values()].some(p => p.type === 'pen')) return;
    if (e.pointerType === 'pen' && ptrs.size) {
      for (const [id, p] of ptrs) if (p.type === 'touch') ptrs.delete(id);
      if (two && !ptrs.size) { two = null; ed.stage.style.removeProperty('--drag'); }
    }
    ed.gesture = true;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    el.setPointerCapture?.(e.pointerId);
    if (!ed.menu.hidden) toggleMenu();
    if (!ed.strip.hidden) toggleStrip();
    if (!ed.ins.hidden) closeInsert();
    cancelAnimationFrame(ed.flingR);
    if (ptrs.size === 2) { cancel(); panStart(); two.t0 = performance.now(); return; }
    if (ptrs.size > 2) { if (two) two.three = true; return; }
    if (ed.memo) { panStart(); return; } // โหมดท่องจำ: นิ้วเดียว = เลื่อน · แตะ = เปิด/ปิดแถบ (ตอนปล่อย)
    if (ed.penSeen && e.pointerType === 'touch') { panStart(); return; }
    if (ed.editing) { commitText(); if (ed.tool === 'text') return; }
    e.preventDefault();
    start(at(e), e);
  });
  el.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (two) { panMove(); return; }
    if (!g) return;
    const evs = g.kind === 'ink' ? e.getCoalescedEvents?.() || [e] : [e];
    for (const ev of evs.length ? evs : [e]) move(at(ev), e);
    live();
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (!ptrs.size) setTimeout(() => { ed.gesture = false; keepSelVisible(); }, 0);
    // 0.53.68 ถ่างซูมแล้วยกนิ้วไม่พร้อมกัน → ตั้งจุดเริ่มใหม่จากนิ้วที่เหลือ (ไม่เด้งกลับขนาดเดิม) · ปัดเปลี่ยนหน้าไม่ต้อง
    if (two) { if (!ptrs.size) panEnd(); else if (two.mode !== 'swipe') { const { mode, n, t0, three } = two; panStart(); Object.assign(two, { mode, n, t0, three }); } return; }
    if (e.type === 'pointercancel') { cancel(); return; }
    if (g) end(at(e), e);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  // ล้อเมาส์ = เลื่อน · ctrl/ถ่างบนทัชแพด = ซูม
  ed.root.addEventListener('wheel', e => {
    if (e.target.closest('.sk-strip, .sk-menu, .sk-side')) return;
    e.preventDefault();
    cancelAnimationFrame(ed.glideR);
    const r = el.getBoundingClientRect();
    if (e.ctrlKey) {
      const z = Math.max(ZMIN, Math.min(ZMAX, ed.z * Math.exp(-e.deltaY * .01))), s = ed.k * z;
      const ux = (e.clientX - r.left - ed.vx) / sc(), uy = (e.clientY - r.top - ed.vy) / sc();
      setView(z, e.clientX - r.left - ux * s, e.clientY - r.top - uy * s);
      clearTimeout(ed.wheelT); ed.wheelT = setTimeout(() => { if (Math.abs(ed.z - 1) < .05 && ed.z !== 1) resetZoom(); }, 200);
    } else setView(ed.z, ed.vx - e.deltaX, ed.vy - e.deltaY);
  }, { passive: false });

  function start([x, y, pr, ts], e) {
    const t = ed.tool;
    // จับกรอบ/มือจับของสิ่งที่เลือกอยู่ (ทุกเครื่องมือที่ไม่ใช่การเขียน)
    // 0.19 จับกรอบได้ทุกเครื่องมือ (เลือกมาจากการกดค้าง) · ปากกาแตะนอกกรอบ = แค่ยกเลิกการเลือก ไม่เกิดจุดหมึก
    if (ed.crop) { g = grabSel(x, y, e) || { kind: 'none' }; return; }
    if (ed.sel && t !== 'eraser') {
      const h = grabSel(x, y, e); if (h) { g = h; return; }
      if (t === 'pen' || t === 'hl') { setSel(null); g = { kind: 'none' }; return; }
    }
    if (t === 'pen' || t === 'hl') {
      g = { kind: 'ink', real: pr != null, ts, s: { id: G.pid('s'), t, c: col(t), w: G.SIZES[t][ed.size[t]], p: [x, y, pr ?? .62] } }; live();
      armHold();
    } else if (t === 'shape') {
      setSel(null);
      if (lineish(ed.shape)) { const a = G.snapEnd(ed.page, x, y, 26 / sc()); g = { kind: 'newline', x0: x, y0: y, a: a ? { x: a.x, y: a.y, to: a.to, side: a.side } : { x, y }, b: { x, y }, px: x, py: y }; }
      else g = { kind: 'newshape', x0: x, y0: y, x1: x, y1: y };
      live();
    }
    else if (t === 'eraser') { g = { kind: 'erase', x, y, r: G.SIZES.eraser[ed.size.eraser], saved: false }; eraseAt(); live(); }
    else if (t === 'text') g = { kind: 'tap', x, y };
    else if (t === 'lasso') {
      const hit = G.hitItem(ed.page, x, y, (e.pointerType === 'touch' ? 16 : 10) / sc(), textH);
      if (hit) {
        if (e.shiftKey && ed.sel) { const s = { ...ed.sel, [hit.k]: [...(ed.sel[hit.k] || []), hit.o.id] }; setSel(G.expandGroups(ed.page, s)); }
        else if (!(ed.sel && G.selCount(ed.sel) > 1 && ed.sel[hit.k]?.includes(hit.o.id))) setSel(G.expandGroups(ed.page, one(hit)));
        g = moveG(x, y); g.fresh = true;
      } else { setSel(null); g = { kind: 'loop', p: [x, y] }; }
    }
  }
  /** จุดที่แตะโดนกรอบเลือกตรงไหน → ท่าที่จะทำ (ย้าย/ย่อขยาย/หมุน/ลากปลายเส้น) หรือ null */
  function grabSel(x, y, e) {
    const f = selFrame(); if (!f) return null;
    if (G.isLocked(ed.page, ed.sel)) return null; // ล็อกอยู่ = จับไม่ได้
    const R = (e.pointerType === 'touch' ? 26 : 16) / sc();
    if (f.line) {
      for (const w of ['a', 'b']) { const p = G.endOf(ed.page, f.line[w]); if (Math.hypot(p.x - x, p.y - y) < R) return { kind: 'end', w, id: f.line.id, base: ed.page, px: x, py: y }; }
      return G.nearLine(ed.page, f.line, x, y, R * .7) ? moveG(x, y) : null;
    }
    for (const hd of handlesOf(f)) if (Math.hypot(hd.x - x, hd.y - y) < R && !(ed.crop && hd.name === 'rot'))
      return hd.name === 'rot' ? { kind: 'rot', base: ed.page, f, a0: Math.atan2(y - f.cy, x - f.cx) } : { kind: 'size', base: ed.page, f, hx: hd.hx, hy: hd.hy };
    if (ed.crop) return { kind: 'none' }; // ครอปอยู่: กลางรูปไม่ย้าย
    const [lx, ly] = G.rotP(x, y, f.cx, f.cy, -f.r), pad = 8 / sc();
    return Math.abs(lx - f.cx) <= f.w / 2 + pad && Math.abs(ly - f.cy) <= f.h / 2 + pad ? moveG(x, y) : null;
  }
  function moveG(x, y) {
    const box = G.selBox(ed.page, ed.sel, textH);
    return { kind: 'move', x0: x, y0: y, base: ed.page, box, guides: snapTargets(box), wasOne: G.selCount(ed.sel) === 1 };
  }
  // ค้างปากกาไว้ครู่หนึ่ง → ลายมือกลายเป็นรูปทรงเป๊ะ (เส้นตรง วงกลม สี่เหลี่ยม สามเหลี่ยม ข้าวหลามตัด) — กลายเป็นชิ้นงานที่ปรับได้
  function armHold() { clearTimeout(g.hold); g.hold = setTimeout(snapShape, 520); }
  function snapShape() {
    if (g?.kind !== 'ink' || g.s.sh) return;
    if (holdPick()) return;
    if (g.s.t !== 'pen') return;
    const r = G.recognize(g.s.p);
    if (!r) return;
    g.s = { ...g.s, sh: 1, p: r.p };
    if (r.kind === 'line') {
      const [[ax, ay], [bx, by]] = r.ends, tol = 30 / sc(), A = G.snapEnd(ed.page, ax, ay, tol), B = G.snapEnd(ed.page, bx, by, tol, A?.to);
      const E = (s, x, y) => s ? { x: s.x, y: s.y, to: s.to, side: s.side } : { x, y };
      g.obj = { type: 'line', a: E(A, ax, ay), b: E(B, bx, by), hot: B };
      g.s.p = [...(A ? [A.x, A.y] : [ax, ay]), .5, ...(B ? [B.x, B.y] : [bx, by]), .5];
    } else if (['circle', 'rect', 'diamond'].includes(r.kind) || r.kind === 'triangle' && r.upright) {
      const { x0, y0, x1, y1 } = r.box;
      g.obj = { type: 'shape', k: r.kind, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      g.s.p = r.kind === 'triangle' ? [ (x0 + x1) / 2, y0, .5, x1, y1, .5, x0, y1, .5, (x0 + x1) / 2, y0, .5 ] : g.s.p;
    }
    navigator.vibrate?.(12);
    ed.stage.classList.remove('snap'); void ed.stage.offsetWidth; ed.stage.classList.add('snap');
    live();
  }
  /** 0.19 กดค้างนิ่ง ๆ บนชิ้นไหน (ตอนถือปากกา/ปากกาเน้น) = จับชิ้นนั้น ลากย้ายต่อได้เลย แบบ Canva/GoodNotes */
  function holdPick() {
    const p = g.s.p;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    if (Math.max(x1 - x0, y1 - y0) * sc() > 8) return false;
    const hit = G.hitItem(ed.page, p[0], p[1], 18 / sc(), textH);
    if (!hit) return false;
    clearInk(); setSel(G.expandGroups(ed.page, one(hit)));
    g = moveG(p[0], p[1]); g.fresh = true;
    navigator.vibrate?.(14);
    return true;
  }
  function move([x, y, pr, ts], e) {
    if (!g) return;
    if (g.kind === 'ink') {
      if (g.s.sh) return; // กลายเป็นรูปทรงแล้ว
      const p = g.s.p, lx = p[p.length - 3], ly = p[p.length - 2], dist = Math.hypot(x - lx, y - ly);
      if (dist <= .6) return;
      if (!g.real) { const dt = Math.max(1, ts - g.ts); pr = G.speedPressure(p[p.length - 1], dist * sc() / dt); }
      g.ts = ts;
      p.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(pr * 100) / 100);
      if (dist * sc() > 1.5 && g.s.t === 'pen') armHold();
    }
    else if (g.kind === 'newshape') { g.x1 = x; g.y1 = y; g.sq = e.shiftKey; }
    else if (g.kind === 'newline') {
      const s = G.snapEnd(ed.page, x, y, 26 / sc(), null);
      const same = s && s.to === g.a.to && s.side === g.a.side;
      g.b = s && !same ? { x: s.x, y: s.y, to: s.to, side: s.side } : { x, y }; g.hot = same ? null : s; g.px = x; g.py = y;
    }
    else if (g.kind === 'erase') { g.x = x; g.y = y; eraseAt(); }
    else if (g.kind === 'loop') g.p.push(x, y);
    else if (g.kind === 'move') {
      let dx = x - g.x0, dy = y - g.y0;
      if (!g.moved && Math.hypot(dx, dy) * sc() < 3) return; // แตะเฉย ๆ ไม่ใช่ลาก
      g.moved = true;
      [dx, dy, g.gx, g.gy] = snapMove(g, dx, dy, e.altKey);
      ed.page = G.transformSel(g.base, ed.sel, { dx, dy }, textH);
      redraw(); showSel();
    }
    else if (g.kind === 'size') {
      const f = g.f;
      if (ed.crop && f.one?.k === 'imgs') {
        const nf = G.resizeFrame(f, g.hx, g.hy, x - f.cx, y - f.cy, { keep: false, min: 24 }), o = g.base.imgs.find(q => q.id === f.one.o.id);
        ed.page = { ...g.base, imgs: g.base.imgs.map(q => q.id === o.id ? G.cropTo(o, { x: nf.cx - nf.w / 2, y: nf.cy - nf.h / 2, w: nf.w, h: nf.h }) : q) };
      } else if (f.one) {
        const [lx, ly] = G.rotP(x, y, f.cx, f.cy, -f.r), corner = !!(g.hx && g.hy);
        ed.page = applyFrame(g.base, f.one, G.resizeFrame(f, g.hx, g.hy, lx - f.cx, ly - f.cy, { keep: corner && !e.shiftKey || f.one.k === 'texts' && corner }), corner);
      } else { // หลายชิ้น: ย่อขยายเท่ากันทุกด้าน รอบมุมตรงข้าม
        const ax = f.cx - g.hx * f.w / 2, ay = f.cy - g.hy * f.h / 2, vx = g.hx * f.w, vy = g.hy * f.h;
        const k = Math.max(.1, Math.min(8, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
        ed.page = G.transformSel(g.base, ed.sel, { k, ox: ax, oy: ay }, textH);
      }
      g.moved = true; redraw(); showSel();
    }
    else if (g.kind === 'rot') {
      const f = g.f, q = Math.PI / 4;
      let a = Math.atan2(y - f.cy, x - f.cx) - g.a0, tot = f.r + a;
      const nearQ = Math.round(tot / q) * q;
      if (Math.abs(tot - nearQ) < .06) { a += nearQ - tot; tot = nearQ; } // ดูดเข้ามุม 0/45/90°
      ed.page = G.transformSel(g.base, ed.sel, { rot: a, cx: f.cx, cy: f.cy }, textH);
      g.moved = true; redraw(); showSel();
      badge(`${((Math.round(tot * 180 / Math.PI) % 360) + 360) % 360}°`, e);
    }
    else if (g.kind === 'end') {
      const l = g.base.lines.find(q => q.id === g.id), other = l[g.w === 'a' ? 'b' : 'a'];
      let s = G.snapEnd(g.base, x, y, 26 / sc(), null);
      if (s && s.to === other.to && s.side === other.side) s = null;
      const ne = s ? { x: s.x, y: s.y, to: s.to, side: s.side } : { x, y };
      ed.page = { ...g.base, lines: g.base.lines.map(q => q.id === g.id ? { ...q, [g.w]: ne } : q) };
      g.hot = s; g.px = x; g.py = y; g.moved = true; redraw(); showSel();
    }
  }
  function eraseAt() {
    const ids = G.strokesHit(ed.page.strokes.filter(s => !s.lk), g.x, g.y, g.r);
    if (!ids.length) return;
    if (!g.saved) { remember(); g.saved = true; }
    ed.page = { ...ed.page, strokes: ed.page.strokes.filter(s => !ids.includes(s.id)) };
    redraw();
  }
  function end([x, y], e) {
    const cur = g; g = null;
    clearTimeout(cur.hold);
    if (cur.kind === 'ink') {
      remember();
      clearInk();
      if (cur.obj?.type === 'shape') return addShape({ ...cur.obj, c: cur.s.c, sw: cur.s.w, f: null }, false);
      if (cur.obj?.type === 'line') return addLine({ a: cur.obj.a, b: cur.obj.b, c: cur.s.c, w: cur.s.w, hd: 0, st: 'straight' }, false);
      const s = cur.s.sh ? cur.s : { ...cur.s, p: G.thin(cur.s.p, 1.2 / Math.max(.3, sc() * 2)) };
      ed.page = { ...ed.page, strokes: [...ed.page.strokes, s] };
      grow(G.strokeBox(s).y1);
      changed();
    } else if (cur.kind === 'newshape') {
      clearInk();
      const tap = Math.hypot(cur.x1 - cur.x0, cur.y1 - cur.y0) * sc() < 6;
      if (tap) { const hit = G.hitItem(ed.page, cur.x0, cur.y0, 10 / sc(), textH); if (hit) { setSel(G.expandGroups(ed.page, one(hit))); return; } }
      const b = tap ? defaultBox(ed.shape, cur.x0, cur.y0) : dragBox(cur);
      if (b.w < 6 && b.h < 6) return;
      remember();
      addShape({ k: ed.shape, ...b, c: col('shape'), f: ed.fill, sw: G.SIZES.pen[ed.size.shape] }, true);
    } else if (cur.kind === 'newline') {
      clearInk();
      const l = newLine(cur), p = G.linePts(ed.page, l);
      if (Math.hypot(p[p.length - 2] - p[0], p[p.length - 1] - p[1]) * sc() < 10) { const hit = G.hitItem(ed.page, cur.x0, cur.y0, 10 / sc(), textH); if (hit) setSel(one(hit)); return; }
      remember();
      addLine(l, true);
    } else if (cur.kind === 'erase') { clearInk(); if (cur.saved) changed(); }
    else if (cur.kind === 'tap') {
      const hit = textAt(cur.x, cur.y), sh = !hit && [...ed.page.shapes].reverse().find(o => G.inShape(o, cur.x, cur.y));
      if (hit) editText(hit); else if (sh) editShapeText(sh); else newText(cur.x, cur.y);
    } else if (cur.kind === 'loop') {
      clearInk();
      const len = cur.p.length;
      let sel;
      if (len < 10 || Math.hypot(cur.p[len - 2] - cur.p[0], cur.p[len - 1] - cur.p[1]) < 4 && len < 16) { const hit = G.hitItem(ed.page, x, y, 14 / sc(), textH); sel = hit && one(hit); }
      else sel = G.lassoPick(ed.page, cur.p);
      setSel(G.selCount(sel) ? G.expandGroups(ed.page, sel) : null);
    } else if (EDITS.includes(cur.kind)) {
      clearInk(); badge(null);
      if (cur.moved && ed.crop) { redraw(); showSel(); return; }
      if (cur.moved) { const now = ed.page; ed.page = cur.base; remember(); ed.page = now; grow(G.selBox(ed.page, ed.sel, textH)?.y1 || 0); changed(); }
      else if (cur.kind === 'move') {
        // แตะเฉย ๆ: แตะชิ้นที่เลือกอยู่ชิ้นเดียวซ้ำ = แก้ข้อความ · แตะชิ้นหนึ่งในกลุ่ม = เลือกชิ้นนั้น
        const hit = G.hitItem(ed.page, x, y, (e.pointerType === 'touch' ? 16 : 10) / sc(), textH);
        if (!cur.fresh && cur.wasOne && hit && ed.sel?.[hit.k]?.[0] === hit.o.id && (hit.k === 'texts' || hit.k === 'shapes')) { hit.k === 'texts' ? editText(hit.o) : editShapeText(hit.o); return; }
        if (!cur.fresh && G.selCount(ed.sel) > 1 && hit && G.groupState(ed.page, ed.sel) !== 'one') setSel(one(hit));
      }
      showSel();
    }
  }
}
/** กล่องจากการลาก (กด shift = จัตุรัส) */
function dragBox(c) {
  let w = Math.abs(c.x1 - c.x0), hh = Math.abs(c.y1 - c.y0);
  if (c.sq) w = hh = Math.max(w, hh);
  return { x: c.x1 < c.x0 ? c.x0 - w : c.x0, y: c.y1 < c.y0 ? c.y0 - hh : c.y0, w, h: hh };
}
/** แตะเฉย ๆ = วางรูปทรงขนาดพอดีตรงนั้น */
function defaultBox(k, x, y) {
  const [w, hh] = { rect: [260, 170], round: [260, 170], bubble: [280, 200], barrow: [260, 150], hexagon: [230, 200] }[k] || [200, 200];
  return { x: Math.round(Math.max(10, Math.min(PW - w - 10, x - w / 2))), y: Math.round(Math.max(10, y - hh / 2)), w, h: hh };
}
const newLine = c => ({ id: 'tmp', a: c.a, b: c.b, c: col('shape'), w: G.SIZES.pen[ed.size.shape], hd: ed.shape === 'arrow' ? 1 : 0, st: ed.lstyle });
/** เพิ่มรูปทรง (เรียก remember ก่อนแล้ว) — เลือกให้เลยแบบ Canva */
function addShape(o, select) {
  const s = Math.round(Math.max(24, Math.min(48, Math.min(o.w, o.h) / 4.5)));
  const n = { id: G.pid('h'), k: o.k, x: Math.round(o.x), y: Math.round(o.y), w: Math.round(o.w), h: Math.round(o.h), r: 0, c: o.c, f: o.f ?? null, sw: o.sw, v: '', s };
  ed.page = { ...ed.page, shapes: [...ed.page.shapes, n] };
  grow(n.y + n.h); changed();
  if (select) setSel({ ...G.emptySel(), shapes: [n.id] });
}
function addLine(l, select) {
  const n = { ...l, id: G.pid('l') };
  ed.page = { ...ed.page, lines: [...ed.page.lines, n] };
  grow(G.lineBox(ed.page, n).y1); changed();
  if (select) setSel({ ...G.emptySel(), lines: [n.id] });
}
function textAt(x, y) { return [...ed.page.texts].reverse().find(t => { const f = G.frameOf(t, textH(t)), [lx, ly] = G.rotP(x, y, f.cx, f.cy, -f.r); return Math.abs(lx - f.cx) <= f.w / 2 + 10 && Math.abs(ly - f.cy) <= f.h / 2 + 10; }); }
/** ย่อขยายชิ้นเดียวด้วยกรอบใหม่ */
function applyFrame(page, { k, o }, nf, corner) {
  const kk = nf.w / o.w, r1 = v => Math.round(v * 10) / 10;
  let n;
  if (k === 'texts') {
    n = { ...o, w: r1(nf.w), s: corner ? r1(o.s * kk) : o.s, x: r1(nf.cx - nf.w / 2) };
    n.y = corner || o.r ? r1(nf.cy - textH(n) / 2) : o.y;
  } else {
    n = { ...o, x: r1(nf.cx - nf.w / 2), y: r1(nf.cy - nf.h / 2), w: r1(nf.w), h: r1(nf.h) };
    if (k === 'shapes' && corner) n.s = r1(o.s * kk);
  }
  return { ...page, [k]: page[k].map(x => x.id === o.id ? n : x) };
}

/* ---------- เส้นช่วยจัดแนว: ขอบ/กลางของชิ้นอื่นที่อยู่ใกล้ ๆ + กลางหน้า ---------- */
function snapTargets(box) {
  const xs = [PW / 2], ys = [];
  if (!box) return { xs, ys };
  const top = -ed.vy / sc() - 200, bot = (ed.sh - ed.vy) / sc() + 200;
  for (const { k, o } of G.ordered(ed.page)) {
    if (ed.sel[k]?.includes(o.id) || k === 'strokes' && o.t === 'hl') continue;
    const b = G.itemBox(ed.page, k, o, textH);
    if (b.y1 < top || b.y0 > bot) continue;
    xs.push(b.x0, (b.x0 + b.x1) / 2, b.x1); ys.push(b.y0, (b.y0 + b.y1) / 2, b.y1);
  }
  return { xs, ys };
}
function snapMove(g, dx, dy, off) {
  const b = g.box;
  if (!b || off) return [dx, dy, null, null];
  const th = 7 / sc();
  const best = (vals, tg) => { let m = null; for (const v of vals) for (const t of tg) { const d = t - v; if (Math.abs(d) < th && (!m || Math.abs(d) < Math.abs(m.d))) m = { d, t }; } return m; };
  const sx = best([b.x0 + dx, (b.x0 + b.x1) / 2 + dx, b.x1 + dx], g.guides.xs), sy = best([b.y0 + dy, (b.y0 + b.y1) / 2 + dy, b.y1 + dy], g.guides.ys);
  return [dx + (sx?.d || 0), dy + (sy?.d || 0), sx?.t ?? null, sy?.t ?? null];
}
function badge(text, e) {
  if (!ed.badge) return;
  ed.badge.hidden = !text;
  if (!text) return;
  ed.badge.textContent = text;
  const r = ed.root.getBoundingClientRect();
  Object.assign(ed.badge.style, { left: e.clientX - r.left + 18 + 'px', top: e.clientY - r.top - 44 + 'px' });
}

/* ---------- การเลือก (แบบ Canva: กรอบหมุนตามชิ้น · แถบเมนูลอยเหนือกรอบ) ---------- */
function setSel(sel) {
  if (ed.crop && !(sel?.imgs?.[0] === ed.crop.id && G.selCount(sel) === 1)) endCrop(true);
  ed.sel = G.selCount(sel) ? sel : null; ed.palOpen = false; ed.posOpen = false; ed.selbarFor = null;
  showSel(); if (ed.tool === 'lasso') paintOpts();
  keepSelVisible();
}
/** ชิ้นที่เลือกโดนแถบล่างบัง → เลื่อนหน้าขึ้นให้เห็นทั้งชิ้น + ปุ่มหมุน (ไม่ทำระหว่างนิ้วยังลากอยู่) */
function keepSelVisible() {
  if (!ed.sel || ed.gesture || ed.editing || ed.tool !== 'lasso') return; // วาดรูปทรงอยู่ = ไม่เลื่อนหน้าหนี
  requestAnimationFrame(() => {
    if (!ed.sel || ed.gesture) return;
    const b = G.selBox(ed.page, ed.sel, textH); if (!b) return;
    const st = ed.stage.getBoundingClientRect(), limit = ed.bottom.getBoundingClientRect().top - st.top - 12;
    const y1 = ed.vy + b.y1 * sc() + 60, y0 = ed.vy + b.y0 * sc();
    if (y1 > limit && y0 - (y1 - limit) > 70) glide(ed.z, ed.vx, ed.vy - (y1 - limit), 220);
  });
}
function selectAll() {
  if (ed.editing) return;
  const sel = {}; for (const k of G.KINDS) sel[k] = (ed.page[k] || []).map(o => o.id);
  ed.tool = 'lasso'; paintChrome(); setSel(sel);
}
/** กรอบของสิ่งที่เลือก: ชิ้นเดียวแบบกล่อง = หมุนตามชิ้น · เส้นเชื่อมชิ้นเดียว = จุดปลาย · อื่น ๆ = กรอบตั้งตรงล้อมทั้งหมด */
function selFrame() {
  const sel = ed.sel; if (!sel) return null;
  if (G.selCount(sel) === 1) {
    for (const k of ['shapes', 'imgs', 'texts']) if (sel[k]?.length) { const o = ed.page[k].find(x => x.id === sel[k][0]); if (o) return { ...G.frameOf(o, k === 'texts' ? textH(o) : o.h), one: { k, o } }; }
    if (sel.lines?.length) { const l = ed.page.lines.find(x => x.id === sel.lines[0]); if (l) return { line: l }; }
  }
  const b = G.selBox(ed.page, sel, textH); if (!b) return null;
  return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, w: b.x1 - b.x0, h: b.y1 - b.y0, r: 0, one: null };
}
const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
const sidesOf = f => !f.one ? [] : f.one.k === 'texts' ? ['e', 'w'] : ['n', 'e', 's', 'w'];
function handlesOf(f) {
  const pad = 8 / sc(), sides = sidesOf(f), out = [];
  for (const [name, [hx, hy]] of Object.entries(HANDLES)) {
    if (!(hx && hy) && !sides.includes(name)) continue;
    const [x, y] = G.rotP(f.cx + hx * (f.w / 2 + pad), f.cy + hy * (f.h / 2 + pad), f.cx, f.cy, f.r);
    out.push({ name, hx, hy, x, y });
  }
  const [x, y] = G.rotP(f.cx, f.cy + f.h / 2 + pad + 40 / sc(), f.cx, f.cy, f.r);
  out.push({ name: 'rot', x, y });
  return out;
}
function showSel() {
  const f = selFrame();
  ed.selbox.hidden = !f || !!f.line; ed.ends.hidden = !f?.line;
  if (ed.selbarFor !== 'edit' || !ed.editing) ed.selbar.hidden = !f;
  ed.root.classList.toggle('sel-on', !!f && !ed.editing);
  ed.root.classList.toggle('crop-on', !!ed.crop && !!f);
  ed.selbox.classList.toggle('locked', !!f && G.isLocked(ed.page, ed.sel));
  if (!f) return;
  const s = sc();
  if (f.line) {
    for (const [el, w] of [[ed.endA, 'a'], [ed.endB, 'b']]) { const p = G.endOf(ed.page, f.line[w]); Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px' }); el.classList.toggle('on', !!f.line[w].to); }
  } else {
    const pad = 8 / s;
    Object.assign(ed.selbox.style, { left: f.cx - f.w / 2 - pad + 'px', top: f.cy - f.h / 2 - pad + 'px', width: f.w + pad * 2 + 'px', height: f.h + pad * 2 + 'px', transform: f.r ? `rotate(${f.r}rad)` : '' });
    ed.selbox.dataset.kind = f.one ? f.one.k : 'multi';
  }
  // 0.21 แถบคำสั่งของที่เลือก = แถบล่างแบบมีชื่อ (แทนแถบเครื่องมือ) แบบ Canva บนมือถือ
  ed.selbar.classList.add('dock'); ed.selbar.style.left = ed.selbar.style.top = '';
  if (ed.selbar.parentNode !== ed.bottom) ed.bottom.insertBefore(ed.selbar, ed.opts); // ต่อคิวเหนือแถบเครื่องมือ ไม่บังกัน
  if (ed.selbarFor !== ed.sel) paintSelbar();
}
/** ปุ่มมีชื่อใต้ไอคอน (aria-label คงไว้ให้โปรแกรมอ่านจอ/เทสต์) */
const L = (ic, label, on, { aria = label, cls = '', pressed = null, html = null } = {}) =>
  h('button' + cls, { type: 'button', 'aria-label': aria, title: aria, onclick: on, html: (html ?? si(ic)) + `<span>${label}</span>`, ...(pressed != null ? { 'aria-pressed': String(pressed) } : {}) });
/** แถบล่าง: เสร็จ · สี/แต่งตามชนิด · ทำสำเนา · ลบ · จัดกลุ่ม · ตำแหน่ง · เลเยอร์ · หน้าสุด/หลังสุด · ล็อก */
function paintSelbar() {
  const sel = ed.sel, only = k => G.KINDS.every(x => x === k || !sel[x]?.length);
  ed.selbarFor = sel;
  const first = G.ordered(ed.page).find(({ k, o }) => sel[k]?.includes(o.id))?.o;
  const n = G.selCount(sel), items = [L('done', 'เสร็จ', () => { if (ed.crop) endCrop(true); setSel(null); }, { aria: 'เสร็จ (เลิกเลือก)', cls: '.sk-done' })];
  if (ed.crop) {
    items.push(L('crop', 'คืนรูปเต็ม', () => cropReset()), L('close', 'ยกเลิกครอป', () => endCrop(false)));
    put(ed.selbar, h('div.sk-selrow', items), h('p.sk-selhint', 'ลากมุม/ขอบเพื่อครอป · ภาพไม่ขยับ'));
    return;
  }
  if (G.isLocked(ed.page, sel)) {
    items.push(L('unlock', 'ปลดล็อก', () => selAction('unlock'), { cls: '.sk-hot' }), L('layers', 'เลเยอร์', openLayers));
    put(ed.selbar, h('div.sk-selrow', items), h('p.sk-selhint', 'ล็อกอยู่ · แตะไม่โดน ย้ายไม่ได้ จนกว่าจะปลดล็อก'));
    return;
  }
  if (!only('imgs')) items.push(h('button.sk-swb', { type: 'button', 'aria-label': 'สี', title: 'สี', 'aria-expanded': String(!!ed.palOpen), style: { '--sw': first?.c || '#0B1B4D' }, onclick: () => { ed.posOpen = false; ed.palOpen = !ed.palOpen; paintSelbar(); } }, h('i'), h('span', 'สี')));
  if (only('shapes')) {
    const cur = FILLS.findIndex(([v]) => v === (first?.f ?? null)), nx = FILLS[(cur + 1) % FILLS.length];
    items.push(L(FILLS[cur]?.[2] || 'fill0', 'พื้น', () => selAction('fill', nx[0]), { aria: 'พื้น: ' + (FILLS[cur]?.[1] || 'ไม่มีพื้น') + ' (แตะเพื่อเปลี่ยน)' }));
  }
  if (only('lines')) {
    const cs = STYLES.findIndex(([v]) => v === (first?.st || 'straight')), ch = HEADS.findIndex(([v]) => v === (first?.hd || 0));
    items.push(L(STYLES[cs][0], 'แบบเส้น', () => selAction('style', STYLES[(cs + 1) % 3][0]), { aria: 'เส้น' + STYLES[cs][1] + ' (แตะเพื่อเปลี่ยน)' }));
    items.push(L('hd' + HEADS[ch][0], 'หัวลูกศร', () => selAction('head', HEADS[(ch + 1) % 3][0]), { aria: HEADS[ch][1] + ' (แตะเพื่อเปลี่ยน)' }));
  }
  if (only('texts')) items.push(...textStyleItems(first, patch => selAction('tstyle', patch), true));
  if (n === 1 && (sel.shapes?.length || sel.texts?.length)) items.push(L('text', 'แก้ข้อความ', () => { const o = first; setSel(null); sel.shapes?.length ? editShapeText(o) : editText(o); }));
  if (n === 1 && sel.imgs?.length) items.push(L('crop', 'ครอป', startCrop));
  items.push(h('i.sk-sep'));
  items.push(L('copy', 'ทำสำเนา', () => selAction('copy')), L('trash', 'ลบ', () => selAction('del'), { cls: '.del' }));
  const gs = G.groupState(ed.page, sel);
  if (gs === 'one') items.push(L('ungroup', 'แยกกลุ่ม', () => selAction('ungroup')));
  else if (n > 1) items.push(L('group', 'จัดกลุ่ม', () => selAction('group')));
  items.push(L('pos', 'ตำแหน่ง', () => { ed.palOpen = false; ed.posOpen = !ed.posOpen; paintSelbar(); }, { pressed: !!ed.posOpen }),
    L('layers', 'เลเยอร์', openLayers),
    L('front', 'หน้าสุด', () => selAction('front'), { aria: 'เอาไว้หน้าสุด' }), L('back', 'หลังสุด', () => selAction('back'), { aria: 'เอาไว้หลังสุด' }),
    L('lock', 'ล็อก', () => selAction('lock')));
  const kids = [h('div.sk-selrow', items)];
  if (ed.palOpen) {
    const hl = only('strokes') && ed.page.strokes.filter(x => sel.strokes.includes(x.id)).every(x => x.t === 'hl');
    const pal = hl ? G.HIGHLIGHTS : palOf('pen'), cur = first?.c;
    kids.push(h('div.sk-selpal', pal.map(c => h('button', { type: 'button', 'aria-label': 'สี ' + c, 'aria-pressed': String(cur === c), style: { '--sw': c }, onclick: () => selAction('color', c) })),
      h('label.sk-own' + (pal.includes(cur) ? '' : '.on'), { title: 'เลือกสีเอง', style: pal.includes(cur) ? null : { '--sw': cur } }, h('input', { type: 'color', value: hex6(cur) ? cur : '#0B1B4D', 'aria-label': 'เลือกสีเอง', onchange: e => selAction('color', e.target.value) }))));
  }
  if (ed.posOpen) {
    const one = (() => { const g = new Set(); let loose = 0; for (const k of G.KINDS) for (const o of ed.page[k] || []) if (sel[k]?.includes(o.id)) o.g ? g.add(o.g) : loose++; return g.size + loose <= 1; })();
    kids.push(h('div.sk-selpos',
      h('p', one ? 'จัดในหน้า' : 'จัดชิดกัน'),
      h('div', Object.entries(G.ALIGNS).filter(([k]) => !one || ['left', 'hcenter', 'right'].includes(k)).map(([k, l]) => L('a' + k, l.replace('กึ่งกลาง', 'กลาง'), () => selAction('align', k), { aria: l })),
        one ? '' : [L('distx', 'เว้นแนวนอน', () => selAction('dist', 'x'), { aria: 'กระจายแนวนอนให้ห่างเท่ากัน' }), L('disty', 'เว้นแนวตั้ง', () => selAction('dist', 'y'), { aria: 'กระจายแนวตั้งให้ห่างเท่ากัน' })]),
      h('p', 'ชั้น'),
      h('div', L('up1', 'ขึ้น 1 ชั้น', () => selAction('up')), L('down1', 'ลง 1 ชั้น', () => selAction('down')), L('front', 'หน้าสุด', () => selAction('front')), L('back', 'หลังสุด', () => selAction('back')))));
  }
  put(ed.selbar, kids);
}
/** ปุ่มแต่งข้อความ (ใช้ทั้งตอนเลือกข้อความ และตอนกำลังพิมพ์) · set(patch | o => patch) · labels = มีชื่อใต้ไอคอน */
const TSIZES = [22, 28, 34, 40, 48, 56, 68, 84, 104, 128];
const TBGS = [null, '#FFF1A8', '#D3ECFF', '#FFD9E6', '#D4F7E3'];
function textStyleItems(t, set, labels = false) {
  const bt = (ic, label, aria, on, pressed) => labels ? L(ic, label, on, { aria, pressed }) : h('button', { type: 'button', 'aria-label': aria, title: aria, html: si(ic), onclick: on, ...(pressed != null ? { 'aria-pressed': String(pressed) } : {}) });
  const step = d => o => { const i = TSIZES.findIndex(v => v >= o.s - .5), j = Math.max(0, Math.min(TSIZES.length - 1, (i < 0 ? TSIZES.length : i) + d)); return { s: TSIZES[j] }; };
  const al = t?.al || 'l', nal = { l: 'c', c: 'r', r: 'l' }[al], bgI = Math.max(0, TBGS.indexOf(t?.bg ?? null));
  const bg = h('button.sk-tbg', { type: 'button', 'aria-label': 'พื้นหลังข้อความ (แตะเพื่อเปลี่ยน)', title: 'พื้นหลังข้อความ', style: { '--sw': t?.bg || 'transparent' }, html: si('tbg') + (labels ? '<span>พื้นข้อความ</span>' : ''), onclick: () => set({ bg: TBGS[(bgI + 1) % TBGS.length] || undefined }) });
  return [
    bt('tdn', 'เล็กลง', 'ตัวเล็กลง', () => set(step(-1))), bt('tup', 'ใหญ่ขึ้น', 'ตัวใหญ่ขึ้น', () => set(step(1))),
    bt('bold', 'ตัวหนา', 'ตัวหนา', () => set(o => ({ b: !o.b })), !!t?.b),
    bt('al' + al.toUpperCase(), 'จัดแนว', 'จัดแนว (แตะเพื่อเปลี่ยน)', () => set({ al: nal === 'l' ? undefined : nal })),
    bg,
  ];
}
/** แถบแต่งข้อความลอยเหนือช่องที่กำลังพิมพ์ (แบบ Canva) */
function paintEditBar() {
  const e = ed.editing;
  if (!e || e.shape) return;
  const set = patch => { const t = e.t; Object.assign(t, typeof patch === 'function' ? patch(t) : patch); placeTA(); e.ta.focus({ preventScroll: true }); paintEditBar(); };
  ed.selbarFor = 'edit';
  ed.selbar.classList.remove('dock'); ed.root.classList.remove('sel-on');
  if (ed.selbar.parentNode !== ed.root) ed.root.append(ed.selbar); // ตอนพิมพ์ = ลอยเหนือข้อความ
  put(ed.selbar, h('div.sk-selrow', textStyleItems(e.t, set)));
  ed.selbar.hidden = false;
  placeEditBar();
}
function placeEditBar() {
  const e = ed.editing;
  if (!e || ed.selbarFor !== 'edit') return;
  const s = sc(), bw = ed.selbar.offsetWidth || 240, bh = ed.selbar.offsetHeight || 48;
  const sx = ed.vx + (e.t.x + e.t.w / 2) * s, top = ed.vy + e.t.y * s - bh - 14;
  ed.selbar.style.left = Math.max(8, Math.min(ed.sw - bw - 8, sx - bw / 2)) + 'px';
  ed.selbar.style.top = Math.max(60, top) + 'px';
}
function selAction(kind, arg) {
  if (!ed.sel) return;
  remember();
  const keepPal = kind === 'color', keepPos = ['align', 'dist', 'up', 'down', 'front', 'back'].includes(kind) && ed.posOpen;
  const n0 = G.selCount(ed.sel);
  if (kind === 'del') { const back = undoHere(); ed.page = G.removeSel(ed.page, ed.sel); setSel(null); toast(`ลบ ${n0 > 1 ? n0 + ' ชิ้น' : ''}แล้ว`, { label: 'เลิกทำ', run: back }); }
  else if (kind === 'copy') { const r = G.duplicateSel(ed.page, ed.sel); ed.page = r.page; setSel(r.sel); }
  else if (kind === 'front' || kind === 'back') ed.page = G.restack(ed.page, ed.sel, kind === 'front');
  else if (kind === 'up' || kind === 'down') ed.page = G.restackStep(ed.page, ed.sel, kind === 'up');
  else if (kind === 'group') { ed.page = G.groupSel(ed.page, ed.sel); toast('จัดกลุ่มแล้ว · แตะชิ้นไหนก็ได้ทั้งกลุ่ม'); }
  else if (kind === 'ungroup') { ed.page = G.ungroupSel(ed.page, ed.sel); toast('แยกกลุ่มแล้ว'); }
  else if (kind === 'lock') { ed.page = G.lockSel(ed.page, ed.sel, true); toast('ล็อกแล้ว แตะหรือย้ายไม่ได้จนกว่าจะปลดล็อกในเลเยอร์'); }
  else if (kind === 'unlock') ed.page = G.lockSel(ed.page, ed.sel, false);
  else if (kind === 'align') ed.page = G.alignSel(ed.page, ed.sel, arg, textH);
  else if (kind === 'dist') { if (n0 < 3) toast('เลือก 3 ชิ้นขึ้นไปเพื่อเว้นระยะเท่ากัน'); ed.page = G.distributeSel(ed.page, ed.sel, arg, textH); }
  else if (kind === 'color') ed.page = G.editSel(ed.page, ed.sel, o => ({ ...o, c: arg }));
  else if (kind === 'fill') { ed.page = G.editSel(ed.page, ed.sel, (o, k) => k === 'shapes' ? { ...o, f: arg } : o); ed.fill = arg; }
  else if (kind === 'style') { ed.page = G.editSel(ed.page, ed.sel, (o, k) => k === 'lines' ? { ...o, st: arg } : o); ed.lstyle = arg; }
  else if (kind === 'head') ed.page = G.editSel(ed.page, ed.sel, (o, k) => k === 'lines' ? { ...o, hd: arg } : o);
  else if (kind === 'tstyle') ed.page = G.editSel(ed.page, ed.sel, (o, k) => k === 'texts' ? { ...o, ...(typeof arg === 'function' ? arg(o) : arg) } : o);
  ed.selbarFor = null; ed.palOpen = keepPal && ed.palOpen; ed.posOpen = keepPos;
  changed(); showSel();
  if (!ed.lay.hidden) paintLayers();
}

/* ---------- 0.21 ครอปรูป: ลากมุม/ขอบ = ตัดขอบ ภาพอยู่กับที่ · เห็นส่วนที่ตัดออกจาง ๆ ---------- */
function startCrop() {
  const id = ed.sel?.imgs?.[0], o = id && ed.page.imgs.find(x => x.id === id);
  if (!o) return;
  if (o.r) { toast('หมุนรูปกลับตรงก่อนครอปนะ'); return; }
  ed.crop = { id, base: ed.page };
  ed.posOpen = ed.palOpen = false; ed.selbarFor = null; showSel(); redraw();
}
function endCrop(keep) {
  const c = ed.crop; if (!c) return;
  ed.crop = null;
  if (keep && ed.page !== c.base) { const now = ed.page; ed.page = c.base; remember(); ed.page = now; changed(); }
  else if (!keep) { ed.page = c.base; redraw(); }
  ed.selbarFor = null; showSel();
}
function cropReset() {
  const o = ed.page.imgs.find(x => x.id === ed.crop?.id); if (!o) return;
  ed.page = { ...ed.page, imgs: ed.page.imgs.map(x => x.id === o.id ? G.cropTo(o, G.fullImageBox(o)) : x) };
  redraw(); showSel();
}
function drawCropGhost(ctx) {
  const o = ed.page.imgs.find(x => x.id === ed.crop.id); if (!o) return;
  const fb = G.fullImageBox(o);
  ctx.save(); ctx.globalAlpha = .28; drawImg(ctx, { ...o, ...fb, cr: undefined, pol: undefined, r: 0 }, requestRedraw); ctx.restore();
  drawImg(ctx, o, requestRedraw);
}

/* ---------- 0.21 แผงเลเยอร์: ทุกชิ้นในหน้า บนสุดอยู่บน · แตะ = เลือก · ล็อก/ปลด · ขึ้น/ลงชั้น ---------- */
const LAYER_ICON = { texts: 'text', shapes: 'shape', imgs: 'img', lines: 'arrow', strokes: 'pen' };
function layerRows() {
  const rows = [], ink = { k: 'strokes', ids: [], lk: true, top: -1 };
  G.ordered(ed.page).forEach(({ k, o }, i) => {
    if (k === 'strokes') { ink.ids.push(o.id); ink.lk = ink.lk && !!o.lk; ink.top = i; return; }
    const name = k === 'texts' ? (o.v || '').replace(/\s+/g, ' ').slice(0, 22) || 'ข้อความ'
      : k === 'shapes' ? (G.SHAPE_KINDS[o.k] || 'รูปทรง') + (o.v ? ' · ' + o.v.replace(/\s+/g, ' ').slice(0, 16) : '')
      : k === 'imgs' ? (o.pol != null ? 'รูปกระดาน' : 'รูป') : (o.hd ? 'ลูกศร' : 'เส้นเชื่อม');
    rows.push({ k, ids: [o.id], lk: !!o.lk, g: o.g, name, at: i });
  });
  if (ink.ids.length) rows.push({ k: 'strokes', ids: ink.ids, lk: ink.lk, name: `ลายมือ ${ink.ids.length} เส้น`, at: ink.top });
  return rows.sort((a, b) => b.at - a.at);
}
function openLayers() {
  if (ed.editing) commitText();
  closeInsert(); ed.menu.hidden = true;
  ed.lay.hidden = false; ed.root.classList.add('lay-on');
  paintLayers();
}
function closeLayers() { if (!ed.lay || ed.lay.hidden) return; ed.lay.hidden = true; ed.root.classList.remove('lay-on'); }
function paintLayers() {
  const rows = layerRows(), on = r => r.ids.every(id => ed.sel?.[r.k]?.includes(id));
  const pick = r => { const sel = { ...G.emptySel(), [r.k]: r.ids.slice() }; ed.tool = 'lasso'; paintChrome(); setSel(r.lk ? sel : G.expandGroups(ed.page, sel)); paintLayers(); };
  const lock = r => { remember(); ed.page = G.lockSel(ed.page, { ...G.emptySel(), [r.k]: r.ids }, !r.lk); ed.selbarFor = null; changed(); showSel(); paintLayers(); };
  put(ed.lay, h('i.sk-ins-grab'),
    h('div.sk-lay-head', h('b', 'เลเยอร์'), h('small', 'บนสุดอยู่บน · แตะเพื่อเลือก'), h('button.sk-memo-x', { type: 'button', 'aria-label': 'ปิดเลเยอร์', onclick: closeLayers, html: si('close') })),
    h('div.sk-ins-body', rows.length ? rows.map(r => h('div.sk-lay-row' + (on(r) ? '.on' : '') + (r.lk ? '.lk' : ''),
      h('button.sk-lay-main', { type: 'button', onclick: () => pick(r), 'aria-label': 'เลือก ' + r.name, html: si(LAYER_ICON[r.k]) + `<span>${esc(r.name)}</span>` + (r.g ? '<em>กลุ่ม</em>' : '') }),
      on(r) && !r.lk ? [h('button', { type: 'button', 'aria-label': 'ขึ้น 1 ชั้น', title: 'ขึ้น 1 ชั้น', onclick: () => selAction('up'), html: si('up1') }), h('button', { type: 'button', 'aria-label': 'ลง 1 ชั้น', title: 'ลง 1 ชั้น', onclick: () => selAction('down'), html: si('down1') })] : '',
      h('button.sk-lay-lk', { type: 'button', 'aria-label': (r.lk ? 'ปลดล็อก ' : 'ล็อก ') + r.name, title: r.lk ? 'ปลดล็อก' : 'ล็อก', onclick: () => lock(r), html: si(r.lk ? 'lock' : 'unlock') })))
      : h('p.sk-ins-tip', 'หน้านี้ยังว่าง')));
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function nudge(key, d) {
  const [dx, dy] = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[key];
  remember(); ed.page = G.transformSel(ed.page, ed.sel, { dx, dy }, textH); changed(); showSel();
}
function pasteClip() {
  if (ed.editing) commitText();
  clip.n++;
  remember();
  const r = G.pasteItems(ed.page, clip.items, 30 * clip.n);
  ed.page = r.page; ed.tool = 'lasso';
  changed(); setSel(r.sel);
}

/* ---------- ข้อความ ---------- */
function newText(x, y) {
  const s = G.SIZES.text[ed.size.text];
  const t = { id: G.pid('t'), x: Math.max(20, Math.min(x, PW - 220)), y: Math.max(10, y - s * .7), w: 0, s, c: col('text'), v: '' };
  t.w = Math.max(200, Math.min(620, PW - 30 - t.x));
  editText(t, true);
}
function editText(t, isNew = false, hint = '') {
  if (ed.editing) commitText();
  setSel(null);
  const ta = h('textarea.sk-ta', { value: t.v, 'aria-label': 'พิมพ์ข้อความ', rows: 1, spellcheck: false, placeholder: hint || (isNew ? 'พิมพ์ที่นี่…' : '') });
  ed.editing = { id: t.id, t: { ...t }, isNew, ta };
  bindTA(ta);
}
/** ข้อความในรูปทรง (แตะรูปทรงที่เลือกอยู่ซ้ำ · เครื่องมือข้อความแตะในรูป · ปุ่ม "แก้ข้อความ") */
function editShapeText(o) {
  if (ed.editing) commitText();
  setSel(null);
  const ta = h('textarea.sk-ta.in-shape', { value: o.v || '', 'aria-label': 'พิมพ์ข้อความในรูปทรง', rows: 1, spellcheck: false });
  ed.editing = { id: o.id, shape: true, t: { ...o }, ta };
  bindTA(ta);
}
function bindTA(ta) {
  ta.addEventListener('input', () => { fitTA(); keepTAInView(); });
  ta.addEventListener('focus', () => paintEditBar());
  let ready = false; // ก่อนการแตะที่วางกล่องจะจบ เบราว์เซอร์อาจดึงโฟกัสออกเอง = ยังไม่ใช่การเลิกพิมพ์
  ta.addEventListener('blur', () => setTimeout(() => { if (ready && ed.editing?.ta === ta) commitText(); }, 0));
  ed.layer.append(ta);
  redraw(); placeTA(); paintEditBar();
  const take = () => { if (document.activeElement === ta || !ta.isConnected) return; ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); };
  take(); // รับการพิมพ์ทันที (เดิมรอเฟรมถัดไป เครื่องหน่วง = ตัวแรก ๆ ที่พิมพ์หาย)
  requestAnimationFrame(() => { take(); ready = true; });
}
function placeTA() {
  const { ta, t, shape } = ed.editing;
  if (shape) {
    const [fw] = G.shapeTextArea(t.k);
    Object.assign(ta.style, { left: t.x + t.w * (1 - fw) / 2 + 'px', width: t.w * fw + 'px', fontSize: t.s + 'px', color: shapeInk(t, isDark()) });
  } else Object.assign(ta.style, { left: t.x + 'px', top: t.y + 'px', width: t.w + 'px', fontSize: t.s + 'px', color: t.c, fontWeight: t.b ? 700 : 500, textAlign: t.al === 'c' ? 'center' : t.al === 'r' ? 'right' : 'left', background: t.bg || '' });
  fitTA();
}
function fitTA() {
  const e = ed.editing, ta = e?.ta; if (!ta) return;
  ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px';
  const t = e.t;
  if (e.shape) { // กลางรูปทรงเสมอ หมุนตามรูป
    const [fw, fy] = G.shapeTextArea(t.k), left = t.x + t.w * (1 - fw) / 2, top = t.y + t.h * fy - ta.offsetHeight / 2;
    ta.style.top = top + 'px';
    ta.style.transformOrigin = `${t.x + t.w / 2 - left}px ${t.y + t.h / 2 - top}px`;
    ta.style.transform = t.r ? `rotate(${t.r}rad)` : '';
  } else { ta.style.transformOrigin = '50% 50%'; ta.style.transform = t.r ? `rotate(${t.r}rad)` : ''; }
}
/** คีย์บอร์ดมือถือขึ้นมาบังช่องพิมพ์ → เลื่อนหน้าให้เห็น */
function keepTAInView() {
  const e = ed.editing; if (!e) return;
  const y0 = parseFloat(e.ta.style.top) || e.t.y;
  const bottom = ed.vy + (y0 + e.ta.offsetHeight) * sc(), top = ed.vy + y0 * sc();
  const room = ed.sh - 130;
  if (bottom > room) glide(ed.z, ed.vx, ed.vy - (bottom - room), 180);
  else if (top < 70) glide(ed.z, ed.vx, ed.vy + (70 - top), 180);
}
function commitText() {
  const e = ed.editing;
  if (!e) return;
  ed.editing = null;
  e.ta.remove();
  if (!ed.sel) { ed.selbar.hidden = true; ed.selbarFor = null; }
  const v = e.ta.value.replace(/\s+$/, '');
  if (e.shape) {
    const old = ed.page.shapes.find(x => x.id === e.id);
    if (!old || (old.v || '') === v) { redraw(); return; }
    remember();
    ed.page = { ...ed.page, shapes: ed.page.shapes.map(x => x.id === e.id ? { ...x, v } : x) };
    changed();
    return;
  }
  const t = { ...e.t, v };
  const old = ed.page.texts.find(x => x.id === t.id);
  if (!v && !old) { redraw(); return; }
  if (old && old.v === v && old.c === t.c && old.s === t.s && old.b === t.b && old.al === t.al && old.bg === t.bg) { redraw(); return; }
  remember();
  ed.page = { ...ed.page, texts: v ? (old ? ed.page.texts.map(x => x.id === t.id ? t : x) : [...ed.page.texts, t]) : ed.page.texts.filter(x => x.id !== t.id) };
  if (v) grow(t.y + textH(t));
  changed();
}

/* ---------- รูป ---------- */
async function insertImage(camera = false, pol = null) {
  const file = camera ? await (await import('./camera.js')).liveCamera() : await pickImage();
  if (!file || !ed.open) return;
  let blob;
  try { ({ blob } = await prepareImage(file)); } catch (e) { toast(e.message); return; }
  const el = new Image(); el.src = URL.createObjectURL(blob);
  try { await el.decode(); } catch { URL.revokeObjectURL(el.src); toast('เปิดรูปนี้ไม่ได้'); return; } // 0.53.68 คืน URL ที่เปิดไม่ได้
  const r = el.naturalHeight / el.naturalWidth;
  let w = 640, hh = w * r; if (hh > 820) { hh = 820; w = hh / r; }
  const cy = (ed.sh * .42 - ed.vy) / sc(); // กลางจอที่กำลังดูอยู่
  let o = { id: G.pid('i'), x: Math.round((PW - w) / 2), y: Math.round(Math.max(40, cy - hh / 2)), w: Math.round(w), h: Math.round(hh), blob };
  if (pol != null) { // กระดานจากโหมดจดตอนครูสอน: โพลารอยด์ต่อท้ายหน้า เอียงนิด ๆ
    const fw = 620, { p, cap } = polPad(fw), iw = fw - p * 2, ih = Math.min(640, iw * r), y = contentEnd() + 50;
    o = { ...o, x: Math.round((PW - fw) / 2), y: Math.round(y), w: fw, h: Math.round(ih + p + cap), r: -.025, pol };
  }
  imgs.set(o.id, { el, ready: true, wait: new Set() });
  remember();
  ed.page = { ...ed.page, imgs: [...ed.page.imgs, o] };
  grow(o.y + o.h);
  queueMicrotask(() => flush()); // รูปหายแล้วหาใหม่ยาก เก็บทันที
  if (pol != null) { changed(); showAt(o.y); toast('แปะรูปกระดานลงหน้าแล้ว'); return; }
  ed.tool = 'lasso'; changed(); setSel({ ...G.emptySel(), imgs: [o.id] });
  toast('ลากเพื่อย้าย · จับมุมย่อขยาย · จับ ⟳ หมุน');
}

/* ---------- แถบภาพย่อทุกหน้า (แตะ "x / y") ---------- */
function toggleStrip() {
  if (ed.editing) commitText();
  ed.menu.hidden = true;
  ed.strip.hidden = !ed.strip.hidden;
  ed.root.classList.toggle('strip-on', !ed.strip.hidden);
  if (!ed.strip.hidden) paintStrip();
}
function paintStrip() {
  const list = pagesNow();
  put(ed.strip, list.map((p, i) => h('button.sk-film' + (i === ed.idx ? '.on' : ''), { type: 'button', role: 'option', 'aria-selected': String(i === ed.idx), 'aria-label': `หน้า ${i + 1}`,
    onclick: () => { toggleStrip(); turnTo(i); } }, thumb(p.id === ed.page.id ? ed.page : p, 120), h('span', String(i + 1)))),
    h('button.sk-film.add', { type: 'button', 'aria-label': 'เพิ่มหน้าใหม่', onclick: () => { if (!ed.adding) toggleStrip(); newPage(); }, html: '<i>' + si('plus') + '</i><span>ใหม่</span>' }));
  requestAnimationFrame(() => ed.strip.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }));
}

/* ---------- จอใหญ่: แผงทุกหน้าทางซ้าย (แบบ Canva) — แตะหน้า = ไปหน้านั้น · ภาพย่อหน้าปัจจุบันอัปเดตตามที่เขียน ---------- */
const wide = () => matchMedia('(min-width: 1100px)').matches;
const sideOn = () => !!ed.open && ed.sideOpen && wide();
function toggleSide() {
  if (ed.editing) commitText();
  ed.sideOpen = !ed.sideOpen; ed.sideKey = null;
  layout();
}
const addPageEnd = () => newPage();
function paintSide() {
  if (!ed.side) return;
  const on = sideOn();
  ed.side.hidden = !on; ed.root.classList.toggle('side-on', on);
  if (!on) { ed.sideKey = null; return; }
  const list = pagesNow(), key = list.map(p => p.id).join() + '|' + ed.idx;
  if (key !== ed.sideKey) {
    ed.sideKey = key;
    put(ed.side, h('p.sk-side-h', `${list.length} หน้า`), h('div.sk-side-list', list.map((p, i) => h('button.sk-sp' + (i === ed.idx ? '.on' : ''), { type: 'button', 'data-id': p.id, 'aria-label': `หน้า ${i + 1}`, 'aria-current': i === ed.idx ? 'page' : null, onclick: () => turnTo(i) },
      thumb(p.id === ed.page.id ? ed.page : p, 240), h('b', String(i + 1)))),
      h('button.sk-sp-add', { type: 'button', onclick: addPageEnd, html: si('plus') + '<span>เพิ่มหน้า</span>' })));
    requestAnimationFrame(() => ed.side?.querySelector('.sk-sp.on')?.scrollIntoView({ block: 'nearest' }));
  } else {
    clearTimeout(ed.sideT);
    ed.sideT = setTimeout(() => { const c = ed.side?.querySelector(`.sk-sp[data-id="${ed.page.id}"] canvas`); if (c) c.replaceWith(thumb(ed.page, 240)); }, 500);
  }
}

/* ---------- เมนูหน้า: กระดาษ · เพิ่ม/ลบ/ล้างหน้า ---------- */
function toggleMenu() {
  if (!ed.menu.hidden) { ed.menu.hidden = true; return; }
  ed.strip.hidden = true; ed.root.classList.remove('strip-on');
  put(ed.menu,
    h('p.sk-mh', 'กระดาษหน้านี้'),
    h('div.sk-papers', Object.entries(G.PAPERS).map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(ed.page.paper === k), onclick: () => setPaper(k) }, h('i.pp.pp-' + k), h('span', l)))),
    h('button.sk-mi', { type: 'button', onclick: () => { ed.menu.hidden = true; openLayers(); }, html: si('layers') + '<span>เลเยอร์ทั้งหมดในหน้า</span>' }),
    h('button.sk-mi', { type: 'button', onclick: () => { ed.menu.hidden = true; enterMemo(); }, html: si('memo') + '<span>โหมดท่องจำ (ปิดคำที่ไฮไลต์)</span>' }),
    h('button.sk-mi', { type: 'button', onclick: () => { ed.menu.hidden = true; openInsert('tpl'); }, html: si('tpl') + '<span>ใช้แม่แบบหน้า</span>' }),
    h('button.sk-mi', { type: 'button', onclick: () => { ed.menu.hidden = true; addAfter(); }, html: si('plus') + '<span>แทรกหน้าใหม่ถัดจากหน้านี้</span>' }),
    h('button.sk-mi', { type: 'button', onclick: () => sendToTask(), html: si('send') + '<span>ส่งไปโน้ตของงาน</span>' }),
    h('button.sk-mi', { type: 'button', onclick: () => { ed.menu.hidden = true; dupPage(); }, html: si('dup') + '<span>ทำสำเนาหน้านี้</span>' }),
    h('button.sk-mi', { type: 'button', onclick: () => { ed.menu.hidden = true; clearPage(); }, html: si('eraser') + '<span>ล้างหน้านี้</span>' }),
    h('button.sk-mi.danger', { type: 'button', onclick: () => { ed.menu.hidden = true; delPage(); }, html: si('trash') + '<span>ลบหน้านี้</span>' }));
  ed.menu.hidden = false;
}
/** เมนู ⋯ → "ส่งไปโน้ตของงาน": เลือกงาน (วิชาเดียวกับสมุดขึ้นก่อน) → หน้านี้ไปโผล่ในโน้ตหน้างานที่หน้าหลัก */
function sendToTask() {
  const sid = ed.book.subject_id;
  const tasks = S().tasks.filter(t => !t.deleted_at && t.status !== 'done')
    .sort((a, b) => (b.subject_id === sid) - (a.subject_id === sid) || (a.due_date || '9').localeCompare(b.due_date || '9')).slice(0, 8);
  const linked = id => S().attachments.some(a => a.task_id === id && a.kind === 'page' && a.page_id === ed.page.id);
  put(ed.menu,
    h('p.sk-mh', 'ส่งหน้านี้ไปโน้ตของงาน'),
    tasks.length ? tasks.map(t => { const s = subj(t.subject_id);
      return h('button.sk-mi.sk-task', { type: 'button', onclick: async () => {
        ed.menu.hidden = true; await flush();
        await app.store.linkPage(t.id, ed.page.id);
        toast(`เพิ่มไปโน้ตของ "${t.title}" แล้ว · ดูได้ที่หน้าหลัก`);
      } }, h('i', { style: { background: s.color || '#69778F' } }), h('span', h('b', t.title), h('small', [s.id ? s.name : '', t.due_date ? relDay(t.due_date, toYMD(new Date())) : 'ไม่มีกำหนดส่ง'].filter(Boolean).join(' · '))), linked(t.id) ? h('em', '✓ แล้ว') : '');
    }) : h('p.sk-empty', 'ยังไม่มีงานค้าง'));
  ed.menu.hidden = false;
}
/* ---------- 0.19 แผง "+ เพิ่ม" แบบ Canva: แม่แบบ · ข้อความ · รูปทรง · สติกเกอร์ · รูป ----------
   ทุกอย่างที่เพิ่ม = วางกลางจอที่กำลังดู + เลือกไว้ให้ (เครื่องมือเป็น "เลือก") → ลากย้าย/ย่อขยาย/แต่งต่อได้ทันที */
const INS_TABS = [['tpl', 'แม่แบบ', 'tpl'], ['text', 'ข้อความ', 'text'], ['shape', 'รูปทรง', 'shape'], ['stk', 'สติกเกอร์', 'sticker'], ['img', 'รูปภาพ', 'img'], ['class', 'ฟังครู', 'mic']];
function openInsert(tab = ed.insTab || 'tpl') {
  if (ed.editing) commitText();
  ed.menu.hidden = true; ed.strip.hidden = true; ed.root.classList.remove('strip-on');
  ed.insTab = tab; ed.ins.hidden = false; ed.root.classList.add('ins-on');
  paintInsert(); paintChrome();
}
function closeInsert() {
  if (!ed.ins || ed.ins.hidden) return;
  ed.ins.hidden = true; ed.root.classList.remove('ins-on'); paintChrome();
}
function paintInsert() {
  const tab = ed.insTab;
  const tabs = h('div.sk-ins-tabs', { role: 'tablist' }, INS_TABS.map(([k, l, ic]) =>
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { ed.insTab = k; paintInsert(); }, html: si(ic) + `<span>${l}</span>` })));
  let body;
  if (tab === 'tpl') {
    const blank = G.isBlank(ed.page);
    body = [h('p.sk-ins-tip', blank ? 'แตะแม่แบบที่ชอบ แล้วแตะกล่องไหนก็พิมพ์ได้เลย' : 'หน้านี้มีของแล้ว · แม่แบบจะเติมลงไป ไม่ทับของเดิม'),
      h('div.sk-ins-tpls', TEMPLATES.map(t => {
        const pv = { ...G.blankPage('pv', 0, 'lined'), ...buildTemplate(t.id) };
        return h('button.sk-ins-tpl', { type: 'button', 'aria-label': 'แม่แบบ ' + t.name, onclick: () => useTemplate(t) }, thumb(pv, 150), h('b', t.name), h('small', t.hint));
      }))];
  } else if (tab === 'text') {
    body = [h('p.sk-ins-tip', 'แตะแล้วพิมพ์ได้เลย · แต่งต่อได้จากแถบลอย'),
      h('div.sk-ins-texts', TEXT_PRESETS.map(p => h('button.sk-ins-text', { type: 'button', onclick: () => addTextPreset(p),
        style: { fontWeight: p.b ? 700 : 500, fontSize: Math.round(Math.min(26, p.s * .36)) + 'px', color: p.c || 'var(--ink)', background: p.bg || '', textAlign: p.al === 'c' ? 'center' : 'left' } }, p.label)))];
  } else if (tab === 'shape') {
    body = [h('p.sk-ins-tip', 'แตะเพื่อวาง · ลูกศรลากปลายไปเกาะรูปทรงได้'),
      h('div.sk-ins-shapes', Object.entries(SHAPES).map(([k, l]) => h('button', { type: 'button', 'aria-label': l, title: l, onclick: () => addShapeKind(k), html: si(k) + `<span>${l}</span>` })))];
  } else if (tab === 'stk') {
    body = STICKERS.map(g => [h('p.sk-sub', g.name), h('div.sk-stk' + (g.text ? '.txt' : ''), g.items.map(v => h('button', { type: 'button', 'aria-label': v, onclick: () => addSticker(v, !!g.text) }, v)))]);
  } else if (tab === 'class') {
    body = [h('p.sk-ins-tip', 'ในห้องเรียน: ครูพูดอะไรก็ขึ้นเป็นข้อความ ถ้าครูสั่งงานจะเพิ่มเป็นงานพร้อมกำหนดส่ง'),
      h('div.sk-ins-imgs',
        h('button.cls', { type: 'button', onclick: () => { closeInsert(); startClass(); }, html: si('mic') + '<b>เริ่มฟังครู</b><small>ถอดเสียงเป็นข้อความสด ๆ · วางลงหน้าเมื่อไหร่ก็ได้</small>' }),
        h('button', { type: 'button', onclick: () => { closeInsert(); boardPhoto(); }, html: si('camera') + '<b>ถ่ายกระดาน</b><small>แปะเป็นรูปโพลารอยด์ต่อท้ายหน้า พร้อมเวลา</small>' })),
      h('p.sk-ins-tip.sm', 'ไม่เก็บไฟล์เสียง · เบราว์เซอร์ถอดเสียงให้ (ต้องต่อเน็ต)')];
  } else {
    body = h('div.sk-ins-imgs',
      h('button', { type: 'button', onclick: () => { closeInsert(); insertImage(); }, html: si('img') + '<b>เลือกรูปจากเครื่อง</b><small>รูปกระดาน · สไลด์ครู · ภาพประกอบ</small>' }),
      h('button', { type: 'button', onclick: () => { closeInsert(); insertImage(true); }, html: si('camera') + '<b>ถ่ายรูปเลย</b><small>ถ่ายกระดาน/หนังสือแล้ววางลงหน้า</small>' }));
  }
  put(ed.ins, h('i.sk-ins-grab'), tabs, h('div.sk-ins-body', body));
}
/** จุดกลางจอที่กำลังดู (หน่วยหน้า) — ของที่เพิ่มไปโผล่ตรงที่มองอยู่ */
function viewCenter() {
  const x = Math.max(120, Math.min(PW - 120, (ed.sw / 2 - ed.vx) / sc()));
  let y = Math.max(80, (ed.sh * .42 - ed.vy) / sc());
  // ตรงนั้นมีของอยู่แล้ว = ขยับลงทีละนิด ไม่วางทับกันแบบ Canva
  for (let i = 0; i < 8 && G.hitItem(ed.page, x, y, 30, textH); i++) y += 90;
  return { x, y };
}
/** หลังเพิ่มของ: เครื่องมือเป็น "เลือก" แล้วเลือกชิ้นนั้นไว้ */
function afterInsert(sel) { closeInsert(); ed.tool = 'lasso'; paintChrome(); setSel(sel); }
function useTemplate(t) {
  const blank = G.isBlank(ed.page);
  remember(); const back = undoHere(); ed.page = applyTemplate(ed.page, t.id, blank);
  if (blank) app.store.updateBook(ed.book.id, { paper: ed.page.paper }).catch(() => {});
  closeInsert(); fitH(); setView(1, 0, 0); changed();
  toast(blank ? `ใช้แม่แบบ "${t.name}" แล้ว · แตะกล่องเพื่อพิมพ์` : `เติมแม่แบบ "${t.name}" ลงหน้าแล้ว`, { label: 'เลิกทำ', run: back });
  if (ed.tool !== 'text' && ed.tool !== 'lasso') { ed.tool = 'lasso'; paintChrome(); }
}
function addSticker(v, isLabel) {
  const c = viewCenter(), t = stickerText(v, c.x, c.y, isLabel);
  remember(); ed.page = { ...ed.page, texts: [...ed.page.texts, t] };
  grow(t.y + t.s * 1.5); changed();
  afterInsert({ ...G.emptySel(), texts: [t.id] });
}
function addShapeKind(k) {
  const c = viewCenter();
  remember();
  if (lineish(k)) {
    addLine({ a: { x: c.x - 160, y: c.y }, b: { x: c.x + 160, y: c.y }, c: col('shape'), w: G.SIZES.pen[ed.size.shape], hd: k === 'arrow' ? 1 : 0, st: 'straight' }, false);
    afterInsert({ ...G.emptySel(), lines: [ed.page.lines[ed.page.lines.length - 1].id] });
  } else {
    addShape({ k, ...defaultBox(k, c.x, c.y), c: col('shape'), f: ed.fill ?? 'tint', sw: G.SIZES.pen[ed.size.shape] }, false);
    afterInsert({ ...G.emptySel(), shapes: [ed.page.shapes[ed.page.shapes.length - 1].id] });
  }
  ed.shape = k;
}
function addTextPreset(p) {
  closeInsert();
  const c = viewCenter(), w = Math.min(PW - 80, p.w || 700);
  const t = { id: G.pid('t'), x: Math.round(Math.max(30, Math.min(PW - w - 30, c.x - w / 2))), y: Math.round(c.y - p.s * .7), w, s: p.s, c: p.c || col('text'), v: '', ...(p.b ? { b: true } : {}), ...(p.al ? { al: p.al } : {}), ...(p.bg ? { bg: p.bg } : {}) };
  editText(t, true, p.label);
}
/* ---------- 0.20 โหมดท่องจำ: ที่ไฮไลต์ไว้ = แถบปิดคำตอบ · แตะเพื่อเปิด · จำได้/ยังไม่ได้ · ผูกกับสอบที่ใกล้ที่สุด ---------- */
const coversNow = () => memoCovers(ed.page, textH);
function paintMemoChip() {
  if (!ed.memoChip) return;
  const n = ed.page.cover ? 0 : coversNow().length;
  ed.memoChip.hidden = !n || !!ed.memo || !!ed.editing;
  if (!ed.memoChip.hidden) ed.memoChip.innerHTML = si('memo') + `<span>ท่องจำ · ${n}</span>`;
  if (ed.memo && ed.memo.page !== ed.page.id) { // พลิกหน้าระหว่างท่อง = เริ่มหน้าใหม่
    if (n) { ed.memo = { page: ed.page.id, open: new Set(), ok: new Set(), again: new Set(), last: null }; paintMemo(); } else exitMemo();
  }
}
function enterMemo() {
  if (ed.editing) commitText();
  if (!coversNow().length) { toast('ใช้ปากกาเน้นทับคำตอบ/คำสำคัญก่อน แล้วเข้าโหมดท่องจำ ที่ไฮไลต์จะกลายเป็นแถบปิด'); return; }
  closeInsert(); ed.menu.hidden = true; setSel(null);
  ed.memo = { page: ed.page.id, open: new Set(), ok: new Set(), again: new Set(), last: null };
  ed.root.classList.add('memo-on'); ed.memoBar.hidden = false;
  paintMemo(); paintChrome(); setView(ed.z, ed.vx, ed.vy);
}
function exitMemo() {
  if (!ed.memo) return;
  ed.memo = null; ed.root.classList.remove('memo-on'); ed.memoBar.hidden = true;
  paintChrome(); setView(ed.z, ed.vx, ed.vy);
}
function memoTap(x, y) {
  const m = ed.memo, c = coverAt(coversNow(), x, y, 10 / sc());
  if (!c) return;
  if (m.open.has(c.id)) { m.open.delete(c.id); if (m.last === c.id) m.last = null; }
  else { m.open.add(c.id); m.last = c.id; navigator.vibrate?.(8); }
  paintMemo(); redraw();
}
function memoGrade(ok) {
  const m = ed.memo, id = m.last; if (!id) return;
  if (ok) { m.ok.add(id); m.again.delete(id); }
  else { m.again.add(id); m.ok.delete(id); m.open.delete(id); }
  m.last = null;
  const n = coversNow().length;
  if (ok && m.ok.size === n) toast(`จำได้ครบ ${n}/${n} แล้ว เก่งมาก!`);
  paintMemo(); redraw();
}
function memoAll(open) {
  const m = ed.memo, cs = coversNow();
  m.open = new Set(open ? cs.map(c => c.id) : []); m.last = null;
  if (!open) { m.ok.clear(); m.again.clear(); }
  paintMemo(); redraw();
}
function paintMemo() {
  const m = ed.memo; if (!m) return;
  const n = coversNow().length, opened = m.open.size, ex = nextExam(S().tasks, ed.book.subject_id, toYMD(new Date()));
  const exam = ex && h('div.sk-memo-exam', h('b', ex.days === 0 ? 'วันนี้' : String(ex.days), ex.days ? h('small', 'วัน') : ''),
    h('span', h('strong', ex.task.title), h('small', ex.days === 0 ? 'สอบวันนี้ · ทวนรอบสุดท้าย' : ex.days === 1 ? 'สอบพรุ่งนี้' : `อีก ${ex.days} วันสอบ`)));
  const bt = (cls, html, on, label) => h('button.' + cls, { type: 'button', onclick: on, html, 'aria-label': label || null });
  put(ed.memoBar,
    exam || '',
    h('div.sk-memo-head', h('span', { html: si('memo') + '<b>โหมดท่องจำ</b>' }), h('em', `เปิดแล้ว ${opened} / ${n}`), m.ok.size ? h('strong', `จำได้ ${m.ok.size} ✓`) : '',
      bt('sk-memo-x', si('close'), exitMemo, 'ออกจากโหมดท่องจำ')),
    h('div.sk-memo-bar', h('i', { style: { width: (n ? m.ok.size / n * 100 : 0) + '%' } }), h('i.open', { style: { width: (n ? Math.max(0, opened - m.ok.size) / n * 100 : 0) + '%' } })),
    m.last
      ? h('div.sk-memo-btns', bt('again', '<span>ยังไม่ได้ ↺</span>', () => memoGrade(false)), bt('ok', '<span>จำได้ ✓</span>', () => memoGrade(true)))
      : h('div.sk-memo-btns', bt('soft', '<span>ปิดทั้งหมด</span>', () => memoAll(false)), bt('soft', si('eye') + '<span>เปิดทั้งหมด</span>', () => memoAll(true))),
    m.last ? '' : h('p.sk-memo-tip', m.again.size ? `ยังจำไม่ได้ ${m.again.size} อัน (แถบสีแดง) ลองอีกรอบ` : 'นึกคำตอบในใจก่อน แล้วแตะแถบเพื่อเปิดดู'));
}
function drawMemo(ctx) {
  const m = ed.memo, S1 = 1 / sc();
  for (const c of coversNow()) {
    const w = c.x1 - c.x0, hh = c.y1 - c.y0, r = Math.min(14, hh / 3);
    ctx.save();
    if (!m.open.has(c.id)) {
      ctx.fillStyle = m.again.has(c.id) ? '#E5484D' : coverColor(c.c);
      ctx.shadowColor = 'rgba(11,27,77,.25)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      ctx.beginPath(); ctx.roundRect?.(c.x0, c.y0, w, hh, r) ?? ctx.rect(c.x0, c.y0, w, hh); ctx.fill();
      ctx.shadowColor = 'transparent';
      const fs = Math.max(16, Math.min(30, hh * .42));
      if (w > fs * 2.6) { ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = `700 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.again.has(c.id) ? 'ลองอีกที ↺' : 'แตะดู', c.x0 + w / 2, c.y0 + hh / 2 + fs * .05); }
    } else {
      ctx.lineWidth = 3 * S1; ctx.strokeStyle = m.ok.has(c.id) ? '#16B76A' : '#0A6CF1';
      if (!m.ok.has(c.id)) ctx.setLineDash([7 * S1, 5 * S1]);
      ctx.beginPath(); ctx.roundRect?.(c.x0 - 4, c.y0 - 4, w + 8, hh + 8, r + 4) ?? ctx.rect(c.x0 - 4, c.y0 - 4, w + 8, hh + 8); ctx.stroke();
    }
    ctx.restore();
  }
}
/* ---------- 0.20 จดตอนครูสอน: ฟังครู → ข้อความสด · วางลงหน้า · ครูสั่งงาน → เป็นงาน · ถ่ายกระดาน → โพลารอยด์ ---------- */
const FATAL_MIC = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'start-failed', 'language-not-supported', 'unsupported', 'not_granted', 'unavailable', 'dismissed', 'no_gesture', 'rate_limited', 'upstream_error', 'invalid_argument']);
const hhmm = () => new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
/** ท้ายสุดของของบนหน้า (หน่วยหน้า) — ของจากห้องเรียนต่อท้ายเหมือนจดลงสมุดจริง */
function contentEnd() {
  const all = {}; for (const k of G.KINDS) all[k] = (ed.page[k] || []).map(o => o.id);
  return Math.max(150, G.selBox(ed.page, all, textH)?.y1 || 0);
}
function showAt(y) { glide(ed.z, ed.vx, Math.min(0, ed.sh * .3 - y * sc()), 320); }
/** ต้องเรียกจากการแตะโดยตรง (ไมค์ต้องเริ่มจากการแตะ) */
function startClass() {
  if (ed.memo) exitMemo();
  if (!speechEngine()) { toast('เครื่องนี้ฟังเสียงไม่ได้ ใช้ "ถ่ายกระดาน" หรือพิมพ์แทนนะ'); return; }
  ed.cl ||= { text: '', cur: '', placed: 0, taskFrom: 0, t0: Date.now(), on: false, err: '' };
  ed.cl.on = true; ed.cl.err = '';
  ed.clsCard.hidden = false; ed.root.classList.add('class-on');
  clearInterval(ed.cl.tick); ed.cl.tick = setInterval(paintClassTime, 1000);
  listenLoop(); paintClass();
}
function listenLoop() {
  const cl = ed.cl; if (!cl?.on) return;
  const base = cl.text;
  const r = cl.rec = startListening({ // ตัวฟังเก่าที่หยุดแล้วส่ง onEnd มาทีหลัง → ไม่สน (กันฟังซ้อนสองตัว ไมค์ค้าง)
    onText: v => { if (ed.cl !== cl || cl.rec !== r) return; cl.cur = (base ? base + ' ' : '') + v; paintClassText(); },
    onEnd: (v, err) => {
      if (ed.cl !== cl || cl.rec !== r) return;
      cl.text = ((base ? base + ' ' : '') + (v || '')).trim(); cl.cur = cl.text;
      if (!cl.on) { paintClass(); return; }
      if (err && FATAL_MIC.has(err)) { cl.on = false; cl.err = err === 'not-allowed' || err === 'not_granted' ? 'ไม่ได้อนุญาตไมโครโฟน' : 'ฟังต่อไม่ได้ตอนนี้'; paintClass(); return; }
      setTimeout(listenLoop, 250); // เบราว์เซอร์หยุดเองตอนครูเงียบ → ฟังต่อให้
    },
  });
}
function pauseClass() { const cl = ed.cl; if (!cl) return; if (cl.on) { cl.on = false; cl.text = classText(); const r = cl.rec; cl.rec = null; r?.stop(); paintClass(); } else startClass(); }
function stopClass(silent = false) {
  const cl = ed.cl; if (!cl) return;
  cl.on = false; clearInterval(cl.tick); try { cl.rec?.abort(); } catch {}
  ed.cl = null; ed.clsCard.hidden = true; ed.root.classList.remove('class-on');
  if (!silent) paintChrome();
}
const classText = () => (ed.cl?.cur || ed.cl?.text || '').trim();
/** วางส่วนที่ครูพูดซึ่งยังไม่ได้วางลงท้ายหน้า: หัวเล็ก "ครูพูด · เวลา" + ข้อความ */
function placeClass(quiet = false) {
  const cl = ed.cl; if (!cl) return;
  const all = classText(), part = all.slice(cl.placed).trim();
  if (!part) { if (!quiet) toast('ยังไม่มีข้อความใหม่ให้วาง'); return; }
  const y = contentEnd() + 40;
  const head = { id: G.pid('t'), x: 60, y, w: 880, s: 26, c: '#69778F', v: `ครูพูด · ${hhmm()}` };
  const body = { id: G.pid('t'), x: 60, y: y + 44, w: 880, s: 34, c: col('text'), v: part };
  remember(); ed.page = { ...ed.page, texts: [...ed.page.texts, head, body] };
  cl.placed = all.length;
  grow(body.y + textH(body)); changed();
  if (!quiet) { showAt(y); toast('วางลงหน้าแล้ว · ไฮไลต์คำสำคัญไว้ท่องจำได้'); }
  paintClass();
}
/** ครูสั่งงาน → แยกเป็นงาน (วิชาของสมุดนี้ถ้าครูไม่ได้บอก) + ป้าย "งานใหม่" บนหน้า */
async function classToTasks() {
  const cl = ed.cl; if (!cl) return;
  const all = classText(), part = all.slice(cl.taskFrom);
  const ds = tasksFromLecture(part, { subjects: S().subjects });
  if (!ds.length) { toast('ยังไม่ได้ยินครูสั่งงาน เช่น "การบ้านแบบฝึกหัดหน้า 20 ส่งวันศุกร์"'); return; }
  const sid = ed.book.subject_id || null, key = G.pid('cls');
  const items = ds.map((d, i) => ({ title: d.title, subject_id: d.subject_id || sid, type: d.type || 'homework', due_date: d.due_date || null, due_time: d.due_time || null, source: 'teacher', draft_key: `${key}-${i}` }));
  try {
    const saved = await app.store.addTasks(items);
    const when = new Date().toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    for (const t of saved) { const d = ds[items.findIndex(x => x.draft_key === t.draft_key)]; if (d?.raw) await app.store.addAttachment(t.id, { kind: 'text', text: `ครูพูด · ${when}\n“${d.raw.slice(0, 1800)}”` }); }
    cl.taskFrom = all.length;
    if (!ed.open) return;
    remember();
    let y = contentEnd() + 30;
    for (const t of saved) {
      const due = t.due_date ? ' · ส่ง ' + relDay(t.due_date, toYMD(new Date())) : '';
      addShape({ k: 'round', x: 60, y, w: 880, h: 84, c: '#16B76A', f: 'tint', sw: 3 }, false);
      const sh = ed.page.shapes[ed.page.shapes.length - 1];
      ed.page = { ...ed.page, shapes: ed.page.shapes.map(o => o.id === sh.id ? { ...o, v: `งานใหม่: ${t.title}${due}`, s: 28 } : o) };
      y += 100;
    }
    changed(); showAt(y - 100);
    toast(`เพิ่ม ${saved.length} งานแล้ว · ดูได้ที่หน้าหลัก`);
  } catch (e) { toast(e.message || 'เพิ่มงานไม่สำเร็จ'); }
}
function boardPhoto() { insertImage(true, `กระดาน ${hhmm()}`); }
function paintClassTime() { const el = ed.clsCard?.querySelector('.sk-class-time'); if (el && ed.cl) { const s = Math.floor((Date.now() - ed.cl.t0) / 1000); el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; } }
function paintClassText() {
  const el = ed.clsCard?.querySelector('.sk-class-q'); if (!el || !ed.cl) return;
  const all = classText(), part = all.slice(ed.cl.placed).trim();
  el.textContent = part ? '“' + (part.length > 150 ? '…' + part.slice(-150) : part) + '”' : (ed.cl.on ? 'ฟังอยู่… ครูพูดอะไรจะขึ้นตรงนี้' : 'หยุดฟังอยู่');
  el.classList.toggle('empty', !part);
}
function paintClass() {
  const cl = ed.cl; if (!cl) return;
  put(ed.clsCard,
    h('div.sk-class-head',
      h('button.sk-class-mic' + (cl.on ? '.on' : ''), { type: 'button', 'aria-label': cl.on ? 'หยุดฟังชั่วคราว' : 'ฟังต่อ', onclick: pauseClass, html: si('mic') }),
      h('span', h('b', cl.err || (cl.on ? 'กำลังฟังครู' : 'หยุดฟังอยู่ · แตะไมค์เพื่อฟังต่อ')), h('small.sk-class-time', '00:00')),
      cl.on ? h('i.sk-class-wave', [0, 1, 2, 3, 4, 5, 6].map(() => h('i'))) : '',
      h('button.sk-memo-x', { type: 'button', 'aria-label': 'เลิกฟังครู', onclick: () => { placeClass(true); stopClass(); }, html: si('close') })),
    h('p.sk-class-q'),
    h('div.sk-class-btns',
      h('button.place', { type: 'button', onclick: () => placeClass() }, 'วางลงหน้า ↓'),
      h('button.task', { type: 'button', onclick: () => classToTasks() }, '+ เป็นงาน'),
      h('button.cam', { type: 'button', 'aria-label': 'ถ่ายกระดาน', onclick: boardPhoto, html: si('camera') })));
  paintClassTime(); paintClassText();
}
function setPaper(k) {
  ed.page = { ...ed.page, paper: k };
  app.store.updateBook(ed.book.id, { paper: k }).catch(() => {});
  ed.menu.hidden = true; changed();
}
function clearPage() {
  if (G.isBlank(ed.page)) return;
  remember(); const back = undoHere(); ed.page = { ...ed.page, strokes: [], texts: [], imgs: [], shapes: [], lines: [] }; setSel(null); changed();
  toast('ล้างหน้าแล้ว', { label: 'เลิกทำ', run: back });
}
async function dupPage() { await flush(); const p = await app.store.duplicatePage(ed.page.id); if (p) { await turnTo(pagesNow().findIndex(x => x.id === p.id)); toast('ทำสำเนาหน้าแล้ว'); } }
const addAfter = () => newPage(ed.page.id);
async function delPage() {
  const n = pagesNow().length;
  const ok = await confirmBox({ title: n > 1 ? `ลบหน้า ${ed.idx + 1}?` : 'ล้างหน้าเดียวของสมุด?', body: 'ลบแล้วกู้คืนไม่ได้', ok: 'ลบ', danger: true });
  if (!ok || !ed.open) return;
  clearTimeout(ed.saveT);
  if (n === 1) { ed.page = { ...ed.page, strokes: [], texts: [], imgs: [], shapes: [], lines: [] }; ed.hist.delete(ed.page.id); await flush(); redraw(); paintChrome(); return; }
  await app.store.removePage(ed.page.id);
  ed.hist.delete(ed.page.id);
  const list = pagesNow(); ed.idx = Math.min(ed.idx, list.length - 1); ed.savedPage = ed.page = G.settleZ(G.norm(list[ed.idx]));
  fitH(); setView(1, 0, 0);
  setSel(null); redraw(); paintChrome();
}

/* ---------- พลิกหน้า: ภาพหน้าเดิมพลิกออกทางซ้ายทั้งจอ ---------- */
async function turn(d) {
  if (ed.busy || ed.adding) return;
  const n = pagesNow().length;
  if (d > 0 && ed.idx === n - 1) return newPage();
  turnTo(ed.idx + d);
}
/** 0.53.68 เพิ่มหน้า (ท้ายเล่ม หรือถัดจาก after) — ตั้งธงก่อน await กันแตะ "+" รัว ๆ แล้วได้สองหน้า */
async function newPage(after = null) {
  if (ed.busy || ed.adding) return;
  ed.adding = true;
  try {
    if (!await flush()) return;
    const p = await app.store.addPage(ed.book.id, after);
    if (ed.open) await turnTo(pagesNow().findIndex(x => x.id === p.id), true);
  } finally { ed.adding = false; }
}
async function turnTo(i, fresh = false) {
  const list = pagesNow();
  if (i < 0 || i >= list.length || i === ed.idx || ed.busy) { if (fresh === false && i === ed.idx) paintChrome(); return; }
  ed.busy = true;
  try { await flipTo(i); } finally { ed.busy = false; } // 0.53.68 บันทึกพลาด/โยนกลางทาง ต้องไม่ค้าง busy จนหน้าเขียนแข็ง
}
async function flipTo(i) {
  if (ed.editing) commitText();
  setSel(null);
  cancelAnimationFrame(ed.flingR); cancelAnimationFrame(ed.glideR);
  if (!await flush()) return; // บันทึกไม่ผ่าน = อยู่หน้าเดิม ของไม่หาย
  const dir = i > ed.idx ? 1 : -1, next = pagesNow()[i];
  const flipper = h('canvas.sk-flip', { width: ed.base.width, height: ed.base.height });
  const fx = flipper.getContext('2d');
  if (dir > 0) fx.drawImage(ed.base, 0, 0);
  ed.idx = i; ed.savedPage = ed.page = G.settleZ(G.norm(next)); fitH();
  Object.assign(ed, { z: 1, vx: 0, vy: 0 }); setView(1, 0, 0); redraw();
  if (dir < 0) { fx.drawImage(ed.base, 0, 0); } // หน้าก่อนหน้าพลิกกลับเข้ามา
  const shade = h('i.sk-shade');
  ed.stage.append(flipper, shade);
  paintChrome();
  const dur = reduced() ? 160 : 560;
  const frames = reduced() ? [{ opacity: 1 }, { opacity: 0 }]
    : dir > 0 ? [{ transform: 'rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'rotateY(-60deg)', filter: 'brightness(.95)', offset: .55 }, { transform: 'rotateY(-98deg)', filter: 'brightness(.78)' }]
      : [{ transform: 'rotateY(-98deg)', filter: 'brightness(.78)' }, { transform: 'rotateY(-40deg)', filter: 'brightness(.95)', offset: .45 }, { transform: 'rotateY(0deg)', filter: 'brightness(1)' }];
  if (reduced() && dir < 0) frames.reverse();
  const a = flipper.animate(frames, { duration: dur, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' });
  shade.animate([{ opacity: dir > 0 ? 0 : .45 }, { opacity: .45, offset: .5 }, { opacity: dir > 0 ? .45 : 0 }], { duration: dur, fill: 'forwards' });
  try { await a.finished; } catch {}
  flipper.remove(); shade.remove();
  app.store.updateBook(ed.book.id, { last_page: ed.page.id }).catch(() => {});
}

/* ---------- เข้า/ออก: กระดาษเต็มจอขยายจากภาพย่อ · ออกแล้วย่อกลับไปที่ภาพย่อในหน้า "ทุกหน้า" ---------- */
/** ส่วนบนของหน้า (สัดส่วนเดียวกับภาพย่อ) อยู่ตรงไหนบนจอ → transform + clip ที่ทำให้มันไปทับกรอบ r พอดี */
function fitTo(r) {
  const sr = ed.stage.getBoundingClientRect(), s = sc();
  const x0 = ed.vx, y0 = ed.vy, w = PW * s, hgt = PH * s;
  const k = r.width / w;
  return {
    transform: `translate(${r.left - sr.left - x0 * k}px, ${r.top - sr.top - y0 * k}px) scale(${k})`,
    clipPath: `inset(${y0}px ${Math.max(0, sr.width - x0 - w)}px ${Math.max(0, sr.height - y0 - hgt)}px ${x0}px round ${6 / k}px)`,
  };
}
function zoomFrom(r) {
  const root = ed.root;
  root.classList.add('zoom');
  requestAnimationFrame(() => root.classList.add('in'));
  redraw();
  ed.stage.animate([fitTo(r), { transform: 'none', clipPath: 'inset(0px 0px 0px 0px round 0px)' }],
    { duration: 440, easing: 'cubic-bezier(.2,.8,.2,1)' }).finished.finally(() => root.classList.remove('zoom'));
}
export async function closeSketch(fromPop = false) {
  if (!ed.open || ed.closing) return;
  ed.closing = true;
  if (ed.editing) commitText();
  if (!await flush(false)) { // เก็บหน้านี้ไม่ได้ (ที่เก็บเต็ม) = ถามก่อน ไม่ปิดทิ้งทั้งที่ยังไม่ได้เก็บ
    if (fromPop) { pushBack({ sketch: 1 }); fromPop = false; }
    if (!await confirmBox({ title: 'ยังไม่ได้บันทึกหน้านี้', body: 'เครื่องเก็บของที่เพิ่งวาดไม่ได้ ถ้าออกตอนนี้จะหาย', ok: 'ออกทั้งที่ไม่ได้บันทึก', cancel: 'อยู่ต่อ', danger: true })) { ed.closing = false; return; }
  }
  ed.memo = null;
  if (ed.crop) endCrop(true);
  if (ed.cl) { placeClass(true); stopClass(true); }
  setSel(null);
  cancelAnimationFrame(ed.flingR); cancelAnimationFrame(ed.glideR);
  try { await flush(false); } catch {}
  app.store.setPref('sketch', { tool: ed.tool, shape: ed.shape, fill: ed.fill, lstyle: ed.lstyle, side: ed.sideOpen, color: ed.color, dcolor: ed.dcolor, size: ed.size, tipped: true, tipped12: true, tipped19: true, tipped21: true }, false).catch(() => {});
  await app.store.updateBook(ed.book.id, { last_page: ed.page.id }).catch(() => {}); // แจ้งทั้งแอป → หน้า "ทุกหน้า" วาดภาพย่อใหม่
  if (!fromPop) { dropBack('sketch'); await settled(); }
  const root = ed.root, pageId = ed.page.id;
  document.removeEventListener('keydown', ed.onKey);
  document.removeEventListener('visibilitychange', ed.onHide); removeEventListener('pagehide', ed.onHide);
  ed.ro.disconnect();
  if (!ed.stay) { app.svTab = 'notes'; if (location.hash !== homeOf(ed.book)) location.hash = homeOf(ed.book); }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const target = ed.stay ? document.querySelector(`.nitem.page[data-page="${pageId}"]`) : document.querySelector(`.bk-thumb[data-id="${pageId}"]`);
  document.body.classList.remove('sk-on');
  if (target && !reduced()) {
    if (!ed.stay) target.scrollIntoView({ block: 'center' });
    setView(1, 0, 0); redraw(); // ภาพย่อเป็นส่วนบนของหน้า → กลับไปบนสุดก่อนย่อ
    const r = target.querySelector('canvas').getBoundingClientRect();
    target.classList.add('landing');
    root.classList.add('out');
    await ed.stage.animate([{ transform: 'none', clipPath: 'inset(0px 0px 0px 0px round 0px)' }, fitTo(r)],
      { duration: 460, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished.catch(() => {});
    target.classList.remove('landing');
  } else {
    root.classList.add('out');
    await new Promise(r => setTimeout(r, 200));
  }
  root.remove();
  for (const id of [...imgs.keys()]) if (imgs.get(id).ready) dropImg(id); // 0.53.68 คืนรูปที่ค้าง (ภาพย่อรอบหน้าโหลดใหม่เอง)
  Object.assign(ed, { open: false, closing: false, root: null });
}

/* =================== เล่ม: สมุดของวิชา · โปรเจกต์ · ตารางทุกหน้า (#/book/<id>) =================== */
/** สมุดของวิชา (เล่มแรกที่ผูกวิชานั้น) */
export const subjectBook = sid => S().books.filter(b => b.subject_id === sid).sort((a, b) => a.created_at.localeCompare(b.created_at))[0] || null;
/** โปรเจกต์ = เล่มที่ไม่ใช่สมุดหลักของวิชาไหน */
export const projectBooks = () => S().books.filter(b => !(b.subject_id && S().subjects.some(s => s.id === b.subject_id) && subjectBook(b.subject_id)?.id === b.id))
  .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
/** หน้าที่ปิดสมุดแล้วกลับไป: สมุดวิชา → หน้าวิชา · โปรเจกต์ → หน้ารวมของเล่ม */
const homeOf = b => { const s = bookFace(b).subject; return s ? '#/subject/' + s.id : '#/book/' + b.id; };
/** แตะปุ่มสร้างซ้ำระหว่างรอ = ได้อันเดียว */
let making = false;
const single = async run => { if (making) return; making = true; try { return await run(); } catch (e) { toast(saveError(e)); } finally { making = false; } };
/** เปิดสมุดของวิชา (ยังไม่มี = สร้างพร้อมหน้าปก แล้วเปิดที่หน้าปก) */
export const openSubjectBook = (sid, pageId = null, fromEl = null) => single(async () => {
  let b = subjectBook(sid);
  if (!b) { const s = subj(sid); b = await app.store.addBook({ title: s.name, color: s.color, subject_id: sid, cover: true }); }
  app.svTab = 'notes';
  if (location.hash !== homeOf(b)) location.hash = homeOf(b);
  setTimeout(() => openSketch(b.id, pageId, fromEl), 30);
});

let shown = null; // ภาพย่อค่อย ๆ โผล่เฉพาะตอนเพิ่งเปิด (วาดใหม่ตอนข้อมูลเปลี่ยนไม่ต้องเล่นซ้ำ)
const fmtDay = iso => { const d = toYMD(new Date(iso)), t = toYMD(new Date()); return d === t ? 'วันนี้' : relDay(d, t); };
/** ตารางภาพย่อทุกหน้าของเล่ม (ใช้ทั้งหน้าวิชาและหน้าโปรเจกต์) + ปุ่ม "เขียนต่อ" */
export function pageGrid(b) {
  const list = app.store.pagesOf(b.id);
  const anim = shown !== b.id; shown = b.id;
  const open = (p, el) => openSketch(b.id, p?.id || null, el);
  return [
    h('div.bk-grid' + (anim ? '.anim' : ''), list.map((p, i) => h('button.bk-thumb' + (p.id === b.last_page ? '.last' : ''), { type: 'button', 'data-id': p.id, 'aria-label': `หน้า ${i + 1}`, style: { '--n': i },
      onclick: e => open(p, e.currentTarget.querySelector('canvas')) }, thumb(p, 300), h('span', h('b', String(i + 1)), h('small', p.cover ? 'หน้าปก' : G.pageTitle(p) || '')))),
    h('button.bk-thumb.bk-add', { type: 'button', 'aria-label': 'เพิ่มหน้าใหม่', onclick: () => single(async () => { const p = await app.store.addPage(b.id); await app.store.updateBook(b.id, { last_page: p.id }); open(p, document.querySelector(`.bk-thumb[data-id="${p.id}"] canvas`)); }) },
      h('i', { html: si('plus') }), h('span', h('b', 'หน้าใหม่')))),
    h('button.bk-go', { type: 'button', onclick: () => open(null, document.querySelector(`.bk-thumb[data-id="${b.last_page}"] canvas`)), html: si('pen') + '<span>เขียนต่อ</span>' }),
  ];
}
/** แผงโน้ตในหน้าวิชา: มีสมุดแล้ว = ทุกหน้า · ยังไม่มี = ชวนเริ่มจด */
export function notesPanel(sid) {
  const b = subjectBook(sid);
  if (b) return pageGrid(b);
  shown = null;
  const s = subj(sid);
  return h('div.sv-empty', { style: { '--c': s.color } },
    h('div.sv-stack', h('i'), h('i'), h('i', h('b', s.name))),
    h('b', `เริ่มสมุด${s.name}`), h('p', 'ได้หน้าปกพร้อมสารบัญ แล้วเขียนต่อได้เลย'),
    h('button.btn.primary.auto', { type: 'button', onclick: () => openSubjectBook(sid) }, 'เริ่มจด'));
}

/** หน้ารวมของโปรเจกต์ */
export function bookView(root, id) {
  const b = S().books.find(x => x.id === id);
  if (!b) { shown = null; put(root, h('div.phead', h('button.iconbtn', { 'aria-label': 'กลับ', html: ic('back'), onclick: () => { location.hash = '#/notebook'; } }), h('h1', 'ไม่พบสมุด'))); return; }
  const f = bookFace(b);
  if (f.subject && subjectBook(f.subject.id)?.id === b.id) { app.svTab = 'notes'; location.replace('#/subject/' + f.subject.id); return; }
  const list = app.store.pagesOf(id);
  put(root,
    h('div.phead.bk-head',
      h('button.iconbtn', { 'aria-label': 'กลับไปสมุด', html: ic('back'), onclick: () => { location.hash = '#/notebook'; } }),
      h('span'), h('button.iconbtn', { 'aria-label': 'ตั้งค่าสมุด', html: si('more'), onclick: () => bookMenu(b) })),
    h('div.sv-hero', h('span.sv-book', { style: { '--c': f.color } }),
      h('div', h('small', f.subject ? `โปรเจกต์ · ${f.subject.name}` : 'โปรเจกต์'), h('h1', f.title), h('p', `${list.length} หน้า · แก้ล่าสุด ${fmtDay(b.updated_at)}`))),
    pageGrid(b));
}

function bookMenu(b) {
  openModal({
    title: b.title, label: 'ตั้งค่าสมุด',
    body: [
      h('button.sk-mi', { type: 'button', onclick: () => { closeModal(); bookDialog(b); }, html: si('edit') + '<span>เปลี่ยนชื่อ / สีปก</span>' }),
      h('button.sk-mi.danger', { type: 'button', onclick: async () => {
        closeModal();
        const ok = await confirmBox({ title: `ลบ "${b.title}"?`, body: `ทุกหน้า (${app.store.pagesOf(b.id).length} หน้า) จะหายไป กู้คืนไม่ได้`, ok: 'ลบทั้งเล่ม', danger: true });
        if (!ok) return;
        location.hash = '#/notebook';
        await app.store.deleteBook(b.id);
        toast('ลบแล้ว');
      }, html: si('trash') + '<span>ลบทั้งเล่ม</span>' }),
    ],
  });
}

/** กล่องเล่มใหม่ (โปรเจกต์ / วิชาใหม่) — หรือแก้ชื่อและสีของโปรเจกต์ (ส่ง b) */
export function bookDialog(b = null) {
  const st = { kind: 'project', title: b?.title || '', color: b?.color || SUBJECT_COLORS[(S().books.length + 4) % SUBJECT_COLORS.length], paper: b?.paper || 'lined', cover: true };
  const name = h('input.bk-in', { value: st.title, maxLength: 40, 'aria-label': 'ชื่อ', oninput: e => { st.title = e.target.value; prev(); } }), nameBox = floatLabel(name, 'ชื่อ');
  const pv = h('div.nb-book.big', { 'aria-hidden': 'true' });
  const prev = () => {
    pv.style.setProperty('--c', st.color);
    put(pv, h('b', st.title.trim() || (st.kind === 'subject' ? 'วิชาใหม่' : 'โปรเจกต์')), h('small', st.kind === 'subject' ? 'วิชา' : 'โปรเจกต์'));
    nameBox.setLabel(st.kind === 'subject' ? 'ชื่อวิชา' : 'ชื่อโปรเจกต์');
    name.placeholder = st.kind === 'subject' ? 'เช่น ประวัติศาสตร์' : 'เช่น โครงงานวิทย์ · ติวสอบเข้า';
  };
  const seg = b ? null : h('div.nb-seg');
  const paintSeg = () => seg && put(seg, [['project', 'โปรเจกต์'], ['subject', 'วิชาใหม่']].map(([k, l]) =>
    h('button', { type: 'button', 'aria-pressed': String(st.kind === k), onclick: () => { st.kind = k; paintSeg(); prev(); } }, l)));
  const colors = h('div.bk-colors');
  const paintColors = () => put(colors, SUBJECT_COLORS.map(c => h('button', { type: 'button', 'aria-label': 'สีปก ' + c, 'aria-pressed': String(st.color === c), style: { '--sw': c }, onclick: () => { st.color = c; paintColors(); prev(); } })));
  const firsts = h('div.nb-firsts');
  const paintFirsts = () => put(firsts, [[true, 'หน้าปก + สารบัญ', 'เปิดมาเจอหน้าปก สารบัญขึ้นเอง'], [false, 'เริ่มเขียนเลย', 'ไม่มีหน้าปก']].map(([v, l, d]) =>
    h('button', { type: 'button', 'aria-pressed': String(st.cover === v), onclick: () => { st.cover = v; paintFirsts(); } }, h('i.' + (v ? 'pf-cover' : 'pf-plain'), { style: { '--c': st.color } }), h('span', h('b', l), h('small', d)))));
  const papers = h('div.sk-papers');
  const paintPapers = () => put(papers, Object.entries(G.PAPERS).map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(st.paper === k), onclick: () => { st.paper = k; paintPapers(); } }, h('i.pp.pp-' + k), h('span', l))));
  paintSeg(); paintColors(); paintFirsts(); paintPapers(); prev();
  const go = h('button.btn.primary.wide', { type: 'button', onclick: () => single(async () => {
    const title = st.title.trim();
    if (!title) { name.focus(); toast(st.kind === 'subject' ? 'ตั้งชื่อวิชาก่อน' : 'ตั้งชื่อโปรเจกต์ก่อน'); return; }
    if (b) { await app.store.updateBook(b.id, { title, color: st.color }); closeModal(); return; }
    let target;
    if (st.kind === 'subject') {
      const s = await app.store.ensureSubject(title);
      await app.store.updateSubject(s.id, { color: st.color, hidden: false });
      target = subjectBook(s.id) || await app.store.addBook({ title, color: st.color, paper: st.paper, subject_id: s.id, cover: st.cover });
    } else target = await app.store.addBook({ title, color: st.color, paper: st.paper, cover: st.cover });
    closeModal();
    await settled(); // ปิดกล่องแล้วเบราว์เซอร์ถอยประวัติ — รอให้เสร็จก่อน ไม่งั้นจะถอยทับหน้าที่เพิ่งเปิด
    app.svTab = 'notes';
    location.hash = homeOf(target);
    setTimeout(() => openSketch(target.id), 40);
  }) }, b ? 'บันทึก' : 'สร้างแล้วเปิดหน้าแรก');
  openModal({
    title: b ? 'แก้โปรเจกต์' : 'เล่มใหม่', label: b ? 'แก้โปรเจกต์' : 'สร้างเล่มใหม่',
    isDirty: () => !b && !!st.title.trim(),
    body: h('div.bk-form', seg, h('div.bk-pv', pv), nameBox, h('p.bk-lb', 'สีปก'), colors,
      b ? '' : [h('p.bk-lb', 'หน้าแรก'), firsts, h('p.bk-lb', 'กระดาษ'), papers]),
    foot: go,
  });
  if (!b) setTimeout(() => name.focus(), 320);
}

/* =================== หน้าในสมุด ↔ โน้ตของงาน (หน้าหลัก ดึงลง) =================== */
/** สมุดที่ใช้จดให้งานนี้: งานมีวิชา = สมุดของวิชา (ยังไม่มี = สร้างพร้อมหน้าปก) · ไม่มีวิชา = โปรเจกต์ "โน้ตทั่วไป" */
async function bookForTask(t) {
  const s = t.subject_id && S().subjects.find(x => x.id === t.subject_id);
  if (s) return subjectBook(s.id) || app.store.addBook({ title: s.name, color: s.color, subject_id: s.id, cover: true });
  return S().books.find(b => !b.subject_id && b.title === 'โน้ตทั่วไป') || app.store.addBook({ title: 'โน้ตทั่วไป', color: '#64748B' });
}
/** "เขียนในสมุด" จากโน้ตหน้างาน: หน้าใหม่ท้ายสมุด หัวข้อ = ชื่องาน (ขึ้นสารบัญเอง) · ผูกกับงาน · เปิดเขียนเลย ปิดแล้วกลับมาที่เดิม */
export async function writeForTask(t) {
  const b = await bookForTask(t);
  const list = app.store.pagesOf(b.id), last = list[list.length - 1];
  const empty = last && !last.cover && G.isBlank(last);
  const p = empty ? last : await app.store.addPage(b.id);
  const page = await app.store.savePage({ ...p, texts: [{ id: G.pid('t'), x: 140, y: 150, w: 760, s: 52, c: '#0B1B4D', v: t.title }] }, false);
  await app.store.updateBook(b.id, { last_page: page.id });
  await app.store.linkPage(t.id, page.id);
  openSketch(b.id, page.id, null, { stay: true });
}
/** "เลือกหน้าจากสมุด": ทุกหน้าของทุกเล่ม (สมุดวิชาของงานขึ้นก่อน) แตะ = ผูกกับงาน */
export function pickPageForTask(t) {
  const first = t.subject_id && subjectBook(t.subject_id);
  const books = [...(first ? [first] : []), ...S().books.filter(b => b !== first)].filter(b => app.store.pagesOf(b.id).some(p => !p.cover));
  if (!books.length) { toast('ยังไม่มีหน้าในสมุด ลอง "เขียนในสมุด" ก่อน'); return; }
  const done = new Set(S().attachments.filter(a => a.task_id === t.id && a.kind === 'page').map(a => a.page_id));
  openModal({
    title: 'เลือกหน้าจากสมุด', label: 'เลือกหน้าจากสมุด',
    body: books.map(b => { const f = bookFace(b), ps = app.store.pagesOf(b.id);
      return h('section.pk-book', h('h3', h('i', { style: { background: f.color } }), f.title),
        h('div.pk-grid', ps.map((p, i) => p.cover ? null : h('button.pk-page' + (done.has(p.id) ? '.on' : ''), { type: 'button', 'aria-label': `${f.title} หน้า ${i + 1}`, disabled: done.has(p.id),
          onclick: async () => { closeModal(); await app.store.linkPage(t.id, p.id); toast('เพิ่มหน้าจากสมุดแล้ว'); } },
          thumb(p, 180), h('span', done.has(p.id) ? '✓ เพิ่มแล้ว' : G.pageTitle(p) || `หน้า ${i + 1}`)))));
    }),
  });
}
/** การ์ดหน้าในสมุดในโน้ตหน้างาน (ภาพย่อสด ๆ · แตะ = เปิดเขียนต่อ แล้วปิดกลับมาที่เดิม) */
export function pageNoteEl(a, tilt, count) {
  const p = S().pages.find(x => x.id === a.page_id);
  const b = p && S().books.find(x => x.id === p.book_id);
  if (!p || !b) return h('div.nitem.sticky.' + tilt, 'หน้านี้ถูกลบออกจากสมุดแล้ว');
  const f = bookFace(b), n = app.store.pagesOf(b.id).findIndex(x => x.id === p.id) + 1;
  const cv = thumb(p, 640);
  return h('div.nitem.page.' + tilt, { 'data-page': p.id },
    h('button.zoom', { 'aria-label': `เปิด ${f.title} หน้า ${n} เขียนต่อ`, onclick: () => openSketch(b.id, p.id, cv, { stay: true }) }, cv),
    h('span.ntag', { html: si('pen') }, `สมุด${f.title} · หน้า ${n}`, count || ''));
}
