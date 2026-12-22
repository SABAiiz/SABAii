// 0.89 เขียนด้วยนิ้ว/ปากกาลงบนหน้าโน้ตตรง ๆ (เจ้าของ: "ให้มันเขียนตรงนี้ได้เลยเหมือนโน้ตในแอปต่าง ๆ" · เดิมเด้งไปหน้าสมุด)
//   ลายมือเก็บเป็นหน้าหนึ่งในสมุดของวิชานั้น แล้วผูกกับงาน (ระบบเดิม) → ซิงก์ขึ้นบัญชีได้ เปิดแก้ต่อเต็มหน้าในสมุดได้
//   พิกัด: กว้างเต็มแผ่น = 1000 หน่วยของหน้ากระดาษ · เริ่มใต้หัวเรื่องของหน้า (TOP) · หน้าที่สร้างจากตรงนี้จำได้จาก id หัวเรื่องที่ขึ้นต้น INK
import { h } from '../ui/kit.js';
import { app, S, task } from './shared.js';
import * as G from '../domain/pages.js';
import { drawStroke } from '../ui/ink.js';

export const TOP = 300, INK = 'tnote', PENS = ['#0B1B4D', '#0A6CF1', '#E45465', '#16B76A'];
export const isInkPage = p => !!p && (p.texts || []).some(t => String(t.id).startsWith(INK));
/** หน้าลายมือของงานนี้ (หน้าล่าสุดที่เขียนจากหน้าโน้ต) */
export function inkPageOf(taskId) {
  const ids = S().attachments.filter(a => a.task_id === taskId && a.kind === 'page').map(a => a.page_id);
  return S().pages.filter(p => ids.includes(p.id) && isInkPage(p)).pop() || null;
}
async function newPage(t) {
  const s = t.subject_id && S().subjects.find(x => x.id === t.subject_id), own = b => s ? b.subject_id === s.id : !b.subject_id && b.title === 'โน้ตทั่วไป';
  const book = S().books.filter(own).sort((a, b) => a.created_at.localeCompare(b.created_at))[0] || await app.store.addBook(s ? { title: s.name, color: s.color, subject_id: s.id, cover: true } : { title: 'โน้ตทั่วไป', color: '#64748B' });
  const last = app.store.pagesOf(book.id).pop(), p = last && !last.cover && !last.need_body && G.isBlank(last) ? last : await app.store.addPage(book.id);
  const page = await app.store.savePage({ ...p, texts: [{ id: G.pid(INK), x: 140, y: 150, w: 760, s: 52, c: '#0B1B4D', v: t.title }] }, false);
  await app.store.updateBook(book.id, { last_page: page.id }); await app.store.linkPage(t.id, page.id);
  return page;
}

