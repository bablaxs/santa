// Więzienie „Śnieżka” – pełna lokacja 3D: cele, korytarze, stołówka, świetlica, pralnia, biuro strażników,
// spacerniak, kanał wentylacyjny. Plan dnia, współwięźniowie z charakterami i zaufaniem, przysługi, handel,
// pokusa kradzieży i kieszonkostwo, bójki, strażnicy oraz trzy drogi ucieczki + odsiadka wyroku.
import * as THREE from 'three';
import { Builder, Geo, mesh } from '../gfx/builder.js';
import { Location } from './location.js';
import { NavGrid } from '../ai/nav.js';
import { createHumanoid, SKINS } from '../gfx/characters.js';
import { createEmote } from '../gfx/effects.js';
import { clamp, damp, dampAngle, angDiff, rand, pick, chance } from '../core/util.js';
import { Snow } from '../gfx/effects.js';

const PHASES = [
  { id: 'cela', name: 'Apel w celach', dur: 25, zones: ['cell'] },
  { id: 'stolowka', name: 'Stołówka', dur: 45, zones: ['canteen', 'hall'] },
  { id: 'spacer', name: 'Spacerniak', dur: 45, zones: ['yard', 'hall', 'common'] },
  { id: 'pralnia', name: 'Praca w pralni', dur: 45, zones: ['laundry', 'hall'] },
  { id: 'wolny', name: 'Czas wolny', dur: 45, zones: ['canteen', 'hall', 'common', 'yard', 'laundry', 'cells'] },
  { id: 'cisza', name: 'Cisza nocna', dur: 9999, zones: ['cell'] },
];
const ZONES = {
  cell: [[8, 0, 12, 6]], cells: [[0, 0, 24, 10]], canteen: [[24, 0, 40, 12]], hall: [[0, 6, 40, 14]],
  laundry: [[0, 14, 12, 30]], common: [[12, 14, 28, 22]], yard: [[12, 22, 40, 30]], office: [[28, 14, 40, 22]],
};
const inRect = (p, r) => p.x >= r[0] && p.x <= r[2] && p.z >= r[1] && p.z <= r[3];

// Współwięźniowie
const INMATES = [
  { id: 'kluska', name: 'Zbyszek „Kluska”', icon: '🥐', look: { coat: 0xff7a1a, belly: 1.2, hair: 0x8a6a4a, bald: true, mustache: true },
    desc: 'Były piekarz. Siedzi za „pożyczenie” 300 kg mąki. Kocha jedzenie i grubych ludzi.',
    spots: { cela: [2, 3, 0], stolowka: [30, 4, 1], spacer: [16, 26, 0], pralnia: [4, 20, 0], wolny: [30, 8, 1] } },
  { id: 'waldek', name: 'Wielki Waldek', icon: '💪', look: { coat: 0xff7a1a, scale: 1.18, hair: 0x2a1a10, beard: true },
    desc: 'Najsilniejszy na bloku. Szanuje tylko siłę. I masę.',
    spots: { cela: [18, 3, 0], stolowka: [36, 8, 1], spacer: [32, 27, 0], pralnia: [8, 26, 0], wolny: [32, 27, 0] } },
  { id: 'jasiek', name: 'Elf Jasiek', icon: '🧝', look: { coat: 0xff7a1a, scale: 0.8, hair: 0xe8c070, antlers: false },
    desc: 'Były elf z fabryki zabawek. Handluje wszystkim. Waluta: laski cukrowe.',
    spots: { cela: [22, 3, 0], stolowka: [27, 9, 1], spacer: [24, 29, 0], pralnia: [2, 28, 0], wolny: [16, 20, 1] } },
  { id: 'profesor', name: 'Profesor Grzywna', icon: '🎓', look: { coat: 0xff7a1a, hair: 0xdddddd, glasses: true, beard: true },
    desc: 'Mózg bloku. Zna każdą drogę na zewnątrz. Siedzi za fałszowanie kartek świątecznych.',
    spots: { cela: [6, 3, 0], stolowka: [33, 4, 1], spacer: [20, 25, 0], pralnia: [10, 16, 0], wolny: [14, 16, 1] } },
  { id: 'rudolf', name: 'Rudolf Kowalczyk', icon: '🦌', look: { coat: 0xff7a1a, hair: 0x6a3a1a, antlers: true },
    desc: 'Twierdzi, że był reniferem. Ma czerwony nos. Nikt nie wie, za co siedzi.',
    spots: { cela: [14, 3, 0], stolowka: [27, 4, 1], spacer: [36, 24, 0], pralnia: [6, 16, 0], wolny: [26, 18, 0] } },
];

class NPC {
  constructor(P, o) {
    this.P = P; this.game = P.game; this.o = o;
    this.kind = o.kind; this.name = o.name;
    this.rig = createHumanoid(o.look);
    this.root = this.rig.root;
    P.scene.add(this.root);
    this.emote = createEmote(); this.emote.position.y = 2.25 * (o.look.scale || 1); this.root.add(this.emote);
    this.pos = o.pos.clone(); this.yaw = o.yaw || 0; this.speed = 0; this.phase = 0;
    this.path = null; this.pi = 0; this.target = null; this.repath = 0;
    this.anim = 'idle'; this.mode = 'idle'; this.t = 0;
  }
  goTo(t, run = false, dt) {
    if (!this.path || this.repath < 0 || !this.target || this.target.distanceTo(t) > 0.5) {
      this.target = t.clone(); this.repath = 1.5;
      this.path = this.P.nav.find(this.pos.x, 0, this.pos.z, t.x, 0, t.z); this.pi = 1;
    }
    let wp = this.path?.[this.pi];
    if (wp && Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 0.3) { this.pi++; wp = this.path[this.pi]; }
    if (!wp) { this.speed = damp(this.speed, 0, 8, dt); return true; }
    const sp = run ? 4.2 : 1.5;
    this.speed = damp(this.speed, sp, 6, dt);
    this.yaw = dampAngle(this.yaw, Math.atan2(wp.x - this.pos.x, wp.z - this.pos.z), 8, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    this.P.world.resolve(this.pos, 0.28, 1.7, 0.3, (b) => !b.cellDoor || b.enabled);
    return false;
  }
  face(p, dt, k = 6) { this.yaw = dampAngle(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z), k, dt); }
  sees(p, range = 12, fov = 1.1) {
    const d = this.pos.distanceTo(p);
    if (d > range) return false;
    const off = Math.abs(angDiff(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z)));
    if (off > fov && d > 1.5) return false;
    return this.P.world.lineOfSight(new THREE.Vector3(this.pos.x, 1.6, this.pos.z), new THREE.Vector3(p.x, 1.2, p.z));
  }
  draw(dt, anim) {
    const r = this.rig;
    r.anim.params.phase = (this.phase += this.speed * dt * 3.3);
    r.anim.params.moving = clamp(this.speed, 0, 1);
    r.anim.params.act = (this.t * 0.6) % 1;
    r.anim.play(this.speed > 2.6 ? 'run' : this.speed > 0.3 ? 'walk' : anim, 8);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    r.update(dt, 0, 0);
    this.emote.tick(dt);
  }
}

export class Prison extends Location {
  constructor(game) {
    super(game, 'prison');
    this.interior = true;
    this.cellDoors = []; this.inmates = []; this.guards = [];
    this.build();
    this.spawn();
  }
  get st() { return this.game.data.prison; }

