// Policja: poziom poszukiwania 1–5, radiowozy jeżdżące po drogach z syrenami i kogutami,
// policjanci pieszo (pathfinding po mieście), helikopter z reflektorem przy 3+ gwiazdkach.
import * as THREE from 'three';
import { createPoliceCar, createHelicopter } from '../gfx/models.js';
import { createHumanoid, SKINS } from '../gfx/characters.js';
import { createEmote } from '../gfx/effects.js';
import { clamp, damp, dampAngle, angDiff, rand, pick, chance } from '../core/util.js';

const ROADS = [-72, -36, 0, 36, 72];
const nearestR = (v) => ROADS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

function roadPoint(x, z) {
  // najbliższy punkt na sieci dróg
  const cx = clamp(z, -72, 72), cz = clamp(x, -72, 72);
  const rx = nearestR(x), rz = nearestR(z);
  const a = { x: rx, z: cx, axis: 'x' }, b = { x: cz, z: rz, axis: 'z' };
  return Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b;
}
function roadRoute(sx, sz, tx, tz) {
  const s = roadPoint(sx, sz), t = roadPoint(tx, tz);
  const si = s.axis === 'x' ? { x: s.x, z: nearestR(s.z) } : { x: nearestR(s.x), z: s.z };
  const ti = t.axis === 'x' ? { x: t.x, z: nearestR(t.z) } : { x: nearestR(t.x), z: t.z };
  const pts = [s, si, { x: ti.x, z: si.z }, ti, t];
  // usuń duplikaty
  const out = [];
  for (const p of pts) if (!out.length || Math.hypot(out[out.length - 1].x - p.x, out[out.length - 1].z - p.z) > 0.5) out.push(new THREE.Vector3(p.x, 0, p.z));
  return out;
}

class Cop {
  constructor(pm, pos) {
    this.pm = pm; this.game = pm.game;
    this.rig = createHumanoid({ kind: 'cop', coat: 0x1b2a55, pants: 0x1b2440, skin: pick(SKINS), mustache: chance(0.5), hair: 0x2a1a10 });
    this.root = this.rig.root;
    this.emote = createEmote(); this.emote.position.y = 2.3; this.root.add(this.emote);
    this.pos = pos.clone(); this.yaw = 0; this.speed = 0; this.phase = 0;
    this.state = 'chase'; this.t = 0; this.repath = 0; this.path = null; this.pi = 0;
    this.lastSeen = null; this.seenT = 0;
    pm.town.scene.add(this.root);
    this.emote.set('!', '#4da3ff');
  }
  update(dt) {
    const g = this.game, p = g.player, town = this.pm.town;
    this.t += dt; this.repath -= dt;
    if (this.stunT > 0) {
      this.stunT -= dt; this.speed = 0;
      this.rig.anim.play(this.stunT > 1.2 ? 'lie' : 'dazed', 10);
      this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
      this.rig.update(dt, 0, 0); this.emote.tick(dt);
      if (this.stunT <= 0) { this.emote.set('!', '#4da3ff'); this.state = 'chase'; this.repath = 0; }
      return;
    }
    const onFoot = g.mode === 'walk' && p.loc === town;
    const dP = this.pos.distanceTo(onFoot ? p.pos : g.sleigh.pos);
    const sees = this.pm.lineTo(this.pos, onFoot ? p.pos : g.sleigh.pos, onFoot ? 22 : 40) && !(onFoot && p.mode === 'hide');
    if (sees) { this.lastSeen = (onFoot ? p.pos : g.sleigh.pos).clone(); this.seenT = 0; this.pm.spotted(); } else this.seenT += dt;
    let target = null, run = false;
    if (this.state === 'chase') {
      target = this.lastSeen; run = true;
      if (!onFoot || this.seenT > 8 || this.pm.heat < 0.5) this.state = 'return';
      if (onFoot && sees && dP < 0.95 && p.mode === 'walk') this.pm.tryArrest(this);
    } else if (this.state === 'return') {
      target = this.home; run = false;
      if (sees && onFoot && this.pm.heat > 0.5) this.state = 'chase';
      if (this.home && this.pos.distanceTo(this.home) < 1.2) this.done = true;
    }
    let sp = 0;
    if (target) {
      if (!this.path || this.repath < 0) {
        this.repath = 0.9;
        this.path = town.nav.find(this.pos.x, 0, this.pos.z, target.x, 0, target.z, 6000); this.pi = 1;
      }
      let wp = this.path && this.path[this.pi];
      if (wp && Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 0.6) { this.pi++; wp = this.path[this.pi]; }
      if (!wp && dP < 4 && this.state === 'chase') wp = target;
      if (wp) {
        sp = run ? 4.5 + this.pm.stars * 0.15 : 2;
        const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
      }
    }
    this.speed = damp(this.speed, sp, 6, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    town.world.resolve(this.pos, 0.3, 1.7, 0.45, (b) => !b.roof);
    this.pos.y = town.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.3);
    if (this.pos.y > 1.5) this.pos.y = 0;
    const rig = this.rig;
    rig.anim.params.phase = (this.phase += this.speed * dt * 3.2);
    rig.anim.params.moving = clamp(this.speed, 0, 1);
    rig.anim.play(this.speed > 3 ? 'run' : this.speed > 0.3 ? 'walk' : 'idle', 8);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    rig.update(dt, 0, 0);
    this.emote.tick(dt);
    this.whistleT = (this.whistleT || rand(1, 3)) - dt;
    if (this.whistleT < 0 && this.state === 'chase' && sees) { this.whistleT = rand(2.5, 4); g.audio.play('whistle', this.pos, 0.7); }
  }
  dispose() { this.pm.town.scene.remove(this.root); }
}

