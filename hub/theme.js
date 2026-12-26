// ธีมก่อนวาดหน้า (กันกระพริบ): ที่เลือกในหลังบ้าน → ที่เลือกในแอป → ตามเครื่อง
(function () {
  var KEY = 'sabaii.hub-theme', mq = matchMedia('(prefers-color-scheme: dark)');
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function apply() {
    var v = get(KEY) || get('sabaii.theme') || 'auto', dark = v === 'dark' || v === 'glass' || (v === 'auto' && mq.matches);
    document.documentElement.dataset.t = dark ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#0D1015' : '#F1F4FA';
  }
  apply(); mq.addEventListener('change', apply);
  window.hubTheme = { toggle: function () { try { localStorage.setItem(KEY, document.documentElement.dataset.t === 'dark' ? 'light' : 'dark'); } catch (e) {} apply(); } };
})();
