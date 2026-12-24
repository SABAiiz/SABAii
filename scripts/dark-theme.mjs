// 0.57.31 สร้างชุดสีมืด: อ่าน src/styles/app.css → เขียน src/styles/dark.css
//   node scripts/dark-theme.mjs         = เขียนไฟล์ (รันทุกครั้งที่แก้สีใน app.css · tests/dark-theme.test.mjs เตือนถ้าลืม)
//   node scripts/dark-theme.mjs --check = เช็กว่าไฟล์ตรงกับ app.css ไหม
// หลักการ: คัดทุกประกาศที่เป็นสีออกมาเรียงลำดับเดิม ตัวเลือก (selector) เดิม → ทับ app.css ได้พอดีทุกกฎ ไม่ต้องแก้ทีละจุด
//   แปลงตาม "หน้าที่" ไม่ใช่กลับสี: พื้น · ตัวหนังสือ · เส้น/เงา คนละสูตร (ขาวบนปุ่มฟ้ายังขาว แต่ขาวที่เป็นพื้นการ์ดกลายเป็นกรมท่าเข้ม)
//   ตัวแปรสีที่ใช้หลายหน้าที่ (--ink เป็นทั้งตัวหนังสือและพื้นปุ่ม) แยกเป็น --ink-f / -b / -s · --ink-l = ค่าสว่างเดิม (ใช้ในส่วนที่ต้องสว่างเหมือนเดิม)
//   จุดที่สูตรทำไม่ได้ = src/styles/dark-fix.css (ต่อท้ายไฟล์นี้)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- สี ---------- */
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
function toLch(r, g, b) {
  [r, g, b] = [r, g, b].map(v => lin(v / 255));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
function fromLch(L, C, H) {
  for (; ; C -= .004) { // เกินขอบสี sRGB = ลดความสดจนพอดี
    const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (C <= 0 || rgb.every(v => v > -.002 && v < 1.002)) return rgb.map(v => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, v)))) * 255));
  }
}
function parse(t) {
  if (t[0] === '#') { let x = t.slice(1); if (x.length < 5) x = [...x].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)).concat(x.length > 6 ? parseInt(x.slice(6), 16) / 255 : 1); }
  if (t === 'white') return [255, 255, 255, 1]; if (t === 'black') return [0, 0, 0, 1];
  const n = t.match(/[\d.]+%?/g).map(v => v.endsWith('%') ? parseFloat(v) / 100 : +v); return [n[0], n[1], n[2], n[3] ?? 1];
}
const out = ([r, g, b], a = 1) => a >= 1 ? '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase() : `rgba(${r},${g},${b},${+a.toFixed(3)})`;
const NAVY = 267, hue = (C, H) => C < .012 ? NAVY : H;
// 0.57.37 เจ้าของ: "สีมืดกว่านี้หน่อย" → พื้นเกือบดำ การ์ดลอยทีละชั้น (หน้า < การ์ด < ช่องในการ์ด < ตอนกด) สีกลางอมฟ้านิดเดียว ป้ายสีสดขึ้น
let PAGE = [8, 10, 16]; // พื้นหน้า #080A10
let SURF = .2; // พื้นการ์ด (ขาวเดิม)
const GREY = .0035; // 0.86 ธีมมืด: เทากลางแบบโหมดมืดของไอโฟน (เดิมอมน้ำเงิน .058)
let LIFT = 0; // 0.83 ธีมมืดจากธีมสว่าง: ป้ายสี/พื้นอ่อนสว่างขึ้นเท่านี้ (การ์ดสว่างกว่าธีมกระจก ป้ายต้องสว่างตาม)

