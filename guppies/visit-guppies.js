// Visiting guppies (Amy, 2026-12-18): the fish on the case-study pages.
//
// The case studies have no fish tank. The guppies only show up here for the chat (js/fish-chat.js):
// when a chat is open, the fish you're talking to arrives and swims over the chat window, the same way it
// does on the homepage. It either swims in from the side of the screen or hops off the top nav and dives
// in (picked at random). Closing the chat, or switching fish, sends it swimming off the side again.
//
// Same fish as the homepage (guppies/fish/, a snapshot of the Grub Guppies game) and the same API on
// window.__guppies, so js/fish-chat.js works the same on every page. The world here is the viewport:
// the chat window is fixed, so the fish don't need to scroll with the page.

import * as THREE from 'three';
import { makeFish } from './fish/fishFactory.js';
import { applyBodyWave } from './fish/fishAnimation.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const PX = 100;                                                      // pixels per world unit
const root = document.documentElement;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const canvas = renderer.domElement;
canvas.className = 'hero-fish';                                      // same layer rules as the homepage fish
canvas.setAttribute('aria-hidden', 'true');
document.body.append(canvas);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -50, 50);
camera.position.z = 10;
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const key = new THREE.DirectionalLight(0xffffff, 1.0); key.position.set(5, 10, 7); scene.add(key);
const rim = new THREE.DirectionalLight(0x9b8cff, 0.9); rim.position.set(-6, 3, -5); scene.add(rim);
const fill = new THREE.DirectionalLight(0xff8fd8, 0.25); fill.position.set(4, -6, 6); scene.add(fill);

const defs = [
  { name: 'Ecco', fish: makeFish({ bodyColor: 0xf2f6fa, tailColor: 0x6bd5e3, gillColor: 0x150d08 }), speed: 0.32, waveFreq: 0.72, waveAmp: 0.14, wavePhase: 0 },
  { name: 'Bobshoe', fish: makeFish({ bodyColor: 0x3a3f48, tailColor: 0xd44a2c, gillColor: 0x8a6f50 }), speed: 0.38, waveFreq: 0.80, waveAmp: 0.15, wavePhase: Math.PI },
];
const swimmers = defs.map(def => {
  const s = new THREE.Group();
  def.fish.rotation.y = -Math.PI / 2;
  s.add(def.fish);
  s.userData = { ...def, dir: new THREE.Vector3(1, 0, 0), cur: def.speed, hunger: 0, roll: 0, lastHeading: 0,
    yPhase: Math.random() * 6.28, mode: 'off' };                     // off | dive | chat | leave
  s.visible = false;
  scene.add(s);
  return s;
});

