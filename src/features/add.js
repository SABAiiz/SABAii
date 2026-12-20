// เพิ่มงาน 4 แบบ (พิมพ์ · พูด · แนบรูป · ถ่ายรูป) → หน้าตรวจสอบ → บันทึก
// + เพิ่มโน้ตให้งาน · แก้ไขงาน · ดูรูปเต็มจอ
// กฎ: ไม่เดาเวลาเมื่อผู้ใช้ไม่ได้บอก (สเปก 3.1) · กดบันทึกซ้ำต้องไม่ได้งานซ้ำ · ข้อความที่พิมพ์ค้างต้องถามก่อนทิ้ง (สเปก 3)
import { h, ic, toast, saveError, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, busy, counter, inlineCheck, floatLabel, leave, popMenu } from '../ui/kit.js';
import { draftsFromText } from '../domain/parse.js';
import { TYPES, newId } from '../domain/tasks.js';
import { pickImage, prepareImage } from './images.js';
import { openNoteEditor, noteLines, leadLines, toggleLine } from './noteedit.js';
import { app, S, subj, task, today, dueInfo, fullTitle, notesOf, urlOf, visibleSubjects } from './shared.js';
import { badge } from '../ui/kit.js';
import { addDaysYMD, fromYMD, relDay, DOW_SHORT, MONTH_SHORT } from '../domain/dates.js';
import { targetRow, sendToRoom, shareExisting } from './share.js';
import { aiReady, aiDrafts } from './ai.js';
import { timeField, pickDate } from './pickers.js';

const typeOptions = sel => Object.entries(TYPES).map(([k, v]) => h('option', { value: k, selected: k === sel }, v));

async function getImage(camera) {
  const f = camera ? await (await import('./camera.js')).liveCamera() : await pickImage(); // 0.57.21 ถ่ายรูป = กล้องในแอปเสมอ
  if (!f) return null;
  try { return await prepareImage(f, { withThumbnail: true }); } catch (e) { toast(e.message); return null; }
}

/* ---------- ชิปเลือกเร็ว (แทนช่องกรอก) ---------- */
const nameShort = s => s.name.replace(/^ภาษา/, '');
/** 0.53.72 ชิปที่เพิ่งแตะ "เด้ง" (เจ้าของ: "ทำอนิเมชั่น") · ผู้เรียกวาดชิปใหม่ทั้งแถวทุกครั้ง → จำว่าแตะอันไหนไว้ แล้วใส่คลาสตอนวาดใหม่ */
let lastTap = { key: '', at: 0 };
const tapped = (key, fn) => () => { lastTap = { key, at: Date.now() }; fn(); };
const popIf = key => (lastTap.key === key && Date.now() - lastTap.at < 600 ? '.pop' : '');
/** ชื่อสองอันเป็นงานเดียวกันที่กำลังแก้อยู่แค่ไหน (0–1): ส่วนหัวกับส่วนท้ายที่ตรงกัน เทียบกับชื่อที่ยาวกว่า · อันหนึ่งอยู่ในอีกอันทั้งก้อน = ใช่ */
export function alike(a, b) {
  if (!a || !b) return 0;
  const n = Math.min(a.length, b.length); let p = 0, s = 0;
  while (p < n && a[p] === b[p]) p++;
  while (s < n - p && a.at(-1 - s) === b.at(-1 - s)) s++;
  return Math.max((p + s) / Math.max(a.length, b.length), a.includes(b) || b.includes(a) ? .5 + n / Math.max(a.length, b.length) / 2 : 0);
}
/** วิชาใหม่ที่เพิ่งพิมพ์กำลังถูกสร้าง · บันทึกต้องรอก่อน (0.73.0 เดิมพิมพ์ชื่อวิชาแล้วกดบันทึกเลย = งานไม่มีวิชา) */
let subjJob = Promise.resolve();
export const subjSettled = () => subjJob;
/** ชิปวิชา: แตะเลือก · แตะซ้ำ = ไม่ระบุ · ท้ายแถว "+ วิชา" พิมพ์ชื่อวิชาใหม่ได้ทันที (เลือกให้เลย) */
export function subjChips(sel, onPick) {
  const row = h('div.qchips', { role: 'group', 'aria-label': 'วิชา' }, visibleSubjects().map(s =>
    h('button.qchip' + popIf('s:' + s.id), { type: 'button', 'aria-pressed': String(s.id === sel), style: { '--c': s.color }, onclick: tapped('s:' + s.id, () => onPick(s.id === sel ? null : s.id)) }, nameShort(s))));
  const add = h('button.qchip.qadd', { type: 'button', 'aria-label': 'เพิ่มวิชาใหม่' }, h('span', { html: ic('plus') }), 'วิชา');
  add.onclick = () => {
    const inp = h('input.qnew', { maxlength: 40, placeholder: 'ชื่อวิชา', 'aria-label': 'ชื่อวิชาใหม่', enterkeyhint: 'done' });
    let done = false;
    const finish = ok => (subjJob = make(ok).catch(e => { toast(e.message || 'เพิ่มวิชาไม่สำเร็จ'); }));
    const make = async ok => {
      if (done) return; done = true;
      const name = inp.value.trim();
      if (!ok || !name) { box.replaceWith(add); return; }
      let s = await app.store.ensureSubject(name);
      if (s.hidden) s = await app.store.updateSubject(s.id, { hidden: false }) || s;
      lastTap = { key: 's:' + s.id, at: Date.now() };
      onPick(s.id);
    };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    inp.onblur = () => finish(true);
    const box = h('span.qchip.qadding', inp, h('button.qok', { type: 'button', 'aria-label': 'เพิ่มวิชานี้', html: ic('check'), onpointerdown: e => e.preventDefault(), onclick: () => finish(true) }));
    add.replaceWith(box); inp.focus(); box.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  };
  row.append(add);
  return row;
}
/** ชิปวัน: วันนี้ · พรุ่งนี้ · 5 วันถัดไป · เลือกวัน (ปฏิทิน) · ไม่มีวันส่ง */
export function dayChips(sel, onPick, type = 'homework') {
  const td = today(), days = Array.from({ length: 7 }, (_, i) => addDaysYMD(td, i));
  const label = (d, i) => i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : `${DOW_SHORT[fromYMD(d).getDay()]} ${fromYMD(d).getDate()}`;
  const other = sel && !days.includes(sel);
  // iPhone: เปิดปฏิทินแล้วเครื่องใส่ "วันนี้" ให้เอง + ยิง change ทุกครั้งที่แตะวัน → ถ้าวาดชิปใหม่ทันที ปฏิทินปิดก่อนได้เลื่อนไปสัปดาห์อื่น
  // จึงจำค่าไว้ก่อน แล้วค่อยใช้ตอนปฏิทินปิด (blur) · เบราว์เซอร์ที่ปิดตัวเลือกแล้ว (ไม่ focus) ใช้ทันที
  // 0.53.72 "วันอื่น" = ปฏิทินของแอปเอง (pickers.js) แทนช่องวันที่ของเบราว์เซอร์
  const openCal = async () => {
    const v = await (await import('./pickers.js')).pickDate({ value: other ? sel : '', min: td, max: addDaysYMD(td, 365) });
    if (v && v !== sel) { lastTap = { key: 'd:other', at: Date.now() }; onPick(v); }
  };
  return h('div.qchips', { role: 'group', 'aria-label': type === 'exam' ? 'วันสอบ' : type === 'homework' || type === 'project' ? 'วันส่ง' : 'วัน' },
    days.map((d, i) => h('button.qchip' + popIf('d:' + d), { type: 'button', 'aria-pressed': String(d === sel), onclick: tapped('d:' + d, () => onPick(d === sel ? null : d)) }, label(d, i))),
    h('button.qchip.qpick' + popIf('d:other'), { type: 'button', 'aria-pressed': String(!!other), 'aria-label': other ? `วันส่ง ${relDay(sel, td)} · เปลี่ยนวัน` : 'เลือกวันอื่นจากปฏิทิน', onclick: openCal },
      h('span', { html: ic('cal') }), other ? relDay(sel, td) : 'วันอื่น'));
}
export const dueText = d => {
  const t = { due_date: d.due_date, due_time: d.due_time, type: d.type };
  return d.due_date ? dueInfo(t).text : d.type === 'exam' ? 'ยังไม่รู้วันสอบ' : d.type === 'activity' || d.type === 'reminder' ? 'ยังไม่กำหนดวัน' : 'ไม่มีวันส่ง';
};
/** ปีแปลก ๆ (เช่นพิมพ์ปีผิดในช่องวันที่) ไม่รับ */
export const sane = ymd => !ymd || (ymd >= addDaysYMD(today(), -366) && ymd <= addDaysYMD(today(), 3 * 366)) ? ymd : null;

