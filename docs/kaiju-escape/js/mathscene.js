'use strict';
// ============================================================
//  mathscene.js - the places the Math Tower battles happen in.
//  Every floor gets its own scenery, time of day and weather,
//  and the scenery is there to be smashed: hits crack it, big
//  hits flatten it, and an ULTIMATE wrecks the whole skyline.
//  Everything here is measured in "stage units" (see mathLayout).
// ============================================================

const M_GT = 7.6;      // the ground's back edge sits this far behind the fighters' feet

// What can stand in the background. n: how many pictures of it there are, h: height, w: half its width,
// s: how big it can be, hp: hits it can take, mode: how it breaks, kind: what flies off it (see BURST in fx.js)
const MPROPS = {
  palm:        { n: 4, h: 54, w: 6, s: [1.3, 1.75], hp: 2, mode: 'fall', kind: 'leaf', stump: '#8a6a3c' },
  tree:        { n: 4, h: 44, w: 8, s: [1.3, 1.8], hp: 2, mode: 'fall', kind: 'leaf', stump: '#7a5230' },
  sakura:      { n: 4, h: 44, w: 8, s: [1.3, 1.8], hp: 2, mode: 'fall', kind: 'petal', stump: '#6a4038' },
  bamboo:      { n: 4, h: 46, w: 9, s: [1.4, 1.9], hp: 1, mode: 'fall', kind: 'leaf' },
  vinetree:    { n: 4, h: 50, w: 8, s: [1.3, 1.8], hp: 2, mode: 'fall', kind: 'leaf', stump: '#5a4a38' },
  cactus:      { n: 4, h: 40, w: 6, s: [1.3, 1.8], hp: 1, mode: 'fall', kind: 'leaf' },
  shroom:      { n: 4, h: 36, w: 9, s: [1.4, 2.9], hp: 2, mode: 'fall', kind: 'shroom', stump: '#cdbfe8' },
  rock:        { n: 4, h: 25, w: 13, s: [1.3, 2.0], hp: 2, mode: 'shatter', kind: 'rock', rubble: true },
  spire:       { spr: 'rock', n: 4, h: 25, w: 13, s: [2.6, 3.5], hp: 3, mode: 'crumble', kind: 'rock', crack: true },
  crystal:     { n: 4, h: 40, w: 11, s: [1.3, 2.1], hp: 2, mode: 'shatter', kind: 'crystal' },
  firecrystal: { n: 4, h: 40, w: 11, s: [1.3, 2.1], hp: 2, mode: 'shatter', kind: 'firecrystal' },
  sunstone:    { n: 4, h: 40, w: 11, s: [1.3, 2.0], hp: 2, mode: 'shatter', kind: 'sun' },
  goldrock:    { n: 4, h: 27, w: 13, s: [1.3, 1.9], hp: 2, mode: 'shatter', kind: 'gold', rubble: true },
  bones:       { n: 4, h: 30, w: 14, s: [1.3, 1.8], hp: 1, mode: 'shatter', kind: 'bone' },
  house:       { n: 4, h: 30, w: 13, s: [1.5, 1.9], hp: 2, mode: 'crumble', kind: 'house', lit: true, crack: true, burn: true },
  stall:       { n: 0, h: 42, w: 22, s: [1.05, 1.3], hp: 1, mode: 'crumble', kind: 'house', burn: true },
  building:    { n: 6, h: 62, w: 14, s: [1.3, 1.7], hp: 3, mode: 'crumble', kind: 'concrete', lit: true, crack: true, burn: true },
  tower:       { n: 4, h: 100, w: 12, s: [1.15, 1.45], hp: 4, mode: 'topple', kind: 'glass', lit: true, crack: true, burn: true },
  factory:     { n: 4, h: 44, w: 15, s: [1.5, 1.9], hp: 3, mode: 'crumble', kind: 'concrete', lit: true, crack: true, burn: true },
  barrack:     { n: 4, h: 32, w: 14, s: [1.5, 1.9], hp: 2, mode: 'crumble', kind: 'concrete', lit: true, crack: true, burn: true },
  bunker:      { n: 4, h: 40, w: 16, s: [1.4, 1.8], hp: 3, mode: 'crumble', kind: 'concrete', lit: true, crack: true, burn: true },
  reactor:     { n: 4, h: 48, w: 17, s: [1.4, 1.8], hp: 3, mode: 'crumble', kind: 'metal', lit: true, crack: true, burn: true },
  pylon:       { n: 4, h: 100, w: 8, s: [1.0, 1.3], hp: 2, mode: 'topple', kind: 'metal', lit: true },
  wall:        { n: 4, h: 40, w: 16, s: [1.2, 1.5], hp: 2, mode: 'crumble', kind: 'rock', crack: true },
  ruin:        { n: 4, h: 42, w: 12, s: [1.4, 2.0], hp: 2, mode: 'crumble', kind: 'rock', crack: true },
  pagoda:      { n: 0, h: 118, w: 22, s: [0.95, 1.15], hp: 4, mode: 'topple', kind: 'house', crack: true, burn: true },
  torii:       { n: 0, h: 54, w: 28, s: [1.1, 1.3], hp: 2, mode: 'crumble', kind: 'house' },
  lighthouse:  { n: 0, h: 76, w: 9, s: [1.3, 1.6], hp: 3, mode: 'topple', kind: 'concrete', crack: true },
  radar:       { n: 0, h: 48, w: 16, s: [1.3, 1.6], hp: 2, mode: 'crumble', kind: 'metal', burn: true },
  hangar:      { n: 0, h: 46, w: 46, s: [1.0, 1.2], hp: 3, mode: 'crumble', kind: 'metal', crack: true, burn: true },
  cooling:     { n: 0, h: 72, w: 44, s: [0.9, 1.1], hp: 4, mode: 'crumble', kind: 'concrete', crack: true, burn: true },
};
// One place per zone. far: what is on the horizon, one: things there is never more than one of
const MSCENES = {
  shore:  { far: 'islands', sea: ['#2f95d8', '#c4ecff'], props: ['palm', 'palm', 'palm', 'palm', 'house', 'house', 'stall', 'rock', 'lighthouse'], one: ['lighthouse', 'stall'], decor: 'sand', amb: 'birds' },
  bamboo: { far: 'hills', land: 'fuji', props: ['bamboo', 'bamboo', 'bamboo', 'sakura', 'sakura', 'tree', 'house', 'house', 'pagoda', 'torii'], one: ['pagoda', 'torii'], decor: 'grass', amb: 'petals' },
  deck:   { far: 'ships', sea: ['#2a3c78', '#8fa4dc'], props: ['radar', 'hangar', 'bunker', 'bunker', 'barrack', 'barrack', 'pylon', 'pylon', 'lighthouse'], one: ['hangar', 'lighthouse', 'radar'], decor: 'steel', amb: 'none' },
  works:  { far: 'skyline', props: ['factory', 'factory', 'factory', 'building', 'building', 'tower', 'pylon', 'reactor', 'cooling'], one: ['cooling'], decor: 'slabs', amb: 'embers' },
  marsh:  { far: 'shrooms', props: ['shroom', 'shroom', 'shroom', 'vinetree', 'vinetree', 'crystal', 'crystal', 'ruin', 'bones'], one: [], decor: 'pools', amb: 'fireflies' },
  peak:   { far: 'peaks', land: 'volcano', props: ['firecrystal', 'firecrystal', 'spire', 'spire', 'rock', 'ruin', 'ruin', 'bones', 'cactus', 'goldrock', 'sunstone'], one: [], decor: 'lava', amb: 'embers' },
};
const MZSCENE = { z1: 'shore', z2: 'bamboo', z3: 'deck', z4: 'works', z5: 'marsh', z6: 'peak' };
// The time of day (a zone runs from dawn to a dark boss fight) and the weather
const MMOODS = {
  dawn:  { top: ['#ffffff', 0.14], bot: ['#ffe2b8', 0.5], dk: 0, sun: [0.15, 0.66], cloud: '#fff1dc' },
  day:   { top: null, bot: null, dk: 0, sun: [0.33, 0.24], cloud: '#ffffff' },
  gold:  { top: ['#e8a25a', 0.2], bot: ['#ffd27a', 0.55], dk: 0.1, sun: [0.8, 0.5], cloud: '#ffe6bc' },
  dusk:  { top: ['#3b2a6e', 0.6], bot: ['#ff7a4a', 0.62], dk: 0.34, sun: [0.86, 0.84], cloud: '#f09a80' },
  night: { top: ['#0e1030', 0.8], bot: ['#3a4a8a', 0.62], dk: 0.6, moon: '#fff6d8', stars: true, cloud: '#343a60' },
  storm: { top: ['#4a5468', 0.72], bot: ['#8a94a8', 0.62], dk: 0.3, cloud: '#4e5468', rain: true },
  boss:  { top: ['#0e0a22', 0.82], bot: ['#8a2a3a', 0.62], dk: 0.6, moon: '#ff7a66', stars: true, cloud: '#2c2238' },
};
const M_CLOUD = [[-18, 2, 11], [-4, -4, 15], [14, 0, 12], [28, 4, 8], [-30, 5, 7]];

