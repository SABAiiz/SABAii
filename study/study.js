// แบบสอบถาม /study/ (0.99.89) · ดูหน้าจอจริงของแอป แตะบอกความรู้สึก · เปิดในแอปผ่าน iframe (?src=app&embed=1) หรือเปิดลิงก์ตรง
//   คำตอบเข้า study_send (migration 0042 · ดูผลที่ /hub/ › ความเห็น) · ยังไม่ได้รัน 0042 = เข้าโปรเจกต์เดิมแทน
import { SHOTS, FEEL, WHY, flow, isApp } from './questions.js';
const API = 'https://mojdvfzalfemenpxsoub.supabase.co', KEY = 'sb_publishable_fEGsNd2FTZw-7mLK90Nlhg_rmulCvqC';
const OLD_API = 'https://yunbytxtgghizrdqftvj.supabase.co';
const OLD_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl1bmJ5dHh0Z2doaXpyZHFmdHZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ0MjA2ODksImV4cCI6MjA5OTk5NjY4OX0.DQbwU3hklRbuWEyqBPDw6jqnjmfB5wt91XzoV3PIH0o';
const VERSION = 3, LS = 'study_v3', root = document.getElementById('app');
if (location.hash === '#team') location.replace('team.html');

const qs = new URLSearchParams(location.search), src = (qs.get('src') || '').slice(0, 40) || null, embed = qs.get('embed') === '1' && window.parent !== window;
const tell = m => { if (embed) try { parent.postMessage({ type: 'sabaii-study', ...m }, location.origin); } catch { /* แอปปิดไปแล้ว */ } };
if (embed) document.documentElement.dataset.theme = qs.get('theme') === 'dark' ? 'dark' : 'light';

let a = {}, i = -1, F = [], done = false, busy = false, sending = false, why = false;
try { const d = JSON.parse(localStorage.getItem(LS) || 'null'); if (d?.a) { a = d.a; i = d.i; } } catch { /* เริ่มใหม่ */ }
const save = () => { try { localStorage.setItem(LS, JSON.stringify({ a, i })); } catch { /* โหมดส่วนตัว */ } };

function h(sel, attrs, ...kids) {
  const [tag, ...cls] = sel.split('.'), el = document.createElement(tag); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) { if (v === null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat().filter(x => x !== null && x !== false && x !== undefined)); return el;
}
const svg = d => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const eyes = '<path d="M14.5 15.5v2M25.5 15.5v2"/>', ring = '<circle cx="20" cy="20" r="16.5"/>';
const FACE = { love: ring + eyes + '<path d="M12.5 23.5c1.5 4 4.300 5.500 7.500 5.500s6-1.500 7.500-5.500z" fill="currentColor"/>', meh: ring + eyes + '<path d="M14 26h12"/>', no: ring + eyes + '<path d="M13.500 28c1.500-3 4-4.300 6.500-4.300s5 1.300 6.500 4.300"/>', skip: '<circle cx="20" cy="20" r="16.500" stroke-dasharray="5 6"/><path d="M16 16.500c0-2.500 1.800-4 4-4s4 1.500 4 3.700c0 2.800-4 3-4 6M20 27.500v.1"/>' };
const img = (id, cls = '') => h('img.phone' + cls, { src: `shots/${id}.webp`, alt: '', width: 624, height: 1350 });

