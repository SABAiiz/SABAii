const $ = id => document.getElementById(id);
const dialog = $('dialog');
const titles = { overview: 'ภาพรวม', reports: 'คิวรายงาน', analytics: 'สถิติการใช้งาน', health: 'สถานะบริการ', audit: 'ประวัติการจัดการ' };
const types = { message: 'ข้อความในห้อง', card: 'การ์ดในห้อง', note: 'โน้ตที่แชร์', profile: 'โปรไฟล์' };
const reasons = { spam: 'สแปม', bully: 'กลั่นแกล้ง', sexual: 'เนื้อหาทางเพศ', violence: 'ความรุนแรง', hate: 'ข้อความเกลียดชัง', self_harm: 'ทำร้ายตัวเอง', other: 'อื่น ๆ' };
const statuses = { open: 'รอตรวจ', actioned: 'จัดการแล้ว', dismissed: 'ยุติรายงาน', all: 'ทั้งหมด' };
const failures = {
  access_required: 'บัญชีนี้ยังเข้า Northdesk ไม่ได้',
  forbidden: 'บัญชีนี้ไม่มีสิทธิ์ทำรายการ',
  not_found: 'ไม่พบรายการ',
  report_changed: 'รายงานนี้เปลี่ยนไปแล้ว กรุณาเปิดดูใหม่',
  unavailable: 'เชื่อมต่อบริการไม่ได้ในขณะนี้'
};
const format = new Intl.DateTimeFormat('th-TH', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Bangkok' });
const date = value => value ? format.format(new Date(value)) : '—';
let view = 'overview';
let filter = 'open';
let cursor = null;
let days = '30';
let role;
let currentLoad;
let currentDetail;

function node(tag, label, className) {
  const element = document.createElement(tag);
  if (label !== undefined) element.textContent = label;
  if (className) element.className = className;
  return element;
}

function button(text, click, className) {
  const control = node('button', text, className);
  control.type = 'button';
  control.addEventListener('click', click);
  return control;
}

function panel(title) {
  const section = node('section', undefined, 'panel');
  section.append(node('h2', title));
  return section;
}

function renderAnalytics(data) {
  const section = panel('จำนวนบัญชีรายวัน');
  const controls = node('div', undefined, 'filters');
  for (const period of ['7', '30']) {
    const control = button(period + ' วัน', () => { days = period; navigate('analytics'); });
    control.setAttribute('aria-pressed', days === period);
    controls.append(control);
  }
  section.append(controls, node('p', 'นับหนึ่งครั้งต่อบัญชีต่อวัน · เวลาไทย', 'muted'));
  const series = [
    { key: 'active', name: 'ใช้งานแอป' },
    { key: 'signins', name: 'เข้าสู่ระบบ' }
  ];
  const legend = node('div', undefined, 'chart-legend');
  for (const item of series) legend.append(node('span', item.name, item.key));
  section.append(legend);
  const points = data.points;
  const step = Math.max(1, Math.ceil(Math.max(0, ...points.flatMap(point => [point.active, point.signins])) / 4));
  const svg = (tag, attributes = {}, value) => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, attribute] of Object.entries(attributes)) element.setAttribute(name, attribute);
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const chart = svg('svg', { viewBox: '0 0 560 216', class: 'usage-chart', role: 'img', 'aria-label': 'กราฟการใช้งานและการเข้าสู่ระบบรายวัน' });
  const x = index => 42 + 496 * index / Math.max(1, points.length - 1);
  const y = value => 176 - 152 * value / (step * 4);
  const shortDate = day => day.slice(8) + '/' + day.slice(5, 7);
  for (let tick = 0; tick <= 4; tick++) {
    const value = tick * step;
    chart.append(svg('line', { x1: 42, x2: 538, y1: y(value), y2: y(value), class: 'chart-grid' }));
    chart.append(svg('text', { x: 34, y: y(value) + 4, 'text-anchor': 'end' }, value));
  }
  points.forEach((point, index) => {
    if (index === 0 || index === points.length - 1 || index % Math.ceil(points.length / 5) === 0 && index < points.length - 2) {
      chart.append(svg('text', { x: x(index), y: 199, 'text-anchor': 'middle' }, shortDate(point.day)));
    }
  });
  for (const { key, name } of series) {
    let connect = false;
    const commands = [];
    points.forEach((point, index) => {
      const value = point[key];
      if (value == null) { connect = false; return; }
      commands.push((connect ? 'L' : 'M') + x(index) + ' ' + y(value));
      connect = true;
    });
    chart.append(svg('path', { d: commands.join(' '), class: key + ' chart-line' }));
    points.forEach((point, index) => {
      if (point[key] == null) return;
      const dot = svg('circle', { cx: x(index), cy: y(point[key]), r: 3, class: key + ' chart-dot' });
      dot.append(svg('title', {}, shortDate(point.day) + ' · ' + name + ' ' + point[key]));
      chart.append(dot);
    });
  }
  section.append(chart);
  if (data.since && points.some(point => point.active == null)) {
    section.append(node('p', 'ข้อมูลใช้งานเริ่มเก็บวันที่ ' + shortDate(data.since) + ' · ช่วงก่อนหน้านั้นมีเฉพาะข้อมูลเข้าสู่ระบบ', 'muted'));
  }
  const details = node('details');
  details.append(node('summary', 'ดูตัวเลขรายวัน'));
  const table = node('table', undefined, 'usage-table');
  const header = table.createTHead().insertRow();
  for (const label of ['วันที่', ...series.map(item => item.name)]) header.append(node('th', label));
  const body = table.createTBody();
  for (const point of [...points].reverse()) {
    const row = body.insertRow();
    for (const value of [shortDate(point.day), point.active ?? '—', point.signins]) row.append(node('td', value));
  }
  details.append(table);
  section.append(details);
  return section;
}