// ---------- building a place ----------
function mPropMake(type, u) {
  const D = MPROPS[type], v = randi(0, Math.max(0, D.n - 1)), base = D.spr || type;
  return { def: D, type, v, u, name: D.n ? base + v : base, lit: D.lit ? base + '_lit' + v : '', dy: rand(-2.6, 0.4), s: rand(D.s[0], D.s[1]),
    hp: D.hp, max: D.hp, st: 0, a: 0, dur: 0.6, dir: 1, wob: 0, lean: rand(-1, 1), fire: 0, smoke: 0, seed: randi(1, 9999), lx: 0, x: 0, y: 0 };
}
function mScnMake(zone, floor) {
  const boss = floor % 5 === 0, fi = (floor - 1) % 5;
  let z = zone;
  if (!MZSCENE[z.id]) z = pick(MZONES.filter(q => MZSCENE[q.id]));      // the Infinity Tower borrows a different place on every floor
  const key = MZSCENE[z.id], S = MSCENES[key];
  let mood = ['dawn', 'day', 'gold', 'dusk', 'boss'][fi];
  if (boss) mood = 'boss';
  else if (zone.endless) mood = pick(['dawn', 'day', 'gold', 'dusk', 'night', 'storm']);
  else if (Math.random() < (key === 'deck' ? 0.5 : fi ? 0.2 : 0)) mood = 'storm';
  else if (fi === 3 && Math.random() < 0.4) mood = 'night';
  const M = MMOODS[mood], tint = (c, m) => m ? mixHex(c, m[0], m[1]) : c, dream = (c, d, q) => zone.endless ? mixHex(c, d, q) : c;
  const sky0 = dream(tint(z.sky[0], M.top), zone.sky[0], 0.5), sky1 = dream(tint(z.sky[1], M.bot), zone.sky[1], 0.4);
  const hill = dream(z.hill, zone.hill, 0.5), ground = dream(z.ground, zone.ground, 0.45), edge = dream(z.edge, zone.edge, 0.45);
  const sc = { key, S, mood, M, floor, seed: 1 + ((Math.random() * 9000) | 0), sky0, sky1, hill, ground, edge,
    far: mixHex(hill, sky1, 0.52), mid: mixHex(hill, sky1, 0.24), tuft: mixHex(ground, '#1e1b2e', 0.3), tw: [],
    sea0: S.sea ? mixHex(S.sea[0], sky1, 0.3) : '', sea1: S.sea ? mixHex(S.sea[1], sky1, 0.2) : '',
    dk: M.dk, props: [], marks: [], clouds: [], t: 0, react: 0, bolt: 0, boltT: rand(1.5, 5), boltU: 0.5, boltK: 1,
    landU: Math.random() < 0.5 ? rand(0.2, 0.34) : rand(0.66, 0.8) };
  for (let i = 0; i < 5; i++) sc.tw.push(mixHex(ground, '#1e1b2e', 0.45 + i * 0.05));
  const heavy = M.rain || mood === 'boss', nc = Math.ceil((heavy ? 8 : randi(3, 6)) * (G.simple ? 0.5 : 1));
  for (let i = 0; i < nc; i++) sc.clouds.push({ u: rand(-0.1, 1.1), y: heavy ? rand(4, 60) : rand(20, 100), s: heavy ? rand(1.4, 2.3) : rand(0.8, 1.7), v: rand(0.004, 0.013) * (heavy ? 2.2 : 1) });
  const n = randi(8, 11), seen = {};
  for (let i = 0; i < n; i++) {      // spread along the back of the stage, leaving the middle clear for the tower
    const q = (i + 0.5 + rand(-0.32, 0.32)) / n, u = q < 0.5 ? lerp(0.015, 0.425, q * 2) : lerp(0.575, 0.985, (q - 0.5) * 2);
    let type = pick(S.props);
    for (let tries = 0; tries < 6 && S.one.includes(type) && seen[type]; tries++) type = pick(S.props);
    if (S.one.includes(type) && seen[type]) continue;
    seen[type] = 1;
    sc.props.push(mPropMake(type, u));
  }
  sc.props.sort((a, b) => a.dy - b.dy);
  mScnPlace(sc, mathLayout());
  return sc;
}
function mScnPlace(sc, L) { for (const p of sc.props) { p.x = p.u * L.SW; p.y = L.gy - M_GT + p.dy; } }
// the place behind whatever is on screen: the battle's own, or a random one behind the menus
function mScene() {
  const r = Mth.run;
  if (r && r.scene) return r.scene;
  return Mth.bg || (Mth.bg = mScnMake(pick(MZONES.filter(z => !z.endless)), randi(1, 4)));
}

