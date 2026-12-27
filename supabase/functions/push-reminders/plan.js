// 0.99.72 เตือนอัตโนมัติ: เลือกเวลาให้เอง + หลบเวลาที่ผู้ใช้ตั้งเอง — ฟังก์ชันล้วน ไม่ import อะไร
//   แอปใช้ไฟล์นี้โชว์ว่าจะเตือนเมื่อไหร่ · เซิร์ฟเวอร์ใช้ตัวเดียวกันตอนส่งจริง
//   (supabase/functions/push-reminders/plan.js = สำเนาตรงตัว · tests/remind-plan.test.mjs ฟ้องถ้าไม่ตรง)
//   เวลาทั้งไฟล์ = เวลาท้องถิ่นของเครื่อง 'YYYY-MM-DDTHH:MM' (ไม่มีเขตเวลา)
//
// กติกา
//   1) เวลาที่ผู้ใช้ตั้งเองมาก่อนเสมอ ไม่เลื่อน ไม่ปิด · อัตโนมัติเป็นฝ่ายหลบ
//   2) วันละไม่เกิน 2 ครั้ง: ก่อนออกจากบ้าน (m) กับตอนเย็น (e) · หลายงานรวมเป็นเด้งเดียว · ไม่เตือนในเวลาเรียนและหลัง 3 ทุ่ม
//   3) ตอนเย็น = เวลาที่คนนี้ทำงานจริง (ดูจากที่กดเสร็จและที่ตั้งเอง) · ยังไม่รู้จักกัน = 19:00 · คืนที่งานเยอะ = เตือนเร็วขึ้น ให้ทำทัน
//   4) คืนก่อนส่งเตือนทุกงาน · สอบและงานใหญ่เตือนล่วงหน้าเพิ่ม (AI บอกว่ากี่วัน ไม่มี AI = ตามประเภท) · เลยกำหนดเตือนครั้งเดียว
const DAY = 1440, H = 60;
export const EVE = 19 * H, EVE_MIN = 17 * H, EVE_MAX = 20 * H + 30;
export const GAP = 45;       // ห่างจากเวลาที่ตั้งเองอย่างน้อยกี่นาที
const NEAR = 4 * H;          // ตั้งเองก่อนรอบอัตโนมัติไม่เกินเท่านี้ (หรือหลังจากนั้นในวันเดียวกัน) = เรื่องเดียวกัน ไม่เตือนซ้ำ
const PUSH_GAP = 30;         // เพิ่งมีแจ้งเตือนอื่นเด้ง = รอก่อน
const BUSY = 120;            // คืนที่มีงานต้องทำเกินนี้ (นาที) ไม่เอางานไกลมาเพิ่ม
const NEED = { homework: 30, exam: 60, project: 60, activity: 0, reminder: 0 };
const EARLY = { exam: [3], project: [5, 2] };

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
/** 'YYYY-MM-DD' หรือ 'YYYY-MM-DDTHH:MM' → นาทีนับต่อเนื่อง (ค่าแปลก = null) */
export function toMin(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(s ?? ''));
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 6e4 + (+m[4] || 0) * H + (+m[5] || 0) : null;
}
const iso = min => new Date(min * 6e4).toISOString();
const dayOf = min => Math.floor(min / DAY) * DAY;
const weekend = day => [0, 6].includes(new Date(day * 6e4).getUTCDay());
const hm = s => { const m = /^(\d{2}):(\d{2})/.exec(String(s ?? '')); return m ? +m[1] * H + +m[2] : null; };

