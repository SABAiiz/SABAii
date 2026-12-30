// จุดเริ่มแอป: เปิดที่เก็บข้อมูลในเครื่อง → หน้าแรก (ชั้นโน้ต + แผ่นล่าง) · หน้างาน · ห้อง (0.24) · หน้าฉัน · สมุด (เปิดจากหน้าฉัน + สมุดจด #/book/<id>) · หน้าวิชา
import { tr, low, sp, trPage } from './i18n.js';
import { h, ic, toast, $, pullToRefresh, pageSkeleton, bone, netFail, onNet, netWarn, glide, exitSwap } from './ui/kit.js';
import { openBestDB, isFull, readable } from './data/db.js';
import { createStore } from './data/store.js';
import { createCloud } from './data/cloud.js';
import { createProfileSync } from './data/profile.js';
import { createErrorLog } from './data/errlog.js';
import { createSync } from './data/sync.js';
import { showLogin } from './features/login.js';
import { helpLink } from './features/help.js';
import { refreshPush, planAI } from './features/notify.js';
import { isNative, nativeReady } from './native.js'; // 0.53.70 แอป Android แท้: รับลิงก์กลับจาก Google · เปิดหน้าเว็บนอกแอป
import { app, gcUrls } from './features/shared.js';
import { liquidGlass } from './ui/glass.js';
import { initTopbar } from './ui/topbar.js';
import { initHome, renderHomeAll, homeLater, homeNow, homeState, setSnap, goPage, syncReach } from './features/home.js';
import { addTask } from './features/add.js';
import { syncMini } from './features/mini.js';
import { applyNoteTheme } from './features/notestyle.js';
import { needsOnboarding, openOnboarding } from './features/onboard.js';
import { isClassroomReturn, finishClassroom, classroomView, freshen } from './features/classroom.js';
import { fixQuickTasks, isWidgetLink, openWidgetLink, isWidgetSetup, openWidgetSetup } from './features/widget.js';

globalThis.SABAII_VERSION = '0.99.106';
// 0.99.52 แอปพัง = บอกหลังบ้าน (/hub/) · เปิดจากเครื่องนักพัฒนา (localhost) ไม่ส่ง ยกเว้นแอป Android แท้
let logTo = null;
const errlog = createErrorLog({
  info: () => ({ version: globalThis.SABAII_VERSION, route: route().name, ua: navigator.userAgent, online: navigator.onLine }),
  send: row => (location.protocol === 'https:' && (isNative || location.hostname !== 'localhost') ? (app.cloud || (logTo ||= createCloud())).logError(row) : null),
});
initTopbar();
trPage(); // 0.99.63 ข้อความใน index.html ตามภาษาที่เลือก
const TITLES = { home: tr`หน้าหลัก`, tasks: tr`คลัง`, task: tr`งาน`, classroom: 'Classroom', room: tr`ห้อง`, rooms: tr`ห้องทั้งหมด`, profile: tr`โปรไฟล์`, notebook: tr`สมุด`, me: tr`ฉัน`, subject: tr`วิชา`, book: tr`สมุดจด` };
const PAGES = {
  tasks: [() => import('./features/tasks.js'), 'tasksView'],
  subject: [() => import('./features/tasks.js'), 'subjectView'],
  task: [() => import('./features/tasks.js'), 'taskView'],
  classroom: [async () => ({ classroomView }), 'classroomView'], // 0.99.66 บ้านของงานจาก Google Classroom: ตรวจงานใหม่ · เลือกห้องเรียน · จัดการการเชื่อม
  room: [() => import('./features/room.js'), 'roomView'],
  rooms: [() => import('./features/room.js'), 'roomsView'], // 0.99.67 หน้ารวมทุกห้อง
  profile: [() => import('./features/profile.js'), 'profileView'],
  notebook: [() => import('./features/notebook.js'), 'notebookView'],
  book: [() => import('./features/sketch.js'), 'bookView'],
  me: [() => import('./features/me.js'), 'meView'],
};

