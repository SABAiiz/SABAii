// ช่องสดของห้อง (0.24.1) — Supabase Realtime (โปรโตคอล Phoenix · JSON vsn 1.0.0) ด้วย WebSocket ล้วน ไม่มีไลบรารี
//   presence: ใครเปิดแอปอยู่ตอนนี้ (ส่งแค่ id ผู้ใช้ ไม่มีชื่อ/อีเมล — ชื่อและรูปมาจาก room_view ที่เช็กสมาชิกแล้ว)
//   broadcast "cards": มีคนเพิ่ม/ติ๊กการ์ด → เพื่อนในห้องโหลดใหม่ทันที (ไม่ต้องรอ 30 วิ)
//   ต่อไม่ได้ / หลุด → ลองใหม่ช้าลงเรื่อย ๆ (2 → 4 → … สูงสุด 60 วิ) · ระหว่างนั้นแอปใช้ "เปิดแอปภายใน 15 นาที" แทน
//   ปิดแอป/สลับไปแอปอื่น → ปิดช่อง (เพื่อนเห็นเป็นออฟไลน์) · กลับมา → ต่อใหม่
export function createLive({ cloud, WS = globalThis.WebSocket, onPresence = () => {}, onCards = () => {}, onState = () => {}, onCast = () => {}, castGap = 3e3 } = {}) {
  let ws = null, room = null, ref = 0, joinRef = null, beat = null, retry = 0, retryT = null, wantOpen = false;
  // 0.53.68 open() รอ liveInfo อยู่ = ยังไม่มี ws → room()/resume() ซ้อนเปิดซ้ำได้ · นับรอบ: รอบที่ถูกแซงทิ้งตัวเอง ไม่สร้าง socket ซ้อน
  let attempt = 0, opening = false;
  let online = new Map(), connected = false, mine = {}; // online: id ผู้ใช้ → meta ล่าสุด (0.26 อ่านด้วยกัน: { study: { what, since, paused } })
  const topic = () => 'realtime:sabaii-room-' + room;
  const send = (event, payload, t = topic()) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: t === 'phoenix' ? undefined : joinRef })); };
  const setConnected = v => { if (v !== connected) { connected = v; onState(v); } };
  // 0.53.64 เหตุการณ์ที่ทำให้เพื่อนทุกคนโหลดใหม่ (cards · chat · read) — ใครก็ส่งรัว ๆ ได้ (ช่องเปิดให้สมาชิกทุกคนส่ง)
  //   → ต่อเหตุการณ์: ทำทันทีครั้งแรก แล้วรวบที่เหลือในช่วง castGap เป็นอีกครั้งเดียวตอนท้าย พร้อมรายชื่อหัวข้อที่เปลี่ยน (ไม่พลาดหัวข้อที่เปิดอยู่)
  //   ไม่แยกตามหัวข้อ: ชื่อหัวข้อคนส่งตั้งเองได้ — สุ่มชื่อใหม่ทุกครั้ง = หลบตัวรวบได้ (รอบตรวจ 2)
  const CALM = new Set(['cards', 'chat', 'read']), gate = new Map();
  function calm(key, run, tag = '') {
    const g = gate.get(key);
    // เกิน 16 หัวข้อ → ส่ง null = "หลายหัวข้อเปลี่ยน" (เก็บแค่ 16 ชื่อแรก = คนส่งชื่อมั่วก่อน ดันหัวข้อจริงหลุดได้)
    if (g) { g.run = run; if (g.tags.size < 16) g.tags.add(tag); else if (!g.tags.has(tag)) g.over = true; return; }
    run([tag]);
    const s = { run: null, tags: new Set(), over: false };
    gate.set(key, s);
    const done = () => {
      if (!s.run) return gate.delete(key);
      const r = s.run, t = s.over ? null : [...s.tags]; s.run = null; s.tags = new Set(); s.over = false;
      r(t); setTimeout(done, castGap);
    };
    setTimeout(done, castGap);
  }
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
    const my = attempt; opening = true; // ไม่ใช้ชื่อ mine: ทับตัวแปร presence (meta ของฉัน) แล้วส่ง track ว่าง
    let info;
    try { info = await cloud.liveInfo(); } catch { if (my === attempt) { opening = false; later(); } return; }
    if (my !== attempt) return; // มีรอบใหม่/ปิดไปแล้วระหว่างรอ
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
      } else if (m.event === 'broadcast' && m.payload?.event === 'cards') calm('cards', onCards);
      else if (m.event === 'broadcast' && m.payload?.event) {
        const ev = String(m.payload.event), p = m.payload.payload || {};
        if (CALM.has(ev)) calm(ev, chs => onCast(ev, { ...p, ch: chs ? chs.at(-1) : undefined, chs }), typeof p.ch === 'string' ? p.ch.slice(0, 64) : '');
        else onCast(ev, p);
      }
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