/** 0.50 iPhone ยกคีย์บอร์ดให้เฉพาะ focus ที่เกิด "ในจังหวะแตะ" — แต่กล่องพิมพ์สร้างหลัง await จึงพลาดจังหวะ (ต้องแตะซ้ำ)
 *  ทางแก้: focus ช่องชั่วคราวทันทีตอนแตะ (คีย์บอร์ดขึ้นแล้ว) แล้วค่อยย้าย focus ไปช่องจริง — iPhone ยอมให้ย้ายระหว่างช่องพิมพ์โดยคีย์บอร์ดไม่ลง
 *  ต้องเรียกก่อน await แรกเสมอ · คืนฟังก์ชันส่งต่อ focus + ลบช่องชั่วคราว */
function holdKeyboard() {
  const tmp = h('input', { 'aria-hidden': 'true', tabindex: '-1', autocomplete: 'off',
    style: { position: 'fixed', left: '0', bottom: '0', width: '1px', height: '1px', opacity: '0', border: '0', padding: '0', fontSize: '16px' } }); // 16px = iPhone ไม่ซูมหน้า
  tmp._from = document.activeElement; // กล่องที่เปิดต่อจะจำปุ่มจริงไว้คืนโฟกัสตอนปิด ไม่ใช่ช่องชั่วคราวนี้
  document.body.append(tmp);
  tmp.focus({ preventScroll: true });
  return el => { if (el?.isConnected && document.activeElement === tmp) el.focus({ preventScroll: true }); tmp.remove(); };
}