class Car {
  constructor(pm, spawn, i) {
    this.pm = pm; this.game = pm.game;
    this.mesh = createPoliceCar();
    this.pos = new THREE.Vector3(spawn.x, 0, spawn.z);
    this.heading = 0; this.speed = 0;
    this.route = null; this.ri = 0;
    this.state = 'drive'; this.id = 'pcar' + i + '_' + Math.floor(Math.random() * 1e6);
    this.cops = [];
    pm.town.scene.add(this.mesh);
  }
  routeTo(x, z) { this.route = roadRoute(this.pos.x, this.pos.z, x, z); this.ri = 0; this.dest = new THREE.Vector3(x, 0, z); this.state = 'drive'; }
  update(dt) {
    const g = this.game;
    if (this.state === 'drive' && this.route) {
      let wp = this.route[this.ri];
      if (wp && Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 2.5) { this.ri++; wp = this.route[this.ri]; }
      if (!wp) { this.state = 'arrived'; this.onArrive?.(); }
      else {
        const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
        const want = Math.atan2(dx, dz);
        const ad = Math.abs(angDiff(this.heading, want));
        this.heading = dampAngle(this.heading, want, 3.5, dt);
        const sp = ad > 0.6 ? 6 : 15 + this.pm.stars;
        this.speed = damp(this.speed, sp, 1.5, dt);
      }
    } else this.speed = damp(this.speed, 0, 3, dt);
    this.pos.x += Math.sin(this.heading) * this.speed * dt; this.pos.z += Math.cos(this.heading) * this.speed * dt;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.heading;
    this.mesh.flash(dt, true);
    const near = g.loc === this.pm.town && this.pos.distanceTo(g.cam.pos) < 70;
    if (near) g.audio.loop(this.id, 'siren', this.pos, this.pm.stars > 0 ? 0.8 : 0); else g.audio.stopLoop(this.id);
  }
  dispose() { this.pm.town.scene.remove(this.mesh); this.game.audio.stopLoop(this.id); }
}

export class PoliceManager {
  constructor(game, town) {
    this.game = game; this.town = town;
    this.heat = 0; this.cars = []; this.cops = []; this.heli = null;
    this.dispatch = null;
    this.unseen = 99; this.flash = false;
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
  }
  get stars() { return Math.ceil(this.heat - 0.001); }

