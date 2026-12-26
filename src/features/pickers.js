// 0.53.72 ตัวเลือกวันและเวลาของแอปเอง (แทนปฏิทิน/นาฬิกาของเบราว์เซอร์ที่หน้าตาไม่เหมือนกันทุกเครื่อง)
//   เจ้าของ: "ทำหน้านี้ใหม่" (นาฬิกาดำของ Chrome) · "กดวันอื่นแล้วมีหน้าเลือกวัน"
//   เปิดซ้อนบนกล่องแก้งานได้ (ไม่ใช้ openModal ที่ปิดกล่องเดิม) · ปุ่มย้อนกลับ/Esc/แตะพื้นหลัง = ยกเลิก
import { tr } from '../i18n.js';
import { h, ic, pushBack, dropBack, onBack, focusInto } from '../ui/kit.js';
import { createBloom, bloomParts } from '../ui/bloom.js';
import { toYMD, fromYMD, beYear, awayText, DOW_SHORT } from '../domain/dates.js';

const MONTHS = [tr`มกราคม`, tr`กุมภาพันธ์`, tr`มีนาคม`, tr`เมษายน`, tr`พฤษภาคม`, tr`มิถุนายน`, tr`กรกฎาคม`, tr`สิงหาคม`, tr`กันยายน`, tr`ตุลาคม`, tr`พฤศจิกายน`, tr`ธันวาคม`];
const pad = n => String(n).padStart(2, '0');
let closeTop = null;
onBack(() => { if (!closeTop) return false; closeTop(undefined, true); return true; });

/* 0.57.38 ปฏิทินเลือกวันบานออกจากปุ่มที่แตะ: จำตำแหน่งปุ่มล่าสุดไว้ (Safari ไม่ย้ายโฟกัสมาที่ปุ่ม) */
let tapAt = null;
addEventListener('pointerdown', e => { const b = e.target.closest?.('button'); tapAt = b && { r: b.getBoundingClientRect(), at: Date.now() }; }, true);
const fromTap = () => { const a = document.activeElement, r = tapAt && Date.now() - tapAt.at < 2000 ? tapAt.r : a?.matches?.('button') ? a.getBoundingClientRect() : null; return r?.width ? r : null; };

/** กล่องลอยด้านล่าง (มือถือ) / กลางจอ (จอกว้าง) · คืน Promise ค่าที่ done() ส่งมา · ยกเลิก = undefined */
function sheet(label, build, bloom = false) {
  return new Promise(resolve => {
    let over = false, refocus = () => {}; const from = document.activeElement;
    const card = h('div.pk-card', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    const origin = bloom && fromTap(), host = bloom ? h('div.pk-host') : card;
    const wrap = h('div.pk' + (bloom ? '.pk-blm' : ''), { onclick: e => { if (e.target === wrap) done(undefined); } }, host);
    const shape = bloom && createBloom({ radius: 26, below: () => innerWidth < 700 ? 34 : 0 }); // มือถือ: ก้นกล่องเลยขอบจอ มุมล่างจึงไม่เห็น
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(undefined); } };
    function done(v, fromPop = false) {
      if (over) return; over = true; closeTop = null;
      if (!fromPop) dropBack('picker');
      removeEventListener('keydown', onKey, true);
      refocus(); wrap.classList.remove('show'); shape && wrap.isConnected ? shape.close(() => wrap.remove()) : setTimeout(() => wrap.remove(), 230);
      resolve(v);
    }
    const tag = build(card, done, t => shape.label(t)) || '';
    closeTop = done; pushBack({ picker: 1 });
    addEventListener('keydown', onKey, true);
    document.body.append(wrap);
    if (shape) {
      const parts = bloomParts(host, card, 'pk-bg'), b = host.getBoundingClientRect(), o = origin || { left: b.left + b.width / 2 - 46, top: b.bottom - 90, width: 92, height: 52 };
      shape.bind(parts, { from: { cx: o.left + o.width / 2 - b.left, cy: o.top + o.height / 2 - b.top, hw: o.width / 2, hh: o.height / 2 }, label: tag });
    }
    void wrap.offsetHeight; wrap.classList.add('show'); card.querySelector('[data-focus]')?.focus({ preventScroll: true }); refocus = focusInto(card, from);
  });
}

