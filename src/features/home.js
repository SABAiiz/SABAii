// หน้าแรก — กลไกแบบแอปเรียกรถ: ชั้นหลังเต็มจอ + แผ่นล่าง 3 ระดับ (0.9.2: โครงเดิม หน้าตาชุดเดียวกับหน้าแนะนำ)
//   แผ่นขึ้น (กลาง/บน) : เพิ่มงาน 4 แบบ · ค้นหา + ชิปวัน · งานแนะนำ (ปักหมุดก่อน แล้วเรียงตามกำหนดส่ง)
//   แผ่นลง (ล่าง)      : ชั้นหลังคือ "โน้ตหน้างาน" 1 หน้า = 1 งาน · ปัดขึ้น/ลง = งานถัดไป · ปัดซ้าย/ขวา = โน้ตถัดไป
//                        แผ่นเหลือการ์ดงาน: เพิ่มโน้ต รูป/ข้อความ/เสียง + ทำเลย (จับเวลา) → เสร็จแล้ว
//   0.42 ดึงลง = "กำแพงโน้ต" แบบบอร์ด Pinterest (เจ้าของ: "จากที่เป็นโน้ตเดียวแล้วเลื่อน ลองทำสไตล์คล้าย pinterest")
//        โน้ตทุกงานเรียง 2 คอลัมน์สูงไม่เท่ากันตามรูปจริง · กรองตามวิชา · แตะโน้ต = เปิดหน้างานนั้น (หน้าเดิม) · ย้อนกลับ = กลับกำแพง
import { h, ic, ART, toast, badge, shortOf, tintOf, subjIcon, nameOf, $, onBack, pushBack, dropBack, dropBackN, modalOpen } from '../ui/kit.js';
import { daysBetween } from '../domain/dates.js';
import { focusElapsed, focusPlan, durText } from '../domain/tasks.js';
import { toneOf } from '../domain/tone.js';
import { previewBackground } from '../ui/load-art.js';
import { app, S, subj, task, ranked, today, dueLine, dueInfo, fullTitle, notesOf, urlOf } from './shared.js';
const DOWL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'], MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
import { addTask, addNote, editTask, noteEl } from './add.js';
import { notePane } from './notestyle.js';
import { initHandsfree, stopHandsfree } from './handsfree.js';
import { taskRemindModal, taskRemindAt, whenLabel } from './notify.js';
import { withPhoto } from './account.js';

let sheet, paneHome, paneNote, stage;
let wallOn = false, wallEl = null, fromWall = false, wallSubj = '', wallQ = ''; // 0.42 คลังโน้ต: เปิดจากปุ่มที่ 2 ของหน้าโน้ต (ดึงลง = หน้าโน้ตทีละงานแบบเดิม)
const LOW = 300;
// มือถือที่มีแถบโฮมด้านล่าง: ยกแผ่นตอนดูโน้ตขึ้นเท่าแถบ ปุ่มจะไม่จมใต้แถบ
let safeB = 0;
function measureSafe() {
  const p = h('div', { style: { position: 'fixed', bottom: '0', height: '0', paddingBottom: 'env(safe-area-inset-bottom, 0px)', visibility: 'hidden' } });
  document.body.append(p); safeB = Math.round(p.getBoundingClientRect().height) || 0; p.remove();
  setLowVar();
}
/* โหมดลงมือทำ (0.17): งานที่ดูอยู่กำลังทำ/เพิ่งเสร็จ → รูปโน้ตย่อเป็นการ์ดเล็กด้านบน แผ่นขยายขึ้นเกือบเต็มจอ */
let focusOn = false;
// แผ่นสูงพอสำหรับชื่องาน + เส้นเวลา + ปุ่ม + ขอบกระดาษโน้ต · ที่เหลือด้านบนเป็นหน้าปก
// 0.22.3: แผ่นเตี้ยคงที่ (ไม่ผูกกับความสูงจอ) → ดึงลงจากครึ่งจอแล้วแผ่นไหลลงไปไกล รู้สึกต่อเนื่อง · ถาม "ยังทำอยู่ไหม?" = แผ่นสูงขึ้นชั่วคราว (หน้าปกไม่ขยับ)
const FLOW = 270, ASK = 0; // 0.22.4: กล่องถามไม่ดันแผ่นสูงขึ้นแล้ว (เคยบังรูป + ป้ายปัดขึ้นทับป้ายวันที่)
let askOn = false;
const WALL_LOW = 0; // คลังโน้ตเป็นหน้าแยกเต็มจอ (ซ่อนแผ่นล่าง · มีแถบปุ่มลอยของตัวเอง)
const lowNow = () => wallOn ? WALL_LOW : focusOn ? FLOW + (askOn ? ASK : 0) : LOW;
const setLowVar = () => {
  const lo = lowNow() + safeB, de = document.documentElement.style;
  de.setProperty('--low', lo + 'px');
  de.setProperty('--rowlow', (focusOn ? FLOW : LOW) + safeB + 'px'); // แถวรูปไม่หดตอนกล่องถามขึ้น
  de.setProperty('--fcover', Math.max(120, innerHeight - 64 - (FLOW + safeB) - 50 - 24) + 'px'); // ความสูงหน้าปก (แถวรูปสูงลบขอบบนล่าง 12+12)
};
function fitAsk(on) {
  if (on === askOn) return;
  askOn = on; setLowVar();
  if (isNoteMode() && snapIdx === 0) setVis(snapPx()[0]);
}
function setFocus(on) {
  if (on === focusOn) return;
  focusOn = on; document.body.classList.toggle('focus-on', on); setLowVar();
  if (isNoteMode() && snapIdx === 0) setVis(snapPx()[0]);
}
const snapPx = () => { const lo = lowNow() + safeB; return [lo, Math.max(Math.round(innerHeight * .58), lo + 120), innerHeight]; }; // บนสุด = ชิดขอบจอบน
let snapIdx = 2, vis = 0;
let pages = [], cur = 0;
const hs = { q: '', when: 'all' };
export const TOP = 3; // งานแนะนำไม่เกิน 3 งาน — ยาวกว่านี้นักเรียนก็ไม่รู้จะเริ่มอะไรอยู่ดี ที่เหลืออยู่หน้างาน
/* 0.22.8 งานที่เพิ่งจด = ชั้นแรกของหน้าแรกทันที (เจ้าของ: "ภาพนั้นอยู่ด้านล่างสุด ทั้งที่ควรโผล่เลย และอยู่เลเยอร์แรก · โน้ตที่ไม่ใช่ภาพหายไป")
   เดิม: งานใหม่ไปต่อตามอันดับ (มักเป็นหน้าสุดท้าย) + หน้าแรกค้างที่งานที่ดูล่าสุด (0.22.5) + งานใหม่ที่ติด 3 อันดับดันงานเดิม (เช่นงานที่มีแต่โน้ตข้อความ) หลุดออก
   ตอนนี้: งานใหม่ขึ้นหน้าแรกสุดของชั้นโน้ตและบนสุดของ "ใกล้ส่ง" (ป้าย "ใหม่") · ชั้นโน้ตเลื่อนมาที่งานนั้นเลย · 3 งานเดิมยังอยู่ครบ
   อยู่แบบนี้จนทำเสร็จ/ลบ/จดงานใหม่อีก/ปิดแอป แล้วกลับไปเรียงตามอันดับ */
