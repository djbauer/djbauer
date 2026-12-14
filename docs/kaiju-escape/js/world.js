'use strict';
// ============================================================
//  world.js - the maps. Each land (Japan, then the Titan Isles)
//  is built from overlapping ovals, roughened with noise, then
//  filled with biomes, cities, roads, bridges, shrines and
//  secrets. Same seed = same map.
//
//  Each map square has two layers:
//    ground : what you walk on (grass, sand, water, lava...)
//    obj    : what stands on it (tree, boulder, building...)
// ============================================================

const WORLD_W = 300, WORLD_H = 220;

const GR = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, SNOW: 4, ASH: 5, LAVA: 6, PAVE: 7, CAVE: 8, FARM: 9, SPRING: 10, DIRT: 11, MUD: 12 };
const GROUND_INFO = [
  { name: 'Deep Water',    pass: 'deep',   speed: 0.6,  col: '#1b4f93', mini: '#1b4f93' },
  { name: 'Shallow Water', pass: 'water',  speed: 0.74, col: '#43b0de', mini: '#3f9fd4' },
  { name: 'Sand',          pass: 'ground', speed: 0.95, col: '#f0dea4', mini: '#ecd9a0' },
  { name: 'Grass',         pass: 'ground', speed: 1,    col: '#74b84c', mini: '#6fb24a' },
  { name: 'Snow',          pass: 'ground', speed: 0.9,  col: '#eef5fc', mini: '#e8f0f8' },
  { name: 'Ash',           pass: 'ground', speed: 1,    col: '#5e5764', mini: '#5b5560' },
  { name: 'Lava',          pass: 'ground', speed: 0.8,  col: '#ff8a1f', mini: '#ff7a1a' },
  { name: 'Pavement',      pass: 'ground', speed: 1.05, col: '#bdb9ae', mini: '#a9a69c' },
  { name: 'Cave Floor',    pass: 'ground', speed: 1,    col: '#7a6450', mini: '#6b5645' },
  { name: 'Farmland',      pass: 'ground', speed: 0.92, col: '#a8c957', mini: '#9bbf4e' },
  { name: 'Hot Spring',    pass: 'ground', speed: 0.8,  col: '#8eeadf', mini: '#7fe0d6' },
  { name: 'Dirt',          pass: 'ground', speed: 1,    col: '#b39a70', mini: '#a58a63' },
  { name: 'Swamp Mud',     pass: 'ground', speed: 0.8,  col: '#6f7a4a', mini: '#66704a' },
];

const OB = { NONE: 0, TREE: 1, PINE: 2, BAMBOO: 3, SAKURA: 4, ROCK: 5, CRYSTAL: 6, MOUNTAIN: 7, WALL: 8, HOUSE: 9, BUILDING: 10, TOWER: 11, FACTORY: 12, RUBBLE: 13, HIDDEN: 14, FIRECRYSTAL: 15,
  CLAM: 16, GOLDROCK: 17, SHROOM: 18, PALM: 19, VINETREE: 20, CACTUS: 21, BONES: 22, SUNSTONE: 23, RUIN: 24, BARRACK: 25, BUNKER: 26, PYLON: 27, REACTOR: 28 };
// hp + drops = can be smashed. regrow = seconds until it grows / is rebuilt.
const OBJ_INFO = [
  { name: '', solid: false },
  { name: 'Tree',         solid: true, hp: 2, drops: { wood: 2 }, regrow: 150, fx: 'leaf', mini: '#3f8f3a' },
  { name: 'Pine Tree',    solid: true, hp: 2, drops: { wood: 2 }, regrow: 150, fx: 'pine', mini: '#3c7a5a' },
  { name: 'Bamboo',       solid: true, hp: 1, drops: { wood: 1 }, regrow: 110, fx: 'leaf', mini: '#5fae4a' },
  { name: 'Cherry Tree',  solid: true, hp: 2, drops: { wood: 2, food: 1 }, regrow: 160, fx: 'petal', mini: '#f2a7c4' },
  { name: 'Boulder',      solid: true, hp: 3, drops: { stone: 3 }, regrow: 200, fx: 'rock', mini: '#8d949c' },
  { name: 'Crystal',      solid: true, hp: 3, drops: { crystal: 2 }, regrow: 240, fx: 'crystal', mini: '#5cecec' },
  { name: 'Mountain',     solid: true, mini: '#7d8590' },
  { name: 'Cave Wall',    solid: true, mini: '#4a4038' },
  { name: 'House',        solid: true, hp: 2, drops: { wood: 2, stone: 1 }, regrow: 420, alert: 1, building: true, lit: 'house_lit', fx: 'house', mini: '#c9a37a' },
  { name: 'Building',     solid: true, hp: 4, drops: { metal: 2, stone: 1 }, regrow: 420, alert: 2, building: true, lit: 'building_lit', fx: 'concrete', mini: '#8f96a6' },
  { name: 'Skyscraper',   solid: true, hp: 8, drops: { metal: 5, stone: 2, gold: 1 }, regrow: 480, alert: 3, building: true, lit: 'tower_lit', fx: 'glass', mini: '#6d86b5' },
  { name: 'Factory',      solid: true, hp: 6, drops: { metal: 5, gear: 1 }, regrow: 480, alert: 3, building: true, lit: 'factory_lit', fx: 'concrete', mini: '#9a7f6a' },
  { name: 'Rubble',       solid: false, mini: '#8a7f70' },
  { name: '',             solid: true },
  { name: 'Fire Crystal', solid: true, hp: 3, drops: { crystal: 3 }, regrow: 240, fx: 'firecrystal', mini: '#ff9a3c' },
  { name: 'Giant Clam',   solid: false, hp: 2, drops: { pearl: 1, food: 1 }, regrow: 260, fx: 'shell', mini: '#f4c8e0' },
  { name: 'Gold Vein',    solid: true, hp: 4, drops: { gold: 2, stone: 1 }, regrow: 320, fx: 'gold', mini: '#ffd54a' },
  { name: 'Glow Shroom',  solid: true, hp: 2, drops: { shroom: 2 }, regrow: 200, fx: 'shroom', mini: '#b98cff' },
  { name: 'Palm Tree',    solid: true, hp: 2, drops: { wood: 2, food: 1 }, regrow: 150, fx: 'leaf', mini: '#4fae5a' },
  { name: 'Jungle Tree',  solid: true, hp: 3, drops: { wood: 2, vine: 2 }, regrow: 170, fx: 'leaf', mini: '#2f8a4a' },
  { name: 'Cactus',       solid: true, hp: 2, drops: { food: 2 }, regrow: 170, fx: 'leaf', mini: '#6fae5a' },
  { name: 'Fossil Bones', solid: true, hp: 3, drops: { fossil: 2, stone: 1 }, regrow: 260, fx: 'bone', mini: '#efe6d0' },
  { name: 'Sunstone',     solid: true, hp: 4, drops: { sunstone: 2 }, regrow: 280, fx: 'sun', mini: '#ffe36a' },
  { name: 'Old Pillar',   solid: true, hp: 4, drops: { stone: 3, gold: 1 }, regrow: 400, fx: 'rock', mini: '#b9b3a4' },
  { name: 'Robot Hut',    solid: true, hp: 3, drops: { metal: 2, gear: 1 }, regrow: 420, alert: 1, building: true, lit: 'barrack_lit', fx: 'metal', mini: '#8a94a8' },
  { name: 'Bunker',       solid: true, hp: 5, drops: { metal: 3, gear: 1 }, regrow: 420, alert: 2, building: true, lit: 'bunker_lit', fx: 'metal', mini: '#6f7890' },
  { name: 'Power Pylon',  solid: true, hp: 9, drops: { metal: 5, gear: 2, crystal: 1 }, regrow: 480, alert: 3, building: true, lit: 'pylon_lit', fx: 'glass', mini: '#7fe9ff' },
  { name: 'Reactor',      solid: true, hp: 7, drops: { metal: 4, gear: 2, sunstone: 1 }, regrow: 480, alert: 3, building: true, lit: 'reactor_lit', fx: 'metal', mini: '#ff9a5a' },
];

