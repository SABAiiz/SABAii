// ข้อความแจ้งเตือนรายวิชา (0.16) + รายงาน (0.22 ปุ่มนาฬิกา) + รอบส่ง deliver() — ฟังก์ชันล้วน (เทสต์ใน Node: tests/push.test.mjs · ใช้ใน Edge Function index.ts)
// row = แถวจาก push_due(): { slot: id วิชา | '_none', subject: ชื่อวิชา | null, tasks: [{ title, type, time, days }] }
//   days = วันกำหนดส่ง − วันนี้ (ติดลบ = เลยกำหนด) · ไม่มีงาน = null (ไม่ส่ง)
import { plan, slotNow } from './plan.js';
const short = s => String(s || '').replace(/^ภาษา/, '');

/** "ส่งพรุ่งนี้" · "สอบอีก 3 วัน" · "เลยกำหนด 2 วัน" */
export function when(t) {
  const d = Number(t.days), exam = t.type === 'exam', ev = t.type === 'activity' || t.type === 'reminder'; // 0.72 กิจกรรม/เตือนอื่นๆ ไม่มีคำว่า "ส่ง"
  const verb = exam ? 'สอบ' : ev ? '' : 'ส่ง';
  const at = t.time && d >= 0 && d <= 1 ? ` ${String(t.time).slice(0, 5)}` : '';
  if (d < 0) return ev || exam ? `ผ่านไปแล้ว ${-d} วัน` : `เลยกำหนด ${-d} วัน`;
  if (d === 0) return `${verb}วันนี้${at}`;
  if (d === 1) return `${verb}พรุ่งนี้${at}`;
  return `${verb}อีก ${d} วัน`.trim();
}

// 0.22.9 การ์ดแจ้งเตือน = บรรทัดเดียว (เจ้าของ: "บรรทัดเยอะไป ไม่ควรเกิน 2" → แบบที่อยากได้: "Teacher karn ส่งวันนี้🔥")
//   หัว = ชื่องาน + กำหนด + อีโมจิความด่วน · ไม่มีเนื้อ · (บรรทัด "from SABAii.com" iOS ใส่เอง ตัดไม่ได้)
const MAX = 22; // ชื่องานยาว = ตัด ไม่ให้ดัน "ส่งวันนี้" ตกขอบ
const cut = s => { const a = [...String(s || '').trim()]; return a.length > MAX ? a.slice(0, MAX - 1).join('').trim() + '…' : a.join(''); };
const fire = d => d == null ? '⏰' : d <= 0 ? '🔥' : d === 1 ? '⏰' : '';
/** "Teacher karn ส่งวันนี้🔥" · "เรียงความ ส่งพรุ่งนี้ 08:30⏰" · ไม่มีกำหนด = "รายงาน ถึงเวลาแล้ว⏰" */
export function line(t) {
  const d = t.days == null ? null : Number(t.days);
  return `${cut(t.title)} ${d == null ? 'ถึงเวลาแล้ว' : when(t)}${fire(d)}`;
}

/** เตือนรายงาน (slot 't:<id>@<เวลา>' จากปุ่มนาฬิกาในหน้าโน้ตงาน) · แตะ = เปิดหน้าโน้ตของงานนั้น */
function composeTask(row) {
  const t = (row.tasks || [])[0];
  if (!t || !t.title) return null;
  return { title: line(t), body: '', tag: `sabaii-task-${t.id}`, url: `#/note/${t.id}` };
}

/* 0.32 แจ้งเตือนของห้อง (push_room_due): บรรทัดเดียว "ชื่อห้อง · เรื่อง" · แตะ = เปิดห้องนั้น
   rn: งาน/นัดใหม่ · ra: มีคนมอบงานให้ · rd: พรุ่งนี้ส่ง/นัด (19:00) */
