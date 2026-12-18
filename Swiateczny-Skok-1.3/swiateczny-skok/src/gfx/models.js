// Modele: sanie, worek, prezenty, przedmioty, drzewa, auta, latarnie, płoty...
import * as THREE from 'three';
import { Geo, mesh, solid, trs } from './builder.js';
import { createQuadruped } from './characters.js';
import { Tex } from './textures.js';

const S = Math.sin;
function M(geo, color, parent, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, opts = {}) {
  const m = mesh(geo, color, opts);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}
const G = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p?.add(g); return g; };

export const GIFT_COLORS = [0xd7263d, 0x1b998b, 0x2e86ab, 0xf2a541, 0x7b2cbf, 0xe56399, 0x3bb273, 0xf4f1de];

// ---------- prezent zapakowany ----------
export function createGiftBox(w = 0.4, h = 0.35, d = 0.4, color = 0xd7263d, ribbon = 0xffd166) {
  const g = new THREE.Group();
  M(Geo.rbox(w, h, d, 0.03), color, g, 0, h / 2, 0, 1, 1, 1, 0, 0, 0, { rough: 0.55 });
  M(Geo.box(0), ribbon, g, 0, h / 2, 0, w * 0.16, h * 1.02, d * 1.02, 0, 0, 0, { rough: 0.4, metal: 0.3 });
  M(Geo.box(0), ribbon, g, 0, h / 2, 0, w * 1.02, h * 1.02, d * 0.16, 0, 0, 0, { rough: 0.4, metal: 0.3 });
  for (const s of [1, -1]) M(Geo.torus(0.28, 16), ribbon, g, s * w * 0.12, h + 0.03, 0, w * 0.22, w * 0.22, w * 0.3, 0, 0, s * 0.6, { rough: 0.4, metal: 0.3 });
  return g;
}

