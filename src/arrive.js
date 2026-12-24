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

// 0.57.31 ธีมสี: light (ค่าเริ่มต้น) · dark (0.83 ปรับจากธีมสว่าง) · auto (ตามเครื่อง = light/dark) · จำแยกเครื่อง · ตัดสินก่อนวาดหน้าแรก (เปิดแอปตอนกลางคืนจอไม่แฟลชขาว)
(function () {
  var KEY = 'sabaii.theme', mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  var splash = /\bbooting\b/.test(document.documentElement.className); // 0.96 หน้าเปิดแอปพื้นขาวทุกธีม → แถบบนของเครื่องขาวตามจนหน้าเปิดหาย (boot.js เรียก ready)
  function pref() { try { var v = localStorage.getItem(KEY); return v === 'glass' ? 'dark' : v === 'dark' || v === 'auto' ? v : 'light'; /* 0.99.12 เลิกธีมกระจก: ใครตั้งค้างไว้ = มืด */ } catch (e) { return 'light'; } }
  // ดำสนิท = สวิตช์แยก ใช้ตอนจอมืดเท่านั้น (มืด / ตามเครื่อง) · black.css ทับ dark.css ทั้งชุด โหลดเฉพาะคนที่เปิด · โหลดไม่ได้ = เห็นธีมมืดเดิม
  function black() { try { return localStorage.getItem('sabaii.black') === '1'; } catch (e) { return false; } }
  function blackCss() {
    var l = document.getElementById('black-css'), d = document.getElementById('dark-css');
    if (l || !d) return l;
    l = document.createElement('link'); l.rel = 'stylesheet'; l.id = 'black-css'; l.media = 'not all'; l.href = d.getAttribute('href').replace('dark.css', 'black.css');
    l.onload = function () { l.ok = true; }; l.onerror = function () { l.remove(); };
    d.parentNode.insertBefore(l, d.nextSibling); return l;
  }
  /** สลับดำสนิท: รอชุดสีพร้อมก่อนค่อยเปลี่ยน (go = ตัวเปลี่ยนที่ห่อด้วยท่ากวาดสี) · fail = โหลดไม่ได้ */
  function setBlack(on, go, fail) {
    function run() { go(function () { try { if (on) localStorage.setItem('sabaii.black', '1'); else localStorage.removeItem('sabaii.black'); } catch (e) {} apply(); }); }
    var l = on && blackCss(); if (!l || l.ok) return run();
    l.addEventListener('load', run, { once: true }); l.addEventListener('error', function () { if (fail) fail(); }, { once: true });
  }
  function apply(p) {
    if (p) { try { if (p === 'light') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch (e) {} }
    var v = pref(), dark = v === 'dark' || (v === 'auto' && !!mq && mq.matches), root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    var css = document.getElementById('dark-css'), bar = document.querySelector('meta[name="theme-color"]');
    if (css) css.media = dark ? 'all' : 'not all';
    var blk = dark && black(), bcss = blk ? blackCss() : document.getElementById('black-css'); if (bcss) bcss.media = blk ? 'all' : 'not all';
    if (bar) bar.content = splash ? '#FFFFFF' : blk ? '#000000' : dark ? '#121624' : '#FFFFFF';
    return v;
  }
  apply();
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (pref() === 'auto') apply(); });
  window.sabaiiTheme = { pref: pref, apply: apply, black: black, setBlack: setBlack, ready: function () { splash = false; apply(); }, isDark: function () { return document.documentElement.dataset.theme === 'dark'; } };
})();

// 0.85 ตัวแอปที่อยู่ในกรอบ: รู้ตั้งแต่ก่อนวาดหน้าว่าเป็นเครื่องไหน (เว้นที่ให้แถบเวลาของกรอบ)
try { if (window.self !== window.top && window.parent.document.documentElement.dataset.dv) document.documentElement.dataset.dv = window.parent.document.documentElement.dataset.dv; } catch (e) {}

// 0.84 เปิดบนคอม (เมาส์ + หน้าต่างกว้างพอ) → หน้านี้เป็นแค่กรอบเครื่อง (src/frame.js) ตัวแอปเปิดข้างในกรอบ
//   <plaintext> = ที่เหลือของหน้านี้กลายเป็นตัวหนังสือเฉย ๆ ตัวแอปจึงไม่ทำงานซ้อนสองชุด
(function () {
  var off = false; try { off = localStorage.getItem('sabaii.frame') === 'off' || sessionStorage.getItem('sabaii-noframe') === '1'; } catch (e) { off = true; }
  if (off || window.self !== window.top || window.Capacitor || /^#\/widget/.test(location.hash) || !window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches || innerWidth < 700 || innerHeight < 520) return;
  document.documentElement.classList.remove('booting', 'arrive'); window.sabaiiTheme.ready(); document.documentElement.classList.add('dv-on');
  document.write('<plaintext hidden>');
  var s = document.createElement('script'); s.src = 'src/frame.js'; document.head.appendChild(s);
})();