const ROOM_MAX = 16;
/** "4/16" → "ห้อง 4/16" · ชื่ออื่นใช้ตามเดิม (ยาว = ตัด) */
export function roomName(s) {
  const n = String(s || '').trim(), a = [...n];
  const short = a.length > ROOM_MAX ? a.slice(0, ROOM_MAX - 1).join('').trim() + '…' : n;
  return /^[ม.\d/\s-]+$/.test(n) && /\d/.test(n) ? 'ห้อง ' + short : short || 'ห้อง';
}
const dayWord = d => d == null ? '' : d <= 0 ? 'วันนี้' : d === 1 ? 'พรุ่งนี้' : `อีก ${d} วัน`;
const at = t => t.time ? ' ' + String(t.time).slice(0, 5) : '';
function composeRoom(row) {
  if (String(row.slot).startsWith('rc:')) { const c = (row.tasks || [])[0]; return c && c.room ? composeChat(row, c, roomName(row.subject)) : null; }
  const list = (row.tasks || []).filter(t => t && t.title);
  if (!list.length) return null;
  const t = list[0], kind = String(row.slot).slice(0, 2), room = roomName(row.subject);
  const d = t.days == null ? null : Number(t.days);
  // 0.39 slot "rn:<ห้อง>@<เวลา>" = รวมทั้งห้อง → tag ต่อห้อง (เด้งใหม่ทับอันเก่า ไม่กองเต็มจอ)
  const base = { body: '', tag: `sabaii-room-${String(row.slot).split('@')[0]}`, url: `#/room/${t.room}` };
  if (kind === 'rn' && list.length > 1) {
    const ev = list.filter(x => x.kind === 'event').length, what = !ev ? 'งานใหม่' : ev === list.length ? 'นัดใหม่' : 'ของใหม่';
    return { ...base, title: `${room} · ${what} ${list.length} อย่าง` };
  }
  if (kind === 'rn') return { ...base, title: t.kind === 'event'
    ? `${room} · นัดใหม่ ${cut(t.title)}${d == null ? '' : ' ' + dayWord(d)}${at(t)}`
    : `${room} · งานใหม่ ${cut(t.title)}${d == null ? '' : ' ' + when({ days: d })}` };
  if (kind === 'ra') return { ...base, title: `${room} · ${t.by || 'เพื่อน'}ให้คุณทำ ${cut(t.title)}${d == null ? '' : ' ' + when({ days: d })}` };
  if (list.length > 1) return { ...base, title: `${room} · พรุ่งนี้มี ${list.length} อย่าง⏰` };
  return { ...base, title: `${room} · ${cut(t.title)} ${t.kind === 'event' ? 'นัด' : 'ส่ง'}พรุ่งนี้${at(t)}⏰` };
}

/* 0.39 แจ้งเตือนแชท (push_chat_due · slot rc:<ห้อง>@<เวลา>) — รวมเป็นอันเดียวต่อห้อง
   ไม่ใส่เนื้อข้อความ (คำหยาบ/ข้อความแกล้งไม่ขึ้นหน้าจอล็อก) บอกแค่ใครเรียก/กี่ข้อความ · แตะ = เปิดแชทช่องนั้น */
const NAME_MAX = 12;
const nameOf = s => { const a = [...String(s || 'เพื่อน').trim()]; return a.length > NAME_MAX ? a.slice(0, NAME_MAX - 1).join('') + '…' : a.join('') || 'เพื่อน'; };
const CHAN_MAX = 14;
const chanOf = s => { const a = [...String(s || '').trim()]; return '#' + (a.length > CHAN_MAX ? a.slice(0, CHAN_MAX - 1).join('') + '…' : a.join('')); };
function composeChat(row, t, room) {
  const n = Math.max(1, Number(t.n) || 1), by = nameOf(t.by);
  const where = t.card ? `งาน ${cut(t.card_title || '')}`.trim() : chanOf(t.chan_name);
  const url = t.card ? `#/room/${t.room}/talk/${t.card}` : `#/room/${t.room}/chat/${t.chan}`;
  const base = { body: '', tag: `sabaii-chat-${t.room}`, url };
  if (t.why === 'at') return { ...base, title: `${room} · ${by} เรียกคุณใน ${where}` };
  if (t.why === 're') return { ...base, title: `${room} · ${by} ตอบคุณใน ${where}` };
  if (t.why === 'ann') return { ...base, title: `${room} · 📢 ประกาศใหม่ใน ${where}` };
  if (n === 1) return { ...base, title: `${room} · ${by} ส่งข้อความใน ${where}` };
  return { ...base, title: Number(t.nchan) > 1 ? `${room} · ${n} ข้อความใหม่` : `${room} · ${n} ข้อความใหม่ใน ${where}`, url: Number(t.nchan) > 1 ? `#/room/${t.room}/chat` : url };
}

