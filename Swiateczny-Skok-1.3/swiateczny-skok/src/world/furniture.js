// Meble i wyposażenie wnętrz. Każda funkcja dokłada statyczną geometrię do Buildera
// oraz rejestruje kolizje, kryjówki, łupy i obiekty interaktywne w kontekście wnętrza.
import * as THREE from 'three';
import { Geo, mesh } from '../gfx/builder.js';
import { createGiftBox, createItemModel, GIFT_COLORS } from '../gfx/models.js';

// ctx: { b, I (wnętrze), rnd }
// Ramka lokalna: x,z – środek, ry – obrót. Obiekt ma przód w +Z.
export class Frame {
  constructor(ctx, x, y, z, ry) { this.ctx = ctx; this.x = x; this.y = y; this.z = z; this.ry = ry; this.c = Math.cos(ry); this.s = Math.sin(ry); }
  w(lx, ly, lz) { return new THREE.Vector3(this.x + lx * this.c + lz * this.s, this.y + ly, this.z - lx * this.s + lz * this.c); }
  col(lx, ly, lz, sx, sy, sz, o = {}) {
    const a = this.w(lx - sx / 2, 0, lz - sz / 2), b = this.w(lx + sx / 2, 0, lz + sz / 2);
    return this.ctx.I.world.add({ minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: this.y + ly - sy / 2, maxY: this.y + ly + sy / 2, minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z), ...o });
  }
  yaw(ly = 0) { return this.ry + ly; }
}
function F(ctx, x, y, z, ry, fn) { const f = new Frame(ctx, x, y, z, ry); ctx.b.frame(x, y, z, ry, () => fn(f, ctx.b)); return f; }

// Dynamiczny obiekt w ramce
function dyn(ctx, f, obj, lx, ly, lz, lry = 0) {
  const p = f.w(lx, ly, lz);
  obj.position.copy(p); obj.rotation.y = f.ry + lry;
  ctx.I.scene.add(obj);
  return obj;
}

