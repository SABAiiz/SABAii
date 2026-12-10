// SABAii Hub — ห้องควบคุมของเจ้าของ (/hub/)
// ใช้บัญชีเดียวกับแอป (เข้าสู่ระบบในแอปบนเบราว์เซอร์เดียวกันแล้วเปิดหน้านี้) · สิทธิ์จริงเช็กในฐานข้อมูล (role = 'admin') ทุกคำสั่ง
// เห็นแต่ตัวเลขรวม + สิ่งที่ถูกรายงาน — ไม่เปิดอ่านงาน/โน้ต/แชทส่วนตัวของเด็ก

const { createCloud } = await import('../app/src/data/cloud.js').catch(() => import('../src/data/cloud.js'));
const cloud = createCloud();
const $ = s => document.querySelector(s);
const main = $('#main');

/* ---------- เครื่องมือเล็ก ๆ ---------- */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
const put = (el, ...kids) => { el.replaceChildren(); for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k)); };
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); }
const n = v => Number(v || 0).toLocaleString('th-TH');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
const TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function when(iso) {
  if (!iso) return '—';
  const d = new Date(iso), s = (Date.now() - d) / 1000;
  if (s < 60) return 'เมื่อสักครู่';
  if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.ที่แล้ว`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} วันที่แล้ว`;
  return `${d.getDate()} ${TH_MONTH[d.getMonth()]}`;
}
function delta(now, prev) {
  if (!prev && !now) return null;
  const p = prev ? Math.round(((now - prev) / prev) * 100) : 100;
  if (p === 0) return null;
  return h('span', { class: 'delta ' + (p > 0 ? 'up' : 'down') }, (p > 0 ? '▲' : '▼') + Math.abs(p) + '%');
}
async function rpc(name, body) {
  try { return await cloud.rpc(name, body); }
  catch (e) {
    if (e.status === 401) { gate('signin'); throw e; }
    if (e.code === '42501' || /admin only/.test(e.message)) { gate('notadmin'); throw e; }
    throw e;
  }
}

/* ---------- เข้าได้ไหม ---------- */
function gate(kind) {
  $('#tabs').hidden = true; $('#refresh').hidden = true;
  const u = cloud.user();
  put(main, h('div', { class: 'gate' },
    kind === 'signin'
      ? [h('h1', 'เข้าสู่ระบบก่อน'), h('p', 'เข้าสู่ระบบในแอป SABAii บนเบราว์เซอร์นี้ด้วยบัญชีผู้ดูแล แล้วกลับมาหน้านี้'),
         h('a', { class: 'btn main', href: '/app/' }, 'ไปเข้าสู่ระบบ')]
      : [h('h1', 'บัญชีนี้ยังไม่ใช่ผู้ดูแล'), h('p', `ตอนนี้เข้าอยู่ด้วย ${u?.email || 'บัญชีที่ไม่มีอีเมล'} — ใช้บัญชีผู้ดูแลแทน หรือบอก Claude ให้เพิ่มบัญชีนี้เป็นผู้ดูแล`),
         h('a', { class: 'btn', href: '/app/#/me' }, 'เปลี่ยนบัญชีในแอป')]));
}

/* ---------- หน้า ---------- */
const TABS = { '': home, reports, notice, log };
let data = null, liveVersion = null;

