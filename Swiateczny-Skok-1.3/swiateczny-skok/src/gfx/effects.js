// Efekty: niebo z gwiazdami i księżycem, śnieg, dym, iskry, ogień, ślady na śniegu, ikonki nad głowami.
import * as THREE from 'three';
import { Tex } from './textures.js';

// ---------------- NIEBO ----------------
export function createSky(opts = {}) {
  const g = new THREE.Group();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(opts.top ?? 0x050b24) }, mid: { value: new THREE.Color(opts.mid ?? 0x14245a) }, bottom: { value: new THREE.Color(opts.bottom ?? 0x3a4f8f) }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top, mid, bottom; uniform float uTime; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = mix(bottom, mid, smoothstep(-0.05, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.9, h));
      // delikatna zorza
      float a = sin(vP.x * 4.0 + uTime * 0.1) * 0.5 + 0.5; float band = smoothstep(0.15, 0.35, h) * smoothstep(0.6, 0.35, h) * a * smoothstep(0.2,1.0, sin(vP.z*3.0 + uTime*0.05)*0.5+0.5);
      c += vec3(0.05, 0.25, 0.18) * band * 0.35;
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
  sky.renderOrder = -10;
  g.add(sky);
  // gwiazdy
  const n = 1800, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = Math.random() * 0.85 + 0.08;
    const th = u * Math.PI * 2, y = v;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * r * 380, y * 380, Math.sin(th) * r * 380], i * 3);
    sz[i] = Math.random() < 0.06 ? 3.2 : 1 + Math.random() * 1.6; ph[i] = Math.random() * 10;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  sg.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute float size; attribute float phase; uniform float uTime; varying float vA;
      void main(){ vA = 0.55 + 0.45 * sin(uTime * (1.0 + phase*0.3) + phase * 6.0); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * 1.6; gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.9999; }`,
    fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * 1.6, a * vA); }`,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.renderOrder = -9;
  g.add(stars);
  // księżyc
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.moon(), color: 0xffffff, fog: false, depthWrite: false, toneMapped: false, transparent: true }));
  moon.material.color.setScalar(1.8);
  moon.position.set(-160, 170, -260);
  moon.scale.setScalar(70);
  moon.renderOrder = -8;
  g.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.flare(), color: 0x8aa4ff, fog: false, depthWrite: false, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending }));
  halo.position.copy(moon.position); halo.scale.setScalar(220); halo.renderOrder = -8;
  g.add(halo);
  g.moon = moon;
  g.update = (t, camPos) => { skyMat.uniforms.uTime.value = t; starMat.uniforms.uTime.value = t; g.position.copy(camPos); };
  return g;
}

// ---------------- ŚNIEG ----------------
export class Snow {
  constructor(count = 4000, range = 40, opts = {}) {
    this.range = range;
    const pos = new Float32Array(count * 3), rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * range; pos[i * 3 + 1] = Math.random() * range * 0.6; pos[i * 3 + 2] = (Math.random() - 0.5) * range; rnd[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uRange: { value: range }, uWind: { value: new THREE.Vector2(0.6, 0.2) }, uSpeed: { value: opts.speed ?? 1.2 }, uSize: { value: opts.size ?? 1 }, uOpacity: { value: opts.opacity ?? 0.9 } },
      vertexShader: `attribute float rnd; uniform float uTime, uRange, uSpeed, uSize; uniform vec3 uCenter; uniform vec2 uWind; varying float vA;
        void main(){
          vec3 p = position;
          float h = uRange * 0.6;
          p.y = mod(p.y - uTime * uSpeed * (0.6 + rnd * 0.6) - uCenter.y + h * 10.0, h) + uCenter.y - h * 0.35;
          p.x += sin(uTime * (0.5 + rnd) + rnd * 20.0) * 0.6 + uWind.x * uTime;
          p.z += cos(uTime * (0.4 + rnd) + rnd * 13.0) * 0.6 + uWind.y * uTime;
          p.x = mod(p.x - uCenter.x + uRange * 0.5, uRange) + uCenter.x - uRange * 0.5;
          p.z = mod(p.z - uCenter.z + uRange * 0.5, uRange) + uCenter.z - uRange * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (40.0 + rnd * 50.0) / -mv.z;
          vA = smoothstep(uRange * 0.5, uRange * 0.2, length(p.xz - uCenter.xz)) * smoothstep(0.3, 1.5, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uOpacity; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d); gl_FragColor = vec4(vec3(1.0), a * vA * uOpacity); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  update(t, center) { this.mat.uniforms.uTime.value = t; this.mat.uniforms.uCenter.value.copy(center); }
}

// ---------------- CZĄSTECZKI ----------------
export class Particles {
  constructor(max = 800, additive = false) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.base = new Float32Array(max * 4);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.i = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color4', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: innerHeight * 0.5 } },
      vertexShader: `attribute vec4 color4; attribute float size; uniform float uScale; varying vec4 vC;
        void main(){ vC = color4; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
    });
    if (additive) mat.toneMapped = false;
    this.mat = mat;
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, a = 1, o = {}) {
    const i = this.i; this.i = (this.i + 1) % this.max;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.grow[i] = o.grow ?? 0;
    this.base.set([r, g, b, a], i * 4); this.drag[i] = o.drag ?? 0.5; this.grav[i] = o.grav ?? 0;
  }
  update(dt) {
    const { pos, vel, life, col, base, size } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
      life[i] -= dt;
      const k = Math.max(0, life[i] / this.maxLife[i]);
      const d = Math.exp(-this.drag[i] * dt);
      vel[i * 3] *= d; vel[i * 3 + 1] = vel[i * 3 + 1] * d - this.grav[i] * dt; vel[i * 3 + 2] *= d;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      size[i] += this.grow[i] * dt;
      col[i * 4] = base[i * 4]; col[i * 4 + 1] = base[i * 4 + 1]; col[i * 4 + 2] = base[i * 4 + 2];
      const fadeIn = Math.min(1, (1 - k) * 6);
      col[i * 4 + 3] = base[i * 4 + 3] * Math.min(k * 1.5, 1) * fadeIn;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color4.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.mat.uniforms.uScale.value = innerHeight * 0.5;
  }
  clear() { this.life.fill(0); }
}

