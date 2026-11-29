// การ์ดแชร์ลง IG Story (0.17) — งาน 1 ชิ้น = รูป 1080×1920 สวย ๆ พร้อมโลโก้ SABAii.com เล็ก ๆ มุมล่าง
//   เจ้าของ: "จดงานได้ไว แล้วเห็นภาพสวย ๆ เป็นเหมือน IG" → คนอยากโชว์ = เพื่อนเห็น = คนใหม่มาเอง
//   ไม่มีรูปโน้ต = ยกโน้ตข้อความแรกมาเป็นกล่องเหลือง · วาดในเครื่องด้วย canvas ไม่ส่งอะไรขึ้นเซิร์ฟเวอร์ · มือถือที่แชร์ไฟล์ได้ = เปิดแผงแชร์ของเครื่อง (เลือก IG/LINE ได้) · ไม่ได้ = บันทึกรูป
import { h, ic, toast, openModal, closeModal, nameOf, $ } from '../ui/kit.js';
import { subj, task, notesOf, dueInfo } from './shared.js';

export const CARD_W = 1080, CARD_H = 1920;
const FONT = '"Noto Sans Thai Looped", "Inter", sans-serif';

/** ตัดคำไทยตามคำ (Intl.Segmenter) ไม่มีก็ตัดทีละตัวอักษร */
// ตัวเลข/อังกฤษ/เครื่องหมายที่ติดกัน ("1–12" "4.3") รวมเป็นก้อนเดียว ไม่ให้ขาดกลางบรรทัด
function words(s) {
  const segs = globalThis.Intl?.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(s)].map(x => x.segment) : [...s];
  const out = [];
  for (const w of segs) {
    const prev = out[out.length - 1];
    if (prev && /^[^\s\u0E00-\u0E7F]+$/.test(w) && /[^\s\u0E00-\u0E7F]$/.test(prev)) out[out.length - 1] = prev + w;
    else out.push(w);
  }
  return out;
}
export function wrapLines(ctx, text, maxW, maxLines) {
  const out = []; let line = '';
  for (const w of words(text)) {
    const next = line + w;
    if (line && ctx.measureText(next).width > maxW) { out.push(line.trimEnd()); line = w.trimStart(); }
    else line = next;
  }
  if (line) out.push(line);
  if (out.length > maxLines) {
    const cut = out.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    cut[maxLines - 1] = last + '…';
    return cut;
  }
  return out;
}
function rrect(ctx, x, y, w, hh, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, hh, r) : ctx.rect(x, y, w, hh); }
function shade(hex, k) { // k < 0 เข้ม · k > 0 อ่อน
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const f = c => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`;
}
async function loadImg(blob) {
  if (!blob) return null;
  try { return await createImageBitmap(blob); } catch { return null; }
}
function cover(ctx, img, x, y, w, hh) {
  const s = Math.max(w / img.width, hh / img.height), iw = img.width * s, ih = img.height * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (hh - ih) / 2, iw, ih);
}

/** วาดการ์ดของงาน → canvas (ข้อมูลเป็นแค่ตัวหนังสือ + รูปโน้ตใบแรก) */
export async function drawCard(t, s, notes) {
  const c = document.createElement('canvas'); c.width = CARD_W; c.height = CARD_H;
  const ctx = c.getContext('2d');
  try { await Promise.all([document.fonts?.load(`700 80px ${FONT}`), document.fonts?.load(`500 40px ${FONT}`)]); } catch {}
  const color = s?.color || '#69778F', done = t.status === 'done', due = dueInfo(t);
  const imgNote = notes.find(a => a.kind === 'image' && a.blob);
  const photo = await loadImg(imgNote?.blob);
  const memo = photo ? '' : (notes.find(a => a.kind === 'text' && a.text?.trim())?.text.trim().replace(/\s+/g, ' ') || '');

  // พื้น: สีวิชาไล่ลงเข้ม + วงแสงจาง ๆ
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  g.addColorStop(0, shade(color, .18)); g.addColorStop(1, shade(color, -.45));
  ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.globalAlpha = .16; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(CARD_W * .85, 260, 380, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(80, CARD_H - 380, 300, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  // การ์ดขาวกลางจอ (แบบโพสต์ IG)
  const X = 90, W = CARD_W - 180, Y = 300, PH = photo ? 860 : 0, PAD = 56;
  ctx.font = `700 76px ${FONT}`;
  const lines = wrapLines(ctx, t.title || 'งาน', W - PAD * 2, 3);
  ctx.font = `500 46px ${FONT}`;
  const memoLines = memo ? wrapLines(ctx, memo, W - PAD * 2 - 56, 4) : [];
  const memoH = memoLines.length ? 40 + memoLines.length * 66 + 48 : 0;
  const bodyH = PAD + 64 + 36 + lines.length * 100 + 30 + 60 + memoH + PAD;
  const H = PH + bodyH;
  const cy = Math.max(220, (CARD_H - H) / 2 - 40);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#fff'; rrect(ctx, X, cy, W, H, 48); ctx.fill(); ctx.restore();
  if (photo) { ctx.save(); rrect(ctx, X, cy, W, PH, [48, 48, 0, 0]); ctx.clip(); cover(ctx, photo, X, cy, W, PH); ctx.restore(); }

  let y = cy + PH + PAD;
  // ป้ายวิชา
  const subjName = nameOf(s) || 'ไม่ระบุวิชา';
  ctx.font = `700 36px ${FONT}`;
  const pw = ctx.measureText(subjName).width + 56;
  ctx.fillStyle = shade(color, .86); rrect(ctx, X + PAD, y, pw, 64, 32); ctx.fill();
  ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(subjName, X + PAD + 28, y + 33);
  y += 64 + 36;
  // ชื่องาน
  ctx.fillStyle = '#0B1B4D'; ctx.font = `700 76px ${FONT}`; ctx.textBaseline = 'top';
  for (const ln of lines) { ctx.fillText(ln, X + PAD, y); y += 100; }
  y += 30;
  // กำหนดส่ง / เสร็จแล้ว
  ctx.font = `600 44px ${FONT}`; ctx.textBaseline = 'middle';
  ctx.fillStyle = done ? '#0E9F6E' : due.urgent ? '#E2453A' : '#4A5878';
  ctx.fillText(done ? '✓ ทำเสร็จแล้ว' : due.text, X + PAD, y + 30);
  // ไม่มีรูป = ยกโน้ตข้อความแรกมาเป็นกล่องเหลืองแบบโพสต์อิท
  if (memoLines.length) {
    y += 60 + 40;
    const mh = memoLines.length * 66 + 48;
    ctx.fillStyle = '#FFE68A'; rrect(ctx, X + PAD, y, W - PAD * 2, mh, 24); ctx.fill();
    ctx.fillStyle = '#3B3420'; ctx.font = `500 46px ${FONT}`; ctx.textBaseline = 'top';
    memoLines.forEach((ln, i) => ctx.fillText(ln, X + PAD + 28, y + 30 + i * 66));
  }

  // โลโก้ล่าง
  ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.font = `800 48px ${FONT}`; ctx.fillText('SABAii.com', CARD_W / 2, CARD_H - 170);
  ctx.font = `500 32px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.fillText('จดไว สวยทุกงาน', CARD_W / 2, CARD_H - 115);
  photo?.close?.();
  return c;
}