async function load() {
  data = await rpc('hub_overview');
  const b = $('#badge'); b.hidden = !data.reports.open_items; b.textContent = data.reports.open_items;
  $('#tabs').hidden = false; $('#refresh').hidden = false;
}
async function route() {
  const key = location.hash.replace(/^#\/?/, '');
  const page = TABS[key] ? key : '';
  document.querySelectorAll('#tabs a').forEach(a => a.toggleAttribute('aria-current', (a.getAttribute('href') === '#/' + page)));
  try { if (!data) await load(); await TABS[page](); }
  catch (e) { if (e.status !== 401 && e.code !== '42501' && !/admin only/.test(e.message)) put(main, h('p', { class: 'muted center' }, 'โหลดไม่สำเร็จ: ' + e.message)); }
}

/* ภาพรวม — เป้าหมายของแอปก่อน แล้วเรื่องที่ต้องดู แล้วตัวเลขที่เหลือ */
async function home() {
  const g = data.goal, u = data.users, ontime = pct(g.ontime_7d, g.due_7d);
  const alerts = [];
  if (data.reports.open_items) alerts.push(['bad', `มีเนื้อหาถูกรายงาน ${n(data.reports.open_items)} ชิ้น รอตัดสิน`, '#/reports', 'ดู']);
  const pushAge = data.push.last_sent ? (Date.now() - new Date(data.push.last_sent)) / 36e5 : Infinity;
  if (data.push.devices && pushAge > 30) alerts.push(['bad', `ระบบแจ้งเตือนไม่ได้ส่งอะไรมา ${Number.isFinite(pushAge) ? Math.floor(pushAge) + ' ชม.' : 'เลย'} — อาจเสีย`, null]);
  if (g.kids_overdue) alerts.push(['warn', `เด็ก ${n(g.kids_overdue)} คนมีงานเลยกำหนดค้าง (รวม ${n(g.overdue_now)} งาน ใน 30 วัน)`, null]);
  if (data.leaving.d30) alerts.push(['warn', `มีคนลบบัญชี ${n(data.leaving.d30)} คนใน 30 วัน`, '#/log', 'ดูเหตุผล']);
  if (data.notice?.body && (!data.notice.until_at || new Date(data.notice.until_at) > new Date())) alerts.push(['good', 'ประกาศกำลังโชว์ในแอป', '#/notice', 'แก้']);
  if (!alerts.length) alerts.push(['good', 'ไม่มีเรื่องต้องจัดการตอนนี้', null]);

  const max = Math.max(1, ...data.days.map(d => Math.max(d.noted, d.done)));
  put(main,
    h('section', { class: 'hero' },
      h('div', { class: 'k' }, 'งานที่ครบกำหนดใน 7 วันที่ผ่านมา · ส่งทันกำหนด'),
      h('div', { class: 'big' }, ontime == null ? '—' : ontime, ontime == null ? null : h('small', '%')),
      h('div', { class: 'sub' }, g.due_7d ? `ทันกำหนด ${n(g.ontime_7d)} จาก ${n(g.due_7d)} งาน · ทำเสร็จรวม ${n(g.due_7d_done)} งาน` : 'ยังไม่มีงานที่ครบกำหนดในสัปดาห์นี้'),
      h('div', { class: 'row' },
        h('div', h('b', n(g.noted_7d), delta(g.noted_7d, g.noted_prev)), h('span', 'งานที่จด 7 วัน')),
        h('div', h('b', n(g.done_7d), delta(g.done_7d, g.done_prev)), h('span', 'ทำเสร็จ 7 วัน')),
        h('div', h('b', n(g.kids_noting_7d)), h('span', 'เด็กที่จดงาน')))),
    h('div', { class: 'alerts' }, alerts.map(([tone, text, href, label]) =>
      h('div', { class: 'alert ' + tone }, h('i'), h('span', text), href && h('a', { href }, label)))),
    h('h2', 'จดงาน vs ทำเสร็จ', h('small', '14 วัน')),
    h('div', { class: 'card' },
      h('div', { class: 'chart', role: 'img', 'aria-label': 'กราฟงานที่จดและทำเสร็จรายวัน 14 วัน' },
        data.days.map(d => h('div', { class: 'col', title: `${d.d}: จด ${d.noted} · เสร็จ ${d.done}` },
          h('i', { class: 'n', style: `height:${(d.noted / max) * 100}%` }),
          h('i', { class: 'd', style: `height:${(d.done / max) * 100}%` })))),
      h('div', { class: 'axis' }, data.days.map((d, i) => h('span', i % 2 && i !== 13 ? '' : Number(d.d.slice(8))))),
      h('div', { class: 'legend' }, h('span', h('i', { style: 'background:#C9D9F6' }), 'จดงาน'), h('span', h('i', { style: 'background:#0A6CF1' }), 'ทำเสร็จ'))),
    h('h2', 'คน'),
    h('div', { class: 'grid' },
      stat(u.total, 'บัญชีทั้งหมด'), stat(u.active_1d, 'เปิดแอปวันนี้'), stat(u.active_7d, 'เปิดใน 7 วัน'), stat(u.new_7d, 'สมัครใหม่ 7 วัน')),
    h('h2', 'ห้องและเพื่อน'),
    h('div', { class: 'grid' },
      stat(data.rooms.total, `ห้อง (ขยับ 7 วัน: ${n(data.rooms.active_7d)})`), stat(data.rooms.members, 'คนที่อยู่ในห้อง'),
      stat(data.rooms.cards_7d, 'การ์ดงานใหม่ 7 วัน'), stat(data.rooms.msgs_7d, 'ข้อความแชท 7 วัน')),
    h('h2', 'ระบบ'),
    h('div', { class: 'grid' },
      stat(liveVersion || '…', 'รุ่นที่ออนไลน์อยู่', 'ver'),
      stat(data.push.people, `คนเปิดแจ้งเตือน (${n(data.push.devices)} เครื่อง)`),
      stat(data.push.sent_24h, 'แจ้งเตือนที่ส่ง 24 ชม.'),
      stat(when(data.push.last_sent), 'แจ้งเตือนล่าสุด')),
    h('p', { class: 'muted', style: 'margin-top:18px' }, `อัปเดต ${when(data.at)} · ไม่นับบัญชีผู้ตรวจของ Google Play · hub เห็นแต่ตัวเลขรวม ไม่เปิดงานส่วนตัวของใคร`));
  if (!liveVersion) fetch('/app/sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    liveVersion = (t.match(/CACHE = 'sabaii-v([\d.]+)/) || [])[1] || 'ดูไม่ได้';
    const el = document.querySelector('[data-k=ver] b'); if (el) el.textContent = liveVersion;
  }).catch(() => {});
}
const stat = (v, label, k) => h('div', { class: 'stat', 'data-k': k }, h('b', typeof v === 'number' ? n(v) : v), h('span', label));

