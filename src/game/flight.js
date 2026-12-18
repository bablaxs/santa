// Latanie saniami: bezwładność, przechyły, wznoszenie, dopalacz, ślad magicznych iskier,
// lądowanie na dachu lub ulicy oraz przywoływanie sań gwizdem.
import * as THREE from 'three';
import { createSleigh } from '../gfx/models.js';
import { clamp, damp, dampAngle, angDiff, lerp, smooth, easeInOut } from '../core/util.js';

export class Sleigh {
  constructor(game) {
    this.game = game;
    this.mesh = createSleigh();
    this.pos = new THREE.Vector3(18, 30, 30);
    this.vel = new THREE.Vector3();
    this.heading = Math.PI; this.bank = 0; this.pitch = 0;
    this.speed = 0;
    this.state = 'parked'; // fly | landing | parked | auto | takeoff
    this.anim = null;
    this.santaSeated = false;
    this.bellT = 0;
  }
  get data() { return this.game.data; }

  maxSpeed() {
    const d = this.data;
    let s = 20;
    if (d.upgrades.includes('sleigh2')) s *= 1.45; else if (d.upgrades.includes('sleigh1')) s *= 1.2;
    const fat = this.game.player.fs.sleigh;
    const load = 1 - this.game.player.sackFill() * 0.12;
    s *= d.upgrades.includes('deer2') ? 1 : lerp(fat, 1, d.upgrades.includes('deer1') ? 0.4 : 0) * load;
    return s;
  }
  accel() { return this.data.upgrades.includes('deer1') ? 1.4 : 1; }

  attach(scene) { scene.add(this.mesh); }

  seat(player) {
    // Mikołaj siedzi w saniach
    this.santaSeated = true;
    player.loc?.scene.remove(player.root);
    this.mesh.seat.add(player.root);
    player.root.position.set(0, -0.32, 0);
    player.root.scale.setScalar(1 / 1.3);
    player.root.rotation.set(0, 0, 0);
    player.rig.anim.play('drive', 20);
  }
  unseat(player, loc) {
    this.santaSeated = false;
    this.mesh.seat.remove(player.root);
    player.root.scale.setScalar(1);
    loc.scene.add(player.root);
  }

  // ---------------- sterowanie w locie ----------------
  fly(dt, input, cam, town) {
    const maxS = this.maxSpeed() * (input.sprint ? 1.7 : 1);
    const ax = input.axis();
    // kierunek: W leci tam, gdzie patrzy kamera (sterowanie myszką), A/D skręt
    const turn = -ax.x * 1.6 * this.accel();
    this.heading += turn * dt * (0.6 + Math.min(1, this.speed / 10) * 0.7);
    if (ax.y > 0) this.heading = dampAngle(this.heading, cam.yaw, 1.6 * (cam.idleMouse < 1.2 ? 1 : 0), dt);
    const target = ax.y > 0 ? maxS : ax.y < 0 ? -maxS * 0.25 : 0;
    this.speed = damp(this.speed, target, (ax.y ? 1.1 : 0.6) * this.accel(), dt);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let vy = 0;
    const climb = this.data.upgrades.includes('sleigh2') ? 12 : 8;
    if (input.key('Space')) vy = climb;
    if (input.crouch) vy = -climb;
    this.vel.x = damp(this.vel.x, fx * this.speed, 2.5, dt);
    this.vel.z = damp(this.vel.z, fz * this.speed, 2.5, dt);
    this.vel.y = damp(this.vel.y, vy, 3, dt);
    this.pos.addScaledVector(this.vel, dt);
    // kolizje z dachami / ziemią i granice świata
    const ground = town.world.groundAt(this.pos.x, this.pos.z, 999, 0, 0);
    const minY = Math.max(ground + 1.6, 2.5);
    if (this.pos.y < minY) { this.pos.y = minY; this.vel.y = Math.max(0, this.vel.y); }
    if (this.pos.y > 75) { this.pos.y = 75; this.vel.y = Math.min(0, this.vel.y); }
    const R = 185, r = Math.hypot(this.pos.x, this.pos.z);
    if (r > R) { this.pos.x *= R / r; this.pos.z *= R / r; }
    // przechył i pochylenie
    const turnRate = turn * Math.min(1, this.speed / 8);
    this.bank = damp(this.bank, clamp(-turnRate * 0.35, -0.55, 0.55), 4, dt);
    this.pitch = damp(this.pitch, clamp(-this.vel.y * 0.035, -0.35, 0.35), 4, dt);
    // FOV i dźwięk
    cam.fovKick = input.sprint && this.speed > 5 ? 14 : this.speed / maxS * 4;
    this.boost = input.sprint && this.speed > 5;
    this.apply(dt, 'fly');
    this.trail(dt);
    this.bellT -= dt * (0.5 + this.speed / 15);
    if (this.bellT < 0) { this.bellT = 1.2; this.game.audio.play('bells', this.pos, 0.6); }
    this.game.audio.setWind(clamp(this.speed / 25, 0.15, 1.2));
  }

