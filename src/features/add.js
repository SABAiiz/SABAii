// เพิ่มงาน 4 แบบ (พิมพ์ · พูด · แนบรูป · ถ่ายรูป) → หน้าตรวจสอบ → บันทึก
// + เพิ่มโน้ตให้งาน · แก้ไขงาน · ดูรูปเต็มจอ
// กฎ: ไม่เดาเวลาเมื่อผู้ใช้ไม่ได้บอก (สเปก 3.1) · กดบันทึกซ้ำต้องไม่ได้งานซ้ำ · ข้อความที่พิมพ์ค้างต้องถามก่อนทิ้ง (สเปก 3)
import { tr, LOCALE } from '../i18n.js';
import { h, ic, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, busy, counter, inlineCheck, floatLabel, leave, popMenu, tapKeys, focusInto, subjText } from '../ui/kit.js';
import { draftsFromText } from '../domain/parse.js';
import { followKeys } from '../domain/textmerge.js';
import { TYPES, newId } from '../domain/tasks.js';
import { pickImage, pickImages, prepareImage, MAX_PICK } from './images.js';
import { openNoteEditor, noteLines, toggleLine } from './noteedit.js';
import { app, S, subj, task, today, dueInfo, fullTitle, notesOf, urlOf, visibleSubjects } from './shared.js';
import { badge, nameOf } from '../ui/kit.js';
/** "ชีววิทยา · " นำหน้าวันส่ง (ป้ายเป็นโลโก้แล้ว ไม่มีตัวหนังสือบอกวิชา) */
const subName = id => { const n = id ? nameOf(subj(id)) : ''; return n ? n + ' · ' : ''; };
import { addDaysYMD, fromYMD, relDay, DOW_SHORT, MONTH_SHORT } from '../domain/dates.js';
import { targetRow, sendToRoom, shareExisting } from './share.js';
import { aiReady, aiDrafts } from './ai.js';
import { timeField, pickDate } from './pickers.js';
import { edgesOf } from '../domain/tone.js';

const typeOptions = sel => Object.entries(TYPES).map(([k, v]) => h('option', { value: k, selected: k === sel }, v));

