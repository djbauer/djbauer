'use strict';
// ============================================================
//  game.js - the conductor. It starts everything up, reads the
//  keyboard, runs the main loop 60 times a second, decides when
//  the army shows up, tracks missions, and saves your game.
// ============================================================

const KEYMAP = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  attack: ['KeyJ', 'Space', 'KeyZ'], dash: ['ShiftLeft', 'ShiftRight'], s1: ['KeyK', 'KeyX'], s2: ['KeyL', 'KeyC'], ult: ['KeyI', 'KeyV'],
  interact: ['KeyE', 'Enter'], map: ['KeyM'], berry: ['KeyH', 'Digit1'], snack: ['KeyN', 'Digit2'], bubble: ['KeyB', 'Digit3'], sail: ['KeyT'], pause: ['Escape', 'KeyP'],
};
const PADMAP = { attack: 0, dash: 1, s1: 2, s2: 3, interact: 4, ult: 5, map: 8, pause: 9, up: 12, down: 13, left: 14, right: 15 };
function held(a) { for (const c of KEYMAP[a]) if (G.keys[c]) return true; return !!G.keys['Pad_' + a]; }
function pressed(a) { for (const c of KEYMAP[a]) if (G.just[c]) return true; return !!G.just['Pad_' + a]; }

// Every guarded place in the land you are in: the cities plus a few army bases.
// These lists are rebuilt each time you travel to another land.
let GUARDS = [], BOSS_AT = {};
function buildGuards() {
  GUARDS = CITIES.map(c => ({ x: c.x, y: c.y, r: c.r, tier: c.tier, list: LAND.army.garrison[c.tier].slice(0, 3 + Math.floor(c.r * 0.8)) }));
  const spot = (s, r) => ({ x: s.x + 0.5, y: s.y + 0.5, r });
  let lairs;
  if (LAND.id === 'japan') {
    GUARDS.push(
      { x: SITES.lab.x, y: SITES.lab.y + 2, r: 5, tier: 2, list: ['soldier', 'soldier', 'tank', 'maser', 'soldier', 'tank'] },
      { x: SITES.plant.x, y: SITES.plant.y, r: 5, tier: 3, list: ['tank', 'maser', 'soldier', 'soldier', 'artillery'] },
      { x: SITES.airbase.x, y: SITES.airbase.y, r: 6, tier: 3, list: ['heli', 'heli', 'tank', 'missile', 'soldier', 'soldier'] },
      { x: SITES.naval.x, y: SITES.naval.y, r: 7, tier: 4, list: ['ship', 'ship', 'tank', 'artillery', 'soldier'] });
    lairs = { ravok: { x: 190.5, y: 100.5, r: 12 }, glacius: spot(SITES.arena, 9), mecha: spot(SITES.mecha, 15) };
  } else {
    GUARDS.push({ x: SITES.cages.x, y: SITES.cages.y + 3, r: 6, tier: 3, list: ['bot', 'bot', 'zapper', 'walker', 'bot', 'drone'] });
    lairs = { scrapking: spot(SITES.scrap, 9), venomaw: spot(SITES.mire, 9), igneox: spot(SITES.crater, 9), core: spot(SITES.core, 10) };
  }
  BOSS_AT = {};
  for (const id of Object.keys(lairs)) { BOSS_AT[id] = lairs[id]; BOSS_AT[id].m = MISSIONS.findIndex(m => m.goal.type === 'boss' && m.goal.id === id); }
}

// ---------- the two lands ----------
// Each land keeps its own map, shrines and relics. The second land is only built when you first need it.
function landState(n) {
  if (!G.lands[n]) {
    const world = generateWorld(n);
    G.lands[n] = { world, shrines: SHRINES.map((s, i) => i === 0), relics: RELIC_NAMES.map(() => false), lastShrine: 0 };
  }
  return G.lands[n];
}
function setLand(n) {
  if (G.lands[G.land]) G.lands[G.land].lastShrine = G.lastShrine || 0;
  const L = landState(n);
  useLand(n);
  G.land = n; G.world = L.world; G.shrines = L.shrines; G.relics = L.relics; G.lastShrine = L.lastShrine;
  buildGuards(); G.garrison = GUARDS.map(() => ({ live: false, dead: {} }));
  clearChunks(); buildMapCanvas(); buildProps();
  G.place = ''; G.placeT = 0; G.regionT = 0; G.mapSel = undefined;
}
function totalRelics() { return G.lands.reduce((a, L) => a + (L ? L.relics.filter(Boolean).length : 0), 0); }
function withLoading(text, fn) {
  const el = $('loading'); el.textContent = text; el.style.display = 'flex';
  setTimeout(() => { try { fn(); } finally { el.style.display = 'none'; } }, 50);
}
function travelLand(n) {
  const p = G.player;
  if (!p || p.dead || !G.flags.won || G.boss || !LANDS[n] || G.state === 'travel') return;
  if (p.beam) stopBeam(p);
  saveGame(); sfx('wave');
  G.state = 'travel'; showScreen(null);
  withLoading('Swimming to ' + LANDS[n].name + '...', () => {
    clearThreats(); G.pickups.length = 0; G.creatures.length = 0; fxReset(); abilReset();
    setLand(n);
    if (n === 1) G.flags.isles = true;
    placeAtShrine(-1);
    p.kx = p.ky = 0; p.ultT = p.stormT = p.rollT = p.dashT = p.shieldT = p.cycloneT = p.eruptT = 0; p.hp = p.maxHp; p.en = p.maxEn;
    if (G.pip) { G.pip.x = p.x - 30; G.pip.y = p.y; }
    enterWorld();
    sfx('gong'); flash('#bff4ff', 0.9);
    banner(n === 1 ? 'THE TITAN ISLES' : 'JAPAN', n === 1 ? 'Chapter 2: a whole new land to explore!' : 'Welcome back!', 3.5);
    missionEvent('land'); saveGame();
  });
}
const HINTS = [
  [3, 'Move with W A S D or the arrow keys.', null], [11, 'Press J or SPACE to attack. Three hits make a combo!', 'claw'],
  [22, 'Press SHIFT to dash. You can smash right through things.', 'boot'], [34, 'Press K for your special move.', 'bolt'], [50, 'Press M to see the map.', 'torii'],
];

