// Dane domów: położenie, typ, zamożność, poziom trudności i zagrożenia.
import { rng } from '../core/util.js';

const NAMES_SMALL = ['Domek Kowalskich', 'Chatka Nowaków', 'Domek pod Jemiołą', 'Piernikowa 3', 'Domek Wiśniewskich', 'Cynamonowa 7', 'Chatka Lewandowskich', 'Domek Babci Zosi'];
const NAMES_MID = ['Dom Zielińskich', 'Sosnowa 12', 'Dom Wójcików', 'Dom Kamińskich', 'Świerkowa 4', 'Dom Szymańskich'];
const NAMES_VILLA = ['Willa Złotych', 'Rezydencja Prezesa', 'Willa Pod Gwiazdą', 'Pałacyk Dąbrowskich', 'Willa Influencerki'];

export const SPECIAL = {
  police: { cx: -18, cz: -18 },
  diner: { cx: 18, cz: -18 },
  shop: { cx: 18, cz: 18 },
  prison: { cx: -118, cz: 0 },
};

export function makeHouses() {
  const r = rng(1224);
  const houses = [];
  const smallBlocks = [[-18, 18], [-54, 18], [-54, 54], [-18, 54]];
  const midBlocks = [[18, 54], [54, 18], [54, -18]];
  const villaBlocks = [[-54, -18], [-54, -54], [-18, -54], [18, -54], [54, -54]];
  const wallColors = [0xe8d3b0, 0xc9e2e0, 0xf1c6c0, 0xd9d0ea, 0xf4e7c5, 0xbfd7ea, 0xe9c9a5, 0xd7e8c8];
  const roofColors = [0x8b2f3a, 0x3b4a6b, 0x5a3b2e, 0x2f5a4a, 0x6b3b5a];
  let id = 0, ni = { s: 0, m: 0, v: 0 };
  for (const [bx, bz] of smallBlocks) {
    for (const side of [-1, 1]) {
      const ry = side < 0 ? 0 : Math.PI; // front +z lub -z
      houses.push({
        id: id++, type: 'small', district: 0, name: NAMES_SMALL[ni.s++ % NAMES_SMALL.length],
        cx: bx + side * 7, cz: bz + (side < 0 ? 4 : -4), lot: { x0: bx + (side < 0 ? -14 : 0), x1: bx + (side < 0 ? 0 : 14), z0: bz - 14, z1: bz + 14 }, ry,
        w: 8, d: 7, floors: 1, wealth: 0.1 + r() * 0.2, wall: r.pick(wallColors), roof: r.pick(roofColors), seed: r.int(1, 99999),
      });
    }
  }
  for (const [bx, bz] of midBlocks) {
    for (const side of [-1, 1]) {
      const ry = side < 0 ? 0 : Math.PI;
      houses.push({
        id: id++, type: 'mid', district: 1, name: NAMES_MID[ni.m++ % NAMES_MID.length],
        cx: bx + side * 7, cz: bz + (side < 0 ? 3 : -3), lot: { x0: bx + (side < 0 ? -14 : 0), x1: bx + (side < 0 ? 0 : 14), z0: bz - 14, z1: bz + 14 }, ry,
        w: 9, d: 8, floors: 2, wealth: 0.35 + r() * 0.2, wall: r.pick(wallColors), roof: r.pick(roofColors), seed: r.int(1, 99999),
      });
    }
  }
  // kamienica / blok mieszkalny
  houses.push({ id: id++, type: 'block', district: 1, name: 'Kamienica Śnieżna 1', cx: 54, cz: 54, lot: { x0: 40, x1: 68, z0: 40, z1: 68 }, ry: 0, w: 14, d: 11, floors: 4, wealth: 0.45, wall: 0xd8b48a, roof: 0x444a5c, seed: r.int(1, 99999) });
  for (const [bx, bz] of villaBlocks) {
    houses.push({
      id: id++, type: 'villa', district: 2, name: NAMES_VILLA[ni.v++ % NAMES_VILLA.length],
      cx: bx, cz: bz + 2, lot: { x0: bx - 14, x1: bx + 14, z0: bz - 14, z1: bz + 14 }, ry: bz < -40 ? Math.PI : 0,
      w: 15, d: 10, floors: 2, wealth: 0.7 + r() * 0.3, wall: r.pick([0xf5f0e6, 0xe8e2d4, 0xdfe6ee, 0xf2e3d0]), roof: r.pick([0x2f3542, 0x3b2e2e, 0x23303f]), seed: r.int(1, 99999),
    });
  }
  // zagrożenia zależne od zamożności
  for (const h of houses) {
    const w = h.wealth;
    const rr = rng(h.seed);
    h.difficulty = Math.min(5, Math.max(1, Math.round(1 + w * 4 + rr.range(-0.4, 0.4))));
    h.dog = h.type === 'block' ? null : rr.chance(0.25 + w * 0.5) ? (rr.chance(0.45) ? 'chained' : 'free') : null;
    h.kids = h.type === 'villa' ? 2 : h.type === 'mid' && rr.chance(0.4) ? 2 : 1;
    h.sleepDepth = 1.25 - w * 0.5 + rr.range(-0.15, 0.15); // im mniej, tym lżejszy sen
    h.creaky = 0.12 + rr.range(0, 0.15) + (h.type === 'small' ? 0.08 : 0);
    h.toys = 3 + rr.int(0, 4);
    h.sensors = h.type === 'villa' ? 1 + (w > 0.85 ? 1 : 0) : 0;
    h.lootScale = 1 + w * 4;
  }
  return houses;
}

// Losowe wydarzenia nocy w domu (nieprzewidywalność)
export const HOUSE_EVENTS = [
  { id: 'cat', name: 'Kot domowy', desc: 'Po domu kręci się kot, który lubi zrzucać rzeczy.' },
  { id: 'dad_tv', name: 'Tata zasnął przed TV', desc: 'Ktoś śpi na kanapie w salonie!' },
  { id: 'sleepwalker', name: 'Lunatyk', desc: 'Dziecko chodzi przez sen po domu.' },
  { id: 'thirsty', name: 'Nocne pragnienie', desc: 'Dziecko może wstać po szklankę wody.' },
  { id: 'golden', name: 'Złoty prezent', desc: 'Pod choinką leży coś wyjątkowego…' },
  { id: 'none', name: 'Spokojna noc', desc: '' },
];