/** ปฏิทินเลือกวัน · value/min/max = 'YYYY-MM-DD' · คืนวันที่เลือก · ยกเลิก = undefined */
export function pickDate({ value = '', min = '', max = '', title = tr`เลือกวันส่ง` } = {}) {
  const todayY = toYMD(new Date());
  const start = fromYMD(value || todayY);
  let y = start.getFullYear(), m = start.getMonth(), dir = 0;
  return sheet(title, (card, done, label) => {
    let picked = 0;
    const head = h('b.pk-month', { 'aria-live': 'polite' });
    const grid = h('div.pk-grid', { role: 'grid' });
    const nav = (d, label) => h('button.pk-nav', { type: 'button', 'aria-label': label, html: ic(d < 0 ? 'left' : 'right'), onclick: () => { dir = d; m += d; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } paint(); } });
    const prev = nav(-1, tr`เดือนก่อน`), next = nav(1, tr`เดือนถัดไป`);
    function paint() {
      head.textContent = `${MONTHS[m]} ${beYear(y)}`;
      const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), cells = [];
      for (let i = 0; i < first.getDay(); i++) cells.push(h('span.pk-blank'));
      for (let d = 1; d <= days; d++) {
        const ymd = `${y}-${pad(m + 1)}-${pad(d)}`, off = !!((min && ymd < min) || (max && ymd > max)); // ต้องเป็น true/false: '' จะกลายเป็น disabled="" (ปิดทุกวัน)
        cells.push(h('button.pk-day' + (ymd === todayY ? '.today' : ''), { type: 'button', disabled: off, 'aria-pressed': String(ymd === value),
          'aria-label': `${d} ${MONTHS[m]} ${beYear(y)}` + (ymd === todayY ? tr` (วันนี้)` : ''), 'data-focus': ymd === (value || todayY) ? '' : null,
          onclick: e => { // ป้าย "อีกกี่วัน" งอกให้เห็นก่อนปิด · แตะวันอื่นทันในช่วงนี้ = เปลี่ยนใจได้
            for (const b of grid.querySelectorAll('[aria-pressed="true"]')) { b.setAttribute('aria-pressed', 'false'); b.classList.remove('pick'); }
            e.currentTarget.setAttribute('aria-pressed', 'true'); e.currentTarget.classList.add('pick');
            label(awayText(ymd, todayY)); clearTimeout(picked); picked = setTimeout(() => done(ymd), 480); } }, String(d)));
      }
      grid.replaceChildren(...cells);
      grid.classList.remove('from-l', 'from-r'); void grid.offsetWidth;
      if (dir) grid.classList.add(dir > 0 ? 'from-r' : 'from-l');
      prev.disabled = !!min && `${y}-${pad(m + 1)}-01` <= min;
      next.disabled = !!max && `${y}-${pad(m + 1)}-${pad(days)}` >= max;
    }
    paint();
    // ปัดซ้าย/ขวาเปลี่ยนเดือน
    let sx = null;
    grid.addEventListener('pointerdown', e => { sx = e.clientX; });
    grid.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) (dx < 0 ? next : prev).click(); });
    const jump = (label, ymd) => h('button.pk-quick', { type: 'button', disabled: !!((min && ymd < min) || (max && ymd > max)), onclick: () => done(ymd) }, label);
    const plus = n => { const d = fromYMD(todayY); d.setDate(d.getDate() + n); return toYMD(d); };
    card.append(
      h('div.pk-top', h('b', title), h('button.pk-x', { type: 'button', 'aria-label': tr`ปิด`, html: ic('close'), onclick: () => done(undefined) })),
      h('div.pk-quicks', jump(tr`สัปดาห์หน้า`, plus(7)), jump(tr`อีก 2 สัปดาห์`, plus(14)), jump(tr`อีก 1 เดือน`, plus(30))),
      h('div.pk-mhead', prev, head, next),
      h('div.pk-dow', DOW_SHORT.map(d => h('span', d.replace('.', '')))),
      grid);
    return value ? awayText(value, todayY) : '';
  }, true);
}

