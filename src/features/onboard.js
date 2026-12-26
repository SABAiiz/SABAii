// แบบสอบถามก่อนเข้าแอปครั้งแรก — ถามเฉพาะข้อมูลที่แอปใช้จริง ทุกคำตอบเก็บในเครื่องนี้เท่านั้น
//   1 ชื่อเล่น             → prefs.display_name   (หน้าฉัน)
//   2 วิชาที่เรียนเทอมนี้     → subjects[].hidden     (ชิปวิชาตอนเพิ่มงาน · การ์ดวิชา · เดาวิชาจากคำพูด) + เพิ่มวิชาเอง
//   3 งานตัวอย่าง           → store.addSamples()   (ติดป้าย "ตัวอย่าง" ลบได้ทีเดียว)
// ข้ามได้ทุกเมื่อ (ค่าเดิมไม่เปลี่ยน) · ทำใหม่ได้จากหน้าฉัน
// 0.22.6: เอาข้อ "ครูสั่งงานยังไง?" ออก (เจ้าของ: ไม่ต้องมี) — โหมดปุ่มพูดเริ่มที่ "ฉันพูดเอง" เปลี่ยนได้ที่หน้าฉัน/หน้าฟัง
import { tr } from '../i18n.js';
import { h, ic, toast, subjText } from '../ui/kit.js';
import { app, S } from './shared.js';

export const needsOnboarding = () => !S().prefs.onboarded;
const QUESTIONS = 3;
const STEPS = ['welcome', 'name', 'subjects', 'samples', 'done']; // 0.70.3 เอาข้อเลือกธีมโน้ตออก (ธีมเดียวแล้ว)
// 0.50 ครั้งแรกถามข้อเดียว (วิชา · ข้ามได้) แล้วเข้าหน้าแรกพร้อมจดเลย — ชื่อ/ธีม/งานตัวอย่าง ตั้งทีหลังได้ที่หน้าฉัน (ทำแบบสอบถามใหม่ = ครบทุกข้อเหมือนเดิม)
const FIRST_STEPS = ['subjects'];

let root = null;
// 0.53.68 เปลี่ยนหน้า (แท็บ/ลิงก์) = เก็บข้อความลอยที่ค้างจากหน้าเดิม (เดิม "บันทึกแล้ว · ดูโน้ต" ค้างทับหน้าใหม่ 6 วิ)
//   ข้อความที่เพิ่งขึ้นพร้อมการเปลี่ยนหน้า (เช่น "พร้อมแล้ว · ดูวิธีใช้" หลังแบบสอบถาม) ไม่เก็บ · toast อยู่ใน kit.js — ไฟล์นี้โหลดตั้งแต่เปิดแอป
let toastAt = 0;
const toastSeen = new MutationObserver(() => { toastAt = Date.now(); });
const toastWait = new MutationObserver(() => { const t = document.getElementById('toast'); if (!t) return; toastAt = Date.now(); toastWait.disconnect(); toastSeen.observe(t, { childList: true, attributeFilter: ['class'] }); });
if (document.body) toastWait.observe(document.body, { childList: true });
addEventListener('hashchange', () => { const t = document.getElementById('toast'); if (t?.classList.contains('show') && Date.now() - toastAt > 700) t.classList.remove('show'); });

