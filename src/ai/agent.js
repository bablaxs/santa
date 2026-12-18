// Domownicy (dziecko, rodzic, lunatyk, policjant w domu) – maszyna stanów, pathfinding,
// otwieranie drzwi, pole widzenia z raycastingiem, słuch z tłumieniem przez ściany, pamięć pozycji gracza.
import * as THREE from 'three';
import { createHumanoid, SKINS } from '../gfx/characters.js';
import { createEmote, createAwareBar } from '../gfx/effects.js';
import { clamp, damp, dampAngle, angDiff, rand, pick, chance } from '../core/util.js';

export const STATE_NAMES = {
  sleep: 'Śpi', restless: 'Niespokojny sen', wake: 'Budzi się', listen: 'Nasłuchuje', investigate: 'Sprawdza dźwięk',
  search: 'Przeszukuje', spotted: 'Zauważył Cię!', chase: 'Pościg!', return: 'Wraca do łóżka', drink: 'Idzie po wodę', sleepwalk: 'Lunatykuje', caught: 'Złapał Cię!',
};

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Agent {
  constructor(I, o) {
    this.I = I; this.game = I.game;
    this.kind = o.kind || 'child';
    this.name = o.name || 'Dziecko';
    const look = o.look || {};
    if (this.kind === 'cop') this.rig = createHumanoid({ kind: 'cop', coat: 0x1b2a55, pants: 0x1b2440, skin: pick(SKINS), mustache: chance(0.5), hair: 0x2a1a10 });
    else if (this.kind === 'parent') this.rig = createHumanoid({ kind: 'parent', coat: look.coat ?? 0x5a7ab0, pants: 0x3a4a70, skin: look.skin ?? SKINS[0], hair: 0x4a3020, beard: true, belly: 0.6 });
    else this.rig = createHumanoid({ kind: 'child', coat: look.coat ?? pick([0x7ac0e8, 0xf7a8c8, 0xa8e8a0, 0xffd27a, 0xc8a8f8]), fur: 0xffffff, pants: look.pants ?? 0x4a5a9a, skin: look.skin ?? pick(SKINS), hair: look.hair ?? pick([0x5a3622, 0x2a1a10, 0xe8c070, 0xb05020]), hairStyle: look.hairStyle ?? Math.floor(Math.random() * 3), nightcap: chance(0.35) ? pick([0xc8102e, 0x1d5a3c, 0x2e86ab]) : null, boots: 0xf0e0d0 });
    this.root = this.rig.root;
    I.scene.add(this.root);
    this.emote = createEmote(); this.root.add(this.emote);
    this.emote.position.y = this.kind === 'child' ? 1.75 : 2.25;
    this.bar = createAwareBar(); this.root.add(this.bar);
    this.bar.position.y = this.emote.position.y - 0.35;
    this.pos = new THREE.Vector3().copy(o.pos);
    this.yaw = o.yaw ?? 0;
    this.bed = o.bed || null;       // { sleepPos, sleepYaw, standPos }
    this.sleepDepth = o.sleepDepth ?? 1;
    this.state = o.state || 'sleep';
    this.t = 0; this.stateT = 0;
    this.disturb = 0;               // zakłócenie snu 0..100
    this.aware = 0;                 // wykrycie wzrokiem 0..1
    this.suspicion = 0;             // ogólna czujność 0..1
    this.path = null; this.pi = 0;
    this.target = null;
    this.lastSeen = null; this.lastHeard = null;
    this.searchPts = []; this.checked = new Set();
    this.speed = 0;
    this.eye = this.kind === 'child' ? 1.05 : 1.6;
    this.fov = this.kind === 'cop' ? 1.0 : 0.9; // pół-kąt w radianach
    this.range = this.kind === 'cop' ? 11 : 9;
    this.walkSpeed = this.kind === 'cop' ? 1.9 : this.kind === 'parent' ? 1.5 : 1.25;
    this.runSpeed = this.kind === 'cop' ? 4.7 : this.kind === 'parent' ? 3.9 : 3.6;
    this.phase = 0; this.doorWait = 0;
    this.seenT = 0;
    this.snoreT = rand(1, 3);
    this.mumbleT = 2;
    this.drinkT = o.thirsty ? rand(40, 110) : Infinity;
    this.checking = null;
    this.alarmRaised = false;
    if (this.state === 'sleep' && this.bed) this.layInBed();
    if (this.kind === 'cop') { this.state = 'search'; this.suspicion = 1; }
    if (this.state === 'sleepwalk') { this.rig.eyesClosed = true; }
  }
  get player() { return this.game.player; }

  setState(s) {
    if (this.state === s) return;
    this.state = s; this.stateT = 0; this.path = null;
    const emo = { restless: ['z?', '#b9c1e6'], wake: ['?', '#ffd166'], listen: ['?', '#ffd166'], investigate: ['?', '#ffd166'], search: ['??', '#ffa04a'], spotted: ['!', '#ff4d5e'], chase: ['!', '#ff4d5e'], sleep: ['Zzz', '#9ab0ff'], return: ['', ''], drink: ['', ''], sleepwalk: ['Zzz', '#9ab0ff'] }[s] || ['', ''];
    this.emote.set(emo[0], emo[1]);
    if (s === 'wake') this.game.audio.play('kid_hm', this.pos, 1);
    if (s === 'listen' || s === 'investigate') this.game.audio.play('kid_what', this.pos, 0.8);
  }

  layInBed() {
    const b = this.bed;
    this.pos.copy(b.sleepPos);
    this.yaw = b.sleepYaw;
    this.inBed = true;
    this.rig.eyesClosed = true;
  }

  // ---------------- percepcja ----------------
  hear(pos, loud, src) {
    if (this.state === 'caught') return;
    const d = this.pos.distanceTo(pos);
    const walls = this.I.world.countWalls(this.headPos(_a), pos);
    let p = loud / (1 + d * 0.32) * Math.pow(0.45, walls);
    if (this.I.tvOnNear?.(this.pos)) p *= 0.7;
    if (this.state === 'sleep' || this.state === 'restless') {
      p /= this.sleepDepth;
      if (this.kind === 'cop') return;
      this.disturb += p * 1.4;
      if (p > 4) this.lastHeard = pos.clone();
      return;
    }
    if (this.state === 'sleepwalk') { if (p > 45) { this.wakeUp(); this.lastHeard = pos.clone(); } return; }
    if (p < 5) return;
    this.suspicion = clamp(this.suspicion + p * 0.004, 0, 1);
    if (this.state === 'chase' || this.state === 'spotted') return;
    this.lastHeard = pos.clone();
    if (p > 9 || this.state === 'search' || this.state === 'return' || this.state === 'listen') {
      if (this.state !== 'wake') { this.setState('investigate'); this.target = pos.clone(); }
    }
  }
  headPos(out) { return out.set(this.pos.x, this.pos.y + (this.inBed ? 0.35 : this.eye), this.pos.z); }

  canSee(dt) {
    const p = this.player;
    if (this.state === 'sleep' || this.state === 'restless' || this.state === 'sleepwalk' || this.state === 'wake' && this.stateT < 1) return 0;
    if (p.loc !== this.I) return 0;
    const head = this.headPos(_a);
    const pp = _b.set(p.pos.x, p.pos.y + 1.0, p.pos.z);
    const d = head.distanceTo(pp);
    const light = this.I.lightAt(p.pos);
    let range = (3.0 + this.range * light) * (p.moveState === 'sneak' ? 0.7 : 1) * (p.moveState === 'run' ? 1.25 : 1);
    if (this.game.data.outfit === 'ninja') range *= 0.75;
    if (p.mode === 'hide') {
      const sp = p.hideSpot;
      if (!sp?.exposed) return 0;
      range = 3.2; // wystający brzuch
    }
    if (d > range) return 0;
    const dirYaw = Math.atan2(pp.x - head.x, pp.z - head.z);
    const off = Math.abs(angDiff(this.yaw + (this.headYaw || 0), dirYaw));
    if (off > this.fov && d > 1.1) return 0;
    if (Math.abs(pp.y - head.y) > 2.2) return 0;
    // raycasty do kilku punktów ciała
    let vis = 0;
    for (const h of [0.5, 1.0, 1.55]) {
      pp.set(p.pos.x, p.pos.y + h, p.pos.z);
      if (this.I.world.lineOfSight(head, pp)) vis++;
    }
    if (!vis) return 0;
    return (vis / 3) * clamp(1.4 - d / range, 0.25, 1) * (0.5 + light);
  }

  // ---------------- ruch po ścieżce ----------------
  goTo(target, run = false) {
    if (!this.path || this.pathTarget?.distanceTo(target) > 0.6 || this.repath < 0) {
      const path = this.I.nav.find(this.pos.x, this.pos.y, this.pos.z, target.x, target.y, target.z);
      this.path = path; this.pi = 1; this.pathTarget = target.clone(); this.repath = 1.2;
      if (!path) return 'fail';
    }
    return this.follow(run);
  }
  follow(run) {
    const p = this.path;
    if (!p || this.pi >= p.length) return 'done';
    const wp = p[this.pi];
    const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { this.pi++; return this.pi >= p.length ? 'done' : 'moving'; }
    // drzwi na drodze
    const door = this.I.doorAhead(this.pos, dx / d, dz / d);
    if (door && !door.isOpen()) {
      this.speed = 0;
      this.doorWait += this.dt;
      if (this.doorWait > 0.35) { door.toggle(true, this); this.doorWait = 0; }
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 8, this.dt);
      return 'moving';
    }
    const sp = run ? this.runSpeed : this.walkSpeed;
    this.speed = damp(this.speed, sp, 6, this.dt);
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), run ? 10 : 7, this.dt);
    const step = Math.min(d, this.speed * this.dt);
    this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step;
    this.I.world.resolve(this.pos, 0.22, 1.2, 0.5, (b) => !b.door || !b.enabled);
    const g = this.I.groundAt(this.pos.x, this.pos.z, this.pos.y);
    this.pos.y = damp(this.pos.y, g, 20, this.dt);
    return 'moving';
  }
  face(target, dt, k = 6) { this.yaw = dampAngle(this.yaw, Math.atan2(target.x - this.pos.x, target.z - this.pos.z), k, dt); }

  wakeUp() {
    this.inBed = false; this.rig.eyesClosed = false;
    this.root.rotation.set(0, this.yaw, 0);
    if (this.bed) this.pos.copy(this.bed.standPos);
    this.setState('wake');
  }

  alarm(reason) {
    if (this.alarmRaised) return;
    this.alarmRaised = true;
    this.I.raiseAlarm(this, reason);
  }

  // ---------------- AKTUALIZACJA ----------------
  update(dt) {
    this.dt = dt; this.t += dt; this.stateT += dt; this.repath = (this.repath ?? 0) - dt;
    const p = this.player;
    this.speed = this.path ? this.speed : damp(this.speed, 0, 8, dt);
    let anim = 'idle';
    this.headYaw = damp(this.headYaw || 0, 0, 3, dt);
    const chill = this.game.data.buffs.chill > 0 ? 0.7 : 1;

    // widzenie
    const vis = this.canSee(dt);
    if (vis > 0) {
      const rate = (this.state === 'chase' || this.state === 'search' ? 2.8 : 1.5) * vis * chill * (this.kind === 'cop' ? 1.6 : 1);
      this.aware = clamp(this.aware + rate * dt, 0, 1);
      this.lastSeen = p.pos.clone();
      this.seenT = 0;
      if (this.aware > 0.3 && this.state !== 'chase' && this.state !== 'spotted') { this.setState('investigate'); this.target = p.pos.clone(); }
      if (this.aware >= 1 && this.state !== 'chase' && this.state !== 'spotted') { this.setState('spotted'); this.game.onSpotted(this); }
    } else {
      this.seenT += dt;
      this.aware = clamp(this.aware - dt * (this.state === 'chase' ? 0.12 : 0.25), 0, 1);
    }

    switch (this.state) {
      case 'sleep': {
        this.disturb = Math.max(0, this.disturb - dt * 5);
        this.snoreT -= dt;
        if (this.snoreT < 0) { this.snoreT = rand(2.6, 3.6); this.game.audio.play('snore', this.pos, this.kind === 'parent' ? 1.4 : 0.8); }
        if (this.disturb > 35) { this.setState('restless'); this.game.audio.play('kid_hm', this.pos, 0.6); }
        this.drinkT -= dt;
        if (this.drinkT < 0 && this.kind === 'child') { this.drinkT = Infinity; this.wakeUp(); this.setState('drink'); this.target = this.I.kitchenPoint(); }
        anim = 'lie';
        break;
      }
      case 'restless': {
        this.disturb = Math.max(0, this.disturb - dt * 3.5);
        this.mumbleT -= dt;
        if (this.mumbleT < 0) { this.mumbleT = rand(1.5, 3); this.game.audio.play('kid_hm', this.pos, 0.5); }
        if (this.disturb > 78) { this.wakeUp(); this.suspicion = 0.4; }
        else if (this.disturb < 10 && this.stateT > 6) this.setState('sleep');
        anim = 'lie';
        break;
      }
      case 'wake': {
        anim = this.stateT < 1.4 ? 'sleepSitUp' : 'idle';
        if (this.stateT > 2.2) { this.setState('listen'); }
        break;
      }
      case 'listen': {
        anim = 'idle';
        this.headYaw = Math.sin(this.stateT * 1.7) * 0.9;
        if (this.stateT > 3) {
          if (this.lastHeard) { this.target = this.lastHeard.clone(); this.lastHeard = null; this.setState('investigate'); }
          else if (this.suspicion > 0.35) this.startSearch(this.pos);
          else this.setState('return');
        }
        break;
      }
      case 'investigate': {
        const r = this.goTo(this.target, this.aware > 0.6 || this.kind === 'cop');
        anim = this.speed > 2.5 ? 'run' : this.speed > 0.2 ? 'walk' : 'idle';
        if (r === 'done' || r === 'fail' || this.pos.distanceTo(this.target) < 0.8) { this.startSearch(this.target); }
        break;
      }
      case 'search': {
        anim = this.updateSearch(dt);
        break;
      }
      case 'spotted': {
        anim = 'scared';
        this.face(p.pos, dt, 10);
        if (this.stateT < 0.05) { this.game.audio.play('gasp', this.pos, 1); this.game.cam.shake(0.08); }
        if (this.stateT > 0.8) { this.setState('chase'); this.game.audio.play(this.kind === 'child' ? 'scream' : 'oof', this.pos, 1); }
        break;
      }
      case 'chase': {
        if (this.seenT < 0.3 || p.mode !== 'hide') this.target = (this.seenT < 0.4 ? p.pos : this.lastSeen || p.pos).clone();
        const r = this.goTo(this.target, true);
        anim = this.speed > 2.5 ? 'run' : 'walk';
        this.shoutT = (this.shoutT || 0) - dt;
        if (this.shoutT < 0) { this.shoutT = 2.2; this.game.audio.play(this.kind === 'cop' ? 'whistle' : 'scream', this.pos, 0.7); this.I.emitNoise(this.pos, 50, 'npc'); }
        // złapanie gracza
        this.catchCool = (this.catchCool || 0) - dt;
        if (p.loc === this.I && p.mode !== 'hide' && this.catchCool <= 0 && this.pos.distanceTo(p.pos) < 0.85 && Math.abs(this.pos.y - p.pos.y) < 1) this.catchPlayer();
        if (this.stateT > 5 && this.seenT < 0.5 && this.kind !== 'cop') this.alarm('call');
        if (this.seenT > 3 || r === 'fail') { this.lastSeen && (this.target = this.lastSeen.clone()); this.startSearch(this.lastSeen || this.pos); }
        break;
      }
      case 'return': {
        if (this.kind === 'cop') { this.startSearch(this.pos); break; }
        if (!this.bed) { this.setState('search'); break; }
        const r = this.goTo(this.bed.standPos, false);
        anim = this.speed > 0.2 ? 'walk' : 'idle';
        if (r === 'done' || this.pos.distanceTo(this.bed.standPos) < 0.6) {
          this.layInBed();
          this.sleepDepth *= 0.85; // następnym razem łatwiej się budzi
          this.disturb = 20; this.aware = 0; this.suspicion *= 0.5;
          this.setState('sleep');
        }
        break;
      }
      case 'drink': {
        const r = this.goTo(this.target, false);
        anim = this.speed > 0.2 ? 'walk' : 'idle';
        if (r === 'done' || r === 'fail') { if (!this.drinkDone) { this.drinkDone = this.t; this.game.audio.play('slurp', this.pos, 0.6); } if (this.t - this.drinkDone > 3) { this.drinkDone = 0; this.setState('return'); } }
        break;
      }
      case 'sleepwalk': {
        this.rig.eyesClosed = true;
        if (!this.target || this.stateT > 14) { this.target = this.I.nav.randomPoint(this.I.nav.floorOf(this.pos.y)); this.stateT = 0; this.path = null; }
        const r = this.goTo(this.target, false);
        if (r === 'done' || r === 'fail') this.target = null;
        anim = 'walk';
        this.walkSpeed = 0.7;
        if (p.loc === this.I && p.mode !== 'hide' && this.pos.distanceTo(p.pos) < 0.8) { this.walkSpeed = 1.25; this.rig.eyesClosed = false; this.aware = 1; this.setState('spotted'); this.game.ui.toast('Lunatyk wpadł na Ciebie i się obudził!', 'bad'); }
        break;
      }
      case 'caught': {
        anim = 'cheer';
        if (this.stateT > 2) this.setState('chase');
        break;
      }
    }

    // wizualizacja
    this.emote.tick(dt);
    const showBar = this.aware > 0.02 && this.state !== 'chase';
    this.bar.set(showBar ? this.aware : (this.state === 'restless' || this.state === 'sleep') && this.disturb > 5 ? this.disturb / 78 : 0, this.state === 'restless' || this.state === 'sleep' ? '#9ab0ff' : '#ffd166');
    const rig = this.rig;
    rig.anim.params.phase = (this.phase += this.speed * dt * 3.4);
    rig.anim.params.moving = clamp(this.speed, 0, 1);
    rig.anim.play(anim, 8);
    rig.anim.overlay.lookYaw = this.headYaw;
    this.root.position.copy(this.pos);
    if (this.inBed) {
      this.root.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
      this.root.rotation.y = this.yaw;
      if (this.state === 'restless') this.root.rotation.z = Math.sin(this.t * 2.5) * 0.25;
      this.root.position.y = this.pos.y + 0.05;
    } else {
      this.root.rotation.set(0, this.yaw, 0);
    }
    if (this.state === 'sleepwalk') { rig.armL.rotation.x = -1.5; rig.armR.rotation.x = -1.5; }
    rig.update(dt, 0, 0);
  }

  startSearch(center) {
    this.setState('search');
    this.searchCenter = center ? center.clone() : this.pos.clone();
    this.searchPts = this.I.searchPointsNear(this.searchCenter, this.kind === 'cop' ? 6 : 4);
    this.searchDur = this.kind === 'cop' ? 40 : 18 + this.suspicion * 14;
    this.checking = null;
  }
  updateSearch(dt) {
    const p = this.player;
    if (this.stateT > this.searchDur && !this.checking) { this.setState('return'); return 'idle'; }
    if (this.checking) {
      const c = this.checking;
      if (c.phase === 'go') {
        const r = this.goTo(c.spot.checkFrom, false);
        if (r === 'done' || r === 'fail' || this.pos.distanceTo(c.spot.checkFrom) < 0.5) { c.phase = 'look'; c.t = 0; this.I.onSpotCheck(this, c.spot, true); }
        return this.speed > 0.2 ? 'walk' : 'idle';
      }
      // napięcie: dziecko stoi przed kryjówką
      c.t += dt;
      this.face(c.spot.at, dt, 6);
      c.spot.peek?.(Math.min(0.9, c.t));
      if (c.t > c.dur) {
        const here = p.mode === 'hide' && p.hideSpot === c.spot;
        let found = false;
        if (here) {
          const chanceFound = 0.3 + this.suspicion * 0.4 + (c.spot.exposed ? 0.5 : 0) + (this.kind === 'cop' ? 0.25 : 0) - (p.noise < 3 ? 0.1 : 0);
          found = Math.random() < chanceFound;
        }
        c.spot.peek?.(0);
        this.I.onSpotCheck(this, c.spot, false);
        this.checking = null;
        if (found) {
          this.game.ui.toast(c.spot.exposed ? 'Brzuch Cię zdradził!' : 'Znalazł Cię!', 'bad');
          this.aware = 1; this.lastSeen = p.pos.clone();
          this.game.player.exitHide();
          this.setState('spotted'); this.game.onSpotted(this);
        } else if (here) this.game.ui.toast('Uff… nie zauważył.', 'gold');
      }
      return 'idle';
    }
    // wybór kolejnego punktu
    if (!this.target || this.arrived) {
      this.arrived = false;
      const spots = this.I.hideSpotsNear(this.searchCenter, 5).filter((s) => !this.checked.has(s));
      const checkProb = 0.35 + this.suspicion * 0.4 + (this.kind === 'cop' ? 0.3 : 0);
      if (spots.length && Math.random() < checkProb) {
        // preferuj kryjówkę gracza, jeśli coś słyszał w pobliżu
        let s = pick(spots);
        if (p.mode === 'hide' && spots.includes(p.hideSpot) && Math.random() < 0.35 + this.suspicion * 0.3) s = p.hideSpot;
        this.checked.add(s);
        this.checking = { spot: s, phase: 'go', t: 0, dur: rand(1.6, 2.8) };
        this.path = null;
        return 'idle';
      }
      this.target = this.searchPts.length ? this.searchPts.splice(Math.floor(Math.random() * this.searchPts.length), 1)[0] : this.I.nav.randomPoint(this.I.nav.floorOf(this.pos.y));
      this.lookT = 0;
      this.path = null;
    }
    if (this.lookT > 0) {
      this.lookT -= dt;
      this.headYaw = Math.sin(this.t * 1.8) * 1.0;
      if (this.lookT <= 0) this.arrived = true;
      return 'idle';
    }
    const r = this.goTo(this.target, this.kind === 'cop');
    if (r === 'done' || r === 'fail') { this.lookT = rand(1.2, 2.4); this.target = this.target || this.pos.clone(); }
    return this.speed > 2.5 ? 'run' : this.speed > 0.2 ? 'walk' : 'idle';
  }

  catchPlayer() {
    const g = this.game;
    if (this.kind === 'cop') { g.arrest('Policjant złapał Mikołaja w domu!'); return; }
    if (g.player.mode === 'stunned') return;
    g.data.stats.caughtByKids++;
    g.ui.toast(this.kind === 'parent' ? 'Tata złapał Cię za brodę! ALARM!' : 'Dziecko złapało Cię za nogę! ALARM!', 'bad');
    g.audio.play('scream', this.pos, 1);
    g.player.stunT = 1.4; g.player.mode = 'stunned';
    g.cam.shake(0.3);
    this.alarm('caught');
    this.catchCool = 5;
    this.setState('caught');
  }

  dispose() { this.I.scene.remove(this.root); }
}
