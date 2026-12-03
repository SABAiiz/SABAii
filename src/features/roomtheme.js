// 0.42 ตกแต่งห้อง + คิวอาร์ของห้อง
//   เจ้าของ (3 ธ.ค.): "หน้าห้องตกแต่งพื้นหลังหรือธีมได้ ให้แล้วแต่ห้องเลย แถบด้านบน ๆ พอ ไม่ต้องด้านล่าง"
//                    "เปลี่ยนเชิญเพื่อนเป็นแชร์ qr code แล้ว qr code จะมีสีสวยเฉพาะตามพื้นหลังและ profile ห้องนั้น ๆ"
//   ธีมเก็บที่ rooms.theme (เหมือนกันทุกคนในห้อง · หัวห้อง/ผู้ดูแลเปลี่ยนได้ — room_set_theme) = { p: ชุดสี, photo: รูปของห้อง | null }
//   แต่ละชุดต่างกันที่ลายประจำตัว (ไม่ใช่แค่สี): เมฆ · พระอาทิตย์ · ใบไม้ · ประกาย · ดาว · กระดาษกราฟ · จุด · รูปของห้อง
//   คิวอาร์: สีจุดตามธีม · ตรงกลางเป็นไอคอนห้อง · พื้นการ์ดเป็นแถบห้องเดียวกัน · บันทึก/แชร์เป็นรูปได้ (วาดเองบน canvas)
import { h, ic, toast, openModal, closeModal, onBack, pushBack, dropBack } from '../ui/kit.js';
import { qrMatrix } from '../ui/qr.js';
import { toneOf } from '../domain/tone.js';
import { pickImage, prepareImage } from './images.js';

export const THEMES = {
  sky:   { name: 'ฟ้า',     a: '#7DB8FF', b: '#0A6CF1', ink: '#fff',    qr: '#0A4FB8', deep: '#08357A', deco: 'cloud' },
  peach: { name: 'พีช',     a: '#FFD9BF', b: '#FF8FA3', ink: '#5A1E2C', qr: '#C2405E', deep: '#7A2238', deco: 'sun' },
  mint:  { name: 'มิ้นต์',   a: '#D4F5E3', b: '#4CC392', ink: '#0E4A33', qr: '#12795A', deep: '#0B4533', deco: 'leaf' },
  grape: { name: 'องุ่น',   a: '#C3B2FF', b: '#6A43E8', ink: '#fff',    qr: '#5131C4', deep: '#2E1A7A', deco: 'spark' },
  night: { name: 'กลางคืน', a: '#2A3270', b: '#0E1638', ink: '#fff',    qr: '#1E2766', deep: '#0A1030', deco: 'star' },
  paper: { name: 'สมุด',    a: '#FFFDF6', b: '#FFF6DE', ink: '#1B2A55', qr: '#1B2A55', deep: '#2A3A66', deco: 'grid' },
  lemon: { name: 'มะนาว',   a: '#FFF3A3', b: '#FFD43B', ink: '#4A3B00', qr: '#8A6A00', deep: '#5C4700', deco: 'dot' },
};
export const DEFAULT_THEME = 'sky';
const KIND_ICON = { class: '🏫', club: '🎸', group: '👥' };

/** ธีมของห้อง · ยังไม่เคยตกแต่ง = null (หน้าห้องเหมือนเดิม) */
export function themeOf(room) {
  const t = room?.theme;
  if (!t || (!THEMES[t.p] && !t.photo)) return null;
  return { id: THEMES[t.p] ? t.p : DEFAULT_THEME, photo: t.photo || null, ...THEMES[THEMES[t.p] ? t.p : DEFAULT_THEME] };
}
/** สีคิวอาร์ของรูปห้อง (สีเด่นของรูป) — จำไว้ต่อรูป */
const photoTones = new Map();
function photoTone(url) {
  if (!photoTones.has(url)) photoTones.set(url, new Promise(res => {
    const im = new Image();
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32); res(toneOf(x.getImageData(0, 0, 32, 32).data)); } catch { res(null); } };
    im.onerror = () => res(null); im.src = url;
  }));
  return photoTones.get(url);
}

/** แถบบนของห้อง: คลาส + สไตล์ (ใส่ที่ section.rm-banner) */
export function bannerProps(room, photoUrl) {
  const t = themeOf(room);
  if (!t) return { cls: '', style: {} };
  const style = { '--ta': t.a, '--tb': t.b, '--tink': t.ink };
  if (t.photo && photoUrl) style['--tph'] = `url("${photoUrl}")`;
  return { cls: `.themed.th-${t.id}.deco-${t.deco}${t.photo ? '.has-ph' : ''}`, style };
}

