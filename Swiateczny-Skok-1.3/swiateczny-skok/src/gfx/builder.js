// Builder – składa statyczną scenerię z prymitywów i łączy ją w kilka siatek
// (po jednej na materiał). Dzięki temu całe miasto rysuje się w kilkunastu wywołaniach.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex } from './textures.js';

const geoCache = new Map();
function cached(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv1'); geoCache.set(key, g); }
  return g;
}
// Gęstość siatek – gładkie, zaokrąglone kształty (mniej „kanciaste”)
const DS = (seg, min) => Math.max(min, Math.round(seg * 1.7));
export const Geo = {
  box: (r = 0) => cached('box' + r, () => (r > 0 ? new RoundedBoxGeometry(1, 1, 1, 4, r) : new THREE.BoxGeometry(1, 1, 1))),
  rbox: (w, h, d, r) => cached(`rb${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}_${r}`, () => new RoundedBoxGeometry(w, h, d, r < 0.06 ? 2 : 4, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))),
  sphere: (seg = 20) => cached('sph' + seg, () => { const n = DS(seg, 16); return new THREE.SphereGeometry(0.5, n, Math.max(10, n * 0.7 | 0)); }),
  hemi: (seg = 20) => cached('hemi' + seg, () => { const n = DS(seg, 16); return new THREE.SphereGeometry(0.5, n, n / 2 | 0, 0, Math.PI * 2, 0, Math.PI / 2); }),
  cyl: (seg = 16, top = 0.5, bot = 0.5) => cached(`cyl${seg}_${top}_${bot}`, () => new THREE.CylinderGeometry(top, bot, 1, DS(seg, 12))),
  cone: (seg = 16) => cached('cone' + seg, () => new THREE.ConeGeometry(0.5, 1, DS(seg, 12))),
  torus: (t = 0.12, seg = 24, arc = Math.PI * 2) => cached(`tor${t}_${seg}_${arc.toFixed(2)}`, () => new THREE.TorusGeometry(0.5, t, 14, DS(seg, 24), arc)),
  capsule: (r = 0.5, l = 1) => cached(`cap${r}_${l}`, () => new THREE.CapsuleGeometry(r, l, 10, 26)),
  prism: () => cached('prism', () => {
    // trójkątny graniastosłup – dachy dwuspadowe (szczyt wzdłuż osi X)
    const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5); g.rotateY(Math.PI / 2);
    return g;
  }),
  plane: () => cached('plane', () => new THREE.PlaneGeometry(1, 1)),
  circle: (seg = 24) => cached('circ' + seg, () => new THREE.CircleGeometry(0.5, seg)),
  lathe: (key, pts, seg = 20) => cached('lathe' + key, () => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg)),
};

// ---------- Materiały ----------
const matCache = new Map();
export function material(key) {
  if (matCache.has(key)) return matCache.get(key);
  let m;
  const std = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...o });
  switch (key) {
    case 'paint': m = std(); break;
    case 'gloss': m = std({ roughness: 0.3 }); break;
    case 'metal': m = std({ roughness: 0.35, metalness: 0.75 }); break;
    case 'fabric': m = std({ roughness: 1 }); break;
    case 'snow': m = std({ map: Tex.snow(), roughness: 0.95, color: 0xffffff }); break;
    case 'brick': m = std({ map: Tex.brick() }); break;
    case 'siding': m = std({ map: Tex.siding() }); break;
    case 'roof': m = std({ map: Tex.roof(), roughness: 0.9 }); break;
    case 'plank': m = std({ map: Tex.plank(), roughness: 0.65 }); break;
    case 'wall0': m = std({ map: Tex.wallpaper(0) }); break;
    case 'wall1': m = std({ map: Tex.wallpaper(1) }); break;
    case 'wall2': m = std({ map: Tex.wallpaper(2) }); break;
    case 'wall3': m = std({ map: Tex.wallpaper(3) }); break;
    case 'tile': m = std({ map: Tex.tile(), roughness: 0.35 }); break;
    case 'checker': m = std({ map: Tex.checker(), roughness: 0.4 }); break;
    case 'carpet': m = std({ map: Tex.carpet(), roughness: 1 }); break;
    case 'concrete': m = std({ map: Tex.concrete(), roughness: 0.95 }); break;
    case 'asphalt': m = std({ map: Tex.asphalt(), roughness: 0.9 }); break;
    case 'emit': m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); break;
    case 'window': m = new THREE.MeshBasicMaterial({ vertexColors: true, map: Tex.window(), toneMapped: false }); break;
    case 'glass': m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.35, depthWrite: false }); break;
    default: m = std();
  }
  m.userData.key = key;
  matCache.set(key, m);
  return m;
}

