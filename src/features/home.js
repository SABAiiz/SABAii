// หน้าแรก — กลไกแบบแอปเรียกรถ: ชั้นหลังเต็มจอ + แผ่นล่าง 3 ระดับ (0.9.2: โครงเดิม หน้าตาชุดเดียวกับหน้าแนะนำ)
//   แผ่นขึ้น (กลาง/บน) : เพิ่มงาน 4 แบบ · ค้นหา + ชิปวัน · งานแนะนำ (ปักหมุดก่อน แล้วเรียงตามกำหนดส่ง)
//   แผ่นลง (ล่าง)      : ชั้นหลังคือ "โน้ตหน้างาน" 1 หน้า = 1 งาน · ปัดขึ้น/ลง = งานถัดไป · ปัดซ้าย/ขวา = โน้ตถัดไป
//                        แผ่นเหลือการ์ดงาน: เพิ่มโน้ต รูป/ข้อความ/เสียง + ทำเลย (จับเวลา) → เสร็จแล้ว
//   0.42 ดึงลง = "กำแพงโน้ต" แบบบอร์ด Pinterest (เจ้าของ: "จากที่เป็นโน้ตเดียวแล้วเลื่อน ลองทำสไตล์คล้าย pinterest")
//        โน้ตทุกงานเรียง 2 คอลัมน์สูงไม่เท่ากันตามรูปจริง · กรองตามวิชา · แตะโน้ต = เปิดหน้างานนั้น (หน้าเดิม) · ย้อนกลับ = กลับกำแพง
import { classroomIcon } from './classroom.js';
import { taskCover, coverGone, filesOf } from './brief.js';
import { noteCard, pruneCards } from './notecard.js';
import { tr } from '../i18n.js';
import { h, ic, emptyCard, ART, toast, badge, shortOf, tintOf, subjIcon, nameOf, $, onBack, pushBack, dropBack, dropBackN, modalOpen, swipeRow, rowSwiping } from '../ui/kit.js';
import { createBloom, bloomParts } from '../ui/bloom.js';
import { daysBetween, awayText, monthGrid, MONTH_LONG, MONTH_SHORT, beYear } from '../domain/dates.js';
import { focusElapsed, focusPlan, durText, isExpired } from '../domain/tasks.js';
import { toneOf, paperTone, mixTone } from '../domain/tone.js';
import { previewBackground } from '../ui/load-art.js';
import { libOn, app, S, subj, task, ranked, today, dueLine, dueInfo, fullTitle, notesOf, urlOf, visibleSubjects } from './shared.js';
const DOWL = [tr`อาทิตย์`, tr`จันทร์`, tr`อังคาร`, tr`พุธ`, tr`พฤหัส`, tr`ศุกร์`, tr`เสาร์`], MON = [tr`ม.ค.`, tr`ก.พ.`, tr`มี.ค.`, tr`เม.ย.`, tr`พ.ค.`, tr`มิ.ย.`, tr`ก.ค.`, tr`ส.ค.`, tr`ก.ย.`, tr`ต.ค.`, tr`พ.ย.`, tr`ธ.ค.`];
import { addTask, addNote, editTask, editNote, noteEl, dropTask, moveDue, viewPhoto, slipTask, fitPhoto } from './add.js';
import { exampleLine } from '../domain/parse.js';
import { notePane } from './notestyle.js';
import { taskRemindModal, nextRemind, whenLabel } from './notify.js';
import { withPhoto } from './avatar.js';

let sheet, paneHome, paneNote, stage;
let wallOn = false, wallEl = null, fromWall = false, wallSubj = '', wallQ = ''; // 0.42 คลังโน้ต: เปิดจากปุ่มที่ 2 ของหน้าโน้ต (ดึงลง = หน้าโน้ตทีละงานแบบเดิม)
const LOW = 300;
// มือถือที่มีแถบโฮมด้านล่าง: ยกแผ่นตอนดูโน้ตขึ้นเท่าแถบ ปุ่มจะไม่จมใต้แถบ
let safeB = 0;
/* 0.80.2 ความสูงจอวัดจากกล่อง fixed เต็มจอ (ตัวเดียวกับที่เมนูล่างยึด) ไม่ใช่ innerHeight
   iPhone: ปิดคีย์บอร์ด (ช่องค้นหา) แล้ว innerHeight บางทีค้างค่าตอนคีย์บอร์ดเปิด → แผ่นสั้น รายการงานโดนตัดขอบล่าง เหลือที่ว่างเหนือเมนู */
let vhNow = innerHeight, vhProbe = null;
const vh = () => vhNow;
function measureVh() {
  vhProbe ||= document.body.appendChild(h('div', { 'aria-hidden': 'true', style: { position: 'fixed', top: '0', bottom: '0', width: '0', visibility: 'hidden', pointerEvents: 'none' } }));
  const H = innerHeight > innerWidth ? parseFloat(document.documentElement.style.getPropertyValue('--H')) || 0 : 0; // 0.99.46 iOS บอกความสูงขาด (ui/topbar.js)
  const v = Math.max(H, Math.round(vhProbe.getBoundingClientRect().height) || innerHeight), changed = v !== vhNow;
  vhNow = v; return measureTop() || changed;
}
/* 0.99.21 ไอโฟน (แอปที่เพิ่มไว้หน้าโฮม) บางทีบอกว่าไม่มีแถบเวลาทั้งที่หน้าสูงเต็มจอจริง → หัวหน้าไปอยู่ใต้แถบ · จอสูงเท่าเครื่องพอดี = แถบทับอยู่แน่ เว้นที่ให้เอง */
let topFix = '';
function measureTop() {
  vhProbe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
  const lost = navigator.standalone === true && innerHeight > innerWidth && screen.height >= 812 && vhNow >= screen.height && !parseFloat(getComputedStyle(vhProbe).paddingTop);
  const want = lost ? (screen.height >= 852 ? '59px' : '47px') : '';
  if (want === topFix) return false;
  topFix = want; want ? document.documentElement.style.setProperty('--safe-t', want) : document.documentElement.style.removeProperty('--safe-t'); return true;
}
function measureSafe() {
  const p = h('div', { style: { position: 'fixed', bottom: '0', height: '0', paddingBottom: 'var(--safe-b)', visibility: 'hidden' } });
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
/* 0.98 ดึงแผ่นลงได้อีกขั้น เหลือแค่ชื่องาน = เห็นรูปเกือบเต็มจอ (เจ้าของ: "สามารถเลื่อนลงได้ ให้ภาพมันเห็นชัด")
   ยังนับเป็นจุดล่างสุด (snapIdx 0) · tuck แค่บอกว่าแผ่นเตี้ยแบบไหน เหมือน detail */
const TUCK = 98;
let tuck = false;
const lowNow = () => wallOn ? WALL_LOW : focusOn ? (tuck ? TUCK : FLOW + (askOn ? ASK : 0)) : LOW;
const setLowVar = () => {
  const lo = lowNow() + safeB, de = document.documentElement.style;
  de.setProperty('--low', lo + 'px');
  de.setProperty('--rowlow', (focusOn ? FLOW : LOW) + safeB + 'px'); // แถวรูปไม่หดตอนกล่องถามขึ้น
  de.setProperty('--see', vh() - lo + 'px'); de.setProperty('--see0', vh() - FLOW - safeB + 'px'); // ขอบบนของแผ่นตอนนี้ / ตอนแผ่นอยู่ปกติ (วางรูปกับข้อความให้พอดีที่ว่าง)
  de.setProperty('--fcover', Math.max(120, vh() - 64 - (FLOW + safeB) - 50 - 24) + 'px'); // ความสูงหน้าปก (แถวรูปสูงลบขอบบนล่าง 12+12)
};
function fitAsk(on) {
  if (on === askOn) return;
  askOn = on; if (on && tuck) return setSnap(0); setLowVar(); // แผ่นหุบอยู่ = กางให้เห็นคำถาม
  if (isNoteMode() && snapIdx === 0) setVis(rest());
}
function setTuck(on) { tuck = on; document.body.classList.toggle('tucked', on); }
function setFocus(on) {
  if (on === focusOn) return;
  focusOn = on; if (!on) setTuck(false); document.body.classList.toggle('focus-on', on); setLowVar();
  if (isNoteMode() && snapIdx === 0) setVis(rest());
}
const snapPx = () => { const lo = lowNow() + safeB; return [lo, Math.max(Math.round(vh() * .58), lo + 120), vh()]; }; // บนสุด = ชิดขอบจอบน
let snapIdx = 2, vis = 0;
let pages = [], cur = 0;
const hs = { q: '', day: '', cal: false, mon: '' }; // day = วันที่เลือกในปฏิทิน (YYYY-MM-DD) · mon = เดือนที่ปฏิทินเปิดอยู่ (YYYY-MM)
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
export const homeState = () => ({ snapIdx, detail, cur, pages: [...pages], noteMode: document.body.classList.contains('note-mode'), wall: wallOn });

export function initHome() {
  sheet = $('#sheet'); paneHome = $('#pane-home'); paneNote = $('#pane-note'); stage = $('#stage');
  measureVh(); measureSafe(); initSheetDrag(); initStage(); initNoteUi();
  wallEl = h('div', { id: 'wall', 'aria-label': tr`โน้ตทั้งหมด` }); stage.after(wallEl);
  wallEl.after(h('div', { id: 'stage-dim', 'aria-hidden': 'true' }));
  onBack(() => { if (!isNoteMode() || modalOpen()) return false; if (!wallOn && fromWall) { backToWall(true); return true; } if (wallOn) { closeLib(true); return true; } setSnap(2, true); return true; });
  const refitSheet = () => { measureVh(); setLowVar(); if (detail) showDetail(); else setSnap(snapIdx); };
  addEventListener('resize', refitSheet);
  // คีย์บอร์ดปิด / กลับเข้าแอป: iPhone ไม่ส่ง resize ทุกครั้ง หรือส่งก่อนจอคืนขนาดจริง → วัดซ้ำตามหลัง แก้เฉพาะตอนขนาดเปลี่ยนจริง
  const recheck = () => {
    if (!document.activeElement?.matches?.('input, textarea, [contenteditable]') && (scrollY || globalThis.visualViewport?.offsetTop)) scrollTo(0, 0); // คีย์บอร์ดปิดแล้วจอยังค้างเลื่อนขึ้น
    if (measureVh()) refitSheet();
  };
  if (globalThis.ResizeObserver) new ResizeObserver(() => { if (measureVh()) refitSheet(); }).observe(vhProbe); // 0.99.21 จอเปลี่ยนขนาดโดยไม่มี resize (ไอโฟน) = แผ่นสูงเกินจอ ชื่องานมุดใต้แถบเวลา
  const later = () => { recheck(); setTimeout(recheck, 350); setTimeout(recheck, 900); };
  globalThis.visualViewport?.addEventListener('resize', later);
  document.addEventListener('focusout', later);
  addEventListener('pageshow', later);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(); });
  app.openNotes = openNotes;
  app.showFresh = showFresh;
  setSnap(2);
  watchDay();
}
/** 0.53.68 ข้ามเที่ยงคืน (เปิดแอปค้างไว้ / พับจอข้ามคืน) → "วันนี้/พรุ่งนี้/เลยกำหนด" ต้องขยับตาม: วาดหน้าแรก+หน้างานใหม่เมื่อวันเปลี่ยน
 *  เช็กตอนกลับมาที่แอป (visibilitychange/focus) + ตั้งเวลาถึงเที่ยงคืนถัดไป */
let shownDay = null, dayTimer = 0;
function watchDay() {
  shownDay = today();
  const check = () => {
    clearTimeout(dayTimer);
    if (today() !== shownDay) { shownDay = today(); (app.refresh || renderHomeAll)(); }
    const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 5);
    dayTimer = setTimeout(check, Math.min(next - n, 6 * 3600e3)); // ไม่เกิน 6 ชม. ต่อรอบ (เครื่องหลับ timer เลื่อน)
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  addEventListener('focus', check);
  check();
}
/** 0.97 หน้าอื่นบังหน้าหลักอยู่ = รอเครื่องว่างค่อยวาด (เดิมติ๊กงานในคลังต้องรอหน้าหลักที่มองไม่เห็นวาดจนเสร็จก่อน)
 *  homeNow = ต้องใช้หน้าหลักเดี๋ยวนี้ (กำลังกลับ/เปิดโน้ต) → วาดที่ค้างไว้เลย */
let homeDue = false, homeT = 0, touched = 0;
for (const k of ['pointerdown', 'touchmove', 'scroll', 'keydown']) globalThis.addEventListener?.(k, () => { touched = performance.now(); }, { passive: true, capture: true });
/** due = false: เพิ่งเปลี่ยนหน้า ถ้ามีของค้างให้นับรอใหม่ (ไม่ไปแทรกตอนหน้าใหม่กำลังวาด) */
export function homeLater(due = true) {
  homeDue ||= due; if (!homeDue) return;
  clearTimeout(homeT);
  homeT = setTimeout(() => {
    if (performance.now() - touched < 600) return homeLater(); // ยังแตะ/เลื่อนอยู่ = รอให้นิ่งก่อน
    (globalThis.requestIdleCallback || setTimeout)(homeNow);
  }, 700);
}
export function homeNow() { if (homeDue) renderHomeAll(); }
// 0.53.64 คลังโน้ตปิดอยู่ = ไม่วาด (เดิมวาดทุกครั้งที่ข้อมูลเปลี่ยน + โหลดรูปทั้งคลังทิ้งไว้) · เปิดเมื่อไหร่ setWall วาดใหม่เอง
export function renderHomeAll() { homeDue = false; renderHome(); renderStage(); if (wallOn) renderWall(); }

