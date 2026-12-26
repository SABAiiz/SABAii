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
/** 0.99.40 ไอคอนแบบเต็มจอ (black-translucent · 0.99.44 เป็นค่าปกติของแอป): หน้าอยู่ใต้เวลาจริง → ไม่ต้องมีแถบและรอยจาง ปล่อยให้รูป/พื้นหลังถึงขอบจอเอง
 *  รู้จาก inset > 0 หรือหน้าสูงเท่าเครื่องพอดี (iOS บางทีบอก inset = 0 ทั้งที่เต็มจอ · ดู measureTop ใน home.js) */
function isFull() {
  if (navigator.standalone !== true) return false;
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;bottom:0;visibility:hidden;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px)';
  document.documentElement.append(p); const t = parseFloat(getComputedStyle(p).paddingTop), hgt = p.getBoundingClientRect().height; p.remove();
  return t > 0 || (innerHeight > innerWidth && screen.height >= 812 && hgt >= screen.height);
}
/** 0.99.46 iOS 26–27 เต็มจอ: วาดหน้าตั้งแต่ขอบบนจริง แต่บอกความสูงขาดไปเท่าแถบเวลา → เหลือแถบว่างด้านล่าง (WebKit 301108) · ให้หน้าสูงเท่าเครื่องเอง
 *  --H ใส่แล้วไม่ถอด: ถ้า iOS ขยายจอตามแล้วถอด มันจะหดกลับ สลับไปมาไม่จบ · short = ตอนนี้ iOS ยังบอกขาดอยู่ (ของที่ตรึงขอบล่างลอยสูงอยู่แล้ว ไม่ต้องเว้นแถบโฮมซ้ำ) */
function tall() {
  const root = document.documentElement; if (innerHeight <= innerWidth || screen.height < 812) return;
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;bottom:0;visibility:hidden;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px)';
  root.append(p); const t = parseFloat(getComputedStyle(p).paddingTop), gap = Math.round(screen.height - p.getBoundingClientRect().height); p.remove();
  const short = t > 0 && gap >= 10 && gap <= 80, was = root.classList.contains('short'); root.classList.toggle('short', short); if (short) root.style.setProperty('--gap', gap + 'px');
  if (short && !root.classList.contains('tall')) { root.style.setProperty('--H', screen.height + 'px'); root.classList.add('tall');
    const typing = e => root.classList.toggle('typing', e.type === 'focusin' && !!e.target.closest?.('textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=button])'));
    addEventListener('focusin', typing); addEventListener('focusout', typing);
  }
  if (short !== was) dispatchEvent(new Event('resize')); // หน้าหลักวัดความสูงใหม่
}
/** เปิดเฉพาะไอโฟน/ไอแพด · เริ่มตอนหน้าเปิดแอปเริ่มจาง: ก่อนหน้านั้นแถบขาวเท่าหน้าเปิด (ไอโฟนดูดจาก #boot) */
export function initTopbar() {
  if (!('standalone' in navigator) || navigator.maxTouchPoints < 2 || document.documentElement.dataset.dv) return;
  const root = document.documentElement, mo = new MutationObserver(paint);
  // iOS อาจบอกขนาดจริงช้ากว่าตอนเปิด → เช็กซ้ำตอนขนาดจอเปลี่ยน · เป็นเต็มจอแล้วไม่ย้อนกลับ
  const full = () => { if (!isFull()) return false; mo.disconnect(); removeEventListener('resize', full); strip?.remove(); root.style.removeProperty('--edge'); root.classList.add('full'); tall(); addEventListener('resize', tall); return true; };
  if (full()) return;
  if (navigator.standalone === true) addEventListener('resize', full);
  const go = () => { if (root.classList.contains('full') || full()) return; paint(); mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] }); };
  const b = document.getElementById('boot'), up = () => b?.isConnected && !b.classList.contains('out');
  if (!up()) return go();
  const t = setInterval(() => { if (!up()) { clearInterval(t); go(); } }, 30);
}
