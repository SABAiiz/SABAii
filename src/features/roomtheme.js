// 0.42 หน้าตาของห้อง: แถบบนเต็มจอ (ปก) + โลโก้ห้อง + คิวอาร์ของห้อง
//   เจ้าของ (3 ธ.ค.): "หน้าห้องตกแต่งพื้นหลังหรือธีมได้ ให้แล้วแต่ห้องเลย แถบด้านบน ๆ พอ ไม่ต้องด้านล่าง"
//                    "เปลี่ยนเชิญเพื่อนเป็นแชร์ qr code แล้ว qr code จะมีสีสวยเฉพาะตามพื้นหลังและ profile ห้องนั้น ๆ"
//                    "ไม่ใช่การ์ด มันคือแถบบนเลย · ยกระดับ qr ให้สวยที่สุด คุณภาพที่สุด · มีโลโก้ห้อง แก้ไขโลโก้กับพื้นหลังได้"
//   เก็บที่ rooms.theme (เหมือนกันทุกคนในห้อง · หัวห้องเท่านั้นเปลี่ยนได้ — room_set_theme · 0.53.68 เดิมเขียนว่าผู้ดูแลด้วย)
//     = { p: ชุดสี, photo: รูปพื้นหลัง | null, logo: รูปโลโก้ | null, emoji: อีโมจิโลโก้ | null }
//   แต่ละชุดต่างกันที่ลายประจำตัว (ไม่ใช่แค่สี): ฟ้าอ่อน · เมฆ · พระอาทิตย์ · ใบไม้ · ประกาย · ดาว · กระดาษกราฟ · จุด
//   คิวอาร์: แก้ผิดระดับ H (โลโก้ทับกลางได้) · จุดต่อกันมน · ไล่สีตามธีม · มุมสามมุมสีเข้ม · แชร์เป็นรูปสตอรี่ 1080×1920
import { h, ic, glyph, iconOf, subjIcon, subjHit, toast, openModal, closeModal, modalNow, onBack, pushBack, dropBack, copyText, decode } from '../ui/kit.js';
import { qrMatrix } from '../ui/qr.js';
import { toneOf } from '../domain/tone.js';
import { pickImage, prepareImage } from './images.js';

export const THEMES = {
  base:  { name: 'ปกติ',     a: '#F3F7FF', b: '#D9E7FF', ink: '#0B1B4D', qr: '#0A5BD6', deep: '#0B1B4D', deco: 'soft' },
  sky:   { name: 'ฟ้า',      a: '#8CC2FF', b: '#0A6CF1', ink: '#fff',    qr: '#0A5BD6', deep: '#08357A', deco: 'cloud' },
  peach: { name: 'พีช',      a: '#FFE1CC', b: '#FF8FA3', ink: '#5A1E2C', qr: '#D24A6A', deep: '#7A2238', deco: 'sun' },
  mint:  { name: 'มิ้นต์',    a: '#DDF7E9', b: '#4CC392', ink: '#0E4A33', qr: '#14845F', deep: '#0B4533', deco: 'leaf' },
  grape: { name: 'องุ่น',    a: '#CDBEFF', b: '#6A43E8', ink: '#fff',    qr: '#6A43E8', deep: '#2E1A7A', deco: 'spark' },
  night: { name: 'กลางคืน',  a: '#323C82', b: '#0E1638', ink: '#fff',    qr: '#2B3A9E', deep: '#0A1030', deco: 'star' },
  paper: { name: 'สมุด',     a: '#FFFDF6', b: '#FFF3D6', ink: '#1B2A55', qr: '#C2410C', deep: '#1B2A55', deco: 'grid' },
  lemon: { name: 'มะนาว',    a: '#FFF6B8', b: '#FFD43B', ink: '#4A3B00', qr: '#A16207', deep: '#5C4700', deco: 'dot' },
};
export const DEFAULT_THEME = 'base';
const EMOJIS = ['🏫', '📚', '✏️', '🧪', '🧮', '🌏', '🎨', '🎸', '🎵', '⚽', '🏀', '🎮', '⭐', '🔥', '🌈', '🍀', '🐱', '🚀'];