/** 0.99.66 ครูสั่งงานใหม่ใน Google Classroom (push_classroom_due · slot gn:@<เวลา>) — รวมเป็นอันเดียว · งานเดียว = เปิดงานนั้น */
function composeClassroom(row) {
  const list = (row.tasks || []).filter(t => t && t.title), t = list[0];
  if (!t) return null;
  const base = { body: '', tag: 'sabaii-classroom' };
  if (list.length > 1) return { ...base, title: `Classroom · งานใหม่ ${list.length} อย่าง`, url: '#/classroom' };
  return { ...base, title: `Classroom · งานใหม่ ${cut(t.title)}${t.days == null ? '' : ' ' + when(t)}`, url: `#/note/${t.id}` };
}

/* 0.99.73 เตือนอัตโนมัติ (push_auto_due · slot a:<วัน><m|e>) — ทั้งรอบเป็นเด้งเดียว บรรทัดเดียว
   งานเดียว "ใบงาน 7 ส่งพรุ่งนี้⏰" · หลายงานวันเดียวกัน "พรุ่งนี้ส่ง 3 งาน · คณิต อังกฤษ⏰" · งานไกลมีคำแนะนำจาก AI "สอบเคมี สอบอีก 3 วัน · ทวนบทที่ 1" */
const NAMES_MAX = 24;
function names(list) {
  const out = [];
  for (const t of list) {
    const n = t.subject ? short(t.subject) : cut(t.title);
    if (!out.includes(n) && [...out.concat(n).join(' ')].length <= NAMES_MAX) out.push(n);
  }
  return out.join(' ');
}
function composeAuto(row) {
  const list = (row.tasks || []).filter(t => t && t.title), t = list[0];
  if (!t) return null;
  const d = Number(t.days), same = list.filter(x => Number(x.days) === d), rest = list.length - same.length;
  const base = { body: '', tag: 'sabaii-auto', url: list.length === 1 ? `#/note/${t.id}` : '#/tasks' };
  const more = n => n ? ` +${n} งาน` : '';
  if (same.length === 1) return { ...base, title: line(t) + (list.length === 1 && t.step ? ` · ${t.step}` : more(rest)) };
  if (d > 1) return { ...base, title: line(t) + more(list.length - 1) };
  const hand = same.every(x => !['exam', 'activity', 'reminder'].includes(x.type)), who = names(same);
  const head = d < 0 ? `เลยกำหนด ${same.length} งาน` : `${d === 0 ? 'วันนี้' : 'พรุ่งนี้'}${hand ? `ส่ง ${same.length} งาน` : `มี ${same.length} อย่าง`}`;
  return { ...base, title: `${head}${who ? ` · ${who}` : ''}${fire(d)}${more(rest)}` };
}
/** ผู้ใช้หนึ่งคนจาก push_auto_due → แถวส่งของรอบที่ถึงเวลา (ยังไม่ถึง/ไม่มีงาน = null) · busy = รอบนี้มีแจ้งเตือนอื่นกำลังส่งให้คนนี้ */
export function autoRow(u, busy = false) {
  const p = plan({ now: u.now, tasks: u.tasks || [], rings: u.rings || [], done: u.done || [], ai: u.ai || {} });
  const s = slotNow(p.slots, { now: u.now, sent: u.sent || [], recent: busy ? 0 : u.recent ?? null });
  if (!s) return null;
  const by = new Map((u.tasks || []).map(t => [t.id, t]));
  return { user_id: u.user_id, slot: 'a:' + s.key, subject: null, local_date: s.key.slice(0, 10), subs: u.subs || [],
    tasks: s.items.map(i => { const t = by.get(i.id); return { id: i.id, title: t.title, type: t.type, time: t.time, subject: t.subject, days: i.days, step: i.step }; }) };
}
/** ทุกคนที่อยู่ในช่วงเตือน · rows = แถวอื่นที่กำลังจะส่งในรอบเดียวกัน (แชทไม่นับ) → ให้ของที่ตั้งเองกับของห้องเด้งก่อน อัตโนมัติรอรอบหน้า */
export function autoRows(users, rows = []) {
  const busy = new Set(rows.filter(r => !String(r.slot).startsWith('rc:')).map(r => r.user_id));
  return (users || []).flatMap(u => { try { return autoRow(u, busy.has(u.user_id)) || []; } catch (e) { console.error('auto', e?.message || e); return []; } });
}

