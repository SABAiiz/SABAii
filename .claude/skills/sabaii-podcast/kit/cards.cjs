// ตัวหนังสือ ซับ และรูปทุกใบ → PNG โปร่งใส 1920×1080 · node cards.cjs   (อ่าน build/cards.json ในโฟลเดอร์งาน)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const F = process.env.SABAII_FONTS || path.join(__dirname, '../../../../assets/fonts'), b64 = f => fs.readFileSync(f).toString('base64');
const font = n => 'data:font/woff2;base64,' + b64(path.join(F, fs.readdirSync(F).find(f => f.startsWith(n))));
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), nl = t => esc(t).replace(/\n/g, '<br>');
const css = `@font-face{font-family:K;src:url(${font('lineseed-latin-700')});unicode-range:U+0-2FF}@font-face{font-family:K;src:url(${font('lineseed-thai-700')});unicode-range:U+E00-E7F,U+200B-206F}
*{margin:0;box-sizing:border-box}body{font-family:K;font-weight:700;color:#fff;background:transparent}
.mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-shadow:0 4px 26px rgba(10,17,40,.75)}
.out{color:rgba(8,12,24,.85);-webkit-text-stroke:8px rgba(8,12,24,.85);-webkit-text-stroke-linejoin:round;filter:drop-shadow(0 4px 14px rgba(8,12,24,.75))}
.sub{position:absolute;left:0;width:1920px;top:942px;text-align:center;font-size:56px;line-height:1.5;white-space:nowrap}
.pic{position:absolute;overflow:hidden;border:10px solid #fff;border-radius:16px;box-shadow:0 16px 44px rgba(8,12,24,.45);background:#fff no-repeat}.phone{border:12px solid #0A1128;border-radius:52px}`;
const twice = (cls, st, h) => `<div class="${cls} out" style="${st}">${h}</div><div class="${cls}" style="${st}">${h}</div>`; // ชั้นล่าง = เส้นขอบเข้ม อ่านออกทุกพื้น
const draw = (c, size) => ({
  sub: () => twice('sub', '', esc(c.t)),
  title: () => `<div class=mid><div style="font-size:${c.big ? 210 : 198}px;line-height:1.2">${esc(c.t[0])}</div><div style="font-size:58px;line-height:1.5">${esc(c.t[1] || '')}</div></div>`,
  question: () => `<div class=mid><div style="font-size:52px;line-height:1.5;color:#FFD23F">${c.n}</div><div style="font-size:${c.t.length > 34 ? 88 : 98}px;line-height:1.45">${nl(c.t)}</div></div>`,
  side: () => `<div class=mid style="align-items:flex-start;left:1090px;text-align:left"><div style="font-size:84px;line-height:1.45">${nl(c.t)}</div></div>`,
  mark: () => `<div style="position:absolute;right:52px;top:40px;font-size:40px;line-height:1.2;opacity:.8;text-shadow:0 0 3px rgba(10,17,40,.55),0 2px 10px rgba(10,17,40,.6)">${esc(c.t)}</div>`,
  note: () => `<div style="position:absolute;left:52px;top:40px;font-size:36px;line-height:1.4;text-shadow:0 0 4px rgba(10,17,40,.7),0 2px 12px rgba(10,17,40,.8)">${esc(c.note)}</div>`,
  name: () => twice('', `position:absolute;${c.side === 'left' ? 'left:90px' : 'left:1140px'};top:${c.y || 255}px;white-space:nowrap`, `<div style="font-size:120px;line-height:1.35">${esc(c.name[0])}</div><div style="font-size:56px;line-height:1.5">${esc(c.name[1] || '')}</div>`),
  pic: () => { // crop เป็นสัดส่วน 0-1 ของรูป · ค่าเริ่ม: ขวาล่างข้างกระดาน (มือถือ: ขวาบนใต้ชื่อแอป)
    const [x, y, w, h] = c.crop || [0, 0, 1, 1], b = c.phone ? 12 : 10, W = c.w || (c.phone ? 340 : 520), k = (W - 2 * b) / (w * size[0]), H = h * size[1] * k + 2 * b;
    const L = c.x ?? (c.phone ? 1480 : 1810 - W), T = c.y ?? (c.phone ? 132 : Math.max(120, 915 - H));
    return `<div class="pic ${c.phone ? 'phone' : ''}" style="left:${L}px;top:${T}px;width:${W}px;height:${H}px;transform:rotate(${c.rot ?? 3}deg);background-image:url(data:image/${/png$/i.test(c.img) ? 'png' : 'jpeg'};base64,${b64(c.img)});background-size:${size[0] * k}px ${size[1] * k}px;background-position:${-x * size[0] * k}px ${-y * size[1] * k}px"></div>`;
  },
})[c.kind]();
(async () => {
  const J = JSON.parse(fs.readFileSync('build/cards.json')), b = await chromium.launch(), N = 4; let bad = 0;
  await Promise.all([...Array(N).keys()].map(async i => {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.setContent(`<style>${css}</style><div id=x></div>`);
    for (const c of J.filter((_, j) => j % N === i)) {
      const size = c.img && await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, `data:image/${/png$/i.test(c.img) ? 'png' : 'jpeg'};base64,${b64(c.img)}`);
      const w = await p.evaluate(async h => { x.innerHTML = h; await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); let w = 0; const q = document.createRange(); for (const e of x.querySelectorAll('.sub,.mid>div')) { q.selectNodeContents(e); w = Math.max(w, q.getBoundingClientRect().width); } return w; }, draw(c, size));
      if (w > 1760) { bad++; console.log('ยาวเกินจอ:', c.t); }
      await p.screenshot({ path: c.out, omitBackground: true });
    }
  }));
  console.log(J.length, 'ใบ · ยาวเกินจอ', bad); await b.close();
})();
