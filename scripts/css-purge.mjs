// 0.99.86 ตัดกฎ CSS ของหน้าตารุ่นเก่าที่ไม่มีโค้ดไหนใช้แล้ว ตอนสร้างเว็บ (แก้เฉพาะ dist/ ซอร์สคงเดิม)
//   app.css โตมาจากหลายร้อยรุ่น ราว 1 ใน 6 เป็นกฎของคลาสที่เลิกใช้ → ทุกเครื่องโหลดและคำนวณเปล่า ๆ
//   ระวังไว้ก่อน: คลาสจะ "ตาย" ก็ต่อเมื่อชื่อเต็มไม่มีในโค้ดเลย และไม่เข้ากับชื่อที่โค้ดต่อเอง (`kl-${x}` · 'm-' + x · `${x}-on` · `s${เลข}`)
//   ดูเฉพาะคลาสนอกวงเล็บ (:is() :not() :has() ไม่แตะ) · กฎซ้อนใน @ อื่นนอกจาก @media/@supports ไม่แตะ

const CLASS = /\.(-?[A-Za-z_][\w-]*)/g;

/** โค้ดทั้งหมด (js + html) → ฟังก์ชันบอกว่าคลาสนี้ยังใช้อยู่ไหม */
export function liveClasses(code) {
  const words = new Set(code.match(/-?[A-Za-z_][\w-]*/g) || []), pre = new Set(), post = new Set();
  for (const m of code.matchAll(/([\w-]+)(?:\$\{|['"`]\s*\+)/g)) pre.add(m[1]);
  for (const m of code.matchAll(/(?:\}|\+\s*['"`])([\w-]+)/g)) post.add(m[1]);
  return c => {
    if (words.has(c)) return true;
    for (let i = 1; i < c.length; i++) {
      const head = c.slice(0, i), tail = c.slice(i);
      if (pre.has(head) && (/[-_]$/.test(head) || /^\d+$/.test(tail)) || /^[-_]/.test(tail) && post.has(tail)) return true;
    }
    return false;
  };
}

/** จบก้อนที่เริ่มตรง i (ข้ามข้อความในเครื่องหมายคำพูดและวงเล็บ) · คืนตำแหน่งของตัวใน stops */
function scan(css, i, stops) {
  let par = 0;
  for (; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') { i++; continue; }
    if (c === '"' || c === "'") { while (++i < css.length && css[i] !== c) if (css[i] === '\\') i++; continue; }
    if (c === '(' || c === '[') par++; else if (c === ')' || c === ']') par--;
    else if (!par && stops.includes(c)) return i;
  }
  return css.length;
}
function closeOf(css, open) {
  let depth = 1, i = open + 1;
  while (depth && i < css.length) { i = scan(css, i, '{}'); if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; }
  return i - 1;
}
const outside = sel => { let out = '', par = 0; for (const c of sel) { if (c === '(' || c === '[') par++; if (!par) out += c; if (c === ')' || c === ']') par--; } return out; };
const split = sel => { const out = []; let i = 0; for (;;) { const j = scan(sel, i, ','); out.push(sel.slice(i, j)); if (j >= sel.length) return out; i = j + 1; } };

/** css ต้องไม่มีคอมเมนต์แล้ว (minifyCss) */
export function purgeCss(css, live) {
  let out = '', i = 0;
  while (i < css.length) {
    const j = scan(css, i, '{;');
    if (css[j] !== '{') { out += css.slice(i, j + 1); i = j + 1; continue; }
    const end = closeOf(css, j), head = css.slice(i, j), body = css.slice(j + 1, end), name = head.trim();
    i = end + 1;
    if (/^@(media|supports)\b/.test(name)) { const b = purgeCss(body, live); if (b.trim()) out += head + '{' + b + '}'; continue; }
    if (name[0] === '@') { out += head + '{' + body + '}'; continue; }
    const keep = split(head).filter(s => [...outside(s).matchAll(CLASS)].every(m => live(m[1])));
    if (keep.length) out += (keep[0].startsWith('\n') ? '' : '\n') + keep.join(',') + '{' + body + '}';
  }
  return out;
}
