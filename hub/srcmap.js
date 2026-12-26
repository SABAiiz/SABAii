// โค้ดบนเว็บถูกย่อเหลือไม่กี่บรรทัด → แปลงตำแหน่งกลับเป็นบรรทัดในซอร์สจริง ด้วยแผนที่ที่ build-site.sh เก็บไว้ใน hub/maps/ (เฉพาะรุ่นที่อยู่บนเว็บตอนนี้)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function decode(mappings, line, col) {
  let srcLine = 0, best = null;
  const lines = mappings.split(';');
  for (let i = 0; i < lines.length && i < line; i++) {
    let c = 0;
    for (const seg of lines[i].split(',')) {
      if (!seg) continue;
      const f = []; let v = 0, sh = 0;
      for (const ch of seg) { const d = B64.indexOf(ch); v += (d & 31) << sh; if (d & 32) sh += 5; else { f.push(v & 1 ? -(v >> 1) : v >> 1); v = sh = 0; } }
      c += f[0]; if (f.length > 1) srcLine += f[2];
      if (i === line - 1 && f.length > 1 && c <= col - 1) best = srcLine;
    }
  }
  return best === null ? null : best + 1;
}
const cache = new Map();
const get = (url, base) => { const u = new URL(url, base).href; if (!cache.has(u)) cache.set(u, fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => { cache.delete(u); return null; })); return cache.get(u); };
/** { v: รุ่นที่อยู่บนเว็บ, min: ย่อแล้วไหม } · null = ไม่รู้ (เปิดจากซอร์สตรง ๆ) */
export const deployed = base => get('maps/version.json', base);
/** ตำแหน่งในไฟล์ที่ย่อ → { file, line } ในซอร์ส · แปลไม่ได้ = null */
export async function toSource(spot, version, base) {
  const d = await deployed(base); if (!spot) return null;
  if (d && !d.min) return d.v === version ? spot : null;
  if (!d || d.v !== version) return null;
  const m = await get(`maps/${spot.file}.json`, base), line = m && decode(m.mappings, spot.line, spot.col);
  return line ? { file: spot.file, line } : null;
}