/* ---------------- แผ่นล่าง ---------------- */
const isNoteMode = () => document.body.classList.contains('note-mode');
/* ความลึกตอนดึงแผ่น (0.9.2): โน้ตด้านหลังย่อ + มืดตอนแผ่นเต็มจอ → ค่อย ๆ ขยาย/สว่างตามนิ้วจนเต็มเมื่อดึงลงสุด
   ที่จับเปลี่ยนเป็น "ปล่อยเพื่อดูโน้ต" เมื่อเลยจุดเข้าโหมดโน้ต · เข้าระดับแล้วสั่นเบา ๆ (Android) · ดันขึ้นเกินจอ = ยืดแล้วเด้งกลับ */
// ลื่นตอนลาก (0.15.2): แผ่นสูงเต็มจอตลอด แล้วเลื่อนด้วย transform (ไม่เปลี่ยน height = ไม่จัดหน้าใหม่ทุกเฟรม)
//   ค่าที่เปลี่ยนทุกเฟรมเขียนลงชิ้นที่ใช้เท่านั้น ไม่เขียน CSS variable ที่ <html> (จะคำนวณสไตล์ใหม่ทั้งหน้า)
let hintEl = null, lastSnap = 2, stageDim = null, noteUi = null, sheetH = 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const setOnce = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
/* 0.56 แผ่นครึ่งจอ = การ์ดของงานในรูปด้านบน (เจ้าของ: "ครึ่งนี้อยากให้เป็นหน้าโน้ต")
   0.57.33 ครึ่งจอที่มีงาน = ยังอยู่ในหน้าโน้ต (เดิมนับว่าออกแล้ว เมนูซ้ายของไอแพดโผล่มาทับแผ่น) · มีระดับ "รายละเอียดเต็มจอ" เพิ่ม
     ลากที่ป้าย "ปัดขึ้น · หน้าหลัก" = ไปหน้าหลัก · ลากที่แผ่นรายละเอียดงาน = ขึ้นเต็มจอ ไม่ออกจากงานนี้ (เจ้าของสั่งแยกสองที่นี้)
   detail = แผ่นรายละเอียดเต็มจออยู่ · hold = กำลังลากแผ่นรายละเอียด/เต็มจออยู่ → สูงแค่ไหนก็ยังเป็นหน้าโน้ต */
let detail = false, hold = false;
const hasMidNote = () => !wallOn && !!task(pages[cur]);
const rest = () => detail && !wallOn ? vh() : snapPx()[0];
/* 0.56.1 ลื่นตอนลาก (เจ้าของ: "ติด ๆ ขัด ๆ"): หน้าจดงาน ↔ การ์ดงาน ค่อย ๆ จางสลับตามนิ้วระหว่างครึ่งจอกับเต็มจอ
   (0.56.0 สลับทันทีที่กึ่งกลาง + ความลึกของรูปกระโดด) · โหมดโน้ต/ไม่มีงาน = ปล่อยให้ CSS คุมเหมือนเดิม */
let paneMixOn = false;
function paneMix(v) {
  if (hold || !hasMidNote() || v <= snapPx()[1]) {
    if (paneMixOn) { paneMixOn = false; paneHome.style.removeProperty('opacity'); paneNote.style.removeProperty('opacity'); }
    return;
  }
  const [, mid, hi] = snapPx(), q = Math.max(0, Math.min(1, (v - mid) / Math.max(1, hi - mid)));
  const c = x => Math.max(0, Math.min(1, x)), qh = c((q - .5) / .2), qn = c((.5 - q) / .2); // อันหนึ่งจางออกหมดก่อนอีกอันขึ้น ไม่ซ้อนตัวหนังสือกัน
  paneMixOn = true;
  setOnce(paneHome, 'opacity', qh.toFixed(3)); setOnce(paneNote, 'opacity', qn.toFixed(3));
}
function pullDepth(v) {
  const [lo, mid, hi] = snapPx(), p = Math.max(0, Math.min(1, (hi - v) / Math.max(1, hi - (hasMidNote() ? mid : lo)))); // มีงาน: ครึ่งจอลงไป = รูปด้านบนสว่างเต็ม ไม่ย่อ (ต่อเนื่อง ไม่กระโดด)
  stageDim ||= $('#stage-dim');
  if (stageDim) setOnce(stageDim, 'opacity', ((1 - p) * .32).toFixed(3));
  const sc = p > .995 || reduceMotion.matches ? 'none' : `scale(${(.9 + .1 * p).toFixed(4)})`;
  setOnce(stage, 'transform', sc); if (wallEl) setOnce(wallEl, 'transform', sc);
  hintEl ||= $('.grab .hint');
  // 0.71 ไม่มีป้ายสอนวิธีใช้ค้างจอ (ขีดจับบอกอยู่แล้ว) · ขึ้นคำเดียวตอนกำลังลากลงพอจะปล่อย
  const hint = !isNoteMode() && sheet.classList.contains('dragging') && v < snapPx()[1] - 12 ? tr`ปล่อยเพื่อดูโน้ต` : '';
  if (hintEl && hintEl.textContent !== hint) { hintEl.textContent = hint; hintEl.classList.toggle('up', hint.startsWith(tr`ดึงขึ้น`)); } // 0.56.1 ลูกศรชี้ขึ้นเฉพาะคำใบ้ ดึงขึ้น
}
function setVis(v) {
  vis = v;
  if (sheetH !== vh()) { sheetH = vh(); sheet.style.height = sheetH + 'px'; }
  setOnce(sheet, 'transform', `translate3d(0,${(sheetH - v).toFixed(1)}px,0)`);
  noteUi ||= $('#note-ui');
  if (isNoteMode() || v < snapPx()[1]) setOnce(noteUi, '--sheet-vis', Math.round(v) + 'px'); // ปุ่มลอยตามขอบแผ่น (เห็นเฉพาะตอนดูโน้ต)
  const full = v >= snapPx()[2] - 2;
  if (full !== sheet.classList.contains('full')) sheet.classList.toggle('full', full);
  const snap = ['low', 'mid', 'top'][snapIdx];
  if (sheet.dataset.snap !== snap) sheet.dataset.snap = snap;
  const [lo, mid, hi] = snapPx(), nm = hold || v < (hasMidNote() ? mid + hi : lo + mid) / 2;
  if (nm !== isNoteMode()) {
    document.body.classList.toggle('note-mode', nm);
    app.updateNav?.();
    if (nm) { syncNote(); if (!history.state?.note) pushBack({ note: 1 }); } // 0.22.5: เปิดกลับมา = ค้างที่งาน/โน้ตเดิม (ไม่รีเซ็ตไปงานแรก)
    else { fromWall = false; setWall(false); if (extra) { extra = null; renderStage(); } } // ออกจากโหมดโน้ต = เอางานที่เปิดชั่วคราวออก + ปิดคลัง
  }
  paneMix(v);
  pullDepth(v);
}
export function setSnap(i, fromBack = false, felt = false, down = false) { // down = ลงสุดเหลือแค่ชื่องาน
  snapIdx = Math.max(0, Math.min(2, i));
  down = down && snapIdx === 0 && focusOn && !wallOn;
  if (down !== tuck) { setTuck(down); setLowVar(); }
  const at = down ? -1 : snapIdx;
  if (felt && at !== lastSnap) navigator.vibrate?.(8);
  lastSnap = at;
  hold = detail = false; sheet.classList.remove('detail');
  over(0); paneFit(snapIdx === 1 && hasMidNote() ? snapPx()[1] : 0);
  setVis(snapPx()[snapIdx]);
  if (snapIdx < 2) paneHome.scrollTop = 0;
  if (!isNoteMode() && !fromBack) { // 0.42 ออกจากโหมดโน้ตตอนอยู่ในคลัง/โน้ตจากคลัง → ถอยประวัติที่ใส่ไว้ทั้งหมด
    const st = history.state || {};
    dropBackN(st.pin ? 3 : st.lib ? 2 : st.note ? 1 : 0);
  }
  syncReach();
}
/** 0.96 ชั้นที่ถูกบังอยู่ = Tab ไปไม่ถึง โปรแกรมอ่านจอไม่อ่าน (เดิมหน้าคลังต้องกด Tab 28 ครั้งกว่าจะถึงปุ่มแรกที่มองเห็น)
 *  เรียกตอนหยุดนิ่งแล้วเท่านั้น (เปลี่ยนหน้า · แผ่นเข้าจุด · เปิด/ปิดคลังโน้ต) ไม่เรียกระหว่างลาก = นิ้วไม่หลุด */