/** หน้าต้อนรับ (แนวเดียวกับหน้าแนะนำ 0.8): การ์ดรูปถ่ายจริงวางกองรอบ ๆ เข้าฉากทีละใบ · ลอยเบา ๆ · ขยับตามเมาส์บนคอม */
function welcomeHero() {
  const P = 'assets/landing/photos/';
  // ใต้รูป: ชื่องาน (ตัวหนา) + บรรทัดเล็ก "● วิชา · กำหนดส่ง" (สีวิชา · ส่งวันนี้ = แดง) — ไม่มีวงกลมตัวจิ๋วที่อ่านไม่ออก
  const card = (cls, depth, i, src, c, subj, title, due, red) => h('div.obf.' + cls, { style: { '--i': i }, 'data-depth': depth },
    h('div.obf-fl', h('figure.obf-c', h('img', { src, alt: '', decoding: 'async' }),
      h('figcaption', h('b', title), h('small', h('span.obf-s', { style: { '--c': c } }, subj), ' · ', h('span' + (red ? '.red' : ''), due))))));
  // แถวบน (o1 o2 o3) อยู่เหนือแถวล่าง → ป้ายใต้รูปทุกใบไม่โดนการ์ดอื่นทับ · ทุกใบอยู่ในจอ
  const hero = h('div.ob-hero', { 'aria-hidden': 'true' },
    card('o1', 1.1, 0, P + 'board.jpg', '#7C4DFF', tr`ฟิสิกส์`, tr`แบบฝึกหัด 4.3`, tr`ส่งศุกร์`),
    card('o2', .8, 1, P + 'chalk.jpg', '#1769D2', tr`คณิต`, tr`สอบย่อยบท 4`, tr`ส่งวันนี้`, true),
    card('o3', 1.4, 2, 'assets/landing/note-photo.jpg', '#F08A24', tr`วิทย์`, 'Mind map', tr`อีก 3 วัน`),
    card('o4', .9, 3, P + 'notes.jpg', '#14A06A', tr`ชีวะ`, tr`สรุปบทที่ 2`, tr`พรุ่งนี้`),
    card('o5', 1.25, 4, P + 'sticky.jpg', '#E0457B', tr`อังกฤษ`, tr`ศัพท์ Unit 5`, tr`20 คำ`));
  if (matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const items = [...hero.querySelectorAll('.obf')];
    let raf = 0, tx = 0, ty = 0, x = 0, y = 0;
    const tick = () => { x += (tx - x) * .08; y += (ty - y) * .08;
      for (const el of items) { const d = +el.dataset.depth; el.style.transform = `translate3d(${(x * d * -18).toFixed(1)}px,${(y * d * -14).toFixed(1)}px,0)`; }
      raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(tick) : 0; };
    hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - .5; ty = (e.clientY - r.top) / r.height - .5; if (!raf) raf = requestAnimationFrame(tick); });
  }
  return hero;
}

/** คำที่เปลี่ยนในหัวเรื่อง (เหมือนหน้าแนะนำ): คำเดิมเบลอหดเป็นจุดสามจุด → จุดขยายเป็นคำใหม่ · หยุดเองเมื่อออกจากหน้านี้ */
function morphWord() {
  const W = [[tr`การบ้าน`, '#0A6CF1', '#7C4DFF'], [tr`สอบย่อย`, '#E2453A', '#FF8A3D'], [tr`รายงาน`, '#0E9F6E', '#0A6CF1'], [tr`ใบงาน`, '#D9741A', '#E0457B']];
  const mw = h('span.mw', W[0][0]), meas = h('span.mmeas', { 'aria-hidden': 'true' });
  const el = h('span.morph', mw, h('span.mdots', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), meas);
  let i = 0;
  const paint = () => { el.style.setProperty('--c1', W[i][1]); el.style.setProperty('--c2', W[i][2]); };
  const size = () => { meas.textContent = W[i][0]; if (meas.offsetWidth) el.style.width = meas.offsetWidth + 'px'; };
  paint(); requestAnimationFrame(size); document.fonts?.ready.then(size);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const t = setInterval(() => {
      if (!el.isConnected) { clearInterval(t); return; }
      if (document.hidden) return;
      el.classList.add('melt');
      setTimeout(() => { i = (i + 1) % W.length; size(); }, 260);
      setTimeout(() => { el.classList.add('form'); mw.textContent = W[i][0]; paint();
        setTimeout(() => { el.classList.remove('melt'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('form'))); }, 380); }, 520);
    }, 3000);
  }
  return el;
}