/** เพิ่มงานแบบเร็ว: พิมพ์ → เห็นผลทันที → แตะชิปแก้ → บันทึก (ไม่มีหน้าตรวจสอบแยก) · kind: text · photo · camera · voice (→ listen.js) · shortcut: เปิดจากปุ่มลัดบนหน้าจอโฮม */
export async function addTask(kind = 'text', preset = '', { shortcut = false, room = null, ai = false, file = null } = {}) {
  const handOff = kind === 'text' && !shortcut ? holdKeyboard() : null; // ปุ่มลัดไม่มีการแตะ → ยกคีย์บอร์ดเองไม่ได้อยู่แล้ว
  if (kind === 'voice') {
    try { return (await import('./listen.js')).listenTask({ room }); }
    catch { toast('เปิดตัวช่วยฟังเสียงไม่สำเร็จ ลองอีกครั้ง'); return; }
  }
  let img = null;
  if (kind === 'photo' || kind === 'camera') { img = await getImage(kind === 'camera'); if (!img) return; }
  if (kind === 'file' && file) { try { img = await prepareImage(file, { withThumbnail: true }); } catch (e) { toast(e.message || 'เปิดรูปนี้ไม่ได้'); } } // 0.61 รูปที่แชร์มาจากแอปอื่น
  // 0.56.4 เจ้าของ: ข้อความตัวอย่าง/คำอธิบายในช่อง "ดู AI" → ช่องพิมพ์แบบแอปทั่วไป: คำเดียว ไม่มีตัวอย่าง (ยังวางทั้งก้อนจาก LINE ได้เหมือนเดิม)
  const ta = h('textarea.field.quick', { id: 'add-text', rows: 2, 'aria-label': 'งานที่ต้องทำ', placeholder: img ? 'ชื่องาน (ไม่ใส่ก็ได้)' : 'ชื่องาน' });
  ta.value = preset;
  // 0.50 ชิปที่ผู้ใช้แตะเลือกเอง แยกตามงาน (ใช้ชื่องานเป็นกุญแจ → พิมพ์บรรทัดอื่นต่อ ค่าที่เลือกไว้ไม่หาย)
  const ov = new Map();
  const preview = h('div.qpreview', { 'aria-live': 'polite' });
  const key = newId('d');
  let drafts = [], saving = false, pending = null, open = null; // open = ชื่องานที่กางชิปอยู่ (แยกได้หลายงาน กางได้ทีละงาน)
  const showDesc = new Set(); // 0.61 งานที่กด "+ รายละเอียด" แล้ว
  const skip = new Set(); // 0.39 แยกได้หลายงาน แตะ ✕ ตัดข้อที่ไม่ใช่งานออก (พิมพ์ต่อ = เริ่มใหม่)
  const saveBtn = h('button.btn.primary', { id: 'add-save', onclick: () => save() }, 'บันทึก');
  let tg = null;
  try { tg = await targetRow({ room, onChange: () => tg && paint() }); } // 0.38 บันทึกไปที่ งานฉัน / ห้อง
  catch (e) { handOff?.(null); throw e; } // เปิดกล่องไม่ได้ = อย่าทิ้งช่องชั่วคราวค้างไว้

  // 0.53.68 กุญแจ = ชื่องาน + ลำดับที่ซ้ำ ("การบ้าน" 2 งาน = คนละกุญแจ ไม่แชร์ชิป/การกางกัน) · พิมพ์บรรทัดอื่นต่อ ค่าที่เลือกไว้ยังอยู่
  //   0.73.0 กุญแจ = ตัวงาน ไม่ใช่ตัวหนังสือ: แก้ชื่องานหลังเลือกวิชา/วัน/เขียนรายละเอียดแล้ว ของที่เลือกต้องไม่หาย
  //   ชื่อเหมือนเดิม = งานเดิม (ย้ายบรรทัดได้) · ชื่อเปลี่ยน = งานที่อยู่บรรทัดเดียวกัน
  let keys = [], known = [], kn = 0, lastText = null, wiped = false;
  const cutOff = [];
  const align = () => {
    if (!drafts.length) { wiped = true; return; } // ลบชื่อจนว่างแล้วพิมพ์ใหม่ = ยังเป็นงานเดิม
    const used = new Set(), take = j => { used.add(j); return known[j].k; };
    const out = drafts.map(d => { const j = known.findIndex((o, n) => !used.has(n) && o.title === d.title); return j < 0 ? null : take(j); });
    // ชื่อที่เหลือ: งานเดิมที่กำลังแก้อยู่หน้าตาคล้ายกัน (ต่อท้าย/แก้กลาง/ตัดขึ้นบรรทัดใหม่) · ไม่คล้ายเลย = คนละงาน (ลบทิ้งแล้ววางงานอื่น)
    //   นับตามบรรทัดเฉพาะตอนที่ตัวหนังสือไม่ได้เปลี่ยน (AI ตั้งชื่อใหม่) · เพิ่งลบจนว่าง · ชื่อแทนของรูป
    const renamed = ta.value === lastText, blank = wiped; lastText = ta.value; wiped = false;
    const pairs = []; // คู่ที่เหมือนที่สุดได้ก่อน · ตรงกับชื่อตอนที่แตะเลือกวิชา/วัน = ใช่แน่ (พิมพ์งานใหม่แทรกหน้าแล้วขึ้นบรรทัด ชื่อกลับมาเป็นตัวเดิม)
    out.forEach((k, i) => { if (!k) known.forEach((o, j) => { const s = alike(o.title, drafts[i].title) + (o.base === drafts[i].title ? 1 : 0); if (!used.has(j) && s > .5) pairs.push([s, i, j]); }); });
    for (const [, i, j] of pairs.sort((a, b) => b[0] - a[0])) if (!out[i] && !used.has(j)) out[i] = take(j);
    // บรรทัดที่เพิ่งหายไปทั้งที่เลือกของไว้แล้ว: ตัดไปวางที่อื่น/กดเลิกทำ = กลับมาพร้อมของเดิม
    drafts.forEach((d, i) => { if (out[i]) return; const j = cutOff.findIndex(o => o.title === d.title); if (j >= 0) out[i] = cutOff.splice(j, 1)[0].k; });
    if (renamed) { // AI ตั้งชื่อใหม่: ระหว่างงานที่จับคู่ได้แล้ว จำนวนเท่ากัน = เรียงกันตามเดิม · AI ตัดบางบรรทัดออก = เอาที่ชื่อใกล้กันที่สุด ไม่เดา
      for (let i = 0, from = 0, prev = -1; i <= drafts.length; i++) {
        if (i < drafts.length && !out[i]) continue;
        const j = i < drafts.length ? known.findIndex(o => o.k === out[i]) : known.length;
        const free = known.map((_, n) => n).filter(n => n > prev && n < j && !used.has(n));
        if (free.length === i - from) free.forEach((n, x) => { out[from + x] = take(n); });
        prev = j; from = i + 1;
      }
      const near = [];
      out.forEach((k, i) => { if (!k) known.forEach((o, j) => { const s = alike(o.title, drafts[i].title); if (!used.has(j) && s > .25) near.push([s, i, j]); }); });
      for (const [, i, j] of near.sort((a, b) => b[0] - a[0])) if (!out[i] && !used.has(j)) out[i] = take(j);
    }
    keys = out.map((k, i) => k || (i < known.length && !used.has(i) && (blank || known[i].title === 'งานจากรูป') ? take(i) : 'd' + ++kn));
    known.forEach((o, j) => { if (!used.has(j) && ov.has(o.k)) cutOff.push({ k: o.k, title: o.full }); });
    // full = ชื่อเต็มก่อนไล่ลบทีละตัว (ลบจนเหลือ "ก" แล้วพิมพ์งานอื่นที่ขึ้นต้นด้วย ก ต้องไม่ได้ของเดิม)
    known = drafts.map((d, i) => { const o = known.find(o => o.k === keys[i]); return { title: d.title, k: keys[i], base: o?.base, full: o?.full?.startsWith(d.title) ? o.full : d.title }; });
  };
  const kOf = i => keys[i];
  const merged = (d, i) => { const o = ov.get(kOf(i)) || {}; return { ...d, subject_id: o.subject_id !== undefined ? o.subject_id : d.subject_id, due_date: o.due_date !== undefined ? o.due_date : d.due_date, description: o.description !== undefined ? o.description : d.description || '', type: o.type || d.type || 'homework' }; };
  const pickFor = (k, field, v) => { const o = known.find(x => x.k === k); if (o) o.base = o.title; ov.set(k, { ...ov.get(k), [field]: v }); paint(); };
  const current = () => drafts.map(merged).filter((d, i) => drafts.length === 1 || !skip.has(i));
  // 0.61 AI จัดงานเงียบ ๆ เบื้องหลัง (เจ้าของ: ปุ่ม AI/ขั้นตอนที่ AI แต่ง "ดูเป็น AI" · ข้อความซ้ำสองที่ · ต้องกดอีกจังหวะ)
  //   หยุดพิมพ์ ~1 วิ / แชร์มา / มีรูป → ถาม AI → เติมวิชา · วันส่ง · ประเภท · รายละเอียด ให้เอง ไม่มีปุ่ม ไม่มีป้าย AI
  //   งานเดียว = ชื่อตามที่พิมพ์เอง (ไม่เปลี่ยนคำของผู้ใช้) · หลายงาน (วางทั้งก้อนจาก LINE) = แยกตาม AI
  //   ชิปที่แตะเลือกเองชนะ AI เสมอ · ออฟไลน์/ยังไม่เข้าระบบ/AI ล้ม = ตัวแกะในเครื่องอย่างเดียว เงียบ ๆ
  let aiList = null, aiFor = '', aiTimer = 0, aiSeq = 0, aiWait = null;
  let fromElse = ai && !!preset.trim(); // 0.65 ข้อความจากแชท/แชร์มา = ใช้ชื่องานที่ AI สรุป · พิมพ์แก้เองเมื่อไหร่ = กลับไปใช้คำของผู้ใช้
  const aiCache = new Map();
  const aiKey = () => ta.value.trim() + (img ? '#img' : '');
  function schedAI(delay = 1100) {
    clearTimeout(aiTimer);
    if (!aiReady() || saving) return;
    const t = ta.value.trim();
    if (!img && [...t].length < 3) return;
    aiTimer = setTimeout(() => { aiWait = runAI(); }, delay);
  }
  async function runAI() {
    const k = aiKey(), seq = ++aiSeq;
    if (k === aiFor) return;
    let r = aiCache.get(k);
    if (!r) {
      try { r = await aiDrafts({ text: ta.value.trim(), image: img ? { blob: img.blob, thumb: img.thumbnail } : null }); aiCache.set(k, r); }
      catch { return; }
    }
    if (seq !== aiSeq || aiKey() !== k || saving || !preview.isConnected || !r.drafts.length) return;
    const local = draftsFromText(ta.value, { now: new Date(), subjects: S().subjects });
    const one = !fromElse && r.drafts.length === 1 && local.length <= 1 && local[0]?.title, a = r.drafts[0], l = local[0] || {};
    // งานเดียว: ชื่อของผู้ใช้ · ช่องที่ AI ไม่รู้ ใช้ที่ตัวแกะในเครื่องอ่านได้
    aiList = one ? [{ ...a, title: l.title, subject_id: a.subject_id || l.subject_id || null, due_date: a.due_date || l.due_date || null, due_time: a.due_time || l.due_time || null, type: a.type !== 'homework' ? a.type : l.type || 'homework' }] : r.drafts;
    aiFor = k;
    paint();
  }
  const detailEdit = (k, d) => {
    const area = h('textarea.field.qdesc', { rows: Math.min(8, Math.max(2, (d.description || '').split('\n').length + 1)), maxlength: 2000, 'aria-label': `รายละเอียดของ "${d.title}"` });
    area.value = d.description || '';
    area.addEventListener('input', () => { ov.set(k, { ...ov.get(k), description: area.value }); });
    return area;
  };
  // รายละเอียด: ตัวหนังสือธรรมดาใต้ชิป (แตะ = แก้) · ยังไม่มี = ลิงก์ตัวหนังสือ "+ รายละเอียด"
  const detailView = (k, d) => showDesc.has(k) ? detailEdit(k, d)
    : d.description?.trim() ? h('button.qdesc-v', { type: 'button', 'aria-label': 'แก้รายละเอียด', onclick: () => { showDesc.add(k); paint(); preview.querySelector('.qdesc')?.focus(); } },
        d.description.trim().split('\n').filter(l => l.trim()).slice(0, 6).map(l => h('span', l.trim())))
    : h('button.qmore', { type: 'button', onclick: () => { showDesc.add(k); paint(); preview.querySelector('.qdesc')?.focus(); } }, '+ รายละเอียด');
  function paint() {
    drafts = (aiFor === aiKey() && aiList) || draftsFromText(ta.value, { now: new Date(), subjects: S().subjects });
    if (!drafts.length && img) drafts = [{ title: 'งานจากรูป', subject_id: null, type: 'homework', due_date: null, due_time: null }];
    align();
    const list = current(), many = drafts.length > 1;
    if (!many) open = drafts.length ? kOf(0) : null; // งานเดียว = กางชิปไว้ตลอด (แบบเดิม)
    else if (!drafts.some((d, i) => !skip.has(i) && kOf(i) === open)) open = null;
    preview.replaceChildren(
      ...(many ? [h('p.qcount', `แยกได้ ${list.length} งาน` + (skip.size ? ` · ตัดออก ${skip.size}` : '') + ' · แตะงานเพื่อแก้วิชา/วันส่ง')] : []),
      ...drafts.map((raw, i) => {
        if (skip.has(i) && many) return null;
        const k = kOf(i), d = merged(raw, i), isOpen = k === open;
        const first = (d.description || '').split('\n').find(l => l.trim()) || '';
        const sameAsTyped = !many && d.title === ta.value.trim(); // งานเดียวที่ชื่อ = ที่พิมพ์ → ไม่โชว์ชื่อซ้ำอีกที่
        const info = [badge(subj(d.subject_id)), h('div', sameAsTyped ? '' : h('b', d.title), h('small', dueText(d), !d.subject_id && (d.type === 'homework' || d.type === 'exam' || d.type === 'project') ? h('span.qneed', 'เลือกวิชา') : ''),
          many && first && !isOpen ? h('small.qdline', first.replace(/^[•☐☑]\s*/, '')) : '')];
        return h('div.qrow' + (isOpen && many ? '.open' : ''),
          many ? h('button.qmain', { type: 'button', 'aria-expanded': String(isOpen), 'aria-label': `แก้วิชาหรือวันส่งของ "${d.title}"`, onclick: () => { open = isOpen ? null : k; paint(); } }, info) : h('div.qmain', info),
          many ? h('button.iconbtn.qx', { 'aria-label': `ไม่เอา "${d.title}"`, html: ic('close'), onclick: () => { skip.add(i); paint(); } }) : '',
          isOpen ? h('div.qedit', subjChips(d.subject_id, id => pickFor(k, 'subject_id', id)), dayChips(d.due_date, v => pickFor(k, 'due_date', v), d.type),
            detailView(k, d)) : '');
      }).filter(Boolean));
    saveBtn.disabled = !list.length;
    saveBtn.textContent = tg.label(list.length);
  }
  let waiting = false, shut = false, sending = false; // waiting = กดบันทึกแล้ว รอ AI/วิชาใหม่ · shut = กล่องปิดไปแล้ว
  async function save() {
    if (saving || waiting) return;
    waiting = true; busy(saveBtn, true);
    await subjJob;
    if (aiWait) await Promise.race([aiWait, new Promise(r => setTimeout(r, 2500))]).catch(() => {}); // AI กำลังตอบ = รอสั้น ๆ ให้ได้วิชา/วันก่อน
    const items = pending || current().filter(d => d.title).map((d, i) => ({ title: d.title, subject_id: d.subject_id || null, type: d.type || 'homework',
      due_date: sane(d.due_date), due_time: d.due_time || null, description: (d.description || '').trim().slice(0, 2000), source: img ? 'photo' : 'text', draft_key: `${key}-${i}` }));
    while (!shut && document.querySelector('.confirm')) await new Promise(r => setTimeout(r, 80)); // กำลังถามว่าจะทิ้งไหม = รอคำตอบก่อน
    waiting = false;
    if (shut) return; // เปลี่ยนใจกดทิ้งระหว่างรอ = ไม่บันทึก
    if (!items.length) { busy(saveBtn, false); return; }
    const cut = items.some((it, i) => (current()[i]?.description || '').trim().length > 2000);
    saving = true; busy(saveBtn, true); ta.disabled = true; preview.inert = true; // 0.52 วงหมุนโผล่ถ้ารอเกิน 0.2 วิ (มีรูป/ส่งเข้าห้อง)
    const first = () => S().tasks.find(t => t.draft_key === items[0].draft_key && !t.deleted_at);
    const roomId = tg.room(), photo = img ? { blob: img.blob, small: img.thumbnail || img.blob } : null;
    try {
      if (!tg.mine()) { // ส่งเข้าห้องอย่างเดียว = ไม่มีสำเนาในเครื่อง → ปิดกล่องหลังห้องรับแล้วเท่านั้น (เดิมปิดก่อน เน็ตหลุด = ที่พิมพ์หาย)
        sending = true;
        const r = await sendToRoom(roomId, items, { photo });
        sending = false;
        if (shut) return; // ปิดกล่องนี้ไปแล้ว: ห้ามไปปิดกล่องใหม่ที่เปิดอยู่ตอนนี้
        if (r && r.added + r.dup >= items.length) return closeModal();
        saving = false; busy(saveBtn, false); ta.disabled = false; preview.inert = false; return;
      }
      await app.store.addTasks(items);
      const saved = first();
      if (img) await app.store.addAttachment(saved.id, { kind: 'image', blob: img.blob, thumbnail: img.thumbnail, size: img.blob.size, mime_type: img.blob.type });
      if (saved) app.showFresh?.(saved.id);
      closeModal();
      const message = S().dbKind === 'memory' ? 'เก็บงานไว้ชั่วคราวในหน้านี้' : `บันทึก ${items.length} งานแล้ว${cut ? ' · รายละเอียดยาวเกิน เก็บไว้ 2,000 ตัวแรก' : ''}`;
      toast(roomId ? `${message} · กำลังส่งให้ ${tg.roomName()}…` : message, saved && !roomId ? { label: 'ดูโน้ต', run: () => app.openNotes(saved.id) } : null);
      if (roomId) sendToRoom(roomId, items, { photo, tasks: items.map(it => S().tasks.find(t => t.draft_key === it.draft_key && !t.deleted_at)) });
      // 0.50 เพิ่งจดงานที่มีวันส่ง = จังหวะที่ "เตือนก่อนส่ง" มีเหตุผล → ถามแจ้งเตือนตอนนี้ (ครั้งเดียวต่อเครื่อง · รอข้อความลอยแสดงก่อน)
      const dated = items.find(it => it.due_date);
      if (dated) setTimeout(() => import('./notify.js').then(m => m.askNotify({ title: dated.title })).catch(() => {}), 1500);
    } catch (e) {
      saving = false; busy(saveBtn, false);
      if (first()) {
        pending = items;
        saveBtn.textContent = 'ลองบันทึกอีกครั้ง';
        toast('บันทึกได้บางส่วน ลองอีกครั้งเพื่อบันทึกส่วนที่เหลือ');
      } else {
        ta.disabled = false; preview.inert = false;
        toast(e.message || 'บันทึกไม่สำเร็จ');
      }
    }
  }
  ta.addEventListener('input', () => { fromElse = false; skip.clear(); paint(); schedAI(); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } });
  openModal({
    title: (img ? 'งานจากรูป' : 'พิมพ์งาน') + (room && tg.room() ? ` · ${tg.roomName()}` : ''),
    body: h('div', img ? h('img.preview.small', { src: img.url, alt: 'รูปที่เลือก' }) : '', floatLabel(ta, img ? 'ชื่องาน (ไม่ใส่ก็ได้)' : 'ชื่องาน'), preview, tg.el),
    foot: saveBtn,
    isDirty: () => (!saving || sending) && (!!ta.value.trim() || !!img),
    onClose: () => { shut = true; if (img) URL.revokeObjectURL(img.url); },
  });
  paint();
  // แชร์มาจาก LINE/แอปโน้ต (ข้อความยาวหลายบรรทัด) หรือรูปใบงาน = ให้ AI อ่านเลย ไม่ต้องกดเอง
  if (aiReady() && (img || (ai && preset.trim()))) { schedAI(0); if (handOff) handOff(null); return; } // แชร์มา/รูป = ถาม AI ทันที
  if (handOff) handOff(ta); // คีย์บอร์ดค้างอยู่จากตอนแตะ → ย้ายไปช่องจริงทันที ไม่ต้องรอกล่องเลื่อนขึ้นเสร็จ
  else setTimeout(() => ta.focus(), 320);
}

