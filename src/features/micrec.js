// 0.99.103 ฟังเอง: เปิดไมค์ตรง ๆ → ตัดเป็นท่อนตามจังหวะพูด → ส่งท่อนนั้นไปถอดเป็นข้อความ (edge function ai-task mode 'hear' → Gemini)
//   ใช้แทนตัวถอดเสียงของเบราว์เซอร์ตรงที่มันเงียบไปเฉย ๆ (iPhone: ไมค์ติดแต่ไม่มีคำออกมา) หรือไม่มีให้ใช้
//   ช่วงเงียบไม่ส่งไปไหน · ไม่เก็บไฟล์เสียงทั้งในเครื่องและเซิร์ฟเวอร์ · ใช้ได้เมื่อเข้าระบบและมีเน็ต
import { tr } from '../i18n.js';
import { toast } from '../ui/kit.js';
import { app } from './shared.js';
import { aiReady, aiHear } from './ai.js';
import { segmenter, downsampler, toWav } from '../domain/voice-seg.js';

const AC = () => globalThis.AudioContext || globalThis.webkitAudioContext;
export const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let off = false; // เซิร์ฟเวอร์ยังไม่รองรับ / โควตาหมด / ถอดไม่ได้ → รอบนี้กลับไปใช้ของเบราว์เซอร์
export const recReady = () => !off && !!app.cloud && aiReady() && !!navigator.mediaDevices?.getUserMedia && !!AC();
export const recOff = () => { off = true; };

const MIC = { NotAllowedError: 'not-allowed', SecurityError: 'not-allowed', NotFoundError: 'audio-capture', NotReadableError: 'aborted', AbortError: 'aborted' };
const failCode = e => e?.offline ? 'network' : e?.status === 403 ? 'rate_limited' : 'unsupported';
const pause = ms => new Promise(r => setTimeout(r, ms));

/** ครั้งแรกที่ฟังเอง: บอกว่าเสียงไปไหน (นโยบายสัญญาว่าเปลี่ยนเรื่องสำคัญจะบอกในแอป) · ครั้งต่อไปไม่ขึ้นอีก */
function tellOnce() {
  try { if (localStorage.getItem('sabaii-hear-told')) return; localStorage.setItem('sabaii-hear-told', '1'); } catch { return; }
  toast(tr`ส่งเสียงให้ Google ถอดเป็นข้อความ SABAii ไม่เก็บเสียงไว้`, { label: tr`อ่านต่อ`, run: () => open('https://sabaii.app/privacy/', '_blank', 'noopener') });
}

/** หน้าตาเดียวกับตัวฟังอื่นใน voice.js · long() = ฟังครู (เงียบได้นาน) · onLevel(0..1) = ความดังจริงจากไมค์ */
export function viaRec({ onText, onState, onEnd, onLevel, long = () => false, hear = aiHear }) {
  const parts = [], teacher = long(), ctx = new (AC())(); // สร้างในจังหวะแตะ (iPhone)
  let stream = null, node = null, src = null, over = false, closing = false, waiting = 0, lost = 0, fail = null, talking = false, quiet = 0, blank = 0, beat = Date.now(), watch = 0;
  const text = () => parts.filter(Boolean).join(' ');
  /** เน็ตสะดุด/เซิร์ฟเวอร์ยุ่ง = ส่งท่อนเดิมซ้ำ (ยังฟังต่ออยู่ระหว่างนั้น) */
  async function send(wav) {
    for (let i = 1; ; i++) try { return await hear(wav); } catch (e) { if (over || i > 2 || !(e?.offline || !e?.status || e.status >= 500)) throw e; await pause(i * 900); }
  }
  const state = () => { if (!over && !closing) onState?.(talking ? 'hearing' : waiting ? 'reading' : 'ready'); };
  function release() {
    clearInterval(watch); document.removeEventListener('visibilitychange', hidden);
    if (node) { node.onaudioprocess = null; try { src.disconnect(); node.disconnect(); } catch {} node = null; }
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); ctx.close?.().catch(() => {});
  }
  function finish() { if (over || waiting) return; over = true; onEnd?.(text(), fail); }
  /** ปิดไมค์ทันที แล้วรอท่อนที่ยังถอดไม่เสร็จ */
  function end(err = null) { if (closing || over) return; closing = true; fail ||= err; seg.flush(); release(); if (waiting) onState?.('reading'); finish(); }
  function hidden() { if (document.hidden) end('hidden'); }

  const seg = segmenter({ onSegment: async audio => {
    const at = parts.push('') - 1; waiting++;
    try {
      const got = await send(toWav(audio));
      if (over) return;
      parts[at] = got; lost = 0; if (got) { quiet = 0; onText?.(text(), waiting === 1); }
    } catch (e) {
      if (over) return; const why = failCode(e); if (why !== 'network') recOff();
      if (why !== 'network' || !long() || ++lost > 2) { fail = why; if (!closing) { waiting--; end(why); return; } } // ฟังครูอยู่: เน็ตหลุดท่อนเดียวไม่หยุดฟังทั้งคาบ
    }
    waiting--;
    closing ? finish() : state();
  } });

  function hearFrame(e, down) {
    beat = Date.now();
    const a = down(e.inputBuffer.getChannelData(0)), d = a.length / 16000, was = talking, r = seg.push(a);
    talking = r.voiced; onLevel?.(r.level); if (was !== talking) state();
    blank = r.level === 0 ? blank + d : 0; quiet = r.talking || waiting ? 0 : quiet + d;
    if (blank > 4) return end('aborted'); // ไมค์ส่งแต่ความเงียบสนิท = เครื่องไม่ได้ให้เสียงจริง → เปิดใหม่
    if (quiet > (long() ? 600 : text() ? 7 : 20)) end(text() ? null : 'no-speech');
  }

  (async () => {
    try {
      // ครูอยู่ไกล: ไม่ให้เครื่องตัดเสียงรบกวน เพราะเสียงครูจะถูกตัดไปด้วย
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: !teacher, autoGainControl: true } });
    } catch (e) { if (over) return; closing = true; fail = MIC[e?.name] || 'start-failed'; release(); return finish(); }
    if (over || closing) return release();
    try {
      await Promise.race([ctx.resume?.(), pause(1500)]); if (over || closing) return release();
      // ScriptProcessor: AudioWorklet ต้องโหลดไฟล์แยก และงานเราเบาพอ
      src = ctx.createMediaStreamSource(stream); node = ctx.createScriptProcessor(2048, 1, 1);
      const down = downsampler(ctx.sampleRate); node.onaudioprocess = e => hearFrame(e, down); src.connect(node); node.connect(ctx.destination);
    } catch { return end('start-failed'); }
    stream.getTracks().forEach(t => { t.onended = () => end('aborted'); });
    document.addEventListener('visibilitychange', hidden);
    beat = Date.now(); watch = setInterval(() => { if (Date.now() - beat > 3500) end('aborted'); else if (ctx.state !== 'running') ctx.resume?.().catch(() => {}); }, 1000);
    state(); tellOnce();
  })();
  return { engine: 'rec', stop: () => end(), abort: () => { if (over) return; over = closing = true; release(); } };
}
