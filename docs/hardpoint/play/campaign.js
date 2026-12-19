/* HARDPOINT: the world of Verge and the Landfall story campaign.
 * Browser: window.HPWorld.  Node: require('./campaign.js')(HP) for testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.HPWorld = factory(root.HP);
})(typeof self !== 'undefined' ? self : this, function (HP) {
  'use strict';

  // ------------------------------------------------------------ the world map (coordinates on a 100 x 60 sheet)
  const REGIONS = {
    coast: { name: 'The Landing Coast', text: 'Where the first colony ships came down. Farms, scrapyards and old landing fields.' },
    orchard: { name: 'The Orchard Domes', text: 'Farmland and deep woods under the shattered agri-domes. Sight lines are short; fires travel.' },
    relay: { name: 'Relay Nine', text: 'Tundra round the northern relay. Snow, fog and long cold nights.' },
    deepcut: { name: 'Deepcut', text: 'Mountains riddled with mines. Steep ground, rock everywhere, and whoever holds the heights sees everything.' },
    kiln: { name: 'Kiln Ridge', text: 'Volcanic badlands. Bare rock, heat and dust: nowhere to hide and no way to cool off.' },
    spillway: { name: 'The Spillway', text: 'A river delta. Water everywhere: slow going, but a hot mech can stand in it all day.' },
    hollow: { name: 'Hollow Station', text: 'A ruined city. Buildings block every line of sight; fights happen at knife range.' },
    salt: { name: 'The Saltglass', text: 'Salt desert. Flat, open and blinding. Dust storms and heat waves; snipers love it.' },
    core: { name: 'The Foundry Core', text: 'The machine mind that built Verge. Nobody has come back from it yet.' },
  };
  const S = (id, name, x, y, region, biome, kind, links, blurb) => ({ id, name, x, y, region, biome, kind, links, blurb });
  const SITES = [
    S('daces', "Dace's Yard", 7, 36, 'coast', 'temperate', 'supply', ['landfall', 'wells'], 'A salvage yard with one working gantry. Home.'),
    S('landfall', 'Landfall Field', 13, 29, 'coast', 'temperate', 'battle', ['daces', 'greenhouse', 'saltglass'], 'The old landing field, littered with wrecks worth fighting over.'),
    S('greenhouse', 'Greenhouse Row', 23, 19, 'orchard', 'temperate', 'battle', ['landfall', 'millbrook', 'orchard', 'core'], 'Farm terraces and glasshouse frames.'),
    S('millbrook', 'Millbrook', 16, 10, 'orchard', 'temperate', 'supply', ['greenhouse'], 'A mill town that feeds half the coast.'),
    S('orchard', 'The Orchard Domes', 31, 10, 'orchard', 'forest', 'battle', ['greenhouse', 'icefall'], 'Forest grown wild through the broken domes.'),
    S('icefall', 'Icefall Depot', 40, 7, 'relay', 'tundra', 'supply', ['orchard', 'relay9'], 'A frozen fuel depot.'),
    S('relay9', 'Relay Nine', 49, 8, 'relay', 'tundra', 'battle', ['icefall', 'whiteout', 'core'], 'The northern relay mast, still listening.'),
    S('whiteout', 'Whiteout Pass', 61, 9, 'relay', 'tundra', 'battle', ['relay9', 'shaft12'], 'The only road east through the ice.'),
    S('shaft12', 'Shaft Twelve', 68, 8, 'deepcut', 'mountain', 'supply', ['whiteout', 'deepcut'], 'A mine head and its ore trains.'),
    S('deepcut', 'Deepcut', 75, 14, 'deepcut', 'mountain', 'battle', ['shaft12', 'marrow', 'core'], 'The great open-cast pit.'),
    S('marrow', 'Marrow Pass', 85, 21, 'deepcut', 'mountain', 'battle', ['deepcut', 'kiln'], 'A high pass between two ridgelines.'),
    S('kiln', 'Kiln Ridge', 88, 32, 'kiln', 'badlands', 'battle', ['marrow', 'cinder', 'slag'], 'Black rock above the foundries.'),
    S('slag', 'The Slagworks', 90, 40, 'kiln', 'badlands', 'supply', ['kiln', 'lock7'], 'Smelters that never went cold.'),
    S('cinder', 'Cinder Flats', 79, 40, 'kiln', 'badlands', 'battle', ['kiln', 'spillway', 'core'], 'A plain of ash and clinker.'),
    S('lock7', 'Lock Seven', 80, 51, 'spillway', 'delta', 'supply', ['slag', 'spillway'], 'The last working river lock.'),
    S('spillway', 'The Spillway', 71, 47, 'spillway', 'delta', 'battle', ['lock7', 'cinder', 'reed'], 'Where the terraforming river meets the sea.'),
    S('reed', 'Reedmarsh', 61, 51, 'spillway', 'delta', 'battle', ['spillway', 'sump'], 'Channels, reed beds and sunken machinery.'),
    S('sump', 'Sump Yard', 52, 53.5, 'hollow', 'city', 'supply', ['reed', 'hollow'], 'Pumps that keep the city dry, mostly.'),
    S('hollow', 'Hollow Station', 45, 47, 'hollow', 'city', 'battle', ['sump', 'tithe', 'core'], 'The dead transit hub at the heart of the old city.'),
    S('tithe', 'Tithe Road', 36, 50, 'hollow', 'city', 'battle', ['hollow', 'drydock'], 'Warehouses along the toll road.'),
    S('drydock', 'The Dry Dock', 28, 52.5, 'salt', 'desert', 'supply', ['tithe', 'saltglass'], 'Ships that will never float again.'),
    S('saltglass', 'The Saltglass', 22, 43, 'salt', 'desert', 'battle', ['drydock', 'wells', 'landfall', 'core'], 'A dry sea bed that shines like a mirror.'),
    S('wells', 'Glass Wells', 13, 49, 'salt', 'desert', 'battle', ['saltglass', 'daces'], 'The only water for a day in any direction.'),
    S('core', 'The Foundry Core', 53, 30, 'core', 'city', 'core', ['greenhouse', 'relay9', 'deepcut', 'cinder', 'hollow', 'saltglass'], 'Sealed. For now.'),
  ];
  SITES.forEach((s, i) => { s.seed = 7000 + i * 37; });
  const BIOME_COL = { temperate: '#7b9558', forest: '#3f6a3a', desert: '#d6c189', tundra: '#e3eaee', badlands: '#77655a', mountain: '#9a9a8a', delta: '#6f9a8a', city: '#8e8f86' };

  // ------------------------------------------------------------ Landfall, chapter 1: Salvage
  const rowOf = h => Math.floor(h / HP.COLS);
  const okHex = (map, h) => h >= 0 && map.terr[h] !== HP.T.BLDG && map.terr[h] !== HP.T.DEEP;
  function openNear(map, h0, used) { for (let rad = 0; rad < 8; rad++) for (const h of HP.disc(h0, rad)) if (HP.hdist(h, h0) === rad && okHex(map, h) && !(used && used.has(h))) { if (used) used.add(h); return h; } return h0; }
  const poi = (map, id) => map.pois.find(p => p.id === id).hex;
  const west = (map, k) => { const A = poi(map, 'A'), l = HP.hline(A, HP.idx(2, rowOf(A))); return l[Math.min(k, l.length - 1)]; };
  const east = (map, k) => { const A = poi(map, 'A'), l = HP.hline(A, HP.idx(40, rowOf(A))); return l[Math.min(k, l.length - 1)]; };
  const zone = (map, c, rad) => HP.disc(c, rad).filter(h => okHex(map, h));
  const scrapPilot = (cs, gun) => ({ callsign: cs, surname: '', gun, pil: 2, nerve: 2, tech: 2, tac: 2, traits: [] });
  function plan(design, pilot, over) { const p = HP.defaultPlan(design, pilot, 'yard'); p.rules = []; return Object.assign(p, over || {}); }
  const ENV = (typeof process !== 'undefined' && process.env) || {};
  const SIG = { dir: 'sentinel', holds: 'rockbreaker', ash: 'crucible', unb: 'wraith' }, RIVAL = { dir: 'ash', holds: 'unb', ash: 'holds', unb: 'dir' };
  const LIAISON = { dir: ['Warrant', 'Castellan'], holds: ['Shaft', 'Kowalski'], ash: ['Ledger', 'Petrov'], unb: ['Chorus', 'Iyer'] };
  // the chapter 3 company: you in the Harrow, your recruit in the Wren, and the mech your faction lends
  function company(map, ctx, used, hexes, objs) {
    const fac = ctx.faction || 'holds', L = LIAISON[fac];
    const you = plan('harrow', ctx.you, { obj: objs[0], hex: openNear(map, hexes[0], used) });
    const two = plan('wren', ctx.recruit || RECRUITS[2], { obj: objs[1], ability: 'second', hex: openNear(map, hexes[1], used) });
    const loan = HP.defaultPlan(SIG[fac], { callsign: L[0], surname: L[1], gun: 4, pil: 3, nerve: 4, tech: 3, tac: 3, traits: [] }, fac);
    loan.loan = true; loan.obj = objs[2]; loan.hex = openNear(map, hexes[2], used);
    return [you, two, loan];
  }
  function pair(map, ctx, used, hexes, objs) { // the lesson missions: you and your recruit
    return [plan('harrow', ctx.you, { obj: objs[0], hex: openNear(map, hexes[0], used) }), plan('wren', ctx.recruit || RECRUITS[2], { obj: objs[1], ability: 'second', hex: openNear(map, hexes[1], used) })];
  }
  function hotHarrow() {
    const b = HP.stockBuild('harrow');
    b.name = 'Harrow (as found)'; b.weapons = [['ac', 'RA'], ['hlaser', 'LA'], ['srm', 'LT'], ['srm', 'RT'], ['laser', 'CT']]; b.sinkT = 1; b.equip = []; b.armorT = 0;
    const w = HP.buildWeight(b); b.armorT = Math.max(0, Math.min(w.armorMax, Math.floor(w.free * 2) / 2)); b.custom = true;
    return b;
  }
  const RECRUITS = [
    { callsign: 'Vesper', surname: 'Tanaka', gun: 4, pil: 3, nerve: 2, tech: 2, tac: 2, traits: ['hothead'], bio: 'Best shot in the yard. Does not know when to quit.' },
    { callsign: 'Patch', surname: 'Lindqvist', gun: 2, pil: 3, nerve: 3, tech: 5, tac: 2, traits: ['mechanic', 'cautious'], bio: 'Keeps a machine alive. Keeps herself alive first.' },
    { callsign: 'Ox', surname: 'Haddad', gun: 3, pil: 3, nerve: 4, tech: 2, tac: 2, traits: ['wingman'], bio: 'Steady. Shoots straighter with a friend beside him.' },
  ];

  const MISSIONS = [
    {
      id: 'm1', site: 'landfall', title: '1. Wake-up call', seed: 4107, biome: 'temperate', weather: 'clear',
      teaches: 'How a battle plays out: you set the plan, the pilot fights, you watch the replay.',
      intro: [
        'So you are the one who inherited this heap. I am Dace. I kept your aunt\'s machines walking for thirty years, and I will do the same for you, if there is anything left to walk.',
        'There is one Harrow in the gantry. She is battered, the left arm is half gone, but she fires. And there is a Scrapper in a stolen Jackal stripping wrecks at the depot on Landfall Field. Those wrecks are the only money we have.',
        'You do not steer in a fight. You choose where she drops, and I have set her plan to hunt. Then you watch and learn. Put her down somewhere in the marked ground and launch.',
      ],
      allow: [], objectives: false, maxTime: 180,
      setup(map, ctx) {
        const used = new Set();
        const you = plan('harrow', ctx.you, { obj: [{ t: 'hunt' }], hpFrac: [1, 0.85, 0.8, 0.9, 0.5, 0.9, 0.9, 0.8], hex: openNear(map, west(map, 12), used) });
        const e = plan('jackal', scrapPilot('Gristle', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: [0.7, 0.65, 0.65, 0.65, 0.7, 0.7, 0.7, 0.7], hex: openNear(map, east(map, 4), used) });
        return { player: [you], enemy: [e], zone: zone(map, west(map, 12), 3) };
      },
      tips: [
        { at: 1, text: 'This is the replay. Your Harrow walks hex by hex towards the depot on her own. Drag to pan, scroll to zoom, or leave the camera to follow the action.' },
        { type: 'fire', side: 0, text: 'She opened fire by herself. A weapon fires when the target is in range, in front of the mech, and in clear sight. Each weapon has its own range and rhythm.' },
        { type: 'hit', side: 1, text: 'A hit. Damage lands on one body part, depending on where the shot came from. Watch the Jackal\'s armour diagram on the right change colour.' },
        { type: 'loc', text: 'A body part is gone, and any weapon mounted there with it. Lose the head or the centre torso and the mech is finished; the pilot ejects.' },
      ],
      debriefWin: 'One Jackal, scrapped. The wrecks are ours, and so is the Jackal\'s reactor. That pays the gantry rent for a month. Not bad for a first morning.',
      debriefLose: 'She is down, but you are breathing and I can rebuild her by morning. Try a different patch of ground: high ground and cover both matter more than you would think.',
    },
    {
      id: 'm2', site: 'landfall', title: '2. Running hot', seed: 4141, biome: 'temperate', weather: 'heat',
      teaches: 'Heat: every weapon makes it, heat sinks shed it, and a mech that overheats shuts down.',
      intro: [
        'Word got round. Another Scrapper is on the field, this one in a Harrow as good as ours. And today it is hot enough to fry an egg on the armour.',
        'Your aunt bolted a heavy laser and a second missile rack onto ours and never added the heat sinks to match. Fire everything and she cooks herself: aim goes first, then the reactor shuts down and you stand there like a statue.',
        'The last pilot had her set to Hot: always fire. Change the heat setting before you launch. Balanced holds fire above 92% heat. Cool holds above 70%. On a day like this I know which I would pick.',
      ],
      allow: ['heat'], objectives: false, maxTime: 200,
      setup(map, ctx) {
        const used = new Set();
        const you = plan(hotHarrow(), ctx.you, { obj: [{ t: 'hunt' }], heat: 'hot', role: 'skirmisher', hex: openNear(map, west(map, 12), used) });
        const e = plan('harrow', scrapPilot('Mullock', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: [0.8, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6].map(v => v * 1.15), hex: openNear(map, east(map, 4), used) });
        return { player: [you], enemy: [e], zone: zone(map, west(map, 12), 3) };
      },
      tips: [
        { at: 2, text: 'Watch the thin orange bar under your mech, and the heat bar on her card. In a heat wave she sheds heat far more slowly than usual.' },
        { type: 'shutdown', side: 0, text: 'Shut down! The reactor tripped at 100% heat. For three seconds she cannot move or fire, and every shot at her hits more easily. A cooler heat setting avoids this.' },
        { type: 'shutdown', side: 1, text: 'The Scrapper overheated and shut down. A shut-down mech is the easiest target there is.' },
      ],
      debriefWin: 'There. She runs hot, but you kept her under the line. Later I will show you the mech lab: more heat sinks, or fewer guns. Everything is a trade.',
      debriefLose: 'Cooked, or near enough. In this heat even Balanced runs her too close to the line: aim goes soft long before the reactor trips. Try Cool, and look for water to stand in.',
    },
    {
      id: 'm3', site: 'greenhouse', title: '3. Where it hurts', seed: 4167, biome: 'temperate', weather: 'clear',
      teaches: 'Ground and armour: height, cover, and why you never show an enemy your back.',
      intro: [
        'Two Jackals this time, up at Greenhouse Row. Light, fast, and they hunt as a pair: one holds your attention while the other gets behind you. Back plates are a fraction of what a mech carries in front.',
        'Look at the board before you drop. The numbers are height. A mech on high ground shoots further and straighter. Woods and rocks spoil the enemy\'s aim; rocks and water hide your legs.',
        'You can change her role and who she shoots first. A Brawler walks straight in. A Skirmisher keeps her distance and looks for good ground. A Sniper finds a hill and stays on it.',
      ],
      allow: ['role', 'target'], objectives: false, maxTime: 220,
      setup(map, ctx) {
        const used = new Set();
        const you = plan('harrow', ctx.you, { obj: [{ t: 'hunt' }], hex: openNear(map, west(map, 13), used) });
        const hp = [0.6, 0.55, 0.55, 0.55, 0.6, 0.6, 0.6, 0.6];
        const e1 = plan('jackal', scrapPilot('Nettle', 2), { obj: [{ t: 'hunt' }], role: 'scout', rules: [{ if: 'enemy_back', then: 'flank' }], hpFrac: hp, hex: openNear(map, east(map, 4), used) });
        const e2 = plan('jackal', scrapPilot('Burr', 2), { obj: [{ t: 'hunt' }], role: 'scout', rules: [{ if: 'enemy_back', then: 'flank' }], hpFrac: hp, hex: openNear(map, east(map, 6), used) });
        return { player: [you], enemy: [e1, e2], zone: zone(map, west(map, 13), 4) };
      },
      tips: [
        { at: 2, text: 'Hover over a hex while paused to read its terrain and height. Your Harrow chooses nearby hexes for herself, and prefers high ground and cover when her role allows.' },
        { type: 'hit', side: 0, test: e => e.rear, text: 'Hit from behind! A shot from behind lands on the thin rear plate, and once that plate is gone it does 70% more damage to the torso. Scouts are built to get there. Facing matters: she turns towards whoever she is shooting at.' },
        { type: 'loc', side: 1, text: 'One Jackal is losing parts. Light mechs are quick and hard to hit, but they cannot take punishment.' },
      ],
      debriefWin: 'Both of them. You are getting the hang of reading the ground. One mech cannot watch its own back, though. It is time we found you a second pilot.',
      debriefLose: 'They got round you. Try a drop hex with a hill or woods to fight from, or tell her to shoot the weakest first so one of them dies quickly.',
    },
    {
      id: 'm4', site: 'landfall', title: '4. A second pilot', seed: 4160, biome: 'temperate', weather: 'clear',
      teaches: 'Two mechs: objectives for each, roles that fit together, and a pilot with a mind of their own.',
      pick: true,
      intro: [
        'I have patched up the Wren that Jackal left us parts for. Fast, jump jets, a smoke mortar. She needs a pilot, and three people have asked. None of them is perfect. Pick one; you will be living with their habits.',
        'The Scrappers have dug in at the depot, three of them, all shot up from fighting each other. We do not need to kill them all. Take the depot and hold it for ten seconds and they will run.',
        'Give each mech an objective. One can take the depot while the other hunts, or one can escort the other. Each pilot follows their own plan; where the plans fit together, you win.',
      ],
      allow: ['role', 'target', 'heat'], objectives: true, maxTime: 240, goal: { poi: 'A', side: 0, hold: 10 },
      setup(map, ctx) {
        const used = new Set();
        const you = plan('harrow', ctx.you, { obj: [{ t: 'take', p: 'A' }, { t: 'hunt' }], hex: openNear(map, west(map, 13), used) });
        const two = plan('wren', ctx.recruit || RECRUITS[2], { obj: [{ t: 'escort', u: 0 }, { t: 'hunt' }], ability: 'second', hex: openNear(map, west(map, 14), used) });
        const es = [['jackal', 'Gall', 0.38, 1], ['harrow', 'Slake', 0.3, 0], ['jackal', 'Rust', 0.38, 2]].map(([d, cs, f, k]) => plan(d, scrapPilot(cs, 1), { obj: [{ t: 'defend', p: 'A' }], hpFrac: [f, f, f, f, f, f, f, f], hex: openNear(map, east(map, k + 3), used) }));
        return { player: [you, two], enemy: es, zone: zone(map, west(map, 13), 4) };
      },
      tips: [
        { at: 2, text: 'Two mechs now, each with its own card on the left. Click a card to jump the camera to that mech.' },
        { type: 'capture', test: e => e.owner === 0, text: 'The depot is yours. A point goes to the side with clearly more tonnage within two hexes of it. Hold it for ten seconds and the job is done.' },
        { type: 'down', side: 0, text: 'One of yours is down. In a campaign that mech would need rebuilding and the pilot might be hurt. With two mechs, the survivor now fights alone.' },
      ],
      win: R => R.result.winner === 0,
      debriefWin: 'The depot is ours, and the yard has two working machines and two pilots. That makes us a company, near enough. There are contracts going, proper ones, with the big powers. But that is tomorrow\'s trouble.',
      debriefLose: 'Not this time. Three against two is hard odds: make sure your two fight together. Escort keeps one beside the other; a Skirmisher and a Scout work better than two mechs walking in separately.',
    },
    {
      id: 'm5', site: 'saltglass', title: '5. Rules of engagement', seed: 4206, biome: 'desert', weather: 'clear',
      teaches: 'If/then rules: orders a pilot follows by themselves when the moment comes.',
      intro: [
        'First proper contract. A Scrapper Bulwark and its Jackal escort are squatting on a depot out on the Saltglass. The Bulwark is a heavy: two big autocannons, and it will out-trade either of ours toe to toe. Out here there is nowhere to hide, either.',
        'So we fight clever. Each pilot can carry up to three rules: if this, then that. They are checked from the top, every second, and the first one that is true takes over from the mech\'s usual behaviour.',
        'Try giving the Wren "if an enemy shows me its back, flank behind them", and both of them "if I am badly damaged, fall back out of sight". A mech that breaks contact lives to shoot again. No rules at all is a choice too. Not a good one.',
      ],
      allow: ['role', 'target', 'rules'], objectives: false, maxTime: 220,
      setup(map, ctx) {
        const used = new Set(), f = v => [v, v, v, v, v, v, v, v];
        const you = plan('harrow', ctx.you, { obj: [{ t: 'hunt' }], hex: openNear(map, west(map, 12), used) });
        const two = plan('wren', ctx.recruit || RECRUITS[2], { obj: [{ t: 'hunt' }], ability: 'second', hex: openNear(map, west(map, 13), used) });
        const e1 = plan('bulwark', scrapPilot('Maul', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: f(0.55 * 0.8), hex: openNear(map, east(map, 4), used) });
        const e2 = plan('jackal', scrapPilot('Nip', 2), { obj: [{ t: 'hunt' }], role: 'scout', rules: [{ if: 'enemy_back', then: 'flank' }], hpFrac: f(0.6 * 0.8), hex: openNear(map, east(map, 6), used) });
        return { player: [you, two], enemy: [e1, e2], zone: zone(map, west(map, 12), 4) };
      },
      tips: [
        { at: 2, text: 'Rules are checked top to bottom, once a second. When one is true, the pilot says so on the radio below the map and acts on it until it stops being true.' },
        { type: 'radio', side: 0, test: e => /back|breather|sight/i.test(e.text) && !/your back/i.test(e.text), text: 'A fall-back rule just fired. That mech is breaking line of sight instead of standing and trading shots. Once it is out of danger the rule stops applying and it comes back in.' },
        { type: 'radio', side: 0, test: e => /flank|round behind/i.test(e.text), text: 'A flank rule fired: that pilot saw an enemy\'s back and is working round to it. Hits from behind break the thin rear plate, then do 70% more damage to the torso.' },
      ],
      debriefWin: 'A Bulwark, taken apart by two machines half its weight. That is what rules are for: your pilots did the right thing at the right second without being told. The client paid in full.',
      debriefLose: 'It out-traded you. Give the Wren the flank rule and both of them the fall-back rule, and look at their roles: a Skirmisher keeps its distance from those autocannons, a Brawler walks into them.',
    },
    {
      id: 'm6', site: 'orchard', title: '6. The mech lab', seed: 4245, biome: 'forest', weather: 'clear',
      teaches: 'Refitting: every tonne of defence is a tonne you could have spent on guns.',
      intro: [
        'The Orchard Domes. Somebody is paying well to clear out a Scrapper crew with two Brigands. Missile boats: they sit back behind the trees and rain long-range missiles on anything their little Jackal can see.',
        'I have opened the mech lab for you. Every chassis has a tonnage limit, and everything you bolt on comes out of it: armour, guns, heat sinks, equipment. Use the Refit button on each mech.',
        'Against missiles, a point-defence turret shoots down nearly half of what comes in. Reactive plating takes a quarter off missiles and shells, though lasers then hurt more. Or strip something out and add armour. Or change nothing and see how that goes.',
      ],
      allow: ['lab', 'role', 'target'], objectives: false, maxTime: 240,
      setup(map, ctx) {
        const used = new Set(), f = v => [v, v, v, v, v, v, v, v];
        const you = plan('harrow', ctx.you, { obj: [{ t: 'hunt' }], hex: openNear(map, west(map, 12), used) });
        const two = plan('wren', ctx.recruit || RECRUITS[2], { obj: [{ t: 'hunt' }], ability: 'second', hex: openNear(map, west(map, 13), used) });
        const e1 = plan('brigand', scrapPilot('Hail', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: f(0.7 * 0.78), hex: openNear(map, east(map, 5), used) });
        const e2 = plan('brigand', scrapPilot('Sleet', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: f(0.7 * 0.78), hex: openNear(map, east(map, 7), used) });
        const e3 = plan('jackal', scrapPilot('Peep', 2), { obj: [{ t: 'hunt' }], hpFrac: f(0.5 * 0.78), hex: openNear(map, east(map, 2), used) });
        return { player: [you, two], enemy: [e1, e2, e3], zone: zone(map, west(map, 12), 4) };
      },
      tips: [
        { at: 2, text: 'Long-range missiles arc over hills and woods, so the Brigands can hit you without seeing you, as long as their Jackal can. Kill the spotter and they go blind.' },
        { type: 'fire', test: (e, R) => e.shots && e.shots.some(x => x.ams) && R.units[e.t] && R.units[e.t].side === 0, text: 'Your point-defence turret just shot missiles out of the air. It carries 40 shots, and a big enough volley still gets some through.' },
        { type: 'fire', test: (e, R) => e.shots && e.shots.some(x => x.ams) && R.units[e.t] && R.units[e.t].side === 1, text: 'Their point-defence turret just shot some of your missiles out of the air. The Brigands carry one each, so lasers and cannon are the better tools against them.' },
        { type: 'down', side: 1, test: (e, R) => R.units[e.u].name === 'Jackal', text: 'The spotter is down. Unless a Brigand can see you itself, its long-range missiles now have nothing to aim at.' },
      ],
      debriefWin: 'Two missile boats and their spotter. Whatever you did in the lab, it worked. Remember the trade: the heaviest thing on a mech should be the thing it most needs today.',
      debriefLose: 'Buried in missiles. Open the lab and fit a point-defence turret on the Harrow (drop the blast vents to make room), or reactive plating. And go for the Jackal first: it is their eyes.',
    },
    {
      id: 'm7', site: 'landfall', title: '7. Pay or salvage', seed: 4259, biome: 'temperate', weather: 'clear', resources: true, playOut: true, haulerFee: 60,
      teaches: 'Resources: tag them, hold the ground, and bring a ship big enough to lift them.',
      intro: [
        'No client this time. Landfall Field is littered with salvage, and a rival crew has had the same idea. Whoever lifts 200 credits\' worth goes home happy. You can see the marked resources on the board.',
        'Give a mech the Secure resources objective and it goes to each in turn and tags it: five seconds beside it, undisturbed. When the dust settles our salvage ship lifts everything we tagged, as long as no enemy is standing within four hexes of it, and as long as it fits.',
        'That is the catch. The skiff is free and lifts 20 tonnes. The hauler lifts 45 but the owner takes 60 credits. A data core weighs 2 tonnes and is worth 140. An alloy stack weighs 16 and is worth 90. Choose what you chase.',
      ],
      allow: ['role', 'ship'], objectives: true, maxTime: 150,
      setup(map, ctx) {
        const used = new Set(), f = v => [v, v, v, v, v, v, v, v];
        const you = plan('harrow', ctx.you, { obj: [{ t: 'hunt' }, { t: 'secure' }], hex: openNear(map, west(map, 12), used) });
        const two = plan('wren', ctx.recruit || RECRUITS[2], { obj: [{ t: 'secure' }, { t: 'hunt' }], ability: 'second', hex: openNear(map, west(map, 13), used) });
        const C = poi(map, 'C');
        const e1 = plan('jackal', scrapPilot('Magpie', 2), { obj: [{ t: 'secure' }, { t: 'hunt' }], hpFrac: f(0.55), hex: openNear(map, HP.hline(C, HP.idx(50, rowOf(C)))[6], used) });
        const e2 = plan('harrow', scrapPilot('Jay', 2), { obj: [{ t: 'secure' }, { t: 'hunt' }], hpFrac: f(0.45), hex: openNear(map, HP.hline(C, HP.idx(50, rowOf(C)))[8], used) });
        const z = []; for (const zz of map.zones[0]) for (const h of zz.hexes) if (okHex(map, h)) z.push(h);
        return { player: [you, two], enemy: [e1, e2], zone: z };
      },
      tips: [
        { at: 2, text: 'The coloured squares are resources. Zoom in to read each one\'s name and value. This battle runs its full two and a half minutes even if you destroy the rival crew: the point is what you hold at the end.' },
        { type: 'tag', test: e => e.side === 0, text: 'Tagged: the ring in your colour marks it for your salvage ship. It can still be re-tagged by the other side, and it is only lifted if no enemy mech stands within four hexes when the battle ends.' },
        { type: 'tag', test: e => e.side === 1, text: 'The rival crew tagged one. Destroy them or chase them off and you can tag it back: stand beside it for five seconds.' },
      ],
      win: (R, ctx) => R.haul[0].value - (ctx && ctx.ship === 'large' ? 60 : 0) >= 200,
      debrief: (R, ctx) => { const h = R.haul[0], fee = ctx && ctx.ship === 'large' ? 60 : 0; return `Lifted: ${h.lifted.map(x => x.name + ' (' + x.value + ')').join(', ') || 'nothing'}. ${h.missed.length ? 'Left behind for lack of space: ' + h.missed.map(x => x.name).join(', ') + '. ' : ''}${fee ? 'Hauler fee 60. ' : ''}Net ${h.value - fee} credits of the 200 needed.`; },
      debriefWin: 'That will keep the lights on. Notice what you left on the field and why: weight, time, or somebody standing next to it with a gun.',
      debriefLose: 'Not enough. Look at what was left behind for lack of space: the hauler costs 60 and lifts more than twice as much. Keep one mech tagging while the other keeps the rival crew off, and do not send both hunting.',
    },
    {
      id: 'm8', site: 'greenhouse', title: '8. Choosing sides', seed: 4272, biome: 'temperate', weather: 'clear', pickFaction: true, scoreWin: 450,
      teaches: 'Factions and points: fight for one of the four powers, with their mech and their support, and win on objectives.',
      intro: [
        'Four envoys in my yard in one week. The Directorate, the Free Holds, the Combine, the Unbound: each wants the Core for its own reasons, and each wants a company that knows this coast. Yours.',
        'Pick one. They lend us their signature mech and its pilot, and whatever support they bring: a recon drone, militia tanks, artillery, a drone swarm. Their way of fighting comes with it.',
        'This is a real battle. Five points on the map; each one you hold scores every second, refineries double. Destroyed enemy mechs score their tonnage. First to 450 wins. Give every mech an objective: you cannot win this by brawling in one corner.',
      ],
      allow: ['role', 'target', 'heat'], objectives: true, maxTime: 270,
      setup(map, ctx) {
        const fac = ctx.faction || 'holds', used = new Set();
        const SIG = { dir: 'sentinel', holds: 'rockbreaker', ash: 'crucible', unb: 'wraith' }, RIVAL = { dir: 'ash', holds: 'unb', ash: 'holds', unb: 'dir' };
        const LIAISON = { dir: ['Warrant', 'Castellan'], holds: ['Shaft', 'Kowalski'], ash: ['Ledger', 'Petrov'], unb: ['Chorus', 'Iyer'] }[fac];
        const zc = k => { const hs = map.zones[0][k].hexes.filter(h => okHex(map, h)); return hs[Math.floor(hs.length / 2)]; };
        const near = ['A', 'B'];
        const you = plan('harrow', ctx.you, { obj: [{ t: 'take', p: near[0] }, { t: 'take', p: 'C' }], hex: openNear(map, zc(0), used) });
        const two = plan('wren', ctx.recruit || RECRUITS[2], { obj: [{ t: 'take', p: near[1] }, { t: 'take', p: 'C' }], ability: 'second', hex: openNear(map, zc(2), used) });
        const loan = HP.defaultPlan(SIG[fac], { callsign: LIAISON[0], surname: LIAISON[1], gun: 4, pil: 3, nerve: 4, tech: 3, tac: 3, traits: [] }, fac);
        loan.loan = true; loan.obj = [{ t: 'take', p: 'C' }, { t: 'hunt' }]; loan.hex = openNear(map, zc(1), used);
        const enemy = HP.autoDeploy(map, 1, HP.autoDrop(RIVAL[fac], 9000 + fac.length * 13 + fac.charCodeAt(0), 150, { variants: 0 }), 77);
        enemy.forEach(p => { p.pilot.gun = Math.min(p.pilot.gun, 3); p.hpFrac = new Array(8).fill(0.85 * 0.85 * 0.9); });
        const z = []; for (const zz of map.zones[0]) for (const h of zz.hexes) if (okHex(map, h)) z.push(h);
        return { player: [you, two, loan], enemy, zone: z, faction: fac, oppFaction: RIVAL[fac] };
      },
      tips: [
        { at: 2, text: 'The bars at the top are the score. The letters between them are the five points, coloured by who holds each. Your faction\'s support arrives with you: watch for it.' },
        { type: 'capture', test: e => e.owner === 0, text: 'A point taken. It now scores for you every second you hold it. The side with clearly more tonnage within two hexes takes a point, so a heavy mech can push scouts off one.' },
        { type: 'capture', test: e => e.owner === 1, text: 'They have a point. Points are won by being there: send someone to take it back, or take two of theirs.' },
      ],
      debriefWin: 'So that is how they fight. You have picked your side, and they have noticed you. Everything after this is bigger: more tonnage, worse weather, and the Foundry waking up. But you are not a salvage yard any more.',
      debriefLose: 'They held more ground for longer. Spread your objectives: one mech per nearby point, the heavy one to the relay in the middle. You can change faction on the briefing and try another way of fighting.',
    },
    {
      id: 'm9', site: 'wells', title: '9. Pick your weather', seed: 4310, biome: 'desert', weather: 'clear', ch3: true,
      pickWeather: [['clear', 'Midday', 'Clear skies. Everyone sees as far as their guns reach.'], ['fog', 'Dawn', 'Fog off the wells. Sight is cut to a third and nobody can aim a gun past 6 hexes.'], ['storm', 'Tonight', 'An electrical storm. Every few seconds lightning hits the tallest machine on high ground.']],
      teaches: 'Weather: the same fight goes differently in fog, storm or clear air. Choose the hour that suits your mechs.',
      intro: [
        'Our new patrons want Glass Wells cleared before they commit their own machine, so this one is just the two of us. Somebody has parked two Longreaches on the high ground by the water. Heavy snipers, three storeys tall, with rail guns that reach across the whole flat. On a clear day they will take us apart before we get a shot off.',
        'So do not go on a clear day. Weather changes the rules for everybody at once. Fog stops anyone aiming past five hexes, which suits a brawler. Rain weakens lasers and cools mechs. Heat makes everyone run hot. Storms throw lightning at whatever stands tallest on high ground.',
        'Think about what each hour does to them and what it does to us. Fog gets us close, but up close they are still twice our weight. We are small and we can stay low. They are the tallest things for miles, and they like a hill.',
      ],
      allow: ['role', 'target', 'heat'], objectives: false, maxTime: 240,
      setup(map, ctx) {
        const used = new Set(), f = v => [v, v, v, v, v, v, v, v], fac = ctx.faction || 'holds';
        const D0 = +(ENV.M9D || 18), EH = +(ENV.M9HP || 0.45), EG = +(ENV.M9G || 3);
        const player = pair(map, ctx, used, [west(map, D0), west(map, D0 + 1)], [[{ t: 'hunt' }], [{ t: 'hunt' }]]);
        const e1 = HP.defaultPlan(ENV.M9E || 'longreach', scrapPilot('Plumb', EG), 'scrap'); e1.obj = [{ t: 'defend', p: 'A' }]; e1.hpFrac = f(EH); e1.hex = openNear(map, east(map, 5), used);
        const e2 = HP.defaultPlan(ENV.M9E || 'longreach', scrapPilot('Level', EG), 'scrap'); e2.obj = [{ t: 'defend', p: 'A' }]; e2.hpFrac = f(EH); e2.hex = openNear(map, east(map, 8), used);
        const e3 = HP.defaultPlan('jackal', scrapPilot('Glass', 2), 'scrap'); e3.obj = [{ t: 'hunt' }]; e3.hpFrac = f(0.5); e3.hex = openNear(map, east(map, 1), used);
        return { player, enemy: ENV.M9J ? [e1, e2, e3] : ENV.M9N ? [e1] : [e1, e2], zone: zone(map, west(map, D0 + 1), 4) };
      },
      tips: [
        { at: 2, text: 'The weather is shown above the map, and the Weather box beside the map says what it changes. It applies to both sides equally: the skill is in choosing weather that hurts them more than you.' },
        { type: 'lightning', test: e => e.u != null, text: 'Lightning. It goes for the tallest mech on the highest ground: heat, and a hit to the head or centre torso. In a storm, keep your tall mechs off the ridges.' },
      ],
      debriefWin: 'The sky did half the work. Two tall machines on a ridge in a lightning storm: they picked the ground, and you picked the hour. Weather is the one thing on a battlefield nobody pays for. Read the forecast before you pick your mechs, not after.',
      debrief(R) { return R.result.winner === 0 ? '' : R.map.weather === 'fog' ? 'Fog on its own was not enough here. It got you close without a scratch, but those two are still twice your weight at any range. Fog pays when you are the better brawler.' : R.map.weather === 'clear' ? 'In clear air they saw you coming the whole way in.' : ''; },
      debriefLose: 'Go back and choose a different hour on the briefing. Ask what each kind of weather does to a tall, heavy machine that likes to stand on a hill.',
    },
    {
      id: 'm10', site: 'relay9', title: '10. What the Foundry left', seed: 4327, biome: 'tundra', weather: 'clear', ch3: true,
      teaches: 'The Foundry: its machines shoot at everyone. Read their range on the map and choose where you drop.',
      intro: [
        'Relay Nine. A crew of Scrappers is stripping the depot there, and we want them gone. That part is easy. The hard part is in front of them: two Foundry auto-turrets, still live after sixty years, one each side of the road.',
        'Foundry machines belong to nobody. They shoot whatever comes in range, us or anyone else: a laser and a twin cannon each, ten hexes of reach, and more armour than a medium mech. The dashed red rings on the map show how far their guns reach.',
        'You have two drop zones. One is by the road, inside the rings. The other is off to the side, clear of them. Click a mech, then click a marked hex in the zone you want. Move both.',
      ],
      allow: ['role', 'target'], objectives: false, maxTime: 260,
      setup(map, ctx) {
        const used = new Set(), f = v => [v, v, v, v, v, v, v, v], fac = ctx.faction || 'holds';
        const A = poi(map, 'A'), E = east(map, 5), T0 = west(map, 7), col = h => h % HP.COLS;
        const ring = HP.disc(T0, 3).filter(h => HP.hdist(h, T0) === 3 && okHex(map, h) && Math.abs(col(h) - col(T0)) <= 1);
        const T1 = ring.reduce((a, h) => (rowOf(h) < rowOf(a) ? h : a), ring[0]), T2 = ring.reduce((a, h) => (rowOf(h) > rowOf(a) ? h : a), ring[0]);
        const tur = [T1, T2], td = h => Math.min(HP.hdist(h, T1), HP.hdist(h, T2));
        const dC = west(map, 19);
        let best = -1, bs = 1e9;
        for (const need of [11, 10, 9]) {
          for (let h = 0; h < HP.NH; h++) {
            if (!okHex(map, h) || col(h) > col(A) + 1 || col(h) < 2 || rowOf(h) < 2 || rowOf(h) > HP.ROWS - 3) continue;
            const d = HP.hdist(h, E); if (d < 13 || d > 18 || td(h) < 13) continue;
            if (HP.hline(h, E).some(x => td(x) < need)) continue;
            const sc = d + Math.abs(col(h) - col(dC)) * 0.3; if (sc < bs) { bs = sc; best = h; }
          }
          if (best >= 0) break;
        }
        if (best < 0) best = dC;
        const direct = zone(map, dC, 2), flank = zone(map, best, 2);
        const player = pair(map, ctx, used, [dC, dC], [[{ t: 'hunt' }], [{ t: 'hunt' }]]);
        const e1 = plan('harrow', scrapPilot('Strip', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: f(0.6), hex: openNear(map, east(map, 4), used) });
        const e2 = plan('jackal', scrapPilot('Pry', 2), { obj: [{ t: 'defend', p: 'A' }], hpFrac: f(0.6), hex: openNear(map, east(map, 6), used) });
        map.neutrals = tur.map(h => ({ type: 'turret', hex: h }));
        const fu = new Set(), flankHexes = [0, 1].map(() => openNear(map, best, fu));
        return { player, enemy: [e1, e2], zone: direct.concat(flank.filter(h => !direct.includes(h))), flankHexes };
      },
      tips: [
        { at: 2, text: 'The turrets are the grey guns on hazard-striped pads. They are not on anybody\'s side: watch who they shoot at.' },
        { type: 'fire', test: (e, R) => R.units[e.u].kind === 'turret' && R.units[e.t].side === 0, text: 'A Foundry turret has you in range. It will keep firing at the nearest thing it can see until that thing leaves or dies. You can destroy a turret, but it costs time and armour you may need for the real fight.' },
        { type: 'fire', test: (e, R) => R.units[e.u].kind === 'turret' && R.units[e.t].side === 1, text: 'The turret is shooting the Scrappers. Foundry machines attack everyone, so an enemy pushed into their range is an enemy getting shot for free.' },
      ],
      debriefWin: 'Clean. The turrets are still standing and it does not matter. Half of fighting near the Foundry is knowing which machines you can simply walk around.',
      debriefLose: 'The turrets chewed you up before the Scrappers fired a shot. On the drop screen, click each mech and then a hex in the other zone, the one outside the dashed red rings.',
    },
    {
      id: 'm11', site: 'whiteout', title: '11. Hold the pass', seed: 4345, biome: 'tundra', weather: 'snow', ch3: true,
      teaches: 'Holding ground: a Defend objective keeps a mech on the point, braced and in cover. Chasing gives the point away.',
      intro: [
        'Word is out that somebody is making a run at the Core, and everybody wants to be second. A rival company is coming through Whiteout Pass in three groups, and the only depot on the pass is ours. Hold it until they give up.',
        'This is the opposite of everything so far. You do not need to kill them. You need to be standing on the depot when the snow settles. A mech told to Defend stays within reach of its point, uses cover, and braces when it is being hit. A mech told to Hunt will chase the first wave down the valley and leave the door open for the second.',
        'Snow slows everyone and cools the guns. Three waves, about forty seconds apart. Be on the depot at the end.',
      ],
      allow: ['role', 'target', 'heat'], objectives: true, maxTime: 170,
      setup(map, ctx) {
        const used = new Set(), f = v => [v, v, v, v, v, v, v, v], fac = ctx.faction || 'holds', A = poi(map, 'A');
        const D = [{ t: 'defend', p: 'A' }, { t: 'hunt' }];
        const player = pair(map, ctx, used, [A, A], [D, D]);
        const far = east(map, 17), wave = (design, cs, at, k, hp) => { const p = HP.defaultPlan(design, scrapPilot(cs, 2), 'scrap'); p.obj = [{ t: 'take', p: 'A' }, { t: 'hunt' }]; p.hpFrac = f(hp); p.hex = openNear(map, far, used); if (at) p.enterAt = at + k * 2; return p; };
        const WH = +(ENV.M11HP || 0.3), enemy = [wave('jackal', 'Frost', 0, 0, WH), wave('wren', 'Rime', 0, 1, WH), wave('harrow', 'Sleet', 42, 0, WH), wave('jackal', 'Hail', 42, 1, WH), wave('bulwark', 'Drift', 84, 0, WH)];
        return { player, enemy, zone: zone(map, A, 3) };
      },
      tips: [
        { at: 2, text: 'Your mechs start on the depot. The letter A under the clock shows who holds it. Nothing else matters at the end.' },
        { type: 'capture', test: e => e.owner !== 0 && e.was === 0, text: 'The depot has slipped out of your hands. A point belongs to whoever has clearly more tonnage within two hexes of it, so mechs that wander off give it away.' },
        { at: 44, text: 'Second wave coming in from the east. Mechs on a Defend objective will hold their ground; mechs that chased the first wave are now out of position.' },
      ],
      win: R => R.result.winner === 0 && (R.result.reason !== 'time' || R.result.pois.find(p => p.id === 'A').owner === 0),
      debrief: R => `Depot A at the end: ${['yours', 'theirs'][R.result.pois.find(p => p.id === 'A').owner] || 'nobody\'s'}.`,
      debriefWin: 'Still ours. Three waves and they never got a foot on it. Most battles are won by the side that decided what it needed and refused to be pulled off it.',
      debriefLose: 'They got the depot. Set every mech\'s first objective to Defend Depot A, and leave Hunt for second. A Brawler or Support role holds ground better than a Scout.',
    },
    {
      id: 'm12', site: 'core', title: '12. The breach', seed: 4361, biome: 'city', weather: 'night', ch3: true, company: true, goal: { poi: 'C', side: 0, hold: +(ENV.M12H || 25) },
      teaches: 'Everything together: weather, the Foundry, a rival, and one point that has to be taken and held.',
      intro: [
        'This is it. The Core is cracked open at the relay gate in the middle of the old city, and whoever holds that gate for twenty-five seconds gets a salvage claim that will make everything before it look like scrap money.',
        'It is night: sight is more than halved and long shots go wide, but anything that fires lights itself up. The Foundry has two turrets on the gate and a drone nest behind it. Kill a nest and its hunter drones drop out of the sky with it. And your old friends from the pass are coming in from the far side for the same prize.',
        'You have the whole kit now. Roles, targets, heat, rules, objectives, three drop zones. Our patrons have sent their own machine and pilot at last. Take relay C and hold it twenty-five seconds. However you do it, do it before they do.',
      ],
      allow: ['role', 'target', 'heat', 'rules'], objectives: true, maxTime: 280,
      setup(map, ctx) {
        const used = new Set(), fac = ctx.faction || 'holds', C = poi(map, 'C'), col = h => h % HP.COLS;
        const zc = k => { const hs = map.zones[0][k].hexes.filter(h => okHex(map, h)); return hs[Math.floor(hs.length / 2)]; };
        const TC = [{ t: 'take', p: 'C' }, { t: 'hunt' }];
        const z1 = map.zones[0][1].hexes.filter(h => okHex(map, h)), zi = Math.floor(z1.length / 2); // every start hex is inside a drop zone
        const player = company(map, ctx, used, [z1[zi], zc(0), z1[Math.min(z1.length - 1, zi + 2)]], [TC, [{ t: 'take', p: 'B' }, { t: 'take', p: 'C' }], TC]);
        const TD = +(ENV.M12TD || 3), ring = HP.disc(C, TD).filter(h => HP.hdist(h, C) === TD && okHex(map, h));
        const tn = ring.reduce((a, h) => (rowOf(h) < rowOf(a) || (rowOf(h) === rowOf(a) && col(h) > col(a)) ? h : a), ring[0]), ts = ring.reduce((a, h) => (rowOf(h) > rowOf(a) || (rowOf(h) === rowOf(a) && col(h) > col(a)) ? h : a), ring[0]);
        const r6 = HP.disc(C, 6).filter(h => HP.hdist(h, C) === 6 && okHex(map, h)), nest = r6.reduce((a, h) => (col(h) > col(a) ? h : a), r6[0]);
        const TH = +(ENV.M12TH || 420); map.neutrals = [{ type: 'turret', hex: tn, hp: TH }, { type: 'turret', hex: ts, hp: TH }, { type: 'nest', hex: nest, hp: 260 }];
        const enemy = HP.autoDeploy(map, 1, HP.autoDrop(RIVAL[fac], 9300 + fac.charCodeAt(0), +(ENV.M12T || 170), { variants: 0 }), 91);
        enemy.forEach(p => { p.pilot.gun = Math.min(p.pilot.gun, 3); p.hpFrac = new Array(8).fill(+(ENV.M12HP || 0.85)); });
        const z = []; for (const zz of map.zones[0]) for (const h of zz.hexes) if (okHex(map, h)) z.push(h);
        return { player, enemy, zone: z, faction: fac, oppFaction: RIVAL[fac] };
      },
      tips: [
        { at: 2, text: 'Night. You see about half as far as usual, but a mech that fires is visible to everyone for a few seconds. The gate is relay C, in the middle.' },
        { type: 'down', test: (e, R) => R.units[e.u].kind === 'nest', text: 'The drone nest is destroyed, and its hunter drones have gone down with it. Always worth more than shooting the drones one at a time.' },
        { type: 'capture', test: e => e.poi === 'C' && e.owner === 0, text: 'You have the gate. Twenty-five seconds. Everything they have left is coming for it now.' },
        { type: 'capture', test: e => e.poi === 'C' && e.owner === 1, text: 'They have the gate. Take it back: the count only runs while it is yours.' },
      ],
      debriefWin: 'The gate is ours, and the claim with it. A bankrupt yard, one battered Harrow and a debt: that was a year ago. Whatever is inside the Core, we get to see it first. Go and get some sleep. Then come and look at this.',
      debriefLose: 'So close. Send your two heaviest mechs to relay C and give them a fall-back rule so they survive to hold it. The Foundry turrets shoot the other side too: arriving second, after the rivals have drawn their fire, is not cowardice.',
    },
  ];
  const CHAPTERS = [{ id: 'c1', title: 'Chapter 1: Salvage', text: 'You have inherited a bankrupt salvage yard on the Landing Coast, one battered Harrow, a debt, and a mechanic called Old Dace.', missions: ['m1', 'm2', 'm3', 'm4'], next: 'Chapter 2, Contracts: rules, the mech lab, salvage and choosing a faction.' },
    { id: 'c2', title: 'Chapter 2: Contracts', text: 'Two mechs and two pilots make a company, near enough. Now there is paid work: tougher enemies, your own designs, salvage to fight over, and four powers who each want you on their side.', missions: ['m5', 'm6', 'm7', 'm8'], next: 'Chapter 3, The Core: weather, the Foundry, holding ground, and the breach.' },
    { id: 'c3', title: 'Chapter 3: The Core', text: 'You have a side, a third mech and a name. Something is opening at the centre of Verge, and every company on the planet is heading for it through weather, old Foundry machines and each other.', missions: ['m9', 'm10', 'm11', 'm12'], next: 'That is the story so far. The seasons, where your whole group fights over this map, come next.' }];

  return { REGIONS, SITES, BIOME_COL, MISSIONS, CHAPTERS, RECRUITS, okHex };
});
