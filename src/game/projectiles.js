// Rzucane przedmioty (bombki, kiełbaski) – lecą po paraboli i hałasują przy upadku.
import * as THREE from 'three';
import { Geo, mesh } from '../gfx/builder.js';

export class Projectiles {
  constructor(game) { this.game = game; this.list = []; }
  throw(loc, from, dir, kind = 'bauble', power = 9) {
    let m;
    if (kind === 'treat') {
      m = new THREE.Group();
      const s = mesh(Geo.capsule(0.05, 0.18), 0xc0583a); s.rotation.z = Math.PI / 2; m.add(s);
    } else {
      m = new THREE.Group();
      m.add(mesh(Geo.sphere(12), [0xd7263d, 0x1b998b, 0xffd166, 0x2e86ab][Math.floor(Math.random() * 4)], { rough: 0.2, metal: 0.4 }));
      m.children[0].scale.setScalar(0.16);
      const cap = mesh(Geo.cyl(8), 0xffd166, { metal: 0.8 }); cap.scale.set(0.05, 0.04, 0.05); cap.position.y = 0.09; m.add(cap);
    }
    m.position.copy(from);
    loc.scene.add(m);
    this.list.push({ m, loc, vel: dir.clone().multiplyScalar(power).add(new THREE.Vector3(0, 3.2, 0)), kind, life: 6, landed: false });
    this.game.audio.play('throw', from, 0.8);
  }
  update(dt) {
    for (const p of this.list) {
      if (p.landed) { p.life -= dt; if (p.life < 0) { p.loc.scene.remove(p.m); p.dead = true; } continue; }
      p.vel.y -= 14 * dt;
      const prev = p.m.position.clone();
      p.m.position.addScaledVector(p.vel, dt);
      p.m.rotation.x += dt * 8; p.m.rotation.z += dt * 5;
      const w = p.loc.world;
      const pos = p.m.position;
      // kolizja ze ścianami
      const dir = pos.clone().sub(prev); const len = dir.length();
      if (len > 1e-4) {
        dir.divideScalar(len);
        const hit = w.raycast(prev.x, prev.y, prev.z, dir.x, dir.y, dir.z, len, 'solid');
        if (hit < len) { pos.copy(prev).addScaledVector(dir, Math.max(0, hit - 0.1)); p.vel.x *= -0.3; p.vel.z *= -0.3; }
      }
      const g = p.loc.groundAt(pos.x, pos.z, pos.y + 0.2);
      if (pos.y <= g + 0.08) {
        pos.y = g + 0.08;
        p.landed = true;
        p.life = p.kind === 'treat' ? 14 : 4;
        this.onLand(p);
      }
    }
    this.list = this.list.filter((p) => !p.dead);
  }
  onLand(p) {
    const g = this.game, pos = p.m.position;
    if (p.kind === 'treat') {
      g.audio.play('thud', pos, 0.3);
      p.loc.emitNoise(pos, 25, 'treat');
      p.loc.onTreat?.(pos.clone(), p);
    } else {
      g.audio.play('bauble', pos, 1);
      const loud = g.data.upgrades.includes('bell') ? 85 : 60;
      p.loc.emitNoise(pos, loud, 'distraction');
      if (g.data.upgrades.includes('bell')) setTimeout(() => { if (p.loc === g.loc) { g.audio.play('bells', pos, 0.8); p.loc.emitNoise(pos, 55, 'distraction'); } }, 900);
      p.m.children[0].scale.set(0.2, 0.05, 0.2);
      for (let i = 0; i < 12; i++) p.loc.sparks.emit(pos.x, pos.y + 0.05, pos.z, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, 0.6, 0.06, 1, 0.9, 0.5, 1, { grav: 6 });
    }
  }
  clear(loc) { for (const p of this.list) if (!loc || p.loc === loc) { p.loc.scene.remove(p.m); p.dead = true; } this.list = this.list.filter((p) => !p.dead); }
  treatsIn(loc) { return this.list.filter((p) => p.loc === loc && p.kind === 'treat' && p.landed && p.life > 0); }
}
