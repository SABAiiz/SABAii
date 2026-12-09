/* SABAii service worker — 0.53.47 เขียนใหม่ (ไฟล์เดิมหายไปพร้อมโฟลเดอร์ 9 ธ.ค. 2026 · รายชื่อไฟล์จากแคช sabaii-v0.53.46)
   แก้แอปเมื่อไหร่ ต้องขึ้นเลข CACHE ทุกครั้ง */
const CACHE = 'sabaii-v0.53.61';
const FONTS = 'sabaii-fonts'; // ฟอนต์ Google เก็บแยก ไม่ลบตอนขึ้นรุ่นใหม่
const KEEP = new Set([CACHE, FONTS, 'room-photos']); // room-photos = รูปกระดานที่ room.js เก็บเอง
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './assets/landing/note-photo.jpg',
  './assets/landing/photos/board.jpg',
  './assets/landing/photos/chalk.jpg',
  './assets/landing/photos/notes.jpg',
  './assets/landing/photos/sticky.jpg',
  './assets/note-styles/nt-book.jpg',
  './assets/note-styles/nt-clean.jpg',
  './assets/note-styles/nt-night.jpg',
  './assets/note-styles/nt-photo.jpg',
  './assets/previews/board.785a55d02e.webp',
  './assets/previews/chalk.1846127782.webp',
  './assets/previews/notes.ca6a900c26.webp',
  './assets/previews/sticky.c2acd3635f.webp',
  './assets/promo/app-book.webp',
  './assets/promo/app-notify.webp',
  './assets/promo/app-room.webp',
  './assets/promo/app-shoot.webp',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
  './src/arrive.js',
  './src/boot.js',
  './src/data/cloud.js',
  './src/data/db.js',
  './src/data/live.js',
  './src/data/profile.js',
  './src/data/store.js',
  './src/data/sync.js',
  './src/domain/dates.js',
  './src/domain/memo.js',
  './src/domain/notebook.js',
  './src/domain/pages.js',
  './src/domain/parse.js',
  './src/domain/remind-parse.js',
  './src/domain/speech.js',
  './src/domain/tasks.js',
  './src/domain/templates.js',
  './src/domain/thai-parse.js',
  './src/domain/tone.js',
  './src/features/account.js',
  './src/features/add.js',
  './src/features/ads.js',
  './src/features/camera.js',
  './src/features/chat.js',
  './src/features/handsfree.js',
  './src/features/home.js',
  './src/features/images.js',
  './src/features/listen.js',
  './src/features/login.js',
  './src/features/me.js',
  './src/features/notebook.js',
  './src/features/notestyle.js',
  './src/features/notify.js',
  './src/features/onboard.js',
  './src/features/profile.js',
  './src/features/room.js',
  './src/features/roomtheme.js',
  './src/features/safety.js',
  './src/features/share.js',
  './src/features/shared.js',
  './src/features/sketch.js',
  './src/features/study.js',
  './src/features/tasks.js',
  './src/features/tour.js',
  './src/features/voice.js',
  './src/gesture/hand.js',
  './src/main.js',
  './src/styles/app.css',
  './src/ui/glass.js',
  './src/ui/kit.js',
  './src/ui/load-art.js',
  './src/ui/qr.js',
  './src/ui/subject-icon.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !KEEP.has(k) && k.startsWith('sabaii-')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // ฟอนต์: ใช้ของในเครื่องก่อน แล้วอัปเดตเบื้องหลัง
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') e.waitUntil(c.put(req, r.clone()).catch(() => {})); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return; // supabase ฯลฯ ไปเน็ตตรง
  // หน้าแอป: เปิดจากชุดในเครื่องทันที (ออฟไลน์ได้) · ไม่มีในชุด = ไปเน็ต
  // 0.53.56 (รีวิว) หน้าเว็บที่ host ตอบด้วยการ redirect (เช่น /index.html → /) เก็บไว้เป็นคำตอบ redirected
  //   ส่งคำตอบแบบนั้นให้การเปิดหน้า = Chrome ปฏิเสธ แอปเปิดไม่ขึ้น → ใช้ './' ก่อน และห่อใหม่ถ้าเป็นคำตอบ redirected
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./', { ignoreSearch: true }).then(r => r || caches.match('./index.html', { ignoreSearch: true }))
      .then(r => (r && r.redirected ? r.blob().then(b => new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers })) : r) || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});

// แจ้งเตือน (Web Push) — รับได้ทั้ง JSON { title, body, url, tag } และข้อความธรรมดา
// 0.53.57 แจ้งเตือน: sw.js ตัวเดิมหายไปพร้อมโฟลเดอร์ และไม่มีโค้ดฝั่งส่ง (supabase/functions/push-reminders) ในเครื่อง
//   → อ่านได้ทุกรูปแบบที่ใช้กันทั่วไป: {title, body, url, tag} · ห่อใน notification/data (แบบ FCM) · message แทน body
//   · มีแค่ id งาน (task_id/taskId/id) = แตะแล้วเปิดโน้ตงานนั้น (#/note/<id> ที่ main.js รับอยู่) · ข้อความล้วนไม่ใช่ JSON = เป็นเนื้อความ
//   ทุก push ต้องขึ้นแจ้งเตือนเสมอ (userVisibleOnly) ไม่งั้น iOS/Chrome ตัดสิทธิ์ส่ง · เทสต์: tests/sw-push.test.mjs
function readPush(data) {
  let d = {};
  if (data) { try { d = data.json(); } catch { try { d = { body: data.text() }; } catch {} } }
  if (typeof d === 'string') d = { body: d };
  if (!d || typeof d !== 'object') d = {};
  const n = d.notification || {}, x = { ...(n.data || {}), ...(d.data || {}) };
  const id = d.task_id || d.taskId || x.task_id || x.taskId || d.id || x.id;
  const url = d.url || d.link || x.url || x.link || d.click_action || n.click_action || (id ? './#/note/' + encodeURIComponent(id) : './#/home');
  return {
    title: d.title || n.title || x.title || 'SABAii',
    body: d.body || d.message || n.body || x.body || x.message || '',
    tag: d.tag || n.tag || x.tag || (id ? 'task-' + id : undefined),
    url,
  };
}

self.addEventListener('push', e => {
  const p = readPush(e.data);
  // badge ไม่ใส่: Android ใช้แค่ความทึบของรูป — favicon สีพื้นขาวกลายเป็นก้อนสี่เหลี่ยมขาว · ไม่ใส่ = ใช้ไอคอนของเบราว์เซอร์
  e.waitUntil(self.registration.showNotification(p.title, { body: p.body, tag: p.tag, icon: './icon-192.png', data: { url: p.url } }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './#/home', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) {
      // หน้าต่างที่ไม่ได้อยู่ใต้ sw ตัวนี้ navigate ไม่ได้ (โยน error) → เปิดหน้าต่างใหม่แทน ไม่ทิ้งลิงก์งานไปเฉย ๆ
      try { await c.focus(); await c.navigate(target); return; } catch {}
    }
    return self.clients.openWindow(target);
  }));
});