  raise(n, msg) {
    const before = this.stars;
    this.heat = clamp(this.heat + n, 0, 5);
    this.unseen = 0;
    this.game.data.wanted = this.heat;
    if (this.stars > before) {
      this.game.audio.play('siren_short', null, 0.8);
      if (msg) this.game.ui.toast('🚨 ' + msg, 'bad', 3.5);
      this.game.ui.toast(`Poziom poszukiwania: ${'★'.repeat(this.stars)}`, 'bad', 2.5);
      if (this.stars >= 5) this.game.unlock('stars5');
    }
    this.ensureForces();
  }
  // alarm w domu – radiowozy jadą pod dom
  alarmAt(house, n) {
    this.raise(n, `Alarm w domu: ${house.name}! Policja w drodze.`);
    const delay = clamp(32 - this.stars * 4 - (house.wealth > 0.7 ? 5 : 0), 12, 32);
    this.dispatch = { house, t: delay, total: delay };
    const car = this.spawnCar();
    car?.routeTo(house.door.x, house.door.z + (house.ry === 0 ? 4 : -4));
  }
  spawnCar() {
    if (this.cars.length >= 4) return this.cars[Math.floor(Math.random() * this.cars.length)];
    const sp = this.town.policeSpawn[this.cars.length % this.town.policeSpawn.length];
    const c = new Car(this, sp, this.cars.length);
    c.heading = Math.PI;
    this.cars.push(c);
    return c;
  }
  ensureForces() {
    const want = Math.min(4, 1 + Math.floor(this.stars / 1.5));
    while (this.cars.length < want) this.spawnCar();
    if (this.stars >= 3 && !this.heli) {
      this.heli = createHelicopter();
      this.heli.position.set(-18, 40, -18);
      this.town.scene.add(this.heli);
      this.heliPos = this.heli.position;
      this.game.ui.toast('🚁 Policyjny helikopter w powietrzu!', 'bad', 3);
    }
  }
  lineTo(from, to, range) {
    const d = from.distanceTo(to);
    if (d > range) return false;
    const a = this._a.set(from.x, from.y + 1.6, from.z), b = this._b.set(to.x, to.y + 1.0, to.z);
    return this.town.world.lineOfSight(a, b);
  }
  spotted() { this.unseen = 0; }

  tryArrest(cop) {
    const g = this.game, p = g.player;
    if (g.mode !== 'walk' || p.mode !== 'walk' || this.arrestCool > 0) return;
    // gruby Mikołaj ma szansę się wyrwać
    if (Math.random() < p.fs.breakFree * 0.5) {
      this.arrestCool = 2.5;
      g.ui.toast('Wyrwałeś się policjantowi dzięki brzuchowi!', 'gold');
      g.audio.play('punch', p.pos, 0.6);
      cop.speed = -3; cop.repath = 1.5;
      g.cam.shake(0.2);
      return;
    }
    g.arrest('Policjant zakuł Mikołaja w kajdanki!');
  }

