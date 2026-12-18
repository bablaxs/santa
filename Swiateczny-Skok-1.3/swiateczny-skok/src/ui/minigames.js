// Minigry zręcznościowe: komin, utknięcie, kieszonkostwo, wyrywanie się.
import { clamp } from '../core/util.js';

function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

// ---------- Zjazd kominem: trafianie w strefy ----------
export class ChimneyGame {
  constructor(root, o = {}) {
    this.rounds = o.rounds ?? 3;
    this.diff = o.difficulty ?? 0.3; // 0..1
    this.fat = o.fat ?? 0;
    this.title = o.title ?? 'Zjazd kominem';
    this.r = 0; this.scores = [];
    this.t = 0; this.speed = 1.0 + this.diff * 1.1 + this.fat * 0.05;
    this.zoneW = clamp(0.3 - this.diff * 0.12 - this.fat * 0.012 + (o.bonus ?? 0), 0.08, 0.36);
    this.dom = el(`<div class="mg panel"><h3>${this.title}</h3><p>Wciśnij <kbd>SPACJA</kbd>, gdy wskaźnik jest w złotym polu. Zielone = idealnie!</p>
      <div class="track"><div class="zone"></div><div class="zone perfect"></div><div class="needle"></div></div><div class="pips">${'<i></i>'.repeat(this.rounds)}</div></div>`);
    root.appendChild(this.dom);
    this.zone = this.dom.querySelector('.zone'); this.perfect = this.dom.querySelector('.zone.perfect'); this.needle = this.dom.querySelector('.needle');
    this.pips = [...this.dom.querySelectorAll('.pips i')];
    this.newZone();
    this.cool = 0.4;
  }
  newZone() {
    this.zc = 0.2 + Math.random() * 0.6;
    this.zone.style.left = (this.zc - this.zoneW / 2) * 100 + '%'; this.zone.style.width = this.zoneW * 100 + '%';
    const pw = this.zoneW * 0.3;
    this.perfect.style.left = (this.zc - pw / 2) * 100 + '%'; this.perfect.style.width = pw * 100 + '%';
    this.phase = Math.random() * 6;
  }
  update(dt, input) {
    this.t += dt; this.cool -= dt;
    this.phase += dt * this.speed * (1 + this.r * 0.15);
    const x = 0.5 + 0.5 * Math.sin(this.phase * 2.2) * (0.85 + 0.15 * Math.sin(this.phase * 0.7));
    this.needle.style.left = x * 100 + '%';
    if (this.cool <= 0 && input.tap('Space')) {
      const d = Math.abs(x - this.zc);
      const s = d < this.zoneW * 0.15 ? 1 : d < this.zoneW / 2 ? 0.6 : 0;
      this.scores.push(s);
      this.pips[this.r].className = s === 1 ? 'ok' : s > 0 ? 'mid' : 'bad';
      this.r++;
      this.cool = 0.25;
      this.lastHit = s;
      if (this.r >= this.rounds) return { score: this.scores.reduce((a, b) => a + b, 0) / this.rounds, scores: this.scores };
      this.newZone();
    }
    return null;
  }
  destroy() { this.dom.remove(); }
}

// ---------- Utknięcie: naprzemienne A/D ----------
export class StuckGame {
  constructor(root, o = {}) {
    this.p = 0.15; this.need = o.need ?? 1; this.last = null; this.t = 0;
    this.title = o.title ?? 'UTKNĄŁEŚ W KOMINIE!';
    this.dom = el(`<div class="mg panel"><h3>${this.title}</h3><p>Wierć się! Naprzemiennie <kbd>A</kbd> <kbd>D</kbd> jak najszybciej.</p><div class="bar" style="height:18px"><i style="background:linear-gradient(90deg,#5ee0a8,#ffd166)"></i></div><p class="tm" style="margin-top:10px"></p></div>`);
    root.appendChild(this.dom);
    this.bar = this.dom.querySelector('.bar i'); this.tm = this.dom.querySelector('.tm');
    this.wiggles = 0;
  }
  update(dt, input) {
    this.t += dt;
    this.p -= dt * 0.09 * this.need;
    for (const k of ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight']) {
      if (input.tap(k)) {
        const side = k === 'KeyA' || k === 'ArrowLeft' ? 'L' : 'R';
        if (side !== this.last) { this.p += 0.055 / this.need; this.wiggles++; this.last = side; this.wiggle = side; }
      }
    }
    this.p = clamp(this.p, 0, 1);
    this.bar.style.width = this.p * 100 + '%';
    this.tm.textContent = `Czas: ${this.t.toFixed(1)} s – każda sekunda to hałas!`;
    if (this.p >= 1) return { time: this.t };
    return null;
  }
  destroy() { this.dom.remove(); }
}

