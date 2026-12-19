/* HARDPOINT hex battle sim (prototype 2).
 * Deterministic and DOM-free: the same input always gives the same battle.
 * Browser: window.HP.  Node: require('./sim.js').
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HP = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ================================================================ basics
  const DT = 0.25, MAX_TIME = 300, MAX_TICKS = MAX_TIME / DT;
  const COLS = 60, ROWS = 40, NH = COLS * ROWS;
  const SQ3 = Math.sqrt(3), DEG = Math.PI / 180;
  const ENVN = k => (typeof process !== 'undefined' && process.env && process.env[k] ? +process.env[k] : 0);
  const SIGHT = 24, SCORE_WIN = ENVN('HP_SCORE') || 1000, CAP_T = 8, CAP_R = 2;
  const FALLOFF = ENVN('HP_FALLOFF') || 0.55;
  const KILL_MUL = ENVN('HP_KILL') || 1;
  const ARMOR_MUL = ENVN('HP_ARMOR') || 3.5;
  const LIMB_SHOCK = ENVN('HP_LIMB') || 0.6, TORSO_SHOCK = ENVN('HP_TORSO') || 0.25, // share of the next section's armour lost when a limb or a side torso is destroyed
  LEG_AIM = ENVN('HP_LEGAIM') || 0.75;
  const OVER_DMG = ENVN('HP_OVER') || 1.36, OVER_AT = ENVN('HP_OVERT') || 0.3; // Ashen Combine Overdrive: damage multiplier, and the share of shutdown heat it starts at
  const CD_MUL = ENVN('HP_CD') || 1.5, SINK_MUL = ENVN('HP_SINK') || 0.7, SPEED_MUL = ENVN('HP_SPEED') || 0.85;
  const LOCS = ['H', 'CT', 'LT', 'RT', 'LA', 'RA', 'LL', 'RL'];
  const LI = { H: 0, CT: 1, LT: 2, RT: 3, LA: 4, RA: 5, LL: 6, RL: 7 };
  const LOC_NAME = { H: 'head', CT: 'centre torso', LT: 'left torso', RT: 'right torso', LA: 'left arm', RA: 'right arm', LL: 'left leg', RL: 'right leg' };
  const LOC_FRAC = [0.06, 0.20, 0.13, 0.13, 0.10, 0.10, 0.14, 0.14];
  const TRANSFER = { LA: 'LT', RA: 'RT', LL: 'LT', RL: 'RT', LT: 'CT', RT: 'CT', H: 'CT', CT: 'CT' };
  const MOUNT_H = { LA: 0.6, RA: 0.6, LT: 0.8, RT: 0.8, CT: 0.7, H: 0.95 };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function angNorm(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function weighted(r, w) { let s = 0; for (const x of w) s += x; let x = r() * s; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; } return w.length - 1; }

  // ================================================================ hex grid (pointy-top, odd rows shifted right)
  const NB_EVEN = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
  const NB_ODD = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];
  const NBR = new Int16Array(NH * 6), HXX = new Float32Array(NH), HXY = new Float32Array(NH), CX = new Int16Array(NH), CZ = new Int16Array(NH);
  for (let i = 0; i < NH; i++) {
    const c = i % COLS, r = (i / COLS) | 0;
    for (let d = 0; d < 6; d++) {
      const o = (r & 1) ? NB_ODD[d] : NB_EVEN[d]; const nc = c + o[0], nr = r + o[1];
      NBR[i * 6 + d] = (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) ? -1 : nr * COLS + nc;
    }
    HXX[i] = SQ3 * (c + 0.5 * (r & 1)) + SQ3 / 2; HXY[i] = 1.5 * r + 1;
    CX[i] = c - ((r - (r & 1)) >> 1); CZ[i] = r;
  }
  const MAPW = SQ3 * (COLS + 0.5), MAPH = 1.5 * ROWS + 0.5;
  const idx = (c, r) => r * COLS + c;
  const mirror = i => idx(COLS - 1 - (i % COLS), ROWS - 1 - ((i / COLS) | 0));
  function hdist(a, b) { const dx = CX[a] - CX[b], dz = CZ[a] - CZ[b]; return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz)); }
  function cubeToIdx(x, z) { const c = x + ((z - (z & 1)) >> 1); return (c < 0 || c >= COLS || z < 0 || z >= ROWS) ? -1 : z * COLS + c; }
  // hexes on the straight line a -> b, excluding a, including b
  function hline(a, b) {
    const n = hdist(a, b), out = [];
    const ax = CX[a] + 1e-6, az = CZ[a] + 2e-6, ay = -ax - az - 3e-6;
    const bx = CX[b] + 1e-6, bz = CZ[b] + 2e-6, by = -bx - bz - 3e-6;
    for (let k = 1; k <= n; k++) {
      const t = k / n; let x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
      const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
      if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
      out.push(cubeToIdx(rx, rz));
    }
    return out;
  }
  const DIR_ANG = [0, -60 * DEG, -120 * DEG, Math.PI, 120 * DEG, 60 * DEG];
  function dirTo(a, b) { const ang = Math.atan2(HXY[b] - HXY[a], HXX[b] - HXX[a]); return ((Math.round(-ang / (60 * DEG)) % 6) + 6) % 6; }
  function ring(c, rad) { const out = []; for (let i = 0; i < NH; i++) if (hdist(c, i) <= rad) out.push(i); return out; } // small maps: fine
  function disc(c, rad) { // faster local disc
    const out = [], r0 = (c / COLS) | 0, c0 = c % COLS;
    for (let r = Math.max(0, r0 - rad); r <= Math.min(ROWS - 1, r0 + rad); r++) for (let cc = Math.max(0, c0 - rad - 1); cc <= Math.min(COLS - 1, c0 + rad + 1); cc++) { const i = r * COLS + cc; if (hdist(c, i) <= rad) out.push(i); }
    return out;
  }

  // ================================================================ terrain
  const T = { OPEN: 0, ROAD: 1, ROUGH: 2, ROCKS: 3, LWOOD: 4, HWOOD: 5, SHALLOW: 6, DEEP: 7, BLDG: 8, ASH: 9, MARSH: 10, RUBBLE: 11 };
  const TERR = [
    { name: 'Open ground', cost: 1.0 },
    { name: 'Road', cost: 0.7 },
    { name: 'Rough ground', cost: 1.4 },
    { name: 'Rocks', cost: 1.8, hard: 1, cover: true },
    { name: 'Light woods', cost: 1.5, soft: 2, dens: 1, burns: 20 },
    { name: 'Heavy woods', cost: 2.5, soft: 3, dens: 1.5, burns: 40 },
    { name: 'Shallow water', cost: 1.5, cover: true, water: 1 },
    { name: 'Deep water', cost: 3.0, cover: true, water: 2 },
    { name: 'Building', cost: Infinity },
    { name: 'Burnt ground', cost: 1.3 },
    { name: 'Marsh', cost: 2.2, marsh: true },
    { name: 'Rubble', cost: 1.9, cover: true },
  ];
  // a structure stands BLD_BASE + BLD_STOREY a storey of damage for each hex it covers
  const BLD_BASE = ENVN('HP_BLD') || 30, BLD_STOREY = 25, RAM_HURT = 3;
  // supply convoys: trucks set off at `at` seconds; each one that arrives pays `pay` points to whoever holds the depot; destroying one costs `fine` points and leaves a crate
  const CONVOY = { at: 45, n: 3, pay: ENVN('HP_CPAY') || 40, fine: 15, hp: 70, spd: 0.5, crate: 35 };
  const DIR_NET = ENVN('HP_DIRNET') || 1.12;
  const WIND_NAME = ['Calm', 'Light breeze', 'Steady wind', 'Strong wind'];
  const DIR_NAME = ['east', 'north-east', 'north-west', 'west', 'south-west', 'south-east'];

  function makeNoise(r, cell) {
    const gw = Math.ceil(MAPW / cell) + 3, gh = Math.ceil(MAPH / cell) + 3, g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return function (x, y) {
      const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = g[y0 * gw + x0], b = g[y0 * gw + x0 + 1], c = g[(y0 + 1) * gw + x0], d = g[(y0 + 1) * gw + x0 + 1];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  }
  function symField(r, cells, weights, sym) { // noise field with point symmetry, returned as ranks 0..1
    const ns = cells.map(c => makeNoise(r, c)), v = new Float32Array(NH);
    for (let i = 0; i < NH; i++) { let s = 0; ns.forEach((n, k) => { s += n(HXX[i], HXY[i]) * weights[k]; }); v[i] = s; }
    const out = new Float32Array(NH);
    for (let i = 0; i < NH; i++) out[i] = sym ? (v[i] + v[mirror(i)]) / 2 : v[i];
    const order = Array.from(out.keys()).sort((a, b) => out[a] - out[b]);
    const rank = new Float32Array(NH); order.forEach((h, k) => { rank[h] = k / (NH - 1); });
    return rank;
  }

  // Regions of Verge: each changes the mix of ground and the likely weather.
  // wood: ranks above which woods grow [light, heavy]; water: ranks below which low ground floods [shallow, deep];
  // wx: weather weights in the order clear, rain, fog, dust, snow, storm, heat, night
  const BIOMES = {
    temperate: { marsh: 0.07, blds: 6, name: 'Farmland and woods', wood: [0.72, 0.87], water: [0.30, 0.10], rough: 0.90, rockHi: 0.70, wx: [3, 2, 1.5, 1, 1, 1, 1, 1.5] },
    forest: { marsh: 0.09, blds: 3, name: 'Deep forest', wood: [0.50, 0.72], water: [0.25, 0.08], rough: 0.93, rockHi: 0.80, wx: [3, 3, 2.5, 0, 0.5, 1, 0.5, 1.5] },
    desert: { marsh: 0, blds: 3, name: 'Salt desert', wood: [0.975, 0.995], water: [0.05, 0.015], rough: 0.72, rockHi: 0.55, wx: [3, 0.2, 0.3, 3, 0, 0.6, 3, 1.5] },
    tundra: { marsh: 0.08, blds: 3, name: 'Tundra', wood: [0.86, 0.96], water: [0.22, 0.08], rough: 0.90, rockHi: 0.65, wx: [2, 0.3, 2, 0, 4, 1, 0, 2] },
    badlands: { marsh: 0, blds: 2, name: 'Volcanic badlands', wood: [0.96, 0.99], water: [0.05, 0.02], rough: 0.66, rockHi: 0.45, elevQ: [0.28, 0.50, 0.68, 0.83, 0.94], wx: [2, 0.5, 1, 2, 0, 1.5, 3, 1.5] },
    mountain: { marsh: 0.03, blds: 5, name: 'Mountains and mines', wood: [0.82, 0.94], water: [0.14, 0.05], rough: 0.80, rockHi: 0.50, elevQ: [0.24, 0.45, 0.64, 0.80, 0.92], wx: [2.5, 1.5, 2, 0.5, 2, 1.5, 0, 1.5] },
    delta: { marsh: 0.14, blds: 4, name: 'River delta', wood: [0.70, 0.90], water: [0.62, 0.22], rough: 0.93, rockHi: 0.85, elevQ: [0.50, 0.74, 0.88, 0.95, 0.985], wx: [3.5, 3, 2, 0, 0, 1.5, 0.5, 1.5] },
    city: { marsh: 0.04, blds: 34, name: 'Ruined city', wood: [0.90, 0.97], water: [0.15, 0.05], rough: 0.80, rockHi: 0.80, wx: [3, 2, 2, 1, 0.5, 1, 1, 2.5] },
  };
  function makeMap(seed, opts) {
    opts = opts || {};
    const r = mulberry32((seed ^ 0x51ed270b) >>> 0);
    const elev = new Uint8Array(NH), terr = new Uint8Array(NH), bh = new Uint8Array(NH);
    const sym = !opts.asym; // mirrored through the centre (fair), or natural ground that differs side to side
    const eR = symField(r, [16, 7], [0.7, 0.3], sym), mR = symField(r, [11, 5], [0.65, 0.35], sym), wR = symField(r, [13], [1], sym), gR = symField(r, [4], [1], sym);
    const biome = opts.biome && BIOMES[opts.biome] ? opts.biome : 'temperate', B = BIOMES[biome];
    const q = B.elevQ || [0.36, 0.60, 0.78, 0.90, 0.97];
    for (let i = 0; i < NH; i++) {
      let e = 0; while (e < 5 && eR[i] > q[e]) e++;
      elev[i] = e;
      let t = T.OPEN;
      if (mR[i] > B.wood[1]) t = T.HWOOD; else if (mR[i] > B.wood[0]) t = T.LWOOD;
      if (gR[i] > B.rough) t = T.ROUGH;
      if (e >= 3 && gR[i] > B.rockHi) t = T.ROCKS; else if (gR[i] < 0.025) t = T.ROCKS;
      if (e === 0 && wR[i] < B.water[0]) t = wR[i] < B.water[1] ? T.DEEP : T.SHALLOW;
      else if (B.marsh && t !== T.ROCKS && ((e === 0 && wR[i] < B.water[0] + B.marsh) || (e === 1 && wR[i] < B.marsh * 0.6))) t = T.MARSH; // wet ground on the fringe of the water
      terr[i] = t;
    }
    // points of interest: A and B near the west side, C in the centre, D and E mirror B and A
    const jit = n => Math.floor(r() * (2 * n + 1)) - n;
    const hA = idx(15 + jit(2), 8 + jit(2)), hB = idx(19 + jit(2), 30 + jit(2)), hC = idx(30, 20);
    const pois = [
      { id: 'A', kind: 'depot', name: 'Depot A', hex: hA, worth: 1 },
      { id: 'B', kind: 'refinery', name: 'Refinery B', hex: hB, worth: 2 },
      { id: 'C', kind: 'relay', name: 'Relay tower C', hex: hC, worth: 1 },
      { id: 'D', kind: 'refinery', name: 'Refinery D', hex: sym ? mirror(hB) : mirror(idx(19 + jit(3), 30 + jit(3))), worth: 2 },
      { id: 'E', kind: 'depot', name: 'Depot E', hex: sym ? mirror(hA) : mirror(idx(15 + jit(3), 8 + jit(3))), worth: 1 },
    ];
    const hD = pois[3].hex, hE = pois[4].hex;
    const setBoth = (i, f) => { f(i); if (sym) f(mirror(i)); };
    // buildings are structures of one to four hexes. Their shapes use their own random stream, so the rest of a seed's map stays put.
    const rb = mulberry32((seed ^ 0x2b7e1516) >>> 0), bid = new Int16Array(NH), blds = [];
    const poiNear = h => pois.some(q => hdist(q.hex, h) <= 1);
    const clearOf = (h, own) => { for (let d = 0; d < 6; d++) { const n = NBR[h * 6 + d]; if (n >= 0 && bid[n] && !own.includes(n)) return false; } return true; }; // a gap between structures, so they never wall anything in
    function putBld(hexes, ht, kind, look) {
      const id = blds.length; blds.push({ id, hexes: hexes.slice(), ht, kind, look });
      for (const h of hexes) { terr[h] = T.BLDG; bh[h] = ht; bid[h] = id + 1; }
    }
    function addBld(hexes, ht, kind) { const look = Math.floor(rb() * 4); putBld(hexes, ht, kind, look); if (sym) putBld(hexes.map(mirror), ht, kind, look); }
    function grow(a, size, ok) { // a footprint of up to `size` hexes round hex a
      const fp = [a];
      while (fp.length < size) {
        const c = [];
        for (const h of fp) for (let d = 0; d < 6; d++) { const n = NBR[h * 6 + d]; if (n >= 0 && !fp.includes(n) && !c.includes(n) && ok(n, fp)) c.push(n); }
        if (!c.length) break;
        fp.push(c[Math.floor(rb() * c.length)]);
      }
      return fp;
    }
    // clear the ground at each point and put buildings round it
    for (const p of (sym ? [pois[0], pois[1], pois[2]] : pois)) {
      for (const h of disc(p.hex, 1)) setBoth(h, i => { terr[i] = T.OPEN; elev[i] = elev[p.hex]; });
      const n = p.kind === 'refinery' ? 4 : p.kind === 'depot' ? 2 : 1;
      const d0 = Math.floor(r() * 6);
      for (let k = 0; k < n; k++) {
        let h = p.hex; const d = (d0 + k * (n === 4 ? 1 : 3) + (k > 1 ? 1 : 0)) % 6;
        for (let s = 0; s < 2; s++) { const nx = NBR[h * 6 + d]; if (nx >= 0) h = nx; }
        const ht = p.kind === 'relay' ? 5 : 1 + Math.floor(r() * 3);
        if (h === p.hex || hdist(h, p.hex) < 2 || bid[h] || !clearOf(h, [])) continue;
        const size = p.kind === 'relay' ? 1 : p.kind === 'refinery' ? [3, 2, 2, 1][k] : [3, 1][k];
        const fp = grow(h, size, (c, own) => hdist(c, p.hex) >= 2 && hdist(c, p.hex) <= 3 && !bid[c] && clearOf(c, own) && (!sym || hdist(c, mirror(c)) > 4) && !pois.some(q => q !== p && hdist(q.hex, c) <= 2));
        for (const c of fp) setBoth(c, i => { elev[i] = elev[sym && i !== c && mirror(i) === c ? mirror(p.hex) : p.hex]; });
        addBld(fp, ht, p.kind === 'relay' ? 'tower' : p.kind === 'refinery' ? (k < 2 ? 'tank' : 'block') : 'shed');
      }
    }
    // drop zones (west for side 0, mirrored for side 1)
    const zoneDef = [['North', 2, 11], ['Centre', 15, 24], ['South', 28, 37]];
    const zones = [[], []];
    for (const [name, r0, r1] of zoneDef) {
      const hexes = [];
      for (let rr = r0; rr <= r1; rr++) for (let c = 1; c <= 6; c++) hexes.push(idx(c, rr));
      for (const h of hexes) for (const i of [h, mirror(h)]) { if (terr[i] === T.DEEP || terr[i] === T.BLDG || terr[i] === T.HWOOD) { terr[i] = T.OPEN; bid[i] = 0; } }
      zones[0].push({ name, hexes }); zones[1].push({ name, hexes: hexes.map(mirror) });
    }
    zones[1].reverse(); // so index 0 is the northern zone for both sides
    // roads: walked with a simple pathfinder, gentle slopes forced along them
    function roadPath(a, b) {
      const cost = new Float32Array(NH).fill(Infinity), from = new Int32Array(NH).fill(-1), open = [a]; cost[a] = 0;
      while (open.length) {
        let bi = 0; for (let k = 1; k < open.length; k++) if (cost[open[k]] + hdist(open[k], b) < cost[open[bi]] + hdist(open[bi], b)) bi = k;
        const h = open.splice(bi, 1)[0]; if (h === b) break;
        for (let d = 0; d < 6; d++) {
          const n = NBR[h * 6 + d]; if (n < 0 || terr[n] === T.BLDG) continue;
          const c = cost[h] + 1 + Math.abs(elev[n] - elev[h]) * 2.5 + (terr[n] === T.DEEP ? 5 : terr[n] === T.SHALLOW ? 2 : terr[n] === T.HWOOD ? 1.5 : terr[n] === T.ROAD ? -0.4 : 0);
          if (c < cost[n]) { cost[n] = c; from[n] = h; if (!open.includes(n)) open.push(n); }
        }
      }
      const path = []; let h = b; while (h >= 0 && h !== a) { path.push(h); h = from[h]; } path.push(a); return path.reverse();
    }
    const zc = k => idx(5, Math.round((zoneDef[k][1] + zoneDef[k][2]) / 2));
    const routes = [[zc(0), hA], [zc(1), hB], [zc(2), hB], [zc(1), hA], [hA, hB], [hA, hC], [hB, hC]];
    if (!sym) routes.push([mirror(zc(0)), hE], [mirror(zc(1)), hD], [mirror(zc(2)), hD], [mirror(zc(1)), hE], [hE, hD], [hE, hC], [hD, hC]);
    for (const [a, b] of routes) {
      const p = roadPath(a, b);
      for (let k = 0; k < p.length; k++) {
        const h = p[k];
        if (k > 0) { const pe = elev[p[k - 1]]; if (elev[h] > pe + 1) elev[h] = pe + 1; else if (elev[h] < pe - 1) elev[h] = pe - 1; }
        if (terr[h] !== T.BLDG) terr[h] = T.ROAD;
        if (sym) { const m = mirror(h); elev[m] = elev[h]; if (terr[m] !== T.BLDG) terr[m] = T.ROAD; }
      }
    }
    // the rest of the buildings stand along the roads (in a city, up to three hexes back from them)
    {
      const inZone = new Uint8Array(NH); for (const z of zones[0].concat(zones[1])) for (const h of z.hexes) inZone[h] = 1;
      const city = biome === 'city', back = city ? 3 : 1;
      const nearRoad = new Uint8Array(NH);
      for (let h = 0; h < NH; h++) if (terr[h] === T.ROAD) for (const c of disc(h, back)) nearRoad[c] = 1;
      const site = (h, own) => { const t = terr[h]; return (t === T.OPEN || t === T.ROUGH || t === T.LWOOD) && !inZone[h] && !bid[h] && elev[h] <= 3 && !pois.some(q => hdist(q.hex, h) <= 2) && clearOf(h, own) && (!sym || hdist(h, mirror(h)) > 4); };
      const cand = []; for (let h = 0; h < NH; h++) if (nearRoad[h] && site(h, [])) cand.push(h);
      for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rb() * (i + 1)), x = cand[i]; cand[i] = cand[j]; cand[j] = x; }
      let want = (B.blds || 0) * (sym ? 1 : 2);
      const KIND = { temperate: ['shed', 'shed', 'tank', 'block'], forest: ['shed', 'shed', 'block'], desert: ['block', 'tank', 'shed'], tundra: ['shed', 'block', 'tank'], badlands: ['tank', 'block'], mountain: ['shed', 'tank', 'block'], delta: ['shed', 'tank'], city: ['block', 'block', 'block', 'shed'] }[biome];
      for (const a of cand) {
        if (want <= 0) break;
        if (!site(a, [])) continue;
        const size = 1 + weighted(rb, city ? [2, 3, 3, 2] : [4, 3, 2, 1]);
        const fp = grow(a, size, (c, own) => site(c, own) && Math.abs(elev[c] - elev[a]) <= 1);
        const kind = KIND[Math.floor(rb() * KIND.length)];
        const ht = kind === 'shed' ? 1 + weighted(rb, [3, 1]) : kind === 'tank' ? 1 + weighted(rb, [2, 2, 1]) : 1 + weighted(rb, city ? [2, 3, 3, 2] : [3, 3, 1]);
        for (const c of fp) setBoth(c, i => { elev[i] = elev[sym && i !== c && mirror(i) === c ? mirror(a) : a]; });
        if (city && rb() < 0.15) { for (const c of fp) setBoth(c, i => { terr[i] = T.RUBBLE; }); } // already fallen
        else addBld(fp, ht, kind);
        want--;
      }
      for (const b of blds) { b.hexes = b.hexes.filter(h => terr[h] === T.BLDG && bid[h] === b.id + 1); b.hp = Math.round(b.hexes.length * (BLD_BASE + BLD_STOREY * b.ht)); }
    }
    const decor = new Float32Array(NH); for (let i = 0; i < NH; i++) decor[i] = r();
    const wind = { dir: opts.windDir != null ? opts.windDir : Math.floor(r() * 6), str: opts.windStr != null ? opts.windStr : Math.floor(r() * 4) };
    // weather, neutral forces and resources (drawn after the wind, so the ground for a seed stays the same)
    const WK = Object.keys(WEATHER);
    const wRoll = WK[weighted(r, B.wx)];
    const weather = opts.weather && WEATHER[opts.weather] ? opts.weather : wRoll;
    const taken = new Set(pois.map(q => q.hex));
    for (const z of zones[0].concat(zones[1])) for (const h of z.hexes) taken.add(h);
    const openAt = h0 => { for (let rad = 0; rad < 8; rad++) for (const h of disc(h0, rad)) { if (hdist(h, h0) !== rad || taken.has(h)) continue; const t = terr[h]; if ((t === T.OPEN || t === T.ROUGH || t === T.ROAD || t === T.LWOOD) && (!sym || !taken.has(mirror(h)))) return h; } return h0; };
    const pair = (h0, alt) => { const a = openAt(h0); taken.add(a); const b = sym ? mirror(a) : openAt(alt); taken.add(b); return [a, b]; };
    const neutrals = [], resources = [];
    const gRoll = r() < 0.6, topRoll = r() < 0.5;
    if (opts.neutrals !== false) {
      const lB = hline(hB, hC), lD = hline(hD, hC); // a turret on the inner side of each refinery
      const [t1, t2] = pair(lB[Math.min(1, lB.length - 1)], lD[Math.min(1, lD.length - 1)]);
      neutrals.push({ type: 'turret', hex: t1 }, { type: 'turret', hex: t2 });
      const nj = () => idx(27 + jit(1), 5 + jit(1));
      const [n1, n2] = pair(nj(), mirror(nj()));
      neutrals.push({ type: 'nest', hex: n1 }, { type: 'nest', hex: n2 });
      if (opts.garrison != null ? !!opts.garrison : gRoll) {
        const ringC = disc(hC, 2).filter(h => h !== hC && !taken.has(h) && terr[h] !== T.BLDG && terr[h] !== T.DEEP && terr[h] !== T.MARSH);
        if (ringC.length >= 4) { neutrals.push({ type: 'gmech', hex: ringC[1] }, { type: 'gtank', hex: ringC[Math.floor(ringC.length / 2)] }, { type: 'gtank', hex: ringC[ringC.length - 2] }); for (const h of disc(hC, 2)) taken.add(h); }
      }
      neutrals.push({ type: 'scrap', hex: topRoll ? idx(30, 0) : idx(29, ROWS - 1), at: 60, n: 2 });
      // supply convoys: one for each side's depot, loaded at that side's refinery and driven round by the relay
      if (opts.convoys !== false) neutrals.push({ type: 'convoy', side: 0, hex: hB, from: 'B', via: 'C', to: 'A', at: CONVOY.at, n: CONVOY.n }, { type: 'convoy', side: 1, hex: hD, from: 'D', via: 'C', to: 'E', at: CONVOY.at, n: CONVOY.n });
    }
    const kinds = ['cache', 'alloy', 'fuel'];
    for (let k = 0; k < 3; k++) {
      const rj = () => idx(11 + Math.floor(r() * 16), 3 + Math.floor(r() * 34));
      const [a, b] = pair(rj(), mirror(rj()));
      for (const h of [a, b]) { resources.push({ kind: kinds[k], hex: h }); for (const q of disc(h, 4)) taken.add(q); }
    }
    resources.push({ kind: 'core', hex: openAt(hline(hC, idx(30, 12))[3]) });
    resources.forEach((x, i) => { x.id = i; x.name = RES[x.kind].name; x.value = RES[x.kind].value; x.wt = RES[x.kind].wt; });
    return { seed, cols: COLS, rows: ROWS, w: MAPW, h: MAPH, elev, terr, bh, bid, blds, pois, zones, wind, decor, mirrored: sym, biome, weather, neutrals, resources, garrison: neutrals.some(n => n.type === 'gmech') };
  }

  // ================================================================ factions, weapons, designs
  // forces only the computer fields (scenarios)
  const NPCS = {
    scrap: { id: 'scrap', name: 'Scrappers', short: 'Scrappers', color: '#b9722d', alt: '#d9a05a', motto: 'Finders keepers', trait: 'None', traitText: '', support: 'None', supportText: '', mechs: ['jackal', 'harrow', 'bulwark', 'wren'] },
  };
  NPCS.yard = { id: 'yard', name: "Dace's Yard", short: "Dace's Yard", color: '#e3a02c', alt: '#f0d36a', motto: 'One working gantry', trait: "Dace's welds", traitText: 'The first time each mech would lose a body part, the patch holds.', support: 'None', supportText: '', mechs: ['harrow', 'wren', 'jackal'] };
  NPCS.foundry = { id: 'foundry', name: 'The Foundry', short: 'The Foundry', color: '#b7b3c4', alt: '#8f8ba0', motto: 'It builds', trait: 'None', traitText: '', support: 'None', supportText: '', mechs: ['jackal', 'harrow', 'bulwark', 'brigand', 'wren'] }; // rebuilt machines, for the season
  const facOf = id => FACTIONS[id] || NPCS[id];
  const FACTIONS = {
    dir: { id: 'dir', name: 'Meridian Directorate', short: 'Directorate', color: '#3f9bd8', alt: '#8f7fe0', motto: 'Precision and control',
      trait: 'Fire Control Net', traitText: '+12% accuracy against any enemy that two or more of your units can see.',
      support: 'Recon drone', supportText: 'Flies ahead and spots enemies, so long-range missiles can hit targets out of sight.',
      mechs: ['wren', 'brigand', 'longreach', 'sentinel', 'monolith'] },
    holds: { id: 'holds', name: 'The Free Holds', short: 'Free Holds', color: '#e3a02c', alt: '#f0d36a', motto: 'Grit and numbers',
      trait: 'Jury-rigged', traitText: 'The first time each mech would lose a body part, the crew\'s patch holds it on.',
      support: 'Militia tanks', supportText: 'Two light tanks with cannons join the drop.',
      mechs: ['wren', 'jackal', 'harrow', 'rockbreaker', 'bulwark'] },
    ash: { id: 'ash', name: 'The Ashen Combine', short: 'Ashen Combine', color: '#d8453a', alt: '#f08c6c', motto: 'Firepower and heat',
      trait: 'Overdrive', traitText: 'Mechs shut down at 120% heat instead of 100%, and hit 36% harder while running hot.',
      support: 'Artillery barrage', supportText: 'Twice per battle, shells land on the thickest group of enemies you can see. They set woods alight.',
      mechs: ['jackal', 'bulwark', 'monolith', 'penance', 'crucible'] },
    unb: { id: 'unb', name: 'The Unbound', short: 'Unbound', color: '#74c24f', alt: '#b684e8', motto: 'The machine-touched',
      trait: 'Lattice', traitText: 'Mechs slowly repair their most damaged armour during battle.',
      support: 'Drone swarm', supportText: 'Three fast combat drones harass the enemy.',
      mechs: ['wren', 'jackal', 'harrow', 'brigand', 'wraith'] },
  };
  // ranges in hexes; speed in hexes per second. kind: beam | arc | bullet | rail | missile | flame | melee | smoke
  const WEAPONS = {
    laser:   { name: 'Pulse laser', kind: 'beam', dmg: 5, n: 1, cd: 2.0, heat: 4, range: 10, opt: 7, acc: 0.85, energy: true },
    hlaser:  { name: 'Heavy laser', kind: 'beam', dmg: 12, n: 1, cd: 3.5, heat: 9, range: 12, opt: 8, acc: 0.80, heavy: true, energy: true },
    arc:     { name: 'Arc projector', kind: 'arc', dmg: 14, n: 1, cd: 4.0, heat: 10, range: 14, opt: 10, min: 2, acc: 0.80, energy: true },
    needle:  { name: 'Needle beam', kind: 'beam', dmg: 5, n: 1, cd: 2.5, heat: 4, range: 10, opt: 8, acc: 0.90, thin: true, energy: true },
    mlaser:  { name: 'Mining laser', kind: 'beam', dmg: 8, n: 1, cd: 2.8, heat: 6, range: 7, opt: 4, acc: 0.85, energy: true },
    ac:      { name: 'Autocannon', kind: 'bullet', dmg: 2, n: 4, gap: 0.07, cd: 2.5, heat: 2, range: 13, opt: 9, acc: 0.70, speed: 30, ammo: 30 },
    hac:     { name: 'Heavy autocannon', kind: 'bullet', dmg: 4.6, n: 4, gap: 0.09, cd: 3.6, heat: 3, range: 9, opt: 6, acc: 0.70, speed: 27, ammo: 20, heavy: true },
    rivet:   { name: 'Rivet gun', kind: 'bullet', dmg: 1.7, n: 3, gap: 0.06, cd: 1.8, heat: 1, range: 7, opt: 5, acc: 0.75, speed: 24, ammo: 40 },
    rail:    { name: 'Rail gun', kind: 'rail', dmg: 22, n: 1, cd: 6.0, heat: 7, range: 21, opt: 15, acc: 0.80, speed: 90, ammo: 14, charge: 0.75 },
    srm:     { name: 'Strike missiles', kind: 'missile', dmg: 3, n: 4, gap: 0.06, cd: 3.5, heat: 4, range: 9, opt: 7, acc: 0.75, speed: 14, ammo: 16 },
    lrm:     { name: 'Long-range missiles', kind: 'missile', dmg: 2, n: 8, gap: 0.05, cd: 5.0, heat: 5, range: 22, opt: 17, min: 4, acc: 0.70, speed: 11, ammo: 14, arcing: true },
    swarm:   { name: 'Swarm missiles', kind: 'missile', dmg: 1.7, n: 6, gap: 0.05, cd: 3.8, heat: 3, range: 14, opt: 11, acc: 0.85, speed: 13, ammo: 16 },
    flamer:  { name: 'Flamer', kind: 'flame', dmg: 3, n: 1, cd: 1.0, heat: 3, range: 3, opt: 3, acc: 0.90, targetHeat: 7, energy: true },
    drill:   { name: 'Mining drill', kind: 'melee', dmg: 12, n: 1, cd: 2.4, heat: 2, range: 1, opt: 1, acc: 0.90 },
    blade:   { name: 'Siege blade', kind: 'melee', dmg: 16, n: 1, cd: 2.6, heat: 1, range: 1, opt: 1, acc: 0.90 },
    shroud:  { name: 'Shroud mortar', kind: 'smoke', dmg: 0, n: 1, cd: 14, heat: 2, range: 12, opt: 12, min: 2, acc: 1, speed: 8, ammo: 4, arcing: true },
    tankgun: { name: 'Tank cannon', kind: 'bullet', dmg: 9, n: 1, cd: 3.0, heat: 0, range: 10, opt: 7, acc: 0.65, speed: 30 },
    dzap:    { name: 'Drone zapper', kind: 'beam', dmg: 2, n: 1, cd: 1.5, heat: 0, range: 6, opt: 5, acc: 0.80, thin: true, energy: true },
  };
  Object.assign(WEAPONS, {
    tlaser: { name: 'Turret laser', kind: 'beam', dmg: 12, n: 1, cd: 2.0, heat: 0, range: 10, opt: 7, acc: 0.80, energy: true, type: 'E' },
    fzap: { name: 'Hunter sting', kind: 'beam', dmg: 6, n: 1, cd: 1.3, heat: 0, range: 5, opt: 4, acc: 0.85, thin: true, energy: true, type: 'E' },
    tcannon: { name: 'Turret cannon', kind: 'bullet', dmg: 7, n: 2, gap: 0.1, cd: 3.5, heat: 0, range: 9, opt: 6, acc: 0.70, speed: 30, type: 'B' },
  });
  // Weather applies to both sides alike. sight: how far units see. reach: the furthest a direct shot can be aimed
  // (guided missiles with a spotter are not capped). far: aim beyond 8 hexes. laser: laser range. cool: heat shed.
  const WEATHER = {
    clear: { name: 'Clear', text: 'No effect.' },
    rain: { name: 'Rain', text: 'Lasers lose a fifth of their range and a little of their punch. Mechs cool much faster. Heavy mechs are slowed a little by mud. Fires barely spread.', laser: 0.82, beam: 0.92, cool: 1.45, mud: 0.9, fire: 0.2 },
    fog: { name: 'Fog', text: 'Sight is cut to a third and nobody can aim a gun past 6 hexes. Guided missiles still reach when a friend can see the target.', sight: 0.34, reach: 6 },
    dust: { name: 'Dust storm', text: 'Everyone aims a fifth worse and sees much less. Drops scatter more.', acc: 0.8, sight: 0.6, scatter: 0.15 },
    snow: { name: 'Snow', text: 'Everything moves a quarter slower. Mechs cool far faster. Pilots slip on slopes.', speed: 0.76, cool: 1.6, slip: 0.08, scatter: 0.1 },
    storm: { name: 'Electrical storm', text: 'Sight is reduced. Arc weapons reach further. Every few seconds lightning hits the tallest machine on high ground.', sight: 0.75, arc: 4, lightning: 15, scatter: 0.1 },
    heat: { name: 'Heat wave', text: 'Mechs shed heat much more slowly, so shutdowns come easily. Fires spread fast.', cool: 0.7, fire: 1.6 },
    night: { name: 'Night', text: 'Sight is more than halved, though anything that fires gives itself away. Shots past 5 hexes are a quarter less accurate.', sight: 0.45, far: 0.74, farD: 5, night: true },
  };
  if (typeof process !== 'undefined' && process.env && process.env.HP_WX) { const o = JSON.parse(process.env.HP_WX); for (const k in o) Object.assign(WEATHER[k], o[k]); } // tuning from Node only

  const RES = {
    cache: { name: 'Salvage cache', value: 60, wt: 10 }, alloy: { name: 'Alloy stack', value: 90, wt: 16 }, fuel: { name: 'Fuel tanks', value: 50, wt: 8 },
    core: { name: 'Data core', value: 140, wt: 2 }, wreck: { name: 'Wreck', value: 0, wt: 0 }, crate: { name: 'Supply crate', value: 35, wt: 5 },
  };
  const SHIPS = { small: { name: 'Salvage skiff', cap: 20, cost: 0 }, large: { name: 'Salvage hauler', cap: 45, cost: 150 } };
  const BRIBES = { 0: { name: 'Leave the garrison alone', cost: 0 }, 150: { name: 'Pay for safe passage', cost: 150 }, 300: { name: 'Hire them to fight for you', cost: 300 } };
  const REQ_BUDGET = 400;
  // ---------------------------------------------------------------- chassis, components and builds
  // A mech is a chassis plus what the player bolts onto it. Everything has a weight in tonnes.
  const FRAME = { Light: 0.44, Medium: 0.44, Heavy: 0.44, Assault: 0.44 };   // share of the tonnage taken by frame and reactor
  const EQ_SLOTS = { Light: 2, Medium: 3, Heavy: 3, Assault: 4 };
  const JUMP_T = { Light: 1, Medium: 2 };
  const ARMOR_PER_T = 16, ARMOR_CAP = 0.22, SINK_BASE = 3.5, SINK_PER_T = 0.5, SINK_MAX = 12;
  // weapon weight, hardpoint type (E energy, B ballistic, M missile, X melee) and faction lock
  const WINFO = { laser: [1, 'E'], hlaser: [4, 'E'], arc: [5, 'E', 'dir'], needle: [1.5, 'E', 'unb'], mlaser: [2, 'E', 'holds'], flamer: [1, 'E'],
    ac: [5, 'B'], hac: [8, 'B'], rivet: [2, 'B', 'holds'], rail: [9, 'B'], srm: [2, 'M'], lrm: [4, 'M'], swarm: [3, 'M', 'unb'], shroud: [2, 'M'],
    drill: [4, 'X', 'holds'], blade: [4, 'X'] };
  for (const id in WINFO) Object.assign(WEAPONS[id], { wt: WINFO[id][0], type: WINFO[id][1], fac: WINFO[id][2] || null });
  const HP_TYPE = { E: 'Energy', B: 'Ballistic', M: 'Missile', X: 'Melee' };
  const ENGINES = {
    slow: { name: 'Low-output drive', mul: 0.85, t: -0.06, text: '15% slower; frees 6% of the tonnage.' },
    std: { name: 'Standard drive', mul: 1, t: 0, text: 'The chassis\'s rated speed.' },
    fast: { name: 'High-output drive', mul: 1.15, t: 0.08, text: '15% faster; costs 8% of the tonnage.' },
  };
  const ARMORS = {
    std: { name: 'Standard plate', wt: 1, mul: {}, text: 'No strengths, no weaknesses.' },
    reflective: { name: 'Reflective plate', wt: 1, mul: { E: 0.75, B: 1.1, M: 1.1 }, text: 'Energy weapons do 25% less; ballistics and missiles 10% more.' },
    reactive: { name: 'Reactive plate', wt: 1, mul: { B: 0.75, M: 0.75, E: 1.1 }, text: 'Ballistics and missiles do 25% less; energy 10% more.' },
    ablative: { name: 'Ablative plate', wt: 1.2, mul: { E: 0.9, B: 0.9, M: 0.9, X: 0.9 }, text: 'Everything does 10% less; weighs 20% more.' },
  };
  // Rear plates. Each torso section has a plate at the back, paid for out of its front armour. A shot from behind
  // hits the plate first; once the plate is gone, shots from behind reach the internals and do REAR_THROUGH times the damage.
  // Standard leaves the front exactly as it was and takes the same total punishment from behind as the old flat +35% rule.
  const REARS = {
    thin: { name: 'Thin rear plates', f: 1.06, p: 0.33, text: '6% more torso armour in front; rear plates a third as thick.' },
    std: { name: 'Standard rear plates', f: 1, p: 1, text: 'The usual split.' },
    thick: { name: 'Thick rear plates', f: 0.94, p: 2.5, text: 'Rear plates two and a half times as thick; 6% less torso armour in front.' },
  };
  const REAR_THROUGH = 1.7, REAR_PLATE = 0.15; // a standard plate is this share of the torso section's armour
  function rearSplit(torso, key) { const o = REARS[key] || REARS.std; return { front: Math.max(4, Math.round(torso * o.f)), rear: Math.max(1, Math.round(torso * REAR_PLATE * o.p)) }; }
  // Custom spread (`build.dist === 'custom'`, `build.armW`): five weights, each 50 to 200, meaning half to double that
  // part's balanced share. The total stays what the armour tonnage buys; the weights only move it around.
  const ARM_PARTS = [{ name: 'Head', i: [0] }, { name: 'Centre torso', i: [1] }, { name: 'Side torsos', i: [2, 3] }, { name: 'Arms', i: [4, 5] }, { name: 'Legs', i: [6, 7] }];
  const ARMW_MIN = 50, ARMW_MAX = 200;
  function customFrac(w) {
    const f = LOC_FRAC.slice(); w = w || [];
    ARM_PARTS.forEach((p, j) => { const v = Math.max(ARMW_MIN, Math.min(ARMW_MAX, +w[j] || 100)) / 100; for (const i of p.i) f[i] *= v; });
    const sum = f.reduce((a, b) => a + b, 0); return f.map(x => x / sum);
  }
  const DISTS = {
    bal: { name: 'Balanced', f: LOC_FRAC },
    core: { name: 'Core (torso and head)', f: [0.07, 0.26, 0.15, 0.15, 0.07, 0.07, 0.115, 0.115] },
    limbs: { name: 'Limbs (arms and legs)', f: [0.05, 0.16, 0.11, 0.11, 0.13, 0.13, 0.155, 0.155] },
    custom: { name: 'Custom (set each part)', f: LOC_FRAC },
  };
  const EQUIP = {
    ams: { name: 'Point-defence turret', t: 2, text: 'Shoots down about 45% of incoming missiles (40 shots).' },
    ecm: { name: 'ECM suite', t: 3, text: 'Enemies more than 6 hexes away aim 15% worse at you; indirect fire far worse.' },
    smokel: { name: 'Smoke launchers', t: 1, text: 'Twice a battle, when hurt and under fire, blankets your own hex in smoke.' },
    deflector: { name: 'Deflector field', t: 5, fac: 'dir', text: 'Absorbs 60 damage from the front, and recharges when you are not being hit.' },
    vents: { name: 'Blast vents', t: 1, text: 'An ammunition cook-off vents outward: far less damage.' },
    cockpit: { name: 'Reinforced cockpit', t: 1, text: '60% more head armour.' },
    lattice: { name: 'Repair lattice', t: 3, fac: 'unb', text: 'Slowly repairs the most damaged armour.' },
    stealth: { name: 'Stealth baffles', t: 3, text: 'Seen only from 60% of normal range until it fires. Slightly worse cooling.' },
    tcomp: { name: 'Targeting computer', t: 2, text: '8% better aim with every weapon.' },
    pod: { name: 'Drop pod harness', t: 2, text: 'May drop on almost any hex, at the start or 30 or 60 seconds in. Scatters more.' },
  };
  EQUIP.cargo = { name: 'Cargo rig', t: 2, text: 'On a Secure resources objective, loads a resource (up to a third of the mech\'s tonnage) and carries it to your centre drop zone. Banked cargo is yours whatever happens next.' };
  // speed in hexes per second on open ground; h = height in levels; hard = hardpoints by body part
  const CHASSIS = {
    wren:        { name: 'Wren', cls: 'Light', tons: 25, speed: 1.10, size: 0.36, h: 2, role: 'scout', jumpOK: true, hard: { LA: 'E', RA: 'E', RT: 'M', CT: 'M' }, blurb: 'Fast scout frame with room for jump jets.' },
    jackal:      { name: 'Jackal', cls: 'Light', tons: 35, speed: 1.00, size: 0.40, h: 2, role: 'scout', jumpOK: true, hard: { LA: 'E', RA: 'E', LT: 'M', RT: 'M', CT: 'E' }, blurb: 'Flanker with twin missile shoulders.' },
    harrow:      { name: 'Harrow', cls: 'Medium', tons: 50, speed: 0.75, size: 0.47, h: 3, role: 'skirmisher', jumpOK: true, hard: { RA: 'B', LA: 'E', LT: 'M', RT: 'M', CT: 'E' }, blurb: 'The workhorse: takes a bit of everything.' },
    brigand:     { name: 'Brigand', cls: 'Medium', tons: 45, speed: 0.78, size: 0.45, h: 3, role: 'support', jumpOK: true, hard: { LA: 'E', RA: 'E', LT: 'M', RT: 'M', CT: 'E' }, blurb: 'Missile boat. Keep it behind a hill with a spotter ahead.' },
    rockbreaker: { name: 'Rockbreaker', cls: 'Medium', tons: 55, speed: 0.74, size: 0.48, h: 3, role: 'brawler', sig: 'holds', hard: { RA: 'X', LA: 'E', LT: 'B', RT: 'M', CT: 'B' }, blurb: 'Converted mining rig with a melee arm.' },
    wraith:      { name: 'Wraith', cls: 'Medium', tons: 45, speed: 0.84, size: 0.45, h: 3, role: 'skirmisher', sig: 'unb', jumpOK: true, hard: { LA: 'E', RA: 'E', LT: 'M', RT: 'M', CT: 'E' }, blurb: 'Machine-touched hunter: quick, with energy arms.' },
    bulwark:     { name: 'Bulwark', cls: 'Heavy', tons: 70, speed: 0.62, size: 0.54, h: 3, role: 'brawler', hard: { RA: 'B', LA: 'B', LT: 'M', RT: 'M', CT: 'E' }, blurb: 'Big ballistic arms. Walks in, stays in.' },
    longreach:   { name: 'Longreach', cls: 'Heavy', tons: 65, speed: 0.53, size: 0.52, h: 3, role: 'sniper', hard: { RA: 'B', LA: 'E', LT: 'M', RT: 'E', CT: 'E' }, blurb: 'Sniper frame. Wants a hilltop and a long view.' },
    sentinel:    { name: 'Sentinel', cls: 'Heavy', tons: 60, speed: 0.61, size: 0.52, h: 3, role: 'skirmisher', sig: 'dir', hard: { RA: 'E', LA: 'E', LT: 'E', RT: 'M', CT: 'E' }, blurb: 'Directorate line mech: energy mounts everywhere.' },
    monolith:    { name: 'Monolith', cls: 'Assault', tons: 90, speed: 0.45, size: 0.62, h: 4, role: 'brawler', hard: { LA: 'E', RA: 'E', LT: 'M', RT: 'BM', CT: 'E' }, blurb: 'Walking fortress. Sees over buildings.' },
    penance:     { name: 'Penance', cls: 'Assault', tons: 80, speed: 0.56, size: 0.60, h: 4, role: 'brawler', hard: { RA: 'X', LA: 'E', LT: 'M', RT: 'M', CT: 'M' }, blurb: 'Melee assault frame. Terrifying up close.' },
    crucible:    { name: 'Crucible', cls: 'Assault', tons: 85, speed: 0.50, size: 0.60, h: 4, role: 'brawler', sig: 'ash', hard: { RA: 'B', LA: 'B', LT: 'M', RT: 'M', CT: 'E' }, blurb: 'Combine assault frame: guns, missiles and fire.' },
  };
  const STOCK = { // [weapons, sink tonnes, jump, equipment]
    wren: [[['laser', 'LA'], ['laser', 'RA'], ['srm', 'RT'], ['shroud', 'CT']], 3, true, []],
    jackal: [[['srm', 'LT'], ['srm', 'RT'], ['laser', 'CT']], 3, false, ['smokel']],
    harrow: [[['ac', 'RA'], ['laser', 'LA'], ['srm', 'LT'], ['laser', 'CT']], 4, false, ['vents']],
    brigand: [[['lrm', 'LT'], ['lrm', 'RT'], ['laser', 'CT']], 3, false, ['ams']],
    rockbreaker: [[['drill', 'RA'], ['mlaser', 'LA'], ['rivet', 'LT'], ['shroud', 'RT']], 3, false, ['smokel']],
    wraith: [[['needle', 'LA'], ['needle', 'RA'], ['swarm', 'RT'], ['laser', 'CT']], 5, true, []],
    bulwark: [[['hac', 'RA'], ['hac', 'LA'], ['srm', 'RT'], ['laser', 'CT']], 5, false, ['vents']],
    longreach: [[['rail', 'RA'], ['hlaser', 'LA'], ['laser', 'CT'], ['laser', 'RT']], 5, false, ['tcomp']],
    sentinel: [[['arc', 'RA'], ['arc', 'LA'], ['laser', 'CT']], 6, false, ['deflector']],
    monolith: [[['hlaser', 'LA'], ['hlaser', 'RA'], ['lrm', 'LT'], ['ac', 'RT'], ['srm', 'RT'], ['laser', 'CT']], 7, false, ['ams']],
    penance: [[['blade', 'RA'], ['flamer', 'LA'], ['srm', 'LT'], ['srm', 'RT'], ['shroud', 'CT']], 5, false, ['smokel', 'cockpit']],
    crucible: [[['hac', 'RA'], ['hac', 'LA'], ['lrm', 'LT'], ['srm', 'RT'], ['flamer', 'CT']], 5, false, ['vents']],
  };
  const r2 = v => Math.round(v * 100) / 100;
  function buildWeight(b) {
    const ch = CHASSIS[b.chassis], T_ = ch.tons;
    const w = {
      frame: r2(FRAME[ch.cls] * T_), engine: r2(ENGINES[b.engine || 'std'].t * T_),
      armor: r2((b.armorT || 0) * (ARMORS[b.armorType || 'std'].wt || 1)),
      weapons: r2((b.weapons || []).reduce((s, x) => s + (WEAPONS[x[0]] ? WEAPONS[x[0]].wt : 0), 0)),
      sinks: b.sinkT || 0, jump: b.jump ? (JUMP_T[ch.cls] || 0) : 0,
      equip: r2((b.equip || []).reduce((s, e) => s + (EQUIP[e] ? EQUIP[e].t : 0), 0)),
    };
    w.total = r2(w.frame + w.engine + w.armor + w.weapons + w.sinks + w.jump + w.equip);
    w.free = r2(T_ - w.total); w.max = T_; w.armorMax = Math.floor(ARMOR_CAP * T_ * 2) / 2;
    return w;
  }
  // every hardpoint as a slot: [{ loc, type }]
  function slotsOf(chassisId) { const out = []; const h = CHASSIS[chassisId].hard; for (const loc of ['LA', 'RA', 'LT', 'RT', 'CT']) for (const ch of (h[loc] || '')) out.push({ loc, type: ch }); return out; }
  function buildProblems(b, faction) {
    const ch = CHASSIS[b.chassis], out = []; if (!ch) return ['Unknown chassis.'];
    const w = buildWeight(b);
    if (w.free < -0.001) out.push(`${(-w.free).toFixed(1)} t over the ${ch.tons} t limit.`);
    if ((b.armorT || 0) > w.armorMax) out.push(`Armour is limited to ${w.armorMax} t on this chassis.`);
    if ((b.sinkT || 0) > SINK_MAX || (b.sinkT || 0) < 0) out.push('Too many heat sinks.');
    if (b.jump && !ch.jumpOK) out.push('This chassis cannot carry jump jets.');
    const need = {}, have = {};
    for (const [wid, loc] of b.weapons || []) { const W_ = WEAPONS[wid]; if (!W_ || !W_.type) { out.push('Unknown weapon.'); continue; } const k = loc + W_.type; need[k] = (need[k] || 0) + 1; if (W_.fac && faction && W_.fac !== faction) out.push(`${W_.name} is ${FACTIONS[W_.fac].short} equipment.`); }
    for (const s of slotsOf(b.chassis)) { const k = s.loc + s.type; have[k] = (have[k] || 0) + 1; }
    for (const k in need) if (need[k] > (have[k] || 0)) out.push(`No free ${HP_TYPE[k.slice(-1)].toLowerCase()} hardpoint in the ${LOC_NAME[k.slice(0, -1)]}.`);
    const eq = b.equip || [];
    if (eq.length > EQ_SLOTS[ch.cls]) out.push(`Only ${EQ_SLOTS[ch.cls]} equipment slots.`);
    if (new Set(eq).size !== eq.length) out.push('Each piece of equipment can be fitted once.');
    for (const e of eq) if (EQUIP[e] && EQUIP[e].fac && faction && EQUIP[e].fac !== faction) out.push(`${EQUIP[e].name} is ${FACTIONS[EQUIP[e].fac].short} equipment.`);
    if (!(b.weapons || []).some(x => WEAPONS[x[0]] && WEAPONS[x[0]].kind !== 'smoke')) out.push('It needs at least one weapon.');
    return out;
  }
  const TUNES = {
    cool: { name: 'Cooler running', text: '+0.3 heat shed a second', scar: 'Cracked heat exchanger' },
    aim: { name: 'Tighter mounts', text: '+3% accuracy', scar: 'Bent gun mounts' },
    armor: { name: 'Reinforced frame', text: '+5% armour', scar: 'Weakened frame' },
    speed: { name: 'Tuned actuators', text: '+4% speed', scar: 'Worn actuators' },
  };
  function resolve(b) { // build -> the numbers the sim and the renderer use
    const ch = CHASSIS[b.chassis], eq = b.equip || [], tn = b.tunes || {};
    return {
      id: b.chassis, name: b.name || ch.name, chassisName: ch.name, cls: ch.cls, tons: ch.tons, speed: ch.speed * ENGINES[b.engine || 'std'].mul * (1 + 0.04 * (tn.speed || 0)),
      armor: Math.round((b.armorT || 0) * ARMOR_PER_T * (1 + 0.05 * (tn.armor || 0))), aim: 1 + 0.03 * (tn.aim || 0), frac: b.dist === 'custom' ? customFrac(b.armW) : (DISTS[b.dist] || DISTS.bal).f, armorType: b.armorType || 'std', rear: REARS[b.rear] ? b.rear : 'std',
      sinks: SINK_BASE + SINK_PER_T * (b.sinkT || 0) - (eq.includes('stealth') ? 0.5 : 0) + 0.3 * (tn.cool || 0), jump: !!b.jump && !!ch.jumpOK,
      size: ch.size, h: ch.h, role: ch.role, sig: ch.sig, weapons: (b.weapons || []).map(x => [x[0], x[1]]), equip: eq.slice(), blurb: b.custom ? 'Your design.' : ch.blurb, custom: !!b.custom,
    };
  }
  function stockBuild(id) {
    const s = STOCK[id], b = { chassis: id, name: CHASSIS[id].name, engine: 'std', armorType: 'std', dist: 'bal', weapons: s[0].map(x => x.slice()), sinkT: s[1], jump: s[2], equip: s[3].slice(), armorT: 0 };
    const w = buildWeight(b); b.armorT = Math.max(0, Math.min(w.armorMax, Math.floor(w.free * 2) / 2));
    return b;
  }
  const DESIGNS = {}; for (const id in CHASSIS) DESIGNS[id] = resolve(stockBuild(id));
  // rough numbers for the builder's readout
  function buildStats(b) {
    const d = resolve(b), ws = d.weapons.map(x => WEAPONS[x[0]]).filter(w => w.kind !== 'smoke');
    const heatPerS = ws.reduce((s, w) => s + w.heat / (w.cd * CD_MUL), 0), shed = d.sinks * SINK_MUL;
    const dps = rg => ws.reduce((s, w) => s + (rg <= w.range && rg >= (w.min || 0) ? w.dmg * w.n / (w.cd * CD_MUL) * w.acc * (rg > w.opt ? 1 - FALLOFF * (rg - w.opt) / Math.max(1, w.range - w.opt) : 1) : 0), 0);
    return { speed: d.speed * SPEED_MUL, armor: d.armor, heatPerS, shed, dps: [dps(1), dps(5), dps(10), dps(16)], maxRange: ws.length ? Math.max(...ws.map(w => w.range)) : 0, h: d.h };
  }
  const TURN_T = { Light: 0.25, Medium: 0.3, Heavy: 0.4, Assault: 0.5 };

  const ROLES = {
    brawler: { name: 'Brawler', text: 'Closes in and slugs it out.' },
    skirmisher: { name: 'Skirmisher', text: 'Fights at mid range from cover and high ground.' },
    sniper: { name: 'Sniper', text: 'Finds a high spot at long range and stays there.' },
    support: { name: 'Support', text: 'Hangs back; fires over hills if someone spots.' },
    scout: { name: 'Scout', text: 'Gets close and works round the enemy\'s back.' },
  };
  const TARGETS = { nearest: 'Nearest', weakest: 'Weakest', threat: 'Biggest threat', focus: 'Focus with lead', support: 'Support units first' };
  const HEATS = { cool: 'Cool (fire only under 70%)', balanced: 'Balanced (under 92%)', hot: 'Hot (always fire)' };
  const CONDS = {
    armor_low: 'my armour is below 35% overall', heat_high: 'my heat is above 75%', ally_hurt: 'an ally is below 50%', enemy_close: 'an enemy is within 3 hexes',
    outnumbered: 'we are outnumbered here', enemy_shutdown: 'an enemy is shut down', enemy_back: 'an enemy shows me its back', enemy_hurt: 'an enemy is below 30%', badly_hurt: 'I am badly damaged (centre torso or overall under 45%)',
  };
  const ACTIONS = {
    fall_back: 'fall back out of sight', protect: 'protect that ally', charge: 'charge into melee', focus_weak: 'shoot the weakest enemy',
    hunt: 'hunt the shut-down enemy', seek_water: 'head for water', hold: 'hold position', flank: 'flank behind them',
  };
  const ABILITIES = {
    alpha: { name: 'Alpha Strike', text: 'Once, when the target is hurt and close: fire every weapon at once.' },
    called: { name: 'Called Shot', text: 'Once, when the target\'s centre torso is weak: aim every shot there for 2 seconds.' },
    brace: { name: 'Brace', text: 'Once, when badly hurt: halve incoming damage for 6 seconds.' },
    dfa: { name: 'Death from Above', text: 'Jump jets only. Once: leap onto a nearby enemy and crush it.', jump: true },
    steady: { name: 'Steady Aim', text: 'Always: better aim, much better when standing still.' },
    second: { name: 'Second Wind', text: 'Once, when nearly destroyed: patch armour and vent all heat.' },
    mark: { name: 'Mark Target', text: 'Once, on first firing at a mech: mark it for 15 seconds. Everyone on your side hits it more easily.' },
    flush: { name: 'Coolant Flush', text: 'Once, when heat builds in a fight: dump all heat and cool three times as fast for 8 seconds.' },
    patch: { name: 'Field Repair', text: 'Once, when a friendly mech within 3 hexes is badly hurt: patch a quarter of its armour.' },
  };
  // Three schools of ability. A pilot learns each school in order; the first school is the one their skills lean to.
  const BRANCHES = {
    mark: { name: 'Marksman', text: 'Aim and target calling.', list: ['steady', 'called', 'mark'] },
    van: { name: 'Vanguard', text: 'Closing in and taking hits.', list: ['brace', 'alpha', 'dfa'] },
    tech: { name: 'Technician', text: 'Keeping machines running.', list: ['second', 'flush', 'patch'] },
  };
  const ABILITY_LEVELS = [2, 4, 6]; // pilot levels that bring a new ability
  function schoolOf(p) {
    if (p.school && BRANCHES[p.school]) return p.school;
    const sc = { mark: p.gun || 2, van: ((p.pil || 2) + (p.nerve || 2)) / 2 + 0.5, tech: ((p.tech || 2) + (p.tac || 2)) / 2 + 0.5 };
    const h = hashStr('school' + (p.callsign || '')) % 3, ks = Object.keys(sc);
    let best = ks[h]; for (const k of ks) if (sc[k] > sc[best]) best = k;
    return best;
  }
  // What a pilot can use. A recruit (`abil` set, as in the Gauntlet) knows only what they have learned;
  // anyone else is a veteran: their whole school and the first ability of the other two.
  function knownAbilities(p) {
    if (!p) return Object.keys(ABILITIES);
    if (Array.isArray(p.abil)) return p.abil.slice();
    const sch = schoolOf(p), out = [];
    for (const k in BRANCHES) out.push(...(k === sch ? BRANCHES[k].list : BRANCHES[k].list.slice(0, 1)));
    return out;
  }
  function nextAbilities(p) { // what a pilot may learn next: the next step of each school
    const kn = knownAbilities(p), out = [];
    for (const k in BRANCHES) { const nx = BRANCHES[k].list.find(a => !kn.includes(a)); if (nx) out.push(nx); }
    return out;
  }
  // The ability a plan should use for this pilot and mech: keep the wish if allowed, else the nearest thing they know.
  function fitAbility(p, wish, jump, role) {
    const kn = knownAbilities(p).filter(a => a !== 'dfa' || jump);
    if (kn.includes(wish)) return wish;
    const pref = { brawler: ['alpha', 'brace', 'called', 'second'], skirmisher: ['called', 'alpha', 'mark', 'steady'], sniper: ['steady', 'called', 'mark'], support: ['brace', 'patch', 'flush', 'second'], scout: ['second', 'mark', 'brace', 'steady'] }[role] || [];
    return pref.find(a => kn.includes(a)) || kn[0] || wish;
  }
  const OBJ = { take: 'Take', defend: 'Defend', hunt: 'Hunt the enemy', escort: 'Escort', secure: 'Secure resources', raid: 'Raid their convoy' };

  const CALLSIGNS = ['Rook', 'Vesper', 'Tinman', 'Halcyon', 'Mags', 'Brick', 'Static', 'Juniper', 'Ox', 'Wick', 'Sable', 'Nails', 'Chalk', 'Dagger', 'Moth', 'Tally', 'Rivet', 'Ghost', 'Ember', 'Lark', 'Bishop', 'Cinder', 'Patch', 'Quill', 'Gauge', 'Boone', 'Kit', 'Saint', 'Bramble', 'Hex', 'Anvil', 'Corvo', 'Dusk', 'Fable', 'Grit', 'Haze', 'Ivo', 'Jinx', 'Knell', 'Loam'];
  const SURNAMES = ['Okafor', 'Varga', 'Lindqvist', 'Moreau', 'Achebe', 'Tanaka', 'Reyes', 'Kowalski', 'Haddad', 'Mbeki', 'Novak', 'Castellan', 'Iyer', 'Brandt', 'Quinn', 'Sato', 'Delacroix', 'Petrov', 'Nakamura', 'Ferreira', 'Osei', 'Larsen', 'Duarte', 'Kaur'];
  // ---------------------------------------------------------------- pilots
  const STRENGTHS = {
    cold: { name: 'Cold under fire', text: 'No loss of aim when the mech is badly damaged.' },
    eagle: { name: 'Eagle eye', text: 'Sees 5 hexes further.' },
    mechanic: { name: 'Mechanic', text: 'Field repairs work much faster.' },
    pathfinder: { name: 'Pathfinder', text: 'Never scatters on the drop.' },
    ice: { name: 'Ice veins', text: 'Heat never spoils aim, and the mech shuts down later.' },
    lucky: { name: 'Lucky', text: 'Once a battle, a killing hit leaves the mech standing.' },
    wingman: { name: 'Wingman', text: 'Aims better with an ally within 3 hexes.' },
    oldsoldier: { name: 'Old soldier', text: 'Allies within 4 hexes aim a little better.' },
  };
  const FLAWS = {
    hothead: { name: 'Hot-headed', text: 'Ignores orders to fall back or cool off.' },
    glory: { name: 'Glory hound', text: 'Drops everything to chase a crippled enemy.' },
    cautious: { name: 'Cautious', text: 'Falls back as soon as armour drops below half.' },
    grudge: { name: 'Grudge', text: 'Fixates on whoever shot them last.' },
    trigger: { name: 'Trigger-happy', text: 'Always fires at full heat, and aims a little worse.' },
    insubordinate: { name: 'Insubordinate', text: 'Now and then ignores the battle plan\'s rules.' },
    claustro: { name: 'Claustrophobic', text: 'Aims worse in light mechs.' },
    motion: { name: 'Motion-sick', text: 'Aims badly for a few seconds after a jump.' },
    drinker: { name: 'Drinker', text: 'Some days turns up with worse gunnery.' },
    injury: { name: 'Old injury', text: 'Slower on the controls: worse piloting.' },
  };
  const STATS = { gun: 'Gunnery', pil: 'Piloting', nerve: 'Nerve', tech: 'Tech', tac: 'Tactics' };
  const STAT_TEXT = { gun: 'Accuracy.', pil: 'Harder to hit while moving.', nerve: 'Keeps aim when the mech is badly hurt.', tech: 'Repairs armour between fights within the battle.', tac: 'Sees further; scatters less on the drop.' };
  const BACKGROUNDS = {
    dir: ['Former Charter marshal', 'Survey Corps washout', 'Orbital traffic controller', 'Academy top of class', 'Security detail veteran'],
    holds: ['Ore hauler from Deepcut', 'Homestead militia volunteer', 'Third-generation rig driver', 'Salvage diver', 'Highland ranger'],
    ash: ['Foundry-floor shift boss', 'Contract enforcer', 'Munitions test pilot', 'Debt-bonded ace', 'Ex-smuggler'],
    unb: ['Early neural-link volunteer', 'Lattice technician', 'Drone shepherd', 'Walked out of the Foundry alive', 'Choir initiate'],
  };
  const BIO_TAIL = ['Says little; misses less.', 'Talks to the mech. It seems to help.', 'Owes money in three settlements.', 'Never been shot down. Yet.', 'Keeps a tally scratched inside the cockpit.', 'Sings on the radio when nervous.', 'Twice decorated, once demoted.', 'Wants one big payday, then out.', 'Trusts the crew more than the brass.', 'Here for a grudge nobody will explain.'];
  function makeHall(faction, seed, n) {
    const r = mulberry32((seed ^ hashStr('hall' + faction)) >>> 0), used = new Set(), out = [];
    const sk = Object.keys(STRENGTHS), fk = Object.keys(FLAWS);
    while (out.length < n) {
      const cs = pick(r, CALLSIGNS); if (used.has(cs)) continue; used.add(cs);
      const a = r(), b = r();
      const nS = a < 0.5 ? 1 : a < 0.68 ? 2 : 0, nF = b < 0.55 ? 1 : b < 0.72 ? 2 : 0;
      const traits = []; while (traits.length < nS) { const t = pick(r, sk); if (!traits.includes(t)) traits.push(t); }
      const flaws = []; while (flaws.length < nF) { const t = pick(r, fk); if (!flaws.includes(t)) flaws.push(t); }
      const p = { callsign: cs, surname: pick(r, SURNAMES), gun: 2, pil: 2, nerve: 2, tech: 2, tac: 2, traits: traits.concat(flaws) };
      let pts = 5 - 2 * nS + 2 * nF + (r() < 0.3 ? 1 : 0), guard = 0; const keys = Object.keys(STATS);
      while (pts > 0 && guard++ < 60) { const k = keys[weighted(r, [3, 2, 2, 1.5, 1.5])]; if (p[k] < 5) { p[k]++; pts--; } }
      p.pay = 40 + 12 * (p.gun + p.pil + p.nerve + p.tech + p.tac) + 30 * nS - 25 * nF;
      p.bio = pick(r, BACKGROUNDS[faction] || BACKGROUNDS.dir) + '. ' + pick(r, BIO_TAIL);
      out.push(p);
    }
    return out;
  }
  const makePilots = (seed, n) => makeHall('dir', seed, n);
  // points left for a custom pilot: 10 base stats (2 each) + 6, strengths cost 2, flaws give 2 back (two of each at most)
  function pilotPoints(p) { const st = p.gun + p.pil + p.nerve + p.tech + p.tac - 10; const nS = (p.traits || []).filter(t => STRENGTHS[t]).length, nF = (p.traits || []).filter(t => FLAWS[t]).length; return 6 - st - 2 * nS + 2 * Math.min(2, nF); }
  const DEFAULT_RULES = {
    brawler: [{ if: 'enemy_shutdown', then: 'hunt' }, { if: 'enemy_back', then: 'flank' }],
    skirmisher: [{ if: 'armor_low', then: 'fall_back' }, { if: 'ally_hurt', then: 'protect' }],
    sniper: [{ if: 'enemy_close', then: 'fall_back' }],
    support: [{ if: 'enemy_close', then: 'fall_back' }, { if: 'heat_high', then: 'seek_water' }],
    scout: [{ if: 'enemy_back', then: 'flank' }, { if: 'armor_low', then: 'fall_back' }],
  };
  const DEFAULT_ABILITY = { brawler: 'alpha', skirmisher: 'called', sniper: 'steady', support: 'brace', scout: 'second' };
  // design: a chassis id (stock build) or a build object
  function defaultPlan(design, pilot, faction) {
    const build = typeof design === 'string' ? null : design, id = build ? build.chassis : design;
    const d = CHASSIS[id], jump = build ? !!build.jump : STOCK[id][2];
    let ability = DEFAULT_ABILITY[d.role]; if (jump && d.role !== 'sniper') ability = 'dfa';
    return { design: id, build, role: d.role, target: d.role === 'support' ? 'focus' : 'nearest', heat: faction === 'ash' ? 'hot' : 'balanced', ability,
      rules: (DEFAULT_RULES[d.role] || []).map(x => ({ ...x })), pilot, hex: -1, delay: 0, obj: [{ t: 'take', p: 'C' }, { t: 'hunt' }] };
  }
  const specOf = plan => (plan.build ? resolve(plan.build) : DESIGNS[plan.design]);
  const dropTons = drop => drop.reduce((s, p) => s + CHASSIS[p.design].tons, 0);
  // ---------------------------------------------------------------- the computer's own designs
  // A variant is a legal build on a stock chassis, fitted for one way of fighting: close, long, missile or mixed.
  const VSTYLE = { close: 'Mauler', long: 'Marksman', missile: 'Battery', mixed: 'Mk II' };
  const VPOOL = { // weapons in order of preference, by hardpoint type
    close: { E: ['mlaser', 'hlaser', 'laser', 'flamer'], B: ['hac', 'rivet', 'ac'], M: ['srm', 'swarm'] },
    long: { E: ['arc', 'hlaser', 'needle', 'laser'], B: ['rail', 'ac'], M: ['lrm', 'swarm'] },
    missile: { E: ['laser', 'needle'], B: ['ac'], M: ['lrm', 'swarm', 'srm'] },
    mixed: { E: ['hlaser', 'needle', 'laser', 'mlaser'], B: ['ac', 'hac'], M: ['srm', 'swarm', 'lrm'] },
  };
  const VARIANT_SHARE = ENVN('HP_VAR') ? ENVN('HP_VAR') - 1 : 0.6; // how many of the computer's mechs are its own designs (HP_VAR=1 means none, 2 means all)
  function variantBuild(id, faction, r, o) {
    o = o || {}; const ch = CHASSIS[id], slots = slotsOf(id), wx = o.weather || 'clear';
    const nM = slots.filter(x => x.type === 'M').length;
    const sw = { close: 3, long: 3, missile: nM >= 2 ? 2 : 0, mixed: 3 };
    if (wx === 'fog') { sw.close *= 3; sw.long *= 0.2; } else if (wx === 'night' || wx === 'dust') { sw.close *= 1.6; sw.long *= 0.6; }
    if (ch.speed <= 0.56) sw.long *= 1.4; if (ch.speed >= 0.84) sw.close *= 1.4;
    const styles = Object.keys(sw), style = o.style || styles[weighted(r, styles.map(k => sw[k]))];
    const ok = wid => { const W_ = WEAPONS[wid]; return W_ && (!W_.fac || W_.fac === faction); };
    const b = { chassis: id, name: ch.name + ' ' + VSTYLE[style], engine: 'std', armorType: 'std', dist: 'bal', rear: 'std', weapons: [], sinkT: 0, jump: false, equip: [], armorT: 0, custom: true, variant: style };
    if (ch.cls === 'Light' && style !== 'long' && r() < 0.35) b.engine = 'fast'; else if (style === 'long' && ch.cls !== 'Light' && r() < 0.35) b.engine = 'slow';
    const ar = r(); b.armorType = ar < 0.62 ? 'std' : ar < 0.75 ? 'reflective' : ar < 0.9 ? 'reactive' : 'ablative';
    if (r() < 0.35) b.dist = 'core';
    b.jump = !!ch.jumpOK && r() < (style === 'close' ? 0.6 : style === 'long' ? 0.15 : 0.4);
    // equipment: what suits the style, then whatever the faction alone can fit
    const want = [];
    if (o.cargo) want.push('cargo'); if (o.pod) want.push('pod');
    if (faction === 'dir' && ch.tons >= 45 && r() < 0.6) want.push('deflector');
    if (faction === 'unb' && r() < 0.6) want.push('lattice');
    const opt = style === 'long' ? ['tcomp', 'ecm', 'cockpit', 'ams'] : style === 'missile' ? ['ams', 'ecm', 'tcomp', 'vents'] : style === 'close' ? ['smokel', 'cockpit', 'ams', 'stealth'] : ['ams', 'smokel', 'tcomp', 'cockpit'];
    const later = opt.filter(() => r() < 0.5); // fitted at the end, if there are tonnes to spare
    b.equip = want.slice(0, EQ_SLOTS[ch.cls]);
    b.armorT = buildWeight(b).armorMax / (ARMORS[b.armorType].wt > 1 ? 1.2 : 1); b.armorT = Math.floor(b.armorT * 2) / 2;
    // weapons into the hardpoints, heaviest mounts first, keeping tonnes back for cooling
    const order = slots.map((x, i) => ({ x, k: x.type === 'X' ? -1 : r() })).sort((a, c) => a.k - c.k).map(q => q.x);
    const keep = 1.5;
    for (const sl of order) {
      if (sl.type === 'X') { const wid = ok('drill') ? 'drill' : 'blade'; if (buildWeight(b).free - WEAPONS[wid].wt >= keep) b.weapons.push([wid, sl.loc]); continue; }
      const pool = VPOOL[style][sl.type].filter(ok); if (!pool.length) continue;
      const first = r() < 0.7 ? 0 : 1, tryList = pool.slice(first).concat(pool.slice(0, first));
      if (sl.type === 'M' && style !== 'missile' && r() < 0.08) tryList.unshift('shroud');
      const free = buildWeight(b).free;
      const wid = tryList.find(w => free - WEAPONS[w].wt >= keep);
      if (wid) b.weapons.push([wid, sl.loc]);
    }
    // cooling: enough sinks to shed most of what the guns make; drop the hottest gun if there is no room
    const heatOf = () => b.weapons.reduce((a, x) => a + (WEAPONS[x[0]].kind === 'smoke' ? 0 : WEAPONS[x[0]].heat / (WEAPONS[x[0]].cd * CD_MUL)), 0);
    const need = (faction === 'ash' ? 0.7 : 0.85) * (wx === 'heat' ? 1.3 : wx === 'rain' || wx === 'snow' ? 0.8 : 1);
    for (let guard = 0; guard < 8; guard++) {
      const wantS = Math.max(0, Math.min(SINK_MAX, Math.ceil((heatOf() * need / SINK_MUL - SINK_BASE) / SINK_PER_T)));
      b.sinkT = 0; const free = buildWeight(b).free;
      if (wantS <= free) { b.sinkT = wantS; break; }
      const guns = b.weapons.filter(x => WEAPONS[x[0]].kind !== 'smoke'); if (guns.length <= 1) { b.sinkT = Math.max(0, Math.floor(free)); break; }
      const hot = guns.reduce((a, x) => (WEAPONS[x[0]].heat / WEAPONS[x[0]].cd > WEAPONS[a[0]].heat / WEAPONS[a[0]].cd ? x : a), guns[0]);
      b.weapons.splice(b.weapons.indexOf(hot), 1);
    }
    if (b.weapons.some(x => WEAPONS[x[0]].ammo && WEAPONS[x[0]].kind !== 'smoke') && !b.equip.includes('vents') && b.equip.length < EQ_SLOTS[ch.cls] && buildWeight(b).free >= 1) b.equip.push('vents');
    for (const e of later) if (!b.equip.includes(e) && b.equip.length < EQ_SLOTS[ch.cls] && buildWeight(b).free >= EQUIP[e].t) b.equip.push(e);
    { const fr = buildWeight(b).free; if (fr >= 1 && b.sinkT < SINK_MAX) b.sinkT = Math.min(SINK_MAX, b.sinkT + Math.min(2, Math.floor(fr))); }
    if (buildProblems(b, faction).length) return null;
    return b;
  }
  // how a build wants to be flown, judged from its guns
  function roleOfBuild(b) {
    const ws = (b.weapons || []).map(x => WEAPONS[x[0]]).filter(w => w.kind !== 'smoke'); if (!ws.length) return CHASSIS[b.chassis].role;
    const rate = w => w.dmg * w.n / w.cd, tot = ws.reduce((a, w) => a + rate(w), 0), avg = ws.reduce((a, w) => a + rate(w) * w.opt, 0) / tot;
    const lrmShare = ws.filter(w => w.arcing).reduce((a, w) => a + rate(w), 0) / tot;
    if (ws.some(w => w.kind === 'melee')) return 'brawler';
    if (lrmShare > 0.5) return 'support';
    if (avg >= 10.5) return 'sniper';
    if (CHASSIS[b.chassis].cls === 'Light') return 'scout';
    return avg <= 6.6 ? 'brawler' : 'skirmisher';
  }
  // opts: { variants: share of mechs that are the computer's own designs (default VARIANT_SHARE; 0 for stock only), weather }
  function autoDrop(factionId, seed, tonCap, opts) {
    const r = mulberry32(seed), f = FACTIONS[factionId]; tonCap = tonCap || 300; opts = opts || {};
    const minT = Math.min(...f.mechs.map(m => CHASSIS[m].tons));
    const ids = []; let tons = 0;
    for (let k = 0; k < 200 && tonCap - tons >= minT; k++) { const id = pick(r, f.mechs); if (tons + CHASSIS[id].tons <= tonCap) { ids.push(id); tons += CHASSIS[id].tons; } }
    const pilots = makeHall(factionId, (seed ^ 0x5bd1e995) >>> 0, ids.length);
    const share = opts.variants != null ? opts.variants : VARIANT_SHARE;
    if (!(share > 0)) return ids.map((id, i) => defaultPlan(id, pilots[i], factionId));
    const rv = mulberry32((seed ^ 0x3c6ef372) >>> 0); // its own stream, so the chassis and pilots are the same with or without variants
    const light = ids.reduce((bi, id, i) => (CHASSIS[id].tons <= CHASSIS[ids[bi]].tons ? i : bi), 0);
    const cargoI = ids.length >= 3 && rv() < 0.6 ? light : -1;
    let podI = -1; if (ids.length >= 3 && rv() < 0.35) { const c = ids.map((id, i) => i).filter(i => i !== cargoI && CHASSIS[ids[i]].cls !== 'Light' && CHASSIS[ids[i]].role !== 'sniper' && CHASSIS[ids[i]].role !== 'support'); if (c.length) podI = c[Math.floor(rv() * c.length)]; }
    return ids.map((id, i) => {
      const special = i === cargoI || i === podI;
      const b = special || rv() < share ? variantBuild(id, factionId, rv, { weather: opts.weather, cargo: i === cargoI, pod: i === podI, style: i === podI ? 'close' : undefined }) : null;
      if (!b) return defaultPlan(id, pilots[i], factionId);
      const pl = defaultPlan(b, pilots[i], factionId), role = roleOfBuild(b);
      pl.role = role; pl.target = role === 'support' ? 'focus' : 'nearest'; pl.rules = (DEFAULT_RULES[role] || []).map(x => ({ ...x }));
      pl.ability = b.jump && role !== 'sniper' && role !== 'support' ? 'dfa' : DEFAULT_ABILITY[role];
      if (i === podI && b.equip.includes('pod')) { pl.podDrop = true; pl.delay = 30; }
      return pl;
    });
  }
  // Give each mech an objective and a drop hex (used for the computer side and the Auto-deploy button).
  function autoDeploy(map, side, drop, seed) {
    const r = mulberry32((seed ^ 0xa511e9b3) >>> 0);
    const near = side === 0 ? ['A', 'B'] : ['D', 'E']; // north one first
    const used = new Set(); let k = 0;
    const order = drop.map((p, i) => i).sort((a, b) => CHASSIS[drop[b].design].tons - CHASSIS[drop[a].design].tons);
    for (const i of order) {
      const p = drop[i]; let zi, obj;
      const back = p.role === 'sniper' || p.role === 'support';
      const m = k++ % 3;
      if (m === 0) { zi = 1; obj = back ? [{ t: 'take', p: 'C' }, { t: 'defend', p: 'C' }] : [{ t: 'take', p: 'C' }, { t: 'hunt' }]; }
      else if (m === 1) { zi = 0; obj = [{ t: 'take', p: near[0] }, { t: 'take', p: 'C' }]; }
      else { zi = 2; obj = [{ t: 'take', p: near[1] }, { t: 'take', p: 'C' }]; }
      if (p.podDrop) { // a pod comes down near the relay, on our side of it, half a minute in
        const c = map.pois.find(q => q.id === 'C').hex, cc = c % COLS;
        const spots = disc(c, 5).filter(h => { const d = hdist(h, c), t = map.terr[h]; return d >= 3 && !used.has(h) && t !== T.BLDG && t !== T.DEEP && t !== T.MARSH && (side === 0 ? h % COLS <= cc - 2 : h % COLS >= cc + 2); });
        if (spots.length) { p.obj = [{ t: 'take', p: 'C' }, { t: 'hunt' }]; p.hex = spots[Math.floor(r() * spots.length)]; used.add(p.hex); continue; }
        p.podDrop = false; p.delay = 0;
      }
      p.obj = obj;
      const z = map.zones[side][zi], goal = map.pois.find(q => q.id === obj[0].p).hex;
      const free = z.hexes.filter(h => !used.has(h) && TERR[map.terr[h]].cost < 3);
      free.sort((a, b) => (hdist(a, goal) + (back ? 3 : 0) * (side === 0 ? -(a % COLS) : (a % COLS)) * 0.2) - (hdist(b, goal) + (back ? 3 : 0) * (side === 0 ? -(b % COLS) : (b % COLS)) * 0.2));
      const h = free[Math.min(free.length - 1, Math.floor(r() * 3))];
      p.hex = h; used.add(h);
    }
    if (drop.length >= 3 && map.resources && map.resources.length) { const li = order[order.length - 1]; drop[li].obj = [{ t: 'secure' }, { t: 'take', p: 'C' }]; }
    if (drop.length >= 4 && (map.neutrals || []).some(n => n.type === 'convoy')) { const li = order[order.length - 2]; drop[li].obj = [{ t: 'raid' }, { t: 'take', p: 'C' }]; } // the second lightest goes for their trucks
    return drop;
  }

  function autoReq(seed, hasGarrison) { // what the computer side spends its requisition on
    const r = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
    const bribe = hasGarrison ? [0, 0, 0, 150, 150, 300][Math.floor(r() * 6)] : 0;
    return { bribe, ship: REQ_BUDGET - bribe >= 150 && r() < 0.5 ? 'large' : 'small' };
  }
  // ================================================================ radio
  const RADIO = {
    start: ['{cs}, boots down. Weapons hot.', 'Good drop. Moving on the objective.', '{cs} here. I have the lead.', 'All units, move out. Watch the tree lines.', 'Reactor\'s green. Moving up.'],
    contact: ['Contact! {t}, {n} hexes out.', 'Eyes on a {t}.', 'Enemy {t} sighted.', 'I\'ve got movement. {t}.'],
    kill: ['Splash one! {t} is down.', '{t} is scrap. Next.', 'Got them! Target down.', 'That\'s one less {t}.', 'Scratch one {t}.'],
    lostArm: ['I\'ve lost my {loc}!', '{loc} is gone. Still fighting.', 'They took my {loc}! Rerouting.'],
    lostLeg: ['Leg actuator gone! I\'m limping.', 'I can barely walk, {loc} is shot!'],
    lostTorso: ['{loc} breached! Armour\'s paper.', 'Taking heavy fire, {loc} is open!'],
    shutdown: ['Heat critical, I\'m shutting down!', 'Reactor shutdown! Cover me!', 'Too hot! Too hot! Systems offline.'],
    restart: ['Systems back online.', 'Restart complete. Back in it.'],
    eject: ['Punching out!', 'Ejecting! Ejecting!', 'She\'s gone. Pulling the handle!'],
    ejectHead: ['Cockpit hit! Med team, mark my pod!'],
    cookoff: ['Ammo cook-off! Dumping the bin!', 'Ammo\'s going up!'],
    alpha: ['Alpha strike. Everything I\'ve got!', 'Firing everything!'],
    mark: ['Target marked. Light it up.', 'Painting the target. All guns on my mark.'],
    flush: ['Flushing coolant!', 'Dumping heat. Back in the fight.'],
    patch: ['Hold still, patching you up.', 'Field repair going in.'],
    called: ['Lining up on the centre torso.', 'Called shot. Hold still.'],
    brace: ['Bracing! Taking hits!', 'Locking down armour.'],
    dfa: ['Jump jets! Coming down on them!', 'Death from above!'],
    second: ['Venting everything. One more go.', 'Patch kits deployed, I\'m back up.'],
    fallback: ['Falling back, armour\'s gone.', 'Breaking line of sight.', 'I need a breather, backing off.'],
    protect: ['Covering you, {a}!', '{a}, I\'ve got your back.', 'Moving to {a}. Hang on.'],
    hunt: ['Their {t} is cold. Go go go!', 'Shut-down target. Take it!'],
    flank: ['Their back is open. Flanking.', 'Going round behind the {t}.'],
    jury: ['Crew patch held! Still in one piece.', 'Old Dace\'s welds are holding.'],
    art: ['Artillery inbound! Danger close!', 'Fire mission on the way. Heads down.'],
    capture: ['{p} is ours.', 'Secured {p}.', '{p} taken. Holding.'],
    lost: ['We\'ve lost {p}!', 'They\'ve taken {p}.'],
    smoke: ['Popping smoke!', 'Shroud out. Move under it!', 'Smoke on the way.'],
    collapse: ['Building\'s coming down!', 'There goes the cover.', 'Watch the masonry!'],
    fire: ['The woods are burning!', 'Fire\'s spreading. Stay out of the trees.'],
    hill: ['On the high ground. I can see everything.', 'Hilltop\'s mine. Good view.'],
    pod: ['Pod down! {cs} on the ground.', 'Hard landing. I\'m in.', '{cs}, feet dry behind their line.'],
    lucky: ['That should have killed me.', 'Still here. Don\'t ask how.'],
    hothead: ['Fall back? Not a chance.', 'I\'m staying in. Log it.'],
    cautious: ['This is going badly. Pulling back.', 'Too hot for me. Backing off.'],
    grudge: ['That {t} is mine.', 'You. {t}. I saw that.'],
    glory: ['That {t} is finished. It\'s my kill!', 'Crippled {t}! Going for it.'],
    insub: ['Plan\'s wrong. Doing it my way.', 'Negative on that order.'],
    tag: ['{p} tagged for pickup.', 'Marked the {p} for the salvage ship.'],
    load: ['{p} loaded. Heading for the drop zone.', 'Got the {p}. I\'m heavy; cover me.'],
    bank: ['{p} delivered. That one\'s ours.', 'Cargo\'s aboard. {p} banked.'],
    stolen: ['Finders keepers. {p} is ours now.', 'Nice of you to leave the {p} lying about.'],
    deliver: ['Supplies are in at the depot.', 'Convoy made it. Good.'],
    scrapIn: ['Well, well. Somebody left a war on. Let\'s shop.', 'Scrappers on the field. Don\'t mind us.'],
    scrapOut: ['Too rich for us. We\'re gone.', 'That\'s enough holes for one day. Pulling out.'],
    gNone: ['This is the Relay garrison. Stay outside our perimeter and nobody gets hurt.'],
    gPass: ['Garrison here. {s} paid the toll. {s} may pass.'],
    gAlly: ['Garrison here. {s} has our contract. Anyone else: you are targets.'],
    gAngry: ['{s}, you were warned. Garrison, open fire!', 'Perimeter breach by {s}. Weapons free!'],
    win: ['Field is ours. Good work, everyone.', 'That\'s the job. Bring them home.'],
    lose: ['We\'re done here. Fall back to the dropship!', 'Mission failed. Get out while you can.'],
  };

  // ================================================================ simulate
  function simulate(input) {
    const seed = input.seed >>> 0, r = mulberry32(seed);
    const map = input.map || makeMap(seed);
    const elev = map.elev, terr = Uint8Array.from(map.terr), bh = map.bh, wind = map.wind;
    const events = []; let tick = 0;
    const ev = (type, o) => { o = o || {}; o.type = type; o.tick = tick; events.push(o); return o; };
    const smoke = new Float32Array(NH), fire = new Int16Array(NH), occ = new Int16Array(NH);
    const smokeFrames = [], scoreFrames = [[0, 0]];
    const score = [0, 0];
    const pois = map.pois.map(p => ({ ...p, owner: -1, prog: 0 }));
    const poiBy = {}; pois.forEach(p => { poiBy[p.id] = p; });

    // ---------------- units
    const units = [];
    const isMech = u => u.kind === 'mech';
    const canJump = u => isMech(u) && u.d.jump && u.hp[LI.LL] > 0 && u.hp[LI.RL] > 0; // jump jets need both legs to land on
    function freeNear(h, u) { // nearest passable, unoccupied hex
      for (let rad = 0; rad < 8; rad++) for (const c of disc(h, rad)) if (hdist(c, h) === rad && !occ[c] && passable(u, c)) return c;
      return h;
    }
    function passable(u, h) {
      if (u.fly) return true;
      const t = terr[h]; if (t === T.BLDG) return false;
      if (t === T.DEEP && (u.cls === 'Light' || !isMech(u))) return false;
      if (t === T.MARSH && !isMech(u)) return false; // tracks sink
      return true;
    }
    // ---------------- buildings come down
    const bid = map.bid || null, blds = map.blds || [], bldHp = blds.map(b => b.hp);
    // heavy mechs can walk through a one-storey building, assault mechs through two storeys
    const canRam = (u, h) => bid && terr[h] === T.BLDG && bid[h] > 0 && isMech(u) && !u.fly && bh[h] <= (u.cls === 'Assault' ? 2 : u.cls === 'Heavy' ? 1 : 0);
    function collapse(k, by) {
      const b = blds[k]; if (!b || bldHp[k] === -1e9) return;
      bldHp[k] = -1e9;
      for (const h of b.hexes) if (terr[h] === T.BLDG) { terr[h] = T.RUBBLE; addSmoke(h, 0.8 + 0.3 * b.ht); }
      ev('collapse', { b: k, hex: b.hexes[0], ht: b.ht, by: by ? by.id : -1 });
      const near = units.find(o => o.alive && o.pilot && hdist(lhex(o), b.hexes[0]) < 8); if (near && !collapse.said) { collapse.said = true; say(near, 'collapse'); }
      if (b.ht >= 3) for (const u of units) { // falling masonry
        if (!u.alive || u.fly || u === by) continue; const uh = lhex(u);
        if (b.hexes.some(h => hdist(h, uh) === 1)) applyDamage(u, isMech(u) ? (r() < 0.5 ? 'LL' : 'RL') : null, 4 * b.ht, null, { noMod: true });
      }
    }
    function hitBld(h, dmg) { if (!bid || terr[h] !== T.BLDG) return; const k = bid[h] - 1; if (k < 0) return; bldHp[k] -= dmg; if (bldHp[k] <= 0) collapse(k, null); }
    function bldBeside(h) { for (let i = 0; i < 6; i++) { const n = NBR[h * 6 + (i + tick) % 6]; if (n >= 0 && terr[n] === T.BLDG) return n; } return -1; }
    function addMech(si, f, plan, i) {
        const d = specOf(plan);
        const hpMax = d.frac.map(fr => Math.max(4, Math.round(d.armor * ARMOR_MUL * fr)));
        const eq = {}; for (const e of d.equip) eq[e] = true;
        if (eq.cockpit) hpMax[0] = Math.round(hpMax[0] * 1.6);
        const rearMax = [1, 2, 3].map(k => { const sp = rearSplit(hpMax[k], d.rear); hpMax[k] = sp.front; return sp.rear; });
        const pilot = Object.assign({ callsign: 'Pilot ' + (i + 1), surname: '', gun: 3, pil: 3, nerve: 3, tech: 3, tac: 3, traits: [] }, plan.pilot || {});
        const tr = {}; for (const t of pilot.traits || []) tr[t] = true;
        if (tr.injury) pilot.pil = Math.max(1, pilot.pil - 1);
        if (tr.drinker && r() < 0.35) { pilot.gun = Math.max(1, pilot.gun - 1); pilot.rough = true; }
        const delay = plan.enterAt ? Math.round(plan.enterAt / DT) : eq.pod && plan.podDrop ? Math.max(1, Math.round((plan.delay || 0) / DT)) : 0;
        units.push({
          id: units.length, side: si, kind: 'mech', faction: f.id, design: plan.design, d, plan, cls: d.cls, name: d.name, eq, tr,
          pilot, enterTick: delay, pending: delay > 0, podDrop: !!eq.pod && plan.podDrop,
          shield: eq.deflector ? 60 : 0, shieldHit: -99, amsAmmo: eq.ams ? 40 : 0, smokeCh: eq.smokel ? 2 : 0, revealT: -99, jumpSick: -99, luckUsed: false,
          hex: plan.hex, next: -1, prog: 0, moving: false, path: [], goal: -1, facing: si === 0 ? 0 : 3, turnAt: 0, wait: 0, stepDur: 1, jumping: false,
          spd: d.speed, h: d.h, size: d.size, hpMax, hp: hpMax.slice(), rearMax, rearHp: rearMax.slice(), alive: delay === 0, heat: 0, shut: 0, thr: (f.id === 'ash' ? 120 : 100) + (tr.ice ? 10 : 0),
          weps: d.weapons.map(([wid, loc]) => ({ wid, w: WEAPONS[wid], loc, cd: r() * 1.5, ammo: WEAPONS[wid].ammo || Infinity, dead: false, charging: -1 })),
          target: null, mode: null, ability: plan.ability, abilityUsed: false, braceT: 0, calledT: 0, flushT: 0, markT: 0, markSide: -1, juryUsed: false, jumpCd: 0,
          obj: (plan.obj && plan.obj.length ? plan.obj : [{ t: 'hunt' }]).map(o => ({ ...o })), oi: 0,
          radioCd: 0, hitTick: -999, threat: null, said: {}, stats: { dealt: 0, taken: 0, kills: 0, shots: 0, hits: 0, caps: 0 }, downTick: -1, losT: null,
        });
        const nu = units[units.length - 1];
        if (plan.hpFrac) for (let k = 1; k <= 3; k++) nu.rearHp[k - 1] = Math.round(nu.rearMax[k - 1] * clamp(plan.hpFrac[k], 0, 1));
        if (plan.hpFrac) for (let k = 0; k < 8; k++) { nu.hp[k] = Math.round(nu.hpMax[k] * clamp(plan.hpFrac[k], 0, 1)); if (nu.hp[k] <= 0) { nu.hp[k] = 0; for (const w of nu.weps) if (w.loc === LOCS[k] || (k === LI.LT && w.loc === 'LA') || (k === LI.RT && w.loc === 'RA')) w.dead = true; } }
        if (plan.hpFrac) { if (nu.hp[LI.LT] <= 0) nu.hp[LI.LA] = 0; if (nu.hp[LI.RT] <= 0) nu.hp[LI.RA] = 0; nu.hp[LI.H] = Math.max(1, nu.hp[LI.H]); nu.hp[LI.CT] = Math.max(1, nu.hp[LI.CT]); }
        return nu;
    }
    function mkUnit(si, f, kind, extra) {
        const u = Object.assign({
          id: units.length, side: si, kind, faction: f.id, design: kind, alive: true, hex: -1, next: -1, prog: 0, moving: false, path: [], goal: -1,
          facing: si === 0 ? 0 : 3, turnAt: 0, wait: 0, stepDur: 1, heat: 0, shut: 0, thr: 100, target: null, weps: [], radioCd: 0, cls: 'Support', eq: {}, tr: {}, shield: 0, revealT: -99,
          stats: { dealt: 0, taken: 0, kills: 0, shots: 0, hits: 0, caps: 0 }, downTick: -1, pilot: null, plan: null, mode: null, hitTick: -999, said: {}, obj: [{ t: 'hunt' }], oi: 0, losT: null,
        }, extra);
        units.push(u); return u;
    }
    const gun = id => ({ wid: id, w: WEAPONS[id], loc: 'CT', cd: r() * 2, ammo: Infinity, dead: false, charging: -1 });
    input.sides.forEach((side, si) => {
      const f = facOf(side.faction);
      side.drop.forEach((plan, i) => addMech(si, f, plan, i));
      const mk = (kind, extra) => mkUnit(si, f, kind, extra);
      if (f.id === 'dir') mk('recon', { hp: 22, hpMaxS: 22, spd: 1.6, fly: true, size: 0.22, h: 6, name: 'Recon drone' });
      if (f.id === 'holds') for (let k = 0; k < 2; k++) mk('tank', { hp: 110, hpMaxS: 110, spd: 0.7, size: 0.34, h: 1, name: 'Militia tank', weps: [gun('tankgun')] });
      if (f.id === 'unb') for (let k = 0; k < 3; k++) mk('drone', { hp: 9, hpMaxS: 9, spd: 1.7, fly: true, size: 0.2, h: 5, name: 'Combat drone', weps: [gun('dzap')] });
    });
    // ---------------- neutral forces: 2 = the Foundry (hostile to all), 3 = Scrappers (hostile to all), 4 = a garrison (neutral until provoked or paid)
    const garr = { post: -1, ally: -1, pass: -1, angry: [false, false], lead: null, deal: null };
    const WX = Object.assign({ sight: 1, cool: 1, mud: 1, fire: 1, acc: 1, far: 1, speed: 1, laser: 1, arc: 0, scatter: 0, reach: 0, farD: 8, beam: 1 }, WEATHER[map.weather || 'clear']);
    {
      const FF = { id: 'foundry' }, SF = { id: 'scrap' }, GF = { id: 'garrison' }, CF = { id: 'civil' };
      const np = makeHall('ash', (seed ^ 0x2545f491) >>> 0, 6);
      for (const n of map.neutrals || []) {
        if (n.type === 'turret') mkUnit(2, FF, 'turret', { hp: n.hp || 420, hpMaxS: n.hp || 420, spd: 0, size: 0.42, h: 2, name: 'Auto-turret', fixed: true, hex: n.hex, weps: [gun('tlaser'), gun('tcannon')] });
        else if (n.type === 'nest') {
          const nest = mkUnit(2, FF, 'nest', { hp: n.hp || 400, hpMaxS: n.hp || 400, spd: 0, size: 0.5, h: 1, name: 'Drone nest', fixed: true, hex: n.hex });
          for (let k = 0; k < 3; k++) mkUnit(2, FF, 'fdrone', { hp: 45, hpMaxS: 45, spd: 1.5, fly: true, size: 0.2, h: 5, name: 'Hunter drone', hex: n.hex, home: n.hex, nest: nest.id, patrolI: k * 2, weps: [gun('fzap')] });
        } else if (n.type === 'gmech') {
          const pl = defaultPlan('harrow', Object.assign(np[0], { traits: [] }), 'garrison'); pl.hex = n.hex; pl.obj = [{ t: 'defend', p: 'C' }];
          const u = addMech(4, GF, pl, 0); u.name = 'Garrison Harrow'; u.post = poiBy.C.hex; garr.post = u.post; garr.lead = u; u.facing = 3;
        } else if (n.type === 'gtank') mkUnit(4, GF, 'tank', { hp: 110, hpMaxS: 110, spd: 0.6, size: 0.34, h: 1, name: 'Garrison tank', hex: n.hex, post: poiBy.C.hex, weps: [gun('tankgun')] });
        else if (n.type === 'convoy') { for (let k = 0; k < (n.n || 3); k++) mkUnit(5, CF, 'truck', { hp: CONVOY.hp, hpMaxS: CONVOY.hp, spd: CONVOY.spd, size: 0.3, h: 1, name: 'Supply truck', hex: n.hex, convoy: n.side, via: poiBy[n.via] ? poiBy[n.via].hex : -1, dest: n.to, goAt: Math.round((n.at + k * 4) / DT), leg: 0, facing: n.side === 0 ? 0 : 3 }); }
        else if (n.type === 'scrap') for (let k = 0; k < (n.n || 2); k++) {
          const pl = defaultPlan(k % 2 ? 'harrow' : 'jackal', np[1 + k], 'scrap'); pl.hex = n.hex; pl.obj = [{ t: 'loot' }]; pl.target = 'weakest'; pl.enterAt = n.at + k * 3; pl.rules = [];
          const u = addMech(3, SF, pl, k); u.name = 'Scrapper ' + u.d.name; u.entryHex = n.hex; u.enterKind = 'edge'; u.facing = n.hex < NH / 2 ? 5 : 1;
          u.hp = u.hp.map(v => Math.round(v * 0.7)); u.hpMax = u.hp.slice();
        }
      }
      const b0 = +input.sides[0].bribe || 0, b1 = +input.sides[1].bribe || 0;
      if (garr.lead && b0 !== b1) { const w = b0 > b1 ? 0 : 1, lv = Math.max(b0, b1); if (lv >= 300) { garr.ally = w; garr.angry[1 - w] = true; garr.deal = { side: w, level: 'ally' }; } else if (lv >= 150) { garr.pass = w; garr.deal = { side: w, level: 'pass' }; } }
    }
    const FALLY = input.foundryAlly == null ? -1 : input.foundryAlly;
    function hostile(a, b) {
      const x = a.side, y = b.side; if (x === y) return false;
      if (y === 5) return x < 2 && b.convoy === 1 - x && a.obj && a.obj[a.oi] && a.obj[a.oi].t === 'raid'; // only a raider shoots trucks, and only the other side's
      if (x === 5) return false;
      if (FALLY >= 0 && ((x === 2 && y === FALLY) || (y === 2 && x === FALLY))) return false; // Foundry turrets and drones fight alongside a Foundry company
      if (x === 4 || y === 4) { const o = x === 4 ? y : x; return o >= 2 ? true : garr.angry[o]; }
      return true;
    }
    // ---------------- resources
    const res = (map.resources || []).map(x => Object.assign({}, x, { owner: -1, prog: 0, gone: false, carried: -1, banked: -1, load: 0, steal: 0 }));
    const banked = [0, 0];
    const extractHex = sd => map.zones[sd][1].hexes[Math.floor(map.zones[sd][1].hexes.length / 2)];
    const cargoCap = u => Math.floor(u.d.tons / 3);
    function addRes(o) { const x = Object.assign({ id: res.length, owner: -1, prog: 0, gone: false, carried: -1, banked: -1, load: 0, steal: 0 }, o); res.push(x); ev('res', { res: x.id, kind: x.kind, name: x.name, hex: x.hex, value: x.value, wt: x.wt }); return x; }
    function nextResource(u) {
      const uh = lhex(u); let best = null, bd = 1e9;
      for (const x of res) {
        if (x.gone || x.banked >= 0 || x.carried >= 0) continue;
        if (u.side < 2 && x.owner === u.side && !(u.eq.cargo && x.wt <= cargoCap(u))) continue;
        const d = hdist(uh, x.hex); if (d < bd) { bd = d; best = x; }
      }
      return best;
    }
    function resStep() { // once a second
      for (const x of res) {
        if (x.gone || x.banked >= 0) continue;
        if (x.carried >= 0) {
          const c = units[x.carried]; x.hex = lhex(c);
          if (hdist(x.hex, extractHex(c.side)) <= 1) { x.banked = c.side; banked[c.side] += x.value; c.cargo = null; x.carried = -1; ev('bank', { res: x.id, side: c.side, u: c.id }); c.radioCd = 0; say(c, 'bank', { p: x.name }, true); }
          continue;
        }
        const cnt = [0, 0]; let scr = null, loader = null;
        for (const u of units) {
          if (!u.alive || !isMech(u) || hdist(lhex(u), x.hex) > 1) continue;
          if (u.side < 2) { cnt[u.side]++; if (u.eq.cargo && !u.cargo && !u.moving && x.wt <= cargoCap(u) && u.obj[u.oi].t === 'secure' && !loader) loader = u; }
          else if (u.side === 3) scr = u;
        }
        const sd = cnt[0] && !cnt[1] ? 0 : cnt[1] && !cnt[0] ? 1 : -1;
        if (sd >= 0 && x.owner !== sd) { if (++x.prog >= 5) { x.owner = sd; x.prog = 0; ev('tag', { res: x.id, side: sd }); const u = units.find(o => o.alive && o.side === sd && o.pilot && hdist(lhex(o), x.hex) <= 1); if (u) say(u, 'tag', { p: x.name }); } } else if (sd < 0) x.prog = 0;
        if (loader && sd === loader.side) { if (++x.load >= 8) { x.carried = loader.id; loader.cargo = x; x.owner = loader.side; ev('load', { res: x.id, u: loader.id }); loader.radioCd = 0; say(loader, 'load', { p: x.name }, true); } } else x.load = 0;
        if (scr && !cnt[0] && !cnt[1]) { if (++x.steal >= 8) { x.gone = true; ev('stolen', { res: x.id, u: scr.id }); scr.radioCd = 0; say(scr, 'stolen', { p: x.name }, true); scr.loot = (scr.loot || 0) + 1; if (scr.loot >= 2) scr.fleeing = true; } } else x.steal = 0;
      }
      // the garrison's perimeter
      if (garr.lead && units.some(u => u.alive && u.side === 4)) for (const u of units) {
        if (!u.alive || u.side > 1 || !isMech(u) || garr.angry[u.side] || garr.ally === u.side || garr.pass === u.side) continue;
        if (hdist(lhex(u), garr.post) <= 5) { garr.angry[u.side] = true; ev('garrison', { k: 'angry', side: u.side }); const g = units.find(o => o.alive && o.side === 4 && o.pilot); if (g) { g.radioCd = 0; say(g, 'gAngry', { s: facOf(sideFaction[u.side]).short }, true); } }
      }
    }
    // place: drop scatter by wind, then support beside the first mech
    function landUnit(u, pod) {
      let h = u.hex;
      // scatter: worse in wind and from a pod, better with a good tactician; a Pathfinder lands on the mark
      const pScatter = u.tr.pathfinder ? 0 : (0.12 + 0.13 * wind.str + WX.scatter + (pod ? 0.45 : 0)) * (1.3 - 0.1 * u.pilot.tac);
      if (r() < pScatter) {
        const rad = (wind.str >= 3 && r() < 0.5 ? 2 : 1) + (pod ? 1 : 0);
        const opts = disc(h, rad).filter(c => c !== h && !occ[c] && passable(u, c));
        if (opts.length) { const to = pick(r, opts); ev('scatter', { u: u.id, from: h, to }); h = to; }
      }
      h = freeNear(h, u); u.hex = h; occ[h] = u.id + 1;
      if (pod) {
        u.alive = true; u.pending = false; ev('podland', { u: u.id, hex: h, size: u.size });
        for (const o of units) if (o.alive && o !== u && !o.fly && hdist(lhex(o), h) <= 1) applyDamage(o, isMech(o) ? 'LL' : null, 6, u, { noMod: true });
        u.radioCd = 0; say(u, 'pod', null, true);
      }
    }
    for (const u of units) {
      if (!isMech(u)) continue;
      if (u.side > 1) { if (!u.pending) { u.hex = freeNear(u.hex, u); occ[u.hex] = u.id + 1; } continue; }
      if (u.hex < 0 || u.hex >= NH) u.hex = map.zones[u.side][1].hexes[0];
      if (u.pending) continue; // drop pods arrive later
      landUnit(u, false);
    }
    for (const u of units) {
      if (isMech(u)) continue;
      if (u.side > 1) { if (!u.fly) { u.hex = freeNear(u.hex, u); occ[u.hex] = u.id + 1; } continue; }
      const lead = units.find(o => o.side === u.side && isMech(o) && !o.pending);
      const base = lead ? lead.hex : map.zones[u.side][1].hexes[0];
      u.hex = u.fly ? base : freeNear(base, u); if (!u.fly) occ[u.hex] = u.id + 1;
    }
    const sideFaction = input.sides.map(s => s.faction);
    const N = units.length;
    const NS = 6; // 5 = civilian trucks
    const vis = Array.from({ length: NS }, () => new Uint8Array(N));    // vis[side][unit]: 1 = that side can see it
    const seenBy = Array.from({ length: NS }, () => new Uint8Array(N)); // how many of that side's units see it
    const known = Array.from({ length: NS }, () => new Int32Array(N).fill(-1)); // last seen hex
    const sidePresent = Array.from({ length: NS }, (_, k) => units.some(u => u.side === k));
    const projectiles = [];

    // ---------------- helpers
    const lhex = u => (u.moving && u.prog >= 0.5 ? u.next : u.hex);
    const hpFrac = u => (isMech(u) ? u.hp.reduce((a, b) => a + b, 0) / u.hpMax.reduce((a, b) => a + b, 0) : u.hp / u.hpMaxS);
    const groundTop = h => elev[h] + (terr[h] === T.BLDG ? bh[h] : (TERR[terr[h]].hard || 0));
    const tname = u => u.name;
    function say(u, key, vars, force) {
      if (!u.pilot) return;
      if (u.radioCd > tick && !force) return;
      const pool = RADIO[key]; if (!pool) return;
      let text = pick(r, pool);
      vars = Object.assign({ cs: u.pilot.callsign }, vars || {});
      text = text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
      u.radioCd = tick + 24;
      ev('radio', { u: u.id, side: u.side, text, who: u.pilot.callsign });
    }

    // ---------------- line of sight (3D)
    // from hex a at height za, to a target on hex b whose body spans zb0..zb1. laser: smoke counts double.
    function los(a, za, b, zb0, zb1, laser) {
      const res = { ok: true, obs: 0, hull: false };
      if (a === b) return res;
      const line = hline(a, b), n = line.length;
      const zWaist = zb0 + (zb1 - zb0) * 0.45;
      for (let k = 0; k < n - 1; k++) {
        const h = line[k]; if (h < 0) continue;
        const t = (k + 1) / n;
        const zTop = za + (zb1 - za) * t, zLow = za + (zWaist - za) * t;
        const gt = groundTop(h);
        if (gt >= zTop) { res.ok = false; return res; }
        if (gt >= zLow && k >= n - 3) res.hull = true; // cover close to the target hides its legs
        const tr = TERR[terr[h]];
        if (tr.soft && elev[h] + tr.soft >= zTop) res.obs += tr.dens;
        const sm = smoke[h]; if (sm > 0.25 && elev[h] + 4 >= zTop) res.obs += Math.min(1.5, sm) * (laser ? 2 : 1);
        if (fire[h] > 0 && elev[h] + 3 >= zTop) res.obs += 0.5;
        if (res.obs >= 3) { res.ok = false; return res; }
      }
      // the target's own hex: standing in woods, rocks, water or smoke
      const tb = TERR[terr[b]];
      if (tb.soft) res.obs += tb.dens * 0.67;
      if (tb.cover) res.hull = true;
      if (smoke[b] > 0.25) res.obs += Math.min(1.5, smoke[b]) * (laser ? 2 : 1) * 0.67;
      const sa = smoke[a]; if (sa > 0.25) res.obs += Math.min(1.5, sa) * (laser ? 2 : 1) * 0.67;
      if (res.obs >= 3) res.ok = false;
      return res;
    }
    const eyeZ = u => elev[lhex(u)] + u.h * 0.95;
    function losUnits(u, t, mountFrac, laser) {
      const a = lhex(u), b = lhex(t);
      const za = u.fly ? elev[a] + u.h : elev[a] + u.h * (mountFrac || 0.95);
      const zb0 = t.fly ? elev[b] + t.h - 0.5 : elev[b], zb1 = t.fly ? elev[b] + t.h : elev[b] + t.h;
      return los(a, za, b, zb0, zb1, laser);
    }
    function updateVision() {
      for (let s = 0; s < NS; s++) {
        if (!sidePresent[s] || (tick + s * 2) % 4) continue; // each side refreshes once a second, staggered
        const v = vis[s]; v.fill(0); seenBy[s].fill(0);
        for (const e of units) {
          if (!e.alive || e.side === s) continue;
          const eh = lhex(e);
          for (const p of pois) if (p.kind === 'relay' && p.owner === s && hdist(p.hex, eh) <= 10) { v[e.id] = 1; }
          for (const u of units) {
            if (!u.alive || u.side !== s) continue;
            const d = hdist(lhex(u), eh);
            let sight = SIGHT * WX.sight + (u.kind === 'recon' ? 4 : 0) + (u.tr.eagle ? 5 : 0) + (u.pilot ? u.pilot.tac - 3 : 0);
            if (e.eq.stealth && tick - e.revealT > 12) sight *= 0.6;
            if (WX.night && tick - e.revealT <= 12) sight = Math.max(sight, SIGHT); // muzzle flash in the dark
            if (e.side === 2 && tick - e.revealT > 24) sight = Math.min(sight, e.fixed ? 11 : 13); // Foundry machines lie low until they fire
            if (d > sight || (s > 1 && d > 15)) continue;
            if (d <= 1 || losUnits(u, e).ok) { v[e.id] = 1; seenBy[s][e.id]++; }
          }
          if (v[e.id]) {
            if (s < 2 && e.side < 2 && known[s][e.id] < 0 && isMech(e)) { // first sighting
              const spot = units.find(u => u.alive && u.side === s && u.pilot && hdist(lhex(u), eh) <= SIGHT);
              if (spot && !spot.said.contact) { spot.said.contact = 1; say(spot, 'contact', { t: tname(e), n: hdist(lhex(spot), eh) }); }
            }
            known[s][e.id] = eh;
          }
        }
      }
    }

    // ---------------- pathfinding
    function stepCost(u, a, b) {
      if (u.fly) return 1;
      const t = terr[b];
      let c;
      if (!passable(u, b)) { if (canRam(u, b)) c = 3.5 + bh[b]; else return Infinity; }
      else c = TERR[t].cost;
      if (t === T.HWOOD) c = u.cls === 'Assault' ? 1.8 : u.cls === 'Light' ? 2.0 : 2.5;
      if (t === T.MARSH) c = u.cls === 'Assault' ? 3.4 : u.cls === 'Heavy' ? 2.8 : u.cls === 'Light' ? 1.7 : 2.2; // the heavier the mech, the deeper it sinks
      if (!isMech(u) && (t === T.SHALLOW || t === T.ROCKS || t === T.RUBBLE)) c *= 1.6;
      const de = elev[b] - elev[a];
      if (Math.abs(de) >= 2) { if (canJump(u) && Math.abs(de) <= 3) return 2.6; return Infinity; }
      c += de > 0 ? 0.6 * de : -0.2 * de;
      if (fire[b] > 0) c += 25;
      return c;
    }
    const gScore = new Float32Array(NH), cameFrom = new Int32Array(NH), stamp = new Int32Array(NH); let stampN = 0;
    function findPath(u, goal, avoid) {
      const start = u.moving ? u.next : u.hex;
      if (goal === start || goal < 0) return [];
      stampN++;
      const heap = [], hk = [];
      const push = (h, f) => { let i = heap.length; heap.push(h); hk.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= f) break; heap[i] = heap[p]; hk[i] = hk[p]; i = p; } heap[i] = h; hk[i] = f; };
      const pop = () => {
        const top = heap[0], lh = heap.pop(), lf = hk.pop();
        if (heap.length) { let i = 0; const n = heap.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= lf) break; heap[i] = heap[c]; hk[i] = hk[c]; i = c; } heap[i] = lh; hk[i] = lf; }
        return top;
      };
      gScore[start] = 0; stamp[start] = stampN; cameFrom[start] = -1; push(start, 0);
      let found = false, guard = 0;
      while (heap.length && guard++ < 6000) {
        const h = pop(); if (h === goal) { found = true; break; }
        const g = gScore[h];
        for (let d = 0; d < 6; d++) {
          const n = NBR[h * 6 + d]; if (n < 0) continue;
          let c = stepCost(u, h, n); if (c === Infinity) continue;
          if (avoid && occ[n] && occ[n] !== u.id + 1 && n !== goal) c += 6;
          const ng = g + c;
          if (stamp[n] !== stampN || ng < gScore[n]) { gScore[n] = ng; stamp[n] = stampN; cameFrom[n] = h; push(n, ng + hdist(n, goal) * 0.7); }
        }
      }
      if (!found) return [];
      const path = []; let h = goal; while (h !== start && h >= 0) { path.push(h); h = cameFrom[h]; }
      return path.reverse();
    }
    function setGoal(u, goal) {
      if (goal < 0) return;
      if (!u.fly && (occ[goal] && occ[goal] !== u.id + 1 || !passable(u, goal))) goal = freeNear(goal, u);
      if (goal === u.goal && (u.path.length || lhex(u) === goal) && tick % 20 !== u.id % 20) return;
      u.goal = goal; u.path = findPath(u, goal, true);
    }

    // ---------------- damage
    function locForHit(t, fromHex, hull, high, force) {
      if (force) return { loc: force, rear: false };
      const th = lhex(t);
      const rel = angNorm(Math.atan2(HXY[fromHex] - HXY[th], HXX[fromHex] - HXX[th]) - DIR_ANG[t.facing]);
      const a = Math.abs(rel); let table, rear = false;
      if (a < 50 * DEG) table = [2, 28, 15, 15, 13, 13, 7, 7];
      else if (a > 130 * DEG) { table = [0, 36, 22, 22, 4, 4, 6, 6]; rear = true; }
      else if (rel > 0) table = [2, 12, 4, 28, 2, 26, 4, 22];
      else table = [2, 12, 28, 4, 26, 2, 22, 4];
      table = table.slice();
      if (high) { table[0] *= 3; table[6] *= 0.4; table[7] *= 0.4; }
      if (hull) { table[6] = 0; table[7] = 0; }
      return { loc: LOCS[weighted(r, table)], rear };
    }
    function destroyLoc(t, loc, src) {
      t.hp[LI[loc]] = 0;
      for (const w of t.weps) if (w.loc === loc) w.dead = true;
      ev('loc', { u: t.id, loc });
      if (loc === 'H' || loc === 'CT') { unitDown(t, src, loc === 'H'); return; }
      if (loc === 'LT' && t.hp[LI.LA] > 0) destroyLoc(t, 'LA', src);
      if (loc === 'RT' && t.hp[LI.RA] > 0) destroyLoc(t, 'RA', src);
      if (!t.alive) return;
      if (loc === 'LA' || loc === 'RA') say(t, 'lostArm', { loc: LOC_NAME[loc] });
      else if (loc === 'LL' || loc === 'RL') say(t, 'lostLeg', { loc: LOC_NAME[loc] });
      else say(t, 'lostTorso', { loc: LOC_NAME[loc] });
      if (t.weps.some(w => w.loc === loc && w.w.ammo && w.ammo > 0 && w.w.kind !== 'smoke') && r() < 0.4) {
        ev('cookoff', { u: t.id }); say(t, 'cookoff', null, true);
        applyDamage(t, 'CT', t.eq.vents ? 2 : 10, src, { noMod: true });
      }
    }
    function unitDown(t, src, headshot) {
      if (!t.alive) return;
      t.alive = false; t.downTick = tick;
      const h = lhex(t);
      if (!t.fly) { if (occ[t.hex] === t.id + 1) occ[t.hex] = 0; if (t.next >= 0 && occ[t.next] === t.id + 1) occ[t.next] = 0; }
      t.hex = h; t.moving = false;
      ev('down', { u: t.id, hex: h, by: src ? src.id : -1, size: t.size });
      if (t.cargo) { const x = t.cargo; x.carried = -1; x.hex = h; x.owner = -1; t.cargo = null; ev('dropres', { res: x.id, hex: h }); }
      if (isMech(t)) addRes({ kind: 'wreck', name: 'Wreck of a ' + t.d.name, hex: h, value: Math.round(t.d.tons * 1.2), wt: Math.round(t.d.tons / 2) });
      if (t.kind === 'truck') { addRes({ kind: 'crate', name: 'Supply crate', hex: h, value: CONVOY.crate, wt: 5 }); if (src && src.side < 2) { score[src.side] = Math.max(0, score[src.side] - CONVOY.fine); ev('fine', { side: src.side, hex: h, n: CONVOY.fine }); } }
      if (t.kind === 'nest') { addRes({ kind: 'core', name: 'Foundry data core', hex: h, value: 150, wt: 2 }); for (const o of units) if (o.alive && o.nest === t.id) unitDown(o, src, false); }
      if (src && src.side !== t.side) {
        src.stats.kills++;
        if (src.side < 2) score[src.side] += t.side < 2 ? (isMech(t) ? Math.round(t.d.tons * KILL_MUL) : 0) : (t.kind === 'nest' ? 40 : t.kind === 'turret' ? 25 : isMech(t) ? 30 : t.kind === 'truck' ? 0 : 5);
        if (src.pilot) { src.radioCd = 0; say(src, 'kill', { t: tname(t) }); }
      }
      if (isMech(t)) {
        t.radioCd = 0; say(t, headshot ? 'ejectHead' : 'eject', null, true);
        const ang = r() * 6.28; ev('eject', { u: t.id, dx: Math.cos(ang) * 2.2, dy: Math.sin(ang) * 2.2 });
        if (TERR[terr[h]].burns && r() < 0.5) ignite(h);
      }
    }
    function applyDamage(t, locInfo, dmg, src, opts) {
      if (!t.alive) return;
      opts = opts || {};
      t.hitTick = tick; if (src && src.side !== t.side) t.threat = src;
      if (t.side === 4 && src && src.side < 2 && garr.ally !== src.side && !garr.angry[src.side]) { garr.angry[src.side] = true; if (garr.pass === src.side) garr.pass = -1; ev('garrison', { k: 'angry', side: src.side }); }
      if (!isMech(t)) {
        t.hp -= dmg; t.stats.taken += dmg; if (src) src.stats.dealt += dmg;
        ev('hit', { u: t.id, dmg });
        if (t.hp <= 0) unitDown(t, src, false);
        return;
      }
      let loc = typeof locInfo === 'string' ? locInfo : locInfo.loc;
      const rear = typeof locInfo === 'object' && locInfo.rear;
      if (!opts.noMod) {
        if (t.braceT > tick) dmg *= 0.5;
        if (rear && (loc === 'CT' || loc === 'LT' || loc === 'RT')) {
          const j = LI[loc] - 1;
          if (t.rearHp && t.hp[LI[loc]] > 0) {
            if (t.rearHp[j] > 0) { // the rear plate takes it first
              if (opts.cat) dmg *= ARMORS[t.d.armorType].mul[opts.cat] || 1;
              const ab = Math.min(t.rearHp[j], dmg); t.rearHp[j] -= ab; dmg -= ab; t.stats.taken += ab; if (src) src.stats.dealt += ab;
              if (t.shield > 0 || t.eq.deflector) t.shieldHit = tick;
              if (t.rearHp[j] <= 0) ev('rearbreach', { u: t.id, loc });
              if (dmg < 0.05) { ev('hit', { u: t.id, loc, dmg: Math.round(ab * 10) / 10, rear: true, plate: true }); return; }
              dmg *= REAR_THROUGH; opts = Object.assign({}, opts, { cat: null });
            } else dmg *= REAR_THROUGH;
          } else dmg *= 1.35;
        }
        if (opts.cat) dmg *= ARMORS[t.d.armorType].mul[opts.cat] || 1;
        if (t.shield > 0 && opts.front) { // deflector field soaks frontal hits
          const ab = Math.min(t.shield, dmg); t.shield -= ab; dmg -= ab; t.shieldHit = tick; t.stats.taken += 0;
          if (dmg < 0.05) { ev('shield', { u: t.id }); return; }
        }
        if (t.shield > 0 || t.eq.deflector) t.shieldHit = tick;
      }
      let guard = 0; while (t.hp[LI[loc]] <= 0 && guard++ < 4) loc = TRANSFER[loc];
      const i = LI[loc];
      t.hp[i] -= dmg; t.stats.taken += dmg; if (src) src.stats.dealt += dmg;
      ev('hit', { u: t.id, loc, dmg: Math.round(dmg * 10) / 10, rear });
      if (t.hp[i] <= 0) {
        if ((t.faction === 'holds' || t.faction === 'yard') && !t.juryUsed) { t.juryUsed = true; t.hp[i] = 1; ev('jury', { u: t.id, loc }); say(t, 'jury', null, true); return; }
        if ((loc === 'CT' || loc === 'H') && t.tr.lucky && !t.luckUsed) { t.luckUsed = true; t.hp[i] = 1; ev('lucky', { u: t.id }); t.radioCd = 0; say(t, 'lucky', null, true); return; }
        const over = -t.hp[i];
        destroyLoc(t, loc, src);
        if (t.alive && (i >= 4 ? LIMB_SHOCK : i >= 2 ? TORSO_SHOCK : 0) > 0) { // a limb torn off wrenches the torso section it hangs from
          const tl = TRANSFER[loc], ti = LI[tl];
          if (t.hp[ti] > 0) { ev('shock', { u: t.id, loc: tl }); applyDamage(t, tl, t.hpMax[ti] * (i >= 4 ? LIMB_SHOCK : TORSO_SHOCK), src, { noMod: true }); }
        }
        if (t.alive && over > 0.5 && loc !== 'CT') applyDamage(t, TRANSFER[loc], over, src, { noMod: true });
      }
    }

    // ---------------- fire and smoke
    function ignite(h) {
      const b = TERR[terr[h]].burns; if (!b || fire[h] > 0) return;
      fire[h] = b; ev('ignite', { hex: h });
      if (!ignite.said) { ignite.said = true; const u = units.find(o => o.alive && o.pilot && hdist(lhex(o), h) < 12); if (u) say(u, 'fire'); }
    }
    function addSmoke(h, amt) { if (h >= 0) smoke[h] = Math.min(3, smoke[h] + amt); }
    const smokeTmp = new Float32Array(NH);
    function envStep() { // once a second
      // fire: burn down, spread (mostly downwind), make smoke, hurt whoever stands in it
      for (let h = 0; h < NH; h++) {
        if (fire[h] <= 0) continue;
        fire[h]--; addSmoke(h, 0.45);
        if (fire[h] <= 0) { terr[h] = T.ASH; ev('burnout', { hex: h }); continue; }
        for (let d = 0; d < 6; d++) {
          const n = NBR[h * 6 + d]; if (n < 0 || !TERR[terr[n]].burns || fire[n] > 0) continue;
          const p = (0.012 + (d === wind.dir ? 0.045 * wind.str : (d + 3) % 6 === wind.dir ? 0 : 0.008 * wind.str)) * WX.fire;
          if (r() < p) ignite(n);
        }
      }
      for (const u of units) if (u.alive && !u.fly && fire[lhex(u)] > 0) { if (isMech(u)) u.heat += 8; applyDamage(u, isMech(u) ? (r() < 0.5 ? 'LL' : 'RL') : null, 1.5, null, { noMod: true }); }
      // smoke: thin out, drift with the wind, spread a little
      smokeTmp.fill(0);
      const drift = [0, 0.1, 0.2, 0.33][wind.str], keep = 0.965 - 0.008 * wind.str - (WX.fire < 1 ? 0.03 : 0);
      for (let h = 0; h < NH; h++) {
        const s = smoke[h]; if (s < 0.03) continue;
        const v = s * keep, spread = v * 0.06, dn = NBR[h * 6 + wind.dir];
        let stay = v - spread;
        if (dn >= 0) { smokeTmp[dn] += stay * drift; stay *= 1 - drift; } else stay *= 1 - drift;
        smokeTmp[h] += stay;
        for (let d = 0; d < 6; d++) { const n = NBR[h * 6 + d]; if (n >= 0) smokeTmp[n] += spread / 6; }
      }
      const fr = [];
      for (let h = 0; h < NH; h++) { smoke[h] = Math.min(3, smokeTmp[h]); if (smoke[h] > 0.12) fr.push(h, Math.round(smoke[h] * 20)); }
      smokeFrames.push(Uint16Array.from(fr));
    }

    // ---------------- points of interest and score
    function poiStep() { // once a second
      for (const p of pois) {
        // the side with clearly more tonnage on the point takes it; close to even means contested
        const tn = [0, 0];
        for (const u of units) if (u.alive && u.side < 2 && isMech(u) && hdist(lhex(u), p.hex) <= CAP_R) tn[u.side] += u.d.tons;
        if (p.hex === garr.post && units.some(u => u.alive && u.side === 4 && hdist(lhex(u), p.hex) <= 4)) { // the garrison holds its ground
          for (const sd of [0, 1]) if (garr.angry[sd]) tn[sd] = 0;
          if (garr.ally >= 0) tn[garr.ally] += 100;
        }
        if (tn[0] > tn[1] * 1.5) p.prog = Math.min(CAP_T, p.prog + (tn[0] >= 90 ? 2 : 1));
        else if (tn[1] > tn[0] * 1.5) p.prog = Math.max(-CAP_T, p.prog - (tn[1] >= 90 ? 2 : 1));
        const was = p.owner;
        if (p.prog >= CAP_T) p.owner = 0; else if (p.prog <= -CAP_T) p.owner = 1;
        else if ((p.owner === 0 && p.prog <= 0) || (p.owner === 1 && p.prog >= 0)) p.owner = -1;
        if (p.owner !== was) {
          ev('capture', { poi: p.id, owner: p.owner, was });
          if (p.owner >= 0) { const u = units.find(o => o.alive && o.side === p.owner && o.pilot && hdist(lhex(o), p.hex) <= CAP_R); if (u) { u.stats.caps++; say(u, 'capture', { p: p.name }, true); } }
          else if (was >= 0) { const u = units.find(o => o.alive && o.side === was && o.pilot); if (u) say(u, 'lost', { p: p.name }); }
        }
        if (p.owner >= 0) {
          score[p.owner] += p.worth;
          if (p.kind === 'depot') for (const u of units) { // field repairs at a depot you hold
            if (!u.alive || u.side !== p.owner || !isMech(u) || hdist(lhex(u), p.hex) > CAP_R) continue;
            let bi = -1, bv = 1; for (let i = 0; i < 8; i++) if (u.hp[i] > 0) { const f = u.hp[i] / u.hpMax[i]; if (f < bv) { bv = f; bi = i; } }
            if (bi >= 0 && bv < 1) u.hp[bi] = Math.min(u.hpMax[bi], u.hp[bi] + 1.5);
          }
        }
      }
      scoreFrames.push([score[0], score[1]]);
    }

    // ---------------- decisions
    function dpsOf(u) { return u.weps.reduce((s, w) => s + (w.dead ? 0 : w.w.dmg * w.w.n / w.w.cd), 0); }
    function liveWeps(u) { return u.weps.filter(w => !w.dead && w.ammo > 0 && w.w.kind !== 'smoke'); }
    const wxCap = (u, r_) => WX.reach && !liveWeps(u).some(w => w.w.arcing) ? Math.min(r_, WX.reach) : r_; // no point standing off further than the weather lets you aim
    function maxRange(u) { const l = liveWeps(u); return l.length ? wxCap(u, Math.max(...l.map(w => w.w.range))) : 1; }
    function prefRange(u) { return Math.max(1, wxCap(u, prefRange0(u) + 1) - 1); }
    function prefRange0(u) {
      const l = liveWeps(u); if (!l.length) return 1;
      const melee = l.some(w => w.w.kind === 'melee'), mo = Math.max(...l.map(w => w.w.opt));
      if (!u.plan) return u.kind === 'tank' ? 6 : 4;
      switch (u.plan.role) {
        case 'brawler': return melee ? 1 : 2;
        case 'skirmisher': return clamp(Math.round(mo * 0.75), 4, 8);
        case 'sniper': return Math.max(6, Math.round(mo * 0.9));
        case 'support': return clamp(Math.round(mo * 0.85), 7, 15);
        case 'scout': return melee ? 1 : 4;
      }
      return 5;
    }
    function chooseTarget(u, es) {
      if (!es.length) return null;
      const pr = u.plan ? u.plan.target : 'nearest', uh = lhex(u);
      const lead = units.find(o => o.alive && o.side === u.side && isMech(o));
      const sc = e => {
        const d = hdist(uh, lhex(e)), sup = !isMech(e);
        let s = d * (sup ? 1.6 : 1);
        if (pr === 'weakest' && !sup) s = hpFrac(e) * 20 + d * 0.3;
        if (pr === 'threat' && !sup) s = 60 / (dpsOf(e) + 1) + d * 0.4;
        if (pr === 'support') s = d * (sup ? 0.3 : 1);
        if (pr === 'focus' && lead && lead !== u && lead.target === e && d <= maxRange(u) + 4) s = -1;
        return s;
      };
      let best = null, bs = Infinity;
      for (const e of es) { const s = sc(e); if (s < bs) { bs = s; best = e; } }
      if (u.target && u.target.alive && best !== u.target && es.includes(u.target)) { const cur = sc(u.target); if (bs > cur * 0.75 && bs >= 0) return u.target; }
      return best;
    }
    function condTrue(u, c, es) {
      const uh = lhex(u);
      switch (c) {
        case 'armor_low': return hpFrac(u) < 0.35;
        case 'badly_hurt': return hpFrac(u) < 0.45 || (isMech(u) && u.hp[1] < 0.45 * u.hpMax[1]); // most mechs die through the centre torso long before the total runs low
        case 'heat_high': return u.heat > 0.75 * u.thr;
        case 'ally_hurt': return units.some(a => a.alive && a.side === u.side && a !== u && isMech(a) && hpFrac(a) < 0.5 && hdist(uh, lhex(a)) < 14);
        case 'enemy_close': return es.some(e => hdist(uh, lhex(e)) <= 3);
        case 'outnumbered': return es.filter(e => isMech(e) && hdist(uh, lhex(e)) < 14).length > units.filter(a => a.alive && a.side === u.side && isMech(a) && hdist(uh, lhex(a)) < 10).length;
        case 'enemy_shutdown': return es.some(e => e.shut > tick && hdist(uh, lhex(e)) < 14);
        case 'enemy_back': return es.some(e => isMech(e) && hdist(uh, lhex(e)) <= 12 && Math.abs(angNorm(Math.atan2(HXY[uh] - HXY[lhex(e)], HXX[uh] - HXX[lhex(e)]) - DIR_ANG[e.facing])) > 120 * DEG);
        case 'enemy_hurt': return es.some(e => isMech(e) && hpFrac(e) < 0.3);
      }
      return false;
    }
    function objective(u) { // -> { hex, poi, kind }
      for (let guard = 0; guard < 4; guard++) {
        const o = u.obj[u.oi];
        if (o.t === 'take' || o.t === 'defend') {
          const p = poiBy[o.p] || pois[2];
          if (o.t === 'take' && p.owner === u.side && u.oi < u.obj.length - 1) { u.oi++; continue; }
          return { hex: p.hex, poi: p, kind: o.t };
        }
        if (o.t === 'escort') {
          const a = units[o.u];
          if (a && a.alive && a.side === u.side && a !== u) return { hex: lhex(a), kind: 'escort', ally: a };
        }
        if (o.t === 'secure') {
          if (u.cargo) return { hex: extractHex(u.side), kind: 'extract' };
          const x = nextResource(u); if (x) return { hex: x.hex, kind: 'secure', res: x };
          if (u.oi < u.obj.length - 1) { u.oi++; continue; }
        }
        if (o.t === 'raid') { // wait at the relay until their trucks are on the road, then run them down
          let best = null, bd = 1e9; const uh0 = lhex(u);
          for (const e of units) if (e.alive && e.kind === 'truck' && e.convoy === 1 - u.side) { const d = hdist(uh0, lhex(e)); if (d < bd) { bd = d; best = e; } }
          if (best) return best.leg === 0 && tick < best.goAt + 40 ? { hex: poiBy.C ? poiBy.C.hex : lhex(best), kind: 'raid' } : { hex: lhex(best), kind: 'raid', truck: best };
          if (u.oi < u.obj.length - 1) { u.oi++; continue; }
        }
        if (o.t === 'loot') { const x = nextResource(u); return { hex: x ? x.hex : u.entryHex, kind: 'loot' }; }
        break;
      }
      if (u.side > 1) return { hex: u.post != null ? u.post : lhex(u), kind: 'hold' };
      // hunt: nearest known enemy, else the nearest point we don't hold, else the enemy's side of the map
      const uh = lhex(u); let best = -1, bd = Infinity;
      for (const e of units) if (e.alive && e.side === 1 - u.side && isMech(e) && known[u.side][e.id] >= 0) { const d = hdist(uh, known[u.side][e.id]); if (d < bd) { bd = d; best = known[u.side][e.id]; } }
      if (best >= 0 && hdist(uh, best) > 2) return { hex: best, kind: 'hunt' };
      for (const p of pois) if (p.owner !== u.side) { const d = hdist(uh, p.hex); if (d < bd) { bd = d; best = p.hex; } }
      if (best >= 0) return { hex: best, kind: 'hunt' };
      return { hex: map.zones[1 - u.side][1].hexes[10], kind: 'hunt' };
    }
    function tacticalHex(u, T_, mode, obj, extra) {
      const uh = lhex(u), th = lhex(T_), start = u.moving ? u.next : u.hex;
      const depth = u.cls === 'Light' ? 4 : 3;
      let pref = prefRange(u);
      if (mode === 'charge') pref = 1; if (mode === 'flank') pref = Math.min(pref, 4);
      const role = u.plan ? u.plan.role : 'skirmisher';
      const eW = role === 'sniper' ? 2.2 : role === 'support' ? 0.6 : 1.3;
      const indirect = u.weps.some(w => !w.dead && w.w.arcing && w.ammo > 0 && w.w.kind !== 'smoke');
      // breadth-first over nearby reachable hexes
      const seen = new Map([[start, 0]]); let frontier = [start];
      for (let s = 1; s <= depth; s++) {
        const nf = [];
        for (const h of frontier) for (let d = 0; d < 6; d++) { const n = NBR[h * 6 + d]; if (n < 0 || seen.has(n) || stepCost(u, h, n) === Infinity) continue; seen.set(n, s); nf.push(n); }
        frontier = nf;
      }
      let best = start, bs = -Infinity;
      const hot = u.heat / u.thr;
      for (const [h, steps] of seen) {
        if (occ[h] && occ[h] !== u.id + 1) continue;
        if (fire[h] > 0) continue;
        const d = hdist(h, th);
        const za = elev[h] + u.h * 0.8;
        const l = los(h, za, th, elev[th], elev[th] + T_.h, false);
        const tt = TERR[terr[h]];
        let s = 0;
        if (mode === 'fall_back') {
          s = Math.min(d, 16) * 0.8 + (l.ok ? -l.obs * -1.2 : 7) + (tt.cover || tt.soft ? 1.5 : 0);
        } else {
          s = -1.2 * Math.abs(d - pref) + clamp(elev[h] - elev[th], -3, 3) * eW;
          s += l.ok ? 5 - l.obs * 1.2 : (indirect && seenBy[u.side][T_.id] > 0 ? 1.5 : -4);
          s += tt.soft ? 1 : 0; s += tt.cover ? 1.2 : 0;
          if (tt.water) s += hot * 4;
          if (mode === 'flank' || role === 'scout') { const rel = Math.abs(angNorm(Math.atan2(HXY[h] - HXY[th], HXX[h] - HXX[th]) - DIR_ANG[T_.facing])); s += (rel / Math.PI) * 4; }
          if (mode === 'protect' && extra) s -= Math.abs(hdist(h, lhex(extra)) - 2) * 0.8;
          if (role === 'support') { // stay behind friends
            for (const a of units) if (a.alive && a.side === u.side && a !== u && isMech(a) && hdist(lhex(a), th) < d) { s += 0.8; break; }
          }
        }
        if (obj.poi && (obj.kind === 'defend' || obj.poi.owner !== u.side)) s -= Math.max(0, hdist(h, obj.hex) - (obj.kind === 'defend' ? 4 : 7)) * 0.9;
        if (smoke[h] > 0.5 && mode !== 'fall_back') s -= 1.5;
        s -= steps * 0.3; if (h === start) s += 1.0;
        s += map.decor[h] * 0.2;
        if (s > bs) { bs = s; best = h; }
      }
      return best;
    }
    const worth = (u, e) => u.threat === e || (u.side > 1 ? e.side < 2 || hdist(lhex(u), lhex(e)) <= 8 : e.side < 2 || hdist(lhex(u), lhex(e)) <= 12);
    function decide(u) {
      const uh = lhex(u);
      if (u.side === 3) { // Scrappers run when hurt or when they have their loot
        if (hpFrac(u) < 0.4) u.fleeing = true;
        if (u.fleeing) {
          u.target = null; u.mode = null;
          if (hdist(uh, u.entryHex) <= 1) { u.alive = false; u.gone = true; if (occ[u.hex] === u.id + 1) occ[u.hex] = 0; if (u.next >= 0 && occ[u.next] === u.id + 1) occ[u.next] = 0; ev('leave', { u: u.id }); return; }
          if (!u.said.out) { u.said.out = 1; u.radioCd = 0; say(u, 'scrapOut', null, true); }
          setGoal(u, u.entryHex); return;
        }
      }
      const es = units.filter(e => e.alive && hostile(u, e) && vis[u.side][e.id] && worth(u, e));
      const obj = objective(u);
      let mode = null, extra = null;
      if (u.plan && u.plan.rules && es.length) for (const rule of u.plan.rules.slice(0, 3)) if (rule.if && rule.then && condTrue(u, rule.if, es)) { mode = rule.then; break; }
      // personality gets a say
      if (u.tr.insubordinate && mode && r() < 0.12) { mode = null; if (!u.said.insub) { u.said.insub = 1; say(u, 'insub'); } }
      if (u.tr.hothead && (mode === 'fall_back' || mode === 'seek_water')) { mode = null; if (!u.said.hot) { u.said.hot = 1; say(u, 'hothead'); } }
      if (u.tr.cautious && hpFrac(u) < 0.5 && es.length) { if (mode !== 'fall_back' && !u.said.caut) { u.said.caut = 1; say(u, 'cautious'); } mode = 'fall_back'; }
      let Tg = chooseTarget(u, es);
      if (u.side < 2 && u.obj[u.oi].t === 'raid') { const trk = es.filter(e => e.kind === 'truck').sort((x, y) => hdist(uh, lhex(x)) - hdist(uh, lhex(y)))[0]; if (trk) Tg = trk; } // a raider goes for the trucks first
      if (u.tr.grudge && u.threat && u.threat.alive && es.includes(u.threat)) { Tg = u.threat; if (!u.said.grudge) { u.said.grudge = 1; say(u, 'grudge', { t: tname(Tg) }); } }
      let glory = false;
      if (u.tr.glory) { const prey = es.filter(e => isMech(e) && hpFrac(e) < 0.35 && hdist(uh, lhex(e)) <= 16).sort((a, b) => hpFrac(a) - hpFrac(b))[0]; if (prey) { Tg = prey; glory = true; mode = null; if (!u.said.glory) { u.said.glory = 1; say(u, 'glory', { t: tname(prey) }); } } }
      if (mode === 'focus_weak') { const m = es.filter(isMech).sort((a, b) => hpFrac(a) - hpFrac(b))[0]; if (m) Tg = m; }
      else if (mode === 'hunt') { const m = es.find(e => e.shut > tick); if (m) { Tg = m; if (u.mode !== 'hunt') say(u, 'hunt', { t: tname(m) }); } }
      else if (mode === 'protect') {
        const a = units.filter(a => a.alive && a.side === u.side && a !== u && isMech(a) && hpFrac(a) < 0.5).sort((x, y) => hpFrac(x) - hpFrac(y))[0];
        if (a) { const th = es.slice().sort((x, y) => hdist(lhex(x), lhex(a)) - hdist(lhex(y), lhex(a)))[0]; if (th) Tg = th; extra = a; if (u.mode !== 'protect') say(u, 'protect', { a: a.pilot.callsign }); }
      }
      if (mode === 'fall_back' && u.mode !== 'fall_back') say(u, 'fallback');
      if (mode === 'flank' && u.mode !== 'flank' && Tg) say(u, 'flank', { t: tname(Tg) });
      u.mode = mode; u.target = Tg; u.hold = false;
      if (mode === 'seek_water') {
        let bw = -1, bd = 99; for (const h of disc(uh, 8)) if (TERR[terr[h]].water && !(occ[h] && occ[h] !== u.id + 1) && passable(u, h)) { const d = hdist(uh, h); if (d < bd) { bd = d; bw = h; } }
        if (bw >= 0) { setGoal(u, bw); return; }
      }
      if (mode === 'hold') { u.path = []; u.hold = true; return; }
      const engage = Tg ? Math.max(maxRange(u) + 2, u.plan && u.plan.role === 'brawler' ? 10 : 8) : 0;
      const d = Tg ? hdist(uh, lhex(Tg)) : 99;
      const fighting = Tg && (glory || d <= engage || tick - u.hitTick < 12 || obj.kind === 'hunt' && d <= SIGHT);
      if (fighting) {
        // a brawler far from its target just walks at it; otherwise pick a good nearby hex
        if ((glory && d > 2) || (d > prefRange(u) + 5 && mode !== 'fall_back')) setGoal(u, lhex(Tg));
        else setGoal(u, tacticalHex(u, Tg, mode, glory ? { kind: 'hunt', hex: uh } : obj, extra));
        if (elev[uh] >= 3 && elev[uh] - elev[lhex(Tg)] >= 2 && !u.said.hill && !u.moving) { u.said.hill = 1; say(u, 'hill'); }
      } else if (obj.kind === 'escort') {
        if (hdist(uh, obj.hex) > 2) setGoal(u, obj.hex); else u.path = [];
      } else if (obj.poi) {
        if (hdist(uh, obj.hex) > 1) setGoal(u, obj.hex);
        else if (obj.kind === 'defend' || obj.poi.owner === u.side) { // settle on the best ground beside the point
          if (!u.settled || hdist(uh, obj.hex) > CAP_R) { let bh_ = uh, bs = -1; for (const h of disc(obj.hex, CAP_R)) { if (occ[h] && occ[h] !== u.id + 1 || !passable(u, h)) continue; const s = elev[h] * 2 + (TERR[terr[h]].cover ? 2 : 0) + (TERR[terr[h]].soft ? 1 : 0) + map.decor[h]; if (s > bs) { bs = s; bh_ = h; } } setGoal(u, bh_); u.settled = true; }
        }
      } else setGoal(u, obj.hex);
    }
    function foundryDecide(u) { // turrets shoot what they see; hunter drones patrol round their nest and swarm intruders
      if (u.kind === 'nest') return;
      const uh = lhex(u), fd = u.kind === 'fdrone';
      const es = units.filter(e => e.alive && hostile(u, e) && vis[2][e.id] && hdist(fd ? u.home : uh, lhex(e)) <= (fd ? 10 : 11));
      es.sort((a, b) => hdist(uh, lhex(a)) - hdist(uh, lhex(b)));
      u.target = es[0] || null;
      if (!fd) return;
      if (u.target) {
        const th = lhex(u.target); let best = uh, bs = -99;
        for (const h of disc(th, 3)) { const d = hdist(h, th), sc = -Math.abs(d - 2) - hdist(h, uh) * 0.2 + map.decor[(h + u.id * 7) % NH]; if (sc > bs) { bs = sc; best = h; } }
        u.goal = best; u.path = findPath(u, best, false);
      } else if (!u.path.length && !u.moving) {
        u.patrolI = (u.patrolI + 1) % 6; let h = u.home;
        for (let k = 0; k < 4; k++) { const n = NBR[h * 6 + u.patrolI]; if (n >= 0) h = n; }
        u.goal = h; u.path = findPath(u, h, false);
      }
    }
    function convoyDecide(u) {
      u.target = null;
      if (tick < u.goAt) return;
      if (!u.said.go) { u.said.go = 1; if (!units.some(o => o !== u && o.kind === 'truck' && o.convoy === u.convoy && o.said.go)) ev('convoy', { side: u.convoy, u: u.id, to: u.dest }); }
      const uh = lhex(u), dp = poiBy[u.dest];
      if (u.leg === 0 && (u.via < 0 || hdist(uh, u.via) <= 2)) { u.leg = 1; u.path = []; }
      const goal = u.leg === 0 ? u.via : dp.hex;
      if (u.leg === 1 && hdist(uh, dp.hex) <= 1 && !u.moving) { // delivered: whoever holds the depot is paid
        const ow = dp.owner;
        if (ow === 0 || ow === 1) score[ow] += CONVOY.pay;
        ev('deliver', { u: u.id, poi: dp.id, side: ow, n: CONVOY.pay, hex: uh });
        const lead = ow >= 0 ? units.find(o => o.alive && o.side === ow && o.pilot) : null; if (lead && !convoyDecide['said' + ow]) { convoyDecide['said' + ow] = 1; say(lead, 'deliver'); }
        u.alive = false; u.gone = true; if (occ[u.hex] === u.id + 1) occ[u.hex] = 0; if (u.next >= 0 && occ[u.next] === u.id + 1) occ[u.next] = 0; ev('leave', { u: u.id });
        return;
      }
      if (!u.moving && (!u.path.length || u.goal !== goal)) { u.goal = goal; u.path = findPath(u, goal, false); if (!u.path.length && hdist(uh, goal) > 1) { const g2 = freeNear(goal, u); u.goal = g2; u.path = findPath(u, g2, false); } }
    }
    function supportDecide(u) {
      const es = units.filter(e => e.alive && hostile(u, e) && vis[u.side][e.id] && worth(u, e));
      const uh = lhex(u);
      if (u.kind === 'recon') {
        u.target = null;
        // fly ahead of the lead mech towards where it is going; orbit enemies at a safe distance
        const near = es.filter(isMech).sort((a, b) => hdist(uh, lhex(a)) - hdist(uh, lhex(b)))[0];
        if (near) {
          const nh = lhex(near); let best = uh, bs = -99;
          for (const h of disc(uh, 3)) { const d = hdist(h, nh); const s = -Math.abs(d - 9) + map.decor[(h + tick) % NH] * 1.5; if (s > bs) { bs = s; best = h; } }
          u.goal = best; u.path = findPath(u, best, false);
        } else {
          const lead = units.find(o => o.alive && o.side === u.side && isMech(o));
          if (lead) { const o = objective(lead); const line = hline(lhex(lead), o.hex); const g = line[Math.min(line.length - 1, 9)]; if (g >= 0 && g !== u.goal) { u.goal = g; u.path = findPath(u, g, false); } }
        }
        return;
      }
      const Tg = es.slice().sort((a, b) => hdist(uh, lhex(a)) - hdist(uh, lhex(b)))[0] || null;
      u.target = Tg;
      if (Tg) setGoal(u, tacticalHex(u, Tg, null, { kind: 'hunt', hex: uh }, null));
      else { const lead = units.find(o => o.alive && o.side === u.side && isMech(o)); if (lead && hdist(uh, lhex(lead)) > 3) setGoal(u, lhex(lead)); else if (!lead) setGoal(u, objective(u).hex); }
    }

    // ---------------- movement
    function speedOf(u) {
      let s = u.spd * SPEED_MUL * WX.speed; if (!isMech(u)) return s;
      if (u.cls === 'Heavy' || u.cls === 'Assault') s *= WX.mud;
      if (u.cargo) s *= Math.max(0.55, 1 - 1.2 * u.cargo.wt / u.d.tons);
      const legs = (u.hp[LI.LL] > 0 ? 1 : 0) + (u.hp[LI.RL] > 0 ? 1 : 0);
      if (legs === 1) s *= 0.5; else if (legs === 0) s *= 0.15;
      if (u.braceT > tick) s *= 0.6;
      return s;
    }
    function move(u) {
      if (u.shut > tick) return;
      if (!u.moving) {
        if (!u.path.length || u.hold) return;
        const n = u.path[0], c = stepCost(u, u.hex, n);
        if (c === Infinity) { u.path = []; return; }
        if (!u.fly && occ[n] && occ[n] !== u.id + 1) { if (++u.wait > 3) { u.wait = 0; u.path = findPath(u, u.goal, true); } return; }
        u.wait = 0; u.path.shift(); u.next = n; if (!u.fly) occ[n] = u.id + 1; u.moving = true; u.prog = 0;
        if (terr[n] === T.BLDG && !u.fly) { const ht = bh[n]; collapse(bid[n] - 1, u); ev('ram', { u: u.id, hex: n }); applyDamage(u, 'LL', RAM_HURT * ht, null, { noMod: true }); if (u.alive) applyDamage(u, 'RL', RAM_HURT * ht, null, { noMod: true }); }
        const jump = isMech(u) && Math.abs(elev[n] - elev[u.hex]) >= 2;
        u.stepDur = jump ? 1.5 : c / Math.max(0.05, speedOf(u));
        if (WX.slip && isMech(u) && !jump && elev[n] !== elev[u.hex] && r() < (WX.slip === true ? 0.05 : WX.slip) * (5 - u.pilot.pil)) { u.stepDur += 1.5; ev('slip', { u: u.id }); }
        const md = dirTo(u.hex, n);
        if (isMech(u) && u.target && u.target.alive) { const diff = Math.min((md - u.facing + 6) % 6, (u.facing - md + 6) % 6); if (diff >= 2) u.stepDur *= 1.4; } // backing up
        else u.wantFace = md;
        u.moveDir = md; u.jumping = jump;
        if (jump) { u.heat += 8; ev('jump', { u: u.id, from: u.hex, to: n, dur: 1.5 }); }
      } else {
        u.prog += DT / u.stepDur;
        if (u.prog >= 1) {
          if (!u.fly && occ[u.hex] === u.id + 1) occ[u.hex] = 0;
          u.hex = u.next; u.next = -1; u.moving = false; u.prog = 0;
          if (u.jumping) { u.jumping = false; u.jumpSick = tick; ev('land', { u: u.id, hex: u.hex, size: u.size }); if (u.dfa != null) { const t = units[u.dfa]; u.dfa = null; if (t.alive && hdist(u.hex, lhex(t)) <= 1) { applyDamage(t, 'CT', 9, u); if (t.alive) applyDamage(t, r() < 0.5 ? 'LL' : 'RL', 7, u); if (t.alive) applyDamage(t, r() < 0.5 ? 'LT' : 'RT', 6, u); applyDamage(u, 'LL', 3, null, { noMod: true }); if (u.alive) applyDamage(u, 'RL', 3, null, { noMod: true }); } } }
        }
      }
    }
    function turn(u) {
      if (u.shut > tick || tick < u.turnAt) return;
      let want = u.facing;
      if (u.target && u.target.alive && vis[u.side][u.target.id] && lhex(u) !== lhex(u.target)) want = dirTo(lhex(u), lhex(u.target));
      else if (u.moving) want = u.moveDir;
      if (want === u.facing) return;
      const cw = (want - u.facing + 6) % 6;
      u.facing = (u.facing + (cw <= 3 ? 1 : 5)) % 6;
      u.turnAt = tick + Math.round((TURN_T[u.cls] || 0.2) / DT);
    }

    // ---------------- firing
    function hitChance(a, W_, t, d, L, indirect, de) {
      let p = W_.acc * WX.acc;
      if (d > WX.farD && W_.kind !== 'melee') p *= WX.far;
      if (W_.kind !== 'melee') { if (d > W_.opt) p *= 1 - FALLOFF * (d - W_.opt) / Math.max(1, W_.range - W_.opt); if (W_.min && d < W_.min) p *= 0.5; }
      if (a.pilot) {
        p *= 0.8 + 0.07 * a.pilot.gun;
        p *= 1 + 0.02 * Math.min(3, a.pilot.fam || 0); // knows this machine
        if (!a.tr.cold && hpFrac(a) < 0.4) p *= 0.80 + 0.04 * a.pilot.nerve; // shaken
        if (a.tr.trigger) p *= 0.95;
        if (a.tr.claustro && a.cls === 'Light') p *= 0.9;
        if (a.tr.motion && tick - a.jumpSick < 20) p *= 0.75;
        const ah = lhex(a);
        for (const o of units) { if (!o.alive || o.side !== a.side || o === a || !o.pilot) continue; const dd = hdist(ah, lhex(o)); if (a.tr.wingman && dd <= 3) { p *= 1.08; break; } }
        for (const o of units) if (o.alive && o.side === a.side && o !== a && o.tr.oldsoldier && hdist(ah, lhex(o)) <= 4) { p *= 1.04; break; }
      }
      if (a.eq.tcomp) p *= 1.08;
      if (a.d && a.d.aim) p *= a.d.aim;
      if (t.eq.ecm && d > 6) p *= indirect ? 0.55 : 0.85;
      if (t.moving) p *= 1 - 0.16 * Math.min(1.2, t.spd) * (t.pilot ? 0.7 + 0.1 * t.pilot.pil : 1);
      if (a.heat > 0.7 * a.thr && !a.tr.ice) p *= 0.85;
      if (!a.moving) p *= 1.06;
      if (a.ability === 'steady') p *= a.moving ? 1.04 : 1.15;
      if (a.calledT > tick) p *= 1.15;
      if (LEG_AIM < 1 && a.kind === 'mech' && a.hp[LI.LL] <= 0 && a.hp[LI.RL] <= 0) p *= LEG_AIM;
      if (t.markT > tick && t.markSide === a.side) p *= 1.15;
      if (indirect) p *= 0.75;
      else if (W_.kind !== 'melee') { p *= Math.pow(0.82, L.obs); if (L.hull) p *= 0.78; p *= 1 + clamp(de, -3, 3) * 0.04; }
      if (W_.kind === 'missile') p *= 1 - 0.05 * wind.str; else if (W_.kind === 'bullet') p *= 1 - 0.02 * wind.str;
      if (sideFaction[a.side] === 'dir' && seenBy[a.side][t.id] >= 2) p *= DIR_NET;
      if (t.fly) p *= 0.7; if (t.jumping) p *= 0.5;
      if (t.shut > tick) p = Math.min(0.98, p * 1.4);
      return clamp(p, 0.05, 0.97);
    }
    function fireWeapon(u, w, t, L, indirect, forceAll) {
      const W_ = w.w, uh = lhex(u), th = lhex(t), d = hdist(uh, th);
      const de = elev[uh] + u.h * 0.5 - (elev[th] + t.h * 0.5);
      let dmgMul = W_.energy ? WX.beam : 1; if (u.faction === 'ash' && isMech(u) && u.heat > OVER_AT * u.thr) dmgMul = OVER_DMG;
      const p = hitChance(u, W_, t, d, L, indirect, de);
      const fe = ev('fire', { u: u.id, t: t.id, w: w.wid, loc: w.loc, kind: W_.kind, d: hdist(lhex(u), lhex(t)), shots: [] });
      u.stats.shots += W_.n;
      const high = de >= 2;
      u.revealT = tick;
      const relF = isMech(t) ? Math.abs(angNorm(Math.atan2(HXY[uh] - HXY[th], HXX[uh] - HXX[th]) - DIR_ANG[t.facing])) : 9;
      for (let k = 0; k < W_.n; k++) {
        let hit = r() < p; let shot = false;
        if (W_.kind === 'missile' && t.amsAmmo > 0 && r() < 0.45) { t.amsAmmo--; if (hit) shot = true; hit = false; fe.ams = (fe.ams || 0) + 1; }
        const ma = r() * 6.28, mr = hit ? r() * t.size * 0.5 : t.size + 0.3 + r() * 0.9;
        const travel = W_.speed ? d / W_.speed : 0, delay = (W_.gap || 0) * k + travel;
        fe.shots.push({ hit, ams: shot, ox: Math.cos(ma) * mr, oy: Math.sin(ma) * mr, delay: (W_.gap || 0) * k, travel });
        if (hit) {
          u.stats.hits++;
          const forced = (u.calledT > tick && isMech(t) && t.hp[LI.CT] > 0) ? 'CT' : null;
          const proj = { arrive: tick + Math.max(0, Math.round(delay / DT)), src: u, t, dmg: W_.dmg * dmgMul, force: forced, from: uh, hull: !indirect && L.hull, high, cat: W_.type || 'B', front: relF < 65 * DEG };
          if (proj.arrive <= tick) landHit(proj); else projectiles.push(proj);
        } else if (W_.kind === 'flame' || (W_.kind === 'missile' && r() < 0.04)) { if (r() < 0.25) ignite(th); }
        if (!hit && !shot && W_.kind !== 'melee') { const bn = bldBeside(th); if (bn >= 0 && r() < 0.6) hitBld(bn, W_.dmg * dmgMul); } // a miss beside a building hits the building
      }
      if (W_.kind === 'flame' && TERR[terr[th]].burns && r() < 0.35) ignite(th);
      if (W_.ammo) w.ammo--;
      w.cd = W_.cd * CD_MUL * (forceAll ? 1 : 0.95 + r() * 0.1);
      if (isMech(u)) u.heat += W_.heat;
      if (W_.targetHeat && t.alive && isMech(t)) t.heat += W_.targetHeat * (fe.shots[0].hit ? 1 : 0.3);
    }
    function landHit(pr) {
      if (pr.smokeHex != null) { addSmoke(pr.smokeHex, 2.6); for (let d = 0; d < 6; d++) addSmoke(NBR[pr.smokeHex * 6 + d], 1.3); ev('smokeburst', { hex: pr.smokeHex }); return; }
      if (!pr.t.alive) return;
      applyDamage(pr.t, isMech(pr.t) ? locForHit(pr.t, pr.from, pr.hull, pr.high, pr.force) : null, pr.dmg, pr.src, { cat: pr.cat, front: pr.front });
    }
    function weaponsStep(u) {
      if (u.shut > tick || u.jumping) return;
      for (const w of u.weps) {
        if (w.charging >= 0) {
          if (tick >= w.charging) { w.charging = -1; const t = w.chargeT; if (t && t.alive && hdist(lhex(u), lhex(t)) <= w.w.range + 2) { const L = losUnits(u, t, MOUNT_H[w.loc], false); if (L.ok) fireWeapon(u, w, t, L, false); else w.cd = 1; } else w.cd = 1; }
          continue;
        }
        if (w.cd > 0) w.cd -= DT;
      }
      const uh = lhex(u);
      // smoke mortar: when shot at from range, drop smoke between us and them
      const sm = u.weps.find(w => w.w.kind === 'smoke' && !w.dead && w.cd <= 0 && w.ammo > 0);
      if (sm && u.threat && u.threat.alive && tick - u.hitTick < 10 && (hpFrac(u) < 0.8 || u.mode === 'fall_back')) {
        const d = hdist(uh, lhex(u.threat));
        if (d >= 4 && d <= 24) {
          const line = hline(uh, lhex(u.threat)); const h = line[Math.min(line.length - 2, wind.str >= 2 ? 2 : 1)];
          const up = h >= 0 ? (wind.str >= 2 ? NBR[h * 6 + (wind.dir + 3) % 6] : h) : -1; // aim upwind so it drifts across
          const th = up >= 0 ? up : h;
          if (th >= 0 && smoke[th] < 1) {
            const travel = hdist(uh, th) / sm.w.speed;
            ev('fire', { u: u.id, t: -1, w: sm.wid, loc: sm.loc, kind: 'smoke', thex: th, shots: [{ hit: true, ox: 0, oy: 0, delay: 0, travel }] });
            projectiles.push({ arrive: tick + Math.max(1, Math.round(travel / DT)), smokeHex: th });
            sm.ammo--; sm.cd = sm.w.cd * CD_MUL; u.heat += sm.w.heat; say(u, 'smoke');
          }
        }
      }
      const t = u.target; if (!t || !t.alive || !vis[u.side][t.id]) return;
      const th = lhex(t), d = hdist(uh, th);
      if (uh === th) return;
      const off = Math.min((dirTo(uh, th) - u.facing + 6) % 6, (u.facing - dirTo(uh, th) + 6) % 6);
      if (off > 1) return; // weapons bear on the front three hex sides
      if ((tick + u.id) % 2 === 0 || !u.losT || u.losT.t !== t.id) { u.losT = { t: t.id, L: losUnits(u, t, 0.75, false), LL: null }; }
      const L = u.losT.L;
      const live = u.weps.filter(w => !w.dead && w.ammo > 0 && w.w.kind !== 'smoke');
      let forceAll = false;
      if (u.ability === 'alpha' && !u.abilityUsed && isMech(t) && hpFrac(t) < 0.6 && L.ok && live.length && d <= Math.min(...live.map(w => w.w.opt)) + 1) {
        u.abilityUsed = true; forceAll = true; u.radioCd = 0; say(u, 'alpha'); ev('ability', { u: u.id, a: 'alpha' }); for (const w of live) w.cd = 0;
      }
      if (u.ability === 'mark' && !u.abilityUsed && isMech(t) && L.ok) {
        u.abilityUsed = true; t.markT = tick + 60; t.markSide = u.side; u.radioCd = 0; say(u, 'mark'); ev('ability', { u: u.id, a: 'mark', t: t.id });
      }
      if (u.ability === 'called' && !u.abilityUsed && isMech(t) && t.hp[LI.CT] < t.hpMax[LI.CT] * 0.5 && L.ok && d < 13) {
        u.abilityUsed = true; u.calledT = tick + 8; u.radioCd = 0; say(u, 'called'); ev('ability', { u: u.id, a: 'called' });
      }
      const limit = !isMech(u) || forceAll ? Infinity : ({ cool: 0.7, balanced: 0.92, hot: 1.6 }[u.tr.trigger ? 'hot' : u.plan.heat] || 0.92) * u.thr;
      const de = Math.max(0, Math.min(3, elev[uh] - elev[th]));
      const deepSelf = terr[uh] === T.DEEP;
      for (const w of live) {
        if (w.cd > 0 || w.charging >= 0) continue;
        const W_ = w.w;
        if (W_.kind === 'melee') { if (d > 1 || Math.abs(elev[uh] - elev[th]) > 1 || t.fly) continue; }
        else if (d > W_.range * (W_.energy ? WX.laser : 1) + (W_.kind === 'arc' ? WX.arc : 0) + (W_.arcing ? 0 : de)) continue;
        else if (WX.reach && d > WX.reach && !W_.arcing) continue; // too murky to aim that far
        if (u.heat + W_.heat > limit) continue;
        if (deepSelf && w.loc !== 'H') continue; // only head mounts clear deep water
        let indirect = false, Lw = L;
        if (W_.energy && L.ok && L.obs > 0) { if (!u.losT.LL) u.losT.LL = losUnits(u, t, 0.75, true); Lw = u.losT.LL; }
        if (!Lw.ok) {
          if (W_.arcing && seenBy[u.side][t.id] > 0 && terr[uh] !== T.HWOOD && d >= (W_.min || 0)) indirect = true; else continue;
        }
        if (W_.charge) { w.charging = tick + Math.round(W_.charge / DT); w.chargeT = t; ev('charge', { u: u.id, w: w.wid, loc: w.loc }); continue; }
        fireWeapon(u, w, t, Lw, indirect, forceAll);
      }
    }

    // ---------------- upkeep
    function upkeep(u) {
      if (!isMech(u)) return;
      const h = lhex(u), wt = TERR[terr[h]].water || 0;
      const shed = u.d.sinks * SINK_MUL * WX.cool * DT * (wt === 2 ? 2.4 : wt === 1 ? 1.7 : 1) * (u.shut > tick ? 2 : 1) * (u.flushT > tick ? 3 : 1);
      u.heat = Math.max(0, u.heat - shed + (u.moving ? 0.6 * DT : 0));
      if (u.shut <= tick && u.heat >= u.thr) { u.shut = tick + 12; ev('shutdown', { u: u.id }); u.radioCd = 0; say(u, 'shutdown'); u.wasShut = true; }
      else if (u.wasShut && u.shut <= tick) { if (u.heat < u.thr * 0.5) { u.wasShut = false; ev('restart', { u: u.id }); say(u, 'restart'); } else u.shut = tick + 1; }
      if (u.eq.deflector && u.shield < 60 && tick - u.shieldHit > 16) u.shield = Math.min(60, u.shield + 2 * DT);
      if (tick % 4 === 0) { // repairs: the pilot's own (when not being shot at) and a repair lattice
        let amt = (u.eq.lattice ? 0.3 : 0) + (tick - u.hitTick > 20 ? u.pilot.tech * 0.08 * (u.tr.mechanic ? 2.5 : 1) : 0);
        if (amt > 0) { let bi = -1, bv = 1; for (let i = 0; i < 8; i++) if (u.hp[i] > 0) { const f = u.hp[i] / u.hpMax[i]; if (f < bv) { bv = f; bi = i; } } if (bi >= 0 && bv < 1) u.hp[bi] = Math.min(u.hpMax[bi], u.hp[bi] + amt); }
      }
      if (u.smokeCh > 0 && tick - u.hitTick < 6 && (hpFrac(u) < 0.6 || u.mode === 'fall_back') && smoke[h] < 1) {
        u.smokeCh--; addSmoke(h, 2.4); for (let d = 0; d < 6; d++) addSmoke(NBR[h * 6 + d], 1.0); ev('smokeburst', { hex: h }); say(u, 'smoke');
      }
      if (u.faction === 'unb' && tick % 4 === 0) { let bi = -1, bv = 1; for (let i = 0; i < 8; i++) if (u.hp[i] > 0) { const f = u.hp[i] / u.hpMax[i]; if (f < bv) { bv = f; bi = i; } } if (bi >= 0 && bv < 1) u.hp[bi] = Math.min(u.hpMax[bi], u.hp[bi] + 0.25); }
      if (u.abilityUsed) return;
      const f = hpFrac(u);
      if (u.ability === 'flush' && u.heat >= u.thr * 0.45 && u.target) { u.abilityUsed = true; u.heat = 0; u.flushT = tick + 32; u.radioCd = 0; say(u, 'flush'); ev('ability', { u: u.id, a: 'flush' }); }
      if (u.ability === 'patch' && tick % 4 === 0) {
        let fr = null, fv = 0.5;
        for (const o of units) if (o !== u && o.alive && o.side === u.side && isMech(o) && hdist(h, lhex(o)) <= 3) { const of = hpFrac(o); if (of < fv) { fv = of; fr = o; } }
        if (fr) { u.abilityUsed = true; for (let i = 0; i < 8; i++) if (fr.hp[i] > 0) fr.hp[i] = Math.min(fr.hpMax[i], fr.hp[i] + fr.hpMax[i] * 0.25); u.radioCd = 0; say(u, 'patch'); ev('ability', { u: u.id, a: 'patch', t: fr.id }); }
      }
      if (u.ability === 'brace' && f < 0.55) { u.abilityUsed = true; u.braceT = tick + 24; u.radioCd = 0; say(u, 'brace'); ev('ability', { u: u.id, a: 'brace' }); }
      if (u.ability === 'second' && f < 0.35) { u.abilityUsed = true; for (let i = 0; i < 8; i++) if (u.hp[i] > 0) u.hp[i] = Math.min(u.hpMax[i], u.hp[i] + u.hpMax[i] * 0.3); u.heat = 0; u.radioCd = 0; say(u, 'second'); ev('ability', { u: u.id, a: 'second' }); }
      if (u.ability === 'dfa' && canJump(u) && u.target && u.target.alive && isMech(u.target) && !u.moving && u.shut <= tick && vis[u.side][u.target.id]) {
        const th = lhex(u.target), d = hdist(h, th);
        if (d >= 2 && d <= 3) {
          const land = []; for (let k = 0; k < 6; k++) { const n = NBR[th * 6 + k]; if (n >= 0 && !occ[n] && passable(u, n)) land.push(n); }
          if (land.length) {
            land.sort((a, b) => hdist(a, h) - hdist(b, h)); const to = land[0];
            u.abilityUsed = true; u.radioCd = 0; say(u, 'dfa'); ev('ability', { u: u.id, a: 'dfa' });
            u.path = []; u.next = to; occ[to] = u.id + 1; u.moving = true; u.prog = 0; u.stepDur = 1.5; u.jumping = true; u.dfa = u.target.id; u.moveDir = dirTo(h, to); u.heat += 10;
            ev('jump', { u: u.id, from: h, to, dur: 1.5 });
          }
        }
      }
    }

    // ---------------- artillery (Ashen Combine)
    const arty = [], artyUsed = [0, 0], artyNext = [60, 60]; // two barrages a battle, at least 75 seconds apart
    function artilleryStep() {
      input.sides.forEach((s, si) => {
        if (s.faction !== 'ash' || artyUsed[si] >= 2 || tick < artyNext[si] || tick % 4) return;
        const es = units.filter(o => o.alive && o.side === 1 - si && isMech(o) && vis[si][o.id]);
        if (!es.length) return;
        let best = null, bn = 0;
        for (const e of es) { const n = es.filter(o => hdist(lhex(o), lhex(e)) <= 2).length + (e.moving ? 0 : 0.5); if (n > bn) { bn = n; best = e; } }
        if (bn < 2 && tick < 480 + artyUsed[si] * 240) return; // wait for a cluster, or a couple of minutes
        artyUsed[si]++; artyNext[si] = tick + 300;
        const h = lhex(best); ev('artWarn', { side: si, hex: h, r: 2 });
        const caller = units.find(o => o.alive && o.side === si && o.pilot); if (caller) { caller.radioCd = 0; say(caller, 'art'); }
        const near = disc(h, 1);
        for (let k = 0; k < 6; k++) arty.push({ side: si, tick: tick + 10 + k * 2, hex: k === 0 ? h : pick(r, near) });
      });
      for (const a of arty) {
        if (a.tick !== tick) continue;
        ev('artHit', { hex: a.hex, side: a.side });
        if (TERR[terr[a.hex]].burns && r() < 0.6) ignite(a.hex);
        addSmoke(a.hex, 0.8);
        hitBld(a.hex, 45); for (let d = 0; d < 6; d++) { const n = NBR[a.hex * 6 + d]; if (n >= 0) hitBld(n, 22); }
        const src = units.find(o => o.side === a.side && o.pilot) || null;
        for (const u of units) { if (!u.alive || u.fly) continue; const d = hdist(lhex(u), a.hex); if (d <= 1) applyDamage(u, isMech(u) ? locForHit(u, a.hex, false, true) : null, (d === 0 ? 30 : 16) * (u.side === a.side ? 0.4 : 1), src); }
      }
    }

    // ---------------- frames
    const S = 19; // x y angle heat flags moving hp[8] hpS hexElevation rearPlate[3]
    const frames = new Float32Array((MAX_TICKS + 1) * N * S);
    function snapshot() {
      const base = tick * N * S;
      for (let i = 0; i < N; i++) {
        const u = units[i], o = base + i * S;
        let x = HXX[u.hex], y = HXY[u.hex], z = elev[u.hex];
        if (u.moving && u.next >= 0) { const q = Math.min(1, u.prog), e = u.jumping ? q : q * q * q * (q * (6 * q - 15) + 10); x += (HXX[u.next] - x) * e; y += (HXY[u.next] - y) * e; z += (elev[u.next] - z) * e; } // a pause at each hex centre: movement is hex by hex
        frames[o] = x; frames[o + 1] = y; frames[o + 2] = u.facing; frames[o + 3] = u.heat;
        let fl = 0; if (u.alive) fl |= 1; if (u.shut > tick) fl |= 2; if (u.jumping) fl |= 4; if (u.braceT > tick) fl |= 8; if (u.calledT > tick) fl |= 16;
        if (u.side !== 0 && vis[0][u.id]) fl |= 32; if (u.shield > 5) fl |= 64; if (u.pending || u.gone) fl |= 128;
        frames[o + 4] = fl; frames[o + 5] = u.moving ? 1 : 0;
        if (isMech(u)) for (let k = 0; k < 8; k++) frames[o + 6 + k] = Math.max(0, u.hp[k]); else frames[o + 14] = Math.max(0, u.hp);
        frames[o + 15] = z;
        if (u.rearHp) for (let k = 0; k < 3; k++) frames[o + 16 + k] = Math.max(0, u.rearHp[k]);
      }
    }

    // ---------------- main loop
    for (const s of [0, 1]) { const o = units.find(u => u.side === s && u.pilot); if (o) say(o, 'start', null, true); }
    if (garr.lead) { const g = garr.lead; const nm = garr.deal ? facOf(sideFaction[garr.deal.side]).short : ''; tick = 2; ev('garrison', { k: garr.deal ? garr.deal.level : 'none', side: garr.deal ? garr.deal.side : -1 }); say(g, garr.deal ? (garr.deal.level === 'ally' ? 'gAlly' : 'gPass') : 'gNone', { s: nm }, true); tick = 0; }
    updateVision(); snapshot();
    let winner = -1, reason = 'time';
    const scoreWin = input.scoreWin || SCORE_WIN, maxTicks = Math.min(MAX_TICKS, Math.round((input.maxTime || MAX_TIME) / DT)); let goalT = 0;
    for (tick = 1; tick <= maxTicks; tick++) {
      for (const u of units) if (u.pending && tick >= u.enterTick) {
        if (u.enterKind === 'edge') { u.hex = freeNear(u.hex, u); occ[u.hex] = u.id + 1; u.alive = true; u.pending = false; ev('arrive', { u: u.id, hex: u.hex }); if (!units.some(o => o.side === 3 && o.said.inn)) { u.said.inn = 1; say(u, 'scrapIn', null, true); } }
        else landUnit(u, true);
      }
      if (WX.lightning && tick % 24 === 12) { // the tallest thing on high ground takes the bolt
        let best = null, bs = 0;
        for (const u of units) { if (!u.alive || u.fly) continue; const h = lhex(u); if (elev[h] < 2) continue; const sc = elev[h] + u.h + r() * 1.5; if (sc > bs) { bs = sc; best = u; } }
        if (best && r() < 0.7) { const ld = WX.lightning === true ? 10 : WX.lightning; ev('lightning', { u: best.id, hex: lhex(best) }); if (isMech(best)) { best.heat += 1.5 * ld; applyDamage(best, r() < 0.3 ? 'H' : 'CT', ld, null, { noMod: true }); } else applyDamage(best, null, ld, null); }
        else ev('lightning', { hex: Math.floor(r() * NH) });
      }
      updateVision();
      for (const u of units) if (u.alive && (tick + u.id) % 4 === 0) { if (isMech(u)) decide(u); else if (u.side === 2) foundryDecide(u); else if (u.side === 5) convoyDecide(u); else supportDecide(u); }
      for (const u of units) if (u.alive) { move(u); turn(u); }
      for (const u of units) if (u.alive) upkeep(u);
      for (const u of units) if (u.alive) weaponsStep(u);
      for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].arrive <= tick) { const p = projectiles[i]; projectiles.splice(i, 1); landHit(p); }
      artilleryStep();
      if (tick % 4 === 0) { envStep(); poiStep(); resStep(); }
      snapshot();
      const alive = [0, 1].map(s => units.some(u => (u.alive || u.pending) && u.side === s && isMech(u)));
      if (!alive[0] || (!alive[1] && !input.playOut)) { winner = alive[0] ? 0 : alive[1] ? 1 : -1; reason = 'destroyed'; break; }
      if (input.goal) { const gp = poiBy[input.goal.poi]; if (gp && gp.owner === input.goal.side) { if (++goalT >= (input.goal.hold || 10) / DT) { winner = input.goal.side; reason = 'objective'; break; } } else goalT = 0; }
      if (score[0] >= scoreWin || score[1] >= scoreWin) { winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1; reason = 'points'; break; }
    }
    const endTick = Math.min(tick, maxTicks);
    if (reason === 'time') winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
    tick = endTick;
    for (const s of [0, 1]) { const u = units.find(o => o.alive && o.side === s && o.pilot); if (u && winner >= 0) { u.radioCd = 0; say(u, s === winner ? 'win' : 'lose', null, true); } }

    // what each side takes home: banked cargo, plus what the salvage ship can lift from ground it still holds
    const haul = [0, 1].map(sd => {
      const cap = (SHIPS[input.sides[sd].ship] || SHIPS.small).cap;
      const standing = units.some(u => u.alive && u.side === sd && isMech(u));
      const mine = !standing ? [] : res.filter(x => !x.gone && x.banked < 0 && x.carried < 0 && x.owner === sd && !units.some(u => u.alive && u.side === 1 - sd && isMech(u) && hdist(lhex(u), x.hex) <= 4));
      mine.sort((a, b) => b.value / Math.max(1, b.wt) - a.value / Math.max(1, a.wt));
      let left = cap; const lifted = [], missed = [];
      for (const x of mine) { const it = { name: x.name, value: x.value, wt: x.wt }; if (x.wt <= left) { left -= x.wt; lifted.push(it); } else missed.push(it); }
      const bankedList = res.filter(x => x.banked === sd).map(x => ({ name: x.name, value: x.value, wt: x.wt }));
      return { cap, used: cap - left, lifted, missed, bankedList, value: banked[sd] + lifted.reduce((a, x) => a + x.value, 0) };
    });
    return {
      haul, garrison: garr.lead ? { deal: garr.deal, angry: garr.angry.slice() } : null, resources: res.map(x => ({ id: x.id, kind: x.kind, name: x.name, value: x.value, wt: x.wt })),
      seed, map, ticks: endTick, N, S, frames, events, DT, smokeFrames, scoreFrames, scoreWin,
      units: units.map(u => ({
        id: u.id, side: u.side, kind: u.kind, convoy: u.convoy, faction: u.faction, design: u.design, size: u.size, h: u.h, fly: !!u.fly,
        name: u.name, cls: u.cls, tons: u.d ? u.d.tons : 0, pilot: u.pilot, plan: u.plan, spec: u.d || null, enterTick: u.enterTick || 0, hpMax: u.hpMax || null, rearMax: u.rearMax || null, hpMaxS: u.hpMaxS || null, thr: u.thr,
        weapons: (u.weps || []).map(w => ({ wid: w.wid, loc: w.loc })), stats: u.stats, downTick: u.downTick, alive: u.alive,
      })),
      result: { winner, reason, time: endTick * DT, score: score.slice(), pois: pois.map(p => ({ id: p.id, owner: p.owner })) },
    };
  }

  return {
    DT, MAX_TIME, COLS, ROWS, NH, MAPW, MAPH, SQ3, SIGHT, SCORE_WIN, CAP_R, LOCS, LI, LOC_NAME, T, TERR, WIND_NAME, DIR_NAME, DIR_ANG,
    FACTIONS, WEAPONS, DESIGNS, CHASSIS, STOCK, ENGINES, ARMORS, DISTS, ARM_PARTS, ARMW_MIN, ARMW_MAX, customFrac, REARS, REAR_THROUGH, rearSplit, ARMOR_MUL, EQUIP, EQ_SLOTS, HP_TYPE, STRENGTHS, FLAWS, STATS, STAT_TEXT, ARMOR_PER_T, SINK_MAX,
    buildWeight, buildProblems, buildStats, slotsOf, resolve, stockBuild, specOf, makeHall, pilotPoints, ROLES, TARGETS, HEATS, CONDS, ACTIONS, ABILITIES, BRANCHES, ABILITY_LEVELS, schoolOf, knownAbilities, nextAbilities, fitAbility, OBJ, CONVOY, BLD_BASE, BLD_STOREY,
    HXX, HXY, NBR, idx, mirror, hdist, hline, disc, dirTo,
    WEATHER, RES, SHIPS, BRIBES, REQ_BUDGET, autoReq, TUNES, BIOMES, NPCS, facOf,
    mulberry32, hashStr, makeMap, makePilots, defaultPlan, autoDrop, variantBuild, roleOfBuild, VSTYLE, autoDeploy, dropTons, simulate,
  };
});