async function api(action, params = {}, options = {}) {
  const search = new URLSearchParams({ action, ...params });
  const response = await fetch('/api/console?' + search, {
    cache: 'no-store', redirect: 'error', ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(failures[data.error] ?? failures.unavailable);
  return data;
}

function renderHealth(data) {
  const section = panel('สถานะบริการ');
  const scheduler = data.scheduler;
  const states = [
    ['ฐานข้อมูล', 'เชื่อมต่อได้'],
    ['API สมุด', data.notebookApi === 'available' ? 'ติดตั้งแล้ว' : 'ยังไม่พบ API'],
    ['คิวแจ้งเตือน', !scheduler ? 'ยังไม่พบงาน' : !scheduler.active ? 'ปิดอยู่'
      : ({ succeeded: 'รอบล่าสุดสำเร็จ', failed: 'รอบล่าสุดล้มเหลว', running: 'กำลังทำงาน' })[scheduler.status] ?? 'ยังไม่มีผลล่าสุด']
  ];
  for (const [label, state] of states) {
    const row = node('div', undefined, 'row');
    row.append(node('strong', label), node('span', state, 'pill'));
    section.append(row);
  }
  section.append(node('p', 'ตรวจเมื่อ ' + date(data.checkedAt), 'muted'));
  if (scheduler?.at) section.append(node('p', 'คิวแจ้งเตือนรอบล่าสุด ' + date(scheduler.at), 'muted'));
  return section;
}

function renderReports(data, summary = false) {
  const section = panel(summary ? 'รายงานที่รอตรวจ' : 'รายงานเนื้อหา');
  if (!summary) {
    const filters = node('div', undefined, 'filters');
    for (const [value, label] of Object.entries(statuses)) {
      const control = button(label, () => { filter = value; navigate('reports'); });
      control.setAttribute('aria-pressed', value === filter);
      filters.append(control);
    }
    section.append(filters);
  }
  if (!data.items.length) section.append(node('p', 'ไม่มีรายงานในหมวดนี้', 'muted'));
  for (const report of data.items.slice(0, summary ? 5 : 20)) {
    const row = node('div', undefined, 'row');
    const label = node('div');
    label.append(node('strong', types[report.kind] ?? 'รายงาน'), node('p', '#' + report.id + ' · ' + (reasons[report.reason] ?? 'อื่น ๆ') + ' · ' + date(report.created_at)));
    row.append(label, node('span', statuses[report.status], 'pill'));
    if (role === 'moderator') {
      const detail = button('ดูรายละเอียด', () => openReport(report.id));
      detail.setAttribute('aria-label', 'ดูรายละเอียดรายงาน ' + report.id);
      row.append(detail);
    }
    section.append(row);
  }
  if (summary) section.append(button('เปิดคิวรายงาน', () => { filter = 'open'; navigate('reports'); }));
  else renderPaging(section, data, 'reports');
  return section;
}

function renderPaging(section, data, destination) {
  const controls = node('div', undefined, 'controls');
  if (cursor) controls.append(button('กลับหน้าแรกของรายการ', () => navigate(destination)));
  if (data.next) controls.append(button('รายการถัดไป', () => navigate(destination, data.next)));
  if (controls.children.length) section.append(controls);
}

function renderAudit(data, summary = false) {
  const section = panel(summary ? 'ประวัติการจัดการล่าสุด' : 'รายการที่บันทึกไว้');
  if (!data.items.length) section.append(node('p', 'ยังไม่มีประวัติการจัดการ', 'muted'));
  for (const item of data.items) {
    const row = node('div', undefined, 'row');
    const label = node('div');
    label.append(node('strong', statuses[item.outcome] + ' · #' + item.report_id), node('p', item.actor));
    row.append(label, node('span', date(item.at), 'pill'));
    section.append(row);
  }
  if (summary) section.append(button('เปิดประวัติทั้งหมด', () => navigate('audit')));
  else renderPaging(section, data, 'audit');
  return section;
}

async function openReport(id) {
  currentDetail?.abort();
  const request = new AbortController();
  currentDetail = request;
  const body = $('report');
  const options = { signal: request.signal };
  body.replaceChildren(node('p', 'กำลังโหลด…'));
  dialog.showModal();
  try {
    const report = await api('detail', { id }, options);
    if (request.signal.aborted) return;
    body.replaceChildren(node('p', '#' + id + ' · ' + (types[report.kind] ?? 'รายงาน') + ' · ' + (reasons[report.reason] ?? 'อื่น ๆ')));
    if (report.details) body.append(node('p', report.details));
    if (report.excerpt) body.append(node('p', report.excerpt));
    body.append(node('p', statuses[report.status], 'muted'));
    if (report.status !== 'open') return;
    const controls = node('div', undefined, 'controls');
    const status = node('p', '', 'muted');
    status.setAttribute('role', 'status');
    for (const outcome of ['actioned', 'dismissed']) {
      controls.append(button('บันทึกว่า' + statuses[outcome], async () => {
        for (const control of controls.children) control.disabled = true;
        try {
          await api('review', {}, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id, outcome, version: report.created_at })
          });
          if (currentDetail !== request) return;
          dialog.close();
          await navigate(view, cursor, 'บันทึกผลตรวจแล้ว');
        } catch (error) {
          status.textContent = error.message;
          for (const control of controls.children) control.disabled = false;
        }
      }, outcome === 'actioned' ? 'primary' : undefined));
    }
    body.append(controls, status);
  } catch (error) {
    if (!request.signal.aborted) body.replaceChildren(node('p', error.message));
  }
}