/** box = แผ่นที่เขียนได้ (position: relative) · scroller = กล่องที่เลื่อน · onChange = มีการแก้ · onPen = แตะด้วยปากกาทั้งที่ยังไม่ได้เปิดโหมดเขียน */
export function createInk({ taskId, box, scroller, onChange, onPen }) {
  const base = h('canvas.ned-ink', { 'aria-hidden': 'true' }), live = h('canvas.ned-ink.live', { 'aria-hidden': 'true' }); box.append(base, live);
  const page0 = inkPageOf(taskId); let page = page0, seen = page0, strokes = [...(page0?.strokes || [])], undo = [], color = PENS[0], erasing = false, on = false, timer = 0, chain = Promise.resolve(), k = .4, dirty = false, dead = false;
  const dark = () => document.documentElement.dataset.theme === 'dark' || document.body.classList.contains('nt-night');
  const NIGHT = { [PENS[0]]: '#F2F5FF', [PENS[1]]: '#6FB0FF', [PENS[2]]: '#FF8A95', [PENS[3]]: '#4ADE94' }, shown = s => dark() && NIGHT[s.c] ? { ...s, c: NIGHT[s.c] } : s; // พื้นมืด = โชว์หมึกสว่างขึ้น (ที่เก็บและในสมุดยังเป็นสีเดิม)
  const low = () => strokes.reduce((m, s) => { for (let i = 1; i < s.p.length; i += 3) if (s.p[i] > m) m = s.p[i]; return m; }, 0);
  const ctxOf = c => { const d = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d'); x.setTransform(d * k, 0, 0, d * k, 0, -TOP * k * d); return x; };
  function draw() { const x = ctxOf(base); x.clearRect(0, TOP, 1000, base.height); for (const s of strokes) drawStroke(x, shown(s), dark()); }
  function size() {
    const w = scroller.clientWidth; if (!w) return; k = w / 1000;
    const need = Math.ceil(Math.max(on ? low() - TOP + 420 : low() - TOP + 40, 0) * k); box.style.minHeight = strokes.length || on ? need + 'px' : '';
    const hh = Math.min(6000, Math.max(box.offsetHeight, 10)), d = Math.min(2, devicePixelRatio || 1);
    for (const c of [base, live]) { const W = Math.round(w * d), H = Math.round(hh * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.width = w + 'px'; c.style.height = hh + 'px'; } }
    draw();
  }
  const ro = new ResizeObserver(() => size()); ro.observe(scroller); ro.observe(box);
  // ---- บันทึก ----
  function flush(notify = false) {
    clearTimeout(timer); if (!dirty && !notify) return chain;
    chain = chain.then(async () => {
      if (!dirty) return; dirty = false; const list = strokes.slice(), t = task(taskId); if (!t) return;
      if (!page) { if (!list.length) return; page = seen = await newPage(t); }
      const need = Math.ceil(list.reduce((m, s) => { for (let i = 1; i < s.p.length; i += 3) if (s.p[i] > m) m = s.p[i]; return m; }, 0) + 120), now = S().pages.find(p => p.id === page.id); if (!now) { page = null; dirty = true; return; }
      page = seen = await app.store.savePage({ ...seen, strokes: list, ...(need > G.PAGE_H ? { h: Math.max(need, now.h || 0) } : {}) }, notify, seen);
    }).catch(() => { dirty = true; });
    return chain;
  }
  const put = list => { undo.push(strokes); if (undo.length > 60) undo.shift(); strokes = list; dirty = true; size(); clearTimeout(timer); timer = setTimeout(flush, 600); onChange?.(); };
  // ---- เขียน ----
  let cur = null, pan = null, penSeen = false; const touches = new Map();
  const at = e => { const r = base.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k + TOP]; };
  const clearLive = () => ctxOf(live).clearRect(0, TOP, 1000, live.height);
  function begin(e) {
    const [x, y] = at(e); cur = { id: e.pointerId, last: [e.clientX, e.clientY, e.timeStamp], pr: e.pointerType === 'pen' ? e.pressure || .4 : .55, before: strokes, s: { id: G.pid('k'), t: 'pen', c: color, w: 9, p: [] } };
    if (erasing || (e.buttons & 32)) { cur.rub = true; rub(x, y); } else { cur.s.p.push(x, y, cur.pr); liveDraw(); }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  const rub = (x, y) => { const hit = new Set(G.strokesHit(strokes, x, y, 26)); if (hit.size) { strokes = strokes.filter(s => !hit.has(s.id)); draw(); } };
  const liveDraw = () => { clearLive(); drawStroke(ctxOf(live), shown(cur.s), dark()); };
  function move(e) {
    if (pan && touches.has(e.pointerId)) { touches.set(e.pointerId, e.clientY); const y = [...touches.values()].reduce((a, b) => a + b, 0) / touches.size; scroller.scrollTop = pan.top - (y - pan.y); return; }
    if (!cur || e.pointerId !== cur.id) return;
    for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const [x, y] = at(q); if (cur.rub) { rub(x, y); continue; }
      const dt = Math.max(1, q.timeStamp - cur.last[2]), v = Math.hypot(q.clientX - cur.last[0], q.clientY - cur.last[1]) / dt; cur.pr = q.pointerType === 'pen' ? Math.max(.08, q.pressure) : G.speedPressure(cur.pr, v); cur.last = [q.clientX, q.clientY, q.timeStamp];
      cur.s.p.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(cur.pr * 100) / 100);
    }
    if (!cur.rub) liveDraw();
  }
  function off() { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); }
  function end(e) {
    if (touches.has(e.pointerId)) { touches.delete(e.pointerId); if (pan) { if (!touches.size) { pan = null; off(); } else pan = panFrom(); return; } }
    if (!cur || e.pointerId !== cur.id) return; const c = cur; cur = null; off(); clearLive();
    if (c.rub) { const now = strokes; if (now !== c.before) { strokes = c.before; put(now); } return; }
    if (c.s.p.length) { const p = G.thin(c.s.p); put([...strokes, { ...c.s, p }]); }
  }
  const panFrom = () => ({ top: scroller.scrollTop, y: [...touches.values()].reduce((a, b) => a + b, 0) / Math.max(1, touches.size) });
  live.addEventListener('pointerdown', e => {
    if (!on || e.button > 0) return; e.preventDefault(); if (e.pointerType === 'pen') penSeen = true;
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, e.clientY);
      if (touches.size > 1 || penSeen) { if (cur) { strokes = cur.before; cur = null; clearLive(); draw(); } pan = panFrom(); addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); return; } // สองนิ้ว (หรือใช้ปากกาอยู่) = เลื่อนหน้า
    }
    if (!cur) begin(e);
  });
  // ปากกาแตะแผ่นทั้งที่ยังพิมพ์อยู่ = เขียนได้ทันที
  const penDown = e => { if (on || e.pointerType !== 'pen') return; e.preventDefault(); e.stopPropagation(); penSeen = true; onPen?.(); begin(e); }, penTouch = e => { if (e.touches[0]?.touchType === 'stylus') e.preventDefault(); };
  box.addEventListener('pointerdown', penDown, true); box.addEventListener('touchstart', penTouch, { passive: false });
  requestAnimationFrame(size);
  return {
    get count() { return strokes.length; }, get on() { return on; }, get color() { return color; }, get erasing() { return erasing; }, get canUndo() { return undo.length > 0; }, get page() { return page; },
    mode(v) { on = v; box.classList.toggle('inking', v); size(); }, pick(c) { color = c; erasing = false; }, erase(v) { erasing = v; },
    undo() { if (!undo.length) return; strokes = undo.pop(); dirty = true; size(); clearTimeout(timer); timer = setTimeout(flush, 600); onChange?.(); },
    flush, size,
    /** ลบลายมือทั้งหมดของโน้ตนี้ · คืนฟังก์ชันเลิกทำ */
    async clear() {
      await flush(); if (!page) return null; const keep = strokes.slice(), id = page.id, att = S().attachments.find(a => a.task_id === taskId && a.page_id === id), was = seen;
      await app.store.savePage({ ...was, strokes: [] }, false, was); if (att) await app.store.removeAttachment(att.id); strokes = []; undo = []; dirty = false; dead = true;
      return async () => { const p = S().pages.find(x => x.id === id); if (!p || !task(taskId)) return; await app.store.savePage({ ...p, strokes: keep }, false); await app.store.linkPage(taskId, id); };
    },
    async close() { if (!dead) await flush(true); ro.disconnect(); off(); },
  };
}
