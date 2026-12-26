// รายงาน + บล็อก (0.41) — ให้ผ่านนโยบาย User Generated Content ของ Google Play
//   รายงานได้ 4 อย่าง: ข้อความแชท · การ์ดของห้อง · โน้ตที่เพื่อนแชร์ · โปรไฟล์  → ผู้ดูแลระบบตรวจ (ตาราง content_reports)
//   รายงานครบ 3 คน = ซ่อนข้อความ/การ์ดทันที (เซิร์ฟเวอร์ทำเอง)
//   บล็อก = ไม่เห็นข้อความแชทและโน้ตที่แชร์ของคนนั้น · เลิกเป็นเพื่อน · แอด/ค้นหากันไม่ได้ · ไม่เด้งแจ้งเตือนแชทจากเขา (ยังอยู่ห้องเดียวกันได้)
//   หลังบ้าน: supabase/migrations/20261203_0019_safety.sql (report_content · user_block · blocks_mine)
import { tr } from '../i18n.js';
import { h, ic, put, toast, openModal, closeModal, confirmBox, busy, whileBusy, counter, floatLabel } from '../ui/kit.js';
import { app } from './shared.js';

export const REASONS = [
  ['spam', tr`สแปม หรือโฆษณา`],
  ['bully', tr`กลั่นแกล้ง ด่าทอ หรือคุกคาม`],
  ['sexual', tr`เนื้อหาทางเพศ หรือไม่เหมาะกับนักเรียน`],
  ['violence', tr`ความรุนแรง หรือขู่ทำร้าย`],
  ['hate', tr`เกลียดชัง เหยียดเพศ เชื้อชาติ ศาสนา`],
  ['self_harm', tr`ทำร้ายตัวเอง หรือเสี่ยงอันตราย`],
  ['other', tr`อื่น ๆ`],
];
const WHAT = { message: tr`ข้อความ`, card: tr`การ์ดงาน`, note: tr`โน้ต`, profile: tr`ผู้ใช้` };

/** คนที่ฉันบล็อก (id) — โหลดครั้งแรกตอนใช้ · ใช้กรองข้อความที่มาสดก่อนเซิร์ฟเวอร์กรองให้ */
let blocked = null, loading = null;
const listeners = new Set();
export const onBlocks = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => listeners.forEach(fn => { try { fn(); } catch {} });
export function loadBlocks(force = false) {
  if (!app.cloud?.user()) return Promise.resolve([]);
  if (loading && !force) return loading;
  loading = app.cloud.rpc('blocks_mine').then(r => { const list = Array.isArray(r) ? r : []; blocked = new Set(list.map(p => p.id)); changed(); return list; })
    .catch(() => { loading = null; return []; });
  return loading;
}
export const isBlocked = id => !!id && !!blocked?.has(id);

