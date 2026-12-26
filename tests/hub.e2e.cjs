// หลังบ้าน /hub/ ในเบราว์เซอร์จริง ต่อกับ Postgres จริงในเครื่อง (migration ครบทุกไฟล์) — ไม่ต่อเน็ต ไม่แตะฐานข้อมูลจริง
//   node tests/hub.e2e.cjs [โฟลเดอร์เก็บภาพ]     เครื่องไม่มี Postgres = ข้าม
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const ROOT = process.env.SITE || path.join(__dirname, '..'), SHOTS = process.argv[2], BASE = 'https://sabaii.test/hub/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const CSP = JSON.parse(fs.readFileSync(path.join(__dirname, '../vercel.json'), 'utf8')).headers.find(h => h.source.startsWith('/hub/')).headers.find(h => h.key === 'Content-Security-Policy').value;
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, MSG = id(9003), CARD = id(9004);
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ผ่าน' : 'ตก  '}  ${n}${x !== '' && !ok ? '  — ' + x : ''}`); };
const lit = v => (v === null || v === undefined ? 'null' : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`);
(async () => {
  const { startDb } = await import('./db/pg.mjs'), db = startDb(); if (!db) { console.log('ข้าม: เครื่องนี้ไม่มี Postgres'); return; }
  const browser = await chromium.launch();
  try {
    db.psql(fs.readFileSync(path.join(__dirname, 'db/seed-hub.sql'), 'utf8'));
    for (const w of [7, 8, 9]) db.rpc({ as: 'authenticated', uid: id(w) }, 'report_content', `'message', '${MSG}', 'bully', ${w === 7 ? "'เพื่อนร้องไห้เลย'" : 'null'}`);
    db.rpc({ as: 'authenticated', uid: id(10) }, 'report_content', `'card', '${CARD}', 'spam'`);
    const net = { down: false, noSql: false }, calls = [];
    const open = async ({ uid = id(1), width = 1280, height = 900, t = 'light', dsf = 1 } = {}) => {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, locale: 'th-TH', colorScheme: t, isMobile: width < 700, hasTouch: width < 700, permissions: ['clipboard-read', 'clipboard-write'] });
      if (uid) await ctx.addInitScript(s => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem('sabaii-auth', s); } }, JSON.stringify({ access_token: uid, refresh_token: 'R', expires_at: 4102444800000, user: { id: uid, email: 'me@test.test' } }));
      await ctx.route('https://sabaii.test/**', r => { let f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
        return r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: r.request().url().startsWith(BASE) ? { 'content-security-policy': CSP } : {}, body: fs.readFileSync(f) }); });
      await ctx.route('https://*.supabase.co/**', async r => {
        const q = r.request(), u = new URL(q.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        const json = (status, b) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
        if (net.down) return r.abort();
        const b = q.postData() ? JSON.parse(q.postData()) : {}, who = (q.headers().authorization || '').replace('Bearer ', ''), as = who ? { as: 'authenticated', uid: who } : { as: 'anon' };
        if (u.pathname === '/auth/v1/otp') { calls.push(b); return b.email === 'me@test.test' ? json(200, {}) : json(422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }); }
        if (u.pathname === '/auth/v1/verify') return b.token === '123456' ? json(200, { access_token: id(1), refresh_token: 'R', expires_in: 3600, user: { id: id(1), email: b.email } }) : json(403, { error_code: 'otp_expired' });
        if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: cors });
        if (u.pathname.startsWith('/storage/')) { const [, bucket, name] = /authenticated\/([^/]+)\/(.+)$/.exec(u.pathname); return db.psql(`select count(*) from storage.objects where bucket_id = ${lit(bucket)} and name = ${lit(decodeURIComponent(name))}`, as) === '1' ? r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: fs.readFileSync(path.join(__dirname, '../icon-512.png')) }) : json(404, {}); }
        if (!u.pathname.startsWith('/rest/v1/rpc/')) return json(200, []);
        const fn = u.pathname.split('/').pop(); calls.push(fn); if (net.noSql) return json(404, { code: 'PGRST202', message: 'not found' });
        try { const out = db.rpc(as, fn, Object.entries(b).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')); if (fn === 'hub_today' && net.hold) await net.hold; return json(200, out); } catch (e) { return json(e.code === '42501' ? 403 : 400, { code: e.code, message: /ERROR:\s+\w+: (.*)/.exec(e.message)?.[1] || e.message }); }
      });
      const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errs.push(m.text()); });
      await p.goto(BASE); return p;
    };
    const h1 = p => p.locator('h1').innerText(), see = (p, t) => p.getByText(t).first().waitFor({ timeout: 6000 }).then(() => true, () => false), tap = (p, name, i = 0) => p.getByRole('button', { name, exact: true }).nth(i).click();
    const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); } };
    const over = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

    // ---- สิทธิ์
    let p = await open({ uid: null });
    check('ยังไม่เข้าสู่ระบบ = เห็นแค่ช่องอีเมล ไม่มีการขอข้อมูล', await h1(p) === 'เข้าหลังบ้าน' && !calls.includes('hub_today'));
    await p.fill('#mail', 'x@test.test'); await tap(p, 'ส่งรหัสไปที่อีเมล'); check('อีเมลที่ไม่มีบัญชี: บอกตรง ๆ และไม่สร้างบัญชีใหม่', await see(p, 'ไม่มีบัญชี SABAii ที่ใช้อีเมลนี้') && calls.every(c => c.create_user === false || typeof c === 'string'));
    await shot(p, 'login'); await p.fill('#mail', 'me@test.test'); await tap(p, 'ส่งรหัสไปที่อีเมล'); await p.fill('#code', '999999'); await tap(p, 'เข้าหลังบ้าน'); check('รหัสผิด = บอกว่าผิด', await see(p, /รหัสหมดอายุหรือไม่ถูกต้อง/));
    await p.fill('#code', '123456'); await tap(p, 'เข้าหลังบ้าน'); check('รหัสถูก = เข้าหลังบ้าน', await see(p, 'ลบบัญชี')); await p.context().close();
    p = await open({ uid: id(20) }); check('ผู้ใช้ทั่วไป = เข้าไม่ได้ ไม่เห็นตัวเลขอะไร', await see(p, 'บัญชีนี้ไม่ใช่ผู้ดูแล') && !(await p.locator('.sheet').count())); await shot(p, 'denied');
    await tap(p, 'เข้าด้วยบัญชีอื่น'); check('เปลี่ยนบัญชีได้', await see(p, 'เข้าหลังบ้าน')); await p.context().close();

    // ---- หน้าวันนี้
    p = await open({ dsf: SHOTS ? 2 : 1 }); await see(p, 'ลบบัญชี'); await shot(p, 'today');
    check('หัวข้อสรุปในประโยคเดียว', /เรื่องต้องรีบดู/.test(await h1(p)), await h1(p));
    const lead = await p.locator('.lead').innerText(); check('เรื่องด่วนสุด: บอกรุ่นต้นเหตุ จุดที่พัง และเครื่อง', /หลังออกรุ่น 0\.99\.45/.test(lead) && /home\.js/.test(lead) && /iPhone 9 คน Android 5 คน/.test(lead), lead);
    const sum = await p.locator('.lead svg .val').allInnerTexts().then(a => a.filter(x => /^\d+$/.test(x)).reduce((n, x) => n + +x, 0)).catch(() => 0) || await p.locator('.lead svg .val').evaluateAll(a => a.map(x => x.textContent).filter(x => /^\d+$/.test(x)).reduce((n, x) => n + +x, 0));
    check('แท่งในกราฟรวมกันเท่ากับที่เกิดจริง (23)', sum === 23, sum);
    const row = async k => (await p.locator('.tot tbody tr', { hasText: k }).first().locator('.v').allInnerTexts()).map(x => +x.replace(/\D/g, '')), one = q => +db.psql(q), D0 = n => `private.day0((now() at time zone 'Asia/Bangkok')::date - ${n - 1})`;
    check('ภาพรวม: 9 เรื่อง วันนี้ 7 วัน 30 วัน ทั้งหมด', await p.locator('.tot tbody tr').count() === 9 && (await p.locator('.tot thead').innerText()).replace(/\s+/g, ' ').includes('วันนี้ 7 วัน 30 วัน ทั้งหมด'));
    for (const [k, t, c] of [['คนใช้', 'public.profiles', 'last_seen_at'], ['สมัครใหม่', 'public.profiles', 'created_at'], ['ข้อความในห้อง', 'public.room_messages', 'created_at']]) { const w = [1, 7, 30].map(n => one(`select count(*) from ${t} where ${c} >= ${D0(n)}`)).concat(one(`select count(*) from ${t} where ${c} is not null`)), g = await row(k); check(`ภาพรวม: ${k}ตรงกับฐานข้อมูลทุกช่อง`, String(g) === String(w), `${g} ≠ ${w}`); }
    check('ไม่มีอีเมลใครบนหน้า', !/@test\.test/.test(await p.locator('body').innerText()));
    await tap(p, 'คัดลอกให้ Claude แก้'); const clip = await p.evaluate(() => navigator.clipboard.readText()); check('คัดลอกให้ Claude: มีสาเหตุ ตำแหน่ง รุ่น และไม่มีรหัสผู้ใช้', /น่าจะเริ่มจากรุ่น: 0\.99\.45/.test(clip) && /home\.js:812/.test(clip) && !/00000000-0000/.test(clip), clip);
    await tap(p, 'ตรวจอีกครั้ง'); check('ตรวจอีกครั้งแล้วยังอยู่ครบ', await see(p, 'ตรวจอีกครั้ง'));
    net.down = true; await tap(p, 'ตรวจอีกครั้ง'); check('เน็ตหลุด: บอกว่าอัปเดตไม่สำเร็จ และตัวเลขเป็นของเวลาไหน', await see(p, /อัปเดตไม่สำเร็จ/) && (await p.locator('.tot tbody tr').count()) === 9 && await see(p, /ตัวเลขนี้เป็นของ/)); net.down = false; await tap(p, 'ลองอีกครั้ง'); await p.locator('.warn').waitFor({ state: 'detached' });

    // ---- บั๊ก
    await tap(p, 'ดูหลักฐาน'); check('ดูหลักฐาน → เปิดบั๊กตัวนั้น', await see(p, 'ระบบอ่านว่า') && /#\/bugs\//.test(p.url())); await shot(p, 'bugs');
    await tap(p, 'แก้แล้ว'); const dv = await p.locator('dialog input').inputValue(); check('แก้แล้ว: เสนอรุ่นบนเว็บ หรือรุ่นถัดจากที่เจอล่าสุด', dv === (process.env.SITE ? JSON.parse(require('fs').readFileSync(process.env.SITE + '/hub/maps/version.json', 'utf8')).v : '0.99.46'), dv);
    await p.fill('dialog input', 'abc'); await tap(p, 'บันทึก'); check('เลขรุ่นผิดแบบ = บอก ไม่บันทึก', await see(p, /ใส่เลขรุ่นแบบ/)); await p.fill('dialog input', '0.99.46'); await tap(p, 'บันทึก'); await see(p, /ปิดแล้ว ถ้าเจออีก/);
    check('ย้ายไปแท็บแก้แล้ว และฐานข้อมูลจดไว้', await p.getByRole('button', { name: 'แก้แล้ว 1' }).isVisible() && db.psql("select count(*) from private.bug_marks where state = 'fixed' and fixed_in = '0.99.46'") === '1');
    await tap(p, 'เลิกทำ'); await p.getByRole('button', { name: 'แก้แล้ว 0' }).waitFor(); check('เลิกทำได้', db.psql("select count(*) from private.bug_marks where fixed_in = '0.99.46'") === '0');
    { // กด "แก้แล้ว" ตอนที่ข้อมูลเก่ายังโหลดค้างอยู่ → พอโหลดเสร็จ บั๊กต้องหายจากหน้าวันนี้ (เดิมโหลดรอบใหม่ถูกข้าม)
      const back = p.url(); await p.evaluate(() => { location.hash = '#/'; }); await see(p, 'ลบบัญชี'); let go; net.hold = new Promise(r => { go = r; });
      await tap(p, 'ตรวจอีกครั้ง'); await p.waitForTimeout(300); await tap(p, 'แก้แล้ว'); await p.fill('dialog input', '0.99.46'); await tap(p, 'บันทึก'); await p.waitForTimeout(400); net.hold = null; go();
      await see(p, /ปิดแล้ว ถ้าเจออีก/); await p.waitForTimeout(600); const l = await p.locator('.lead').innerText(); check('ปิดบั๊กระหว่างที่หน้ากำลังโหลด: ไม่ค้างข้อมูลเก่า', !/หลังออกรุ่น 0\.99\.45/.test(l), l.split('\n')[0]);
      await tap(p, 'เลิกทำ'); await see(p, /มีบางอย่างพังในหน้าหลัก หลังออกรุ่น/); await p.goto(back); await see(p, 'ระบบอ่านว่า'); }
    await tap(p, 'ไม่ใช่บั๊ก'); await p.getByRole('button', { name: 'ไม่ใช่บั๊ก 1' }).waitFor(); await tap(p, 'เปิดกลับ'); await p.getByRole('button', { name: 'ไม่ใช่บั๊ก 0' }).waitFor(); check('ไม่ใช่บั๊ก → เปิดกลับได้', true);
    db.psql(`select public.log_client_error('{"msg":"<img src=x onerror=alert(1)>","v":"0.99.45","route":"home"}')`, { as: 'anon' }); await p.reload(); await see(p, 'onerror'); check('ข้อความจากเครื่องคนอื่นเป็นตัวหนังสือเฉย ๆ ไม่ทำงาน', !(await p.locator('img').count()) && await see(p, '<img src=x'));
    // แอปรุ่นที่แก้แล้วยังเจอ → กลับมาบนหน้าแรก
    check('บั๊กที่เคยปิด ถูกบอกว่ากลับมาอีก', await see(p, 'กลับมาอีก'));

    // ---- แอปจริงพัง → ส่งเองผ่าน log_client_error → ขึ้นในหลังบ้าน (ไม่มีข้อมูลส่วนตัวติดมา)
    { const a = await open({ uid: id(30), width: 390, height: 844 }); await a.goto(process.env.SITE ? 'https://sabaii.test/app/' : 'https://sabaii.test/'); await a.waitForFunction(() => window.__sabaii, null, { timeout: 15000 });
      await a.evaluate(() => { for (let i = 0; i < 3; i++) setTimeout(() => { throw new TypeError('ทดสอบพัง kid@school.ac.th "เนื้อหาลับ"'); }); }); await a.waitForTimeout(500);
      const row = db.psql("select count(*) || '|' || min(message) || '|' || min(version) || '|' || min(route) || '|' || min(user_id::text) from public.client_errors where message like '%ทดสอบพัง%'"), v = await a.evaluate(() => window.SABAII_VERSION);
      check('แอปพัง 3 ครั้ง = ส่งครั้งเดียว รุ่นและหน้าถูก ไม่มีอีเมลหรือเนื้อหา', row === `1|TypeError: ทดสอบพัง [อีเมล] "…"|${v}|home|${id(30)}`, row);
      check('เปิดแอป = จดรุ่นที่ใช้', db.psql(`select version from private.version_users where user_id = '${id(30)}' order by first_at desc limit 1`) === v); await a.context().close();
      await p.reload(); check('บั๊กจากแอปขึ้นในหลังบ้าน', await see(p, /ทดสอบพัง \[อีเมล\]/)); }

    // ---- รายงาน
    await p.getByRole('link', { name: /รายงาน/ }).click(); await see(p, 'เรื่องรอคุณตรวจ'); check('รายงานรอตรวจ 2 เรื่อง', await h1(p) === 'มี 2 เรื่องรอคุณตรวจ', await h1(p)); await shot(p, 'reports');
    check('รายการยังไม่โชว์เนื้อหาของเด็ก', !/น่ารำคาญ/.test(await p.locator('body').innerText()));
    await tap(p, 'ตรวจ'); check('เปิดเรื่องแรก: เห็นเนื้อหา เหตุผล และไม่บอกว่าใครแจ้ง', await see(p, /น่ารำคาญ/) && await see(p, /เพื่อนร้องไห้เลย/) && !/นักเรียน [789](?!\d)/.test(await p.locator('body').innerText()));
    check('การเปิดดูถูกจดไว้', db.psql(`select count(*) from private.hub_journal where action = 'view' and target = '${MSG}'`) === '1');
    await tap(p, 'แสดงรูป'); await p.locator('figure img').waitFor(); check('รูปขึ้นเมื่อกดเท่านั้น', true); await shot(p, 'report');
    const hid = () => db.psql(`select deleted_at is not null from public.room_messages where id = '${MSG}'`);
    await tap(p, 'คืนให้แสดงในแอป'); await see(p, 'ตอนนี้ยังแสดงอยู่ในแอป'); check('คืน = กลับไปแสดงจริง', hid() === 'f'); await tap(p, 'ซ่อนจากแอป'); await p.locator('.sub', { hasText: 'คุณซ่อนไว้' }).waitFor(); check('ซ่อน = ซ่อนจริง', hid() === 't');
    await p.getByRole('link', { name: 'กลับไปรายการรายงาน' }).click(); await see(p, 'มี 1 เรื่องรอคุณตรวจ'); await tap(p, 'ตรวจ'); await tap(p, 'ไม่ผิด ปิดเรื่อง'); await see(p, 'ปิดเรื่องแล้ว'); check('ปิดเรื่อง: การ์ดยังแสดงอยู่ เรื่องถูกปิด', db.psql(`select c.state || r.status from public.room_cards c join public.content_reports r on r.target_id = c.id::text`) === 'livedismissed');
    await p.getByRole('link', { name: 'กลับไปรายการรายงาน' }).click(); check('ไม่มีค้าง + มีประวัติว่าใครกดอะไร', await see(p, 'ไม่มีรายงานค้าง') && await see(p, /เจ้าของ ซ่อนข้อความในแชทห้อง/));
    check('คอม: ไม่มี error ในหน้า (รวม CSP)', !p.errs.length, p.errs.join(' | '));
    await tap(p, 'ธีมมืด'); check('สลับธีม', await p.evaluate(() => document.documentElement.dataset.t) === 'dark');
    await tap(p, 'ออกจากระบบ'); check('ออกจากระบบ = ข้อมูลหายจากหน้า', await see(p, 'เข้าหลังบ้าน') && !(await p.locator('.sheet').count())); await p.context().close();

    // ---- มือถือ + มืด + ยังไม่รัน SQL + โหลดไม่ขึ้นตั้งแต่แรก
    for (const t of ['light', 'dark']) { p = await open({ width: 390, height: 844, t, dsf: SHOTS ? 2 : 1 }); await see(p, 'ลบบัญชี'); check(`มือถือ ${t}: วันนี้ไม่ล้นจอ`, await over(p) <= 0, await over(p)); await shot(p, 'm-today-' + t);
      await tap(p, 'ดูหลักฐาน'); await see(p, 'ระบบอ่านว่า'); check(`มือถือ ${t}: บั๊กไม่ล้นจอ`, await over(p) <= 0, await over(p)); await shot(p, 'm-bugs-' + t); await p.goto(BASE + '#/reports'); await see(p, 'ปิดแล้ว'); check(`มือถือ ${t}: รายงานไม่ล้นจอ`, await over(p) <= 0); await tap(p, 'ดู'); await see(p, 'ประวัติของเรื่องนี้'); check(`มือถือ ${t}: หน้าตรวจไม่ล้นจอ`, await over(p) <= 0); await shot(p, 'm-report-' + t);
      const small = await p.evaluate(() => [...document.querySelectorAll('button,a')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height < 40).map(e => e.textContent)); check(`มือถือ ${t}: ปุ่มกดง่าย`, !small.length, small.join()); check(`มือถือ ${t}: ไม่มี error`, !p.errs.length, p.errs.join()); await p.context().close(); }
    p = await open({ t: 'dark', dsf: SHOTS ? 2 : 1 }); await see(p, 'ลบบัญชี'); await shot(p, 'today-dark'); await p.context().close();
    net.noSql = true; p = await open(); check('ยังไม่ได้รันไฟล์ฐานข้อมูล = บอกว่าขาดอะไร', await see(p, 'หลังบ้านยังไม่พร้อม')); net.noSql = false; await tap(p, 'ลองอีกครั้ง'); check('ลองอีกครั้งแล้วเข้าได้', await see(p, 'ลบบัญชี')); await p.context().close();
    net.down = true; p = await open(); check('โหลดไม่ขึ้นตั้งแต่แรก = บอกว่าโหลดไม่ได้ ไม่โชว์ 0', await see(p, 'โหลดหลังบ้านไม่ได้') && !(await p.locator('.vit,.tot').count())); net.down = false; await tap(p, 'ลองอีกครั้ง'); check('กู้กลับได้', await see(p, 'ลบบัญชี')); await p.context().close();
    // วันแรก: ยังไม่มีอะไรเลย
    db.psql("truncate private.daily_activity, private.version_users, private.hit_days, private.bug_days, private.bug_marks, public.client_errors, public.content_reports, private.hub_journal; truncate cron.job_run_details;");
    p = await open({ dsf: SHOTS ? 2 : 1 }); check('วันแรก: บอกว่ายังไม่ได้เก็บข้อมูล ไม่ใช่ 0', await see(p, 'ยังไม่ได้เก็บ') && !/%/.test(await p.locator('.tot').innerText()) && await h1(p) === 'เพิ่งเริ่มเก็บข้อมูล ยังสรุปวันนี้ไม่ได้', await h1(p)); await shot(p, 'first-day'); check('วันแรก: ไม่มี error', !p.errs.length, p.errs.join()); await p.context().close();
  } catch (e) { bad++; console.log('ตก    เทสต์ล้มกลางทาง — ' + e.message); } finally { await browser.close(); db.stop(); }
  console.log(bad ? `\nตก ${bad} ข้อ` : '\nผ่านทั้งหมด'); process.exit(bad ? 1 : 0);
})();