function bg(t) {
  const [r, g, b, a] = parse(t), [L, C, H] = toLch(r, g, b);
  if ((r === 238 && g === 243 && b === 252) || (r === 248 && g === 250 && b === 255) || (r === 243 && g === 240 && b === 251)) return out(PAGE, a); // #EEF3FC = พื้นหน้าของแอป ไม่ใช่การ์ด (ม่านจางท้ายหน้าต้องกลืนกับพื้น ไม่งั้นเห็นเป็นแถบ)
  if (L > .985 && C < .01) return a >= .5 || a === 0 ? out(fromLch(SURF, LIFT ? GREY : .014, NAVY), a) : t; // ขาวทึบ = การ์ด · ขาวบาง ๆ = แสงบนพื้นสี คงเดิม
  if (LIFT && L > .84 && C >= .03 && H > 55 && H < 108) return `rgba(255,205,105,${+(.15 * a).toFixed(3)})`; // 0.86 ป้ายเหลือง/ส้ม: เข้มแล้วเป็นน้ำตาล → เหลืองจาง (0.99 เหลืองขึ้น ส้มบนพื้นหมึกออกน้ำตาล)
  if (L > .84 && C < .085) return out(fromLch((L > .955 ? .248 : L > .92 ? .272 : .305) + LIFT, C < .03 ? (LIFT ? GREY : C * .3 + .012) : Math.min(LIFT ? .095 : .078, C * (LIFT ? 1.45 : 1.15) + .012), LIFT && C < .03 ? NAVY : hue(C, H)), a); // พื้นอ่อน = เทาเข้ม · ป้ายสี = สีนั้นแบบเข้ม
  if (a < .22 && L < .45) return `rgba(196,212,255,${+(a * 1.15).toFixed(3)})`; // กรมท่าจางบนขาว (พื้นตอนกด) → ขาวอมฟ้าจางบนมืด
  if (a < 1 && L < .45) return out([4, 7, 16], Math.min(.82, a + .18)); // ม่านหลังแผ่น
  if (LIFT && L < .42 && C > .045 && Math.abs(H - NAVY) < 25) return out(fromLch(.43, GREY, NAVY), a); // ปุ่มกรมท่า → เทา (ปุ่มหลักเป็นฟ้าใน dark-fix.css)
  if (L < .42 && C > .045) return out(fromLch(Math.max(.4, L), Math.min(C, .115), H), a); // ปุ่มกรมท่า → กรมท่าสว่างขึ้นให้เห็นบนพื้นมืด
  if (L >= .42 && L <= .84 && C < .045) return out(fromLch(L > .7 ? .42 : .5, Math.max(C, .03), hue(C, H)), a); // เทากลาง (ราง/จุด)
  return t;
}
function fg(t) {
  const [r, g, b, a] = parse(t), [L, C, H] = toLch(r, g, b);
  if (L > .86) return t;
  if (C < .075 || (L < .36 && C < .13)) return out(fromLch(Math.max(.64, Math.min(.945, 1.096 - .65 * L)), Math.min(C * .2 + .004, .014), hue(C, H)), a);
  return L >= .75 ? t : out(fromLch(L < .5 ? .82 : .765, Math.min(C, .135), H), a);
}
function line(t) {
  const [r, g, b, a] = parse(t), [L, C, H] = toLch(r, g, b);
  if (a < 1 && L > .9) return a >= .4 ? `rgba(255,255,255,${+(a * .1).toFixed(3)})` : t;
  if (a < 1 && L < .45) return `rgba(196,212,255,${+Math.min(.26, a * 1.05 + .025).toFixed(3)})`;
  if (L > .985) return out(fromLch(SURF, LIFT ? GREY : .014, NAVY), a);
  if (L > .8 && C < .07) return out(fromLch(.262 + LIFT, LIFT && C < .03 ? GREY : Math.min(.05, C + .012), LIFT && C < .03 ? NAVY : hue(C, H)), a);
  if (L < .45 && C < .16) return out(fromLch(.72, .05, hue(C, H)), a);
  if (C < .06) return out(fromLch(.52, .05, hue(C, H)), a);
  return t;
}
function cast(t) { // เงาฟุ้ง = ดำล้วน ไม่มีเรืองแสงสี
  const [r, g, b, a] = parse(t); if (toLch(r, g, b)[0] > .9) return `rgba(255,255,255,${+(a * .05).toFixed(3)})`;
  return `rgba(0,0,0,${+Math.min(.6, a * .9).toFixed(3)})`;
}
const FN = { b: bg, f: fg, s: line, l: t => t };