let fresh = null, freshJump = false, freshAt = '';
const freshTask = () => { const t = fresh && task(fresh); if (!t || t.deleted_at) fresh = null; return fresh && t.status !== 'done' ? t : null; }; // เสร็จแล้ว = พักไว้ (กดเลิกทำ = กลับมาที่เดิม)
/** 3 อันดับแรก + งานที่เพิ่งจดไว้หน้าสุด (ไม่ดันงานเดิมออก) */
const topWithFresh = list => {
  const f = freshTask(); if (!f) return list.slice(0, TOP);
  const rest = list.filter(t => t.id !== f.id), pin = rest.filter(t => t.pinned_at && t.pinned_at >= freshAt); // ปักหมุดทีหลัง = ผู้ใช้เลือกเอง → อยู่เหนืองานใหม่
  return [...pin, f, ...rest.filter(t => !pin.includes(t))].slice(0, TOP + 1);
};
export function showFresh(id) { if (!task(id)) return; fresh = id; freshJump = true; freshAt = new Date().toISOString(); saveLast(id); renderHomeAll(); }
let extra = null;  // งานนอก 3 อันดับที่ผู้ใช้เปิดโน้ตเอง (จากหน้างาน/หน้าวิชา) — ใส่ไว้ในชั้นโน้ตชั่วคราว
const WHEN = { all: 'ทั้งหมด', today: 'วันนี้', tomorrow: 'พรุ่งนี้', week: '7 วันนี้' };
export const homeState = () => ({ snapIdx, cur, pages: [...pages], noteMode: document.body.classList.contains('note-mode'), wall: wallOn });

export function initHome() {
  sheet = $('#sheet'); paneHome = $('#pane-home'); paneNote = $('#pane-note'); stage = $('#stage');
  measureSafe(); initSheetDrag(); initStage(); initNoteUi();
  wallEl = h('div', { id: 'wall', 'aria-label': 'โน้ตทั้งหมด' }); stage.after(wallEl);
  wallEl.after(h('div', { id: 'stage-dim', 'aria-hidden': 'true' }));
  onBack(() => { if (!isNoteMode() || modalOpen()) return false; if (!wallOn && fromWall) { backToWall(true); return true; } if (wallOn) { closeLib(true); return true; } setSnap(2, true); return true; });
  addEventListener('resize', () => { setLowVar(); setSnap(snapIdx); });
  app.openNotes = openNotes;
  app.showFresh = showFresh;
  setSnap(2);
}
export function renderHomeAll() { renderHome(); renderStage(); renderWall(); }

/* ---------------- แผ่นล่าง ---------------- */
const isNoteMode = () => document.body.classList.contains('note-mode');
/* ความลึกตอนดึงแผ่น (0.9.2): โน้ตด้านหลังย่อ + มืดตอนแผ่นเต็มจอ → ค่อย ๆ ขยาย/สว่างตามนิ้วจนเต็มเมื่อดึงลงสุด
   ที่จับเปลี่ยนเป็น "ปล่อยเพื่อดูโน้ต" เมื่อเลยจุดเข้าโหมดโน้ต · เข้าระดับแล้วสั่นเบา ๆ (Android) · ดันขึ้นเกินจอ = ยืดแล้วเด้งกลับ */
// ลื่นตอนลาก (0.15.2): แผ่นสูงเต็มจอตลอด แล้วเลื่อนด้วย transform (ไม่เปลี่ยน height = ไม่จัดหน้าใหม่ทุกเฟรม)
//   ค่าที่เปลี่ยนทุกเฟรมเขียนลงชิ้นที่ใช้เท่านั้น ไม่เขียน CSS variable ที่ <html> (จะคำนวณสไตล์ใหม่ทั้งหน้า)
let hintEl = null, lastSnap = 2, stageDim = null, noteUi = null, sheetH = 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const setOnce = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
function pullDepth(v) {
  const [lo, , hi] = snapPx(), p = Math.max(0, Math.min(1, (hi - v) / Math.max(1, hi - lo)));
  stageDim ||= $('#stage-dim');
  if (stageDim) setOnce(stageDim, 'opacity', ((1 - p) * .32).toFixed(3));
  const sc = p > .995 || reduceMotion.matches ? 'none' : `scale(${(.9 + .1 * p).toFixed(4)})`;
  setOnce(stage, 'transform', sc); if (wallEl) setOnce(wallEl, 'transform', sc);
  hintEl ||= $('.grab .hint');
  const hint = sheet.classList.contains('dragging') && v < snapPx()[1] - 12 ? 'ปล่อยเพื่อดูโน้ต' : isNoteMode() ? 'ดึงขึ้น กลับหน้าแรก' : 'ดึงลง ดูรูปโน้ตที่จดไว้';
  if (hintEl && hintEl.textContent !== hint) hintEl.textContent = hint;
}
function setVis(v) {
  vis = v;
  if (sheetH !== innerHeight) { sheetH = innerHeight; sheet.style.height = sheetH + 'px'; }
  setOnce(sheet, 'transform', `translate3d(0,${(sheetH - v).toFixed(1)}px,0)`);
  noteUi ||= $('#note-ui');
  if (isNoteMode() || v < snapPx()[1]) setOnce(noteUi, '--sheet-vis', Math.round(v) + 'px'); // ปุ่มลอยตามขอบแผ่น (เห็นเฉพาะตอนดูโน้ต)
  pullDepth(v);
  const full = v >= snapPx()[2] - 2;
  if (full !== sheet.classList.contains('full')) sheet.classList.toggle('full', full);
  const snap = ['low', 'mid', 'top'][snapIdx];
  if (sheet.dataset.snap !== snap) sheet.dataset.snap = snap;
  const nm = v < (snapPx()[0] + snapPx()[1]) / 2;
  if (nm !== isNoteMode()) {
    document.body.classList.toggle('note-mode', nm);
    app.updateNav?.();
    if (nm) { syncNote(); if (!history.state?.note) pushBack({ note: 1 }); } // 0.22.5: เปิดกลับมา = ค้างที่งาน/โน้ตเดิม (ไม่รีเซ็ตไปงานแรก)
    else { stopHandsfree(); fromWall = false; setWall(false); if (extra) { extra = null; renderStage(); } } // ออกจากโหมดโน้ต = ปิดกล้อง + เอางานที่เปิดชั่วคราวออก + ปิดคลัง
  }
}
export function setSnap(i, fromBack = false, felt = false) {
  snapIdx = Math.max(0, Math.min(2, i));
  if (felt && snapIdx !== lastSnap) navigator.vibrate?.(8);
  lastSnap = snapIdx;
  over(0);
  setVis(snapPx()[snapIdx]);
  if (snapIdx < 2) paneHome.scrollTop = 0;
  if (snapIdx > 0 && !fromBack) { // 0.42 ออกจากโหมดโน้ตตอนอยู่ในคลัง/โน้ตจากคลัง → ถอยประวัติที่ใส่ไว้ทั้งหมด
    const st = history.state || {};
    dropBackN(st.pin ? 3 : st.lib ? 2 : st.note ? 1 : 0);
  }
}
/** ปล่อยนิ้ว → ไปจุดที่ใกล้ที่สุด โดยนับแรงปัดด้วย (ปัดเร็วข้ามจุดได้) */
function settle(hist) {
  sheet.classList.remove('dragging');
  const [t0, y0] = hist[0], [t1, y1] = hist[hist.length - 1];
  const v = (y1 - y0) / Math.max(1, t1 - t0); // พิกเซล/มิลลิวินาที (+ = ลง)
  const target = vis - v * 180, s = snapPx();
  let best = 0; s.forEach((x, i) => { if (Math.abs(x - target) < Math.abs(s[best] - target)) best = i; });
  setSnap(best, false, true);
}
/** ดันแผ่นขึ้นเกินขอบจอ: ของในแผ่นยืดตามนิ้วแบบหนืด (ไม่เกิน 44px) แล้วเด้งกลับตอนปล่อย */
function over(px) { setOnce(sheet, '--over', Math.min(44, Math.max(0, px * .3)).toFixed(1) + 'px'); }
const clampVis = v => { over(v - innerHeight); return Math.max(LOW * .7, Math.min(innerHeight, v)); };
function initSheetDrag() {
  // ลากได้ทั้งแผ่น (รวมบนปุ่ม) — แผ่นตามนิ้วทันที ไม่ต้องกด · แตะเฉย ๆ ไม่ขยับ
  let drag = null, suppress = false;
  // นิ้ว/เมาส์ส่ง move ได้หลายครั้งต่อเฟรม → ขยับแผ่นแค่เฟรมละครั้ง
  let raf = 0, want = 0;
  const follow = v => { want = v; raf ||= requestAnimationFrame(() => { raf = 0; setVis(clampVis(want)); }); };
  sheet.addEventListener('pointerdown', e => {
    if (e.button) return;
    const inBody = !!e.target.closest('.pane-home');
    if (e.pointerType === 'touch' && inBody && sheet.classList.contains('full')) return; // ตอนเต็มจอ นิ้วในรายการ = เลื่อนรายการ (ดูตัวรับ touch ด้านล่าง)
    drag = { y: e.clientY, vis, inBody, moved: false, hist: [[e.timeStamp, e.clientY]], id: e.pointerId };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      if (sheet.classList.contains('full') && drag.inBody && (dy < 0 || paneHome.scrollTop > 0)) { drag = null; return; } // ให้เลื่อนรายการแทน
      drag.moved = true; sheet.classList.add('dragging'); // นับจากจุดที่นิ้วแตะ แผ่นจะติดนิ้วพอดี
    }
    drag.hist.push([e.timeStamp, e.clientY]); if (drag.hist.length > 5) drag.hist.shift();
    follow(drag.vis - (e.clientY - drag.y));
  });
  const end = () => {
    if (!drag) return;
    cancelAnimationFrame(raf); raf = 0;
    const d = drag; drag = null;
    if (!d.moved) return;
    suppress = true; setTimeout(() => { suppress = false; }, 0);
    settle(d.hist);
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  sheet.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); } }, true);
  $('.grab').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSnap(snapIdx - 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSnap(snapIdx + 1); }
  });

  // แผ่นเต็มจอ + รายการเลื่อนอยู่บนสุด + นิ้วดึงลง → แผ่นลงตามนิ้ว (เหมือน Bolt) · นอกนั้นเลื่อนรายการตามปกติ
  let tp = null;
  paneHome.addEventListener('touchstart', e => {
    tp = sheet.classList.contains('full') && e.touches.length === 1 ? { y0: e.touches[0].clientY, active: false, hist: [] } : null;
  }, { passive: true });
  paneHome.addEventListener('touchmove', e => {
    if (!tp) return;
    const y = e.touches[0].clientY, dy = y - tp.y0;
    if (!tp.active) {
      if (paneHome.scrollTop > 0 || dy < -4) { tp = null; return; }
      if (dy < 6) return;
      tp.active = true; tp.vis = vis; sheet.classList.add('dragging');
    }
    e.preventDefault();
    tp.hist.push([e.timeStamp, y]); if (tp.hist.length > 5) tp.hist.shift();
    follow(tp.vis - (y - tp.y0));
  }, { passive: false });
  const tend = () => { cancelAnimationFrame(raf); raf = 0; const d = tp; tp = null; if (d?.active && d.hist.length) settle(d.hist); else sheet.classList.remove('dragging'); };
  paneHome.addEventListener('touchend', tend); paneHome.addEventListener('touchcancel', tend);
}