// ---------- settings ----------
function loadSettings() {
  G.settings = { sfx: 0.8, music: 0.6, difficulty: 'normal', shake: true };
  try { Object.assign(G.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { /* use defaults */ }
  if (!DIFFICULTY[G.settings.difficulty]) G.settings.difficulty = 'normal';
}
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(G.settings)); } catch (e) { /* private mode */ } setVolumes(); }

// ---------- starting up ----------
function resize() {
  const W = window.innerWidth, H = window.innerHeight;
  G.W = W; G.H = H;
  G.dpr = Math.max(0.6, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((G.simple ? 0.75e6 : 3.7e6) / (W * H))) * (G.quality || 1));
  G.canvas.width = Math.round(W * G.dpr); G.canvas.height = Math.round(H * G.dpr);
  G.baseZoom = clamp(Math.min(H / (15.5 * TILE), W / (19 * TILE)), 0.9, 3.4);
  if (!G.zoom) G.zoom = G.baseZoom;
  setChunkRes();
}
function boot() {
  G.canvas = $('game');
  G.keys = {}; G.just = {}; G.lights = []; G.drawList = []; G.toasts = []; G.story = []; G.banner = null;
  G.time = 0; G.realT = 0; G.dayT = 0.08; G.cam = { x: 0, y: 0 }; G.player = null; G.state = 'title';
  loadSettings();
  // Small computers (most Chromebooks) get pictures that use less memory. You cannot see the difference on their screens.
  // Simple graphics goes further: the processor paints the screen instead of the graphics chip, and there is no night or weather.
  G.simple = !!G.settings.simple;
  G.lowMem = G.simple || (navigator.deviceMemory || 8) <= 4 || /\bCrOS\b/.test(navigator.userAgent || '');
  G.ctx = ctx2d(G.canvas, G.simple);
  G.canvas.addEventListener('contextlost', (e) => e.preventDefault());
  G.canvas.addEventListener('contextrestored', rebuildGraphics);
  SPR_RES = G.lowMem ? 2 : 3;
  resize();
  window.addEventListener('resize', resize);
  buildObjectSprites();
  G.lands = []; G.flags = {}; G.props = [];
  setLand(0);
  fxReset(); abilReset();
  bindInput();
  $('loading').style.display = 'none';
  buildTitle();
  G.lastTs = performance.now();
  requestAnimationFrame(loop);
}
function resetGameState() {
  for (const L of G.lands) {
    if (!L) continue;
    const w = L.world;
    w.obj.set(w.baseObj); for (let i = 0; i < w.obj.length; i++) w.ohp[i] = OBJ_INFO[w.obj[i]].hp || 0;
    w.regrow.length = 0; w.shakes.clear(); w.explored.fill(0);
    L.shrines.fill(false); L.shrines[0] = true; L.relics.fill(false); L.lastShrine = 0;
  }
  G.timers = []; G.enemies = []; G.creatures = []; G.pickups = []; G.shots = []; G.zones = []; G.toasts = []; G.story = []; G.banner = null;
  G.mission = 0; G.mprog = 0; G.missionT = 0; G.talkedAt = -1; G.flags = {};
  G.stats = { smashed: 0, kills: 0, objects: 0, bestCombo: 0, crafted: 0, ults: 0 };
  G.alert = 0; G.alertCool = 0; G.combo = 0; G.comboT = 0; G.time = 0; G.dayT = 0.08; G.hintI = 0;
  G.boss = null; G.pip = null; G.waveT = 8; G.patrolT = 20; G.critT = 1; G.dirT = 0; G.saveT = 45; G.placeT = 0; G.place = ''; G.calmT = 9;
  G.evolveQueued = false; G.evo = null; G.prompt = null; G.pickT = 0; G.pickChain = 0; G.gotT = 0; G.regionT = 0; G.mapSel = undefined;
  G.lavaTip = G.springTip = G.lowTip = false; G.deepWarn = 0; G.lastExp = null; G.safe = false; G.safeZone = true;
  G.lastShrine = 0;
  setLand(0);
  fxReset(); abilReset();
}
function enterWorld() {
  const p = G.player;
  G.cam.x = p.x; G.cam.y = p.y - 24; G.zoom = G.baseZoom; G.chunkSync = true;
  buildMapCanvas(); exploreAround(p.x, p.y);
  G.state = 'play'; showScreen(null);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
function newGame(kind) {
  resetGameState();
  G.player = makePlayer(kind);
  enterWorld();
  story(MISSIONS[0].say);
  sfx('roar', { kind }); banner('KAIJU ESCAPE', 'Mission 1: ' + MISSIONS[0].title, 3.5);
  saveGame();
}

// ---------- saving ----------
function packBits(arr) { const out = new Uint8Array(Math.ceil(arr.length / 8)); for (let i = 0; i < arr.length; i++) if (arr[i]) out[i >> 3] |= 1 << (i & 7); let s = ''; for (let i = 0; i < out.length; i++) s += String.fromCharCode(out[i]); return btoa(s); }
function unpackBits(str, arr) { const s = atob(str); for (let i = 0; i < arr.length; i++) arr[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1; }
function nearestShrine(x, y) { let best = 0, bd = Infinity; SHRINES.forEach((s, i) => { if (!G.shrines[i]) return; const d = dist(x, y, s.x * TILE, s.y * TILE); if (d < bd) { bd = d; best = i; } }); return best; }
function saveGame() {
  const p = G.player;
  if (!p || p.dead) return;
  G.lands[G.land].lastShrine = G.lastShrine || 0;
  const data = { v: 3, kind: p.kind, level: p.level, xp: p.xp, stage: p.stage, inv: p.inv, up: p.up, hp: p.hp, rage: p.rage, mission: G.mission, mprog: G.mprog,
    flags: G.flags, stats: G.stats, time: G.time, dayT: G.dayT, at: G.safe ? -1 : nearestShrine(p.x, p.y), talkedAt: G.talkedAt, hintI: G.hintI, phoenix: Math.max(0, (p.phoenixAt || 0) - G.time),
    land: G.land, lands: G.lands.map(L => L ? { relics: L.relics, shrines: L.shrines, last: L.lastShrine, explored: packBits(L.world.explored) } : null) };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); G.savedT = 2; } catch (e) { /* storage full or blocked */ }
}
function placeAtShrine(i) {
  const p = G.player;
  if (i < 0) { p.x = (HOME.spawn.x + 0.5) * TILE; p.y = (HOME.spawn.y + 0.5) * TILE; }
  else { const s = SHRINES[i]; p.x = (s.x + 0.5) * TILE; p.y = (s.y + 1.5) * TILE; }
}
function loadGame() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { d = null; }
  if (!d || !KAIJU[d.kind]) { G.state = 'select'; buildSelect(); return; }
  resetGameState();
  const p = G.player = makePlayer(d.kind);
  p.level = clamp(d.level || 1, 1, MAX_LEVEL); p.xp = d.xp || 0; p.stage = d.stage || 0; Object.assign(p.inv, d.inv || {}); p.up = d.up || {};
  // saves from before the Titan Isles only know about Japan
  const lands = d.lands || [{ relics: d.relics, shrines: d.shrines, explored: d.explored }];
  lands.forEach((sv, n) => {
    if (!sv || !LANDS[n]) return;
    const L = landState(n);
    L.relics.forEach((v, i) => { L.relics[i] = !!(sv.relics && sv.relics[i]); });
    L.shrines.forEach((v, i) => { L.shrines[i] = i === 0 || !!(sv.shrines && sv.shrines[i]); });
    L.lastShrine = L.shrines[sv.last] ? sv.last : 0;
    if (sv.explored) { try { unpackBits(sv.explored, L.world.explored); } catch (e) { /* old save */ } }
  });
  G.mission = Math.min(d.mission || 0, MISSIONS.length); G.mprog = d.mprog || 0; G.flags = d.flags || {}; Object.assign(G.stats, d.stats || {});
  G.time = d.time || 0; G.dayT = d.dayT || 0.08; G.talkedAt = d.talkedAt === undefined ? -1 : d.talkedAt; G.hintI = d.hintI || 99;
  setLand(LANDS[d.land] && G.flags.won ? d.land : 0);
  p.relics = totalRelics(); p.phoenixAt = G.time + (d.phoenix || 0);
  recalcStats(p); p.hp = clamp(d.hp || p.maxHp, 1, p.maxHp); p.en = p.maxEn; p.rage = d.rage || 0;
  placeAtShrine(d.at === undefined || !G.shrines[d.at] ? -1 : d.at);
  if (G.flags.pip) { G.pip = { x: p.x - 40, y: p.y, t: 0, ph: 0, move: 0, face: 1, biteT: 2 }; G.pip.draw = drawPip; }
  enterWorld();
  banner('Welcome back, ' + KAIJU[p.kind].name + '!', G.mission < MISSIONS.length ? 'Mission ' + (G.mission + 1) + ': ' + MISSIONS[G.mission].title : 'Explore freely');
  checkMission();
}
// Chromebooks and other computers: move a saved game with a small file
function exportSave() {
  if (G.player && !G.player.dead && G.state !== 'title') saveGame();
  let raw = null, math = null;
  try { raw = localStorage.getItem(SAVE_KEY); math = JSON.parse(localStorage.getItem(MATH_KEY)); } catch (e) { math = null; }
  if (!raw && !math) { menuNote('There is no saved game yet.'); return; }
  if (math) { let d = null; try { d = raw ? JSON.parse(raw) : {}; } catch (e) { d = {}; } d.math = math; raw = JSON.stringify(d); }     // Math Tower progress rides along
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  a.href = url; a.download = 'kaiju-save.json'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  menuNote('Saved to the file kaiju-save.json (look in Downloads).');
}
function importSave() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        const math = d && typeof d.math === 'object' ? d.math : null, game = !!d && !!KAIJU[d.kind] && typeof d.level === 'number';
        if (!game && !math) throw new Error('not a save');
        if (math) { delete d.math; localStorage.setItem(MATH_KEY, JSON.stringify(math)); mathLoad(); }
        if (game) localStorage.setItem(SAVE_KEY, JSON.stringify(d));
        G.player = null; G.state = 'title'; buildTitle(); menuNote(game ? 'Save file loaded! Press Continue.' : 'Save file loaded! Your Math Tower progress is back.');
      } catch (e) { menuNote('That file is not a Kaiju Escape save.'); }
    };
    rd.readAsText(f);
  };
  inp.click();
}
function toggleFullscreen() {
  const d = document;
  try { if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) { const r = d.documentElement.requestFullscreen(); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* not allowed here */ }
}

