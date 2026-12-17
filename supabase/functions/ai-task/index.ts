// SABAii 0.61 ผู้ช่วย AI จัดงาน — ข้อความที่พิมพ์ / วางจาก LINE / แชร์จากแอปโน้ต / รูปใบงาน → งานที่อ่านแล้วเข้าใจ
//   ได้กลับมา: ชื่องานสั้น ชัด · วิชา (เลือกจากวิชาของนักเรียนเอง) · ประเภท · วันส่ง/เวลา · สรุปรายละเอียด · ขั้นแรกที่ลงมือได้
//   • ต้องเข้าระบบ (ตรวจ token ผู้ใช้กับ Supabase Auth) · ใช้ได้วันละ LIMIT ครั้งต่อคน (ai_take ใน migration 0030)
//   • ไม่เก็บข้อความหรือรูปไว้ที่ไหน · ส่งไป Claude API (Anthropic) เพื่ออ่านแล้วตอบกลับทันที
//   • กุญแจ ANTHROPIC_API_KEY อยู่ใน secrets ของ Supabase (ไม่อยู่ในแอป/repo)
// deploy: verify_jwt = false (ตรวจ token เองข้างใน เพื่อตอบ CORS preflight ได้)
import Anthropic from "npm:@anthropic-ai/sdk@^1.22.0";

const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const MODEL = Deno.env.get("SABAII_AI_MODEL") || "claude-opus-5-5";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MAX_TEXT = 4000, MAX_IMAGE_B64 = 2_000_000, MAX_SUBJECTS = 40;
const TYPES = ["homework", "exam", "project", "activity", "reminder"] as const;

async function who(auth: string | null) {
  if (!auth?.startsWith("Bearer ")) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json();
  return typeof u?.id === "string" ? u.id as string : null;
}
/** นับครั้งต่อวัน (service role เท่านั้น) · คืน true = ยังใช้ได้ */
async function take(user: string) {
  const r = await fetch(`${SB}/rest/v1/rpc/ai_take`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user: user }),
  });
  if (!r.ok) throw new Error(`ai_take ${r.status}`);
  return (await r.json()) === true;
}

