// 0.71.0 สตอรี่ของห้องแบบ IG (เจ้าของ: "ให้เป็นแบบนี้ คล้ายไอจี ดูสตอรี่ได้ด้วย")
//   เต็มจอ · แตะขวา/ซ้าย = ถัดไป/ย้อน · แตะค้าง = หยุดและซ่อนปุ่ม · ปัดข้าง = คนถัดไป (หมุนแบบลูกบาศก์) · ปัดลง = ปิดกลับเข้าวง · ปัดขึ้น = เปิดโพสต์
//   พิมพ์ตอบหรือส่งอีโมจิได้ในตัว (เข้าที่คุยใต้งานนั้น) · เนื้อหา = งานที่เพื่อนโพสต์ใน 7 วัน
//   ไม่ import room.js (กันวนกัน) — room.js ส่งของที่ต้องใช้มาทาง D
import { h, ic, put, toast, openModal, calmMotion } from '../ui/kit.js';

const EMO = ['😂', '😮', '😍', '😢', '👏', '🔥']; // รีแอ็กชัน = อิโมจิจริงของเครื่อง (แบบเดียวกับแชท)
/** แต่ละชิ้นค้างกี่มิลลิวินาที: รูปกระดาน 7 วิ · ข้อความตามความยาว 5–9 วิ */
export const storyMs = c => c.photo ? 7000 : Math.max(5000, Math.min(9000, 4000 + `${c.title || ''}${c.note || ''}`.length * 45));
/** ปล่อยนิ้วแล้วไปคนถัดไปไหม: ลากเกิน 28% ของจอ หรือปัดเร็ว */
export const commits = (dx, w, v) => Math.abs(dx) > w * .28 || (Math.abs(v) > .45 && Math.abs(dx) > 24 && Math.sign(v) === Math.sign(dx));
/** หน้าลูกบาศก์ที่ตำแหน่ง q (0 = เต็มจอ · 1 = พ้นขวา · -1 = พ้นซ้าย) หมุนรอบขอบที่ติดกัน */
export const cubeAt = q => ({ transform: `translateX(${(q * 100).toFixed(3)}%) rotateY(${(q * 90).toFixed(3)}deg)`, transformOrigin: q > 0 ? '0 50%' : '100% 50%' });

