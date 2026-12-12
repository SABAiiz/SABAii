// ช่องสดของห้อง (src/data/live.js) — WebSocket ปลอม
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLive } from '../src/data/live.js';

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