// ---------- przedmioty do kradzieży ----------
export function createItemModel(model, color = 0x333344) {
  const g = new THREE.Group();
  switch (model) {
    case 'socks':
      for (const s of [1, -1]) { const k = G(g, s * 0.07, 0, 0); M(Geo.capsule(0.05, 0.16), color, k, 0, 0.13, 0); M(Geo.capsule(0.05, 0.06), color, k, 0, 0.04, 0.05, 1, 1, 1, Math.PI / 2); M(Geo.cyl(10), 0xffffff, k, 0, 0.22, 0, 0.12, 0.05, 0.12); }
      break;
    case 'toycar':
      M(Geo.rbox(0.3, 0.1, 0.16, 0.03), color, g, 0, 0.08, 0); M(Geo.rbox(0.16, 0.08, 0.14, 0.03), 0xbfe6ff, g, -0.02, 0.15, 0);
      for (const [x, z] of [[0.09, 0.08], [-0.09, 0.08], [0.09, -0.08], [-0.09, -0.08]]) M(Geo.cyl(12), 0x111111, g, x, 0.04, z, 0.08, 0.03, 0.08, Math.PI / 2);
      break;
    case 'teddy': {
      const c = color;
      M(Geo.sphere(14), c, g, 0, 0.14, 0, 0.22, 0.26, 0.18); M(Geo.sphere(14), c, g, 0, 0.33, 0, 0.18, 0.17, 0.16);
      M(Geo.sphere(10), 0xf3d7b0, g, 0, 0.31, 0.07, 0.08, 0.06, 0.05); M(Geo.sphere(8), 0x111111, g, 0, 0.33, 0.1, 0.03);
      for (const s of [1, -1]) { M(Geo.sphere(10), c, g, s * 0.07, 0.42, 0, 0.07); M(Geo.sphere(10), c, g, s * 0.12, 0.17, 0.04, 0.08, 0.13, 0.08); M(Geo.sphere(10), c, g, s * 0.07, 0.04, 0.06, 0.09); M(Geo.sphere(6), 0x111111, g, s * 0.035, 0.36, 0.075, 0.02); }
      M(Geo.torus(0.25, 12), 0xd7263d, g, 0, 0.25, 0, 0.12, 0.12, 0.12, Math.PI / 2);
      break;
    }
    case 'headphones':
      M(Geo.torus(0.12, 18, Math.PI), 0x222228, g, 0, 0.12, 0, 0.22, 0.22, 0.22);
      for (const s of [1, -1]) M(Geo.cyl(16), color, g, s * 0.11, 0.08, 0, 0.09, 0.05, 0.09, 0, 0, Math.PI / 2);
      break;
    case 'phone':
      M(Geo.rbox(0.08, 0.015, 0.16, 0.006), 0x1d1d22, g, 0, 0.01, 0, 1, 1, 1, 0, 0, 0, { rough: 0.2, metal: 0.4 });
      M(Geo.box(0), 0x5aa9ff, g, 0, 0.018, 0, 0.07, 0.002, 0.14, 0, 0, 0, { emit: true });
      break;
    case 'console':
      M(Geo.rbox(0.36, 0.08, 0.26, 0.03), 0xf3f3f3, g, 0, 0.04, 0); M(Geo.box(0), 0x4cc9f0, g, 0, 0.081, 0.1, 0.25, 0.005, 0.01, 0, 0, 0, { emit: true });
      M(Geo.rbox(0.16, 0.04, 0.1, 0.02), 0x222222, g, 0.25, 0.02, 0.05, 1, 1, 1, 0, 0.4, 0);
      break;
    case 'laptop':
      M(Geo.rbox(0.36, 0.02, 0.25, 0.01), 0x9aa0a8, g, 0, 0.01, 0, 1, 1, 1, 0, 0, 0, { metal: 0.7, rough: 0.3 });
      { const lid = G(g, 0, 0.02, -0.12); lid.rotation.x = -1.8; M(Geo.rbox(0.36, 0.015, 0.25, 0.01), 0x9aa0a8, lid, 0, 0, 0.125, 1, 1, 1, 0, 0, 0, { metal: 0.7, rough: 0.3 }); M(Geo.box(0), 0x89c2ff, lid, 0, 0.009, 0.125, 0.32, 0.002, 0.2, 0, 0, 0, { emit: true }); }
      break;
    case 'watch':
      M(Geo.cyl(20), 0xffd166, g, 0, 0.02, 0, 0.09, 0.03, 0.09, 0, 0, 0, { metal: 0.9, rough: 0.2 }); M(Geo.cyl(20), 0xffffff, g, 0, 0.036, 0, 0.075, 0.005, 0.075);
      M(Geo.torus(0.15, 18), 0x5a3520, g, 0, 0.02, 0, 0.12, 0.12, 0.2, Math.PI / 2);
      break;
    case 'jewelry':
      M(Geo.rbox(0.2, 0.1, 0.14, 0.02), 0x7b1e3a, g, 0, 0.05, 0);
      M(Geo.torus(0.2, 16), 0xffd166, g, 0, 0.13, 0, 0.08, 0.08, 0.08, 0, 0, 0, { metal: 1, rough: 0.15 });
      M(Geo.sphere(10), 0x9ff3ff, g, 0, 0.17, 0, 0.04, 0.04, 0.04, 0, 0, 0, { emit: true });
      break;
    case 'collectible':
      M(Geo.cyl(16), 0x222222, g, 0, 0.03, 0, 0.16, 0.06, 0.16);
      M(Geo.sphere(14), 0xffcc33, g, 0, 0.14, 0, 0.12, 0.16, 0.12, 0, 0, 0, { metal: 1, rough: 0.15, emissive: 0x553300 });
      M(Geo.sphere(12), 0xffcc33, g, 0, 0.26, 0, 0.1, 0.1, 0.1, 0, 0, 0, { metal: 1, rough: 0.15, emissive: 0x553300 });
      M(Geo.cone(12), 0xd7263d, g, 0, 0.34, 0, 0.09, 0.1, 0.09);
      break;
    case 'tablet':
      M(Geo.rbox(0.24, 0.015, 0.17, 0.01), 0x222222, g, 0, 0.01, 0); M(Geo.box(0), 0xffb3e6, g, 0, 0.018, 0, 0.21, 0.002, 0.14, 0, 0, 0, { emit: true });
      break;
    case 'drone':
      M(Geo.rbox(0.14, 0.05, 0.14, 0.02), 0xe63946, g, 0, 0.05, 0);
      for (const [x, z] of [[0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]]) { M(Geo.cyl(8), 0x333333, g, x / 2, 0.05, z / 2, 0.02, 0.02, 0.17, Math.PI / 2, Math.atan2(x, z)); M(Geo.cyl(14), 0x222222, g, x, 0.07, z, 0.12, 0.005, 0.12); }
      break;
    default:
      return createGiftBox(0.3, 0.25, 0.3, color);
  }
  return g;
}

