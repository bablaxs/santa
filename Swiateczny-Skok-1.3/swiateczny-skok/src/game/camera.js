// Kamera trzecioosobowa: orbita z kolizjami, pościg za saniami, ujęcia filmowe, wstrząsy.
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp } from '../core/util.js';

const _v = new THREE.Vector3(), _t = new THREE.Vector3();

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.yaw = Math.PI; this.pitch = 0.25;
    this.dist = 4.5; this.curDist = 4.5;
    this.target = new THREE.Vector3();
    this.pos = new THREE.Vector3(0, 10, 10);
    this.look = new THREE.Vector3();
    this.fovBase = 62; this.fovKick = 0; this.fov = 62;
    this.shakeAmt = 0; this.shakeOn = true;
    this.idleMouse = 0;
    this.roll = 0;
  }
  shake(a) { if (this.shakeOn) this.shakeAmt = Math.max(this.shakeAmt, a); }
  mouse(m, minP = -0.6, maxP = 1.2) {
    this.yaw -= m.x; this.pitch = clamp(this.pitch + m.y, minP, maxP);
    if (Math.abs(m.x) + Math.abs(m.y) > 0.0005) this.idleMouse = 0;
  }

  // Orbita wokół celu z unikaniem przenikania przez ściany
  orbit(dt, target, world, o = {}) {
    const dist = o.dist ?? this.dist, h = o.height ?? 1.55, side = o.side ?? 0.45;
    this.target.lerp(target, 1 - Math.exp(-(o.follow ?? 18) * dt));
    _t.set(this.target.x, this.target.y + h, this.target.z);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // dir wskazuje od celu do kamery
    const dir = _v.set(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
    // przesunięcie przez ramię
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    _t.x -= rx * side; _t.z -= rz * side;
    let want = dist;
    if (world) {
      const hit = world.raycast(_t.x, _t.y, _t.z, dir.x, dir.y, dir.z, dist + 0.3, 'cam');
      if (hit < dist + 0.3) want = Math.max(0.35, hit - 0.3);
    }
    this.curDist = want < this.curDist ? want : damp(this.curDist, want, 4, dt);
    this.pos.set(_t.x + dir.x * this.curDist, _t.y + dir.y * this.curDist, _t.z + dir.z * this.curDist);
    // przy ścianie: unieś kamerę ponad ramię, by nie wchodzić w postać
    if (this.curDist < 1.2) this.pos.y = Math.min(this.pos.y + (1.2 - this.curDist) * 0.6, _t.y + 1.0);
    if (o.minY !== undefined && this.pos.y < o.minY) this.pos.y = o.minY;
    this.look.copy(_t);
    this.roll = damp(this.roll, 0, 5, dt);
  }

  // Kamera za saniami – automatyczne powracanie za plecy
  chase(dt, sleighPos, heading, speed, world, o = {}) {
    this.idleMouse += dt;
    if (this.idleMouse > 1.2) this.yaw = dampAngle(this.yaw, heading, 2.2, dt);
    const dist = (o.dist ?? 11) + speed * 0.12;
    this.pitch = clamp(this.pitch, -0.35, 1.25);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = _v.set(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
    _t.set(sleighPos.x, sleighPos.y + 2.8, sleighPos.z);
    this.target.copy(_t);
    let want = dist;
    if (world) { const hit = world.raycast(_t.x, _t.y, _t.z, dir.x, dir.y, dir.z, dist, 'cam'); if (hit < dist) want = Math.max(2, hit - 0.5); }
    this.curDist = want < this.curDist ? want : damp(this.curDist, want, 3, dt);
    const desired = _t.clone().addScaledVector(dir, this.curDist);
    if (desired.y < 1) desired.y = 1;
    this.pos.lerp(desired, 1 - Math.exp(-10 * dt));
    this.look.lerp(_t, 1 - Math.exp(-14 * dt));
    this.roll = damp(this.roll, o.roll ?? 0, 3, dt);
  }

  set(pos, look) { this.pos.copy(pos); this.look.copy(look); }

  apply(dt, t) {
    const c = this.cam;
    c.position.copy(this.pos);
    if (this.shakeAmt > 0.001) {
      c.position.x += (Math.random() - 0.5) * this.shakeAmt; c.position.y += (Math.random() - 0.5) * this.shakeAmt; c.position.z += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt = damp(this.shakeAmt, 0, 6, dt);
    }
    c.up.set(0, 1, 0);
    c.lookAt(this.look);
    if (Math.abs(this.roll) > 0.001) c.rotateZ(this.roll);
    this.fov = damp(this.fov, this.fovBase + this.fovKick, 4, dt);
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
