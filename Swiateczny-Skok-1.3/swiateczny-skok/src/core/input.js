// Obsługa klawiatury i myszy (pointer lock).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mx = 0; this.my = 0;
    this.wheel = 0;
    this.mouseDown = false; this.mouseClicked = false;
    this.sensitivity = 1;
    this.invertY = false;
    this.locked = false;
    this.enabled = true;
    this.onAnyKey = null;
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault();
      if (e.ctrlKey && ['KeyW', 'KeyS', 'KeyD', 'KeyA', 'KeyF', 'KeyQ', 'KeyE', 'KeyR'].includes(e.code)) e.preventDefault();
      this.onAnyKey?.(e);
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => { this.down.delete(e.code); this.released.add(e.code); });
    addEventListener('blur', () => { this.down.clear(); });
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mx += e.movementX || 0;
      this.my += e.movementY || 0;
    });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    canvas.addEventListener('mousedown', (e) => { this.mouseDown = true; this.mouseClicked = true; });
    addEventListener('mouseup', () => { this.mouseDown = false; });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });
  }
  lock() {
    if (!this.locked && this.canvas.requestPointerLock) {
      try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignoruj */ }
    }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  key(c) { return this.enabled && this.down.has(c); }
  tap(c) { return this.enabled && this.pressed.has(c); }
  up(c) { return this.enabled && this.released.has(c); }
  get sprint() { return this.key('ShiftLeft') || this.key('ShiftRight') || (this.enabled && !!this.touchSprint); }
  get crouch() { return this.key('ControlLeft') || this.key('ControlRight') || this.key('KeyC') || (this.enabled && !!this.touchSneak); }
  axis() {
    if (this.stick?.on && this.enabled) {
      const m = Math.hypot(this.stick.x, this.stick.y);
      if (m > 0.15) return { x: this.stick.x, y: this.stick.y };
    }
    const x = (this.key('KeyD') || this.key('ArrowRight') ? 1 : 0) - (this.key('KeyA') || this.key('ArrowLeft') ? 1 : 0);
    const y = (this.key('KeyW') || this.key('ArrowUp') ? 1 : 0) - (this.key('KeyS') || this.key('ArrowDown') ? 1 : 0);
    return { x, y };
  }
  consumeMouse() {
    const s = 0.0024 * this.sensitivity;
    const r = { x: this.mx * s, y: this.my * s * (this.invertY ? -1 : 1) };
    this.mx = 0; this.my = 0;
    return r;
  }
  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.mouseClicked = false; this.wheel = 0;
  }
}
