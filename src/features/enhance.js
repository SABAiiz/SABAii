// 0.72 ทำรูปโน้ตให้ชัด (ลบเงา พื้นขาว ตัวหนังสือเข้ม) — คำนวณด้วย Rust ที่แปลงเป็น WebAssembly · โค้ดอยู่ที่ rust/photo
//   ทำในเครื่องทั้งหมด ไม่ส่งรูปออกไปไหน ใช้ได้ตอนไม่มีเน็ต · โหลดไฟล์นี้ตอนกดปุ่มเท่านั้น
import { draw, loadBitmap } from './images.js';

const MAX_SIDE = 1600;
let code = null;
const compiled = () => code ||= fetch(new URL('../../assets/wasm/photo.wasm', import.meta.url))
  .then(r => { if (!r.ok) throw new Error('wasm ' + r.status); return r.arrayBuffer(); })
  .then(b => WebAssembly.compile(b)).catch(e => { code = null; throw e; });

/** แก้พิกเซล RGBA ในที่เดิม · เปิดตัวใหม่ทุกครั้ง: หน่วยความจำของ WebAssembly โตแล้วไม่หด ทำเสร็จทิ้งทั้งก้อนดีกว่า */
export async function enhancePixels(data, w, h, module = null) {
  const { exports: x } = await WebAssembly.instantiate(module || await compiled());
  const at = x.alloc(data.length);
  if (!at) throw new Error('รูปใหญ่เกินไป');
  new Uint8Array(x.memory.buffer, at, data.length).set(data);
  if (!x.enhance(at, w, h)) throw new Error('ขนาดรูปไม่ถูก');
  data.set(new Uint8Array(x.memory.buffer, at, data.length)); // อ่าน memory.buffer ใหม่: ถ้าหน่วยความจำโตระหว่างทำ ตัวเก่าใช้ไม่ได้แล้ว
}

/** รูปโน้ต → { blob, thumbnail } ที่ชัดขึ้น */
export async function enhancePhoto(blob) {
  const module = await compiled();
  const bmp = await loadBitmap(blob), k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const px = ctx.getImageData(0, 0, c.width, c.height);
  await enhancePixels(px.data, c.width, c.height, module);
  ctx.putImageData(px, 0, 0);
  const out = await draw(c, 0, MAX_SIDE, 0.86), small = await draw(c, 0, 640, 0.76).catch(() => null);
  return { blob: out, thumbnail: small && small.size < out.size ? small : null };
}
