// Renderer WebGL, postprocessing (bloom, GTAO, SMAA) oraz ustawienia jakości.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const QUALITY = {
  niska: { pixelRatio: 1, shadows: false, shadowSize: 512, bloom: true, ao: false, aa: true, snow: 1500, particles: 0.5, lights: 3 },
  srednia: { pixelRatio: 1, shadows: true, shadowSize: 2048, bloom: true, ao: false, aa: true, snow: 3500, particles: 0.8, lights: 5 },
  wysoka: { pixelRatio: 1.25, shadows: true, shadowSize: 2048, bloom: true, ao: true, aa: true, snow: 6000, particles: 1, lights: 7 },
  ultra: { pixelRatio: 2, shadows: true, shadowSize: 4096, bloom: true, ao: true, aa: true, snow: 9000, particles: 1.2, lights: 8 },
};

// Delikatna winieta, aberracja i ziarno – „filmowy” wygląd + efekt zagrożenia.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDanger: { value: 0 },
    uHide: { value: 0 },
    uFade: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uDanger, uHide, uFade; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r = length(c);
      float ab = 0.0015 + uDanger * 0.004;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + c * ab).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - c * ab).b;
      float vig = smoothstep(0.85, 0.25 - uHide * 0.15, r * (1.0 + uHide * 0.6));
      col *= mix(0.55, 1.0, vig);
      // pulsujący czerwony brzeg przy zagrożeniu
      float pulse = 0.6 + 0.4 * sin(uTime * 7.0);
      col = mix(col, col * vec3(1.25, 0.55, 0.55), uDanger * smoothstep(0.25, 0.75, r) * pulse * 0.8);
      // chowanie: chłodniejszy, przyciemniony obraz
      col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(0.75, 0.85, 1.1), uHide * 0.45);
      col += (hash(vUv * 900.0 + uTime) - 0.5) * 0.025;
      col *= 1.0 - uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// Usuwa NaN/Inf (np. ekstremalne odblaski) zanim bloom rozmaże je po ekranie.
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (!(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b) || !(c.a == c.a)) c = vec4(0.0, 0.0, 0.0, 1.0);
      c.rgb = clamp(c.rgb, 0.0, 30.0); gl_FragColor = vec4(c.rgb, 1.0); }`,
};

export class Renderer {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.prepend(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.08, 900);
    this.scene = new THREE.Scene();
    this.qualityName = 'srednia';
    this.q = QUALITY.srednia;
    this.grade = null;
    this.build();
    addEventListener('resize', () => this.resize());
  }

  build() {
    const r = this.renderer;
    if (this.composer) this.composer.dispose?.();
    const size = new THREE.Vector2(innerWidth, innerHeight);
    this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(new ShaderPass(SanitizeShader));
    this.gtao = null; this.bloom = null; this.smaa = null;
    if (this.q.ao) {
      this.gtao = new GTAOPass(this.scene, this.camera, size.x, size.y);
      this.gtao.output = GTAOPass.OUTPUT.Default;
      this.gtao.blendIntensity = 0.85;
      this.gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1, samples: 12 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      this.composer.addPass(this.gtao);
    }
    if (this.q.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.75, 0.55, 0.82);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    if (this.q.aa) {
      this.smaa = new SMAAPass(size.x, size.y);
      this.composer.addPass(this.smaa);
    }
    this.resize();
  }

  setQuality(name) {
    this.qualityName = QUALITY[name] ? name : 'srednia';
    this.q = QUALITY[this.qualityName];
    this.renderer.shadowMap.enabled = this.q.shadows;
    this.build();
    this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
  }

  setScene(scene) {
    if (!this.envTex) { try { const pm = new THREE.PMREMGenerator(this.renderer); this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } catch (e) { this.envTex = null; } }
    if (this.envTex && !scene.environment) { scene.environment = this.envTex; scene.environmentIntensity = scene.userData.envI ?? 0.05; }
    this.scene = scene;
    this.renderPass.scene = scene;
    if (this.gtao) this.gtao.scene = scene;
  }

  resize() {
    const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    const pr = Math.min(devicePixelRatio || 1, coarse ? 1.6 : 2) * this.q.pixelRatio;
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(time) {
    if (this.grade) this.grade.uniforms.uTime.value = time;
    this.composer.render();
  }
}