// ---------- breaking things ----------
function mLater(t, fn) { if (Mth.run && t > 0.02) mAfter(t, fn); else fn(); }
function mMark(sc, type, x, dy, r, hot) {
  if (sc.marks.length > 22) sc.marks.shift();
  sc.marks.push({ type, u: x / mathLayout().SW, dy, r, hot: hot || 0, seed: randi(1, 9999) });
}
function mPropPick(sc) { const up = sc.props.filter(p => !p.st); return up.length ? pick(up) : null; }
function mPropKill(sc, p, dir) {
  if (p.st) return;
  const D = p.def, H = D.h * p.s;
  p.st = 1; p.a = 0; p.hp = 0; p.wob = 0; p.dir = dir || (Math.random() < 0.5 ? -1 : 1);
  if (Mth.run) Mth.run.smashed++;
  if (D.mode === 'shatter') {
    p.st = 2; burst(p.x, p.y - H * 0.3, D.kind, mN(14), 1.5); ring(p.x, p.y - H * 0.4, 44, '#ffffff', 0.25, 3);
    if (BURST[D.kind].add) sparks(p.x, p.y - H * 0.4, mN(10), BURST[D.kind].cols[0], 220);
    sfx(D.kind === 'rock' || D.kind === 'bone' || D.kind === 'gold' ? 'rock' : 'crystal', { gap: 0.06 });
    return;
  }
  p.dur = D.mode === 'fall' ? 0.5 : D.mode === 'topple' ? 0.85 : 0.75;
  burst(p.x, p.y - H * 0.4, D.kind, mN(8), 1.2);
  sfx(D.mode === 'fall' ? 'tree' : 'crumble', { gap: 0.12 });
}
function mPropHurt(sc, p, dmg, dir) {
  if (p.st) return;
  const D = p.def, H = D.h * p.s;
  p.hp -= dmg; p.wob = 1;
  if (p.hp <= 0) { mPropKill(sc, p, dir); return; }
  burst(p.x, p.y - H * 0.5, D.kind, mN(5), 0.9);
  if (D.burn) { p.smoke = 30; if (p.hp <= p.max / 2) p.fire = 30; }
}
// a shockwave along the ground: everything within reach is hit, the near things first
function mBlast(sc, x, rad, dmg) {
  for (const p of sc.props) {
    if (p.st) continue;
    const d = Math.abs(p.x - x);
    if (d > rad) continue;
    mLater(d / 700, () => mPropHurt(sc, p, d < rad * 0.55 ? dmg : Math.max(1, dmg - 1), p.x >= x ? 1 : -1));
  }
}
// a wall of water (or anything else) rolling in from the left: everything it has passed goes down
function mSweep(sc, x) { for (const p of sc.props) if (!p.st && p.x < x) { p.wet = true; mPropKill(sc, p, 1); if (Math.random() < 0.5) mMark(sc, 'puddle', p.x + rand(-20, 20), rand(-2, 22), rand(14, 26)); } }
// the ground shakes: everything wobbles, and a roar blows the windows out
function mScnRattle(sc, glass) {
  for (const p of sc.props) {
    if (p.st) continue;
    p.wob = 1;
    if (glass && p.def.lit) burst(p.x, p.y - p.def.h * p.s * 0.6, 'glass', mN(5), 1);
  }
  if (glass) sfx('glass');
}
function mPropLand(sc, p) {
  const D = p.def, H = D.h * p.s;
  p.st = 2;
  if (D.mode === 'fall') {
    const lx = p.x + p.dir * H * 0.6;
    burst(lx, p.y, D.kind, mN(10), 1.1); puff(lx, p.y - 4, 4, '#cfc8be', 8, 16); shake(4); sfx('step', { gap: 0.05 });
  } else if (D.mode === 'topple') {      // a tall thing comes down like a felled tree, and flattens what it lands on
    for (const k of [0.3, 0.65, 1]) { const lx = p.x + p.dir * H * k; burst(lx, p.y, D.kind, mN(8), 1.5); puff(lx, p.y - 4, 3, '#b9b0a4', 11, 22); }
    if (!p.wet) explosion(p.x + p.dir * H * 0.7, p.y - 8, 26, '#ff9a3c'); shake(13); sfx('boom', { gap: 0.08 });
    p.lx = p.dir * H * 0.7; p.fire = D.burn && !p.wet ? 4 : 0; p.smoke = p.wet ? 0 : 9;
    mMark(sc, 'scorch', p.x + p.lx, rand(-4, 6), 30);
    mBlast(sc, p.x + p.lx, 42, 2);
  } else {
    burst(p.x, p.y, D.kind, mN(12), 1.3); puff(p.x, p.y - 6, 6, '#b9b0a4', 12, 22); shake(8); sfx('rock', { gap: 0.06 });
    p.smoke = p.wet ? 0 : 8; p.fire = D.burn && !p.wet ? 3.5 : 0;      // (nothing burns after a wave)
  }
}
// the far scenery joins in when something enormous happens
function mScnReact(sc) {
  const L = mathLayout(), SW = L.SW, hy = L.gy - M_GT;
  sc.react = 0.001;
  if (sc.key === 'peak') {
    const x = sc.landU * SW, y = hy - 122; sfx('fire', { gap: 0.2 });
    for (let k = 0; k < mN(30); k++) part(x + rand(-16, 16), y, rand(-90, 90), rand(-330, -150), rand(0.8, 1.4), rand(3, 7), pick(['#ff8a2c', '#ffe36a', '#ff5a3c']), 3, { add: true, g: 260, grow: -3 });
  } else if (sc.S.sea) {
    sfx('splash');
    for (let i = 0; i < 4; i++) for (let k = 0; k < mN(8); k++) part(SW * (0.14 + i * 0.24) + rand(-5, 5), hy - 16, rand(-22, 22), rand(-230, -100), rand(0.6, 1), rand(2, 4), '#ffffff', 0, { g: 420 });
  } else if (sc.key === 'bamboo') {
    for (let k = 0; k < mN(40); k++) part(rand(-40, SW * 0.8), rand(0, hy), rand(140, 320), rand(-40, 70), rand(0.8, 1.5), rand(2, 3.5), pick(['#f7b4cf', '#fddbe8', '#ffffff']), 4, { drag: 0.6 });
  } else if (sc.key === 'works') {
    for (let k = 0; k < 3; k++) mLater(0.03 + k * 0.15, () => explosion(rand(40, SW - 40), hy - rand(30, 90), 22, '#ff9a3c'));
  } else {
    for (let k = 0; k < mN(40); k++) part(rand(0, SW), hy - rand(0, 70), rand(-20, 20), -rand(40, 130), rand(0.8, 1.6), rand(1.5, 3), pick(['#9dffd8', '#d8ff8a', '#b98cff']), 0, { add: true, drag: 0.5 });
  }
}

