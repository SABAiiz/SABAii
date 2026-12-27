// 0.53.53 หน้าเปิดแอป (แบบ StudentOS · แอปพี่น้อง): พื้นขาว · โลโก้กลางจอ · แถบโหลดใต้โลโก้ · ชื่อชิดล่าง
// เป็นแค่ชั้นบัง — แอปบูตตามปกติข้างใต้ ไม่มีอะไรรอหน้านี้ (StudentOS เคยถอดฉากเปิดเพราะบังคับรอ 3.6 วิ)
// 0.53.54 แถบเดินตามข้อมูลที่โหลดเสร็จจริง · ครบ = เข้าแอปทันที
//   ไฟล์แอป (≤25) → อ่านหน้าเสร็จ (30) → main.js: เช็กบัญชี (35) → เปิดฐานข้อมูลในเครื่อง (48) → โหลดงาน/โน้ต (62)
//   → วาดหน้าแรกเสร็จ = html.booting หลุด (74) → ฟอนต์ไทยพร้อม (82) → รูปบนจอแรกโหลดครบ (82→100 ตามจำนวนรูป)
// แถบขยับด้วย CSS transition (ไม่นับเฟรม — เครื่องไม่วาดเฟรมก็ยังเดิน) · เร็วสุดเห็นแถบวิ่งเต็มราว 0.6 วิ
// ทางหนีไฟ: ฟอนต์รอไม่เกิน 1.5 วิ · รูปรอไม่เกิน 3 วิ (เน็ตช้า/ออฟไลน์ ไม่ขังคนไว้หน้านี้) · 10 วิ = ออกแน่นอน · CSS จางเองที่ 12 วิ
(function () {
  var el = document.getElementById('boot');
  var root = document.documentElement;
  // main.js เรียก window.bootStep('auth' | 'db' | 'data') เสมอ — ไม่มีหน้าเปิดก็ต้องเรียกได้ไม่ล้ม
  window.bootStep = function () {};
  function shown() { try { window.sabaiiTheme.ready(); } catch (e) {} } // หน้าเปิดหายแล้ว = แถบบนของเครื่องเปลี่ยนเป็นสีธีม
  try { window.sabaiiTheme.apply(); } catch (e) {} // 0.99.87 อ่านหน้าจบแล้ว: ธีมมืดเปิดใช้ dark.css (อยู่ใน body ต่อจาก app.css)
  if (!el) return shown();
  // มาจากหน้าแนะนำ: วงขาวขยายเต็มจอเป็นฉากเปิดอยู่แล้ว ไม่ซ้อนอีกชั้น
  if (root.classList.contains('arrive')) { el.parentNode.removeChild(el); shown(); return; }
  var bar = el.querySelector('.bt-bar'), fill = el.querySelector('.bt-fill');
  var LEVEL = { dom: 30, auth: 35, db: 48, data: 62, render: 74, fonts: 82 };
  var IMG_FROM = 82, IMG_WAIT = 2000; // 0.53.64 เร็วขึ้น: ไม่บังคับเปิดค้างขั้นต่ำ 0.6 วิแล้ว · รอแค่แถบวิ่งถึงปลาย (0.22 วิ) · รูปรอไม่เกิน 2 วิ
  var p = 4, has = {}, imgs = 0, imgsDone = 0, gone = false, ending = false, po = null;
  // 0.53.56 (รีวิว) ทางหนีไฟตั้งก่อนอย่างอื่น — ขั้นไหนล้มกลางทาง ตัวจับเวลาก็ยังอยู่
  setTimeout(function () { paint(100); }, 9000);
  setTimeout(out, 10000);

  function paint(v) {
    if (v <= p) return;
    p = Math.min(100, v);
    fill.style.transform = 'scaleX(' + (p / 100) + ')';
    bar.setAttribute('aria-valuenow', String(Math.round(p)));
    if (p >= 100) finish();
  }
  // main.js เรียก step ระหว่างเปิดฐานข้อมูล — ล้มในนี้ห้ามลามไปเป็น "เปิดข้อมูลในเครื่องไม่ได้" ของแอป
  function step(k) {
    try {
      if (has[k] || !(k in LEVEL)) return;
      has[k] = true;
      try { performance.mark('boot:' + k); } catch (e) {}
      if (k === 'dom' && po) { po.disconnect(); po = null; }
      paint(LEVEL[k]);
      if (k === 'render') {
        // หน้าเข้าสู่ระบบกดได้ทันทีเมื่อปุ่มพร้อม ฟอนต์และรูปตัวอย่างโหลดต่อได้
        if (root.classList.contains('gated') && document.getElementById('login')) { paint(100); return; }
        // ฟอนต์ไทยใช้ display=swap — แอปใช้ได้ด้วยฟอนต์สำรองอยู่แล้ว รอไม่เกิน 1.5 วิ (เดิมรอได้ถึง 9 วิตอนเปิดครั้งแรกเน็ตช้า)
        var f = function () { step('fonts'); };
        setTimeout(f, 1500);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(f, f); else f();
      }
      if (k === 'fonts') waitImages();
    } catch (e) { paint(100); }
  }
  window.bootStep = step;

  // รูปที่เห็นบนจอแรก: <img> + รูปพื้นหลังจาก CSS (ไทล์ "แนบรูป"/"ถ่ายรูป") · เฉพาะที่อยู่ในจอ
  function onScreen(n) {
    var r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  }
  function waitImages() {
    var urls = {}, list = [];
    var all = document.querySelectorAll('#sheet *, #page:not([hidden]) *, #nav *, #login *');
    for (var i = 0; i < all.length; i++) {
      var n = all[i];
      if (n.closest && n.closest('#boot')) continue;
      if (n.tagName === 'IMG') { if (n.src && n.loading !== 'lazy' && !n.complete && onScreen(n)) urls[n.currentSrc || n.src] = 1; continue; }
      var bg = getComputedStyle(n).backgroundImage;
      if (bg && bg !== 'none' && bg.indexOf('url(') >= 0 && onScreen(n)) {
        bg.replace(/url\(["']?([^"')]+)["']?\)/g, function (_, u) { if (u.indexOf('data:') !== 0) urls[u] = 1; return ''; });
      }
    }
    for (var u in urls) list.push(u);
    imgs = list.length;
    try { performance.mark('boot:images=' + imgs); } catch (e) {}
    if (!imgs) { paint(100); return; }
    var stop = setTimeout(function () { paint(100); }, IMG_WAIT);
    list.forEach(function (src) {
      var im = new Image();
      var done = function () {
        imgsDone++;
        paint(IMG_FROM + (100 - IMG_FROM) * imgsDone / imgs);
        if (imgsDone >= imgs) clearTimeout(stop);
      };
      im.onload = im.onerror = done;
      im.src = src; // ตัวเดียวกับที่หน้ากำลังโหลดอยู่ = ใช้แคชเดียวกัน ไม่โหลดซ้ำ
    });
  }

  try {
    var seen = 0;
    po = new PerformanceObserver(function (l) { seen += l.getEntries().length; paint(4 + 21 * (1 - Math.exp(-seen / 12))); });
    po.observe({ type: 'resource', buffered: true });
  } catch (e) {}
  if (document.readyState !== 'loading') step('dom');
  else document.addEventListener('DOMContentLoaded', function () { step('dom'); });
  // main.js ถอด html.booting ตอนหน้าแรก (หรือหน้าเข้าสู่ระบบ / หน้าแจ้งข้อผิดพลาด) วาดเสร็จ
  function booted() { return !root.classList.contains('booting'); }
  if (booted()) { step('dom'); step('render'); }
  else new MutationObserver(function (_, mo) { if (booted()) { mo.disconnect(); step('dom'); step('render'); } })
    .observe(root, { attributes: true, attributeFilter: ['class'] });

  // ครบ 100 = เข้าแอปทันที
  function finish() {
    if (ending) return;
    ending = true;
    try { performance.mark('boot:ready'); } catch (e) {}
    // 0.99.87 ออกเลย แถบวิ่งถึงปลายระหว่างที่หน้าเปิดจาง · ธีมมืด: รอชุดสีมืดก่อน (ไม่เกิน 3 วิ) ไม่ให้หน้าสว่างแวบ
    var css = document.getElementById('dark-css');
    if (css && css.media === 'all' && !css.sheet) { css.addEventListener('load', out); css.addEventListener('error', out); setTimeout(out, 3000); return; }
    out();
  }
  function out() {
    if (gone) return;
    gone = true; shown();
    try { performance.mark('boot:out'); } catch (e) {}
    root.classList.add('boot-reveal');
    el.classList.add('out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    setTimeout(function () { root.classList.remove('boot-reveal'); }, 700);
  }
})();