/* ---------------- ชั้นหลัง: โน้ตหน้างาน ---------------- */
/* สีพื้นโหมดลงมือทำตามรูปโน้ต (แบบหน้าปกเพลง): ย่อรูปเหลือ 32×32 แล้วหาสีเด่น · จำไว้ต่อรูป · ไม่มีรูป/ดึงไม่ได้ = สีวิชา */
const tones = new Map(), toneReady = new Map();
function photoTone(a) {
  if (!tones.has(a.id)) tones.set(a.id, new Promise(res => {
    const im = new Image();
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32); res(toneOf(x.getImageData(0, 0, 32, 32).data)); } catch { res(null); } };
    im.onerror = () => res(null); im.src = urlOf(a, true);
  }).then(c => { toneReady.set(a.id, c); return c; }));
  return tones.get(a.id);
}
const coverOf = id => notesOf(id).find(a => a.kind === 'image' && a.blob);
const stampDate = iso => { const d = new Date(iso || Date.now()); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
// จำงานที่ดูอยู่ข้ามการเปิดแอปใหม่ (เฉพาะเครื่องนี้)
const LAST = 'sabaii.stage.last';
const lastId = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
const saveLast = id => { try { id ? localStorage.setItem(LAST, id) : localStorage.removeItem(LAST); } catch {} };
function renderStage() {
  const keep = freshJump && freshTask() ? fresh : isNoteMode() && pages.length ? pages[cur] : lastId(), prevPages = pages; freshJump = false; // นอกโหมดโน้ต = งานที่ดูล่าสุดในโหมดโน้ต (ไม่มี = งานอันดับ 1)
  const rowX = new Map([...stage.querySelectorAll('.npage[data-id]')].map(pg => [pg.dataset.id, pg.querySelector('.nrow')?.scrollLeft || 0])); // โน้ตที่เลื่อนไว้ในแต่ละงาน
  pages = topWithFresh(ranked()).map(t => t.id);
  // งานนอกอันดับ (หรือเพิ่งทำเสร็จ) อยู่ตำแหน่งเดิมในชั้นโน้ต — ไม่กระโดดไปท้าย
  if (extra && task(extra) && !pages.includes(extra)) { const at = prevPages.indexOf(extra); at >= 0 ? pages.splice(at, 0, extra) : pages.push(extra); } else if (!task(extra)) extra = null;
  stage.replaceChildren(...pages.map((id, pageIndex) => {
    const t = task(id), s = subj(t.subject_id), notes = notesOf(id);
    const row = h('div.nrow', notes.length ? notes.map((a, i) => noteEl(a, i, notes, pageIndex === 0 && i === 0)) : h('div.nitem.empty',
      // การ์ดว่าง (0.38): สี/ตัวอักษรตามธีม (เดิมเทาบนพื้นสีรูป อ่านไม่ออก) · ถ่ายรูปหรือจดก็ได้
      h('div.nempty', h('span.nemp-ic', { 'aria-hidden': 'true', html: ic('camera') }),
        h('b', 'ยังไม่มีโน้ตของงานนี้'), h('p', 'ถ่ายกระดาน ใบงาน หรือจดสิ่งที่ครูบอกไว้'),
        h('div.nemp-btns',
          h('button.nemp-1', { onclick: () => addNote(id, 'camera'), html: ic('camera') + 'ถ่ายรูป' }),
          h('button.nemp-2', { onclick: () => addNote(id, 'text'), html: ic('text') + 'จดโน้ต' })))));
    const img = notes.find(a => a.kind === 'image' && a.blob);
    const sec = h('section.npage', { 'data-id': id, style: { '--tint': tintOf(s), '--sc': s.color || '#69778F', ...(img ? { '--ph': `url("${urlOf(img, true)}")` } : {}) } },
      h('div.wash'), h('div.wm', { 'aria-hidden': 'true' }, s.id ? shortOf(s) : ''), row,
      t.status === 'done' ? h('div.nstamp', { 'aria-hidden': 'true' }, h('b', 'เสร็จแล้ว'), h('small', stampDate(t.completed_at))) : '');
    if (img) photoTone(img).then(c => { if (!c) return; sec.style.setProperty('--pc', c); if (pages[cur] === id) sheet.style.setProperty('--fsc', c); });
    return sec;
  }));
  if (!pages.length) stage.append(h('section.npage', h('div.nrow', h('div.nitem.empty', h('div', h('b', 'ยังไม่มีงาน'), h('p.muted', 'เพิ่มงานแล้วรูปกระดาน ใบงาน และโน้ตจะมาอยู่ตรงนี้'))))));
  for (const pg of stage.querySelectorAll('.npage[data-id]')) { const x = rowX.get(pg.dataset.id); if (x) pg.querySelector('.nrow')?.scrollTo({ left: x, behavior: 'instant' }); }
  goPage(Math.max(0, pages.indexOf(keep)), false);
}
let landT = 0;
export function goPage(i, smooth = true) {
  cur = Math.max(0, Math.min(pages.length - 1, i));
  stage.scrollTo({ top: cur * innerHeight, behavior: smooth ? 'smooth' : 'instant' });
  // เลื่อนแบบนุ่มบางทีหยุดก่อนถึงหน้า (scroll-snap/เครื่องช้า) → เช็กอีกครั้งแล้วพาไปให้ถึง
  clearTimeout(landT);
  if (smooth) landT = setTimeout(() => { const want = cur * innerHeight; if (isNoteMode() && Math.abs(stage.scrollTop - want) > 1) stage.scrollTo({ top: want, behavior: 'instant' }); }, 900); // ให้ตรงหน้าพอดี (เคยค้างเหลื่อม 2px)
  syncNote();
  depth();
}
/* ความลึกของชั้นโน้ต (ทำงานเฉพาะตอนดูโน้ต · ปิดเมื่อเครื่องตั้งลดการเคลื่อนไหว)
   ปัดซ้ายขวา: การ์ดข้าง ๆ หมุนเข้าหากลางและถอยลึกเล็กน้อย · ปัดขึ้นลง: แถวการ์ดของหน้าถัดไปเลื่อนช้ากว่าหน้า (parallax) แล้วขยายเข้าที่
   คำนวณใน requestAnimationFrame ครั้งเดียวต่อเฟรม ใช้แค่ transform/opacity */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let depthRaf = 0;
function depth() { if (!depthRaf && !calm.matches) depthRaf = requestAnimationFrame(depthFrame); }
function depthFrame() {
  depthRaf = 0;
  if (!isNoteMode()) return;
  const vh = innerHeight, top = stage.scrollTop;
  for (const pg of stage.children) {
    const off = (pg.offsetTop - top) / vh;
    if (Math.abs(off) > 1.2) continue;
    const row = pg.querySelector('.nrow'); if (!row) continue;
    const a = Math.min(1, Math.abs(off));
    row.style.transform = a > .002 ? `translate3d(0,${(off * -12).toFixed(2)}vh,0) scale(${(1 - a * .07).toFixed(4)})` : '';
    const mid = row.scrollLeft + row.clientWidth / 2;
    for (const it of row.children) {
      const o = Math.max(-1, Math.min(1, (it.offsetLeft + it.offsetWidth / 2 - mid) / (it.offsetWidth + 14)));
      const k = Math.abs(o);
      it.style.transform = k > .002 ? `perspective(900px) rotateY(${(o * -9).toFixed(2)}deg) scale(${(1 - k * .08).toFixed(4)})` : '';
      it.style.opacity = k > .002 ? (1 - k * .3).toFixed(3) : '';
    }
  }
}
function initStage() {
  stage.addEventListener('scroll', depth, { capture: true, passive: true }); // capture = ได้ทั้งเลื่อนขึ้นลงของชั้นและปัดซ้ายขวาในแถว
  addEventListener('resize', depth);
  let t;
  // จดว่าอยู่หน้าไหนเมื่อเลื่อนหยุดตรงหน้าแล้วเท่านั้น (ถ้าเครื่องยุ่ง ตัวจับเวลาอาจมาก่อนเลื่อนเสร็จ — ยังไม่ตรงหน้าให้รอต่อ)
  const settle = () => { const r = stage.scrollTop / innerHeight, i = Math.round(r); if (Math.abs(r - i) > .02) { t = setTimeout(settle, 60); return; } if (i !== cur) { cur = i; syncNote(); } };
  stage.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(settle, 60); });
  // เมาส์ลากได้เหมือนนิ้ว (นิ้วใช้การเลื่อนของเบราว์เซอร์)
  let d = null;
  stage.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button || e.target.closest('button')) return; const row = e.target.closest('.nrow'); d = { y: e.clientY, x: e.clientX, top: stage.scrollTop, row, left: row?.scrollLeft }; });
  addEventListener('pointermove', e => {
    if (!d) return;
    const dy = e.clientY - d.y, dx = e.clientX - d.x;
    if (!d.axis && Math.hypot(dx, dy) > 6) { d.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x'; stage.classList.add('free'); d.row?.style.setProperty('scroll-snap-type', 'none'); }
    if (d.axis === 'y') stage.scrollTop = d.top - dy;
    if (d.axis === 'x' && d.row) d.row.scrollLeft = d.left - dx;
  });
  addEventListener('pointerup', e => {
    if (!d) return;
    const x = d; d = null; stage.classList.remove('free');
    if (x.axis === 'y') { const dy = e.clientY - x.y; goPage(Math.round(x.top / innerHeight) + (dy < -50 ? 1 : dy > 50 ? -1 : 0)); }
    if (x.axis === 'x' && x.row) x.row.style.removeProperty('scroll-snap-type');
  });
  addEventListener('keydown', e => {
    if (!isNoteMode() || modalOpen() || $('.viewer') || !$('#page').hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); goPage(cur + 1); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); goPage(cur - 1); }
  });
}
function initNoteUi() {
  $('#note-back').innerHTML = ic('back');
  $('#note-add').innerHTML = ic('plus');
  $('#note-back').onclick = () => (wallOn ? closeLib() : fromWall ? backToWall() : setSnap(2));
  // 0.42 ปุ่มที่ 2 ของหน้าโน้ต = คลังโน้ต (ทุกอย่างที่จด/ถ่ายไว้ เรียงแบบบอร์ด)
  // เจ้าของ: "หน้าโน้ตยังไม่ต้อง ลองเอาตอนโน้ตเยอะๆก่อน" → ยังปิดไว้ · เปิดลองบนเครื่องตัวเองด้วย ?lib=1 (ปิด ?lib=0)
  if (libOn()) {
    document.body.classList.add('has-lib');
    $('#note-back').after(h('button.fab', { id: 'note-lib', 'aria-label': 'คลังโน้ต · ทุกอย่างที่จดไว้', onclick: openLib, html: ic('grid') + '<span>คลัง</span>' }));
  }
  $('#note-add').onclick = () => pages[cur] && addNote(pages[cur], 'pick');
  $('#note-peek').onclick = () => goPage(cur + 1 < pages.length ? cur + 1 : 0);
  // 0.22: ปุ่มนาฬิกามุมขวาบน (แทนปุ่มมือ) = ตั้งเตือนงานที่ดูอยู่ · ตั้งแล้วมีเวลาติดใต้ปุ่ม
  const clock = h('button.fab', { id: 'note-clock', 'aria-label': 'เตือนงานนี้', onclick: () => taskRemindModal(task(pages[cur])) });
  $('#note-ui').append(clock);
  initHandsfree({
    note: d => { const row = stage.children[cur]?.querySelector('.nrow'), it = row?.querySelector('.nitem'); if (it) row.scrollBy({ left: d * (it.offsetWidth + 14), behavior: 'smooth' }); },
    task: d => goPage(cur + d),
  });
}
let tick;
function syncNote() {
  clearInterval(tick);
  if (wallOn) { // 0.42 กำแพงโน้ต: แผ่นเหลือบรรทัดเดียว
    setFocus(false);
    const n = wallNotes().length;
    paneNote.replaceChildren(h('div.wall-bar', h('span', n ? `แตะโน้ตเพื่อเปิดงานนั้น` : 'ยังไม่มีโน้ต'), h('button.wall-add', { onclick: () => addTask('camera'), html: ic('camera') + '<span>ถ่ายโน้ต</span>' })));
    $('#note-chip').replaceChildren(); $('#note-pager').replaceChildren(); $('#note-peek').hidden = true; if ($('#note-clock')) $('#note-clock').hidden = true;
    return;
  }
  const t = task(pages[cur]);
  if (t && isNoteMode() && t.id !== extra) saveLast(t.id);
  setFocus(!!t); // 0.18: หน้าปก + แผ่นสูงใช้ทุกสถานะ · 0.22.2: ตอนแบ่งครึ่งจอก็ใช้หน้าปกธีมเดียวกับตอนดึงลง
  if (!t) {
    paneNote.replaceChildren(h('div.empty-note', h('b', 'ไม่มีงานค้าง'), h('p', 'เพิ่มงานจากหน้าแรกได้เลย')), h('button.cta', { onclick: () => setSnap(2) }, 'กลับหน้าแรก'));
    $('#note-chip').replaceChildren(); $('#note-pager').replaceChildren(); $('#note-peek').hidden = true; if ($('#note-clock')) $('#note-clock').hidden = true; return;
  }
  const s = subj(t.subject_id), n = notesOf(t.id).length;
  // ไอคอนวิชาแบบเดียวกับสมุด (ไม่มีวิชา = ไอคอนสมุด ไม่ใช่ขีด "—")
  const chipIc = h('span.badge.sib', { style: s.id ? { background: tintOf(s), color: s.color || '#69778F' } : {}, html: s.id ? subjIcon(s) : ic('notebook') });
  $('#note-chip').replaceChildren(chipIc, s.id ? h('span.cn', shortOf(s)) : '', n ? `โน้ต ${n} รายการ` : 'ยังไม่มีโน้ต');
  $('#note-pager').replaceChildren(...pages.slice(0, 8).map((_, i) => h('i', { class: i === cur ? 'on' : '' })), h('small', `${cur + 1} / ${pages.length}`));
  const ra = t.status === 'done' ? null : taskRemindAt(t), clk = $('#note-clock');
  if (clk) {
    clk.hidden = t.status === 'done';
    clk.classList.toggle('set', !!ra);
    clk.innerHTML = ic('clock'); if (ra) clk.append(h('b', whenLabel(ra, new Date(), true)));
    clk.setAttribute('aria-label', ra ? `เตือนงานนี้ ${whenLabel(ra)} · แตะเพื่อเปลี่ยน` : 'เตือนงานนี้');
  }
  const nxt = task(pages[cur + 1]);
  $('#note-peek').hidden = pages.length < 2;
  $('#note-peek').innerHTML = ic(nxt ? 'up' : 'reset');
  $('#note-peek').append(nxt ? `ปัดขึ้น · ${shortOf(subj(nxt.subject_id))}` : 'กลับงานแรก');
  const timer = h('span.timer'), ticks = [];
  const upd = () => { const sec = focusElapsed(t); timer.textContent = durText(sec); ticks.forEach(f => f(sec)); };
  paneNote.style.setProperty('--sc', s.color || '#69778F'); sheet.style.setProperty('--fsc', (coverOf(t.id) && toneReady.get(coverOf(t.id).id)) || s.color || '#0A6CF1');
  const nx = t.status === 'done' ? ranked().find(x => x.id !== t.id) : task(pages[cur + 1]);
  fitAsk(false);
  paneNote.replaceChildren(...notePane(t, s, notesOf(t.id), timer, {
    edit: () => editTask(t.id), add: kind => addNote(t.id, kind), start: () => start(t.id), finish: () => finish(t.id), finishAt: sec => finish(t.id, sec),
    elapsed: () => focusElapsed(t), plan: focusPlan(t), onTick: f => ticks.push(f), fit: fitAsk,
    pause: () => app.store.patchTask(t.id, { paused_at: new Date().toISOString() }),
    resume: () => app.store.patchTask(t.id, { paused_at: null, paused_ms: (t.paused_ms || 0) + Math.max(0, Date.now() - Date.parse(t.paused_at)) }),
    doneToday: S().tasks.filter(x => !x.deleted_at && x.status === 'done' && x.completed_at && new Date(x.completed_at).toDateString() === new Date().toDateString()).length,
    prev: cur > 0 ? () => goPage(cur - 1) : null,
    next: nx && { title: nx.title, go: () => { extra = null; renderStage(); goPage(Math.max(0, pages.indexOf(nx.id))); } },
    home: () => setSnap(2) }));
  if (t.status === 'doing') { upd(); if (!t.paused_at) tick = setInterval(upd, 1000); }
}
async function start(id) { await app.store.patchTask(id, { status: 'doing', started_at: new Date().toISOString(), paused_at: null, paused_ms: 0 }); toast('เริ่มจับเวลาแล้ว · สู้ ๆ'); }
export async function finish(id, spent) {
  const t = task(id), prev = { status: t.status, started_at: t.started_at || null, paused_at: t.paused_at || null, paused_ms: t.paused_ms || 0 };
  // ตอนดูโน้ตอยู่: ค้างงานนี้ไว้ในชั้นโน้ตเพื่อโชว์ตราปั๊ม + สรุป (ออกจากหน้าโน้ตแล้วหายไปเอง)
  if (isNoteMode() && pages.includes(id)) extra = id;
  await app.store.patchTask(id, { status: 'done', spent_sec: Number.isFinite(spent) ? spent : t.started_at ? focusElapsed(t) : null, paused_at: null });
  if (isNoteMode()) confetti();
  toast('เยี่ยม! ทำเสร็จแล้ว', { label: 'เลิกทำ', run: () => { if (extra === id) extra = null; return app.store.patchTask(id, prev); } });
}
/** พลุกระดาษสั้น ๆ ตอนทำเสร็จ — ออกจากตราปั๊มบนรูปโน้ต · สีชุดเดียวกับแอป · หายเองใน 1.6 วินาที */
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = h('div.confetti', { 'aria-hidden': 'true' }), C = ['#0A6CF1', '#FFD84D', '#FF6B5E', '#1FB47A', '#7C4DFF', '#FFB454'];
  const x0 = innerWidth / 2 + 40, y0 = 150;
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 170;
    box.append(h('i', { style: { '--x0': x0 + 'px', '--y0': y0 + 'px', '--dx': Math.cos(a) * v + 'px', '--dy': Math.sin(a) * v * .7 + 180 + Math.random() * 120 + 'px',
      '--r': (Math.random() * 720 - 360) + 'deg', '--d': Math.random() * 120 + 'ms', '--c': C[i % C.length] } }));
  }
  document.body.append(box); setTimeout(() => box.remove(), 1600);
}
/** เปิดโน้ตของงาน: ดึงแผ่นลง แล้วเลื่อนชั้นหลังไปหน้าของงานนั้น */
export function openNotes(id) {
  if (!$('#page').hidden) location.hash = '#/home';
  if (wallOn) dropBack('lib');
  fromWall = false; setWall(false);
  if (!pages.includes(id)) { extra = id; renderStage(); }
  const i = pages.indexOf(id);
  setSnap(0); goPage(i < 0 ? 0 : i, true);
}