/* รายงาน — ชิ้นที่ถูกรายงาน รวมหลายคนเป็นชิ้นเดียว */
const KIND = { message: 'ข้อความแชท', card: 'การ์ดงานในห้อง', note: 'โน้ตที่แชร์', profile: 'โปรไฟล์' };
const REASON = { spam: 'สแปม', bully: 'กลั่นแกล้ง', sexual: 'เรื่องทางเพศ', violence: 'ความรุนแรง', hate: 'เกลียดชัง', self_harm: 'ทำร้ายตัวเอง', other: 'อื่น ๆ' };
let repMode = 'open';
async function reports() {
  const list = await rpc('hub_reports', { p_status: repMode });
  const seg = h('div', { class: 'seg' }, [['open', 'รอตัดสิน'], ['done', 'จัดการแล้ว (30 วัน)']].map(([k, l]) =>
    h('button', { 'aria-pressed': String(repMode === k), onclick: () => { repMode = k; reports(); } }, l)));
  put(main, seg,
    list.some(r => r.reasons.includes('self_harm')) ? h('div', { class: 'alert bad', style: 'margin-top:12px' }, h('i'), h('span', 'มีรายงาน "ทำร้ายตัวเอง" — ถ้าเด็กอาจตกอยู่ในอันตราย ให้ติดต่อผู้ใหญ่ที่ดูแลหรือสายด่วนสุขภาพจิต 1323')) : null,
    h('div', { class: 'list', style: 'margin-top:14px' },
      list.length ? list.map(reportItem) : h('p', { class: 'muted center' }, repMode === 'open' ? 'ไม่มีอะไรถูกรายงาน 🎉' : 'ยังไม่มีรายการที่จัดการแล้ว')));
}
function reportItem(r) {
  const s = r.snapshot || {};
  const text = r.kind === 'message' ? s.body : r.kind === 'card' ? [s.title, s.subject && `วิชา ${s.subject}`].filter(Boolean).join(' · ')
    : r.kind === 'note' ? [s.title, s.body].filter(Boolean).join('\n') : [s.name, s.username && '@' + s.username, s.bio].filter(Boolean).join(' · ');
  const hasPhoto = s.photo || (r.kind === 'note' && s.kind === 'image') || (r.kind === 'profile' && s.avatar);
  const busy = e => { e.currentTarget.closest('.item').querySelectorAll('button').forEach(b => { b.disabled = true; }); };
  const act = (action, ask) => async e => {
    if (ask && !confirm(ask)) return;
    busy(e);
    try { await rpc('hub_report_act', { p_kind: r.kind, p_target: r.target, p_action: action }); toast('เรียบร้อย'); data = null; await load(); await reports(); }
    catch (err) { toast('ทำไม่สำเร็จ: ' + err.message); reports(); }
  };
  const hideLabel = { message: 'ซ่อนข้อความ', card: 'ซ่อนการ์ด', note: 'เลิกแชร์โน้ตนี้', profile: 'ล้างชื่อ/รูป/คำแนะนำตัว' }[r.kind];
  return h('article', { class: 'item' },
    h('div', { class: 'meta' },
      h('span', { class: 'chip' }, KIND[r.kind]),
      r.reasons.map(x => h('span', { class: 'chip ' + (x === 'self_harm' || x === 'sexual' || x === 'violence' ? 'bad' : 'warn') }, REASON[x] || x)),
      h('span', `${n(r.count)} คนรายงาน · ${when(r.last)}`)),
    h('div', { class: 'quote' }, text || '(ไม่มีข้อความ)', hasPhoto ? h('div', { class: 'muted' }, '📷 มีรูปแนบ') : null),
    r.details.length ? h('p', { class: 'muted' }, 'คนรายงานบอกว่า: ', r.details.join(' / ')) : null,
    h('p', { class: 'muted' }, 'โดย ', r.author ? (r.author.name || '@' + (r.author.username || '—')) : 'บัญชีที่ลบไปแล้ว',
      r.author?.reported > 1 ? ` · คนนี้โดนรายงานรวม ${n(r.author.reported)} ครั้ง` : '', r.room ? ` · ห้อง ${r.room}` : '',
      r.hidden ? ' · ตอนนี้ถูกซ่อนอยู่' : ''),
    h('div', { class: 'acts' },
      repMode === 'open' && h('button', { class: 'btn bad', onclick: act('hide', r.kind === 'note' || r.kind === 'profile' ? `${hideLabel}? ทำแล้วคืนไม่ได้` : null) }, hideLabel),
      repMode === 'open' && h('button', { class: 'btn', onclick: act('dismiss') }, r.hidden ? 'ไม่ผิด (ยังซ่อนไว้)' : 'ไม่ผิด'),
      r.hidden && (r.kind === 'message' || r.kind === 'card') && h('button', { class: 'btn', onclick: act('restore') }, 'คืนให้เห็นเหมือนเดิม')));
}

