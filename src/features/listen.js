// ปุ่ม "พูด" — 2 โหมด
//   ฉันพูดเอง      : พูดสั้น ๆ ทีละงาน (เหมือนเดิม) · หลายบรรทัด = หลายงาน
//   ครูกำลังสั่งงาน : ฟังยาว ๆ ท้ายคาบ · เบราว์เซอร์หยุดเองตอนเงียบ → ฟังต่อให้จนกว่าจะกดหยุด
//                    แยกงานด้วย tasksFromSpeech · ทุกงานเก็บประโยคที่ครูพูดจริงเป็นโน้ต
// 0.65 เข้าระบบ + ออนไลน์ = AI จัดงานจากที่พูดให้เงียบ ๆ (วิชา วันส่ง รายละเอียด) · ฉันพูดเอง: หยุดพูดแป๊บ · ครูพูด: ตอนหยุดฟัง/กดบันทึก (ไม่ถามทุกประโยค เปลืองโควตา)
//   AI ล้ม/ออฟไลน์ = ตัวแกะในเครื่องแบบเดิม
// ไม่เก็บไฟล์เสียง · ใครถอดเสียงให้ ดูหัวไฟล์ voice.js · 0.99.103 iPhone: แอปฟังเอง แท่งเสียงขยับตามเสียงจริง
import { tr, trc, LOCALE } from '../i18n.js';
import { h, ic, toast, openModal, closeModal, busy, badge, nameOf, floatLabel } from '../ui/kit.js';
import { settleDrafts } from '../domain/parse.js';
import { tasksFromSpeech, draftsFromVoice, pickHeard, addSpeech } from '../domain/speech.js';
import { newId } from '../domain/tasks.js';
import { keepListening, speechEngine, whyText, cantListen } from './voice.js';
import { app, S, subj } from './shared.js';
import { subjChips, dayChips, dueText, sane, quietPaint, leftRows } from './add.js';
import { targetRow, sendToRoom } from './share.js';
import { aiAuto } from './ai.js';

