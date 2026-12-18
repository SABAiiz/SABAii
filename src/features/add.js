// เพิ่มงาน 4 แบบ (พิมพ์ · พูด · แนบรูป · ถ่ายรูป) → หน้าตรวจสอบ → บันทึก
// + เพิ่มโน้ตให้งาน · แก้ไขงาน · ดูรูปเต็มจอ
// กฎ: ไม่เดาเวลาเมื่อผู้ใช้ไม่ได้บอก (สเปก 3.1) · กดบันทึกซ้ำต้องไม่ได้งานซ้ำ · ข้อความที่พิมพ์ค้างต้องถามก่อนทิ้ง (สเปก 3)
import { h, ic, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, busy } from '../ui/kit.js';
import { draftsFromText } from '../domain/parse.js';
import { TYPES, newId } from '../domain/tasks.js';
import { pickImage, prepareImage } from './images.js';
import { openNoteEditor, noteLines, toggleLine } from './noteedit.js';
import { app, S, subj, task, today, dueInfo, fullTitle, notesOf, urlOf, visibleSubjects } from './shared.js';
import { badge } from '../ui/kit.js';
import { addDaysYMD, fromYMD, relDay, DOW_SHORT } from '../domain/dates.js';
import { targetRow, sendToRoom, shareExisting } from './share.js';
import { aiReady, aiDrafts } from './ai.js';

const typeOptions = sel => Object.entries(TYPES).map(([k, v]) => h('option', { value: k, selected: k === sel }, v));

async function getImage(camera, live = false) {
  // 0.34 เปิดจากปุ่มลัด (ยังไม่มีการแตะหน้าจอ) → ช่องเลือกไฟล์เปิดเองไม่ได้ → กล้องในแอป
  const f = live ? await (await import('./camera.js')).liveCamera() : await pickImage({ camera });
  if (!f) return null;
  try { return await prepareImage(f, { withThumbnail: true }); } catch (e) { toast(e.message); return null; }
}

/* ---------- ชิปเลือกเร็ว (แทนช่องกรอก) ---------- */
const nameShort = s => s.name.replace(/^ภาษา/, '');
/** ชิปวิชา: แตะเลือก · แตะซ้ำ = ไม่ระบุ */
export function subjChips(sel, onPick) {
  return h('div.qchips', { role: 'group', 'aria-label': 'วิชา' }, visibleSubjects().map(s =>
    h('button.qchip', { type: 'button', 'aria-pressed': String(s.id === sel), style: { '--c': s.color }, onclick: () => onPick(s.id === sel ? null : s.id) }, nameShort(s))));
}
/** ชิปวัน: วันนี้ · พรุ่งนี้ · 5 วันถัดไป · เลือกวัน (ปฏิทิน) · ไม่มีวันส่ง */
export function dayChips(sel, onPick) {
  const td = today(), days = Array.from({ length: 7 }, (_, i) => addDaysYMD(td, i));
  const label = (d, i) => i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : `${DOW_SHORT[fromYMD(d).getDay()]} ${fromYMD(d).getDate()}`;
  const other = sel && !days.includes(sel);
  // iPhone: เปิดปฏิทินแล้วเครื่องใส่ "วันนี้" ให้เอง + ยิง change ทุกครั้งที่แตะวัน → ถ้าวาดชิปใหม่ทันที ปฏิทินปิดก่อนได้เลื่อนไปสัปดาห์อื่น
  // จึงจำค่าไว้ก่อน แล้วค่อยใช้ตอนปฏิทินปิด (blur) · เบราว์เซอร์ที่ปิดตัวเลือกแล้ว (ไม่ focus) ใช้ทันที
  let picked = null;
  const commit = () => { const v = picked; picked = null; if (v && v !== sel) onPick(v); };
  const pick = h('input.qdate', { type: 'date', min: td, max: addDaysYMD(td, 365), value: other ? sel : '', 'aria-label': 'เลือกวันอื่น',
    onchange: e => { picked = e.target.value || null; if (document.activeElement !== e.target) commit(); },
    onblur: commit });
  return h('div.qchips', { role: 'group', 'aria-label': 'วันส่ง' },
    days.map((d, i) => h('button.qchip', { type: 'button', 'aria-pressed': String(d === sel), onclick: () => onPick(d === sel ? null : d) }, label(d, i))),
    h('label.qchip.qpick', { 'aria-pressed': String(!!other) }, h('span', { html: ic('cal') }), other ? relDay(sel, td) : 'วันอื่น', pick));
}
export const dueText = d => {
  const t = { due_date: d.due_date, due_time: d.due_time, type: d.type };
  return d.due_date ? dueInfo(t).text : 'ไม่มีวันส่ง';
};
/** ปีแปลก ๆ (เช่นพิมพ์ปีผิดในช่องวันที่) ไม่รับ */
export const sane = ymd => !ymd || (ymd >= addDaysYMD(today(), -366) && ymd <= addDaysYMD(today(), 3 * 366)) ? ymd : null;

