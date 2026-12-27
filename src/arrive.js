// 0.99.44 จำว่าไอคอนนี้เพิ่มจาก /full/ (เต็มจอเสมอ): เริ่มที่ธีมมืด และท้ายหน้าตั้งค่าบอกว่าไอโฟนเปิดเต็มจอให้จริงไหม
(function () {
  if (navigator.standalone === true && /[?&]full=1/.test(location.search)) try { localStorage.setItem('sabaii.full', '1'); } catch (e) {}
})();

// มาจากหน้าแนะนำ (วงขาวขยายเต็มจอ) → เริ่มด้วยพื้นขาวเดียวกัน แล้วค่อยจางเข้าแบบสอบถาม ไม่มีกระพริบ
// ไฟล์แยก (ไม่ใช่ <script> ฝังในหน้า) เพื่อให้ CSP ห้ามสคริปต์ฝังหน้าได้ทั้งหมด · โหลดแบบธรรมดา (ไม่ใช่ module) ให้ทำงานก่อนวาดหน้า
if (/[?&]from=landing/.test(location.search)) {
  document.documentElement.classList.add('arrive');
  // 0.53.58 ทางหนีไฟ: ม่านขาวจางด้วย animation อย่างเดียว — ถ้า animation ไม่เล่น (ปิดการเคลื่อนไหว · เบราว์เซอร์แปลก ๆ) จอขาวค้างตลอด
  //   ถอดคลาสทิ้งหลังม่านควรจางเสร็จแล้ว (0.45 + 0.5 วิ) = ม่านหายแน่นอน · แบบสอบถามเล่นจบไปแล้ว ไม่กระทบ
  setTimeout(function () { document.documentElement.classList.remove('arrive'); }, 2500);
}

// 0.99.63 ภาษาของแอป: ไทย (ค่าเริ่มต้น) · อังกฤษ · จำแยกเครื่อง · ลิงก์ ?lang=en ส่งให้เพื่อนต่างชาติได้เลย
//   ไม่เดาจากภาษาเครื่อง (นักเรียนไทยตั้งมือถือเป็นอังกฤษเยอะ) · en.js = พจนานุกรม ต้องมาก่อน main.js จึงโหลดตรงนี้ เฉพาะตอนใช้อังกฤษ
//   แคช 'sabaii-lang' = บอก sw.js ว่าเครื่องนี้ใช้อังกฤษ (แจ้งเตือน + เก็บ en.js ไว้ใช้ออฟไลน์)
(function () {
  var KEY = 'sabaii.lang', FLAG = 'sabaii-lang';
  function get() { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'th'; } catch (e) { return 'th'; } }
  function flag(v) { try { if (v === 'en') caches.open(FLAG).then(function (c) { return c.put('./__lang', new Response('en')); }).catch(function () {}); else caches.delete(FLAG).catch(function () {}); } catch (e) {} }
  function set(v) { try { if (v === 'en') localStorage.setItem(KEY, 'en'); else localStorage.removeItem(KEY); } catch (e) {} flag(v); }
  var m = /[?&]lang=(en|th)\b/.exec(location.search);
  if (m) { set(m[1]); try { history.replaceState(history.state, '', location.pathname + location.search.replace(/([?&])lang=(en|th)\b&?/, '$1').replace(/[?&]$/, '') + location.hash); } catch (e) {} }
  window.sabaiiLang = { get: get, set: set };
  if (get() !== 'en') return;
  if (!m) flag('en');
  document.documentElement.lang = 'en';
  document.write('<script src="src/en.js"><\/script>');
})();