/* ---------------------------------------------------------------- ตกแต่งห้อง */
/** deps: { photoUrl(path) → url | '', warm(path) → Promise, upload(blob, small) → path, save(preset, photo) → theme | null } */
export function themeSheet(room, deps) {
  const cur = themeOf(room);
  let pick = cur?.id || DEFAULT_THEME, photo = cur?.photo || null, localUrl = '';
  const preview = h('div.rt-preview');
  const paint = () => {
    const fake = { ...room, theme: { p: pick, photo } };
    const p = bannerProps(fake, localUrl || (photo && deps.photoUrl(photo)));
    preview.className = 'rt-preview' + p.cls.replace(/\./g, ' ');
    preview.removeAttribute('style'); Object.entries(p.style).forEach(([k, v]) => preview.style.setProperty(k, v));
    preview.replaceChildren(h('b', room.name), h('small', `${KIND_ICON[room.kind] || '🏫'} แถบบนของห้อง · ทุกคนในห้องเห็นเหมือนกัน`));
    grid.querySelectorAll('[data-theme]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.theme === pick)));
    phBtn.classList.toggle('on', !!photo);
    phBtn.querySelector('small').textContent = photo ? 'แตะเพื่อเปลี่ยนรูป' : 'รูปห้อง ทริป หรือรูปกลุ่ม';
    rmPh.hidden = !photo;
  };
  const grid = h('div.rt-grid', { role: 'radiogroup', 'aria-label': 'ชุดสีของห้อง' }, Object.entries(THEMES).map(([k, t]) =>
    h('button.rt-sw.deco-' + t.deco, { type: 'button', role: 'radio', 'data-theme': k, style: { '--ta': t.a, '--tb': t.b, '--tink': t.ink }, onclick: () => { pick = k; paint(); } }, h('span', t.name))));
  const phBtn = h('button.rt-photo', { type: 'button', onclick: async () => {
    const file = await pickImage(); if (!file) return;
    try {
      const p = await prepareImage(file, { withThumbnail: true });
      localUrl = p.url; paint();
      phBtn.disabled = true; phBtn.querySelector('b').textContent = 'กำลังอัปโหลด…';
      photo = await deps.upload(p.blob, p.thumbnail);
      phBtn.querySelector('b').textContent = 'ใช้รูปของห้อง';
    } catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'อัปโหลดรูปไม่สำเร็จ'); localUrl = ''; phBtn.querySelector('b').textContent = 'ใช้รูปของห้อง'; }
    finally { phBtn.disabled = false; paint(); }
  } }, h('span', { html: ic('camera') }), h('span', h('b', 'ใช้รูปของห้อง'), h('small', '')));
  const rmPh = h('button.linkbtn', { type: 'button', onclick: () => { photo = null; localUrl = ''; paint(); } }, 'เอารูปออก ใช้แค่สี');
  if (photo && !deps.photoUrl(photo)) deps.warm(photo).then(() => paint());
  paint();
  openModal({ title: '🎨 ตกแต่งห้อง', body: h('div.rt-box', preview, h('p.rm-grp', 'ชุดสี'), grid, phBtn, rmPh,
    h('p.muted', 'เปลี่ยนแค่แถบด้านบนของห้องกับสีคิวอาร์ชวนเพื่อน · หัวห้องกับผู้ดูแลเปลี่ยนได้')),
    foot: h('button.btn.primary', { id: 'rt-save', onclick: async () => { if (await deps.save(pick, photo)) { closeModal(); toast('ตกแต่งห้องแล้ว · ทุกคนในห้องเห็นเหมือนกัน'); } } }, 'ใช้แบบนี้') });
}