/* ประกาศ — ข้อความเดียวที่โชว์บนแอปของทุกคน */
async function notice() {
  const cur = data.notice || {};
  const live = cur.body && (!cur.until_at || new Date(cur.until_at) > new Date());
  let tone = cur.tone || 'info';
  const ta = h('textarea', { maxlength: 300, placeholder: 'เช่น พรุ่งนี้ 20:00–21:00 ปิดปรับปรุงสั้น ๆ งานที่จดไว้ไม่หาย' });
  ta.value = live ? cur.body : '';
  const cnt = h('div', { class: 'count' });
  const pv = h('div');
  const dur = h('select', [['', 'จนกว่าจะปิดเอง'], ['24', '1 วัน'], ['72', '3 วัน'], ['168', '7 วัน']].map(([v, l]) => h('option', { value: v }, l)));
  const segT = h('div', { class: 'seg' });
  const paint = () => {
    cnt.textContent = `${ta.value.length}/300`;
    put(segT, [['info', 'ข่าวทั่วไป'], ['warn', 'เรื่องสำคัญ']].map(([k, l]) => h('button', { 'aria-pressed': String(tone === k), onclick: () => { tone = k; paint(); } }, l)));
    put(pv, ta.value.trim()
      ? h('div', { class: 'notice ' + tone }, h('i', { class: 'dot' }), h('p', ta.value.trim()), h('button', { tabindex: -1 }, 'ปิด'))
      : h('p', { class: 'muted' }, 'พิมพ์ข้อความแล้วจะเห็นตัวอย่างตรงนี้'));
  };
  ta.addEventListener('input', paint);
  const save = async (body, btn) => {
    btn.disabled = true;
    try { data.notice = await rpc('hub_notice_set', { p_body: body, p_tone: tone, p_hours: dur.value ? Number(dur.value) : null }); toast(body ? 'ประกาศแล้ว — เด็กจะเห็นตอนเปิดแอปครั้งถัดไป' : 'ปิดประกาศแล้ว'); data = null; await load(); notice(); }
    catch (e) { toast('ไม่สำเร็จ: ' + e.message); btn.disabled = false; }
  };
  put(main,
    h('div', { class: 'card' },
      h('p', live ? h('span', { class: 'chip good' }, 'กำลังโชว์อยู่') : h('span', { class: 'chip' }, 'ไม่มีประกาศ'),
        live && cur.until_at ? h('span', { class: 'muted' }, ` · หมดเวลา ${new Date(cur.until_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}`) : null),
      h('label', { class: 'f' }, 'ข้อความถึงทุกคน'), ta, cnt,
      h('label', { class: 'f' }, 'แบบ'), segT,
      h('label', { class: 'f' }, 'โชว์นานแค่ไหน'), dur,
      h('div', { class: 'preview' }, h('div', { class: 'k' }, 'ตัวอย่างบนแอป'), pv),
      h('div', { class: 'acts', style: 'margin-top:16px' },
        h('button', { class: 'btn main', onclick: e => ta.value.trim() ? save(ta.value, e.currentTarget) : toast('พิมพ์ข้อความก่อน') }, live ? 'อัปเดตประกาศ' : 'ประกาศ'),
        live && h('button', { class: 'btn', onclick: e => save(null, e.currentTarget) }, 'ปิดประกาศ'))),
    h('p', { class: 'muted', style: 'margin-top:12px' }, 'เด็กแต่ละคนเห็นประกาศเดียวกันครั้งเดียว กด "ปิด" แล้วไม่เด้งซ้ำ — แก้ข้อความเมื่อไรจะเด้งใหม่'));
  paint();
}