async function navigate(destination, nextCursor = null, notice = '') {
  currentLoad?.abort();
  currentLoad = new AbortController();
  const { signal } = currentLoad;
  view = destination;
  cursor = nextCursor;
  $('heading').textContent = titles[view];
  const content = $('content');
  content.replaceChildren();
  content.setAttribute('aria-busy', 'true');
  $('feedback').textContent = 'กำลังโหลด…';
  document.querySelectorAll('[data-view]').forEach(control => {
    if (control.dataset.view === view) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  });
  const options = { signal };
  const page = cursor ? { before: cursor } : {};
  try {
    if (view === 'overview') {
      const [summary, queue] = await Promise.all([api('overview', {}, options), api('reports', { status: 'open' }, options)]);
      if (signal.aborted) return;
      role = summary.role;
      document.querySelector('nav').hidden = false;
      document.querySelector('[data-view="audit"]').hidden = role !== 'moderator';
      const metrics = node('div', undefined, 'metrics');
      for (const [label, value] of [['รอตรวจ', summary.open], ['ตรวจแล้ว', summary.reviewed]]) {
        const metric = node('div', label, 'metric');
        metric.append(node('strong', String(value)));
        metrics.append(metric);
      }
      content.append(metrics, renderReports(queue, true), renderHealth(summary.health));
      if (summary.recent) content.append(renderAudit({ items: summary.recent }, true));
    } else {
      const params = view === 'reports' ? { status: filter, ...page } : view === 'analytics' ? { days } : page;
      const data = await api(view, params, options);
      if (signal.aborted) return;
      const render = { reports: renderReports, analytics: renderAnalytics, health: renderHealth, audit: renderAudit }[view];
      content.append(render(data));
    }
    $('feedback').textContent = notice;
  } catch (error) {
    if (!signal.aborted) $('feedback').textContent = error.message;
  } finally {
    if (!signal.aborted) content.setAttribute('aria-busy', 'false');
  }
}

document.querySelectorAll('[data-view]').forEach(control => control.addEventListener('click', () => navigate(control.dataset.view)));
$('refresh').addEventListener('click', () => navigate(view, cursor));
$('close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  currentDetail?.abort();
  currentDetail = null;
  $('report').replaceChildren();
});
navigate('overview');