// ---------- the lands ----------
// Everything that is different between Japan and the Titan Isles lives here.
// The game copies the current land's lists into REGIONS, CITIES, SHRINES... when you travel.
const LANDS = [
  {
    id: 'japan', name: 'Japan', mapTitle: 'MAP OF JAPAN', seed: 2025, music: 'explore',
    tint: ['#74b84c', '#7cc052', '#67b862', '#7bb84a', '#8cc257', '#63aa50', '#78b64c', '#5fa658', '#74b84c', '#4fae6a', '#74b84c'],
    regions: [
    { name: 'Open Ocean', tier: 2 },
    { name: 'Kyushu', x: 46, y: 166, tier: 1 },
    { name: 'Shikoku', x: 104, y: 174, tier: 2 },
    { name: 'Chugoku', x: 84, y: 138, tier: 2 },
    { name: 'Kansai', x: 118, y: 128, tier: 2 },
    { name: 'Chubu', x: 148, y: 114, tier: 3 },
    { name: 'Kanto', x: 186, y: 100, tier: 4 },
    { name: 'Tohoku', x: 208, y: 64, tier: 3 },
    { name: 'Hokkaido', x: 240, y: 24, tier: 4 },
    { name: 'Monster Island', x: 40, y: 70, tier: 4 },
    { name: 'Pacific Trench', x: 276, y: 150, tier: 4 },
  ],
    cities: [
    { name: 'Fukuoka',   x: 52,  y: 150, r: 7,  tier: 1 },
    { name: 'Hiroshima', x: 86,  y: 138, r: 7,  tier: 2 },
    { name: 'Kochi',     x: 104, y: 175, r: 5,  tier: 2 },
    { name: 'Osaka',     x: 114, y: 132, r: 9,  tier: 2, decor: 'castle' },
    { name: 'Kyoto',     x: 128, y: 120, r: 6,  tier: 2, decor: 'pagoda', green: true },
    { name: 'Nagoya',    x: 148, y: 120, r: 9,  tier: 3 },
    { name: 'Neo-Tokyo', x: 190, y: 98,  r: 14, tier: 4, decor: 'tower' },
    { name: 'Sendai',    x: 208, y: 66,  r: 7,  tier: 3 },
    { name: 'Sapporo',   x: 232, y: 24,  r: 8,  tier: 4 },
  ],
    home: { x0: 24, y0: 164, x1: 33, y1: 171, door: { x: 34, y: 167 }, altar: { x: 26, y: 165 }, turtle: { x: 30, y: 169 }, trader: { x: 26, y: 170 }, spawn: { x: 31, y: 167 } },
    homeZone: { x0: 14, y0: 156, x1: 44, y1: 180 },
    sites: {
    aso:    { x: 48,  y: 180, name: 'Mount Aso' },
    fuji:   { x: 164, y: 108, name: 'Mount Fuji' },
    peak:   { x: 252, y: 17,  name: 'Frozen Peak' },
    arena:  { x: 250, y: 25 },
    lake:   { x: 137, y: 111, name: 'Lake Biwa' },
    lab:    { x: 100, y: 126, name: 'Research Lab' },
    plant:  { x: 140, y: 104, name: 'Power Plant' },
    airbase:{ x: 218, y: 76,  name: 'Air Base' },
    naval:  { x: 186, y: 116, name: 'Naval Base' },
    trench: { x: 276, y: 150, name: 'Pacific Trench' },
    mecha:  { x: 238, y: 128 },
    monster:{ x: 40,  y: 70,  name: 'Monster Island' },
  },
    shrines: [
    { name: 'Home Shrine',      x: 37,  y: 165 },
    { name: 'Aso Shrine',       x: 55,  y: 171 },
    { name: 'Hiroshima Shrine', x: 78,  y: 134 },
    { name: 'Shikoku Shrine',   x: 112, y: 171 },
    { name: 'Kyoto Shrine',     x: 133, y: 127 },
    { name: 'Fuji Shrine',      x: 157, y: 115 },
    { name: 'Tokyo Bay Shrine', x: 175, y: 115 },
    { name: 'Sendai Shrine',    x: 199, y: 72 },
    { name: 'Hokkaido Shrine',  x: 222, y: 30 },
  ],
    springs: [{ x: 36, y: 185 }, { x: 94, y: 176 }, { x: 156, y: 101 }, { x: 210, y: 50 }, { x: 257, y: 29 }],
    relicSpots: [[42, 178], [50, 189], [59, 183], [120, 176], [74, 130], [133, 107], [164, 100], [196, 84], [266, 28], [150, 80], [38, 68], [224, 168]],
    relicNames: ['Jade Dragon', 'Lava Pearl', 'Golden Koi', 'Bamboo Flute', 'Samurai Helm', 'Lake Mirror', 'Fuji Stone', 'Storm Drum', 'Ice Lantern', 'Lonely Bell', 'Monster Tooth', 'Coral Crown'],
    deepOnly: ['150,80', '38,68', '224,168'],
    gateAt: [276, 150],
    weather: (g, reg) => (g === GR.SNOW || reg === 8) ? 'snow' : (g === GR.ASH || g === GR.LAVA) ? 'ember' : (reg === 4 || reg === 5) ? 'petal' : null,
    gen: genJapan,
  },
  {
    id: 'isles', name: 'the Titan Isles', mapTitle: 'MAP OF THE TITAN ISLES', seed: 4077, music: 'isles',
    tint: ['#6cc46a', '#6cc46a', '#3f9f55', '#5f8f5a', '#b7b860', '#c2a468', '#6f8f5a', '#7a9a6a', '#6cc46a', '#7fb060'],
    regions: [
      { name: 'Open Ocean', tier: 2 },
      { name: 'Turtle Bay', x: 52, y: 172, tier: 1 },
      { name: 'Whispering Jungle', x: 92, y: 126, tier: 2 },
      { name: 'Glowmire Swamp', x: 150, y: 74, tier: 3 },
      { name: 'Bone Desert', x: 182, y: 160, tier: 2 },
      { name: 'Sunstone Canyon', x: 232, y: 112, tier: 3 },
      { name: 'Mount Titan', x: 216, y: 46, tier: 4 },
      { name: 'Iron Citadel', x: 272, y: 44, tier: 4 },
      { name: 'Coral Atoll', x: 28, y: 70, tier: 3 },
      { name: 'Skull Rock', x: 278, y: 186, tier: 3 },
    ],
    cities: [
      { name: 'Camp Rivet',    x: 100, y: 118, r: 6, tier: 2 },
      { name: 'The Scrapyard', x: 180, y: 164, r: 8, tier: 2 },
      { name: 'Mire Station',  x: 160, y: 82,  r: 5, tier: 3 },
      { name: 'Gearworks',     x: 232, y: 108, r: 8, tier: 3 },
      { name: 'Iron Citadel',  x: 272, y: 47,  r: 9, tier: 4 },
    ],
    home: { x0: 30, y0: 168, x1: 39, y1: 175, door: { x: 40, y: 171 }, altar: { x: 32, y: 169 }, turtle: { x: 36, y: 173 }, trader: { x: 32, y: 174 }, spawn: { x: 37, y: 171 } },
    homeZone: { x0: 20, y0: 160, x1: 50, y1: 184 },
    sites: {
      titan:  { x: 216, y: 42,  name: 'Mount Titan' },
      crater: { x: 216, y: 58,  name: 'Titan Crater' },
      mire:   { x: 146, y: 62,  name: "Queen's Pool" },
      scrap:  { x: 196, y: 150, name: 'Scrap Arena' },
      core:   { x: 272, y: 41,  name: 'Citadel Core' },
      temple: { x: 96,  y: 142, name: 'Old Kaiju Temple' },
      bones:  { x: 166, y: 174, name: 'Titan Bones' },
      cages:  { x: 232, y: 114 },
      atoll:  { x: 28,  y: 70,  name: 'Coral Atoll' },
      skull:  { x: 278, y: 186, name: 'Skull Rock' },
    },
    shrines: [
      { name: 'Bay Shrine',     x: 43,  y: 169 },
      { name: 'Jungle Shrine',  x: 84,  y: 138 },
      { name: 'Desert Shrine',  x: 164, y: 152 },
      { name: 'Canyon Shrine',  x: 222, y: 127 },
      { name: 'Mire Shrine',    x: 134, y: 86 },
      { name: 'Titan Shrine',   x: 203, y: 64 },
      { name: 'Citadel Shrine', x: 257, y: 53 },
    ],
    springs: [{ x: 60, y: 160 }, { x: 108, y: 108 }, { x: 198, y: 172 }, { x: 242, y: 92 }, { x: 172, y: 62 }],
    relicSpots: [[58, 182], [96, 142], [112, 104], [156, 88], [176, 176], [244, 124], [28, 70], [278, 186]],
    relicNames: ['Turtle Drum', 'Vine Crown', 'Moon Mushroom', 'Titan Tooth', 'Sun Disk', 'Robot Heart', 'Coral Trident', 'Skull Lantern'],
    deepOnly: ['28,70', '278,186'],
    gateAt: [44, 190],
    weather: (g, reg) => (g === GR.ASH || g === GR.LAVA) ? 'ember' : reg === 3 ? 'spore' : reg === 4 ? 'sand' : reg === 2 ? 'leaf' : null,
    gen: genIsles,
  },
];
let LAND = LANDS[0];
// These always hold the lists for the land you are in right now
const REGIONS = [], CITIES = [], SHRINES = [], SPRINGS = [], RELIC_SPOTS = [], RELIC_NAMES = [], HOME = {}, HOME_ZONE = {}, SITES = {};
function useLand(n) {
  const L = LAND = LANDS[n];
  const fill = (dst, src) => { dst.length = 0; for (const v of src) dst.push(v); };
  const swap = (dst, src) => { for (const k of Object.keys(dst)) delete dst[k]; Object.assign(dst, src); };
  fill(REGIONS, L.regions); fill(CITIES, L.cities); fill(SHRINES, L.shrines); fill(SPRINGS, L.springs); fill(RELIC_SPOTS, L.relicSpots); fill(RELIC_NAMES, L.relicNames);
  swap(HOME, L.home); swap(HOME_ZONE, L.homeZone); swap(SITES, L.sites);
  return L;
}
useLand(0);

