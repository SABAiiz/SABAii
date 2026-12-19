// สร้างไอคอนและหน้า splash ของแอป Android จาก icon-512.png / icon-maskable-512.png (ไม่ต้องติดตั้งอะไร ใช้แค่ zlib ของ Node)
//   node native/scripts/icons.mjs   → เขียนทับ native/android/app/src/main/res/{mipmap-*,drawable*}/*.png
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const res = join(root, 'native', 'android', 'app', 'src', 'main', 'res');

/** PNG 8 บิต ไม่ interlace (RGB / RGBA) → { w, h, px: Float32Array RGBA 0..1 } */
function decode(file) {
  const b = readFileSync(file);
  let o = 8, w, h, type, idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), tag = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (tag === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error('PNG 8 บิต ไม่ interlace เท่านั้น'); }
    else if (tag === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const ch = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!ch) throw new Error('รองรับเฉพาะ RGB/RGBA');
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? out[y * stride + x - ch] : 0, up = y ? out[(y - 1) * stride + x] : 0, ul = y && x >= ch ? out[(y - 1) * stride + x - ch] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const p = a + up - ul, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - ul); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : ul; }
      out[y * stride + x] = v & 255;
    }
  }
  const px = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 4; c++) px[i * 4 + c] = (c < ch ? out[i * ch + c] : 255) / 255;
  return { w, h, px };
}

/** ย่อแบบเฉลี่ยพื้นที่ (box) → สีเรียบ ขอบไม่แตก */
function sample(img, size) {
  const { w, h, px } = img, out = new Float32Array(size * size * 4), s = w / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const x0 = x * s, x1 = x0 + s, y0 = y * s, y1 = y0 + s; let acc = [0, 0, 0, 0], area = 0;
    for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
      const wgt = (Math.min(sx + 1, x1) - Math.max(sx, x0)) * (Math.min(sy + 1, y1) - Math.max(sy, y0)), i = (sy * w + sx) * 4, a = px[i + 3] * wgt;
      acc[0] += px[i] * a; acc[1] += px[i + 1] * a; acc[2] += px[i + 2] * a; acc[3] += a; area += wgt;
    }
    const o = (y * size + x) * 4;
    out[o + 3] = acc[3] / area;
    for (let c = 0; c < 3; c++) out[o + c] = acc[3] ? acc[c] / acc[3] : 0;
  }
  return out;
}

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = buf => { let c = ~0; for (const v of buf) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (tag, data) => { const l = Buffer.alloc(4), t = Buffer.from(tag), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([l, t, data, c]); };
function encode(w, h, rgba) {
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) raw[y * (w * 4 + 1) + 1 + x] = Math.round(Math.max(0, Math.min(1, rgba[y * w * 4 + x])) * 255);
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** วางรูป (ขนาด size กลาง canvas w×h) บนพื้น bg (null = โปร่ง) · round = ตัดเป็นวงกลม */
function canvas(w, h, img, size, { bg = null, round = false } = {}) {
  const out = new Float32Array(w * h * 4), pic = sample(img, size), ox = Math.round((w - size) / 2), oy = Math.round((h - size) / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (bg) { out[o] = bg[0]; out[o + 1] = bg[1]; out[o + 2] = bg[2]; out[o + 3] = 1; }
    const px = x - ox, py = y - oy;
    if (px < 0 || py < 0 || px >= size || py >= size) continue;
    let a = pic[(py * size + px) * 4 + 3];
    if (round) { const d = Math.hypot(px + 0.5 - size / 2, py + 0.5 - size / 2); a *= Math.max(0, Math.min(1, size / 2 - d + 0.5)); }
    for (let c = 0; c < 3; c++) out[o + c] = bg ? pic[(py * size + px) * 4 + c] * a + bg[c] * (1 - a) : pic[(py * size + px) * 4 + c];
    out[o + 3] = bg ? 1 : a;
  }
  return encode(w, h, out);
}

const any = decode(join(root, 'icon-512.png')), mask = decode(join(root, 'icon-maskable-512.png'));
const size = f => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
let n = 0;
for (const dir of readdirSync(res)) for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'splash.png']) {
  const f = join(res, dir, name); if (!existsSync(f)) continue;
  const [w, h] = size(f);
  const png = name === 'splash.png' ? canvas(w, h, any, Math.round(Math.min(w, h) * 0.28), { bg: [1, 1, 1] }) // พื้นขาว ไอคอนกลางจอ (ตรงกับหน้าเปิดแอปบนเว็บ)
    : name === 'ic_launcher_foreground.png' ? canvas(w, h, mask, Math.round(w * 0.82)) // ไอคอนปรับรูปทรง (Android 8+): ระบบตัดขอบเอง พื้นขาวจาก ic_launcher_background
    : name === 'ic_launcher_round.png' ? canvas(w, h, mask, w, { round: true })
    : canvas(w, h, any, w);
  writeFileSync(f, png); n++;
}
console.log(`เขียน ${n} ไฟล์`);
