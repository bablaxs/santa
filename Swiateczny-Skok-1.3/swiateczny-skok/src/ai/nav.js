// Pathfinding A* na siatce nawigacyjnej (wiele pięter połączonych schodami).
class Heap {
  constructor() { this.a = []; }
  push(n, f) { const a = this.a; a.push([f, n]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top[1];
  }
  get size() { return this.a.length; }
}

export class NavGrid {
  // floors: [{y, minX,maxX,minZ,maxZ}] – każde piętro ma własną siatkę
  constructor(floors, cell = 0.5) {
    this.cell = cell;
    this.floors = floors.map((f) => {
      const w = Math.ceil((f.maxX - f.minX) / cell), h = Math.ceil((f.maxZ - f.minZ) / cell);
      return { ...f, w, h, block: new Uint8Array(w * h), cost: new Float32Array(w * h).fill(1) };
    });
    this.links = []; // {a:{f,i,j}, b:{f,i,j}}
    this.offset = [];
    let o = 0;
    for (const f of this.floors) { this.offset.push(o); o += f.w * f.h; }
    this.total = o;
  }

  // Oznacz zablokowane komórki na podstawie kolizji świata.
  bake(world, radius = 0.3, filter = (b) => b.solid && !b.door && !b.navIgnore) {
    for (const [fi, f] of this.floors.entries()) {
      f.block.fill(0);
      for (const b of world.all) {
        if (!filter(b)) continue;
        if (b.maxY <= f.y + 0.25 || b.minY >= f.y + 1.6) continue;
        const i0 = Math.floor((b.minX - radius - f.minX) / this.cell), i1 = Math.floor((b.maxX + radius - f.minX) / this.cell);
        const j0 = Math.floor((b.minZ - radius - f.minZ) / this.cell), j1 = Math.floor((b.maxZ + radius - f.minZ) / this.cell);
        for (let i = Math.max(0, i0); i <= Math.min(f.w - 1, i1); i++)
          for (let j = Math.max(0, j0); j <= Math.min(f.h - 1, j1); j++) {
            const cx = f.minX + (i + 0.5) * this.cell, cz = f.minZ + (j + 0.5) * this.cell;
            if (cx > b.minX - radius && cx < b.maxX + radius && cz > b.minZ - radius && cz < b.maxZ + radius) f.block[i + j * f.w] = 1;
          }
      }
      // granice obszaru
      for (let i = 0; i < f.w; i++) { f.block[i] = 1; f.block[i + (f.h - 1) * f.w] = 1; }
      for (let j = 0; j < f.h; j++) { f.block[j * f.w] = 1; f.block[f.w - 1 + j * f.w] = 1; }
    }
  }

  floorOf(y) {
    let best = 0, bd = 1e9;
    this.floors.forEach((f, i) => { const d = Math.abs(f.y - y); if (y >= f.y - 0.6 && d < bd) { bd = d; best = i; } });
    return best;
  }

  cellOf(x, z, fi) {
    const f = this.floors[fi];
    return { f: fi, i: Math.floor((x - f.minX) / this.cell), j: Math.floor((z - f.minZ) / this.cell) };
  }
  walkable(fi, i, j) {
    const f = this.floors[fi];
    return i >= 0 && j >= 0 && i < f.w && j < f.h && !f.block[i + j * f.w];
  }
  center(fi, i, j) {
    const f = this.floors[fi];
    return { x: f.minX + (i + 0.5) * this.cell, y: f.y, z: f.minZ + (j + 0.5) * this.cell, f: fi };
  }
  link(ax, az, af, bx, bz, bf) {
    this.links.push({ a: this.cellOf(ax, az, af), b: this.cellOf(bx, bz, bf) });
  }

  nearestFree(c, maxR = 6) {
    if (this.walkable(c.f, c.i, c.j)) return c;
    for (let r = 1; r <= maxR; r++)
      for (let di = -r; di <= r; di++)
        for (let dj = -r; dj <= r; dj++) {
          if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
          if (this.walkable(c.f, c.i + di, c.j + dj)) return { f: c.f, i: c.i + di, j: c.j + dj };
        }
    return null;
  }