export const MODES = { self: tr`ฉันพูดเอง`, teacher: tr`ครูกำลังสั่งงาน` };
export const listenMode = () => (S().prefs.listen_mode === 'teacher' ? 'teacher' : 'self');
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export async function listenTask({ room = null } = {}) {
  let mode = listenMode();
  const ta = h('textarea.field.quick', { id: 'add-text', 'aria-label': tr`ข้อความที่ได้ยิน · แก้ได้` });
  const segBox = h('div.seg.lmode', { role: 'group', 'aria-label': tr`ใครพูด` });
  const status = h('b.lstatus', { 'aria-live': 'polite' }), sub = h('small.lsub'), waves = h('span.lwave', { 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(() => h('i')));
  const toggleBtn = h('button.lmic', { type: 'button', id: 'listen-toggle', onclick: () => (listening ? stop() : listen()) });
  const preview = h('div.qpreview', { 'aria-live': 'polite' });
  const saveBtn = h('button.btn.primary', { id: 'add-save', onclick: () => save() }, tr`บันทึก`);
  let tg = null; tg = await targetRow({ room, onChange: () => tg && paintSave() }); // 0.38 บันทึกไปที่ งานฉัน / ห้อง
  const key = newId('d');
  const ov = { subject_id: undefined, due_date: undefined }; // ฉันพูดเอง: ชิปที่แตะเอง (งานเดียว)
  let classSubj = null;     // ครูพูด: วิชาของคาบนี้ ใช้กับทุกงาน
  const off = new Set();    // ครูพูด: งานที่ติ๊กออก (จำด้วยประโยคดิบ)
  // prefix = ข้อความในช่องก่อนเสียงที่กำลังฟัง · heard = เสียงทั้งหมดของรอบนี้ · shown = ที่ขึ้นในช่องแล้ว · skip = ที่อยู่ใน prefix แล้ว (ผู้ใช้แก้ไปแล้ว)
  let rec = null, listening = false, userStop = false, prefix = '', heard = '', shown = '', skip = '', composing = false, sending = false, pending = null, startedAt = 0, tick = null, saving = false, failed = speechEngine() ? '' : 'unsupported', live = '', ending = null;

  const ai = aiAuto({ onResult: () => { if (preview.isConnected && !saving) quiet.paint(); } });
  const said = () => ({ text: ta.value });
  const keyOf = d => d.raw || d.title;
  function current() {
    const opts = { now: new Date(), subjects: S().subjects };
    const r = ai.result(said());
    if (mode === 'teacher') return settleDrafts(r?.drafts, tasksFromSpeech(ta.value, opts)).map(d => ({ ...d, subject_id: classSubj || d.subject_id }));
    const ds = settleDrafts(r?.drafts, draftsFromVoice(ta.value, opts));
    return ds.map(d => (ds.length === 1 ? { ...d,
      subject_id: ov.subject_id !== undefined ? ov.subject_id : d.subject_id,
      due_date: ov.due_date !== undefined ? ov.due_date : d.due_date } : d));
  }
  const chosen = list => (mode === 'teacher' ? list.filter(d => !off.has(keyOf(d))) : list).filter(d => d.title);

  /** 0.93 บอกให้รู้ว่าไมค์ทำอะไรอยู่จริง: กำลังเปิด · พูดได้เลย · ได้ยินแล้ว (แท่งเสียงขยับ) · ยังไม่ได้ยิน · เน็ตสะดุด */
  function paintStatus() {
    const teacher = mode === 'teacher', dead = !listening && cantListen(failed);
    const word = ending ? tr`กำลังถอดเสียง…` : !listening ? (failed ? whyText(failed) : tr`หยุดฟังแล้ว`)
      : live === 'opening' ? tr`กำลังเปิดไมค์…` : live === 'retry' ? tr`เน็ตสะดุด กำลังลองใหม่…` : live === 'reading' ? tr`กำลังถอดเสียง…`
      : heard || live === 'hearing' ? tr`กำลังฟัง` : live === 'quiet' ? tr`ยังไม่ได้ยินเสียง${teacher ? tr`ครู` : ''}` : teacher ? tr`รอครูพูด` : tr`พูดได้เลย`;
    if (status.textContent !== word) status.textContent = word;
    sub.textContent = ending ? tr`อีกแป๊บเดียว` : listening ? (live === 'opening' ? tr`ถ้าเครื่องถาม กดอนุญาต` : live === 'quiet' && !heard ? tr`ขยับไมค์ให้ใกล้เสียงขึ้นอีกนิด` : mmss(Date.now() - startedAt))
      : dead ? tr`แตะช่องด้านล่างก่อน แป้นพิมพ์จะขึ้นมา` : tr`แตะไมค์เพื่อ${failed ? tr`ลองใหม่` : tr`ฟังต่อ`} หรือพิมพ์เองก็ได้`;
    status.classList.toggle('bad', !listening && !!failed); waves.hidden = !listening; waves.classList.toggle('on', listening && live === 'hearing' && rec?.engine !== 'rec');
    toggleBtn.hidden = dead; toggleBtn.disabled = !!ending; toggleBtn.classList.toggle('on', listening);
    const label = listening ? tr`หยุดฟัง` : trc('btn', 'ฟังต่อ'); if (toggleBtn.ariaLabel !== label) { toggleBtn.ariaLabel = label; toggleBtn.innerHTML = ic(listening ? 'pause' : 'mic'); }
  }
  function paint() {
    segBox.replaceChildren(...Object.entries(MODES).map(([k, v]) => h('button', { type: 'button', 'aria-pressed': String(k === mode), onclick: () => {
      if (k === mode) return;
      mode = k; off.clear(); app.store.setPref('listen_mode', k, false); paint();
      if (!listening) ai.sched(said(), 0);
      if (k === 'teacher' && !listening && !saving && !failed) listen();
    } }, v)));
    ta.rows = mode === 'teacher' ? 4 : 2;
    ta.placeholder = mode === 'teacher' ? tr`เปิดไว้ตอนครูสั่งงาน` : tr`เช่น "คณิต ใบงาน 7 ส่งศุกร์"`;
    const list = current();
    if (mode === 'teacher') {
      preview.replaceChildren(
        h('div.lsec', list.length ? tr`ได้ ${list.length} งาน` : ta.value.trim() ? tr`ยังไม่เจองาน รอครูพูดต่อ หรือแก้ข้อความด้านบน` : tr`ยังไม่ได้ยินงาน`),
        ...list.map(d => h('label.qrow.lrow' + (off.has(keyOf(d)) ? '.off' : ''),
          h('input', { type: 'checkbox', checked: !off.has(keyOf(d)), 'aria-label': tr`เก็บงาน ${d.title}`, onchange: e => { e.target.checked ? off.delete(keyOf(d)) : off.add(keyOf(d)); paint(); } }),
          badge(subj(d.subject_id)),
          h('div', h('b', d.title), h('small', d.subject_id ? nameOf(subj(d.subject_id)) + ' · ' : '', dueText(d)), d.description ? h('span.lquote.ldesc', d.description) : ''))),
        list.length ? h('div.lsec', tr`วิชาของคาบนี้`) : '',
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
    if (!speechEngine()) { failed = 'unsupported'; paintStatus(); setTimeout(() => ta.focus(), 50); return; }
    userStop = false; listening = true; failed = ''; live = 'opening'; prefix = ta.value.trim(); heard = shown = skip = '';
    if (!startedAt) startedAt = Date.now();
    clearInterval(tick); tick = setInterval(paintStatus, 1000);
    const r = keepListening({ pick: alts => pickHeard(alts, S().subjects), long: () => mode === 'teacher', // ครูพูด = เงียบได้นาน · ฉันพูดเอง = เงียบสองรอบแล้วหยุด (เดิมหยุดตั้งแต่เว้นจังหวะครั้งแรก)
      // ตัวฟังเก่าที่หยุดไปแล้ว (หยุด → ฟังต่อเร็ว ๆ) ส่ง onEnd มาทีหลังได้ → ไม่สนตัวเก่า ไม่งั้นทิ้งตัวใหม่ทั้งที่ไมค์ยังเปิด
      onText: t => { if (rec !== r || pending) return; heard = t; hear(); if (mode === 'self') ai.sched(said(), 1300); },
      onState: s => { if (rec && rec !== r) return; live = s; paintStatus(); },
      onLevel: v => { waves.classList.add('real'); waves.style.setProperty('--lv', v.toFixed(2)); },
      onEnd: (t, err) => {
        if (rec !== r) return;
        composing = false; if (t) heard = t; hear(); rec = null;
        if (ending) { ending = null; if (!saving) { failed = err && !ta.value.trim() ? err : ''; paintStatus(); ai.sched(said(), 0); } return; }
        if (userStop || saving) return;
        listening = false; clearInterval(tick);
        failed = err && !(err === 'no-speech' && ta.value.trim()) ? err : ''; if (failed && !ta.value.trim()) setTimeout(() => ta.focus(), 50);
        paintStatus(); ai.sched(said(), 0);
      },
    });
    rec = r;
    waves.classList.toggle('real', r.engine === 'rec');
    paintStatus();
  }
  /** หยุด · ฟังเอง = ท่อนท้ายยังถอดอยู่ รอแป๊บ (คืน promise ให้ตอนบันทึกรอ) */
  function stop() {
    userStop = true; listening = false; clearInterval(tick);
    if (rec?.engine === 'rec') ending ||= rec.done;
    const p = ending; rec?.stop(); paintStatus(); if (!saving && !p) ai.sched(said(), 0); return p;
  }

  async function save() {
    if (saving) return;
    composing = false; hear(); await preview.querySelector('.qnew')?.commit(); quiet.flush();
    saving = true; saveBtn.disabled = true;
    const tail = stop(); if (tail) { saveBtn.textContent = tr`กำลังถอดเสียง…`; await Promise.race([tail, new Promise(r => setTimeout(r, 9500))]); hear(); }
    await ai.flush(said(), mode === 'teacher' ? 4000 : 2500); // AI ยังคิดอยู่ = รอแป๊บ (ไม่ทัน = ใช้ตัวแกะในเครื่อง)
    const list = chosen(current());
    const items = pending || list.map((d, i) => ({ title: d.title, subject_id: d.subject_id || null, type: d.type || 'homework', description: d.description || null,
      due_date: sane(d.due_date), due_time: d.due_time || null, source: mode === 'teacher' ? 'teacher' : 'voice', draft_key: `${key}-${i}` }));
    if (!items.length) { saving = false; paint(); return paintStatus(); }
    const roomId = tg.room();
    try {
      if (!tg.mine()) { // 0.91 ไม่มีสำเนาในงานฉัน → กล่องปิดเมื่อส่งครบแล้วเท่านั้น
        saveBtn.textContent = tr`กำลังส่งให้ ${tg.roomName()}…`; busy(saveBtn, true); ta.disabled = true; preview.inert = true;
        sending = true; const left = await sendToRoom(roomId, items); sending = false;
        if (!left.length) return sheet.close(true);
        saving = false; busy(saveBtn, false);
        if (left.length < items.length) { pending = left; preview.replaceChildren(...leftRows(left)); } else if (!pending) { ta.disabled = false; preview.inert = false; }
        return paintSave();
      }
      const saved = await app.store.addTasks(items);
      if (saved[0]) app.showFresh?.(saved[0].id); // 0.22.8: งานใหม่ขึ้นชั้นแรกของหน้าแรกทันที
      if (mode === 'teacher') {
        const when = new Date().toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        for (const t of saved) {
          const d = pending ? null : list[items.findIndex(x => x.draft_key === t.draft_key)];
          const quote = d?.raw || ta.value.trim(); // AI จัดงาน = ไม่มีประโยคแยกต่องาน → เก็บที่ครูพูดทั้งหมด
          if (quote) await app.store.addAttachment(t.id, { kind: 'text', text: tr`ครูพูด · ${when}\n“${quote.slice(0, 1800)}”` });
        }
      }
      closeModal(true);
      toast(tr`บันทึก ${saved.length} งานแล้ว${roomId ? tr` · กำลังส่งให้ ${tg.roomName()}…` : ''}`, saved[0] && !roomId ? { label: tr`ดูโน้ต`, run: () => app.openNotes(saved[0].id) } : null);
      if (roomId) sendToRoom(roomId, items, { tasks: items.map(it => saved.find(t => t.draft_key === it.draft_key)) });
    } catch (e) { saving = false; saveBtn.disabled = false; toast(e.message || tr`บันทึกไม่สำเร็จ`); }
  }

  ta.addEventListener('input', () => { prefix = ta.value; skip = shown; paint(); ai.sched(said()); });
  ta.addEventListener('compositionstart', () => { composing = true; });
  ta.addEventListener('compositionend', () => { composing = false; prefix = ta.value; skip = shown; setTimeout(hear); });
  const sheet = openModal({
    title: tr`พูดงาน`,
    body: h('div', segBox, h('div.lbar', toggleBtn, h('div.lsay', status, sub), waves), floatLabel(ta, tr`ข้อความที่ได้ยิน`, 'up'), preview, tg.el),
    foot: saveBtn,
    isDirty: () => (!saving || sending) && !!ta.value.trim(),
    onClose: () => { userStop = true; listening = false; clearInterval(tick); rec?.abort(); ai.stop(); },
  });
  paint();
  listen();
}
