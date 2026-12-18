// Ekonomia: łupy, jedzenie, ulepszenia, poziomy otyłości, doświadczenie, osiągnięcia.

// Łupy – wartość, objętość w worku, waga, rzadkość, hałas przy kradzieży.
export const LOOT = {
  socks: { name: 'Wełniane skarpetki', value: [8, 20], size: 1, weight: 0.2, rarity: 'pospolity', model: 'socks', noise: 4 },
  toycar: { name: 'Zdalnie sterowane autko', value: [25, 60], size: 2, weight: 0.6, rarity: 'pospolity', model: 'toycar', noise: 10 },
  teddy: { name: 'Pluszowy miś', value: [20, 45], size: 3, weight: 0.4, rarity: 'pospolity', model: 'teddy', noise: 3 },
  headphones: { name: 'Słuchawki bezprzewodowe', value: [90, 180], size: 2, weight: 0.4, rarity: 'rzadki', model: 'headphones', noise: 6 },
  phone: { name: 'Smartfon', value: [250, 520], size: 1, weight: 0.3, rarity: 'rzadki', model: 'phone', noise: 4 },
  tablet: { name: 'Tablet', value: [200, 380], size: 2, weight: 0.6, rarity: 'rzadki', model: 'tablet', noise: 5 },
  drone: { name: 'Dron z kamerą', value: [160, 300], size: 3, weight: 0.8, rarity: 'rzadki', model: 'drone', noise: 9 },
  console: { name: 'Konsola do gier', value: [380, 700], size: 4, weight: 1.6, rarity: 'epicki', model: 'console', noise: 12 },
  laptop: { name: 'Laptop', value: [500, 950], size: 4, weight: 1.8, rarity: 'epicki', model: 'laptop', noise: 10 },
  watch: { name: 'Złoty zegarek', value: [600, 1300], size: 1, weight: 0.2, rarity: 'epicki', model: 'watch', noise: 3 },
  jewelry: { name: 'Szkatułka z biżuterią', value: [800, 1800], size: 2, weight: 0.6, rarity: 'legendarny', model: 'jewelry', noise: 8 },
  collectible: { name: 'Złota figurka kolekcjonerska', value: [2500, 4200], size: 2, weight: 1, rarity: 'legendarny', model: 'collectible', noise: 6 },
};
export const RARITY_COLOR = { pospolity: '#d8dde6', rzadki: '#5ec8ff', epicki: '#c77dff', legendarny: '#ffc94a' };

// Tabela losowania łupu zależna od zamożności domu (0..1)
export function rollLoot(wealth, rnd = Math.random) {
  const table = [
    ['socks', 30 - wealth * 25], ['toycar', 22 - wealth * 14], ['teddy', 22 - wealth * 15], ['headphones', 10 + wealth * 6], ['phone', 5 + wealth * 9],
    ['tablet', 5 + wealth * 7], ['drone', 4 + wealth * 6], ['console', 3 + wealth * 10], ['laptop', 2 + wealth * 9], ['watch', wealth * 8], ['jewelry', wealth * 6], ['collectible', wealth * 1.2 + 0.2],
  ];
  const tot = table.reduce((a, b) => a + Math.max(0, b[1]), 0);
  let r = rnd() * tot;
  for (const [id, w] of table) { r -= Math.max(0, w); if (r <= 0) return id; }
  return 'socks';
}
export function lootValue(id, wealth, rnd = Math.random) {
  const L = LOOT[id];
  return Math.round(L.value[0] + (L.value[1] - L.value[0]) * (rnd() * 0.6 + wealth * 0.4));
}

// Menu McSanta
export const FOOD = {
  fries: { name: 'Frytki', price: 8, food: 0.6, stamina: 15, icon: '🍟', buff: null, desc: '+wytrzymałość' },
  cheese: { name: 'Cheeseburger', price: 12, food: 1, stamina: 25, icon: '🍔', buff: null, desc: '+brzuch, +wytrzymałość' },
  double: { name: 'Podwójny burger', price: 20, food: 1.8, stamina: 40, icon: '🍔', buff: 'strength', desc: 'Siła: +30% udźwigu na noc' },
  nuggets: { name: 'Nuggetsy', price: 14, food: 1, stamina: 25, icon: '🍗', buff: 'dogtreat', desc: '+2 przysmaki dla psów' },
  cola: { name: 'Cola', price: 6, food: 0.4, stamina: 35, icon: '🥤', buff: 'sugar', desc: 'Cukrowy kop: szybszy bieg' },
  icecream: { name: 'Lody', price: 7, food: 0.5, stamina: 10, icon: '🍦', buff: 'chill', desc: 'Zimna krew: wolniejsze wykrywanie' },
  mega: { name: 'MEGA zestaw świąteczny', price: 60, food: 4, stamina: 100, icon: '🎄', buff: 'mega', desc: 'Wszystkie bonusy naraz!' },
};

