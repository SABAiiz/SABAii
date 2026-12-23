// ปุ่ม "พูด" — 2 โหมด
//   ฉันพูดเอง      : พูดสั้น ๆ ทีละงาน (เหมือนเดิม) · หลายบรรทัด = หลายงาน
//   ครูกำลังสั่งงาน : ฟังยาว ๆ ท้ายคาบ · เบราว์เซอร์หยุดเองตอนเงียบ → ฟังต่อให้จนกว่าจะกดหยุด
//                    แยกงานด้วย tasksFromSpeech · ทุกงานเก็บประโยคที่ครูพูดจริงเป็นโน้ต
// 0.65 เข้าระบบ + ออนไลน์ = AI จัดงานจากที่พูดให้เงียบ ๆ (วิชา วันส่ง รายละเอียด) · ฉันพูดเอง: หยุดพูดแป๊บ · ครูพูด: ตอนหยุดฟัง/กดบันทึก (ไม่ถามทุกประโยค เปลืองโควตา)
//   AI ล้ม/ออฟไลน์ = ตัวแกะในเครื่องแบบเดิม
// ไม่เก็บไฟล์เสียง — Web Speech ของเบราว์เซอร์ถอดเสียงให้ (บน Chrome ส่งเสียงไปถอดที่เซิร์ฟเวอร์ของผู้ผลิตเบราว์เซอร์)
import { h, toast, openModal, closeModal, busy, badge, nameOf, floatLabel } from '../ui/kit.js';
import { draftsFromText } from '../domain/parse.js';
import { tasksFromSpeech, addSpeech } from '../domain/speech.js';
import { newId } from '../domain/tasks.js';
import { startListening, speechEngine } from './voice.js';
import { app, S, subj } from './shared.js';
import { subjChips, dayChips, dueText, sane, quietPaint, leftRows } from './add.js';
import { targetRow, sendToRoom } from './share.js';
import { aiAuto } from './ai.js';

export const MODES = { self: 'ฉันพูดเอง', teacher: 'ครูกำลังสั่งงาน' };
export const listenMode = () => (S().prefs.listen_mode === 'teacher' ? 'teacher' : 'self');
// ฟังต่อไม่ได้แน่ ๆ (ไม่ต้องลองใหม่เอง)
const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'start-failed', 'language-not-supported', 'unsupported',
  'not_granted', 'unavailable', 'dismissed', 'no_gesture', 'rate_limited', 'upstream_error', 'invalid_argument']);
