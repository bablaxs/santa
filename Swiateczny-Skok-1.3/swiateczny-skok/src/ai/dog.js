// Psy na podwórkach: śpią w budzie, reagują na hałas, szczekają, gonią po ogrodzie,
// omijają przeszkody, dają się przekupić kiełbaską. Pies na łańcuchu ma ograniczony zasięg.
import * as THREE from 'three';
import { createQuadruped } from '../gfx/characters.js';
import { createEmote } from '../gfx/effects.js';
import { clamp, damp, dampAngle, rand, pick } from '../core/util.js';

const NAMES = ['Burek', 'Azor', 'Reksio', 'Szarik', 'Kajtek', 'Pirat', 'Bary', 'Fafik', 'Maks', 'Łatek'];

export class Dog {
  constructor(town, house) {
    this.town = town; this.game = town.game; this.house = house;
    this.chained = house.dog === 'chained';
    const big = house.type === 'villa';
    this.rig = createQuadruped({ kind: 'dog', color: pick([0x8a5a2e, 0x2a2420, 0xd8b078, 0x6a6a72, 0xf0e8dc]), light: 0xf4ecd8, scale: big ? 1.15 : 0.85, collar: true });
    this.root = this.rig.root;
    town.scene.add(this.root);
    this.emote = createEmote(); this.emote.position.y = big ? 1.6 : 1.3; this.root.add(this.emote);
    this.name = pick(NAMES);
    const k = house.kennel;
    this.home = new THREE.Vector3(k.front.x, 0, k.front.z);
    this.pos = this.home.clone();
    this.yaw = Math.atan2(k.front.x - k.x, k.front.z - k.z);
    this.state = 'sleep'; this.stateT = 0;
    this.disturb = 0; this.speed = 0;
    this.target = null; this.eatT = 0;
    this.barkT = 0; this.barkTotal = 0;
    this.radius = this.chained ? 4.2 : 99;
    this.yard = house.yard;
    this.friendly = 0; // po kiełbasce
    this.cool = 0;
    this.big = big;
    // łańcuch
    if (this.chained) {
      const pts = [];
      for (let i = 0; i < 10; i++) pts.push(new THREE.Vector3());
      this.chainGeo = new THREE.BufferGeometry().setFromPoints(pts);
      this.chain = new THREE.Line(this.chainGeo, new THREE.LineBasicMaterial({ color: 0x9a9aa8 }));
      town.scene.add(this.chain);
    }
  }
  get player() { return this.game.player; }

  setState(s) {
    if (this.state === s) return;
    this.state = s; this.stateT = 0;
    const emo = { sleep: ['Zzz', '#9ab0ff'], alert: ['?', '#ffd166'], bark: ['HAU!', '#ff4d5e'], chase: ['!!', '#ff4d5e'], eat: ['♥', '#ff8fb0'], return: ['', ''], sniff: ['?', '#ffd166'], hold: ['GRR', '#ff4d5e'] }[s] || ['', ''];
    this.emote.set(emo[0], emo[1]);
  }

  inYard(p, m = 0) { const y = this.yard; return p.x > y.x0 - m && p.x < y.x1 + m && p.z > y.z0 - m && p.z < y.z1 + m; }

  hear(pos, loud) {
    if (this.state === 'eat' || this.state === 'hold') return;
    const d = this.pos.distanceTo(pos);
    if (d > 26) return;
    const p = loud / (1 + d * 0.25) * (this.game.data.upgrades.includes('treats') ? 0.85 : 1) / this.player.fs.dogResist;
    if (this.state === 'sleep') { this.disturb += p; if (this.disturb > 30) { this.setState('alert'); this.game.audio.play('growl', this.pos, 0.6); this.target = pos.clone(); } return; }
    if (p > 5 && this.state !== 'chase') { this.target = pos.clone(); if (this.state === 'return' || this.state === 'sniff') this.setState('alert'); }
  }

  canSee() {
    const p = this.player;
    if (p.loc !== this.town || this.game.mode !== 'walk' || p.mode === 'hide') return false;
    const d = this.pos.distanceTo(p.pos);
    if (d > (this.state === 'chase' ? 14 : 9)) return false;
    if (p.pos.y > 2) return false;
    const a = new THREE.Vector3(this.pos.x, 0.6, this.pos.z), b = new THREE.Vector3(p.pos.x, p.pos.y + 0.8, p.pos.z);
    return this.town.world.lineOfSight(a, b);
  }

  onTreat(pos) {
    if (!this.inYard(pos, 2) && this.pos.distanceTo(pos) > 10) return false;
    this.treat = pos.clone();
    this.setState('toTreat');
    this.emote.set('♥?', '#ff8fb0');
    return true;
  }

