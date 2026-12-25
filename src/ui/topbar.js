// แถบเวลาของไอโฟน: สีเดียวนิ่ง ๆ ต่อธีม = สีพื้นของแอป
//   iOS 26 ไม่ใช้ theme-color: ดูดสีจากกล่องที่ตรึงชิดขอบบน (กว้างเต็มจอ · สูงเกิน 10px · background-color ทึบ)
//   และดูดใหม่เฉพาะตอนกล่องนั้นโผล่/หายไป → ใส่ครั้งเดียวแล้วไม่แตะอีก
//   0.99.42 เลิกไล่ตามสีหน้า/สีรูป (0.99.30–0.99.41): เปลี่ยนสีทีไร ไอโฟนไล่สีให้เห็นเป็นกระพริบทุกครั้ง · ห้ามเอากลับมา
let strip = null;
/** เปลี่ยนเฉพาะตอนสลับธีม · ใส่ชิ้นใหม่ก่อนถอดชิ้นเก่า ไม่มีเฟรมที่แถบหาย
 *  อยู่นอก body: body ใช้ :has() หลายกฎ เพิ่ม/ลดลูกของ body = คำนวณสไตล์ใหม่ทั้งแอป */
function paint() {
  const c = document.documentElement.dataset.theme === 'dark' ? '#0D1015' : '#FFFFFF', old = strip;
  if (old?.dataset.c === c) return;
  strip = document.createElement('div'); strip.id = 'topbar-tone'; strip.dataset.c = c; strip.setAttribute('aria-hidden', 'true');
  if (!old) strip.className = 'first'; // หน้าเปิดยังจางไม่หมด: ให้ไอโฟนดูดสีได้ แต่ตายังไม่เห็นแถบ
  strip.style.backgroundColor = c; document.documentElement.style.setProperty('--edge', c); document.documentElement.append(strip);
  if (old) setTimeout(() => old.remove(), 120);
}
/** 0.99.40 ไอคอนแบบเต็มจอ (black-translucent · 0.99.44 เป็นค่าปกติของธีมมืด): หน้าอยู่ใต้เวลาจริง → ไม่ต้องมีแถบและรอยจาง ปล่อยให้รูป/พื้นหลังถึงขอบจอเอง
 *  รู้จาก inset > 0 หรือหน้าสูงเท่าเครื่องพอดี (iOS บางทีบอก inset = 0 ทั้งที่เต็มจอ · ดู measureTop ใน home.js) */
function isFull() {
  if (navigator.standalone !== true) return false;
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;bottom:0;visibility:hidden;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px)';
  document.documentElement.append(p); const t = parseFloat(getComputedStyle(p).paddingTop), hgt = p.getBoundingClientRect().height; p.remove();
  return t > 0 || (innerHeight > innerWidth && screen.height >= 812 && hgt >= screen.height);
}
/** เปิดเฉพาะไอโฟน/ไอแพด · เริ่มตอนหน้าเปิดแอปเริ่มจาง: ก่อนหน้านั้นแถบขาวเท่าหน้าเปิด (ไอโฟนดูดจาก #boot) */
export function initTopbar() {
  if (!('standalone' in navigator) || navigator.maxTouchPoints < 2 || document.documentElement.dataset.dv) return;
  const root = document.documentElement, mo = new MutationObserver(paint);
  // iOS อาจบอกขนาดจริงช้ากว่าตอนเปิด → เช็กซ้ำตอนขนาดจอเปลี่ยน · เป็นเต็มจอแล้วไม่ย้อนกลับ
  const full = () => { if (!isFull()) return false; mo.disconnect(); removeEventListener('resize', full); strip?.remove(); root.style.removeProperty('--edge'); root.classList.add('full'); return true; };
  if (full()) return;
  if (navigator.standalone === true) addEventListener('resize', full);
  const go = () => { if (root.classList.contains('full') || full()) return; paint(); mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] }); };
  const b = document.getElementById('boot'), up = () => b?.isConnected && !b.classList.contains('out');
  if (!up()) return go();
  const t = setInterval(() => { if (!up()) { clearInterval(t); go(); } }, 30);
}