// ---------- shared tools for building a map ----------
function makeBuilder(seed) {
  const W = WORLD_W, H = WORLD_H, N = W * H;
  const B = { W, H, N, seed, rng: mulberry32(seed), decor: [],
    ground: new Uint8Array(N), obj: new Uint8Array(N), variant: new Uint8Array(N), ohp: new Uint8Array(N),
    road: new Uint8Array(N), explored: new Uint8Array(N), region: new Uint8Array(N), shore: new Uint8Array(N), keep: new Uint8Array(N) };
  const { ground, obj, road, keep } = B;
  const I = B.I = (x, y) => y * W + x;
  const inb = B.inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const isWater = B.isWater = g => g === GR.DEEP || g === GR.SHALLOW;
  const disc = B.disc = (cx, cy, r, fn) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (!inb(x, y)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) fn(x, y, d, I(x, y));
    }
  };
  // a giant landmark stands here: nothing else may use these squares
  B.footprint = (cx, cy, rx, ry) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (!inb(x, y)) continue;
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) { const i = I(x, y); if (isWater(ground[i])) ground[i] = GR.GRASS; obj[i] = OB.HIDDEN; keep[i] = 1; }
    }
  };
  B.pad = (cx, cy, r, g) => disc(cx, cy, r, (x, y, d, i) => { if (!isWater(ground[i]) && obj[i] !== OB.HIDDEN) { obj[i] = OB.NONE; ground[i] = g; keep[i] = 1; } });
  const put = (x, y, type) => {
    if (!inb(x, y)) return;
    const i = I(x, y);
    if (obj[i] === OB.HIDDEN || obj[i] === OB.WALL || ground[i] === GR.CAVE || ground[i] === GR.LAVA) return;
    obj[i] = OB.NONE; keep[i] = 1;
    if (isWater(ground[i])) road[i] = 2;
    else if (road[i] !== 1) road[i] = type;
  };
  const carve = (x0, y0, x1, y1, type) => {
    let x = x0, y = y0, ix = 0, iy = 0;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    put(x, y, type);
    while (ix < dx || iy < dy) {
      if (iy >= dy || (ix < dx && (1 + 2 * ix) * dy < (1 + 2 * iy) * dx)) { x += sx; ix++; } else { y += sy; iy++; }
      put(x, y, type);
    }
  };
  // type 1 = paved highway, 3 = dirt trail. Roads turn into bridges over water.
  const highway = B.highway = (pts, type) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
      const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.round(len / 9));
      let px = ax, py = ay;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        let qx = Math.round(lerp(ax, bx, t)), qy = Math.round(lerp(ay, by, t));
        if (s < steps) {     // gentle bends so roads do not look ruler-straight
          const nx = -(by - ay) / len, ny = (bx - ax) / len, off = (vnoise(qx / 7, qy / 7, 31) - 0.5) * 5;
          const wx = Math.round(qx + nx * off), wy = Math.round(qy + ny * off);
          if (inb(wx, wy) && !isWater(ground[I(wx, wy)]) && !isWater(ground[I(qx, qy)])) { qx = wx; qy = wy; }
        }
        carve(px, py, qx, qy, type);
        px = qx; py = qy;
      }
    }
  };
  B.toRoad = (sx, sy, type) => {     // dirt trail from a site to the nearest road
    let best = null, bd = 40;
    for (let y = sy - 30; y <= sy + 30; y++) for (let x = sx - 30; x <= sx + 30; x++) {
      if (!inb(x, y) || road[I(x, y)] !== 1) continue;
      const d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) highway([[sx, sy], best], type);
  };
  return B;
}
// Land or sea? Overlapping ovals with a noisy edge. fix(x, y, land) can force special spots.
function bLand(B, ovals, fix) {
  const { W, H, ground, I, seed } = B;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = 9;
    for (const e of ovals) { const dx = (x - e[0]) / e[2], dy = (y - e[1]) / e[3]; m = Math.min(m, dx * dx + dy * dy); }
    const n = fbm(x / 18, y / 18, seed, 3);
    let land = m < 0.82 + (n - 0.5) * 0.6;
    if (x < 4 || y < 4 || x >= W - 4 || y >= H - 4) land = false;
    land = fix(x, y, land);
    ground[I(x, y)] = land ? GR.GRASS : GR.DEEP;
  }
}
function bRegions(B) {
  for (let y = 0; y < B.H; y++) for (let x = 0; x < B.W; x++) {
    let best = 0, bd = 46;
    for (let r = 1; r < REGIONS.length; r++) { const d = Math.hypot(x - REGIONS[r].x, y - REGIONS[r].y); if (d < bd) { bd = d; best = r; } }
    B.region[B.I(x, y)] = best;
  }
}
// kit = which objects a town is made of
const TOWN_KIT = { tower: OB.TOWER, big: OB.BUILDING, small: OB.HOUSE, works: OB.FACTORY, tree: OB.TREE, farm: true };
const LEGION_KIT = { tower: OB.PYLON, big: OB.BUNKER, small: OB.BARRACK, works: OB.REACTOR, tree: OB.NONE, farm: false };
function bCity(B, c, kit) {
  const { rng, ground, obj, road, keep, I, isWater, disc, decor } = B;
  disc(c.x, c.y, c.r + 1, (x, y, d0, i) => {
    if (isWater(ground[i]) || obj[i] === OB.HIDDEN) return;
    const d = d0 + (rng() - 0.5) * 1.6;
    if (d > c.r) return;
    ground[i] = GR.PAVE; obj[i] = OB.NONE;
    if ((x - c.x) % 4 === 0 || (y - c.y) % 4 === 0) { road[i] = 1; return; }
    const r = rng();
    if (c.green && r < 0.3) { ground[i] = GR.GRASS; obj[i] = r < 0.2 ? OB.SAKURA : OB.NONE; return; }
    if (d < c.r * 0.32) obj[i] = r < 0.6 ? kit.tower : kit.big;
    else if (d < c.r * 0.72) { if (r < 0.74) obj[i] = kit.big; else if (r < 0.84) { if (kit.tree) { ground[i] = GR.GRASS; obj[i] = kit.tree; } } }
    else { if (r < 0.5) obj[i] = kit.small; else if (r < 0.6) obj[i] = kit.works; else if (r < 0.72) obj[i] = kit.big; }
  });
  if (c.decor) {
    for (let y = c.y - 1; y <= c.y + 1; y++) for (let x = c.x - 1; x <= c.x + 1; x++) { const i = I(x, y); obj[i] = OB.NONE; ground[i] = GR.PAVE; road[i] = 1; }
    obj[I(c.x, c.y)] = OB.HIDDEN; keep[I(c.x, c.y)] = 1;
    decor.push({ sprite: c.decor, x: (c.x + 0.5) * TILE, y: (c.y + 1) * TILE });
  }
  // farmland around the edge of town
  if (kit.farm) disc(c.x, c.y, c.r + 5, (x, y, d, i) => { if (d > c.r + 1 && ground[i] === GR.GRASS && obj[i] === OB.NONE && rng() < 0.22) ground[i] = GR.FARM; });
}
// The home cave: a walled room with one door on the east side
function bHome(B) {
  const { ground, obj, keep, I, isWater, decor } = B;
  for (let y = HOME.y0 - 3; y <= HOME.y1 + 3; y++) for (let x = HOME.x0 - 3; x <= HOME.x1 + 3; x++) {
    const i = I(x, y);
    const inside = x >= HOME.x0 && x <= HOME.x1 && y >= HOME.y0 && y <= HOME.y1;
    const wall = !inside && x >= HOME.x0 - 1 && x <= HOME.x1 + 1 && y >= HOME.y0 - 1 && y <= HOME.y1 + 1;
    if (isWater(ground[i])) ground[i] = GR.GRASS;
    keep[i] = 1;
    if (inside) { ground[i] = GR.CAVE; obj[i] = OB.NONE; }
    else if (wall) { ground[i] = GR.CAVE; obj[i] = OB.WALL; }
    else { obj[i] = OB.MOUNTAIN; }
  }
  for (let y = HOME.door.y; y <= HOME.door.y + 1; y++) for (let x = HOME.x1 + 1; x <= HOME.x1 + 3; x++) { const i = I(x, y); obj[i] = OB.NONE; ground[i] = GR.CAVE; }
}
function bHomeAltar(B) {
  B.decor.push({ sprite: 'altar', x: (HOME.altar.x + 0.5) * TILE, y: (HOME.altar.y + 1) * TILE });
  B.obj[B.I(HOME.altar.x, HOME.altar.y)] = OB.HIDDEN;
}
function bShrinesSprings(B) {
  const { ground, obj, I, pad } = B;
  for (const s of SHRINES) { pad(s.x, s.y, 1.6, GR.DIRT); obj[I(s.x, s.y - 1)] = OB.HIDDEN; }
  for (const s of SPRINGS) {
    pad(s.x + 0.5, s.y + 0.5, 3, ground[I(s.x, s.y)] === GR.SNOW ? GR.SNOW : GR.GRASS);
    for (let y = s.y; y <= s.y + 1; y++) for (let x = s.x; x <= s.x + 1; x++) ground[I(x, y)] = GR.SPRING;
    [[-1, -1], [2, -1], [-1, 2], [2, 2], [-1, 0]].forEach(([ox, oy]) => { obj[I(s.x + ox, s.y + oy)] = OB.ROCK; });
  }
}
// Beaches, shallows and water depth
function bCoast(B) {
  const { W, H, N, ground, obj, road, shore, I, inb, isWater } = B;
  const g0 = ground.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = I(x, y);
    if (g0[i] !== GR.GRASS) continue;
    let near = 0;
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      if (inb(x + ox, y + oy) && isWater(g0[I(x + ox, y + oy)])) near = Math.max(near, (Math.abs(ox) <= 1 && Math.abs(oy) <= 1) ? 2 : 1);
    }
    if (near === 2 || (near === 1 && hash2(x, y, 7) < 0.45)) {
      ground[i] = GR.SAND;
      if (obj[i] !== OB.NONE && obj[i] !== OB.HIDDEN && obj[i] !== OB.MOUNTAIN && obj[i] !== OB.WALL && hash2(x, y, 8) < 0.75) obj[i] = OB.NONE;
    }
  }
  // distance from land for every water tile (used for depth and colour)
  const q = [];
  for (let i = 0; i < N; i++) { if (isWater(ground[i]) && road[i] !== 2) shore[i] = 255; else { shore[i] = 0; q.push(i); } }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0, d = shore[i];
    if (d >= 12) continue;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ox, ny = y + oy;
      if (!inb(nx, ny)) continue;
      const j = I(nx, ny);
      if (shore[j] > d + 1) { shore[j] = d + 1; q.push(j); }
    }
  }
  for (let i = 0; i < N; i++) {
    if (!isWater(ground[i])) continue;
    if (shore[i] > 12) shore[i] = 12;
    ground[i] = shore[i] <= 3 ? GR.SHALLOW : GR.DEEP;
  }
}
// Relics, treasures that grow in special places, and the finished world object
function bFinish(B, landmarks) {
  const { W, H, N, ground, obj, variant, ohp, road, explored, region, shore, keep, decor, I, inb, isWater } = B;
  const relics = [];
  for (const [tx, ty] of RELIC_SPOTS) {
    let spot = null;
    for (let r = 0; r <= 8 && !spot; r++) for (let y = ty - r; y <= ty + r && !spot; y++) for (let x = tx - r; x <= tx + r; x++) {
      if (!inb(x, y)) continue;
      const i = I(x, y);
      if (!isWater(ground[i]) && ground[i] !== GR.LAVA && ground[i] !== GR.CAVE && obj[i] === OB.NONE && !road[i]) { spot = [x, y]; break; }
    }
    if (!spot) { spot = [tx, ty]; }
    relics.push({ x: spot[0], y: spot[1] });
    keep[I(spot[0], spot[1])] = 1;
  }
  // giant clams in the shallows, gold in the hills, glowing mushrooms in the woods
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = I(x, y);
    if (keep[i] || road[i]) continue;
    const inZone = x >= HOME_ZONE.x0 && x <= HOME_ZONE.x1 && y >= HOME_ZONE.y0 && y <= HOME_ZONE.y1;
    if (ground[i] === GR.SHALLOW && obj[i] === OB.NONE && shore[i] >= 1 && shore[i] <= 2 && hash2(x, y, 61) < (inZone ? 0.06 : 0.022)) obj[i] = OB.CLAM;
    else if ((obj[i] === OB.ROCK || (obj[i] === OB.NONE && (ground[i] === GR.GRASS || ground[i] === GR.SNOW || ground[i] === GR.DIRT))) && !inZone && fbm(x / 15, y / 15, 5, 3) > 0.6 && hash2(x, y, 71) < 0.045) obj[i] = OB.GOLDROCK;
    else if ((obj[i] === OB.TREE || obj[i] === OB.PINE || obj[i] === OB.BAMBOO) && !inZone && hash2(x, y, 73) < 0.03) obj[i] = OB.SHROOM;
  }
  // the sea gate: a buoy that marks the way to the other land
  let gate = LAND.gateAt.slice();
  for (let r = 0; r < 30; r++) {
    let found = false;
    for (let y = gate[1] - r; y <= gate[1] + r && !found; y++) for (let x = gate[0] - r; x <= gate[0] + r; x++) {
      if (inb(x, y) && isWater(ground[I(x, y)]) && shore[I(x, y)] >= 3 && road[I(x, y)] !== 2) { gate = [x, y]; found = true; break; }
    }
    if (found) break;
  }
  obj[I(gate[0], gate[1])] = OB.NONE;
  decor.push({ sprite: 'buoy', x: (gate[0] + 0.5) * TILE, y: (gate[1] + 0.5) * TILE, bob: true });
  for (let i = 0; i < N; i++) {
    variant[i] = (hash2(i % W, (i / W) | 0, 99) * 256) | 0;
    ohp[i] = OBJ_INFO[obj[i]].hp || 0;
  }
  const world = { w: W, h: H, ground, obj, baseObj: null, variant, ohp, road, explored, region, shore, decor, relics, landmarks,
    gate: { x: gate[0], y: gate[1] }, regrow: [], shakes: new Map() };
  ensureReachable(world, keep);
  world.baseObj = obj.slice();
  for (let i = 0; i < N; i++) ohp[i] = OBJ_INFO[obj[i]].hp || 0;
  decor.sort((a, b) => a.y - b.y);
  return world;
}
function generateWorld(n) {
  const L = useLand(n);
  return L.gen(L.seed);
}