/** ลายเซ็นของงาน: ชื่อ/ประเภท/วันส่งเปลี่ยน = คำแนะนำเดิมของ AI ใช้ไม่ได้แล้ว */
export function hintKey(t) {
  let n = 5381;
  for (const c of [t.type || 'homework', t.due || '', String(t.time || '').slice(0, 5), t.title || ''].join('|')) n = (n * 33 ^ c.codePointAt(0)) >>> 0;
  return n.toString(36);
}
/** คำตอบของ AI → ค่าที่ใช้ได้จริง (AI แค่เสนอ · ช่วงที่ยอมรับอยู่ตรงนี้) */
export function cleanHint(x) {
  if (!x || typeof x !== 'object') return null;
  const lead = [...new Set((Array.isArray(x.lead) ? x.lead : []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 14))].sort((a, b) => b - a).slice(0, 3);
  const min = Number(x.min);
  return { min: Number.isFinite(min) && min > 0 ? clamp(Math.round(min), 5, 600) : null, lead, morning: x.morning === true,
    step: [...String(x.step ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim()].slice(0, 24).join('').trim() };
}
const hintOf = (t, ai) => { const x = ai?.[t.id]; return x && !x.skip && x.k === hintKey(t) ? cleanHint(x) : null; };

/** เวลาเตือนตอนเย็นของคนนี้: กดเสร็จบ่อยตอนไหน = เตือนก่อนนั้น 45 นาที · เวลาที่ตั้งเอง = ตรงตามนั้นและนับสองเท่า · ข้อมูลน้อย = 19:00 */
export function eveTime({ done = [], rings = [] } = {}) {
  const pts = [];
  let last = -Infinity;
  for (const d of done.map(toMin).filter(n => n != null).sort((a, b) => a - b)) {
    if (d - last < 15) continue; // ติ๊กรวดเดียวหลายงาน = ครั้งเดียว
    last = d;
    const m = d - dayOf(d);
    if (m >= 15.5 * H && m <= 23 * H) pts.push([m - 45, 1]);
  }
  for (const r of rings) { const a = toMin(r.at), m = a == null ? -1 : a - dayOf(a); if (m >= 16 * H && m <= 22 * H) pts.push([m, 2]); }
  const all = pts.reduce((n, p) => n + p[1], 0);
  if (all < 5) return EVE;
  pts.sort((a, b) => a[0] - b[0]);
  let n = 0; const mid = pts.find(p => (n += p[1]) >= all / 2)[0];
  return clamp(Math.round(mid / 5) * 5, EVE_MIN, EVE_MAX);
}

const need = (t, hint) => clamp(Number(t.est) || hint?.min || (NEED[t.type] ?? 30), 0, 600);
/** เตือนล่วงหน้ากี่วัน (ไม่รวมคืนก่อนส่ง ซึ่งเตือนเสมอ) · ไม่เกิน 2 ครั้งต่องาน */
function earlyOf(t, hint) {
  let out = hint ? hint.lead.filter(n => n >= 2) : [...(EARLY[t.type] || [])];
  if (!hint && !out.length && Number(t.est) >= 60) out = [Number(t.est) >= 120 ? 3 : 2];
  if (t.type === 'exam' && !out.length) out = [2]; // สอบต้องมีเวลาอ่านเสมอ
  return out.length > 2 ? [out[0], out[out.length - 1]] : out;
}

/**
 * แผนเตือนทั้งหมดตั้งแต่วันนี้
 *  tasks = งานที่ยังไม่เสร็จ [{ id, title, type, due: 'YYYY-MM-DD', time: 'HH:MM' | null, est, created, manual: เวลาที่ตั้งเอง | null, off }]
 *  rings = เวลาที่ตั้งเองทุกงาน [{ at, open }] · done = เวลาที่กดเสร็จ · ai = { [id]: { k, min, lead, morning, step } }
 *  → { eve, slots: [{ key, at, moved, items: [{ id, days, why, step }] }], muted: [{ id, day, part }] }
 */
export function plan({ now, tasks = [], rings = [], done = [], ai = {} }) {
  const at0 = toMin(now), today = dayOf(at0), base = eveTime({ done, rings: rings.filter(r => toMin(r.at) <= at0) }); // เรียนรู้จากที่เกิดขึ้นแล้วเท่านั้น
  const live = tasks.map(t => ({ ...t, d: toMin(t.due) })).filter(t => t.d != null).map(t => ({ ...t, hint: hintOf(t, ai) }));
  const load = new Map(); // วัน → นาทีที่ต้องทำของงานที่ส่งวันรุ่งขึ้น
  for (const t of live) load.set(t.d - DAY, (load.get(t.d - DAY) || 0) + need(t, t.hint));
  const eveOf = day => Math.floor(clamp(Math.min(base, 21.5 * H - (load.get(day) || 0)), EVE_MIN, EVE_MAX) / 5) * 5;
  const mornOf = day => weekend(day) ? 9 * H : 6.5 * H;
  const slots = new Map(), muted = [];

  for (const t of live) {
    if (t.off) continue;
    const made = toMin(t.created) ?? -Infinity, time = hm(t.time), picks = [];
    const last = t.d - DAY, missed = made > last + eveOf(last);
    // ล่วงหน้า: วันที่จดไม่เตือน (เพิ่งรู้) · คืนที่งานเยอะอยู่แล้ว = ขยับไปคืนข้าง ๆ
    const used = new Set();
    for (const n of earlyOf(t, t.hint)) {
      const ok = [n, n + 1, n - 1].filter(x => x >= 2 && !used.has(x) && t.d - x * DAY > dayOf(made));
      const x = ok.find(x => (load.get(t.d - x * DAY) || 0) < BUSY) ?? ok[0];
      if (x) { used.add(x); picks.push({ day: t.d - x * DAY, part: 'e', days: x, why: 'early' }); }
    }
    if (!missed) picks.push({ day: last, part: 'e', days: 1, why: 'eve' });
    // เช้าวันส่ง: ของที่ต้องหยิบไป หรือเพิ่งจดหลังรอบเย็น
    const morn = t.d + mornOf(t.d);
    if ((missed || t.type === 'reminder' || t.hint?.morning) && made < morn && (time == null || t.d + time > morn + 30)) picks.push({ day: t.d, part: 'm', days: 0, why: 'morning' });
    // กำหนดตอนค่ำ (ส่งออนไลน์ 21:00 / นัด 20:00): เย็นวันนั้นอีกครั้ง
    if (time != null && time >= eveOf(t.d) + 60 && made < t.d + eveOf(t.d)) picks.push({ day: t.d, part: 'e', days: 0, why: 'today' });
    if (!t.type || t.type === 'homework' || t.type === 'project') picks.push({ day: t.d + DAY, part: 'e', days: -1, why: 'late' });

    const mine = toMin(t.manual), md = mine == null ? null : dayOf(mine);
    const counts = md != null && md >= today && mine <= t.d + (time ?? DAY - 1); // ตั้งไว้หลังกำหนดส่ง = ไม่ใช่ตัวแทนของการเตือนก่อนส่ง
    for (const p of picks) {
      if (p.day < today) continue;
      // ตั้งเองไว้แล้ว: เหลือแค่คืนก่อนส่งไว้กันพลาด · วันเดียวกันและใกล้กัน = เงียบ (ตั้งเองตอนเช้า เย็นยังเตือนได้)
      const near = p.day === md && mine >= p.day + (p.part === 'e' ? eveOf(p.day) : mornOf(p.day)) - NEAR;
      if (near || (counts && p.days >= 2)) { muted.push({ id: t.id, day: iso(p.day).slice(0, 10), part: p.part }); continue; }
      const key = iso(p.day).slice(0, 10) + p.part;
      if (!slots.has(key)) slots.set(key, { key, day: p.day, part: p.part, items: [] });
      slots.get(key).items.push({ id: t.id, days: p.days, why: p.why, step: p.why === 'early' ? t.hint?.step || '' : '', ai: !!t.hint });
    }
  }

  const busy = rings.filter(r => r.open !== false || toMin(r.at) <= at0).map(r => toMin(r.at)).filter(n => n != null);
  const out = [...slots.values()].map(s => {
    const want = s.day + (s.part === 'e' ? eveOf(s.day) : mornOf(s.day));
    const [lo, hi] = s.part === 'e' ? [EVE_MIN, 21 * H] : weekend(s.day) ? [8.5 * H, 10.5 * H] : [6 * H, 7.25 * H];
    const at = dodge(want, busy, s.day + lo, s.day + hi);
    s.items.sort((a, b) => rank(a) - rank(b));
    return { key: s.key, at: iso(at).slice(0, 16), moved: at !== want, items: s.items };
  }).sort((a, b) => a.at.localeCompare(b.at));
  return { eve: base, slots: out, muted };
}
/** วันนี้ → พรุ่งนี้ → ค้างส่ง → งานไกล */
const rank = i => i.days >= 0 && i.days <= 1 ? i.days : i.days < 0 ? 2 : 10 + i.days;
/** ชนกับเวลาที่ตั้งเอง = เลื่อนไปหลังก่อน ไม่มีที่ = มาก่อน · ไม่มีที่ว่างเลย = เวลาเดิม */
function dodge(want, busy, lo, hi) {
  const free = x => busy.every(b => Math.abs(b - x) >= GAP);
  for (let x = want; x <= hi; x += 5) if (free(x)) return x;
  for (let x = want - 5; x >= lo; x -= 5) if (free(x)) return x;
  return want;
}

/** ถึงเวลาส่งรอบไหนแล้วบ้าง (เซิร์ฟเวอร์เรียกทุก 5 นาที) · sent = รอบที่ส่งแล้ว · recent = แจ้งเตือนอื่นเพิ่งเด้งไปกี่นาที (null = ไม่มี) */
export function slotNow(slots, { now, sent = [], recent = null }) {
  const n = toMin(now), today = String(now).slice(0, 10);
  for (const s of slots) {
    const late = n - toMin(s.at), eve = s.key.endsWith('e');
    if (!s.key.startsWith(today) || late < 0 || sent.includes(s.key)) continue;
    if (late > (eve ? 180 : 120) || (eve && n - dayOf(n) >= 22 * H)) continue; // พลาดรอบไปนาน = ไม่เด้งย้อนหลังตอนดึก
    if (recent != null && recent < PUSH_GAP && late < 90) continue;
    return s;
  }
  return null;
}

/** รอบต่อ ๆ ไปของงานนี้ */
export const timesOf = (p, id, now) => p.slots.filter(s => s.at > now).flatMap(s => s.items.filter(i => i.id === id).map(i => ({ ...i, at: s.at, moved: s.moved })));