  update(dt) {
    const p = this.player, g = this.game;
    this.stateT += dt; this.cool -= dt;
    const dP = p.loc === this.town ? this.pos.distanceTo(p.pos) : 999;
    const sees = dP < 16 && this.canSee();
    let moveTo = null, run = false, mode = 'idle';
    switch (this.state) {
      case 'sleep':
        this.disturb = Math.max(0, this.disturb - dt * 4);
        mode = 'sleep';
        if (sees && dP < 3.5 && p.moveState !== 'sneak') this.disturb += dt * 25;
        break;
      case 'alert':
        mode = 'sniff';
        if (this.target) moveTo = this.target;
        if (sees) { this.setState('bark'); g.audio.play('bark', this.pos, 1); }
        else if (this.stateT > 6) this.setState('sniff');
        if (this.target && this.pos.distanceTo(this.target) < 1) this.target = null;
        break;
      case 'sniff':
        mode = 'sniff';
        if (sees) this.setState('bark');
        if (this.stateT > 8) this.setState('return');
        break;
      case 'bark':
        mode = 'bark';
        this.face(p.pos, dt);
        this.barking(dt);
        if (this.stateT > 1.2 && sees && (this.inYard(p.pos, this.chained ? 0 : 1) || dP < this.radius)) this.setState('chase');
        if (!sees && this.stateT > 3) this.setState('alert');
        break;
      case 'chase': {
        run = true; mode = 'walk';
        if (sees) this.lastSeen = p.pos.clone();
        moveTo = this.lastSeen || p.pos;
        this.barking(dt * 0.6);
        // pies nie wychodzi poza ogrodzenie
        if (!this.inYard(p.pos, 0.4) && !this.chained) { if (this.stateT > 2) { this.setState('bark'); } }
        if (dP < (this.big ? 1.0 : 0.85) && this.cool <= 0 && p.loc === this.town && g.mode === 'walk' && p.mode === 'walk') this.bite();
        if (!sees && this.stateT > 4) this.setState('sniff');
        break;
      }
      case 'hold':
        mode = 'bark';
        this.face(p.pos, dt);
        if (!g.dogHold || g.dogHold.dog !== this) { this.cool = 4; this.setState('bark'); }
        break;
      case 'toTreat':
        mode = 'walk'; run = true; moveTo = this.treat;
        if (this.pos.distanceTo(this.treat) < 0.6) { this.setState('eat'); this.eatT = g.data.upgrades.includes('treats') ? 16 : 10; g.audio.play('eat', this.pos, 0.6); }
        break;
      case 'eat':
        mode = 'eat';
        this.eatT -= dt;
        if (this.eatT < 0) { this.setState('happy'); this.friendly = 20; }
        break;
      case 'happy':
        mode = 'happy';
        this.friendly -= dt;
        if (this.friendly < 0) this.setState('return');
        break;
      case 'return':
        mode = 'walk'; moveTo = this.home;
        if (sees && dP < 6) this.setState('bark');
        if (this.pos.distanceTo(this.home) < 0.5) { this.setState('sleep'); this.disturb = 12; this.yaw = Math.atan2(this.house.kennel.front.x - this.house.kennel.x, this.house.kennel.front.z - this.house.kennel.z); }
        break;
    }
    if (this.state !== 'bark' && this.state !== 'chase') this.barkTotal = Math.max(0, this.barkTotal - dt * 0.3);

    // ruch
    let sp = 0;
    if (moveTo) {
      const dx = moveTo.x - this.pos.x, dz = moveTo.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.5) {
        sp = run ? (this.big ? 5.6 : 5.0) : 1.6;
        this.speed = damp(this.speed, sp, 5, dt);
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt);
        this.pos.x += Math.sin(this.yaw) * this.speed * dt;
        this.pos.z += Math.cos(this.yaw) * this.speed * dt;
      } else this.speed = damp(this.speed, 0, 8, dt);
    } else this.speed = damp(this.speed, 0, 8, dt);
    // omijanie przeszkód
    this.town.world.resolve(this.pos, 0.35, 0.8, 0.3);
    // ograniczenia
    if (this.chained) {
      const k = this.house.kennel, dx = this.pos.x - k.x, dz = this.pos.z - k.z, d = Math.hypot(dx, dz);
      if (d > this.radius) { this.pos.x = k.x + dx / d * this.radius; this.pos.z = k.z + dz / d * this.radius; }
    } else {
      const y = this.yard;
      this.pos.x = clamp(this.pos.x, y.x0 + 0.4, y.x1 - 0.4); this.pos.z = clamp(this.pos.z, y.z0 + 0.4, y.z1 - 0.4);
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.rig.update(dt, this.speed, this.speed > 0.3 ? 'walk' : mode);
    this.emote.tick(dt);
    if (this.chain) {
      const k = this.house.kennel, a = this.chainGeo.attributes.position;
      const nx = this.pos.x + Math.sin(this.yaw) * 0.35, nz = this.pos.z + Math.cos(this.yaw) * 0.35;
      const len = Math.hypot(nx - k.x, nz - k.z), sag = Math.max(0, (this.radius - len) * 0.15);
      for (let i = 0; i < 10; i++) { const t = i / 9; a.setXYZ(i, k.x + (nx - k.x) * t, 0.3 + (this.big ? 0.4 : 0.3) * t - Math.sin(t * Math.PI) * sag, k.z + (nz - k.z) * t); }
      a.needsUpdate = true;
    }
  }
  face(t, dt) { this.yaw = dampAngle(this.yaw, Math.atan2(t.x - this.pos.x, t.z - this.pos.z), 8, dt); }
  barking(dt) {
    this.barkT -= dt;
    if (this.barkT < 0) {
      this.barkT = rand(0.45, 0.9);
      this.game.audio.play('bark', this.pos, this.big ? 1.2 : 0.9);
      this.town.emitNoise(this.pos, 0, 'dog');
      this.barkTotal += 1;
      this.house.alert = Math.min(1, (this.house.alert || 0) + 0.06);
      if (this.barkTotal > 14 && !this.reported) { this.reported = true; this.game.police.raise(1, `Sąsiedzi skarżą się na szczekanie psa (${this.house.name})`); }
    }
  }
  bite() {
    const g = this.game;
    this.cool = 3;
    this.setState('hold');
    g.dogGrab(this);
  }
  dispose() { this.town.scene.remove(this.root); if (this.chain) this.town.scene.remove(this.chain); }
}