/** เตือนรายวิชา: งานเดียว = แบบเดียวกับเตือนรายงาน · หลายงาน = "คณิต 3 งานรอทำ🔥" · แตะ = หน้าวิชา */
export function compose(row) {
  if (/^r[nadc]:/.test(String(row?.slot || ''))) return composeRoom(row);
  if (String(row?.slot || '').startsWith('a:')) return composeAuto(row);
  if (String(row?.slot || '').startsWith('gn:')) return composeClassroom(row);
  if (String(row?.slot || '').startsWith('t:')) return composeTask(row);
  const list = (row?.tasks || []).filter(t => t && t.title);
  if (!list.length) return null;
  const slot = row.slot && row.slot !== '_none' ? row.slot : 'none';
  const base = { body: '', tag: `sabaii-${slot}`, url: `#/subject/${slot}` };
  if (list.length === 1) return { ...base, title: line(list[0]) };
  const soon = Math.min(...list.map(t => t.days ?? 99));
  return { ...base, title: `${row.subject ? short(row.subject) : 'งานไม่มีวิชา'} ${list.length} งานรอทำ${fire(soon)}` };
}

/** ปุ่ม "ลองส่ง" (0.22.9): ส่งหน้าตาจริง = งานที่ด่วนที่สุดของผู้ใช้ ("Teacher karn ส่งวันนี้🔥") · ไม่มีงาน = TEST_MESSAGE
 *  items = แถว items(kind='task') { id, data } · today = 'YYYY-MM-DD' ตามเวลาท้องถิ่นของผู้ใช้ */
export function testMessage(items, today) {
  const day = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null; };
  const t0 = day(today), rank = t => t.days >= 0 ? t.days : 100 - t.days;
  const list = (items || []).map(r => ({ id: r.id, ...(r.data || {}) }))
    .filter(t => t.title && !t.deleted_at && t.status !== 'done' && day(t.due_date) != null)
    .map(t => ({ id: t.id, title: t.title, type: t.type, time: t.due_time, status: t.status, days: day(t.due_date) - t0 }))
    .filter(t => t.days >= -14)
    // ใกล้สุดที่ยังไม่เลย (วันนี้ก่อน) → ไม่มีค่อยเอางานค้างล่าสุด
    .sort((a, b) => rank(a) - rank(b) || String(a.time || '99').localeCompare(String(b.time || '99')));
  const t = list[0];
  if (!t) return TEST_MESSAGE;
  return { title: line(t), body: '', tag: 'sabaii-test', url: `#/note/${t.id}` };
}

export const TEST_MESSAGE = { title: 'แจ้งเตือนของ SABAii พร้อมแล้ว✅', body: '', tag: 'sabaii-test', url: '#/me' };

// 0.53.64 ส่งได้เฉพาะบริการ push จริงของเบราว์เซอร์ — endpoint มาจากผู้ใช้ ห้ามให้เซิร์ฟเวอร์ยิงไปเว็บอื่น
//   (รายชื่อเดียวกับ private.push_endpoint_ok ใน supabase/migrations/20261211_0026_security_hardening.sql (+ fcm: ใน 0029_push_fcm))
const PUSH_HOST = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function pushHostOk(endpoint) {
  try {
    const u = new URL(String(endpoint ?? ''));
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && PUSH_HOST.test(u.hostname) && String(endpoint).length <= 1000;
  } catch { return false; }
}

