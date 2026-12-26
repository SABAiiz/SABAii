// 0.99.46 แอปพังบนเครื่องใคร ทีมต้องรู้: ส่ง error ไปหลังบ้าน (log_client_error · migration 0017/0033) → เห็นที่ /hub/
//   ส่งแค่: ข้อความ error ที่ตัดข้อมูลส่วนตัวแล้ว · ตำแหน่งในโค้ด · ชื่อหน้า (ไม่มี id) · รุ่น · ชนิดเบราว์เซอร์ · ออนไลน์ไหม
//   บั๊กเดียวกันส่งครั้งเดียวต่อการเปิดแอป · รวมไม่เกิน 8 ตัว · ออฟไลน์ = รอส่งตอนเน็ตกลับ · ส่งไม่ได้ = เงียบ
const MAX = 8;
/** ไม่ใช่บั๊กของแอป: ส่วนขยายเบราว์เซอร์ · เน็ตหลุด · ผู้ใช้กดยกเลิก · ข้อความที่ตั้งใจบอกผู้ใช้ (CloudError) */
const NOISE = /^(Script error\.?|ResizeObserver loop|(Failed to fetch|Load failed|NetworkError when attempting to fetch resource)\.?$)|AbortError|The operation was aborted|play\(\) request was interrupted/i;
const EXT = /(chrome|moz|safari(-web)?)-extension:\/\//;

/** ตัดสิ่งที่อาจเป็นข้อมูลของผู้ใช้: อีเมล · ลิงก์ · รหัส · เลขยาว · ข้อความในเครื่องหมายคำพูดที่ไม่ใช่ชื่อในโค้ด */
export function scrub(s) {
  return String(s ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[อีเมล]')
    .replace(/(blob|data):[^\s'")]+/g, '$1')
    .replace(/https?:\/\/[^\s'")]+/g, u => { try { const x = new URL(u); return x.origin === globalThis.location?.origin ? x.pathname : x.host; } catch { return '[ลิงก์]'; } })
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/gi, '[รหัส]')
    .replace(/eyJ[\w-]+\.[\w-]+(\.[\w-]+)?/g, '[รหัส]')
    .replace(/(["“])([^"”]*)(["”]|$)/g, (m, a, t, b) => (/^[\w$ .:/()-]{0,60}$/.test(t) ? m : `${a}…${b}`))
    .replace(/'([^']*)'/g, (m, t) => (/^[\w$ .:/()[\]-]{0,60}$/.test(t) ? m : "'…'"))
    .replace(/\d{7,}/g, '[เลข]');
}

/** error → แถวที่จะส่ง · null = ไม่ต้องส่ง */
export function errorRow(e, { version = '', route = '', ua = '', online = true } = {}) {
  if (!e || e.name === 'AbortError' || e.name === 'CloudError' || 'offline' in Object(e)) return null;
  const raw = e instanceof Error || e?.message ? `${e.name && e.name !== 'Error' && !String(e.message).startsWith(e.name) ? e.name + ': ' : ''}${e.message}` : typeof e === 'string' ? e : '';
  if (!raw.replace(/^\w*Error: $/, '').trim() || NOISE.test(raw.replace(/^\w*Error: /, '')) || EXT.test(String(e.stack || ''))) return null;
  // ตำแหน่งในโค้ด: เอาเฉพาะบรรทัดที่เป็นไฟล์ ไม่เอาบรรทัดข้อความ (อาจมีข้อมูลซ้ำแบบยังไม่ตัด)
  const stack = String(e.stack || '').split('\n').filter(l => /:\d+(:\d+)?\)?\s*$/.test(l)).slice(0, 10)
    .map(l => l.trim().replace(/https?:\/\/[^/\s)]+\/(app\/)?/g, '').replace(/\?[^:\s)]*/g, '')).join('\n');
  return { v: version, route, msg: scrub(raw).slice(0, 300), stack: scrub(stack).slice(0, 1000), ua: String(ua).slice(0, 200), online };
}

export function createErrorLog({ send, info, target = globalThis, max = MAX } = {}) {
  const seen = new Set(), queue = [];
  const flush = () => { while (queue.length && target.navigator?.onLine !== false) Promise.resolve(send(queue.shift())).catch(() => {}); };
  const report = e => {
    try {
      const row = errorRow(e, info()); if (!row) return false;
      const key = row.msg.replace(/\d+/g, '#') + '|' + row.stack.split('\n')[0];
      if (seen.has(key) || seen.size >= max) return false;
      seen.add(key); queue.push(row); flush(); return true;
    } catch { return false; } // ตัวจับบั๊กห้ามพังเอง
  };
  target.addEventListener?.('error', e => report(e.error || (e.filename ? { message: e.message, stack: `at ${e.filename}:${e.lineno}:${e.colno}` } : null)));
  target.addEventListener?.('unhandledrejection', e => report(e.reason));
  target.addEventListener?.('online', flush);
  return { report };
}
