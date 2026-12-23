// 0.91 รายการเส้นของลายมือบนหน้าโน้ต + เลิกทำทีละ "การกระทำ" (เพิ่มเส้นไหน / ลบเส้นไหน)
//   เดิมเลิกทำ = ย้อนไปสำเนาเก่าทั้งแผ่น → เส้นที่อีกเครื่องเขียนระหว่างนั้นหายไปด้วย
import { mergePageBody } from '../data/store.js';

/** base = ชุดที่ตรงกับที่เก็บไว้ครั้งล่าสุด · mine = บนจอตอนนี้ · latest = ที่เก็บอยู่ตอนนี้ (อีกเครื่องอาจแก้แล้ว) */
export const mergeStrokes = (base, mine, latest) => mergePageBody({ strokes: base }, { strokes: mine }, { strokes: latest }).strokes;

export function inkLog(first = []) {
  let list = [...first], ops = [];
  const did = op => { ops.push(op); if (ops.length > 60) ops.shift(); };
  /** ใส่เส้นที่ลบกลับที่เดิม · เส้นที่มีอยู่แล้ว (อีกเครื่องใส่คืน) = ข้าม */
  const back = gone => { list = [...list]; for (const [i, s] of [...gone].reverse()) if (!list.some(x => x.id === s.id)) list.splice(Math.min(i, list.length), 0, s); };
  return {
    get list() { return list; },
    get canUndo() { return ops.length > 0; },
    add(s) { list = [...list, s]; did({ add: s.id }); },
    /** ลบเส้นตาม id ทันที (ยังไม่นับเป็นการกระทำ จนกว่าจะเรียก rubbed) → [[ตำแหน่ง, เส้น], …] */
    take(ids) {
      const gone = [], hit = new Set(ids);
      for (let i = list.length - 1; i >= 0; i--) if (hit.has(list[i].id)) gone.push([i, list[i]]);
      if (gone.length) list = list.filter(s => !hit.has(s.id));
      return gone;
    },
    rubbed(gone) { if (gone.length) did({ gone }); },
    back,
    undo() {
      const op = ops.pop(); if (!op) return false;
      if (op.gone) back(op.gone); else list = list.filter(s => s.id !== op.add);
      return true;
    },
    /** รวมของที่เก็บอยู่ (อีกเครื่อง/หน้าสมุดแก้) เข้ากับที่เห็นบนจอ · คืน true ถ้าภาพบนจอเปลี่ยน */
    adopt(base, latest) {
      const next = mergeStrokes(base, list, latest), changed = next.length !== list.length || next.some((s, i) => s !== list[i]);
      list = next; return changed;
    },
    clear() { list = []; ops = []; },
  };
}