// 0.99.87 เคยเปิดแล้ว (มีชุดในเครื่อง): ขอฟอนต์ลายมือบนกล่องหน้าแรกพร้อม CSS เลย ไม่รอหน้าวาดถึง → หน้าเปิดไม่ต้องรอฟอนต์รอบสอง
try { if (navigator.serviceWorker && navigator.serviceWorker.controller && /^(#\/?(home)?)?$/.test(location.hash)) ['lNQJPTVkdc', 'kdQJPTVkdfpYA'].forEach(function (n) {
  var l = document.createElement('link'); l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = ''; l.href = 'assets/fonts/mali-N0bV2SRONuN4QPLgG' + n + '.woff2'; document.head.appendChild(l);
}); } catch (e) {}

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
  var early = null;
  function want(css) { if (css && !css.getAttribute('href') && css.dataset.href) css.href = css.dataset.href; }
  // ธีมสว่าง: ชุดสีมืด (~275KB) ไม่แย่งเวลาเปิดแอป · โหลดตอนว่างให้พร้อมสลับธีม
  if (window.addEventListener) window.addEventListener('load', function () { setTimeout(function () { want(document.getElementById('dark-css')); }, 3000); });
  function pref() { try { var v = localStorage.getItem(KEY); return v === 'glass' ? 'dark' : v === 'dark' || v === 'auto' ? v : !v && localStorage.getItem('sabaii.full') === '1' ? 'dark' /* 0.99.44 ไอคอนจาก /full/ ยังไม่เคยเลือกธีม = มืด */ : 'light'; /* 0.99.12 เลิกธีมกระจก: ใครตั้งค้างไว้ = มืด */ } catch (e) { return 'light'; } }
  function apply(p) {
    if (p) { try { localStorage.setItem(KEY, p); } catch (e) {} }
    var v = pref(), dark = v === 'dark' || (v === 'auto' && !!mq && mq.matches), root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    var css = document.getElementById('dark-css'), bar = document.querySelector('meta[name="theme-color"]');
    if (css) { if (dark) want(css); css.media = dark ? 'all' : 'not all'; }
    else if (dark && !early) { early = document.createElement('link'); early.rel = 'preload'; early.as = 'style'; early.href = 'src/styles/dark.css'; document.head.appendChild(early); } // 0.99.87 หน้ายังอ่านไม่ถึง → ขอไฟล์ไว้ก่อน boot.js เปิดใช้
    if (bar) bar.content = splash ? '#FFFFFF' : dark ? '#0D1015' : '#FFFFFF';
    return v;
  }
  apply();
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (pref() === 'auto') apply(); });
  window.sabaiiTheme = { pref: pref, apply: apply, ready: function () { splash = false; apply(); }, isDark: function () { return document.documentElement.dataset.theme === 'dark'; } };
})();

// 0.85 ตัวแอปที่อยู่ในกรอบ: รู้ตั้งแต่ก่อนวาดหน้าว่าเป็นเครื่องไหน (เว้นที่ให้แถบเวลาของกรอบ)
try { if (window.self !== window.top && window.parent.document.documentElement.dataset.dv) document.documentElement.dataset.dv = window.parent.document.documentElement.dataset.dv; } catch (e) {}

// 0.84 เปิดบนคอม (เมาส์ + หน้าต่างกว้างพอ) → หน้านี้เป็นแค่กรอบเครื่อง (src/frame.js) ตัวแอปเปิดข้างในกรอบ
//   <plaintext> = ที่เหลือของหน้านี้กลายเป็นตัวหนังสือเฉย ๆ ตัวแอปจึงไม่ทำงานซ้อนสองชุด
(function () {
  var off = false; try { off = localStorage.getItem('sabaii.frame') === 'off' || sessionStorage.getItem('sabaii-noframe') === '1'; } catch (e) { off = true; }
  if (off || window.self !== window.top || window.Capacitor || /^#\/widget/.test(location.hash) || !window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches || innerWidth < 700 || innerHeight < 520) return;
  document.documentElement.classList.remove('booting', 'arrive'); window.sabaiiTheme.ready(); document.documentElement.classList.add('dv-on');
  document.write('<link rel="stylesheet" href="src/styles/app.css"><link rel="stylesheet" href="src/styles/dark.css" id="dark-css" media="not all"><plaintext hidden>'); window.sabaiiTheme.apply(); // 0.99.87 ลิงก์ CSS ในหน้าอยู่ใต้ <plaintext> ใช้ไม่ได้
  var s = document.createElement('script'); s.src = 'src/frame.js'; document.head.appendChild(s);
})();
