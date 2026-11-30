// ปุ่ม "พูด" — 2 โหมด
//   ฉันพูดเอง      : พูดสั้น ๆ ทีละงาน (เหมือนเดิม) · หลายบรรทัด = หลายงาน
//   ครูกำลังสั่งงาน : ฟังยาว ๆ ท้ายคาบ · เบราว์เซอร์หยุดเองตอนเงียบ → ฟังต่อให้จนกว่าจะกดหยุด
//                    แยกงานด้วย tasksFromSpeech · ทุกงานเก็บประโยคที่ครูพูดจริงเป็นโน้ต
// ไม่เก็บไฟล์เสียง — Web Speech ของเบราว์เซอร์ถอดเสียงให้ (บน Chrome ส่งเสียงไปถอดที่เซิร์ฟเวอร์ของผู้ผลิตเบราว์เซอร์)
import { h, toast, openModal, closeModal, badge } from '../ui/kit.js';
import { draftsFromSpokenText, tasksFromSpeech } from '../domain/speech.js';
import { newId } from '../domain/tasks.js';
import { startListening, speechEngine, canRestartSpeech } from './voice.js';
import { app, S, subj } from './shared.js';
import { subjChips, dayChips, dueText, sane } from './add.js';

export const MODES = { self: 'ฉันพูดเอง', teacher: 'ครูกำลังสั่งงาน' };
export const listenMode = () => (S().prefs.listen_mode === 'teacher' ? 'teacher' : 'self');
const WHY = {
  'not-allowed': 'ไม่ได้อนุญาตให้ใช้ไมโครโฟน', not_granted: 'ไม่ได้อนุญาตให้ใช้ไมโครโฟน', dismissed: 'ยังไม่ได้อนุญาตไมโครโฟน — แตะ "ฟังต่อ" เพื่อลองใหม่',
  'no-speech': 'ไม่ได้ยินเสียง', rate_limited: 'ตอนนี้ฟังไม่ได้ ลองใหม่อีกสักครู่', 'audio-capture': 'เปิดไมโครโฟนไม่ได้',
  network: 'การเชื่อมต่อถอดเสียงขาดหาย — แตะ “ฟังต่อ” เมื่อเชื่อมต่อแล้ว',
  no_gesture: 'แตะ “ฟังต่อ” เพื่อเปิดไมโครโฟน',
};
const whyText = err => WHY[err] || 'เครื่องนี้ฟังเสียงไม่ได้';
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export function listenTask() {
  let mode = listenMode();
  const ta = h('textarea.field.quick', { id: 'add-text', 'aria-label': 'ข้อความที่ได้ยิน · แก้ได้' });
  const segBox = h('div.seg.lmode', { role: 'group', 'aria-label': 'ใครพูด' });
  const status = h('div.lstatus', { 'aria-live': 'polite' });
  const toggleBtn = h('button.btn.ghost.lbtn', { type: 'button', id: 'listen-toggle', onclick: () => (listening ? stop() : listen()) });
  const preview = h('div.qpreview', { 'aria-live': 'polite' });
  const editor = h('div', segBox, h('div.lbar', status, toggleBtn), ta, preview);
  const saveBtn = h('button.btn.primary', { id: 'add-save', onclick: () => save() }, 'บันทึก');
  const key = newId('d');
  const ov = { subject_id: undefined, due_date: undefined }; // ฉันพูดเอง: ชิปที่แตะเอง (งานเดียว)
  let classSubj = null;     // ครูพูด: วิชาของคาบนี้ ใช้กับทุกงาน
  const off = new Set();    // ครูพูด: งานที่ติ๊กออก (จำด้วยประโยคดิบ)
  let rec = null, listening = false, startedAt = 0, tick = null, saving = false, restarts = 0, failed = speechEngine() ? '' : 'unsupported';
  let pending = null;

  function current() {
    const opts = { now: new Date(), subjects: S().subjects };
    if (mode === 'teacher') return tasksFromSpeech(ta.value, opts).map(d => ({ ...d, subject_id: classSubj || d.subject_id }));
    const ds = draftsFromSpokenText(ta.value, opts);
    return ds.map(d => (ds.length === 1 ? { ...d,
      subject_id: ov.subject_id !== undefined ? ov.subject_id : d.subject_id,
      due_date: ov.due_date !== undefined ? ov.due_date : d.due_date } : d));
  }
  const chosen = list => (mode === 'teacher' ? list.filter(d => !off.has(d.raw)) : list).filter(d => d.title);

  function paintStatus() {
    status.classList.toggle('bad', !listening && !!failed);
    status.replaceChildren(listening ? h('i.ldot') : '', listening ? `กำลังฟัง ${mmss(Date.now() - startedAt)}`
      : failed ? `${whyText(failed)} · พิมพ์หรือวางสิ่งที่ได้ยินแทนได้` : 'หยุดฟังแล้ว');
    toggleBtn.textContent = listening ? 'หยุดฟัง' : 'ฟังต่อ';
    toggleBtn.disabled = !!rec && !listening;
    toggleBtn.hidden = !listening && (failed === 'unsupported' || failed === 'unavailable' || failed === 'not_granted' || failed === 'not-allowed');
  }
  function paint() {
    segBox.replaceChildren(...Object.entries(MODES).map(([k, v]) => h('button', { type: 'button', 'aria-pressed': String(k === mode), onclick: () => {
      if (k === mode) return;
      mode = k; off.clear(); app.store.setPref('listen_mode', k, false); paint();
      if (k === 'teacher' && !listening && !saving && !failed) listen();
    } }, v)));
    ta.rows = mode === 'teacher' ? 4 : 2;
    ta.placeholder = mode === 'teacher' ? 'เปิดไว้ตอนครูสั่งงาน ข้อความจะขึ้นตรงนี้ · แก้ได้' : 'พูดชื่องาน วิชา และวันส่ง เช่น "คณิต ใบงาน 7 ส่งศุกร์"';
    const list = current();
    if (mode === 'teacher') {
      preview.replaceChildren(
        h('div.lsec', list.length ? `ได้ ${list.length} งาน` : ta.value.trim() ? 'ยังไม่เจองาน — รอครูพูดต่อ หรือแก้ข้อความด้านบน' : 'ยังไม่ได้ยินงาน'),
        ...list.map(d => h('label.qrow.lrow' + (off.has(d.raw) ? '.off' : ''),
          h('input', { type: 'checkbox', checked: !off.has(d.raw), 'aria-label': `เก็บงาน ${d.title}`, onchange: e => { e.target.checked ? off.delete(d.raw) : off.add(d.raw); paint(); } }),
          badge(subj(d.subject_id)),
          h('div', h('b', d.title), h('small', dueText(d)), h('span.lquote', `ครูพูด: “${d.raw}”`)))),
        list.length ? h('div.lsec', 'วิชาของคาบนี้') : '',
        list.length ? subjChips(classSubj, id => { classSubj = id; paint(); }) : '');
    } else {
      preview.replaceChildren(...list.map(d => h('div.qrow', badge(subj(d.subject_id)), h('div', h('b', d.title), h('small', dueText(d))))));
      if (list.length === 1) preview.append(
        subjChips(list[0].subject_id, id => { ov.subject_id = id; paint(); }),
        dayChips(list[0].due_date, d => { ov.due_date = d; paint(); }));
    }
    const n = chosen(list).length;
    saveBtn.disabled = !n;
    saveBtn.textContent = n > 1 ? `บันทึก ${n} งาน` : 'บันทึก';
  }

  function listen(retrying = false) {
    if (rec || saving) return;
    if (!speechEngine()) { failed = 'unsupported'; paintStatus(); return; }
    if (!retrying) restarts = 0;
    listening = true; failed = '';
    const prefix = ta.value.trim();
    if (!startedAt) startedAt = Date.now();
    clearInterval(tick); tick = setInterval(paintStatus, 1000);
    const r = startListening({
      onText: t => { ta.value = (prefix ? prefix + ' ' : '') + t; paint(); },
      onEnd: (t, err) => {
        rec = null;
        if (!listening || saving) { paintStatus(); return; }
        // ครูพูด + เสียงของเบราว์เซอร์: หยุดเองเมื่อเงียบ → ฟังต่อ (dictation ของ claude.ai ฟังยาวได้เอง ไม่ต้องเริ่มใหม่)
        if (mode === 'teacher' && canRestartSpeech(r.engine, err) && restarts < 60) { restarts++; return listen(true); }
        listening = false; clearInterval(tick);
        if (err) { failed = err; if (!ta.value.trim()) ta.focus(); }
        paintStatus();
      },
    });
    rec = r;
    paintStatus();
  }
  function stop(abort = false) {
    listening = false;
    clearInterval(tick);
    if (abort) { rec?.abort(); rec = null; } else rec?.stop();
    paintStatus();
  }

  async function save() {
    if (saving) return;
    if (!pending) {
      const list = chosen(current());
      if (!list.length) return;
      const teacher = mode === 'teacher';
      const items = list.map((d, i) => ({ title: d.title, subject_id: d.subject_id || null, type: d.type || 'homework',
        due_date: sane(d.due_date), due_time: d.due_time || null, source: teacher ? 'teacher' : 'voice', draft_key: `${key}-${i}` }));
      const when = new Date().toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const notes = teacher ? list.map(d => `ครูพูด · ${when}\n“${d.raw.slice(0, 1800)}”`) : [];
      pending = { items, notes, nextNote: 0 };
      editor.inert = true;
    }
    saving = true; saveBtn.disabled = true; stop(true);
    try {
      if (!pending.saved) {
        await app.store.addTasks(pending.items);
        const byDraft = new Map(S().tasks.filter(t => t.draft_key && !t.deleted_at).map(t => [t.draft_key, t]));
        const saved = pending.items.map(item => byDraft.get(item.draft_key));
        if (saved.some(t => !t)) throw new Error('ยังบันทึกงานไม่ครบ');
        pending.saved = saved;
      }
      const { saved, notes } = pending;
      while (pending.nextNote < notes.length) {
        const i = pending.nextNote;
        await app.store.addAttachment(saved[i].id, { kind: 'text', text: notes[i] });
        pending.nextNote++;
      }
      app.showFresh?.(saved[0].id);
      closeModal(true);
      const msg = S().dbKind === 'memory' ? 'เก็บงานไว้ชั่วคราวในหน้านี้' : `บันทึก ${saved.length} งานแล้ว`;
      toast(msg, { label: 'ดูโน้ต', run: () => app.openNotes(saved[0].id) });
    } catch (e) {
      saving = false; saveBtn.disabled = false;
      saveBtn.textContent = pending.saved ? 'บันทึกโน้ตอีกครั้ง' : 'ลองบันทึกอีกครั้ง';
      toast(pending.saved ? 'บันทึกงานแล้ว · ยังบันทึกข้อความครูไม่ครบ' : e.message || 'บันทึกไม่สำเร็จ');
    }
  }

  ta.addEventListener('input', () => { if (rec) stop(true); paint(); });
  openModal({
    title: 'พูดงาน',
    body: h('div', editor,
      h('p.lnote', 'ระบบถอดเสียงผ่านอินเทอร์เน็ต · ขออนุญาตก่อนฟังครู · SABAii เก็บเฉพาะข้อความที่บันทึก')),
    foot: saveBtn,
    isDirty: () => !saving && !!ta.value.trim(),
    onClose: () => stop(true),
  });
  paint();
  listen();
}
