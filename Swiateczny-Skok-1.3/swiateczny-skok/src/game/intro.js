// Tło menu (sanie krążą nad miastem, ruchoma kamera) oraz filmowe intro (10–15 s, można pominąć spacją).
import * as THREE from 'three';
import { HouseInterior } from '../world/interior.js';
import { easeInOut, lerp, smooth, clamp } from '../core/util.js';

const _v = new THREE.Vector3(), _l = new THREE.Vector3();

// Sanie na orbicie nad placem
export function menuBackground(game, dt) {
  const t = game.time, s = game.sleigh;
  const a = t * 0.16;
  s.pos.set(Math.cos(a) * 46, 26 + Math.sin(t * 0.5) * 3, Math.sin(a) * 46);
  s.heading = Math.atan2(-Math.sin(a), Math.cos(a));
  s.bank = 0.22; s.pitch = Math.sin(t * 0.5) * 0.05; s.speed = 14;
  s.apply(dt, 'fly');
  s.trail(dt);
  // kamera: wolny przelot, raz przy saniach, raz z oddali na miasto
  const ca = t * 0.05 + 0.6;
  const close = (Math.sin(t * 0.09) + 1) / 2;
  const far = _v.set(Math.cos(ca) * 95, 42, Math.sin(ca) * 95);
  const near = _l.copy(s.pos).add(new THREE.Vector3(Math.cos(a + 0.6) * 14, 4, Math.sin(a + 0.6) * 14));
  const pos = far.clone().lerp(near, smooth(close));
  const look = new THREE.Vector3(0, 6, 0).lerp(s.pos, 0.35 + close * 0.6);
  game.cam.set(pos, look);
  game.cam.fovKick = 0;
}

// Ujęcia intro
export function introCinematic(game) {
  const town = game.town, s = game.sleigh, h0 = town.houses[0];
  let interior = null;
  const shots = [
    { d: 3.4, text: 'Wigilia. Miasteczko zasypia pod śniegiem…', fn: (k) => {
      const a = 0.9 + k * 0.5;
      game.cam.set(new THREE.Vector3(Math.cos(a) * 60, 30 - k * 8, Math.sin(a) * 60), new THREE.Vector3(0, 8, 0));
      s.pos.set(-60 + k * 30, 32, 40 - k * 10); s.heading = Math.PI * 0.6;
    } },
    { d: 3.2, text: '…ale nie wszyscy śpią. Ten Mikołaj ma w tym roku zupełnie inny plan.', fn: (k) => {
      s.pos.set(-30 + k * 22, 31 - k * 6, 30 - k * 8); s.heading = Math.PI * 0.6 + k * 0.4;
      const side = new THREE.Vector3(Math.cos(s.heading) * 5, 1.5, -Math.sin(s.heading) * 5);
      const fwd = new THREE.Vector3(Math.sin(s.heading), 0, Math.cos(s.heading));
      game.cam.set(s.pos.clone().add(side).addScaledVector(fwd, 5 - k * 3), s.pos.clone().add(new THREE.Vector3(0, 1.4, 0)));
    } },
    { d: 3.4, text: 'Przez okno widać choinkę… i prezenty. Dużo cudzych prezentów.', start: () => {
      interior = new HouseInterior(game, h0);
      interior.agents.forEach((a) => a.update(0.016));
      game.r.setScene(interior.scene);
      game.introInterior = interior;
    }, fn: (k, dt) => {
      const tr = interior.tree?.pos || new THREE.Vector3(1, 0, 9);
      interior.update(dt, game.time);
      const from = new THREE.Vector3(tr.x + 4.2, 1.7, tr.z - 2.2), to = new THREE.Vector3(tr.x + 2.0, 1.2, tr.z - 1.0);
      game.cam.set(from.lerp(to, easeInOut(k)), tr.clone().add(new THREE.Vector3(0, 0.7, 0)));
      game.r.grade.uniforms.uHide.value = 0.55;
    }, end: () => {
      game.r.grade.uniforms.uHide.value = 0;
      game.r.setScene(town.scene);
      interior.dispose(); game.introInterior = null;
    } },
    { d: 3.2, text: 'Ho, ho… hop! Czas na Świąteczny Skok.', fn: (k) => {
      s.pos.set(h0.cx + 30 - k * 10, h0.ridge + 16, h0.cz + 28 - k * 8); s.heading = Math.PI * 1.25;
      const back = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
      const p = s.pos.clone().addScaledVector(back, lerp(4, 12, easeInOut(k))).add(new THREE.Vector3(0, lerp(1.5, 4.5, k), 0));
      game.cam.set(p, s.pos.clone().add(new THREE.Vector3(0, 2, 0)));
    } },
  ];
  let i = -1, t0 = 0;
  const total = shots.reduce((a, b) => a + b.d, 0);
  return {
    dur: total, skippable: true, letterbox: true,
    start: () => { game.audio.setMood('menu'); game.audio.play('hohoho', null, 0.8); },
    update: (k, dt) => {
      const t = k * total;
      let acc = 0, j = 0;
      for (; j < shots.length; j++) { if (t < acc + shots[j].d) break; acc += shots[j].d; }
      j = Math.min(j, shots.length - 1);
      if (j !== i) { if (i >= 0) shots[i].end?.(); i = j; t0 = acc; shots[i].start?.(); game.ui.subtitle(shots[i].text); }
      const kk = clamp((t - t0) / shots[i].d, 0, 1);
      shots[i].fn(kk, dt);
      s.speed = 14; s.apply(dt, 'fly'); s.trail(dt);
    },
    done: () => { if (game.introInterior) shots[2].end(); game.ui.subtitle(''); },
  };
}