// ---------- missions ----------
// Goals that only count in the land the mission belongs to
const LAND_GOALS = { smash: 1, kill: 1, shrine: 1, reach: 1, talk: 1 };
function goalDone(m) {
  const p = G.player, g = m.goal;
  if (LAND_GOALS[g.type] && (m.land || 0) !== G.land) return false;
  switch (g.type) {
    case 'collect': return Object.keys(g.items).every(k => (p.inv[k] || 0) >= g.items[k]);
    case 'talk': return G.talkedAt === G.mission;
    case 'craft': return !!p.up[g.id];
    case 'smash': case 'kill': return G.mprog >= g.n;
    case 'shrine': return !!G.shrines[g.i];
    case 'rescue': return !!G.flags.pip;
    case 'free': return freedCount() >= g.n;
    case 'land': return G.land === g.n;
    case 'level': return p.level >= g.n;
    case 'boss': return !!G.flags[g.id];
    case 'reach': return dist(p.x, p.y, (g.at[0] + 0.5) * TILE, (g.at[1] + 0.5) * TILE) < g.r * TILE;
  }
  return false;
}
function missionEvent(type) {
  const m = MISSIONS[G.mission];
  if (!m || !G.player) return;
  if (type === m.goal.type && (type === 'smash' || type === 'kill') && (m.land || 0) === G.land) G.mprog++;
  if (type === 'talk') G.talkedAt = G.mission;
  checkMission();
}
function checkMission() {
  let guard = 0;
  while (G.mission < MISSIONS.length && guard++ < 20 && goalDone(MISSIONS[G.mission])) completeMission();
}
function completeMission() {
  const m = MISSIONS[G.mission];
  G.mission++; G.mprog = 0; G.missionT = 0;
  sfx('mission');
  if (m.give) for (const k of Object.keys(m.give)) addItem(k, m.give[k], true);
  if (m.xp) addXp(m.xp);
  const n = MISSIONS[G.mission];
  G.story.length = 0;
  if (m.win) {      // the end of a chapter
    G.flags[m.win === 2 ? 'won2' : 'won'] = true; saveGame();
    if (m.win === 2) after(4200, () => winGame(2)); else winGame(1);
    return;
  }
  if (!n) { saveGame(); return; }
  banner('MISSION COMPLETE!', 'Next: ' + n.title);
  if (n.say) story(n.say);
  saveGame();
}
function winGame(which) {
  const p = G.player;
  if (p.beam) stopBeam(p);
  flash('#ffffff', 1); sfx('win'); setMusic('win');
  G.state = 'win'; buildWin(which);
}