export function openOnboarding({ redo = false, start = 0 } = {}) {
  if (root) return;
  const s = S(), hasSamples = s.tasks.some(t => t.source === 'sample');
  const ans = {
    name: s.prefs.display_name || '',
    subj: new Set(s.subjects.filter(x => !x.hidden).map(x => x.id)),
    samples: redo ? hasSamples : null,
  };
  const steps = redo ? STEPS : FIRST_STEPS;
  let step = redo ? start : 0, back = 1; // มาจากหน้าแนะนำ = เห็นภาพรวมแล้ว เริ่มที่ข้อ 1 เลย

  const prog = h('div.ob-prog', { 'aria-hidden': 'true' }, Array.from({ length: QUESTIONS }, () => h('i')));
  const backBtn = h('button.ob-back', { 'aria-label': tr`ย้อนกลับ`, html: ic('back'), onclick: () => go(step - 1) });
  const skipBtn = h('button.ob-skip', { id: 'ob-skip', onclick: skip }, tr`ข้าม`);
  const body = h('div.ob-body');
  const next = h('button.cta.ob-next', { id: 'ob-next', onclick: () => onNext() });
  root = h('div.ob', { id: 'onboard', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`ตั้งค่าก่อนเริ่มใช้ SABAii` },
    h('div.ob-top', backBtn, prog, skipBtn), body, h('div.ob-foot', next));
  document.body.append(root);
  document.body.classList.add('ob-open');
  let onNext = () => go(step + 1);

  function go(i) {
    back = i < step ? -1 : 1;
    step = Math.max(0, Math.min(steps.length - 1, i));
    render();
  }
  function close() {
    root.classList.add('out');
    const r = root; root = null;
    document.body.classList.remove('ob-open');
    setTimeout(() => r.remove(), 260);
    dispatchEvent(new Event('sabaii:onboarded'));
  }
  /** 0.41.3 มาจากลิงก์ชวนเข้าห้อง (main.js เก็บรหัสไว้) → จบแบบสอบถามแล้วไปหน้าห้อง ไม่ใช่หน้าหลัก */
  const joining = () => { try { return !!localStorage.getItem('sabaii-join'); } catch { return false; } };
  // 0.50 ไม่ถามแจ้งเตือนตอนจบแบบสอบถามแล้ว — ถามหลังบันทึกงานแรกที่มีวันส่ง (add.js)
  const ready = () => toast(tr`พร้อมแล้ว จดงานแรกได้เลย`, { label: tr`ดูวิธีใช้`, run: () => import('./tour.js').then(m => m.startTour()).catch(() => {}) });
  async function skip() {
    if (!redo) await app.store.setPref('onboarded', true);
    close();
    if (!redo && !joining()) ready();
  }
  async function finish() {
    next.disabled = true;
    const st = app.store;
    try {
      await st.setPref('display_name', ans.name.trim().slice(0, 40), false);
      for (const sj of S().subjects) { const hidden = !ans.subj.has(sj.id); if (!!sj.hidden !== hidden) await st.updateSubject(sj.id, { hidden }); }
      const has = S().tasks.some(t => t.source === 'sample');
      if (ans.samples === true && !has) await st.addSamples(); else if (ans.samples === false && has) await st.removeSamples(); // ไม่ได้ถาม (ครั้งแรก) = ไม่แตะ
      await st.setPref('onboarded_at', new Date().toISOString(), false);
      await st.setPref('onboarded', true);
    } catch (e) { next.disabled = false; toast(e?.message ? tr`บันทึกไม่สำเร็จ · ${e.message}` : tr`บันทึกไม่สำเร็จ ลองกดอีกครั้งนะ`); return; } // 0.53.68 เดิมล้ม = ปุ่มถัดไปค้างกดไม่ได้
    const toRoom = !redo && joining();
    location.hash = toRoom ? '#/room' : '#/home';
    close();
    // 0.41.3 กำลังเข้าห้องที่เพื่อนชวน = ไม่สอนใช้งานทับกล่องเข้าห้อง (ดูทีหลังได้ที่หน้าฉัน)
    if (toRoom) { toast(ans.name.trim() ? tr`ยินดีต้อนรับ ${ans.name.trim()}` : tr`พร้อมแล้ว`); return; } // ถามแจ้งเตือนรอบเปิดแอปครั้งหน้า (ไม่ทับกล่องเข้าห้อง)
    // 0.50 ครั้งแรก = เข้าหน้าแรกพร้อมจดเลย ไม่เปิดทัวร์ทับ (ทัวร์เปิดจากปุ่ม "ดูวิธีใช้" ในข้อความลอย หรือหน้าฉัน)
    if (!redo) ready();
    else toast(ans.name.trim() ? tr`ยินดีต้อนรับ ${ans.name.trim()}` : tr`พร้อมแล้ว`);
  }

  // หัวข้อ: คำถามสั้นบรรทัดเดียว คำโผล่ทีละคำ (เบลอ → ชัด) · ไม่มีคำอธิบายรอง
  const head = q => {
    const el = h('h1.ob-q', { tabindex: '-1' });
    let n = 0;
    for (const part of [].concat(q)) {
      if (typeof part !== 'string') { el.append(part); continue; }
      part.split(/(\s+)/).forEach(w => { if (!w) return; el.append(/^\s+$/.test(w) ? w : h('span.ob-w', { style: { '--k': n++ } }, w)); });
    }
    return el;
  };
  const tick = () => h('span.ob-ck', { html: ic('check') });
  const grapheme = t => { try { return [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(t.trim())][0]?.segment || ''; } catch { return t.trim()[0] || ''; } };

  function render() {
    const name = steps[step], last = step === steps.length - 1 && name !== 'done';
    root.dataset.step = name;
    backBtn.hidden = step === 0 || name === 'done';
    skipBtn.hidden = name === 'done';
    prog.hidden = step === 0 || name === 'done' || !redo;
    [...prog.children].forEach((el, i) => el.classList.toggle('on', i < step));
    next.disabled = false;
    onNext = () => go(step + 1);
    const view = h('div.ob-view' + (back < 0 ? '.rev' : ''));
    const stage = h('div.ob-stage');

    if (name === 'welcome') {
      view.append(welcomeHero(),
        head(redo ? tr`ตั้งค่า SABAii ใหม่` : [tr`จดงานครบ`, h('br'), h('span.ob-ln', tr`ไม่ให้`, morphWord(), tr`หลุด`)]));
      next.textContent = redo ? tr`เริ่ม` : tr`เริ่มเลย`;
    }

    // 1 · ชื่อ: พิมพ์ลงในประโยคทักทายตัวใหญ่ วงกลมตัวอักษรแรกเปลี่ยนตาม
    if (name === 'name') {
      const av = h('span.ob-av');
      const inp = h('input.ob-input', { id: 'ob-name', value: ans.name, maxlength: 40, placeholder: tr`ชื่อเล่น`, autocomplete: 'nickname', 'aria-label': tr`ชื่อเล่น`, enterkeyhint: 'next',
        oninput: e => { ans.name = e.target.value; paint(); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); onNext(); } } });
      const paint = () => { const g = grapheme(ans.name); av.textContent = g; av.classList.toggle('on', !!g); next.textContent = ans.name.trim() ? tr`ต่อไป` : tr`ข้ามข้อนี้`; };
      stage.append(h('div.ob-hello', av, h('span.ob-hi', tr`สวัสดี`), h('label.ob-namebox', inp)));
      view.append(head(tr`เรียกคุณว่าอะไรดี?`), stage);
      paint();
      setTimeout(() => inp.focus({ preventScroll: true }), 420);
    }

    // 2 · วิชา: ไทล์สีของแต่ละวิชา แตะเลือก/เอาออก · ไทล์สุดท้ายเพิ่มวิชาเอง
    if (name === 'subjects') {
      const grid = h('div.ob-tiles');
      const add = h('input.ob-addin', { id: 'ob-newsubj', placeholder: tr`ชื่อวิชา`, maxlength: 40, 'aria-label': tr`เพิ่มวิชาอื่น`, enterkeyhint: 'done',
        onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); addSubj(); } }, onblur: () => { if (!add.value.trim()) addTile.classList.remove('typing'); } });
      const addTile = h('div.ob-tile.add', h('button.ob-addbtn', { type: 'button', 'aria-label': tr`เพิ่มวิชาอื่น`, html: ic('plus') + tr`<span>วิชาอื่น</span>`,
        onclick: () => { addTile.classList.add('typing'); add.focus(); } }), add);
      const addSubj = async () => { const v = add.value.trim(); if (!v) return; const sj = await app.store.ensureSubject(v); ans.subj.add(sj.id); add.value = ''; paint(); };
      const paint = () => {
        const list = [...S().subjects].sort((a, b) => a.order - b.order);
        grid.replaceChildren(...list.map((sj, k) => h('button.ob-chip.ob-tile', { 'aria-pressed': String(ans.subj.has(sj.id)), style: { '--c': sj.color, '--k': k },
          onclick: () => { ans.subj.has(sj.id) ? ans.subj.delete(sj.id) : ans.subj.add(sj.id); paint(); } }, h('i', { html: ic('check') }), h('span', subjText(sj.name)))), addTile);
        next.disabled = ans.subj.size === 0;
        next.textContent = ans.subj.size ? tr`${last ? tr`เริ่มจดงาน` : tr`ต่อไป`} · ${ans.subj.size} วิชา` : tr`เลือกอย่างน้อย 1 วิชา`;
      };
      stage.append(grid);
      view.append(head(tr`เรียนวิชาอะไรบ้าง?`), stage);
      paint();
    }

    // 3 · งานตัวอย่าง: การ์ดภาพ 2 ใบ (กองงาน / หน้าว่าง)
    if (name === 'samples') {
      const had = S().tasks.some(t => t.source === 'sample'), box = h('div.ob-pair.side');
      const row = (c, w) => h('i', { style: { '--c': c, '--w': w } });
      const paint = () => box.replaceChildren(
        h('button.ob-opt.ob-big', { 'aria-pressed': String(ans.samples === true), onclick: () => { ans.samples = true; paint(); next.disabled = false; } },
          h('span.ob-art.stack', row('#7C4DFF', '70%'), row('#F08A24', '52%'), row('#1769D2', '62%')),
          h('span.ob-ot', h('b', had ? tr`เก็บงานตัวอย่างไว้` : tr`ใส่งานตัวอย่าง`)), tick()),
        h('button.ob-opt.ob-big', { 'aria-pressed': String(ans.samples === false), onclick: () => { ans.samples = false; paint(); next.disabled = false; } },
          h('span.ob-art.empty', { html: ic('plus') }),
          h('span.ob-ot', h('b', had ? tr`ลบงานตัวอย่าง` : tr`เริ่มจากว่าง`)), tick()));
      paint();
      next.disabled = ans.samples == null;
      stage.append(box);
      view.append(head(tr`ลองกับงานตัวอย่างก่อนไหม?`), stage);
      next.textContent = tr`ต่อไป`;
    }

    // เสร็จ: ภาพจอหน้าโน้ต (ภาพเต็มจอ) + ชิปวิชาลอยรอบ ๆ
    if (name === 'done') {
      const subs = [...S().subjects].filter(x => ans.subj.has(x.id)).sort((a, b) => a.order - b.order);
      const pos = [[8, 'l'], [4, 'r'], [40, 'l'], [36, 'r'], [72, 'l'], [68, 'r']];
      stage.append(h('div.ob-final',
      h('span.ob-phone', h('img', { src: 'assets/onboard/note-page.jpg', alt: tr`หน้าโน้ตงาน`, width: 440, height: 951, decoding: 'async' })),
        ...subs.slice(0, 6).map((sj, k) => h('span.ob-fchip.' + pos[k][1], { style: { '--c': sj.color, '--y': pos[k][0] + '%', '--k': k } }, h('i'), subjText(sj.name).replace(/^ภาษา/, '')))));
      view.append(head(ans.name.trim() ? tr`พร้อมแล้ว ${ans.name.trim()}!` : tr`พร้อมแล้ว!`), stage);
      next.textContent = tr`เข้าแอป`;
      onNext = finish;
    }

    if (last) onNext = finish; // ข้อสุดท้ายของชุดนี้ (ครั้งแรก = ข้อวิชา) กดแล้วเข้าแอปเลย
    body.replaceChildren(view);
    body.scrollTop = 0;
    if (name !== 'name') requestAnimationFrame(() => view.querySelector('.ob-q')?.focus({ preventScroll: true }));
  }
  render();
}