const WHY = {
  'not-allowed': 'ไม่ได้อนุญาตให้ใช้ไมโครโฟน', not_granted: 'ไม่ได้อนุญาตให้ใช้ไมโครโฟน', dismissed: 'ยังไม่ได้อนุญาตไมโครโฟน แตะ "ฟังต่อ" เพื่อลองใหม่',
  'no-speech': 'ไม่ได้ยินเสียง', rate_limited: 'ตอนนี้ฟังไม่ได้ ลองใหม่อีกสักครู่', 'audio-capture': 'เปิดไมโครโฟนไม่ได้',
};
const whyText = err => WHY[err] || 'เครื่องนี้ฟังเสียงไม่ได้';
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export async function listenTask({ room = null } = {}) {
  let mode = listenMode();
  const ta = h('textarea.field.quick', { id: 'add-text', 'aria-label': 'ข้อความที่ได้ยิน · แก้ได้' });
  const segBox = h('div.seg.lmode', { role: 'group', 'aria-label': 'ใครพูด' });
  const status = h('div.lstatus', { 'aria-live': 'polite' });
  const toggleBtn = h('button.btn.ghost.lbtn', { type: 'button', id: 'listen-toggle', onclick: () => (listening ? stop() : listen()) });
  const preview = h('div.qpreview', { 'aria-live': 'polite' });
  const saveBtn = h('button.btn.primary', { id: 'add-save', onclick: () => save() }, 'บันทึก');
  let tg = null; tg = await targetRow({ room, onChange: () => tg && paintSave() }); // 0.38 บันทึกไปที่ งานฉัน / ห้อง
  const key = newId('d');
  const ov = { subject_id: undefined, due_date: undefined }; // ฉันพูดเอง: ชิปที่แตะเอง (งานเดียว)
  let classSubj = null;     // ครูพูด: วิชาของคาบนี้ ใช้กับทุกงาน
  const off = new Set();    // ครูพูด: งานที่ติ๊กออก (จำด้วยประโยคดิบ)
  // prefix = ข้อความในช่องก่อนเสียงที่กำลังฟัง · heard = เสียงทั้งหมดของรอบนี้ · shown = ที่ขึ้นในช่องแล้ว · skip = ที่อยู่ใน prefix แล้ว (ผู้ใช้แก้ไปแล้ว)
  let rec = null, listening = false, userStop = false, prefix = '', heard = '', shown = '', skip = '', composing = false, sending = false, pending = null, startedAt = 0, tick = null, saving = false, restarts = 0, failed = speechEngine() ? '' : 'unsupported';

  const ai = aiAuto({ onResult: () => { if (preview.isConnected && !saving) quiet.paint(); } });
  const said = () => ({ text: ta.value });
  const keyOf = d => d.raw || d.title;
  function current() {
    const opts = { now: new Date(), subjects: S().subjects };
    const r = ai.result(said());
    if (mode === 'teacher') return (r?.drafts.length ? r.drafts : tasksFromSpeech(ta.value, opts)).map(d => ({ ...d, subject_id: classSubj || d.subject_id }));
    const ds = r?.drafts.length ? r.drafts : draftsFromText(ta.value, opts);
    return ds.map(d => (ds.length === 1 ? { ...d,
      subject_id: ov.subject_id !== undefined ? ov.subject_id : d.subject_id,
      due_date: ov.due_date !== undefined ? ov.due_date : d.due_date } : d));
  }
  const chosen = list => (mode === 'teacher' ? list.filter(d => !off.has(keyOf(d))) : list).filter(d => d.title);

  function paintStatus() {
    status.classList.toggle('bad', !listening && !!failed);
    status.replaceChildren(listening ? h('i.ldot') : '', listening ? `กำลังฟัง ${mmss(Date.now() - startedAt)}`
      : failed ? `${whyText(failed)} · พิมพ์หรือวางสิ่งที่ได้ยินแทนได้` : 'หยุดฟังแล้ว');
    toggleBtn.textContent = listening ? 'หยุดฟัง' : 'ฟังต่อ';
    toggleBtn.hidden = !listening && (failed === 'unsupported' || failed === 'unavailable' || failed === 'not_granted' || failed === 'not-allowed');
  }
  function paint() {
    segBox.replaceChildren(...Object.entries(MODES).map(([k, v]) => h('button', { type: 'button', 'aria-pressed': String(k === mode), onclick: () => {
      if (k === mode) return;
      mode = k; off.clear(); app.store.setPref('listen_mode', k, false); paint();
      if (!listening) ai.sched(said(), 0);
      if (k === 'teacher' && !listening && !saving && !failed) listen();
    } }, v)));
    ta.rows = mode === 'teacher' ? 4 : 2;
    ta.placeholder = mode === 'teacher' ? 'เปิดไว้ตอนครูสั่งงาน ข้อความจะขึ้นตรงนี้ · แก้ได้' : 'พูดชื่องาน วิชา และวันส่ง เช่น "คณิต ใบงาน 7 ส่งศุกร์"';
    const list = current();
    if (mode === 'teacher') {
      preview.replaceChildren(
        h('div.lsec', list.length ? `ได้ ${list.length} งาน` : ta.value.trim() ? 'ยังไม่เจองาน รอครูพูดต่อ หรือแก้ข้อความด้านบน' : 'ยังไม่ได้ยินงาน'),
        ...list.map(d => h('label.qrow.lrow' + (off.has(keyOf(d)) ? '.off' : ''),
          h('input', { type: 'checkbox', checked: !off.has(keyOf(d)), 'aria-label': `เก็บงาน ${d.title}`, onchange: e => { e.target.checked ? off.delete(keyOf(d)) : off.add(keyOf(d)); paint(); } }),
          badge(subj(d.subject_id)),
          h('div', h('b', d.title), h('small', d.subject_id ? nameOf(subj(d.subject_id)) + ' · ' : '', dueText(d)), d.raw ? h('span.lquote', `ครูพูด: “${d.raw}”`) : d.description ? h('span.lquote.ldesc', d.description) : ''))),
        list.length ? h('div.lsec', 'วิชาของคาบนี้') : '',
        list.length ? subjChips(classSubj, id => { classSubj = id; paint(); }) : '');
    } else {
      preview.replaceChildren(...list.map(d => h('div.qrow', badge(subj(d.subject_id)), h('div', h('b', d.title), h('small', d.subject_id ? nameOf(subj(d.subject_id)) + ' · ' : '', dueText(d)), d.description ? h('span.lquote.ldesc', d.description) : ''))));
      if (list.length === 1) preview.append(
        subjChips(list[0].subject_id, id => { ov.subject_id = id; paint(); }),
        dayChips(list[0].due_date, d => { ov.due_date = d; paint(); }));
    }
    paintSave(list);
  }
  function paintSave(list = current()) { if (saving) return; const n = (pending || chosen(list)).length; saveBtn.disabled = !n; saveBtn.textContent = tg.label(n); }
  const quiet = quietPaint(preview, paint); // กำลังพิมพ์ชื่อวิชาใหม่ = เสียงที่เข้ามาไม่วาดทับช่อง
  /** 0.91 ใส่เสียงที่ได้ยินต่อท้ายข้อความ ไม่ทับที่ผู้ใช้แก้ไว้ (เดิมคำถัดไปมา ที่แก้ไว้หายหมด) · เคอร์เซอร์อยู่ที่เดิม · คีย์บอร์ดกำลังประกอบคำ = รอก่อน */
  function hear() {
    if (composing) return;
    shown = heard;
    const v = addSpeech(prefix, skip, heard); if (v === ta.value) return;
    const at = document.activeElement === ta && [ta.selectionStart, ta.selectionEnd]; ta.value = v; if (at) ta.setSelectionRange(...at);
    quiet.paint();
  }

  function listen() {
    if (!speechEngine()) { failed = 'unsupported'; paintStatus(); return; }
    userStop = false; listening = true; failed = ''; prefix = ta.value.trim(); heard = shown = skip = '';
    if (!startedAt) startedAt = Date.now();
    clearInterval(tick); tick = setInterval(paintStatus, 1000);
    const r = startListening({
      // ตัวฟังเก่าที่หยุดไปแล้ว (หยุด → ฟังต่อเร็ว ๆ) ส่ง onEnd มาทีหลังได้ → ไม่สนตัวเก่า ไม่งั้นทิ้งตัวใหม่ทั้งที่ไมค์ยังเปิด
      onText: t => { if (rec !== r || pending) return; heard = t; hear(); if (mode === 'self') ai.sched(said(), 1300); },
      onEnd: (t, err) => {
        if (rec !== r) return;
        composing = false; hear(); rec = null;
        if (userStop || saving) return;
        // ครูพูด + เสียงของเบราว์เซอร์: หยุดเองเมื่อเงียบ → ฟังต่อ (dictation ของ claude.ai ฟังยาวได้เอง ไม่ต้องเริ่มใหม่)
        if (mode === 'teacher' && r.engine === 'web' && !(err && FATAL.has(err)) && restarts < 60) { restarts++; return listen(); }
        listening = false; clearInterval(tick);
        if (err && !ta.value.trim()) { failed = err; setTimeout(() => ta.focus(), 50); }
        paintStatus(); ai.sched(said(), 0);
      },
    });
    rec = r;
    paintStatus();
  }
  function stop() { userStop = true; listening = false; clearInterval(tick); rec?.stop(); paintStatus(); if (!saving) ai.sched(said(), 0); }

  async function save() {
    if (saving) return;
    composing = false; hear(); await preview.querySelector('.qnew')?.commit(); quiet.flush();
    saving = true; saveBtn.disabled = true; stop();
    await ai.flush(said(), mode === 'teacher' ? 4000 : 2500); // AI ยังคิดอยู่ = รอแป๊บ (ไม่ทัน = ใช้ตัวแกะในเครื่อง)
    const list = chosen(current());
    const items = pending || list.map((d, i) => ({ title: d.title, subject_id: d.subject_id || null, type: d.type || 'homework', description: d.description || null,
      due_date: sane(d.due_date), due_time: d.due_time || null, source: mode === 'teacher' ? 'teacher' : 'voice', draft_key: `${key}-${i}` }));
    if (!items.length) { saving = false; saveBtn.disabled = false; return; }
    const roomId = tg.room();
    try {
      if (!tg.mine()) { // 0.91 ไม่มีสำเนาในงานฉัน → กล่องปิดเมื่อส่งครบแล้วเท่านั้น
        saveBtn.textContent = `กำลังส่งให้ ${tg.roomName()}…`; busy(saveBtn, true); ta.disabled = true; preview.inert = true;
        sending = true; const left = await sendToRoom(roomId, items); sending = false;
        if (!left.length) return sheet.close(true);
        saving = false; busy(saveBtn, false);
        if (left.length < items.length) { pending = left; preview.replaceChildren(...leftRows(left)); } else if (!pending) { ta.disabled = false; preview.inert = false; }
        return paintSave();
      }
      const saved = await app.store.addTasks(items);
      if (saved[0]) app.showFresh?.(saved[0].id); // 0.22.8: งานใหม่ขึ้นชั้นแรกของหน้าแรกทันที
      if (mode === 'teacher') {
        const when = new Date().toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        for (const t of saved) {
          const d = pending ? null : list[items.findIndex(x => x.draft_key === t.draft_key)];
          const quote = d?.raw || ta.value.trim(); // AI จัดงาน = ไม่มีประโยคแยกต่องาน → เก็บที่ครูพูดทั้งหมด
          if (quote) await app.store.addAttachment(t.id, { kind: 'text', text: `ครูพูด · ${when}\n“${quote.slice(0, 1800)}”` });
        }
      }
      closeModal(true);
      toast(`บันทึก ${saved.length} งานแล้ว${roomId ? ` · กำลังส่งให้ ${tg.roomName()}…` : ''}`, saved[0] && !roomId ? { label: 'ดูโน้ต', run: () => app.openNotes(saved[0].id) } : null);
      if (roomId) sendToRoom(roomId, items, { tasks: items.map(it => saved.find(t => t.draft_key === it.draft_key)) });
    } catch (e) { saving = false; saveBtn.disabled = false; toast(e.message || 'บันทึกไม่สำเร็จ'); }
  }

  ta.addEventListener('input', () => { prefix = ta.value; skip = shown; paint(); ai.sched(said()); });
  ta.addEventListener('compositionstart', () => { composing = true; });
  ta.addEventListener('compositionend', () => { composing = false; prefix = ta.value; skip = shown; setTimeout(hear); });
  const sheet = openModal({
    title: 'พูดงาน',
    body: h('div', segBox, h('div.lbar', status, toggleBtn), floatLabel(ta, 'ข้อความที่ได้ยิน', 'up'), preview, tg.el,
      h('p.lnote', 'ไม่เก็บไฟล์เสียง · เบราว์เซอร์ถอดเสียงให้ (ต้องต่อเน็ต)')),
    foot: saveBtn,
    isDirty: () => (!saving || sending) && !!ta.value.trim(),
    onClose: () => { userStop = true; listening = false; clearInterval(tick); rec?.abort(); ai.stop(); },
  });
  paint();
  listen();
}
