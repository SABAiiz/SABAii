// 0.60 วิดเจ็ต Android (แอปจาก Play Store เท่านั้น · ส่วน native อยู่ที่ android/widget/)
//   เชื่อม: แตะวิดเจ็ตที่ยังไม่เชื่อม → แอป native สุ่มรหัสครั้งเดียว (n) แล้วเปิด #/widget-link?n=…
//           → กดปุ่ม (ต้องเป็นการแตะ Chrome ถึงยอมเปิดแอป) → widget_link() ได้กุญแจ → intent:// ส่ง n + กุญแจกลับให้แอป native
//           แอป native รับเฉพาะ n ที่ตัวเองเพิ่งสุ่ม (เว็บอื่นยิง intent มาเชื่อมวิดเจ็ตกับบัญชีอื่นไม่ได้)
//   ออกจากระบบ = widget_unlink() ลบกุญแจทุกเครื่องของบัญชี
//   งานที่จดจากจอล็อกมาเป็นข้อความดิบ → fixQuickTasks แกะด้วยตัวแกะเดิม (src/domain/quick.js)
import { tr } from '../i18n.js';
import { h, toast, openModal, subjText } from '../ui/kit.js';
import { app, S, ranked, subj, today } from './shared.js';
import { daysBetween, relDay } from '../domain/dates.js';
import { needsParse, quickPatch } from '../domain/quick.js';

const LINK = /^#\/?widget-link\?n=([A-Za-z0-9_-]{16,64})$/;
export const isWidgetLink = hash => LINK.test(hash);
/** ส่ง n + กุญแจกลับแอป native (LinkActivity รับ sabaii-widget://link) · package บังคับให้เปิดได้เฉพาะแอป SABAii */
export const intentUrl = (n, k) => `intent://link?n=${n}&k=${k}#Intent;scheme=sabaii-widget;package=app.sabaii;end`;
// 0.60.3 ตั้งค่า › วิดเจ็ตหน้าจอ (เจ้าของ: "ให้เพื่อนลองใช้ในทีมแล้วเขาหาไม่เจอเปิดยังไง")
//   ปุ่ม "เปิดวิดเจ็ต" → sabaii-widget://start ให้แอป native (ยังไม่เชื่อม = สุ่ม n แล้วเปิดกล่องเชื่อม · เชื่อมแล้ว = ขอวางวิดเจ็ตบนหน้าจอหลัก)
//   ไม่มีแอป SABAii ในเครื่อง → Chrome ไปที่ #/widget?app=0 = กล่องเดิมบอกว่าต้องลงแอปก่อน
const SETUP = /^#\/?widget(\?app=0)?$/;
export const isWidgetSetup = hash => SETUP.test(hash);
export const startUrl = (back = location.origin + location.pathname + '#/widget?app=0') =>
  `intent://start#Intent;scheme=sabaii-widget;package=app.sabaii;S.browser_fallback_url=${encodeURIComponent(back)};end`;
const isAndroid = () => /Android/i.test(navigator.userAgent || '');

let fixing = false;
/** แกะงานที่จดจากจอล็อก (เรียกทุกครั้งที่ข้อมูลในเครื่องเปลี่ยน · ไม่มีงานค้าง = ไม่ทำอะไร) */
export async function fixQuickTasks() {
  if (fixing || !app.store) return;
  const todo = S().tasks.filter(needsParse);
  if (!todo.length) return;
  fixing = true;
  try { for (const t of todo) await app.store.patchTask(t.id, quickPatch(t, S().subjects)); app.sync?.syncNow?.(); }
  catch {} finally { fixing = false; }
}

