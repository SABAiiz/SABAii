// จุดเริ่มแอป: เปิดที่เก็บข้อมูลในเครื่อง → หน้าแรก (ชั้นโน้ต + แผ่นล่าง) · หน้างาน · ห้อง (0.24) · หน้าฉัน · สมุด (เปิดจากหน้าฉัน + สมุดจด #/book/<id>) · หน้าวิชา
import { h, ic, toast, $ } from './ui/kit.js';
import { openBestDB } from './data/db.js';
import { createStore } from './data/store.js';
import { createCloud } from './data/cloud.js';
import { createProfileSync } from './data/profile.js';
import { createSync } from './data/sync.js';
import { showLogin } from './features/login.js';
import { refreshPush, askNotify } from './features/notify.js';
import { app, gcUrls } from './features/shared.js';
import { initHome, renderHomeAll, homeState, setSnap, goPage } from './features/home.js';
import { addTask } from './features/add.js';
import { applyNoteTheme } from './features/notestyle.js';
import { needsOnboarding, openOnboarding } from './features/onboard.js';

globalThis.SABAII_VERSION = '0.35.1';

/** 0.35.1 error ที่ไม่มีใครจับบนเครื่องผู้ใช้ → ส่งขึ้นไปให้ทีมเห็น (เดิมพังบนเครื่องใคร ไม่มีทางรู้)
 *  ส่งแค่ข้อความ error · ตำแหน่งในโค้ด · ชื่อหน้า (ไม่มี id) · รุ่น · เบราว์เซอร์ — ไม่ส่งเนื้อหางาน
 *  ต่อการเปิดแอป: ข้อความละครั้ง ไม่เกิน 5 รายการ · ไม่ส่ง error ปกติของการเชื่อมต่อ (ออฟไลน์ / เซิร์ฟเวอร์ปฏิเสธ) */
function reportErrors(cloud) {
  const seen = new Set();
  const send = (msg, stack) => {
    msg = String(msg || '').trim().slice(0, 300);
    if (!msg || seen.has(msg) || seen.size >= 5) return;
    seen.add(msg);
    let where = 'home'; try { where = route().name || 'home'; } catch {}
    cloud.logError({ v: globalThis.SABAII_VERSION, route: where, msg, stack: String(stack || '').slice(0, 1000), ua: navigator.userAgent.slice(0, 200), online: navigator.onLine }).catch(() => {});
  };
  addEventListener('error', e => {
    if (!e.message || (e.filename && !e.filename.startsWith(location.origin))) return; // รูป/ไฟล์โหลดไม่ขึ้น หรือสคริปต์จากที่อื่น
    send(e.message, e.error?.stack || `${e.filename}:${e.lineno}:${e.colno}`);
  });
  addEventListener('unhandledrejection', e => {
    const r = e.reason;
    if (r?.offline || (r?.name === 'CloudError' || r?.constructor?.name === 'CloudError') && r.status) return;
    send(r?.message || String(r), r?.stack);
  });
}
const TITLES = { home: 'หน้าหลัก', tasks: 'งาน', room: 'ห้อง', profile: 'โปรไฟล์', notebook: 'สมุด', me: 'ฉัน', subject: 'วิชา', book: 'สมุดจด' };
const PAGES = {
  tasks: [() => import('./features/tasks.js'), 'tasksView'],
  subject: [() => import('./features/tasks.js'), 'subjectView'],
  room: [() => import('./features/room.js'), 'roomView'],
  profile: [() => import('./features/profile.js'), 'profileView'],
  notebook: [() => import('./features/notebook.js'), 'notebookView'],
  book: [() => import('./features/sketch.js'), 'bookView'],
  me: [() => import('./features/me.js'), 'meView'],
};

/** 0.33 service worker ให้แอปเปิดจากชุดในเครื่องทันที · รุ่นใหม่ติดตั้งเบื้องหลัง แล้วโหลดใหม่เงียบ ๆ ตอนผู้ใช้สลับออกจากแอป (ไม่สะดุดกลางการใช้) */
function keepFresh() {
  const sw = navigator.serviceWorker; let hadCtl = !!sw.controller;
  let pending = false;
  sw.register('./sw.js').then(reg => {
    // ค้างแอปไว้นาน (มือถือไม่ปิดแอปจริง) → กลับมาที่แอปเมื่อไหร่ เช็กรุ่นใหม่ด้วย
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg?.update?.().catch?.(() => {}); });
  }).catch(() => {});
  // มีตัวคุมอยู่แล้วแล้วเปลี่ยน = รุ่นใหม่ → โหลดใหม่ตอนสลับออก · เปิดครั้งแรก (ยังไม่มีตัวคุม) ตัวแรกที่ติดตั้งไม่นับ แต่รุ่นถัดไปนับ
  //   (เดิม: เปิดครั้งแรกแล้วค้างแท็บไว้ = ไม่ได้รุ่นใหม่เลย และไฟล์ที่โหลดทีหลังมาจากรุ่นใหม่ปนกับรุ่นเก่า)
  sw.addEventListener('controllerchange', () => { if (hadCtl) pending = true; hadCtl = true; });
  // เปิดกล่อง/พิมพ์ค้าง/วาด/อ่านด้วยกันอยู่ = ยังไม่โหลดใหม่ (กันของหาย) · รอสลับออกรอบหน้า
  const busy = () => route().name === 'book' || document.body.classList.contains('sk-on') || document.querySelector('.modal, #onboard, .mscrim, #study, #chat, body.has-study-bar, [contenteditable="true"]') ||
    [...document.querySelectorAll('textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file])')].some(el => el.value);
  document.addEventListener('visibilitychange', () => { if (pending && document.visibilityState === 'hidden' && !busy()) location.reload(); });
}

