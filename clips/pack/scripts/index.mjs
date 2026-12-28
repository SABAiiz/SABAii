import A from './a-know.mjs'; import B from './b-meme.mjs'; import C from './c-toon.mjs'; import D from './d-app.mjs';
// ย้ายคีย์เพลงให้ไม่ซ้ำกันทุกคลิป
export const ALL = [...A, ...B, ...C, ...D].map((c, i) => ({ tr: [0, 3, -2, 5, 1, -4, 2][i % 7], ...c }));
