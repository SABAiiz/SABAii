// หลังบ้านรอบสอง: หน้าผู้ใช้ · การใช้งาน · ระบบ ในเบราว์เซอร์จริง ต่อกับ Postgres จริงในเครื่อง — ไม่ต่อเน็ต ไม่แตะฐานข้อมูลจริง
//   node tests/hub-pages.e2e.cjs [โฟลเดอร์เก็บภาพ]     SITE=dist = ทดสอบตัวที่ย่อแล้ว · ไม่มี Postgres = ข้าม
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = process.env.SITE || path.join(__dirname, '..'), SHOTS = process.argv[2], BASE = 'https://sabaii.test/hub/', NEW = /^hub_(people|person|person_find|person_email|usage|system|totals|rooms|active|study)$/;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const CSP = JSON.parse(fs.readFileSync(path.join(__dirname, '../vercel.json'), 'utf8')).headers.find(h => h.source.startsWith('/hub/')).headers.find(h => h.key === 'Content-Security-Policy').value;
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, lit = v => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' && !ok ? '  — ' + x : ''}`); };
(async () => {
  const { startDb } = await import('./db/pg.mjs'), db = startDb(); if (!db) { console.log('ข้าม: เครื่องนี้ไม่มี Postgres'); return; }
  const browser = await chromium.launch(), net = { old: false, down: false, web: true }, calls = [];
  try {
    for (const f of ['seed-hub', 'seed-hub-pages']) db.psql(fs.readFileSync(path.join(__dirname, `db/${f}.sql`), 'utf8'));
    const open = async (hash = '', { width = 1280, t = 'light', uid = id(1) } = {}) => {
      const ctx = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'th-TH', colorScheme: t, isMobile: width < 700, hasTouch: width < 700, permissions: ['clipboard-read', 'clipboard-write'] });
      await ctx.addInitScript(s => localStorage.setItem('sabaii-auth', s), JSON.stringify({ access_token: uid, refresh_token: 'R', expires_at: 4102444800000, user: { id: uid, email: 'me@test.test' } }));
      await ctx.route('https://sabaii.test/**', r => { const u = new URL(r.request().url()).pathname; if (u === '/app/') return r.fulfill({ status: net.web ? 200 : 500, body: '' }); if (u === '/hub/maps/version.json' && !process.env.SITE) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"v":"0.99.45","min":false}' });
        let f = path.join(ROOT, decodeURIComponent(u)); if (f.endsWith('/')) f += 'index.html'; return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'content-security-policy': CSP }, body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
      await ctx.route('https://*.supabase.co/**', async r => {
        const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, json = (status, b) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); const fn = new URL(q.url()).pathname.split('/').pop(); calls.push(fn);
        if (net.old && NEW.test(fn)) return json(404, { code: 'PGRST202', message: 'not found' }); if (net.down && NEW.test(fn)) return r.abort();
        try { return json(200, db.rpc({ as: 'authenticated', uid: (q.headers().authorization || '').replace('Bearer ', '') }, fn, Object.entries(q.postData() ? JSON.parse(q.postData()) : {}).map(([k, v]) => `${k} => ${lit(v)}`).join(', '))); }
        catch (e) { return json(e.code === '42501' ? 403 : 400, { code: e.code, message: /ERROR:\s+\w+: (.*)/.exec(e.message)?.[1] || e.message }); } });
      const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errs.push(m.text()); });
      await p.goto(BASE + hash); return p;
    };
    const h1 = p => p.locator('h1').innerText(), see = (p, t) => p.getByText(t).first().waitFor({ timeout: 6000 }).then(() => true, () => false), tap = (p, name) => p.getByRole('button', { name, exact: true }).first().click(), text = p => p.locator('body').innerText();
    const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); } }, stray = p => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT), a = []; while (w.nextNode()) if (/^(0|false|true)$/.test(w.currentNode.data.trim()) && !w.currentNode.parentElement.closest('.n,svg')) a.push(w.currentNode.parentElement.className); return a.join(); }), junk = t => /NaN|undefined|\bnull\b|\[object/.test(t), J = a => +db.psql(`select count(*) from private.hub_journal where action = '${a}'`);

    db.psql(`insert into private.classroom_links (user_id, token, email, state, synced_at) select ('00000000-0000-4000-8000-' || lpad((1060 + g)::text, 12, '0'))::uuid, repeat('x', 30), 'k@school.test', (array['ok','revoked','blocked'])[g], now() - interval '20 minutes' from generate_series(1, 3) g`);
    let p = await open('#/people', { uid: id(20) }); check('ผู้ใช้ทั่วไปเปิดหน้าผู้ใช้ตรง ๆ = ไม่เห็นอะไร', await see(p, 'บัญชีนี้ไม่ใช่ผู้ดูแล') && !calls.some(c => NEW.test(c))); await p.context().close();

    // ---- ผู้ใช้
    p = await open('#/people'); check('หน้าผู้ใช้: หัวข้อบอกคนใหม่ 7 วัน', await see(p, 'สมัครแล้วใช้ต่อไหม') && /^7 วันนี้มีคนใหม่ \d+ คน/.test(await h1(p)), await h1(p));
    let t = await text(p); check('ผู้ใช้: ไม่มีค่าหลุด ไม่มีอีเมล', !junk(t) && !/@school\.test/.test(t)); check('ผู้ใช้: ตารางรายสัปดาห์ 8 แถว สัปดาห์นี้ยังนับอยู่', await p.locator('.coh tbody tr').count() === 8 && /ยังนับอยู่/.test(await p.locator('.coh tbody tr').first().innerText())); await shot(p, 'people');
    const on = +db.psql("select count(*) from public.profiles where last_seen_at >= private.day0((now() at time zone 'Asia/Bangkok')::date)"); check('ผู้ใช้: รายชื่อคนใช้วันนี้ 10 คนแรก จำนวนตรง', await see(p, `วันนี้มีคนใช้ ${on} คน`) && await p.locator('.active .todo').count() === Math.min(10, on), on);
    if (on > 10) { await p.locator('.active .key button').click(); await p.waitForTimeout(200); check('ผู้ใช้: กดดูทั้งหมด = ครบ', await p.locator('.active .todo').count() === Math.min(200, on)); }
    const f0 = J('find'); await p.fill('#q', 'x'); await p.press('#q', 'Enter'); check('ค้นสั้นเกิน = บอก ไม่จด', await see(p, 'พิมพ์อย่างน้อย 2 ตัวอักษร') && J('find') === f0);
    await p.fill('#q', 'ไม่มีคนนี้แน่'); await tap(p, 'ค้นหา'); check('ไม่เจอ = บอกวิธีค้น', await see(p, 'ไม่เจอ "ไม่มีคนนี้แน่"'));
    await p.fill('#q', 'kid50@'); await tap(p, 'ค้นหา'); await p.locator('.found:not(.active) .todo').first().waitFor(); check('ค้นด้วยต้นอีเมลเจอคนเดียว อีเมลปิดบางส่วน', await p.locator('.found:not(.active) .todo').count() === 1 && /ki•••@school\.test/.test(await p.locator('.found:not(.active)').innerText()));
    check('ค้นแล้วถูกจด และขึ้นในประวัติ', J('find') === f0 + 2 && await see(p, /ค้นหา ki•••@/)); check('คำที่พิมพ์ยังอยู่ และเคอร์เซอร์ไม่หาย', await p.inputValue('#q') === 'kid50@'); await shot(p, 'find');

    // ---- บัญชีเดียว
    await p.locator('.found:not(.active)').getByRole('button', { name: 'เปิดดู' }).click(); check('เปิดบัญชี: บอกสิ่งที่น่าจะเกี่ยว', await see(p, 'บัญชีนี้') && /น่าจะเกี่ยว/.test(await p.locator('.lead h2').first().innerText())); t = await text(p); check('บัญชี: AI ครบโควตาวันนี้ และไม่มีเครื่องรับแจ้งเตือน', /ใช้ครบ 40 ครั้ง/.test(t) && /ไม่มีเครื่องไหนเปิดรับแจ้งเตือน/.test(t) && !junk(t), t.slice(0, 400));
    check('บัญชี: ไม่มีเลข 0 หลุดมาลอย ๆ', await stray(p) === '', await stray(p)); check('เปิดดูถูกจด ยังไม่เห็นอีเมลเต็ม', J('open') === 1 && !/kid50@/.test(t)); await shot(p, 'person'); await tap(p, 'ดูอีเมลเต็ม'); check('กดดูอีเมลเต็ม = เห็นและถูกจด', await see(p, 'kid50@school.test') && J('email') === 1);
    await tap(p, 'คัดลอกให้ Claude'); const clip = await p.evaluate(() => navigator.clipboard.readText()); check('คัดลอกให้ Claude: ไม่มีชื่อ อีเมล หรือรหัสบัญชี', /AI: วันนี้ใช้ครบ/.test(clip) && !/@school|00000000|น้ำฝน|ภูผา|ใบเฟิร์น|ต้นกล้า|มะปราง|ปาล์ม/.test(clip), clip);
    await p.getByRole('link', { name: 'กลับไปหน้าผู้ใช้' }).click(); await see(p, 'สมัครแล้วใช้ต่อไหม'); await p.goto(BASE + '#/people/' + id(1051)); check('เปิดบัญชีอื่น: อีเมลเต็มของคนก่อนไม่ค้าง', await see(p, 'บัญชีนี้') && !/kid5\d@/.test(await text(p)));
    await p.goto(BASE + '#/people/' + id(777777)); check('บัญชีที่ถูกลบ = บอกตรง ๆ', await see(p, /อาจถูกลบไปแล้ว/));

    // ---- การใช้งาน
    await p.getByRole('link', { name: 'การใช้งาน' }).click(); check('การใช้งาน: หัวข้อเป็นจำนวนจริง', await see(p, 'งานที่จดต่อวัน') && /^7 วันนี้จดงานไป/.test(await h1(p))); t = await text(p); check('การใช้งาน: AI ครบโควตา 2 คน · 69 เครื่อง', /2 คนใช้ AI จนครบ 40 ครั้ง/.test(t) && /69 เครื่องเปิดรับแจ้งเตือน/.test(t) && !junk(t)); await shot(p, 'usage');
    const n = db.psql("select count(*) from public.items where kind = 'task' and data->>'source' is distinct from 'sample' and (private.safe_ts(data->>'created_at') at time zone 'Asia/Bangkok')::date > (now() at time zone 'Asia/Bangkok')::date - 7 and private.safe_ts(data->>'created_at') <= now()"); check('การใช้งาน: งาน 7 วันตรงกับฐานข้อมูล', (await p.locator('.vit .v').first().innerText()).replace(/\D/g, '') === n, n);

    check('การใช้งาน: Classroom บอกคนที่หลุด', await see(p, 'Classroom ของ 2 จาก 3 คนมีปัญหา') && !/@school\.test/.test(await text(p)));
    await p.locator('.rooms tbody tr').first().waitFor(); check('การใช้งาน: รายชื่อห้องครบทุกห้อง', await p.locator('.rooms tbody tr').count() === +db.psql('select count(*) from public.rooms') && await see(p, /ห้องทั้งหมด \d+ ห้อง/) && !junk(await p.locator('.rooms').innerText()));

    // ---- ความเห็น
    await p.getByRole('link', { name: 'ความเห็น' }).click(); check('ความเห็น: ยังไม่มีใครตอบ = บอกว่าคำตอบมาจากไหน', await see(p, 'ยังไม่มีใครตอบแบบสอบถาม'));
    db.psql(`insert into private.study_answers (source, answers, contact) select 'app', jsonb_build_object('v', 3, 'level', (array['m13','m46','uni'])[1 + g % 3], 'shots', jsonb_build_object('home', (array['love','love','meh'])[1 + g % 3], 'listen', (array['love','no','skip','love'])[1 + g % 4], 'timer', (array['no','meh','love'])[1 + g % 3], 'library', (array['no','love'])[1 + g % 2], 'notebook', (array['skip','love','meh'])[1 + g % 3], 'room', (array['love','meh','love','love'])[1 + g % 4]), 'why', jsonb_build_object('library', (array['busy','confuse'])[1 + g / 2 % 2], 'timer', 'ugly'), 'best', (array['home','listen','room','home'])[1 + g % 4], 'less', (array['lots','some','same','new'])[1 + g % 4], 'miss', (array['very','some','no'])[1 + g % 3], 'annoy', array[(array['slow','find','none'])[1 + g % 3]], 'wtp', (array['w0','w29','w49'])[1 + g % 3], 'wish', case when g % 5 = 0 then 'อยากให้มีโหมด <b>ตารางเรียน</b> ใส่ทีเดียวทั้งเทอม' end), case when g = 5 then '@classrep' end from generate_series(1, 24) g; insert into private.study_answers (source, answers) select 'line', '{"v":2,"uses":"never","level":"m46","late":"n2","shots":{"home":"love","room":"no"},"why":{"room":"need"},"best":"home","pains":["clash","forget"],"wtp":"w0"}'::jsonb from generate_series(1, 4)`);
    await tap(p, 'โหลดใหม่'); check('ความเห็น: จำนวนคนตอบ กลุ่มคนใช้แอปมาก่อน', await see(p, 'มีคนตอบแบบสอบถาม 28 คน') && await see(p, 'คนใช้แอปบอกว่ายังไง')); t = await text(p); check('ความเห็น: สรุปและกราฟครบ ข้อความเป็นตัวหนังสือล้วน', /33% จะเสียดายมาก/.test(t) && /<b>ตารางเรียน<\/b>/.test(t) && /@classrep/.test(t) && await p.locator('.qs .sheet').count() === 6 && await p.locator('.sf').count() === 6 && /ไม่ชอบเพราะ/.test(t) && !junk(t), t.slice(0, 600)); await shot(p, 'survey');
    const [file] = await Promise.all([p.waitForEvent('download'), tap(p, 'ดาวน์โหลด CSV ทั้งหมด')]), csv = fs.readFileSync(await file.path(), 'utf8'); check('ความเห็น: CSV ครบทุกคน และ @ ไม่กลายเป็นสูตร', csv.split('\n').length === 29 && csv.includes(`"'@classrep"`));
    await tap(p, 'คนที่ยังไม่ใช้ 4'); check('ความเห็น: สลับกลุ่ม', await see(p, 'คนที่ยังไม่ใช้เจออะไรอยู่') && await see(p, 'อยากใช้หน้าไหน') && await see(p, /ไม่อยากใช้เพราะ ไม่จำเป็น 4/) && await see(p, /ตอบแค่ 4 คน/));

    // ---- ระบบ
    await p.getByRole('link', { name: 'ระบบ' }).click(); check('ระบบ: โควตา เว็บ งานอัตโนมัติ ครบ', await see(p, 'โควตาแผนฟรีของ Supabase') && await see(p, /เปิดได้ ตอบใน/)); t = await text(p); check('ระบบ: บอกงานที่ล้มเหลว ชื่อที่อ่านรู้เรื่อง ไม่มีอีเมลหลุด', /งานล้างการปิดสิทธิ์ที่หมดเวลาล้มเหลว/.test(t) && !/kid@school/.test(t) && !junk(t)); check('ระบบ: ส่งแจ้งเตือนมีสาเหตุที่ไม่สำเร็จ', /ยังไม่ได้ตั้งกุญแจส่งเข้าแอป Android/.test(t)); await shot(p, 'system');
    net.down = true; await tap(p, 'โหลดใหม่'); check('เน็ตหลุด: ตัวเลขเดิมอยู่ พร้อมบอกว่าเป็นของเวลาไหน', await see(p, /อัปเดตไม่สำเร็จ/) && await p.locator('.mt').count() === 4); net.down = false; net.web = false; await tap(p, 'โหลดใหม่'); check('เว็บล่ม = บอกเป็นหัวข้อ', await p.locator('h1', { hasText: 'เว็บเปิดไม่ได้ตอนนี้' }).waitFor().then(() => true, () => false)); net.web = true;
    // ใกล้เต็ม → ขึ้นหน้าวันนี้เอง
    db.psql("insert into storage.objects (bucket_id, name, owner_id, metadata) values ('attachments', 'big', 'x', '{\"size\": 700000000}')"); await p.evaluate(() => { location.hash = '#/'; }); await p.reload(); check('รูปใกล้เต็มโควตา = ขึ้นหน้าวันนี้เป็นเรื่องด่วน', await see(p, /รูปและไฟล์ใช้ไป 9\d% ของแผนฟรี/)); await tap(p, 'ดูโควตา'); check('กดแล้วไปหน้าระบบ', await see(p, 'โควตาแผนฟรีของ Supabase'));
    check('คอม: ไม่มี error ในหน้า (รวม CSP)', !p.errs.length, p.errs.join(' | ')); db.psql("delete from storage.objects where name = 'big'"); await tap(p, 'ออกจากระบบ'); check('ออกจากระบบ = ข้อมูลหายจากหน้า', await see(p, 'เข้าหลังบ้าน') && !(await p.locator('.sheet').count())); await p.context().close();

    // ---- ยังไม่ได้รัน 0034: หน้าเดิมใช้ได้ หน้าใหม่บอกว่าขาดไฟล์ไหน
    net.old = true; p = await open(); check('ยังไม่รัน 0034: หน้าวันนี้ใช้ได้ตามเดิม ไม่พูดถึงโควตา', await see(p, 'ตัวเลขสำคัญ') && !/โควตา Supabase/.test(await text(p))); check('ยังไม่รัน 0036: บอกว่าตัวเลข 7 วัน 30 วันรอไฟล์ไหน', await see(p, /20261226_0036_dev_hub_totals\.sql/)); await p.getByRole('link', { name: 'ผู้ใช้' }).click(); check('หน้าใหม่บอกไฟล์ที่ต้องรัน', await see(p, /20261226_0034_dev_hub_pages\.sql/)); net.old = false; await tap(p, 'ลองอีกครั้ง'); check('รันแล้วกดลองอีกครั้ง = ใช้ได้', await see(p, 'สมัครแล้วใช้ต่อไหม')); await p.context().close();

    // ---- มือถือ + มืด
    await Promise.all(['light', 'dark'].map(async t => { const m = await open('#/people', { width: 390, t }); for (const [h, w] of [['people', 'สมัครแล้วใช้ต่อไหม'], ['usage', 'งานที่จดต่อวัน'], ['survey', 'คนใช้แอปบอกว่ายังไง'], ['system', 'โควตาแผนฟรีของ Supabase'], ['people/' + id(1050), 'บัญชีนี้']]) {
      await m.goto(BASE + '#/' + h); await see(m, w); const k = h.split('/').length > 1 ? 'person' : h, o = await m.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('button,main a,nav a')].filter(e => e.checkVisibility() && !e.closest('.mt') && e.getBoundingClientRect().height < 40).map(e => e.textContent).join()]); check(`มือถือ ${t} ${k}: ไม่ล้นจอ ปุ่มกดง่าย`, o[0] <= 0 && !o[1], o.join(' ')); await shot(m, `m-${k}-${t}`); }
      check(`มือถือ ${t}: ไม่มี error`, !m.errs.length, m.errs.join()); await m.context().close(); }));
    if (SHOTS) for (const k of ['people', 'usage', 'survey', 'system']) { p = await open('#/' + k, { t: 'dark' }); await p.locator('.lead').first().waitFor(); await shot(p, k + '-dark'); await p.context().close(); }

    // ---- วันแรกหลังรัน SQL: แทบไม่มีข้อมูล
    db.psql('truncate private.daily_activity, private.push_days, private.push_fails, private.size_days, private.ai_usage, private.deleted_accounts, public.push_subs, cron.job_run_details, net._http_response, private.hub_journal'); p = await open('#/system'); check('วันแรก ระบบ: ยังไม่ได้เก็บข้อมูล ไม่ใช่ 0%', await see(p, /กำลังเก็บข้อมูล 0 จาก 7 วัน/) && await see(p, /ยังไม่ได้เก็บข้อมูล เริ่มนับ/) && !junk(await text(p)));
    await p.goto(BASE + '#/people'); check('วันแรก ผู้ใช้: บอกว่ายังไม่ได้เก็บ', await see(p, 'ยังไม่ได้เก็บ') && !junk(await text(p))); await p.goto(BASE + '#/usage'); check('วันแรก การใช้งาน: เปิดได้', await see(p, 'ยังไม่มีเครื่องไหนเปิดรับแจ้งเตือน') && !junk(await text(p))); check('วันแรก: ไม่มี error', !p.errs.length, p.errs.join()); await p.context().close();
  } catch (e) { bad++; console.log('ตก    เทสต์ล้มกลางทาง — ' + e.message); } finally { await browser.close(); db.stop(); }
  console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
