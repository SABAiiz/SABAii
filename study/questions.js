// คำถามของแบบสอบถาม · ใช้ร่วมกัน: หน้าตอบ (/study/) และหน้าผล (/hub/ › ความเห็น)
//   ห้ามเปลี่ยน id หรือคีย์ของตัวเลือก (คำตอบเก่าจะอ่านไม่ออก) · เลิกถาม = เอาออกจาก flow พอ
//   ภาพหน้าจอ: SHOTS_OUT=study/shots node scripts/landing-shots.cjs home,listen,timer,library,notebook,room (แอปเปลี่ยนหน้าตา = ถ่ายใหม่)

/** หน้าจอที่ให้ดู · bg = สีฉากหลัง */
export const SHOTS = [
  { id: 'home', name: 'หน้าหลัก', bg: '#D9C8FA' },
  { id: 'listen', name: 'พูดให้จด', bg: '#1450E0', dark: true },
  { id: 'timer', name: 'หน้างาน', bg: '#BFEBD0' },
  { id: 'library', name: 'คลัง', bg: '#FFC9A8' },
  { id: 'notebook', name: 'สมุด', bg: '#0B1B4D', dark: true },
  { id: 'room', name: 'ห้อง', bg: '#FFC4D8' },
];
/** คนใช้แอป = ชอบไหม · คนยังไม่ใช้ = อยากใช้ไหม (คีย์เดียวกัน) */
export const FEEL = { love: ['ชอบ', 'อยากใช้'], meh: ['เฉย ๆ', 'เฉย ๆ'], no: ['ไม่ชอบ', 'ไม่อยากใช้'], skip: ['ไม่เคยใช้'] };
export const WHY = { confuse: 'งง', busy: 'รก', ugly: 'ไม่สวย', need: 'ไม่จำเป็น' };

export const Q = [
  { id: 'uses', t: 'one', q: 'ใช้ SABAii อยู่ไหม', o: { now: 'ใช้อยู่', quit: 'เลิกแล้ว', never: 'ยังไม่เคย' }, bg: '#BFD6FF' },
  { id: 'quit', t: 'many', max: 2, q: 'ทำไมถึงเลิก', o: { forget: 'ลืมเปิด', hard: 'ใช้ยาก', slow: 'ช้า มีบั๊ก', friends: 'เพื่อนไม่ใช้', else: 'มีอย่างอื่นดีกว่า', nowork: 'งานไม่เยอะ' }, bg: '#FFC9A8', pic: 'timer' },
  { id: 'best', t: 'best', q: 'เก็บได้หน้าเดียว เลือกหน้าไหน', o: Object.fromEntries(SHOTS.map(s => [s.id, s.name])), bg: '#BFD6FF' },
  { id: 'miss', t: 'one', q: 'ถ้าพรุ่งนี้ SABAii หายไป', o: { very: 'เสียดายมาก', some: 'นิดหน่อย', no: 'เฉย ๆ' }, bg: '#D9C8FA' },
  { id: 'less', t: 'one', q: 'ใช้แล้วลืมส่งงานน้อยลงไหม', o: { lots: 'น้อยลงเยอะ', some: 'นิดหน่อย', same: 'เท่าเดิม', new: 'เพิ่งเริ่มใช้' }, bg: '#BFEBD0' },
  { id: 'annoy', t: 'many', max: 2, q: 'อะไรกวนใจสุด', o: { find: 'หาของไม่เจอ', slow: 'ช้า', bug: 'มีบั๊ก', remind: 'แจ้งเตือนมั่ว', type: 'จดยุ่งยาก', friends: 'เพื่อนไม่ใช้', none: 'ไม่มีเลย' }, bg: '#FFC9A8' },
  { id: 'wish', t: 'text', q: 'อยากให้แก้หรือเพิ่มอะไร', bg: '#FFC4D8' },
  { id: 'late', t: 'one', q: 'เดือนที่แล้วลืมส่งงานกี่ครั้ง', o: { n0: 'ไม่เคย', n2: '1–2 ครั้ง', n5: '3–5 ครั้ง', n6: 'มากกว่านั้น' }, bg: '#BFEBD0' },
  { id: 'pains', t: 'many', max: 3, q: 'เรื่องเรียน อะไรเหนื่อยสุด', o: { clash: 'งานชนกัน', forget: 'ลืมวันส่ง', order: 'ไม่รู้จะทำอะไรก่อน', delay: 'ผัดไปเรื่อย', lost: 'หาโน้ตไม่เจอ', exam: 'อ่านสอบไม่ทัน', group: 'งานกลุ่ม', slow: 'จดไม่ทัน' }, bg: '#FFC4D8' },
  { id: 'level', t: 'one', q: 'เรียนอยู่ชั้นไหน', o: { m13: 'ม.1–3', m46: 'ม.4–6', voc: 'ปวช. ปวส.', uni: 'มหาลัย', other: 'อื่น ๆ' }, bg: '#BFD6FF' },
  { id: 'wtp', t: 'one', q: 'ยอมจ่ายเดือนละเท่าไร', o: { w0: 'ไม่จ่าย', w29: 'ไม่เกิน 29 บาท', w49: '30–49 บาท', w99: '50–99 บาท', w100: '100 บาทขึ้นไป' }, bg: '#BFEBD0' },
  { id: 'contact', t: 'contact', q: 'ทักไปคุยต่อได้ไหม', bg: '#D9C8FA' },
];
export const isApp = (source, answers) => source === 'app' || answers?.uses === 'now';
/** ข้อที่คนนี้ต้องตอบ · เปิดจากในแอป = รู้อยู่แล้วว่าใช้ ไม่ต้องถาม */
export function flow(source, answers) {
  const app = isApp(source, answers), by = ids => ids.map(id => Q.find(q => q.id === id));
  return [...by([...(source === 'app' ? [] : ['uses']), ...(!app && answers?.uses === 'quit' ? ['quit'] : [])]),
    ...SHOTS.map(s => ({ id: 'shot-' + s.id, t: 'shot', shot: s.id, q: s.name, bg: s.bg, dark: s.dark })),
    ...by(app ? ['best', 'miss', 'less', 'annoy', 'wish', 'level', 'wtp', 'contact'] : ['best', 'late', 'pains', 'level', 'wtp', 'contact'])];
}
