// SABAii: แจ้งเตือนรายวิชา (Web Push · 0.16)
//   • pg_cron ทุก 5 นาที → POST พร้อม x-cron-key → push_due() = งานที่ตั้งเตือนไว้ (0.22 · เตือนรายวิชา 19:00 เอาออกแล้ว 0012) + เครื่อง → ส่ง → push_mark_sent()
//   • 0.39 + push_chat_due() = แชทของห้อง (rc:) รวมเป็นอันเดียวต่อห้อง · ไม่มีเนื้อข้อความ
//   • 0.32 + push_room_due() = แจ้งเตือนของห้อง (งาน/นัดใหม่ rn: · มอบงาน ra: · พรุ่งนี้ส่ง/นัด rd:) ส่งรอบเดียวกัน
//   • 0.99.73 + push_auto_due() = เตือนอัตโนมัติ (a:) วันละไม่เกิน 2 ครั้ง รวมทุกงาน · หลบเวลาที่ผู้ใช้ตั้งเอง (plan.js)
//   • ปุ่ม "ส่งแจ้งเตือนทดสอบ" ในแอป → POST { test: true } พร้อม token ผู้ใช้ → ส่งไปทุกเครื่องของคนนั้น
//   กุญแจทั้งหมดอยู่ใน Vault (push_config) · ครั้งแรกสร้างกุญแจ VAPID เอง
//   • 0.53.71 แอป Android แท้: endpoint 'fcm:<token>' → ส่งผ่าน Firebase Cloud Messaging (HTTP v1)
//     กุญแจ: Edge Function secret FIREBASE_SERVICE_ACCOUNT = ไฟล์ JSON ของ service account ทั้งไฟล์ (ไม่ตั้ง = เครื่องแอปแท้ไม่ได้รับ ไม่ลบทิ้ง)
//   • 0.53.x (ตรวจ 11 ธ.ค. 2026): ส่งแต่ละเครื่องมี timeout 10 วิ · ส่งพร้อมกันทีละ 8 แถว · จด "ส่งแล้ว" ทีละชุดระหว่างทาง
//     (เดิม Promise.all ทั้งรอบแล้วจดตอนจบ = เครื่องเดียวค้าง → ทั้งรอบค้าง ไม่มีใครถูกจด → เด้งซ้ำทุก 5 นาที)
//   • ปุ่มทดสอบ: ตรวจ token ผู้ใช้ก่อนแตะ push_config (service role)
// deploy: verify_jwt = false (ฟังก์ชันตรวจสิทธิ์เอง: cron key หรือ token ผู้ใช้)
import webpush from "npm:web-push@3.6.7";
import { autoRows, compose, deliver, pushHostOk, testMessage, withTimeout } from "./compose.js";

