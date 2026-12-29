// 0.57 หน้าโน้ตเต็มจอ (แทนกล่องพิมพ์เล็ก ๆ): แบบแอปโน้ตทั่วไป — เขียนแล้วบันทึกเอง ไม่ต้องกดบันทึก
//   บรรทัด = ข้อความ หรือ ช่องติ๊ก (☐/☑) · รูปของงานอยู่แถวบน (แตะ = ดู/เปลี่ยน/ลบ) · พูดเป็นข้อความ
//   เก็บเป็นข้อความธรรมดา: บรรทัดติ๊กขึ้นต้น "☐ " / "☑ " → เครื่องรุ่นเก่า/ห้องก็ยังอ่านออก
import { tr, LOCALE } from '../i18n.js';
import { createInk, inkPageOf, PENS } from './noteink.js';
import { h, ic, toast, confirmBox, onBack, pushBack, dropBack, focusInto, subjText } from '../ui/kit.js';
import { app, S, task, subj, dueInfo, notesOf, urlOf } from './shared.js';
import { isFull } from '../data/db.js';
import { matchLines, mergeText } from '../domain/textmerge.js';
import { addSpeech } from '../domain/speech.js';
import { speechSupported, keepListening, whyText } from './voice.js';
import { viewPhoto, replacePhoto, deletePhoto, dropNote, addPhotos } from './add.js';

const NOTE_MAX = 4000; // โน้ต 1 ใบเก็บได้เท่านี้ · เกิน = บอกและถามก่อนออก ไม่ตัดทิ้งเงียบ ๆ

const CK = /^(☐|☑|-\s?\[\s?\]|-\s?\[x\])\s?/i;
/** ข้อความโน้ต → บรรทัด { ck, on, text } */
export function noteLines(text) {
  return String(text || '').split('\n').map(l => {
    const m = l.match(CK);
    return m ? { ck: true, on: /☑|x/i.test(m[1]), text: l.slice(m[0].length) } : { ck: false, on: false, text: l };
  });
}
export const linesText = ls => ls.map(l => (l.ck ? (l.on ? '☑ ' : '☐ ') : '') + l.text).join('\n').replace(/\s+$/, '');
/** มีช่องติ๊กไหม → { n, done } */
export function checkCount(text) {
  const ls = noteLines(text).filter(l => l.ck && l.text.trim());
  return ls.length ? { n: ls.length, done: ls.filter(l => l.on).length } : null;
}
/** ติ๊ก/เลิกติ๊กบรรทัดที่ i ของโน้ต (จากแผ่นล่าง/การ์ด) */
export async function toggleLine(a, i) {
  const ls = noteLines(a.text);
  if (!ls[i]?.ck) return;
  ls[i].on = !ls[i].on;
  await app.store.updateAttachment(a.id, { text: linesText(ls) });
}

const PHOTO_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8.5 5l1.3-2h4.4l1.3 2"/></svg>';
const CK_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="7" rx="2"/><path d="M4.8 7.6l1.4 1.4 2.4-2.6M14 7.5h7M3 16.5h7M14 16.5h7"/></svg>';

/** 0.99.23 ชื่อที่แอปใส่ให้ชั่วคราว = ยังไม่ได้ตั้งชื่อ · เปิดเขียนรอบหลังยังตั้งหัวข้อ/ใช้บรรทัดแรกได้ (เดิมได้แค่ครั้งแรกที่เปิด) */
const unnamedNote = t => String(t.draft_key || '').startsWith('note-') && ['โน้ตใหม่', 'โน้ตเขียนมือ', tr`โน้ตใหม่`, tr`โน้ตเขียนมือ`].includes(t.title);