/** ห้องนี้เคยตกแต่งแล้วไหม · ยังไม่เคย = null */
export function themeOf(room) {
  const t = room?.theme;
  return t && (THEMES[t.p] || t.photo || t.logo || t.emoji) ? lookOf(room) : null;
}
/** หน้าตาของห้อง (ยังไม่ตกแต่ง = ชุดปกติ + อีโมจิตามประเภทห้อง) */
export function lookOf(room) {
  const t = room?.theme || {}, id = THEMES[t.p] ? t.p : DEFAULT_THEME;
  return { ...THEMES[id], id, photo: t.photo || null, logo: t.logo || null, emoji: t.emoji || null }; // 0.50.26 ไม่ได้เลือกอีโมจิ = โลโก้อัตโนมัติ (autoMark)
}
/** 0.50.26 โลโก้อัตโนมัติจากตัวห้องเอง (เจ้าของ: "ให้เป็นโลโก้ที่ตรงกับเนื้อหา" — เดิมห้องไหนก็ได้ไอคอนกลาง ๆ เหมือนกัน)
 *  ชื่อห้องบอกวิชา = ไอคอนวิชานั้น · ห้องเรียน (ประเภท/ชื่อแบบ ม.4/2) = โรงเรียน · ที่เหลือ = ตัวแรกของชื่อห้องแบบโมโนแกรม
 *  คืน { svg } (สตริง SVG ของแอป) หรือ { text } (ตัวอักษร) */
const CLASSY = /^(ห้อง\s*)?[มป]\.\s*\d|\d\s*\/\s*\d/;
export function autoMark(room) {
  const name = String(room?.name || '');
  if (subjHit(name)) return { svg: subjIcon({ name }) };
  if (room?.kind === 'class' || CLASSY.test(name)) return { svg: ic('school') };
  return { text: initialOf(name) };
}

/** สีเด่นของรูป (ใช้เป็นสีคิวอาร์ของห้องที่ใช้รูปพื้นหลัง) — จำไว้ต่อรูป */
const photoTones = new Map();
function photoTone(url) {
  if (!photoTones.has(url)) photoTones.set(url, new Promise(res => {
    const im = new Image();
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32); res(toneOf(x.getImageData(0, 0, 32, 32).data)); } catch { res(null); } };
    im.onerror = () => res(null); im.src = url;
  }));
  return photoTones.get(url);
}

/** แถบบน (ปก) ของห้อง: คลาส + ตัวแปรสี */
export function coverProps(room, photoUrl = '') {
  const t = lookOf(room), ph = t.photo && photoUrl;
  const style = { '--ta': t.a, '--tb': t.b, '--tink': ph ? '#fff' : t.ink, '--tdeep': t.deep };
  if (ph) style['--tph'] = `url("${photoUrl}")`;
  return { cls: `.th-${t.id}.deco-${t.deco}${t.photo ? '.has-ph' : ''}${ph || t.ink === '#fff' ? '.dk' : ''}`, style, look: t };
}
/** โลโก้ห้อง: รูป (ตัดเป็นสี่เหลี่ยมแล้ว) หรืออีโมจิบนพื้นสีของห้อง · อีโมจิเป็นข้อความเสมอ (ไม่ใส่เป็น HTML) */
export function roomLogo(room, photoUrl = () => '', tag = 'span.rlogo', attrs = {}) {
  const t = lookOf(room), url = t.logo ? photoUrl(t.logo) : '';
  const lum = [t.a, t.b].map(c => hex(c)).flat().reduce((m, v, i) => m + v * [.299, .587, .114][i % 3], 0) / 2; // ไอคอนขาวบนพื้นเข้ม · กรมท่าบนพื้นอ่อน (แบบเดียวกับรูปคิวอาร์)
  return h(tag + (url ? '.ph' : ''), { ...attrs, style: { '--ta': t.a, '--tb': t.b, color: lum > 160 ? '#0B1B4D' : '#fff' } }, url ? h('img', { src: url, alt: '' }) : markEl(room, t.emoji)); // 0.50 อีโมจิที่เก็บไว้ → ไอคอนของแอป
}
/** ตัวโลโก้ (ไม่ใช่รูป): อีโมจิที่เลือก → ไอคอนของแอป · ไม่ได้เลือก → โลโก้อัตโนมัติ */
function markEl(room, emoji) {
  if (emoji) return iconOf(emoji) ? h('i', { 'aria-hidden': 'true', html: ic(iconOf(emoji)) }) : h('i', { 'aria-hidden': 'true' }, emoji);
  const m = autoMark(room);
  return m.svg ? h('i', { 'aria-hidden': 'true', html: m.svg }) : h('i.rl-mono', { 'aria-hidden': 'true' }, m.text);
}

