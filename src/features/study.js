// อ่านด้วยกัน (0.26 · ห้อง ขั้น 4) — แถบเหนือเมนูล่าง + ห้องอ่านโต๊ะยาว (mockups/sabaii-room-profile.html · sabaii-board-best.html)
//   เพื่อนเห็นว่าใครนั่งอยู่ (รูปโปรไฟล์จริง) ทำอะไรอยู่ อ่านมานานเท่าไร พักอยู่ไหม
//   ข้อมูลไปกับ presence ของช่องสด (data/live.js track) — ไม่เก็บลงฐานข้อมูล · ปิดแอป = ลุกจากโต๊ะ (เปิดกลับมาเวลายังเดินต่อจากในเครื่อง)
//   เลือกการ์ดของห้องที่จะทำ → การ์ดนั้นขึ้น "กำลังทำ" · กด "เสร็จแล้ว" → การ์ดขึ้น "เสร็จ"
// 0.53.71 เจ้าของ: "อีโมจิกดแล้วทุกคนในห้องเห็น · แชร์หน้าจอ/วางรูป · เปิดไมค์ เปิดกล้อง · ปุ่มย่อให้สวย"
//   อีโมจิ + รูป → broadcast ของช่องสดเดิม (เฉพาะสมาชิกห้อง — RLS realtime.messages ใน 0013 · ไม่ต้องเพิ่ม SQL)
//   ไมค์/กล้อง/จอ → WebRTC ต่อกันตรง (mesh) ทุกคนที่นั่งอยู่ · ส่งสัญญาณผ่าน broadcast "strtc" (ระบุผู้รับด้วย id ประจำแท็บ)
// 0.55.2 เจ้าของ: "ระบบเปิดไมค์ เปิดกล้อง คล้ายดิสคอร์ด" — กดไมค์ที่เปิดแล้ว = ปิดเสียง (กดกลับทันที ไม่ถามสิทธิ์ใหม่) · ปุ่มหูฟัง (ไม่ได้ยินใคร)
//   วงเขียวรอบรูปตอนพูด · เลือกไมค์/กล้อง · ระดับเสียงรายคน · Ctrl+Shift+M / Ctrl+Shift+D · ไม่ได้รับสิทธิ์ = แผ่นบอกวิธีเปิด + ลองอีกครั้ง
//   ผู้ใช้อาจเป็นเด็ก: ทุกอย่างปิดไว้ก่อน · กล้อง/จอถามก่อนครั้งแรก · มีป้ายแดง "เปิดอยู่" · ปิดเสียง/ซ่อนภาพรายคนได้ · คนที่บล็อกไว้ไม่ต่อด้วย
import { tr, trc, low, sp } from '../i18n.js';
import { h, ic, put, toast, openModal, closeModal, onBack, pushBack, dropBack, confirmBox, copyText, glide } from '../ui/kit.js';
import { isBlocked } from './safety.js';
import { isNative } from '../native.js';

const KEY = 'sabaii-study';
// อีโมจิจริง (ไม่แปลงเป็นไอคอน) · ฝั่งรับรับเฉพาะชุดนี้ — 3 ตัวแรกคือชุดเดิม เครื่องที่ยังไม่อัปเดตส่งมาก็ยังขึ้น
const EMOJI = ['👏', '🔥', '💪', '😂', '❤️', '🎉', '👍', '😴'];
// 0.53.68 ที่เก็บในเครื่องผูกกับห้อง (held.room) · st = เฉพาะตอนห้องที่เปิดอยู่ตรงกัน → สลับห้องแล้วไม่ไปนั่งห้องอื่น/ไม่หาการ์ดผิดห้อง
let ctx = null, held = read(), st = null, open = false, overlay = null, bar = null;
function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
const roomId = () => ctx?.view()?.room?.id || null;
function save() {
  held = st || (held && held.room !== roomId() ? held : null); // จบในห้องนี้ = ลบ · ของห้องอื่นยังเก็บไว้
  try { held ? localStorage.setItem(KEY, JSON.stringify(held)) : localStorage.removeItem(KEY); } catch {}
}

const now = () => Date.now();
const elapsed = s => Math.max(0, (s.pausedAt || now()) - s.since - (s.pausedMs || 0));
/** สิ่งที่เพื่อนเห็น: since = เวลาเริ่มที่หักช่วงพักแล้ว → เพื่อนคำนวณเวลาเองได้โดยไม่ต้องส่งทุกวินาที · av = ไมค์/กล้อง/จอเปิดอยู่ไหม (ขึ้นป้ายที่ที่นั่ง) */
const meta = () => st ? { study: { what: st.what || '', subject: st.subject || '', card: st.card || null, since: st.since + (st.pausedMs || 0), paused: !!st.pausedAt, av: { m: micLive(), c: !!av.cam, s: !!av.scr, mu: !!av.mic && muted, d: deaf } } } : {};
const clock = ms => { const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : String(mm)) + ':' + String(ss).padStart(2, '0'); };
const short = ms => { const m = Math.floor(ms / 60e3); return m < 60 ? tr`${m} น.` : tr`${Math.floor(m / 60)} ชม. ${m % 60} น.`; };
const member = id => !!id && !!ctx?.view()?.members.some(m => m.id === id);
const nameOf = id => id === ctx?.me() ? tr`คุณ` : ctx?.view()?.members.find(m => m.id === id)?.name || tr`เพื่อน`;

/** room.js เรียกครั้งแรกที่มีห้อง: ช่องสด · ข้อมูลห้อง · ตัวช่วยเรียกหลังบ้าน */
export function attachStudy(c) {
  ctx = c;
  const id = roomId();
  if (st && st.room !== id) { if (open) closeRoom(); st = null; }
  if (!st && held?.room === id) st = held;
  if (!bar) {
    bar = h('div', { id: 'study-bar', hidden: true });
    document.body.append(bar);
    addEventListener('hashchange', paint);
    new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['class'] }); // หลบตอนดูโน้ต
  }
  ctx.live().track(meta());
  paint();
}
/** มีคนเข้า/ออก/เปลี่ยนสถานะ หรือห้องโหลดใหม่ */
export function studyChanged() {
  // ช่องสดเพิ่งต่อได้ (เปิดแอป/ต่อใหม่หลังหลุด) → ทักคนที่นั่งอยู่อีกรอบ: cast ตอนช่องปิดจะหายเงียบ
  const c = !!ctx?.live().connected();
  if (c && !wasConn && seated()) { hello(); if (myPic) castPic(); }
  wasConn = c;
  paint(); if (open) drawRoom();
}
/** เหตุการณ์จากเพื่อนในช่องสด: อีโมจิ · รูป · สัญญาณไมค์/กล้อง */
export function studyCast(event, p) {
  if (!p || typeof p !== 'object') return;
  if (event === 'cheer') return gotCheer(p);
  if (event === 'stpic') return gotPic(p);
  if (event === 'strtc') return gotSig(p).catch(e => console.warn('study rtc', e));
}

function people() {
  const v = ctx?.view(); if (!v) return [];
  const live = ctx.live().online(), me = ctx.me();
  const list = [];
  if (st) { const m = v.members.find(x => x.id === me) || { id: me, name: tr`ฉัน` }; list.push({ ...m, me: true, study: meta().study }); }
  for (const [id, mt] of live) if (id !== me && mt?.study && !isBlocked(id)) { const m = v.members.find(x => x.id === id); if (m) list.push({ ...m, study: mt.study }); }
  return list;
}
const others = () => people().filter(p => !p.me);

