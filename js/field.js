/* Shared by the homepage and the case-study pages. */
/* Page field (original): a fine grid of particles. Near the cursor they light up and stretch
   into short strokes along the direction of travel, like iron filings combed by a magnet,
   then relax back to points. Static grid for reduced motion; slow ambient drift on touch.
   Fixed behind the whole page (not just the hero), so the effect runs all the way down;
   particles feather away around text wherever it is on screen. */
(() => {
  const canvas = document.createElement('canvas');
  canvas.className = 'page-field';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  // The sticky nav gets a dark backing once the page scrolls, which would hide the field behind it.
  // So each frame, the strip of field under the nav is copied onto a canvas inside the nav,
  // above that backing and below the links: cursor strokes, fish wakes and the dot grid carry through.
  const header = document.querySelector('header.top');
  const navCanvas = document.createElement('canvas');
  navCanvas.className = 'nav-field'; navCanvas.setAttribute('aria-hidden', 'true');
  if (header) header.prepend(navCanvas);
  const nctx = navCanvas.getContext('2d');
  function copyToNav() {
    if (!header) return;
    const r = header.getBoundingClientRect(), d = canvas.width / (W || 1);
    const w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (navCanvas.width !== w || navCanvas.height !== h) { navCanvas.width = w; navCanvas.height = h; }
    nctx.clearRect(0, 0, w, h);
    if (!header.classList.contains('scrolled') || !w || !h) return;   // unscrolled: the nav is clear, the field shows directly
    nctx.drawImage(canvas, Math.round(r.left * d), Math.round(r.top * d), w, h, 0, 0, w, h);
  }
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const GAP = 9, REACH = 130, PUSH = 5, LEN = 7, LEVELS = 10;

  let W = 0, H = 0, pts = [], frame = 0, visible = true, ink = [0,0,0], acc = [0,0,0];
  const ptr = { x: -9999, y: -9999, px: -9999, py: -9999, vx: 0, vy: 0, active: false };
  const glow = { x: -9999, y: -9999, a: 0 };
  // Iridescent ramp sampled across the field, drifting slowly, so lit strokes shimmer like oil on water.
  const IRIS = [[63,92,255],[139,61,255],[255,92,207],[255,211,107],[111,224,255],[63,92,255]];
  const HUES = 12;
  const iris = t => { t = ((t % 1) + 1) % 1 * (IRIS.length - 1); const i = t | 0, f = t - i, a = IRIS[i], b = IRIS[i + 1];
    return [a[0] + (b[0] - a[0]) * f | 0, a[1] + (b[1] - a[1]) * f | 0, a[2] + (b[2] - a[2]) * f | 0]; };
  const buckets = Array.from({ length: LEVELS * HUES }, () => []);
  let phase = 0;
  const fishPaths = [];

  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const hex = v => { v = cs.getPropertyValue(v).trim(); if (v.length === 4) v = '#' + [...v.slice(1)].map(c => c + c).join('');
      const n = parseInt(v.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    ink = hex('--ink'); acc = hex('--accent');
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pts = [];
    for (let y = (H % GAP) / 2; y < H; y += GAP)
      for (let x = (W % GAP) / 2; x < W; x += GAP)
        pts.push({ x, y, dx: 0, dy: 0, e: 0, ax: 0, ay: 0, m: 1 });
    maskText();
    readColors(); draw();
  }

  // Particles fade out behind the headline and intro (feathered), but stay live everywhere else.
  const FEATHER = 36;
  const TEXT = 'h1, .lede, h2, h3, main p, main li, .pull, figcaption, .eyebrow, .mark, nav';
  function maskText() {
    const boxes = [];
    for (const el of document.querySelectorAll(TEXT)) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -FEATHER || r.top > H + FEATHER || !r.width) continue;   // only what's on screen
      boxes.push({ l: r.left - 12, t: r.top - 8, r: r.right + 12, b: r.bottom + 8 });
    }
    for (const p of pts) {
      let m = 1;
      for (const b of boxes) {
        const dx = Math.max(b.l - p.x, 0, p.x - b.r), dy = Math.max(b.t - p.y, 0, p.y - b.b);
        m = Math.min(m, Math.min(1, Math.hypot(dx, dy) / FEATHER));
      }
      p.m = m;
    }
  }
  document.fonts && document.fonts.ready.then(() => { maskText(); draw(); });
  const mix = (t, a) => `rgba(${ink[0] + (acc[0] - ink[0]) * t | 0},${ink[1] + (acc[1] - ink[1]) * t | 0},${ink[2] + (acc[2] - ink[2]) * t | 0},${a})`;

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (glow.a > .01) {
      const c1 = iris(phase + glow.x / W * .5), c2 = iris(phase + .35 + glow.y / H * .3);
      const g = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, REACH * 1.7);
      g.addColorStop(0, `rgba(${c1},${.22 * glow.a})`);
      g.addColorStop(.55, `rgba(${c2},${.09 * glow.a})`);
      g.addColorStop(1, `rgba(${c2},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // Each guppy trails a few soft glows along its recent path, like the cursor's glow.
    (window.__guppyTrail || []).forEach((f, i) => {
      const h = fishPaths[i] || [], sc = f.scale || 1, c = iris(phase + f.x / W * .5);
      for (let j = 5; j < h.length; j += 5) {
        const q = h[j], r = 80 * sc, a = .08 * Math.pow(1 - j / 46, 1.8);
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
        g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g; ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
      }
    });
    // Resting particles: one batched path, faint pearl.
    buckets.forEach(b => b.length = 0);
    ctx.beginPath();
    for (const p of pts) {
      if (p.e < .03) { if (p.m > .5) ctx.rect(p.x - .6, p.y - .6, 1.2, 1.2); continue; }
      const h = ((p.x / W * .7 + p.y / H * .45 + p.e * .25) * HUES | 0) % HUES;
      buckets[Math.min(LEVELS - 1, p.e * LEVELS | 0) * HUES + h].push(p);
    }
    ctx.fillStyle = `rgba(${ink},.13)`; ctx.fill();
    // Lit particles: strokes combed along the cursor's path, batched by brightness x hue.
    ctx.lineCap = 'round';
    for (let k = 0; k < buckets.length; k++) {
      const b = buckets[k]; if (!b.length) continue;
      const t = ((k / HUES | 0) + 1) / LEVELS, c = iris(phase + (k % HUES) / HUES);
      ctx.beginPath();
      for (const p of b) {
        const x = p.x + p.dx, y = p.y + p.dy, l = .6 + LEN * p.e;
        ctx.moveTo(x - p.ax * l, y - p.ay * l); ctx.lineTo(x + p.ax * l, y + p.ay * l);
      }
      // Pearl-white core at full brightness, like the highlights in the reference.
      const w = Math.max(0, t - .7) / .3, r = c[0] + (255 - c[0]) * w * .6 | 0, g2 = c[1] + (255 - c[1]) * w * .6 | 0, b2 = c[2] + (255 - c[2]) * w * .6 | 0;
      ctx.lineWidth = 1 + t * .7; ctx.strokeStyle = `rgba(${r},${g2},${b2},${.25 + t * .75})`; ctx.stroke();
    }
    copyToNav();
  }

  let last = 0, lastScroll = scrollY;
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || reduced.matches) return;
    const dt = Math.min((now - last) / 16.67 || 1, 3); last = now;
    phase += dt * .0012;
    if (coarse.matches) {
      const t = now / 1000, nx = W * (.62 + .3 * Math.sin(t * .5)), ny = H * (.5 + .32 * Math.sin(t * .67 + 1));
      ptr.vx = nx - ptr.x; ptr.vy = ny - ptr.y; ptr.x = nx; ptr.y = ny; ptr.active = true;
    }
    const speed = Math.hypot(ptr.vx, ptr.vy), ux = speed ? ptr.vx / speed : 1, uy = speed ? ptr.vy / speed : 0;
    const follow = 1 - Math.exp(-dt * .22);
    glow.x += (ptr.x - glow.x) * follow; glow.y += (ptr.y - glow.y) * follow;
    glow.a += ((ptr.active ? 1 : 0) - glow.a) * (1 - Math.exp(-dt * .12));
    const rise = 1 - Math.exp(-dt * .45), fall = 1 - Math.exp(-dt * .07), spring = 1 - Math.exp(-dt * .25);
    const kick = Math.min(1, .35 + speed / 25);  // faster strokes comb harder
    // Guppy trails: each fish (published by guppies/hero-guppies.js) stirs the field too,
    // with a smaller reach and fainter strokes than the cursor, so they leave a quiet wake.
    // Guppy wakes behave like a fast-moving cursor: each fish remembers its recent path, and
    // soft cursor-style patches light the field along it, smaller and fainter further back.
    const fish = window.__guppyTrail || [], emitters = [];
    const sy = scrollY, ds = sy - lastScroll; lastScroll = sy;
    if (ds) fishPaths.forEach(h => h.forEach(q => { q.y -= ds; }));   // wakes stay put on the page
    fish.forEach((f, i) => {
      const h = (fishPaths[i] = fishPaths[i] || []), last = h[0], sc = f.scale || 1;
      if (!last || Math.hypot(f.x - last.x, f.y - last.y) > 12 * sc) h.unshift({ x: f.x, y: f.y });
      if (h.length > 46) h.length = 46;   // ~4 fish-lengths of remembered path
      const tailX = f.x - f.ux * 75 * sc, tailY = f.y - f.uy * 75 * sc;   // start behind the tail, not at the head
      const pts = [{ x: tailX, y: tailY }, ...h.slice(5)];
      const tNow = performance.now() / 1000;
      pts.forEach((q, j) => {
        // Organic fade: strong near the tail, easing out on a smooth curve, with a slow breathing
        // wobble in width and strength so the wake shimmers like disturbed water, not a stamp.
        const u = j / pts.length, fade = Math.pow(1 - u, 1.8);
        const wob = 1 + .22 * Math.sin(j * .9 - tNow * 1.7 + i * 2.1);
        const r = (REACH * .5 * sc) * (.55 + .45 * (1 - u)) * wob;
        emitters.push({ x: q.x, y: q.y, r, r2: r * r, s: .62 * fade * (.85 + .15 * wob), ux: f.ux, uy: f.uy });
      });
    });
    if (!fish.length) fishPaths.length = 0;
    let moving = coarse.matches || glow.a > .01 || fish.length > 0;
    for (const p of pts) {
      const vx = p.x - ptr.x, vy = p.y - ptr.y, d2 = vx * vx + vy * vy;
      let k = 0;
      if (ptr.active && d2 < REACH * REACH) { const d = Math.sqrt(d2); k = Math.pow(1 - d / REACH, 2) * kick;
        // Direction: mostly the cursor's travel, plus a little swirl around it.
        const sx = -vy / (d || 1), sy = vx / (d || 1);
        let ax = ux * .8 + sx * .35, ay = uy * .8 + sy * .35; const m = Math.hypot(ax, ay) || 1;
        p.ax += (ax / m - p.ax) * rise; p.ay += (ay / m - p.ay) * rise;
        p.dx += (vx / (d || 1) * PUSH * k - p.dx) * spring; p.dy += (vy / (d || 1) * PUSH * k - p.dy) * spring;
      } else { p.dx -= p.dx * spring; p.dy -= p.dy * spring; }
      for (const e of emitters) {
        // Same falloff and combing as the cursor, at points along the fish's recent path.
        const rx = p.x - e.x, ry = p.y - e.y, d2 = rx * rx + ry * ry;
        if (d2 > e.r2) continue;
        const d = Math.sqrt(d2), fk = Math.pow(1 - d / e.r, 2) * e.s;
        if (fk > k) {
          k = fk;
          const sx = -ry / (d || 1), sy = rx / (d || 1);           // a little swirl, like the cursor
          let ax = e.ux * .8 + sx * .35, ay = e.uy * .8 + sy * .35; const m = Math.hypot(ax, ay) || 1;
          p.ax += (ax / m - p.ax) * rise; p.ay += (ay / m - p.ay) * rise;
        }
      }
      k *= p.m;
      p.e += (k - p.e) * (k > p.e ? rise : fall);
      if (p.e > .03 || Math.abs(p.dx) + Math.abs(p.dy) > .05) moving = true;
    }
    ptr.vx *= .85; ptr.vy *= .85;
    draw();
    if (moving) frame = requestAnimationFrame(tick);
  }
  function wake() { if (!frame && visible && !reduced.matches) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  window.__wakeField = wake;   // the guppies call this so their trails keep the field running

  addEventListener('pointermove', ev => {
    if (ev.pointerType === 'touch') return;
    const x = ev.clientX, y = ev.clientY;
    if (ptr.active) { ptr.vx = ptr.vx * .5 + (x - ptr.x) * .5; ptr.vy = ptr.vy * .5 + (y - ptr.y) * .5; }
    ptr.x = x; ptr.y = y; ptr.active = true;
    if (glow.a < .01) { glow.x = x; glow.y = y; }
    wake();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.active = false; wake(); });
  new ResizeObserver(resize).observe(document.documentElement);
  addEventListener("resize", resize);
  // Text moves under the fixed field as the page scrolls: re-feather around it once per frame.
  let maskQueued = 0;
  addEventListener('scroll', () => { if (!maskQueued) maskQueued = requestAnimationFrame(() => { maskQueued = 0; maskText(); if (!frame) draw(); wake(); }); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  reduced.addEventListener('change', () => { resize(); wake(); });
  wake();
})();