  // ---------------- budowa ----------------
  build() {
    const b = new Builder(), sc = this.scene, H = 3.4;
    this.b = b;
    sc.background = new THREE.Color(0x0a0f22);
    sc.fog = new THREE.Fog(0x0a0f22, 18, 45);
    sc.add(new THREE.HemisphereLight(0xc8d4ff, 0x30303a, 0.75));
    const moon = new THREE.DirectionalLight(0x9fb0ff, 0.6); moon.position.set(30, 30, 40); sc.add(moon);
    // podłogi
    b.box('concrete', 0x8d929e, 20, -0.1, 11, 40, 0.2, 22, { uv: 0.6 });
    b.box('tile', 0xd8dce4, 32, -0.09, 6, 16, 0.2, 12, { uv: 1 });
    b.box('snow', 0xf4f8ff, 26, -0.1, 26, 28, 0.2, 8);
    b.box('concrete', 0x6e7380, 6, -0.1, 26, 12, 0.2, 8, { uv: 0.6 });
    this.world.add({ minX: -5, maxX: 45, minY: -0.2, maxY: 0, minZ: -2, maxZ: 31, floor: true, navIgnore: true });
    // sufity (bez spacerniaka)
    for (const [x0, z0, x1, z1] of [[0, 0, 40, 14], [0, 14, 28, 22], [28, 14, 40, 22], [0, 22, 12, 30]]) b.box('paint', 0xd0d4dc, (x0 + x1) / 2, H + 0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0);
    const W = (x0, z0, x1, z1, col = 0xb8bcc8, h = H, mat = 'concrete') => {
      const w = Math.max(0.2, x1 - x0), d = Math.max(0.2, z1 - z0);
      b.box(mat, col, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, w, h, d, { uv: 0.6 });
      b.box('paint', 0x5a6070, (x0 + x1) / 2, 0.6, (z0 + z1) / 2, w + 0.02, 1.2, d + 0.02);
      this.world.add({ minX: (x0 + x1) / 2 - w / 2, maxX: (x0 + x1) / 2 + w / 2, minY: 0, maxY: h, minZ: (z0 + z1) / 2 - d / 2, maxZ: (z0 + z1) / 2 + d / 2, wall: true });
    };
    // zewnętrzne
    W(0, -0.1, 40, -0.1); W(-0.1, 0, -0.1, 18); W(-0.1, 21, -0.1, 30); W(40.1, 0, 40.1, 17); W(40.1, 19, 40.1, 30);
    W(0, 30.1, 12, 30.1);
    // płot spacerniaka
    for (let x = 12; x <= 40; x += 2) b.cyl('metal', 0x555a66, x, 2, 30.1, 0.06, 4);
    b.box('metal', 0x666b77, 26, 3.9, 30.1, 28, 0.08, 0.08);
    for (let i = 0; i < 6; i++) b.box('metal', 0x7a7f8a, 26, 0.5 + i * 0.6, 30.1, 28, 0.02, 0.02);
    this.world.add({ minX: 12, maxX: 40, minY: 0, maxY: 4.5, minZ: 30, maxZ: 30.3, sight: false });
    // cele
    for (let i = 1; i < 6; i++) W(i * 4, 0, i * 4, 6);
    W(24, 0, 24, 7); W(24, 9, 24, 12);
    // przednia ściana z kratami – pręty
    for (let i = 0; i < 6; i++) {
      const x0 = i * 4;
      for (const [a0, a1] of [[x0, x0 + 1.4], [x0 + 2.6, x0 + 4]]) {
        for (let x = a0 + 0.1; x < a1; x += 0.18) b.cyl('metal', 0x50545e, x, H / 2, 6, 0.025, H);
        this.world.add({ minX: a0, maxX: a1, minY: 0, maxY: H, minZ: 5.95, maxZ: 6.05, sight: false });
      }
      b.box('metal', 0x50545e, x0 + 2, 2.3, 6, 4, 0.08, 0.08);
      // drzwi celi – suwane kraty
      const door = new THREE.Group();
      for (let x = -0.55; x <= 0.56; x += 0.16) { const bar = mesh(Geo.cyl(6), 0x3a3e48, { metal: 0.7, rough: 0.4 }); bar.scale.set(0.05, 2.25, 0.05); bar.position.set(x, 1.13, 0); door.add(bar); }
      for (const y of [0.1, 1.1, 2.2]) { const r = mesh(Geo.box(0), 0x3a3e48, { metal: 0.7 }); r.scale.set(1.2, 0.06, 0.06); r.position.y = y; door.add(r); }
      door.position.set(x0 + 2, 0, 6.08);
      sc.add(door);
      const col = this.world.add({ minX: x0 + 1.4, maxX: x0 + 2.6, minY: 0, maxY: 2.3, minZ: 5.95, maxZ: 6.15, dynamic: true, sight: false, cellDoor: true, door: true });
      this.cellDoors.push({ mesh: door, col, x: x0 + 2, open: 0 });
      // wyposażenie celi
      b.box('metal', 0x6a6e78, x0 + 0.5, 0.45, 2.5, 0.9, 0.08, 2.0);
      b.box('fabric', 0xd8d0b8, x0 + 0.5, 0.55, 2.5, 0.85, 0.12, 1.9, { r: 0.04 });
      b.box('metal', 0x6a6e78, x0 + 0.5, 1.75, 2.5, 0.9, 0.08, 2.0);
      b.box('fabric', 0xc8c0a8, x0 + 0.5, 1.85, 2.5, 0.85, 0.12, 1.9, { r: 0.04 });
      for (const z of [1.55, 3.45]) b.cyl('metal', 0x6a6e78, x0 + 0.92, 1.0, z, 0.03, 2.0);
      this.world.add({ minX: x0 + 0.05, maxX: x0 + 0.95, minY: 0, maxY: 2, minZ: 1.5, maxZ: 3.5, sight: false });
      b.cyl('gloss', 0xe8ecf0, x0 + 3.5, 0.22, 0.5, 0.2, 0.44);
      b.box('gloss', 0xe8ecf0, x0 + 3.5, 0.8, 0.15, 0.4, 0.3, 0.2);
      this.world.add({ minX: x0 + 3.2, maxX: x0 + 3.8, minY: 0, maxY: 0.6, minZ: 0.1, maxZ: 0.8, sight: false });
      b.box('paint', 0x2a2e38, x0 + 2, 2.4, 0.02, 0.6, 0.4, 0.04);
      b.plane('emit', 0x2a3a6a, x0 + 2, 2.4, 0.05, 0.5, 0.3, { uv: 0, i: 0.8 });
      for (let k = -1; k <= 1; k++) b.cyl('metal', 0x50545e, x0 + 2 + k * 0.15, 2.4, 0.06, 0.015, 0.4);
    }
    this.myCell = { x: 10, z: 3, bed: new THREE.Vector3(8.5, 0.6, 2.5), door: this.cellDoors[2] };
    // kratka wentylacyjna w celi gracza
    b.box('metal', 0x9aa0aa, 11, 0.45, 0.04, 0.8, 0.6, 0.04);
    for (let k = 0; k < 6; k++) b.box('metal', 0x50545e, 11, 0.2 + k * 0.1, 0.07, 0.75, 0.03, 0.02);
    this.vent = new THREE.Vector3(11, 0, 0.6);
    // kanał wentylacyjny (za ścianą)
    b.box('metal', 0x7a808c, 26, 0.9, -0.65, 31, 0.06, 0.9);
    b.box('metal', 0x7a808c, 26, 0.0, -0.65, 31, 0.06, 0.9);
    b.box('metal', 0x7a808c, 26, 0.45, -1.1, 31, 0.9, 0.06);
    b.box('metal', 0x8a909c, 11, 0.45, -0.2, 0.06, 0.9, 0.9);
    // korytarz – oznaczenia
    b.box('paint', 0xffd23b, 12, 0.005, 8, 24, 0.01, 0.1);
    // stołówka
    b.box('metal', 0xb8bcc6, 32, 0.5, 1.2, 12, 1.0, 1.0);
    b.box('gloss', 0xe4e8ee, 32, 1.03, 1.2, 12.2, 0.06, 1.1);
    for (let i = 0; i < 6; i++) b.box('metal', 0x9aa0aa, 27 + i * 2, 1.06, 1.2, 1.6, 0.08, 0.7);
    this.world.add({ minX: 26, maxX: 38, minY: 0, maxY: 1.1, minZ: 0.7, maxZ: 1.7, sight: false });
    this.canteenCounter = new THREE.Vector3(32, 0, 2.3);
    this.tables = [];
    for (const [x, z] of [[28, 4.5], [32, 4.5], [36, 4.5], [28, 8.5], [32, 8.5], [36, 8.5]]) {
      b.box('metal', 0xc8ccd6, x, 0.75, z, 2.4, 0.06, 1.0);
      b.cyl('metal', 0x777777, x, 0.37, z, 0.06, 0.74);
      for (const s of [-1, 1]) { b.box('metal', 0x9aa0aa, x, 0.45, z + s * 0.85, 2.4, 0.06, 0.35); this.world.add({ minX: x - 1.2, maxX: x + 1.2, minY: 0, maxY: 0.5, minZ: z + s * 0.85 - 0.18, maxZ: z + s * 0.85 + 0.18, sight: false }); }
      this.world.add({ minX: x - 1.2, maxX: x + 1.2, minY: 0, maxY: 0.8, minZ: z - 0.5, maxZ: z + 0.5, sight: false });
      for (const s of [-0.6, 0.6]) { b.box('metal', 0xd0d4dc, x + s, 0.79, z, 0.4, 0.02, 0.3); }
      this.tables.push({ x, z });
    }
    // świąteczna dekoracja – smutna choinka w stołówce
    b.cone('paint', 0x2a5a3a, 38.5, 0.8, 11, 0.6, 1.6, { seg: 8 });
    b.sphere('emit', 0xffd27a, 38.5, 1.7, 11, 0.1, 0.1, 0.05, { i: 3 });
    // świetlica
    b.box('plank', 0x3b2a20, 20, 0.25, 14.6, 2, 0.5, 0.5); b.box('gloss', 0x111114, 20, 1.0, 14.6, 1.5, 0.9, 0.06);
    this.tvScreen = mesh(Geo.box(0), 0x4a6ab0, { emit: true }); this.tvScreen.material = this.tvScreen.material.clone(); this.tvScreen.scale.set(1.35, 0.78, 0.01); this.tvScreen.position.set(20, 1.0, 14.64); sc.add(this.tvScreen);
    this.world.add({ minX: 19, maxX: 21, minY: 0, maxY: 1.5, minZ: 14.2, maxZ: 15, sight: false });
    for (const [x, z] of [[15, 18], [24, 18]]) { b.box('plank', 0x8a6a4a, x, 0.75, z, 1.6, 0.06, 1.0); b.cyl('plank', 0x5a3a2a, x, 0.37, z, 0.06, 0.74); this.world.add({ minX: x - 0.8, maxX: x + 0.8, minY: 0, maxY: 0.8, minZ: z - 0.5, maxZ: z + 0.5, sight: false }); }
    b.box('plank', 0x5a3a2a, 12.4, 1.0, 19, 0.4, 2.0, 2.4);
    this.world.add({ minX: 12.1, maxX: 12.7, minY: 0, maxY: 2, minZ: 17.8, maxZ: 20.2 });
    this.bookshelf = new THREE.Vector3(13.2, 0, 19);
    // pralnia
    for (let i = 0; i < 4; i++) {
      const z = 15.5 + i * 2;
      b.box('gloss', 0xeef0f4, 0.7, 0.55, z, 0.9, 1.1, 0.9, { r: 0.05 });
      b.cyl('glass', 0x9fc6ff, 1.16, 0.6, z, 0.28, 0.04, 0.28, { az: Math.PI / 2 });
      this.world.add({ minX: 0.2, maxX: 1.2, minY: 0, maxY: 1.1, minZ: z - 0.45, maxZ: z + 0.45 });
    }
    this.washers = [15.5, 17.5, 19.5, 21.5].map((z) => new THREE.Vector3(1.6, 0, z));
    for (const [x, z] of [[6, 18], [8, 22], [5, 27]]) {
      b.box('fabric', 0x9aa8c8, x, 0.55, z, 1.2, 0.8, 0.8, { r: 0.05 });
      b.box('fabric', 0xf4f4f4, x, 0.95, z, 1.0, 0.2, 0.6, { r: 0.1 });
      this.world.add({ minX: x - 0.6, maxX: x + 0.6, minY: 0, maxY: 1.0, minZ: z - 0.4, maxZ: z + 0.4, sight: false });
    }
    this.uniformBasket = new THREE.Vector3(8, 0, 23);
    // brama załadunkowa pralni
    this.bayDoor = mesh(Geo.box(0), 0x6a6e78, { metal: 0.5 }); this.bayDoor.scale.set(0.12, 3, 3); this.bayDoor.position.set(-0.1, 1.5, 19.5); sc.add(this.bayDoor);
    this.bayCol = this.world.add({ minX: -0.2, maxX: 0, minY: 0, maxY: 3, minZ: 18, maxZ: 21, dynamic: true, wall: true });
    this.truck = new THREE.Group();
    const tb = mesh(Geo.rbox(2.4, 2.4, 5, 0.1), 0xf4f4f4); tb.position.set(0, 1.6, 0); this.truck.add(tb);
    const cab = mesh(Geo.rbox(2.3, 1.8, 1.6, 0.2), 0x2e86ab); cab.position.set(0, 1.3, 3.2); this.truck.add(cab);
    for (const [x, z] of [[1.1, 2.9], [-1.1, 2.9], [1.1, -1.6], [-1.1, -1.6]]) { const w = mesh(Geo.cyl(14), 0x15151a); w.scale.set(0.8, 0.3, 0.8); w.rotation.z = Math.PI / 2; w.position.set(x, 0.4, z); this.truck.add(w); }
    this.truck.position.set(-3.2, 0, 19.5); this.truck.rotation.y = Math.PI; this.truck.visible = false;
    sc.add(this.truck);
    // biuro strażników
    b.box('plank', 0x6b4528, 34, 0.4, 16.5, 2.4, 0.8, 1.0);
    b.box('gloss', 0x222226, 34, 1.0, 16.3, 0.6, 0.4, 0.05);
    this.world.add({ minX: 32.8, maxX: 35.2, minY: 0, maxY: 0.8, minZ: 16, maxZ: 17 });
    for (let i = 0; i < 4; i++) b.box('emit', 0x60a0ff, 30 + i * 0.7, 2.1, 14.15, 0.6, 0.4, 0.02, { i: 1.4 });
    b.box('metal', 0x50545e, 39.5, 1.2, 21.5, 0.8, 2.4, 0.6);
    this.gateDoor = mesh(Geo.box(0), 0x3a3e48, { metal: 0.6 }); this.gateDoor.scale.set(0.15, 2.4, 2); this.gateDoor.position.set(40.1, 1.2, 18); sc.add(this.gateDoor);
    this.gateCol = this.world.add({ minX: 39.9, maxX: 40.3, minY: 0, maxY: 2.4, minZ: 17, maxZ: 19, dynamic: true, wall: true });
    b.box('emit', 0xff3040, 39.9, 2.6, 18, 0.05, 0.2, 0.4, { i: 2 });
    // wewnętrzne ściany z przejściami
    W(0, 10, 10, 10); W(14, 10, 24, 10);
    W(24, 12, 30, 12); W(33, 12, 40, 12);
    W(0, 14, 5, 14); W(7, 14, 18, 14); W(21, 14, 33, 14); W(35, 14, 40, 14);
    W(12, 14, 12, 17.6); W(12, 20.4, 12, 26); W(12, 28, 12, 30);
    W(12, 22, 19, 22); W(21, 22, 28, 22);
    W(28, 14, 28, 22); W(28, 22, 33, 22); W(35, 22, 40, 22);
    // drzwi do biura (od spacerniaka) – zamknięte kratą
    b.box('metal', 0x50545e, 34, 1.2, 22, 2, 2.4, 0.1);
    this.world.add({ minX: 33, maxX: 35, minY: 0, maxY: 2.4, minZ: 21.9, maxZ: 22.1, sight: false });
    // spacerniak: kosz, drążki, ławki
    b.cyl('metal', 0x555a66, 38, 1.7, 26, 0.08, 3.4);
    b.box('paint', 0xffffff, 37.6, 3.2, 26, 0.06, 1.0, 1.5);
    b.torus('metal', 0xff7a1a, 37.3, 3.0, 26, 0.25, 0.02, { rx: Math.PI / 2 });
    for (const x of [16, 20]) { b.box('plank', 0x8a6a4a, x, 0.45, 23.2, 2, 0.08, 0.5); this.world.add({ minX: x - 1, maxX: x + 1, minY: 0, maxY: 0.5, minZ: 23, maxZ: 23.5, sight: false }); }
    b.cyl('metal', 0x555a66, 28, 1.1, 28, 0.04, 2.2); b.cyl('metal', 0x555a66, 30, 1.1, 28, 0.04, 2.2); b.box('metal', 0x555a66, 29, 2.2, 28, 2.1, 0.06, 0.06);
    for (let i = 0; i < 6; i++) b.sphere('snow', 0xffffff, 14 + i * 4.3, 0.1, 29, 1.2, 0.35, 0.8);
    // wieża strażnicza widoczna za płotem
    b.box('concrete', 0x8e93a3, 42, 4.5, 33, 2.4, 9, 2.4);
    b.box('emit', 0xfff2c0, 42, 9.4, 33, 3.4, 0.6, 3.4, { i: 1.2 });
    b.box('concrete', 0x8e93a3, 26, 3, 35, 40, 6, 1);
    // lampy
    const lamps = [[4, 8], [12, 8], [20, 8], [28, 6], [36, 6], [8, 12], [20, 12], [32, 13], [6, 18], [6, 26], [16, 18], [24, 18], [34, 18], [10, 3], [2, 3], [18, 3]];
    for (const [x, z] of lamps) { b.box('emit', 0xf0f4ff, x, H - 0.03, z, 1.2, 0.05, 0.3, { i: 1.5 }); }
    for (const [x, z, i] of [[8, 8, 10], [20, 8, 8], [32, 6, 12], [20, 18, 9], [6, 20, 9], [34, 18, 9], [10, 3, 5], [20, 12, 6]]) { const l = new THREE.PointLight(0xe8eeff, i, 12, 1.5); l.position.set(x, H - 0.4, z); sc.add(l); }
    const ys = new THREE.SpotLight(0xeaf2ff, 200, 40, 0.5, 0.5, 1.2); ys.position.set(42, 9, 33); ys.target.position.set(26, 0, 26); sc.add(ys, ys.target);
    this.yardSpot = ys;
    this.static = b.build();
    sc.add(this.static);
    this.snow = new Snow(this.game.q.snow * 0.15 | 0, 18, { h: 12 });
    this.scene.add(this.snow.points);
    // nawigacja
    this.nav = new NavGrid([{ y: 0, minX: -0.5, maxX: 40.5, minZ: -0.5, maxZ: 30.5 }], 0.4);
    this.nav.bake(this.world, 0.26, (bx) => bx.solid && !bx.door && !bx.navIgnore);
    // interakcje
    this.addInteract({ pos: new THREE.Vector3(8.6, 0.8, 2.5), radius: 1.3, label: () => this.phase.id === 'cisza' ? 'Idź spać (następny dzień)' : 'Prycza – spać można w ciszy nocnej', enabled: () => this.inMyCell(), action: () => this.sleep() });
    this.addInteract({ pos: this.vent.clone().setY(0.5), radius: 1.0, label: () => this.st.items.screwdriver ? 'Odkręć kratkę wentylacji (ucieczka)' : 'Kratka wentylacji – potrzebny śrubokręt', action: () => this.ventEscape() });
    this.addInteract({ pos: this.canteenCounter.clone().setY(1), radius: 1.6, label: () => this.phase.id === 'stolowka' ? 'Weź porcję (pudding, marchewka)' : 'Wydawanie posiłków – tylko w porze stołówki', action: () => this.takeMeal() });
    this.addInteract({ pos: this.bookshelf.clone().setY(1), radius: 1.3, label: 'Weź książkę z półki', enabled: () => !this.st.items.book && !this.st.bookGiven, action: () => { this.st.items.book = 1; this.game.ui.toast('Wziąłeś „Pana Tadeusza”. Może Profesor się ucieszy.', 'gold'); this.game.audio.play('pickup', null, 0.6); } });
    this.addInteract({ pos: this.uniformBasket.clone().setY(1), radius: 1.3, label: () => this.st.knowsUniform ? 'Przeszukaj kosz (mundur strażnika)' : 'Kosz z praniem', enabled: () => !this.st.items.uniform, action: () => this.searchBasket() });
    this.addInteract({ pos: new THREE.Vector3(-1.2, 1, 19.5), radius: 2.0, label: () => this.truck.visible ? (this.st.items.uniform ? 'Wsiądź do furgonetki w mundurze (ucieczka)' : 'Furgonetka z praniem – potrzebny mundur strażnika') : 'Brama załadunkowa (zamknięta)', enabled: () => this.truck.visible, action: () => this.truckEscape() });
    this.addInteract({ pos: new THREE.Vector3(39.3, 1, 18), radius: 1.6, label: () => this.st.items.keycard ? 'Otwórz bramę kartą (ucieczka)' : 'Brama główna – potrzebna karta strażnika', action: () => this.gateEscape() });
    this.addInteract({ pos: new THREE.Vector3(20, 1, 15.5), radius: 1.5, label: 'Oglądaj telewizję (zmniejsza pokusę)', action: () => { this.st.temptation = Math.max(0, this.st.temptation - 25); this.game.ui.toast('Leci „Kevin sam w domu”. Pokusa maleje.', ''); this.game.player.play({ dur: 2.5, pose: 'idle' }); } });
  }

