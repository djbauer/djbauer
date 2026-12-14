'use strict';
// ============================================================
//  data.js - all the numbers and words in the game.
//  Want a stronger kaiju, a cheaper recipe or a new mission?
//  This is the file to change.
// ============================================================

const SAVE_KEY = 'kaijuEscapeSave2';
const SETTINGS_KEY = 'kaijuEscapeSettings2';
const MAX_LEVEL = 20;

// ---------- the six kaiju you can play ----------
const KAIJU = {
  gojirex: {
    name: 'Gojirex', title: 'The Atomic King', body: 'theropod',
    desc: 'A mighty sea dragon with glowing back plates. Great at everything, and that breath is amazing.',
    hp: 130, atk: 12, speed: 126, en: 100, armor: 0, bars: [4, 3, 3],
    pal: { body: '#3f9a74', dark: '#2a6f55', belly: '#e3edb0', spike: '#5cecec', eye: '#ffd54a', claw: '#f4f1ea' },
    glow: ['#5cecec', '#7fb8ff', '#d98bff'],
    abil: [
      { id: 'breath', name: 'Atomic Breath', cost: 0, cd: 0.3, hold: true, desc: 'HOLD to fire a giant beam that melts everything in its path.' },
      { id: 'tailwhip', name: 'Tail Whip', cost: 20, cd: 3, desc: 'Spin and smack everything around you. Knocks away bullets too!' },
      { id: 'pulse', name: 'NUCLEAR PULSE', ult: true, desc: 'A huge blast that flattens everything nearby.' },
    ],
  },
  mothrai: {
    name: 'Mothrai', title: 'Queen of the Skies', body: 'moth',
    desc: 'A giant magical moth. She is fast, flies over water, and commands wind and lightning.',
    hp: 100, atk: 10, speed: 152, en: 120, armor: 0, bars: [3, 5, 2], flies: true,
    pal: { body: '#f6e7c1', dark: '#c9a86a', belly: '#fff8e0', spike: '#ffd54a', eye: '#4ac6ff', claw: '#8a6b4a', wing1: '#ff9a3c', wing2: '#ffd54a', wing3: '#2c2a3a' },
    glow: ['#ffe680', '#ffb0f0', '#a8fff0'],
    abil: [
      { id: 'gale', name: 'Gale Blast', cost: 18, cd: 1.1, desc: 'Launch three spinning tornadoes that tear through anything.' },
      { id: 'dust', name: 'Shimmer Dust', cost: 30, cd: 10, desc: 'A sparkling cloud that heals you, slows enemies and eats bullets.' },
      { id: 'storm', name: 'THUNDER WINGS', ult: true, desc: 'Call down a lightning storm on every enemy around you.' },
    ],
  },
  kragodon: {
    name: 'Kragodon', title: 'The Living Mountain', body: 'quad',
    desc: 'A huge armoured beast with a rocky shell. Slow, but super tough and it hits like an earthquake.',
    hp: 170, atk: 14, speed: 108, en: 90, armor: 0.2, bars: [5, 2, 5],
    pal: { body: '#b47a4c', dark: '#8a5a36', belly: '#ecd2a4', spike: '#ffb43c', eye: '#ff6a3c', claw: '#f4f1ea', shell: '#7f8494', shell2: '#a4a9b8' },
    glow: ['#ffb43c', '#ff7a3c', '#fff06a'],
    abil: [
      { id: 'slam', name: 'Ground Slam', cost: 20, cd: 2, desc: 'Stomp so hard that everything nearby is stunned and smashed.' },
      { id: 'roll', name: 'Boulder Roll', cost: 25, cd: 6, desc: 'Curl into a ball and roll right through buildings and tanks.' },
      { id: 'quake', name: 'EARTHSHAKER', ult: true, desc: 'Three giant quakes. Stone spikes burst up under every enemy.' },
    ],
  },
  raijura: {
    name: 'Raijura', title: 'The Storm Serpent', body: 'serpent', swims: true,
    desc: 'A sea serpent crackling with lightning. Super fast in water, and its zaps jump from enemy to enemy.',
    hp: 110, atk: 11, speed: 140, en: 130, armor: 0, bars: [4, 4, 2],
    pal: { body: '#3f7fd6', dark: '#2a56a6', belly: '#cfeaff', spike: '#ffe14a', eye: '#ffe14a', claw: '#f4f1ea' },
    glow: ['#ffe14a', '#7fe9ff', '#e0a8ff'],
    abil: [
      { id: 'chain', name: 'Chain Lightning', cost: 16, cd: 1.0, desc: 'A lightning bolt that jumps from enemy to enemy to enemy.' },
      { id: 'whirl', name: 'Whirlpool', cost: 28, cd: 8, desc: 'A spinning pool that drags enemies in and holds them there.' },
      { id: 'tsunami', name: 'TSUNAMI', ult: true, desc: 'A giant wave that washes away everything in front of you.' },
    ],
  },
  krabnok: {
    name: 'Krabnok', title: 'The Iron Claw', body: 'crab',
    desc: 'A giant armoured crab. Its pinch can crack a skyscraper, and its bubble shield stops anything.',
    hp: 150, atk: 13, speed: 120, en: 90, armor: 0.25, bars: [4, 3, 4],
    pal: { body: '#e2563c', dark: '#a83a2c', belly: '#ffd9a8', spike: '#5ce0c8', eye: '#ffffff', claw: '#fff0d8', shell: '#c9432f', shell2: '#f58a5c' },
    glow: ['#5ce0c8', '#7fb8ff', '#ffe680'],
    abil: [
      { id: 'pinch', name: 'Mega Pinch', cost: 16, cd: 1.6, desc: 'CRUNCH! A huge pinch that stuns and does giant damage up close.' },
      { id: 'bubble', name: 'Bubble Shield', cost: 30, cd: 12, desc: 'Nothing can hurt you inside the bubble. It pops with a bang!' },
      { id: 'cyclone', name: 'CLAW CYCLONE', ult: true, desc: 'Spin like a top and shred everything you touch.' },
    ],
  },
  cindertusk: {
    name: 'Cindertusk', title: 'The Walking Volcano', body: 'mammoth', lavaProof: true,
    desc: 'A mammoth made of rock and fire. Slow and very strong. Lava does not hurt it. Lava HEALS it.',
    hp: 185, atk: 15, speed: 100, en: 100, armor: 0.1, bars: [5, 1, 4],
    pal: { body: '#6a5560', dark: '#4a3944', belly: '#8f7670', spike: '#ff8a2c', eye: '#ffd54a', claw: '#f6ecd6', shell: '#43343f', shell2: '#75606a' },
    glow: ['#ff8a2c', '#ff5a3c', '#ffe36a'],
    abil: [
      { id: 'lavacharge', name: 'Lava Charge', cost: 22, cd: 4, desc: 'Charge through anything and leave a trail of fire behind you.' },
      { id: 'magma', name: 'Magma Bombs', cost: 26, cd: 5, desc: 'Lob five lava bombs that explode and leave burning pools.' },
      { id: 'erupt', name: 'ERUPTION', ult: true, desc: 'Your back erupts and lava rocks rain down on every enemy.' },
    ],
  },
};
// Bosses and friends use the same drawing code with different colours
const BOSS_LOOK = {
  ravok:   { body: 'theropod', pal: { body: '#a8323f', dark: '#74202c', belly: '#f3bd84', spike: '#ffb43c', eye: '#fff06a', claw: '#2c2a3a' }, glow: '#ffb43c', horns: true },
  glacius: { body: 'quad', pal: { body: '#8fcdf0', dark: '#5c9cc9', belly: '#e6f6ff', spike: '#ffffff', eye: '#2a4cff', claw: '#ffffff', shell: '#cfeaff', shell2: '#ffffff' }, glow: '#aee6ff', ice: true },
  mecha:   { body: 'theropod', pal: { body: '#aeb7c8', dark: '#6b7489', belly: '#dfe5ee', spike: '#ffd54a', eye: '#ff3b3b', claw: '#ffd54a' }, glow: '#ff5a3c', mech: true },
  scrapking: { body: 'crab', pal: { body: '#8f9ab0', dark: '#5f6880', belly: '#c9d2e0', spike: '#ffd54a', eye: '#ff3b3b', claw: '#ffd54a', shell: '#6b7489', shell2: '#aeb7c8' }, glow: '#ffd54a', mech: true },
  venomaw: { body: 'serpent', pal: { body: '#7a4fb8', dark: '#553688', belly: '#d8ffb0', spike: '#b6ff5a', eye: '#b6ff5a', claw: '#f4f1ea' }, glow: '#b6ff5a', horns: true },
  igneox:  { body: 'mammoth', pal: { body: '#4a3540', dark: '#33242c', belly: '#6a4a48', spike: '#ff5a2c', eye: '#ff3b3b', claw: '#d8d8e6', shell: '#2c2028', shell2: '#5a4450' }, glow: '#ff5a2c', chained: true },
  pip:     { body: 'theropod', pal: { body: '#8fd98a', dark: '#5fae62', belly: '#fff3b8', spike: '#ffd54a', eye: '#ffffff', claw: '#f4f1ea' }, glow: '#ffd54a', baby: true },
  hatch0:  { body: 'theropod', pal: { body: '#f0a05a', dark: '#c9783c', belly: '#fff3b8', spike: '#ff5a6a', eye: '#ffffff', claw: '#f4f1ea' }, glow: '#ff5a6a', baby: true },
  hatch1:  { body: 'theropod', pal: { body: '#8ab8f0', dark: '#5f8fd0', belly: '#f0f8ff', spike: '#ffffff', eye: '#ffffff', claw: '#f4f1ea' }, glow: '#aee6ff', baby: true },
  hatch2:  { body: 'theropod', pal: { body: '#c79af0', dark: '#9a6fd0', belly: '#fff0ff', spike: '#ffe14a', eye: '#ffffff', claw: '#f4f1ea' }, glow: '#ffe14a', baby: true },
};

