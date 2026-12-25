// เปิดจากไอคอนแอปบนหน้าจอโฮม (ติดตั้งไว้ตั้งแต่รุ่นก่อน) → เข้าแอปเลย ไม่ต้องผ่านหน้าแนะนำ
// ไฟล์แยก (ไม่ใช่ <script> ฝังในหน้า) เพื่อให้ CSP ห้ามสคริปต์ฝังหน้าได้ทั้งหมด
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) location.replace(document.querySelector('meta[name="sabaii-app"]').content.split('?')[0] + location.hash);
// 0.99.44 เพิ่มไอคอนจากหน้านี้: ธีมมืดในแอป = เต็มจอ (ค่าเดียวกับ src/arrive.js)
addEventListener('DOMContentLoaded', () => { let t = ''; try { t = localStorage.getItem('sabaii.theme'); } catch { /* ปิดที่เก็บข้อมูล = แบบเดิม */ } if (t === 'dark' || t === 'glass' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)) document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content = 'black-translucent'; });
