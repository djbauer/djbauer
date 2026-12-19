/* HARDPOINT: the season. Teams of companies fight over the battle sites of Verge, one day at a time.
 * Rules only: no page, no storage, no clock. The same code runs the practice season in the browser,
 * the headless balance runner, and (later) the season server.
 * Browser: window.HPSeason.  Node: require('./season.js')(HP, WD).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.HPSeason = factory(root.HP, root.HPWorld);
})(typeof self !== 'undefined' ? self : this, function (HP, WD) {
  'use strict';
  const FIDS = ['dir', 'holds', 'ash', 'unb'];
  const RULES = {
    attCap: 300, defCap: 300,           // tonnes in a sortie, and in a site's saved defence
    charges: 2,                         // sorties a company may fly each day
    wpBattle: 2, wpSupply: 1, wpCore: 5, // War Points a day for what a team holds
    wpFoundry: 1, wpBreach: 6,          // once, for taking a site from the Foundry, and for taking the Core
    decisive: { 1: 15, 2: 12, 3: 10, 4: 9 }, // by number of teams: hold this many of the 15 battle sites at two reports running, after the first act, to win outright
    garrison: day => Math.min(320, 215 + 15 * (day - 1)), // Foundry tonnage at an ordinary site
    catchUp: 1,                         // extra sorties a day for each company of the team in last place, from the second act
    coreGarrison: 350, strike: day => 250 + 12 * day,     // at the Core; and in a counterattack
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const hash = (...a) => HP.hashStr(a.join('|')) >>> 0;
  const siteBy = id => WD.SITES.find(s => s.id === id);
  const RING = ['landfall', 'greenhouse', 'orchard', 'relay9', 'whiteout', 'deepcut', 'marrow', 'kiln', 'cinder', 'spillway', 'reed', 'hollow', 'tithe', 'saltglass', 'wells'];
  const SUPPLY = WD.SITES.filter(s => s.kind === 'supply').map(s => s.id);
  // Two battle sites are neighbours if a road joins them directly or through supply points only.
  const NEAR = {};
  for (const id of RING) {
    const out = new Set(), seen = new Set([id]); let edge = [id];
    for (let d = 0; d < 3 && edge.length; d++) {
      const nx = [];
      for (const a of edge) for (const b of siteBy(a).links) {
        if (seen.has(b)) continue; seen.add(b); const k = siteBy(b).kind;
        if (k === 'battle') out.add(b); else if (k === 'supply') nx.push(b);
      }
      edge = nx;
    }
    NEAR[id] = [...out];
  }
  const CORE_NEAR = siteBy('core').links.filter(id => siteBy(id).kind === 'battle');
  const supplyNeeds = id => { // the battle sites that decide who holds a supply point
    const out = new Set(), seen = new Set([id]); let edge = [id];
    while (edge.length) { const nx = []; for (const a of edge) for (const b of siteBy(a).links) { if (seen.has(b)) continue; seen.add(b); const k = siteBy(b).kind; if (k === 'battle') out.add(b); else if (k === 'supply') nx.push(b); } edge = nx; }
    return [...out];
  };
  const SUPPLY_NEEDS = {}; SUPPLY.forEach(id => { SUPPLY_NEEDS[id] = supplyNeeds(id); });
  for (const id of SUPPLY) if (SUPPLY_NEEDS[id].length < 2) { // a dead-end supply point also needs the next nearest battle site, or it would be a free point a day for one team
    const p = siteBy(id), only = SUPPLY_NEEDS[id][0];
    const nx = RING.filter(b => b !== only).sort((a, b) => Math.hypot(siteBy(a).x - p.x, siteBy(a).y - p.y) - Math.hypot(siteBy(b).x - p.x, siteBy(b).y - p.y))[0];
    SUPPLY_NEEDS[id].push(nx);
  }
  // Home sites: spaced as evenly round the ring as fifteen sites allow, so each seat has the same room to expand.
  const HOMES = { 1: ['greenhouse'], 2: ['greenhouse', 'cinder'], 3: ['greenhouse', 'marrow', 'hollow'], 4: ['greenhouse', 'deepcut', 'spillway', 'saltglass'] };
  const NAMES = ['Iron Tithe', 'Black Kettle', 'Ninth Shift', 'Long Odds', 'Cold Harbour', 'Brass Hat', 'Last Train', 'Glass Jaw', 'Short Fuse', 'Low Tide', 'Dead Reckoning', 'Second Wind'];

  // ------------------------------------------------------------ setting up
  // opts: { seed, days (10 or 28), teams: [faction ids, the player's first], size: companies per team, human: true/false, name }
  // For a season on the server: players: [{ name, faction }] instead of human. Each takes the next free company of their team.
  function create(opts) {
    const seed = (opts.seed >>> 0) || 1, days = opts.days || 10, teams = opts.teams.slice(), size = opts.size || 1;
    const st = { v: 1, seed, day: 1, days, teams, size, companies: [], sites: {}, wp: {}, lead: {}, log: [], reports: [], over: false, winner: null, you: null, youDrop: null, nb: 0 };
    RING.concat(['core']).forEach(id => { st.sites[id] = { owner: 'foundry', holder: null, taken: 0, shield: 0 }; });
    const r = HP.mulberry32(seed), names = NAMES.slice().sort(() => r() - 0.5);
    const seats = (opts.players || []).map(p => Object.assign({}, p));
    teams.forEach((f, i) => {
      const home = HOMES[teams.length][i];
      st.wp[f] = 0; st.lead[f] = 0;
      for (let k = 0; k < size; k++) {
        const seat = seats.find(p => p.faction === f && !p.taken); if (seat) seat.taken = true;
        const human = !!seat || (!!opts.human && i === 0 && k === 0), id = 'c' + st.companies.length;
        st.companies.push({ id, faction: f, human, player: seat ? seat.name : undefined, auto: seat ? true : undefined, name: seat ? (seat.company || seat.name + "'s company") : human ? (opts.name || 'Your company') : names[st.companies.length % names.length], home, charges: RULES.charges, roster: hash(seed, 'roster', id), sorties: 0, wins: 0, held: 0, kills: 0, holds: 0, raids: 0, breaches: 0 });
        if (human && !seat) st.you = id;
      }
      st.sites[home] = { owner: f, holder: st.companies.find(c => c.faction === f).id, taken: 0, shield: 0, home: true };
    });
    if (seats.some(p => !p.taken)) throw new Error('No room for ' + seats.filter(p => !p.taken).map(p => p.name).join(', ') + ': raise the companies per team.');
    return st;
  }
  const actOf = (st, day) => { day = day || st.day; const a1 = Math.round(st.days * 0.25), a2 = Math.round(st.days * 0.75); return day <= a1 ? 1 : day <= a2 ? 2 : 3; };
  const ACTS = { 1: 'Landfall', 2: 'Escalation', 3: 'The Core' };
  const company = (st, id) => st.companies.find(c => c.id === id);
  const held = (st, f) => RING.filter(id => st.sites[id].owner === f);
  const supplyOwner = (st, id) => { const need = SUPPLY_NEEDS[id], o = st.sites[need[0]].owner; return o !== 'foundry' && need.every(b => st.sites[b].owner === o) ? o : null; };
  function forecast(st, siteId, day) { // each site's weather for a day, fixed for the season
    const B = HP.BIOMES[siteBy(siteId).biome], keys = Object.keys(HP.WEATHER), r = HP.mulberry32(hash(st.seed, 'wx', siteId, day));
    let tot = 0; B.wx.forEach(w => { tot += w; }); let x = r() * tot;
    for (let i = 0; i < keys.length; i++) { x -= B.wx[i]; if (x <= 0) return keys[i]; }
    return 'clear';
  }
  function standings(st) {
    return st.teams.map(f => ({ faction: f, wp: st.wp[f], sites: held(st, f).length, supply: SUPPLY.filter(id => supplyOwner(st, id) === f).length, core: st.sites.core.owner === f }))
      .sort((a, b) => b.wp - a.wp || b.sites - a.sites);
  }
  const daily = (st, f) => held(st, f).length * RULES.wpBattle + SUPPLY.filter(id => supplyOwner(st, id) === f).length * RULES.wpSupply + (st.sites.core.owner === f ? RULES.wpCore : 0);

  // ------------------------------------------------------------ forces
  function foundryDrop(tons, seed, day, days) {
    const r = HP.mulberry32(seed), pool = HP.NPCS.foundry.mechs, minT = Math.min(...pool.map(m => HP.CHASSIS[m].tons)), out = []; let t = 0;
    for (let k = 0; k < 200 && tons - t >= minT; k++) { const id = pool[Math.floor(r() * pool.length)]; if (t + HP.CHASSIS[id].tons <= tons) { t += HP.CHASSIS[id].tons; out.push(id); } }
    const gun = 2 + (day > days / 2 ? 1 : 0);
    return out.map((id, i) => HP.defaultPlan(id, { callsign: 'Unit ' + (11 + i * 7 + (seed % 5)), surname: '', gun, pil: 2, nerve: 5, tech: 2, tac: 2, traits: [] }, 'foundry'));
  }
  const strip = drop => clone(drop).map(p => { p.hex = -1; p.podDrop = false; p.delay = 0; delete p.hpFrac; return p; });
  const companyDrop = (st, c, cap) => (c.drop && c.drop.length ? strip(c.drop) : c.human && c.id === st.you && st.youDrop && st.youDrop.length ? strip(st.youDrop) : HP.autoDrop(c.faction, c.roster, cap));
  function defenceOf(st, siteId, day) { // who answers an attack on this site, before deployment
    const s = st.sites[siteId];
    if (s.owner === 'foundry') return { faction: 'foundry', company: null, tons: siteId === 'core' ? RULES.coreGarrison : RULES.garrison(day) + (CORE_NEAR.includes(siteId) ? 25 : 0) };
    return { faction: s.owner, company: s.holder, tons: RULES.defCap };
  }
  function siteMap(st, siteId, day, foundryDefends) {
    // Every site has its Foundry leftovers, Scrappers and sometimes a garrison (the factions are balanced with them present).
    // Where the Foundry itself holds the site, its turrets and nests fight for the defenders and nobody else turns up.
    const site = siteBy(siteId), map = HP.makeMap(site.seed, { asym: true, biome: site.biome, weather: forecast(st, siteId, day), neutrals: true });
    if (foundryDefends === true) { map.neutrals = map.neutrals.filter(n => n.type === 'turret' || n.type === 'nest'); map.garrison = false; }
    else if (foundryDefends === 'attack') { map.neutrals = []; map.garrison = false; }
    return map;
  }

  // ------------------------------------------------------------ sorties
  // Where a company may attack today.
  function targets(st, cid) {
    const c = company(st, cid), mine = held(st, c.faction), out = [];
    const reach = new Set(); mine.forEach(id => NEAR[id].forEach(b => reach.add(b)));
    for (const id of RING) {
      const s = st.sites[id]; if (s.owner === c.faction || !reach.has(id)) continue;
      out.push({ site: id, def: defenceOf(st, id, st.day), weather: forecast(st, id, st.day), locked: s.home ? 'home' : s.shield === st.day ? 'shield' : '' });
    }
    if (actOf(st) === 3 && st.sites.core.owner !== c.faction && CORE_NEAR.some(id => st.sites[id].owner === c.faction))
      out.push({ site: 'core', def: defenceOf(st, 'core', st.day), weather: forecast(st, 'core', st.day), locked: st.sites.core.shield === st.day ? 'shield' : '' });
    return out;
  }
  // Everything the sim needs for one attack. attDrop: the human's plans (already placed, or not); omitted for a computer company.
  function battle(st, att, siteId, attDrop) {
    const day = st.day, d = defenceOf(st, siteId, day), foundryDef = d.faction === 'foundry', foundryAtt = att === 'foundry';
    const map = siteMap(st, siteId, day, foundryAtt ? 'attack' : foundryDef), seed = hash(st.seed, 'fight', siteId, day, st.nb);
    const ac = foundryAtt ? null : company(st, att);
    let a = attDrop ? clone(attDrop) : foundryAtt ? foundryDrop(RULES.strike(day), seed ^ 21, day, st.days) : companyDrop(st, ac, RULES.attCap);
    if (a.every(p => p.hex < 0)) a = HP.autoDeploy(map, 0, a, seed ^ 5);
    let b = foundryDef ? foundryDrop(d.tons, hash(st.seed, 'garrison', siteId, st.sites[siteId].taken), day, st.days) : companyDrop(st, company(st, d.company), RULES.defCap);
    b = HP.autoDeploy(map, 1, b, hash(st.seed, 'def', siteId, st.sites[siteId].taken) ^ 9);
    b.forEach(p => { if (p.obj && p.obj[1] && p.obj[1].t === 'hunt') p.obj[1] = { t: 'defend', p: 'C' }; }); // a defence holds its ground
    const input = { seed, map, foundryAlly: foundryDef ? 1 : foundryAtt ? 0 : undefined, sides: [{ faction: foundryAtt ? 'foundry' : ac.faction, drop: a }, { faction: d.faction, drop: b }] };
    return { input, meta: { site: siteId, day, att, attF: foundryAtt ? 'foundry' : ac.faction, def: d.company, defF: d.faction, defTons: HP.dropTons(b), attTons: HP.dropTons(a), weather: map.weather, seed } };
  }
  // Record a fought battle: the site changes hands if the attacker won.
  function apply(st, meta, result, keepInput, units) {
    const won = result.winner === 0, s = st.sites[meta.site], e = Object.assign({}, meta, { won, draw: result.winner < 0, score: result.score.slice(), reason: result.reason, time: result.time, n: meta.n != null ? meta.n : st.nb++ });
    delete e.pre;
    if (meta.att !== 'foundry') { const c = company(st, meta.att); c.sorties++; if (!meta.pre) c.charges = Math.max(0, c.charges - 1); if (won) { c.wins++; if (meta.defF === 'foundry') c.breaches++; else c.raids++; } }
    const dc = meta.def && company(st, meta.def); if (dc && !won) dc.holds++;
    if (units) { // mechs destroyed on each side, credited to the other company
      const down = sd => (typeof units[0] === 'number' ? units[sd] | 0 : units.filter(u => u.kind === 'mech' && u.side === sd && !u.alive).length);
      if (meta.att !== 'foundry') company(st, meta.att).kills += down(1);
      if (dc) dc.kills += down(0);
      e.lost = [down(0), down(1)];
    }
    if (won) {
      if (meta.att === 'foundry') { st.sites[meta.site] = { owner: 'foundry', holder: null, taken: meta.day, shield: meta.day }; }
      else {
        const c = company(st, meta.att);
        if (meta.defF === 'foundry') { const b = meta.site === 'core' ? RULES.wpBreach : RULES.wpFoundry; st.wp[c.faction] += b; e.bonus = b; }
        st.sites[meta.site] = { owner: c.faction, holder: c.id, taken: meta.day, shield: meta.day }; c.held++;
      }
    }
    if (keepInput) e.replay = { sides: keepInput.sides.map(x => ({ faction: x.faction, drop: x.drop })), foundryAlly: keepInput.foundryAlly };
    st.log.push(e);
    return e;
  }
  // Rebuild the sim input for a logged battle, to watch it again.
  function replayInput(st, e) {
    const map = siteMap(st, e.site, e.day, e.att === 'foundry' ? 'attack' : e.defF === 'foundry');
    return { seed: e.seed, map, foundryAlly: e.replay.foundryAlly, sides: clone(e.replay.sides) };
  }

  // ------------------------------------------------------------ the computer companies
  function choose(st, c) {
    const lead = standings(st)[0].faction, r = HP.mulberry32(hash(st.seed, 'ai', c.id, st.day, c.charges, st.nb));
    let best = null, bs = 0.35; // not worth a sortie below this
    for (const t of targets(st, c.id)) {
      if (t.locked) continue;
      const defT = t.def.faction === 'foundry' ? t.def.tons * 1.2 : t.def.tons * 1.05;
      const p = Math.max(0.08, Math.min(0.92, 0.5 + (RULES.attCap - defT) / 260));
      let v = t.site === 'core' ? 5 : 2;
      if (t.def.faction === 'foundry') v += 0.5;
      for (const sp of SUPPLY) if (SUPPLY_NEEDS[sp].includes(t.site) && SUPPLY_NEEDS[sp].every(b => b === t.site || st.sites[b].owner === c.faction)) v += 1;
      if (t.def.faction === lead && lead !== c.faction) v *= 1.3;
      const sc = p * v + r() * 0.5;
      if (sc > bs) { bs = sc; best = t.site; }
    }
    return best;
  }
  // One computer sortie. Returns the log entry, or null when every computer company is done for the day.
  // auto: also fly the unused sorties of human companies that have left their autopilot on (the server's day end).
  function aiStep(st, keep, auto) {
    const cs = st.companies.filter(c => (!c.human || (auto && c.auto !== false && c.player)) && c.charges > 0);
    if (!cs.length) return null;
    cs.sort((a, b) => b.charges - a.charges || (hash(st.seed, st.day, a.id) - hash(st.seed, st.day, b.id)));
    const c = cs[0], site = choose(st, c);
    if (!site) { c.charges = 0; return aiStep(st, keep, auto); }
    const B = battle(st, c.id, site), R = HP.simulate(B.input);
    const wants = keep && keep(B.meta);
    return apply(st, B.meta, R.result, wants ? B.input : null, R.units);
  }
  // The Foundry hits back at whoever leads (from the second act).
  function foundryStep(st, keep) {
    if (actOf(st) < 2 || st.struck === st.day) return null;
    st.struck = st.day;
    const lead = standings(st)[0].faction, r = HP.mulberry32(hash(st.seed, 'strike', st.day));
    const c = RING.filter(id => st.sites[id].owner === lead && !st.sites[id].home && st.sites[id].shield !== st.day);
    if (!c.length) return null;
    c.sort((a, b) => (CORE_NEAR.includes(b) ? 1 : 0) - (CORE_NEAR.includes(a) ? 1 : 0) || r() - 0.5);
    const B = battle(st, 'foundry', c[0]), R = HP.simulate(B.input);
    return apply(st, B.meta, R.result, keep && keep(B.meta) ? B.input : null, R.units);
  }
  // The War Report: score the day and start the next.
  function report(st) {
    const rep = { day: st.day, act: actOf(st), gained: {}, sites: {}, fights: st.log.filter(e => e.day === st.day).length };
    for (const f of st.teams) { const g = daily(st, f); st.wp[f] += g; rep.gained[f] = g; rep.sites[f] = held(st, f).length; }
    const need = RULES.decisive[st.teams.length];
    for (const f of st.teams) st.lead[f] = rep.sites[f] >= need && rep.act >= 2 ? st.lead[f] + 1 : 0;
    rep.standings = standings(st);
    const dec = st.teams.find(f => st.lead[f] >= 2);
    if (dec) { st.over = true; st.winner = dec; rep.decisive = true; }
    else if (st.day >= st.days) { st.over = true; st.winner = rep.standings[0].faction; }
    st.reports.push(rep);
    if (!st.over) { st.day++; const last = rep.standings[rep.standings.length - 1].faction, cu = actOf(st) >= 2 && st.teams.length > 1; st.companies.forEach(c => { c.charges = RULES.charges + (cu && c.faction === last ? RULES.catchUp : 0); }); st.trailing = cu ? last : null; }
    // keep saved replays only for the last two days
    for (const e of st.log) if (e.replay && e.day < st.day - 1) delete e.replay;
    return rep;
  }
  // Personal honours at the end of a season.
  function honours(st) {
    const top = (k, title, text) => { const c = st.companies.slice().sort((a, b) => b[k] - a[k])[0]; return c && c[k] > 0 ? { title, text: text(c[k]), company: c.id } : null; };
    return [top('kills', 'Ace of the season', n => `${n} mechs destroyed`), top('holds', 'Iron Wall', n => `${n} attacks beaten off`), top('raids', 'Headhunter', n => `${n} sites taken from rival teams`), top('breaches', 'Foundry Breaker', n => `${n} sites taken from the Foundry`)].filter(Boolean);
  }
  // ------------------------------------------------------------ a season on the server
  // The server keeps the whole state; each player gets view(), flies sorties in their own browser and reports the result.
  const VERSION = 1; // raise whenever a change to the rules or the sim could change a battle's outcome: older pages are then told to reload
  const BUSY_MS = 15 * 60e3; // a site is reserved this long for the company attacking it
  function view(st, cid) { // what one player may see: nobody else's mechs
    const v = clone(st), me = company(v, cid);
    v.you = cid; v.youDrop = me && me.drop ? me.drop : [];
    v.companies.forEach(c => { delete c.drop; delete c.roster; });
    v.log.forEach(e => { delete e.replay; if (me && (e.attF === me.faction || e.defF === me.faction) && (e.day >= v.day - 1 || v.over)) e.replay = true; }); // true = may be fetched and watched
    return v;
  }
  // Reserve a sortie: checks it is allowed, spends the charge and returns everything needed to rebuild the fight later.
  function open(st, cid, siteId, nowMs) {
    const c = company(st, cid);
    if (st.over) throw new Error('The season is over.');
    if (!c || c.charges <= 0) throw new Error('No sorties left today.');
    const t = targets(st, cid).find(x => x.site === siteId);
    if (!t) throw new Error('That site is out of reach.');
    if (t.locked) throw new Error(t.locked === 'home' ? 'A home site cannot be taken.' : 'That site changed hands today and cannot be attacked again until tomorrow.');
    const s = st.sites[siteId];
    if (s.busy && s.busy.until > nowMs) throw new Error('Another company is attacking that site right now. Try again in a few minutes.');
    const n = st.nb++, d = defenceOf(st, siteId, st.day), dc = d.company && company(st, d.company);
    c.charges--; s.busy = { n, until: nowMs + BUSY_MS };
    return { n, site: siteId, day: st.day, taken: s.taken, att: cid, attF: c.faction, def: d.company, defF: d.faction, defDrop: dc && dc.drop && dc.drop.length ? strip(dc.drop) : null, defRoster: dc ? dc.roster : null, weather: forecast(st, siteId, st.day), seed: hash(st.seed, 'fight', siteId, st.day, n) };
  }
  // The same fight, rebuilt from what open() returned: used by the attacker's page, the resolver's check and anyone watching later.
  function rebuild(st, ctx, attDrop) {
    const tmp = { seed: st.seed, days: st.days, day: ctx.day, nb: ctx.n, you: null, youDrop: null, companies: clone(st.companies), sites: clone(st.sites) };
    tmp.sites[ctx.site] = Object.assign({}, tmp.sites[ctx.site], { owner: ctx.defF, holder: ctx.def, taken: ctx.taken });
    if (ctx.def) { const dc = company(tmp, ctx.def); dc.drop = ctx.defDrop || null; dc.roster = ctx.defRoster; }
    const B = battle(tmp, ctx.att, ctx.site, attDrop);
    B.meta.n = ctx.n; B.meta.pre = true;
    return B;
  }
  // Record the result of an opened sortie. lost: mechs destroyed, [attacker's, defender's].
  function close(st, ctx, result, lost, tons) {
    const meta = { site: ctx.site, day: ctx.day, att: ctx.att, attF: ctx.attF, def: ctx.def, defF: ctx.defF, attTons: tons ? tons[0] | 0 : 0, defTons: tons ? tons[1] | 0 : 0, weather: ctx.weather, seed: ctx.seed, n: ctx.n, pre: true };
    const s = st.sites[ctx.site]; if (s.busy && s.busy.n === ctx.n) delete s.busy;
    if (ctx.day !== st.day) meta.late = true;
    return apply(st, meta, result, null, lost || null);
  }
  // Play a whole day (or season) with computer companies only: for the runner.
  function runDay(st) { while (aiStep(st)) { /* each call is one battle */ } foundryStep(st); return report(st); }

  return { RULES, RING, SUPPLY, NEAR, CORE_NEAR, SUPPLY_NEEDS, ACTS, FIDS, create, actOf, company, held, supplyOwner, forecast, standings, daily, targets, battle, apply, replayInput, aiStep, foundryStep, report, runDay, honours, defenceOf, siteMap, strip, VERSION, BUSY_MS, view, open, rebuild, close };
});
