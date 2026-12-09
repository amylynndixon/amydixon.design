// Geometry creation only — pure shape building. No materials, no animation,
// no factories. `makeFishGeometry()` returns a BufferGeometry with five
// material groups (body, tail, dorsal, pec) and userData hooks for the
// per-frame deformer (rest positions, pec tip indices, mouth-lip apexes).
//
// Coordinate frame: +X forward (mouth), -X back (tail tip), +Y up, +Z lateral.
// The fish-factory wraps the mesh in an outer Group and applies an inner
// rotation.y = -π/2 so Three's "-Z forward" convention works for lookAt().

import * as THREE from 'three';
import {
  FISH_X_FRONT, FISH_X_BACK, FISH_LEN,
  PEDUNCLE_X, PEDUNCLE_U,
} from '../config/constants.js';

// Flowing fan/veil — narrow at attach, wide trailing curve.
// (Currently unused by the procedural mesh path; preserved for potential
// future extruded-fin variant.)
export function makeFinShape(width, height) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.04);
  s.lineTo(0, 0.04);
  s.bezierCurveTo(width * 0.3,  height * 0.55, width * 0.85,  height * 0.4, width, 0);
  s.bezierCurveTo(width * 0.85, -height * 0.4, width * 0.3, -height * 0.55, 0, -0.04);
  return s;
}

export const FIN_EXTRUDE = { depth: 0.012, bevelEnabled: false };

export function lerpSamples(samples, u) {
  if (u <= samples[0][0]) return samples[0][1];
  if (u >= samples[samples.length - 1][0]) return samples[samples.length - 1][1];
  for (let i = 1; i < samples.length; i++) {
    if (u <= samples[i][0]) {
      const a = samples[i - 1], b = samples[i];
      const f = (u - a[0]) / (b[0] - a[0]);
      return a[1] * (1 - f) + b[1] * f;
    }
  }
  return 0;
}

// Body cross-section profile — sleek elongated silhouette with a blunt
// boxy head, a shoulder hump just behind the operculum, and a moderate
// belly bulge below the spine. u_body = 0 at peduncle, 1 at mouth.
export function bodyProfileAt(u_body) {
  const top = lerpSamples([
    [0.00, 0.090],   // peduncle — thick stem
    [0.10, 0.090],   // hold thickness across the peduncle stem
    [0.25, 0.110],   // begin growing into shoulder
    [0.40, 0.132],
    [0.55, 0.150],
    [0.65, 0.158],
    [0.72, 0.165],   // shoulder hump peak
    [0.80, 0.155],
    [0.86, 0.135],
    [0.92, 0.110],
    [0.97, 0.075],
    [1.00, 0.040],   // blunt mouth — non-zero, capped by a fan
  ], u_body);
  const bottom = lerpSamples([
    [0.00, 0.090],
    [0.10, 0.092],   // hold — symmetric stem before belly bulge starts
    [0.25, 0.145],
    [0.40, 0.180],
    [0.50, 0.195],   // belly peak
    [0.60, 0.190],
    [0.72, 0.165],
    [0.82, 0.130],
    [0.90, 0.090],
    [0.96, 0.060],
    [1.00, 0.040],   // blunt mouth (matches top → flat front)
  ], u_body);
  const lateral = lerpSamples([
    [0.00, 0.038],   // peduncle — proportionally thicker laterally to keep ellipse aspect
    [0.12, 0.060],
    [0.25, 0.085],
    [0.42, 0.105],
    [0.58, 0.115],
    [0.72, 0.115],   // widest at gill area
    [0.82, 0.115],
    [0.90, 0.110],
    [0.95, 0.100],
    [1.00, 0.085],   // mouth — slightly tapered but still wide
  ], u_body);
  return [top, bottom, lateral];
}

