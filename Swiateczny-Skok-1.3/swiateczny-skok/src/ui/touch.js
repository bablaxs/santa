// Sterowanie dotykowe na telefony i tablety: joystick, przeciąganie kamerą i przyciski.
export const isTouch = () => (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) && 'ontouchstart' in window;

const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));

export class TouchControls {
  constructor(game) {
    this.game = game;
    const inp = game.input;
    inp.touch = true;
    inp.stick = { x: 0, y: 0, on: false };
    inp.touchSprint = false; inp.touchSneak = false;

    const css = document.createElement('style');
    css.textContent = `
      html,body{touch-action:none;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
      #tc{position:fixed;inset:0;z-index:40;pointer-events:none;font-family:Fredoka,system-ui,sans-serif}
      #tc.off{display:none}
      #tc .look{position:absolute;inset:0;pointer-events:auto;z-index:0}
      #tc .act,#tc .top{position:absolute;inset:0;pointer-events:none;z-index:2}
      #tc .top{inset:auto}
      #tc .stick{position:absolute;z-index:2;left:max(18px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));width:150px;height:150px;border-radius:50%;
        background:radial-gradient(circle,rgba(255,255,255,.10),rgba(255,255,255,.04));border:2px solid rgba(255,255,255,.22);pointer-events:auto}
      #tc .knob{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px;border-radius:50%;background:rgba(255,240,220,.35);border:2px solid rgba(255,255,255,.55)}
      #tc .b{position:absolute;pointer-events:auto;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-direction:column;
        color:#fff;font-weight:700;font-size:20px;line-height:1;background:rgba(20,28,60,.55);border:2px solid rgba(255,255,255,.35);text-shadow:0 1px 2px #000}
      #tc .b small{font-size:10px;font-weight:600;margin-top:2px;opacity:.85}
      #tc .b.on{background:rgba(214,40,57,.75);border-color:#ffd166}
      #tc .b.big{width:76px;height:76px;font-size:26px}
      #tc .b.md{width:58px;height:58px}
      #tc .b.sm{width:40px;height:40px;font-size:16px;border-radius:12px}
      #tc .top{position:absolute;top:max(8px,env(safe-area-inset-top));right:calc(max(8px,env(safe-area-inset-right)) + 200px * var(--tz,1) + 24px);display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;width:150px;pointer-events:none}
      #tc .top .b{position:static}
      #tc .mgb{position:absolute;z-index:3;bottom:max(16px,env(safe-area-inset-bottom));left:0;right:0;align-items:flex-end;display:none;justify-content:space-between;padding:0 24px;pointer-events:none}
      #tc.mgon .mgb{display:flex}
      #tc.mgon .top{display:none}
      #tc.mgon .stick,#tc.mgon .act{display:none}
      #tc .mgb .b{position:static;width:96px;height:96px;font-size:34px}
      #tc .hide{display:none!important}
      #ui > :not(#labels){zoom:var(--tz,1)}
      #hint{display:none!important}
      .wlabel{transform:translate(-50%,-100%) scale(var(--tz,1));transform-origin:50% 100%}
      #menu{overflow-y:auto}
      @media (max-height:800px){:root{--tz:.75}}
      @media (max-height:560px){:root{--tz:.56}}
      @media (max-height:380px){:root{--tz:.48}}
      #rot{position:fixed;inset:0;z-index:200;display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;background:#0b1030;color:#fff;font:600 20px Fredoka,system-ui,sans-serif;text-align:center;padding:24px}
      @media (orientation:portrait){#rot.need{display:flex}}
      @media (max-height:420px){#tc .stick{width:124px;height:124px}#tc .b.big{width:64px;height:64px}#tc .b.md{width:50px;height:50px}}
    `;
    document.head.appendChild(css);

    const root = this.root = document.createElement('div');
    root.id = 'tc'; root.className = 'off';
    // Prawa kolumna akcji: pozycje względem prawego dolnego rogu
    const R = (r, b) => `right:calc(max(14px,env(safe-area-inset-right)) + ${r}px);bottom:calc(max(14px,env(safe-area-inset-bottom)) + ${b}px)`;
    root.innerHTML = `
      <div class="look"></div>
      <div class="stick"><div class="knob"></div></div>
      <div class="act">
        <div class="b big" data-k="KeyE" style="${R(0, 70)}">E<small>akcja</small></div>
        <div class="b big" data-k="Space" style="${R(86, 0)}">⤒<small class="lbl-sp">skok</small></div>
        <div class="b md" data-k="ControlLeft" data-fly style="${R(0, 0)}">⤓<small>w dół</small></div>
        <div class="b md" data-k="KeyF" data-walk style="${R(92, 86)}">F<small>schowaj</small></div>
        <div class="b md" data-k="KeyQ" data-walk style="${R(6, 158)}">Q<small>rzuć</small></div>
        <div class="b md" data-t="sneak" data-walk style="${R(0, 0)}">🤫<small>skradaj</small></div>
        <div class="b md" data-t="sprint" style="${R(172, 0)}">⚡<small class="lbl-run">bieg</small></div>
        <div class="b md" data-k="KeyV" data-atk style="${R(160, 80)}">👊<small class="lbl-atk">cios</small></div>
        <div class="b md" data-k="KeyT" data-prison style="${R(160, 150)}">T<small>kieszeń</small></div>
      </div>
      <div class="top">
        <div class="b sm" data-k="KeyR" data-walk title="Gwizdnij na sanie">🛷</div>
        <div class="b sm" data-k="KeyG" data-walk title="Pył">✨</div>
        <div class="b sm" data-k="KeyH" data-walk title="Kula">🔮</div>
        <div class="b sm" data-k="Tab" data-walk title="Worek">🎒</div>
        <div class="b sm" data-k="F11" title="Pełny ekran">⛶</div>
        <div class="b sm" data-k="Escape" title="Pauza">⏸</div>
      </div>
      <div class="mgb">
        <div class="b" data-k="KeyA">◀</div>
        <div class="b" data-k="Space">⬤<small>spacja</small></div>
        <div class="b" data-k="KeyD">▶</div>
      </div>`;
    document.body.appendChild(root);

    const rot = this.rot = document.createElement('div');
    rot.id = 'rot';
    rot.innerHTML = '<div style="font-size:56px">📱↻</div><div>Obróć telefon poziomo,<br>żeby grać w Świąteczny Skok.</div>';
    document.body.appendChild(rot);

    // Przyciski (multi-touch)
    for (const b of root.querySelectorAll('.b')) {
      const k = b.dataset.k, t = b.dataset.t;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation();
        game.audio?.init?.();
        if (t === 'sneak') { inp.touchSneak = !inp.touchSneak; inp.touchSprint = false; }
        else if (t === 'sprint') { inp.touchSprint = !inp.touchSprint; inp.touchSneak = false; }
        else { b.classList.add('on'); key('keydown', k); }
        this.syncToggles();
      }, { passive: false });
      const end = (e) => { e.preventDefault(); if (k) { b.classList.remove('on'); key('keyup', k); } };
      b.addEventListener('touchend', end, { passive: false });
      b.addEventListener('touchcancel', end, { passive: false });
    }

    // Joystick
    const stick = root.querySelector('.stick'), knob = root.querySelector('.knob');
    let sid = null;
    const moveStick = (t) => {
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width / 2;
      let dx = (t.clientX - cx) / max, dy = (t.clientY - cy) / max;
      const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      inp.stick.x = dx; inp.stick.y = -dy; inp.stick.on = true;
      knob.style.transform = `translate(${dx * max * 0.7}px,${dy * max * 0.7}px)`;
    };
    stick.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; sid = t.identifier; moveStick(t); }, { passive: false });
    stick.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === sid) moveStick(t); }, { passive: false });
    const stopStick = (e) => {
      for (const t of e.changedTouches) if (t.identifier === sid) {
        sid = null; inp.stick.x = 0; inp.stick.y = 0; inp.stick.on = false; knob.style.transform = '';
      }
    };
    stick.addEventListener('touchend', stopStick); stick.addEventListener('touchcancel', stopStick);

    // Kamera: przeciąganie po pustym ekranie
    const look = root.querySelector('.look');
    const last = new Map();
    look.addEventListener('touchstart', (e) => { e.preventDefault(); game.audio?.init?.(); for (const t of e.changedTouches) last.set(t.identifier, [t.clientX, t.clientY]); }, { passive: false });
    look.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        const p = last.get(t.identifier); if (!p) continue;
        inp.mx += (t.clientX - p[0]) * 1.8; inp.my += (t.clientY - p[1]) * 1.8;
        p[0] = t.clientX; p[1] = t.clientY;
      }
    }, { passive: false });
    const endLook = (e) => { for (const t of e.changedTouches) last.delete(t.identifier); };
    look.addEventListener('touchend', endLook); look.addEventListener('touchcancel', endLook);

    // Pominięcie przerywnika: dotknięcie w dowolnym miejscu
    addEventListener('touchstart', () => {
      if (game.cine?.skippable || game.minigame) { key('keydown', 'Space'); setTimeout(() => key('keyup', 'Space'), 60); }
    }, { passive: true });
    const sk = document.getElementById('skip'); if (sk) sk.textContent = 'Dotknij ekranu – pomiń';
    this.lastSig = '';
  }
  syncToggles() {
    const inp = this.game.input;
    this.root.querySelector('[data-t="sneak"]').classList.toggle('on', inp.touchSneak);
    this.root.querySelector('[data-t="sprint"]').classList.toggle('on', inp.touchSprint);
  }
  // Wywoływane co klatkę: pokazuje tylko przyciski pasujące do sytuacji.
  update() {
    const g = this.game;
    const playing = g.state === 'play' && !g.ui.screenOpen && g.mode !== 'cine';
    const mg = !!g.minigame;
    const fly = g.mode === 'fly' || g.mode === 'sleigh';
    const walk = !fly;
    const prison = !!g.data?.prison;
    const sig = `${playing}|${mg}|${fly}|${prison}|${g.mode}|${g.loc === g.town}`;
    this.rot.classList.toggle('need', g.state !== 'boot');
    if (mg) for (const k of document.querySelectorAll('#mg kbd')) {
      const t = k.textContent.trim().toUpperCase();
      if (t === 'SPACJA' || t === 'SPACJĘ') k.textContent = '⬤ (lub dotknij ekranu)';
      else if (t === 'A') k.textContent = '◀'; else if (t === 'D') k.textContent = '▶';
    }
    if (sig === this.lastSig) return;
    this.lastSig = sig;
    const inp = g.input;
    if (!playing && !mg) { inp.stick.x = inp.stick.y = 0; inp.stick.on = false; }
    this.root.classList.toggle('off', !playing && !mg);
    this.root.classList.toggle('mgon', mg);
    for (const b of this.root.querySelectorAll('[data-fly]')) b.classList.toggle('hide', !fly);
    for (const b of this.root.querySelectorAll('[data-walk]')) b.classList.toggle('hide', !walk || (prison && ['KeyR', 'KeyG', 'KeyH'].includes(b.dataset.k)));
    for (const b of this.root.querySelectorAll('[data-prison]')) b.classList.toggle('hide', !prison);
    const town = g.loc === g.town && !prison;
    this.root.querySelector('[data-atk]').classList.toggle('hide', fly || !(prison || town));
    this.root.querySelector('.lbl-atk').textContent = prison ? 'cios' : 'strzał';
    this.root.querySelector('.lbl-sp').textContent = fly ? 'w górę' : 'skok';
    this.root.querySelector('.lbl-run').textContent = fly ? 'turbo' : 'bieg';
    if (fly) { inp.touchSneak = false; }
    this.syncToggles();
  }
}
