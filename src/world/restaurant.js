// Restauracja McSanta – wnętrze 3D: lada z kasjerką, kuchnia z frytownicą, stoliki, klienci.
// Zamówienie przy ladzie → taca z jedzeniem → siadanie przy stoliku → animacja jedzenia → brzuch rośnie.
import * as THREE from 'three';
import { Builder, Geo, mesh } from '../gfx/builder.js';
import { Tex } from '../gfx/textures.js';
import { Location } from './location.js';
import { createHumanoid, SKINS } from '../gfx/characters.js';
import { createGiftBox, GIFT_COLORS } from '../gfx/models.js';
import { FOOD, BUFFS, fatLevel, FAT_NAMES } from '../game/economy.js';
import { formatMoney, clamp, rand, pick } from '../core/util.js';
import { NavGrid } from '../ai/nav.js';

// Modele jedzenia
export function foodModel(id) {
  const g = new THREE.Group();
  if (id === 'fries') {
    const box = mesh(Geo.cyl(4, 0.9, 0.7), 0xd7263d); box.scale.set(0.09, 0.14, 0.06); box.rotation.y = Math.PI / 4; box.position.y = 0.07; g.add(box);
    for (let i = 0; i < 9; i++) { const f = mesh(Geo.box(0), 0xffd23b); f.scale.set(0.015, 0.12, 0.015); f.position.set((i % 3 - 1) * 0.025, 0.16, (Math.floor(i / 3) - 1) * 0.02); f.rotation.z = (i - 4) * 0.06; g.add(f); }
  } else if (id === 'cheese' || id === 'double') {
    const n = id === 'double' ? 2 : 1;
    const bun = mesh(Geo.hemi(16), 0xd99a4e); bun.scale.set(0.1, 0.07, 0.1); bun.position.y = 0.05 + n * 0.05; g.add(bun);
    for (let i = 0; i < n; i++) {
      const p = mesh(Geo.cyl(16), 0x5a3420); p.scale.set(0.105, 0.025, 0.105); p.position.y = 0.04 + i * 0.05; g.add(p);
      const c = mesh(Geo.box(0), 0xffc23d); c.scale.set(0.15, 0.008, 0.15); c.rotation.y = 0.4 + i; c.position.y = 0.058 + i * 0.05; g.add(c);
      const s = mesh(Geo.cyl(16), 0x4ab04a); s.scale.set(0.11, 0.008, 0.11); s.position.y = 0.068 + i * 0.05; g.add(s);
    }
    const bot = mesh(Geo.cyl(16), 0xd99a4e); bot.scale.set(0.1, 0.03, 0.1); bot.position.y = 0.015; g.add(bot);
  } else if (id === 'nuggets') {
    const box = mesh(Geo.rbox(0.16, 0.07, 0.11, 0.01), 0xffc23d); box.position.y = 0.035; g.add(box);
    for (let i = 0; i < 6; i++) { const n = mesh(Geo.sphere(8), 0xd08a3a); n.scale.set(0.035, 0.022, 0.03); n.position.set((i % 3 - 1) * 0.045, 0.08, (Math.floor(i / 3) - 0.5) * 0.04); g.add(n); }
  } else if (id === 'cola') {
    const cup = mesh(Geo.cyl(14, 0.9, 0.75), 0xd7263d); cup.scale.set(0.06, 0.2, 0.06); cup.position.y = 0.1; g.add(cup);
    const lid = mesh(Geo.cyl(14), 0xffffff); lid.scale.set(0.062, 0.01, 0.062); lid.position.y = 0.2; g.add(lid);
    const st = mesh(Geo.cyl(6), 0xffffff); st.scale.set(0.006, 0.12, 0.006); st.position.set(0.01, 0.26, 0); st.rotation.z = 0.15; g.add(st);
  } else if (id === 'icecream') {
    const cone = mesh(Geo.cone(10), 0xd9a35e); cone.scale.set(0.04, 0.12, 0.04); cone.rotation.x = Math.PI; cone.position.y = 0.06; g.add(cone);
    const sc = mesh(Geo.sphere(12), 0xfff4e8); sc.scale.setScalar(0.05); sc.position.y = 0.14; g.add(sc);
    const ch = mesh(Geo.sphere(8), 0xd7263d); ch.scale.setScalar(0.015); ch.position.y = 0.19; g.add(ch);
  } else if (id === 'mega') {
    const b = createGiftBox(0.32, 0.22, 0.24, 0xd7263d, 0xffd23b); g.add(b);
    const f = foodModel('fries'); f.position.set(0.05, 0.22, 0); g.add(f);
    const c = foodModel('cola'); c.position.set(-0.22, 0, 0.05); g.add(c);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class Restaurant extends Location {
  constructor(game) {
    super(game, 'diner');
    this.interior = true;
    this.W = 16; this.D = 12;
    this.seats = [];
    this.order = null; this.tray = null;
    this.build();
  }
  build() {
    const b = new Builder(), W = this.W, D = this.D, H = 3.4, sc = this.scene;
    sc.background = new THREE.Color(0x0b1028);
    sc.fog = new THREE.Fog(0x0b1028, 20, 40);
    sc.add(new THREE.HemisphereLight(0xfff2dc, 0x5a3a3a, 1.1));
    const key = new THREE.DirectionalLight(0xffe8c8, 0.6); key.position.set(4, 10, 6); sc.add(key);
    // podłoga, ściany, sufit
    b.box('checker', 0xffffff, W / 2, -0.1, D / 2, W, 0.2, D, { uv: 1.2 });
    this.world.add({ minX: 0, maxX: W, minY: -0.2, maxY: 0, minZ: 0, maxZ: D, navIgnore: true, floor: true });
    b.box('paint', 0xfff6ea, W / 2, H + 0.1, D / 2, W, 0.2, D);
    const wall = (x, z, w, d) => { b.box('tile', 0xfde8e0, x, H / 2, z, w, H, d, { uv: 1.4 }); this.world.add({ minX: x - w / 2, maxX: x + w / 2, minY: 0, maxY: H, minZ: z - d / 2, maxZ: z + d / 2, wall: true }); };
    wall(W / 2, -0.1, W, 0.2); wall(-0.1, D / 2, 0.2, D); wall(W + 0.1, D / 2, 0.2, D);
    wall(3.5, D + 0.1, 7, 0.2); wall(12.5, D + 0.1, 7, 0.2);
    b.box('tile', 0xfde8e0, 8, 2.9, D + 0.1, 2, 1, 0.2);
    // pas dekoracyjny
    for (const [x, z, w, d] of [[W / 2, 0.01, W, 0.02], [0.01, D / 2, 0.02, D], [W - 0.01, D / 2, 0.02, D]]) b.box('paint', 0xd7263d, x, 1.1, z, w, 0.35, d);
    // okna od frontu z widokiem na śnieżną noc
    for (const x of [2.2, 5, 11, 13.8]) {
      b.box('paint', 0xffffff, x, 1.8, D - 0.02, 2.2, 1.6, 0.06);
      b.plane('emit', 0x1a2a5a, x, 1.8, D - 0.06, 2.0, 1.4, { ry: Math.PI, uv: 0, i: 1 });
      b.plane('emit', 0xdfe8ff, x, 1.2, D - 0.07, 2.0, 0.2, { ry: Math.PI, uv: 0, i: 0.9 });
    }
    // drzwi wejściowe (wyjście)
    b.box('glass', 0xbfe0ff, 8, 1.2, D + 0.05, 1.8, 2.4, 0.06);
    b.box('paint', 0xd7263d, 8, 0.02, D - 0.6, 1.8, 0.02, 1.0);
    this.exitPos = new THREE.Vector3(8, 0, D - 1.2);
    this.addInteract({ pos: new THREE.Vector3(8, 1, D - 0.6), radius: 1.4, label: 'Wyjdź z restauracji', action: () => this.game.leaveDiner() });
    // lada
    b.box('paint', 0xd7263d, 8, 0.55, 3.4, 9, 1.1, 0.8, { r: 0.04 });
    b.box('gloss', 0xf4f1ea, 8, 1.12, 3.4, 9.2, 0.06, 0.9);
    b.box('paint', 0xffc23d, 8, 0.85, 3.81, 9, 0.12, 0.02);
    this.world.add({ minX: 3.5, maxX: 12.5, minY: 0, maxY: 1.15, minZ: 3.0, maxZ: 3.8, sight: false });
    // kasy
    for (const x of [6, 10]) { b.box('paint', 0x222226, x, 1.3, 3.3, 0.5, 0.3, 0.35, { rx: -0.4 }); b.box('emit', 0x5ac0ff, x, 1.33, 3.43, 0.4, 0.2, 0.02, { rx: -0.4, i: 1.5 }); }
    // kuchnia za ladą
    b.box('metal', 0xb8bcc6, 4, 0.5, 0.8, 3, 1.0, 1.0);
    b.box('paint', 0x333338, 4, 1.02, 0.8, 2.8, 0.04, 0.9);
    for (let i = 0; i < 2; i++) b.box('metal', 0x8a8e9a, 3.3 + i * 1.3, 1.05, 0.8, 0.9, 0.1, 0.6);
    b.box('metal', 0xb8bcc6, 9, 0.5, 0.8, 2.6, 1.0, 1.0);
    b.box('paint', 0x1a1a1a, 9, 1.02, 0.8, 2.4, 0.03, 0.8);
    b.box('metal', 0xc8ccd6, 13.5, 1.0, 0.5, 1.2, 2.0, 0.8);
    b.box('metal', 0xa0a4ae, 7, 2.6, 0.5, 6, 0.8, 0.9);
    this.world.add({ minX: 2.5, maxX: 14.2, minY: 0, maxY: 2, minZ: 0, maxZ: 1.3 });
    this.fryer = new THREE.Vector3(3.6, 1.1, 0.8);
    this.grill = new THREE.Vector3(9, 1.05, 0.8);
    // tablica menu
    const menuT = Tex.menuBoard();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ map: menuT, toneMapped: false, color: new THREE.Color(1.3, 1.3, 1.3) }));
    board.position.set(8, 2.85, 0.05); sc.add(board);
    // napis
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.75), new THREE.MeshBasicMaterial({ map: Tex.sign('McSANTA', '#b5122a', '#ffd23b'), toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5), transparent: true }));
    sg.position.set(8, 2.9, D - 0.08); sg.rotation.y = Math.PI; sc.add(sg);
    // boksy ze stolikami
    const cols = [0xd7263d, 0xffc23d, 0x2e86ab];
    let si = 0;
    for (const [x, z, ry] of [[2.2, 6.4, 0], [5.2, 6.4, 0], [10.8, 6.4, 0], [13.8, 6.4, 0], [2.2, 9.6, 0], [13.8, 9.6, 0]]) {
      const c = cols[si % 3];
      b.box('plank', 0xf4f1ea, x, 0.75, z, 1.2, 0.06, 0.8, { r: 0.02 });
      b.cyl('metal', 0x888888, x, 0.37, z, 0.05, 0.74);
      for (const s of [-1, 1]) {
        b.box('fabric', c, x, 0.25, z + s * 0.85, 1.4, 0.5, 0.55, { r: 0.08 });
        b.box('fabric', c, x, 0.75, z + s * 1.12, 1.4, 0.9, 0.18, { r: 0.08 });
        this.world.add({ minX: x - 0.7, maxX: x + 0.7, minY: 0, maxY: 1.2, minZ: z + s * 0.85 - 0.3 + (s > 0 ? 0.1 : -0.1) * 0, maxZ: z + s * 0.85 + 0.35 });
        const seat = { pos: new THREE.Vector3(x, 0.32, z + s * 0.82), yaw: s > 0 ? Math.PI : 0, table: new THREE.Vector3(x, 0.78, z + s * 0.2), stand: new THREE.Vector3(x + 1.05, 0, z + s * 0.6), taken: false };
        this.seats.push(seat);
      }
      this.world.add({ minX: x - 0.6, maxX: x + 0.6, minY: 0, maxY: 0.8, minZ: z - 0.4, maxZ: z + 0.4, sight: false });
      si++;
    }
    // choinka i dekoracje
    b.cyl('paint', 0xb5122a, 8, 0.15, 8.6, 0.35, 0.3);
    for (let j = 0; j < 4; j++) b.cone('paint', 0x1a5a3e, 8, 0.7 + j * 0.45, 8.6, 1.1 - j * 0.22, 0.85, { seg: 14 });
    b.sphere('emit', 0xffd27a, 8, 2.6, 8.6, 0.2, 0.2, 0.08, { i: 4 });
    for (let k = 0; k < 18; k++) { const a = k * 1.3, h = 0.6 + (k / 18) * 1.7, r = 1.0 - (k / 18) * 0.8; b.sphere('emit', GIFT_COLORS[k % 8], 8 + Math.cos(a) * r, h, 8.6 + Math.sin(a) * r, 0.06, 0.06, 0.06, { i: 3 }); }
    this.world.add({ minX: 7, maxX: 9, minY: 0, maxY: 2.5, minZ: 7.6, maxZ: 9.6, sight: false });
    for (let i = 0; i < 3; i++) { const g = createGiftBox(0.4, 0.3, 0.4, GIFT_COLORS[i * 2], 0xffd166); g.position.set(7.3 + i * 0.7, 0, 9.5); sc.add(g); }
    // girlanda pod sufitem
    for (let i = 0; i < 40; i++) { const x = 0.4 + i * 0.39; b.sphere('emit', GIFT_COLORS[i % 8], x, H - 0.25 - Math.sin((i % 10) / 10 * Math.PI) * 0.25, 0.15, 0.05, 0.05, 0.05, { i: 3 }); }
    // lampy
    for (const [x, z] of [[4, 6], [12, 6], [4, 10], [12, 10], [8, 4.5]]) {
      b.cyl('emit', 0xfff0d0, x, H - 0.05, z, 0.5, 0.05, 0.5, { i: 1.6 });
      const l = new THREE.PointLight(0xffe2b8, 9, 10, 1.5); l.position.set(x, H - 0.4, z); sc.add(l);
    }
    this.static = b.build();
    sc.add(this.static);
    // kasjerka
    this.cashier = createHumanoid({ kind: 'cashier', coat: 0xd7263d, pants: 0x2a2a30, skin: pick(SKINS), hair: pick([0x2a1a10, 0xe8c070, 0xb05020]), hairStyle: 2 });
    this.cashier.root.position.set(8, 0, 2.5); sc.add(this.cashier.root);
    const cap = mesh(Geo.cyl(16), 0xffc23d); cap.scale.set(0.26, 0.1, 0.26); cap.position.y = 0.2; this.cashier.headGroup?.add(cap);
    this.cashier.anim.play('idle');
    this.addInteract({ pos: new THREE.Vector3(8, 1, 4.1), radius: 1.6, label: () => this.order ? (this.order.ready ? 'Odbierz tacę' : 'Czekasz na zamówienie…') : 'Złóż zamówienie przy ladzie', enabled: () => !this.tray, action: () => this.counter() });
    // klienci przy stolikach
    this.customers = [];
    const freeSeats = [0, 3, 6, 9];
    for (const i of freeSeats) {
      const s = this.seats[i];
      const c = createHumanoid({ kind: 'customer', coat: pick([0x2e86ab, 0x3bb273, 0x7b2cbf, 0xf2a541, 0x444466]), pants: 0x2a3040, skin: pick(SKINS), hair: pick([0x2a1a10, 0x5a3622, 0xe8c070, 0x888888]), hairStyle: Math.floor(Math.random() * 3), beard: Math.random() < 0.3 });
      c.root.position.copy(s.pos); c.root.rotation.y = s.yaw; sc.add(c.root);
      c.anim.play('sit');
      s.taken = true;
      const f = foodModel(pick(['cheese', 'fries', 'nuggets', 'cola']));
      f.position.copy(s.table); sc.add(f);
      this.customers.push({ rig: c, seat: s, t: Math.random() * 10, talk: pick(['Ale mróz dzisiaj!', 'Słyszałeś? Ktoś okrada domy w nocy…', 'Mikołaj? Tutaj? O tej porze?', 'Najlepsze frytki w mieście.', 'Ten Mikołaj chyba nie żałuje sobie burgerów…']) });
    }
    for (const s of this.seats) if (!s.taken) {
      this.addInteract({ pos: s.stand.clone().setY(0.8), radius: 1.0, label: () => this.tray ? 'Usiądź i zjedz' : 'Usiądź (najpierw zamów jedzenie)', enabled: () => !s.taken && !this.eating, action: () => this.tray ? this.sitAndEat(s) : this.game.ui.toast('Najpierw zamów coś przy ladzie.') });
    }
    this.steam = this.smoke;
  }

  enter() { this.game.audio.setMood('diner'); }

  counter() {
    const g = this.game;
    if (this.order) {
      if (this.order.ready) this.takeTray();
      return;
    }
    this.openMenu();
  }
  openMenu() {
    const g = this.game, d = g.data;
    const cart = {};
    g.pauseInput = true;
    const render = () => {
      const total = Object.entries(cart).reduce((a, [k, n]) => a + FOOD[k].price * n, 0);
      const cards = Object.entries(FOOD).map(([k, f]) => `<div class="card ${cart[k] ? 'owned' : ''}" data-a="add:${k}"><div class="ic">${f.icon}</div><b>${f.name}</b><small>${f.desc}</small><div class="price">${formatMoney(f.price)}${cart[k] ? ` · ×${cart[k]}` : ''}</div></div>`).join('');
      return `<h2>🍔 McSanta – zamówienie</h2><p>Kasjerka: „Dobry wieczór! Co podać? Wygląda pan na… głodnego.”</p>
        <div class="shopgrid">${cards}</div>
        <p style="margin-top:14px">Do zapłaty: <b style="color:var(--gold)">${formatMoney(total)}</b> · Masz: ${formatMoney(d.money)} · Brzuch: ${FAT_NAMES[fatLevel(d.food)]}</p>
        <div class="btns"><button class="btn" data-a="buy" ${total === 0 || total > d.money ? 'disabled' : ''}>Zamów i zapłać</button><button class="btn sec" data-a="clear">Wyczyść</button><button class="btn sec" data-a="close">Odejdź</button></div>`;
    };
    const s = g.ui.screen(render(), (a) => {
      if (a.startsWith('add:')) { const k = a.slice(4); if (Object.values(cart).reduce((x, y) => x + y, 0) < 6) cart[k] = (cart[k] || 0) + 1; else g.ui.toast('Na tacy zmieści się maks. 6 pozycji.'); s.querySelector('.dialog').innerHTML = render(); return; }
      if (a === 'clear') { for (const k in cart) delete cart[k]; s.querySelector('.dialog').innerHTML = render(); return; }
      if (a === 'close') { g.ui.closeScreen(); g.pauseInput = false; g.input.lock(); return; }
      if (a === 'buy') {
        const total = Object.entries(cart).reduce((x, [k, n]) => x + FOOD[k].price * n, 0);
        if (total > d.money) return;
        d.money -= total;
        g.audio.play('cash', this.cashier.root.position, 1);
        const items = []; for (const [k, n] of Object.entries(cart)) for (let i = 0; i < n; i++) items.push(k);
        this.order = { items, t: 2.5 + items.length * 0.6, ready: false };
        g.ui.closeScreen(); g.pauseInput = false; g.input.lock();
        g.ui.toast('Zamówienie przyjęte! Kasjerka idzie do kuchni.', 'gold');
      }
    }, 'shop');
  }
  takeTray() {
    const g = this.game, p = g.player;
    const tray = new THREE.Group();
    const t = mesh(Geo.rbox(0.55, 0.03, 0.4, 0.015), 0xd7263d); tray.add(t);
    this.order.items.forEach((k, i) => { const m = foodModel(k); m.position.set(((i % 3) - 1) * 0.17, 0.02, (Math.floor(i / 3) - 0.5) * 0.17); m.scale.setScalar(0.85); m.userData.id = k; tray.add(m); });
    this.tray = tray;
    this.trayItems = this.order.items.slice();
    if (this.trayOnCounter) { this.scene.remove(this.trayOnCounter); this.trayOnCounter = null; }
    this.order = null;
    p.rig.chest.add(tray);
    tray.position.set(0, -0.1, 0.42);
    p.rig.anim.overlay.carry = 1;
    p.play({ dur: 0.5, pose: 'pick' });
    g.audio.play('pickup', p.pos, 0.6);
    g.ui.toast('Masz tacę! Znajdź wolny stolik.', 'gold');
  }
  sitAndEat(seat) {
    const g = this.game, p = g.player;
    seat.taken = true; this.eating = true;
    const from = p.pos.clone(), fy = p.yaw;
    // dojście i siadanie
    p.play({
      dur: 0.9, pose: 'walk',
      update: (k) => { p.pos.lerpVectors(from, seat.pos.clone().setY(0), k); p.yaw = fy + ((seat.yaw - fy + Math.PI * 3) % (Math.PI * 2) - Math.PI) * k; p.rig.anim.params.phase += 0.15; },
      done: () => {
        // taca na stół
        p.rig.chest.remove(this.tray);
        this.tray.position.copy(seat.table); this.tray.rotation.set(0, seat.yaw, 0);
        this.scene.add(this.tray);
        p.rig.anim.overlay.carry = 0;
        p.pos.copy(seat.pos);
        this.eatNext(seat);
      },
    });
  }
  eatNext(seat) {
    const g = this.game, p = g.player, d = g.data;
    const id = this.trayItems.shift();
    if (!id) {
      // koniec – wstajemy
      p.play({ dur: 1.0, pose: 'sit', update: (k) => { if (k > 0.5) p.pos.lerpVectors(seat.pos, seat.stand, (k - 0.5) * 2); }, done: () => { p.pos.copy(seat.stand); p.pos.y = 0; this.eating = false; seat.taken = false; this.scene.remove(this.tray); this.tray = null; g.ui.toast('Mniam! Brzuch pełny, można wracać do roboty.', 'gold'); g.save(); } });
      return;
    }
    const f = FOOD[id];
    const model = this.tray.children.find((c) => c.userData.id === id && !c.userData.eaten);
    if (model) model.userData.eaten = true;
    const startFood = d.food;
    const bites = id === 'mega' ? 6 : 3;
    let lastBite = -1;
    // trzymanie jedzenia w dłoni
    let held = null;
    if (model) { held = model; this.tray.remove(model); p.rig.handR.add(held); held.position.set(0, -0.1, 0.05); held.scale.setScalar(0.9); }
    p.play({
      dur: 1.4 + bites * 0.55, pose: id === 'cola' ? 'eat' : 'eat',
      update: (k) => {
        p.pos.copy(seat.pos); p.yaw = seat.yaw;
        const b = Math.floor(k * bites);
        if (b !== lastBite && k < 0.98) { lastBite = b; g.audio.play(id === 'cola' ? 'slurp' : 'eat', p.pos, 0.9); p.rig.jiggle.vy -= 1.5; }
        // brzuch rośnie na żywo
        d.food = startFood + f.food * k;
        p.rig.setFat(fatLevel(d.food) + (d.food / 2.5 - fatLevel(d.food)) * 0.6);
        if (held) held.scale.setScalar(0.9 * (1 - k * 0.92));
      },
      done: () => {
        if (held) p.rig.handR.remove(held);
        const before = fatLevel(startFood);
        g.eatFood(id, true);
        const after = fatLevel(d.food);
        if (after > before) { g.ui.toast(`Brzuch rośnie! Poziom ${after}: ${FAT_NAMES[after]}`, 'gold', 3); g.audio.play('burp', p.pos, 1); }
        this.eatNext(seat);
      },
    });
  }

  update(dt, t) {
    super.update(dt);
    const g = this.game;
    // kasjerka
    const c = this.cashier;
    if (this.order && !this.order.ready) {
      this.order.t -= dt;
      c.root.rotation.y = Math.PI;
      c.anim.params.phase += dt * 4;
      c.anim.play(this.order.t > 1 ? 'pick' : 'walk');
      if (Math.random() < dt * 4) this.smoke.emit(this.fryer.x + rand(-0.4, 0.4), this.fryer.y, this.fryer.z, 0, 0.6, 0.1, 1.5, 0.25, 0.9, 0.9, 0.9, 0.25, { grow: 0.4 });
      if (Math.random() < dt * 2) g.audio.play('crackle', this.fryer, 0.5);
      if (this.order.t <= 0) {
        this.order.ready = true;
        const tr = new THREE.Group();
        tr.add(mesh(Geo.rbox(0.55, 0.03, 0.4, 0.015), 0xd7263d));
        this.order.items.forEach((k, i) => { const m = foodModel(k); m.position.set(((i % 3) - 1) * 0.17, 0.02, (Math.floor(i / 3) - 0.5) * 0.17); m.scale.setScalar(0.85); tr.add(m); });
        tr.position.set(8, 1.16, 3.4); this.scene.add(tr); this.trayOnCounter = tr;
        g.audio.play('chime', tr.position, 1);
        g.ui.toast('„Zamówienie gotowe!” – odbierz tacę przy ladzie (E).', 'gold');
      }
    } else {
      c.root.rotation.y = 0;
      c.anim.play(this.order?.ready ? 'talk' : 'idle');
    }
    c.update(dt, 0, 0);
    // klienci jedzą i gadają
    for (const cu of this.customers) {
      cu.t += dt;
      cu.rig.anim.play(Math.sin(cu.t * 0.4) > 0.3 ? 'eat' : 'sit');
      cu.rig.anim.params.act = (cu.t * 0.5) % 1;
      cu.rig.update(dt, 0, 0);
      const pd = cu.seat.pos.distanceTo(g.player.pos);
      if (pd < 2.2 && !cu.said) { cu.said = true; g.ui.subtitle('Klient: „' + cu.talk + '”'); setTimeout(() => g.ui.subtitle(''), 3000); }
      if (pd > 4) cu.said = false;
    }
    if (Math.random() < dt * 1.5) this.smoke.emit(this.grill.x + rand(-0.8, 0.8), this.grill.y, this.grill.z, 0, 0.5, 0.1, 1.2, 0.2, 0.9, 0.9, 0.9, 0.18, { grow: 0.4 });
  }
  hud() {
    return { objective: this.tray ? 'Usiądź przy wolnym stoliku i zjedz' : this.order ? 'Poczekaj na zamówienie' : 'Zamów jedzenie przy ladzie (E) albo wyjdź', showNoise: false };
  }
  drawMinimap(g) {
    g.fillStyle = 'rgba(255,120,120,0.25)'; g.fillRect(0, 0, this.W, this.D);
    g.fillStyle = '#d7263d'; g.fillRect(3.5, 3, 9, 0.8);
    for (const s of this.seats) { g.fillStyle = s.taken ? '#666' : '#5ee0a8'; g.beginPath(); g.arc(s.pos.x, s.pos.z, 0.25, 0, 7); g.fill(); }
  }
}