let open = null;
/** เปิดโน้ตข้อความของงาน · a = โน้ตเดิม (null = โน้ตใหม่) · voice = เริ่มฟังเสียงทันที */
export function openNoteEditor(taskId, a = null, { voice = false, fresh = false } = {}) {
  const t = task(taskId); if (!t) return;
  let naming = fresh || unnamedNote(t);
  const from = document.activeElement; let refocus = () => {};
  if (open) { open.page.remove(); open.close(false, true); } // เปิดซ้อน = ปิดอันเก่าทันที (ไม่ค้างสองหน้า)
  const clean = v => linesText(noteLines(v));
  let note = a, saved = a ? clean(a.text) : '', timer = 0, chain = Promise.resolve(true), rec = null, closed = false; // saved = ข้อความที่ตรงกับที่เก็บไว้ครั้งล่าสุด

  // ---- บรรทัด ----
  const body = h('div.ned-body');
  const rows = () => [...body.children];
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  function row({ ck = false, on = false, text = '' } = {}) {
    const ta = h('textarea.ned-t', { rows: 1, placeholder: ck ? tr`รายการ` : '', 'aria-label': ck ? tr`รายการ` : tr`โน้ต`, enterkeyhint: 'enter' });
    ta.value = text;
    const box = h('button.ned-ck', { type: 'button', role: 'checkbox', onclick: () => { r.classList.toggle('on'); syncTick(r); changed(); } });
    const r = h('div.ned-r' + (ck ? '.ck' : '') + (on ? '.on' : ''), box, ta);
    syncTick(r);
    ta.addEventListener('input', () => onInput(r));
    ta.addEventListener('keydown', e => { if (e.key === 'Backspace' && atStart(ta)) { if (joinUp(r)) e.preventDefault(); } });
    ta.addEventListener('beforeinput', e => { if (e.inputType === 'deleteContentBackward' && atStart(ta) && joinUp(r)) e.preventDefault(); });
    ta.addEventListener('focus', () => { cur = r; paintTools(); });
    requestAnimationFrame(() => grow(ta));
    return r;
  }
  const taOf = r => r.querySelector('textarea');
  const isCk = r => r.classList.contains('ck');
  /** 0.99.7 ช่องติ๊กใช้แป้นพิมพ์ได้ และเรียกชื่อตามข้อความในแถว (เดิมชื่อ "ติ๊ก" เหมือนกันหมด) · เรียกทุกครั้งที่แถวเปลี่ยนชนิด/ติ๊ก/ข้อความ */
  function syncTick(r) {
    const b = r.querySelector('.ned-ck'), ta = taOf(r);
    b.setAttribute('aria-checked', String(r.classList.contains('on'))); b.setAttribute('aria-label', ta.value.trim() || tr`รายการว่าง`);
    ta.setAttribute('aria-label', isCk(r) ? tr`รายการ` : tr`โน้ต`);
  }
  const atStart = ta => ta.selectionStart === 0 && ta.selectionEnd === 0;
  const focusAt = (r, pos) => { const ta = taOf(r); ta.focus({ preventScroll: false }); const p = pos == null ? ta.value.length : pos; ta.setSelectionRange(p, p); };
  let cur = null;
  /** พิมพ์ Enter / วางหลายบรรทัด → แยกเป็นหลายบรรทัด · Enter บนช่องติ๊กที่ว่าง = จบรายการ */
  function onInput(r) {
    const ta = taOf(r);
    if (ta.value.includes('\n')) {
      if (isCk(r) && ta.value.trim() === '') { ta.value = ''; r.classList.remove('ck', 'on'); syncTick(r); grow(ta); changed(); return; }
      const parts = ta.value.split('\n'), caret = ta.selectionStart;
      ta.value = parts[0];
      let after = r, last = r;
      parts.slice(1).forEach(p => {
        const m = p.match(CK);
        const n = row(m ? { ck: true, on: /☑|x/i.test(m[1]), text: p.slice(m[0].length) } : { ck: isCk(r), text: p });
        after.after(n); after = n; last = n;
      });
      grow(ta);
      const tail = taOf(last); focusAt(last, parts.length === 2 && caret === parts[0].length + 1 ? 0 : tail.value.length);
    } else grow(ta);
    syncTick(r); changed();
  }
  /** ลบที่ต้นบรรทัด: ช่องติ๊ก → บรรทัดธรรมดา · บรรทัดธรรมดา → ต่อท้ายบรรทัดบน */
  function joinUp(r) {
    if (isCk(r)) { r.classList.remove('ck', 'on'); syncTick(r); changed(); return true; }
    const prev = r.previousElementSibling; if (!prev) return false;
    const pt = taOf(prev), at = pt.value.length;
    pt.value += taOf(r).value; r.remove(); syncTick(prev); grow(pt); focusAt(prev, at); changed();
    return true;
  }
  for (const l of a ? noteLines(a.text) : [{}]) body.append(row(l));

  // ---- รูปของงาน ----
  const strip = h('div.ned-ph');
  function paintPhotos() {
    const ims = notesOf(taskId).filter(x => x.kind === 'image' && x.blob);
    strip.hidden = !ims.length;
    strip.replaceChildren(...ims.map(x => h('button.ned-pi', { type: 'button', 'aria-label': tr`ดูรูป · เปลี่ยนหรือลบได้`, style: { backgroundImage: `url("${urlOf(x, true)}")` },
      onclick: () => viewPhoto(urlOf(x), undefined, { actions: [
        { label: tr`เปลี่ยนรูป`, icon: 'camera', run: async close => { close(); await replacePhoto(x); paintPhotos(); } },
        { label: tr`ลบ`, icon: 'trash', run: async close => { if (await deletePhoto(x)) { close(); paintPhotos(); } } }] }) })),
      h('button.ned-pi.add', { type: 'button', 'aria-label': tr`เพิ่มรูป`, onclick: addPhoto, html: ic('plus') }));
  }
  async function addPhoto() { if (await addPhotos(taskId)) paintPhotos(); } // 0.93 เลือกได้หลายรูปในทีเดียว

  // ---- บันทึกเอง ----
  const stamp = h('small.ned-saved');
  const value = () => linesText(rows().map(r => ({ ck: isCk(r), on: r.classList.contains('on'), text: taOf(r).value })));
  const lim = h('small.f-cnt.ned-lim', { 'aria-live': 'polite', hidden: true });
  const extra = () => Math.max(0, value().length - NOTE_MAX);
  /** ใกล้เต็ม = บอกที่เหลือ · เกิน = บอกตรง ๆ ว่าท้ายโน้ตยังไม่ถูกเก็บ (ไม่ขึ้นว่า "บันทึกแล้ว") */
  function paintLimit() {
    const left = NOTE_MAX - value().length;
    lim.hidden = left > NOTE_MAX * .1; lim.classList.toggle('over', left <= 0);
    lim.textContent = left < 0 ? tr`ยาวเกิน ${-left} ตัว ส่วนท้ายยังไม่ถูกบันทึก` : tr`เหลืออีก ${left} ตัว`;
    paintStamp();
  }
  // 0.91 ป้ายบอกตามจริง: ข้อความกับลายมือแยกกันเก็บ → "บันทึกแล้ว" เมื่อเก็บลงเครื่องครบทั้งสองอย่างเท่านั้น
  const states = { text: '', ink: '' };
  function paintStamp() {
    const s = Object.values(states), bad = s.includes('failed');
    stamp.classList.toggle('bad', bad);
    stamp.textContent = bad ? tr`ยังไม่ได้บันทึก` : extra() ? tr`บันทึกไม่ครบ` : s.includes('saving') ? tr`กำลังบันทึก…` : s.includes('saved') ? tr`บันทึกแล้ว` : '';
  }
  let saidFull = false;
  const sayFull = e => { if (isFull(e) && !saidFull) { saidFull = true; toast(e.message); } }; // ลองบันทึกซ้ำเองทุก 4 วิ → บอกครั้งเดียวพอ
  function setState(k, v) {
    if (v === 'failed' && states[k] !== 'failed') toast(tr`บันทึกไม่สำเร็จ กำลังลองใหม่ อย่าเพิ่งปิดหน้านี้`);
    if (v === 'saving' && states[k] === 'failed') return; // ยังเก็บไม่ได้ = บอกค้างไว้จนกว่าจะเก็บได้จริง
    states[k] = v; paintStamp();
  }
  function changed() { clearTimeout(timer); timer = setTimeout(flush, 500); if (value() !== saved) setState('text', 'saving'); paintTools(); paintLimit(); }
  let writing = false;
  async function saveText() {
    pullText();
    const v = value().slice(0, NOTE_MAX); if (v === saved) return;
    writing = true; // ระหว่างที่เราเขียนเอง ร้านแจ้งกลับมาก็ไม่ใช่ของอีกเครื่อง
    try {
      if (!v.trim()) { if (note) await app.store.removeAttachment(note.id); note = null; }
      else note = (note && await app.store.updateAttachment(note.id, { text: v })) || await app.store.addAttachment(taskId, { kind: 'text', text: v }); // โน้ตถูกลบจากอีกเครื่อง แต่ยังพิมพ์ต่อ = เก็บเป็นใบใหม่
      saved = v;
    } finally { writing = false; }
    pullText();
  }
  /** คืน true = เก็บครบ · false = เก็บไม่สำเร็จ (ลองใหม่เองระหว่างที่หน้ายังเปิด) */
  function flush() {
    clearTimeout(timer);
    return chain = chain.then(async () => {
      try { await saveText(); if (states.text) { states.text = value().slice(0, NOTE_MAX) === saved ? 'saved' : 'saving'; paintStamp(); } return true; }
      catch (e) { setState('text', 'failed'); sayFull(e); if (!closed) { clearTimeout(timer); timer = setTimeout(flush, 4000); } return false; }
    });
  }
  /** อีกเครื่องแก้โน้ตใบนี้ระหว่างที่เปิดอยู่ → รวมทีละบรรทัดลงบนจอทันที */
  function pullText() {
    const now = !writing && note && S().attachments.find(x => x.id === note.id); if (!now || now === note) return;
    note = now; const theirs = clean(now.text); if (theirs === saved) return;
    const mine = value(), next = mergeText(saved, mine, theirs); saved = theirs;
    if (next !== mine) { show(next); paintTools(); paintLimit(); }
    if (next !== theirs) changed();
  }
  /** วาดข้อความใหม่โดยใช้บรรทัดเดิมให้มากที่สุด (บรรทัดที่กำลังพิมพ์กับเคอร์เซอร์อยู่ที่เดิม) */
  function show(text) {
    const old = rows(), next = noteLines(text), blank = old.length - noteLines(value()).length;
    for (let i = 0; i < blank; i++) next.push({ ck: isCk(old[old.length - blank + i]), on: false, text: '' });
    const same = (r, l) => isCk(r) === l.ck && r.classList.contains('on') === l.on && taOf(r).value.trimEnd() === l.text.trimEnd();
    let i = 0, j = 0;
    for (const [oi, nj] of [...matchLines(old, next, same), [old.length, next.length]]) {
      while (i < oi && j < nj) { // บรรทัดที่เปลี่ยน = แก้ในที่เดิม
        const r = old[i++], l = next[j++], ta = taOf(r), caret = ta.selectionStart, focused = document.activeElement === ta;
        r.classList.toggle('ck', l.ck); r.classList.toggle('on', l.on);
        if (ta.value !== l.text) { ta.value = l.text; if (focused) ta.setSelectionRange(Math.min(caret, l.text.length), Math.min(caret, l.text.length)); } syncTick(r); grow(ta);
      }
      while (j < nj) { const n = row(next[j++]); if (old[oi]) old[oi].before(n); else body.append(n); }
      while (i < oi) old[i++].remove();
      i = oi + 1; j = nj + 1;
    }
    if (!rows().length) body.append(row());
  }

  // ---- แถบเครื่องมือ ----
  const ckBtn = h('button.ned-tool', { type: 'button', onpointerdown: e => e.preventDefault() /* ไม่ดึง focus = คีย์บอร์ดไม่ลง */, onclick: () => {
    let r = cur && cur.isConnected ? cur : null;
    if (!r) { const last = rows().at(-1); r = last && !taOf(last).value ? last : row(); if (!r.isConnected) body.append(r); }
    r.classList.toggle('ck', !isCk(r)); if (!isCk(r)) r.classList.remove('on');
    syncTick(r); focusAt(r); changed();
  }, html: CK_IC + tr`<span>รายการ</span>` });
  const phBtn = h('button.ned-tool', { type: 'button', onclick: addPhoto, html: PHOTO_IC + tr`<span>รูป</span>` });
  // 0.89 เขียนมือบนหน้านี้เลย: สลับแถบล่างเป็นชุดปากกา · ลายมืออยู่ที่เดิมตอนพิมพ์ต่อ
  const penBtn = h('button.ned-tool', { type: 'button', onclick: () => penMode(true), html: ic('edit') + tr`<span>เขียนมือ</span>` });
  const UNDO = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg>', RUB = UNDO.replace(/<path.*<\/svg>/, '<path d="M8.5 20H20M4.6 15.2l8.8-8.8a2 2 0 012.8 0l3.4 3.4a2 2 0 010 2.8L13 19.2a2.7 2.7 0 01-3.8 0l-4.6-4.6a2 2 0 010-2.8"/><path d="M9.5 10.3l6.2 6.2"/></svg>');
  const inks = PENS.map((c, i) => h('button.ned-pen', { type: 'button', style: { '--pc': c }, 'aria-label': [tr`หมึกหลัก`, tr`หมึกฟ้า`, tr`หมึกแดง`, tr`หมึกเขียว`][i], onclick: () => { ink.pick(c); paintPens(); } }, h('i')));
  const rubBtn = h('button.ned-pt', { type: 'button', 'aria-label': tr`ยางลบ`, html: RUB, onclick: () => { ink.erase(!ink.erasing); paintPens(); } }), unBtn = h('button.ned-pt', { type: 'button', 'aria-label': tr`เลิกทำ`, html: UNDO, onclick: () => ink.undo() });
  const fullBtn = h('button.ned-pt', { type: 'button', 'aria-label': tr`เปิดเต็มหน้าในสมุด`, html: ic('expand'), onclick: async () => { if (!await ink.flush(true)) return toast(tr`บันทึกลายมือไม่สำเร็จ ลองอีกครั้ง`); const pg = ink.page; if (!pg) return toast(tr`ลองเขียนก่อนหนึ่งเส้น แล้วเปิดเต็มหน้าได้`); try { const { openSketch } = await import('./sketch.js'); await close(); if (closed) openSketch(pg.book_id, pg.id, null, { stay: true }); } catch { toast(tr`เปิดสมุดไม่สำเร็จ ลองอีกครั้ง`); } } });
  const pens = h('div.ned-pens', { role: 'toolbar', 'aria-label': tr`ปากกา` }, h('button.ned-kb', { type: 'button', 'aria-label': tr`พิมพ์`, onclick: () => penMode(false), html: UNDO.replace(/<path.*<\/svg>/, '<path d="M5 7V5h14v2M12 5v14M9 19h6"/></svg>') + tr`<span>พิมพ์</span>` }), inks, rubBtn, unBtn, fullBtn);
  function paintPens() { inks.forEach((b, i) => b.setAttribute('aria-pressed', String(!ink.erasing && ink.color === PENS[i]))); rubBtn.setAttribute('aria-pressed', String(ink.erasing)); unBtn.disabled = !ink.canUndo; }
  function penMode(v) { if (v) { document.activeElement?.blur?.(); stopMic(); } ink.mode(v); page.classList.toggle('pen', v); hint(); paintPens(); if (!v) { const last = rows().at(-1); if (last) focusAt(last); } }
  /** คำบอกบนหน้าว่าง: หายทันทีที่พิมพ์หรือเขียน */
  function hint() { const r = rows(), one = r.length === 1 && !isCk(r[0]); r.forEach(x => { if (!isCk(x)) taOf(x).placeholder = ''; }); if (one && !ink?.count) taOf(r[0]).placeholder = ink?.on ? tr`เขียนลงตรงไหนก็ได้` : tr`พิมพ์หรือเขียนตรงนี้ได้เลย`; }
  const micBtn = h('button.ned-tool', { type: 'button', onclick: () => rec ? stopMic() : startMic(), html: ic('mic') + tr`<span>พูด</span>` });
  function paintTools() {
    ckBtn.setAttribute('aria-pressed', String(!!(cur?.isConnected && isCk(cur))));
    micBtn.setAttribute('aria-pressed', String(!!rec));
    micBtn.querySelector('span').textContent = rec ? tr`หยุดฟัง` : tr`พูด`;
    hint();
    const c = checkCount(value()); count.textContent = c ? `${c.done}/${c.n}` : ''; count.hidden = !c;
  }
  let ink = null;
  const count = h('b.ned-count', { hidden: true });
  function startMic() {
    if (!speechSupported()) return toast(whyText('unsupported'));
    let r = rows().at(-1);
    if (taOf(r).value.trim()) { r = row(); body.append(r); }
    const ta = taOf(r);
    // 0.93 พูดต่อได้หลายจังหวะ ไม่หยุดตั้งแต่เว้นวรรคแรก · แก้ข้อความระหว่างพูดได้ คำต่อไปมาต่อท้าย · ฟังไม่ได้ = บอกเหตุ
    let base = '', skip = '', got = ''; const edit = () => { base = ta.value; skip = got; }; ta.addEventListener('input', edit);
    const me = rec = keepListening({
      onText: v => { got = v; const t = addSpeech(base, skip, v); if (t === ta.value) return; ta.value = t; syncTick(r); grow(ta); changed(); },
      onEnd: (v, err) => { ta.removeEventListener('input', edit); if (rec === me) rec = null; if (closed) return; paintTools(); if (err) toast(whyText(err)); },
    });
    paintTools();
  }
  let tail = null; // ปิดไมค์แล้ว คำท้ายยังถอดไม่เสร็จ
  function stopMic() { if (rec?.engine === 'rec') tail = rec.done; rec?.stop(); rec = null; paintTools(); }

  // ---- หน้า ----
  const s = subj(t.subject_id), due = t.due_date ? dueInfo(t).text : '';
  const del = h('button.ned-ic', { type: 'button', 'aria-label': tr`ลบโน้ตนี้`, html: ic('trash'), onclick: async () => {
    const wrote = !!(value().trim() || (fresh && (ttl.value.trim() || notesOf(taskId).length)));
    if (!wrote && !note && !ink.count) return close();
    // ลบเลย แล้วกด "เลิกทำ" ได้ · เก็บที่พิมพ์ล่าสุดก่อน = เลิกทำแล้วได้ครบ · ส่วนที่เกินขนาดคืนไม่ได้ → ยังถามก่อน
    if (extra() && !await confirmBox({ title: tr`ลบโน้ตนี้?`, body: tr`โน้ตยาวเกินที่เก็บได้ ถ้ากดเลิกทำจะได้คืนแค่ ${NOTE_MAX.toLocaleString(LOCALE)} ตัวแรก`, ok: tr`ลบ`, danger: true })) return;
    // ลายมือเป็นของทั้งงาน: ยังมีโน้ตใบอื่นอยู่ = ลบเฉพาะข้อความใบนี้
    const others = notesOf(taskId).some(x => x.kind === 'text' && x.id !== note?.id);
    let inkBack = null;
    try { if (!fresh && ink.count && !others) inkBack = await ink.clear(); } catch (e) { return toast(e.message || tr`ลบไม่สำเร็จ ลองอีกครั้ง`); }
    if (!fresh) naming = false; // ลบข้อความใบนี้ = ไม่เอาข้อความที่ลบไปตั้งเป็นชื่อการ์ด
    await close(false, true);
    if (!fresh && inkBack) { const gone = note && await app.store.removeAttachment(note.id); app.refresh?.(); return toast(tr`ลบโน้ตแล้ว`, { label: tr`เลิกทำ`, run: async () => { if (gone) await app.store.restoreAttachment(gone).catch(() => {}); await inkBack(); app.refresh?.(); } }, { gone: tr`โน้ต` }); }
    if (!fresh) return note && dropNote(note);
    await app.store.removeTask(taskId); // โน้ตใหม่จากปุ่ม ＋ = ทั้งการ์ดคือโน้ตนี้
    toast(tr`ลบโน้ตแล้ว`, { label: tr`เลิกทำ`, run: () => app.store.restoreTask(taskId) }, { gone: tr`โน้ต` });
  } });
  // 0.58 โน้ตใหม่จากปุ่ม ＋ ในคลัง: หัวข้อพิมพ์ได้ · ไม่ใส่หัวข้อ = ใช้บรรทัดแรก · ปิดโดยไม่ได้เขียนอะไร = ไม่เก็บการ์ดเปล่าไว้
  const ttl = h('textarea.ned-h.ned-ht', { rows: 1, placeholder: tr`หัวข้อ`, 'aria-label': tr`หัวข้อ`, maxlength: 200,
    oninput: e => { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; },
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const f = rows()[0]; if (f) focusAt(f, 0); } } });
  const saveTitle = async () => {
    const v = ttl.value.trim() || value().split('\n').map(l => l.replace(/^[☑☐]\s*/, '').trim()).find(Boolean) || '';
    if (naming && v && v !== task(taskId)?.title) await app.store.patchTask(taskId, { title: v.slice(0, 200) });
    return !!v;
  };
  const keepTitle = async () => {
    if (!naming || await saveTitle()) return;
    if (!notesOf(taskId).length) { if (fresh) await app.store.removeTask(taskId); }
    else if (inkPageOf(taskId)) await app.store.patchTask(taskId, { title: tr`โน้ตเขียนมือ` });
  };
  // แผ่นที่เขียนได้ทั้งแผ่น: แตะตรงไหนก็พิมพ์ต่อได้ · ลายมือวางทับอยู่ข้างบน
  const sheet = h('div.ned-sheet', body,
    h('div.ned-tap', { 'aria-hidden': 'true', onclick: () => { const last = rows().at(-1); if (taOf(last).value) { const n = row({ ck: isCk(last) }); body.append(n); focusAt(n); } else focusAt(last); } }));
  const page = h('div', { id: 'ned', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`โน้ต · ${t.title}` },
    h('header.ned-top',
      h('button.ned-ic', { type: 'button', 'aria-label': tr`กลับ`, html: ic('back'), onclick: () => close() }),
      stamp, del,
      h('button.ned-done', { type: 'button', onclick: () => close() }, tr`เสร็จ`)),
    h('div.ned-scroll',
      naming ? ttl : h('h1.ned-h', t.title),
      h('p.ned-meta', [s?.id ? subjText(s.name) : '', due].filter(Boolean).join(' · ')),
      strip, sheet),
    lim,
    h('footer.ned-bar', h('div.ned-tools', ckBtn, penBtn, phBtn, micBtn, count), pens));

  // คีย์บอร์ดขึ้น → แถบเครื่องมืออยู่เหนือคีย์บอร์ด
  const vv = globalThis.visualViewport;
  const kb = () => page.style.setProperty('--kb', vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px' : '0px');
  vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  const onKey = e => { if (e.key === 'Escape' && !document.querySelector('.viewer, .confirm')) { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey);

  // 0.91 สลับแอป/ปิดจอระหว่างที่ยังไม่ทันบันทึก → เก็บทันที (ระบบอาจปิดแอปทิ้งโดยไม่บอก)
  const onHide = e => { if (e.type !== 'pagehide' && document.visibilityState !== 'hidden') return; flush(); ink.flush(true); saveTitle().catch(() => {}); };
  document.addEventListener('visibilitychange', onHide); addEventListener('pagehide', onHide);
  const unsub = app.store.subscribe(() => { if (!closed) pullText(); });

  let asking = false;
  async function close(fromPop = false, force = false) {
    if (closed || asking) return;
    if (force !== true && extra()) { // ออกทั้งที่เกิน = ส่วนท้ายหาย → ถามก่อน
      if (fromPop === true) pushBack({ noteedit: 1 }); // กดกลับกินประวัติไปแล้ว ใส่คืนระหว่างถาม
      asking = true;
      const ok = await confirmBox({ title: tr`โน้ตยาวเกิน ${NOTE_MAX.toLocaleString(LOCALE)} ตัว`, body: tr`ถ้าออกตอนนี้ ${extra().toLocaleString(LOCALE)} ตัวสุดท้ายจะหายไป แยกไปเขียนอีกโน้ตได้`, ok: tr`ออกเลย`, cancel: tr`กลับไปแก้`, danger: true });
      asking = false;
      return ok ? close(false, true) : undefined;
    }
    asking = true; stopMic();
    if (tail) await Promise.race([tail, new Promise(r => setTimeout(r, 4000))]);
    const ok = (await Promise.all([flush(), ink.flush(true)])).every(Boolean);
    if (!ok && force !== true) { // เก็บไม่ลง (เช่นเครื่องเต็ม) = ห้ามปิดเงียบ ๆ
      if (fromPop === true) pushBack({ noteedit: 1 });
      const leave = await confirmBox({ title: tr`โน้ตนี้ยังไม่ได้บันทึก`, body: tr`บันทึกลงเครื่องไม่สำเร็จ พื้นที่เครื่องอาจเต็ม ถ้าออกตอนนี้ส่วนที่เพิ่งเขียนจะหาย`, ok: tr`ออกเลย`, cancel: tr`อยู่ต่อ`, danger: true });
      if (!leave) { asking = false; return; }
      fromPop = false;
    }
    closed = true; asking = false; clearTimeout(timer);
    if (fromPop !== true) dropBack('noteedit');
    vv?.removeEventListener('resize', kb); vv?.removeEventListener('scroll', kb);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onHide); removeEventListener('pagehide', onHide);
    unsub(); ink.close(); await keepTitle().catch(() => {});
    refocus(); page.classList.remove('in'); setTimeout(() => page.remove(), 220);
    if (open?.page === page) open = null;
  }
  open = { page, close };
  document.body.append(page);
  pushBack({ noteedit: 1 });
  onBack(() => { if (closed) return false; close(true); return true; });
  ink = createInk({ taskId, box: sheet, scroller: page.querySelector('.ned-scroll'), onChange: () => { hint(); paintPens(); }, onState: (v, e) => { setState('ink', v); sayFull(e); }, onPen: () => penMode(true) });
  paintPhotos(); paintTools(); paintLimit(); paintPens(); kb();
  requestAnimationFrame(() => page.classList.add('in'));
  if (voice) startMic();
  else if (fresh) ttl.focus({ preventScroll: true });
  else { const last = rows().at(-1); if (last) { taOf(last).focus({ preventScroll: true }); const p = taOf(last).value.length; taOf(last).setSelectionRange(p, p); } } // ทันทีในจังหวะแตะ = iPhone ยกคีย์บอร์ดให้
  refocus = focusInto(page, from); // หลังช่องพิมพ์ได้โฟกัสแล้ว (ก่อนหน้านี้ = แย่งคีย์บอร์ดของ iPhone)
}
