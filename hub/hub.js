// หลังบ้านของนักพัฒนา (/hub/) — หน้าวันนี้ · บั๊ก · รายงาน (ผู้ใช้ · การใช้งาน · ระบบ อยู่ใน pages.js)
//   สิทธิ์จริงอยู่ในฐานข้อมูล (hub_* เช็ก role = 'admin' ทุกครั้ง · migration 0033) หน้านี้เป็นแค่ตัวแสดง ไม่มีคีย์ลับ
//   กฎสรุปอยู่ใน brain.js · ข้อความจากเครื่องผู้ใช้ใส่ด้วย textContent เท่านั้น (ห้าม innerHTML)
import { createCloud } from '../src/data/cloud.js';
import { think, forClaude, when, clock, dayName, device, pageName, cmp, KIND, REASON } from './brain.js';
import { toSource, deployed } from './srcmap.js';
import { sysTodos, totals } from './stats.js';
import { createPages } from './pages.js';

const cloud = createCloud(), app = document.getElementById('app'), BASE = import.meta.url;
const S = { data: null, view: null, at: 0, err: '', busy: false, rep: null, repErr: '', detail: null, detailErr: '', tab: 'open', live: null, src: new Map(),
  pg: {}, pgErr: {}, pgAt: {}, web: null, dbMs: 0, person: null, personErr: '', work: null, workErr: '', fullMail: '', find: { q: '', res: null, err: '', busy: false, asked: '' } };
const PAGES = { today: 'วันนี้', bugs: 'บั๊ก', reports: 'รายงาน', people: 'ผู้ใช้', usage: 'การใช้งาน', survey: 'ความเห็น', system: 'ระบบ' }, RPC = { survey: 'hub_study', people: 'hub_people', usage: 'hub_usage', system: 'hub_system', totals: 'hub_totals', rooms: 'hub_rooms', active: 'hub_accounts', writers: 'hub_writers' };

/* ---------- เครื่องมือวาด ---------- */
function h(sel, ...kids) {
  const [tag, ...cls] = sel.split('.'), el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' ');
  let a = kids[0]; if (a && a.constructor === Object) kids.shift(); else a = {};
  for (const [k, v] of Object.entries(a)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') el.style.cssText = v; else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  return el;
}
const svg = (html, attrs) => { const t = document.createElement('template'); t.innerHTML = `<svg ${attrs}>${html}</svg>`; return t.content.firstChild; }; // เฉพาะตัวเลข/ข้อความของเราเอง
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tick = () => svg('<path d="M2.5 7.5l3 3 6-7"/>', 'viewBox="0 0 14 14" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"');
const fmt = n => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 1 });
const TAG = { new: 'บั๊กใหม่', back: 'กลับมาอีก', open: 'บั๊ก', report: 'รายงาน', sys: 'ระบบ' };
const tag = t => h('span.tag.t-' + t, TAG[t]);
const btn = (label, fn, cls = '') => h('button.btn' + cls, { type: 'button', onclick: async e => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; try { await fn(e); } catch (x) { toast(x.message || 'ทำไม่สำเร็จ ลองอีกครั้ง'); } finally { b.disabled = false; } } }, label);
let toastT = 0;
function toast(msg, undo) {
  clearTimeout(toastT); const box = document.getElementById('toast');
  box.replaceChildren(h('div', msg, undo && h('button', { type: 'button', onclick: () => { box.replaceChildren(); undo(); } }, 'เลิกทำ')));
  toastT = setTimeout(() => box.replaceChildren(), undo ? 8000 : 3500);
}
const tip = document.getElementById('tip');
addEventListener('pointerover', e => { const t = e.target.closest?.('[data-tip]'); if (!t) { tip.hidden = true; return; } tip.textContent = t.dataset.tip; tip.hidden = false; const r = t.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = Math.max(8, r.top - 32) + 'px'; });

