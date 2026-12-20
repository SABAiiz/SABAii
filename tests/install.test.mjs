// 0.72 ปุ่มติดตั้งบนคอม · ลิงก์ที่ส่งให้เพื่อนจากแอป Android
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const on = {}; let told = 0;
globalThis.addEventListener = (n, f) => { (on[n] ||= []).push(f); };
globalThis.dispatchEvent = e => { if (e.type === 'sabaii:install') told++; };
const agent = ua => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: ua } });
const offer = outcome => ({ stopped: false, shown: 0, preventDefault() { this.stopped = true; }, async prompt() { this.shown++; }, userChoice: Promise.resolve({ outcome }) });
const fire = e => on.beforeinstallprompt.forEach(f => f(e));
const { canInstall, installApp } = await import('../src/features/install.js');

test('install button: shows after the browser offers, works once, and reports what the user chose', async () => {
  agent('Mozilla/5.0 (Windows NT 10.0) Edg/140'); assert.equal(canInstall(), false); assert.equal(await installApp(), false);
  const a = offer('accepted'); fire(a); assert.ok(a.stopped && canInstall() && told === 1);
  assert.equal(await installApp(), true); assert.equal(a.shown, 1); assert.equal(canInstall(), false);
  fire(offer('dismissed')); assert.equal(await installApp(), false); assert.equal(canInstall(), false);
  fire(offer('accepted')); on.appinstalled.forEach(f => f()); assert.equal(canInstall(), false);
});
test('Android keeps the browser own install banner', () => { agent('Mozilla/5.0 (Linux; Android 15) Chrome/140'); const e = offer('accepted'); fire(e); assert.ok(!e.stopped && !canInstall()); });
test('links shared from the Android app point to the website, not to the phone itself', async () => {
  globalThis.Capacitor = { isNativePlatform: () => true, addListener() {}, nativePromise: async () => ({}) };
  globalThis.location = { origin: 'https://localhost', pathname: '/' }; globalThis.document = { documentElement: { dataset: {} }, addEventListener() {} }; globalThis.fetch = async () => ({ ok: false });
  assert.equal((await import('../src/native.js')).webBase(), 'https://www.sabaii.app/app/');
  for (const f of ['room', 'profile', 'study']) assert.doesNotMatch(readFileSync(new URL(`../src/features/${f}.js`, import.meta.url), 'utf8'), /location\.origin \+ location\.pathname \+ '[?#]/, f);
});