/** เพิ่มโน้ตให้งาน: photo · camera · text · voice · pick (ให้เลือก) */
export async function addNote(id, kind) {
  const t = task(id); if (!t) return;
  if (kind === 'pick') {
    openModal({ title: 'เพิ่มโน้ต', body: h('div.pills.col',
      h('button.pill', { onclick: () => addNote(id, 'camera'), html: ic('camera') + 'ถ่ายรูป' }),
      h('button.pill', { onclick: () => addNote(id, 'photo'), html: ic('img') + 'เลือกรูป' }),
      h('button.pill', { onclick: () => addNote(id, 'text'), html: ic('text') + 'จดข้อความ' }),
      h('button.pill', { onclick: () => addNote(id, 'voice'), html: ic('mic') + 'พูดเป็นข้อความ' }),
      h('button.pill', { onclick: () => addNote(id, 'book'), html: ic('notebook') + 'สมุด' })) });
    return;
  }
  if (kind === 'book') { // 0.11.1: หน้าในสมุด → โน้ตของงานนี้
    let sketch;
    try { sketch = await import('./sketch.js'); }
    catch { toast('เปิดสมุดไม่สำเร็จ ลองอีกครั้ง'); return; }
    const { writeForTask, pickPageForTask } = sketch;
    const any = S().pages.some(p => !p.cover);
    if (!any) { closeModal(); writeForTask(t); return; }
    openModal({ title: 'โน้ตจากสมุด', body: h('div.pills.col',
      h('button.pill', { onclick: () => { closeModal(); writeForTask(t); }, html: ic('edit') + 'เขียนหน้าใหม่' }),
      h('button.pill', { onclick: () => { closeModal(); setTimeout(() => pickPageForTask(t), 320); }, html: ic('notebook') + 'เลือกหน้าที่มีอยู่' })) });
    return;
  }
  if (kind === 'photo' || kind === 'camera') {
    closeModal();
    const img = await getImage(kind === 'camera'); if (!img) return;
    if (!task(id)) { URL.revokeObjectURL(img.url); return; }
    try {
      await app.store.addAttachment(id, { kind: 'image', blob: img.blob, thumbnail: img.thumbnail, size: img.blob.size, mime_type: img.blob.type });
      toast('เพิ่มรูปแล้ว');
    } catch (e) { toast(e.message || 'บันทึกรูปไม่สำเร็จ'); }
    finally { URL.revokeObjectURL(img.url); }
    return;
  }
  // 0.57 โน้ตข้อความ = หน้าโน้ตเต็มจอ (noteedit.js) · มีโน้ตอยู่แล้ว → เปิดโน้ตเดิมเขียนต่อ (ไม่สร้างการ์ดใหม่)
  const last = notesOf(id).filter(a => a.kind === 'text').pop();
  closeModal();
  openNoteEditor(id, last || null, { voice: kind === 'voice' });
}

