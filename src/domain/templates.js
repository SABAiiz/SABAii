// 0.18 แม่แบบหน้า + สติกเกอร์ — ฟังก์ชันล้วน ไม่แตะ DOM/ที่เก็บข้อมูล (เทสต์ได้ใน Node)
// แม่แบบ = ชิ้นงานชุดหนึ่ง (รูปทรง/ข้อความ/เส้นเชื่อม) ที่แตะแก้ได้ทุกชิ้น · สร้าง id ใหม่ทุกครั้งที่ใช้
// สติกเกอร์ = ข้อความอีโมจิตัวใหญ่ → ย้าย/ย่อขยาย/หมุน/ลบได้เหมือนข้อความทั่วไป ไม่ต้องมีชนิดชิ้นใหม่
import { tr } from '../i18n.js';
import { PAGE_W, pid, anchorOf } from './pages.js';

const INK = '#0B1B4D', BLUE = '#0A6CF1', RED = '#E45465', GREEN = '#16B76A', AMBER = '#F4A340', VIOLET = '#8B5CF6';

/** รูปทรงมีป้ายข้อความ: v = ข้อความที่แตะแก้ได้ */
const box = (k, x, y, w, h, v, c = BLUE, f = 'tint', s = 34) => ({ id: pid('h'), k, x, y, w, h, r: 0, c, f, sw: f === 'solid' ? 0 : 3, v, s });
const text = (x, y, v, s = 40, c = INK, w = PAGE_W - 2 * x) => ({ id: pid('t'), x, y, w, s, c, v });
/** เส้นเชื่อมติดรูปทรง (ย้ายรูปแล้วเส้นตาม) */
const link = (a, sa, b, sb, c = '#69778F', hd = 1, st = 'straight') => {
  const pa = anchorOf(a, sa), pb = anchorOf(b, sb);
  return { id: pid('l'), a: { x: pa.x, y: pa.y, to: a.id, side: sa }, b: { x: pb.x, y: pb.y, to: b.id, side: sb }, c, w: 4, hd, st };
};
const rule = (x0, y0, x1, y1, c = '#C9D1DE') => ({ id: pid('l'), a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, c, w: 4, hd: 0, st: 'straight' });

const summary = () => ({
  texts: [text(60, 70, tr`สรุปบทเรียน · ชื่อบท`, 56)],
  shapes: [
    box('round', 60, 190, 880, 300, tr`ใจความสำคัญ`, BLUE, 'tint', 38),
    box('round', 60, 520, 425, 400, tr`ตัวอย่าง / สูตร`, GREEN, 'tint', 36),
    box('round', 515, 520, 425, 400, tr`คำศัพท์ที่ต้องรู้`, AMBER, 'tint', 36),
    box('round', 60, 950, 880, 200, tr`สรุปใน 1 ประโยค`, VIOLET, 'tint', 38),
  ],
  lines: [],
});

const mindmap = () => {
  const core = box('round', 340, 560, 320, 150, tr`หัวข้อหลัก`, INK, 'solid', 44);
  const kids = [
    box('round', 90, 260, 260, 110, tr`แนวคิด 1`, BLUE, 'tint'),
    box('round', 650, 260, 260, 110, tr`แนวคิด 2`, GREEN, 'tint'),
    box('round', 90, 900, 260, 110, tr`แนวคิด 3`, AMBER, 'tint'),
    box('round', 650, 900, 260, 110, tr`แนวคิด 4`, RED, 'tint'),
  ];
  // [ปลายฝั่งหัวข้อหลัก, ปลายฝั่งกิ่ง]
  const from = [['w', 'e'], ['e', 'w'], ['w', 'e'], ['e', 'w']];
  return {
    texts: [text(60, 70, tr`แผนผังความคิด`, 52)],
    shapes: [core, ...kids],
    lines: kids.map((k, i) => link(core, from[i][0], k, from[i][1], '#8C9AB3', 0, 'curve')),
  };
};

