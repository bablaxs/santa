// Interfejs: menu, ekrany, HUD, minimapa, powiadomienia, podpowiedzi, napisy filmowe.
import { formatMoney, clamp } from '../core/util.js';
import { FAT_NAMES, ACHIEVEMENTS, levelFromXp, XP_LEVELS, DISTRICTS } from '../game/economy.js';

const $ = (s, r = document) => r.querySelector(s);
function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }

export class UI {
  constructor(game) {
    this.game = game;
    this.root = $('#ui');
    this.root.innerHTML = `
      <div id="labels"></div>
      <div id="hud" class="hidden">
        <div class="tl">
          <div class="chip panel"><span class="ico">💰</span><span class="money" id="h-money">0 zł</span></div>
          <div class="chip panel" id="h-lootchip"><span class="ico">🎁</span><span id="h-loot">0 zł</span><span style="color:var(--mut);font-size:13px" id="h-lootn"></span></div>
          <div class="bars panel">
            <div class="blabel"><span>Wytrzymałość</span><span id="h-stv"></span></div><div class="bar"><i id="h-st" style="background:linear-gradient(90deg,#5ee0a8,#9cf5cf)"></i></div>
            <div class="blabel"><span>Worek</span><span id="h-sackv"></span></div><div class="bar"><i id="h-sack" style="background:linear-gradient(90deg,#c58a4a,#f2c48a)"></i></div>
            <div class="blabel"><span>Brzuch</span><span id="h-fatv"></span></div><div class="bar"><i id="h-fat" style="background:linear-gradient(90deg,#ff9f6b,#ff5d7a)"></i></div>
            <div class="blabel"><span id="h-lvl">Poziom 1</span><span id="h-xpv"></span></div><div class="bar" style="height:6px"><i id="h-xp" style="background:linear-gradient(90deg,#6cc4ff,#c77dff)"></i></div>
          </div>
        </div>
        <div class="tr">
          <canvas id="minimap" width="380" height="380"></canvas>
          <div id="stars"></div>
          <div class="chip panel" id="h-clock" style="font-size:15px"></div>
        </div>
        <div id="objective" class="panel"><small>Cel</small><span id="h-obj"></span></div>
        <div id="noise" class="panel">
          <div class="blabel"><span>🔊 Hałas</span><span id="h-noisev"></span></div><div class="bar"><i id="h-noise"></i></div>
          <div id="suspwrap"><div class="blabel" style="margin-top:6px"><span>👁 Podejrzenie</span><span id="h-suspv"></span></div><div class="bar"><i id="h-susp" style="background:linear-gradient(90deg,#ffd166,#ff4d5e)"></i></div></div>
        </div>
        <div id="inv" class="panel"></div>
        <div id="hint"></div>
        <div id="crosshair" class="hidden"></div>
      </div>
      <div id="prompt" class="panel hidden"></div>
      <div id="toasts"></div>
      <div id="ach"></div>
      <div id="sackpop"></div>
      <div id="subtitle"></div>
      <div id="skip" class="hidden">SPACJA – pomiń</div>
      <div id="screens"></div>
      <div id="mg"></div>
      <div id="fps" class="hidden"></div>`;
    this.h = {};
    for (const id of ['money', 'loot', 'lootn', 'lootchip', 'st', 'stv', 'sack', 'sackv', 'fat', 'fatv', 'lvl', 'xp', 'xpv', 'obj', 'noise', 'noisev', 'susp', 'suspv', 'clock']) this.h[id] = $('#h-' + id);
    this.hud = $('#hud'); this.prompt = $('#prompt'); this.toasts = $('#toasts'); this.screens = $('#screens'); this.mgRoot = $('#mg');
    this.minimap = $('#minimap'); this.mm = this.minimap.getContext('2d');
    this.stars = $('#stars'); this.inv = $('#inv'); this.hint = $('#hint'); this.labels = $('#labels');
    this.sub = $('#subtitle'); this.skip = $('#skip'); this.fadeEl = $('#fade'); this.letter = $('#letter'); this.fps = $('#fps');
    this.modal = null;
    this.labelPool = [];
  }