/** 0.57.13 ลบโน้ต/รูปแบบเลิกทำได้ แทนกล่องถามยืนยัน · รูปจากเครื่องอื่นที่ยังโหลดไฟล์ไม่เสร็จ = คืนไม่ได้ → ยังถามก่อน
 *  คืน false = ผู้ใช้ยกเลิก · after = วาดที่เปิดอยู่ใหม่ (ทั้งหลังลบและหลังเลิกทำ) */
export async function dropNote(a, after) {
  const word = a.kind === 'image' ? 'รูป' : 'โน้ต';
  if (a.has_blob && !a.blob && !await confirmBox({ title: `ลบ${word}นี้?`, body: 'รูปนี้ยังโหลดมาที่เครื่องนี้ไม่เสร็จ ลบแล้วกู้คืนไม่ได้', ok: 'ลบ', danger: true })) return false;
  const gone = await app.store.removeAttachment(a.id); after?.();
  toast(`ลบ${word}แล้ว`, gone && !(gone.has_blob && !gone.blob) ? { label: 'เลิกทำ', run: async () => {
    try { await app.store.restoreAttachment(gone); after?.(); } catch (e) { toast(e.message || `คืน${word}ไม่สำเร็จ`); }
  } } : null);
  return true;
}
/** แก้โน้ตข้อความ (แตะการ์ดโน้ต / บรรทัดในแผ่นล่าง) */
export function editNote(a) {
  if (a && task(a.task_id)) openNoteEditor(a.task_id, a);
}