const LEVEL_UNLOCK = { special2: 2, ult: 4, evolve1: 5, evolve2: 10 };
function xpForLevel(lv) { return 30 + lv * 26 + lv * lv * 4; }

// ---------- the armies ----------
// fly: ignores the ground. sea: boats. still: never moves. ai: how it behaves.
const ENEMY = {
  soldier:   { name: 'Soldier',       hp: 12,  speed: 62,  range: 170, dmg: 3,  cd: 1.7, xp: 4,  w: 10, h: 8,  shot: 'bullet', alert: 0.05, ai: 'soldier' },
  tank:      { name: 'Tank',          hp: 55,  speed: 46,  range: 260, dmg: 9,  cd: 2.8, xp: 14, w: 26, h: 16, shot: 'shell',  drops: { metal: 2 }, alert: 0.12, vehicle: true },
  maser:     { name: 'Maser Tank',    hp: 75,  speed: 40,  range: 300, dmg: 15, cd: 4.6, xp: 22, w: 26, h: 16, shot: 'maser',  drops: { metal: 2, crystal: 1, gear: 1 }, alert: 0.15, vehicle: true },
  missile:   { name: 'Missile Truck', hp: 50,  speed: 44,  range: 400, dmg: 11, cd: 4.2, xp: 20, w: 28, h: 16, shot: 'missile', drops: { metal: 3, gear: 1 }, alert: 0.15, vehicle: true },
  artillery: { name: 'Big Gun',       hp: 50,  speed: 0,   range: 460, dmg: 13, cd: 5,   xp: 18, w: 24, h: 16, shot: 'lob',    drops: { metal: 3 }, alert: 0.12, vehicle: true, still: true },
  heli:      { name: 'Helicopter',    hp: 36,  speed: 112, range: 200, dmg: 3,  cd: 2.4, xp: 16, w: 24, h: 14, shot: 'burst',  drops: { metal: 2, gear: 1 }, alert: 0.15, vehicle: true, fly: true, ai: 'heli' },
  jet:       { name: 'Jet',           hp: 30,  speed: 300, range: 600, dmg: 12, cd: 5,   xp: 22, w: 24, h: 14, shot: 'bomb',   drops: { metal: 3, gear: 1 }, alert: 0.2, vehicle: true, fly: true, ai: 'jet' },
  ship:      { name: 'Battleship',    hp: 130, speed: 34,  range: 380, dmg: 11, cd: 3.4, xp: 34, w: 46, h: 18, shot: 'shell',  drops: { metal: 6, gear: 1 }, alert: 0.2, vehicle: true, sea: true },
  // the Iron Legion: the robot army of the Titan Isles
  bot:       { name: 'Robo Trooper',  hp: 34,  speed: 72,  range: 185, dmg: 8,  cd: 1.5, xp: 9,  w: 11, h: 9,  shot: 'bullet', drops: { gear: 1 }, alert: 0.06, vehicle: true, ai: 'soldier', robot: true },
  walker:    { name: 'Stomper',       hp: 120, speed: 52,  range: 270, dmg: 16, cd: 2.6, xp: 26, w: 24, h: 16, shot: 'shell',  drops: { metal: 2, gear: 1 }, alert: 0.12, vehicle: true, robot: true },
  zapper:    { name: 'Zap Tower',     hp: 110, speed: 0,   range: 330, dmg: 22, cd: 4.4, xp: 28, w: 20, h: 16, shot: 'maser',  drops: { gear: 2, crystal: 1 }, alert: 0.14, vehicle: true, still: true, robot: true },
  drone:     { name: 'Buzz Drone',    hp: 55,  speed: 125, range: 210, dmg: 6,  cd: 2.2, xp: 20, w: 22, h: 14, shot: 'burst',  drops: { gear: 1, metal: 1 }, alert: 0.15, vehicle: true, fly: true, ai: 'heli', robot: true },
  saucer:    { name: 'Bomber Saucer', hp: 60,  speed: 280, range: 600, dmg: 18, cd: 4.6, xp: 30, w: 26, h: 14, shot: 'bomb',   drops: { gear: 2, metal: 2 }, alert: 0.2, vehicle: true, fly: true, ai: 'jet', robot: true },
};
// near / far: what a boss does when you are close or far. moves / rageMoves: a list to pick from instead.
// keep: how close it likes to stand. col: the colour of its warning shapes.
const BOSS = {
  ravok:   { name: 'RAVOK', sub: 'The Rival', hp: 950,  dmg: 14, speed: 120, xp: 250, drop: 'fang', w: 34, scale: 1.7, keep: 80, land: 0,
    near: ['swipe', 'swipe', 'leap'], far: ['breath', 'leap', 'breath'], col: '#ff8a3c', adds: 'heli' },
  glacius: { name: 'GLACIUS', sub: 'Lord of the Frozen Peak', hp: 1250, dmg: 16, speed: 105, xp: 350, drop: 'frostheart', w: 46, scale: 1.75, keep: 80, land: 0,
    moves: ['charge', 'shards', 'spikes'], rageMoves: ['charge', 'shards', 'spikes', 'shards'], col: '#7fd0ff', shot: 'shard', spike: 'ice', trail: 'ice' },
  mecha:   { name: 'MECHA-KAIJU', sub: 'The Iron Giant', hp: 1700, dmg: 18, speed: 110, xp: 600, drop: null, w: 46, scale: 2, keep: 190, land: 0,
    moves: ['missiles', 'lasers', 'bombs'], rageMoves: ['missiles', 'lasers', 'bombs', 'shock'], col: '#ff5a3c', winText: 'The way out is open!' },
  scrapking: { name: 'THE SCRAP KING', sub: 'Crab of a Thousand Parts', hp: 2500, dmg: 20, speed: 112, xp: 500, drop: 'kingclaw', w: 50, scale: 1.9, keep: 95, land: 1,
    near: ['swipe', 'shock', 'swipe'], far: ['lasers', 'leap', 'missiles'], col: '#ffd54a', adds: 'drone', roar: 'mecha' },
  venomaw: { name: 'VENOMAW', sub: 'Queen of the Mire', hp: 3000, dmg: 22, speed: 124, xp: 650, drop: 'mireheart', w: 42, scale: 1.9, keep: 110, land: 1,
    moves: ['charge', 'shards', 'spikes', 'breath'], rageMoves: ['charge', 'shards', 'spikes', 'breath', 'shards'], col: '#9be33a', shot: 'venom', spike: 'poison', trail: 'poison', roar: 'raijura' },
  igneox:  { name: 'IGNEOX', sub: 'The Chained Volcano', hp: 3900, dmg: 25, speed: 98, xp: 900, drop: null, w: 54, scale: 2.1, keep: 130, land: 1,
    moves: ['bombs', 'charge', 'breath', 'missiles'], rageMoves: ['bombs', 'charge', 'breath', 'missiles', 'shock', 'spikes'], col: '#ff7a2c', shot: 'fire', spike: 'boom', trail: 'scorch', roar: 'cindertusk', winText: 'The helmet shatters. Igneox is free!' },
  // not a creature: a giant machine that never moves (still), drawn by the map (sprite)
  core:    { name: 'THE CITADEL CORE', sub: 'Brain of the Iron Legion', hp: 3000, dmg: 24, speed: 0, xp: 1200, drop: null, w: 86, scale: 1.7, keep: 0, land: 1, still: true, sprite: 'core',
    moves: ['lasers', 'bombs', 'missiles'], rageMoves: ['lasers', 'bombs', 'missiles', 'shock'], col: '#ff3b3b', roar: 'mecha', winText: 'Every robot on the islands goes quiet.' },
};
const DIFFICULTY = {
  easy:   { name: 'Easy',   desc: 'Enemies hit softly. You keep everything when knocked out.', dmg: 0.55, lose: 0 },
  normal: { name: 'Normal', desc: 'A fair fight.', dmg: 1, lose: 0.2 },
  hard:   { name: 'Hard',   desc: 'For kaiju masters only!', dmg: 1.45, lose: 0.35 },
};
// Which units guard a city, by danger level (tier)
const GARRISON = {
  1: ['soldier', 'soldier', 'soldier', 'soldier', 'tank', 'soldier', 'tank'],
  2: ['soldier', 'soldier', 'tank', 'tank', 'soldier', 'artillery', 'heli', 'tank', 'soldier'],
  3: ['soldier', 'tank', 'tank', 'maser', 'artillery', 'heli', 'missile', 'soldier', 'tank', 'heli', 'soldier'],
  4: ['tank', 'tank', 'maser', 'maser', 'missile', 'artillery', 'heli', 'heli', 'soldier', 'soldier', 'tank', 'missile', 'artillery'],
};
const GARRISON_ISLES = {
  1: ['bot', 'bot', 'bot', 'bot', 'walker'],
  2: ['bot', 'bot', 'bot', 'walker', 'bot', 'drone', 'walker', 'bot'],
  3: ['bot', 'walker', 'walker', 'zapper', 'drone', 'bot', 'zapper', 'drone', 'walker', 'bot'],
  4: ['walker', 'walker', 'zapper', 'zapper', 'drone', 'drone', 'bot', 'bot', 'walker', 'zapper', 'bot', 'walker', 'drone'],
};
// Reinforcements that arrive for each alert star
const WAVES = [
  [],
  ['soldier', 'soldier', 'soldier'],
  ['soldier', 'soldier', 'tank', 'tank'],
  ['tank', 'heli', 'maser', 'soldier', 'soldier'],
  ['heli', 'heli', 'jet', 'missile', 'tank', 'maser'],
  ['jet', 'jet', 'heli', 'maser', 'missile', 'tank', 'tank'],
];
const WAVES_ISLES = [
  [],
  ['bot', 'bot', 'bot'],
  ['bot', 'bot', 'walker', 'drone'],
  ['walker', 'drone', 'drone', 'bot', 'bot'],
  ['drone', 'drone', 'saucer', 'walker', 'walker', 'bot'],
  ['saucer', 'saucer', 'drone', 'walker', 'walker', 'drone', 'bot'],
];
LANDS[0].army = { garrison: GARRISON, waves: WAVES };
LANDS[1].army = { garrison: GARRISON_ISLES, waves: WAVES_ISLES };