// ---------- knocked out, respawn, travel ----------
function clearThreats() {
  G.enemies.length = 0; G.shots.length = 0; G.zones.length = 0; G.timers.length = 0; G.boss = null; G.alert = 0;
  G.fields.length = 0; G.lobs.length = 0; G.waves.length = 0;
  for (const g of G.garrison) g.live = false;
}
function knockOut() {
  const p = G.player;
  p.dead = true; if (p.beam) stopBeam(p);
  sfx('ko'); shake(14); G.slowmo = 1.2;
  const frac = DIFFICULTY[G.settings.difficulty].lose, lost = [];
  for (const r of RESOURCES) { const n = Math.floor((p.inv[r] || 0) * frac); if (n > 0) { p.inv[r] -= n; lost.push(chip(r, n)); } }
  G.respawnAt = G.shrines.some((s, i) => s && i > 0) ? nearestShrine(p.x, p.y) : 0;
  if (dist(p.x, p.y, HOME.spawn.x * TILE, HOME.spawn.y * TILE) < 60 * TILE && G.respawnAt === 0) G.respawnAt = -1;
  G.respawnName = G.respawnAt < 0 ? 'your cave' : SHRINES[G.respawnAt].name;
  setTimeout(() => { if (G.player === p && p.dead) { G.state = 'dead'; buildDead(lost); } }, 1300);
}
function respawn() {
  const p = G.player;
  clearThreats(); placeAtShrine(G.respawnAt);
  p.dead = false; p.hp = p.maxHp; p.en = p.maxEn; p.rage = Math.min(p.rage, 50); p.iframes = 2.5; p.kx = p.ky = 0; p.ultT = p.stormT = p.rollT = p.dashT = p.shieldT = p.cycloneT = p.eruptT = 0;
  G.cam.x = p.x; G.cam.y = p.y - 24; G.chunkSync = true; G.combo = 0;
  G.state = 'play'; showScreen(null); saveGame();
}
function canSail() { return !!G.flags.won && !G.boss && canTravel(); }
function openMap(travel) { G.state = 'map'; G.mapTravel = !!travel; if (G.shrines[G.lastShrine]) G.mapSel = G.lastShrine; sfx('click'); }
function fastTravel(i) {
  const p = G.player;
  clearThreats(); placeAtShrine(i); G.lastShrine = i;
  G.cam.x = p.x; G.cam.y = p.y - 24; G.chunkSync = true;
  if (G.pip) { G.pip.x = p.x - 30; G.pip.y = p.y; }
  G.state = 'play'; flash('#bff4ff', 0.8); sfx('gong'); ring(p.x, p.y, 140, '#7fe9ff', 0.8, 6);
  banner(SHRINES[i].name, '', 2); saveGame();
}
function addAlert(n) {
  if (G.safeZone || !n) return;
  const before = Math.floor(G.alert + 0.001);
  const cap = Math.min(5, tierAt(G.player.x, G.player.y) + 1.99);   // gentle regions never get the full army
  G.alert = Math.max(G.alert, Math.min(cap, G.alert + n)); G.alertCool = 0;
  const now = Math.floor(G.alert + 0.001);
  if (now > before) { sfx('star'); if (now === 1 && !G.flags.starTip) { G.flags.starTip = true; toast('A star! The army knows where you are. More stars = more army.', 'star'); } G.waveT = Math.min(G.waveT, 3); }
}