// ─── Bubbles (the homepage's pixel bubbles, simplified) ──────────────────────────
const CELL = 3;
const bubbleGeo = new THREE.PlaneGeometry(1, 1);
const bubbleVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const bubbleFrag = `
  uniform float uN, uPop; varying vec2 vUv;
  void main(){
    vec2 c = floor(vUv * uN) + .5 - uN * .5;
    float R = uN * .5, a = 0.; vec3 col = vec3(.72, .93, 1.);
    if (uPop < 0.) {
      float d = length(c);
      if (d > R - .3) discard;
      a = d > R - 1.3 ? .9 : .13;
      vec2 h = vec2(-R * .42, R * .42);
      if (abs(c.x - h.x) < .6 && abs(c.y - h.y) < .6) { a = 1.; col = vec3(1.); }
    } else {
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
function addBubble(x, y, z, delay, rise = 1) {
  const n = [4, 4, 6, 6, 8][Math.random() * 5 | 0];
  const b = new THREE.Mesh(bubbleGeo, new THREE.ShaderMaterial({
    uniforms: { uN: { value: n }, uPop: { value: -1 } },
    vertexShader: bubbleVert, fragmentShader: bubbleFrag, transparent: true, depthWrite: false }));
  b.scale.setScalar(n * CELL / PX); b.visible = false;
  b.userData = { delay, n, x, y, z: z + .05, vy: .26 + Math.random() * .2, pop: -1, popY: y + (.35 + Math.random() * 1.2) * rise };
  b.position.set(snap(x), snap(y), z + .05);
  scene.add(b); bubbles.push(b);
  while (bubbles.length > 30) removeBubble(bubbles[0]);
}
function removeBubble(b) { scene.remove(b); b.material.dispose(); bubbles.splice(bubbles.indexOf(b), 1); }
function exhale(s, n) {
  const d = s.userData, k = .5 * s.scale.x;
  const x = s.position.x + d.dir.x * k, y = s.position.y + d.dir.y * k + .04, z = s.position.z;
  for (let i = 0; i < n; i++) addBubble(x + (Math.random() - .5) * .06, y, z, i * (.2 + Math.random() * .25));
}
function stepBubbles(dt) {
  for (const b of [...bubbles]) {
    const u = b.userData, m = b.material.uniforms;
    if (u.delay > 0) { u.delay -= dt; continue; }
    b.visible = true;
    if (u.pop < 0) {
      u.y += u.vy * dt;
      b.position.set(snap(u.x), snap(u.y), u.z);
      if (u.y >= u.popY) { u.pop = 0; m.uN.value = u.n * 2; b.scale.setScalar(u.n * 2 * CELL / PX); }
    } else {
      u.pop += dt / .24;
      m.uPop.value = u.pop;
      if (u.pop >= 1) removeBubble(b);
    }
  }
}

// ─── Layout ─────────────────────────────────────────────────────────────────
let W = 0, H = 0, fishScale = 1, enabled = true;
const header = document.querySelector('header.top');
const navBottom = () => { const r = header && header.getBoundingClientRect(); return r && r.bottom > 0 ? r.bottom : 0; };
function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  camera.left = 0; camera.right = W / PX; camera.top = 0; camera.bottom = -H / PX;
  camera.updateProjectionMatrix();
  fishScale = THREE.MathUtils.clamp(W / 1050, .62, 1.05);
  enabled = W >= 300;
  canvas.style.display = enabled ? '' : 'none';
}
resize();

// ─── Chat ───────────────────────────────────────────────────────────────────
let chatFish = -1, chatRect = null;
const GRAV = 6;
function chatGoal(s, t, out) {
  const d = s.userData, r = chatRect();
  if (!d.cf || t > d.retargetAt) {
    d.cf = [Math.random(), Math.random(), (Math.random() - .5) * .6];
    d.retargetAt = t + 2.5 + Math.random() * 3;
  }
  const gx = r.left + 80 + d.cf[0] * Math.max(0, r.width - 160);
  const gy = r.top - 26 + d.cf[1] * 64;                                // straddles the panel's top edge
  return out.set(gx / PX, -gy / PX, d.cf[2]);
}
const _goal = new THREE.Vector3(), _v = new THREE.Vector3(), _ax = new THREE.Vector3(), _q = new THREE.Quaternion(), _look = new THREE.Vector3();

// Arriving: half the time from the side of the screen, half the time off the top nav with a little hop.
function arrive(s) {
  const d = s.userData, t = performance.now() / 1000;
  d.cf = null; d.retargetAt = 0; d.hunger = 1; d.roll = 0;
  s.scale.setScalar(Math.min(fishScale, 1.05));
  s.visible = true;
  const goal = chatGoal(s, t, _goal);
  if (reduced.matches) { s.position.copy(goal); d.dir.set(-1, 0, 0); d.mode = 'chat'; return; }
  if (Math.random() < .5) {
    // Swim in from the side: the nearer edge to the chat window, or the far one now and then.
    const fromRight = Math.random() < .7 ? goal.x > W / PX / 2 : goal.x <= W / PX / 2;
    s.position.set(fromRight ? W / PX + 1.6 : -1.6, goal.y + .4 + Math.random() * .8, 0);
    d.dir.set(fromRight ? -1 : 1, -.1, 0).normalize();
    d.cur = d.speed * 3; d.mode = 'chat';
  } else {
    // Jump in from the top nav: start on the nav's bottom edge, hop up a little, and dive into the water.
    const nb = navBottom();
    const x = THREE.MathUtils.clamp(goal.x + (Math.random() < .5 ? -1 : 1) * (1.5 + Math.random() * 1.5), .8, W / PX - .8);
    s.position.set(x, -(nb - 8) / PX, .2);
    const vx = THREE.MathUtils.clamp((goal.x - x) * .45, -1.4, 1.4);
    d.jump = { vx: vx || .4, vy: 1.6, entered: false, waterY: -(nb + 4) / PX };
    d.dir.set(d.jump.vx, d.jump.vy, 0).normalize();
    d.mode = 'dive';
  }
}

function stepDive(s, t, dt) {
  const d = s.userData, j = d.jump;
  j.vy -= GRAV * dt;
  s.position.x += j.vx * dt; s.position.y += j.vy * dt;
  d.dir.set(j.vx, j.vy, 0).normalize();
  if (!j.entered && j.vy < 0 && s.position.y < j.waterY) {             // breaks the water under the nav: a burst of bubbles
    j.entered = true;
    for (let i = 0; i < 6; i++) addBubble(s.position.x + (Math.random() - .5) * .5, s.position.y - .1 - Math.random() * .2, .3, i * .05, .5);
  }
  if (j.entered && s.position.y < j.waterY - 1.1) {                    // deep enough: swim on to the chat window
    d.jump = null; d.mode = 'chat'; d.cur = d.speed * 3; d.hunger = 1; d.nextBubble = t + .8;
  }
  _look.copy(s.position).add(d.dir); s.lookAt(_look);
  applyBodyWave(s.children[0], t + d.wavePhase, d.waveFreq, d.waveAmp * 1.6);
}

function step(s, t, dt) {
  const d = s.userData;
  if (d.mode === 'off') return;
  if (d.mode === 'dive') { stepDive(s, t, dt); return; }
  let goal, rush;
  if (d.mode === 'chat' && chatRect) {
    goal = chatGoal(s, t, _goal);
    d.far = s.position.distanceTo(goal);
    if (d.far < .25) d.retargetAt = 0;
    rush = THREE.MathUtils.clamp((d.far - .4) / 2, 0, 1);
  } else {
    // Leaving: swim off the nearer side of the screen.
    if (d.exitX === undefined) d.exitX = s.position.x > W / PX / 2 ? W / PX + 2.4 : -2.4;
    goal = _goal.set(d.exitX, s.position.y + .3, 0);
    d.far = 3; rush = .8;
    if (s.position.x > W / PX + 1.8 || s.position.x < -1.8 || reduced.matches) {
      s.visible = false; d.mode = 'off'; d.exitX = undefined; return;
    }
  }
  d.hunger += (rush - d.hunger) * Math.min(1, dt * (rush ? 3 : .8));
  _v.copy(goal).sub(s.position).normalize();
  for (const o of swimmers) if (o !== s && o.visible) {
    const away = _ax.copy(s.position).sub(o.position), dist = away.length();
    if (dist > .001 && dist < 1.6) _v.addScaledVector(away.divideScalar(dist), (1.6 - dist) / 1.6 * 1.5);
  }
  _v.y *= .6; _v.normalize();
  const ang = Math.acos(THREE.MathUtils.clamp(d.dir.dot(_v), -1, 1));
  if (ang > 1e-4) {
    _ax.crossVectors(d.dir, _v); if (_ax.lengthSq() < 1e-8) _ax.set(0, 1, 0); _ax.normalize();
    const rate = (.45 + ang / Math.PI * .9) * (1 + d.hunger * 2.2);
    _q.setFromAxisAngle(_ax, Math.min(ang, rate * dt));
    d.dir.applyQuaternion(_q).normalize();
  }
  const tilt = .72;                                                    // never straight up/down: keep a profile
  if (Math.abs(d.dir.y) > tilt) {
    const h = Math.hypot(d.dir.x, d.dir.z), k = Math.sqrt(1 - tilt * tilt);
    if (h < 1e-3) d.dir.x = 1; else { d.dir.x *= k / h; d.dir.z *= k / h; }
    d.dir.y = Math.sign(d.dir.y) * tilt; d.dir.normalize();
  }
  const catchUp = Math.min(8, Math.max(0, (d.far || 0) - 1) * 1.3);
  d.cur += (d.speed * (1 + d.hunger * 2.6) + catchUp - d.cur) * Math.min(1, dt * 2);
  s.position.addScaledVector(d.dir, d.cur * dt);
  s.position.y += Math.sin(t * .4 + d.yPhase) * .04 * dt;
  s.position.z = THREE.MathUtils.clamp(s.position.z, -1.2, 1.2);
  s.scale.setScalar(THREE.MathUtils.lerp(s.scale.x, Math.min(fishScale, 1.05), Math.min(1, dt * 1.5)));
  _look.copy(s.position).add(d.dir); s.lookAt(_look);
  const heading = Math.atan2(d.dir.z, d.dir.x);
  let dh = heading - d.lastHeading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
  d.lastHeading = heading;
  d.roll += (THREE.MathUtils.clamp(-dh / Math.max(dt, 1e-6) * .18, -.4, .4) - d.roll) * Math.min(1, dt * 3);
  s.rotateZ(d.roll);
  applyBodyWave(s.children[0], t + d.wavePhase, d.waveFreq, d.waveAmp * (1 + d.hunger * .5));
  if (d.nextBubble === undefined) d.nextBubble = t + 2 + Math.random() * 4;
  if (t > d.nextBubble) { exhale(s, 1 + (Math.random() * 3 | 0)); d.nextBubble = t + 4 + Math.random() * 7; }
}

function chatWith(i, rectFn) {
  if (chatFish >= 0 && chatFish !== i) chatEnd();
  chatRect = rectFn;
  if (chatFish === i) return;
  chatFish = i;
  const s = swimmers[i], d = s.userData;
  if (d.mode === 'off') arrive(s);
  else { d.mode = 'chat'; d.exitX = undefined; d.cf = null; d.retargetAt = 0; }   // was leaving: turn back
  root.classList.add('fish-on-chat'); wake();
}
function chatEnd() {
  if (chatFish < 0) return;
  const s = swimmers[chatFish], d = s.userData;
  if (d.mode === 'dive') { d.jump = null; }
  d.mode = 'leave'; d.exitX = undefined;
  says[chatFish].classList.remove('on');
  chatFish = -1; chatRect = null;
  wake();
}

// ─── Thought bubbles (same as the homepage) ─────────────────────────────────
const says = swimmers.map(() => {
  const el = document.createElement('div');
  el.className = 'fish-say'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="say-box"></span>';
  document.body.append(el); return el;
});
const sayingUntil = [0, 0];
function onScreen(s) {
  const y = -s.position.y * PX, x = s.position.x * PX;
  return enabled && s.visible && s.userData.mode === 'chat' && y > 90 && y < H - 20 && x > 20 && x < W - 20;
}
function placeSays() {
  const now = performance.now();
  swimmers.forEach((s, i) => {
    const el = says[i];
    if (!el.classList.contains('on')) return;
    if (now > sayingUntil[i] || !onScreen(s)) { el.classList.remove('on'); return; }
    const w = el.offsetWidth, h = el.offsetHeight;
    const x = THREE.MathUtils.clamp(s.position.x * PX, w / 2 + 8, W - w / 2 - 8);
    const y = Math.max(72, -s.position.y * PX - 46 * s.scale.x - 22 - h);
    el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y)}px)`;
  });
}
function say(i, text, ms = 4200) {
  if (!onScreen(swimmers[i])) return false;
  says[i].firstChild.textContent = text;
  sayingUntil[i] = performance.now() + ms;
  says[i].classList.add('on'); placeSays(); wake();
  setTimeout(placeSays, ms + 50);
  return true;
}