/** 0.50 iPhone ยกคีย์บอร์ดให้เฉพาะ focus ที่เกิด "ในจังหวะแตะ" — แต่กล่องพิมพ์สร้างหลัง await จึงพลาดจังหวะ (ต้องแตะซ้ำ)
 *  ทางแก้: focus ช่องชั่วคราวทันทีตอนแตะ (คีย์บอร์ดขึ้นแล้ว) แล้วค่อยย้าย focus ไปช่องจริง — iPhone ยอมให้ย้ายระหว่างช่องพิมพ์โดยคีย์บอร์ดไม่ลง
 *  ต้องเรียกก่อน await แรกเสมอ · คืนฟังก์ชันส่งต่อ focus + ลบช่องชั่วคราว */
function holdKeyboard() {
  const tmp = h('input', { 'aria-hidden': 'true', tabindex: '-1', autocomplete: 'off',
    style: { position: 'fixed', left: '0', bottom: '0', width: '1px', height: '1px', opacity: '0', border: '0', padding: '0', fontSize: '16px' } }); // 16px = iPhone ไม่ซูมหน้า
  document.body.append(tmp);
  tmp.focus({ preventScroll: true });
  return el => { if (el?.isConnected && document.activeElement === tmp) el.focus({ preventScroll: true }); tmp.remove(); };
}