const toBlob = c => new Promise(r => c.toBlob(r, 'image/png'));

/** ปุ่มแชร์ในชั้นโน้ต → ดูรูปก่อน แล้วเลือก แชร์ / บันทึกรูป */
export async function shareTask(id) {
  const t = task(id); if (!t) return;
  const s = subj(t.subject_id);
  let blob;
  try { blob = await toBlob(await drawCard(t, s, notesOf(id))); } catch { blob = null; }
  if (!blob) { toast('ทำรูปไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }
  const file = new File([blob], `sabaii-${String(t.id).replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'card'}.png`, { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  const canShare = !!navigator.canShare?.({ files: [file] });
  const save = () => { const a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove(); toast('บันทึกรูปแล้ว · เปิด IG แล้วเลือกรูปนี้ลง Story ได้เลย'); };
  const share = async () => {
    try { await navigator.share({ files: [file], title: 'SABAii.com' }); closeModal(); }
    catch (e) { if (e?.name !== 'AbortError') save(); }
  };
  openModal({ title: 'แชร์การ์ดงานนี้', label: 'แชร์การ์ดงานลง Story',
    onClose: () => setTimeout(() => URL.revokeObjectURL(url), 400),
    body: h('div.sharecard',
      h('img.sc-prev', { src: url, alt: `การ์ดงาน ${t.title}`, width: 270, height: 480 }),
      h('p.muted', 'รูปขนาด Story (1080×1920) ทำในเครื่องนี้ ไม่ส่งขึ้นเซิร์ฟเวอร์')),
    foot: h('div.sc-acts',
      canShare ? h('button.btn.primary', { id: 'sc-share', onclick: share, html: ic('arrow') + 'แชร์ลง Story / LINE' }) : '',
      h('button.btn' + (canShare ? '.ghost' : '.primary'), { id: 'sc-save', onclick: save, html: ic('save') + 'บันทึกรูป' })) });
}

/** ปุ่มแชร์ลอยในชั้นโน้ต (ซ้ายของปุ่มมือ · จอแคบ = ใต้ปุ่มมือ) · cur() = id งานที่ดูอยู่ */
export function initShareButton(cur) {
  const btn = h('button.fab', { id: 'note-share', 'aria-label': 'แชร์การ์ดงานนี้ลง Story', html: ic('share'), onclick: () => { const id = cur(); if (id) shareTask(id); } });
  $('#note-ui').append(btn);
}
