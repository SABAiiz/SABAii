// 0.72 ปุ่ม "ติดตั้งแอปบนคอม" (หน้าตั้งค่า) — Chrome/Edge บนคอมส่งเหตุการณ์นี้มาเมื่อเว็บติดตั้งได้และยังไม่ได้ติดตั้ง
//   มาเร็วมาก (ก่อนเปิดหน้าตั้งค่า) → main.js โหลดไฟล์นี้ตั้งแต่เริ่ม · Android ปล่อยให้เบราว์เซอร์ชวนเองแบบเดิม
let offer = null;
const tell = () => dispatchEvent(new Event('sabaii:install'));
addEventListener('beforeinstallprompt', e => {
  if (/Android/i.test(navigator.userAgent)) return;
  e.preventDefault(); offer = e; tell();
});
addEventListener('appinstalled', () => { offer = null; tell(); });
export const canInstall = () => !!offer;
/** เปิดกล่องติดตั้งของเบราว์เซอร์ · คืน true = ผู้ใช้กดติดตั้ง (ใช้ได้ครั้งเดียวต่อเหตุการณ์ กดยกเลิก = รอเบราว์เซอร์เสนอใหม่) */
export async function installApp() {
  const e = offer; if (!e) return false;
  offer = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  tell();
  return outcome === 'accepted';
}