// ---------- animals ----------
const CREATURE = {
  cow:   { name: 'Cow',   hp: 6,  speed: 34, drops: { food: 3 }, ground: GR.FARM },
  deer:  { name: 'Deer',  hp: 5,  speed: 80, drops: { food: 2 } },
  fish:  { name: 'Giant Tuna', hp: 4, speed: 60, drops: { food: 2 }, water: true },
  crane: { name: 'Crane', hp: 3,  speed: 70, drops: { food: 1 } },
};

// ---------- things you can carry ----------
const ITEMS = {
  wood:    { name: 'Wood',    col: '#b5793f' },
  stone:   { name: 'Stone',   col: '#9aa2ad' },
  metal:   { name: 'Metal',   col: '#b9c4d6' },
  crystal: { name: 'Crystal', col: '#5cecec' },
  food:    { name: 'Food',    col: '#ff7a5c' },
  pearl:   { name: 'Pearl',   col: '#f4c8e0', tip: 'Smash giant clams in shallow water to find more.' },
  gold:    { name: 'Gold',    col: '#ffd54a', tip: 'Look for shiny rocks near mountains. Skyscrapers have some too.' },
  shroom:  { name: 'Glow Shroom', col: '#b98cff', tip: 'Purple mushrooms hide in the forests.' },
  gear:    { name: 'Gear',    col: '#c9d2e0', tip: 'Factories, flying machines and robots drop these.' },
  vine:    { name: 'Vine',    col: '#4fd06a', tip: 'Jungle trees in the Titan Isles drop these.' },
  fossil:  { name: 'Fossil',  col: '#efe6d0', tip: 'Old bones lie all over the Bone Desert.' },
  sunstone:{ name: 'Sunstone', col: '#ffe36a', tip: 'Golden crystals grow in Sunstone Canyon.' },
  berry:   { name: 'Healing Berry', col: '#ff5aa0' },
  snack:   { name: 'Power Snack',   col: '#ffd54a' },
  bubble:  { name: 'Bubble Charm',  col: '#9fe8ff' },
  fang:    { name: 'Rival Fang',    col: '#ffb43c', key: true },
  frostheart: { name: 'Frost Heart', col: '#aee6ff', key: true },
  kingclaw:   { name: "King's Claw", col: '#ffd54a', key: true },
  mireheart:  { name: 'Mire Heart',  col: '#b6ff5a', key: true },
};
const RESOURCES = ['wood', 'stone', 'metal', 'crystal', 'food', 'pearl', 'gold', 'shroom', 'gear', 'vine', 'fossil', 'sunstone'];