  // Policja wchodzi do domu, w którym jest gracz
  update(dt) {
    const g = this.game, p = g.player;
    this.arrestCool = (this.arrestCool || 0) - dt;
    if (this.dispatch) {
      this.dispatch.t -= dt;
      if (this.dispatch.t <= 0) {
        const h = this.dispatch.house;
        this.dispatch = null;
        if (g.loc?.house === h) g.loc.spawnCops();
        else if (g.loc === this.town && g.mode === 'walk') this.deployCops(new THREE.Vector3(h.door.x, 0, h.door.z), 2);
      }
    }
    if (this.heat <= 0 && !this.cars.length && !this.cops.length && !this.heli) return;
    const inTown = g.loc === this.town;
    const tgt = g.mode === 'fly' || g.mode === 'sleigh' ? g.sleigh.pos : p.pos;
    // zanikanie poszukiwania
    this.unseen += dt;
    if (this.unseen > 10 && !this.dispatch && !(g.loc?.house && g.loc.alarmed && g.loc.copsSpawned)) {
      this.heat = Math.max(0, this.heat - dt / 12);
      g.data.wanted = this.heat;
      if (this.heat === 0 && this._lastStars > 0) g.ui.toast('Policja zgubiła trop. Jesteś bezpieczny.', 'gold', 3);
    }
    this.flash = this.unseen < 1 && this.heat > 0;
    this._lastStars = this.stars;
    if (!inTown) return;
    // radiowozy
    for (const c of this.cars) {
      c.update(dt);
      c.retarget = (c.retarget || 0) - dt;
      if (this.heat > 0 && c.retarget < 0 && c.state !== 'parked') {
        c.retarget = 4;
        c.routeTo(tgt.x, tgt.z);
        c.onArrive = () => {
          c.state = 'parked';
          if (g.mode === 'walk' && this.heat > 0) this.deployCops(c.pos, 1 + (this.stars >= 3 ? 1 : 0), c);
          setTimeout(() => { if (c.state === 'parked') c.state = 'drive'; }, 9000);
        };
      }
      if (this.heat > 0 && this.lineTo(c.pos, tgt, g.mode === 'walk' ? 28 : 45)) this.spotted();
      if (this.heat <= 0 && c.state !== 'leaving') { c.state = 'leaving'; c.routeTo(-18, -9); c.state = 'drive'; c.leaving = true; c.onArrive = () => { c.gone = true; }; }
    }
    for (const c of this.cars) if (c.gone) c.dispose();
    this.cars = this.cars.filter((c) => !c.gone);
    // piesi policjanci
    for (const c of this.cops) c.update(dt);
    for (const c of this.cops) if (c.done || (this.heat <= 0 && c.state === 'return' && c.t > 30)) c.dispose();
    this.cops = this.cops.filter((c) => !(c.done || (this.heat <= 0 && c.state === 'return' && c.t > 30)));
    // helikopter
    if (this.heli) {
      const h = this.heli;
      const want = this.heat >= 2.5 ? tgt : new THREE.Vector3(-18, 60, -18);
      const sway = g.time * 0.5;
      const tx = want.x + Math.cos(sway) * 8, tz = want.z + Math.sin(sway) * 8;
      h.position.x = damp(h.position.x, tx, 0.6, dt); h.position.z = damp(h.position.z, tz, 0.6, dt);
      h.position.y = damp(h.position.y, Math.max(32, (want.y || 0) + 22), 0.8, dt);
      h.rotation.y = dampAngle(h.rotation.y, Math.atan2(tx - h.position.x, tz - h.position.z), 1, dt);
      h.rotor.rotation.y += dt * 30;
      h.spot.target.position.set(tgt.x + Math.sin(g.time * 1.3) * 3, tgt.y || 0, tgt.z + Math.cos(g.time * 1.1) * 3);
      h.spot.target.updateMatrixWorld();
      g.audio.loop('heli', 'rotor', h.position, 0.8);
      const sp = h.spot.target.position;
      if (Math.hypot(sp.x - tgt.x, sp.z - tgt.z) < 4.5 && !(g.mode === 'walk' && p.mode === 'hide')) this.spotted();
      if (this.heat < 2 && h.position.y > 55) { this.town.scene.remove(h); this.heli = null; g.audio.stopLoop('heli'); }
    }
  }
  deployCops(at, n, car = null) {
    for (let i = 0; i < n; i++) {
      if (this.cops.length >= 6) break;
      const c = new Cop(this, at.clone().add(new THREE.Vector3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))));
      c.home = car ? car.pos.clone() : at.clone();
      c.lastSeen = this.game.player.pos.clone();
      this.cops.push(c);
    }
    this.game.audio.play('whistle', at, 1);
  }
  // reset po aresztowaniu lub zmianie nocy
  clear() {
    for (const c of this.cars) c.dispose();
    for (const c of this.cops) c.dispose();
    if (this.heli) { this.town.scene.remove(this.heli); this.heli = null; }
    this.game.audio.stopLoop('heli');
    this.cars = []; this.cops = []; this.heat = 0; this.dispatch = null; this.game.data.wanted = 0;
  }
  drawMinimap(g) {
    for (const c of this.cars) { g.fillStyle = Math.sin(this.game.time * 12) > 0 ? '#ff3b4e' : '#4da3ff'; g.fillRect(c.pos.x - 1.6, c.pos.z - 1.6, 3.2, 3.2); }
    for (const c of this.cops) { g.fillStyle = '#4da3ff'; g.beginPath(); g.arc(c.pos.x, c.pos.z, 1.2, 0, 7); g.fill(); }
    if (this.heli) { g.strokeStyle = '#ffffff'; g.lineWidth = 0.6; g.beginPath(); g.arc(this.heli.position.x, this.heli.position.z, 2.5, 0, 7); g.stroke(); }
  }
}