const drafts = new Map(); // การ์ด → ที่พิมพ์ตอบค้างไว้ (เปลี่ยนชิ้น/ปัดไปดูโพสต์/ส่งไม่ออก แล้วกลับมา ยังอยู่)
/** people = [{ id, name, mine, cs: [การ์ด], start }] · at = เริ่มที่คนไหน */
export function openStories(people, at, D) {
  let pi = at, ci = Math.min(people[at].start, people[at].cs.length - 1), closed = false, typing = false, busy = false;
  const saving = new Set(); // การ์ดที่กำลังบันทึก "ฉันส่งแล้ว" (แยกทีละใบ: ปัดไปคนอื่นระหว่างรอ ปุ่มของคนนั้นต้องกดได้)
  let elapsed = 0, last = 0, checked = 0, raf = 0, held = false, downAt = 0, eat = false, drag = null, side = null;
  const cube = h('div.sy-cube'), dim = h('div.sy-dim', { onclick: () => modal.close(true) });
  const arrow = (cls, icon, label, d) => h('button.sy-arr.' + cls, { type: 'button', 'aria-label': label, html: ic(icon), onclick: () => go(ci + d) });
  const body = h('div.sy-v', { tabindex: '-1' }, dim, arrow('l', 'left', 'ย้อน', -1), cube, arrow('r', 'right', 'ถัดไป', 1));
  const ringOf = () => document.querySelector(`#page .sy-ring[data-by="${CSS.escape(people[pi].id)}"] .sy-r`);
  const modal = openModal({ title: 'สตอรี่', label: `สตอรี่ของห้อง ${D.room.name}`, body, onClose: () => { closed = true; cancelAnimationFrame(raf); D.rerender(); shrink(); } });
  modal.box.classList.add('rm-story-modal');
  let now = panel(pi, ci);
  cube.append(now);

  /* ---- เปิดขยายจากวง · ปิดหดกลับเข้าวง ---- */
  function fromRing(r) { const c = cube.getBoundingClientRect(); return `translate(${r.left + r.width / 2 - c.left - c.width / 2}px, ${r.top + r.height / 2 - c.top - c.height / 2}px) scale(${(r.width / c.width).toFixed(4)})`; }
  function shrink() {
    const ring = ringOf(), r = ring?.getBoundingClientRect(), here = getComputedStyle(cube).transform;
    ring?.closest('button')?.focus?.({ preventScroll: true });
    if (calmMotion()) return;
    cube.style.transform = ''; const to = r?.width && r.bottom > 0 && r.top < innerHeight ? fromRing(r) : 'translateY(60px) scale(.9)';
    cube.animate([{ transform: here === 'none' ? 'none' : here, opacity: 1 }, { opacity: 1, offset: .55 }, { transform: to, opacity: 0, borderRadius: '50%' }], { duration: 260, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
    for (const el of [dim, ...body.querySelectorAll('.sy-arr')]) el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
  }
  if (!calmMotion()) { const r = ringOf()?.getBoundingClientRect(); if (r?.width) { cube.animate([{ transform: fromRing(r), opacity: .2, borderRadius: '50%' }, { opacity: 1, offset: .4 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.85,.25,1)' }); dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); } }

  /* ---- วาดหนึ่งชิ้น ---- */
  function panel(p, k) { const el = h('section.sy-p'); paint(el, p, k); return el; }
  function paint(el, p, k) {
    const who = people[p], card = who.cs[k], live = D.current(card.id), c = live || card, gone = !live;
    el._card = c.id; el._gone = gone;
    const by = c.by_id ? D.member(c.by_id) : null, s = D.subject(c), due = D.due(c), ev = D.isEvent(c);
    const name = who.mine ? 'สตอรี่ของคุณ' : who.name, size = c.title.length <= 16 ? '.xl' : c.title.length <= 40 ? '.l' : '';
    let stage;
    if (c.photo) { const ph = h('span.sy-ph'); stage = [D.photo(h('span.sy-bl', { 'aria-hidden': 'true' }), c.photo), D.fullPhoto(ph, c.photo)]; }
    else stage = [h('span.sy-mark', { 'aria-hidden': 'true', html: D.icon(c) }), h('div.sy-note' + size, h('b', c.title), c.note ? h('p', c.note) : '')];
    put(el,
      h('div.sy-stage' + (c.photo ? '' : '.txt'), { style: { '--c': s?.color || '#5B6B8C' } }, stage,
        h('button.sy-prev', { type: 'button', 'aria-label': 'ชิ้นก่อนหน้า', onclick: tap(-1) }),
        h('button.sy-next', { type: 'button', 'aria-label': p === people.length - 1 && k === who.cs.length - 1 ? 'ปิด' : 'ชิ้นถัดไป', onclick: tap(1) })),
      h('div.sy-hud',
        h('div.sy-bars', { 'aria-hidden': 'true' }, who.cs.map((_, i) => h('i' + (i < k ? '.on' : i === k ? '.cur' : ''), h('b')))),
        h('div.sy-top',
          h(by && !by.me ? 'button.sy-by' : 'div.sy-by', by && !by.me ? { type: 'button', 'aria-label': 'ดูโปรไฟล์ ' + name, onclick: () => leave(() => D.profile(c.by_id)) } : {},
            by ? D.face(by, 36) : '', h('span.sy-who', h('b', name), h('small', D.since(c)))),
          h('span.sy-count', { role: 'status' }, `${k + 1}/${who.cs.length}`),
          h('button.sy-x', { type: 'button', 'aria-label': 'ปิด', html: ic('close'), onclick: () => modal.close(true) }))),
      h('div.sy-foot',
        h('div.sy-info',
          h('div.sy-chips', c.subject ? h('span.sy-sj', (s?.name || c.subject).replace(/^ภาษา/, '')) : '', due.text ? h('span.sy-due' + (due.hot ? '.hot' : ''), due.text) : ''),
          c.photo ? h('h3.sy-title', c.title) : '', c.photo && c.note ? h('p.sy-sub', c.note) : ''),
        h('div.sy-acts'), foot(c, who, gone)));
    acts(el, c, gone);
  }
  function acts(el, c, gone) {
    const done = D.done(c), mine = D.inMine(c), faces = (c.done_by || []).map(D.member).filter(Boolean).slice(0, 3), n = (c.done_by || []).length || c.done || 0;
    put(el.querySelector('.sy-acts'), gone ? h('small.sy-sent', 'งานนี้ไม่อยู่ในห้องแล้ว') : [
      h('button.sy-sent', { type: 'button', onclick: () => leave(() => D.details(c)), 'aria-label': n ? `ส่งแล้ว ${n} คน · ดูรายชื่อ` : 'ยังไม่มีใครส่ง · ดูรายละเอียด' },
        faces.length ? h('span.sy-faces', { 'aria-hidden': 'true' }, faces.map(m => D.face(m, 24))) : '', n ? `ส่งแล้ว ${n} คน` : 'ยังไม่มีใครส่ง'),
      D.isEvent(c) ? D.rsvp(c, 'sy-rsvp') : h('button.sy-done' + (done ? '.on' : ''), { type: 'button', disabled: done || saving.has(c.id), onclick: async () => {
        saving.add(c.id); acts(el, c, false); await D.markDone(c); saving.delete(c.id); if (!closed && el._card === c.id) acts(el, D.current(c.id) || c, false);
      } }, done ? [h('span', { html: ic('check') }), 'ส่งแล้ว'] : saving.has(c.id) ? 'กำลังบันทึก…' : 'ฉันส่งแล้ว'),
      h('button.sy-mine' + (mine ? '.on' : ''), { type: 'button', disabled: mine, onclick: async () => { await D.addMine(c); if (!closed && el._card === c.id) acts(el, c, false); } }, h('span', { html: ic(mine ? 'check' : 'plus') }), 'งานฉัน')]);
  }
  /** แถวล่างสุด: ช่องตอบ + หัวใจ + แชร์ · ของตัวเอง = ดูที่เพื่อนคุยกัน */
  function foot(c, who, gone) {
    if (gone) return '';
    const share = h('a.sy-ico', { href: D.share(c), target: '_blank', rel: 'noopener', 'aria-label': 'ส่งงานนี้ใน LINE', html: ic('share') });
    if (who.mine) return h('div.sy-reply', h('button.sy-ask', { type: 'button', onclick: () => leave(() => D.post(c)) }, 'ดูที่เพื่อนคุยกัน'), share);
    const inp = h('input.sy-ask', { type: 'text', maxlength: 500, placeholder: `ตอบ ${who.name}…`, 'aria-label': `ตอบ ${who.name} เรื่องงานนี้`, enterkeyhint: 'send', autocomplete: 'off',
      onfocus: () => { typing = true; body.classList.add('typing'); },
      onblur: () => setTimeout(() => { if (document.activeElement === inp) return; typing = false; body.classList.remove('typing'); }, 60),
      oninput: () => { const v = inp.value; form.classList.toggle('has', !!v.trim()); v.trim() ? drafts.set(c.id, v) : drafts.delete(c.id); } });
    const send = async (text, quiet) => { const ok = await D.reply(c, text); if (ok && !quiet) toast('ส่งแล้ว อยู่ในที่คุยใต้งานนี้', null, { ok: true }); return ok; };
    const liked = D.liked(c);
    const heart = h('button.sy-ico.sy-heart' + (liked ? '.on' : ''), { type: 'button', 'aria-pressed': String(liked), 'aria-label': 'ถูกใจ', html: ic('heart'), onclick: async () => {
      const on = !heart.classList.contains('on'); heart.classList.toggle('on', on); heart.setAttribute('aria-pressed', String(on));
      if (on) { navigator.vibrate?.(8); fly('❤️'); }
      if (!await D.like(c, on)) { heart.classList.toggle('on', !on); heart.setAttribute('aria-pressed', String(!on)); }
    } });
    const form = h('form.sy-reply', { 'data-card': c.id, onsubmit: async e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; inp.value = ''; drafts.delete(c.id); form.classList.remove('has'); inp.blur(); if (!await send(t) && !drafts.has(c.id)) { drafts.set(c.id, t); if (!closed) restore(now.querySelector(`.sy-reply[data-card="${CSS.escape(c.id)}"]`), t); } } },
      h('div.sy-emo', { role: 'group', 'aria-label': 'ตอบด้วยอีโมจิ' }, EMO.map(x => h('button', { type: 'button', 'aria-label': 'ส่ง ' + x, onpointerdown: e => e.preventDefault(), onclick: () => { inp.blur(); fly(x); send(x, !calmMotion()); } }, x))),
      inp, h('button.sy-send', { type: 'submit' }, 'ส่ง'), D.canLike(c) ? heart : '', share);
    restore(form, drafts.get(c.id));
    return form;
  }
  function restore(form, text) { const i = form?.querySelector('input.sy-ask'); if (!i || !text || i.value) return; i.value = text; form.classList.add('has'); }
  /** อีโมจิลอยขึ้นจากช่องตอบ */
  function fly(x) {
    const n = 7;
    if (calmMotion() || closed) return;
    const w = cube.offsetWidth, hgt = cube.offsetHeight;
    for (let i = 0; i < n; i++) {
      const el = h('span.sy-fly', { 'aria-hidden': 'true', style: { left: (n === 1 ? 50 : 12 + i * 76 / (n - 1)) + '%' } }, x), sway = (i % 2 ? 1 : -1) * w * .06; cube.append(el);
      el.animate([{ transform: 'translateY(0) scale(.4)', opacity: 0 }, { transform: `translate(${sway}px, ${-hgt * .3}px) scale(1.15)`, opacity: 1, offset: .35 }, { transform: `translate(${-sway}px, ${-hgt * (.62 + (i % 3) * .09)}px) scale(1)`, opacity: 0 }], { duration: 1100 + (i % 3) * 220, delay: i * 45, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' });
      setTimeout(() => el.remove(), 1900);
    }
  }

  /* ---- เดินเรื่อง ---- */
  const seen = () => { D.seen(people[pi].cs[ci].id); const nx = people[pi].cs[ci + 1] || people[pi + 1]?.cs[people[pi + 1].start]; if (nx?.photo) D.warm(nx.photo); };
  const leave = fn => { modal.close(true); setTimeout(fn, 320); }; // ให้ประวัติถอยเสร็จก่อนค่อยเปิดหน้าใหม่
  function tap(d) { return e => { if (eat && e.detail) { eat = false; return; } go(ci + d); }; }
  /** ปุ่มที่กดอยู่ถูกวาดใหม่ = โฟกัสหลุดไปนอกหน้า ปุ่มลูกศรบนคีย์บอร์ดใช้ไม่ได้ → ดึงกลับ */
  const refocus = () => { if (!body.contains(document.activeElement)) body.focus({ preventScroll: true }); };
  function go(n) {
    if (closed || busy) return;
    if (n < 0) { if (pi) return swing(-1, 0, people[pi - 1].cs.length - 1); elapsed = 0; return; }
    if (n >= people[pi].cs.length) return pi < people.length - 1 ? swing(1) : modal.close(true);
    ci = n; elapsed = 0; paint(now, pi, ci); refocus(); seen();
  }
  const neighbour = (d, k) => { if (side?.d !== d) { side?.el.remove(); side = { d, k: k ?? people[pi + d].start, el: null }; side.el = panel(pi + d, side.k); cube.append(side.el); } return side; };
  const place = (el, q) => Object.assign(el.style, cubeAt(q));
  /** หมุนไปคนข้าง ๆ · from = ลากมาแล้วเท่าไร (-1..1) */
  function swing(d, from = 0, k) {
    const s = neighbour(d, k), old = now, ms = calmMotion() ? 0 : Math.round(380 * (1 - Math.abs(from) * .6));
    busy = true;
    const end = () => { if (!busy) return; old.remove(); now = s.el; side = null; pi += d; ci = s.k; elapsed = 0; now.getAnimations().forEach(a => a.cancel()); now.style.transform = now.style.transformOrigin = ''; busy = false; if (!closed) { refocus(); seen(); } };
    spin(old, from, -d, ms); spin(s.el, from + d, 0, ms); ms ? setTimeout(end, ms) : end();
  }
  function spin(el, a, b, ms) {
    const origin = (a || b) > 0 ? '0 50%' : '100% 50%'; el.style.transformOrigin = origin;
    if (ms) el.animate([{ transform: cubeAt(a).transform }, { transform: cubeAt(b).transform }], { duration: ms, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'forwards' });
  }
  function back(from) { // ลากไม่ถึง = หมุนกลับที่เดิม
    const s = side; busy = true; spin(now, from, 0, 240); if (s) spin(s.el, from + s.d, s.d, 240);
    setTimeout(() => { now.getAnimations().forEach(a => a.cancel()); now.style.transform = now.style.transformOrigin = ''; s?.el.remove(); side = null; busy = false; }, 240);
  }
  const loading = () => { const ph = now.querySelector('.sy-ph'); return !!ph && ph.classList.contains('ld-img') && !ph.style.backgroundImage; };
  const tick = t => {
    if (closed) return;
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    if (!typing && !busy && !held && t - checked > 800) { checked = t; const c = people[pi].cs[ci]; if (!!now._gone !== !D.current(c.id) && !now.querySelector('.sy-reply.has')) paint(now, pi, ci); } // เพื่อนลบโพสต์ระหว่างดูอยู่ = ปุ่มส่ง/ตอบหายทันที
    const on = !held && !saving.has(people[pi].cs[ci].id) && !typing && !now.querySelector('.sy-reply.has') && !busy && !document.hidden && !loading() && body.isConnected && !document.querySelector('.confirm');
    if (on) elapsed += dt;
    const dur = storyMs(people[pi].cs[ci]), fill = now.querySelector('.sy-bars i.cur > b');
    if (fill) fill.style.transform = `scaleX(${Math.min(1, elapsed / dur)})`;
    body.classList.toggle('held', held && !drag?.axis && Date.now() - downAt > 300); // แตะค้าง = ซ่อนปุ่ม เห็นรูปเต็ม ๆ
    if (elapsed >= dur && on) go(ci + 1);
    raf = requestAnimationFrame(tick);
  };

  /* ---- นิ้ว ---- */
  cube.addEventListener('pointerdown', e => {
    if (busy || !e.isPrimary || e.button || !e.target.closest('.sy-stage')) return; // นิ้วที่สองไม่เริ่มท่าใหม่ (เดิมทับของนิ้วแรก จอเอียงค้าง)
    if (typing) { eat = true; document.activeElement?.blur(); return; } // กำลังพิมพ์ = แตะรูปเพื่อเก็บคีย์บอร์ด ไม่ใช่ไปชิ้นถัดไป
    eat = false; held = true; downAt = Date.now(); drag = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: '', dx: 0, dy: 0, v: 0, lx: e.clientX, ly: e.clientY, t: performance.now() };
  });
  cube.addEventListener('pointermove', e => {
    const s = drag; if (!s || e.pointerId !== s.id) return;
    s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.max(Math.abs(s.dx), Math.abs(s.dy)) < 8) return;
      s.axis = Math.abs(s.dx) > Math.abs(s.dy) ? 'x' : s.dy > 0 ? 'y' : 'up'; eat = true; try { cube.setPointerCapture(e.pointerId); } catch {}
    }
    const t = performance.now(), gap = Math.max(1, t - s.t); s.v = s.v * .5 + (s.axis === 'x' ? e.clientX - s.lx : e.clientY - s.ly) / gap * .5; s.t = t; s.lx = e.clientX; s.ly = e.clientY;
    if (s.axis === 'x') {
      const d = s.dx < 0 ? 1 : -1, has = !!people[pi + d], q = s.dx / cube.offsetWidth;
      if (has) { const n = neighbour(d); s.q = q; place(now, q); place(n.el, q + d); } else { side?.el.remove(); side = null; s.q = q * .22; place(now, s.q); }
    } else if (s.axis === 'y') {
      const p = Math.max(0, s.dy) / innerHeight; cube.style.transform = `translateY(${Math.max(0, s.dy)}px) scale(${(1 - p * .45).toFixed(4)})`; cube.style.borderRadius = Math.min(28, s.dy / 4) + 'px'; dim.style.opacity = 1 - p * 1.1;
    }
  });
  const up = e => {
    const s = drag; if (!held || s && e.pointerId !== s.id) return; held = false; drag = null;
    if (!s?.axis) { if (Date.now() - downAt > 300) eat = true; return; }
    const stop = e.type === 'pointercancel', w = cube.offsetWidth;
    if (s.axis === 'x') { const d = s.dx < 0 ? 1 : -1; return !stop && people[pi + d] && commits(s.dx, w, s.v) ? swing(d, s.q) : !stop && !people[pi + d] && d > 0 && commits(s.dx, w, s.v) ? modal.close(true) : back(s.q || 0); }
    if (s.axis === 'up') { if (!stop && s.dy < -70 && D.current(people[pi].cs[ci].id)) { const c = people[pi].cs[ci]; leave(() => D.post(c)); } return; }
    if (!stop && (s.dy > 120 || s.v > .6)) return modal.close(true);
    const from = cube.style.transform; cube.style.transform = cube.style.borderRadius = dim.style.opacity = ''; if (!calmMotion()) cube.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.85,.25,1)' });
  };
  for (const n of ['pointerup', 'pointercancel']) cube.addEventListener(n, up);
  cube.addEventListener('contextmenu', e => { if (e.target.closest('.sy-stage')) e.preventDefault(); });
  body.addEventListener('keydown', e => { if (typing) { if (e.key === 'Escape') { e.stopPropagation(); document.activeElement?.blur(); } return; } if (e.key === 'ArrowRight') go(ci + 1); else if (e.key === 'ArrowLeft') go(ci - 1); });

  seen(); body.focus({ preventScroll: true });
  raf = requestAnimationFrame(tick);
}
