// 0.99.102 iPhone: ตัวถอดเสียงของเครื่องเปิดไมค์แต่ไม่มีคำออกมา → แอปฟังเองแล้วส่งไปถอด (ไมค์จำลองของ Chromium เล่นไฟล์เสียงจริง · เซิร์ฟเวอร์ปลอม)
//   node tests/voice-ios.e2e.cjs · SHOTS=โฟลเดอร์ = เก็บภาพ · THEME=dark
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
const { SESSION } = require('./fake-login.cjs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS, THEME = process.env.THEME || 'light';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36';
const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${name}${ok || extra === '' ? '' : '  — ' + extra}`); };

/** เงียบ 1 วิ → พูด 1.6 วิ (เบา) → เงียบ 3 วิ · Chromium เล่นวน */
function wavFile() {
  const rate = 48000, n = Math.round(rate * 5.6), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const t = i / rate, on = t > 1 && t < 2.6; b.writeInt16LE(Math.round(32767 * ((Math.random() - .5) * .002 + (on ? .05 * Math.sin(2 * Math.PI * 190 * t) * (.4 + .6 * Math.abs(Math.sin(Math.PI * 4 * t))) : 0))), 44 + i * 2); }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sabaii-mic-')), 'mic.wav'); fs.writeFileSync(f, b); return f;
}
(async () => {
  const browser = require('./fake-login.cjs').noTour(await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavFile()}`] }));
  async function open({ ua = IPHONE, sr = true, server = () => ({ text: '' }), slow = 0 } = {}) {
    const ctx = await browser.newContext({ userAgent: ua, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block', permissions: ['microphone'] });
    await ctx.addInitScript(([s, t, sr]) => {
      localStorage.setItem('sabaii-auth', s); localStorage.setItem('sabaii-onboarded', '1'); localStorage.setItem('sabaii-push-asked', '1'); localStorage.setItem('sabaii.theme', t); globalThis.__web = 0; globalThis.__live = 0;
      const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async c => { const m = await gum(c); __live++; m.getTracks().forEach(x => { const st = x.stop.bind(x); x.stop = () => { __live--; st(); }; }); return m; };
      globalThis.webkitSpeechRecognition = globalThis.SpeechRecognition = sr ? class { start() { __web++; setTimeout(() => this.onstart?.(), 20); } stop() { setTimeout(() => this.onend?.(), 20); } abort() { this.onend?.(); } } : undefined; // เปิดไมค์ได้ แต่ไม่มีคำออกมา
    }, [JSON.stringify(SESSION), THEME, sr]);
    await ctx.route('https://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const heard = [];
    await ctx.route('https://*.supabase.co/**', async route => {
      const req = route.request(), p = new URL(req.url()).pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      let body = p.endsWith('/items') || p.includes('/rpc/') ? [] : {}, status = 200;
      if (p === '/functions/v1/ai-task') { const b = req.postDataJSON(); if (b.mode === 'hear') { const w = Buffer.from(b.audio, 'base64'); heard.push((w.length - 44) / 32000); await wait(slow); const r = server(heard.length); status = r.status || 200; body = r; } else body = { tasks: [] }; }
      route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) }).catch(() => {});
    });
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(15000);
    await p.goto('https://sabaii.test/#/home'); await p.waitForSelector('.tiles'); await wait(1500); await p.locator('#ob-skip').click({ timeout: 1500 }).catch(() => {}); await wait(600);
    await p.locator('.tile[data-art="speak"]').first().click(); await p.waitForSelector('#listen-toggle');
    return { ctx, p, heard, errors, text: () => p.inputValue('#add-text'), status: () => p.textContent('.lstatus'), web: () => p.evaluate(() => __web), live: () => p.evaluate(() => __live) };
  }
  const shot = (p, n) => SHOTS && p.screenshot({ path: path.join(SHOTS, `${THEME}-${n}.png`) });

  await Promise.all([ // แยกกันคนละหน้าต่าง รันพร้อมกันได้
    async () => {
    const a = await open({ server: n => ({ text: n === 1 ? 'คณิตใบงานที่ 7 ส่งพรุ่งนี้' : '' }) });
      await a.p.waitForFunction(() => document.querySelector('.lwave.real') && /กำลังฟัง/.test(document.querySelector('.lstatus').textContent) && parseFloat(getComputedStyle(document.querySelector('.lwave')).getPropertyValue('--lv')) > .4); await shot(a.p, 'voice-hearing');
      check('iPhone: แท่งเสียงขยับตามเสียงจริง · ไม่ใช้ตัวถอดเสียงของเครื่อง', await a.web() === 0 && /กำลังฟัง/.test(await a.status()), await a.status());
      await a.p.waitForFunction(() => document.querySelector('#add-text').value); await wait(500); await shot(a.p, 'voice-text');
      check('พูดจบแป๊บเดียวได้ข้อความ และแกะเป็นงาน', await a.text() === 'คณิตใบงานที่ 7 ส่งพรุ่งนี้' && /ใบงาน/.test(await a.p.textContent('.qpreview .qrow')), await a.text());
      check('ส่งเฉพาะช่วงที่พูด', a.heard[0] > 1.5 && a.heard[0] < 3.2, String(a.heard));
      check('บอกครั้งแรกว่าเสียงไปไหน', /Google/.test(await a.p.textContent('#toast')));
      await a.p.click('#listen-toggle'); await wait(400); check('กดหยุด = ปล่อยไมค์', await a.live() === 0); check('ไม่มี error', !a.errors.length, a.errors.join(' | ')); await a.ctx.close();
    },
    async () => {
    const a = await open({ slow: 1500, server: n => ({ text: n === 1 ? 'เคมีหน้า 20' : 'ส่งพรุ่งนี้' }) });
      await a.p.waitForFunction(() => document.querySelector('#add-text').value); await a.p.waitForFunction(() => /กำลังฟัง/.test(document.querySelector('.lstatus').textContent) && parseFloat(getComputedStyle(document.querySelector('.lwave')).getPropertyValue('--lv')) > .4); await wait(700);
      await a.p.click('#add-save'); await wait(500); check('กดบันทึกทั้งที่ยังพูดไม่ทันถอด = รอคำท้าย', /ถอดเสียง/.test(await a.p.textContent('#add-save')), await a.p.textContent('#add-save'));
      await a.p.waitForSelector('.modal', { state: 'detached' });
      const t = await a.p.evaluate(() => globalThis.__sabaii.state.tasks.map(x => [x.title, x.due_date])); check('บันทึกได้ครบทั้งสองท่อน', t.some(x => /หน้า 20/.test(x[0]) && x[1]), JSON.stringify(t)); await a.ctx.close();
    },
    async () => {
    const a = await open({ server: () => ({ status: 400, message: 'ไม่มีข้อความหรือรูป' }) });
      await a.p.waitForFunction(() => __web > 0); check('เซิร์ฟเวอร์ยังไม่รองรับ: กลับไปใช้ตัวถอดเสียงของเครื่อง · ไมค์ไม่เปิดซ้อน', await a.live() === 0 && a.heard.length === 1); await a.ctx.close();
    },
    async () => {
    const a = await open({ sr: false, server: () => ({ status: 403, message: 'ครบแล้ว', limit: true }) });
      await a.p.waitForSelector('.lstatus.bad'); check('โควตาหมดและเครื่องถอดเองไม่ได้: บอกเหตุ ไม่เงียบ', /ฟังไม่ได้|ถอดเสียงไม่ได้/.test(await a.status()), await a.status()); await a.ctx.close();
    },
    async () => {
    const a = await open({ ua: ANDROID, server: () => ({ text: 'อังกฤษท่องศัพท์' }) });
      check('Android: ใช้ตัวถอดเสียงของเครื่องก่อน', await a.web() === 1);
      await a.p.waitForFunction(() => document.querySelector('#add-text').value, null, { timeout: 20000 }); check('Android ที่เปิดไมค์แล้วไม่มีคำออกมา: สลับมาฟังเองใน 7 วิ', await a.text() === 'อังกฤษท่องศัพท์'); await a.ctx.close();
    },
  ].map(f => f()));
  await browser.close(); console.log(bad ? `ตก ${bad} ข้อ` : 'ผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
