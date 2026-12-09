// Fish factories — materials, vertex-color blends, gill curves, eyes, and
// (for fry) yolk sacs. Geometry creation is delegated to fishGeometry.js;
// per-frame deformation lives in fishAnimation.js.

import * as THREE from 'three';
import { FISH_X_BACK, FISH_LEN, FISH_X_FRONT, PEDUNCLE_X } from '../config/constants.js';
import { makeFishGeometry, bodyProfileAt } from './fishGeometry.js';

// Per-vertex color blend along the fish length: pure tail color across the
// tail, pure body color across the body, smooth lerp through the peduncle.
// Same window used by both adult and fry so the color silhouette reads the
// same regardless of life stage.
const BLEND_TAIL_END   = 0.32;   // u_total — pure tail below this
const BLEND_BODY_START = 0.46;   // u_total — pure body above this

function applyLengthwiseColorBlend(fishGeo, bodyColor, tailColor) {
  const _pos = fishGeo.attributes.position;
  const colorAttr = new Float32Array(_pos.count * 3);
  const _bodyCol = new THREE.Color(bodyColor);
  const _tailCol = new THREE.Color(tailColor);
  const _tmpCol = new THREE.Color();
  for (let i = 0; i < _pos.count; i++) {
    const u_total = (_pos.getX(i) - FISH_X_BACK) / FISH_LEN;
    let f;
    if (u_total <= BLEND_TAIL_END) f = 0;
    else if (u_total >= BLEND_BODY_START) f = 1;
    else f = (u_total - BLEND_TAIL_END) / (BLEND_BODY_START - BLEND_TAIL_END);
    _tmpCol.copy(_tailCol).lerp(_bodyCol, f);
    colorAttr[i * 3]     = _tmpCol.r;
    colorAttr[i * 3 + 1] = _tmpCol.g;
    colorAttr[i * 3 + 2] = _tmpCol.b;
  }
  fishGeo.setAttribute('color', new THREE.BufferAttribute(colorAttr, 3));
}

function captureRestState(body) {
  const pos = body.geometry.attributes.position;
  const restX = new Float32Array(pos.count);
  const restY = new Float32Array(pos.count);
  const restZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    restX[i] = pos.getX(i);
    restY[i] = pos.getY(i);
    restZ[i] = pos.getZ(i);
  }
  body.userData = {
    restX, restY, restZ,
    pecTipIndices: body.geometry.userData.pecTipIndices,
    upperLipIdx:   body.geometry.userData.upperLipIdx,
    lowerLipIdx:   body.geometry.userData.lowerLipIdx,
  };
}

