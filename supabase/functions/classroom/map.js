// Google Classroom → งานของ SABAii (ฟังก์ชันล้วน · เทสต์ใน Node: tests/classroom.test.mjs)
//   id ของงาน = รหัสวิชา + รหัสงานใน Classroom → ดึงซ้ำกี่รอบก็ได้งานเดิม · ผู้ใช้ลบแล้วไม่กลับมาอีก
//   task.gc = { url, course, t, d, h, x, files, done } = สิ่งที่ครูตั้งไว้รอบก่อน → รู้ว่าครูแก้อะไร และไม่ทับสิ่งที่นักเรียนแก้เอง
//   gc.all = ครูสั่งทั้งห้อง (ไม่ใช่เฉพาะบางคน) → ขึ้นห้องที่ผูกไว้ได้ (0039_room_classroom)
//   gc.ok = นักเรียนดูแล้ว (แอปเป็นคนใส่) · gc.was = วันส่งเดิมก่อนครูเลื่อน
const DAY = 864e5, TZ = 7 * 36e5; // เวลาไทย (ไม่มีเวลาออมแสง)
const pad = n => String(n).padStart(2, '0');
const clip = (s, n) => { const a = [...String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim()]; return a.length > n ? a.slice(0, n - 1).join('').trim() + '…' : a.join(''); };
const URL_OK = /^https:\/\/classroom\.google\.com\/[\w./?=&%-]{1,300}$/;

/** กำหนดส่งของ Classroom เป็น UTC → วัน/เวลาไทย · 23:59 = "ภายในวันนั้น" (ค่าเริ่มของ Classroom) → ไม่ใส่เวลา */
export function dueOf(w) {
  const d = w?.dueDate;
  if (!d?.year || !d?.month || !d?.day) return { date: null, time: null, at: null };
  if (!w.dueTime) { const date = `${d.year}-${pad(d.month)}-${pad(d.day)}`; return { date, time: null, at: Date.parse(date + 'T23:59:00+07:00') }; }
  const at = Date.UTC(d.year, d.month - 1, d.day, w.dueTime.hours || 0, w.dueTime.minutes || 0), l = new Date(at + TZ);
  const time = `${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}`;
  return { date: `${l.getUTCFullYear()}-${pad(l.getUTCMonth() + 1)}-${pad(l.getUTCDate())}`, time: time === '23:59' ? null : time, at };
}

/** รายละเอียด = คำสั่งของครู */
export const detailOf = w => clip(w?.description, 2000);
/** ไฟล์แนบ [{ n: ชื่อ, u: ลิงก์, k: 'file' | 'link' | 'video' }] · เก็บแค่ชื่อกับลิงก์ ไม่เก็บตัวไฟล์ */
export function filesOf(w) {
  return (w?.materials || []).map(m => {
    const [f, u, k] = m.driveFile ? [m.driveFile.driveFile, m.driveFile.driveFile?.alternateLink, 'file'] : m.youtubeVideo ? [m.youtubeVideo, m.youtubeVideo.alternateLink, 'video'] : m.form ? [m.form, m.form.formUrl, 'link'] : [m.link, m.link?.url, 'link'];
    const url = /^https:\/\/[^\s"'<>]{4,600}$/.test(u || '') ? u : '';
    return { n: clip(f?.title || url.replace(/^https:\/\/(www\.)?/, ''), 80), u: url, k };
  }).filter(f => f.n).slice(0, 10);
}

/** งานใหม่ที่ควรดึงเข้ามา: ยังไม่ถึงกำหนด หรือเลยมาไม่เกิน 7 วัน · ไม่มีกำหนด = ครูโพสต์ภายใน 14 วัน (ไม่ลากงานเทอมก่อนมาทั้งหมด) */
export function wanted(w, now) {
  if (!w?.id || !String(w.title || '').trim() || (w.state && w.state !== 'PUBLISHED')) return false;
  const { at } = dueOf(w);
  return at != null ? at > now - 7 * DAY : Date.parse(w.creationTime || w.updateTime || '') > now - 14 * DAY;
}

const key = s => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** "ค31101 คณิตศาสตร์ ม.4/2" → "คณิตศาสตร์" */
export function courseName(name) {
  const raw = clip(name, 200);
  const s = raw.replace(/(^|[\s([])[ก-ฮA-Za-z]{1,3}\s?\d{4,6}(?=$|[\s\])]|[ก-๙])/gu, '$1 ').replace(/(ชั้น)?\s*(มัธยมศึกษาปีที่|ม\.?)\s*[1-6](\s*[/.]\s*\d{1,2}([-–,]\d{1,2})*)?/gu, ' ')
    .replace(/[([{]\s*[)\]}]/g, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s\-–_/:·|,]+|[\s\-–_/:·|,]+$/g, '');
  return clip(s || raw, 40);
}
/** วิชาของนักเรียนที่ตรงกับชื่อห้องเรียน: ชื่อเต็มอยู่ในชื่อห้อง หรือชื่อย่อขึ้นต้นคำ · ยาวสุดชนะ · ไม่แน่ใจ = null */
export function subjectFor(course, subjects) {
  const full = key(course), name = key(courseName(course));
  let best = null, size = 0;
  for (const s of subjects) {
    if (s.hidden) continue;
    const own = key(s.name);
    if (own.length > 1 && full.includes(own) && own.length + 100 > size) { best = s; size = own.length + 100; }
    for (const a of (Array.isArray(s.aliases) ? s.aliases : []).map(key)) if (a.length > 1 && name.startsWith(a) && a.length > size) { best = s; size = a.length; }
  }
  return best;
}

