// SABAii 0.99.66 Google Classroom → งานเข้าแอปเอง
//   • แอปส่ง { action: 'start' | 'finish' | 'sync' | 'off' } พร้อม token ผู้ใช้ · pg_cron ทุก 5 นาทีส่ง x-cron-key → ดึงให้คนที่ถึงรอบ (คนละ 30 นาที)
//   • อ่านอย่างเดียว: รายชื่อห้องเรียน + งานและสถานะการส่งของตัวเอง · ไม่ขอสิทธิ์แก้หรือส่งงานแทน
//   • ข้อมูลจาก Classroom ไม่ถูกส่งให้ AI หรือใครต่อ (นโยบาย Limited Use ของ Google)
//   • refresh token เข้ารหัส AES-GCM ก่อนเก็บ (กุญแจทำจาก client secret ที่อยู่ใน secrets ของฟังก์ชัน ไม่อยู่ในฐานข้อมูล)
//   secrets: CLASSROOM_CLIENT_ID · CLASSROOM_CLIENT_SECRET (วิธีตั้ง: docs/CLASSROOM.md)
// deploy: verify_jwt = false (ตรวจสิทธิ์เอง: cron key หรือ token ผู้ใช้)
import { needSubs, plan } from "./map.js";

const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const ID = Deno.env.get("CLASSROOM_CLIENT_ID") || "";
const SECRET = Deno.env.get("CLASSROOM_CLIENT_SECRET") || "";
const NEED = ["https://www.googleapis.com/auth/classroom.courses.readonly", "https://www.googleapis.com/auth/classroom.coursework.me.readonly"];
// Google ตอบสิทธิ์ดูงานกลับมาเป็นชื่อพี่น้อง student-submissions.me.readonly ได้ (สิทธิ์เดียวกัน) → รับทั้งสองชื่อ
const GRANTED = [/\/classroom\.courses\.readonly$/, /\/classroom\.(coursework|student-submissions)\.me\.readonly$/];
const BACK = /^https:\/\/(www\.)?sabaii\.app\/app\/$/;
const API = "https://classroom.googleapis.com/v1/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** kind: revoked = ต้องเชื่อมใหม่ · blocked = โรงเรียน/Google ไม่ให้เข้า · retry = ลองใหม่รอบหน้า */
class Fail extends Error { constructor(public kind: "revoked" | "blocked" | "retry", msg: string) { super(msg); } }