// ---------- crafting at the Altar ----------
// A recipe gives an upgrade (kept forever) or an item (used up).
// sec: which shelf it sits on. land: 1 means it only shows up once you reach the Titan Isles.
const RECIPE_SECTIONS = { body: 'Body', power: 'Powers', gear: 'Gadgets', snack: 'Snacks', quest: 'Quest' };
const RECIPES = [
  { id: 'claws',   name: 'Sharp Claws',   icon: 'claw',   sec: 'body', cost: { wood: 8, stone: 6 },          desc: 'Attack +4. Smash trees and rocks faster.' },
  { id: 'hide',    name: 'Thick Hide',    icon: 'heart',  sec: 'body', cost: { wood: 12, stone: 12 },        desc: 'Health +30.' },
  { id: 'feet',    name: 'Swift Feet',    icon: 'boot',   sec: 'body', cost: { wood: 15, food: 6 },          desc: 'Move 12% faster and dash more often.' },
  { id: 'scales',  name: 'Iron Scales',   icon: 'shield', sec: 'body', cost: { metal: 20, stone: 15 },       desc: 'Take 20% less damage.' },
  { id: 'titan',   name: 'Titan Claws',   icon: 'claw',   sec: 'body', cost: { metal: 25, crystal: 12 }, needs: 'claws', desc: 'Attack +8.' },
  { id: 'giant',   name: 'Giant Heart',   icon: 'heart',  sec: 'body', cost: { food: 15, crystal: 15 }, needs: 'hide',  desc: 'Health +60.' },
  { id: 'tide',    name: 'Tide Pearl',    icon: 'pearl',  sec: 'body', cost: { pearl: 6, wood: 10 },         desc: 'Heal while you stand in water, and start healing sooner after a hit.' },
  { id: 'spikes',  name: 'Spike Plates',  icon: 'spike',  sec: 'body', cost: { gold: 4, stone: 20, metal: 8 }, desc: 'Your dash hits more than twice as hard.' },
  { id: 'stomp',   name: 'Giant Stomp',   icon: 'stomp',  sec: 'body', cost: { gold: 6, stone: 30 },         desc: 'The third hit of your combo makes a much bigger shockwave.' },
  { id: 'vinewhip', name: 'Vine Whip',    icon: 'vine',   sec: 'body', land: 1, cost: { vine: 8, wood: 10 },  desc: 'Your attacks reach 25% farther.' },
  { id: 'boots',   name: 'Jungle Boots',  icon: 'boot',   sec: 'body', land: 1, cost: { vine: 12, food: 10 }, needs: 'feet', desc: 'Mud, sand, snow and shallow water never slow you down.' },
  { id: 'fossilarmor', name: 'Fossil Armor', icon: 'shield', sec: 'body', land: 1, cost: { fossil: 12, stone: 20 }, needs: 'scales', desc: 'Take another 12% less damage.' },
  { id: 'sunheart', name: 'Sunstone Heart', icon: 'heart', sec: 'body', land: 1, cost: { sunstone: 10, crystal: 15 }, needs: 'giant', desc: 'Health +80.' },
  { id: 'fangs',   name: 'Titan Fangs',   icon: 'fang',   sec: 'body', land: 1, cost: { fossil: 15, sunstone: 8, gold: 6 }, needs: 'titan', desc: 'Attack +12.' },

  { id: 'core',    name: 'Energy Core',   icon: 'bolt',   sec: 'power', cost: { crystal: 8, metal: 6 },      desc: 'Energy +40 and it refills faster.' },
  { id: 'surge',   name: 'Power Surge',   icon: 'star',   sec: 'power', cost: { crystal: 14, metal: 10 },    desc: 'Special moves hit 30% harder.' },
  { id: 'rage',    name: 'Rage Gland',    icon: 'flame',  sec: 'power', cost: { food: 10, metal: 15 },       desc: 'Your Ultimate charges 50% faster.' },
  { id: 'turbo',   name: 'Turbo Tail',    icon: 'gear',   sec: 'power', cost: { gear: 8, food: 8 },          desc: 'Special moves are ready 25% sooner.' },
  { id: 'phoenix', name: 'Second Wind',   icon: 'phoenix', sec: 'power', cost: { gold: 8, shroom: 8, food: 10 }, desc: 'When you would be knocked out, you bounce back with half your health. Recharges in 3 minutes.' },
  { id: 'solar',   name: 'Solar Core',    icon: 'bolt',   sec: 'power', land: 1, cost: { sunstone: 12, gear: 10 }, needs: 'core', desc: 'Energy +50.' },
  { id: 'overdrive', name: 'Overdrive',   icon: 'flame',  sec: 'power', land: 1, cost: { sunstone: 14, gear: 14, gold: 8 }, desc: 'Your Ultimate hits 40% harder.' },

  { id: 'magnet',  name: 'Magnet Aura',   icon: 'magnet', sec: 'gear', cost: { metal: 8, crystal: 4 },       desc: 'Pull in loot from much farther away.' },
  { id: 'charm',   name: 'Shrine Charm',  icon: 'torii',  sec: 'gear', cost: { crystal: 10, wood: 20 },      desc: 'Fast travel from anywhere using the map.' },
  { id: 'crown',   name: 'Golden Crown',  icon: 'crown',  sec: 'gear', cost: { gold: 8, crystal: 6 },        desc: 'Earn 25% more XP from everything.' },
  { id: 'lucky',   name: 'Lucky Coin',    icon: 'gold',   sec: 'gear', cost: { gold: 5, pearl: 4 },          desc: 'Things you smash sometimes drop extra loot.' },
  { id: 'radar',   name: 'Relic Radar',   icon: 'radar',  sec: 'gear', cost: { gear: 6, crystal: 6 },        desc: 'Hidden relics show up on your map.' },
  { id: 'piparmor', name: "Pip's Armor",  icon: 'pip',    sec: 'gear', cost: { gear: 6, metal: 12 }, flag: 'pip', flagText: 'Rescue Pip first', desc: 'Pip bites twice as hard and twice as often.' },

  { id: 'berry',   name: 'Healing Berry', icon: 'berry',  sec: 'snack', cost: { food: 4, wood: 2 }, item: 'berry', desc: 'A snack that heals a lot. Press H to eat one.' },
  { id: 'snack',   name: 'Power Snack',   icon: 'snack',  sec: 'snack', cost: { food: 5, crystal: 3 }, item: 'snack', desc: 'Double damage for 20 seconds. Press N to eat one.' },
  { id: 'bubble',  name: 'Bubble Charm',  icon: 'bubble', sec: 'snack', cost: { pearl: 2, shroom: 2 }, item: 'bubble', desc: 'Nothing can hurt you for 5 seconds. Press B to pop one.' },

  { id: 'lungs',   name: 'Deep Dive Lungs', icon: 'lungs', sec: 'quest', cost: { frostheart: 1, fang: 1, crystal: 20, metal: 20 }, desc: 'Swim through the deep ocean. The way out of Japan!' },
  { id: 'breaker', name: 'Citadel Breaker', icon: 'breaker', sec: 'quest', land: 1, cost: { kingclaw: 1, mireheart: 1, sunstone: 12, gear: 12 }, desc: 'The only thing strong enough to crack the Citadel Core.' },
];
// ---------- the Tanuki trader ----------
const TRADES = [
  { give: { wood: 6 },    get: { stone: 3 } },
  { give: { stone: 6 },   get: { wood: 3 } },
  { give: { wood: 8 },    get: { food: 3 } },
  { give: { stone: 8 },   get: { metal: 3 } },
  { give: { metal: 6 },   get: { crystal: 2 } },
  { give: { crystal: 4 }, get: { metal: 5 } },
  { give: { food: 5 },    get: { crystal: 1 } },
  { give: { metal: 8 },   get: { gear: 1 } },
  { give: { food: 6 },    get: { pearl: 1 } },
  { give: { crystal: 6 }, get: { gold: 1 } },
  { give: { wood: 10 },   get: { shroom: 1 } },
  { give: { gear: 3 },    get: { gold: 1 } },
  { give: { vine: 5 },    get: { fossil: 2 }, land: 1 },
  { give: { fossil: 5 },  get: { sunstone: 1 }, land: 1 },
  { give: { gold: 3 },    get: { sunstone: 1 }, land: 1 },
];