/* ---------- อ่าน CSS ---------- */
const strip = css => css.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\*[\s\S]*?\*\//g, (m, q) => q || '');
function rules(css) { // → [{ sel, body } | { at, kids }]
  const list = []; let i = 0, start = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === '"' || c === "'") { i++; while (css[i] !== c) i += css[i] === '\\' ? 2 : 1; i++; continue; }
    if (c === ';') { start = ++i; continue; } // @import/@charset
    if (c !== '{') { i++; continue; }
    const head = css.slice(start, i).trim(); let d = 1, j = i + 1;
    for (; d; j++) { const k = css[j]; if (k === '"' || k === "'") { j++; while (css[j] !== k) j += css[j] === '\\' ? 2 : 1; } else if (k === '{') d++; else if (k === '}') d--; else if (k === undefined) throw new Error('วงเล็บปีกกาไม่ครบ: ' + head.slice(0, 80)); }
    const body = css.slice(i + 1, j - 1);
    if (/^@(media|supports|layer|container)/.test(head)) list.push({ at: head, kids: rules(body) });
    else if (/^@(-webkit-)?keyframes/.test(head)) list.push({ at: head, frames: rules(body) });
    else if (head[0] !== '@') list.push({ sel: head, body });
    i = start = j;
  }
  return list;
}
export function split(s, by) { // แยกโดยไม่แตะในวงเล็บ/คำพูด
  const r = []; let d = 0, q = '', at = 0;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if (c === by && !d) { r.push(s.slice(at, i)); at = i + 1; } }
  r.push(s.slice(at)); return r.map(x => x.trim()).filter(Boolean);
}
const decls = body => split(body, ';').map(d => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; });
const COL = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*[\d.][^()]*\)|\b(?:white|black)\b(?!-)/g, hasCol = v => new RegExp(COL.source).test(v.replace(/url\([^)]*\)/g, ''));
const ROLE = p => /^(color|fill|stroke|caret-color|accent-color|-webkit-text-fill-color|text-decoration(-color)?|stop-color)$/.test(p) ? 'f' : /^background(-color|-image|-position|-size|-repeat|-clip|-origin)?$|^-webkit-background-clip$/.test(p) ? 'b'
  : /^(border|outline)(?!.*(radius|collapse|spacing|offset))|^(box-shadow|text-shadow|filter|column-rule)/.test(p) ? 's' : /^(-webkit-)?backdrop-filter$/.test(p) ? 'l' : '';

/** ส่วนที่คงสีสว่าง/สีเดิมทั้งหมด: ห้องอ่าน กล้อง ตัวดูรูป ครอบรูป (มืดอยู่แล้ว) · บัตรคิวอาร์ (ต้องขาวให้สแกนได้) · กระดาษของสมุด · แถบไล่สีเมนูกับชื่อ (เจ้าของไม่ให้เปลี่ยน) */
const KEEP = /\bdv-on|\.dv\b|\.dv-|#cam\b|#study(?!-)|\.st-[a-z]|\.sk-(paper|ta\b|flip|own|toc)|\.cm-|\.cam-|\.viewer|\.cp-(?!ok)|\.qr-|\.nt-night|\.nt-photo|\[data-rv=|\.lg-(g|f|a)ico|--name-grad|\.t-ok|#boot\b|\.boot-(mark|from)|\.bt-(bar|fill)|\[data-theme="dark"\]|\.kp-burst|\.recap|\.rcp/;
/** หัวสวิตช์/จุดขาวบนสี: พื้นขาวต้องขาวต่อ */
const THUMB = /\.pin-sw i|\.rs-sw::?after|\.n?sw::?after|switch.*::?after|\.tgl|::-webkit-slider-thumb|::-moz-range-thumb/;

