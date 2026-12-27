// 0.99.72 เตือนอัตโนมัติ (ฝั่งแอป): โชว์ว่าจะเตือนเมื่อไหร่ + ให้ AI ช่วยดูว่างานไหนต้องเริ่มก่อน
//   คิดเวลา = src/domain/remind-plan.js · ตัวเดียวกับที่เซิร์ฟเวอร์ใช้ส่งจริง → ที่เห็นในแอป = ที่จะเด้ง
//   เซิร์ฟเวอร์ยังไม่พร้อม (ยังไม่รัน migration 0038) = autoReady() เป็น false แอปทำงานแบบเดิมทุกอย่าง
//   เก็บใน prefs (ซิงก์): remind_auto 'on' | 'off' · remind_ai { [id งาน]: { k, min, lead, morning, step } } · ไม่เขียนลงตัวงาน จึงไม่ทับสิ่งที่แก้จากอีกเครื่อง
import { isEn } from '../i18n.js';
import { app, S, today, subj } from './shared.js';
import { toYMD, toHM, daysBetween } from '../domain/dates.js';
import { plan, timesOf, hintKey } from '../domain/remind-plan.js';
import { isOpen } from '../domain/tasks.js';
import { aiReady } from './ai.js';

const READY = 'sabaii-auto-ready', NEXT = 'sabaii-auto-ai';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

export const autoReady = () => get(READY) === '1';
/** ถามเซิร์ฟเวอร์ว่าเตือนอัตโนมัติได้หรือยัง (จำไว้ใช้ตอนออฟไลน์) */
export async function checkAuto() {
  if (!app.cloud?.user()) return;
  try { put(READY, (await app.cloud.rpc('remind_ready')) === true ? '1' : null); } catch (e) { if (e?.status === 404) put(READY, null); }
}
export const autoOn = () => autoReady() && S().prefs.remind_auto !== 'off';
export async function setAuto(on) { await app.store.setPref('remind_auto', on ? 'on' : 'off'); app.sync?.syncNow?.(); }

const local = d => { const x = d ? new Date(d) : null; return x && !Number.isNaN(+x) ? `${toYMD(x)}T${toHM(x)}` : null; };
const ringOf = t => (t.remind_at && !t.remind_auto ? local(t.remind_at) : null);
const forPlan = t => ({ id: t.id, title: t.title, type: t.type || 'homework', due: t.due_date, time: t.due_time, est: t.est_min, created: local(t.created_at), manual: ringOf(t), off: !!t.remind_off });
const nowLocal = now => local(now);

/** แผนของทุกงานตอนนี้ */
export function autoPlan(now = new Date()) {
  const live = S().tasks.filter(t => !t.deleted_at), old = local(+now - 45 * 864e5);
  return plan({
    now: nowLocal(now), ai: S().prefs.remind_ai || {},
    tasks: live.filter(t => isOpen(t) && t.due_date).map(forPlan),
    rings: live.map(t => ({ at: ringOf(t), open: t.status !== 'done' })).filter(r => r.at && r.at > old),
    done: live.filter(t => t.status === 'done').map(t => local(t.completed_at)).filter(d => d && d > old),
  });
}
/** รอบต่อไปของงานนี้ [{ at: Date, days, why, step, moved, ai }] · muted = มีรอบที่เงียบให้เพราะตั้งเองไว้ */
export function autoTimes(t, now = new Date()) {
  if (!t || !autoOn()) return { times: [], muted: false };
  const p = autoPlan(now);
  return { times: timesOf(p, t.id, nowLocal(now)).map(i => ({ ...i, at: new Date(i.at) })), muted: p.muted.some(m => m.id === t.id) };
}
/** รอบต่อไปรวมทุกงาน (หน้าตั้งค่า) */
export function autoNext(n = 3, now = new Date()) {
  const by = new Map(S().tasks.map(t => [t.id, t])), at = nowLocal(now);
  return autoPlan(now).slots.filter(s => s.at > at && s.items.some(i => i.why !== 'late')).slice(0, n)
    .map(s => ({ at: new Date(s.at), moved: s.moved, tasks: s.items.filter(i => i.why !== 'late').map(i => by.get(i.id)).filter(Boolean) }));
}

// ---------- AI ----------
//   ถามเฉพาะงานที่ยังไม่มีคำแนะนำ (หรือชื่อ/วันส่งเปลี่ยน) ทีละชุด · เว้นอย่างน้อย 10 นาที · ล้ม = ใช้กฎตามประเภทไปก่อน แล้วลองใหม่ใน 1 ชม.
//   งานจาก Google Classroom ไม่ส่งให้ AI (Limited Use ของ Google เหมือนใน ai.js)
const MAX = 15, WAIT = 10 * 60e3, FAIL = 60 * 60e3;
const fromGC = t => !!t.gc || t.source === 'classroom' || String(t.subject_id || '').startsWith('s_gc');
const subjectOf = t => (t.subject_id ? subj(t.subject_id)?.name || '' : '');
let timer = 0, running = false;
export function askAI(ms = 15_000, allowed = () => true) {
  clearTimeout(timer);
  timer = setTimeout(() => run(allowed).catch(() => {}), ms);
}
async function run(allowed) {
  if (running || !autoOn() || !allowed() || !aiReady()) return;
  const soon = S().tasks.filter(t => isOpen(t) && t.due_date && !fromGC(t)).map(t => ({ t, d: daysBetween(today(), t.due_date) })).filter(x => x.d >= 1 && x.d <= 30).sort((a, b) => a.d - b.d).map(x => x.t);
  const have = S().prefs.remind_ai || {}, key = t => hintKey(forPlan(t));
  const ask = soon.filter(t => !t.remind_off && have[t.id]?.k !== key(t)).slice(0, MAX);
  if (!ask.length) return;
  const rest = Number(get(NEXT) || 0) - Date.now();
  if (rest > 0) { if (rest <= WAIT) askAI(rest + 1000, allowed); return; }
  running = true;
  put(NEXT, String(Date.now() + WAIT));
  try {
    const keys = new Map(ask.map(t => [t.id, key(t)])), wire = t => ({ id: t.id, title: t.title, type: t.type, subject: subjectOf(t), due: t.due_date, time: t.due_time || '' });
    const r = await app.cloud.fn('ai-task', { mode: 'remind', today: today(), ...(isEn ? { lang: 'en' } : {}),
      tasks: ask.map(t => ({ ...wire(t), details: String(t.description || '').slice(0, 300) })), others: soon.filter(t => !keys.has(t.id)).slice(0, 25).map(wire) });
    if (!r?.plans) throw new Error('no plans');
    const open = new Set(soon.map(t => t.id)), next = {};
    for (const [id, x] of Object.entries(S().prefs.remind_ai || {})) if (open.has(id)) next[id] = x; // งานที่จบแล้ว = ทิ้งคำแนะนำ
    for (const [id, k] of keys) { const p = r.plans[id]; next[id] = p ? { k, min: p.min, lead: p.lead, morning: p.morning, step: p.step } : { k, skip: 1 }; } // AI ข้ามงานนี้ = ไม่ถามซ้ำ
    await app.store.setPref('remind_ai', next);
    app.sync?.syncNow?.();
  } catch (e) { put(NEXT, String(Date.now() + (e?.offline ? 60e3 : FAIL))); }
  finally { running = false; }
}
