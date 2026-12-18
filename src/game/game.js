// Główny orkiestrator gry: stany, pętla, przejścia między lokacjami, interakcje, ekonomia, zapis.
import * as THREE from 'three';
import { Renderer } from '../core/renderer.js';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { Save } from '../core/save.js';
import { UI } from '../ui/ui.js';
import { ChimneyGame, StuckGame, PickpocketGame, MashGame } from '../ui/minigames.js';
import { Town } from '../world/town.js';
import { HouseInterior } from '../world/interior.js';
import { Restaurant } from '../world/restaurant.js';
import { Prison } from '../world/prison.js';
import { SPECIAL } from '../world/housedata.js';
import { Player } from './player.js';
import { Sleigh } from './flight.js';
import { CameraRig } from './camera.js';
import { Projectiles } from './projectiles.js';
import { menuBackground, introCinematic } from './intro.js';
import { Dog } from '../ai/dog.js';
import { PoliceManager } from '../ai/police.js';
import { TouchControls, isTouch } from '../ui/touch.js';
import { LOOT, RARITY_COLOR, FOOD, BUFFS, UPGRADES, OUTFITS, DISTRICTS, ACHIEVEMENTS, freshSave, fatLevel, FAT_NAMES, levelFromXp, XP_LEVELS } from './economy.js';
import { clamp, damp, lerp, formatMoney, angDiff, dampAngle, pick, rand, easeInOut } from '../core/util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const NIGHT_MIN = 480;           // 22:00 → 06:00
const NIGHT_SPEED = NIGHT_MIN / (26 * 60); // ~26 minut realnych na noc

export class Game {
  constructor() {
    this.time = 0;
    this.settings = Save.settings();
    this.r = new Renderer(document.body);
    this.r.setQuality(this.settings.quality);
    this.q = this.r.q;
    this.input = new Input(this.r.renderer.domElement);
    this.audio = new Audio();
    this.cam = new CameraRig(this.r.camera);
    this.ui = new UI(this);
    this.data = freshSave();
    this.state = 'boot';
    this.mode = 'menu';
    this.minigame = null; this.cine = null;
    this.hold = null;
    this.pauseInput = false;
    this.applySettings(this.settings, true);
    window.__game = this;
  }

  // ---------------- uruchomienie ----------------
  async boot() {
    if (isTouch()) { try { this.touch = new TouchControls(this); } catch (e) { console.error(e); } }
    await document.fonts?.ready?.catch?.(() => {});
    this.player = new Player(this);
    this.town = new Town(this);
    this.sleigh = new Sleigh(this);
    this.sleigh.attach(this.town.scene);
    this.sleigh.seat(this.player);
    this.police = new PoliceManager(this, this.town);
    this.proj = new Projectiles(this);
    this.dogs = this.town.houses.filter((h) => h.dog && h.kennel).map((h) => new Dog(this.town, h));
    this.town.agents = this.dogs;
    this.town.onTreat = (pos) => {
      const d = this.dogs.filter((x) => x.pos.distanceTo(pos) < 14).sort((a, b) => a.pos.distanceTo(pos) - b.pos.distanceTo(pos))[0];
      if (d && d.onTreat(pos)) { this.data.stats.dogsDistracted++; this.unlock('dog'); this.ui.toast(`${d.name} biegnie do kiełbaski!`, 'gold'); }
    };
    this.setupTownInteractions();
    this.loc = this.town;
    this.r.setScene(this.town.scene);
    document.getElementById('loading')?.remove();
    this.toMenu(true);
    this.last = performance.now();
    this.r.renderer.domElement.addEventListener('click', () => { if (this.state === 'play' && !this.ui.screenOpen && !this.pauseInput) this.input.lock(); this.audio.init(); });
    addEventListener('keydown', (e) => {
      if (e.code === 'F11') { e.preventDefault(); this.toggleFullscreen(); }
      if (e.code === 'Escape' && this.state === 'play' && !this.minigame && !this.ui.screenOpen) this.pause();
      if (e.code === 'KeyM') { this.muted = !this.muted; this.applySettings(this.settings, true); this.ui.toast(this.muted ? '🔇 Dźwięk wyciszony' : '🔊 Dźwięk włączony'); }
    });
    addEventListener('beforeunload', () => { if (this.state === 'play' || this.state === 'paused') this.save(); });
    requestAnimationFrame((t) => this.frame(t));
  }

  applySettings(s, quiet) {
    const qChanged = this.settings.quality !== s.quality;
    this.settings = s;
    Save.writeSettings(s);
    this.input.sensitivity = s.sensitivity; this.input.invertY = s.invertY;
    this.cam.fovBase = s.fov; this.cam.shakeOn = s.shake;
    this.audio.setVolumes({ master: this.muted ? 0 : s.master, music: s.music, sfx: s.sfx });
    this.ui.fps.classList.toggle('hidden', !s.showFps);
    if (qChanged && !quiet) { this.r.setQuality(s.quality); this.q = this.r.q; this.ui.toast('Zmieniono jakość grafiki. Część zmian (cienie, śnieg) w pełni po ponownym uruchomieniu.'); }
  }
  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  loadSaveData() { return Save.load(); }
  resetSave() { Save.clear(); this.ui.toast('Zapis usunięty.'); if (this.state === 'menu') this.toMenu(); }
  screenOpen() { return this.ui.screenOpen; }

  // ---------------- menu / start ----------------
  toMenu(first) {
    if (this.state === 'play' || this.state === 'paused') this.save();
    this.ui.closeScreen(); this.ui.showHud(false); this.ui.setPrompt(null); this.ui.setLabels([]); this.ui.letterbox(false); this.ui.subtitle('');
    this.endMinigame(true);
    this.cine = null;
    this.state = 'menu'; this.mode = 'menu';
    this.input.unlock();
    if (this.loc !== this.town) this.switchLoc(this.town);
    this.police?.clear();
    if (!this.sleigh.santaSeated) { this.player.loc?.scene.remove(this.player.root); this.sleigh.seat(this.player); }
    this.data = Save.load() || freshSave();
    this.player.refreshLook();
    this.audio.setMood('menu');
    this.ui.showMenu(Save.has());
    this.ui.fade(0, first ? 1200 : 500);
  }
  newGame() {
    this.ui.hideMenu();
    this.data = freshSave();
    Save.write(this.data);
    this.startPlay(true);
  }
  continueGame() {
    const d = Save.load();
    if (!d) return;
    this.ui.hideMenu();
    this.data = d;
    this.startPlay(!d.introSeen);
  }
  async startPlay(intro) {
    this.audio.init();
    this.state = 'play';
    this.player.refreshLook();
    this.night = { robbedTonight: [] };
    this.data.time ??= 0;
    this.input.lock();
    if (this.data.prison) {
      await this.ui.fade(1, 400);
      this.enterPrison(true);
      this.ui.showHud(true);
      this.ui.fade(0, 600);
      return;
    }
    if (intro) {
      this.mode = 'cine';
      this.ui.letterbox(true); this.ui.skip.classList.remove('hidden');
      this.runCine(introCinematic(this), () => { this.data.introSeen = true; this.ui.letterbox(false); this.ui.skip.classList.add('hidden'); this.beginFlight(); });
    } else this.beginFlight(true);
  }
  beginFlight(fromSave) {
    const s = this.sleigh, h0 = this.town.houses[0];
    if (fromSave && this.data.lastPos) { s.pos.set(this.data.lastPos.x, Math.max(20, this.data.lastPos.y), this.data.lastPos.z); s.heading = this.data.lastPos.h || 0; }
    else { s.pos.set(h0.cx + 20, h0.ridge + 16, h0.cz + 20); s.heading = Math.PI * 1.25; }
    if (!s.santaSeated) { this.player.loc?.scene.remove(this.player.root); s.seat(this.player); }
    s.state = 'fly'; s.speed = 6;
    this.cam.yaw = s.heading; this.cam.pitch = 0.42;
    this.mode = 'fly';
    this.ui.showHud(true);
    this.audio.setMood('calm');
    if (!this.data.tutFly) { this.data.tutFly = 1; setTimeout(() => this.ui.toast('🛷 Leć nad dom, zniż się i wciśnij <b>E</b>, by wylądować na dachu.', '', 6), 600); }
  }

  // Pomocnik testowy: symulacja bez renderowania
  sim(sec, dt = 1 / 30) { for (let t = 0; t < sec; t += dt) { this.time += dt; this.step(dt); this.input.endFrame(); } }