/* ---------------------------------------------------------------- แถบเหนือเมนูล่าง */
function paint() {
  if (!bar || !ctx) return;
  const onRoom = /^#\/?room(\/|$)/.test(location.hash) && !/^#\/?room\/set$/.test(location.hash), // 0.51 หน้าตั้งค่าห้องไม่ต้องมีแถบชวนนั่ง
    noteMode = document.body.classList.contains('note-mode');
  // 0.36 แถบลอยขึ้นเฉพาะตอน "มีคนนั่งอยู่จริง" (ฉันนั่ง หรือเพื่อนนั่งในหน้าห้อง) — ตอนว่างใช้ปุ่ม "อ่านด้วยกัน" ในแถวทางลัดของห้องแทน ไม่ลอยทับการ์ด
  const show = !!ctx.view() && !noteMode && !open && (st || (onRoom && ctx.view().room?.kind !== 'club' && others().length > 0)); // 0.32 ชมรมไม่มีอ่านด้วยกัน
  bar.hidden = !show;
  document.body.classList.toggle('has-study-bar', show);
  if (!show) return;
  const ps = others();
  const faces = h('span.sb-faces', ps.slice(0, 3).map(p => ctx.face(p, 26, false)));
  if (st) {
    const C = 2 * Math.PI * 14, part = (elapsed(st) % (25 * 60e3)) / (25 * 60e3);
    const sub = micLive() || av.scr ? [micLive() && tr`ไมค์เปิดอยู่`, av.scr && tr`แชร์จออยู่`].filter(Boolean).join(' · ') : ps.length ? tr`อ่านอยู่กับเพื่อน ${ps.length} คน` : tr`อ่านอยู่ · ยังไม่มีเพื่อนมานั่ง`;
    // 0.57.23 เดินทุกวินาที = เปลี่ยนแค่ตัวเลขกับวงแหวน (เดิมสร้างปุ่มใหม่ทุกวินาที กดตรงจังหวะพอดีแล้วปุ่มหลุด)
    const off = (C * (1 - part)).toFixed(1), sig = [roomId(), st.pausedAt ? 1 : 0, sub, micLive() || av.scr ? 1 : 0].join('|');
    if (bar.dataset.sig === sig && bar.firstChild) { const n = bar.querySelector('.num'), t = st.pausedAt ? tr`พักอยู่` : clock(elapsed(st)); if (n.textContent !== t) n.textContent = t; bar.querySelector('circle.on').setAttribute('stroke-dashoffset', off); return; }
    bar.dataset.sig = sig;
    put(bar, h('button.sb-main', { onclick: openRoom, 'aria-label': tr`เปิดห้องอ่าน · ${sub}` }, // 0.57.22 เหลืออันเล็ก (เจ้าของ) ข้อความย่อยอยู่ในชื่อปุ่มสำหรับโปรแกรมอ่านจอ
      h('span.sb-ring', { html: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14"/><circle class="on" cx="16" cy="16" r="14" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - part)).toFixed(1)}"/></svg>` }),
      h('span.sb-t', h('b.num', st.pausedAt ? tr`พักอยู่` : clock(elapsed(st))), h('small' + (micLive() || av.scr ? '.live' : ''), sub))),
      // ย่อห้องแล้วไมค์/จอยังเปิด → ปุ่มแดงปิดได้ในแตะเดียว (ไม่ต้องเปิดห้องกลับไป)
      micLive() || av.scr ? h('button.sb-live', { onclick: () => { setAv('mic', false); setAv('scr', false); }, 'aria-label': tr`ปิดไมค์และหยุดแชร์จอ`, html: ic('mic') }) : '',
      h('button.sb-pause', { onclick: togglePause, 'aria-label': st.pausedAt ? tr`อ่านต่อ` : tr`พัก`, html: ic(st.pausedAt ? 'play' : 'pause') }));
  } else {
    bar.dataset.sig = '';
    put(bar, h('button.sb-main', { onclick: pickWhat, 'aria-label': tr`อ่านด้วยกัน เข้าไปนั่ง` },
      ps.length ? faces : h('span.sb-ico', { html: ic('clock') }),
      h('span.sb-t', h('b', tr`อ่านด้วยกัน`), h('small', ps.length ? tr`${ps.length} คนนั่งอ่านอยู่` : tr`ยังไม่มีใครนั่ง · เริ่มเป็นคนแรก`))),
      h('button.sb-go', { onclick: pickWhat }, tr`เข้าไปนั่ง`));
  }
}
setInterval(() => {
  if (st && !st.pausedAt) { if (open) drawClock(); else paint(); }
  // ช่องสดเพิ่งต่อกลับ (สลับแอป/เลือกรูปบนมือถือ = ช่องปิดชั่วคราว) → ทักใหม่ + ส่งรูปที่แชร์อยู่อีกรอบ
  //   เช็กตรงนี้ด้วย: live.js แจ้ง presence ก่อนตั้งสถานะ "หลุด" → studyChanged อาจไม่เห็นช่วงที่หลุด
  const c = !!ctx?.live().connected();
  if (c && !wasConn && seated()) { hello(); if (myPic) castPic(); }
  wasConn = c;
}, 1000);

/* ---------------------------------------------------------------- เริ่ม / พัก / เสร็จ */
function pickWhat() {
  const v = ctx.view(); if (!v) return;
  const cards = v.cards.filter(c => (c.state || 'live') === 'live' && c.status !== 'done');
  const go = c => { closeModal(); setTimeout(() => start(c), 280); };
  // 0.53.69 เจ้าของ: "เพิ่มขนาดทุกอย่าง ปรับตามมือถือ/ไอแพด" → การ์ดใหญ่ มีไอคอน + วันส่ง (สีตามเวลาที่เหลือ) · ไอแพด = 2 คอลัมน์
  const tone = c => { if (!c.due_date) return ''; const n = Math.round((Date.parse(c.due_date + 'T00:00:00') - new Date().setHours(0, 0, 0, 0)) / 864e5);
    return n < 0 ? ['late', tr`เลยกำหนด`] : n === 0 ? ['today', tr`ส่งวันนี้`] : n === 1 ? ['soon', tr`ส่งพรุ่งนี้`] : n <= 2 ? ['soon', tr`อีก ${n} วัน`] : n <= 7 ? ['week', tr`อีก ${n} วัน`] : ['later', tr`อีก ${n} วัน`]; };
  const item = (c, i) => { const t = c ? tone(c) : ''; return h('button.sb-item' + (c ? '' : '.free'), { type: 'button', 'data-due': t ? t[0] : null, style: { '--i': i }, onclick: () => go(c) },
    h('span.sb-iic', { 'aria-hidden': 'true', html: ic(c ? 'tasks' : 'clock') }),
    h('span.sb-itx', h('b', c ? c.title : tr`อ่านทบทวน / ไม่ระบุงาน`),
      h('small', c ? [c.subject || tr`ไม่ระบุวิชา`, c.status === 'doing' ? tr`กำลังทำ` : ''].filter(Boolean).join(' · ') : tr`จับเวลาอย่างเดียว ไม่ผูกกับการ์ด`)),
    t ? h('span.sb-due', t[1]) : '',
    h('span.chev', { 'aria-hidden': 'true', html: ic('right') })); };
  openModal({ title: tr`อ่านอะไรอยู่?`, label: tr`เลือกงานที่จะทำ`, body: h('div.sb-pick',
    h('p.sb-lead', tr`เพื่อนในห้องจะเห็นว่าคุณนั่งทำอะไรอยู่ ส่วนไมค์และกล้องปิดไว้จนกว่าคุณจะกดเปิด`),
    h('div.sb-grid', cards.map(item), item(null, cards.length))) });
}
/** 0.36 ปุ่มในแถวทางลัดของห้อง: นั่งอยู่กี่คน · ฉันนั่งอยู่ไหม */
export function studyInfo() { return { me: !!st, n: ctx ? others().length : 0 }; }
export function studyOpen() { if (!ctx) return; if (st) return openRoom(); pickWhat(); }
/** 0.31 การ์ดพระเอก "ทำด้วยกัน" → เข้าห้องอ่านพร้อมงานนั้นเลย (นั่งอยู่แล้ว = เปิดห้องอ่าน) */
export function studyStart(card) { if (!ctx) return; if (st) return openRoom(); start(card); }
function start(card) {
  st = { room: ctx.view().room.id, card: card?.id || null, what: card?.title || tr`อ่านทบทวน`, subject: card?.subject || '', since: now(), pausedMs: 0, pausedAt: 0 };
  save(); ctx.live().track(meta());
  if (card && card.status === 'todo') ctx.setCard(card, 'doing');
  hello();
  openRoom();
}
function togglePause() {
  if (!st) return;
  if (st.pausedAt) { st.pausedMs += now() - st.pausedAt; st.pausedAt = 0; } else st.pausedAt = now();
  save(); ctx.live().track(meta()); paint(); if (open) drawRoom();
}
async function finish(done) {
  if (!st) return;
  const s = st, card = s.card && ctx.view()?.cards.find(c => c.id === s.card);
  stopAll(); // ลุกจากโต๊ะ = ปิดไมค์/กล้อง/จอ เลิกแชร์รูป ตัดการต่อทุกคน
  st = null; save(); ctx.live().track({}); closeRoom();
  if (done && card) await ctx.setCard(card, 'done');
  toast(tr`${done ? tr`เก่งมาก! ` : ''}วันนี้นั่ง${done ? tr`ทำ` : tr`อ่าน`}ไป ${short(elapsed(s))}`);
  paint();
}

/* ---------------------------------------------------------------- ห้องอ่าน (เต็มจอ) */
function openRoom() {
  if (!st || open) return;
  open = true;
  overlay = h('section', { id: 'study', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`ห้องอ่านด้วยกัน`,
    ondragover: e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); overlay?.classList.add('drop'); } },
    ondragleave: e => { if (e.target === overlay) overlay.classList.remove('drop'); },
    ondrop: e => { e.preventDefault(); overlay?.classList.remove('drop'); const f = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/')); if (f) sharePic(f); } });
  document.body.append(overlay);
  document.addEventListener('paste', onPaste);
  document.addEventListener('keydown', onKey);
  drawRoom(); paint();
  requestAnimationFrame(() => overlay?.classList.add('show'));
  pushBack({ study: 1 });
}
function closeRoom(fromPop = false) {
  if (!open) return;
  open = false; focus = null; whoFor = devFor = permFor = null;
  document.removeEventListener('paste', onPaste);
  document.removeEventListener('keydown', onKey);
  if (!fromPop) dropBack('study');
  // ย่อแล้วมองไม่เห็นว่าใครดูอยู่ → ปิดกล้องให้ (ไมค์/จอยังเปิดได้ มีปุ่มแดงบนแถบให้ปิด)
  if (av.cam && st) { setAv('cam', false); toast(tr`ปิดกล้องให้แล้วตอนย่อห้อง`); }
  const el = overlay; overlay = null; stage = null;
  el?.classList.remove('show'); setTimeout(() => el?.remove(), 260);
  paint();
}
onBack(() => { if (!open) return false; closeRoom(true); return true; });

const marks = a => a && (a.m || a.c || a.s || a.mu || a.d) ? h('span.st-marks', { 'aria-hidden': 'true' },
  a.m ? h('i', { html: ic('mic') }) : a.mu ? h('i.off', { html: SVG.micOff }) : '', a.d ? h('i.off', { html: SVG.deafOff }) : '',
  a.c ? h('i', { html: SVG.cam }) : '', a.s ? h('i', { html: SVG.scr }) : '') : '';
function seat(p) {
  if (!p) return h('div.st-seat.empty', h('i'), h('small', trc('seat', 'ว่าง')));
  const s = p.study, label = s.paused ? trc('state', 'พัก') : short(now() - s.since);
  const a = s.av, said = [a?.m && tr`เปิดไมค์`, a?.mu && tr`ปิดไมค์อยู่`, a?.d && tr`ปิดหูฟังอยู่`, a?.c && tr`เปิดกล้อง`, a?.s && tr`แชร์จอ`, mutedU.has(p.id) && tr`ปิดเสียงไว้`].filter(Boolean).join(' · ');
  const inner = [h('span.st-face' + (talking.has(p.id) ? '.talk' : ''), ctx.face(p, matchMedia('(min-width: 700px)').matches ? 68 : 52, false), marks(a), mutedU.has(p.id) ? h('span.st-muted', { html: SVG.micOff }) : ''),
    h('b', p.me ? tr`ฉัน` : p.name), h('small', label), h('span.st-what', s.what || '')];
  // แตะเพื่อน = ปิดเสียง/ซ่อนภาพของคนนั้น (เฉพาะในเครื่องเรา)
  return p.me ? h('div.st-seat.me' + (s.paused ? '.paused' : ''), { 'data-id': p.id, 'data-fk': 'p' + p.id }, inner)
    : h('button.st-seat' + (s.paused ? '.paused' : ''), { type: 'button', 'data-id': p.id, 'data-fk': 'p' + p.id, 'aria-label': tr`${p.name}${said ? ' · ' + said : ''} · ตัวเลือก`, onclick: () => { whoFor = p.id; drawWho(); } }, inner);
}
const AV = { mic: [tr`ไมค์`, 'mic'], cam: [tr`กล้อง`, 'cam'], scr: [tr`แชร์จอ`, 'scr'] };
const canScreen = () => !!navigator.mediaDevices?.getDisplayMedia && !matchMedia('(pointer: coarse) and (max-width: 820px)').matches;
const canMedia = () => !!navigator.mediaDevices?.getUserMedia && typeof RTCPeerConnection === 'function';
const drawRoom = () => { if (overlay && st) glide(overlay, roomNow); };
function roomNow() {
  if (!overlay || !st) return;
  const ps = people(), n = Math.max(6, ps.length + (ps.length % 2 ? 1 : 2)); // มีที่ว่างเหลือเสมอ
  const seats = Array.from({ length: Math.min(n, 10) }, (_, i) => ps[i] || null);
  const left = seats.filter((_, i) => i % 2 === 0), right = seats.filter((_, i) => i % 2 === 1);
  const v = ctx.view(), live = micLive(), on = [live && tr`ไมค์เปิด`, av.cam && tr`กล้องเปิด`, av.scr && tr`กำลังแชร์จอ`, deaf && tr`ปิดหูฟังอยู่`].filter(Boolean);
  const btn = (k, cls, label, aria, icon, onclick, pressed) => h('button.st-avb' + cls, { type: 'button', 'aria-pressed': String(!!pressed), disabled: busyAv.has(k), onclick, 'aria-label': aria },
    h('span.ico', { html: icon }), h('small', label));
  const dev = k => av[k] ? h('button.st-dev', { type: 'button', 'aria-label': tr`เลือก` + sp + low(AV[k][0]), onclick: () => devSheet(k), html: ic('down') }) : '';
  const avBtn = k => k === 'mic'
    ? h('div.st-avg', btn('mic', live ? '.on' : av.mic ? '.mute' : '', live ? tr`ไมค์เปิด` : av.mic ? tr`ปิดไมค์อยู่` : tr`ไมค์`,
      live ? tr`ปิดไมค์ (Ctrl+Shift+M)` : tr`เปิดไมค์ (Ctrl+Shift+M)`, live ? ic('mic') : SVG.micOff, micPress, live), dev('mic'))
    : k === 'deaf'
      ? btn('deaf', deaf ? '.mute' : '', deaf ? tr`ไม่ได้ยินอยู่` : tr`หูฟัง`, deaf ? tr`เปิดเสียงเพื่อน (Ctrl+Shift+D)` : tr`ปิดเสียงเพื่อนทั้งหมด (Ctrl+Shift+D)`,
        deaf ? SVG.deafOff : SVG.deaf, () => setDeaf(!deaf), deaf)
      : h('div.st-avg', btn(k, av[k] ? '.on' : '', AV[k][0], trc('sw', (av[k] ? 'ปิด' : 'เปิด') + (k === 'cam' ? 'กล้อง' : 'แชร์จอ')), SVG[AV[k][1]], () => setAv(k, !av[k]), av[k]), k === 'cam' ? dev('cam') : '');
  stage ||= h('div.st-stage');
  put(overlay,
    whoFor ? whoSheet() : devFor ? devView() : permFor ? permView() : '', // ลูกตัวแรก: ตัวสุดท้ายของห้องต้องเป็นปุ่มล่าง (จัดกลางจอแนวตั้ง)
    h('div.st-top',
      h('button.st-min', { type: 'button', onclick: () => closeRoom(), 'aria-label': tr`ย่อห้องอ่าน (ยังนั่งอยู่ เวลายังเดิน)` }, h('span.st-min-i', { html: ic('down') }), h('span', tr`ย่อ`)),
      h('span.st-room', h('b', v.room.name), h('small', tr`${ps.length} คน`))),
    on.length ? h('div.st-on', { role: 'status' }, on.map(t => h('span', h('i'), t))) : '',
    h('div.st-head', h('small', [st.subject, st.what].filter(Boolean).join(' · ')), h('b.num', { id: 'st-clock' }, st.pausedAt ? tr`พักอยู่` : clock(elapsed(st)))),
    stage,
    h('div.st-table' + (left.length > 3 ? '.many' : ''), { style: { '--rows': left.length } }, h('div.st-side', left.map(seat)), h('div.st-desk', { 'aria-hidden': 'true' }, seats.map(() => h('i'))), h('div.st-side', right.map(seat))),
    h('div.st-cheer', { role: 'group', 'aria-label': tr`ส่งอีโมจิให้ทุกคนในห้อง` }, EMOJI.map(e => h('button', { type: 'button', 'aria-label': trc('send', 'ส่ง') + ' ' + e, onclick: () => cheer(e) }, h('span.em', { 'aria-hidden': 'true' }, e)))),
    h('div.st-av', canMedia() ? [avBtn('mic'), avBtn('deaf'), avBtn('cam'), avBtn('scr')] : '',
      h('button.st-avb' + (myPic ? '.on' : ''), { type: 'button', onclick: () => myPic ? unsharePic() : pickPic(), 'aria-label': myPic ? tr`เลิกแชร์รูป` : tr`ส่งรูปให้ทุกคนในห้องเห็น` },
        h('span.ico', { html: ic('img') }), h('small', myPic ? tr`เลิกแชร์รูป` : trc('act', 'ส่งรูป')))),
    h('div.st-btns',
      h('button.st-b', { onclick: togglePause }, st.pausedAt ? tr`อ่านต่อ` : tr`พัก`),
      h('button.st-b.p', { onclick: () => finish(true) }, st.card ? tr`เสร็จแล้ว` : tr`เลิกอ่าน`)),
    st.card ? h('button.st-leave', { onclick: () => finish(false) }, tr`ลุกจากโต๊ะ (งานยังไม่เสร็จ)`) : '');
  drawStage();
}
function drawClock() { const el = overlay?.querySelector('#st-clock'); if (el && st) el.textContent = st.pausedAt ? tr`พักอยู่` : clock(elapsed(st)); }

/* ---------------------------------------------------------------- อีโมจิ (ทุกคนในห้องเห็นลอยขึ้น) */
let lastCheer = 0;
const flying = new Map(); // คนส่ง → จำนวนที่ลอยอยู่ (กันใครกดรัวจนเต็มจอ)
function cheer(e) {
  const t = now(); if (t - lastCheer < 250) return; lastCheer = t;
  ctx.live().cast('cheer', { from: ctx.me(), e });
  float(ctx.me(), e);
}
function gotCheer(p) {
  if (!EMOJI.includes(p.e) || !member(p.from) || isBlocked(p.from)) return; // คนนอกห้อง/คนที่บล็อก/อีโมจินอกชุด = ไม่แสดง
  float(p.from, p.e);
}
function float(id, e) {
  if (!overlay || (flying.get(id) || 0) >= 6) return;
  const at = overlay.querySelector(`.st-seat[data-id="${CSS.escape(id)}"] .st-face`) || overlay.querySelector('.st-cheer');
  const r = at.getBoundingClientRect(), mine = id === ctx.me();
  const x = at.classList.contains('st-cheer') ? r.left + r.width * (.2 + Math.random() * .6) : r.left + r.width / 2;
  const el = h('span.st-float', { 'aria-hidden': 'true', style: { left: x + 'px', top: r.top + 'px', '--dx': Math.round(Math.random() * 60 - 30) + 'px' } },
    h('span.e', e), mine ? '' : h('small', nameOf(id)));
  flying.set(id, (flying.get(id) || 0) + 1);
  document.body.append(el); // ไม่ใส่ใน overlay: ห้องวาดใหม่ทุกครั้งที่มีคนเข้า/ออก อีโมจิที่ลอยอยู่จะหายกลางทาง
  setTimeout(() => { el.remove(); flying.set(id, Math.max(0, (flying.get(id) || 1) - 1)); }, 2200);
}

/* ---------------------------------------------------------------- รูป (วาง · ลาก · เลือก) → ทุกคนที่นั่งอยู่เห็น
   ส่งผ่าน broadcast ทั้งรูปในข้อความเดียว: ย่อเป็น JPEG ไม่เกิน ~190 KB (Supabase ฟรี จำกัดข้อความละ 256 KB) · ไม่เก็บที่ไหน ลุกจากโต๊ะ = หาย */
const PIC_MAX = 190e3, PIC_OK = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
let myPic = null, picSentAt = 0;
const pics = new Map(); // id ประจำแท็บคนส่ง → { uid, src, id }
function onPaste(e) {
  if (!open || e.target?.closest?.('input, textarea, [contenteditable]')) return;
  const f = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
  if (f) { e.preventDefault(); sharePic(f); }
}
function pickPic() {
  const inp = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = inp.files?.[0]; inp.remove(); if (f) sharePic(f); } });
  document.body.append(inp); inp.click();
}
async function shrink(file) {
  let img;
  try { img = await createImageBitmap(file); }
  catch { img = await new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('bad image')); }; i.src = u; }); }
  const W = img.width, H = img.height; let max = 1280, q = .72;
  for (let i = 0; i < 7; i++) {
    const k = Math.min(1, max / Math.max(W, H)), c = h('canvas', { width: Math.max(1, Math.round(W * k)), height: Math.max(1, Math.round(H * k)) });
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length <= PIC_MAX) { img.close?.(); return url; }
    max = Math.round(max * .8); q = Math.max(.45, q - .06);
  }
  img.close?.(); return null;
}
async function sharePic(file) {
  if (!seated()) return;
  if (!file.type.startsWith('image/') || file.size > 25e6) return toast(tr`ส่งได้เฉพาะรูป (ไม่เกิน 25 MB)`);
  let src; try { src = await shrink(file); } catch { src = null; }
  if (!src) return toast(tr`ย่อรูปนี้ไม่ได้ ลองรูปอื่น`);
  if (!seated()) return;
  myPic = { id: Math.random().toString(36).slice(2, 10), src };
  castPic();
  if (open) drawRoom();
}
function castPic() { if (myPic && seated()) { picSentAt = now(); ctx.live().cast('stpic', { from: ctx.me(), pid: PID, id: myPic.id, src: myPic.src }); } }
function unsharePic() {
  if (!myPic) return;
  ctx?.live().cast('stpic', { from: ctx.me(), pid: PID, id: myPic.id, off: 1 });
  myPic = null; if (focus === 'pic:me') focus = null;
  if (open) drawRoom();
}
function gotPic(p) {
  if (!seated() || typeof p.pid !== 'string' || p.pid === PID || !member(p.from) || isBlocked(p.from)) return;
  if (p.off) { if (pics.get(p.pid)?.id === p.id) { pics.delete(p.pid); drawStage(); } return; }
  if (typeof p.src !== 'string' || p.src.length > 260e3 || !PIC_OK.test(p.src)) return;
  pics.set(p.pid, { uid: p.from, src: p.src, id: String(p.id).slice(0, 16) });
  drawStage();
}

/* ---------------------------------------------------------------- ไมค์ · กล้อง · แชร์จอ (WebRTC mesh)
   ต่อตรงเครื่องถึงเครื่อง ไม่ผ่านเซิร์ฟเวอร์เรา · STUN ฟรีของ Google ช่วยหาทางผ่านเราเตอร์
   เน็ตมือถือบางเจ้า/เน็ตโรงเรียนต่อตรงไม่ได้ → ต้องมี TURN (เสียเงิน · เจ้าของห้องตัดสินใจ) ใส่เพิ่มใน ICE ได้เลย
   ต่อกันครั้งเดียวตอนเจอกัน: จองช่องไว้ 3 ช่องตายตัว (ไมค์ · กล้อง · จอ) แล้วเปิด/ปิดด้วย replaceTrack — ไม่ต้องตกลงกันใหม่ทุกครั้งที่กด
   (เดิมเพิ่ม/ถอดแทร็กแล้วตกลงใหม่ → Chrome ปฏิเสธ "BUNDLE header extension collision" เสียงไม่ไปถึง)
   คนที่ id แท็บน้อยกว่าเป็นคนเสนอ · ส่ง SDP ทีเดียวหลังหา candidate ครบ → ข้อความผ่านช่องสดน้อย · ใครเปิดอะไรอยู่ ส่งบอกกันเอง (t:'av') */
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const PID = (globalThis.crypto?.randomUUID?.() || String(Math.random()).slice(2) + String(now())).replace(/-/g, '').slice(0, 20); // id ประจำแท็บ (ฉันคนเดียวเปิดสองเครื่องได้)
const SLOTS = ['mic', 'cam', 'scr']; // ลำดับช่องใน SDP = ลำดับนี้เสมอ (ฝั่งรับรู้ว่าช่องไหนคืออะไรจากลำดับ)
const av = { mic: null, cam: null, scr: null }, busyAv = new Set();
// muted = ไมค์ยังจับอยู่แต่ไม่ส่งเสียง (track.enabled = false → ส่งความเงียบ) · ปิดเสียงค้าง 30 วิ = ปล่อยไมค์คืนเครื่อง (ไฟไมค์ของเครื่องดับ)
// deaf = ไม่ได้ยินใคร + ปิดไมค์ตัวเองด้วย (deafMuted = ปิดให้ตอนกดหูฟัง → เปิดหูฟังคืน = ไมค์กลับมา)
let muted = false, deaf = false, deafMuted = false, muteT = 0, devFor = null, permFor = null;
const micLive = () => !!av.mic && !muted;
const vols = new Map(); // ระดับเสียงรายคน 0–1 (เครื่องนี้เท่านั้น)
const DEV_KEY = 'sabaii-st-dev';
const devPref = () => { try { return JSON.parse(localStorage.getItem(DEV_KEY) || '{}') || {}; } catch { return {}; } };
const peers = new Map(); // id แท็บเพื่อน → { pc, uid, polite, making, tx: { mic, cam, scr }, on: { mic, cam, scr }, media }
const mutedU = new Set(), hiddenU = new Set(); // ปิดเสียง/ซ่อนภาพรายคน (เครื่องนี้เท่านั้น)
const vids = new Map(); let stage = null, focus = null, whoFor = null, wasConn = false, audioBox = null, needTap = false;
const seated = () => !!st && !!ctx?.view() && ctx.view().room.id === st.room;
const onNow = () => ({ mic: micLive(), cam: !!av.cam, scr: !!av.scr, mu: !!av.mic && muted, d: deaf });
const sig = (to, m) => ctx?.live().cast('strtc', { ...m, to, from: PID, uid: ctx.me() });
function hello(to = '*', re = 0) { if (seated() && canMedia()) sig(to, { t: 'hi', re, a: onNow() }); }
addEventListener('pagehide', () => { if (peers.size) sig('*', { t: 'bye' }); });

function peer(pid, uid) {
  let p = peers.get(pid); if (p) return p;
  const pc = new RTCPeerConnection({ iceServers: ICE });
  p = { pid, uid, pc, polite: PID > pid, making: false, tx: null, on: {}, media: {}, audio: null, failT: 0 };
  peers.set(pid, p);
  pc.onnegotiationneeded = () => negotiate(p);
  pc.ontrack = ({ track, transceiver }) => {
    const kind = SLOTS[pc.getTransceivers().indexOf(transceiver)] || (track.kind === 'audio' ? 'mic' : 'cam');
    p.media[kind] = new MediaStream([track]);
    track.onmute = track.onunmute = track.onended = () => drawStage();
    if (kind === 'mic') { playAudio(p); meter(p.pid, p.uid, p.media.mic); }
    drawStage();
  };
  pc.onconnectionstatechange = () => {
    const c = pc.connectionState;
    if (c === 'failed') { try { pc.restartIce(); } catch {} clearTimeout(p.failT); p.failT = setTimeout(() => pc.connectionState === 'failed' && drop(pid), 20e3); }
    if (c === 'closed') drop(pid); else drawStage();
  };
  if (PID < pid) { // ฉันเป็นคนเสนอ: จอง 3 ช่องตามลำดับ → negotiationneeded → ส่งข้อเสนอ
    const list = SLOTS.map(k => pc.addTransceiver(k === 'mic' ? 'audio' : 'video', { direction: 'sendrecv' }));
    bind(p, list);
  }
  return p;
}
/** ผูกช่องกับชนิด แล้วใส่แทร็กที่เปิดอยู่ตอนนี้ (ปิดอยู่ = null ไม่ส่งอะไร) */
function bind(p, list) {
  p.tx = Object.fromEntries(SLOTS.map((k, i) => [k, list[i]]));
  for (const k of SLOTS) p.tx[k]?.sender.replaceTrack(av[k]).catch(() => {});
}
const gathered = pc => pc.iceGatheringState === 'complete' ? Promise.resolve() : new Promise(ok => {
  const done = () => { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', chk); ok(); };
  const chk = () => { if (pc.iceGatheringState === 'complete') done(); };
  const t = setTimeout(done, 2500); pc.addEventListener('icegatheringstatechange', chk);
});
async function negotiate(p) {
  const pc = p.pc;
  try {
    p.making = true;
    await pc.setLocalDescription();
    await gathered(pc);
    if (pc.signalingState === 'have-local-offer') sig(p.pid, { t: 'sdp', d: pc.localDescription.toJSON() }); // ถอยไปรับข้อเสนอของอีกฝั่งแล้ว = ไม่ส่ง
  } catch (e) { console.warn('study rtc offer', e); } finally { p.making = false; }
}
const onFlags = a => a && typeof a === 'object' ? { mic: a.mic === true, cam: a.cam === true, scr: a.scr === true, mu: a.mu === true, d: a.d === true } : {};
async function gotSig(m) {
  if (!seated() || !canMedia() || typeof m.from !== 'string' || m.from === PID || (m.to !== PID && m.to !== '*')) return;
  if (!member(m.uid) || isBlocked(m.uid)) return; // คนนอกห้อง/คนที่บล็อกไว้ ไม่ต่อด้วย
  if (m.t === 'bye') return drop(m.from);
  const known = peers.get(m.from);
  if (known && known.uid !== m.uid) return; // แอบอ้างแท็บของคนอื่น
  if (m.t === 'hi') {
    if (known && ['failed', 'closed'].includes(known.pc.connectionState)) drop(m.from); // ต่อพังค้างไว้ → เริ่มใหม่
    const p = peer(m.from, m.uid); p.on = onFlags(m.a);
    // ข้อเสนอที่ส่งไปตอนอีกฝั่งหลุด (ช่องปิด = หายเงียบ) → ส่งซ้ำ
    if (p === known && !p.making && p.pc.signalingState === 'have-local-offer' && !p.pc.remoteDescription) sig(p.pid, { t: 'sdp', d: p.pc.localDescription.toJSON() });
    if (!m.re) { hello(m.from, 1); if (myPic && now() - picSentAt > 4e3) setTimeout(castPic, 600); } // คนเพิ่งมา → ทักกลับ + ส่งรูปที่แชร์อยู่ให้เห็นด้วย
    return drawStage();
  }
  if (m.t === 'av') { if (known) { known.on = onFlags(m.a); drawStage(); } return; }
  if (m.t !== 'sdp') return;
  const d = m.d;
  if (!d || !['offer', 'answer'].includes(d.type) || typeof d.sdp !== 'string' || d.sdp.length > 120e3) return;
  const p = known || peer(m.from, m.uid), pc = p.pc;
  const clash = d.type === 'offer' && (p.making || pc.signalingState !== 'stable');
  if (clash && !p.polite) return; // ชนกัน (ตอนต่อใหม่): ฝั่ง "ไม่สุภาพ" ไม่สนข้อเสนอที่เข้ามา รอคำตอบของตัวเอง
  if (d.type === 'answer' && pc.signalingState !== 'have-local-offer') return;
  await pc.setRemoteDescription(d);
  if (d.type === 'offer') {
    if (!p.tx) { // ฝั่งตอบ: ช่องมาจากข้อเสนอ → เปิดให้ส่งกลับได้ด้วย แล้วผูกชนิดตามลำดับ
      const list = pc.getTransceivers().slice(0, 3);
      list.forEach(t => { if (t.direction === 'recvonly') t.direction = 'sendrecv'; });
      bind(p, list);
    }
    await pc.setLocalDescription();
    await gathered(pc);
    if (pc.localDescription?.type === 'answer') sig(p.pid, { t: 'sdp', d: pc.localDescription.toJSON() });
  }
}
function drop(pid) {
  const p = peers.get(pid); if (!p) return;
  peers.delete(pid); clearTimeout(p.failT);
  try { p.pc.close(); } catch {}
  p.audio?.remove(); meter(pid);
  for (const key of [...vids.keys()]) if (key.startsWith(pid + ':')) vids.delete(key);
  pics.delete(pid);
  drawStage();
}
function playAudio(p) {
  if (!audioBox) { audioBox = h('div', { hidden: true, 'aria-hidden': 'true' }); document.body.append(audioBox); }
  if (!p.audio) { p.audio = h('audio', { autoplay: true }); audioBox.append(p.audio); }
  if (p.audio.srcObject !== p.media.mic) p.audio.srcObject = p.media.mic;
  p.audio.muted = deaf || mutedU.has(p.uid); p.audio.volume = vols.get(p.uid) ?? 1;
  p.audio.play().catch(() => { needTap = true; drawStage(); }); // เบราว์เซอร์กันเสียงเล่นเอง → ขึ้นปุ่ม "แตะเพื่อฟัง"
}
function unlockAudio() { needTap = false; actx?.resume().catch(() => {}); for (const p of peers.values()) p.audio?.play().catch(() => {}); drawStage(); }

async function consent(kind) {
  const k = 'sabaii-st-ok-' + kind;
  try { if (sessionStorage.getItem(k)) return true; } catch {}
  const ok = await confirmBox(kind === 'cam'
    ? { title: tr`เปิดกล้อง?`, body: tr`ทุกคนที่นั่งในห้องอ่านนี้จะเห็นภาพจากกล้องของคุณ กดปิดได้ตลอด และถ้าย่อห้อง กล้องจะปิดเอง`, ok: tr`เปิดกล้อง` }
    : { title: tr`แชร์หน้าจอ?`, body: tr`ทุกคนที่นั่งในห้องอ่านจะเห็นหน้าจอที่คุณเลือก ระวังแชท รหัสผ่าน หรือข้อมูลส่วนตัวที่อยู่บนจอ`, ok: tr`เลือกจอที่จะแชร์` });
  if (ok) try { sessionStorage.setItem(k, '1'); } catch {}
  return ok;
}
const AV_ERR = { NotAllowedError: tr`ยังไม่ได้อนุญาต เปิดสิทธิ์ไมค์/กล้องในการตั้งค่าเบราว์เซอร์`, NotFoundError: tr`ไม่พบอุปกรณ์ในเครื่องนี้`, NotReadableError: tr`อุปกรณ์ถูกแอปอื่นใช้อยู่` };
const denied = async kind => { try { return (await navigator.permissions?.query({ name: kind === 'mic' ? 'microphone' : 'camera' }))?.state === 'denied'; } catch { return false; } };
const pick = (s, kind) => { const t = s?.getTracks().find(x => x.kind === kind) || null; s?.getTracks().forEach(x => x !== t && x.stop()); return t; };
/** ขอแทร็กใหม่ · ไมค์/กล้องใช้ตัวที่เลือกไว้ (ถอดออกไปแล้ว = กลับไปใช้ตัวหลักของเครื่อง) */
async function grab(kind) {
  const md = navigator.mediaDevices;
  // 0.57.15 คมพออ่านตัวหนังสือ (ไม่เกิน 1080p · 15 เฟรม) · สลับจอ/แท็บได้ระหว่างแชร์ · ไม่ให้เลือกแท็บ SABAii เอง (ภาพซ้อนในภาพไม่รู้จบ)
  if (kind === 'scr') return pick(await md.getDisplayMedia({ video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { ideal: 10, max: 15 } }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include' }), 'video');
  const id = devPref()[kind], key = kind === 'mic' ? 'audio' : 'video';
  const base = kind === 'mic' ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    : { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { max: 15 }, ...(id ? {} : { facingMode: 'user' }) };
  const ask = dev => md.getUserMedia({ [key]: dev ? { ...base, deviceId: { exact: dev } } : base });
  let s;
  try { s = await ask(id); } catch (e) { if (!id || !['OverconstrainedError', 'NotFoundError'].includes(e?.name)) throw e; s = await ask(null); }
  return pick(s, key);
}
/** ms = เวลาตั้งแต่ขอจนโดนปฏิเสธ · แชร์จอ: คนกดยกเลิกเองใช้เวลาเสมอ · โดนปฏิเสธแทบทันที = เบราว์เซอร์/แอปไม่ยอมเปิดหน้าให้เลือกจอ
 *  (เดิมเงียบทั้งสองแบบ กดแชร์จอแล้วเหมือนไม่มีอะไรเกิดขึ้น) */
function avFail(kind, e, ms = 0) {
  if (kind === 'scr') {
    if (e?.name === 'NotAllowedError' && ms > 400 && !/system/i.test(e.message || '')) return; // กดยกเลิกตอนเลือกจอ
    if (['NotAllowedError', 'NotSupportedError', 'SecurityError', 'TypeError', 'NotReadableError'].includes(e?.name)) return permSheet('scr');
  }
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return permSheet(kind);
  toast(tr`เปิด${AV[kind][0]}ไม่ได้: ${AV_ERR[e?.name] || tr`ลองอีกครั้ง`}`);
}
/** ใส่แทร็กให้ทุกการต่อ (เปิดใหม่ หรือสลับอุปกรณ์) */
function install(kind, t) {
  av[kind] = t; t.onended = () => setAv(kind, false); // กด "หยุดแชร์" ของเบราว์เซอร์ / ถอดอุปกรณ์
  if (kind === 'mic') { t.enabled = !muted; meter('me', ctx.me(), new MediaStream([t])); }
  for (const p of peers.values()) p.tx?.[kind].sender.replaceTrack(t).catch(() => {});
}
/** บอกเพื่อนที่ต่ออยู่ (ภาพ/ป้ายขึ้นทันที) + presence + วาดใหม่ */
function announce() {
  if (peers.size) sig('*', { t: 'av', a: onNow() });
  ctx.live().track(meta()); paint(); if (open) drawRoom();
}
/** เปิด/ปิดไมค์ กล้อง หรือแชร์จอ · ปิด = หยุดแทร็กจริง (ไฟกล้อง/ไอคอนไมค์ของเครื่องดับ) แล้วถอดออกจากทุกการต่อ */
async function setAv(kind, on) {
  if (busyAv.has(kind)) return;
  if (!on) {
    const t = av[kind]; if (!t) return;
    av[kind] = null; t.onended = null; t.stop();
    for (const p of peers.values()) p.tx?.[kind].sender.replaceTrack(null).catch(() => {});
    vids.delete('me:' + kind);
    if (kind === 'mic') { muted = deafMuted = false; clearTimeout(muteT); meter('me'); }
  } else {
    if (av[kind] || !seated() || !canMedia()) return;
    if (kind === 'scr' && !canScreen()) return permSheet('scr'); // มือถือ/ไอแพด: เว็บแชร์จอสดไม่ได้ → บอกทางอื่น (เดิมซ่อนปุ่มไปเฉย ๆ)
    if (kind !== 'scr' && await denied(kind)) return permSheet(kind); // บล็อกไว้แล้ว เบราว์เซอร์จะไม่ถาม → บอกวิธีเปิดเลย
    if (kind !== 'mic' && !(await consent(kind))) return;
    busyAv.add(kind); if (open) drawRoom();
    let t = null; const t0 = now();
    try { t = await grab(kind); } catch (e) { busyAv.delete(kind); avFail(kind, e, now() - t0); } finally { busyAv.delete(kind); }
    if (!t) { if (open) drawRoom(); return; }
    if (!seated()) { t.stop(); return; } // ลุกจากโต๊ะไประหว่างรอสิทธิ์
    if (kind === 'scr') t.contentHint = 'detail';
    if (kind === 'mic') { muted = false; clearTimeout(muteT); }
    install(kind, t);
  }
  announce();
}
/** สลับไปใช้ไมค์/กล้องอีกตัว โดยไม่ปิดก่อน (เพื่อนไม่เห็นหลุด · ปิดเสียงอยู่ก็ยังปิดอยู่) */
async function swap(kind) {
  if (busyAv.has(kind) || !av[kind]) return;
  busyAv.add(kind); if (open) drawRoom();
  let t = null;
  try { t = await grab(kind); } catch (e) { avFail(kind, e); } finally { busyAv.delete(kind); }
  if (!t) { if (open) drawRoom(); return; }
  if (!av[kind] || !seated()) { t.stop(); return; }
  const old = av[kind]; old.onended = null; old.stop();
  install(kind, t); announce();
}

/* ---------------------------------------------------------------- แบบดิสคอร์ด: ปิดเสียง · หูฟัง · กำลังพูด · เลือกอุปกรณ์ */
function micPress() {
  if (deaf && (!av.mic || muted)) { deaf = deafMuted = false; applyVol(); } // เปิดไมค์ตอนปิดหูฟัง = เปิดหูฟังด้วย
  if (!av.mic) return setAv('mic', true);
  setMuted(!muted);
}
function setMuted(m) {
  if (!av.mic) return;
  muted = m; av.mic.enabled = !m; clearTimeout(muteT);
  if (m) { const mm = meters.get('me'); if (mm) mm.last = 0; } // ปิดเสียงแล้ววงเขียวหายทันที ไม่รอช่วงค้างระหว่างคำ
  if (m) muteT = setTimeout(() => { if (muted && av.mic) setAv('mic', false); }, 30e3);
  else deafMuted = false;
  announce();
}
function setDeaf(d) {
  deaf = d; applyVol();
  if (d && micLive()) { deafMuted = true; return setMuted(true); }
  if (!d && deafMuted) { deafMuted = false; if (av.mic) return setMuted(false); }
  announce();
}
function applyVol() { for (const p of peers.values()) if (p.audio) { p.audio.muted = deaf || mutedU.has(p.uid); p.audio.volume = vols.get(p.uid) ?? 1; } }
function onKey(e) {
  if (!e.ctrlKey || !e.shiftKey || e.altKey || !canMedia() || !seated()) return;
  const k = e.key.toLowerCase();
  if (k === 'm') { e.preventDefault(); micPress(); } else if (k === 'd') { e.preventDefault(); setDeaf(!deaf); }
}

// วัดระดับเสียง (ในเครื่อง ไม่ส่งอะไรเพิ่ม): ของฉัน + ของเพื่อนแต่ละแท็บ → วงเขียวรอบรูปคนที่กำลังพูด
let actx = null;
const meters = new Map(), talking = new Set();
function meter(key, uid, stream) {
  const m = meters.get(key);
  if (m && m.stream === stream) return;
  if (m) { try { m.src.disconnect(); } catch {} meters.delete(key); }
  if (!stream) return;
  try {
    actx ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    const src = actx.createMediaStreamSource(stream), an = actx.createAnalyser();
    an.fftSize = 512; src.connect(an);
    meters.set(key, { uid, stream, src, an, buf: new Uint8Array(an.fftSize), last: 0 });
  } catch {}
}
setInterval(() => {
  if (!meters.size && !talking.size) return;
  if (actx?.state === 'suspended') actx.resume().catch(() => {});
  const t = now(), next = new Set();
  for (const m of meters.values()) {
    m.an.getByteTimeDomainData(m.buf);
    let sum = 0; for (const x of m.buf) sum += (x - 128) ** 2;
    if (Math.sqrt(sum / m.buf.length) > 4) m.last = t; // ~ -30 dBFS: เสียงพูด ไม่ใช่เสียงพัดลม
    if (t - m.last < 400) next.add(m.uid); // ค้างไว้นิดหน่อย วงไม่กะพริบระหว่างคำ
  }
  if (next.size === talking.size && [...next].every(x => talking.has(x))) return;
  talking.clear(); next.forEach(x => talking.add(x));
  overlay?.querySelectorAll('.st-seat[data-id]').forEach(el => el.querySelector('.st-face')?.classList.toggle('talk', talking.has(el.dataset.id)));
}, 100);

const pop = (label, close, ...kids) => h('div.st-pop', { onclick: e => { if (e.target === e.currentTarget) close(); } },
  h('div.st-popbox', { role: 'dialog', 'aria-label': label }, ...kids));
async function devSheet(kind) {
  let list = [];
  try { list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === (kind === 'mic' ? 'audioinput' : 'videoinput') && d.deviceId); } catch {}
  if (!open) return;
  devFor = { kind, list }; drawWho();
}
function devView() {
  const { kind, list } = devFor, cur = av[kind]?.getSettings?.().deviceId, close = () => { devFor = null; drawRoom(); };
  return pop(kind === 'mic' ? tr`เลือกไมค์` : tr`เลือกกล้อง`, close, h('b', kind === 'mic' ? tr`เลือกไมค์` : tr`เลือกกล้อง`), h('small', tr`จำไว้ในเครื่องนี้`),
    list.length ? list.map((d, i) => h('button', { type: 'button', 'aria-pressed': String(d.deviceId === cur), onclick: () => useDevice(kind, d.deviceId) },
      h('span', { html: d.deviceId === cur ? ic('check') : kind === 'mic' ? ic('mic') : SVG.cam }), d.label || `${AV[kind][0]} ${i + 1}`)) : h('p.st-how', tr`ไม่พบอุปกรณ์อื่นในเครื่องนี้`),
    h('button.cancel', { type: 'button', onclick: close }, tr`ปิด`));
}
async function useDevice(kind, id) {
  devFor = null;
  const p = devPref(); p[kind] = id; try { localStorage.setItem(DEV_KEY, JSON.stringify(p)); } catch {}
  if (av[kind] && av[kind].getSettings?.().deviceId !== id) await swap(kind); else drawRoom();
}
function permSheet(kind) {
  if (!open) return toast(kind === 'scr' ? tr`เบราว์เซอร์นี้แชร์จอไม่ได้ ลองเปิดใน Chrome หรือ Edge บนคอม` : tr`ยังใช้${kind === 'mic' ? tr`ไมค์` : tr`กล้อง`}ไม่ได้ ต้องอนุญาตในการตั้งค่าก่อน`);
  whoFor = devFor = null; permFor = kind; drawWho();
}
/** แชร์จอไม่ได้ที่นี่: บอกเหตุผล + ทางที่ทำได้เลย (ส่งภาพหน้าจอ · เปิดใน Chrome/Edge) */
function screenHelp() {
  const close = () => { permFor = null; drawRoom(); }, phone = !canScreen();
  return pop(tr`แชร์จอจากที่นี่ไม่ได้`, close, h('b', phone ? tr`มือถือและไอแพดแชร์จอสดไม่ได้` : tr`เบราว์เซอร์นี้ไม่ยอมให้แชร์จอ`),
    h('p.st-how', phone ? tr`เปิดห้องอ่านใน Chrome หรือ Edge บนคอมพิวเตอร์ แล้วกดแชร์จอ หรือส่งเป็นภาพหน้าจอจากเครื่องนี้ก็ได้`
      : tr`เปิดลิงก์ห้องนี้ใน Chrome หรือ Edge แล้วกดแชร์จออีกครั้ง ถ้าใช้ Mac ให้อนุญาต "การบันทึกหน้าจอ" ในการตั้งค่าระบบก่อน`),
    h('button', { type: 'button', onclick: () => { permFor = null; drawRoom(); pickPic(); } }, h('span', { html: ic('img') }), h('i.st-l', tr`ส่งภาพหน้าจอแทน`, h('small', phone ? tr`เลือกภาพที่แคปไว้` : tr`หรือกด Win + Shift + S แล้ววาง (Ctrl + V) ในห้องนี้`))),
    h('button', { type: 'button', onclick: async e => { if (!await copyText(location.origin + location.pathname + '#/room', e.currentTarget)) toast(tr`คัดลอกไม่ได้`); } }, h('span', { html: ic('link') }), tr`คัดลอกลิงก์ไปเปิดในคอม`),
    phone ? '' : h('button', { type: 'button', onclick: () => { permFor = null; drawRoom(); setAv('scr', true); } }, h('span', { html: SVG.scr }), tr`ลองอีกครั้ง`),
    h('button.cancel', { type: 'button', onclick: close }, tr`ปิด`));
}
function permView() {
  if (permFor === 'scr') return screenHelp();
  const kind = permFor, what = kind === 'mic' ? tr`ไมโครโฟน` : tr`กล้อง`, close = () => { permFor = null; drawRoom(); };
  const how = isNative ? tr`เปิด "ตั้งค่า" ของเครื่อง › แอป › SABAii › สิทธิ์ › ${what} แล้วเลือก "อนุญาต" จากนั้นกลับมากด "ลองอีกครั้ง"`
    : tr`แตะไอคอนแม่กุญแจ (หรือ ⓘ) หน้าช่องที่อยู่เว็บ › ${what} แล้วเลือก "อนุญาต" จากนั้นกด "ลองอีกครั้ง"`;
  return pop(tr`ยังใช้${what}ไม่ได้`, close, h('b', tr`ยังใช้${what}ไม่ได้`), h('small', tr`เครื่องนี้ยังไม่อนุญาตให้ SABAii ใช้${what}`), h('p.st-how', how),
    h('button', { type: 'button', onclick: () => { permFor = null; drawRoom(); setAv(kind, true); } }, h('span', { html: kind === 'mic' ? ic('mic') : SVG.cam }), tr`ลองอีกครั้ง`),
    h('button.cancel', { type: 'button', onclick: close }, tr`ปิด`));
}
function stopAll() {
  for (const k of ['mic', 'cam', 'scr']) { const t = av[k]; if (t) { t.onended = null; t.stop(); av[k] = null; } }
  muted = deaf = deafMuted = false; clearTimeout(muteT); devFor = permFor = null;
  for (const k of [...meters.keys()]) meter(k);
  unsharePic();
  if (peers.size) sig('*', { t: 'bye' });
  for (const pid of [...peers.keys()]) drop(pid);
  pics.clear(); vids.clear(); focus = null; whoFor = null; talking.clear();
}

/* ---------------------------------------------------------------- เวที: จอ · รูป · กล้อง (อัปเดตแยกจากทั้งห้อง วิดีโอไม่กระตุก) */
const live = s => !!s?.getVideoTracks().some(t => t.readyState === 'live');
function vid(key, stream, mirror) {
  let v = vids.get(key);
  if (!v) { v = h('video', { autoplay: true, playsInline: true, muted: true }); v.muted = true; vids.set(key, v); }
  if (v.srcObject !== stream) v.srcObject = stream;
  v.classList.toggle('mirror', !!mirror);
  return v;
}
let meStreams = {};
const meStream = k => { const t = av[k]; if (!t) return null; if (meStreams[k]?.getTracks()[0] !== t) meStreams[k] = new MediaStream([t]); return meStreams[k]; };
function tiles() {
  const out = [];
  if (av.scr) out.push({ key: 'me:scr', uid: ctx.me(), big: 1, share: SVG.scr, label: tr`คุณกำลังแชร์จอ`, sub: tr`ทุกคนที่นั่งอยู่เห็นจอนี้`, media: vid('me:scr', meStream('scr')), mine: () => setAv('scr', false), stop: tr`หยุดแชร์` });
  if (myPic) out.push({ key: 'pic:me', uid: ctx.me(), big: 1, share: ic('img'), label: tr`รูปที่คุณแชร์`, sub: tr`ทุกคนที่นั่งอยู่เห็นรูปนี้`, media: h('img', { src: myPic.src, alt: tr`รูปที่คุณแชร์` }), mine: unsharePic, stop: tr`เลิกแชร์` });
  for (const p of peers.values()) if (p.on.scr && !hiddenU.has(p.uid) && live(p.media.scr)) out.push({ key: p.pid + ':scr', big: 1, share: SVG.scr, uid: p.uid, label: tr`จอของ ` + nameOf(p.uid), sub: tr`กำลังแชร์สด`, media: vid(p.pid + ':scr', p.media.scr) });
  for (const [pid, x] of pics) if (!hiddenU.has(x.uid)) out.push({ key: 'pic:' + pid, big: 1, share: ic('img'), uid: x.uid, label: tr`รูปจาก ` + nameOf(x.uid), sub: tr`แตะรูปเพื่อดูเต็มจอ`, media: h('img', { src: x.src, alt: tr`รูปจาก ` + nameOf(x.uid) }) });
  if (av.cam) out.push({ key: 'me:cam', uid: ctx.me(), label: tr`คุณ`, media: vid('me:cam', meStream('cam'), true), mine: () => setAv('cam', false), stop: tr`ปิดกล้อง` });
  for (const p of peers.values()) if (p.on.cam && !hiddenU.has(p.uid) && live(p.media.cam)) out.push({ key: p.pid + ':cam', uid: p.uid, label: nameOf(p.uid), media: vid(p.pid + ':cam', p.media.cam) });
  return out;
}
const drawStage = () => { if (overlay && stage) glide(overlay, stageNow); };
function stageNow() {
  if (!stage || !overlay) return;
  const ts = tiles();
  if (focus && !ts.some(t => t.key === focus)) focus = null;
  const failed = [...peers.values()].filter(p => p.pc.connectionState === 'failed' && !isBlocked(p.uid));
  const big = t => { focus = focus === t.key ? null : t.key; drawStage(); };
  // 0.57.15 จอ/รูปที่แชร์: แถบหัวบอกว่าใครแชร์ ใครเห็น + ปุ่มอยู่ข้างบน · ภาพสูงตามสัดส่วนจริง (เดิมกรอบ 4:3 ตายตัว เหลือแถบดำโล่งใต้ภาพ)
  const share = t => h('figure.st-share' + (focus === t.key ? '.full' : ''), { key: t.key },
    h('figcaption', h('span.st-si' + (t.mine ? '.me' : ''), { 'aria-hidden': 'true', html: t.share }), h('span.st-st', h('b', t.label), h('small', t.sub)),
      h('button.st-sz', { type: 'button', 'aria-label': focus === t.key ? tr`ย่อภาพ` : tr`ดูเต็มจอ`, onclick: () => big(t), html: focus === t.key ? ic('close') : SVG.full }),
      t.mine ? h('button.st-stop', { type: 'button', onclick: t.mine }, t.stop)
        : h('button.st-sz', { type: 'button', 'aria-label': tr`ซ่อนภาพของ ` + nameOf(t.uid), html: ic('eyeoff'), onclick: () => hide(t) })),
    h('button.st-smedia', { type: 'button', 'aria-label': (focus === t.key ? tr`ย่อ ` : tr`ขยาย `) + t.label, onclick: () => big(t) }, t.media));
  const hide = t => { hiddenU.add(t.uid); toast(tr`ซ่อนภาพของ ${nameOf(t.uid)} แล้ว · แตะที่นั่งเพื่อแสดงอีกครั้ง`); drawStage(); };
  const tile = t => t.share ? share(t) : h('figure.st-tile' + (t.big ? '.big' : '') + (t.key.endsWith(':cam') ? '.cam' : '') + (focus === t.key ? '.full' : ''), { key: t.key },
    h('button.st-tmedia', { type: 'button', 'aria-label': focus === t.key ? tr`ย่อภาพ` : tr`ขยาย ` + t.label, onclick: () => big(t) }, t.media),
    h('figcaption', t.label),
    t.mine ? h('button.st-tx', { type: 'button', onclick: t.mine }, t.stop)
      : h('button.st-tx.icon', { type: 'button', 'aria-label': tr`ซ่อนภาพของ ` + nameOf(t.uid), html: ic('eyeoff'), onclick: () => hide(t) }));
  put(stage,
    needTap ? h('button.st-tap', { type: 'button', onclick: unlockAudio }, h('span', { html: ic('mic') }), tr`แตะเพื่อฟังเสียงเพื่อน`) : '',
    ts.length ? h('div.st-tiles' + (ts.length === 1 ? '.one' : ''), ts.map(tile)) : '',
    failed.length ? h('p.st-fail', tr`ต่อภาพ/เสียงกับ ${failed.map(p => nameOf(p.uid)).join(', ')} ไม่ได้ (เครือข่ายปิดกั้น)`) : '');
  stage.hidden = !stage.childNodes.length;
  overlay.classList.toggle('has-full', !!focus); overlay.classList.toggle('has-stage', !stage.hidden); // มีจอ/รูป/กล้อง = โต๊ะย่อเป็นแถวเพื่อน ให้ภาพได้ที่
  for (const v of stage.querySelectorAll('video')) v.play?.().catch(() => {});
}
/** แผ่นเลือกของเพื่อนแต่ละคน: ปิดเสียง · ซ่อนภาพ (เครื่องเราเท่านั้น เพื่อนไม่รู้) */
function whoSheet() {
  const id = whoFor, nm = nameOf(id), muted = mutedU.has(id), hid = hiddenU.has(id);
  const close = () => { whoFor = null; drawRoom(); };
  return h('div.st-pop', { onclick: e => { if (e.target === e.currentTarget) close(); } },
    h('div.st-popbox', { role: 'dialog', 'aria-label': tr`ตัวเลือกของ ` + nm },
      h('b', nm), h('small', tr`ตั้งค่านี้มีผลแค่ในเครื่องคุณ เพื่อนจะไม่รู้`),
      h('label.st-vol', h('span', { html: SVG.deaf }), tr`ระดับเสียง`,
        h('input', { type: 'range', min: 0, max: 100, step: 5, value: String(Math.round((vols.get(id) ?? 1) * 100)), 'aria-label': tr`ระดับเสียงของ ` + nm,
          oninput: e => { vols.set(id, e.target.value / 100); applyVol(); } })),
      h('button', { type: 'button', onclick: () => { muted ? mutedU.delete(id) : mutedU.add(id); applyVol(); close(); } },
        h('span', { html: muted ? ic('mic') : SVG.micOff }), muted ? tr`เปิดเสียงของคนนี้` : tr`ปิดเสียงของคนนี้`),
      h('button', { type: 'button', onclick: () => { hid ? hiddenU.delete(id) : hiddenU.add(id); close(); } },
        h('span', { html: ic(hid ? 'eye' : 'eyeoff') }), hid ? tr`แสดงกล้อง จอ และรูปของคนนี้` : tr`ซ่อนกล้อง จอ และรูปของคนนี้`),
      ctx.openProfile ? h('button', { type: 'button', onclick: () => { closeRoom(); setTimeout(() => ctx.openProfile(id), 280); } }, h('span', { html: ic('users') }), tr`ดูโปรไฟล์ (ย่อห้องอ่าน)`) : '', // 0.57.32 ยังนั่งอ่านอยู่ แถบนับเวลาอยู่ข้างล่าง
      h('button.cancel', { type: 'button', onclick: close }, tr`ปิด`)));
}
function drawWho() { drawRoom(); overlay?.querySelector('.st-popbox button')?.focus(); }

const SVG = {
  full: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>',
  cam: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5l6-3.5v10l-6-3.5"/></svg>',
  scr: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path d="M8 21h8M12 17v4M12 13.5v-6M9.2 10.2L12 7.4l2.8 2.8"/></svg>',
  deaf: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0118 0v6"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z"/></svg>',
  deafOff: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0115.4-6.4M21 12v6"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3M3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3zM3 3l18 18"/></svg>',
  micOff: '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 10V6a3 3 0 00-5.7-1.3M9 9v2a3 3 0 004.6 2.5M5 11a7 7 0 0011.3 5.5M19 11a7 7 0 01-.5 2.6M12 18v3M3 3l18 18"/></svg>',
};