const timeline = () => {
  const dots = [0, 1, 2, 3].map(i => box('circle', 120, 230 + i * 270, 64, 64, '', [BLUE, GREEN, AMBER, RED][i], 'solid'));
  const cards = [0, 1, 2, 3].map(i => box('round', 240, 190 + i * 270, 680, 150, [tr`เหตุการณ์ 1 · ปี/วันที่`, tr`เหตุการณ์ 2 · ปี/วันที่`, tr`เหตุการณ์ 3 · ปี/วันที่`, tr`เหตุการณ์ 4 · ปี/วันที่`][i], [BLUE, GREEN, AMBER, RED][i], 'tint', 32));
  return {
    texts: [text(60, 70, tr`ไทม์ไลน์`, 52)],
    shapes: [...dots, ...cards],
    lines: [rule(152, 294, 152, 1040, '#B8C2D6'), ...dots.map((d, i) => link(d, 'e', cards[i], 'w', '#B8C2D6', 0))],
  };
};

const compare = () => ({
  texts: [text(60, 70, tr`เปรียบเทียบ`, 52)],
  shapes: [
    box('round', 60, 190, 425, 110, tr`เรื่อง A`, BLUE, 'solid', 40),
    box('round', 515, 190, 425, 110, tr`เรื่อง B`, RED, 'solid', 40),
    box('round', 60, 330, 425, 330, tr`จุดเด่น`, BLUE, 'tint', 34),
    box('round', 515, 330, 425, 330, tr`จุดเด่น`, RED, 'tint', 34),
    box('round', 60, 690, 425, 330, tr`ข้อจำกัด`, BLUE, 'tint', 34),
    box('round', 515, 690, 425, 330, tr`ข้อจำกัด`, RED, 'tint', 34),
    box('round', 60, 1050, 880, 190, tr`ต่างกันตรงไหน / สรุป`, VIOLET, 'tint', 36),
  ],
  lines: [],
});

const vocab = () => {
  const shapes = [];
  for (let i = 0; i < 7; i++) {
    shapes.push(box('round', 60, 190 + i * 150, 330, 120, tr`คำ`, BLUE, 'tint', 38));
    shapes.push(box('round', 410, 190 + i * 150, 530, 120, tr`ความหมาย / ตัวอย่างประโยค`, GREEN, 'tint', 30));
  }
  return { texts: [text(60, 70, tr`การ์ดคำศัพท์`, 52)], shapes, lines: [] };
};

const plan = () => ({
  texts: [text(60, 70, tr`แผนทำการบ้าน`, 52), text(60, 190, tr`งาน:`, 38, '#69778F'), text(60, 280, tr`ส่งวันที่:`, 38, '#69778F')],
  shapes: [
    box('round', 60, 380, 880, 220, tr`1 · เริ่มจากอะไร`, BLUE, 'tint', 36),
    box('round', 60, 630, 880, 220, tr`2 · ขั้นตอนหลัก`, GREEN, 'tint', 36),
    box('round', 60, 880, 880, 220, tr`3 · ตรวจก่อนส่ง`, AMBER, 'tint', 36),
    box('round', 60, 1130, 880, 170, tr`ติดตรงไหน? ถามใคร?`, RED, 'tint', 32),
  ],
  lines: [],
});

/** เว้นหัวหน้าไว้ให้แถบปุ่มด้านบนของสมุดไม่บังชื่อ */
const TOP_GAP = 90;

/** รายการแม่แบบ: paper = กระดาษที่เข้ากับแม่แบบ (ใช้เมื่อหน้ายังว่าง) */
export const TEMPLATES = [
  { id: 'summary', name: tr`สรุปบทเรียน`, hint: tr`ใจความ · ตัวอย่าง · สรุป`, paper: 'blank', build: summary },
  { id: 'mindmap', name: tr`แผนผังความคิด`, hint: tr`หัวข้อกลาง + 4 กิ่ง`, paper: 'blank', build: mindmap },
  { id: 'timeline', name: tr`ไทม์ไลน์`, hint: tr`ลำดับเหตุการณ์`, paper: 'blank', build: timeline },
  { id: 'compare', name: tr`เปรียบเทียบ`, hint: tr`สองฝั่งเทียบกัน`, paper: 'blank', build: compare },
  { id: 'vocab', name: tr`การ์ดคำศัพท์`, hint: tr`คำ → ความหมาย`, paper: 'blank', build: vocab },
  { id: 'plan', name: tr`แผนทำการบ้าน`, hint: tr`ขั้นตอน + ตรวจก่อนส่ง`, paper: 'blank', build: plan },
];

