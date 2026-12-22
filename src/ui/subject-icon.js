// ไอคอนประจำวิชา — ฟังก์ชันล้วน (ไม่แตะหน้าเว็บ) จึงทดสอบใน node ได้
/* ไอคอนประจำวิชา (0.9.9 · แบบ B ที่เจ้าของเลือก) — เดาจากชื่อวิชา · ไม่เจอ = ตัวอักษรแรกของชื่อ */
const SI = [
  [/ฟิสิก|phys/i, '<ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>'],
  [/เคมี|chem/i, '<path d="M9 3.5h6M10 3.5V9L5 18.3A1.5 1.5 0 006.3 20.5h11.4a1.5 1.5 0 001.3-2.2L14 9V3.5M7.4 15h9.2"/>'],
  [/ชีว|bio/i, '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19l8-8"/>'],
  [/คณิต|math/i, '<path d="M17 5H7l5.5 7L7 19h10"/>'],
  [/อังกฤษ|eng/i, '<text x="12" y="16.5" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="12" fill="currentColor" stroke="none">Aa</text>'],
  [/ภูมิศาสตร์|geog/i, '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'],
  [/ดาราศาสตร์|อวกาศ|วิทยาศาสตร์โลก|astro/i, '<circle cx="12" cy="12" r="5"/><path d="M7.4 14.2C4.7 16 3 17.6 3.5 18.5c.8 1.4 6.3-.4 11.6-3.5s8.2-6.6 7.4-8c-.5-.9-2.8-.6-5.8.5"/>'],
  [/ประวัติ|hist/i, '<path d="M4 9l8-5 8 5H4zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16M5 17h14"/>'],
  [/เศรษฐ|บัญชี|ธุรกิจ|การเงิน|econ|account/i, '<path d="M4 20h16M7 20v-6M12 20V9M17 20V5"/>'],
  [/การงาน|อาชีพ|งานช่าง|เทคโนโลยี|ออกแบบ/i, '<path d="M14.5 6.5a4 4 0 015-1.2l-2.7 2.7 1.7 1.7 2.2-2.2a4 4 0 01-5.2 4.6L8.3 19.3a1.8 1.8 0 01-2.6-2.6l7.2-7.2a4 4 0 011.6-3z"/>'],
  [/เกษตร|agri/i, '<path d="M12 21v-9M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.5 6.5-7 6.5zM12 15c0-3-2-5-6-5 0 3.5 2 5 6 5z"/>'],
  [/คหกรรม|อาหาร|cook/i, '<path d="M4 11h16l-1.2 7a2 2 0 01-2 1.7H7.2a2 2 0 01-2-1.7L4 11zM8 7.5c0-1.5 1.5-1.5 1.5-3M13 7.5c0-1.5 1.5-1.5 1.5-3"/>'],
  [/ลูกเสือ|เนตรนารี|ยุวกาชาด|scout/i, '<path d="M12 4L3 20h18L12 4zM12 11l-4 9M12 11l4 9M10.5 2.5L12 4l1.5-1.5"/>'],
  [/แนะแนว|โฮมรูม|guid/i, '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z"/>'],
  [/สุขศึกษา|health/i, '<path d="M12 20s-8-4.8-8-10.6A4.4 4.4 0 0112 7a4.4 4.4 0 018 2.4C20 15.2 12 20 12 20zM5 12.5h3.5l1.5-2.5 2.5 4.5 1.5-2H19"/>'],
  [/จีน|chinese/i, '<text x="12" y="16.8" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="13" fill="currentColor" stroke="none">中</text>'],
  [/ญี่ปุ่น|japan/i, '<text x="12" y="16.8" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="13" fill="currentColor" stroke="none">あ</text>'],
  [/เกาหลี|korea/i, '<text x="12" y="16.8" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="13" fill="currentColor" stroke="none">한</text>'],
  [/ฝรั่งเศส|french/i, '<text x="12" y="16.8" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="13" fill="currentColor" stroke="none">Fr</text>'],
  [/เยอรมัน|german/i, '<text x="12" y="16.8" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="13" fill="currentColor" stroke="none">De</text>'],
  [/วรรณ|liter|การอ่าน|ห้องสมุด/i, '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>'],
  [/^ไทย|ภาษาไทย|thai/i, '<text x="12" y="17.5" text-anchor="middle" font-family="Anuphan,sans-serif" font-weight="700" font-size="15" fill="currentColor" stroke="none">ก</text>'],
  [/สังคม|พลเมือง|ศาสนา|ประวัติ|soc|hist/i, '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.6" ry="8.5"/><path d="M3.5 12h17"/>'],
  [/คอม|วิทยาการ|comp|code/i, '<rect x="3.5" y="5" width="17" height="11" rx="2"/><path d="M9 20h6M12 16v4"/>'],
  [/วิทยาศาสตร์|วิทย์|\bsci/i, '<path d="M6 20.5h12M9 17.5h4.5M8 14.5l5.5-9.5M10 4l5 3M12.7 5.5l3.7 2.2-3.8 6.6-3.7-2.2zM15.5 11.5a5 5 0 01-1 9"/>'],
  [/ศิลป|art/i, '<path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 1.6-1 1.1-1.9-.6-1.1.1-2.3 1.4-2.3H17a3.5 3.5 0 003.5-3.5c0-5.3-3.8-9.3-8.5-9.3z"/><circle cx="8" cy="11" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10.5" r="1.2"/>'],
  [/ดนตรี|music/i, '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'],
  [/พละ|พลศึกษา|สุขศึกษา|กีฬา|pe\b/i, '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17M6 6c2.8 3 2.8 9 0 12M18 6c-2.8 3-2.8 9 0 12"/>'],
];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** ชื่อนี้เดาวิชาได้ไหม (ใช้ทำโลโก้ห้องอัตโนมัติ: ห้องติววิชาไหน ได้ไอคอนวิชานั้น) */
export const subjHit = name => SI.some(([re]) => re.test(String(name || '')));
export function subjIcon(s) {
  const name = (s && s.name) || '';
  const hit = SI.find(([re]) => re.test(name));
  const body = hit ? hit[1] : `<text x="12" y="18.5" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="21" fill="currentColor" stroke="none">${esc(name.trim().slice(0, 1) || '?')}</text>`;
  return `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
/* 0.87 โลโก้ประจำวิชา: ภาพขาวบนพื้นสีวิชา (ป้ายหน้างาน) · วิชาที่ไม่มีแบบเฉพาะ = ไอคอนเส้นชุดเดียวกับ subjIcon · var(--bc) = สีวิชา ใช้เจาะลายบนส่วนที่เป็นสีขาว */
const LOGO = [
  [/ฟิสิก|phys/i, '<g stroke-width="1.7"><ellipse cx="12" cy="12" rx="9.6" ry="3.7"/><ellipse cx="12" cy="12" rx="9.6" ry="3.7" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.6" ry="3.7" transform="rotate(120 12 12)"/></g><circle cx="12" cy="12" r="2.3" WW/>'],
  [/เคมี|chem/i, '<path d="M9 3h6M10 3v5.6L4.6 17.9A2.1 2.1 0 006.4 21h11.2a2.1 2.1 0 001.8-3.1L14 8.6V3"/><path d="M8 14h8l2.3 4a1 1 0 01-.9 1.5H6.6a1 1 0 01-.9-1.5L8 14z" WW/><circle cx="10.3" cy="17" r="1" BB/><circle cx="13.6" cy="15.9" r=".8" BB/>'],
  [/ชีว|bio/i, '<g stroke-width="2.1"><path d="M7.5 2.5c0 5.5 9 5.5 9 11 0 3.5-3 4.5-3 8M16.5 2.5c0 5.5-9 5.5-9 11 0 3.5 3 4.5 3 8"/></g><path d="M8.3 5h7.4M8.3 11.5h7.4M8 15h8" stroke-width="1.5"/>'],
  [/คณิต|math/i, '<g stroke-width="2.3"><path d="M6.8 3.8v6M3.8 6.8h6M14.5 6.8h6M4.7 14.9l4.3 4.3M9 14.9l-4.3 4.3M14.5 15.4h6M14.5 18.9h6"/></g>'],
  [/อังกฤษ|eng/i, 'BUB:Aa:9.5'],
  [/จีน|chinese/i, 'BUB:中:10'], [/ญี่ปุ่น|japan/i, 'BUB:あ:10'], [/เกาหลี|korea/i, 'BUB:한:10'], [/ฝรั่งเศส|french/i, 'BUB:Fr:9.5'], [/เยอรมัน|german/i, 'BUB:De:9.5'],
  [/^ไทย|ภาษาไทย|thai/i, '<path d="M6.5 2.5h11a2.5 2.5 0 012.5 2.5v14a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 19V5a2.5 2.5 0 012.5-2.5z" WW/><text x="12" y="16.8" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="14" BB>ก</text>'],
  [/ศิลป|art/i, '<path d="M12 2.8a9.2 9.2 0 100 18.4c1.5 0 2-1.2 1.4-2.3-.6-1.2.1-2.5 1.5-2.5h2.3a4 4 0 004-4c0-5.5-4.1-9.6-9.2-9.6z" WW/><circle cx="7.5" cy="11.5" r="1.5" BB/><circle cx="11" cy="7.3" r="1.5" BB/><circle cx="15.8" cy="8.3" r="1.5" BB/>'],
  [/ดนตรี|music/i, '<path d="M9 18V5.5l11-2.2V16" stroke-width="2.2"/><circle cx="6.4" cy="18" r="3" WW/><circle cx="17.4" cy="16" r="3" WW/>'],
  [/สุขศึกษา|health/i, '<path d="M12 21S3 15.8 3 9.3A5 5 0 0112 6.3a5 5 0 019 3C21 15.8 12 21 12 21z" WW/><path d="M5.5 12.5h3.2l1.5-2.8 2.5 5 1.5-2.2h4.3" stroke="var(--bc)" stroke-width="1.6"/>'],
];
const WHITE = 'fill="currentColor" stroke="none"', CUT = 'fill="var(--bc)" stroke="none"';
const bubble = (text, size) => `<path d="M5.5 3h13a3 3 0 013 3v8.5a3 3 0 01-3 3h-6L7.7 21.4c-.5.4-1.2.1-1.2-.6v-3.3h-1a3 3 0 01-3-3V6a3 3 0 013-3z" ${WHITE}/><text x="12" y="13.7" text-anchor="middle" font-family="Anuphan, sans-serif" font-weight="700" font-size="${size}" ${CUT}>${text}</text>`;
export function subjLogo(s) {
  const hit = LOGO.find(([re]) => re.test((s && s.name) || '')); if (!hit) return subjIcon(s);
  const [kind, text, size] = hit[1].split(':'), body = kind === 'BUB' ? bubble(text, size) : hit[1].replace(/WW/g, WHITE).replace(/BB/g, CUT);
  return `<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