/** เปิดกล่องรายงาน · who = { id, name } เจ้าของเนื้อหา (ใช้เสนอบล็อกต่อ) */
export function reportSheet({ kind, id, who = null, onDone } = {}) {
  let reason = '';
  const send = h('button.btn.primary.wide', { id: 'rp-send', disabled: true, onclick: go }, tr`ส่งรายงาน`);
  const more = h('textarea.field.short', { id: 'rp-more', rows: 3, maxlength: 500, 'aria-label': tr`รายละเอียดเพิ่มเติม` });
  const opts = h('div.rp-reasons', { role: 'radiogroup', 'aria-label': tr`เหตุผล` }, REASONS.map(([k, label]) =>
    h('button.rp-reason', { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-k': k, onclick: e => {
      reason = k; send.disabled = false;
      for (const b of opts.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
    } }, h('i'), label)));
  openModal({ title: tr`รายงาน${WHAT[kind] || ''}นี้`, label: tr`รายงาน`, isDirty: () => !!more.value.trim(), body: h('div.rp',
    h('p.muted', tr`ผู้ดูแล SABAii จะตรวจภายใน 24 ชั่วโมง คนที่ถูกรายงานจะไม่รู้ว่าใครรายงาน`),
    opts, floatLabel(more, tr`เล่าเพิ่มได้ (ไม่บังคับ)`), counter(more),
    h('p.rp-help', tr`ถ้ามีคนกำลังตกอยู่ในอันตราย โทร 191 · อยากคุยเรื่องเครียด โทร 1323 (สายด่วนสุขภาพจิต ฟรี 24 ชม.)`)),
    foot: send });
  async function go() {
    if (!reason) return;
    send.textContent = tr`กำลังส่ง…`; busy(send, true); // 0.53.69 วงหมุนแบบเดียวกับปุ่มอื่นทั้งแอป
    try {
      const r = await whileBusy(() => app.cloud.rpc('report_content', { p_kind: kind, p_id: String(id), p_reason: reason, p_details: more.value.trim() || null }));
      closeModal();
      onDone?.(r);
      const target = who?.id || r?.user;
      if (target && target !== app.cloud.user()?.id && !isBlocked(target)) {
        setTimeout(async () => {
          if (await confirmBox({ title: tr`ส่งรายงานแล้ว ขอบคุณนะ`, body: tr`บล็อก ${who?.name || tr`คนนี้`} ด้วยไหม? จะไม่เห็นข้อความและโน้ตของกันและกันอีก`, ok: tr`บล็อก`, cancel: tr`ไม่ต้อง`, danger: true }))
            if (await setBlock({ id: target, name: who?.name }, true, { ask: false })) onDone?.(r); // วาดหน้าใหม่ให้เห็นสถานะบล็อก
        }, 320);
      } else toast(r?.hidden ? tr`ส่งรายงานแล้ว · ซ่อนไว้ก่อนแล้วเพราะมีหลายคนรายงาน` : tr`ส่งรายงานแล้ว ขอบคุณที่ช่วยดูแลห้อง`);
    } catch (e) {
      busy(send, false); send.textContent = tr`ส่งรายงาน`;
      toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : e.message || tr`ส่งรายงานไม่สำเร็จ`);
    }
  }
}

/** บล็อก / เลิกบล็อก · คืน true ถ้าทำสำเร็จ */
export async function setBlock(user, on, { ask = true } = {}) {
  const name = user?.name || tr`คนนี้`;
  if (ask && !await confirmBox(on
    ? { title: tr`บล็อก ${name}?`, body: tr`จะไม่เห็นข้อความแชทและโน้ตที่แชร์ของกันและกัน เลิกเป็นเพื่อน และแอดกันไม่ได้ แต่ยังอยู่ห้องเดียวกันได้ เขาจะไม่ได้รับแจ้งว่าถูกบล็อก`, ok: tr`บล็อก`, danger: true }
    : { title: tr`เลิกบล็อก ${name}?`, body: tr`จะเห็นข้อความแชทของเขาอีกครั้ง (ต้องแอดเพื่อนใหม่ถ้าอยากเป็นเพื่อน)`, ok: tr`เลิกบล็อก` })) return false;
  try {
    await app.cloud.rpc('user_block', { p_user: user.id, p_on: on });
    blocked ||= new Set();
    on ? blocked.add(user.id) : blocked.delete(user.id);
    changed();
    toast(on ? tr`บล็อก ${name} แล้ว` : tr`เลิกบล็อก ${name} แล้ว`);
    return true;
  } catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : e.message || tr`ทำไม่สำเร็จ`); return false; }
}

/** หน้าฉัน › บัญชี › คนที่บล็อก */
export function blockedSheet() {
  const box = h('div.rp-blocked', h('p.muted', tr`กำลังโหลด…`));
  openModal({ title: tr`คนที่บล็อก`, body: box });
  const draw = list => put(box, list.length
    ? list.map(p => h('div.rp-brow', h('span', h('b', p.name), h('small', p.username ? '@' + p.username : '')),
        h('button.pbtn', { onclick: async () => { if (await setBlock(p, false)) draw(list.filter(x => x.id !== p.id)); } }, tr`เลิกบล็อก`)))
    : h('p.muted', tr`ยังไม่ได้บล็อกใคร ถ้าจะบล็อก ทำได้จากหน้าโปรไฟล์ หรือกดค้างที่ข้อความในแชท`));
  loadBlocks(true).then(draw);
}