/** ชิ้นงานของแม่แบบ (id ใหม่ทุกครั้ง) → { paper, texts, shapes, lines } หรือ null ถ้าไม่มีแม่แบบนั้น */
export function buildTemplate(id) {
  const t = TEMPLATES.find(x => x.id === id);
  if (!t) return null;
  const { texts, shapes, lines } = t.build();
  const dy = TOP_GAP, down = o => ({ ...o, y: o.y + dy }), end = e => ({ ...e, y: e.y + dy });
  return { paper: t.paper, texts: texts.map(down), shapes: shapes.map(down), lines: lines.map(l => ({ ...l, a: end(l.a), b: end(l.b) })) };
}
/** ใส่แม่แบบลงหน้า: หน้าว่าง = เปลี่ยนกระดาษตามแม่แบบด้วย · หน้ามีของแล้ว = เติมต่อ ไม่ทับของเดิม */
export function applyTemplate(page, id, blank = false) {
  const b = buildTemplate(id);
  if (!b) return page;
  return { ...page, paper: blank ? b.paper : page.paper, texts: [...page.texts, ...b.texts], shapes: [...(page.shapes || []), ...b.shapes], lines: [...(page.lines || []), ...b.lines] };
}

/** หมวดสติกเกอร์ (อีโมจิ) */
export const STICKERS = [
  { id: 'mark', name: tr`ทำเครื่องหมาย`, items: ['⭐', '✅', '❗', '❓', '💡', '📌', '🔥', '➡️', '⚠️', '❌', '🎯', '🏆'] },
  { id: 'study', name: tr`เรียน`, items: ['📚', '✏️', '📝', '🧪', '🔬', '📐', '🧮', '🌍', '🎨', '🎵', '💻', '🧠'] },
  { id: 'mood', name: tr`อารมณ์`, items: ['😀', '😅', '😭', '🥱', '🤯', '💪', '🙏', '❤️', '🎉', '😴', '🤔', '👍'] },
  { id: 'label', name: tr`ป้าย`, items: [tr`สำคัญ`, tr`ออกสอบ`, tr`ท่องให้ได้`, tr`ไม่เข้าใจ`, tr`ถามครู`, tr`ตัวอย่าง`, tr`สูตร`, tr`ทบทวน`], text: true },
];
/** สติกเกอร์ = ข้อความตัวใหญ่ วางกึ่งกลาง (cx, cy) · ป้ายคำ = ตัวอักษรสีเด่น */
export function stickerText(v, cx, cy, isLabel = false) {
  const s = isLabel ? 52 : 120, w = isLabel ? Math.max(200, v.length * s * .62) : 170;
  return { id: pid('t'), x: Math.round(Math.max(10, Math.min(PAGE_W - w - 10, cx - w / 2))), y: Math.round(Math.max(10, cy - s * .7)), w: Math.round(w), s, c: isLabel ? RED : INK, v };
}

/** 0.19 ข้อความสำเร็จรูป (แผง "+ เพิ่ม" → ข้อความ) — แตะแล้วพิมพ์ได้เลย */
export const TEXT_PRESETS = [
  { id: 'h1', label: tr`หัวข้อใหญ่`, s: 68, b: true, w: 860 },
  { id: 'h2', label: tr`หัวข้อย่อย`, s: 48, b: true, c: BLUE, w: 760 },
  { id: 'body', label: tr`เนื้อความ`, s: 34, w: 760 },
  { id: 'key', label: tr`คำสำคัญ`, s: 40, b: true, bg: '#FFF1A8', w: 420 },
  { id: 'formula', label: tr`สูตร / นิยาม`, s: 44, b: true, al: 'c', bg: '#D3ECFF', c: INK, w: 620 },
  { id: 'q', label: tr`คำถามที่ยังสงสัย`, s: 36, b: true, c: RED, w: 700 },
];
