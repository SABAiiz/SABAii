// เทสต์ที่ไม่ได้ทดสอบเรื่องบัญชี: ให้เบราว์เซอร์ "เข้าสู่ระบบอยู่แล้ว" (แอปต้องเข้าสู่ระบบก่อนใช้ตั้งแต่ 0.13)
// + Supabase ปลอมที่ตอบว่าบัญชีว่าง/รับข้อมูลไว้ ไม่ต่อเน็ตจริง · เทสต์เรื่องบัญชีจริงอยู่ที่ account.e2e.cjs
const SESSION = { access_token: 'TEST', refresh_token: 'TEST', expires_at: 4102444800000, user: { id: 'test-user', email: 'test@sabaii.test', name: 'ทดสอบ', avatar: '' } };

async function signedIn(ctx) {
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('sabaii-auth')) localStorage.setItem('sabaii-auth', s); } catch {} }, JSON.stringify(SESSION));
  const pages = new Map();
  let revision = 0;
  await ctx.route('https://*.supabase.co/**', route => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    let body = p === '/rest/v1/items' ? [] : p === '/rest/v1/rpc/sync_push' ? 0 : {};
    if (p === '/rest/v1/rpc/sync_page_read') {
      const data = req.postDataJSON();
      const page = pages.get(data.p_id);
      body = page ? { ...page, acknowledged: page.mutation === data.p_mutation } : null;
    }
    if (p === '/rest/v1/rpc/sync_page_write') {
      const data = req.postDataJSON();
      const previous = pages.get(data.p_id);
      if ((previous?.seq ?? null) !== data.p_expected) body = null;
      else {
        body = String(++revision);
        pages.set(data.p_id, {
          seq: body, mutation: data.p_mutation, deleted: data.p_body === null, body: data.p_body,
          data: { ...data.p_data, body_revision: body, has_body: data.p_body !== null },
        });
      }
    }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  });
  return ctx;
}

/** 0.99.77 ทัวร์สอนใช้เปิดเองครั้งแรก → เทสต์ที่ไม่ได้ทดสอบทัวร์กด "ข้าม" ให้ทันที (ตัวทัวร์ทดสอบใน tour.e2e.cjs · หน้าไหนอยากดูทัวร์ ตั้ง window.__keepTour = true) */
const skipTour = ctx => ctx.addInitScript(() => {
  new MutationObserver(() => { if (!window.__keepTour) document.getElementById('tour-skip')?.click(); }).observe(document, { childList: true, subtree: true });
});
function noTour(browser) {
  const make = browser.newContext.bind(browser);
  browser.newContext = async opts => { const ctx = await make(opts); await skipTour(ctx); return ctx; };
  return browser;
}

/** ทุก context ที่ browser นี้สร้างจะเข้าสู่ระบบอยู่แล้ว · tour: true = ปล่อยให้ทัวร์เปิด */
function autoSignIn(browser, { tour = false } = {}) {
  if (!tour) noTour(browser);
  const make = browser.newContext.bind(browser);
  browser.newContext = async opts => signedIn(await make(opts));
  return browser;
}

module.exports = { noTour, signedIn, autoSignIn, SESSION };
