// ตัวหนังสือ ซับ และรูปทุกใบ → PNG โปร่งใสเต็มจอ (1080×1440 หรือ 1920×1080) · node cards.cjs   (อ่าน build/cards.json ในโฟลเดอร์งาน)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const F = process.env.SABAII_FONTS || path.join(__dirname, '../../../../assets/fonts'), b64 = f => fs.readFileSync(f).toString('base64');
const font = n => 'data:font/woff2;base64,' + b64(path.join(F, fs.readdirSync(F).find(f => f.startsWith(n))));
const TALL = (JSON.parse(fs.readFileSync('ep.json')).format || '3:4') === '3:4', SW = TALL ? 1080 : 1920, SH = TALL ? 1440 : 1080;
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), nl = t => esc(t).replace(/\n/g, '<br>');
const css = `@font-face{font-family:K;src:url(${font('lineseed-latin-700')});unicode-range:U+0-2FF}@font-face{font-family:K;src:url(${font('lineseed-thai-700')});unicode-range:U+E00-E7F,U+200B-206F}
*{margin:0;box-sizing:border-box}body{font-family:K;font-weight:700;color:#fff;background:transparent}
.mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-shadow:0 4px 26px rgba(10,17,40,.75)}
.out{color:rgba(8,12,24,.85);-webkit-text-stroke:8px rgba(8,12,24,.85);-webkit-text-stroke-linejoin:round;filter:drop-shadow(0 4px 14px rgba(8,12,24,.75))}
${TALL ? '.sub{position:absolute;left:0;width:1080px;top:1250px;height:150px;display:flex;flex-direction:column;justify-content:center;text-align:center;font-size:54px;line-height:1.4;white-space:nowrap}' : '.sub{position:absolute;left:0;width:1920px;top:942px;text-align:center;font-size:56px;line-height:1.5;white-space:nowrap}'}
.nx{position:absolute;left:0;width:1080px;text-align:center;line-height:1.4;white-space:nowrap}
.pic{position:absolute;overflow:hidden;border:10px solid #fff;border-radius:16px;box-shadow:0 16px 44px rgba(8,12,24,.45);background:#fff no-repeat}.phone{border:12px solid #0A1128;border-radius:52px}`;
const twice = (cls, st, h) => `<div class="${cls} out" style="${st}">${h}</div><div class="${cls}" style="${st}">${h}</div>`; // ชั้นล่าง = เส้นขอบเข้ม อ่านออกทุกพื้น
// 3:4: ตัดซับ/คำถามเป็นสองสามบรรทัดตรงช่องว่างหรือรอยต่อคำ (ขึ้นบรรทัดเองได้ด้วย \n)
const BAD = /^(ง|ได้|ๆ|ไหม|ครับ|นะ|เลย|แล้ว|อยู่|กัน|ขึ้น|เอง|มาก|ดี|ให้|[ัิ-ฺ็-๎])/, GLUE = /(ไม่|แม่|ไม่ได้|ที่|ให้|ความ|การ|เป็น|จะ|ก็|คน|ถ้า|แต่|ของ|ใน|แบบ|หรือ)$/;
const wrap = async (p, t, s, M) => {
  if (!TALL || t.includes('\n')) return t;
  const w = v => p.evaluate(([v, s]) => { const e = document.createElement('span'); e.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:' + s + 'px'; e.textContent = v; document.body.append(e); const r = e.getBoundingClientRect().width; e.remove(); return r; }, [v, s]);
  if (await w(t) <= M) return t;
  let best = null;
  for (const i of [...new Intl.Segmenter('th', { granularity: 'word' }).segment(t)].map(q => q.index).filter(i => i)) {
    const a = t.slice(0, i), c = t.slice(i), sp = /\s$/.test(a) || /^\s/.test(c);
    if (/[A-Za-z]\s*$/.test(a) && /^\s*[A-Za-z]/.test(c) || /\d\s*$/.test(a) && !/^\s*\d/.test(c) || !sp && (BAD.test(c) || GLUE.test(a))) continue;
    const m = Math.max(await w(a.trim()), await w(c.trim())) + (sp ? 0 : 130); if (!best || m < best[0]) best = [m, a.trim(), c.trim()];
  }
  return best ? best[1] + '\n' + best[2] : t;
};
const draw = (c, size) => ({
  sub: () => twice('sub', '', nl(c.t)),
  next: () => { const y = c.top ? 150 : 1030, h = k => `<div style="font-size:38px${k ? ';color:#FFD23F' : ''}">ตอนต่อไป</div><div class=fit style="font-size:48px">${esc(c.t)}</div>`; return `<div class="nx out" style="top:${y}px">${h(0)}</div><div class=nx style="top:${y}px">${h(1)}</div>`; },
  title: () => `<div class=mid><div style="font-size:${c.big ? 210 : TALL ? 200 : 198}px;line-height:1.2">${esc(c.t[0])}</div><div style="font-size:58px;line-height:1.5">${esc(c.t[1] || '')}</div></div>`,
  question: () => `<div class=mid><div style="font-size:52px;line-height:1.5;color:#FFD23F">${c.n}</div><div style="font-size:${TALL ? 96 : c.t.length > 34 ? 88 : 98}px;line-height:1.45">${nl(c.t)}</div></div>`,
  side: () => TALL ? `<div class=mid style="top:960px;bottom:200px"><div style="font-size:64px;line-height:1.45">${nl(c.t)}</div></div>` : `<div class=mid style="align-items:flex-start;left:1090px;text-align:left"><div style="font-size:84px;line-height:1.45">${nl(c.t)}</div></div>`,
  mark: () => `<div style="position:absolute;right:${TALL ? 38 : 52}px;top:40px;font-size:40px;line-height:1.2;opacity:.8;text-shadow:0 0 3px rgba(10,17,40,.55),0 2px 10px rgba(10,17,40,.6)">${esc(c.t)}</div>`,
  note: () => `<div style="position:absolute;left:${TALL ? 34 : 52}px;top:${TALL ? 44 : 40}px;font-size:${TALL ? 30 : 36}px;line-height:1.4;text-shadow:0 0 4px rgba(10,17,40,.7),0 2px 12px rgba(10,17,40,.8)">${esc(c.note)}</div>`,
  name: () => twice('', `position:absolute;${c.side === 'left' ? 'left:' + (TALL ? 40 : 90) : 'left:' + (TALL ? 560 : 1140)}px;top:${c.y || (TALL ? 440 : 255)}px;white-space:nowrap`, `<div style="font-size:${TALL ? 100 : 120}px;line-height:1.35">${esc(c.name[0])}</div><div style="font-size:${TALL ? 42 : 56}px;line-height:1.5">${esc(c.name[1] || '')}</div>`),
  pic: () => { // crop เป็นสัดส่วน 0-1 ของรูป · ค่าเริ่ม: ขวาล่างข้างกระดาน (มือถือ: ขวาบนใต้ชื่อแอป)
    const [x, y, w, h] = c.crop || [0, 0, 1, 1], b = c.phone ? 12 : 10, W = c.w || (c.phone ? 340 : TALL ? 450 : 520), k = (W - 2 * b) / (w * size[0]), H = h * size[1] * k + 2 * b;
    const L = c.x ?? (c.phone ? 1480 : TALL ? 1056 - W : 1810 - W), T = c.y ?? (c.phone ? 132 : Math.max(120, (TALL ? 1150 : 915) - H));
    return `<div class="pic ${c.phone ? 'phone' : ''}" style="left:${L}px;top:${T}px;width:${W}px;height:${H}px;transform:rotate(${c.rot ?? 3}deg);background-image:url(data:image/${/png$/i.test(c.img) ? 'png' : 'jpeg'};base64,${b64(c.img)});background-size:${size[0] * k}px ${size[1] * k}px;background-position:${-x * size[0] * k}px ${-y * size[1] * k}px"></div>`;
  },
})[c.kind]();
(async () => {
  const J = JSON.parse(fs.readFileSync('build/cards.json')), b = await chromium.launch(), N = 4; let bad = 0;
  await Promise.all([...Array(N).keys()].map(async i => {
    const p = await b.newPage({ viewport: { width: SW, height: SH } }); await p.setContent(`<style>${css}</style><div id=x></div>`);
    for (const c of J.filter((_, j) => j % N === i)) {
      if (c.kind === 'sub') c.t = await wrap(p, c.t, 54, 980); if (c.kind === 'question') c.t = await wrap(p, c.t, 96, 900);
      const size = c.img && await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, `data:image/${/png$/i.test(c.img) ? 'png' : 'jpeg'};base64,${b64(c.img)}`);
      const w = await p.evaluate(async h => { x.innerHTML = h; await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); let w = 0; const q = document.createRange(); for (const e of x.querySelectorAll('.sub,.mid>div,.fit')) { q.selectNodeContents(e); w = Math.max(w, q.getBoundingClientRect().width); } return w; }, draw(c, size));
      if (w > (TALL ? 1030 : 1760)) { bad++; console.log('ยาวเกินจอ:', c.t); }
      await p.screenshot({ path: c.out, omitBackground: true });
    }
  }));
  console.log(J.length, 'ใบ · ยาวเกินจอ', bad); await b.close();
})();
