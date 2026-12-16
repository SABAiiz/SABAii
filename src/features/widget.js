// 0.60 วิดเจ็ต Android (แอปจาก Play Store เท่านั้น · ส่วน native อยู่ที่ android/widget/)
//   เชื่อม: แตะวิดเจ็ตที่ยังไม่เชื่อม → แอป native สุ่มรหัสครั้งเดียว (n) แล้วเปิด #/widget-link?n=…
//           → กดปุ่ม (ต้องเป็นการแตะ Chrome ถึงยอมเปิดแอป) → widget_link() ได้กุญแจ → intent:// ส่ง n + กุญแจกลับให้แอป native
//           แอป native รับเฉพาะ n ที่ตัวเองเพิ่งสุ่ม (เว็บอื่นยิง intent มาเชื่อมวิดเจ็ตกับบัญชีอื่นไม่ได้)
//   ออกจากระบบ = widget_unlink() ลบกุญแจทุกเครื่องของบัญชี
//   งานที่จดจากจอล็อกมาเป็นข้อความดิบ → fixQuickTasks แกะด้วยตัวแกะเดิม (src/domain/quick.js)
import { h, toast, openModal } from '../ui/kit.js';
import { app, S } from './shared.js';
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

/** เปิดจากวิดเจ็ต: #/widget-link?n=… → กล่องยืนยัน "เชื่อมวิดเจ็ต" */
export function openWidgetLink(hash) {
  const n = hash.match(LINK)?.[1];
  if (!n) return;
  const st = h('p.muted', { role: 'status', 'aria-live': 'polite' });
  const user = app.cloud?.user();
  let api;
  const go = h('button.btn.primary.full', { id: 'wl-go', type: 'button', onclick: async () => {
    go.disabled = true; st.textContent = 'กำลังเชื่อม…';
    try {
      const k = await app.cloud.rpc('widget_link');
      if (!/^[0-9a-f]{64}$/.test(k || '')) throw new Error('เชื่อมไม่สำเร็จ ลองอีกครั้ง');
      location.href = intentUrl(n, k);
      api?.close(true);
      toast('เชื่อมวิดเจ็ตแล้ว · กลับไปดูที่หน้าจอหลักได้เลย');
    } catch (e) { go.disabled = false; st.textContent = e.offline ? 'ต้องต่อเน็ตก่อน' : e.message; }
  } }, 'เชื่อมวิดเจ็ตกับบัญชีนี้');
  const body = h('div.wl-box',
    h('p', user ? 'วิดเจ็ตบนหน้าจอหลักและแถบจดงานบนจอล็อกจะแสดงงานที่ยังไม่เสร็จของบัญชีนี้ ติ๊กส่งแล้ว และจดงานใหม่ได้' : 'ต้องเข้าสู่ระบบก่อน วิดเจ็ตถึงจะเห็นงานของคุณ'),
    user ? h('p.muted', 'วิดเจ็ตอ่านโน้ต รูป หรือห้องไม่ได้ · ออกจากระบบเมื่อไหร่ วิดเจ็ตเลิกเชื่อมทันที') : '',
    user ? go : h('button.btn.primary.full', { type: 'button', onclick: () => { api?.close(true); location.hash = '#/me'; } }, 'ไปหน้าเข้าสู่ระบบ'),
    st);
  api = openModal({ title: 'เชื่อมวิดเจ็ต SABAii', body });
}

/** ออกจากระบบ/ลบบัญชี: วิดเจ็ตทุกเครื่องเลิกเห็นงาน (ล้มก็ไม่เป็นไร — ลบบัญชี = กุญแจหายตาม) */
export async function unlinkWidgets() {
  try { if (app.cloud?.user()) await app.cloud.rpc('widget_unlink'); } catch {}
}