/** 0.33 service worker ให้แอปเปิดจากชุดในเครื่องทันที · รุ่นใหม่ติดตั้งเบื้องหลัง
 *  0.70.4 เลิกโหลดใหม่ทุกครั้งที่สลับออก: กดถ่ายรูป/เลือกรูป/เข้า Google/แชร์ ก็นับเป็นสลับออก → แอปรีเองหลายรอบต่อวัน (deploy บ่อย)
 *  0.72.5 สลับห้องไม่กระตุก: หน้าห้องใหม่ลอยขึ้นรอบเดียว (เดิมของใหม่จากเน็ตมาระหว่างท่า = วาดทับ ท่าเริ่มใหม่จากโปร่งใส หน้าวูบ) · ไม่จางหน้าห้องเหลือครึ่งระหว่างโหลดแล้วเด้งกลับ (มีแถบบางบนสุดบอกอยู่แล้ว)
 *  0.79.1 หน้าฉัน: ชิดซ้ายทั้งหน้า · หัว = รูปเล็ก + ชื่อ + เฟือง · จุดเด่นเดียว = ตัวเลขไฟในการ์ดเดียวกับสัปดาห์และงานถัดไป · แถวในกลุ่ม
 *  0.79.2 หน้าฉัน: กลับโครง 0.79.0 (กลางจอ) · ขนาดลดหลั่น รูป → ชื่อ → ไฟ → สัปดาห์ → งาน → แถว · ตัดข้อความเกิน (หัวประโยค · บรรทัดดีที่สุด · แถวเลขวันที่ · ป้ายส้ม · ตัวเลขในแถว)
 *  0.79.3 หน้าฉัน: ส่วนบนเป็นการ์ดเดียวแบบแถว (รูป + ชื่อ | ไฟ · วงสัปดาห์) · ตัดชั้นห้องและการ์ดงานถัดไป
 *  0.80.0 หน้าฉัน = hub (แบบหน้า "คุณ" ของ Spotify/YouTube): การ์ดฉัน · สถิติ 3 ช่อง · ชั้นวาง "จาก SABAii" ข่าว + ช่องสปอนเซอร์ (ป้ายประชาสัมพันธ์) · ประตูทุกฟีเจอร์ 4×2 · แจ้งเตือน/ตั้งค่า
 *  0.80.2 บั๊กขอบหน้าแรก + รูปคลัง: แผ่นหน้าแรกสูงตามกล่อง fixed เต็มจอ (iPhone ปิดคีย์บอร์ดแล้ว innerHeight ค้าง → รายการงานโดนตัด เหลือช่องว่างเหนือเมนู) · โลโก้ห้องในคลังโหลดเอง (เดิมต้องเปิดหน้าห้องก่อน ไม่งั้นค้างเป็นไอคอนจรวด) · รูปย่อเปิดไม่ได้ = ใช้รูปเต็ม/การ์ดชื่องาน
 *  0.80.1 หน้าฉันไม่ไถลข้าง: ชั้นวาง "จาก SABAii" ยื่นเกินขอบจอข้างละ 4px (ดึงออก 20 แต่หน้าเว้น 16) → หน้าทั้งหน้าเลื่อนซ้ายขวาได้ตอนปัด
 *  0.79.0 หน้าฉัน = แบบ 1+10+14+20 ที่เจ้าของเลือก: ตัวฉันกลางจอ · ประโยคใหญ่ "ส่งทันติดกัน N งาน" · วงสัปดาห์ไม่มีกรอบ · การ์ดงานถัดไป · แถวในกลุ่ม (โน้ต สรุปสัปดาห์ วิชา · แจ้งเตือน ตั้งค่า)
 *  0.78.2 หน้าฉัน: วงสัปดาห์กลับมาในการ์ดไฟ · ส่งตรงเวลา + งานที่จด เป็นแถวเล็กใต้การ์ดไฟ
 *  0.78.1 หน้าฉันเบาลง: เหลือ ตัวฉัน (แถวไม่มีกรอบ) → การ์ดไฟ + งานถัดไปติ๊กส่ง → โน้ตแถวเลื่อนข้าง · หัวงานย้ายไปตั้งค่า · ตัดสูงสุด วงสัปดาห์ 2 สถิติ ทางลัดตั้งค่า
 *  0.78.0 หน้าฉันจัดโครงใหม่: โปรไฟล์แถวนอน · การ์ดไฟรวมที่เดียว (ไฟติดกัน + สูงสุด + สัปดาห์นี้ + งานถัดไปติ๊กส่ง) ขึ้นจอแรก · เหลือ 2 สถิติ · โน้ตเป็นแถวเลื่อนข้าง · ทางลัดตั้งค่าท้ายหน้า
 *  0.77.0 หน้าฉันแบบเดิม ยกระดับ: งานถัดไปพร้อมปุ่มติ๊กส่งในการ์ดสัปดาห์นี้ (บอกว่าส่งแล้วไฟเป็นเท่าไร) · สถิติเป็น 0 ยังมีสี · ปุ่มเพิ่มชั้นสั้นลง · ตัดบรรทัด "เห็นคนเดียว"
 *  0.72.4 ธีมมืดรอบ 2: หน้าคิวอาร์ชวนเพื่อนพื้นมืด (การ์ดคิวอาร์ขาวเหมือนเดิม) · ตกแต่งห้องพื้น "ปกติ" เป็นพื้นมืดตามหน้าห้องจริง · เช็กลิสต์ตัวใหญ่ที่ติ๊กแล้วเห็นเครื่องหมายถูก · "ใช้รูป" ในช่องโลโก้ไม่โดนตัด · ปฏิทินหน้าแรกไม่เป็นก้อนเทาสว่าง · ชิปที่เลือกอยู่เป็นฟ้าหลัก (เดิมกรมท่าหม่นแทบไม่ต่าง) · เส้นขอบการ์ดบางลงทั้งแอป · กล่องถ่ายรูปกระดานฟ้าหลัก · ไอคอนห้องในสลับห้องไม่จ้า · สตอรี่ปุ่ม "+ ใส่งานฉัน" ขาวแบบธีมสว่าง
 *  0.72.3 เก็บรอบ 2: วิชาของฉันเหลือจุดลาก (ไม่มีบรรทัดสอน/ลูกศร) · แก้โปรไฟล์ ข้อมูลของฉัน ตกแต่งห้อง ปักหมุด ชวนเพื่อน ไม่มีบรรทัดอธิบายเล็ก · ช่องกรอกไม่มี "เช่น …" · ชิปวิชาในห้องใช้ชื่อวิชาของเรา · ไอคอนดนตรีซ้ำในโลโก้ห้อง → 🎉
 *  0.72.2 เก็บรายละเอียด: ชื่อเว็บ sabaii.app (เดิม SABAii.com) · การ์ดห้องที่เป็นงานสอบเขียน "สอบ" ไม่ใช่ "ส่ง" สอบไปแล้วไม่แดง · ชื่อย่อวิชาจากเพื่อน (คณิต) = วิชาของเรา ไม่สร้างวิชาซ้ำ · คำอังกฤษยาวบนการ์ดคลังไม่ขาดกลางคำ · ตั้งค่าไม่มีบรรทัดอธิบายเล็ก
 *  0.72.1 แยกประเภทการเตือน: ชิป การบ้าน · สอบ · กิจกรรม · เตือนอื่นๆ ในแผ่น "จะให้เตือนตอนไหน" (หน้าจดงานคงแบบเดิม 2 แถว — เจ้าของ: 3 แถวเยอะไป) · กิจกรรม/เตือนไม่มีคำว่า "ส่ง" ผ่านไปแล้วไม่แดง
 *  0.71.0 เจ้าของเลือก 3 ข้อ: ไม่มีป้ายสอนดึงค้างจอ · หัวโน้ต "โน้ต · ติ๊กแล้ว" + ชื่อใต้ไอคอน · ตั้งค่าไม่มีคำอธิบายใต้แถว
 *  ตอนนี้ใช้รุ่นใหม่เมื่อเปิดแอปใหม่ หรือกลับมาหลังออกไปนาน (AWAY_MS) เท่านั้น · หน้าเก่าที่เปิดอยู่ยังใช้ชุดเดิมของมันได้ (PINS ใน sw.js) */