// ---------- Kieszonkostwo: obrotowa tarcza ----------
export class PickpocketGame {
  constructor(root, o = {}) {
    this.diff = o.difficulty ?? 0.4;
    this.need = o.hits ?? 3; this.hits = 0;
    this.a = Math.random() * 6.28; this.dir = 1;
    this.speed = 2.6 + this.diff * 2.4;
    this.arcW = clamp(0.75 - this.diff * 0.35, 0.3, 0.8);
    this.dom = el(`<div class="mg panel"><h3>${o.title ?? 'Lepkie palce'}</h3><p>${o.sub ?? 'Wciśnij <kbd>SPACJA</kbd>, gdy wskazówka jest na złotym łuku.'}</p><canvas class="dial" width="440" height="440"></canvas><div class="pips">${'<i></i>'.repeat(this.need)}</div></div>`);
    root.appendChild(this.dom);
    this.cv = this.dom.querySelector('canvas'); this.g = this.cv.getContext('2d');
    this.pips = [...this.dom.querySelectorAll('.pips i')];
    this.target = Math.random() * 6.28;
    this.cool = 0.3; this.timeLimit = o.time ?? 6; this.t = 0;
  }
  draw() {
    const g = this.g, c = 220;
    g.clearRect(0, 0, 440, 440);
    g.lineWidth = 34; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(c, c, 160, 0, 7); g.stroke();
    g.strokeStyle = '#f2c14a'; g.beginPath(); g.arc(c, c, 160, this.target - this.arcW / 2, this.target + this.arcW / 2); g.stroke();
    g.strokeStyle = '#5ee0a8'; g.beginPath(); g.arc(c, c, 160, this.target - this.arcW / 7, this.target + this.arcW / 7); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(this.a) * 175, c + Math.sin(this.a) * 175); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(c, c, 16, 0, 7); g.fill();
    g.fillStyle = this.t / this.timeLimit > 0.7 ? '#ff6b7d' : '#b9c1e6'; g.font = '600 34px Fredoka'; g.textAlign = 'center';
    g.fillText(Math.max(0, this.timeLimit - this.t).toFixed(1), c, c + 70);
  }
  update(dt, input) {
    this.t += dt; this.cool -= dt;
    this.a += dt * this.speed * this.dir;
    this.draw();
    if (this.t > this.timeLimit) return { ok: false, hits: this.hits };
    if (this.cool <= 0 && input.tap('Space')) {
      let d = Math.abs(((this.a - this.target) % 6.283 + 9.42) % 6.283 - 3.14);
      if (d < this.arcW / 2) {
        this.pips[this.hits].className = 'ok';
        this.hits++;
        if (this.hits >= this.need) return { ok: true, hits: this.hits };
        this.target = Math.random() * 6.28; this.dir *= -1; this.speed *= 1.12; this.cool = 0.2;
      } else {
        this.pips[this.hits] && (this.pips[this.hits].className = 'bad');
        return { ok: false, hits: this.hits };
      }
    }
    return null;
  }
  destroy() { this.dom.remove(); }
}

// ---------- Wyrywanie się: szybkie wciskanie klawisza ----------
export class MashGame {
  constructor(root, o = {}) {
    this.p = o.start ?? 0.3; this.decay = o.decay ?? 0.35; this.gain = o.gain ?? 0.09; this.key = o.key ?? 'Space';
    this.limit = o.time ?? 99; this.t = 0;
    this.dom = el(`<div class="mg panel"><h3>${o.title ?? 'Wyrwij się!'}</h3><p>${o.sub ?? 'Wciskaj szybko'} <kbd>${o.keyLabel ?? 'SPACJA'}</kbd></p><div class="bar" style="height:18px"><i style="background:linear-gradient(90deg,#ff6b7d,#ffd166,#5ee0a8)"></i></div></div>`);
    root.appendChild(this.dom);
    this.bar = this.dom.querySelector('.bar i');
  }
  update(dt, input) {
    this.t += dt;
    this.p -= this.decay * dt;
    if (input.tap(this.key)) this.p += this.gain;
    this.p = clamp(this.p, 0, 1);
    this.bar.style.width = this.p * 100 + '%';
    if (this.p >= 1) return { ok: true, time: this.t };
    if (this.p <= 0 || this.t > this.limit) return { ok: false, time: this.t };
    return null;
  }
  destroy() { this.dom.remove(); }
}
