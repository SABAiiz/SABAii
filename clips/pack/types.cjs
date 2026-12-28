// ถ่ายแอปจริงตอนพิมพ์งาน หลายประโยค → build/type/<key>/NNN.jpg + build/types.json : node clips/pack/types.cjs [key...]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '../..'), B = path.join(__dirname, 'build'), wait = ms => new Promise(r => setTimeout(r, ms));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const S = require('./sentences.json'), J = path.join(B, 'types.json'), out = fs.existsSync(J) ? JSON.parse(fs.readFileSync(J)) : {};
const q = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(S);
(async () => {
  const b = require(R + '/tests/fake-login.cjs').autoSignIn(await chromium.launch());
  const one = async key => {
    const dir = path.join(B, 'type', key); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' });
    await c.route('http://sabaii.test/**', r => { let f = path.join(R, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: T[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const p = await c.newPage(); await p.clock.setFixedTime(new Date('2027-01-11T15:29:40+07:00'));
    await p.goto('http://sabaii.test/#/home'); await p.locator('#ob-skip').click(); await wait(900);
    await p.addStyleTag({ content: 'textarea{resize:none!important}' });
    const shots = []; const mid = async l => { const r = await l.boundingBox(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; };
    const snap = async (kind, x = {}) => { const f = String(shots.length).padStart(3, '0'); await p.screenshot({ path: path.join(dir, f + '.jpg'), type: 'jpeg', quality: 92 }); shots.push({ f, kind, ...x }); };
    const add = p.locator('button', { hasText: 'เพิ่มงานใหม่' }).first(); await snap('home0', { tap: await mid(add) }); await add.click(); await wait(900); await snap('open');
    const g = [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(S[key])].map(x => x.segment);
    for (let i = 0; i < g.length; i += 2) { await p.keyboard.type(g.slice(i, i + 2).join('')); await wait(150); await snap('type'); }
    await wait(700); const save = p.locator('.btn.primary', { hasText: 'บันทึก' }); await snap('typed', { tap: await mid(save), n: await p.locator('.qmain').count() }); await save.click();
    for (let i = 0; i < 6; i++) { await wait(130); await snap('saving'); } await wait(1100); await snap('home1');
    const ring = p.locator('.trow .check, .trow [aria-label*="เสร็จ"], .trow [title*="เสร็จ"]').first(); if (await ring.count()) { shots.at(-1).ring = await mid(ring); if (key === 'one') { await ring.click(); for (let i = 0; i < 14; i++) { await snap('done'); await wait(40); } await wait(900); await snap('done1'); } }
    out[key] = shots; console.log(key, shots.length, 'งาน', shots.find(s => s.n)?.n, (await p.evaluate(() => document.querySelector('#page').innerText)).split('ใกล้ส่ง').pop().replace(/\s+/g, ' ').slice(0, 150)); await c.close();
  };
  await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const k = q.shift(); try { await one(k); } catch (e) { console.log('พลาด', k, e.message.split('\n')[0]); } } }));
  fs.writeFileSync(J, JSON.stringify(out)); await b.close();
})();