/* ---------------- หน้าแรก (ในแผ่นล่าง) ---------------- */
function renderHome() {
  const keepFocus = document.activeElement?.id === 'home-q';
  const q = hs.q.trim().toLowerCase(), td = today();
  let list = ranked();
  if (hs.when !== 'all') list = list.filter(t => { const n = t.due_date ? daysBetween(td, t.due_date) : 99; return hs.when === 'today' ? n <= 0 : hs.when === 'tomorrow' ? n === 1 : n <= 7; });
  if (q) list = list.filter(t => `${t.title} ${t.description || ''} ${subj(t.subject_id).name}`.toLowerCase().includes(q));
  const focus = !q && hs.when === 'all'; // ไม่ได้ค้นหา/กรอง = โชว์แค่ 3 งานแรก
  const shown = focus ? topWithFresh(list) : list;
  const name = S().prefs.display_name;
  const input = h('input', { id: 'home-q', type: 'search', placeholder: 'ค้นหางาน...', value: hs.q, 'aria-label': 'ค้นหางาน', autocomplete: 'off', oninput: e => { hs.q = e.target.value; renderHome(); } });
  const empty = !S().tasks.some(t => !t.deleted_at && t.status !== 'done');
  paneHome.replaceChildren(
    h('div.brandrow', h('span.hdate', (d => `${DOWL[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`)(new Date())), withPhoto(h('a.avatar.grad', { href: '#/me', 'aria-label': 'หน้าฉัน' }, (name || 'ฉ').slice(0, 1)))),
    h('h1.big', name ? [h('span.g', `${name},`), h('br')] : '', 'จดงานอะไรดี?'),
    h('div.tiles',
      tile('speak', 'พูด', 'พูดเอง หรือฟังครู', () => addTask('voice')),
      tile('attach', 'แนบรูป', 'จากอัลบั้ม/แชท', () => addTask('photo')),
      tile('type', 'พิมพ์', 'พิมพ์สั้นๆ ก็รู้เรื่อง', () => addTask('text')),
      tile('shoot', 'ถ่ายรูป', 'กระดาน · ใบงาน', () => addTask('camera'))),
    h('label.search', h('span', { html: ic('search') }), input,
      h('button.chip', { type: 'button', 'aria-label': `กรองตามวัน: ${WHEN[hs.when]}`, onclick: () => { const ks = Object.keys(WHEN); hs.when = ks[(ks.indexOf(hs.when) + 1) % ks.length]; renderHome(); }, html: ic('cal') + `<span>${WHEN[hs.when]}</span>` })),
    h('div.sec', h('h2', !focus ? 'ผลการค้นหา' : 'ใกล้ส่ง'), h('span', !focus && list.length ? `${list.length} งาน` : '')),
    list.length ? h('ul.tlist', shown.map((t, i) => h('li.trow', { style: { '--c': subj(t.subject_id).color || '#69778F', '--k': i } },
      h('button.main', { onclick: () => openNotes(t.id) }, thumbOf(t, i < TOP) || badge(subj(t.subject_id)),
        h('div', h('b', t.pinned_at ? h('span', { html: ic('pin'), class: 'pinmark', 'aria-label': 'ปักหมุด' }) : '', fullTitle(t)),
          h('small', dueLine(t), t.id === fresh ? h('span.tag.new', 'ใหม่') : '', t.source === 'sample' ? h('span.tag', 'ตัวอย่าง') : t.source === 'teacher' ? h('span.tag.teach', 'ฟังครู') : ''))),
      h('button.go' + (t.status === 'doing' ? '.doing' : ''), { onclick: () => openNotes(t.id), 'aria-label': `${t.status === 'doing' ? 'กำลังทำ' : 'ทำเลย'} ${t.title}` }, t.status === 'doing' ? 'กำลังทำ' : h('i')))))
      : empty ? h('div.empty-note', h('b', 'วันนี้ยังไม่มีงานที่ต้องทำ'), h('p', 'เพิ่มงานด้วยปุ่มด้านบน'),
          h('div.row2', h('button.btn.primary', { onclick: () => addTask('text') }, '+ เพิ่มงานใหม่'),
            h('button.btn.ghost', { onclick: async () => { await app.store.addSamples(); toast('ใส่งานตัวอย่าง 6 งานแล้ว · ลบได้ในหน้าฉัน'); } }, 'ลองงานตัวอย่าง')))
      : h('div.empty-note', 'ไม่พบงานที่ตรงกับที่ค้นหา'),
  );
  if (keepFocus) { const el = $('#home-q'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
}
/* ปุ่มเพิ่มงาน 4 แบบ (0.9.3): แต่ละกล่องมีภาพเล่าเรื่องของตัวเอง แบบหน้าแนะนำ
   พูด = กรมท่า คลื่นเสียงขยับ (ทางลัดที่เร็วสุด) · แนบรูป = รูปตัวอย่าง 3 ใบซ้อนกัน · พิมพ์ = ประโยคตัวอย่างพิมพ์เอง · ถ่ายรูป = ช่องเล็งกล้องบนรูปกระดาน */
const TYPE_EX = ['คณิต ใบงาน 7 ส่งพน.', 'ฟิสิกส์ สอบย่อย อ.หน้า', 'อังกฤษ ท่องศัพท์ ส่งศ.'];
let typeTimer = 0, recTimer = 0;
/** ความดังของเสียงพูดหนึ่งช่วง (พยางค์ขึ้นลง + เว้นหายใจ) ใช้วาดคลื่นในกล่อง "พูด" */
const VOICE = [.18, .32, .58, .9, .66, .4, .74, .52, .22, .1, .08, .26, .62, 1, .78, .46, .7, .38, .16, .3, .54, .82, .6, .34, .12, .08, .1, .44, .72, .56, .88, .5, .28, .42, .2, .1];
/** รูปตัวอย่างในกล่อง "แนบรูป" — ใช้รูปชุดเดียวกับหน้าแนะนำเสมอ (ไม่ดึงโน้ตที่ผู้ใช้บันทึกไว้มาโชว์ — เจ้าของสั่ง) */
function tileArt(art) {
  if (art === 'speak') {
    // แบบเครื่องอัดเสียง: จุดแดง + เวลาเดิน · คลื่นเสียงเส้นบางรูปทรงคำพูดจริง (มีช่วงเงียบ) ไหลเข้าหัวอ่าน — ไม่ใช่แท่งเท่า ๆ กันเรืองแสง
    const bars = () => VOICE.map(a => h('i', { style: { '--a': a } }));
    const clock = h('span.ta-clock', '0:07');
    clearInterval(recTimer);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { let sec = 7; recTimer = setInterval(() => {
      if (!clock.isConnected) return clearInterval(recTimer);
      if (document.hidden || isNoteMode() || !$('#page').hidden) return;
      sec = sec >= 24 ? 3 : sec + 1; clock.textContent = `0:${String(sec).padStart(2, '0')}`;
    }, 1000); }
    return h('span.ta.ta-speak', h('span.ta-rec', h('i'), clock), h('span.ti-ic', { html: ic('mic') }),
      h('span.ta-wave', h('span.ta-strip', bars(), bars())), h('i.ta-head'));
  }
  if (art === 'attach') return h('span.ta.ta-attach', ['board', 'notes', 'chalk'].map((name, i) => h('i', { style: { backgroundImage: previewBackground(name), '--k': i } })));
  if (art === 'type') {
    const out = h('span.ta-txt'), wrap = h('span.ta.ta-type', h('span.ta-in', out, h('i.ta-caret')));
    clearInterval(typeTimer);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) out.textContent = TYPE_EX[0];
    else { let e = 0, c = 0; typeTimer = setInterval(() => {
      if (!out.isConnected) return clearInterval(typeTimer);
      if (document.hidden || isNoteMode() || !$('#page').hidden) return;
      const w = [...TYPE_EX[e]];
      if (c <= w.length) out.textContent = w.slice(0, c++).join('');
      else if (c++ > w.length + 18) { c = 0; e = (e + 1) % TYPE_EX.length; }
    }, 90); }
    return wrap;
  }
  return h('span.ta.ta-shoot', { style: { backgroundImage: previewBackground('chalk') } }, h('span.ta-vf'), h('span.ti-ic', { html: ic('camera') }));
}
const tile = (art, name, sub, onclick) => h('button.tile', { onclick, 'data-art': art, 'aria-label': `${name} — ${sub}` }, tileArt(art), h('b', name), h('small', sub));
/** รูปย่อจากรูปโน้ตล่าสุดของงาน (ไม่มีรูป = ใช้ป้ายวิชาเดิม) */
const thumbOf = (t, eager) => {
  const img = notesOf(t.id).findLast(n => n.kind === 'image' && n.blob);
  return img ? h('img.thumb', { src: urlOf(img, true), alt: '', width: 50, height: 50, decoding: 'async', loading: eager ? 'eager' : 'lazy' }) : null;
};
export const focusSearch = () => { setSnap(2); setTimeout(() => $('#home-q')?.focus(), 350); };

/* ---------------- 0.42 กำแพงโน้ตแบบบอร์ด (Pinterest) ---------------- */
// ใช้หน้าตาของ SABAii เอง: การ์ดมุมมน · ชื่องานใต้รูป · จุดสีวิชา · กรองด้วยชิปวิชาแบบหน้าแรก (ไม่ลอกหน้าตา Pinterest)
const aspect = new Map(); // id โน้ต → สูง/กว้าง ของรูปจริง (รู้แล้วจัดคอลัมน์ใหม่ให้สูงพอดี)
function setWall(on) {
  if (on === wallOn) return;
  wallOn = on; document.body.classList.toggle('wall-on', on); setLowVar();
  if (on) renderWall();
  if (isNoteMode()) { syncNote(); if (snapIdx === 0) setVis(snapPx()[0]); }
}
/** คลังโน้ต: ทุกอย่างที่จด/ถ่ายไว้ ทุกงาน (รวมงานที่เสร็จแล้ว) · ใหม่สุดก่อน */
function wallNotes() {
  const ts = S().tasks.filter(t => !t.deleted_at);
  const out = [];
  for (const t of ts) for (const a of notesOf(t.id)) if ((a.kind === 'image' && a.blob) || (a.kind === 'text' && a.text?.trim()) || a.kind === 'page') out.push({ a, t });
  return out.sort((x, y) => String(y.a.created_at).localeCompare(String(x.a.created_at)));
}
function pinEl({ a, t }) {
  const s = subj(t.subject_id), c = s.color || '#69778F';
  const cap = h('span.pin-cap', h('b', t.title), h('small', h('i', { style: { background: c } }), nameOf(s) || 'ไม่ระบุวิชา', t.status === 'done' ? ' · เสร็จแล้ว ✓' : t.due_date ? [' · ', dueInfo(t).text] : ''));
  const open = () => openPin(t.id, a.id);
  if (a.kind === 'image') {
    const img = h('img', { src: urlOf(a, true), alt: '', loading: 'lazy', decoding: 'async' });
    const box = h('span.pin-img', { style: { aspectRatio: String(1 / (aspect.get(a.id) || 1.3)) } }, img);
    img.onload = () => { const r = img.naturalHeight / img.naturalWidth; if (r && Math.abs((aspect.get(a.id) || 0) - r) > .02) { aspect.set(a.id, Math.min(1.9, Math.max(.6, r))); box.style.aspectRatio = String(1 / aspect.get(a.id)); relayout(); } };
    return h('button.pin.ph', { 'data-id': t.id, 'data-note': a.id, onclick: open, 'aria-label': 'รูปโน้ต · ' + t.title }, box, cap);
  }
  if (a.kind === 'page') return h('button.pin.pg', { 'data-id': t.id, 'data-note': a.id, onclick: open, style: { '--c': c }, 'aria-label': 'หน้าสมุด · ' + t.title },
    h('span.pin-paper', h('span', { html: ic('notebook') }), h('b', 'หน้าในสมุด')), cap);
  const txt = a.text.trim();
  return h('button.pin.tx' + (txt.length <= 40 ? '.big' : ''), { 'data-id': t.id, 'data-note': a.id, onclick: open, style: { '--c': c }, 'aria-label': 'โน้ต · ' + t.title },
    h('span.pin-note', txt), cap);
}
const estH = (el, w) => (el.classList.contains('ph') ? w * (aspect.get(el.dataset.note) || 1.3) : el.classList.contains('pg') ? w * 1.1 : Math.min(260, 64 + el.querySelector('.pin-note').textContent.length * 1.3)) + 46;
let layoutT = 0;
function relayout() { clearTimeout(layoutT); layoutT = setTimeout(() => place(wallEl?.querySelector('.wall-cols')), 120); }
/** วางทีละชิ้นลงคอลัมน์ที่เตี้ยกว่า → ใหม่สุดอยู่บนซ้าย-ขวา เหมือนบอร์ด */
function place(cols) {
  if (!cols) return;
  const pins = [...cols.querySelectorAll('.pin')].sort((x, y) => x.dataset.k - y.dataset.k);
  const [l, r] = cols.children, w = (Math.min(innerWidth, 560) - 8 * 2 - 8) / 2;
  let hl = 0, hr = 0;
  for (const p of pins) { const e = estH(p, w); if (hl <= hr) { l.append(p); hl += e + 8; } else { r.append(p); hr += e + 8; } }
}
const norm = x => String(x || '').toLowerCase();
/** แถวบนสุด: งานใกล้ส่งที่มีรูปโน้ต (ยังไม่เสร็จ) — ปัดข้างดู */
function soonRow(all) {
  const seen = new Set(), out = [];
  for (const x of [...all].filter(x => x.a.kind === 'image' && x.t.status !== 'done' && x.t.due_date).sort((p, q) => p.t.due_date.localeCompare(q.t.due_date)))
    if (!seen.has(x.t.id) && out.length < 8) { seen.add(x.t.id); out.push(x); }
  if (out.length < 2) return '';
  return h('section.lb-sec',
    h('div.lb-head', h('small', 'ใกล้ส่ง'), h('b', `${out.length} งานที่มีโน้ตรออยู่`)),
    h('div.lb-strip', { role: 'list' }, out.map(({ a, t }) => { const s = subj(t.subject_id);
      return h('button.lb-tile', { role: 'listitem', 'data-id': t.id, onclick: () => openPin(t.id, a.id), 'aria-label': `${t.title} · ${dueInfo(t).text}` },
        h('img', { src: urlOf(a, true), alt: '', loading: 'lazy', decoding: 'async' }),
        h('span', h('i', { style: { background: s.color || '#69778F' } }), dueInfo(t).text), h('b', t.title)); })));
}
function renderWall() {
  if (!wallEl) return;
  const keep = wallEl.scrollTop;
  const q = h('input', { id: 'lb-q', type: 'search', placeholder: 'ค้นหาในโน้ต · ชื่องาน · วิชา', value: wallQ, enterkeyhint: 'search', 'aria-label': 'ค้นหาในคลังโน้ต',
    oninput: e => { wallQ = e.target.value; renderBody(); } });
  const body = h('div.lb-body');
  wallEl.replaceChildren(
    h('div.lb-top', h('label.lb-search', h('span', { html: ic('search') }), q,
      h('button.lb-x', { type: 'button', 'aria-label': 'ล้างคำค้น', onclick: () => { wallQ = ''; q.value = ''; renderBody(); q.focus(); }, html: ic('close') }))),
    body,
    h('nav.lb-dock', { 'aria-label': 'คลังโน้ต' },
      h('button', { 'aria-label': 'กลับหน้าโน้ต', onclick: () => closeLib(), html: ic('back') }),
      h('button', { 'aria-label': 'ค้นหา', onclick: () => { wallEl.scrollTo({ top: 0, behavior: 'smooth' }); q.focus({ preventScroll: true }); }, html: ic('search') }),
      h('button.lb-shoot', { 'aria-label': 'ถ่ายโน้ต', onclick: () => addTask('camera'), html: ic('camera') })));
  function renderBody() {
    const all = wallNotes();
    const subs = [...new Map(all.map(({ t }) => subj(t.subject_id)).filter(s => s.id).map(s => [s.id, s])).values()];
    if (wallSubj && !subs.some(s => s.id === wallSubj)) wallSubj = '';
    const k = norm(wallQ).trim();
    let list = wallSubj ? all.filter(({ t }) => t.subject_id === wallSubj) : all;
    if (k) list = list.filter(({ a, t }) => [a.text, t.title, nameOf(subj(t.subject_id))].some(v => norm(v).includes(k)));
    wallEl.classList.toggle('lb-searching', !!k);
    const cols = h('div.wall-cols', h('div.wall-col'), h('div.wall-col'));
    list.slice(0, 160).forEach((x, i) => { const p = pinEl(x); p.dataset.k = i; cols.firstChild.append(p); });
    body.replaceChildren(
      k || wallSubj ? '' : soonRow(all),
      all.length ? h('div.lb-head.lb-all', h('small', k ? `ค้นหา “${wallQ.trim()}”` : 'คลังโน้ต'), h('b', k ? `เจอ ${list.length} โน้ต` : `ทุกอย่างที่จดไว้ · ${list.length}`)) : '',
      subs.length > 1 && !k ? h('div.wall-chips', { role: 'group', 'aria-label': 'กรองตามวิชา' },
        [{ id: '', name: 'ทั้งหมด' }, ...subs].map(s => h('button.chip' + (s.id === wallSubj ? '.on' : ''), { 'aria-pressed': String(s.id === wallSubj), onclick: () => { wallSubj = s.id; renderBody(); } },
          s.id ? h('i', { style: { background: s.color } }) : '', s.id ? nameOf(s) : s.name))) : '',
      list.length ? cols : k ? h('p.lb-none', 'ไม่เจอโน้ตที่มีคำนี้') : h('div.wall-empty', h('span', { html: ic('camera') }), h('b', 'ยังไม่มีโน้ต'), h('p', 'ถ่ายกระดาน ใบงาน หรือจดสิ่งที่ครูบอก แล้วจะมาเรียงเป็นบอร์ดตรงนี้'),
        h('div.nemp-btns', h('button.nemp-1', { onclick: () => addTask('camera'), html: ic('camera') + 'ถ่ายรูป' }), h('button.nemp-2', { onclick: () => addTask('text'), html: ic('text') + 'จดโน้ต' }))));
    place(cols);
  }
  renderBody();
  wallEl.scrollTop = keep;
}
/** แตะโน้ตบนกำแพง → หน้างานนั้น (หน้าเดิม: รูปใหญ่ + แผ่นงาน) ที่โน้ตชิ้นนั้น */
export function openPin(id, noteId) {
  if (!task(id)) return;
  fromWall = true; setWall(false);
  if (!pages.includes(id)) { extra = id; renderStage(); }
  goPage(Math.max(0, pages.indexOf(id)), false);
  const row = stage.children[cur]?.querySelector('.nrow'), i = notesOf(id).findIndex(a => a.id === noteId), it = row?.querySelector('.nitem');
  if (row && it && i > 0) row.scrollTo({ left: i * (it.offsetWidth + 14), behavior: 'instant' });
  pushBack({ pin: 1 });
  setSnap(0, true);
}
/** เปิด/ปิดคลังโน้ต (ปุ่มย้อนกลับของเครื่อง = กลับหน้าโน้ตที่ดูอยู่) */
/** คลังโน้ต (ทดลอง) เปิดอยู่ไหม · ?lib=1 / ?lib=0 จำไว้ในเครื่องนี้ */
export function libOn() {
  try {
    const q = new URLSearchParams(location.search).get('lib');
    if (q === '1') localStorage.setItem('sabaii.lib', '1'); else if (q === '0') localStorage.removeItem('sabaii.lib');
    return localStorage.getItem('sabaii.lib') === '1';
  } catch { return false; }
}
function openLib() { if (wallOn) return; pushBack({ lib: 1 }); setWall(true); wallEl.scrollTop = 0; }
function closeLib(fromBack = false) { if (!wallOn) return; if (!fromBack) dropBack('lib'); setWall(false); }
function backToWall(fromBack = false) {
  if (!fromBack) dropBack('pin');
  fromWall = false;
  if (extra) { extra = null; renderStage(); }
  setWall(true);
}
/** ทัวร์สอนใช้ (tour.js): เปิดหน้างานของโน้ตแรกบนกำแพง / กลับกำแพง */
export function tourDetail() { if (fromWall) { dropBack('pin'); fromWall = false; if (extra) { extra = null; renderStage(); } } if (wallOn) closeLib(); }