/** รับทั้ง #home และ #/home (ลิงก์แบบ artifact ส่งต่อได้เฉพาะ #ชื่อ ธรรมดา) */
export function route() {
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('/'); let arg = rest.length ? rest.join('/') : undefined; try { if (arg) arg = decodeURIComponent(arg); } catch {}
  return Object.hasOwn(TITLES, name) ? { name, arg } : { name: 'home' };
}

async function boot() {
  let store, sync;
  const cloud = createCloud();
  reportErrors(cloud);
  // กลับมาจาก Google: ?code=… (หรือ ?error=… ถ้ากดยกเลิก) → แลกเป็นการเข้าสู่ระบบ แล้วลบออกจากแถบที่อยู่ ไปหน้าฉัน
  let signedIn = false, signInErr = '';
  if (/[?&](code|error)=/.test(location.search) || /[#&]error=/.test(location.hash)) {
    try { signedIn = await cloud.finishRedirect(location.search, location.hash); } catch (e) { signInErr = e.message; }
    history.replaceState(history.state, '', location.pathname + (signedIn ? '#/home' : ''));
  }
  // เข้าด้วยอีเมล (กรอกรหัสในหน้าเข้าสู่ระบบ แล้วเปิดแอปใหม่) = เหมือนเพิ่งกลับจาก Google
  try { if (sessionStorage.getItem('sabaii-just-in')) { sessionStorage.removeItem('sabaii-just-in'); signedIn = !!cloud.user(); } } catch {}
  // ต้องเข้าสู่ระบบก่อนทุกครั้ง: ยังไม่เข้า → หน้าเข้าสู่ระบบอย่างเดียว ไม่เปิดแอป
  if (!cloud.user()) {
    showLogin(cloud, { error: signInErr });
    document.documentElement.classList.remove('booting');
    return;
  }
  // หลุดจากระบบกลางทาง (token ใช้ไม่ได้แล้ว / ลบบัญชี) → หน้าเข้าสู่ระบบทับแอป ข้อมูลในเครื่องยังอยู่
  cloud.onChange(u => { if (!u && !app.leaving) showLogin(cloud, { again: true }); });
  try {
    const db = await openBestDB();
    sync = createSync({ db, cloud });
    store = createStore(sync.trackedDB);
    sync.attach(store);
    await store.load();
  }
  catch (e) {
    $('#pane-home').replaceChildren();
    document.documentElement.classList.remove('booting');
    document.body.append(h('div.fatal', h('b', 'เปิดข้อมูลในเครื่องไม่ได้'), h('p', String(e.message || e))));
    return;
  }
  app.store = store; app.cloud = cloud; app.sync = sync;
  document.documentElement.dataset.theme = 'light';
  if (store.state.dbKind !== 'indexeddb') document.body.append(h('div.storage-warn', 'เบราว์เซอร์นี้เก็บข้อมูลถาวรไม่ได้ (โหมดส่วนตัว?) — งานจะหายเมื่อปิดหน้า'));

  const page = $('#page'), nav = $('#nav');
  const NAV = { home: ['home', 'หน้าหลัก'], tasks: ['tasks', 'งาน'], room: ['users', 'ห้อง'], me: ['me', 'ฉัน'] }; // 0.24: ห้องแทนสมุด (สมุดเปิดจากหน้าฉัน)
  nav.querySelectorAll('a').forEach(a => { const [i, l] = NAV[a.dataset.r]; a.innerHTML = ic(i) + `<span>${l}</span>`; });

  // เมนูล่างลอย: หลบเองตอนดูโน้ต และตอนเลื่อนรายการลง · โผล่กลับตอนเลื่อนขึ้น
  let navAway = false;
  app.updateNav = () => {
    const r = route(), here = r.name === 'subject' || r.name === 'book' || r.name === 'notebook' || (r.name === 'profile' && !r.arg) ? 'me' : r.name === 'profile' ? 'room' : r.name;
    nav.classList.toggle('away', navAway || (r.name === 'home' && document.body.classList.contains('note-mode')));
    nav.querySelectorAll('a').forEach(a => { if (a.dataset.r === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  };
  const autoHide = el => { let last = 0; el.addEventListener('scroll', () => { const y = el.scrollTop, dy = y - last; last = y; if (Math.abs(dy) < 4) return; const away = dy > 0 && y > 40; if (away !== navAway) { navAway = away; app.updateNav(); } }, { passive: true }); };
  autoHide(page); autoHide($('#pane-home'));
  navDrag(nav);

  let last = null;
  const views = new Map(), loading = new Set();
  function renderPage() {
    // 0.22: แตะแจ้งเตือน "ถึงเวลาทำ …" → #/note/<id งาน> = เปิดหน้าโน้ตของงานนั้น
    const deep = location.hash.match(/^#\/?note\/(.+)$/);
    if (deep) { history.replaceState(history.state, '', location.pathname + '#/home'); setTimeout(() => app.openNotes(decodeURIComponent(deep[1])), 60); }
    // 0.34 ปุ่มลัด (กดค้างไอคอนบนหน้าจอโฮม) → #/add/<camera|voice|text> = เปิดวิธีเพิ่มงานนั้นทันที
    const add = location.hash.match(/^#\/?add\/(camera|voice|text)$/);
    if (add) { history.replaceState(history.state, '', location.pathname + '#/home'); app.shortcut = add[1]; if (!needsOnboarding()) setTimeout(() => addTask(add[1], '', { shortcut: true }), 60); }
    const r = route(), key = r.name + '/' + (r.arg || '');
    const y = key === last ? page.scrollTop : 0;
    page.hidden = r.name === 'home';
    const entry = PAGES[r.name];
    if (views.has(r.name)) views.get(r.name)(page, r.arg);
    else if (entry && !loading.has(r.name)) {
      loading.add(r.name);
      page.replaceChildren(h('div.phead', h('h1', TITLES[r.name])), h('p.muted', { role: 'status' }, 'กำลังเปิด…'));
      entry[0]().then(module => {
        views.set(r.name, module[entry[1]]);
        if (route().name === r.name) renderPage();
      }, () => {
        if (route().name === r.name) page.replaceChildren(h('p.empty-note', 'เปิดหน้านี้ไม่ได้ ลองเปิดใหม่อีกครั้ง'));
      }).finally(() => loading.delete(r.name));
    } else if (entry && key !== last) {
      page.replaceChildren(h('div.phead', h('h1', TITLES[r.name])), h('p.muted', { role: 'status' }, 'กำลังเปิด…'));
    }
    if (key !== last) { navAway = false; document.title = `${TITLES[r.name]} · SABAii.com`; }
    page.scrollTop = y;
    last = key;
    app.updateNav();
  }
  app.refresh = () => { applyNoteTheme(); renderHomeAll(); renderPage(); };
  applyNoteTheme();
  initHome();
  // โปรไฟล์บนเซิร์ฟเวอร์: เปิดแอป = ยังใช้อยู่ · ชื่อเล่น / วันทำแบบสอบถาม / เขตเวลา ตามเครื่อง
  const profile = createProfileSync({ cloud, getPrefs: () => store.state.prefs, ready: async () => !(await sync.ownerConflict(cloud.user()?.id)) });
  store.subscribe(() => { gcUrls(); app.refresh(); profile.changed(); }); // changed(): รอ 3 วิ แล้วส่งเฉพาะที่ต่างจากที่เคยส่ง
  addEventListener('hashchange', renderPage);
  sync.onStatus(() => { if (route().name === 'me') renderPage(); });
  app.refresh();
  document.documentElement.classList.remove('booting');
  // ครั้งแรก: แบบสอบถามก่อนเข้าแอป · กดมาจากหน้าแนะนำ (?from=landing) ข้ามหน้าต้อนรับไปข้อ 1 เลย
  const fromLanding = new URLSearchParams(location.search).get('from') === 'landing';
  if (location.search) history.replaceState(history.state, '', location.pathname + location.hash);
  if (needsOnboarding()) openOnboarding({ start: fromLanding || signedIn ? 1 : 0 }); // เพิ่งผ่านหน้าเข้าสู่ระบบ = ทักทายไปแล้ว
  else if (!app.shortcut) setTimeout(askNotify, 1200); // มาจากปุ่มลัด = ตั้งใจเพิ่มงาน ไม่ถามแทรก // 0.23.1 ถามเปิดแจ้งเตือนครั้งแรก (ทำแบบสอบถามอยู่ = ถามตอนจบแบบสอบถาม)

  if ('serviceWorker' in navigator && location.protocol !== 'file:') keepFresh();
  // 0.33 เตรียมหน้าแท็บไว้ตอนว่าง → แตะแท็บแล้วขึ้นทันที ไม่มี "กำลังเปิด…"
  const idle = globalThis.requestIdleCallback || (f => setTimeout(f, 300));
  idle(() => { for (const [name, [load, fn]] of Object.entries(PAGES)) if (!views.has(name)) load().then(m => views.has(name) || views.set(name, m[fn])).catch(() => {}); }, { timeout: 1500 });
  addEventListener('offline', () => toast(cloud.user() ? 'ออฟไลน์อยู่ — เพิ่มและแก้งานได้ตามปกติ ต่อเน็ตแล้วจะซิงก์เอง' : 'ออฟไลน์อยู่ — เพิ่มและแก้งานได้ตามปกติ ข้อมูลอยู่ในเครื่อง'));
  // ซิงก์: ตอนเปิดแอป · ต่อเน็ตได้ · กลับมาที่แอป · ทุก 1 นาทีที่เปิดดูอยู่ (แก้งานแล้วส่งเองภายใน 2 วินาที)
  const syncIfIn = () => { if (cloud.user() && document.visibilityState === 'visible') sync.syncNow(); };
  addEventListener('online', syncIfIn);
  document.addEventListener('visibilitychange', syncIfIn);
  setInterval(syncIfIn, 60_000);
  if (signedIn) import('./features/account.js').then(({ afterSignIn }) => {
    if (cloud.user()) return afterSignIn(cloud.user());
  }).catch(() => toast('เตรียมบัญชีไม่สำเร็จ กรุณาเปิดแอปใหม่'));
  else requestAnimationFrame(() => setTimeout(syncIfIn, 0));
  profile.start();
  setTimeout(() => import('./features/room.js').then(m => m.startLive()).catch(() => {}), 1500); // 0.24.1 ช่องสดของห้อง: เพื่อนเห็นว่าออนไลน์
  refreshPush(); // เปิดแจ้งเตือนไว้ = บอกเซิร์ฟเวอร์ซ้ำว่าเครื่องนี้ยังรับอยู่ (endpoint อาจเปลี่ยน)
  globalThis.__sabaii = store; // ใช้ตอนทดสอบเท่านั้น
  globalThis.__ui = { homeState, setSnap, goPage, openNotes: id => app.openNotes(id), startHandsfree: () => import('./features/handsfree.js').then(m => m.startHandsfree()), handSwipe: d => app.handsfree?.swipe(d) };
}
boot();

/** เมนูล่าง: วางนิ้วแล้วลากซ้ายขวา เม็ดกรมท่าเลื่อนตามนิ้ว ปล่อยตรงไหนไปหน้านั้น (แตะเฉย ๆ ยังใช้ได้เหมือนเดิม)
    ข้ามช่องแล้วสั่นเบา ๆ (Android) · ลากเกิน 6px ถึงนับว่าลาก ไม่ให้แตะพลาด */
function navDrag(nav) {
  const links = [...nav.querySelectorAll('a')];
  let d = null, suppress = false;
  const slot = () => (nav.clientWidth - 12) / links.length;
  const idxAt = x => Math.max(0, Math.min(links.length - 1, Math.round(x / slot())));
  nav.addEventListener('pointerdown', e => {
    if (e.button) return;
    const cur = Math.max(0, links.findIndex(a => a.hasAttribute('aria-current')));
    d = { x0: e.clientX, start: cur * slot(), moved: false, at: cur, id: e.pointerId };
  });
  nav.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0;
    if (!d.moved) { if (Math.abs(dx) < 6) return; d.moved = true; nav.classList.add('drag'); nav.setPointerCapture?.(e.pointerId); }
    const x = Math.max(0, Math.min(slot() * (links.length - 1), d.start + dx));
    nav.style.setProperty('--nx', x.toFixed(1) + 'px');
    const i = idxAt(x);
    if (i !== d.at) { d.at = i; navigator.vibrate?.(6); }
    links.forEach((a, k) => a.classList.toggle('over', k === i));
  });
  const end = e => {
    if (!d || (e && e.pointerId !== d.id)) return;
    const done = d; d = null;
    links.forEach(a => a.classList.remove('over'));
    if (!done.moved) return;
    suppress = true; setTimeout(() => { suppress = false; }, 0);
    nav.classList.remove('drag');
    location.hash = links[done.at].getAttribute('href');
    app.updateNav?.();
  };
  nav.addEventListener('pointerup', end); nav.addEventListener('pointercancel', end);
  nav.addEventListener('click', e => { if (suppress) { e.preventDefault(); e.stopPropagation(); } }, true);
}