const AWAY_MS = 30 * 60 * 1000;
function keepFresh() {
  const sw = navigator.serviceWorker, hadOld = !!sw.controller;
  let pending = false, hiddenAt = 0;
  sw.register('./sw.js').then(reg => {
    // ค้างแอปไว้นาน (มือถือไม่ปิดแอปจริง) → กลับมาที่แอปเมื่อไหร่ เช็กรุ่นใหม่ด้วย
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg?.update?.().catch?.(() => {}); });
  }).catch(() => {});
  sw.addEventListener('controllerchange', () => { if (hadOld) pending = true; });
  // เปิดกล่อง/พิมพ์ค้าง/วาด/อ่านด้วยกันอยู่ = ยังไม่โหลดใหม่ (กันของหาย) · รอสลับออกรอบหน้า
  // 0.53.68 หน้าเขียน (#sk) เปิดได้จากหน้าวิชา/หน้าหลักด้วย ไม่ใช่แค่ #/book → นับเป็นไม่ว่างเสมอ
  const busy = () => route().name === 'book' || document.querySelector('#sk, .modal, #onboard, #tour, .mscrim, #study, #chat, body.has-study-bar, [contenteditable="true"]') ||
    [...document.querySelectorAll('textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file])')].some(el => el.value);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (pending && hiddenAt && Date.now() - hiddenAt >= AWAY_MS && !busy()) location.reload();
  });
}

/** รับทั้ง #home และ #/home (ลิงก์แบบ artifact ส่งต่อได้เฉพาะ #ชื่อ ธรรมดา) */
export function route() {
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('/'); let arg = rest.length ? rest.join('/') : undefined; try { if (arg) arg = decodeURIComponent(arg); } catch {}
  return Object.hasOwn(TITLES, name) ? { name, arg } : { name: 'home' };
}

