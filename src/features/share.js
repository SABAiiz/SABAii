// 0.38 จดครั้งเดียว ได้ทั้งของฉันและของห้อง — แถว "บันทึกไปที่" ใต้ช่องจดงานทุกแบบ (พิมพ์ · พูด · แนบรูป · ถ่ายรูป)
//   ชิป [ฉัน] [🏫 ห้อง…] เลือกได้หลายที่ (ต้องมีอย่างน้อย 1) · จากหน้าแรก = ฉันอย่างเดียว (ไม่ส่งให้ใครโดยไม่ตั้งใจ)
//   จากปุ่ม "เพิ่มการ์ด" ในห้อง = ฉัน + ห้องนั้น · 0.39.1 แชร์จาก LINE = ฉัน + ห้องล่าสุด (การบ้านจากกลุ่มห้อง) · การ์ดในห้องกับงานของฉันผูกกัน (draft_key room:<การ์ด>) ไม่ซ้ำ
import { tr } from '../i18n.js';
import { h, icon, put, toast } from '../ui/kit.js';
import { app, S, subj } from './shared.js';

const ICON = { class: 'school', club: 'music', group: 'users' }; // ชื่อไอคอนใน kit.js (0.50 เดิมเป็นอีโมจิ)
let roomMod = null;
const loadRoom = async () => { try { roomMod ||= await import('./room.js'); } catch {} return roomMod; };

/** แถวเลือกที่บันทึก · ไม่มีห้องเลย (และไม่ได้มาจากห้อง) = ไม่แสดงอะไร */
export async function targetRow({ room = null, onChange = () => {} } = {}) {
  const mod = app.cloud?.user() ? await loadRoom() : null;
  const rooms = mod?.shareRooms() || [];
  // room: 'auto' = แชร์มาจาก LINE (กลุ่มห้องเรียน) → ห้องที่ใช้ล่าสุด
  if (room === 'auto') room = (rooms.find(r => r.id === S().prefs.room_id) || rooms.find(r => r.cur) || rooms[0])?.id || null;
  const st = { mine: true, room: rooms.some(r => r.id === room) ? room : null };
  const el = h('div.sh-row', { role: 'group', 'aria-label': tr`บันทึกไปที่` });
  const chip = (on, label, fn, attrs = {}) => h('button.sh-chip' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(on), onclick: fn, ...attrs }, on ? '✓ ' : '', label);
  const paint = () => {
    put(el, h('span.sh-lab', tr`บันทึกไปที่`),
      chip(st.mine, tr`งานฉัน`, () => { if (st.mine && !st.room) return toast(tr`เลือกห้องก่อน ถ้าจะไม่ใส่งานฉัน`); st.mine = !st.mine; paint(); }, { 'data-t': 'mine' }),
      rooms.map(r => chip(st.room === r.id, [icon(ICON[r.kind] || 'school'), ' ' + r.name], () => {
        if (st.room === r.id) { if (!st.mine) st.mine = true; st.room = null; } else st.room = r.id;
        paint();
      }, { 'data-room': r.id })));
    onChange();
  };
  if (rooms.length) paint(); else el.hidden = true;
  return {
    el, mine: () => st.mine, room: () => st.room,
    roomName: () => rooms.find(r => r.id === st.room)?.name || '',
    /** ข้อความปุ่มบันทึก */
    label: (n = 1) => { const c = n > 1 ? tr` ${n} งาน` : ''; return st.room ? (st.mine ? tr`บันทึก${c} + ส่งให้ห้อง` : tr`ส่งให้ห้อง${c}`) : tr`บันทึก${c}`; },
  };
}

/** ส่งงานที่จดแล้วเข้าห้อง · tasks = งานของฉันที่เพิ่งบันทึก (ผูกกับการ์ด)
 *  0.91 คืนรายการที่ยังส่งไม่ได้ ([] = ส่งครบ) → ส่งเข้าห้องอย่างเดียว กล่องจะปิดเมื่อส่งครบแล้วเท่านั้น (เดิมปิดก่อน ออฟไลน์ = งานหาย) */
export async function sendToRoom(roomId, drafts, { photo = null, tasks = [] } = {}) {
  const mod = await loadRoom(); if (!mod) { toast(tr`ส่งให้ห้องไม่สำเร็จ ลองอีกครั้ง`); return drafts; }
  const items = drafts.map((d, i) => ({ title: d.title, subject: d.subject_id ? subj(d.subject_id).name : null, due: d.due_date || null,
    photo: i === 0 && photo ? photo : null, taskId: tasks[i]?.id || null, src: d.source === 'teacher' ? 'teacher' : null, note: (d.description || '').trim() || null }));
  try {
    const res = await mod.addCardsToRoom(roomId, items); if (!res) return drafts; // เหตุที่ส่งไม่ได้ขึ้นบอกไปแล้ว
    const left = drafts.slice(res.sent), msg = !left.length ? mod.shareText(res) : res.sent ? tr`ส่งไปแล้ว ${res.sent} จาก ${drafts.length} งาน ที่เหลือยังไม่ได้ส่ง` : '';
    if (msg) toast(msg, { label: tr`ดูห้อง`, run: () => { app.store.setPref('room_id', roomId); location.hash = '#/room/' + roomId; } });
    return left;
  } catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วส่งให้ห้องอีกครั้ง` : (e.message || tr`ส่งให้ห้องไม่สำเร็จ`)); return drafts; }
}

/** งานที่จดไว้แล้ว → ส่งให้ห้อง (จากกล่องแก้ไขงาน) */
export async function shareExisting(t, pick) {
  const mod = app.cloud?.user() ? await loadRoom() : null;
  const rooms = mod?.shareRooms() || [];
  if (!rooms.length) return toast(tr`ยังไม่มีห้อง · สร้างหรือเข้าห้องได้ที่แท็บห้อง`);
  const img = S().attachments.find(a => a.task_id === t.id && a.kind === 'image' && a.blob && !a.deleted_at);
  const go = roomId => sendToRoom(roomId, [t], { photo: img ? { blob: img.blob, small: img.thumbnail || img.blob } : null, tasks: [t] });
  if (rooms.length === 1) return go(rooms[0].id);
  pick(rooms.map(r => [r.id, [icon(ICON[r.kind] || 'school'), ' ' + r.name]]), go);
}
