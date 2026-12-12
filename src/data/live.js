// ช่องสดของห้อง (0.24.1) — Supabase Realtime (โปรโตคอล Phoenix · JSON vsn 1.0.0) ด้วย WebSocket ล้วน ไม่มีไลบรารี
//   presence: ใครเปิดแอปอยู่ตอนนี้ (ส่งแค่ id ผู้ใช้ ไม่มีชื่อ/อีเมล — ชื่อและรูปมาจาก room_view ที่เช็กสมาชิกแล้ว)
//   broadcast "cards": มีคนเพิ่ม/ติ๊กการ์ด → เพื่อนในห้องโหลดใหม่ทันที (ไม่ต้องรอ 30 วิ)
//   ต่อไม่ได้ / หลุด → ลองใหม่ช้าลงเรื่อย ๆ (2 → 4 → … สูงสุด 60 วิ) · ระหว่างนั้นแอปใช้ "เปิดแอปภายใน 15 นาที" แทน
//   ปิดแอป/สลับไปแอปอื่น → ปิดช่อง (เพื่อนเห็นเป็นออฟไลน์) · กลับมา → ต่อใหม่
export function createLive({ cloud, WS = globalThis.WebSocket, onPresence = () => {}, onCards = () => {}, onState = () => {}, onCast = () => {} } = {}) {
  if (cloud?.simulated) return cloud.live({ onCast, onPresence, onCards });
  let ws = null, room = null, ref = 0, joinRef = null, beat = null, retry = 0, retryT = null, wantOpen = false;
  // 0.53.68 open() รอ liveInfo อยู่ = ยังไม่มี ws → room()/resume() ซ้อนเปิดซ้ำได้ · นับรอบ: รอบที่ถูกแซงทิ้งตัวเอง ไม่สร้าง socket ซ้อน
  let attempt = 0, opening = false;
  let online = new Map(), connected = false, mine = {}; // online: id ผู้ใช้ → meta ล่าสุด (0.26 อ่านด้วยกัน: { study: { what, since, paused } })
  const topic = () => 'realtime:sabaii-room-' + room;
  const send = (event, payload, t = topic()) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: t === 'phoenix' ? undefined : joinRef })); };
  const setConnected = v => { if (v !== connected) { connected = v; onState(v); } };
  const lastMeta = v => { const m = v?.metas?.at(-1) || {}; const { phx_ref, phx_ref_prev, ...rest } = m; return rest; };

  function close() {
    attempt++; opening = false;
    clearInterval(beat); beat = null;
    if (ws) { ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch {} }
    ws = null; joinRef = null;
    if (online.size) { online = new Map(); onPresence(online); }
    setConnected(false);
  }
  function later() {
    clearTimeout(retryT);
    if (!wantOpen) return;
    retryT = setTimeout(open, Math.min(60e3, 2e3 * 2 ** retry++));
  }
  async function open() {
    close();
    if (!wantOpen || !room || !WS || !cloud?.user()) return;
    const mine = attempt; opening = true;
    let info;
    try { info = await cloud.liveInfo(); } catch { if (mine === attempt) { opening = false; later(); } return; }
    if (mine !== attempt) return; // มีรอบใหม่/ปิดไปแล้วระหว่างรอ
    opening = false;
    if (!wantOpen || !cloud.user()) return;
    const me = cloud.user().id;
    let sock;
    try { sock = ws = new WS(info.url); } catch { ws = null; return later(); }
    const live = () => ws === sock; // ข้อความ/ปิดจาก socket เก่าที่ถูกแทนแล้ว ไม่แตะของที่ใช้อยู่
    ws.onopen = () => {
      if (!live()) return;
      clearInterval(beat);
      joinRef = String(++ref);
      ws.send(JSON.stringify({ topic: topic(), event: 'phx_join', ref: joinRef, join_ref: joinRef,
        payload: { config: { broadcast: { self: false, ack: false }, presence: { key: me }, postgres_changes: [], private: true }, access_token: info.token } }));
      beat = setInterval(() => send('heartbeat', {}, 'phoenix'), 25e3);
    };
    ws.onmessage = e => {
      if (!live()) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.topic !== topic()) return;
      if (m.event === 'phx_reply' && m.ref === joinRef) {
        if (m.payload?.status !== 'ok') { close(); return later(); }
        retry = 0; setConnected(true);
        send('presence', { type: 'presence', event: 'track', payload: { at: Date.now(), ...mine } });
      } else if (m.event === 'presence_state') {
        online = new Map(Object.entries(m.payload || {}).map(([k, v]) => [k, lastMeta(v)])); onPresence(online);
      } else if (m.event === 'presence_diff') {
        Object.keys(m.payload?.leaves || {}).forEach(k => { if (!m.payload.joins?.[k]) online.delete(k); });
        Object.entries(m.payload?.joins || {}).forEach(([k, v]) => online.set(k, lastMeta(v))); // อัปเดต meta = ออกแล้วเข้าใหม่ในข้อความเดียว
        onPresence(online);
      } else if (m.event === 'broadcast' && m.payload?.event === 'cards') onCards();
      else if (m.event === 'broadcast' && m.payload?.event) onCast(m.payload.event, m.payload.payload || {});
      else if (m.event === 'phx_error' || m.event === 'phx_close') { close(); later(); }
    };
    ws.onerror = () => {};
    ws.onclose = () => { if (!live()) return; ws = null; close(); later(); };
  }

  return {
    /** ต่อช่องของห้องนี้ (เปลี่ยนห้อง = ออกจากห้องเดิมก่อน) · null = ปิด */
    room(id) { if (id === room && (ws || retryT || opening)) return; room = id || null; wantOpen = !!room; retry = 0; clearTimeout(retryT); retryT = null; room ? open() : close(); },
    pause() { wantOpen = false; clearTimeout(retryT); retryT = null; close(); },
    resume() { if (!room || ws || opening) return; wantOpen = true; retry = 0; open(); },
    /** บอกเพื่อนในห้องว่าการ์ดเปลี่ยน */
    cardsChanged() { send('broadcast', { type: 'broadcast', event: 'cards', payload: {} }); },
    /** ส่งเหตุการณ์อื่นให้เพื่อนในห้อง (เช่น สติกเกอร์) */
    cast(event, payload = {}) { send('broadcast', { type: 'broadcast', event, payload }); },
    /** เปลี่ยนสิ่งที่เพื่อนเห็นเกี่ยวกับเรา (กำลังอ่านอะไร · พักอยู่) — ต่ออยู่ = ส่งทันที · ยังไม่ต่อ = ส่งตอนต่อได้ */
    track(meta) { mine = meta || {}; if (connected) send('presence', { type: 'presence', event: 'track', payload: { at: Date.now(), ...mine } }); },
    online: () => online, connected: () => connected,
  };
}
