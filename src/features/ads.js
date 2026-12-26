// ช่องโฆษณาในหน้าคลัง (0.48) — การ์ดโฆษณาแทรกในบอร์ดแบบ Pinterest · ตอนนี้ "ปิดอยู่" (ไม่มีโฆษณาจริงจนกว่าจะใส่แหล่งโฆษณา)
// วิธีเปิดใช้: ใส่รายการใน FEED (ผู้โฆษณาขายตรง/สปอนเซอร์) หรือแทนที่ fetchAds() ด้วยการเรียกเครือข่ายโฆษณาที่ไม่ใช้ข้อมูลส่วนตัว
// ข้อควรระวัง: ผู้ใช้เป็นเด็กนักเรียน → ต้องไม่ติดตามตัวตน (non-personalized) · เนื้อหาเหมาะกับวัย · มีป้าย "ประชาสัมพันธ์" ชัดเจนเสมอ · ไม่ให้ติ๊ก/ลบพลาดไปโดนโฆษณา
import { tr } from '../i18n.js';
export const AD_EVERY = 8, AD_FIRST = 5; // ใบแรกหลังการ์ดที่ 5 แล้วเว้นทุก 8 ใบ (ไม่เกิน 1 ใบต่อ 8 งาน)

/** { id, brand, title, cta, url, img?, color? } — url ต้องเป็น https · ใส่ได้หลายใบ หมุนใช้ทีละใบ */
const FEED = [];

/** ตัวอย่างสำหรับดูหน้าตาเท่านั้น: เปิดด้วย /app/?ads=demo (ไม่ใช่โฆษณาจริง ไม่ถูกเก็บ) */
const DEMO = [
  { id: 'demo1', brand: tr`ร้านเครื่องเขียนตัวอย่าง`, title: tr`สมุดโน้ตลายใหม่ ลด 20% ทั้งร้าน`, cta: tr`ดูร้าน`, url: 'https://sabaii.app/', color: '#2b6cff', img: 'assets/landing/photos/notes.jpg' },
  { id: 'demo2', brand: tr`สถาบันติวตัวอย่าง`, title: tr`ติวสอบเข้า ม.4 ฟรี 7 วัน`, cta: tr`ลองเรียน`, url: 'https://sabaii.app/', color: '#ff6b3d', img: 'assets/landing/photos/board.jpg' },
];
const wantDemo = () => { try { return sessionStorage.getItem('sabaii.ads') === 'demo'; } catch { return false; } };

export function adList() { return wantDemo() ? DEMO : FEED.filter(a => /^https:\/\//.test(a.url)); }
/** แทรกโฆษณาลงรายการงาน → [{ x } | { ad }] */
export function withAds(items) {
  const ads = adList(), out = items.map(x => ({ x }));
  for (let at = AD_FIRST, n = 0; ads.length && at <= out.length && n < 6; at += AD_EVERY + 1, n++) out.splice(at, 0, { ad: ads[n % ads.length] });
  return out;
}