/** 0.56.4 รูปโน้ต: เปลี่ยนรูป (ตำแหน่งเดิมในแถว) · ลบ */
export async function replacePhoto(a) {
  const img = await getImage(false); if (!img) return;
  try {
    const n = await app.store.addAttachment(a.task_id, { kind: 'image', blob: img.blob, thumbnail: img.thumbnail, size: img.blob.size, mime_type: img.blob.type });
    await app.store.updateAttachment(n.id, { created_at: a.created_at }); // อยู่ที่เดิมในแถวโน้ต
    await app.store.removeAttachment(a.id);
    toast('เปลี่ยนรูปแล้ว');
  } catch (e) { toast(e.message || 'บันทึกรูปไม่สำเร็จ'); }
  finally { URL.revokeObjectURL(img.url); }
}
/** 0.72 ทำรูปให้ชัด (Rust · enhance.js) → ใส่แทนที่เดิม · คืน { now, undo } */
async function clearPhoto(a) {
  const img = await (await import('./enhance.js')).enhancePhoto(a.blob);
  const n = await app.store.addAttachment(a.task_id, { kind: 'image', blob: img.blob, thumbnail: img.thumbnail, size: img.blob.size, mime_type: img.blob.type });
  const now = await app.store.updateAttachment(n.id, { created_at: a.created_at }) || n;
  const gone = await app.store.removeAttachment(a.id);
  return { now, undo: async () => { await app.store.restoreAttachment(gone); await app.store.removeAttachment(now.id); return gone; } };
}
/** ปุ่มใต้รูปโน้ตเต็มจอ: ทำให้ชัด · เปลี่ยนรูป · ลบ · after = วาดรายการรูปข้างหลังใหม่ */
export function photoActions(a, after = () => {}) {
  let cur = a;
  return [
    globalThis.WebAssembly && { label: 'ทำให้ชัด', icon: 'sun', run: async (close, { img, btn }) => {
      if (!cur.blob) return toast('รูปนี้ยังโหลดไม่เสร็จ รอสักครู่');
      btn.disabled = true; busy(btn, true);
      await new Promise(r => setTimeout(r, 30)); // ให้ปุ่มขึ้นว่ากำลังทำก่อน (ตัวคำนวณใช้เครื่องเต็มที่ช่วงสั้น ๆ)
      const show = x => { cur = x; after(); if (!img.isConnected) return; img.src = urlOf(x); img.animate?.([{ opacity: .35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); };
      try {
        const { now, undo } = await clearPhoto(cur); show(now);
        toast('ทำรูปให้ชัดแล้ว', { label: 'เลิกทำ', run: async () => { try { show(await undo()); btn.disabled = false; } catch (e) { toast(e.message || 'คืนรูปเดิมไม่สำเร็จ'); } } });
      } catch { btn.disabled = false; toast('ทำรูปนี้ให้ชัดไม่สำเร็จ ลองอีกครั้ง'); }
      finally { const off = btn.disabled; busy(btn, false); btn.disabled = off; }
    } },
    { label: 'เปลี่ยนรูป', icon: 'camera', run: async close => { close(); await replacePhoto(cur); after(); } },
    { label: 'ลบ', icon: 'trash', run: async close => { if (await dropNote(cur, after)) close(); } },
  ].filter(Boolean);
}

/** 0.53.72 "เพิ่มเติม" กาง/พับแบบลื่น (เดิม <details> โผล่ทันที) · ความสูงเลื่อนด้วย grid-template-rows 0fr → 1fr */
function moreFields(...kids) {
  const body = h('div.mf-body', { id: 'e-more', hidden: true }, h('div.mf-in', ...kids));
  const btn = h('button.mf-btn', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'e-more', onclick: () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    if (open) { body.hidden = false; void body.offsetHeight; body.classList.add('open'); } // บังคับวาดก่อน → transition ทำงาน (rAF ไม่วิ่งในแท็บพื้นหลัง)
    else { body.classList.remove('open'); setTimeout(() => { if (btn.getAttribute('aria-expanded') === 'false') body.hidden = true; }, 320); }
  } }, h('span.mf-chev', { 'aria-hidden': 'true' }), 'เพิ่มเติม');
  return h('div.more-fields2', btn, body);
}
/** 0.53.72 ปักหมุด: แถวมีหมุดจริง + สวิตช์ · กดแล้วหมุด "ปัก" ลงทันที ไม่ปิดกล่อง (เจ้าของ: "ให้มีตัวปักหมุด") */
function pinRow(id, t) {
  let on = !!t.pinned_at;
  const row = h('button.pin-row', { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: async () => {
    on = !on; row.setAttribute('aria-checked', String(on)); row.classList.remove('stick'); void row.offsetWidth; if (on) row.classList.add('stick');
    sub.textContent = on ? 'อยู่บนสุดของงานแนะนำ' : 'แตะเพื่อปักไว้บนสุด';
    try { await app.store.patchTask(id, { pinned_at: on ? new Date().toISOString() : null }); t.pinned_at = on ? 'x' : null; }
    catch { on = !on; row.setAttribute('aria-checked', String(on)); toast('ปักหมุดไม่สำเร็จ'); }
  } });
  const sub = h('small', on ? 'อยู่บนสุดของงานแนะนำ' : 'แตะเพื่อปักไว้บนสุด');
  row.append(h('span.pin-ic', { 'aria-hidden': 'true' }, h('span.pin-head', { html: ic('pin') }), h('i.pin-dot')),
    h('span.pin-tx', h('b', 'ปักหมุดงานนี้'), sub), h('span.pin-sw', { 'aria-hidden': 'true' }, h('i')));
  return row;
}
/* ---- 0.57.14 ทางลัดของงาน: ใช้ร่วมกันทั้งปัดแถว (หน้าแรก) · กดค้าง/⋯ (คลัง) · หน้าแก้ไขงาน ---- */
export async function dropTask(id) {
  await app.store.removeTask(id); toast('ลบงานแล้ว', { label: 'เลิกทำ', run: () => app.store.restoreTask(id) });
}
const shareTask = t => shareExisting(t, (opts, go) => openModal({ title: 'ส่งให้ห้องไหน',
  body: h('div.sh-pick', opts.map(([rid, label]) => h('button.list-btn', { onclick: () => { closeModal(); go(rid); } }, h('span.lk', label)))) }));