export function makeFish({ bodyColor, tailColor, gillColor = 0x261812 }) {
  const fish = new THREE.Group();
  // Body + tail use vertex colors so the tail color blends into the peduncle.
  // Dorsal and pectorals keep explicit colors so the change stays scoped to
  // the body↔tail seam (vertexColors defaults to false on those materials).
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true,
    roughness: 0.25, metalness: 0.55,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true,
    roughness: 0.5, metalness: 0.05,
    transparent: true, opacity: 0.78, side: THREE.DoubleSide,
  });
  const dorsalMat = new THREE.MeshStandardMaterial({
    color: tailColor, roughness: 0.5, metalness: 0.05,
    transparent: true, opacity: 0.78, side: THREE.DoubleSide,
  });
  const pecMat = new THREE.MeshStandardMaterial({
    color: bodyColor, roughness: 0.6, metalness: 0.05,
    transparent: true, opacity: 0.55, side: THREE.DoubleSide,
  });

  // Body + tail + dorsal + pectorals — one continuous mesh, vertex-displaced
  // each frame. Material groups: 0=body, 1=tail, 2=dorsal, 3=pec.
  const fishGeo = makeFishGeometry();
  applyLengthwiseColorBlend(fishGeo, bodyColor, tailColor);

  const body = new THREE.Mesh(fishGeo, [bodyMat, tailMat, dorsalMat, pecMat]);
  captureRestState(body);
  fish.add(body);
  fish.userData.body = body;
  fish.userData.mouthPhase = Math.random() * 5;   // desync gulps between fish

  // Gill slit — the operculum's trailing edge. A short, gentle arc on the
  // lateral side: top sits just below the pupil and behind the eye, descends
  // with a single backward bow, terminates well above the underbelly.
  // Lives in the rigid head zone, so the body wave doesn't desync it.
  const GILL_PATH_2D = [
    [0.225,  0.025],   // top: behind eye, just below pupil
    [0.215, -0.005],
    [0.225, -0.045],
    [0.250, -0.075],   // bottom: forward of top, lower — gentle forward-leaning slit
  ];
  const gillMat = new THREE.MeshBasicMaterial({ color: gillColor });
  for (const sgn of [+1, -1]) {
    const pts = GILL_PATH_2D.map(([gx, gy]) => {
      const u_body = (gx - PEDUNCLE_X) / (FISH_X_FRONT - PEDUNCLE_X);
      const [yTop, yBottom, lat] = bodyProfileAt(u_body);
      const yExt = gy >= 0 ? yTop : yBottom;
      const ratio = Math.min(1, Math.abs(gy) / yExt);
      const zSurf = lat * Math.sqrt(1 - ratio * ratio);
      return new THREE.Vector3(gx, gy, sgn * (zSurf + 0.001));
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.0035, 6, false);
    fish.add(new THREE.Mesh(tubeGeo, gillMat));
  }

  // Eyes — proper anatomy: the pupil is an opening, not an object.
  // Outer sclera is a sphere with a circular hole at the outward-facing pole
  // (created via SphereGeometry's thetaStart leaving a polar cap missing).
  // A smaller dark sphere nested inside the sclera is visible only through
  // that hole — it reads as the recessed black pupil-window of a real eye.
  const eyeOuterMat = new THREE.MeshStandardMaterial({
    color: 0xfff2c8, roughness: 0.45, metalness: 0.15,
    side: THREE.DoubleSide,          // hole rim shows the inside lip too
  });
  // MeshBasicMaterial — pupil interior reads as a dark opening regardless of lighting.
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const SCLERA_R        = 0.060;
  const HOLE_THETA      = 0.55;       // hole half-angle (~31°)
  const PUPIL_R         = 0.048;      // small enough to stay below the hole rim once squashed
  const SCLERA_FLATTEN  = 0.25;       // squash along outward axis — thin disc, almost no dome
  const FORWARD_TILT    = 0.08;       // small forward bias (body narrows just past the eye)
  const UPWARD_TILT     = 0.20;       // tracks the body's upper-curve normal at y=0.04
  const _eyeLocalAxis = new THREE.Vector3(0, 1, 0);
  for (const sgn of [+1, -1]) {
    const eyeGroup = new THREE.Group();
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(SCLERA_R, 24, 16, 0, Math.PI * 2, HOLE_THETA, Math.PI - HOLE_THETA),
      eyeOuterMat,
    );
    eyeGroup.add(sclera);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(PUPIL_R, 18, 14), pupilMat);
    eyeGroup.add(pupil);

    // Squash the eye along its outward axis (local +Y) so the iris reads as
    // a flat disc-with-hole rather than a dome — more iris visible around the pupil.
    eyeGroup.scale.y = SCLERA_FLATTEN;

    // Orient outward axis to a target direction that matches the body's surface
    // normal at this location: small forward tilt + upward tilt + sideways sgn.
    const target = new THREE.Vector3(FORWARD_TILT, UPWARD_TILT, sgn).normalize();
    eyeGroup.quaternion.setFromUnitVectors(_eyeLocalAxis, target);

    // Eye sits at the original surface position — not pushed into the body.
    // The 0.55 outward-axis flatten alone gives the "set-in fish eye" feel
    // without inset; the disc reads as a flat iris with a centered pupil hole.
    eyeGroup.position.set(0.32, 0.04, sgn * 0.106);
    fish.add(eyeGroup);
  }

  return fish;
}

