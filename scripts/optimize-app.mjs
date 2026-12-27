// 0.53.64 ทำให้แอปเปิดเร็วขึ้นตอนสร้างเว็บ (ไม่ต้องติดตั้งอะไร ใช้แค่ node) — แก้เฉพาะไฟล์ใน dist/app/ ไม่แตะโค้ดใน src/
//   1) <link rel="modulepreload"> ทุกไฟล์ที่ main.js import ตรง ๆ (ลึก 3 ชั้น) → เบราว์เซอร์ขอไฟล์ทั้งชุดพร้อมกันรอบเดียว
//      ไม่ต้องรออ่าน main.js → kit.js → … ทีละชั้น (เปิดครั้งแรก/เน็ตช้าเห็นผลชัด)
//   2) ตัดคอมเมนต์ + ช่องว่างหน้าบรรทัดใน app.css (570KB → ~440KB) → โหลดและอ่าน CSS เร็วขึ้น · ไม่แตะค่าใด ๆ ในกฎ
//   3) 0.64 มี esbuild (vercel.json installCommand ติดตั้งให้) → ย่อ JS ทุกไฟล์ + CSS จริง (ไฟล์ละไฟล์ ไม่รวมเป็นก้อน
//      → service worker / import() ทีละหน้า ทำงานเหมือนเดิม) · ข้อความไทยคงเป็นตัวอักษร (charset utf8) ไม่กลายเป็น \uXXXX
//      ไม่มี esbuild = ข้ามข้อนี้ (ได้ข้อ 1–2 ตามเดิม)
//   4) 0.99.86 ตัดกฎของคลาสที่ไม่มีโค้ดไหนใช้แล้ว (scripts/css-purge.mjs)
// ล้มตรงไหน build-site.sh ใช้ไฟล์เดิมต่อ (เว็บไม่พัง แค่ไม่ได้เร็วขึ้น)
//   node scripts/optimize-app.mjs dist/app
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { liveClasses, purgeCss } from './css-purge.mjs';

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

const htmlOf = app => readFileSync(join(app, 'index.html'), 'utf8');
const walk = dir => readdirSync(dir).flatMap(n => { const f = join(dir, n); return statSync(f).isDirectory() ? walk(f) : [f]; });

/** 0.64 ย่อ JS + CSS ด้วย esbuild ถ้ามี · คืนจำนวนไบต์ก่อน/หลัง หรือ null ถ้าไม่มี esbuild */
export async function minifyAll(app, maps = null) { // maps = โฟลเดอร์เก็บแผนที่บรรทัด (hub/maps/) → หลังบ้านบอกบรรทัดจริงในซอร์สได้ · อยู่นอก /app/ ผู้ใช้ไม่โหลด · ลงท้าย .json เพราะ Vercel ตอบ 403 ให้ทุกไฟล์ .map
  let esbuild;
  try { esbuild = await import('esbuild'); } catch { return null; }
  let before = 0, after = 0;
  for (const f of walk(join(app, 'src'))) {
    const loader = f.endsWith('.js') ? 'js' : f.endsWith('.css') ? 'css' : null;
    if (!loader) continue;
    const src = readFileSync(f, 'utf8');
    // module (import/export) = ย่อชื่อตัวแปรได้หมด · สคริปต์ธรรมดา (arrive.js, boot.js) = ไม่แตะชื่อระดับบนสุด (อาจเป็นตัวแปรกลาง)
    const esm = loader === 'js' && /^\s*(import|export)\b/m.test(src);
    const r = await esbuild.transform(src, { loader, minify: true, charset: 'utf8', legalComments: 'none', ...(esm ? { format: 'esm' } : {}) , ...(maps && loader === 'js' ? { sourcemap: 'external', sourcesContent: false } : {}) }), out = r.code;
    if (r.map) { const m = join(maps, relative(join(app, 'src'), f) + '.json'); mkdirSync(dirname(m), { recursive: true }); writeFileSync(m, JSON.stringify({ version: 3, mappings: JSON.parse(r.map).mappings })); }
    before += src.length; after += out.length;
    writeFileSync(f, out);
  }
  return { before, after };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const n of ['dark.css']) { const f = join(APP, 'src/styles', n); if (existsSync(f)) writeFileSync(f, minifyCss(readFileSync(f, 'utf8'))); }
  const cssFile = join(APP, 'src/styles/app.css');
  const before = readFileSync(cssFile, 'utf8');
  const after = minifyCss(before);
  // กันพลาด: จำนวนวงเล็บปีกกาต้องเท่าเดิม
  const count = (s, ch) => s.split(ch).length - 1;
  if (count(before.replace(/\/\*[\s\S]*?\*\//g, ''), '{') !== count(after, '{')) throw new Error('css brace mismatch');
  // 4) กฎของหน้าตารุ่นเก่า
  const live = liveClasses([htmlOf(APP), ...walk(join(APP, 'src')).filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8'))].join('\n'));
  const lean = purgeCss(after, live), darkFile = join(APP, 'src/styles/dark.css');
  if (count(lean, '{') !== count(lean, '}') || lean.length < after.length * .6) throw new Error('css purge looks wrong');
  writeFileSync(cssFile, lean);
  if (existsSync(darkFile)) writeFileSync(darkFile, purgeCss(readFileSync(darkFile, 'utf8'), live));

  const entry = join(APP, 'src/main.js');
  const files = staticGraph(entry).filter(f => f !== entry);
  const links = files.map(f => `  <link rel="modulepreload" href="${relative(APP, f)}">`).join('\n');
  const htmlFile = join(APP, 'index.html');
  const html = readFileSync(htmlFile, 'utf8');
  const tag = '  <script type="module" src="src/main.js"></script>';
  if (!html.includes(tag)) throw new Error('main.js tag not found');
  writeFileSync(htmlFile, html.replace(tag, `${tag}\n${links}`));
  console.log(`optimize: css ${before.length} → ${after.length} → ${lean.length} bytes · modulepreload ${files.length} files`);
  // หลังบ้าน (/hub/): แผนที่บรรทัด + รุ่นที่อยู่บนเว็บ
  const maps = process.argv[3] ? resolve(process.argv[3]) : null, v = /SABAII_VERSION = '([\d.]+)'/.exec(readFileSync(entry, 'utf8'))?.[1];
  const m = await minifyAll(APP, maps);
  if (maps && v) { mkdirSync(maps, { recursive: true }); writeFileSync(join(maps, 'version.json'), JSON.stringify({ v, min: !!m })); }
  console.log(m ? `optimize: esbuild js+css ${m.before} → ${m.after} bytes` : 'optimize: no esbuild — js not minified');
}
