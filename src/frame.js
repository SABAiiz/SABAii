// 0.84 เปิดบนคอม = แอปอยู่ในกรอบโทรศัพท์หรือไอแพด (เจ้าของ: "ให้แอปมันอยู่ในโทรศัพท์หรือไอแพด" · เลือก "ใส่กรอบเครื่องบนคอม")
//   arrive.js ตัดสินก่อนวาดหน้า แล้วโหลดไฟล์นี้แทนตัวแอป · ตัวแอปจริงเปิดใน iframe ขนาดเท่าจอเครื่อง → ทุกหน้าจัดวางเหมือนบนเครื่องจริง
//   มือถือ/ไอแพดจริง แอปแท้ และหน้าต่างแคบ ไม่ผ่านไฟล์นี้เลย · ขนาดเครื่องมาจาก ตั้งค่า › ขนาดหน้าจอ
(function () {
  var root = document.documentElement, KEY = 'sabaii.size';
  function el(cls, tag) { var e = document.createElement(tag || 'div'); e.className = cls; return e; }
  function start() {
    var body = document.body; body.textContent = ''; // ทิ้งตัวหนังสือของหน้าเดิมที่ arrive.js กันไว้ไม่ให้ทำงาน
    var dev = el('dv'), strip = el('dv-strip'), time = el('dv-time', 'span'), cam = el('dv-cam', 'i'), fr = el('dv-app', 'iframe');
    strip.setAttribute('aria-hidden', 'true'); strip.append(time, cam);
    fr.title = 'SABAii'; fr.allow = 'camera; microphone; display-capture; fullscreen; clipboard-read; clipboard-write; autoplay; screen-wake-lock; web-share';
    fr.src = location.pathname + location.search + location.hash;
    dev.append(strip, fr); body.append(dev);

    function kind() { try { return localStorage.getItem(KEY) === 'tablet' ? 'tablet' : 'phone'; } catch (e) { return 'phone'; } }
    function fit() {
      var W = innerWidth, H = innerHeight, k = kind(), bare = W < 560 || H < 480, w, h, s = 1, edge = k === 'tablet' ? 18 : 11, room = 14 + edge;
      root.classList.toggle('dv-bare', bare); dev.dataset.kind = k;
      if (bare) { ['width', 'height', 'left', 'top', 'transform'].forEach(function (p) { dev.style[p] = ''; }); return; }
      if (k === 'tablet') { // แนวไหนได้ใหญ่กว่า ใช้แนวนั้น
        var fits = function (a, b) { return Math.min(1, (W - 2 * room) / a, (H - 2 * room) / b); }, land = fits(1180, 820), port = fits(820, 1180);
        w = land >= port ? 1180 : 820; h = land >= port ? 820 : 1180; s = Math.max(land, port);
      } else { var free = H - 2 * room; w = 402; h = Math.max(720, Math.min(874, free)); s = Math.min(1, free / h); }
      dev.style.width = w + 'px'; dev.style.height = h + 'px'; dev.style.left = Math.round((W - w * s) / 2) + 'px'; dev.style.top = Math.round((H - h * s) / 2) + 'px'; dev.style.transform = s < 1 ? 'scale(' + s.toFixed(4) + ')' : '';
    }
    function clock() { var d = new Date(); time.textContent = d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); setTimeout(clock, 60500 - d.getSeconds() * 1000); }

    // ที่อยู่บนแถบเบราว์เซอร์ตามหน้าที่เปิดอยู่ในกรอบ (รีเฟรช/คัดลอกลิงก์ = หน้าเดิม) · แก้ที่อยู่ข้างนอก = ข้างในไปด้วย
    function sync() { try { var l = fr.contentWindow.location; if (l.host === location.host && l.hash !== location.hash) history.replaceState(history.state, '', location.pathname + l.hash); document.title = fr.contentDocument.title || 'SABAii'; } catch (e) {} }
    addEventListener('hashchange', function () { try { var l = fr.contentWindow.location; if (l.hash !== location.hash) l.hash = location.hash; } catch (e) {} });
    addEventListener('beforeunload', sync);
    var ok = false;
    fr.addEventListener('load', function () {
      try {
        var w = fr.contentWindow, d = fr.contentDocument; ok = !!d.getElementById('nav');
        if (location.search) history.replaceState(null, '', location.pathname + location.hash);
        w.addEventListener('hashchange', sync); w.addEventListener('popstate', sync); new MutationObserver(sync).observe(d.querySelector('title'), { childList: true });
      } catch (e) {}
      if (!ok) return plain(); sync(); fr.focus();
    });
    // กรอบเปิดแอปไม่ได้ (เบราว์เซอร์บล็อก) = กลับไปเปิดแบบไม่มีกรอบ ไม่ปล่อยจอว่าง
    function plain() { try { sessionStorage.setItem('sabaii-noframe', '1'); } catch (e) { return; } location.reload(); }
    setTimeout(function () { if (!ok) plain(); }, 15000);

    // ตั้งค่าในกรอบเปลี่ยน (เก็บใน localStorage) → กรอบเปลี่ยนตาม
    addEventListener('storage', function (e) {
      if (e.key === 'sabaii.theme' || e.key === null) { window.sabaiiTheme.apply(); tint(); }
      if (e.key === KEY || e.key === null) { fit(); if (dev.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) dev.animate([{ opacity: 0, scale: .96 }, { opacity: 1, scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    });
    addEventListener('resize', fit); addEventListener('focus', function () { if (document.activeElement !== fr) fr.focus(); });
    // แถบเวลา = สีเดียวกับยอดหน้าของธีม (arrive.js ใส่ไว้ใน theme-color)
    function tint() { dev.style.backgroundColor = root.dataset.theme === 'dark' ? document.querySelector('meta[name="theme-color"]').content : ''; }
    fit(); clock(); tint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