  spawn() {
    for (const o of INMATES) {
      const s = o.spots.cela;
      const n = new NPC(this, { kind: 'inmate', name: o.name, look: { kind: 'prisoner', coat: 0xff7a1a, pants: 0xff7a1a, skin: pick(SKINS), ...o.look }, pos: new THREE.Vector3(s[0], 0, s[1]) });
      n.def = o; n.id = o.id;
      this.inmates.push(n);
      this.addInteract({ pos: n.pos, radius: 1.6, label: () => `Porozmawiaj: ${o.name}`, enabled: () => !['chase', 'beat', 'fight', 'ko'].includes(n.mode), action: () => this.talk(n), dyn: n });
    }
    const gdefs = [
      { name: 'Strażnik Henryk', keycard: true, route: [[14, 12], [31, 13], [34, 18], [36, 15], [31, 13], [6, 12]] },
      { name: 'Strażnik Bogdan', route: [[2, 8], [22, 8], [26, 8], [36, 10], [26, 8]] },
      { name: 'Strażniczka Grażyna', route: [[16, 26], [36, 28], [26, 24], [8, 20], [4, 26]] },
    ];
    for (const gd of gdefs) {
      const n = new NPC(this, { kind: 'guard', name: gd.name, look: { kind: 'guard', coat: 0x3a4a3a, pants: 0x2a3a2a, skin: pick(SKINS), mustache: chance(0.6), hair: 0x2a1a10 }, pos: new THREE.Vector3(gd.route[0][0], 0, gd.route[0][1]) });
      n.route = gd.route.map(([x, z]) => new THREE.Vector3(x, 0, z)); n.ri = 0; n.keycard = gd.keycard; n.wait = 0;
      const cap = mesh(Geo.cyl(14), 0x2a3a2a); cap.scale.set(0.3, 0.12, 0.3); cap.position.y = 0.22; n.rig.headGroup?.add(cap);
      this.guards.push(n);
    }
    this.henryk = this.guards[0];
  }

