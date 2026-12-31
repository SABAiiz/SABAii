// แคชไฟล์ของแอปไว้ให้เปิดได้ตอนออฟไลน์ · ข้อมูลผู้ใช้อยู่ใน IndexedDB ไม่ได้อยู่ที่นี่
// เปลี่ยนไฟล์ในแอปเมื่อไหร่ ต้องขึ้นเลข CACHE ทุกครั้ง
const CACHE = 'sabaii-v0.99.107';
const FONTS = 'sabaii-fonts'; // ฟอนต์เก็บแยก ไม่ลบตอนขึ้นรุ่นใหม่ (ไม่ผูกกับรุ่นแอป)
// 0.64 ฟอนต์อยู่ในแอปเอง (assets/fonts/ ชื่อไฟล์ไม่ซ้ำตามเนื้อไฟล์) · Anuphan ไทย+ละตินติดตั้งพร้อมแอป (SHELL) · ที่เหลือเก็บเมื่อหน้าใช้จริง
const FONT_DIR = new URL('./assets/fonts/', self.location.href).href;
const IMAGE_PATHS = ["./assets/previews/board.785a55d02e.webp","./assets/previews/notes.ca6a900c26.webp","./assets/previews/sticky.c2acd3635f.webp","./assets/previews/lesson.6b532695d6.webp","./assets/previews/science.73b742412c.webp","./assets/previews/angles.935a7bfdc8.webp","./assets/previews/pens.0bc9b6d438.webp"];
const LANG = 'sabaii-lang', EN = './src/en.js'; // 0.99.63 เครื่องที่ใช้แอปเป็นอังกฤษ (arrive.js จดไว้) · พจนานุกรมไม่อยู่ในชุดติดตั้งของคนใช้ไทย
const isEn = async () => { try { return (await caches.keys()).includes(LANG); } catch { return false; } };
const SHELL = [
  './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon.png',
  './src/styles/app.css', './src/styles/dark.css', './src/styles/fonts.css', './src/arrive.js', './src/frame.js', './src/boot.js', './src/main.js', './src/i18n.js', './src/ui/glass.js', './src/ui/topbar.js', './src/ui/kit.js', './src/ui/bloom.js', './src/ui/ink.js', './src/ui/qr.js', './src/features/share.js',
  './src/ui/load-art.js', './assets/fonts/anuphan-2sDeZGxYgY7LkLT0mX4Dam--C70lZQ.woff2', './assets/fonts/anuphan-2sDeZGxYgY7LkLT0mWoDam--C70.woff2',
  './src/data/db.js', './src/data/store.js', './src/data/cloud.js', './src/data/profile.js', './src/data/errlog.js', './src/data/sync.js', './src/data/live.js',
  './src/domain/dates.js', './src/domain/remind-parse.js', './src/domain/remind-plan.js', './src/domain/tasks.js', './src/domain/tone.js', './src/domain/voice-seg.js', './src/domain/parse.js', './src/domain/thai-parse.js', './src/domain/thai-words.js', './src/domain/en-parse.js', './src/domain/room-card.js', './src/domain/speech.js', './src/domain/notebook.js', './src/domain/pages.js', './src/domain/templates.js', './src/domain/memo.js', './src/domain/quick.js', './src/domain/textmerge.js', './src/domain/inklog.js', './src/ui/subject-icon.js',
  './src/features/shared.js', './src/features/avatar.js', './src/features/slip.js', './src/features/slipdraw.js', './src/features/slipbook.js', './src/features/slippop.js', './src/domain/slip.js', './src/native.js', './src/features/crop.js', './src/features/pickers.js', './src/features/home.js', './src/features/add.js', './src/features/ai.js', './src/features/tasks.js', './src/features/ads.js', './src/features/notebook.js', './src/features/room.js', './src/features/profile.js', './src/features/study.js', './src/features/chat.js', './src/features/roomtheme.js', './src/features/safety.js', './src/features/sketch.js', './src/features/noteink.js', './src/features/me.js', './src/features/recap.js', './src/features/aim.js',
  './src/features/help.js', './src/features/voice.js', './src/features/micrec.js', './src/features/listen.js', './src/features/images.js', './src/features/camera.js',
  './src/features/account.js', './src/features/login.js', './src/features/notify.js', './src/features/remind.js', './src/features/notestyle.js', './src/features/mini.js', './src/features/noteedit.js', './src/features/onboard.js', './src/features/tour.js', './src/features/widget.js', './src/features/classroom.js', './src/features/brief.js', './src/features/notecard.js', './src/domain/highlight.js',
];
// 0.70.4 รูปประกอบ (~1.8 MB · ครึ่งหนึ่งของชุดติดตั้ง) ไม่โหลดตอนติดตั้งแล้ว → เก็บเมื่อหน้าใช้จริงครั้งแรก
//   เปิดแอปครั้งแรกบนเน็ตมือถือ ชุดติดตั้งเล็กลงครึ่งหนึ่ง ไม่แย่งเน็ตกับการโหลดงาน/โน้ต · เห็นแล้วครั้งหนึ่ง = ออฟไลน์ก็ขึ้น
const LAZY = [
  EN,
  './assets/brand/classroom-square.png',
  './assets/onboard/note-page.jpg', './assets/landing/note-photo.jpg',
  ...['room', 'shoot', 'notify', 'book'].map(n => `./assets/promo/app-${n}.webp`),
  ...['board', 'chalk', 'notes', 'sticky'].map(n => `./assets/landing/photos/${n}.jpg`),
  ...['sheet', 'chalk', 'math'].map(n => `./assets/room/${n}.webp`),
  ...['friends-1', 'friends-2', 'snap-1', 'snap-2', 'snap-3', 'write-1', 'write-2', 'write-3', 'remind-1', 'remind-2', 'remind-3', 'invite-1', 'invite-2'].map(n => `./assets/klang/${n}.webp`),
  ...['later', 'tomorrow', 'today', 'overdue', 'done'].map(n => `./assets/mascot/${n}.svg`),
  './assets/card/book-hand.jpg', './assets/card/book-open.jpg',
  ...['floor.jpg', 'cover.webp', 'paper.webp', 'cal.webp', 'occ.webp', 'p0.webp', 'p1.webp', 'p2.webp', 't-floor.jpg', 't-cover.webp', 't-paper.webp', 't-cal.webp', 't-occ.webp', 't-q0.webp', 't-q1.webp'].map(p => `./assets/card/pop-${p}`),
];
// 0.70.4 ลายนิ้วมือของแต่ละไฟล์ ('./src/main.js': 'cksum') · scripts/build-site.sh เติมให้ตอนสร้างเว็บ (ในซอร์สว่าง = โหลดทุกไฟล์แบบเดิม)
//   รุ่นใหม่ขึ้น → ไฟล์ที่ไม่เปลี่ยนคัดลอกจากชุดเก่าในเครื่อง โหลดจากเน็ตเฉพาะไฟล์ที่เปลี่ยนจริง (เดิมโหลดใหม่ ~3 MB ทุกครั้งที่ deploy)
const HASHES = {};
const root = new URL('./', self.location.href);
const index = new URL('./index.html', root).href;
const shellUrls = new Set(SHELL.map(path => new URL(path, root).href));
const images = new Set(IMAGE_PATHS.map(path => new URL(path, root).href));
const lazyUrls = new Set(LAZY.map(path => new URL(path, root).href));
const HASH_URL = new URL('./__sw-hashes', root).href;
const hashOf = url => HASHES['./' + url.slice(root.href.length)];
/** 0.70.4 คัดลอกไฟล์ที่ลายนิ้วมือตรงกันจากชุดก่อน ๆ ในเครื่อง → คืนรายการที่ได้แล้ว (ไม่ต้องโหลด) */
async function carryOver(cache) {
  const have = new Set();
  if (!Object.keys(HASHES).length) return have;
  const olds = (await caches.keys()).filter(k => k.startsWith('sabaii-v') && k !== CACHE).reverse(); // ใหม่สุดก่อน
  for (const k of olds) {
    const old = await caches.open(k), meta = await old.match(HASH_URL);
    const was = meta ? await meta.json().catch(() => ({})) : {};
    for (const url of [...shellUrls, ...images, ...lazyUrls]) {
      const path = './' + url.slice(root.href.length), hash = hashOf(url);
      if (have.has(url) || !hash || was[path] !== hash) continue;
      const hit = await old.match(url);
      if (hit) { await cache.put(url, hit); have.add(url); }
    }
  }
  return have;
}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    const have = await carryOver(c).catch(() => new Set());
    await c.addAll([
      ...[...shellUrls].filter(url => !have.has(url)).map(url => new Request(url, { cache: 'reload', credentials: 'omit' })),
      ...[...images].filter(url => !have.has(url)).map(url => new Request(url, { credentials: 'omit' })),
    ]);
    const en = new URL(EN, root).href;
    if (!have.has(en) && await isEn()) await c.addAll([new Request(en, { cache: 'reload', credentials: 'omit' })]).catch(() => {});
    if (Object.keys(HASHES).length) await c.put(HASH_URL, new Response(JSON.stringify(HASHES)));
  }).then(() => self.skipWaiting()));
});
// 0.53.68 หน้าที่เปิดค้างอยู่ตอนรุ่นใหม่ขึ้น (skipWaiting) ยังเป็นโค้ดรุ่นเก่า → import() ไฟล์ที่เหลือทีหลังต้องได้จากชุดเดิมของมัน
//   ไม่งั้น main.js เก่า + sketch.js ใหม่ปนกันพัง · จำไว้ใน PINS ว่าหน้าไหนใช้ชุดไหน · ชุดเก่าลบเมื่อไม่มีหน้าไหนใช้แล้ว
const PINS = 'sabaii-pins', PIN_URL = new URL('./__sw-pins', root).href;
let pinned = null;
const pins = () => pinned ||= caches.open(PINS).then(c => c.match(PIN_URL)).then(r => r ? r.json() : {}).catch(() => ({}));
async function prune(extra = null) {
  const ks = await caches.keys(), live = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const ids = new Set(live.map(c => c.id)), next = {};
  for (const [id, k] of Object.entries(await pins())) if (ids.has(id) && ks.includes(k)) next[id] = k;
  if (extra) for (const c of live) if (!next[c.id]) next[c.id] = extra;
  const keep = new Set([CACHE, FONTS, PINS, SHARE, LANG, ...Object.values(next)]);
  await Promise.all(ks.filter(k => k.startsWith('sabaii-') && !keep.has(k)).map(k => caches.delete(k)));
  pinned = Promise.resolve(next);
  await caches.open(PINS).then(c => c.put(PIN_URL, new Response(JSON.stringify(next))));
}
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => prune(ks.filter(k => k.startsWith('sabaii-v') && k !== CACHE).pop() || null)).catch(() => {}).then(() => self.clients.claim()));
});
// 0.61 แชร์เข้าแอป (share_target POST): ข้อความ + รูปจาก LINE / แอปโน้ต / แกลเลอรี → เก็บไว้ชั่วคราว → เปิดแอปที่ ./?share=1
//   แอปอ่านแล้วลบทิ้งทันที (main.js) · ไม่ส่งไปที่ไหนจนกว่าผู้ใช้กดบันทึก
const SHARE = 'sabaii-share', SHARE_IN = new URL('./share-in', root).pathname;
async function shareIn(request) {
  try {
    const fd = await request.formData();
    const text = ['title', 'text', 'url'].map(k => String(fd.get(k) || '').trim()).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join('\n').slice(0, 4000);
    const files = fd.getAll('image').filter(f => f && typeof f === 'object' && f.size && /^image\/(jpeg|png|webp)$/.test(f.type) && f.size < 25e6).slice(0, 20); // 0.93 หลายรูปในทีเดียว: image, image-1, image-2…
    const c = await caches.open(SHARE);
    for (const k of await c.keys()) if (k.url.includes('/__share/image')) await c.delete(k);
    await c.put(new URL('./__share/text', root).href, new Response(text));
    for (const [i, f] of files.entries()) await c.put(new URL('./__share/image' + (i ? '-' + i : ''), root).href, new Response(f, { headers: { 'Content-Type': f.type } }));
  } catch {}
  return Response.redirect(new URL('./?share=1', root).href, 303);
}
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method === 'POST' && new URL(request.url).pathname === SHARE_IN) { e.respondWith(shareIn(request)); return; }
  if (request.method !== 'GET' || request.headers.has('Authorization') || request.headers.has('Range') || request.cache === 'no-store') return;
  const url = new URL(request.url);
  // 0.33 ฟอนต์ Google: ใช้ของที่เก็บไว้ทันที แล้วค่อยอัปเดตเบื้องหลัง — ไม่ต้องรอเน็ตก่อนวาดหน้า
  const localFont = url.href.startsWith(FONT_DIR) && url.pathname.endsWith('.woff2') && !shellUrls.has(url.href);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || localFont) {
    const fetchFont = () => fetch(request).then(response => {
      if (response.ok || response.type === 'opaque') { const copy = response.clone(); caches.open(FONTS).then(c => c.put(request, copy)).catch(() => {}); }
      return response;
    });
    // 0.64 ฟอนต์ของแอปเอง: ชื่อไฟล์เปลี่ยนเมื่อเนื้อไฟล์เปลี่ยน → มีในเครื่องแล้วใช้เลย ไม่ต้องเช็กเน็ตซ้ำ
    if (localFont) { e.respondWith(caches.open(FONTS).then(c => c.match(url.href)).catch(() => undefined).then(hit => hit || fetchFont())); return; }
    const network = fetchFont();
    e.waitUntil(network.catch(() => {}));
    e.respondWith(caches.open(FONTS).then(c => c.match(request)).catch(() => undefined).then(hit => hit || network));
    return;
  }
  const entry = request.mode === 'navigate' && url.origin === root.origin &&
    (url.pathname === root.pathname || url.pathname === new URL(index).pathname);
  const versionedImage = images.has(url.href), lazy = lazyUrls.has(url.href);
  // Any API, storage or user URL outside this exact public asset set bypasses Cache Storage.
  if (!entry && !versionedImage && !lazy && !shellUrls.has(url.href)) return;

  const from = k => caches.open(k).then(c => c.match(entry ? index : url.href)).catch(() => undefined);
  // 0.53.68 หน้าเก่าที่ปักไว้กับชุดเดิม → เอาจากชุดนั้นก่อน · เปิดหน้าใหม่ (navigate) = ชุดล่าสุด แล้วเก็บกวาดชุดที่ไม่มีใครใช้
  const cached = () => (!entry && e.clientId ? pins().then(p => p[e.clientId] && from(p[e.clientId])) : Promise.resolve()).then(r => r || from(CACHE));
  if (entry) e.waitUntil?.(pins().then(p => Object.keys(p).length && prune()).catch(() => {}));
  // 0.33 เปิดทันทีแบบแอปทั่วไป: หน้าแอปและไฟล์ทุกไฟล์มาจากชุดที่ติดตั้งไว้ (รุ่นเดียวกันทั้งชุด) ไม่รอเน็ต
  // รุ่นใหม่: เบราว์เซอร์เช็ก sw.js เองทุกครั้งที่เปิด (no-cache) → ติดตั้งชุดใหม่เบื้องหลัง → main.js โหลดใหม่ตอนผู้ใช้สลับออกจากแอป
  // 0.70.4 รูปประกอบ (LAZY) ยังไม่มีในเครื่อง = โหลดจากเน็ตแล้วเก็บไว้ในชุดล่าสุด
  const keep = response => {
    if (lazy && response.ok) { const copy = response.clone(); e.waitUntil?.(caches.open(CACHE).then(c => c.put(url.href, copy)).catch(() => {})); }
    return response;
  };
  // 0.88.1 เครื่องที่กำลังพัฒนา (localhost) = เอาไฟล์สดจากดิสก์ก่อนเสมอ · เดิมเปิดแอปตอนไฟล์แก้ค้างครึ่งทาง = ชุดพังถูกเก็บไว้ใต้เลขรุ่นเดียวกัน แก้เสร็จแล้วก็ยังพัง
  if (/^(localhost|127\.0\.0\.1)$/.test(root.hostname)) { e.respondWith(fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => r.ok ? r : cached().then(c => c || r), () => cached().then(c => c || Response.error()))); return; }
  e.respondWith(cached().then(response => response || fetch(request).then(keep)));
});