function mScnUpdate(sc, dt) {
  const L = mathLayout();
  sc.t += dt; mScnPlace(sc, L);
  for (const c of sc.clouds) { c.u += c.v * dt; if (c.u > 1.25) c.u = -0.25; }
  if (sc.react > 0) { sc.react += dt; if (sc.react > 1.2) sc.react = 0; }
  if (sc.M.rain || sc.mood === 'boss') {      // lightning far away
    sc.boltT -= dt;
    if (sc.boltT <= 0) { sc.boltT = rand(2.5, 7); sc.bolt = 0.001; sc.boltU = rand(0.08, 0.92); sc.boltK = randi(1, 99); }
  }
  if (sc.bolt > 0) { sc.bolt += dt; if (sc.bolt > 0.35) sc.bolt = 0; }
  for (const m of sc.marks) if (m.hot > 0) m.hot = Math.max(0, m.hot - dt * 0.35);
  const few = G.simple ? 0.45 : 1;
  for (const p of sc.props) {
    const D = p.def, H = D.h * p.s, hw = D.w * p.s;
    if (p.wob > 0) p.wob = Math.max(0, p.wob - dt * 2.4);
    if (p.st === 1) {
      p.a += dt;
      if (D.mode === 'crumble' && Math.random() < dt * 24 * few) puff(p.x + rand(-hw, hw), p.y - 3, 1, '#b9b0a4', 8, 14);
      if (p.a >= p.dur) mPropLand(sc, p);
    }
    const top = p.st === 2 ? 9 : H * 0.75, ox = p.st === 2 && p.lx && Math.random() < 0.5 ? p.lx : 0;
    if (p.fire > 0) {
      p.fire -= dt;
      if (Math.random() < dt * 11 * few) part(p.x + ox + rand(-hw, hw) * 0.7, p.y - rand(3, top), rand(-8, 8), -rand(40, 80), rand(0.35, 0.6), rand(3, 6), pick(['#ff8a2c', '#ffe36a', '#ff5a3c']), 3, { add: true, grow: -7 });
    }
    if (p.smoke > 0) {
      p.smoke -= dt;
      if (Math.random() < dt * 4.5 * few) part(p.x + ox + rand(-6, 6), p.y - top, rand(6, 22), -rand(24, 46), rand(1.2, 2), rand(5, 9), '#4a4650', 3, { grow: 9, drag: 0.4 });
    }
  }
}

// ---------- drawing ----------
function mPropDraw(ctx, sc, p, pass) {
  const D = p.def, s = p.s, H = D.h * s, hw = D.w * s;
  if (pass) {      // the second pass, after dark: lit windows
    if (p.st || !p.lit) return;
    ctx.save(); ctx.translate(p.x, p.y);
    if (p.hp < p.max) ctx.rotate(p.lean * (1 - p.hp / p.max) * 0.09);
    spr(ctx, p.lit, 0, 0, s); ctx.restore();
    return;
  }
  if (p.st === 2) {      // what is left of it
    if (D.mode === 'fall') { if (D.stump) { rrect(ctx, p.x - 3 * s, p.y - 6.5 * s, 6 * s, 6 * s, 1.5); fs(ctx, D.stump, 1.4); } }
    else if (D.mode !== 'shatter' || D.rubble) {
      const rs = clamp(hw / 13, 0.8, 2.4);
      spr(ctx, 'rubble' + (p.v & 3), p.x, p.y + 5 * rs, rs);
      if (hw > 30) spr(ctx, 'rubble' + ((p.v + 1) & 3), p.x + hw * 0.5, p.y + 4 * rs, rs * 0.8);
      if (p.lx) spr(ctx, 'rubble' + ((p.v + 2) & 3), p.x + p.lx, p.y + 5 * rs, rs * 1.1);
    }
    return;
  }
  ctx.save(); ctx.translate(p.x, p.y);
  if (p.st === 1) {
    const q = p.a / p.dur;
    if (D.mode === 'crumble') {      // it sinks into its own dust
      ctx.beginPath(); ctx.rect(-hw - 50, -H - 60, hw * 2 + 100, H + 61); ctx.clip();
      ctx.translate(rand(-1.6, 1.6), q * q * H * 1.1); ctx.rotate(p.dir * q * 0.12);
    } else ctx.rotate(p.dir * q * q * 1.54);
  } else {
    if (p.wob > 0) ctx.rotate(Math.sin(p.wob * 24) * p.wob * (D.mode === 'crumble' ? 0.03 : 0.07));
    if (p.hp < p.max) ctx.rotate(p.lean * (1 - p.hp / p.max) * (D.mode === 'fall' ? 0.22 : 0.09));
  }
  spr(ctx, p.name, 0, 0, s);
  if (p.hp < p.max && D.crack) {      // cracks and blown-out holes
    const rr = mulberry32(p.seed), lost = p.max - p.hp;
    ctx.strokeStyle = 'rgba(24,18,34,0.78)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < Math.min(6, lost * 2); i++) {
      let x = (rr() - 0.5) * hw * 1.4, y = -H * (0.2 + rr() * 0.65);
      ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (rr() - 0.5) * hw * 0.8; y += H * 0.09 * (0.5 + rr()); ctx.lineTo(x, y); }
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(24,18,34,0.62)';
    for (let i = 0; i < lost; i++) { ell(ctx, (rr() - 0.5) * hw * 1.1, -H * (0.25 + rr() * 0.5), (2.4 + rr() * 2.4) * s, (2 + rr() * 1.6) * s, rr() * 3); ctx.fill(); }
  }
  ctx.restore();
}

