// Wnętrze domu: generowane z szablonu (pokoje, ściany, drzwi, schody, okna), umeblowane,
// z oświetleniem, kryjówkami, łupami, pułapkami (zabawki, skrzypiące deski) i domownikami.
import * as THREE from 'three';
import { Builder, Geo, mesh } from '../gfx/builder.js';
import { createFire, Particles } from '../gfx/effects.js';
import { createItemModel, createGiftBox } from '../gfx/models.js';
import { Location } from './location.js';
import { NavGrid } from '../ai/nav.js';
import { Agent } from '../ai/agent.js';
import { createQuadruped } from '../gfx/characters.js';
import { rng, clamp, damp, rand, chance, pick } from '../core/util.js';
import { LOOT, rollLoot, lootValue } from '../game/economy.js';
import { HOUSE_EVENTS } from './housedata.js';
import * as FU from './furniture.js';

const H = 2.8;     // wysokość pokoju
const FL = 3.0;    // wysokość piętra

// ---------- szablony układów ----------
const T_SMALL = {
  W: 12, D: 10, floors: 1,
  rooms: [
    { id: 'kid', type: 'kid', r: [0, 0, 4, 4.5], f: 0 }, { id: 'bath', type: 'bath', r: [4, 0, 6.5, 4.5], f: 0 }, { id: 'bed', type: 'bed', r: [6.5, 0, 12, 4.5], f: 0 },
    { id: 'hall', type: 'hall', r: [0, 4.5, 12, 6], f: 0 }, { id: 'living', type: 'living', r: [0, 6, 7, 10], f: 0 }, { id: 'kitchen', type: 'kitchen', r: [7, 6, 12, 10], f: 0 },
  ],
  doors: [[2, 4.5, 'x', 0], [5.25, 4.5, 'x', 0], [9.25, 4.5, 'x', 0], [3.5, 6, 'x', 0, 'arch', 1.8], [9.5, 6, 'x', 0], [7, 8.6, 'z', 0]],
  front: [4.5, 10, 'x'],
  windows: [[2, 0, 'x', 0], [9.25, 0, 'x', 0], [1.6, 10, 'x', 0, 'curtain'], [9.8, 10, 'x', 0], [0, 9.2, 'z', 0], [12, 2.25, 'z', 0, 'curtain'], [12, 8, 'z', 0]],
  fire: [0, 7.4, 'w'],
};
const T_MID = {
  W: 12, D: 10, floors: 2,
  rooms: [
    { id: 'bath', type: 'bath', r: [0, 0, 3, 4], f: 0 }, { id: 'stair', type: 'stair', r: [3, 0, 8, 4], f: 0 }, { id: 'pantry', type: 'office', r: [8, 0, 12, 4], f: 0 },
    { id: 'hall', type: 'hall', r: [0, 4, 12, 5.6], f: 0 }, { id: 'living', type: 'living', r: [0, 5.6, 7, 10], f: 0 }, { id: 'kitchen', type: 'kitchen', r: [7, 5.6, 12, 10], f: 0 },
    { id: 'bath2', type: 'bath', r: [0, 0, 3, 4], f: 1 }, { id: 'landing', type: 'landing', r: [3, 0, 8, 4], f: 1 }, { id: 'kid2', type: 'kid', r: [8, 0, 12, 4], f: 1 },
    { id: 'hall1', type: 'hall', r: [0, 4, 12, 5.6], f: 1 }, { id: 'kid', type: 'kid', r: [0, 5.6, 6, 10], f: 1 }, { id: 'bed', type: 'bed', r: [6, 5.6, 12, 10], f: 1 },
  ],
  doors: [[1.5, 4, 'x', 0], [5.5, 4, 'x', 0, 'arch', 1.8], [10, 4, 'x', 0], [3.5, 5.6, 'x', 0, 'arch', 1.8], [9.5, 5.6, 'x', 0], [7, 7.8, 'z', 0],
    [1.5, 4, 'x', 1], [5.5, 4, 'x', 1, 'arch', 1.8], [10, 4, 'x', 1], [3, 5.6, 'x', 1], [9, 5.6, 'x', 1]],
  front: [4.5, 10, 'x'],
  windows: [[1.6, 10, 'x', 0, 'curtain'], [10, 10, 'x', 0], [0, 9.2, 'z', 0], [12, 7.8, 'z', 0], [10, 0, 'x', 0], [1.5, 10, 'x', 1], [4.5, 10, 'x', 1, 'curtain'], [9, 10, 'x', 1, 'curtain'], [10, 0, 'x', 1], [1.5, 0, 'x', 1], [12, 7.8, 'z', 1]],
  stairs: { x0: 3.3, x1: 7.3, z0: 0.15, z1: 1.35 },
  fire: [0, 7.2, 'w'],
};
const T_VILLA = {
  W: 16, D: 12, floors: 2,
  rooms: [
    { id: 'bath', type: 'bath', r: [0, 0, 3, 4.5], f: 0 }, { id: 'stair', type: 'stair', r: [3, 0, 8, 4.5], f: 0 }, { id: 'office', type: 'office', r: [8, 0, 12, 4.5], f: 0 }, { id: 'kitchen', type: 'kitchen', r: [12, 0, 16, 4.5], f: 0 },
    { id: 'hall', type: 'hall', r: [0, 4.5, 16, 6], f: 0 }, { id: 'living', type: 'living', r: [0, 6, 9, 12], f: 0 }, { id: 'dining', type: 'dining', r: [9, 6, 16, 12], f: 0 },
    { id: 'bath2', type: 'bath', r: [0, 0, 3, 4.5], f: 1 }, { id: 'landing', type: 'landing', r: [3, 0, 8, 4.5], f: 1 }, { id: 'guest', type: 'bed', r: [8, 0, 12, 4.5], f: 1 }, { id: 'kid2', type: 'kid', r: [12, 0, 16, 4.5], f: 1 },
    { id: 'hall1', type: 'hall', r: [0, 4.5, 16, 6], f: 1 }, { id: 'kid', type: 'kid', r: [0, 6, 5, 12], f: 1 }, { id: 'master', type: 'bed', r: [5, 6, 11, 12], f: 1 }, { id: 'game', type: 'office', r: [11, 6, 16, 12], f: 1 },
  ],
  doors: [[1.5, 4.5, 'x', 0], [5.5, 4.5, 'x', 0, 'arch', 1.8], [10, 4.5, 'x', 0], [14, 4.5, 'x', 0], [4.5, 6, 'x', 0, 'arch', 2], [12.5, 6, 'x', 0, 'arch', 2], [9, 9.5, 'z', 0, 'arch', 1.6],
    [1.5, 4.5, 'x', 1], [5.5, 4.5, 'x', 1, 'arch', 1.8], [10, 4.5, 'x', 1], [14, 4.5, 'x', 1], [2.5, 6, 'x', 1], [8, 6, 'x', 1], [13.5, 6, 'x', 1]],
  front: [6.5, 12, 'x'],
  windows: [[2, 12, 'x', 0, 'curtain'], [11, 12, 'x', 0, 'curtain'], [14, 12, 'x', 0], [0, 10.5, 'z', 0], [16, 9, 'z', 0], [10, 0, 'x', 0], [14, 0, 'x', 0], [16, 2.2, 'z', 0],
    [2.5, 12, 'x', 1, 'curtain'], [8, 12, 'x', 1, 'curtain'], [13.5, 12, 'x', 1], [10, 0, 'x', 1], [14, 0, 'x', 1], [1.5, 0, 'x', 1], [16, 9, 'z', 1]],
  stairs: { x0: 3.3, x1: 7.3, z0: 0.15, z1: 1.35 },
  fire: [0, 8.3, 'w'],
  sensors: [[8, 5.25, 0], [12, 5.25, 1]],
};
const TEMPLATES = { small: T_SMALL, block: T_SMALL, mid: T_MID, villa: T_VILLA };
const ROOM_LABEL = { kid: 'Pokój dziecięcy', bath: 'Łazienka', bed: 'Sypialnia', hall: 'Korytarz', living: 'Salon', kitchen: 'Kuchnia', office: 'Gabinet', dining: 'Jadalnia', stair: 'Klatka schodowa', landing: 'Piętro' };

