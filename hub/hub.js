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
         h('div', { class: 'acts' }, h('a', { class: 'btn ink', href: '/app/' }, 'เปิดแอปเพื่อเข้าสู่ระบบ'))]
      : [h('h1', 'บัญชีนี้ยังไม่ใช่ผู้ดูแล'), h('p', `ตอนนี้เข้าอยู่ด้วย ${u?.email || 'บัญชีที่ไม่มีอีเมล'} ให้เปลี่ยนไปใช้บัญชีผู้ดูแล หรือบอก Claude ให้ตั้งบัญชีนี้เป็นผู้ดูแล`),
         h('div', { class: 'acts' }, h('a', { class: 'btn', href: '/app/#/me' }, 'เปลี่ยนบัญชีในแอป'))]));
}

/* ---------- หน้า ---------- */
const TABS = { '': home, reports, notice, log };
let data = null, liveVersion = null, played = false;

async function load() {
  data = await rpc('hub_overview');
  const b = $('#badge'); b.hidden = !data.reports.open_items; b.textContent = data.reports.open_items;
  $('#tabs').hidden = false; $('#refresh').hidden = false;
  stampTime();
}
function stampTime() { const s = $('#refresh span'); if (s && data) s.textContent = 'อัปเดต' + (when(data.at) === 'เมื่อสักครู่' ? 'แล้ว' : ' ' + when(data.at)); }
setInterval(stampTime, 30_000);
async function route() {
  const key = location.hash.replace(/^#\/?/, '');
  const page = TABS[key] ? key : '';
  document.querySelectorAll('#tabs a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#/' + page));
  try { if (!data) await load(); await TABS[page](); }
  catch (e) { if (e.status !== 401 && e.code !== '42501' && !/admin only/.test(e.message)) put(main, h('p', { class: 'empty' }, 'โหลดไม่สำเร็จ: ' + e.message + ' — กด "โหลดใหม่" ด้านบน')); }
}
const row = (label, v, extra) => h('div', h('span', label), h('b', { class: extra?.cls }, typeof v === 'number' ? n(v) : v, extra?.small ? h('small', extra.small) : null));
function trendOf(now, prev) {
  if (!prev) return null;
  const p = Math.round(((now - prev) / prev) * 100);
  return p ? { cls: p > 0 ? 'up' : 'down', small: (p > 0 ? '+' : '−') + Math.abs(p) + '% จากสัปดาห์ก่อน' } : { small: 'เท่าสัปดาห์ก่อน' };
}