/* ---------------------------------------------------------------- ตกแต่งห้อง */
/** deps: { photoUrl(path) → url | '', warm(path) → Promise, upload(blob, small) → path, save({ preset, photo, logo, emoji }) → bool, faces: [url|''] } */
export function themeSheet(room, deps) {
  const cur = lookOf(room);
  const st = { preset: cur.id, photo: cur.photo, logo: cur.logo, emoji: room.theme?.emoji || null };
  const local = { photo: '', logo: '' };
  const url = k => local[k] || (st[k] && deps.photoUrl(st[k])) || '';
  const fake = () => ({ ...room, theme: { p: st.preset, photo: st.photo, logo: st.logo, emoji: st.emoji } });

  const preview = h('div.rt-cover');
  // 0.53.63 เจ้าของ: "ทำอนิเมชั่นหน่อย" — paint() สร้างของในตัวอย่างใหม่ทุกครั้ง (ไม่มีอะไรให้เลื่อน) จึงทำเองตรงนี้:
  //  เปลี่ยนพื้นหลัง = เก็บสำเนาหน้าตาเดิมวางทับแล้วจางออก (ค่อย ๆ เปลี่ยนสี) · เปลี่ยนโลโก้ = โลโก้ใหม่เด้งขึ้นมา
  let lastBg = null, lastLg = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paint = () => {
    const lgNow = local.logo || (st.logo && url('logo')) || '';
    const bgKey = (local.photo || st.photo || '') + '|' + st.preset, lgKey = lgNow + '|' + (st.emoji || '');
    const ghost = lastBg !== null && bgKey !== lastBg && !calm() ? preview.cloneNode(true) : null;
    const pop = lastLg !== null && lgKey !== lastLg && !calm();
    lastBg = bgKey; lastLg = lgKey;
    const p = coverProps(fake(), url('photo'));
    preview.className = 'rt-cover' + p.cls.replace(/\./g, ' ');
    preview.removeAttribute('style'); Object.entries(p.style).forEach(([k, v]) => preview.style.setProperty(k, v));
    const lg = local.logo || (st.logo && url('logo'));
    // ลบของเดิมทีละชิ้นแต่เก็บสำเนาที่กำลังจางไว้ (ถ้าลบ/ย้ายมัน อนิเมชันจะเริ่มใหม่หรือหายกลางทาง)
    [...preview.children].forEach(c => { if (!c.classList.contains('rt-ghost')) c.remove(); });
    preview.prepend(h('div.rt-cv-bg'),
      h('div.rt-cv-id', lg ? h('span.rlogo.big.ph', h('img', { src: lg, alt: '' })) : roomLogo(fake(), () => '', 'span.rlogo.big'),
        h('span', h('b', room.name), h('small', 'ทุกคนในห้องเห็นแบบนี้'))),
      h('div.rt-cv-faces', (deps.faces || []).slice(0, 5).map(f => h('i', f ? { style: { backgroundImage: `url("${f}")` } } : {}))));
    if (ghost) { // แตะรัว ๆ: ไม่ซ้อนสำเนาในสำเนา · animationend ของลูกลอยขึ้นมาถึงได้ → นับเฉพาะของตัวเอง
      ghost.querySelectorAll('.rt-ghost').forEach(g => g.remove()); ghost.classList.add('rt-ghost'); ghost.setAttribute('aria-hidden', 'true');
      ghost.addEventListener('animationend', e => { if (e.target === ghost) ghost.remove(); }); preview.append(ghost); }
    if (pop) preview.querySelector('.rt-cv-id > .rlogo')?.classList.add('rt-pop');
    sw.querySelectorAll('[data-theme]').forEach(b => b.setAttribute('aria-checked', String(!st.photo && !local.photo && b.dataset.theme === st.preset)));
    em.querySelectorAll('[data-emoji]').forEach(b => b.setAttribute('aria-checked', String(!lg && b.dataset.emoji === (lookOf(fake()).emoji || ''))));
    const hasBg = !!(st.photo || local.photo);
    bgPh.classList.toggle('on', hasBg); bgPh.querySelector('small').textContent = hasBg ? 'แตะเพื่อเปลี่ยนรูป' : 'รูปห้อง ทริป หรือรูปกลุ่ม';
    lgPh.classList.toggle('on', !!lg);
    lgPh.replaceChildren(lg ? h('img', { src: lg, alt: '' }) : h('span', { html: ic('camera') }), h('small', lg ? 'เปลี่ยน' : 'ใช้รูป'));
    rmBg.hidden = !hasBg; rmLg.hidden = !lg;
  };
  const upload = async (key, btn, prep) => {
    const file = await pickImage(); if (!file) return;
    try {
      const p = await prep(file);
      if (!p) return; // ปรับรูปแล้วกดยกเลิก
      st[key] = null; local[key] = p.url; paint();
      btn.disabled = true; btn.classList.add('busy');
      st[key] = await deps.upload(p.blob, p.small || p.thumbnail);
    } catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'อัปโหลดรูปไม่สำเร็จ'); local[key] = ''; st[key] = null; }
    finally { btn.disabled = false; btn.classList.remove('busy'); paint(); }
  };
  // โลโก้: อีโมจิ หรือ รูป
  // 0.50.26 ปุ่มแรก = โลโก้อัตโนมัติจากชื่อห้อง (ไอคอนวิชา / โรงเรียน / ตัวแรกของชื่อ) · ค่าที่เก็บ = ไม่มีอีโมจิ
  const auto = h('button.rt-auto', { type: 'button', role: 'radio', 'data-emoji': '', 'aria-label': 'โลโก้อัตโนมัติจากชื่อห้อง', onclick: () => { st.emoji = null; st.logo = null; local.logo = ''; paint(); } }, markEl(room, null), h('span', 'อัตโนมัติ'));
  const em = h('div.rt-emojis', { role: 'radiogroup', 'aria-label': 'โลโก้ห้อง' }, auto,
    EMOJIS.map(e => h('button', { type: 'button', role: 'radio', 'data-emoji': e, 'aria-label': 'โลโก้ ' + e, onclick: () => { st.emoji = e; st.logo = null; local.logo = ''; paint(); } }, glyph(e))));
  const lgPh = h('button.rt-lgph', { type: 'button', id: 'rt-logo-photo', 'aria-label': 'ใช้รูปเป็นโลโก้ห้อง', onclick: () => upload('logo', lgPh, async f => (await import('./crop.js')).cropSquare(f, { title: 'ปรับรูปโลโก้' })) }); // 0.53.71 ปรับรูปก่อนใช้
  em.append(lgPh);
  const rmLg = h('button.linkbtn', { type: 'button', onclick: () => { st.logo = null; local.logo = ''; paint(); } }, 'เอารูปโลโก้ออก ใช้อีโมจิ');
  // พื้นหลัง: ชุดสี หรือ รูป
  const sw = h('div.rt-grid', { role: 'radiogroup', 'aria-label': 'พื้นหลังของห้อง' }, Object.entries(THEMES).map(([k, t]) =>
    h('button.rt-sw.deco-' + t.deco, { type: 'button', role: 'radio', 'data-theme': k, style: { '--ta': t.a, '--tb': t.b, '--tink': t.ink }, onclick: () => { st.preset = k; st.photo = null; local.photo = ''; paint(); } }, h('span', t.name))));
  const bgPh = h('button.rt-photo', { type: 'button', id: 'rt-bg-photo', onclick: () => upload('photo', bgPh, f => prepareImage(f, { withThumbnail: true })) },
    h('span', { html: ic('camera') }), h('span', h('b', 'ใช้รูปเป็นพื้นหลัง'), h('small', '')));
  const rmBg = h('button.linkbtn', { type: 'button', onclick: () => { st.photo = null; local.photo = ''; paint(); } }, 'เอารูปพื้นหลังออก ใช้แค่สี');
  [st.photo, st.logo].forEach(p => { if (p && !deps.photoUrl(p)) deps.warm(p).then(() => paint()); });
  paint();
  openModal({ title: 'ตกแต่งห้อง', body: h('div.rt-box', preview,
      h('p.rm-grp', 'โลโก้ห้อง'), em, rmLg,
      h('p.rm-grp', 'พื้นหลัง'), sw, bgPh, rmBg,
      h('p.muted', 'เปลี่ยนแถบด้านบนของห้อง โลโก้ และสีคิวอาร์ชวนเพื่อน (เฉพาะหัวห้อง)')),
    foot: h('button.btn.primary', { id: 'rt-save', onclick: async e => {
      if ([lgPh, bgPh].some(b => b.disabled)) return toast('รออัปโหลดรูปเสร็จก่อนนะ');
      const b = e.currentTarget, sheet = modalNow(); b.disabled = true;
      const ok = await deps.save({ preset: st.preset, photo: st.photo, logo: st.logo, emoji: st.emoji }).catch(() => false);
      b.disabled = false;
      if (ok) { sheet?.close(true); toast('ตกแต่งห้องแล้ว · ทุกคนในห้องเห็นเหมือนกัน'); }
    } }, 'ใช้แบบนี้') });
}

