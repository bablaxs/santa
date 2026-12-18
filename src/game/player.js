// Mikołaj na piechotę: ruch, skradanie, bieg, skok, kolizje, hałas, wytrzymałość, worek, animacje.
import * as THREE from 'three';
import { createHumanoid } from '../gfx/characters.js';
import { createSack } from '../gfx/models.js';
import { fatLevel, fatStats, LOOT, OUTFITS } from './economy.js';
import { clamp, damp, dampAngle, lerp, angDiff } from '../core/util.js';

const SURF = {
  snow: { noise: 0.55, snd: 'step_snow' }, wood: { noise: 1, snd: 'step_wood' }, carpet: { noise: 0.3, snd: 'step_carpet' },
  tile: { noise: 1.1, snd: 'step_tile' }, roof: { noise: 0.8, snd: 'step_roof' }, concrete: { noise: 0.8, snd: 'step_tile' }, metal: { noise: 1.2, snd: 'step_tile' },
};

export class Player {
  constructor(game) {
    this.game = game;
    this.rig = createHumanoid({ kind: 'santa' });
    this.root = this.rig.root;
    this.sack = createSack();
    this.sack.position.set(0, 0.08, -0.42);
    this.rig.chest.add(this.sack);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0; this.yaw = 0;
    this.onGround = true; this.fallStart = 0;
    this.mode = 'walk';
    this.stamina = 100; this.exhausted = false;
    this.noise = 0; this.lastNoise = 0;
    this.phase = 0; this.stepSide = 0;
    this.moveState = 'idle';
    this.radius = 0.36;
    this.enabled = true;
    this.held = null;
    this.script = null;
    this.hideSpot = null;
    this.stunT = 0;
    this.grabbed = null;
    this.speedNow = 0;
    this.refreshLook();
  }
  get data() { return this.game.data; }
  get fat() { return fatLevel(this.data.food); }
  get fs() { return fatStats(this.fat); }

  refreshLook() {
    const o = OUTFITS[this.data?.outfit] ?? OUTFITS.classic;
    const out = this.data?.prison ? OUTFITS.prison : o;
    this.rig.mats.coat.color.setHex(out.coat); this.rig.mats.pants.color.setHex(out.pants); this.rig.mats.fur.color.setHex(out.fur);
    this.rig.setFat(this.data ? this.fat : 0);
    this.sack.visible = !this.data?.prison;
    this.updateSack();
  }

  capacity() {
    const d = this.data;
    let c = 14;
    if (d.upgrades.includes('sack2')) c *= 2.2; else if (d.upgrades.includes('sack1')) c *= 1.5;
    c *= this.fs.capacity;
    if (d.buffs.strength > 0) c *= 1.3;
    return c;
  }
  sackVolume() { return this.data.sack.reduce((a, it) => a + (LOOT[it.id]?.size ?? 1), 0); }
  sackWeight() { return this.data.sack.reduce((a, it) => a + (LOOT[it.id]?.weight ?? 0.3), 0); }
  sackFill() { return clamp(this.sackVolume() / this.capacity(), 0, 1); }
  updateSack() { this.sack.setFill(this.sackFill()); }

