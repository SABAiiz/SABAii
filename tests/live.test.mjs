// ช่องสดของห้อง (src/data/live.js) — WebSocket ปลอม ไม่ต่อเน็ตจริง
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLive } from '../src/data/live.js';

const ROOM = '11111111-2222-3333-4444-555555555555';
function fakeWS() {
  const all = [];
  class WS {
    constructor(url) { this.url = url; this.readyState = 1; this.sent = []; this.closed = false; all.push(this); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.closed = true; this.readyState = 3; }
    /** server → client */
    push(m) { this.onmessage?.({ data: JSON.stringify({ topic: 'realtime:sabaii-room-' + ROOM, ...m }) }); }
  }
  return { WS, all };
}
const tick = () => new Promise(r => setTimeout(r, 0));
const cloud = (delay = 0) => ({ user: () => ({ id: 'me' }), liveInfo: () => new Promise(r => setTimeout(() => r({ url: 'wss://x', token: 't' }), delay)) });

test('asking for the same room again while still connecting opens ONE socket (no leaked socket / reconnect loop)', async () => {
  const { WS, all } = fakeWS();
  const live = createLive({ cloud: cloud(5), WS });
  live.room(ROOM); live.room(ROOM); live.resume(); live.room(ROOM);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(all.length, 1);
  live.pause();
});

test('switching rooms while connecting keeps only the last room', async () => {
  const { WS, all } = fakeWS();
  const live = createLive({ cloud: cloud(5), WS });
  live.room(ROOM); live.room('99999999-2222-3333-4444-555555555555');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(all.length, 1);
  live.pause();
});

test('a member spamming "cards"/"chat" broadcasts makes others reload at most once per window (+ one trailing)', async () => {
  const { WS, all } = fakeWS();
  let cards = 0; const casts = [];
  const live = createLive({ cloud: cloud(0), WS, castGap: 40, onCards: () => cards++, onCast: (e, p) => casts.push([e, p.ch, p.chs]) });
  live.room(ROOM);
  await new Promise(r => setTimeout(r, 5));
  const ws = all[0];
  for (let i = 0; i < 50; i++) {
    ws.push({ event: 'broadcast', payload: { event: 'cards', payload: {} } });
    ws.push({ event: 'broadcast', payload: { event: 'chat', payload: { ch: 'a' } } });
  }
  ws.push({ event: 'broadcast', payload: { event: 'chat', payload: { ch: 'b' } } });
  for (let i = 0; i < 100; i++) ws.push({ event: 'broadcast', payload: { event: 'chat', payload: { ch: 'rnd' + i } } }); // a made-up channel per event is not a way around it
  ws.push({ event: 'broadcast', payload: { event: 'typing', payload: { id: 'x', ch: 'a' } } }); // cheap events pass through
  assert.equal(cards, 1);
  assert.deepEqual(casts, [['chat', 'a', ['a']], ['typing', 'a', undefined]]);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(cards, 2, 'one trailing reload so the last change is not lost');
  const chats = casts.filter(c => c[0] === 'chat');
  assert.equal(chats.length, 2, 'one leading + one trailing call for every chat event in the window');
  assert.equal(chats[1][2], null, 'too many channels → "many changed" (null), so the open channel still reloads');
  live.pause();
});

test('a real chat change is not hidden behind made-up channel names', async () => {
  const { WS, all } = fakeWS();
  const casts = [];
  const live = createLive({ cloud: cloud(0), WS, castGap: 40, onCast: (e, p) => casts.push([e, p.chs]) });
  live.room(ROOM);
  await new Promise(r => setTimeout(r, 5));
  const ws = all[0];
  ws.push({ event: 'broadcast', payload: { event: 'chat', payload: { ch: 'a' } } });
  await new Promise(r => setTimeout(r, 60)); // one quiet window: the next burst starts fresh
  for (let i = 0; i < 20; i++) ws.push({ event: 'broadcast', payload: { event: 'chat', payload: { ch: 'rnd' + i } } });
  ws.push({ event: 'broadcast', payload: { event: 'chat', payload: { ch: 'a' } } }); // the real one arrives after the spam
  await new Promise(r => setTimeout(r, 60));
  const last = casts.at(-1)[1];
  assert.ok(last === null || last.includes('a'), 'the trailing call either names a or says "many changed"');
  assert.ok(casts.length <= 4, 'still bounded');
});

// ช่องสดของห้อง (src/data/live.js) — WebSocket ปลอม

function rig() {
  const sockets = [], waiting = [];
  class WS { constructor() { this.readyState = 1; this.sent = []; sockets.push(this); setTimeout(() => this.onopen?.(), 0); } send(m) { this.sent.push(m); } close() { this.closed = true; } }
  const cloud = { user: () => ({ id: 'me' }), liveInfo: () => new Promise(r => waiting.push(() => r({ url: 'wss://x', token: 't' }))) };
  return { sockets, waiting, live: createLive({ cloud, WS }) };
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// 0.53.68 open() รอ liveInfo อยู่ → room()/resume() ซ้ำ เคยได้ socket สองอัน (อันเก่าปิดแล้วไปปิดอันที่ใช้อยู่ · heartbeat ค้าง)
test('room() ซ้ำระหว่างรอ token → socket เดียว', async () => {
  const { sockets, waiting, live } = rig();
  live.room('R1'); live.room('R1'); live.resume();
  waiting.forEach(f => f()); await wait(20);
  assert.equal(sockets.length, 1);
  live.pause();
  assert.equal(sockets[0].closed, true);
});

test('เปลี่ยนห้องระหว่างรอ token → ใช้ห้องล่าสุด socket เดียว · socket เก่าปิดไม่กระทบอันใหม่', async () => {
  const { sockets, waiting, live } = rig();
  live.room('R1'); live.room('R2');
  waiting.forEach(f => f()); await wait(20);
  assert.equal(sockets.length, 1);
  const join = JSON.parse(sockets[0].sent[0]);
  assert.equal(join.topic, 'realtime:sabaii-room-R2');
  live.pause();
});
