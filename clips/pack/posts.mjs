// ตารางโพสต์: node clips/pack/posts.mjs → POSTS.md กับ build/posts.json · วันละ 2 คลิป สลับแนว + ล็อกคลิปตามเทศกาล
import fs from 'fs'; import path from 'path'; import { ALL } from './scripts/index.mjs';
const D = path.dirname(new URL(import.meta.url).pathname), START = Date.UTC(2026, 11, 29);
const G = c => +c.id < 50 ? 'ความรู้' : +c.id < 70 ? 'มีม' : +c.id < 85 ? 'เก่งกับบาส' : 'โชว์แอป';
const TAG = { 'ความรู้': '#รู้หรือไม่ #ความรู้รอบตัว #นักเรียน #sabaii', 'มีม': '#ชีวิตนักเรียน #มีม #นักเรียน #sabaii', 'เก่งกับบาส': '#เก่งกับบาส #การ์ตูน #นักเรียน #sabaii', 'โชว์แอป': '#แอปจดงาน #การบ้าน #นักเรียน #sabaii' };
// ช่องที่ล็อก: [วันที่ (0 = 29 ธ.ค. 69), ช่วง 0 เย็น / 1 ค่ำ] → คลิป
const PIN = { '039': [0, 0], '070': [0, 1], '042': [1, 0], '050': [1, 1], '013': [2, 0], '063': [2, 1], '038': [3, 0], '083': [3, 1], '045': [4, 0], '064': [4, 1], '010': [5, 0], '076': [5, 1], '106': [6, 0], '052': [6, 1], '085': [7, 0], '081': [20, 1], '027': [40, 0], '107': [41, 0], '028': [43, 0], '080': [47, 1], '032': [42, 0], '096': [44, 0], '082': [49, 1] };
const slot = Array(100).fill(null), by = Object.fromEntries(ALL.map(c => [c.id, c])); for (const [id, [d, s]] of Object.entries(PIN)) slot[d * 2 + s] = by[id];
const q = { a: [], b: [], c: [], d: [] }; ALL.filter(c => !PIN[c.id]).forEach(c => q[{ 'ความรู้': 'a', 'มีม': 'b', 'เก่งกับบาส': 'c', 'โชว์แอป': 'd' }[G(c)]].push(c));
// เย็น = ความรู้/โชว์แอป · ค่ำ = มีม/การ์ตูน (หมดแล้วเติมจากอีกฝั่ง) · หยิบจากกองที่เหลือสัดส่วนมากสุด
const n0 = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.length]));
const take = ks => { const k = ks.filter(k => q[k].length).sort((x, y) => q[y].length / n0[y] - q[x].length / n0[x])[0]; return k && q[k].shift(); };
let left = i => slot.slice(i).filter((x, j) => !x && (i + j) % 2).length;
for (let i = 0; i < 100; i++) if (!slot[i]) { const fun = q.b.length + q.c.length; slot[i] = i % 2 ? (fun >= left(i) || Math.floor(i / 2) % 4 !== 3 ? take(['b', 'c']) : null) || take(['a', 'd']) : take(['a', 'd']) || take(['b', 'c']); }
const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'], W = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const P = slot.map((c, i) => { const t = new Date(START + Math.floor(i / 2) * 864e5); return { id: c.id, n: c.n, g: G(c), day: Math.floor(i / 2), date: `${W[t.getUTCDay()]} ${t.getUTCDate()} ${M[t.getUTCMonth()]} ${String(t.getUTCFullYear() + 543).slice(2)}`, when: i % 2 ? '20:30' : '17:00', cap: `${c.cap} ${TAG[G(c)]}`, pin: c.pin, t: c.cap }; });
if (new Set(P.map(p => p.id)).size !== 100) throw Error('ตารางไม่ครบ 100');
fs.mkdirSync(path.join(D, 'build'), { recursive: true }); fs.writeFileSync(path.join(D, 'build/posts.json'), JSON.stringify(P));
fs.writeFileSync(path.join(D, 'POSTS.md'), `# ตารางโพสต์ 100 คลิป\n\nวันละ 2 คลิป · 17:00 ความรู้/โชว์แอป · 20:30 มีม/การ์ตูน · สร้างด้วย \`node clips/pack/posts.mjs\`\n\n| วัน | เวลา | คลิป | แนว | แคปชัน | คอมเมนต์ปักหมุด |\n|---|---|---|---|---|---|\n` + P.map(p => `| ${p.date} | ${p.when} | ${p.id}-${p.n} | ${p.g} | ${p.cap} | ${p.pin} |`).join('\n') + '\n');
console.log(P.slice(0, 14).map(p => `${p.date} ${p.when} ${p.id} ${p.g}`).join('\n'), '\n', P.at(-1).date, P.filter((p, i) => i && p.g === P[i - 1].g).length);