/** เลือก/ถ่ายรูป → [{ blob, thumbnail, url }] · 0.57.21 ถ่ายรูป = กล้องในแอปเสมอ · 0.93 เลือกได้หลายรูปในทีเดียว */
const getImages = async camera => prepareAll([camera ? await (await import('./camera.js')).liveCamera({ many: true }) : await pickImages()].flat().filter(Boolean));
/** ย่อทีละรูป (ไม่กินหน่วยความจำมือถือ) · รูปที่เปิดไม่ได้ข้ามไปแล้วบอก ไม่ทำให้รูปที่เหลือหาย */
async function prepareAll(files) {
  const all = files.slice(0, MAX_PICK), out = []; let why = '';
  if (all.length > 3) toast(tr`กำลังเตรียม ${all.length} รูป…`);
  for (const f of all) try { out.push(await prepareImage(f, { withThumbnail: true })); } catch (e) { why = e.message || tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`; }
  if (why) toast(out.length ? tr`ใช้ได้ ${out.length} จาก ${all.length} รูป ที่เหลือเปิดไม่ได้หรือใหญ่เกิน 15 MB` : why);
  else if (files.length > all.length) toast(tr`เพิ่มได้ครั้งละ ${MAX_PICK} รูป`);
  return out;
}
const freeImages = imgs => imgs.forEach(im => URL.revokeObjectURL(im.url));
const asPhoto = im => ({ kind: 'image', blob: im.blob, thumbnail: im.thumbnail, size: im.blob.size, mime_type: im.blob.type });
/** เก็บรูปเข้างานตามลำดับ · ล้มกลางทางแล้วลองใหม่ = ไม่เก็บรูปเดิมซ้ำ (im.saved) */
async function savePhotos(taskId, imgs) {
  for (const im of imgs) if (!im.saved) { await app.store.addAttachment(taskId, asPhoto(im)); im.saved = true; await new Promise(r => setTimeout(r, 2)); } // เว้น 2ms: created_at ไม่ซ้ำกัน ลำดับรูปเหมือนกันทุกเครื่อง
}
/** เพิ่มรูปให้งานที่มีอยู่ (กี่รูปก็ได้) · คืนจำนวนที่เก็บแล้ว */
export async function addPhotos(id, camera = false) {
  const imgs = await getImages(camera), n = () => imgs.filter(im => im.saved).length;
  if (!imgs.length || !task(id)) { freeImages(imgs); return 0; }
  try { await savePhotos(id, imgs); toast(imgs.length > 1 ? tr`เพิ่ม ${imgs.length} รูปแล้ว` : tr`เพิ่มรูปแล้ว`); }
  catch (e) { toast(n() ? tr`เก็บได้ ${n()} จาก ${imgs.length} รูป ลองเพิ่มที่เหลืออีกครั้ง` : e.message || tr`บันทึกรูปไม่สำเร็จ`); }
  finally { freeImages(imgs); }
  return n();
}

/* ---------- ชิปเลือกเร็ว (แทนช่องกรอก) ---------- */
const nameShort = s => subjText(s.name).replace(/^ภาษา/, '');
/** 0.53.72 ชิปที่เพิ่งแตะ "เด้ง" (เจ้าของ: "ทำอนิเมชั่น") · ผู้เรียกวาดชิปใหม่ทั้งแถวทุกครั้ง → จำว่าแตะอันไหนไว้ แล้วใส่คลาสตอนวาดใหม่ */
let lastTap = { key: '', at: 0 };
const tapped = (key, fn) => () => { lastTap = { key, at: Date.now() }; fn(); };
const popIf = key => (lastTap.key === key && Date.now() - lastTap.at < 600 ? '.pop' : '');
/** ชิปวิชา: แตะเลือก · แตะซ้ำ = ไม่ระบุ · ท้ายแถว "+ วิชา" พิมพ์ชื่อวิชาใหม่ได้ทันที (เลือกให้เลย) */
export function subjChips(sel, onPick) {
  const row = h('div.qchips', { role: 'group', 'aria-label': tr`วิชา` }, visibleSubjects().map(s =>
    h('button.qchip' + popIf('s:' + s.id), { type: 'button', 'aria-pressed': String(s.id === sel), style: { '--c': s.color }, onclick: tapped('s:' + s.id, () => onPick(s.id === sel ? null : s.id)) }, nameShort(s))));
  const add = h('button.qchip.qadd', { type: 'button', 'aria-label': tr`เพิ่มวิชาใหม่` }, h('span', { html: ic('plus') }), tr`วิชา`);
  add.onclick = () => {
    const inp = h('input.qnew', { maxlength: 40, placeholder: tr`ชื่อวิชา`, 'aria-label': tr`ชื่อวิชาใหม่`, enterkeyhint: 'done' });
    let job = null;
    const finish = ok => (job ||= (async () => {
      const name = inp.value.trim();
      if (!ok || !name) { box.replaceWith(add); return; }
      let s = await app.store.ensureSubject(name);
      if (s.hidden) s = await app.store.updateSubject(s.id, { hidden: false }) || s;
      lastTap = { key: 's:' + s.id, at: Date.now() };
      onPick(s.id);
    })());
    inp.commit = () => finish(true); // 0.91 iPhone แตะปุ่มอื่นแล้วช่องไม่เสียโฟกัส → ปุ่มบันทึกเรียกเก็บชื่อที่พิมพ์ค้างไว้ก่อน
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    inp.onblur = () => finish(true);
    const box = h('span.qchip.qadding', inp, h('button.qok', { type: 'button', 'aria-label': tr`เพิ่มวิชานี้`, html: ic('check'), onpointerdown: e => e.preventDefault(), onclick: () => finish(true) }));
    add.replaceWith(box); inp.focus(); box.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  };
  row.append(add);
  return row;
}
/** 0.91 ส่งเข้าห้องได้บางงาน → ในกล่องเหลือเฉพาะงานที่ยังไม่ได้ส่ง */
export const leftRows = left => [h('p.qcount', tr`ยังไม่ได้ส่ง ${left.length} งาน`), ...left.map(d => h('div.qrow', h('div.qmain', badge(subj(d.subject_id)), h('div', h('b', d.title), h('small', subName(d.subject_id), dueText(d))))))];
/** 0.91 กำลังพิมพ์ชื่อวิชาใหม่/รายละเอียดในแผ่นนี้ = ผลจาก AI หรือเสียงพูดห้ามวาดทับ (เดิมตัวที่พิมพ์หาย วิชาพิมพ์ค้างถูกบันทึก) → วาดหลังออกจากช่อง
 *  คืน { paint: วาดเมื่อว่าง, flush: วาดที่ค้างไว้เลย } */
export function quietPaint(box, paint) {
  let late = false;
  const typing = () => { const a = document.activeElement; return !!a?.matches?.('.qnew, .qdesc') && box.contains(a); };
  const flush = () => { if (late) { late = false; paint(); } };
  box.addEventListener('focusout', () => setTimeout(() => { if (!typing()) flush(); }));
  return { flush, paint: () => { late = true; if (!typing()) flush(); } };
}
/** ชิปวัน: วันนี้ · พรุ่งนี้ · 5 วันถัดไป · เลือกวัน (ปฏิทิน) · ไม่มีวันส่ง */
export function dayChips(sel, onPick, type = 'homework') {
  const td = today(), days = Array.from({ length: 7 }, (_, i) => addDaysYMD(td, i));
  const label = (d, i) => i === 0 ? tr`วันนี้` : i === 1 ? tr`พรุ่งนี้` : `${DOW_SHORT[fromYMD(d).getDay()]} ${fromYMD(d).getDate()}`;
  const other = sel && !days.includes(sel);
  // iPhone: เปิดปฏิทินแล้วเครื่องใส่ "วันนี้" ให้เอง + ยิง change ทุกครั้งที่แตะวัน → ถ้าวาดชิปใหม่ทันที ปฏิทินปิดก่อนได้เลื่อนไปสัปดาห์อื่น
  // จึงจำค่าไว้ก่อน แล้วค่อยใช้ตอนปฏิทินปิด (blur) · เบราว์เซอร์ที่ปิดตัวเลือกแล้ว (ไม่ focus) ใช้ทันที
  // 0.53.72 "วันอื่น" = ปฏิทินของแอปเอง (pickers.js) แทนช่องวันที่ของเบราว์เซอร์
  const openCal = async () => {
    const v = await (await import('./pickers.js')).pickDate({ value: other ? sel : '', min: td, max: addDaysYMD(td, 365) });
    if (v && v !== sel) { lastTap = { key: 'd:other', at: Date.now() }; onPick(v); }
  };
  return h('div.qchips', { role: 'group', 'aria-label': type === 'exam' ? tr`วันสอบ` : type === 'homework' || type === 'project' ? tr`วันส่ง` : tr`วัน` },
    days.map((d, i) => h('button.qchip' + popIf('d:' + d), { type: 'button', 'aria-pressed': String(d === sel), onclick: tapped('d:' + d, () => onPick(d === sel ? null : d)) }, label(d, i))),
    h('button.qchip.qpick' + popIf('d:other'), { type: 'button', 'aria-pressed': String(!!other), 'aria-label': other ? tr`วันส่ง ${relDay(sel, td)} · เปลี่ยนวัน` : tr`เลือกวันอื่นจากปฏิทิน`, onclick: openCal },
      h('span', { html: ic('cal') }), other ? relDay(sel, td) : tr`วันอื่น`));
}
export const dueText = d => {
  const t = { due_date: d.due_date, due_time: d.due_time, type: d.type };
  return d.due_date ? dueInfo(t).text : d.type === 'exam' ? tr`ยังไม่รู้วันสอบ` : d.type === 'activity' || d.type === 'reminder' ? tr`ยังไม่กำหนดวัน` : tr`ไม่มีวันส่ง`;
};
/** ปีแปลก ๆ (เช่นพิมพ์ปีผิดในช่องวันที่) ไม่รับ */
export const sane = ymd => !ymd || (ymd >= addDaysYMD(today(), -366) && ymd <= addDaysYMD(today(), 3 * 366)) ? ymd : null;

/** 0.50 iPhone ยกคีย์บอร์ดให้เฉพาะ focus ที่เกิด "ในจังหวะแตะ" — แต่กล่องพิมพ์สร้างหลัง await จึงพลาดจังหวะ (ต้องแตะซ้ำ)
 *  ทางแก้: focus ช่องชั่วคราวทันทีตอนแตะ (คีย์บอร์ดขึ้นแล้ว) แล้วค่อยย้าย focus ไปช่องจริง — iPhone ยอมให้ย้ายระหว่างช่องพิมพ์โดยคีย์บอร์ดไม่ลง
 *  ต้องเรียกก่อน await แรกเสมอ · คืนฟังก์ชันส่งต่อ focus + ลบช่องชั่วคราว */
function holdKeyboard() {
  const tmp = h('input', { 'aria-hidden': 'true', tabindex: '-1', autocomplete: 'off',
    style: { position: 'fixed', left: '0', bottom: '0', width: '1px', height: '1px', opacity: '0', border: '0', padding: '0', fontSize: '16px' } }); // 16px = iPhone ไม่ซูมหน้า
  tmp._from = document.activeElement; // ปิดกล่องแล้วโฟกัสกลับไปปุ่มที่กดเปิด
  document.body.append(tmp);
  tmp.focus({ preventScroll: true });
  return el => { if (el?.isConnected && document.activeElement === tmp) el.focus({ preventScroll: true }); tmp.remove(); };
}

/** 0.96 ชื่องานที่พิมพ์ค้าง: หน้าโหลดใหม่หรือระบบปิดแอปไปก่อน → เปิดช่องพิมพ์อีกครั้งข้อความยังอยู่
 *  บันทึกแล้วหรือกดทิ้งเอง = ล้าง · แยกตามห้องที่จะส่ง (ข้อความงานฉันไม่ไปโผล่ในช่องของห้อง) · ออกจากระบบ = account.js ล้างให้ */
const draftKey = room => 'sabaii.draft' + (room ? '.' + room : '');
const keepDraft = (k, t) => { if (k) try { t?.trim() ? localStorage.setItem(k, t) : localStorage.removeItem(k); } catch { /* โหมดส่วนตัว */ } };
const oldDraft = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };

/** เพิ่มงานแบบเร็ว: พิมพ์ → เห็นผลทันที → แตะชิปแก้ → บันทึก (ไม่มีหน้าตรวจสอบแยก) · kind: text · photo · camera · voice (→ listen.js) · shortcut: เปิดจากปุ่มลัดบนหน้าจอโฮม */
export async function addTask(kind = 'text', preset = '', { shortcut = false, room = null, ai = false, files = [] } = {}) {
  const handOff = kind === 'text' && !shortcut ? holdKeyboard() : null; // ปุ่มลัดไม่มีการแตะ → ยกคีย์บอร์ดเองไม่ได้อยู่แล้ว
  if (kind === 'voice') {
    try { return (await import('./listen.js')).listenTask({ room }); }
    catch { toast(tr`เปิดตัวช่วยฟังเสียงไม่สำเร็จ ลองอีกครั้ง`); return; }
  }
  let imgs = [];
  if (kind === 'photo' || kind === 'camera') { imgs = await getImages(kind === 'camera'); if (!imgs.length) return; }
  if (kind === 'file') imgs = await prepareAll(files); // 0.61 รูปที่แชร์มาจากแอปอื่น
  // 0.56.4 เจ้าของ: ข้อความตัวอย่าง/คำอธิบายในช่อง "ดู AI" → ช่องพิมพ์แบบแอปทั่วไป: คำเดียว ไม่มีตัวอย่าง (ยังวางทั้งก้อนจาก LINE ได้เหมือนเดิม)
  const ta = h('textarea.field.quick', { id: 'add-text', rows: 2, 'aria-label': tr`งานที่ต้องทำ`, placeholder: imgs.length ? tr`ชื่องาน (ไม่ใส่ก็ได้)` : tr`ชื่องาน` });
  const dk = imgs.length ? '' : draftKey(room); // มีรูปมาด้วย = ไม่จำ (รูปหายไปแล้ว เหลือแต่ชื่อจะงง)
  ta.value = preset || (dk && kind === 'text' ? oldDraft(dk) : '');
  // 0.50 ชิปที่ผู้ใช้แตะเลือกเอง แยกตามงาน
  const ov = new Map();
  const preview = h('div.qpreview', { 'aria-live': 'polite' });
  const key = newId('d');
  let drafts = [], rows = [], saving = false, sending = false, photoSent = false, pending = null, open = null; // open = กุญแจงานที่กางชิปอยู่ (แยกได้หลายงาน กางได้ทีละงาน)
  const showDesc = new Set(); // 0.61 งานที่กด "+ รายละเอียด" แล้ว
  const skip = new Set(); // 0.39 แยกได้หลายงาน แตะ ✕ ตัดข้อที่ไม่ใช่งานออก (พิมพ์ต่อ = เริ่มใหม่)
  const saveBtn = h('button.btn.primary', { id: 'add-save', onclick: () => save() }, tr`บันทึก`);
  let tg = null;
  try { tg = await targetRow({ room, onChange: () => tg && paintSave() }); } // 0.38 บันทึกไปที่ งานฉัน / ห้อง
  catch (e) { handOff?.(null); throw e; } // เปิดกล่องไม่ได้ = อย่าทิ้งช่องชั่วคราวค้างไว้

  // 0.91 กุญแจประจำแถว ตามแถวไปแม้แก้ชื่องาน (เดิมใช้ชื่องานเป็นกุญแจ → แก้ชื่อแล้ววิชา/วันส่ง/รายละเอียดที่เลือกไว้หาย)
  const kOf = i => rows[i][0];
  const merged = (d, i) => { const o = ov.get(kOf(i)) || {}; return { ...d, subject_id: o.subject_id !== undefined ? o.subject_id : d.subject_id, due_date: o.due_date !== undefined ? o.due_date : d.due_date, description: o.description !== undefined ? o.description : d.description || '', type: o.type || d.type || 'homework' }; };
  const pickFor = (k, field, v) => { ov.set(k, { ...ov.get(k), [field]: v }); paint(); };
  const current = () => drafts.map(merged).filter((d, i) => drafts.length === 1 || !skip.has(kOf(i)));
  // 0.61 AI จัดงานเงียบ ๆ เบื้องหลัง (เจ้าของ: ปุ่ม AI/ขั้นตอนที่ AI แต่ง "ดูเป็น AI" · ข้อความซ้ำสองที่ · ต้องกดอีกจังหวะ)
  //   หยุดพิมพ์ ~1 วิ / แชร์มา / มีรูป → ถาม AI → เติมวิชา · วันส่ง · ประเภท · รายละเอียด ให้เอง ไม่มีปุ่ม ไม่มีป้าย AI
  //   งานเดียว = ชื่อตามที่พิมพ์เอง (ไม่เปลี่ยนคำของผู้ใช้) · หลายงาน (วางทั้งก้อนจาก LINE) = แยกตาม AI
  //   ชิปที่แตะเลือกเองชนะ AI เสมอ · ออฟไลน์/ยังไม่เข้าระบบ/AI ล้ม = ตัวแกะในเครื่องอย่างเดียว เงียบ ๆ
  let aiList = null, aiFor = '', aiTimer = 0, aiSeq = 0, aiWait = null;
  let fromElse = ai && !!preset.trim(); // 0.65 ข้อความจากแชท/แชร์มา = ใช้ชื่องานที่ AI สรุป · พิมพ์แก้เองเมื่อไหร่ = กลับไปใช้คำของผู้ใช้
  const aiCache = new Map();
  const aiKey = () => ta.value.trim() + (imgs[0] ? '#img' + imgs[0].url : ''); // อ่านจากรูปแรก · เปลี่ยนรูปแรก = อ่านใหม่
  function schedAI(delay = 1100) {
    clearTimeout(aiTimer);
    if (!aiReady() || saving) return;
    const t = ta.value.trim();
    if (!imgs.length && [...t].length < 3) return;
    aiTimer = setTimeout(() => { aiWait = runAI(); }, delay);
  }
  async function runAI() {
    const k = aiKey(), seq = ++aiSeq;
    if (k === aiFor) return;
    let r = aiCache.get(k);
    if (!r) {
      try { r = await aiDrafts({ text: ta.value.trim(), image: imgs[0] ? { blob: imgs[0].blob, thumb: imgs[0].thumbnail } : null }); aiCache.set(k, r); }
      catch { return; }
    }
    if (seq !== aiSeq || aiKey() !== k || saving || !preview.isConnected || !r.drafts.length) return;
    const local = draftsFromText(ta.value, { now: new Date(), subjects: S().subjects });
    const one = !fromElse && r.drafts.length === 1 && local.length <= 1 && local[0]?.title, a = r.drafts[0], l = local[0] || {};
    // งานเดียว: ชื่อของผู้ใช้ · ช่องที่ AI ไม่รู้ ใช้ที่ตัวแกะในเครื่องอ่านได้
    aiList = one ? [{ ...a, title: l.title, subject_id: a.subject_id || l.subject_id || null, due_date: a.due_date || l.due_date || null, due_time: a.due_time || l.due_time || null, type: a.type !== 'homework' ? a.type : l.type || 'homework', description: [l.description, a.description].filter(Boolean).join('\n') }] : r.drafts;
    aiFor = k;
    quiet.paint();
  }
  const detailEdit = (k, d) => {
    const area = h('textarea.field.qdesc', { rows: Math.min(8, Math.max(2, (d.description || '').split('\n').length + 1)), maxlength: 2000, 'aria-label': tr`รายละเอียดของ "${d.title}"` });
    area.value = d.description || '';
    area.addEventListener('input', () => { ov.set(k, { ...ov.get(k), description: area.value }); });
    return area;
  };
  // รายละเอียด: ตัวหนังสือธรรมดาใต้ชิป (แตะ = แก้) · ยังไม่มี = ลิงก์ตัวหนังสือ "+ รายละเอียด"
  const detailView = (k, d) => showDesc.has(k) ? detailEdit(k, d)
    : d.description?.trim() ? h('button.qdesc-v', { type: 'button', 'aria-label': tr`แก้รายละเอียด`, onclick: () => { showDesc.add(k); paint(); preview.querySelector('.qdesc')?.focus(); } },
        d.description.trim().split('\n').filter(l => l.trim()).slice(0, 6).map(l => h('span', l.trim())))
    : h('button.qmore', { type: 'button', onclick: () => { showDesc.add(k); paint(); preview.querySelector('.qdesc')?.focus(); } }, tr`+ รายละเอียด`);
  // 0.97 พิมพ์แล้วเปลี่ยนแค่ชื่อ = แก้ตัวหนังสือที่เดิม · เดิมลบแล้วสร้างปุ่มวิชา/วันส่งใหม่ทั้งแถวทุกตัวอักษร เครื่องช้าพิมพ์แล้วสะดุด
  let drawn = { sig: '', rows: [] };
  function paint() {
    drafts = (aiFor === aiKey() && aiList) || draftsFromText(ta.value, { now: new Date(), subjects: S().subjects });
    if (!drafts.length && imgs.length) drafts = [{ title: tr`งานจากรูป`, subject_id: null, type: 'homework', due_date: null, due_time: null }];
    if (drafts.length) rows = followKeys(rows, drafts.map(d => d.title), () => newId('r')); else if (rows.length > 1) rows = [];
    const list = current(), many = drafts.length > 1, cut = drafts.length - list.length;
    if (!many) open = drafts.length ? kOf(0) : null; // งานเดียว = กางชิปไว้ตลอด (แบบเดิม)
    else if (!drafts.some((d, i) => !skip.has(kOf(i)) && kOf(i) === open)) open = null;
    const same = d => !many && d.title === ta.value.trim(); // งานเดียวที่ชื่อ = ที่พิมพ์ → ไม่โชว์ชื่อซ้ำอีกที่
    const shown = drafts.map((raw, i) => ({ k: kOf(i), d: merged(raw, i) })).filter(x => !(many && skip.has(x.k)));
    const sig = JSON.stringify([today(), many, list.length, cut, visibleSubjects().map(s => [s.id, nameShort(s), s.color]),
      shown.map(({ k, d }) => [k, k === open, same(d), d.subject_id, subName(d.subject_id), d.due_date, dueText(d), d.type, d.description, showDesc.has(k)])]); // ทุกอย่างที่วาด ยกเว้นชื่องาน
    if (shown.length && sig === drawn.sig && drawn.rows.every(r => r.el.parentNode === preview)) { drawn.rows.forEach((r, i) => r.name(shown[i].d.title)); return paintSave(); }
    const rowsNow = [];
    preview.replaceChildren(
      ...(many ? [h('p.qcount', tr`แยกได้ ${list.length} งาน` + (cut ? tr` · ตัดออก ${cut}` : '') + tr` · แตะงานเพื่อแก้วิชา/วันส่ง`)] : []),
      ...shown.map(({ k, d }) => {
        const isOpen = k === open;
        const first = (d.description || '').split('\n').find(l => l.trim()) || '';
        const title = same(d) ? '' : h('b', d.title);
        const info = [badge(subj(d.subject_id)), h('div', title, h('small', subName(d.subject_id), dueText(d), !d.subject_id && (d.type === 'homework' || d.type === 'exam' || d.type === 'project') ? h('span.qneed', tr`เลือกวิชา`) : ''),
          many && first && !isOpen ? h('small.qdline', first.replace(/^[•☐☑]\s*/, '')) : '')];
        const main = many ? h('button.qmain', { type: 'button', 'aria-expanded': String(isOpen), onclick: () => { open = isOpen ? null : k; paint(); } }, info) : h('div.qmain', info);
        const no = many ? h('button.iconbtn.qx', { html: ic('close'), onclick: () => { skip.add(k); paint(); } }) : '', desc = isOpen ? detailView(k, d) : '';
        const el = h('div.qrow' + (isOpen && many ? '.open' : ''), main, no,
          isOpen ? h('div.qedit', subjChips(d.subject_id, id => pickFor(k, 'subject_id', id)), dayChips(d.due_date, v => pickFor(k, 'due_date', v), d.type), desc) : '');
        const name = t => {
          if (title && title.textContent !== t) title.textContent = t;
          if (many) { main.setAttribute('aria-label', tr`แก้วิชาหรือวันส่งของ "${t}"`); no.setAttribute('aria-label', tr`ไม่เอา "${t}"`); }
          if (desc.matches?.('.qdesc')) desc.setAttribute('aria-label', tr`รายละเอียดของ "${t}"`);
        };
        name(d.title); rowsNow.push({ el, name });
        return el;
      }));
    drawn = { sig, rows: rowsNow };
    paintSave();
  }
  // ---- รูปที่แนบ: ✕ เอาออก · + เพิ่มอีก ----
  const strip = h('div.qimgs'), stripNote = h('p.qimgs-n', { hidden: true });
  function paintImgs() {
    strip.hidden = !imgs.length && kind === 'text';
    strip.replaceChildren(...imgs.map((im, i) => h('div.qimg', h('img', { src: im.url, alt: tr`รูปที่ ${i + 1}` }),
      h('button.qimg-x', { type: 'button', 'aria-label': tr`เอารูปที่ ${i + 1} ออก`, html: ic('close'), onclick: () => { URL.revokeObjectURL(im.url); imgs = imgs.filter(x => x !== im); paintImgs(); paint(); if (!i) schedAI(0); } }))),
      imgs.length < MAX_PICK ? h('button.qimg-add', { type: 'button', 'aria-label': tr`เพิ่มรูปอีก`, html: ic('plus'), onclick: moreImgs }) : '');
    paintSave();
  }
  async function moreImgs() {
    const had = imgs.length, got = await getImages(false); if (!preview.isConnected || saving) return freeImages(got);
    freeImages(got.splice(MAX_PICK - had)); imgs = [...imgs, ...got]; paintImgs(); paint(); if (!had) schedAI(0);
    strip.scrollTo({ left: strip.scrollWidth, behavior: 'smooth' });
  }
  function paintStripNote() {
    const t = imgs.length < 2 ? '' : tg.room() ? (tg.mine() ? tr`เพื่อนในห้องเห็นรูปแรกรูปเดียว ที่เหลืออยู่ในงานของคุณ` : tr`ส่งเข้าห้องได้รูปแรกรูปเดียว`) : aiReady() ? tr`อ่านชื่องานกับวันส่งจากรูปแรก` : '';
    if (stripNote.hidden !== !t) stripNote.hidden = !t; if (stripNote.textContent !== t) stripNote.textContent = t;
  }
  function paintSave() { paintStripNote(); if (saving) return; const n = (pending || current()).length; if (saveBtn.disabled !== !n) saveBtn.disabled = !n; const word = tg.label(n); if (saveBtn.textContent !== word) saveBtn.textContent = word; }
  const quiet = quietPaint(preview, paint);
  async function save() {
    if (saving) return;
    await preview.querySelector('.qnew')?.commit(); quiet.flush();
    if (aiWait && !saving) await Promise.race([aiWait, new Promise(r => setTimeout(r, 2500))]).catch(() => {}); // AI กำลังตอบ = รอสั้น ๆ ให้ได้วิชา/วันก่อน
    const items = pending || current().filter(d => d.title).map((d, i) => ({ title: d.title, subject_id: d.subject_id || null, type: d.type || 'homework',
      due_date: sane(d.due_date), due_time: d.due_time || null, description: (d.description || '').trim().slice(0, 2000), source: imgs.length ? 'photo' : 'text', draft_key: `${key}-${i}` }));
    if (!items.length || saving) return;
    const roomOnly = !tg.mine(); if (roomOnly) saveBtn.textContent = tr`กำลังส่งให้ ${tg.roomName()}…`;
    saving = true; busy(saveBtn, true); ta.disabled = true; preview.inert = strip.inert = true; // 0.52 วงหมุนโผล่ถ้ารอเกิน 0.2 วิ (มีรูป/ส่งเข้าห้อง)
    const first = () => S().tasks.find(t => t.draft_key === items[0].draft_key && !t.deleted_at);
    const roomId = tg.room(), photo = imgs[0] && !photoSent ? { blob: imgs[0].blob, small: imgs[0].thumbnail || imgs[0].blob } : null; // การ์ดในห้องมีได้รูปเดียว
    try {
      if (roomOnly) { // 0.91 ไม่มีสำเนาในงานฉัน → กล่องปิดเมื่อส่งครบแล้วเท่านั้น ส่งไม่ได้ = ข้อความยังอยู่ กดส่งใหม่ได้
        sending = true; const left = await sendToRoom(roomId, items, { photo }); sending = false;
        if (!left.length) return sheet.close(true);
        saving = false; busy(saveBtn, false);
        if (left.length < items.length) { pending = left; photoSent = true; ta.value = left.map(d => d.title).join('\n'); keepDraft(dk, ta.value); preview.replaceChildren(...leftRows(left)); } else if (!pending) { ta.disabled = false; preview.inert = strip.inert = false; }
        return paintSave();
      }
      await app.store.addTasks(items); keepDraft(dk, '');
      const saved = first();
      if (saved) await savePhotos(saved.id, imgs);
      if (saved) app.showFresh?.(saved.id);
      closeModal();
      const message = S().dbKind === 'memory' ? tr`เก็บงานไว้ชั่วคราวในหน้านี้` : tr`บันทึก ${items.length} งานแล้ว`;
      toast(roomId ? tr`${message} · กำลังส่งให้ ${tg.roomName()}…` : message, saved && !roomId ? { label: tr`ดูโน้ต`, run: () => app.openNotes(saved.id) } : null);
      if (roomId) sendToRoom(roomId, items, { photo, tasks: items.map(it => S().tasks.find(t => t.draft_key === it.draft_key && !t.deleted_at)) });
      // 0.50 เพิ่งจดงานที่มีวันส่ง = จังหวะที่ "เตือนก่อนส่ง" มีเหตุผล → ถามแจ้งเตือนตอนนี้ (ครั้งเดียวต่อเครื่อง · รอข้อความลอยแสดงก่อน)
      const dated = S().tasks.filter(t => t.due_date && t.due_date >= today() && !t.deleted_at && items.some(it => it.draft_key === t.draft_key));
      if (dated.length) setTimeout(() => import('./notify.js').then(m => m.askNotify({ title: dated[0].title, ids: dated.map(t => t.id) })).catch(() => {}), 1500);
    } catch (e) {
      saving = false; busy(saveBtn, false);
      if (first()) {
        pending = items;
        saveBtn.textContent = tr`ลองบันทึกอีกครั้ง`;
        toast(tr`บันทึกได้บางส่วน ลองอีกครั้งเพื่อบันทึกส่วนที่เหลือ`);
      } else {
        ta.disabled = false; preview.inert = strip.inert = false;
        toast(e.message || tr`บันทึกไม่สำเร็จ`);
      }
    }
  }
  ta.addEventListener('input', () => { fromElse = false; skip.clear(); keepDraft(dk, ta.value); paint(); schedAI(); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } });
  const sheet = openModal({
    title: (imgs.length ? tr`งานจากรูป` : tr`พิมพ์งาน`) + (room && tg.room() ? ` · ${tg.roomName()}` : ''),
    body: h('div', strip, stripNote, floatLabel(ta, imgs.length ? tr`ชื่องาน (ไม่ใส่ก็ได้)` : tr`ชื่องาน`), preview, tg.el),
    foot: saveBtn,
    isDirty: () => (!saving || sending) && (!!ta.value.trim() || !!imgs.length),
    onClose: forced => { freeImages(imgs); if (!forced || saving) keepDraft(dk, ''); }, // กดทิ้งเอง/บันทึกแล้ว = ล้าง · กล่องอื่นมาแทน = เก็บไว้
  });
  paint(); paintImgs();
  // แชร์มาจาก LINE/แอปโน้ต (ข้อความยาวหลายบรรทัด) หรือรูปใบงาน = ให้ AI อ่านเลย ไม่ต้องกดเอง
  if (aiReady() && (imgs.length || (ai && preset.trim()))) { schedAI(0); if (handOff) handOff(null); sheet.box.focus({ preventScroll: true }); return; } // แชร์มา/รูป = ถาม AI ทันที
  if (handOff) handOff(ta); // คีย์บอร์ดค้างอยู่จากตอนแตะ → ย้ายไปช่องจริงทันที ไม่ต้องรอกล่องเลื่อนขึ้นเสร็จ
  else setTimeout(() => ta.focus(), 320);
}

/** เพิ่มโน้ตให้งาน: photo · camera · text · voice · pick (ให้เลือก) */
export async function addNote(id, kind) {
  const t = task(id); if (!t) return;
  if (kind === 'pick') {
    openModal({ title: tr`เพิ่มโน้ต`, body: h('div.pills.col',
      h('button.pill', { onclick: () => addNote(id, 'camera'), html: ic('camera') + tr`ถ่ายรูป` }),
      h('button.pill', { onclick: () => addNote(id, 'photo'), html: ic('img') + tr`เลือกรูป` }),
      h('button.pill', { onclick: () => addNote(id, 'text'), html: ic('text') + tr`จดข้อความ` }),
      h('button.pill', { onclick: () => addNote(id, 'voice'), html: ic('mic') + tr`พูดเป็นข้อความ` }),
      h('button.pill', { onclick: () => addNote(id, 'book'), html: ic('notebook') + tr`สมุด` })) });
    return;
  }
  if (kind === 'book') { // 0.11.1: หน้าในสมุด → โน้ตของงานนี้
    let sketch;
    try { sketch = await import('./sketch.js'); }
    catch { toast(tr`เปิดสมุดไม่สำเร็จ ลองอีกครั้ง`); return; }
    const { writeForTask, pickPageForTask } = sketch;
    const any = S().pages.some(p => !p.cover);
    if (!any) { closeModal(); writeForTask(t); return; }
    openModal({ title: tr`โน้ตจากสมุด`, body: h('div.pills.col',
      h('button.pill', { onclick: () => { closeModal(); writeForTask(t); }, html: ic('edit') + tr`เขียนหน้าใหม่` }),
      h('button.pill', { onclick: () => { closeModal(); setTimeout(() => pickPageForTask(t), 320); }, html: ic('notebook') + tr`เลือกหน้าที่มีอยู่` })) });
    return;
  }
  if (kind === 'photo' || kind === 'camera') {
    closeModal();
    await addPhotos(id, kind === 'camera');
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
  const word = a.kind === 'image' ? tr`รูป` : tr`โน้ต`;
  if (a.has_blob && !a.blob && !await confirmBox({ title: tr`ลบ${word}นี้?`, body: tr`รูปนี้ยังโหลดมาที่เครื่องนี้ไม่เสร็จ ลบแล้วกู้คืนไม่ได้`, ok: tr`ลบ`, danger: true })) return false;
  const gone = await app.store.removeAttachment(a.id); after?.();
  toast(tr`ลบ${word}แล้ว`, gone && !(gone.has_blob && !gone.blob) ? { label: tr`เลิกทำ`, run: async () => {
    try { await app.store.restoreAttachment(gone); after?.(); } catch (e) { toast(e.message || tr`คืน${word}ไม่สำเร็จ`); }
  } } : null, { gone: word });
  return true;
}
/** แก้โน้ตข้อความ (แตะการ์ดโน้ต / บรรทัดในแผ่นล่าง) */
export function editNote(a) {
  if (a && task(a.task_id)) openNoteEditor(a.task_id, a);
}

/** 0.56.4 รูปโน้ต: เปลี่ยนรูป (ตำแหน่งเดิมในแถว) · ลบ */
export async function replacePhoto(a) {
  const f = await pickImage(), [img] = f ? await prepareAll([f]) : []; if (!img) return;
  try {
    const n = await app.store.addAttachment(a.task_id, asPhoto(img));
    await app.store.updateAttachment(n.id, { created_at: a.created_at }); // อยู่ที่เดิมในแถวโน้ต
    await app.store.removeAttachment(a.id);
    toast(tr`เปลี่ยนรูปแล้ว`);
  } catch (e) { toast(e.message || tr`บันทึกรูปไม่สำเร็จ`); }
  finally { URL.revokeObjectURL(img.url); }
}
export const deletePhoto = a => dropNote(a);

/** 0.53.72 "เพิ่มเติม" กาง/พับแบบลื่น (เดิม <details> โผล่ทันที) · ความสูงเลื่อนด้วย grid-template-rows 0fr → 1fr */
function moreFields(...kids) {
  const body = h('div.mf-body', { id: 'e-more', hidden: true }, h('div.mf-in', ...kids));
  const btn = h('button.mf-btn', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'e-more', onclick: () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    if (open) { body.hidden = false; void body.offsetHeight; body.classList.add('open'); } // บังคับวาดก่อน → transition ทำงาน (rAF ไม่วิ่งในแท็บพื้นหลัง)
    else { body.classList.remove('open'); setTimeout(() => { if (btn.getAttribute('aria-expanded') === 'false') body.hidden = true; }, 320); }
  } }, h('span.mf-chev', { 'aria-hidden': 'true' }), tr`เพิ่มเติม`);
  return h('div.more-fields2', btn, body);
}
/** 0.53.72 ปักหมุด: แถวมีหมุดจริง + สวิตช์ · กดแล้วหมุด "ปัก" ลงทันที ไม่ปิดกล่อง (เจ้าของ: "ให้มีตัวปักหมุด") */
function pinRow(id, t) {
  let on = !!t.pinned_at;
  const row = h('button.pin-row', { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: async () => {
    on = !on; row.setAttribute('aria-checked', String(on)); row.classList.remove('stick'); void row.offsetWidth; if (on) row.classList.add('stick');
    sub.textContent = on ? tr`อยู่บนสุดของงานแนะนำ` : tr`แตะเพื่อปักไว้บนสุด`;
    try { await app.store.patchTask(id, { pinned_at: on ? new Date().toISOString() : null }); t.pinned_at = on ? 'x' : null; }
    catch { on = !on; row.setAttribute('aria-checked', String(on)); toast(tr`ปักหมุดไม่สำเร็จ`); }
  } });
  const sub = h('small', on ? tr`อยู่บนสุดของงานแนะนำ` : tr`แตะเพื่อปักไว้บนสุด`);
  row.append(h('span.pin-ic', { 'aria-hidden': 'true' }, h('span.pin-head', { html: ic('pin') }), h('i.pin-dot')),
    h('span.pin-tx', h('b', tr`ปักหมุดงานนี้`)), h('span.pin-sw', { 'aria-hidden': 'true' }, h('i')));
  return row;
}
/* ---- 0.57.14 ทางลัดของงาน: ใช้ร่วมกันทั้งปัดแถว (หน้าแรก) · กดค้าง/⋯ (คลัง) · หน้าแก้ไขงาน ---- */
export async function dropTask(id) {
  const here = location.hash === '#/task/' + encodeURIComponent(id); if (here) app.leaving = id; // 0.91 ลบจากหน้างาน = กลับคลัง (เดิมค้างที่ "ไม่เจองานนี้")
  try { await app.store.removeTask(id); } catch (e) { app.leaving = null; throw e; }
  toast(tr`ลบงานแล้ว`, { label: tr`เลิกทำ`, run: () => app.store.restoreTask(id) }, { gone: tr`งาน` });
  if (here) setTimeout(() => { app.leaving = null; if (location.hash === '#/task/' + encodeURIComponent(id)) task(id) ? app.refresh() : document.querySelector('.kp-back')?.click(); }, 340); // รอกล่อง/เมนูถอยประวัติเสร็จก่อน
}
/** 0.93 งาน → รูปสลิป ส่งให้คนที่ไม่มีแอปได้ (ไม่ต้องเข้าสู่ระบบ) */
export const slipTask = id => import('./slip.js').then(m => m.openSlip(id), () => toast(tr`เปิดหน้าการ์ดไม่ได้ ลองใหม่อีกครั้ง`));
const shareTask = t => shareExisting(t, (opts, go) => openModal({ title: tr`ส่งให้ห้องไหน`,
  body: h('div.sh-pick', opts.map(([rid, label]) => h('button.list-btn', { onclick: () => { closeModal(); go(rid); } }, h('span.lk', label)))) }));
/** เลื่อนวันส่ง: เลือกวันในปฏิทินแล้วบันทึกเลย · งานที่เลยกำหนด = ปฏิทินเปิดที่วันนี้ */
export async function moveDue(id) {
  const t = task(id); if (!t) return;
  const was = t.due_date || null, d = await pickDate({ value: was && was >= today() ? was : '', min: today(), title: tr`เลื่อนวันส่ง` });
  if (!d || d === was) return;
  await app.store.patchTask(id, { due_date: d });
  const x = fromYMD(d);
  toast(tr`เลื่อนไปส่ง ${DOW_SHORT[x.getDay()]} ${x.getDate()} ${MONTH_SHORT[x.getMonth()]} แล้ว`, { label: tr`เลิกทำ`, run: () => app.store.patchTask(id, { due_date: was }) });
}
/** extra = [[ไอคอน, ข้อความ, ทำอะไร]] ต่อท้ายแก้ไข/ปักหมุด (คลังใส่ เลื่อนขึ้น/ลง) */
export function taskMenu(id, extra = [], at = null) {
  const t = task(id); if (!t) return;
  const item = (icon, label, fn, cls = '') => h('button.list-btn' + cls, { type: 'button', onclick: () => { closeModal(); setTimeout(fn, 300); } }, h('span.mi', { html: ic(icon) }), h('span.lk', label));
  const pin = async () => {
    const was = t.pinned_at || null;
    try { await app.store.patchTask(id, { pinned_at: was ? null : new Date().toISOString() }); toast(was ? tr`เลิกปักหมุดแล้ว` : tr`ปักหมุดแล้ว อยู่บนสุดของงานแนะนำ`, { label: tr`เลิกทำ`, run: () => app.store.patchTask(id, { pinned_at: was }) }); }
    catch { toast(tr`ปักหมุดไม่สำเร็จ`); }
  };
  if (at) return popMenu({ at, title: t.title, items: [ // 0.57.24 กางจากปุ่ม ⋯ ของการ์ดใบนั้นเลย
    ['edit', tr`แก้ไข`, () => editTask(id)], t.status !== 'done' && ['pin', t.pinned_at ? tr`เลิกปักหมุด` : tr`ปักหมุด`, pin], ...extra, ['share', tr`แชร์เป็นการ์ด`, () => slipTask(id)],
    app.cloud?.user() && !String(t.draft_key || '').startsWith('room:') && ['users', tr`ส่งให้เพื่อนในห้อง`, () => shareTask(t)], ['trash', tr`ลบงาน`, () => dropTask(id), '.danger']] });
  openModal({ title: t.title, label: tr`เมนูของงาน`, body: h('div.mlist.tmenu',
    item('edit', tr`แก้ไข`, () => editTask(id)),
    t.status === 'done' ? '' : item('pin', t.pinned_at ? tr`เลิกปักหมุด` : tr`ปักหมุด`, pin),
    extra.map(([icon, label, fn]) => item(icon, label, fn)),
    item('share', tr`แชร์เป็นการ์ด`, () => slipTask(id)),
    app.cloud?.user() && !String(t.draft_key || '').startsWith('room:') ? item('users', tr`ส่งให้เพื่อนในห้อง`, () => shareTask(t)) : '',
    item('trash', tr`ลบงาน`, () => dropTask(id), '.dangertext')) });
}
/** แก้ไขงาน: ชื่อ · วิชา · วัน · เวลา ก่อน — ที่เหลือพับไว้ใน "เพิ่มเติม" */
export function editTask(id) {
  const t = task(id); if (!t) return;
  const st = { subject_id: t.subject_id, due_date: t.due_date };
  const title = h('input.field', { id: 'e-title', value: t.title, maxlength: 200, 'aria-label': tr`ชื่องาน` });
  const titleOk = inlineCheck(title, v => v.trim() ? '' : tr`ต้องมีชื่องาน`);
  const subjBox = h('div'), dayBox = h('div');
  const paintChips = () => {
    subjBox.replaceChildren(subjChips(st.subject_id, v => { st.subject_id = v; paintChips(); }));
    dayBox.replaceChildren(dayChips(st.due_date, v => { st.due_date = v; paintChips(); }));
  };
  paintChips();
  const time = timeField({ id: 'e-time', value: t.due_time || '', label: tr`เวลาส่ง` }); // 0.53.72 นาฬิกาของแอปเอง
  const type = h('select.field', { id: 'e-type' }, typeOptions(t.type));
  const place = h('input.field', { id: 'e-place', value: t.place || '', placeholder: '' });
  const est = h('input.field', { type: 'number', autocomplete: 'off', id: 'e-est', min: 5, step: 5, value: t.est_min ? String(t.est_min) : '', placeholder: '' });
  const desc = h('textarea.field.short', { id: 'e-desc' }); desc.value = t.description || '';
  // 0.53.68 ลบโน้ต = วาดแถบโน้ตใหม่อย่างเดียว (เดิมปิดแล้วเปิดใหม่ → ที่แก้ไว้หายหมด)
  const notesBox = h('div');
  const paintNotes = () => { const notes = notesOf(id); notesBox.replaceChildren(notes.length ? h('div', h('label.flabel', tr`โน้ต ${notes.length} รายการ`), h('div.strip', notes.map(a => h('div.notewrap', miniOf(a),
    h('button.del', { 'aria-label': tr`ลบโน้ตนี้`, html: ic('trash'), onclick: async () => {
      await dropNote(a, paintNotes);
    } }))))) : ''); };
  paintNotes();
  // 0.53.68 กดกลับ = ถามก่อนถ้าแก้ช่องไหนก็ตาม (เดิมดูแค่ชื่อ → แก้วัน/วิชา/เวลาแล้วหายเงียบ)
  const vals = () => JSON.stringify([title.value.trim(), st.subject_id || null, st.due_date || null, time.value, type.value, place.value.trim(), est.value, desc.value.trim()]);
  const v0 = vals(), dirty = () => vals() !== v0;
  openModal({
    title: tr`แก้ไขงาน`, isDirty: dirty,
    body: h('div', floatLabel(title, tr`ชื่องาน`), titleOk.err, counter(title),
      h('div.flabel', tr`วิชา`), subjBox,
      h('div.flabel', tr`วันส่ง`), dayBox,
      floatLabel(time, tr`เวลาส่ง`),
      moreFields(h('div.frow', floatLabel(type, tr`ประเภท`), floatLabel(place, tr`สถานที่`)),
        floatLabel(est, tr`ใช้เวลากี่นาที`), floatLabel(desc, tr`รายละเอียด`)),
      pinRow(id, t),
      h('button.list-btn', { id: 'e-slip', type: 'button', onclick: async () => { if (await closeModal(false) !== false) setTimeout(() => slipTask(id), 320); }, html: ic('share') + tr`<span>แชร์เป็นการ์ด</span>` }),
      // 0.38 งานที่จดไว้แล้ว → ส่งให้ห้อง (การ์ดผูกกับงานนี้ ไม่ซ้ำ)
      app.cloud?.user() ? (String(t.draft_key || '').startsWith('room:') ? h('div.sh-in', { role: 'status' }, h('span', { html: ic('check') }), h('b', tr`งานนี้อยู่ในห้องแล้ว`), h('small', tr`เพื่อนในห้องเห็นงานนี้ด้วย`))
        : h('button.list-btn', { id: 'e-share', onclick: async () => { if (await closeModal(false) !== false) setTimeout(() => shareTask(t), 320); }, // 0.96 แก้ค้างอยู่ = ถามก่อน (เดิมปิดเลย ที่แก้หาย)
         
          html: ic('users') + tr`<span>ส่งให้เพื่อนในห้อง</span>` })) : '',
      notesBox),
    foot: [
      h('button.btn.danger', { onclick: async () => {
        // 0.57.13 ลบเลย แล้วกด "เลิกทำ" ได้ (เดิมถามก่อนทั้งที่กู้คืนได้อยู่แล้ว)
        await dropTask(id); closeModal();
      } }, tr`ลบ`),
      h('button.btn.primary', { onclick: async () => {
        if (!titleOk.ok()) return;
        await app.store.patchTask(id, { title: title.value.trim(), subject_id: st.subject_id || null, type: type.value, due_date: sane(st.due_date), due_time: time.value || null, place: place.value.trim(), est_min: +est.value || null, description: desc.value.trim() });
        closeModal(); toast(tr`บันทึกแล้ว`);
      } }, tr`บันทึก`)],
  });
}

/** ภาพย่อโน้ตแบบ Canva: วาดโน้ตจริงขนาดเต็ม (กว้าง 300) แล้วย่อทั้งแผ่น */
const MINI_W = 300;
/** การ์ดโน้ต 1 ใบ · ใช้กับ notes.map(noteEl) ได้ตรง ๆ (all = โน้ตทั้งหมดของงาน → ป้ายบอก "1/3") */
/** 0.99.37 สีขอบของรูป อ่านครั้งเดียวต่อรูป (อ่านไม่ได้ = null → ใช้พื้นเบลอเดิม) */
const edges = new Map();
function photoEdges(img) {
  const k = img.dataset.key || img.src; if (edges.has(k)) return edges.get(k);
  let e = null;
  try { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, 48, 48); e = edgesOf(x.getImageData(0, 0, 48, 48).data, 48); } catch {}
  if (edges.size > 200) edges.clear(); edges.set(k, e); return e;
}
/** สัดส่วนจริงของรูป → กล่องรูป (ไอแพดใช้คิดความกว้าง) · .rd = วางเสร็จแล้ว ค่อยให้ความกว้างขยับแบบมีท่า */
export function fitPhoto(img) {
  const box = img.closest('.nph'); if (!box || !img.naturalWidth) return;
  box.style.setProperty('--ar', (img.naturalWidth / img.naturalHeight).toFixed(4));
  const it = box.closest('.nitem.photo'), e = it && !it.closest('.mini-in') && photoEdges(img);
  if (e) { for (const k of ['top', 'bottom', 'edge']) it.style.setProperty('--e-' + k, e[k]); it.classList.add('ed'); it.classList.toggle('flat', e.flat); it.classList.toggle('light', e.light); }
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('rd')));
}
export function noteEl(a, i = 0, all = null, eager = false) {
  const tilt = i % 2 ? 'tilt-r' : 'tilt-l';
  if (a.kind === 'page') {
    const holder = h('div.nitem.empty.' + tilt, h('p.muted', tr`กำลังเปิดหน้าในสมุด…`));
    import('./sketch.js').then(({ pageNoteEl }) => {
      if (holder.isConnected) holder.replaceWith(pageNoteEl(a, tilt, all?.length > 1 ? h('b.ncount', `${i + 1}/${all.length}`) : null));
    }, () => { holder.textContent = tr`เปิดหน้าในสมุดไม่ได้`; });
    return holder;
  }
  const d = new Date(a.created_at);
  // ป้ายวันที่สั้นลง (0.38): ไอคอนบอกอยู่แล้วว่าจด/ถ่าย → เหลือ "28 พ.ย. · 19:40"
  const when = h('span.ntag', { html: ic(a.kind === 'text' ? 'text' : 'camera'), title: `${a.kind === 'text' ? tr`จดเมื่อ` : tr`ถ่ายเมื่อ`} ${d.toLocaleString(LOCALE)}` },
    `${d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`,
    all?.length > 1 ? h('b.ncount', `${i + 1}/${all.length}`) : '');
  if (a.kind === 'image') {
    // รูปเต็มกรอบ (ตัดขอบส่วนเกิน · เจ้าของสั่ง 26 พ.ย.) — แตะเพื่อดูทั้งใบไม่ตัดขอบ
    const src = urlOf(a, true);
    return h('div.nitem.photo.' + tilt, { style: { '--src': `url("${src}")` } },
      h('i.nblur', { 'aria-hidden': 'true' }), h('div.nph', h('button.zoom', { 'aria-label': tr`ดูรูปเต็มจอ · เปลี่ยนหรือลบรูปได้`, onclick: () => viewPhoto(urlOf(a), undefined, { actions: [
        { label: tr`เปลี่ยนรูป`, icon: 'camera', run: close => { close(); replacePhoto(a); } },
        { label: tr`ลบ`, icon: 'trash', run: async close => { if (await deletePhoto(a)) close(); } }] }) }, h('img', { src, 'data-key': src, alt: tr`รูปโน้ตของงาน`, loading: eager ? 'eager' : 'lazy', decoding: 'async', ...(urlOf(a) !== src ? { 'data-full': urlOf(a) } : {}),
        onload: e => fitPhoto(e.target) }), h('span.nexp', { 'aria-hidden': 'true', html: ic('expand') })), when)); // 0.98 ป้ายกับปุ่มขยายเกาะตัวรูป
  }
  // โน้ตตัวอักษร (0.38): สั้น = ตัวใหญ่กลางการ์ดแบบโพสต์ข้อความ · ยาว = ตัวเล็กลงอ่านสบาย
  const txt = (a.text || '').trim(), lines = txt.split('\n').length;
  const ls = noteLines(txt), hasCk = ls.some(l => l.ck); // 0.57 เช็กลิสต์ → แสดงเป็นรายการมีช่องติ๊ก
  const size = hasCk ? 'sz-s' : txt.length <= 36 && lines <= 2 ? 'sz-l' : txt.length <= 110 && lines <= 4 ? 'sz-m' : 'sz-s';
  // ข้อความสั้นตัวใหญ่: ตัดบรรทัดตรงช่องว่างเท่านั้น (เบราว์เซอร์ตัดคำไทยกลางวลี เช่น "อย่า / ลืม")
  const body = size === 'sz-l' ? txt.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : h('span.nw', w)) : txt;
  // 0.56.4 แตะโน้ตข้อความ = แก้ (เดิมแตะแล้วไม่มีอะไรเกิดขึ้น) · ลากปัดไม่นับเป็นแตะ
  let p0 = null;
  // 0.96 โน้ตที่มีช่องติ๊ก: ตัวกระดาษไม่เป็นปุ่ม (ปุ่มซ้อนช่องติ๊ก โปรแกรมอ่านจออ่านไม่ถึง) · แก้โน้ตด้วยแป้นพิมพ์ได้จากแผ่นล่าง
  const tick = i => async e => { e?.stopPropagation(); await toggleLine(a, i); requestAnimationFrame(() => [...document.querySelectorAll(`[data-ck="${a.id}-${i}"]`)].find(x => !x.closest('[inert]'))?.focus({ preventScroll: true })); };
  return h('div.nitem.sticky.' + tilt + '.' + size, { ...(hasCk ? { role: 'group', 'aria-label': tr`โน้ต` } : { role: 'button', tabindex: '0', 'aria-label': tr`แก้โน้ตนี้`, onkeydown: tapKeys(() => editNote(a)) }),
    onpointerdown: e => { p0 = [e.clientX, e.clientY]; },
    onclick: e => { if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 8) return; editNote(a); } },
    h('div.ntxt', hasCk ? ls.map((l, i) => l.ck ? h('div.nck' + (l.on ? '.on' : ''), { role: 'checkbox', tabindex: '0', 'aria-checked': String(l.on), 'data-ck': `${a.id}-${i}`, onkeydown: tapKeys(tick(i)), onclick: e => { e.stopPropagation(); if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 8) return; toggleLine(a, i); } }, h('i', { 'aria-hidden': 'true' }), l.text) : h('div', l.text || '\u00a0')) : size === 'sz-l' ? h('p.nline', body) : txt.split('\n').map(l => h('div.nl', l ? l.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : h('span.nw', w)) : '\u00a0'))), when);
}
export function miniOf(a, w = 96, hgt = 128, cls = '') {
  const k = w / MINI_W;
  return h('div.mini' + cls, { style: { width: w + 'px', height: hgt + 'px' }, 'aria-hidden': 'true' },
    h('div.mini-in', { inert: true, style: { width: MINI_W + 'px', height: Math.round(hgt / k) + 'px', transform: `scale(${k})` } }, noteEl(a)));
}
/** รูปเต็มจอ + ซูม (0.34.1 · เพื่อนบอก "ซูมไม่ได้"): สองนิ้วถ่าง/หุบ · แตะสองครั้ง = ซูม/คืน · ซูมแล้วลากเลื่อนดู · ล้อเมาส์ · +/-
 *  แตะครั้งเดียวตอนไม่ได้ซูม = ปิด · คืน img (เปลี่ยน src เป็นรูปเต็มทีหลังได้) */
export function viewPhoto(src, alt = tr`รูปโน้ตของงาน`, { actions = [] } = {}) {
  const img = h('img', { src, alt, draggable: 'false' });
  const box = h('div.viewer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`รูปเต็มจอ · ใช้สองนิ้วซูม` }, img,
    h('button.fab', { 'aria-label': tr`ปิด`, html: ic('close'), onclick: e => { e.stopPropagation(); close(); } }),
    actions.length ? h('div.vacts', actions.map(x => h('button', { type: 'button', onclick: e => { e.stopPropagation(); x.run(close); }, html: ic(x.icon) + `<span>${x.label}</span>` }))) : '');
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
    if (fromPop !== true) dropBack('viewer');
    clearTimeout(tapTimer); refocus(); leave(box); document.removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize);
  };
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', onResize);
  document.body.append(box); const refocus = focusInto(box);
  pushBack({ viewer: 1 });
  onBack(() => { if (!box.isConnected) return false; close(true); return true; });
  return img;
}