// ---------- worek Mikołaja ----------
export function createSack() {
  const g = new THREE.Group();
  const inner = G(g);
  const c = 0x9b6b3d;
  const body = M(Geo.sphere(18), c, inner, 0, 0, 0, 0.55, 0.62, 0.45, 0, 0, 0, { rough: 1 });
  M(Geo.cyl(12, 0.3, 0.5), c, inner, 0, 0.33, 0, 0.18, 0.18, 0.18, 0, 0, 0, { rough: 1 });
  M(Geo.torus(0.3, 14), 0xd7263d, inner, 0, 0.3, 0, 0.2, 0.2, 0.2, Math.PI / 2);
  M(Geo.sphere(10), 0xb07d4a, inner, 0, 0.45, 0, 0.16, 0.12, 0.16, 0, 0, 0, { rough: 1 });
  // łaty
  M(Geo.box(0.01), 0x6b8e4e, inner, 0.16, 0.02, 0.2, 0.14, 0.14, 0.02, 0, 0.3, 0.2, { rough: 1 });
  g.inner = inner;
  g.body = body;
  g.fill = 0;
  g.setFill = (f) => { g.fill = f; const s = 0.55 + f * 0.75; inner.scale.set(s, 0.6 + f * 0.65, s); };
  g.setFill(0);
  return g;
}

// ---------- sanie z reniferami ----------
export function createSleigh() {
  const group = new THREE.Group();
  const body = G(group);
  const red = 0xb5122a, gold = 0xffc23d, darkred = 0x7a0c1d;
  // płozy z krzywej
  const runnerCurve = new THREE.CatmullRomCurve3([V(0, 0.6, 2.0), V(0, 0.2, 1.7), V(0, 0.05, 1.2), V(0, 0.05, -1.3), V(0, 0.15, -1.6), V(0, 0.45, -1.5)]);
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 40, 0.05, 8, false);
  for (const s of [1, -1]) {
    M(runnerGeo, gold, body, s * 0.62, 0, 0, 1, 1, 1, 0, 0, 0, { metal: 0.9, rough: 0.25 });
    for (const z of [-0.8, 0, 0.8]) M(Geo.cyl(8), gold, body, s * 0.62, 0.25, z, 0.06, 0.4, 0.06, 0, 0, 0, { metal: 0.9, rough: 0.25 });
  }
  // kadłub – zaokrąglony kształt
  const shape = new THREE.Shape();
  shape.moveTo(-1.35, 0.42); shape.lineTo(1.0, 0.42); shape.quadraticCurveTo(1.55, 0.45, 1.6, 1.0); shape.quadraticCurveTo(1.3, 0.95, 1.0, 0.82);
  shape.lineTo(-0.9, 0.85); shape.quadraticCurveTo(-1.2, 1.5, -1.6, 1.55); shape.quadraticCurveTo(-1.5, 0.6, -1.35, 0.42);
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3 });
  hullGeo.translate(0, 0, -0.6); hullGeo.rotateY(-Math.PI / 2);
  M(hullGeo, red, body, 0, 0, 0, 1, 1, 1, 0, 0, 0, { rough: 0.35 });
  // złote zdobienia
  for (const s of [1, -1]) {
    M(Geo.torus(0.06, 24, Math.PI * 1.5), gold, body, s * 0.7, 0.95, 1.2, 0.42, 0.42, 0.42, 0, Math.PI / 2, 0, { metal: 0.9, rough: 0.25 });
    M(Geo.torus(0.06, 24, Math.PI * 1.5), gold, body, s * 0.7, 1.2, -1.25, 0.5, 0.5, 0.5, 0, Math.PI / 2, 2.3, { metal: 0.9, rough: 0.25 });
    M(Geo.box(0), gold, body, s * 0.69, 0.62, 0, 0.03, 0.06, 2.3, 0, 0, 0, { metal: 0.9, rough: 0.25 });
  }
  // siedzisko
  M(Geo.rbox(1.15, 0.2, 0.7, 0.08), 0x3b1d5c, body, 0, 0.92, -0.5, 1, 1, 1, 0, 0, 0, { rough: 1 });
  M(Geo.rbox(1.15, 0.6, 0.18, 0.08), 0x3b1d5c, body, 0, 1.2, -0.85, 1, 1, 1, -0.2, 0, 0, { rough: 1 });
  // prezenty z tyłu
  const giftPile = G(body, 0, 0.85, -1.15);
  [[0, 0, 0.45, 0.4, 0.4, 0], [0.32, 0, 0.35, 0.3, 0.35, 1], [-0.3, 0, 0.32, 0.5, 0.3, 2], [0.05, 0.38, 0.3, 0.25, 0.3, 3]].forEach(([x, y, w, h, d, i]) => { const gb = createGiftBox(w, h, d, GIFT_COLORS[i + 2]); gb.position.set(x, y, 0); gb.rotation.y = i * 0.4; giftPile.add(gb); });
  // latarenka
  const lantern = G(body, 0.62, 1.35, 1.55);
  M(Geo.box(0.02), 0x222222, lantern, 0, 0, 0, 0.14, 0.2, 0.14);
  M(Geo.sphere(10), 0xffd27a, lantern, 0, 0, 0, 0.11, 0.15, 0.11, 0, 0, 0, { emit: true });
  const lanternLight = new THREE.PointLight(0xffc070, 10, 10, 1.6); lanternLight.position.set(-0.6, 0.4, -1.2); lantern.add(lanternLight);
  // renifery
  const deer = [];
  const reinGroup = G(group);
  for (let i = 0; i < 4; i++) {
    const r = createQuadruped({ kind: 'reindeer', redNose: i === 0, scale: 0.72 });
    const row = Math.floor(i / 2), side = i % 2 ? -1 : 1;
    r.root.position.set(side * 0.42, 0.15, 3.0 + (1 - row) * 1.55);
    r.base = r.root.position.clone();
    reinGroup.add(r.root);
    deer.push(r);
  }
  // uprząż – linie
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffd166 });
  const lineGeo = new THREE.BufferGeometry().setFromPoints([V(0.42, 0.7, 1.5), V(0.42, 0.7, 4.6), V(-0.42, 0.7, 1.5), V(-0.42, 0.7, 4.6)]);
  const reins = new THREE.LineSegments(lineGeo, lineMat);
  group.add(reins);
  // miejsce Mikołaja
  const seat = G(body, 0, 0.92, -0.45);
  group.body = body; group.deer = deer; group.seat = seat; group.lantern = lantern; group.reins = reins; group.giftPile = giftPile;
  group.t = 0;
  group.animate = (dt, speed = 1, mode = 'fly') => {
    group.t += dt;
    deer.forEach((d, i) => {
      d.update(dt, mode === 'fly' ? 1 : 0, mode === 'parked' ? 'idle' : 'fly');
      d.root.position.y = d.base.y + (mode === 'fly' ? S(group.t * 6 + i * 1.3) * 0.12 : 0);
    });
  };
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  group.scale.setScalar(1.3);
  return group;
}
function V(x, y, z) { return new THREE.Vector3(x, y, z); }

