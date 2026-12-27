// 0.99.80 รายละเอียดงานแบบ Classroom + ปกงาน (เจ้าของ: "กรณีงานยาวๆ ให้ไฟล์หรือให้รูป เอามาให้ดูแบบรายละเอียดใน classroom และเปลี่ยนโปรไฟล์งานได้ แล้วแต่งาน")
//   ไฟล์แนบมีแค่ชื่อกับลิงก์ (แอปไม่ขอสิทธิ์อ่าน Drive) → ภาพตัวอย่างโหลดตรงจาก Google ในเครื่องของนักเรียน
//   ไฟล์ที่ครูไม่ได้เปิดให้ทุกคนที่มีลิงก์อาจโหลดภาพไม่ได้ = โชว์ไอคอนชนิดไฟล์แทน แตะแล้วเปิดต้นฉบับได้เสมอ · ไม่โหลดรูปจากเว็บอื่นนอกจาก Drive กับ YouTube
//   task.cover: ไม่มี = เลือกให้เอง (รูปของฉัน → ไฟล์แนบที่มีภาพ → การ์ดชื่องาน) · 'none' = การ์ดชื่องาน · 'n:<id โน้ตรูป>' · 'f:<ลิงก์ไฟล์แนบ>'
import { highlight, inkOf } from '../domain/highlight.js';
import { tr } from '../i18n.js';
import { h, ic, toast, openModal, closeModal } from '../ui/kit.js';
import { app, subj, task, notesOf, urlOf } from './shared.js';
import { addPhotos, viewPhoto } from './add.js';

const safe = u => /^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : '';
const outside = u => ({ href: u, target: '_blank', rel: 'noopener noreferrer' });
/** ลิงก์ไฟล์แนบ → ภาพตัวอย่าง ('' = ชนิดนี้ไม่มีภาพ) */
export function thumbUrl(u, w = 800) {
  if (!safe(u)) return '';
  const { hostname: host, pathname: p, searchParams: q } = new URL(u);
  let id = '';
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    if (/^\/forms\/|\/folders\//.test(p)) return '';
    id = /\/d\/([\w-]{10,})/.exec(p)?.[1] || (/^\/(open|uc)$/.test(p) ? q.get('id') : '') || '';
    return /^[\w-]{10,}$/.test(id) ? `https://drive.google.com/thumbnail?id=${id}&sz=w${w}` : '';
  }
  if (host === 'youtu.be') id = p.slice(1); else if (/(^|\.)youtube\.com$/.test(host)) id = q.get('v') || /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(p)?.[1] || '';
  if (!/^[\w-]{6,20}$/.test(id)) return '';
  const big = `https://i.ytimg.com/vi/${id}/hq720.jpg`; // 16:9 ไม่มีแถบดำ · คลิปเก่าไม่มีขนาดนี้ (ได้รูปเทา 120px) → ขนาดเล็กที่มีทุกคลิป
  return bad.has(big) ? big.replace('hq720', 'mqdefault') : big;
}
/** ชนิดไฟล์จากชื่อหรือลิงก์ → [ไอคอน, คำเรียก, สี] */
export function fileKind(f) {
  const n = String(f.n || ''), u = String(f.u || ''), ext = /\.([a-z0-9]{2,5})$/i.exec(n)?.[1]?.toLowerCase() || '';
  if (/^(jpe?g|png|gif|webp|heic|heif|bmp)$/.test(ext)) return ['img', tr`รูปภาพ`, '#8B5CF6'];
  if (f.k === 'video' || /^(mp4|mov|webm|m4v)$/.test(ext)) return ['play', tr`วิดีโอ`, '#D93A30'];
  if (ext === 'pdf') return ['tasks', 'PDF', '#D93A30'];
  if (/^docx?$/.test(ext) || u.includes('/document/')) return ['text', tr`เอกสาร`, '#1769D2'];
  if (/^pptx?$/.test(ext) || u.includes('/presentation/')) return ['grid', tr`สไลด์`, '#C77700'];
  if (/^(xlsx?|csv)$/.test(ext) || u.includes('/spreadsheets/')) return ['grid', tr`ตาราง`, '#0C8849'];
  if (u.includes('/forms/')) return ['edit', tr`แบบฟอร์ม`, '#7C4DFF'];
  return f.k === 'link' ? ['link', tr`ลิงก์`, '#5B6B8C'] : ['tasks', tr`ไฟล์`, '#5B6B8C'];
}
export const filesOf = t => (t?.gc?.files || []).filter(f => f?.n);