// ---------- the army director: decides who shows up, and where ----------
function guardSpot(c, type, rng) {
  const info = ENEMY[type];
  for (let t = 0; t < 50; t++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * (c.r + (info.sea ? 6 : 0.5)), tx = Math.round(c.x + Math.cos(a) * d), ty = Math.round(c.y + Math.sin(a) * d);
    if (!inMap(tx, ty)) continue;
    const i = ty * G.world.w + tx;
    if (info.fly) return { x: tx * TILE + 16, y: ty * TILE + 16 };
    if (info.sea) { if (isWaterG(G.world.ground[i]) && G.world.road[i] !== 2) return { x: tx * TILE + 16, y: ty * TILE + 16 }; continue; }
    if (tilePass(tx, ty, RULES.army) && (G.world.road[i] === 1 || G.world.ground[i] === GR.PAVE || t > 30)) return { x: tx * TILE + 16, y: ty * TILE + 16 };
  }
  return null;
}
function edgeSpot(type) {
  const p = G.player, info = ENEMY[type], R = Math.hypot(G.W, G.H) / 2 / G.zoom + 90;
  for (let t = 0; t < 30; t++) {
    const a = Math.random() * TAU, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!inMap(tx, ty) || inHomeZone(x, y)) continue;
    if (info.fly) return { x, y };
    if (info.sea) { if (groundAt(tx, ty) === GR.DEEP) return { x, y }; continue; }
    if (tilePass(tx, ty, RULES.army) && !isWaterG(groundAt(tx, ty))) return { x: tx * TILE + 16, y: ty * TILE + 16 };
  }
  return null;
}
function director(dt) {
  const p = G.player, ptx = p.x / TILE, pty = p.y / TILE;
  // alert stars cool off when you stop smashing
  G.alertCool += dt;
  if (G.safeZone) G.alert = Math.max(0, G.alert - dt * 1.5);
  else if (G.alertCool > 10) G.alert = Math.max(0, G.alert - dt * 0.07);
  const stars = Math.floor(G.alert + 0.001);
  G.dirT -= dt;
  if (G.dirT <= 0) {
    G.dirT = 0.8;
    // city guards appear when you get close and pack up when you leave
    GUARDS.forEach((c, ci) => {
      const d = Math.hypot(ptx - c.x, pty - c.y), gs = G.garrison[ci];
      if (!gs.live && d < c.r + 24) {
        gs.live = true;
        const rng = mulberry32(ci * 977 + 5);
        c.list.forEach((type, slot) => {
          const spot = guardSpot(c, type, rng);
          if (!spot || (gs.dead[slot] !== undefined && G.time - gs.dead[slot] < 240)) return;
          if (dist(spot.x, spot.y, p.x, p.y) < 260) return;
          spawnEnemy(type, spot.x, spot.y, { city: ci, slot, tier: c.tier });
        });
      } else if (gs.live && d > c.r + 46) { gs.live = false; for (const e of G.enemies) if (e.city === ci) e.dead = true; }
    });
    // bosses wait at their lairs
    for (const id of Object.keys(BOSS_AT)) {
      const b = BOSS_AT[id];
      if (G.flags[id] || G.boss || G.mission < b.m || p.dead) continue;
      if (Math.hypot(ptx - b.x, pty - b.y) < b.r) {
        let x = b.x * TILE, y = b.y * TILE;
        if (!BOSS[id].still && dist(x, y, p.x, p.y) < 200) { x += (x > p.x ? 1 : -1) * 220; }
        spawnBoss(id, x, y); G.zoomKick = 1;
      }
    }
    if (G.boss && dist(G.boss.x, G.boss.y, p.x, p.y) > 1250) { G.boss.dead = true; G.boss = null; G.zones.length = 0; G.timers.length = 0; toast('You got away... but the boss is still waiting.', 'skull'); }
    // tidy up strays
    for (const e of G.enemies) if (!e.boss && e.city < 0 && dist(e.x, e.y, p.x, p.y) > 1500) e.dead = true;
  }
  let count = 0; for (const e of G.enemies) if (dist(e.x, e.y, p.x, p.y) < 900) count++;
  // reinforcements for each alert star
  if (stars >= 1 && !G.safeZone && !G.boss && !p.dead) {
    G.waveT -= dt;
    if (G.waveT <= 0) {
      G.waveT = 18 - stars * 2;
      const tier = clamp(tierAt(p.x, p.y) - (stars >= 4 ? 0 : 1), 1, 4), list = LAND.army.waves[stars].slice().sort(() => Math.random() - 0.5), n = Math.min(list.length, 2 + Math.floor(stars * 0.8), 24 - count);
      let any = false;
      for (let k = 0; k < n; k++) { const s = edgeSpot(list[k]); if (s) { spawnEnemy(list[k], s.x, s.y, { wave: true, tier }); any = true; } }
      if (any) sfx('alarm', { gap: 2 });
    }
  }
  if (stars < 1) for (const e of G.enemies) if (e.wave && !e.boss) { e.wave = false; e.homeX = e.x; e.homeY = e.y; }
  // patrols in the countryside and at sea
  G.patrolT -= dt;
  if (G.patrolT <= 0) {
    G.patrolT = rand(20, 32);
    if (!G.safeZone && !G.boss && count < 8 && G.mission >= 3 && !p.dead) {
      const tier = tierAt(p.x, p.y), sea = groundAtPx(p.x, p.y) === GR.DEEP;
      const type = sea ? (LAND.id === 'japan' ? 'ship' : 'drone') : pick(LAND.army.garrison[tier].filter(t => ENEMY[t].speed > 0));
      for (let k = 0; k < (sea ? 1 : 1 + (Math.random() < 0.5 ? 1 : 0)); k++) { const s = edgeSpot(type); if (s) spawnEnemy(type, s.x + rand(-20, 20), s.y + rand(-20, 20), { tier }); }
    }
  }
  // animals
  G.critT -= dt;
  if (G.critT <= 0 && G.creatures.length < 9) {
    G.critT = 1.6;
    const R = Math.hypot(G.W, G.H) / 2 / G.zoom + 50, a = Math.random() * TAU, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (inMap(tx, ty) && !objAt(tx, ty) && !G.world.road[ty * G.world.w + tx]) {
      const g = groundAt(tx, ty);
      const type = g === GR.FARM ? 'cow' : g === GR.GRASS ? (Math.random() < 0.6 ? 'deer' : 'crane') : g === GR.SAND ? 'crane' : (g === GR.SHALLOW ? 'fish' : null);
      if (type) spawnCreature(type, tx * TILE + 16, ty * TILE + 16);
    }
  }
}

