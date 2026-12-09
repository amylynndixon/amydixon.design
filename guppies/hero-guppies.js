// Hero guppies — Amy's two Grub Guppies adults drifting through the iridescent wash,
// with click-to-feed. (Hornwort was tried 2026-12-08 and removed; see git history.)
//
// The fish themselves (geometry, materials, body wave, fins, mouth) are a snapshot of
// ~/grub-guppies/src/fish taken 2026-12-08, copied rather than linked so the portfolio
// can never be broken by game-side changes. Swim behaviour and feeding are new.
//
// Layering (see .hero-fish in the page CSS): in front of the colour wash, behind the
// straight dark text column, so a fish that wanders left fades into the dark rather
// than crossing the words. Fish positions are published to window.__guppyTrail so the
// page's particle field can draw their faint wakes.

import * as THREE from 'three';
import { makeFish } from './fish/fishFactory.js';
import { applyBodyWave } from './fish/fishAnimation.js';
import { MOUTH_CYCLE_PERIOD } from './config/constants.js';

const hero = document.querySelector('.hero');
const copy = document.querySelector('.hero-copy');
const pond = document.querySelector('.hero-pond');
if (hero && copy) init();

function init() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const PX = 100;                     // pixels per world unit (fish ≈ 1.43 units ≈ 143px long)

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'hero-fish';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);   // above page content (so fish can swim over the case-study cards), below the nav

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -50, 50);
  camera.position.z = 10;

  // The game's three-light rig, with the rim pushed toward the palette's violet so the
  // charcoal fish still separates from the navy, plus a faint orchid fill from below.
  const amb = new THREE.AmbientLight(0xffffff, 0.55); scene.add(amb);
  const key = new THREE.DirectionalLight(0xffffff, 1.0); key.position.set(5, 10, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9b8cff, 0.9); rim.position.set(-6, 3, -5); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xff8fd8, 0.25); fill.position.set(4, -6, 6); scene.add(fill);
  // Layer 1 = the fish. The main camera sees everything; the air camera (a second canvas laid over
  // the white air strip) sees only the fish, so a leaping guppy shows above the surface.
  [amb, key, rim, fill].forEach(l => l.layers.enable(1));
  camera.layers.enable(1);
  const airRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  airRenderer.setClearColor(0x000000, 0); airRenderer.outputColorSpace = THREE.SRGBColorSpace;
  const airCanvas = airRenderer.domElement;
  airCanvas.className = 'fish-air'; airCanvas.setAttribute('aria-hidden', 'true');
  document.body.append(airCanvas);
  const airCam = new THREE.OrthographicCamera(0, 1, 0, -1, -50, 50);
  airCam.position.z = 10; airCam.layers.set(1);
  let airH = 0, airDirty = false;

  // ─── Guppies ───────────────────────────────────────────────────────────────
  const defs = [
    { name: 'Platinum', fish: makeFish({ bodyColor: 0xf2f6fa, tailColor: 0x6bd5e3, gillColor: 0x150d08 }), speed: 0.32, waveFreq: 0.72, waveAmp: 0.14, wavePhase: 0 },
    { name: 'Charcoal', fish: makeFish({ bodyColor: 0x3a3f48, tailColor: 0xd44a2c, gillColor: 0x8a6f50 }), speed: 0.38, waveFreq: 0.80, waveAmp: 0.15, wavePhase: Math.PI },
  ];
  const swimmers = defs.map(def => {
    const s = new THREE.Group();
    def.fish.rotation.y = -Math.PI / 2;    // geometry +X forward → local +Z forward for lookAt()
    s.add(def.fish);
    s.userData = { ...def, dir: new THREE.Vector3(1, 0, 0), cur: def.speed, hunger: 0,
      target: null, retargetAt: 0, yPhase: Math.random() * 6.28, roll: 0, lastHeading: 0 };
    s.traverse(o => o.layers.set(1));
    scene.add(s);
    return s;
  });

  // ─── Food ──────────────────────────────────────────────────────────────────
  // Flake food: each click scatters a small pinch of thin, irregular, multi-coloured flakes
  // that flutter down slowly, rocking side to side like falling leaves.
  const FLAKE_COLORS = [0xe8503a, 0xf29a3a, 0xf5d24a, 0x7cc46a, 0xd98a5a, 0xf2e2c0, 0xe0609a];
  const flakeMats = FLAKE_COLORS.map(c => new THREE.MeshStandardMaterial({
    color: c, roughness: .6, metalness: 0, side: THREE.DoubleSide,
    emissive: new THREE.Color(c).multiplyScalar(.35), emissiveIntensity: 1 }));
  function makeFlakeGeometry() {
    const n = 5 + (Math.random() * 3 | 0), r = .045 + Math.random() * .04, shape = new THREE.Shape();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * .5, rr = r * (.6 + Math.random() * .5);
      const x = Math.cos(a) * rr * 1.3, y = Math.sin(a) * rr;   // slightly elongated
      i ? shape.lineTo(x, y) : shape.moveTo(x, y);
    }
    return new THREE.ShapeGeometry(shape);
  }
  const pellets = [];

  // ─── Bubbles ───────────────────────────────────────────────────────────────
  // Pixel-art bubbles. Every so often a fish lets out a few (and a couple after each gulp).
  // They drift straight up on a 3px grid and pop partway up in two hard frames: a ring of
  // sparkle pixels flicks outward, then is gone. Drawn in a shader from square cells, so
  // the edges stay crisp at any screen density.
  const CELL = 3;                                                      // one art pixel = 3 CSS px
  const bubbleGeo = new THREE.PlaneGeometry(1, 1);
  const bubbleVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  const bubbleFrag = `
    uniform float uN, uPop; varying vec2 vUv;
    void main(){
      vec2 c = floor(vUv * uN) + .5 - uN * .5;                         // cell centre, cells from middle
      float R = uN * .5, a = 0.; vec3 col = vec3(.72, .93, 1.);
      if (uPop < 0.) {                                                 // the bubble
        float d = length(c);
        if (d > R - .3) discard;
        a = d > R - 1.3 ? .9 : .13;                                    // one-pixel rim, faint film
        vec2 h = vec2(-R * .42, R * .42);                              // highlight, upper left
        if (abs(c.x - h.x) < .6 && abs(c.y - h.y) < .6) { a = 1.; col = vec3(1.); }
      } else {                                                         // the pop: 2 frames
        float k = uPop < .5 ? R * .45 : R * .8;
        vec2 q = abs(c);
        bool diag = abs(q.x - k) < .6 && abs(q.y - k) < .6;
        bool orth = (q.x < 1. && abs(q.y - k * 1.25) < .6) || (q.y < 1. && abs(q.x - k * 1.25) < .6);
        if (!(diag || orth)) discard;
        a = uPop < .5 ? 1. : .7; col = vec3(1.);
      }
      gl_FragColor = vec4(col, a);
    }`;
  const bubbles = [];
  const snap = v => Math.round(v * PX / CELL) * CELL / PX;
  function addBubble(x, y, z, delay) {
    const n = [4, 4, 6, 6, 8][Math.random() * 5 | 0];                  // cells across (even)
    const b = new THREE.Mesh(bubbleGeo, new THREE.ShaderMaterial({
      uniforms: { uN: { value: n }, uPop: { value: -1 } },
      vertexShader: bubbleVert, fragmentShader: bubbleFrag, transparent: true, depthWrite: false }));
    b.scale.setScalar(n * CELL / PX); b.visible = false;
    const cap = following ? y + 2.7 : box.top - .15;
    b.userData = { delay, n, x, y, z: z + .05, vy: .26 + Math.random() * .2, pop: -1,
      popY: Math.max(y + .35, Math.min(cap, y + .9 + Math.random() * 1.8)) };
    b.position.set(snap(x), snap(y), z + .05);
    scene.add(b); bubbles.push(b);
  }
  function removeBubble(b) { scene.remove(b); b.material.dispose(); bubbles.splice(bubbles.indexOf(b), 1); }
  function exhale(s, n) {
    const d = s.userData, k = .5 * s.scale.x;                          // from the mouth
    const x = s.position.x + d.dir.x * k, y = s.position.y + d.dir.y * k + .04, z = s.position.z + d.dir.z * k;
    for (let i = 0; i < n; i++) addBubble(x + (Math.random() - .5) * .06, y, z, i * (.2 + Math.random() * .25));
    while (bubbles.length > 24) removeBubble(bubbles[0]);
  }
  // Visitors can pop them: touching a bubble with the cursor (or a finger) bursts it, and a
  // bubble that rises into a resting cursor pops too.
  let ptr = null;
  const setPtr = e => { ptr = { x: e.clientX, y: e.clientY }; };
  addEventListener('pointermove', setPtr, { passive: true });
  addEventListener('pointerdown', setPtr, { passive: true });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') ptr = null; }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { ptr = null; });
  function stepBubbles(dt) {
    const o = ptr && origin(), px = ptr && ptr.x / PX, py = ptr && -(ptr.y - o.top) / PX;
    for (const b of [...bubbles]) {
      const u = b.userData, m = b.material.uniforms;
      if (u.delay > 0) { u.delay -= dt; continue; }
      b.visible = true;
      if (u.pop < 0) {
        u.y += u.vy * dt;                                              // straight up, no wobble
        b.position.set(snap(u.x), snap(u.y), u.z);
        const touched = ptr && Math.hypot(px - u.x, py - u.y) < u.n * CELL / PX / 2 + .06;
        if (u.y >= u.popY || touched) { u.pop = 0; m.uN.value = u.n * 2; b.scale.setScalar(u.n * 2 * CELL / PX); }
      } else {
        u.pop += dt / .24;
        m.uPop.value = u.pop;
        if (u.pop >= 1) removeBubble(b);
      }
    }
  }

  // ─── Layout ────────────────────────────────────────────────────────────────
  const box = { x0: 0, x1: 1, y0: 0, y1: -1, floor: -1, top: -.7, z: 1.2 };
  const mobileMQ = matchMedia('(max-width: 1080px)');
  let fishScale = 1;
  let W = 0, H = 0, enabled = true;
  // The canvas is fixed to the viewport; the world is laid out in page space, with its origin
  // 64px above the hero's top (where the canvas used to start), and the camera scrolls with
  // the page. So food and bubbles stay put on the page, and the fish can leave the hero.
  // Past the hero, on windows with side margins wide enough, the fish follow the reader:
  // Platinum down the left margin, Charcoal down the right.
  let following = false, escortOK = false, gutter = 0, escortScale = .8;
  const origin = () => ({ left: 0, top: hero.getBoundingClientRect().top - 64 });
  function updateCamera() {
    const top = origin().top / PX;
    camera.left = 0; camera.right = W / PX; camera.top = top; camera.bottom = top - H / PX;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const prev = { ...box };
    const vr = canvas.getBoundingClientRect();
    W = vr.width; H = vr.height;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    updateCamera();
    const ae = document.querySelector('.air');
    airH = ae ? ae.getBoundingClientRect().height : 0;
    airRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    airRenderer.setSize(W, Math.max(1, airH), false);
    const cr = origin(), HH = hero.getBoundingClientRect().height + 64;
    const c = copy.getBoundingClientRect();
    if (mobileMQ.matches && pond) {
      // Mobile: the guppies get their own pond below the intro, full width.
      const pr = pond.getBoundingClientRect();
      box.x0 = 30 / PX; box.x1 = (W - 30) / PX;
      box.top = -(pr.top - cr.top + 25) / PX;
      box.y0 = box.top - .2; box.y1 = -(pr.bottom - cr.top - 70) / PX;
      box.floor = -(pr.bottom - cr.top - 4) / PX;
      fishScale = THREE.MathUtils.clamp(W / 1050, .62, .99);  // phones ~.62 (unchanged), tablets up to ~.99
    } else {
      // Desktop/tablet: right of the text.
      // The fish now swim above everything but the text, so keep them clear of it.
      const right = W - 90, left = Math.min(c.right - cr.left + 20, right - 240);
      box.x0 = left / PX; box.x1 = right / PX;
      box.y0 = -(c.top - cr.top + 10) / PX; box.y1 = -(c.bottom - cr.top - 40) / PX;
      box.floor = -(HH - 30) / PX; box.top = -.7;
      // Fish shrink a little as the colour area narrows, so they don't crowd the text.
      fishScale = 1.55 * THREE.MathUtils.clamp((right - (c.right - cr.left)) / 480, .78, 1);   // Amy: +15%, then 135% of that (2026-12-09)
    }
    enabled = W >= 300;
    gutter = (W - Math.min(W, 1120)) / 2 + 28;                        // empty margin beside the content
    escortOK = !(mobileMQ.matches && pond) && gutter >= 170;
    escortScale = THREE.MathUtils.clamp((gutter - 40) / 220, .55, .85);
    canvas.style.display = enabled ? '' : 'none';
    // Window resized: carry every fish and flake to the same relative spot in the new swim
    // area, so nothing is stranded off-screen or outside the bounds after a resize.
    if (prev.x1 > prev.x0 && prev.y0 > prev.y1) {
      const remap = o => {
        const fx = THREE.MathUtils.clamp((o.position.x - prev.x0) / (prev.x1 - prev.x0), 0, 1);
        const fy = THREE.MathUtils.clamp((o.position.y - prev.y0) / (prev.y1 - prev.y0), -.2, 1.2);
        o.position.x = THREE.MathUtils.lerp(box.x0, box.x1, fx);
        o.position.y = THREE.MathUtils.lerp(box.y0, box.y1, fy);
      };
      swimmers.forEach(s => { if (s.userData.placed && s.userData.home) { remap(s); s.userData.target = null; } });
      pellets.forEach(remap);
    }
    swimmers.forEach(s => { if (!s.userData.placed) s.scale.setScalar(fishScale); });
    // Start apart: one upper-left of the colour area, one lower-right, heading opposite ways.
    [[.3, .3, 1], [.72, .7, -1]].forEach(([fx, fy, dx], i) => {
      const s = swimmers[i]; if (s.userData.placed) return;
      s.position.set(THREE.MathUtils.lerp(box.x0, box.x1, fx), THREE.MathUtils.lerp(box.y0, box.y1, fy), 0);
      s.userData.dir.set(dx, 0, (Math.random() - .5) * .4).normalize(); s.userData.placed = s.userData.home = true;
    });
  }

  // ─── Click to feed ─────────────────────────────────────────────────────────
  // Any click in the water (right of the text, not on a link) scatters a pinch of flakes there.
  function toWorld(ev) {
    const cr = origin();
    return { x: (ev.clientX - cr.left) / PX, y: -(ev.clientY - cr.top) / PX };
  }
  function inWater(ev) {
    if (!enabled || ev.target.closest('a, button, .hero-copy')) return false;
    const w = toWorld(ev);
    return w.x > box.x0 - .2 && w.x < box.x1 + .6 && w.y < box.top + .3 && w.y > box.floor;
  }
  hero.addEventListener('pointermove', ev => hero.classList.toggle('can-feed', inWater(ev)), { passive: true });
  hero.addEventListener('pointerleave', () => hero.classList.remove('can-feed'));
  hero.addEventListener('click', ev => {
    if (!inWater(ev)) return;
    const w = toWorld(ev), pinch = 4 + (Math.random() * 3 | 0);
    for (let i = 0; i < pinch; i++) {
      const m = new THREE.Mesh(makeFlakeGeometry(), flakeMats[Math.random() * flakeMats.length | 0]);
      m.position.set(w.x + (Math.random() - .5) * .35, w.y + (Math.random() - .5) * .2, (Math.random() - .5) * 1.2);
      m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      m.userData = { vy: -.035 - Math.random() * .025, wob: Math.random() * 6.28, spin: (Math.random() - .5) * .8, settled: 0 };
      scene.add(m); pellets.push(m);
    }
    while (pellets.length > 36) eat(pellets[0], null);
    wake();
  });
  function eat(p, fish) {
    scene.remove(p); p.geometry.dispose(); pellets.splice(pellets.indexOf(p), 1);
    if (fish) {  // open the mouth now: shift the gulp cycle so it starts this instant
      const f = fish.children[0];
      f.userData.mouthPhase = -(performance.now() / 1000 + fish.userData.wavePhase) % MOUTH_CYCLE_PERIOD;
      exhale(fish, 2);                                                 // a couple of bubbles after the gulp
    }
  }

  // ─── Swimming ──────────────────────────────────────────────────────────────
  const _goal = new THREE.Vector3(), _v = new THREE.Vector3(), _ax = new THREE.Vector3(), _q = new THREE.Quaternion(), _look = new THREE.Vector3(), _mouth = new THREE.Vector3();
  function pickTarget(s) {
    const d = s.userData, goRight = s.position.x < (box.x0 + box.x1) / 2;
    d.target = new THREE.Vector3(
      THREE.MathUtils.lerp(box.x0, box.x1, goRight ? .65 + Math.random() * .3 : .05 + Math.random() * .3),
      THREE.MathUtils.lerp(box.y0, box.y1, .1 + Math.random() * .8),
      (Math.random() - .5) * 2 * box.z);
  }
  function nearestPellet(s) {
    let best = null, bd = Infinity;
    for (const p of pellets) {
      if (p.position.y < reachFloor()) continue;            // sunk out of sight: not worth chasing
      const dd = s.position.distanceToSquared(p.position); if (dd < bd) { bd = dd; best = p; } }
    return best;
  }

  // ─── Going up for air ──────────────────────────────────────────────────────
  // The white strip above the nav is the air; its wavy bottom edge is the top of the tank.
  // Every minute or so (never both at once) a fish swims up, gulps at the surface, and
  // the surface ripples where it broke through.
  const airEl = document.querySelector('.air');
  const surfaceY = () => -((airEl ? airEl.getBoundingClientRect().bottom : 0) + 3 - origin().top) / PX;
  function wantsAir(s, t, food) {
    const d = s.userData;
    if (guide >= 0) return d.air = false;
    if (d.nextAir === undefined) d.nextAir = t + 20 + Math.random() * 30 + swimmers.indexOf(s) * 25;
    if (d.air) {
      if (t > d.airStart + 16) { d.air = false; d.nextAir = t + 30; }   // gave up (e.g. scrolled away)
      return d.air;
    }
    if (!airEl || (mobileMQ.matches && pond) || food || t < d.nextAir || !onScreen(s)) return false;
    if (swimmers.some(o => o !== s && o.userData.air)) { d.nextAir = t + 8; return false; }
    d.air = true; d.airStart = t; d.leap = Math.random() < .5;   // half the trips are a leap
    return true;
  }
  // The leap: out of the water on a ballistic arc, nose following the path, and back in.
  const GRAV = 6;   // floaty enough to read as a leap
  const splash = (s, power) => window.__surfaceSplash && window.__surfaceSplash(s.position.x * PX, power);
  function startJump(s, t) {
    const d = s.userData, mid = W / PX / 2;
    // Leap the way it's heading, unless that would carry it off the edge of the screen.
    const side = Math.abs(s.position.x - mid) > mid * .55 ? (s.position.x > mid ? -1 : 1) : (d.dir.x >= 0 ? 1 : -1);
    d.air = false; d.nextAir = t + 50 + Math.random() * 40;
    // Launch so the body's centre clears the surface by ~20px at the top of the arc.
    const rise = surfaceY() + .2 - s.position.y;
    d.jump = { vx: side * 1.3, vy: Math.sqrt(2 * GRAV * Math.max(.3, rise)) };
    splash(s, .6);
  }
  function stepJump(s, t, dt) {
    const d = s.userData, j = d.jump;
    j.vy -= GRAV * dt;
    s.position.x += j.vx * dt; s.position.y += j.vy * dt;
    d.dir.set(j.vx, j.vy, 0).normalize();
    if (j.vy < 0 && s.position.y < surfaceY() - .5 * s.scale.x) {       // back in: splash, dive, swim on
      splash(s, 1);
      d.jump = null; d.cur = d.speed * 2.5; d.home = false; d.target = null; d.ef = null; d.nextBubble = t + .5;
    }
    _look.copy(s.position).add(d.dir); s.lookAt(_look);
    applyBodyWave(s.children[0], t + d.wavePhase, d.waveFreq, d.waveAmp * 1.6);
  }
  function gulpAir(s, t) {
    const d = s.userData;
    d.air = false; d.home = false; d.target = null; d.ef = null;
    d.nextAir = t + 50 + Math.random() * 40;
    d.nextBubble = t + 1.2;                                              // breathes out on the way down
    const f = s.children[0];
    f.userData.mouthPhase = -(performance.now() / 1000 + d.wavePhase) % MOUTH_CYCLE_PERIOD;
    if (window.__surfaceRipple) window.__surfaceRipple(s.position.x * PX + d.dir.x * 50 * s.scale.x);
  }

  // The air strip only shows while a guppy is on screen below the nav (or on its way up for air).
  // Otherwise the nav rises and swallows it. Debounced so it doesn't flicker at the edges.
  const root = document.documentElement, header = document.querySelector('header.top');
  let airShown = true, airFlipAt = 0;
  function setAir(on) { airShown = on; airFlipAt = 0; root.classList.toggle('air-off', !on); }
  function updateAir(now) {
    if (!airEl) return;
    const navB = header ? header.getBoundingClientRect().bottom : 0, o = origin().top;
    const seen = enabled && swimmers.some(s => {
      if (s.userData.air || s.userData.jump) return true;
      const y = -s.position.y * PX + o, x = s.position.x * PX;
      return y > navB && y < H + 20 && x > -40 && x < W + 40;
    });
    if (seen === airShown) { airFlipAt = 0; return; }
    if (!airFlipAt) airFlipAt = now + (seen ? 150 : 900);
    else if (now > airFlipAt) setAir(seen);
  }

  function step(s, t, dt) {
    const d = s.userData;
    if (d.jump) { stepJump(s, t, dt); return; }
    const food = following ? null : nearestPellet(s);
    let goal, rush = 0;
    if (guide === swimmers.indexOf(s) && ptr) {
      // Case-study hover: circle the cursor over the card (an ellipse, a bit wider than tall).
      d.orb = (d.orb || 0) + dt * 1.4;
      const R = 1.15 * s.scale.x, cx = ptr.x / PX, cy = -(ptr.y - origin().top) / PX;
      goal = _goal.set(cx + Math.cos(d.orb) * R, cy + Math.sin(d.orb) * R * .55, Math.sin(d.orb) * .4);
      d.far = s.position.distanceTo(goal); rush = THREE.MathUtils.clamp((d.far - .5) / 2, 0, 1);
      d.home = false;
      if (s.position.y > camera.top + 1.2) s.position.set(goal.x, camera.top + .8, 0);
      else if (s.position.y < camera.bottom - 1.2) s.position.set(goal.x, camera.bottom - .8, 0);
      if (!guideSaid && (d.far < 1.6 || t - guideAt > 2.5) && say(guide, 'click!', 2400)) {
        guideSaid = true;
        const other = 1 - guide;
        setTimeout(() => { if (guide >= 0) say(other, 'click! click!', 2400); }, 1100);
      }
    } else if (wantsAir(s, t, food)) {
      // Head for the surface just ahead of where it is, rising steeply.
      const side = d.dir.x >= 0 ? 1 : -1;
      goal = _goal.set(THREE.MathUtils.clamp(s.position.x + side * .5, .6, W / PX - .6), surfaceY(), 0);
      rush = .45;
      _mouth.copy(s.position).addScaledVector(d.dir, .5 * s.scale.x);
      if (_mouth.y >= surfaceY() - .06) (d.leap && airShown ? startJump : gulpAir)(s, t);
    } else if (following) {
      // Escort: wander a patch of the side margin that rides along with the viewport, so as the
      // page scrolls the fish swim after it (fast when far behind, lazily once caught up).
      const right = swimmers.indexOf(s) === 1;
      const cx = (right ? W - gutter / 2 : gutter / 2) / PX, rx = Math.max(0, gutter / 2 - 75 * escortScale) / PX;
      const ay = camera.top - H * (right ? .6 : .36) / PX, ry = Math.min(1.1, H * .14 / PX);
      if (!d.ef || t > d.retargetAt) { d.ef = [Math.random() * 2 - 1, Math.random() * 2 - 1, (Math.random() - .5) * .8]; d.retargetAt = t + 3 + Math.random() * 4; }
      goal = _goal.set(cx + d.ef[0] * rx, ay + d.ef[1] * ry, d.ef[2]);
      const dist = s.position.distanceTo(goal);
      if (dist < .3) d.retargetAt = 0;
      rush = THREE.MathUtils.clamp((dist - .5) / 4, 0, .35);   // a gentle swim, not a dash
      d.home = false;
      // Fast scroll: they don't rush. A fish left more than a screen behind is brought to a spot
      // a little way off screen, then swims in at its own easy pace (Amy: "they take their time").
      const lag = H / PX + 1.5;
      if (s.position.y > camera.top + lag) s.position.set(goal.x, camera.top + 1.6, 0);
      else if (s.position.y < camera.bottom - lag) s.position.set(goal.x, camera.bottom - 1.6, 0);
      d.far = dist;
    } else if (food) goal = food.position;
    else {
      if (!d.home) {   // coming back to the hero from the margins: hurry, and enter from below the swim area
        if (s.position.y < camera.bottom - (H / PX + 1.5)) s.position.set(d.target ? d.target.x : box.x1, camera.bottom - 1.6, 0);
        if (s.position.y <= box.top && s.position.y >= reachFloor() && s.position.x >= box.x0 - .3 && s.position.x <= box.x1 + .3) d.home = true;
      }
      if (!d.target || s.position.distanceTo(d.target) < .4 || t > d.retargetAt) { pickTarget(s); d.retargetAt = t + 8 + Math.random() * 8; }
      goal = d.target;
      if (!d.home) { d.far = s.position.distanceTo(goal); rush = THREE.MathUtils.clamp((d.far - .5) / 4, 0, .35); }
    }
    const urge = food ? 1 : rush;
    d.hunger += (urge - d.hunger) * Math.min(1, dt * (urge ? 3 : .8));   // eases in/out of a dash
    _v.copy(goal).sub(s.position).normalize();
    for (const o of swimmers) if (o !== s) {
      const away = _ax.copy(s.position).sub(o.position), dist = away.length(), r = food ? .8 : 1.6;
      if (dist > .001 && dist < r) _v.addScaledVector(away.divideScalar(dist), (r - dist) / r * 1.5);
    }
    if (!food && !following && !d.air) _v.y *= .6;
    _v.normalize();
    const ang = Math.acos(THREE.MathUtils.clamp(d.dir.dot(_v), -1, 1));
    if (ang > 1e-4) {
      _ax.crossVectors(d.dir, _v); if (_ax.lengthSq() < 1e-8) _ax.set(0, 1, 0); _ax.normalize();
      const rate = (.45 + ang / Math.PI * .9) * (1 + d.hunger * 2.2);
      _q.setFromAxisAngle(_ax, Math.min(ang, rate * dt));
      d.dir.applyQuaternion(_q).normalize();
    }
    const tilt = d.air ? .9 : .72;   // steeper when rising for air
    if (Math.abs(d.dir.y) > tilt) {   // never straight up/down: keep a profile (and lookAt stable)
      const h = Math.hypot(d.dir.x, d.dir.z), k = Math.sqrt(1 - tilt * tilt);
      if (h < 1e-3) d.dir.x = 1; else { d.dir.x *= k / h; d.dir.z *= k / h; }
      d.dir.y = Math.sign(d.dir.y) * tilt; d.dir.normalize();
    }
    const isGuide = guide === swimmers.indexOf(s);
    const catchUp = d.air ? 0 : isGuide ? Math.min(8, Math.max(0, (d.far || 0) - 1) * 1.3)      // hover guide still comes when called
      : (following || (!d.home && !food)) ? Math.min(.9, Math.max(0, (d.far || 0) - 1) * .35) : 0;   // otherwise: a leisurely ~1.2 units/s at most
    d.cur += (d.speed * (1 + d.hunger * 2.6) + catchUp - d.cur) * Math.min(1, dt * 2);
    s.position.addScaledVector(d.dir, d.cur * dt);
    s.position.y += Math.sin(t * .4 + d.yPhase) * .04 * dt;
    s.position.z = THREE.MathUtils.clamp(s.position.z, -box.z, box.z);
    // In the hero, stay inside the visible band: below the nav, above the bottom edge.
    if (!following && d.home && !d.air) {
      s.position.y = THREE.MathUtils.clamp(s.position.y, reachFloor(), box.top);
      s.position.x = THREE.MathUtils.clamp(s.position.x, box.x0 - .3, box.x1 + .3);
    }
    s.scale.setScalar(THREE.MathUtils.lerp(s.scale.x, following ? Math.min(fishScale, escortScale) : fishScale, Math.min(1, dt * 1.5)));
    _look.copy(s.position).add(d.dir); s.lookAt(_look);
    const heading = Math.atan2(d.dir.z, d.dir.x);
    let dh = heading - d.lastHeading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    d.lastHeading = heading;
    d.roll += (THREE.MathUtils.clamp(-dh / Math.max(dt, 1e-6) * .18, -.4, .4) - d.roll) * Math.min(1, dt * 3);
    s.rotateZ(d.roll);
    // Tail works harder in a dash (amplitude only; changing frequency would jump the wave's phase).
    applyBodyWave(s.children[0], t + d.wavePhase, d.waveFreq, d.waveAmp * (1 + d.hunger * .5));
    if (d.nextBubble === undefined) d.nextBubble = t + 2 + Math.random() * 5;
    if (t > d.nextBubble) { exhale(s, 1 + (Math.random() * 3 | 0)); d.nextBubble = t + 4 + Math.random() * 7; }
    if (food) {
      _mouth.copy(s.position).addScaledVector(d.dir, .5 * fishScale);
      if (_mouth.distanceTo(food.position) < .28 * fishScale + .06) eat(food, s);
    }
  }

  // Lowest point a fish (or food worth chasing) should go: the bottom of the swim box,
  // well above the canvas's faded lower edge.
  const reachFloor = () => box.y1 - 0.3;

  function stepPellets(t, dt) {
    for (const p of [...pellets]) {
      const u = p.userData;
      if (u.dissolving !== undefined || p.position.y < reachFloor() - .4) {
        // Sank below the fishes' reach: drift on while shrinking away over ~2s.
        u.dissolving = (u.dissolving || 0) + dt;
        p.position.y += u.vy * .6 * dt;
        p.scale.setScalar(Math.max(0, 1 - u.dissolving / 2));
        if (u.dissolving > 2) eat(p, null);
      } else if (p.position.y > box.floor + .05) {
        // Falling-leaf flutter: sink speed pulses, the flake rocks and slides side to side.
        const rock = Math.sin(t * 1.4 + u.wob);
        p.position.y += u.vy * (.55 + .45 * Math.abs(Math.cos(t * 1.4 + u.wob))) * dt;
        p.position.x += rock * .09 * dt;
        p.rotation.z = rock * .7; p.rotation.x += u.spin * dt; p.rotation.y += u.spin * .6 * dt;
      } else if ((u.settled += dt) > 15) eat(p, null);   // uneaten food dissolves after a while
    }
  }

  // Publish fish positions (viewport pixels) for the particle field's wakes, in the hero and the margins.
  function publishTrail() {
    const oy = origin().top;   // the field is viewport-fixed: publish viewport pixels
    window.__guppyTrail = enabled && !reduced.matches ? swimmers.map(s => {
      const dx = s.userData.dir.x, dy = -s.userData.dir.y, m = Math.hypot(dx, dy) || 1;
      // side = how side-on the fish is to the viewer (1 = full profile); a fish swimming toward or
      // away from us leaves a shorter trail on screen.
      return { x: s.position.x * PX, y: -s.position.y * PX + oy, ux: dx / m, uy: dy / m, scale: fishScale, side: Math.min(1, m) };
    }) : [];
    if (window.__guppyTrail.length && window.__wakeField) window.__wakeField();
  }

  // ─── Chatter ───────────────────────────────────────────────────────────────
  // Every minute or so one guppy thinks something nice about the portfolio in a pixel-art
  // thought bubble, and the other answers once. The two exchanges alternate.
  const CHATTER = [
    [[0, 'wow, this is really good.'], [1, 'yeah, quality stuff!']],
    [[0, 'They should definitely work with her.'], [1, 'No doubt']],
  ];
  const says = swimmers.map(() => {
    const el = document.createElement('div');
    el.className = 'fish-say'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span class="say-box"></span>';
    document.body.append(el); return el;
  });
  const sayingUntil = [0, 0];
  function onScreen(s) {
    const y = -s.position.y * PX + origin().top, x = s.position.x * PX;
    return enabled && y > 90 && y < H - 20 && x > 20 && x < W - 20;
  }
  function placeSays() {
    const now = performance.now();
    swimmers.forEach((s, i) => {
      const el = says[i];
      if (!el.classList.contains('on')) return;
      if (now > sayingUntil[i] || !onScreen(s)) { el.classList.remove('on'); return; }
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = THREE.MathUtils.clamp(s.position.x * PX, w / 2 + 8, W - w / 2 - 8);
      const y = Math.max(72, -s.position.y * PX + origin().top - 46 * s.scale.x - 22 - h);
      el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y)}px)`;
    });
  }
  function say(i, text, ms = 4200) {
    if (!onScreen(swimmers[i])) return false;
    says[i].firstChild.textContent = text;
    sayingUntil[i] = performance.now() + ms;
    says[i].classList.add('on'); placeSays(); wake();
    setTimeout(placeSays, ms + 50);          // also retires it when the render loop is idle
    return true;
  }
  let exchange = 0;
  function chatter(tries = 0) {
    const [[a, first], [b, reply]] = CHATTER[exchange % CHATTER.length];
    if (!say(a, first)) {                    // speaker off screen: try again shortly
      setTimeout(() => chatter(tries + 1), tries < 10 ? 4000 : 60000); return;
    }
    exchange++;
    setTimeout(() => say(b, reply, 3600), 2600);
    setTimeout(chatter, 55000 + Math.random() * 15000);
  }
  setTimeout(chatter, 12000);

  // ─── Case-study hover ──────────────────────────────────────────────────────
  // Hovering a case-study card sends a random guppy over to circle the cursor saying "click!";
  // the other one chimes in "click! click!". Leaving the card lets it swim back.
  let guide = -1, guideAt = 0, guideSaid = false, guideCard = null, guideEndAt = 0;
  document.addEventListener('pointerover', e => {
    const card = e.target.closest && e.target.closest('.case-preview');
    if (!card || card === guideCard || e.pointerType === 'touch' || !enabled || reduced.matches) return;
    if (guideCard === null && performance.now() - guideEndAt < 600) { guideCard = card; return; }   // brief exit/re-enter: keep quiet
    guideCard = card;
    if (guide < 0) { guide = Math.random() < .5 ? 0 : 1; guideAt = performance.now() / 1000; guideSaid = false; swimmers[guide].userData.orb = Math.random() * 6.28; }
    wake();
  });
  document.addEventListener('pointerout', e => {
    if (!guideCard || (e.relatedTarget && guideCard.contains(e.relatedTarget))) return;
    guideCard = null; guideEndAt = performance.now();
    if (guide >= 0) { const d = swimmers[guide].userData; d.target = null; d.ef = null; }
    guide = -1;
  });

  let visible = true, last = performance.now(), raf = 0;
  function frame(now) {
    raf = 0;
    const dt = reduced.matches ? 0 : Math.min((now - last) / 1000, .05); last = now;
    const t = now / 1000;
    updateCamera();
    following = escortOK && hero.getBoundingClientRect().bottom < H * .35;
    stepPellets(t, dt);
    stepBubbles(dt);
    for (const s of swimmers) step(s, t, dt);
    publishTrail();
    renderer.render(scene, camera);
    if (swimmers.some(s => s.userData.jump) && airH > 0) {
      airCam.left = 0; airCam.right = W / PX; airCam.top = camera.top; airCam.bottom = camera.top - airH / PX;
      airCam.updateProjectionMatrix();
      airRenderer.render(scene, airCam); airDirty = true;
    } else if (airDirty) { airRenderer.clear(); airDirty = false; }
    placeSays();
    updateAir(now);
    if ((visible || escortOK || guide >= 0) && !document.hidden && !reduced.matches && enabled) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  new ResizeObserver(() => { resize(); wake(); }).observe(hero);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else { window.__guppyTrail = []; if (!escortOK && airEl) setAir(false); } }).observe(hero);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', () => { resize(); wake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  reduced.addEventListener('change', wake);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { resize(); wake(); });
}
