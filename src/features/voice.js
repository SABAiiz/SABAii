// ฟังเสียง → ข้อความ (ไม่บันทึกไฟล์เสียงเอง) · 2 ทาง:
//   1) บนลิงก์ทดลอง claude.ai: ความสามารถ "dictation" ของหน้า (Claude ถอดเสียงให้ · ขออนุญาตผู้ใช้ครั้งแรก)
//      ใช้ได้บน Chrome/Edge และแอป Claude บนคอม · Safari และแอปมือถือได้ null
//   2) ที่อื่น: Web Speech API ของเบราว์เซอร์ (บน Chrome ส่งเสียงไปถอดที่เซิร์ฟเวอร์ของผู้ผลิตเบราว์เซอร์ จึงต้องใช้เน็ต)
//   3) 0.99.102 ฟังเอง (micrec.js): iPhone/iPad ใช้ทางนี้ก่อน · เครื่องอื่นใช้เมื่อเบราว์เซอร์ถอดไม่ได้หรือเงียบไปเฉย ๆ · ใช้ไม่ได้ = กลับไปทาง 2
// ทุกทางต้องเริ่มจากการแตะของผู้ใช้โดยตรง (ห้าม await ก่อน start)
import { tr, isEn } from '../i18n.js';
import { joinHeard } from '../domain/speech.js';
import { viaRec, recReady, isIOS } from './micrec.js';

const SR = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
let dict = null; // namespace ของ dictation เมื่อหน้าอยู่ใน claude.ai และใช้ได้
try { globalThis.claude?.use?.('dictation')?.then(d => { dict = d || null; }, () => {}); } catch {}

export const speechSupported = () => !!speechEngine();
/** ทางที่จะใช้: 'dictation' · 'rec' · 'web' · null */
export const speechEngine = () => (dict ? 'dictation' : recReady() && (isIOS() || !SR()) ? 'rec' : SR() ? 'web' : null);

// ฟังต่อไม่ได้แน่ ๆ (ไม่ต้องลองใหม่เอง)
const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'start-failed', 'language-not-supported', 'unsupported',
  'not_granted', 'unavailable', 'dismissed', 'no_gesture', 'rate_limited', 'upstream_error', 'invalid_argument']);
/** เบราว์เซอร์นี้ถอดเสียงไม่ได้เลย (ลองใหม่ก็ไม่ได้) → ใช้ปุ่มไมค์บนแป้นพิมพ์แทน */
export const cantListen = err => ['unsupported', 'service-not-allowed', 'language-not-supported', 'unavailable'].includes(err);
const WHY = {
  'not-allowed': tr`ยังไม่ได้อนุญาตไมโครโฟน เปิดสิทธิ์ไมค์แล้วลองใหม่`, not_granted: tr`ยังไม่ได้อนุญาตไมโครโฟน เปิดสิทธิ์ไมค์แล้วลองใหม่`, dismissed: tr`ยังไม่ได้อนุญาตไมโครโฟน`,
  network: tr`ต่อเน็ตไม่ได้ การถอดเสียงต้องใช้เน็ต`, 'no-speech': tr`ไม่ได้ยินเสียง`, aborted: tr`ไมค์ถูกแอปอื่นใช้อยู่`, rate_limited: tr`ตอนนี้ฟังไม่ได้ ลองใหม่อีกสักครู่`,
  'audio-capture': tr`เปิดไมโครโฟนไม่ได้`, 'start-failed': tr`เปิดไมโครโฟนไม่ได้`,
};
export const whyText = err => cantListen(err) ? tr`เบราว์เซอร์นี้ถอดเสียงไม่ได้ ใช้ปุ่มไมค์บนแป้นพิมพ์แทนได้` : WHY[err] || tr`ฟังไม่ได้ตอนนี้ ลองอีกครั้ง`;

/** ฟังรอบเดียว (จบเองเมื่อเงียบ) · pick(คำที่ตัวถอดเสียงเสนอมาหลายแบบ) → แบบที่จะใช้ (0.99.95) · onText(ข้อความของรอบนี้ทั้งหมด) · onState(ready ไมค์เปิดแล้ว | hearing มีเสียงพูด) · onEnd(ข้อความ, รหัสผิดพลาด|null) · คืน { stop, abort, engine } */
export function startListening({ onText, onState, onEnd, onLevel, pick, long, use = speechEngine(), lang = isEn ? 'en-US' : 'th-TH' }) {
  return use === 'rec' ? viaRec({ onText, onState, onEnd, onLevel, long }) : dict ? viaDictation(dict, { onText, onState, onEnd, lang }) : viaWeb({ onText, onState, onEnd, pick, lang });
}