  attach(loc, x, y, z, yaw = 0) {
    this.loc = loc;
    loc.scene.add(this.root);
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0); this.vy = 0;
    this.yaw = yaw;
    this.mode = 'walk'; this.script = null; this.hideSpot = null;
    this.root.visible = true;
    this.root.rotation.set(0, yaw, 0);
    this.root.position.copy(this.pos);
    this.onGround = true;
    this.refreshLook();
  }

  // emisja hałasu do lokacji + wskaźnik HUD
  makeNoise(loud, pos = this.pos) {
    this.lastNoise = Math.max(this.lastNoise, loud);
    this.loc?.emitNoise(pos, loud, 'player');
  }

  maxStamina() { return this.fs.stamina + (this.data.buffs.mega > 0 ? 20 : 0); }

  // Skrypt animacji (np. podnoszenie, wejście do kryjówki)
  play(script) { this.script = { t: 0, ...script }; this.mode = 'script'; }

  update(dt, input, camYaw) {
    const rig = this.rig, anim = rig.anim, d = this.data;
    const fs = this.fs;
    this.noise = Math.max(this.lastNoise, damp(this.noise, 0, 1.8, dt));
    this.lastNoise = 0;
    anim.params.fat = this.fat;
    let accel = 0, step = 0;

    if (this.mode === 'script' && this.script) {
      const s = this.script;
      s.t += dt;
      const k = s.dur ? clamp(s.t / s.dur, 0, 1) : 0;
      if (s.pose) anim.play(s.pose, s.fade ?? 8);
      anim.params.act = k;
      s.update?.(k, dt, this);
      if (k >= 1 && s.dur) { this.script = null; this.mode = s.next ?? 'walk'; s.done?.(this); }
      this.root.position.copy(this.pos);
      this.root.rotation.y = this.yaw;
      rig.update(dt, 0, 0);
      return;
    }

    if (this.mode === 'hide') {
      const sp = this.hideSpot;
      anim.play(sp.pose ?? 'hide', 6);
      this.pos.copy(sp.hidePos);
      this.yaw = sp.hideYaw ?? this.yaw;
      this.root.position.copy(this.pos);
      this.root.rotation.set(sp.pose === 'lie' ? -Math.PI / 2 : 0, this.yaw, 0, 'YXZ');
      if (sp.pose === 'lie') this.root.position.y += 0.18;
      // ciężki oddech przy dużym brzuchu
      if (this.fat >= 6 && Math.random() < dt * 0.3) this.makeNoise(6 + this.fat);
      anim.overlay.lookYaw = clamp(angDiff(this.yaw, camYaw) * 0.6, -0.9, 0.9);
      rig.update(dt, 0, 0);
      this.stamina = Math.min(this.maxStamina(), this.stamina + dt * 15);
      return;
    }
    this.root.rotation.x = 0;

    if (this.mode === 'stunned') {
      this.stunT -= dt;
      anim.play('dazed', 10);
      if (this.stunT <= 0) this.mode = 'walk';
      this.applyPhysics(dt, 0, 0, false);
      rig.update(dt, 0, 0);
      return;
    }

    // ---- sterowanie ----
    const ax = input.axis();
    const crouch = input.crouch, sprintKey = input.sprint;
    let mx = 0, mz = 0;
    if (this.enabled && (ax.x || ax.y)) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
      const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      mx = fx * ax.y + rx * ax.x; mz = fz * ax.y + rz * ax.x;
      const l = Math.hypot(mx, mz); mx /= l; mz /= l;
    }
    const moving = mx || mz;
    if (this.stamina < 2) this.exhausted = true;
    if (this.exhausted && this.stamina > 25) this.exhausted = false;
    let state = 'walk';
    if (crouch) state = 'sneak';
    else if (sprintKey && moving && !this.exhausted) state = 'run';
    if (this.grabbed) state = 'walk';
    const sackSlow = 1 - clamp(this.sackWeight() / (this.capacity() * 0.25), 0, 1) * 0.3;
    let sp = { walk: 2.8, run: 5.8, sneak: 1.35 }[state] * fs.speed * sackSlow;
    if (state === 'run' && d.buffs.sugar > 0) sp *= 1.2;
    if (state === 'sneak' && d.upgrades.includes('sneak')) sp *= 1.35;
    if (this.grabbed) sp *= 0.35;
    if (this.loc?.speedMul) sp *= this.loc.speedMul;
    if (!moving) sp = 0;
    this.moveState = moving ? state : (crouch ? 'sneak' : 'idle');

    // wytrzymałość
    const maxSt = this.maxStamina();
    if (state === 'run' && moving) this.stamina -= dt * (16 + this.fat * 2.2) * (this.loc?.outdoor ? 1 - fs.warmth * 0.2 : 1);
    else this.stamina += dt * (state === 'sneak' ? 10 : 14);
    this.stamina = clamp(this.stamina, 0, maxSt);

    // skok
    if (this.enabled && input.tap('Space') && this.onGround && !this.grabbed) {
      this.vy = 5.6 * fs.jump;
      this.onGround = false;
      this.makeNoise(8);
      this.game.audio.play('grunt', this.pos, 0.6);
    }

    const prevVel = this.vel.length();
    this.applyPhysics(dt, mx * sp, mz * sp, true);
    const spd = Math.hypot(this.vel.x, this.vel.z);
    this.speedNow = spd;
    accel = (spd - prevVel) / Math.max(dt, 1e-3);
    if (moving) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), state === 'run' ? 10 : 12, dt);

    // ---- kroki ----
    if (this.onGround && spd > 0.2) {
      const stride = state === 'run' ? 1.55 : state === 'sneak' ? 0.75 : 1.0;
      const prev = this.phase;
      this.phase += (spd / stride) * Math.PI * dt;
      if (Math.floor(prev / Math.PI) !== Math.floor(this.phase / Math.PI)) { this.footstep(state); step = state === 'run' ? 1.2 : 0.6; }
    }
    anim.params.phase = this.phase;
    anim.params.moving = clamp(spd / 1.2, 0, 1);

    // ---- animacja ----
    if (!this.onGround) anim.play(this.vy > 0 ? 'jump' : (this.airTime > 0.5 ? 'fall' : 'jump'), 10);
    else if (state === 'sneak' || crouch) anim.play('sneak', 7);
    else if (spd > 3.6) anim.play('run', 8);
    else if (spd > 0.3) anim.play('walk', 8);
    else anim.play('idle', 6);
    anim.overlay.lookYaw = damp(anim.overlay.lookYaw, clamp(angDiff(this.yaw, camYaw) * 0.5, -0.7, 0.7), 5, dt);
    // ciężki oddech
    if (this.fat >= 7 && state === 'run' && Math.random() < dt * 2) this.game.audio.play('gasp', this.pos, 0.4);

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.sack.rotation.x = damp(this.sack.rotation.x, clamp(-accel * 0.03, -0.3, 0.3) + (state === 'run' ? 0.2 : 0), 6, dt);
    rig.update(dt, accel, step);
  }

  applyPhysics(dt, tx, tz, control) {
    const k = this.onGround ? 14 : 3;
    this.vel.x = damp(this.vel.x, tx, k, dt);
    this.vel.z = damp(this.vel.z, tz, k, dt);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const w = this.loc.world;
    const r = 0.34 + this.fat * 0.018;
    w.resolve(this.pos, r, 1.7, 0.45);
    this.vy -= 17 * dt;
    this.pos.y += this.vy * dt;
    const g = this.loc.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= g) {
      if (!this.onGround) {
        const fall = this.fallStart - g;
        if (fall > 2.4) this.landHard(fall);
        else if (this.airTime > 0.25) { this.makeNoise(10 + this.fat * 2); this.rig.jiggle.vy -= 2; }
      }
      this.pos.y = g; this.vy = 0; this.onGround = true; this.airTime = 0; this.fallStart = g;
    } else {
      if (this.onGround && this.pos.y - g > 0.3) { this.onGround = false; this.fallStart = this.pos.y; this.airTime = 0; }
      else if (this.onGround) { this.pos.y = g; this.vy = 0; }
      if (!this.onGround) { this.airTime = (this.airTime || 0) + dt; this.fallStart = Math.max(this.fallStart, this.pos.y); }
    }
    if (this.pos.y < -20) { this.pos.y = 5; }
  }

  landHard(h) {
    this.makeNoise(Math.min(90, 35 + h * 8 + this.fat * 3));
    this.game.audio.play('thud', this.pos, 1);
    this.game.audio.play('oof', this.pos, 0.8);
    this.game.cam.shake(0.25);
    this.rig.jiggle.vy -= 5;
    this.stunT = 0.9; this.mode = 'stunned';
    this.game.ui.toast('Auć! Twarde lądowanie.');
  }

  footstep(state) {
    const s = this.loc.surfaceAt(this.pos.x, this.pos.y, this.pos.z);
    const surf = SURF[s.type] ?? SURF.wood;
    const d = this.data;
    let loud = { walk: 22, run: 52, sneak: 5 }[state] ?? 20;
    loud *= surf.noise * this.fs.noise;
    if (d.upgrades.includes('boots2')) loud *= 0.5; else if (d.upgrades.includes('boots1')) loud *= 0.75;
    loud *= 1 + this.sackFill() * 0.35;
    const vol = clamp(loud / 40, 0.15, 1.4);
    this.game.audio.play(surf.snd, this.pos, vol);
    if (s.creaky && state !== 'sneak' || s.creaky && this.fat >= 4) {
      loud += 28 + this.fat * 3;
      this.game.audio.play('creak', this.pos, 0.6 + this.fat * 0.05);
    } else if (s.creaky && Math.random() < 0.35) { loud += 10; this.game.audio.play('creak', this.pos, 0.25); }
    if (this.fat >= 5 && state !== 'sneak') this.game.cam.shake(0.01 * this.fat);
    this.makeNoise(loud);
    this.stepSide ^= 1;
    if (s.type === 'snow' && this.loc.footprints) {
      const side = this.stepSide ? 1 : -1;
      const ox = Math.cos(this.yaw) * 0.14 * side, oz = -Math.sin(this.yaw) * 0.14 * side;
      this.loc.footprints.add(this.pos.x + ox, this.pos.y, this.pos.z + oz, this.yaw, 1 + this.fat * 0.04);
    }
  }

  // ---- kryjówki ----
  enterHide(spot) {
    this.hideSpot = spot;
    const from = this.pos.clone(), fy = this.yaw;
    this.game.audio.play('drawer', this.pos, 0.6);
    this.makeNoise(spot.noise ?? 8);
    this.play({
      dur: 0.7, pose: spot.pose ?? 'hide',
      update: (k) => { this.pos.lerpVectors(from, spot.hidePos, k); this.yaw = fy + angDiff(fy, spot.hideYaw ?? fy) * k; },
      done: () => { this.mode = 'hide'; spot.onEnter?.(); },
      next: 'hide',
    });
  }
  exitHide() {
    const spot = this.hideSpot;
    if (!spot) return;
    const to = spot.exitPos.clone(), from = this.pos.clone();
    this.makeNoise(spot.noise ?? 8);
    this.game.audio.play('drawer', this.pos, 0.5);
    spot.onExit?.();
    this.root.rotation.x = 0;
    this.play({ dur: 0.6, pose: 'sneak', update: (k) => this.pos.lerpVectors(from, to, k), done: () => { this.hideSpot = null; } });
  }
}
