// มาจากหน้าแนะนำ (วงขาวขยายเต็มจอ) → เริ่มด้วยพื้นขาวเดียวกัน แล้วค่อยจางเข้าแบบสอบถาม ไม่มีกระพริบ
// ไฟล์แยก (ไม่ใช่ <script> ฝังในหน้า) เพื่อให้ CSP ห้ามสคริปต์ฝังหน้าได้ทั้งหมด · โหลดแบบธรรมดา (ไม่ใช่ module) ให้ทำงานก่อนวาดหน้า
if (/[?&]from=landing/.test(location.search)) {
  document.documentElement.classList.add('arrive');
  // 0.53.58 ทางหนีไฟ: ม่านขาวจางด้วย animation อย่างเดียว — ถ้า animation ไม่เล่น (ปิดการเคลื่อนไหว · เบราว์เซอร์แปลก ๆ) จอขาวค้างตลอด
  //   ถอดคลาสทิ้งหลังม่านควรจางเสร็จแล้ว (0.45 + 0.5 วิ) = ม่านหายแน่นอน · แบบสอบถามเล่นจบไปแล้ว ไม่กระทบ
  setTimeout(function () { document.documentElement.classList.remove('arrive'); }, 2500);
}

// 0.50.13 ขนาดหน้าจอ: auto (ไอแพด/แท็บเล็ต = เต็มจอ · ที่เหลือ = ขนาดโทรศัพท์) · phone · tablet
// ตัดสินที่นี่ก่อนวาดหน้าแรก (จอไม่กระพริบเปลี่ยนขนาด) · เลือกได้ในหน้าฉัน › ตั้งค่า · จำแยกเครื่อง (localStorage ไม่ซิงก์ — ขนาดจอเป็นเรื่องของเครื่อง)
(function () {
  var KEY = 'sabaii.size';
  // iPadOS 13+ บอกตัวเองว่าเป็น Mac → ดูจากจอสัมผัสหลายนิ้วแทน · แท็บเล็ต Android = จอสัมผัสที่ด้านสั้นกว้าง ≥ 600px
  function isTablet() {
    var ua = navigator.userAgent;
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return true;
    return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) >= 600);
  }
  function pref() { try { var v = localStorage.getItem(KEY); return v === 'phone' || v === 'tablet' ? v : 'auto'; } catch (e) { return 'auto'; } }
  function apply(p) {
    if (p) { try { if (p === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch (e) {} }
    var v = pref();
    document.documentElement.dataset.size = v === 'auto' ? (isTablet() ? 'tablet' : 'phone') : v;
    return v;
  }
  apply();
  window.sabaiiSize = { pref: pref, apply: apply, isTablet: isTablet };
})();