/* ---------------------------------------------------------------- คิวอาร์ของห้อง */
function qrPath(m, q = 0) {
  let d = '';
  const n = m.length, c = (n - 1) / 2, hole = Math.ceil(n * .09); // เว้นกลางไว้ใส่ไอคอนห้อง
  const finder = (x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!m[y][x] || finder(x, y) || (Math.abs(x - c) <= hole && Math.abs(y - c) <= hole)) continue;
    d += `M${x + q + .25} ${y + q + .05}h.5a.2 .2 0 0 1 .2 .2v.5a.2 .2 0 0 1-.2 .2h-.5a.2 .2 0 0 1-.2-.2v-.5a.2 .2 0 0 1 .2-.2z`; // สี่เหลี่ยมมุมมน (จุดกลมสแกนพลาดบ่อย — ทดสอบด้วยตัวอ่านคิวอาร์แล้ว)
  }
  return d;
}
/** คิวอาร์สีตามธีม: จุดมุมมน · มุมสามมุมโค้ง · ไอคอนห้องตรงกลาง */
export function qrArt(text, color, icon) {
  const m = qrMatrix(text), n = m.length, q = 4, s = n + q * 2; // ขอบขาว 4 ช่องตามมาตรฐาน
  const eye = (x, y) => `<rect x="${x + q + .5}" y="${y + q + .5}" width="6" height="6" rx="1.8" fill="none" stroke="${color}" stroke-width="1"/><rect x="${x + q + 2}" y="${y + q + 2}" width="3" height="3" rx=".9" fill="${color}"/>`;
  const box = Math.ceil(n * .09) * 2 + 1, b0 = q + (n - box) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" role="img" aria-label="คิวอาร์โค้ดเข้าห้อง"><rect width="100%" height="100%" fill="#fff"/><path d="${qrPath(m, q)}" fill="${color}"/>${eye(0, 0)}${eye(n - 7, 0)}${eye(0, n - 7)}<rect x="${b0 + .3}" y="${b0 + .3}" width="${box - .6}" height="${box - .6}" rx="${box * .28}" fill="${color}"/><text x="${s / 2}" y="${s / 2}" font-size="${box * .62}" text-anchor="middle" dominant-baseline="central">${icon}</text></svg>`;
}

let backReady = false, openBox = null;
/** หน้าคิวอาร์เต็มจอ (แทนกล่อง "ชวน" เดิม) · deps: { link, msg, photoUrl, warm, members, canEdit, decorate() } */
export function qrSheet(room, deps) {
  const t = themeOf(room) || { id: DEFAULT_THEME, ...THEMES[DEFAULT_THEME], photo: null };
  const icon = KIND_ICON[room.kind] || '🏫';
  let color = t.qr;
  const art = h('div.qr-art');
  const drawArt = () => { art.innerHTML = qrArt(deps.link, color, icon); };
  const bg = h('div.qr-bg' + (t.photo ? '.has-ph' : '') + '.deco-' + t.deco, { style: { '--ta': t.a, '--tb': t.b, '--tdeep': t.deep } });
  const setPhoto = url => { if (!url) return; bg.style.setProperty('--tph', `url("${url}")`); photoTone(url).then(c => { if (c) { color = c; drawArt(); bg.style.setProperty('--tdeep', c); } }); };
  if (t.photo) { const u = deps.photoUrl(t.photo); if (u) setPhoto(u); else deps.warm(t.photo).then(() => setPhoto(deps.photoUrl(t.photo))); }
  drawArt();
  let open = true;
  const close = (fromBack = false) => { if (!open) return; open = false; box.classList.remove('in'); setTimeout(() => box.remove(), 220); removeEventListener('keydown', esc); if (!fromBack) dropBack('qr'); };
  const esc = e => { if (e.key === 'Escape') { openBox = null; close(); } };
  const btn = (cls, attrs, icn, label) => h('button.qr-btn' + cls, attrs, h('span', { html: icn }), label);
  const box = h('div.qr-full', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'คิวอาร์ชวนเพื่อนเข้าห้อง ' + room.name, style: { '--tink': t.ink } },
    bg,
    h('button.qr-x', { 'aria-label': 'ปิด', onclick: () => { openBox = null; close(); }, html: ic('close') }),
    h('div.qr-body',
      h('div.qr-card', art),
      h('h2.qr-name', room.name),
      h('p.qr-sub', `${icon} ${({ class: 'ห้องเรียน', club: 'ชมรม', group: 'กลุ่ม' })[room.kind] || 'ห้องเรียน'} · ${deps.members} คน · สแกนเข้าห้องใน SABAii`),
      h('div.qr-code', { 'aria-label': 'รหัสห้อง ' + room.code.split('').join(' ') }, room.code.split('').map(ch => h('span', ch))),
      h('div.qr-acts',
        btn('.p', { id: 'qr-share', onclick: () => shareImage(room, t, color, icon, deps, bg) }, ic('share'), 'แชร์รูปคิวอาร์'),
        h('a.qr-btn', { href: 'https://line.me/R/share?text=' + encodeURIComponent(deps.msg), target: '_blank', rel: 'noopener' }, h('span.qr-line', 'LINE'), 'ส่ง LINE'),
        btn('', { onclick: async () => { try { await navigator.clipboard.writeText(deps.link); toast('คัดลอกลิงก์เข้าห้องแล้ว'); } catch { toast('คัดลอกไม่ได้ ให้เพื่อนสแกนคิวอาร์แทน'); } } }, ic('link'), 'คัดลอกลิงก์')),
      deps.canEdit ? h('button.qr-deco', { onclick: () => { openBox = null; close(); setTimeout(deps.decorate, 240); } }, '🎨 เปลี่ยนสีห้อง / ใส่รูปห้อง') : ''));
  document.body.append(box);
  addEventListener('keydown', esc);
  pushBack({ qr: 1 }); // ปุ่มย้อนกลับของเครื่อง = ปิดคิวอาร์
  if (!backReady) { backReady = true; onBack(() => { if (!openBox) return false; openBox(); return true; }); }
  openBox = () => { openBox = null; close(true); };
  requestAnimationFrame(() => box.classList.add('in'));
  return box;
}

