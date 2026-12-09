// 0.34 กล้องในแอป: ใช้ตอนเปิดจากปุ่มลัด "ถ่ายรูปกระดาน" (กดค้างไอคอน) ซึ่งยังไม่มีการแตะหน้าจอ
//   ช่องเลือกไฟล์ของเบราว์เซอร์ (กล้องของเครื่อง) เปิดเองไม่ได้ถ้าผู้ใช้ยังไม่แตะ → ใช้ภาพสดจากกล้องแทน กล้องขึ้นทันที
//   เปิดกล้องไม่ได้ (ไม่ให้สิทธิ์ / ไม่มีกล้อง) → ปุ่มใหญ่ "แตะเพื่อเปิดกล้อง" = กล้องของเครื่องแบบเดิม (แตะเดียว)
import { h, ic, onBack, pushBack, dropBack, spinner } from '../ui/kit.js';
import { pickImage } from './images.js';

/** เปิดกล้องเต็มจอ → คืนไฟล์รูป (File) หรือ null ถ้ายกเลิก */
export function liveCamera() {
  return new Promise(resolve => {
    let stream = null, done = false;
    const video = h('video.cam-video', { autoplay: true, muted: true, playsinline: true });
    video.muted = true; video.playsInline = true;
    const shutter = h('button.cam-shut', { type: 'button', id: 'cam-shut', 'aria-label': 'ถ่ายรูป', disabled: true, onclick: () => snap() });
    // 0.52 เต็มจอ: ระหว่างขออนุญาต/เปิดกล้อง (จอดำ 0.5–2 วิ) = วงหมุนกลางจอ · ภาพขึ้นหรือเปิดไม่ได้ = หาย
    const wait = h('div.ld-full', { role: 'status' }, spinner(), 'กำลังเปิดกล้อง…');
    video.addEventListener('playing', () => { wait.hidden = true; }, { once: true });
    const fallback = h('div.cam-fallback', { hidden: true },
      h('p', 'เปิดกล้องในแอปไม่ได้'),
      h('button.btn.primary', { type: 'button', id: 'cam-native', onclick: () => native(true) }, 'แตะเพื่อเปิดกล้อง'));
    const view = h('div.cam', { id: 'cam', role: 'dialog', 'aria-label': 'ถ่ายกระดาน · ใบงาน' },
      video,
      h('div.cam-top', h('span', 'ถ่ายกระดาน · ใบงาน')),
      wait,
      fallback,
      h('div.cam-bar',
        h('button.cam-side', { type: 'button', id: 'cam-cancel', onclick: () => finish(null) }, 'ยกเลิก'),
        shutter,
        h('button.cam-side', { type: 'button', id: 'cam-album', onclick: () => native(false) }, h('span', { html: ic('img') }), 'อัลบั้ม')));

    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    function finish(file) {
      if (done) return; done = true;
      stop(); view.remove();
      // ถอยประวัติที่ใส่ไว้ให้เสร็จก่อน แล้วค่อยเปิดกล่องเพิ่มงาน (กล่องใส่ประวัติของตัวเองต่อ)
      if (!history.state?.cam) return resolve(file);
      const t = setTimeout(go, 350);
      function go() { clearTimeout(t); removeEventListener('popstate', go); resolve(file); }
      addEventListener('popstate', go);
      dropBack('cam');
    }
    // แตะอัลบั้ม / กล้องของเครื่อง: เป็นการแตะของผู้ใช้ → ช่องเลือกไฟล์เปิดได้
    async function native(camera) {
      stop();
      const f = await pickImage({ camera });
      if (f || !camera) return f ? finish(f) : start();
    }
    function snap() {
      const w = video.videoWidth, hgt = video.videoHeight;
      if (!w || !hgt) return;
      const c = document.createElement('canvas'); c.width = w; c.height = hgt;
      c.getContext('2d').drawImage(video, 0, 0, w, hgt);
      navigator.vibrate?.(8);
      c.toBlob(b => finish(b ? new File([b], `board-${Date.now()}.jpg`, { type: 'image/jpeg' }) : null), 'image/jpeg', 0.92);
    }
    async function start() {
      if (done) return;
      fallback.hidden = true;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        if (done) return stop();
        video.srcObject = stream;
        await video.play().catch(() => {});
        shutter.disabled = false;
      } catch {
        stop(); shutter.disabled = true; fallback.hidden = false; wait.hidden = true;
      }
    }
    document.body.append(view);
    pushBack({ cam: 1 }); // ปุ่มย้อนกลับของ Android = ยกเลิก
    onBack(() => { if (done || !view.isConnected) return false; done = true; stop(); view.remove(); resolve(null); return true; });
    start();
  });
}
