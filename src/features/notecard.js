// 0.99.81 หน้าโน้ตของงานที่ยังไม่มีโน้ต (เจ้าของ: "พยายามทุกงานมีโน้ตหมด ถ้าเขาไม่เพิ่มรูปก็เป็นรูปปกลิ้ง" · "ไม่ต้องเหมือนแชร์ เอาแบบง่าย ๆ มีรูป ด้านล่างตามสีให้มันเข้ากัน เบลอ ๆ")
//   มีปกจากไฟล์แนบ (brief.js) = รูปอยู่บน แล้วจางลงไปหารูปเดียวกันที่เบลอ (สีเข้ากันเองทุกรูป ไม่ต้องอ่านพิกเซล ซึ่งรูปข้ามโดเมนอ่านไม่ได้)
//   ภาพแนวตั้ง (ใบงาน เอกสาร) = แผ่นกระดาษวางบนพื้นสีวิชา (พื้นขาวเบลอแล้วเป็นเทาขุ่น)
//   ไม่มีรูป = พื้นไล่สีวิชากับไอคอนวิชาตัวใหญ่จาง ๆ
import { h, nameOf, ic, subjLogo } from '../ui/kit.js';
import { subj } from './shared.js';
import { taskCover, coverGone } from './brief.js';
import { cardHead, dueLine, toneFrom } from '../domain/slip.js';

const made = new Map(); // id → { key, el } · หน้าโน้ตวาดใหม่บ่อย ใช้ชิ้นเดิมต่อ รูปจะได้ไม่กะพริบ

export function noteCard(t) {
  const s = subj(t.subject_id), name = nameOf(s), { head } = cardHead(t, name), when = dueLine(t, head), c = taskCover(t), [bg, on] = toneFrom(s.id ? s.color : ''), key = JSON.stringify([head, when, bg, name, c?.src]);
  const old = made.get(t.id); if (old?.key === key) return old.el;
  const art = c && h('img.nc-im', { src: c.src, alt: '', referrerpolicy: 'no-referrer', decoding: 'async' }), blur = c && h('img.nc-bg', { src: c.src, alt: '', referrerpolicy: 'no-referrer', decoding: 'async' });
  const el = h('div.ncard' + (on === '#FFFFFF' ? '' : '.lt'), { style: { '--nc': bg, '--nc-on': on } },
    h('span.nc-ic', { 'aria-hidden': 'true', html: s.id ? subjLogo({ name }) : ic('edit') }), blur || '', art || '',
    h('div.nc-tx', h('b', head), when ? h('span', when) : ''));
  if (art) {
    art.onload = () => { if (art.naturalWidth < 121) return art.onerror(); const wide = art.naturalWidth > art.naturalHeight * 1.15; el.classList.add(wide ? 'pic' : 'doc'); if (!wide) blur.remove(); };
    art.onerror = () => { art.remove(); blur.remove(); coverGone(c); };
  }
  made.set(t.id, { key, el }); return el;
}
/** งานที่ไม่อยู่ในหน้าโน้ตแล้ว = ทิ้งใบเก่า */
export const pruneCards = ids => { const live = new Set(ids); for (const id of made.keys()) if (!live.has(id)) made.delete(id); };