// ---------------- SALON ----------------
export function sofa(ctx, x, y, z, ry, color = 0x7a3b5c) {
  return F(ctx, x, y, z, ry, (f, b) => {
    b.box('fabric', color, 0, 0.25, 0, 2.2, 0.3, 0.9, { r: 0.08 });
    b.box('fabric', color, 0, 0.55, -0.35, 2.2, 0.75, 0.25, { r: 0.1 });
    for (const s of [-1, 1]) b.box('fabric', color, s * 1.0, 0.45, 0, 0.25, 0.55, 0.9, { r: 0.1 });
    for (const s of [-1, 1]) b.box('fabric', color, s * 0.5, 0.45, 0.05, 0.95, 0.18, 0.75, { r: 0.08, i: 1.1 });
    b.box('fabric', 0xf2d16b, -0.6, 0.65, -0.12, 0.4, 0.38, 0.14, { r: 0.08, rz: 0.2 });
    b.box('fabric', 0xc8102e, 0.65, 0.65, -0.12, 0.4, 0.38, 0.14, { r: 0.08, rz: -0.2 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('paint', 0x3b2416, sx * 1.0, 0.05, sz * 0.38, 0.04, 0.1);
    f.col(0, 0.45, 0, 2.2, 0.9, 0.9, { tag: 'sofa' });
    // kryjówka: za kanapą
    ctx.I.addHide({ type: 'sofa', name: 'Za kanapą', hidePos: f.w(0, 0, -0.85), hideYaw: f.yaw(0), exitPos: f.w(1.5, 0, -0.85), maxFat: 6, exposeFat: 8, pose: 'hide', checkFrom: f.w(1.6, 0, -0.5), at: f.w(0, 0, -0.5) });
  });
}
export function armchair(ctx, x, y, z, ry, color = 0x3b6b7a) {
  return F(ctx, x, y, z, ry, (f, b) => {
    b.box('fabric', color, 0, 0.28, 0, 0.9, 0.35, 0.85, { r: 0.08 });
    b.box('fabric', color, 0, 0.6, -0.33, 0.9, 0.75, 0.2, { r: 0.08 });
    for (const s of [-1, 1]) b.box('fabric', color, s * 0.42, 0.45, 0, 0.18, 0.5, 0.85, { r: 0.08 });
    f.col(0, 0.45, 0, 0.9, 0.9, 0.85);
  });
}
export function coffeeTable(ctx, x, y, z, ry) {
  return F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0x7a4a2a, 0, 0.4, 0, 1.2, 0.06, 0.6, { r: 0.02 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('plank', 0x5a3520, sx * 0.52, 0.2, sz * 0.24, 0.03, 0.4);
    b.cyl('gloss', 0xffffff, 0.3, 0.46, 0.05, 0.12, 0.05); // talerz
    f.col(0, 0.22, 0, 1.2, 0.44, 0.6, { sight: false });
  });
}
export function tv(ctx, x, y, z, ry) {
  let screen;
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0x3b2a20, 0, 0.25, 0, 1.6, 0.5, 0.45, { r: 0.03 });
    b.box('paint', 0x222226, 0, 0.53, 0, 0.3, 0.06, 0.2);
    b.box('gloss', 0x111114, 0, 0.95, 0, 1.3, 0.75, 0.06, { r: 0.02 });
    f.col(0, 0.25, 0, 1.6, 0.5, 0.45, { sight: false });
  });
  screen = mesh(Geo.box(0), 0x223355, { emit: true });
  screen.material = screen.material.clone();
  screen.scale.set(1.2, 0.66, 0.01);
  dyn(ctx, f, screen, 0, 0.95, 0.035);
  const light = ctx.I.addLight(f.w(0, 1.0, 0.6), 0x8ab4ff, 3, 4, 'tv', 0.35);
  const state = { on: ctx.rnd() < 0.35 };
  const apply = () => {
    light.setOn(state.on);
    screen.material.color.setRGB(state.on ? 0.4 : 0.02, state.on ? 0.6 : 0.02, state.on ? 1.2 : 0.03);
  };
  apply();
  ctx.I.tvs.push({ pos: f.w(0, 1, 0), state, screen, light });
  ctx.I.addInteract({ pos: f.w(0, 0.9, 0.5), radius: 1.3, label: () => state.on ? 'Wyłącz telewizor' : 'Włącz telewizor', action: () => { state.on = !state.on; apply(); ctx.I.game.audio.play('switch', f.w(0, 1, 0)); ctx.I.game.player.makeNoise(state.on ? 35 : 5); } });
  // telewizor szumi – maskuje kroki
  return f;
}
export function bookshelf(ctx, x, y, z, ry, w = 1.2) {
  return F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0x6b4528, 0, 1.0, 0, w, 2.0, 0.35);
    for (let i = 0; i < 4; i++) {
      b.box('plank', 0x5a3520, 0, 0.3 + i * 0.45, 0.02, w - 0.06, 0.03, 0.32);
      let xx = -w / 2 + 0.08;
      while (xx < w / 2 - 0.12) { const bw = 0.04 + ctx.rnd() * 0.05, bh = 0.25 + ctx.rnd() * 0.12; b.box('paint', GIFT_COLORS[Math.floor(ctx.rnd() * 8)], xx + bw / 2, 0.32 + i * 0.45 + bh / 2, 0.04, bw, bh, 0.22); xx += bw + 0.005; }
    }
    f.col(0, 1.0, 0, w, 2.0, 0.35);
  });
}
export function fireplace(ctx, x, y, z, ry) {
  // ry: przód kominka skierowany do pokoju
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('brick', 0xb85a45, 0, 0.75, -0.1, 2.0, 1.5, 0.6, { uv: 2 });
    b.box('paint', 0x15101a, 0, 0.45, 0.12, 1.0, 0.8, 0.3);
    b.box('concrete', 0xe8e0d0, 0, 1.55, 0.05, 2.3, 0.12, 0.8);
    b.box('brick', 0xa04a38, 0, 2.2, -0.2, 1.3, 1.3, 0.4, { uv: 2 });
    b.box('concrete', 0x555560, 0, 0.03, 0.55, 1.6, 0.06, 0.6);
    // girlanda i skarpety
    for (let i = 0; i < 9; i++) b.sphere('paint', 0x1d5a3c, -1.0 + i * 0.25, 1.52, 0.44, 0.2, 0.14, 0.16);
    for (let i = 0; i < 5; i++) b.sphere('emit', [0xff3b4e, 0xffd23b, 0x3bff8a][i % 3], -0.9 + i * 0.45, 1.5, 0.52, 0.06, 0.06, 0.06, { i: 3 });
    f.col(0, 0.75, -0.1, 2.0, 1.5, 0.6, { tag: 'fireplace' });
    f.col(0, 2.2, -0.2, 1.3, 1.3, 0.4);
  });
  const fire = ctx.I.createFire(f.w(0, 0.08, 0.15));
  ctx.I.fireplace = { pos: f.w(0, 0, 0.9), inner: f.w(0, 0.1, 0.12), top: f.w(0, 2.6, 0.0), ry, fire, frame: f };
  // skarpety z łupem
  for (let i = 0; i < 2; i++) {
    const sock = new THREE.Group();
    const c = i ? 0xc8102e : 0x1d5a3c;
    sock.add(mesh(Geo.capsule(0.09, 0.22), c)); sock.children[0].position.y = -0.12;
    const toe = mesh(Geo.capsule(0.085, 0.1), c); toe.rotation.x = Math.PI / 2; toe.position.set(0, -0.28, 0.07); sock.add(toe);
    const cuff = mesh(Geo.cyl(12), 0xffffff); cuff.scale.set(0.22, 0.08, 0.22); sock.add(cuff);
    dyn(ctx, f, sock, i ? 0.55 : -0.55, 1.4, 0.5);
    ctx.I.addLoot({ pos: f.w(i ? 0.55 : -0.55, 1.2, 0.6), item: 'socks', obj: sock, label: 'Skarpeta z prezentem', hold: 0.7 });
  }
  return f;
}
export function xmasTree(ctx, x, y, z, s = 1, gifts = 4, openA = -Math.PI / 4) {
  const f = F(ctx, x, y, z, 0, (f, b) => {
    b.cyl('paint', 0xb5122a, 0, 0.15, 0, 0.3 * s, 0.3);
    b.cyl('paint', 0x5b3a26, 0, 0.4, 0, 0.07, 0.4);
    for (let j = 0; j < 4; j++) {
      const w = (1.0 - j * 0.2) * s, h = 0.8 * s, yy = 0.4 + j * 0.42 * s + h / 2;
      b.cone('paint', j % 2 ? 0x1f6a4a : 0x1a5a3e, 0, yy, 0, w, h, { seg: 14 });
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + j * 0.5; b.sphere('gloss', GIFT_COLORS[(k + j) % 8], Math.cos(a) * w * 0.75, yy - h * 0.25, Math.sin(a) * w * 0.75, 0.09); }
    }
    b.sphere('emit', 0xffd27a, 0, 0.4 + 4 * 0.42 * s + 0.35, 0, 0.18, 0.18, 0.08, { i: 4 });
    f.col(0, 1.0, 0, 0.7 * s, 2.0, 0.7 * s, { sight: false, tag: 'tree' });
  });
  // migoczące lampki
  const lights = [];
  for (let j = 0; j < 4; j++) for (let k = 0; k < 8; k++) {
    const w = (1.0 - j * 0.2) * s, a = k * 0.785 + j;
    const m = mesh(Geo.sphere(6), [0xff3b4e, 0xffd23b, 0x3bff8a, 0x3bb5ff][(k + j) % 4], { emit: true });
    m.material = m.material.clone();
    m.scale.setScalar(0.06);
    m.position.set(x + Math.cos(a) * w * 0.9, y + 0.5 + j * 0.42 * s, z + Math.sin(a) * w * 0.9);
    ctx.I.scene.add(m); lights.push(m);
  }
  const L = ctx.I.addLight(new THREE.Vector3(x, y + 1.2, z + 0.4), 0xffb070, 2.5, 4, 'tree', 0.25);
  ctx.I.treeLights = lights;
  ctx.I.tree = { pos: new THREE.Vector3(x, y, z), light: L };
  // prezenty pod choinką
  for (let i = 0; i < gifts; i++) {
    const a = openA + (gifts > 1 ? (i / (gifts - 1) - 0.5) * 2.6 : 0), r = 0.62 * s + (i % 2) * 0.32 + ctx.rnd() * 0.08;
    const w = 0.28 + ctx.rnd() * 0.22, h = 0.2 + ctx.rnd() * 0.25;
    const g = createGiftBox(w, h, w * (0.8 + ctx.rnd() * 0.4), GIFT_COLORS[Math.floor(ctx.rnd() * 8)], [0xffd166, 0xffffff, 0xc8102e][i % 3]);
    g.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r); g.rotation.y = ctx.rnd() * 3;
    ctx.I.world.add({ minX: g.position.x - w / 2, maxX: g.position.x + w / 2, minY: y, maxY: y + h, minZ: g.position.z - w / 2, maxZ: g.position.z + w / 2, sight: false, cam: false, navIgnore: true, giftBox: true, solid: false });
    ctx.I.scene.add(g);
    ctx.I.addLoot({ pos: g.position.clone().setY(y + 0.2), item: ctx.I.rollLoot(), obj: g, label: 'Prezent pod choinką', hold: 1.0 + h, gift: true });
  }
  ctx.I.addHide({ type: 'tree', name: 'Za choinką', hidePos: new THREE.Vector3(x, y, z - 0.95 * s), hideYaw: 0, exitPos: new THREE.Vector3(x + 1.2, y, z - 0.9), maxFat: 7, exposeFat: 9, pose: 'hide', checkFrom: new THREE.Vector3(x + 1.3, y, z - 0.3), at: new THREE.Vector3(x, y, z - 0.6) });
  return f;
}
export function rug(ctx, x, y, z, w, d, color) {
  ctx.b.box('carpet', color, x, y + 0.012, z, w, 0.02, d, { uv: 0 });
  // UV dywanu na cały prostokąt
  ctx.I.carpets.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y });
}
export function floorLamp(ctx, x, y, z, on = false) {
  const g = new THREE.Group();
  const pole = mesh(Geo.cyl(10), 0x2a2a30, { metal: 0.6 }); pole.scale.set(0.05, 1.5, 0.05); pole.position.y = 0.75; g.add(pole);
  const base = mesh(Geo.cyl(16), 0x2a2a30, { metal: 0.6 }); base.scale.set(0.35, 0.05, 0.35); base.position.y = 0.03; g.add(base);
  const shade = mesh(Geo.cyl(16, 0.3, 0.5), 0xf3e2c0, { emissive: 0x000000 }); shade.material = shade.material.clone(); shade.scale.set(0.55, 0.35, 0.55); shade.position.y = 1.55; g.add(shade);
  g.position.set(x, y, z);
  ctx.I.scene.add(g);
  const L = ctx.I.addLight(new THREE.Vector3(x, y + 1.4, z), 0xffc070, 5, 6, 'lamp', 0.75);
  const st = { on };
  const apply = () => { L.setOn(st.on); shade.material.emissive.setHex(st.on ? 0xffb050 : 0); shade.material.emissiveIntensity = st.on ? 1.2 : 0; };
  apply();
  ctx.I.addInteract({ pos: new THREE.Vector3(x, y + 1, z), radius: 1.2, label: () => st.on ? 'Zgaś lampę' : 'Zapal lampę', action: () => { st.on = !st.on; apply(); ctx.I.game.audio.play('switch', g.position); ctx.I.game.player.makeNoise(4); } });
  ctx.I.addKnock({ obj: g, pos: new THREE.Vector3(x, y, z), r: 0.3, onFall: () => { st.on = false; apply(); } });
  return g;
}
export function ceilingLamp(ctx, x, y, z, h, on, room) {
  const g = new THREE.Group();
  const cord = mesh(Geo.cyl(6), 0x222222); cord.scale.set(0.02, 0.4, 0.02); cord.position.y = -0.2; g.add(cord);
  const bulb = mesh(Geo.hemi(16), 0xf7ead0); bulb.material = bulb.material.clone(); bulb.rotation.x = Math.PI; bulb.scale.set(0.55, 0.35, 0.55); bulb.position.y = -0.4; g.add(bulb);
  g.position.set(x, y + h, z);
  ctx.I.scene.add(g);
  const L = ctx.I.addLight(new THREE.Vector3(x, y + h - 0.6, z), 0xffd8a0, 7, 8, 'lamp', 0.85);
  const st = { on };
  const apply = () => { L.setOn(st.on); bulb.material.emissive = new THREE.Color(st.on ? 0xffd090 : 0); bulb.material.emissiveIntensity = st.on ? 1.5 : 0; };
  apply();
  room.switches.push({ st, apply, L });
  return { st, apply };
}
export function lightSwitch(ctx, room, pos) {
  ctx.I.addInteract({
    pos, radius: 1.0, label: () => (room.switches.some((s) => s.st.on) ? 'Zgaś światło' : 'Zapal światło') + ` (${room.label})`,
    action: () => { const on = !room.switches.some((s) => s.st.on); room.switches.forEach((s) => { s.st.on = on; s.apply(); }); ctx.I.game.audio.play('switch', pos); ctx.I.game.player.makeNoise(4); },
    enabled: () => room.switches.length > 0,
  });
}
export function plant(ctx, x, y, z) {
  const g = new THREE.Group();
  const pot = mesh(Geo.cyl(14, 0.5, 0.38), 0xc0583a); pot.scale.set(0.35, 0.35, 0.35); pot.position.y = 0.17; g.add(pot);
  for (let i = 0; i < 5; i++) { const l = mesh(Geo.sphere(10), 0x2f7a4a); l.scale.set(0.18, 0.4, 0.1); l.position.set(Math.cos(i * 1.25) * 0.1, 0.55, Math.sin(i * 1.25) * 0.1); l.rotation.set(Math.sin(i) * 0.5, i, Math.cos(i * 2) * 0.5); g.add(l); }
  g.position.set(x, y, z); ctx.I.scene.add(g);
  ctx.I.addKnock({ obj: g, pos: new THREE.Vector3(x, y, z), r: 0.25 });
}
export function vaseTable(ctx, x, y, z, ry) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0x7a4a2a, 0, 0.8, 0, 0.9, 0.05, 0.4, { r: 0.02 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl('plank', 0x5a3520, sx * 0.4, 0.4, sz * 0.16, 0.025, 0.8);
    f.col(0, 0.4, 0, 0.9, 0.82, 0.4, { sight: false });
  });
  const v = new THREE.Group();
  const vb = mesh(Geo.lathe('vase', [[0, 0], [0.08, 0.02], [0.12, 0.12], [0.07, 0.28], [0.09, 0.34], [0, 0.34]], 16), 0x2e86ab, { rough: 0.2 });
  v.add(vb);
  for (let i = 0; i < 3; i++) { const fl = mesh(Geo.sphere(8), [0xff6b7d, 0xffd166, 0xffffff][i]); fl.scale.setScalar(0.08); fl.position.set(Math.cos(i * 2) * 0.05, 0.45, Math.sin(i * 2) * 0.05); v.add(fl); }
  dyn(ctx, f, v, 0, 0.83, 0);
  ctx.I.addKnock({ obj: v, pos: f.w(0, 0, 0), r: 0.55, fallH: 0.83, loud: 75 });
  return f;
}
export function cookies(ctx, x, y, z) {
  const g = new THREE.Group();
  const plate = mesh(Geo.cyl(16), 0xffffff); plate.scale.set(0.3, 0.02, 0.3); g.add(plate);
  for (let i = 0; i < 4; i++) { const c = mesh(Geo.cyl(10), 0xc58a4a); c.scale.set(0.08, 0.02, 0.08); c.position.set(Math.cos(i * 1.6) * 0.07, 0.025, Math.sin(i * 1.6) * 0.07); g.add(c); }
  const milk = mesh(Geo.cyl(12), 0xf8f8ff); milk.scale.set(0.07, 0.14, 0.07); milk.position.set(0.18, 0.07, 0); g.add(milk);
  g.position.set(x, y, z); ctx.I.scene.add(g);
  const it = ctx.I.addInteract({
    pos: new THREE.Vector3(x, y, z), radius: 1.2, label: 'Zjedz ciasteczka i wypij mleko', action: () => {
      ctx.I.removeInteract(it); ctx.I.scene.remove(g);
      ctx.I.game.eatSnack(0.8, 30, 'Ciasteczka dla Mikołaja! Mniam.');
    },
  });
}

