// สีหลักของรูปโน้ต (โหมดลงมือทำ 0.17) — ใช้ทำพื้นไล่สีแบบหน้าปกเพลง
// รับพิกเซล RGBA (รูปย่อเล็ก ๆ) → สีที่อ่านตัวหนังสือขาวบนพื้นได้ ("rgb(r, g, b)") · รูปขาวดำล้วน = null
export function toneOf(px) {
  let r = 0, g = 0, b = 0, w = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const R = px[i] / 255, G = px[i + 1] / 255, B = px[i + 2] / 255;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    // สีสด + ไม่สว่าง/มืดเกิน ได้น้ำหนักมาก (ผนังขาว เงาดำ ไม่ดึงสี)
    const k = s * s * (1 - Math.abs(l - .5) * 1.6) + .002;
    if (k <= 0) continue;
    r += R * k; g += G * k; b += B * k; w += k; n++;
  }
  if (!n || w < n * .01) return null;
  const [h, s] = hsl(r / w, g / w, b / w);
  const [R, G, B] = rgb(h, Math.min(.62, Math.max(.32, s)), .38);
  return `rgb(${R}, ${G}, ${B})`;
}
/** 0.99.36 รูปที่แทบไม่มีสี (ชีท กระดาษ ลายเส้น) → เทาอมสีของรูปเอง · เดิมใช้สีวิชา กระดาษเทาเลยได้พื้นแดง */
export function paperTone(px) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] >= 128) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
  if (!n) return null;
  const [h, s] = hsl(r / n / 255, g / n / 255, b / n / 255);
  return `rgb(${rgb(h, Math.min(.16, s), .38).join(', ')})`;
}
/** 0.99.37 สีตามขอบรูป (พิกเซล n×n ของรูปย่อ) → ใช้ต่อสีขอบออกไปเติมที่ว่างรอบรูป รอยตัดระหว่างรูปกับพื้นเลยหาย
 *  top/bottom = ไล่สีซ้ายไปขวาตามแถวบน/ล่างของรูป · edge = สีเฉลี่ยแถวบน · flat = ขอบบน ซ้าย ขวา เป็นสีเดียวกัน (โลโก้ ภาพหน้าจอ)
 *  light = แถบบนของรูปสว่างจนตัวหนังสือขาวอ่านไม่ออก · มีขอบใส = null */
export function edgesOf(px, n, k = 24) {
  const at = (x, y) => (y * n + x) * 4, m = n - 1, line = [];
  for (let i = 0; i < n; i++) line.push(at(i, 0), at(0, i), at(m, i));
  if (line.some(i => px[i + 3] < 250)) return null; // ขอบล่างไม่นับ: ชีทที่มีตัวหนังสือชิดล่างก็ยังเป็นพื้นสีเดียว
  const mean = list => [0, 1, 2].map(c => list.reduce((s, i) => s + px[i + c], 0) / list.length);
  const css = c => `rgb(${c.map(Math.round).join(', ')})`, w = n / k;
  const run = y => `linear-gradient(90deg, ${Array.from({ length: k }, (_, j) => `${css(mean(Array.from({ length: w }, (_, x) => at(j * w + x, y))))} ${((j + .5) / k * 100).toFixed(1)}%`).join(', ')})`;
  const lum = c => c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const all = mean(line), far = line.filter(i => [0, 1, 2].some(c => Math.abs(px[i + c] - all[c]) > 22)).length;
  const top = mean(Array.from({ length: n }, (_, x) => at(x, 0))), band = mean(Array.from({ length: n * Math.ceil(n / 8) }, (_, i) => i * 4));
  return { top: run(0), bottom: run(m), edge: css(top), flat: far <= line.length * .03, light: lum(top) > .45 && lum(band) > .45 };
}
/** ผสมสี ("#rrggbb" หรือ "rgb(r, g, b)") ลงบนพื้น [r,g,b] ตามสัดส่วน k → "rgb(...)" · อ่านสีไม่ออก = null */
export function mixTone(c, base, k) {
  const s = String(c).trim(), x = /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : /^rgb\(/.test(s) ? s.match(/\d+/g).slice(0, 3).map(Number) : null;
  return x && x.length === 3 ? `rgb(${x.map((v, i) => Math.round(v * k + base[i] * (1 - k))).join(', ')})` : null;
}
function hsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [a, b, d] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [a, b, d].map(v => Math.round((v + m) * 255));
}