function mScnSky(ctx, sc, L, t) {
  const SW = L.SW, hy = L.gy - M_GT, M = sc.M, sd = sc.seed;
  if (M.stars) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < (G.simple ? 22 : 46); i++) { const tw = 0.6 + 0.4 * Math.sin(t * (1 + hash2(i, 3, sd) * 2) + i), q = (0.8 + hash2(i, 4, sd)) * tw; ctx.globalAlpha = 0.35 + 0.6 * tw; ctx.fillRect(hash2(i, 1, sd) * SW, hash2(i, 2, sd) * hy * 0.8, q, q); }
    ctx.globalAlpha = 1;
  }
  if (M.sun) {
    const x = M.sun[0] * SW, y = M.sun[1] * hy, low = M.sun[1] > 0.6, c = low ? '#ffbe6e' : '#fff3b8';
    if (!G.simple) mGlowDisc(ctx, x, y, low ? 120 : 86, c, low ? 0.5 : 0.4);
    circ(ctx, x, y, low ? 30 : 22); ctx.fillStyle = c; ctx.fill();
  } else if (M.moon) {
    const x = SW * 0.72, y = hy * 0.27;
    if (!G.simple) mGlowDisc(ctx, x, y, 84, M.moon, 0.32);
    circ(ctx, x, y, 24); ctx.fillStyle = M.moon; ctx.fill();
    ctx.fillStyle = 'rgba(30,27,46,0.14)'; for (const [dx, dy, rr] of [[-8, -5, 6], [7, 4, 4.5], [-2, 10, 3.5]]) { circ(ctx, x + dx, y + dy, rr); ctx.fill(); }
  }
  if (sc.bolt > 0) {
    const a = 1 - sc.bolt / 0.35, x = sc.boltU * SW;
    if (!(G.settings && G.settings.shake === false)) { ctx.fillStyle = 'rgba(255,255,255,' + (0.16 * a).toFixed(3) + ')'; ctx.fillRect(-80, -80, SW + 160, hy + 80); }
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * a).toFixed(3) + ')'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x, -10);
    for (let i = 1; i <= 6; i++) ctx.lineTo(x + (hash2(i, sc.boltK, 5) - 0.5) * 46, hy * 0.78 * i / 6);
    ctx.stroke();
  }
  ctx.fillStyle = M.cloud; ctx.globalAlpha = 0.88;
  for (const c of sc.clouds) {
    const x = c.u * SW, s = c.s;
    ctx.beginPath();
    for (const k of M_CLOUD) { ctx.moveTo(x + (k[0] + k[2]) * s, c.y + k[1] * s); ctx.arc(x + k[0] * s, c.y + k[1] * s, k[2] * s, 0, TAU); }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function mScnFar(ctx, sc, L, t) {
  const SW = L.SW, hy = L.gy - M_GT, sd = sc.seed, S = sc.S, h = (i, k) => hash2(i, k, sd);
  const pulse = sc.react > 0 ? Math.sin(Math.min(1, sc.react / 1.2) * Math.PI) : 0;
  if (S.far === 'hills') {
    ctx.fillStyle = sc.far; for (let i = 0; i < 5; i++) { ell(ctx, SW * (0.1 + i * 0.2 + (h(i, 1) - 0.5) * 0.12), hy + 6, SW * (0.13 + 0.07 * h(i, 2)), 50 + 46 * h(i, 3)); ctx.fill(); }
    if (S.land) { ctx.globalAlpha = 0.92; spr(ctx, S.land, sc.landU * SW, hy + 6, 0.62); ctx.globalAlpha = 1; }
    ctx.fillStyle = sc.mid; for (let i = 0; i < 6; i++) { ell(ctx, SW * (i * 0.2 + (h(i, 4) - 0.5) * 0.1), hy + 6, SW * (0.1 + 0.06 * h(i, 5)), 20 + 26 * h(i, 6)); ctx.fill(); }
  } else if (S.far === 'peaks') {
    const ridge = (col, k0, lo, hi, n) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-60, hy + 6);
      for (let i = 0; i <= n; i++) ctx.lineTo(SW * i / n + (h(i, k0) - 0.5) * SW / n * 0.6, hy - (i % 2 ? hi : lo) * (0.6 + 0.6 * h(i, k0 + 1)));
      ctx.lineTo(SW + 60, hy + 6); ctx.fill();
    };
    ridge(sc.far, 1, 30, 105, 12);
    if (S.land) {      // the volcano smokes all the time, and erupts when something enormous happens
      const x = sc.landU * SW, y = hy + 6 - 127;
      ctx.fillStyle = '#5a5058';
      for (let k = 0; k < 4; k++) { const u = (t * 0.11 + k / 4) % 1; ctx.globalAlpha = (1 - u) * 0.4; circ(ctx, x + Math.sin(k * 3 + u * 4) * 8 + u * 34, y - u * 74, 8 + u * 15); ctx.fill(); }
      ctx.globalAlpha = 1;
      spr(ctx, S.land, x, hy + 6, 0.95);
      if (pulse > 0 && !G.simple) mGlowDisc(ctx, x, y, 50 + 70 * pulse, '#ff8a2c', 0.8 * pulse);
    }
    ridge(sc.mid, 3, 12, 48, 16);
  } else if (S.far === 'skyline') {
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 15 : 12, bw = SW / n;
      const at = (i) => [i * bw + bw * 0.5 * h(i, 5 + layer), bw * (0.55 + 0.4 * h(i, 1 + layer)), (layer ? 26 : 60) + (layer ? 44 : 70) * h(i, 3 + layer)];
      ctx.fillStyle = layer ? sc.mid : sc.far; ctx.beginPath();
      for (let i = 0; i < n; i++) { const [x, w, hh] = at(i); ctx.rect(x, hy - hh, w, hh + 6); if (!layer && h(i, 9) < 0.4) ctx.rect(x + w * 0.3, hy - hh - 24, w * 0.18, 24); }
      ctx.fill();
      ctx.fillStyle = sc.dk > 0.2 ? 'rgba(255,220,130,0.75)' : 'rgba(255,255,255,0.16)'; ctx.beginPath();
      for (let i = 0; i < n; i++) { const [x, w, hh] = at(i); for (let k = 0; k < 3; k++) if (h(i * 7 + k, 11 + layer) < 0.6) ctx.rect(x + w * (0.18 + 0.26 * k), hy - hh * (0.3 + 0.55 * h(i * 5 + k, 13)), 2.6, 3.2); }
      ctx.fill();
      if (!layer) {      // chimney smoke
        ctx.fillStyle = sc.mid;
        for (let i = 0; i < n; i++) {
          if (h(i, 9) >= 0.4) continue;
          const [x, w, hh] = at(i);
          for (let k = 0; k < 3; k++) { const u = (t * 0.13 + k / 3 + h(i, 15)) % 1; ctx.globalAlpha = (1 - u) * 0.5; circ(ctx, x + w * 0.39 + u * 26, hy - hh - 26 - u * 46, 5 + u * 11); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
      }
    }
  } else if (S.far === 'shrooms') {
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const x = SW * ((i + 0.25 + 0.5 * h(i, 1 + layer)) / n), hh = (layer ? 32 : 78) + (layer ? 40 : 62) * h(i, 3 + layer), cw = hh * (0.42 + 0.2 * h(i, 5 + layer));
        ctx.fillStyle = layer ? sc.mid : sc.far;
        ctx.fillRect(x - cw * 0.13, hy - hh, cw * 0.26, hh + 6);
        ctx.beginPath(); ctx.ellipse(x, hy - hh, cw, cw * 0.55, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(157,255,216,' + clamp(0.32 + 0.22 * Math.sin(t * 1.3 + i * 2 + layer) + pulse * 0.45, 0, 1).toFixed(2) + ')';
        for (let k = 0; k < 3; k++) { circ(ctx, x + (k - 1) * cw * 0.5, hy - hh - cw * (0.2 + 0.12 * (k % 2)), 1.6 + cw * 0.05); ctx.fill(); }
      }
    }
  } else {      // the sea, with islands or warships on the horizon
    const y0 = hy - 34, ships = S.far === 'ships';
    ctx.fillStyle = sc.far;
    if (!ships) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(SW * (0.14 + i * 0.36 + (h(i, 1) - 0.5) * 0.14), y0 + 2, SW * (0.07 + 0.08 * h(i, 2)), 14 + 34 * h(i, 3), 0, Math.PI, TAU); ctx.fill(); }
    else for (let i = 0; i < 3; i++) {
      const x = SW * (0.12 + i * 0.36 + (h(i, 1) - 0.5) * 0.12), y = y0 + 3 + Math.sin(t * 0.9 + i * 2) * 1.2, w = 44 + 30 * h(i, 2);
      ctx.beginPath(); ctx.moveTo(x - w, y - 9); ctx.lineTo(x + w * 1.15, y - 9); ctx.lineTo(x + w * 0.9, y); ctx.lineTo(x - w * 0.85, y); ctx.closePath();
      ctx.rect(x - w * 0.35, y - 21, w * 0.6, 12); ctx.rect(x - w * 0.12, y - 31, w * 0.2, 10); ctx.rect(x - w * 0.03, y - 45, 2.2, 14); ctx.rect(x + w * 0.5, y - 14, w * 0.3, 5);
      ctx.fill();
    }
    ctx.fillStyle = sc.sea0; ctx.fillRect(-80, y0, SW + 160, 44);
    ctx.strokeStyle = sc.sea1; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.75; ctx.beginPath();
    ctx.moveTo(-80, y0 + 0.6); ctx.lineTo(SW + 80, y0 + 0.6);
    for (let i = 0; i < 26; i++) {
      const row = i % 4, y = y0 + 6 + row * 7.5, w = 6 + row * 3 + 6 * h(i, 8), x = ((h(i, 7) * (SW + 60) + t * (5 + row * 5) * (ships ? 2.2 : 1)) % (SW + 60)) - 30;
      ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 2 - row * 0.6, x + w, y);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
    if (pulse > 0) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 4; i++) { ell(ctx, SW * (0.14 + i * 0.24), y0 + 12 - pulse * 26, 4 + pulse * 3, pulse * 30); ctx.fill(); } }
  }
}

