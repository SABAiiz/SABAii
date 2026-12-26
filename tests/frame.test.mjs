// 0.84 กรอบเครื่องบนคอม + ปฏิทินขยับ
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const read = f => readFileSync(f, 'utf8');
/** รัน arrive.js ในหน้าต่างจำลอง → ได้กรอบไหม */
function framed({ fine = true, w = 1200, h = 900, inside = false, off = null, bail = null, hash = '', native = false } = {}) {
  const cls = new Set(), wrote = [], added = [], store = v => ({ getItem: k => v[k] ?? null, setItem() {}, removeItem() {} });
  const win = { innerWidth: w, innerHeight: h, location: { search: '', hash }, localStorage: store({ 'sabaii.frame': off }), sessionStorage: store({ 'sabaii-noframe': bail }), navigator: { userAgent: '', maxTouchPoints: 0 }, screen: { width: 1920, height: 1080 }, setTimeout() {},
    matchMedia: q => ({ matches: /hover: hover/.test(q) && fine, addEventListener() {} }),
    document: { documentElement: { classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)) }, dataset: {} }, getElementById: () => null, querySelector: () => null, write: t => wrote.push(t), createElement: () => ({}), head: { appendChild: e => { if (e.src) added.push(e.src); } } } };
  win.window = win; win.self = win; win.top = inside ? {} : win; if (native) win.Capacitor = {};
  vm.runInNewContext(read('src/arrive.js'), win); return cls.has('dv-on') && wrote.length === 1 && added[0] === 'src/frame.js';
}
test('a computer with a wide enough window gets the device frame', () => { assert.equal(framed(), true); assert.equal(framed({ w: 846, h: 936 }), true); });
test('phones, tablets, narrow windows, the app inside the frame, the widget page and the native app do not', () => {
  for (const o of [{ fine: false }, { w: 640 }, { h: 500 }, { inside: true }, { off: 'off' }, { bail: '1' }, { hash: '#/widget?app=0' }, { native: true }]) assert.equal(framed(o), false, JSON.stringify(o));
});
test('only our own site may put the app in a frame, the frame file works offline, and Google sign-in leaves the frame', () => {
  const v = JSON.parse(read('vercel.json')).headers, csp = v.flatMap(x => x.headers).filter(x => x.key === 'Content-Security-Policy'), xf = v.flatMap(x => x.headers).filter(x => x.key === 'X-Frame-Options');
  for (const c of csp) assert.match(c.value, /frame-ancestors '(self|none)'(;|$)/); for (const x of xf) assert.match(x.value, /^(SAMEORIGIN|DENY)$/);
  assert.match(read('sw.js'), /'\.\/src\/frame\.js'/); assert.match(read('src/features/login.js'), /window\.top\.location\.assign/);
});
test('the calendar remembers the last picked day so the blue box can glide, and stays still when motion is reduced', () => {
  const s = read('src/features/home.js'); assert.match(s, /function calMove\(\)/); assert.match(s, /reduceMotion\.matches\) return;/);
});
test('the app reaches the top edge: every top inset goes through --safe-t, and each device sets its own', () => {
  const css = read('src/styles/app.css'); assert.equal((css.match(/env\(safe-area-inset-top/g) || []).length, 1); assert.ok((css.match(/var\(--safe-t\)/g) || []).length > 70);
  for (const k of ['ios', 'android', 'tablet']) { assert.match(css, new RegExp(`html\\[data-dv="${k}"\\] \\{ --safe-t: \\d+px`)); assert.match(read('src/frame.js'), new RegExp(`${k}: \\{ w: \\d+, h: \\d+`)); }
  assert.match(read('src/features/me.js'), /ios: tr`ไอโฟน`, android: tr`แอนดรอยด์`, tablet: tr`ไอแพด`/);
});
test('the sample iPad always lies on its side and the side menu runs the full height', () => {
  assert.match(read('src/frame.js'), /k === 'tablet'\) \{ w = S\.h; h = S\.w; dev\.setAttribute\('data-land', ''\); \}/);
  assert.match(read('src/styles/app.css'), /--nav-h: calc\(100dvh - var\(--safe-t\) - var\(--safe-b\) - 28px\)/);
});