/** เลื่อนวันส่ง: เลือกวันในปฏิทินแล้วบันทึกเลย · งานที่เลยกำหนด = ปฏิทินเปิดที่วันนี้ */
export async function moveDue(id) {
  const t = task(id); if (!t) return;
  const was = t.due_date || null, d = await pickDate({ value: was && was >= today() ? was : '', min: today(), title: 'เลื่อนวันส่ง' });
  if (!d || d === was) return;
  await app.store.patchTask(id, { due_date: d });
  const x = fromYMD(d);
  toast(`เลื่อนไปส่ง ${DOW_SHORT[x.getDay()]} ${x.getDate()} ${MONTH_SHORT[x.getMonth()]} แล้ว`, { label: 'เลิกทำ', run: () => app.store.patchTask(id, { due_date: was }) });
}
/** extra = [[ไอคอน, ข้อความ, ทำอะไร]] ต่อท้ายแก้ไข/ปักหมุด (คลังใส่ เลื่อนขึ้น/ลง) */
export function taskMenu(id, extra = [], at = null) {
  const t = task(id); if (!t) return;
  const item = (icon, label, fn, cls = '') => h('button.list-btn' + cls, { type: 'button', onclick: () => { closeModal(); setTimeout(fn, 300); } }, h('span.mi', { html: ic(icon) }), h('span.lk', label));
  const pin = async () => {
    const was = t.pinned_at || null;
    try { await app.store.patchTask(id, { pinned_at: was ? null : new Date().toISOString() }); toast(was ? 'เลิกปักหมุดแล้ว' : 'ปักหมุดแล้ว อยู่บนสุดของงานแนะนำ', { label: 'เลิกทำ', run: () => app.store.patchTask(id, { pinned_at: was }) }); }
    catch { toast('ปักหมุดไม่สำเร็จ'); }
  };
  if (at) return popMenu({ at, title: t.title, items: [ // 0.57.24 กางจากปุ่ม ⋯ ของการ์ดใบนั้นเลย
    ['edit', 'แก้ไข', () => editTask(id)], t.status !== 'done' && ['pin', t.pinned_at ? 'เลิกปักหมุด' : 'ปักหมุด', pin], ...extra,
    app.cloud?.user() && !String(t.draft_key || '').startsWith('room:') && ['users', 'ส่งให้เพื่อนในห้อง', () => shareTask(t)], ['trash', 'ลบงาน', () => dropTask(id), '.danger']] });
  openModal({ title: t.title, label: 'เมนูของงาน', body: h('div.mlist.tmenu',
    item('edit', 'แก้ไข', () => editTask(id)),
    t.status === 'done' ? '' : item('pin', t.pinned_at ? 'เลิกปักหมุด' : 'ปักหมุด', pin),
    extra.map(([icon, label, fn]) => item(icon, label, fn)),
    app.cloud?.user() && !String(t.draft_key || '').startsWith('room:') ? item('users', 'ส่งให้เพื่อนในห้อง', () => shareTask(t)) : '',
    item('trash', 'ลบงาน', () => dropTask(id), '.dangertext')) });
}
/** แก้ไขงาน: ชื่อ · วิชา · วัน · เวลา ก่อน — ที่เหลือพับไว้ใน "เพิ่มเติม" */
export function editTask(id) {
  const t = task(id); if (!t) return;
  const st = { subject_id: t.subject_id, due_date: t.due_date };
  const title = h('input.field', { id: 'e-title', value: t.title, maxlength: 200, 'aria-label': 'ชื่องาน' });
  const titleOk = inlineCheck(title, v => v.trim() ? '' : 'ต้องมีชื่องาน');
  const subjBox = h('div'), dayBox = h('div');
  const paintChips = () => {
    subjBox.replaceChildren(subjChips(st.subject_id, v => { st.subject_id = v; paintChips(); }));
    dayBox.replaceChildren(dayChips(st.due_date, v => { st.due_date = v; paintChips(); }));
  };
  paintChips();
  const time = timeField({ id: 'e-time', value: t.due_time || '', label: 'เวลาส่ง' }); // 0.53.72 นาฬิกาของแอปเอง
  const type = h('select.field', { id: 'e-type' }, typeOptions(t.type));
  const place = h('input.field', { id: 'e-place', value: t.place || '', placeholder: 'เช่น ห้อง 412' });
  const est = h('input.field', { type: 'number', id: 'e-est', min: 5, step: 5, value: t.est_min ? String(t.est_min) : '', placeholder: 'เช่น 30' });
  const desc = h('textarea.field.short', { id: 'e-desc' }); desc.value = t.description || '';
  // 0.53.68 ลบโน้ต = วาดแถบโน้ตใหม่อย่างเดียว (เดิมปิดแล้วเปิดใหม่ → ที่แก้ไว้หายหมด)
  const notesBox = h('div');
  const paintNotes = () => { const notes = notesOf(id); notesBox.replaceChildren(notes.length ? h('div', h('label.flabel', `โน้ต ${notes.length} รายการ`), h('div.strip', notes.map(a => h('div.notewrap', miniOf(a),
    h('button.del', { 'aria-label': 'ลบโน้ตนี้', html: ic('trash'), onclick: async () => {
      await dropNote(a, paintNotes);
    } }))))) : ''); };
  paintNotes();
  // 0.53.68 กดกลับ = ถามก่อนถ้าแก้ช่องไหนก็ตาม (เดิมดูแค่ชื่อ → แก้วัน/วิชา/เวลาแล้วหายเงียบ)
  const vals = () => JSON.stringify([title.value.trim(), st.subject_id || null, st.due_date || null, time.value, type.value, place.value.trim(), est.value, desc.value.trim()]);
  const v0 = vals(), dirty = () => vals() !== v0;
  openModal({
    title: 'แก้ไขงาน', isDirty: dirty,
    body: h('div', floatLabel(title, 'ชื่องาน'), titleOk.err, counter(title),
      h('div.flabel', 'วิชา'), subjBox,
      h('div.flabel', 'วันส่ง'), dayBox,
      floatLabel(time, 'เวลาส่ง'),
      moreFields(h('div.frow', floatLabel(type, 'ประเภท'), floatLabel(place, 'สถานที่')),
        floatLabel(est, 'ใช้เวลากี่นาที'), floatLabel(desc, 'รายละเอียด')),
      pinRow(id, t),
      // 0.38 งานที่จดไว้แล้ว → ส่งให้ห้อง (การ์ดผูกกับงานนี้ ไม่ซ้ำ)
      app.cloud?.user() ? (String(t.draft_key || '').startsWith('room:') ? h('div.sh-in', { role: 'status' }, h('span', { html: ic('check') }), h('b', 'งานนี้อยู่ในห้องแล้ว'), h('small', 'เพื่อนในห้องเห็นงานนี้ด้วย'))
        : h('button.list-btn', { id: 'e-share', onclick: () => { closeModal(); setTimeout(() => shareTask(t), 320); },
          html: ic('users') + '<span>ส่งให้เพื่อนในห้อง</span>' })) : '',
      notesBox),
    foot: [
      h('button.btn.danger', { onclick: async () => {
        // 0.57.13 ลบเลย แล้วกด "เลิกทำ" ได้ (เดิมถามก่อนทั้งที่กู้คืนได้อยู่แล้ว)
        await dropTask(id); closeModal();
      } }, 'ลบ'),
      h('button.btn.primary', { onclick: async e => {
        if (!titleOk.ok()) return;
        const btn = e.currentTarget, mins = Math.round(+est.value); busy(btn, true);
        await subjJob;
        try { await app.store.patchTask(id, { title: title.value.trim(), subject_id: st.subject_id || null, type: type.value, due_date: sane(st.due_date), due_time: time.value || null, place: place.value.trim(), est_min: mins > 0 ? Math.min(mins, 1440) : null, description: desc.value.trim() }); }
        catch (err) { busy(btn, false); return toast(saveError(err)); } // กล่องยังเปิดอยู่ ของที่แก้ไม่หาย
        closeModal(); toast('บันทึกแล้ว');
      } }, 'บันทึก')],
  });
}