export function syncReach() {
  if (!sheet) return;
  document.body.classList.toggle('pg-on', !$('#page').hidden); // 0.97 แทน body:has(#page:not([hidden])) … * ที่ทำให้ทั้งแอปโดนคำนวณใหม่ทุกครั้งที่อะไรขยับ
  const page = !$('#page').hidden, note = isNoteMode(), set = (el, off) => { if (el && el.inert !== off) el.inert = off; };
  set(sheet, page); set(paneHome, note); set(paneNote, !note);
  barTone(detail && !page);
  set(stage, page || wallOn || detail || snapIdx === 2); set(noteUi, page || !note || detail); set(wallEl, page || !wallOn);
}
/** 0.99.21 หน้ารายละเอียดไล่สีตามรูปของงาน → แถบเวลาของเครื่องสีเดียวกับขอบบนของหน้า · ออกแล้วคืนสีเดิม (สัดส่วนสีต้องตรงกับ --d-top ใน app.css / dark-black.css) */
let toned = false;
function barTone(on) {
  if ((!on && !toned) || document.getElementById('topbar-tone') || document.documentElement.classList.contains('full')) return; // 0.99.42 ไอโฟน: สีแถบคงที่ (ui/topbar.js) · 0.99.45 เต็มจอก็ไม่เปลี่ยน
  toned = on;
  if (!on) return void globalThis.sabaiiTheme?.apply();
  const c = sheet.style.getPropertyValue('--fsc'), dark = document.documentElement.dataset.theme === 'dark', bar = document.querySelector('meta[name="theme-color"]');
  const v = bar && (dark ? mixTone(c, [13, 16, 21], .34) : mixTone(c, [255, 255, 255], .12)); if (v) bar.content = v;
}
/** 0.99.21 เลื่อนพ้นชื่องาน → แถบย่อค้างบนสุด (ชื่อ + ปุ่ม) */
function miniBar() {
  const p = paneNote.querySelector('.fpane'), hd = p?.querySelector('.fhead');
  sheet.classList.toggle('mini', !!hd && detail && p.scrollTop > hd.offsetTop + hd.offsetHeight - 30); // 30 = ขอบล่างของแถบย่อ (64) − ที่ของที่จับ (34)
}
/** 0.57.33 แผ่นรายละเอียดงานขึ้นเต็มจอ: ชื่อ · วันส่ง · เริ่มทำ · โน้ตทั้งหมด (ยังอยู่ในหน้าโน้ตของงานนี้) */
function showDetail(felt = false) {
  if (!isNoteMode() || !hasMidNote()) return;
  hold = detail = true; snapIdx = 0; lastSnap = 3; sheet.classList.add('detail');
  over(0); paneFit(vh()); setVis(vh()); syncReach();
  if (felt) navigator.vibrate?.(8);
}
let peekSwiped = false, fitT = 0; // peekSwiped: เพิ่งปัดที่ป้าย "ปัดขึ้น · หน้าหลัก" → ไม่นับเป็นแตะ
/** กล่องรายละเอียดสูงตามแผ่นที่โผล่ → โน้ตยาวเห็นจนสุด · 0 = กลับสูงเท่าตอนแผ่นต่ำ (รอแผ่นไหลลงเสร็จก่อน กระดาษไม่หดวูบ) */
function paneFit(px) {
  if (!paneNote) return; clearTimeout(fitT);
  if (px > 0) { paneNote.classList.add('fit'); setOnce(paneNote, '--pane-vis', Math.round(px) + 'px'); return; }
  const p = paneNote.querySelector('.fpane'); if (p) p.scrollTop = 0;
  sheet.classList.remove('mini');
  fitT = setTimeout(() => paneNote.classList.remove('fit'), 360);
}
/** เริ่มลากแผ่นรายละเอียดงาน (หน้าโน้ต) */
function grabDetail() { hold = isNoteMode() && hasMidNote(); if (hold) paneFit(vh()); }
/** ปล่อยนิ้ว → ไปจุดที่ใกล้ที่สุด โดยนับแรงปัดด้วย (ปัดเร็วข้ามจุดได้) */
function settle(hist, from = vis) {
  sheet.classList.remove('dragging');
  const [t0, y0] = hist[0], [t1, y1] = hist[hist.length - 1];
  const v = (y1 - y0) / Math.max(1, t1 - t0); // พิกเซล/มิลลิวินาที (+ = ลง)
  const target = vis - v * 180, s = snapPx(), under = canTuck() && from < s[1] - 20; // under = เริ่มจากแผ่นต่ำ → ลงต่อได้อีกขั้น
  // ปัดขึ้นจากแผ่นต่ำ = ข้ามครึ่งจอ ขึ้นสุดเลย (0.56.2 เจ้าของ: "ปัดขึ้นยาก") · สุดของแผ่นรายละเอียด = เต็มจอ (0.57.33) · ของหน้าหลัก = หน้าหลัก
  const skipMid = from < s[1] - 20 && target > from && hasMidNote();
  const stops = [...(under ? [[TUCK + safeB, 'down'], [FLOW + safeB, 0]] : [[s[0], 0]]), ...(skipMid ? [] : [[s[1], 1]]), [s[2], hold ? 'detail' : 2]];
  let best = stops[0]; stops.forEach(st => { if (Math.abs(st[0] - target) < Math.abs(best[0] - target)) best = st; });
  // 0.56.2 ปัดตั้งใจ (นับแรงปัดแล้วเกิน 60px) แต่จุดใกล้สุดยังเป็นจุดเดิม = ไปจุดถัดไปตามทิศนิ้ว (เดิมปัดสั้น ๆ แล้วเด้งกลับที่เดิม)
  const home = stops.reduce((a, st) => Math.abs(st[0] - from) < Math.abs(a[0] - from) ? st : a);
  if (skipMid && target > vh() * (tuck ? .72 : .5)) best = stops.at(-1); // 0.56.3 ปล่อยเลยกลางจอ = ขึ้นสุดเสมอ
  if (best === home && Math.abs(target - from) > 60) best = (target > from ? stops.find(st => st[0] > from + 2) : [...stops].reverse().find(st => st[0] < from - 2)) || best;
  if (best[1] === 'detail') return showDetail(true);
  if (best[1] === 'down') return setSnap(0, false, true, true);
  setSnap(best[1], false, true);
}
/** ดันแผ่นขึ้นเกินขอบจอ: ของในแผ่นยืดตามนิ้วแบบหนืด (ไม่เกิน 44px) แล้วเด้งกลับตอนปล่อย */
function over(px) { setOnce(sheet, '--over', Math.min(44, Math.max(0, px * .3)).toFixed(1) + 'px'); }
const canTuck = () => focusOn && !wallOn && isNoteMode() && hasMidNote();
const clampVis = v => { over(v - vh()); return Math.max(canTuck() ? TUCK + safeB - 14 : LOW * .7, Math.min(vh(), v)); };
/** เนื้อหาที่เลื่อนได้ตอนแผ่นครึ่งจอ/เต็มจอ (0.99.21 เลื่อนทั้งหน้า ไม่ใช่เฉพาะใต้ปุ่ม) — ไม่มี = null · any = นิ้ว: สั้นกว่าจอก็นับ (ดึงลงปิดได้เหมือนกัน) */
const paperScroll = (t, any) => { const p = paneNote.classList.contains('fit') && t.closest?.('.fpane'); return p && (any || p.scrollHeight > p.clientHeight + 2) ? p : null; };
function initSheetDrag() {
  // ลากได้ทั้งแผ่น (รวมบนปุ่ม) — แผ่นตามนิ้วทันที ไม่ต้องกด · แตะเฉย ๆ ไม่ขยับ
  let drag = null, suppress = false;
  // นิ้ว/เมาส์ส่ง move ได้หลายครั้งต่อเฟรม → ขยับแผ่นแค่เฟรมละครั้ง
  let raf = 0, want = 0;
  const follow = v => { want = v; raf ||= requestAnimationFrame(() => { raf = 0; setVis(clampVis(want)); }); };
  sheet.addEventListener('pointerdown', e => {
    if (e.button) return;
    const inBody = !!e.target.closest('.pane-home');
    if (e.pointerType === 'touch' && paperScroll(e.target, true)) return; // 0.53.42 โน้ตยาวที่จุด fit: นิ้วเลื่อนโน้ตก่อน (ดูตัวรับ touch ด้านล่าง)
    if (e.pointerType === 'touch' && inBody && sheet.classList.contains('full')) return; // ตอนเต็มจอ นิ้วในรายการ = เลื่อนรายการ (ดูตัวรับ touch ด้านล่าง)
    // 0.57.35 ขีดจับบนขอบแผ่น (28px บน) ตอนแผ่นต่ำ = ส่วนหนึ่งของแถบ "ปัดขึ้น · หน้าหลัก" · ต่ำกว่านั้น = รายละเอียดเต็มจอ
    const home = isNoteMode() && !detail && !tuck && snapIdx === 0 && e.clientY - sheet.getBoundingClientRect().top < 28;
    drag = { y: e.clientY, vis, inBody, moved: false, hist: [[e.timeStamp, e.clientY]], id: e.pointerId, home };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (rowSwiping() && !drag.moved) { drag = null; return; } // 0.57.14 นิ้วกำลังปัดแถวงานไปข้าง ๆ = แผ่นอยู่นิ่ง
    const dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dy) < 6) return;
      if (sheet.classList.contains('full') && drag.inBody && (dy < 0 || paneHome.scrollTop > 0)) { drag = null; return; } // ให้เลื่อนรายการแทน
      drag.moved = true; sheet.classList.add('dragging'); // นับจากจุดที่นิ้วแตะ แผ่นจะติดนิ้วพอดี
      if (drag.home) { hold = false; paneFit(vh()); } else grabDetail();
      getSelection?.()?.removeAllRanges(); // 0.57.33 ลากด้วยเมาส์แล้วตัวหนังสือไม่โดนคลุม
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
    if (d.home) { // ปัดขึ้นเกิน 24px = กลับหน้าหลัก ไม่หยุดที่จุดข้อมูลงาน · 0.98 ลากลง = แผ่นหุบ ดูรูป
      peekSwiped = true; setTimeout(() => { peekSwiped = false; }, 0);
      const up = d.y - d.hist[d.hist.length - 1][1]; return setSnap(up > 24 ? 2 : 0, false, true, up < -24 && canTuck());
    }
    settle(d.hist, d.vis);
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  // 0.53.46 ป้าย "ปัดขึ้น · หน้าหลัก": ลากจากป้ายแล้วแผ่นตามนิ้ว ปล่อยแล้วขึ้นหน้าหลักเลย
  // 0.57.35 ทั้งแถบระหว่างรูปกับแผ่น เต็มความกว้างจอ ปัดได้เหมือนป้าย (เจ้าของวงทั้งแถบ) · แตะเฉย ๆ ได้ที่ป้ายเท่านั้น กันกลับหน้าหลักโดยไม่ตั้งใจ
  const zone = h('div.home-zone', { 'aria-hidden': 'true' }); $('#note-peek').before(zone);
  for (const el of [zone, $('#note-peek')]) el.addEventListener('pointerdown', e => {
    if (e.button || !isNoteMode()) return;
    drag = { y: e.clientY, vis, inBody: false, moved: false, hist: [[e.timeStamp, e.clientY]], id: e.pointerId, home: !tuck };
  });
  // 0.98 แถบนี้ทับขอบล่างของรูป → แตะเฉย ๆ ส่งต่อให้ของที่อยู่ข้างใต้ (ปุ่มขยายรูป/ตัวรูป)
  zone.addEventListener('click', e => { if (peekSwiped) return; const x = document.elementsFromPoint(e.clientX, e.clientY).find(x => x !== zone && x.closest('#stage')); (x?.closest('button') || x)?.click?.(); }); // ไอคอนในปุ่มเป็น svg กดแทนไม่ได้ → กดที่ปุ่ม
  // 0.53.63 ล้อเมาส์ (คอม/ไอแพดต่อเมาส์) — เดิมปัดได้แค่ด้วยนิ้ว/ลากเมาส์ ล้อเลยไปเลื่อนโน้ตข้างหลังแทน
  //  ① ป้าย "ปัดขึ้น · หน้าหลัก": เลื่อนลง = กลับหน้าหลัก  ② แผ่นล่าง: เลื่อนลง = รายละเอียดเต็มจอ · เลื่อนขึ้น = กลับลงที่เดิม
  //  ล้อ/ทัชแพดส่งหลายครั้งต่อการปัดเดียว → ล็อก 600ms ไม่ให้ข้ามขั้น
  let wheelLock = 0;
  const wheelGo = e => { e.preventDefault(); e.stopPropagation(); if (performance.now() < wheelLock) return false; wheelLock = performance.now() + 600; return true; };
  for (const el of [zone, $('#note-peek')]) el.addEventListener('wheel', e => {
    if (!isNoteMode() || e.deltaY <= 0 || Math.abs(e.deltaX) > e.deltaY) return;
    if (wheelGo(e)) setSnap(tuck ? 0 : 2, false, true);
  }, { passive: false });
  sheet.addEventListener('wheel', e => {
    if (!isNoteMode() || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const pap = paperScroll(e.target); if (pap && !(e.deltaY < 0 && pap.scrollTop <= 0)) return; // โน้ตยาว: ล้อเลื่อนอ่านโน้ตก่อน
    if (e.deltaY > 0) {
      if (tuck) { if (wheelGo(e)) setSnap(0); } else if (!detail && hasMidNote() && wheelGo(e)) showDetail(true);
    } else if ((detail || snapIdx === 1) && wheelGo(e)) setSnap(0);
    else if (!tuck && canTuck() && wheelGo(e)) setSnap(0, false, false, true);
  }, { passive: false });
  sheet.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); } }, true);
  // 0.98 แตะที่จับ = หุบ/กาง (ทางเลือกแทนการลาก) · แผ่นหุบอยู่ แตะชื่องาน = กางกลับ
  const tapGrab = () => { if (isNoteMode() && hasMidNote()) setSnap(0, false, true, !tuck && !detail && snapIdx === 0); };
  sheet.addEventListener('click', e => { if (e.target.closest('.grab') || (tuck && !e.target.closest('button'))) tapGrab(); });
  $('.grab').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setSnap(detail ? 0 : snapIdx - 1, false, false, !detail && snapIdx === 0 && canTuck()); } // ไม่ให้ลูกศรไปถึงตัวเปลี่ยนงาน (กางแผ่นแล้วงานสลับ)
    if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); if (tuck) setSnap(0); else if (isNoteMode() && hasMidNote()) showDetail(); else setSnap(snapIdx + 1); }
    if ((e.key === 'Enter' || e.key === ' ') && isNoteMode()) { e.preventDefault(); tapGrab(); }
  });

  // 0.57.15 วันที่กับรูปโปรไฟล์ขึ้นไปอยู่แถวเดียวกับป้าย "ดึงลง" → พอเลื่อนรายการ ป้ายหลบไป ไม่ทับเนื้อหา
  paneHome.addEventListener('scroll', () => sheet.classList.toggle('scrolled', paneHome.scrollTop > 6), { passive: true });
  // แผ่นเต็มจอ + รายการเลื่อนอยู่บนสุด + นิ้วดึงลง → แผ่นลงตามนิ้ว (เหมือน Bolt) · นอกนั้นเลื่อนรายการตามปกติ
  let tp = null;
  paneHome.addEventListener('touchstart', e => {
    tp = sheet.classList.contains('full') && e.touches.length === 1 ? { y0: e.touches[0].clientY, active: false, hist: [] } : null;
  }, { passive: true });
  paneHome.addEventListener('touchmove', e => {
    if (!tp) return;
    if (rowSwiping() && !tp.active) { tp = null; return; }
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
  const tend = () => { cancelAnimationFrame(raf); raf = 0; const d = tp; tp = null; if (d?.active && d.hist.length) settle(d.hist, d.vis); else sheet.classList.remove('dragging'); };
  paneHome.addEventListener('touchend', tend); paneHome.addEventListener('touchcancel', tend);

  // 0.53.42 โน้ตยาว: เลื่อนโน้ตจนสุดก่อน · อยู่บนสุดแล้วดึงลง = แผ่นลง · สุดแล้วปัดขึ้นอีก = เต็มจอ
  let np = null;
  paneNote.addEventListener('touchstart', e => {
    const p = e.touches.length === 1 && paperScroll(e.target, true);
    np = p ? { p, y0: e.touches[0].clientY, active: false, hist: [] } : null;
  }, { passive: true });
  paneNote.addEventListener('touchmove', e => {
    if (!np) return;
    const y = e.touches[0].clientY, dy = y - np.y0, p = np.p;
    if (!np.active) {
      if (Math.abs(dy) < 6) return;
      const atEnd = p.scrollTop + p.clientHeight >= p.scrollHeight - 2;
      if (dy < 0 ? !atEnd : p.scrollTop > 0) { np = null; return; } // ยังเลื่อนโน้ตได้ → ให้เลื่อนโน้ต
      np.active = true; np.vis = vis; sheet.classList.add('dragging'); grabDetail();
    }
    e.preventDefault();
    np.hist.push([e.timeStamp, y]); if (np.hist.length > 5) np.hist.shift();
    follow(np.vis - (y - np.y0));
  }, { passive: false });
  const nend = () => { cancelAnimationFrame(raf); raf = 0; const d = np; np = null; if (d?.active && d.hist.length) settle(d.hist, d.vis); else if (d) sheet.classList.remove('dragging'); };
  paneNote.addEventListener('touchend', nend); paneNote.addEventListener('touchcancel', nend);
}

/* ---------------- ชั้นหลัง: โน้ตหน้างาน ---------------- */
/* สีพื้นโหมดลงมือทำตามรูปโน้ต (แบบหน้าปกเพลง): ย่อรูปเหลือ 32×32 แล้วหาสีเด่น · จำไว้ต่อรูป · ไม่มีรูป/ดึงไม่ได้ = สีวิชา */
const tones = new Map(), toneReady = new Map();
function photoTone(a) {
  if (!tones.has(a.id)) tones.set(a.id, new Promise(res => {
    const im = new Image();
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; res(toneOf(d) || paperTone(d)); } catch { res(null); } };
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
// 0.64 ชิ้นเดียว = ไม่ต้องวัด (วัดกลางคัน = เบราว์เซอร์ต้องคำนวณหน้าใหม่ทั้งหน้า)
const rowAt = row => { const n = row.children.length; if (n < 2) return 0; const m = row.scrollWidth - row.clientWidth; return m > 0 ? Math.round(row.scrollLeft / m * (n - 1)) : 0; };
// 0.63 ปุ่มบนแบบแก้วเข้มอ่านง่ายบนรูป · บนโน้ตข้อความ/หน้าว่างสีอ่อน ใช้ปุ่มขาวแทน
function liteTop() {
  const row = stage.children[cur]?.querySelector('.nrow'), it = row?.children[rowAt(row)];
  const ink = !!it && it.classList.contains('photo') && it.classList.contains('light'); // 0.99.37 รูปพื้นขาว = ปุ่มบนสีเข้ม
  document.body.classList.toggle('nv-lite', !!it && (ink || !it.classList.contains('photo'))); document.body.classList.toggle('nv-ink', ink);
}
// 0.63 โน้ตข้อความเต็มจอ: ขนาดตัวอักษรตามความยาวข้อความ (สั้น = ตัวโต · ยาว = เล็กลงจนพอดีจอ) ไม่เหลือที่ว่างโล่ง
// 0.99.86 จำขนาดที่หาได้ไว้ (ข้อความ + กล่องเดิม = ขนาดเดิม) · การหาแต่ละครั้งบังคับคำนวณหน้าราว 8 รอบต่อโน้ต และหน้านี้วาดใหม่ทุกครั้งที่ข้อมูลเปลี่ยน
const fits = new Map();
function fitNotes(root = stage) {
  if (!root) return;
  const on = document.body.classList.contains('nv-a') && document.body.classList.contains('nt-clean');
  for (const el of root.querySelectorAll('.nitem.sticky .ntxt')) {
    if (!on) { el.style.fontSize = ''; continue; }
    if (!el.clientHeight) continue;
    const key = [el.clientWidth, el.clientHeight, el.closest('.nitem').className, el.className.replace(/ ?\bclip\b/, ''), el.innerHTML].join('|'), hit = fits.get(key);
    if (hit) { el.style.fontSize = hit.px; el.classList.toggle('clip', hit.clip); continue; }
    const ck = el.closest('.sz-s') && el.querySelector('.nck');
    let lo = 17, hi = ck ? 40 : 58;
    while (hi - lo > .5) { const m = (lo + hi) / 2; el.style.fontSize = m + 'px'; if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) lo = m; else hi = m; }
    el.style.fontSize = Math.floor(lo) + 'px'; const clip = el.scrollHeight > el.clientHeight + 1; el.classList.toggle('clip', clip); if (fits.size > 80) fits.clear(); fits.set(key, { px: el.style.fontSize, clip }); // ยาวจนเล็กสุดแล้วยังไม่พอ = แผ่นหุบแล้วเห็นต่อ
  }
}
/* 0.98 รูปที่กำลังดูกว้างเต็มจอแล้ว ภาพย่อ 640px จะเบลอ → หยุดนิ่งแล้วค่อยเปลี่ยนเป็นรูปเต็ม (ถอดรหัสเสร็จก่อนสลับ ไม่กะพริบ)
   เปลี่ยนเฉพาะใบที่เห็นอยู่ ใบอื่นยังใช้ภาพย่อ = ไม่กินหน่วยความจำ */
let sharpT = 0;
function sharpenSoon() { clearTimeout(sharpT); sharpT = setTimeout(sharpen, 450); }
async function sharpen() {
  if (!isNoteMode() || !focusOn || document.hidden) return;
  if (performance.now() - touched < 300) return sharpenSoon();
  const row = stage.children[cur]?.querySelector('.nrow'), img = row?.children[rowAt(row)]?.querySelector('.nph img[data-full]');
  if (!img) return;
  const big = new Image(); big.src = img.dataset.full; big.alt = img.alt; big.dataset.key = img.dataset.key; delete img.dataset.full;
  try { await big.decode(); if (img.isConnected) img.replaceWith(big); } catch {}
}
let fitRaf = 0;
const refit = () => { fitRaf ||= requestAnimationFrame(() => {
  fitRaf = 0;
  if (document.fonts?.status === 'loading' && document.getElementById('boot')) return void setTimeout(refit, 400); // หน้าเปิดยังบังอยู่ ฟอนต์ยังไม่มา = วัดไปก็ต้องวัดใหม่
  fitNotes();
}); };
addEventListener('resize', refit);
const fontsIn = () => { fits.clear(); refit(); }; // ฟอนต์เปลี่ยน = ขนาดที่จำไว้ใช้ไม่ได้
document.fonts?.ready.then(fontsIn); document.fonts?.addEventListener?.('loadingdone', fontsIn);
function renderStage() {
  const keep = freshJump && freshTask() ? fresh : isNoteMode() && pages.length ? pages[cur] : lastId(), prevPages = pages; freshJump = false; // นอกโหมดโน้ต = งานที่ดูล่าสุดในโหมดโน้ต (ไม่มี = งานอันดับ 1)
  const rowX = new Map([...stage.querySelectorAll('.npage[data-id]')].map(pg => [pg.dataset.id, (r => r?.children.length > 1 ? r.scrollLeft : 0)(pg.querySelector('.nrow'))])); // ชิ้นเดียวเลื่อนไม่ได้ ไม่ต้องอ่าน (อ่าน = บังคับคำนวณหน้า) · โน้ตที่เลื่อนไว้ในแต่ละงาน
  pages = topWithFresh(ranked()).map(t => t.id);
  // งานนอกอันดับ (หรือเพิ่งทำเสร็จ) อยู่ตำแหน่งเดิมในชั้นโน้ต — ไม่กระโดดไปท้าย
  if (extra && task(extra) && !pages.includes(extra)) { const at = prevPages.indexOf(extra); at >= 0 ? pages.splice(at, 0, extra) : pages.push(extra); } else if (!task(extra)) extra = null;
  const had = new Map([...stage.querySelectorAll('.nph img[data-key]')].map(x => [x.dataset.key, x])); // 0.98.2 รูปเดิมยังอยู่ = ใช้ชิ้นเดิมต่อ (เดิมตั้งเตือน/เริ่มทำแล้วรูปกลับไปเบลอครู่หนึ่ง)
  stage.replaceChildren(...pages.map((id, pageIndex) => {
    const t = task(id), s = subj(t.subject_id), notes = notesOf(id);
    const row = h('div.nrow', notes.length ? notes.map((a, i) => noteEl(a, i, notes, pageIndex === 0 && i === 0)) : h('div.nitem.empty.nblank', noteCard(t, addNote)));
    const img = notes.find(a => a.kind === 'image' && a.blob);
    const sec = h('section.npage' + (notes.length ? '' : '.has-card'), { 'data-id': id, style: { '--tint': tintOf(s), '--sc': s.color || '#69778F', ...(img ? { '--ph': `url("${urlOf(img, true)}")` } : {}) } },
      h('div.wash'), h('div.wm', { 'aria-hidden': 'true' }, s.id ? shortOf(s) : ''), row,
      notes.length > 1 ? h('div.nsegs', { 'aria-hidden': 'true' }, notes.map((_, i) => h('i', i ? {} : { class: 'on' }))) : '',
      t.status === 'done' ? h('div.nstamp', { 'aria-hidden': 'true' }, h('b', tr`เสร็จแล้ว`), h('small', stampDate(t.completed_at))) : '');
    for (const x of row.querySelectorAll('.nph img[data-key]')) { const o = had.get(x.dataset.key); if (o?.naturalWidth) { had.delete(x.dataset.key); x.replaceWith(o); fitPhoto(o); } }
    if (notes.length > 1) { // 0.63 แถบบอกโน้ตชิ้นไหน (แบบสตอรี่) ตามที่ปัดอยู่ · ปุ่มบนสว่างเมื่อชิ้นนั้นไม่ใช่รูป
      const segs = sec.querySelector('.nsegs').children;
      row.addEventListener('scroll', () => { const k = rowAt(row); for (let i = 0; i < segs.length; i++) segs[i].classList.toggle('on', i === k); if (pages[cur] === id) { liteTop(); sharpenSoon(); } }, { passive: true });
    }
    if (img) photoTone(img).then(c => { if (!c) return; sec.style.setProperty('--pc', c); if (pages[cur] === id) { sheet.style.setProperty('--fsc', c); barTone(detail && $('#page').hidden); } });
    return sec;
  }));
  pruneCards(pages);
  if (!pages.length) stage.append(h('section.npage', h('div.nrow', h('div.nitem.empty', h('div.nempty', h('span.nemp-ic', { 'aria-hidden': 'true', html: ic('camera') }),
    h('b', tr`ยังไม่มีงานค้าง`),
    h('div.nemp-btns', h('button.nemp-1', { onclick: () => addTask('camera'), html: ic('camera') + tr`ถ่ายรูป` }), h('button.nemp-2', { onclick: () => addTask('text'), html: ic('text') + tr`พิมพ์งาน` })))))));
  for (const pg of stage.querySelectorAll('.npage[data-id]')) { const x = rowX.get(pg.dataset.id); if (x) pg.querySelector('.nrow')?.scrollTo({ left: x, behavior: 'instant' }); }
  goPage(Math.max(0, pages.indexOf(keep)), false);
}
let landT = 0, flying = 0, arrived = 0; // flying = แอปกำลังพาเลื่อนไปหน้าที่เลือก (ถึงเวลานี้) · ผู้ใช้แตะ/ปัดเอง = 0 // arrived = เวลาที่เพิ่งมาถึงหน้าปัจจุบัน (กันวนกลับงานแรกเองจากแรงเลื่อนที่ยังค้าง)
export function goPage(i, smooth = true) {
  cur = Math.max(0, Math.min(pages.length - 1, i)); arrived = performance.now(); flying = smooth ? arrived + 950 : 0;
  const jump = () => stage.scrollTo({ top: cur * innerHeight, behavior: smooth ? 'smooth' : 'instant' });
  if (document.documentElement.classList.contains('booting')) requestAnimationFrame(jump); else jump(); // 0.99.86 กำลังเปิดแอป = เลื่อนพร้อมเฟรมแรก ไม่บังคับคำนวณหน้ากลางคัน
  // เลื่อนแบบนุ่มบางทีหยุดก่อนถึงหน้า (scroll-snap/เครื่องช้า) → เช็กอีกครั้งแล้วพาไปให้ถึง
  clearTimeout(landT);
  if (smooth) landT = setTimeout(() => { const want = cur * innerHeight; if (isNoteMode() && Math.abs(stage.scrollTop - want) > 1) stage.scrollTo({ top: want, behavior: 'instant' }); }, 900); // ให้ตรงหน้าพอดี (เคยค้างเหลื่อม 2px)
  refit();
  syncNote();
  if (sheet) { if (snapIdx === 1) setVis(vis); paneMix(vis); pullDepth(vis); } // 0.56 งานหมด/มีงานแรก ตอนแผ่นอยู่ครึ่งจอ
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
  stage.addEventListener('load', () => setTimeout(liteTop), true); // 0.99.37 รูปเพิ่งโหลดเสร็จ = รู้แล้วว่าขอบบนสว่างไหม
  stage.addEventListener('scroll', depth, { capture: true, passive: true }); // capture = ได้ทั้งเลื่อนขึ้นลงของชั้นและปัดซ้ายขวาในแถว
  addEventListener('resize', depth);
  let t;
  // จดว่าอยู่หน้าไหนเมื่อเลื่อนหยุดตรงหน้าแล้วเท่านั้น (ถ้าเครื่องยุ่ง ตัวจับเวลาอาจมาก่อนเลื่อนเสร็จ — ยังไม่ตรงหน้าให้รอต่อ)
  const settle = () => { const r = stage.scrollTop / innerHeight, i = Math.round(r); if (Math.abs(r - i) > .02 || (i !== cur && performance.now() < flying)) { t = setTimeout(settle, 60); return; } /* 0.98 เครื่องหน่วงตอนเริ่มเลื่อน = ยังอยู่หน้าเดิม ไม่ใช่ถึงแล้ว (เดิมเปิดงานหนึ่งได้อีกงาน) */ if (i !== cur) { cur = i; arrived = performance.now(); syncNote(); } };
  stage.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(settle, 60); });
  for (const k of ['pointerdown', 'touchstart', 'wheel']) stage.addEventListener(k, () => { flying = 0; }, { passive: true });
  // 0.53.63 เจ้าของ: "ถึงอันสุดท้ายแล้วเลื่อนลง ให้กลับไปอันแรก" — วนกลับงานแรก (ล้อเมาส์ · นิ้วปัดขึ้น · ลากเมาส์ · ปุ่มลูกศร)
  // ต้องหยุดอยู่ที่งานสุดท้ายก่อน (กันแรงเลื่อนที่พามาถึงงานสุดท้ายแล้วเลยไปวนต่อเอง)
  let wrapAcc = 0, wrapT = 0, tt = null;
  const atLast = () => isNoteMode() && pages.length > 1 && cur === pages.length - 1 && Math.abs(stage.scrollTop - cur * innerHeight) < 3 && performance.now() - arrived > 450;
  const innerScroll = el => { const tx = el?.closest?.('.ntxt'); return tx && tx.scrollTop + tx.clientHeight < tx.scrollHeight - 1; };
  stage.addEventListener('wheel', e => {
    if (e.deltaY <= 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !atLast() || innerScroll(e.target)) { wrapAcc = 0; return; }
    wrapAcc += e.deltaY; clearTimeout(wrapT); wrapT = setTimeout(() => { wrapAcc = 0; }, 260);
    if (wrapAcc > 140) { wrapAcc = 0; goPage(0); }
  }, { passive: true });
  stage.addEventListener('touchstart', e => { const p = e.touches[0]; tt = e.touches.length === 1 && atLast() && !innerScroll(e.target) ? { x: p.clientX, y: p.clientY } : null; }, { passive: true });
  stage.addEventListener('touchend', e => {
    const s0 = tt; tt = null; if (!s0) return;
    const p = e.changedTouches[0], up = s0.y - p.clientY, side = Math.abs(p.clientX - s0.x);
    if (up > 70 && side < up / 2 && cur === pages.length - 1) goPage(0);
  }, { passive: true });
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
    if (x.axis === 'y') { const dy = e.clientY - x.y, from = Math.round(x.top / innerHeight); goPage(dy < -50 && from === pages.length - 1 && pages.length > 1 ? 0 : from + (dy < -50 ? 1 : dy > 50 ? -1 : 0)); }
    if (x.axis === 'x' && x.row) x.row.style.removeProperty('scroll-snap-type');
  });
  addEventListener('keydown', e => {
    if (!isNoteMode() || modalOpen() || $('.viewer') || !$('#page').hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); goPage(cur + 1 < pages.length ? cur + 1 : 0); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); goPage(cur - 1); }
  });
}
/** 0.99.9 จากหน้าโน้ตไปหน้าคลัง: ช่องประวัติเดิมจำงานที่ดูอยู่ (#/note/<id>) → กดย้อนกลับ = กลับโน้ตเดิม ไม่ใช่หน้าหลัก */
function goLib() {
  if (task(pages[cur])) history.replaceState(history.state, '', '#/note/' + encodeURIComponent(pages[cur]));
  location.hash = '#/tasks';
}
function initNoteUi() {
  $('#note-back').innerHTML = ic('back');
  $('#note-add').innerHTML = ic('plus');
  $('#note-back').onclick = () => (wallOn ? closeLib() : fromWall ? backToWall() : setSnap(2));
  // 0.42 ปุ่มที่ 2 ของหน้าโน้ต = คลังโน้ต (ทุกอย่างที่จด/ถ่ายไว้ เรียงแบบบอร์ด)
  const libBtn = () => {
    const on = libOn(); document.body.classList.toggle('has-lib', on);
    if (on && !$('#note-lib')) $('#note-ui').append(h('button.fab', { id: 'note-lib', 'aria-label': tr`คลัง`, onclick: goLib, /* 0.99.9 หน้าคลังในเมนูล่าง (เดิม openLib = คลังโน้ตแบบเก่า) */ html: ic('grid') + tr`<span>คลัง</span>` }));
    if (!on) { $('#note-lib')?.remove(); if (wallOn) closeLib(); }
  };
  $('#note-add').onclick = () => pages[cur] && addNote(pages[cur], 'pick');
  $('#note-peek').onclick = () => { if (!peekSwiped) setSnap(2); }; // 0.53.46 ป้ายล่างการ์ด = กลับหน้าหลัก (แตะหรือปัดขึ้น) · งานถัดไปยังปัดการ์ดซ้ายขวาได้
  // 0.22: ปุ่มนาฬิกามุมขวาบน = ตั้งเตือนงานที่ดูอยู่ · ตั้งแล้วมีเวลาติดใต้ปุ่ม
  const clock = h('button.fab', { id: 'note-clock', 'aria-label': tr`เตือนงานนี้`, onclick: () => taskRemindModal(task(pages[cur])) });
  // 0.98 ปุ่มแชร์งานข้างนาฬิกา (เจ้าของวง) = สลิปงาน ส่งให้คนที่ไม่มีแอปได้ · อยู่กล่องเดียวกัน นาฬิกากว้างขึ้นตอนตั้งเตือนแล้วไม่ทับกัน
  const share = h('button.fab', { id: 'note-share', 'aria-label': tr`แชร์งานนี้`, title: tr`แชร์`, onclick: () => pages[cur] && slipTask(pages[cur]) }, tr`แชร์`);
  $('#note-ui').append(h('div', { id: 'note-acts' }, clock, share)); // 0.99.9 ตัวหนังสือกลางแถบบนแบบ Reels / Friends ของ IG: แจ้งเตือน · แชร์
  libBtn(); // คลัง = ไอคอนมุมขวา ต่อจากสองปุ่มนี้
}
let tick;
function syncNote() {
  clearInterval(tick);
  if (wallOn) { // 0.42 กำแพงโน้ต: แผ่นเหลือบรรทัดเดียว
    setFocus(false);
    const n = wallNotes().length;
    paneNote.replaceChildren(h('div.wall-bar', h('span', n ? tr`แตะโน้ตเพื่อเปิดงานนั้น` : tr`ยังไม่มีโน้ต`), h('button.wall-add', { onclick: () => addTask('camera'), html: ic('camera') + tr`<span>ถ่ายโน้ต</span>` })));
    $('#note-chip').replaceChildren(); $('#note-pager').replaceChildren(); $('#note-peek').hidden = true; if ($('#note-acts')) $('#note-acts').hidden = true;
    return;
  }
  const t = task(pages[cur]);
  if (t && isNoteMode() && t.id !== extra) saveLast(t.id);
  setFocus(!!t); // 0.18: หน้าปก + แผ่นสูงใช้ทุกสถานะ · 0.22.2: ตอนแบ่งครึ่งจอก็ใช้หน้าปกธีมเดียวกับตอนดึงลง
  if (!t) {
    if (detail || snapIdx === 1) setSnap(0); // งานหายไประหว่างแผ่นกางอยู่
    paneNote.replaceChildren(h('div.empty-note', h('b', tr`ไม่มีงานค้าง`), h('p', tr`เพิ่มงานจากหน้าแรกได้เลย`)), h('button.cta', { onclick: () => setSnap(2) }, tr`กลับหน้าแรก`));
    $('#note-chip').replaceChildren(); $('#note-pager').replaceChildren(); $('#note-peek').hidden = true; if ($('#note-acts')) $('#note-acts').hidden = true; return;
  }
  const s = subj(t.subject_id), n = notesOf(t.id).length;
  // ไอคอนวิชาแบบเดียวกับสมุด (ไม่มีวิชา = ไอคอนสมุด ไม่ใช่ขีด "—")
  const chipIc = h('span.badge.sib', { style: s.id ? { background: tintOf(s), color: s.color || '#69778F' } : {}, html: s.id ? subjIcon(s) : ic('notebook') });
  // 0.62 แถบบนเหลือแค่ที่จำเป็น: ป้ายวิชาซ้ำกับแผ่นล่าง → ขึ้นเฉพาะตอนมีโน้ตหลายชิ้น (บอกว่าปัดดูได้)
  $('#note-chip').replaceChildren(...(n > 1 ? [chipIc, s.id ? h('span.cn', shortOf(s)) : '', tr`โน้ต ${n} ชิ้น`] : []));
  $('#note-chip').hidden = n <= 1;
  liteTop();
  $('#note-pager').replaceChildren(...pages.slice(0, 8).map((_, i) => h('i', { class: i === cur ? 'on' : '' })), h('small', `${cur + 1} / ${pages.length}`));
  const ra = t.status === 'done' ? null : nextRemind(t), clk = $('#note-clock');
  $('#note-acts').hidden = false;
  if (clk) {
    clk.hidden = t.status === 'done';
    paintClock(clk, ra);
    clk.setAttribute('aria-label', ra ? tr`เตือนงานนี้ ${whenLabel(ra)} · แตะเพื่อเปลี่ยน` : tr`เตือนงานนี้`);
  }
  $('#note-peek').hidden = false;
  $('#note-peek').innerHTML = ic('up');
  $('#note-peek').append(tr`ปัดขึ้น · หน้าหลัก`);
  $('#note-peek').setAttribute('aria-label', tr`กลับหน้าหลัก`);
  const timer = h('span.timer'), ticks = [];
  const upd = () => { const sec = focusElapsed(t); timer.textContent = durText(sec); ticks.forEach(f => f(sec)); };
  paneNote.style.setProperty('--sc', s.color || '#69778F'); sheet.style.setProperty('--fsc', (coverOf(t.id) && toneReady.get(coverOf(t.id).id)) || s.color || '#0A6CF1');
  const nx = t.status === 'done' ? ranked().find(x => x.id !== t.id) : task(pages[cur + 1]);
  fitAsk(false);
  const old = paneNote.querySelector('.fpane'), keepY = old && paneNote.dataset.id === t.id ? old.scrollTop : 0; paneNote.dataset.id = t.id; // กด +/− หรือติ๊กโน้ตแล้วหน้าไม่เด้งกลับบนสุด
  const cv = coverOf(t.id); sheet.classList.toggle('hero', !!cv);
  paneNote.replaceChildren(...notePane(t, s, notesOf(t.id), timer, {
    edit: () => editTask(t.id), add: kind => addNote(t.id, kind), editNote, start: () => start(t.id), finish: () => finish(t.id), finishAt: sec => finish(t.id, sec),
    elapsed: () => focusElapsed(t), plan: focusPlan(t), onTick: f => ticks.push(f), fit: fitAsk,
    pause: () => pauseTask(t.id), resume: () => resumeTask(t.id), setPlan: d => stepPlan(t.id, d),
    doneToday: S().tasks.filter(x => !x.deleted_at && x.status === 'done' && x.completed_at && new Date(x.completed_at).toDateString() === new Date().toDateString()).length,
    prev: cur > 0 ? () => goPage(cur - 1) : null,
    next: nx && { title: nx.title, go: () => { extra = null; renderStage(); goPage(Math.max(0, pages.indexOf(nx.id))); } },
    home: () => setSnap(2),
    remind: () => taskRemindModal(task(t.id)), remindText: ra ? whenLabel(ra) : '', room: () => app.roomCard?.(t), pic: picEl, cover: cv && { id: cv.id, src: urlOf(cv), open: () => viewPhoto(urlOf(cv)) } }));
  const pane = paneNote.querySelector('.fpane'); if (keepY) pane.scrollTop = keepY;
  pane.addEventListener('scroll', miniBar, { passive: true }); miniBar(); barTone(detail && $('#page').hidden);
  if (t.status === 'doing') { upd(); if (!t.paused_at) tick = setInterval(upd, 1000); }
  sharpenSoon();
}
/** 0.57.34 รูป/หน้าสมุดในแผ่นรายละเอียด: รูป = ดูเต็มจอ · หน้าสมุด = เปิดเขียนต่อ (ใช้การ์ดตัวเดียวกับชั้นโน้ตด้านบน) */
function picEl(a, one = false) { // one = มีใบเดียว กว้างเต็มแถว ใช้รูปเต็มให้คม
  if (a.kind === 'page') return h('div.fd-page', noteEl(a));
  return h('button.fd-pic', { type: 'button', 'aria-label': tr`ดูรูปเต็มจอ`, onclick: () => viewPhoto(urlOf(a)) }, h('img', { src: urlOf(a, !one), alt: tr`รูปโน้ตของงาน`, loading: 'lazy', decoding: 'async' }));
}
/** พัก/ทำต่อ — ใช้ทั้งหน้าโน้ตและแถบ "กำลังทำ" เหนือเมนูล่าง (mini.js) (สูตรรวมเวลาพักอยู่ที่เดียว ไม่นับซ้ำ) */
export const pauseTask = (id, at = new Date().toISOString()) => app.store.patchTask(id, { paused_at: at });
/** เลิกพักแบบไม่นับช่วงที่พัก (ปุ่ม "เลิกทำ") */
export const unpauseTask = id => app.store.patchTask(id, { paused_at: null });
export const resumeTask = id => { const t = task(id); if (!t?.paused_at) return; return app.store.patchTask(id, { paused_at: null, paused_ms: (t.paused_ms || 0) + Math.max(0, Date.now() - Date.parse(t.paused_at)) }); };
/** 0.53 ตัวเลือกเวลาโฟกัส − 25 +: ขยับทีละ 5 นาที (ค่าเดิมไม่ลงตัว 5 เช่น 12 = ปัดไปช่องถัดไป) · 5–180 นาที */
function stepPlan(id, d) {
  const cur = task(id)?.est_min || 25, next = d > 0 ? Math.floor(cur / 5) * 5 + 5 : Math.ceil(cur / 5) * 5 - 5;
  return app.store.patchTask(id, { est_min: Math.min(180, Math.max(5, next)) });
}
async function start(id) { await app.store.patchTask(id, { status: 'doing', started_at: new Date().toISOString(), paused_at: null, paused_ms: 0 }); toast(tr`เริ่มจับเวลาแล้ว · สู้ ๆ`); }
export async function finish(id, spent) {
  const t = task(id); if (!t) return; // 0.53.68 งานโดนลบ (ซิงก์จากเครื่องอื่น) ระหว่างรอแอนิเมชัน 320ms
  const prev = { status: t.status, started_at: t.started_at || null, paused_at: t.paused_at || null, paused_ms: t.paused_ms || 0 };
  // ตอนดูโน้ตอยู่: ค้างงานนี้ไว้ในชั้นโน้ตเพื่อโชว์ตราปั๊ม + สรุป (ออกจากหน้าโน้ตแล้วหายไปเอง)
  if (isNoteMode() && pages.includes(id)) extra = id;
  await app.store.patchTask(id, { status: 'done', spent_sec: Number.isFinite(spent) ? spent : t.started_at ? focusElapsed(t) : null, paused_at: null });
  if (isNoteMode()) confetti();
  // 0.57.2 เจ้าของ: "แจ้งเตือนให้ตรง" → บอกชื่องานที่เพิ่งเสร็จ (เดิม "ทำเสร็จแล้ว" เฉย ๆ ไม่รู้ว่างานไหน)
  const name = (t.title || '').trim(), short = name.length > 16 ? name.slice(0, 15) + '…' : name; // 16 ตัว = บรรทัดเดียวบนจอ 375px
  toast(short ? tr`ทำ "${short}" เสร็จแล้ว` : tr`ทำเสร็จแล้ว`, { label: tr`เลิกทำ`, run: () => { if (extra === id) extra = null; return app.store.patchTask(id, prev); } }, { ok: true });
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
  homeNow();
  if (!$('#page').hidden) location.hash = '#/home';
  if (wallOn) dropBack('lib');
  fromWall = false; setWall(false);
  if (!pages.includes(id)) { extra = id; renderStage(); }
  const i = pages.indexOf(id);
  setSnap(0); goPage(i < 0 ? 0 : i, true);
}