// 0.53.56 (รีวิว) หน้าแรกพร้อม · boot.js ไม่ได้ทำงานเลย (โหลดไม่ขึ้น/ล้มทั้งไฟล์) = ถอดหน้าเปิดเอง
//   ไม่งั้นคนที่ปิดการเคลื่อนไหวไว้ ทางหนีไฟของ CSS ไม่ทำงาน หน้าขาวบังแอปไปตลอด
function unboot() {
  document.documentElement.classList.remove('booting');
  if (typeof window.bootStep !== 'function') { document.getElementById('boot')?.remove(); window.sabaiiTheme?.ready?.(); }
}
async function boot() {
  await nativeReady; // 0.53.71 แอปแท้: รู้ก่อนว่าเครื่องนี้เปิดแจ้งเตือน Firebase ได้ไหม (บนเว็บเสร็จทันที)
  let store, sync;
  const cloud = createCloud();
  // กลับมาจาก Google: ?code=… (หรือ ?error=… ถ้ากดยกเลิก) → แลกเป็นการเข้าสู่ระบบ แล้วลบออกจากแถบที่อยู่ ไปหน้าฉัน
  let signedIn = false, signInErr = '';
  // 0.99.66 กลับจากการเชื่อม Google Classroom (state=gc.…) ไม่ใช่การเข้าสู่ระบบ → เก็บไว้ทำหลังเปิดข้อมูลในเครื่อง
  let gcBack = '';
  if (isClassroomReturn(location.search)) { gcBack = location.search; history.replaceState(history.state, '', location.pathname + '#/home'); }
  else if (/[?&](code|error)=/.test(location.search) || /[#&]error=/.test(location.hash)) {
    try { signedIn = await cloud.finishRedirect(location.search, location.hash); } catch (e) { signInErr = e.message; }
    history.replaceState(history.state, '', location.pathname + (signedIn ? '#/home' : ''));
  }
  // เข้าด้วยอีเมล (กรอกรหัสในหน้าเข้าสู่ระบบ แล้วเปิดแอปใหม่) = เหมือนเพิ่งกลับจาก Google
  try { if (sessionStorage.getItem('sabaii-just-in')) { sessionStorage.removeItem('sabaii-just-in'); signedIn = !!cloud.user(); } } catch {}
  // 0.36 เปิดจากคิวอาร์/ลิงก์ชวนเข้าห้อง (#/join/รหัส) → จำรหัสไว้ก่อน (รอดผ่านหน้าเข้าสู่ระบบ/Google) แล้วไปหน้าห้อง
  try {
    const jm = location.hash.match(/^#\/?join\/([A-Za-z0-9]{6})$/);
    if (jm) { localStorage.setItem('sabaii-join', jm[1].toUpperCase()); localStorage.removeItem('sabaii-join-ok'); // 0.99.94 ชื่อห้องมากับลิงก์ (?room=) ใช้โชว์ในหน้าเข้าสู่ระบบเท่านั้น
      localStorage.setItem('sabaii-join-name', (new URLSearchParams(location.search).get('room') || '').replace(/\s+/g, ' ').trim().slice(0, 40)); history.replaceState(history.state, '', location.pathname + '#/room'); }
    else if (localStorage.getItem('sabaii-join')) history.replaceState(history.state, '', location.pathname + '#/room');
  } catch {}
  // ต้องเข้าสู่ระบบก่อนทุกครั้ง: ยังไม่เข้า → หน้าเข้าสู่ระบบอย่างเดียว ไม่เปิดแอป
  if (!cloud.user()) {
    showLogin(cloud, { error: signInErr });
    unboot();
    return;
  }
  // หลุดจากระบบกลางทาง (token ใช้ไม่ได้แล้ว / ลบบัญชี) → หน้าเข้าสู่ระบบทับแอป ข้อมูลในเครื่องยังอยู่
  cloud.onChange(u => { if (!u && !app.leaving) showLogin(cloud, { again: true }); });
  try {
    window.bootStep?.('auth'); // 0.53.54 แถบหน้าเปิดเดินตามข้อมูลจริง (src/boot.js)
    const db = await openBestDB();
    window.bootStep?.('db');
    sync = createSync({ db, cloud, report: errlog.report });
    store = createStore(sync.trackedDB);
    sync.attach(store);
    await store.load();
    window.bootStep?.('data');
  }
  catch (e) {
    errlog.report(e);
    $('#pane-home').replaceChildren();
    unboot();
    const why = String(e?.message || e); $('#nav').hidden = true;
    document.body.append(h('div.fatal', { role: 'alert' }, h('b', tr`เปิดข้อมูลในเครื่องไม่ได้`), h('p', tr`งานที่ซิงก์แล้วยังอยู่ในบัญชี ลองเปิดใหม่อีกครั้ง`), h('small', why),
      h('button.btn.primary', { type: 'button', onclick: () => location.reload() }, tr`ลองอีกครั้ง`), h('a.btn.ghost', { href: helpLink(why) }, tr`แจ้งปัญหา`)));
    return;
  }
  app.store = store; app.cloud = cloud; app.sync = sync;
  // 0.53.64 เครื่องที่ใช้ร่วมกัน: ข้อมูลในเครื่องยังเป็นของบัญชีก่อนหน้า → ถามล้างก่อนโชว์อะไรทั้งนั้น
  //   (เดิมเช็กเฉพาะตอนเพิ่งกลับจากหน้าเข้าสู่ระบบ — รีโหลดครั้งเดียว = คนถัดไปเปิดดู/แก้งาน โน้ต สมุดของคนก่อนได้)
  if (await sync.ownerConflict(cloud.user().id).catch(() => false)) {
    unboot();
    const { afterSignIn } = await import('./features/account.js');
    await afterSignIn(cloud.user()); // ล้างแล้วเปิดใหม่ · หรือยกเลิก = ออกจากระบบ (หน้าเข้าสู่ระบบขึ้นแทน)
    return;
  }
  if (store.state.dbKind !== 'indexeddb') document.body.append(h('div.storage-warn', tr`เบราว์เซอร์นี้เก็บข้อมูลถาวรไม่ได้ (โหมดส่วนตัว?) งานจะหายเมื่อปิดหน้า`));

  // 0.99.68 ที่เก็บเต็มตอนกดอะไรที่ไม่มีคนรับ error (ติ๊กส่ง ลบ เลื่อนวัน) → บอก ไม่เงียบ
  addEventListener('unhandledrejection', e => { if (isFull(e.reason)) toast(readable(e.reason).message); });

  const page = $('#page'), nav = $('#nav');
  const NAV = { home: ['home', tr`หน้าหลัก`], tasks: ['grid', tr`คลัง`], room: ['users', tr`ห้อง`], me: ['me', tr`ฉัน`] }; // 0.24: ห้องแทนสมุด (สมุดเปิดจากหน้าฉัน)
  nav.querySelectorAll('a').forEach(a => { const [i, l] = NAV[a.dataset.r]; a.innerHTML = ic(i) + `<span>${l}</span>`; });

  // เมนูล่างลอย: หลบเองตอนดูโน้ต และตอนเลื่อนรายการลง · โผล่กลับตอนเลื่อนขึ้น
  let navAway = false;
  app.updateNav = () => {
    const r = route(), here = r.name === 'subject' || r.name === 'book' || r.name === 'notebook' || (r.name === 'profile' && !r.arg) ? 'me' : r.name === 'profile' ? 'room' : r.name === 'task' || r.name === 'classroom' || r.name === 'rooms' ? 'tasks' : r.name;
    const noteMode = r.name === 'home' && document.body.classList.contains('note-mode');
    // 0.50.23 แถบเมนูด้านข้าง (ไอแพดจอกว้าง) ไม่บังเนื้อหา → ไม่ต้องหลบตอนเลื่อน (เดิมไอคอนหายเหลือแถบขาวเปล่า) · หลบเฉพาะตอนดูโน้ตเต็มจอ
    const side = document.documentElement.dataset.size === 'tablet' && matchMedia('(min-width: 700px)').matches;
    nav.classList.toggle('away', (navAway && !side) || noteMode);
    nav.querySelectorAll('a').forEach(a => { if (a.dataset.r === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    syncMini();
  };
  matchMedia('(min-width: 700px)').addEventListener?.('change', () => app.updateNav()); // 0.84 จอกว้าง/แคบลงขณะเปิดอยู่ (หมุนจอ · สลับเป็นไอแพด) เมนูที่หลบไว้ต้องกลับมา
  const autoHide = el => { let last = 0; el.addEventListener('scroll', () => { const y = el.scrollTop, dy = y - last; last = y; if (Math.abs(dy) < 4) return; const away = dy > 0 && y > 40; if (away !== navAway) { navAway = away; app.updateNav(); } }, { passive: true }); };
  autoHide(page); autoHide($('#pane-home'));
  navDrag(nav);

  let last = null, failed = null;
  const views = new Map(), loading = new Set();
  // 0.53.49 เปิดหน้าครั้งแรก = โครงหน้า (รอนานมีบรรทัดเน็ตช้า) · โหลดไม่ขึ้น = เหตุผล + ปุ่มลองใหม่ · เน็ตกลับมาลองเอง
  const waitPage = name => page.replaceChildren(h('div.phead', h('h1', TITLES[name])), pageSkeleton(tr`กำลังเปิด` + sp + low(TITLES[name]),
    bone('100%', 46, '.p'), bone('100%', 150, '.r'), h('div.ld-row', bone('50%', 110, '.r'), bone('50%', 110, '.r')), bone('100%', 88, '.r')));
  // 0.53.56 (รีวิว) หน้าโหลดไม่ขึ้น = โหลดแอปใหม่ทั้งหน้า ไม่ใช่ import() ซ้ำ: เบราว์เซอร์จำ module ที่ล้มไว้ (ลองซ้ำก็ล้มเดิม)
  //   และกรณีเวอร์ชันชนกันหลังอัปเดต (ไฟล์ใหม่เรียกของที่ kit.js เก่าในหน่วยความจำไม่มี) ลองซ้ำไม่มีวันหาย
  const retryPage = () => (navigator.onLine ? location.reload() : renderPage());
  onNet(up => { if (up && failed && failed === route().name && document.visibilityState === 'visible') location.reload(); });
  /** 0.99.71 แตะแจ้งเตือนของงานที่ไม่อยู่แล้ว (เดิมเปิดโน้ตของงานอื่นแทน) · ยังไม่มีในเครื่อง = อาจเพิ่งจดจากอีกเครื่อง ซิงก์ก่อนแล้วดูใหม่ */
  async function openDeep(id) {
    const find = () => store.state.tasks.find(t => t.id === id);
    if (!find()) try { await within(sync.syncNow(), 6000); } catch {}
    const t = find();
    if (t && !t.deleted_at) return app.openNotes(id);
    if (!t) return toast(tr`ไม่เจองานนี้ อาจถูกลบไปแล้ว`);
    toast(tr`งานนี้ถูกลบไปแล้ว`, { label: tr`กู้คืน`, run: async () => { try { await store.restoreTask(id); app.openNotes(id); } catch (e) { toast(e.message || tr`กู้คืนไม่สำเร็จ ลองอีกครั้ง`); } } });
  }
  function renderPage() {
    // 0.22: แตะแจ้งเตือน "ถึงเวลาทำ …" → #/note/<id งาน> = เปิดหน้าโน้ตของงานนั้น
    const deep = location.hash.match(/^#\/?note\/(.+)$/);
    if (deep) { history.replaceState(history.state, '', location.pathname + '#/home'); let id = deep[1]; try { id = decodeURIComponent(id); } catch {} setTimeout(() => openDeep(id), 60); }
    // 0.34 ปุ่มลัด (กดค้างไอคอนบนหน้าจอโฮม) → #/add/<camera|voice|text> = เปิดวิธีเพิ่มงานนั้นทันที
    // 0.60 แตะวิดเจ็ต Android ที่ยังไม่เชื่อม → #/widget-link?n=… = กล่องเชื่อมวิดเจ็ต
    if (isWidgetLink(location.hash)) { const hash = location.hash; history.replaceState(history.state, '', location.pathname + '#/home'); setTimeout(() => openWidgetLink(hash), 60); }
    // 0.60.3 #/widget = กล่องวิดเจ็ตในตั้งค่า (ส่งลิงก์ให้เพื่อนได้) · ?app=0 = Chrome ส่งกลับเพราะเครื่องไม่มีแอป SABAii
    if (isWidgetSetup(location.hash)) { const noApp = /app=0/.test(location.hash); history.replaceState(history.state, '', location.pathname + '#/me/set'); setTimeout(() => openWidgetSetup({ noApp }), 60); }
    const add = location.hash.match(/^#\/?add\/(camera|voice|text|photo)$/);
    if (add) { history.replaceState(history.state, '', location.pathname + '#/home'); app.shortcut = add[1]; if (!needsOnboarding()) setTimeout(() => addTask(add[1] === 'photo' ? 'text' : add[1], '', { shortcut: true, attach: add[1] === 'photo' }), 60); } // photo (วิดเจ็ต): เบราว์เซอร์ไม่ให้เปิดคลังรูปเองถ้าไม่ได้แตะในหน้า → เปิดกล่องเพิ่มงานที่มีปุ่มเพิ่มรูปรอไว้
    const r = route(), key = r.name + '/' + (r.arg || '');
    // 0.64 เร็วขึ้น: อ่าน/ตั้งตำแหน่งเลื่อน "ก่อน" เปลี่ยนเนื้อหา (ตอนนั้นหน้ายังจัดเสร็จอยู่ = ไม่ต้องคำนวณหน้าใหม่ทั้งหน้ากลางคัน)
    //   หน้าที่ซ่อนอยู่ตั้งค่าไม่ได้ แต่ซ่อนได้ทางเดียวคือเปลี่ยนหน้า = ถูกตั้งเป็น 0 ไว้แล้วตอนออก
    const y = key === last ? page.scrollTop : 0;
    if (key !== last && !page.hidden) page.scrollTop = 0;
    if (r.name === 'home') homeNow(); else if (key !== last) homeLater(false);
    page.hidden = r.name === 'home'; syncReach(); // หน้าแรกถูกบัง = Tab ข้ามไป
    const entry = PAGES[r.name];
    if (views.has(r.name)) views.get(r.name)(page, r.arg);
    else if (entry && !loading.has(r.name)) {
      loading.add(r.name);
      waitPage(r.name);
      entry[0]().then(module => {
        if (failed === r.name) failed = null;
        views.set(r.name, module[entry[1]]);
        if (route().name === r.name) renderPage();
      }, e => {
        if (navigator.onLine) errlog.report(e);
        failed = r.name;
        if (route().name === r.name) page.replaceChildren(h('div.phead', h('h1', TITLES[r.name])), netFail({ off: true, what: tr`หน้านี้`, retry: retryPage }));
      }).finally(() => loading.delete(r.name));
    } else if (entry && key !== last) {
      waitPage(r.name);
    }
    if (key !== last) {
      navAway = false; document.title = `${TITLES[r.name]} · SABAii`;
      // 0.50 เปลี่ยนหน้า = เนื้อหาลอยขึ้นสั้น ๆ (ภาษาเดียวกับ StudentOS) · เฉพาะตอนเปลี่ยนหน้าจริง ข้อมูลอัปเดตในหน้าเดิมไม่กระตุก
      if (r.name === 'home' && last) $('#pane-home').animate([{ opacity: 0, transform: 'translateY(4px)' }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' }); // 0.57.23 กลับหน้าแรกเคยตัดฉับ
      // 0.64 ไม่ถอดคลาสแล้วบังคับวาดใหม่ (void offsetWidth = คำนวณทั้งหน้าเพิ่มอีกรอบทุกครั้งที่แตะแท็บ) · เนื้อหาใหม่เป็นชิ้นใหม่ เล่นท่าเข้าเองอยู่แล้ว
      if (r.name !== 'home') { page.classList.add('enter'); clearTimeout(page._enterT); page._enterT = setTimeout(() => page.classList.remove('enter'), 520); }
    }
    if (y) page.scrollTop = y;
    last = key;
    app.updateNav();
  }
  // 0.57.23 ข้อมูลเปลี่ยน = วาดใหม่ แล้วให้ของไหลจากที่เดิมไปที่ใหม่ (เฉพาะหน้าที่มองเห็น)
  app.refresh = () => {
    applyNoteTheme(); syncMini();
    page.hidden ? glide($('#pane-home'), renderHomeAll) : homeLater();
    glide(page, renderPage, p => p.querySelector(':scope > .kl-wrap') || p);
  };
  applyNoteTheme();
  initHome();
  // โปรไฟล์บนเซิร์ฟเวอร์: เปิดแอป = ยังใช้อยู่ · ชื่อเล่น / วันทำแบบสอบถาม / เขตเวลา ตามเครื่อง
  const profile = createProfileSync({ cloud, getPrefs: () => store.state.prefs, ready: async () => !(await sync.ownerConflict(cloud.user()?.id)) });
  store.subscribe(() => { gcUrls(); app.refresh(); profile.changed(); fixQuickTasks(); planAI(); }); // changed(): รอ 3 วิ แล้วส่งเฉพาะที่ต่างจากที่เคยส่ง
  addEventListener('hashchange', () => exitSwap(renderPage)); // 0.88 ออกจากหน้า = มีท่าออก
  // 0.52 หน้าห้อง: ดึงลงจากบนสุด = โหลดห้องใหม่ (ข้อมูลมาจากเพื่อน ๆ บนเซิร์ฟเวอร์ · หน้าอื่นเป็นของในเครื่อง ไม่ต้องดึง)
  liquidGlass($('#nav'), { strength: 26 }); // 0.53 เมนูล่างเป็นแก้วจริง: ดัดภาพที่อยู่ข้างหลังตรงขอบ (Chrome/Android) · Safari ได้ชั้นแสงจาก CSS
  pullToRefresh($('#page'), { when: () => route().name === 'room' && !!cloud.user(), run: () => import('./features/room.js').then(m => m.refreshRoom()) });
  sync.onStatus(() => { if (route().name === 'me') renderPage(); });
  // 0.99.71 ซิงก์ไม่ผ่านสองรอบติด (ไม่ใช่แค่เน็ตหลุด) → ป้ายเล็กเหนือเมนู แตะดูสาเหตุ · เรื่องเดิมบอกครั้งเดียวต่อการเปิดแอป · ผ่านแล้วหายเอง
  let syncBad = 0, syncSaid = '';
  sync.onStatus(st => {
    if (st.state === 'idle') { syncBad = 0; syncSaid = ''; return netWarn(null); }
    if (st.state !== 'error' || ++syncBad < 2 || syncSaid === st.error) return;
    if (netWarn(tr`งานยังไม่ขึ้นบัญชี`, tr`ดูสาเหตุ`, () => import('./features/account.js').then(a => a.openAccount()))) syncSaid = st.error;
  });
  app.refresh();
  unboot();
  // ครั้งแรก: แบบสอบถามก่อนเข้าแอป · กดมาจากหน้าแนะนำ (?from=landing) ข้ามหน้าต้อนรับไปข้อ 1 เลย
  const qs = new URLSearchParams(location.search);
  const fromLanding = qs.get('from') === 'landing';
  if (qs.has('ads')) try { sessionStorage.setItem('sabaii.ads', qs.get('ads')); } catch {} // 0.48 ?ads=demo = ดูหน้าตาช่องโฆษณาในคลัง (เฉพาะแท็บนี้)
  // 0.39 แชร์จากแอปอื่น (LINE: กดค้างข้อความ → แชร์ → SABAii) → เปิดช่องพิมพ์งานพร้อมข้อความ ให้แอปแยกเป็นหลายงาน · ยังไม่บันทึกจนกว่าผู้ใช้กด
  const shared = [qs.get('share_text'), qs.get('share_url')].filter(Boolean).join('\n').trim() || (qs.get('share_title') || '').trim();
  const sharedPost = qs.get('share') === '1'; // 0.61 แชร์แบบ POST (ข้อความ + รูป) ผ่าน sw.js → อ่านจาก Cache แล้วลบ
  if (location.search) history.replaceState(history.state, '', location.pathname + (shared || sharedPost ? '#/home' : location.hash));
  if (shared) { app.shortcut = 'share'; if (!needsOnboarding()) setTimeout(() => addTask('text', shared.slice(0, 4000), { shortcut: true, room: 'auto', ai: true }), 60); }
  if (sharedPost) { app.shortcut = 'share'; takeShared().then(s => { if (s && !needsOnboarding()) addTask(s.files.length ? 'file' : 'text', s.text, { shortcut: true, room: 'auto', ai: true, files: s.files }); }); }
  // เครื่องใหม่/เพิ่งเข้าระบบใหม่: ค่าในเครื่องยังว่าง → ดึงของบัญชีจากคลาวด์ก่อน (ชื่อ · ทำแบบสอบถามแล้ว) ไม่งั้นบัญชีเดิมโดนถามเหมือนสมัครใหม่
  (needsOnboarding() ? restoreOnboarded(cloud, sync, store) : Promise.resolve()).then(() => {
    if (needsOnboarding() && joinWaiting()) return skipToRoom(store); // 0.99.94 เพื่อนชวนมา = เข้าห้องก่อน ไม่ถามวิชา (ตั้งทีหลังได้ที่หน้าฉัน)
    if (needsOnboarding()) openOnboarding({ start: fromLanding || signedIn ? 1 : 0 }); // เพิ่งผ่านหน้าเข้าสู่ระบบ = ทักทายไปแล้ว
    else dispatchEvent(new Event('sabaii:onboarded')); // 0.50 ไม่ถามแจ้งเตือนตอนเปิดแอปแล้ว — ถามหลังบันทึกงานแรกที่มีวันส่ง (add.js)
  }); // มาจากปุ่มลัด = ตั้งใจเพิ่มงาน ไม่ถามแทรก // 0.23.1 ถามเปิดแจ้งเตือนครั้งแรก (ทำแบบสอบถามอยู่ = ถามตอนจบแบบสอบถาม)

  // 0.53.64 เปิดครั้งแรก (ยังไม่มีชุดในเครื่อง): ลงทะเบียนหลังหน้าโหลดรูปครบ — ชุดออฟไลน์ (~1MB) ไม่แย่งเน็ตกับหน้าแรก
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !isNative) { // แอปแท้: ไฟล์อยู่ในตัวแอปแล้ว ไม่ต้องมีแคช (แคชเก่าจะค้างรุ่นเดิม)
    if (navigator.serviceWorker.controller || document.readyState === 'complete') keepFresh();
    else addEventListener('load', () => setTimeout(keepFresh, 400), { once: true });
  }
  // 0.33 เตรียมหน้าแท็บไว้ตอนว่าง → แตะแท็บแล้วขึ้นทันที ไม่มี "กำลังเปิด…"
  const idle = globalThis.requestIdleCallback || (f => setTimeout(f, 300));
  idle(() => { for (const [name, [load, fn]] of Object.entries(PAGES)) if (!views.has(name)) load().then(m => views.has(name) || views.set(name, m[fn])).catch(() => {}); }, { timeout: 1500 });
  // 0.53.56 (รีวิว) ตอนออฟไลน์มีชิป "ออฟไลน์อยู่" ค้างบนจอแล้ว (kit.js) — เอา toast ซ้ำออก (เคยทับกันตอนเปิดแผ่น/โหมดอ่าน)
  // ซิงก์: ตอนเปิดแอป · ต่อเน็ตได้ · กลับมาที่แอป · ทุก 1 นาทีที่เปิดดูอยู่ (แก้งานแล้วส่งเองภายใน 2 วินาที)
  const syncIfIn = () => { if (cloud.user() && document.visibilityState === 'visible') { sync.syncNow(); freshen(); } };
  addEventListener('online', syncIfIn);
  document.addEventListener('visibilitychange', syncIfIn);
  setInterval(syncIfIn, 60_000);
  if (signedIn) import('./features/account.js').then(({ afterSignIn }) => {
    if (cloud.user()) return afterSignIn(cloud.user());
  }).catch(() => toast(tr`เตรียมบัญชีไม่สำเร็จ กรุณาเปิดแอปใหม่`));
  else requestAnimationFrame(() => setTimeout(syncIfIn, 0));
  if (gcBack) setTimeout(() => finishClassroom(gcBack), 300);
  profile.start();
  setTimeout(() => import('./features/room.js').then(m => m.startLive()).catch(() => {}), 1500);
  setTimeout(() => import('./features/avatar.js').then(m => m.sendAvatar()).catch(() => {}), 5000); // 0.93 รูปโปรไฟล์ที่ยังส่งไม่ถึงบัญชี ลองใหม่ทุกครั้งที่เปิดแอป
  setTimeout(() => import('./features/images.js').then(m => m.backfillThumbnails(store)).catch(() => {}), 4000); // 0.53.65 ภาพย่อให้รูปที่ยังไม่มี // 0.24.1 ช่องสดของห้อง: เพื่อนเห็นว่าออนไลน์
  refreshPush(); // เปิดแจ้งเตือนไว้ = บอกเซิร์ฟเวอร์ซ้ำว่าเครื่องนี้ยังรับอยู่ (endpoint อาจเปลี่ยน)
  globalThis.__sabaii = store; // ใช้ตอนทดสอบเท่านั้น
  globalThis.__ui = { homeState, setSnap, goPage, openNotes: id => app.openNotes(id) };
}
boot();

const joinWaiting = () => { try { return !!localStorage.getItem('sabaii-join'); } catch { return false; } };
async function skipToRoom(store) {
  await store.setPref('onboarded', true);
  dispatchEvent(new Event('sabaii:onboarded'));
  import('./features/tour.js').then(m => m.firstTour()).catch(() => {}); // สอนใช้ตอนกลับมาหน้าแรก
}

/** บัญชีที่เคยทำแบบสอบถามแล้ว แต่เครื่องนี้ยังไม่รู้ (เครื่องใหม่ / ออกแล้วเข้าใหม่ = เครื่องถูกล้าง)
    1) ซิงก์ก่อน — prefs (onboarded ชื่อเล่น ธีม) ซิงก์ขึ้นคลาวด์อยู่แล้ว · 2) ยังไม่มี → ดู profiles.onboarded_at บนเซิร์ฟเวอร์
    รอไม่เกิน ~6 วิ · ออฟไลน์/ล้ม = ถามแบบสอบถามตามเดิม · เครื่องเป็นของบัญชีอื่น = ไม่แตะ (afterSignIn จะล้างเครื่องก่อน) */
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
async function restoreOnboarded(cloud, sync, store) {
  const uid = cloud.user()?.id;
  if (!uid || !navigator.onLine) return;
  try { if (await sync.ownerConflict(uid)) return; } catch { return; }
  try { await within(sync.syncNow(), 6000); } catch {}
  // 0.53.71 รูปโปรไฟล์ที่ตั้งเอง (อาจตั้งจากเครื่องอื่น) → จำไว้ให้หน้าฉัน/หน้าแรกโชว์ · ไม่รอ (เน็ตช้าไม่ทำให้เปิดแอปช้าลง)
  const prof = cloud.profile();
  prof.then(p => { if (p && 'avatar_url' in p) cloud.rememberAvatar(p.avatar_url || ''); }, () => {});
  if (store.state.prefs.onboarded) return;
  try {
    const p = await within(prof, 3000);
    if (!p?.onboarded_at) return;
    if (!store.state.prefs.display_name && p.display_name) await store.setPref('display_name', String(p.display_name).slice(0, 40), false);
    await store.setPref('onboarded_at', p.onboarded_at, false);
    await store.setPref('onboarded', true);
  } catch {}
}

/** เมนูล่าง: วางนิ้วแล้วลากซ้ายขวา เม็ดกรมท่าเลื่อนตามนิ้ว ปล่อยตรงไหนไปหน้านั้น (แตะเฉย ๆ ยังใช้ได้เหมือนเดิม)
    ข้ามช่องแล้วสั่นเบา ๆ (Android) · ลากเกิน 12px ถึงนับว่าลาก · เม็ดอยู่ใต้นิ้วเสมอ ไม่ให้แตะพลาด */
function navDrag(nav) {
  const links = [...nav.querySelectorAll('a')];
  let d = null, suppress = false;
  const slot = () => (nav.clientWidth - 12) / links.length;
  const idxAt = x => Math.max(0, Math.min(links.length - 1, Math.round(x / slot())));
  // 0.50.15 จอกว้างโหมดไอแพด = เมนูเป็นแถบแนวตั้ง (app.css) → ลากซ้ายขวาไม่มีความหมาย ใช้แตะอย่างเดียว
  const rail = () => document.documentElement.dataset.size === 'tablet' && matchMedia('(min-width: 700px)').matches;
  nav.addEventListener('pointerdown', e => {
    if (e.button || rail()) return;
    // 0.53.67 (เจ้าของ: "ชอบบั๊คปุ่มล่าง") เดิมเม็ดเริ่มลากจากช่องที่อยู่ตอนนี้ + ขยับ 6px ก็นับว่าลาก
    //   → แตะช่องอื่นแล้วนิ้วไหลนิดเดียว = ปล่อยกลับช่องเดิม (แตะไม่ติด/ไปผิดหน้า) · ตอนนี้เม็ดอยู่ใต้นิ้วเสมอ + ลากต้องเกิน 12px
    const cur = Math.max(0, links.findIndex(a => a.hasAttribute('aria-current')));
    d = { x0: e.clientX, moved: false, at: cur, id: e.pointerId };
  });
  nav.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0;
    if (!d.moved) { if (Math.abs(dx) < 12) return; d.moved = true; nav.classList.add('drag'); nav.setPointerCapture?.(e.pointerId); }
    const left = nav.getBoundingClientRect().left + 6; // ขอบในของแถบ (padding 6px)
    const x = Math.max(0, Math.min(slot() * (links.length - 1), e.clientX - left - slot() / 2));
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
    // กัน click ที่ตามมาหลังปล่อยนิ้ว (บางเครื่องส่ง click ช้ากว่า 1 รอบ → setTimeout 0 กันไม่ทัน)
    suppress = true; clearTimeout(nav._supT); nav._supT = setTimeout(() => { suppress = false; }, 400);
    nav.classList.remove('drag');
    location.hash = links[done.at].getAttribute('href');
    app.updateNav?.();
  };
  nav.addEventListener('pointerup', end); nav.addEventListener('pointercancel', end);
  nav.addEventListener('click', e => { if (suppress) { suppress = false; e.preventDefault(); e.stopPropagation(); } }, true);
}

/** 0.61 ของที่แชร์เข้ามา (sw.js เก็บไว้ใน Cache 'sabaii-share') → { text, file } แล้วลบทิ้ง */
async function takeShared() {
  try {
    const c = await caches.open('sabaii-share'), base = new URL('./', location.href);
    const at = k => new URL('./__share/' + k, base).href, take = async k => { const r = await c.match(at(k)); await c.delete(at(k)); return r; };
    const t = await take('text'), text = t ? (await t.text()).trim() : '', files = [];
    for (let i = 0, r; (r = await take(i ? 'image-' + i : 'image')); i++) { const b = await r.blob(); if (b.size) files.push(new File([b], 'shared.' + (b.type.split('/')[1] || 'jpg'), { type: b.type })); } // 0.93 แชร์มาหลายรูปได้
    return text || files.length ? { text, files } : null;
  } catch { return null; }
}