// ---------- LAND 1: JAPAN ----------
function genJapan(seed) {
  const B = makeBuilder(seed);
  const { W, H, rng, ground, obj, road, region, shore, keep, I, inb, isWater, disc, decor, footprint, pad, highway, toRoad } = B;

  // ---- 1. Land shape ----
  const ISLES = [
    [46, 168, 26, 24], [40, 150, 15, 14],                                   // Kyushu
    [104, 174, 22, 10],                                                     // Shikoku
    [84, 138, 22, 12], [112, 128, 26, 14], [145, 116, 28, 18], [178, 100, 28, 20], [204, 78, 20, 24], [214, 56, 14, 16],  // Honshu
    [236, 22, 30, 14], [258, 28, 14, 10],                                   // Hokkaido
    [150, 80, 7, 5], [40, 70, 15, 11], [206, 142, 5, 4], [214, 154, 5, 4], [224, 168, 7, 5],  // small islands
  ];
  bLand(B, ISLES, (x, y, land) => {
    // sea straits that the big bridges cross
    if (x >= 194 && x <= 242 && Math.abs(y - (36 + Math.sin(x / 5) * 1.2)) < 2.2) land = false;
    if (x >= 57 && x <= 60 && y >= 126 && y <= 162) land = false;
    if (x >= 20 && x <= 44 && y >= 158 && y <= 178) land = true;   // solid ground for home
    return land;
  });
  disc(SITES.lake.x, SITES.lake.y, 5.2, (x, y, d, i) => { if (Math.hypot((x - SITES.lake.x) / 1.5, y - SITES.lake.y) < 3.4) ground[i] = GR.SHALLOW; });

  // ---- 2. Regions ----
  bRegions(B);

  // ---- 3. Biomes: snow, mountains, forests, boulders, crystals ----
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = I(x, y);
    if (ground[i] !== GR.GRASS) continue;
    const reg = region[i];
    const snowy = x > 150 && y < 46 + (fbm(x / 20, y / 20, 3, 2) - 0.5) * 16;
    if (snowy) ground[i] = GR.SNOW;
    const mnt = fbm(x / 15, y / 15, 5, 3), moist = fbm(x / 13, y / 13, 9, 2);
    const r = rng(), r2 = rng();
    if (reg === 9) {          // Monster Island: thick jungle full of crystals
      if (r < 0.42) obj[i] = OB.TREE; else if (r < 0.54) obj[i] = OB.CRYSTAL; else if (r < 0.6) obj[i] = OB.ROCK;
      continue;
    }
    if (mnt > 0.665) obj[i] = OB.MOUNTAIN;
    else if (moist > 0.56 && r < 0.8) {
      let t = OB.TREE;
      if (snowy) t = OB.PINE;
      else if (reg === 2) t = r2 < 0.75 ? OB.BAMBOO : OB.TREE;
      else if (reg === 4) t = r2 < 0.35 ? OB.SAKURA : (r2 < 0.55 ? OB.BAMBOO : OB.TREE);
      else if (reg === 7) t = r2 < 0.5 ? OB.PINE : OB.TREE;
      else if (r2 < 0.06) t = OB.SAKURA;
      obj[i] = t;
    }
    else if (r < 0.022) obj[i] = OB.ROCK;
    else if (mnt > 0.61 && r < 0.1) obj[i] = OB.CRYSTAL;
    else if (r > 0.986) obj[i] = snowy ? OB.PINE : OB.TREE;
  }

  // ---- 4. Giant landmarks ----
  // Mount Aso, the volcano
  const A = SITES.aso;
  bVolcano(B, A, 12);
  // Mount Fuji
  const F = SITES.fuji;
  disc(F.x, F.y, 10, (x, y, d, i) => {
    if (isWater(ground[i])) return;
    if (obj[i] === OB.MOUNTAIN || obj[i] === OB.TREE) obj[i] = rng() < 0.4 ? OB.SAKURA : OB.NONE;
  });
  footprint(F.x, F.y, 6.2, 3.2);
  decor.push({ sprite: 'fuji', x: (F.x + 0.5) * TILE, y: (F.y + 3.7) * TILE });
  // Frozen Peak and the boss arena below it
  const PK = SITES.peak;
  footprint(PK.x, PK.y, 5, 2.4);
  decor.push({ sprite: 'peak', x: (PK.x + 0.5) * TILE, y: (PK.y + 2.9) * TILE });
  disc(SITES.arena.x, SITES.arena.y, 6.5, (x, y, d, i) => { if (!isWater(ground[i]) && obj[i] !== OB.HIDDEN) { obj[i] = OB.NONE; ground[i] = GR.SNOW; keep[i] = 1; } });

  // ---- 5. Cities ----
  for (const c of CITIES) bCity(B, c, TOWN_KIT);

  // ---- 6. Special sites ----
  bHome(B);
  for (let y = 158; y <= 178; y++) for (let x = HOME.x1 + 4; x <= 46; x++) {     // a friendly meadow outside the door
    const i = I(x, y);
    if (isWater(ground[i]) || ground[i] === GR.PAVE) continue;
    if (obj[i] === OB.MOUNTAIN || obj[i] === OB.CRYSTAL) obj[i] = OB.NONE;
    if (x <= 41 && obj[i] !== OB.NONE) obj[i] = OB.NONE;
  }
  [[39, 162], [40, 163], [41, 161], [38, 171], [39, 172], [41, 173], [42, 170], [43, 164], [40, 175], [44, 168], [42, 160], [44, 174]].forEach(([x, y]) => { obj[I(x, y)] = OB.TREE; });
  [[41, 166], [43, 171], [39, 176], [44, 162], [42, 177], [45, 166]].forEach(([x, y]) => { obj[I(x, y)] = OB.ROCK; });
  bHomeAltar(B);
  bShrinesSprings(B);
  // Power plant: crystals grow around the cooling towers
  const PP = SITES.plant;
  disc(PP.x, PP.y, 10, (x, y, d, i) => { if (!isWater(ground[i]) && d > 4 && obj[i] !== OB.HIDDEN && rng() < 0.3) { obj[i] = OB.CRYSTAL; } });
  pad(PP.x, PP.y, 4, GR.PAVE);
  obj[I(PP.x, PP.y)] = OB.HIDDEN; obj[I(PP.x + 1, PP.y)] = OB.HIDDEN;
  decor.push({ sprite: 'cooling', x: (PP.x + 1) * TILE, y: (PP.y + 1) * TILE });
  obj[I(PP.x - 2, PP.y + 1)] = OB.FACTORY; obj[I(PP.x + 3, PP.y - 1)] = OB.FACTORY;
  // Research lab (where Pip is held)
  const LB = SITES.lab;
  pad(LB.x, LB.y, 4, GR.PAVE);
  obj[I(LB.x, LB.y - 1)] = OB.HIDDEN; obj[I(LB.x + 1, LB.y - 1)] = OB.HIDDEN;
  decor.push({ sprite: 'lab', x: (LB.x + 1) * TILE, y: LB.y * TILE });
  obj[I(LB.x - 3, LB.y)] = OB.FACTORY; obj[I(LB.x + 3, LB.y + 1)] = OB.BUILDING;
  // Air base
  const AB = SITES.airbase;
  for (let y = AB.y - 3; y <= AB.y + 3; y++) for (let x = AB.x - 6; x <= AB.x + 6; x++) {
    const i = I(x, y); if (isWater(ground[i])) continue;
    ground[i] = GR.PAVE; obj[i] = OB.NONE; keep[i] = 1; if (y === AB.y + 1) road[i] = 1;
  }
  obj[I(AB.x - 4, AB.y - 2)] = OB.HIDDEN; obj[I(AB.x - 3, AB.y - 2)] = OB.HIDDEN; obj[I(AB.x + 3, AB.y - 2)] = OB.HIDDEN;
  decor.push({ sprite: 'hangar', x: (AB.x - 3) * TILE, y: (AB.y - 1) * TILE });
  decor.push({ sprite: 'radar', x: (AB.x + 3.5) * TILE, y: (AB.y - 1) * TILE });
  // Naval base
  const NB = SITES.naval;
  pad(NB.x, NB.y, 4, GR.PAVE);
  obj[I(NB.x - 2, NB.y - 1)] = OB.FACTORY; obj[I(NB.x + 2, NB.y - 1)] = OB.FACTORY; obj[I(NB.x, NB.y - 2)] = OB.HIDDEN;
  decor.push({ sprite: 'lighthouse', x: (NB.x + 0.5) * TILE, y: (NB.y - 1) * TILE });

  // ---- 7. Highways, bridges and trails ----
  highway([[HOME.x1 + 3, HOME.door.y], [44, 160], [52, 150], [86, 138], [114, 132], [128, 120], [148, 120], [164, 114], [190, 98], [208, 66], [214, 44], [220, 30], [232, 24]], 1);
  highway([[52, 150], [54, 162], [52, 172]], 1);                 // to Mount Aso
  highway([[114, 132], [108, 150], [104, 175]], 1);              // to Shikoku
  highway([[190, 98], [186, 116]], 1);                           // to the naval base
  highway([[208, 66], [218, 77]], 1);                            // to the air base
  highway([[148, 120], [140, 105]], 1);                          // to the power plant
  highway([[114, 132], [100, 127]], 1);                          // to the research lab
  highway([[232, 24], [250, 25]], 1);                            // to the frozen arena
  for (const s of SHRINES) toRoad(s.x, s.y + 1, 3);
  for (const s of SPRINGS) toRoad(s.x - 1, s.y + 1, 3);

  // ---- 8. Villages ----
  let made = 0;
  for (let tries = 0; tries < 400 && made < 16; tries++) {
    const cx = 8 + ((rng() * (W - 16)) | 0), cy = 8 + ((rng() * (H - 16)) | 0), ci = I(cx, cy);
    if (ground[ci] !== GR.GRASS && ground[ci] !== GR.SNOW) continue;
    if (region[ci] === 0 || region[ci] === 9 || keep[ci]) continue;
    if (CITIES.some(c => Math.hypot(cx - c.x, cy - c.y) < c.r + 9)) continue;
    if (cx >= HOME_ZONE.x0 - 4 && cx <= HOME_ZONE.x1 + 4 && cy >= HOME_ZONE.y0 - 4 && cy <= HOME_ZONE.y1 + 4) continue;
    made++;
    disc(cx, cy, 3.2, (x, y, d, i) => {
      if (keep[i] || road[i] || isWater(ground[i]) || obj[i] === OB.HIDDEN || obj[i] === OB.MOUNTAIN) return;
      const r = rng();
      if (r < 0.3) obj[i] = OB.HOUSE; else if (r < 0.72) { obj[i] = OB.NONE; if (ground[i] === GR.GRASS) ground[i] = GR.FARM; } else obj[i] = OB.NONE;
    });
    toRoad(cx, cy, 3);
  }

  // ---- 9. Beaches, shallows and water depth ----
  bCoast(B);
  disc(SITES.lake.x, SITES.lake.y, 6, (x, y, d, i) => { if (isWater(ground[i])) ground[i] = GR.SHALLOW; });
  disc(SITES.trench.x, SITES.trench.y, 12, (x, y, d, i) => { ground[i] = GR.DEEP; obj[i] = OB.NONE; shore[i] = 12; });

  // ---- 10. Relics, variants, hit points ----
  const landmarks = [{ name: 'Home Cave', x: 29, y: 167, r: 7, icon: 'home' }];
  for (const c of CITIES) landmarks.push({ name: c.name, x: c.x, y: c.y, r: c.r + 1, icon: 'city' });
  for (const k of ['aso', 'fuji', 'peak', 'lake', 'lab', 'plant', 'airbase', 'naval', 'trench', 'monster']) {
    const s = SITES[k];
    landmarks.push({ name: s.name, x: s.x, y: s.y, r: k === 'monster' ? 12 : (k === 'trench' ? 7 : 8), icon: k });
  }
  return bFinish(B, landmarks);
}
// A volcano: a ring of ash, rivers of lava, fire crystals, and the mountain itself
function bVolcano(B, A, R) {
  const { rng, ground, obj, I, inb, isWater, disc, footprint, decor } = B;
  disc(A.x, A.y, R, (x, y, d, i) => {
    if (isWater(ground[i])) return;
    if (d > R - 1 - vnoise(x / 3, y / 3, 4) * 2.5) return;
    ground[i] = GR.ASH; obj[i] = OB.NONE;
    if (d > 5) { const r = rng(); if (r < 0.15) obj[i] = OB.FIRECRYSTAL; else if (r < 0.21) obj[i] = OB.ROCK; }
  });
  for (let k = 0; k < 3; k++) {
    const a0 = 0.9 + k * 2.0;
    for (let d = 4; d <= R - 2; d += 0.5) {
      const a = a0 + Math.sin(d * 0.9 + k) * 0.18;
      const x = Math.round(A.x + Math.cos(a) * d), y = Math.round(A.y + Math.sin(a) * d * 0.8);
      if (inb(x, y) && ground[I(x, y)] === GR.ASH) { ground[I(x, y)] = GR.LAVA; obj[I(x, y)] = OB.NONE; }
    }
  }
  footprint(A.x, A.y, 4.6, 2.6);
  decor.push({ sprite: 'volcano', x: (A.x + 0.5) * TILE, y: (A.y + 3.1) * TILE });
}

