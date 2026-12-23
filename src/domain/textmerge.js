// 0.91 รวมข้อความโน้ตที่แก้จากสองเครื่องพร้อมกัน (เทียบกับตัวที่ทั้งสองเครื่องเคยเห็นตรงกัน) ทีละบรรทัด
//   แก้คนละบรรทัด = ได้ครบทั้งคู่ · แก้บรรทัดเดียวกันไม่เหมือนกัน = เก็บไว้ทั้งสองแบบ ไม่ทิ้งของใคร
const LIMIT = 4e6; // ตารางเทียบใหญ่กว่านี้ = ถือว่าต่างกันทั้งช่วง (ไม่ให้เครื่องค้าง)

/** คู่ที่ตรงกันของสองรายการ เรียงตามลำดับเดิมทั้งคู่ → [[i, j], …] */
export function matchLines(a, b, same = (x, y) => x === y) {
  const out = [], tail = [];
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && same(a[s], b[s])) { out.push([s, s]); s++; }
  while (ea > s && eb > s && same(a[ea - 1], b[eb - 1])) { ea--; eb--; tail.push([ea, eb]); }
  const n = ea - s, m = eb - s;
  if (n && m && n * m <= LIMIT) {
    const w = m + 1, t = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = same(a[s + i], b[s + j]) ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    }
    for (let i = 0, j = 0; i < n && j < m;) {
      if (same(a[s + i], b[s + j])) { out.push([s + i, s + j]); i++; j++; }
      else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++;
    }
  }
  return out.concat(tail.reverse());
}

const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const parts = l => { const m = /^(☐ |☑ )?/.exec(l)[0]; return [m, l.slice(m.length)]; };
/** บรรทัดเดียวกันที่แก้ทั้งสองเครื่อง → บรรทัดที่เก็บ (ปกติ 1 · ตัดสินไม่ได้ = 2) */
function line(b, m, t) {
  if (m === b || m === t) return [t];
  if (t === b) return [m];
  const [bk, bt] = parts(b), [mk, mt] = parts(m), [tk, tt] = parts(t), mark = mk !== bk ? mk : tk;
  if (mt === bt || mt === tt) return [mark + tt]; // เครื่องหนึ่งแก้คำ อีกเครื่องแค่ติ๊ก
  if (tt === bt) return [mark + mt];
  if (mt.startsWith(tt)) return [mark + mt]; // พิมพ์ต่อจากของอีกเครื่อง = เอาตัวที่ยาวกว่า
  if (tt.startsWith(mt)) return [mark + tt];
  return [t, m];
}
/** ช่วงที่สองเครื่องแก้ต่างกัน */
function pick(b, m, t) {
  if (eq(m, b)) return t;
  if (eq(t, b) || eq(m, t)) return m;
  if (b.length === m.length && b.length === t.length) return b.flatMap((x, i) => line(x, m[i], t[i]));
  // จำนวนบรรทัดไม่เท่ากัน: ที่เครื่องไหนลบ = ลบ · ที่เครื่องไหนเพิ่ม = เก็บ
  const out = t.filter(x => !b.includes(x) || m.includes(x));
  for (const x of m) {
    if (b.includes(x) || out.includes(x) || !x.trim() || out.some(y => y.startsWith(x))) continue;
    const i = out.findIndex(y => y.trim() && !b.includes(y) && x.startsWith(y));
    if (i >= 0) out[i] = x; else out.push(x);
  }
  return out;
}

/** base = ข้อความที่ทั้งสองเครื่องเคยเห็นตรงกัน · mine = ของเครื่องนี้ · theirs = ของอีกเครื่อง */
export function mergeText(base, mine, theirs) {
  if (mine === theirs || theirs === base) return mine;
  if (mine === base) return theirs;
  const [B, M, T] = [base, mine, theirs].map(x => String(x ?? '').split('\n'));
  const m = new Map(matchLines(B, M)), t = new Map(matchLines(B, T)), out = [];
  let b0 = 0, m0 = 0, t0 = 0;
  for (let i = 0; i <= B.length; i++) {
    const last = i === B.length;
    if (!last && !(m.has(i) && t.has(i))) continue;
    const mi = last ? M.length : m.get(i), ti = last ? T.length : t.get(i);
    out.push(...pick(B.slice(b0, i), M.slice(m0, mi), T.slice(t0, ti)));
    if (!last) out.push(B[i]);
    b0 = i + 1; m0 = mi + 1; t0 = ti + 1;
  }
  return out.join('\n');
}

/** รายการที่แต่ละแถวมีกุญแจของตัวเอง: แก้ชื่อแถว = กุญแจเดิมตามไป (สิ่งที่เลือกไว้กับแถวนั้นไม่หาย) · prev = [[กุญแจ, ชื่อ], …] → ชุดใหม่ตาม names */
export function followKeys(prev, names, make) {
  const keys = new Array(names.length).fill(null), left = new Set(prev.keys());
  for (const [i, j] of matchLines(prev.map(r => r[1]), names)) { keys[j] = prev[i][0]; left.delete(i); }
  const near = (a, b) => { let p = 0, s = 0; const n = Math.min(a.length, b.length); while (p < n && a[p] === b[p]) p++; while (s < n - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++; return p + s; };
  const pairs = [...left].flatMap(i => names.flatMap((t, j) => (keys[j] ? [] : [[near(prev[i][1], t), i, j]]))).sort((a, b) => b[0] - a[0] || Math.abs(a[1] - a[2]) - Math.abs(b[1] - b[2]));
  for (const [, i, j] of pairs) if (left.has(i) && !keys[j]) { keys[j] = prev[i][0]; left.delete(i); }
  return names.map((t, j) => [keys[j] || make(), t]);
}