function mScnGround(ctx, sc, L, t) {
  const SW = L.SW, gy = L.gy, hy = gy - M_GT, sd = sc.seed, dec = sc.S.decor, h = (i, k) => hash2(i, k, sd);
  ctx.fillStyle = sc.ground; ctx.fillRect(-80, hy, SW + 160, G.H / L.zf + 120);
  ctx.fillStyle = sc.edge; ctx.fillRect(-80, hy, SW + 160, 3.8);
  if (dec === 'steel' || dec === 'slabs') {      // plates with staggered joins
    const rows = [hy + 12, hy + 26, hy + 46, hy + 72, hy + 104];
    ctx.strokeStyle = 'rgba(30,27,46,0.2)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let j = 0; j < 4; j++) {
      ctx.moveTo(-80, rows[j]); ctx.lineTo(SW + 80, rows[j]);
      for (let i = 0; i < 9; i++) { const x = (i + (j % 2) * 0.5 + 0.2 * h(i, j)) * SW / 8; ctx.moveTo(x, rows[j]); ctx.lineTo(x + (x - SW / 2) * 0.05, rows[j + 1]); }
    }
    ctx.stroke();
    if (dec === 'steel') {      // hazard stripes along the edge of the deck
      ctx.fillStyle = '#ffd21e'; ctx.fillRect(-80, hy, SW + 160, 3.8);
      ctx.fillStyle = '#1e1b2e'; ctx.beginPath();
      for (let x = -80; x < SW + 80; x += 12) { ctx.moveTo(x, hy + 3.8); ctx.lineTo(x + 3.8, hy); ctx.lineTo(x + 9.8, hy); ctx.lineTo(x + 6, hy + 3.8); ctx.closePath(); }
      ctx.fill();
    }
  } else if (dec === 'sand') {
    ctx.fillStyle = 'rgba(150,110,50,0.3)'; ctx.beginPath();
    for (let i = 0; i < 34; i++) ctx.rect(h(i, 31) * SW, hy + 6 + h(i, 32) * 90, 1.8, 1.2);
    ctx.fill();
    ctx.fillStyle = '#fff6ea'; ctx.strokeStyle = 'rgba(30,27,46,0.5)'; ctx.lineWidth = 0.8;
    for (let i = 0; i < 5; i++) { const x = h(i, 33) * SW, y = hy + 12 + h(i, 34) * 70; ctx.beginPath(); ctx.arc(x, y, 2.6, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  } else if (dec === 'grass') {
    ctx.strokeStyle = sc.tuft; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < 26; i++) { const x = h(i, 31) * SW, y = hy + 9 + h(i, 32) * 90; ctx.moveTo(x - 2.6, y - 4); ctx.lineTo(x, y); ctx.lineTo(x, y - 5.6); ctx.moveTo(x, y); ctx.lineTo(x + 2.6, y - 4); }
    ctx.stroke();
  } else if (dec === 'pools') {
    for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(120,255,214,' + (0.3 + 0.13 * Math.sin(t * 1.5 + i * 2)).toFixed(2) + ')'; ell(ctx, (i + 0.2 + 0.6 * h(i, 31)) * SW / 5, gy + 12 + h(i, 32) * 46, 16 + 18 * h(i, 33), 2.6 + 2.4 * h(i, 34)); ctx.fill(); }
  } else if (dec === 'lava') {      // glowing cracks in the rock
    for (const [col, w] of [['#ff6a1c', 2.6 + 0.7 * Math.sin(t * 2.2)], ['#ffe680', 0.9]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        let x = (i + 0.5 * h(i, 31)) * SW / 5, y = gy + 8 + h(i, 32) * 44;
        ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += 10 + 16 * h(i * 4 + k, 33); y += (h(i * 4 + k, 34) - 0.5) * 9; ctx.lineTo(x, y); }
      }
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(30,27,46,0.1)'; for (let i = 0; i < 8; i++) { ell(ctx, SW * h(i, 21), gy + 11 + 80 * h(i, 22), 16 + 27 * h(i, 23), 2.7); ctx.fill(); }
  // what the battle has done to the ground
  for (const m of sc.marks) {
    const x = m.u * SW, y = gy + m.dy, rr = m.r, rm = mulberry32(m.seed);
    if (m.type === 'puddle') {
      ell(ctx, x, y, rr, rr * 0.22); ctx.fillStyle = 'rgba(150,215,255,0.5)'; ctx.fill();
      ell(ctx, x - rr * 0.25, y - rr * 0.05, rr * 0.4, rr * 0.06); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
      continue;
    }
    if (m.type !== 'crack') { ell(ctx, x, y, rr, rr * 0.3); ctx.fillStyle = m.type === 'scorch' ? 'rgba(24,18,34,0.3)' : 'rgba(24,18,34,0.4)'; ctx.fill(); }
    if (m.type === 'scorch') continue;
    const in0 = m.type === 'crater' ? 0.9 : 0.1;
    if (m.type === 'crater') { ell(ctx, x, y + rr * 0.05, rr * 0.66, rr * 0.17); ctx.fillStyle = 'rgba(24,18,34,0.5)'; ctx.fill(); }
    if (m.hot > 0) { ell(ctx, x, y + rr * 0.05, rr * 0.6, rr * 0.15); ctx.fillStyle = 'rgba(255,130,40,' + (0.7 * m.hot).toFixed(2) + ')'; ctx.fill(); }
    ctx.strokeStyle = 'rgba(24,18,34,0.5)'; ctx.lineWidth = 1.3; ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = rm() * TAU; let px = x + Math.cos(a) * rr * in0, py = y + Math.sin(a) * rr * in0 * 0.3;
      ctx.moveTo(px, py);
      for (let q = 0; q < 2; q++) { const a2 = a + (rm() - 0.5) * 1.2; px += Math.cos(a2) * rr * 0.45; py += Math.sin(a2) * rr * 0.13; ctx.lineTo(px, py); }
    }
    ctx.stroke();
  }
}

