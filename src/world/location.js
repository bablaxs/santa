// Bazowa klasa lokacji: scena, kolizje, obiekty interaktywne, hałas i agenci AI.
import * as THREE from 'three';
import { CollisionWorld } from '../core/physics.js';
import { Particles } from '../gfx/effects.js';

export class Location {
  constructor(game, name) {
    this.game = game;
    this.name = name;
    this.scene = new THREE.Scene();
    this.world = new CollisionWorld(4);
    this.interactables = [];
    this.agents = [];
    this.noiseEvents = [];
    this.baseGround = 0;
    this.outdoor = false;
    this.smoke = new Particles(game.q.particles >= 1 ? 700 : 400, false);
    this.sparks = new Particles(600, true);
    this.scene.add(this.smoke.points, this.sparks.points);
  }
  addInteract(o) {
    o.radius ??= 1.3;
    o.enabled ??= () => true;
    o.key ??= 'KeyE';
    this.interactables.push(o);
    return o;
  }
  removeInteract(o) { const i = this.interactables.indexOf(o); if (i >= 0) this.interactables.splice(i, 1); }
  surfaceAt(x, y, z) { return { type: this.outdoor ? 'snow' : 'wood', creaky: false }; }
  lightAt(x, y, z) { return 0.5; }
  groundAt(x, z, feetY) { return this.world.groundAt(x, z, feetY, 0.45, this.baseGround); }
  // Hałas – rozchodzi się do agentów (z tłumieniem przez ściany)
  emitNoise(pos, loud, src = 'player') {
    if (loud <= 0) return;
    this.noiseEvents.push({ x: pos.x, y: pos.y, z: pos.z, loud, src, t: performance.now() });
    for (const a of this.agents) a.hear?.(pos, loud, src);
  }
  enter() {}
  exit() {}
  update(dt) { this.smoke.update(dt); this.sparks.update(dt); }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
  }
}

// Wspólna funkcja – miękkie oświetlenie nocne
export function nightLights(scene, q, opts = {}) {
  const hemi = new THREE.HemisphereLight(opts.sky ?? 0x7d8fd6, opts.ground ?? 0x2a2440, opts.hemi ?? 0.85);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(opts.moonColor ?? 0xb7c6ff, opts.moon ?? 1.1);
  moon.position.set(-40, 70, -50);
  moon.castShadow = q.shadows;
  moon.shadow.mapSize.set(q.shadowSize, q.shadowSize);
  const r = opts.shadowRange ?? 40;
  Object.assign(moon.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 220 });
  moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.04;
  moon.shadow.radius = 4;
  scene.add(moon, moon.target);
  return { hemi, moon };
}