/* ---------- ภาพไหนโหลดได้ ---------- จำที่เคยได้ไว้ในเครื่อง = เปิดแอปรอบหน้าปกขึ้นทันที ไม่กระโดด */
const SEEN = 'sabaii-thumbs', bad = new Set(), asking = new Set();
const good = (() => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set(); } })();
const save = () => { try { localStorage.setItem(SEEN, JSON.stringify([...good].slice(-200))); } catch {} };
let redraw = 0;
const mark = (src, ok) => {
  if (!ok && !navigator.onLine) return; // ออฟไลน์ไม่ได้แปลว่าไฟล์นี้ไม่มีภาพ
  const was = good.has(src);
  if (ok) { good.add(src); bad.delete(src); } else { good.delete(src); bad.add(src); }
  if (was === ok && !(src.endsWith('/hq720.jpg') && !ok)) return;
  save(); clearTimeout(redraw); redraw = setTimeout(() => app.refresh?.(), 120);
};
const real = (im, src) => im.naturalWidth > (src.includes('ytimg.com') ? 120 : 1);
const probe = src => {
  if (asking.has(src) || bad.has(src) || !navigator.onLine) return;
  asking.add(src);
  const im = new Image(); im.referrerPolicy = 'no-referrer';
  im.onload = () => { asking.delete(src); mark(src, real(im, src)); };
  im.onerror = () => { asking.delete(src); mark(src, false); };
  im.src = src;
};
/** ปกจากไฟล์แนบเปิดไม่ได้แล้ว (ครูปิดสิทธิ์/ลบไฟล์) → วาดใหม่เป็นปกถัดไป */
export const coverGone = c => { if (c?.file) mark(c.src, false); };

const noteCover = n => ({ id: n.id, note: n, src: urlOf(n, true), full: urlOf(n) });
const fileCover = f => { const src = thumbUrl(f.u); return { id: src, file: f, src, full: src }; };
const photosOf = t => notesOf(t.id).filter(n => n.kind === 'image' && n.blob);
/** ปกของงาน → { id, src, full, note | file } · null = การ์ดชื่องาน */
export function taskCover(t) {
  const pick = t.cover || '';
  if (pick === 'none') return null;
  const photos = photosOf(t);
  const mine = pick.startsWith('n:') && photos.find(n => n.id === pick.slice(2)); if (mine) return noteCover(mine);
  const files = filesOf(t).filter(f => thumbUrl(f.u));
  const chosen = pick.startsWith('f:') && files.find(f => f.u === pick.slice(2));
  if (chosen) { const c = fileCover(chosen); if (good.has(c.src)) return c; probe(c.src); }
  if (photos.length) return noteCover(photos[0]);
  if (!files.length) return null;
  const order = [...files].sort((a, b) => (fileKind(b)[0] === 'img') - (fileKind(a)[0] === 'img')).slice(0, 4).map(fileCover); // ใบงานที่เป็นรูปมาก่อน
  const hit = order.find(c => good.has(c.src)); if (hit) return hit;
  if (t.status !== 'done') order.forEach(c => probe(c.src));
  return null;
}

/** 0.99.83 ปกจากไฟล์ของครูอย่างเดียว (ใช้บนการ์ดห้อง · รูปที่ฉันถ่ายเองไม่โผล่ในห้อง ไม่ให้เข้าใจผิดว่าเพื่อนเห็น) */
export const teacherCover = t => t?.gc ? taskCover({ id: '', gc: t.gc, status: t.status, cover: /^n:/.test(t.cover || '') ? '' : t.cover }) : null;

/** กล่องเลือกปก */
export function coverSheet(id) {
  const t = task(id); if (!t) return;
  const now = t.cover === 'none' ? 'none' : (c => c?.note ? 'n:' + c.note.id : c?.file ? 'f:' + c.file.u : 'none')(taskCover(t)), was = t.cover ?? null;
  const set = async v => {
    closeModal(); if (v === now) return;
    await app.store.patchTask(id, { cover: v });
    toast(tr`เปลี่ยนปกแล้ว`, { label: tr`เลิกทำ`, run: () => app.store.patchTask(id, { cover: was }) });
  };
  const opt = (v, label, art) => h('button.cv-opt', { type: 'button', role: 'radio', 'aria-checked': String(v === now), 'aria-label': label, onclick: () => set(v) }, art, h('span.cv-ck', { html: ic('check') }));
  const img = src => h('img', { src, alt: '', decoding: 'async', referrerpolicy: 'no-referrer' });
  const add = camera => async () => {
    closeModal(); const had = new Set(notesOf(id).map(n => n.id));
    if (!await addPhotos(id, camera)) return;
    const n = photosOf(t).find(x => !had.has(x.id)); if (n) await app.store.patchTask(id, { cover: 'n:' + n.id });
  };
  openModal({ title: tr`ปกงาน`, body: h('div.cv-sheet',
    h('div.cv-grid', { role: 'radiogroup', 'aria-label': tr`ปกงาน` },
      photosOf(t).map((n, i) => opt('n:' + n.id, tr`รูปของฉัน ${i + 1}`, img(urlOf(n, true)))),
      filesOf(t).filter(f => good.has(thumbUrl(f.u))).map(f => opt('f:' + f.u, f.n, img(thumbUrl(f.u)))),
      opt('none', tr`การ์ดชื่องาน`, h('span.cv-card', t.title))),
    h('div.cv-acts', h('button.btn.ghost', { type: 'button', id: 'cv-photo', onclick: add(false) }, h('span', { html: ic('img') }), tr`เลือกรูป`),
      h('button.btn.ghost', { type: 'button', id: 'cv-cam', onclick: add(true) }, h('span', { html: ic('camera') }), tr`ถ่ายรูป`))) });
}

