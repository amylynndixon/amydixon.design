// Centralized tunable simulation values. Everything here is a pure constant
// (or derived from one) — no Three.js imports, no DOM, no side effects.
// Modules that need a value should import it from here rather than
// re-declaring it locally, so a single edit retunes the whole simulation.

// ─── Tank ──────────────────────────────────────────────────────────────────
// Real 29-30 gallon aquarium: ~30L × 18H × 12W inches, ratio 2.5 : 1.5 : 1.
export const TANK = { x: 10.5, y: 6.3, z: 4.2 };

// ─── Gravel / floor ────────────────────────────────────────────────────────
export const FLOOR_Y  = -TANK.y / 2 + 0.01;
export const GRAVEL_W = TANK.x - 0.05;
export const GRAVEL_D = TANK.z - 0.05;

// Natural-habitat gravel: built up ~2 inches with undulating surface.
// Scale: 1 model unit ≈ 2.86 inches (TANK.y=6.3 maps to a real 18"-tall 30gal).
// So 2 inches ≈ 0.7 model units. Layer thickness varies 0.40–0.75.
export const GRAIN_COUNT        = 22000;
export const GRAIN_BASE_RADIUS  = 0.044;
export const GRAVEL_DEPTH_MIN   = 0.40;   // ~1.1 inches at thinnest
export const GRAVEL_DEPTH_MAX   = 0.75;   // ~2.1 inches at thickest peak

export const GRAVEL_PALETTE = [
  { color: 0xd8c8a4, weight: 30 }, // cream sand — dominant
  { color: 0xc2a878, weight: 22 }, // light tan
  { color: 0xb58e5e, weight: 14 }, // warm gold-tan
  { color: 0xe0c8b0, weight: 10 }, // pale cream-pink
  { color: 0xa8a098, weight:  8 }, // light gray
  { color: 0xebe0c8, weight:  6 }, // white-cream
  { color: 0x85603e, weight:  5 }, // warm brown
  { color: 0xc4998c, weight:  3 }, // pinkish-rose
  { color: 0x5e5040, weight:  2 }, // dark brown accent
];

// ─── Fish anatomy (procedural mesh axis: +X forward, +Y up, +Z lateral) ────
export const FISH_X_FRONT  =  0.48;   // mouth tip
export const PEDUNCLE_X    = -0.39;   // body → tail transition
export const FISH_X_BACK   = -0.95;   // tail trailing edge — shortened to ~60% of body length, fan-shaped
export const FISH_LEN      = FISH_X_FRONT - FISH_X_BACK;
export const PEDUNCLE_U    = (PEDUNCLE_X - FISH_X_BACK) / FISH_LEN;  // ≈ 0.476
export const BODY_SCALE_Y  = 0.78;
export const BODY_SCALE_Z  = 0.55;
export const BODY_SEGS     = 6;       // wave-cycle parameter (preserves wavelength across body)

// ─── Body wave ─────────────────────────────────────────────────────────────
// Continuous Z displacement across the entire fish (body + tail). Stiffness
// varies as a smooth spectrum: head and skull are completely rigid, then
// flex grows through the body, peaking at the tail tip.
export const FLEX_POW       = 1.8;   // body curve — higher = more rigid head, more concentrated body flex
export const TAIL_AMP_GAIN  = 1.9;   // tail-tip amplitude as multiple of peduncle amplitude
export const RIGID_HEAD_X   = 0.20;  // body is rigid forward of this x (sits just behind the eyes so they're never engulfed)
export const SP_PEDUNCLE    = 1 - PEDUNCLE_U;  // sp value at the body→tail transition
export const RIGID_HEAD_SP  = (FISH_X_FRONT - RIGID_HEAD_X) / FISH_LEN;
export const WAVE_K = (Math.PI * 2 * (BODY_SEGS - 1) / BODY_SEGS) / (FISH_X_FRONT - PEDUNCLE_X);

// ─── Pectoral drift (fins float in the current, they don't row) ────────────
// Slow independent oscillation, decoupled from body-wave frequency.
export const PEC_DRIFT_FREQ = 0.45;   // Hz — slow drift, independent of swim cadence
export const PEC_DRIFT_X    = 0.004;  // tiny — fin is passive, no fore-aft pump
export const PEC_DRIFT_Y    = 0.014;  // gentle vertical sway
export const PEC_DRIFT_Z    = 0.010;  // subtle outward/inward flutter

// ─── Mouth gulp ────────────────────────────────────────────────────────────
// Closed most of the time, opens briefly on a slow cycle. Upper apex moves
// +y, lower apex -y, so the lips peel apart vertically.
export const MOUTH_OPEN_AMP      = 0.020;   // peak vertical separation per lip
export const MOUTH_CYCLE_PERIOD  = 4.5;     // seconds between gulps
export const MOUTH_OPEN_FRACTION = 0.14;    // fraction of cycle the lips are open

// ─── Ambient swim behavior ─────────────────────────────────────────────────
export const AVOID_DIST     = 1.2;   // start avoiding when within this distance
export const AVOID_STRENGTH = 2.0;   // repulsion strength relative to drift unit vector

// Real guppies have limited turning authority from their tail alone; a 180°
// course change requires sustained forward motion and naturally takes a
// couple of seconds. Low rates produce ribbon-like arcing paths.
export const TURN_RATE_BASE  = 0.6;   // rad/sec (~34°/s) — gentle course correction
export const TURN_RATE_SHARP = 1.7;   // rad/sec (~97°/s) — sustained turn for big course change
export const TURN_BRAKE_MAX  = 0.10;  // up to 10% speed reduction at full pivot
export const TURN_BRAKE_POW  = 2.4;   // higher = brake stays near zero except for the sharpest turns

// ─── Player control ────────────────────────────────────────────────────────
export const PLAYER_TOP_SPEED   = 3.2;
export const PLAYER_DRIFT_SPEED = 0.4;
export const PLAYER_TURN_RATE   = 5.0;
export const PLAYER_MOUTH_HOLD  = 2.0;
export const THRUST_UP_TIME     = 1.5;   // seconds 0→1
export const THRUST_DOWN_TIME   = 1.0;   // seconds 1→0
export const SWOOP_DUR          = 0.6;   // seconds (camera swoop ease)
export const PITCH_MIN          = -1.2;  // ~ -69°
export const PITCH_MAX          =  1.2;  // ~ +69°
export const LOOK_UP_Y          = 0.35;  // player-cam look target lifted in world Y so fish sits low-foreground

// ─── Camera / view modes ───────────────────────────────────────────────────
export const ORBIT_FOV          = 50;
export const PLAYER_FOV         = 60;
export const ORBIT_MIN_DISTANCE = 1.5;   // close-up on a fish
export const ORBIT_MAX_DISTANCE = 35;    // pulled way out
export const DRAG_THRESHOLD_SQ  = 25;    // ~5px in any direction — ortho→orbit trip threshold

// ─── Fish per-instance defaults ────────────────────────────────────────────
export const BROOD_SIZE = 30;   // newborn fry count
