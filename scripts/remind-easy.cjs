// ภาพเสนอรอบ 2: ตั้งเวลาเตือนให้ง่ายที่สุด 3 แบบ (พูด/พิมพ์ · ปุ่มใต้ชื่องาน · หน้าปัด) บนหน้าจอจริง ธีมกลางคืน → mockups/sabaii-remind-easy.jpg
//   node scripts/remind-easy.cjs   (ใช้ Supabase ปลอมจาก tests/fake-login.cjs · ไม่แตะข้อมูลจริง)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { signedIn } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'mockups');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'remind-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ชิ้นส่วนที่ใส่ลงหน้าจริง (สไตล์ใช้ตัวแปรสีของธีมโน้ต --n-*)
const CSS = `
.mk-tag { position: fixed; z-index: 9999; top: 70px; left: 50%; transform: translateX(-50%); background: #FFB454; color: #1C1305; font: 800 15px/1 Anuphan, sans-serif; padding: 9px 14px; border-radius: 12px; box-shadow: 0 4px 14px rgba(0,0,0,.35); white-space: nowrap; }
.mk-scrim { position: fixed; inset: 0; z-index: 9990; background: rgba(4,6,12,.55); }
.mk-sheet { position: fixed; z-index: 9995; left: 0; right: 0; bottom: 0; background: #fff; color: #0B1B4D; border-radius: 26px 26px 0 0; padding: 12px 20px 30px; font-family: Anuphan, sans-serif; text-align: center; }
.mk-sheet .grab { width: 40px; height: 5px; border-radius: 3px; background: #DDE3EE; margin: 0 auto 16px; }
.mk-sheet h3 { margin: 0; font-size: 21px; font-weight: 700; }
.mk-sheet p { margin: 6px 0 0; color: #5E6B85; font-size: 14.5px; }
.mk-mic { width: 104px; height: 104px; border-radius: 50%; margin: 22px auto 10px; display: grid; place-items: center; background: #0A6CF1; color: #fff; box-shadow: 0 0 0 14px rgba(10,108,241,.12), 0 0 0 30px rgba(10,108,241,.06); }
.mk-mic svg { width: 44px; height: 44px; }
.mk-heard { margin-top: 18px; font-size: 30px; font-weight: 700; }
.mk-heard small { display: block; font-size: 15px; color: #0A6CF1; font-weight: 600; margin-top: 4px; }
.mk-type { margin-top: 18px; display: flex; gap: 8px; }
.mk-type span { flex: 1; text-align: left; height: 50px; border-radius: 14px; background: #F1F4FA; padding: 0 14px; display: flex; align-items: center; color: #8A94A8; font-size: 15.5px; }
.mk-type b { height: 50px; padding: 0 18px; border-radius: 14px; background: #0A6CF1; color: #fff; display: grid; place-items: center; font-size: 15.5px; }
.mk-ex { margin-top: 12px; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.mk-ex i { font-style: normal; font-size: 13.5px; background: #F1F4FA; color: #3B4A6B; padding: 6px 10px; border-radius: 10px; }
.mk-chips { display: flex; align-items: center; gap: 7px; overflow: hidden; }
.mk-chips .lb { display: flex; align-items: center; gap: 5px; color: var(--n-sub); font: 600 13.5px Anuphan, sans-serif; flex: none; }
.mk-chips .lb svg { width: 17px; height: 17px; color: var(--n-fill); }
.mk-chips button { flex: none; height: 36px; padding: 0 12px; border-radius: 18px; background: var(--n-2bg); color: var(--n-2ink); border: 1.5px solid var(--n-2bd); font: 700 14px Anuphan, sans-serif; }
.mk-chips button.on { background: var(--n-fill); color: #1C1305; border-color: var(--n-fill); }
.mk-dial { position: relative; width: 250px; height: 250px; margin: 18px auto 6px; border-radius: 50%; background: #F1F4FA; }
.mk-dial i { position: absolute; left: 50%; top: 50%; font: 700 16px Inter, sans-serif; font-style: normal; color: #3B4A6B; transform: translate(-50%, -50%); }
.mk-dial i.on { background: #0A6CF1; color: #fff; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; }
.mk-dial .hand { position: absolute; left: 50%; top: 50%; width: 3px; height: 92px; background: #0A6CF1; transform-origin: 50% 0; border-radius: 2px; }
.mk-dial .hub { position: absolute; left: 50%; top: 50%; width: 12px; height: 12px; margin: -6px; border-radius: 50%; background: #0A6CF1; }
.mk-ampm { display: inline-flex; gap: 4px; background: #F1F4FA; border-radius: 12px; padding: 4px; margin-top: 8px; }
.mk-ampm b { padding: 6px 14px; border-radius: 9px; font-size: 14px; color: #5E6B85; } .mk-ampm b.on { background: #fff; color: #0B1B4D; box-shadow: 0 1px 4px rgba(11,27,77,.15); }
.mk-big { font: 700 40px/1 Anuphan, sans-serif; margin-top: 4px; }
.mk-go { margin-top: 16px; height: 54px; border-radius: 16px; background: #0A6CF1; color: #fff; display: grid; place-items: center; font-size: 17px; font-weight: 700; }
.mk-toast { position: fixed; z-index: 9999; left: 50%; bottom: 250px; transform: translateX(-50%); background: #0B1B4D; color: #fff; font: 600 15px Anuphan, sans-serif; padding: 12px 18px; border-radius: 16px; white-space: nowrap; }
`;