function draw() {
  F = flow(src, a); const q = F[i], n = F.length;
  const { stage, sheet, bg, dark } = done ? end() : !q ? start() : ({ shot, one, many, best, text, contact: text })[q.t](q);
  root.style.setProperty('--bg', bg || q.bg); root.classList.toggle('dark', !!(dark ?? q?.dark));
  root.replaceChildren(h('div.top', null, i >= 0 && !done && h('button.back', { type: 'button', 'aria-label': 'ย้อนกลับ', onclick: back }, svg('<path d="M24 10L14 20l10 10"/>')),
    i >= 0 && h('div.segs', { role: 'img', 'aria-label': done ? 'เสร็จแล้ว' : `ข้อ ${i + 1} จาก ${n}` }, F.map((_, k) => h('i' + (done || k <= i ? '.on' : ''))))), stage, sheet);
  const next = F.slice(i + 1).find(x => x.shot); if (next) new Image().src = `shots/${next.shot}.webp`;
}
const land = () => { const t = root.querySelector('h1,h2'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };
const move = to => { i = to; why = false; save(); draw(); land(); };
const next = () => (i === F.length - 1 ? send() : move(i + 1));
function back() { if (busy || sending) return; if (why) { why = false; draw(); land(); return; } move(i - 1); }
/** ทิ้งจังหวะให้เห็นว่ากดโดนอะไร แล้วค่อยไปต่อ · ระหว่างนั้นกดซ้ำไม่ได้ */
function soon(ms, fn) { if (busy) return; busy = true; setTimeout(() => { busy = false; fn(); }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : ms); }

const start = () => ({ bg: '#BFD6FF', dark: false,
  stage: h('section.stage.hero', null, h('h1', null, 'แอปเราเป็นไง', h('br'), 'บอกมาตรง ๆ'), h('div.fan', null, img('room'), img('listen'), img('home'))),
  sheet: h('section.sheet', null, h('button.go', { type: 'button', onclick: () => move(0) }, 'เริ่ม'), h('p.note', null, 'ไม่เก็บชื่อ กดเริ่ม = ให้ใช้คำตอบทำแอปและนำเสนอโครงการ')) });

function shot(q) {
  const id = q.shot, app = isApp(src, a), pic = h('img.phone', { src: `shots/${id}.webp`, alt: `หน้าจอ${q.q}ของแอป`, width: 624, height: 1350 });
  const leave = k => { if (busy) return; pic.classList.add(k); soon(240, next); };
  const feel = k => { if (busy) return; (a.shots ||= {})[id] = k; if (k !== 'no' && a.why) delete a.why[id]; save(); if (k === 'no') { why = true; draw(); land(); } else leave(k); };
  const because = k => { if (busy) return; a.why ||= {}; if (k) a.why[id] = k; else delete a.why[id]; save(); leave('no'); };
  return { stage: h('section.stage.shot' + (why ? '' : '.in'), null, pic),
    sheet: h('section.sheet', null, h('h2', null, why ? 'ไม่ชอบตรงไหน' : q.q), why
      ? h('div.why', null, Object.entries(WHY).map(([k, v]) => h('button.chip', { type: 'button', 'aria-pressed': String(a.why?.[id] === k), onclick: () => because(k) }, v)), h('button.chip', { type: 'button', onclick: () => because(null) }, 'ข้าม'))
      : h('div.feel', null, Object.entries(FEEL).filter(([, v]) => v[app ? 0 : 1]).map(([k, v]) => h('button.' + k, { type: 'button', 'aria-pressed': String(a.shots?.[id] === k), onclick: () => feel(k) }, svg(FACE[k]), v[app ? 0 : 1])))) };
}
/** ภาพประกอบ: หน้าที่เลือกเก็บไว้ (ยังไม่ได้เลือก = ภาพของข้อนั้น) */
const ask = q => h('section.stage', null, q.t !== 'best' && h('div.peek' + (i % 2 ? '.r' : '') + (q.id === 'miss' ? '.gone' : ''), { 'aria-hidden': 'true' }, img(q.pic || a.best || 'home')), h('h2', null, q.q));
const choose = (q, k) => e => { if (busy) return; a[q.id] = k; save(); for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); soon(200, next); };
const one = q => ({ stage: ask(q), sheet: h('section.sheet', null, Object.entries(q.o).map(([k, v]) => h('button.big', { type: 'button', 'aria-pressed': String(a[q.id] === k), onclick: choose(q, k) }, v))) });
const best = q => ({ stage: ask(q), sheet: h('section.sheet', null, h('div.pick', null, SHOTS.map(s => h('button', { type: 'button', 'aria-pressed': String(a.best === s.id), onclick: choose(q, s.id) }, h('img', { src: `shots/${s.id}.webp`, alt: '' }), s.name)))) });
function many(q) {
  const sel = () => a[q.id] || [], go = h('button.go', { type: 'button', onclick: () => next() });
  const paint = () => { for (const b of chips.children) { const on = sel().includes(b.value); b.setAttribute('aria-pressed', String(on)); b.disabled = !on && b.value !== 'none' && !sel().includes('none') && sel().length >= q.max; } go.textContent = sel().length ? 'ต่อไป' : 'ข้าม'; };
  const flip = k => { const s = sel(); a[q.id] = s.includes(k) ? s.filter(x => x !== k) : k === 'none' ? ['none'] : [...s.filter(x => x !== 'none'), k]; save(); paint(); };
  const chips = h('div.chips', null, Object.entries(q.o).map(([k, v]) => h('button.chip', { type: 'button', value: k, onclick: () => flip(k) }, v))); paint();
  return { stage: ask(q), sheet: h('section.sheet', null, chips, go) };
}
function text(q) {
  const last = q.t === 'contact', label = () => (last ? 'ส่ง' : (a[q.id] || '').trim() ? 'ต่อไป' : 'ข้าม'), go = h('button.go', { type: 'button', onclick: () => next() }, label());
  const on = { oninput: e => { a[q.id] = e.target.value; save(); go.textContent = label(); }, 'aria-label': last ? 'LINE ID หรือ IG' : q.q };
  const box = last ? h('input', { ...on, id: 'cval', type: 'text', maxlength: 120, autocomplete: 'off', autocapitalize: 'none', placeholder: 'LINE หรือ IG', onkeydown: e => { if (e.key === 'Enter') next(); } }) : h('textarea', { ...on, id: 'txt', maxlength: 1500, placeholder: 'พิมพ์เลย' });
  box.value = a[q.id] || '';
  return { stage: ask(q), sheet: h('section.sheet', null, box, h('p.err', { role: 'alert' }), go, last && h('p.note', null, 'ไม่ใส่ก็ส่งได้ อายุไม่ถึง 18 เว้นไว้ได้เลย')) };
}