// ---------------- OGIEŃ ----------------
const fireMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  uniforms: { uTime: { value: 0 }, uPower: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform float uTime, uPower; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec2 uv = vUv; float t = uTime;
      float f = n(vec2(uv.x * 5.0, uv.y * 4.0 - t * 3.5)) * 0.6 + n(vec2(uv.x * 11.0, uv.y * 9.0 - t * 6.0)) * 0.4;
      float shape = (1.0 - abs(uv.x - 0.5) * 2.2) - uv.y * 1.05 / max(uPower, 0.05);
      float fire = smoothstep(0.0, 0.45, shape + f * 0.55 - 0.25);
      vec3 col = mix(vec3(1.0, 0.25, 0.02), vec3(1.0, 0.85, 0.35), smoothstep(0.2, 0.9, fire));
      gl_FragColor = vec4(col * 2.2, fire * uPower);
    }`,
});
export function createFire(w = 0.7, h = 0.8) {
  const g = new THREE.Group();
  const mat = fireMat();
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    p.position.y = h / 2; p.rotation.y = i * Math.PI / 3;
    g.add(p);
  }
  // polana
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w * 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 1, emissive: 0x501000, emissiveIntensity: 0.6 }));
    log.rotation.z = Math.PI / 2; log.rotation.y = i * 1.1; log.position.y = 0.05 + (i === 2 ? 0.08 : 0);
    g.add(log);
  }
  const light = new THREE.PointLight(0xff8a3a, 6, 7, 1.6);
  light.position.set(0, 0.5, 0.4);
  g.add(light);
  g.light = light; g.mat = mat; g.power = 1; g.target = 1;
  g.update = (t, dt) => {
    g.power += (g.target - g.power) * Math.min(1, dt * 2);
    mat.uniforms.uTime.value = t; mat.uniforms.uPower.value = g.power;
    light.intensity = g.power * (5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.9 + Math.random() * 0.6);
  };
  return g;
}

// ---------------- ŚLADY NA ŚNIEGU ----------------
export class Footprints {
  constructor(max = 300) {
    this.max = max;
    const mat = new THREE.MeshBasicMaterial({ map: Tex.footprint(), color: 0x6a7bb0, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.34).rotateX(-Math.PI / 2), mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.i = 0;
    this.m = new THREE.Matrix4();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, zero);
  }
  add(x, y, z, ry, s = 1) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    this.m.compose(new THREE.Vector3(x, y + 0.02, z), q, new THREE.Vector3(s, 1, s));
    this.mesh.setMatrixAt(this.i, this.m);
    this.i = (this.i + 1) % this.max;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------- IKONKI (! ? Zzz) ----------------
const emoteCache = {};
function emoteTex(text, color) {
  const key = text + color;
  if (emoteCache[key]) return emoteCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 92px Fredoka, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.strokeStyle = '#1a1030'; g.strokeText(text, 64, 70);
  g.fillStyle = color; g.fillText(text, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (emoteCache[key] = t);
}
export function createEmote() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoteTex('?', '#ffd166'), depthTest: false, transparent: true, toneMapped: false }));
  s.scale.setScalar(0.5); s.renderOrder = 20; s.visible = false;
  s.current = '';
  s.set = (text, color = '#ffd166') => {
    if (!text) { s.visible = false; s.current = ''; return; }
    s.visible = true;
    if (s.current !== text + color) { s.material.map = emoteTex(text, color); s.current = text + color; s.pop = 0; }
  };
  s.pop = 1;
  s.tick = (dt) => { s.pop = Math.min(1, s.pop + dt * 5); const k = s.pop < 1 ? 1 + Math.sin(s.pop * Math.PI) * 0.6 : 1; s.scale.setScalar(0.5 * k); };
  return s;
}

// Pasek świadomości nad głową (wypełniający się przy wykrywaniu).
export function createAwareBar() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 24;
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  s.scale.set(0.8, 0.15, 1); s.renderOrder = 21; s.visible = false;
  let last = -1;
  s.set = (v, color = '#ffd166') => {
    if (v <= 0.01) { s.visible = false; return; }
    s.visible = true;
    const q = Math.round(v * 40);
    if (q === last) return; last = q;
    const g = c.getContext('2d'); g.clearRect(0, 0, 128, 24);
    g.fillStyle = 'rgba(20,14,40,0.85)'; g.beginPath(); g.roundRect(2, 2, 124, 20, 10); g.fill();
    g.fillStyle = v > 0.99 ? '#ff4d5e' : color; g.beginPath(); g.roundRect(5, 5, 118 * v, 14, 7); g.fill();
    tex.needsUpdate = true;
  };
  return s;
}