  // ---------------- ekrany ----------------
  showMenu(hasSave) {
    this.closeScreen();
    this.hud.classList.add('hidden');
    const m = el(`<div id="menu" class="pe">
      <div>
        <div class="tag">✦ 24 grudnia · 23:59 · noc kradzieży ✦</div>
        <h1 class="logo"><span class="l1">Świąteczny</span><span class="l2">SKOK</span></h1>
        <div class="sub">Nieuczciwy Mikołaj, worek pełen cudzych prezentów i coraz większy brzuch. Zakradaj się, kradnij, uciekaj – i nie daj się złapać.</div>
        <div class="items">
          <button class="btn" data-a="new">Nowa gra <span>▶</span></button>
          <button class="btn sec" data-a="cont" ${hasSave ? '' : 'disabled'}>Kontynuuj <span>⟳</span></button>
          <button class="btn sec" data-a="settings">Ustawienia <span>⚙</span></button>
          <button class="btn sec" data-a="controls">Sterowanie <span>⌨</span></button>
          <button class="btn sec" data-a="stats">Statystyki <span>★</span></button>
        </div>
      </div>
      <div class="foot">F11 / przycisk w ustawieniach – pełny ekran · Gra zapisuje postęp automatycznie</div>
    </div>`);
    m.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      this.game.audio.init(); this.game.audio.play('ui2');
      if (a === 'new') { if (hasSave) this.confirm('Nowa gra', 'Rozpocząć od nowa? Obecny zapis zostanie nadpisany.', () => this.game.newGame()); else this.game.newGame(); }
      if (a === 'cont') this.game.continueGame();
      if (a === 'settings') this.settings();
      if (a === 'controls') this.controls();
      if (a === 'stats') this.statsScreen();
    });
    this.screens.appendChild(m);
    this.menuEl = m;
  }
  hideMenu() { this.menuEl?.remove(); this.menuEl = null; }

  screen(html, onClick, cls = '') {
    const s = el(`<div class="screen pe ${cls}"><div class="dialog panel">${html}</div></div>`);
    s.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) { this.game.audio.play('ui'); onClick?.(a, e.target.closest('[data-a]'), s); } });
    this.screens.appendChild(s);
    return s;
  }
  closeScreen(s) { if (s) s.remove(); else this.screens.querySelectorAll('.screen').forEach((x) => x.remove()); }
  get screenOpen() { return !!this.screens.querySelector('.screen'); }

  confirm(title, text, yes) {
    const s = this.screen(`<h2>${title}</h2><p>${text}</p><div class="btns"><button class="btn" data-a="y">Tak</button><button class="btn sec" data-a="n">Anuluj</button></div>`, (a) => { s.remove(); if (a === 'y') yes(); });
  }

  settings(back) {
    const st = this.game.settings;
    const q = ['niska', 'srednia', 'wysoka', 'ultra'];
    const qn = { niska: 'Niska', srednia: 'Średnia', wysoka: 'Wysoka', ultra: 'Ultra' };
    const s = this.screen(`<h2>Ustawienia</h2>
      <div class="row"><span>Jakość grafiki</span><select id="s-q">${q.map((k) => `<option value="${k}" ${st.quality === k ? 'selected' : ''}>${qn[k]}</option>`).join('')}</select></div>
      <div class="row"><span>Głośność ogólna</span><input type="range" id="s-master" min="0" max="1" step="0.05" value="${st.master}"></div>
      <div class="row"><span>Muzyka</span><input type="range" id="s-music" min="0" max="1" step="0.05" value="${st.music}"></div>
      <div class="row"><span>Efekty</span><input type="range" id="s-sfx" min="0" max="1" step="0.05" value="${st.sfx}"></div>
      <div class="row"><span>Czułość myszy</span><input type="range" id="s-sens" min="0.3" max="2.5" step="0.05" value="${st.sensitivity}"></div>
      <div class="row"><span>Pole widzenia (FOV)</span><input type="range" id="s-fov" min="50" max="85" step="1" value="${st.fov}"></div>
      <div class="row"><span>Odwróć oś Y</span><input type="checkbox" id="s-inv" ${st.invertY ? 'checked' : ''}></div>
      <div class="row"><span>Wstrząsy kamery</span><input type="checkbox" id="s-shake" ${st.shake ? 'checked' : ''}></div>
      <div class="row"><span>Licznik FPS</span><input type="checkbox" id="s-fps" ${st.showFps ? 'checked' : ''}></div>
      <div class="btns"><button class="btn" data-a="ok">Zapisz</button><button class="btn sec" data-a="fs">Pełny ekran</button><button class="btn red" data-a="reset">Usuń zapis gry</button></div>`, (a) => {
      if (a === 'fs') { this.game.toggleFullscreen(); return; }
      if (a === 'reset') { this.confirm('Usuń zapis', 'Na pewno usunąć cały postęp?', () => { this.game.resetSave(); s.remove(); }); return; }
      if (a === 'ok') {
        const ns = { ...st, quality: $('#s-q', s).value, master: +$('#s-master', s).value, music: +$('#s-music', s).value, sfx: +$('#s-sfx', s).value, sensitivity: +$('#s-sens', s).value, fov: +$('#s-fov', s).value, invertY: $('#s-inv', s).checked, shake: $('#s-shake', s).checked, showFps: $('#s-fps', s).checked };
        this.game.applySettings(ns);
        s.remove(); back?.();
      }
    });
  }

  controls(back) {
    const k = (a, b) => `<span>${a.split(' ').map((x) => `<kbd>${x}</kbd>`).join(' ')}</span><span>${b}</span>`;
    const s = this.screen(`<h2>Sterowanie</h2>
      <h3>🛷 Lot saniami</h3><div class="keys">${k('W A S D', 'Lot / skręcanie (W leci tam, gdzie patrzy kamera)')}${k('Mysz', 'Obracanie kamery')}${k('Spacja', 'Wznoszenie')}${k('Ctrl', 'Obniżanie')}${k('Shift', 'Przyspieszenie')}${k('E', 'Lądowanie (na dachu lub na ulicy)')}</div>
      <h3>🎅 Na piechotę</h3><div class="keys">${k('W A S D', 'Chodzenie')}${k('Shift', 'Bieg')}${k('Ctrl', 'Skradanie (lub C)')}${k('Spacja', 'Skok')}${k('E', 'Interakcja / przytrzymaj – kradzież')}${k('F', 'Chowanie się')}${k('Q', 'Rzut odwracający uwagę (bombka / kiełbaska)')}${k('V / klik', 'Strzał z pistoletu (miasto) · cios (więzienie)')}${k('R', 'Gwizd – przywołanie sań')}${k('G', 'Pył usypiający')}${k('H', 'Kula powrotu')}${k('Tab', 'Zawartość worka')}</div>
      <h3>⚙ Inne</h3><div class="keys">${k('Esc', 'Pauza')}${k('F11', 'Pełny ekran')}${k('M', 'Wycisz dźwięk')}</div>
      <div class="btns"><button class="btn" data-a="ok">Wróć</button></div>`, () => { s.remove(); back?.(); });
  }

  statsScreen(back) {
    const d = this.game.data || this.game.loadSaveData() || null;
    if (!d) { const s = this.screen(`<h2>Statystyki</h2><p>Brak zapisanej gry. Zacznij nową grę, aby zbierać statystyki.</p><div class="btns"><button class="btn" data-a="ok">Wróć</button></div>`, () => { s.remove(); back?.(); }); return; }
    const st = d.stats;
    const pt = Math.floor(st.playTime / 60);
    const s = this.screen(`<h2>Statystyki</h2>
      <div class="statgrid">
        <div>Poziom<b>${levelFromXp(d.xp)}</b></div><div>Gotówka<b>${formatMoney(d.money)}</b></div>
        <div>Ukradziono łącznie<b>${formatMoney(st.stolen)}</b></div><div>Najlepszy skok<b>${formatMoney(st.bestHeist)}</b></div>
        <div>Okradzione domy<b>${st.houses}</b></div><div>Skradzione przedmioty<b>${st.itemsStolen}</b></div>
        <div>Aresztowania<b>${st.arrests}</b></div><div>Ucieczki z więzienia<b>${st.escapes}</b></div>
        <div>Zjedzone posiłki<b>${st.meals}</b></div><div>Złapany przez dzieci<b>${st.caughtByKids}</b></div>
        <div>Kominy<b>${st.chimneys}</b></div><div>Utknięcia w kominie<b>${st.stuck}</b></div>
        <div>Noce<b>${d.night}</b></div><div>Czas gry<b>${pt} min</b></div>
      </div>
      <h3>Osiągnięcia (${d.achievements.length}/${Object.keys(ACHIEVEMENTS).length})</h3>
      <div class="achlist">${Object.entries(ACHIEVEMENTS).map(([id, a]) => `<div class="${d.achievements.includes(id) ? 'got' : ''}"><b>${d.achievements.includes(id) ? '🏆' : '🔒'} ${a.name}</b>${a.desc}</div>`).join('')}</div>
      <div class="btns"><button class="btn" data-a="ok">Wróć</button></div>`, () => { s.remove(); back?.(); });
  }

  pause() {
    const s = this.screen(`<h2>Pauza</h2><p>Gra zapisuje się automatycznie.</p>
      <div class="btns" style="flex-direction:column">
      <button class="btn" data-a="resume">Wznów</button>
      <button class="btn sec" data-a="settings">Ustawienia</button>
      <button class="btn sec" data-a="controls">Sterowanie</button>
      <button class="btn sec" data-a="stats">Statystyki</button>
      <button class="btn red" data-a="menu">Zapisz i wyjdź do menu</button></div>`, (a) => {
      if (a === 'resume') this.game.resume();
      if (a === 'settings') { s.classList.add('hidden'); this.settings(() => s.classList.remove('hidden')); }
      if (a === 'controls') { s.classList.add('hidden'); this.controls(() => s.classList.remove('hidden')); }
      if (a === 'stats') { s.classList.add('hidden'); this.statsScreen(() => s.classList.remove('hidden')); }
      if (a === 'menu') this.game.toMenu();
    }, 'pause');
    return s;
  }

  // ---------------- powiadomienia ----------------
  toast(text, kind = '', dur = 2.8) {
    const t = el(`<div class="toast panel ${kind}">${text}</div>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, dur * 1000);
  }
  achievement(a) {
    const t = el(`<div class="achv panel"><span class="big">🏆</span><div><b>Osiągnięcie: ${a.name}</b>${a.desc}</div></div>`);
    $('#ach').appendChild(t);
    setTimeout(() => { t.style.transition = '.5s'; t.style.transform = 'translateX(130%)'; setTimeout(() => t.remove(), 600); }, 4500);
  }
  lootPop(text, color = '#ffd166') {
    const t = el(`<div class="lootpop" style="color:${color}">${text}</div>`);
    $('#sackpop').appendChild(t);
    setTimeout(() => t.remove(), 1700);
  }
  setPrompt(p) {
    if (!p) { if (!this.prompt.classList.contains('hidden')) this.prompt.classList.add('hidden'); this._pk = ''; return; }
    const key = p.text + p.key + (p.hold ? Math.round(p.hold * 20) : '') + (p.disabled ? 'd' : '');
    if (key !== this._pk) {
      this._pk = key;
      const ring = p.hold ? `<svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="4"/><circle cx="18" cy="18" r="15" fill="none" stroke="#ffd166" stroke-width="4" stroke-dasharray="${p.hold * 94} 94" transform="rotate(-90 18 18)" stroke-linecap="round"/></svg>` : '';
      this.prompt.innerHTML = `${ring}<kbd>${p.key}</kbd><span style="${p.disabled ? 'color:#9aa3c8' : ''}">${p.text}</span>`;
    }
    this.prompt.classList.remove('hidden');
  }
  subtitle(text) { this.sub.textContent = text || ''; this.sub.style.opacity = text ? 1 : 0; }
  letterbox(on) { this.letter.classList.toggle('on', on); }
  fade(to, ms = 600) { this.fadeEl.style.transition = `opacity ${ms}ms`; this.fadeEl.style.opacity = to; return new Promise((r) => setTimeout(r, ms)); }

  // ---------------- HUD ----------------
  showHud(on) { this.hud.classList.toggle('hidden', !on); }
  updateHud(s) {
    const h = this.h, g = this.game, d = g.data;
    if (!d) return;
    const set = (k, v) => { if (h[k]._v !== v) { h[k]._v = v; h[k].textContent = v; } };
    const w = (k, v) => { const p = Math.round(clamp(v, 0, 1) * 1000) / 10 + '%'; if (h[k]._w !== p) { h[k]._w = p; h[k].style.width = p; } };
    set('money', formatMoney(d.money));
    const lv = d.sack.reduce((a, b) => a + b.value, 0);
    set('loot', formatMoney(lv)); set('lootn', d.sack.length ? `${d.sack.length} szt.` : '');
    const p = g.player;
    w('st', p.stamina / 100); set('stv', Math.round(p.stamina) + '');
    h.st.style.background = p.exhausted ? 'linear-gradient(90deg,#ff6b7d,#ffa0aa)' : '';
    w('sack', p.sackFill()); set('sackv', Math.round(p.sackVolume()) + ' / ' + Math.round(p.capacity()));
    const fl = p.fat;
    w('fat', (fl + 1) / 11); set('fatv', `${fl} · ${FAT_NAMES[fl]}`);
    const lvl = levelFromXp(d.xp);
    const a = XP_LEVELS[lvl - 1] ?? 0, b = XP_LEVELS[lvl] ?? a + 1;
    set('lvl', `Poziom ${lvl}`); w('xp', (d.xp - a) / Math.max(1, b - a)); set('xpv', lvl >= XP_LEVELS.length ? 'MAX' : `${d.xp - a} / ${b - a} XP`);
    set('obj', s.objective || '');
    const nz = clamp(p.noise / 100, 0, 1);
    w('noise', nz); set('noisev', nz > 0.66 ? 'GŁOŚNO!' : nz > 0.33 ? 'słychać' : 'cicho');
    h.noise.style.background = nz > 0.66 ? '#ff4d5e' : nz > 0.33 ? '#ffd166' : '#5ee0a8';
    $('#noise').style.display = s.showNoise ? '' : 'none';
    $('#suspwrap').style.display = s.susp !== undefined ? '' : 'none';
    if (s.susp !== undefined) { w('susp', s.susp); set('suspv', s.suspText || ''); }
    set('clock', s.clock || '');
    // gwiazdki
    const wl = Math.round(s.wanted || 0);
    const sk = wl + (s.wantedFlash ? 'f' : '');
    if (this.stars._k !== sk) { this.stars._k = sk; this.stars.innerHTML = wl ? '<b>' + '★'.repeat(wl) + '</b>' + '★'.repeat(5 - wl) : ''; this.stars.classList.toggle('flash', !!s.wantedFlash); }
    // ekwipunek
    const it = d.items;
    const invK = JSON.stringify(it) + (s.invExtra || '') + (s.showAmmo ? 1 : 0);
    if (this.inv._k !== invK) {
      this.inv._k = invK;
      this.inv.innerHTML = (s.invExtra || '') + `<span title="Bombki (Q)">🎄 ${it.baubles}</span><span title="Kiełbaski (Q na zewnątrz)">🌭 ${it.treats}</span>` + (it.dust ? `<span title="Pył usypiający (G)">✨ ${it.dust}</span>` : '') + (it.globe ? `<span title="Kula powrotu (H)">🔮 ${it.globe}</span>` : '') + (s.showAmmo ? `<span title="Pistolet (V / klik)">🔫 ${it.ammo ?? 0}</span>` : '');
    }
    if (this.hint._k !== s.hint) { this.hint._k = s.hint; this.hint.innerHTML = s.hint || ''; }
  }

  // Minimapa – kanwa obracana z kamerą
  drawMinimap(o) {
    const g = this.mm, W = 380, c = W / 2;
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.clip();
    g.fillStyle = 'rgba(16,24,60,0.92)'; g.fillRect(0, 0, W, W);
    const sc = o.scale ?? 1.4;
    g.translate(c, c);
    g.rotate(o.rot ?? 0);
    g.scale(sc, sc);
    g.translate(-o.x, -o.z);
    o.draw?.(g, sc);
    g.restore();
    // gracz
    g.save(); g.translate(c, c);
    g.rotate(o.playerRot ?? 0);
    g.fillStyle = '#ffd166'; g.strokeStyle = '#1a1030'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 10); g.lineTo(0, 5); g.lineTo(-10, 10); g.closePath(); g.fill(); g.stroke();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '600 22px Fredoka'; g.textAlign = 'center';
    if (o.north !== undefined) { const a = o.north; g.fillText('N', c + Math.sin(a) * (c - 18), c - Math.cos(a) * (c - 18) + 8); }
  }

  // Etykiety nad obiektami w świecie
  setLabels(list) {
    let i = 0;
    for (const L of list) {
      let e = this.labelPool[i];
      if (!e) { e = el('<div class="wlabel panel"></div>'); this.labels.appendChild(e); this.labelPool.push(e); }
      if (e._h !== L.html) { e._h = L.html; e.innerHTML = L.html; }
      e.className = 'wlabel panel ' + (L.cls || '');
      e.style.left = L.x + 'px'; e.style.top = L.y + 'px';
      e.style.display = '';
      e.style.opacity = L.o ?? 1;
      i++;
    }
    for (; i < this.labelPool.length; i++) this.labelPool[i].style.display = 'none';
  }
}