  // ---------------- pętla ----------------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.max(0, Math.min(0.05, raw));
    this.time += dt;
    this.fpsAcc = (this.fpsAcc || 0) * 0.95 + (raw > 0 ? 1 / raw : 60) * 0.05;
    if (this.settings.showFps && Math.floor(this.time * 4) !== this._ft) { this._ft = Math.floor(this.time * 4); this.ui.fps.textContent = Math.round(this.fpsAcc) + ' FPS'; }
    try { this.step(dt); this.touch?.update(); } catch (e) { console.error(e); }
    this.r.render(this.time);
    this.input.endFrame();
  }

  step(dt) {
    const inp = this.input;
    if (this.state === 'menu') {
      menuBackground(this, dt);
      this.town.update(dt, this.time, this.r.camera.position);
      this.cam.apply(dt, this.time);
      this.audio.updateMusic(0);
      return;
    }
    if (this.state === 'paused') return;
    this.data.stats.playTime += dt;
    // bufory
    for (const k in this.data.buffs) { this.data.buffs[k] -= dt; if (this.data.buffs[k] <= 0) delete this.data.buffs[k]; }

    // minigra
    if (this.minigame) {
      const r = this.minigame.g.update(dt, inp);
      if (r) { const cb = this.minigame.cb; this.endMinigame(); cb(r); }
    }
    const blocked = !!this.minigame || this.ui.screenOpen || this.pauseInput;
    if (!blocked) this.cam.mouse(inp.consumeMouse(), this.mode === 'fly' ? -0.35 : -0.5, 1.25); else inp.consumeMouse();
    this.player.enabled = !blocked;

    if (this.mode === 'cine' && this.cine) this.updateCine(dt);
    else if (this.mode === 'fly') this.updateFly(dt, blocked);
    else if (this.mode === 'sleigh') { this.sleigh.updatePath(dt); this.cam.chase(dt, this.sleigh.pos, this.sleigh.heading, 0, this.town.world, { dist: 9 }); }
    else if (this.mode === 'walk') this.updateWalk(dt, blocked);

    // świat
    const loc = this.loc;
    if (loc === this.town) {
      this.town.update(dt, this.time, this.r.camera.position);
      for (const d of this.dogs) if (d.pos.distanceTo(this.cam.pos) < 70) d.update(dt);
      if (this.sleigh.state === 'parked' && !this.sleigh.santaSeated) this.sleigh.apply(dt, 'parked');
    } else loc.update(dt, this.time);
    this.police.update(dt);
    this.proj.update(dt);
    // noc
    if (!this.data.prison && this.mode !== 'cine' && !blocked) {
      this.data.time += dt * NIGHT_SPEED;
      if (this.data.time > NIGHT_MIN - 30 && !this.dawnWarned) { this.dawnWarned = true; this.ui.toast('🌅 Za pół godziny świt! Wracaj do kryjówki ze łupami.', 'bad', 5); }
      if (this.data.time >= NIGHT_MIN) this.dawn();
    }
    // kamera i dźwięk
    this.cam.apply(dt, this.time);
    _v.set(0, 0, -1).applyQuaternion(this.r.camera.quaternion);
    this.audio.setListener(this.r.camera.position, _v);
    const threat = this.loc.threat ?? (this.police.stars > 0 ? 0.6 : 0);
    this.audio.updateMusic(threat);
    if (this.police.stars > 0 && this.loc === this.town && this.mode !== 'cine') this.audio.setMood(this.police.unseen < 4 ? 'chase' : 'tension');
    else if (this.loc === this.town && this.mode !== 'cine' && !this.dogHold) this.audio.setMood('calm');
    // efekty ekranu
    const gu = this.r.grade.uniforms;
    gu.uDanger.value = damp(gu.uDanger.value, clamp(threat, 0, 1) * (this.mode === 'walk' ? 1 : 0.4), 3, dt);
    if (this.mode !== 'cine') gu.uHide.value = damp(gu.uHide.value, this.player.mode === 'hide' ? 1 : 0, 5, dt);
    this.updateHud(dt);
    // autozapis
    this.saveT = (this.saveT || 0) + dt;
    if (this.saveT > 45 && this.mode !== 'cine' && !this.minigame) { this.saveT = 0; this.save(); }
  }

  // ---------------- lot ----------------
  updateFly(dt, blocked) {
    const s = this.sleigh, inp = this.input;
    s.fly(dt, blocked ? { axis: () => ({ x: 0, y: 0 }), key: () => false, sprint: false, crouch: false } : inp, this.cam, this.town);
    this.cam.chase(dt, s.pos, s.heading, s.speed, this.town.world, { roll: s.bank * 0.35 });
    this.player.rig.anim.play('drive', 10);
    this.player.rig.update(dt, 0, 0);
    // cel lądowania
    const h = this.town.houseUnder(s.pos.x, s.pos.z, 3);
    const ground = this.town.world.groundAt(s.pos.x, s.pos.z, 999, 0, 0);
    this.landTarget = null;
    if (h && s.pos.y < h.ridge + 14) {
      const lock = this.houseLock(h);
      this.landTarget = { kind: 'roof', h, lock };
      this.ui.setPrompt({ key: 'E', text: lock ? lock : `Wyląduj na dachu: ${h.name}`, disabled: !!lock });
    } else if (s.pos.y - ground < 14) {
      this.landTarget = { kind: 'ground' };
      this.ui.setPrompt({ key: 'E', text: 'Wyląduj na ulicy' });
    } else this.ui.setPrompt(null);
    if (!blocked && inp.tap('KeyE') && this.landTarget && !this.landTarget.lock) this.land(this.landTarget);
  }
  houseLock(h) {
    const lvl = levelFromXp(this.data.xp), dist = DISTRICTS[h.district];
    if (lvl < dist.level) return `🔒 ${dist.name} – od poziomu ${dist.level}`;
    if (this.night.robbedTonight.includes(h.id)) return '✔ Już okradziony tej nocy';
    return null;
  }
  land(t) {
    const s = this.sleigh;
    this.ui.setPrompt(null);
    this.mode = 'sleigh';
    if (t.kind === 'roof') {
      const h = t.h;
      s.startPath(new THREE.Vector3(h.park.x, h.park.y, h.park.z), h.park.ry, 2.4, 'landing', () => {
        s.state = 'parked';
        this.parkedOn = h;
        const rs = h.roofStand;
        s.unseat(this.player, this.town);
        const y = this.town.groundAt(rs.x, rs.z, h.ridge + 2);
        this.player.attach(this.town, rs.x, y, rs.z, h.park.ry);
        this.mode = 'walk';
        this.audio.play('thud', this.player.pos, 0.6);
        this.player.makeNoise(15);
        if (!this.data.tutRoof) { this.data.tutRoof = 1; this.ui.toast('Podejdź do komina i wciśnij <b>E</b>. Uważaj na krawędź dachu!', '', 5); }
      });
    } else {
      const g = this.town.world.groundAt(s.pos.x, s.pos.z, 999, 0, 0);
      const to = new THREE.Vector3(s.pos.x + Math.sin(s.heading) * 8, g + 0.05, s.pos.z + Math.cos(s.heading) * 8);
      to.y = this.town.world.groundAt(to.x, to.z, 999, 0, 0) + 0.05;
      s.startPath(to, s.heading, 2.0, 'landing', () => {
        s.state = 'parked'; this.parkedOn = null;
        s.unseat(this.player, this.town);
        const side = new THREE.Vector3(Math.cos(s.heading) * 2, 0, -Math.sin(s.heading) * 2);
        const p = s.pos.clone().add(side);
        this.player.attach(this.town, p.x, this.town.groundAt(p.x, p.z, p.y + 2), p.z, s.heading);
        this.mode = 'walk';
      });
    }
  }
  boardSleigh() {
    const s = this.sleigh, p = this.player;
    this.mode = 'sleigh';
    p.loc.scene.remove(p.root);
    s.seat(p);
    this.audio.play('bells', s.pos, 1); this.audio.play('hohoho', s.pos, 0.6);
    s.startPath(s.pos.clone().add(new THREE.Vector3(Math.sin(s.heading) * 10, 9, Math.cos(s.heading) * 10)), s.heading, 1.8, 'takeoff', () => { s.state = 'fly'; this.mode = 'fly'; s.speed = 8; this.cam.yaw = s.heading; });
    // zabezpieczenie łupu: wyjście z sanią = obława słabnie
  }
  whistle() {
    const s = this.sleigh, p = this.player;
    if (p.loc !== this.town) { this.ui.toast('Sanie nie wejdą do środka. Wyjdź na zewnątrz.'); return; }
    this.audio.play('whistle', p.pos, 1);
    p.makeNoise(30);
    if (s.pos.distanceTo(p.pos) < 6) { this.ui.toast('Sanie są obok.'); return; }
    this.ui.toast('🎵 Fiuuu! Renifery lecą do Ciebie.');
    // miejsce postoju: dach (jeśli stoimy na dachu) lub ziemia obok
    const h = this.town.houseUnder(p.pos.x, p.pos.z, 0.5);
    let to, hd;
    if (h && p.pos.y > h.top) { to = new THREE.Vector3(h.park.x, h.park.y, h.park.z); hd = h.park.ry; this.parkedOn = h; }
    else {
      let best = null;
      for (let a = 0; a < 8; a++) {
        const x = p.pos.x + Math.cos(a * 0.785) * 4, z = p.pos.z + Math.sin(a * 0.785) * 4;
        const g = this.town.world.groundAt(x, z, 999, 0, 0);
        if (g < 0.5) { best = new THREE.Vector3(x, g + 0.05, z); break; }
      }
      to = best || p.pos.clone().add(new THREE.Vector3(3, 0, 0)); hd = Math.atan2(p.pos.x - to.x, p.pos.z - to.z) + Math.PI / 2; this.parkedOn = null;
    }
    s.startPath(to, hd, clamp(s.pos.distanceTo(to) / 12, 2.5, 7), 'auto', () => { s.state = 'parked'; this.ui.toast('Sanie czekają. Wsiądź (E).', 'gold'); });
    s.state = 'auto';
  }

  // ---------------- chodzenie ----------------
  updateWalk(dt, blocked) {
    const p = this.player, inp = this.input, loc = this.loc;
    const sleighMoving = this.sleigh.anim && this.sleigh.state === 'auto';
    if (sleighMoving) this.sleigh.updatePath(dt);
    if (this.dogHold) this.updateDogHold(dt);
    p.update(dt, inp, this.cam.yaw);
    const interior = loc !== this.town;
    const hid = p.mode === 'hide';
    this.cam.orbit(dt, p.pos, loc.world, { dist: hid ? 2.3 : interior ? 3.1 + p.fat * 0.08 : 4.6 + p.fat * 0.1, height: hid ? 0.9 : 1.45 + p.fat * 0.02, side: interior ? 0.35 : 0.45 });
    // spadanie z dachu – twarde lądowanie obsługuje fizyka
    if (blocked) { this.ui.setPrompt(null); return; }
    // interakcje
    let best = null, bd = 1e9;
    if (p.mode === 'walk' || p.mode === 'hide') {
      for (const it of loc.interactables) {
        if (!it.enabled()) continue;
        let d;
        if (it.near) { d = it.near(p.pos); if (d === false || d == null) continue; }
        else { const dy = it.pos.y - (p.pos.y + 0.9); if (Math.abs(dy) > 1.6) continue; d = Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z) + Math.abs(dy) * 0.25; if (d > it.radius) continue; }
        if (p.mode === 'hide' && !it.whileHidden) continue;
        if (d < bd) { bd = d; best = it; }
      }
    }
    // kryjówki (F)
    let hideSpot = null;
    if (loc.hides && p.mode === 'walk') {
      let hb = 1.5;
      for (const h of loc.hides) { if (h.disabled) continue; const d = h.at.distanceTo(p.pos); if (d < hb && Math.abs(h.at.y - p.pos.y) < 0.8) { hb = d; hideSpot = h; } }
    }
    this.focus = best;
    const label = best ? (typeof best.label === 'function' ? best.label() : best.label) : null;
    if (this.hold && (this.hold.it !== best || !inp.key('KeyE') || p.mode !== 'walk')) { this.hold = null; }
    if (best && p.mode === 'walk') {
      if (best.hold) {
        const need = best.hold * (this.data.upgrades.includes('gloves') ? 0.6 : 1) * (1 + p.fat * 0.03);
        if (inp.key('KeyE')) {
          if (!this.hold) { this.hold = { it: best, t: 0 }; p.rig.anim.play('pick', 8); }
          this.hold.t += dt;
          p.vel.multiplyScalar(0.8);
          if (this.hold.t >= need) { this.hold = null; best.action(); }
        }
        this.ui.setPrompt({ key: 'E', text: label, hold: this.hold ? this.hold.t / need : 0.001 });
      } else {
        this.ui.setPrompt({ key: 'E', text: label });
        if (inp.tap('KeyE')) best.action();
      }
    } else if (hideSpot) {
      const fat = p.fat;
      const can = fat <= hideSpot.exposeFat;
      this.ui.setPrompt({ key: 'F', text: can ? `Schowaj się: ${hideSpot.name}${fat > hideSpot.maxFat ? ' (brzuch wystaje!)' : ''}` : `${hideSpot.name} – za duży brzuch!`, disabled: !can });
    } else if (hid) {
      this.ui.setPrompt({ key: 'F', text: `Wyjdź z kryjówki${p.hideSpot.exposed ? ' · ⚠ brzuch wystaje' : ''}` });
    } else this.ui.setPrompt(null);
    // F – chowanie
    if (inp.tap('KeyF')) {
      if (hid) { p.exitHide(); this.loc.hideSpots?.forEach?.(() => {}); }
      else if (hideSpot) {
        if (p.fat > hideSpot.exposeFat) { this.ui.toast('Brzuch się nie mieści! Za mało miejsca.', 'bad'); this.audio.play('oof', p.pos, 0.6); }
        else {
          hideSpot.exposed = p.fat > hideSpot.maxFat;
          p.enterHide(hideSpot);
          if (hideSpot.exposed) this.ui.toast('Schowany… ale brzuch wystaje! Łatwiej Cię zauważyć.', 'bad', 3);
        }
      }
    }
    if (p.mode !== 'walk') return;
    // Q – rzut
    if (inp.tap('KeyQ')) this.throwItem();
    if (this.loc === this.town && (inp.tap('KeyV') || (inp.mouseClicked && inp.locked))) this.shoot();
    if (inp.tap('KeyR')) this.whistle();
    if (inp.tap('KeyG')) this.useDust();
    if (inp.tap('KeyH')) this.useGlobe();
    if (inp.tap('Tab')) this.showSack();
  }
  // Pistolet: ogłusza policjantów w mieście
  shoot() {
    const p = this.player, it = this.data.items;
    if (it.ammo === undefined) it.ammo = 12;
    if ((this.shotCool || 0) > this.time) return;
    if (!(it.ammo > 0)) { this.ui.toast('🔫 Brak amunicji! Kup magazynek w Lombardzie.', 'bad'); this.audio.play('switch', p.pos, 0.6); this.shotCool = this.time + 0.4; return; }
    it.ammo--; this.shotCool = this.time + 0.32;
    p.yaw = this.cam.yaw;
    p.play({ dur: 0.3, pose: 'punch' });
    this.showGun(1.6);
    const from = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 0.6, 1.35, Math.cos(p.yaw) * 0.6));
    const dir = new THREE.Vector3(Math.sin(this.cam.yaw), -Math.sin(this.cam.pitch) * 0.25, Math.cos(this.cam.yaw)).normalize();
    // cel: najbliższy policjant w stożku celowania
    let best = null, bs = 1e9;
    for (const c of this.police.cops) {
      if (c.stunT > 0) continue;
      const to = c.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(from);
      const d = to.length(); if (d > 30) continue;
      const along = to.dot(dir); if (along <= 0) continue;
      const off = Math.sqrt(Math.max(0, d * d - along * along));
      if (off > 0.6 + d * 0.06) continue;
      if (!this.police.lineTo(from, c.pos.clone().setY(1.1), 31)) continue;
      const sc = along + off * 4; if (sc < bs) { bs = sc; best = c; }
    }
    const end = best ? best.pos.clone().setY(1.1) : from.clone().addScaledVector(dir, 30);
    // smuga i błysk
    const g = new THREE.BufferGeometry().setFromPoints([from, end]);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.9 }));
    const flash = new THREE.PointLight(0xffc060, 30, 8, 2); flash.position.copy(from);
    this.loc.scene.add(line, flash);
    let life = 0.12;
    const tick = () => { life -= 0.016; line.material.opacity = Math.max(0, life / 0.12); flash.intensity = Math.max(0, life / 0.12) * 30; if (life > 0) requestAnimationFrame(tick); else { this.loc.scene.remove(line, flash); g.dispose(); } };
    requestAnimationFrame(tick);
    this.audio.play('shot', from, 1);
    this.cam.shake(0.12);
    p.makeNoise?.(60);
    if (best) {
      best.stunT = 9; best.emote.set('💫', '#ffd166');
      this.audio.play('oof', best.pos, 1);
      this.data.stats.copsDown = (this.data.stats.copsDown || 0) + 1;
      this.ui.toast('💥 Trafiony! Policjant leży ogłuszony.', 'gold', 2);
    }
    this.police.raise(best ? 2 : 1, best ? 'Strzały do policji!' : 'Strzały w mieście!');
  }
  showGun(t) {
    const p = this.player;
    if (!this.gunMesh) {
      const gm = new THREE.Group();
      const m1 = new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.8, roughness: 0.35 });
      const m2 = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.7 });
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.26), m1); barrel.position.set(0, 0.02, 0.1);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.06), m2); grip.position.set(0, -0.05, 0); grip.rotation.x = -0.25;
      gm.add(barrel, grip);
      gm.rotation.x = Math.PI / 2;
      this.gunMesh = gm;
    }
    const hand = p.rig.handR || p.rig.root;
    if (this.gunMesh.parent !== hand) hand.add(this.gunMesh);
    this.gunMesh.visible = true;
    clearTimeout(this.gunT); this.gunT = setTimeout(() => { if (this.gunMesh) this.gunMesh.visible = false; }, t * 1000);
  }
  throwItem() {
    const p = this.player, it = this.data.items;
    const dir = new THREE.Vector3(Math.sin(this.cam.yaw), Math.sin(this.cam.pitch) * -0.3 + 0.1, Math.cos(this.cam.yaw)).normalize();
    const from = p.pos.clone().add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(dir, 0.5);
    const outside = this.loc === this.town;
    const dogNear = outside && this.dogs.some((d) => d.pos.distanceTo(p.pos) < 22 && d.state !== 'eat');
    if (outside && dogNear && it.treats > 0) { it.treats--; this.proj.throw(this.loc, from, dir, 'treat', 8); p.play({ dur: 0.35, pose: 'pick' }); return; }
    if (it.baubles > 0) { it.baubles--; this.proj.throw(this.loc, from, dir, 'bauble', 10); p.play({ dur: 0.35, pose: 'pick' }); return; }
    this.ui.toast(outside && dogNear ? 'Brak kiełbasek i bombek!' : 'Brak bombek do rzucania (kup w Lombardzie).');
  }
  useDust() {
    const it = this.data.items, loc = this.loc, p = this.player;
    if (!it.dust) { this.ui.toast('Nie masz pyłu usypiającego.'); return; }
    it.dust--;
    this.audio.play('sparkle', p.pos, 1);
    for (let i = 0; i < 60; i++) loc.sparks.emit(p.pos.x, p.pos.y + 1.2, p.pos.z, rand(-3, 3), rand(0, 2), rand(-3, 3), 1.5, 0.12, 1, 0.8, 1, 1, { drag: 1.2, grav: -0.3 });
    let n = 0;
    for (const a of loc.agents || []) {
      if (a.pos.distanceTo(p.pos) > 8) continue;
      n++;
      if (a.inBed) { a.disturb = 0; a.setState?.('sleep'); }
      else if (a.kind !== 'cop' && a.setState) { a.aware = 0; a.suspicion = 0; a.setState('return'); a.emote?.set('Zzz', '#c77dff'); }
      else if (a.state) { a.state = 'sleep'; a.disturb = 0; }
    }
    this.ui.toast(n ? `✨ Magiczny pył uspokoił ${n} ${n === 1 ? 'osobę' : 'osoby'}.` : '✨ Pył rozwiał się… nikogo w pobliżu.', 'gold');
  }
  useGlobe() {
    const it = this.data.items;
    if (!it.globe) { this.ui.toast('Nie masz kuli powrotu.'); return; }
    if (this.data.prison) { this.ui.toast('Magia nie działa w więzieniu.'); return; }
    it.globe--;
    this.audio.play('whoosh', null, 1); this.audio.play('sparkle', null, 1);
    this.ui.fade(1, 300).then(() => {
      if (this.loc instanceof HouseInterior) this.finishHouse(this.loc);
      if (this.loc !== this.town) this.switchLoc(this.town);
      this.player.loc?.scene.remove(this.player.root);
      if (this.sleigh.state !== 'fly') { this.sleigh.pos.y += 10; }
      this.sleigh.seat(this.player); this.sleigh.state = 'fly'; this.mode = 'fly';
      this.ui.fade(0, 500);
      this.ui.toast('🔮 Kula przeniosła Cię do sań!', 'gold');
    });
  }
  showSack() {
    const d = this.data;
    if (this.ui.screenOpen) return;
    this.pauseInput = true; this.input.unlock();
    const rows = d.sack.length ? d.sack.map((it) => `<div class="row"><span style="color:${RARITY_COLOR[LOOT[it.id].rarity]}">${LOOT[it.id].name}</span><span>${formatMoney(it.value)}</span></div>`).join('') : '<p>Worek jest pusty.</p>';
    const s = this.ui.screen(`<h2>🎒 Worek</h2><p>Pojemność: ${Math.round(this.player.sackVolume())} / ${Math.round(this.player.capacity())} · Waga: ${this.player.sackWeight().toFixed(1)} kg · Wartość: <b style="color:var(--gold)">${formatMoney(d.sack.reduce((a, b) => a + b.value, 0))}</b></p>
      <div style="max-height:44vh;overflow:auto">${rows}</div><p style="color:var(--mut)">Łupy w worku przepadają w połowie przy aresztowaniu. Schowaj je w Kryjówce lub sprzedaj w Lombardzie.</p>
      <div class="btns"><button class="btn" data-a="ok">Zamknij</button></div>`, () => { this.ui.closeScreen(); this.pauseInput = false; this.input.lock(); });
  }

  // ---------------- interakcje w mieście ----------------
  setupTownInteractions() {
    const T = this.town, p = () => this.player;
    // wsiadanie do sań
    T.addInteract({ near: (pp) => { const s = this.sleigh; if (s.state !== 'parked' || s.santaSeated) return false; const d = Math.hypot(s.pos.x - pp.x, s.pos.z - pp.z); return d < 3.2 && Math.abs(s.pos.y - pp.y) < 2.5 ? d : false; }, label: 'Wsiądź do sań', action: () => this.boardSleigh() });
    for (const h of T.houses) {
      if (h.chimney) T.addInteract({
        near: (pp) => { const c = h.chimney; const d = Math.hypot(c.x - pp.x, c.z - pp.z); return d < 1.9 && pp.y > h.top - 0.2 ? d : false; },
        label: () => this.houseLock(h) || `Zjedź kominem: ${h.name}`, enabled: () => true,
        action: () => { const l = this.houseLock(h); if (l) { this.ui.toast(l); return; } this.chimneyDescent(h); },
      });
      T.addInteract({
        near: (pp) => { const d = Math.hypot(h.door.x - pp.x, h.door.z - pp.z); return d < 1.8 && pp.y < 1 ? d : false; },
        label: () => this.houseLock(h) || `Otwórz zamek wytrychem: ${h.name}`,
        action: () => { const l = this.houseLock(h); if (l) { this.ui.toast(l); return; } this.lockpick(h); },
      });
    }
    T.addInteract({ near: (pp) => { const d = Math.hypot(T.dinerDoor.x - pp.x, T.dinerDoor.z - pp.z); return d < 2.2 && pp.y < 1 ? d : false; }, label: 'Wejdź do McSanta 🍔', action: () => this.enterDiner() });
    T.addInteract({ near: (pp) => { const d = Math.hypot(T.shopCounter.x - pp.x, T.shopCounter.z - pp.z); return d < 2.4 && pp.y < 1 ? d : false; }, label: 'Lombard Pana Kruka – sprzedaj łupy, kup ulepszenia', action: () => this.openShop() });
    T.addInteract({ near: (pp) => { const d = Math.hypot(T.hideoutDoor.x - pp.x, T.hideoutDoor.z - pp.z); return d < 2.2 && pp.y < 1 ? d : false; }, label: 'Kryjówka Mikołaja', action: () => this.openHideout() });
    // kryjówki na zewnątrz – za drzewami w ogrodach
    T.hides = (T.yardTrees || []).map((t) => ({ type: 'tree', name: 'Za świerkiem', at: new THREE.Vector3(t.x, 0, t.z + 0.6), hidePos: new THREE.Vector3(t.x, 0, t.z - 0.55), hideYaw: 0, exitPos: new THREE.Vector3(t.x + 1.0, 0, t.z + 0.6), maxFat: 6, exposeFat: 9, pose: 'hide' }));
  }

  // ---------------- komin ----------------
  chimneyDescent(h) {
    const p = this.player, d = this.data, fs = p.fs;
    const c = h.chimney;
    this.ui.setPrompt(null);
    p.play({ dur: 0.8, pose: 'jump', update: (k) => { p.pos.x = lerp(p.pos.x, c.x, k * 0.3); p.pos.z = lerp(p.pos.z, c.z, k * 0.3); p.pos.y = Math.max(p.pos.y, lerp(p.pos.y, c.y, k)); } });
    setTimeout(() => {
      p.pos.set(c.x, c.y, c.z);
      const bonus = d.outfit === 'sweep' ? 0.08 : 0;
      this.startMinigame('chimney', { rounds: 3, difficulty: 0.2 + h.difficulty * 0.1, fat: p.fat, bonus, title: `Zjazd kominem – ${h.name}` }, (r) => {
        d.stats.chimneys++;
        const go = (stuckTime = 0) => this.descendCine(h, r.score, stuckTime);
        if (Math.random() < fs.stuckChance * (d.outfit === 'sweep' ? 0.6 : 1)) {
          d.stats.stuck++; this.unlock('stuck');
          this.audio.play('stuck', null, 1);
          this.ui.toast('UTKNĄŁEŚ W KOMINIE! Brzuch się zaklinował!', 'bad', 3);
          this.startMinigame('stuck', { need: 1 + (p.fat - 4) * 0.25, title: 'Utknąłeś w kominie!' }, (s) => go(s.time));
        } else go();
      });
    }, 800);
  }
  descendCine(h, score, stuckTime) {
    const p = this.player, c = h.chimney;
    this.mode = 'cine';
    this.runCine({
      dur: 1.6,
      start: () => { this.audio.play('whoosh', c, 0.6); },
      update: (k, dt) => {
        p.pos.set(c.x, c.y - k * 2.2, c.z);
        p.rig.anim.play('squeeze', 12); p.rig.update(dt, 0, 0);
        p.root.position.copy(p.pos); p.root.rotation.y += dt * 2;
        this.cam.set(new THREE.Vector3(c.x + 2.5, c.y + 2.2, c.z + 2.5), new THREE.Vector3(c.x, c.y - k * 1.5, c.z));
        if (Math.random() < dt * 20) this.town.smoke.emit(c.x, c.y + 0.3, c.z, rand(-0.3, 0.3), 1.5, rand(-0.3, 0.3), 1.5, 0.5, 0.2, 0.2, 0.22, 0.5, { grow: 0.5 });
      },
      done: () => this.enterHouse(h, 'chimney', { score, stuckTime }),
    });
  }
  lockpick(h) {
    const p = this.player;
    p.play({ dur: 0.5, pose: 'pick' });
    this.startMinigame('pick', { difficulty: 0.3 + h.difficulty * 0.1, hits: 2 + Math.floor(h.difficulty / 2), title: `Wytrych – ${h.name}`, sub: 'Spacja, gdy wskazówka trafi w zapadkę' }, (r) => {
      if (r.ok) this.enterHouse(h, 'door', { noise: 25 });
      else {
        this.audio.play('crash', p.pos, 0.6);
        this.ui.toast('Wytrych się wyślizgnął z hukiem! Zamek głośno zgrzytnął.', 'bad');
        this.enterHouse(h, 'door', { noise: 70 });
      }
    });
  }

  // ---------------- wnętrza ----------------
  switchLoc(loc) {
    const old = this.loc;
    if (old && old !== loc) { old.exit?.(); if (old !== this.town && old !== this.prison && old !== this.diner) old.dispose(); this.proj.clear(old); this.audio.stopAllLoops(); }
    this.loc = loc;
    this.r.setScene(loc.scene);
    const cam = this.r.camera; cam.far = loc === this.town ? 900 : 90; cam.near = loc === this.town ? 0.1 : 0.06; cam.updateProjectionMatrix();
    loc.enter?.();
  }
  enterHouse(h, via, o = {}) {
    this.ui.fade(1, 250).then(() => {
      const I = new HouseInterior(this, h);
      I.enteredVia = via;
      I.startHouseLoot = this.data.sack.reduce((a, b) => a + b.value, 0);
      this.currentHouse = h;
      // ucieczka kominem
      if (I.fireplace) I.addInteract({ pos: I.fireplace.pos.clone().setY(1), radius: 1.3, label: 'Ucieknij kominem na dach', action: () => this.climbChimney(I) });
      // dom szczekających psów: domownicy czujniejsi
      if (h.alert) for (const a of I.agents) { a.sleepDepth *= 1 - h.alert * 0.35; a.disturb += h.alert * 25; }
      this.switchLoc(I);
      const p = this.player;
      if (via === 'chimney' && I.fireplace) {
        const fp = I.fireplace;
        p.attach(I, fp.pos.x, 0, fp.pos.z, fp.ry);
        this.cam.yaw = fp.ry + 2.3; this.cam.pitch = 0.3; this.cam.curDist = 3;
        if (I.fire) { I.fire.target = 0; I.fire.power = 0.3; for (let i = 0; i < 30; i++) I.smoke.emit(fp.inner.x, 0.5, fp.inner.z, rand(-0.5, 0.5), rand(0.3, 1.2), rand(0, 0.8), 2, 0.4, 0.3, 0.3, 0.32, 0.5, { grow: 0.5 }); }
        const s = o.score;
        if (o.stuckTime > 0) { p.makeNoise(30 + o.stuckTime * 6, fp.inner); this.ui.toast(`Wierciłeś się ${o.stuckTime.toFixed(1)} s – ktoś mógł usłyszeć!`, 'bad'); }
        if (s >= 0.85) this.ui.toast('🤫 Idealne lądowanie! Bezszelestnie.', 'gold');
        else if (s >= 0.4) { p.makeNoise(38, fp.inner); this.audio.play('thud', fp.inner, 0.6); this.ui.toast('Lekki łomot w kominku. Dzieci mogą się wiercić…'); }
        else {
          // wypadnięcie z kominka
          p.makeNoise(85, fp.inner);
          this.audio.play('crash', fp.inner, 1); this.audio.play('oof', fp.inner, 1);
          this.cam.shake(0.4);
          p.stunT = 1.6; p.mode = 'stunned';
          for (const k of I.knocks) if (k.pos.distanceTo(fp.pos) < 2.6) I.knockOver(k, 0);
          for (let i = 0; i < 50; i++) I.smoke.emit(fp.pos.x, 0.3, fp.pos.z, rand(-1.5, 1.5), rand(0.2, 1.5), rand(-1.5, 1.5), 2.5, 0.35, 0.25, 0.25, 0.27, 0.6, { grow: 0.6, drag: 1 });
          this.ui.toast('ŁUBUDU! Wypadłeś z kominka w chmurze sadzy!', 'bad', 3);
        }
      } else {
        const fd = I.frontDoor;
        p.attach(I, fd.pos.x, 0, fd.pos.z, Math.PI);
        this.cam.yaw = Math.PI; this.cam.pitch = 0.2;
        p.makeNoise(o.noise ?? 30, fd.pos);
        this.audio.play('door', fd.pos, 0.8);
      }
      this.mode = 'walk';
      this.ui.fade(0, 400);
      if (!this.data.tutHouse) { this.data.tutHouse = 1; setTimeout(() => this.ui.toast('Skradaj się (<b>Ctrl</b>), kradnij (<b>przytrzymaj E</b>), chowaj się (<b>F</b>). Dywany tłumią kroki.', '', 7), 500); }
    });
  }
  climbChimney(I) {
    const p = this.player, h = I.house, fs = p.fs;
    if (p.stamina < 25) { this.ui.toast('Za mało sił na wspinaczkę kominem! Odpocznij chwilę.', 'bad'); return; }
    const up = () => {
      this.finishHouse(I);
      this.ui.fade(1, 300).then(() => {
        this.switchLoc(this.town);
        const rs = h.roofStand;
        p.attach(this.town, rs.x, this.town.groundAt(rs.x, rs.z, h.ridge + 2), rs.z, h.park.ry);
        p.stamina -= 20 + p.fat * 3;
        this.mode = 'walk';
        this.ui.fade(0, 400);
        this.ui.toast('Wydostałeś się kominem na dach!', 'gold');
      });
    };
    p.play({ dur: 1.2, pose: 'squeeze', update: (k) => { p.pos.lerp(I.fireplace.inner, 0.08); p.pos.y = k * 0.8; } });
    this.audio.play('grunt', p.pos, 0.8);
    p.makeNoise(20 + p.fat * 3);
    setTimeout(() => {
      if (Math.random() < fs.stuckChance * 0.8) {
        this.data.stats.stuck++; this.unlock('stuck');
        this.ui.toast('Utknąłeś w drodze w górę!', 'bad');
        this.startMinigame('stuck', { need: 1 + (p.fat - 4) * 0.25, title: 'Utknąłeś w kominie!' }, (r) => { p.makeNoise(25 + r.time * 8, I.fireplace.inner); up(); });
      } else up();
    }, 1200);
  }
  exitHouse(via) {
    const I = this.loc;
    if (!(I instanceof HouseInterior)) return;
    const h = I.house, p = this.player;
    this.finishHouse(I);
    this.ui.fade(1, 250).then(() => {
      this.switchLoc(this.town);
      const pt = via === 'window' ? h.windowExit : h.door;
      p.attach(this.town, pt.x, 0, pt.z, h.ry);
      this.cam.yaw = h.ry;
      this.audio.play(via === 'window' ? 'drawer' : 'door', p.pos, 0.6);
      this.mode = 'walk';
      this.ui.fade(0, 400);
      if (this.police.stars > 0) this.ui.toast('Policja w pobliżu! Uciekaj do sań (R – gwizd).', 'bad', 3.5);
    });
  }
  finishHouse(I) {
    if (I.finished) return;
    I.finished = true;
    const d = this.data, h = I.house;
    const now = d.sack.reduce((a, b) => a + b.value, 0);
    const gained = now - (I.startHouseLoot || 0);
    if (I.lootTaken > 0) {
      this.night.robbedTonight.push(h.id);
      d.stats.houses++;
      d.stats.bestHeist = Math.max(d.stats.bestHeist, gained);
      this.unlock('first');
      if (!I.everAwake) { this.unlock('ghost'); this.addXp(60, 'Duch Świąt – nikt się nie obudził'); }
      if (h.type === 'villa') this.unlock('villa');
      this.addXp(40 + h.difficulty * 25, `Okradziono: ${h.name}`);
      this.ui.toast(`🏠 ${h.name}: łup ${formatMoney(gained)}`, 'gold', 3.5);
    }
    this.currentHouse = null;
  }

  // ---------------- kradzież ----------------
  stealItem(o, I) {
    const p = this.player, d = this.data, L = LOOT[o.item];
    if (o.taken) return;
    if (p.sackVolume() + L.size > p.capacity()) { this.ui.toast('Worek pełny! Sprzedaj łupy albo kup większy worek.', 'bad'); this.audio.play('bad', null, 0.6); return; }
    o.taken = true;
    I.removeInteract(o.it);
    I.lootTaken++;
    d.sack.push({ id: o.item, value: Math.round(o.value), house: I.house.id });
    d.stats.itemsStolen++; d.stats.stolen += Math.round(o.value);
    p.updateSack();
    const noise = L.noise * (d.upgrades.includes('gloves') ? 0.7 : 1) + (o.gift ? 6 : 0) + p.fat * 0.8 + (o.risky ? 12 : 0);
    p.makeNoise(noise, o.pos);
    this.audio.play('pickup', o.pos, 0.8);
    this.audio.play(o.gift ? 'pop' : 'coin', o.pos, 0.5);
    this.ui.lootPop(`+ ${L.name} · ${formatMoney(Math.round(o.value))}`, RARITY_COLOR[L.rarity]);
    if (L.rarity === 'legendarny') { this.unlock('legend'); this.ui.toast(`✨ LEGENDARNY ŁUP: ${L.name}!`, 'gold', 3.5); }
    this.addXp(Math.round(5 + o.value / 25));
    // animacja: przedmiot leci do worka
    p.play({ dur: 0.55, pose: 'pick' });
    if (o.obj) {
      const obj = o.obj, start = obj.position.clone(), t0 = this.time;
      I.animated.push(function fly(dt) {
        const k = Math.min(1, (window.__game.time - t0) / 0.5);
        const target = p.pos.clone().add(new THREE.Vector3(-Math.sin(p.yaw) * 0.4, 1.2, -Math.cos(p.yaw) * 0.4));
        obj.position.lerpVectors(start, target, k); obj.position.y += Math.sin(k * Math.PI) * 0.6;
        obj.scale.setScalar(Math.max(0.05, 1 - k * 0.9));
        if (k >= 1) { I.scene.remove(obj); const i = I.animated.indexOf(fly); if (i >= 0) I.animated.splice(i, 1); }
      });
    }
    p.rig.jiggle.vy -= 1;
    if (p.sackFill() > 0.85) this.ui.toast('Worek prawie pełny – jest ciężki i głośniejszy!', '', 2.5);
  }

  // ---------------- jedzenie ----------------
  eatSnack(food, stamina, msg) {
    const d = this.data, p = this.player;
    const before = fatLevel(d.food);
    d.food += food;
    p.stamina = Math.min(p.maxStamina(), p.stamina + stamina);
    p.refreshLook();
    p.play({ dur: 1.6, pose: 'eat' });
    this.audio.play('eat', p.pos, 0.8);
    p.makeNoise(8);
    this.ui.toast(msg, 'gold');
    this.afterFat(before);
  }
  eatFood(id, alreadyAdded) {
    const d = this.data, p = this.player, f = FOOD[id];
    const before = fatLevel(alreadyAdded ? d.food - f.food : d.food);
    if (!alreadyAdded) d.food += f.food;
    p.stamina = Math.min(p.maxStamina(), p.stamina + f.stamina);
    d.stats.meals++;
    if (f.buff === 'mega') { for (const k of ['strength', 'sugar', 'chill']) d.buffs[k] = BUFFS[k].dur; d.buffs.mega = 600; d.items.treats += 2; this.unlock('mega'); }
    else if (f.buff === 'dogtreat') { d.items.treats += 2; this.ui.toast('+2 kiełbaski dla psów (resztki nuggetsów)', ''); }
    else if (f.buff) { d.buffs[f.buff] = BUFFS[f.buff].dur; this.ui.toast(`Bonus: ${BUFFS[f.buff].name} – ${BUFFS[f.buff].desc}`, 'gold'); }
    p.refreshLook();
    this.afterFat(before);
  }
  afterFat(before) {
    const after = fatLevel(this.data.food);
    if (after >= 5) this.unlock('fat5');
    if (after >= 10) this.unlock('fat10');
    if (after > before) this.ui.toast(`Brzuch: ${FAT_NAMES[after]} (poziom ${after}). Wolniej i głośniej… ale silniej!`, '', 3.5);
  }
  // spalanie kalorii w czasie (bieg)
  // ---------------- restauracja ----------------
  enterDiner() {
    this.ui.fade(1, 300).then(() => {
      if (!this.diner) this.diner = new Restaurant(this);
      this.switchLoc(this.diner);
      this.player.attach(this.diner, this.diner.exitPos.x, 0, this.diner.exitPos.z, Math.PI);
      this.cam.yaw = Math.PI; this.cam.pitch = 0.2;
      this.audio.play('chime', null, 0.6);
      this.mode = 'walk';
      this.ui.fade(0, 400);
    });
  }
  leaveDiner() {
    if (this.diner?.tray) { this.ui.toast('Najpierw zjedz to, co masz na tacy!'); return; }
    this.ui.fade(1, 300).then(() => {
      this.switchLoc(this.town);
      const dd = this.town.dinerDoor;
      this.player.attach(this.town, dd.x - 1.2, 0, dd.z, -Math.PI / 2);
      this.cam.yaw = -Math.PI / 2;
      this.mode = 'walk';
      this.ui.fade(0, 400);
    });
  }

  // ---------------- lombard ----------------
  openShop(tab = 'sell') {
    const d = this.data, p = this.player;
    this.pauseInput = true; this.input.unlock();
    const lvl = levelFromXp(d.xp);
    const mult = d.outfit === 'gold' ? 1.15 : 1;
    const all = [...d.sack.map((x, i) => ({ ...x, src: 'sack', i })), ...(d.stash || []).map((x, i) => ({ ...x, src: 'stash', i }))];
    const render = () => {
      const tabs = `<div class="btns" style="justify-content:flex-start;margin:0 0 12px"><button class="btn ${tab === 'sell' ? '' : 'sec'}" data-a="tab:sell">Sprzedaż łupów</button><button class="btn ${tab === 'up' ? '' : 'sec'}" data-a="tab:up">Ulepszenia</button><button class="btn ${tab === 'wear' ? '' : 'sec'}" data-a="tab:wear">Stroje</button></div>`;
      let body = '';
      if (tab === 'sell') {
        const total = Math.round(all.reduce((a, b) => a + b.value, 0) * mult);
        body = all.length ? `<div style="max-height:40vh;overflow:auto">${all.map((x) => `<div class="row"><span style="color:${RARITY_COLOR[LOOT[x.id].rarity]}">${LOOT[x.id].name} <small style="color:var(--mut)">${x.src === 'stash' ? '(kryjówka)' : '(worek)'}</small></span><span>${formatMoney(Math.round(x.value * mult))}</span></div>`).join('')}</div>
          <div class="btns"><button class="btn" data-a="sellall">Sprzedaj wszystko za ${formatMoney(total)}</button></div>` : '<p>Nie masz nic do sprzedania. Pan Kruk: „Przynieś mi coś błyszczącego…”</p>';
        if (mult > 1) body += '<p style="color:var(--gold)">Złoty strój: +15% do cen!</p>';
      } else if (tab === 'up') {
        body = `<div class="shopgrid">${UPGRADES.filter((u) => !u.outfit).map((u) => {
          const owned = !u.consumable && d.upgrades.includes(u.id);
          const locked = lvl < u.lvl || (u.req && !d.upgrades.includes(u.req));
          return `<div class="card ${owned ? 'owned' : ''} ${locked ? 'locked' : ''}" data-a="${owned || locked ? 'x' : 'buy:' + u.id}"><small>${u.cat}</small><b>${u.name}</b><small>${u.desc}</small><div class="price">${owned ? '✔ Kupione' : locked ? `🔒 Poziom ${u.lvl}${u.req ? ' + poprzednie' : ''}` : formatMoney(u.price)}</div></div>`;
        }).join('')}</div>`;
      } else {
        body = `<div class="shopgrid">${UPGRADES.filter((u) => u.outfit).concat([{ id: 'classic', name: 'Klasyczny strój', desc: 'Czerwony płaszcz', outfit: 'classic', price: 0, lvl: 1 }]).map((u) => {
          const owned = u.outfit === 'classic' || d.upgrades.includes(u.id);
          const locked = lvl < u.lvl;
          const worn = d.outfit === u.outfit;
          return `<div class="card ${worn ? 'owned' : ''} ${locked && !owned ? 'locked' : ''}" data-a="${worn ? 'x' : owned ? 'wear:' + u.outfit : locked ? 'x' : 'buy:' + u.id}"><small>Strój</small><b>${u.name}</b><small>${u.desc}</small><div class="price">${worn ? '✔ Założony' : owned ? 'Załóż' : locked ? `🔒 Poziom ${u.lvl}` : formatMoney(u.price)}</div></div>`;
        }).join('')}</div>`;
      }
      return `<h2>🪙 Lombard Pana Kruka</h2><p>Gotówka: <b style="color:var(--gold)">${formatMoney(d.money)}</b> · Poziom ${lvl}</p>${tabs}${body}<div class="btns"><button class="btn sec" data-a="close">Wyjdź</button></div>`;
    };
    const s = this.ui.screen(render(), (a) => {
      if (a.startsWith('tab:')) { tab = a.slice(4); }
      else if (a === 'close') { this.ui.closeScreen(); this.pauseInput = false; this.input.lock(); this.save(); return; }
      else if (a === 'sellall') {
        const total = Math.round(all.reduce((x, y) => x + y.value, 0) * mult);
        d.money += total; d.sack = []; d.stash = []; all.length = 0;
        p.updateSack();
        this.audio.play('cash', null, 1);
        this.ui.toast(`Sprzedano łupy za ${formatMoney(total)}!`, 'gold');
        this.addXp(Math.round(total / 40), 'Sprzedaż');
        if (d.money >= 5000) this.unlock('rich');
      } else if (a.startsWith('buy:')) {
        const u = UPGRADES.find((x) => x.id === a.slice(4));
        if (d.money < u.price) { this.ui.toast('Za mało pieniędzy!', 'bad'); this.audio.play('bad'); }
        else {
          d.money -= u.price;
          if (u.consumable) d.items[u.consumable] = (d.items[u.consumable] || 0) + u.qty;
          else d.upgrades.push(u.id);
          if (u.outfit) { d.outfit = u.outfit; p.refreshLook(); }
          this.audio.play('cash', null, 0.8);
          this.ui.toast(`Kupiono: ${u.name}`, 'gold');
        }
      } else if (a.startsWith('wear:')) { d.outfit = a.slice(5); p.refreshLook(); this.audio.play('ui2'); }
      else return;
      s.querySelector('.dialog').innerHTML = render();
    }, 'shop');
  }

  // ---------------- kryjówka i koniec nocy ----------------
  openHideout() {
    const d = this.data, p = this.player;
    this.pauseInput = true; this.input.unlock();
    const val = d.sack.reduce((a, b) => a + b.value, 0), sv = (d.stash || []).reduce((a, b) => a + b.value, 0);
    const s = this.ui.screen(`<h2>🏚 Kryjówka Mikołaja</h2>
      <p>Tu łupy są bezpieczne przed policją. Noc ${d.night} · ${this.clockStr()}</p>
      <div class="statgrid"><div>W worku<b>${formatMoney(val)}</b></div><div>W kryjówce<b>${formatMoney(sv)}</b></div><div>Gotówka<b>${formatMoney(d.money)}</b></div><div>Poszukiwanie<b>${'★'.repeat(this.police.stars) || 'brak'}</b></div></div>
      <div class="btns" style="flex-direction:column">
      <button class="btn" data-a="stash" ${d.sack.length ? '' : 'disabled'}>Schowaj łupy z worka (bezpieczne)</button>
      <button class="btn sec" data-a="nap">Zakończ noc i zapisz grę</button>
      <button class="btn sec" data-a="close">Wyjdź</button></div>`, (a) => {
      if (a === 'stash') { d.stash = [...(d.stash || []), ...d.sack]; d.sack = []; p.updateSack(); this.audio.play('drawer'); this.ui.toast('Łupy schowane w kryjówce.', 'gold'); this.save(); this.ui.closeScreen(); this.pauseInput = false; this.openHideout(); return; }
      if (a === 'nap') { if (this.police.stars > 0 && this.police.unseen < 8) { this.ui.toast('Policja Cię obserwuje! Najpierw zgub pościg.', 'bad'); return; } this.ui.closeScreen(); this.pauseInput = false; this.endNight(false); return; }
      if (a === 'close') { this.ui.closeScreen(); this.pauseInput = false; this.input.lock(); }
    });
  }
  dawn() {
    if (this.endingNight) return;
    this.ui.toast('🌅 Świta! Noc dobiegła końca.', '', 3);
    this.endNight(true);
  }
  endNight(forced) {
    if (this.endingNight) return;
    this.endingNight = true;
    const d = this.data;
    this.endMinigame(true);
    this.ui.fade(1, 700).then(() => {
      if (this.loc instanceof HouseInterior) this.finishHouse(this.loc);
      let lostMsg = '';
      if (forced && d.sack.length) {
        // świt: Mikołaj wraca w pośpiechu, część łupu się gubi
        const lost = Math.floor(d.sack.length * 0.25);
        for (let i = 0; i < lost; i++) d.sack.splice(Math.floor(Math.random() * d.sack.length), 1);
        if (lost) lostMsg = `<p style="color:#ff9aa5">W pośpiechu o świcie zgubiłeś ${lost} ${lost === 1 ? 'przedmiot' : 'przedmioty'}.</p>`;
      }
      d.stash = [...(d.stash || []), ...d.sack]; d.sack = [];
      const robbed = this.night.robbedTonight.length;
      this.police.clear();
      if (this.loc !== this.town) this.switchLoc(this.town);
      d.night++; d.stats.nights = d.night; d.time = 0; this.dawnWarned = false;
      if (d.night >= 5) this.unlock('night5');
      d.food = Math.max(0, d.food - 0.6); // trochę spalonych kalorii za dnia
      for (const h of this.town.houses) h.alert = 0;
      for (const dg of this.dogs) { dg.reported = false; dg.barkTotal = 0; dg.setState('sleep'); dg.pos.copy(dg.home); }
      this.night = { robbedTonight: [] };
      this.player.refreshLook();
      const hd = this.town.hideoutDoor;
      this.player.loc?.scene.remove(this.player.root);
      if (this.sleigh.santaSeated) this.sleigh.unseat(this.player, this.town);
      this.player.attach(this.town, hd.x - 1.5, 0, hd.z, -Math.PI / 2);
      this.sleigh.pos.set(hd.x - 5, 0.05, hd.z + 4); this.sleigh.heading = 0; this.sleigh.state = 'parked'; this.sleigh.apply(0.01, 'parked');
      this.mode = 'walk';
      this.save();
      this.endingNight = false;
      this.pauseInput = true; this.input.unlock();
      this.ui.screen(`<h2>☀ Koniec nocy ${d.night - 1}</h2><p>Okradzione domy: <b>${robbed}</b> · Łupy w kryjówce: <b>${formatMoney(d.stash.reduce((a, b) => a + b.value, 0))}</b></p>${lostMsg}
        <p>Mikołaj przesypia dzień w kryjówce. Domy okradzione dziś znów są dostępne – mieszkańcy kupili nowe prezenty.</p>
        <div class="btns"><button class="btn" data-a="go">Nadchodzi noc ${d.night} 🌙</button></div>`, () => { this.ui.closeScreen(); this.pauseInput = false; this.input.lock(); this.ui.fade(0, 600); });
      this.ui.fade(0, 300);
    });
  }

  // ---------------- policja, areszt, więzienie ----------------
  onSpotted(agent) {
    this.audio.play('gasp', agent.pos, 0.8);
    this.cam.shake(0.15);
    this.loc.everAwake = true;
    this.ui.toast(`👁 ${agent.name} Cię zauważył${agent.kind === 'child' ? '(a)' : ''}!`, 'bad', 2);
  }
  arrest(msg) {
    if (this.arresting || this.data.prison) return;
    this.arresting = true;
    const d = this.data, p = this.player;
    this.endMinigame(true);
    this.mode = 'cine';
    this.audio.play('siren_short', null, 1);
    this.ui.toast('🚓 ' + msg, 'bad', 4);
    p.rig.anim.play('scared', 10);
    this.runCine({
      dur: 2.2,
      update: (k, dt) => { p.rig.anim.play('scared', 10); p.rig.update(dt, 0, 0); this.cam.set(p.pos.clone().add(new THREE.Vector3(Math.sin(k * 2) * 3, 1.8, Math.cos(k * 2) * 3)), p.pos.clone().add(new THREE.Vector3(0, 1.2, 0))); },
      done: () => {
        this.ui.fade(1, 600).then(() => {
          if (this.loc instanceof HouseInterior) this.finishHouse(this.loc);
          // utrata części łupu z worka
          const before = d.sack.reduce((a, b) => a + b.value, 0);
          d.sack.sort(() => Math.random() - 0.5);
          d.sack = d.sack.slice(0, Math.floor(d.sack.length / 2));
          const lost = before - d.sack.reduce((a, b) => a + b.value, 0);
          d.stats.arrests++;
          const stars = Math.max(1, this.police.stars);
          this.police.clear();
          d.prison = Prison.freshState(stars);
          this.arresting = false;
          this.enterPrison(false);
          this.ui.screen(`<h2>🚔 Aresztowany!</h2><p>${msg}</p><p>Policja skonfiskowała łupy warte <b style="color:#ff9aa5">${formatMoney(lost)}</b>. Wyrok: <b>${d.prison.days} dni</b> w Zakładzie Karnym „Śnieżka”.</p>
            <p>Odsiedź wyrok (śpij w ciszy nocnej) albo… zaplanuj ucieczkę. Rozmawiaj z więźniami, zdobywaj zaufanie i przedmioty. Pamiętaj o planie dnia – poza wyznaczoną strefą strażnicy Cię zatrzymają.</p>
            <div class="btns"><button class="btn" data-a="ok">Do celi…</button></div>`, () => { this.ui.closeScreen(); this.pauseInput = false; this.input.lock(); this.ui.fade(0, 500); });
          this.pauseInput = true; this.input.unlock();
          this.ui.fade(0, 500);
          this.save();
        });
      },
    });
  }
  enterPrison(fromSave) {
    if (!this.prison) this.prison = new Prison(this);
    if (this.sleigh.santaSeated) this.sleigh.unseat(this.player, this.town);
    this.player.loc?.scene.remove(this.player.root);
    this.player.refreshLook();
    this.switchLoc(this.prison);
    this.cam.yaw = Math.PI; this.cam.pitch = 0.25;
    this.mode = 'walk';
    this.ui.showHud(true);
  }
  escapePrison(route) {
    const d = this.data, p = this.player;
    this.ui.fade(1, 500).then(() => {
      d.prison = null;
      if (route !== 'served') {
        d.stats.escapes++;
        if (!d.escapes.includes(route)) d.escapes.push(route);
        this.unlock('jailbreak');
        if (['vent', 'truck', 'gate'].every((r) => d.escapes.includes(r))) this.unlock('allroutes');
      } else this.unlock('served');
      p.refreshLook();
      this.switchLoc(this.town);
      const g = this.town.prisonGate;
      const pos = route === 'truck' ? new THREE.Vector3(-90, 0, 3) : new THREE.Vector3(g.x + 3, 0, g.z + (route === 'vent' ? 12 : 0));
      p.attach(this.town, pos.x, this.town.groundAt(pos.x, pos.z, 2), pos.z, Math.PI / 2);
      this.cam.yaw = Math.PI / 2;
      this.sleigh.pos.set(pos.x + 6, 0.05, pos.z + 3); this.sleigh.heading = Math.PI / 2; this.sleigh.state = 'parked'; this.sleigh.apply(0.01, 'parked');
      this.mode = 'walk';
      this.ui.fade(0, 700);
      if (route === 'served') this.ui.toast('Wyrok odsiedziany. Jesteś wolny! Sanie czekają obok.', 'gold', 4);
      else {
        const names = { vent: 'kanałem wentylacyjnym', truck: 'furgonetką z praniem', gate: 'bramą główną' };
        this.ui.toast(`🎉 UCIECZKA ${names[route].toUpperCase()}! Renifery już czekają.`, 'gold', 4.5);
        this.police.raise(2, 'Zbiegły więzień! Obława w mieście.');
      }
      this.save();
    });
  }
  dogGrab(dog) {
    if (this.dogHold) return;
    const p = this.player;
    this.dogHold = { dog };
    this.audio.play('growl', dog.pos, 1); this.audio.play('oof', p.pos, 0.8);
    this.cam.shake(0.25);
    this.ui.toast(`${dog.name} złapał Cię za spodnie!`, 'bad');
    p.mode = 'stunned'; p.stunT = 99;
    const fatBonus = p.fs.dogResist;
    this.startMinigame('mash', { title: `${dog.name} trzyma Cię za spodnie!`, sub: 'Wciskaj szybko', start: 0.35 + fatBonus * 0.3, decay: 0.4, gain: 0.09 }, (r) => {
      this.dogHold = null;
      p.mode = 'walk'; p.stunT = 0;
      if (r.ok) { this.ui.toast('Wyrwałeś się! Uciekaj za płot!', 'gold'); dog.cool = 3.5; const dx = p.pos.x - dog.pos.x, dz = p.pos.z - dog.pos.z, l = Math.hypot(dx, dz) || 1; p.vel.set(dx / l * 6, 0, dz / l * 6); }
      else {
        // pies wyrywa łup z worka
        const d = this.data;
        if (d.sack.length) { const it = d.sack.splice(Math.floor(Math.random() * d.sack.length), 1)[0]; p.updateSack(); this.ui.toast(`Pies wyrwał z worka: ${LOOT[it.id].name}!`, 'bad', 3); }
        else this.ui.toast('Pies podarł Ci spodnie! Auć.', 'bad');
        dog.cool = 5;
        p.stamina = Math.max(0, p.stamina - 30);
      }
    });
  }
  updateDogHold(dt) {
    const h = this.dogHold;
    if (Math.random() < dt * 2) { this.audio.play('growl', h.dog.pos, 0.7); this.loc.emitNoise(h.dog.pos, 0, 'dog'); }
  }

  // ---------------- minigry i scenki ----------------
  startMinigame(kind, o, cb) {
    this.endMinigame(true);
    const root = this.ui.mgRoot;
    const g = kind === 'chimney' ? new ChimneyGame(root, o) : kind === 'stuck' ? new StuckGame(root, o) : kind === 'pick' ? new PickpocketGame(root, o) : new MashGame(root, o);
    this.minigame = { g, cb, kind };
    this.ui.setPrompt(null);
  }
  endMinigame(silent) {
    if (!this.minigame) return;
    this.minigame.g.destroy();
    this.minigame = null;
  }
  runCine(c, onDone) {
    this.cine = { ...c, t: 0, onDone };
    this.mode = 'cine';
    if (c.text) this.ui.subtitle(c.text);
    c.start?.();
  }
  updateCine(dt) {
    const c = this.cine;
    c.t += dt;
    const k = clamp(c.t / c.dur, 0, 1);
    c.update?.(k, dt);
    this.ui.setPrompt(null);
    if (c.skippable && this.input.tap('Space')) c.t = c.dur;
    if (k >= 1 || c.t >= c.dur) {
      this.cine = null;
      if (c.text) this.ui.subtitle('');
      if (this.mode === 'cine') this.mode = 'walk';
      c.done?.(); c.onDone?.();
    }
  }
  cinematic(c) { this.runCine(c); }

  // ---------------- postęp ----------------
  addXp(n, why) {
    const d = this.data, before = levelFromXp(d.xp);
    d.xp += n;
    const after = levelFromXp(d.xp);
    if (after > before) {
      this.audio.play('levelup', null, 1);
      this.ui.toast(`⭐ POZIOM ${after}!${why ? '' : ''}`, 'gold', 3.5);
      for (const ds of DISTRICTS) if (ds.level === after) this.ui.toast(`🗺 Odblokowano dzielnicę: ${ds.name}! ${ds.desc}`, 'gold', 5);
    }
  }
  unlock(id) {
    const d = this.data;
    if (d.achievements.includes(id) || !ACHIEVEMENTS[id]) return;
    d.achievements.push(id);
    this.ui.achievement(ACHIEVEMENTS[id]);
    this.audio.play('chime', null, 0.8);
    this.addXp(50);
  }
  save() {
    const d = this.data;
    if (!d || this.state === 'menu') return;
    if (this.mode === 'fly') d.lastPos = { x: this.sleigh.pos.x, y: this.sleigh.pos.y, z: this.sleigh.pos.z, h: this.sleigh.heading };
    else d.lastPos = { x: this.sleigh.pos.x, y: Math.max(25, this.sleigh.pos.y + 20), z: this.sleigh.pos.z, h: this.sleigh.heading };
    d.wanted = 0; // po wczytaniu policja nie pamięta
    Save.write(d);
  }
  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.input.unlock();
    this.save();
    this.ui.pause();
  }
  resume() {
    this.ui.closeScreen();
    this.state = 'play';
    this.pauseInput = false;
    this.input.lock();
    this.last = performance.now();
  }

  // ---------------- HUD ----------------
  clockStr() {
    const m = 22 * 60 + Math.floor(this.data.time || 0);
    const h = Math.floor(m / 60) % 24, mm = m % 60;
    return `🌙 ${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')} · noc ${this.data.night}`;
  }
  updateHud(dt) {
    const d = this.data, p = this.player, loc = this.loc;
    let s = {};
    if (this.mode === 'fly' || this.mode === 'sleigh') {
      s.objective = this.night.robbedTonight.length ? 'Wybierz kolejny dom albo leć do Kryjówki / Lombardu przy placu' : 'Wybierz dom, wyląduj na dachu (E) i zjedź kominem';
      s.hint = `<kbd>W</kbd> lot <kbd>Spacja</kbd>/<kbd>Ctrl</kbd> wysokość <kbd>Shift</kbd> przyspieszenie <kbd>E</kbd> lądowanie`;
    } else if (loc.hud) s = { ...loc.hud() };
    else if (loc === this.town) {
      s.objective = this.sleigh.santaSeated ? '' : this.player.pos.y > 2 ? 'Podejdź do komina (E) – albo wróć do sań' : 'Wsiądź do sań (E) albo gwizdnij (R)';
      s.hint = this.dogs.some((x) => x.state === 'chase' && x.pos.distanceTo(p.pos) < 15) ? '🐕 Pies Cię goni! Uciekaj za płot albo rzuć kiełbaskę (<kbd>Q</kbd>)' : '';
      s.showNoise = true;
    }
    if (!d.prison) s.clock = this.clockStr();
    s.wanted = this.police.stars; s.wantedFlash = this.police.flash;
    if (this.mode === 'walk' && loc instanceof HouseInterior && this.police.dispatch) s.objective = `🚨 Policja przyjedzie za ${Math.ceil(this.police.dispatch.t)} s! Uciekaj!`;
    s.showAmmo = this.loc === this.town && !this.data.prison;
    this.ui.updateHud(s);
    // minimapa
    this.mmT = (this.mmT || 0) - dt;
    if (this.mmT < 0) {
      this.mmT = 0.08;
      const camRot = -this.cam.yaw + Math.PI;
      if (loc === this.town) {
        const pos = this.mode === 'walk' ? p.pos : this.sleigh.pos;
        const scale = this.mode === 'walk' ? 2.2 : 1.1;
        this.ui.drawMinimap({ x: pos.x, z: pos.z, scale, rot: camRot, playerRot: -((this.mode === 'walk' ? p.yaw : this.sleigh.heading) - this.cam.yaw), north: camRot, draw: (g) => this.drawTownMap(g) });
      } else if (loc.drawMinimap) {
        this.ui.drawMinimap({ x: p.pos.x, z: p.pos.z, scale: loc === this.prison ? 5 : 11, rot: camRot, playerRot: -(p.yaw - this.cam.yaw), north: camRot, draw: (g) => loc.drawMinimap(g) });
      }
    }
    // etykiety nad domami
    const labels = [];
    const cam = this.r.camera;
    if (loc === this.town && (this.mode === 'fly' || this.mode === 'sleigh')) {
      for (const h of this.town.houses) {
        _v.set(h.label.x, h.label.y, h.label.z);
        const dist = _v.distanceTo(cam.position);
        if (dist > 110) continue;
        _v.project(cam);
        if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
        const lock = this.houseLock(h);
        const threats = (h.dog ? '🐕' : '') + (h.sensors ? '📡' : '') + (h.kids > 1 ? '👧👦' : '👧');
        const val = ['💰', '💰💰', '💰💰💰'][h.wealth > 0.7 ? 2 : h.wealth > 0.35 ? 1 : 0];
        labels.push({ html: `<b>${h.name}</b><br><span style="color:#ffd166">${'★'.repeat(h.difficulty)}</span> ${val} ${threats}${lock ? `<br><small>${lock}</small>` : ''}`, x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, o: clamp(1.4 - dist / 90, 0.25, 1), cls: lock ? 'locked' : this.landTarget?.h === h ? 'target' : '' });
      }
    } else if (loc === this.prison && this.mode === 'walk') {
      for (const L of this.prison.labels()) {
        _v.copy(L.pos); const dist = _v.distanceTo(p.pos); if (dist > L.range) continue;
        _v.project(cam); if (_v.z > 1) continue;
        labels.push({ html: L.html, x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, o: clamp(1.5 - dist / L.range, 0.2, 1), cls: 'small' });
      }
    } else if (loc === this.town && this.mode === 'walk') {
      const sp = [[this.town.dinerDoor, '🍔 McSanta'], [this.town.shopCounter, '🪙 Lombard'], [this.town.hideoutDoor, '🏚 Kryjówka']];
      for (const [pt, txt] of sp) {
        _v.set(pt.x, 3.2, pt.z); const dist = _v.distanceTo(p.pos); if (dist > 25) continue;
        _v.project(cam); if (_v.z > 1) continue;
        labels.push({ html: txt, x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, o: clamp(1.4 - dist / 25, 0.2, 1), cls: 'small' });
      }
    }
    this.ui.setLabels(labels);
  }
  drawTownMap(g) {
    g.fillStyle = 'rgba(200,210,240,0.16)';
    for (const r of [-72, -36, 0, 36, 72]) { g.fillRect(-80, r - 4, 160, 8); g.fillRect(r - 4, -80, 8, 160); }
    for (const h of this.town.houses) {
      const lock = this.houseLock(h);
      g.fillStyle = lock ? (this.night.robbedTonight.includes(h.id) ? '#5ee0a8' : 'rgba(120,120,150,0.7)') : ['#ffd166', '#ffa94d', '#ff7b9e'][h.district];
      g.save(); g.translate(h.cx, h.cz); g.rotate(-h.ry); g.fillRect(-h.w / 2, -h.d / 2, h.w, h.d); g.restore();
    }
    const sp = SPECIAL;
    g.fillStyle = '#4da3ff'; g.fillRect(sp.police.cx - 8, sp.police.cz - 5.5, 16, 11);
    g.fillStyle = '#ff4d5e'; g.fillRect(sp.diner.cx - 6, sp.diner.cz - 8, 12, 16);
    g.fillStyle = '#c77dff'; g.fillRect(sp.shop.cx - 7, sp.shop.cz - 7, 6, 5); g.fillStyle = '#9b6b3d'; g.fillRect(sp.shop.cx + 1, sp.shop.cz + 1.5, 6, 7);
    g.fillStyle = '#888'; g.fillRect(sp.prison.cx - 22, sp.prison.cz - 18, 44, 36);
    g.fillStyle = '#5ee0a8'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
    // sanie
    if (!this.sleigh.santaSeated) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(this.sleigh.pos.x, this.sleigh.pos.z, 2.2, 0, 7); g.fill(); g.fillStyle = '#c8102e'; g.beginPath(); g.arc(this.sleigh.pos.x, this.sleigh.pos.z, 1.3, 0, 7); g.fill(); }
    for (const dg of this.dogs) if (dg.state === 'chase' || dg.state === 'bark') { g.fillStyle = '#ff8a3a'; g.beginPath(); g.arc(dg.pos.x, dg.pos.z, 1, 0, 7); g.fill(); }
    this.police.drawMinimap(g);
  }
}