// ---------- LAND 2: THE TITAN ISLES ----------
function genIsles(seed) {
  const B = makeBuilder(seed);
  const { W, H, rng, ground, obj, road, region, keep, I, inb, isWater, disc, decor, footprint, pad, highway, toRoad } = B;
  const OVALS = [
    [52, 172, 28, 20],                       // Turtle Bay
    [92, 126, 34, 30],                       // jungle
    [150, 74, 34, 22],                       // swamp
    [182, 160, 38, 24],                      // desert
    [232, 112, 28, 26],                      // canyon
    [216, 46, 26, 20],                       // Mount Titan
    [272, 44, 15, 14],                       // the Iron Citadel
    [28, 70, 10, 8], [126, 204, 8, 5], [278, 186, 11, 8], [22, 126, 6, 5],   // small islands
  ];
  bLand(B, OVALS, (x, y, land) => (x >= 26 && x <= 52 && y >= 162 && y <= 180) ? true : land);
  bRegions(B);

  // ---- biomes ----
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = I(x, y);
    if (ground[i] !== GR.GRASS) continue;
    const reg = region[i];
    const mnt = fbm(x / 15, y / 15, 105, 3), moist = fbm(x / 11, y / 11, 109, 2), pool = fbm(x / 7, y / 7, 113, 2);
    const r = rng(), r2 = rng();
    if (reg === 2) {                 // Whispering Jungle: thick, with sunny clearings
      if (mnt > 0.7) obj[i] = OB.MOUNTAIN;
      else if (moist > 0.42) { if (r < 0.36) obj[i] = OB.VINETREE; else if (r < 0.5) obj[i] = r2 < 0.5 ? OB.PALM : OB.TREE; else if (r < 0.53) obj[i] = OB.ROCK; else if (r < 0.55) obj[i] = OB.SHROOM; }
      else if (r < 0.07) obj[i] = r2 < 0.6 ? OB.PALM : OB.VINETREE;
    } else if (reg === 3) {          // Glowmire Swamp: mud, pools and giant mushrooms
      if (pool > 0.64) { ground[i] = GR.SHALLOW; continue; }
      if (pool > 0.44) ground[i] = GR.MUD;
      if (r < 0.15) obj[i] = OB.SHROOM; else if (r < 0.25) obj[i] = OB.TREE; else if (r < 0.28) obj[i] = OB.CRYSTAL; else if (r < 0.3) obj[i] = OB.VINETREE;
    } else if (reg === 4) {          // Bone Desert
      ground[i] = GR.SAND;
      if (mnt > 0.7) obj[i] = OB.MOUNTAIN;
      else if (r < 0.045) obj[i] = OB.CACTUS; else if (r < 0.1) obj[i] = OB.BONES; else if (r < 0.125) obj[i] = OB.ROCK; else if (r < 0.135) obj[i] = OB.GOLDROCK;
    } else if (reg === 5) {          // Sunstone Canyon: tall rock walls with glowing stones between them
      ground[i] = GR.DIRT;
      if (mnt > 0.6) obj[i] = OB.MOUNTAIN;
      else if (mnt > 0.5 && r < 0.2) obj[i] = OB.SUNSTONE;
      else if (r < 0.04) obj[i] = OB.SUNSTONE; else if (r < 0.08) obj[i] = OB.ROCK; else if (r < 0.095) obj[i] = OB.RUIN; else if (r < 0.11) obj[i] = OB.CACTUS;
    } else if (reg === 6) {          // around Mount Titan
      if (mnt > 0.68) obj[i] = OB.MOUNTAIN;
      else if (r < 0.06) obj[i] = OB.ROCK; else if (r < 0.1) obj[i] = OB.PINE; else if (r < 0.12) obj[i] = OB.FIRECRYSTAL;
    } else if (reg === 7) {          // the Citadel island is bare rock
      ground[i] = GR.DIRT;
      if (r < 0.06) obj[i] = OB.ROCK;
    } else if (reg === 8 || reg === 9) {
      if (r < 0.22) obj[i] = OB.PALM; else if (r < 0.32) obj[i] = OB.CRYSTAL; else if (r < 0.37) obj[i] = OB.RUIN; else if (r < 0.42) obj[i] = OB.GOLDROCK;
    } else {                         // Turtle Bay and everything else: gentle and sunny
      if (mnt > 0.72 && reg !== 1) obj[i] = OB.MOUNTAIN;
      else if (r < 0.09) obj[i] = OB.PALM; else if (r < 0.13) obj[i] = OB.TREE; else if (r < 0.15) obj[i] = OB.ROCK;
    }
  }

  // ---- landmarks ----
  bVolcano(B, SITES.titan, 13);
  const padKeep = (s, r, g) => disc(s.x, s.y, r, (x, y, d, i) => { if (!isWater(ground[i]) && obj[i] !== OB.HIDDEN) { obj[i] = OB.NONE; if (ground[i] !== GR.LAVA) ground[i] = g; keep[i] = 1; } });
  padKeep(SITES.crater, 7, GR.ASH);
  padKeep(SITES.scrap, 7, GR.DIRT);
  disc(SITES.mire.x, SITES.mire.y, 7.5, (x, y, d, i) => { if (obj[i] === OB.HIDDEN) return; obj[i] = OB.NONE; keep[i] = 1; ground[i] = d < 3.2 ? GR.SHALLOW : GR.MUD; });
  // the Citadel Core
  const CO = SITES.core;
  for (let x = CO.x - 1; x <= CO.x + 1; x++) { const i = I(x, CO.y); if (isWater(ground[i])) ground[i] = GR.DIRT; obj[i] = OB.HIDDEN; keep[i] = 1; }
  decor.push({ sprite: 'core', x: (CO.x + 0.5) * TILE, y: (CO.y + 1) * TILE });
  // the bones of a titan from long ago
  const BN = SITES.bones;
  footprint(BN.x, BN.y, 2.6, 0.9);
  decor.push({ sprite: 'skeleton', x: (BN.x + 0.5) * TILE, y: (BN.y + 1.2) * TILE });
  // the old temple: a ring of pillars
  const TP = SITES.temple;
  padKeep(TP, 4.6, GR.DIRT);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39; obj[I(Math.round(TP.x + Math.cos(a) * 3.6), Math.round(TP.y + Math.sin(a) * 3.2))] = OB.RUIN; }

  // ---- Legion bases ----
  for (const c of CITIES) bCity(B, c, LEGION_KIT);
  for (let x = CO.x - 2; x <= CO.x + 2; x++) for (let y = CO.y + 1; y <= CO.y + 2; y++) { const i = I(x, y); if (!isWater(ground[i])) { obj[i] = OB.NONE; ground[i] = GR.PAVE; keep[i] = 1; } }
  for (const [ox, oy] of [[-5, 4], [5, 4], [0, 6]]) pad(SITES.cages.x + ox, SITES.cages.y + oy, 1.5, GR.PAVE);

  // ---- home, shrines, springs ----
  bHome(B);
  for (let y = HOME_ZONE.y0 + 1; y <= HOME_ZONE.y1 - 1; y++) for (let x = HOME.x1 + 4; x <= HOME_ZONE.x1 + 2; x++) {
    const i = I(x, y);
    if (isWater(ground[i])) continue;
    if (obj[i] === OB.MOUNTAIN) obj[i] = OB.NONE;
    if (x <= HOME.x1 + 8 && obj[i] !== OB.NONE) obj[i] = OB.NONE;
  }
  bHomeAltar(B);
  bShrinesSprings(B);

  // ---- roads and bridges ----
  highway([[HOME.x1 + 3, HOME.door.y], [50, 166], [70, 150], [100, 118], [128, 98], [160, 82], [190, 64], [216, 58], [246, 52], [272, 47]], 1);
  highway([[70, 150], [120, 152], [150, 160], [180, 164], [196, 150], [212, 136], [232, 108], [224, 82], [216, 58]], 1);
  for (const s of SHRINES) toRoad(s.x, s.y + 1, 3);
  for (const s of SPRINGS) toRoad(s.x - 1, s.y + 1, 3);
  toRoad(TP.x, TP.y + 4, 3); toRoad(SITES.mire.x + 8, SITES.mire.y + 2, 3);

  bCoast(B);
  // a few jungle trees and bones right by home so the first mission is easy to find
  [[46, 164], [47, 166], [48, 163], [46, 176], [48, 178], [49, 174]].forEach(([x, y]) => { const i = I(x, y); if (!isWater(ground[i]) && !road[i] && !keep[i]) obj[i] = OB.VINETREE; });

  const landmarks = [{ name: 'Coral Cave', x: HOME.x0 + 5, y: HOME.y0 + 3, r: 7, icon: 'home' }];
  for (const c of CITIES) landmarks.push({ name: c.name, x: c.x, y: c.y, r: c.r + 1, icon: 'city' });
  for (const k of ['titan', 'crater', 'mire', 'scrap', 'temple', 'bones', 'atoll', 'skull']) landmarks.push({ name: SITES[k].name, x: SITES[k].x, y: SITES[k].y, r: 7, icon: k });
  return bFinish(B, landmarks);
}