/* 0.57.19 นาฬิกาเตือนบนหน้าโน้ต (เจ้าของ: "ทำให้เห็นชัด กับมีอนิเมชั่นหมุน นับเวลา"): ตั้งเตือนแล้ว = เม็ดกว้างขึ้น เข็มหมุน + เวลาที่เหลือเดินทุกวินาที */
const CLOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 12l3.2 2" stroke-width="2.4"/><path class="nc-h" d="M12 12V5.8"/></svg>';
/** เวลาที่เหลือ: ภายใน 1 วัน = เดินเป็นวินาที · นานกว่านั้น = วัน + ชั่วโมง */
const leftText = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000)), hh = Math.floor(s / 3600), two = n => String(n).padStart(2, '0');
  return hh >= 24 ? tr`อีก ${Math.floor(hh / 24)} วัน${hh % 24 ? tr` ${hh % 24} ชม.` : ''}` : tr`อีก ${hh ? hh + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${two(s % 60)}`;
};
let clockT = 0;
function paintClock(clk, at) {
  clearInterval(clockT);
  clk.classList.toggle('set', !!at); document.body.classList.toggle('clk-on', !!at);
  const left = h('small', { 'aria-hidden': 'true' });
  clk.replaceChildren(h('span.nc-l', tr`แจ้งเตือน`), ...(at ? [h('span.nc-t', h('span.nc-i', { html: CLOCK_SVG }), h('b', whenLabel(at, new Date(), true)), left)] : []));
  if (!at) return;
  const tick = () => {
    const ms = at - Date.now();
    if (!left.isConnected) return clearInterval(clockT);
    if (ms <= 0) return paintClock(clk, null); // ถึงเวลาแล้ว (แจ้งเตือนเด้งจากเซิร์ฟเวอร์) → กลับเป็นปุ่มเปล่า
    if (!document.hidden && isNoteMode()) left.textContent = leftText(ms);
  };
  left.textContent = leftText(at - Date.now()); clockT = setInterval(tick, 1000);
}