// 0.99.63 ข้อความแจ้งเตือนแต่งที่เซิร์ฟเวอร์เป็นไทย (supabase/functions/push-reminders/compose.js) → เครื่องที่ใช้อังกฤษแปลก่อนโชว์
//   ชื่องาน/ชื่อห้องที่ผู้ใช้ตั้งเองคงเดิม · แบบไหนไม่รู้จัก = โชว์ตามที่ส่งมา · เทสต์: tests/i18n.test.mjs
const SUBJ_EN = { คณิตศาสตร์: 'Maths', ไทย: 'Thai', อังกฤษ: 'English', วิทยาศาสตร์: 'Science', ฟิสิกส์: 'Physics', เคมี: 'Chemistry', ชีววิทยา: 'Biology', สังคมศึกษา: 'Social studies' };
const PUSH_EN = [
  // 0.99.73 เตือนอัตโนมัติ (รวมหลายงาน)
  [/^(วันนี้|พรุ่งนี้)(?:ส่ง|มี) (\d+) (งาน|อย่าง)(?= · |[🔥⏰]| \+|$)/u, (m, d, n, k) => `${n} ${k === 'งาน' ? 'tasks due' : 'things'} ${d === 'วันนี้' ? 'today' : 'tomorrow'}`],
  [/^เลยกำหนด (\d+) งาน(?= · |[🔥⏰]| \+|$)/u, '$1 overdue tasks'], [/ \+(\d+) งาน$/, ' +$1 more'],
  [/^(\d+ (?:tasks due|things|overdue tasks)[^·]* · )([^🔥⏰+]+)/u, (m, a, b) => a + b.split(' ').map(w => SUBJ_EN[w] || w).join(', ').replace(/, $/, ' ')],
  [/^แจ้งเตือนของ SABAii พร้อมแล้ว/, 'SABAii notifications are ready'],
  [/^ห้อง (?=[ม.\d/\s-]+ ·)/, 'Room '], [/^ห้อง(?= ·)/, 'Room'], [/^งานไม่มีวิชา(?= \d+ งานรอทำ)/, 'No subject'], [/^(คณิตศาสตร์|ไทย|อังกฤษ|วิทยาศาสตร์|ฟิสิกส์|เคมี|ชีววิทยา|สังคมศึกษา)(?= \d+ งานรอทำ)/, m => SUBJ_EN[m]],
  [/ · งานใหม่ (\d+) อย่าง$/, ' · $1 new tasks'], [/ · นัดใหม่ (\d+) อย่าง$/, ' · $1 new meetups'], [/ · ของใหม่ (\d+) อย่าง$/, ' · $1 new things'],
  [/ · พรุ่งนี้มี (\d+) อย่าง(?=⏰?$)/, ' · $1 things tomorrow'], [/ · งานใหม่ /, ' · New task: '], [/ · นัดใหม่ /, ' · New meetup: '],
  [/ · เพื่อนให้คุณทำ /, ' · A classmate gave you '], [/ · (.{1,14}?) ?ให้คุณทำ /, ' · $1 gave you '],
  [/ · เพื่อน (?=เรียกคุณใน|ตอบคุณใน|ส่งข้อความใน)/, ' · A classmate '],
  [/ เรียกคุณใน /, ' mentioned you in '], [/ ตอบคุณใน /, ' replied to you in '], [/ · 📢 ประกาศใหม่ใน /, ' · 📢 New notice in '], [/ ส่งข้อความใน /, ' sent a message in '],
  [/ · (\d+) ข้อความใหม่ใน /, ' · $1 new messages in '], [/ · (\d+) ข้อความใหม่$/, ' · $1 new messages'], [/ in งาน /, ' in '], [/#ทั่วไป$/, '#General'], [/#ประกาศ$/, '#Notices'], [/#งานที่ต้องส่ง$/, '#To hand in'], [/#แบ่งงาน$/, '#Who does what'], [/#การบ้าน$/, '#Homework'],
  [/ (\d+) งานรอทำ(?=[🔥⏰]?(?:$| · | \+\d))/u, ': $1 tasks to do'], [/ ถึงเวลาแล้ว(?=[🔥⏰]?(?:$| · | \+\d))/u, ": it's time"],
  [/ เลยกำหนด 1 วัน(?=[🔥⏰]?(?:$| · | \+\d))/u, ' is 1 day overdue'], [/ เลยกำหนด (\d+) วัน(?=[🔥⏰]?(?:$| · | \+\d))/u, ' is $1 days overdue'], [/ ผ่านไปแล้ว 1 วัน(?=[🔥⏰]?(?:$| · | \+\d))/u, ' was yesterday'], [/ ผ่านไปแล้ว (\d+) วัน(?=[🔥⏰]?(?:$| · | \+\d))/u, ' was $1 days ago'],
  [/ (ส่ง|สอบ|นัด)?วันนี้( \d\d:\d\d)?(?=[🔥⏰]?(?:$| · | \+\d))/u, (m, v, t = '') => ({ ส่ง: ' due', สอบ: ' exam' }[v] || '') + ' today' + t],
  [/ (ส่ง|สอบ|นัด)?พรุ่งนี้( \d\d:\d\d)?(?=[🔥⏰]?(?:$| · | \+\d))/u, (m, v, t = '') => ({ ส่ง: ' due', สอบ: ' exam' }[v] || '') + ' tomorrow' + t],
  [/ (ส่ง|สอบ)?อีก (\d+) วัน( \d\d:\d\d)?(?=[🔥⏰]?(?:$| · | \+\d))/u, (m, v, n, t = '') => ({ ส่ง: ' due', สอบ: ' exam' }[v] || '') + ` in ${n} days` + t],
];
const pushEn = s => s && PUSH_EN.reduce((t, [re, to]) => t.replace(re, to), String(s));

// แจ้งเตือนรายวิชา (0.16): เซิร์ฟเวอร์ส่ง { title, body, tag, url } → แสดง · แตะ = เปิดแอปหน้าวิชานั้น (มีหน้าต่างอยู่แล้วใช้อันเดิม)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  // 0.53.57 ไม่ใส่ badge: Android ใช้แค่ความทึบของรูป → ไอคอนพื้นขาวกลายเป็นก้อนสี่เหลี่ยมขาว · ไม่ใส่ = ใช้ไอคอนของเบราว์เซอร์
  if (!d || typeof d !== 'object') d = { body: String(d ?? '') };
  e.waitUntil(isEn().then(en => self.registration.showNotification((en ? pushEn(d.title) : d.title) || 'SABAii', {
    body: (en ? pushEn(d.body) : d.body) || '', icon: 'icon-192.png', tag: d.tag || 'sabaii', renotify: true, lang: en ? 'en' : 'th',
    data: { url: d.url || '#/tasks' },
  })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // url จาก push payload = ข้อมูลจากเซิร์ฟเวอร์ · บังคับให้อยู่ใน scope ของแอปเท่านั้น (กันเปิดเว็บนอกถ้า push ถูกปลอม/ยึด)
  let url = new URL(e.notification.data?.url || '#/tasks', self.registration.scope).href;
  if (!url.startsWith(self.registration.scope)) url = self.registration.scope + '#/tasks';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(w => w.url.startsWith(self.registration.scope));
    // 0.53.57 หน้าต่างที่ไม่ได้อยู่ใต้ sw ตัวนี้ navigate ไม่ได้ (โยน error) → เปิดหน้าต่างใหม่แทน ไม่ทิ้งลิงก์งานไปเฉย ๆ
    if (w) return Promise.resolve().then(() => w.navigate(url)).then(c => (c || w).focus(), () => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  }));
});
