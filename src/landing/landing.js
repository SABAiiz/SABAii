// SABAii landing · native scrolling, a single frame loop for visible scenes.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = motion.matches;
  const fine = matchMedia('(pointer: fine)').matches;
  root.classList.add(!reduce && 'IntersectionObserver' in window ? 'anim' : 'no-anim');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  /* ลิงก์เข้าแอป (รุ่นลิงก์ทดลองชี้ไปหน้าแอปอีกหน้า) */
  const APP = document.querySelector('meta[name="sabaii-app"]')?.content;
  if (APP) for (const a of $$('.app-link')) { a.href = APP; if (/^https?:/.test(APP)) { a.target = '_blank'; a.rel = 'noopener'; } }

  /* หัวเว็บทึบเมื่อเลื่อนพ้น */
  const top = $('#top');

  /* เผยทีละชิ้น (stagger ด้วย --i ในแต่ละกลุ่ม) */
  if (root.classList.contains('anim')) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px 28px 0px', threshold: 0 });
    $$('.rv').forEach(el => io.observe(el));
  } else $$('.rv').forEach(el => el.classList.add('in'));

  /* คำที่เปลี่ยน (หัวเรื่อง · ชื่อในมือถือ): คำเดิมหดเป็นจุดสามจุด → จุดขยายกลับเป็นคำใหม่ */
  function makeMorph(el, words, colors) {
    const mw = $('.mw', el);
    let at = 0, busy = false;
    const paint = () => { mw.textContent = words[at]; if (colors) el.style.setProperty('--c1', colors[at]); };
    // Stack all word widths in one grid cell. No forced measurement or line reflow at each change.
    for (const label of words) {
      const spacer = document.createElement('span');
      spacer.className = 'mmeas';
      spacer.setAttribute('aria-hidden', 'true');
      spacer.textContent = label;
      el.append(spacer);
    }
    paint();
    return () => {
      if (busy) return;
      busy = true;
      el.classList.add('melt');
      setTimeout(() => {
        at = (at + 1) % words.length;
        el.classList.add('form');
        paint();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          el.classList.remove('melt', 'form');
          busy = false;
        }));
      }, 420);
    };
  }
  const nextWord = makeMorph($('.morph'), ['การบ้าน', 'สอบย่อย', 'รายงาน', 'ใบงาน', 'งานกลุ่ม'], ['#0A6CF1', '#D93A30', '#0B8A5F', '#C75F0A', '#6D3FE0']);
  const word = () => { if (!reduce && !document.hidden && scrollY <= H.h * .6) nextWord(); };

  /* หน้าหลักในมือถือขยับเหมือนแอปจริง: ชื่อสลับ คุณ ⇄ you · คลื่นเสียง · พิมพ์เองทีละตัว (ประโยคแบบเดียวกับ src/features/home.js ย่อให้พอดีช่อง) */
  const TYPED = ['ไทย สอบย่อย พฤหัส', 'ฟิสิกส์ สอบ อ.หน้า', 'อังกฤษ ศัพท์ ส่งศ.', 'คณิต ใบงาน ส่งพน.'].map(t => [...t]);
  const VOICE = [.18, .32, .58, .9, .66, .4, .74, .52, .22, .1, .26, .62, 1, .78, .46, .7, .38, .16, .44, .84, .6, .34, .2];
  const lives = $$('.live').map(host => {
    const el = document.createElement('div');
    el.className = 'lv on';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span class="morph lv-name"><span class="mw"></span><span class="mdots"><i></i><i></i><i></i></span></span><span class="lv-wave">'
      + VOICE.map((a, i) => '<i style="--a:' + a + ';--vd:' + (-i / 18 * 2.4).toFixed(2) + 's"></i>').join('') + '</span><span class="lv-type"><span></span><i></i></span>';
    host.append(el);
    return { el, on: true, next: makeMorph($('.lv-name', el), ['คุณ,', 'you,']), out: $('.lv-type span', el) };
  });
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(es => es.forEach(e => { const l = lives.find(l => l.el === e.target); l.on = e.isIntersecting; l.el.classList.toggle('on', l.on); }));
    lives.forEach(l => seen.observe(l.el));
  }
  let line = 0, chars = TYPED[0].length;
  const showTyped = () => { const t = TYPED[line].slice(0, chars).join(''); for (const l of lives) if (l.out.textContent !== t) l.out.textContent = t; };
  function type() {
    if (document.hidden || !lives.some(l => l.on)) return;
    if (chars++ > TYPED[line].length + 18) { chars = 0; line = (line + 1) % TYPED.length; }
    showTyped();
  }
  const names = () => { if (!document.hidden) for (const l of lives) if (l.on) l.next(); };
  showTyped();
  let typeTimer, nameTimer, nameWait;
  let wordTimer;

  const hero = $('.hero'), heroText = $('[data-hero-text]'), scene = $('.hero .cards'), heroPhone = $('.hero-ph');
  const heroCards = $$('.hero .fc').map(el => {
    const d = +el.dataset.depth || 1;
    el.style.setProperty('--d', d);
    return { el, d };
  });
  const story = $('.story'), pin = $('.pin'), shots = $$('.screens img');
  // Load every image before the first swipe, including the ones outside the clipped screen.
  if ('IntersectionObserver' in window) {
    const preload = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      for (const img of shots) img.loading = 'eager';
      preload.disconnect();
    }, { rootMargin: '480px 0px' });
    preload.observe(story);
  }
  const belts = $$('[data-belt]').map(el => ({ el, dir: +el.dataset.belt }));
  const pain = $('.pain'), painPin = $('.pain-pin'), relief = $('.relief'), notes = $$('.pn');
  const rooms = $('.rooms'), shelfPhone = $('.shelf .phone'), tall = $('.shelf .tall');
  let H, S, P, R, X, L, travel, drop, vh, vw;
  let mx = 0, my = 0, tx = 0, ty = 0, y = scrollY;
  let frameId = 0, last = 0, step = -1, dirty = true;
  const box = el => ({ top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight });

  function measure() {
    dirty = false;
    vh = innerHeight; vw = document.documentElement.clientWidth;
    H = box(hero); S = box(story); P = box(pain); R = box(relief); X = box(rooms); L = box(shelfPhone);
    L.run = Math.max(0, tall.offsetHeight - tall.parentElement.offsetHeight);
    travel = Math.max(1, S.h - pin.offsetHeight);
    drop = R.top - P.top - painPin.offsetHeight;
    for (const c of heroCards) c.side = c.el.offsetLeft + c.el.offsetWidth / 2 < vw / 2 ? -1 : 1;
    for (const b of belts) {
      // offsetTop stays independent of our transform (the positioned parent is .relief).
      b.top = R.top + b.el.offsetTop;
      b.h = b.el.offsetHeight;
      b.shift = Math.max(0, b.el.scrollWidth - vw);
    }
  }

  function drawHero() {
    const p = clamp(y / (H.h * .85));
    scene.style.transform = 'rotateX(' + (-my * 6) + 'deg) rotateY(' + (mx * 8) + 'deg)';
    for (const { el, d, side } of heroCards) {
      const z = (d - 1) * 150 + Math.min(500, p * 610 * d);
      el.style.transform = 'translate3d(' + (side * p * 190 * d).toFixed(2) + 'px,' + (-y * .1 * d).toFixed(2) + 'px,' + z.toFixed(2) + 'px)';
      el.style.opacity = clamp(1 - (p - .45) * 2.4).toFixed(3);
    }
    heroPhone.style.transform = 'translate3d(' + (-mx * 14).toFixed(2) + 'px,' + (-y * .12).toFixed(2) + 'px,0)';
    heroText.style.transform = 'translate3d(0,' + (p * 70).toFixed(2) + 'px,0) scale(' + (1 - p * .14).toFixed(4) + ')';
    heroText.style.opacity = clamp(1 - p * 1.6).toFixed(3);
  }

  function drawPhone() {
    const p = clamp((y - S.top) / travel);
    const next = Math.min(shots.length - 1, Math.floor(p * shots.length));
    if (step !== next) {
      step = next;
      pin.dataset.step = String(step);
    }
  }

  function drawNotes() {
    // Layout owns each note's final position, including after rotation or a short-window resize.
    if (drop < 1) return;
    const p = (y - P.top) / drop;
    notes.forEach((el, i) => {
      const k = (1 - clamp((p + .14 - i * .13) / .23)) ** 2;
      el.style.transform = 'translate3d(0,' + (-k * 48).toFixed(2) + 'px,0) rotate(calc(var(--r) + ' + ((i % 2 ? -9 : 9) * k).toFixed(2) + 'deg))';
      el.style.opacity = (1 - k).toFixed(3);
    });
    const cover = clamp((y + vh - R.top) / vh);
    painPin.style.transform = 'scale(' + (1 - cover * .045).toFixed(4) + ')';
    painPin.style.opacity = (1 - cover * .38).toFixed(3);
  }

  function drawBelts() {
    for (const b of belts) {
      if (y + vh < b.top || y > b.top + b.h) continue;
      const p = clamp((y + vh - b.top - b.h * .45) / Math.max(1, vh + b.h * .1));
      const smooth = p * p * (3 - 2 * p);
      const dx = -b.shift * (b.dir < 0 ? smooth : 1 - smooth);
      b.el.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,0,0)';
    }
  }

  // หน้าคลังในมือถือ: ค้างที่หน้าปกก่อน แล้วเลื่อนจนถึงงานแถวล่างสุดก่อนมือถือพ้นจอ
  function drawLibrary() {
    const from = L.top - vh * .36, p = clamp((y - from) / Math.max(1, L.h * .62));
    tall.style.transform = 'translate3d(0,' + (-p * L.run).toFixed(2) + 'px,0)';
  }

  function updateBars() {
    const at = scrollY + 36;
    top.classList.toggle('solid', scrollY > 20);
    top.classList.toggle('on-dark', at > P.top && at < R.top);
  }

  function frame(now) {
    frameId = 0;
    if (dirty) measure();
    updateBars();
    if (reduce) {
      y = scrollY;
      drawPhone();
      return;
    }
    // Time-based damping gives the same response at 60/120 Hz. Bound the lag on fast swipes.
    const dt = last ? clamp(now - last, 1, 64) : 16;
    last = now;
    const lag = Math.min(vh * .1, 90);
    y = scrollY + clamp(y - scrollY, -lag, lag) * Math.exp(-dt / 48);
    mx += (tx - mx) * (1 - Math.exp(-dt / 100));
    my += (ty - my) * (1 - Math.exp(-dt / 100));
    if (Math.abs(y - scrollY) < .15) y = scrollY;
    if (Math.abs(mx - tx) < .0005) mx = tx;
    if (Math.abs(my - ty) < .0005) my = ty;
    if (y < H.h + lag) drawHero();
    if (y + vh > S.top - lag && y < S.top + S.h + lag) drawPhone();
    if (y + vh > P.top - lag && y < R.top + lag) drawNotes();
    if (y + vh > R.top && y < X.top) { drawBelts(); drawLibrary(); }
    if (y !== scrollY || mx !== tx || my !== ty) kick();
    else last = 0;
  }
  function kick() {
    if (!frameId) frameId = requestAnimationFrame(frame);
  }
  function resize() {
    dirty = true;
    kick();
  }
  function resetMotion() {
    reduce = motion.matches;
    clearInterval(wordTimer);
    clearInterval(typeTimer); clearInterval(nameTimer); clearTimeout(nameWait);
    if (!reduce) {
      wordTimer = setInterval(word, 3000);
      typeTimer = setInterval(type, 90);
      nameWait = setTimeout(() => { nameTimer = setInterval(names, 3000); }, 1500); // สลับคนละจังหวะกับหัวเรื่อง
    } else { line = 0; chars = TYPED[0].length; showTyped(); }
    if (reduce || matchMedia('(max-height: 600px)').matches) {
      for (const el of [painPin, ...notes]) {
        el.style.removeProperty('transform');
        el.style.removeProperty('opacity');
      }
    }
    if (reduce) {
      root.classList.replace('anim', 'no-anim');
      $$('.rv').forEach(el => el.classList.add('in'));
      for (const el of [scene, heroText, heroPhone, tall, ...heroCards.map(c => c.el), ...belts.map(b => b.el)]) {
        el.style.removeProperty('transform');
        el.style.removeProperty('opacity');
      }
    }
    resize();
  }
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', resize);
  addEventListener('load', resize);
  document.fonts?.ready.then(resize);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe($('main'));
  motion.addEventListener?.('change', resetMotion);
  matchMedia('(max-height: 600px)').addEventListener?.('change', resetMotion);
  function aim(x, y) {
    if (reduce || !S || scrollY > S.top + S.h || !Number.isFinite(x + y)) return;
    tx = clamp(x, -.5, .5);
    ty = clamp(y, -.5, .5);
    kick();
  }
  if (fine) addEventListener('pointermove', e => aim(e.clientX / vw - .5, e.clientY / vh - .5), { passive: true });
  else if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function') {
    let initial = null;
    addEventListener('deviceorientation', e => {
      if (e.gamma == null || e.beta == null) return;
      initial ??= e.beta;
      aim(e.gamma / 50, (e.beta - initial) / 50);
    }, { passive: true });
  }
  resetMotion();

  /* ลากเทียบธีมสว่าง/มืด */
  const themes = $('#themes'), slide = $('#themes input');
  const split = () => themes.style.setProperty('--p', slide.value + '%');
  slide.addEventListener('input', split);
  split(); // กลับมาหน้าเดิม เบราว์เซอร์จำค่าไว้
  // Safari บน iPhone ขยับช่องเลื่อนเฉพาะตอนแตะโดนหัวจับเล็ก ๆ → รับนิ้วเองทั้งกล่อง · ปัดขึ้นลงยังเลื่อนหน้าได้ (touch-action: pan-y)
  let grab = null;
  const follow = e => { const r = themes.getBoundingClientRect(); slide.value = clamp((e.clientX - r.left) / r.width) * 100; split(); };
  themes.addEventListener('pointerdown', e => { if (e.isPrimary && !e.button) grab = { id: e.pointerId, x: e.clientX, on: false }; });
  themes.addEventListener('pointermove', e => {
    if (grab?.id !== e.pointerId) return;
    if (!grab.on) { if (Math.abs(e.clientX - grab.x) < 5) return; grab.on = true; themes.setPointerCapture(e.pointerId); }
    follow(e);
  });
  for (const t of ['pointerup', 'pointercancel']) themes.addEventListener(t, () => { grab = null; });
  themes.addEventListener('click', e => { if (e.target !== slide) follow(e); }); // แตะเฉย ๆ = เลื่อนไปตรงนั้น

  /* แถวการ์ด: ปุ่มซ้าย/ขวา (จอกว้าง) */
  const strip = $('.strip'), arrows = $$('.arrows button');
  const ends = () => { arrows[0].disabled = strip.scrollLeft < 4; arrows[1].disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 4; };
  for (const b of arrows) b.addEventListener('click', () => strip.scrollBy({ left: b.dataset.go * 398, behavior: reduce ? 'auto' : 'smooth' }));
  strip.addEventListener('scroll', ends, { passive: true });
  addEventListener('resize', ends);
  ends();

  /* เข้าแอป: วงขาวขยายจากปุ่มจนเต็มจอ แล้วแบบสอบถามค่อย ๆ โผล่ (แท็บเดิม) */
  for (const a of $$('.app-link')) a.addEventListener('click', e => {
    if (reduce || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    const r = a.getBoundingClientRect();
    const portal = document.createElement('div');
    portal.className = 'portal';
    portal.style.setProperty('--cx', (r.left + r.width / 2).toFixed(0) + 'px'); portal.style.setProperty('--cy', (r.top + r.height / 2).toFixed(0) + 'px');
    document.body.append(portal);
    root.classList.add('leaving');
    requestAnimationFrame(() => requestAnimationFrame(() => portal.classList.add('open')));
    setTimeout(() => { location.href = a.href; }, 640);
  });
  addEventListener('pageshow', e => { if (e.persisted) { root.classList.remove('leaving'); $$('.portal').forEach(p => p.remove()); } });
})();
