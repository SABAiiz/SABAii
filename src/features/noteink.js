// 0.89 เขียนด้วยนิ้ว/ปากกาลงบนหน้าโน้ตตรง ๆ (เจ้าของ: "ให้มันเขียนตรงนี้ได้เลยเหมือนโน้ตในแอปต่าง ๆ" · เดิมเด้งไปหน้าสมุด)
//   ลายมือเก็บเป็นหน้าหนึ่งในสมุดของวิชานั้น แล้วผูกกับงาน (ระบบเดิม) → ซิงก์ขึ้นบัญชีได้ เปิดแก้ต่อเต็มหน้าในสมุดได้
//   พิกัด: กว้างเต็มแผ่น = 1000 หน่วยของหน้ากระดาษ · เริ่มใต้หัวเรื่องของหน้า (TOP)
// 0.91 ไม่ให้ลายมือหาย: ฝ่ามือไม่ตัดเส้นปากกา · สองเครื่องเขียนพร้อมกันรวมกัน · บันทึกไม่สำเร็จบอกตรง ๆ แล้วลองใหม่ · แผ่นยาวเท่าไรก็เขียนได้
import { tr } from '../i18n.js';
import { h } from '../ui/kit.js';
import { app, S, task } from './shared.js';
import * as G from '../domain/pages.js';
import { inkLog, mergeStrokes } from '../domain/inklog.js';
import { drawStroke } from '../ui/ink.js';

export const TOP = 300, INK = 'tnote', PENS = ['#0B1B4D', '#0A6CF1', '#E45465', '#16B76A'];
const madeHere = t => String(t.id).startsWith(INK);
/** หน้าที่สร้างจากหน้าโน้ต: ป้าย ink ในหัวแถว (รู้ได้แม้เนื้อหน้ายังโหลดไม่เสร็จ) · หน้าก่อน 0.91 ดูจาก id หัวเรื่อง */
export const isInkPage = p => !!p && (p.ink === true || (p.texts || []).some(madeHere));
const linkedPages = taskId => { const ids = new Set(S().attachments.filter(a => a.task_id === taskId && a.kind === 'page').map(a => a.page_id)); return S().pages.filter(p => ids.has(p.id)); };
/** หน้าลายมือของงานนี้ เก่าสุดก่อน (ทุกเครื่องเลือกหน้าเดียวกัน) · มีเกินหนึ่ง = สองเครื่องเริ่มเขียนพร้อมกัน → รวมตอนบันทึก */
const inkPages = taskId => linkedPages(taskId).filter(isInkPage).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id.localeCompare(b.id));
export function inkPageOf(taskId) { const list = inkPages(taskId); return list.find(p => !p.need_body) || list[0] || null; }
async function newPage(t) {
  const s = t.subject_id && S().subjects.find(x => x.id === t.subject_id), own = b => s ? b.subject_id === s.id : !b.subject_id && b.title === 'โน้ตทั่วไป';
  const book = S().books.filter(own).sort((a, b) => a.created_at.localeCompare(b.created_at))[0] || await app.store.addBook(s ? { title: s.name, color: s.color, subject_id: s.id, cover: true } : { title: 'โน้ตทั่วไป', color: '#64748B' });
  const last = app.store.pagesOf(book.id).pop(), p = last && !last.cover && !last.need_body && G.isBlank(last) ? last : await app.store.addPage(book.id);
  const page = await app.store.savePage({ ...p, ink: true, texts: [{ id: G.pid(INK), x: 140, y: 150, w: 760, s: 52, c: '#0B1B4D', v: t.title }] }, false);
  await app.store.updateBook(book.id, { last_page: page.id }); await app.store.linkPage(t.id, page.id);
  return page;
}
/** หน้าที่มีแต่ลายมือจากหน้าโน้ต (ไม่ได้แต่งเพิ่มในสมุด) → รวมเข้าอีกหน้าได้ */
const plain = p => !p.need_body && (p.texts || []).every(madeHere) && !p.imgs?.length && !p.shapes?.length && !p.lines?.length;

/** box = แผ่นที่เขียนได้ (position: relative) · scroller = กล่องที่เลื่อน · onChange = เส้นบนจอเปลี่ยน · onPen = แตะด้วยปากกาทั้งที่ยังไม่ได้เปิดโหมดเขียน
 *  onState('saving' | 'saved' | 'failed', error) = สถานะการบันทึกจริง */
