// 0.53.64 ทำให้แอปเปิดเร็วขึ้นตอนสร้างเว็บ (ไม่ต้องติดตั้งอะไร ใช้แค่ node) — แก้เฉพาะไฟล์ใน dist/app/ ไม่แตะโค้ดใน src/
//   1) <link rel="modulepreload"> ทุกไฟล์ที่ main.js import ตรง ๆ (ลึก 3 ชั้น) → เบราว์เซอร์ขอไฟล์ทั้งชุดพร้อมกันรอบเดียว
//      ไม่ต้องรออ่าน main.js → kit.js → … ทีละชั้น (เปิดครั้งแรก/เน็ตช้าเห็นผลชัด)
//   2) ตัดคอมเมนต์ + ช่องว่างหน้าบรรทัดใน app.css (570KB → ~440KB) → โหลดและอ่าน CSS เร็วขึ้น · ไม่แตะค่าใด ๆ ในกฎ
// ล้มตรงไหน build-site.sh ใช้ไฟล์เดิมต่อ (เว็บไม่พัง แค่ไม่ได้เร็วขึ้น)
//   node scripts/optimize-app.mjs dist/app
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';

const APP = resolve(process.argv[2] || 'dist/app');

/** ตัดคอมเมนต์ CSS โดยไม่แตะข้อความในเครื่องหมายคำพูด (content: "/*" ฯลฯ) */
export function minifyCss(css) {
  let out = '', i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
      out += css.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 2; continue;
    }
    out += c; i++;
  }
  // ช่องว่างหน้าบรรทัด + บรรทัดว่าง (ไม่มีความหมายใน CSS นอกเครื่องหมายคำพูด และค่าในเครื่องหมายคำพูดไม่ขึ้นบรรทัดใหม่)
  return out.replace(/[ \t]*\r?\n[ \t\r\n]*/g, '\n').trim() + '\n';
}

/** ไฟล์ที่ import แบบ static จาก entry (ไม่นับ import() ที่โหลดทีหลัง) เรียงตามความลึก */
export function staticGraph(entry) {
  const seen = new Map();
  const walk = (file, depth) => {
    if (seen.has(file) && seen.get(file) <= depth) return;
    seen.set(file, depth);
    const src = readFileSync(file, 'utf8');
    const re = /^\s*(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm;
    for (const m of src.matchAll(re)) {
      const dep = resolve(dirname(file), m[1]);
      if (existsSync(dep)) walk(dep, depth + 1);
    }
  };
  walk(entry, 0);
  return [...seen].sort((a, b) => a[1] - b[1]).map(([f]) => f);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const darkFile = join(APP, 'src/styles/dark.css'); if (existsSync(darkFile)) writeFileSync(darkFile, minifyCss(readFileSync(darkFile, 'utf8')));
  const cssFile = join(APP, 'src/styles/app.css');
  const before = readFileSync(cssFile, 'utf8');
  const after = minifyCss(before);
  // กันพลาด: จำนวนวงเล็บปีกกาต้องเท่าเดิม
  const count = (s, ch) => s.split(ch).length - 1;
  if (count(before.replace(/\/\*[\s\S]*?\*\//g, ''), '{') !== count(after, '{')) throw new Error('css brace mismatch');
  writeFileSync(cssFile, after);

  const entry = join(APP, 'src/main.js');
  const files = staticGraph(entry).filter(f => f !== entry);
  const links = files.map(f => `  <link rel="modulepreload" href="${relative(APP, f)}">`).join('\n');
  const htmlFile = join(APP, 'index.html');
  const html = readFileSync(htmlFile, 'utf8');
  const tag = '  <script type="module" src="src/main.js"></script>';
  if (!html.includes(tag)) throw new Error('main.js tag not found');
  writeFileSync(htmlFile, html.replace(tag, `${tag}\n${links}`));
  console.log(`optimize: css ${before.length} → ${after.length} bytes · modulepreload ${files.length} files`);
}