/* ---------- รายละเอียด ---------- */
/** ลิงก์ในคำสั่งของครูแตะได้ */
export const linked = text => String(text).split(/(https?:\/\/[^\s<>"']+)/).map((s, i) => {
  if (i % 2 === 0) return highlight(s, 6).map(([x, on]) => on ? h('mark' + (x.length < 17 ? '.one' : ''), x) : x); // ไฮไลต์ชุดเดียวกับหน้าโน้ต
  const tail = /[.,;:!?)\]]+$/.exec(s)?.[0] || '', u = tail ? s.slice(0, -tail.length) : s;
  return [h('a', outside(u), u), tail];
});
const wide = new Set(); // งานที่กดอ่านทั้งหมดไว้
/** คำสั่งงาน: ยาวเกินกล่อง = ย่อไว้ก่อน ปุ่มส่งงานจะได้ไม่จม */
export function longText(id, text, label, color = '#0A6CF1') {
  const p = h('p.br-tx', linked(text)), more = h('button.br-more', { type: 'button', hidden: true });
  const paint = () => { const on = wide.has(id); p.classList.toggle('cut', !on); more.textContent = on ? tr`ย่อลง` : tr`อ่านทั้งหมด`; more.setAttribute('aria-expanded', String(on)); };
  more.onclick = () => { wide.has(id) ? wide.delete(id) : wide.add(id); paint(); };
  paint();
  const fit = () => { if (p.isConnected && p.clientHeight) more.hidden = !wide.has(id) && p.scrollHeight <= p.clientHeight + 4; };
  if (globalThis.ResizeObserver) new ResizeObserver(fit).observe(p); else requestAnimationFrame(fit);
  return h('section.br-say', { style: { '--nc': inkOf(color) } }, h('h2', label), p, more);
}
/** ไฟล์แนบเป็นการ์ดมีภาพ แบบเดียวกับใน Classroom */
export function fileCards(t) {
  const files = filesOf(t); if (!files.length) return '';
  return h('section.br-files', h('h2', tr`ไฟล์แนบ ${files.length}`), h('ul' + (files.length === 1 ? '.one' : ''), files.map(f => {
    const [icon, label, color] = fileKind(f), src = thumbUrl(f.u), u = safe(f.u);
    const art = h('span.br-th', { style: { '--c': color } }, h('span.br-ic', { html: ic(icon) }));
    if (src && !bad.has(src)) {
      const im = h('img', { alt: '', decoding: 'async', loading: 'lazy', referrerpolicy: 'no-referrer' });
      im.onload = () => { if (real(im, src)) { art.classList.add('in'); mark(src, true); } else { im.remove(); mark(src, false); } };
      im.onerror = () => { im.remove(); mark(src, false); };
      im.src = src; art.append(im);
    }
    const body = [art, h('span.br-n', h('b', f.n), h('small', label))];
    if (!u) return h('li', h('div', body));
    // รูปที่โหลดได้ = ดูเต็มจอในแอป · อย่างอื่นเปิดต้นฉบับ
    return h('li', h('a', { ...outside(u), onclick: e => { if (icon !== 'img' || !good.has(src)) return; e.preventDefault(); openFile(f); } }, body));
  })));
}
/** แตะไฟล์แนบ: รูป = ดูเต็มจอในแอป · อย่างอื่นเปิดต้นฉบับ */
export function openFile(f) {
  const u = safe(f.u), src = thumbUrl(f.u); if (!u) return;
  const out = () => window.open(u, '_blank', 'noopener');
  if (fileKind(f)[0] === 'img' && good.has(src)) viewPhoto(thumbUrl(u, 2000), f.n, { actions: [{ icon: 'link', label: tr`เปิดต้นฉบับ`, run: out }] }); else out();
}
/** งานแบบไหนใช้หน้ารายละเอียด: มาจาก Classroom หรือคำสั่งยาว (งานสั้นที่จดเองใช้การ์ดเดิม) */
export const isLong = t => { const x = (t.description || '').trim(); return !!t.gc || x.length > 160 || x.split('\n').length > 5; };
export const briefOf = t => { const x = (t.description || '').trim(); return [x ? longText(t.id, x, t.gc ? tr`ครูสั่งว่า` : tr`รายละเอียด`, subj(t.subject_id).color) : '', fileCards(t)]; };