// Tail cross-section — peduncle stem at u=1.0 down to ~0.85, then a wide
// rounded delta fan. Trailing edge (u=0) is flat with finite top/bottom
// extents; a quick chamfer between u=0 and u≈0.04 rounds the corners outward
// so the silhouette reads as a fan, not a sharp point. u_tail = 0 at trailing
// edge, 1 at peduncle.
export function tailProfileAt(u_tail) {
  const top = lerpSamples([
    [0.00, 0.180],   // trailing edge — flat with rounded corners (chamfer to peak)
    [0.04, 0.218],   // corner peak — slight outward bulge near trailing edge
    [0.15, 0.222],   // top peak
    [0.32, 0.205],
    [0.52, 0.155],
    [0.70, 0.108],
    [0.80, 0.092],   // entering peduncle stem
    [0.88, 0.090],   // stem holds at peduncle thickness
    [0.95, 0.090],
    [1.00, 0.090],   // matches body at peduncle
  ], u_tail);
  const bottom = lerpSamples([
    [0.00, 0.150],
    [0.05, 0.180],
    [0.18, 0.190],   // bottom peak (slightly less than top — natural asymmetry)
    [0.38, 0.170],
    [0.52, 0.135],
    [0.70, 0.098],
    [0.80, 0.092],
    [0.88, 0.090],
    [0.95, 0.090],
    [1.00, 0.090],
  ], u_tail);
  const lateral = lerpSamples([
    [0.00, 0.005],   // tiny non-zero — keeps cross-section vertices from collapsing onto each other
    [0.10, 0.007],
    [0.50, 0.015],
    [0.80, 0.025],
    [0.92, 0.034],
    [1.00, 0.038],   // matches body lateral at peduncle
  ], u_tail);
  return [top, bottom, lateral];
}

// Cross-section [yTop, yBottom, zExt] at u_total ∈ [0, 1] — 0 = tail tip, 1 = mouth.
export function fishCrossSection(u_total) {
  if (u_total >= PEDUNCLE_U) {
    const u_body = (u_total - PEDUNCLE_U) / (1 - PEDUNCLE_U);
    return bodyProfileAt(u_body);
  }
  const u_tail = u_total / PEDUNCLE_U;
  return tailProfileAt(u_tail);
}