export const BUFFS = {
  strength: { name: 'Siła burgera', desc: '+30% udźwigu', dur: 600 },
  sugar: { name: 'Cukrowy kop', desc: '+20% prędkości biegu', dur: 300 },
  chill: { name: 'Zimna krew', desc: '-30% szybkości wykrycia', dur: 600 },
};

// 11 poziomów brzucha (0..10). Każdy wpływa na wiele parametrów.
export const FAT_NAMES = ['Szczupły', 'Przy kości', 'Okrąglutki', 'Pulchny', 'Brzuszek', 'Bęben', 'Beczułka', 'Kula', 'Mega kula', 'Planeta', 'CZARNA DZIURA'];
export function fatLevel(food) { return Math.max(0, Math.min(10, Math.floor(food / 2.5))); }
export function fatStats(lvl) {
  const k = lvl / 10;
  return {
    speed: 1 - k * 0.36,           // prędkość chodu/biegu
    stamina: 100 - k * 40,          // maks. wytrzymałość
    noise: 1 + k * 1.1,             // głośność kroków
    chimney: k,                     // trudność komina
    stuckChance: lvl >= 5 ? (lvl - 4) * 0.13 : 0,
    sleigh: 1 - k * 0.25,           // obciążenie sań
    jump: 1 - k * 0.35,
    // pozytywne efekty:
    capacity: 1 + k * 0.8,          // silniejszy – większy udźwig worka
    breakFree: k * 0.65,            // szansa wyrwania się policjantowi
    respect: lvl * 6,               // respekt w więzieniu
    dogResist: k * 0.6,             // pies szybciej się odbija od brzucha
    warmth: k,                      // mniej zużycia wytrzymałości na mrozie
  };
}

// Ulepszenia w Lombardzie
export const UPGRADES = [
  { id: 'boots1', cat: 'Buty', name: 'Filcowe kapcie', price: 250, desc: 'Kroki ciszej o 25%', lvl: 1 },
  { id: 'boots2', cat: 'Buty', name: 'Buty ninja-elfa', price: 900, desc: 'Kroki ciszej o 50%', lvl: 3, req: 'boots1' },
  { id: 'sack1', cat: 'Worek', name: 'Duży worek', price: 300, desc: 'Pojemność +50%', lvl: 1 },
  { id: 'sack2', cat: 'Worek', name: 'Worek bez dna', price: 1200, desc: 'Pojemność +120%', lvl: 4, req: 'sack1' },
  { id: 'sleigh1', cat: 'Sanie', name: 'Sanie sportowe', price: 500, desc: 'Prędkość lotu +20%', lvl: 2 },
  { id: 'sleigh2', cat: 'Sanie', name: 'Sanie rakietowe', price: 1800, desc: 'Prędkość lotu +45%, szybsze wznoszenie', lvl: 5, req: 'sleigh1' },
  { id: 'deer1', cat: 'Renifery', name: 'Renifery na kawie', price: 400, desc: 'Przyspieszenie +40%, lżejsze obciążenie', lvl: 2 },
  { id: 'deer2', cat: 'Renifery', name: 'Renifery olimpijczycy', price: 1500, desc: 'Brzuch nie obciąża sań', lvl: 4, req: 'deer1' },
  { id: 'gloves', cat: 'Skradanie', name: 'Rękawiczki złodzieja', price: 350, desc: 'Kradzież 40% szybciej', lvl: 1 },
  { id: 'sneak', cat: 'Skradanie', name: 'Kurs cichego kroku', price: 600, desc: 'Szybsze skradanie, cichsze drzwi', lvl: 2 },
  { id: 'ears', cat: 'Skradanie', name: 'Elfie uszy', price: 800, desc: 'Widzisz stan domowników przez ściany', lvl: 3 },
  { id: 'outfit_ninja', cat: 'Stroje', name: 'Strój Mikołaja-ninja', price: 700, desc: 'Trudniej cię zauważyć (-25%)', lvl: 2, outfit: 'ninja' },
  { id: 'outfit_sweep', cat: 'Stroje', name: 'Strój kominiarza', price: 500, desc: 'Łatwiejsze kominy', lvl: 1, outfit: 'sweep' },
  { id: 'outfit_gold', cat: 'Stroje', name: 'Złoty strój', price: 2500, desc: 'Lombard płaci +15%', lvl: 5, outfit: 'gold' },
  { id: 'bell', cat: 'Magia', name: 'Magiczny dzwoneczek', price: 450, desc: 'Rzucone bombki hałasują dłużej i dalej', lvl: 2 },
  { id: 'dust', cat: 'Magia', name: 'Pył usypiający (x2)', price: 300, desc: 'G: usypia pobliskich domowników', lvl: 2, consumable: 'dust', qty: 2 },
  { id: 'globe', cat: 'Magia', name: 'Kula powrotu', price: 400, desc: 'H: natychmiastowy powrót do sań', lvl: 3, consumable: 'globe', qty: 1 },
  { id: 'treats', cat: 'Jedzenie', name: 'Kiełbaski dla psów (x3)', price: 60, desc: 'Q na zewnątrz: odwraca uwagę psa', lvl: 1, consumable: 'treats', qty: 3 },
  { id: 'ammo', cat: 'Jedzenie', name: 'Magazynek do pistoletu (x12)', price: 120, desc: 'V / klik: strzał – ogłusza policjantów (podnosi poziom poszukiwań!)', lvl: 1, consumable: 'ammo', qty: 12 },
  { id: 'baubles', cat: 'Jedzenie', name: 'Piernikowe bombki (x5)', price: 40, desc: 'Q: rzut odwracający uwagę', lvl: 1, consumable: 'baubles', qty: 5 },
];

