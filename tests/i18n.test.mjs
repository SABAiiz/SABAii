// 0.99.63 แอปภาษาอังกฤษ: ทุกข้อความมีคำแปล · ค่าที่แทรกครบ · ไม่มีไทยหลุดในคำแปล · แจ้งเตือนแปลได้
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const TH = /[\u0e00-\u0e7f]/;
const files = d => readdirSync(d).flatMap(n => { const f = `${d}/${n}`; return statSync(f).isDirectory() ? (n === 'landing' ? [] : files(f)) : /\.js$/.test(f) && !/\/(en|i18n)\.js$/.test(f) ? [f] : []; });
const SRC = files('src').map(f => [f, readFileSync(f, 'utf8')]);
runInNewContext(readFileSync('src/en.js', 'utf8'), { globalThis }); // ตั้ง SABAII_EN ก่อน import i18n.js = โหมดอังกฤษทั้งไฟล์เทสต์นี้
const EN = globalThis.SABAII_EN;
const { tr, trc, trText, low, LOCALE } = await import('../src/i18n.js');

/** กุญแจของ template ที่เริ่มหลัง ` ตำแหน่ง i (นับวงเล็บ ${} ซ้อนกันได้) */
function keyAt(s, i) {
  let out = '', n = 0;
  while (s[i] !== '`') {
    if (s[i] === '\\') { out += s.slice(i, i + 2); i += 2; continue; }
    if (s[i] === '$' && s[i + 1] === '{') { out += `{${n++}}`; i = skip(s, i + 2); continue; }
    out += s[i++];
  }
  return Function('return `' + out + '`')().trim();
}
function skip(s, i) { // จบ ${ … }
  for (let d = 1; d;) {
    const c = s[i];
    if (c === "'" || c === '"') { i++; while (s[i] !== c) i += s[i] === '\\' ? 2 : 1; } else if (c === '`') { i++; while (s[i] !== '`') { if (s[i] === '$' && s[i + 1] === '{') i = skip(s, i + 2); else i += s[i] === '\\' ? 2 : 1; } } else if (c === '{') d++; else if (c === '}') d--;
    i++;
  }
  return i;
}
const keys = new Map();
for (const [f, s] of SRC) {
  for (const m of s.matchAll(/(?<![\w$.`])tr`/g)) keys.set(keyAt(s, m.index + 3), f);
  for (const m of s.matchAll(/\btrc\('(\w+)', '([^']+)'\)/g)) keys.set(`${m[2]}#${m[1]}`, f);
}

test('ทุกข้อความในแอปมีคำอังกฤษใน src/en.js', () => {
  assert.ok(keys.size > 2000, String(keys.size));
  assert.deepEqual([...keys].filter(([k]) => TH.test(k) && EN[k] == null).map(([k, f]) => `${f}: ${k}`), []);
});
test('คำอังกฤษ: ค่าที่แทรกตรงกับไทย · ไม่มีตัวไทยเหลือ', () => {
  const ph = s => [...new Set([...s.matchAll(/\{(\d+)/g)].map(m => m[1]))].sort().join();
  for (const [k, v] of Object.entries(EN)) { assert.equal(ph(v), ph(k), `${k} → ${v}`); assert.doesNotMatch(v, TH, k); }
});
test('ข้อความใหม่ต้องครอบ tr`…` (ปุ่ม หัวข้อ toast ป้ายของโปรแกรมอ่านหน้าจอ)', () => {
  const bare = /(?:toast\(|\bh\('[^']+',(?: \{[^{}]*\},)?|'aria-label':|placeholder:|\btitle:|\blabel:|\bbody:|new Error\()\s*['`][^'`]*[\u0e00-\u0e7f]/;
  const left = SRC.flatMap(([f, s]) => s.split('\n').map((l, i) => [`${f}:${i + 1}`, l.replace(/\/\/ .*|\/\*.*?\*\//g, '')]).filter(([, l]) => bare.test(l) && !/title: (?:s ? [^:]*: )?.*'โน้ตทั่วไป'/.test(l)).map(([at, l]) => `${at} ${l.match(bare)[0]}`));
  assert.deepEqual(left, []);
});
test('tr: แทรกค่า · เอกพจน์พหูพจน์ · ตัวเล็กกลางประโยค · ช่องว่างหัวท้ายคงเดิม · ไม่มีคำแปล = ไทยเดิม', () => {
  EN['เหลือ {0} ชิ้นทดสอบ'] = '{0} {0|item|items} left'; EN['ส่ง{0}ทดสอบ'] = 'due {0:l}';
  assert.equal(tr`เหลือ ${1} ชิ้นทดสอบ`, '1 item left'); assert.equal(tr` เหลือ ${'1,200'} ชิ้นทดสอบ `, ' 1,200 items left ');
  assert.equal(tr`ส่ง${'Tomorrow'}ทดสอบ`, 'due tomorrow'); assert.equal(tr`ส่ง${'Friday'}ทดสอบ`, 'due Friday');
  assert.equal(tr`ไม่มีในพจนานุกรม ${2}`, 'ไม่มีในพจนานุกรม 2'); assert.equal(trc('ไม่มี', 'ส่ง'), 'ส่ง');
  assert.equal(low('I am'), 'I am'); assert.equal(low('PE'), 'PE'); assert.equal(LOCALE, 'en-GB');
});
test('ข้อความที่ฐานข้อมูลโยนกลับมา แปลได้ทุกข้อ', () => {
  const sql = readdirSync('supabase/migrations').map(f => readFileSync('supabase/migrations/' + f, 'utf8')).join('\n');
  const msgs = new Set([...sql.matchAll(/raise exception '((?:[^']|'')*)'/g)].map(m => m[1].replace(/''/g, "'").replace('%', 'mind')).filter(m => TH.test(m) && !/^migration|\.sql|บั๊ก|เลขรุ่น/.test(m)));
  assert.ok(msgs.size > 60); assert.deepEqual([...msgs].filter(m => TH.test(trText(m))), []);
});
test('index.html: ข้อความที่แปลตอนเปิดแอปมีครบ', () => {
  const body = readFileSync('index.html', 'utf8').split('<body>')[1].replace(/<!--[\s\S]*?-->|<noscript>.*?<\/noscript>/g, '');
  const texts = [...body.matchAll(/aria-label="([^"]+)"|>([^<>]+)</g)].map(m => (m[1] || m[2]).trim()).filter(t => TH.test(t));
  assert.ok(texts.length > 5); assert.deepEqual(texts.filter(t => TH.test(trText(t))), []);
});

test('แจ้งเตือน: เครื่องที่ใช้อังกฤษได้หัวข้ออังกฤษ ชื่องานคงเดิม · เครื่องไทยได้ตามที่ส่งมา', async () => {
  const shown = [], on = {};
  let en = true;
  runInNewContext(readFileSync('sw.js', 'utf8'), { URL, Response, Request, Headers, console, caches: { keys: async () => en ? ['sabaii-lang'] : [] },
    self: { location: { href: 'https://a.test/app/sw.js' }, addEventListener: (n, f) => { on[n] = f; }, registration: { scope: 'https://a.test/app/', showNotification: async (t, o) => { shown.push([t, o.lang]); } } } });
  const push = async title => { let p; on.push({ data: { json: () => ({ title }) }, waitUntil: x => { p = x; } }); await p; return shown.at(-1)[0]; };
  for (const [th, want] of [
    ['แจ้งเตือนของ SABAii พร้อมแล้ว✅', 'SABAii notifications are ready✅'],
    ['Worksheet 7 ส่งวันนี้ 16:00🔥', 'Worksheet 7 due today 16:00🔥'], ['Worksheet 7 ส่งพรุ่งนี้⏰', 'Worksheet 7 due tomorrow⏰'], ['Essay ส่งอีก 3 วัน', 'Essay due in 3 days'],
    ['Maths สอบพรุ่งนี้ 09:00⏰', 'Maths exam tomorrow 09:00⏰'], ['Essay เลยกำหนด 2 วัน🔥', 'Essay is 2 days overdue🔥'], ['Essay เลยกำหนด 1 วัน', 'Essay is 1 day overdue'], ['Read ถึงเวลาแล้ว⏰', "Read: it's time⏰"],
    ['ห้อง 4/16 · งานใหม่ 3 อย่าง', 'Room 4/16 · 3 new tasks'], ['Science Club · งานใหม่ Lab report ส่งพรุ่งนี้', 'Science Club · New task: Lab report due tomorrow'], ['Club · Mind ให้คุณทำ Poster', 'Club · Mind gave you Poster'],
    ['Mind เรียกคุณใน #ทั่วไป', 'Mind mentioned you in #General'], ['Mind ตอบคุณใน งาน Poster', 'Mind replied to you in Poster'], ['Club · 5 ข้อความใหม่', 'Club · 5 new messages'], ['คณิตศาสตร์ 3 งานรอทำ🔥', 'Maths: 3 tasks to do🔥'],
    ['พรุ่งนี้ส่ง 2 งาน · คณิตศาสตร์ อังกฤษ⏰ +1 งาน', '2 tasks due tomorrow · Maths, English⏰ +1 more'], ['วันนี้มี 2 อย่าง · เคมี🔥', '2 things today · Chemistry🔥'], ['เลยกำหนด 2 งาน · Art🔥', '2 overdue tasks · Art🔥'],
    ['Chem quiz สอบอีก 3 วัน · Review unit 1', 'Chem quiz exam in 3 days · Review unit 1'], ['Worksheet 7 ส่งพรุ่งนี้⏰ +2 งาน', 'Worksheet 7 due tomorrow⏰ +2 more'],
  ]) assert.equal(await push(th), want);
  // ทุกแบบที่เซิร์ฟเวอร์แต่งได้ (ชื่อที่ผู้ใช้ตั้งเป็นอังกฤษ) ต้องไม่เหลือไทย
  const { compose } = await import('../supabase/functions/push-reminders/compose.js');
  const T = [], days = [null, -3, -1, 0, 1, 2, 5];
  for (const d of days) for (const time of [null, '09:30:00']) for (const type of ['homework', 'exam', 'activity', 'reminder']) T.push({ slot: 't:x@1', tasks: [{ id: 'x', title: 'Essay', type, days: d, time }] });
  for (const d of days) for (const kind of ['task', 'event']) for (const by of [null, 'Mind']) for (const s of ['rn', 'ra', 'rd']) T.push({ slot: `${s}:r@1`, subject: 'Club', tasks: [{ room: 'r', title: 'Essay', kind, by, days: d }] });
  for (const kinds of [['task', 'task'], ['event', 'event'], ['task', 'event']]) for (const s of ['rn', 'rd']) T.push({ slot: `${s}:r@1`, subject: '4/16', tasks: kinds.map(kind => ({ room: 'r', title: 'Essay', kind, days: 1 })) });
  for (const why of ['at', 're', 'ann', 'new']) for (const n of [1, 4]) for (const nchan of [1, 2]) for (const card of [null, 'c']) for (const by of [null, 'Mind']) T.push({ slot: 'rc:r@1', subject: '', tasks: [{ room: 'r', chan: 'g', chan_name: 'ทั่วไป', card, card_title: 'Essay', why, n, nchan, by }] });
  for (const subject of [null, 'ภาษาไทย', 'Art']) T.push({ slot: 's', subject, tasks: [{ title: 'a', days: 0 }, { title: 'b', days: 3 }] });
  for (const d of [-1, 0, 1, 3]) for (const type of ['homework', 'exam', 'reminder']) for (const n of [1, 2, 3]) for (const step of ['', 'Start']) for (const far of [0, 1]) // 0.99.73 อัตโนมัติ
    T.push({ slot: 'a:2027-01-04e', tasks: [...Array.from({ length: n }, (_, i) => ({ id: 'x' + i, title: 'Essay', type, days: d, step, subject: ['ภาษาไทย', 'เคมี', null][i] })), ...(far ? [{ id: 'f', title: 'Far', type, days: 5 }] : [])] });
  for (const row of T) { const m = compose(row); if (m) assert.doesNotMatch(await push(m.title), TH, m.title); }
  assert.equal(shown[0][1], 'en'); en = false;
  assert.equal(await push('Essay ส่งพรุ่งนี้⏰'), 'Essay ส่งพรุ่งนี้⏰'); assert.equal(shown.at(-1)[1], 'th');
});