/* ---- วาดการ์ดคิวอาร์เป็นรูป (1080×1500) แล้วแชร์/บันทึก ---- */
async function shareImage(room, t, color, icon, deps, bg) {
  const W = 1080, H = 1500, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const deep = bg.style.getPropertyValue('--tdeep') || t.deep;
  // พื้น: แถบห้องด้านบน ไล่ลงสีเข้มของธีม
  let g = x.createLinearGradient(0, 0, W, 640); g.addColorStop(0, t.a); g.addColorStop(1, t.b);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const ph = t.photo && deps.photoUrl(t.photo);
  if (ph) {
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = ph; });
      const k = Math.max(W / im.width, 760 / im.height);
      x.save(); x.filter = 'blur(2px)'; x.drawImage(im, (W - im.width * k) / 2, 0, im.width * k, im.height * k); x.restore();
    } catch {}
  }
  g = x.createLinearGradient(0, 380, 0, 900); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, deep);
  x.fillStyle = g; x.fillRect(0, 380, W, 520); x.fillStyle = deep; x.fillRect(0, 899, W, H - 899);
  // การ์ดขาว + คิวอาร์
  const cs = 600, cx = (W - cs) / 2, cy = 260;
  x.save(); x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 50; x.shadowOffsetY = 18; x.fillStyle = '#fff'; round(x, cx, cy, cs, cs, 70); x.fill(); x.restore();
  const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrArt(deps.link, color, '')); });
  if (img) x.drawImage(img, cx + 40, cy + 40, cs - 80, cs - 80);
  x.font = '110px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(icon, W / 2, cy + cs / 2 + 6);
  // ชื่อห้อง · คำชวน · รหัส
  x.fillStyle = '#fff'; x.font = '800 92px Anuphan, "Noto Sans Thai", sans-serif'; x.fillText(room.name.slice(0, 22), W / 2, 1000);
  x.fillStyle = 'rgba(255,255,255,.82)'; x.font = '600 44px Anuphan, "Noto Sans Thai", sans-serif'; x.fillText('สแกนเพื่อเข้าห้องใน SABAii', W / 2, 1100);
  x.font = '800 64px Inter, sans-serif'; x.fillStyle = '#fff';
  const chs = room.code.split(''), bw = 96, gap = 16, x0 = (W - (chs.length * bw + (chs.length - 1) * gap)) / 2;
  chs.forEach((ch, i) => { x.fillStyle = 'rgba(255,255,255,.16)'; round(x, x0 + i * (bw + gap), 1190, bw, 120, 26); x.fill(); x.fillStyle = '#fff'; x.fillText(ch, x0 + i * (bw + gap) + bw / 2, 1253); });
  x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '600 36px Inter, sans-serif'; x.fillText('sabaii.app', W / 2, 1420);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) return toast('ทำรูปไม่สำเร็จ');
  const file = new File([blob], `SABAii-${room.code}.png`, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: deps.msg }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: file.name }); document.body.append(a); a.click(); a.remove();
  toast('บันทึกรูปคิวอาร์แล้ว · ส่งให้เพื่อนในกลุ่มได้เลย');
}
function round(x, l, t, w, hh, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + hh, r); x.arcTo(l + w, t + hh, l, t + hh, r); x.arcTo(l, t + hh, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
