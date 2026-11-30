import test from 'node:test';
import assert from 'node:assert/strict';
import { startListening } from '../src/features/voice.js';

test('Web Speech keeps the partial transcript and reports an interruption', () => {
  let rec;
  const old = globalThis.SpeechRecognition;
  globalThis.SpeechRecognition = class {
    constructor() { rec = this; }
    start() {}
  };
  try {
    const ended = [];
    const updates = [];
    startListening({ onText: (...args) => updates.push(args), onEnd: (...args) => ended.push(args) });
    rec.onresult({ results: Object.assign([
      { isFinal: true, 0: { transcript: 'คณิต ใบงาน 7' } },
      { isFinal: false, 0: { transcript: ' ส่งวันศุกร์' } },
    ], { length: 2 }) });
    rec.onerror({ error: 'network' });
    rec.onend();
    assert.deepEqual(updates, [['คณิต ใบงาน 7 ส่งวันศุกร์', false]]);
    assert.deepEqual(ended, [['คณิต ใบงาน 7 ส่งวันศุกร์', 'network']]);
  } finally {
    globalThis.SpeechRecognition = old;
  }
});

test('cancelled recognition ignores stale transcript and end events', () => {
  let rec;
  const old = globalThis.SpeechRecognition;
  globalThis.SpeechRecognition = class {
    constructor() { rec = this; }
    start() {}
    abort() { this.onend?.(); }
  };
  try {
    const updates = [];
    const session = startListening({ onText: (...args) => updates.push(args), onEnd: (...args) => updates.push(args) });
    const lateResult = rec.onresult;
    session.abort();
    lateResult({ results: [{ isFinal: true, 0: { transcript: 'ข้อความที่มาช้า' } }] });
    assert.deepEqual(updates, []);
  } finally {
    globalThis.SpeechRecognition = old;
  }
});
