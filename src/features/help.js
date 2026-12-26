// 0.99.71 แจ้งปัญหา: อีเมลถึงผู้ดูแล (ที่อยู่เดียวกับหน้านโยบาย) · ใช้ทั้งในตั้งค่าและหน้าเปิดข้อมูลไม่ได้
//   ใส่รุ่นแอปกับชนิดเครื่องให้ในจดหมาย ผู้ใช้เห็นและลบได้ก่อนส่ง · ไม่ใส่งานหรือชื่อบัญชี
import { tr } from '../i18n.js';
import { h, openModal, copyText, toast } from '../ui/kit.js';

export const HELP_MAIL = 'brutalprojectee@gmail.com';
export function helpLink(error = '') {
  const body = [tr`เล่าว่าเกิดอะไรขึ้น:`, '', '', '---', 'SABAii ' + (globalThis.SABAII_VERSION || ''), navigator.userAgent, error].filter((x, i) => i < 6 || x).join('\n');
  return `mailto:${HELP_MAIL}?subject=${encodeURIComponent(tr`แจ้งปัญหา SABAii`)}&body=${encodeURIComponent(body)}`;
}
export function helpSheet() {
  openModal({ title: tr`แจ้งปัญหา`, body: h('div', h('p.muted', tr`ส่งอีเมลมาที่`), h('p.help-mail', HELP_MAIL)),
    foot: [
      h('button.btn.ghost', { type: 'button', onclick: async e => { if (!await copyText(HELP_MAIL, e.currentTarget)) toast(tr`คัดลอกไม่ได้ กดค้างที่อีเมลแทน`); } }, tr`คัดลอกอีเมล`),
      h('a.btn.primary', { href: helpLink() }, tr`เขียนอีเมล`)] });
}
