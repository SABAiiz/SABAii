// 0.99.82 หน้าโน้ตของงานที่ยังไม่มีโน้ต = คำสั่งครูตัวใหญ่ ขีดไฮไลต์สีวิชาตรงที่ต้องรู้ · ไฟล์แนบเป็นแผ่นกระดาษโผล่จากหลังแผ่นงาน แตะเปิดได้
//   เจ้าของตีตก: สมุด 3 มิติแบบหน้าแชร์ ("เอาแบบง่าย ๆ") · ไล่สี เบลอ ไอคอนยักษ์จาง ๆ ("ดู AI เกิน")
import { tr } from '../i18n.js';
import { h, ic } from '../ui/kit.js';
import { subj } from './shared.js';
import { taskCover, coverGone, filesOf, fileKind, openFile } from './brief.js';
import { highlight, tidyLinks, inkOf } from '../domain/highlight.js';

const made = new Map(); // id → { key, el } · หน้าโน้ตวาดใหม่บ่อย ใช้ชิ้นเดิมต่อ รูปจะได้ไม่กะพริบ
const row = (t, f, m) => { const [icon, label, color] = fileKind(f); return h('button.nc-file' + (m ? '.m' : ''), { type: 'button', style: { '--c': color }, onclick: () => openFile(f) }, h('i', { html: ic(icon) }), h('span', h('b', f.n), h('small', label))); };

export function noteCard(t, add) {
  const s = subj(t.subject_id), c = taskCover(t), files = filesOf(t), say = (t.description || '').trim() || t.title, text = tidyLinks(say).replace(/\n{2,}/g, '\n'), size = Math.max(text.length, text.split('\n').length * 19); // หลายบรรทัดสั้น ๆ ก็กินที่เท่าข้อความยาว
  const key = JSON.stringify([text, s.color, c?.src, files.map(f => f.u)]), old = made.get(t.id); if (old?.key === key) return old.el;
  const f = c?.file || files[0], more = files.length - 1;
  const els = highlight(text).map(([x, on]) => on ? h('mark' + (x.length < 17 ? '.one' : ''), x) : x), foot = h('div.nc-foot');
  const el = h('div.ncard', { style: { '--nc': s.id ? inkOf(s.color) : '#0A6CF1' } },
    h('div.nc-say' + (size > 90 ? '.long' : size > 34 ? '.mid' : ''), els),
    h('div.nemp-btns', h('button.nemp-1', { type: 'button', onclick: () => add(t.id, 'camera'), html: ic('camera') + tr`ถ่ายรูป` }), h('button.nemp-2', { type: 'button', onclick: () => add(t.id, 'text'), html: ic('text') + tr`จดโน้ต` })), foot);
  const plain = () => foot.replaceChildren(f ? row(t, f, more > 0) : '', f && more > 0 ? h('a.nc-more', { href: '#/task/' + t.id }, tr`อีก ${more} ไฟล์`) : '');
  if (c && f) {
    const im = h('img', { alt: '', referrerpolicy: 'no-referrer', decoding: 'async' }), kind = fileKind(f)[0];
    im.onload = () => { if (im.naturalWidth < 121) return im.onerror(); el.classList.add('art', im.naturalWidth > im.naturalHeight * 1.15 ? 'wide' : 'tall'); };
    im.onerror = () => { el.classList.remove('art'); coverGone(c); plain(); };
    foot.replaceChildren(h('button.nc-art', { type: 'button', 'aria-label': tr`เปิด ${f.n}`, onclick: () => openFile(f) }, im, kind === 'play' ? h('i.nc-play', { html: ic('play') }) : ''),
      more > 0 ? h('a.nc-more', { href: '#/task/' + t.id }, tr`อีก ${more} ไฟล์`) : '');
    im.src = c.src;
  } else plain();
  made.set(t.id, { key, el }); return el;
}
/** งานที่ไม่อยู่ในหน้าโน้ตแล้ว = ทิ้งใบเก่า */
export const pruneCards = ids => { const live = new Set(ids); for (const id of made.keys()) if (!live.has(id)) made.delete(id); };