/** เตือนอัตโนมัติ (แบบเดียวกับ remindBefore ใน src/domain/tasks.js ตามเวลาไทย): หนึ่งทุ่มวันก่อนส่ง · ไม่ทัน = 7 โมงเช้าวันส่ง */
export function remindAt(date, now) {
  if (!date) return null;
  const day = Date.parse(date + 'T00:00:00+07:00'), at = [day - 5 * 36e5, day + 7 * 36e5].find(t => t > now);
  return at ? new Date(at).toISOString() : null;
}

const COLORS = ['#1769D2', '#E45465', '#16B76A', '#F4A340', '#8B5CF6', '#0EA5B7', '#D9468F', '#64748B'];
/** สั่งทั้งห้องเท่านั้น · ไม่รู้ = ไม่ใช่ (งานที่สั่งเฉพาะคนห้ามขึ้นห้อง) */
const forAll = w => w?.assigneeMode === 'ALL_STUDENTS' || (w?.assigneeMode == null && !w?.individualStudentsOptions);
export const taskId = (c, w) => `t_gc${c}_${w}`;
const isDone = s => s?.state === 'TURNED_IN' || s?.state === 'RETURNED';

/** เทียบของใน Classroom กับของในบัญชี → แถวที่ต้องเขียน [{ kind, id, seq, data }] · seq = รุ่นที่อ่านมา (null = แถวใหม่)
 *  rooms = [{ course, works, subs: Map(courseWorkId → submission) | null }] · rows = แถว items ที่มีอยู่ (งานจาก Classroom + วิชาทั้งหมด) */