const SYSTEM = `You are SABAii's homework assistant for Thai secondary-school students (many have ADHD).
You receive what a student typed, pasted from a LINE class group, shared from a notes app, or a photo of a worksheet / whiteboard.
Turn it into clear homework tasks the student will understand at a glance a week later.

Rules
- One task per real piece of work. A LINE message listing 3 subjects = 3 tasks. Greetings, "ครูฝากบอก", stickers, links-only lines and chit-chat are not tasks.
- If the input is one short title (e.g. "ใบงาน7"), return exactly one task and improve it; never split it.
- title: Thai, short (max 40 characters), says WHAT to do, keeps numbers/pages/chapters exactly ("ใบงานที่ 7", "แบบฝึก 2.1 ข้อ 1–10"). No subject name, no date, no emoji in the title.
- subject: choose from the student's subject list when the work clearly belongs to one (Thai abbreviations: คณิต/เลข = คณิตศาสตร์, วิทย์, ไทย, อังกฤษ/Eng, สังคม, ประวัติ, สุขะ/พละ, ศิลปะ/ดนตรี, การงาน, คอม/วิทยาการคำนวณ, ฟิสิกส์, เคมี, ชีวะ…). If the list has no match but the subject is obvious, give its usual Thai name. If unsure, "".
- type: homework, exam (สอบ/quiz/สอบย่อย/เก็บคะแนนสอบ), project (งานกลุ่ม/โครงงาน/รายงานกลุ่ม), activity (กิจกรรม/ทัศนศึกษา/แต่งกาย), reminder (เอาของมา/จ่ายเงิน/เซ็นใบ).
- due_date: YYYY-MM-DD, worked out from today's date and weekday given below. "ส่งพรุ่งนี้" = tomorrow, "ส่งพุธ" = the next Wednesday after today (today itself only if it says วันนี้), "สัปดาห์หน้า"+weekday = that weekday next week, Thai dates like "20 ธ.ค." = that date in the coming 12 months. "คาบหน้า", "ครั้งหน้า", "เร็วๆนี้" or no date = "". Never guess.
- due_time: HH:MM 24h only if a time is written ("ก่อน 4 โมง" = 16:00, "ก่อนเที่ยง" = 12:00). Else "".
- details: what the teacher actually asked, rewritten as up to 6 short Thai lines, each starting with "• ": pages/items, format (ลายมือ, A4, ส่งใน Classroom, pdf, กี่คน), how/where to hand in, what to bring, scoring. Only facts from the input or photo; never invent requirements. Fix obvious typos. Empty string if the input has nothing beyond the title.
- steps: 2 to 4 tiny first steps (Thai, under 40 characters each) that help a student who struggles to start, e.g. "เปิดหนังสือหน้า 42", "ทำข้อ 1–3 ก่อน". Practical, matched to the task. For reminder/activity give [] or one step.
- Write natural Thai the way a helpful older classmate would; no English unless the input is English.
- note: "" normally. Use one short Thai sentence only if something important is unclear (e.g. two different due dates were mentioned).`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["tasks", "note"],
  properties: {
    note: { type: "string" },
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "subject", "type", "due_date", "due_time", "details", "steps"],
        properties: {
          title: { type: "string" },
          subject: { type: "string" },
          type: { type: "string", enum: [...TYPES] },
          due_date: { type: "string" },
          due_time: { type: "string" },
          details: { type: "string" },
          steps: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

type Task = { title: string; subject: string; type: string; due_date: string; due_time: string; details: string; steps: string[] };
const clip = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const YMD = /^\d{4}-\d{2}-\d{2}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/;
function clean(t: Task): Task | null {
  const title = clip(t.title, 80);
  if (!title) return null;
  return {
    title,
    subject: clip(t.subject, 40),
    type: (TYPES as readonly string[]).includes(t.type) ? t.type : "homework",
    due_date: YMD.test(t.due_date) ? t.due_date : "",
    due_time: HM.test(t.due_time) ? t.due_time : "",
    details: clip(t.details, 1200),
    steps: (Array.isArray(t.steps) ? t.steps : []).map(s => clip(s, 60)).filter(Boolean).slice(0, 4),
  };
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ message: "method" }, 405);
  const user = await who(req.headers.get("authorization"));
  if (!user) return json({ message: "เข้าสู่ระบบก่อนนะ" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ message: "อ่านคำขอไม่ได้" }, 400); }
  const text = clip(body.text, MAX_TEXT);
  const image = typeof body.image === "string" && /^[A-Za-z0-9+/=]+$/.test(body.image) && body.image.length <= MAX_IMAGE_B64 ? body.image : "";
  if (!text && !image) return json({ message: "ไม่มีข้อความหรือรูป" }, 400);
  const today = YMD.test(String(body.today)) ? String(body.today) : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  const subjects = (Array.isArray(body.subjects) ? body.subjects : []).map(s => clip(s, 40)).filter(Boolean).slice(0, MAX_SUBJECTS);

  try { if (!await take(user)) return json({ message: "วันนี้ใช้ AI ครบแล้ว พรุ่งนี้ใช้ได้อีกนะ", limit: true }, 403); }
  catch { return json({ message: "AI ยังไม่พร้อม ลองใหม่อีกครั้ง" }, 503); }

  const dow = new Date(today + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const context = `Today is ${dow} ${today} (Asia/Bangkok).\nStudent's subjects: ${subjects.length ? subjects.join(", ") : "(none set)"}`;
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (image) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } });
  content.push({ type: "text", text: `${context}\n\n<student_input>\n${text || "(photo only)"}\n</student_input>` });

  const client = new Anthropic(); // ANTHROPIC_API_KEY จาก secrets
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal") return json({ message: "AI อ่านข้อความนี้ไม่ได้" }, 422);
    const out = res.content.find(b => b.type === "text");
    const data = out && "text" in out ? JSON.parse(out.text) : null;
    const tasks = (Array.isArray(data?.tasks) ? data.tasks : []).map(clean).filter(Boolean).slice(0, 20);
    return json({ tasks, note: clip(data?.note, 200) });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ message: "AI คนใช้เยอะ ลองอีกครั้งในอีกสักครู่" }, 503);
    if (e instanceof Anthropic.APIError) { console.error("anthropic", e.status, e.message); return json({ message: "AI ตอบไม่ได้ตอนนี้" }, 502); }
    console.error(e);
    return json({ message: "AI ตอบไม่ได้ตอนนี้" }, 502);
  }
});