/* ---------------------------------------------------------------- คิวอาร์ของห้อง */
const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c); if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)); const r = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c); return r ? r.slice(1, 4).map(Number) : [11, 27, 77]; };
const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
const css = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;
/** สีคิวอาร์ต้องเข้มพอให้กล้องอ่านบนพื้นขาว (คอนทราสต์ ≥ ~4.5:1) → สีหลัก + สีเข้ม (ไล่สี) */
export function qrInk(color) {
  let c = hex(color);
  for (let i = 0; i < 12 && lum(c) > .17; i++) c = c.map(v => Math.round(v * .85));
  return { a: css(c), b: css(c.map(v => Math.round(v * .55))) };
}
/** ทางเดินของจุดคิวอาร์: สี่เหลี่ยมมุมมนแยกเม็ด (เต็มช่อง 88%) — ดูเรียบและสะอาด กล้องอ่านง่าย (ทดสอบด้วยตัวอ่านคิวอาร์แล้ว) */
function qrPath(m, q, skip) {
  const n = m.length, z = .88, r = .3, o = (1 - z) / 2, w = z - r * 2;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m[y][x] || skip(x, y)) continue;
    d += `M${+(x + q + o + r).toFixed(2)} ${+(y + q + o).toFixed(2)}h${w}a${r} ${r} 0 0 1 ${r} ${r}v${w}a${r} ${r} 0 0 1-${r} ${r}h-${w}a${r} ${r} 0 0 1-${r}-${r}v-${w}a${r} ${r} 0 0 1 ${r}-${r}z`;
  }
  return d;
}
/** คิวอาร์สวย: { svg, hole (สัดส่วนช่องกลางสำหรับโลโก้ ต่อความกว้างทั้งรูป), ink } */
export function qrArt(text, color) {
  const m = qrMatrix(text, 'H'), n = m.length, q = 3, s = n + q * 2, c = (n - 1) / 2, k = Math.ceil(n * .13);
  const finder = (x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  const skip = (x, y) => finder(x, y) || (Math.abs(x - c) <= k && Math.abs(y - c) <= k);
  const ink = qrInk(color), id = 'qg' + Math.random().toString(36).slice(2, 8);
  const eye = (x, y) => { const X = x + q, Y = y + q;
    return `<path fill-rule="evenodd" d="M${X + 2.3} ${Y}h2.4a2.3 2.3 0 0 1 2.3 2.3v2.4a2.3 2.3 0 0 1-2.3 2.3h-2.4a2.3 2.3 0 0 1-2.3-2.3v-2.4a2.3 2.3 0 0 1 2.3-2.3zM${X + 2.4} ${Y + 1}h2.2a1.4 1.4 0 0 1 1.4 1.4v2.2a1.4 1.4 0 0 1-1.4 1.4h-2.2a1.4 1.4 0 0 1-1.4-1.4v-2.2a1.4 1.4 0 0 1 1.4-1.4z"/>`
      + `<rect x="${X + 2}" y="${Y + 2}" width="3" height="3" rx="1.05"/>`; };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" role="img" aria-label="คิวอาร์โค้ดเข้าห้อง">`
    + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${ink.a}"/><stop offset="1" stop-color="${ink.b}"/></linearGradient></defs>`
    + `<rect width="100%" height="100%" fill="#fff"/><path d="${qrPath(m, q, skip)}" fill="url(#${id})"/>`
    + `<g fill="${ink.b}">${eye(0, 0)}${eye(n - 7, 0)}${eye(0, n - 7)}</g></svg>`;
  return { svg, hole: (k * 2 + 1) / s, ink };
}

let backReady = false, openBox = null;
const KIND_NAME = { class: 'ห้องเรียน', club: 'ชมรม', group: 'กลุ่ม' };
/** หน้าคิวอาร์เต็มจอ (บัตรห้อง) · deps: { link, msg, photoUrl, warm, members, canEdit, decorate() } */
export function qrSheet(room, deps) {
  const t = lookOf(room);
  let color = deps.plain ? '#0B1B4D' : t.qr; // 0.66 ชวนเพื่อนจากห้อง: หน้าขาวธรรมดา คิวอาร์สีกรมท่า
  const art = h('div.qr-art'), mid = h('div.qr-mid');
  const card = h('div.qr-pass');
  const drawArt = () => {
    const qr = qrArt(deps.link, color); art.innerHTML = qr.svg; art.append(mid);
    mid.style.setProperty('--hole', (qr.hole * 100).toFixed(2) + '%'); box?.style.setProperty('--qa', qr.ink.a); box?.style.setProperty('--qb', qr.ink.b); card.style.setProperty('--qb', qr.ink.b);
  };
  let topLogo = roomLogo(room, deps.photoUrl, 'span.rlogo.qr-logo');
  const paintLogo = () => { mid.replaceChildren(roomLogo(room, deps.photoUrl)); const n = roomLogo(room, deps.photoUrl, 'span.rlogo.qr-logo'); topLogo.replaceWith(n); topLogo = n; };
  const bg = h('div.qr-bg' + (t.photo ? '.has-ph' : '') + '.deco-' + t.deco, { style: { '--ta': t.a, '--tb': t.b, '--tdeep': t.deep } });
  const setPhoto = url => { if (!url) return; bg.style.setProperty('--tph', `url("${url}")`); photoTone(url).then(c => { if (c) { color = c; drawArt(); bg.style.setProperty('--tdeep', qrInk(c).b); } }); };
  card.append(h('div.qr-top', topLogo, h('h2.qr-name', room.name), h('p.qr-sub', `${KIND_NAME[room.kind] || 'ห้องเรียน'} · ${deps.members} คน`)),
    h('div.qr-card', art),
    h('div.qr-code', { 'aria-label': 'รหัสห้อง ' + room.code.split('').join(' ') }, room.code.split('').map(ch => h('span', ch))),
    h('small.qr-hint', 'เปิดกล้องมือถือสแกน หรือใส่รหัสในแท็บห้อง'));
  let box = null;
  drawArt(); paintLogo();
  if (t.photo && !deps.plain) { const u = deps.photoUrl(t.photo); if (u) setPhoto(u); else deps.warm(t.photo).then(() => setPhoto(deps.photoUrl(t.photo))); }
  if (t.logo && !deps.photoUrl(t.logo)) deps.warm(t.logo).then(paintLogo);
  setTimeout(() => decode([...card.querySelectorAll('.qr-code span')]), 0); // 0.57.30 รหัสห้องถอดรหัสทีละตัว
  let open = true;
  const close = (fromBack = false) => { if (!open) return; open = false; box.classList.remove('in'); setTimeout(() => box.remove(), 220); removeEventListener('keydown', esc); if (!fromBack) dropBack('qr'); };
  const esc = e => { if (e.key === 'Escape') { openBox = null; close(); } };
  const btn = (cls, attrs, icn, label) => h('button.qr-btn' + cls, attrs, h('span', { html: icn }), label);
  // 0.51 ชุดสีอ่อน (ไม่มีรูปพื้นหลัง): พื้นสีห้องทั้งจอ ไม่ไล่ลงสีเข้มขุ่น · ปุ่มขาวตัวหนังสือสีห้อง
  box = h('div.qr-full' + (deps.plain ? '.plain' : !t.photo && t.ink !== '#fff' ? '.lite' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'คิวอาร์ชวนเพื่อนเข้าห้อง ' + room.name },
    bg,
    h('button.qr-x', { 'aria-label': 'ปิด', onclick: () => { openBox = null; close(); }, html: ic('close') }),
    h('div.qr-body', card,
      h('div.qr-acts',
        btn('.p', { id: 'qr-share', onclick: e => shareImage(room, t, color, deps, bg, e.currentTarget) }, ic('share'), 'แชร์รูป'),
        h('a.qr-btn', { href: 'https://line.me/R/share?text=' + encodeURIComponent(deps.msg), target: '_blank', rel: 'noopener' }, h('span.qr-line', 'LINE'), 'ส่ง LINE'),
        btn('', { onclick: async e => { if (!await copyText(deps.link, e.currentTarget)) toast('คัดลอกไม่ได้ ให้เพื่อนสแกนคิวอาร์แทน'); } }, ic('link'), 'คัดลอกลิงก์')),
      deps.canEdit ? h('button.qr-deco', { onclick: () => { openBox = null; close(); setTimeout(deps.decorate, 240); } }, 'เปลี่ยนโลโก้และพื้นหลังห้อง') : ''));
  box.style.setProperty('--qa', qrInk(color).a); box.style.setProperty('--qb', qrInk(color).b);
  document.body.append(box);
  addEventListener('keydown', esc);
  pushBack({ qr: 1 }); // ปุ่มย้อนกลับของเครื่อง = ปิดคิวอาร์
  if (!backReady) { backReady = true; onBack(() => { if (!openBox) return false; openBox(); return true; }, 'qr'); }
  openBox = () => { openBox = null; close(true); };
  requestAnimationFrame(() => box.classList.add('in'));
  return box;
}

/* ---- วาดบัตรห้องเป็นรูปสตอรี่ (1080×1920 · คมพอสำหรับ IG/LINE) แล้วแชร์/บันทึก ---- */
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function shareImage(room, t, color, deps, bg, btnEl) {
  if (btnEl.disabled) return;
  btnEl.disabled = true;
  t = { ...t, roomName: room.name, room };
  try {
    await document.fonts?.ready;
    if (t.logo && !deps.photoUrl(t.logo)) await deps.warm(t.logo); // 0.46 รูปโลโก้ยังไม่โหลด → รอก่อน (เดิมได้ช่องว่าง)
    const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), FONT = 'Anuphan, "Noto Sans Thai", sans-serif';
    const ink = qrInk(color), deep = bg.style.getPropertyValue('--tdeep') || t.deep;
    // พื้น: สีห้อง (หรือรูป) ด้านบน ไล่ลงสีเข้ม
    let g = x.createLinearGradient(0, 0, W, 900); g.addColorStop(0, t.a); g.addColorStop(1, t.b);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const ph = await loadImg(t.photo && deps.photoUrl(t.photo));
    if (ph) { const k = Math.max(W / ph.width, 1100 / ph.height); x.drawImage(ph, (W - ph.width * k) / 2, 0, ph.width * k, ph.height * k); }
    const lite = !ph && t.ink !== '#fff'; // 0.51 ชุดสีอ่อน: ไม่ไล่ลงสีเข้ม (เดิมเหลือง → น้ำตาลขี้ม้า)
    if (lite) {
      g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(.05, t.a); g.addColorStop(1, t.b); x.fillStyle = g; x.fillRect(0, 0, W, H);
      g = x.createRadialGradient(W / 2, 0, 0, W / 2, 0, 1100); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    } else {
      const dc = hex(deep).join(', '); // ไล่จากสีเข้มแบบโปร่ง (ไม่ใช่ดำโปร่ง — กันแถบเทาขุ่น)
      g = x.createLinearGradient(0, ph ? 520 : 760, 0, 1400); g.addColorStop(0, `rgba(${dc}, 0)`); g.addColorStop(1, `rgb(${dc})`);
      x.fillStyle = g; x.fillRect(0, 0, W, 1400); x.fillStyle = `rgb(${dc})`; x.fillRect(0, 1399, W, H - 1399);
    }
    // บัตรขาว
    const cw = 860, cx = (W - cw) / 2, cy = 330, chh = 1150;
    x.save(); x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 70; x.shadowOffsetY = 28; x.fillStyle = '#fff'; round(x, cx, cy, cw, chh, 72); x.fill(); x.restore();
    // โลโก้ห้อง (ครึ่งบนล้นบัตร)
    const ls = 200, lx = (W - ls) / 2, ly = cy - ls / 2;
    x.save(); x.shadowColor = 'rgba(0,0,0,.22)'; x.shadowBlur = 30; x.shadowOffsetY = 10; x.fillStyle = '#fff'; round(x, lx - 10, ly - 10, ls + 20, ls + 20, 64); x.fill(); x.restore();
    await drawLogo(x, t, deps, lx, ly, ls, 56);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = ink.b; x.font = `800 72px ${FONT}`; x.fillText(fit(x, room.name, cw - 120), W / 2, cy + 170);
    x.fillStyle = `rgb(${hex(ink.b).map((v, i) => Math.round(v * .55 + [138, 147, 166][i] * .45)).join(', ')})`; x.font = `600 38px ${FONT}`; x.fillText(`${KIND_NAME[room.kind] || 'ห้องเรียน'} · ${deps.members} คน`, W / 2, cy + 244);
    // คิวอาร์ (วาดจาก svg ที่ความละเอียดเต็ม)
    const q = qrArt(deps.link, color), qs = 640, qx = (W - qs) / 2, qy = cy + 300;
    const qi = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.svg.replace('<svg ', `<svg width="${qs}" height="${qs}" `)));
    if (qi) x.drawImage(qi, qx, qy, qs, qs);
    const hs = qs * q.hole * .86, hx = (W - hs) / 2, hy = qy + (qs - hs) / 2;
    await drawLogo(x, t, deps, hx, hy, hs, hs * .3);
    // รหัสห้อง
    const chs = room.code.split(''), bw = 92, gap = 14, x0 = (W - (chs.length * bw + (chs.length - 1) * gap)) / 2, by = qy + qs + 40;
    x.font = '800 56px "Anuphan", sans-serif';
    const chip = `rgb(${hex(ink.b).map(v => Math.round(v * .08 + 255 * .92)).join(', ')})`;
    chs.forEach((ch, i) => { x.fillStyle = chip; round(x, x0 + i * (bw + gap), by, bw, 112, 24); x.fill(); x.fillStyle = ink.b; x.fillText(ch, x0 + i * (bw + gap) + bw / 2, by + 58); });
    x.fillStyle = lite ? ink.b : 'rgba(255,255,255,.92)'; x.font = `700 46px ${FONT}`; x.fillText('สแกนเพื่อเข้าห้องใน SABAii', W / 2, 1640);
    x.fillStyle = lite ? ink.a : 'rgba(255,255,255,.6)'; x.font = '700 36px "Anuphan", sans-serif'; x.fillText('sabaii.app', W / 2, 1712);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    if (!blob) return toast('ทำรูปไม่สำเร็จ');
    const file = new File([blob], `SABAii-${room.code}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: deps.msg }); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    const a = h('a', { href: URL.createObjectURL(blob), download: file.name }); document.body.append(a); a.click(); a.remove();
    toast('บันทึกรูปคิวอาร์แล้ว · ส่งให้เพื่อนในกลุ่มได้เลย');
  } finally { btnEl.disabled = false; }
}
async function drawLogo(x, t, deps, l, tp, s, r) {
  const im = await loadImg(t.logo && deps.photoUrl(t.logo));
  x.save(); round(x, l, tp, s, s, r); x.clip();
  if (im) x.drawImage(im, l, tp, s, s);
  else {
    const g = x.createLinearGradient(l, tp, l + s, tp + s); g.addColorStop(0, t.a); g.addColorStop(1, t.b);
    x.fillStyle = g; x.fillRect(l, tp, s, s);
    // 0.46 อีโมจิวาดบน canvas ไม่ขึ้นในบางเครื่อง (ไม่มีฟอนต์อีโมจิสี / วาดด้วยสีเดียวกับพื้น) → เดิมได้สี่เหลี่ยมว่าง
    //   วาดอีโมจิสีขาวบนผืนแยกก่อน ดูว่ามีพิกเซลจริงไหม · ไม่มี = ใช้ตัวอักษรแรกของชื่อห้องแทน
    // 0.50 โลโก้อีโมจิ → วาดไอคอนเส้นของแอป (SVG → รูป) แทนฟอนต์อีโมจิ ซึ่งบางเครื่องไม่มี · ไม่รู้จักอีโมจินั้น = ตัวอักษรแรกของชื่อห้องเหมือนเดิม
    const lum = [t.a, t.b].map(c => hex(c)).flat().reduce((m, v, i) => m + v * [.299, .587, .114][i % 3], 0) / 2, ink = lum > 160 ? '#0B1B4D' : '#fff';
    const am = t.emoji ? null : autoMark(t.room || { name: t.roomName }), name = iconOf(t.emoji), raw = name ? ic(name) : am?.svg;
    const svg = raw && raw.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ').replace(/currentColor/g, ink);
    const em = svg ? await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)) : null;
    if (em) { const k = s * .56; x.drawImage(em, l + (s - k) / 2, tp + (s - k) / 2, k, k); }
    else { x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${Math.round(s * .46)}px Anuphan, "Noto Sans Thai", sans-serif`; x.fillText(initialOf(t.roomName), l + s / 2, tp + s / 2 + s * .03); }
  }
  x.restore();
}
// ตัวแรกของชื่อห้อง · สระหน้า (เ แ โ ใ ไ) อยู่ตัวเดียวอ่านไม่ออก → เอาพยัญชนะตามมาด้วย ("กลุ่มโปรเจกต์" = "โป" ไม่ใช่ "โ")
const initialOf = name => { const c = [...String(name || '').replace(/^(ห้อง|ชมรม|กลุ่ม)\s*/, '').trim()]; return (/[เแโใไ]/.test(c[0] || '') && c[1] ? c[0] + c[1] : c[0]?.toUpperCase()) || '★'; };
function fit(x, text, w) { let s = text; while (s.length > 1 && x.measureText(s).width > w) s = s.slice(0, -1); return s === text ? s : s.slice(0, -1) + '…'; }
function round(x, l, t, w, hh, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + hh, r); x.arcTo(l + w, t + hh, l, t + hh, r); x.arcTo(l, t + hh, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
