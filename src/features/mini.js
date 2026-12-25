// 0.99.29 แถบ "กำลังทำ" เหนือเมนูล่าง แบบเครื่องเล่นย่อของ Spotify (เจ้าของ: "ทำเหมือน youtube ดีกว่าไหม … ตอนออกจากหน้านั้น")
//   ออกจากหน้างานที่จับเวลาอยู่ = ย่อเป็นแถบนี้ ตามไปทุกหน้า · แตะ/ปัดขึ้น = กลับเข้าหน้างาน · แทนการ์ดใหญ่ในหน้าแรก
import { $, h, ic, subjIcon } from '../ui/kit.js';
import { S, subj, fullTitle } from './shared.js';
import { focusElapsed, focusPlan, durText } from '../domain/tasks.js';
import { finish, openNotes, pauseTask, resumeTask } from './home.js';

let bar = null, tick = 0, key = '', upd = null;

/** งานที่กำลังจับเวลา (หลายงาน = งานที่เริ่มล่าสุด) */
export const nowDoing = tasks => tasks.filter(t => !t.deleted_at && t.status === 'doing').sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] || null;

/** ปัดขึ้นจากแถบ = เปิดหน้างาน · แถบตามนิ้วเล็กน้อย · ปัดแล้วไม่นับเป็นแตะ */
function swipeUp(el, open) {
  let y = null, moved = false;
  el.addEventListener('pointerdown', e => { if (!e.button) { y = e.clientY; moved = false; } });
  el.addEventListener('pointermove', e => {
    if (y == null) return;
    const dy = e.clientY - y; if (!moved && Math.abs(dy) < 8) return;
    if (!moved) { moved = true; el.setPointerCapture?.(e.pointerId); el.classList.add('drag'); }
    el.style.translate = `0 ${Math.max(-40, Math.min(8, dy * .5))}px`;
  });
  const end = e => {
    if (y == null) return;
    const up = y - e.clientY; y = null; el.classList.remove('drag'); el.style.translate = '';
    if (moved && e.type === 'pointerup' && up > 24) open();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', e => { if (moved) { moved = false; e.stopPropagation(); e.preventDefault(); } }, true);
}

function build(t) {
  const s = subj(t.subject_id), plan = focusPlan(t), paused = !!t.paused_at;
  const fill = h('i'), left = h('small');
  upd = () => {
    const sec = focusElapsed(t), rem = plan - sec;
    fill.style.width = `${Math.min(100, sec / plan * 100).toFixed(1)}%`;
    left.textContent = (paused ? 'พักอยู่ · ' : '') + (rem >= 0 ? `เหลือ ${durText(rem)}` : `เลยเวลามา ${durText(-rem)}`);
  };
  upd();
  bar.style.setProperty('--c', s.color || '#5B7CFA');
  bar.replaceChildren(
    h('button.mn-open', { type: 'button', onclick: () => openNotes(t.id), 'aria-label': `กลับไปหน้างาน ${fullTitle(t)}` },
      h('span.mn-art', { 'aria-hidden': 'true', html: s.id ? subjIcon(s) : ic('notebook') }), h('span.mn-tx', h('b', t.title), left)),
    h('button.mn-btn.big', { type: 'button', onclick: () => (paused ? resumeTask(t.id) : pauseTask(t.id)), 'aria-label': paused ? 'ทำต่อ' : 'พัก', html: ic(paused ? 'play' : 'pause') }),
    h('button.mn-btn', { type: 'button', onclick: () => finish(t.id), 'aria-label': `ทำเสร็จแล้ว ${fullTitle(t)}`, html: ic('check') }),
    h('div.mn-bar', { 'aria-hidden': 'true' }, fill));
}

/** เรียกทุกครั้งที่ข้อมูลเปลี่ยน/เปลี่ยนหน้า · วาดใหม่เฉพาะตอนมีอะไรเปลี่ยนจริง (นิ้วแตะค้างอยู่ปุ่มไม่หาย) */
export function syncMini() {
  const t = nowDoing(S().tasks), show = !!t && !document.body.classList.contains('note-mode');
  if (!t && !bar) return;
  if (!bar) {
    bar = h('section', { id: 'mini', 'aria-label': 'งานที่กำลังทำ', inert: true });
    swipeUp(bar, () => { const d = nowDoing(S().tasks); if (d) openNotes(d.id); });
    $('#nav').before(bar); void bar.offsetWidth;
  }
  if (t) {
    const s = subj(t.subject_id), k = [t.id, t.title, t.started_at, t.paused_at, t.paused_ms, t.est_min, s.id, s.name, s.color].join('|');
    if (k !== key) { const a = document.activeElement, i = bar.contains(a) ? [...bar.querySelectorAll('button')].indexOf(a) : -1; key = k; build(t); if (i >= 0) bar.querySelectorAll('button')[i]?.focus({ preventScroll: true }); }
  } else key = '';
  bar.classList.toggle('on', show); bar.inert = !show;
  document.body.classList.toggle('has-mini', show);
  clearInterval(tick); tick = 0;
  if (show) { upd(); if (!t.paused_at) tick = setInterval(() => { if (!document.hidden) upd(); }, 1000); }
}