const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function rpc(name: string, body: Record<string, unknown> = {}) {
  const r = await fetch(`${SB}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function config() {
  let cfg = await rpc("push_config");
  if (!cfg?.vapid_private) {
    const k = webpush.generateVAPIDKeys();
    await rpc("push_set_vapid", { p_public: k.publicKey, p_private: k.privateKey });
    cfg = await rpc("push_config");
  }
  webpush.setVapidDetails("https://sabaii.app", cfg.vapid_public, cfg.vapid_private);
  return cfg;
}

// ปุ่มทดสอบ: งานของผู้ใช้ + วันนี้ตามเขตเวลาของเครื่องล่าสุด (ล้ม = ส่งข้อความทดสอบธรรมดา)
async function rest(path: string) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  return r.ok ? r.json() : [];
}
const myTasks = (id: string) => rest(`items?user_id=eq.${id}&kind=eq.task&deleted=eq.false&select=id,data`).catch(() => []);
async function today(id: string) {
  const [s] = await rest(`push_subs?user_id=eq.${id}&select=tz&order=updated_at.desc&limit=1`).catch(() => []);
  try { return new Date().toLocaleDateString("en-CA", { timeZone: s?.tz || "Asia/Bangkok" }); }
  catch { return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }); }
}

// ---- 0.53.71 Firebase Cloud Messaging ----
type Msg = { title?: string; body?: string; tag?: string; url?: string };
type SA = { project_id: string; client_email: string; private_key: string };
let fcmSA: SA | null | undefined, fcmAuth: { token: string; exp: number } | null = null;
function serviceAccount(): SA | null {
  if (fcmSA !== undefined) return fcmSA;
  try { const j = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") || ""); fcmSA = j?.project_id && j?.client_email && j?.private_key ? j : null; }
  catch { fcmSA = null; }
  return fcmSA;
}
const b64url = (b: ArrayBuffer | Uint8Array | string) => btoa(typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** token ของ Google (อายุ 1 ชั่วโมง · เก็บไว้ใช้ซ้ำทั้งรอบ) จาก JWT ที่เซ็นด้วยกุญแจของ service account
 *  ส่งพร้อมกันหลายเครื่อง = ขอ token ครั้งเดียว (ใช้คำขอที่กำลังรอร่วมกัน) */
let fcmPending: Promise<string> | null = null;
function fcmAccess(sa: SA) {
  const now = Math.floor(Date.now() / 1000);
  if (fcmAuth && fcmAuth.exp - 300 > now) return Promise.resolve(fcmAuth.token);
  return fcmPending ||= fcmLogin(sa, now).finally(() => { fcmPending = null; });
}
async function fcmLogin(sa: SA, now: number) {
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`google oauth ${r.status}`);
  const j = await r.json();
  fcmAuth = { token: j.access_token, exp: now + (Number(j.expires_in) || 3600) };
  return fcmAuth.token;
}
async function sendFcm(token: string, m: Msg) {
  const sa = serviceAccount();
  if (!sa) return "error fcm-not-configured"; // ยังไม่ตั้งกุญแจ = ไม่ลบเครื่อง (ตั้งแล้วรอบหน้าได้รับ)
  try {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await fcmAccess(sa)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: {
        token,
        notification: { title: m.title || "SABAii", ...(m.body ? { body: m.body } : {}) },
        data: { url: String(m.url || "#/tasks") }, // แตะแล้วเปิดหน้านี้ (src/native.js รับเฉพาะ #/…)
        android: { priority: "HIGH", ttl: "21600s", notification: { tag: m.tag || "sabaii", channel_id: "sabaii", icon: "ic_stat_sabaii", color: "#0A6CF1" } },
      } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) return "sent";
    const e = await r.json().catch(() => ({}));
    const code = e?.error?.details?.find((d: { errorCode?: string }) => d?.errorCode)?.errorCode || e?.error?.status || "";
    if (r.status === 401) fcmAuth = null; // token ของ Google หมดอายุก่อนเวลา → รอบหน้าขอใหม่
    // ลบเฉพาะเมื่อ FCM บอกชัดว่าเครื่องนี้เลิกรับแล้ว (ถอนแอป/ล้างข้อมูล) · ข้อผิดพลาดอื่นอาจมาจากข้อความเรา ไม่ใช่เครื่อง
    return r.status === 404 || code === "UNREGISTERED" ? "gone" : `error fcm ${r.status} ${code}`.trim();
  } catch (e) { return `error fcm ${(e as Error).message}`; }
}

type Sub = { endpoint: string; p256dh: string; auth: string };
const SEND_TIMEOUT = 10_000;
async function send(sub: Sub, msg: unknown) {
  // FCM ใช้ fetch ธรรมดา (ไม่มี timeout ในตัว) → ตัดเวลาเหมือนเครื่องเว็บ ไม่ให้เครื่องเดียวถ่วงทั้งรอบ
  if (sub.endpoint.startsWith("fcm:")) return withTimeout(sendFcm(sub.endpoint.slice(4), msg as Msg), SEND_TIMEOUT + 2_000, "push timeout");
  // 0.53.64 endpoint มาจากผู้ใช้: ไม่ใช่บริการ push จริง = ไม่ยิง + ลบทิ้ง (กันใช้เซิร์ฟเวอร์นี้ยิงเว็บอื่น)
  if (!pushHostOk(sub.endpoint)) return "gone";
  try {
    // timeout ของ web-push (ต่อ socket) + ตัดซ้ำอีกชั้น เผื่อบริการ push ตอบช้าแบบหยดทีละนิด
    await withTimeout(webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(msg),
      { TTL: 6 * 3600, urgency: "normal", timeout: SEND_TIMEOUT }), SEND_TIMEOUT + 2_000, "push timeout");
    return "sent";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    return code === 404 || code === 410 ? "gone" : `error ${code ?? ""} ${(e as Error).message}`.trim();
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* ว่างได้ */ }
  // ตัดคำขอที่ไม่มีสิทธิ์ใด ๆ (ไม่ใช่ test ของผู้ใช้ และไม่มี cron key) ทิ้งก่อนแตะฐานข้อมูล — กันยิงถี่ ๆ ให้เรียก service-role เปล่า ๆ
  if (!body.test && !req.headers.get("x-cron-key")) return json({ error: "forbidden" }, 403);

  // ---- ทดสอบจากแอป: ต้องเป็นผู้ใช้ที่เข้าสู่ระบบ — ตรวจ token ก่อน แล้วค่อยแตะ push_config (service role) ----
  if (body.test) {
    // 0.53.64 เช็ก token ก่อนเปิดกุญแจใน Vault (เดิมเปิดกุญแจก่อน = ใครยิงมาก็ทำให้เซิร์ฟเวอร์ถอดรหัสกุญแจทุกครั้ง)
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token || token === KEY) return json({ error: "ต้องเข้าสู่ระบบ" }, 401);
    const u = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!u?.ok) return json({ error: "ต้องเข้าสู่ระบบ" }, 401);
    const { id } = await u.json();
    if (!id) return json({ error: "ต้องเข้าสู่ระบบ" }, 401);
    await config();
    const subs: Sub[] = (await rpc("push_subs_of", { p_user: id }) || []).slice(0, 10);
    const msg = testMessage(await myTasks(id), await today(id)); // 0.22.9: ส่งหน้าตาจริงของงานที่ด่วนสุด
    const results = await Promise.all(subs.map((s) => send(s, msg)));
    const gone = subs.filter((_, i) => results[i] === "gone").map((s) => s.endpoint);
    if (gone.length) await rpc("push_drop", { p_endpoints: gone });
    return json({ devices: subs.length, sent: results.filter((r) => r === "sent").length, results });
  }

  // ---- รอบเวลา (pg_cron) ----
  const cfg = await config();
  if (!cfg.cron_key || req.headers.get("x-cron-key") !== cfg.cron_key) return json({ error: "forbidden" }, 403);
  type Row = { user_id: string; slot: string; subject: string | null; local_date: string; tasks: unknown[]; subs: Sub[] | null };
  // 0.32 + แจ้งเตือนของห้อง (งาน/นัดใหม่ · มอบงาน · พรุ่งนี้ส่ง) — ล้ม = ยังส่งเตือนรายวิชาได้ตามปกติ
  // 0.39 + แจ้งเตือนแชท (push_chat_due · รวมต่อห้อง กันปั่น) — ล้มแยกกัน ไม่ลากอันอื่น
  const due: Row[] = [...await rpc("push_due"), ...await rpc("push_room_due").catch((e) => { console.error(e); return []; }),
    ...await rpc("push_chat_due").catch((e) => { console.error(e); return []; }),
    ...await rpc("push_classroom_due").catch((e) => { console.error(e); return []; })]; // 0.99.66 งานใหม่จาก Google Classroom
  // 0.99.73 เตือนอัตโนมัติ: คิดเวลาต่อคนด้วย plan.js (ตัวเดียวกับที่แอปโชว์) · รู้ว่ารอบนี้คนนี้มีอันอื่นเด้งอยู่แล้วไหม
  due.push(...autoRows(await rpc("push_auto_due").catch((e) => { console.error(e); return []; }), due) as Row[]);
  // ส่งพร้อมกันทีละ 8 แถว · จด "ส่งแล้ว"/ลบเครื่องที่เลิกรับทีละชุดระหว่างทาง · ใกล้หมดเวลา (~100 วิ) = หยุดเริ่มแถวใหม่ รอบหน้าค่อยส่งต่อ
  const out = await deliver(due, {
    send, compose, concurrency: 8, batch: 25, deadline: Date.now() + 100_000,
    mark: (rows: unknown[]) => rpc("push_mark_sent", { p_rows: rows }),
    drop: (endpoints: string[]) => rpc("push_drop", { p_endpoints: endpoints }),
  });
  return json(out);
});
