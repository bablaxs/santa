// Proceduralne tekstury (canvas) – brak zewnętrznych plików, małe i szybkie.
import * as THREE from 'three';

const cache = {};
function canvasTex(key, size, draw, repeat = true) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  cache[key] = t;
  return t;
}
function noise(g, s, n, a, col = '255,255,255') {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${col},${Math.random() * a})`;
    const r = Math.random() * 2 + 0.5;
    g.fillRect(Math.random() * s, Math.random() * s, r, r);
  }
}

export const Tex = {
  snow: () => canvasTex('snow', 256, (g, s) => {
    g.fillStyle = '#f1f5ff'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 20 + Math.random() * 50;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(200,214,240,0.25)'); gr.addColorStop(1, 'rgba(200,214,240,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }
    noise(g, s, 1800, 0.6);
    noise(g, s, 600, 0.12, '120,140,190');
  }),
  plank: () => canvasTex('plank', 512, (g, s) => {
    const rows = 8, h = s / rows;
    for (let r = 0; r < rows; r++) {
      let x = -(r * 97) % 180;
      while (x < s) {
        const w = 140 + Math.random() * 120, l = 0.75 + Math.random() * 0.25;
        g.fillStyle = `rgb(${255 * l | 0},${235 * l | 0},${215 * l | 0})`;
        g.fillRect(x, r * h, w, h);
        g.strokeStyle = 'rgba(80,40,20,0.10)';
        for (let k = 0; k < 6; k++) { g.beginPath(); const yy = r * h + Math.random() * h; g.moveTo(x, yy); g.bezierCurveTo(x + w / 3, yy + 4, x + w * 0.6, yy - 4, x + w, yy + 1); g.stroke(); }
        g.fillStyle = 'rgba(60,30,15,0.55)'; g.fillRect(x, r * h, 2, h);
        x += w;
      }
      g.fillStyle = 'rgba(50,25,10,0.6)'; g.fillRect(0, r * h, s, 2);
    }
  }),
  brick: () => canvasTex('brick', 256, (g, s) => {
    g.fillStyle = '#d9d0c7'; g.fillRect(0, 0, s, s);
    const rows = 8, h = s / rows, w = s / 4;
    for (let r = 0; r < rows; r++) for (let c = -1; c < 5; c++) {
      const l = 0.8 + Math.random() * 0.2;
      g.fillStyle = `rgb(${255 * l | 0},${242 * l | 0},${232 * l | 0})`;
      const x = c * w + (r % 2) * w / 2;
      g.beginPath(); g.roundRect(x + 3, r * h + 3, w - 6, h - 6, 4); g.fill();
    }
    noise(g, s, 900, 0.15, '0,0,0');
  }),
  siding: () => canvasTex('siding', 256, (g, s) => {
    const rows = 10, h = s / rows;
    for (let r = 0; r < rows; r++) {
      const gr = g.createLinearGradient(0, r * h, 0, (r + 1) * h);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.85, '#e9e9e9'); gr.addColorStop(1, '#b9b9b9');
      g.fillStyle = gr; g.fillRect(0, r * h, s, h);
    }
    noise(g, s, 500, 0.06, '0,0,0');
  }),
  roof: () => canvasTex('roof', 256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    const rows = 8, h = s / rows, w = s / 6;
    for (let r = 0; r < rows; r++) for (let c = -1; c < 7; c++) {
      const l = 0.75 + Math.random() * 0.25, x = c * w + (r % 2) * w / 2;
      g.fillStyle = `rgb(${255 * l | 0},${255 * l | 0},${255 * l | 0})`;
      g.beginPath(); g.moveTo(x + 2, r * h); g.lineTo(x + w - 2, r * h); g.lineTo(x + w - 2, r * h + h * 0.7); g.quadraticCurveTo(x + w / 2, r * h + h * 1.05, x + 2, r * h + h * 0.7); g.fill();
    }
  }),
  wallpaper: (variant = 0) => canvasTex('wallpaper' + variant, 256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.07)';
    if (variant === 0) { for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 10, s); }
    else if (variant === 1) { for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) { g.beginPath(); g.arc(x + 16 + (y / 32 % 2) * 16, y + 16, 5, 0, 7); g.fill(); } }
    else if (variant === 2) {
      g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 3;
      for (let y = 0; y < s; y += 64) for (let x = 0; x < s; x += 64) { g.beginPath(); g.moveTo(x + 32, y + 8); g.lineTo(x + 56, y + 32); g.lineTo(x + 32, y + 56); g.lineTo(x + 8, y + 32); g.closePath(); g.stroke(); }
    } else { // gwiazdki (pokój dziecka)
      for (let k = 0; k < 18; k++) { const x = Math.random() * s, y = Math.random() * s; star(g, x, y, 7, 'rgba(0,0,0,0.09)'); }
    }
    noise(g, s, 300, 0.05, '0,0,0');
  }),
  tile: () => canvasTex('tile', 256, (g, s) => {
    g.fillStyle = '#c8ccd0'; g.fillRect(0, 0, s, s);
    const n = 4, w = s / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = (i + j) % 2 ? '#ffffff' : '#f0f2f4'; g.fillRect(i * w + 2, j * w + 2, w - 4, w - 4);
    }
  }),
  checker: () => canvasTex('checker', 256, (g, s) => {
    const n = 4, w = s / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? '#2a2a33' : '#f4f4f4'; g.fillRect(i * w, j * w, w, w); }
  }),
  carpet: () => canvasTex('carpet', 256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 10; g.strokeRect(14, 14, s - 28, s - 28);
    g.lineWidth = 4; g.strokeRect(34, 34, s - 68, s - 68);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let k = 0; k < 4; k++) { g.save(); g.translate(s / 2, s / 2); g.rotate(k * Math.PI / 2); g.beginPath(); g.moveTo(0, -60); g.lineTo(30, 0); g.lineTo(0, 60); g.lineTo(-30, 0); g.fill(); g.restore(); }
    noise(g, s, 4000, 0.08, '0,0,0');
  }, false),
  concrete: () => canvasTex('concrete', 256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    noise(g, s, 5000, 0.12, '0,0,0');
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
  }),
  asphalt: () => canvasTex('asphalt', 256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    noise(g, s, 7000, 0.18, '0,0,0');
    noise(g, s, 2500, 0.5, '255,255,255');
  }),
  menuBoard: () => canvasTex('menuBoard', 512, (g, s) => {
    g.fillStyle = '#1b1630'; g.fillRect(0, 0, s, s / 2);
    g.fillStyle = '#ffcf4a'; g.font = 'bold 44px Fredoka, Arial'; g.fillText('McSANTA', 24, 58);
    g.font = '24px Fredoka, Arial'; g.fillStyle = '#fff';
    const items = [['Frytki', '8 zł'], ['Cheeseburger', '12 zł'], ['Podwójny burger', '20 zł'], ['Nuggetsy', '14 zł'], ['Cola', '6 zł'], ['Lody', '7 zł'], ['MEGA ZESTAW ŚWIĄTECZNY', '60 zł']];
    items.forEach(([a, b], i) => { g.fillText(a, 30 + (i > 3 ? 250 : 0), 100 + (i % 4) * 36); g.fillStyle = '#ffcf4a'; g.fillText(b, 180 + (i > 3 ? 250 : 0) + (i === 6 ? 120 : 0), 100 + (i % 4) * 36 + (i === 6 ? 32 : 0)); g.fillStyle = '#fff'; });
  }, false),
  sign: (text, bg = '#b51f2e', fg = '#ffe8a0', w = 512, h = 128) => canvasTex('sign' + text + bg, w, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.fillStyle = fg; g.font = `bold ${Math.floor(s / 6)}px Fredoka, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, s / 2, s / 2);
  }, false),
  footprint: () => canvasTex('footprint', 64, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath(); g.ellipse(32, 22, 10, 14, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(32, 48, 8, 9, 0, 0, 7); g.fill();
  }, false),
  flare: () => canvasTex('flare', 128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, false),
  moon: () => canvasTex('moon', 256, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,248,225,1)'); gr.addColorStop(0.42, 'rgba(255,244,214,1)'); gr.addColorStop(0.47, 'rgba(255,230,190,0.35)'); gr.addColorStop(1, 'rgba(255,230,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(200,190,170,0.35)';
    [[100, 110, 16], [150, 140, 10], [120, 160, 8], [140, 95, 7]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  }, false),
  window: () => canvasTex('window', 128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, '#ffd27a'); gr.addColorStop(1, '#ff9a3c');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(120,40,10,0.35)';
    g.fillRect(0, s * 0.62, s, s * 0.38);
    g.fillStyle = 'rgba(255,255,230,0.5)'; g.beginPath(); g.arc(s * 0.3, s * 0.3, s * 0.18, 0, 7); g.fill();
  }, false),
};

function star(g, x, y, r, col) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.fill();
}