/** รอบส่ง (Edge Function index.ts ใช้ · เทสต์ใน Node ได้) — เครื่องเดียวช้า/ค้างต้องไม่ถ่วงคนอื่น
 *  due = แถวจาก push_due/push_room_due/push_chat_due · send(sub, msg) → 'sent' | 'gone' | 'error …' (ต้องมี timeout ของตัวเอง)
 *  mark(rows) / drop(endpoints) = บันทึก "ส่งแล้ว" / ลบเครื่องที่เลิกรับ — ทำเป็นชุดระหว่างทาง (ทุก batch แถว) ไม่รอจบรอบ
 *  concurrency = ส่งพร้อมกันกี่แถว · deadline = เวลา (ms) ที่เลิกเริ่มแถวใหม่ (ที่เหลือรอบหน้าค่อยส่ง ยังไม่ถูกจด)
 *  ส่งถึงสักเครื่อง หรือไม่เหลือเครื่องที่ใช้ได้ = จด · ล้มชั่วคราวทุกเครื่อง = ไม่จด รอบหน้าลองใหม่ */
/** @param {any[]} due
 *  @param {{ send: (sub: any, msg: any) => Promise<string> | string, mark: (rows: any[]) => Promise<unknown>, drop: (endpoints: string[]) => Promise<unknown>,
 *            compose?: (row: any) => any, concurrency?: number, batch?: number, maxSubs?: number, deadline?: number, now?: () => number }} opts */
export async function deliver(due, { send, mark, drop, compose: make = compose, concurrency = 8, batch = 25, maxSubs = 10, deadline = Infinity, now = () => Date.now() }) {
  const rows = Array.isArray(due) ? due : [];
  const out = { checked: rows.length, sent: 0, gone: 0, skipped: 0, errors: [] };
  let marks = [], gone = [], chain = Promise.resolve(), next = 0;
  const flush = (force = false) => {
    if (!force && marks.length < batch && gone.length < batch) return chain;
    const m = marks, g = gone; marks = []; gone = [];
    // อันหนึ่งล้มต้องไม่ทำให้อีกอันไม่ได้ทำ · ทำต่อกันทีละชุด (ไม่ยิงพร้อมกันหลายชุด)
    chain = chain.then(() => Promise.allSettled([m.length ? mark(m) : null, g.length ? drop(g) : null]))
      .then(rs => rs.forEach(r => { if (r.status === 'rejected') out.errors.push(String(r.reason?.message || r.reason)); }));
    return chain;
  };
  const one = async d => {
    const row = { user_id: d.user_id, slot: d.slot, local_date: d.local_date };
    let msg = null;
    try { msg = make(d); } catch (e) { out.errors.push(`compose ${d.slot}: ${e?.message || e}`); return; }
    if (!msg) { marks.push(row); return; } // ไม่มีอะไรต้องเตือน = ไม่รบกวน แต่นับว่าเช็กแล้ว
    const subs = (d.subs || []).slice(0, maxSubs);
    const res = await Promise.all(subs.map(s => Promise.resolve().then(() => send(s, msg)).catch(e => `error ${e?.message || e}`)));
    let ok = 0;
    res.forEach((r, i) => { if (r === 'sent') ok++; else if (r === 'gone') { gone.push(subs[i].endpoint); out.gone++; } else out.errors.push(String(r)); });
    out.sent += ok;
    if (ok || res.every(r => r === 'gone')) marks.push(row);
  };
  const worker = async () => {
    while (next < rows.length) {
      if (now() >= deadline) { out.skipped += rows.length - next; next = rows.length; break; }
      await one(rows[next++]);
      await flush();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, rows.length)) }, worker));
  await flush(true);
  return out;
}

/** รอไม่เกิน ms แล้วตัดเป็น error (กันเครื่อง/บริการ push ที่ไม่ตอบ ค้างทั้งรอบ) */
export function withTimeout(p, ms, label = 'timeout') {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(label)), ms); })]).finally(() => clearTimeout(t));
}