  // ---------------- stan ----------------
  static freshState(stars) {
    return {
      days: clamp(1 + Math.ceil(stars), 2, 6), day: 1, phaseI: 0, phaseT: 0,
      items: { laski: 1, screwdriver: 0, uniform: 0, keycard: 0, pudding: 0, book: 0, carrot: 0 },
      trust: { kluska: 10, waldek: 0, jasiek: 15, profesor: 5, rudolf: 20 }, done: {},
      temptation: 20, riotT: 0, warnings: 0, knowsUniform: false, bookGiven: false, mealTaken: -1,
    };
  }
  get phase() { return PHASES[this.st.phaseI]; }
  inMyCell(p = this.game.player.pos) { return inRect(p, ZONES.cell[0]); }
  allowed(p) {
    const ph = this.phase;
    if (this.st.riotT > 0 || this.sendingT > 0 || inRect(p, ZONES.cell[0])) return true;
    return ph.zones.some((z) => ZONES[z].some((r) => inRect(p, r))) || (ph.id !== 'cela' && ph.id !== 'cisza' && inRect(p, [0, 6, 24, 10]));
  }

  enter() {
    const g = this.game;
    g.audio.setMood('prison');
    this.applyPhase(true);
    g.player.attach(this, 10, 0, 3.6, Math.PI);
  }
  applyPhase(first) {
    const ph = this.phase;
    const open = !['cela', 'cisza'].includes(ph.id);
    for (const d of this.cellDoors) d.target = open ? 1 : 0;
    this.truck.visible = ph.id === 'pralnia';
    this.bayCol.enabled = !this.truck.visible;
    if (!first) {
      this.game.audio.play('alarm', null, 0.35);
      this.game.ui.toast(`🔔 ${ph.name}`, '', 3);
      if (ph.id === 'cisza') this.game.ui.toast('Wracaj do celi i połóż się spać (E przy pryczy).', '', 4);
      if (ph.id === 'pralnia') this.game.ui.toast('Przyjechała furgonetka z praniem.', '', 3);
    }
  }
  nextPhase() {
    const st = this.st;
    st.phaseI = (st.phaseI + 1) % PHASES.length; st.phaseT = 0;
    this.applyPhase(false);
  }
  sleep() {
    const g = this.game, st = this.st;
    if (this.phase.id !== 'cisza') { g.ui.toast('Za wcześnie na sen. Poczekaj na ciszę nocną.'); return; }
    g.player.play({ dur: 1.2, pose: 'lie', update: () => g.player.pos.copy(this.myCell.bed) });
    g.ui.fade(1, 800).then(() => {
      st.day++; st.days--;
      st.temptation = Math.min(100, st.temptation + 10);
      if (st.days <= 0) { g.ui.fade(0, 600); g.escapePrison('served'); return; }
      st.phaseI = 0; st.phaseT = 0;
      this.applyPhase(true);
      g.player.attach(this, 10, 0, 3.6, Math.PI);
      g.ui.toast(`Dzień ${st.day}. Do końca wyroku: ${st.days} ${st.days === 1 ? 'dzień' : 'dni'}.`, '', 3.5);
      g.save();
      g.ui.fade(0, 800);
    });
  }