// little things in the air: birds, petals, embers, fireflies
function mScnAmbient(ctx, sc, L, t) {
  const SW = L.SW, gy = L.gy, sd = sc.seed, amb = sc.S.amb, h = (i, k) => hash2(i, k, sd), n0 = G.simple ? 0.5 : 1;
  if (amb === 'birds') {
    if (sc.M.rain || sc.dk > 0.4) return;
    const up = sc.react > 0 ? sc.react * 70 : 0;      // a big hit sends them scattering
    ctx.strokeStyle = 'rgba(30,27,46,0.7)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = ((h(i, 41) * (SW + 80) + t * (16 + 8 * h(i, 42))) % (SW + 80)) - 40, y = 40 + 60 * h(i, 43) + Math.sin(t * 0.8 + i) * 5 - up, f = Math.sin(t * (up ? 18 : 9) + i * 2) * 3.5;
      ctx.moveTo(x - 6, y - f); ctx.quadraticCurveTo(x - 3, y - 1.5, x, y); ctx.quadraticCurveTo(x + 3, y - 1.5, x + 6, y - f);
    }
    ctx.stroke();
  } else if (amb === 'petals') {
    ctx.fillStyle = '#ffc4dc'; ctx.beginPath();
    for (let i = 0; i < 18 * n0; i++) {
      const x = ((h(i, 41) * SW + t * (14 + 12 * h(i, 42)) + Math.sin(t * 1.5 + i) * 8) % (SW + 20)) - 10, y = (h(i, 43) * (gy + 10) + t * (18 + 14 * h(i, 44))) % (gy + 10);
      ctx.moveTo(x + 2.4, y); ctx.ellipse(x, y, 2.4, 1.3, 0, 0, TAU);
    }
    ctx.fill();
  } else if (amb === 'embers') {
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ff9a3c'; ctx.beginPath();
    for (let i = 0; i < 20 * n0; i++) {
      const y = gy - ((h(i, 43) * gy + t * (16 + 24 * h(i, 44))) % gy), x = h(i, 41) * SW + Math.sin(t * 1.2 + i * 1.7) * 9, q = 0.9 + 1.3 * h(i, 45);
      ctx.rect(x, y, q, q);
    }
    ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  } else if (amb === 'fireflies') {
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#d8ff8a'; ctx.beginPath();
    for (let i = 0; i < 16 * n0; i++) {
      const x = h(i, 41) * SW + Math.sin(t * 0.6 + i) * 24, y = gy - 16 - h(i, 43) * 120 + Math.cos(t * 0.8 + i * 2) * 10, q = 0.6 + 1.5 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.3));
      ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU);
    }
    ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }
}
// rain falls in front of everything
function mScnRain(ctx, sc, L, t) {
  if (!sc.M.rain) return;
  const SW = L.SW, sd = sc.seed, H = G.H / L.zf + 20, n = G.simple ? 26 : 56;
  ctx.strokeStyle = 'rgba(210,228,255,0.36)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const y = (hash2(i, 52, sd) * H + t * (420 + 160 * hash2(i, 53, sd))) % H, x = hash2(i, 51, sd) * (SW + 90) - y * 0.23;
    ctx.moveTo(x, y); ctx.lineTo(x - 3.5, y + 15);
  }
  ctx.stroke();
}
// the tower itself, with a lit window for every floor you have beaten
function mScnTower(ctx, sc, L, r, t) {
  const U = 1 / 1.85, floors = 5, at = r ? (r.floor - 1) % 5 : -1, tw = 150 * U, th = 52 * U, tx = L.SW / 2, gy = L.gy, top = gy - floors * th;
  for (let i = 0; i < floors; i++) {
    const w = tw * (1 - i * 0.1), y = gy - (i + 1) * th;
    ctx.fillStyle = sc.tw[i]; rrect(ctx, tx - w / 2, y, w, th + 1, 6 * U); ctx.fill();
    ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 3 * U; ctx.stroke();
    const lit = r && (i < at || (r.phase === 'down' && i === at)), now = r && i === at && r.phase !== 'down';
    ctx.fillStyle = lit ? '#ffe14a' : now ? alpha('#ff6a3c', 0.55 + 0.45 * Math.sin(t * 5)) : 'rgba(20,18,40,0.6)';
    rrect(ctx, tx - 13 * U, y + 13 * U, 26 * U, 26 * U, 6 * U); ctx.fill();
  }
  ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 4 * U; ctx.beginPath(); ctx.moveTo(tx, top); ctx.lineTo(tx, top - 46 * U); ctx.stroke();
  ctx.fillStyle = '#ff6a3c'; ctx.beginPath(); ctx.moveTo(tx, top - 46 * U); ctx.lineTo(tx + (30 + 4 * Math.sin(t * 3)) * U, top - 36 * U); ctx.lineTo(tx, top - 26 * U); ctx.fill();
}