// ---------- evolution ----------
function startEvolve() {
  const p = G.player;
  G.evolveQueued = false;
  if (p.stage >= 2) return;
  if (p.beam) stopBeam(p);
  G.evo = { t: 0, to: p.stage + 1, done: false };
  G.state = 'evolve'; sfx('evolve');
}
function updateEvolve(dt) {
  const e = G.evo, p = G.player;
  e.t += dt;
  if (!e.done && e.t >= 1.6) { e.done = true; p.stage = e.to; recalcStats(p); p.hp = p.maxHp; p.en = p.maxEn; sfx('roar', { kind: p.kind, vol: 1.3 }); sfx('bigboom'); }
  if (e.t >= 4.2 || (e.t > 2.4 && (pressed('attack') || pressed('interact')))) {
    G.state = 'play'; G.evo = null; ring(p.x, p.y, 200, KAIJU[p.kind].glow[p.stage], 0.8, 8); shake(12);
    toast('You evolved into ' + STAGE_NAME[p.stage] + KAIJU[p.kind].name + '!', 'star'); missionEvent('level'); saveGame();
  }
}

// ---------- one tick of the game world ----------
function step(dt) {
  const p = G.player;
  if (G.hitstop > 0) { G.hitstop -= dt; G.froze = true; return; }     // a tiny freeze on big hits; key presses wait for it to end
  let sdt = dt;
  if (G.slowmo > 0) { G.slowmo -= dt; sdt = dt * 0.35; }
  G.time += sdt; G.dayT = (G.dayT + sdt / 420) % 1; G.missionT += dt;
  if (!p.dead) updatePlayer(p, sdt);
  for (let k = G.enemies.length - 1; k >= 0; k--) { const e = G.enemies[k]; if (!e.dead) updateEnemy(e, sdt); if (e.dead) { if (G.boss === e) G.boss = null; G.enemies.splice(k, 1); } }
  updateTimers(sdt); updateShots(sdt); updateZones(sdt); updatePickups(sdt); updateCreatures(sdt); updatePip(sdt);
  if (!p.dead) updateInteract(sdt);
  updateWorldShakes(sdt); updateRegrow(sdt); updateFx(dt); updateWeather(dt);
  director(sdt);
  // timers
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) { if (G.combo >= 10) { const bonus = Math.floor(G.combo / 2); addXp(bonus); floatText(p.x, p.y - 96, 'Combo bonus +' + bonus + ' XP', '#ffe14a', 10); } G.combo = 0; } }
  if (G.pickT > 0) G.pickT -= dt; if (G.gotT > 0) G.gotT -= dt; if (G.regionT > 0) G.regionT -= dt; if (G.savedT > 0) G.savedT -= dt;
  if (G.story.length) { G.story[0].t += dt; if (G.story[0].t > 6) G.story.shift(); }
  while (G.hintI < HINTS.length && G.time > HINTS[G.hintI][0]) { toast(HINTS[G.hintI][1], HINTS[G.hintI][2]); G.hintI++; }
  // where are we?
  G.placeT -= dt;
  if (G.placeT <= 0) {
    G.placeT = 0.5;
    let name = REGIONS[regionAt(p.x, p.y)].name;
    for (const lm of G.world.landmarks) if (dist(p.x / TILE, p.y / TILE, lm.x, lm.y) < lm.r) { name = lm.name; break; }
    if (name !== G.place && name !== 'Open Ocean') { G.place = name; G.regionName = name; G.regionT = 4; }
    checkMission();
    // music follows the mood
    const hot = G.enemies.filter(e => e.hot > 0 && !e.dead).length;
    if (hot >= 1 || G.alert >= 1) G.calmT = 0; else G.calmT += 0.5;
    setMusic(G.boss ? 'boss' : G.safe ? 'home' : G.calmT < 7 ? 'battle' : LAND.music);
  }
  const wasSafe = G.wasSafe; G.wasSafe = G.safe;
  if (G.safe && !wasSafe) { saveGame(); toast('Home sweet cave. Game saved!', 'home'); }
  G.saveT -= dt; if (G.saveT <= 0) { G.saveT = 45; if (!G.boss) saveGame(); }
  // camera
  const tz = G.baseZoom * (G.boss ? 0.8 : 1) * (p.ultT > 0 || p.stormT > 0 || p.cycloneT > 0 || p.eruptT > 0 ? 0.88 : 1);
  G.zoom = lerp(G.zoom, tz, Math.min(1, dt * 2.5));
  const tx = p.x + Math.cos(p.dir) * p.move * 30, ty = p.y - 26 + Math.sin(p.dir) * p.move * 22;
  G.cam.x = lerp(G.cam.x, tx, Math.min(1, dt * 6)); G.cam.y = lerp(G.cam.y, ty, Math.min(1, dt * 6));
  const hw = G.W / 2 / G.zoom, hh = G.H / 2 / G.zoom, ww = G.world.w * TILE, wh = G.world.h * TILE;
  G.cam.x = clamp(G.cam.x, hw, ww - hw); G.cam.y = clamp(G.cam.y, hh, wh - hh);
  exploreAround(p.x, p.y);
  if (G.evolveQueued && !G.boss && p.ultT <= 0 && p.stormT <= 0 && p.cycloneT <= 0 && p.eruptT <= 0 && !p.dead) startEvolve();
  if (!p.dead) { if (pressed('pause')) { G.state = 'pause'; if (p.beam) stopBeam(p); buildPause(); } else if (pressed('map')) openMap(false); }
}
function update(dt) {
  G.realT += dt;
  for (let k = G.toasts.length - 1; k >= 0; k--) { G.toasts[k].t -= dt; if (G.toasts[k].t <= 0) G.toasts.splice(k, 1); }
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
  switch (G.state) {
    case 'play': step(dt); break;
    case 'dialog': dialogTick(dt); if (pressed('attack') || pressed('interact')) dialogNext(); break;
    case 'evolve': updateEvolve(dt); updateFx(dt); break;
    case 'map': {
      const list = SHRINES.map((s, i) => i).filter(i => G.shrines[i]);
      if (pressed('map') || pressed('pause')) { G.state = 'play'; sfx('click'); }
      else if (pressed('sail') && canSail()) travelLand(1 - G.land);
      else if (list.length && canTravel()) {
        let at = Math.max(0, list.indexOf(G.mapSel));
        if (pressed('right') || pressed('down')) { G.mapSel = list[(at + 1) % list.length]; sfx('click'); }
        else if (pressed('left') || pressed('up')) { G.mapSel = list[(at - 1 + list.length) % list.length]; sfx('click'); }
        else if (pressed('interact') || pressed('attack')) fastTravel(G.mapSel);
      }
      break;
    }
    case 'select': drawPortraits(G.realT); break;
    case 'win': case 'dead': updateFx(dt); break;
    case 'math': case 'mathmenu': mathUpdate(dt); break;
  }
  if (G.froze) G.froze = false; else G.just = {};
  audioTick();
}
function render() {
  const ctx = G.ctx;
  if (G.state === 'math' || G.state === 'mathmenu') { mathRender(ctx); return; }
  if (!G.player || G.state === 'title' || G.state === 'select') { drawTitleScene(ctx, G.realT); return; }
  renderWorld(ctx);
  if (G.state === 'map') drawMapScreen(ctx);
  else { drawHUD(ctx); if (G.state === 'evolve' && G.evo) drawEvolve(ctx); }
}
function loop(ts) {
  requestAnimationFrame(loop);
  const raw = (ts - G.lastTs) / 1000, dt = clamp(raw, 0.001, 0.05); G.lastTs = ts;
  // if this computer is struggling, quietly draw a little less sharply
  if (G.state === 'play' && !document.hidden && raw < 0.25) {
    G.slowT = raw > 0.03 ? (G.slowT || 0) + raw : Math.max(0, (G.slowT || 0) - raw * 2);
    if (G.slowT > 3 && (G.quality || 1) > 0.55) { G.quality = (G.quality || 1) * 0.8; G.slowT = 0; resize(); }
  }
  pollGamepad();
  update(dt);
  render();
}

