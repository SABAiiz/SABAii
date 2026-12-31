// วางคำบนปก · NODE_PATH=$(npm root -g) node cover.cjs covers.json  → build/cover-<n>.jpg  (รันหลัง cover.py)
// item: {"piece":"♟","head":"ตอน 1","lines":["ไม่รู้จัก","ใครเลย"],"cap":190,"size":[1080,1440],"text":"bottom"|"top"|"poll"}
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execSync } = require('child_process'), b64 = f => fs.readFileSync(f).toString('base64');
const M = path.join(process.env.SABAII_MODELS || process.env.HOME + '/.cache/sabaii-podcast', 'fonts');
const pkg = n => { const d = path.join(M, n.split('/')[1]); if (!fs.existsSync(d + '/package')) { fs.mkdirSync(d, { recursive: true }); execSync(`npm pack --silent ${n} && tar xzf *.tgz`, { cwd: d, stdio: 'pipe' }); } return d + '/package/files/'; };
const nt = pkg('@fontsource-variable/noto-sans-thai'), sy = pkg('@fontsource/noto-sans-symbols-2'), N = '10,17,40';
const font = ['thai', 'latin'].map(s => `@font-face{font-family:N;font-weight:100 900;font-stretch:62.5% 100%;src:url(data:font/woff2;base64,${b64(nt + `noto-sans-thai-${s}-standard-normal.woff2`)});unicode-range:${s === 'thai' ? 'U+E00-E7F,U+200B-206F' : 'U+0-2FF'}}`).join('') + `@font-face{font-family:C;src:url(data:font/woff2;base64,${b64(sy + fs.readdirSync(sy).find(f => /symbols-400-normal\.woff2$/.test(f)))})}`;
(async () => {
  const br = await chromium.launch(), items = JSON.parse(fs.readFileSync(process.argv[2])).items;
  for (const [i, c] of items.entries()) {
    const [W, H] = c.size || [1080, 1440], at = c.text || 'bottom', p = await br.newPage({ viewport: { width: W, height: H } }), many = [...(c.piece || '')].length > 1;
    const shade = at === 'top' ? `rgba(${N},.62) 0%,rgba(${N},.5) 34%,rgba(${N},0) 58%` : at === 'poll' ? `rgba(${N},0) 38%,rgba(${N},.44) 54%,rgba(${N},.6) 80%,rgba(${N},.68) 100%` : `rgba(${N},0) 46%,rgba(${N},.44) 62%,rgba(${N},.6) 80%,rgba(${N},.68) 100%`;
    await p.setContent(`<style>${font}*{margin:0;box-sizing:border-box}body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:N;font-weight:900;color:#fff}img{position:absolute;inset:0;width:${W}px;height:${H}px}.g{position:absolute;inset:0;background:linear-gradient(180deg,${shade})}
.b{position:absolute;left:60px;right:60px;${{ top: 'top:270px', poll: 'bottom:620px', bottom: 'bottom:64px' }[at]}}.h{display:flex;align-items:center;gap:16px;color:#FFD23F;font-size:50px;font-weight:800;line-height:1;margin-bottom:${c.gap ?? 22}px;text-shadow:0 1px 4px rgba(${N},.6),0 2px 18px rgba(${N},.8)}.h i{font:400 ${many ? 66 : 84}px/1 C}.h b{margin-left:auto;color:#fff;font-weight:800;font-size:44px}
.l{white-space:nowrap;line-height:1.23;font-size:${c.cap || 190}px;width:max-content;text-shadow:0 2px 6px rgba(${N},.35),0 4px 34px rgba(${N},.75)}</style><img src="data:image/png;base64,${b64(`build/cover-${i + 1}.png`)}"><div class=g></div><div class=b><div class=h>${c.piece ? `<i>${c.piece}</i>` : ''}${c.head || ''}<b>SABAii</b></div>${c.lines.map(t => `<div class=l>${t}</div>`).join('')}</div>`);
    await p.evaluate(async W => { await document.fonts.ready; await document.images[0].decode(); for (const l of document.querySelectorAll('.l')) { let st = 100, s = parseFloat(getComputedStyle(l).fontSize); while (l.offsetWidth > W - 120 && st > 76) l.style.fontStretch = --st + '%'; while (l.offsetWidth > W - 120) l.style.fontSize = (s -= 2) + 'px'; } }, W);
    await p.screenshot({ path: `build/cover-${i + 1}.jpg`, type: 'jpeg', quality: 96 }); console.log(`build/cover-${i + 1}.jpg`); await p.close();
  }
  await br.close();
})();