// ---------- statyczne elementy do Buildera ----------
export function pine(b, x, z, s = 1, y = 0, lights = null) {
  b.cyl('paint', 0x5b3a26, x, y + 0.45 * s, z, 0.14 * s, 0.9 * s);
  const tiers = 4;
  for (let j = 0; j < tiers; j++) {
    const w = (1.35 - j * 0.27) * s, h = (1.5 - j * 0.15) * s, yy = y + (0.9 + j * 0.78) * s + h / 2;
    b.cone('paint', j % 2 ? 0x1f5a45 : 0x1a4f3c, x, yy, z, w, h, { seg: 12 });
    b.cone('snow', 0xffffff, x, yy + h * 0.12, z, w * 0.9, h * 0.78, { seg: 12 });
    if (lights) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + j; lights.push([x + Math.cos(a) * w * 0.7, yy - h * 0.25, z + Math.sin(a) * w * 0.7]); }
  }
}
export function lampPost(b, x, z) {
  b.cyl('metal', 0x23272f, x, 0.12, z, 0.16, 0.24);
  b.cyl('metal', 0x23272f, x, 2.0, z, 0.06, 4.0);
  b.torus('metal', 0x23272f, x + 0.25, 4.0, z, 0.5, { arc: Math.PI, t: 0.08, az: 0 });
  b.box('metal', 0x23272f, x + 0.5, 3.86, z, 0.3, 0.06, 0.3);
  b.sphere('emit', 0xffd59a, x + 0.5, 3.7, z, 0.26, 0.3, 0.26, { i: 2.6 });
  // ozdobna kokardka
  b.sphere('paint', 0xc8102e, x, 3.2, z + 0.07, 0.18, 0.12, 0.08);
  b.cone('paint', 0x1a4f3c, x, 3.3, z, 0.15, 0.1);
  return [x + 0.5, 3.6, z];
}
export function car(b, x, z, ry, color) {
  b.frame(x, 0, z, ry, () => {
    b.box('gloss', color, 0, 0.55, 0, 1.8, 0.6, 4.0, { r: 0.25 });
    b.box('gloss', color, 0, 1.05, -0.2, 1.6, 0.55, 2.2, { r: 0.22 });
    b.box('glass', 0x9fc6ff, 0, 1.05, -0.2, 1.63, 0.42, 2.0, { r: 0.18 });
    b.box('snow', 0xffffff, 0, 1.36, -0.2, 1.5, 0.1, 2.0, { r: 0.05 });
    b.box('snow', 0xffffff, 0, 0.87, 1.4, 1.6, 0.08, 1.0, { r: 0.04 });
    for (const [wx, wz] of [[0.85, 1.25], [-0.85, 1.25], [0.85, -1.3], [-0.85, -1.3]]) b.cyl('paint', 0x15151a, wx, 0.34, wz, 0.34, 0.26, 0.34, { az: Math.PI / 2 });
    for (const s of [1, -1]) { b.box('emit', 0xfff3c0, s * 0.62, 0.62, 2.0, 0.3, 0.14, 0.04, { i: 0.6 }); b.box('emit', 0xff3030, s * 0.66, 0.66, -2.0, 0.28, 0.12, 0.04, { i: 0.6 }); }
  });
}
export function fence(b, x1, z1, x2, z2, color = 0xf4efe6, h = 1.0) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
  b.frame(x1, 0, z1, ry, () => {
    const n = Math.max(1, Math.round(len / 0.3));
    for (let i = 0; i <= n; i++) {
      const zz = i * len / n;
      b.box('paint', color, 0, h / 2, zz, 0.08, h, 0.1);
      b.box('snow', 0xffffff, 0, h + 0.03, zz, 0.11, 0.07, 0.13);
    }
    b.box('paint', color, -0.06, h * 0.75, len / 2, 0.04, 0.09, len);
    b.box('paint', color, -0.06, h * 0.3, len / 2, 0.04, 0.09, len);
  });
}
export function snowman(b, x, z, s = 1) {
  b.sphere('snow', 0xffffff, x, 0.45 * s, z, 0.9 * s);
  b.sphere('snow', 0xffffff, x, 1.1 * s, z, 0.65 * s);
  b.sphere('snow', 0xffffff, x, 1.6 * s, z, 0.45 * s);
  b.cone('paint', 0xff7b1c, x, 1.6 * s, z + 0.3 * s, 0.05 * s, 0.25 * s, { ax: Math.PI / 2 });
  b.cyl('paint', 0x1a1a1a, x, 1.9 * s, z, 0.2 * s, 0.25 * s);
  b.cyl('paint', 0x1a1a1a, x, 1.79 * s, z, 0.3 * s, 0.03 * s);
  b.torus('fabric', 0xc8102e, x, 1.38 * s, z, 0.42 * s, { t: 0.15, ax: Math.PI / 2 });
  for (const sd of [1, -1]) b.sphere('paint', 0x111111, x + sd * 0.08 * s, 1.68 * s, z + 0.19 * s, 0.05 * s);
}
export function bench(b, x, z, ry) {
  b.frame(x, 0, z, ry, () => {
    b.box('plank', 0x9b6b3d, 0, 0.45, 0, 1.6, 0.06, 0.45, { r: 0.02 });
    b.box('plank', 0x9b6b3d, 0, 0.75, -0.2, 1.6, 0.35, 0.05, { r: 0.02 });
    for (const s of [1, -1]) b.box('metal', 0x222222, s * 0.7, 0.22, 0, 0.06, 0.45, 0.4);
    b.box('snow', 0xffffff, 0, 0.5, 0, 1.55, 0.05, 0.4, { r: 0.02 });
  });
}