export function createInk({ taskId, box, scroller, onChange, onPen, onState }) {
  const base = h('canvas.ned-ink', { 'aria-hidden': 'true' }), live = h('canvas.ned-ink.live', { 'aria-hidden': 'true' }); box.append(base, live);
  let page = inkPageOf(taskId), color = PENS[0], erasing = false, on = false, k = .4, dead = false; // page = หน้าตามที่เก็บไว้ครั้งล่าสุดที่เราเห็น
  const log = inkLog(page?.strokes);
  const dark = () => document.documentElement.dataset.theme === 'dark' || document.body.classList.contains('nt-night');
  const NIGHT = { [PENS[0]]: '#F2F5FF', [PENS[1]]: '#6FB0FF', [PENS[2]]: '#FF8A95', [PENS[3]]: '#4ADE94' }, shown = s => dark() && NIGHT[s.c] ? { ...s, c: NIGHT[s.c] } : s; // พื้นมืด = โชว์หมึกสว่างขึ้น (ที่เก็บและในสมุดยังเป็นสีเดิม)

  // ---- วาด: ผืนวาดยาวแค่ช่วงที่เห็น + เผื่อบนล่าง (แผ่นยาวเท่าไรก็ได้ ไม่ชนเพดานขนาดผืนวาดของ iPhone/iPad) ----
  const spans = new WeakMap(), span = s => { let r = spans.get(s); if (!r) { r = [Infinity, -Infinity]; for (let i = 1; i < s.p.length; i += 3) { r[0] = Math.min(r[0], s.p[i]); r[1] = Math.max(r[1], s.p[i]); } spans.set(s, r); } return r; };
  const low = (list = log.list) => list.reduce((m, s) => Math.max(m, span(s)[1]), 0);
  let oy = 0, hh = 10, d = 1; // ผืนวาดเริ่มที่ oy (พิกเซลของแผ่น) สูง hh
  const ctxOf = c => { const x = c.getContext('2d'); x.setTransform(d * k, 0, 0, d * k, 0, -(TOP * k + oy) * d); return x; };
  const wipe = c => { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); };
  function draw() {
    wipe(base); const x = ctxOf(base), a = TOP + oy / k - 20, b = TOP + (oy + hh) / k + 20;
    for (const s of log.list) { const [y0, y1] = span(s); if (y1 >= a && y0 <= b) drawStroke(x, shown(s), dark()); }
  }
  const liveDraw = () => { wipe(live); if (cur && !cur.rub) drawStroke(ctxOf(live), shown(cur.s), dark()); };
  function size() {
    const w = box.clientWidth; if (!w) return; k = w / 1000;
    const need = Math.ceil(Math.max(on ? low() - TOP + 420 : low() - TOP + 40, 0) * k); box.style.minHeight = log.list.length || on ? need + 'px' : '';
    d = Math.min(2, devicePixelRatio || 1); hh = Math.min(Math.max(box.offsetHeight, 10), Math.round(innerHeight * 2));
    const W = Math.round(w * d), H = Math.round(hh * d);
    for (const c of [base, live]) { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } c.style.width = w + 'px'; c.style.height = hh + 'px'; }
    if (!place()) draw(); if (cur) liveDraw();
  }
  /** ย้ายผืนวาดตามการเลื่อน · คืน true ถ้าย้าย (วาดใหม่แล้ว) */
  function place() {
    const all = Math.max(box.offsetHeight, 10), view = scroller.clientHeight, top = scroller.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (Math.max(0, top) >= oy && Math.min(all, top + view) <= oy + hh && oy + hh <= all) return false;
    const y = Math.round(Math.max(0, Math.min(all - hh, top - (hh - view) / 2))); if (y === oy) return false;
    oy = y; for (const c of [base, live]) c.style.top = oy + 'px';
    draw(); return true;
  }
  const onScroll = () => { if (place() && cur) liveDraw(); };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  const ro = new ResizeObserver(() => size()); ro.observe(scroller); ro.observe(box);

  // ---- บันทึก ----
  let timer = 0, chain = Promise.resolve(true), dirty = false, busy = false, waited = 0;
  const later = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
  const touched = () => { dirty = true; size(); later(600); onState?.('saving'); onChange?.(); };
  const stored = id => S().pages.find(p => p.id === id) || null;
  /** ของที่เก็บอยู่เปลี่ยน (อีกเครื่องเขียน · แก้ในสมุด · เนื้อหน้าเพิ่งโหลดเสร็จ) → รวมเข้ากับที่เห็นบนจอทันที */
  function adopt() {
    if (dead || busy) return;
    let changed = false;
    const now = page && stored(page.id), best = inkPageOf(taskId);
    if (now && now !== page) { changed = log.adopt(page.strokes, now.strokes); page = now; }
    else if (page && !now) page = null; // หน้าถูกลบจากที่อื่น: ที่เห็นบนจอยังอยู่ · เขียนต่อ = ได้หน้าใหม่พร้อมของเดิม
    if (best && best.id !== page?.id && !(page && best.need_body)) {
      const mine = new Set(best.strokes.map(s => s.id)); changed = log.adopt([], best.strokes) || changed; page = best;
      if (log.list.some(s => !mine.has(s.id))) { dirty = true; later(300); }
    }
    if (changed) { size(); onChange?.(); }
  }
  async function save(last) {
    const t = task(taskId); if (!t) { dirty = false; return; }
    const spare = page ? inkPages(taskId).filter(p => p.id !== page.id && plain(p)) : [];
    if (!dirty && !spare.length) return;
    if (!page || !stored(page.id)) {
      if (!log.list.length) { dirty = false; return; }
      // เครื่องใหม่: เนื้อหน้าที่ผูกไว้ยังโหลดไม่เสร็จ อาจเป็นหน้าลายมือเดิมของโน้ตนี้ → รอแป๊บให้มารวมกัน (ปิดหน้า/นานเกิน = ไม่รอ)
      if (!last && linkedPages(taskId).some(p => p.need_body && !isInkPage(p)) && Date.now() - (waited ||= Date.now()) < 8000) return later(1000);
      page = await newPage(t);
    }
    dirty = false; for (const p of spare) log.adopt([], p.strokes);
    const was = page, list = log.list, need = Math.ceil(low(list) + 120);
    page = await app.store.savePage({ ...was, ink: true, strokes: list, ...(need > G.PAGE_H ? { h: Math.max(need, stored(was.id)?.h || 0) } : {}) }, last, was);
    const more = log.adopt(list, page.strokes);
    if (list.length && !S().attachments.some(a => a.task_id === taskId && a.page_id === page.id)) await app.store.linkPage(taskId, page.id); // อีกเครื่องลบโน้ตไปแล้ว แต่ที่นี่เขียนต่อ
    const have = new Set(list.map(s => s.id));
    for (const p of spare) { // ย้ายเส้นมาหน้านี้ครบแล้ว → เก็บกวาดหน้าที่ซ้ำ · มีเส้นที่เพิ่งเข้ามาระหว่างนี้ = รอบหน้า
      const rest = stored(p.id); if (rest && plain(rest) && rest.strokes.every(s => have.has(s.id))) await app.store.removePage(p.id);
    }
    if (more || spare.length) { size(); onChange?.(); }
  }
  /** คืน true = เก็บครบแล้ว · false = เก็บไม่สำเร็จ (ลองใหม่เองเรื่อย ๆ ระหว่างที่หน้ายังเปิด) */
  function flush(last = false) {
    clearTimeout(timer); if (dead) return chain;
    return chain = chain.then(async () => {
      const had = dirty; busy = true;
      try { await save(last === true); if (!dirty) { waited = 0; if (had) onState?.('saved'); } return true; }
      catch (e) { dirty = true; if (!dead) later(4000); onState?.('failed', e); return false; }
      finally { busy = false; adopt(); }
    });
  }

  // ---- เขียน ----
  let cur = null, pan = null, penSeen = false; const touches = new Map(); // touches = นิ้วที่กำลังเขียน/เลื่อน (ฝ่ามือระหว่างปากกาเขียนไม่นับ)
  const at = e => { const r = base.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top + oy) / k + TOP]; };
  const EV = ['pointermove', 'pointerup', 'pointercancel'], hear = v => EV.forEach((n, i) => (v ? addEventListener : removeEventListener)(n, i ? end : move));
  function begin(e) {
    const [x, y] = at(e); cur = { id: e.pointerId, pen: e.pointerType === 'pen', last: [e.clientX, e.clientY, e.timeStamp], pr: e.pointerType === 'pen' ? e.pressure || .4 : .55, gone: [], s: { id: G.pid('k'), t: 'pen', c: color, w: 9, p: [] } };
    if (erasing || (e.buttons & 32)) { cur.rub = true; rub(x, y); } else { cur.s.p.push(x, y, cur.pr); liveDraw(); }
    hear(true);
  }
  const rub = (x, y) => { const gone = log.take(G.strokesHit(log.list, x, y, 26)); if (gone.length) { cur.gone.push(...gone); draw(); } };
  /** จบเส้นที่กำลังเขียน · keep = false → ไม่นับเส้นนี้ (นิ้วที่สองแตะ = ตั้งใจเลื่อน) */
  function done(keep = true) {
    const c = cur; if (!c) return; cur = null; wipe(live);
    if (c.rub) { if (!keep) { log.back(c.gone); draw(); } else if (c.gone.length) { log.rubbed(c.gone); touched(); } }
    else if (keep && c.s.p.length) { log.add({ ...c.s, p: G.thin(c.s.p) }); touched(); }
  }
  function move(e) {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, e.clientY);
    if (pan) { if (touches.has(e.pointerId)) scroller.scrollTop = pan.top - (midY() - pan.y); return; }
    if (!cur || e.pointerId !== cur.id) return;
    for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const [x, y] = at(q); if (cur.rub) { rub(x, y); continue; }
      const dt = Math.max(1, q.timeStamp - cur.last[2]), v = Math.hypot(q.clientX - cur.last[0], q.clientY - cur.last[1]) / dt; cur.pr = q.pointerType === 'pen' ? Math.max(.08, q.pressure) : G.speedPressure(cur.pr, v); cur.last = [q.clientX, q.clientY, q.timeStamp];
      cur.s.p.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(cur.pr * 100) / 100);
    }
    if (!cur.rub) liveDraw();
  }
  function end(e) {
    const finger = touches.delete(e.pointerId);
    if (cur && e.pointerId === cur.id) done();
    else if (finger && pan) pan = touches.size ? panFrom() : null;
    if (!cur && !touches.size) hear(false); // ยังมีปากกาหรือนิ้วอื่นอยู่ = ฟังต่อ (เดิมยกฝ่ามือแล้วเลิกฟัง ปากกาเขียนไม่ติดอีกเลย)
  }
  const midY = () => [...touches.values()].reduce((a, b) => a + b, 0) / Math.max(1, touches.size), panFrom = () => ({ top: scroller.scrollTop, y: midY() });
  /** ปากกาแตะ = ปากกาเป็นหลัก: ฝ่ามือที่วางอยู่ก่อนไม่นับ · เส้นปากกาที่ค้าง (เครื่องไม่บอกว่ายก) เก็บไว้ก่อน */
  function penFirst() { penSeen = true; touches.clear(); pan = null; if (cur) done(cur.pen); }
  live.addEventListener('pointerdown', e => {
    if (!on || e.button > 0) return; e.preventDefault();
    if (e.pointerType === 'pen') penFirst();
    else if (e.pointerType === 'touch') {
      if (cur?.pen) return; // ฝ่ามือระหว่างที่ปากกาเขียนอยู่
      touches.set(e.pointerId, e.clientY); hear(true);
      if (touches.size > 1 || penSeen) { done(false); pan = panFrom(); return; } // สองนิ้ว (หรือใช้ปากกาอยู่) = เลื่อนหน้า
    }
    if (!cur) begin(e);
  });
  // ปากกาแตะแผ่นทั้งที่ยังพิมพ์อยู่ = เขียนได้ทันที
  const penDown = e => { if (on || e.pointerType !== 'pen') return; e.preventDefault(); e.stopPropagation(); penFirst(); onPen?.(); begin(e); }, penTouch = e => { if (e.touches[0]?.touchType === 'stylus') e.preventDefault(); };
  box.addEventListener('pointerdown', penDown, true); box.addEventListener('touchstart', penTouch, { passive: false });
  const unsub = app.store.subscribe(adopt);
  requestAnimationFrame(size);
  if (inkPages(taskId).length > 1) later(300);
  return {
    get count() { return log.list.length; }, get on() { return on; }, get color() { return color; }, get erasing() { return erasing; }, get canUndo() { return log.canUndo; }, get page() { return page; },
    mode(v) { on = v; box.classList.toggle('inking', v); size(); }, pick(c) { color = c; erasing = false; }, erase(v) { erasing = v; },
    undo() { if (log.undo()) touched(); },
    flush, size,
    /** ลบลายมือทั้งหมดของโน้ตนี้ · คืนฟังก์ชันเลิกทำ */
    async clear() {
      if (!await flush(true)) throw new Error(tr`บันทึกลายมือไม่สำเร็จ ลองอีกครั้ง`); if (!page) return null;
      const keep = log.list, was = page, att = S().attachments.find(a => a.task_id === taskId && a.page_id === was.id);
      dead = true; // หลังจากนี้ไม่บันทึก ไม่รับของใหม่มาวาด
      try { await app.store.savePage({ ...was, strokes: [] }, false, was); if (att) await app.store.removeAttachment(att.id); } catch (e) { dead = false; throw e; }
      log.clear();
      return async () => { const t = task(taskId); if (!t) return; const p = stored(was.id) || await newPage(t); await app.store.savePage({ ...p, strokes: mergeStrokes([], keep, p.strokes) }, false, p); await app.store.linkPage(taskId, p.id); };
    },
    /** เลิกใช้ (ผู้เรียกบันทึกด้วย flush(true) ก่อนแล้ว) */
    close() { dead = true; clearTimeout(timer); unsub(); ro.disconnect(); scroller.removeEventListener('scroll', onScroll); hear(false); },
  };
}