  apply(dt, mode) {
    const m = this.mesh;
    m.position.copy(this.pos);
    m.rotation.set(0, 0, 0);
    m.rotateY(this.heading);
    m.rotateX(this.pitch);
    m.rotateZ(this.bank);
    m.animate(dt, this.speed, mode);
    // płynne kołysanie
    if (mode === 'fly') m.body.position.y = Math.sin(this.game.time * 2.2) * 0.08;
  }

  trail(dt) {
    const sp = this.game.loc?.sparks;
    if (!sp) return;
    const n = this.boost ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -0.62 : 0.62;
      const back = -1.4;
      const c = Math.cos(this.heading), s = Math.sin(this.heading);
      const x = this.pos.x + side * c + back * s, z = this.pos.z - side * s + back * c;
      const col = Math.random();
      sp.emit(x, this.pos.y + 0.1, z, (Math.random() - 0.5) * 0.6, -0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6, 1.2 + Math.random(), 0.12 + Math.random() * 0.12,
        col < 0.5 ? 1.0 : 0.6, col < 0.5 ? 0.85 : 0.9, col < 0.5 ? 0.4 : 1.0, 1, { drag: 1.5, grav: 0.4 });
    }
    // iskry z nosa Rudolfa
    const d0 = this.mesh.deer[0];
    if (d0 && Math.random() < 0.5) {
      const p = new THREE.Vector3(); d0.nose.getWorldPosition(p);
      sp.emit(p.x, p.y, p.z, 0, 0, 0, 0.5, 0.15, 1.0, 0.3, 0.3, 1, { drag: 2 });
    }
  }

  // ---------------- animacja lądowania / startu / autopilota ----------------
  startPath(to, toHeading, dur, mode, onDone) {
    this.anim = { from: this.pos.clone(), fromH: this.heading, to: to.clone ? to.clone() : new THREE.Vector3(to.x, to.y, to.z), toH: toHeading, dur, t: 0, mode, onDone, arc: mode === 'auto' ? 20 : 3 };
    this.state = mode;
  }
  updatePath(dt) {
    const a = this.anim;
    if (!a) return;
    a.t += dt;
    const k = clamp(a.t / a.dur, 0, 1), e = easeInOut(k);
    this.pos.lerpVectors(a.from, a.to, e);
    this.pos.y += Math.sin(k * Math.PI) * a.arc;
    this.heading = a.fromH + angDiff(a.fromH, a.toH) * smooth(Math.min(1, k * 1.4));
    this.bank = Math.sin(k * Math.PI) * 0.15 * Math.sign(angDiff(a.fromH, a.toH));
    this.pitch = damp(this.pitch, k > 0.6 && a.mode !== 'takeoff' ? 0.15 * (1 - k) : -0.1, 3, dt);
    this.speed = 8 * Math.sin(k * Math.PI);
    this.apply(dt, k > 0.92 && a.mode !== 'takeoff' ? 'parked' : 'fly');
    this.trail(dt * 0.5);
    if (k >= 1) { this.anim = null; this.speed = 0; this.bank = 0; this.pitch = 0; const cb = a.onDone; cb?.(); }
  }
}