async function send() {
  if (sending) return; sending = true; const go = root.querySelector('.go'), err = root.querySelector('.err'); go.disabled = true; go.textContent = 'กำลังส่ง'; err.textContent = '';
  const ans = { v: VERSION }, contact = (a.contact || '').trim().slice(0, 120) || null;
  if (Object.keys(a.shots || {}).length) ans.shots = a.shots; if (Object.keys(a.why || {}).length) ans.why = a.why;
  for (const q of F) { const v = a[q.id]; if (q.t !== 'shot' && q.t !== 'contact' && v?.length) ans[q.id] = typeof v === 'string' ? v.trim() : v; }
  const post = (url, headers, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    let r = await post(API + '/rest/v1/rpc/study_send', { apikey: KEY }, { p_answers: ans, p_source: src, p_contact: contact });
    if (r.status === 404) r = await post(OLD_API + '/rest/v1/study_survey_responses', { apikey: OLD_KEY, Authorization: 'Bearer ' + OLD_KEY, Prefer: 'return=minimal' }, { source: src, answers: ans, contact, consent: true });
    if (!r.ok) throw Object.assign(new Error(r.status), { busy: (await r.json().catch(() => null))?.code === '54000' });
    try { localStorage.removeItem(LS); } catch { /* ไม่เป็นไร */ }
    tell({ done: true }); done = true; draw(); land();
  } catch (e) { err.textContent = e.busy ? 'คนส่งเยอะ รอแป๊บแล้วกดส่งใหม่' : 'ส่งไม่ไป เช็กเน็ตแล้วกดใหม่ คำตอบยังอยู่'; go.disabled = false; go.textContent = 'ส่ง'; go.focus({ preventScroll: true }); }
  sending = false;
}
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1600); }
function end() {
  const s = SHOTS.find(x => x.id === a.best) || SHOTS[0], url = location.origin + location.pathname;
  return { bg: s.bg, dark: !!s.dark, stage: h('section.stage.hero', null, h('h1', null, 'ขอบคุณ!'), h('div.fan', null, h('i'), h('i'), img(s.id))),
    sheet: h('section.sheet', null, h('div.row', null, h('a.line', { href: 'https://line.me/R/share?text=' + encodeURIComponent('แอปนี้เป็นไง ช่วยบอกหน่อย\n' + url), target: '_blank', rel: 'noopener' }, 'ส่งให้เพื่อน'),
      h('button', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(url); toast('คัดลอกแล้ว'); } catch { toast('คัดลอกไม่ได้'); } } }, 'คัดลอกลิงก์')),
    h('button.quiet', { type: 'button', onclick: () => { if (embed) return tell({ close: true }); a = {}; done = false; move(-1); } }, embed ? 'กลับไปที่แอป' : 'ตอบอีกคน')) };
}
F = flow(src, a); if (!(i >= -1 && i < F.length)) i = -1;
draw();