export const OUTFITS = {
  classic: { name: 'Klasyczny', coat: 0xc8102e, pants: 0xb00d26, fur: 0xfbf7ee },
  ninja: { name: 'Ninja', coat: 0x22202c, pants: 0x18161f, fur: 0x4b4660 },
  sweep: { name: 'Kominiarz', coat: 0x2e2e33, pants: 0x222226, fur: 0xd6d0c4 },
  gold: { name: 'Złoty', coat: 0xd9a520, pants: 0xb8860b, fur: 0xfff3d0 },
  prison: { name: 'Więzienny', coat: 0xff7a1a, pants: 0xff7a1a, fur: 0xfbf7ee },
};

export const XP_LEVELS = [0, 150, 450, 1000, 1900, 3200, 5000, 7500, 11000, 16000, 22000];
export function levelFromXp(xp) { let l = 1; while (l < XP_LEVELS.length && xp >= XP_LEVELS[l]) l++; return l; }

export const DISTRICTS = [
  { id: 0, name: 'Stare Miasto', level: 1, desc: 'Skromne domki – dobre na początek.' },
  { id: 1, name: 'Osiedle Sosnowe', level: 3, desc: 'Domy piętrowe i kamienice. Więcej psów.' },
  { id: 2, name: 'Wzgórze Willowe', level: 5, desc: 'Wille bogaczy: czujniki ruchu i drogie łupy.' },
];

export const ACHIEVEMENTS = {
  first: { name: 'Pierwszy skok', desc: 'Okradnij pierwszy dom.' },
  ghost: { name: 'Duch Świąt', desc: 'Okradnij dom bez budzenia nikogo.' },
  rich: { name: 'Gruby portfel', desc: 'Zgromadź 5000 zł.' },
  fat5: { name: 'Bęben', desc: 'Osiągnij 5. poziom brzucha.' },
  fat10: { name: 'Czarna dziura', desc: 'Osiągnij maksymalny brzuch.' },
  jailbreak: { name: 'Wielka ucieczka', desc: 'Ucieknij z więzienia.' },
  allroutes: { name: 'Mistrz ucieczek', desc: 'Ucieknij z więzienia każdą z trzech dróg.' },
  served: { name: 'Resocjalizacja?', desc: 'Odsiedź cały wyrok.' },
  dog: { name: 'Przyjaciel psów', desc: 'Odwróć uwagę psa kiełbaską.' },
  stuck: { name: 'Korek w kominie', desc: 'Utknij w kominie.' },
  legend: { name: 'Legenda', desc: 'Ukradnij przedmiot legendarny.' },
  stars5: { name: 'Wróg publiczny nr 1', desc: 'Zdobądź 5 gwiazdek poszukiwania.' },
  mega: { name: 'Smakosz', desc: 'Zjedz MEGA zestaw świąteczny.' },
  villa: { name: 'Wielki skok', desc: 'Okradnij willę.' },
  pickpocket: { name: 'Lepkie palce', desc: 'Okradnij 5 współwięźniów.' },
  night5: { name: 'Stały bywalec', desc: 'Przetrwaj 5 nocy.' },
};

export function freshSave() {
  return {
    version: 2,
    money: 60, xp: 0, food: 2,
    sack: [],
    upgrades: [],
    outfit: 'classic',
    items: { treats: 2, baubles: 5, dust: 0, globe: 0, ammo: 12 },
    buffs: {},
    night: 1, robbed: [], wanted: 0,
    stamina: 100,
    prison: null,
    escapes: [],
    stats: { stolen: 0, houses: 0, arrests: 0, meals: 0, escapes: 0, caughtByKids: 0, bestHeist: 0, playTime: 0, itemsStolen: 0, nights: 1, pickpockets: 0, dogsDistracted: 0, chimneys: 0, stuck: 0 },
    achievements: [],
    introSeen: false,
    lastPos: null,
  };
}