/* ---------------- หน้าแรก (ในแผ่นล่าง) ---------------- */
function renderHome() {
  const keepFocus = document.activeElement?.id === 'home-q';
  const q = hs.q.trim().toLowerCase(), td = today();
  let list = ranked(true);
  const open = list;
  if (hs.day) list = list.filter(t => t.due_date === hs.day);
  if (q) list = list.filter(t => `${t.title} ${t.description || ''} ${subj(t.subject_id).name}`.toLowerCase().includes(q));
  const focus = !q && !hs.day; // ไม่ได้ค้นหา/กรอง = โชว์แค่ 3 งานแรก
  const live = focus ? list.filter(t => !isExpired(t)) : list, gone = focus ? list.length - live.length : 0; // 0.99.25 เลยกำหนดเกิน 24 ชม. = ไม่ขึ้น "ใกล้ส่ง" แล้ว
  const shown = focus ? topWithFresh(live) : list;
  const name = S().prefs.display_name;
  const input = h('input', { id: 'home-q', type: 'search', placeholder: tr`ค้นหางาน…`, value: hs.q, 'aria-label': tr`ค้นหางาน`, autocomplete: 'off', oninput: e => { hs.q = e.target.value; renderHome(); },
    onfocus: e => { hs.sOpen = true; e.currentTarget.closest('.srow')?.classList.add('open'); },
    onblur: () => setTimeout(() => { if (document.activeElement?.id === 'home-q' || hs.q.trim()) return; hs.sOpen = false; paneHome.querySelector('.srow')?.classList.remove('open'); }, 120) });
  const empty = !S().tasks.some(t => !t.deleted_at && t.status !== 'done');
  const allDone = empty && S().tasks.some(t => !t.deleted_at && t.source !== 'sample'); // 0.99.68 ส่งครบแล้ว ≠ เพิ่งเริ่มใช้ (การ์ดเดิม เปลี่ยนแค่ข้อความ ไม่มีงานตัวอย่าง)
  paneHome.replaceChildren(
    h('div.brandrow', h('span.hdate', (d => `${DOWL[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`)(new Date())), h('span.hright', classroomIcon(), withPhoto(h('a.avatar.grad', { href: '#/me', 'aria-label': tr`หน้าฉัน` }, (name || tr`ฉ`).slice(0, 1))))),
    h('h1.big', name ? [h('span.g', `${name},`), h('br')] : '', tr`จดงานอะไรดี?`),
    h('div.tiles', // 0.50.19 กลับเป็น 4 กล่อง 2×2 แบบเดิม · 0.50.21 เอาช่องจดล่างจอ (#qbar) ออก (เจ้าของสั่ง — ซ้ำกับกล่องพิมพ์)
      tile('speak', tr`พูด`, tr`พูดเอง หรือฟังครู`, () => addTask('voice')),
      tile('attach', tr`แนบรูป`, tr`จากอัลบั้ม/แชท`, () => addTask('photo')),
      tile('type', tr`พิมพ์`, tr`พิมพ์สั้นๆ ก็รู้เรื่อง`, () => addTask('text')),
      tile('shoot', tr`ถ่ายรูป`, tr`กระดาน · ใบงาน`, () => addTask('camera'))),
    h('div.srow' + (hs.sOpen || q ? '.open' : '') + (hs.day ? '.picked' : ''), // 0.57.24 แตะค้นหา = ช่องยืด ปุ่มปฏิทินหุบเหลือไอคอน · 0.53.1 ปุ่มปฏิทินแยกออกจากช่องค้นหา เป็นปุ่มสีของตัวเอง (เจ้าของ: "ทำให้มันดูเด่นและแยกกว่านี้")
      h('label.search', h('span', { html: ic('search') }), input),
      h('button.chip.cal-btn', { type: 'button', 'aria-expanded': String(hs.cal), 'aria-label': tr`ปฏิทินวันส่ง: ${hs.day ? dayText(hs.day) : tr`ทั้งหมด`}`, onclick: toggleCal, html: ic('cal') + `<span>${hs.day ? dayText(hs.day) : tr`ทั้งหมด`}</span>` })),
    hs.cal || calBloom.live ? dueCal(open, td) : '',
    empty && focus ? '' : h('div.sec', h('h2', hs.day ? tr`ส่ง ${dayText(hs.day)}` : !focus ? tr`ผลการค้นหา` : tr`ใกล้ส่ง`), gone ? h('button.sec-late', { type: 'button', onclick: () => { app.klTab = 'late'; location.hash = '#/tasks'; } }, tr`เลยกำหนด ${gone} งาน`) : h('span', !focus && list.length ? tr`${list.length} งาน` : '')),
    shown.length ? h('ul.tlist', { 'data-fbox': 'tl' }, shown.map((t, i) => taskRow(t, i)))
      : empty && focus ? emptyCard(allDone ? tr`ส่งครบทุกงานแล้ว` : tr`ยังไม่มีงาน`, visibleSubjects(), [['plus', tr`เพิ่มงานใหม่`, () => addTask('text')]], allDone ? null : async () => { await app.store.addSamples(); toast(tr`ใส่งานตัวอย่าง 6 งานแล้ว ลบได้ที่ หน้าฉัน › ตั้งค่า`); })
      : h('div.empty-note', focus ? tr`ไม่มีงานใกล้ส่ง` : hs.day && !q ? tr`วันนี้ไม่มีงานต้องส่ง` : tr`ไม่พบงานที่ตรงกับที่ค้นหา`),
  );
  bindCal(open, td);
  if (!paneHome.classList.contains('seen')) setTimeout(() => paneHome.classList.add('seen'), 1200); // กล่องจดงานเล่นท่าเข้าครั้งแรกครั้งเดียว ไม่ใช่ทุกครั้งที่แตะวัน
  if (keepFocus) { const el = $('#home-q'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
}
/* ---------------- 0.53 กระจกเข้ม: ปฏิทินวันส่ง (การ์ด "กำลังทำ" ย้ายไปเป็นแถบล่าง mini.js ใน 0.99.29) ----------------
   เจ้าของส่งภาพแดชบอร์ดกระจกเข้ม เลือกทำเฉพาะบางชิ้น (แอปทั้งแอปยังสว่าง) */
const dayText = ymd => { const [, m, d] = ymd.split('-').map(Number); return ` ${d} ${MONTH_SHORT[m - 1]}`.trim(); };
/* 0.57.38 ปฏิทินบานออกจากปุ่ม · เลือกวันแล้วป้าย "อีกกี่วัน" งอกจากขอบบน (ui/bloom.js) */
const calBloom = createBloom({ flow: true, radius: 26, gap: 10 });
let calParts = null;
function toggleCal() {
  hs.cal = !hs.cal;
  if (!hs.cal) return calBloom.close(renderHome), renderHome();
  calBloom.reopen(); renderHome();
  setTimeout(showCal, 380);
}
/** มือถือ: ปฏิทินบานเสร็จแล้วยังจมอยู่หลังเมนูล่าง → เลื่อนขึ้นให้เห็นทั้งเดือน (แถวค้นหายังอยู่บนจอ) */
function showCal() {
  const el = calParts?.host, nav = $('#nav'); if (!hs.cal || !el?.isConnected || !el.offsetWidth) return;
  const n = nav.getBoundingClientRect(), mini = $('#mini.on'), floor = mini ? mini.getBoundingClientRect().top : n.width > innerWidth / 2 && !nav.classList.contains('away') ? n.top : vh();
  const need = el.getBoundingClientRect().bottom + 12 - floor, room = paneHome.querySelector('.srow').getBoundingClientRect().top - 64;
  if (need > 0 && room > 0) paneHome.scrollBy({ top: Math.min(need, room), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function bindCal(open, td) {
  if (!calParts || !(hs.cal || calBloom.live)) return;
  const host = calParts.host.getBoundingClientRect(), b = paneHome.querySelector('.cal-btn').getBoundingClientRect();
  const n = hs.day ? open.filter(t => t.due_date === hs.day).length : 0;
  calMove();
  calBloom.bind(calParts, { from: { cx: b.left + b.width / 2 - host.left, cy: 0, hw: Math.min(30, b.width / 2), hh: 0 }, label: hs.day ? awayText(hs.day, td) + (n ? tr` · ${n} งาน` : '') : '' });
}
/* 0.84 ปฏิทินขยับ (เจ้าของวงปฏิทิน: "ทำอนิเมชั่น"): กล่องฟ้าเลื่อนจากวันเดิมไปวันใหม่ · เปลี่ยนเดือน = เดือนเก่าเลื่อนออก เดือนใหม่ตามเข้ามา
   หน้าวาดใหม่ทั้งก้อนทุกครั้ง → จำเดือน วัน และตำแหน่งของรอบก่อนไว้ แล้วเล่นท่าต่อจากตรงนั้น · ท่าเล่นไม่ได้ = ภาพจบถูกต้องอยู่แล้ว */
let calWas = null;
function calMove() {
  const host = calParts.host, view = host.querySelector('.cal-view'), days = view?.querySelector('.cal-days'); if (!days) return;
  const on = days.querySelector('[aria-pressed="true"]'), was = calWas, spot = on ? { x: on.offsetLeft, y: on.offsetTop } : null;
  calWas = { mon: days.dataset.mon, day: hs.day, spot, days };
  if (!was || !was.days.childElementCount || !host.offsetWidth || !hs.cal || document.hidden || reduceMotion.matches) return;
  const ease = 'cubic-bezier(.22,.9,.24,1)';
  if (was.mon !== calWas.mon) { // เดือนเก่ากับใหม่เลื่อนไปทางเดียวกัน
    const dir = calWas.mon > was.mon ? 1 : -1, old = was.days, opt = { duration: 380, easing: ease };
    old.setAttribute('aria-hidden', 'true'); old.inert = true; old.classList.add('cal-old'); old.querySelectorAll('.cal-sel').forEach(x => x.remove()); view.append(old);
    const a = old.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 100}%)`, opacity: .2 }], opt); a.onfinish = a.oncancel = () => old.remove();
    days.animate([{ transform: `translateX(${dir * 100}%)`, opacity: .2 }, { transform: 'none', opacity: 1 }], opt);
    host.querySelector('.cal-head b').animate([{ transform: `translateX(${dir * 18}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], opt);
    return;
  }
  if (was.day === hs.day) return;
  if (!was.day) host.querySelector('.cal-all')?.animate([{ transform: 'scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: ease });
  const box = h('span.cal-sel', { 'aria-hidden': 'true' }), at = s => `translate(${s.x}px,${s.y}px)`, size = on || days.querySelector('.cal-d');
  box.style.width = size.offsetWidth + 'px'; box.style.height = size.offsetHeight + 'px'; days.prepend(box); days.classList.add('cal-mv');
  const from = was.spot, far = from && spot ? Math.hypot(from.x - spot.x, from.y - spot.y) : 0, ms = far ? Math.min(440, 260 + far * .5) : 220;
  const a = box.animate(from && spot ? [{ transform: at(from) }, { transform: at(spot) }]
    : spot ? [{ transform: at(spot) + ' scale(.55)', opacity: 0 }, { transform: at(spot), opacity: 1 }]
      : from ? [{ transform: at(from), opacity: 1 }, { transform: at(from) + ' scale(.55)', opacity: 0 }] : [{ opacity: 0 }, { opacity: 0 }], { duration: ms, easing: from && spot ? 'cubic-bezier(.3,1.22,.4,1)' : ease, fill: 'both' });
  a.onfinish = a.oncancel = () => { box.remove(); days.classList.remove('cal-mv'); };
  // เลขของวันใหม่เป็นขาวตอนกล่องฟ้ามาถึง ไม่ใช่ขาวบนพื้นขาวตั้งแต่ต้น
  if (on) { const ink = getComputedStyle(days.querySelector('.cal-d:not([aria-pressed="true"]):not(.out):not(.today)')).color; on.animate([{ color: ink }, { color: ink, offset: far ? .3 : 0 }, { color: '#fff', offset: far ? .6 : .5 }, { color: '#fff' }], { duration: ms }); }
}
/** ปฏิทินเดือน: จุด = มีงานค้างส่งวันนั้น · แตะวัน = ดูเฉพาะงานส่งวันนั้น · แตะซ้ำ/"ทั้งหมด" = เลิกกรอง */
function dueCal(open, td) {
  const mon = hs.mon || td.slice(0, 7), [y, m] = mon.split('-').map(Number);
  const due = new Map();
  for (const t of open) if (t.due_date) due.set(t.due_date, (due.get(t.due_date) || 0) + 1);
  let cells = monthGrid(y, m - 1);
  if (!cells.slice(35).some(c => c.inMonth)) cells = cells.slice(0, 35); // เดือนที่จบใน 5 แถว ไม่ต้องมีแถวว่าง
  const go = n => () => { const d = new Date(y, m - 1 + n, 1); hs.mon = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; renderHome(); };
  const pick = ymd => () => { hs.day = hs.day === ymd ? '' : ymd; renderHome(); };
  const host = h('section.cal', { 'aria-label': tr`ปฏิทินวันส่งงาน` }), body = h('div',
    h('div.cal-head',
      h('b', `${MONTH_LONG[m - 1]} ${beYear(y)}`),
      hs.day ? h('button.cal-all', { onclick: () => { hs.day = ''; renderHome(); } }, tr`ทั้งหมด`) : '',
      h('button.cal-nav', { onclick: go(-1), 'aria-label': tr`เดือนก่อน`, html: ic('left') }),
      h('button.cal-nav', { onclick: go(1), 'aria-label': tr`เดือนถัดไป`, html: ic('right') })),
    h('div.cal-grid', [tr`จ`, tr`อ`, tr`พ`, tr`พฤ`, tr`ศ`, tr`ส`, tr`อา`].map(d => h('span.cal-dow', { 'aria-hidden': 'true' }, d))),
    h('div.cal-view', h('div.cal-grid.cal-days', { 'data-mon': mon },
      cells.map(c => {
        const n = due.get(c.ymd) || 0;
        return h('button.cal-d' + (c.inMonth ? '' : '.out') + (c.ymd === td ? '.today' : '') + (n ? '.has' : ''), {
          'aria-pressed': String(c.ymd === hs.day), onclick: pick(c.ymd),
          'aria-label': `${c.day} ${MONTH_LONG[Number(c.ymd.slice(5, 7)) - 1]}${c.ymd === td ? tr` วันนี้` : ''} · ${n ? tr`ส่ง ${n} งาน` : tr`ไม่มีงานส่ง`}` },
          String(c.day), n ? h('i.cal-n' + (c.ymd < td ? '.late' : ''), { 'aria-hidden': 'true' }, n > 9 ? '9+' : String(n)) : ''); // 0.88 บอกจำนวนงาน (เดิมจุดแดงเล็ก ๆ)
      }))));
  calParts = bloomParts(host, body, 'dg');
  return host;
}
/** 0.50 แถวงานหน้าแรก: ป้ายบอกวิชาแล้ว ชื่องานจึงไม่ขึ้นต้นด้วยวิชาซ้ำ (เดิม "ฟิส | ฟิสิกส์ · …" ชื่อจริงโดนตัดเร็ว)
 *  มีรูปโน้ตแทนป้าย = บอกวิชาในบรรทัดเล็กแทน · ปุ่มขวา = ลูกศรเปิดงาน (เดิมสามเหลี่ยมคล้ายปุ่มเล่นวิดีโอ) */
function taskRow(t, i) {
  const s = subj(t.subject_id), th = thumbOf(t, i < TOP), doing = t.status === 'doing';
  const front = h('div.tsw',
    h('button.main', { onclick: () => openNotes(t.id) }, th || badge(s),
      h('div', h('b', t.pinned_at ? h('span', { html: ic('pin'), class: 'pinmark', 'aria-label': tr`ปักหมุด` }) : '', t.title),
        h('small', nameOf(s) ? h('span.trs', nameOf(s) + ' · ') : '', dueLine(t), doing ? h('span.tag.doing', tr`กำลังทำ`) : '',
          t.id === fresh ? h('span.tag.new', tr`ใหม่`) : '', t.source === 'sample' ? h('span.tag', tr`ตัวอย่าง`) : t.source === 'teacher' ? h('span.tag.teach', tr`ฟังครู`) : ''))),
    // 0.50.17 ปุ่มขวา = ติ๊กเสร็จทันทีแบบ StudentOS (เดิม › เปิดโน้ตซ้ำกับการแตะแถว) · วงเต็มก่อนแล้วค่อยหายจากรายการ · เลิกทำได้จากข้อความลอย
    h('button.tdone', { 'aria-label': tr`ทำเสร็จแล้ว ${fullTitle(t)}`, onclick: e => {
      const b = e.currentTarget; if (b.classList.contains('on')) return;
      b.classList.add('on'); b.closest('.trow')?.classList.add('leaving');
      setTimeout(() => finish(t.id), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
    }, html: ic('check') }));
  // 0.57.14 ปัดซ้าย = เลื่อนวันส่ง · ลบ (เจ้าของเลือก) · ทำอย่างเดียวกันได้จากหน้าแก้ไขงาน
  const back = h('div.tsw-b', h('button.mv', { type: 'button', 'aria-label': tr`เลื่อนวันส่ง ${t.title}`, onclick: () => moveDue(t.id) }, h('span', { html: ic('cal') }), tr`เลื่อนวัน`),
    h('button.rm', { type: 'button', 'aria-label': tr`ลบ ${t.title}`, onclick: () => dropTask(t.id) }, h('span', { html: ic('trash') }), tr`ลบ`));
  return swipeRow(h('li.trow.sws', { 'data-fk': 't' + t.id, style: { '--c': s.color || '#69778F', '--k': i } }, back, front), front, back);
}


/* ปุ่มเพิ่มงาน (0.9.3 · 0.50.19 กลับเป็น 4 กล่อง): แต่ละกล่องมีภาพเล่าเรื่องของตัวเอง แบบหน้าแนะนำ
   พูด = น้ำเงิน คลื่นเสียงขยับ · แนบรูป = รูปตัวอย่าง 3 ใบซ้อนกัน · พิมพ์ = ช่องพิมพ์ที่พิมพ์ตัวอย่างเอง · ถ่ายรูป = ช่องเล็งกล้องบนรูปกระดาน */
/** ความดังของเสียงพูดหนึ่งช่วง (พยางค์ขึ้นลง + เว้นหายใจ) ใช้วาดคลื่นในกล่อง "พูด" */
const TYPE_EX = [tr`ฟิสิกส์ สอบย่อย อ.หน้า`, tr`อังกฤษ ท่องศัพท์ ส่งศ.`, tr`คณิต ใบงาน 7 ส่งพน.`];
let typeTimer = 0, typeAt = [0, 0]; // [ประโยคที่, ตัวที่] · อยู่นอกกล่อง: วาดหน้าใหม่แล้วพิมพ์ต่อจากเดิม
const VOICE = [.18, .32, .58, .9, .66, .4, .74, .52, .22, .1, .26, .62, 1, .78, .46, .7, .38, .16, .44, .84, .6, .34, .2]; // 0.99.70 23 แท่ง (เดิม 18 · เจ้าของ: "อยากให้ยาวกว่านี้นิดนึง")
const VOICE_S = 2.4; // วินาทีต่อหนึ่งรอบ · ต้องตรงกับ taVoice ใน app.css
/** รูปตัวอย่างในกล่อง "แนบรูป" — ใช้รูปชุดเดียวกับหน้าแนะนำเสมอ (ไม่ดึงโน้ตที่ผู้ใช้บันทึกไว้มาโชว์ — เจ้าของสั่ง) */
function tileArt(art) {
  // 0.99.69 คลื่นขยับเหมือนกำลังรับเสียง (taVoice ใน app.css) · ยังไม่มีจุดแดง/เวลาเดิน เพราะกล่องนี้ไม่ได้อัดอยู่จริง (ไฟอัดจริงอยู่ใน listen.js)
  // --vd ผูกกับเวลาที่เปิดแอป: วาดหน้าใหม่แล้วคลื่นเดินต่อจากเดิม ไม่กระตุกกลับจุดเริ่ม
  if (art === 'speak') {
    const t = performance.now() / 1000 % VOICE_S;
    return h('span.ta.ta-speak', h('span.ti-ic', { html: ic('mic') }), h('span.ta-wave', VOICE.map((a, i) => h('i', { style: { '--a': a, '--vd': (-t - i / 18 * VOICE_S).toFixed(2) + 's' } }))));
  }
  if (art === 'attach') return h('span.ta.ta-attach', ['science', 'angles', 'pens'].map((name, i) => h('i', { style: { backgroundImage: previewBackground(name), '--k': i } })));
  // พิมพ์: ช่องพิมพ์จำลองที่พิมพ์ตัวอย่างเองทีละตัว (สอนว่าพิมพ์สั้น ๆ ก็พอ) · หยุดตอนจอซ่อน/อยู่หน้าอื่น · ลดการเคลื่อนไหว = ขึ้นข้อความเต็มนิ่ง ๆ
  if (art === 'type') {
    const out = h('span.ta-txt'), wrap = h('span.ta.ta-type', h('span.ta-in', out, h('i.ta-caret')));
    clearInterval(typeTimer);
    const ex = [exampleLine(visibleSubjects()).replace(/^(เช่น|e\.g\.) /, ''), ...TYPE_EX]; // ประโยคแรกใช้วิชาของนักเรียนเอง (กฎอยู่ที่ domain/parse.js เทสต์ได้)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) out.textContent = ex[0];
    else if (typeAt[0] >= ex.length) { out.textContent = ex.at(-1); wrap.classList.add('still'); }
    else { let [e, c] = typeAt; typeTimer = setInterval(() => {
      if (!out.isConnected) return clearInterval(typeTimer);
      if (document.hidden || isNoteMode() || !$('#page').hidden || $('.modal')) return; // 0.97 มีกล่องบังอยู่ = หยุดพิมพ์โชว์
      const w = [...ex[e]];
      if (c <= w.length) out.textContent = w.slice(0, c++).join('');
      else if (e === ex.length - 1) { clearInterval(typeTimer); wrap.classList.add('still'); e++; } // 0.99.7 ครบหนึ่งรอบแล้วนิ่งไว้ (เดิมพิมพ์วนไม่จบ)
      else if (c++ > w.length + 18) { c = 0; e++; }
      typeAt = [e, c];
    }, 90); }
    return wrap;
  }
  return h('span.ta.ta-shoot', { style: { backgroundImage: previewBackground('lesson') } }, h('span.ta-vf'), h('span.ti-ic', { html: ic('camera') }));
}
const tile = (art, name, sub, onclick) => h('button.tile', { onclick, 'data-art': art, 'aria-label': `${name} — ${sub}` }, tileArt(art), h('b', name), h('small', sub));
/** รูปย่อจากรูปโน้ตล่าสุดของงาน (ไม่มีรูป = ใช้ป้ายวิชาเดิม) */
const thumbOf = (t, eager) => {
  if (t.cover || filesOf(t).length) { const c = taskCover(t); return c ? h('img.thumb', { src: c.src, alt: '', width: 50, height: 50, decoding: 'async', referrerpolicy: 'no-referrer', loading: eager ? 'eager' : 'lazy', onerror: () => coverGone(c) }) : null; }
  const img = notesOf(t.id).findLast(n => n.kind === 'image' && n.blob);
  return img ? h('img.thumb', { src: urlOf(img, true), alt: '', width: 50, height: 50, decoding: 'async', loading: eager ? 'eager' : 'lazy' }) : null;
};
export const focusSearch = () => { setSnap(2); setTimeout(() => $('#home-q')?.focus(), 350); };

/* ---------------- 0.42 กำแพงโน้ตแบบบอร์ด (Pinterest) ---------------- */
// ใช้หน้าตาของ SABAii เอง: การ์ดมุมมน · ชื่องานใต้รูป · จุดสีวิชา · กรองด้วยชิปวิชาแบบหน้าแรก (ไม่ลอกหน้าตา Pinterest)
const aspect = new Map(); // id โน้ต → สูง/กว้าง ของรูปจริง (รู้แล้วจัดคอลัมน์ใหม่ให้สูงพอดี)
function setWall(on) {
  if (on === wallOn) return;
  if (!on && !document.hidden && !reduceMotion.matches) { const w = document.getElementById('wall'); if (w?.offsetWidth) { w.classList.add('w-out'); const an = w.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(26px) scale(.985)' }], { duration: 230, easing: 'cubic-bezier(.4,0,.7,.2)' }); an.onfinish = an.oncancel = () => w.classList.remove('w-out'); } } // 0.88 ท่าออกจากคลังโน้ต (เดิมหายทันที)
  wallOn = on; document.body.classList.toggle('wall-on', on); setLowVar();
  if (on) renderWall();
  if (on && (detail || snapIdx === 1)) { hold = detail = false; snapIdx = 0; sheet.classList.remove('detail'); paneFit(0); } // เปิดคลังจากแผ่นที่กางอยู่ → กลับมาเป็นแผ่นต่ำ
  if (isNoteMode()) { syncNote(); if (snapIdx === 0) setVis(rest()); }
  syncReach();
}
/** คลังโน้ต: ทุกอย่างที่จด/ถ่ายไว้ ทุกงาน (รวมงานที่เสร็จแล้ว) · ใหม่สุดก่อน */
function wallNotes() {
  const ts = S().tasks.filter(t => !t.deleted_at);
  const out = [];
  for (const t of ts) for (const a of notesOf(t.id)) if ((a.kind === 'image' && a.blob) || (a.kind === 'text' && a.text?.trim()) || a.kind === 'page') out.push({ a, t });
  return out.sort((x, y) => String(y.a.created_at).localeCompare(String(x.a.created_at)));
}
/** 0.57.12 ค้นหาลื่น: เก็บการ์ดที่วาดแล้วไว้ใช้ซ้ำ (รูปไม่โหลดใหม่ ไม่กระพริบ) · คีย์รวมสิ่งที่แสดงบนการ์ด แก้งานแล้วการ์ดวาดใหม่ */
const pinCache = new Map();
function pinFor(x) {
  const { a, t } = x, key = [a.id, t.title, t.status, t.subject_id, t.due_date, a.kind === 'text' ? a.text : ''].join('|');
  const got = pinCache.get(a.id);
  if (got?.key === key) return got.el;
  const el = pinEl(x); pinCache.set(a.id, { key, el }); return el;
}
function pinEl({ a, t }) {
  const s = subj(t.subject_id), c = s.color || '#69778F';
  // 0.57.26 ชื่องานอยู่หัวการ์ด ในกรอบเดียวกับโน้ต (เดิมลอยระหว่างสองใบ ดูเหมือนเป็นชื่อของใบบน) · เสร็จแล้ว = ป้ายเขียวแยก
  const cap = h('span.pin-cap', h('b', t.title), h('span.pin-tags', h('small', { style: { '--c': c } }, h('i'), nameOf(s) || tr`ไม่ระบุวิชา`, t.status !== 'done' && t.due_date ? [' · ', dueInfo(t).text] : ''),
    t.status === 'done' ? h('small.ok', h('span', { 'aria-hidden': 'true', html: ic('check') }), tr`เสร็จแล้ว`) : ''));
  const open = () => openPin(t.id, a.id);
  if (a.kind === 'image') {
    const img = h('img', { src: urlOf(a, true), alt: '', loading: 'lazy', decoding: 'async' });
    const box = h('span.pin-img', { style: { aspectRatio: String(1 / (aspect.get(a.id) || 1.3)) } }, img);
    img.onload = () => { const r = img.naturalHeight / img.naturalWidth; if (r && Math.abs((aspect.get(a.id) || 0) - r) > .02) { aspect.set(a.id, Math.min(1.9, Math.max(.6, r))); box.style.aspectRatio = String(1 / aspect.get(a.id)); relayout(); } };
    return h('button.pin.ph', { 'data-id': t.id, 'data-note': a.id, onclick: open, 'aria-label': tr`รูปโน้ต · ` + t.title }, cap, box);
  }
  if (a.kind === 'page') return h('button.pin.pg', { 'data-id': t.id, 'data-note': a.id, onclick: open, style: { '--c': c }, 'aria-label': tr`หน้าสมุด · ` + t.title },
    cap, h('span.pin-paper', h('span', { html: ic('notebook') }), h('b', tr`หน้าในสมุด`)));
  const txt = a.text.trim();
  // 0.57.12 เจ้าของ: "ให้อยู่ตรงนี้" → ชื่องาน + วิชา อยู่บนสุดของโน้ตทุกแบบ (รูป · หน้าสมุด · ข้อความ)
  return h('button.pin.tx' + (txt.length <= 40 ? '.big' : ''), { 'data-id': t.id, 'data-note': a.id, onclick: open, style: { '--c': c }, 'aria-label': tr`โน้ต · ` + t.title }, cap,
    h('span.pin-note', txt)); // 0.57.26 วางตรง (เจ้าของ: "ปรับแล้วให้ตรง")
}
const estH = (el, w) => (el.classList.contains('ph') ? w * (aspect.get(el.dataset.note) || 1.3) : el.classList.contains('pg') ? w * 1.1 : Math.min(260, 64 + el.querySelector('.pin-note').textContent.length * 1.3)) + 72;
let layoutT = 0;
function relayout() { clearTimeout(layoutT); layoutT = setTimeout(() => place(wallEl?.querySelector('.wall-cols')), 120); }
/** วางทีละชิ้นลงคอลัมน์ที่เตี้ยกว่า → ใหม่สุดอยู่บนซ้าย-ขวา เหมือนบอร์ด */
function place(cols) {
  if (!cols) return;
  const pins = [...cols.querySelectorAll('.pin')].sort((x, y) => x.dataset.k - y.dataset.k);
  const appW = document.getElementById('wall')?.clientWidth || innerWidth; // 0.50.13 ความกว้างจริงของคลังโน้ต (มือถือ 430 · ไอแพดเต็มจอ ตาม --app-w)
  const [l, r] = cols.children, w = (Math.min(innerWidth, appW) - 8 * 2 - 8) / 2;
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
    h('div.lb-head', h('small', tr`ใกล้ส่ง`), h('b', tr`${out.length} งานที่มีโน้ตรออยู่`)),
    h('div.lb-strip', out.map(({ a, t }) => { const s = subj(t.subject_id);
      return h('button.lb-tile', { 'data-id': t.id, onclick: () => openPin(t.id, a.id), 'aria-label': `${t.title} · ${dueInfo(t).text}` },
        h('img', { src: urlOf(a, true), alt: '', loading: 'lazy', decoding: 'async' }),
        h('span', h('i', { style: { background: s.color || '#69778F' } }), dueInfo(t).text), h('b', t.title)); })));
}
function renderWall() {
  if (!wallEl) return;
  const keep = wallEl.scrollTop;
  const q = h('input', { id: 'lb-q', type: 'search', placeholder: tr`ค้นหาในโน้ต · ชื่องาน · วิชา`, value: wallQ, enterkeyhint: 'search', 'aria-label': tr`ค้นหาในคลังโน้ต`,
    oninput: e => { wallQ = e.target.value; clearTimeout(qT); qT = setTimeout(() => renderBody(true), 110); } });
  let qT = 0;
  const body = h('div.lb-body');
  wallEl.replaceChildren(
    h('div.lb-top', h('label.lb-search', h('span', { html: ic('search') }), q,
      h('button.lb-x', { type: 'button', 'aria-label': tr`ล้างคำค้น`, onclick: () => { wallQ = ''; q.value = ''; renderBody(true); q.focus(); }, html: ic('close') }))),
    body,
    h('nav.lb-dock', { 'aria-label': tr`คลังโน้ต` },
      h('button', { 'aria-label': tr`กลับหน้าโน้ต`, onclick: () => closeLib(), html: ic('back') }),
      h('button', { 'aria-label': tr`ค้นหา`, onclick: () => { wallEl.scrollTo({ top: 0, behavior: 'smooth' }); q.focus({ preventScroll: true }); }, html: ic('search') }),
      h('button.lb-shoot', { 'aria-label': tr`ถ่ายโน้ต`, onclick: () => addTask('camera'), html: ic('camera') })));
  /** 0.57.12 เจ้าของ: "ให้ตอนค้นหามีความสมูดหน่อย" → การ์ดที่ยังอยู่เลื่อนไปที่ใหม่ (FLIP) · การ์ดที่เพิ่งโผล่จางเข้า */
  function renderBody(anim = false) {
    const move = anim && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const before = new Map(move ? [...body.querySelectorAll('.pin')].map(p => [p.dataset.note, p.getBoundingClientRect()]) : []);
    const all = wallNotes();
    const subs = [...new Map(all.map(({ t }) => subj(t.subject_id)).filter(s => s.id).map(s => [s.id, s])).values()];
    if (wallSubj && !subs.some(s => s.id === wallSubj)) wallSubj = '';
    const k = norm(wallQ).trim();
    let list = wallSubj ? all.filter(({ t }) => t.subject_id === wallSubj) : all;
    if (k) list = list.filter(({ a, t }) => [a.text, t.title, nameOf(subj(t.subject_id))].some(v => norm(v).includes(k)));
    wallEl.classList.toggle('lb-searching', !!k);
    const cols = h('div.wall-cols', h('div.wall-col'), h('div.wall-col'));
    list.slice(0, 160).forEach((x, i) => { const p = pinFor(x); p.dataset.k = i; cols.firstChild.append(p); });
    body.replaceChildren(
      k || wallSubj ? '' : soonRow(all),
      all.length ? h('div.lb-head.lb-all', h('small', k ? tr`ค้นหา “${wallQ.trim()}”` : tr`คลังโน้ต`), h('b', k ? tr`เจอ ${list.length} โน้ต` : tr`ทุกอย่างที่จดไว้ · ${list.length}`)) : '',
      subs.length > 1 && !k ? h('div.wall-chips', { role: 'group', 'aria-label': tr`กรองตามวิชา` },
        [{ id: '', name: tr`ทั้งหมด` }, ...subs].map(s => h('button.chip' + (s.id === wallSubj ? '.on' : ''), { 'aria-pressed': String(s.id === wallSubj), onclick: () => { wallSubj = s.id; renderBody(); } },
          s.id ? h('i', { style: { background: s.color } }) : '', s.id ? nameOf(s) : s.name))) : '',
      list.length ? cols : k ? h('p.lb-none', tr`ไม่เจอโน้ตที่มีคำนี้`) : h('div.wall-empty', h('span', { html: ic('camera') }), h('b', tr`ยังไม่มีโน้ต`),
        h('div.nemp-btns', h('button.nemp-1', { onclick: () => addTask('camera'), html: ic('camera') + tr`ถ่ายรูป` }), h('button.nemp-2', { onclick: () => addTask('text'), html: ic('text') + tr`จดโน้ต` }))));
    place(cols);
    if (!move) return;
    for (const p of cols.querySelectorAll('.pin')) {
      const was = before.get(p.dataset.note), now = p.getBoundingClientRect();
      if (!was) { p.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)', delay: 60 + Math.min(+p.dataset.k, 8) * 18, fill: 'backwards' }); continue; }
      const dx = was.left - now.left, dy = was.top - now.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) p.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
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
  // 0.57.12 เจ้าของ: "ให้กดเข้าไปแล้วจะเห็นรายละเอียดงาน" → แผ่นงานขึ้นมาครึ่งจอ เห็นชื่อ วิชา เวลา ปุ่ม สรุปงาน (เดิมแผ่นต่ำสุด เห็นแต่รูป)
  setSnap(1, true);
}
/** เปิด/ปิดคลังโน้ต (ปุ่มย้อนกลับของเครื่อง = กลับหน้าโน้ตที่ดูอยู่) */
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