/** ปุ่ม ⋯ ในหน้าโปรไฟล์คนอื่น */
export function profileMenu(c, after) {
  const btn = (label, icon, fn, cls = '') => h('button.list-btn' + cls, { onclick: () => { closeModal(); setTimeout(fn, 280); } }, h('span.mi', { html: ic(icon) }), h('span.lk', label));
  openModal({ title: c.name, label: tr`ตัวเลือกผู้ใช้`, body: h('div.mlist',
    btn(tr`รายงานผู้ใช้นี้`, 'flag', () => reportSheet({ kind: 'profile', id: c.id, who: c, onDone: after })),
    c.blocked ? btn(tr`เลิกบล็อก ${c.name}`, 'block', async () => { if (await setBlock(c, false)) after?.(); })
      : btn(tr`บล็อก ${c.name}`, 'block', async () => { if (await setBlock(c, true)) after?.(); }, '.dangertext')) });
}

/* ---------------------------------------------------------------- ข้อตกลงการใช้งาน
   Play: ผู้ใช้ต้องยอมรับข้อตกลง (กติกาการโพสต์) ก่อนโพสต์ในห้อง · เก็บรุ่นที่ยอมรับไว้ที่ profiles.terms_version
   0.99.34 หน้าเข้าสู่ระบบไม่มีข้อความข้อตกลงแล้ว → ห้ามบันทึกแทนผู้ใช้เงียบ ๆ
   ทุกคน: ถามครั้งเดียวตอนจะโพสต์ครั้งแรก (ส่งแชท · เพิ่มการ์ดห้อง · แชร์โน้ต) ไม่เด้งตอนเปิดแอป */
export const TERMS_VERSION = '2026-12-03';
const termsKey = () => 'sabaii-terms:' + (app.cloud?.user()?.id || '');
const termsSeen = () => { try { return localStorage.getItem(termsKey()) === TERMS_VERSION; } catch { return false; } };
async function recordTerms() {
  await app.cloud.updateProfile({ terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() });
  try { localStorage.setItem(termsKey(), TERMS_VERSION); } catch {}
}
/** คืน true ถ้ายอมรับแล้ว */
export async function ensureTerms() {
  if (!app.cloud?.user() || termsSeen()) return true;
  try {
    const p = await app.cloud.profile();
    if (p?.terms_version === TERMS_VERSION) { try { localStorage.setItem(termsKey(), TERMS_VERSION); } catch {} return true; }
    if (!await confirmBox({ title: tr`ข้อตกลงการใช้งาน SABAii`, ok: tr`ยอมรับ`, cancel: tr`ไว้ทีหลัง`,
      body: [tr`ห้องและแชทใช้ร่วมกับเพื่อน: ห้ามกลั่นแกล้ง ด่าทอ โพสต์เนื้อหาทางเพศ ความรุนแรง หรือข้อมูลส่วนตัวของคนอื่น · เจอแบบนี้กดค้างแล้ว "รายงาน" หรือ "บล็อก" ได้ · `,
        h('a', { href: '../terms/', target: '_blank', rel: 'noopener' }, tr`อ่านข้อตกลงเต็ม`)] })) return false;
    await recordTerms();
    return true;
  } catch (e) { // 0.53.68 ปิดไว้ก่อน (เดิมล้ม = ให้โพสต์ได้) · ยอมรับในเครื่องแล้วผ่านตั้งแต่บรรทัดแรก ไม่ต้องถามเน็ต
    toast(e?.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : tr`เช็กข้อตกลงไม่สำเร็จ ลองอีกครั้งนะ`);
    return false;
  }
}