/* ภาพรวม — คำถามเดียวที่สำคัญก่อน: สัปดาห์นี้เด็กส่งงานทันไหม */
async function home() {
  const g = data.goal, u = data.users;
  const late = Math.max(0, g.due_7d_done - g.ontime_7d), miss = Math.max(0, g.due_7d - g.due_7d_done);
  const per = Math.max(1, Math.ceil(g.due_7d / 120)); // งานเยอะมาก = 1 ช่องแทนหลายงาน
  const cells = [...Array(Math.ceil(g.ontime_7d / per)).fill('on'), ...Array(Math.ceil(late / per)).fill('late'), ...Array(Math.ceil(miss / per)).fill('')];

  const todo = [];
  if (data.reports.open_items) todo.push(['red', `เนื้อหาถูกรายงาน ${n(data.reports.open_items)} ชิ้น รอคุณตัดสิน`, '#/reports', 'ตัดสิน']);
  const pushAge = data.push.last_sent ? (Date.now() - new Date(data.push.last_sent)) / 36e5 : Infinity;
  if (data.push.devices && pushAge > 30) todo.push(['red', `แจ้งเตือนไม่ได้ส่งเลยมา ${Number.isFinite(pushAge) ? Math.floor(pushAge) + ' ชม.' : 'นาน'} อาจเสีย บอก Claude ให้ตรวจ`]);
  if (g.kids_overdue) todo.push(['amber', `เด็ก ${n(g.kids_overdue)} คนมีงานเลยกำหนดค้าง รวม ${n(g.overdue_now)} งานในเดือนนี้`]);
  if (data.leaving.d30) todo.push(['amber', `${n(data.leaving.d30)} คนลบบัญชีในเดือนนี้`, '#/log', 'ดูเหตุผล']);
  const nt = data.notice;
  if (nt?.body && (!nt.until_at || new Date(nt.until_at) > new Date())) todo.push(['ok', 'ประกาศกำลังขึ้นบนแอปของทุกคน', '#/notice', 'แก้']);

  const max = Math.max(1, ...data.days.map(d => Math.max(d.noted, d.done)));
  const cellsEl = h('div', { class: 'cells', role: 'img', 'aria-label': `งานที่ครบกำหนด 7 วัน: ส่งทัน ${g.ontime_7d} เสร็จช้า ${late} ยังไม่เสร็จ ${miss}` },
    cells.map((c, k) => h('i', { class: c, style: `--k:${k}` })));
  if (!played) { cellsEl.classList.add('go'); played = true; }

  put(main,
    h('section', { class: 'lead' },
      h('p', { class: 'q' }, 'งานที่ครบกำหนดใน 7 วันที่ผ่านมา เด็กส่งทัน'),
      g.due_7d
        ? h('div', { class: 'ans' }, n(g.ontime_7d), h('span', `จาก ${n(g.due_7d)} งาน`))
        : h('div', { class: 'ans none' }, 'ยังไม่มีงานครบกำหนด'),
      g.due_7d ? [cellsEl,
        h('div', { class: 'key' },
          h('span', h('i', { class: 'on' }), `ส่งทัน ${n(g.ontime_7d)}`),
          h('span', h('i', { class: 'late' }), `เสร็จแต่ช้า ${n(late)}`),
          h('span', h('i'), `ยังไม่เสร็จ ${n(miss)}`)),
        per > 1 ? h('p', { class: 'per' }, `1 ช่อง = ${per} งาน`) : null] : null),
    todo.length ? h('section', h('h2', 'ต้องดู'),
      h('div', { class: 'todo' }, todo.map(([tone, text, href, label]) =>
        h(href ? 'a' : 'div', { class: tone, href }, h('b'), h('span', text), href ? h('em', label) : null)))) : null,
    h('section',
      h('h2', 'จดงานกับทำเสร็จ', h('small', '14 วัน')),
      h('div', { class: 'trend' },
        h('div', { class: 'bars', role: 'img', 'aria-label': 'จำนวนงานที่จดและทำเสร็จรายวัน 14 วัน' },
          data.days.map((d, i) => h('div', { class: i === 13 ? 'today' : null, title: `${Number(d.d.slice(8))} ${TH_MONTH[Number(d.d.slice(5, 7)) - 1]}: จด ${d.noted} · เสร็จ ${d.done}` },
            h('i', { class: 'n', style: `height:${(d.noted / max) * 100}%` }), h('i', { class: 'd', style: `height:${(d.done / max) * 100}%` })))),
        h('div', { class: 'days' }, data.days.map((d, i) => h('span', { class: i === 13 ? 'today' : null }, i === 13 ? 'วันนี้' : i % 2 ? '' : Number(d.d.slice(8))))),
        h('div', { class: 'key' }, h('span', h('i', { class: 'late' }), 'งานที่จด'), h('span', h('i', { class: 'on' }), 'งานที่ทำเสร็จ')))),
    h('div', { class: 'cols' },
      h('section', h('h2', 'งาน'), h('div', { class: 'ledger' },
        row('จดใหม่ 7 วัน', g.noted_7d, trendOf(g.noted_7d, g.noted_prev)),
        row('ทำเสร็จ 7 วัน', g.done_7d, trendOf(g.done_7d, g.done_prev)),
        row('เด็กที่จดงานสัปดาห์นี้', g.kids_noting_7d),
        row('งานที่ยังเปิดอยู่', g.open_now))),
      h('section', h('h2', 'คน'), h('div', { class: 'ledger' },
        row('บัญชีทั้งหมด', u.total),
        row('เปิดแอปวันนี้', u.active_1d),
        row('เปิดแอปใน 7 วัน', u.active_7d),
        row('สมัครใหม่ 7 วัน', u.new_7d))),
      h('section', h('h2', 'ห้อง'), h('div', { class: 'ledger' },
        row('ห้องทั้งหมด', data.rooms.total, { small: `ขยับ ${n(data.rooms.active_7d)} ห้อง` }),
        row('คนที่อยู่ในห้อง', data.rooms.members),
        row('การ์ดงานใหม่ 7 วัน', data.rooms.cards_7d),
        row('ข้อความแชท 7 วัน', data.rooms.msgs_7d))),
      h('section', h('h2', 'ระบบ'), h('div', { class: 'ledger', id: 'sys' },
        row('รุ่นที่ออนไลน์', liveVersion || '…'),
        row('คนเปิดแจ้งเตือน', data.push.people, { small: `${n(data.push.devices)} เครื่อง` }),
        row('แจ้งเตือนที่ส่ง 24 ชม.', data.push.sent_24h),
        row('ส่งแจ้งเตือนล่าสุด', when(data.push.last_sent))))),
    h('p', { class: 'foot' }, 'ไม่นับบัญชีผู้ตรวจของ Google Play · Hub เห็นแต่ตัวเลขรวม ไม่เปิดงาน โน้ต หรือแชทส่วนตัวของใคร'));
  if (!liveVersion) fetch('/app/sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    liveVersion = (t.match(/CACHE = 'sabaii-v([\d.]+)/) || [])[1] || 'ดูไม่ได้';
    const el = document.querySelector('#sys div:first-child b'); if (el) el.textContent = liveVersion;
  }).catch(() => {});
}

