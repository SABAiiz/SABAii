// กล้องในแอป · 0.34 ใช้เฉพาะเปิดจากปุ่มลัดบนไอคอน · 0.57.21 เจ้าของ: "ให้ถ่ายรูปในแอปเลย" → ทุกปุ่มถ่ายรูปใช้หน้านี้ (ไม่เด้งไปแอปกล้องของเครื่อง)
//   เห็นภาพเต็มเฟรมตามที่จะได้จริง (ไม่ครอปตามจอ) · ซูม (แตะ 1× 2× / ถ่างนิ้ว) · ไฟฉาย · สลับกล้อง · ถ่ายแล้วดูก่อนใช้ ถ่ายใหม่ได้
//   เปิดไม่ได้ (ไม่ให้สิทธิ์ / ไม่มีกล้อง / แอปอื่นใช้อยู่) → บอกเหตุผล + กล้องของเครื่องหรืออัลบั้มแทน
import { tr } from '../i18n.js';
import { h, ic, onBack, pushBack, dropBack, spinner, leave } from '../ui/kit.js';
import { pickImage, pickImages } from './images.js';

const svg = d => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FLASH = svg('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'), FLIP = svg('<path d="M4 11a8 8 0 0113.7-5.2L20 8M20 3.5V8h-4.5M20 13a8 8 0 01-13.7 5.2L4 16M4 20.5V16h4.5"/>');
const WHY = {
  NotAllowedError: [tr`ยังไม่ได้อนุญาตให้ใช้กล้อง`, tr`แตะไอคอนแม่กุญแจหน้าช่องที่อยู่เว็บ หรือไปที่ตั้งค่าของเครื่อง เปิดสิทธิ์กล้องให้ SABAii แล้วลองอีกครั้ง`],
  NotFoundError: [tr`ไม่พบกล้องในเครื่องนี้`, tr`เลือกรูปจากเครื่องแทนได้เลย`],
  NotReadableError: [tr`กล้องถูกแอปอื่นใช้อยู่`, tr`ปิดแอปที่ใช้กล้องอยู่ แล้วลองอีกครั้ง`],
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let cancelCam = null; // กล้องที่เปิดอยู่ (ปุ่มย้อนกลับของเครื่อง = ยกเลิก)
onBack(() => { if (!cancelCam) return false; cancelCam(); return true; });

/** เปิดกล้องเต็มจอ → คืนไฟล์รูป (File) หรือ null ถ้ายกเลิก · many = ปุ่มอัลบั้มเลือกได้หลายรูป (คืนเป็น [File]) */
export function liveCamera({ front = false, many = false } = {}) { // front = เริ่มที่กล้องหน้า (รูปโปรไฟล์)
  cancelCam?.();
  return new Promise(resolve => {
    let stream = null, track = null, done = false, turn = 0, facing = front ? 'user' : 'environment', torch = false, zoom = 1, hw = null, shot = null, shotUrl = '';
    const prevFocus = document.activeElement;
    const btn = (id, label, html, fn, cls = '') => h('button.cm-b' + cls, { type: 'button', id, 'aria-label': label, html, onclick: fn });
    const video = h('video.cam-video', { autoplay: true, muted: true, playsinline: true }); video.muted = true; video.playsInline = true;
    const flashB = btn('cam-flash', tr`ไฟฉาย`, FLASH, () => setTorch(!torch)), flipB = btn('cam-flip', tr`สลับกล้องหน้า/หลัง`, FLIP, () => { facing = facing === 'user' ? 'environment' : 'user'; start(); });
    const shutter = h('button.cm-shut', { type: 'button', id: 'cam-shut', 'aria-label': tr`ถ่ายรูป`, disabled: true, onclick: () => snap() }, h('i'));
    const zooms = h('div.cm-zoom', { role: 'group', 'aria-label': tr`ซูม` }, [1, 2, 3].map(z => h('button', { type: 'button', 'data-z': z, onclick: () => setZoom(z) }, z + '×')));
    const wait = h('div.cm-wait', { role: 'status' }, spinner(), tr`กำลังเปิดกล้อง…`);
    const whyB = h('b'), whyS = h('p');
    const fallback = h('div.cm-no', { hidden: true }, h('span', { 'aria-hidden': 'true', html: ic('camera') }), whyB, whyS,
      h('button.btn.primary', { type: 'button', onclick: () => start() }, tr`ลองอีกครั้ง`),
      h('button.btn.ghost', { type: 'button', id: 'cam-native', onclick: () => native(true) }, tr`เปิดกล้องของเครื่อง`));
    const still = h('img.cm-still', { alt: tr`รูปที่เพิ่งถ่าย`, hidden: true });
    const frame = h('div.cm-frame', video, h('div.cm-mark', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), still);
    const view = h('div', { id: 'cam', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`ถ่ายรูป` },
      h('div.cm-top', btn('cam-cancel', tr`ปิดกล้อง`, ic('close'), () => finish(null)), h('b', tr`ถ่ายรูป`), flashB),
      h('div.cm-stage', frame, wait, fallback),
      h('div.cm-live', zooms, h('div.cm-bar', h('button.cm-b.cm-alb', { type: 'button', id: 'cam-album', onclick: () => native(false) }, h('span', { html: ic('img') }), tr`อัลบั้ม`), shutter, flipB)),
      h('div.cm-done', h('button.btn.ghost', { type: 'button', id: 'cam-again', onclick: () => again() }, tr`ถ่ายใหม่`), h('button.btn.primary', { type: 'button', id: 'cam-use', onclick: () => finish(shot) }, tr`ใช้รูปนี้`)));

    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = track = null; if (!done) video.srcObject = null; }; // ตอนปิด: ค้างเฟรมสุดท้ายไว้ระหว่างจาง
    const close = () => {
      done = true; cancelCam = null; stop(); if (shotUrl) setTimeout(() => URL.revokeObjectURL(shotUrl), 400);
      leave(view); removeEventListener('keydown', onKey, true); document.removeEventListener('visibilitychange', onHide);
      prevFocus?.focus?.({ preventScroll: true });
    };
    function finish(file) {
      if (done) return;
      close();
      // ถอยประวัติที่ใส่ไว้ให้เสร็จก่อน แล้วค่อยเปิดกล่องเพิ่มงาน (กล่องใส่ประวัติของตัวเองต่อ)
      if (!history.state?.cam) return resolve(file);
      const t = setTimeout(go, 350);
      function go() { clearTimeout(t); removeEventListener('popstate', go); resolve(file); }
      addEventListener('popstate', go);
      dropBack('cam');
    }
    // แตะอัลบั้ม / กล้องของเครื่อง: เป็นการแตะของผู้ใช้ → ช่องเลือกไฟล์เปิดได้
    async function native(camera) {
      turn++; stop();
      const got = many && !camera ? await pickImages() : [await pickImage({ camera })].filter(Boolean);
      if (done) return;
      if (got.length) return finish(got.length > 1 ? got : got[0]);
      if (fallback.hidden) start();
    }
    const caps = () => { try { return track?.getCapabilities?.() || {}; } catch { return {}; } };
    const maxZoom = () => hw ? Math.min(hw.max, 8) : 4; // กล้องซูมเองได้ = ใช้ของกล้อง (คมกว่า) · ไม่ได้ = ขยายภาพ
    const digital = () => hw ? 1 : zoom;
    function setZoom(z) {
      zoom = clamp(z, 1, maxZoom());
      if (hw) track?.applyConstraints({ advanced: [{ zoom: clamp(zoom, hw.min, hw.max) }] }).catch(() => {});
      video.style.transform = `${facing === 'user' ? 'scaleX(-1) ' : ''}scale(${digital()})`;
      for (const b of zooms.children) b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.z - zoom) < .25));
    }
    async function setTorch(on) {
      try { await track.applyConstraints({ advanced: [{ torch: on }] }); torch = on; } catch { torch = false; }
      flashB.setAttribute('aria-pressed', String(torch));
    }
    const fit = () => { if (video.videoWidth) frame.style.setProperty('--ar', (video.videoWidth / video.videoHeight).toFixed(4)); };
    video.addEventListener('resize', fit);
    const mode = m => { view.dataset.mode = m; }; // wait · live · no · done
    async function start() {
      if (done) return;
      const me = ++turn; stop(); mode('wait'); shutter.disabled = true; wait.hidden = false; fallback.hidden = true; flashB.hidden = flipB.hidden = true; torch = false;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NotFoundError' });
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        if (done || me !== turn) return s.getTracks().forEach(t => t.stop()); // ปิด/สลับกล้องไประหว่างรอสิทธิ์
        stream = s; track = s.getVideoTracks()[0]; video.srcObject = s;
        track.onended = () => { if (!done && me === turn) start(); };
        await video.play().catch(() => {});
        if (done || me !== turn) return;
        const c = caps(); hw = c.zoom?.max > 1 ? c.zoom : null;
        flashB.hidden = !c.torch; flashB.setAttribute('aria-pressed', 'false');
        fit(); setZoom(1); wait.hidden = true; mode('live'); shutter.disabled = false; shutter.focus({ preventScroll: true });
        navigator.mediaDevices.enumerateDevices?.().then(l => { if (me === turn) flipB.hidden = l.filter(d => d.kind === 'videoinput').length < 2; }).catch(() => {});
      } catch (e) {
        if (done || me !== turn) return;
        stop(); wait.hidden = true; mode('no'); fallback.hidden = false;
        const [t, s] = WHY[e?.name] || [tr`เปิดกล้องไม่ได้`, tr`ลองอีกครั้ง หรือใช้กล้องของเครื่องแทน`]; whyB.textContent = t; whyS.textContent = s;
      }
    }
    function snap() {
      const W = video.videoWidth, H = video.videoHeight;
      if (!W || !H || shutter.disabled) return;
      shutter.disabled = true;
      const k = 1 / digital(), w = Math.round(W * k), hh = Math.round(H * k), c = document.createElement('canvas'); c.width = w; c.height = hh;
      c.getContext('2d').drawImage(video, (W - w) / 2, (H - hh) / 2, w, hh, 0, 0, w, hh); // กล้องหน้าเห็นกลับด้านบนจอ แต่รูปที่ได้ไม่กลับ (อ่านตัวหนังสือได้)
      navigator.vibrate?.(8); frame.classList.remove('snap'); void frame.offsetWidth; frame.classList.add('snap');
      c.toBlob(b => {
        if (done) return;
        if (!b) { shutter.disabled = false; return; }
        shot = new File([b], `board-${Date.now()}.jpg`, { type: 'image/jpeg' }); shotUrl = URL.createObjectURL(b);
        still.src = shotUrl; still.hidden = false; video.pause(); if (torch) setTorch(false);
        mode('done'); view.querySelector('#cam-use').focus({ preventScroll: true });
      }, 'image/jpeg', .92);
    }
    function again() {
      URL.revokeObjectURL(shotUrl); shot = null; shotUrl = ''; still.hidden = true; still.removeAttribute('src');
      if (track?.readyState !== 'live') return start();
      video.play().catch(() => {}); mode('live'); shutter.disabled = false; shutter.focus({ preventScroll: true });
    }
    // ถ่างสองนิ้ว = ซูม
    const pts = new Map(); let d0 = 0, z0 = 1;
    const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    frame.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { d0 = gap(); z0 = zoom; } });
    frame.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && d0 && view.dataset.mode === 'live') setZoom(z0 * gap() / d0); });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) frame.addEventListener(n, e => { pts.delete(e.pointerId); d0 = 0; });
    // Esc = ปิดกล้องอย่างเดียว (ไม่ปิดแผ่นที่อยู่ข้างหลัง) · Tab วนอยู่ในกล้อง
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); finish(null); return; }
      if (e.key !== 'Tab') return;
      const f = [...view.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent), i = f.indexOf(document.activeElement);
      e.preventDefault(); e.stopPropagation(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length]?.focus();
    };
    // ออกไปแอปอื่น = ปล่อยกล้อง (ไฟกล้องดับ) · กลับมา = เปิดใหม่
    const onHide = () => { if (document.hidden) { if (view.dataset.mode === 'live') { turn++; stop(); } } else if (view.dataset.mode === 'live' && !stream) start(); };

    addEventListener('keydown', onKey, true); document.addEventListener('visibilitychange', onHide);
    document.body.append(view);
    pushBack({ cam: 1 }); // ปุ่มย้อนกลับของ Android = ยกเลิก
    cancelCam = () => { if (done) return; close(); resolve(null); };
    start();
  });
}