// 0.60.1 กล่องเชื่อม (เจ้าของ: "ปรับให้มันดีหน่อย ไม่สวย") = ตัวอย่างวิดเจ็ตด้วยงานจริงของผู้ใช้ + 3 ข้อสั้น ๆ + ปุ่มเดียว
const ICO = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
};
/** สีแผงงานถัดไป: กติกาเดียวกับ TasksWidget.paint() · สีวิชาสว่าง = ตัวหนังสือกรมท่า · ที่เหลือ = ขาว ปรับพื้นให้เข้มพออ่านออก (4.5:1) */
export function panel(hex) {
  let c = /^#[0-9a-f]{6}$/i.test(hex || '') ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) : [10, 44, 117];
  const lum = v => v.reduce((a, x, i) => { x /= 255; return a + [.2126, .7152, .0722][i] * (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); }, 0);
  if (lum(c) > .3) return { bg: `rgb(${c})`, ink: '#0B1B4D' };
  while (1.05 / (lum(c) + .05) < 4.5) { const top = Math.max(...c); c = c.map(x => Math.round(x === top ? x * .99 : x * .98)); }
  return { bg: `rgb(${c})`, ink: '#FFFFFF' };
}
const LONG = { 'อา.': 'อาทิตย์', 'จ.': 'จันทร์', 'อ.': 'อังคาร', 'พ.': 'พุธ', 'พฤ.': 'พฤหัส', 'ศ.': 'ศุกร์', 'ส.': 'เสาร์' };
/** วิดเจ็ตจำลองบนพื้นหน้าจอโฮม — หน้าตาเดียวกับ android/widget/res/layout/widget_tasks.xml */
function preview() {
  const now = today(), days = t => t.due_date ? daysBetween(now, t.due_date) : null;
  const rank = t => { const d = days(t); return d == null ? 3 : d < 0 ? 1 : d <= 1 ? 0 : 2; }; // วันนี้/พรุ่งนี้ → เลยกำหนด → ถัดไป
  const all = [...ranked()].sort((a, b) => rank(a) - rank(b) || (days(a) ?? 0) - (days(b) ?? 0)), [first, ...rest] = all;
  const label = t => { const d = days(t); return d == null ? '' : d < 0 ? tr`เลยกำหนด` : d < 7 ? relDay(t.due_date, now).replace(/ \d.*$/, '').replace(/^\S+\.$/, x => LONG[x] ? 'วัน' + LONG[x] : x) : relDay(t.due_date, now).replace(/^\S+ /, ''); };
  const hero = (c, big, sub, ...top) => h('div.wl-hero', { style: { background: c.bg, color: c.ink } }, ...top, h('b.wl-day', big), sub ? h('small', sub) : '');
  const row = t => h('div.wl-row', h('i.wl-ck', { style: { '--c': subj(t.subject_id).color } }),
    h('div.wl-tx', h('b', t.title), label(t) ? h('small' + (rank(t) < 2 ? '.hot' : ''), [label(t), t.due_time].filter(Boolean).join(' ')) : ''));
  if (!first) return h('div.wl-stage', { 'aria-hidden': 'true' }, h('div.wl-widget', hero(panel(), tr`ส่งครบแล้ว`, tr`แตะเพื่อจดงานใหม่`, h('small', 'SABAii'))));
  const s = subj(first.subject_id), side = rest.slice(0, 2), more = all.length - 1 - side.length;
  return h('div.wl-stage', { 'aria-hidden': 'true' },
    h('div.wl-widget',
      hero(panel(first.subject_id ? s.color : ''), label(first) || tr`ไม่รีบ`, label(first) && first.due_time ? tr`${first.due_time} น.` : '',
        h('i.wl-tick'), h('small', first.subject_id ? subjText(s.name) : ''), h('span.wl-name', first.title)),
      h('div.wl-side',
        side.length ? side.map(row) : h('div.wl-type', tr`จดงาน`),
        h('div.wl-foot', h('img.wl-logo', { src: 'icon-192.png', alt: '' }), h('small', more > 0 ? tr`อีก ${more} งาน` : ''), h('span.wl-plus', { html: ICO.plus })))));
}

const point = (icon, text) => h('li', h('span.wl-ic', { html: ICO[icon] }), h('span', text));
const points = () => h('ul.wl-pts',
  point('check', tr`ติ๊กส่งแล้วได้จากหน้าจอ`),
  point('pen', tr`พิมพ์จดงานบนจอล็อก ไม่ต้องเปิดแอป`),
  point('lock', tr`เห็นแค่รายการงาน ไม่เห็นโน้ตหรือรูป`));