/* รายงาน — รวมหลายคนที่รายงานชิ้นเดียวกันเป็นรายการเดียว */
const KIND = { message: 'ข้อความแชท', card: 'การ์ดงานในห้อง', note: 'โน้ตที่แชร์', profile: 'โปรไฟล์' };
const REASON = { spam: 'สแปม', bully: 'กลั่นแกล้ง', sexual: 'เรื่องทางเพศ', violence: 'ความรุนแรง', hate: 'เกลียดชัง', self_harm: 'ทำร้ายตัวเอง', other: 'อื่น ๆ' };
const SERIOUS = new Set(['self_harm', 'sexual', 'violence']);
let repMode = 'open';
async function reports() {
  const list = await rpc('hub_reports', { p_status: repMode });
  put(main,
    h('section',
      h('div', { class: 'switch' }, [['open', 'รอตัดสิน'], ['done', 'ตัดสินแล้ว 30 วัน']].map(([k, l]) =>
        h('button', { 'aria-pressed': String(repMode === k), onclick: () => { repMode = k; reports(); } }, l))),
      list.some(r => r.reasons.includes('self_harm'))
        ? h('div', { class: 'danger' }, 'มีรายงานเรื่องทำร้ายตัวเอง ถ้าเด็กอาจตกอยู่ในอันตราย ให้บอกผู้ใหญ่ที่ดูแลเด็กคนนั้น หรือโทรสายด่วนสุขภาพจิต 1323') : null,
      list.length ? h('div', { class: 'reports' }, list.map(reportItem))
        : h('p', { class: 'empty' }, repMode === 'open' ? 'ไม่มีอะไรรอตัดสิน ห้องต่าง ๆ เรียบร้อยดี' : 'ยังไม่ได้ตัดสินอะไรใน 30 วันนี้')));
}
function reportItem(r) {
  const s = r.snapshot || {};
  const text = r.kind === 'message' ? s.body : r.kind === 'card' ? s.title : r.kind === 'note' ? [s.title, s.body].filter(Boolean).join('\n') : [s.name, s.username && '@' + s.username].filter(Boolean).join(' ');
  const sub = r.kind === 'card' && s.subject ? `วิชา ${s.subject}` : r.kind === 'profile' && s.bio ? s.bio : null;
  const hasPhoto = s.photo || (r.kind === 'note' && s.kind === 'image') || (r.kind === 'profile' && s.avatar);
  const act = (action, ask, done) => async e => {
    if (ask && !confirm(ask)) return;
    e.currentTarget.closest('.rep').querySelectorAll('button').forEach(b => { b.disabled = true; });
    try { await rpc('hub_report_act', { p_kind: r.kind, p_target: r.target, p_action: action }); toast(done); data = null; await load(); await reports(); }
    catch (err) { toast('ทำไม่สำเร็จ: ' + err.message); reports(); }
  };
  const hide = { message: ['ซ่อนข้อความ', 'ซ่อนข้อความแล้ว'], card: ['ซ่อนการ์ด', 'ซ่อนการ์ดแล้ว'], note: ['เลิกแชร์โน้ต', 'เลิกแชร์โน้ตแล้ว'], profile: ['ล้างชื่อและรูป', 'ล้างชื่อและรูปแล้ว'] }[r.kind];
  const who = r.author ? (r.author.name || '@' + (r.author.username || '—')) : 'บัญชีที่ลบไปแล้ว';
  return h('article', { class: 'rep' },
    h('header',
      h('span', { class: 'tag' }, KIND[r.kind]),
      r.reasons.map(x => h('span', { class: 'tag ' + (SERIOUS.has(x) ? 'red' : 'amber') }, REASON[x] || x)),
      h('span', `${n(r.count)} คนรายงาน ${when(r.last)}`)),
    h('blockquote', text || 'ไม่มีข้อความ', sub ? h('small', sub) : null, hasPhoto ? h('small', 'มีรูปแนบ (Hub ไม่เปิดรูปส่วนตัว)') : null),
    r.details.length ? h('p', 'คนรายงานบอกว่า “' + r.details.join('” “') + '”') : null,
    h('p', `เขียนโดย ${who}`, r.author?.reported > 1 ? ` ซึ่งโดนรายงานมาแล้ว ${n(r.author.reported)} ครั้ง` : '', r.room ? ` ในห้อง ${r.room}` : ''),
    r.hidden ? h('p', 'ตอนนี้ซ่อนอยู่ เพราะมีคนรายงานครบ 3 คน หรือคุณซ่อนไว้') : null,
    h('div', { class: 'acts' },
      repMode === 'open' && h('button', { class: 'btn red', onclick: act('hide', r.kind === 'note' || r.kind === 'profile' ? `${hide[0]}? ทำแล้วย้อนกลับไม่ได้` : null, hide[1]) }, hide[0]),
      repMode === 'open' && h('button', { class: 'btn', onclick: act('dismiss', null, 'ปิดรายงานแล้ว') }, r.hidden ? 'ไม่ผิด แต่ซ่อนไว้ต่อ' : 'ไม่ผิด ปิดรายงาน'),
      r.hidden && (r.kind === 'message' || r.kind === 'card') && h('button', { class: 'btn', onclick: act('restore', null, 'คืนให้ทุกคนเห็นแล้ว') }, 'คืนให้ทุกคนเห็น')));
}