// ---------------- KUCHNIA ----------------
export function kitchenRow(ctx, x, y, z, ry, len = 3) {
  const cabs = [];
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('paint', 0xf3f1ea, 0, 0.45, 0, len, 0.9, 0.6);
    b.box('gloss', 0x3a3a44, 0, 0.92, 0.02, len + 0.04, 0.05, 0.64);
    for (let i = 0; i < Math.floor(len / 0.6); i++) b.box('paint', 0xe5e2d8, -len / 2 + 0.3 + i * 0.6, 0.47, 0.305, 0.56, 0.8, 0.02);
    b.box('paint', 0xf3f1ea, 0, 1.85, -0.12, len, 0.7, 0.35);
    b.box('metal', 0xcccccc, len / 2 - 0.5, 0.96, 0.0, 0.5, 0.04, 0.4); // zlew
    b.box('paint', 0x222222, -len / 2 + 0.5, 0.96, 0.05, 0.6, 0.02, 0.5); // płyta
    for (let k = 0; k < 4; k++) b.cyl('paint', 0x444444, -len / 2 + 0.35 + (k % 2) * 0.3, 0.975, -0.08 + Math.floor(k / 2) * 0.26, 0.08, 0.01);
    f.col(0, 0.47, 0, len, 0.95, 0.6, { sight: false });
    f.col(0, 1.85, -0.12, len, 0.7, 0.35);
  });
  // szafki do przeszukania
  for (let i = 0; i < 2; i++) {
    const lx = -len / 2 + 0.6 + i * 1.2;
    ctx.I.addContainer({ frame: f, lx, ly: 0.47, lz: 0.33, w: 0.56, h: 0.78, name: 'Szafka', loot: ctx.rnd() < 0.35 ? ctx.I.rollLoot(0.2) : null, noise: 10, kind: 'door' });
  }
  return f;
}
export function fridge(ctx, x, y, z, ry) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('gloss', 0xe8eef2, 0, 0.95, -0.02, 0.8, 1.9, 0.66, { r: 0.05 });
    f.col(0, 0.95, 0, 0.8, 1.9, 0.7);
  });
  const doorPivot = new THREE.Group();
  const door = mesh(Geo.rbox(0.8, 1.85, 0.08, 0.04), 0xf4f7f9, { rough: 0.3 }); door.position.set(0.4, 0, 0); doorPivot.add(door);
  const handle = mesh(Geo.cyl(8), 0xaaaaaa, { metal: 0.8 }); handle.scale.set(0.03, 0.6, 0.03); handle.position.set(0.72, 0.2, 0.06); doorPivot.add(handle);
  const p = f.w(-0.4, 0.95, 0.33); doorPivot.position.copy(p); doorPivot.rotation.y = f.ry; ctx.I.scene.add(doorPivot);
  const glow = ctx.I.addLight(f.w(0, 1.2, 0.8), 0xdff0ff, 4, 3, 'fridge', 0.6);
  const st = { open: false, eaten: false };
  ctx.I.addInteract({
    pos: f.w(0, 1, 0.6), radius: 1.2,
    label: () => !st.open ? 'Otwórz lodówkę' : st.eaten ? 'Zamknij lodówkę' : 'Zjedz resztki pieczeni (+brzuch)',
    action: () => {
      if (!st.open) { st.open = true; ctx.I.game.audio.play('door', p, 0.4); ctx.I.game.player.makeNoise(8); }
      else if (!st.eaten) { st.eaten = true; ctx.I.game.eatSnack(1.4, 40, 'Pieczeń z lodówki! Brzuch rośnie…'); }
      else { st.open = false; ctx.I.game.audio.play('door_close', p, 0.5); ctx.I.game.player.makeNoise(14); }
    },
  });
  ctx.I.animated.push((dt) => { doorPivot.rotation.y += ((f.ry + (st.open ? -1.8 : 0)) - doorPivot.rotation.y) * Math.min(1, dt * 6); glow.setOn(st.open); });
  return f;
}
export function diningTable(ctx, x, y, z, ry, w = 1.6, d = 0.9, chairs = 4) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0x8a5a36, 0, 0.76, 0, w, 0.06, d, { r: 0.02 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('plank', 0x6b4528, sx * (w / 2 - 0.08), 0.37, sz * (d / 2 - 0.08), 0.07, 0.74, 0.07);
    b.box('fabric', 0xc8102e, 0, 0.795, 0, w * 0.3, 0.01, d + 0.1);
    b.cyl('emit', 0xffd27a, 0, 0.9, 0, 0.04, 0.2, 0.04, { i: 2 });
    f.col(0, 0.79, 0, w, 0.06, d, { sight: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.col(sx * (w / 2 - 0.08), 0.37, sz * (d / 2 - 0.08), 0.1, 0.74, 0.1, { sight: false });
  });
  const pos = [];
  for (let i = 0; i < chairs; i++) {
    const side = i % 2 ? 1 : -1, t = Math.floor(i / 2);
    const lx = chairs > 2 ? (t ? 0.4 : -0.4) * (w / 1.6) : 0;
    pos.push([lx, side * (d / 2 + 0.25), side > 0 ? Math.PI : 0]);
  }
  for (const [lx, lz, r] of pos) chair(ctx, f, lx, lz, r);
  ctx.I.addHide({ type: 'table', name: 'Pod stołem', hidePos: f.w(0, 0, 0), hideYaw: f.yaw(0), exitPos: f.w(0, 0, d / 2 + 0.9), maxFat: 4, exposeFat: 6, pose: 'hide', checkFrom: f.w(0, 0, d / 2 + 1.0), at: f.w(0, 0, 0) });
  return f;
}
function chair(ctx, f, lx, lz, lry) {
  const g = new THREE.Group();
  const seat = mesh(Geo.rbox(0.42, 0.05, 0.42, 0.02), 0x8a5a36); seat.position.y = 0.45; g.add(seat);
  const back = mesh(Geo.rbox(0.42, 0.45, 0.04, 0.02), 0x8a5a36); back.position.set(0, 0.7, -0.2); g.add(back);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = mesh(Geo.box(0), 0x6b4528); l.scale.set(0.04, 0.45, 0.04); l.position.set(sx * 0.18, 0.22, sz * 0.18); g.add(l); }
  const p = f.w(lx, 0, lz); g.position.copy(p); g.rotation.y = f.ry + lry;
  ctx.I.scene.add(g);
  ctx.I.addKnock({ obj: g, pos: p.clone(), r: 0.28, loud: 45, axis: 'x' });
}

