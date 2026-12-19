// แคชไฟล์ของแอปไว้ให้เปิดได้ตอนออฟไลน์ · ข้อมูลผู้ใช้อยู่ใน IndexedDB ไม่ได้อยู่ที่นี่
// เปลี่ยนไฟล์ในแอปเมื่อไหร่ ต้องขึ้นเลข CACHE ทุกครั้ง
const CACHE = 'sabaii-v0.70.2';
const FONTS = 'sabaii-fonts'; // ฟอนต์เก็บแยก ไม่ลบตอนขึ้นรุ่นใหม่ (ไม่ผูกกับรุ่นแอป)
// 0.64 ฟอนต์อยู่ในแอปเอง (assets/fonts/ ชื่อไฟล์ไม่ซ้ำตามเนื้อไฟล์) · Anuphan ไทย+ละตินติดตั้งพร้อมแอป (SHELL) · ที่เหลือเก็บเมื่อหน้าใช้จริง
const FONT_DIR = new URL('./assets/fonts/', self.location.href).href;
const IMAGE_PATHS = ["./assets/previews/board.785a55d02e.webp","./assets/previews/chalk.1846127782.webp","./assets/previews/notes.ca6a900c26.webp","./assets/previews/sticky.c2acd3635f.webp"];
const SHELL = [
  './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon.png',
  './src/styles/app.css', './src/styles/dark.css', './src/styles/fonts.css', './src/arrive.js', './src/boot.js', './src/main.js', './src/ui/glass.js', './src/ui/kit.js', './src/ui/bloom.js', './src/ui/qr.js', './src/features/share.js',
  './src/ui/load-art.js', './assets/fonts/anuphan-2sDeZGxYgY7LkLT0mX4Dam--C70lZQ.woff2', './assets/fonts/anuphan-2sDeZGxYgY7LkLT0mWoDam--C70.woff2',
  './src/data/db.js', './src/data/store.js', './src/data/cloud.js', './src/data/profile.js', './src/data/sync.js', './src/data/live.js',
  './src/domain/dates.js', './src/domain/remind-parse.js', './src/domain/tasks.js', './src/domain/tone.js', './src/domain/parse.js', './src/domain/thai-parse.js', './src/domain/speech.js', './src/domain/notebook.js', './src/domain/pages.js', './src/domain/templates.js', './src/domain/memo.js', './src/domain/quick.js', './src/ui/subject-icon.js',
  './src/features/shared.js', './src/native.js', './src/features/crop.js', './src/features/pickers.js', './src/features/home.js', './src/features/add.js', './src/features/ai.js', './src/features/tasks.js', './src/features/ads.js', './src/features/notebook.js', './src/features/room.js', './src/features/profile.js', './src/features/study.js', './src/features/chat.js', './src/features/roomtheme.js', './src/features/safety.js', './src/features/sketch.js', './src/features/me.js', './src/features/recap.js',
  './src/features/voice.js', './src/features/listen.js', './src/features/images.js', './src/features/camera.js',
  './src/features/account.js', './src/features/login.js', './src/features/notify.js', './src/features/notestyle.js', './src/features/noteedit.js', './src/features/onboard.js', './src/features/tour.js', './src/features/widget.js',
  ...['clean', 'photo', 'book', 'night'].flatMap(t => [`./assets/note-styles/nt-${t}.jpg`, `./assets/note-styles/nt-${t}-dark.jpg`]), './assets/landing/note-photo.jpg',
  ...['room', 'shoot', 'notify', 'book'].map(n => `./assets/promo/app-${n}.webp`),
  ...['board', 'chalk', 'notes', 'sticky'].map(n => `./assets/landing/photos/${n}.jpg`),
  ...['sheet', 'chalk', 'math'].map(n => `./assets/room/${n}.webp`),
  ...['class', 'chalk', 'notes', 'desk', 'board'].map(n => `./assets/klang/cover-${n}.jpg`),
];
const root = new URL('./', self.location.href);
const index = new URL('./index.html', root).href;
const shellUrls = new Set(SHELL.map(path => new URL(path, root).href));
const images = new Set(IMAGE_PATHS.map(path => new URL(path, root).href));
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([
    ...[...shellUrls].map(url => new Request(url, { cache: 'reload', credentials: 'omit' })),
    ...[...images].map(url => new Request(url, { credentials: 'omit' })),
  ])).then(() => self.skipWaiting()));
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
  const keep = new Set([CACHE, FONTS, PINS, SHARE, ...Object.values(next)]);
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
    const file = fd.getAll('image').find(f => f && typeof f === 'object' && f.size && /^image\/(jpeg|png|webp)$/.test(f.type) && f.size < 25e6);
    const c = await caches.open(SHARE);
    await c.delete(new URL('./__share/image', root).href);
    await c.put(new URL('./__share/text', root).href, new Response(text));
    if (file) await c.put(new URL('./__share/image', root).href, new Response(file, { headers: { 'Content-Type': file.type } }));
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
  const versionedImage = images.has(url.href);
  // Any API, storage or user URL outside this exact public asset set bypasses Cache Storage.
  if (!entry && !versionedImage && !shellUrls.has(url.href)) return;

  const from = k => caches.open(k).then(c => c.match(entry ? index : url.href)).catch(() => undefined);
  // 0.53.68 หน้าเก่าที่ปักไว้กับชุดเดิม → เอาจากชุดนั้นก่อน · เปิดหน้าใหม่ (navigate) = ชุดล่าสุด แล้วเก็บกวาดชุดที่ไม่มีใครใช้
  const cached = () => (!entry && e.clientId ? pins().then(p => p[e.clientId] && from(p[e.clientId])) : Promise.resolve()).then(r => r || from(CACHE));
  if (entry) e.waitUntil?.(pins().then(p => Object.keys(p).length && prune()).catch(() => {}));
  // 0.33 เปิดทันทีแบบแอปทั่วไป: หน้าแอปและไฟล์ทุกไฟล์มาจากชุดที่ติดตั้งไว้ (รุ่นเดียวกันทั้งชุด) ไม่รอเน็ต
  // รุ่นใหม่: เบราว์เซอร์เช็ก sw.js เองทุกครั้งที่เปิด (no-cache) → ติดตั้งชุดใหม่เบื้องหลัง → main.js โหลดใหม่ตอนผู้ใช้สลับออกจากแอป
  e.respondWith(cached().then(response => response || fetch(request)));
});

// แจ้งเตือนรายวิชา (0.16): เซิร์ฟเวอร์ส่ง { title, body, tag, url } → แสดง · แตะ = เปิดแอปหน้าวิชานั้น (มีหน้าต่างอยู่แล้วใช้อันเดิม)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  // 0.53.57 ไม่ใส่ badge: Android ใช้แค่ความทึบของรูป → ไอคอนพื้นขาวกลายเป็นก้อนสี่เหลี่ยมขาว · ไม่ใส่ = ใช้ไอคอนของเบราว์เซอร์
  if (!d || typeof d !== 'object') d = { body: String(d ?? '') };
  e.waitUntil(self.registration.showNotification(d.title || 'SABAii', {
    body: d.body || '', icon: 'icon-192.png', tag: d.tag || 'sabaii', renotify: true, lang: 'th',
    data: { url: d.url || '#/tasks' },
  }));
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