/* ประกาศ — ข้อความเดียวที่ขึ้นบนแอปของทุกคน */
async function notice() {
  const cur = data.notice || {};
  const live = cur.body && (!cur.until_at || new Date(cur.until_at) > new Date());
  let tone = cur.tone || 'info';
  const ta = h('textarea', { maxlength: 300, placeholder: 'เช่น คืนนี้ 20:00 ปิดปรับปรุง 10 นาที งานที่จดไว้ไม่หาย' });
  ta.value = live ? cur.body : '';
  const cnt = h('div', { class: 'count' }), pv = h('div'), tones = h('div', { class: 'switch' });
  const dur = h('select', [['', 'จนกว่าจะกดหยุดประกาศ'], ['24', '1 วัน'], ['72', '3 วัน'], ['168', '7 วัน']].map(([v, l]) => h('option', { value: v }, l)));
  const paint = () => {
    cnt.textContent = `${ta.value.length}/300`;
    put(tones, [['info', 'ข่าวทั่วไป'], ['warn', 'เรื่องสำคัญ']].map(([k, l]) => h('button', { 'aria-pressed': String(tone === k), onclick: () => { tone = k; paint(); } }, l)));
    put(pv, ta.value.trim()
      ? h('div', { class: 'notice ' + tone }, h('i', { class: 'dot' }), h('p', ta.value.trim()), h('span', 'ปิด'))
      : h('div', { class: 'notice', style: 'opacity:.45' }, h('i', { class: 'dot' }), h('p', 'ข้อความของคุณจะขึ้นตรงนี้'), h('span', 'ปิด')));
  };
  ta.addEventListener('input', paint);
  const save = async (body, btn, done) => {
    btn.disabled = true;
    try { await rpc('hub_notice_set', { p_body: body, p_tone: tone, p_hours: dur.value ? Number(dur.value) : null }); toast(done); data = null; await load(); notice(); }
    catch (e) { toast('ไม่สำเร็จ: ' + e.message); btn.disabled = false; }
  };
  put(main, h('section',
    h('div', { class: 'form' },
      h('div', { class: 'state' + (live ? ' live' : '') }, h('i'), live ? 'ประกาศอยู่บนแอป' : 'ยังไม่มีประกาศ',
        live && cur.until_at ? h('small', `ถึง ${new Date(cur.until_at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`) : null),
      h('label', { class: 'f', for: 'nb' }, 'ข้อความถึงเด็กทุกคน'), Object.assign(ta, { id: 'nb' }), cnt,
      h('label', { class: 'f' }, 'แบบ'), tones,
      h('label', { class: 'f', for: 'nd' }, 'ขึ้นนานแค่ไหน'), Object.assign(dur, { id: 'nd' }),
      h('div', { class: 'phone', 'aria-label': 'ตัวอย่างบนแอป' }, pv, h('i', { class: 'ghost-line' }), h('i', { class: 'ghost-line' }), h('span', { class: 'cap' }, 'หน้าตาบนแอปของเด็ก')),
      h('div', { class: 'acts' },
        h('button', { class: 'btn ink', onclick: e => ta.value.trim() ? save(ta.value, e.currentTarget, live ? 'อัปเดตประกาศแล้ว' : 'ประกาศแล้ว เด็กจะเห็นตอนเปิดแอปครั้งถัดไป') : (toast('พิมพ์ข้อความก่อน'), ta.focus()) }, live ? 'อัปเดตประกาศ' : 'ประกาศ'),
        live && h('button', { class: 'btn', onclick: e => save(null, e.currentTarget, 'หยุดประกาศแล้ว') }, 'หยุดประกาศ'))),
    h('p', { class: 'hint' }, 'เด็กแต่ละคนเห็นประกาศเดียวกันแค่ครั้งเดียว พอกดปิดก็ไม่ขึ้นอีก ถ้าคุณแก้ข้อความ จะขึ้นใหม่อีกรอบ')));
  paint();
}