async function rpc(name: string, body: Record<string, unknown> = {}) {
  const r = await fetch(`${SB}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function who(auth: string | null) {
  if (!auth?.startsWith("Bearer ")) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
  const u = r.ok ? await r.json() : null;
  return typeof u?.id === "string" ? u.id as string : null;
}

// ---- เก็บกุญแจของผู้ใช้แบบเข้ารหัส (ผูกกับ user id: ย้ายไปแปะบัญชีอื่นแล้วถอดไม่ได้) ----
const enc = new TextEncoder();
let aes: Promise<CryptoKey> | null = null;
const cryptoKey = () => aes ||= (async () => {
  const k = await crypto.subtle.importKey("raw", enc.encode(SECRET), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("sabaii-classroom"), info: enc.encode("refresh-token") }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
})();
async function seal(user: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(user) }, await cryptoKey(), enc.encode(text)));
  return btoa(String.fromCharCode(...iv, ...c));
}
async function unseal(user: string, sealed: string) {
  try {
    const b = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: enc.encode(user) }, await cryptoKey(), b.slice(12)));
  } catch { throw new Fail("revoked", "cannot open token"); } // เปลี่ยน client secret แล้ว = เชื่อมใหม่
}

// ---- Google ----
async function tokenCall(body: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: ID, client_secret: SECRET, ...body }), signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const j = await r?.json().catch(() => null);
  if (r?.ok && j?.access_token) return j as { access_token: string; refresh_token?: string; scope?: string; id_token?: string };
  if (j?.error === "invalid_grant") throw new Fail("revoked", "invalid_grant");
  if (j?.error === "admin_policy_enforced" || j?.error === "access_denied") throw new Fail("blocked", j.error);
  throw new Fail("retry", `token ${r?.status} ${j?.error || ""}`);
}
async function get(token: string, path: string, q: Record<string, string>) {
  const r = await fetch(`${API}${path}?${new URLSearchParams(q)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (r?.ok) return await r.json();
  const e = await r?.json().catch(() => null);
  const why = `${path.replace(/\d+/g, "#")} ${r?.status} ${e?.error?.status || ""}`;
  if (r?.status === 403) throw new Fail("blocked", why);
  throw new Fail("retry", why);
}
async function pages(token: string, path: string, q: Record<string, string>, field: string, max: number) {
  const list: Record<string, unknown>[] = [];
  let pageToken = "";
  for (let i = 0; i < max; i++) {
    const j = await get(token, path, { pageSize: "100", ...q, ...(pageToken ? { pageToken } : {}) });
    list.push(...(j[field] || []));
    pageToken = j.nextPageToken || "";
    if (!pageToken) return { list, all: true };
  }
  return { list, all: false };
}
/** ทำพร้อมกันทีละ n */
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>) {
  const out: R[] = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

/** ดึงงานของคนเดียว → เขียนลงบัญชี · คืนจำนวนงานใหม่ */
async function pull(user: string, access: string) {
  const state = await rpc("classroom_state", { p_user: user }) as { rows: { kind: string; id: string; data: unknown; deleted: boolean; seq: number }[]; push: boolean; skip: string[] };
  const now = Date.now();
  const { list: every } = await pages(access, "courses", { studentId: "me", courseStates: "ACTIVE" }, "courses", 3);
  await rpc("classroom_courses", { p_user: user, p_courses: every.map((c) => ({ id: c.id, name: String(c.name || "").slice(0, 80) })) });
  const courses = every.filter((c) => !(state.skip || []).includes(String(c.id))); // ห้องที่นักเรียนปิดไว้ ไม่แตะเลย
  let skipped = 0;
  const rooms = (await pool(courses as { id: string; name: string }[], 5, async (course) => {
    try {
      const works = (await pages(access, `courses/${course.id}/courseWork`, { orderBy: "updateTime desc" }, "courseWork", 1)).list as { id: string }[];
      if (!needSubs(course, works, state.rows, now)) return null;
      const s = await pages(access, `courses/${course.id}/courseWork/-/studentSubmissions`, { userId: "me" }, "studentSubmissions", 10);
      return { course, works, subs: s.all ? new Map(s.list.map((x) => [x.courseWorkId as string, x])) : null };
    } catch (e) {
      if (e instanceof Fail && e.kind !== "revoked") { skipped++; console.error("classroom course", e.message); return null; } // ห้องเดียวเข้าไม่ได้ ไม่ลากห้องอื่น
      throw e;
    }
  })).filter((r) => r !== null);
  if (skipped && skipped === courses.length) throw new Fail("retry", "every course failed");
  const ops = plan({ rooms, rows: state.rows, now, remind: state.push });
  const done = new Set(ops.length ? await rpc("classroom_apply", { p_user: user, p_ops: ops }) as string[] : []);
  return ops.filter((o: { kind: string; seq: number | null; id: string }) => o.kind === "task" && o.seq == null && done.has(o.id)).length;
}
async function sync(user: string, sealed: string) {
  try {
    const added = await pull(user, (await tokenCall({ grant_type: "refresh_token", refresh_token: await unseal(user, sealed) })).access_token);
    await rpc("classroom_mark", { p_user: user, p_state: "ok" });
    return { ok: true, added };
  } catch (e) {
    const kind = e instanceof Fail ? e.kind : "retry";
    console.error("classroom sync", e instanceof Error ? e.message : e); // ไม่มีชื่อคนหรือชื่องานใน log
    await rpc("classroom_mark", { p_user: user, p_state: kind }).catch(() => {});
    return { ok: false, state: kind, added: 0 };
  }
}
const revoke = (token: string) => fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }), signal: AbortSignal.timeout(8_000) }).catch(() => null);
const emailOf = (idToken?: string) => { try { return String(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(idToken!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))).email || "").slice(0, 200); } catch { return ""; } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ message: "method" }, 405);

  // ---- รอบเวลา (pg_cron) ----
  const cron = req.headers.get("x-cron-key");
  if (cron) {
    if (!ID || !SECRET) return json({ off: true });
    if (cron.length > 200 || await rpc("classroom_cron_ok", { p_key: cron }) !== true) return json({ message: "forbidden" }, 403);
    const stop = Date.now() + 90_000; let users = 0, added = 0, failed = 0;
    while (Date.now() < stop) {
      const due = await rpc("classroom_due", { p_limit: 20 }) as { user_id: string; token: string }[];
      if (!due.length) break;
      for (const r of await pool(due, 5, (d) => sync(d.user_id, d.token))) { users++; added += r.added; if (!r.ok) failed++; }
    }
    return json({ users, added, failed });
  }

  // ---- จากแอป ----
  const user = await who(req.headers.get("authorization"));
  if (!user) return json({ message: "เข้าสู่ระบบก่อนนะ" }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ message: "อ่านคำขอไม่ได้" }, 400); }

  if (body.action === "off") {
    const sealed = await rpc("classroom_drop", { p_user: user }) as string | null;
    if (sealed && SECRET) { const t = await unseal(user, sealed).catch(() => ""); if (t) await revoke(t); }
    return json({ ok: true });
  }
  if (!ID || !SECRET) return json({ message: "ยังเปิดใช้ Classroom ไม่ได้ รออัปเดตอีกนิดนะ" }, 503);
  if (body.action === "sync") {
    const sealed = await rpc("classroom_take", { p_user: user }) as string | null; // เพิ่งดึงไปไม่ถึงนาที / ไม่ได้เชื่อม = null
    return json(sealed ? await sync(user, sealed) : { ok: true, added: 0, fresh: true });
  }
  const back = String(body.back || "");
  if (!BACK.test(back)) return json({ message: "เชื่อม Classroom ได้ที่ sabaii.app เท่านั้น" }, 400);
  if (body.action === "start") {
    const { state, challenge } = body as Record<string, string>;
    if (!/^gc\.[\w-]{32,80}$/.test(state) || !/^[\w-]{43}$/.test(challenge)) return json({ message: "อ่านคำขอไม่ได้" }, 400);
    return json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
      client_id: ID, redirect_uri: back, response_type: "code", scope: ["openid", "email", ...NEED].join(" "),
      access_type: "offline", prompt: "consent select_account", state, code_challenge: challenge, code_challenge_method: "S256",
    }) });
  }
  if (body.action === "finish") {
    const { code, verifier } = body as Record<string, string>;
    if (typeof code !== "string" || code.length > 1000 || !/^[\w-]{43,128}$/.test(verifier)) return json({ message: "อ่านคำขอไม่ได้" }, 400);
    let t;
    try { t = await tokenCall({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: back }); }
    catch (e) { console.error("classroom link", (e as Error).message); return json({ message: "เชื่อมไม่สำเร็จ ลองอีกครั้ง" }, 400); }
    const granted = (t.scope || "").split(" ");
    if (!t.refresh_token || GRANTED.some((g) => !granted.some((s) => g.test(s)))) { console.error("classroom scopes", !!t.refresh_token, granted.map((s) => s.split("/").pop()).join(" ")); await revoke(t.access_token); return json({ message: "ต้องติ๊กอนุญาตทุกช่องในหน้าของ Google ถึงจะดึงงานได้ ลองอีกครั้ง" }, 400); }
    await rpc("classroom_save", { p_user: user, p_token: await seal(user, t.refresh_token), p_email: emailOf(t.id_token) });
    try {
      const added = await pull(user, t.access_token);
      await rpc("classroom_mark", { p_user: user, p_state: "ok" });
      return json({ ok: true, added });
    } catch (e) {
      const kind = e instanceof Fail ? e.kind : "retry";
      console.error("classroom first sync", (e as Error).message);
      await rpc("classroom_mark", { p_user: user, p_state: kind }).catch(() => {});
      return json({ ok: false, state: kind, added: 0 });
    }
  }
  return json({ message: "อ่านคำขอไม่ได้" }, 400);
});