/** 0.93 ฟังต่อเนื่องหลายรอบ: เบราว์เซอร์หยุดเองทุกครั้งที่เงียบ → เริ่มรอบใหม่ให้ ข้อความต่อกันเป็นก้อนเดียว
 *  long() = ฟังครูยาว ๆ (เงียบได้นาน · สลับไปแอปอื่นแล้วกลับมาฟังต่อ) · ปกติ = เงียบ 2 รอบแล้วหยุด
 *  เน็ตสะดุด = เว้นจังหวะแล้วลองใหม่ 2 ครั้ง (เดิมเริ่มใหม่รัว ๆ 60 ครั้ง แล้วเงียบไปเฉย ๆ) · ระหว่างฟัง จอไม่ดับ
 *  0.99.102 ตัวถอดเสียงของเบราว์เซอร์ใช้ไม่ได้ หรือเปิดไมค์แล้วไม่มีคำออกมาเลย = สลับไปฟังเองกลางทาง (และกลับกัน)
 *  onText(ทั้งหมดตั้งแต่เริ่ม) · onState(ready | hearing | reading กำลังถอดเสียง | quiet เงียบ 7 วิ | retry | paused) · onLevel(0..1 เฉพาะตอนฟังเอง) · onEnd(ข้อความ, เหตุ|null) */
export function keepListening({ onText, onState, onEnd, onLevel, pick, long = () => false }) {
  let use = speechEngine(), swapped = '', rec = null, over = false, ending = false, all = '', now = '', still = 0, lost = 0, state = '', wait = 0, hush = 0, lock = null;
  const full = () => [all, now].filter(Boolean).join(' ');
  const set = s => {
    if (s === 'hearing' || s === 'reading') { clearTimeout(hush); hush = 0; }
    if (s === 'ready') { if (state === 'quiet') return; hush ||= setTimeout(mute, 7000); }
    if (s !== state) { state = s; onState?.(s); }
  };
  /** เบราว์เซอร์เปิดไมค์แล้วแต่ไม่มีคำออกมาเลย (ไม่รวมตอนรอครูพูด ที่เงียบเป็นเรื่องปกติ) → ฟังเอง */
  function mute() { hush = 0; if (use === 'web' && !full() && !long() && canSwap()) { const r = rec; rec = null; r?.abort(); return swap('no-speech'); } set('quiet'); }
  const canSwap = () => !swapped && (use === 'web' ? recReady() : use === 'rec' && !recReady() && !!SR());
  const swap = why => { swapped = why; use = use === 'web' ? 'rec' : 'web'; still = lost = 0; again(250); };
  const awake = () => navigator.wakeLock?.request('screen').then(l => { if (over) l.release(); else lock = l; }).catch(() => {});
  const tidy = () => { over = true; clearTimeout(wait); clearTimeout(hush); document.removeEventListener('visibilitychange', back); lock?.release().catch(() => {}); };
  let left; const done = new Promise(r => { left = r; });
  const finish = err => { if (over) return; tidy(); onEnd?.(full(), !err ? null : swapped && (use === 'web' || err === 'unsupported') ? swapped : err); left(); };
  const again = ms => { wait = setTimeout(round, ms); };
  function back() { if (document.hidden) return; awake(); if (!rec && !wait) round(); }
  function round() {
    if (over) return; wait = 0;
    const began = Date.now(), r = rec = startListening({
      pick, use, long, onLevel: v => { if (rec === r && !over) onLevel?.(v); },
      onText: t => { if (rec !== r || over) return; now = t; if (t) { still = lost = 0; set('hearing'); } onText?.(full()); },
      onState: s => { if (rec === r && !over) set(s); },
      onEnd: (t, err) => {
        if (rec !== r || over) return;
        rec = null; if (t) now = t; all = full(); now = '';
        if (ending) return finish(r.engine === 'rec' && !all && err !== 'hidden' ? err : null);
        if (err && canSwap() && !['not-allowed', 'aborted', 'audio-capture', 'hidden'].includes(err)) return swap(err);
        if (r.engine === 'rec' ? err !== 'aborted' && err !== 'hidden' : r.engine !== 'web' || FATAL.has(err)) return finish(err === 'no-speech' && all ? null : err);
        if (document.hidden) { if (!long()) return finish(null); set('paused'); return; } // กลับมาที่แอป → back() เริ่มรอบใหม่
        if (err === 'hidden') return long() ? again(120) : finish(null);
        if (err === 'network' || err === 'aborted') { if (++lost > 2) return finish(err); set('retry'); return again(900 * lost); }
        if (!t && ++still >= (long() ? 40 : 2)) return finish(all ? null : 'no-speech');
        again(Date.now() - began < 500 ? 500 : 120);
      },
    });
  }
  document.addEventListener('visibilitychange', back); awake(); round();
  return {
    get engine() { return rec?.engine; },
    done, // จบจริง คำท้ายมาครบแล้ว
    stop() { ending = true; clearTimeout(wait); if (rec) { const r = rec; r.stop(); setTimeout(() => finish(null), r.engine === 'rec' ? 9000 : 2500); } else finish(null); }, // คำท้ายที่ยังถอดไม่เสร็จเข้ามาได้อีกครู่
    abort() { if (over) return; tidy(); rec?.abort(); left(); },
  };
}

