// Per-frame deformation. Computes the body-wave Z displacement, the
// passive pectoral-fin drift, and the mouth gulp, then writes them into
// the fish's position buffer relative to captured rest positions.
//
// Pure functions of (time, geometry, swim parameters) — no scene access,
// no behavior decisions. Called by both ambient (fishBehavior) and player
// (playerControl) swim paths.

import {
  FISH_X_FRONT, FISH_LEN,
  FLEX_POW, TAIL_AMP_GAIN, RIGID_HEAD_SP, SP_PEDUNCLE, WAVE_K,
  PEC_DRIFT_FREQ, PEC_DRIFT_X, PEC_DRIFT_Y, PEC_DRIFT_Z,
  MOUTH_OPEN_AMP, MOUTH_CYCLE_PERIOD, MOUTH_OPEN_FRACTION,
} from '../config/constants.js';

// Body wave — continuous Z displacement across the entire fish (body + tail).
// Stiffness varies as a smooth spectrum: head and skull are completely rigid,
// then flex grows through the body, peaking at the tail tip. Three regions:
// rigid head (envelope = 0), body ramp, and tail amplification past peduncle.
export function bodyWaveAt(x, t, freq, amp) {
  const sp = Math.max(0, Math.min(1, (FISH_X_FRONT - x) / FISH_LEN));
  if (sp <= RIGID_HEAD_SP) return 0;
  let envelope;
  if (sp <= SP_PEDUNCLE) {
    const ramp = (sp - RIGID_HEAD_SP) / (SP_PEDUNCLE - RIGID_HEAD_SP);
    envelope = Math.pow(ramp, FLEX_POW);
  } else {
    const tailFlex = (sp - SP_PEDUNCLE) / (1 - SP_PEDUNCLE);
    envelope = 1 + tailFlex * (TAIL_AMP_GAIN - 1);
  }
  const phase = t * freq * (Math.PI * 2) - WAVE_K * (FISH_X_FRONT - x);
  return Math.sin(phase) * amp * envelope;
}

export function mouthOpenAt(t, phase) {
  const cycle = (((t + phase) % MOUTH_CYCLE_PERIOD) + MOUTH_CYCLE_PERIOD) % MOUTH_CYCLE_PERIOD;
  const c = cycle / MOUTH_CYCLE_PERIOD;
  if (c > MOUTH_OPEN_FRACTION) return 0;
  return Math.sin((c / MOUTH_OPEN_FRACTION) * Math.PI) * MOUTH_OPEN_AMP;
}

export function applyBodyWave(fish, t, freq, amp, mouthOverride) {
  const body = fish.userData.body;
  const pos = body.geometry.attributes.position;
  const { restX, restY, restZ, pecTipIndices, upperLipIdx, lowerLipIdx } = body.userData;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, restZ[i] + bodyWaveAt(restX[i], t, freq, amp));
  }
  if (pecTipIndices && pecTipIndices.length) {
    const baseT = t * PEC_DRIFT_FREQ * Math.PI * 2;
    for (const i of pecTipIndices) {
      // Per-tip phase from rest position — neighboring ribs lag/lead so the
      // fan ripples instead of moving as one rigid blade.
      const phase = baseT + restX[i] * 11 + restY[i] * 7;
      const dx = Math.sin(phase)            * PEC_DRIFT_X;
      const dy = Math.cos(phase)            * PEC_DRIFT_Y;
      const dz = Math.sin(phase * 1.3 + 1.7) * PEC_DRIFT_Z;
      const side = restZ[i] >= 0 ? 1 : -1;   // flutter outward on the fin's own side
      pos.setX(i, restX[i] + dx);
      pos.setY(i, restY[i] + dy);
      pos.setZ(i, pos.getZ(i) + side * dz);
    }
  }
  if (upperLipIdx !== undefined) {
    const open = (mouthOverride !== undefined)
      ? mouthOverride
      : mouthOpenAt(t, fish.userData.mouthPhase || 0);
    pos.setY(upperLipIdx, restY[upperLipIdx] + open);
    pos.setY(lowerLipIdx, restY[lowerLipIdx] - open);
  }
  pos.needsUpdate = true;
  if (!fish.userData.skipNormals) body.geometry.computeVertexNormals();
}