/** ภาพย่อโน้ตแบบ Canva: วาดโน้ตจริงขนาดเต็ม (กว้าง 300) แล้วย่อทั้งแผ่น */
const MINI_W = 300;
/** การ์ดโน้ต 1 ใบ · ใช้กับ notes.map(noteEl) ได้ตรง ๆ (all = โน้ตทั้งหมดของงาน → ป้ายบอก "1/3") */
export function noteEl(a, i = 0, all = null, eager = false) {
  const tilt = i % 2 ? 'tilt-r' : 'tilt-l';
  if (a.kind === 'page') {
    const holder = h('div.nitem.empty.' + tilt, h('p.muted', 'กำลังเปิดหน้าในสมุด…'));
    import('./sketch.js').then(({ pageNoteEl }) => {
      if (holder.isConnected) holder.replaceWith(pageNoteEl(a, tilt, all?.length > 1 ? h('b.ncount', `${i + 1}/${all.length}`) : null));
    }, () => { holder.textContent = 'เปิดหน้าในสมุดไม่ได้'; });
    return holder;
  }
  const d = new Date(a.created_at);
  // ป้ายวันที่สั้นลง (0.38): ไอคอนบอกอยู่แล้วว่าจด/ถ่าย → เหลือ "28 พ.ย. · 19:40"
  const when = h('span.ntag', { html: ic(a.kind === 'text' ? 'text' : 'camera'), title: `${a.kind === 'text' ? 'จดเมื่อ' : 'ถ่ายเมื่อ'} ${d.toLocaleString('th-TH')}` },
    `${d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`,
    all?.length > 1 ? h('b.ncount', `${i + 1}/${all.length}`) : '');
  if (a.kind === 'image') {
    // รูปเต็มกรอบ (ตัดขอบส่วนเกิน · เจ้าของสั่ง 26 พ.ย.) — แตะเพื่อดูทั้งใบไม่ตัดขอบ
    const src = urlOf(a, true);
    return h('div.nitem.photo.' + tilt, { style: { '--src': `url("${src}")` } },
      h('button.zoom', { 'aria-label': 'ดูรูปเต็มจอ · เปลี่ยนหรือลบรูปได้', onclick: () => viewPhoto(urlOf(a), undefined, { actions: photoActions(a) }) }, h('img', { src, alt: 'รูปโน้ตของงาน', loading: eager ? 'eager' : 'lazy', decoding: 'async' }), h('span.nexp', { 'aria-hidden': 'true', html: ic('expand') })), when);
  }
  // โน้ตตัวอักษร (0.38): สั้น = ตัวใหญ่กลางการ์ดแบบโพสต์ข้อความ · ยาว = ตัวเล็กลงอ่านสบาย
  const txt = (a.text || '').trim(), lines = txt.split('\n').length;
  const ls = noteLines(txt), off = leadLines(a.text), hasCk = ls.some(l => l.ck); // 0.57 เช็กลิสต์ → แสดงเป็นรายการมีช่องติ๊ก
  const size = hasCk ? 'sz-s' : txt.length <= 36 && lines <= 2 ? 'sz-l' : txt.length <= 110 && lines <= 4 ? 'sz-m' : 'sz-s';
  // ข้อความสั้นตัวใหญ่: ตัดบรรทัดตรงช่องว่างเท่านั้น (เบราว์เซอร์ตัดคำไทยกลางวลี เช่น "อย่า / ลืม")
  const body = size === 'sz-l' ? txt.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : h('span.nw', w)) : txt;
  // 0.56.4 แตะโน้ตข้อความ = แก้ (เดิมแตะแล้วไม่มีอะไรเกิดขึ้น) · ลากปัดไม่นับเป็นแตะ
  let p0 = null;
  return h('div.nitem.sticky.' + tilt + '.' + size, { role: 'button', tabindex: '0', 'aria-label': 'แก้โน้ตนี้',
    onpointerdown: e => { p0 = [e.clientX, e.clientY]; },
    onclick: e => { if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 8) return; editNote(a); },
    onkeydown: e => { if (e.key === 'Enter') editNote(a); } },
    h('div.ntxt', hasCk ? ls.map((l, i) => l.ck ? h('div.nck' + (l.on ? '.on' : ''), { role: 'checkbox', 'aria-checked': String(l.on), onclick: e => { e.stopPropagation(); if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 8) return; toggleLine(a, i + off); } }, h('i', { 'aria-hidden': 'true' }), l.text) : h('div', l.text || '\u00a0')) : size === 'sz-l' ? h('p.nline', body) : txt.split('\n').map(l => h('div.nl', l ? l.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : h('span.nw', w)) : '\u00a0'))), when);
}
export function miniOf(a, w = 96, hgt = 128, cls = '') {
  const k = w / MINI_W;
  return h('div.mini' + cls, { style: { width: w + 'px', height: hgt + 'px' }, 'aria-hidden': 'true' },
    h('div.mini-in', { style: { width: MINI_W + 'px', height: Math.round(hgt / k) + 'px', transform: `scale(${k})` } }, noteEl(a)));
}
/** รูปเต็มจอ + ซูม (0.34.1 · เพื่อนบอก "ซูมไม่ได้"): สองนิ้วถ่าง/หุบ · แตะสองครั้ง = ซูม/คืน · ซูมแล้วลากเลื่อนดู · ล้อเมาส์ · +/-
 *  แตะครั้งเดียวตอนไม่ได้ซูม = ปิด · คืน img (เปลี่ยน src เป็นรูปเต็มทีหลังได้) */
export function viewPhoto(src, alt = 'รูปโน้ตของงาน', { actions = [] } = {}) {
  const img = h('img', { src, alt, draggable: 'false' });
  const box = h('div.viewer', { role: 'dialog', 'aria-label': 'รูปเต็มจอ · ใช้สองนิ้วซูม' }, img,
    h('button.fab', { 'aria-label': 'ปิด', html: ic('close'), onclick: e => { e.stopPropagation(); close(); } }),
    actions.length ? h('div.vacts', actions.map(x => h('button', { type: 'button', onclick: e => { e.stopPropagation(); x.run(close, { img, btn: e.currentTarget }); }, html: ic(x.icon) + `<span>${x.label}</span>` }))) : '');
  const MAX = 6;
  let z = 1, x = 0, y = 0;
  const pts = new Map();
  let g = null, lastTap = 0, tapTimer = 0;
  const center = (cx, cy) => [cx - innerWidth / 2, cy - innerHeight / 2];
  const apply = (anim = false) => {
    if (z <= 1.01) { z = 1; x = 0; y = 0; }
    const ex = Math.max(0, (img.offsetWidth * z - innerWidth) / 2), ey = Math.max(0, (img.offsetHeight * z - innerHeight) / 2);
    x = Math.max(-ex, Math.min(ex, x)); y = Math.max(-ey, Math.min(ey, y));
    img.style.transition = anim ? 'transform .22s ease-out' : 'none';
    img.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    box.classList.toggle('zoomed', z > 1);
  };
  const zoomAt = (nz, cx, cy, anim) => {
    nz = Math.max(1, Math.min(MAX, nz));
    const [px, py] = center(cx, cy);
    x = px - (px - x) * nz / z; y = py - (py - y) * nz / z; z = nz;
    apply(anim);
  };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('.fab, .vacts')) return;
    try { box.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const t = two(); g = { kind: 'pinch', d0: t.d, z0: z, p: center(t.mx, t.my).map((c, i) => (c - (i ? y : x)) / z) }; }
    else if (pts.size === 1) g = { kind: 'pan', sx: e.clientX, sy: e.clientY, x0: x, y0: y, t: Date.now(), moved: false };
  });
  box.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g?.kind === 'pinch' && pts.size >= 2) {
      const t = two(), [cx, cy] = center(t.mx, t.my);
      z = Math.max(1, Math.min(MAX, g.z0 * t.d / g.d0)); x = cx - z * g.p[0]; y = cy - z * g.p[1];
      apply();
    } else if (g?.kind === 'pan') {
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (Math.hypot(dx, dy) > 8) g.moved = true;
      if (z > 1 && g.moved) { x = g.x0 + dx; y = g.y0 + dy; apply(); }
    }
  });
  const up = e => {
    if (!pts.delete(e.pointerId)) return;
    if (g?.kind === 'pinch') { if (pts.size === 1) { const [p] = pts.values(); g = { kind: 'pan', sx: p.x, sy: p.y, x0: x, y0: y, t: 0, moved: true }; } else g = null; apply(true); return; }
    if (g?.kind !== 'pan' || pts.size) return;
    const tap = !g.moved && Date.now() - g.t < 350; g = null;
    if (!tap || e.type === 'pointercancel') return;
    if (Date.now() - lastTap < 300) { // แตะสองครั้ง
      clearTimeout(tapTimer); lastTap = 0;
      if (z > 1) { z = 1; apply(true); } else zoomAt(2.5, e.clientX, e.clientY, true);
      return;
    }
    lastTap = Date.now();
    if (z === 1) tapTimer = setTimeout(close, 300); // รอดูว่าจะแตะซ้ำไหม
  };
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  box.addEventListener('wheel', e => { e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY); }, { passive: false });
  const onKey = e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === '+' || e.key === '=') zoomAt(z * 1.5, innerWidth / 2, innerHeight / 2, true);
    else if (e.key === '-') zoomAt(z / 1.5, innerWidth / 2, innerHeight / 2, true);
  };
  const onResize = () => apply();
  // ปุ่มย้อนกลับของเครื่อง = ปิดรูป (ไม่ใช่ย้อนหน้าข้างใต้แล้วรูปค้างบนจอ)
  const close = (fromPop = false) => {
    if (!box.isConnected) return;
    offBack();
    if (fromPop !== true) dropBack('viewer');
    clearTimeout(tapTimer); leave(box); document.removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize);
  };
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', onResize);
  document.body.append(box);
  pushBack({ viewer: 1 });
  const offBack = onBack(() => { if (!box.isConnected) return false; close(true); return true; }, 'viewer');
  return img;
}
