// Drobne narzędzia matematyczne i pomocnicze używane w całym projekcie.
import * as THREE from 'three';

export const PI = Math.PI, TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Najkrótsza różnica kątów.
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > PI) d -= TAU;
  if (d < -PI) d += TAU;
  return d;
}
export function dampAngle(a, b, lambda, dt) {
  return a + angDiff(a, b) * (1 - Math.exp(-lambda * dt));
}

// Powtarzalny generator liczb losowych (np. układ miasta).
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  const f = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  return f;
}

export function formatMoney(v) {
  return Math.round(v).toLocaleString('pl-PL') + ' zł';
}

export function easeInOut(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
export function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }

// Krzywa Catmulla-Roma dla kamer filmowych.
export function catmull(points, t) {
  const n = points.length - 1;
  const p = clamp(t, 0, 1) * n;
  const i = Math.min(Math.floor(p), n - 1);
  const f = p - i;
  const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, n)];
  const f2 = f * f, f3 = f2 * f;
  const out = new THREE.Vector3();
  for (const k of ['x', 'y', 'z']) {
    out[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f3);
  }
  return out;
}

export class Timer {
  constructor() { this.t = 0; }
}