  isWalkablePoint(x, z, y) {
    const fi = this.floorOf(y);
    const c = this.cellOf(x, z, fi);
    return this.walkable(c.f, c.i, c.j);
  }

  // A* – zwraca listę punktów świata
  find(sx, sy, sz, tx, ty, tz, maxIter = 20000) {
    let s = this.cellOf(sx, sz, this.floorOf(sy));
    let t = this.cellOf(tx, tz, this.floorOf(ty));
    s = this.nearestFree(s); t = this.nearestFree(t, 10);
    if (!s || !t) return null;
    const key = (c) => this.offset[c.f] + c.i + c.j * this.floors[c.f].w;
    const sk = key(s), tk = key(t);
    const g = new Map([[sk, 0]]), came = new Map(), nodes = new Map([[sk, s]]);
    const heap = new Heap();
    const h = (c) => {
      const di = Math.abs(c.i - t.i), dj = Math.abs(c.j - t.j);
      return (Math.max(di, dj) + 0.414 * Math.min(di, dj)) + Math.abs(c.f - t.f) * 4;
    };
    heap.push(s, h(s));
    const closed = new Set();
    let it = 0, found = false;
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.size && it++ < maxIter) {
      const c = heap.pop();
      const ck = key(c);
      if (closed.has(ck)) continue;
      if (ck === tk) { found = true; break; }
      closed.add(ck);
      const gc = g.get(ck);
      const f = this.floors[c.f];
      const visit = (n, cost) => {
        const nk = key(n);
        if (closed.has(nk)) return;
        const ng = gc + cost;
        if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, ck); nodes.set(nk, n); heap.push(n, ng + h(n)); }
      };
      for (const [di, dj, cost] of dirs) {
        const ni = c.i + di, nj = c.j + dj;
        if (!this.walkable(c.f, ni, nj)) continue;
        if (di && dj && (!this.walkable(c.f, c.i + di, c.j) || !this.walkable(c.f, c.i, c.j + dj))) continue;
        visit({ f: c.f, i: ni, j: nj }, cost * f.cost[ni + nj * f.w]);
      }
      for (const l of this.links) {
        if (l.a.f === c.f && Math.abs(l.a.i - c.i) <= 1 && Math.abs(l.a.j - c.j) <= 1) visit(l.b, 2);
        else if (l.b.f === c.f && Math.abs(l.b.i - c.i) <= 1 && Math.abs(l.b.j - c.j) <= 1) visit(l.a, 2);
      }
    }
    if (!found) return null;
    const path = [];
    let k = tk;
    while (k !== undefined) { const n = nodes.get(k); path.push(this.center(n.f, n.i, n.j)); k = came.get(k); }
    path.reverse();
    return this.smooth(path);
  }

  // Wygładzanie ścieżki – pomija punkty, gdy jest prosta linia przejścia.
  smooth(path) {
    if (path.length < 3) return path;
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      while (j > i + 1 && !(path[j].f === path[i].f && this.clear(path[i], path[j]))) j--;
      out.push(path[j]);
      i = j;
    }
    return out;
  }
  clear(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / (this.cell * 0.4));
    for (let k = 1; k < n; k++) {
      const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
      const c = this.cellOf(x, z, a.f);
      if (!this.walkable(a.f, c.i, c.j)) return false;
    }
    return true;
  }

  randomPoint(fi = null, rnd = Math.random) {
    for (let k = 0; k < 200; k++) {
      const f = fi ?? Math.floor(rnd() * this.floors.length), F = this.floors[f];
      const i = Math.floor(rnd() * F.w), j = Math.floor(rnd() * F.h);
      if (this.walkable(f, i, j)) return this.center(f, i, j);
    }
    return null;
  }
}