// ---------------- SYPIALNIE ----------------
export function bed(ctx, x, y, z, ry, o = {}) {
  const W = o.double ? 1.7 : 1.0, L = o.kid ? 1.7 : 2.1;
  const col = o.color ?? 0x6a7bd0;
  const f = F(ctx, x, y, z, ry, (f, b) => {
    // wezgłowie przy ścianie (lokalne -Z)
    b.box('plank', 0x7a4a2a, 0, 0.5, -L / 2, W + 0.1, 1.0, 0.08, { r: 0.02 });
    b.box('plank', 0x7a4a2a, 0, 0.3, L / 2, W + 0.1, 0.6, 0.06, { r: 0.02 });
    for (const s of [-1, 1]) b.box('plank', 0x6b4528, s * W / 2, 0.3, 0, 0.06, 0.18, L);
    b.box('fabric', 0xffffff, 0, 0.48, 0, W - 0.04, 0.2, L - 0.1, { r: 0.06 });
    b.box('fabric', col, 0, 0.56, 0.2, W + 0.04, 0.1, L * 0.7, { r: 0.05 });
    for (let i = 0; i < (o.double ? 2 : 1); i++) b.box('fabric', 0xfaf7f0, (o.double ? (i ? 0.4 : -0.4) : 0), 0.62, -L / 2 + 0.3, 0.5, 0.14, 0.32, { r: 0.07 });
    f.col(0, 0.35, 0, W + 0.1, 0.7, L, { tag: 'bed', sight: false });
    f.col(0, 0.5, -L / 2, W + 0.1, 1.0, 0.1, { sight: false });
  });
  const bedInfo = { sleepPos: f.w(0, 0.62, -L / 2 + 0.55), sleepYaw: f.ry, standPos: f.w(W / 2 + 0.6, 0, 0), f, L, W };
  ctx.I.addHide({ type: 'bed', name: 'Pod łóżkiem', hidePos: f.w(0, 0.0, 0.1), hideYaw: f.yaw(Math.PI), exitPos: f.w(W / 2 + 0.75, 0, 0.1), maxFat: o.double ? 3 : 2, exposeFat: o.double ? 6 : 5, pose: 'lie', checkFrom: f.w(W / 2 + 0.8, 0, 0.3), at: f.w(0, 0, 0.1), occupied: o.kid });
  return bedInfo;
}
export function wardrobe(ctx, x, y, z, ry, o = {}) {
  const w = o.w ?? 1.2;
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', o.color ?? 0x8a5a36, 0, 1.05, 0, w, 2.1, 0.6, { r: 0.02 });
    b.box('plank', 0x6b4528, 0, 2.12, 0, w + 0.06, 0.06, 0.64);
    f.col(0, 1.05, 0, w, 2.1, 0.6, { tag: 'wardrobe' });
  });
  // drzwi szafy (dynamiczne, uchylają się przy chowaniu / sprawdzaniu)
  const doors = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group();
    const d = mesh(Geo.box(0), o.color ?? 0x9b6b3d); d.scale.set(w / 2 - 0.02, 1.95, 0.03); d.position.set(-s * (w / 4 - 0.01), 0, 0); piv.add(d);
    const kn = mesh(Geo.sphere(8), 0xffc23d, { metal: 0.8 }); kn.scale.setScalar(0.05); kn.position.set(-s * (w / 2 - 0.1), 0, 0.03); piv.add(kn);
    piv.position.copy(f.w(s * w / 2, 1.05, 0.31)); piv.rotation.y = f.ry;
    piv.base = f.ry; piv.side = s; piv.open = 0; piv.target = 0;
    ctx.I.scene.add(piv); doors.push(piv);
  }
  ctx.I.animated.push((dt) => doors.forEach((d) => { d.open += (d.target - d.open) * Math.min(1, dt * 7); d.rotation.y = d.base + d.side * d.open * 1.6; }));
  const spot = ctx.I.addHide({
    type: 'wardrobe', name: 'W szafie', hidePos: f.w(0, 0, -0.02), hideYaw: f.yaw(0), exitPos: f.w(0, 0, 1.0), maxFat: 8, exposeFat: 10, pose: 'idle', checkFrom: f.w(0, 0, 1.05), at: f.w(0, 0, 0.2),
    onEnter: () => doors.forEach((d) => (d.target = 0)), onExit: () => { doors.forEach((d) => (d.target = 0.8)); setTimeout(() => doors.forEach((d) => (d.target = 0)), 900); },
    peek: (v) => doors.forEach((d) => (d.target = v)),
  });
  spot.doors = doors;
  // przeszukanie szafy (łup na półce)
  if (o.loot) ctx.I.addContainer({ frame: f, lx: 0, ly: 1.6, lz: 0.32, w: w * 0.9, h: 0.1, name: 'Szafa', loot: o.loot, noise: 12, kind: 'shelf', openDoors: doors });
  return f;
}
export function nightstand(ctx, x, y, z, ry, lampOn = false, loot = null) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0x8a5a36, 0, 0.28, 0, 0.45, 0.56, 0.4, { r: 0.02 });
    b.box('plank', 0x6b4528, 0, 0.35, 0.205, 0.38, 0.18, 0.02);
    f.col(0, 0.28, 0, 0.45, 0.56, 0.4, { sight: false });
  });
  // lampka nocna
  const g = new THREE.Group();
  const base = mesh(Geo.cyl(12, 0.4, 0.5), 0xe0d0b0); base.scale.set(0.12, 0.2, 0.12); base.position.y = 0.1; g.add(base);
  const shade = mesh(Geo.cyl(14, 0.35, 0.5), 0xfff0d0); shade.material = shade.material.clone(); shade.scale.set(0.26, 0.18, 0.26); shade.position.y = 0.28; g.add(shade);
  g.position.copy(f.w(-0.1, 0.56, -0.05)); ctx.I.scene.add(g);
  const L = ctx.I.addLight(f.w(-0.1, 0.9, 0.1), 0xffc080, 2.2, 3.5, 'lamp', 0.5);
  const st = { on: lampOn };
  const apply = () => { L.setOn(st.on); shade.material.emissive = new THREE.Color(st.on ? 0xffb050 : 0); shade.material.emissiveIntensity = st.on ? 1.3 : 0; };
  apply();
  ctx.I.addInteract({ pos: f.w(0, 0.6, 0.3), radius: 1.0, label: () => st.on ? 'Zgaś lampkę nocną' : 'Zapal lampkę nocną', action: () => { st.on = !st.on; apply(); ctx.I.game.audio.play('switch', g.position); ctx.I.game.player.makeNoise(4); } });
  if (loot) {
    const m = createItemModel(loot);
    m.position.copy(f.w(0.12, 0.56, 0.02)); m.rotation.y = f.ry + 0.4;
    ctx.I.scene.add(m);
    ctx.I.addLoot({ pos: f.w(0.12, 0.6, 0.15), item: loot, obj: m, label: null, hold: 0.8 });
  }
  return { f, st, apply, L };
}
export function desk(ctx, x, y, z, ry, loot = null) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0xd9c4a0, 0, 0.74, 0, 1.3, 0.05, 0.65, { r: 0.02 });
    b.box('plank', 0xc9b490, 0.42, 0.36, 0, 0.42, 0.72, 0.62);
    for (const sz of [-1, 1]) b.box('plank', 0xc9b490, -0.6, 0.36, sz * 0.27, 0.05, 0.72, 0.05);
    f.col(0, 0.4, 0, 1.3, 0.8, 0.65, { sight: false });
  });
  // krzesło
  const g = new THREE.Group();
  const seat = mesh(Geo.rbox(0.45, 0.08, 0.45, 0.03), 0x3b4b8a); seat.position.y = 0.48; g.add(seat);
  const back = mesh(Geo.rbox(0.42, 0.42, 0.06, 0.03), 0x3b4b8a); back.position.set(0, 0.78, -0.22); g.add(back);
  const pole = mesh(Geo.cyl(8), 0x333333); pole.scale.set(0.04, 0.45, 0.04); pole.position.y = 0.23; g.add(pole);
  g.position.copy(f.w(-0.1, 0, 0.6)); g.rotation.y = f.ry + Math.PI;
  ctx.I.scene.add(g);
  ctx.I.addKnock({ obj: g, pos: g.position.clone(), r: 0.3, loud: 45 });
  if (loot) {
    const m = createItemModel(loot);
    m.position.copy(f.w(-0.15, 0.77, 0)); m.rotation.y = f.ry + (ctx.rnd() - 0.5);
    ctx.I.scene.add(m);
    ctx.I.addLoot({ pos: f.w(-0.15, 0.8, 0.2), item: loot, obj: m, label: null, hold: 0.9 });
  }
  return f;
}
export function toyChest(ctx, x, y, z, ry, loot) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('paint', 0x3bb5ff, 0, 0.25, 0, 0.9, 0.5, 0.5, { r: 0.05 });
    b.box('paint', 0xffd23b, 0, 0.25, 0.255, 0.3, 0.3, 0.01);
    f.col(0, 0.25, 0, 0.9, 0.5, 0.5, { sight: false });
  });
  ctx.I.addContainer({ frame: f, lx: 0, ly: 0.52, lz: 0, w: 0.86, h: 0.06, name: 'Skrzynia z zabawkami', loot, noise: 14, kind: 'lid' });
  return f;
}
export function dresser(ctx, x, y, z, ry, loot) {
  const f = F(ctx, x, y, z, ry, (f, b) => {
    b.box('plank', 0xf0e6d6, 0, 0.45, 0, 1.2, 0.9, 0.5, { r: 0.03 });
    for (let i = 0; i < 3; i++) { b.box('plank', 0xe4d8c4, 0, 0.17 + i * 0.27, 0.255, 1.1, 0.24, 0.02); b.sphere('metal', 0xffc23d, 0, 0.17 + i * 0.27, 0.27, 0.05); }
    b.box('glass', 0xc8dcff, 0, 1.35, -0.2, 0.8, 0.8, 0.03);
    b.box('plank', 0xf0e6d6, 0, 1.35, -0.22, 0.9, 0.9, 0.02);
    f.col(0, 0.45, 0, 1.2, 0.9, 0.5, { sight: false });
  });
  ctx.I.addContainer({ frame: f, lx: 0, ly: 0.71, lz: 0.26, w: 1.1, h: 0.24, name: 'Komoda', loot, noise: 10, kind: 'drawer' });
  return f;
}
export function toys(ctx, room, n) {
  for (let i = 0; i < n; i++) {
    const x = room.x0 + 0.5 + ctx.rnd() * (room.x1 - room.x0 - 1), z = room.z0 + 0.5 + ctx.rnd() * (room.z1 - room.z0 - 1);
    if (ctx.I.blockedAt(x, z, room.y)) continue;
    const kind = Math.floor(ctx.rnd() * 4);
    const g = new THREE.Group();
    if (kind === 0) { const d = mesh(Geo.sphere(10), 0xffd23b); d.scale.set(0.22, 0.16, 0.22); d.position.y = 0.08; g.add(d); const b = mesh(Geo.cone(8), 0xff7b1c); b.scale.set(0.06, 0.08, 0.06); b.rotation.z = -Math.PI / 2; b.position.set(0.13, 0.1, 0); g.add(b); }
    else if (kind === 1) { const c = createItemModel('toycar', GIFT_COLORS[i % 8]); g.add(c); }
    else if (kind === 2) { for (let k = 0; k < 3; k++) { const bl = mesh(Geo.rbox(0.12, 0.12, 0.12, 0.02), GIFT_COLORS[(k + i) % 8]); bl.position.set(k * 0.09 - 0.09, 0.06 + (k === 1 ? 0.12 : 0), 0); g.add(bl); } }
    else { const ball = mesh(Geo.sphere(12), 0xd7263d); ball.scale.setScalar(0.2); ball.position.y = 0.1; g.add(ball); }
    g.position.set(x, room.y, z); g.rotation.y = ctx.rnd() * 6;
    ctx.I.scene.add(g);
    ctx.I.toys.push({ obj: g, x, z, y: room.y, cool: 0 });
  }
}
export function poster(ctx, x, y, z, ry, color) {
  ctx.b.frame(x, y, z, ry, () => {
    ctx.b.box('paint', 0xffffff, 0, 0, 0, 0.6, 0.8, 0.02);
    ctx.b.box('paint', color, 0, 0.05, 0.012, 0.5, 0.5, 0.01);
    ctx.b.sphere('paint', 0xffd23b, 0.1, 0.12, 0.02, 0.15, 0.15, 0.02);
  });
}
export function picture(ctx, x, y, z, ry) {
  ctx.b.frame(x, y, z, ry, () => {
    ctx.b.box('plank', 0x6b4528, 0, 0, 0, 0.7, 0.5, 0.04);
    ctx.b.box('paint', [0x4a7ab0, 0x7ab04a, 0xb07a4a][Math.floor(ctx.rnd() * 3)], 0, 0, 0.022, 0.6, 0.4, 0.01);
    ctx.b.sphere('paint', 0xfff0c0, 0.15, 0.08, 0.03, 0.1, 0.1, 0.01);
  });
}

