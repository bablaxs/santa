// Miasteczko – otwarty świat: domy, ulice, plac z choinką, restauracja, komisariat, lombard, więzienie.
import * as THREE from 'three';
import { Builder, Geo, material, trs } from '../gfx/builder.js';
import { pine, lampPost, car, fence, snowman, bench, createGiftBox, GIFT_COLORS } from '../gfx/models.js';
import { createSky, Snow, Footprints } from '../gfx/effects.js';
import { Tex } from '../gfx/textures.js';
import { Location, nightLights } from './location.js';
import { makeHouses, SPECIAL } from './housedata.js';
import { NavGrid } from '../ai/nav.js';
import { rng, clamp } from '../core/util.js';

const ROADS = [-72, -36, 0, 36, 72];
const ROAD_W = 8;
const LIGHT_COLS = [0xff3b4e, 0x3bff8a, 0xffd23b, 0x3bb5ff, 0xff7b2e, 0xd07bff];

export class Town extends Location {
  constructor(game) {
    super(game, 'town');
    this.outdoor = true;
    this.houses = makeHouses();
    this.lamps = [];
    this.xmas = []; // [x,y,z,colorIndex]
    this.chimneys = [];
    this.windowsLit = [];
    this.build();
  }

  // przekształcenie lokalnych współrzędnych domu do świata
  L(h, lx, lz) {
    const c = Math.cos(h.ry), s = Math.sin(h.ry);
    return { x: h.cx + lx * c + lz * s, z: h.cz - lx * s + lz * c };
  }
  boxL(h, lx, ly, lz, sx, sy, sz, opts = {}) {
    const a = this.L(h, lx - sx / 2, lz - sz / 2), b = this.L(h, lx + sx / 2, lz + sz / 2);
    return this.world.add({ minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: ly - sy / 2, maxY: ly + sy / 2, minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z), ...opts });
  }

  build() {
    const g = this.game, q = g.q;
    const scene = this.scene;
    scene.background = new THREE.Color(0x0b1433);
    scene.fog = new THREE.FogExp2(0x1a2a5a, 0.0095);
    this.sky = createSky();
    scene.add(this.sky);
    const L = nightLights(scene, q, { hemi: 0.9, moon: 1.25, shadowRange: 45 });
    this.moonLight = L.moon; this.hemi = L.hemi;

    const b = new Builder();
    this.buildGround(b);
    this.buildPlaza(b);
    for (const h of this.houses) this.buildHouse(b, h);
    this.buildPolice(b);
    this.buildDiner(b);
    this.buildShop(b);
    this.buildPrison(b);
    this.buildStreetProps(b);
    this.buildForest(b);
    this.static = b.build({ chunk: 40 });
    scene.add(this.static);
    this.buildXmasLights();
    this.buildLightPools();

    // pula świateł punktowych przypisywana do najbliższych latarni
    this.lightPool = [];
    for (let i = 0; i < q.lights; i++) {
      const l = new THREE.PointLight(0xffc98a, 0, 16, 1.5);
      scene.add(l); this.lightPool.push(l);
    }
    // gwiazda choinki – stałe światło
    const starL = new THREE.PointLight(0xffd27a, 40, 30, 1.6);
    starL.position.set(0, 17, 0); scene.add(starL);

    this.snow = new Snow(q.snow, 50);
    scene.add(this.snow.points);
    this.footprints = new Footprints(400);
    scene.add(this.footprints.mesh);

    // nawigacja dla policjantów i psów
    this.nav = new NavGrid([{ y: 0, minX: -150, maxX: 150, minZ: -150, maxZ: 150 }], 1);
    this.nav.bake(this.world, 0.4, (bx) => bx.solid && bx.maxY > 0.3 && bx.minY < 1.5 && !bx.roof);
  }

  // ---------------- teren ----------------
  buildGround(b) {
    b.box('snow', 0xffffff, 0, -0.5, 0, 520, 1, 520, { uv: 0.25 });
    this.world.addBox(0, -0.5, 0, 600, 1, 600, { sight: false, cam: false, ground: true, navIgnore: true });
    // drogi
    for (const r of ROADS) {
      b.box('asphalt', 0xa7afc4, r, 0.01, 0, ROAD_W, 0.04, 160, { uv: 0.3 });
      b.box('asphalt', 0xa7afc4, 0, 0.012, r, 160, 0.04, ROAD_W, { uv: 0.3 });
      // chodniki
      for (const s of [-1, 1]) {
        b.box('concrete', 0xd4d9e6, r + s * (ROAD_W / 2 + 0.8), 0.06, 0, 1.6, 0.12, 160, { uv: 0.6 });
        b.box('concrete', 0xd4d9e6, 0, 0.065, r + s * (ROAD_W / 2 + 0.8), 160, 0.12, 1.6, { uv: 0.6 });
        // zaspy przy krawężnikach
        b.box('snow', 0xffffff, r + s * (ROAD_W / 2 + 0.05), 0.08, 0, 0.35, 0.16, 160, { r: 0.07, uv: 0.5 });
      }
      // ślady opon
      for (const s of [-1.2, 1.2]) { b.box('paint', 0x8c94aa, r + s, 0.035, 0, 0.35, 0.01, 160); b.box('paint', 0x8c94aa, 0, 0.037, r + s, 160, 0.01, 0.35); }
    }
    // droga do więzienia
    b.box('asphalt', 0xa7afc4, -96, 0.01, 0, 40, 0.04, ROAD_W, { uv: 0.3 });
    // zamarznięty staw
    b.cyl('gloss', 0x9cc4e8, 92, 0.02, 92, 9, 0.06, 7, { seg: 32 });
    b.torus('snow', 0xffffff, 92, 0.05, 92, 18.5, { t: 0.04, seg: 40, ax: Math.PI / 2, sz: 0.78 });
  }

  // ---------------- plac z choinką ----------------
  buildPlaza(b) {
    b.cyl('concrete', 0xdfe2ee, 0, 0.07, 0, 15, 0.14, 15, { seg: 48 });
    b.cyl('concrete', 0xc4c9da, 0, 0.09, 0, 5.4, 0.18, 5.4, { seg: 32 });
    // ogromna choinka
    const lights = [];
    b.cyl('paint', 0x5b3a26, 0, 1.2, 0, 0.6, 2.4);
    for (let j = 0; j < 7; j++) {
      const w = 5.2 - j * 0.68, h = 3.6 - j * 0.25, y = 1.6 + j * 2.0 + h / 2;
      b.cone('paint', j % 2 ? 0x1f5a45 : 0x18503c, 0, y, 0, w, h, { seg: 24 });
      b.cone('snow', 0xffffff, 0, y + h * 0.15, 0, w * 0.82, h * 0.7, { seg: 24 });
      const n = Math.round(w * 6);
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + j * 0.7; lights.push([Math.cos(a) * w * 0.92, y - h * 0.42, Math.sin(a) * w * 0.92]); }
      // bombki
      for (let k = 0; k < Math.round(w * 2); k++) { const a = k / Math.round(w * 2) * Math.PI * 2 + j; b.sphere('gloss', GIFT_COLORS[(k + j) % 8], Math.cos(a) * w * 0.75, y - h * 0.2, Math.sin(a) * w * 0.75, 0.4); }
    }
    // spirala girland
    for (let k = 0; k < 160; k++) { const t = k / 160, a = t * Math.PI * 9, r = 5 * (1 - t) + 0.4, y = 2 + t * 14; lights.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    lights.forEach((p, i) => this.xmas.push([p[0], p[1], p[2], i % LIGHT_COLS.length]));
    // gwiazda
    b.sphere('emit', 0xffd27a, 0, 17.2, 0, 1.2, 1.2, 0.5, { i: 4 });
    for (let k = 0; k < 5; k++) b.cone('emit', 0xffd27a, Math.cos(k * 1.2566 + 1.57) * 0.7, 17.2 + Math.sin(k * 1.2566 + 1.57) * 0.7, 0, 0.3, 0.9, { i: 4, az: k * 1.2566 });
    // ogromne prezenty pod choinką
    [[3, 1, 1.6, 1.4, 1.6, 0], [-2.8, 1.8, 1.2, 1.0, 1.2, 1], [1.5, -3.2, 2, 1.2, 1.4, 2], [-1.5, -3, 1, 1.6, 1, 3], [-3.2, -1.2, 1.4, 0.9, 1.4, 4]].forEach(([x, z, w, h, d, i]) => {
      b.box('gloss', GIFT_COLORS[i], x, h / 2 + 0.18, z, w, h, d, { r: 0.06 });
      b.box('gloss', 0xffd166, x, h / 2 + 0.18, z, w * 0.18, h * 1.01, d * 1.01);
      b.box('gloss', 0xffd166, x, h / 2 + 0.18, z, w * 1.01, h * 1.01, d * 0.18);
    });
    this.world.addBox(0, 4, 0, 6, 8, 6, { tag: 'tree' });
    // ławki, latarnie, stragany
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + Math.PI / 8, x = Math.cos(a) * 11, z = Math.sin(a) * 11;
      bench(b, x, z, -a - Math.PI / 2);
      const p = lampPost(b, Math.cos(a + 0.39) * 13.5, Math.sin(a + 0.39) * 13.5);
      this.lamps.push(p);
      this.world.addBox(x, 0.5, z, 1.4, 1, 1.4);
    }
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 8, z = Math.sin(a) * 8;
      b.frame(x, 0, z, -a + Math.PI / 2, () => {
        b.box('plank', 0x8a5a36, 0, 1.1, 0, 2.6, 2.2, 1.8, { uv: 1 });
        b.prism('paint', 0xb5122a, 0, 2.2, 0, 3.0, 0.8, 2.3);
        b.prism('snow', 0xffffff, 0, 2.28, 0, 3.05, 0.78, 2.0);
        b.box('emit', 0xffcf80, 0, 1.3, 0.92, 2.2, 0.8, 0.05, { i: 1.2 });
        b.box('plank', 0x6b4528, 0, 0.95, 1.1, 2.6, 0.1, 0.5);
        for (let i = 0; i < 9; i++) this.xmas.push([0, 0, 0, i % 6, x, z, -a + Math.PI / 2, -1.3 + i * 0.32, 2.2, 1.2]);
      });
      this.world.addBox(x, 1.1, z, 2.8, 2.2, 2.8);
    }
    snowman(b, 9.5, -12, 1.1);
    snowman(b, -12.5, 9, 0.9);
  }

  // ---------------- dom ----------------
  buildHouse(b, h) {
    const floorsH = h.type === 'villa' ? 3.2 : 3.0;
    const top = h.floors * floorsH;
    const rh = h.type === 'block' ? 0 : h.type === 'villa' ? 3.4 : h.type === 'mid' ? 3.0 : 2.7;
    const wallMat = h.type === 'small' ? 'siding' : h.type === 'block' ? 'brick' : h.type === 'mid' ? (h.id % 2 ? 'brick' : 'siding') : 'concrete';
    const W = h.w, D = h.d;
    h.top = top; h.rh = rh; h.ridge = top + rh;
    const rr = rng(h.seed);
    b.frame(h.cx, 0, h.cz, h.ry, () => {
      // fundament i ściany
      b.box('concrete', 0x9aa0b0, 0, 0.25, 0, W + 0.3, 0.5, D + 0.3);
      b.box(wallMat, h.wall, 0, top / 2 + 0.25, 0, W, top - 0.5 + 0.01, D, { uv: 1 });
      // narożniki
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', 0xf6f2ea, sx * W / 2, top / 2 + 0.25, sz * D / 2, 0.25, top - 0.5, 0.25);
      // gzymsy pięter
      for (let f = 1; f < h.floors; f++) b.box('paint', 0xf6f2ea, 0, f * floorsH, 0, W + 0.12, 0.18, D + 0.12);
      if (rh > 0) {
        // szczyty i dach
        b.prism(wallMat, h.wall, 0, top, 0, W, rh, D, { uv: 1 });
        b.prism('roof', h.roof, 0, top - 0.05, 0, W + 1.0, rh + 0.25, D + 1.2, { uv: 1.2 });
        const slope = (rh + 0.25) / ((D + 1.2) / 2), sd = D + 0.8;
        b.prism('snow', 0xffffff, 0, top - 0.05 + slope * 0.2 + 0.06, 0, W + 1.1, slope * sd / 2, sd, { uv: 0.6 });
        // podbitka / deska czołowa
        for (const sz of [-1, 1]) b.box('paint', 0xf6f2ea, 0, top - 0.04, sz * (D / 2 + 0.6), W + 1.0, 0.16, 0.08);
        // sople
        for (let i = 0; i < W * 3; i++) { if (rr() < 0.4) continue; const x = -W / 2 + i / 3 + 0.2, l = 0.15 + rr() * 0.45; for (const sz of [-1, 1]) b.cone('gloss', 0xdff1ff, x, top - 0.12 - l / 2, sz * (D / 2 + 0.62), 0.04, l, { seg: 5, ax: Math.PI }); }
      } else {
        // płaski dach kamienicy z attyką
        b.box('concrete', 0x7b8194, 0, top + 0.1, 0, W + 0.4, 0.2, D + 0.4);
        b.box('snow', 0xffffff, 0, top + 0.23, 0, W - 0.2, 0.08, D - 0.2);
        for (const sz of [-1, 1]) b.box('paint', 0xf6f2ea, 0, top + 0.5, sz * (D / 2 + 0.1), W + 0.4, 0.6, 0.25);
        for (const sx of [-1, 1]) b.box('paint', 0xf6f2ea, sx * (W / 2 + 0.1), top + 0.5, 0, 0.25, 0.6, D + 0.4);
        b.box('concrete', 0x8a8f9f, -3, top + 1.2, -2, 2, 2, 2);
        b.box('snow', 0xffffff, -3, top + 2.25, -2, 2.1, 0.12, 2.1);
      }
      // komin
      const chx = W * 0.28, chz = -D * 0.2;
      const chBase = rh > 0 ? top + rh * (1 - Math.abs(chz) / (D / 2 + 0.6)) - 0.4 : top;
      const chTop = (rh > 0 ? top + rh : top) + 1.3;
      b.box('brick', 0x9c4a3a, chx, (chBase + chTop) / 2, chz, 1.0, chTop - chBase, 1.0, { uv: 2 });
      b.box('concrete', 0x6e6e78, chx, chTop + 0.06, chz, 1.2, 0.14, 1.2);
      b.box('snow', 0xffffff, chx, chTop + 0.16, chz, 1.15, 0.07, 1.15, { r: 0.03 });
      b.box('paint', 0x15101a, chx, chTop + 0.2, chz, 0.6, 0.04, 0.6);
      const cw = this.L(h, chx, chz);
      h.chimney = { x: cw.x, y: chTop + 0.2, z: cw.z };
      this.chimneys.push(h.chimney);
      this.boxL(h, chx, (chBase + chTop) / 2, chz, 1.0, chTop - chBase, 1.0, { tag: 'chimney' });
      // okna
      const winRows = h.floors;
      const lit = (i) => rr() < (h.type === 'block' ? 0.45 : 0.6);
      for (let f = 0; f < winRows; f++) {
        const y = f * floorsH + 1.7;
        const nx = Math.max(2, Math.floor(W / 2.4));
        for (const sz of [-1, 1]) {
          for (let i = 0; i < nx; i++) {
            const x = -W / 2 + (i + 0.5) * W / nx;
            if (f === 0 && sz === 1 && Math.abs(x) < 1.0 && h.type !== 'block') continue; // drzwi
            this.window(b, x, y, sz * (D / 2 + 0.02), 0, lit(), h.type === 'small');
          }
        }
        for (const sx of [-1, 1]) {
          const nz = Math.max(1, Math.floor(D / 3));
          for (let i = 0; i < nz; i++) this.window(b, sx * (W / 2 + 0.02), y, -D / 2 + (i + 0.5) * D / nz, Math.PI / 2, lit(), false);
        }
      }
      // drzwi frontowe z wieńcem
      const dz = D / 2 + 0.03;
      b.box('paint', 0xf6f2ea, 0, 1.25, dz, 1.4, 2.5, 0.12);
      b.box('gloss', h.type === 'villa' ? 0x2c1d14 : rr.pick([0x8b1e2d, 0x1f4d3a, 0x2b3f6b, 0x6b3b1e]), 0, 1.2, dz + 0.04, 1.1, 2.3, 0.1);
      b.sphere('metal', 0xffc23d, 0.38, 1.15, dz + 0.12, 0.08);
      b.torus('paint', 0x1d5a3c, 0, 1.75, dz + 0.12, 0.6, { t: 0.18 });
      b.sphere('paint', 0xc8102e, 0, 1.5, dz + 0.16, 0.18, 0.12, 0.08);
      b.box('concrete', 0xb5bac8, 0, 0.12, dz + 0.6, 2.0, 0.24, 1.2);
      b.box('snow', 0xffffff, 0, 0.26, dz + 0.75, 1.9, 0.05, 0.8, { r: 0.02 });
      b.sphere('emit', 0xffd59a, 0.95, 2.4, dz + 0.15, 0.18, 0.22, 0.18, { i: 2 });
      // daszek nad drzwiami
      b.prism('roof', h.roof, 0, 2.6, dz + 0.5, 2.0, 0.6, 1.2);
      b.prism('snow', 0xffffff, 0, 2.68, dz + 0.5, 2.05, 0.55, 0.9);
      // ścieżka
      b.box('concrete', 0xc7ccd9, 0, 0.03, dz + 3.5, 1.4, 0.05, 5);
      if (h.type === 'villa') {
        // kolumny i garaż
        for (const sx of [-1, 1]) { b.cyl('paint', 0xf6f2ea, sx * 1.6, 1.6, dz + 1.0, 0.22, 3.2, 0.22, { seg: 14 }); }
        b.box('paint', 0xf6f2ea, 0, 3.3, dz + 0.9, 4.0, 0.3, 2.0);
        b.box('snow', 0xffffff, 0, 3.5, dz + 0.9, 3.9, 0.1, 1.9);
        b.box('concrete', h.wall, W / 2 + 2.8, 1.5, 0.5, 5.4, 3, 7);
        b.box('paint', 0xdedede, W / 2 + 2.8, 1.25, 4.02, 4, 2.4, 0.08);
        for (let k = 0; k < 6; k++) b.box('paint', 0xc4c4c4, W / 2 + 2.8, 0.3 + k * 0.4, 4.07, 4, 0.04, 0.04);
        b.box('snow', 0xffffff, W / 2 + 2.8, 3.07, 0.5, 5.4, 0.14, 7, { r: 0.04 });
        this.boxL(h, W / 2 + 2.8, 1.5, 0.5, 5.4, 3, 7);
        // balkon
        b.box('paint', 0xf6f2ea, -W / 4, floorsH + 0.1, dz + 0.7, 3, 0.2, 1.4);
        for (let k = 0; k < 10; k++) b.cyl('paint', 0xf6f2ea, -W / 4 - 1.4 + k * 0.31, floorsH + 0.6, dz + 1.35, 0.04, 0.8);
        b.box('paint', 0xf6f2ea, -W / 4, floorsH + 1.0, dz + 1.35, 3, 0.08, 0.1);
      }
      // ogródek: krzewy i choinka
      for (const sx of [-1, 1]) { b.sphere('paint', 0x234f3a, sx * (W / 2 - 0.8), 0.45, D / 2 + 0.9, 1.2, 0.9, 0.9); b.sphere('snow', 0xffffff, sx * (W / 2 - 0.8), 0.75, D / 2 + 0.9, 1.0, 0.45, 0.75); }
    });
    // kolizje domu
    this.boxL(h, 0, top / 2, 0, W, top, D, { wall: true, tag: 'house', ref: h });
    if (rh > 0) {
      const halfD = D / 2 + 0.6, cz = h.cz;
      const roofBox = this.boxL(h, 0, top + rh / 2, 0, W + 1.0, rh, D + 1.2, { roof: true, ref: h, sight: true, cam: true });
      roofBox.heightAt = (x, z) => top + rh * clamp(1 - Math.abs(z - cz) / halfD, 0, 1) + 0.15;
      roofBox.minY = top - 0.1;
    } else {
      this.boxL(h, 0, top + 0.1, 0, W + 0.4, 0.2, D + 0.4, { roof: true, ref: h });
      for (const sz of [-1, 1]) this.boxL(h, 0, top + 0.5, sz * (D / 2 + 0.1), W + 0.4, 0.6, 0.25);
      for (const sx of [-1, 1]) this.boxL(h, sx * (W / 2 + 0.1), top + 0.5, 0, 0.25, 0.6, D + 0.4);
      this.boxL(h, -3, top + 1.2, -2, 2, 2, 2);
    }
    // ważne punkty
    const park = this.L(h, -W * 0.22, 0);
    h.park = { x: park.x, y: rh > 0 ? top + rh + 0.05 : top + 0.25, z: park.z, ry: h.ry + Math.PI / 2 };
    const door = this.L(h, 0, D / 2 + 1.3);
    h.door = { x: door.x, y: 0, z: door.z, ry: h.ry };
    const win = this.L(h, W / 2 + 1.2, -D * 0.2);
    h.windowExit = { x: win.x, y: 0, z: win.z };
    const roofStand = this.L(h, -W * 0.22, rh > 0 ? 0.9 : 1.5);
    h.roofStand = { x: roofStand.x, z: roofStand.z };
    h.label = { x: h.cx, y: h.ridge + 3, z: h.cz };
    // podwórko, płot i buda
    this.buildYard(b, h);
  }

  window(b, x, y, z, ry, lit, shutters) {
    b.frame(x, y, z, ry, () => {
      b.box('paint', 0xf6f2ea, 0, 0, 0, 1.25, 1.45, 0.12);
      if (lit) b.plane('window', 0xffffff, 0, 0, 0.065, 1.05, 1.25, { uv: 0, i: 1.4 });
      else b.plane('paint', 0x1c2547, 0, 0, 0.065, 1.05, 1.25, { uv: 0 });
      b.box('paint', 0xf6f2ea, 0, 0, 0.08, 0.06, 1.25, 0.04);
      b.box('paint', 0xf6f2ea, 0, 0.1, 0.08, 1.05, 0.06, 0.04);
      b.box('paint', 0xf6f2ea, 0, -0.75, 0.12, 1.45, 0.1, 0.28);
      b.box('snow', 0xffffff, 0, -0.68, 0.14, 1.4, 0.06, 0.24);
      if (shutters) for (const s of [-1, 1]) b.box('paint', 0x2e5a48, s * 0.82, 0, 0.04, 0.35, 1.4, 0.06);
    });
    if (lit) this.windowsLit.push(1);
  }

  buildYard(b, h) {
    const l = h.lot, inset = 0.8;
    const x0 = l.x0 + inset, x1 = l.x1 - inset, z0 = l.z0 + inset, z1 = l.z1 - inset;
    h.yard = { x0, x1, z0, z1 };
    const fc = h.type === 'villa' ? 0x2b2b30 : 0xf4efe6;
    const fh = h.type === 'villa' ? 1.3 : 1.0;
    // brama od frontu
    const frontZ = h.ry === 0 ? z1 : z0;
    const gx = h.cx;
    const segs = [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]];
    for (const [ax, az, bx, bz] of segs) {
      if (az === bz && az === frontZ) {
        fence(b, ax, az, gx - 1.1, bz, fc, fh); fence(b, gx + 1.1, az, bx, bz, fc, fh);
        this.fenceCol(ax, az, gx - 1.1, bz, fh); this.fenceCol(gx + 1.1, az, bx, bz, fh);
        b.cyl('paint', fc, gx - 1.15, fh * 0.65, frontZ, 0.12, fh * 1.3); b.cyl('paint', fc, gx + 1.15, fh * 0.65, frontZ, 0.12, fh * 1.3);
      } else { fence(b, ax, az, bx, bz, fc, fh); this.fenceCol(ax, az, bx, bz, fh); }
    }
    h.gate = { x: gx, z: frontZ };
    const rr = rng(h.seed + 7);
    // tylne podwórko
    const backDir = h.ry === 0 ? -1 : 1;
    const backZ = h.cz + backDir * (h.d / 2 + 4.5);
    if (h.dog) {
      const kx = h.cx - h.w * 0.25, kz = backZ;
      b.frame(kx, 0, kz, h.ry, () => {
        b.box('plank', 0x9b5a2e, 0, 0.6, 0, 1.4, 1.2, 1.6, { uv: 2 });
        b.prism('paint', 0x7a2a22, 0, 1.2, 0, 1.6, 0.7, 1.9);
        b.prism('snow', 0xffffff, 0, 1.26, 0, 1.65, 0.68, 1.6);
        b.box('paint', 0x1b1220, 0, 0.5, 0.81, 0.6, 0.7, 0.04);
        b.cyl('metal', 0xcccccc, 1.1, 0.06, 0.6, 0.22, 0.1);
      });
      this.world.addBox(kx, 0.7, kz, 1.5, 1.4, 1.7, { tag: 'kennel' });
      const fr = this.L(h, -h.w * 0.25, (h.d / 2 + 4.5) * -1 + 1.3);
      h.kennel = { x: kx, z: kz, front: { x: kx, z: kz - backDir * 1.3 } };
    }
    // drzewa i bałwan
    for (let i = 0; i < 2 + rr.int(0, 2); i++) {
      const x = rr.range(x0 + 1.5, x1 - 1.5), z = h.cz + backDir * rr.range(h.d / 2 + 2, h.d / 2 + 8);
      if (h.kennel && Math.hypot(x - h.kennel.x, z - h.kennel.z) < 3) continue;
      if (Math.abs(z - h.cz) < h.d / 2 + 1.5) continue;
      if (z < z0 + 1 || z > z1 - 1) continue;
      const s = rr.range(0.8, 1.3);
      pine(b, x, z, s); (this.yardTrees ??= []).push({ x, z, h });
      this.world.addBox(x, 1, z, 0.5, 2, 0.5, { sight: false });
    }
    if (rr.chance(0.5)) {
      const x = h.cx + h.w * 0.3, z = h.cz + (h.ry === 0 ? 1 : -1) * (h.d / 2 + 3.2);
      snowman(b, x, z, 0.75);
      this.world.addBox(x, 0.6, z, 0.8, 1.2, 0.8, { sight: false });
    }
    // lampki ogrodowe na płocie frontowym
    for (let x = x0; x <= x1; x += 0.6) this.xmas.push([x, fh + 0.12, frontZ, Math.floor(rr() * 6)]);
    // lampki pod okapem
    const eaveY = h.top - 0.15;
    const ez = h.d / 2 + 0.66;
    for (let lx = -h.w / 2 - 0.4; lx <= h.w / 2 + 0.4; lx += 0.34) {
      const p = this.L(h, lx, ez);
      this.xmas.push([p.x, eaveY - Math.abs(Math.sin(lx * 1.7)) * 0.12, p.z, Math.floor(rr() * 6)]);
    }
  }
  fenceCol(ax, az, bx, bz, h) {
    const t = 0.18;
    this.world.add({ minX: Math.min(ax, bx) - t, maxX: Math.max(ax, bx) + t, minY: 0, maxY: h, minZ: Math.min(az, bz) - t, maxZ: Math.max(az, bz) + t, sight: false, cam: false, fence: true, noStand: true });
  }

  // ---------------- komisariat ----------------
  buildPolice(b) {
    const { cx, cz } = SPECIAL.police;
    b.frame(cx, 0, cz, 0, () => {
      b.box('concrete', 0x9aa0b0, 0, 0.25, 0, 17, 0.5, 12);
      b.box('brick', 0x6f7da3, 0, 3.5, 0, 16, 6.5, 11, { uv: 1 });
      b.box('concrete', 0x7b8194, 0, 6.85, 0, 16.6, 0.3, 11.6);
      b.box('snow', 0xffffff, 0, 7.05, 0, 16.2, 0.12, 11.2);
      b.box('paint', 0x1b2a55, 0, 5.4, 5.56, 9, 1.3, 0.12);
      b.plane('emit', 0xffffff, 0, 5.4, 5.64, 8.6, 1.1, { uv: 0, i: 1 });
      for (let i = -3; i <= 3; i++) if (i) { this.window(b, i * 2.1, 2.1, 5.52, 0, Math.abs(i) % 2 === 1, false); this.window(b, i * 2.1, 4.4, 5.52, 0, i % 3 === 0, false); }
      b.box('glass', 0x9fc6ff, 0, 1.3, 5.55, 2.2, 2.6, 0.1);
      b.box('emit', 0x2050ff, -1.6, 3.0, 5.7, 0.3, 0.3, 0.3, { i: 3 });
      b.box('emit', 0xff2030, 1.6, 3.0, 5.7, 0.3, 0.3, 0.3, { i: 3 });
      // parking
      b.box('asphalt', 0x9ea6ba, 0, 0.02, 9.2, 16, 0.03, 6.5, { uv: 0.3 });
    });
    this.signTex(cx, 5.4, cz + 5.66, 'KOMISARIAT', '#1b2a55', '#ffffff', 8.6, 1.1);
    this.world.addBox(cx, 3.5, cz, 16, 7, 11, { wall: true });
    this.policeSpawn = [{ x: cx - 4, z: cz + 9 }, { x: cx + 4, z: cz + 9 }, { x: cx, z: cz + 9 }];
  }

  signTex(x, y, z, text, bg, fg, w, h, ry = 0) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = fg; g.font = `bold ${Math.round(c.height * 0.62)}px Fredoka, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2 + 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
    m.position.set(x, y, z); m.rotation.y = ry;
    this.scene.add(m);
    return m;
  }

  // ---------------- McSanta ----------------
  buildDiner(b) {
    const { cx, cz } = SPECIAL.diner;
    // front od strony placu (−x)
    b.frame(cx, 0, cz, -Math.PI / 2, () => {
      b.box('concrete', 0x9aa0b0, 0, 0.2, 0, 17, 0.4, 13);
      b.box('brick', 0xd23b3b, 0, 2.6, 0, 16, 4.8, 12, { uv: 1 });
      b.box('paint', 0xffc23d, 0, 5.2, 0, 16.4, 0.6, 12.4);
      b.box('snow', 0xffffff, 0, 5.56, 0, 16.2, 0.12, 12.2);
      b.box('glass', 0xcfe6ff, 0, 2.1, 6.03, 12, 2.8, 0.1);
      b.plane('emit', 0xffe2a0, 0, 2.1, 5.98, 11.8, 2.7, { uv: 0, i: 1.1 });
      b.box('paint', 0x6b1414, 0, 1.3, 6.1, 1.6, 2.6, 0.1);
      // markiza w paski
      for (let i = 0; i < 12; i++) b.box('paint', i % 2 ? 0xffffff : 0xd7263d, -6.6 + i * 1.2, 3.85, 6.6, 1.2, 0.12, 1.4, { rx: 0.35 });
      // słup z logo
      b.cyl('metal', 0x333333, 9.5, 4, 5, 0.18, 8);
      b.sphere('emit', 0xffc23d, 9.5, 8.6, 5, 2.2, 2.2, 0.5, { i: 2.2 });
    });
    this.signTex(cx - 6.12, 4.5, cz, 'McSANTA', '#b5122a', '#ffd23b', 8, 1.3, -Math.PI / 2);
    this.signTex(cx - 5 - 0.27, 8.6, cz + 9.5, 'M', '#ffc23d', '#b5122a', 1.5, 1.5, -Math.PI / 2);
    this.world.addBox(cx, 2.6, cz, 12, 5.6, 16, { wall: true });
    this.dinerDoor = { x: cx - 6.9, z: cz, ry: -Math.PI / 2 };
  }

  // ---------------- Lombard i kryjówka ----------------
  buildShop(b) {
    const { cx, cz } = SPECIAL.shop;
    // lombard – kiosk z ladą (front w stronę placu, −x)
    b.frame(cx - 4, 0, cz - 4, -Math.PI / 2, () => {
      b.box('plank', 0x5a3d2b, 0, 1.6, 0, 6, 3.2, 4.5, { uv: 1 });
      b.prism('paint', 0x2f2440, 0, 3.2, 0, 6.8, 1.4, 5.3);
      b.prism('snow', 0xffffff, 0, 3.27, 0, 6.85, 1.38, 4.9);
      b.box('emit', 0xffd59a, 0, 1.9, 2.27, 4.6, 1.3, 0.05, { i: 1.3 });
      b.box('plank', 0x3e2a1d, 0, 1.05, 2.5, 5, 0.12, 0.7);
      b.box('paint', 0x2f2440, 0, 3.0, 2.3, 6.2, 0.6, 0.1);
      // towary na wystawie
      for (let i = 0; i < 6; i++) b.box('gloss', GIFT_COLORS[i], -2 + i * 0.8, 1.25, 2.4, 0.4, 0.3, 0.3, { r: 0.04 });
    });
    this.signTex(cx - 4 - 2.37, 3.0, cz - 4, 'LOMBARD PANA KRUKA', '#2f2440', '#ffd27a', 6, 0.55, -Math.PI / 2);
    this.world.addBox(cx - 4, 1.6, cz - 4, 4.5, 3.2, 6, { wall: true });
    this.shopCounter = { x: cx - 4 - 3.2, z: cz - 4 };
    // kryjówka Mikołaja – chatka z bali
    b.frame(cx + 4, 0, cz + 5, -Math.PI / 2, () => {
      for (let i = 0; i < 8; i++) b.cyl('plank', 0x7a4a2a, 0, 0.2 + i * 0.36, 0, 0.19, 7, 0.19, { az: Math.PI / 2, seg: 10 });
      b.box('plank', 0x6b3f22, 0, 1.4, 0, 6.6, 2.8, 5, { uv: 1 });
      b.prism('roof', 0x3b2e2e, 0, 2.9, 0, 7.4, 2, 6.2);
      b.prism('snow', 0xffffff, 0, 2.98, 0, 7.5, 2, 5.6);
      b.box('gloss', 0x3b1d0f, 0, 1.1, 2.52, 1.1, 2.0, 0.1);
      this.window(b, -2, 1.5, 2.52, 0, true, true); this.window(b, 2, 1.5, 2.52, 0, true, true);
      b.box('brick', 0x7a3a2a, 2.2, 4.0, -1, 0.9, 2.4, 0.9);
      b.sphere('emit', 0xffd59a, 0.8, 2.2, 2.7, 0.16, 0.2, 0.16, { i: 2 });
    });
    this.chimneys.push({ x: cx + 5, y: 5.3, z: cz + 7.2 });
    this.world.addBox(cx + 4, 1.6, cz + 5, 5.2, 3.2, 6.8, { wall: true });
    this.hideoutDoor = { x: cx + 4 - 3.3, z: cz + 5 };
    this.signTex(cx + 4 - 2.62, 2.5, cz + 5, 'KRYJÓWKA', '#3b1d0f', '#ffd27a', 1.6, 0.35, -Math.PI / 2);
  }

  // ---------------- Więzienie (z zewnątrz) ----------------
  buildPrison(b) {
    const { cx, cz } = SPECIAL.prison;
    const W = 44, D = 36;
    // mury
    for (const [x, z, w, d] of [[0, -D / 2, W, 1], [0, D / 2, W, 1], [-W / 2, 0, 1, D], [W / 2, -D / 4 - 2.5, 1, D / 2 - 5], [W / 2, D / 4 + 2.5, 1, D / 2 - 5]]) {
      b.box('concrete', 0x8e93a3, cx + x, 3, cz + z, w, 6, d, { uv: 0.5 });
      b.box('snow', 0xffffff, cx + x, 6.06, cz + z, w + 0.1, 0.1, d + 0.1);
      this.world.addBox(cx + x, 3, cz + z, w, 6, d, { wall: true });
      // drut kolczasty
      b.cyl('metal', 0x555555, cx + x, 6.5, cz + z, 0.03, 0.06, 0.03);
    }
    // brama
    b.box('metal', 0x3a3f4a, cx + W / 2, 2.8, cz, 0.4, 5.6, 9.5);
    for (let i = -4; i <= 4; i++) b.box('metal', 0x23262d, cx + W / 2 + 0.25, 2.8, cz + i, 0.1, 5.4, 0.12);
    this.world.addBox(cx + W / 2, 2.8, cz, 0.6, 5.6, 9.5, { wall: true });
    // budynek główny
    b.box('concrete', 0xa7acba, cx - 4, 5, cz, 22, 10, 18, { uv: 0.5 });
    b.box('snow', 0xffffff, cx - 4, 10.08, cz, 22.2, 0.15, 18.2);
    for (let i = 0; i < 9; i++) for (let f = 0; f < 3; f++) {
      b.box('paint', 0x23262d, cx + 7.06, 2 + f * 3, cz - 8 + i * 2, 0.05, 1.0, 0.6);
      for (let k = -1; k <= 1; k++) b.box('metal', 0x555555, cx + 7.1, 2 + f * 3, cz - 8 + i * 2 + k * 0.18, 0.05, 1.0, 0.04);
    }
    this.world.addBox(cx - 4, 5, cz, 22, 10, 18, { wall: true });
    // wieże strażnicze
    for (const [x, z] of [[-W / 2, -D / 2], [-W / 2, D / 2], [W / 2, -D / 2], [W / 2, D / 2]]) {
      b.box('concrete', 0x8e93a3, cx + x, 4.5, cz + z, 2.4, 9, 2.4);
      b.box('concrete', 0x6e7383, cx + x, 9.5, cz + z, 3.4, 1.6, 3.4);
      b.box('emit', 0xfff2c0, cx + x, 9.6, cz + z, 3.45, 0.6, 3.45, { i: 1.2 });
      b.cone('paint', 0x3a3f4a, cx + x, 11, cz + z, 2.6, 1.5, { seg: 4 });
      this.world.addBox(cx + x, 5, cz + z, 3.4, 10, 3.4, { wall: true });
    }
    this.signTex(cx + W / 2 + 0.3, 6.8, cz, 'ZAKŁAD KARNY „ŚNIEŻKA”', '#23262d', '#ffd27a', 9, 1, Math.PI / 2);
    this.prisonGate = { x: cx + W / 2 + 4, z: cz };
    // reflektory z wież
    this.prisonSpots = [];
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, D / 2]]) {
      const s = new THREE.SpotLight(0xeaf2ff, 300, 50, 0.25, 0.5, 1.2);
      s.position.set(cx + x, 10, cz + z); this.scene.add(s, s.target);
      this.prisonSpots.push(s);
    }
  }

  // ---------------- latarnie, auta ----------------
  buildStreetProps(b) {
    const r = rng(77);
    for (const rd of ROADS) {
      for (let t = -66; t <= 66; t += 22) {
        if (Math.abs(t) < 16 && Math.abs(rd) < 1) continue;
        // wzdłuż drogi pionowej i poziomej
        const p1 = lampPost(b, rd + ROAD_W / 2 + 1.2, t + 7);
        this.lamps.push(p1); this.world.addBox(p1[0] - 0.5, 2, p1[2], 0.25, 4, 0.25, { sight: false });
        const p2 = lampPost(b, t + 7, rd - ROAD_W / 2 - 1.2);
        this.lamps.push(p2); this.world.addBox(p2[0] - 0.5, 2, p2[2], 0.25, 4, 0.25, { sight: false });
      }
    }
    // zaparkowane samochody
    const colors = [0x3d5a80, 0xee6c4d, 0x293241, 0x98c1d9, 0x6a994e, 0xbc4749, 0xf2e8cf, 0x7d4e57];
    for (let i = 0; i < 22; i++) {
      const vertical = r.chance(0.5);
      const rd = r.pick(ROADS);
      let t = r.range(-64, 64);
      if (Math.abs(t) < 18) t += 30;
      const side = r.chance(0.5) ? 1 : -1;
      const x = vertical ? rd + side * 2.4 : t, z = vertical ? t : rd + side * 2.4;
      if (Math.hypot(x, z) < 20) continue;
      car(b, x, z, vertical ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2), r.pick(colors));
      this.world.addBox(x, 0.8, z, vertical ? 2 : 4.2, 1.6, vertical ? 4.2 : 2, { car: true });
    }
  }

  buildForest(b) {
    const r = rng(99);
    let n = 0;
    while (n < 260) {
      const x = r.range(-200, 200), z = r.range(-200, 200);
      const inTown = Math.abs(x) < 82 && Math.abs(z) < 82;
      const inPrison = x < -90 && x > -150 && Math.abs(z) < 30;
      const road = Math.abs(z) < 8 && x < -70 && x > -100;
      if (inTown || inPrison || road) continue;
      pine(b, x, z, r.range(1.2, 2.6));
      n++;
    }
    // wzgórza na horyzoncie
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, d = 260 + r.range(0, 40);
      b.sphere('snow', 0xe6ecff, Math.cos(a) * d, -10, Math.sin(a) * d, r.range(90, 150), r.range(40, 80), r.range(90, 150), { seg: 16, uv: 0 });
    }
  }

  // Świąteczne lampki – jedna instancja na całe miasto
  buildXmasLights() {
    const n = this.xmas.length;
    const geo = new THREE.SphereGeometry(0.07, 6, 4);
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const im = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    this.xmasBase = [];
    this.xmas.forEach((p, i) => {
      let x = p[0], y = p[1], z = p[2];
      if (p.length > 4) { // lampki na straganach w lokalnym układzie
        const [, , , , cx, cz, ry, lx, ly, lz] = p;
        x = cx + lx * Math.cos(ry) + lz * Math.sin(ry); z = cz - lx * Math.sin(ry) + lz * Math.cos(ry); y = ly;
      }
      m.makeTranslation(x, y, z);
      im.setMatrixAt(i, m);
      c.set(LIGHT_COLS[p[3]]).multiplyScalar(3);
      im.setColorAt(i, c);
      this.xmasBase.push(p[3]);
    });
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.xmasMesh = im;
    this.scene.add(im);
  }
  buildLightPools() {
    const tex = Tex.flare();
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffb860, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), mat, this.lamps.length);
    const m = new THREE.Matrix4();
    this.lamps.forEach((p, i) => { m.makeTranslation(p[0], 0.08, p[2]); im.setMatrixAt(i, m); });
    im.renderOrder = 2;
    this.scene.add(im);
  }

  surfaceAt(x, y, z) {
    if (y > 2.5) return { type: 'roof' };
    return { type: 'snow' };
  }

  // Dom pod wskazanym punktem (do lądowania)
  houseUnder(x, z, margin = 1) {
    for (const h of this.houses) {
      const hw = (h.ry === 0 || Math.abs(Math.abs(h.ry) - Math.PI) < 0.01 ? h.w : h.d) / 2 + margin, hd = (h.ry === 0 || Math.abs(Math.abs(h.ry) - Math.PI) < 0.01 ? h.d : h.w) / 2 + margin;
      if (Math.abs(x - h.cx) < hw && Math.abs(z - h.cz) < hd) return h;
    }
    return null;
  }

  houseNear(x, z, r = 6) {
    let best = null, bd = r;
    for (const h of this.houses) { const d = Math.hypot(x - h.cx, z - h.cz); if (d < bd) { bd = d; best = h; } }
    return best;
  }

  update(dt, t, camPos) {
    super.update(dt);
    this.sky.update(t, camPos);
    this.snow.update(t, camPos);
    // światło księżyca podąża za kamerą, by cienie były ostre w pobliżu
    const fx = Math.round(camPos.x / 4) * 4, fz = Math.round(camPos.z / 4) * 4;
    this.moonLight.position.set(fx - 40, 70, fz - 50);
    this.moonLight.target.position.set(fx, 0, fz);
    // przydział świateł do najbliższych latarni
    this._lt = (this._lt || 0) - dt;
    if (this._lt < 0) {
      this._lt = 0.4;
      const sorted = this.lamps.map((p) => [p, (p[0] - camPos.x) ** 2 + (p[2] - camPos.z) ** 2]).sort((a, b) => a[1] - b[1]);
      this.lightPool.forEach((l, i) => { const p = sorted[i]?.[0]; if (p) { l.position.set(p[0], p[1] - 0.3, p[2]); l.intensity = 18; } });
    }
    // migotanie lampek
    this._xt = (this._xt || 0) - dt;
    if (this._xt < 0) {
      this._xt = 0.12;
      const c = new THREE.Color(), n = this.xmasBase.length;
      for (let k = 0; k < Math.min(120, n); k++) {
        const i = Math.floor(Math.random() * n);
        const on = Math.sin(t * 2 + i * 0.7) > -0.6;
        c.set(LIGHT_COLS[this.xmasBase[i]]).multiplyScalar(on ? 3.2 : 0.5);
        this.xmasMesh.setColorAt(i, c);
      }
      this.xmasMesh.instanceColor.needsUpdate = true;
    }
    // dym z kominów w pobliżu
    for (const ch of this.chimneys) {
      const d = Math.hypot(ch.x - camPos.x, ch.z - camPos.z);
      if (d > 90 || Math.random() > dt * 4) continue;
      const s = 0.6 + Math.random() * 0.4;
      this.smoke.emit(ch.x + (Math.random() - 0.5) * 0.3, ch.y + 0.2, ch.z + (Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.3, 1.0 + Math.random() * 0.5, 0.2, 6, s, 0.75, 0.78, 0.86, 0.32, { grow: 0.6, drag: 0.15 });
    }
    // reflektory więzienia
    if (this.prisonSpots) this.prisonSpots.forEach((s, i) => { const a = t * 0.4 + i * 2; s.target.position.set(SPECIAL.prison.cx + Math.cos(a) * 25, 0, SPECIAL.prison.cz + Math.sin(a) * 25); });
  }
}