/** เพิ่มงานแบบเร็ว: พิมพ์ → เห็นผลทันที → แตะชิปแก้ → บันทึก (ไม่มีหน้าตรวจสอบแยก) · kind: text · photo · camera · voice (→ listen.js) · shortcut: เปิดจากปุ่มลัดบนหน้าจอโฮม */
export async function addTask(kind = 'text', preset = '', { shortcut = false, room = null, ai = false, file = null } = {}) {
  const handOff = kind === 'text' && !shortcut ? holdKeyboard() : null; // ปุ่มลัดไม่มีการแตะ → ยกคีย์บอร์ดเองไม่ได้อยู่แล้ว
  if (kind === 'voice') {
    try { return (await import('./listen.js')).listenTask({ room }); }
    catch { toast('เปิดตัวช่วยฟังเสียงไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }
  }
  let img = null;
  if (kind === 'photo' || kind === 'camera') { img = await getImage(kind === 'camera', shortcut && kind === 'camera'); if (!img) return; }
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
  const kOf = i => drafts[i].title + '#' + drafts.slice(0, i).filter(x => x.title === drafts[i].title).length;
  const merged = (d, i) => { const o = ov.get(kOf(i)) || {}; return { ...d, subject_id: o.subject_id !== undefined ? o.subject_id : d.subject_id, due_date: o.due_date !== undefined ? o.due_date : d.due_date, description: o.description !== undefined ? o.description : d.description || '' }; };
  const pickFor = (k, field, v) => { ov.set(k, { ...ov.get(k), [field]: v }); paint(); };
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
        const info = [badge(subj(d.subject_id)), h('div', sameAsTyped ? '' : h('b', d.title), h('small', dueText(d), !d.subject_id ? h('span.qneed', 'เลือกวิชา') : ''),
          many && first && !isOpen ? h('small.qdline', first.replace(/^[•☐☑]\s*/, '')) : '')];
        return h('div.qrow' + (isOpen && many ? '.open' : ''),
          many ? h('button.qmain', { type: 'button', 'aria-expanded': String(isOpen), 'aria-label': `แก้วิชาหรือวันส่งของ "${d.title}"`, onclick: () => { open = isOpen ? null : k; paint(); } }, info) : h('div.qmain', info),
          many ? h('button.iconbtn.qx', { 'aria-label': `ไม่เอา "${d.title}"`, html: ic('close'), onclick: () => { skip.add(i); paint(); } }) : '',
          isOpen ? h('div.qedit', subjChips(d.subject_id, id => pickFor(k, 'subject_id', id)), dayChips(d.due_date, v => pickFor(k, 'due_date', v)),
            detailView(k, d)) : '');
      }).filter(Boolean));
    saveBtn.disabled = !list.length;
    saveBtn.textContent = tg.label(list.length);
  }
  async function save() {
    if (aiWait && !saving) await Promise.race([aiWait, new Promise(r => setTimeout(r, 2500))]).catch(() => {}); // AI กำลังตอบ = รอสั้น ๆ ให้ได้วิชา/วันก่อน
    const items = pending || current().filter(d => d.title).map((d, i) => ({ title: d.title, subject_id: d.subject_id || null, type: d.type || 'homework',
      due_date: sane(d.due_date), due_time: d.due_time || null, description: (d.description || '').trim().slice(0, 2000), source: img ? 'photo' : 'text', draft_key: `${key}-${i}` }));
    if (!items.length || saving) return;
    saving = true; busy(saveBtn, true); ta.disabled = true; preview.inert = true; // 0.52 วงหมุนโผล่ถ้ารอเกิน 0.2 วิ (มีรูป/ส่งเข้าห้อง)
    const first = () => S().tasks.find(t => t.draft_key === items[0].draft_key && !t.deleted_at);
    const roomId = tg.room(), photo = img ? { blob: img.blob, small: img.thumbnail || img.blob } : null;
    try {
      if (!tg.mine()) { closeModal(); toast(`กำลังส่งให้ ${tg.roomName()}…`); return sendToRoom(roomId, items, { photo }); }
      await app.store.addTasks(items);
      const saved = first();
      if (img) await app.store.addAttachment(saved.id, { kind: 'image', blob: img.blob, thumbnail: img.thumbnail, size: img.blob.size, mime_type: img.blob.type });
      if (saved) app.showFresh?.(saved.id);
      closeModal();
      const message = S().dbKind === 'memory' ? 'เก็บงานไว้ชั่วคราวในหน้านี้' : `บันทึก ${items.length} งานแล้ว`;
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
    body: h('div', img ? h('img.preview.small', { src: img.url, alt: 'รูปที่เลือก' }) : '', ta, preview, tg.el),
    foot: saveBtn,
    isDirty: () => !saving && (!!ta.value.trim() || !!img),
    onClose: () => { if (img) URL.revokeObjectURL(img.url); },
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
    catch { toast('เปิดสมุดไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }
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
export async function deletePhoto(a) {
  if (!await confirmBox({ title: 'ลบรูปนี้?', ok: 'ลบ', danger: true })) return false;
  await app.store.removeAttachment(a.id); toast('ลบรูปแล้ว');
  return true;
}

/** แก้ไขงาน: ชื่อ · วิชา · วัน · เวลา ก่อน — ที่เหลือพับไว้ใน "เพิ่มเติม" */
export function editTask(id) {
  const t = task(id); if (!t) return;
  const st = { subject_id: t.subject_id, due_date: t.due_date };
  const title = h('input.field', { id: 'e-title', value: t.title, maxlength: 200, 'aria-label': 'ชื่องาน' });
  const subjBox = h('div'), dayBox = h('div');
  const paintChips = () => {
    subjBox.replaceChildren(subjChips(st.subject_id, v => { st.subject_id = v; paintChips(); }));
    dayBox.replaceChildren(dayChips(st.due_date, v => { st.due_date = v; paintChips(); }));
  };
  paintChips();
  const time = h('input.field', { type: 'time', id: 'e-time', value: t.due_time || '' });
  const type = h('select.field', { id: 'e-type' }, typeOptions(t.type));
  const place = h('input.field', { id: 'e-place', value: t.place || '', placeholder: 'เช่น ห้อง 412' });
  const est = h('input.field', { type: 'number', id: 'e-est', min: 5, step: 5, value: t.est_min ? String(t.est_min) : '', placeholder: 'ไม่ระบุ' });
  const desc = h('textarea.field.short', { id: 'e-desc', placeholder: 'รายละเอียด' }); desc.value = t.description || '';
  const lab = (id2, txt, el) => h('div', h('label.flabel', { for: id2 }, txt), el);
  // 0.53.68 ลบโน้ต = วาดแถบโน้ตใหม่อย่างเดียว (เดิมปิดแล้วเปิดใหม่ → ที่แก้ไว้หายหมด)
  const notesBox = h('div');
  const paintNotes = () => { const notes = notesOf(id); notesBox.replaceChildren(notes.length ? h('div', h('label.flabel', `โน้ต ${notes.length} รายการ`), h('div.strip', notes.map(a => h('div.notewrap', miniOf(a),
    h('button.del', { 'aria-label': 'ลบโน้ตนี้', html: ic('trash'), onclick: async () => {
      if (!await confirmBox({ title: 'ลบโน้ตนี้?', ok: 'ลบ', danger: true })) return;
      await app.store.removeAttachment(a.id); paintNotes();
    } }))))) : ''); };
  paintNotes();
  // 0.53.68 กดกลับ = ถามก่อนถ้าแก้ช่องไหนก็ตาม (เดิมดูแค่ชื่อ → แก้วัน/วิชา/เวลาแล้วหายเงียบ)
  const vals = () => JSON.stringify([title.value.trim(), st.subject_id || null, st.due_date || null, time.value, type.value, place.value.trim(), est.value, desc.value.trim()]);
  const v0 = vals(), dirty = () => vals() !== v0;
  openModal({
    title: 'แก้ไขงาน', isDirty: dirty,
    body: h('div', title,
      h('div.flabel', 'วิชา'), subjBox,
      h('div.flabel', 'วันส่ง'), dayBox,
      lab('e-time', 'เวลา (ไม่ใส่ก็ได้)', time),
      h('details.more-fields', h('summary', 'เพิ่มเติม'),
        h('div.frow', lab('e-type', 'ประเภท', type), lab('e-place', 'สถานที่', place)),
        lab('e-est', 'ใช้เวลาประมาณ (นาที)', est), lab('e-desc', 'รายละเอียด', desc)),
      h('button.list-btn', { onclick: async () => { await app.store.patchTask(id, { pinned_at: t.pinned_at ? null : new Date().toISOString() }); closeModal(); toast(t.pinned_at ? 'เลิกปักหมุดแล้ว' : 'ปักไว้บนสุดแล้ว'); }, html: ic('pin') + `<span>${t.pinned_at ? 'เลิกปักหมุด' : 'ปักไว้บนสุดของงานแนะนำ'}</span>` }),
      // 0.38 งานที่จดไว้แล้ว → ส่งให้ห้อง (การ์ดผูกกับงานนี้ ไม่ซ้ำ)
      app.cloud?.user() ? (String(t.draft_key || '').startsWith('room:') ? h('p.muted.sh-in', '✓ งานนี้อยู่ในห้องแล้ว')
        : h('button.list-btn', { id: 'e-share', onclick: () => { closeModal(); setTimeout(() => shareExisting(t, (opts, go) => openModal({ title: 'ส่งให้ห้องไหน',
          body: h('div.sh-pick', opts.map(([rid, label]) => h('button.list-btn', { onclick: () => { closeModal(); go(rid); } }, h('span.lk', label)))) })), 320); },
          html: ic('users') + '<span>ส่งให้เพื่อนในห้อง</span>' })) : '',
      notesBox),
    foot: [
      h('button.btn.danger', { onclick: async () => {
        if (!await confirmBox({ title: 'ลบงานนี้?', body: 'กู้คืนได้ทันทีจากปุ่ม "เลิกทำ" หลังลบ', ok: 'ลบงาน', danger: true })) return;
        await app.store.removeTask(id); closeModal(); toast('ลบงานแล้ว', { label: 'เลิกทำ', run: () => app.store.restoreTask(id) });
      } }, 'ลบ'),
      h('button.btn.primary', { onclick: async () => {
        if (!title.value.trim()) return toast('ต้องมีชื่องาน');
        await app.store.patchTask(id, { title: title.value.trim(), subject_id: st.subject_id || null, type: type.value, due_date: sane(st.due_date), due_time: time.value || null, place: place.value.trim(), est_min: +est.value || null, description: desc.value.trim() });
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
      h('button.zoom', { 'aria-label': 'ดูรูปเต็มจอ · เปลี่ยนหรือลบรูปได้', onclick: () => viewPhoto(urlOf(a), undefined, { actions: [
        { label: 'เปลี่ยนรูป', icon: 'camera', run: close => { close(); replacePhoto(a); } },
        { label: 'ลบ', icon: 'trash', run: async close => { if (await deletePhoto(a)) close(); } }] }) }, h('img', { src, alt: 'รูปโน้ตของงาน', loading: eager ? 'eager' : 'lazy', decoding: 'async' }), h('span.nexp', { 'aria-hidden': 'true', html: ic('expand') })), when);
  }
  // โน้ตตัวอักษร (0.38): สั้น = ตัวใหญ่กลางการ์ดแบบโพสต์ข้อความ · ยาว = ตัวเล็กลงอ่านสบาย
  const txt = (a.text || '').trim(), lines = txt.split('\n').length;
  const ls = noteLines(txt), hasCk = ls.some(l => l.ck); // 0.57 เช็กลิสต์ → แสดงเป็นรายการมีช่องติ๊ก
  const size = hasCk ? 'sz-s' : txt.length <= 36 && lines <= 2 ? 'sz-l' : txt.length <= 110 && lines <= 4 ? 'sz-m' : 'sz-s';
  // ข้อความสั้นตัวใหญ่: ตัดบรรทัดตรงช่องว่างเท่านั้น (เบราว์เซอร์ตัดคำไทยกลางวลี เช่น "อย่า / ลืม")
  const body = size === 'sz-l' ? txt.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : h('span.nw', w)) : txt;
  // 0.56.4 แตะโน้ตข้อความ = แก้ (เดิมแตะแล้วไม่มีอะไรเกิดขึ้น) · ลากปัดไม่นับเป็นแตะ
  let p0 = null;
  return h('div.nitem.sticky.' + tilt + '.' + size, { role: 'button', tabindex: '0', 'aria-label': 'แก้โน้ตนี้',
    onpointerdown: e => { p0 = [e.clientX, e.clientY]; },
    onclick: e => { if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 8) return; editNote(a); },
    onkeydown: e => { if (e.key === 'Enter') editNote(a); } },
    h('div.ntxt', hasCk ? ls.map((l, i) => l.ck ? h('div.nck' + (l.on ? '.on' : ''), { role: 'checkbox', 'aria-checked': String(l.on), onclick: e => { e.stopPropagation(); if (p0 && Math.hypot(e.clientX - p0[0], e.clientY - p0[1]) > 8) return; toggleLine(a, i); } }, h('i', { 'aria-hidden': 'true' }), l.text) : h('div', l.text || '\u00a0')) : size === 'sz-l' ? h('p.nline', body) : txt.split('\n').map(l => h('div.nl', l ? l.split(/(\s+)/).map(w => /^\s+$/.test(w) ? w : h('span.nw', w)) : '\u00a0'))), when);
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
    clearTimeout(tapTimer); box.remove(); document.removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize);
  };
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', onResize);
  document.body.append(box);
  pushBack({ viewer: 1 });
  onBack(() => { if (!box.isConnected) return false; close(true); return true; });
  return img;
}