export class HouseInterior extends Location {
  constructor(game, house) {
    super(game, 'interior');
    this.house = house;
    const night = game.data.night;
    this.rnd = rng(house.seed * 7 + night * 131);
    this.T = TEMPLATES[house.type];
    this.wealth = house.wealth;
    this.hides = []; this.loots = []; this.lights = []; this.doors = []; this.knocks = []; this.toys = []; this.carpets = [];
    this.animated = []; this.tvs = []; this.containers = []; this.windowsExit = []; this.sensors = [];
    this.agents = [];
    this.alarmed = false; this.anyAwake = false;
    this.creaky = new Set();
    this.lootTaken = 0;
    // wydarzenie nocy
    const evRoll = this.rnd();
    this.event = evRoll < 0.15 ? 'cat' : evRoll < 0.27 ? 'dad_tv' : evRoll < 0.36 ? 'sleepwalker' : evRoll < 0.52 ? 'thirsty' : evRoll < 0.6 ? 'golden' : 'none';
    if (house.wealth > 0.85 && this.event === 'none') this.event = 'golden';
    this.build();
  }

  rollLoot(boost = 0) { return rollLoot(clamp(this.wealth + boost, 0, 1), this.rnd); }

  // ---------------- budowa ----------------
  build() {
    const T = this.T, b = new Builder();
    this.b = b;
    const scene = this.scene;
    scene.background = new THREE.Color(0x05070f);
    scene.fog = new THREE.Fog(0x05070f, 12, 30);
    this.hemi = new THREE.HemisphereLight(0x7a8ad0, 0x3a3040, 1.35);
    scene.add(this.hemi);
    // ambientowa poświata księżyca
    const moon = new THREE.DirectionalLight(0x8a9ae0, 0.55); moon.position.set(-5, 10, 8); scene.add(moon);

    const ctx = { b, I: this, rnd: this.rnd };
    this.ctx = ctx;
    this.rooms = T.rooms.map((r) => ({ ...r, x0: r.r[0], z0: r.r[1], x1: r.r[2], z1: r.r[3], y: r.f * FL, label: ROOM_LABEL[r.type] || r.type, switches: [], lit: 0 }));
    const floors = [];
    for (let f = 0; f < T.floors; f++) floors.push({ y: f * FL, minX: -1, maxX: T.W + 1, minZ: -1, maxZ: T.D + 1 });
    this.nav = new NavGrid(floors, 0.4);

    // podłogi i sufity
    const floorMat = { living: 'plank', bed: 'plank', kid: 'plank', hall: 'plank', office: 'plank', dining: 'plank', stair: 'plank', landing: 'plank', kitchen: 'checker', bath: 'tile' };
    const floorCol = { living: 0xc89a6a, bed: 0xd0a878, kid: 0xe0b888, hall: 0xb88a5a, office: 0xa87a4a, dining: 0xc0905a, stair: 0xb88a5a, landing: 0xb88a5a, kitchen: 0xffffff, bath: 0xf0f4f8 };
    const wallMat = { living: ['wall2', 0xf3d9b0], bed: ['wall1', 0xc8d8f0], kid: ['wall3', 0xfbe0a0], hall: ['wall0', 0xe8dcc8], office: ['wall0', 0xc8e0c8], dining: ['wall2', 0xf0c8b8], stair: ['wall0', 0xe8dcc8], landing: ['wall0', 0xe8dcc8], kitchen: ['tile', 0xf4f8f6], bath: ['tile', 0xc8e8f0] };
    const st = T.stairs;
    for (const r of this.rooms) {
      const hole = r.type === 'landing' && st ? st : null;
      const slab = (x0, z0, x1, z1) => {
        if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
        b.box(floorMat[r.type], floorCol[r.type], (x0 + x1) / 2, r.y - 0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, { uv: r.type === 'kitchen' ? 1.4 : 0.9 });
        this.world.add({ minX: x0, maxX: x1, minY: r.y - 0.2, maxY: r.y, minZ: z0, maxZ: z1, sight: false, cam: true, floor: true, navIgnore: true });
      };
      if (hole) {
        slab(r.x0, r.z0, hole.x0 - 0.1, r.z1); slab(hole.x1 + 0.1, r.z0, r.x1, r.z1); slab(hole.x0 - 0.1, hole.z1 + 0.05, hole.x1 + 0.1, r.z1);
      } else slab(r.x0, r.z0, r.x1, r.z1);
      // sufit
      const ceilY = r.y + H;
      if (!(r.type === 'stair' && st)) b.box('paint', 0xf6f2ea, (r.x0 + r.x1) / 2, ceilY - 0.03, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.04, r.z1 - r.z0);
      else { b.box('paint', 0xf6f2ea, (r.x0 + r.x1) / 2, ceilY - 0.03, (st.z1 + 0.05 + r.z1) / 2, r.x1 - r.x0, 0.04, r.z1 - st.z1 - 0.05); }
      if (r.f === this.T.floors - 1) b.box('paint', 0xd8d2c8, (r.x0 + r.x1) / 2, ceilY + 0.1, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.16, r.z1 - r.z0);
      if (r.f === T.floors - 1 || !(r.type === 'stair')) this.world.add({ minX: r.x0, maxX: r.x1, minY: ceilY, maxY: ceilY + 0.2, minZ: r.z0, maxZ: r.z1, sight: true, cam: true, solid: false });
      // listwy i tapeta na ścianach pokoju
      const [wm, wc] = wallMat[r.type];
      r.wallMat = wm; r.wallCol = this.tint(wc);
    }
    this.buildWalls();
    if (st) this.buildStairs(st);
    this.buildWindows();
    this.buildFrontDoor();
    for (const r of this.rooms) this.furnish(r);
    this.placeCreaky();
    // statyczna geometria
    this.static = b.build();
    scene.add(this.static);
    // nawigacja
    this.nav.bake(this.world, 0.24, (bx) => bx.solid && !bx.door && !bx.navIgnore && !bx.stairs);
    if (st) {
      const f1 = this.nav.floors[1];
      for (let i = 0; i < f1.w; i++) for (let j = 0; j < f1.h; j++) {
        const x = f1.minX + (i + 0.5) * 0.4, z = f1.minZ + (j + 0.5) * 0.4;
        if (x > st.x0 - 0.3 && x < st.x1 + 0.05 && z > st.z0 - 0.3 && z < st.z1 + 0.3) f1.block[i + j * f1.w] = 1;
      }
      const f0 = this.nav.floors[0];
      for (let i = 0; i < f0.w; i++) for (let j = 0; j < f0.h; j++) {
        const x = f0.minX + (i + 0.5) * 0.4, z = f0.minZ + (j + 0.5) * 0.4;
        if (x > st.x0 + 0.5 && x < st.x1 && z > st.z0 - 0.1 && z < st.z1 + 0.1) f0.block[i + j * f0.w] = 1;
      }
      this.nav.link(st.x0 + 0.3, (st.z0 + st.z1) / 2, 0, st.x1 + 0.6, (st.z0 + st.z1) / 2, 1);
    }
    // poza budynkiem – zablokuj
    for (const f of this.nav.floors) for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) {
      const x = f.minX + (i + 0.5) * 0.4, z = f.minZ + (j + 0.5) * 0.4;
      if (x < 0.15 || z < 0.15 || x > T.W - 0.15 || z > T.D - 0.15) f.block[i + j * f.w] = 1;
    }
    this.spawnAgents();
    this.buildEvent();
  }
  tint(c) { const col = new THREE.Color(c); col.offsetHSL((this.rnd() - 0.5) * 0.08, 0, (this.rnd() - 0.5) * 0.06); return col.getHex(); }

  // Ściany z otworami na drzwi; tapety per pokój
  buildWalls() {
    const T = this.T, b = this.b;
    for (let f = 0; f < T.floors; f++) {
      const y = f * FL;
      const lines = new Map();
      const add = (axis, c, a0, a1) => { const k = axis + ':' + c.toFixed(2); if (!lines.has(k)) lines.set(k, { axis, c, segs: [] }); lines.get(k).segs.push([a0, a1]); };
      const rooms = this.rooms.filter((r) => r.f === f);
      for (const r of rooms) { add('x', r.z0, r.x0, r.x1); add('x', r.z1, r.x0, r.x1); add('z', r.x0, r.z0, r.z1); add('z', r.x1, r.z0, r.z1); }
      const doors = T.doors.filter((d) => d[3] === f).map((d) => ({ x: d[0], z: d[1], axis: d[2], kind: d[4] || 'door', w: d[5] || 1.2, f }));
      if (f === 0) doors.push({ x: T.front[0], z: T.front[1], axis: T.front[2], kind: 'front', w: 1.3, f: 0 });
      for (const L of lines.values()) {
        // scal odcinki
        const segs = L.segs.sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const s of segs) { const last = merged[merged.length - 1]; if (last && s[0] <= last[1] + 0.01) last[1] = Math.max(last[1], s[1]); else merged.push([...s]); }
        // wytnij drzwi
        const gaps = doors.filter((d) => d.axis === L.axis && Math.abs((L.axis === 'x' ? d.z : d.x) - L.c) < 0.05).map((d) => [(L.axis === 'x' ? d.x : d.z) - d.w / 2, (L.axis === 'x' ? d.x : d.z) + d.w / 2, d]);
        for (const [a0, a1] of merged) {
          let pieces = [[a0, a1]];
          for (const [g0, g1] of gaps) { const np = []; for (const [p0, p1] of pieces) { if (g1 <= p0 || g0 >= p1) np.push([p0, p1]); else { if (g0 > p0) np.push([p0, g0]); if (g1 < p1) np.push([g1, p1]); } } pieces = np; }
          for (const [p0, p1] of pieces) this.wallBox(L.axis, L.c, p0 - 0.1, p1 + 0.1, y, y + H, true);
        }
        for (const [g0, g1, d] of gaps) { this.wallBox(L.axis, L.c, g0, g1, y + 2.2, y + H, false); if (d.kind === 'door') this.makeDoor(d, y); }
      }
      // skórki tapet
      for (const r of rooms) {
        const inset = 0.125;
        const edges = [['x', r.z0, r.x0, r.x1, 1], ['x', r.z1, r.x0, r.x1, -1], ['z', r.x0, r.z0, r.z1, 1], ['z', r.x1, r.z0, r.z1, -1]];
        for (const [axis, c, a0, a1, dir] of edges) {
          const gaps = doors.filter((d) => d.axis === axis && Math.abs((axis === 'x' ? d.z : d.x) - c) < 0.05).map((d) => [(axis === 'x' ? d.x : d.z) - d.w / 2, (axis === 'x' ? d.x : d.z) + d.w / 2]);
          let pieces = [[a0 + 0.1, a1 - 0.1]];
          for (const [g0, g1] of gaps) { const np = []; for (const [p0, p1] of pieces) { if (g1 <= p0 || g0 >= p1) np.push([p0, p1]); else { if (g0 > p0) np.push([p0, g0]); if (g1 < p1) np.push([g1, p1]); } } pieces = np; }
          const cc = c + dir * inset;
          for (const [p0, p1] of pieces) {
            if (p1 - p0 < 0.02) continue;
            const m = (p0 + p1) / 2, len = p1 - p0;
            if (axis === 'x') {
              b.box(r.wallMat, r.wallCol, m, y + H / 2, cc, len, H, 0.01, { uv: 1.1 });
              b.box('paint', 0xf8f4ec, m, y + 0.06, cc + dir * 0.01, len, 0.12, 0.02);
              b.box('paint', 0xf8f4ec, m, y + H - 0.04, cc + dir * 0.01, len, 0.08, 0.03);
            } else {
              b.box(r.wallMat, r.wallCol, cc, y + H / 2, m, 0.01, H, len, { uv: 1.1 });
              b.box('paint', 0xf8f4ec, cc + dir * 0.01, y + 0.06, m, 0.02, 0.12, len);
              b.box('paint', 0xf8f4ec, cc + dir * 0.01, y + H - 0.04, m, 0.03, 0.08, len);
            }
          }
          // ościeżnice
          for (const [g0, g1] of gaps) for (const gg of [g0, g1]) {
            if (axis === 'x') b.box('paint', 0xf8f4ec, gg, y + 1.1, c, 0.08, 2.2, 0.26); else b.box('paint', 0xf8f4ec, c, y + 1.1, gg, 0.26, 2.2, 0.08);
          }
        }
      }
    }
  }
  wallBox(axis, c, a0, a1, y0, y1, collide) {
    const len = a1 - a0, m = (a0 + a1) / 2, t = 0.2;
    if (len <= 0.01) return;
    if (axis === 'x') { this.b.box('paint', 0xe6e0d4, m, (y0 + y1) / 2, c, len, y1 - y0, t); }
    else this.b.box('paint', 0xe6e0d4, c, (y0 + y1) / 2, m, t, y1 - y0, len);
    const box = axis === 'x' ? { minX: a0, maxX: a1, minZ: c - t / 2, maxZ: c + t / 2 } : { minX: c - t / 2, maxX: c + t / 2, minZ: a0, maxZ: a1 };
    this.world.add({ ...box, minY: y0, maxY: y1, wall: collide, sight: true, cam: true, solid: true });
  }

  makeDoor(d, y) {
    const piv = new THREE.Group();
    const w = d.w - 0.06;
    const col = pick([0xf4efe6, 0xe8dcc8, 0x9b6b3d]);
    const panel = mesh(Geo.rbox(w, 2.12, 0.05, 0.015), col, { rough: 0.6 }); panel.position.set(w / 2, 1.07, 0); piv.add(panel);
    for (const yy of [0.55, 1.5]) { const p = mesh(Geo.box(0), col); p.material = p.material.clone(); p.material.color.multiplyScalar(0.92); p.scale.set(w * 0.7, 0.6, 0.065); p.position.set(w / 2, yy, 0); piv.add(p); }
    const kn = mesh(Geo.sphere(8), 0xffc23d, { metal: 0.8, rough: 0.3 }); kn.scale.setScalar(0.07); kn.position.set(w - 0.1, 1.0, 0.05); piv.add(kn);
    const kn2 = kn.clone(); kn2.position.z = -0.05; piv.add(kn2);
    // zawias na początku otworu
    const hx = d.axis === 'x' ? d.x - d.w / 2 + 0.03 : d.x, hz = d.axis === 'x' ? d.z : d.z - d.w / 2 + 0.03;
    piv.position.set(hx, y, hz);
    const baseRot = d.axis === 'x' ? 0 : -Math.PI / 2;
    piv.rotation.y = baseRot;
    this.scene.add(piv);
    const box = d.axis === 'x' ? { minX: d.x - d.w / 2, maxX: d.x + d.w / 2, minZ: d.z - 0.06, maxZ: d.z + 0.06 } : { minX: d.x - 0.06, maxX: d.x + 0.06, minZ: d.z - d.w / 2, maxZ: d.z + d.w / 2 };
    const col2 = this.world.add({ ...box, minY: y, maxY: y + 2.15, dynamic: true, door: true, wall: true, sight: true, cam: true, solid: true });
    const startOpen = this.rnd() < 0.45;
    const creaks = this.rnd() < 0.35;
    const door = {
      piv, col: col2, open: startOpen ? 1 : 0, target: startOpen ? 1 : 0, center: new THREE.Vector3(d.x, y, d.z), axis: d.axis, creaks, baseRot, dir: 1,
      isOpen: () => door.open > 0.6,
      toggle: (open, who) => {
        door.target = open ? 1 : 0;
        const g = this.game;
        // otwieranie od strony postaci
        if (open && who) { const side = d.axis === 'x' ? Math.sign(who.pos.z - d.z) : Math.sign(who.pos.x - d.x); door.dir = d.axis === 'x' ? -side : side; }
        g.audio.play(open ? 'door' : 'door_close', door.center.clone().setY(y + 1), creaks ? 1 : 0.5);
        if (who === g.player || !who) g.player.makeNoise((creaks ? 30 : 12) * (g.data.upgrades.includes('sneak') ? 0.5 : 1) * (g.player.moveState === 'sneak' ? 0.6 : 1), door.center);
        else this.emitNoise(door.center, 10, 'npc');
      },
    };
    this.doors.push(door);
    this.addInteract({ pos: door.center.clone().setY(y + 1), radius: 1.3, label: () => door.target > 0.5 ? 'Zamknij drzwi' : 'Otwórz drzwi', action: () => { door.toggle(door.target < 0.5, this.game.player); this.game.player.play({ dur: 0.45, pose: 'open' }); } });
    this.animated.push((dt) => {
      door.open = damp(door.open, door.target, 5, dt);
      piv.rotation.y = baseRot + door.open * door.dir * 1.5;
      col2.enabled = door.open < 0.3;
    });
  }
  doorAhead(pos, dx, dz) {
    for (const d of this.doors) {
      if (Math.abs(d.center.y - pos.y) > 1.2) continue;
      const tx = d.center.x - pos.x, tz = d.center.z - pos.z, dist = Math.hypot(tx, tz);
      if (dist > 1.0) continue;
      if (tx * dx + tz * dz > 0) return d;
    }
    return null;
  }

  buildStairs(st) {
    const b = this.b, n = 14, run = st.x1 - st.x0;
    for (let i = 0; i < n; i++) {
      const x = st.x0 + (i + 0.5) * run / n, h = (i + 1) * FL / n;
      b.box('plank', 0xa87a4a, x, h / 2, (st.z0 + st.z1) / 2, run / n + 0.01, h, st.z1 - st.z0, { uv: 1 });
      b.box('plank', 0xc89a6a, x, h - 0.02, (st.z0 + st.z1) / 2, run / n + 0.03, 0.05, st.z1 - st.z0 + 0.04);
    }
    const ramp = this.world.add({ minX: st.x0, maxX: st.x1 + 0.12, minY: 0, maxY: FL, minZ: st.z0, maxZ: st.z1, sight: false, cam: false, stairs: true });
    ramp.heightAt = (x) => clamp((x - st.x0) / run, 0, 1) * FL;
    // poręcz i balustrada na górze
    for (let i = 0; i <= 8; i++) { const x = st.x0 + i * run / 8; b.cyl('plank', 0x6b4528, x, (i + 0.5) * FL / 8 + 0.45, st.z1 + 0.05, 0.025, 0.9); }
    b.box('plank', 0x6b4528, (st.x0 + st.x1) / 2, FL / 2 + 0.92, st.z1 + 0.05, Math.hypot(run, FL), 0.06, 0.08, { rz: Math.atan2(FL, run) });
    for (let i = 0; i <= 10; i++) { const x = st.x0 - 0.1 + i * (run + 0.2) / 10; b.cyl('paint', 0xf6f2ea, x, FL + 0.45, st.z1 + 0.12, 0.025, 0.9); }
    b.box('plank', 0x6b4528, (st.x0 + st.x1) / 2, FL + 0.92, st.z1 + 0.12, run + 0.25, 0.06, 0.1);
    this.world.add({ minX: st.x0 - 0.15, maxX: st.x1 + 0.1, minY: FL, maxY: FL + 1, minZ: st.z1 + 0.05, maxZ: st.z1 + 0.2, sight: false, cam: false });
    this.world.add({ minX: st.x0 - 0.3, maxX: st.x0 - 0.1, minY: FL, maxY: FL + 1, minZ: st.z0, maxZ: st.z1 + 0.2, sight: false, cam: false });
    this.world.add({ minX: st.x0 + 0.3, maxX: st.x1, minY: 0, maxY: FL * 0.9, minZ: st.z1 + 0.0, maxZ: st.z1 + 0.1, sight: false, cam: false, navIgnore: true });
  }

  buildWindows() {
    const T = this.T, b = this.b;
    for (const w of T.windows) {
      const [x, z, axis, f, extra] = w;
      const y = f * FL + 1.5;
      const inward = axis === 'x' ? (z < 0.5 ? 1 : -1) : (x < 0.5 ? 1 : -1);
      const ry = axis === 'x' ? (inward > 0 ? 0 : Math.PI) : (inward > 0 ? Math.PI / 2 : -Math.PI / 2);
      const px = axis === 'x' ? x : x + inward * 0.11, pz = axis === 'x' ? z + inward * 0.11 : z;
      b.frame(px, y, pz, ry, () => {
        b.box('paint', 0xf8f4ec, 0, 0, 0, 1.35, 1.55, 0.06);
        b.plane('emit', 0x1a2a5a, 0, 0, 0.035, 1.15, 1.35, { uv: 0, i: 1 });
        // księżycowa poświata i śnieg za oknem
        b.plane('emit', 0x3a4f9a, 0, -0.3, 0.036, 1.15, 0.7, { uv: 0, i: 0.8 });
        b.plane('emit', 0xd8e4ff, 0, -0.62, 0.037, 1.15, 0.1, { uv: 0, i: 0.9 });
        b.box('paint', 0xf8f4ec, 0, 0, 0.05, 0.05, 1.35, 0.03);
        b.box('paint', 0xf8f4ec, 0, 0.1, 0.05, 1.15, 0.05, 0.03);
        b.box('paint', 0xf8f4ec, 0, -0.8, 0.1, 1.5, 0.06, 0.22);
        if (extra === 'curtain') for (const s of [-1, 1]) b.box('fabric', 0x9b2a3a, s * 0.85, 0.05, 0.14, 0.45, 2.0, 0.08, { r: 0.03 });
      });
      // poświata księżyca na podłodze
      const mx = px + (axis === 'x' ? 0 : inward * 1.0), mz = pz + (axis === 'x' ? inward * 1.0 : 0);
      b.plane('emit', 0x2a3a7a, mx, f * FL + 0.013, mz, axis === 'x' ? 1.2 : 1.6, axis === 'x' ? 1.6 : 1.2, { rx: -Math.PI / 2, uv: 0, i: 0.35 });
      const inside = new THREE.Vector3(px + (axis === 'x' ? 0 : inward * 0.7), f * FL, pz + (axis === 'x' ? inward * 0.7 : 0));
      if (extra === 'curtain') {
        this.addHide({ type: 'curtain', name: 'Za zasłoną', hidePos: new THREE.Vector3(px + (axis === 'x' ? 0.85 : inward * 0.3), f * FL, pz + (axis === 'x' ? inward * 0.3 : 0.85)), hideYaw: ry + Math.PI, exitPos: inside.clone(), maxFat: 3, exposeFat: 6, pose: 'idle', checkFrom: inside.clone().add(new THREE.Vector3(axis === 'x' ? 0.85 : inward * 0.8, 0, axis === 'x' ? inward * 0.8 : 0.85)), at: new THREE.Vector3(px, f * FL, pz) });
      }
      if (f === 0) {
        const wx = { pos: inside.clone().setY(1.2), axis, inward, x, z };
        this.windowsExit.push(wx);
        this.addInteract({ pos: wx.pos, radius: 0.85, label: 'Wyjdź przez okno', action: () => this.game.exitHouse('window') });
      }
    }
  }

  buildFrontDoor() {
    const T = this.T, [x, z] = T.front;
    const piv = new THREE.Group();
    const panel = mesh(Geo.rbox(1.24, 2.2, 0.07, 0.02), 0x6b1e2a, { rough: 0.5 }); panel.position.set(0.62, 1.1, 0); piv.add(panel);
    const wreath = mesh(Geo.torus(0.25, 16), 0x1d5a3c); wreath.scale.setScalar(0.45); wreath.position.set(0.62, 1.55, -0.06); piv.add(wreath);
    const kn = mesh(Geo.sphere(8), 0xffc23d, { metal: 0.8 }); kn.scale.setScalar(0.08); kn.position.set(1.1, 1.0, -0.06); piv.add(kn);
    piv.position.set(x - 0.62, 0, z); this.scene.add(piv);
    this.frontDoor = { piv, pos: new THREE.Vector3(x, 0, z - 0.8), out: new THREE.Vector3(x, 0, z + 0.5) };
    this.world.add({ minX: x - 0.65, maxX: x + 0.65, minY: 0, maxY: 2.2, minZ: z - 0.08, maxZ: z + 0.08, wall: true });
    this.addInteract({ pos: new THREE.Vector3(x, 1, z - 0.6), radius: 1.3, label: 'Wyjdź drzwiami frontowymi', action: () => this.game.exitHouse('door') });
    // wycieraczka
    this.b.box('fabric', 0x5a3a2a, x, 0.01, z - 0.6, 1.2, 0.02, 0.6);
  }

  // ---------------- umeblowanie ----------------
  furnish(r) {
    const ctx = this.ctx, rnd = this.rnd, y = r.y;
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0;
    const nearDoorZ = (z) => z;
    const lampOn = (p) => rnd() < p;
    switch (r.type) {
      case 'living': {
        const [fx, fz] = this.T.fire;
        FU.fireplace(ctx, fx + 0.4, y, fz, Math.PI / 2);
        FU.rug(ctx, cx + 0.3, y, cz + 0.2, Math.min(3.4, w - 2), Math.min(2.6, d - 1.4), pick([0xb03040, 0x3a5a9a, 0x7a4a8a]));
        FU.sofa(ctx, cx + 0.8, y, r.z1 - 0.75, Math.PI, pick([0x7a3b5c, 0x3b5a7a, 0x5a7a3b, 0x8a6a3a]));
        FU.coffeeTable(ctx, cx + 0.8, y, r.z1 - 2.0, 0);
        FU.tv(ctx, cx + 0.8, y, r.z0 + 0.45, 0);
        FU.armchair(ctx, r.x1 - 0.7, y, cz - 0.2, -Math.PI / 2);
        FU.xmasTree(ctx, r.x0 + 0.95, y, r.z1 - 0.95, this.house.type === 'villa' ? 1.25 : 1, 3 + Math.floor(this.wealth * 4) + (this.house.type === 'villa' ? 2 : 0));
        FU.cookies(ctx, cx + 1.1, y + 0.43, r.z1 - 2.05);
        FU.floorLamp(ctx, r.x1 - 0.5, y, r.z1 - 0.5, lampOn(0.25));
        FU.plant(ctx, r.x1 - 0.45, y, r.z0 + 0.45);
        if (w > 8) FU.bookshelf(ctx, cx + 3, y, r.z0 + 0.2, 0, 1.4);
        FU.picture(ctx, cx + 0.8, y + 1.9, r.z1 - 0.12, Math.PI);
        FU.ceilingLamp(ctx, cx, y, cz, H, false, r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
      case 'kitchen': {
        FU.kitchenRow(ctx, cx, y, r.z0 + 0.42, 0, Math.min(w - 1.6, 3.6));
        FU.fridge(ctx, r.x1 - 0.5, y, r.z1 - 0.5, -Math.PI / 2);
        FU.diningTable(ctx, cx - 0.3, y, cz + 0.6, 0, 1.4, 0.85, 4);
        FU.plant(ctx, r.x0 + 0.4, y, r.z1 - 0.4);
        FU.ceilingLamp(ctx, cx, y, cz, H, lampOn(0.4), r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        this.kitchen = new THREE.Vector3(cx, y, r.z0 + 1.2);
        break;
      }
      case 'dining': {
        FU.diningTable(ctx, cx, y, cz, 0, 2.4, 1.1, 6);
        FU.rug(ctx, cx, y, cz, 3.6, 2.4, 0x8a3a3a);
        FU.bookshelf(ctx, r.x1 - 0.25, y, cz, -Math.PI / 2, 1.6);
        FU.vaseTable(ctx, cx, y, r.z1 - 0.35, Math.PI);
        FU.plant(ctx, r.x0 + 0.5, y, r.z1 - 0.5);
        FU.ceilingLamp(ctx, cx, y, cz, H, false, r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
      case 'bed': {
        const back = r.z0 < 0.5 ? 'n' : 's';
        const bz = back === 'n' ? r.z0 + 1.15 : r.z1 - 1.15;
        const by = back === 'n' ? 0 : Math.PI;
        FU.bed(ctx, cx, y, bz, by, { double: true, color: pick([0x6a7bd0, 0xd06a7b, 0x7bd06a, 0xd0b06a]) });
        FU.nightstand(ctx, cx - 1.25, y, back === 'n' ? r.z0 + 0.35 : r.z1 - 0.35, by, false, chance(0.6) ? this.rollLoot(0.35) : null);
        FU.nightstand(ctx, cx + 1.25, y, back === 'n' ? r.z0 + 0.35 : r.z1 - 0.35, by, false, chance(0.5) ? pick(['phone', 'watch', 'headphones']) : null);
        FU.wardrobe(ctx, r.x1 - 0.4, y, cz, -Math.PI / 2, { w: Math.min(1.6, d - 1.8), loot: chance(0.5) ? this.rollLoot(0.3) : null });
        FU.dresser(ctx, r.x0 + 0.35, y, cz, Math.PI / 2, chance(0.55 + this.wealth * 0.3) ? (this.wealth > 0.5 && chance(0.5) ? 'jewelry' : this.rollLoot(0.4)) : null);
        FU.rug(ctx, cx, y, cz + (back === 'n' ? 1.2 : -1.2), 2.4, 1.4, pick([0xd8c8a8, 0x9aa8c8]));
        FU.picture(ctx, cx, y + 1.7, back === 'n' ? r.z0 + 0.12 : r.z1 - 0.12, back === 'n' ? 0 : Math.PI);
        FU.ceilingLamp(ctx, cx, y, cz, H, false, r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
      case 'kid': {
        const back = r.z0 < 0.5 ? 'n' : 's';
        const bx = r.x0 + 0.65, bz = back === 'n' ? r.z0 + 1.0 : r.z1 - 1.0;
        const info = FU.bed(ctx, bx, y, bz, back === 'n' ? 0 : Math.PI, { kid: true, color: pick([0x5ac0e8, 0xf78ac8, 0x8ae88a, 0xffc04a]) });
        // łóżko obrócone wzdłuż ściany
        r.bed = info;
        const ns = FU.nightstand(ctx, bx + 0.9, y, back === 'n' ? r.z0 + 0.3 : r.z1 - 0.3, back === 'n' ? 0 : Math.PI, true, null);
        ns.L.color?.setHex?.(0x9ab0ff);
        FU.desk(ctx, r.x1 - 0.8, y, back === 'n' ? r.z1 - 0.45 : r.z0 + 0.45, back === 'n' ? Math.PI : 0, chance(0.7) ? pick(['tablet', 'console', 'drone', 'headphones', 'phone']) : null);
        FU.toyChest(ctx, r.x1 - 0.45, y, cz, -Math.PI / 2, chance(0.7) ? pick(['teddy', 'toycar', 'drone', 'console']) : null);
        if (d > 3.5) FU.wardrobe(ctx, r.x0 + 0.35, y, back === 'n' ? r.z1 - 0.9 : r.z0 + 0.9, Math.PI / 2, { w: 1.0, color: 0xf0e0c0, loot: chance(0.3) ? 'teddy' : null });
        FU.rug(ctx, cx + 0.3, y, cz, 1.8, 1.4, pick([0x5ac0e8, 0xf78ac8, 0xffd27a]));
        FU.toys(ctx, r, this.house.toys);
        FU.poster(ctx, cx, y + 1.7, back === 'n' ? r.z0 + 0.12 : r.z1 - 0.12, back === 'n' ? 0 : Math.PI, pick([0x3bb5ff, 0xff7b9e, 0x7bff9e]));
        FU.ceilingLamp(ctx, cx, y, cz, H, false, r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        // pluszak na półce do kradzieży
        const ted = createItemModel('teddy', pick([0xc98a4b, 0xf0f0f0, 0xe8a0c0]));
        ted.position.set(bx, y + 0.62, bz + (back === 'n' ? 0.75 : -0.75)); ted.rotation.y = back === 'n' ? 0 : Math.PI;
        this.scene.add(ted);
        this.addLoot({ pos: ted.position.clone(), item: 'teddy', obj: ted, label: 'Pluszak z łóżka dziecka', hold: 1.3, risky: true });
        break;
      }
      case 'bath': {
        FU.bathroom(ctx, r);
        FU.ceilingLamp(ctx, cx, y, cz, H, false, r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
      case 'hall': {
        FU.rug(ctx, cx, y, cz, w - 1.5, 0.8, 0x7a3a3a);
        FU.vaseTable(ctx, r.x1 - 0.55, y, cz, -Math.PI / 2);
        for (let i = 0; i < 3; i++) FU.picture(ctx, r.x0 + 2 + i * (w / 4), y + 1.7, r.z0 + 0.12, 0);
        FU.ceilingLamp(ctx, cx, y, cz, H, lampOn(0.55), r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
      case 'office': {
        FU.desk(ctx, cx, y, r.z0 + 0.5, 0, pick(['laptop', 'laptop', 'tablet', 'watch']));
        FU.bookshelf(ctx, r.x0 + 0.22, y, cz, Math.PI / 2, Math.min(2, d - 1.5));
        FU.armchair(ctx, r.x1 - 0.6, y, r.z1 - 0.6, -Math.PI * 0.75);
        if (this.wealth > 0.6) FU.dresser(ctx, r.x1 - 0.3, y, cz - 0.3, -Math.PI / 2, chance(0.6) ? 'collectible' : 'jewelry');
        FU.tv(ctx, cx, y, r.z1 - 0.3, Math.PI);
        FU.ceilingLamp(ctx, cx, y, cz, H, false, r);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
      case 'stair': case 'landing': {
        FU.ceilingLamp(ctx, cx + 1.5, y, cz + 1.2, H, lampOn(0.3), r);
        FU.plant(ctx, r.x1 - 0.4, y, r.z1 - 0.4);
        FU.lightSwitch(ctx, r, this.switchPos(r));
        break;
      }
    }
  }
  switchPos(r) {
    // przy pierwszych drzwiach pokoju
    const d = this.T.doors.find((d) => d[3] === r.f && ((d[2] === 'x' && (Math.abs(d[1] - r.z0) < 0.05 || Math.abs(d[1] - r.z1) < 0.05) && d[0] > r.x0 && d[0] < r.x1) || (d[2] === 'z' && (Math.abs(d[0] - r.x0) < 0.05 || Math.abs(d[0] - r.x1) < 0.05) && d[1] > r.z0 && d[1] < r.z1)));
    if (!d) return new THREE.Vector3((r.x0 + r.x1) / 2, r.y + 1.2, (r.z0 + r.z1) / 2);
    const inZ = d[2] === 'x' ? (Math.abs(d[1] - r.z0) < 0.05 ? 0.3 : -0.3) : 0, inX = d[2] === 'z' ? (Math.abs(d[0] - r.x0) < 0.05 ? 0.3 : -0.3) : 0;
    const off = (d[5] || 1.2) / 2 + 0.25;
    const p = new THREE.Vector3(d[0] + (d[2] === 'x' ? off : inX), r.y + 1.2, d[1] + (d[2] === 'z' ? off : inZ));
    const b = this.b;
    b.box('paint', 0xffffff, p.x + (d[2] === 'z' ? -inX * 0.6 : 0), p.y, p.z + (d[2] === 'x' ? -inZ * 0.6 : 0), d[2] === 'x' ? 0.08 : 0.02, 0.12, d[2] === 'x' ? 0.02 : 0.08);
    return p;
  }

  placeCreaky() {
    const T = this.T, p = this.house.creaky;
    for (const r of this.rooms) {
      if (r.type === 'bath' || r.type === 'kitchen') continue;
      for (let x = r.x0 + 0.3; x < r.x1 - 0.3; x += 0.6) for (let z = r.z0 + 0.3; z < r.z1 - 0.3; z += 0.6) {
        if (this.rnd() < p * (r.type === 'hall' ? 1.6 : 1)) {
          this.creaky.add(this.ck(x, z, r.f));
          if (!this.onCarpet(x, z, r.y)) this.b.box('plank', 0x8a6040, Math.floor(x / 0.6) * 0.6 + 0.3, r.y + 0.004, Math.floor(z / 0.6) * 0.6 + 0.3, 0.55, 0.008, 0.16, { uv: 1 });
        }
      }
    }
  }
  ck(x, z, f) { return Math.floor(x / 0.6) + ',' + Math.floor(z / 0.6) + ',' + f; }
  onCarpet(x, z, y) { return this.carpets.some((c) => Math.abs(c.y - y) < 0.5 && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1); }
  roomAt(p) { return this.rooms.find((r) => Math.abs(r.y - p.y) < 1.5 && p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1); }
  surfaceAt(x, y, z) {
    const f = y > FL - 0.5 ? 1 : 0;
    const r = this.roomAt({ x, y, z });
    if (this.onCarpet(x, z, f * FL)) return { type: 'carpet', creaky: false };
    const type = r && (r.type === 'bath' || r.type === 'kitchen') ? 'tile' : 'wood';
    return { type, creaky: this.creaky.has(this.ck(x, z, f)) };
  }
  blockedAt(x, z, y) {
    for (const b of this.world.query(x - 0.3, x + 0.3, z - 0.3, z + 0.3)) if (b.solid && !b.floor && b.maxY > y + 0.1 && b.minY < y + 1) return true;
    return false;
  }

  // ---------------- systemy ----------------
  addLight(pos, color, intensity, distance, kind, level) {
    const l = new THREE.PointLight(color, 0, distance, 1.6);
    l.position.copy(pos);
    this.scene.add(l);
    const room = this.roomAt(pos);
    const L = { l, pos: pos.clone(), on: false, level, base: intensity, kind, room, setOn: (v) => { L.on = v; l.intensity = v ? intensity : 0; } };
    this.lights.push(L);
    return L;
  }
  lightAt(p) {
    const room = this.roomAt(p);
    let v = 0.1;
    for (const L of this.lights) {
      if (!L.on) continue;
      const d = L.pos.distanceTo(p);
      if (L.room === room) v += L.level * clamp(1.2 - d / 6, 0.25, 1);
      else if (d < 3) v += L.level * 0.3 * (1 - d / 3);
    }
    if (this.fire && this.fireplace) { const d = this.fireplace.pos.distanceTo(p); if (d < 5 && this.roomAt(this.fireplace.pos) === room) v += 0.35 * (1 - d / 5) * this.fire.power; }
    return clamp(v, 0, 1.2);
  }
  createFire(pos) {
    const f = createFire(0.75, 0.8);
    f.position.copy(pos);
    f.light.castShadow = this.game.q.ao;
    f.light.shadow.mapSize.set(512, 512);
    f.light.shadow.bias = -0.002;
    this.scene.add(f);
    this.fire = f;
    return f;
  }
  addHide(o) { this.hides.push(o); o.room = this.roomAt(o.hidePos); return o; }
  hideSpotsNear(p, r) { return this.hides.filter((h) => h.at.distanceTo(p) < r && Math.abs(h.at.y - p.y) < 1.5); }
  searchPointsNear(p, r) {
    const out = [];
    for (let i = 0; i < 6; i++) { const q = this.nav.randomPoint(this.nav.floorOf(p.y)); if (q && Math.hypot(q.x - p.x, q.z - p.z) < r) out.push(new THREE.Vector3(q.x, q.y, q.z)); }
    out.push(p.clone());
    return out;
  }
  kitchenPoint() { return this.kitchen ? this.kitchen.clone() : new THREE.Vector3(this.T.W / 2, 0, this.T.D / 2); }
  addLoot(o) {
    o.value = lootValue(o.item, this.wealth, this.rnd) * (this.event === 'golden' && o.item === 'collectible' ? 1.5 : 1);
    o.taken = false;
    const L = LOOT[o.item];
    const it = this.addInteract({
      pos: o.pos, radius: 1.15, hold: o.hold ?? 1,
      label: () => o.gift ? 'Ukradnij prezent (przytrzymaj)' : `Ukradnij: ${L.name} (przytrzymaj)`,
      enabled: () => !o.taken,
      action: () => this.game.stealItem(o, this),
    });
    o.it = it;
    this.loots.push(o);
    return o;
  }
  addContainer(o) {
    const f = o.frame;
    const p = f.w(o.lx, o.ly, o.lz);
    // animowany element (drzwiczki / szuflada / wieko)
    const part = mesh(Geo.box(0), 0xe5e2d8);
    part.material = part.material.clone();
    part.scale.set(o.w, o.kind === 'lid' ? 0.05 : o.h, 0.03);
    part.position.copy(p); part.rotation.y = f.ry;
    if (o.kind !== 'shelf') this.scene.add(part);
    const st = { open: false, k: 0 };
    const base = p.clone();
    this.animated.push((dt) => {
      st.k = damp(st.k, st.open ? 1 : 0, 6, dt);
      if (o.kind === 'drawer') part.position.copy(base).add(f.w(0, 0, 0.35 * st.k).sub(f.w(0, 0, 0)));
      else if (o.kind === 'lid') { part.position.copy(base).add(new THREE.Vector3(0, st.k * 0.25, 0)); part.rotation.set(-st.k * 1.2, f.ry, 0, 'YXZ'); }
      else if (o.kind === 'door') { part.rotation.y = f.ry - st.k * 1.4; part.position.copy(base).add(f.w(-o.w / 2 * (1 - Math.cos(st.k * 1.4)), 0, o.w / 2 * Math.sin(st.k * 1.4)).sub(f.w(0, 0, 0))); }
    });
    const it = this.addInteract({
      pos: p.clone().add(f.w(0, 0, 0.3).sub(f.w(0, 0, 0))), radius: 1.1,
      label: () => `Przeszukaj: ${o.name}`, enabled: () => !st.open,
      action: () => {
        st.open = true;
        o.openDoors?.forEach((d) => (d.target = 0.9));
        this.game.audio.play('drawer', p, 1);
        this.game.player.makeNoise(o.noise * (this.game.player.moveState === 'sneak' ? 0.6 : 1));
        this.game.player.play({ dur: 0.6, pose: 'open' });
        if (o.loot) {
          const m = createItemModel(o.loot);
          const lp = f.w(o.lx, o.ly - (o.kind === 'lid' ? 0.2 : o.h / 2 - 0.05), o.lz - 0.15);
          m.position.copy(lp); m.rotation.y = f.ry;
          this.scene.add(m);
          this.addLoot({ pos: lp.clone(), item: o.loot, obj: m, hold: 0.8 });
          this.game.ui.toast(`Znalazłeś: ${LOOT[o.loot].name}!`, 'gold');
        } else this.game.ui.toast(pick(['Pusto…', 'Tylko stare skarpety i kurz.', 'Nic tu nie ma.', 'Same rachunki.']));
      },
    });
    this.containers.push(o);
  }
  addKnock(o) { o.fallen = false; o.k = 0; this.knocks.push(o); }
  knockOver(o, loud = null) {
    if (o.fallen) return;
    o.fallen = true;
    o.dir = Math.random() * Math.PI * 2;
    this.game.audio.play('crash', o.pos.clone().setY(o.pos.y + 0.5), 1);
    this.game.player.makeNoise(loud ?? o.loud ?? 65, o.pos);
    this.game.cam.shake(0.05);
    o.onFall?.();
  }
  onSpotCheck(agent, spot, start) {
    const p = this.game.player;
    if (p.mode === 'hide' && p.hideSpot === spot) { this.tension = start ? 1 : 0; if (start) this.game.ui.toast(`${agent.name} zatrzymuje się przy kryjówce…`, 'bad', 2); }
  }
  tvOnNear(p) { return this.tvs.some((t) => t.state.on && t.pos.distanceTo(p) < 5); }

  // ---------------- domownicy ----------------
  spawnAgents() {
    const kids = this.rooms.filter((r) => r.type === 'kid' && r.bed);
    const n = Math.min(this.house.kids, kids.length);
    const names = ['Kasia', 'Antek', 'Zosia', 'Franek', 'Hania', 'Kuba', 'Ola', 'Staś'].sort(() => this.rnd() - 0.5);
    for (let i = 0; i < n; i++) {
      const r = kids[i];
      const sleepwalk = this.event === 'sleepwalker' && i === 0;
      const a = new Agent(this, { kind: 'child', name: names[i], pos: r.bed.sleepPos, yaw: r.bed.sleepYaw, bed: r.bed, sleepDepth: this.house.sleepDepth * (0.9 + this.rnd() * 0.3), state: sleepwalk ? 'sleepwalk' : 'sleep', thirsty: this.event === 'thirsty' && i === 0 });
      if (sleepwalk) { a.pos.copy(r.bed.standPos); a.inBed = false; a.rig.eyesClosed = true; }
      this.agents.push(a);
    }
    // czujniki ruchu w willach
    for (const s of (this.T.sensors || []).slice(0, this.house.sensors)) {
      const [x, z, f] = s;
      const g = new THREE.Group();
      const body = mesh(Geo.rbox(0.18, 0.12, 0.1, 0.03), 0xf0f0f0); g.add(body);
      const led = mesh(Geo.sphere(8), 0xff2030, { emit: true }); led.material = led.material.clone(); led.scale.setScalar(0.04); led.position.set(0, 0, 0.06); g.add(led);
      g.position.set(x, f * FL + 2.55, z); this.scene.add(g);
      this.sensors.push({ pos: new THREE.Vector3(x, f * FL + 2.5, z), led, t: 0, armed: true, f });
    }
  }
  buildEvent() {
    const ev = this.event;
    if (ev === 'dad_tv') {
      const living = this.rooms.find((r) => r.type === 'living');
      const sofaHide = this.hides.find((h) => h.type === 'sofa');
      if (living && sofaHide) {
        const sp = sofaHide.hidePos.clone(); sp.z += 0.85; sp.y = living.y + 0.55;
        const a = new Agent(this, { kind: 'parent', name: 'Tata', pos: sp, yaw: Math.PI / 2, sleepDepth: 0.7, bed: { sleepPos: sp, sleepYaw: Math.PI / 2, standPos: sp.clone().setY(living.y).add(new THREE.Vector3(0, 0, -0.9)) } });
        this.agents.push(a);
        sofaHide.disabled = true;
        const tvx = this.tvs[0]; if (tvx) { tvx.state.on = true; tvx.light.setOn(true); tvx.screen.material.color.setRGB(0.4, 0.6, 1.2); }
      }
    }
    if (ev === 'cat') {
      const cat = createQuadruped({ kind: 'dog', scale: 0.32, color: pick([0x333333, 0xe89040, 0xdddddd]), light: 0xffffff, collar: false });
      const p = this.nav.randomPoint(0);
      cat.root.position.set(p.x, 0, p.z);
      this.scene.add(cat.root);
      this.cat = { rig: cat, pos: cat.root.position, target: null, t: 0, knockT: rand(15, 30), yaw: 0 };
    }
    if (ev === 'golden') {
      if (this.tree) {
        const g = createGiftBox(0.4, 0.4, 0.4, 0xffcc33, 0xc8102e);
        g.position.copy(this.tree.pos).add(new THREE.Vector3(0.2, 0, -0.85));
        g.children[0].material = g.children[0].material.clone(); g.children[0].material.emissive = new THREE.Color(0x664400);
        this.scene.add(g);
        this.addLoot({ pos: g.position.clone().setY(0.2), item: 'collectible', obj: g, label: 'ZŁOTY PREZENT', hold: 1.6, gift: true });
      }
    }
  }
  spawnCops() {
    if (this.copsSpawned) return;
    this.copsSpawned = true;
    const fd = this.frontDoor;
    for (let i = 0; i < 2; i++) {
      const a = new Agent(this, { kind: 'cop', name: 'Policjant', pos: fd.pos.clone().add(new THREE.Vector3(i * 0.6 - 0.3, 0, -0.3)), yaw: Math.PI, state: 'search' });
      a.startSearch(this.game.player.pos.clone());
      a.lastHeard = this.game.player.pos.clone();
      this.agents.push(a);
    }
    this.game.audio.play('door', fd.pos, 1.2);
    this.game.ui.toast('🚨 Policja wchodzi do domu!', 'bad', 3.5);
    fd.piv.rotation.y = -1.4;
  }
  raiseAlarm(agent, reason) {
    if (this.alarmed) { this.game.police.raise(0.5, 'Dzieci krzyczą!'); return; }
    this.alarmed = true;
    this.game.audio.play('alarm', agent.pos, 1);
    this.game.police.alarmAt(this.house, reason === 'caught' ? 2 : 1.5);
  }

  enter() {
    this.game.audio.setMood('stealth');
  }

  update(dt, t) {
    super.update(dt);
    const g = this.game, p = g.player;
    for (const fn of this.animated) fn(dt);
    // ogień i dym
    if (this.fire) {
      this.fire.update(t, dt);
      if (Math.random() < dt * 6 * this.fire.power) this.sparks.emit(this.fire.position.x + rand(-0.2, 0.2), this.fire.position.y + 0.3, this.fire.position.z + rand(-0.1, 0.1), rand(-0.1, 0.1), rand(0.8, 1.6), rand(-0.1, 0.1), rand(0.5, 1.1), 0.05, 1, 0.6, 0.2, 1, { drag: 0.5 });
      g.audio.loop('fire', 'fire', this.fire.position, this.fire.power);
      if (Math.random() < dt * 2) g.audio.play('crackle', this.fire.position, 0.5 * this.fire.power);
    }
    // lampki na choince
    if (this.treeLights) this.treeLights.forEach((m, i) => { const on = Math.sin(t * 2.2 + i * 1.7) > -0.3; m.material.color.setScalar(on ? 3 : 0.4); m.material.color.multiply(new THREE.Color([0xff3b4e, 0xffd23b, 0x3bff8a, 0x3bb5ff][i % 4])); });
    // telewizor – migotanie
    for (const tv of this.tvs) if (tv.state.on) { tv.light.l.intensity = tv.light.base * (0.7 + Math.random() * 0.5); if (Math.random() < dt * 1.5) g.audio.play('tv', tv.pos, 0.6); }
    // zabawki pod stopami
    if (p.loc === this && p.onGround && p.mode === 'walk' && p.speedNow > 0.3) {
      for (const toy of this.toys) {
        if (Math.abs(toy.y - p.pos.y) > 0.5) continue;
        toy.cool -= dt;
        const d = Math.hypot(toy.x - p.pos.x, toy.z - p.pos.z);
        if (d < 0.38 + p.fat * 0.02 && toy.cool <= 0) {
          toy.cool = 1.5;
          const loud = p.moveState === 'sneak' ? 22 : p.moveState === 'run' ? 75 : 55;
          g.audio.play('squeak', toy.obj.position, 1);
          p.makeNoise(loud * (1 + p.fat * 0.05), toy.obj.position);
          g.ui.toast('PISK! Nadepnąłeś na zabawkę!', 'bad', 1.6);
          // kopnięcie zabawki
          const dx = toy.x - p.pos.x, dz = toy.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
          toy.x += dx / l * 0.5; toy.z += dz / l * 0.5;
          if (!this.blockedAt(toy.x, toy.z, toy.y)) toy.obj.position.set(toy.x, toy.y, toy.z); else { toy.x = toy.obj.position.x; toy.z = toy.obj.position.z; }
          toy.obj.rotation.y += 1.5;
        }
      }
      // przewracanie przedmiotów
      for (const k of this.knocks) {
        if (k.fallen || Math.abs(k.pos.y - p.pos.y) > 0.8) continue;
        const d = Math.hypot(k.pos.x - p.pos.x, k.pos.z - p.pos.z);
        const reach = k.r + p.radius + p.fat * 0.03;
        if (d < reach && (p.speedNow > 3.2 || (p.fat >= 6 && p.speedNow > 1.5 && Math.random() < dt * 3))) this.knockOver(k);
        else if (d < reach * 0.8) { // delikatne odepchnięcie
          const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z, l = Math.hypot(dx, dz) || 1;
          p.pos.x = k.pos.x + dx / l * reach * 0.8; p.pos.z = k.pos.z + dz / l * reach * 0.8;
        }
      }
    }
    for (const k of this.knocks) {
      if (!k.fallen || k.k >= 1) continue;
      k.k = Math.min(1, k.k + dt * 3.5);
      const e = k.k * k.k;
      k.obj.rotation.x = Math.cos(k.dir) * e * 1.5; k.obj.rotation.z = Math.sin(k.dir) * e * 1.5;
      if (k.fallH) k.obj.position.y = k.pos.y + k.fallH * (1 - e);
    }
    // czujniki ruchu
    for (const s of this.sensors) {
      s.t += dt;
      s.led.material.color.setRGB(Math.sin(s.t * 4) > 0 ? 3 : 0.3, 0.05, 0.05);
      if (!s.armed || p.loc !== this || p.mode === 'hide') continue;
      const d = s.pos.distanceTo(p.pos);
      if (d < 4.5 && Math.abs(p.pos.y - s.f * FL) < 1 && p.speedNow > (p.moveState === 'sneak' ? 1.6 : 0.6) && this.world.lineOfSight(s.pos, p.pos.clone().setY(p.pos.y + 1))) {
        s.armed = false;
        g.ui.toast('🔴 Czujnik ruchu! Włączył się alarm!', 'bad', 3);
        g.audio.play('alarm', s.pos, 1.3);
        this.emitNoise(s.pos, 120, 'alarm');
        this.raiseAlarm({ pos: s.pos }, 'sensor');
      }
    }
    // kot
    if (this.cat) this.updateCat(dt);
    // domownicy
    let maxS = 0, txt = '';
    this.anyAwake = false;
    for (const a of this.agents) {
      a.update(dt);
      const v = Math.max(a.aware, a.state === 'sleep' || a.state === 'restless' ? a.disturb / 78 : a.suspicion * 0.6);
      if (v >= maxS) { maxS = v; txt = `${a.name}: ${a.state === 'sleep' ? 'śpi' : a.state === 'restless' ? 'wierci się' : a.state === 'chase' ? 'POŚCIG!' : a.state === 'search' ? 'szuka' : a.state === 'investigate' ? 'sprawdza' : a.state === 'return' ? 'wraca spać' : a.state === 'sleepwalk' ? 'lunatykuje' : 'czuwa'}`; }
      if (!['sleep', 'restless', 'sleepwalk'].includes(a.state)) this.anyAwake = true;
    }
    this.susp = clamp(maxS, 0, 1); this.suspText = txt;
    if (this.anyAwake) this.everAwake = true;
    this.noiseEvents.length = 0;
    // napięcie – bicie serca
    const threat = this.agents.reduce((m, a) => Math.max(m, a.state === 'chase' ? 1 : a.state === 'search' || a.state === 'investigate' ? 0.6 : a.aware), 0);
    this.threat = threat;
    this.heartT = (this.heartT || 0) - dt;
    if (threat > 0.4 || this.tension) { if (this.heartT < 0) { this.heartT = threat > 0.9 ? 0.45 : 0.75; g.audio.play('heart', null, 0.7 + threat * 0.4); } }
    g.audio.setMood(this.agents.some((a) => a.state === 'chase') ? 'chase' : threat > 0.4 || this.tension ? 'tension' : 'stealth');
  }
  updateCat(dt) {
    const c = this.cat;
    c.t += dt; c.knockT -= dt;
    if (!c.target || c.t > 8) { const q = this.nav.randomPoint(0); c.target = new THREE.Vector3(q.x, 0, q.z); c.t = 0; c.path = this.nav.find(c.pos.x, 0, c.pos.z, q.x, 0, q.z); c.pi = 1; }
    let sp = 0;
    if (c.path && c.pi < c.path.length) {
      const wp = c.path[c.pi], dx = wp.x - c.pos.x, dz = wp.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.2) c.pi++; else { sp = 1.1; c.pos.x += dx / d * sp * dt; c.pos.z += dz / d * sp * dt; c.yaw = Math.atan2(dx, dz); }
    }
    c.rig.root.rotation.y = c.yaw;
    c.rig.update(dt, sp, 'walk');
    if (c.knockT < 0) {
      c.knockT = rand(20, 40);
      const k = this.knocks.filter((k) => !k.fallen).sort((a, b) => a.pos.distanceTo(c.pos) - b.pos.distanceTo(c.pos))[0];
      if (k && k.pos.distanceTo(c.pos) < 4) { this.knockOver(k, 70); this.game.audio.play('meow', c.pos, 1); this.game.ui.toast('Kot coś zrzucił! Hałas!', '', 2); }
      else this.game.audio.play('meow', c.pos, 0.8);
    }
    const p = this.game.player;
    if (p.loc === this && p.pos.distanceTo(c.pos) < 0.6 && p.speedNow > 0.5 && !c.hissT) { c.hissT = 3; this.game.audio.play('meow', c.pos, 1.3); p.makeNoise(45, c.pos); this.game.ui.toast('Nadepnąłeś kotu na ogon! MIAU!', 'bad', 2); }
    if (c.hissT) c.hissT = Math.max(0, c.hissT - dt);
  }

  hud() {
    return { objective: this.lootTaken ? 'Kradnij dalej albo uciekaj: komin, drzwi lub okno' : 'Okradnij dom po cichu. Prezenty są pod choinką.', showNoise: true, susp: this.susp, suspText: this.suspText };
  }
  drawMinimap(g) {
    const p = this.game.player;
    const f = p.pos.y > FL - 0.5 ? 1 : 0;
    for (const r of this.rooms) {
      if (r.f !== f) continue;
      g.fillStyle = r === this.roomAt(p.pos) ? 'rgba(255,209,102,0.22)' : 'rgba(120,140,200,0.18)';
      g.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
      g.strokeStyle = 'rgba(220,230,255,0.6)'; g.lineWidth = 0.12; g.strokeRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    }
    for (const l of this.loots) if (!l.taken && Math.abs(l.pos.y - f * FL) < 1.5) { g.fillStyle = '#ffd166'; g.beginPath(); g.arc(l.pos.x, l.pos.z, 0.22, 0, 7); g.fill(); }
    const ears = this.game.data.upgrades.includes('ears');
    for (const a of this.agents) {
      if (Math.abs(a.pos.y - f * FL) > 1.5) continue;
      const vis = ears || a.state === 'chase' || a.canSee(0) > 0 || a.pos.distanceTo(p.pos) < 4;
      if (!vis) continue;
      g.fillStyle = a.state === 'chase' ? '#ff4d5e' : a.state === 'sleep' ? '#9ab0ff' : '#ffa04a';
      g.beginPath(); g.arc(a.pos.x, a.pos.z, 0.3, 0, 7); g.fill();
      if (!['sleep', 'restless'].includes(a.state)) { g.fillStyle = 'rgba(255,160,74,0.18)'; g.beginPath(); g.moveTo(a.pos.x, a.pos.z); g.arc(a.pos.x, a.pos.z, 3.5, Math.PI / 2 - a.yaw - a.fov, Math.PI / 2 - a.yaw + a.fov); g.fill(); }
    }
    if (this.fireplace) { g.fillStyle = '#ff7b2e'; g.fillRect(this.fireplace.inner.x - 0.4, this.fireplace.inner.z - 0.4, 0.8, 0.8); }
  }
  dispose() {
    this.game.audio.stopLoop('fire');
    super.dispose();
  }
}