// Everything important on the main islands must be reachable without Deep Dive.
// If mountains wall something in, open a pass.
function ensureReachable(world, keep) {
  const W = world.w, H = world.h;
  const walk = i => {
    const o = world.obj[i];
    if (o === OB.MOUNTAIN || o === OB.HIDDEN || o === OB.WALL) return false;
    if (world.road[i] === 2) return true;
    return world.ground[i] !== GR.DEEP;
  };
  const flood = () => {
    const seen = new Uint8Array(W * H);
    const st = [(HOME.door.y) * W + HOME.x1 + 3];
    seen[st[0]] = 1;
    while (st.length) {
      const i = st.pop(), x = i % W, y = (i / W) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (!seen[j] && walk(j)) { seen[j] = 1; st.push(j); }
      }
    }
    return seen;
  };
  const deepOnly = new Set(LAND.deepOnly);
  const targets = [];
  for (const s of SHRINES) targets.push([s.x, s.y + 1]);
  for (const s of SPRINGS) targets.push([s.x - 1, s.y + 1]);
  for (const c of CITIES) targets.push([c.x, c.y + 2]);
  RELIC_SPOTS.forEach((p, k) => { if (!deepOnly.has(p[0] + ',' + p[1])) targets.push([world.relics[k].x, world.relics[k].y]); });
  if (LAND.id === 'japan') targets.push([SITES.arena.x, SITES.arena.y], [SITES.lab.x, SITES.lab.y + 2], [SITES.plant.x, SITES.plant.y + 2], [SITES.aso.x + 6, SITES.aso.y - 6]);
  else targets.push([SITES.crater.x, SITES.crater.y], [SITES.scrap.x, SITES.scrap.y], [SITES.mire.x + 5, SITES.mire.y], [SITES.core.x, SITES.core.y + 2], [SITES.temple.x, SITES.temple.y], [SITES.cages.x, SITES.cages.y + 6]);
  let seen = flood();
  world.unreachable = [];
  for (const [tx, ty] of targets) {
    if (seen[ty * W + tx]) continue;
    // open a pass toward the nearest reachable tile
    let best = null, bd = 60;
    for (let y = ty - 40; y <= ty + 40; y++) for (let x = tx - 40; x <= tx + 40; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H || !seen[y * W + x]) continue;
      const d = Math.hypot(x - tx, y - ty);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (!best) { world.unreachable.push([tx, ty]); continue; }
    let x = tx, y = ty;
    for (let guard = 0; guard < 200 && (x !== best[0] || y !== best[1]); guard++) {
      const i = y * W + x;
      if (world.obj[i] === OB.MOUNTAIN) world.obj[i] = OB.NONE;
      if (world.ground[i] === GR.DEEP && world.road[i] !== 2) world.ground[i] = GR.SHALLOW;
      if (Math.abs(best[0] - x) > Math.abs(best[1] - y)) x += Math.sign(best[0] - x); else y += Math.sign(best[1] - y);
    }
    seen = flood();
    if (!seen[ty * W + tx]) world.unreachable.push([tx, ty]);
  }
}