function viaWeb({ onText, onState, onEnd, pick, lang }) {
  const C = SR();
  if (!C) { queueMicrotask(() => onEnd?.('', 'unsupported')); return { stop() {}, abort() {}, engine: null }; }
  const rec = new C();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = true;
  if (pick) rec.maxAlternatives = 4;
  let text = '', error = null, ended = false;
  rec.onresult = e => {
    const parts = [], best = []; let interim = '';
    for (const r of e.results) if (r.isFinal) { parts.push(r[0].transcript); best.push(pick && r.length > 1 ? pick(Array.from(r, a => a.transcript)) : ''); } else interim += r[0].transcript;
    text = joinHeard([...parts, interim], best);
    onText?.(text, !interim);
  };
  rec.onstart = rec.onspeechend = () => onState?.('ready'); rec.onspeechstart = () => onState?.('hearing');
  rec.onerror = e => { error = e.error; };
  rec.onend = () => { if (ended) return; ended = true; onEnd?.(text, error && !text ? error : null); };
  try { rec.start(); } catch (e) { ended = true; queueMicrotask(() => onEnd?.('', 'start-failed')); }
  return {
    engine: 'web',
    stop: () => { try { rec.stop(); } catch {} },
    abort: () => { ended = true; try { rec.abort(); } catch {} },
  };
}

// เหตุที่จบแล้วไม่ใช่ความผิดพลาด
const CLEAN_END = new Set(['stopped', 'viewer_stopped', 'hidden', 'time_limit']);
function viaDictation(d, { onText, onState, onEnd, lang }) {
  let finals = '', partial = '', ended = false, sawStart = false;
  const emit = () => onText?.((finals + (partial ? ' ' + partial : '')).trim(), !partial);
  const offs = [
    d.onPartial(({ text }) => { partial = text || ''; emit(); }),
    d.onFinal(({ text }) => { finals += finals ? text : (text || '').trimStart(); partial = ''; emit(); }),
    d.onState(({ state, reason }) => {
      if (state !== 'idle') { sawStart = true; onState?.('ready'); return; }
      if (sawStart) finish(reason && !CLEAN_END.has(reason) ? reason : null);
    }),
  ];
  function finish(err) {
    if (ended) return; ended = true;
    offs.forEach(f => { try { f(); } catch {} });
    const text = (finals + (partial ? ' ' + partial : '')).trim();
    onEnd?.(text, err && !text ? err : null);
  }
  d.start({ language: lang.slice(0, 2) }).catch(e => finish(e?.code === 'stopped' ? null : e?.code || 'upstream_error'));
  return {
    engine: 'dictation',
    stop: () => { d.stop().catch(() => {}); },
    abort: () => { d.stop().catch(() => {}); finish(null); },
  };
}
