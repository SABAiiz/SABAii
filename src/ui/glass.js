// 0.50.28 กระจกจริงให้เมนู (เจ้าของ: "ทำให้ liquid glass เป็นแก้วจริงๆ")
// ขอบกระจกหักเหภาพที่อยู่ข้างหลังจริง ๆ แบบเลนส์ (ไม่ใช่แค่เบลอ) · ภาพสด เลื่อนหน้า/เปลี่ยนหน้าแล้วตามทันที
//   ไม่ใช้ไลบรารีถ่ายรูปหน้าจอ (html2canvas) เพราะได้ภาพค้างทุกครั้งที่เนื้อหาเปลี่ยน และ CSP ห้ามสคริปต์จากที่อื่น
// วิธี: สร้าง "แผนที่ดัดภาพ" ตามรูปทรงเมนู (ขอบมน) บน canvas → feDisplacementMap ใน SVG filter → backdrop-filter: url(#…)
//   backdrop-filter แบบ url() มีเฉพาะ Chromium (Chrome / Edge / Android) · Safari ได้กระจกชั้นเงา + ขอบสะท้อนแสงจาก CSS แทน
const NS = 'http://www.w3.org/2000/svg';
let host = null;

/** เบราว์เซอร์นี้หักเหภาพหลังกระจกได้ไหม (เฉพาะ Chromium · iOS ทุกเบราว์เซอร์เป็น WebKit) */
export const canRefract = () => !!navigator.userAgentData?.brands?.some(b => /Chromium/.test(b.brand))
  && !matchMedia('(prefers-reduced-transparency: reduce)').matches;

/**
 * แผนที่ดัดภาพของสี่เหลี่ยมขอบมน w×h รัศมี r · ช่องแดง = เลื่อนแนวนอน ช่องเขียว = เลื่อนแนวตั้ง (128 = ไม่เลื่อน)
 * แถบขอบกว้าง band: ยิ่งชิดขอบยิ่งดึงภาพจากด้านใน (เลนส์นูน) · ด้านในเกินแถบ = ใสตรง ไม่ดัด
 * ฟังก์ชันล้วน (คืนตัวเลข RGBA) → ทดสอบใน node ได้
 */
export function lensMap(w, h, r, band) {
  const px = new Uint8ClampedArray(w * h * 4), cx = w / 2, cy = h / 2, hx = cx - r, hy = cy - r;
  const sdf = (x, y) => { const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, px0 = x + .5, py0 = y + .5, d = -sdf(px0, py0); // d = ระยะเข้าไปจากขอบ
    let dx = 0, dy = 0;
    if (d > 0 && d < band) {
      const gx = sdf(px0 + .5, py0) - sdf(px0 - .5, py0), gy = sdf(px0, py0 + .5) - sdf(px0, py0 - .5), gl = Math.hypot(gx, gy) || 1;
      const t = 1 - d / band, m = t * t * (3 - 2 * t); // นุ่มที่ปลายแถบ แรงสุดที่ขอบ
      dx = -gx / gl * m; dy = -gy / gl * m; // ชี้เข้าด้านใน = หยิบภาพจากด้านในมาวางที่ขอบ (ภาพโค้งเข้าแบบแก้ว)
    }
    px[i] = 128 + dx * 127; px[i + 1] = 128 + dy * 127; px[i + 2] = 128; px[i + 3] = 255;
  }
  return px;
}

/** ใส่กระจกหักเหให้ el (เรียกครั้งเดียว) · ขนาดเปลี่ยน (หมุนจอ/โหมดไอแพด) = วาดแผนที่ใหม่เอง */
export function liquidGlass(el, { id = 'lg-' + (el.id || 'x'), strength = 22 } = {}) {
  if (!el || !canRefract()) return;
  if (!host) { host = document.createElementNS(NS, 'svg'); host.setAttribute('aria-hidden', 'true'); host.setAttribute('width', '0'); host.setAttribute('height', '0'); host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; document.body.append(host); }
  const f = document.createElementNS(NS, 'filter'), img = document.createElementNS(NS, 'feImage'), disp = document.createElementNS(NS, 'feDisplacementMap');
  f.id = id; f.setAttribute('color-interpolation-filters', 'sRGB'); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
  img.setAttribute('result', 'map'); img.setAttribute('preserveAspectRatio', 'none');
  disp.setAttribute('in', 'SourceGraphic'); disp.setAttribute('in2', 'map'); disp.setAttribute('scale', String(strength));
  disp.setAttribute('xChannelSelector', 'R'); disp.setAttribute('yChannelSelector', 'G');
  f.append(img, disp); host.append(f);
  const cv = document.createElement('canvas');
  let last = '';
  const paint = () => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h) return;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), key = `${w}x${h}r${r}`;
    if (key === last) return; last = key;
    // 0.64 แผนที่ขนาดเดิม = จำไว้ในเครื่อง (ขนาดเมนูแทบไม่เปลี่ยน) · เปิดแอปครั้งต่อไปไม่ต้องคำนวณทีละจุดใหม่
    const memo = 'sabaii.lg.' + key;
    let url = ''; try { url = localStorage.getItem(memo) || ''; } catch {}
    if (!url.startsWith('data:image/png')) {
      cv.width = w; cv.height = h;
      cv.getContext('2d').putImageData(new ImageData(lensMap(w, h, r, Math.min(22, Math.min(w, h) * .36)), w, h), 0, 0);
      url = cv.toDataURL();
      try { for (let i = localStorage.length; i--;) { const k = localStorage.key(i); if (k?.startsWith('sabaii.lg.') && k !== memo) localStorage.removeItem(k); } localStorage.setItem(memo, url); } catch {}
    }
    for (const [k, v] of [['x', 0], ['y', 0], ['width', w], ['height', h]]) { f.setAttribute(k, v); img.setAttribute(k, v); }
    img.setAttribute('href', url);
    el.classList.add('lg-on'); // เปิดกระจกหักเหเมื่อแผนที่พร้อมแล้วเท่านั้น
  };
  // 0.64 ไม่วัดขนาดตอนบูต (บังคับคำนวณหน้ากลางคัน) · ResizeObserver แจ้งขนาดแรกเองหลังวาดเสร็จ แล้วค่อยทำตอนเครื่องว่าง
  //   กระจกหักเหโผล่ช้ากว่าเมนูไม่กี่เฟรม (ระหว่างนั้นเป็นกระจกฝ้าธรรมดาจาก CSS)
  const idle = globalThis.requestIdleCallback || (fn => setTimeout(fn, 60));
  let queued = false;
  new ResizeObserver(() => { if (queued) return; queued = true; idle(() => { queued = false; paint(); }, { timeout: 400 }); }).observe(el);
  el.style.setProperty('--lg', `url(#${id})`);
}