// ---------- helpers used by the rest of the game ----------
function tIndex(tx, ty) { return ty * G.world.w + tx; }
function inMap(tx, ty) { return tx >= 0 && ty >= 0 && tx < G.world.w && ty < G.world.h; }
function groundAt(tx, ty) { return inMap(tx, ty) ? G.world.ground[ty * G.world.w + tx] : GR.DEEP; }
function objAt(tx, ty) { return inMap(tx, ty) ? G.world.obj[ty * G.world.w + tx] : OB.NONE; }
function groundAtPx(x, y) { return groundAt(Math.floor(x / TILE), Math.floor(y / TILE)); }
function isSmashable(o) { return !!OBJ_INFO[o].hp; }

// rules: { ground, water, deep, flying, nobase, nolava }
function tilePass(tx, ty, rules) {
  if (!inMap(tx, ty)) return false;
  const w = G.world, i = ty * w.w + tx;
  if (rules.flying) return true;
  if (OBJ_INFO[w.obj[i]].solid) return false;
  if (w.road[i] === 2) return true;
  const g = w.ground[i], info = GROUND_INFO[g];
  if (info.pass === 'deep') return !!rules.deep;
  if (info.pass === 'water') return !!rules.water;
  if (g === GR.LAVA && rules.nolava) return false;
  if (g === GR.CAVE && rules.nobase) return false;
  return !!rules.ground;
}