// ---------- missions ----------
// goal types: collect, talk, craft, smash, kill, shrine, rescue, level, boss, reach, land, free, core
// land: which land the mission happens in (0 Japan, 1 the Titan Isles). win: shows an ending screen.
const MISSIONS = [
  { title: 'First Steps', text: 'Smash trees and boulders. Collect 6 Wood and 4 Stone.',
    goal: { type: 'collect', items: { wood: 6, stone: 4 } }, target: [41, 166], xp: 20,
    say: ['You wake up on the shore of Kyushu. The army is hunting every kaiju in Japan!', 'First, get strong. Walk into trees and boulders and press J to SMASH them.'] },
  { title: 'Home Sweet Cave', text: 'Go into the cave and talk to Old Turtle (press E).',
    goal: { type: 'talk' }, target: [30, 169], xp: 20 },
  { title: 'Sharpen Up', text: 'Use the glowing Altar in the cave to craft Sharp Claws.',
    goal: { type: 'craft', id: 'claws' }, target: [26, 166], xp: 30 },
  { title: 'Rampage!', text: 'Stomp over to Fukuoka and smash 10 buildings.',
    goal: { type: 'smash', n: 10 }, target: [52, 150], xp: 60, give: { food: 4 },
    say: ['Buildings drop Metal. But watch the stars at the top of the screen...', 'The more you smash, the more army shows up!'] },
  { title: 'Tin Cans', text: 'Defeat 6 army units. Dodge with SHIFT!',
    goal: { type: 'kill', n: 6 }, target: [52, 150], xp: 70 },
  { title: 'Glow Hunt', text: 'Gather 10 Crystals. Fire crystals grow on Mount Aso to the south.',
    goal: { type: 'collect', items: { crystal: 10 } }, target: [54, 174], xp: 80 },
  { title: 'Bridge to Honshu', text: 'Cross the great bridge and wake the Hiroshima Shrine (press E).',
    goal: { type: 'shrine', i: 2 }, target: [78, 134], xp: 100,
    say: ['Shrines are magic. Wake one up and you can fast travel to it from the map (press M at a shrine).'] },
  { title: 'Lost Hatchling', text: 'A baby kaiju is trapped at the Research Lab. Smash the cage!',
    goal: { type: 'rescue' }, target: [100, 128], xp: 140 },
  { title: 'Growing Up', text: 'Reach Level 5 to EVOLVE into a stronger form.',
    goal: { type: 'level', n: 5 }, target: null, xp: 60 },
  { title: 'The Rival', text: 'Ravok rules Neo-Tokyo. Go to Tokyo Tower and defeat him!',
    goal: { type: 'boss', id: 'ravok' }, target: [190, 100], xp: 0,
    say: ['Ravok is the meanest kaiju in Japan. Watch for the red warning shapes and dash out of them!'] },
  { title: 'Frozen North', text: 'Travel to snowy Hokkaido and defeat Glacius at the Frozen Peak.',
    goal: { type: 'boss', id: 'glacius' }, target: [250, 25], xp: 0 },
  { title: 'Deep Breath', text: 'Craft the Deep Dive Lungs at your Altar.',
    goal: { type: 'craft', id: 'lungs' }, target: [26, 166], xp: 150,
    say: ['You have the Rival Fang and the Frost Heart. Now you can craft the Deep Dive Lungs!'] },
  { title: 'Iron Giant', text: 'Something huge is waiting in the sea east of Tokyo. Defeat the Mecha-Kaiju!',
    goal: { type: 'boss', id: 'mecha' }, target: [238, 128], xp: 0,
    say: ['With the Deep Dive Lungs you can swim in the dark deep water.', 'But the army has built a secret weapon to stop you...'] },
  { title: 'Escape from Japan', text: 'Swim east to the Pacific Trench. Freedom!',
    goal: { type: 'reach', at: [276, 150], r: 5 }, target: [276, 150], xp: 0, win: 1 },

  // ----- Chapter 2: the Titan Isles -----
  { title: 'Across the Ocean', text: 'Swim to the buoy at the Pacific Trench and press E. Or open the map (M) in your cave and press T.',
    goal: { type: 'land', n: 1 }, target: [276, 150], xp: 100,
    say: ['Far across the sea are the Titan Isles, where kaiju have lived since the beginning of time.', 'Old Turtle says they need your help...'] },
  { title: 'A New Shore', text: 'Smash jungle trees for 6 Vines. Smash giant clams in the shallow water for 2 Pearls.', land: 1,
    goal: { type: 'collect', items: { vine: 6, pearl: 2 } }, target: [47, 170], xp: 120,
    say: ['Welcome to the Titan Isles! But something is wrong. Metal towers poke out of the jungle...', 'A robot army called the Iron Legion has taken over.'] },
  { title: 'Old Friends', text: 'Old Turtle and the Tanuki swam here too! Talk to Old Turtle in the Coral Cave.', land: 1,
    goal: { type: 'talk' }, target: [36, 173], xp: 60 },
  { title: 'Jungle Gear', text: 'Craft the Vine Whip at the Altar. The Altar has lots of new things to make!', land: 1,
    goal: { type: 'craft', id: 'vinewhip' }, target: [32, 169], xp: 100 },
  { title: 'Camp Rivet', text: 'Follow the road into the jungle and smash 12 Legion buildings.', land: 1,
    goal: { type: 'smash', n: 12 }, target: [100, 118], xp: 180, give: { berry: 2 },
    say: ['The Legion builds bases all over the islands. Robots drop Gears. Gears make great gadgets.'] },
  { title: 'Robot Rumble', text: 'Defeat 12 Legion robots.', land: 1,
    goal: { type: 'kill', n: 12 }, target: [100, 118], xp: 200 },
  { title: 'Bones and Sunshine', text: 'Cross the long bridge to the Bone Desert and wake the Desert Shrine.', land: 1,
    goal: { type: 'shrine', i: 2 }, target: [164, 153], xp: 200,
    say: ['The Bone Desert is full of Fossils. Beyond it, Sunstones glow in the canyon.'] },
  { title: 'The Scrap King', text: 'A giant robot crab guards the Scrap Arena. Smash it to bits!', land: 1,
    goal: { type: 'boss', id: 'scrapking' }, target: [196, 150], xp: 0 },
  { title: 'Cage Break', text: 'The Legion locked up three hatchlings at the Gearworks. Smash all 3 cages!', land: 1,
    goal: { type: 'free', n: 3 }, target: [232, 119], xp: 300 },
  { title: 'Queen of the Mire', text: 'Venomaw rules the Glowmire Swamp. Find her pool and defeat her.', land: 1,
    goal: { type: 'boss', id: 'venomaw' }, target: [146, 62], xp: 0,
    say: ['Venomaw is no robot. She is a wild kaiju, and she does not like visitors.'] },
  { title: 'The Breaker', text: "Craft the Citadel Breaker from the King's Claw and the Mire Heart.", land: 1,
    goal: { type: 'craft', id: 'breaker' }, target: [32, 169], xp: 250 },
  { title: 'Heart of the Volcano', text: 'The Legion chained up Igneox, the fire titan of Mount Titan. Beat him to break his helmet!', land: 1,
    goal: { type: 'boss', id: 'igneox' }, target: [216, 58], xp: 0,
    say: ['Igneox is not bad. The helmet on his head makes him fight. Knock it off!'] },
  { title: 'Shut It Down', text: 'Cross the iron bridge and destroy the Citadel Core. Free the Titan Isles!', land: 1,
    goal: { type: 'boss', id: 'core' }, target: [272, 43], xp: 0, win: 2,
    say: ['Only the Citadel Core is left. It runs every robot on the islands.', 'Smash it with everything you have got!'] },
];
const CH2_START = 14;      // the first Chapter 2 mission