async function main() {
  const browser = await chromium.launch();
  const ctx = await signedIn(await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok', serviceWorkers: 'block' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('sabaii-onboarded', '1'); } catch {} });
  await ctx.route('https://sabaii.test/**', r => {
    let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  await page.goto('https://sabaii.test/#/home');
  await page.waitForFunction(() => window.__sabaii?.state);
  await wait(800);
  if (await page.locator('#ob-skip').count()) { await page.click('#ob-skip'); await wait(300); }
  const id = await page.evaluate(async () => {
    const s = window.__sabaii;
    await s.setPref('note_theme', 'night');
    const y = new Date(); y.setDate(y.getDate() - 1);
    const ymd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    const [t] = await s.addTasks([{ title: 'ความทรงจำ', subject_name: 'ภาษาไทย', due_date: ymd }]);
    const blob = await (await fetch('assets/landing/photos/notes.jpg')).blob();
    await s.addAttachment(t.id, { kind: 'image', blob, mime_type: 'image/jpeg', size: blob.size });
    await s.addAttachment(t.id, { kind: 'text', text: 'ความทรงจำ คือการเก็บรับรู้ประสบการณ์ไว้ในสมอง' });
    return t.id;
  });
  await page.addStyleTag({ content: CSS });

  const shots = [];
  const shot = async name => { await wait(500); const f = path.join(TMP, name + '.png'); await page.screenshot({ path: f }); shots.push(f); };
  const clean = () => page.evaluate(() => document.querySelectorAll('.mk-scrim,.mk-sheet,.mk-tag,.mk-chips,.mk-toast').forEach(e => e.remove()));
  const open = async () => { await clean(); await page.evaluate(i => window.__sabaii.patchTask(i, { remind_at: null }), id); await page.evaluate(i => window.__ui.openNotes(i), id); await wait(1200); };
  const tag = t => page.evaluate(t => document.body.insertAdjacentHTML('beforeend', `<div class="mk-tag">${t}</div>`), t);
  const add = html => page.evaluate(h => document.body.insertAdjacentHTML('beforeend', h), html);
  const setAt = (H, M) => page.evaluate(([i, H, M]) => { const d = new Date(); d.setHours(H, M, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); return window.__sabaii.patchTask(i, { remind_at: d.toISOString() }); }, [id, H, M]);
  const mic = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>';
  const clk = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

  // ---- 1: พูด/พิมพ์บอกเวลา ----
  await open();
  await add(`<div class="mk-scrim"></div><div class="mk-sheet"><div class="grab"></div><h3>จะให้เตือนตอนไหน</h3><p>พูดได้เลย หรือพิมพ์ก็ได้</p>
    <div class="mk-mic">${mic}</div><p>กำลังฟัง…</p>
    <div class="mk-ex"><i>2 ทุ่ม</i><i>อีก 30 นาที</i><i>พรุ่งนี้เช้า</i><i>ก่อนนอน</i></div>
    <div class="mk-type"><span>หรือพิมพ์ เช่น 6 โมงเย็น</span><b>ตั้ง</b></div></div>`);
  await tag('แบบ 1 · แตะนาฬิกา แล้วพูด'); await shot('v1a');
  await clean(); await setAt(20, 0); await wait(700);
  await add(`<div class="mk-scrim"></div><div class="mk-sheet"><div class="grab"></div><h3>จะให้เตือนตอนไหน</h3>
    <div class="mk-heard">“สองทุ่ม”<small>✓ จะเตือนวันนี้ 20:00</small></div><div class="mk-go">เรียบร้อย</div></div>`);
  await tag('แบบ 1 · ได้ยินแล้วตั้งให้เลย'); await shot('v1b');

  // ---- 2: ปุ่มชิปใต้ชื่องาน แตะครั้งเดียว ----
  await open();
  const chips = on => page.evaluate(([clk, on]) => {
    const head = document.querySelector('#pane-note .fhead');
    head.insertAdjacentHTML('afterend', `<div class="mk-chips"><span class="lb">${clk}เตือน</span>${['+30 นาที', '+1 ชม.', '2 ทุ่ม', 'พรุ่งนี้เช้า'].map(x => `<button class="${x === on ? 'on' : ''}">${x === on ? '✓ ' : ''}${x}</button>`).join('')}</div>`);
  }, [clk, on]);
  await chips(''); await tag('แบบ 2 · ปุ่มใต้ชื่องาน'); await shot('v2a');
  await setAt(20, 0); await wait(700); await page.evaluate(() => document.querySelector('.mk-chips')?.remove()); await chips('2 ทุ่ม');
  await add('<div class="mk-toast">จะเตือน "ความทรงจำ" วันนี้ 20:00</div>');
  await tag('แบบ 2 · แตะครั้งเดียวจบ'); await shot('v2b');

  // ---- 3: หมุนหน้าปัด ----
  await open();
  const dial = (h, ampm, big) => {
    const nums = Array.from({ length: 12 }, (_, k) => { const n = k + 1, a = n / 12 * Math.PI * 2, r = 100; return `<i class="${n === h ? 'on' : ''}" style="left:${125 + Math.sin(a) * r}px;top:${125 - Math.cos(a) * r}px">${n}</i>`; }).join('');
    const deg = h / 12 * 360 + 180;
    return `<div class="mk-scrim"></div><div class="mk-sheet"><div class="grab"></div><h3>ลากเข็มไปที่เวลา</h3>
      <div class="mk-dial">${nums}<span class="hand" style="transform:rotate(${deg}deg)"></span><span class="hub"></span></div>
      <div class="mk-ampm"><b class="${ampm === 'am' ? 'on' : ''}">เช้า</b><b class="${ampm === 'pm' ? 'on' : ''}">บ่าย/เย็น</b></div>
      <div class="mk-big">${big}</div><div class="mk-go">ตั้งเตือน</div></div>`;
  };
  await add(dial(8, 'pm', 'วันนี้ 20:00')); await tag('แบบ 3 · แตะนาฬิกา แล้วลากเข็ม'); await shot('v3a');
  await clean(); await setAt(20, 0); await wait(700);
  await add('<div class="mk-toast">จะเตือน "ความทรงจำ" วันนี้ 20:00</div>');
  await tag('แบบ 3 · ปล่อยมือ = ตั้งแล้ว'); await shot('v3b');
  await browser.close();

  // รวมเป็นภาพเดียว 3 แถว × 2
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 860, height: 600 }, deviceScaleFactor: 1 });
  const img = f => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  const rows = [['1', 'พูดหรือพิมพ์บอกเวลา (แบบ Grok) — แตะนาฬิกา พูด "2 ทุ่ม" จบ', 0], ['2', 'ปุ่มใต้ชื่องาน — แตะครั้งเดียว ไม่มีกล่องเด้ง', 2], ['3', 'หมุนหน้าปัด — ลากเข็มไปที่เวลา', 4]];
  await p.setContent(`<style>body{margin:0;padding:24px;background:#E7EBF3;font-family:Anuphan,sans-serif;color:#0B1B4D;width:812px}
    h1{margin:0 0 4px;font-size:26px}p.s{margin:0 0 20px;color:#5E6B85;font-size:15px}.r{margin-bottom:26px}.r h2{margin:0 0 10px;font-size:19px}
    .g{display:grid;grid-template-columns:1fr 1fr;gap:16px}img{width:100%;border-radius:22px;box-shadow:0 6px 20px rgba(11,27,77,.18)}</style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anuphan:wght@500;700&display=swap">
    <h1>ตั้งเวลาเตือนให้ง่ายที่สุด · 3 แบบ</h1><p class="s">ซ้าย = ตอนตั้ง · ขวา = ตั้งเสร็จ (นาฬิกามุมขวาบนมีเวลาติด) · ธีมกลางคืน</p>
    ${rows.map(([k, d, i]) => `<div class="r"><h2>แบบ ${k} · ${d}</h2><div class="g"><img src="${img(shots[i])}"><img src="${img(shots[i + 1])}"></div></div>`).join('')}`);
  await wait(1200);
  const outFile = path.join(OUT, 'sabaii-remind-easy.jpg');
  await p.screenshot({ path: outFile, fullPage: true, type: 'jpeg', quality: 85 });
  await b.close();
  console.log('saved', outFile);
}
main().catch(e => { console.error(e); process.exit(1); });