// Unified fish mesh — body, tail, dorsal, and pectorals all share one buffer
// so the body wave deforms every vertex by the same wave function. Cross-
// sections are elliptical with separate top/bottom half-extents (belly bulge).
// Material groups: 0 = body, 1 = tail, 2 = dorsal, 3 = pectorals.
export function makeFishGeometry({
  tailLengthScale   = 1.0,   // < 1 compresses tail length toward peduncle (juvenile fry have stubby tails)
  dorsalScale       = 1.0,   // scales dorsal rib height and back-sweep
  pelvicScale       = 1.0,   // scales pelvic rib height and back-sweep
  pecScale          = 1.0,   // scales pectoral fin reach (xTip, yTip, zReach all relative to base)
  bodyRearSlimming  = 1.0,   // < 1 thins the body's rear half (peduncle → mid-body) and the tail; head/shoulder unchanged
} = {}) {
  // Slim factor — 1.0 at u_body >= 0.5 (head/shoulder), bodyRearSlimming at peduncle
  // and entire tail. Smoothstepped through the rear-body region to avoid kinks.
  const slimAtUBody = (u_body) => {
    if (u_body >= 0.5) return 1.0;
    if (u_body <= 0.0) return bodyRearSlimming;
    const t = u_body / 0.5;
    const s = t * t * (3 - 2 * t);
    return bodyRearSlimming + (1 - bodyRearSlimming) * s;
  };
  const slimAtU = (u) => {
    if (u < PEDUNCLE_U) return bodyRearSlimming;
    return slimAtUBody((u - PEDUNCLE_U) / (1 - PEDUNCLE_U));
  };
  const X_SEGS = 56;
  const RADIAL = 18;
  const positions = [];
  const tailIndices = [];
  const bodyIndices = [];
  const dorsalIndices = [];
  const pecIndices = [];
  const pecTipIndices = [];   // tip vertices that get the stroke animation

  // Tail-tube X compression: only the body tube's tail half is repositioned;
  // cross-section profiles still use the original u (tail shape is preserved,
  // just shorter along the swim axis).
  const tailXAt = (u) => {
    if (u >= PEDUNCLE_U) return FISH_X_BACK + u * FISH_LEN;
    const tailRange = (PEDUNCLE_X - FISH_X_BACK) * tailLengthScale;
    const newBack   = PEDUNCLE_X - tailRange;
    return newBack + (u / PEDUNCLE_U) * tailRange;
  };

  // ── Body + tail tube — asymmetric cross-sections ──────────────────────────
  for (let i = 0; i <= X_SEGS; i++) {
    const u = i / X_SEGS;
    const x = tailXAt(u);
    const slim = slimAtU(u);
    const [yTop, yBottom, zExt] = fishCrossSection(u);
    for (let j = 0; j <= RADIAL; j++) {
      const angle = (j / RADIAL) * Math.PI * 2;
      const sinA = Math.sin(angle);
      const yExt = sinA >= 0 ? yTop : yBottom;
      positions.push(x, sinA * yExt * slim, Math.cos(angle) * zExt * slim);
    }
  }

  const cols = RADIAL + 1;
  const peduncleI = Math.round(PEDUNCLE_U * X_SEGS);
  for (let i = 0; i < X_SEGS; i++) {
    const target = (i < peduncleI) ? tailIndices : bodyIndices;
    for (let j = 0; j < RADIAL; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + j + 1;
      const d = i * cols + j + 1;
      target.push(a, b, d, b, c, d);
    }
  }

  // ── Mouth — split into upper and lower lip fans so it can open ──────────
  // Each lip fan radiates from its own apex vertex, puckered slightly forward
  // of the mouth ring. With both apexes at the same y the lips are sealed
  // (a horizontal seam line); animating them apart in y opens a vertical slit.
  // Top half of the ring fans to the upper apex; bottom half to the lower.
  const mouthRingStart = X_SEGS * cols;
  const [yTopMouth, yBottomMouth] = fishCrossSection(1.0);
  const mouthCenterY = (yTopMouth - yBottomMouth) / 2;
  const LIP_PUCKER = 0.014;   // slight forward protrusion so the lips read as lips, not flat skin
  const upperLipIdx = positions.length / 3;
  positions.push(FISH_X_FRONT + LIP_PUCKER, mouthCenterY, 0);
  const lowerLipIdx = positions.length / 3;
  positions.push(FISH_X_FRONT + LIP_PUCKER, mouthCenterY, 0);
  const halfRadial = RADIAL / 2;
  for (let j = 0; j < halfRadial; j++) {           // top half ring → upper lip
    const ringA = mouthRingStart + j;
    const ringB = mouthRingStart + j + 1;
    bodyIndices.push(upperLipIdx, ringB, ringA);   // CCW from +X (outward)
  }
  for (let j = halfRadial; j < RADIAL; j++) {      // bottom half ring → lower lip
    const ringA = mouthRingStart + j;
    const ringB = mouthRingStart + j + 1;
    bodyIndices.push(lowerLipIdx, ringB, ringA);
  }

  // ── Dorsal fin — short, swept back, fans outward ─────────────────────────
  // Each rib goes from a point on the body's top to a tip in air. The tip-x
  // sits BACK from its base-x (gradual backward slope, not vertical), and
  // the tip-outline chord is wider than the base attachment chord (fans out:
  // narrow where it meets the body, broader at the free edge).
  const DORSAL_RIBS = [
    // [xBase, xTip, height_above_body_top]
    [+0.11, +0.09, 0.03],
    [+0.09, +0.05, 0.08],
    [+0.07, +0.01, 0.13],
    [+0.05, -0.03, 0.17],
    [+0.03, -0.07, 0.18],   // peak — set well back of base
    [+0.015, -0.10, 0.15],
    [+0.00, -0.13, 0.09],
    [-0.01, -0.15, 0.03],
  ];
  const dorsalStart = positions.length / 3;
  for (const [xBase, xTip, h] of DORSAL_RIBS) {
    const u_body = (xBase - PEDUNCLE_X) / (FISH_X_FRONT - PEDUNCLE_X);
    const slim = slimAtUBody(u_body);
    const top = bodyProfileAt(u_body)[0] * slim;   // attach to slimmed body surface
    const xTipScaled = xBase + (xTip - xBase) * dorsalScale;
    const hScaled    = h * dorsalScale;
    positions.push(xBase,        top * 0.92, 0);   // base — slightly inside body for clean meet
    positions.push(xTipScaled,   top + hScaled, 0);   // tip — back and up (scaled for fry proportions)
  }
  for (let i = 0; i < DORSAL_RIBS.length - 1; i++) {
    const a = dorsalStart + i * 2;
    const b = dorsalStart + i * 2 + 1;
    const c = dorsalStart + (i + 1) * 2;
    const d = dorsalStart + (i + 1) * 2 + 1;
    dorsalIndices.push(a, c, b, b, c, d);
  }

  // ── Bottom fins (pelvic) — paired sheets, dorsal-like, hanging from belly ─
  // Same rib structure as the dorsal but smaller, further back, and one on
  // each side of the underline. Each tip sits behind its base, so the fin
  // sweeps back like the dorsal.
  // Heights follow a smooth arc (parabolic-ish) and the leading/trailing ribs
  // taper to near-zero, so the silhouette has rounded edges with gradual
  // transitions instead of sharp leading/trailing corners. Back-sweep grows
  // with rib index, so the whole fin angles back like the dorsal.
  const BOTTOM_FIN_RIBS = [
    // [xBase, xTip, h]
    [+0.02, +0.00, 0.015],
    [+0.00, -0.03, 0.045],
    [-0.02, -0.06, 0.07],
    [-0.04, -0.09, 0.085],
    [-0.06, -0.12, 0.10],    // peak
    [-0.08, -0.15, 0.085],
    [-0.10, -0.18, 0.07],
    [-0.115, -0.205, 0.045],
    [-0.13, -0.23, 0.015],
  ];
  function addBottomFin(zSign) {
    const start = positions.length / 3;
    for (const [xBase, xTip, h] of BOTTOM_FIN_RIBS) {
      const u_body = (xBase - PEDUNCLE_X) / (FISH_X_FRONT - PEDUNCLE_X);
      const slim   = slimAtUBody(u_body);
      const prof   = bodyProfileAt(u_body);
      const bot    = prof[1] * slim;
      const lat    = prof[2] * slim;
      // y = -0.92·bot puts us on the lower body surface; the matching z on the
      // ellipse there is sqrt(1 - 0.92²)·lat = 0.392·lat.
      const zSurf  = zSign * lat * 0.392;
      const xTipScaled = xBase + (xTip - xBase) * pelvicScale;
      const hScaled    = h * pelvicScale;
      positions.push(xBase,         -bot * 0.92,        zSurf);   // base — on belly side
      positions.push(xTipScaled,    -(bot + hScaled),   zSurf);   // tip — back and down (scaled)
    }
    for (let i = 0; i < BOTTOM_FIN_RIBS.length - 1; i++) {
      const a = start + i * 2;
      const b = start + i * 2 + 1;
      const c = start + (i + 1) * 2;
      const d = start + (i + 1) * 2 + 1;
      dorsalIndices.push(a, b, c, b, d, c);   // share dorsal material group
    }
  }
  addBottomFin(+1);   // right side
  addBottomFin(-1);   // left side

  // ── Pectoral fins — small fan attached along a vertical line on the body ─
  // Attachment is a short Y-axis segment just behind the gill cover (single
  // xAttach). Each rib runs from a base on that vertical line to a tip out
  // in z and slightly back / down. Front (top) and back (bottom) ribs are
  // short; middle ribs reach furthest, so the tip outline fans outward.
  function addPec(zSign) {
    const xAttach = 0.20;   // attachment x — just behind the gill cover (gill ends ~0.225)
    const yC      = -0.03;  // ventro-lateral attachment — just behind the gill terminus
    // Leaf-fan shape with a rounded free edge. 11 ribs give a smooth arc:
    // rib 1 = upper-front leading edge (short), rib 4 = upper peak, rib 6 = back
    // tip (longest -x reach), rib 8-9 = lower descending, rib 11 = lower-front
    // trailing edge (short, close to body).
    const PEC_RIBS = [
      // [yBase, xTip, yTip, zReach]
      [yC + 0.020, 0.180, yC + 0.060, 0.060],   //  1 — top corner: short, near-vertical leading edge
      [yC + 0.016, 0.165, yC + 0.078, 0.090],   //  2
      [yC + 0.012, 0.145, yC + 0.090, 0.120],   //  3
      [yC + 0.008, 0.120, yC + 0.097, 0.150],   //  4 — upper peak (highest tip)
      [yC + 0.004, 0.090, yC + 0.085, 0.170],   //  5
      [yC + 0.000, 0.060, yC + 0.060, 0.180],   //  6 — back tip (longest reach, furthest -x)
      [yC - 0.004, 0.075, yC + 0.020, 0.175],   //  7
      [yC - 0.008, 0.095, yC - 0.015, 0.155],   //  8
      [yC - 0.012, 0.125, yC - 0.040, 0.115],   //  9
      [yC - 0.016, 0.155, yC - 0.052, 0.080],   // 10
      [yC - 0.020, 0.180, yC - 0.055, 0.050],   // 11 — bottom corner: short trailing edge
    ];
    // Place each rib's base on the actual elliptical body surface at (xAttach, yBase),
    // not at the equator half-width. Same projection the gill curve uses.
    const u_body  = (xAttach - PEDUNCLE_X) / (FISH_X_FRONT - PEDUNCLE_X);
    const _slim   = slimAtUBody(u_body);
    const _prof   = bodyProfileAt(u_body);
    const yTop    = _prof[0] * _slim;
    const yBottom = _prof[1] * _slim;
    const lat     = _prof[2] * _slim;
    const start = positions.length / 3;
    for (const [yBase, xTip, yTip, zReach] of PEC_RIBS) {
      const yExt  = yBase >= 0 ? yTop : yBottom;
      const ratio = Math.min(1, Math.abs(yBase) / yExt);
      const zBaseSurf = lat * Math.sqrt(1 - ratio * ratio);
      const xTipScaled   = xAttach + (xTip - xAttach) * pecScale;
      const yTipScaled   = yBase   + (yTip - yBase)   * pecScale;
      const zReachScaled = zReach * pecScale;
      positions.push(xAttach,      yBase,        zSign * zBaseSurf);                     // base on body surface
      positions.push(xTipScaled,   yTipScaled,   zSign * (zBaseSurf + zReachScaled));    // tip (scaled for fry)
      pecTipIndices.push(positions.length / 3 - 1);
    }
    for (let k = 0; k < PEC_RIBS.length - 1; k++) {
      const a = start + k * 2;
      const b = start + k * 2 + 1;
      const c = start + (k + 1) * 2;
      const d = start + (k + 1) * 2 + 1;
      if (zSign > 0) pecIndices.push(a, c, b, b, c, d);
      else           pecIndices.push(a, b, c, b, d, c);
    }
  }
  addPec(+1);  // right
  addPec(-1);  // left

  // ── Assemble ──────────────────────────────────────────────────────────────
  const allIndices = tailIndices.concat(bodyIndices, dorsalIndices, pecIndices);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(allIndices);
  let off = 0;
  geom.addGroup(off, tailIndices.length,   1); off += tailIndices.length;
  geom.addGroup(off, bodyIndices.length,   0); off += bodyIndices.length;
  geom.addGroup(off, dorsalIndices.length, 2); off += dorsalIndices.length;
  geom.addGroup(off, pecIndices.length,    3);
  geom.computeVertexNormals();
  geom.userData.pecTipIndices = pecTipIndices;
  geom.userData.upperLipIdx = upperLipIdx;
  geom.userData.lowerLipIdx = lowerLipIdx;
  return geom;
}
