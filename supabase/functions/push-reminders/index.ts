// SABAii: แจ้งเตือนรายวิชา (Web Push · 0.16)
//   • pg_cron ทุก 5 นาที → POST พร้อม x-cron-key → push_due() = งานที่ตั้งเตือนไว้ (0.22 · เตือนรายวิชา 19:00 เอาออกแล้ว 0012) + เครื่อง → ส่ง → push_mark_sent()
//   • 0.39 + push_chat_due() = แชทของห้อง (rc:) รวมเป็นอันเดียวต่อห้อง · ไม่มีเนื้อข้อความ
//   • 0.32 + push_room_due() = แจ้งเตือนของห้อง (งาน/นัดใหม่ rn: · มอบงาน ra: · พรุ่งนี้ส่ง/นัด rd:) ส่งรอบเดียวกัน
//   • ปุ่ม "ส่งแจ้งเตือนทดสอบ" ในแอป → POST { test: true } พร้อม token ผู้ใช้ → ส่งไปทุกเครื่องของคนนั้น
//   กุญแจทั้งหมดอยู่ใน Vault (push_config) · ครั้งแรกสร้างกุญแจ VAPID เอง
// deploy: verify_jwt = false (ฟังก์ชันตรวจสิทธิ์เอง: cron key หรือ token ผู้ใช้)
import webpush from "npm:web-push@3.6.7";
import { compose, pushHostOk, testMessage } from "./compose.js";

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

type Sub = { endpoint: string; p256dh: string; auth: string };
async function send(sub: Sub, msg: unknown) {
  // 0.53.64 endpoint มาจากผู้ใช้: ไม่ใช่บริการ push จริง = ไม่ยิง + ลบทิ้ง (กันใช้เซิร์ฟเวอร์นี้ยิงเว็บอื่น)
  if (!pushHostOk(sub.endpoint)) return "gone";
  try {
    // timeout: เครื่องเดียวค้าง ต้องไม่ลากรอบของทุกคนจนหมดเวลา (เดิม: ค้าง = ไม่มีใครถูกจดว่าส่งแล้ว = เด้งซ้ำทุก 5 นาที)
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal", timeout: 10_000 });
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

  // ---- ทดสอบจากแอป: ต้องเป็นผู้ใช้ที่เข้าสู่ระบบ ----
  if (body.test) {
    // 0.53.64 เช็ก token ก่อนเปิดกุญแจใน Vault (เดิมเปิดกุญแจก่อน = ใครยิงมาก็ทำให้เซิร์ฟเวอร์ถอดรหัสกุญแจทุกครั้ง)
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "ต้องเข้าสู่ระบบ" }, 401);
    const u = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
    if (!u.ok) return json({ error: "ต้องเข้าสู่ระบบ" }, 401);
    const { id } = await u.json();
    await config();
    const subs: Sub[] = await rpc("push_subs_of", { p_user: id });
    const msg = testMessage(await myTasks(id), await today(id)); // 0.22.9: ส่งหน้าตาจริงของงานที่ด่วนสุด
    const results = await Promise.all(subs.map((s) => send(s, msg)));
    const gone = subs.filter((_, i) => results[i] === "gone").map((s) => s.endpoint);
    if (gone.length) await rpc("push_drop", { p_endpoints: gone });
    return json({ devices: subs.length, sent: results.filter((r) => r === "sent").length, results });
  }

  // ---- รอบเวลา (pg_cron) ----
  const cfg = await config();
  if (req.headers.get("x-cron-key") !== cfg.cron_key) return json({ error: "forbidden" }, 403);
  type Row = { user_id: string; slot: string; subject: string | null; local_date: string; tasks: unknown[]; subs: Sub[] | null };
  // 0.32 + แจ้งเตือนของห้อง (งาน/นัดใหม่ · มอบงาน · พรุ่งนี้ส่ง) — ล้ม = ยังส่งเตือนรายวิชาได้ตามปกติ
  // 0.39 + แจ้งเตือนแชท (push_chat_due · รวมต่อห้อง กันปั่น) — ล้มแยกกัน ไม่ลากอันอื่น
  const due: Row[] = [...await rpc("push_due"), ...await rpc("push_room_due").catch((e) => { console.error(e); return []; }),
    ...await rpc("push_chat_due").catch((e) => { console.error(e); return []; })];
  const marked: { user_id: string; slot: string; local_date: string }[] = [], gone = new Set<string>(), errors: string[] = [];
  let sent = 0;
  await Promise.all(due.map(async (d) => {
    const mark = () => marked.push({ user_id: d.user_id, slot: d.slot, local_date: d.local_date });
    const msg = compose(d as never);
    if (!msg) return mark(); // ไม่มีงานของวิชานี้ = ไม่รบกวน แต่นับว่าวันนี้เช็กแล้ว
    const subs = d.subs || [];
    const res = await Promise.all(subs.map((s) => send(s, msg)));
    res.forEach((r, i) => { if (r === "gone") gone.add(subs[i].endpoint); else if (r !== "sent") errors.push(r); });
    const ok = res.filter((r) => r === "sent").length;
    sent += ok;
    // ส่งถึงสักเครื่อง หรือไม่เหลือเครื่องที่ใช้ได้ = จด · ล้มชั่วคราวทุกเครื่อง = ไม่จด รอบหน้าลองใหม่ (ภายใน 3 ชั่วโมง)
    if (ok || res.every((r) => r === "gone")) mark();
  }));
  // จดว่าส่งแล้ว กับลบเครื่องที่เลิกรับ แยกกัน — อันหนึ่งล้มต้องไม่ทำให้อีกอันไม่ได้ทำ (เดิม: จดล้ม = ทุกคนได้เตือนซ้ำทุก 5 นาที)
  const after = await Promise.allSettled([
    marked.length ? rpc("push_mark_sent", { p_rows: marked }) : null,
    gone.size ? rpc("push_drop", { p_endpoints: [...gone] }) : null,
  ]);
  after.forEach((r) => { if (r.status === "rejected") errors.push(String(r.reason)); });
  return json({ checked: due.length, sent, gone: gone.size, errors });
});