// Materiał jednokolorowy dla obiektów dynamicznych.
const solidCache = new Map();
export function solid(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (solidCache.has(key)) return solidCache.get(key);
  let m;
  if (opts.emit) m = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: !!opts.transparent, opacity: opts.opacity ?? 1 });
  else m = new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.75, metalness: opts.metal ?? 0, map: opts.map || null, transparent: !!opts.transparent, opacity: opts.opacity ?? 1, emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 1 });
  solidCache.set(key, m);
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();
export function trs(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

export class Builder {
  constructor() {
    this.parts = new Map(); // key -> [geometries]
    this.stack = [new THREE.Matrix4()];
  }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) {
    this.stack.push(this.top.clone().multiply(trs(x, y, z, s, s, s, 0, ry, 0)));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  frame(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, s); fn(); this.pop(); }

  add(key, color, geo, local, uvScale = 1, intensity = 1) {
    const g = geo.clone();
    const m = this.top.clone().multiply(local);
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(color);
    // drobna losowa wariacja koloru dodaje „ręcznie malowany” wygląd
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r * intensity; col[i * 3 + 1] = _c.g * intensity; col[i * 3 + 2] = _c.b * intensity; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uvScale && g.attributes.uv) projectUV(g, uvScale);
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return g;
  }
  box(key, color, x, y, z, w, h, d, o = {}) {
    const r = o.r ?? 0;
    const geo = r > 0 ? Geo.rbox(w, h, d, r) : Geo.box(0);
    const local = r > 0 ? trs(x, y, z, 1, 1, 1, o.rx, o.ry, o.rz) : trs(x, y, z, w, h, d, o.rx, o.ry, o.rz);
    return this.add(key, color, geo, local, o.uv ?? 1, o.i ?? 1);
  }
  sphere(key, color, x, y, z, sx, sy = sx, sz = sx, o = {}) { return this.add(key, color, Geo.sphere(o.seg ?? 18), trs(x, y, z, sx, sy, sz, o.rx, o.ry, o.rz), o.uv ?? 0, o.i ?? 1); }
  cyl(key, color, x, y, z, rx, h, rz = rx, o = {}) { return this.add(key, color, Geo.cyl(o.seg ?? 16, o.top ?? 0.5, o.bot ?? 0.5), trs(x, y, z, rx * 2, h, rz * 2, o.ax, o.ay, o.az), o.uv ?? 0, o.i ?? 1); }
  cone(key, color, x, y, z, r, h, o = {}) { return this.add(key, color, Geo.cone(o.seg ?? 16), trs(x, y, z, r * 2, h, r * 2, o.ax, o.ay, o.az), 0, o.i ?? 1); }
  torus(key, color, x, y, z, s, o = {}) { return this.add(key, color, Geo.torus(o.t ?? 0.12, o.seg ?? 24, o.arc), trs(x, y, z, s, s, s * (o.sz ?? 1), o.ax, o.ay, o.az), 0, o.i ?? 1); }
  prism(key, color, x, y, z, w, h, d, o = {}) { return this.add(key, color, Geo.prism(), trs(x, y, z, w, h, d, 0, o.ry ?? 0, 0), o.uv ?? 1, o.i ?? 1); }
  plane(key, color, x, y, z, w, h, o = {}) { return this.add(key, color, Geo.plane(), trs(x, y, z, w, h, 1, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0), o.uv ?? 1, o.i ?? 1); }

  build(opts = {}) {
    const group = new THREE.Group();
    const chunk = opts.chunk ?? 0;
    const buckets = new Map();
    for (const [key, list] of this.parts) {
      for (const g of list) {
        let k = key;
        if (chunk) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          const c = g.boundingSphere.center, big = g.boundingSphere.radius > chunk;
          k = big ? key + '|big' : key + '|' + Math.floor(c.x / chunk) + '_' + Math.floor(c.z / chunk);
        }
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(g);
      }
    }
    for (const [bk, list] of buckets) {
      const key = bk.split('|')[0];
      if (!list.length) continue;
      // dziel duże bufory, aby frustum culling nadal działał
      const geo = mergeGeometries(list, false);
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material(key));
      const isEmit = key === 'emit' || key === 'window' || key === 'glass';
      mesh.castShadow = !isEmit && opts.shadows !== false;
      mesh.receiveShadow = !isEmit;
      mesh.name = 'static_' + key;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

// Rzutowanie UV w przestrzeni świata – tekstury mają stałą skalę w metrach.
const _n = new THREE.Vector3();
function projectUV(g, scale) {
  const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    _n.set(nr.getX(i), nr.getY(i), nr.getZ(i));
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u * scale * 0.5, v * scale * 0.5);
  }
}

// Pojedyncza siatka (np. obiekt interaktywny) z kolorem.
export function mesh(geo, color, opts = {}) {
  const m = new THREE.Mesh(geo, solid(color, opts));
  m.castShadow = !opts.emit && opts.shadow !== false; m.receiveShadow = !opts.emit;
  return m;
}