/* บันทึก — ทุกอย่างที่ทำจาก Hub + เหตุผลที่คนลบบัญชี */
const ACTION = { notice_on: 'ตั้งประกาศ', notice_off: 'หยุดประกาศ', report_hide: 'ซ่อนเนื้อหาที่ถูกรายงาน', report_dismiss: 'ปิดรายงานว่าไม่ผิด', report_restore: 'คืนเนื้อหาให้ทุกคนเห็น' };
async function log() {
  const L = data.leaving;
  put(main,
    h('section', h('h2', 'สิ่งที่ทำจาก Hub', h('small', '30 รายการล่าสุด')),
      data.log.length ? h('div', { class: 'timeline' }, data.log.map(x => h('div',
        h('span', ACTION[x.action] || x.action, x.detail?.kind ? ` (${KIND[x.detail.kind] || x.detail.kind})` : ''), h('time', when(x.at)),
        h('small', [x.detail?.body ? `“${x.detail.body}”` : null, `โดย ${x.who}`].filter(Boolean).join(' ')))))
        : h('p', { class: 'empty' }, 'ยังไม่ได้ทำอะไรจาก Hub')),
    h('section', h('h2', 'คนที่ลบบัญชี', h('small', `ทั้งหมด ${n(L.total)} คน`)),
      L.recent.length ? h('div', { class: 'timeline' }, L.recent.map(x => h('div',
        h('span', x.reason ? `“${x.reason}”` : 'ไม่ได้บอกเหตุผล'), h('time', when(x.at)),
        h('small', `ใช้มา ${n(x.age)} วัน มีงาน ${n(x.items)} งาน`))))
        : h('p', { class: 'empty' }, 'ยังไม่มีใครลบบัญชี')));
}

/* ---------- เริ่ม ---------- */
$('#refresh').addEventListener('click', async e => {
  const b = e.currentTarget; b.classList.add('spin'); data = null; liveVersion = null;
  await route(); b.classList.remove('spin');
});
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
if (!cloud.user()) gate('signin');
else route();