// ─── Clicking a fish (it's already chatting, but it brings the chat forward) ─────────
function fishAt(ev) {
  if (!enabled || !root.classList.contains('fish-chat-on') || !ev || ev.clientX === undefined) return -1;
  let best = -1, bd = 1;
  swimmers.forEach((s, i) => {
    if (!s.visible) return;
    const k = s.scale.x, x = s.position.x * PX, y = -s.position.y * PX;
    const dd = ((ev.clientX - x) / (78 * k)) ** 2 + ((ev.clientY - y) / (40 * k)) ** 2;
    if (dd < bd) { bd = dd; best = i; }
  });
  return best;
}
const chatSkip = 'a, button, input, textarea, select, label, .fish-chat';
document.addEventListener('click', ev => {
  if (ev.target.closest && ev.target.closest(chatSkip)) return;
  const i = fishAt(ev);
  if (i < 0) return;
  ev.preventDefault(); ev.stopPropagation();
  dispatchEvent(new CustomEvent('guppy:click', { detail: { fish: i, name: swimmers[i].userData.name } }));
}, true);
addEventListener('pointermove', ev => {
  if (ev.pointerType && ev.pointerType !== 'mouse') return;
  const on = !(ev.target.closest && ev.target.closest(chatSkip)) && fishAt(ev) >= 0;
  if (on !== root.classList.contains('over-fish')) root.classList.toggle('over-fish', on);
}, { passive: true });

