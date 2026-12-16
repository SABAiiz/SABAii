// 0.60 วิดเจ็ต Android (แอปจาก Play Store เท่านั้น · ส่วน native อยู่ที่ android/widget/)
//   เชื่อม: แตะวิดเจ็ตที่ยังไม่เชื่อม → แอป native สุ่มรหัสครั้งเดียว (n) แล้วเปิด #/widget-link?n=…
//           → กดปุ่ม (ต้องเป็นการแตะ Chrome ถึงยอมเปิดแอป) → widget_link() ได้กุญแจ → intent:// ส่ง n + กุญแจกลับให้แอป native
//           แอป native รับเฉพาะ n ที่ตัวเองเพิ่งสุ่ม (เว็บอื่นยิง intent มาเชื่อมวิดเจ็ตกับบัญชีอื่นไม่ได้)
//   ออกจากระบบ = widget_unlink() ลบกุญแจทุกเครื่องของบัญชี
//   งานที่จดจากจอล็อกมาเป็นข้อความดิบ → fixQuickTasks แกะด้วยตัวแกะเดิม (src/domain/quick.js)
import { h, toast, openModal } from '../ui/kit.js';
import { app, S, ranked, subj, today } from './shared.js';
import { daysBetween, relDay } from '../domain/dates.js';
import { needsParse, quickPatch } from '../domain/quick.js';

const LINK = /^#\/?widget-link\?n=([A-Za-z0-9_-]{16,64})$/;
export const isWidgetLink = hash => LINK.test(hash);
/** ส่ง n + กุญแจกลับแอป native (LinkActivity รับ sabaii-widget://link) · package บังคับให้เปิดได้เฉพาะแอป SABAii */
export const intentUrl = (n, k) => `intent://link?n=${n}&k=${k}#Intent;scheme=sabaii-widget;package=app.sabaii;end`;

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
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
};
/** วิดเจ็ตจำลองบนพื้นหน้าจอโฮม — หน้าตาเดียวกับ android/widget/res/layout/widget_tasks.xml */
function preview() {
  const now = today();
  const list = ranked().slice(0, 3);
  const urgent = ranked().filter(t => t.due_date && daysBetween(now, t.due_date) <= 1).length;
  const row = t => {
    const n = t.due_date ? daysBetween(now, t.due_date) : null;
    const due = n == null ? '' : n < 0 ? 'เลยกำหนด' : relDay(t.due_date, now).replace(/ \d.*$/, '').replace(/^(อา|จ|อ|พ|พฤ|ศ|ส)\.$/, d => 'วัน' + { 'อา.': 'อาทิตย์', 'จ.': 'จันทร์', 'อ.': 'อังคาร', 'พ.': 'พุธ', 'พฤ.': 'พฤหัส', 'ศ.': 'ศุกร์', 'ส.': 'เสาร์' }[d]);
    const s = subj(t.subject_id);
    const tone = n == null ? '' : n <= 0 ? '.now' : n === 1 ? '.hot' : '';
    return h('div.wl-row', h('i.wl-ck', { style: { '--c': s.color } }),
      h('div.wl-tx', h('b', t.title), h('small', h('i.wl-dot', { style: { '--c': s.color } }), s.name)), due ? h('span.wl-due' + tone, due) : '');
  };
  return h('div.wl-stage', { 'aria-hidden': 'true' },
    h('div.wl-widget',
      h('div.wl-top', h('img.wl-logo', { src: 'icon-192.png', alt: '' }), h('b', 'ใกล้ส่ง'), urgent ? h('span.wl-chip', `ด่วน ${urgent} งาน`) : '', h('span.wl-plus', '+')),
      list.length ? list.map(row) : h('p.wl-empty', 'ไม่มีงานค้าง เก่งมาก')));
}

/** เปิดจากวิดเจ็ต: #/widget-link?n=… → กล่องเชื่อมวิดเจ็ต */
export function openWidgetLink(hash) {
  const n = hash.match(LINK)?.[1];
  if (!n) return;
  const st = h('p.wl-st', { role: 'status', 'aria-live': 'polite' });
  const user = app.cloud?.user();
  let api;
  const go = h('button.btn.primary.full.wl-go', { id: 'wl-go', type: 'button', onclick: async () => {
    go.disabled = true; st.textContent = 'กำลังเปิดวิดเจ็ต…';
    try {
      const k = await app.cloud.rpc('widget_link');
      if (!/^[0-9a-f]{64}$/.test(k || '')) throw new Error('เปิดวิดเจ็ตไม่สำเร็จ ลองอีกครั้ง');
      location.href = intentUrl(n, k);
      api?.close(true);
      toast('เปิดวิดเจ็ตแล้ว · กลับไปดูที่หน้าจอหลักได้เลย');
    } catch (e) { go.disabled = false; st.textContent = e.offline ? 'ต้องต่อเน็ตก่อน' : e.message; }
  } }, 'เปิดวิดเจ็ต');
  const point = (icon, text) => h('li', h('span.wl-ic', { html: ICO[icon] }), h('span', text));
  const body = h('div.wl-box',
    preview(),
    h('h3.wl-h', 'งานที่ต้องส่ง อยู่บนหน้าจอเลย'),
    h('ul.wl-pts',
      point('check', 'ติ๊กส่งแล้วได้จากหน้าจอ'),
      point('pen', 'พิมพ์จดงานบนจอล็อก ไม่ต้องเปิดแอป'),
      point('lock', 'เห็นแค่รายการงาน ไม่เห็นโน้ตหรือรูป')),
    user ? go : h('button.btn.primary.full.wl-go', { type: 'button', onclick: () => { api?.close(true); location.hash = '#/me'; } }, 'เข้าสู่ระบบก่อน'),
    st);
  api = openModal({ title: 'วิดเจ็ต SABAii', body });
}

/** ออกจากระบบ/ลบบัญชี: วิดเจ็ตทุกเครื่องเลิกเห็นงาน (ล้มก็ไม่เป็นไร — ลบบัญชี = กุญแจหายตาม) */
export async function unlinkWidgets() {
  try { if (app.cloud?.user()) await app.cloud.rpc('widget_unlink'); } catch {}
}
