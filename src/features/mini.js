// 0.99.29 แถบ "กำลังทำ" เหนือเมนูล่าง แบบเครื่องเล่นย่อของ Spotify (เจ้าของ: "ทำเหมือน youtube ดีกว่าไหม … ตอนออกจากหน้านั้น")
//   ออกจากหน้างานที่จับเวลาอยู่ = ย่อเป็นแถบนี้ ตามไปทุกหน้า · แตะ/ปัดขึ้น = กลับเข้าหน้างาน · แทนการ์ดใหญ่ในหน้าแรก
//   0.99.32 ปัดลง/ปัดข้าง = ปิดแถบ + พักเวลา (เจ้าของ: "เอาแบบปัดปิดได้นะ") · กดทำต่อในหน้างานเมื่อไหร่ แถบกลับมา
import { tr } from '../i18n.js';
import { $, h, ic, subjIcon, toast } from '../ui/kit.js';
import { S, subj, fullTitle } from './shared.js';
import { focusElapsed, focusPlan, durText } from '../domain/tasks.js';
import { finish, openNotes, pauseTask, resumeTask, unpauseTask } from './home.js';

let bar = null, tick = 0, key = '', upd = null;

/** งานที่กำลังจับเวลา (หลายงาน = งานที่เริ่มล่าสุด) */
export const nowDoing = tasks => tasks.filter(t => !t.deleted_at && t.status === 'doing').sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] || null;

/** แถบที่ปัดปิดแล้ว: จำเป็น "งาน|เวลาที่พัก" → ทำต่อหรือเริ่มใหม่ = ไม่ตรงแล้ว แถบกลับมาเอง · เปิดแอปใหม่ยังปิดอยู่ */
const CLOSED = 'sabaii.miniClosed';
let closed = (() => { try { const v = JSON.parse(localStorage.getItem(CLOSED)); return Array.isArray(v) ? v : []; } catch { return []; } })();
const setClosed = v => { closed = v; try { localStorage.setItem(CLOSED, JSON.stringify(v)); } catch {} };
const mark = (id, at) => `${id}|${Date.parse(at)}`; // ซิงก์แล้วรูปแบบเวลาเปลี่ยน (Z / +00:00) จึงเทียบเป็นตัวเลข
const isClosed = t => !!t.paused_at && closed.includes(mark(t.id, t.paused_at));
const current = () => nowDoing(S().tasks.filter(t => !isClosed(t)));

/** ปิดแถบ = พักเวลาด้วย (ไม่ให้เวลาเดินต่อโดยมองไม่เห็น) · งานอื่นที่พักค้างอยู่ปิดไปพร้อมกัน ไม่เด้งมาแทน */
async function close(id) {
  const t = S().tasks.find(x => x.id === id); if (!t || t.status !== 'doing') return;
  const before = closed, ran = !t.paused_at, at = t.paused_at || new Date().toISOString();
  setClosed([mark(id, at), ...S().tasks.filter(x => x.status === 'doing' && x.paused_at && x.id !== id).map(x => mark(x.id, x.paused_at))]);
  if (ran) await pauseTask(id, at);
  syncMini();
  toast(ran ? tr`ปิดแถบแล้ว · พักเวลาไว้ให้` : tr`ปิดแถบแล้ว`, { label: tr`เลิกทำ`, run: async () => {
    setClosed(before);
    const now = S().tasks.find(x => x.id === id);
    if (ran && now?.paused_at && mark(id, now.paused_at) === mark(id, at)) await unpauseTask(id); // เวลาเดินต่อเหมือนไม่เคยพัก
    syncMini();
  } });
}

/** ปัดขึ้น = เปิดหน้างาน · ปัดลง/ซ้าย/ขวา = ปิดแถบ · แถบตามนิ้ว · ปัดแล้วไม่นับเป็นแตะ */
function swipe(el, open, shut) {
  let from = null, axis = '', moved = false, going = false;
  const dist = e => (axis === 'x' ? e.clientX - from.x : e.clientY - from.y);
  el.addEventListener('pointerdown', e => { if (!e.button && e.isPrimary && !going) { from = { x: e.clientX, y: e.clientY, at: e.timeStamp, id: e.pointerId }; moved = false; axis = ''; } });
  el.addEventListener('pointermove', e => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (!moved) { if (Math.hypot(dx, dy) < 8) return; moved = true; axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; el.setPointerCapture?.(e.pointerId); el.classList.add('drag'); }
    const d = dist(e);
    el.style.translate = axis === 'x' ? `${d}px 0` : `0 ${d < 0 ? Math.max(-40, d * .5) : d}px`;
    el.style.opacity = axis === 'x' || d > 0 ? Math.max(.3, 1 - Math.abs(d) / (axis === 'x' ? 320 : 160)) : '';
  });
  const end = e => {
    if (!from || e.pointerId !== from.id) return;
    const d = moved ? dist(e) : 0, fast = Math.abs(d) / Math.max(1, e.timeStamp - from.at) > .5; from = null; el.classList.remove('drag');
    const ok = moved && e.type === 'pointerup', far = Math.abs(d);
    if (ok && (axis === 'x' ? far > 90 || (fast && far > 36) : d > 44 || (fast && d > 30))) {
      going = true; const id = el.dataset.id;
      el.style.translate = axis === 'x' ? `${Math.sign(d) * innerWidth}px 0` : '0 130px'; el.style.opacity = 0;
      setTimeout(async () => { try { await shut(id); } finally { going = false; el.style.translate = el.style.opacity = ''; } }, 200);
      return;
    }
    el.style.translate = el.style.opacity = '';
    if (ok && axis === 'y' && d < -24) open();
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
    left.textContent = (paused ? tr`พักอยู่ · ` : '') + (rem >= 0 ? tr`เหลือ ${durText(rem)}` : tr`เลยเวลามา ${durText(-rem)}`);
  };
  upd(); bar.dataset.id = t.id;
  bar.style.setProperty('--c', s.color || '#5B7CFA');
  bar.replaceChildren(
    h('button.mn-open', { type: 'button', onclick: () => openNotes(t.id), 'aria-label': tr`กลับไปหน้างาน ${fullTitle(t)}` },
      h('span.mn-art', { 'aria-hidden': 'true', html: s.id ? subjIcon(s) : ic('notebook') }), h('span.mn-tx', h('b', t.title), left)),
    h('button.mn-btn.big', { type: 'button', onclick: () => (paused ? resumeTask(t.id) : pauseTask(t.id)), 'aria-label': paused ? tr`ทำต่อ` : tr`พัก`, html: ic(paused ? 'play' : 'pause') }),
    h('button.mn-btn', { type: 'button', onclick: () => finish(t.id), 'aria-label': tr`ทำเสร็จแล้ว ${fullTitle(t)}`, html: ic('check') }),
    h('div.mn-bar', { 'aria-hidden': 'true' }, fill));
}

/** เรียกทุกครั้งที่ข้อมูลเปลี่ยน/เปลี่ยนหน้า · วาดใหม่เฉพาะตอนมีอะไรเปลี่ยนจริง (นิ้วแตะค้างอยู่ปุ่มไม่หาย) */
export function syncMini() {
  const t = current(), show = !!t && !document.body.classList.contains('note-mode');
  if (!t && !bar) return;
  if (!bar) {
    bar = h('section', { id: 'mini', 'aria-label': tr`งานที่กำลังทำ`, inert: true });
    swipe(bar, () => { const d = current(); if (d) openNotes(d.id); }, close);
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