function boxFree(cx, cy, w, h, rules, out) {
  const x0 = cx - w / 2, x1 = cx + w / 2 - 0.01, y0 = cy - h / 2, y1 = cy + h / 2 - 0.01;
  const tx0 = Math.floor(x0 / TILE), tx1 = Math.floor(x1 / TILE), ty0 = Math.floor(y0 / TILE), ty1 = Math.floor(y1 / TILE);
  if (rules.nobase && !rules.flying && tx1 >= HOME_ZONE.x0 && tx0 <= HOME_ZONE.x1 && ty1 >= HOME_ZONE.y0 && ty0 <= HOME_ZONE.y1) {
    if (out) { out.tx = tx0; out.ty = ty0; out.o = -1; }
    return false;
  }
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (!tilePass(tx, ty, rules)) { if (out) { out.tx = tx; out.ty = ty; out.o = objAt(tx, ty); } return false; }
  }
  return true;
}

// Move something, sliding along walls. Returns what (if anything) blocked it.
function moveBox(e, mx, my, rules) {
  const res = { blocked: false, tx: -1, ty: -1, o: -1 };
  const out = {};
  // split big moves so fast things cannot tunnel through walls
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 12));
  const sx = mx / steps, sy = my / steps;
  for (let s = 0; s < steps; s++) {
    if (sx !== 0) {
      if (boxFree(e.x + sx, e.y, e.w, e.h, rules, out)) e.x += sx;
      else { res.blocked = true; res.tx = out.tx; res.ty = out.ty; res.o = out.o; }
    }
    if (sy !== 0) {
      if (boxFree(e.x, e.y + sy, e.w, e.h, rules, out)) e.y += sy;
      else { res.blocked = true; res.tx = out.tx; res.ty = out.ty; res.o = out.o; }
    }
  }
  return res;
}

function inHome(x, y) { return groundAtPx(x, y) === GR.CAVE; }

function regionAt(x, y) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  return inMap(tx, ty) ? G.world.region[ty * G.world.w + tx] : 0;
}
function tierAt(x, y) { return REGIONS[regionAt(x, y)].tier; }

// Find a free land tile near a point (for spawning things)
function findSpot(cx, cy, r, rules, rng) {
  const rnd = rng || Math.random;
  for (let tries = 0; tries < 60; tries++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
    const tx = Math.round(cx + Math.cos(a) * d), ty = Math.round(cy + Math.sin(a) * d);
    if (tilePass(tx, ty, rules)) return { tx, ty, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
  }
  return null;
}

// Trees, rocks and crystals grow back and cities get rebuilt after a while,
// but only when you are not looking. This means you can never run out.
function updateRegrow(dt) {
  const w = G.world, p = G.player;
  for (let k = w.regrow.length - 1; k >= 0; k--) {
    const r = w.regrow[k];
    r.t -= dt;
    if (r.t > 0) continue;
    const tx = r.i % w.w, ty = (r.i / w.w) | 0;
    const far = Math.hypot(tx * TILE - p.x, ty * TILE - p.y) > 26 * TILE;
    if (!far) { r.t = 5; continue; }
    w.obj[r.i] = w.baseObj[r.i];
    w.ohp[r.i] = OBJ_INFO[w.obj[r.i]].hp || 0;
    w.regrow.splice(k, 1);
  }
}