// ---------- radiowóz ----------
export function createPoliceCar() {
  const g = new THREE.Group();
  const body = G(g);
  M(Geo.rbox(1.8, 0.6, 4.1, 0.25), 0xf2f4f8, body, 0, 0.55, 0, 1, 1, 1, 0, 0, 0, { rough: 0.3 });
  M(Geo.rbox(1.82, 0.22, 4.12, 0.08), 0x1b3a8a, body, 0, 0.6, 0, 1, 1, 1, 0, 0, 0, { rough: 0.3 });
  M(Geo.rbox(1.6, 0.55, 2.1, 0.22), 0xf2f4f8, body, 0, 1.05, -0.2, 1, 1, 1, 0, 0, 0, { rough: 0.3 });
  M(Geo.rbox(1.63, 0.42, 1.9, 0.18), 0x9fc6ff, body, 0, 1.05, -0.2, 1, 1, 1, 0, 0, 0, { rough: 0.2, metal: 0.4, transparent: true, opacity: 0.55 });
  for (const [x, z] of [[0.85, 1.25], [-0.85, 1.25], [0.85, -1.3], [-0.85, -1.3]]) M(Geo.cyl(14), 0x15151a, body, x, 0.34, z, 0.68, 0.26, 0.68, 0, 0, Math.PI / 2);
  const bar = G(body, 0, 1.38, -0.2);
  M(Geo.rbox(1.0, 0.1, 0.3, 0.04), 0x222222, bar);
  const red = M(Geo.rbox(0.42, 0.14, 0.26, 0.05), 0xff2030, bar, 0.26, 0.08, 0, 1, 1, 1, 0, 0, 0, { emit: true });
  const blue = M(Geo.rbox(0.42, 0.14, 0.26, 0.05), 0x2050ff, bar, -0.26, 0.08, 0, 1, 1, 1, 0, 0, 0, { emit: true });
  red.material = red.material.clone(); blue.material = blue.material.clone();
  for (const s of [1, -1]) M(Geo.box(0), 0xfff3c0, body, s * 0.62, 0.62, 2.05, 0.3, 0.14, 0.04, 0, 0, 0, { emit: true });
  const lightR = new THREE.PointLight(0xff2030, 0, 14, 1.6); lightR.position.set(0.5, 1.6, 0); g.add(lightR);
  const lightB = new THREE.PointLight(0x2050ff, 0, 14, 1.6); lightB.position.set(-0.5, 1.6, 0); g.add(lightB);
  g.body = body;
  g.t = 0;
  g.flash = (dt, on = true) => {
    g.t += dt;
    const ph = Math.floor(g.t * 6) % 2;
    red.material.color.setRGB(ph && on ? 4 : 0.4, 0.1, 0.12);
    blue.material.color.setRGB(0.1, 0.2, !ph && on ? 4 : 0.4);
    lightR.intensity = on && ph ? 25 : 0; lightB.intensity = on && !ph ? 25 : 0;
  };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- helikopter policyjny ----------
export function createHelicopter() {
  const g = new THREE.Group();
  M(Geo.sphere(18), 0x1b3a8a, g, 0, 0, 0, 1.6, 1.3, 2.6, 0, 0, 0, { rough: 0.3 });
  M(Geo.sphere(16), 0x9fc6ff, g, 0, 0.15, 0.75, 1.3, 0.9, 1.2, 0, 0, 0, { rough: 0.2, metal: 0.3 });
  M(Geo.cyl(10), 0x1b3a8a, g, 0, 0.15, -2.2, 0.3, 0.3, 2.6, Math.PI / 2);
  M(Geo.box(0), 0xf2f4f8, g, 0, 0.6, -3.4, 0.06, 0.8, 0.5);
  for (const s of [1, -1]) M(Geo.box(0), 0x333333, g, s * 0.6, -0.8, 0, 0.08, 0.08, 2.2);
  const rotor = G(g, 0, 0.75, 0);
  M(Geo.box(0), 0x222222, rotor, 0, 0, 0, 7, 0.04, 0.25); M(Geo.box(0), 0x222222, rotor, 0, 0, 0, 0.25, 0.04, 7);
  const spot = new THREE.SpotLight(0xeaf2ff, 600, 60, 0.28, 0.4, 1.2);
  spot.position.set(0, -0.6, 0.6);
  g.add(spot); g.add(spot.target);
  spot.target.position.set(0, -20, 4);
  // widoczny stożek światła
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xdbe8ff, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5, 20, 20, 1, true), coneMat);
  beam.position.set(0, -10.6, 0.6);
  g.add(beam);
  g.rotor = rotor; g.spot = spot; g.beam = beam;
  return g;
}