/* บันทึก — ทุกอย่างที่ทำจาก hub + เหตุผลที่คนลบบัญชี */
const ACTION = { notice_on: 'ตั้งประกาศ', notice_off: 'ปิดประกาศ', report_hide: 'ซ่อน/เอาออกเนื้อหาที่ถูกรายงาน', report_dismiss: 'ตัดสินว่าไม่ผิด', report_restore: 'คืนเนื้อหา' };
async function log() {
  const L = data.leaving;
  put(main,
    h('h2', 'ทำอะไรไปบ้าง', h('small', '30 รายการล่าสุด')),
    data.log.length ? h('div', { class: 'log' }, data.log.map(x => h('div',
      ACTION[x.action] || x.action, x.detail?.body ? `: “${x.detail.body}”` : x.detail?.kind ? ` (${KIND[x.detail.kind] || x.detail.kind})` : '',
      h('small', `${x.who} · ${when(x.at)}`)))) : h('p', { class: 'muted' }, 'ยังไม่มี'),
    h('h2', 'คนที่ลบบัญชี', h('small', `ทั้งหมด ${n(L.total)} · 30 วัน ${n(L.d30)}`)),
    L.recent.length ? h('div', { class: 'log' }, L.recent.map(x => h('div',
      x.reason ? `“${x.reason}”` : 'ไม่ได้บอกเหตุผล',
      h('small', `${when(x.at)} · ใช้มา ${n(x.age)} วัน · มี ${n(x.items)} งาน`)))) : h('p', { class: 'muted' }, 'ยังไม่มีใครลบบัญชี'));
}

/* ---------- เริ่ม ---------- */
$('#refresh').addEventListener('click', async () => { data = null; liveVersion = null; await route(); toast('อัปเดตแล้ว'); });
addEventListener('hashchange', route);
if (!cloud.user()) gate('signin');
else route();
