// เปิดจากไอคอนแอปบนหน้าจอโฮม (ติดตั้งไว้ตั้งแต่รุ่นก่อน) → เข้าแอปเลย ไม่ต้องผ่านหน้าแนะนำ
// ไฟล์แยก (ไม่ใช่ <script> ฝังในหน้า) เพื่อให้ CSP ห้ามสคริปต์ฝังหน้าได้ทั้งหมด
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) location.replace(document.querySelector('meta[name="sabaii-app"]').content.split('?')[0] + location.hash);
// 0.99.60 กดรีเฟรช = กลับไปบนสุดเสมอ (ปกติเบราว์เซอร์จำที่เลื่อนไว้ หรือกระโดดไปตามลิงก์เมนู เช่น #rooms)
// เฉพาะรีเฟรช: กดย้อนกลับจากแอปยังอยู่ที่เดิม · ลิงก์ที่ส่งมาพร้อม # ยังไปถูกที่ · โหลดเสร็จแล้วคืนค่าเดิมให้เบราว์เซอร์
if (performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  history.scrollRestoration = 'manual';
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  // ตั้ง manual อย่างเดียวไม่พอ: Chrome พากลับที่เดิมระหว่างโหลดอยู่ดี → ดึงขึ้นบนจนโหลดเสร็จ หยุดทันทีที่คนเลื่อนเอง
  const up = () => scrollTo({ top: 0, behavior: 'instant' }), user = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  const stop = () => { removeEventListener('scroll', up); removeEventListener('DOMContentLoaded', up); for (const e of user) removeEventListener(e, stop); };
  addEventListener('scroll', up); addEventListener('DOMContentLoaded', up); for (const e of user) addEventListener(e, stop, { passive: true });
  addEventListener('load', () => setTimeout(stop, 300));
  addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; });
}
