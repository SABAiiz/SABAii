// เลือก/ถ่ายรูป → ตรวจชนิดและขนาด → ย่อให้ไม่เกิน 1600px เป็น JPEG ก่อนเก็บ (รูปจากกล้องมือถือ 4–8 MB ต่อใบ)
import { tr } from '../i18n.js';
export const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 1600;

/** เปิดตัวเลือกไฟล์ (camera = เปิดกล้องหลังบนมือถือ) · ผู้ใช้กดยกเลิก = คืน null */
export const pickImage = async opt => (await openPicker(opt))[0] || null;
/** 0.93 เลือกได้หลายรูปในทีเดียว → [ไฟล์] ตามลำดับที่เลือก · ยกเลิก = [] */
export const pickImages = () => openPicker({ many: true });
export const MAX_PICK = 20; // ต่อครั้ง (รูปมือถือ 20 ใบย่อแล้ว ~8 MB)
function openPicker({ camera = false, many = false } = {}) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ALLOWED.join(',');
    if (camera) input.capture = 'environment'; else input.multiple = many;
    input.style.display = 'none';
    input.onchange = () => { resolve([...input.files || []]); input.remove(); };
    input.oncancel = () => { resolve([]); input.remove(); };
    document.body.append(input);
    input.click();
  });
}

export function checkFile(file) {
  if (!file) return tr`ไม่ได้เลือกรูป`;
  if (!ALLOWED.includes(file.type)) return tr`รองรับเฉพาะรูป JPEG, PNG และ WebP`;
  if (file.size > MAX_INPUT_BYTES) return tr`รูปใหญ่เกิน 15 MB`;
  return null;
}

export async function loadBitmap(blob) {
  if (globalThis.createImageBitmap) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch {}
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function draw(src, rotation = 0, maxSide = MAX_SIDE, quality = 0.82) {
  const w0 = src.width, h0 = src.height;
  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
  const swap = rotation % 180 !== 0;
  const c = document.createElement('canvas');
  c.width = swap ? h : w; c.height = swap ? w : h;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(rotation * Math.PI / 180);
  ctx.drawImage(src, -w / 2, -h / 2, w, h);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error(tr`ย่อรูปไม่สำเร็จ`)), 'image/jpeg', quality));
}

/** 0.53.65 รูปโน้ตที่ยังไม่มีภาพย่อ (มาจากเครื่องอื่น / รุ่นเก่า) → ทำภาพย่อ 640px ทีละรูปตอนเครื่องว่าง
 *  หน้าคลัง/หน้าแรก/คลังโน้ตเลยถอดรหัสรูปเล็ก แทนรูปเต็ม 1600px ทุกใบ (เปิดหน้าไวขึ้น เลื่อนไม่กระตุก กินแรมน้อยลง) */
export async function backfillThumbnails(store, { max = 300 } = {}) {
  const idle = () => new Promise(r => (globalThis.requestIdleCallback || (f => setTimeout(f, 200)))(r, { timeout: 2000 }));
  let done = 0;
  for (const a of store.state.attachments.filter(x => x.kind === 'image' && x.blob instanceof Blob && !x.thumbnail && x.blob.size > 60_000)) {
    if (done >= max) break;
    await idle();
    if (document.hidden) await new Promise(r => document.addEventListener('visibilitychange', r, { once: true }));
    try {
      const bmp = await loadBitmap(a.blob);
      const small = await draw(bmp, 0, 640, 0.76);
      bmp.close?.();
      if (small.size < a.blob.size && await store.setThumbnail(a.id, small)) done++;
    } catch {}
  }
  return done;
}

/** คืน { blob, thumbnail, url } */
export async function prepareImage(file, { withThumbnail = false } = {}) {
  const err = checkFile(file);
  if (err) throw new Error(err);
  let bmp;
  try { bmp = await loadBitmap(file); } catch { throw new Error(tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`); }
  // 0.53.68 ปิด ImageBitmap ทุกครั้ง (เดิมค้างไว้ในหน่วยความจำ · rotated ไม่มีใครใช้ จึงเอาออก)
  try {
    const blob = await draw(bmp);
    let thumbnail = null;
    if (withThumbnail) {
      try {
        const small = await draw(bmp, 0, 640, 0.76);
        if (small.size < blob.size) thumbnail = small;
      } catch {} // A preview is optional even when the decoder is under memory pressure.
    }
    return { blob, thumbnail, url: URL.createObjectURL(blob) };
  } finally { bmp.close?.(); }
}

/** 0.42 โลโก้ห้อง → สี่เหลี่ยมจัตุรัส → { blob (512px), small (192px), url }
 *  0.51 เจ้าของ: "โลโก้ไม่เต็มรูปที่เราใส่" — เดิมตัดกลางรูป ตราโรงเรียน (รูปสูง) โดนตัดยอดกับแถบล่างหาย
 *  ตอนนี้: รูปเกือบจัตุรัส (รูปคน/วิว) ยังตัดกลางให้เต็มกรอบ · รูปยาว/สูง (โลโก้ ตรา) ใส่ทั้งรูป
 *  แล้วเติมขอบด้วยสีขอบรูปเอง (ตราพื้นขาว → ขาว · PNG พื้นใส → ขาว) เว้นที่ไว้นิดกันมุมมนกินโลโก้ */
export async function squareImage(file) {
  const err = checkFile(file);
  if (err) throw new Error(err);
  let bmp;
  try { bmp = await loadBitmap(file); } catch { throw new Error(tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`); }
  const W = bmp.width, H = bmp.height, whole = Math.max(W, H) / Math.min(W, H) > 1.08;
  const fill = whole ? edgeColor(bmp) : null;
  const cut = (side, q) => {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    if (!whole) {
      const s = Math.min(W, H);
      c.width = c.height = Math.min(side, s);
      x.drawImage(bmp, (W - s) / 2, (H - s) / 2, s, s, 0, 0, c.width, c.height);
    } else {
      c.width = c.height = Math.min(side, Math.max(W, H));
      x.fillStyle = fill; x.fillRect(0, 0, c.width, c.height);
      const k = c.width * .88 / Math.max(W, H), w = W * k, hh = H * k;
      x.drawImage(bmp, (c.width - w) / 2, (c.height - hh) / 2, w, hh);
    }
    return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error(tr`ย่อรูปไม่สำเร็จ`)), 'image/jpeg', q));
  };
  const blob = await cut(512, .88), small = await cut(192, .82).catch(() => null);
  return { blob, small, url: URL.createObjectURL(blob) };
}
/** สีขอบรูป (เฉลี่ยพิกเซลรอบกรอบ) · ขอบใส = ขาว */
export function edgeColor(bmp) {
  try {
    const n = 48, c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data; let r = 0, g = 0, b = 0, k = 0;
    for (let i = 0; i < n * n; i++) {
      const px = i % n, py = (i / n) | 0;
      if (px > 1 && px < n - 2 && py > 1 && py < n - 2) continue;
      const a = d[i * 4 + 3] / 255; // พื้นใส → ผสมกับขาว
      r += d[i * 4] * a + 255 * (1 - a); g += d[i * 4 + 1] * a + 255 * (1 - a); b += d[i * 4 + 2] * a + 255 * (1 - a); k++;
    }
    return `rgb(${Math.round(r / k)}, ${Math.round(g / k)}, ${Math.round(b / k)})`;
  } catch { return '#fff'; }
}
