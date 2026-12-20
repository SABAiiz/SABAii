// 0.57 หน้าโน้ตเต็มจอ (แทนกล่องพิมพ์เล็ก ๆ): แบบแอปโน้ตทั่วไป — เขียนแล้วบันทึกเอง ไม่ต้องกดบันทึก
//   บรรทัด = ข้อความ หรือ ช่องติ๊ก (☐/☑) · รูปของงานอยู่แถวบน (แตะ = ดู/เปลี่ยน/ลบ) · พูดเป็นข้อความ
//   เก็บเป็นข้อความธรรมดา: บรรทัดติ๊กขึ้นต้น "☐ " / "☑ " → เครื่องรุ่นเก่า/ห้องก็ยังอ่านออก
import { h, ic, toast, saveError, confirmBox, onBack, pushBack, dropBack } from '../ui/kit.js';
import { app, S, task, subj, dueInfo, notesOf, urlOf } from './shared.js';
import { pickImage, prepareImage } from './images.js';
import { speechSupported, startListening } from './voice.js';
import { viewPhoto, photoActions, dropNote } from './add.js';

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
/** บรรทัดว่างก่อนตัวหนังสือแรก · ที่ที่โชว์โน้ตตัดบรรทัดว่างหน้าออก เลขบรรทัดจึงเลื่อน ต้องบวกคืนก่อนติ๊ก */
export const leadLines = text => (String(text || '').match(/^\s*/)[0].match(/\n/g) || []).length;
/** รวมสองฉบับที่แก้จากต้นฉบับเดียวกัน (อีกแท็บ/อีกเครื่อง) ทีละบรรทัด: ใครแก้บรรทัดไหนได้ของคนนั้น · แก้บรรทัดเดียวกัน = เก็บทั้งสอง ไม่ทิ้งใคร */
export function mergeNote(base, mine, theirs) {
  if (theirs === base || theirs === mine) return mine;
  if (mine === base) return theirs;
  const b = base.split('\n'), n = b.length;
  // เทียบกับต้นฉบับ: บรรทัดไหนหายไป (gone) · มีอะไรมาแทนที่ (rep) หรือแทรกเพิ่ม (add) ก่อนบรรทัดที่ i
  const diff = text => {
    const y = text.split('\n'), m = y.length, gone = [], rep = [], add = [];
    let p = 0, s = 0;
    while (p < n && p < m && b[p] === y[p]) p++;
    while (s < Math.min(n, m) - p && b[n - 1 - s] === y[m - 1 - s]) s++;
    const bn = n - s, yn = m - s, L = Array.from({ length: bn - p + 1 }, () => new Uint16Array(yn - p + 1));
    for (let i = bn - 1; i >= p; i--) for (let j = yn - 1; j >= p; j--) L[i - p][j - p] = b[i] === y[j] ? L[i - p + 1][j - p + 1] + 1 : Math.max(L[i - p + 1][j - p], L[i - p][j - p + 1]);
    for (let i = p, j = p, del = false; i < bn || j < yn;) {
      if (i < bn && j < yn && b[i] === y[j]) { i++; j++; del = false; }
      else if (i < bn && (j >= yn || L[i - p + 1][j - p] >= L[i - p][j - p + 1])) { gone[i++] = true; del = true; }
      else ((del ? rep : add)[i] ||= []).push(y[j++]);
    }
    return { gone, rep, add };
  };
  const me = diff(mine), it = diff(theirs), out = [];
  for (let i = 0; i <= n; i++) {
    const r = it.rep[i] || [], a = it.add[i] || [], fresh = l => !r.includes(l) && !a.includes(l);
    out.push(...r, ...(me.rep[i] || []).filter(fresh), ...a, ...(me.add[i] || []).filter(fresh));
    if (i < n && !me.gone[i] && !it.gone[i]) out.push(b[i]);
  }
  return out.join('\n');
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

let open = null;
/** เปิดโน้ตข้อความของงาน · a = โน้ตเดิม (null = โน้ตใหม่) · voice = เริ่มฟังเสียงทันที */
export function openNoteEditor(taskId, a = null, { voice = false, fresh = false } = {}) {
  const t = task(taskId); if (!t) return;
  if (open) { open.page.remove(); open.close(false, true); } // เปิดซ้อน = ปิดอันเก่าทันที (ไม่ค้างสองหน้า)
  let note = a, saved = a ? linesText(noteLines(a.text)) : '', timer = 0, chain = Promise.resolve(true), rec = null, closed = false;

  // ---- บรรทัด ----
  const body = h('div.ned-body');
  const rows = () => [...body.children];
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  function row({ ck = false, on = false, text = '' } = {}) {
    const ta = h('textarea.ned-t', { rows: 1, 'aria-label': ck ? 'รายการ' : 'โน้ต', enterkeyhint: 'enter' });
    ta.value = text;
    const box = h('button.ned-ck', { type: 'button', tabindex: '-1', 'aria-label': 'ติ๊ก', onclick: () => { r.classList.toggle('on'); box.setAttribute('aria-pressed', String(r.classList.contains('on'))); changed(); } });
    const r = h('div.ned-r' + (ck ? '.ck' : '') + (on ? '.on' : ''), box, ta);
    box.setAttribute('aria-pressed', String(on));
    ta.addEventListener('input', () => onInput(r));
    ta.addEventListener('keydown', e => { if (e.key === 'Backspace' && atStart(ta)) { if (joinUp(r)) e.preventDefault(); } });
    ta.addEventListener('beforeinput', e => { if (e.inputType === 'deleteContentBackward' && atStart(ta) && joinUp(r)) e.preventDefault(); });
    ta.addEventListener('focus', () => { cur = r; paintTools(); });
    requestAnimationFrame(() => grow(ta));
    return r;
  }
  const taOf = r => r.querySelector('textarea');
  const isCk = r => r.classList.contains('ck');
  const atStart = ta => ta.selectionStart === 0 && ta.selectionEnd === 0;
  const focusAt = (r, pos) => { const ta = taOf(r); ta.focus({ preventScroll: false }); const p = pos == null ? ta.value.length : pos; ta.setSelectionRange(p, p); };
  let cur = null;
  /** พิมพ์ Enter / วางหลายบรรทัด → แยกเป็นหลายบรรทัด · Enter บนช่องติ๊กที่ว่าง = จบรายการ */
  function onInput(r) {
    const ta = taOf(r);
    if (ta.value.includes('\n')) {
      if (isCk(r) && ta.value.trim() === '') { ta.value = ''; r.classList.remove('ck', 'on'); grow(ta); changed(); return; }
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
    changed();
  }
  /** ลบที่ต้นบรรทัด: ช่องติ๊ก → บรรทัดธรรมดา · บรรทัดธรรมดา → ต่อท้ายบรรทัดบน */
  function joinUp(r) {
    if (isCk(r)) { r.classList.remove('ck', 'on'); changed(); return true; }
    const prev = r.previousElementSibling; if (!prev) return false;
    const pt = taOf(prev), at = pt.value.length;
    pt.value += taOf(r).value; r.remove(); grow(pt); focusAt(prev, at); changed();
    return true;
  }
  for (const l of a ? noteLines(a.text) : [{}]) body.append(row(l));

  // ---- รูปของงาน ----
  const strip = h('div.ned-ph');
  function paintPhotos() {
    const ims = notesOf(taskId).filter(x => x.kind === 'image' && x.blob);
    strip.hidden = !ims.length;
    strip.replaceChildren(...ims.map(x => h('button.ned-pi', { type: 'button', 'aria-label': 'ดูรูป · เปลี่ยนหรือลบได้', style: { backgroundImage: `url("${urlOf(x, true)}")` },
      onclick: () => viewPhoto(urlOf(x), undefined, { actions: photoActions(x, paintPhotos) }) })),
      h('button.ned-pi.add', { type: 'button', 'aria-label': 'เพิ่มรูป', onclick: addPhoto, html: ic('plus') }));
  }
  async function addPhoto() {
    const f = await pickImage({}); if (!f) return;
    let img; try { img = await prepareImage(f, { withThumbnail: true }); } catch (e) { return toast(e.message); }
    try { await app.store.addAttachment(taskId, { kind: 'image', blob: img.blob, thumbnail: img.thumbnail, size: img.blob.size, mime_type: img.blob.type }); paintPhotos(); }
    catch (e) { toast(e.message || 'บันทึกรูปไม่สำเร็จ'); }
    finally { URL.revokeObjectURL(img.url); }
  }

  // ---- บันทึกเอง ----
  const stamp = h('small.ned-saved');
  const value = () => linesText(rows().map(r => ({ ck: isCk(r), on: r.classList.contains('on'), text: taOf(r).value })));
  const lim = h('small.f-cnt.ned-lim', { 'aria-live': 'polite', hidden: true });
  const extra = () => Math.max(0, value().length - NOTE_MAX);
  /** ใกล้เต็ม = บอกที่เหลือ · เกิน = บอกตรง ๆ ว่าท้ายโน้ตยังไม่ถูกเก็บ (ไม่ขึ้นว่า "บันทึกแล้ว") */
  function paintLimit() {
    const left = NOTE_MAX - value().length;
    lim.hidden = left > NOTE_MAX * .1; lim.classList.toggle('over', left <= 0);
    lim.textContent = left < 0 ? `ยาวเกิน ${-left} ตัว ส่วนท้ายยังไม่ถูกบันทึก` : `เหลืออีก ${left} ตัว`;
    if (left < 0) stamp.textContent = 'บันทึกไม่ครบ'; else if (stamp.textContent === 'บันทึกไม่ครบ') stamp.textContent = 'บันทึกแล้ว';
  }
  function changed() { clearTimeout(timer); timer = setTimeout(flush, 500); paintTools(); paintLimit(); }
  let base = a?.text ?? ''; // ข้อความล่าสุดที่หน้านี้รู้ว่าอยู่ในเครื่อง · ไม่ตรงกับของจริง = มีคนแก้จากอีกแท็บ
  /** วาดบรรทัดใหม่หลังรวมสองฉบับ เคอร์เซอร์อยู่ที่บรรทัดเดิม (นับจากท้าย: ของอีกฝั่งแทรกอยู่ข้างบน) */
  function redo(text) {
    const old = rows(), at = cur ? old.indexOf(cur) : -1, pos = at >= 0 ? taOf(cur).selectionStart : 0, focused = at >= 0 && document.activeElement === taOf(cur), line = at >= 0 ? taOf(cur).value : '';
    body.replaceChildren(...noteLines(text).map(l => row(l)));
    const next = rows(), same = next.findIndex((r, i) => i >= at && taOf(r).value === line), to = next[same >= 0 ? same : Math.max(0, next.length - (old.length - at))];
    if (at >= 0 && to) { cur = to; if (focused) focusAt(to, Math.min(pos, taOf(to).value.length)); }
  }
  function flush() {
    clearTimeout(timer);
    if (value().slice(0, NOTE_MAX) === saved) return chain;
    saved = value().slice(0, NOTE_MAX);
    chain = chain.then(async () => {
      let full = value(); // ณ ตอนนี้ (ระหว่างรอรอบก่อน อาจพิมพ์ต่อแล้ว)
      const now = note && app.store.state.attachments.find(x => x.id === note.id);
      if (now && now.text !== base) {
        const both = mergeNote(base, full, now.text || ''); base = now.text; // ของอีกฝั่งอยู่บนจอแล้วตั้งแต่ตรงนี้ บันทึกรอบนี้ไม่ผ่านก็ไม่รวมซ้ำ
        if (both !== full) { full = both; redo(full); toast('โน้ตนี้ถูกแก้จากอีกที่ด้วย รวมให้แล้ว'); }
      }
      const v = saved = full.slice(0, NOTE_MAX); // เกิน = ส่วนท้ายยังอยู่บนจอ และเตือนก่อนออก
      if (!note && v.trim()) note = await app.store.addAttachment(taskId, { kind: 'text', text: v });
      else if (note && v.trim()) note = await app.store.updateAttachment(note.id, { text: v }) || await app.store.addAttachment(taskId, { kind: 'text', text: v }); // โน้ตโดนลบจากเครื่องอื่นระหว่างเขียน = เก็บเป็นโน้ตใหม่ ไม่ทิ้งของที่พิมพ์
      else if (note && !v.trim()) { await app.store.removeAttachment(note.id); note = null; }
      base = v; // เก็บสำเร็จแล้วเท่านั้น
      stamp.textContent = 'บันทึกแล้ว'; paintLimit();
      return true;
    }).catch(e => { saved = null; stamp.textContent = 'ยังไม่ได้บันทึก'; toast(saveError(e)); return false; });
    return chain; // true = เก็บแล้ว · false = เก็บไม่ได้
  }

  // ---- แถบเครื่องมือ ----
  const ckBtn = h('button.ned-tool', { type: 'button', onpointerdown: e => e.preventDefault() /* ไม่ดึง focus = คีย์บอร์ดไม่ลง */, onclick: () => {
    let r = cur && cur.isConnected ? cur : null;
    if (!r) { const last = rows().at(-1); r = last && !taOf(last).value ? last : row(); if (!r.isConnected) body.append(r); }
    r.classList.toggle('ck', !isCk(r)); if (!isCk(r)) r.classList.remove('on');
    focusAt(r); changed();
  }, html: CK_IC + '<span>รายการ</span>' });
  const phBtn = h('button.ned-tool', { type: 'button', onclick: addPhoto, html: PHOTO_IC + '<span>รูป</span>' });
  const micBtn = h('button.ned-tool', { type: 'button', onclick: () => rec ? stopMic() : startMic(), html: ic('mic') + '<span>พูด</span>' });
  function paintTools() {
    ckBtn.setAttribute('aria-pressed', String(!!(cur?.isConnected && isCk(cur))));
    micBtn.setAttribute('aria-pressed', String(!!rec));
    micBtn.querySelector('span').textContent = rec ? 'หยุดฟัง' : 'พูด';
    const c = checkCount(value()); count.textContent = c ? `${c.done}/${c.n}` : ''; count.hidden = !c;
  }
  const count = h('b.ned-count', { hidden: true });
  function startMic() {
    if (!speechSupported()) return toast('เครื่องนี้ใช้พูดไม่ได้ พิมพ์แทนนะ');
    let r = rows().at(-1);
    if (taOf(r).value.trim()) { r = row(); body.append(r); }
    const ta = taOf(r);
    rec = startListening({ onText: v => { ta.value = v; grow(ta); changed(); }, onEnd: () => { rec = null; paintTools(); } });
    paintTools();
  }
  function stopMic() { rec?.stop(); rec = null; paintTools(); }

  // ---- หน้า ----
  const s = subj(t.subject_id), due = t.due_date ? dueInfo(t).text : '';
  const del = h('button.ned-ic', { type: 'button', 'aria-label': 'ลบโน้ตนี้', html: ic('trash'), onclick: async () => {
    const wrote = !!(value().trim() || (fresh && (ttl.value.trim() || notesOf(taskId).length)));
    if (!wrote && !note) return close();
    // ลบเลย แล้วกด "เลิกทำ" ได้ · เก็บที่พิมพ์ล่าสุดก่อน = เลิกทำแล้วได้ครบ · ส่วนที่เกินขนาดคืนไม่ได้ → ยังถามก่อน
    if (extra() && !await confirmBox({ title: 'ลบโน้ตนี้?', body: `โน้ตยาวเกินที่เก็บได้ ถ้ากดเลิกทำจะได้คืนแค่ ${NOTE_MAX.toLocaleString()} ตัวแรก`, ok: 'ลบ', danger: true })) return;
    await close(false, true);
    if (!fresh) return note && dropNote(note);
    await app.store.removeTask(taskId); // โน้ตใหม่จากปุ่ม ＋ = ทั้งการ์ดคือโน้ตนี้
    toast('ลบโน้ตแล้ว', { label: 'เลิกทำ', run: () => app.store.restoreTask(taskId) });
  } });
  // 0.58 โน้ตใหม่จากปุ่ม ＋ ในคลัง: หัวข้อพิมพ์ได้ · ไม่ใส่หัวข้อ = ใช้บรรทัดแรก · ปิดโดยไม่ได้เขียนอะไร = ไม่เก็บการ์ดเปล่าไว้
  const ttl = h('textarea.ned-h.ned-ht', { rows: 1, placeholder: 'หัวข้อ', 'aria-label': 'หัวข้อ', maxlength: 200,
    oninput: e => { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; },
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const f = rows()[0]; if (f) focusAt(f, 0); } } });
  const keepTitle = async () => {
    if (!fresh) return;
    const v = ttl.value.trim() || value().split('\n').map(l => l.replace(/^[☑☐]\s*/, '').trim()).find(Boolean) || '';
    if (v) { if (v !== t.title) await app.store.patchTask(taskId, { title: v.slice(0, 200) }); }
    else if (!notesOf(taskId).length) await app.store.removeTask(taskId);
  };
  const page = h('div', { id: 'ned', role: 'dialog', 'aria-modal': 'true', 'aria-label': `โน้ต · ${t.title}` },
    h('header.ned-top',
      h('button.ned-ic', { type: 'button', 'aria-label': 'กลับ', html: ic('back'), onclick: () => close() }),
      stamp, del,
      h('button.ned-done', { type: 'button', onclick: () => close() }, 'เสร็จ')),
    h('div.ned-scroll',
      fresh ? ttl : h('h1.ned-h', t.title),
      h('p.ned-meta', [s?.id ? s.name : '', due].filter(Boolean).join(' · ')),
      strip, body,
      h('div.ned-tap', { 'aria-hidden': 'true', onclick: () => { const last = rows().at(-1); if (taOf(last).value) { const n = row({ ck: isCk(last) }); body.append(n); focusAt(n); } else focusAt(last); } })),
    lim,
    h('footer.ned-bar', ckBtn, phBtn, micBtn, count));

  // คีย์บอร์ดขึ้น → แถบเครื่องมืออยู่เหนือคีย์บอร์ด
  const vv = globalThis.visualViewport;
  const kb = () => page.style.setProperty('--kb', vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px' : '0px');
  vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  const onKey = e => { if (e.key === 'Escape' && !document.querySelector('.viewer, .confirm')) { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey);
  const onHide = e => { if (e.type === 'pagehide' || document.visibilityState === 'hidden') flush(); }; // สลับแอป/ปิดแท็บระหว่างรอ 0.5 วิ = เก็บทันที
  document.addEventListener('visibilitychange', onHide); addEventListener('pagehide', onHide);

  let asking = false;
  async function close(fromPop = false, force = false) {
    if (closed || asking) return;
    if (force !== true && extra()) { // ออกทั้งที่เกิน = ส่วนท้ายหาย → ถามก่อน
      if (fromPop === true) pushBack({ noteedit: 1 }); // กดกลับกินประวัติไปแล้ว ใส่คืนระหว่างถาม
      asking = true;
      const ok = await confirmBox({ title: `โน้ตยาวเกิน ${NOTE_MAX.toLocaleString()} ตัว`, body: `ถ้าออกตอนนี้ ${extra().toLocaleString()} ตัวสุดท้ายจะหายไป แยกไปเขียนอีกโน้ตได้`, ok: 'ออกเลย', cancel: 'กลับไปแก้', danger: true });
      asking = false;
      return ok ? close(false, true) : undefined;
    }
    if (force !== true) { // เก็บให้เสร็จก่อนปิด · เก็บไม่ได้ = ถาม ไม่ปิดทิ้งเงียบ ๆ
      asking = true; const kept = await flush(); asking = false;
      if (!kept) {
        if (fromPop === true) pushBack({ noteedit: 1 });
        asking = true;
        const ok = await confirmBox({ title: 'ยังไม่ได้บันทึกโน้ตนี้', body: 'เครื่องเก็บข้อความล่าสุดไม่ได้ ถ้าออกตอนนี้ที่เพิ่งพิมพ์จะหาย', ok: 'ออกทั้งที่ไม่ได้บันทึก', cancel: 'อยู่ต่อ', danger: true });
        asking = false;
        return ok ? close(false, true) : undefined;
      }
    }
    closed = true; offBack(); document.removeEventListener('visibilitychange', onHide); removeEventListener('pagehide', onHide);
    if (fromPop !== true) dropBack('noteedit');
    vv?.removeEventListener('resize', kb); vv?.removeEventListener('scroll', kb);
    document.removeEventListener('keydown', onKey);
    stopMic(); await flush(); await keepTitle().catch(() => {});
    page.classList.remove('in'); setTimeout(() => page.remove(), 220);
    if (open?.page === page) open = null;
  }
  open = { page, close };
  document.body.append(page);
  pushBack({ noteedit: 1 });
  const offBack = onBack(() => { if (closed) return false; close(true); return true; }, 'noteedit');
  paintPhotos(); paintTools(); paintLimit(); kb();
  requestAnimationFrame(() => page.classList.add('in'));
  if (voice) startMic();
  else if (fresh) ttl.focus({ preventScroll: true });
  else { const last = rows().at(-1); if (last) { taOf(last).focus({ preventScroll: true }); const p = taOf(last).value.length; taOf(last).setSelectionRange(p, p); } } // ทันทีในจังหวะแตะ = iPhone ยกคีย์บอร์ดให้
}