// ---------- keyboard, mouse, gamepad ----------
function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null; for (const q of pads) if (q && q.connected) { gp = q; break; }
  G.padX = 0; G.padY = 0;
  if (!gp) return;
  if (Math.hypot(gp.axes[0] || 0, gp.axes[1] || 0) > 0.3) { G.padX = gp.axes[0]; G.padY = gp.axes[1]; }
  for (const a of Object.keys(PADMAP)) {
    const b = gp.buttons[PADMAP[a]], down = !!(b && b.pressed), key = 'Pad_' + a;
    if (down && !G.keys[key]) { G.just[key] = true; audioInit(); if (UI.screen && UI.screen !== 'dialog') padMenu(a); }
    G.keys[key] = down;
  }
}
function padMenu(a) {
  if (a === 'up' || a === 'left') menuKey('ArrowUp'); else if (a === 'down' || a === 'right') menuKey('ArrowDown');
  else if (a === 'attack' && document.activeElement && document.activeElement.click) document.activeElement.click();
  else if (a === 'dash' || a === 'pause') escapeKey();
}
function closeShop() { G.state = 'play'; showScreen(null); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
function escapeKey() {
  switch (G.state) {
    case 'pause': closeShop(); break;
    case 'craft': case 'trade': closeShop(); break;
    case 'howto': act('back'); break;
    case 'select': G.state = 'title'; buildTitle(); break;
    case 'math': case 'mathmenu': mathEscape(); break;
  }
}
function act(name, id) {
  sfx('click');
  switch (name) {
    case 'continue': G.state = 'travel'; showScreen(null); withLoading('Waking the kaiju...', loadGame); break;
    case 'export': exportSave(); break;
    case 'import': importSave(); break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'simple': G.settings.simple = !G.settings.simple; saveSettings(); if (G.player && G.state !== 'title') saveGame(); location.reload(); break;
    case 'chapter2': G.state = 'play'; showScreen(null); travelLand(1); break;
    case 'new': G.state = 'select'; buildSelect(); break;
    case 'howto': G.howtoBack = G.state; G.state = 'howto'; buildHowto(); break;
    case 'back': if (G.howtoBack === 'pause') { G.state = 'pause'; buildPause(); } else if (G.state === 'select' || G.howtoBack === 'title' || !G.player) { G.state = 'title'; buildTitle(); } else closeShop(); break;
    case 'pick': UI.sel = id; buildSelect(); sfx('roar', { kind: id, vol: 0.6, gap: 0.4 }); break;
    case 'diff': G.settings.difficulty = id; saveSettings(); buildSelect(); { const b = document.querySelector('#diff [data-id="' + id + '"]'); if (b) b.focus(); } break;
    case 'start': newGame(UI.sel); break;
    case 'resume': case 'close': closeShop(); break;
    case 'pdiff': G.settings.difficulty = id; saveSettings(); buildPause(); { const b = document.querySelector('#pause-body [data-id="' + id + '"]'); if (b) b.focus(); } break;
    case 'shake': G.settings.shake = G.settings.shake === false; saveSettings(); buildPause(); { const b = document.querySelector('#pause-body [data-act="shake"]'); if (b) b.focus(); } break;
    case 'quit': saveGame(); G.player = null; G.state = 'title'; setMusic('title'); buildTitle(); break;
    case 'craft': doCraft(id); break;
    case 'trade': doTrade(+id); break;
    case 'respawn': respawn(); break;
    case 'keepgoing': { G.state = 'play'; showScreen(null); setMusic(LAND.music); const nx = MISSIONS[G.mission]; if (nx && nx.say) story(nx.say); toast(nx ? 'A new adventure is waiting across the ocean!' : 'You did it all! Keep exploring for relics and secrets.', 'star'); break; }
    case 'dialog': dialogNext(); break;
    default: mathAct(name, id);      // everything to do with the Math Tower lives in math.js
  }
}
function bindInput() {
  window.addEventListener('keydown', (e) => {
    audioInit();
    if (!Snd.themeName && G.state === 'title') setMusic('title');
    if (e.repeat) { if (G.state !== 'play' && e.code.startsWith('Arrow')) e.preventDefault(); return; }
    if (G.state === 'math' && mathKey(e.code)) { e.preventDefault(); return; }
    const menu = UI.screen && UI.screen !== 'dialog';
    if (menu) {
      if (e.code === 'Escape') { escapeKey(); e.preventDefault(); }
      else if (e.target.tagName === 'INPUT') return;
      else if (menuKey(e.code)) e.preventDefault();
      else if ((e.code === 'KeyJ' || e.code === 'KeyE') && document.activeElement && document.activeElement.classList.contains('btn')) document.activeElement.click();
      return;
    }
    if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey) toggleFullscreen();
    G.keys[e.code] = true; G.just[e.code] = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab' || e.code === 'Enter') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { G.keys[e.code] = false; });
  window.addEventListener('blur', () => { G.keys = {}; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && G.player && !G.player.dead) { G.keys = {}; if (G.player.beam) stopBeam(G.player); G.state = 'pause'; buildPause(); } });
  document.addEventListener('click', (e) => {
    audioInit();
    if (!Snd.themeName && G.state === 'title') setMusic('title');
    const b = e.target.closest('[data-act]');
    if (b && !b.disabled) { act(b.dataset.act, b.dataset.id); return; }
    if (G.state === 'map' && e.target === G.canvas) mapClick(e.clientX, e.clientY);
  });
  document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.set; if (k) { G.settings[k] = e.target.value / 100; saveSettings(); if (k === 'sfx') sfx('pickup', { gap: 0.1 }); } });
  G.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
window.addEventListener('load', () => setTimeout(boot, 30));