// Everything behind the fighters. cz, cox, coy: the camera punch that mathRender works out
function mScnDraw(ctx, sc, L, r, t, cz, cox, coy) {
  const W = G.W, H = G.H, ZF = L.zf * G.dpr * cz, sx = (G.shakeX || 0) * G.dpr, sy = (G.shakeY || 0) * G.dpr;
  ctx.setTransform(G.dpr * cz, 0, 0, G.dpr * cz, cox, coy);
  const g = ctx.createLinearGradient(0, 0, 0, L.gy * L.zf); g.addColorStop(0, sc.sky0); g.addColorStop(1, sc.sky1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setTransform(ZF, 0, 0, ZF, cox + sx * 0.3, coy + sy * 0.3);      // far away things shake less
  mScnSky(ctx, sc, L, t);
  mScnFar(ctx, sc, L, t);
  ctx.setTransform(ZF, 0, 0, ZF, cox + sx, coy + sy);
  for (const p of sc.props) mPropDraw(ctx, sc, p, 0);
  mScnTower(ctx, sc, L, r, t);
  mScnGround(ctx, sc, L, t);
  mScnAmbient(ctx, sc, L, t);
  if (sc.dk > 0.02) {      // evening and night: one plain tint over everything, then the lights come on
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.fillStyle = 'rgba(14,10,40,' + (sc.dk * 0.5).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    if (sc.dk > 0.25) { ctx.setTransform(ZF, 0, 0, ZF, cox + sx, coy + sy); for (const p of sc.props) mPropDraw(ctx, sc, p, 1); }
  }
}
// between floors a comic-book wipe covers the change of scenery. u: 0 to 1, closing: true while it covers up
function mScnWipe(ctx, u, closing) {
  const W = G.W, H = G.H, sl = H * 0.35, bw = W * 0.07, e = closing ? easeIn(u) : easeOut(u);
  const X = closing ? lerp(-sl - 2 * bw, W, e) : lerp(-sl, W + 2 * bw, e);
  const bands = closing ? [[2 * bw, '#ffe14a'], [bw, '#ff6a3c'], [0, '#1e1b2e']] : [[-2 * bw, '#ffe14a'], [-bw, '#ff6a3c'], [0, '#1e1b2e']];
  for (const [off, col] of bands) {
    const x = X + off;
    ctx.fillStyle = col; ctx.beginPath();
    if (closing) { ctx.moveTo(-10, -10); ctx.lineTo(x + sl, -10); ctx.lineTo(x, H + 10); ctx.lineTo(-10, H + 10); }
    else { ctx.moveTo(x + sl, -10); ctx.lineTo(W + 10, -10); ctx.lineTo(W + 10, H + 10); ctx.lineTo(x, H + 10); }
    ctx.fill();
  }
}