/** เลือกเวลา (24 ชม.) · value 'HH:MM' · คืน 'HH:MM' หรือ '' (ไม่ใส่เวลา) · ยกเลิก = undefined */
export function pickTime({ value = '', title = tr`เวลาส่ง` } = {}) {
  let [hh, mm] = /^\d\d:\d\d/.test(value) ? value.split(':').map(Number) : [8, 0];
  // 0.99.27 เก็บนาทีเดิมไว้ตรง ๆ (เดิมปัดเป็นทีละ 5 โดยไม่ทดชั่วโมง: 23:59 เปิดมาเป็น 23:00 กดตกลงแล้วเวลาส่งผิด)
  return sheet(title, (card, done) => {
    const big = h('div.pk-clock', { 'aria-live': 'polite' });
    const hours = h('div.pk-hours', { role: 'group', 'aria-label': tr`ชั่วโมง` });
    const mins = h('div.pk-mins', { role: 'group', 'aria-label': tr`นาที` });
    const paint = (bump) => {
      big.replaceChildren(h('span' + (bump === 'h' ? '.bump' : ''), pad(hh)), h('i', ':'), h('span' + (bump === 'm' ? '.bump' : ''), pad(mm)), h('small', tr`น.`));
      [...hours.children].forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === hh)));
      [...mins.children].forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === mm)));
    };
    for (let i = 0; i < 24; i++) hours.append(h('button.pk-cell', { type: 'button', 'data-v': i, 'data-focus': i === hh ? '' : null, onclick: () => { hh = i; paint('h'); } }, pad(i)));
    for (let i = 0; i < 60; i += 5) mins.append(h('button.pk-cell', { type: 'button', 'data-v': i, onclick: () => { mm = i; paint('m'); } }, pad(i)));
    const preset = (t, label) => h('button.pk-quick', { type: 'button', onclick: () => { [hh, mm] = t.split(':').map(Number); paint('h'); } }, h('b', t), label);
    paint();
    card.append(
      h('div.pk-top', h('b', title), h('button.pk-x', { type: 'button', 'aria-label': tr`ปิด`, html: ic('close'), onclick: () => done(undefined) })),
      big,
      h('div.pk-quicks', preset('08:00', tr`เช้า`), preset('12:00', tr`เที่ยง`), preset('16:30', tr`เลิกเรียน`), preset('20:00', tr`ค่ำ`)),
      h('div.pk-lbl', tr`ชั่วโมง`), hours,
      h('div.pk-lbl', tr`นาที`), mins,
      h('div.pk-foot',
        h('button.btn.pk-none', { type: 'button', onclick: () => done('') }, tr`ไม่ใส่เวลา`),
        h('button.btn.primary', { type: 'button', onclick: () => done(`${pad(hh)}:${pad(mm)}`) }, tr`ตกลง`)));
  });
}

/** ช่องเวลาแบบปุ่ม (ใช้แทน <input type=time> ได้เลย: อ่าน/ตั้ง .value เป็น 'HH:MM' หรือ '') */
export function timeField({ id, value = '', label = tr`เวลา`, title } = {}) {
  let v = value || '';
  const txt = h('span.tf-txt');
  const btn = h('button.field.tf', { type: 'button', id, 'aria-label': label, onclick: async () => {
    const r = await pickTime({ value: v, title: title || label });
    if (r !== undefined) { btn.value = r; btn.classList.remove('tf-set'); void btn.offsetWidth; btn.classList.add('tf-set'); btn.dispatchEvent(new Event('change', { bubbles: true })); }
  } }, txt, h('span.tf-ic', { html: ic('clock') }));
  const show = () => { txt.textContent = v ? tr`${v} น.` : tr`ไม่ใส่เวลา`; btn.classList.toggle('empty', !v); };
  Object.defineProperty(btn, 'value', { get: () => v, set: x => { v = /^\d\d:\d\d/.test(x || '') ? String(x).slice(0, 5) : ''; show(); }, configurable: true });
  show();
  return btn;
}

/** ช่องวันที่แบบปุ่ม (แทน <input type=date>: อ่าน/ตั้ง .value เป็น 'YYYY-MM-DD' หรือ '') · กดซ้ำในปฏิทินเปลี่ยนวันได้ · ล้างได้ */
export function dateField({ id, value = '', label = tr`วันที่`, min = '', max = '', title } = {}) {
  let v = value || '';
  const txt = h('span.tf-txt');
  const wipe = e => { e.stopPropagation(); btn.value = ''; btn.dispatchEvent(new Event('change', { bubbles: true })); };
  const clear = h('span.tf-clear', { role: 'button', tabindex: 0, 'aria-label': tr`ล้างวันที่`, html: ic('close'), onclick: wipe,
    onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wipe(e); btn.focus(); } } }); // 0.96 กดด้วยแป้นพิมพ์ได้ · ล้างแล้วปุ่มนี้หายไป โฟกัสจึงกลับไปที่ช่องวันที่
  const btn = h('button.field.tf', { type: 'button', id, 'aria-label': label, onclick: async () => {
    const r = await pickDate({ value: v, min, max, title: title || label });
    if (r !== undefined) { btn.value = r; btn.classList.remove('tf-set'); void btn.offsetWidth; btn.classList.add('tf-set'); btn.dispatchEvent(new Event('change', { bubbles: true })); }
  } }, txt, clear, h('span.tf-ic', { html: ic('cal') }));
  const show = () => {
    if (!v) { txt.textContent = tr`ยังไม่เลือกวัน`; } else { const d = fromYMD(v); txt.textContent = `${DOW_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${beYear(d.getFullYear())}`; }
    btn.classList.toggle('empty', !v); clear.hidden = !v;
  };
  Object.defineProperty(btn, 'value', { get: () => v, set: x => { v = /^\d{4}-\d\d-\d\d$/.test(x || '') ? x : ''; show(); }, configurable: true });
  show();
  return btn;
}