export function plan({ rooms, rows, now, remind = false }) {
  const iso = new Date(now).toISOString(), out = [];
  const tasks = new Map(rows.filter(r => r.kind === 'task').map(r => [r.id, r]));
  const subjRows = new Map(rows.filter(r => r.kind === 'subject').map(r => [r.id, r]));
  const subjects = [...subjRows.values()].filter(r => !r.deleted && r.data).map(r => ({ ...r.data, id: r.id }));
  const subjectOf = course => {
    const hit = subjectFor(course.name, subjects);
    if (hit) return hit.id;
    const id = 's_gc' + course.id, old = subjRows.get(id);
    if (old) return old.deleted || !old.data ? null : id; // เคยลบวิชานี้ทิ้ง = ไม่สร้างกลับ
    const data = { id, name: courseName(course.name) || 'Classroom', aliases: [], color: COLORS[subjects.length % COLORS.length], order: subjects.length, hidden: false, created_at: iso };
    subjects.push(data); subjRows.set(id, { data });
    out.push({ kind: 'subject', id, seq: null, data });
    return id;
  };
  for (const { course, works, subs } of rooms) for (const w of works) {
    const id = taskId(course.id, w.id), old = tasks.get(id), sub = subs?.get(w.id), turned = isDone(sub);
    const due = dueOf(w), title = clip(w.title, 200), detail = detailOf(w), files = filesOf(w);
    if (!old) {
      if (turned || !subs || !wanted(w, now)) continue; // subs = null: รู้ไม่ครบว่าส่งแล้วหรือยัง → รอบหน้า
      const at = remind ? remindAt(due.date, now) : null;
      out.push({ kind: 'task', id, seq: null, data: {
        id, title, subject_id: subjectOf(course), description: detail, type: 'homework', due_date: due.date, due_time: due.time, end_time: null, place: '',
        status: 'todo', est_min: null, source: 'classroom', created_at: iso, updated_at: iso, completed_at: null, deleted_at: null, ...(at ? { remind_at: at, remind_auto: true } : {}),
        gc: { url: URL_OK.test(w.alternateLink || '') ? w.alternateLink : '', course: clip(course.name, 80), t: title, d: due.date, h: due.time, x: detail, files, all: forAll(w), done: false },
      } });
      continue;
    }
    const cur = old.data, gc = cur?.gc;
    if (old.deleted || !gc || cur.deleted_at || (w.state && w.state !== 'PUBLISHED')) continue;
    const patch = {}, snap = { ...gc, t: title, d: due.date, h: due.time, x: detail, files, all: forAll(w) };
    // ครูแก้ → แก้ตาม เฉพาะช่องที่นักเรียนยังไม่ได้แก้เอง
    if (title !== gc.t && cur.title === gc.t) patch.title = title;
    if (detail !== gc.x && (cur.description || '') === gc.x) patch.description = detail;
    if ((due.date !== gc.d || due.time !== gc.h) && cur.due_date === gc.d && (cur.due_time || null) === gc.h) {
      patch.due_date = due.date; patch.due_time = due.time;
      if (due.date !== gc.d) { snap.ok = false; snap.was = gc.d; } // วันส่งเปลี่ยน = กลับไปรอให้นักเรียนดูอีกรอบ (หน้า Classroom)
      if (cur.remind_auto) patch.remind_at = remindAt(due.date, now);
    }
    // กดส่งใน Classroom = เสร็จ · ยกเลิกการส่ง = กลับมาทำต่อ (เฉพาะตอนที่เปลี่ยน ไม่ฝืนสิ่งที่นักเรียนติ๊กเอง)
    if (turned && !gc.done) { snap.done = true; if (cur.status !== 'done') { patch.status = 'done'; patch.completed_at = sub.updateTime || iso; } }
    else if (sub?.state === 'RECLAIMED_BY_STUDENT' && gc.done) { snap.done = false; if (cur.status === 'done') { patch.status = 'todo'; patch.completed_at = null; } }
    const same = ['t', 'd', 'h', 'x', 'all', 'done'].every(k => (snap[k] ?? null) === (gc[k] ?? null)) && JSON.stringify(files) === JSON.stringify((gc.files || []).map(({ n, u, k }) => ({ n, u, k }))); // jsonb สลับลำดับช่องได้
    if (!same) out.push({ kind: 'task', id, seq: old.seq, data: { ...cur, ...patch, gc: snap, updated_at: iso } });
  }
  return out;
}

/** ห้องเรียนนี้ต้องถามสถานะการส่งไหม (ไม่มีงานใหม่และไม่มีงานที่ดึงไว้ = ข้าม ประหยัดคำขอ) */
export const needSubs = (course, works, rows, now) => {
  const have = new Map(rows.filter(r => r.kind === 'task').map(r => [r.id, r]));
  return works.some(w => { const r = have.get(taskId(course.id, w.id)); return r ? !r.deleted && !r.data?.deleted_at : wanted(w, now); });
};
