/** ใครพากย์คลิปไหน: เลขคี่ = หญิง · เลขคู่ = ชาย · ยกเว้นบทที่บอกเพศไว้ (ผม/ค่ะ/ฉัน) · เก่งกับบาส (070–084) ใช้เสียงตัวละคร */
const FIX = { '031': true, '058': true, '051': false, '065': false };
export const girl = id => id in FIX ? FIX[id] : +id % 2 === 1 && !(+id >= 70 && +id < 85);
export const endKey = id => girl(id) ? 'end.g' : 'end';
