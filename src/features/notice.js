// ประกาศจากเจ้าของแอป (ตั้งใน SABAii Hub → /hub/) · โชว์การ์ดเล็ก ๆ ด้านบน ครั้งเดียวต่อประกาศ กด "ปิด" แล้วไม่เด้งซ้ำ
// แก้ข้อความใน hub = ประกาศใหม่ (v เปลี่ยน) → เด้งอีกรอบ · ออฟไลน์/ล้ม = เงียบ ไม่มีอะไรพัง
import { h } from '../ui/kit.js';

const SEEN = 'sabaii-notice-seen';

export async function showNotice(cloud) {
  if (!cloud.user() || !navigator.onLine) return;
  let n;
  try { n = await cloud.rpc('app_notice_get'); } catch { return; }
  if (!n?.body || document.getElementById('app-notice')) return;
  try { if (localStorage.getItem(SEEN) === String(n.v)) return; } catch {}
  const close = () => { try { localStorage.setItem(SEEN, String(n.v)); } catch {} el.classList.remove('show'); setTimeout(() => el.remove(), 300); };
  const el = h('div', { id: 'app-notice', class: n.tone === 'warn' ? 'warn' : '', role: 'status' },
    h('i', { class: 'dot', 'aria-hidden': 'true' }), h('p', String(n.body)), h('button', { onclick: close }, 'ปิด'));
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
}