// Newborn fry — translucent silvery body with a glowing yolk sac on the belly.
// Reuses makeFishGeometry() so proportions stay guppy-shaped; replaces materials
// (translucent), eyes (oversized, single dark dot per side, no iris detail at this
// scale), and adds an emissive yolk sac. Lineage tints the tail toward one parent
// without committing the body color — newborns read primarily as "newborn."
export function makeBabyFish({ lineage = 'orange' } = {}) {
  const fish = new THREE.Group();

  const bodyColor = 0xc8d4cc;   // silvery cyan-green — newborn baseline (universal)
  const tailColor = lineage === 'orange'
    ? 0xe8a890   // faint warm pink — Fish 2 lineage hint, doubles as yolk-warmth halo
    : 0xa8d4dc;  // pale cyan       — Fish 1 lineage hint

  // Materials — same group order as adult (body, tail, dorsal, pec) but all
  // translucent. Body gets the strongest opacity so silhouette still reads.
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true,
    roughness: 0.55, metalness: 0.10,
    transparent: true, opacity: 0.55, side: THREE.DoubleSide,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true,
    roughness: 0.7, metalness: 0.02,
    transparent: true, opacity: 0.32, side: THREE.DoubleSide,
  });
  const dorsalMat = new THREE.MeshStandardMaterial({
    color: tailColor, roughness: 0.7, metalness: 0.02,
    transparent: true, opacity: 0.28, side: THREE.DoubleSide,
  });
  const pecMat = new THREE.MeshStandardMaterial({
    color: bodyColor, roughness: 0.7, metalness: 0.02,
    transparent: true, opacity: 0.25, side: THREE.DoubleSide,
  });

  // Fry proportions: stubby tail, underdeveloped fins, slimmer rear body so the
  // head reads as relatively bulky. Adjust these values if proportions drift from
  // the references (BabyGuppyCloseup, NewbornGuppyFry, BabyAndGravidFemale).
  const FRY_BODY_SLIM = 0.70;
  const fishGeo = makeFishGeometry({
    tailLengthScale:  0.55,
    dorsalScale:      0.45,
    pelvicScale:      0.45,
    pecScale:         0.55,
    bodyRearSlimming: FRY_BODY_SLIM,
  });
  applyLengthwiseColorBlend(fishGeo, bodyColor, tailColor);

  const body = new THREE.Mesh(fishGeo, [bodyMat, tailMat, dorsalMat, pecMat]);
  captureRestState(body);
  fish.add(body);
  fish.userData.body = body;
  fish.userData.mouthPhase = Math.random() * 5;
  fish.userData.skipNormals = true;   // fry lighting tolerates static normals; saves ~30× recompute/frame

  // Eyes — oversized but FLAT. The adult's sclera-with-pupil-hole construction
  // (sphere with a polar cap missing, smaller dark sphere nested behind it) at
  // larger radius and aggressive squash. The eye reads as a disc embedded in
  // the head silhouette, NOT as a protruding ball. Reference: NewbornGuppyEye.png.
  const eyeOuterMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8ec, roughness: 0.45, metalness: 0.20, side: THREE.DoubleSide,
  });
  const pupilMat   = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const SCLERA_R   = 0.115;   // ~2× adult (0.060) — eye dominates head per fry ref
  const HOLE_THETA = 0.55;    // pupil window half-angle
  const PUPIL_R    = 0.082;
  const FLATTEN    = 0.22;    // squash along outward axis — disc, not dome
  const _eyeLocalAxis = new THREE.Vector3(0, 1, 0);
  for (const sgn of [+1, -1]) {
    const eyeGroup = new THREE.Group();
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(SCLERA_R, 22, 14, 0, Math.PI * 2, HOLE_THETA, Math.PI - HOLE_THETA),
      eyeOuterMat,
    );
    eyeGroup.add(sclera);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(PUPIL_R, 18, 12), pupilMat);
    eyeGroup.add(pupil);
    eyeGroup.scale.y = FLATTEN;
    const target = new THREE.Vector3(0.08, 0.20, sgn).normalize();
    eyeGroup.quaternion.setFromUnitVectors(_eyeLocalAxis, target);
    // Sit slightly INSIDE body lat (~0.115 at this x) so the disc reads as
    // embedded in the head, not stalked out from it.
    eyeGroup.position.set(0.32, 0.045, sgn * 0.100);
    fish.add(eyeGroup);
  }

  // Yolk sac — warm emissive belly bulge, fades as the fry "absorbs" it.
  // Hooked on userData so a future Phase-4 timer can ramp emissiveIntensity → 0.
  const yolkMat = new THREE.MeshStandardMaterial({
    color: 0xffb09a,
    emissive: 0xff7a55, emissiveIntensity: 0.55,
    transparent: true, opacity: 0.88,
    roughness: 0.5, metalness: 0,
  });
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), yolkMat);
  yolk.position.set(0.08, -0.15, 0);   // under the body, just behind the gills
  yolk.scale.set(1.25, 0.85, 1.0);     // ovoid, slightly squashed vertically
  fish.add(yolk);
  fish.userData.yolk = yolk;
  fish.userData.lineage = lineage;

  return fish;
}