/** ตั้งค่า › วิดเจ็ตหน้าจอ (และ #/widget) · noApp = Chrome ส่งกลับมาเพราะเครื่องนี้ไม่มีแอป SABAii */
export function openWidgetSetup({ noApp = false } = {}) {
  const android = isAndroid();
  const steps = h('ol.wl-steps',
    h('li', tr`กดค้างที่ว่างบนหน้าจอหลัก`),
    h('li', tr`แตะ `, h('b', tr`วิดเจ็ต`), tr` แล้วหา `, h('b', 'SABAii')),
    h('li', tr`ลาก `, h('b', tr`ใกล้ส่ง`), tr` หรือ `, h('b', tr`จดงาน`), tr` ไปวาง แล้วแตะวิดเจ็ตเพื่อเชื่อมบัญชี`));
  let api;
  const unlink = app.cloud?.user() ? h('button.wl-off', { type: 'button', onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await app.cloud.rpc('widget_unlink'); toast(tr`ปิดวิดเจ็ตทุกเครื่องแล้ว · เปิดใหม่ได้ทุกเมื่อ`); }
    catch (err) { toast(err?.offline ? tr`ต้องต่อเน็ตก่อน` : tr`ปิดวิดเจ็ตไม่สำเร็จ ลองอีกครั้ง`); }
    finally { b.disabled = false; }
  } }, tr`ปิดวิดเจ็ตทุกเครื่อง`) : '';
  const body = h('div.wl-box',
    preview(),
    h('h3.wl-h', tr`งานที่ต้องส่ง อยู่บนหน้าจอเลย`),
    points(),
    !android ? h('p.wl-note', tr`วิดเจ็ตมีในแอป SABAii สำหรับ Android ตอนนี้ · iPhone ยังไม่มี (Apple ให้ทำวิดเจ็ตได้เฉพาะแอปจาก App Store)`)
      : noApp ? h('p.wl-note', { id: 'wl-noapp' }, h('b', tr`เครื่องนี้ยังไม่มีแอป SABAii`), tr` · วิดเจ็ตใช้ได้ในแอป SABAii สำหรับ Android (ขอไฟล์ทดลองจากทีม SABAii หรือรอบน Play Store)`)
      : h('button.btn.primary.full.wl-go', { id: 'wl-start', type: 'button', onclick: () => { location.href = startUrl(); api?.close(true); } }, tr`เปิดวิดเจ็ต`),
    android ? h('details.wl-how', h('summary', tr`หรือวางเองที่หน้าจอหลัก`), steps) : '',
    unlink);
  api = openModal({ title: tr`วิดเจ็ต SABAii`, body });
  return api;
}

/** เปิดจากวิดเจ็ต: #/widget-link?n=… → กล่องเชื่อมวิดเจ็ต */
export function openWidgetLink(hash) {
  const n = hash.match(LINK)?.[1];
  if (!n) return;
  const st = h('p.wl-st', { role: 'status', 'aria-live': 'polite' });
  const user = app.cloud?.user();
  let api;
  const go = h('button.btn.primary.full.wl-go', { id: 'wl-go', type: 'button', onclick: async () => {
    go.disabled = true; st.textContent = tr`กำลังเปิดวิดเจ็ต…`;
    try {
      const k = await app.cloud.rpc('widget_link');
      if (!/^[0-9a-f]{64}$/.test(k || '')) throw new Error(tr`เปิดวิดเจ็ตไม่สำเร็จ ลองอีกครั้ง`);
      location.href = intentUrl(n, k);
      api?.close(true);
      toast(tr`เปิดวิดเจ็ตแล้ว · กลับไปดูที่หน้าจอหลักได้เลย`);
    } catch (e) { go.disabled = false; st.textContent = e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message; }
  } }, tr`เปิดวิดเจ็ต`);
  const body = h('div.wl-box',
    preview(),
    h('h3.wl-h', tr`งานที่ต้องส่ง อยู่บนหน้าจอเลย`),
    points(),
    user ? go : h('button.btn.primary.full.wl-go', { type: 'button', onclick: () => { api?.close(true); location.hash = '#/me'; } }, tr`เข้าสู่ระบบก่อน`),
    st);
  api = openModal({ title: tr`วิดเจ็ต SABAii`, body });
}

/** ออกจากระบบ/ลบบัญชี: วิดเจ็ตทุกเครื่องเลิกเห็นงาน (ล้มก็ไม่เป็นไร — ลบบัญชี = กุญแจหายตาม) */
export async function unlinkWidgets() {
  try { if (app.cloud?.user()) await app.cloud.rpc('widget_unlink'); } catch {}
}