// ---------------- ŁAZIENKA ----------------
export function bathroom(ctx, room) {
  const { x0, x1, z0, z1, y } = room;
  F(ctx, x0 + 0.45, y, (z0 + z1) / 2, Math.PI / 2, (f, b) => {
    b.box('gloss', 0xf4f6f8, 0, 0.3, 0, 1.6, 0.6, 0.8, { r: 0.12 });
    b.box('gloss', 0x9ad0ec, 0, 0.5, 0, 1.4, 0.05, 0.6);
    f.col(0, 0.3, 0, 1.6, 0.6, 0.8, { sight: false });
  });
  // zasłona prysznicowa – kryjówka
  ctx.I.addHide({ type: 'curtain', name: 'Za zasłoną prysznicową', hidePos: new THREE.Vector3(x0 + 0.45, y + 0.6, (z0 + z1) / 2), hideYaw: Math.PI / 2, exitPos: new THREE.Vector3(x0 + 1.4, y, (z0 + z1) / 2), maxFat: 5, exposeFat: 7, pose: 'idle', checkFrom: new THREE.Vector3(x0 + 1.5, y, (z0 + z1) / 2), at: new THREE.Vector3(x0 + 0.5, y, (z0 + z1) / 2) });
  const cur = mesh(Geo.box(0), 0xb8e0f0, { transparent: true, opacity: 0.85 });
  cur.scale.set(0.02, 1.8, 1.6); cur.position.set(x0 + 0.88, y + 1.2, (z0 + z1) / 2); ctx.I.scene.add(cur);
  F(ctx, x1 - 0.35, y, z0 + 0.5, -Math.PI / 2, (f, b) => {
    b.cyl('gloss', 0xf4f6f8, 0, 0.22, 0.05, 0.2, 0.44, 0.25);
    b.box('gloss', 0xf4f6f8, 0, 0.6, -0.15, 0.4, 0.4, 0.18, { r: 0.04 });
    f.col(0, 0.3, 0, 0.45, 0.6, 0.6, { sight: false });
  });
  F(ctx, (x0 + x1) / 2 - 0.1, y, z0 + 0.3, 0, (f, b) => {
    b.box('gloss', 0xf4f6f8, 0, 0.8, 0, 0.6, 0.15, 0.45, { r: 0.05 });
    b.cyl('gloss', 0xf4f6f8, 0, 0.4, 0, 0.08, 0.8);
    b.box('glass', 0xc8dcff, 0, 1.55, -0.2, 0.6, 0.7, 0.02);
    f.col(0, 0.5, 0, 0.6, 1.0, 0.45, { sight: false });
  });
}
