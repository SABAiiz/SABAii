// หน้าตารางโพสต์: site.html + build/posts.json → build/site/index.html (รัน posts.mjs กับ previews.sh ก่อน)
import fs from 'fs'; const u = p => new URL(p, import.meta.url), P = JSON.parse(fs.readFileSync(u('build/posts.json')));
for (const p of P) p.img = 'data:image/jpeg;base64,' + fs.readFileSync(u(`build/t/${p.id}.jpg`), 'base64'); // ฝังปกในหน้า จะได้มีไฟล์น้อยลง
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
fs.writeFileSync(u('build/site/index.html'), fs.readFileSync(u('site.html'), 'utf8').replace('/*DATA*/[]', () => JSON.stringify(P).replace(/</g, '\\u003c')));
if (P.some(p => [p.cap, p.pin, p.t].some(s => esc(s) !== s))) console.log('คำเตือน: มีอักขระพิเศษในแคปชัน');
