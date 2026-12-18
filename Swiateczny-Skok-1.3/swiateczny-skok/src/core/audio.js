// Proceduralny dźwięk i muzyka (Web Audio API). Wszystkie efekty są syntezowane –
// brak plików audio. Dźwięki pozycyjne korzystają z PannerNode (HRTF).
import { clamp, rand } from './util.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.55, sfx: 0.9 };
    this.mood = 'calm';
    this.intensity = 0;
    this.loops = {};
  }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.master);
    // pogłos (prosty splot z szumu)
    this.reverb = c.createConvolver();
    const len = c.sampleRate * 2.2, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.reverb.buffer = buf;
    this.revGain = c.createGain(); this.revGain.gain.value = 0.25;
    this.reverb.connect(this.revGain); this.revGain.connect(this.master);
    // bufor szumu
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.nextNote = c.currentTime + 0.1; this.step = 0;
    this.startWind();
  }
  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master; this.musicBus.gain.value = this.vol.music; this.sfxBus.gain.value = this.vol.sfx;
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  // Słuchacz = kamera
  setListener(pos, fwd) {
    if (!this.ctx) return;
    const l = this.ctx.listener, t = this.now;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.05); l.positionY.setTargetAtTime(pos.y, t, 0.05); l.positionZ.setTargetAtTime(pos.z, t, 0.05);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.05); l.forwardY.setTargetAtTime(fwd.y, t, 0.05); l.forwardZ.setTargetAtTime(fwd.z, t, 0.05);
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
  }
  out(pos, refDist = 3) {
    if (!pos) return this.sfxBus;
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = refDist; p.rolloffFactor = 1.3; p.maxDistance = 80;
    p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    p.connect(this.sfxBus);
    return p;
  }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  osc(type, freq, t, dur, vol, dest, opts = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.slide ?? dur));
    if (opts.detune) o.detune.value = opts.detune;
    this.env(g, t, opts.a ?? 0.005, vol, dur);
    o.connect(g);
    if (opts.filter) { const f = c.createBiquadFilter(); f.type = opts.filter; f.frequency.value = opts.ff ?? 1000; f.Q.value = opts.q ?? 1; g.connect(f); f.connect(dest); } else g.connect(dest);
    if (opts.rev) g.connect(this.reverb);
    o.start(t); o.stop(t + (opts.a ?? 0.005) + dur + 0.05);
    return o;
  }
  noise(t, dur, vol, dest, type = 'bandpass', freq = 1000, q = 1, opts = {}) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = opts.rate ?? 1;
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    this.env(g, t, opts.a ?? 0.003, vol, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    if (opts.rev) g.connect(this.reverb);
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }

  // ---------------- EFEKTY ----------------
  play(name, pos = null, vol = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.now, o = this.out(pos), v = vol;
    switch (name) {
      case 'step_snow': this.noise(t, 0.12, 0.25 * v, o, 'bandpass', rand(1400, 2200), 0.9, { rate: 0.6 }); this.noise(t + 0.03, 0.08, 0.15 * v, o, 'highpass', 3000, 0.5); break;
      case 'step_wood': this.osc('sine', rand(90, 120), t, 0.09, 0.3 * v, o, { to: 60 }); this.noise(t, 0.04, 0.1 * v, o, 'bandpass', 2400, 2); break;
      case 'step_carpet': this.noise(t, 0.08, 0.06 * v, o, 'lowpass', 500, 0.7); break;
      case 'step_tile': this.osc('sine', rand(180, 220), t, 0.05, 0.12 * v, o, { to: 120 }); this.noise(t, 0.03, 0.12 * v, o, 'highpass', 4000, 1); break;
      case 'step_roof': this.noise(t, 0.1, 0.2 * v, o, 'bandpass', 900, 1.2); this.osc('square', 70, t, 0.05, 0.05 * v, o, { filter: 'lowpass', ff: 300 }); break;
      case 'creak': { const f = rand(140, 220); this.osc('sawtooth', f, t, 0.5, 0.12 * v, o, { to: f * rand(0.6, 1.4), filter: 'bandpass', ff: 700, q: 6, a: 0.05 }); this.osc('square', f * 1.5, t + 0.05, 0.4, 0.04 * v, o, { to: f, filter: 'bandpass', ff: 1200, q: 8, a: 0.05 }); break; }
      case 'squeak': this.osc('sine', 1400, t, 0.18, 0.3 * v, o, { to: 2400, slide: 0.08 }); this.osc('sine', 2200, t + 0.1, 0.15, 0.25 * v, o, { to: 1300 }); break;
      case 'door': { this.osc('sawtooth', 300, t, 0.7, 0.07 * v, o, { to: 520, filter: 'bandpass', ff: 900, q: 7, a: 0.08 }); this.noise(t + 0.6, 0.1, 0.15 * v, o, 'lowpass', 300); break; }
      case 'door_close': this.osc('sine', 90, t, 0.15, 0.4 * v, o, { to: 50 }); this.noise(t, 0.08, 0.2 * v, o, 'lowpass', 600); break;
      case 'crash': for (let i = 0; i < 6; i++) { this.noise(t + i * 0.05 + rand(0, 0.04), 0.25, 0.35 * v, o, 'bandpass', rand(1500, 6000), 3); } this.osc('sine', 120, t, 0.3, 0.4 * v, o, { to: 40 }); break;
      case 'thud': this.osc('sine', 110, t, 0.25, 0.6 * v, o, { to: 35 }); this.noise(t, 0.15, 0.3 * v, o, 'lowpass', 400); break;
      case 'switch': this.noise(t, 0.02, 0.2 * v, o, 'highpass', 3000); break;
      case 'drawer': this.noise(t, 0.35, 0.12 * v, o, 'bandpass', 600, 2, { to: 1200 }); break;
      case 'pickup': this.noise(t, 0.25, 0.15 * v, o, 'bandpass', 1800, 1, { to: 900 }); this.osc('sine', 660, t + 0.15, 0.2, 0.08 * v, o); this.osc('sine', 990, t + 0.22, 0.25, 0.07 * v, o); break;
      case 'coin': [1318, 1760, 2093].forEach((f, i) => this.osc('triangle', f, t + i * 0.06, 0.3, 0.12 * v, o, { rev: true })); break;
      case 'chime': [784, 988, 1175, 1568].forEach((f, i) => this.osc('sine', f, t + i * 0.07, 0.6, 0.1 * v, o, { rev: true })); break;
      case 'bad': this.osc('square', 220, t, 0.25, 0.08 * v, o, { to: 110, filter: 'lowpass', ff: 900 }); break;
      case 'ui': this.osc('sine', 880, t, 0.06, 0.06 * v, o); break;
      case 'ui2': this.osc('triangle', 660, t, 0.08, 0.07 * v, o); this.osc('triangle', 990, t + 0.05, 0.1, 0.06 * v, o); break;
      case 'bells': this.bells(t, o, v); break;
      case 'bark': this.bark(t, o, v); break;
      case 'growl': this.osc('sawtooth', 70, t, 0.6, 0.15 * v, o, { to: 60, filter: 'lowpass', ff: 400, a: 0.08 }); break;
      case 'whimper': this.osc('sine', 900, t, 0.4, 0.1 * v, o, { to: 1300, slide: 0.15 }); break;
      case 'eat': for (let i = 0; i < 3; i++) this.noise(t + i * 0.13, 0.08, 0.25 * v, o, 'bandpass', rand(1500, 3000), 2); break;
      case 'slurp': this.noise(t, 0.4, 0.2 * v, o, 'bandpass', 900, 4, { to: 2500 }); break;
      case 'burp': this.osc('sawtooth', 110, t, 0.5, 0.25 * v, o, { to: 70, filter: 'lowpass', ff: 600, q: 3 }); break;
      case 'gasp': this.noise(t, 0.35, 0.25 * v, o, 'bandpass', 1500, 2, { to: 2500 }); break;
      case 'scream': for (let i = 0; i < 3; i++) this.osc('sawtooth', 700 + i * 13, t, 0.9, 0.06 * v, o, { to: 900, filter: 'bandpass', ff: 1500, q: 3, a: 0.05 }); break;
      case 'kid_hm': this.osc('sine', 330, t, 0.35, 0.12 * v, o, { to: 260, a: 0.05 }); break;
      case 'kid_what': this.osc('triangle', 380, t, 0.18, 0.12 * v, o, { to: 520 }); this.osc('triangle', 520, t + 0.2, 0.25, 0.12 * v, o, { to: 640 }); break;
      case 'oof': this.osc('sawtooth', 220, t, 0.25, 0.15 * v, o, { to: 110, filter: 'lowpass', ff: 800 }); break;
      case 'grunt': this.osc('sawtooth', rand(110, 150), t, 0.22, 0.14 * v, o, { to: 90, filter: 'lowpass', ff: 700, q: 2 }); break;
      case 'hohoho': [0, 0.28, 0.56].forEach((d) => { this.osc('sawtooth', 140, t + d, 0.22, 0.18 * v, o, { to: 110, filter: 'bandpass', ff: 600, q: 2 }); }); break;
      case 'whistle': this.osc('sine', 1500, t, 0.25, 0.15 * v, o, { to: 2200 }); this.osc('sine', 2200, t + 0.3, 0.35, 0.15 * v, o, { to: 1600 }); break;
      case 'throw': this.noise(t, 0.2, 0.15 * v, o, 'bandpass', 800, 1, { to: 2500 }); break;
      case 'bauble': [1800, 2400, 3100].forEach((f, i) => this.osc('sine', f, t + i * 0.02, 0.4, 0.12 * v, o, { rev: true })); this.noise(t, 0.2, 0.25 * v, o, 'highpass', 5000); break;
      case 'punch': this.osc('sine', 150, t, 0.12, 0.5 * v, o, { to: 50 }); this.noise(t, 0.08, 0.4 * v, o, 'lowpass', 1200); break;
      case 'alarm': for (let i = 0; i < 6; i++) this.osc('square', i % 2 ? 880 : 660, t + i * 0.25, 0.22, 0.08 * v, o, { filter: 'lowpass', ff: 2000 }); break;
      case 'siren_short': this.osc('sawtooth', 650, t, 1.2, 0.08 * v, o, { to: 1100, slide: 0.6, filter: 'lowpass', ff: 2200 }); break;
      case 'whoosh': this.noise(t, 0.6, 0.25 * v, o, 'bandpass', 400, 1, { to: 2000, a: 0.15 }); break;
      case 'sparkle': for (let i = 0; i < 5; i++) this.osc('sine', rand(2000, 4000), t + i * 0.05, 0.25, 0.04 * v, o, { rev: true }); break;
      case 'fall': this.osc('sine', 900, t, 1.0, 0.1 * v, o, { to: 200 }); break;
      case 'stuck': this.osc('sawtooth', 90, t, 0.4, 0.12 * v, o, { to: 140, filter: 'lowpass', ff: 500 }); this.noise(t, 0.4, 0.1 * v, o, 'bandpass', 500, 2); break;
      case 'shot': this.noise(t, 0.18, 1.1 * v, o, 'lowpass', 3200, 0.7); this.osc('square', 110, t, 0.1, 0.35 * v, o, { to: 40, slide: 0.1 }); this.noise(t + 0.05, 0.5, 0.25 * v, o, 'bandpass', 600, 0.6); break;
      case 'pop': this.osc('sine', 300, t, 0.1, 0.4 * v, o, { to: 1200, slide: 0.05 }); break;
      case 'unlock': this.osc('square', 1200, t, 0.05, 0.08 * v, o); this.osc('square', 1600, t + 0.08, 0.08, 0.08 * v, o); this.noise(t + 0.1, 0.1, 0.2 * v, o, 'bandpass', 2000, 2); break;
      case 'levelup': [523, 659, 784, 1047, 1319].forEach((f, i) => this.osc('triangle', f, t + i * 0.09, 0.4, 0.12 * v, o, { rev: true })); break;
      case 'heart': this.osc('sine', 55, t, 0.12, 0.5 * v, o, { to: 40 }); this.osc('sine', 50, t + 0.16, 0.12, 0.35 * v, o, { to: 38 }); break;
      case 'meow': this.osc('sawtooth', 600, t, 0.4, 0.06 * v, o, { to: 900, slide: 0.15, filter: 'bandpass', ff: 1200, q: 3 }); break;
      case 'snore': this.noise(t, 1.2, 0.12 * v, o, 'bandpass', 300, 3, { to: 500, a: 0.5 }); this.osc('sawtooth', 70, t, 1.1, 0.04 * v, o, { filter: 'lowpass', ff: 300, a: 0.5 }); break;
      case 'crackle': for (let i = 0; i < 3; i++) this.noise(t + rand(0, 0.3), 0.02, rand(0.1, 0.4) * v, o, 'highpass', rand(2000, 6000)); break;
      case 'tv': this.noise(t, 0.6, 0.05 * v, o, 'bandpass', 1800, 1); break;
      case 'vent': this.noise(t, 0.3, 0.15 * v, o, 'lowpass', 300, 2); this.osc('square', 60, t, 0.1, 0.05 * v, o, { filter: 'lowpass', ff: 200 }); break;
      case 'truck': this.osc('sawtooth', 50, t, 2.5, 0.15 * v, o, { to: 70, filter: 'lowpass', ff: 300, a: 0.3 }); break;
      case 'engine': this.osc('sawtooth', 60, t, 1.0, 0.1 * v, o, { to: 90, filter: 'lowpass', ff: 300, a: 0.2 }); break;
      case 'cash': this.osc('square', 1800, t, 0.05, 0.08 * v, o); this.osc('square', 2400, t + 0.05, 0.25, 0.08 * v, o, { rev: true }); break;
    }
  }
  bells(t, o, v = 1) {
    for (let i = 0; i < 8; i++) {
      const tt = t + i * 0.07 + rand(0, 0.03), f = rand(2400, 3600);
      this.osc('sine', f, tt, 0.35, 0.05 * v, o, { rev: true });
      this.osc('sine', f * 2.76, tt, 0.15, 0.015 * v, o);
    }
  }
  bark(t, o, v = 1) {
    for (let i = 0; i < 2; i++) {
      const tt = t + i * 0.22;
      this.osc('sawtooth', 420, tt, 0.13, 0.25 * v, o, { to: 220, filter: 'bandpass', ff: 900, q: 2 });
      this.noise(tt, 0.1, 0.25 * v, o, 'bandpass', 1300, 2);
    }
  }

  // ---------------- PĘTLE (wiatr, syrena, kominek, chrapanie, bicie serca) ----------------
  startWind() {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6;
    lfo.frequency.value = 0.13; lg.gain.value = 300; lfo.connect(lg); lg.connect(f.frequency);
    g.gain.value = 0.0;
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(); lfo.start();
    this.wind = g;
  }
  setWind(v) { if (this.wind) this.wind.gain.setTargetAtTime(v * 0.16, this.now, 0.5); }
  // ciągły dźwięk pozycyjny (np. syrena, ogień)
  loop(id, kind, pos, vol = 1) {
    if (!this.ctx) return null;
    let L = this.loops[id];
    if (!L) {
      const c = this.ctx, p = this.out(pos, kind === 'siren' ? 6 : 2), g = c.createGain();
      g.gain.value = 0; g.connect(p);
      L = { kind, p, g, nodes: [] };
      if (kind === 'siren') {
        const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = 800; lfo.frequency.value = 0.9; lg.gain.value = 250;
        lfo.type = 'triangle'; lfo.connect(lg); lg.connect(o.frequency);
        f.type = 'lowpass'; f.frequency.value = 2200; o.connect(f); f.connect(g);
        o.start(); lfo.start(); L.nodes.push(o, lfo);
        L.max = 0.06;
      } else if (kind === 'fire') {
        const s = c.createBufferSource(), f = c.createBiquadFilter();
        s.buffer = this.noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 500;
        s.connect(f); f.connect(g); s.start(); L.nodes.push(s);
        L.max = 0.12;
      } else if (kind === 'rotor') {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        s.buffer = this.noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 350;
        lfo.frequency.value = 14; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
        s.connect(f); f.connect(am); am.connect(g); s.start(); lfo.start(); L.nodes.push(s, lfo);
        L.max = 0.4;
      } else if (kind === 'hum') {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 55; o.connect(g); o.start(); L.nodes.push(o); L.max = 0.05;
      }
      this.loops[id] = L;
    }
    if (pos) { L.p.positionX.value = pos.x; L.p.positionY.value = pos.y; L.p.positionZ.value = pos.z; }
    L.g.gain.setTargetAtTime(L.max * vol, this.now, 0.15);
    L.alive = true;
    return L;
  }
  stopLoop(id) {
    const L = this.loops[id];
    if (!L) return;
    L.g.gain.setTargetAtTime(0, this.now, 0.1);
    setTimeout(() => { L.nodes.forEach((n) => { try { n.stop(); } catch (e) { /* */ } }); L.p.disconnect(); }, 600);
    delete this.loops[id];
  }
  stopAllLoops() { for (const id in this.loops) this.stopLoop(id); }

  // ---------------- MUZYKA ----------------
  // Oryginalna melodia w kilku nastrojach; sekwencer z wyprzedzeniem.
  setMood(m) { this.mood = m; }
  updateMusic(intensity = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.intensity = intensity;
    const c = this.ctx;
    while (this.nextNote < c.currentTime + 0.25) {
      this.playStep(this.step, this.nextNote);
      const bpm = { calm: 92, menu: 88, stealth: 70, chase: 150, prison: 84, diner: 112, tension: 70, silent: 70 }[this.mood] ?? 90;
      this.nextNote += 60 / bpm / 2; // ósemki
      this.step++;
    }
  }
  playStep(s, t) {
    const m = this.mood, bus = this.musicBus;
    if (m === 'silent') return;
    const bar = Math.floor(s / 8) % 8, beat = s % 8;
    // progresja: I – vi – IV – V (C-dur) dla spokojnych; i – VI – iv – V (a-moll) dla pościgu
    const progMaj = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67], [57, 60, 64], [62, 65, 69], [55, 59, 62]];
    const progMin = [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]];
    const melody = [76, null, 79, 76, 74, null, 72, null, 74, 76, 74, 72, 69, null, 67, null, 72, null, 76, 79, 81, null, 79, 76, 77, 76, 74, null, 71, null, 74, null,
      76, null, 79, 76, 74, null, 72, 74, 76, null, 79, null, 81, 79, 77, 76, 74, null, 77, 76, 74, 72, 71, 72, 74, 72, null, null, 72, null, null, null];
    const mi = s % 64;
    if (m === 'calm' || m === 'menu') {
      const ch = progMaj[bar];
      if (beat === 0) { this.osc('triangle', NOTE(ch[0] - 24), t, 0.9, 0.09, bus, { filter: 'lowpass', ff: 600 }); ch.forEach((n) => this.osc('sine', NOTE(n), t, 1.6, 0.025, bus, { a: 0.2, rev: true })); }
      if (beat === 4) this.osc('triangle', NOTE(ch[2] - 24), t, 0.6, 0.06, bus, { filter: 'lowpass', ff: 600 });
      if (beat % 2 === 1) this.osc('sine', NOTE(ch[(beat >> 1) % 3] + 12), t, 0.25, 0.018, bus);
      const n = melody[mi];
      if (n) { this.osc('sine', NOTE(n), t, 0.45, 0.05, bus, { rev: true }); this.osc('sine', NOTE(n + 12), t, 0.25, 0.012, bus); }
      if (beat % 2 === 0) this.noise(t, 0.04, 0.012, bus, 'highpass', 7000); // dzwoneczki/hi-hat
      if (m === 'menu' && beat === 6) this.bells(t, bus, 0.25);
    } else if (m === 'stealth' || m === 'tension') {
      const ch = progMin[Math.floor(s / 16) % 4];
      if (s % 16 === 0) { this.osc('sine', NOTE(ch[0] - 24), t, 3.5, 0.07, bus, { a: 0.6 }); ch.forEach((n) => this.osc('triangle', NOTE(n), t, 3.2, 0.012, bus, { a: 1.2, rev: true })); }
      if (beat === 0 || beat === 3) this.osc('sine', NOTE(ch[0] - 12), t, 0.2, 0.05 * (1 + this.intensity), bus, { filter: 'lowpass', ff: 300 });
      if (Math.random() < 0.18) this.osc('sine', NOTE(ch[Math.floor(Math.random() * 3)] + 24), t, 0.8, 0.02, bus, { rev: true });
      if (m === 'tension' && beat % 2 === 0) this.osc('sine', NOTE(ch[0] + 13), t, 0.12, 0.02, bus);
    } else if (m === 'chase') {
      const ch = progMin[bar % 4];
      if (beat % 2 === 0) this.osc('sawtooth', NOTE(ch[0] - 24 + (beat === 6 ? 7 : 0)), t, 0.18, 0.07, bus, { filter: 'lowpass', ff: 700 });
      if (beat === 0 || beat === 4) this.osc('sine', 60, t, 0.18, 0.4, bus, { to: 35 });
      if (beat === 2 || beat === 6) this.noise(t, 0.12, 0.12, bus, 'bandpass', 1800, 0.8);
      this.noise(t, 0.03, 0.03, bus, 'highpass', 8000);
      const run = [0, 2, 3, 5, 7, 5, 3, 2];
      this.osc('square', NOTE(ch[0] + 12 + run[beat]), t, 0.1, 0.022, bus, { filter: 'lowpass', ff: 2500 });
      if (beat === 0 && bar % 2 === 0) this.osc('sawtooth', NOTE(ch[2] + 12), t, 0.5, 0.03, bus, { filter: 'lowpass', ff: 1500 });
    } else if (m === 'prison') {
      const blues = [[48, 52, 55, 58], [48, 52, 55, 58], [53, 57, 60, 63], [48, 52, 55, 58], [55, 59, 62, 65], [53, 57, 60, 63], [48, 52, 55, 58], [55, 59, 62, 65]];
      const ch = blues[bar];
      const walk = [0, 4, 7, 9, 10, 9, 7, 4];
      this.osc('triangle', NOTE(ch[0] - 12 + walk[beat]), t, 0.3, 0.08, bus, { filter: 'lowpass', ff: 500 });
      if (beat % 4 === 2) ch.slice(1).forEach((n) => this.osc('square', NOTE(n), t, 0.12, 0.012, bus, { filter: 'lowpass', ff: 1400 }));
      if (beat % 2 === 0) this.noise(t, 0.05, 0.02, bus, 'highpass', 6000);
      if (beat === 0 && Math.random() < 0.6) this.osc('sawtooth', NOTE(ch[3] + 12), t, 0.6, 0.02, bus, { filter: 'bandpass', ff: 1200, q: 3, a: 0.05, to: NOTE(ch[2] + 12) });
    } else if (m === 'diner') {
      const ch = progMaj[bar];
      if (beat % 2 === 0) this.osc('triangle', NOTE(ch[beat % 4 ? 2 : 0] - 24), t, 0.25, 0.08, bus, { filter: 'lowpass', ff: 700 });
      if (beat % 2 === 1) ch.forEach((n) => this.osc('square', NOTE(n + 12), t, 0.08, 0.008, bus, { filter: 'lowpass', ff: 2000 }));
      const n = melody[(s * 2) % 64];
      if (n && beat % 2 === 0) this.osc('triangle', NOTE(n), t, 0.2, 0.04, bus);
    }
  }
}