export function darkCss(css, jsVars, fix = '') {
  const tree = rules(strip(css)), colVars = new Set();
  const walk = (list, f) => list.forEach(r => r.kids ? walk(r.kids, f) : r.frames ? r.frames.forEach(f) : f(r));
  for (let grew = true; grew;) { grew = false; walk(tree, r => decls(r.body).forEach(([p, v]) => { if (p.startsWith('--') && !colVars.has(p) && !jsVars.has(p) && (hasCol(v) || [...v.matchAll(/var\((--[\w-]+)/g)].some(m => colVars.has(m[1])))) { colVars.add(p); grew = true; } })); }
  const conv = (v, role, shadow = false) => {
    const one = (s, fn) => s.replace(/url\([^)]*\)|var\((--[\w-]+)|#[0-9a-fA-F]{3,8}\b|rgba?\(\s*[\d.][^()]*\)|\b(?:white|black)\b(?!-)/g, (m, n) => m.startsWith('url') ? m : n ? (colVars.has(n) ? `var(${n}-${role}` : m) : fn(m));
    if (role !== 's' || !shadow) return one(v, FN[role]);
    return split(v, ',').map(s => { const len = split(s.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, ''), ' ').filter(x => /^-?[\d.]+(px|em)?$/.test(x)); return one(s, parseFloat(len[2] || 0) ? cast : line); }).join(', ');
  };
  const looksShadow = v => /\d(px)?\s+-?[\d.]+(px)?\s+.*(rgba?\(|#|var\()/.test(v) && !/gradient/.test(v);
  const body = (r, all = false) => {
    const ds = decls(r.body), keep = KEEP.test(r.sel), res = [];
    const bgv = ds.filter(([p]) => /^background(-color)?$/.test(p)).map(d => d[1].match(/^(#[0-9a-fA-F]{3,8})\b/)?.[1]).find(Boolean);
    const bright = bgv && (() => { const [R, G, B, A] = parse(bg(bgv)); return A === 1 && toLch(R, G, B)[0] > .66; })(); // ป้ายเหลือง/เขียวสด: พื้นคงเดิม ตัวหนังสือเข้มก็ต้องคงเดิม
    for (const [p, v] of ds) {
      if (p.startsWith('--')) { if (!colVars.has(p)) { if (all) res.push(`${p}: ${v}`); continue; }
        const sh = looksShadow(v); for (const k of ['b', 'f', 's', 'l']) res.push(`${p}-${k}: ${keep ? conv(v, 'l') : conv(v, k, sh && k === 's')}`);
        const def = sh || /-sh$|shadow|rim/.test(p) ? 's' : /ink|text|sub|error$|-c$/.test(p) ? 'f' : 'b'; res.push(`${p}: var(${p}-${keep ? 'l' : def})`); continue; }
      const role = ROLE(p); if (!role) { if (all) res.push(`${p}: ${v}`); continue; }
      const k = keep || (THUMB.test(r.sel) && role === 'b') || (bright && role === 'f') ? 'l' : role;
      if (k === 'f' && /^var\(--(c|sc|mc)\b[^()]*\)( !important)?$/.test(v)) { res.push(`${p}: color-mix(in oklab, ${v.replace(' !important', '')} 58%, #FFFFFF)${v.endsWith('important') ? ' !important' : ''}`); continue; } // สีวิชาเป็นตัวหนังสือ: ผสมขาวให้อ่านบนมืด
      res.push(`${p}: ${conv(v, k, k === 's' && /shadow|filter/.test(p))}`);
    }
    return res.join('; ');
  };
  const print = list => list.map(r => {
    if (r.kids) { const k = print(r.kids); return k ? `${r.at} {\n${k}\n}` : ''; }
    if (r.frames) return r.frames.some(f => decls(f.body).some(([p, v]) => ROLE(p) && (hasCol(v) || v.includes('var(')))) ? `${r.at} { ${r.frames.map(f => `${f.sel} { ${body(f, true)}; }`).join(' ')} }` : '';
    const b = body(r); return b ? `${r.sel.replace(/\s+/g, ' ')} { ${b}; }` : '';
  }).filter(Boolean).join('\n');
  return '/* สร้างจาก app.css ด้วย scripts/dark-theme.mjs · อย่าแก้ไฟล์นี้ตรง ๆ แก้ที่ app.css หรือ dark-fix.css แล้วรันสคริปต์ใหม่ */\n' + print(tree) + '\n' + fix.replace(/\r\n/g, '\n').trim() + '\n';
}
/** ตัวแปรที่โค้ดใส่ค่าเอง (สีวิชา สีห้อง) = ไม่มีแบบมืดใน CSS ใช้ค่าเดิม */
export function jsVarsOf(dir) {
  const set = new Set();
  const go = d => readdirSync(d).forEach(f => { const p = join(d, f); if (statSync(p).isDirectory()) return go(p); if (f.endsWith('.js')) for (const m of readFileSync(p, 'utf8').matchAll(/['"`;{ ](--[a-z][\w-]*)['"]?\s*[:,]/g)) set.add(m[1]); });
  go(dir); return set;
}
/** 0.82 กระจก (Liquid Glass): พื้นเทาทึบทุกตัว → กระจกใส (ค่าอยู่ใน dark-glass.css) · สีที่มีความหมาย (ฟ้า แดง เขียว สีวิชา) ไม่แตะ
 *  การ์ด #13161D = --g1 · ช่องในการ์ด #1E2128 = --g2 · เทาอื่น = ขาวโปร่งตามความสว่างเดิม · ที่เหลือ (ขอบ วงรอบรูป สีที่ต้องทึบ) = กรมท่าเข้มโทนเดียวกับฉาก */
export function glassify(css) {
  const kept = (all, at) => KEEP.test(all.slice(Math.max(all.lastIndexOf('}', at), all.lastIndexOf('\n', at)) + 1, at + 1).split('{')[0]); // กฎนี้อยู่ในส่วนที่ต้องคงสีเดิมไหม
  const grey = hex => { const [r, g, b] = parse(hex), [L, C] = toLch(r, g, b); return C < .035 && L > .175 && L < .4 ? `rgba(255,255,255,${+Math.min(.2, .055 + (L - .2) * .62).toFixed(3)})` : ''; };
  return css
    .replace(/(background(?:-color)?): (#[0-9A-F]{6})(?=\s*(?:!important)?\s*[;}])/g, (m, p, c) => c === '#13161D' ? `${p}: var(--g1${p === 'background' ? '' : 'c'})` : c === '#1E2128' ? `${p}: var(--g2)` : grey(c) ? `${p}: ${grey(c)}` : m)
    .replace(/(--(?:bg|surface|kl-surf|sb|lb-2|n-2bg|n-track)-b): #(13161D|1E2128)/g, (m, v, c) => `${v}: var(--g${c === '13161D' ? '1c' : '2'})`)
    .replace(/(--(?!pp|paper|n-paper|n-sheet|n-chrome|n-finink|n-1ink|sheet|nb-bg|stage|app-bg|page)[\w-]+-b): (#[0-9A-F]{6})(?=\s*[;}])/g, (m, v, c) => grey(c) ? `${v}: ${grey(c)}` : m)
    .replace(/((?:^|[;{ ])(?:color|--[\w-]+-f)): (#[0-9A-F]{6})(?=\s*(?:!important)?\s*[;}])/g, (m, p, c, at, all) => { const [r, g, b] = parse(c), [L, C, H] = toLch(r, g, b); if (C < .035) return L > .6 && L < .86 ? `${p}: ${out(fromLch(Math.min(.93, L + .15), .022, NAVY))}` : m;
      return L > .7 && L < .88 && !kept(all, at) ? `${p}: ${out(fromLch(Math.min(.9, L + .1), C, H))}` : m; }) // ตัวหนังสือรองและตัวหนังสือสี: สว่างขึ้นตามพื้นกระจก (0.94 พื้นสว่างขึ้นอีกขั้น)
    .replace(/color-mix\(in srgb, (var\(--[\w-]+(?:, #[0-9A-Fa-f]{6})?\)) (\d+)%, #13161D\)/g, (m, v, n) => `color-mix(in srgb, ${v} ${Math.min(46, +n + 12)}%, rgba(255,255,255,.07))`)
    .replace(/((?:^|[;{ ])(?:border(?:-[a-z]+)*|box-shadow|--[\w-]+-s): )([^;{}]+)/gm, (m, p, v, at, all) => kept(all, at) ? m : p + v.replace(/(\b0 0 0 (?:[2-9]|\d\d)(?:\.\d+)?px )?(#(?!13161D|1E2128|080A10)[0-9A-F]{6}\b)/g, (x, ring = '', c) => { const [L, C] = toLch(...parse(c)); return L >= .31 || C >= .06 ? x : ring && !/inset\s*$/.test(v.slice(0, v.indexOf(x))) ? ring + '#13161D' : ring + 'rgba(255,255,255,.13)'; })) // 0.94 ทุกเส้นที่เข้มกว่าฉาก · วงนอกหนา ๆ (คั่นรูปที่ซ้อนกัน) = สีทึบตามฉาก · 0.84.1 เส้นคั่นและขอบ: เทาเข้มบนพื้นที่สว่างขึ้น = เส้นดำ → ขาวจางแบบขอบกระจก
    .replace(/#13161D/g, '#223360').replace(/#1E2128/g, '#2B3E6D').replace(/#080A10/g, '#162448').replace(/rgba\(8,10,16,/g, 'rgba(22,36,72,').replace(/rgba\(19,22,29,/g, 'rgba(34,51,96,');
}
/** 0.83 ธีมมืดที่ปรับจากธีมสว่าง (เจ้าของ: "เอาจากธีมสว่าง แค่ปรับสีให้ออกโทนมืด"): รูปแบบเดิมทุกอย่าง (ไล่สีหัวหน้า เงานุ่ม กล่องพาสเทล) แค่มืดลง โทนกรมท่า ไม่ดำสนิท
 *  จุดแก้มือใน dark-fix.css เขียนไว้สำหรับพื้นเกือบดำ → ยกความสว่างขึ้นให้เข้าชุด · ค่าเฉพาะธีมนี้อยู่ใน dark-soft.css */
export function soften(fix, up = 0) {
  return fix.split('\n').filter(l => !l.startsWith('/*G*/')).join('\n').replace(/#[0-9A-Fa-f]{6}\b/g, m => { const [r, g, b] = parse(m), [L, C, H] = toLch(r, g, b); return L < .36 ? out(L < .17 && C < .03 ? PAGE : fromLch(L + (C < .03 ? .035 : .06) + up, C < .03 ? GREY : C, C < .03 ? NAVY : H)) : m; });
}
/** 0.86 สีเทาอมน้ำเงินที่เหลือ (เส้น วง ช่อง) → เทากลางความสว่างเดิม · สีที่มีความหมาย (ฟ้า แดง เขียว) จัดกว่านี้ ไม่โดน */
export function neutral(css) {
  return css.replace(/#[0-9A-F]{6}\b/g, m => { const [r, g, b] = parse(m), [L, C, H] = toLch(r, g, b); return L < .62 && C > .008 && C < .078 && H > 235 && H < 292 ? out(fromLch(L, GREY, NAVY)) : m; })
    .replace(/rgba\(196,212,255,/g, 'rgba(235,235,245,').replace(/rgba\(4,7,16,/g, 'rgba(0,0,0,').replace(/rgba\(3,6,16,/g, 'rgba(0,0,0,');
}
/** 0.99 โทนของธีมมืด: เทากลางทุกตัว (พื้น เส้น ตัวหนังสือ รวมใน dark-soft.css) → หมึกน้ำเงินโทนเดียวกันทั้งแอป · เปลี่ยนโทนที่ TONE ที่เดียว
 *  สีที่มีความหมาย (ฟ้า แดง เขียว สีวิชา) ขาวล้วน ดำล้วน และส่วนใน PLAIN ไม่โดน
 *  0.99.5 at = [ความสว่างเดิม, ความสว่างใหม่] : หน้า .225 → .2 เข้มลง · การ์ด .294 → .285 · ช่องในการ์ด .349 → .36 = ชั้นห่างกันชัดขึ้น (เดิมยกเท่ากันทุกชั้น หน้ากับการ์ดกลืนกัน ดูหมอก) */
export const TONE = { h: 270, c: .028, at: [[.12, .12], [.225, .2], [.294, .285], [.349, .36], [.55, .56]] };
const step = (L, at) => { let i = 1; while (i < at.length - 1 && L > at[i][0]) i++; const [a, b] = [at[i - 1], at[i]]; return b[1] + (L - b[0]) * (b[1] - a[1]) / (b[0] - a[0]); };
// ส่วนที่คงเทากลางไว้จริง ๆ : กล้องกับดูรูปเต็มจอ (สีรอบรูปต้องไม่ย้อมรูป) กระดาษสมุด โลโก้ หน้าเปิดแอป การ์ดสรุป · ที่เหลือใน KEEP (กรอบเครื่อง QR ห้องอ่าน โน้ตกลางคืน) ตามโทน
// ในกฎที่ KEEP ตัวแปร --x-l คือค่าที่ใช้จริง (--x: var(--x-l)) จึงย้อมด้วย · กฎอื่น --x-l = ค่าธีมสว่างเดิม ไม่ใช้ในธีมมืด
const PLAIN = /#cam\b|\.cam-|\.cm-|\.viewer|\.sk-(paper|ta\b|flip|own|toc)|\.lg-(g|f|a)ico|--name-grad|\.t-ok|#boot\b|\.boot-(mark|from)|\.bt-(bar|fill)|\.kp-burst|\.recap|\.rcp/;
export function tone(css, { h, c, at } = TONE) {
  const one = t => { const [r, g, b, a] = parse(t), [L, C] = toLch(r, g, b); return C > .022 || L < .12 || L > .985 ? t : out(fromLch(L < .55 ? step(L, at) : L, L < .55 ? c : c * .32, h), a); };
  return css.replace(/([^{}\n]*\{)([^{}]*)(?=\})/g, (rule, sel, body) => PLAIN.test(sel.replace(/:not\([^()]*\)/g, '')) ? rule : sel + body.replace(/(--[\w-]+-l: [^;}]*)|url\([^)]*\)|#[0-9A-Fa-f]{6}\b|rgba?\(\s*\d[^()]*\)/g, (m, own) => m.startsWith('url') ? m : !own ? one(m) : KEEP.test(sel) ? own.replace(/#[0-9A-Fa-f]{6}\b/g, one) : m));
}
const read = f => readFileSync(join(ROOT, 'src/styles', f), 'utf8').replace(/\r\n/g, '\n');
export function buildSoft() {
  const was = [PAGE, SURF, LIFT]; [PAGE, SURF, LIFT] = [[28, 28, 30], .294, .1]; // 0.93 เจ้าของ: "โหมดมืดมันมืดเกินไป" → เทาของ iOS เลื่อนขึ้นหนึ่งขั้น: หน้า #1C1C1E < การ์ด #2C2C2E < ช่อง #3A3A3C (เดิมหน้าดำสนิท)
  try { return tone(neutral(darkCss(read('app.css'), jsVarsOf(join(ROOT, 'src')), soften(read('dark-fix.css'), .06))) + '\n' + read('dark-soft.css')); } finally { [PAGE, SURF, LIFT] = was; }
}
/** ธีมกระจก (Liquid Glass) → glass.css */
export const build = () => glassify(darkCss(readFileSync(join(ROOT, 'src/styles/app.css'), 'utf8').replace(/\r\n/g, '\n'), jsVarsOf(join(ROOT, 'src')), readFileSync(join(ROOT, 'src/styles/dark-fix.css'), 'utf8').replace(/^\/\*G\*\/ /gm, ''))) + '\n' + readFileSync(join(ROOT, 'src/styles/dark-glass.css'), 'utf8').replace(/\r\n/g, '\n');

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [name, make] of [['dark.css', buildSoft], ['glass.css', build]]) { // มืด (จากธีมสว่าง) · กระจก
    const file = join(ROOT, 'src/styles', name), next = make();
    if (!process.argv.includes('--check')) { writeFileSync(file, next); console.log(`${name} ${(next.length / 1024).toFixed(0)} KB`); }
    else if (readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== next) { console.error(`${name} ไม่ตรงกับ app.css → รัน node scripts/dark-theme.mjs`); process.exitCode = 1; }
  }
}