// ---------- words ----------
const TURTLE_LINES = [
  ['Smash trees and boulders outside. A kaiju needs Wood and Stone to grow strong.'],
  ['Welcome home, young one! I am Old Turtle. This cave is safe. The army can never find it.', 'Rest here to heal. Your game saves whenever you come home.', 'That glowing Altar turns the things you collect into new powers. Try it!'],
  ['Walk up to the glowing Altar and press E. Craft the Sharp Claws.'],
  ['Fukuoka is the town up the road to the north-east. Buildings are full of Metal.', 'Every building you smash makes the army angrier. Watch the stars!'],
  ['Tanks are slow. Their shells are slow too. Keep moving, and dash with SHIFT.', 'When your Rage bar is full, your Ultimate is ready. It is... quite something.'],
  ['Mount Aso, the volcano, is south of here. Orange fire crystals grow in the ash.', 'Do not stand in the lava, hatchling. Even kaiju get hot feet.'],
  ['Follow the highway north-east through Fukuoka. A long bridge crosses to Honshu.', 'Hot springs will heal you on long trips. Look for the steamy pools.'],
  ['The Research Lab is north of Osaka. It is heavily guarded. Bring Healing Berries!'],
  ['Fight, smash and explore to gain XP. At Level 5 something wonderful will happen.'],
  ['Ravok will not let anyone leave Japan. His tower is in the middle of Neo-Tokyo.', 'Red shapes on the ground show where a big attack will land. Get out of them!'],
  ['Glacius sleeps under the Frozen Peak in Hokkaido, far to the north-east.', 'It is a long walk. Wake every shrine you pass.'],
  ['You have both treasures! Bring them to the Altar.'],
  ['Swim east from Tokyo Bay. I can feel something terrible waiting in the water...'],
  ['The Pacific Trench is far to the south-east. Go, young one. Be free!'],
  ['You did it, young one! But my cousins on the Titan Isles are in trouble.', 'Swim back to the buoy at the Pacific Trench. Or open your map here in the cave and press T.'],
  ['The air smells of flowers and... engine oil? Gather Vines and Pearls, then come inside.'],
  ['Surprise! Turtles are slow on land but FAST in the sea. The Tanuki rode on my shell.', 'A robot army called the Iron Legion has taken these islands. They cage kaiju and steal Sunstones.', 'You are strong now. Will you help?'],
  ['The Altar has new shelves. Try the Vine Whip.'],
  ['Camp Rivet is up the road, in the jungle. Flatten it.'],
  ['Robots do not get scared and run. But they do fall over. Keep smashing.'],
  ['South-east of the jungle a long bridge leads to the Bone Desert.', 'Giant bones lie in the sand there. They were titans, long ago.'],
  ['The Scrap King is built from a thousand broken machines. Dodge the lasers and hit back!'],
  ['The Gearworks is in the Sunstone Canyon, north-east of the desert. I can hear little ones crying.'],
  ['Venomaw lives in the swamp to the north. Her spit burns. Keep moving!'],
  ['You have the Claw and the Heart. Bring them to the Altar.'],
  ['Igneox was the guardian of these islands. The Legion put a helmet on him. Poor old friend.'],
  ['One last smash, young one. The Citadel Core. Then everyone here is free.'],
  ['You freed the Titan Isles! I am so proud I could do a backflip. I will not. But I could.'],
];
const TURTLE_TIPS = [
  'Hidden relics are scattered around every land. Each one makes you a little stronger forever.',
  'Trees, rocks and crystals grow back after a while. You can never run out.',
  'The Tanuki in the corner will swap things you have for things you need.',
  'At night the cities light up. It is very pretty, right before you smash it.',
  'Three quick attacks in a row end with a giant slam.',
  'Some islands can only be reached by a kaiju who can swim in deep water.',
  'Giant clams hide in shallow water near the shore. Crack one open for a Pearl.',
  'Shiny yellow rocks near the mountains are full of Gold.',
  'Purple mushrooms glow in the forest at night. The Altar loves them.',
  'Factories, jets and maser tanks drop Gears. Gears make gadgets.',
];
const TANUKI_LINES = ['Psst! Wanna trade? Best deals in all the seven seas!', 'Got too much wood? I LOVE wood.', 'Tanuki Trading Company, at your service!'];
const PIP_LINES = ['Squeak! Thank you for saving me!', 'I am Pip. Can I come with you? I can bite ankles!', '(Pip will follow you and help collect loot.)'];
const HATCHLING_LINES = ['Peep! Thank you!', 'The robots were so mean. And you are so BIG!', 'Wheee! Freedom!'];
const IGNEOX_LINES = ['...My head. It is quiet again.', 'Thank you, little titan. The Legion made me fight you.', 'Their Core is across the iron bridge. Break it, and I will guard these islands once more.'];

const KEY_HELP = [
  ['WASD / Arrows', 'Move'], ['J or Space', 'Attack (3 hit combo)'], ['Shift', 'Dash'], ['K', 'Special 1'], ['L', 'Special 2'],
  ['I', 'ULTIMATE (when Rage is full)'], ['E', 'Talk / Use'], ['H / N', 'Eat Berry / Power Snack'], ['B', 'Pop a Bubble Charm'], ['M', 'Map'], ['Esc', 'Pause'],
];
