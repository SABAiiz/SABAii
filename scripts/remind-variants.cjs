// ภาพเสนอ: ตั้งเตือนจากหน้าโน้ตงาน 3 แบบ (ก ข ค) บนหน้าจอจริง ธีมกลางคืน → mockups/sabaii-remind-variants.jpg
//   node scripts/remind-variants.cjs   (ใช้ Supabase ปลอมจาก tests/fake-login.cjs · ไม่แตะข้อมูลจริง)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { signedIn } = require('../tests/fake-login.cjs');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'mockups');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'remind-'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ชิ้นส่วนที่ใส่ลงหน้าจริง (สไตล์ใช้ตัวแปรสีของธีมโน้ต --n-*)
const CSS = `
.mk-bell { position: relative; }
.mk-bell b { position: absolute; left: 50%; bottom: -9px; transform: translateX(-50%); font: 800 10.5px/1 Inter, sans-serif; background: var(--n-fill); color: #1C1305; padding: 3px 5px; border-radius: 7px; white-space: nowrap; }
.mk-heads { display: flex; gap: 8px; }
.mk-strip { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 14px; border-radius: 16px; background: var(--n-2bg); color: var(--n-2ink); border: 1.5px solid var(--n-2bd); font-size: 15px; font-weight: 700; }
.mk-strip .i { width: 20px; height: 20px; color: var(--n-fill); }
.mk-strip span { flex: 1; } .mk-strip small { font-weight: 600; opacity: .7; font-size: 13.5px; }
.mk-strip em { font-style: normal; color: var(--n-fill); font-weight: 800; }
.mk-split { display: grid; grid-template-columns: 1.6fr 1fr; gap: 10px; }
.mk-later { height: 56px; border-radius: var(--n-btn-r); background: var(--n-2bg); color: var(--n-2ink); border: 1.5px solid var(--n-2bd); display: flex; align-items: center; justify-content: center; gap: 7px; font-weight: 800; font-size: 15.5px; line-height: 1.15; }
.mk-later .i { width: 19px; height: 19px; color: var(--n-fill); }
.mk-later span small { display: block; font-size: 11.5px; font-weight: 600; opacity: .7; }
.mk-tag { position: fixed; z-index: 9999; top: 10px; left: 50%; transform: translateX(-50%); background: #FFB454; color: #1C1305; font: 800 15px/1 Anuphan, sans-serif; padding: 9px 14px; border-radius: 12px; box-shadow: 0 4px 14px rgba(0,0,0,.35); white-space: nowrap; }
.mk-scrim { position: fixed; inset: 0; z-index: 9990; background: rgba(4,6,12,.55); }
.mk-sheet { position: fixed; z-index: 9995; left: 0; right: 0; bottom: 0; background: #151A26; color: #F3F5FA; border-radius: 26px 26px 0 0; padding: 12px 18px 26px; font-family: Anuphan, sans-serif; box-shadow: 0 -10px 30px rgba(0,0,0,.4); }
.mk-sheet .grab { width: 40px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.18); margin: 0 auto 14px; }
.mk-sheet h3 { margin: 0; font-size: 21px; font-weight: 700; }
.mk-sheet p { margin: 4px 0 16px; color: #9AA3B8; font-size: 14px; }
.mk-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.mk-opt { border-radius: 18px; background: rgba(255,255,255,.06); border: 1.5px solid rgba(255,255,255,.08); padding: 14px; text-align: left; }
.mk-opt b { display: block; font-size: 16px; font-weight: 700; color: #F3F5FA; }
.mk-opt strong { display: block; margin-top: 4px; font: 800 24px/1.1 Anuphan, sans-serif; color: #FFB454; }
.mk-opt.on { background: rgba(255,180,84,.14); border-color: #FFB454; }
.mk-opt.own strong { font-size: 17px; color: #C9D0E0; margin-top: 8px; }
.mk-off { margin-top: 14px; display: flex; justify-content: space-between; align-items: center; font-size: 14px; color: #9AA3B8; }
.mk-off button { color: #FF8E8E; font-weight: 700; font-size: 14.5px; }
.mk-note { margin-top: 12px; font-size: 13px; color: #7F889C; line-height: 1.5; }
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
  const open = async () => { await page.evaluate(() => document.querySelectorAll('.mk-scrim,.mk-sheet,.mk-tag').forEach(e => e.remove())); await page.evaluate(i => window.__ui.openNotes(i), id); await wait(1200); };
  const tag = t => page.evaluate(t => document.body.insertAdjacentHTML('beforeend', `<div class="mk-tag">${t}</div>`), t);
  const sheet = (title, sub, active, note) => page.evaluate(([title, sub, active, note]) => {
    const opts = [['อีก 1 ชั่วโมง', '18:47'], ['คืนนี้', '20:00'], ['พรุ่งนี้เช้า', '07:00'], ['เลือกเวลาเอง', 'วัน · เวลา']];
    document.body.insertAdjacentHTML('beforeend', `<div class="mk-scrim"></div><div class="mk-sheet"><div class="grab"></div><h3>${title}</h3><p>${sub}</p>
      <div class="mk-grid">${opts.map(([b, s], i) => `<button class="mk-opt${i === active ? ' on' : ''}${i === 3 ? ' own' : ''}"><b>${b}</b><strong>${s}</strong></button>`).join('')}</div>
      <div class="mk-off"><span>ตอนนี้: เตือนตามวิชา ไทย 19:00</span><button>ไม่เตือนงานนี้</button></div>${note ? `<div class="mk-note">${note}</div>` : ''}</div>`);
  }, [title, sub, active, note]);
  const bellSvg = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/></svg>';

  // ---- ก: กระดิ่งคู่ดินสอ (มุมขวาบนของแผ่น) มีเวลาเตือนติดใต้ปุ่ม ----
  await open();
  await page.evaluate(svg => {
    const ed = document.querySelector('#pane-note .fhead .nedit');
    const bell = ed.cloneNode(true); bell.classList.add('mk-bell'); bell.innerHTML = svg + '<b>20:00</b>';
    const box = document.createElement('div'); box.className = 'mk-heads'; ed.replaceWith(box); box.append(bell, ed);
  }, bellSvg);
  await tag('แบบ ก · กระดิ่งข้างดินสอ'); await shot('a1');
  await sheet('เตือนงานนี้', 'ความทรงจำ · เลยกำหนดเมื่อวาน', 1); await tag('แบบ ก · แตะกระดิ่ง'); await shot('a2');

  // ---- ข: แถบ "เตือนฉัน" ใต้ปุ่มหลัก · ระหว่างทำ = เด้งเมื่อครบเวลา ----
  await open();
  await page.evaluate(svg => { const ctl = document.querySelector('#pane-note .fctl'); ctl.insertAdjacentHTML('afterend', `<button class="mk-strip">${svg}<span>เตือนฉัน <em>คืนนี้ 20:00</em></span><small>เปลี่ยน ›</small></button>`); }, bellSvg);
  await tag('แบบ ข · แถบเตือนใต้ปุ่มเริ่ม'); await shot('b1');
  await page.evaluate(() => document.querySelector('#pane-note .fstart').click()); await wait(1500);
  await page.evaluate(svg => { document.querySelector('.mk-strip')?.remove(); const ctl = document.querySelector('#pane-note .fctl'); ctl.insertAdjacentHTML('afterend', `<button class="mk-strip">${svg}<span>เด้งเตือนเมื่อครบ <em>25 นาที</em></span><small>แม้ปิดแอป</small></button>`); }, bellSvg);
  await tag('แบบ ข · ระหว่างทำ'); await shot('b2');

  // ---- ค: ปุ่มหลักแบ่งสอง "เริ่มทำ" | "ทำทีหลัง" (ยังไม่พร้อม = ตั้งเตือนแทน) ----
  await page.evaluate(i => window.__sabaii.patchTask(i, { status: 'todo', started_at: null, paused_at: null }), id);
  await open();
  await page.evaluate(svg => {
    const ctl = document.querySelector('#pane-note .fctl'); const start = ctl.querySelector('.fstart');
    ctl.className = 'fctl mk-split';
    ctl.insertAdjacentHTML('beforeend', `<button class="mk-later">${svg}<span>ทำทีหลัง<small>เตือนฉัน</small></span></button>`);
  }, bellSvg);
  await tag('แบบ ค · ปุ่ม "ทำทีหลัง"'); await shot('c1');
  await sheet('ทำทีหลัง เตือนฉันตอน…', 'ความทรงจำ · เลยกำหนดเมื่อวาน', 0, 'ถึงเวลาแล้วจะเด้งชื่องานนี้ แตะแล้วเปิดหน้านี้พร้อมปุ่ม "เริ่มทำ"');
  await tag('แบบ ค · แตะ "ทำทีหลัง"'); await shot('c2');
  await browser.close();

  // รวมเป็นภาพเดียว 3 แถว × 2
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 860, height: 600 }, deviceScaleFactor: 1 });
  const img = f => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  const rows = [['ก', 'กระดิ่งข้างดินสอ — เห็นเวลาเตือนตลอด แตะแล้วเลือกเวลา', 0], ['ข', 'แถบ "เตือนฉัน" ใต้ปุ่มเริ่ม — ระหว่างทำเปลี่ยนเป็นเตือนเมื่อครบเวลา', 2], ['ค', 'ปุ่ม "ทำทีหลัง" คู่ปุ่มเริ่ม — ยังไม่ทำตอนนี้ก็ตั้งเตือนในแตะเดียว', 4]];
  await p.setContent(`<style>body{margin:0;padding:24px;background:#E7EBF3;font-family:Anuphan,sans-serif;color:#0B1B4D;width:812px}
    h1{margin:0 0 4px;font-size:26px}p.s{margin:0 0 20px;color:#5E6B85;font-size:15px}.r{margin-bottom:26px}.r h2{margin:0 0 10px;font-size:19px}
    .g{display:grid;grid-template-columns:1fr 1fr;gap:16px}img{width:100%;border-radius:22px;box-shadow:0 6px 20px rgba(11,27,77,.18)}</style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anuphan:wght@500;700&display=swap">
    <h1>ตั้งเตือนจากหน้าโน้ตงาน · 3 แบบ</h1><p class="s">ทุกแบบ: เตือนเฉพาะงานนี้ ตามเวลาที่เลือก (แทนเวลาของวิชา) · ธีมกลางคืน</p>
    ${rows.map(([k, d, i]) => `<div class="r"><h2>แบบ ${k} · ${d}</h2><div class="g"><img src="${img(shots[i])}"><img src="${img(shots[i + 1])}"></div></div>`).join('')}`);
  await wait(1200);
  const outFile = path.join(OUT, 'sabaii-remind-variants.jpg');
  await p.screenshot({ path: outFile, fullPage: true, type: 'jpeg', quality: 85 });
  await b.close();
  console.log('saved', outFile);
}
main().catch(e => { console.error(e); process.exit(1); });