  // ---------------- dialogi ----------------
  talk(n, override) {
    const g = this.game, st = this.st, id = n.id, T = st.trust, it = st.items;
    const fat = g.player.fat;
    if (!st.done['met_' + id]) { st.done['met_' + id] = 1; T[id] += Math.round(g.player.fs.respect * (id === 'kluska' || id === 'waldek' ? 0.6 : 0.2)); }
    const opts = [];
    let line = '';
    const add = (a, t, cond = true) => { if (cond) opts.push([a, t]); };
    if (id === 'kluska') {
      line = T.kluska > 60 ? '„Mikołaju, przyjacielu! Ten brzuch to dzieło sztuki.”' : fat >= 5 ? '„O, porządny chłop. Widać, że szanujesz jedzenie.”' : '„Chudzielec… Przynieś mi pudding ze stołówki, to pogadamy.”';
      add('give_pudding', '🍮 Daj pudding', it.pudding > 0 && !st.done.kluska_pud);
      add('ask_screw', '🔧 Gdzie zdobyć śrubokręt?');
      add('ask_food', '🍔 Jak tu się dobrze najeść?');
    } else if (id === 'waldek') {
      line = T.waldek >= 60 ? '„Szacun, brzuchaty. Jak trzeba będzie zadymy – daj znać.”' : '„Czego? Chcesz pogadać, to najpierw siłowanko na rękę.”';
      add('arm', '💪 Siłowanie na rękę', !st.done.waldek_arm);
      add('riot', '🔥 Zrób zadymę w stołówce (odciągnie strażników)', st.done.waldek_arm && T.waldek >= 50 && st.riotT <= 0);
      add('ask_uniform', '👕 Jak wydostać się furgonetką?', T.waldek >= 40);
    } else if (id === 'jasiek') {
      line = `„Psst! Elf Jasiek, do usług. Wszystko za laski cukrowe. Masz ich: ${it.laski}.”`;
      add('buy_screw', '🔧 Śrubokręt – 3 laski', !it.screwdriver && !st.done.ventUsed);
      add('buy_uniform', '👕 Mundur strażnika – 4 laski', !it.uniform && st.knowsUniform === false);
      add('buy_food', '🍪 Pierniczek z przemytu – 1 laska (pokusa -40)', true);
      add('sell_info', '🗺 Plotki – 1 laska', true);
    } else if (id === 'profesor') {
      line = T.profesor >= 50 ? '„Ach, mój ulubiony student ucieczek.”' : '„Młodzieńcze… a raczej staruszku. Wiedza kosztuje. Lubię dobre książki.”';
      add('give_book', '📖 Daj książkę', it.book && !st.bookGiven);
      add('plan', '🗺 Jak stąd uciec?');
      add('keycard', '💳 Karta do bramy', T.profesor >= 40);
    } else if (id === 'rudolf') {
      line = '„Ja naprawdę byłem reniferem! Ciągnąłem sanie… może nawet Twoje?”';
      add('give_carrot', '🥕 Daj marchewkę', it.carrot > 0 && !st.done.rudolf_carrot);
      add('story', '🦌 Za co siedzisz?');
      add('sleigh', '🛷 Czy moje renifery na mnie czekają?');
    }
    if (override) line = override;
    add('fight', '👊 Wyzwij na solo (bójka)', true);
    add('steal', `🤏 Spróbuj go okraść (pokusa ${Math.round(st.temptation)}%)`, true);
    add('bye', 'Do zobaczenia');
    const html = (l) => `<div class="talk"><div class="who"><span class="big">${n.def.icon}</span><div><b>${n.def.name}</b><small>${n.def.desc}</small><div class="trust">Zaufanie: <i style="width:${clamp(T[id], 0, 100)}%"></i> ${Math.round(T[id])}</div></div></div>
      <p class="line">${l}</p><div class="opts">${opts.map(([a, t]) => `<button class="btn sec" data-a="${a}">${t}</button>`).join('')}</div></div>`;
    g.pauseInput = true; g.input.unlock();
    n.mode = 'talk'; n.talkT = 999;
    const close = () => { g.ui.closeScreen(); g.pauseInput = false; g.input.lock(); if (n.mode === 'talk') n.mode = 'idle'; n.talkT = 0; };
    const say = (s, l) => { s.querySelector('.line').innerHTML = l; s.querySelector('.trust i').style.width = clamp(T[id], 0, 100) + '%'; };
    const s = g.ui.screen(html(line), (a) => {
      const r = this.dialog(n, a);
      if (r === 'close') { close(); return; }
      if (typeof r === 'object' && r.then) { close(); return; }
      if (r) { close(); this.talk(n, r); }
    }, 'talkscr');
  }
  dialog(n, a) {
    const g = this.game, st = this.st, it = st.items, T = st.trust, id = n.id;
    const gain = (k, v) => { T[k] = clamp(T[k] + v, 0, 100); };
    switch (a) {
      case 'bye': return 'close';
      case 'fight': this.startFight(n, true); return 'close';
      case 'give_pudding': it.pudding--; st.done.kluska_pud = 1; gain('kluska', 45); it.laski += 2; g.audio.play('eat', null, 0.7); return '„MMMM! Pudding waniliowy! Masz, dwie laski cukrowe. A śrubokręt? Elf Jasiek ma – handluje laskami.”';
      case 'ask_screw': return T.kluska > 40 ? '„Jasiek ma śrubokręt. Kratka w Twojej celi prowadzi do kanału za murem… ale chudy musisz być! Przy dużym brzuchu utkniesz.”' : '„Najpierw pudding, potem gadanie.”';
      case 'ask_food': return '„Pudding i marchewka na stołówce, w porze posiłku. Jasiek ma pierniczki z przemytu.”';
      case 'arm': {
        g.ui.closeScreen(); g.pauseInput = false;
        const diff = clamp(0.62 - g.player.fat * 0.045, 0.2, 0.62);
        g.startMinigame('mash', { title: 'Siłowanie na rękę z Waldkiem', sub: 'Wciskaj szybko SPACJĘ (na telefonie: ⬤)!', start: 0.5, decay: diff, gain: 0.07, time: 10 }, (ok) => {
          if (ok) { st.done.waldek_arm = 1; gain('waldek', 55); g.ui.toast('Wygrałeś z Wielkim Waldkiem! Szacunek na bloku +', 'gold'); g.audio.play('levelup', null, 1); }
          else { gain('waldek', 5); g.ui.toast('Waldek wygrał. „Wróć, jak przytyjesz.”', 'bad'); }
        });
        return { then: 1 };
      }
      case 'riot': st.riotT = 40; this.game.ui.toast('🔥 ZADYMA! Waldek wywraca stoły w stołówce. Strażnicy biegną gasić!', 'bad', 4); this.game.audio.play('alarm', null, 1); return 'close';
      case 'ask_uniform': st.knowsUniform = true; return '„W pralni, w koszu przy ścianie, czasem leży mundur strażnika z prania. W porze pralni przyjeżdża furgonetka – w mundurze nikt Cię nie zatrzyma.”';
      case 'buy_screw': if (it.laski < 3) return `„Trzy laski, nie mniej. Masz ${it.laski}. Zdobądź więcej – kieszenie współwięźniów są pełne…”`; it.laski -= 3; it.screwdriver = 1; g.audio.play('coin', null, 0.8); return '„Śrubokręt jest Twój. Kratka w Twojej celi… sam wiesz.”';
      case 'buy_uniform': if (it.laski < 4) return `„Mundur to cztery laski. Masz ${it.laski}.”`; it.laski -= 4; it.uniform = 1; g.audio.play('coin', null, 0.8); return '„Mundur strażnika. Trochę ciasny w pasie… W porze pralni jedź furgonetką!”';
      case 'buy_food': if (it.laski < 1) return '„Bez laski nie ma pierniczka.”'; it.laski--; st.temptation = Math.max(0, st.temptation - 40); g.eatSnack(0.5, 20, 'Pierniczek z przemytu! Pokusa kradzieży maleje.'); return '„Smacznego, grubasku.”';
      case 'sell_info': if (it.laski < 1) return '„Plotki kosztują laskę.”'; it.laski--; return pick(['„Henryk nosi kartę do bramy przy pasku. Ostrożnie z kieszonkowcem – jest czujny.”', '„Waldek uwielbia siłowanie na rękę. Grubym łatwiej.”', '„Profesor lubi książki. W świetlicy jest półka.”', '„Rudolf za marchewkę zrobi wszystko.”']);
      case 'give_book': it.book = 0; st.bookGiven = true; gain('profesor', 50); return '„„Pan Tadeusz”! Wspaniale. W zamian: trzy drogi – kanał w Twojej celi (śrubokręt, chudy brzuch), furgonetka z pralni (mundur) i brama główna (karta Henryka + zadyma Waldka).”';
      case 'plan': return T.profesor >= 40 ? '„Kanał wentylacyjny, furgonetka z praniem albo brama główna. Albo odsiedź wyrok, jeśli masz cierpliwość.”' : '„Przynieś mi coś do czytania, to podzielę się wiedzą.”';
      case 'keycard': return '„Strażnik Henryk ma kartę przy pasku. Zajdź go od tyłu i… pożycz (podejdź za nim i wciśnij T). Gdy Waldek zrobi zadymę, biuro strażników będzie puste.”';
      case 'give_carrot': it.carrot--; st.done.rudolf_carrot = 1; gain('rudolf', 50); it.laski += 2; return '„Chrup chrup! Prawdziwa marchewka! Masz dwie laski. I wiedz: Twoje renifery czekają za murem. Gwizdnij, gdy wyjdziesz.”';
      case 'story': return pick(['„Zjadłem burmistrzowi całą choinkę. Z bombkami.”', '„Ponoć zbyt mocno świeciłem nosem nad lotniskiem.”', '„Nie pamiętam. Ale było warto.”']);
      case 'sleigh': return '„Renifery zawsze wracają do swojego Mikołaja. Nawet takiego… okrągłego.”';
      case 'steal': return this.pickpocket(n, false) ? 'close' : 'close';
    }
    return null;
  }

