// 0.84 เปิดบนคอม = แอปอยู่ในกรอบเครื่อง (เจ้าของ: "ให้แอปมันอยู่ในโทรศัพท์หรือไอแพด" · เลือก "ใส่กรอบเครื่องบนคอม")
//   arrive.js ตัดสินก่อนวาดหน้า แล้วโหลดไฟล์นี้แทนตัวแอป · ตัวแอปจริงเปิดใน iframe ขนาดเท่าจอเครื่อง → ทุกหน้าจัดวางเหมือนบนเครื่องจริง
//   มือถือ/ไอแพดจริง แอปแท้ และหน้าต่างแคบ ไม่ผ่านไฟล์นี้เลย · เลือกเครื่องที่ ตั้งค่า › เครื่องที่แสดง
// 0.85 แอปเต็มจอถึงขอบบน แถบเวลาลอยทับ (เจ้าของ: "ให้มันเต็มหน้าจอ และทำแอนดรอยด์ด้วย … ไอแพดไม่ใช่แบบนี้")
//   <html data-dv> ของทั้งสองหน้า = ชนิดเครื่อง → app.css เว้นที่ให้แถบเวลา (--safe-t/--safe-b) เท่าเครื่องนั้น
(function () {
  var root = document.documentElement, DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'], MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  if (get('sabaii.lang') === 'en') { DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; }
  // w,h = จอ · min = เตี้ยสุดก่อนเริ่มย่อทั้งเครื่อง · rim = ขอบดำ + ขอบโลหะ (ต้องตรงกับ --bz + --mt ใน app.css)
  var SPEC = { ios: { w: 402, h: 874, min: 760, rim: 16 }, android: { w: 412, h: 892, min: 760, rim: 12 }, tablet: { w: 768, h: 1024, rim: 22, max: 1.3 } };
  var ICONS = '<svg viewBox="0 0 18 12" width="18" height="12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'
    + '<svg viewBox="0 0 17 12" width="17" height="12"><path d="M8.5 2.2c2.4 0 4.6.9 6.2 2.5l1.2-1.3A10.6 10.6 0 0 0 8.5.4C5.7.4 3.1 1.5 1.1 3.4l1.2 1.3a8.9 8.9 0 0 1 6.2-2.5Zm0 4c1.3 0 2.5.5 3.4 1.3l1.3-1.3a6.9 6.9 0 0 0-9.4 0l1.3 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.7c-.6 0-1.1.2-1.5.6l1.5 1.5 1.5-1.5c-.4-.4-.9-.6-1.5-.6Z"/></svg>'
    + '<svg viewBox="0 0 26 12" width="26" height="12"><rect x=".5" y=".5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="19" height="8" rx="2.2"/><path d="M24 4v4c.8-.3 1.4-1.1 1.4-2S24.8 4.3 24 4Z" opacity=".5"/></svg>';
  function el(cls, tag) { var e = document.createElement(tag || 'span'); e.className = cls; return e; }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function kind() { return get('sabaii.size') === 'tablet' ? 'tablet' : get('sabaii.dev') === 'android' ? 'android' : 'ios'; }
  function start() {
    var body = document.body; body.textContent = ''; // ทิ้งตัวหนังสือของหน้าเดิมที่ arrive.js กันไว้ไม่ให้ทำงาน
    var dev = el('dv', 'div'), screen = el('dv-screen', 'div'), bar = el('dv-bar', 'div'), time = el('dv-time'), sys = el('dv-sys'), home = el('dv-home'), fr = el('dv-app', 'iframe'), shown = '';
    [bar, home].forEach(function (e) { e.setAttribute('aria-hidden', 'true'); }); sys.innerHTML = ICONS; bar.append(time, el('dv-cam'), sys);
    fr.title = 'SABAii'; fr.allow = 'camera; microphone; display-capture; fullscreen; clipboard-read; clipboard-write; autoplay; screen-wake-lock; web-share';
    screen.append(fr, bar, home); dev.append(el('dv-btn b1'), el('dv-btn b2'), el('dv-btn b3'), el('dv-btn b4'), screen);
    fit(); fr.src = location.pathname + location.search + location.hash; body.append(dev);

    function fit() {
      var W = innerWidth, H = innerHeight, k = kind(), S = SPEC[k], bare = W < 560 || H < 480, w = S.w, h = S.h, s = 1, room = (k === 'tablet' ? 8 : 12) + S.rim;
      root.classList.toggle('dv-bare', bare); dev.dataset.kind = k; root.dataset.dv = bare ? 'bare' : k; tell();
      if (bare) { dev.removeAttribute('data-land'); dev.style.cssText = ''; return; }
      var fits = function (a, b) { return Math.min(S.max || 1, (W - 2 * room) / a, (H - 2 * room) / b); };
      if (k === 'tablet') { w = S.h; h = S.w; dev.setAttribute('data-land', ''); } // 0.92 ไอแพดวางแนวนอนเสมอ (เจ้าของวาดกรอบกว้างกว่าสูง) · เดิมหน้าต่างสูงแล้วกลายเป็นแนวตั้ง
      else { dev.removeAttribute('data-land'); h = Math.max(S.min, Math.min(h, H - 2 * room)); }
      s = fits(w, h);
      dev.style.width = w + 'px'; dev.style.height = h + 'px'; dev.style.left = Math.round((W - w * s) / 2) + 'px'; dev.style.top = Math.round((H - h * s) / 2) + 'px'; dev.style.transform = s !== 1 ? 'scale(' + s.toFixed(4) + ')' : '';
    }
    function tell() { try { fr.contentDocument.documentElement.dataset.dv = root.dataset.dv; } catch (e) {} }
    function clock() { var d = new Date(); time.textContent = d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); time.dataset.day = DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; setTimeout(clock, 60500 - d.getSeconds() * 1000); }

    // เวลากับขีดล่างลอยทับแอป → สีต้องตัดกับของข้างใต้เสมอ: ดูว่าตรงนั้นเป็นรูป/พื้นมืด/พื้นสว่าง
    function isDark(x, y) {
      var list = fr.contentDocument.elementsFromPoint(x, y), w = fr.contentWindow;
      for (var i = 0; i < list.length; i++) {
        var e = list[i]; if (e.closest('.sk-stage, .sk-paper')) return !!e.closest('.sk')?.classList.contains('dark-paper'); if (e.closest('.nitem.light') || (e.tagName === 'IMG' && e.closest('.fhero') && e.ownerDocument.body.classList.contains('nv-ink'))) return false; if (/^(IMG|VIDEO|CANVAS)$/.test(e.tagName)) return true;
        for (var n = 0; n < 2; n++) { var c = w.getComputedStyle(e, n ? '::before' : null); if (n && c.content === 'none') continue; var g = c.backgroundImage, m = g === 'none' ? null : /url\(/.test(g) ? 0 : g.match(/rgba?\([^)]*\)/); if (m === 0) return true;
          var v = (m ? m[0] : c.backgroundColor).match(/[\d.]+/g); if (v && v.length >= 3 && /^rgb/.test(m ? m[0] : c.backgroundColor) && (v[3] === undefined || +v[3] > .5)) return .299 * v[0] + .587 * v[1] + .114 * v[2] < 140; }
      }
      return root.dataset.theme === 'dark';
    }
    // 0.96 หน้าเปิดแอปพื้นขาวทุกธีม: จอของกรอบขาวตาม (ก่อนแอปวาดครั้งแรกด้วย) แล้วค่อยเป็นสีธีมตอนหน้าเปิดหาย
    function opening() { try { var d = fr.contentDocument, b = d.getElementById('boot'); return !d.getElementById('nav') || (!!b && !b.classList.contains('out')); } catch (e) { return false; } }
    function tone() { if (document.hidden) return; var o = opening(); screen.style.backgroundColor = !o && root.dataset.theme === 'dark' ? document.querySelector('meta[name="theme-color"]').content : ''; if (o) { bar.classList.remove('lt'); home.classList.remove('lt'); return; } try { bar.classList.toggle('lt', isDark(dev.dataset.kind === 'tablet' ? 40 : 58, 20)); home.classList.toggle('lt', isDark(fr.clientWidth / 2, fr.clientHeight - 6)); } catch (e) {} }

    // ที่อยู่บนแถบเบราว์เซอร์ตามหน้าที่เปิดอยู่ในกรอบ (รีเฟรช/คัดลอกลิงก์ = หน้าเดิม) · แก้ที่อยู่ข้างนอก = ข้างในไปด้วย
    function sync() { try { var l = fr.contentWindow.location; if (l.host === location.host && l.hash !== location.hash) history.replaceState(history.state, '', location.pathname + l.hash); document.title = fr.contentDocument.title || 'SABAii'; } catch (e) {} setTimeout(tone, 60); }
    addEventListener('hashchange', function () { try { var l = fr.contentWindow.location; if (l.hash !== location.hash) l.hash = location.hash; } catch (e) {} });
    addEventListener('beforeunload', sync);
    var ok = false;
    fr.addEventListener('load', function () {
      try {
        var w = fr.contentWindow, d = fr.contentDocument; ok = !!d.getElementById('nav'); tell();
        if (location.search) history.replaceState(null, '', location.pathname + location.hash);
        w.addEventListener('hashchange', sync); w.addEventListener('popstate', sync); new MutationObserver(sync).observe(d.querySelector('title'), { childList: true });
        var bt = d.getElementById('boot'); if (bt) new MutationObserver(tone).observe(bt, { attributes: true, attributeFilter: ['class'] });
      } catch (e) {}
      if (!ok) return plain(); sync(); fr.focus();
    });
    // กรอบเปิดแอปไม่ได้ (เบราว์เซอร์บล็อก) = กลับไปเปิดแบบไม่มีกรอบ ไม่ปล่อยจอว่าง
    function plain() { try { sessionStorage.setItem('sabaii-noframe', '1'); } catch (e) { return; } location.reload(); }
    setTimeout(function () { if (!ok) plain(); }, 15000);

    // ตั้งค่าในกรอบเปลี่ยน (เก็บใน localStorage) → กรอบเปลี่ยนตาม
    addEventListener('storage', function (e) {
      if (e.key === 'sabaii.theme' || e.key === null) { window.sabaiiTheme.apply(); tone(); }
      if (e.key === 'sabaii.lang') return location.reload();
      if (kind() === shown) return; shown = kind(); fit();
      if (dev.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) dev.animate([{ opacity: 0, scale: .96 }, { opacity: 1, scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    addEventListener('resize', fit); addEventListener('focus', function () { if (document.activeElement !== fr) fr.focus(); });
    shown = kind(); clock(); tone(); setInterval(tone, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
