// 0.53 ส่งปัญหาที่เกิดในเครื่องไปให้เจ้าของแอปเห็นใน SABAii Hub (/hub/ → บันทึก → ปัญหาในเครื่องเด็ก)
// ส่งแค่: ข้อความ error · บรรทัดโค้ด · รุ่นแอป · หน้าที่เปิดอยู่ · ชนิดเบราว์เซอร์ — ไม่ส่งเนื้อหางาน/โน้ต/แชท
// ปัญหาเดียวกันส่งครั้งเดียวต่อการเปิดแอป · ไม่เกิน 5 เรื่องต่อการเปิดแอป · เซิร์ฟเวอร์จำกัดอีกชั้น 30 ครั้ง/คน/วัน
const NOISE = /ResizeObserver loop|Script error\.?$|Load failed|Failed to fetch|NetworkError|ต่อเซิร์ฟเวอร์ไม่ได้|AbortError|The operation was aborted|cancel/i;

function browser() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'อื่น ๆ';
  const app = matchMedia?.('(display-mode: standalone)').matches ? 'แอปที่ติดตั้ง' : 'เบราว์เซอร์';
  const name = /SamsungBrowser/.test(ua) ? 'Samsung' : /Line\//.test(ua) ? 'LINE' : /FBAN|FBAV|Instagram/.test(ua) ? 'Facebook/IG' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : 'อื่น ๆ';
  return `${name} ${os} (${app})`;
}

export function watchErrors(cloud) {
  const sent = new Set();
  const report = (err, fallback) => {
    try {
      const message = String(err?.message || fallback || err || '').slice(0, 300);
      if (!message || NOISE.test(message) || err?.offline || err?.name === 'CloudError' || sent.size >= 5 || sent.has(message)) return;
      if (!cloud.user() || !navigator.onLine) return;
      sent.add(message);
      // ข้อความ error บางอันมีข้อมูลผู้ใช้ติดมา (อีเมล เบอร์ ตัวเลขยาว) — ตัดออกก่อนส่ง
      const clean = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[อีเมล]').replace(/\d{6,}/g, '#');
      const page = (location.hash || '#/home').replace(/[0-9a-f-]{16,}/gi, ':id').slice(0, 80); // ไม่ส่งรหัสงาน/ห้อง
      cloud.rpc('log_client_error', {
        p_message: clean((err?.name && !message.startsWith(err.name) ? err.name + ': ' : '') + message),
        p_stack: clean(String(err?.stack || '').slice(0, 2000)) || null,
        p_version: globalThis.SABAII_VERSION || null, p_page: page, p_ua: browser(),
      }).catch(() => {});
    } catch {}
  };
  addEventListener('error', e => { if (e.error || e.message) report(e.error, e.message); });
  addEventListener('unhandledrejection', e => report(e.reason));
}