  takeMeal() {
    const g = this.game, st = this.st;
    if (this.phase.id !== 'stolowka') { g.ui.toast('Teraz nie wydają posiłków.'); return; }
    if (st.mealTaken === st.day) { g.ui.toast('Kucharka: „Już dostałeś swoją porcję!”'); return; }
    st.mealTaken = st.day;
    st.items.pudding++; st.items.carrot++;
    g.eatSnack(0.8, 40, 'Więzienna owsianka… Dostajesz też pudding i marchewkę na wynos.');
  }
  searchBasket() {
    const g = this.game, st = this.st;
    g.player.play({ dur: 1.0, pose: 'pick' });
    g.audio.play('drawer', null, 0.6);
    if (st.knowsUniform && this.phase.id === 'pralnia') { st.items.uniform = 1; g.ui.toast('Znalazłeś mundur strażnika!', 'gold'); }
    else if (st.knowsUniform) g.ui.toast('Kosz jest pusty. Mundury przywożą w porze pralni.');
    else g.ui.toast('Same brudne skarpety. Może ktoś wie, czego tu szukać…');
  }

  // ---------------- kieszonkostwo ----------------
  pickpocket(n, forced) {
    const g = this.game, st = this.st;
    const isGuard = n.kind === 'guard';
    const behind = Math.abs(angDiff(n.yaw, Math.atan2(g.player.pos.x - n.pos.x, g.player.pos.z - n.pos.z))) > 1.9;
    g.ui.closeScreen(); g.pauseInput = false;
    const diff = (isGuard ? 0.75 : 0.45) + (behind ? -0.2 : 0.15) + (forced ? 0.1 : 0);
    n.mode = 'robbed';
    g.startMinigame('pick', { difficulty: clamp(diff, 0.2, 0.95), hits: isGuard ? 3 : 2, title: forced ? 'POKUSA! Nie możesz się powstrzymać…' : `Kieszonkowiec: ${n.name}`, sub: 'Spacja, gdy wskazówka jest w zielonym polu' }, (ok) => {
      n.mode = 'idle';
      st.temptation = Math.max(0, st.temptation - (ok ? 60 : 30));
      if (ok) {
        g.data.stats.pickpockets++;
        if (g.data.stats.pickpockets >= 5) g.unlock('pickpocket');
        if (isGuard && n.keycard && !st.items.keycard) { st.items.keycard = 1; n.keycard = false; g.ui.toast('💳 Masz kartę strażnika!', 'gold'); }
        else { const k = randInt(1, 2); st.items.laski += k; g.ui.toast(`Ukradłeś ${k} ${k > 1 ? 'laski' : 'laskę'} cukrową!`, 'gold'); }
        g.audio.play('coin', null, 0.7);
      } else this.caughtStealing(n);
    });
    return true;
  }
  // ---------------- bójki ----------------
  startFight(n, challenge) {
    const g = this.game, st = this.st;
    if (this.fight && this.fight.n === n) return;
    if (this.fight) this.endFight(false, true);
    const tough = { waldek: 170, kluska: 120, jasiek: 70, profesor: 80, rudolf: 100 }[n.id] ?? 100;
    n.hp = n.maxHp = tough; n.mode = 'fight'; n.atkT = 1.2; n.emote.set('👊', '#ff4d5e');
    this.fight = { n, challenge, hp: 100 };
    if (!challenge) st.trust[n.id] = clamp(st.trust[n.id] - 15, 0, 100);
    g.ui.toast(challenge ? `${n.name}: „Solo? Dawaj, brzuchaty!” – bij klawiszem V (telefon: 👊)` : `${n.name}: „Ej! Za co?!” – bójka!`, 'bad', 3.5);
    g.audio.play('gasp', n.pos, 0.8);
    // inni więźniowie się zbiegają i kibicują
    for (const m of this.inmates) if (m !== n && m.mode !== 'chase' && m.pos.distanceTo(n.pos) < 14) { m.mode = 'watch'; m.watchT = 30; }
  }
  endFight(won, silent) {
    const g = this.game, st = this.st, f = this.fight; if (!f) return;
    this.fight = null;
    const n = f.n;
    for (const m of this.inmates) if (m.mode === 'watch') m.mode = 'idle';
    if (silent) { n.mode = 'idle'; n.emote.set('', ''); return; }
    if (won) {
      n.mode = 'ko'; n.koT = 10; n.emote.set('💫', '#ffd166');
      for (const k in st.trust) st.trust[k] = clamp(st.trust[k] + (k === n.id ? (f.challenge ? 25 : -10) : 8), 0, 100);
      if (n.id === 'waldek') { st.done.waldek_arm = 1; st.trust.waldek = Math.max(st.trust.waldek, 60); }
      st.items.laski += 1;
      g.ui.toast(`🥊 Znokautowałeś: ${n.name}! Szacunek na bloku rośnie (+1 🍬).`, 'gold', 4);
      g.audio.play('levelup', null, 0.8); g.addXp?.(40);
    } else {
      n.mode = 'idle'; n.emote.set('😤', '#ff9a3a');
      const p = g.player; p.stunT = 3; p.mode = 'stunned';
      const lost = Math.min(st.items.laski, 1); st.items.laski -= lost;
      g.ui.toast(`😵 ${n.name} wygrał solo.${lost ? ' Zabrał Ci laskę cukrową.' : ''}`, 'bad', 3.5);
      g.audio.play('oof', p.pos, 1);
    }
    // strażnik, który widział bójkę, przybiega
    for (const gd of this.guards) if (gd.sees(g.player.pos, 14, 1.1) && st.riotT <= 0) { gd.chasing = true; gd.emote.set('!', '#4da3ff'); g.audio.play('whistle', gd.pos, 1); g.ui.toast(`${gd.name}: „Bójka?! Do celi!”`, 'bad'); break; }
  }
  playerPunch() {
    const g = this.game, p = g.player;
    if ((this.punchCool || 0) > 0 || p.mode !== 'walk') return;
    this.punchCool = 0.45;
    p.play({ dur: 0.35, pose: 'punch' });
    g.audio.play('whoosh', p.pos, 0.5);
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    let best = null, bd = 1.7;
    for (const n of this.inmates) {
      if (n.mode === 'ko' || n.mode === 'talk') continue;
      const dx = n.pos.x - p.pos.x, dz = n.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.3) { best = n; bd = d; }
    }
    if (!best) return;
    if (!this.fight || this.fight.n !== best) this.startFight(best, false);
    const dmg = 16 + p.fat * 2 + Math.random() * 8;
    best.hp -= dmg;
    const d = Math.hypot(best.pos.x - p.pos.x, best.pos.z - p.pos.z) || 1;
    const kx = best.pos.x + (best.pos.x - p.pos.x) / d * 0.35, kz = best.pos.z + (best.pos.z - p.pos.z) / d * 0.35;
    if (!this.world.lineOfSight || this.world.lineOfSight(best.pos.x, 1, best.pos.z, kx, 1, kz)) { best.pos.x = kx; best.pos.z = kz; }
    best.hitT = 0.3; best.atkT = Math.max(best.atkT, 0.5);
    g.audio.play('punch', best.pos, 1); g.cam.shake(0.18);
    if (best.hp <= 0) this.endFight(true);
  }
  updateFight(dt) {
    const g = this.game, p = g.player, f = this.fight; if (!f) return;
    const n = f.n, d = n.pos.distanceTo(p.pos);
    if (d > 16 || g.data.prison == null) { g.ui.toast(`${n.name}: „Uciekasz, tchórzu?”`, 'bad'); this.endFight(false, true); return; }
    n.atkT -= dt;
    if (n.atkT <= 0 && d < 1.45 && p.mode !== 'stunned') {
      n.atkT = 0.9 + Math.random() * 0.7;
      n.punchAnim = 0.35;
      const dmg = { waldek: 16, kluska: 12, jasiek: 7, profesor: 8, rudolf: 10 }[n.id] ?? 10;
      f.hp -= dmg * (p.mode === 'hide' ? 0 : 1);
      g.audio.play('punch', p.pos, 1); g.cam.shake(0.22); p.rig.jiggle.vy -= 2.5;
      if (f.hp <= 0) this.endFight(false);
    }
  }

  caughtStealing(n) {
    const g = this.game, st = this.st;
    g.audio.play('scream', n.pos, 1);
    if (n.kind === 'guard') { g.ui.toast(`${n.name}: „Złodziej! Do celi!” (+1 dzień)`, 'bad', 3); st.days++; this.sendToCell(); return; }
    st.trust[n.id] = clamp(st.trust[n.id] - 30, 0, 100);
    g.ui.toast(`${n.name}: „ZŁODZIEJ! Bierzcie go!”`, 'bad', 3);
    for (const m of this.inmates) if (m.pos.distanceTo(g.player.pos) < 12 && st.trust[m.id] < 70) { m.mode = 'chase'; m.emote.set('!!', '#ff4d5e'); }
    n.mode = 'chase';
  }
  beating() {
    const g = this.game, st = this.st, p = g.player;
    if (this.beatT > 0) return;
    this.beatT = 4.5;
    p.stunT = 4.5; p.mode = 'stunned';
    g.cam.shake(0.35);
    const chasers = this.inmates.filter((m) => m.mode === 'chase');
    for (const m of chasers) { m.mode = 'beat'; m.beatT = 4.5; }
    const lost = Math.min(st.items.laski, 2);
    st.items.laski -= lost;
    g.ui.toast(`💥 Komiczne lanie! ${lost ? `Zabrali Ci ${lost} laski. ` : ''}Ktoś doniósł strażnikom: +1 dzień.`, 'bad', 4);
    st.days++;
  }
  sendToCell() {
    const g = this.game;
    if (this.sendingT > 0) return;
    this.sendingT = 2;
    for (const gd of this.guards || []) gd.chasing = false;
    g.player.attach(this, 10, 0, 3.6, Math.PI);
    g.ui.fade(1, 150).then(() => g.ui.fade(0, 500));
  }

  // ---------------- ucieczki ----------------
  ventEscape() {
    const g = this.game, st = this.st, p = g.player;
    if (!st.items.screwdriver) { g.ui.toast('Kratka jest przykręcona. Potrzebujesz śrubokręta (Elf Jasiek).'); return; }
    if (this.seenByGuard(8)) { g.ui.toast('Strażnik patrzy! Poczekaj, aż odejdzie.', 'bad'); return; }
    if (p.fat >= 9) { g.ui.toast('Za gruby na ten kanał! Brzuch nie zmieści się w otworze.', 'bad', 3); return; }
    st.done.ventUsed = 1;
    p.play({ dur: 1.5, pose: 'pick', update: (k) => { p.pos.lerp(this.vent, 0.1); p.yaw = Math.PI; } });
    g.audio.play('unlock', null, 1);
    this.ventT = 1.5; this.ventGo = () => {
      const crawl = () => this.crawlCine();
      if (p.fat >= 6) {
        g.ui.toast('Ciasno… brzuch się klinuje!', 'bad');
        g.startMinigame('stuck', { need: 14 + (p.fat - 6) * 6, title: 'Utknąłeś w kanale!', }, (ok) => { if (ok) crawl(); else { g.ui.toast('Strażnicy usłyszeli stękanie! Wyciągnęli Cię z kanału. (+1 dzień)', 'bad', 3.5); st.days++; this.sendToCell(); } });
      } else crawl();
    };
  }
  crawlCine() {
    const g = this.game, p = g.player;
    g.cinematic({
      dur: 6,
      start: () => { p.pos.set(11, 0.05, -0.65); p.yaw = Math.PI / 2; p.rig.anim.play('crawl', 20); g.audio.play('vent', p.pos, 1); },
      update: (k, dt) => {
        p.pos.set(11 + k * 29, 0.05, -0.65); p.yaw = Math.PI / 2;
        p.rig.anim.params.phase += dt * 8; p.rig.anim.play('crawl', 20); p.rig.update(dt, 0, 0);
        p.root.position.copy(p.pos); p.root.rotation.y = p.yaw;
        g.cam.set(new THREE.Vector3(p.pos.x - 1.6, 0.75, -0.65), new THREE.Vector3(p.pos.x + 2, 0.4, -0.65));
        if (Math.random() < dt * 3) g.audio.play('vent', p.pos, 0.5);
      },
      done: () => g.escapePrison('vent'),
      text: 'Kanał wentylacyjny… byle się nie zaklinować!',
    });
  }
  truckEscape() {
    const g = this.game, st = this.st, p = g.player;
    if (!this.truck.visible) return;
    if (!st.items.uniform) { g.ui.toast('Strażnik przy furgonetce Cię zatrzyma. Potrzebujesz munduru (zapytaj Waldka, kup u Jaśka).', 'bad', 3.5); return; }
    st.items.uniform = 0;
    g.cinematic({
      dur: 6,
      start: () => { p.rig.mats.coat.color.setHex(0x3a4a3a); p.rig.mats.pants.color.setHex(0x2a3a2a); this.bayDoor.position.y = 4; },
      update: (k, dt) => {
        if (k < 0.35) { p.pos.lerpVectors(new THREE.Vector3(1, 0, 19.5), new THREE.Vector3(-2, 0, 19.5), k / 0.35); p.yaw = -Math.PI / 2; p.rig.anim.params.phase += dt * 6; p.rig.anim.play('walk', 10); p.root.visible = true; }
        else { p.root.visible = false; this.truck.position.z = 19.5 + (k - 0.35) * 60 * (k - 0.35); }
        p.rig.update(dt, 0, 0); p.root.position.copy(p.pos); p.root.rotation.y = p.yaw;
        g.cam.set(new THREE.Vector3(4, 2.2, 15 + k * 3), k < 0.35 ? p.pos.clone().setY(1.2) : this.truck.position.clone().setY(1.5));
        if (k > 0.35 && Math.random() < dt * 4) g.audio.play('engine', this.truck.position, 0.6);
      },
      done: () => { this.bayDoor.position.y = 1.5; g.escapePrison('truck'); },
      text: 'W mundurze strażnika Mikołaj wsiada do furgonetki z praniem…',
    });
  }
  gateEscape() {
    const g = this.game, st = this.st, p = g.player;
    if (!st.items.keycard) { g.ui.toast('Brama wymaga karty strażnika. Henryk ma ją przy pasku…'); return; }
    if (st.riotT <= 0 && this.seenByGuard(14)) { g.ui.toast('Strażnik Cię widzi przy bramie! „STÓJ!” (+2 dni, karta zabrana)', 'bad', 3.5); st.items.keycard = 0; this.henryk.keycard = true; st.days += 2; this.sendToCell(); return; }
    st.items.keycard = 0;
    g.cinematic({
      dur: 5,
      start: () => { g.audio.play('unlock', null, 1); g.audio.play('alarm', null, 0.6); },
      update: (k, dt) => {
        this.gateDoor.position.z = 18 + Math.min(1, k * 3) * 2;
        if (k > 0.25) { p.pos.lerpVectors(new THREE.Vector3(39, 0, 18), new THREE.Vector3(44, 0, 18), (k - 0.25) / 0.75); p.yaw = Math.PI / 2; p.rig.anim.params.phase += dt * 9; p.rig.anim.play('run', 10); }
        p.rig.update(dt, 0, 0); p.root.position.copy(p.pos); p.root.rotation.y = p.yaw;
        g.cam.set(new THREE.Vector3(35, 2.5, 21), p.pos.clone().setY(1.2));
      },
      done: () => { this.gateDoor.position.z = 18; g.escapePrison('gate'); },
      text: st.riotT > 0 ? 'Zadyma Waldka trwa – brama otwarta kartą Henryka!' : 'Karta działa! Brama się otwiera…',
    });
  }
  seenByGuard(r) { return this.guards.some((gd) => gd.sees(this.game.player.pos, r, 1.2)); }

  // ---------------- aktualizacja ----------------
  update(dt, t) {
    if (this.sendingT > 0) this.sendingT -= dt;
    if (this.ventT > 0) { this.ventT -= dt; if (this.ventT <= 0 && this.ventGo) { const f = this.ventGo; this.ventGo = null; f(); } }
    super.update(dt);
    const g = this.game, st = this.st, p = g.player;
    if (!st) return;
    this.snow.update(t, new THREE.Vector3(26, 0, 26));
    // plan dnia
    st.phaseT += dt;
    if (st.phaseT > this.phase.dur) this.nextPhase();
    if (st.riotT > 0) { st.riotT -= dt; if (st.riotT <= 0) g.ui.toast('Zadyma ucichła. Strażnicy wracają na posterunki.', '', 3); }
    this.beatT = (this.beatT || 0) - dt;
    // drzwi cel
    for (const d of this.cellDoors) { d.open = damp(d.open, d.target, 3, dt); d.mesh.position.x = d.x - d.open * 1.25; d.col.enabled = d.open < 0.5; }
    // telewizor
    this.tvScreen.material.color.setRGB(0.3 + Math.random() * 0.25, 0.4 + Math.random() * 0.2, 0.9);
    // pokusa kradzieży – rośnie w towarzystwie
    if (p.mode === 'walk') {
      const near = this.inmates.filter((m) => m.pos.distanceTo(p.pos) < 4 && m.mode !== 'chase').length;
      st.temptation = clamp(st.temptation + dt * (0.35 + near * 1.1), 0, 100);
      if (st.temptation >= 100 && !g.minigame && !g.screenOpen()) {
        const victim = this.inmates.filter((m) => m.mode !== 'chase').sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
        if (victim && victim.pos.distanceTo(p.pos) < 4) { g.ui.toast('Pokusa wygrywa! Ręka sama sięga do cudzej kieszeni…', 'bad'); this.pickpocket(victim, true); }
      }
    }
    // bójki – V
    this.punchCool = (this.punchCool || 0) - dt;
    if (g.input.tap('KeyV') && !g.minigame && !g.screenOpen()) this.playerPunch();
    this.updateFight(dt);
    // kieszonkowiec – T za plecami
    this.pickTarget = null;
    if (p.mode === 'walk') {
      for (const n of [...this.inmates, ...this.guards]) {
        if (n.mode === 'chase' || n.mode === 'beat') continue;
        const d = n.pos.distanceTo(p.pos);
        if (d < 1.4 && Math.abs(angDiff(n.yaw, Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z))) > 1.9) { this.pickTarget = n; break; }
      }
      if (this.pickTarget && g.input.tap('KeyT') && !g.minigame) this.pickpocket(this.pickTarget, false);
    }
    // więźniowie
    for (const n of this.inmates) {
      n.t += dt; n.repath -= dt;
      let anim = 'idle';
      if (n.mode === 'talk') { n.face(p.pos, dt); n.speed = 0; anim = 'talk'; }
      else if (n.mode === 'robbed') { n.speed = 0; anim = 'idle'; }
      else if (n.mode === 'chase') {
        n.goTo(p.pos, true, dt); anim = 'run';
        if (n.pos.distanceTo(p.pos) < 1.0) this.beating();
        n.chaseT = (n.chaseT || 0) + dt;
        if (n.chaseT > 14) { n.mode = 'idle'; n.chaseT = 0; n.emote.set('', ''); }
      } else if (n.mode === 'fight') {
        const d = n.pos.distanceTo(p.pos);
        if (d > 1.15) { n.goTo(p.pos, true, dt); anim = 'run'; } else { n.speed = 0; n.face(p.pos, dt, 3); anim = 'idle'; }
        n.punchAnim = (n.punchAnim || 0) - dt; n.hitT = (n.hitT || 0) - dt;
        if (n.punchAnim > 0) anim = 'punch'; else if (n.hitT > 0) anim = 'dazed';
      } else if (n.mode === 'ko') {
        n.speed = 0; anim = 'lie'; n.koT -= dt;
        if (n.koT <= 0) { n.mode = 'idle'; n.emote.set('', ''); }
      } else if (n.mode === 'watch') {
        n.watchT -= dt; const c = this.fight?.n;
        if (!c || n.watchT <= 0) n.mode = 'idle';
        else { const mid = c.pos.clone().add(p.pos).multiplyScalar(0.5); if (n.pos.distanceTo(mid) > 3.2) { n.goTo(mid, false, dt); anim = 'walk'; } else { n.speed = 0; n.face(mid, dt); anim = 'cheer'; } }
      } else if (n.mode === 'beat') {
        n.beatT -= dt; n.face(p.pos, dt); n.speed = 0; anim = 'punch';
        if (Math.random() < dt * 3) { g.audio.play('punch', p.pos, 0.8); g.cam.shake(0.12); p.rig.jiggle.vy -= 2; }
        if (n.beatT <= 0) { n.mode = 'idle'; n.chaseT = 0; n.emote.set('', ''); }
      } else if (st.riotT > 0) {
        const t2 = new THREE.Vector3(30 + Math.sin(n.t + n.def.spots.cela[0]) * 4, 0, 6 + Math.cos(n.t * 0.7) * 3);
        n.goTo(t2, true, dt); anim = 'cheer';
      } else {
        const s = n.def.spots[this.phase.id] || n.def.spots.cela;
        const tgt = new THREE.Vector3(s[0], 0, s[1]);
        const arrived = n.goTo(tgt, false, dt);
        if (arrived) { anim = s[2] ? 'sit' : (this.phase.id === 'pralnia' ? 'pick' : this.phase.id === 'stolowka' ? 'eat' : 'idle'); if (n.pos.distanceTo(p.pos) < 3) n.face(p.pos, dt, 2); }
      }
      n.draw(dt, anim);
      // dym "!" etc
    }
    // strażnicy
    const outOfZone = !this.allowed(p.pos) && p.mode !== 'script';
    for (const gd of this.guards) {
      gd.t += dt; gd.repath -= dt;
      let anim = 'idle';
      if (st.riotT > 0) {
        const t2 = new THREE.Vector3(32 + Math.sin(gd.t) * 3, 0, 7);
        gd.goTo(t2, true, dt);
        if (Math.random() < dt * 0.8) g.audio.play('whistle', gd.pos, 0.6);
      } else if (gd.chasing) {
        gd.goTo(p.pos, true, dt);
        if (gd.pos.distanceTo(p.pos) < 1.1 && !(this.sendingT > 0)) {
          gd.chasing = false; st.warnings++;
          if (st.warnings >= 2) { st.days++; st.warnings = 0; g.ui.toast(`${gd.name}: „Drugi raz poza strefą! +1 dzień wyroku.”`, 'bad', 3.5); }
          else g.ui.toast(`${gd.name}: „Co ty tu robisz? Wracaj do celi!”`, 'bad', 3);
          this.sendToCell();
        }
        if (!outOfZone) { gd.chasing = false; gd.emote.set('', ''); }
      } else {
        const wp = gd.route[gd.ri];
        if (gd.wait > 0) { gd.wait -= dt; gd.speed = damp(gd.speed, 0, 8, dt); gd.yaw += Math.sin(gd.t) * dt * 0.8; }
        else if (gd.goTo(wp, false, dt) || gd.pos.distanceTo(wp) < 0.6) { gd.ri = (gd.ri + 1) % gd.route.length; gd.wait = rand(1.5, 4); gd.path = null; }
        if (outOfZone && gd.sees(p.pos, 13, 1.1) && p.mode !== 'hide') { gd.chasing = true; gd.emote.set('!', '#4da3ff'); g.audio.play('whistle', gd.pos, 1); g.ui.toast(`${gd.name}: „STÓJ! Nie wolno tu przebywać!”`, 'bad'); }
      }
      gd.draw(dt, anim);
    }
    // muzyka napięcia
    const danger = this.guards.some((x) => x.chasing) || this.inmates.some((m) => m.mode === 'chase');
    g.audio.setMood(danger ? 'chase' : 'prison');
    // dynamiczne pozycje interakcji rozmów
    for (const it of this.interactables) if (it.dyn) it.pos = it.dyn.pos.clone().setY(1.2);
  }
  hud() {
    const st = this.st, ph = this.phase, it = st.items;
    const left = ph.dur < 9000 ? Math.max(0, Math.ceil(ph.dur - st.phaseT)) + ' s' : '';
    const inv = `<span title="Laski cukrowe">🍬 ${it.laski}</span>` + (it.screwdriver ? '<span>🔧</span>' : '') + (it.uniform ? '<span>👕</span>' : '') + (it.keycard ? '<span>💳</span>' : '') + (it.pudding ? `<span>🍮 ${it.pudding}</span>` : '') + (it.carrot ? `<span>🥕 ${it.carrot}</span>` : '') + (it.book ? '<span>📖</span>' : '');
    return {
      objective: `Dzień ${st.day} · wyrok: ${st.days} ${st.days === 1 ? 'dzień' : 'dni'} · ${ph.name} ${left}${st.riotT > 0 ? ' · 🔥 ZADYMA!' : ''}${!this.allowed(this.game.player.pos) ? ' · ⚠ JESTEŚ POZA STREFĄ' : ''}${this.fight ? ` · 👊 Ty ${Math.max(0, Math.round(this.fight.hp))} HP vs ${this.fight.n.name} ${Math.max(0, Math.round(this.fight.n.hp))} HP` : ''}`,
      showNoise: false, susp: st.temptation / 100, suspText: 'Pokusa kradzieży', invExtra: inv,
      hint: this.pickTarget ? `<kbd>T</kbd> Okradnij: ${this.pickTarget.name}` : '<kbd>V</kbd> Cios (bójka)',
      clock: `Więzienie · ${ph.name}`,
    };
  }
  drawMinimap(g) {
    const zones = this.phase.zones;
    for (const [k, rs] of Object.entries(ZONES)) {
      if (k === 'cells' || k === 'hall') continue;
      for (const r of rs) { g.fillStyle = zones.includes(k) || this.st.riotT > 0 ? 'rgba(94,224,168,0.22)' : 'rgba(255,77,94,0.16)'; g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); g.strokeStyle = 'rgba(220,230,255,0.4)'; g.lineWidth = 0.2; g.strokeRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); }
    }
    for (const n of this.inmates) { g.fillStyle = n.mode === 'chase' ? '#ff4d5e' : '#ff9a3a'; g.beginPath(); g.arc(n.pos.x, n.pos.z, 0.5, 0, 7); g.fill(); }
    for (const n of this.guards) { g.fillStyle = '#4da3ff'; g.beginPath(); g.arc(n.pos.x, n.pos.z, 0.55, 0, 7); g.fill(); }
  }
  labels() {
    return this.inmates.map((n) => ({ pos: n.pos.clone().setY(2.5), html: `${n.def.icon} ${n.def.name}`, range: 7 }));
  }
}
function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
