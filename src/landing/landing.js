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

  /* คำที่เปลี่ยนในหัวเรื่อง: คำเดิมหดเป็นจุดสามจุด → จุดขยายกลับเป็นคำใหม่ (สีไล่ของแต่ละคำ) */
  const morph = $('.morph'), mw = $('.mw');
  const WORDS = [['การบ้าน', '#0A6CF1', '#7C4DFF'], ['สอบย่อย', '#E2453A', '#FF8A3D'], ['รายงาน', '#0E9F6E', '#0A6CF1'], ['ใบงาน', '#D9741A', '#E0457B'], ['งานกลุ่ม', '#7C4DFF', '#E0457B']];
  let wi = 0, busy = false;
  const paint = () => { morph.style.setProperty('--c1', WORDS[wi][1]); morph.style.setProperty('--c2', WORDS[wi][2]); };
  // Stack all word widths in one grid cell. No forced measurement or line reflow at each change.
  for (const [label] of WORDS) {
    const spacer = document.createElement('span');
    spacer.className = 'mmeas';
    spacer.setAttribute('aria-hidden', 'true');
    spacer.textContent = label;
    morph.append(spacer);
  }
  paint();
  function word() {
    if (busy || reduce || document.hidden || scrollY > H.h * .6) return;
    busy = true;
    morph.classList.add('melt');
    setTimeout(() => {
      wi = (wi + 1) % WORDS.length;
      morph.classList.add('form');
      mw.textContent = WORDS[wi][0];
      paint();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        morph.classList.remove('melt', 'form');
        busy = false;
      }));
    }, 950);
  }
  let wordTimer;

  const hero = $('.hero'), heroText = $('[data-hero-text]'), scene = $('.hero .cards');
  const heroCards = $$('.hero .fc').map(el => {
    const d = +el.dataset.depth || 1;
    el.style.setProperty('--d', d);
    return { el, d };
  });
  const story = $('.story'), pin = $('.pin'), phone = $('.phone'), sbar = $('.sbar i');
  // Load all three images before the first swipe, including the two outside the clipped screen.
  if ('IntersectionObserver' in window) {
    const preload = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      for (const img of $$('.scr img')) img.loading = 'eager';
      preload.disconnect();
    }, { rootMargin: '480px 0px' });
    preload.observe(story);
  }
  const chips = $$('[data-sdepth]').map(el => ({ el, d: +el.dataset.sdepth }));
  const belts = $$('[data-belt]').map(el => ({ el, dir: +el.dataset.belt }));
  const pain = $('.pain'), painPin = $('.pain-pin'), relief = $('.relief'), notes = $$('.pn');
  const features = $('.feat'), final = $('.final'), dock = $('.dock');
  let H, S, P, R, X, F, travel, drop, vh, vw;
  let mx = 0, my = 0, tx = 0, ty = 0, y = scrollY;
  let frameId = 0, last = 0, step = -1, dirty = true;
  const box = el => ({ top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight });

  function measure() {
    dirty = false;
    vh = innerHeight; vw = document.documentElement.clientWidth;
    H = box(hero); S = box(story); P = box(pain); R = box(relief); X = box(features); F = box(final);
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
      el.style.opacity = clamp(1 - (p - .3) * 2.4).toFixed(3);
    }
    heroText.style.transform = 'translate3d(0,' + (p * 70).toFixed(2) + 'px,0) scale(' + (1 - p * .14).toFixed(4) + ')';
    heroText.style.opacity = clamp(1 - p * 1.6).toFixed(3);
  }

  function drawPhone() {
    const p = clamp((y - S.top) / travel);
    const next = Math.min(2, Math.floor(p * 3));
    if (step !== next) {
      step = next;
      pin.dataset.step = String(step);
    }
    sbar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (reduce) return;
    // Ease into a face-on view for the middle screen, then reveal the opposite edge.
    const entry = clamp((S.top - y) / vh);
    const angle = -Math.cos(p * Math.PI);
    const ry = angle * 16 + mx * 8 - entry * 8;
    const rx = 2 - 3 * angle - my * 5 + entry * 10;
    phone.style.transform = 'perspective(1100px) translate3d(0,' + (entry * 72).toFixed(2) +
      'px,0) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) rotateZ(' +
      (angle * 1.6).toFixed(2) + 'deg) scale(' + (1 - entry * .1).toFixed(4) + ')';
    for (const { el, d } of chips) el.style.transform = 'translate3d(0,' + ((.5 - p) * 90 * d).toFixed(2) + 'px,0)';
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

  function updateBars() {
    const at = scrollY + 36;
    top.classList.toggle('solid', scrollY > 20);
    top.classList.toggle('on-dark', (at > P.top && at < R.top) || at > X.top);
    const show = vw > 860 && scrollY > R.top && scrollY + vh < F.top;
    if (dock.classList.contains('show') !== show) {
      dock.classList.toggle('show', show);
      dock.setAttribute('aria-hidden', String(!show));
      $('.app-link', dock).tabIndex = show ? 0 : -1;
    }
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
    if (y + vh > R.top && y < X.top) drawBelts();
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
    if (!reduce) wordTimer = setInterval(word, 4500);
    if (reduce || matchMedia('(max-height: 600px)').matches) {
      for (const el of [painPin, ...notes]) {
        el.style.removeProperty('transform');
        el.style.removeProperty('opacity');
      }
    }
    if (reduce) {
      root.classList.replace('anim', 'no-anim');
      $$('.rv').forEach(el => el.classList.add('in'));
      for (const el of [scene, heroText, phone, ...heroCards.map(c => c.el), ...chips.map(c => c.el), ...belts.map(b => b.el)]) {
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