/* ---------- กราฟ ---------- */
function sparkline(v) {
  const pts = v.series.map((y, i) => [i, y]).filter(p => p[1] !== null); if (pts.length < 2) return h('span');
  const ys = pts.map(p => p[1]).concat(v.band ? [v.band.lo, v.band.hi] : []), a = Math.min(...ys), z = Math.max(...ys, a + 1), W = 150, H = 54, N = v.series.length - 1;
  const X = i => 6 + i * (W - 14) / N, Y = y => H - 7 - (y - a) / (z - a) * (H - 14), last = pts.at(-1), days = S.data.days;
  return svg(`${v.band ? `<rect width="${W}" y="${Y(v.band.hi)}" height="${Math.max(2, Y(v.band.lo) - Y(v.band.hi))}" rx="3" fill="var(--s1)"/>` : ''}
    <path d="M${pts.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="var(--bar)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${X(last[0])}" cy="${Y(last[1])}" r="5" fill="${v.tone === 'low' ? 'var(--red)' : 'var(--bar)'}" stroke="var(--panel)" stroke-width="2"/>
    ${pts.map(p => `<rect x="${X(p[0]) - W / N / 2}" width="${W / N}" height="${H}" fill="transparent" data-tip="${esc(`${p[0] === N ? 'วันนี้' : dayName(days[p[0]].d)} ${fmt(p[1])} ${v.unit}`)}"/>`).join('')}`,
  `viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${v.label} ${pts.length} วันล่าสุด ${pts.map(p => fmt(p[1])).join(' ')}`)}"`);
}
/** แท่งจำนวนครั้งใน 24 ชม. + เส้นเวลาออกรุ่นที่น่าจะเป็นต้นเหตุ */
function bars(b, now, small = innerWidth <= 700) {
  const slots = b.slots || []; if (!slots.length) return null;
  const end = Math.floor(now / 1e3), rel = b.suspect && now - Date.parse(b.suspect.at) < 864e5 ? Math.floor(Date.parse(b.suspect.at) / 1e3) : 0;
  const from = Math.max(end - 86400, Math.min(slots[0][0], rel || Infinity) - 4500), most = small ? 8 : 12;
  const size = [1800, 3600, 7200, 10800].find(s => (end - from) / s <= most) || 10800, t0 = Math.floor(from / size) * size, n = Math.floor((end - t0) / size) + 1;
  const d = Array.from({ length: n }, (_, i) => [t0 + i * size, 0]);
  for (const [t, c] of slots) { const i = Math.floor((t - t0) / size); if (i >= 0 && i < n) d[i][1] += c; }
  const W = small ? 358 : 700, H = 104, k = W / n, y0 = H + 30, top = Math.max(...d.map(x => x[1]), 1), w = Math.min(24, k * .6), rx = rel ? (rel - t0) / size * k : 0, right = rx < W / 2, step = Math.ceil(n / (small ? 4 : 8));
  const every = { 1800: 'ครึ่งชั่วโมง', 3600: 'ชั่วโมง', 7200: '2 ชั่วโมง', 10800: '3 ชั่วโมง' }[size], hm = t => clock(t * 1e3);
  return h('div.chart', h('div.dim', { style: 'font-size:14px' }, `จำนวนครั้งที่พัง ทุก${every}`), svg(`<line x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--line)"/>
    ${rel ? `<line x1="${rx}" x2="${rx}" y1="4" y2="${y0}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text class="val" x="${rx + (right ? 8 : -8)}" y="14" text-anchor="${right ? 'start' : 'end'}">ออกรุ่น ${esc(b.suspect.v)} ${hm(rel)}</text>` : ''}
    ${d.map(([t, c], i) => { const x = i * k + k / 2, hh = c / top * (H - 26), y = y0 - hh, r = Math.min(4, hh); return `${c ? `<path d="M${x - w / 2} ${y0}V${y + r}q0-${r} ${r}-${r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y0}z" fill="var(--bar)"/><text class="val" x="${x}" y="${y - 6}" text-anchor="middle">${c}</text>` : ''}${i % step ? '' : `<text x="${x}" y="${y0 + 18}" text-anchor="middle">${hm(t)}</text>`}<rect x="${i * k}" y="20" width="${k}" height="${H + 10}" fill="transparent" data-tip="${hm(t)} ถึง ${hm(t + size)} ${c} ครั้ง"/>`; }).join('')}`,
  `viewBox="0 0 ${W} ${y0 + 24}" width="100%" style="display:block" role="img" aria-label="จำนวนครั้งที่พัง ทุก${every} ${d.map(([t, c]) => hm(t) + ' ' + c).join(' ')}"`));
}

/* ---------- ข้อมูล ---------- */
const route = () => { const [p, ...r] = location.hash.replace(/^#\/?/, '').split('/'); return { p: Object.hasOwn(PAGES, p) ? p : 'today', a: r }; };
const denied = e => e.status === 403 || e.code === '42501';
const missing = e => e.status === 404 || e.code === 'PGRST202';
/** กำลังโหลดอยู่แล้วมีคนเรียกอีก (เช่น เพิ่งกด "แก้แล้ว") = โหลดซ้ำอีกรอบหลังจบ ไม่ใช่ข้าม ไม่งั้นหน้าจอค้างข้อมูลเก่า */
let loading = null, again = false;
function load() {
  if (loading) { again = true; return loading; }
  return loading = (async () => { try { do { again = false; await loadOnce(); } while (again); } finally { loading = null; } })();
}
async function loadOnce() {
  if (!cloud.user()) return; S.busy = true;
  try {
    const d = await cloud.rpcNow('hub_today'); if (!d?.days) throw new Error('คำตอบจากฐานข้อมูลไม่ครบ');
    S.data = d; S.view = think(d, S.pg.system ? sysTodos(S.pg.system) : null); S.at = Date.parse(d.now); S.err = ''; S.gate = '';
    await Promise.all(S.view.bugs.slice(0, 30).map(async b => { if (b.spot && !S.src.has(b.sig + b.stack_v)) S.src.set(b.sig + b.stack_v, await toSource(b.spot, b.stack_v, BASE)); }));
  } catch (e) { S.gate = denied(e) ? 'denied' : missing(e) ? 'missing' : ''; S.err = e.message || 'โหลดไม่สำเร็จ'; if (S.gate) wipe(); }
  S.busy = false; draw(); if (S.view && !S.pgAt.totals) loadPage('totals'); // ภาพรวมรอบแรก รวมตอนกดลองอีกครั้งหลังเปิดไม่ขึ้น
}
function wipe() { Object.assign(S, { data: null, view: null, rep: null, detail: null, pg: {}, pgErr: {}, pgAt: {}, person: null, work: null, fullMail: '' }); Object.assign(S.find, { q: '', res: null, err: '', asked: '' }); }
/** หน้าผู้ใช้ · การใช้งาน · ระบบ: โหลดตอนเปิดหน้า · ระบบโหลดเงียบ ๆ ทุก 10 นาทีด้วย เพื่อให้เรื่องโควตาขึ้นหน้าวันนี้ */
async function loadPage(name) {
  const t0 = performance.now(); if (name === 'system') checkWeb(); const more = Promise.all(({ usage: ['rooms'], people: ['active', 'writers'] }[name] || []).map(x => loadPage(x))); // รายชื่อแยกคำสั่ง: ยังไม่รัน 0040/0043/0045 หน้าหลักก็เปิดได้
  try { const d = await cloud.rpcNow(RPC[name]).catch(e => { if (name === 'active' && missing(e)) return cloud.rpcNow('hub_active'); throw e; }); if (!cloud.user()) return; /* ยังไม่รัน 0043 = ใช้รายชื่อวันนี้จาก 0041 ไปก่อน */ S.pg[name] = d; S.pgErr[name] = ''; if (name === 'system') { S.dbMs = Math.round(performance.now() - t0); if (S.data) S.view = think(S.data, sysTodos(d)); } }
  catch (e) { S.pgErr[name] = missing(e) ? 'missing' : e.message || 'โหลดไม่สำเร็จ'; }
  S.pgAt[name] = Date.now(); draw(); await more;
}
async function checkWeb() {
  const t0 = performance.now(); let ok = false;
  try { ok = (await fetch('/app/', { cache: 'no-store', signal: AbortSignal.timeout(15000) })).ok; } catch { /* เปิดไม่ได้ */ }
  S.web = { ok, ms: Math.round(performance.now() - t0) }; draw();
}
async function loadReports() {
  try { S.rep = await cloud.rpcNow('hub_report_list'); S.repErr = ''; } catch (e) { S.repErr = e.message; }
  draw();
}
async function loadDetail(kind, id) {
  S.detail = null; S.detailErr = ''; draw();
  try { const d = await cloud.rpcNow('hub_report', { p_kind: kind, p_id: id }); const r = route(); if (r.a[0] === kind && r.a[1] === id) S.detail = d; } catch (e) { S.detailErr = e.message; }
  draw();
}
const refresh = async () => { S.asking = true; draw(); const p = route().p; await Promise.all([load(), p === 'today' && loadPage('totals'), p === 'reports' && loadReports(), RPC[p] && loadPage(p)]); S.asking = false; draw(); };

/* ---------- ปุ่มของบั๊ก ---------- */
const srcOf = b => S.src.get(b.sig + b.stack_v) || null;
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { dialog('คัดลอกเองไม่ได้ เลือกข้อความนี้แทน', [h('div.stack.code', { tabindex: 0, style: 'max-height:50vh;overflow:auto;user-select:all' }, text)]); }
}
const copyBug = b => copy(forClaude(b, { src: srcOf(b) }), 'คัดลอกแล้ว ไปวางให้ Claude ได้เลย');
async function mark(b, state, version) {
  await cloud.rpcNow('hub_bug_mark', { p_sig: b.sig, p_state: state, p_version: version || null });
  const undo = async () => { try { await cloud.rpcNow('hub_bug_mark', { p_sig: b.sig, p_state: b.fixed_in ? 'fixed' : b.state === 'ignored' ? 'ignored' : 'open', p_version: b.fixed_in || null }); await load(); } catch (e) { toast(e.message); } };
  await load();
  toast(state === 'fixed' ? `ปิดแล้ว ถ้าเจออีกในรุ่น ${version} ขึ้นไปจะเตือน` : state === 'ignored' ? 'ย้ายไป "ไม่ใช่บั๊ก" แล้ว' : 'เปิดกลับแล้ว', undo);
}
const bump = v => { const p = v.split('.').map(Number); p[2]++; return p.join('.'); };
function dialog(title, body, submit) {
  const err = h('p.err', { role: 'alert' }), d = h('dialog', { 'aria-label': title, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } },
    h('form', { method: 'dialog', onsubmit: async e => { if (!submit) return; e.preventDefault(); const b = d.querySelector('.pri'); b.disabled = true; try { await submit(d); d.close(); } catch (x) { err.textContent = x.message; } b.disabled = false; } },
      h('h2', title), body, err, h('div.do', submit ? [h('button.btn', { type: 'button', onclick: () => d.close() }, 'ยกเลิก'), h('button.btn.pri', { type: 'submit' }, 'บันทึก')] : h('button.btn', { type: 'submit' }, 'ปิด'))));
  document.body.append(d); d.showModal(); return d;
}
function askFixed(b) {
  const live = S.live?.v || S.data.versions[0]?.v || '', seen = b.vs.at(-1)?.v || live, guess = live && cmp(live, seen) > 0 ? live : seen ? bump(seen) : '';
  dialog('แก้แล้วในรุ่นไหน', [h('p.dim', 'ถ้ารุ่นนี้ขึ้นไปยังเจออีก ระบบจะเตือนว่ากลับมา'), h('input', { name: 'v', value: guess, inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'เลขรุ่น' })],
    async d => { const v = d.querySelector('input').value.trim(); if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v)) throw new Error('ใส่เลขรุ่นแบบ 0.99.52'); await mark(b, 'fixed', v); });
}
const place = b => { const s = srcOf(b); return s ? `${s.file.split('/').pop()} บรรทัด ${s.line}` : b.file ? b.file.split('/').pop() : ''; };
const devText = b => { const known = b.devs.filter(d => d.people); return known.length ? known.slice(0, 4).map(d => `${d.os} ${d.people} คน`).join(' ') : b.devs.slice(0, 4).map(d => `${d.os} ${d.n} ครั้ง`).join(' '); };
function why(b) {
  const row = (k, ...v) => h('li', h('span', k), h('span', ...v)), out = [];
  if (b.state === 'back') out.push(row('เคยแก้แล้ว', 'กดปิดไว้ว่าแก้ในรุ่น ', h('b', b.fixed_in), ' แต่รุ่น ', h('b', b.back.at(-1)), ' ยังเจอ'));
  if (b.suspect) out.push(row(b.suspect.sure ? 'น่าจะเพราะ' : 'อาจเพราะ', 'รุ่น ', h('b', b.suspect.v), b.suspect.sure ? ' เพราะรุ่นก่อนหน้าไม่มีใครเจอเลย' : ` เพราะรุ่นก่อนหน้าไม่มีใครเจอ แต่ยังเจอแค่ ${b.people} คน`));
  else if (b.state !== 'back') out.push(row('สาเหตุ', b.old || b.vs.length > 1 ? `มีมาตั้งแต่รุ่น ${b.first} หรือก่อนหน้า ไม่ได้มาจากรุ่นล่าสุด` : 'ข้อมูลยังไม่พอจะบอกว่ามาจากรุ่นไหน'));
  if (place(b) || b.page) out.push(row('จุดที่พัง', place(b) && h('b', place(b)), b.page && ` ${place(b) ? 'ตอนอยู่' : ''}${/^หน้า/.test(pageName(b.page)) ? '' : 'หน้า'}${pageName(b.page)}`));
  if (b.devs.length) out.push(row('ใครเจอ', devText(b), b.onlyOs && ` เกือบทั้งหมดเป็น ${b.onlyOs}`));
  return h('ul.why', out);
}

/* ---------- หน้าวันนี้ ---------- */
const actions = x => {
  if (x.type === 'bug') return [btn('ดูหลักฐาน', () => { S.tab = 'open'; location.hash = '#/bugs/' + x.id; }, '.sm'), btn('คัดลอกให้ Claude', () => copyBug(x.bug), '.sm')];
  if (x.type === 'report') return [btn('ตรวจ', () => { location.hash = `#/reports/${x.report.kind}/${x.report.id}`; }, '.sm')];
  if (x.type === 'plan') return [btn('ดูโควตา', () => { location.hash = '#/system'; }, '.sm')];
  if (x.type === 'job' || x.type === 'quota') return [btn('คัดลอกให้ Claude', () => copy(`หลังบ้าน SABAii แจ้งว่า: ${x.title}\n${x.sub}\nช่วยหาสาเหตุและบอกวิธีแก้ทีละขั้น (โปรเจกต์ Supabase ของแอป · งานตั้งเวลาอยู่ใน supabase/migrations)`, 'คัดลอกแล้ว ไปวางให้ Claude ได้เลย'), '.sm')];
  return [];
};
function leadCard(x) {
  if (!x && S.view.unknown.includes('บั๊กจากเครื่องผู้ใช้')) return h('section.sheet.lead', h('h2', 'รอข้อมูลชุดแรก'), h('p.dim', 'บั๊กกับจำนวนคนใช้จะขึ้นเมื่อมีคนเปิดแอปรุ่น 0.99.52 ขึ้นไป เก็บครบ 7 วันแล้วระบบจะเริ่มบอกได้ว่าวันไหนผิดปกติ'));
  if (!x) return h('section.sheet.lead', h('h2', 'ไม่มีเรื่องต้องทำตอนนี้'), h('p.dim', S.view.unknown.length ? `ยังเช็กไม่ได้: ${S.view.unknown.join(' ')}` : 'ถ้ามีบั๊กใหม่ มีรายงาน หรือแจ้งเตือนไม่ออก จะขึ้นตรงนี้พร้อมสาเหตุ'));
  const b = x.bug;
  return h('section.sheet.lead', h('div.t', h('h2', x.title), h('p.dim', x.sub, x.more && ` ${x.more}`)), b && h('div.see', bars(b, S.at), why(b)),
    h('div.do', b ? [btn('คัดลอกให้ Claude แก้', () => copyBug(b), '.pri'), btn('ดูหลักฐาน', () => { S.tab = 'open'; location.hash = '#/bugs/' + b.sig; }), btn('แก้แล้ว', () => askFixed(b))]
      : x.type === 'report' ? btn('ตรวจ', () => { location.hash = `#/reports/${x.report.kind}/${x.report.id}`; }, '.pri') : actions(x)));
}
const numbers = v => h('section.sheet.vit', h('h2', 'ตัวเลขสำคัญ'), v.vitals.map(x => { const none = x.value === null;
  return h('div.r' + (none ? '.none' : ''), h('div', h('div.l', x.label), h('div.v.n', none ? '–' : x.unit === '%' ? fmt(x.value) + '%' : [fmt(x.value), ' ', h('small', x.unit)]), h('div.j' + (x.tone ? '.' + x.tone : '') + (x.band ? '' : '.dim'), x.judge)), sparkline(x)); }),
h('div.k', h('i'), 'ช่วงปกติ เทียบกับเวลาเดียวกันของ 14 วันที่ผ่านมา'));
/** ภาพรวม: วันนี้ · 7 วัน · 30 วัน · ทั้งหมด (hub_totals) · ยังไม่ได้รัน 0036 หรือโหลดไม่ขึ้น = ใช้ตัวเลขของวันนี้แบบเดิม */
function mini(r, days) {
  const have = r.days.filter(x => x !== null).length; if (have < 7) return h('span.dim', `เก็บแล้ว ${have} จาก 7 วัน`);
  const W = 180, H = 34, k = W / r.days.length, pc = r.unit === '%', known = r.days.filter(x => x !== null), top = Math.max(...known, 1), low = pc ? Math.min(...known, 90) - 5 : 0;
  return svg(`<line x2="${W}" y1="${H - .5}" y2="${H - .5}" stroke="var(--line)"/>${r.days.map((x, i) => { const y = x === null || !x ? 0 : Math.max(2, (x - low) / (top - low) * (H - 3));
    return `${y ? `<rect x="${(i * k + 1).toFixed(1)}" y="${(H - 1 - y).toFixed(1)}" width="${k - 2}" height="${y.toFixed(1)}" rx="1.5" fill="var(--bar)"/>` : ''}<rect x="${i * k}" width="${k}" height="${H}" fill="transparent" data-tip="${esc(`${i === r.days.length - 1 ? 'วันนี้' : dayName(days[i])} ${x === null ? 'ยังไม่ได้เก็บข้อมูล' : fmt(x) + (pc ? '%' : ' ' + r.unit)}`)}"/>`; }).join('')}`,
  `viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${r.label} 30 วันล่าสุด ${r.days.map(x => (x === null ? 'ไม่มีข้อมูล' : fmt(x))).join(' ')}`)}"`);
}
function overview() {
  const d = S.pg.totals, err = S.pgErr.totals; if (!d) return h('section.sheet.sum', h('h2', 'ภาพรวม'), h('p.dim', 'กำลังนับ'));
  const t = totals(d), cell = (c, v) => h('td' + (c.v === null ? '.none' : ''), { 'data-v': v }, h('div.v.n', c.v === null ? '–' : c.show), c.text && h('div.j' + (c.tone ? '.' + c.tone : ''), c.text));
  return h('section.sheet.sum', h('h2', 'ภาพรวม'), h('p.dim', t.text), err && h('p.low', { role: 'alert' }, `อัปเดตไม่สำเร็จ ตัวเลขนี้เป็นของ ${clock(d.now)}`),
    h('table.tot', h('thead', h('tr', h('td'), ['วันนี้', '7 วัน', '30 วัน', 'ทั้งหมด'].map(x => h('th', { scope: 'col' }, x)), h('th.g', { scope: 'col' }, 'รายวัน 30 วัน'))),
      h('tbody', t.rows.map(r => h('tr', h('th', { scope: 'row' }, r.label), r.cells.map((c, i) => cell(c, ['วันนี้', '7 วัน', '30 วัน'][i])), cell(r.all, 'ทั้งหมด'), h('td.g', mini(r, t.days)))))));
}
const today = v => [h('h1', { tabindex: -1 }, v.verdict), h('div.sub.dim', `ระบบตรวจล่าสุด ${clock(S.at)}`, h('button', { type: 'button', onclick: refresh, disabled: S.asking }, S.asking ? 'กำลังตรวจ' : 'ตรวจอีกครั้ง')), stale(),
  !S.pg.totals && S.pgErr.totals ? [h('div.grid', leadCard(v.lead), numbers(v)), h('p.dim.need', S.pgErr.totals === 'missing' ? 'ตัวเลข 7 วัน 30 วัน และทั้งหมด จะขึ้นหลังรันไฟล์ 20261226_0036_dev_hub_totals.sql ใน Supabase' : 'โหลดตัวเลข 7 วัน 30 วัน และทั้งหมดไม่สำเร็จ กดตรวจอีกครั้งเพื่อลองใหม่')]
    : h('div.over', leadCard(v.lead), overview()),
  v.rest.length > 0 && [h('h2', 'เรื่องอื่นที่ระบบเจอ'), h('div.sheet', v.rest.slice(0, 12).map(x => h('div.todo', h('span', tag(x.tag)), h('div', h('div.m', x.title), h('div.d', x.sub)), h('div.do', actions(x)))))],
  h('h2', 'ระบบที่ตรวจแล้วปกติ'), h('div.sheet.sys', v.ok.map(x => h('span', tick(), x)), (v.lead || v.unknown.includes('บั๊กจากเครื่องผู้ใช้')) && v.unknown.map(x => h('span.un', `ยังเช็กไม่ได้: ${x}`)))];
const stale = () => { const p = route().p, err = RPC[p] ? S.pgErr[p] : S.err, at = RPC[p] ? S.pg[p]?.now : S.at; return err && h('div.warn', { role: 'alert' }, h('span', `อัปเดตไม่สำเร็จ ${err === 'missing' ? '' : err} ตัวเลขข้างล่างเป็นของ ${clock(at)}`), h('button.btn.sm', { type: 'button', onclick: refresh }, 'ลองอีกครั้ง')); };

/* ---------- บั๊ก ---------- */
const inTab = (b, t) => (t === 'open' ? b.state === 'open' || b.state === 'back' : b.state === t);
function bugsPage(v, sel) {
  const target = sel && v.bugs.find(b => b.sig === sel); if (target && !inTab(target, S.tab)) S.tab = inTab(target, 'open') ? 'open' : target.state;
  const list = v.bugs.filter(b => inTab(b, S.tab)), count = t => v.bugs.filter(b => inTab(b, t)).length;
  const all = [...new Map([...S.data.versions.map(x => [x.v, x.at]), ...v.bugs.flatMap(b => b.vs.map(x => [x.v, null]))].reverse()).entries()].sort((a, b) => cmp(a[0], b[0])), vers = all.slice(innerWidth <= 700 ? -4 : -5);
  const at = Object.fromEntries(S.data.versions.map(x => [x.v, x.at])), fresh = v.bugs.filter(b => b.isNew).length, back = v.bugs.filter(b => b.state === 'back').length, newest = vers.at(-1)?.[0];
  const head = !v.bugs.length ? (v.unknown.includes('บั๊กจากเครื่องผู้ใช้') ? 'ยังไม่ได้เก็บข้อมูลบั๊ก' : '7 วันนี้ไม่มีบั๊ก') : back ? `มีบั๊กกลับมา ${back} ตัว` : fresh ? `มีบั๊กใหม่ ${fresh} ตัว` : count('open') ? `มีบั๊กที่ยังเปิดอยู่ ${count('open')} ตัว` : 'ไม่มีบั๊กที่ต้องแก้';
  const cell = (b, ver) => { const x = b.vs.find(y => y.v === ver), n = x ? x.people : 0, c = !x ? 0 : n < 4 ? 1 : n < 10 ? 2 : 3; return h(`td.c.c${c}.n` + (b.fixed_in === ver ? '.fix' : ''), { 'data-v': ver, 'data-tip': x ? `รุ่น ${ver} ${x.people} คน ${x.n} ครั้ง` : null }, h('i', x ? n || `${x.n}×` : '–')); };
  return [h('h1', { tabindex: -1 }, head), h('div.sub.dim', 'จำนวนคนที่เจอในแต่ละรุ่น 7 วันล่าสุด'), stale(),
    v.bugs.length > 0 && h('div.tabs', { role: 'group', 'aria-label': 'สถานะ' }, [['open', 'ยังเปิดอยู่'], ['fixed', 'แก้แล้ว'], ['ignored', 'ไม่ใช่บั๊ก']].map(([t, l]) => h('button', { type: 'button', 'aria-pressed': String(S.tab === t), onclick: () => { S.tab = t; if (route().a[0]) location.hash = '#/bugs'; else draw(); } }, `${l} ${count(t)}`))),
    h('div.sheet', { style: v.bugs.length ? '' : 'margin-top:18px' }, !list.length ? h('div.empty', h('b', v.bugs.length ? 'ไม่มีรายการในแท็บนี้' : head), !v.bugs.length && (v.unknown.includes('บั๊กจากเครื่องผู้ใช้') ? 'เริ่มเก็บเมื่อมีคนเปิดแอปรุ่น 0.99.52 ขึ้นไป' : 'ถ้าแอปพังบนเครื่องใคร จะขึ้นที่นี่เอง'))
      : [h('table.rel', { style: `--cols:${vers.length}` }, h('colgroup', h('col'), vers.map(() => h('col.vc'))), h('thead', h('tr', h('th', { scope: 'col' }, 'บั๊ก'), vers.map(([x]) => h('th.n', { scope: 'col' }, x, h('br'), at[x] ? when(at[x], S.at).replace(/ \d\d:\d\d$/, '') : '')))),
        h('tbody', list.map(b => { const on = sel === b.sig;
          return [h('tr' + (on ? '.on' : ''), h('td.w', h('button', { type: 'button', 'aria-expanded': String(on), onclick: () => { location.hash = on ? '#/bugs' : '#/bugs/' + b.sig; } }, h('span.m', bugName(b)), h('span.d', b.state === 'back' ? [tag('back'), ' '] : b.isNew ? [tag('new'), ' '] : '', `${b.people ? b.people + ' คน ' : ''}${b.n} ครั้ง ล่าสุด ${when(b.last_at, S.at)}`))), vers.map(([x]) => cell(b, x))),
            on && h('tr.x', h('td.x', { colspan: vers.length + 1 }, evidence(b)))]; }))),
      h('div.key', h('span', h('i', { style: 'background:var(--s1)' }), '1 ถึง 3 คน'), h('span', h('i', { style: 'background:var(--s2)' }), '4 ถึง 9 คน'), h('span', h('i', { style: 'background:var(--s3)' }), '10 คนขึ้นไป'), h('span', '× คือครั้ง จากคนที่ยังไม่เข้าสู่ระบบ'), list.some(b => b.fixed_in) && h('span', h('i', { style: 'width:3px;border-radius:0;background:var(--ok)' }), 'รุ่นที่กดว่าแก้แล้ว'))])];
}
const bugName = b => { const m = b.msg || ''; return m.length > 160 ? m.slice(0, 160) + '…' : m; };
function evidence(b) {
  const s = srcOf(b), other = b.stack_v && !s && S.live?.min;
  return h('div.open', h('div', h('h3', 'ระบบอ่านว่า'), why(b), h('h3', 'ข้อความจากเครื่อง'), h('div.stack.code', `${b.msg}\n${b.stack || '(ไม่มีตำแหน่งในโค้ด)'}`), other && h('p.dim', { style: 'font-size:14px;margin-top:6px' }, `เลขบรรทัดเป็นของไฟล์ที่ย่อแล้วในรุ่น ${b.stack_v}`),
    h('div.do', btn('คัดลอกให้ Claude แก้', () => copyBug(b), '.pri'), b.state === 'open' || b.state === 'back' ? [btn('แก้แล้ว', () => askFixed(b)), btn('ไม่ใช่บั๊ก', () => mark(b, 'ignored'))] : btn('เปิดกลับ', () => mark(b, 'open')))),
  h('div', bars(b, S.at, true) || h('p.dim', 'ไม่เกิดเลยใน 24 ชั่วโมงนี้'), h('ul.why', [['เจอครั้งแรก', b.old ? `${dayName(b.old.first)} หรือก่อนหน้า` : when(b.first_at, S.at)], ['ล่าสุด', when(b.last_at, S.at)], ['หน้า', (b.routes || []).slice(0, 4).map(r => `${pageName(r.r)} ${r.n} ครั้ง`).join(' ')],
    ['เบราว์เซอร์', [...new Set((b.uas || []).map(u => { const x = device(u.ua); return `${x.os} ${x.br}`.trim(); }))].slice(0, 5).join(', ')], ['ออฟไลน์', b.offline ? `${b.offline} จาก ${b.n} ครั้ง` : '']].filter(x => x[1]).map(([k, x]) => h('li', h('span', k), h('span', x))))));
}

/* ---------- รายงาน ---------- */
const HID = { admin: 'คุณซ่อนไว้', auto: 'ซ่อนอยู่', gone: 'เจ้าของลบไปแล้ว' };
const DID = { view: 'เปิดดู', hide: 'ซ่อน', restore: 'คืน', close: 'ปิดเรื่อง' };
const reasons = r => (r || []).map(x => REASON[x] || x).join(' ');
function reportsPage() {
  const r = S.rep; if (!r) return [h('h1', { tabindex: -1 }, 'รายงาน'), S.repErr ? failed(S.repErr, loadReports) : bones()];
  const open = r.rows.filter(x => x.status === 'open').sort((a, b) => b.reasons.includes('self_harm') - a.reasons.includes('self_harm') || b.people - a.people), done = r.rows.filter(x => x.status !== 'open');
  const row = x => h('div.todo', h('span', h('span.tag' + (x.status === 'open' ? '.t-report' : ''), x.status === 'open' ? 'รอตรวจ' : 'ปิดแล้ว')), h('div', h('div.m', `${KIND[x.kind]}ถูกแจ้งว่า${reasons(x.reasons)}`), h('div.d', `${x.people} คนแจ้ง ${HID[x.hidden] || 'แสดงอยู่'} ${when(x.handled_at || x.last_at, S.at || Date.parse(r.now))}`)),
    h('div.do', btn(x.status === 'open' ? 'ตรวจ' : 'ดู', () => { location.hash = `#/reports/${x.kind}/${x.id}`; }, '.sm')));
  return [h('h1', { tabindex: -1 }, open.length ? `มี ${open.length} เรื่องรอคุณตรวจ` : 'ไม่มีรายงานค้าง'), S.repErr && failed(S.repErr, loadReports),
    h('div.sheet', { style: 'margin-top:18px' }, open.length ? open.map(row) : h('div.empty', 'เมื่อมีนักเรียนกดรายงานเนื้อหาในแอป จะขึ้นที่นี่')),
    done.length > 0 && [h('h2', 'ปิดแล้ว'), h('div.sheet', done.slice(0, 30).map(row))],
    r.log.length > 0 && [h('h2', 'ประวัติการตรวจ'), h('div.sheet.pad', h('ul.log', r.log.slice(0, 20).map(l => h('li', h('span', `${l.who} ${DID[l.action] || l.action}${KIND[l.kind] || ''}`), h('span.n', when(l.at, Date.parse(r.now)))))))]];
}
function photo(bucket, path) {
  const f = h('figure', btn('แสดงรูป', async () => { const b = await cloud.reportedPhoto(bucket, path), u = URL.createObjectURL(b); f.replaceChildren(h('img', { src: u, alt: 'รูปที่ถูกรายงาน', onload: () => URL.revokeObjectURL(u) })); })); return f;
}
function reportDetail(kind, id) {
  const back = h('a.back', { href: '#/reports' }, 'กลับไปรายการรายงาน'), d = S.detail;
  if (!d) return [back, S.detailErr ? failed(S.detailErr, () => loadDetail(kind, id)) : bones()];
  const s = d.snapshot || {}, now = S.at || Date.now(), rs = d.reports || [], self = rs.some(r => r.reason === 'self_harm'), closed = rs.every(r => r.status !== 'open');
  const act = a => async () => { const got = await cloud.rpcNow('hub_report_set', { p_kind: kind, p_id: id, p_action: a }); toast(a === 'hide' ? 'ซ่อนแล้ว ไม่มีใครเห็นในแอป' : a === 'restore' ? 'คืนแล้ว กลับไปแสดงในแอป' : 'ปิดเรื่องแล้ว'); d.hidden = got; d.reports.forEach(r => { r.status = got && got !== 'gone' ? 'actioned' : 'dismissed'; }); d.log.unshift({ at: new Date().toISOString(), action: a, who: 'คุณ' }); draw(); load(); loadReports(); };
  const text = kind === 'profile' ? [['ชื่อ', s.name], ['ชื่อผู้ใช้', s.username && '@' + s.username], ['แนะนำตัว', s.bio]].filter(x => x[1]).map(([k, v]) => `${k}: ${v}`) : [s.title, s.subject && `วิชา ${s.subject}`, s.body].filter(Boolean);
  return [back, h('h1', { tabindex: -1 }, `${KIND[kind] || 'เนื้อหา'}ถูกแจ้งว่า${reasons([...new Set(rs.map(r => r.reason))])}`), h('div.sub.dim', d.hidden ? HID[d.hidden] : 'ตอนนี้ยังแสดงอยู่ในแอป'),
    h('div.rep', h('section.sheet', h('h3', 'เนื้อหาตอนที่ถูกรายงาน'), text.length ? text.map(t => h('div.quote', t)) : h('p.dim', 'ไม่มีข้อความ'), s.photo && photo('room-photos', s.photo), kind === 'note' && s.kind === 'image' && s.file && photo('attachments', s.file), kind === 'profile' && /^https:\/\//.test(s.avatar || '') && avatar(s.avatar),
      self && h('p', { style: 'margin-top:16px' }, 'ถ้าอ่านแล้วน่าเป็นห่วง รีบบอกครูหรือผู้ปกครอง สายด่วนสุขภาพจิต ', h('b', '1323'), ' โทรได้ 24 ชั่วโมง'),
      h('div.do', d.hidden === 'gone' ? !closed && btn('ปิดเรื่อง', act('close'), '.pri') : d.hidden ? [!closed && btn('ให้ซ่อนต่อ และปิดเรื่อง', d.hidden === 'auto' ? act('hide') : act('close'), '.pri'), btn('คืนให้แสดงในแอป', act('restore'))] : [btn('ซ่อนจากแอป', act('hide'), '.pri'), !closed && btn('ไม่ผิด ปิดเรื่อง', act('close'))])),
    h('section.sheet', h('h3', 'รายละเอียด'), h('ul.why', { style: 'margin-top:0' }, [['เจ้าของ', d.owner || 'ไม่มีชื่อ'], ['ห้อง', d.room], ['โพสต์เมื่อ', s.at && when(s.at, now)], ['เรื่องอื่น', d.others ? `คนนี้ถูกรายงานอีก ${d.others} เรื่อง` : 'คนนี้ไม่เคยถูกรายงานเรื่องอื่น']].filter(x => x[1]).map(([k, v]) => h('li', h('span', k), h('span', v)))),
      h('h3', `มี ${rs.length} คนแจ้ง`), h('ul.log', rs.map(r => h('li', h('span', REASON[r.reason] || r.reason, r.details && `: ${r.details}`), h('span.n', when(r.at, now))))),
      h('h3', 'ประวัติของเรื่องนี้'), h('ul.log', d.log.map(l => h('li', h('span', `${l.who} ${DID[l.action] || l.action}`), h('span.n', when(l.at, now)))))))];
}
const avatar = url => { const f = h('figure', btn('แสดงรูปโปรไฟล์', () => { f.replaceChildren(h('img', { src: url, alt: 'รูปโปรไฟล์ที่ถูกรายงาน', referrerpolicy: 'no-referrer', style: 'max-height:200px' })); })); return f; };

/* ---------- โครงหน้า ---------- */
const failed = (msg, again) => h('div.sheet.empty', { style: 'margin-top:18px', role: 'alert' }, h('b', 'โหลดไม่สำเร็จ'), msg, h('div', { style: 'margin-top:14px' }, btn('ลองอีกครั้ง', again)));
const bones = () => h('div.grid', { 'aria-busy': 'true', 'aria-label': 'กำลังโหลด' }, h('div.bone', { style: 'height:420px' }), h('div.bone', { style: 'height:420px' }));
function shell(body) {
  const r = route(), v = S.view, nb = v ? v.bugs.filter(b => b.state === 'back' || b.isNew).length : 0, nr = S.data?.reports.length || 0;
  return h('div.wrap', h('header.top', h('div.logo', 'SABAii Hub'), h('nav', { 'aria-label': 'เมนู' }, Object.entries(PAGES).map(([p, l]) => [p, l, { bugs: nb, reports: nr }[p] || 0]).map(([p, l, n]) => h('a', { href: '#/' + p, 'aria-current': r.p === p ? 'page' : null }, l, n > 0 && h('b.n', String(n))))),
    h('div.side', h('button', { type: 'button', onclick: () => { window.hubTheme.toggle(); draw(); } }, document.documentElement.dataset.t === 'dark' ? 'ธีมสว่าง' : 'ธีมมืด'), h('button', { type: 'button', onclick: async () => { await cloud.signOut(); location.hash = ''; } }, 'ออกจากระบบ'))),
  h('main', body));
}
const gate = (title, text, ...more) => h('main.gate', h('div.logo', 'SABAii Hub'), h('h1', { tabindex: -1 }, title), h('p.dim', text), more);
let mail = '';
function signIn(step = 'mail', msg = '') {
  const err = h('p.err', { role: 'alert' }, msg), run = (fn) => async e => { e.preventDefault(); const f = e.currentTarget, b = f.querySelector('.pri'); b.disabled = true; err.textContent = ''; try { await fn(f); } catch (x) { err.textContent = x.code === 'otp_disabled' || /signups? not allowed/i.test(x.message) ? 'ไม่มีบัญชี SABAii ที่ใช้อีเมลนี้' : x.message; } b.disabled = false; };
  app.replaceChildren(step === 'mail'
    ? gate('เข้าหลังบ้าน', 'ใช้อีเมลเดียวกับบัญชี SABAii ที่เป็นผู้ดูแล', h('form', { onsubmit: run(async f => { mail = f.mail.value.trim(); await cloud.sendEmailCode(mail, { create: false }); signIn('code'); }) }, h('label', { for: 'mail' }, 'อีเมล'), h('input', { id: 'mail', name: 'mail', type: 'email', required: true, autocomplete: 'email', value: mail }), err, h('button.btn.pri', { type: 'submit' }, 'ส่งรหัสไปที่อีเมล')),
      h('p.dim', { style: 'margin-top:18px' }, 'เข้าแอปในเบราว์เซอร์นี้อยู่แล้ว หน้านี้จะเข้าให้เอง ', h('a', { href: '/app/' }, 'เปิดแอป')))
    : gate('ใส่รหัสจากอีเมล', `ส่งไปที่ ${mail}`, h('form', { onsubmit: run(async f => { await cloud.verifyEmailCode(mail, f.code.value); start(); }) }, h('label', { for: 'code' }, 'รหัส'), h('input', { id: 'code', name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', required: true, maxlength: 10 }), err, h('button.btn.pri', { type: 'submit' }, 'เข้าหลังบ้าน')), h('button.btn', { type: 'button', style: 'margin-top:10px', onclick: () => signIn('mail') }, 'ใช้อีเมลอื่น')));
  app.querySelector('input').focus();
}
const P = createPages({ S, h, svg, esc, fmt, btn, tick, tag, bones, failed, stale, draw, refresh, missing, toast, cloud, actions, copyText: t => copy(t, 'คัดลอกแล้ว เติมปัญหาที่ผู้ใช้บอกแล้ววางให้ Claude') });
let lastRoute = '';
function draw() {
  if (!cloud.user()) return;
  const out = async () => { await cloud.signOut(); };
  if (S.gate === 'denied') return app.replaceChildren(gate('บัญชีนี้ไม่ใช่ผู้ดูแล', cloud.user().email ? `ตอนนี้เข้าด้วย ${cloud.user().email}` : '', h('div', { style: 'margin-top:20px' }, btn('เข้าด้วยบัญชีอื่น', out, '.pri'))));
  if (S.gate === 'missing') return app.replaceChildren(gate('หลังบ้านยังไม่พร้อม', 'ยังไม่ได้ติดตั้งส่วนของหลังบ้านในฐานข้อมูล (ไฟล์ 20261226_0033_dev_hub.sql)', h('div', { style: 'margin-top:20px' }, btn('ลองอีกครั้ง', load, '.pri'))));
  const r = route(), key = r.p + r.a.join('/'), v = S.view, act = document.activeElement, keep = act && app.contains(act) ? [...app.querySelectorAll('button,a,input')].indexOf(act) : -1, y = scrollY;
  const sel = act?.type === 'search' ? act.selectionStart : null;
  const body = !v ? (S.err ? [h('h1', { tabindex: -1 }, 'โหลดหลังบ้านไม่ได้'), failed(S.err, load)] : bones()) : r.p === 'bugs' ? bugsPage(v, r.a[0]) : r.p === 'reports' ? (r.a[1] ? reportDetail(r.a[0], r.a[1]) : reportsPage()) : r.p === 'people' ? (r.a[0] ? P.personPage(r.a[0]) : P.peoplePage()) : r.p === 'usage' ? P.usagePage() : r.p === 'survey' ? P.surveyPage() : r.p === 'system' ? P.systemPage() : today(v);
  tip.hidden = true; app.replaceChildren(shell([body].flat(9)));
  document.title = PAGES[r.p] + ' · SABAii Hub';
  if (key === lastRoute) { if (keep >= 0) { const f = act.id ? document.getElementById(act.id) : app.querySelectorAll('button,a,input')[keep]; f?.focus({ preventScroll: true }); if (sel !== null && f?.setSelectionRange) f.setSelectionRange(sel, sel); } scrollTo(0, y); }
  lastRoute = key;
}
function onRoute(first) {
  const r = route(), was = lastRoute;
  if (r.p === 'reports' && r.a[1]) loadDetail(r.a[0], r.a[1]); else if (r.p === 'reports') { if (!S.rep) loadReports(); else { draw(); loadReports(); } }
  else if (r.p === 'people' && r.a[0]) P.loadPerson(r.a[0]); else if (RPC[r.p]) { draw(); if (Date.now() - (S.pgAt[r.p] || 0) > 60_000 || S.pgErr[r.p]) loadPage(r.p); } else draw();
  if (first !== true && !(r.p === 'bugs' && was.startsWith('bugs'))) { scrollTo(0, 0); app.querySelector('h1')?.focus({ preventScroll: true }); }
}
async function start() { S.gate = ''; S.err = ''; app.replaceChildren(shell(bones())); S.live = await deployed(BASE); await load(); if (S.view) { onRoute(true); if (route().p !== 'system') loadPage('system'); } }
addEventListener('hashchange', () => { if (cloud.user() && S.view) onRoute(); });
let wide = innerWidth <= 700; addEventListener('resize', () => { if (wide !== (innerWidth <= 700)) { wide = !wide; draw(); } });
cloud.onChange(u => { if (!u) { wipe(); Object.assign(S, { gate: '', err: '' }); lastRoute = ''; signIn(); } });
// อัปเดตเองทุกนาทีตอนเปิดดูอยู่ · กล่องเปิดค้าง = ยังไม่วาดทับ
const idle = () => document.visibilityState === 'visible' && !document.querySelector('dialog[open]') && cloud.user() && S.view && !(['reports', 'people'].includes(route().p) && route().a.length);
const every = () => { load(); const p = route().p, old = (n, m) => Date.now() - (S.pgAt[n] || 0) > m * 6e4 - 5000; if (p === 'today' && old('totals', 5)) loadPage('totals'); if (RPC[p] && old(p, 5)) loadPage(p); else if (old('system', 10)) loadPage('system'); };
setInterval(() => { if (idle()) every(); }, 60_000);
document.addEventListener('visibilitychange', () => { if (idle() && Date.now() - S.at > 60_000) every(); });
if (cloud.user()) start(); else signIn();