// Faint wakes in the page's particle field (js/field.js), like on the homepage.
function publishTrail() {
  window.__guppyTrail = enabled && !reduced.matches ? swimmers.filter(s => s.visible && s.userData.mode !== 'dive').map(s => {
    const dx = s.userData.dir.x, dy = -s.userData.dir.y, m = Math.hypot(dx, dy) || 1;
    return { x: s.position.x * PX, y: -s.position.y * PX, ux: dx / m, uy: dy / m, scale: s.scale.x, side: Math.min(1, m) };
  }) : [];
  if (window.__guppyTrail.length && window.__wakeField) window.__wakeField();
}

let last = performance.now(), raf = 0;
function frame(now) {
  raf = 0;
  const dt = reduced.matches ? 0 : Math.min((now - last) / 1000, .05); last = now;
  const t = now / 1000;
  if (reduced.matches && chatFish >= 0 && chatRect) swimmers[chatFish].position.copy(chatGoal(swimmers[chatFish], 0, _goal));
  stepBubbles(dt);
  for (const s of swimmers) step(s, t, dt);
  publishTrail();
  renderer.render(scene, camera);
  placeSays();
  const anyFish = swimmers.some(s => s.visible);
  if (!anyFish) root.classList.remove('fish-on-chat');
  if (!anyFish && !bubbles.length) return;
  if (!document.hidden && enabled) raf = requestAnimationFrame(frame);
}
function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

addEventListener('resize', () => { resize(); wake(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

window.__guppies = {
  chatWith, chatEnd,
  say: (i, text, ms) => say(i, text, ms),
  names: swimmers.map(s => s.userData.name),
  onScreen: i => onScreen(swimmers[i]),
  visiting: true,
};
dispatchEvent(new Event('guppies:ready'));
