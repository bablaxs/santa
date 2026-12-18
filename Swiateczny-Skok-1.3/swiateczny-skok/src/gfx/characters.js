// Proceduralne postacie z hierarchicznym szkieletem i animacjami
// mieszanymi w czasie rzeczywistym (płynne przejścia między stanami).
import * as THREE from 'three';
import { Geo, solid } from './builder.js';
import { clamp, damp, lerp } from '../core/util.js';

const S = Math.sin, C = Math.cos;

function M(geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function G(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
const mat = (c, o = {}) => o.sheen
  ? new THREE.MeshPhysicalMaterial({ color: c, roughness: o.r ?? 0.9, metalness: 0, sheen: o.sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color(o.sheenColor ?? 0xffffff) })
  : new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.8, metalness: o.m ?? 0, emissive: o.e ?? 0, emissiveIntensity: o.ei ?? 1 });

export const SKINS = [0xffc7a0, 0xf2b48a, 0xd99a6c, 0xa86b47, 0x7a4b30];

// ------------------------------ POZY ------------------------------
// Każda poza zwraca obrót stawów [rx, ry, rz] oraz przesunięcie bioder.
// Konwencja: postać patrzy w +Z, ujemne rx = wymach do przodu.
const POSES = {
  idle(t, p) {
    const b = S(t * 2.1) * (1 + p.fat * 0.12);
    return {
      hipsY: b * 0.006, spine: [0.02 + b * 0.012, 0, 0], chest: [b * 0.025, 0, 0], head: [-b * 0.02, S(t * 0.5) * 0.15, 0],
      armL: [0.02, 0, 0.12 + p.fat * 0.025 + b * 0.02], armR: [0.02, 0, -0.12 - p.fat * 0.025 - b * 0.02], elbowL: [-0.15, 0, 0], elbowR: [-0.15, 0, 0],
      legL: [0, 0, 0.02 + p.fat * 0.01], legR: [0, 0, -0.02 - p.fat * 0.01], kneeL: [0.02, 0, 0], kneeR: [0.02, 0, 0],
    };
  },
  walk(t, p) {
    const ph = p.phase, s = S(ph), c = C(ph), w = 1 + p.fat * 0.09;
    return {
      hipsY: Math.abs(c) * 0.045 - 0.02, hipsZ: s * 0.03 * w * 0, spine: [0.06, s * 0.08, -s * 0.035 * w], chest: [0, -s * 0.06, 0], head: [0, s * 0.04, s * 0.03 * w],
      legL: [-s * 0.55, 0, 0.03 + p.fat * 0.012], legR: [s * 0.55, 0, -0.03 - p.fat * 0.012],
      kneeL: [Math.max(0, -c) * 0.85 + 0.05, 0, 0], kneeR: [Math.max(0, c) * 0.85 + 0.05, 0, 0],
      footL: [Math.max(0, s) * 0.3, 0, 0], footR: [Math.max(0, -s) * 0.3, 0, 0],
      armL: [s * 0.5, 0, 0.12 + p.fat * 0.03], armR: [-s * 0.5, 0, -0.12 - p.fat * 0.03], elbowL: [-0.35, 0, 0], elbowR: [-0.35, 0, 0],
      rootRz: s * 0.04 * p.fat * 0.12,
    };
  },
  run(t, p) {
    const ph = p.phase, s = S(ph), c = C(ph);
    return {
      hipsY: Math.abs(c) * 0.09 - 0.05, spine: [0.32, s * 0.15, 0], chest: [0.05, -s * 0.15, 0], head: [-0.25, 0, 0],
      legL: [-s * 0.95 - 0.15, 0, 0.03], legR: [s * 0.95 - 0.15, 0, -0.03],
      kneeL: [Math.max(0, -c) * 1.5 + 0.2, 0, 0], kneeR: [Math.max(0, c) * 1.5 + 0.2, 0, 0],
      footL: [0.2, 0, 0], footR: [0.2, 0, 0],
      armL: [s * 1.0, 0, 0.18 + p.fat * 0.03], armR: [-s * 1.0, 0, -0.18 - p.fat * 0.03], elbowL: [-1.3, 0, 0], elbowR: [-1.3, 0, 0],
      rootRz: s * 0.05 * p.fat * 0.1,
    };
  },
  sneak(t, p) {
    const ph = p.phase, s = S(ph), c = C(ph), mv = p.moving;
    return {
      hipsY: -0.24 + Math.abs(c) * 0.03 * mv, spine: [0.45, s * 0.05 * mv, 0], chest: [0.1, 0, 0], head: [-0.45, S(t * 0.9) * 0.3, 0],
      legL: [-0.55 - s * 0.4 * mv, 0, 0.1], legR: [-0.55 + s * 0.4 * mv, 0, -0.1],
      kneeL: [1.05 + Math.max(0, -c) * 0.4 * mv, 0, 0], kneeR: [1.05 + Math.max(0, c) * 0.4 * mv, 0, 0],
      footL: [-0.45, 0, 0], footR: [-0.45, 0, 0],
      armL: [-0.9 + s * 0.15 * mv, 0, 0.35], armR: [-0.9 - s * 0.15 * mv, 0, -0.35], elbowL: [-1.4, 0, 0], elbowR: [-1.4, 0, 0],
    };
  },
  jump(t, p) {
    return {
      hipsY: 0.02, spine: [0.1, 0, 0], head: [0.15, 0, 0],
      legL: [-0.9, 0, 0.1], legR: [-0.3, 0, -0.1], kneeL: [1.4, 0, 0], kneeR: [0.9, 0, 0],
      armL: [-2.4 + S(t * 15) * 0.2, 0, 0.5], armR: [-2.4 - S(t * 15) * 0.2, 0, -0.5], elbowL: [-0.3, 0, 0], elbowR: [-0.3, 0, 0],
    };
  },
  fall(t, p) {
    return {
      spine: [-0.2, 0, S(t * 9) * 0.1], head: [0.3, 0, 0],
      legL: [-0.4 + S(t * 14) * 0.5, 0, 0.2], legR: [-0.4 - S(t * 14) * 0.5, 0, -0.2], kneeL: [0.8, 0, 0], kneeR: [0.8, 0, 0],
      armL: [-2.6, 0, 0.9 + S(t * 18) * 0.5], armR: [-2.6, 0, -0.9 - S(t * 18) * 0.5], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0],
    };
  },
  pick(t, p) {
    const k = p.act ?? 0.5; // 0..1 postęp
    const d = S(clamp(k, 0, 1) * Math.PI);
    return {
      hipsY: -0.25 * d, spine: [0.95 * d, 0, 0], chest: [0.2 * d, 0, 0], head: [-0.3 * d, 0, 0],
      legL: [-0.6 * d, 0, 0.12], legR: [-0.6 * d, 0, -0.12], kneeL: [1.0 * d, 0, 0], kneeR: [1.0 * d, 0, 0], footL: [-0.4 * d, 0, 0], footR: [-0.4 * d, 0, 0],
      armL: [-1.1 * d, 0, 0.2], armR: [-1.3 * d - (k > 0.5 ? (k - 0.5) * 3 : 0), 0, -0.2], elbowL: [-0.4, 0, 0], elbowR: [-0.3 - (k > 0.6 ? 1.2 : 0), 0, 0],
    };
  },
  open(t, p) {
    const k = p.act ?? 0.5, d = S(clamp(k, 0, 1) * Math.PI);
    return { spine: [0.1, -0.2 * d, 0], armR: [-1.45 * d, 0, -0.1], elbowR: [-0.3, 0, 0], armL: [0.1, 0, 0.15], elbowL: [-0.2, 0, 0], head: [0, -0.2 * d, 0] };
  },
  hide(t, p) {
    const b = S(t * 1.7);
    return {
      hipsY: -0.48, spine: [0.6 + b * 0.02, 0, 0], head: [-0.6, S(t * 0.5) * 0.2, 0],
      legL: [-1.6, 0, 0.25], legR: [-1.6, 0, -0.25], kneeL: [2.2, 0, 0], kneeR: [2.2, 0, 0], footL: [-0.3, 0, 0], footR: [-0.3, 0, 0],
      armL: [-1.0, 0, 0.3], armR: [-1.0, 0, -0.3], elbowL: [-1.6, 0, 0], elbowR: [-1.6, 0, 0],
    };
  },
  lie(t, p) { // leżenie płasko pod łóżkiem / w łóżku – root obracany przez wywołującego
    const b = S(t * 1.5);
    return { spine: [0, 0, 0], chest: [b * 0.03, 0, 0], head: [0, 0, 0], armL: [0, 0, 0.15], armR: [0, 0, -0.15], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0], legL: [0, 0, 0.05], legR: [0, 0, -0.05] };
  },
  sit(t, p) {
    const b = S(t * 2);
    return {
      hipsY: -0.42, spine: [-0.05 + b * 0.01, 0, 0], head: [0, S(t * 0.4) * 0.2, 0],
      legL: [-1.5, 0, 0.12], legR: [-1.5, 0, -0.12], kneeL: [1.5, 0, 0], kneeR: [1.5, 0, 0], footL: [0, 0, 0], footR: [0, 0, 0],
      armL: [-0.5, 0, 0.2], armR: [-0.5, 0, -0.2], elbowL: [-0.8, 0, 0], elbowR: [-0.8, 0, 0],
    };
  },
  eat(t, p) {
    const k = (S(t * 3.2) + 1) / 2;
    return {
      hipsY: -0.42, spine: [0.08, 0, 0], head: [0.1 - k * 0.15, 0, S(t * 9) * 0.04],
      legL: [-1.5, 0, 0.12], legR: [-1.5, 0, -0.12], kneeL: [1.5, 0, 0], kneeR: [1.5, 0, 0],
      armR: [-0.6 - k * 1.2, 0, -0.35 + k * 0.15], elbowR: [-1.0 - k * 0.9, 0, 0], armL: [-0.6, 0, 0.25], elbowL: [-0.9, 0, 0],
    };
  },
  squeeze(t, p) {
    const w = S(t * 9);
    return {
      spine: [0, w * 0.12, w * 0.12], head: [0.2, 0, w * 0.1],
      armL: [-3.0, 0, 0.15 + w * 0.15], armR: [-3.0, 0, -0.15 + w * 0.15], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0],
      legL: [w * 0.3, 0, 0], legR: [-w * 0.3, 0, 0], kneeL: [0.4, 0, 0], kneeR: [0.4, 0, 0],
    };
  },
  crawl(t, p) {
    const ph = p.phase, s = S(ph), mv = p.moving;
    return {
      hipsY: -0.5, spine: [1.35, 0, s * 0.08 * mv], chest: [0.1, 0, 0], head: [-1.2, 0, 0],
      legL: [-1.3 + s * 0.35 * mv, 0, 0.15], legR: [-1.3 - s * 0.35 * mv, 0, -0.15], kneeL: [1.9, 0, 0], kneeR: [1.9, 0, 0],
      armL: [-1.4 - s * 0.4 * mv, 0, 0.2], armR: [-1.4 + s * 0.4 * mv, 0, -0.2], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0],
    };
  },
  scared(t, p) {
    const sh = S(t * 40) * 0.05;
    return {
      hipsY: 0.05 + Math.abs(S(t * 8)) * 0.04, spine: [-0.15, 0, sh], head: [-0.2, sh * 2, 0],
      armL: [-2.8, 0, 0.6], armR: [-2.8, 0, -0.6], elbowL: [-0.5, 0, 0], elbowR: [-0.5, 0, 0],
      legL: [0, 0, 0.18], legR: [0, 0, -0.18],
    };
  },
  dazed(t, p) {
    return {
      hipsY: -0.62, spine: [-0.5, S(t * 3) * 0.2, S(t * 2.3) * 0.2], head: [0.3, S(t * 4) * 0.4, S(t * 3) * 0.3],
      legL: [-1.5, 0.4, 0.5], legR: [-1.5, -0.4, -0.5], kneeL: [0.3, 0, 0], kneeR: [0.3, 0, 0],
      armL: [0.3, 0, 1.2], armR: [0.3, 0, -1.2],
    };
  },
  talk(t, p) {
    const a = S(t * 3), b = S(t * 2.3 + 1);
    return {
      spine: [0, a * 0.05, 0], head: [S(t * 4) * 0.06, b * 0.15, 0],
      armL: [-0.4 - Math.max(0, a) * 0.6, 0, 0.3], armR: [-0.3 - Math.max(0, b) * 0.7, 0, -0.3], elbowL: [-1.2, 0, 0], elbowR: [-1.1, 0, 0],
    };
  },
  punch(t, p) {
    const k = S(t * 14);
    return {
      spine: [0.2, k * 0.4, 0], armL: [-1.5 - Math.max(0, k) * 0.4, 0, 0.2], armR: [-1.5 - Math.max(0, -k) * 0.4, 0, -0.2],
      elbowL: [-1.2 + Math.max(0, k) * 1.1, 0, 0], elbowR: [-1.2 + Math.max(0, -k) * 1.1, 0, 0],
      legL: [-0.3, 0, 0.15], legR: [0.3, 0, -0.15], kneeL: [0.4, 0, 0], kneeR: [0.4, 0, 0], hipsY: -0.08,
    };
  },
  sleepSitUp(t, p) { // dziecko siadające w łóżku i przecierające oczy
    const r = S(t * 6) * 0.3;
    return {
      hipsY: -0.42, spine: [-0.1, 0, 0], head: [0.2, S(t * 1.5) * 0.3, 0],
      legL: [-1.5, 0, 0.1], legR: [-1.5, 0, -0.1], kneeL: [0.1, 0, 0], kneeR: [0.1, 0, 0],
      armL: [-1.9 + r, 0, 0.1], armR: [-1.9 - r, 0, -0.1], elbowL: [-1.8, 0, 0], elbowR: [-1.8, 0, 0],
    };
  },
  carry(t, p) { // trzymanie tacy
    return { armL: [-0.9, 0, 0.1], armR: [-0.9, 0, -0.1], elbowL: [-0.9, 0, 0], elbowR: [-0.9, 0, 0] };
  },
  drive(t, p) {
    return { hipsY: -0.42, legL: [-1.5, 0, 0.1], legR: [-1.5, 0, -0.1], kneeL: [1.4, 0, 0], kneeR: [1.4, 0, 0], armL: [-1.2, 0, 0.1], armR: [-1.2, 0, -0.1], elbowL: [-0.5, 0, 0], elbowR: [-0.5, 0, 0], spine: [-0.1, 0, 0] };
  },
  cheer(t, p) {
    const j = Math.abs(S(t * 7));
    return { hipsY: j * 0.15, armL: [-2.9, 0, 0.4 + j * 0.3], armR: [-2.9, 0, -0.4 - j * 0.3], elbowL: [-0.2, 0, 0], elbowR: [-0.2, 0, 0], head: [-0.2, 0, 0], legL: [-j * 0.4, 0, 0.1], legR: [-j * 0.4, 0, -0.1], kneeL: [j * 0.7, 0, 0], kneeR: [j * 0.7, 0, 0] };
  },
};
const JOINTS = ['spine', 'chest', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR', 'footL', 'footR'];

export class Animator {
  constructor(rig) {
    this.rig = rig;
    this.weights = { idle: 1 };
    this.target = 'idle';
    this.fade = 7;
    this.t = Math.random() * 10;
    this.params = { phase: 0, fat: 0, moving: 0, act: 0 };
    this.overlay = { lookYaw: 0, lookPitch: 0, carry: 0 };
    this._acc = {};
  }
  play(name, fade = 7) { this.target = name; this.fade = fade; if (!(name in this.weights)) this.weights[name] = 0; }
  update(dt) {
    this.t += dt;
    const w = this.weights;
    let sum = 0;
    for (const k in w) { w[k] = damp(w[k], k === this.target ? 1 : 0, this.fade, dt); if (w[k] < 0.002 && k !== this.target) delete w[k]; else sum += w[k]; }
    const acc = this._acc;
    for (const j of JOINTS) { acc[j] ? acc[j].fill(0) : (acc[j] = [0, 0, 0]); }
    acc.hipsY = 0; acc.rootRz = 0;
    for (const k in w) {
      const pw = w[k] / sum;
      const pose = POSES[k](this.t, this.params);
      for (const j of JOINTS) { const r = pose[j]; if (r) { acc[j][0] += r[0] * pw; acc[j][1] += r[1] * pw; acc[j][2] += r[2] * pw; } }
      acc.hipsY += (pose.hipsY || 0) * pw;
      acc.rootRz += (pose.rootRz || 0) * pw;
    }
    // nakładka: trzymanie tacy
    const cw = this.overlay.carry;
    if (cw > 0.01) { const cp = POSES.carry(); for (const j of ['armL', 'armR', 'elbowL', 'elbowR']) for (let i = 0; i < 3; i++) acc[j][i] = lerp(acc[j][i], cp[j][i], cw); }
    const r = this.rig;
    for (const j of JOINTS) { if (r[j]) r[j].rotation.set(acc[j][0], acc[j][1], acc[j][2]); }
    if (r.head) { r.head.rotation.y += this.overlay.lookYaw; r.head.rotation.x += this.overlay.lookPitch; }
    r.hips.position.y = r.hipsBase + acc.hipsY * r.scale;
    r.body.rotation.z = acc.rootRz;
  }
}

// ------------------------------ HUMANOID ------------------------------
export function createHumanoid(o = {}) {
  const kind = o.kind || 'santa';
  const root = new THREE.Group();
  const body = G(root);
  const isKid = kind === 'child';
  const sc = o.scale ?? (isKid ? 0.62 : 1);
  body.scale.setScalar(sc);
  const skin = mat(o.skin ?? SKINS[0], { r: 0.7 });
  const coatM = kind === 'santa' ? mat(o.coat ?? 0xc8102e, { r: 0.72, sheen: 0.9, sheenColor: 0xff9090 }) : mat(o.coat ?? 0xc8102e, { r: 0.85 });
  const pantsM = mat(o.pants ?? (kind === 'santa' ? 0xb00d26 : 0x2c3654), { r: 0.85 });
  const furM = mat(o.fur ?? 0xfbf7ee, { r: 1, sheen: 1 });
  const bootM = mat(o.boots ?? 0x1d1a22, { r: 0.45 });
  const hairM = mat(o.hair ?? 0x5a3622, { r: 0.9 });
  const darkM = mat(0x1a1420, { r: 0.4 });
  const goldM = mat(0xffc23d, { r: 0.3, m: 0.8 });
  const sph = Geo.sphere(18), cap = (r, l) => Geo.capsule(r, l), cyl = Geo.cyl(14);
  const hipsBase = isKid ? 0.78 : 0.95;
  const hips = G(body, 0, hipsBase, 0);
  const rig = { root, body, hips, hipsBase, scale: 1, kind, mats: { coat: coatM, pants: pantsM, fur: furM, skin, hair: hairM, boots: bootM } };

  // ---- nogi ----
  const legLen = isKid ? 0.36 : 0.44;
  for (const side of [1, -1]) {
    const leg = G(hips, side * 0.15, -0.02, 0);
    M(cap(0.105, legLen - 0.1), pantsM, leg, 0, -legLen / 2, 0);
    const knee = G(leg, 0, -legLen, 0);
    M(cap(0.095, legLen - 0.12), pantsM, knee, 0, -legLen / 2 + 0.02, 0);
    const foot = G(knee, 0, -legLen + 0.06, 0);
    if (kind === 'santa' || kind === 'cop' || kind === 'guard') {
      M(cyl, bootM, knee, 0, -legLen * 0.62, 0, 0.23, legLen * 0.62, 0.23);
      if (kind === 'santa') M(Geo.cyl(14), furM, knee, 0, -legLen * 0.3, 0, 0.27, 0.06, 0.27);
    }
    M(sph, bootM, foot, 0, -0.04, 0.07, 0.2, 0.15, 0.32);
    rig['leg' + (side > 0 ? 'L' : 'R')] = leg; rig['knee' + (side > 0 ? 'L' : 'R')] = knee; rig['foot' + (side > 0 ? 'L' : 'R')] = foot;
  }

  // ---- tułów ----
  const spine = G(hips, 0, 0.04, 0);
  rig.spine = spine;
  const bellyPivot = G(spine, 0, 0.2, 0.02);
  rig.bellyPivot = bellyPivot;
  const belly = G(bellyPivot);
  rig.belly = belly;
  const torsoW = isKid ? 0.5 : (kind === 'santa' ? 0.7 : 0.56);
  if (kind === 'santa') {
    const velvet = coatM;
    M(sph, velvet, belly, 0, 0, 0.02, torsoW, 0.72, 0.62);
    // poła płaszcza rozszerzająca się w dół + futrzany brzeg
    const skirt = Geo.lathe('santaSkirt', [[0.3, 0.06], [0.34, -0.04], [0.37, -0.16], [0.385, -0.22], [0.0001, -0.22]], 40);
    M(skirt, velvet, belly, 0, -0.18, 0.02, 1, 1, 1);

    M(Geo.torus(0.13, 36), furM, belly, 0, -0.41, 0.02, 0.8, 0.8, 0.7, Math.PI / 2);
    M(Geo.torus(0.14, 28), darkM, belly, 0, -0.06, 0.02, 0.69, 0.69, 0.62, Math.PI / 2);
    rig.buckle = M(Geo.box(0.02), goldM, belly, 0, -0.06, 0.36, 0.16, 0.13, 0.04);
    M(Geo.box(0.01), darkM, belly, 0, -0.06, 0.38, 0.09, 0.06, 0.02);
    for (let i = 0; i < 3; i++) M(sph, goldM, belly, 0, 0.2 - i * 0.12, 0.345, 0.04, 0.04, 0.02);
    M(Geo.box(0), furM, belly, 0, 0.12, 0.3, 0.1, 0.36, 0.08);
  } else if (kind === 'child') {
    M(sph, coatM, belly, 0, 0, 0, torsoW, 0.6, 0.42);
    for (let i = 0; i < 3; i++) M(sph, furM, belly, 0, 0.12 - i * 0.12, 0.2, 0.05, 0.05, 0.03);
  } else {
    M(sph, coatM, belly, 0, 0, 0, torsoW, 0.66, 0.42 + (o.belly ?? 0) * 0.2);
    if (kind === 'cop' || kind === 'guard') {
      M(Geo.cyl(20), darkM, belly, 0, -0.2, 0, 0.52, 0.08, 0.44);
      M(Geo.box(0), goldM, belly, 0.13, 0.12, 0.2, 0.07, 0.08, 0.02);
    }
    if (kind === 'prisoner') { for (let i = 0; i < 3; i++) M(Geo.cyl(20), mat(0x22222a), belly, 0, -0.18 + i * 0.16, 0, torsoW * 1.01, 0.05, 0.43 + (o.belly ?? 0) * 0.2); }
    if (kind === 'cashier') { M(Geo.box(0), mat(0xffcf3a), belly, 0, -0.05, 0.2, 0.34, 0.4, 0.05); }
  }
  const chest = G(spine, 0, isKid ? 0.34 : 0.42, 0);
  rig.chest = chest;
  M(sph, coatM, chest, 0, -0.02, -0.03, torsoW * 0.92, 0.36, 0.42);

  // ---- ramiona ----
  const armLen = isKid ? 0.26 : 0.31;
  for (const side of [1, -1]) {
    const arm = G(chest, side * (torsoW * 0.5 + 0.02), 0.02, 0);
    M(sph, coatM, arm, 0, 0, 0, 0.21, 0.21, 0.21);
    M(cap(0.085, armLen - 0.08), coatM, arm, 0, -armLen / 2, 0);
    const elbow = G(arm, 0, -armLen, 0);
    M(cap(0.075, armLen - 0.1), coatM, elbow, 0, -armLen / 2 + 0.02, 0);
    if (kind === 'santa') M(Geo.torus(0.35, 18), furM, elbow, 0, -armLen + 0.06, 0, 0.17, 0.17, 0.17, Math.PI / 2);
    const hand = G(elbow, 0, -armLen + 0.02, 0);
    const handM = kind === 'santa' ? darkM : kind === 'guard' || kind === 'cop' ? mat(0x222222) : skin;
    M(sph, handM, hand, 0, -0.04, 0.01, 0.15, 0.17, 0.13);
    M(sph, handM, hand, side * -0.05, -0.02, 0.05, 0.07, 0.09, 0.06);
    rig['arm' + (side > 0 ? 'L' : 'R')] = arm; rig['elbow' + (side > 0 ? 'L' : 'R')] = elbow; rig['hand' + (side > 0 ? 'L' : 'R')] = hand;
  }

  // ---- głowa ----
  const head = G(chest, 0, isKid ? 0.26 : 0.29, 0.01);
  rig.head = head;
  const hs = isKid ? 1.45 : 1;
  const hg = G(head); hg.scale.setScalar(hs);
  rig.headGroup = hg;
  M(cyl, skin, head, 0, -0.06, 0, 0.14, 0.12, 0.14);
  M(sph, skin, hg, 0, 0.12, 0.02, 0.36, 0.37, 0.35);
  M(sph, skin, hg, 0, 0.1, 0.19, 0.075, 0.065, 0.07); // nos
  rig.nose = hg.children[hg.children.length - 1];
  const eyeM = mat(0x16121c, { r: 0.2 });
  const whiteM = mat(0xffffff, { r: 0.3 });
  rig.eyes = [];
  for (const side of [1, -1]) {
    M(sph, skin, hg, side * 0.17, 0.11, 0.0, 0.07, 0.09, 0.06); // uszy
    const eye = G(hg, side * 0.075, 0.16, 0.165);
    M(sph, whiteM, eye, 0, 0, 0, 0.07, 0.08, 0.04);
    M(sph, eyeM, eye, 0, 0, 0.012, 0.045, 0.055, 0.03);
    rig.eyes.push(eye);
    if (kind !== 'santa') M(Geo.box(0.01), o.browColor ? mat(o.browColor) : hairM, hg, side * 0.08, 0.22, 0.17, 0.08, 0.02, 0.02, 0, 0, side * -0.15);
    M(sph, mat(0xff9a8a, { r: 0.9 }), hg, side * 0.12, 0.07, 0.15, 0.06, 0.04, 0.03); // rumieńce
  }
  if (kind === 'santa') {
    // bujna, „puszysta” broda z wielu kłębków
    const beardM = mat(0xf7f4ee, { r: 1, sheen: 1 });
    M(sph, beardM, hg, 0, 0.01, 0.12, 0.34, 0.3, 0.27);
    const tufts = [[0, -0.1, 0.15, 0.24], [0.1, -0.06, 0.13, 0.17], [-0.1, -0.06, 0.13, 0.17], [0.15, 0.02, 0.1, 0.15], [-0.15, 0.02, 0.1, 0.15],
      [0.05, -0.18, 0.13, 0.15], [-0.05, -0.18, 0.13, 0.15], [0, -0.25, 0.11, 0.1], [0.12, -0.13, 0.1, 0.13], [-0.12, -0.13, 0.1, 0.13]];
    for (const [x, y, z, r] of tufts) M(sph, beardM, hg, x, y, z, r, r * 1.1, r * 0.85);
    // wąsy – podkręcone
    for (const side of [1, -1]) {
      M(sph, beardM, hg, side * 0.055, 0.055, 0.205, 0.13, 0.065, 0.075, 0, 0, side * 0.3);
      M(sph, beardM, hg, side * 0.13, 0.075, 0.18, 0.08, 0.05, 0.06, 0, 0, side * 0.9);
    }
    // włosy po bokach i z tyłu głowy, krzaczaste brwi
    for (const side of [1, -1]) {
      M(sph, beardM, hg, side * 0.17, 0.12, -0.04, 0.13, 0.2, 0.16);
      M(sph, beardM, hg, side * 0.09, 0.225, 0.165, 0.1, 0.045, 0.05, 0, 0, side * -0.2);
    }
    M(sph, beardM, hg, 0, 0.08, -0.13, 0.3, 0.24, 0.16);
    rig.nose.position.z = 0.215; rig.nose.scale.set(0.085, 0.075, 0.08);
    // czapka
    const hat = G(hg, 0, 0.25, 0);
    rig.hat = hat;
    M(Geo.torus(0.3, 24), furM, hat, 0, 0, 0, 0.36, 0.36, 0.3, Math.PI / 2);
    const cone = M(Geo.cone(16), coatM, hat, 0, 0.16, -0.02, 0.33, 0.36, 0.33, -0.35);
    const tip = G(hat, 0, 0.28, -0.12);
    rig.hatTip = tip;
    M(Geo.cone(12), coatM, tip, 0, 0.0, -0.05, 0.12, 0.2, 0.12, -1.3);
    M(sph, furM, tip, 0, -0.06, -0.16, 0.1, 0.1, 0.1);
  } else if (kind === 'child') {
    const style = o.hairStyle ?? 0;
    M(sph, hairM, hg, 0, 0.18, -0.01, 0.38, 0.32, 0.37);
    if (style === 1) { for (const side of [1, -1]) M(sph, hairM, hg, side * 0.2, 0.1, -0.05, 0.12, 0.2, 0.12); }
    if (style === 2) M(sph, hairM, hg, 0, 0.3, -0.06, 0.12, 0.12, 0.12);
    if (o.nightcap) { M(Geo.cone(12), mat(o.nightcap), hg, 0, 0.36, -0.05, 0.3, 0.32, 0.3, -0.5); M(sph, furM, hg, 0, 0.42, -0.2, 0.08, 0.08, 0.08); }
  } else {
    if (kind === 'cop' || kind === 'guard') {
      const capM = mat(kind === 'cop' ? 0x1b2a55 : 0x3a4048);
      M(cyl, capM, hg, 0, 0.29, 0, 0.36, 0.12, 0.36);
      M(Geo.cyl(16), darkM, hg, 0, 0.24, 0.07, 0.32, 0.03, 0.3);
      M(Geo.box(0.01), goldM, hg, 0, 0.29, 0.18, 0.06, 0.06, 0.02);
      if (o.mustache) M(sph, hairM, hg, 0, 0.06, 0.2, 0.16, 0.05, 0.05);
    } else if (o.bald) {
      if (o.beard) M(sph, hairM, hg, 0, 0.0, 0.1, 0.3, 0.25, 0.26);
    } else {
      M(sph, hairM, hg, 0, 0.2, -0.02, 0.38, 0.28, 0.37);
      if (o.beard) M(sph, hairM, hg, 0, 0.0, 0.1, 0.3, 0.25, 0.26);
    }
    if (kind === 'cashier') { M(cyl, mat(0xc8102e), hg, 0, 0.32, 0, 0.36, 0.1, 0.36); M(Geo.box(0), mat(0xc8102e), hg, 0, 0.28, 0.17, 0.3, 0.02, 0.14); }
    if (o.antlers) { // więzień-renifer
      for (const side of [1, -1]) { M(Geo.cyl(8), mat(0x6b4026), hg, side * 0.12, 0.38, 0, 0.04, 0.25, 0.04, 0, 0, -side * 0.4); M(Geo.cyl(8), mat(0x6b4026), hg, side * 0.2, 0.44, 0.03, 0.03, 0.14, 0.03, 0, 0, -side * 1.1); }
      rig.nose.material = mat(0xff2030, { e: 0xff0010, ei: 0.8 });
    }
  }
  if (o.glasses) { for (const side of [1, -1]) M(Geo.torus(0.1, 16), darkM, hg, side * 0.075, 0.16, 0.2, 0.09, 0.09, 0.09); }

  const anim = new Animator(rig);
  rig.anim = anim;
  rig.fat = 0;
  rig.jiggle = { y: 0, vy: 0, x: 0, vx: 0 };
  rig.blink = 2;
  rig.eyesClosed = false;

  rig.setFat = (f) => {
    rig.fat = f;
    anim.params.fat = f;
    if (kind !== 'santa') return;
    const k = f / 10;
    rig.belly.scale.set(1 + k * 0.95, 1 + k * 0.32, 1 + k * 1.15);
    rig.bellyPivot.position.z = 0.02 + k * 0.17;
    rig.bellyPivot.position.y = 0.2 - k * 0.06;
    rig.chest.scale.set(1 + k * 0.3, 1, 1 + k * 0.25);
    rig.legL.position.x = 0.15 + k * 0.08; rig.legR.position.x = -0.15 - k * 0.08;
    rig.armL.position.x = torsoW * 0.5 + 0.02 + k * 0.16; rig.armR.position.x = -(torsoW * 0.5 + 0.02 + k * 0.16);
    rig.headGroup.scale.setScalar(1 + k * 0.08);
  };

  rig.update = (dt, accel = 0, step = 0) => {
    anim.update(dt);
    // sprężyna brzucha – kołysanie przy krokach i zmianach prędkości
    const j = rig.jiggle, k = 1 + rig.fat * 0.25;
    j.vy += (-j.y * 90 - j.vy * 6) * dt + step * 0.6 * k;
    j.vx += (-j.x * 70 - j.vx * 5) * dt + accel * 0.02 * k;
    j.y += j.vy * dt; j.x += j.vx * dt;
    rig.belly.position.y = clamp(j.y, -0.08, 0.08) * 0.5 * k;
    rig.belly.position.z = clamp(j.x, -0.06, 0.06) * k;
    const sq = 1 + clamp(j.y, -0.08, 0.08) * 0.6;
    rig.belly.scale.y = (kind === 'santa' ? 1 + rig.fat / 10 * 0.32 : 1) * (2 - sq);
    // czapka podąża bezwładnie
    if (rig.hatTip) rig.hatTip.rotation.x = -j.vy * 0.03 + S(anim.t * 2) * 0.05;
    // mruganie
    rig.blink -= dt;
    let eyeY = rig.eyesClosed ? 0.12 : 1;
    if (rig.blink < 0.12 && !rig.eyesClosed) eyeY = 0.15;
    if (rig.blink < 0) rig.blink = 2 + Math.random() * 3;
    for (const e of rig.eyes) e.scale.y = damp(e.scale.y, eyeY, 30, dt);
  };
  return rig;
}

// ------------------------------ CZWORONOGI (pies / renifer) ------------------------------
export function createQuadruped(o = {}) {
  const kind = o.kind || 'dog';
  const root = new THREE.Group();
  const body = G(root);
  const s = o.scale ?? (kind === 'reindeer' ? 1 : 0.62);
  body.scale.setScalar(s);
  const furC = o.color ?? (kind === 'reindeer' ? 0x8a5432 : 0xc98a4b);
  const fur = mat(furC, { r: 0.95 });
  const light = mat(o.light ?? (kind === 'reindeer' ? 0xe9c9a0 : 0xf3e2c8), { r: 0.95 });
  const dark = mat(0x1b1416, { r: 0.4 });
  const sph = Geo.sphere(16);
  const legH = kind === 'reindeer' ? 0.62 : 0.42;
  const torso = G(body, 0, legH + 0.22, 0);
  M(sph, fur, torso, 0, 0, 0, 0.55, 0.52, kind === 'reindeer' ? 1.15 : 0.95);
  M(sph, light, torso, 0, -0.08, 0.05, 0.42, 0.38, 0.8);
  const rig = { root, body, torso, legs: [], kind, t: Math.random() * 5 };
  for (const [x, z] of [[0.18, 0.32], [-0.18, 0.32], [0.18, -0.32], [-0.18, -0.32]]) {
    const leg = G(torso, x, -0.12, z * (kind === 'reindeer' ? 1.25 : 1));
    M(Geo.capsule(0.08, legH * 0.5), fur, leg, 0, -legH * 0.4, 0);
    const low = G(leg, 0, -legH * 0.65, 0);
    M(Geo.capsule(0.06, legH * 0.35), kind === 'reindeer' ? fur : light, low, 0, -legH * 0.15, 0);
    M(sph, dark, low, 0, -legH * 0.38, 0.03, 0.13, 0.08, 0.16);
    rig.legs.push({ leg, low });
  }
  const neck = G(torso, 0, 0.15, kind === 'reindeer' ? 0.5 : 0.42);
  rig.neck = neck;
  M(Geo.capsule(0.13, 0.25), fur, neck, 0, 0.13, 0.05, 1, 1, 1, 0.5);
  const head = G(neck, 0, 0.32, 0.12);
  rig.head = head;
  M(sph, fur, head, 0, 0, 0, 0.36, 0.34, 0.38);
  M(sph, light, head, 0, -0.06, 0.2, 0.22, 0.18, 0.3);
  const nose = M(sph, o.redNose ? mat(0xff2030, { e: 0xff1020, ei: 2.2 }) : dark, head, 0, -0.02, 0.36, o.redNose ? 0.12 : 0.09, o.redNose ? 0.12 : 0.07, 0.07);
  rig.nose = nose;
  const jaw = G(head, 0, -0.1, 0.12);
  rig.jaw = jaw;
  M(sph, light, jaw, 0, -0.02, 0.1, 0.18, 0.07, 0.24);
  for (const side of [1, -1]) {
    M(sph, mat(0xffffff, { r: 0.3 }), head, side * 0.09, 0.07, 0.17, 0.07, 0.08, 0.05);
    M(sph, dark, head, side * 0.09, 0.07, 0.19, 0.045, 0.055, 0.03);
    if (kind === 'dog') {
      const ear = G(head, side * 0.14, 0.12, -0.02);
      M(sph, mat(o.ear ?? 0x7a4a2a, { r: 0.95 }), ear, side * 0.04, -0.1, 0, 0.1, 0.26, 0.14, 0, 0, side * 0.3);
      (rig.ears ||= []).push(ear);
    } else {
      M(sph, fur, head, side * 0.17, 0.12, -0.05, 0.08, 0.16, 0.06, 0, 0, side * 0.9);
      const ant = mat(0x6b4026, { r: 0.8 });
      const a = G(head, side * 0.1, 0.16, -0.05);
      M(Geo.cyl(8, 0.5, 0.5), ant, a, side * 0.06, 0.18, 0, 0.05, 0.38, 0.05, 0, 0, -side * 0.35);
      M(Geo.cyl(8), ant, a, side * 0.14, 0.33, 0.06, 0.04, 0.2, 0.04, 0.6, 0, -side * 0.9);
      M(Geo.cyl(8), ant, a, side * 0.2, 0.32, -0.04, 0.04, 0.22, 0.04, -0.3, 0, -side * 1.2);
      M(Geo.cyl(8), ant, a, side * 0.08, 0.28, 0.07, 0.035, 0.16, 0.035, 0.9, 0, 0);
    }
  }
  const tail = G(torso, 0, 0.12, kind === 'reindeer' ? -0.55 : -0.45);
  rig.tail = tail;
  M(kind === 'dog' ? Geo.capsule(0.05, 0.3) : sph, kind === 'dog' ? fur : light, tail, 0, 0.12, -0.08, kind === 'dog' ? 1 : 0.16, kind === 'dog' ? 1 : 0.14, kind === 'dog' ? 1 : 0.12, kind === 'dog' ? -0.7 : 0);
  if (kind === 'reindeer') {
    // uprząż z dzwoneczkami
    const red = mat(0xb5122a, { r: 0.6 }), gold = mat(0xffc23d, { r: 0.3, m: 0.8 });
    M(Geo.torus(0.1, 20), red, neck, 0, 0.08, 0.02, 0.35, 0.35, 0.38, 1.1);
    for (let i = -1; i <= 1; i++) M(sph, gold, neck, i * 0.1, -0.02, 0.17, 0.07, 0.07, 0.07);
    M(Geo.cyl(16), red, torso, 0, 0, 0, 0.6, 0.12, 0.6, Math.PI / 2, 0, 0);
  }
  if (kind === 'dog' && o.collar !== false) M(Geo.torus(0.12, 18), mat(0xd02030), neck, 0, 0.02, 0.02, 0.3, 0.3, 0.3, 1.2);
  rig.state = 'idle';
  rig.update = (dt, speed = 0, mode = 'walk') => {
    rig.t += dt * (mode === 'fly' ? 7 : 2 + speed * 5);
    const t = rig.t;
    if (mode === 'sleep') {
      torso.position.y = legH * 0.35 + 0.22;
      rig.legs.forEach((l, i) => { l.leg.rotation.x = i < 2 ? -1.4 : 1.4; l.low.rotation.x = 0; });
      neck.rotation.x = 0.9; head.rotation.x = 0.4;
      torso.scale.y = 1 + S(t * 0.8) * 0.03;
      if (rig.tail) rig.tail.rotation.y = 0;
      jaw.rotation.x = 0;
      return;
    }
    torso.position.y = legH + 0.22 + (mode === 'fly' ? 0 : Math.abs(S(t)) * 0.03 * Math.min(1, speed));
    torso.scale.y = 1;
    const amp = mode === 'fly' ? 0.8 : Math.min(1, speed) * (speed > 1.3 ? 0.9 : 0.55);
    rig.legs.forEach((l, i) => {
      const ph = t + (i === 0 || i === 3 ? 0 : Math.PI) + (speed > 1.3 && mode !== 'fly' ? (i < 2 ? 0 : 0.6) : 0);
      if (mode === 'fly') { l.leg.rotation.x = (i < 2 ? -0.9 : 0.9) + S(t + i) * 0.35; l.low.rotation.x = (i < 2 ? 1.2 : -0.6) + S(t + i) * 0.4; }
      else { l.leg.rotation.x = S(ph) * amp; l.low.rotation.x = Math.max(0, -S(ph + 0.6)) * amp * 1.2; }
    });
    neck.rotation.x = mode === 'sniff' ? 0.8 : mode === 'bark' ? -0.3 : -0.05 + S(t * 0.5) * 0.04;
    head.rotation.x = mode === 'sniff' ? 0.3 + S(t * 6) * 0.1 : 0;
    jaw.rotation.x = mode === 'bark' ? Math.max(0, S(t * 5)) * 0.5 : mode === 'eat' ? Math.max(0, S(t * 4)) * 0.35 : 0.03;
    if (mode === 'eat') { neck.rotation.x = 1.0; head.rotation.x = 0.5 + S(t * 4) * 0.1; }
    if (rig.tail) rig.tail.rotation.y = S(t * (mode === 'bark' || mode === 'happy' ? 4 : 1.2)) * (kind === 'dog' ? 0.7 : 0.2);
    if (rig.ears) rig.ears.forEach((e, i) => (e.rotation.z = S(t * 2 + i) * 0.1 + (speed > 1.3 ? (i ? -0.4 : 0.4) : 0)));
  };
  return rig;
}
