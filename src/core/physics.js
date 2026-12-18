// Prosty i szybki system kolizji: prostopadłościany AABB w siatce przestrzennej.
// Gracz, NPC i kamera korzystają z tych samych danych.
export class CollisionWorld {
  constructor(cell = 4) {
    this.cell = cell;
    this.grid = new Map();
    this.dynamic = new Set();
    this.all = new Set();
    this._stamp = 0;
  }

  // box: {minX,maxX,minY,maxY,minZ,maxZ, solid, sight, cam, heightAt, tag, ref, dynamic}
  add(b) {
    b.solid ??= true; b.sight ??= true; b.cam ??= true; b.enabled ??= true;
    b._s = 0;
    this.all.add(b);
    if (b.dynamic) { this.dynamic.add(b); return b; }
    const c = this.cell;
    for (let i = Math.floor(b.minX / c); i <= Math.floor(b.maxX / c); i++)
      for (let j = Math.floor(b.minZ / c); j <= Math.floor(b.maxZ / c); j++) {
        const k = i * 73856 + j;
        let arr = this.grid.get(k);
        if (!arr) this.grid.set(k, (arr = []));
        arr.push(b);
      }
    return b;
  }

  addBox(cx, cy, cz, sx, sy, sz, opts = {}) {
    return this.add({ minX: cx - sx / 2, maxX: cx + sx / 2, minY: cy - sy / 2, maxY: cy + sy / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, ...opts });
  }

  remove(b) {
    this.all.delete(b);
    if (b.dynamic) { this.dynamic.delete(b); return; }
    for (const arr of this.grid.values()) { const i = arr.indexOf(b); if (i >= 0) arr.splice(i, 1); }
  }

  query(minX, maxX, minZ, maxZ, out = []) {
    out.length = 0;
    const st = ++this._stamp, c = this.cell;
    for (let i = Math.floor(minX / c); i <= Math.floor(maxX / c); i++)
      for (let j = Math.floor(minZ / c); j <= Math.floor(maxZ / c); j++) {
        const arr = this.grid.get(i * 73856 + j);
        if (!arr) continue;
        for (const b of arr) {
          if (b._s === st || !b.enabled) continue;
          b._s = st;
          if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
          out.push(b);
        }
      }
    for (const b of this.dynamic) {
      if (!b.enabled) continue;
      if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
      out.push(b);
    }
    return out;
  }

  top(b, x, z) { return b.heightAt ? b.heightAt(x, z) : b.maxY; }

  // Najwyższa powierzchnia pod punktem, na którą można wejść.
  groundAt(x, z, feetY, step = 0.45, base = 0) {
    let g = base;
    const list = this.query(x - 0.05, x + 0.05, z - 0.05, z + 0.05, this._q1 || (this._q1 = []));
    for (const b of list) {
      if (!b.solid || b.noStand) continue;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      const t = this.top(b, x, z);
      if (t <= feetY + step && t > g) g = t;
    }
    return g;
  }

  // Wypycha okrąg (gracz/NPC) z przeszkód. Zwraca true, jeśli doszło do kolizji.
  resolve(pos, r, height, step = 0.45, filter = null) {
    let hit = false;
    const list = this.query(pos.x - r - 0.1, pos.x + r + 0.1, pos.z - r - 0.1, pos.z + r + 0.1, this._q2 || (this._q2 = []));
    for (let pass = 0; pass < 2; pass++) {
      for (const b of list) {
        if (!b.solid) continue;
        if (filter && !filter(b)) continue;
        const t = this.top(b, pos.x, pos.z);
        if (t <= pos.y + step || b.minY >= pos.y + height) continue;
        const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        b.onTouch?.(b);
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = r - d;
          pos.x += (dx / d) * push; pos.z += (dz / d) * push;
        } else {
          // środek wewnątrz – wypchnij po najkrótszej osi
          const l = pos.x - b.minX, rr = b.maxX - pos.x, n = pos.z - b.minZ, f = b.maxZ - pos.z;
          const m = Math.min(l, rr, n, f);
          if (m === l) pos.x = b.minX - r; else if (m === rr) pos.x = b.maxX + r; else if (m === n) pos.z = b.minZ - r; else pos.z = b.maxZ + r;
        }
      }
    }
    return hit;
  }

  // Promień vs AABB (test płyt). Zwraca odległość do najbliższego trafienia.
  raycast(ox, oy, oz, dx, dy, dz, maxD, kind = 'sight', ignore = null) {
    const minX = Math.min(ox, ox + dx * maxD), maxX = Math.max(ox, ox + dx * maxD);
    const minZ = Math.min(oz, oz + dz * maxD), maxZ = Math.max(oz, oz + dz * maxD);
    const list = this.query(minX, maxX, minZ, maxZ, this._q3 || (this._q3 = []));
    let best = maxD, hitBox = null;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    for (const b of list) {
      if (!b[kind] || b === ignore) continue;
      let t1 = (b.minX - ox) * ix, t2 = (b.maxX - ox) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (b.minY - oy) * iy; t2 = (b.maxY - oy) * iy;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (b.minZ - oz) * iz; t2 = (b.maxZ - oz) * iz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax >= Math.max(tmin, 0) && tmin < best) {
        if (tmin < 0) { if (kind === 'cam') continue; best = 0; hitBox = b; break; }
        best = tmin; hitBox = b;
      }
    }
    this.lastHit = hitBox;
    return best;
  }

  lineOfSight(a, b, kind = 'sight') {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-4) return true;
    return this.raycast(a.x, a.y, a.z, dx / d, dy / d, dz / d, d, kind) >= d - 0.05;
  }

  // Ile przeszkód blokujących wzrok leży między punktami (tłumienie dźwięku przez ściany).
  countWalls(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) return 0;
    const list = this.query(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), this._q4 || (this._q4 = []));
    let n = 0;
    const y = 1.2, ix = 1 / (dx / d || 1e-9), iz = 1 / (dz / d || 1e-9);
    for (const bx of list) {
      if (!bx.wall) continue;
      if (bx.minY > y || bx.maxY < y) continue;
      let t1 = (bx.minX - a.x) * ix, t2 = (bx.maxX - a.x) * ix;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (bx.minZ - a.z) * iz; t2 = (bx.maxZ - a.z) * iz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax >= Math.max(tmin, 0) && tmin <= d) n++;
    }
    return n;
  }
}
