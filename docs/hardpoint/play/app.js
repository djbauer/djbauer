/* HARDPOINT hex battle prototype: briefing and company screen, mech lab, pilots, deployment on the map, painted-board replay. */
{
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = window.HPAudio, S = A.sfx;
  const F = HP.FACTIONS, D = HP.DESIGNS, CH = HP.CHASSIS, WPN = HP.WEAPONS, T = HP.T, TERR = HP.TERR;
  const FIDS = Object.keys(F);
  Object.assign(F, HP.NPCS); // computer-only forces, for names and colours
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const rnd = () => Math.floor(Math.random() * 1e9);
  const DEG = Math.PI / 180;
  const clone = o => JSON.parse(JSON.stringify(o));

  // ============================================================ state
  const STARTERS = { dir: ['sentinel', 'longreach', 'brigand', 'monolith', 'wren'], holds: ['rockbreaker', 'harrow', 'bulwark', 'harrow', 'wren', 'jackal'], ash: ['crucible', 'bulwark', 'penance', 'jackal'], unb: ['wraith', 'wraith', 'harrow', 'brigand', 'jackal', 'wren', 'wren'] };
  const store = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const getJ = (k, d) => { try { const v = JSON.parse(store.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const setJ = (k, v) => { try { store && store.setItem(k, JSON.stringify(v)); } catch (e) { } };
  function save() { if (mode === 'hq' || mode === 'home' || mode === 'world' || mode === 'season' || gBattle || MS || SB || sEdit || skirm) return; setJ('hp_hex2', { faction, drop, opp: oppFaction, tonCap, mirrored, neutralsOn }); }
  let designs = getJ('hp_designs', []).filter(b => b && CH[b.chassis]);   // the player's own builds
  let commander = getJ('hp_commander', null);
  let hallSeed = getJ('hp_hall', 1);
  const hall = f => HP.makeHall(f, hallSeed, 16);
  const roster = f => (commander ? [Object.assign({ commander: true }, commander)] : []).concat(hall(f));
  function freePilot(f, list) { const used = new Set(list.map(p => p.pilot.callsign)); return hall(f).find(p => !used.has(p.callsign)) || { callsign: 'Reserve ' + (list.length + 1), surname: '', gun: 3, pil: 3, nerve: 3, tech: 3, tac: 3, traits: [] }; }
  function starter(f) { const out = []; for (const id of STARTERS[f]) if (HP.dropTons(out) + CH[id].tons <= tonCap) out.push(HP.defaultPlan(id, freePilot(f, out), f)); return out; }
  const st = getJ('hp_hex2', null);
  let tonCap = st && st.tonCap ? st.tonCap : 300;
  let mirrored = st ? st.mirrored !== false : true;
  let neutralsOn = st ? st.neutralsOn !== false : true, biomeSel = '', weatherSel = '', bribe = 0, ship = 'small';
  let faction = st && F[st.faction] ? st.faction : 'dir';
  const validDrop = d => Array.isArray(d) && d.every(p => p && CH[p.design] && F[faction].mechs.includes(p.design) && p.pilot && Array.isArray(p.obj) && (!p.build || !HP.buildProblems(p.build, faction).length)) && HP.dropTons(d) <= tonCap;
  let drop = st && validDrop(st.drop) && st.drop.length ? st.drop : starter(faction);
  let oppFaction = st && F[st.opp] ? st.opp : 'ash';
  let oppSeed = rnd();
  let oppDrop = HP.autoDrop(oppFaction, oppSeed, tonCap);
  let map = null, mapKey = '';
  $('#seed').value = rnd() % 100000; $('#tonCap').value = String(tonCap); $('#mirrored').checked = mirrored; $('#neutralsOn').checked = neutralsOn;
  $('#weatherSel').innerHTML = '<option value="">As forecast</option>' + Object.entries(HP.WEATHER).map(([k, w]) => `<option value="${k}">${w.name}</option>`).join('');
  const oppColour = () => (oppFaction === faction ? F[oppFaction].alt : F[oppFaction].color);
  function setColours() { document.documentElement.style.setProperty('--fc', F[faction].color); document.documentElement.style.setProperty('--oc', oppColour()); }
  const spec = p => HP.specOf(p);

  function emblem(f, c) {
    const p = {
      dir: '<path d="M20 3 L36 12 L36 28 L20 37 L4 28 L4 12 Z" fill="none" stroke-width="3"/><circle cx="20" cy="20" r="6" stroke-width="3" fill="none"/><path d="M20 3v8M20 29v8" stroke-width="3"/>',
      holds: '<path d="M6 34 L20 6 L34 34 Z" fill="none" stroke-width="3"/><path d="M13 26h14M20 14v20" stroke-width="3"/>',
      ash: '<path d="M20 4 C30 14 32 22 26 30 C24 24 22 22 20 20 C18 26 14 28 12 34 C6 26 10 14 20 4Z" fill="none" stroke-width="3"/>',
      unb: '<circle cx="20" cy="20" r="14" fill="none" stroke-width="3"/><circle cx="20" cy="20" r="3" /><path d="M20 6v8M20 26v8M6 20h8M26 20h8" stroke-width="2.5"/>',
    }[f];
    return `<svg viewBox="0 0 40 40" stroke="${c}" fill="${c}" aria-hidden="true">${p}</svg>`;
  }

  // ============================================================ briefing: the map comes first
  function ensureMap() {
    if (SB) return SB.input.seed; // a season battle brings its own map
    const seed = (parseInt($('#seed').value, 10) || 1) >>> 0; $('#seed').value = seed;
    const key = seed + (mirrored ? 'm' : 'a') + (neutralsOn ? 'n' : '') + weatherSel + '/' + biomeSel;
    if (key !== mapKey) { map = HP.makeMap(seed, { asym: !mirrored, neutrals: neutralsOn, weather: weatherSel || undefined, biome: biomeSel || undefined }); mapKey = key; paintBoard(); if (!MS && !gBattle && oppWx !== map.weather) { oppWx = map.weather; oppDrop = HP.autoDrop(oppFaction, oppSeed, tonCap, { weather: oppWx }); } drop.forEach(p => { p.hex = -1; }); if (!map.garrison) bribe = 0; }
    return seed;
  }
  function renderBrief() {
    ensureMap();
    const c = $('#briefMap'), g = c.getContext('2d'), k = c.width / HP.MAPW;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.drawImage(board, 0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, 0, 0);
    const zone = (z, col) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const h of z.hexes) { x0 = Math.min(x0, HP.HXX[h]); x1 = Math.max(x1, HP.HXX[h]); y0 = Math.min(y0, HP.HXY[h]); y1 = Math.max(y1, HP.HXY[h]); } g.fillStyle = hexA(col, 0.25); g.strokeStyle = col; g.lineWidth = 0.35; g.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2); g.strokeRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2); };
    map.zones[0].forEach(z => zone(z, F[faction].color)); map.zones[1].forEach(z => zone(z, oppColour()));
    g.font = '700 2.6px "Saira Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    drawResources(g, 0.3, -1); drawStaticNeutrals(g, 0.3);
    for (const p of map.pois) { const x = HP.HXX[p.hex], y = HP.HXY[p.hex]; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fillStyle = '#f4efe0'; g.fill(); g.lineWidth = 0.4; g.strokeStyle = '#1d1d16'; g.stroke(); g.fillStyle = '#1d1d16'; g.fillText(p.id, x, y + 0.2); }
    const cnt = {}; for (const t of map.terr) cnt[t] = (cnt[t] || 0) + 1;
    const pct = t => Math.round(100 * (cnt[t] || 0) / HP.NH);
    const hi = Array.from(map.elev).filter(e => e >= 3).length;
    $('#briefText').innerHTML = `<p><b>${HP.BIOMES[map.biome].name}, ${mirrored ? 'mirrored' : 'natural ground'}.</b> Woods cover ${pct(T.LWOOD) + pct(T.HWOOD)}% of the map, water ${pct(T.SHALLOW) + pct(T.DEEP)}%, rocks and rough ground ${pct(T.ROCKS) + pct(T.ROUGH)}%, ${pct(T.MARSH) ? 'marsh ' + pct(T.MARSH) + '%, ' : ''}${map.blds && map.blds.length > 12 ? 'buildings ' + pct(T.BLDG) + '%, ' : ''}high ground ${Math.round(100 * hi / HP.NH)}%.</p>
      <p><b>Weather:</b> ${HP.WEATHER[map.weather].name.toLowerCase()}. ${HP.WEATHER[map.weather].text}</p>
      <p><b>Wind:</b> ${HP.WIND_NAME[map.wind.str].toLowerCase()}${map.wind.str ? ', blowing ' + HP.DIR_NAME[map.wind.dir] : ''}. ${map.wind.str >= 2 ? 'Smoke and fire will travel; drops may scatter.' : 'Smoke will hang where it lands.'}</p>
      <p><b>Points:</b> ${map.pois.map(p => `${p.id} ${p.kind}`).join(', ')}. Refineries score double, depots repair, the relay reveals.</p>
      <p>You drop in the west (your colour), the opposition in the east. First to ${HP.SCORE_WIN} points, or the lead after five minutes.</p>
      ${map.neutrals.length ? `<p><b>Also on the field:</b> ${neutralSummary()}.</p>` : ''}
      <p><b>Resources:</b> ${map.resources.length} marked on the map (worth ${map.resources.reduce((a, x) => a + x.value, 0)} credits), plus any wrecks. Tag them with a Secure resources objective; your salvage ship lifts what you still hold at the end.</p>`;
    renderReq();
  }
  function neutralSummary() {
    const c = {}; map.neutrals.forEach(n => { c[n.type] = (c[n.type] || 0) + (n.n || 1); });
    const out = [];
    if (c.turret) out.push(`${c.turret} Foundry auto-turrets by the refineries`);
    if (c.nest) out.push(`${c.nest} drone nests on the flanks (hostile to everyone)`);
    if (c.gmech) out.push('a militia garrison at the relay tower (neutral unless you cross its perimeter)');
    if (c.scrap) out.push('Scrappers expected about a minute in, after salvage');
    return out.join('; ');
  }
  function renderReq() { // what to spend the battle's requisition on
    const cost = (HP.BRIBES[bribe] || { cost: 0 }).cost + HP.SHIPS[ship].cost;
    $('#reqBox').innerHTML = `<h3>Requisition <span class="hint">${HP.REQ_BUDGET - cost} of ${HP.REQ_BUDGET} credits left</span></h3>
      ${map.garrison ? `<label>Garrison<select id="bribeSel">${Object.entries(HP.BRIBES).map(([k, b]) => `<option value="${k}"${+k === bribe ? ' selected' : ''}${b.cost + HP.SHIPS[ship].cost > HP.REQ_BUDGET ? ' disabled' : ''}>${b.name}${b.cost ? ' (' + b.cost + ')' : ''}</option>`).join('')}</select></label>
      <p class="hint">The opposition may bid too. The higher bid wins, and nobody finds out until the drop.</p>` : ''}
      <label>Salvage ship<select id="shipSel">${Object.entries(HP.SHIPS).map(([k, x]) => `<option value="${k}"${k === ship ? ' selected' : ''}${x.cost + (HP.BRIBES[bribe] || { cost: 0 }).cost > HP.REQ_BUDGET ? ' disabled' : ''}>${x.name}: lifts ${x.cap} t${x.cost ? ' (' + x.cost + ')' : ''}</option>`).join('')}</select></label>`;
  }
  $('#reqBox').addEventListener('change', e => { if (e.target.id === 'bribeSel') bribe = +e.target.value; if (e.target.id === 'shipSel') ship = e.target.value; if ((HP.BRIBES[bribe] || { cost: 0 }).cost + HP.SHIPS[ship].cost > HP.REQ_BUDGET) { if (e.target.id === 'shipSel') bribe = 0; else ship = 'small'; } S.click(); renderReq(); });
  $('#weatherSel').addEventListener('change', e => { weatherSel = e.target.value; renderBrief(); });
  $('#biomeSel').innerHTML = Object.entries(HP.BIOMES).map(([k, b]) => `<option value="${k === 'temperate' ? '' : k}">${b.name}</option>`).join('');
  $('#biomeSel').addEventListener('change', e => { biomeSel = e.target.value; renderBrief(); });
  $('#hideOpp').addEventListener('change', e => { hideOpp = e.target.checked; setJ('hp_hideopp', hideOpp); renderOpp(); });
  $('#neutralsOn').addEventListener('change', e => { neutralsOn = e.target.checked; renderBrief(); save(); });
  $('#seed').addEventListener('change', () => { renderBrief(); save(); });
  $('#newMap').addEventListener('click', () => { unlockAudio(); S.click(); $('#seed').value = rnd() % 100000; renderBrief(); });
  $('#mirrored').addEventListener('change', e => { mirrored = e.target.checked; renderBrief(); save(); });
  $('#studyMap').addEventListener('click', () => { unlockAudio(); S.select(); enterField(); });

  // ============================================================ company screen
  const opt = (obj, cur, none) => (none ? `<option value="">${none}</option>` : '') + Object.entries(obj).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(typeof v === 'string' ? v : v.name)}</option>`).join('');
  function weaponList(sp) { const c = {}; sp.weapons.forEach(([w]) => { c[w] = (c[w] || 0) + 1; }); return Object.entries(c).map(([w, n]) => (n > 1 ? n + '× ' : '') + WPN[w].name).join(', '); }
  const equipList = sp => sp.equip.map(e => HP.EQUIP[e].name).join(', ');
  function traitChips(p) { return (p.traits || []).map(t => { const s = HP.STRENGTHS[t], f = HP.FLAWS[t], x = s || f; return x ? `<span class="chip ${s ? 'good' : 'bad'}" title="${esc(x.text)}">${esc(x.name)}</span>` : ''; }).join(''); }
  // A pilot's school and the abilities they can use.
  const abilLine = p => { const sch = HP.schoolOf(p), kn = HP.knownAbilities(p); return `<div class="abls"><b title="${esc(HP.BRANCHES[sch].text)}">${esc(HP.BRANCHES[sch].name)}</b> ${kn.map(a => `<span title="${esc(HP.ABILITIES[a].text)}">${esc(HP.ABILITIES[a].name)}</span>`).join(' · ')}</div>`; };
  const statLine = p => Object.entries(HP.STATS).map(([k, n]) => `<span title="${esc(n + ': ' + HP.STAT_TEXT[k])}">${n.slice(0, 3)} <b>${p[k]}</b></span>`).join(' ');
  function renderFactions() {
    $('#factions').innerHTML = FIDS.map(id => { const f = F[id]; return `<button class="fcard" style="--c:${f.color}" data-f="${id}" aria-pressed="${id === faction}">${emblem(id, f.color)}<b>${esc(f.name)}</b><span class="m">${esc(f.motto)}</span><span class="t"><em>${esc(f.trait)}.</em> ${esc(f.traitText)}</span><span class="t"><em>${esc(f.support)}.</em> ${esc(f.supportText)}</span></button>`; }).join('');
    $('#oppFactions').innerHTML = FIDS.map(id => `<button style="--c:${id === faction ? F[id].alt : F[id].color}" data-o="${id}" aria-pressed="${id === oppFaction}">${esc(F[id].short)}</button>`).join('');
  }
  const openPlans = new Set();
  function renderDrop() {
    const tons = HP.dropTons(drop), ros = roster(faction);
    $('#tonText').textContent = `${tons} / ${tonCap} t · ${drop.length} mech${drop.length === 1 ? '' : 's'}`;
    $('#tonBar').innerHTML = drop.map(p => `<i style="width:${CH[p.design].tons / tonCap * 100}%" title="${esc(spec(p).name)}"></i>`).join('');
    const taken = new Set(drop.map(p => p.pilot.callsign));
    $('#drop').innerHTML = drop.length ? drop.map((p, i) => {
      const d = spec(p);
      if (!MS) p.ability = HP.fitAbility(p.pilot, p.ability, !!d.jump, p.role); // a pilot can only use what they have learned
      const known = MS ? null : HP.knownAbilities(p.pilot);
      const abil = Object.fromEntries(Object.entries(HP.ABILITIES).filter(([k, a]) => k === p.ability || ((!a.jump || d.jump) && (!known || known.includes(k)))));
      const rules = [0, 1, 2].map(r => { const rl = p.rules[r] || {}; return `<div class="rl"><span>${r + 1}.</span><select data-i="${i}" data-r="${r}" data-p="if" aria-label="Rule ${r + 1} condition">${opt(HP.CONDS, rl.if || '', 'If… (no rule)')}</select><select data-i="${i}" data-r="${r}" data-p="then" aria-label="Rule ${r + 1} action">${opt(HP.ACTIONS, rl.then || '', 'then…')}</select></div>`; }).join('');
      const pilots = ros.map(q => `<option value="${esc(q.callsign)}"${q.callsign === p.pilot.callsign ? ' selected' : ''}${taken.has(q.callsign) && q.callsign !== p.pilot.callsign ? ' disabled' : ''}>${esc(q.callsign)}${q.commander ? ' (you)' : ''} · G${q.gun} P${q.pil} N${q.nerve}</option>`).join('');
      return `<article class="mcard"><div class="mhead"><canvas data-bpi="${i}" width="184" height="184"></canvas>
        <div><b>${esc(d.name)}${d.custom ? '<span class="sig">custom</span>' : d.sig ? '<span class="sig">signature</span>' : ''}</b><div class="spec">${d.cls}, ${d.tons} t · ${esc(weaponList(d))}${d.equip.length ? ' · ' + esc(equipList(d)) : ''}</div></div>
        <button class="x" data-rm="${i}" aria-label="Remove ${esc(d.name)}">Remove</button></div>
        <label class="pl">Pilot<select data-i="${i}" data-k="pilot">${pilots}</select></label>
        <div class="pstats">${statLine(p.pilot)}</div><div class="chips">${traitChips(p.pilot)}</div>${MS ? '' : abilLine(p.pilot)}
        <details data-pl="${i}"${openPlans.has(i) ? ' open' : ''}><summary>Battle plan: ${esc(HP.ROLES[p.role].name)}, ${esc(HP.ABILITIES[p.ability].name)}</summary>
        <div class="plan"><label>Role<select data-i="${i}" data-k="role">${opt(HP.ROLES, p.role)}</select></label><label>Target<select data-i="${i}" data-k="target">${opt(HP.TARGETS, p.target)}</select></label>
          <label>Heat<select data-i="${i}" data-k="heat">${opt(HP.HEATS, p.heat)}</select></label><label>Ability<select data-i="${i}" data-k="ability">${opt(abil, p.ability)}</select></label></div>
        <div class="abil">${esc(HP.ROLES[p.role].text)} ${esc(HP.ABILITIES[p.ability].text)}</div><div class="rules">${rules}</div></details></article>`;
    }).join('') : '<div class="empty">No mechs yet. Add some from the hangar below.</div>';
    // hangar: stock designs for this faction's chassis, then the player's own
    const mine = designs.filter(b => F[faction].mechs.includes(b.chassis) && !HP.buildProblems(b, faction).length);
    const card = (sp, addAttr, extra) => { const can = tons + sp.tons <= tonCap; return `<div class="hcard"><canvas data-bps="${esc(addAttr)}" width="184" height="184"></canvas><div><b>${esc(sp.name)}${sp.custom ? '<span class="sig">custom</span>' : sp.sig ? '<span class="sig">signature</span>' : ''}</b><div class="spec">${sp.custom ? esc(sp.chassisName) + ' · ' : ''}${sp.cls}, ${sp.tons} t, height ${sp.h}, armour ${sp.armor}</div><div class="blurb">${esc(sp.blurb)}</div></div>
      <div class="w">${esc(weaponList(sp))}${sp.equip.length ? ' · ' + esc(equipList(sp)) : ''}</div><div class="hbtn"><button data-add="${esc(addAttr)}" ${can ? '' : 'disabled'}>${can ? 'Add to drop' : 'Too heavy'}</button>${extra}</div></div>`; };
    $('#hangar').innerHTML = F[faction].mechs.map(id => card(D[id], 's:' + id, `<button class="ghost" data-lab="s:${id}">Customise</button>`)).join('') +
      mine.map(b => card(HP.resolve(b), 'c:' + b.id, `<button class="ghost" data-lab="c:${b.id}">Edit</button><button class="ghost" data-del="${b.id}">Delete</button>`)).join('');
    document.querySelectorAll('canvas[data-bpi]').forEach(c => thumb(c, spec(drop[+c.dataset.bpi])));
    document.querySelectorAll('canvas[data-bps]').forEach(c => { const [k, v] = c.dataset.bps.split(':'); thumb(c, k === 's' ? D[v] : HP.resolve(designs.find(b => b.id === v))); });
    $('#toField').disabled = drop.length === 0;
  }
  let hideOpp = getJ('hp_hideopp', true) !== false; // each side builds blind: the opposition's mechs stay hidden until the battle starts
  function renderOpp() {
    $('#hideOpp').checked = hideOpp;
    $('#oppDrop').innerHTML = `<div class="r"><b style="color:var(--oc)">${esc(F[oppFaction].name)}</b><span>${HP.dropTons(oppDrop)} t</span></div>` +
      (hideOpp && !MS ? `<div class="r"><span>Mechs hidden until the battle starts</span><span></span></div>` : Object.entries(oppDrop.reduce((m, p) => { const k = p.design + '|' + (p.build && p.build.name ? p.build.name : D[p.design].name) + (p.podDrop ? ' (drop pod)' : ''); m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, n]) => { const [id, nm] = k.split('|'); return `<div class="r"><span>${n > 1 ? n + '× ' : ''}${esc(nm)}</span><span>${D[id].cls}, ${D[id].tons} t</span></div>`; }).join('')) +
      `<div class="r"><span>${esc(F[oppFaction].support)}</span><span>support</span></div>`;
  }
  function renderAll() { setColours(); renderFactions(); renderBrief(); renderDrop(); renderOpp(); save(); if (mode === 'company') setSteps('skirmish', 1); }
  let oppWx = '';
  const newOpp = () => { oppSeed = rnd(); oppWx = map ? map.weather : ''; oppDrop = HP.autoDrop(oppFaction, oppSeed, tonCap, { weather: oppWx || undefined }); };
  const buildFor = key => { const [k, v] = key.split(':'); return k === 's' ? null : clone(designs.find(b => b.id === v)); };

  $('#factions').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b || b.dataset.f === faction) return; unlockAudio(); S.select(); faction = b.dataset.f; drop = starter(faction); A.music.setTheme(faction); renderAll(); });
  $('#oppFactions').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; unlockAudio(); S.click(); oppFaction = b.dataset.o; newOpp(); renderAll(); });
  $('#oppReroll').addEventListener('click', () => { unlockAudio(); S.click(); newOpp(); renderOpp(); });
  $('#tonCap').addEventListener('change', e => { tonCap = +e.target.value; while (HP.dropTons(drop) > tonCap) drop.pop(); newOpp(); renderAll(); });
  $('#hangar').addEventListener('click', e => {
    unlockAudio();
    const lb = e.target.closest('[data-lab]'); if (lb) { S.click(); const [k, v] = lb.dataset.lab.split(':'); openLab(k === 's' ? Object.assign(HP.stockBuild(v), { name: CH[v].name + ' II', custom: true }) : clone(designs.find(b => b.id === v)), k === 'c' ? v : null); return; }
    const del = e.target.closest('[data-del]'); if (del) { S.click(); designs = designs.filter(b => b.id !== del.dataset.del); setJ('hp_designs', designs); renderDrop(); return; }
    const b = e.target.closest('[data-add]'); if (!b) return;
    const key = b.dataset.add, build = buildFor(key), id = build ? build.chassis : key.slice(2);
    if (HP.dropTons(drop) + CH[id].tons > tonCap) { S.deny(); return; }
    S.select(); drop.push(HP.defaultPlan(build || id, freePilot(faction, drop), faction)); renderDrop(); save();
  });
  $('#drop').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; unlockAudio(); S.click(); drop.splice(+b.dataset.rm, 1); openPlans.clear(); drop.forEach(p => p.obj.forEach(o => { if (o.t === 'escort') { o.t = 'hunt'; delete o.u; } })); renderDrop(); save(); });
  $('#drop').addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.pl != null) { if (d.open) openPlans.add(+d.dataset.pl); else openPlans.delete(+d.dataset.pl); } }, true);
  $('#drop').addEventListener('change', e => {
    const s = e.target; if (s.tagName !== 'SELECT') return; const p = drop[+s.dataset.i]; if (!p) return;
    unlockAudio(); S.click();
    if (s.dataset.k === 'pilot') { const q = roster(faction).find(x => x.callsign === s.value); if (q) { p.pilot = clone(q); delete p.pilot.commander; } renderDrop(); }
    else if (s.dataset.k) p[s.dataset.k] = s.value;
    else { const r = +s.dataset.r; while (p.rules.length <= r) p.rules.push({}); p.rules[r][s.dataset.p] = s.value || undefined; }
    if (s.dataset.k === 'role' || s.dataset.k === 'ability') renderDrop();
    save();
  });

  // ============================================================ mech lab
  let lab = null; // { b: build being edited, id: saved design id or null }
  const LOCN = { LA: 'Left arm', RA: 'Right arm', LT: 'Left torso', RT: 'Right torso', CT: 'Centre torso' };
  function openLab(build, id) { lab = { b: build, id }; lab.b.custom = true; renderLab(); $('#lab').showModal(); }
  function labSlots() { // current weapon in each hardpoint slot
    const slots = HP.slotsOf(lab.b.chassis), left = lab.b.weapons.map(w => w.slice());
    return slots.map(s => { const k = left.findIndex(w => w[1] === s.loc && WPN[w[0]] && WPN[w[0]].type === s.type); const wid = k >= 0 ? left.splice(k, 1)[0][0] : ''; return Object.assign({ wid }, s); });
  }
  function renderLab() {
    const b = lab.b, ch = CH[b.chassis], w = HP.buildWeight(b), slots = labSlots();
    const wopts = (type, cur) => '<option value="">Empty</option>' + Object.entries(WPN).filter(([id, W_]) => W_.type === type && (!W_.fac || W_.fac === faction)).map(([id, W_]) => `<option value="${id}"${id === cur ? ' selected' : ''}>${esc(W_.name)} (${W_.wt} t)</option>`).join('');
    const eopts = cur => '<option value="">Empty</option>' + Object.entries(HP.EQUIP).filter(([id, E]) => !E.fac || E.fac === faction).map(([id, E]) => `<option value="${id}"${id === cur ? ' selected' : ''}${b.equip.includes(id) && id !== cur ? ' disabled' : ''}>${esc(E.name)} (${E.t} t)</option>`).join('');
    const nEq = HP.EQ_SLOTS[ch.cls];
    $('#labBody').innerHTML = `<div class="labL"><canvas id="labBp" width="300" height="300"></canvas>
        <label>Design name<input id="labName" maxlength="24" value="${esc(b.name || '')}"></label>
        <label>Chassis<select data-lk="chassis">${F[faction].mechs.map(id => `<option value="${id}"${id === b.chassis ? ' selected' : ''}>${esc(CH[id].name)} · ${CH[id].cls}, ${CH[id].tons} t</option>`).join('')}</select></label>
        <div id="labStats"></div></div>
      <div class="labR">
        <h3>Drive and armour</h3>
        <label>Drive<select data-lk="engine">${opt(HP.ENGINES, b.engine)}</select></label>
        <label>Armour: <b id="labArm"></b><input type="range" data-lk="armorT" min="0" max="${w.armorMax}" step="0.5" value="${b.armorT}"></label>
        <div class="two"><label>Plating<select data-lk="armorType">${opt(HP.ARMORS, b.armorType)}</select></label><label>Spread<select data-lk="dist">${opt(HP.DISTS, b.dist)}</select></label></div>
        ${b.dist === 'custom' ? `<div class="armw">${HP.ARM_PARTS.map((p, j) => `<label>${p.name}: <b data-awv="${j}"></b><input type="range" data-aw="${j}" min="${HP.ARMW_MIN}" max="${HP.ARMW_MAX}" step="5" value="${(b.armW || [])[j] || 100}"></label>`).join('')}<p class="hint">The sliders move armour between parts; the total stays what the tonnage buys. Lose the head or centre torso and the mech is gone. A lost arm or leg wrenches the side torso it hangs from (60% of that section's armour), and a lost side torso takes its arm with it and wrenches the centre torso (25%). Thin limbs are a weak point, not a saving.</p></div>` : ''}
        <label>Rear plates<select data-lk="rear">${opt(HP.REARS, b.rear || 'std')}</select></label>
        <label>Heat sinks: <b id="labSink"></b><input type="range" data-lk="sinkT" min="0" max="${HP.SINK_MAX}" step="1" value="${b.sinkT}"></label>
        ${ch.jumpOK ? `<label class="chk"><input type="checkbox" data-lk="jump"${b.jump ? ' checked' : ''}> <span>Jump jets (${ch.cls === 'Light' ? 1 : 2} t): crosses cliffs, and allows Death from Above</span></label>` : '<p class="hint">Too heavy for jump jets.</p>'}
        <h3>Weapons</h3>
        ${slots.map((s, i) => `<label>${LOCN[s.loc]} · ${HP.HP_TYPE[s.type].toLowerCase()}<select data-ls="${i}">${wopts(s.type, s.wid)}</select></label>`).join('')}
        <h3>Equipment (${nEq} slots)</h3>
        ${Array.from({ length: nEq }, (_, i) => `<label>Slot ${i + 1}<select data-le="${i}">${eopts(b.equip[i] || '')}</select></label>`).join('')}
        <p class="hint" id="labHelp"></p>
      </div>`;
    renderLabStats();
  }
  function renderLabStats() {
    const b = lab.b, w = HP.buildWeight(b), stt = HP.buildStats(b), prob = HP.buildProblems(b, faction), sp = HP.resolve(b);
    blueprint($('#labBp'), sp);
    $('#labArm').textContent = `${b.armorT} t = ${sp.armor} points (${HP.ARMORS[b.armorType].name.toLowerCase()})`;
    $('#labSink').textContent = `${b.sinkT} t, sheds ${stt.shed.toFixed(1)} heat a second`;
    const partPts = i => { const v = Math.max(4, Math.round(sp.armor * HP.ARMOR_MUL * sp.frac[i])); return i >= 1 && i <= 3 ? HP.rearSplit(v, sp.rear).front : v; };
    document.querySelectorAll('#labBody [data-awv]').forEach(el => { const p = HP.ARM_PARTS[+el.dataset.awv]; el.textContent = `${partPts(p.i[0])} points${p.i.length > 1 ? ' each' : ''}`; });
    const over = w.free < 0, hot = stt.heatPerS > stt.shed * 1.25;
    const bar = (v, max, col) => `<div class="wbar"><i style="width:${Math.min(100, v / max * 100)}%;background:${col}"></i></div>`;
    $('#labStats').innerHTML = `<div class="wt ${over ? 'over' : ''}"><b>${w.total.toFixed(1)} / ${w.max} t</b> ${over ? `· ${(-w.free).toFixed(1)} t over` : `· ${w.free.toFixed(1)} t free`}</div>${bar(w.total, w.max, over ? 'var(--bad)' : 'var(--fc)')}
      <div class="wparts">Frame ${w.frame} · drive ${w.engine >= 0 ? '+' : ''}${w.engine} · armour ${w.armor} · weapons ${w.weapons} · sinks ${w.sinks} · jets ${w.jump} · equipment ${w.equip}</div>
      <dl class="sts"><dt>Speed</dt><dd>${stt.speed.toFixed(2)} hexes a second</dd><dt>Armour</dt><dd>${sp.armor} points</dd><dt>Armour by part</dt><dd>head <b>${partPts(0)}</b> · each arm <b>${partPts(4)}</b> · each leg <b>${partPts(6)}</b></dd><dt>Torso, front / rear plate</dt><dd>${[2, 1, 3].map(k => { const x = HP.rearSplit(Math.max(4, Math.round(sp.armor * HP.ARMOR_MUL * sp.frac[k])), sp.rear); return `${['', 'centre', 'left', 'right'][k]} <b>${x.front}</b> / ${x.rear}`; }).join(' · ')}</dd>
      <dt>Heat</dt><dd class="${hot ? 'warn' : ''}">makes ${stt.heatPerS.toFixed(1)}, sheds ${stt.shed.toFixed(1)} a second${hot ? ' (runs hot)' : ''}</dd>
      <dt>Damage a second</dt><dd>${stt.dps.map((v, i) => `${['close', '5 hexes', '10', '16'][i]} <b>${v.toFixed(1)}</b>`).join(' · ')}</dd><dt>Longest range</dt><dd>${stt.maxRange} hexes</dd><dt>Height</dt><dd>${stt.h} levels</dd></dl>
      ${prob.length ? `<ul class="prob">${prob.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="okmsg">Ready to build.</p>'}`;
    $('#labSaveAdd').hidden = !!lab.onSave; $('#labSave').textContent = lab.onSave ? (lab.label || 'Refit this mech (30 credits)') : 'Save design';
    if (lab.lock) { const cs = $('#labBody [data-lk="chassis"]'); if (cs) cs.disabled = true; }
    $('#labSave').disabled = prob.length > 0; $('#labSaveAdd').disabled = prob.length > 0 || HP.dropTons(drop) + w.max > tonCap;
  }
  $('#labBody').addEventListener('input', e => {
    const el = e.target, b = lab.b;
    if (el.id === 'labName') { b.name = el.value.slice(0, 24); return; }
    if (el.dataset.lk === 'armorT' || el.dataset.lk === 'sinkT') { b[el.dataset.lk] = +el.value; renderLabStats(); }
    if (el.dataset.aw != null) { b.armW = HP.ARM_PARTS.map((_, j) => (b.armW || [])[j] || 100); b.armW[+el.dataset.aw] = +el.value; renderLabStats(); }
  });
  $('#labBody').addEventListener('change', e => {
    const el = e.target, b = lab.b; unlockAudio(); S.click();
    if (el.dataset.lk === 'chassis') { const nb = HP.stockBuild(el.value); nb.name = b.name; nb.custom = true; lab.b = nb; renderLab(); return; }
    if (el.dataset.lk === 'jump') { b.jump = el.checked; renderLabStats(); return; }
    if (el.dataset.lk === 'dist') { b.dist = el.value; if (b.dist === 'custom' && !b.armW) b.armW = HP.ARM_PARTS.map(() => 100); renderLab(); return; }
    if (el.dataset.lk && el.tagName === 'SELECT') { b[el.dataset.lk] = el.value; $('#labHelp').textContent = (el.dataset.lk === 'rear' ? { text: HP.REARS[el.value].text + ' A shot from behind hits the rear plate first. Once it is gone, shots from behind do ' + HP.REAR_THROUGH + ' times the damage.' } : HP.ARMORS[el.value] || HP.ENGINES[el.value] || {}).text || ''; renderLabStats(); return; }
    if (el.dataset.ls != null) { const slots = labSlots(); slots[+el.dataset.ls].wid = el.value; b.weapons = slots.filter(s => s.wid).map(s => [s.wid, s.loc]); if (el.value) $('#labHelp').textContent = `${WPN[el.value].name}: ${WPN[el.value].dmg * WPN[el.value].n} damage, range ${WPN[el.value].range}, best within ${WPN[el.value].opt}, heat ${WPN[el.value].heat}.`; renderLabStats(); return; }
    if (el.dataset.le != null) { const eq = Array.from({ length: HP.EQ_SLOTS[CH[b.chassis].cls] }, (_, i) => b.equip[i] || ''); eq[+el.dataset.le] = el.value; b.equip = eq.filter(Boolean); const help = el.value ? HP.EQUIP[el.value].name + ': ' + HP.EQUIP[el.value].text : ''; renderLab(); $('#labHelp').textContent = help; }
  });
  function saveLab(add) {
    const b = lab.b; if (HP.buildProblems(b, faction).length) return;
    if (lab.onSave) { b.name = (b.name || '').trim() || CH[b.chassis].name; lab.onSave(clone(b)); S.select(); $('#lab').close(); return; }
    b.name = (b.name || '').trim() || CH[b.chassis].name + ' custom'; b.custom = true;
    if (lab.id) { b.id = lab.id; designs = designs.map(x => (x.id === lab.id ? b : x)); drop.forEach(p => { if (p.build && p.build.id === b.id) { p.build = clone(b); p.design = b.chassis; if (p.ability === 'dfa' && !b.jump) p.ability = 'alpha'; } }); }
    else { b.id = 'd' + Date.now().toString(36); designs.push(b); }
    setJ('hp_designs', designs);
    if (add && HP.dropTons(drop) + CH[b.chassis].tons <= tonCap) drop.push(HP.defaultPlan(clone(b), freePilot(faction, drop), faction));
    while (HP.dropTons(drop) > tonCap) drop.pop();
    S.select(); $('#lab').close(); renderDrop(); save();
  }
  $('#labSave').addEventListener('click', () => saveLab(false));
  $('#labSaveAdd').addEventListener('click', () => saveLab(true));
  $('#labCancel').addEventListener('click', () => $('#lab').close());
  $('#newDesign').addEventListener('click', () => { unlockAudio(); S.click(); const id = F[faction].mechs[2]; openLab(Object.assign(HP.stockBuild(id), { name: 'New design', custom: true }), null); });

  // ============================================================ pilots
  let cmd = null; // commander being edited
  function openPilots() { cmd = clone(commander || { callsign: 'Actual', surname: 'Commander', gun: 2, pil: 2, nerve: 2, tech: 2, tac: 2, traits: [] }); renderPilots(); $('#pilots').showModal(); }
  function renderPilots() {
    const pts = HP.pilotPoints(cmd);
    const nS = cmd.traits.filter(t => HP.STRENGTHS[t]).length, nF = cmd.traits.filter(t => HP.FLAWS[t]).length;
    const tl = (set, good) => Object.entries(set).map(([id, x]) => { const on = cmd.traits.includes(id), full = !on && (good ? nS : nF) >= 2; return `<label class="chk${full ? ' off' : ''}"><input type="checkbox" data-ct="${id}"${on ? ' checked' : ''}${full ? ' disabled' : ''}> <span><b>${esc(x.name)}.</b> ${esc(x.text)}</span></label>`; }).join('');
    $('#cmdBody').innerHTML = `<div class="two"><label>Callsign<input id="cmdCs" maxlength="14" value="${esc(cmd.callsign)}"></label><label>Name<input id="cmdSn" maxlength="18" value="${esc(cmd.surname)}"></label></div>
      <div class="pts ${pts < 0 ? 'over' : ''}">Points left: <b>${pts}</b> <span class="hint">Skills cost 1 a step, strengths cost 2, each flaw gives 2 back (two of each at most).</span></div>
      <div class="statgrid">${Object.entries(HP.STATS).map(([k, n]) => `<div><span>${n}</span><button class="ghost" data-cs="${k}" data-d="-1" aria-label="Lower ${n}">−</button><b>${cmd[k]}</b><button class="ghost" data-cs="${k}" data-d="1" aria-label="Raise ${n}">+</button><small>${esc(HP.STAT_TEXT[k])}</small></div>`).join('')}</div>
      <div class="pts">Abilities <span class="hint">Your strongest skills set your school: Gunnery for Marksman, Piloting and Nerve for Vanguard, Tech and Tactics for Technician. You know all of your school and the first ability of the other two.</span>${abilLine(cmd)}</div>
      <div class="two top"><div><h3>Strengths</h3>${tl(HP.STRENGTHS, true)}</div><div><h3>Flaws</h3>${tl(HP.FLAWS, false)}</div></div>`;
    $('#cmdSave').disabled = pts < 0 || !cmd.callsign.trim();
    $('#hallList').innerHTML = hall(faction).map(p => `<div class="pcard"><div><b>${esc(p.callsign)}</b> ${esc(p.surname)} <span class="pay">pay ${p.pay}</span></div><div class="bio">${esc(p.bio)}</div><div class="pstats">${statLine(p)}</div><div class="chips">${traitChips(p)}</div>${abilLine(p)}</div>`).join('');
  }
  $('#cmdBody').addEventListener('click', e => { const b = e.target.closest('[data-cs]'); if (!b) return; const k = b.dataset.cs, v = cmd[k] + (+b.dataset.d); if (v < 1 || v > 5) return; cmd[k] = v; S.click(); renderPilots(); });
  $('#cmdBody').addEventListener('change', e => { const el = e.target; if (el.dataset.ct) { if (el.checked) cmd.traits.push(el.dataset.ct); else cmd.traits = cmd.traits.filter(t => t !== el.dataset.ct); renderPilots(); } });
  $('#cmdBody').addEventListener('input', e => { if (e.target.id === 'cmdCs') cmd.callsign = e.target.value; if (e.target.id === 'cmdSn') cmd.surname = e.target.value; $('#cmdSave').disabled = HP.pilotPoints(cmd) < 0 || !cmd.callsign.trim(); });
  $('#cmdSave').addEventListener('click', () => {
    if (HP.pilotPoints(cmd) < 0) return;
    const old = commander ? commander.callsign : null;
    commander = clone(cmd); commander.callsign = commander.callsign.trim().slice(0, 14); commander.bio = 'Your commander.'; setJ('hp_commander', commander);
    drop.forEach(p => { if (p.pilot.callsign === old || p.pilot.callsign === commander.callsign) p.pilot = clone(commander); });
    S.select(); $('#pilots').close(); renderDrop(); save();
  });
  $('#hallNew').addEventListener('click', () => { S.click(); hallSeed = rnd(); setJ('hp_hall', hallSeed); renderPilots(); renderDrop(); });
  $('#pilotsClose').addEventListener('click', () => { $('#pilots').close(); renderDrop(); });
  $('#pilotsBtn').addEventListener('click', () => { unlockAudio(); S.click(); openPilots(); });

  // ============================================================ audio controls
  let audioOn = false;
  function unlockAudio() { if (audioOn) return; A.init(); audioOn = A.ready(); if (audioOn) { A.music.setTheme(faction); A.music.setLevel(mode === 'replay' ? 1 : 0); } }
  document.addEventListener('pointerdown', unlockAudio); document.addEventListener('keydown', unlockAudio);
  $('#volMusic').value = A.vol.music; $('#volSfx').value = A.vol.sfx;
  $('#volMusic').addEventListener('input', e => A.setVol('music', +e.target.value));
  $('#volSfx').addEventListener('input', e => { A.setVol('sfx', +e.target.value); S.impact(0, true); });
  const muteLabel = () => { $('#muteBtn').textContent = A.muted ? 'Sound off' : 'Sound on'; $('#muteBtn').setAttribute('aria-pressed', String(A.muted)); };
  muteLabel();
  $('#muteBtn').addEventListener('click', () => { unlockAudio(); A.toggleMute(); muteLabel(); });
  $('#howBtn').addEventListener('click', () => { unlockAudio(); S.click(); $('#how').showModal(); });

  // ------------------------------------------------------------ drawing mechs
  const VIS = 1.7; // drawn size relative to the sim's collision size
  const CLS = { Light: { L: 0.8, W: 0.9, arm: 0.22 }, Medium: { L: 0.9, W: 1.05, arm: 0.26 }, Heavy: { L: 0.95, W: 1.15, arm: 0.3 }, Assault: { L: 1.0, W: 1.25, arm: 0.34 } };
  const LIDX = HP.LI;
  function hpCol(f) { return f <= 0 ? '#2b3639' : f > 0.66 ? '#6fdc8c' : f > 0.33 ? '#f2c14e' : '#ff6a3d'; }

  // g: 2D context already translated to the mech's centre and rotated (forward = +x, right = +y)
  function mechBody(g, id, s, o) {
    const d = typeof id === 'string' ? D[id] : id, c = CLS[d.cls];
    const L = c.L * s, Wd = c.W * s, aw = c.arm * s;
    const hp = o.hp; const alive = k => !hp || hp[LIDX[k]] > 0;
    const col = o.color, lw = o.lw;
    g.lineWidth = lw; g.strokeStyle = col; g.lineJoin = 'round';
    const fill = o.blueprint ? 'transparent' : o.fill || 'rgba(8,18,22,0.92)';
    const dmg = k => (!hp || o.blueprint ? 0 : 1 - hp[LIDX[k]] / o.hpMax[LIDX[k]]);
    const dmgFill = k => `rgba(255,${Math.round(120 - 60 * dmg(k))},40,${0.55 * dmg(k)})`;
    // legs
    const ph = o.phase || 0;
    for (const side of [-1, 1]) {
      const k = side < 0 ? 'LL' : 'RL';
      if (!alive(k)) continue;
      const fx = Math.sin(ph + (side < 0 ? 0 : Math.PI)) * 0.42 * s;
      const fy = side * Wd * 0.36;
      g.fillStyle = fill; rr(g, fx - 0.28 * s, fy - 0.16 * s, 0.56 * s, 0.32 * s, 0.1 * s); g.fill(); g.stroke();
      if (dmg(k) > 0.05) { g.fillStyle = dmgFill(k); g.fill(); }
    }
    // jump jets (behind torso)
    if (d.jump) { g.fillStyle = fill; for (const side of [-1, 1]) { g.beginPath(); g.arc(-L * 0.55, side * Wd * 0.22, 0.12 * s, 0, 7); g.fill(); g.stroke(); } }
    if (o.jet) { g.save(); g.globalCompositeOperation = 'lighter'; for (const side of [-1, 1]) { const gr = g.createRadialGradient(-L * 0.7, side * Wd * 0.22, 0, -L * 0.7, side * Wd * 0.22, 0.6 * s); gr.addColorStop(0, 'rgba(255,220,150,0.9)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = gr; g.beginPath(); g.arc(-L * 0.8, side * Wd * 0.22, 0.6 * s, 0, 7); g.fill(); } g.restore(); }
    // arms and arm weapons
    const armWep = side => d.weapons.find(([w, l]) => l === (side < 0 ? 'LA' : 'RA'));
    for (const side of [-1, 1]) {
      const k = side < 0 ? 'LA' : 'RA';
      if (!alive(k)) continue;
      const y = side * (Wd / 2 + aw * 0.55);
      const w = armWep(side); const wk = w ? WPN[w[0]] : null;
      g.fillStyle = fill;
      rr(g, -0.25 * s, y - aw / 2, 0.75 * s, aw, aw * 0.3); g.fill(); g.stroke();
      if (dmg(k) > 0.05) { g.fillStyle = dmgFill(k); g.fill(); }
      if (!wk) continue;
      g.beginPath();
      if (wk.kind === 'melee' && w[0] === 'drill') { g.moveTo(0.5 * s, y - aw * 0.55); g.lineTo(1.05 * s, y); g.lineTo(0.5 * s, y + aw * 0.55); g.closePath(); g.fillStyle = fill; g.fill(); g.stroke(); g.beginPath(); g.moveTo(0.62 * s, y - aw * 0.3); g.lineTo(0.8 * s, y + aw * 0.25); g.stroke(); }
      else if (wk.kind === 'melee') { g.moveTo(0.45 * s, y - aw * 0.25); g.lineTo(1.25 * s, y - aw * 0.05); g.lineTo(1.25 * s, y + aw * 0.12); g.lineTo(0.45 * s, y + aw * 0.25); g.closePath(); g.fillStyle = fill; g.fill(); g.stroke(); }
      else if (wk.kind === 'rail') { g.moveTo(0.5 * s, y); g.lineTo(1.35 * s, y); g.stroke(); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo((0.62 + i * 0.16) * s, y - aw * 0.4); g.lineTo((0.62 + i * 0.16) * s, y + aw * 0.4); g.stroke(); } }
      else if (wk.kind === 'missile') { g.fillStyle = fill; rr(g, 0.25 * s, y - aw * 0.6, 0.4 * s, aw * 1.2, 2); g.fill(); g.stroke(); }
      else if (wk.kind === 'flame') { g.moveTo(0.5 * s, y); g.lineTo(0.8 * s, y); g.stroke(); g.beginPath(); g.arc(0.85 * s, y, aw * 0.25, 0, 7); g.stroke(); }
      else if (wk.kind === 'bullet') { g.lineWidth = lw * 1.8; g.moveTo(0.5 * s, y); g.lineTo(0.95 * s, y); g.stroke(); g.lineWidth = lw; g.beginPath(); g.moveTo(0.9 * s, y - aw * 0.35); g.lineTo(0.9 * s, y + aw * 0.35); g.stroke(); }
      else { g.moveTo(0.5 * s, y); g.lineTo(0.95 * s, y); g.stroke(); }
    }
    // torso: three sections
    const secs = [['LT', -Wd / 2, -Wd * 0.18], ['CT', -Wd * 0.18, Wd * 0.18], ['RT', Wd * 0.18, Wd / 2]];
    g.fillStyle = fill;
    rr(g, -L / 2, -Wd / 2, L, Wd, 0.16 * s); g.fill(); g.stroke();
    for (const [k, y0, y1] of secs) {
      if (!alive(k)) { // torn open
        g.save(); g.fillStyle = '#05090b'; g.beginPath(); g.moveTo(-L / 2, y0); for (let i = 0; i <= 6; i++) g.lineTo(-L / 2 + L * i / 6, (i % 2 ? y0 + (y1 - y0) * 0.3 : y0)); g.lineTo(L / 2, y1); g.lineTo(-L / 2, y1); g.closePath(); g.fill(); g.restore();
      } else if (dmg(k) > 0.05) { g.fillStyle = dmgFill(k); g.fillRect(-L / 2 + 1, y0, L - 2, y1 - y0); }
    }
    g.beginPath(); g.moveTo(-L / 2 + 0.08 * s, -Wd * 0.18); g.lineTo(L / 2 - 0.08 * s, -Wd * 0.18); g.moveTo(-L / 2 + 0.08 * s, Wd * 0.18); g.lineTo(L / 2 - 0.08 * s, Wd * 0.18); g.stroke();
    // shoulder missile pods
    for (const [w, l] of d.weapons) {
      if ((l === 'LT' || l === 'RT') && alive(l)) {
        const y = (l === 'LT' ? -1 : 1) * Wd * 0.34, kind = WPN[w].kind;
        if (kind === 'missile') { g.strokeRect(-L * 0.25, y - Wd * 0.11, L * 0.5, Wd * 0.22); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(-L * 0.15 + i * L * 0.15, y - Wd * 0.05 + j * Wd * 0.1, Math.max(0.6, 0.035 * s), 0, 7); g.stroke(); } }
        else { g.beginPath(); g.moveTo(L * 0.2, y); g.lineTo(L * 0.62, y); g.stroke(); }
      }
    }
    if (d.cls === 'Assault') { g.beginPath(); g.moveTo(-L * 0.35, -Wd * 0.5); g.lineTo(-L * 0.35, -Wd * 0.62); g.lineTo(L * 0.2, -Wd * 0.62); g.lineTo(L * 0.25, -Wd * 0.5); g.moveTo(-L * 0.35, Wd * 0.5); g.lineTo(-L * 0.35, Wd * 0.62); g.lineTo(L * 0.2, Wd * 0.62); g.lineTo(L * 0.25, Wd * 0.5); g.stroke(); }
    // cockpit
    if (alive('H')) {
      g.beginPath(); g.moveTo(L * 0.18, -Wd * 0.13); g.lineTo(L * 0.5, -Wd * 0.08); g.lineTo(L * 0.5, Wd * 0.08); g.lineTo(L * 0.18, Wd * 0.13); g.closePath();
      g.fillStyle = o.blueprint ? 'transparent' : o.glass || 'rgba(220,245,255,0.55)'; g.fill(); g.stroke();
    }
    // heat glow
    if (!o.blueprint && o.heat > 0.45) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const k = Math.min(1, (o.heat - 0.45) / 0.6);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, Wd * 0.8);
      gr.addColorStop(0, `rgba(255,${Math.round(140 - 80 * k)},40,${0.45 * k})`); gr.addColorStop(1, 'rgba(255,60,20,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, Wd * 0.8, 0, 7); g.fill(); g.restore();
    }
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ------------------------------------------------------------ painted miniatures (the battle view)
  // g is at the mech's centre, rotated so forward is +x and right is +y. s is the body scale in hex units.
  const SHAPE = { Light: { L: 1.0, W: 0.84, aw: 0.2 }, Medium: { L: 1.04, W: 1.04, aw: 0.24 }, Heavy: { L: 1.08, W: 1.26, aw: 0.28 }, Assault: { L: 1.16, W: 1.46, aw: 0.32 } };
  const VSIZE = { Light: 0.72, Medium: 0.76, Heavy: 0.80, Assault: 0.82 };
  const TORSO = {
    Light: [[0.5, 0.14], [0.14, 0.5], [-0.5, 0.28]],                    // a dart
    Medium: [[0.5, 0.24], [0.22, 0.5], [-0.36, 0.5], [-0.5, 0.36]],     // rounded block
    Heavy: [[0.5, 0.3], [0.32, 0.5], [-0.38, 0.5], [-0.5, 0.38]],       // broad shoulders
    Assault: [[0.5, 0.36], [0.38, 0.5], [-0.5, 0.5]],                   // a slab
  };
  function torsoPath(g, cls, L, W) {
    const P = TORSO[cls]; g.beginPath();
    P.forEach(([x, y], i) => (i ? g.lineTo(x * L, y * W) : g.moveTo(x * L, y * W)));
    for (let i = P.length - 1; i >= 0; i--) g.lineTo(P[i][0] * L, -P[i][1] * W);
    g.closePath();
  }
  const LENS = { laser: '#ff6a7a', hlaser: '#ff4a5e', arc: '#9fc2ff', needle: '#a8ff8c', mlaser: '#ffb060', flamer: '#ff9a3c' };
  // Each chassis has its own shape. `hull` and `deck` are half outlines from nose to tail (x forward in hull lengths,
  // y outward in hull widths; mirrored). lw stretches the class's standard length and width.
  const ART = {
    wren:        { lw: [1.16, 0.82], hull: [[0.58, 0.04], [0.24, 0.3], [-0.16, 0.36], [-0.5, 0.14]], deck: [[0.2, 0.12], [0.02, 0.22], [-0.3, 0.2], [-0.4, 0.06]], head: 'canopy', pd: 'joint', back: 'tail' },
    jackal:      { lw: [1.06, 0.98], hull: [[0.52, 0.1], [0.3, 0.36], [-0.08, 0.46], [-0.44, 0.34], [-0.5, 0.12]], deck: [[0.22, 0.1], [0.08, 0.2], [-0.34, 0.2], [-0.4, 0.1]], head: 'canopy', pd: 'round', back: 'fins' },
    harrow:      { lw: [1.0, 1.0], hull: [[0.42, 0.2], [0.3, 0.44], [-0.3, 0.5], [-0.48, 0.34]], deck: [[0.14, 0.16], [0.04, 0.3], [-0.3, 0.32], [-0.38, 0.2]], head: 'dome', pd: 'round', back: 'pack' },
    brigand:     { lw: [0.96, 1.08], hull: [[0.4, 0.14], [0.26, 0.5], [-0.36, 0.5], [-0.48, 0.24]], deck: [[0.1, 0.1], [0.0, 0.16], [-0.38, 0.16], [-0.42, 0.1]], head: 'visor', pd: 'joint', back: 'vents' },
    rockbreaker: { lw: [1.04, 1.02], hull: [[0.44, 0.34], [0.36, 0.49], [-0.42, 0.49], [-0.5, 0.4]], deck: [[0.2, 0.3], [0.14, 0.36], [-0.2, 0.36], [-0.26, 0.3]], head: 'cab', pd: 'box', back: 'hazard' },
    wraith:      { lw: [1.16, 1.0], hull: [[0.62, 0.03], [0.26, 0.2], [0.08, 0.44], [-0.36, 0.52], [-0.2, 0.24], [-0.52, 0.1]], deck: [[0.3, 0.06], [0.1, 0.16], [-0.14, 0.18], [-0.4, 0.05]], head: 'eye', pd: 'blade', back: 'spines' },
    bulwark:     { lw: [1.0, 1.02], hull: [[0.44, 0.26], [0.34, 0.5], [-0.36, 0.5], [-0.5, 0.3]], deck: [[0.2, 0.2], [0.1, 0.34], [-0.28, 0.34], [-0.38, 0.22]], head: 'dome', pd: 'slab', back: 'vents' },
    longreach:   { lw: [1.14, 0.88], hull: [[0.52, 0.16], [0.3, 0.38], [-0.38, 0.42], [-0.5, 0.26]], deck: [[0.22, 0.12], [0.1, 0.24], [-0.34, 0.26], [-0.42, 0.14]], head: 'visor', pd: 'round', back: 'dish' },
    sentinel:    { lw: [1.06, 0.98], hull: [[0.54, 0.12], [0.3, 0.42], [-0.2, 0.5], [-0.5, 0.3]], deck: [[0.26, 0.1], [0.12, 0.26], [-0.2, 0.3], [-0.4, 0.18]], head: 'visor', pd: 'box', back: 'stripe' },
    monolith:    { lw: [1.04, 1.0], hull: [[0.46, 0.36], [0.4, 0.5], [-0.46, 0.5], [-0.5, 0.42]], deck: [[0.24, 0.24], [0.18, 0.36], [-0.3, 0.36], [-0.36, 0.26]], head: 'tower', pd: 'slab', back: 'vents' },
    penance:     { lw: [1.06, 0.98], hull: [[0.52, 0.18], [0.36, 0.5], [-0.08, 0.5], [-0.5, 0.26]], deck: [[0.24, 0.14], [0.14, 0.3], [-0.14, 0.3], [-0.4, 0.14]], head: 'dome', pd: 'spike', back: 'fins' },
    crucible:    { lw: [1.02, 1.0], hull: [[0.5, 0.22], [0.4, 0.42], [0.1, 0.5], [-0.3, 0.48], [-0.5, 0.26]], deck: [[0.22, 0.18], [0.1, 0.3], [-0.16, 0.3], [-0.26, 0.2]], head: 'tower', pd: 'round', back: 'stacks' },
  };
  const hex6 = c => (c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c);
  function halfPath(g, P, L, W) { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x * L, y * W) : g.moveTo(x * L, y * W))); for (let i = P.length - 1; i >= 0; i--) g.lineTo(P[i][0] * L, -P[i][1] * W); g.closePath(); }
  // o.ang is the sprite's rotation on screen, so the light can stay in the north-west whichever way the mech faces.
  function mechSprite(g, d, s, o) {
    const A = ART[d.id] || ART.harrow, c = SHAPE[d.cls], L = c.L * s * A.lw[0], W = c.W * s * A.lw[1], aw = c.aw * s, lw = o.lw, wreck = !!o.wreck;
    const hp = o.hp, alive = k => !hp || hp[LIDX[k]] > 0, dmg = k => (!hp ? 0 : 1 - hp[LIDX[k]] / o.hpMax[LIDX[k]]);
    const col = wreck ? '#5a5850' : hex6(o.col), out = shade(col, wreck ? 0.3 : 0.26);
    const la = -2.356 - (o.ang == null ? -Math.PI / 2 : o.ang), lx = Math.cos(la), ly = Math.sin(la), GR = 0.95 * s;
    const G = (cc, hi, lo) => { const gr = g.createLinearGradient(lx * GR, ly * GR, -lx * GR, -ly * GR); gr.addColorStop(0, shade(cc, hi || 1.42)); gr.addColorStop(0.5, cc); gr.addColorStop(1, shade(cc, lo || 0.56)); return gr; };
    const body = G(col), deckC = G(shadeH(col, 1.22), 1.3, 0.72), dark = G(shadeH(col, 0.6)), metal = G(wreck ? '#4a4943' : '#7a7f84'), metalD = G(wreck ? '#2c2b27' : '#41454a');
    const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); };
    const rim = path => { g.save(); path(); g.clip(); g.translate(lx * lw * 1.3, ly * lw * 1.3); path(); g.lineWidth = lw * 1.5; g.strokeStyle = 'rgba(255,250,225,0.42)'; g.stroke(); g.restore(); g.lineWidth = lw; g.strokeStyle = out; };
    g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = out;
    // legs: a foot with toes and a shin plate, striding back and forth under the hull
    const ph = o.phase || 0;
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 'LL' : 'RL'; if (!alive(k)) continue;
      const fx = Math.sin(ph + (sd < 0 ? 0 : Math.PI)) * 0.3 * s, fy = sd * W * 0.29;
      g.fillStyle = metalD; for (const ty of [-0.1, 0.1]) { g.beginPath(); g.moveTo(fx + 0.2 * s, fy + (ty - 0.055) * s); g.lineTo(fx + 0.37 * s, fy + ty * s); g.lineTo(fx + 0.2 * s, fy + (ty + 0.055) * s); g.closePath(); g.fill(); g.stroke(); }
      rr(g, fx - 0.32 * s, fy - 0.16 * s, 0.6 * s, 0.32 * s, 0.08 * s); g.fillStyle = dmg(k) > 0.6 ? '#252522' : metalD; g.fill(); g.stroke();
      rr(g, fx - 0.2 * s, fy - 0.11 * s, 0.32 * s, 0.22 * s, 0.05 * s); g.fillStyle = dmg(k) > 0.6 ? '#3a3934' : body; g.fill(); g.stroke();
    }
    if (d.jump) for (const sd of [-1, 1]) { g.beginPath(); g.arc(-L * 0.53, sd * W * 0.2, 0.1 * s, 0, 7); g.fillStyle = metalD; g.fill(); g.stroke(); g.beginPath(); g.arc(-L * 0.53, sd * W * 0.2, 0.05 * s, 0, 7); g.fillStyle = '#15161a'; g.fill(); }
    if (o.jet) { g.save(); g.globalCompositeOperation = 'lighter'; for (const sd of [-1, 1]) { const gr = g.createRadialGradient(-L * 0.7, sd * W * 0.2, 0, -L * 0.7, sd * W * 0.2, 0.6 * s); gr.addColorStop(0, 'rgba(255,220,150,0.9)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = gr; g.beginPath(); g.arc(-L * 0.8, sd * W * 0.2, 0.6 * s, 0, 7); g.fill(); } g.restore(); }
    // arms: the weapon, then the shoulder armour over it
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 'LA' : 'RA', y = sd * (W / 2 + aw * 0.5);
      if (!alive(k)) { g.fillStyle = '#1b1b18'; g.beginPath(); g.arc(-0.02 * s, sd * W * 0.5, aw * 0.42, 0, 7); g.fill(); continue; }
      const w = d.weapons.find(x => x[1] === k), wk = w ? WPN[w[0]] : null;
      if (wk) {
        if (w[0] === 'drill') { g.beginPath(); g.moveTo(0.3 * s, y - aw * 0.62); g.lineTo(1.02 * s, y); g.lineTo(0.3 * s, y + aw * 0.62); g.closePath(); g.fillStyle = metal; g.fill(); g.stroke(); g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo((0.42 + i * 0.16) * s, y - aw * (0.5 - i * 0.14)); g.lineTo((0.5 + i * 0.16) * s, y + aw * (0.42 - i * 0.14)); } g.stroke(); }
        else if (wk.kind === 'melee') { g.beginPath(); g.moveTo(0.3 * s, y - aw * 0.3); g.lineTo(1.2 * s, y - aw * 0.02); g.lineTo(1.2 * s, y + aw * 0.14); g.lineTo(0.3 * s, y + aw * 0.3); g.closePath(); g.fillStyle = G(wreck ? '#4a4943' : '#c9ced2'); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0.34 * s, y); g.lineTo(1.16 * s, y + aw * 0.05); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.stroke(); g.strokeStyle = out; }
        else if (wk.kind === 'rail') { box(0.2 * s, y - aw * 0.17, 1.08 * s, aw * 0.34, metal); g.fillStyle = metalD; for (let i = 0; i < 4; i++) { g.fillRect((0.42 + i * 0.2) * s, y - aw * 0.36, 0.07 * s, aw * 0.72); g.strokeRect((0.42 + i * 0.2) * s, y - aw * 0.36, 0.07 * s, aw * 0.72); } }
        else if (wk.kind === 'missile' || wk.kind === 'smoke') { rr(g, 0.12 * s, y - aw * 0.62, 0.5 * s, aw * 1.24, 0.04 * s); g.fillStyle = metalD; g.fill(); g.stroke(); for (let j = 0; j < 2; j++) { const cy = y + (j - 0.5) * aw * 0.55; g.beginPath(); g.arc(0.52 * s, cy, Math.max(0.045 * s, lw * 0.7), 0, 7); g.fillStyle = '#17181b'; g.fill(); g.beginPath(); g.arc(0.52 * s, cy, Math.max(0.028 * s, lw * 0.45), 0, 7); g.fillStyle = wk.kind === 'smoke' ? '#e8e6dc' : '#e0503a'; g.fill(); } }
        else if (wk.kind === 'flame') { box(0.2 * s, y - aw * 0.2, 0.42 * s, aw * 0.4, metal); g.beginPath(); g.arc(0.68 * s, y, aw * 0.3, 0, 7); g.fillStyle = wreck ? metalD : LENS.flamer; g.fill(); g.stroke(); }
        else if (wk.kind === 'bullet') { box(0.2 * s, y - aw * 0.3, 0.3 * s, aw * 0.6, metalD); box(0.46 * s, y - aw * 0.2, 0.44 * s, aw * 0.4, metal); box(0.84 * s, y - aw * 0.32, 0.1 * s, aw * 0.64, metalD); }
        else { const hv = wk.heavy || w[0] === 'arc'; box(0.2 * s, y - aw * (hv ? 0.3 : 0.22), (hv ? 0.66 : 0.5) * s, aw * (hv ? 0.6 : 0.44), metal); box((hv ? 0.86 : 0.7) * s - 0.02 * s, y - aw * (hv ? 0.38 : 0.3), 0.08 * s, aw * (hv ? 0.76 : 0.6), metalD); g.beginPath(); g.arc((hv ? 0.95 : 0.79) * s, y, aw * (hv ? 0.26 : 0.2), 0, 7); g.fillStyle = wreck ? metalD : LENS[w[0]] || '#ff6a7a'; g.fill(); g.stroke(); }
      }
      let pp;
      if (A.pd === 'joint') pp = () => { g.beginPath(); g.arc(-0.02 * s, y, aw * 0.56, 0, 7); };
      else if (A.pd === 'box') pp = () => { g.beginPath(); g.rect(-0.3 * s, y - aw * 0.7, 0.56 * s, aw * 1.4); };
      else if (A.pd === 'slab') pp = () => rr(g, -0.4 * s, y - aw * 0.72, 0.82 * s, aw * 1.44, aw * 0.2);
      else if (A.pd === 'spike') pp = () => { g.beginPath(); g.moveTo(-0.3 * s, y - sd * aw * 0.6); g.lineTo(0.28 * s, y - sd * aw * 0.6); g.lineTo(0.28 * s, y + sd * aw * 0.5); g.lineTo(0.0, y + sd * aw * 1.3); g.lineTo(-0.3 * s, y + sd * aw * 0.5); g.closePath(); };
      else if (A.pd === 'blade') pp = () => { g.beginPath(); g.moveTo(0.3 * s, y - sd * aw * 0.5); g.lineTo(0.1 * s, y + sd * aw * 0.6); g.lineTo(-0.7 * s, y + sd * aw * 0.9); g.lineTo(-0.3 * s, y - sd * aw * 0.5); g.closePath(); };
      else pp = () => rr(g, -0.3 * s, y - aw * 0.66, 0.58 * s, aw * 1.32, aw * 0.36);
      pp(); g.fillStyle = body; g.fill(); g.stroke(); rim(pp);
      if (A.pd !== 'joint' && A.pd !== 'blade' && A.pd !== 'spike') { g.fillStyle = deckC; g.fillRect(-0.18 * s, y - aw * 0.34, 0.34 * s, aw * 0.68); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.strokeRect(-0.18 * s, y - aw * 0.34, 0.34 * s, aw * 0.68); g.strokeStyle = out; }
      if (dmg(k) > 0.08) { pp(); g.fillStyle = `rgba(18,16,12,${0.65 * dmg(k)})`; g.fill(); }
    }
    // hull: skirt, then the raised deck, then what sits on it
    const hull = () => halfPath(g, A.hull, L, W), deck = () => halfPath(g, A.deck, L, W);
    hull(); g.fillStyle = body; g.fill(); g.stroke();
    g.save(); hull(); g.clip();
    g.fillStyle = dark; g.fillRect(-L * 0.6, -W * 0.6, L * 0.3, W * 1.2);                                   // engine deck at the back
    g.strokeStyle = out; g.globalAlpha = 0.5; g.beginPath();
    g.moveTo(-L * 0.3, -W * 0.17); g.lineTo(L * 0.6, -W * 0.17); g.moveTo(-L * 0.3, W * 0.17); g.lineTo(L * 0.6, W * 0.17); g.stroke(); g.globalAlpha = 1;
    if (A.back === 'vents') { g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = lw * 1.4; g.beginPath(); for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) { g.moveTo(-L * (0.46 - i * 0.055), sd * W * 0.06); g.lineTo(-L * (0.46 - i * 0.055), sd * W * 0.32); } g.stroke(); g.lineWidth = lw; }
    else if (A.back === 'hazard' && !wreck) { g.save(); g.beginPath(); g.rect(-L * 0.5, -W * 0.5, L * 0.16, W); g.clip(); g.fillStyle = '#e3b53a'; g.fillRect(-L * 0.5, -W * 0.5, L * 0.16, W); g.strokeStyle = '#1e1c16'; g.lineWidth = L * 0.05; g.beginPath(); for (let i = -6; i < 7; i++) { g.moveTo(-L * 0.52, i * W * 0.12); g.lineTo(-L * 0.32, i * W * 0.12 + W * 0.12); } g.stroke(); g.restore(); g.lineWidth = lw; }
    else if (A.back === 'stripe' && !wreck) { g.fillStyle = 'rgba(245,245,240,0.8)'; g.fillRect(-L * 0.3, -W * 0.03, L * 0.5, W * 0.06); g.fillRect(-L * 0.36, -W * 0.5, L * 0.05, W); }
    g.restore(); g.strokeStyle = out;
    g.save(); hull(); g.clip(); g.translate(-lx * 0.05 * s, -ly * 0.05 * s); deck(); g.fillStyle = 'rgba(10,8,4,0.3)'; g.fill(); g.restore();
    deck(); g.fillStyle = deckC; g.fill(); g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1; rim(deck);
    rim(hull);
    g.save(); hull(); g.clip();
    for (const [k, y0, y1] of [['LT', -W * 0.6, -W * 0.17], ['CT', -W * 0.17, W * 0.17], ['RT', W * 0.17, W * 0.6]]) {
      if (!alive(k)) { g.fillStyle = '#12120f'; g.fillRect(-L * 0.7, y0, L * 1.4, y1 - y0); g.fillStyle = 'rgba(255,120,40,0.35)'; g.fillRect(-L * 0.1, y0 + (y1 - y0) * 0.3, L * 0.25, (y1 - y0) * 0.4); }
      else if (dmg(k) > 0.08) { g.fillStyle = `rgba(18,16,12,${0.62 * dmg(k)})`; g.fillRect(-L * 0.7, y0, L * 1.4, y1 - y0); if (dmg(k) > 0.5) { g.strokeStyle = 'rgba(10,8,6,0.7)'; g.beginPath(); const m0 = (y0 + y1) / 2; g.moveTo(-L * 0.2, m0 - W * 0.08); g.lineTo(0, m0 + W * 0.02); g.lineTo(L * 0.08, m0 - W * 0.06); g.lineTo(L * 0.26, m0 + W * 0.07); g.stroke(); } }
    }
    g.restore(); g.strokeStyle = out; g.lineWidth = lw;
    // what the frame carries behind the cockpit
    if (A.back === 'tail') { g.beginPath(); g.moveTo(-L * 0.42, -W * 0.05); g.lineTo(-L * 0.78, 0); g.lineTo(-L * 0.42, W * 0.05); g.closePath(); g.fillStyle = dark; g.fill(); g.stroke(); }
    else if (A.back === 'fins') for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(-L * 0.2, sd * W * 0.2); g.lineTo(-L * 0.62, sd * W * 0.3); g.lineTo(-L * 0.46, sd * W * 0.14); g.closePath(); g.fillStyle = dark; g.fill(); g.stroke(); }
    else if (A.back === 'pack') { rr(g, -L * 0.52, -W * 0.2, L * 0.24, W * 0.4, 0.03 * s); g.fillStyle = dark; g.fill(); g.stroke(); g.fillStyle = metal; g.fillRect(-L * 0.47, -W * 0.13, L * 0.06, W * 0.26); }
    else if (A.back === 'dish') { g.beginPath(); g.arc(-L * 0.34, -W * 0.26, 0.17 * s, 0, 7); g.fillStyle = metal; g.fill(); g.stroke(); g.beginPath(); g.arc(-L * 0.34, -W * 0.26, 0.09 * s, 0, 7); g.fillStyle = metalD; g.fill(); g.beginPath(); g.moveTo(-L * 0.34, -W * 0.26); g.lineTo(-L * 0.34 + 0.15 * s, -W * 0.26 - 0.08 * s); g.stroke(); }
    else if (A.back === 'stacks') for (const sd of [-1, 0, 1]) { g.beginPath(); g.arc(-L * 0.38, sd * W * 0.24, 0.1 * s, 0, 7); g.fillStyle = metalD; g.fill(); g.stroke(); g.beginPath(); g.arc(-L * 0.38, sd * W * 0.24, 0.055 * s, 0, 7); g.fillStyle = wreck ? '#15140f' : '#ff8a3c'; g.fill(); }
    else if (A.back === 'spines') for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(-L * (0.1 + i * 0.16), sd * W * 0.12); g.lineTo(-L * (0.34 + i * 0.16), sd * W * 0.2); g.lineTo(-L * (0.18 + i * 0.16), sd * W * 0.06); g.closePath(); g.fillStyle = wreck ? '#2c2b27' : '#7af0d8'; g.fill(); g.stroke(); }
    // weapons on the hull
    for (const [w, l] of d.weapons) {
      if (l !== 'LT' && l !== 'RT' && l !== 'CT') continue; if (!alive(l)) continue;
      const y = l === 'LT' ? -W * 0.33 : l === 'RT' ? W * 0.33 : 0, kind = WPN[w].kind;
      if (kind === 'missile' || kind === 'smoke') { rr(g, -L * 0.18, y - W * 0.125, L * 0.42, W * 0.25, 0.03 * s); g.fillStyle = metalD; g.fill(); g.stroke(); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const cx = -L * 0.09 + i * L * 0.12, cy = y - W * 0.055 + j * W * 0.11; g.beginPath(); g.arc(cx, cy, Math.max(0.045 * s, lw * 0.7), 0, 7); g.fillStyle = '#17181b'; g.fill(); g.beginPath(); g.arc(cx, cy, Math.max(0.026 * s, lw * 0.42), 0, 7); g.fillStyle = kind === 'smoke' ? '#e8e6dc' : '#e0503a'; g.fill(); } }
      else if (l === 'CT') { box(L * 0.4, -0.05 * s, 0.22 * s, 0.1 * s, metal); }
      else { box(L * 0.1, y - 0.06 * s, L * 0.2, 0.12 * s, metalD); box(L * 0.28, y - 0.04 * s, L * 0.3, 0.08 * s, metal); }
    }
    // the cockpit
    const glass = !alive('H') ? '#141412' : wreck ? '#2c2c28' : '#ffe38c', okH = alive('H') && !wreck;
    if (A.head === 'canopy') { g.beginPath(); g.moveTo(L * 0.5, 0); g.quadraticCurveTo(L * 0.34, -W * 0.16, L * 0.1, -W * 0.1); g.lineTo(L * 0.1, W * 0.1); g.quadraticCurveTo(L * 0.34, W * 0.16, L * 0.5, 0); g.closePath(); g.fillStyle = glass; g.fill(); g.stroke(); g.beginPath(); g.moveTo(L * 0.28, -W * 0.12); g.lineTo(L * 0.28, W * 0.12); g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1; }
    else if (A.head === 'dome') { g.beginPath(); g.arc(L * 0.2, 0, W * 0.15, 0, 7); g.fillStyle = body; g.fill(); g.stroke(); g.beginPath(); g.arc(L * 0.2, 0, W * 0.15, -0.95, 0.95); g.lineTo(L * 0.2 + W * 0.05, 0); g.closePath(); g.fillStyle = glass; g.fill(); g.stroke(); }
    else if (A.head === 'visor') { g.beginPath(); g.moveTo(L * 0.14, -W * 0.13); g.lineTo(L * 0.4, -W * 0.1); g.lineTo(L * 0.44, 0); g.lineTo(L * 0.4, W * 0.1); g.lineTo(L * 0.14, W * 0.13); g.closePath(); g.fillStyle = body; g.fill(); g.stroke(); g.beginPath(); g.moveTo(L * 0.3, -W * 0.105); g.lineTo(L * 0.39, -W * 0.09); g.lineTo(L * 0.42, 0); g.lineTo(L * 0.39, W * 0.09); g.lineTo(L * 0.3, W * 0.105); g.closePath(); g.fillStyle = glass; g.fill(); g.stroke(); }
    else if (A.head === 'eye') { g.beginPath(); g.moveTo(L * 0.52, 0); g.lineTo(L * 0.24, -W * 0.1); g.lineTo(L * 0.12, 0); g.lineTo(L * 0.24, W * 0.1); g.closePath(); g.fillStyle = dark; g.fill(); g.stroke(); g.beginPath(); g.ellipse(L * 0.3, 0, L * 0.09, W * 0.035, 0, 0, 7); g.fillStyle = !alive('H') || wreck ? '#141412' : '#7af0d8'; g.fill(); if (okH) { g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.arc(L * 0.3, 0, L * 0.16, 0, 7); const gr = g.createRadialGradient(L * 0.3, 0, 0, L * 0.3, 0, L * 0.16); gr.addColorStop(0, 'rgba(120,240,216,0.5)'); gr.addColorStop(1, 'rgba(120,240,216,0)'); g.fillStyle = gr; g.fill(); g.restore(); } }
    else if (A.head === 'cab') { rr(g, L * 0.08, -W * 0.34, L * 0.3, W * 0.36, 0.03 * s); g.fillStyle = body; g.fill(); g.stroke(); g.fillStyle = glass; g.fillRect(L * 0.28, -W * 0.31, L * 0.08, W * 0.3); g.strokeRect(L * 0.28, -W * 0.31, L * 0.08, W * 0.3); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.moveTo(L * 0.08, W * 0.1); g.lineTo(L * 0.38, W * 0.1); g.moveTo(L * 0.08, W * 0.2); g.lineTo(L * 0.38, W * 0.2); g.stroke(); g.strokeStyle = out; }
    else { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.0472, hx_ = L * 0.16 + Math.cos(a) * W * 0.15, hy_ = Math.sin(a) * W * 0.15; if (i) g.lineTo(hx_, hy_); else g.moveTo(hx_, hy_); } g.closePath(); g.fillStyle = body; g.fill(); g.stroke(); g.fillStyle = glass; g.fillRect(L * 0.2, -W * 0.1, L * 0.07, W * 0.2); g.strokeRect(L * 0.2, -W * 0.1, L * 0.07, W * 0.2); }
    if (okH && A.head !== 'eye') { g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(L * (A.head === 'canopy' ? 0.36 : A.head === 'cab' ? 0.32 : A.head === 'tower' ? 0.235 : 0.36) + lx * 0.02 * s, (A.head === 'cab' ? -W * 0.16 : 0) + ly * W * 0.04, 0.03 * s, 0, 7); g.fill(); }
    // heat
    if (!wreck && o.heat > 0.45) {
      g.save(); g.globalCompositeOperation = 'lighter'; const k = Math.min(1, (o.heat - 0.45) / 0.6);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.8); gr.addColorStop(0, `rgba(255,${Math.round(140 - 80 * k)},40,${0.5 * k})`); gr.addColorStop(1, 'rgba(255,60,20,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, W * 0.8, 0, 7); g.fill(); g.restore();
    }
  }
  // a small picture of a design for cards: the miniature on a patch of ground
  function thumb(c, d, col) {
    const g = c.getContext('2d'), w = c.width, h = c.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.75); gr.addColorStop(0, '#8ba262'); gr.addColorStop(1, '#5f7347'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const k = w * 0.4; g.setTransform(k, 0, 0, k, w / 2, h / 2 + h * 0.04);
    g.strokeStyle = 'rgba(30,40,15,0.25)'; g.lineWidth = 1 / k; hexPath(g, 0, 0, 1.08); g.stroke();
    g.beginPath(); g.ellipse(0.1, 0.14, SHAPE[d.cls].W * VSIZE[d.cls] * 0.75, SHAPE[d.cls].L * VSIZE[d.cls] * 0.6, 0, 0, 7); g.fillStyle = 'rgba(15,20,8,0.35)'; g.fill();
    g.rotate(-Math.PI / 2); mechSprite(g, d, VSIZE[d.cls] * 1.15, { col: col || F[faction].color, lw: 1.4 / k });
    g.setTransform(1, 0, 0, 1, 0, 0); g.font = `600 ${Math.round(w * 0.11)}px "Saira Condensed", sans-serif`; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(20,24,12,0.7)'; g.strokeText(d.tons + ' t', 6, w * 0.13); g.fillStyle = '#f7f2e4'; g.fillText(d.tons + ' t', 6, w * 0.13);
  }

  function blueprint(c, id) {
    const g = c.getContext('2d'), w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#0d2430'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(140,200,230,0.12)'; g.lineWidth = 1;
    for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, h); g.stroke(); g.beginPath(); g.moveTo(0, i + 0.5); g.lineTo(w, i + 0.5); g.stroke(); }
    const d = typeof id === 'string' ? D[id] : id;
    const s = (50 + (d.tons - 25) * 0.45) * w / 184;
    g.save(); g.translate(w / 2, h / 2 + 6); g.rotate(-Math.PI / 2);
    mechBody(g, d, s, { color: '#a9dcf5', lw: 2, blueprint: true });
    g.restore();
    // dimension line
    g.strokeStyle = 'rgba(169,220,245,0.6)'; g.fillStyle = 'rgba(169,220,245,0.85)'; g.lineWidth = 1.5;
    const half = CLS[d.cls].W * s / 2;
    g.beginPath(); g.moveTo(w / 2 - half, h - 14); g.lineTo(w / 2 + half, h - 14); g.moveTo(w / 2 - half, h - 20); g.lineTo(w / 2 - half, h - 8); g.moveTo(w / 2 + half, h - 20); g.lineTo(w / 2 + half, h - 8); g.stroke();
    g.font = '600 20px "Chakra Petch", sans-serif'; g.textAlign = 'left'; g.fillText(d.tons + 't', 10, 26);
  }

  // ============================================================ the board
  const cv = $('#cv'), ctx = cv.getContext('2d'), mini = $('#mini'), mctx = mini.getContext('2d');
  const PPU = 24; // board is painted once at this many pixels per hex radius
  let board = null, miniBase = null;
  let mode = 'company'; // company | deploy | replay
  const cam = { x: HP.MAPW / 2, y: HP.MAPH / 2, z: 1, auto: true };
  const hx = h => HP.HXX[h], hy = h => HP.HXY[h];
  function hexPath(g, x, y, r) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = (-30 + 60 * k) * DEG; const px = x + r * Math.cos(a), py = y + r * Math.sin(a); if (k) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); }
  const GRASS = ['#7b9558', '#8aa05f', '#99aa68', '#aab274', '#b9b785', '#c9bf9c'];
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
  function shadeH(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + ((1 << 24) | (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1); }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function rng(seed) { return HP.mulberry32(seed); }

  const W0 = ['#6ea4b8', '#3c7191'];
  const PAL = {
    temperate: { g: GRASS, tree: ['#4b7a3c', '#2f5a2c'], water: W0 },
    forest: { g: ['#6a8a50', '#779557', '#849f5e', '#93a869', '#a2b077', '#b3b98b'], tree: ['#41703a', '#28502a'], water: W0, rough: '#7a7648' },
    desert: { g: ['#c9b078', '#d1b983', '#d9c28f', '#e0cb9c', '#e7d4aa', '#eedebb'], tree: ['#8a9a52', '#6f8244'], water: ['#7fb3bd', '#4a8398'], rough: '#a98c58', rock: '#a39a86' },
    tundra: { g: ['#bfd0d9', '#cbd9e1', '#d7e2e8', '#e2eaee', '#ecf1f4', '#f6f9fa'], tree: ['#3f6b55', '#2a4f43'], water: ['#9fc6d6', '#78a9c0'], rough: '#9fb0b8', rock: '#8f989c', shore: 'rgba(255,255,255,0.8)' },
    badlands: { g: ['#665750', '#72625a', '#7e6d64', '#8b796f', '#98867b', '#a69489'], tree: ['#6c7046', '#55593a'], water: ['#5d7f8a', '#3c5f6e'], rough: '#4a3f3a', rock: '#55504c', shore: 'rgba(190,170,150,0.6)' },
    mountain: { g: ['#7f8a6c', '#8a9374', '#959c7e', '#a1a68a', '#aeb098', '#bcbba9'], tree: ['#47734a', '#2e5637'], water: W0, rough: '#84806a' },
    delta: { g: ['#6f9460', '#7b9d66', '#88a66d', '#96ae76', '#a5b682', '#b4be90'], tree: ['#4f8048', '#336238'], water: ['#5f9db0', '#356f8c'] },
    city: { g: ['#84887a', '#8d907f', '#969886', '#a0a18e', '#aaaa98', '#b5b4a4'], tree: ['#58784a', '#3d5c3a'], water: W0, rough: '#6f6f66' },
  };
  function mixHex(a, b, k) { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); const m = sh => Math.round(((x >> sh) & 255) * (1 - k) + ((y >> sh) & 255) * k); return '#' + ((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1); }

  // A square of soft grey mottling that repeats without a seam; laid over the ground with the "overlay" blend.
  let NOISE = null;
  function noiseTile() {
    if (NOISE) return NOISE;
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), im = g.createImageData(N, N), r = rng(90210), v = new Float32Array(N * N);
    for (const [cells, amp] of [[4, 0.42], [8, 0.3], [16, 0.2], [32, 0.14], [64, 0.1]]) {
      const lat = new Float32Array(cells * cells); for (let i = 0; i < lat.length; i++) lat[i] = r() - 0.5;
      const sm = t => t * t * (3 - 2 * t);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * cells, fy = y / N * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        v[y * N + x] += amp * ((lat[y0 * cells + x0] * (1 - tx) + lat[y0 * cells + x1] * tx) * (1 - ty) + (lat[y1 * cells + x0] * (1 - tx) + lat[y1 * cells + x1] * tx) * ty);
      }
    }
    for (let i = 0; i < N * N; i++) { const k = Math.max(0, Math.min(255, Math.round(128 + v[i] * 300 + (r() - 0.5) * 14))); im.data[i * 4] = k; im.data[i * 4 + 1] = k; im.data[i * 4 + 2] = Math.round(k * 0.97); im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); NOISE = c; return c;
  }
  const TREES = { temperate: ['leaf', 'leaf', 'leaf', 'pine'], forest: ['leaf', 'pine', 'pine', 'leaf'], desert: ['scrub', 'scrub', 'palm'], tundra: ['pine'], badlands: ['scrub', 'dead', 'scrub'], mountain: ['pine', 'pine', 'leaf'], delta: ['leaf', 'leaf', 'palm'], city: ['leaf'] };
  // One tree seen from above, lit from the north-west. `base` is its mid colour.
  function drawTree(g, x, y, tr, kind, base, r, px) {
    const dk = shade(base, 0.62), lt = shade(base, 1.28), hl = shade(base, 1.55);
    if (kind === 'pine') {
      const n = 11, a0 = r() * 6.283;
      const star = (rad, inner, ox, oy) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + i / (n * 2) * 6.283, q = i % 2 ? rad * inner : rad; if (i) g.lineTo(x + ox + Math.cos(a) * q, y + oy + Math.sin(a) * q); else g.moveTo(x + ox + Math.cos(a) * q, y + oy + Math.sin(a) * q); } g.closePath(); };
      star(tr * 0.95, 0.7, 0, 0); g.fillStyle = dk; g.fill(); g.lineWidth = px * 0.8; g.strokeStyle = 'rgba(10,25,12,0.6)'; g.stroke();
      star(tr * 0.7, 0.66, -tr * 0.07, -tr * 0.08); g.fillStyle = base; g.fill();
      star(tr * 0.42, 0.6, -tr * 0.13, -tr * 0.15); g.fillStyle = lt; g.fill();
      g.beginPath(); g.arc(x - tr * 0.16, y - tr * 0.18, tr * 0.09, 0, 7); g.fillStyle = hl; g.fill();
      return;
    }
    if (kind === 'palm') {
      g.lineCap = 'round'; const a0 = r() * 6.283;
      for (let i = 0; i < 7; i++) { const a = a0 + i / 7 * 6.283 + (r() - 0.5) * 0.3, l = tr * (0.85 + r() * 0.3); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.35) * l * 0.6, y + Math.sin(a + 0.35) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineWidth = tr * 0.3; g.strokeStyle = dk; g.stroke(); g.lineWidth = tr * 0.16; g.strokeStyle = Math.sin(a) + Math.cos(a) < 0 ? lt : base; g.stroke(); }
      g.beginPath(); g.arc(x, y, tr * 0.14, 0, 7); g.fillStyle = '#6b5a3a'; g.fill();
      return;
    }
    if (kind === 'dead') {
      g.lineCap = 'round'; g.strokeStyle = 'rgba(48,40,32,0.9)';
      for (let i = 0; i < 5; i++) { const a = r() * 6.283, l = tr * (0.6 + r() * 0.5), mx = x + Math.cos(a) * l * 0.55, my = y + Math.sin(a) * l * 0.55; g.lineWidth = 1.6 * px; g.beginPath(); g.moveTo(x, y); g.lineTo(mx, my); g.lineTo(x + Math.cos(a + 0.4) * l, y + Math.sin(a + 0.4) * l); g.moveTo(mx, my); g.lineTo(x + Math.cos(a - 0.5) * l * 0.9, y + Math.sin(a - 0.5) * l * 0.9); g.stroke(); }
      g.beginPath(); g.arc(x, y, tr * 0.14, 0, 7); g.fillStyle = '#4a3f34'; g.fill();
      return;
    }
    // broadleaf or scrub: a crown built from overlapping lobes
    const k = kind === 'scrub' ? 0.72 : 1, n = kind === 'scrub' ? 5 : 7, lobes = [], a0 = r() * 6.283;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, d = tr * k * (0.42 + r() * 0.16); lobes.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.92, tr * k * (0.4 + r() * 0.16)]); }
    g.beginPath(); for (const [lx, ly, lr] of lobes) { g.moveTo(lx + lr, ly); g.arc(lx, ly, lr, 0, 6.3); } g.moveTo(x + tr * k * 0.5, y); g.arc(x, y, tr * k * 0.5, 0, 6.3);
    g.fillStyle = dk; g.fill(); g.lineWidth = px * 0.9; g.strokeStyle = 'rgba(12,28,10,0.5)'; g.stroke(); g.fill();
    for (const [lx, ly, lr] of lobes) { g.beginPath(); g.arc(lx - lr * 0.14, ly - lr * 0.16, lr * 0.82, 0, 7); g.fillStyle = base; g.fill(); }
    g.beginPath(); g.arc(x - tr * k * 0.06, y - tr * k * 0.08, tr * k * 0.5, 0, 7); g.fillStyle = base; g.fill();
    for (const [lx, ly, lr] of lobes) { if (lx - x + (ly - y) > tr * 0.25) continue; g.beginPath(); g.arc(lx - lr * 0.26, ly - lr * 0.3, lr * 0.5, 0, 7); g.fillStyle = lt; g.fill(); }
    g.beginPath(); g.arc(x - tr * k * 0.28, y - tr * k * 0.32, tr * k * 0.26, 0, 7); g.fillStyle = lt; g.fill();
    g.fillStyle = hl; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x - tr * k * (0.15 + r() * 0.4), y - tr * k * (0.15 + r() * 0.4), tr * 0.07, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(10,22,8,0.45)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + tr * k * (r() - 0.3) * 0.7, y + tr * k * (r() - 0.3) * 0.7, tr * 0.06, 0, 7); g.fill(); }
  }
  // A boulder: a lit face towards the north-west, a shaded face away from it, and a cast shadow.
  function drawRock(g, x, y, rs, base, r, px) {
    const n = 6 + Math.floor(r() * 3), a0 = r() * 6.283, pts = [];
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, q = rs * (0.72 + r() * 0.4); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.86]); }
    const path = (dx, dy) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0] + dx, p[1] + dy) : g.moveTo(p[0] + dx, p[1] + dy))); g.closePath(); };
    path(rs * 0.3, rs * 0.38); g.fillStyle = 'rgba(24,20,12,0.36)'; g.fill();
    const col = shade(base, 0.9 + r() * 0.22), px0 = x - rs * 0.12 + (r() - 0.5) * rs * 0.2, py0 = y - rs * 0.16 + (r() - 0.5) * rs * 0.2;
    path(0, 0); g.fillStyle = col; g.fill();
    for (let i = 0; i < n; i++) { // facets around a peak, shaded by which way each faces
      const p = pts[i], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2 - x, my = (p[1] + q[1]) / 2 - y, f = -(mx + my) / (Math.hypot(mx, my) || 1) * 0.7071;
      g.beginPath(); g.moveTo(px0, py0); g.lineTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.closePath();
      g.fillStyle = f > 0 ? `rgba(255,252,235,${0.34 * f})` : `rgba(20,16,10,${-0.42 * f})`; g.fill();
    }
    path(0, 0); g.lineWidth = px; g.strokeStyle = 'rgba(36,34,28,0.7)'; g.lineJoin = 'round'; g.stroke();
    if (rs > 0.2) { g.beginPath(); g.moveTo(px0, py0); g.lineTo(pts[0][0], pts[0][1]); g.moveTo(px0, py0); g.lineTo(pts[Math.floor(n / 2)][0], pts[Math.floor(n / 2)][1]); g.lineWidth = px * 0.7; g.strokeStyle = 'rgba(30,28,22,0.35)'; g.stroke(); }
  }
  // Small marks on open ground so it reads as grass, sand, snow or paving instead of flat colour.
  function groundCover(g, HX, pal, px) {
    const m = map, bio = m.biome; g.lineCap = 'round';
    for (const h of HX) {
      const t = m.terr[h]; if (t !== T.OPEN && t !== T.ROUGH && t !== T.ASH) continue;
      const x = hx(h), y = hy(h), r = rng(h * 4513 + 77), e = m.elev[h], cg = pal.g[e];
      if (t === T.ASH) { g.fillStyle = 'rgba(30,28,26,0.4)'; for (let k = 0; k < 10; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 1.5, y + (r() - 0.5) * 1.4, (1 + r() * 2.4) * px, 0, 7); g.fill(); } continue; }
      if (bio === 'desert' || bio === 'badlands') {
        g.strokeStyle = hexA(bio === 'desert' ? '#fff4d2' : '#c7b4a6', 0.3); g.lineWidth = 1.1 * px;
        for (let k = 0; k < 3; k++) { const wx = x + (r() - 0.5) * 1.2, wy = y + (r() - 0.5) * 1.1, wl = 0.22 + r() * 0.3; g.beginPath(); g.moveTo(wx - wl, wy); g.bezierCurveTo(wx - wl * 0.3, wy - 0.08, wx + wl * 0.3, wy + 0.08, wx + wl, wy); g.stroke(); }
        g.fillStyle = 'rgba(70,52,34,0.4)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 1.4, y + (r() - 0.5) * 1.3, (0.6 + r() * 1.1) * px, 0, 7); g.fill(); }
      } else if (bio === 'tundra') {
        for (let k = 0; k < 2; k++) { const wx = x + (r() - 0.5) * 1.1, wy = y + (r() - 0.5) * 1.0, wl = 0.25 + r() * 0.3; g.beginPath(); g.ellipse(wx, wy, wl, wl * 0.3, r() * 0.5 - 0.2, 0, 7); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fill(); g.beginPath(); g.ellipse(wx + 0.03, wy + wl * 0.22, wl * 0.9, wl * 0.14, 0, 0, 7); g.fillStyle = 'rgba(90,120,145,0.16)'; g.fill(); }
        g.fillStyle = 'rgba(80,95,90,0.4)'; for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 1.4, y + (r() - 0.5) * 1.3, (0.7 + r()) * px, 0, 7); g.fill(); }
      } else if (bio === 'city') {
        g.strokeStyle = 'rgba(40,40,34,0.16)'; g.lineWidth = px * 0.8;
        for (let k = 0; k < 2; k++) { let cx = x + (r() - 0.5) * 1.2, cy = y + (r() - 0.5) * 1.1; g.beginPath(); g.moveTo(cx, cy); for (let i = 0; i < 3; i++) { cx += (r() - 0.5) * 0.4; cy += (r() - 0.5) * 0.4; g.lineTo(cx, cy); } g.stroke(); }
        if (r() < 0.3) { g.fillStyle = hexA(pal.tree[0], 0.35); g.beginPath(); g.ellipse(x + (r() - 0.5) * 1.1, y + (r() - 0.5) * 1.0, 0.2 + r() * 0.15, 0.12 + r() * 0.1, r() * 3, 0, 7); g.fill(); }
      } else {
        const dk = hexA(mixHex(cg, '#22351a', 0.55), 0.5), lt = hexA(mixHex(cg, '#eaf2b8', 0.5), 0.5);
        g.lineWidth = 1.1 * px;
        for (let k = 0; k < 9; k++) { const tx = x + (r() - 0.5) * 1.6, ty = y + (r() - 0.5) * 1.5, l = 0.07 + r() * 0.07; g.strokeStyle = k % 3 ? dk : lt; g.beginPath(); g.moveTo(tx - 0.035, ty); g.lineTo(tx - 0.06, ty - l); g.moveTo(tx, ty); g.lineTo(tx + 0.005, ty - l * 1.25); g.moveTo(tx + 0.035, ty); g.lineTo(tx + 0.065, ty - l); g.stroke(); }
        if (r() < 0.22) { const fx = x + (r() - 0.5) * 1.1, fy = y + (r() - 0.5) * 1.0; g.fillStyle = r() < 0.5 ? 'rgba(250,244,200,0.75)' : 'rgba(236,206,216,0.7)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(fx + (r() - 0.5) * 0.3, fy + (r() - 0.5) * 0.3, 1.1 * px, 0, 7); g.fill(); } }
      }
    }
  }
  const BRES = 36; // the whole-board image, in pixels per hex radius
  let detail = null, detailAt = 0;
  function paintBoard() {
    board = document.createElement('canvas'); board.width = Math.ceil(HP.MAPW * BRES); board.height = Math.ceil(HP.MAPH * BRES);
    const g = board.getContext('2d'); g.scale(BRES, BRES); paintTerrain(g, null); detail = null;
    const bc = board; bc.addEventListener('contextrestored', () => { if (board === bc) paintBoard(); }); // a busy graphics card can drop a big canvas: paint it again
    miniBase = document.createElement('canvas'); miniBase.width = mini.width; miniBase.height = mini.height;
    miniBase.getContext('2d').drawImage(board, 0, 0, mini.width, mini.height);
  }
  // Zoomed in past the whole-board image's resolution, the part in view is repainted at the screen's own scale.
  function boardDetail(k) {
    if (k <= BRES * 1.1) return null;
    const vw = cv.width / k, vh = cv.height / k, x0 = Math.max(0, cam.x - vw / 2), y0 = Math.max(0, cam.y - vh / 2), x1 = Math.min(HP.MAPW, cam.x + vw / 2), y1 = Math.min(HP.MAPH, cam.y + vh / 2);
    const old = detail && detail.map === map ? detail : null;
    if (old && k <= old.k * 1.1 && k >= old.k * 0.55 && x0 >= old.x0 && y0 >= old.y0 && x1 <= old.x0 + old.w && y1 <= old.y0 + old.h) return old;
    const now = performance.now(); if (now - detailAt < 120) return old; detailAt = now;
    const mg = 0.3, X0 = Math.max(0, x0 - vw * mg), Y0 = Math.max(0, y0 - vh * mg), X1 = Math.min(HP.MAPW, x1 + vw * mg), Y1 = Math.min(HP.MAPH, y1 + vh * mg);
    if (X1 - X0 < 1 || Y1 - Y0 < 1) return old;
    const kk = Math.min(k, 4096 / (X1 - X0), 4096 / (Y1 - Y0)), c = old ? old.cv : document.createElement('canvas');
    c.width = Math.ceil((X1 - X0) * kk); c.height = Math.ceil((Y1 - Y0) * kk);
    const g = c.getContext('2d'); g.setTransform(kk, 0, 0, kk, -X0 * kk, -Y0 * kk);
    const HX = []; for (let h = 0; h < HP.NH; h++) { const x = hx(h), y = hy(h); if (x > X0 - 2.3 && x < X1 + 2.3 && y > Y0 - 2.3 && y < Y1 + 2.3) HX.push(h); }
    paintTerrain(g, HX);
    detail = { cv: c, x0: X0, y0: Y0, w: X1 - X0, h: Y1 - Y0, k, map };
    return detail;
  }
  function paintTerrain(g, HX) {
    if (!HX) { HX = new Array(HP.NH); for (let h = 0; h < HP.NH; h++) HX[h] = h; }
    const px = 1 / PPU, m = map;
    const pal = PAL[map.biome] || PAL.temperate;
    // 1. ground: painted small and scaled up, so neighbouring colours run into each other like paint
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (const h of HX) { const x = hx(h), y = hy(h); if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    bx0 = Math.floor(bx0 - 2); by0 = Math.floor(by0 - 2); bx1 = Math.ceil(bx1 + 2); by1 = Math.ceil(by1 + 2);
    const LR = 4, lo = document.createElement('canvas'); lo.width = (bx1 - bx0) * LR; lo.height = (by1 - by0) * LR;
    const lg = lo.getContext('2d'); lg.setTransform(LR, 0, 0, LR, -bx0 * LR, -by0 * LR);
    lg.fillStyle = shade(pal.g[0], 0.8); lg.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    const isW = t => t === T.SHALLOW || t === T.DEEP;
    for (const h of HX) {
      const t = m.terr[h], e = m.elev[h], x = hx(h), y = hy(h), j = 0.94 + m.decor[h] * 0.12;
      const ne = d2 => { const n2 = HP.NBR[h * 6 + d2]; return n2 < 0 ? e : m.elev[n2]; };
      const hs = Math.max(0.84, Math.min(1.16, 1 - 0.04 * ((ne(2) + ne(3) + ne(1)) - (ne(5) + ne(0) + ne(4)))));
      let col = shade(pal.g[e], j * hs);
      if (isW(t)) col = shade(mixHex(pal.g[0], pal.water[0], 0.45), j);
      else if (t === T.ROUGH) col = shade(mixHex(pal.g[e], pal.rough || '#8f8552', 0.5), j * hs);
      else if (t === T.ROCKS) col = shade(mixHex(pal.g[e], pal.rock || '#96968c', 0.6), j * hs);
      else if (t === T.BLDG) col = shade(mixHex(pal.g[e], '#8f8b7b', 0.6), j);
      else if (t === T.RUBBLE) col = shade(mixHex(pal.g[e], '#807a6e', 0.7), j * hs);
      else if (t === T.LWOOD || t === T.HWOOD) col = shade(mixHex(pal.g[e], pal.tree[1], t === T.HWOOD ? 0.42 : 0.22), j * hs);
      else if (t === T.MARSH) col = shade(mixHex(pal.g[e], mixHex(pal.water[1], '#4f5a34', 0.6), 0.55), j * hs);
      hexPath(lg, x, y, 1.04); lg.fillStyle = col; lg.fill();
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(lo, bx0, by0, bx1 - bx0, by1 - by0);
    // water: crisp to the hex, deep water darker, a paler band along every shore
    for (const h of HX) { const t = m.terr[h]; if (!isW(t)) continue; hexPath(g, hx(h), hy(h), 1.01); g.fillStyle = shade(pal.water[t === T.DEEP ? 1 : 0], 0.96 + m.decor[h] * 0.08); g.fill(); }
    for (const h of HX) {
      const t = m.terr[h]; if (!isW(t)) continue; const x = hx(h), y = hy(h); let any = false;
      for (let d = 0; d < 6; d++) { const n = HP.NBR[h * 6 + d]; if (n >= 0 && !isW(m.terr[n])) any = true; }
      if (!any) continue;
      g.save(); hexPath(g, x, y, 1.01); g.clip(); g.lineCap = 'round';
      for (let d = 0; d < 6; d++) {
        const n = HP.NBR[h * 6 + d]; if (n < 0 || isW(m.terr[n])) continue;
        const a0 = HP.DIR_ANG[d] - 30 * DEG, a1 = HP.DIR_ANG[d] + 30 * DEG;
        for (const [w, al] of [[0.62, 0.16], [0.36, 0.2], [0.16, 0.26]]) { g.beginPath(); g.moveTo(x + Math.cos(a0), y + Math.sin(a0)); g.lineTo(x + Math.cos(a1), y + Math.sin(a1)); g.lineWidth = w; g.strokeStyle = `rgba(214,236,226,${al})`; g.stroke(); }
      }
      g.restore();
    }
    // the paint itself: two layers of mottling over everything so far
    const nz = noiseTile();
    g.save(); g.globalCompositeOperation = 'overlay';
    for (const [S, al] of [[9, 0.5], [31, 0.24]]) { g.globalAlpha = al; for (let ty = Math.floor(by0 / S) * S; ty < by1; ty += S) for (let tx = Math.floor(bx0 / S) * S; tx < bx1; tx += S) g.drawImage(nz, tx, ty, S + 0.02, S + 0.02); }
    g.restore();
    // ground cover: grass strokes, pebbles, drifts, by region
    groundCover(g, HX, pal, px);
    // 2. relief: light from the north-west. Lower neighbours get a highlight or a shadowed cliff edge.
    for (const h of HX) {
      const e = m.elev[h], x = hx(h), y = hy(h);
      for (let d = 0; d < 6; d++) {
        const n = HP.NBR[h * 6 + d]; if (n < 0) continue; const de = e - m.elev[n]; if (de <= 0) continue;
        const a0 = HP.DIR_ANG[d] - 30 * DEG, a1 = HP.DIR_ANG[d] + 30 * DEG;
        const lit = d === 2 || d === 3 || d === 1;
        g.beginPath(); g.moveTo(x + Math.cos(a0), y + Math.sin(a0)); g.lineTo(x + Math.cos(a1), y + Math.sin(a1));
        g.lineCap = 'round'; g.lineWidth = (lit ? 2 : 3 + de * 2.2) * px; g.strokeStyle = lit ? `rgba(255,250,225,${0.34 + 0.12 * de})` : `rgba(40,30,12,${Math.min(0.9, 0.42 + 0.2 * de)})`; g.stroke();
        if (!lit) { // shadow cast onto the lower hex
          g.save(); hexPath(g, hx(n), hy(n), 1); g.clip();
          g.beginPath(); g.moveTo(x + Math.cos(a0), y + Math.sin(a0)); g.lineTo(x + Math.cos(a1), y + Math.sin(a1)); g.lineWidth = (8 + de * 7) * px; g.strokeStyle = `rgba(30,25,10,${0.16 + 0.06 * de})`; g.stroke(); g.restore();
        }
      }
    }
    // shorelines: a pale edge where water meets land
    for (const h of HX) {
      const t = m.terr[h]; if (t !== T.SHALLOW && t !== T.DEEP) continue; const x = hx(h), y = hy(h);
      for (let d = 0; d < 6; d++) {
        const n = HP.NBR[h * 6 + d]; if (n < 0 || m.terr[n] === T.SHALLOW || m.terr[n] === T.DEEP) continue;
        const a0 = HP.DIR_ANG[d] - 30 * DEG, a1 = HP.DIR_ANG[d] + 30 * DEG;
        g.beginPath(); g.moveTo(x + Math.cos(a0) * 0.93, y + Math.sin(a0) * 0.93); g.lineTo(x + Math.cos(a1) * 0.93, y + Math.sin(a1) * 0.93);
        g.lineCap = 'round'; g.lineWidth = 2.2 * px; g.strokeStyle = pal.shore || 'rgba(244,240,220,0.75)'; g.stroke();
      }
    }
    // 3. hex grid and height numbers
    for (const h of HX) { hexPath(g, hx(h), hy(h), 1); g.lineWidth = px; g.strokeStyle = 'rgba(30,35,15,0.11)'; g.stroke(); }
    // 4. roads
    g.lineCap = 'round'; g.lineJoin = 'round';
    const paved = map.biome === 'city', RW = [11, 7.5, 2.6], RC = paved ? ['rgba(25,25,22,0.5)', '#66686a', 'rgba(120,122,122,0.55)'] : ['rgba(60,45,22,0.42)', map.biome === 'tundra' ? '#b3ad9c' : map.biome === 'badlands' ? '#a08f7c' : '#c4b188', 'rgba(240,228,190,0.42)'];
    for (const pass of [0, 1, 2]) for (const h of HX) {
      if (m.terr[h] !== T.ROAD) continue;
      const x = hx(h), y = hy(h); let any = false;
      for (let d = 0; d < 6; d++) { const n = HP.NBR[h * 6 + d]; if (n < 0 || m.terr[n] !== T.ROAD) continue; any = true; g.beginPath(); g.moveTo(x, y); g.lineTo((x + hx(n)) / 2, (y + hy(n)) / 2); g.lineWidth = RW[pass] * px; g.strokeStyle = RC[pass]; if (paved && pass === 2) { g.setLineDash([5 * px, 5 * px]); g.lineWidth = 1.1 * px; g.strokeStyle = 'rgba(235,225,170,0.75)'; } g.stroke(); g.setLineDash([]); }
      if (!any) { g.beginPath(); g.arc(x, y, RW[pass] * 0.55 * px, 0, 7); g.fillStyle = RC[pass]; g.fill(); }
    }
    // wear on the road: scuffs and stones
    for (const h of HX) { if (m.terr[h] !== T.ROAD) continue; const x = hx(h), y = hy(h), r = rng(h * 6151 + 3); g.fillStyle = paved ? 'rgba(20,20,18,0.25)' : 'rgba(90,70,40,0.3)'; for (let k = 0; k < 5; k++) { const d = Math.floor(r() * 6), n = HP.NBR[h * 6 + d], f = r() * 0.5; if (n < 0 || m.terr[n] !== T.ROAD) continue; g.beginPath(); g.arc(x + (hx(n) - x) * f + (r() - 0.5) * 0.2, y + (hy(n) - y) * f + (r() - 0.5) * 0.2, (0.6 + r() * 1.2) * px, 0, 7); g.fill(); } }
    // 5. features, row by row so things overlap properly
    const done = new Set();
    for (const h of HX) {
      const t = m.terr[h], x = hx(h), y = hy(h), r = rng(h * 7919 + 13);
      if (t === T.SHALLOW || t === T.DEEP) {
        g.strokeStyle = t === T.DEEP ? 'rgba(200,230,245,0.28)' : 'rgba(235,248,255,0.4)'; g.lineWidth = 1.2 * px;
        for (let k = 0; k < 3; k++) { const wx = x + (r() - 0.5) * 1.1, wy = y + (r() - 0.5) * 1.0, wl = 0.18 + r() * 0.22; g.beginPath(); g.moveTo(wx - wl, wy); g.quadraticCurveTo(wx, wy - 0.09, wx + wl, wy); g.stroke(); }
      } else if (t === T.ROUGH) {
        g.fillStyle = 'rgba(70,65,35,0.4)'; for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 1.3, y + (r() - 0.5) * 1.3, (0.6 + r() * 1.2) * px, 0, 7); g.fill(); }
        g.strokeStyle = 'rgba(80,90,45,0.5)'; g.lineWidth = px; for (let k = 0; k < 4; k++) { const tx = x + (r() - 0.5) * 1.2, ty = y + (r() - 0.5) * 1.2; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - 0.05, ty - 0.14); g.moveTo(tx, ty); g.lineTo(tx + 0.06, ty - 0.12); g.stroke(); }
      } else if (t === T.ROCKS) {
        const rocks = []; for (let k = 0; k < 5; k++) rocks.push([x + (r() - 0.5) * 1.1, y + (r() - 0.5) * 1.0, k < 2 ? 0.26 + r() * 0.16 : 0.1 + r() * 0.14]);
        rocks.sort((a, b) => a[1] - b[1]);
        for (const [rx, ry, rs] of rocks) drawRock(g, rx, ry, rs, pal.rock || '#8d8c84', r, px);
      } else if (t === T.LWOOD || t === T.HWOOD) {
        const heavy = t === T.HWOOD, cnt = heavy ? 7 : 4, kindOf = TREES[map.biome] || TREES.temperate;
        const trees = []; for (let k = 0; k < cnt; k++) trees.push([x + (r() - 0.5) * 1.35, y + (r() - 0.5) * 1.25, (heavy ? 0.34 : 0.27) + r() * 0.14, kindOf[Math.floor(r() * kindOf.length)]]);
        trees.sort((a, b) => a[1] - b[1]);
        for (const [tx, ty, tr, kd] of trees) { g.beginPath(); if (kd === 'pine') g.ellipse(tx + tr * 0.5, ty + tr * 0.62, tr * 0.8, tr * 0.62, 0.7, 0, 7); else g.ellipse(tx + tr * 0.4, ty + tr * 0.5, tr * (kd === 'scrub' ? 0.8 : 1), tr * 0.82, 0.5, 0, 7); g.fillStyle = 'rgba(16,24,8,0.34)'; g.fill(); }
        for (const [tx, ty, tr, kd] of trees) drawTree(g, tx, ty, tr, kd, shadeH(heavy ? pal.tree[1] : pal.tree[0], 0.9 + r() * 0.26), r, px);
      } else if (t === T.MARSH) {
        for (let k = 0; k < 3; k++) { const mx = x + (r() - 0.5) * 1.1, my = y + (r() - 0.5) * 1.0, rw = 0.16 + r() * 0.2; g.beginPath(); g.ellipse(mx, my, rw, rw * 0.5, r() * 0.6 - 0.3, 0, 7); g.fillStyle = hexA(pal.water[1], 0.55); g.fill(); g.strokeStyle = 'rgba(225,240,235,0.3)'; g.lineWidth = px; g.stroke(); }
        g.lineWidth = 1.1 * px; g.lineCap = 'round';
        for (let k = 0; k < 7; k++) { const tx = x + (r() - 0.5) * 1.4, ty = y + (r() - 0.5) * 1.3; g.strokeStyle = k % 2 ? 'rgba(48,66,30,0.75)' : 'rgba(120,128,62,0.8)'; g.beginPath(); for (const dx of [-0.07, 0, 0.07]) { g.moveTo(tx, ty); g.lineTo(tx + dx, ty - 0.2 - r() * 0.08); } g.stroke(); }
      } else if (t === T.RUBBLE) {
        drawRubble(g, h, px, true);
      } else if (t === T.BLDG) {
        const b = m.blds && m.bid ? m.blds[m.bid[h] - 1] : null;
        if (b && !done.has(b.id)) { done.add(b.id); drawBld(g, b, px); }
      }
    }
    // 6. height numbers (small, in the corner of raised hexes)
    g.font = `700 ${10 * px}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const h of HX) { const e = m.elev[h]; if (e < 1 || m.terr[h] === T.BLDG) continue; g.fillStyle = `rgba(25,30,10,${0.42 + 0.06 * e})`; g.fillText(String(e), hx(h), hy(h) + 0.72); }
  }

  // A fallen building: broken slabs and beams on dusty ground. `bare` when the ground is already painted.
  function drawRubble(g, h, px, bare) {
    const x = hx(h), y = hy(h), r = rng(h * 3571 + 5);
    if (!bare) { const pal = PAL[map.biome] || PAL.temperate; hexPath(g, x, y, 1.0); g.fillStyle = shade(mixHex(pal.g[map.elev[h]], '#807a6e', 0.7), 0.94 + map.decor[h] * 0.12); g.fill(); g.lineWidth = px; g.strokeStyle = 'rgba(30,35,15,0.13)'; g.stroke(); }
    for (let k = 0; k < 9; k++) {
      const rx = x + (r() - 0.5) * 1.25, ry = y + (r() - 0.5) * 1.15, rs = 0.1 + r() * 0.17, n = 4 + Math.floor(r() * 2), a0 = r() * 7;
      const pts = []; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; pts.push([rx + Math.cos(a) * rs * (0.7 + r() * 0.5), ry + Math.sin(a) * rs * (0.6 + r() * 0.4)]); }
      g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0] + 0.05, q[1] + 0.06) : g.moveTo(q[0] + 0.05, q[1] + 0.06))); g.closePath(); g.fillStyle = 'rgba(25,22,15,0.35)'; g.fill();
      g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fillStyle = shade(k % 3 ? '#a8a091' : '#8a8478', 0.85 + r() * 0.3); g.fill(); g.strokeStyle = 'rgba(45,40,32,0.65)'; g.lineWidth = px; g.stroke();
    }
    g.strokeStyle = 'rgba(52,44,36,0.85)'; g.lineWidth = 1.6 * px; g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const bx = x + (r() - 0.5) * 1.0, by = y + (r() - 0.5) * 0.9, a = r() * 3.14, l = 0.18 + r() * 0.2; g.beginPath(); g.moveTo(bx - Math.cos(a) * l, by - Math.sin(a) * l); g.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); g.stroke(); }
  }
  // One structure, which may cover several hexes. The roof is the joined shape of its hexes; `kind` and `look` pick the style.
  const CNEXT = (() => { const o = []; for (let d = 0; d < 6; d++) { let best = 0, bv = 9; for (let e = 0; e < 6; e++) { const df = Math.abs(Math.atan2(Math.sin(HP.DIR_ANG[e] - HP.DIR_ANG[d] - 60 * DEG), Math.cos(HP.DIR_ANG[e] - HP.DIR_ANG[d] - 60 * DEG))); if (df < bv) { bv = df; best = e; } } o.push(best); } return o; })(); // the direction 60 degrees on from d
  const ROOFS = { block: ['#b3ab9a', '#9d9a92', '#7f8284', '#b9b3a6'], shed: ['#9a5a44', '#6f8474', '#7f93a3', '#b09a6c'], tank: ['#c9c6ba', '#b8a27a', '#a9b4b8', '#c4b9a0'], tower: ['#9aa0a2', '#9aa0a2', '#9aa0a2', '#9aa0a2'] };
  function drawBld(g, b, px) {
    const r = rng(b.id * 9973 + map.seed % 9973 + 3), inb = n => n >= 0 && b.hexes.includes(n);
    const base = ROOFS[b.kind][b.look % 4], roof = shade(base, 0.92 + r() * 0.16), ht = b.ht;
    const polys = b.hexes.map(h => { // corners pulled in where the structure ends, so it does not fill its hexes edge to edge
      const pts = [];
      for (let d = 0; d < 6; d++) { const n1 = HP.NBR[h * 6 + d], n2 = HP.NBR[h * 6 + CNEXT[d]], a = HP.DIR_ANG[d] + 30 * DEG, k = inb(n1) || inb(n2) ? 1 : b.kind === 'tower' ? 0.6 : 0.8; pts.push([hx(h) + Math.cos(a) * k, hy(h) + Math.sin(a) * k, d]); }
      return pts;
    });
    const shape = (dx, dy) => { g.beginPath(); for (const pts of polys) { pts.forEach((q, i) => (i ? g.lineTo(q[0] + dx, q[1] + dy) : g.moveTo(q[0] + dx, q[1] + dy))); g.closePath(); } };
    const outline = (w, col) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; b.hexes.forEach((h, i) => { const pts = polys[i]; for (let d = 0; d < 6; d++) { if (inb(HP.NBR[h * 6 + d])) continue; const q1 = pts[d], q0 = pts.find(q => CNEXT[q[2]] === d); g.beginPath(); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.stroke(); } }); };
    const lift = 0.07 + 0.06 * ht, sh = 0.1 + 0.085 * ht;
    shape(sh, sh * 1.25); g.fillStyle = 'rgba(20,18,12,0.38)'; g.fill(); // cast shadow, longer for taller buildings
    if (b.kind === 'tank') { // a concrete pad with a round tank on each hex
      shape(0, 0); g.fillStyle = '#8e8a7d'; g.fill(); outline(1.2 * px, 'rgba(50,46,38,0.7)');
      g.strokeStyle = '#5b5a55'; g.lineWidth = 3 * px; for (const h of b.hexes) for (let d = 0; d < 3; d++) { const n = HP.NBR[h * 6 + d]; if (inb(n)) { g.beginPath(); g.moveTo(hx(h), hy(h)); g.lineTo(hx(n), hy(n)); g.stroke(); } }
      for (const h of b.hexes) {
        const x = hx(h), y = hy(h), tr = 0.56 + r() * 0.08;
        g.beginPath(); g.arc(x, y + lift, tr, 0, 7); g.fillStyle = shade(base, 0.55); g.fill();
        const gr = g.createRadialGradient(x - tr * 0.35, y - tr * 0.4, tr * 0.1, x, y, tr); gr.addColorStop(0, shade(base, 1.18)); gr.addColorStop(1, shade(base, 0.82));
        g.beginPath(); g.arc(x, y, tr, 0, 7); g.fillStyle = gr; g.fill(); g.strokeStyle = '#3a342a'; g.lineWidth = 1.4 * px; g.stroke();
        g.strokeStyle = 'rgba(50,45,38,0.45)'; g.lineWidth = px;
        if (b.look % 2) { g.beginPath(); g.arc(x, y, tr * 0.62, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, tr * 0.14, 0, 7); g.fillStyle = '#4a4640'; g.fill(); }
        else { for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * tr, y + Math.sin(a) * tr); g.stroke(); } g.beginPath(); g.moveTo(x - tr, y); g.lineTo(x - tr - 0.12, y + 0.1); g.lineWidth = 2 * px; g.stroke(); }
      }
    } else {
      shape(0, lift); g.fillStyle = shade(base, 0.5); g.fill(); // the south wall showing below the roof
      shape(0, 0); g.fillStyle = roof; g.fill();
      g.save(); shape(0, 0); g.clip();
      const cx = b.hexes.reduce((a, h) => a + hx(h), 0) / b.hexes.length, cy = b.hexes.reduce((a, h) => a + hy(h), 0) / b.hexes.length;
      { const gl = g.createLinearGradient(cx - 1.6, cy - 1.6, cx + 1.6, cy + 1.6); gl.addColorStop(0, 'rgba(255,250,235,0.24)'); gl.addColorStop(1, 'rgba(20,15,8,0.24)'); g.fillStyle = gl; g.fillRect(cx - 8, cy - 8, 16, 16);
        g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.55; g.drawImage(noiseTile(), cx - 5, cy - 5, 10, 10); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      if (b.kind === 'shed') {
        // a ridged roof: find the long axis, shade the far slope, draw the sheeting
        let ax = 1, ay = 0; if (b.hexes.length > 1) { let bd = 0; for (const h1 of b.hexes) for (const h2 of b.hexes) { const d = Math.hypot(hx(h1) - hx(h2), hy(h1) - hy(h2)); if (d > bd) { bd = d; ax = (hx(h2) - hx(h1)) / d; ay = (hy(h2) - hy(h1)) / d; } } } else { const a = Math.floor(r() * 3) * 60 * DEG; ax = Math.cos(a); ay = Math.sin(a); }
        if (ay < 0 || (ay === 0 && ax < 0)) { ax = -ax; ay = -ay; }
        const nx = -ay, ny = ax, L = 4;
        g.beginPath(); g.moveTo(cx - ax * L, cy - ay * L); g.lineTo(cx + ax * L, cy + ay * L); g.lineTo(cx + ax * L + nx * L, cy + ay * L + ny * L); g.lineTo(cx - ax * L + nx * L, cy - ay * L + ny * L); g.closePath(); g.fillStyle = ny > 0 || (ny === 0 && nx > 0) ? 'rgba(20,15,8,0.2)' : 'rgba(255,250,235,0.16)'; g.fill();
        g.strokeStyle = 'rgba(30,24,16,0.22)'; g.lineWidth = px;
        if (b.look === 2) { for (let k = -8; k <= 8; k++) { const ox = cx + ax * k * 0.42, oy = cy + ay * k * 0.42; g.beginPath(); g.moveTo(ox - nx * L, oy - ny * L); g.lineTo(ox + nx * L, oy + ny * L); g.lineWidth = 2 * px; g.strokeStyle = k % 2 ? 'rgba(255,255,245,0.2)' : 'rgba(25,20,12,0.28)'; g.stroke(); } } // saw-tooth factory roof
        else for (let k = -14; k <= 14; k++) { const ox = cx + ax * k * 0.2, oy = cy + ay * k * 0.2; g.beginPath(); g.moveTo(ox - nx * L, oy - ny * L); g.lineTo(ox + nx * L, oy + ny * L); g.stroke(); }
        g.beginPath(); g.moveTo(cx - ax * L, cy - ay * L); g.lineTo(cx + ax * L, cy + ay * L); g.lineWidth = 2 * px; g.strokeStyle = 'rgba(255,250,230,0.5)'; g.stroke();
        if (b.look === 1 || b.look === 3) for (const h of b.hexes) { g.fillStyle = 'rgba(170,205,220,0.55)'; g.fillRect(hx(h) + nx * 0.3 - 0.13, hy(h) + ny * 0.3 - 0.09, 0.26, 0.18); g.strokeStyle = 'rgba(40,40,36,0.5)'; g.lineWidth = px; g.strokeRect(hx(h) + nx * 0.3 - 0.13, hy(h) + ny * 0.3 - 0.09, 0.26, 0.18); } // skylights
      } else if (b.kind === 'tower') {
        const h = b.hexes[0], x = hx(h), y = hy(h);
        g.strokeStyle = '#30343a'; g.lineWidth = 2 * px; for (let k = 0; k < 3; k++) { const a = k * 60 * DEG + 30 * DEG; g.beginPath(); g.moveTo(x - Math.cos(a) * 0.6, y - Math.sin(a) * 0.6); g.lineTo(x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6); g.stroke(); }
        g.beginPath(); g.arc(x, y, 0.3, 0, 7); g.lineWidth = 1.5 * px; g.stroke(); g.beginPath(); g.arc(x, y, 0.14, 0, 7); g.fillStyle = '#c8433a'; g.fill();
      } else {
        g.fillStyle = 'rgba(255,255,245,0.1)'; g.fillRect(cx - 5, cy - 5, 10, 5); // light on the north half
        if (b.look === 3) { // a ruin: the roof is holed and cracked
          for (const h of b.hexes) { if (r() < 0.25) continue; const x = hx(h) + (r() - 0.5) * 0.5, y = hy(h) + (r() - 0.5) * 0.5, n = 6; g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, rr = 0.16 + r() * 0.2; if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fillStyle = '#2f2b25'; g.fill(); g.strokeStyle = 'rgba(30,26,20,0.7)'; g.lineWidth = px; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 1.2, y + (r() - 0.5) * 1.2); g.stroke(); }
        } else if (b.look === 2) { // dark roof with a landing pad or a water tank
          const h = b.hexes[0], x = hx(h), y = hy(h);
          if (b.hexes.length > 1) { g.beginPath(); g.arc(x, y, 0.42, 0, 7); g.strokeStyle = 'rgba(240,225,150,0.8)'; g.lineWidth = 1.6 * px; g.stroke(); g.beginPath(); g.moveTo(x - 0.14, y - 0.18); g.lineTo(x - 0.14, y + 0.18); g.moveTo(x + 0.14, y - 0.18); g.lineTo(x + 0.14, y + 0.18); g.moveTo(x - 0.14, y); g.lineTo(x + 0.14, y); g.stroke(); }
          else { g.beginPath(); g.arc(x + 0.1, y - 0.05, 0.26, 0, 7); g.fillStyle = '#5d6062'; g.fill(); g.strokeStyle = '#2c2e30'; g.lineWidth = px; g.stroke(); }
          for (const h2 of b.hexes.slice(1)) { g.fillStyle = 'rgba(40,42,44,0.75)'; g.fillRect(hx(h2) - 0.3 + r() * 0.2, hy(h2) - 0.2 + r() * 0.2, 0.3, 0.22); }
        } else if (b.look === 1) { // glass roof lights in rows
          for (const h of b.hexes) for (let k = -1; k <= 1; k++) { g.fillStyle = 'rgba(150,190,205,0.6)'; g.fillRect(hx(h) - 0.36, hy(h) + k * 0.3 - 0.08, 0.72, 0.16); g.strokeStyle = 'rgba(40,40,36,0.45)'; g.lineWidth = px; g.strokeRect(hx(h) - 0.36, hy(h) + k * 0.3 - 0.08, 0.72, 0.16); }
        } else { // plain flat roof with plant on it
          for (const h of b.hexes) { g.fillStyle = 'rgba(50,45,38,0.7)'; g.fillRect(hx(h) - 0.4 + r() * 0.3, hy(h) - 0.35 + r() * 0.2, 0.2, 0.2); g.fillRect(hx(h) + r() * 0.2, hy(h) + r() * 0.2, 0.26, 0.18); g.beginPath(); g.arc(hx(h) + 0.25 - r() * 0.5, hy(h) + 0.3 - r() * 0.2, 0.08, 0, 7); g.fillStyle = 'rgba(225,225,215,0.7)'; g.fill(); }
        }
      }
      g.restore();
      outline(1.6 * px, '#3a342a');
      if (b.kind === 'block' && b.look !== 3) { g.save(); shape(0, 0); g.clip(); outline(5 * px, 'rgba(255,255,245,0.16)'); g.restore(); } // parapet
    }
    // storeys, as pips at the foot of the lowest hex
    const low = b.hexes.reduce((a, h) => (hy(h) > hy(a) || (hy(h) === hy(a) && hx(h) < hx(a)) ? h : a), b.hexes[0]);
    const pw = 0.1, x0 = hx(low) - (ht * (pw + 0.03) - 0.03) / 2, y0 = hy(low) + 0.6;
    for (let k = 0; k < ht; k++) { g.fillStyle = '#1f1c16'; g.fillRect(x0 + k * (pw + 0.03) - px, y0 - px, pw + 2 * px, pw + 2 * px); g.fillStyle = '#f1e9cf'; g.fillRect(x0 + k * (pw + 0.03), y0, pw, pw); }
  }

  function resize() {
    const r = cv.getBoundingClientRect(), dpr = DPR();
    cv.width = Math.max(320, Math.round(r.width * dpr)); cv.height = Math.round(cv.width / 1.732);
    clampCam();
  }
  window.addEventListener('resize', () => { if (mode !== 'company') resize(); });
  const ppu = () => cv.width / HP.MAPW * cam.z;
  function clampCam() {
    cam.z = Math.max(1, Math.min(6, cam.z));
    const hw = cv.width / ppu() / 2, hh = cv.height / ppu() / 2;
    cam.x = Math.max(hw, Math.min(HP.MAPW - hw, cam.x)); cam.y = Math.max(Math.min(hh, HP.MAPH / 2), Math.min(Math.max(HP.MAPH - hh, HP.MAPH / 2), cam.y));
  }
  function toMap(ev) { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return { x: cam.x + ((ev.clientX - r.left) * k - cv.width / 2) / ppu(), y: cam.y + ((ev.clientY - r.top) * k - cv.height / 2) / ppu() }; }
  function hexAt(p) {
    const r0 = Math.round((p.y - 1) / 1.5); let best = -1, bd = 1e9;
    for (let r = r0 - 1; r <= r0 + 1; r++) { if (r < 0 || r >= HP.ROWS) continue; const c0 = Math.round((p.x - HP.SQ3 / 2) / HP.SQ3 - 0.5 * (r & 1)); for (let c = c0 - 1; c <= c0 + 1; c++) { if (c < 0 || c >= HP.COLS) continue; const h = HP.idx(c, r), d = (hx(h) - p.x) ** 2 + (hy(h) - p.y) ** 2; if (d < bd) { bd = d; best = h; } } }
    return bd < 1.1 ? best : -1;
  }
  // pan, zoom, click
  let drag = null, hoverHex = -1;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; });
  cv.addEventListener('pointermove', e => {
    if (drag) {
      const r = cv.getBoundingClientRect(), k = cv.width / r.width / ppu();
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; setAuto(false); }
      if (drag.moved) { cam.x = drag.cx - dx * k; cam.y = drag.cy - dy * k; clampCam(); }
    }
    hoverHex = hexAt(toMap(e)); showHexInfo();
  });
  cv.addEventListener('pointerup', e => { const d = drag; drag = null; if (d && !d.moved) boardClick(hexAt(toMap(e))); });
  cv.addEventListener('pointerleave', () => { hoverHex = -1; showHexInfo(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = toMap(e); const z0 = cam.z; cam.z = Math.max(1, Math.min(6, cam.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); const k = 1 - z0 / cam.z; cam.x += (p.x - cam.x) * k; cam.y += (p.y - cam.y) * k; setAuto(false); clampCam(); }, { passive: false });
  $('#zIn').addEventListener('click', () => { cam.z *= 1.4; setAuto(false); clampCam(); });
  $('#zOut').addEventListener('click', () => { cam.z /= 1.4; setAuto(false); clampCam(); });
  $('#zFit').addEventListener('click', () => { cam.z = 1; cam.x = HP.MAPW / 2; cam.y = HP.MAPH / 2; setAuto(false); clampCam(); });
  mini.addEventListener('pointerdown', e => { const r = mini.getBoundingClientRect(); cam.x = (e.clientX - r.left) / r.width * HP.MAPW; cam.y = (e.clientY - r.top) / r.height * HP.MAPH; if (cam.z < 1.5) cam.z = 2.5; setAuto(false); clampCam(); });
  function setAuto(on) { cam.auto = on; $('#camBtn').classList.toggle('on', on); $('#camBtn').setAttribute('aria-pressed', String(on)); }
  $('#camBtn').addEventListener('click', () => setAuto(!cam.auto));
  function showHexInfo() {
    const el = $('#hexinfo'); if (hoverHex < 0 || !map) { el.textContent = ''; return; }
    const t = curTerr(hoverHex), st = t === T.BLDG && map.blds && map.bid ? map.blds[map.bid[hoverHex] - 1] : null;
    const b = t === T.BLDG ? `, ${map.bh[hoverHex]} storey${map.bh[hoverHex] > 1 ? 's' : ''}${st && st.hexes.length > 1 ? ', covers ' + st.hexes.length + ' hexes' : ''}${map.bh[hoverHex] <= 2 ? (map.bh[hoverHex] === 1 ? ' (heavy and assault mechs can walk through it)' : ' (assault mechs can walk through it)') : ''}` : '';
    const p = map.pois.find(q => q.hex === hoverHex);
    el.textContent = `${p ? p.name + ' · ' : ''}${TERR[t].name}${b} · height ${map.elev[hoverHex]}`;
  }
  const curTerr = h => (mode === 'replay' && R && P && R.fell && R.fell[h] >= 0 && P.t >= R.fell[h] ? T.RUBBLE : mode === 'replay' && R && R.burnt[h] >= 0 && P && P.t >= R.burnt[h] ? T.ASH : map.terr[h]);

  // ============================================================ deployment
  let sel = 0; // index of the mech being placed
  const myZones = () => (MS ? [{ name: 'Mission', hexes: MS.su.zone }] : map.zones[0]);
  const zoneOf = h => { const z = myZones().findIndex(z => z.hexes.includes(h)); return z; };
  const okGround = h => h >= 0 && map.terr[h] !== T.BLDG && map.terr[h] !== T.DEEP;
  const hasPod = p => spec(p).equip.includes('pod');
  // normal drops go in a zone; a pod can land in your half at the start, or anywhere later
  const canDrop = (h, p) => okGround(h) && (p && p.podDrop ? (p.delay > 0 || (h % HP.COLS) < HP.COLS / 2) : zoneOf(h) >= 0);
  function objValue(o) { return o.t === 'hunt' || o.t === 'secure' || o.t === 'raid' ? o.t : o.t === 'escort' ? 'escort:' + o.u : o.t + ':' + o.p; }
  function objOptions(i, cur) {
    const o = [];
    for (const p of map.pois) o.push([`take:${p.id}`, `Take ${p.name}`]);
    for (const p of map.pois) o.push([`defend:${p.id}`, `Defend ${p.name}`]);
    o.push(['hunt', 'Hunt the enemy']); o.push(['secure', 'Secure resources']);
    if ((map.neutrals || []).some(n => n.type === 'convoy')) o.push(['raid', 'Raid their convoy']);
    drop.forEach((q, j) => { if (j !== i) o.push([`escort:${j}`, `Escort ${q.pilot.callsign}`]); });
    return o.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('');
  }
  function enterField() {
    const seed = ensureMap();
    drop.forEach(p => { if (!hasPod(p)) { p.podDrop = false; p.delay = 0; } if (!canDrop(p.hex, p)) p.hex = -1; if (!p.obj || !p.obj.length) p.obj = [{ t: 'take', p: 'C' }, { t: 'hunt' }]; p.obj.forEach(o => { if (o.t === 'escort' && (o.u >= drop.length || o.u == null)) { o.t = 'hunt'; } }); });
    const taken = new Set(); drop.forEach(p => { if (p.hex >= 0) { if (taken.has(p.hex)) p.hex = -1; else taken.add(p.hex); } });
    if (drop.every(p => p.hex < 0)) HP.autoDeploy(map, 0, drop, seed ^ 5);
    mode = 'deploy'; R = null; P = null; $('#home').hidden = true;
    setSteps(SB ? 'season' : MS ? 'mission' : gBattle ? 'gauntlet' : 'skirmish', SB || MS || gBattle ? 1 : 2);
    $('#company').hidden = true; $('#field').hidden = false; $('#deployBar').hidden = false; $('#replayBar').hidden = true; $('#radio').hidden = true; $('#result').hidden = true;
    $('#mini').hidden = false; cv.classList.add('place');
    sel = Math.max(0, drop.findIndex(p => p.hex < 0));
    cam.z = 1; cam.x = HP.MAPW / 2; cam.y = HP.MAPH / 2; resize();
    $('#clock').textContent = 'Deployment';
    $('#wind').textContent = `${HP.WEATHER[map.weather].name} · ${HP.WIND_NAME[map.wind.str].toLowerCase()}${map.wind.str ? ', blowing ' + HP.DIR_NAME[map.wind.dir] : ''}`;
    { const wb = $('#wxBadge'); wb.className = 'wxbadge wx-' + map.weather; wb.title = HP.WEATHER[map.weather].text; wb.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${WX_ICON[map.weather]}</svg><div><b>${esc(HP.WEATHER[map.weather].name)}</b><span>${esc(WX_SHORT[map.weather])}</span></div>`; }
    $('#sideA').innerHTML = `<span style="color:${F[faction].color}">${sLab(0)}: ${esc(F[faction].short)}</span><small>${drop.length} mechs, ${HP.dropTons(drop)} t · drop zones in the west</small>`;
    $('#sideB').innerHTML = `<span style="color:${oppColour()}">${sLab(1)}: ${esc(F[oppFaction].short)}</span><small>${hideOpp && !MS ? '' : oppDrop.length + ' mechs, '}${SB && SB.online && !SB.opened ? 'defence revealed at launch' : HP.dropTons(oppDrop) + ' t'} · drops in the east</small>`;
    $('#pois').innerHTML = map.pois.map(p => `<span title="${esc(p.name)}">${p.id}</span>`).join('');
    renderDeploy(); save();
    window.scrollTo({ top: 0 });
  }
  function renderDeploy() {
    $('#panelA').innerHTML = '<h3>Drop points and objectives</h3>' + drop.map((p, i) => {
      const z = p.hex >= 0 ? zoneOf(p.hex) : -1;
      const pod = hasPod(p), pv = p.podDrop ? 'p' + (p.delay || 0) : 'n';
      const where = p.hex < 0 ? (p.podDrop ? (p.delay ? 'Not placed: click any open hex' : 'Not placed: click any open hex in the western half') : 'Not placed: click a hex in a drop zone') : p.podDrop ? `Drop pod, ${p.delay ? p.delay + ' seconds in' : 'at the start'}` : myZones()[z].name + ' zone';
      return `<div class="dr${i === sel ? ' sel' : ''}" data-u="${i}"><div><b>${esc(p.pilot.callsign)}</b> ${esc(spec(p).name)}, ${CH[p.design].tons} t</div>
        <div class="where${p.hex < 0 ? ' no' : ''}">${where}</div>
        ${pod ? `<label>Drop<select data-u="${i}" data-pod="1"><option value="n"${pv === 'n' ? ' selected' : ''}>In a drop zone</option><option value="p0"${pv === 'p0' ? ' selected' : ''}>Pod: forward, at the start</option><option value="p30"${pv === 'p30' ? ' selected' : ''}>Pod: anywhere, 30 s in</option><option value="p60"${pv === 'p60' ? ' selected' : ''}>Pod: anywhere, 60 s in</option></select></label>` : ''}
        <label>First<select data-u="${i}" data-o="0">${objOptions(i, objValue(p.obj[0]))}</select></label>
        <label>Then<select data-u="${i}" data-o="1">${objOptions(i, objValue(p.obj[1] || { t: 'hunt' }))}</select></label></div>`;
    }).join('');
    $('#panelB').innerHTML = `<h3>Map key</h3><div class="key">
      <div><i style="background:#8aa05f"></i><span>Open ground. Numbers are height.</span></div>
      <div><i style="background:#cbb98f"></i><span>Road: fast</span></div>
      <div><i style="background:#4b7a3c"></i><span>Light woods: cover, slows, burns</span></div>
      <div><i style="background:#2f5a2c"></i><span>Heavy woods: blocks sight, burns</span></div>
      <div><i style="background:#8d8c84"></i><span>Rocks: slow; hides legs</span></div>
      <div><i style="background:#6ea4b8"></i><span>Shallow water: cools</span></div>
      <div><i style="background:#3c7191"></i><span>Deep water: no light mechs</span></div>
      <div><i style="background:#5f7048"></i><span>Marsh: slow, slower the heavier the mech; no tanks</span></div>
      <div><i style="background:#a59a86"></i><span>Building: blocks movement and sight. Pips are storeys. It can be shot down, and big mechs walk through low ones.</span></div>
      <div><i style="background:#807a6e"></i><span>Rubble: slow; hides legs</span></div></div>
      ${(map.neutrals || []).some(n => n.type === 'convoy') ? `<h3>Convoys</h3><div class="key"><span>At 0:45 three supply trucks leave each refinery, drive round by the relay and on to that side's depot. Each truck that arrives pays ${HP.CONVOY.pay} points to whoever holds the depot then. A mech told to raid their convoy waits at the relay and runs the trucks down; each one destroyed costs you ${HP.CONVOY.fine} points and leaves a crate to salvage.</span></div>` : ''}
      <h3>Points</h3><div class="key">${map.pois.map(p => `<div><i style="background:#ece7d8;color:#111;font:600 11px/14px Barlow;text-align:center">${p.id}</i><span>${esc(p.name)}${p.kind === 'refinery' ? ': 2 points a second' : p.kind === 'depot' ? ': repairs holders' : ': reveals enemies nearby'}</span></div>`).join('')}</div>
      <h3>Weather</h3><div class="key"><span>${HP.WEATHER[map.weather].name}. ${HP.WEATHER[map.weather].text}</span></div>
      <h3>Wind</h3><div class="key"><span>${HP.WIND_NAME[map.wind.str]}${map.wind.str ? ', blowing ' + HP.DIR_NAME[map.wind.dir] + '. Smoke and fire drift that way; drops may scatter.' : '. Smoke hangs where it lands.'}</span></div>`;
    const left = drop.filter(p => p.hex < 0).length;
    $('#backCompany').textContent = gBattle ? 'Back to headquarters' : 'Change company';
    $('#deployMsg').textContent = left ? `${left} mech${left > 1 ? 's' : ''} still to place. Pick a mech on the left, then click a hex in a drop zone (a pod can go further).` : 'All placed. Click a mech then a hex to move it, or launch.';
    $('#launch').disabled = left > 0;
    $('#autoDeploy').hidden = $('#clearDeploy').hidden = !!MS;
    if (MS) missionPanel();
  }
  $('#panelA').addEventListener('click', e => { const lb = e.target.closest('[data-mlab]'); if (lb && MS && mode === 'deploy') { const q = drop[+lb.dataset.mlab]; unlockAudio(); S.click(); openLab(clone(q.build || HP.stockBuild(q.design)), null); lab.lock = true; lab.label = 'Fit this build'; lab.onSave = nb => { nb.custom = true; q.build = nb; if (q.ability === 'dfa' && !nb.jump) q.ability = 'alpha'; renderDeploy(); }; renderLab(); return; } if (mode !== 'deploy') { const c = e.target.closest('[data-cu]'); if (c) focusUnit(+c.dataset.cu); return; } if (e.target.tagName === 'SELECT' || e.target.tagName === 'OPTION') return; const d = e.target.closest('[data-u]'); if (!d) return; sel = +d.dataset.u; S.click(); renderDeploy(); });
  $('#panelB').addEventListener('click', e => { const c = e.target.closest('[data-cu]'); if (c) focusUnit(+c.dataset.cu); });
  $('#panelA').addEventListener('change', e => {
    const s = e.target; if (s.tagName !== 'SELECT' || mode !== 'deploy') return;
    if (s.id === 'mShip') { ship = s.value; S.click(); return; }
    if (s.dataset.mr) { const q = drop[+s.dataset.mi], r = +s.dataset.mr; while (q.rules.length <= r) q.rules.push({}); q.rules[r][s.dataset.mp] = s.value || undefined; sel = +s.dataset.mi; S.click(); return; }
    if (s.dataset.mk) { drop[+s.dataset.mi][s.dataset.mk] = s.value; sel = +s.dataset.mi; S.click(); renderDeploy(); return; }
    if (s.dataset.pod) { const q = drop[+s.dataset.u]; q.podDrop = s.value !== 'n'; q.delay = q.podDrop ? +s.value.slice(1) : 0; if (!canDrop(q.hex, q)) q.hex = -1; sel = +s.dataset.u; S.click(); save(); renderDeploy(); return; }
    const p = drop[+s.dataset.u], k = +s.dataset.o, [t, v] = s.value.split(':');
    while (p.obj.length <= k) p.obj.push({ t: 'hunt' });
    p.obj[k] = t === 'hunt' || t === 'secure' || t === 'raid' ? { t } : t === 'escort' ? { t, u: +v } : { t, p: v };
    sel = +s.dataset.u; S.click(); save(); renderDeploy();
  });
  function boardClick(h) {
    if (mode !== 'deploy' || h < 0) return;
    const at = drop.findIndex(p => p.hex === h);
    if (at >= 0) { sel = at; S.click(); renderDeploy(); return; }
    if (!drop[sel]) return;
    if (!canDrop(h, drop[sel])) { S.deny(); return; }
    drop[sel].hex = h; S.select();
    const next = drop.findIndex(p => p.hex < 0); if (next >= 0) sel = next;
    save(); renderDeploy();
  }
  $('#autoDeploy').addEventListener('click', () => { S.click(); drop.forEach(p => { p.podDrop = false; p.delay = 0; }); HP.autoDeploy(map, 0, drop, rnd()); save(); renderDeploy(); });
  $('#clearDeploy').addEventListener('click', () => { S.click(); drop.forEach(p => { p.hex = -1; }); sel = 0; save(); renderDeploy(); });
  $('#backCompany').addEventListener('click', toCompany);
  function toCompany() { S.click(); if (SB) { toSeason(); return; } if (MS) { toWorld(); return; } if (gBattle || mode === 'hq') { toHQ(); return; } mode = 'company'; if (P) P.playing = false; $('#field').hidden = true; $('#company').hidden = false; A.music.setLevel(0); A.wind(0); A.rain(0); renderAll(); }
  $('#toField').addEventListener('click', () => { unlockAudio(); S.select(); enterField(); });
  $('#launch').addEventListener('click', launch);

  // ============================================================ replay
  let R = null, P = null;
  const fr = (t, i, k) => R.frames[(t * R.N + i) * R.S + k];
  function lerpAng(a, b, k) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; }
  function stateAt(i, t) {
    const tk = Math.max(0, Math.min(R.ticks, t / R.DT)), t0 = Math.floor(tk), t1 = Math.min(R.ticks, t0 + 1), k = tk - t0;
    return { x: fr(t0, i, 0) + (fr(t1, i, 0) - fr(t0, i, 0)) * k, y: fr(t0, i, 1) + (fr(t1, i, 1) - fr(t0, i, 1)) * k, a: lerpAng(HP.DIR_ANG[fr(t0, i, 2)], HP.DIR_ANG[fr(t1, i, 2)], k), heat: fr(t0, i, 3), fl: fr(t0, i, 4), mv: fr(t0, i, 5), tick: t0 };
  }
  const hpAt = (i, tick) => { const o = (tick * R.N + i) * R.S + 6; return R.frames.subarray(o, o + 8); };
  function launch() {
    unlockAudio();
    if (SB && SB.online && !SB.opened) { oOpen(); return; }
    const seed = ensureMap();
    const od = MS || SB ? clone(oppDrop) : HP.autoDeploy(map, 1, JSON.parse(JSON.stringify(oppDrop)), seed ^ 9);
    if (MS) { MS.tips = new Set(); $('#tip').hidden = true; }
    const oq = HP.autoReq(seed ^ 9, map.garrison);
    R = HP.simulate({ seed, map, scoreWin: MS ? (MS.m.scoreWin || 99999) : undefined, playOut: MS ? MS.m.playOut : undefined, maxTime: MS ? MS.m.maxTime : undefined, goal: MS ? MS.m.goal : undefined, foundryAlly: SB ? SB.input.foundryAlly : undefined, sides: [{ faction, drop: JSON.parse(JSON.stringify(drop)), bribe: SB ? 0 : bribe, ship: SB ? 'small' : ship }, { faction: oppFaction, drop: od, bribe: SB ? 0 : oq.bribe, ship: SB ? 'small' : oq.ship }] });
    const NCOL = { 2: '#b7b3c4', 3: '#b9722d', 4: '#d8cf9f', 5: '#e4dcc2' }; // the Foundry, Scrappers, the garrison
    R.col = R.units.map(u => (u.side === 0 ? F[faction].color : u.side === 1 ? oppColour() : NCOL[u.side]));
    R.resT = []; (map.resources || []).forEach(x => { R.resT[x.id] = { kind: x.kind, name: x.name, value: x.value, wt: x.wt, hex: x.hex, t0: 0, ev: [] }; });
    for (const e of R.events) { if (e.type === 'res') R.resT[e.res] = { kind: e.kind, name: e.name, value: e.value, wt: e.wt, hex: e.hex, t0: e.tick * R.DT, ev: [] }; else if (e.res != null && R.resT[e.res]) R.resT[e.res].ev.push(e); }
    R.dist = R.units.map((u, i) => { const a = new Float32Array(R.ticks + 1); for (let t = 1; t <= R.ticks; t++) a[t] = a[t - 1] + Math.hypot(fr(t, i, 0) - fr(t - 1, i, 0), fr(t, i, 1) - fr(t - 1, i, 1)); return a; });
    R.byTick = Array.from({ length: R.ticks + 1 }, () => []);
    for (const e of R.events) if (e.tick <= R.ticks) R.byTick[e.tick].push(e);
    R.fires = []; R.burnt = new Float32Array(HP.NH).fill(-1); const open = {};
    for (const e of R.events) { if (e.type === 'ignite') { open[e.hex] = { hex: e.hex, t0: e.tick * R.DT, t1: 1e9 }; R.fires.push(open[e.hex]); } else if (e.type === 'burnout' && open[e.hex]) { open[e.hex].t1 = e.tick * R.DT; R.burnt[e.hex] = e.tick * R.DT; } }
    R.falls = []; R.fell = new Float32Array(HP.NH).fill(-1);
    for (const e of R.events) if (e.type === 'collapse' && map.blds && map.blds[e.b]) { R.falls.push({ t: e.tick * R.DT, hexes: map.blds[e.b].hexes }); for (const h of map.blds[e.b].hexes) R.fell[h] = e.tick * R.DT; }
    R.caps = R.events.filter(e => e.type === 'capture');
    if (gBattle && !gBattle.fought) gResolve();
    if (SB && !SB.fought) sResolve(od);
    $('#backDeploy').hidden = !!gBattle || !!SB;
    R.contacts = []; let lastFire = -999;
    for (const e of R.events) if (e.type === 'fire' && e.t >= 0) { if (e.tick - lastFire > 40) R.contacts.push(e.tick); lastFire = e.tick; }
    R.firstDown = Math.min(...R.units.filter(u => u.kind === 'mech' && u.downTick >= 0).map(u => u.downTick), 1e9);
    mode = 'replay'; setSteps(SB ? 'season' : MS ? 'mission' : gBattle ? 'gauntlet' : 'skirmish', SB || MS || gBattle ? 2 : 3);
    $('#deployBar').hidden = true; $('#replayBar').hidden = false; $('#radio').hidden = false; $('#result').hidden = true; cv.classList.remove('place');
    const head = side => { const f = side === 0 ? F[faction] : F[oppFaction], c = side === 0 ? F[faction].color : oppColour(); return `<span style="color:${c}">${sLab(side)}: ${esc(f.short)} <span id="sc${side}">0</span></span><div class="sbar" style="--c:${c}"><i id="sb${side}"></i></div>`; };
    $('#sideA').innerHTML = head(0); $('#sideB').innerHTML = head(1);
    buildCards();
    $('#scrub').max = R.ticks;
    P = { t: 0, speed: P ? P.speed : 1, playing: true, last: 0, fx: [], parts: [], shake: 0, ended: false, prevT: 0, lv: 1, strideN: R.units.map(() => 0), stamps: [], crack: 0, act: [] };
    setAuto(true); rebuildRadio(0);
    A.music.setTheme(faction); A.music.setLevel(1); A.wind(map.wind.str); A.rain(map.weather === 'rain' || map.weather === 'storm' ? 1 : 0); S.deploy();
    $('#playBtn').textContent = 'Pause';
  }
  function buildCards() {
    for (const side of [0, 1]) $(side === 0 ? '#panelA' : '#panelB').innerHTML = R.units.filter(u => u.side === side && u.kind === 'mech').map(u =>
      `<button class="uc" id="uc${u.id}" data-cu="${u.id}" style="--c:${R.col[u.id]}"><canvas width="80" height="92"></canvas><span><b>${esc(u.pilot.callsign)}</b><span class="ds">${esc(u.name)}</span><span class="hb"><i></i></span><span class="stt"></span><span class="ter"></span></span></button>`).join('');
  }
  const DOLL = { H: [31, 2, 18, 14], LT: [14, 18, 17, 30], CT: [32, 18, 16, 35], RT: [49, 18, 17, 30], LA: [2, 20, 11, 30], RA: [67, 20, 11, 30], LL: [19, 55, 18, 35], RL: [43, 55, 18, 35] };
  function updateCards(tick) {
    for (const u of R.units) {
      if (u.kind !== 'mech') continue; const el = document.getElementById('uc' + u.id); if (!el) continue;
      const hp = hpAt(u.id, tick), fl = fr(tick, u.id, 4), heat = fr(tick, u.id, 3), c = el.querySelector('canvas').getContext('2d');
      c.clearRect(0, 0, 80, 92);
      for (const [k, [x, y, w, h]] of Object.entries(DOLL)) { const f = hp[LIDX[k]] / u.hpMax[LIDX[k]]; c.fillStyle = hpCol(f); c.globalAlpha = f <= 0 ? 0.6 : 0.9; c.fillRect(x, y, w, h); c.globalAlpha = 1; }
      if (u.rearMax) [['LT', 0 + 1], ['CT', 0], ['RT', 2]].forEach(([k, j]) => { const [x, y, w, h] = DOLL[k], f = fr(tick, u.id, 16 + j) / u.rearMax[j]; c.fillStyle = '#14160f'; c.fillRect(x, y + h - 6, w, 6); c.fillStyle = hpCol(f); c.globalAlpha = f <= 0 ? 0.35 : 1; c.fillRect(x + 1, y + h - 5, Math.max(0, (w - 2) * (f <= 0 ? 1 : f)), 4); c.globalAlpha = 1; }); // rear plates: a strip along the bottom of each torso section
      const alive = fl & 1; el.classList.toggle('down', !alive && !(fl & 128));
      el.querySelector('.hb i').style.width = Math.min(100, heat / u.thr * 100) + '%';
      let s = 'Ready', col = 'var(--ok)';
      if (fl & 128) { s = 'Pod inbound'; col = 'var(--warn)'; } else if (!alive) { s = 'Destroyed'; col = 'var(--dim)'; } else if (fl & 2) { s = 'Shut down'; col = 'var(--bad)'; } else if (fl & 4) { s = 'Jumping'; col = 'var(--warn)'; } else if (fl & 8) { s = 'Braced'; col = 'var(--warn)'; } else if (heat > 0.7 * u.thr) { s = 'Running hot'; col = 'var(--warn)'; } else if (fr(tick, u.id, 5)) s = 'Moving';
      const stt = el.querySelector('.stt'); if (stt.textContent !== s) { stt.textContent = s; stt.style.color = col; }
      if (alive) { const th = hexAt({ x: fr(tick, u.id, 0), y: fr(tick, u.id, 1) }), tx = th >= 0 ? `${TERR[curTerr(th)].name}, height ${map.elev[th]}` : ''; const te = el.querySelector('.ter'); if (te.textContent !== tx) te.textContent = tx; } else el.querySelector('.ter').textContent = '';
    }
  }
  function focusUnit(i) { if (!R) return; const s = stateAt(i, P.t); cam.x = s.x; cam.y = s.y; if (cam.z < 2.5) cam.z = 3; setAuto(false); clampCam(); }

  // ---- effects
  const pan = x => { const sx = (x - cam.x) * ppu() / (cv.width / 2); return Math.max(-1, Math.min(1, sx)); };
  const onScreen = (x, y) => Math.abs((x - cam.x) * ppu()) < cv.width * 0.65 && Math.abs((y - cam.y) * ppu()) < cv.height * 0.65;
  function muzzle(i, loc, t) {
    const s = stateAt(i, t), u = R.units[i], sp2 = u.spec ? SHAPE[u.spec.cls] : null, sz = sp2 ? VSIZE[u.spec.cls] : u.size * 1.6;
    const ay = sp2 ? sp2.W / 2 + sp2.aw * 0.5 : 0.75, ty = sp2 ? sp2.W * 0.33 : 0.36;
    const off = { LA: [0.85, -ay], RA: [0.85, ay], LT: [0.45, -ty], RT: [0.45, ty], CT: [0.6, 0], H: [0.5, 0] }[loc] || [0.5, 0];
    const fx = Math.cos(s.a), fy = Math.sin(s.a);
    return { x: s.x + (fx * off[0] - fy * off[1]) * sz, y: s.y + (fy * off[0] + fx * off[1]) * sz };
  }
  function spark(x, y, n, col, sp, life) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = (0.3 + Math.random()) * (sp || 5); P.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: (life || 0.35) * (0.5 + Math.random()), age: 0, k: 'spark', c: col || '#ffd27a', s: 1.4 }); } }
  function puff(x, y, n, s, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = Math.random() * 0.7; P.parts.push({ x: x + Math.cos(a) * 0.2, y: y + Math.sin(a) * 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.2, life: 1.6 + Math.random() * 1.6, age: 0, k: 'smoke', s: s || 0.3, c: col || '40,40,36' }); } }
  function boom(x, y, size, t) { P.fx.push({ k: 'boom', x, y, r: size, t0: t, dur: 0.9 }); spark(x, y, 18, '#ffcf6b', 7 + size * 4, 0.6); puff(x, y, 8, 0.35 + size * 0.3); P.shake = Math.min(0.5, P.shake + size * 0.25); }
  function spawn(e, live) {
    if (MS && live) missionTip(e);
    const t = e.tick * R.DT, u = e.u != null ? R.units[e.u] : null, s = u ? stateAt(e.u, t) : null;
    const ex = e.hex != null ? hx(e.hex) : s ? s.x : 0, ey = e.hex != null ? hy(e.hex) : s ? s.y : 0;
    const snd = live && onScreen(ex, ey), p = pan(ex);
    if (u && (e.type === 'fire' || e.type === 'hit' || e.type === 'down')) P.act.push({ x: ex, y: ey, t });
    switch (e.type) {
      case 'fire': {
        const W_ = WPN[e.w];
        if (snd) {
          if (W_.kind === 'beam') { if (e.w === 'dzap') S.drone(p); else S.laser(p, W_.heavy, e.w === 'needle' ? 1.5 : e.w === 'mlaser' ? 0.7 : 1); }
          else if (W_.kind === 'arc') S.arc(p); else if (W_.kind === 'bullet') S.gun(p, W_.heavy || e.w === 'tankgun', W_.n, (W_.gap || 0.07) / Math.max(1, P.speed));
          else if (W_.kind === 'rail') S.rail(p); else if (W_.kind === 'missile') S.missiles(p, W_.n, e.w === 'lrm'); else if (W_.kind === 'flame') S.flame(p); else if (W_.kind === 'melee') S.melee(p); else if (W_.kind === 'smoke') S.mortar(p);
        }
        for (const sh of e.shots) P.fx.push({ k: W_.kind, w: e.w, src: e.u, tgt: e.t, thex: e.thex, loc: e.loc, ox: sh.ox, oy: sh.oy, hit: sh.hit, ams: sh.ams || (e.ams && !sh.hit && Math.random() < 0.5), t0: t + sh.delay, travel: sh.travel, dur: W_.kind === 'beam' ? (W_.heavy ? 0.3 : 0.18) : W_.kind === 'arc' ? 0.3 : W_.kind === 'flame' ? 0.6 : W_.kind === 'melee' ? 0.35 : sh.travel + 0.05, seed: Math.random() * 1000, arcing: W_.arcing });
        if (onScreen(ex, ey) && (W_.kind === 'rail' || W_.heavy)) P.shake = Math.min(0.3, P.shake + 0.05);
        break;
      }
      case 'charge': if (snd) S.railCharge(p); P.fx.push({ k: 'charge', src: e.u, loc: e.loc, t0: t, dur: 0.75 }); break;
      case 'hit': if (snd && (e.dmg >= 4 || Math.random() < 0.25)) S.impact(p, e.dmg >= 8); spark(ex + (Math.random() - 0.5) * 0.5, ey + (Math.random() - 0.5) * 0.5, e.dmg >= 8 ? 7 : 3, e.rear ? '#ff7a50' : '#ffe1a0', 5, 0.3); break;
      case 'loc': if (snd) S.crunch(p); spark(ex, ey, 14, '#ffb25a', 7, 0.5); puff(ex, ey, 3, 0.3); P.fx.push({ k: 'pop', x: ex, y: ey, t0: t, dur: 0.4, r: 0.6 }); break;
      case 'down': if (live) { if (onScreen(ex, ey)) S.explosion(p, 18); else S.explosion(p, 6); } boom(ex, ey, e.size * 2, t); P.stamps.push({ x: ex, y: ey, r: 1.1 }); if (live && P.lv < 2 && u.kind === 'mech') { P.lv = 2; A.music.setLevel(2); } break;
      case 'eject': if (snd) S.eject(p); P.fx.push({ k: 'pod', x: ex, y: ey, dx: e.dx, dy: e.dy, t0: t, dur: 2.5 }); break;
      case 'shutdown': if (snd) { S.powerDown(p); if (u.side === 0) S.alarm(); } puff(ex, ey, 8, 0.3, '200,200,195'); P.fx.push({ k: 'label', u: e.u, text: 'SHUTDOWN', t0: t, dur: 1.6, col: '#ffb09a' }); break;
      case 'restart': if (snd) S.powerUp(p); break;
      case 'cookoff': if (snd) S.cookoff(p); for (let i = 0; i < 4; i++) P.fx.push({ k: 'boom', x: ex + (Math.random() - 0.5) * 0.7, y: ey + (Math.random() - 0.5) * 0.7, r: 0.5, t0: t + i * 0.08, dur: 0.5 }); spark(ex, ey, 26, '#ffd27a', 9, 0.7); break;
      case 'jump': if (snd) S.jets(p); puff(hx(e.from), hy(e.from), 8, 0.3, '200,200,195'); break;
      case 'land': if (snd) S.land(p, 18); P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 0.5, r: 1.6 }); P.shake = Math.min(0.4, P.shake + 0.12); break;
      case 'artWarn': if (snd) S.whistle(p); P.fx.push({ k: 'warn', x: ex, y: ey, r: 2.6, t0: t, dur: 2.6 }); break;
      case 'artHit': if (live) S.explosion(p, onScreen(ex, ey) ? 16 : 5); boom(ex, ey, 1.2, t); P.stamps.push({ x: ex, y: ey, r: 1.2 }); break;
      case 'smokeburst': if (snd) S.puff(p); P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 0.7, r: 2.2 }); puff(ex, ey, 14, 0.5, '215,215,208'); break;
      case 'ignite': if (snd) S.crackle(p); spark(ex, ey, 6, '#ffb040', 3, 0.5); break;
      case 'capture': if (live) S.capture(e.owner === 0); { const q = map.pois.find(z => z.id === e.poi); P.fx.push({ k: 'ring', x: hx(q.hex), y: hy(q.hex), t0: t, dur: 1.2, r: 4, col: e.owner < 0 ? '#ece7d8' : e.owner === 0 ? F[faction].color : oppColour() }); } break;
      case 'radio': addRadio(e); if (live && e.side === 0) S.radio(0); break;
      case 'collapse': { const bb = map.blds && map.blds[e.b]; if (bb) { for (const h of bb.hexes) { puff(hx(h), hy(h), 12, 0.55, '176,166,150'); spark(hx(h), hy(h), 8, '#d8cdb8', 4, 0.6); } if (live) S.explosion(p, onScreen(ex, ey) ? 14 : 4); if (snd) S.crunch(p); if (onScreen(ex, ey)) P.shake = Math.min(0.5, P.shake + 0.1 * bb.ht); P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 0.8, r: 1.4 + 0.4 * bb.hexes.length }); } break; }
      case 'deliver': { const dc = e.side === 0 ? F[faction].color : e.side === 1 ? oppColour() : '#ece7d8'; P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 1.0, r: 2.2, col: dc }); if (e.side >= 0) P.fx.push({ k: 'float', x: ex, y: ey, text: '+' + e.n + ' supplies', t0: t, dur: 2.2, col: dc }); if (live && e.side >= 0) S.capture(e.side === 0); break; }
      case 'fine': P.fx.push({ k: 'float', x: ex, y: ey, text: '−' + e.n + ' fired on civilians', t0: t, dur: 3.2, col: '#ff9a80' }); break;
      case 'ram': P.fx.push({ k: 'label', u: e.u, text: 'SMASHED THROUGH', t0: t, dur: 1.4, col: '#e8dcc0' }); break;
      case 'shock': P.fx.push({ k: 'label', u: e.u, text: 'FRAME WRENCHED', t0: t, dur: 1.2, col: '#ffb080' }); break;
      case 'rearbreach': if (snd) S.impact(p, true); P.fx.push({ k: 'label', u: e.u, text: 'REAR PLATE GONE', t0: t, dur: 1.4, col: '#ff9a70' }); break;
      case 'jury': if (snd) S.weld(p); spark(ex, ey, 16, '#9ff6ff', 4, 0.6); P.fx.push({ k: 'label', u: e.u, text: 'PATCH HELD', t0: t, dur: 1.4, col: '#ffe9b0' }); break;
      case 'ability': if (snd) S.ability(p); P.fx.push({ k: 'label', u: e.u, text: HP.ABILITIES[e.a].name.toUpperCase(), t0: t, dur: 1.5, col: '#fff2a8' }); break;
      case 'podland': if (live) S.explosion(p, onScreen(ex, ey) ? 14 : 5); boom(ex, ey, 1.0, t); P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 0.8, r: 3 }); P.fx.push({ k: 'label', u: e.u, text: 'DROP POD', t0: t, dur: 2.2, col: '#ffffff' }); P.stamps.push({ x: ex, y: ey, r: 1.0 }); break;
      case 'shield': if (snd && Math.random() < 0.4) S.drone(p); P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 0.3, r: 1.2, col: '#8fd0ff' }); break;
      case 'lucky': if (snd) S.ability(p); P.fx.push({ k: 'label', u: e.u, text: 'LUCKY', t0: t, dur: 1.8, col: '#b8ff9a' }); break;
      case 'tag': { const x = R.resT[e.res]; if (live && e.side === 0) S.capture(true); P.fx.push({ k: 'ring', x: hx(x.hex), y: hy(x.hex), t0: t, dur: 0.9, r: 1.8, col: e.side === 0 ? F[faction].color : oppColour() }); break; }
      case 'load': if (snd) S.weld(p); P.fx.push({ k: 'label', u: e.u, text: 'CARGO LOADED', t0: t, dur: 1.8, col: '#ffe9b0' }); break;
      case 'bank': if (live) S.capture(e.side === 0); P.fx.push({ k: 'label', u: e.u, text: 'CARGO BANKED', t0: t, dur: 2.2, col: '#b8ff9a' }); break;
      case 'stolen': P.fx.push({ k: 'label', u: e.u, text: 'STOLEN', t0: t, dur: 2, col: '#ffb07a' }); break;
      case 'arrive': P.fx.push({ k: 'label', u: e.u, text: 'SCRAPPERS', t0: t, dur: 3, col: '#ffb07a' }); P.fx.push({ k: 'ring', x: ex, y: ey, t0: t, dur: 1.2, r: 3, col: '#b9722d' }); break;
      case 'leave': break;
      case 'garrison': if (live && e.k === 'angry') S.alarm(); break;
      case 'slip': P.fx.push({ k: 'label', u: e.u, text: 'SLIPPED', t0: t, dur: 1.4, col: '#e8f2ff' }); break;
      case 'lightning': if (live) S.thunder(p); P.flash = 0.75; P.fx.push({ k: 'bolt', x: ex, y: ey, t0: t, dur: 0.28, seed: Math.random() * 99 }); if (e.u != null) { spark(ex, ey, 24, '#dff1ff', 9, 0.5); P.fx.push({ k: 'label', u: e.u, text: 'LIGHTNING', t0: t, dur: 1.6, col: '#dff1ff' }); } break;
      case 'scatter': P.fx.push({ k: 'label', u: e.u, text: 'DROP SCATTERED', t0: t, dur: 2.5, col: '#ffe9b0' }); break;
    }
  }
  const radioLog = [];
  const fmt = t => { const s = Math.floor(t); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function drawRadio() { $('#radio').innerHTML = radioLog.map(e => `<li style="--c:${R.col[e.u]}"><span class="tm">${fmt(e.tick * R.DT)}</span><span class="who">${esc(e.who)}</span><span>${esc(e.text)}</span></li>`).join(''); }
  function addRadio(e) { radioLog.push(e); if (radioLog.length > 6) radioLog.shift(); drawRadio(); }
  function rebuildRadio(tick) { radioLog.length = 0; for (const e of R.events) if (e.type === 'radio' && e.tick <= tick) { radioLog.push(e); if (radioLog.length > 6) radioLog.shift(); } drawRadio(); }

  function seek(t) {
    if (!R) return;
    P.t = Math.max(0, Math.min(R.ticks * R.DT, t)); P.fx = []; P.parts = []; P.shake = 0; P.prevT = P.t; P.last = Math.floor(P.t / R.DT); P.act = [];
    P.stamps = []; for (const e of R.events) if (e.tick <= P.last && (e.type === 'down' || e.type === 'artHit')) P.stamps.push({ x: hx(e.hex), y: hy(e.hex), r: 1.1 });
    P.strideN = R.units.map((u, i) => Math.floor(R.dist[i][P.last] / 0.9));
    rebuildRadio(P.last);
    if (P.t < R.ticks * R.DT) { P.ended = false; $('#result').hidden = true; }
    P.lv = P.last >= R.firstDown ? 2 : 1; A.music.setLevel(P.lv);
  }
  function setPlaying(on) { P.playing = on; $('#playBtn').textContent = on ? 'Pause' : 'Play'; }
  $('#playBtn').addEventListener('click', () => { if (!P) return; S.click(); if (P.ended) { seek(0); setPlaying(true); return; } setPlaying(!P.playing); });
  $('#restartBtn').addEventListener('click', () => { S.click(); seek(0); setPlaying(true); });
  document.querySelector('.speeds').addEventListener('click', e => { const b = e.target.closest('[data-sp]'); if (!b || !P) return; S.click(); P.speed = +b.dataset.sp; document.querySelectorAll('.speeds button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#nextBtn').addEventListener('click', () => { if (!P) return; S.click(); const n = R.contacts.find(c => c * R.DT > P.t + 1.5); seek(n != null ? Math.max(0, n * R.DT - 1.5) : R.ticks * R.DT - 3); setPlaying(true); setAuto(true); });
  $('#scrub').addEventListener('input', e => seek(+e.target.value * R.DT));
  $('#backDeploy').addEventListener('click', () => { S.click(); A.music.setLevel(0); A.wind(0); enterField(); });
  document.addEventListener('keydown', e => {
    if (mode !== 'replay' || !P || (e.target.tagName === 'INPUT' && e.target.type !== 'range') || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); if (P.ended) { seek(0); setPlaying(true); } else setPlaying(!P.playing); }
    if (e.code === 'ArrowRight') { e.preventDefault(); seek(P.t + 10); }
    if (e.code === 'ArrowLeft') { e.preventDefault(); seek(P.t - 10); }
  });
  function haulHtml() {
    const h = R.haul[0], o = R.haul[1], items = h.bankedList.map(x => `${esc(x.name)} (${x.value}, carried out)`).concat(h.lifted.map(x => `${esc(x.name)} (${x.value})`));
    const g = R.garrison ? (R.garrison.deal ? `The garrison ${R.garrison.deal.level === 'ally' ? 'fought for' : 'gave safe passage to'} ${R.garrison.deal.side === 0 ? 'you' : 'the opposition'}.` : 'Nobody won the garrison over.') : '';
    return `<p class="haul"><b>Salvage: ${h.value} credits.</b> ${items.length ? items.join(', ') + '.' : 'Nothing recovered.'} ${h.missed.length ? `Left behind for lack of space (${h.used} of ${h.cap} t used): ${h.missed.map(x => esc(x.name)).join(', ')}.` : ''} The opposition took ${o.value}. ${g}</p>`;
  }
  function showResult() {
    if (MS) { missionResult(); return; }
    if (SB) { seasonResult(); return; }
    setSteps(gBattle ? 'gauntlet' : 'skirmish', gBattle ? 3 : 4);
    const res = R.result, won = res.winner === 0, draw = res.winner < 0;
    const why = res.reason === 'destroyed' ? (won ? 'Every enemy mech is down.' : draw ? 'Both sides were wiped out.' : 'Your drop was destroyed.') : res.reason === 'points' ? `${won ? 'You' : 'They'} reached ${R.scoreWin} points.` : 'Time ran out.';
    const mechs = R.units.filter(u => u.kind === 'mech' && u.side < 2);
    const mvp = mechs.slice().sort((a, b) => (b.stats.dealt + b.stats.kills * 60 + b.stats.caps * 80) - (a.stats.dealt + a.stats.kills * 60 + a.stats.caps * 80))[0];
    const rows = mechs.map(u => `<tr><td style="color:${R.col[u.id]}">${esc(u.pilot.callsign)}${u === mvp ? ' <span class="mvp">MVP</span>' : ''}</td><td>${esc(u.name)}</td><td class="n">${Math.round(u.stats.dealt)}</td><td class="n">${u.stats.kills}</td><td class="n">${u.stats.caps}</td><td class="n">${u.stats.shots ? Math.round(100 * u.stats.hits / u.stats.shots) : 0}%</td><td>${u.alive ? 'Standing' : 'Destroyed'}</td></tr>`).join('');
    const box = $('#result');
    box.innerHTML = `<div class="box" style="--c:${draw ? 'var(--ink)' : won ? F[faction].color : oppColour()}"><h2>${draw ? 'Draw' : won ? 'Victory' : 'Defeat'}</h2><p class="why">${why} Final score ${res.score[0]} to ${res.score[1]} after ${fmt(res.time)}. Seed ${R.seed}.</p>
      <table><thead><tr><th>Pilot</th><th>Mech</th><th class="n">Damage</th><th class="n">Kills</th><th class="n">Points taken</th><th class="n">Hits</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
      ${haulHtml()}
      <h3 class="nx">What next?</h3><div class="next">${gBattle
        ? '<button id="rHQ">Return to headquarters</button><span>This result is final. Repair your mechs, spend skill points and tuning, then choose the next contract.</span><button id="rAgain" class="ghost">Watch again</button><span>Replay this battle from the start. Nothing changes.</span>'
        : '<button id="rDeploy">Fight it again</button><span>Same map and opposition. Go back and change your drop points, objectives or battle plans, then launch again.</span><button id="rBack" class="ghost">New set-up</button><span>Change your mechs, pilots or faction, the map or the opposition.</span><button id="rAgain" class="ghost">Watch again</button><span>Replay this battle from the start. Nothing changes.</span>'}</div></div>`;
    box.hidden = false;
    $('#rAgain').onclick = () => { S.click(); seek(0); setPlaying(true); };
    if ($('#rDeploy')) $('#rDeploy').onclick = () => $('#backDeploy').click();
    if ($('#rBack')) $('#rBack').onclick = toCompany;
    if ($('#rHQ')) $('#rHQ').onclick = () => { S.click(); toHQ(); };
    if (won) A.victory(faction); else A.defeat(faction);
    A.music.setLevel(0);
  }

  // ============================================================ render loop
  let lastNow = performance.now(), uiClock = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dtR = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
    if (mode === 'company' || mode === 'home' || mode === 'hq' || mode === 'world' || !map) return;
    if (mode === 'replay' && R) {
      const end = R.ticks * R.DT;
      if (P.playing && !P.ended) { P.t += dtR * P.speed; if (P.t >= end) P.t = end; }
      const tick = Math.floor(P.t / R.DT + 1e-6);
      if (tick > P.last) { const live = tick - P.last < 14 && P.playing && P.speed <= 4; for (let k = P.last + 1; k <= tick; k++) for (const e of R.byTick[k]) spawn(e, live); P.last = tick; }
      if (P.playing) R.units.forEach((u, i) => {
        if (u.kind !== 'mech') return;
        const n = Math.floor(R.dist[i][Math.min(tick, R.ticks)] / 0.9);
        if (n > P.strideN[i]) { P.strideN[i] = n; const s = stateAt(i, P.t); if (onScreen(s.x, s.y)) { if (P.speed <= 2 && cam.z > 1.6) S.step(u.size * 34, pan(s.x)); P.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.5, age: 0, k: 'dust', s: u.size }); } }
      });
      // fire crackle now and then
      P.crack -= dtR; if (P.crack <= 0 && P.playing) { P.crack = 0.5; const f = R.fires.find(f => P.t >= f.t0 && P.t < f.t1 && onScreen(hx(f.hex), hy(f.hex))); if (f) S.crackle(pan(hx(f.hex))); }
      autoCamera(dtR);
      const simDt = Math.max(0, P.t - P.prevT); P.prevT = P.t;
      const d0 = performance.now(); draw(simDt); window.HPDrawMs = (window.HPDrawMs || 0) * 0.9 + (performance.now() - d0) * 0.1;
      uiClock += dtR;
      if (uiClock > 0.12) {
        uiClock = 0; updateCards(Math.min(tick, R.ticks)); $('#clock').textContent = fmt(P.t); $('#scrub').value = tick;
        const sc = R.scoreFrames[Math.min(R.scoreFrames.length - 1, Math.floor(P.t))];
        for (const s of [0, 1]) { $('#sc' + s).textContent = sc[s]; $('#sb' + s).style.width = Math.min(100, sc[s] / R.scoreWin * 100) + '%'; }
        const own = poiOwners(P.t); $('#pois').innerHTML = map.pois.map(p => `<span title="${esc(p.name)}" style="${own[p.id] >= 0 ? `background:${own[p.id] === 0 ? F[faction].color : oppColour()};color:#111` : ''}">${p.id}</span>`).join('');
      }
      if (MS && P.playing) missionTime();
      if (P.t >= end && !P.ended) { P.ended = true; setPlaying(false); $('#playBtn').textContent = 'Replay'; showResult(); }
    } else draw(0);
  }
  requestAnimationFrame(frame);
  function poiOwners(t) { const o = {}; map.pois.forEach(p => { o[p.id] = -1; }); if (R) for (const c of R.caps) { if (c.tick * R.DT > t) break; o[c.poi] = c.owner; } return o; }
  function autoCamera(dt) {
    if (!cam.auto) return;
    P.act = P.act.filter(a => a.t > P.t - 4 && a.t <= P.t + 0.5);
    let pts = P.act;
    if (pts.length < 3) pts = R.units.filter(u => u.kind === 'mech' && u.side < 2).map((u, i) => { const s = stateAt(u.id, P.t); return (s.fl & 1) ? s : null; }).filter(Boolean);
    if (!pts.length) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const w = Math.max(26, x1 - x0 + 14), h = Math.max(15, y1 - y0 + 9);
    const z = Math.max(1, Math.min(4, Math.min(HP.MAPW / w, HP.MAPH / h)));
    const k = Math.min(1, dt * 1.6);
    cam.x += ((x0 + x1) / 2 - cam.x) * k; cam.y += ((y0 + y1) / 2 - cam.y) * k; cam.z += (z - cam.z) * k * 0.7; clampCam();
  }

  function draw(simDt) {
    const g = ctx, k = ppu(), dpr = DPR(), px = dpr / k, t = P ? P.t : 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#3a3f2e'; g.fillRect(0, 0, cv.width, cv.height);
    let sx = 0, sy = 0;
    if (P) { P.shake *= Math.pow(0.02, simDt || 0.016); sx = (Math.random() - 0.5) * P.shake; sy = (Math.random() - 0.5) * P.shake; }
    g.setTransform(k, 0, 0, k, cv.width / 2 - (cam.x + sx) * k, cv.height / 2 - (cam.y + sy) * k);
    g.imageSmoothingQuality = 'high';
    g.drawImage(board, 0, 0, HP.MAPW, HP.MAPH);
    const bd = boardDetail(k); if (bd) g.drawImage(bd.cv, bd.x0, bd.y0, bd.w, bd.h);
    const lw = 1.3 * px;
    if (map.weather === 'snow') { g.fillStyle = 'rgba(246,249,252,0.45)'; g.fillRect(0, 0, HP.MAPW, HP.MAPH); }
    if (mode === 'deploy') { drawDeploy(g, px); drawStaticNeutrals(g, px); }
    if (R && P) {
      for (const c of R.falls) if (t >= c.t) for (const h of c.hexes) drawRubble(g, h, px, false); // fallen buildings
      // burnt ground and scorch marks
      for (const f of R.fires) if (t >= f.t1) { hexPath(g, hx(f.hex), hy(f.hex), 1); g.fillStyle = 'rgba(40,34,26,0.82)'; g.fill(); }
      for (const s of P.stamps) { const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r); gr.addColorStop(0, 'rgba(15,12,8,0.6)'); gr.addColorStop(1, 'rgba(15,12,8,0)'); g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); }
    }
    drawPois(g, px, t); drawResources(g, px, R && P ? t : -1);
    if (R && P) {
      for (const f of P.fx) if (f.k === 'warn' && t >= f.t0 && t < f.t0 + f.dur) { const a = (t - f.t0) / f.dur, pulse = 0.5 + 0.5 * Math.sin(t * 18); g.strokeStyle = `rgba(230,40,30,${0.5 + 0.5 * pulse})`; g.lineWidth = lw * 2; g.setLineDash([0.3, 0.2]); g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = `rgba(230,40,30,${0.1 + 0.12 * a})`; g.beginPath(); g.arc(f.x, f.y, f.r * a, 0, 7); g.fill(); }
      const order = R.units.map(u => u.id).sort((a, b) => (R.units[a].fly ? 1 : 0) - (R.units[b].fly ? 1 : 0) || fr(Math.min(P.last, R.ticks), a, 1) - fr(Math.min(P.last, R.ticks), b, 1));
      for (const i of order) if (!(stateAt(i, t).fl & 1)) drawUnit(g, i, t, lw, px);
      for (const i of order) if (stateAt(i, t).fl & 1) drawUnit(g, i, t, lw, px);
      // fire
      for (const f of R.fires) if (t >= f.t0 && t < f.t1) {
        const x = hx(f.hex), y = hy(f.hex);
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) { const fx = x + Math.sin(t * 7 + i * 2.1 + f.hex) * 0.45, fy = y + Math.cos(t * 5 + i * 1.7 + f.hex) * 0.4, fs = 0.3 + 0.2 * Math.sin(t * 11 + i + f.hex); const gr = g.createRadialGradient(fx, fy, 0, fx, fy, 0.45 + fs); gr.addColorStop(0, 'rgba(255,235,150,0.85)'); gr.addColorStop(0.4, 'rgba(255,130,30,0.55)'); gr.addColorStop(1, 'rgba(200,40,10,0)'); g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, 0.45 + fs, 0, 7); g.fill(); }
        g.restore();
        if (P.playing && Math.random() < 0.08) P.parts.push({ x: x + (Math.random() - 0.5), y: y + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 0.5, vy: -1.5 - Math.random(), life: 0.7, age: 0, k: 'spark', c: '#ffb040', s: 1.2 });
      }
      // projectiles and beams
      g.save(); g.globalCompositeOperation = 'lighter'; for (const f of P.fx) drawFx(g, f, t, lw); g.restore();
      // smoke: blend the two nearest one-second snapshots
      const si = Math.floor(t), sf = t - si;
      for (const [arr, wgt] of [[R.smokeFrames[si - 1], 1 - sf], [R.smokeFrames[si], sf]]) {
        if (!arr || wgt <= 0.02) continue;
        for (let j = 0; j < arr.length; j += 2) {
          const h = arr[j], d = arr[j + 1] / 20, x = hx(h), y = hy(h), dr = Math.sin(t * 0.7 + h) * 0.15;
          const gr = g.createRadialGradient(x + dr, y, 0.1, x + dr, y, 1.7); const a = Math.min(0.85, 0.15 + d * 0.45) * wgt;
          gr.addColorStop(0, `rgba(238,236,228,${a})`); gr.addColorStop(0.55, `rgba(215,213,205,${a * 0.8})`); gr.addColorStop(1, 'rgba(200,198,190,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x + dr, y, 1.7, 0, 7); g.fill();
        }
      }
      // particles
      for (let i = P.parts.length - 1; i >= 0; i--) {
        const p = P.parts[i]; p.age += simDt; if (p.age > p.life) { P.parts.splice(i, 1); continue; }
        p.x += p.vx * simDt; p.y += p.vy * simDt; const a = 1 - p.age / p.life;
        if (p.k === 'spark') { g.strokeStyle = p.c; g.globalAlpha = a; g.lineWidth = lw * p.s; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); p.vx *= 0.92; p.vy *= 0.92; }
        else if (p.k === 'smoke') { g.fillStyle = `rgba(${p.c},${0.4 * a})`; g.beginPath(); g.arc(p.x, p.y, p.s * (1 + p.age * 0.8), 0, 7); g.fill(); }
        else if (p.k === 'dust') { g.strokeStyle = `rgba(90,75,45,${0.4 * a})`; g.lineWidth = lw; g.beginPath(); g.arc(p.x, p.y, p.s * (0.6 + p.age * 1.4), 0, 7); g.stroke(); }
        g.globalAlpha = 1;
      }
      if (P.parts.length > 1200) P.parts.splice(0, P.parts.length - 1200);
      for (const f of P.fx) if (f.k === 'float' && t >= f.t0 && t < f.t0 + f.dur) {
        const a = (t - f.t0) / f.dur, fs = 16 * px; g.font = `700 ${fs}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.globalAlpha = Math.min(1, 2.5 * (1 - a));
        g.lineWidth = 3 * px; g.strokeStyle = 'rgba(15,15,10,0.9)'; g.strokeText(f.text, f.x, f.y - 0.9 - a * 1.2); g.fillStyle = f.col; g.fillText(f.text, f.x, f.y - 0.9 - a * 1.2); g.globalAlpha = 1;
      }
      for (const f of P.fx) if (f.k === 'label' && t >= f.t0 && t < f.t0 + f.dur) {
        const s = stateAt(f.u, t), a = 1 - (t - f.t0) / f.dur;
        g.globalAlpha = Math.min(1, a * 2); g.font = `700 ${13 * px}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.lineWidth = 3 * px; g.strokeStyle = 'rgba(20,20,15,0.85)';
        const y = s.y - 1.25 - (1 - a) * 0.6; g.strokeText(f.text, s.x, y); g.fillStyle = f.col; g.fillText(f.text, s.x, y); g.globalAlpha = 1;
      }
      P.fx = P.fx.filter(f => t < f.t0 + f.dur + 0.2);
    }
    if (hoverHex >= 0 && (mode === 'deploy' || (P && !P.playing))) { hexPath(g, hx(hoverHex), hy(hoverHex), 0.96); g.lineWidth = 2 * px; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.stroke(); }
    drawWeather(g, t);
    drawWindRose(g);
    drawMini();
  }
  function drawPois(g, px, t) {
    const own = poiOwners(t);
    for (const p of map.pois) {
      const x = hx(p.hex), y = hy(p.hex), o = own[p.id], c = o < 0 ? '#f4efe0' : o === 0 ? F[faction].color : oppColour();
      g.lineWidth = 2.5 * px; g.strokeStyle = c; g.setLineDash([0.5, 0.3]); g.beginPath(); g.arc(x, y, HP.CAP_R * 1.732 + 0.9, 0, 7); g.stroke(); g.setLineDash([]);
      if (o >= 0) { g.fillStyle = hexA(c, 0.12); g.fill(); }
      // flag
      g.strokeStyle = '#1d1d16'; g.lineWidth = 2 * px; g.beginPath(); g.moveTo(x, y + 0.5); g.lineTo(x, y - 0.75); g.stroke();
      g.beginPath(); g.moveTo(x, y - 0.75); g.lineTo(x + 0.75, y - 0.5); g.lineTo(x, y - 0.22); g.closePath(); g.fillStyle = c; g.fill(); g.stroke();
      g.font = `700 ${13 * Math.max(px, 0.035)}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.lineWidth = 3 * Math.max(px, 0.035); g.strokeStyle = 'rgba(20,20,15,0.85)'; g.strokeText(p.name, x, y + 1.35); g.fillStyle = '#f7f2e4'; g.fillText(p.name, x, y + 1.35);
    }
  }
  function drawDeploy(g, px) {
    myZones().forEach(z => { for (const h of z.hexes) { if (!okGround(h)) continue; hexPath(g, hx(h), hy(h), 0.9); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fill(); g.lineWidth = 2 * px; g.strokeStyle = hexA(F[faction].color, 0.95); g.stroke(); } });
    (MS ? [] : map.zones[1]).forEach(z => { for (const h of z.hexes) { hexPath(g, hx(h), hy(h), 0.9); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fill(); g.lineWidth = 1.5 * px; g.strokeStyle = hexA(oppColour(), 0.7); g.stroke(); } });
    g.font = `700 ${14 * Math.max(px, 0.04)}px "Saira Condensed", sans-serif`; g.textAlign = 'left'; g.fillStyle = '#f7f2e4'; g.strokeStyle = 'rgba(20,20,15,0.85)'; g.lineWidth = 3 * Math.max(px, 0.04);
    (MS ? [] : myZones()).forEach(z => { const h = z.hexes[0]; g.strokeText(z.name + ' drop zone', hx(h) + 10.6, hy(h) + 0.3); g.fillText(z.name + ' drop zone', hx(h) + 10.6, hy(h) + 0.3); });
    // objective lines
    drop.forEach((p, i) => {
      if (p.hex < 0) return; let from = p.hex;
      p.obj.forEach((o, k) => {
        let to = -1; if (o.t === 'take' || o.t === 'defend') to = map.pois.find(q => q.id === o.p).hex; else if (o.t === 'escort' && drop[o.u] && drop[o.u].hex >= 0) to = drop[o.u].hex;
        if (to < 0) return;
        g.beginPath(); g.moveTo(hx(from), hy(from)); g.lineTo(hx(to), hy(to)); g.lineWidth = (i === sel ? 2.5 : 1.2) * px; g.setLineDash(k ? [0.25, 0.35] : [0.6, 0.3]); g.strokeStyle = i === sel ? '#ffffff' : 'rgba(255,255,255,0.4)'; g.stroke(); g.setLineDash([]);
        from = to;
      });
    });
    drop.forEach((p, i) => { if (p.hex < 0) return; if (p.podDrop) { g.setLineDash([0.3, 0.25]); g.lineWidth = 2 * px; g.strokeStyle = '#fff'; g.beginPath(); g.arc(hx(p.hex), hy(p.hex), 1.5 + (p.delay ? 1 : 0), 0, 7); g.stroke(); g.setLineDash([]); } drawMini3(g, hx(p.hex), hy(p.hex), 0, spec(p), F[faction].color, px, null, i === sel, p.pilot.callsign + (p.podDrop ? ' · pod' + (p.delay ? ' +' + p.delay + 's' : '') : '')); });
    const cur = drop[sel]; if (cur && cur.podDrop && !cur.delay) { g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2 * px; g.setLineDash([0.6, 0.4]); g.beginPath(); g.moveTo(HP.MAPW / 2, 0); g.lineTo(HP.MAPW / 2, HP.MAPH); g.stroke(); g.setLineDash([]); }
  }
  // a mech miniature on its base
  function drawMini3(g, x, y, a, design, col, px, o, selected, label, wreck) {
    const d = typeof design === 'string' ? D[design] : design, sz = VSIZE[d.cls], BR = 0.9, sh = SHAPE[d.cls];
    if (!wreck) { const bh2 = hexAt({ x, y }); if (bh2 >= 0) { hexPath(g, hx(bh2), hy(bh2), 0.93); g.fillStyle = hexA(col, selected ? 0.36 : 0.22); g.fill(); g.lineWidth = (selected ? 3 : 2) * px; g.strokeStyle = selected ? '#ffffff' : hexA(col, 0.95); g.stroke(); } }
    const lift = o && o.scale ? (o.scale - 1) * 1.2 : 0; // a jumping mech's shadow falls further away
    g.save(); g.translate(x + 0.1 + lift, y + 0.15 + lift); g.rotate(a); g.beginPath(); g.ellipse(0, 0, sh.L * sz * 0.62, (sh.W / 2 + sh.aw) * sz * 0.95, 0, 0, 7); g.fillStyle = 'rgba(15,18,8,0.38)'; g.fill(); g.restore();
    g.save(); g.translate(x, y); g.rotate(a); if (o && o.scale) g.scale(o.scale, o.scale);
    mechSprite(g, d, sz, Object.assign({ col, lw: 1.1 * px, wreck, ang: a }, o || {}));
    g.restore();
    if (label) { g.font = `600 ${11 * px}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.lineWidth = 2.5 * px; g.strokeStyle = 'rgba(20,20,15,0.8)'; g.strokeText(label, x, y - BR - 0.18); g.fillStyle = '#f7f2e4'; g.fillText(label, x, y - BR - 0.18); }
  }
  function drawUnit(g, i, t, lw, px) {
    const u = R.units[i], s = stateAt(i, t), col = R.col[i], alive = s.fl & 1;
    if (s.fl & 128) return; // pod not down yet
    if (u.kind === 'mech') {
      const hp = hpAt(i, s.tick);
      if (!alive) { drawMini3(g, s.x, s.y, s.a + 0.4, u.spec, col, px, { hp, hpMax: u.hpMax, heat: 0 }, false, null, true); if (P.playing && t - u.downTick * R.DT < 40 && Math.random() < 0.12) puff(s.x, s.y, 1, 0.3); return; }
      const jumping = s.fl & 4, shut = s.fl & 2; let scale = 1;
      if (jumping) { const j = R.events.find(e => e.type === 'jump' && e.u === i && e.tick <= s.tick && e.tick + e.dur / R.DT >= s.tick); if (j) scale = 1 + Math.sin(Math.PI * Math.max(0, Math.min(1, (t - j.tick * R.DT) / j.dur))) * 0.5; }
      drawMini3(g, s.x, s.y, s.a, u.spec, shut && Math.floor(t * 4) % 2 ? '#777' : col, px, { hp, hpMax: u.hpMax, heat: s.heat / u.thr, phase: R.dist[i][s.tick] / 0.9 * Math.PI, jet: jumping, scale }, false, cam.z > 1.7 ? u.pilot.callsign : null);
      if (s.fl & 8) { g.strokeStyle = 'rgba(220,240,255,0.8)'; g.lineWidth = lw * 2; g.beginPath(); g.arc(s.x, s.y, 0.95, s.a - 1.2, s.a + 1.2); g.stroke(); }
      if (s.fl & 64) { g.strokeStyle = 'rgba(120,200,255,0.85)'; g.lineWidth = lw * 2.5; g.beginPath(); g.arc(s.x, s.y, 1.02, s.a - 1.05, s.a + 1.05); g.stroke(); g.strokeStyle = 'rgba(200,235,255,0.5)'; g.lineWidth = lw; g.beginPath(); g.arc(s.x, s.y, 1.1, s.a - 0.9, s.a + 0.9); g.stroke(); }
      const tot = hp.reduce((a, b) => a + b, 0) / u.hpMax.reduce((a, b) => a + b, 0), bw = 1.2, by = s.y + 0.6 + u.size * 0.42 + 0.1;
      g.fillStyle = 'rgba(15,15,10,0.75)'; g.fillRect(s.x - bw / 2 - px, by - px, bw + 2 * px, 0.2 + 2 * px);
      g.fillStyle = hpCol(tot); g.fillRect(s.x - bw / 2, by, bw * tot, 0.12);
      g.fillStyle = s.heat / u.thr > 0.7 ? '#ff6a3d' : '#f2c14e'; g.fillRect(s.x - bw / 2, by + 0.13, bw * Math.min(1, s.heat / u.thr), 0.07);
    } else {
      if (u.kind === 'turret' || u.kind === 'nest') { drawFixed(g, u, s, col, alive, lw, px, t, fr(s.tick, i, 14) / u.hpMaxS); return; }
      if (!alive) return;
      // tanks, drones and other support units, in the same painted style as the mechs
      const fly = !!u.fly, out = shade(col, 0.28), metal = '#6d7175', metalD = '#3a3d41';
      g.save(); g.translate(s.x + (fly ? 0.45 : 0.1), s.y + (fly ? 0.6 : 0.14)); g.rotate(s.a); g.beginPath(); g.ellipse(0, 0, fly ? 0.34 : 0.62, fly ? 0.34 : 0.42, 0, 0, 7); g.fillStyle = `rgba(15,18,8,${fly ? 0.26 : 0.38})`; g.fill(); g.restore();
      g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = out;
      if (u.kind === 'tank') {
        const tr = (t * (s.mv ? 6 : 0)) % 0.16;
        for (const sd of [-1, 1]) { rr(g, -0.6, sd * 0.36 - 0.11, 1.2, 0.22, 0.05); g.fillStyle = metalD; g.fill(); g.stroke(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); for (let k = -0.52 + tr; k < 0.58; k += 0.16) { g.moveTo(k, sd * 0.36 - 0.11); g.lineTo(k, sd * 0.36 + 0.11); } g.stroke(); g.strokeStyle = out; }
        rr(g, -0.52, -0.3, 1.04, 0.6, 0.08); g.fillStyle = col; g.fill(); g.stroke();
        g.fillStyle = shade(col, 0.6); g.fillRect(-0.5, -0.28, 0.2, 0.56);
        g.fillStyle = metal; g.fillRect(0.12, -0.055, 0.78, 0.11); g.strokeRect(0.12, -0.055, 0.78, 0.11); g.fillStyle = metalD; g.fillRect(0.82, -0.085, 0.1, 0.17);
        g.beginPath(); g.arc(0.02, 0, 0.24, 0, 7); g.fillStyle = shade(col, 1.28); g.fill(); g.stroke();
        g.beginPath(); g.arc(-0.04, 0.07, 0.07, 0, 7); g.fillStyle = shade(col, 0.6); g.fill();
      } else if (u.kind === 'truck') { // a six-wheeled supply truck; its load is sheeted in the colour of the side it supplies
        const tc = u.convoy === 0 ? F[faction].color : oppColour();
        g.fillStyle = '#26262a'; for (const wx of [-0.42, -0.14, 0.34]) for (const sd of [-1, 1]) g.fillRect(wx - 0.09, sd * 0.27 - 0.05, 0.18, 0.1);
        rr(g, -0.56, -0.24, 0.74, 0.48, 0.05); g.fillStyle = tc; g.fill(); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); for (const k of [-0.38, -0.2, -0.02]) { g.moveTo(k, -0.24); g.lineTo(k, 0.24); } g.stroke(); g.strokeStyle = out;
        g.fillStyle = 'rgba(255,255,245,0.18)'; g.fillRect(-0.56, -0.24, 0.74, 0.2);
        rr(g, 0.24, -0.21, 0.34, 0.42, 0.06); g.fillStyle = col; g.fill(); g.stroke();
        g.fillStyle = '#8fb6c8'; g.fillRect(0.44, -0.15, 0.08, 0.3); g.strokeRect(0.44, -0.15, 0.08, 0.3);
      } else {
        const hunter = u.kind === 'fdrone', recon = u.kind === 'recon';
        g.strokeStyle = metalD; g.lineWidth = lw * 2.4; g.beginPath(); g.moveTo(-0.26, -0.26); g.lineTo(0.26, 0.26); g.moveTo(-0.26, 0.26); g.lineTo(0.26, -0.26); g.stroke();
        g.lineWidth = lw; g.strokeStyle = out;
        for (const [ox, oy] of [[0.28, 0.28], [0.28, -0.28], [-0.28, 0.28], [-0.28, -0.28]]) {
          g.beginPath(); g.arc(ox, oy, 0.17, 0, 7); g.fillStyle = 'rgba(230,235,240,0.28)'; g.fill(); g.strokeStyle = 'rgba(40,44,48,0.55)'; g.stroke();
          const ra = t * 34 + ox * 9 + oy * 5 + i; g.strokeStyle = 'rgba(30,32,36,0.8)'; g.beginPath(); g.moveTo(ox - Math.cos(ra) * 0.15, oy - Math.sin(ra) * 0.15); g.lineTo(ox + Math.cos(ra) * 0.15, oy + Math.sin(ra) * 0.15); g.stroke(); g.strokeStyle = out;
        }
        g.beginPath(); g.moveTo(0.3, 0); g.lineTo(0.08, 0.17); g.lineTo(-0.2, 0.13); g.lineTo(-0.2, -0.13); g.lineTo(0.08, -0.17); g.closePath(); g.fillStyle = col; g.fill(); g.stroke();
        g.beginPath(); g.arc(0.14, 0, 0.065, 0, 7); g.fillStyle = hunter ? '#ff5040' : recon ? '#8fe0ff' : '#ffe38c'; g.fill(); g.stroke();
        if (recon) { g.beginPath(); g.arc(-0.06, 0, 0.1, 0, 7); g.fillStyle = shade(col, 1.3); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-0.06, 0); g.lineTo(-0.06 + Math.cos(t * 3) * 0.1, Math.sin(t * 3) * 0.1); g.stroke(); }
      }
      g.restore();
      if (u.kind === 'recon') { g.strokeStyle = hexA(col, 0.35); g.lineWidth = lw; g.setLineDash([0.3, 0.4]); g.beginPath(); g.arc(s.x, s.y, 6, t % 6.28, (t % 6.28) + 4.5); g.stroke(); g.setLineDash([]); }
      if (u.hpMaxS && fr(s.tick, i, 14) < u.hpMaxS) { const f = Math.max(0, fr(s.tick, i, 14) / u.hpMaxS); g.fillStyle = 'rgba(15,15,10,0.75)'; g.fillRect(s.x - 0.42, s.y + 0.6, 0.84, 0.12); g.fillStyle = hpCol(f); g.fillRect(s.x - 0.4, s.y + 0.62, 0.8 * f, 0.08); }
    }
  }
  function drawFixed(g, u, s, col, alive, lw, px, t, hpf) {
    const x = s.x, y = s.y, out = '#1c1c20';
    g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = out;
    if (u.kind === 'turret') {
      // a concrete pad with hazard corners, and an armoured twin-gun turret that turns
      g.beginPath(); g.ellipse(x + 0.1, y + 0.14, 0.86, 0.8, 0, 0, 7); g.fillStyle = 'rgba(15,15,8,0.32)'; g.fill();
      hexPath(g, x, y, 0.84); g.fillStyle = alive ? '#9b9a94' : '#5b5a55'; g.fill(); g.stroke();
      hexPath(g, x, y, 0.62); g.fillStyle = alive ? '#7d7c77' : '#4a4944'; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.stroke(); g.strokeStyle = out;
      if (alive) for (let k = 0; k < 6; k++) { const a = (k * 60 - 30) * DEG; g.beginPath(); g.arc(x + Math.cos(a) * 0.73, y + Math.sin(a) * 0.73, 0.07, 0, 7); g.fillStyle = k % 2 ? '#e3b53a' : '#2a2a2a'; g.fill(); }
      if (!alive) { g.fillStyle = '#26251f'; g.beginPath(); g.arc(x, y, 0.36, 0, 7); g.fill(); g.strokeStyle = '#111'; g.beginPath(); g.moveTo(x - 0.5, y - 0.2); g.lineTo(x + 0.1, y + 0.05); g.lineTo(x - 0.1, y + 0.5); g.moveTo(x + 0.1, y + 0.05); g.lineTo(x + 0.5, y - 0.35); g.stroke(); return; }
      g.save(); g.translate(x, y); g.rotate(s.a);
      g.fillStyle = '#5d6065'; for (const sd of [-1, 1]) { g.fillRect(0.2, sd * 0.15 - 0.055, 0.8, 0.11); g.strokeRect(0.2, sd * 0.15 - 0.055, 0.8, 0.11); g.fillStyle = '#34363a'; g.fillRect(0.92, sd * 0.15 - 0.08, 0.1, 0.16); g.fillStyle = '#5d6065'; }
      g.beginPath(); g.moveTo(0.4, -0.2); g.lineTo(0.4, 0.2); g.lineTo(0.1, 0.4); g.lineTo(-0.36, 0.3); g.lineTo(-0.36, -0.3); g.lineTo(0.1, -0.4); g.closePath(); g.fillStyle = col; g.fill(); g.stroke();
      g.fillStyle = shade(col, 1.2); g.fillRect(-0.2, -0.2, 0.36, 0.4); g.fillStyle = shade(col, 0.6); g.fillRect(-0.36, -0.26, 0.12, 0.52);
      g.beginPath(); g.arc(0.24, 0, 0.08, 0, 7); g.fillStyle = `rgba(255,60,40,${0.65 + 0.35 * Math.sin(t * 6)})`; g.fill(); g.stroke();
      g.restore();
    } else {
      // a squat drone hive: dark shell, three launch bays, a red core that pulses
      g.beginPath(); g.ellipse(x + 0.12, y + 0.16, 0.92, 0.86, 0, 0, 7); g.fillStyle = 'rgba(15,15,8,0.34)'; g.fill();
      g.beginPath(); for (let k = 0; k < 9; k++) { const a = k * 40 * DEG, rr2 = k % 3 === 0 ? 0.9 : 0.78; const px2 = x + Math.cos(a) * rr2, py2 = y + Math.sin(a) * rr2; if (k) g.lineTo(px2, py2); else g.moveTo(px2, py2); } g.closePath(); g.fillStyle = alive ? '#4a4856' : '#34333a'; g.fill(); g.stroke();
      g.beginPath(); g.arc(x, y, 0.56, 0, 7); g.fillStyle = alive ? col : '#3d3c44'; g.fill(); g.stroke();
      if (!alive) { g.fillStyle = '#17161a'; g.beginPath(); g.arc(x + 0.1, y - 0.05, 0.3, 0, 7); g.fill(); g.strokeStyle = '#0c0c0e'; g.beginPath(); g.moveTo(x - 0.6, y + 0.1); g.lineTo(x - 0.1, y - 0.1); g.lineTo(x + 0.2, y + 0.5); g.moveTo(x - 0.1, y - 0.1); g.lineTo(x + 0.3, y - 0.6); g.stroke(); return; }
      for (let k = 0; k < 3; k++) { const a = (k * 120 + 30) * DEG, bx = x + Math.cos(a) * 0.36, by = y + Math.sin(a) * 0.36; g.beginPath(); g.ellipse(bx, by, 0.17, 0.12, a, 0, 7); g.fillStyle = '#121216'; g.fill(); g.stroke(); }
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      const gr = g.createRadialGradient(x, y, 0, x, y, 0.3); gr.addColorStop(0, `rgba(255,110,70,${0.6 + 0.4 * pulse})`); gr.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 0.3, 0, 7); g.fill();
      g.beginPath(); g.arc(x, y, 0.1, 0, 7); g.fillStyle = '#ffd0b0'; g.fill();
    }
    g.fillStyle = 'rgba(15,15,10,0.75)'; g.fillRect(x - 0.6 - px, y + 0.96 - px, 1.2 + 2 * px, 0.14 + 2 * px); g.fillStyle = hpCol(hpf); g.fillRect(x - 0.6, y + 0.96, 1.2 * Math.max(0, hpf), 0.14);
    if (cam.z > 1.7) { g.font = `600 ${11 * px}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.lineWidth = 2.5 * px; g.strokeStyle = 'rgba(20,20,15,0.8)'; g.strokeText(u.name, x, y - 1.02); g.fillStyle = '#f7f2e4'; g.fillText(u.name, x, y - 1.02); }
  }
  // neutral forces as the briefing knows them (before the battle)
  function drawStaticNeutrals(g, px) {
    for (const n of map.neutrals || []) {
      const x = hx(n.hex), y = hy(n.hex); let label = '', col = '#b7b3c4';
      if (n.type === 'turret') { g.beginPath(); g.arc(x, y, 10 * HP.SQ3, 0, 7); g.setLineDash([0.9, 0.7]); g.lineWidth = Math.max(2 * px, 0.14); g.strokeStyle = 'rgba(214,60,48,0.85)'; g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(214,60,48,0.06)'; g.fill(); } // how far its guns reach
      if (n.type === 'turret') { hexPath(g, x, y, 0.75); label = 'Turret'; } else if (n.type === 'nest') { g.beginPath(); g.arc(x, y, 0.8, 0, 7); label = 'Drone nest'; }
      else if (n.type === 'convoy') { const dp = map.pois.find(q => q.id === n.to), mm = Math.floor(n.at / 60) + ':' + String(n.at % 60).padStart(2, '0'); g.beginPath(); g.rect(x - 1.5, y + 1.0, 1.3, 0.7); g.rect(x - 0.1, y + 1.0, 1.3, 0.7); col = n.side === 0 ? F[faction].color : oppColour(); label = `Convoy to ${dp ? dp.name : 'the depot'}, leaves ${mm}`; }
      else if (n.type === 'gmech' || n.type === 'gtank') { g.beginPath(); g.rect(x - 0.6, y - 0.6, 1.2, 1.2); col = '#d8cf9f'; label = n.type === 'gmech' ? 'Garrison' : ''; }
      else { g.beginPath(); g.moveTo(x, y + (n.hex < HP.NH / 2 ? 1.4 : -1.4)); g.lineTo(x - 0.9, y); g.lineTo(x + 0.9, y); g.closePath(); col = '#b9722d'; label = 'Scrappers, about 1:00'; }
      g.fillStyle = col; g.fill(); g.lineWidth = Math.max(1.5 * px, 0.12); g.strokeStyle = '#17171b'; g.stroke();
      if (label && px < 0.2) { g.font = `600 ${12 * Math.max(px, 0.04)}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 3 * Math.max(px, 0.04); g.strokeStyle = 'rgba(20,20,15,0.85)'; const ly = n.type === 'convoy' ? y + 2.7 : n.type === 'scrap' && n.hex < HP.NH / 2 ? y + 2.6 : y - 1.1; g.strokeText(label, x, ly); g.fillStyle = '#f7f2e4'; g.fillText(label, x, ly); }
    }
  }
  const RCOL = { crate: '#e0d2a0', cache: '#d2a742', alloy: '#c3cbd2', fuel: '#cf5a3c', core: '#7fd4ff', wreck: '#8a8578' };
  function resState(x, t) {
    const st2 = { owner: -1, carried: -1, hidden: t >= 0 && t < x.t0, hex: x.hex };
    if (t >= 0) for (const e of x.ev) { if (e.tick * R.DT > t) break; if (e.type === 'tag') st2.owner = e.side; else if (e.type === 'load') { st2.carried = e.u; st2.owner = R.units[e.u].side; } else if (e.type === 'bank' || e.type === 'stolen') st2.hidden = true; else if (e.type === 'dropres') { st2.carried = -1; st2.owner = -1; st2.hex = e.hex; } }
    return st2;
  }
  // t < 0: before the battle, straight from the map
  function drawResources(g, px, t) {
    const list = t >= 0 && R ? R.resT : (map.resources || []).map(x => Object.assign({ t0: 0, ev: [] }, x));
    for (const x of list) {
      if (!x) continue; const q = resState(x, t); if (q.hidden) continue;
      let cx = hx(q.hex), cy = hy(q.hex), sz = x.kind === 'wreck' ? 0.2 : 0.3;
      if (q.carried >= 0) { const us = stateAt(q.carried, t); cx = us.x + 0.55; cy = us.y - 0.55; sz = 0.22; }
      if (px > 0.2) sz *= 2.4; // the small briefing map
      if (q.owner >= 0 && q.carried < 0) { g.beginPath(); g.arc(cx, cy, sz + 0.3, 0, 7); g.lineWidth = Math.max(2.5 * px, 0.08); g.strokeStyle = q.owner === 0 ? F[faction].color : oppColour(); g.stroke(); }
      g.save(); g.translate(cx, cy); g.rotate(0.785); g.fillStyle = 'rgba(15,15,8,0.35)'; g.fillRect(-sz + 0.06, -sz + 0.1, sz * 2, sz * 2); g.fillStyle = RCOL[x.kind] || '#ccc'; g.fillRect(-sz, -sz, sz * 2, sz * 2); g.lineWidth = Math.max(1.2 * px, 0.04); g.strokeStyle = '#1b1a14'; g.strokeRect(-sz, -sz, sz * 2, sz * 2);
      if (x.kind !== 'wreck') { g.beginPath(); g.moveTo(-sz, 0); g.lineTo(sz, 0); g.moveTo(0, -sz); g.lineTo(0, sz); g.stroke(); }
      g.restore();
      if (px < 0.2 && cam.z > 2.2 && q.carried < 0) { g.font = `600 ${10 * px}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 2.5 * px; g.strokeStyle = 'rgba(20,20,15,0.8)'; const lb = `${x.name} · ${x.value}`; g.strokeText(lb, cx, cy + sz + 0.55); g.fillStyle = '#f7f2e4'; g.fillText(lb, cx, cy + sz + 0.55); }
    }
  }
  let nightC = null;
  function drawWeather(g, t) {
    const w = map.weather; if (!w || w === 'clear') return;
    const dpr = DPR(), W_ = cv.width, H_ = cv.height, k = ppu();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const streaks = (n, len, ang, col, wid, speed) => {
      g.strokeStyle = col; g.lineWidth = wid * dpr; g.beginPath();
      for (let i = 0; i < n; i++) {
        const sx = ((i * 9301 + 49297) % 233280) / 233280, sy = ((i * 7919 + 1237) % 104729) / 104729, sp = speed * (0.7 + sx * 0.6);
        const x = (((sx * W_ + t * sp * Math.cos(ang) * dpr) % W_) + W_) % W_, y = (((sy * H_ + t * sp * Math.sin(ang) * dpr) % H_) + H_) % H_;
        g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len * dpr, y + Math.sin(ang) * len * dpr);
      }
      g.stroke();
    };
    const tilt = map.wind.str ? Math.cos(HP.DIR_ANG[map.wind.dir]) * 0.14 * map.wind.str : 0;
    if (w === 'rain') { g.fillStyle = 'rgba(40,55,75,0.2)'; g.fillRect(0, 0, W_, H_); streaks(150, 16, 1.5708 - tilt, 'rgba(215,228,242,0.45)', 1, 900); }
    else if (w === 'storm') { g.fillStyle = 'rgba(18,22,44,0.36)'; g.fillRect(0, 0, W_, H_); streaks(190, 20, 1.5708 - tilt, 'rgba(215,228,242,0.4)', 1, 1100); }
    else if (w === 'fog') {
      g.fillStyle = 'rgba(226,230,228,0.2)'; g.fillRect(0, 0, W_, H_);
      for (let i = 0; i < 7; i++) { const x = (((i * 0.17 + t * 0.006 * (1 + i % 3)) % 1.3) - 0.15) * W_, y = ((i * 0.37) % 1) * H_, rad = W_ * (0.22 + (i % 3) * 0.06); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(235,238,236,0.3)'); gr.addColorStop(1, 'rgba(235,238,236,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    }
    else if (w === 'dust') { g.fillStyle = 'rgba(196,152,92,0.28)'; g.fillRect(0, 0, W_, H_); streaks(110, 46, map.wind.str ? HP.DIR_ANG[map.wind.dir] : 0.1, 'rgba(236,206,156,0.22)', 2, 520); }
    else if (w === 'snow') { g.fillStyle = 'rgba(255,255,255,0.9)'; for (let i = 0; i < 170; i++) { const sx = ((i * 9301 + 49297) % 233280) / 233280, sy = ((i * 7919 + 1237) % 104729) / 104729; const x = (((sx * W_ + Math.sin(t * 0.8 + i) * 14 * dpr + t * 30 * tilt * dpr) % W_) + W_) % W_, y = ((sy * H_ + t * (40 + sx * 50) * dpr) % H_); g.beginPath(); g.arc(x, y, (1 + (i % 3) * 0.6) * dpr, 0, 7); g.fill(); } }
    else if (w === 'heat') { g.fillStyle = 'rgba(255,150,60,0.09)'; g.fillRect(0, 0, W_, H_); }
    else if (w === 'night') {
      if (!nightC || nightC.width !== W_ || nightC.height !== H_) { nightC = document.createElement('canvas'); nightC.width = W_; nightC.height = H_; }
      const n = nightC.getContext('2d'); n.globalCompositeOperation = 'source-over'; n.clearRect(0, 0, W_, H_); n.fillStyle = 'rgba(8,12,34,0.5)'; n.fillRect(0, 0, W_, H_);
      n.globalCompositeOperation = 'destination-out';
      const hole = (mx, my, rad, str) => { const x = (mx - cam.x) * k + W_ / 2, y = (my - cam.y) * k + H_ / 2, rr_ = rad * k; if (x < -rr_ || y < -rr_ || x > W_ + rr_ || y > H_ + rr_) return; const gr = n.createRadialGradient(x, y, 0, x, y, rr_); gr.addColorStop(0, `rgba(0,0,0,${str})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); n.fillStyle = gr; n.fillRect(x - rr_, y - rr_, rr_ * 2, rr_ * 2); };
      if (R && P) { for (const u of R.units) { const s = stateAt(u.id, t); if (!(s.fl & 1)) continue; if (u.side === 0) hole(s.x, s.y, 7, 0.95); else if (s.fl & 32) hole(s.x, s.y, 3, 0.7); } for (const f of R.fires) if (t >= f.t0 && t < f.t1) hole(hx(f.hex), hy(f.hex), 4, 0.8); for (const f of P.fx) if ((f.k === 'boom' || f.k === 'beam' || f.k === 'arc') && t >= f.t0 && t < f.t0 + f.dur) { if (f.x != null) hole(f.x, f.y, 5, 0.8); else { const m = stateAt(f.src, t); hole(m.x, m.y, 3.5, 0.7); } } }
      else drop.forEach(p => { if (p.hex >= 0) hole(hx(p.hex), hy(p.hex), 7, 0.95); });
      g.drawImage(nightC, 0, 0);
    }
    if (P && P.flash > 0.02) { g.fillStyle = `rgba(235,242,255,${P.flash * 0.7})`; g.fillRect(0, 0, W_, H_); P.flash *= 0.86; }
  }
  function drawFx(g, f, t, lw) {
    if (t < f.t0) return; const age = t - f.t0; if (age > f.dur) return; const a = 1 - age / f.dur;
    const tgtPos = tt => { if (f.tgt >= 0) { const s = stateAt(f.tgt, tt); return { x: s.x + f.ox, y: s.y + f.oy }; } return { x: hx(f.thex), y: hy(f.thex) }; };
    switch (f.k) {
      case 'beam': case 'arc': {
        const m = muzzle(f.src, f.loc, t), e = tgtPos(t), thin = WPN[f.w].thin, heavy = WPN[f.w].heavy;
        const c = f.w === 'mlaser' ? '255,170,90' : f.w === 'needle' || f.w === 'dzap' ? '170,255,150' : f.k === 'arc' ? '170,200,255' : '255,90,110';
        g.lineCap = 'round';
        if (f.k === 'arc') { for (let pass = 0; pass < 2; pass++) { g.lineWidth = lw * (pass ? 1.2 : 4); g.strokeStyle = pass ? `rgba(240,245,255,${a})` : `rgba(${c},${0.6 * a})`; g.beginPath(); g.moveTo(m.x, m.y); for (let i = 1; i < 7; i++) { const q = i / 7; g.lineTo(m.x + (e.x - m.x) * q + (Math.random() - 0.5) * 0.7, m.y + (e.y - m.y) * q + (Math.random() - 0.5) * 0.7); } g.lineTo(e.x, e.y); g.stroke(); } }
        else { g.lineWidth = lw * (thin ? 2 : heavy ? 6 : 3.5); g.strokeStyle = `rgba(${c},${0.6 * a})`; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(e.x, e.y); g.stroke(); g.lineWidth = lw * (thin ? 0.8 : heavy ? 2 : 1.2); g.strokeStyle = `rgba(255,255,255,${a})`; g.stroke(); }
        if (f.hit) { g.fillStyle = `rgba(${c},${a})`; g.beginPath(); g.arc(e.x, e.y, (heavy ? 0.3 : 0.18) * a + 0.08, 0, 7); g.fill(); }
        break;
      }
      case 'bullet': case 'rail': case 'missile': case 'smoke': {
        const q = f.travel > 0 ? Math.min(1, age / f.travel) : 1;
        const e = f.e || (f.e = tgtPos(f.t0 + f.travel));
        if (q >= 1) { if (f.hit && f.k !== 'smoke') { g.fillStyle = 'rgba(255,220,140,0.95)'; g.beginPath(); g.arc(e.x, e.y, f.k === 'rail' ? 0.4 : 0.16, 0, 7); g.fill(); } break; }
        const m = f.m || (f.m = muzzle(f.src, f.loc, f.t0));
        let x = m.x + (e.x - m.x) * q, y = m.y + (e.y - m.y) * q; const dx = e.x - m.x, dy = e.y - m.y, d = Math.hypot(dx, dy) || 1;
        if (f.k === 'missile' || f.k === 'smoke') {
          const bend = (f.arcing ? 0.22 : 0.08) * d * Math.sin(Math.PI * q) * (f.seed % 2 > 1 ? 1 : -1); x += -dy / d * bend; y += dx / d * bend;
          if (f.ams && q > 0.78) { g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(x, y, 0.28, 0, 7); g.fill(); spark(x, y, 4, '#ffffff', 4, 0.25); f.dur = age; break; }
          if (P.playing && Math.random() < 0.5) P.parts.push({ x, y, vx: 0, vy: 0, life: 0.6, age: 0, k: 'smoke', s: 0.1, c: f.k === 'smoke' ? '225,225,220' : '70,70,65' });
          g.fillStyle = f.k === 'smoke' ? 'rgba(240,240,235,1)' : 'rgba(255,200,120,1)'; g.beginPath(); g.arc(x, y, f.k === 'smoke' ? 0.16 : 0.1, 0, 7); g.fill();
        } else if (f.k === 'rail') { g.strokeStyle = 'rgba(150,210,255,0.9)'; g.lineWidth = lw * 3; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(x, y); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = lw; g.stroke(); }
        else { g.strokeStyle = 'rgba(255,225,130,1)'; g.lineWidth = lw * (WPN[f.w].heavy ? 2.6 : 1.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx / d * 0.7, y - dy / d * 0.7); g.stroke(); }
        break;
      }
      case 'flame': { const m = muzzle(f.src, f.loc, t), e = tgtPos(t); for (let i = 0; i < 5; i++) { const q = Math.random(), x = m.x + (e.x - m.x) * q + (Math.random() - 0.5) * 0.8 * q, y = m.y + (e.y - m.y) * q + (Math.random() - 0.5) * 0.8 * q; g.fillStyle = `rgba(255,${Math.round(90 + 120 * (1 - q))},30,${0.5 * a})`; g.beginPath(); g.arc(x, y, 0.18 + q * 0.4, 0, 7); g.fill(); } break; }
      case 'melee': { const s = stateAt(f.src, t); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = lw * 3; g.beginPath(); g.arc(s.x, s.y, 1.0, s.a - 0.9 + age * 4, s.a - 0.2 + age * 4); g.stroke(); if (f.hit && age < 0.12) { const e = tgtPos(t); g.fillStyle = 'rgba(255,240,200,0.9)'; g.beginPath(); g.arc(e.x, e.y, 0.4, 0, 7); g.fill(); } break; }
      case 'charge': { const m = muzzle(f.src, f.loc, t), q = age / f.dur; g.fillStyle = `rgba(150,210,255,${0.3 + 0.6 * q})`; g.beginPath(); g.arc(m.x, m.y, 0.08 + 0.25 * q, 0, 7); g.fill(); break; }
      case 'boom': { const q = age / f.dur, rr_ = f.r * 1.6 * (0.4 + q); const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr_); gr.addColorStop(0, `rgba(255,245,210,${0.95 * (1 - q)})`); gr.addColorStop(0.35, `rgba(255,140,40,${0.75 * (1 - q)})`); gr.addColorStop(1, 'rgba(255,60,20,0)'); g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, rr_, 0, 7); g.fill(); g.strokeStyle = `rgba(255,220,170,${0.8 * (1 - q)})`; g.lineWidth = lw * 2; g.beginPath(); g.arc(f.x, f.y, f.r * 3 * q, 0, 7); g.stroke(); break; }
      case 'pop': case 'ring': { const q = age / f.dur; g.strokeStyle = f.col ? hexA(f.col, 1 - q) : f.k === 'pop' ? `rgba(255,170,90,${1 - q})` : `rgba(240,240,230,${0.8 * (1 - q)})`; g.lineWidth = lw * 2.5; g.beginPath(); g.arc(f.x, f.y, f.r * (f.k === 'pop' ? 1 + q * 2 : q), 0, 7); g.stroke(); break; }
      case 'bolt': { g.strokeStyle = `rgba(235,245,255,${a})`; g.lineWidth = lw * 4; g.beginPath(); let bx = f.x + 4, by = f.y - 34; g.moveTo(bx, by); for (let i = 1; i <= 8; i++) { const q = i / 8; bx = f.x + 4 * (1 - q) + Math.sin(f.seed + i * 2.3) * 1.6 * (1 - q); by = f.y - 34 * (1 - q); g.lineTo(bx, by); } g.stroke(); g.lineWidth = lw * 1.5; g.strokeStyle = `rgba(255,255,255,${a})`; g.stroke(); break; }
      case 'pod': { const q = Math.min(1, age / 1.2), x = f.x + f.dx * q, y = f.y + f.dy * q; g.fillStyle = 'rgba(255,245,210,1)'; g.beginPath(); g.arc(x, y, 0.13, 0, 7); g.fill(); if (q >= 1) { g.strokeStyle = `rgba(255,255,255,${0.5 * a + 0.3})`; g.lineWidth = lw * 1.5; g.beginPath(); g.arc(x, y, 0.35, Math.PI, 0); g.stroke(); } break; }
    }
  }
  // the weather badge on the board: a picture, the name and the one thing to remember about it
  const WX_SHORT = { clear: 'No effect on the fight', rain: 'Lasers weaker and shorter; mechs run cool', fog: 'No direct fire past 6 hexes', dust: 'Everyone aims and sees worse', snow: 'Slow going; mechs run cool', storm: 'Lightning hits tall mechs on high ground', heat: 'Mechs overheat easily', night: 'Short sight; firing gives you away' };
  const WX_ICON = (() => {
    const cloud = '<path d="M7 16a4 4 0 0 1 .6-7.95A5 5 0 0 1 17.3 9.1 3.5 3.5 0 0 1 17 16z" fill="currentColor"/>';
    const sun = '<circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></g>';
    const L = d => `<g stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none">${d}</g>`;
    return {
      clear: sun,
      rain: cloud + L('<path d="M8 18.5l-1 3M12 18.5l-1 3M16 18.5l-1 3"/>'),
      fog: L('<path d="M3 7h18M5 11h14M3 15h18M6 19h12"/>'),
      dust: L('<path d="M3 8h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 18h8"/>'),
      snow: L('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>'),
      storm: cloud + '<path d="M13 15l-4 5h3l-1 4 4-5h-3z" fill="#ffe27a"/>',
      heat: sun + L('<path d="M4 21c2-1.5 2-3 4-3s2 1.5 4 1.5 2-1.5 4-1.5 2 1.500 4 3" stroke-width="1.6"/>'),
      night: '<path d="M19.5 14.5A8.5 8.5 0 0 1 9.500 4.500a8.500 8.500 0 1 0 10 10z" fill="currentColor"/>',
    };
  })();
  function drawWindRose(g) {
    // screen-space arrow in the top-left corner
    const dpr = DPR(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = 34, y = 34, w = map.wind;
    g.beginPath(); g.arc(x, y, 24, 0, 7); g.fillStyle = 'rgba(32,35,28,0.85)'; g.fill();
    g.fillStyle = '#ece7d8'; g.font = '600 10px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!w.str) { g.fillText('calm', x, y); return; }
    g.save(); g.translate(x, y); g.rotate(HP.DIR_ANG[w.dir]); g.strokeStyle = '#ece7d8'; g.fillStyle = '#ece7d8'; g.lineWidth = 2;
    const len = 8 + w.str * 3; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len - 4, 0); g.stroke(); g.beginPath(); g.moveTo(len + 2, 0); g.lineTo(len - 6, -5); g.lineTo(len - 6, 5); g.closePath(); g.fill();
    for (let i = 0; i < w.str; i++) { g.beginPath(); g.moveTo(-len + i * 4, 0); g.lineTo(-len + i * 4 - 4, -6); g.stroke(); }
    g.restore();
  }
  function drawMini() {
    const g = mctx, w = mini.width, h = mini.height, kx = w / HP.MAPW, ky = h / HP.MAPH;
    g.clearRect(0, 0, w, h); g.drawImage(miniBase, 0, 0);
    const own = poiOwners(P ? P.t : 0);
    for (const p of map.pois) { g.fillStyle = own[p.id] < 0 ? '#fff' : own[p.id] === 0 ? F[faction].color : oppColour(); g.strokeStyle = '#111'; g.lineWidth = 1; g.beginPath(); g.rect(hx(p.hex) * kx - 4, hy(p.hex) * ky - 4, 8, 8); g.fill(); g.stroke(); }
    for (const x of (R && P ? R.resT : map.resources || [])) { if (!x) continue; const q = R && P ? resState(x, P.t) : { hex: x.hex }; if (q.hidden || q.carried >= 0 || x.kind === 'wreck') continue; g.fillStyle = RCOL[x.kind]; g.fillRect(hx(q.hex) * kx - 2, hy(q.hex) * ky - 2, 4, 4); }
    if (R && P) for (const u of R.units) { const s = stateAt(u.id, P.t); if (!(s.fl & 1)) continue; g.fillStyle = R.col[u.id]; g.beginPath(); g.arc(s.x * kx, s.y * ky, u.kind === 'mech' ? 3 : 1.6, 0, 7); g.fill(); g.strokeStyle = '#111'; g.stroke(); }
    else drop.forEach(p => { if (p.hex >= 0) { g.fillStyle = F[faction].color; g.beginPath(); g.arc(hx(p.hex) * kx, hy(p.hex) * ky, 3, 0, 7); g.fill(); g.strokeStyle = '#111'; g.stroke(); } });
    const vw = cv.width / ppu(), vh = cv.height / ppu();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect((cam.x - vw / 2) * kx, (cam.y - vh / 2) * ky, vw * kx, vh * ky);
  }


  // ============================================================ Season: teams fight over Verge, a day at a time (practice version: the other companies are the computer)
  const SE = window.HPSeason;
  let SN = getJ('hp_season', null), SB = null, sEdit = false, sSel = null, sBusy = '';
  if (SN && SN.v !== 1) SN = null;
  const sSave = () => { if (!ON.on) setJ('hp_season', SN); };
  // ---- a season on the server: the page was opened with a player's link (#k=key&s=server)
  const ON = { on: false, k: '', s: '', head: null, err: '', note: '', local: null, timer: 0 };
  (() => { const h = new URLSearchParams(location.hash.slice(1)), saved = getJ('hp_online', null); if (h.get('k') && h.get('s')) { ON.k = h.get('k'); ON.s = h.get('s').replace(/\/+$/, ''); setJ('hp_online', { k: ON.k, s: ON.s }); } else if (saved && saved.k) { ON.k = saved.k; ON.s = saved.s; } })();
  async function oCall(method, path, data) {
    let r;
    try { r = await fetch(ON.s + path, { method, headers: { Authorization: 'Bearer ' + ON.k, 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) }); }
    catch (e) { throw new Error('Could not reach the season server. Check your connection and try again.'); }
    const j = await r.json().catch(() => ({ error: 'The season server sent something unreadable.' }));
    if (!r.ok) { const e = new Error(j.error || 'The season server refused that.'); e.status = r.status; throw e; }
    return j;
  }
  function oTake(j) { ON.head = j.season; SN = j.view; if (j.v !== SE.VERSION) ON.note = 'The game has been updated. Reload this page before you fly a sortie.'; }
  // Join (or come back to) the season on the server. The practice season in this browser is set aside, not lost.
  async function oJoin() {
    if (!ON.k) return;
    if (!ON.on) { ON.local = SN; ON.on = true; }
    ON.err = ''; sBusy = 'Contacting the season server…';
    try {
      oTake(await oCall('GET', '/api/season'));
      if (!SN.youDrop.length && !SN.over) { tonCap = SE.RULES.attCap; oTake(await oCall('PUT', '/api/company', { drop: SE.strip(starter(sYou().faction)) })); } // a first company, so there is always something to fly and to defend with
    } catch (e) { ON.err = e.message; if (!SN || !SN.you || !ON.head) { ON.on = false; SN = ON.local; } }
    sBusy = '';
    clearInterval(ON.timer); if (ON.on) ON.timer = setInterval(oPoll, 60000);
    if (mode === 'season') renderSeason();
  }
  function oLeave() { clearInterval(ON.timer); if (ON.on) { ON.on = false; SN = ON.local; ON.local = null; } }
  async function oPoll() {
    if (!ON.on || mode !== 'season' || sBusy || document.hidden) return;
    try { const h = await oCall('GET', '/api/status'); if (h.rev !== ON.head.rev) { oTake(await oCall('GET', '/api/season')); if (mode === 'season') renderSeason(); } else if (h.status !== ON.head.status) { ON.head = h; renderSeason(); } } catch (e) { /* try again next minute */ }
  }
  const oLeft = () => { const ms = Date.parse(ON.head.deadline) - Date.now(); if (ms <= 0) return 'any minute now'; const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3); return 'in ' + (h >= 48 ? Math.round(h / 24) + ' days' : h ? `${h} h ${m} min` : `${m} min`); };
  // Launching an online sortie: the server reserves it and only then says who is defending.
  async function oOpen() {
    if (SB.opening) return; SB.opening = true; const b = $('#launch'), t0 = b.textContent; b.disabled = true; b.textContent = 'Clearing the sortie with the season server…';
    try {
      const j = await oCall('POST', '/api/sortie', { site: SB.site, drop, v: SE.VERSION });
      ON.head = j.season; const B = SE.rebuild(SN, j.ctx, clone(drop));
      SB.ctx = j.ctx; SB.input = B.input; SB.meta = B.meta; SB.opened = true; drop = B.input.sides[0].drop; oppDrop = B.input.sides[1].drop; oppFaction = B.meta.defF;
      b.disabled = false; b.textContent = t0; launch();
    } catch (e) { b.disabled = false; b.textContent = t0; SB.opening = false; alert(e.message); if (e.status === 409) { SB = null; mapKey = ''; await oJoin(); toSeason(); } }
  }
  async function oReport(ctx, payload, tries) {
    try { const j = await oCall('POST', `/api/sortie/${ctx.n}/result`, payload); oTake(j); if (SB && SB.ctx === ctx) SB.entry = j.entry; }
    catch (e) { if (e.status === 409 || e.status === 404) { try { oTake(await oCall('GET', '/api/season')); } catch (e2) { /* next poll */ } return; } if (tries > 0) setTimeout(() => oReport(ctx, payload, tries - 1), 8000); else ON.note = 'Your last result did not reach the server. It will be settled there within about fifteen minutes.'; }
  }
  const sYou = () => SE.company(SN, SN.you);
  const sLab = side => { if (!SB) return side === 0 ? 'You' : 'Opposition'; const m = SB.meta, mine = side === 0 ? m.att === SN.you : m.def === SN.you; return mine ? 'You' : side === 0 ? 'Attacking' : 'Defending'; };
  const sCol = f => (f === 'foundry' ? '#8b8798' : F[f].color);
  const sTeam = f => (f === 'foundry' ? 'the Foundry' : F[f].short);
  const sCoName = id => { const c = id && SE.company(SN, id); return c ? (c.id === SN.you ? 'your company' : c.name) : ''; };
  function toSeason() {
    if (!skirm) skirm = snap();
    MS = null; gBattle = null; if (SB) { SB = null; mapKey = ''; } sEdit = false; document.body.classList.remove('sedit');
    mode = 'season'; if (P) P.playing = false;
    $('#field').hidden = true; $('#company').hidden = true; $('#hq').hidden = true; $('#world').hidden = true; $('#home').hidden = true; $('#tip').hidden = true; $('#season').hidden = false;
    $('#autoDeploy').hidden = false; $('#clearDeploy').hidden = false;
    A.music.setLevel(0); A.wind(0); A.rain(0);
    if (SN) { faction = sYou().faction; setColours(); A.music.setTheme(faction); }
    setSteps(SN ? 'season' : null, 0);
    if (ON.on) oPoll();
    renderSeason(); window.scrollTo({ top: 0 });
  }
  function sNew(f, nTeams, size, days) {
    const others = FIDS.filter(x => x !== f).sort(() => Math.random() - 0.5);
    faction = f; tonCap = SE.RULES.attCap;
    SN = SE.create({ seed: rnd(), days, teams: [f].concat(others.slice(0, nTeams - 1)), size, human: true });
    SN.youDrop = SE.strip(starter(f)); sSel = null; sSave();
  }
  function drawSeasonMap() {
    const c = $('#seasonMap'); if (!c) return;
    keepCanvas(c, drawSeasonMap);
    const cw = c.clientWidth || 900, want = Math.max(900, Math.min(2600, Math.round(cw * DPR() / 40) * 40));
    if (c.width !== want) { c.width = want; c.height = Math.round(want * 0.6); }
    atlasFor(want);
    const g = c.getContext('2d', { willReadFrequently: true }), k = c.width / 100, W = ATLAS.W, H = ATLAS.H;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ATLAS.base, 0, 0);
    // a wash of the holder's colour over each territory, strongest at its border
    const ownerOf = WD.SITES.map(x => (x.kind === 'supply' ? SE.supplyOwner(SN, x.id) : SN.sites[x.id].owner));
    const rgb = ownerOf.map(o => { if (!o) return null; const n = parseInt(sCol(o).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, o === 'foundry' ? 0.55 : 1]; });
    const oc = ATLAS.wash && ATLAS.wash.width === W ? ATLAS.wash : (ATLAS.wash = Object.assign(document.createElement('canvas'), { width: W, height: H })); const og = oc.getContext('2d', { willReadFrequently: true }), im = og.createImageData(W, H), d = im.data, own = ATLAS.owner, ed = ATLAS.edge, n = W * H, glow = 2.2 * 32;
    for (let i = 0; i < n; i++) { const si = own[i]; if (si < 0) continue; const q = rgb[si]; if (!q) continue; const e = ed[i], o = i * 4, t = e < glow ? 1 - e / glow : 0; d[o] = q[0]; d[o + 1] = q[1]; d[o + 2] = q[2]; d[o + 3] = (58 + 150 * t * t) * q[3]; }
    og.putImageData(im, 0, 0); g.drawImage(oc, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = 'round';
    const tg = SN.over ? [] : SE.targets(SN, SN.you).filter(t => !t.locked).map(t => t.site);
    for (const s of WD.SITES) {
      const o = ownerOf[WD.SITES.indexOf(s)], on = s.id === sSel, st = SN.sites[s.id];
      if (tg.includes(s.id)) { g.beginPath(); g.arc(s.x, s.y, 2.6, 0, 7); g.setLineDash([0.7, 0.5]); g.lineWidth = 0.3; g.strokeStyle = '#1b1a14'; g.stroke(); g.setLineDash([]); }
      if (s.kind === 'supply') { g.beginPath(); g.rect(s.x - 0.8, s.y - 0.8, 1.6, 1.6); g.fillStyle = o ? sCol(o) : '#f3ead2'; g.fill(); g.lineWidth = on ? 0.4 : 0.2; g.strokeStyle = on ? '#fff' : '#2f2619'; g.stroke(); continue; }
      const rad = s.kind === 'core' ? 2.1 : 1.55;
      g.beginPath(); g.arc(s.x, s.y, rad, 0, 7); g.fillStyle = sCol(o); g.fill(); g.lineWidth = on ? 0.5 : 0.26; g.strokeStyle = on ? '#fff' : '#1b1a14'; g.stroke();
      if (on) { g.beginPath(); g.arc(s.x, s.y, rad + 0.45, 0, 7); g.lineWidth = 0.2; g.strokeStyle = '#1b1a14'; g.stroke(); }
      if (st.home) { g.beginPath(); for (let a = 0; a < 5; a++) { const A1 = -Math.PI / 2 + a * 2 * Math.PI / 5, A2 = A1 + Math.PI / 5; g.lineTo(s.x + Math.cos(A1) * 0.95, s.y + Math.sin(A1) * 0.95); g.lineTo(s.x + Math.cos(A2) * 0.42, s.y + Math.sin(A2) * 0.42); } g.closePath(); g.fillStyle = '#fff'; g.fill(); }
      else if (s.kind === 'core') { g.beginPath(); g.arc(s.x, s.y, 0.7, 0, 7); g.fillStyle = SE.actOf(SN) === 3 ? '#e2392c' : '#231d1f'; g.fill(); }
      else if (o === 'foundry') { g.beginPath(); g.rect(s.x - 0.45, s.y - 0.45, 0.9, 0.9); g.fillStyle = '#231d1f'; g.fill(); }
    }
    g.textAlign = 'left'; g.textBaseline = 'top';
    for (const L of ATLAS.labels) { if (L.region) continue; const s = siteBy(L.id), on = s.id === sSel; g.font = `${on ? '700' : '600'} ${L.fs}px Georgia, "Times New Roman", serif`; g.lineWidth = 0.55; g.strokeStyle = 'rgba(250,244,226,0.92)'; g.strokeText(s.name, L.x0 + 0.2, L.y0); g.fillStyle = on ? '#000' : '#2a2116'; g.fillText(s.name, L.x0 + 0.2, L.y0); }
  }
  const sFight = e => { // one line of the log, from the reader's side
    const site = siteBy(e.site).name, a = e.att === 'foundry' ? 'The Foundry' : e.att === SN.you ? 'You' : `${esc(SE.company(SN, e.att).name)} (${esc(F[e.attF].short)})`;
    const dn = e.defF === 'foundry' ? 'the Foundry' : e.def === SN.you ? 'you' : `${esc(SE.company(SN, e.def).name)} (${esc(F[e.defF].short)})`;
    return `${a} attacked ${esc(site)}, held by ${dn}: <b>${e.won ? 'taken' : e.draw ? 'a draw, so it held' : 'beaten off'}</b> <span class="spec">${e.score[0]} to ${e.score[1]}, ${HP.WEATHER[e.weather].name.toLowerCase()}</span>`;
  };
  function renderSeason() {
    const el = $('#season');
    if (!SN) {
      const fsel = FIDS.includes(faction) ? faction : 'dir';
      el.innerHTML = `<section class="hqintro snew"><h2>Season: the war for Verge</h2>
        <p>This is the campaign your group will play together, set up here as a practice run: you command one company and the computer runs the rest. Each faction is a team. Teams start with one home site and fight outward over the fifteen battle sites of Verge. The Foundry holds everything else.</p>
        <ul><li><b>Each day</b> your company can fly ${SE.RULES.charges} sorties against sites next to your team's territory. You see the defender and the day's weather before you commit.</li>
        <li><b>A site you take is defended by your company</b>, deployed automatically, whenever a rival attacks it. You can watch those fights afterwards.</li>
        <li><b>The War Report</b> ends the day: ${SE.RULES.wpBattle} War Points for each battle site your team holds, ${SE.RULES.wpSupply} for each supply point whose neighbours you hold, ${SE.RULES.wpCore} for the Core.</li>
        <li><b>Three acts:</b> Landfall (the Foundry holds most of the map), Escalation (the Foundry counterattacks whoever leads, and the team in last place gets an extra sortie), and The Core (the Core can be assaulted).</li>
        <li><b>Winning:</b> most War Points at the end. After the first act a team can also win outright by holding most of the map at two War Reports running: ${SE.RULES.decisive[4]} of the 15 battle sites with four teams, ${SE.RULES.decisive[3]} with three, ${SE.RULES.decisive[2]} with two. Home sites cannot be taken, so nobody is knocked out.</li></ul>
        <h3>Your faction</h3><div class="hall">${FIDS.map(id => `<label class="pcard pick"><input type="radio" name="sfac" value="${id}"${id === fsel ? ' checked' : ''}> <b style="color:${F[id].color}">${esc(F[id].name)}</b><div class="bio">${esc(F[id].motto)}. ${esc(F[id].trait)}: ${esc(F[id].traitText)}</div></label>`).join('')}</div>
        <div class="reqline"><label>Teams<select id="sTeams"><option value="2">2 teams</option><option value="3">3 teams</option><option value="4" selected>4 teams</option></select></label>
        <label>Companies in each team<select id="sSize"><option value="1">1: every company for itself</option><option value="2">2: you get a computer ally</option></select></label>
        <label>Length<select id="sDays"><option value="10" selected>10 days (short season)</option><option value="28">28 days (full season)</option></select></label></div>
        <div class="btns"><button data-s="new" class="go small">Start the season</button><button data-s="home" class="ghost">Back</button></div>${ON.k ? `<p class="hint">This browser also holds a link to a season with your group. <button data-s="online" class="linkish">Open it</button>${ON.err ? ' ' + esc(ON.err) : ''}</p>` : ''}</section>`;
      return;
    }
    const you = sYou(), act = SE.actOf(SN), stand = SE.standings(SN), tgs = SN.over ? [] : SE.targets(SN, SN.you);
    if (!sSel) sSel = you.home;
    const s = siteBy(sSel), stt = SN.sites[sSel], supply = s.kind === 'supply';
    const owner = supply ? SE.supplyOwner(SN, sSel) : stt.owner, tg = tgs.find(t => t.site === sSel);
    const wx = id => HP.WEATHER[SE.forecast(SN, id, SN.day)].name, wx2 = id => HP.WEATHER[SE.forecast(SN, id, Math.min(SN.days, SN.day + 1))].name.toLowerCase();
    const hold = ON.on && (ON.head.status === 'resolving' || Date.parse(ON.head.deadline) <= Date.now());
    const canGo = you.charges > 0 && !SN.over && !sBusy && !hold;
    const why = t => (t.locked === 'home' ? 'A home site cannot be taken.' : t.locked === 'shield' ? 'Changed hands today: it cannot be attacked again until tomorrow.' : '');
    let detail;
    if (supply) detail = `<p>Supply point. It belongs to whichever team holds ${SE.SUPPLY_NEEDS[sSel].map(id => esc(siteBy(id).name)).join(' and ')}, and is worth ${SE.RULES.wpSupply} War Point a day.</p><p class="hint">${owner ? `Held by ${esc(sTeam(owner))}.` : 'Nobody holds it at the moment.'}</p>`;
    else {
      const d = SE.defenceOf(SN, sSel, SN.day), mine = owner === you.faction;
      detail = `<p><b style="color:${sCol(owner)}">Held by ${esc(sTeam(owner))}</b>${stt.holder ? ` (${esc(sCoName(stt.holder))})` : ''}${stt.home ? ' · home site' : ''}</p>
        <p class="spec">${esc(HP.BIOMES[s.biome].name)} · today: ${esc(wx(sSel))} · tomorrow: ${esc(wx2(sSel))}</p>
        <p class="hint">${esc(HP.WEATHER[SE.forecast(SN, sSel, SN.day)].text)}</p>
        ${mine ? `<p class="hint">${stt.holder === SN.you ? 'Your company defends this site. If it is attacked, your current company is deployed automatically.' : 'An ally holds this site.'}</p>`
        : tg ? `<p>Defence: about <b>${d.tons} t</b>${d.faction === 'foundry' ? ' of rebuilt machines, with turrets and drone nests on their side' : ''}. You may bring up to <b>${SE.RULES.attCap} t</b>.</p>${tg.locked ? `<p class="hint">${why(tg)}</p>` : `<button data-s="attack" class="go small" ${canGo ? '' : 'disabled'}>${you.charges > 0 ? 'Attack ' + esc(s.name) : 'No sorties left today'}</button>`}`
        : sSel === 'core' && act < 3 ? '<p class="hint">Sealed until the third act.</p>' : '<p class="hint">Out of reach: you can only attack sites next to one your team holds.</p>'}`;
    }
    const rep = SN.reports[SN.reports.length - 1], today = SN.over ? [] : SN.log.filter(e => e.day === SN.day), yest = rep ? SN.log.filter(e => e.day === rep.day) : [];
    const mineF = you.faction, involves = e => e.attF === mineF || e.defF === mineF;
    const logList = list => (list.length ? `<ul class="slog">${list.map(e => `<li class="${involves(e) ? 'me' : ''}">${sFight(e)}${e.replay ? ` <button class="linkish" data-s="watch:${e.n}">Watch</button>` : ''}</li>`).join('')}</ul>` : '<p class="hint">No battles.</p>');
    el.innerHTML = `<div class="swrap"><div class="worldwrap"><canvas id="seasonMap" width="1400" height="840" aria-label="Map of the season"></canvas></div>
      <aside class="wpanel spanel">
        <div class="sday"><b>Day ${SN.day} of ${SN.days}</b><span>Act ${act}: ${SE.ACTS[act]}</span></div>
        <table class="stand"><thead><tr><th>Team</th><th class="n">War Points</th><th class="n">Sites</th><th class="n">A day</th></tr></thead><tbody>${stand.map(x => `<tr class="${x.faction === mineF ? 'me' : ''}"><td><i style="background:${F[x.faction].color}"></i>${esc(F[x.faction].short)}${x.faction === mineF ? ' (you)' : ''}${SN.trailing === x.faction && !SN.over ? ' <span class="chip good" title="Last place: one extra sortie a day">+1 sortie</span>' : ''}</td><td class="n">${x.wp}</td><td class="n">${x.sites}${x.core ? ' + Core' : ''}</td><td class="n">+${SE.daily(SN, x.faction)}</td></tr>`).join('')}</tbody></table>
        <p class="hint">The Foundry holds ${SE.RING.filter(id => SN.sites[id].owner === 'foundry').length} of 15 battle sites${act >= 2 ? ' and counterattacks the leader each night' : ''}.</p>
        ${SN.over ? `<div class="report ${SN.winner === mineF ? 'won' : 'lost'}"><h3>${SN.winner === mineF ? 'Your team wins the season' : 'Season won by ' + esc(F[SN.winner].name.replace(/^The /, 'the '))}</h3><p>${rep.decisive ? 'A decisive victory: enough of Verge held at two War Reports running.' : 'Most War Points after the last day.'} Your company flew ${you.sorties} sortie${you.sorties === 1 ? '' : 's'} and won ${you.wins}.</p><ul class="slog">${SE.honours(SN).map(h => `<li class="${h.company === SN.you ? 'me' : ''}"><b>${esc(h.title)}:</b> ${h.company === SN.you ? 'your company' : esc(SE.company(SN, h.company).name) + ' (' + esc(F[SE.company(SN, h.company).faction].short) + ')'}, ${esc(h.text)}</li>`).join('')}</ul>${ON.on ? '' : '<button data-s="again" class="go small">Start a new season</button>'}</div>`
        : ON.on ? `<div class="sgo"><div><b>${you.charges}</b> sortie${you.charges === 1 ? '' : 's'} left today</div><button data-s="refresh" class="ghost" ${sBusy ? 'disabled' : ''}>${sBusy ? esc(sBusy) : 'Check for news'}</button></div>
        <p class="hint">${hold ? 'The day is ending: the War Report is being written. New sorties open again in a few minutes.' : `<b>${esc(ON.head.name)}.</b> The day ends ${esc(oLeft())} (${esc(new Date(ON.head.deadline).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}). Then the computer companies move and the War Report comes out.`}</p>
        <label class="hint"><input type="checkbox" data-s="auto" ${you.auto !== false ? 'checked' : ''}> Autopilot: if I have sorties left when the day ends, fly them for me with my saved company</label>${ON.note || ON.err ? `<p class="hint" style="color:var(--bad)">${esc(ON.note || ON.err)}</p>` : ''}`
        : `<div class="sgo"><div><b>${you.charges}</b> sortie${you.charges === 1 ? '' : 's'} left today</div><button data-s="end" ${sBusy ? 'disabled' : ''} class="${you.charges ? 'ghost' : 'go small'}">${sBusy ? esc(sBusy) : 'End the day'}</button></div>
        <p class="hint">${you.charges ? 'Pick a ringed site on the map, or one from the list below. Ending the day lets the other companies move and brings the War Report.' : 'Out of sorties. End the day to see what everyone else did.'}</p>`}
        <h2>${esc(s.name)}</h2>${detail}
        <div class="btns"><button data-s="edit" class="ghost" ${sBusy ? 'disabled' : ''}>Your company: ${SN.youDrop.length} mechs, ${HP.dropTons(SN.youDrop)} t</button></div>
      </aside></div>
      ${SN.over ? '' : `<section><h3>Where you can strike today</h3><div class="offers">${tgs.map(t => { const x = siteBy(t.site); return `<div class="ocard" style="--fc:${sCol(t.def.faction)}"><b>${esc(x.name)}</b><span class="spec">Held by ${esc(sTeam(t.def.faction))}${t.def.company ? ' (' + esc(sCoName(t.def.company)) + ')' : ''} · about ${t.def.tons} t</span><span class="spec">${esc(HP.BIOMES[x.biome].name)} · ${esc(HP.WEATHER[t.weather].name)}</span>${t.locked ? `<span class="hint">${why(t)}</span>` : `<button data-s="go:${t.site}" ${canGo ? '' : 'disabled'}>${you.charges > 0 ? 'Attack' : 'No sorties left'}</button>`}</div>`; }).join('') || '<div class="empty">Nothing in reach.</div>'}</div></section>`}
      ${today.length ? `<section><h3>Today so far</h3>${logList(today)}</section>` : ''}
      ${rep ? `<section class="report"><h3>War Report: day ${rep.day}</h3><p>${rep.standings.map(x => `<b style="color:${F[x.faction].color}">${esc(F[x.faction].short)}</b> +${rep.gained[x.faction]} (${x.wp})`).join(' · ')}${rep.decisive ? ' · decisive victory' : ''}</p>${logList(yest)}<p class="hint">Battles your team fought can be watched for two days.</p></section>` : ''}
      <div class="btns">${ON.on ? '<button data-s="practice" class="ghost">Leave for the practice season</button>' : '<button data-s="abandon" class="ghost">Abandon this season</button>'}<button data-s="home" class="ghost">Home</button></div>`;
    drawSeasonMap();
  }
  function sAttack(siteId) {
    const you = sYou(); if (you.charges <= 0 || SN.over) { S.deny(); return; }
    if (ON.on) { // the defender stays unknown until the sortie is launched
      const own = SN.sites[siteId], fd = own.owner === 'foundry', m = SE.siteMap(SN, siteId, SN.day, fd);
      SB = { online: true, site: siteId, fought: false, meta: { site: siteId, att: SN.you, attF: you.faction, def: own.holder, defF: own.owner }, input: { seed: 1, map: m, foundryAlly: fd ? 1 : undefined, sides: [{ faction: you.faction, drop: SE.strip(SN.youDrop) }, { faction: own.owner, drop: [] }] } };
      faction = you.faction; oppFaction = own.owner; drop = SB.input.sides[0].drop; oppDrop = []; tonCap = SE.RULES.attCap; bribe = 0; ship = 'small';
      map = m; mapKey = 'season'; paintBoard(); setColours(); $('#season').hidden = true; S.select(); enterField(); return;
    }
    const B = SE.battle(SN, SN.you, siteId, SE.strip(SN.youDrop));
    SB = { meta: B.meta, input: B.input, fought: false };
    faction = you.faction; oppFaction = B.meta.defF; drop = B.input.sides[0].drop; oppDrop = B.input.sides[1].drop; tonCap = SE.RULES.attCap; bribe = 0; ship = 'small';
    map = B.input.map; mapKey = 'season'; paintBoard();
    setColours(); $('#season').hidden = true; S.select(); enterField();
  }
  function sResolve(od) { // the moment a season battle is launched its result stands
    SB.fought = true;
    if (SB.online) { // count it here at once, and tell the server; its answer replaces this copy
      const lost = [0, 1].map(sd => R.units.filter(u => u.kind === 'mech' && u.side === sd && !u.alive).length), tons = [SB.meta.attTons, SB.meta.defTons];
      SB.entry = SE.close(SN, SB.ctx, R.result, lost, tons);
      oReport(SB.ctx, { result: R.result, lost, tons }, 3); return;
    }
    const e = SE.apply(SN, SB.meta, R.result, { sides: [{ faction, drop: clone(drop) }, { faction: oppFaction, drop: clone(od) }], foundryAlly: SB.input.foundryAlly }, R.units);
    SB.entry = e; sSave();
  }
  async function sWatch(n) {
    const e = SN.log.find(x => x.n === n); if (!e || !e.replay) return;
    let inp;
    if (ON.on) { try { const j = await oCall('GET', '/api/battle/' + n); inp = j.replay ? SE.replayInput(SN, Object.assign({}, j.entry, { replay: j.replay })) : SE.rebuild(SN, j.ctx, j.attDrop).input; } catch (err) { alert(err.message); return; } }
    else inp = SE.replayInput(SN, e);
    SB = { meta: e, input: inp, fought: true, watch: true, entry: e };
    faction = e.attF; oppFaction = e.defF; drop = inp.sides[0].drop; oppDrop = inp.sides[1].drop; bribe = 0; ship = 'small';
    map = inp.map; mapKey = 'season'; paintBoard();
    setColours(); $('#season').hidden = true; enterField(); launch();
  }
  function seasonResult() {
    setSteps('season', 3);
    const e = SB.entry, res = R.result, site = siteBy(e.site).name, iAtt = e.att === SN.you, iDef = e.def === SN.you;
    const title = iAtt ? (e.won ? `${site} is yours` : 'The attack failed') : iDef ? (e.won ? `You lost ${site}` : 'Your defence held') : e.won ? `${site} has fallen` : 'The defence held';
    const good = iAtt ? e.won : iDef ? !e.won : null;
    const why = res.reason === 'destroyed' ? 'One side was destroyed.' : res.reason === 'points' ? `${res.winner === 0 ? 'The attackers' : 'The defenders'} reached ${R.scoreWin} points.` : 'Time ran out.';
    const mechs = R.units.filter(u => u.kind === 'mech' && u.side < 2);
    const rows = mechs.map(u => `<tr><td style="color:${R.col[u.id]}">${esc(u.pilot.callsign)}</td><td>${esc(u.name)}</td><td class="n">${Math.round(u.stats.dealt)}</td><td class="n">${u.stats.kills}</td><td class="n">${u.stats.caps}</td><td>${u.alive ? 'Standing' : 'Destroyed'}</td></tr>`).join('');
    const box = $('#result');
    box.innerHTML = `<div class="box" style="--c:${good == null ? 'var(--ink)' : good ? 'var(--ok)' : 'var(--bad)'}"><h2>${esc(title)}</h2><p class="why">${why} Final score ${res.score[0]} to ${res.score[1]} after ${fmt(res.time)}. An attack must win outright to take a site; a draw leaves it with the defender.${e.bonus ? ` Taking it from the Foundry earned ${e.bonus} War Point${e.bonus > 1 ? 's' : ''} at once.` : ''}</p>
      <h3 class="nx">What next?</h3><div class="next"><button id="rSeason">Back to the war room</button><span>${SB.watch ? 'This battle has already been counted.' : 'This result is final. Fly another sortie if you have one left, or end the day.'}</span><button id="rAgain" class="ghost">Watch again</button><span>Replay this battle from the start. Nothing changes.</span></div>
      <table><thead><tr><th>Pilot</th><th>Mech</th><th class="n">Damage</th><th class="n">Kills</th><th class="n">Points taken</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    box.hidden = false;
    $('#rAgain').onclick = () => { S.click(); seek(0); setPlaying(true); };
    $('#rSeason').onclick = () => { S.click(); toSeason(); };
    if (good === false) A.defeat(faction); else A.victory(faction);
    A.music.setLevel(0);
  }
  function sEndDay() {
    if (sBusy || SN.over) return;
    const mineF = sYou().faction, keep = m => m.attF === mineF || m.defF === mineF; let n = 0;
    sBusy = 'The other companies are moving…'; renderSeason();
    const step = () => {
      let e = null;
      try { e = SE.aiStep(SN, keep) || SE.foundryStep(SN, keep); } catch (err) { console.error(err); }
      if (e) { n++; sBusy = `Battle ${n}: ${siteBy(e.site).name}…`; const b = $('#season [data-s="end"]'); if (b) b.textContent = sBusy; setTimeout(step, 15); return; }
      SE.report(SN); sBusy = ''; sSave(); S.select(); if (mode === 'season') { renderSeason(); window.scrollTo({ top: 0 }); }
    };
    setTimeout(step, 30);
  }
  $('#season').addEventListener('click', ev => {
    if (ev.target.id === 'seasonMap') { const r = ev.target.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 100, y = (ev.clientY - r.top) / r.height * 60; if (landAt(x, y) < 1.03) { sSel = WD.SITES[siteAt(x, y)].id; S.click(); renderSeason(); } return; }
    const b = ev.target.closest('[data-s]'); if (!b || b.disabled) return; unlockAudio();
    const k = b.dataset.s;
    if (k === 'new') { S.select(); sNew(document.querySelector('input[name=sfac]:checked').value, +$('#sTeams').value, +$('#sSize').value, +$('#sDays').value); toSeason(); }
    else if (k === 'home') { S.click(); goHome(); }
    else if (k === 'again' || k === 'abandon') { if (k === 'abandon' && !confirm('Abandon this season? It cannot be recovered.')) return; SN = null; sSave(); S.click(); toSeason(); }
    else if (k === 'end') { S.click(); sEndDay(); }
    else if (k === 'online' || k === 'refresh') { S.click(); oJoin(); renderSeason(); }
    else if (k === 'practice') { S.click(); oLeave(); toSeason(); }
    else if (k === 'auto') { oCall('POST', '/api/settings', { auto: b.checked }).then(oTake).catch(err => { ON.err = err.message; renderSeason(); }); }
    else if (k === 'attack') sAttack(sSel);
    else if (k.startsWith('go:')) { sSel = k.slice(3); sAttack(sSel); }
    else if (k.startsWith('watch:')) { S.click(); sWatch(+k.slice(6)); }
    else if (k === 'edit') { S.click(); sEdit = true; document.body.classList.add('sedit'); faction = sYou().faction; tonCap = SE.RULES.attCap; $('#tonCap').value = String(tonCap); drop = clone(SN.youDrop); mode = 'company'; $('#season').hidden = true; $('#company').hidden = false; setSteps(null); renderAll(); window.scrollTo({ top: 0 }); }
  });
  $('#sDone').addEventListener('click', () => { if (!drop.length || HP.dropTons(drop) > SE.RULES.attCap) { S.deny(); return; } S.select(); SN.youDrop = SE.strip(drop); sSave(); if (ON.on) oCall('PUT', '/api/company', { drop: SN.youDrop }).then(j => { oTake(j); if (mode === 'season') renderSeason(); }).catch(err => { ON.err = 'Your company was not saved on the server: ' + err.message; if (mode === 'season') renderSeason(); }); toSeason(); });

  // ============================================================ Gauntlet: a run of battles with one company
  let G = getJ('hp_gauntlet', null), gBattle = null, skirm = null, gShip = 'small', gBribe = 0;
  const gSave = () => setJ('hp_gauntlet', G);
  const LVL_P = l => 100 + 40 * l, LVL_M = l => 60 + 30 * l;
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const gTons = m => CH[m.build.chassis].tons;
  const gFit = m => !m.wrecked && m.hp[0] > 0.15 && m.hp[1] > 0.15;
  const gRepairCost = m => (m.wrecked ? gTons(m) * 3 : Math.round((1 - avg(m.hp)) * gTons(m) * 2.5));
  const gValue = m => Math.round(gTons(m) * 3 * (m.wrecked ? 0.2 : 0.5 + 0.5 * avg(m.hp)));
  const PLACES = ['Kiln Ridge', 'the Saltglass', 'Deepcut', 'Relay Nine', 'the Orchard Domes', 'Hollow Station', 'the Spillway', 'Cinder Flats', 'Marrow Pass', 'the Tithe Road'];
  const JOBS = ['Raid on', 'Hold', 'Sweep of', 'Push through', 'Night watch at', 'Relief of', 'Strike at'];
  function gMech(build, pilotId) { return { id: 'm' + (G.nid++), build: clone(build), hp: [1, 1, 1, 1, 1, 1, 1, 1], wrecked: false, xp: 0, level: 1, picks: 0, pilot: pilotId || null, go: true, plan: null }; }
  function gPilot(p) { const sch = HP.schoolOf(p); return Object.assign(clone(p), { id: 'p' + (G.nid++), xp: 0, level: 1, pts: 0, out: 0, fam: {}, battles: 0, kills: 0, school: sch, abil: [HP.BRANCHES[sch].list[0]], apick: 0 }); } // a Gauntlet pilot starts with one ability and learns more by level
  function gNew() {
    G = { faction, stage: 1, credits: 400, strikes: 0, mechs: [], pilots: [], hall: rnd(), offers: [], nid: 1, report: null, over: false };
    const hp_ = HP.makeHall(faction, rnd(), 6);
    if (commander) G.pilots.push(Object.assign(gPilot(commander), { commander: true, pay: 0 }));
    const nStart = { dir: 4, holds: 4, ash: 3, unb: 5 }[faction];
    for (const p of hp_) if (G.pilots.length < nStart) G.pilots.push(gPilot(p));
    const ids = { dir: ['sentinel', 'longreach', 'brigand', 'wren'], holds: ['rockbreaker', 'harrow', 'harrow', 'jackal'], ash: ['crucible', 'bulwark', 'jackal'], unb: ['wraith', 'harrow', 'brigand', 'jackal', 'wren'] }[faction];
    ids.forEach((id, i) => G.mechs.push(gMech(HP.stockBuild(id), G.pilots[i].id)));
    gOffers(); gSave();
  }
  function gOffers() {
    G.offers = [-1, 0, 1].map(diff => {
      const sites = WD.SITES.filter(x => x.kind === 'battle'), site = sites[Math.floor(Math.random() * sites.length)];
      const seed = rnd() % 1000000, mp = HP.makeMap(seed, { asym: true, biome: site.biome });
      const opp = FIDS[Math.floor(Math.random() * FIDS.length)];
      return { seed, diff, opp, weather: mp.weather, wind: mp.wind.str, garrison: mp.garrison, name: `${JOBS[Math.floor(Math.random() * JOBS.length)]} ${site.name.replace(/^The /, 'the ')}`, biome: site.biome,
        oppTons: Math.round((115 + 30 * G.stage) * [0.72, 1, 1.22][diff + 1] / 5) * 5, cap: Math.min(450, 200 + 25 * (G.stage - 1)), reward: Math.round((250 + 70 * G.stage) * [0.6, 1, 1.45][diff + 1] / 10) * 10 };
    });
  }
  function tuneChips(b) { return Object.entries(b.tunes || {}).filter(([k, v]) => v).map(([k, v]) => `<span class="chip ${v > 0 ? 'good' : 'bad'}" title="${esc(HP.TUNES[k].text)}${v < 0 ? ' (reversed)' : ''}">${esc(v > 0 ? HP.TUNES[k].name : HP.TUNES[k].scar)}${Math.abs(v) > 1 ? ' ×' + Math.abs(v) : ''}</span>`).join(''); }
  function renderHQ() {
    const el = $('#hq');
    if (!G) {
      el.innerHTML = `<section class="hqintro"><h2>Gauntlet</h2><p>One company, one run of battles that keep getting harder. Damage carries over until you pay to repair it. Pilots earn experience and skill points; mechs earn tuning. Salvage and contract pay are your only income. Three lost battles end the run.</p>
        <p>You start as <b style="color:${F[faction].color}">${esc(F[faction].name)}</b> with about 200 tonnes of mechs, a pilot for each${commander ? ' (your commander among them)' : ''} and 400 credits. Change faction on the skirmish screen first if you want another.</p>
        <p class="hint">Best run so far: stage ${getJ('hp_gauntlet_best', 0) || 'none yet'}.</p>
        <div class="btns"><button data-g="new" class="go small">Start a run</button><button data-g="exit" class="ghost">Back to skirmish</button></div></section>`;
      return;
    }
    const f = F[G.faction], selT = G.mechs.filter(m => m.go && gFit(m)).reduce((a, m) => a + gTons(m), 0);
    const pOf = id => G.pilots.find(p => p.id === id);
    const rep = G.report;
    const mcard = (m, i) => {
      const sp = HP.resolve(m.build), cost = gRepairCost(m), fit = gFit(m), p = pOf(m.pilot);
      const bars = m.hp.map((v, k) => `<i title="${HP.LOC_NAME[HP.LOCS[k]]}: ${Math.round(v * 100)}%" style="background:${hpCol(v)};opacity:${v <= 0 ? 0.5 : 1}"></i>`).join('');
      const popts = '<option value="">No pilot</option>' + G.pilots.map(q => `<option value="${q.id}"${q.id === m.pilot ? ' selected' : ''}${q.out > 0 ? ' disabled' : ''}>${esc(q.callsign)} · L${q.level}${q.out > 0 ? ' (hurt)' : ''}${(q.fam[m.build.chassis] || 0) ? ' · knows it' : ''}</option>`).join('');
      const ready = fit && p && p.out === 0;
      return `<article class="mcard"><div class="mhead"><canvas data-bpg="${i}" width="184" height="184"></canvas>
        <div><b>${esc(sp.name)}</b><div class="spec">${sp.cls}, ${sp.tons} t · mech level ${m.level}${m.level < 6 ? ` (${m.xp}/${LVL_M(m.level)})` : ''}</div><div class="spec">${esc(weaponList(sp))}${sp.equip.length ? ' · ' + esc(equipList(sp)) : ''}</div></div>
        <label class="chk gogo"><input type="checkbox" data-gg="${m.id}"${m.go && ready ? ' checked' : ''}${ready ? '' : ' disabled'}> <span>Deploy</span></label></div>
        <div class="hpbars">${bars}</div>
        <div class="stline ${m.wrecked ? 'bad' : fit ? '' : 'bad'}">${m.wrecked ? 'Wrecked: must be rebuilt' : fit ? `Armour ${Math.round(avg(m.hp) * 100)}%` : 'Too damaged to drop: repair first'}${!p ? ' · no pilot' : p.out > 0 ? ' · pilot hurt' : ''}</div>
        <div class="chips">${tuneChips(m.build)}</div>
        <label class="pl">Pilot<select data-ga="${m.id}">${popts}</select></label>
        ${m.picks > 0 ? `<div class="tunepick"><b>Tuning earned:</b> ${Object.entries(HP.TUNES).map(([k, t]) => `<button class="ghost" data-g="tune:${m.id}:${k}" title="${esc(t.text)}">${esc(t.name)}</button>`).join('')}</div>` : ''}
        <div class="hbtn"><button data-g="repair:${m.id}" ${cost > 0 && cost <= G.credits ? '' : 'disabled'}>${m.wrecked ? 'Rebuild' : 'Repair'}${cost ? ' (' + cost + ')' : ''}</button><button class="ghost" data-g="refit:${m.id}" ${m.wrecked || G.credits < 30 ? 'disabled' : ''}>Refit (30)</button>${Object.values(m.build.tunes || {}).some(v => v < 0) ? `<button class="ghost" data-g="overhaul:${m.id}" ${G.credits >= 80 ? '' : 'disabled'}>Overhaul a scar (80)</button>` : ''}<button class="ghost" data-g="sell:${m.id}">Sell (+${gValue(m)})</button></div></article>`;
    };
    const pcard = p => `<div class="pcard"><div><b>${esc(p.callsign)}</b> ${esc(p.surname)}${p.commander ? ' (you)' : ''} <span class="pay">level ${p.level}${p.level < 10 ? ` · ${p.xp}/${LVL_P(p.level)}` : ''}</span></div>
      <div class="xpbar"><i style="width:${p.level < 10 ? Math.min(100, p.xp / LVL_P(p.level) * 100) : 100}%"></i></div>
      <div class="pstats">${Object.entries(HP.STATS).map(([k, n]) => `<span title="${esc(n + ': ' + HP.STAT_TEXT[k])}">${n.slice(0, 3)} <b>${p[k]}</b>${p.pts > 0 && p[k] < 5 ? `<button class="plus" data-g="pstat:${p.id}:${k}" aria-label="Raise ${n}">+</button>` : ''}</span>`).join(' ')}</div>
      <div class="chips">${traitChips(p)}</div>${abilLine(p)}
      ${p.apick > 0 && HP.nextAbilities(p).length ? `<div class="learn"><b class="good">Learn an ability:</b> ${HP.nextAbilities(p).map(a => { const br = Object.values(HP.BRANCHES).find(x => x.list.includes(a)); return `<button class="plus wide2" data-g="learn:${p.id}:${a}" title="${esc(HP.ABILITIES[a].text)}">${esc(HP.ABILITIES[a].name)} <small>${esc(br.name)}</small></button>`; }).join(' ')}${p.traits.some(t => HP.FLAWS[t]) ? ` <button class="plus wide2" data-g="aflaw:${p.id}">or work off a flaw</button>` : ''}</div>` : p.abil && p.level < 6 ? `<div class="hint">Next ability at level ${HP.ABILITY_LEVELS.find(l => l > p.level)}.</div>` : ''}
      <div class="bio">${p.out > 0 ? `<b class="bad">Hurt: out for ${p.out} more battle${p.out > 1 ? 's' : ''}.</b> ` : ''}${p.pts > 0 ? `<b class="good">${p.pts} skill point${p.pts > 1 ? 's' : ''} to spend.</b> ` : ''}${p.battles} battle${p.battles === 1 ? '' : 's'}, ${p.kills} kill${p.kills === 1 ? '' : 's'}.${p.pts >= 3 && p.traits.some(t => HP.FLAWS[t]) ? ` <button class="plus wide2" data-g="unflaw:${p.id}">Work off a flaw (3 points)</button>` : ''}</div>
      ${p.commander ? '' : `<button class="ghost small" data-g="dismiss:${p.id}">Dismiss</button>`}</div>`;
    const offer = (c, k) => { const over = selT > c.cap; return `<div class="ocard"><b>${esc(c.name)}</b><span class="spec">${['Easier', 'Standard', 'Harder'][c.diff + 1]} · against ${esc(F[c.opp].short)}, about ${c.oppTons} t</span>
      <span class="spec">${esc(HP.BIOMES[c.biome || 'temperate'].name)} · ${esc(HP.WEATHER[c.weather].name)}, ${HP.WIND_NAME[c.wind].toLowerCase()}${c.garrison ? ' · garrison at the relay' : ''}</span>
      <span>Your limit <b>${c.cap} t</b> · pays <b>${c.reward}</b> for a win</span>
      <button data-g="accept:${k}" ${selT > 0 && !over ? '' : 'disabled'}>${selT === 0 ? 'Select mechs first' : over ? `${selT - c.cap} t over the limit` : 'Take the contract'}</button></div>`; };
    const hallP = HP.makeHall(G.faction, G.hall, 5).filter(p => !G.pilots.some(q => q.callsign === p.callsign));
    el.innerHTML = `<div class="hqtop"><div><h2 style="color:${f.color}">Gauntlet · stage ${G.stage}</h2><span class="spec">${esc(f.name)} · ${3 - G.strikes} defeat${3 - G.strikes === 1 ? '' : 's'} left before the run ends</span></div>
        <div class="cred"><b>${G.credits}</b> credits</div>
        <div class="btns"><button class="ghost" data-g="abandon">Abandon run</button><button class="ghost" data-g="exit">Back to skirmish</button></div></div>
      ${rep ? `<section class="report ${rep.won ? 'won' : rep.draw ? '' : 'lost'}"><h3>After action: ${esc(rep.title)} · ${rep.won ? 'victory' : rep.draw ? 'draw' : 'defeat'}</h3><p>Contract pay <b>${rep.pay}</b>, salvage lifted <b>${rep.haul}</b>${rep.field ? `, stripped from enemy wrecks <b>${rep.field}</b>` : ''}${rep.spent ? `, requisition spent ${rep.spent}` : ''}.</p>${rep.lines.length ? `<ul>${rep.lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>` : ''}
      ${G.over ? `<section class="report lost"><h3>The run is over</h3><p>Three defeats. You reached stage ${G.stage} with ${G.credits} credits. Best so far: stage ${getJ('hp_gauntlet_best', G.stage)}.</p><button data-g="new" class="go small">Start a new run</button></section>` : `
      ${gStuck() ? `<section class="report lost"><h3>Nothing fit to drop</h3><p>No mech with a healthy pilot can deploy, and you cannot afford to fix that. Your faction will advance 350 credits and patch up your pilots, but it goes on your record as a defeat.</p><button data-g="loan">Take the emergency loan</button></section>` : ''}
      <section><h3>Contracts <span class="hint">Selected: ${selT} t of mechs</span></h3>
        <div class="reqline"><label>Salvage ship<select data-gs="ship">${Object.entries(HP.SHIPS).map(([k, x]) => `<option value="${k}"${k === gShip ? ' selected' : ''}>${x.name}: lifts ${x.cap} t${x.cost ? ' (' + x.cost + ')' : ''}</option>`).join('')}</select></label>
        <label>If there is a garrison<select data-gs="bribe">${Object.entries(HP.BRIBES).map(([k, b]) => `<option value="${k}"${+k === gBribe ? ' selected' : ''}>${b.name}${b.cost ? ' (' + b.cost + ')' : ''}</option>`).join('')}</select></label></div>
        <div class="offers">${G.offers.map(offer).join('')}</div></section>`}
      <section><h3>Hangar <span class="hint">${G.mechs.length} mech${G.mechs.length === 1 ? '' : 's'} · tick Deploy for the ones to take</span></h3><div class="drop">${G.mechs.map(mcard).join('') || '<div class="empty">No mechs. Buy one below.</div>'}</div></section>
      <section><h3>Pilots <span class="hint">${G.pilots.length} of 8</span></h3><div class="hall">${G.pilots.map(pcard).join('')}</div></section>
      <section><h3>Hiring hall</h3><div class="hall">${hallP.map(p => `<div class="pcard"><div><b>${esc(p.callsign)}</b> ${esc(p.surname)} <span class="pay">hire for ${p.pay}</span></div><div class="bio">${esc(p.bio)}</div><div class="pstats">${statLine(p)}</div><div class="chips">${traitChips(p)}</div><div class="abls"><b>${esc(HP.BRANCHES[HP.schoolOf(p)].name)}</b> starts with ${esc(HP.ABILITIES[HP.BRANCHES[HP.schoolOf(p)].list[0]].name)}</div><button class="ghost small" data-g="hire:${esc(p.callsign)}" ${G.credits >= p.pay && G.pilots.length < 8 ? '' : 'disabled'}>Hire</button></div>`).join('') || '<div class="empty">Nobody new today.</div>'}</div></section>
      <section><h3>Mech market</h3><div class="hangar">${F[G.faction].mechs.map(id => { const d = D[id], cost = d.tons * 6; return `<div class="hcard"><canvas data-bps2="${id}" width="184" height="184"></canvas><div><b>${esc(d.name)}</b><div class="spec">${d.cls}, ${d.tons} t, armour ${d.armor}</div><div class="blurb">${esc(d.blurb)}</div></div><div class="w">${esc(weaponList(d))}</div><div class="hbtn"><button data-g="buy:${id}" ${G.credits >= cost ? '' : 'disabled'}>Buy (${cost})</button></div></div>`; }).join('')}</div></section>`;
    el.querySelectorAll('canvas[data-bpg]').forEach(c => thumb(c, HP.resolve(G.mechs[+c.dataset.bpg].build), F[G.faction].color));
    el.querySelectorAll('canvas[data-bps2]').forEach(c => thumb(c, D[c.dataset.bps2], F[G.faction].color));
  }
  function gStuck() {
    if (!G || G.over) return false;
    const healthy = G.pilots.some(p => p.out === 0);
    if (G.mechs.some(m => gFit(m)) && healthy) return false;
    const cheapest = Math.min(...G.mechs.map(gRepairCost).filter(c => c > 0), ...F[G.faction].mechs.map(id => CH[id].tons * 6));
    return !healthy || G.credits < cheapest;
  }
  function toHQ() {
    if (gBattle && !gBattle.fought) { G.credits += gBattle.spent; gSave(); } // backed out before launching: requisition refunded
    if (!skirm) skirm = { faction, drop, oppFaction, oppDrop, tonCap, mirrored, neutralsOn, weatherSel, biomeSel, bribe, ship, seed: $('#seed').value }; // remember the skirmish set-up
    gBattle = null; if (SB) { SB = null; mapKey = ''; } $('#season').hidden = true; mode = 'hq'; if (P) P.playing = false;
    $('#field').hidden = true; $('#company').hidden = true; $('#hq').hidden = false; $('#backDeploy').hidden = false;
    A.music.setLevel(0); A.wind(0); A.rain(0);
    if (G) { faction = G.faction; setColours(); A.music.setTheme(faction); }
    $('#home').hidden = true; setSteps('gauntlet', 0);
    renderHQ(); window.scrollTo({ top: 0 });
  }
  function gExit() { // back to the skirmish screen with its own settings
    if (skirm) { faction = skirm.faction; drop = skirm.drop; oppFaction = skirm.oppFaction; oppDrop = skirm.oppDrop; tonCap = skirm.tonCap; mirrored = skirm.mirrored; neutralsOn = skirm.neutralsOn; weatherSel = skirm.weatherSel; biomeSel = skirm.biomeSel || ''; $('#biomeSel').value = biomeSel; bribe = skirm.bribe; ship = skirm.ship; $('#seed').value = skirm.seed; $('#mirrored').checked = mirrored; $('#neutralsOn').checked = neutralsOn; $('#weatherSel').value = weatherSel; $('#tonCap').value = String(tonCap); skirm = null; }
    if (SB) { SB = null; mapKey = ''; } sEdit = false; document.body.classList.remove('sedit'); $('#season').hidden = true;
    gBattle = null; MS = null; mode = 'company'; $('#world').hidden = true; $('#hq').hidden = true; $('#home').hidden = true; $('#field').hidden = true; $('#company').hidden = false; renderAll();
  }
  function gStart(k) {
    const c = G.offers[k]; const sel = G.mechs.filter(m => m.go && gFit(m) && G.pilots.some(p => p.id === m.pilot && p.out === 0));
    const spent = HP.SHIPS[gShip].cost + (c.garrison ? HP.BRIBES[gBribe].cost : 0);
    if (!sel.length || sel.reduce((a, m) => a + gTons(m), 0) > c.cap) { S.deny(); return; }
    if (spent > G.credits) { S.deny(); return; }
    if (!skirm) skirm = { faction, drop, oppFaction, oppDrop, tonCap, mirrored, neutralsOn, weatherSel, biomeSel, bribe, ship, seed: $('#seed').value };
    G.credits -= spent; gSave();
    gBattle = { c, spent, fought: false };
    faction = G.faction; tonCap = c.cap; mirrored = false; neutralsOn = true; weatherSel = ''; biomeSel = c.biome || ''; bribe = c.garrison ? gBribe : 0; ship = gShip; $('#seed').value = c.seed;
    oppFaction = c.opp; oppWx = HP.makeMap(c.seed, { asym: true, biome: c.biome || undefined }).weather; oppDrop = HP.autoDrop(c.opp, c.seed ^ 77, c.oppTons, { weather: oppWx });
    const boost = Math.floor((G.stage - 1) / 3); oppDrop.forEach(p => { p.pilot.gun = Math.min(5, p.pilot.gun + boost); p.pilot.pil = Math.min(5, p.pilot.pil + Math.floor(boost / 2)); });
    drop = sel.map(m => {
      const q = G.pilots.find(p => p.id === m.pilot), pilot = clone(q); pilot.fam = q.fam[m.build.chassis] || 0;
      const p = HP.defaultPlan(clone(m.build), pilot, faction);
      if (m.plan) Object.assign(p, clone(m.plan));
      p.ability = HP.fitAbility(q, p.ability, !!m.build.jump, p.role);
      p.obj = (p.obj || []).filter(o => o.t !== 'escort'); if (!p.obj.length) p.obj = [{ t: 'take', p: 'C' }, { t: 'hunt' }];
      p.hpFrac = m.hp.slice(); p.gid = m.id; p.pid = q.id; p.hex = -1; p.podDrop = false; p.delay = 0; return p;
    });
    if (drop.length >= 3 && !sel.some(m => m.plan)) { const li = drop.reduce((b, p, i) => (CH[p.design].tons < CH[drop[b].design].tons ? i : b), 0); drop[li].obj = [{ t: 'secure' }, { t: 'take', p: 'C' }]; }
    setColours(); $('#hq').hidden = true; S.select(); enterField();
  }
  function gResolve() { // called the moment a Gauntlet battle is launched: the result stands
    const c = gBattle.c, res = R.result, won = res.winner === 0, draw = res.winner < 0;
    gBattle.fought = true;
    const pay = Math.round(c.reward * (won ? 1 : draw ? 0.5 : 0.25)), haul = R.haul[0].value;
    const field = won ? Math.round(0.3 * R.units.filter(u => u.side === 1 && u.kind === 'mech' && !u.alive).reduce((a, u) => a + u.tons, 0)) : 0; // the winner strips the enemy wrecks
    const rep = { title: c.name, won, draw, pay, haul, field, spent: gBattle.spent, lines: [] };
    G.credits += pay + haul + field;
    const mine = R.units.filter(u => u.side === 0 && u.kind === 'mech'), fought = new Set();
    mine.forEach((u, i) => {
      const pl = drop[i], m = G.mechs.find(x => x.id === pl.gid), p = G.pilots.find(x => x.id === pl.pid); if (!m) return;
      const o = (R.ticks * R.N + u.id) * R.S + 6;
      m.hp = Array.from({ length: 8 }, (_, k2) => Math.max(0, Math.min(1, R.frames[o + k2] / u.hpMax[k2])));
      m.plan = { role: pl.role, target: pl.target, heat: pl.heat, ability: pl.ability, rules: pl.rules, obj: pl.obj };
      if (!u.alive) { m.wrecked = true; m.go = false; rep.lines.push(`${m.build.name} was destroyed and must be rebuilt.`); }
      m.xp += 15 + Math.round(u.stats.dealt / 40) + (u.alive ? 10 : 0);
      while (m.level < 6 && m.xp >= LVL_M(m.level)) { m.xp -= LVL_M(m.level); m.level++; m.picks++; rep.lines.push(`${m.build.name} reached mech level ${m.level}: choose a tuning.`); }
      if (!p) return; fought.add(p.id);
      p.xp += 20 + Math.round(u.stats.dealt / 25) + 25 * u.stats.kills + 20 * u.stats.caps + (won ? 25 : 0); p.battles++; p.kills += u.stats.kills;
      p.fam[m.build.chassis] = Math.min(3, (p.fam[m.build.chassis] || 0) + 1);
      while (p.level < 10 && p.xp >= LVL_P(p.level)) { p.xp -= LVL_P(p.level); p.level++; p.pts++; const ab = p.abil && HP.ABILITY_LEVELS.includes(p.level); if (ab) p.apick = (p.apick || 0) + 1; rep.lines.push(`${p.callsign} reached level ${p.level}: a skill point to spend${ab ? ', and a new ability to learn' : ''}.`); }
      if (!u.alive) {
        const head = R.events.some(e => e.type === 'loc' && e.u === u.id && e.loc === 'H');
        if (Math.random() < (head ? 0.9 : 0.45) * (m.build.equip.includes('cockpit') ? 0.5 : 1)) { p.out = head ? 2 : 1; rep.lines.push(`${p.callsign} was hurt ejecting: out for ${p.out} battle${p.out > 1 ? 's' : ''}.`); }
      }
    });
    for (const p of G.pilots) if (!fought.has(p.id) && p.out > 0) p.out--;
    if (won) G.stage++; else if (!draw) G.strikes++;
    if (G.strikes >= 3) G.over = true;
    setJ('hp_gauntlet_best', Math.max(getJ('hp_gauntlet_best', 0), G.stage));
    G.hall = rnd(); G.report = rep; gOffers(); gSave();
  }
  $('#hq').addEventListener('click', e => {
    const b = e.target.closest('[data-g]'); if (!b) return; unlockAudio();
    const [act, id, arg] = b.dataset.g.split(':');
    const m = G && G.mechs.find(x => x.id === id), p = G && G.pilots.find(x => x.id === id);
    if (act === 'new') { gNew(); S.select(); }
    else if (act === 'exit') { S.click(); gExit(); return; }
    else if (act === 'abandon') { if (b.dataset.sure) { G = null; setJ('hp_gauntlet', null); S.click(); } else { b.dataset.sure = '1'; b.textContent = 'Really abandon? Click again'; return; } }
    else if (act === 'accept') { gStart(+id); return; }
    else if (act === 'loan' && gStuck()) { G.credits += 350; G.strikes++; G.pilots.forEach(q => { q.out = 0; }); if (G.strikes >= 3) G.over = true; G.report = null; S.select(); }
    else if (act === 'repair' && m) { const cost = gRepairCost(m); if (cost > G.credits) { S.deny(); return; } G.credits -= cost; if (m.wrecked) { const ks = Object.keys(HP.TUNES), k2 = ks[Math.floor(Math.random() * ks.length)]; m.build.tunes = m.build.tunes || {}; m.build.tunes[k2] = (m.build.tunes[k2] || 0) - 1; } m.hp = [1, 1, 1, 1, 1, 1, 1, 1]; m.wrecked = false; m.go = true; S.weld(0); }
    else if (act === 'sell' && m) { if (b.dataset.sure) { G.credits += gValue(m); G.mechs = G.mechs.filter(x => x !== m); S.select(); } else { b.dataset.sure = '1'; b.textContent = 'Sell? Click again'; return; } }
    else if (act === 'refit' && m) { S.click(); openLab(clone(m.build), null); lab.onSave = nb => { nb.tunes = m.build.tunes; m.build = nb; G.credits -= 30; m.plan = null; gSave(); renderHQ(); }; renderLabStats(); return; }
    else if (act === 'overhaul' && m && G.credits >= 80) { const k2 = Object.keys(m.build.tunes || {}).find(k3 => m.build.tunes[k3] < 0); if (k2) { m.build.tunes[k2]++; G.credits -= 80; S.weld(0); } }
    else if (act === 'tune' && m && m.picks > 0) { m.build.tunes = m.build.tunes || {}; m.build.tunes[arg] = (m.build.tunes[arg] || 0) + 1; m.picks--; S.select(); }
    else if (act === 'pstat' && p && p.pts > 0 && p[arg] < 5) { p[arg]++; p.pts--; S.select(); }
    else if (act === 'learn' && p && p.apick > 0 && HP.nextAbilities(p).includes(arg)) { p.abil.push(arg); p.apick--; S.select(); }
    else if (act === 'aflaw' && p && p.apick > 0) { const fl = p.traits.find(t => HP.FLAWS[t]); if (fl) { p.traits = p.traits.filter(t => t !== fl); p.apick--; S.select(); } }
    else if (act === 'unflaw' && p && p.pts >= 3) { const fl = p.traits.find(t => HP.FLAWS[t]); p.traits = p.traits.filter(t => t !== fl); p.pts -= 3; S.select(); }
    else if (act === 'dismiss' && p) { if (b.dataset.sure) { G.pilots = G.pilots.filter(x => x !== p); G.mechs.forEach(x => { if (x.pilot === p.id) x.pilot = null; }); S.click(); } else { b.dataset.sure = '1'; b.textContent = 'Dismiss? Click again'; return; } }
    else if (act === 'hire') { const q = HP.makeHall(G.faction, G.hall, 5).find(x => x.callsign === id); if (!q || G.credits < q.pay || G.pilots.length >= 8) { S.deny(); return; } G.credits -= q.pay; G.pilots.push(gPilot(q)); S.select(); }
    else if (act === 'buy') { const cost = CH[id].tons * 6; if (G.credits < cost) { S.deny(); return; } G.credits -= cost; G.mechs.push(gMech(HP.stockBuild(id), null)); S.select(); }
    if (G) gSave(); renderHQ();
  });
  $('#hq').addEventListener('change', e => {
    const el = e.target; if (!G) return;
    if (el.dataset.gg) { const m = G.mechs.find(x => x.id === el.dataset.gg); if (m) m.go = el.checked; }
    else if (el.dataset.ga) { const m = G.mechs.find(x => x.id === el.dataset.ga); G.mechs.forEach(x => { if (x !== m && x.pilot === el.value && el.value) x.pilot = null; }); if (m) { m.pilot = el.value || null; m.go = true; } }
    else if (el.dataset.gs === 'ship') gShip = el.value; else if (el.dataset.gs === 'bribe') gBribe = +el.value;
    else return;
    S.click(); gSave(); renderHQ();
  });


  // ============================================================ the world map and the Landfall campaign
  const WD = window.HPWorld;
  let MS = null, wSel = 'landfall';
  let LF = getJ('hp_landfall', { done: [], recruit: null });
  const siteBy = id => WD.SITES.find(x => x.id === id);
  const mOpen = m => { const i = WD.MISSIONS.indexOf(m); return i === 0 || LF.done.includes(WD.MISSIONS[i - 1].id); };
  const DACE = '<svg class="dace-face" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#3a3f33" stroke="#e3a02c" stroke-width="2"/><path d="M14 27 Q32 8 50 27 L50 30 L14 30 Z" fill="#6b5a3a" stroke="#1b1a14" stroke-width="2"/><rect x="12" y="28" width="40" height="5" rx="2" fill="#4c402b" stroke="#1b1a14" stroke-width="1.5"/><circle cx="24" cy="38" r="5" fill="#cfe6ee" stroke="#1b1a14" stroke-width="2"/><circle cx="40" cy="38" r="5" fill="#cfe6ee" stroke="#1b1a14" stroke-width="2"/><path d="M29 38h6" stroke="#1b1a14" stroke-width="2"/><path d="M18 46 Q32 62 46 46 Q40 52 32 50 Q24 52 18 46Z" fill="#d8d3c4" stroke="#1b1a14" stroke-width="1.5"/></svg>';
  const snap = () => ({ faction, drop, oppFaction, oppDrop, tonCap, mirrored, neutralsOn, weatherSel, biomeSel, bribe, ship, seed: $('#seed').value });
  function toWorld() {
    if (!skirm) skirm = snap();
    MS = null; gBattle = null; if (SB) { SB = null; mapKey = ''; } $('#season').hidden = true; mode = 'world'; if (P) P.playing = false;
    $('#field').hidden = true; $('#company').hidden = true; $('#hq').hidden = true; $('#world').hidden = false; $('#tip').hidden = true; $('#autoDeploy').hidden = false; $('#clearDeploy').hidden = false;
    A.music.setLevel(0); A.wind(0); A.rain(0);
    faction = skirm.faction; setColours(); $('#home').hidden = true; setSteps(null);
    renderWorld(); window.scrollTo({ top: 0 });
  }
  // The world map: a paper atlas of Verge. Each location owns a territory, drawn with its terrain.
  const ATLAS = { W: 0, H: 0, base: null, owner: null, edge: null, hi: null, hiFor: -1, labels: null };
  const PAPER = { temperate: '#c3d09a', forest: '#9dba84', desert: '#ead9a8', tundra: '#f1f3ee', badlands: '#c9a78d', mountain: '#cfc9b4', delta: '#b2d2bd', city: '#d3cfc2' };
  const RELIEF = { mountain: 1, badlands: 0.75, tundra: 0.5, forest: 0.4, temperate: 0.3, desert: 0.4, delta: 0.12, city: 0.12 };
  const wNoise = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
  function wSmooth(x, y) { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; const a = wNoise(x0, y0), b = wNoise(x0 + 1, y0), c = wNoise(x0, y0 + 1), d = wNoise(x0 + 1, y0 + 1); const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; }
  const coastR = th => 1 + 0.10 * Math.sin(3 * th + 1) + 0.06 * Math.sin(7 * th + 2) + 0.04 * Math.sin(13 * th);
  const landAt = (x, y) => { const nx = (x - 50) / 47, ny = (y - 30) / 27.5; return Math.hypot(nx, ny) / coastR(Math.atan2(ny, nx)); }; // under 1 = land
  function siteAt(x, y) { // whose territory is this point in (borders wobble a little so they look drawn, not ruled)
    const wx = x + (wSmooth(x * 0.35, y * 0.35) - 0.5) * 5, wy = y + (wSmooth(x * 0.35 + 40, y * 0.35 + 17) - 0.5) * 5;
    let best = 0, bd = 1e9; for (let i = 0; i < WD.SITES.length; i++) { const s = WD.SITES[i], d = (s.x - wx) ** 2 + (s.y - wy) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  // The atlas is painted once at the real pixel size of the screen, so it stays sharp on large and high-density monitors.
  // The atlas for this width, built if needed, and rebuilt if the browser has thrown its picture away (seen as a blank map).
  // After the browser resets its graphics (the page flashes grey), a canvas comes back empty: draw it again. (Do not cancel 'contextlost' on a 2D canvas: that stops the browser restoring it.)
  function keepCanvas(c, redraw) { if (c._kept) return; c._kept = 1; c.addEventListener('contextrestored', () => { if (c.isConnected) redraw(); }); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (mode === 'world') drawWorld(); if (mode === 'season' && SN) drawSeasonMap(); });
  function atlasFor(want) {
    if (ATLAS.base && ATLAS.W === want) { try { if (ATLAS.base.getContext('2d').getImageData(ATLAS.W >> 1, ATLAS.H >> 1, 1, 1).data[3] === 0) ATLAS.base = null; } catch (e) { ATLAS.base = null; } }
    if (!ATLAS.base || ATLAS.W !== want) buildAtlas(want);
  }
  function buildAtlas(W) {
    const H = Math.round(W * 0.6), k = W / 100, aa = 1 / k;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); // kept in ordinary memory: a canvas on the graphics card can be wiped by the browser
    const img = g.createImageData(W, H), D8 = img.data, owner = new Int8Array(W * H).fill(-1), edge = new Uint8Array(W * H);
    const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const S_ = WD.SITES, nS = S_.length, sx = S_.map(s => s.x), sy = S_.map(s => s.y), sreg = S_.map(s => s.region), scol = S_.map(s => rgb(PAPER[s.biome])), samp = S_.map(s => RELIEF[s.biome] || 0.3);
    // smooth fields on a coarse grid, read back with interpolation
    const Q = 4, GW = Math.ceil(W / Q) + 2, GH = Math.ceil(H / Q) + 2, n2 = GW * GH;
    const fWx = new Float32Array(n2), fWy = new Float32Array(n2), fLa = new Float32Array(n2), fN = new Float32Array(n2), fHt = new Float32Array(n2), fRel = new Float32Array(n2);
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const x = gx * Q / k, y = gy * Q / k, i = gy * GW + gx;
      fWx[i] = x + (wSmooth(x * 0.35, y * 0.35) - 0.5) * 5; fWy[i] = y + (wSmooth(x * 0.35 + 40, y * 0.35 + 17) - 0.5) * 5;
      fLa[i] = landAt(x, y); fN[i] = wSmooth(x * 0.9, y * 0.9);
      fHt[i] = wSmooth(x * 0.5 + 9, y * 0.5 + 3) * 0.55 + wSmooth(x * 1.2 + 31, y * 1.2 + 7) * 0.3 + wSmooth(x * 2.7 + 5, y * 2.7 + 11) * 0.15;
    }
    const st = Math.max(1, Math.round(0.35 * k / Q)); // relief: light from the north-west
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { const a = fHt[Math.max(0, gy - st) * GW + Math.max(0, gx - st)], b = fHt[Math.min(GH - 1, gy + st) * GW + Math.min(GW - 1, gx + st)]; fRel[gy * GW + gx] = (b - a) * 3.2; }
    const INK = [58, 48, 34], SAND = [238, 227, 190];
    for (let py = 0; py < H; py++) {
      const gyf = py / Q, gy0 = gyf | 0, ty = gyf - gy0, y = py / k;
      for (let px = 0; px < W; px++) {
        const gxf = px / Q, gx0 = gxf | 0, tx = gxf - gx0, i00 = gy0 * GW + gx0, x = px / k;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const la = fLa[i00] * w00 + fLa[i00 + 1] * w10 + fLa[i00 + GW] * w01 + fLa[i00 + GW + 1] * w11;
        const cd = Math.abs(la - 1) * Math.hypot(x - 50, y - 30) / la; // distance to the coast, in map units
        const grain = (((px * 374761393 + py * 668265263) ^ (px * 1274126177)) >>> 24) / 255 - 0.5;
        const o = (py * W + px) * 4; let r, gg, b;
        if (la < 1) {
          const wx = fWx[i00] * w00 + fWx[i00 + 1] * w10 + fWx[i00 + GW] * w01 + fWx[i00 + GW + 1] * w11, wy = fWy[i00] * w00 + fWy[i00 + 1] * w10 + fWy[i00 + GW] * w01 + fWy[i00 + GW + 1] * w11;
          let d1 = 1e9, d2 = 1e9, i1 = 0, i2 = 0;
          for (let s = 0; s < nS; s++) { const dx = sx[s] - wx, dy = sy[s] - wy, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = s; } else if (d < d2) { d2 = d; i2 = s; } }
          const bd = (Math.sqrt(d2) - Math.sqrt(d1)) * 0.5, far = sreg[i1] !== sreg[i2];
          owner[py * W + px] = i1; edge[py * W + px] = Math.min(255, Math.min(bd, cd) * 32);
          const col = scol[i1], nz = fN[i00] * w00 + fN[i00 + 1] * w10 + fN[i00 + GW] * w01 + fN[i00 + GW + 1] * w11, rel = fRel[i00] * w00 + fRel[i00 + 1] * w10 + fRel[i00 + GW] * w01 + fRel[i00 + GW + 1] * w11;
          let m = (0.95 + 0.09 * nz) * (1 + Math.max(-0.22, Math.min(0.22, rel * samp[i1]))) + grain * 0.035;
          const band = Math.max(0, 1 - bd / (far ? 1.5 : 0.9)); m *= 1 - (far ? 0.2 : 0.11) * band * band; // a darker wash along each border, as on a political map
          r = col[0] * m; gg = col[1] * m; b = col[2] * m;
          if (cd < 0.7) { const t = (1 - cd / 0.7) * 0.6; r += (SAND[0] - r) * t; gg += (SAND[1] - gg) * t; b += (SAND[2] - b) * t; }
          const wl = far ? 0.15 : 0.075, cov = Math.max(0, Math.min(1, (wl - bd) / aa + 0.5)) * (far ? 0.72 : 0.5);
          if (cov > 0) { r += (INK[0] - r) * cov; gg += (INK[1] - gg) * cov; b += (INK[2] - b) * cov; }
        } else {
          const t = Math.min(1, cd / 8), nz = fN[i00] * w00 + fN[i00 + 1] * w10 + fN[i00 + GW] * w01 + fN[i00 + GW + 1] * w11, m = 0.975 + 0.05 * nz + grain * 0.03;
          r = (212 - 44 * t) * m; gg = (228 - 30 * t) * m; b = (226 - 16 * t) * m;
          for (let q = 0; q < 4; q++) { const lc = 0.5 + q * 0.62 + q * q * 0.1, cov = Math.max(0, Math.min(1, (0.045 - Math.abs(cd - lc)) / aa + 0.5)) * (0.34 - q * 0.075); if (cov > 0) { r += (70 - r) * cov; gg += (110 - gg) * cov; b += (130 - b) * cov; } } // waterlines following the coast
        }
        const cc = Math.max(0, Math.min(1, (0.13 - cd) / aa + 0.5)) * 0.88; if (cc > 0) { r += (INK[0] - r) * cc; gg += (INK[1] - gg) * cc; b += (INK[2] - b) * cc; }
        D8[o] = r; D8[o + 1] = gg; D8[o + 2] = b; D8[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
    // where the labels will go, so the drawn terrain keeps clear of them
    const labels = placeLabels(g);
    // region names, large and faint, placed where they crowd the place names least
    const regs = [];
    for (const [rid, reg] of Object.entries(WD.REGIONS)) {
      if (rid === 'core') continue; let best = null, bs = -1e9;
      const ss = S_.filter(x => x.region === rid), cx = ss.reduce((a, x) => a + x.x, 0) / ss.length, cy = ss.reduce((a, x) => a + x.y, 0) / ss.length;
      const txt0 = reg.name.replace(/^The /, '').toUpperCase().split('').join('\u200a\u200a'); g.font = 'italic 600 1.9px Georgia, "Times New Roman", serif'; const tw = g.measureText(txt0).width / 2 + 0.3;
      for (let y = 4; y < 57; y += 1) for (let x = 6; x < 94; x += 1) {
        if (landAt(x - tw, y) > 0.97 || landAt(x + tw, y) > 0.97) continue;
        let inside = 0; for (const q of [-1, -0.5, 0, 0.5, 1]) if (S_[siteAt(x + q * tw, y)].region === rid) inside++; if (inside < 4) continue;
        const b = { x0: x - tw, x1: x + tw, y0: y - 1.3, y1: y + 1.3 }; let bad = false;
        for (const L of labels) if (b.x0 < L.x1 + 0.4 && b.x1 > L.x0 - 0.4 && b.y0 < L.y1 && b.y1 > L.y0) { bad = true; break; }
        if (!bad) for (const s of S_) if (b.x0 < s.x + 2.6 && b.x1 > s.x - 1.6 && b.y0 < s.y + 1.4 && b.y1 > s.y - 2.8) { bad = true; break; }
        if (bad) continue;
        const sc = inside - Math.hypot(x - cx, y - cy) * 0.2; if (sc > bs) { bs = sc; best = [x, y]; }
      }
      if (!best) continue;
      regs.push({ txt: txt0, x: best[0], y: best[1] }); labels.push({ x0: best[0] - tw, x1: best[0] + tw, y0: best[1] - 1.1, y1: best[1] + 1.1, region: true });
      continue;
      const txt = reg.name.replace(/^The /, '').toUpperCase().split('').join('  ');
      g.font = 'italic 600 1.9px Georgia, "Times New Roman", serif'; g.lineWidth = 0.35; g.strokeStyle = 'rgba(250,244,226,0.35)'; g.strokeText(txt, best[0], best[1]); g.fillStyle = 'rgba(58,44,30,0.42)'; g.fillText(txt, best[0], best[1]);
    }
    const clear = (x, y, pad) => { for (const s of S_) if (Math.hypot(s.x - x, s.y - y) < 2.3 + pad) return false; for (const L of labels) if (x > L.x0 - pad && x < L.x1 + pad && y > L.y0 - pad && y < L.y1 + pad) return false; return true; };
    // the river that built the delta, from the mountains to the sea
    const river = () => { g.beginPath(); g.moveTo(74, 16); g.bezierCurveTo(66, 26, 74, 34, 68, 42); g.bezierCurveTo(66, 46, 70, 50, 69, 56.5); };
    river(); g.strokeStyle = 'rgba(52,84,104,0.75)'; g.lineWidth = 0.52; g.stroke(); river(); g.strokeStyle = '#a9cbd6'; g.lineWidth = 0.32; g.stroke();
    // terrain drawn in each territory: a jittered grid, painted from the top down so things overlap properly
    const r = rng(4242), cell = 1.75, G = [];
    for (let cy = 1; cy < 60 / cell - 1; cy++) for (let cx = 1; cx < 100 / cell - 1; cx++) {
      const x = (cx + 0.15 + r() * 0.7) * cell, y = (cy + 0.15 + r() * 0.7) * cell, j = r(), j2 = r();
      if (landAt(x, y) > 0.955 || !clear(x, y, 0.5)) continue;
      G.push([x, y, j, j2, S_[siteAt(x, y)].biome]);
    }
    G.sort((a, b) => a[1] - b[1]);
    const INKC = 'rgba(52,44,32,0.8)'; g.lineWidth = 0.1;
    const tree = (x, y, rad, dark) => { g.beginPath(); g.ellipse(x + rad * 0.3, y + rad * 0.75, rad * 0.9, rad * 0.4, 0, 0, 7); g.fillStyle = 'rgba(40,50,25,0.22)'; g.fill(); g.beginPath(); g.arc(x, y, rad, 0, 7); g.fillStyle = dark ? '#5f8a52' : '#7fa565'; g.fill(); g.strokeStyle = 'rgba(34,58,30,0.85)'; g.lineWidth = 0.09; g.stroke(); g.beginPath(); g.arc(x - rad * 0.28, y - rad * 0.3, rad * 0.5, 0, 7); g.fillStyle = dark ? 'rgba(150,190,120,0.6)' : 'rgba(190,220,140,0.6)'; g.fill(); };
    const fir = (x, y, h2) => { g.beginPath(); g.moveTo(x, y - h2); g.lineTo(x + h2 * 0.42, y + h2 * 0.25); g.lineTo(x - h2 * 0.42, y + h2 * 0.25); g.closePath(); g.fillStyle = '#5d8873'; g.fill(); g.strokeStyle = 'rgba(30,60,50,0.85)'; g.lineWidth = 0.08; g.stroke(); g.beginPath(); g.moveTo(x, y + h2 * 0.25); g.lineTo(x, y + h2 * 0.5); g.stroke(); };
    for (const [x, y, j, j2, bio] of G) {
      if (bio === 'forest') { tree(x - 0.35, y - 0.1, 0.4 + j * 0.14, true); tree(x + 0.38, y + 0.05, 0.36 + j2 * 0.14, true); if (j > 0.35) tree(x, y + 0.4, 0.42, j2 > 0.5); }
      else if (bio === 'temperate') {
        if (j < 0.3) { tree(x, y, 0.36 + j2 * 0.12, false); if (j2 > 0.5) tree(x + 0.62, y + 0.22, 0.3, false); }
        else if (j < 0.62) { const a = (j2 - 0.5) * 0.5, w = 0.72, h2 = 0.46; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = j2 > 0.5 ? 'rgba(222,208,130,0.75)' : 'rgba(170,196,120,0.8)'; g.fillRect(-w, -h2, w * 2, h2 * 2); g.strokeStyle = 'rgba(86,98,52,0.7)'; g.lineWidth = 0.06; g.strokeRect(-w, -h2, w * 2, h2 * 2); g.beginPath(); for (let q = -2; q <= 2; q++) { g.moveTo(-w, q * h2 * 0.4); g.lineTo(w, q * h2 * 0.4); } g.strokeStyle = 'rgba(86,98,52,0.32)'; g.stroke(); g.restore(); }
      } else if (bio === 'mountain' || (bio === 'badlands' && j < 0.35) || (bio === 'tundra' && j < 0.16)) {
        const h2 = 1.0 + j2 * 0.9, w = h2 * 0.78, snow = bio !== 'badlands' && h2 > 1.35, lite = bio === 'badlands' ? '#d3ab8e' : bio === 'tundra' ? '#eef0ee' : '#e4dfcc', dark = bio === 'badlands' ? '#8c6652' : bio === 'tundra' ? '#a9b6bb' : '#96907c';
        g.beginPath(); g.moveTo(x - w, y + h2 * 0.4); g.lineTo(x, y - h2 * 0.6); g.lineTo(x + w, y + h2 * 0.4); g.closePath(); g.fillStyle = lite; g.fill();
        g.beginPath(); g.moveTo(x, y - h2 * 0.6); g.lineTo(x + w, y + h2 * 0.4); g.lineTo(x + w * 0.18, y + h2 * 0.4); g.lineTo(x + w * 0.3, y - h2 * 0.05); g.closePath(); g.fillStyle = dark; g.fill();
        if (snow) { g.beginPath(); g.moveTo(x, y - h2 * 0.6); g.lineTo(x + w * 0.3, y - h2 * 0.3); g.lineTo(x + w * 0.08, y - h2 * 0.2); g.lineTo(x - w * 0.12, y - h2 * 0.32); g.lineTo(x - w * 0.3, y - h2 * 0.3); g.closePath(); g.fillStyle = '#fbfbf7'; g.fill(); }
        g.beginPath(); g.moveTo(x - w, y + h2 * 0.4); g.lineTo(x, y - h2 * 0.6); g.lineTo(x + w, y + h2 * 0.4); g.strokeStyle = INKC; g.lineWidth = 0.1; g.stroke();
      } else if (bio === 'badlands') {
        if (j < 0.7) { const w = 0.6 + j2 * 0.4; g.beginPath(); g.moveTo(x - w, y + 0.3); g.lineTo(x - w * 0.7, y - 0.3); g.lineTo(x + w * 0.7, y - 0.3); g.lineTo(x + w, y + 0.3); g.closePath(); g.fillStyle = '#d6ad92'; g.fill(); g.strokeStyle = 'rgba(86,54,40,0.8)'; g.lineWidth = 0.08; g.stroke(); g.beginPath(); for (let q = -2; q <= 2; q++) { g.moveTo(x + q * w * 0.3, y - 0.22); g.lineTo(x + q * w * 0.36, y + 0.24); } g.strokeStyle = 'rgba(86,54,40,0.45)'; g.stroke(); }
      } else if (bio === 'desert') {
        if (j < 0.6) { g.strokeStyle = 'rgba(150,112,58,0.75)'; g.lineWidth = 0.09; g.beginPath(); g.arc(x, y + 0.75, 0.95, Math.PI * 1.18, Math.PI * 1.82); g.stroke(); g.beginPath(); g.arc(x + 0.5, y + 1.05, 0.8, Math.PI * 1.25, Math.PI * 1.7); g.strokeStyle = 'rgba(150,112,58,0.45)'; g.stroke(); }
        else if (j < 0.75) { g.fillStyle = 'rgba(150,112,58,0.55)'; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(x + (q - 1.5) * 0.3, y + ((q * 7) % 3 - 1) * 0.16, 0.05, 0, 7); g.fill(); } }
      } else if (bio === 'tundra') {
        if (j < 0.42) fir(x, y, 0.62 + j2 * 0.3);
        else if (j < 0.75) { g.strokeStyle = 'rgba(110,150,170,0.7)'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(x - 0.5, y); g.lineTo(x + 0.1, y - 0.12); g.moveTo(x - 0.15, y + 0.3); g.lineTo(x + 0.55, y + 0.18); g.stroke(); }
      } else if (bio === 'delta') {
        if (j < 0.5) { g.strokeStyle = 'rgba(62,118,146,0.8)'; g.lineWidth = 0.11; g.beginPath(); g.moveTo(x - 0.85, y); g.quadraticCurveTo(x - 0.42, y - 0.36, x, y); g.quadraticCurveTo(x + 0.42, y + 0.36, x + 0.85, y); g.stroke(); }
        else if (j < 0.85) { g.strokeStyle = 'rgba(66,106,58,0.85)'; g.lineWidth = 0.08; g.beginPath(); for (let q = -1; q <= 1; q++) { g.moveTo(x + q * 0.2, y + 0.3); g.lineTo(x + q * 0.34, y - 0.3 - (q === 0 ? 0.14 : 0)); } g.stroke(); }
      } else if (bio === 'city') {
        const gx2 = Math.round(x / 0.95) * 0.95, gy2 = Math.round(y / 0.95) * 0.95; // snapped to a street grid
        g.fillStyle = j > 0.5 ? '#b9b3a4' : '#a7a295'; g.strokeStyle = 'rgba(58,52,44,0.8)'; g.lineWidth = 0.06;
        const bw = 0.3 + j * 0.42, bh = 0.26 + j2 * 0.36; g.fillRect(gx2 - 0.4, gy2 - 0.4, bw, bh); g.strokeRect(gx2 - 0.4, gy2 - 0.4, bw, bh);
        if (j2 > 0.3) { g.fillStyle = '#c6c1b4'; g.fillRect(gx2 + 0.06, gy2 + 0.02, 0.34, 0.3 + j * 0.2); g.strokeRect(gx2 + 0.06, gy2 + 0.02, 0.34, 0.3 + j * 0.2); }
      }
    }
    // roads: a brown line with a pale core
    const road = (s, o2) => { const mx = (s.x + o2.x) / 2 + (wNoise(s.x, o2.y) - 0.5) * 4, my = (s.y + o2.y) / 2 + (wNoise(o2.x, s.y) - 0.5) * 4; g.beginPath(); g.moveTo(s.x, s.y); g.quadraticCurveTo(mx, my, o2.x, o2.y); };
    for (const pass of [0, 1]) for (const s of S_) for (const id of s.links) { const o2 = siteBy(id); if (!o2 || s.id > id) continue; road(s, o2); g.strokeStyle = pass ? '#f3e6c4' : 'rgba(96,60,36,0.9)'; g.lineWidth = pass ? 0.13 : 0.34; g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 600 1.9px Georgia, "Times New Roman", serif';
    for (const q of regs) { g.lineWidth = 0.4; g.strokeStyle = 'rgba(250,244,226,0.5)'; g.strokeText(q.txt, q.x, q.y); g.fillStyle = 'rgba(58,44,30,0.5)'; g.fillText(q.txt, q.x, q.y); }
    // neat line, compass, title and scale
    g.strokeStyle = 'rgba(58,48,34,0.85)'; g.lineWidth = 0.22; g.strokeRect(0.9, 0.9, 98.2, 58.2); g.lineWidth = 0.07; g.strokeRect(1.5, 1.5, 97, 57);
    g.beginPath(); for (let q = 5; q < 100; q += 5) { g.moveTo(q, 0.9); g.lineTo(q, 1.5); g.moveTo(q, 58.5); g.lineTo(q, 59.1); } for (let q = 5; q < 60; q += 5) { g.moveTo(0.9, q); g.lineTo(1.5, q); g.moveTo(98.5, q); g.lineTo(99.1, q); } g.stroke();
    g.save(); g.translate(92, 8.6); g.strokeStyle = 'rgba(58,48,34,0.75)'; g.fillStyle = 'rgba(58,48,34,0.8)'; g.lineWidth = 0.09;
    g.beginPath(); g.arc(0, 0, 2.5, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 2.1, 0, 7); g.stroke();
    for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, L = q % 2 ? 1.7 : 3.2, wd = q % 2 ? 0.32 : 0.55; g.beginPath(); g.moveTo(Math.sin(a) * L, -Math.cos(a) * L); g.lineTo(Math.sin(a + 1.571) * wd, -Math.cos(a + 1.571) * wd); g.lineTo(0, 0); g.closePath(); g.fillStyle = 'rgba(58,48,34,0.82)'; g.fill(); g.beginPath(); g.moveTo(Math.sin(a) * L, -Math.cos(a) * L); g.lineTo(Math.sin(a - 1.571) * wd, -Math.cos(a - 1.571) * wd); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#f1e7cb'; g.fill(); g.stroke(); }
    g.font = '700 1.5px Georgia, serif'; g.fillStyle = 'rgba(58,48,34,0.85)'; g.fillText('N', 0, -4.1); g.restore();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(52,42,28,0.88)';
    g.font = 'italic 700 4px Georgia, "Times New Roman", serif'; g.fillText('Verge', 3.2, 6.6); g.font = 'italic 1.45px Georgia, serif'; g.fillText('Charter Authority survey', 3.3, 8.8); g.fillText('colony year 61', 3.3, 10.6);
    g.lineWidth = 0.1; g.strokeStyle = 'rgba(52,42,28,0.85)'; for (let q = 0; q < 4; q++) { g.fillStyle = q % 2 ? '#f1e7cb' : 'rgba(52,42,28,0.85)'; g.fillRect(3.4 + q * 2.5, 55.2, 2.5, 0.5); g.strokeRect(3.4 + q * 2.5, 55.2, 2.5, 0.5); }
    g.fillStyle = 'rgba(52,42,28,0.85)'; g.font = '1.15px Georgia, serif'; g.fillText('0', 3.2, 54.6); g.fillText('200 km', 12.2, 54.6);
    // aged paper: darker towards the edges
    g.setTransform(1, 0, 0, 1, 0, 0); const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(120,90,40,0)'); vg.addColorStop(1, 'rgba(110,80,36,0.2)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    Object.assign(ATLAS, { W, H, base: c, owner, edge, hi: null, hiFor: -1, labels });
  }
  // Each place name goes below its marker unless that would overlap another; then above, right or left.
  function placeLabels(g) {
    const out = [], boxes = WD.SITES.map(s => ({ x0: s.x - 1.3, x1: s.x + (s.kind === 'battle' ? 2.3 : 1.3), y0: s.y - 2.6, y1: s.y + 1.3 }));
    const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const order = WD.SITES.slice().sort((a, b) => (a.kind === 'supply') - (b.kind === 'supply'));
    for (const s of order) {
      const fs = s.kind === 'supply' ? 1.4 : s.kind === 'core' ? 1.9 : 1.7; g.font = `600 ${fs}px Georgia, "Times New Roman", serif`;
      const w = g.measureText(s.name).width + 0.4, h = fs * 1.05, top = s.kind === 'core' ? 2.9 : 2.7;
      const cands = [[s.x - w / 2, s.y + 1.5], [s.x - w / 2, s.y - top - h], [s.x + (s.kind === 'battle' ? 2.5 : 1.5), s.y - h / 2 - 0.4], [s.x - 1.5 - w, s.y - h / 2 - 0.4], [s.x - w / 2, s.y + 2.9], [s.x - w * 0.15, s.y + 1.5], [s.x - w * 0.85, s.y + 1.5]];
      let pick = null;
      for (const [x0, y0] of cands) { const b = { x0, x1: x0 + w, y0, y1: y0 + h }; if (b.x0 < 2 || b.x1 > 98 || b.y0 < 2 || b.y1 > 58) continue; if (out.some(o => hit(o, b)) || boxes.some((o, i) => WD.SITES[i] !== s && hit(o, b))) continue; pick = b; break; }
      if (!pick) pick = { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y + 1.5, y1: s.y + 1.5 + h };
      pick.id = s.id; pick.fs = fs; out.push(pick);
    }
    return out;
  }
  function drawWorld() {
    const c = $('#worldMap'); keepCanvas(c, drawWorld); const cw = c.clientWidth || 900, want = Math.max(900, Math.min(2600, Math.round(cw * DPR() / 40) * 40));
    if (c.width !== want) { c.width = want; c.height = Math.round(want * 0.6); }
    atlasFor(want);
    const g = c.getContext('2d', { willReadFrequently: true }), k = c.width / 100, W = ATLAS.W, H = ATLAS.H;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ATLAS.base, 0, 0);
    // the selected territory: lifted with a light wash and a firm outline
    const si = WD.SITES.findIndex(x => x.id === wSel);
    if (ATLAS.hiFor !== si) {
      const hc = ATLAS.hi || document.createElement('canvas'); hc.width = W; hc.height = H; const hg = hc.getContext('2d'), im = hg.createImageData(W, H), d = im.data, own = ATLAS.owner, ed = ATLAS.edge, n = W * H, lw = 0.24 * 32, aa = 32 / k, glow = 1.6 * 32;
      for (let i = 0; i < n; i++) { if (own[i] !== si) continue; const e = ed[i], o = i * 4, cov = Math.max(0, Math.min(1, (lw - e) / aa + 0.5));
        if (cov > 0.5) { d[o] = 38; d[o + 1] = 28; d[o + 2] = 18; d[o + 3] = 235 * cov; } else { const t = e < glow ? 1 - e / glow : 0; d[o] = 255; d[o + 1] = 250; d[o + 2] = 225; d[o + 3] = 38 + 90 * t * t; } }
      hg.putImageData(im, 0, 0); ATLAS.hi = hc; ATLAS.hiFor = si;
    }
    g.drawImage(ATLAS.hi, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    const next = WD.MISSIONS.find(m => !LF.done.includes(m.id));
    for (const s of WD.SITES) {
      const on = s.id === wSel; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); g.ellipse(s.x + 0.25, s.y + 1.0, 1.1, 0.4, 0, 0, 7); g.fillStyle = 'rgba(40,30,15,0.22)'; g.fill();
      if (s.kind === 'core') { // a black tower in a scorched ring
        g.beginPath(); g.arc(s.x, s.y, 3.1, 0, 7); g.fillStyle = 'rgba(40,28,28,0.38)'; g.fill(); g.setLineDash([0.6, 0.5]); g.lineWidth = 0.22; g.strokeStyle = '#7a1f18'; g.stroke(); g.setLineDash([]);
        g.fillStyle = '#231d1f'; g.strokeStyle = '#0e0b0c'; g.lineWidth = 0.16; g.beginPath(); g.moveTo(s.x - 1.15, s.y + 1.4); g.lineTo(s.x - 0.6, s.y - 2.3); g.lineTo(s.x + 0.6, s.y - 2.3); g.lineTo(s.x + 1.15, s.y + 1.4); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#3a3134'; g.beginPath(); g.moveTo(s.x + 0.1, s.y - 2.3); g.lineTo(s.x + 0.6, s.y - 2.3); g.lineTo(s.x + 1.15, s.y + 1.4); g.lineTo(s.x + 0.3, s.y + 1.4); g.closePath(); g.fill();
        g.beginPath(); g.arc(s.x, s.y - 1.25, 0.42, 0, 7); g.fillStyle = '#e2392c'; g.fill(); g.beginPath(); g.arc(s.x, s.y - 1.25, 0.85, 0, 7); g.fillStyle = 'rgba(226,57,44,0.25)'; g.fill();
      } else if (s.kind === 'battle') { // a pennant on a pole
        g.strokeStyle = '#2f2619'; g.lineWidth = 0.24; g.beginPath(); g.moveTo(s.x, s.y + 0.9); g.lineTo(s.x, s.y - 2.4); g.stroke();
        g.beginPath(); g.moveTo(s.x, s.y - 2.4); g.quadraticCurveTo(s.x + 1.1, s.y - 2.5, s.x + 2.15, s.y - 1.75); g.quadraticCurveTo(s.x + 1.0, s.y - 1.5, s.x, s.y - 1.1); g.closePath(); g.fillStyle = on ? F[faction].color : '#b23a2c'; g.fill(); g.lineWidth = 0.13; g.stroke();
        g.beginPath(); g.arc(s.x, s.y + 0.9, 0.48, 0, 7); g.fillStyle = '#f3ead2'; g.fill(); g.lineWidth = 0.2; g.stroke();
      } else { // a supply store: a little shed
        g.fillStyle = '#f3ead2'; g.strokeStyle = '#2f2619'; g.lineWidth = 0.16; g.fillRect(s.x - 0.85, s.y - 0.4, 1.7, 1.15); g.strokeRect(s.x - 0.85, s.y - 0.4, 1.7, 1.15); g.fillStyle = '#5a4630'; g.fillRect(s.x - 0.2, s.y + 0.1, 0.4, 0.65);
        g.beginPath(); g.moveTo(s.x - 1.1, s.y - 0.4); g.lineTo(s.x, s.y - 1.25); g.lineTo(s.x + 1.1, s.y - 0.4); g.closePath(); g.fillStyle = '#9a5f3c'; g.fill(); g.stroke();
      }
      if (next && next.site === s.id) { g.beginPath(); g.arc(s.x - 2.2, s.y - 1.7, 1.1, 0, 7); g.fillStyle = '#ffd23c'; g.fill(); g.lineWidth = 0.18; g.strokeStyle = '#2f2619'; g.stroke(); g.font = '700 1.7px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2f2619'; g.fillText('!', s.x - 2.2, s.y - 1.6); }
    }
    g.textAlign = 'left'; g.textBaseline = 'top';
    for (const L of ATLAS.labels) { if (L.region) continue; const s = siteBy(L.id), on = s.id === wSel; g.font = `${on ? '700' : '600'} ${L.fs}px Georgia, "Times New Roman", serif`; g.lineWidth = 0.55; g.strokeStyle = 'rgba(250,244,226,0.92)'; g.strokeText(s.name, L.x0 + 0.2, L.y0); g.fillStyle = on ? '#000' : '#2a2116'; g.fillText(s.name, L.x0 + 0.2, L.y0); }
  }
  let wResizeT = 0; window.addEventListener('resize', () => { clearTimeout(wResizeT); wResizeT = setTimeout(() => { if (mode === 'world') drawWorld(); if (mode === 'season' && SN) drawSeasonMap(); }, 250); });
  function renderWorld() {
    drawWorld();
    const s = siteBy(wSel), reg = WD.REGIONS[s.region], B = HP.BIOMES[s.biome];
    const wk = Object.keys(HP.WEATHER), top = B.wx.map((w, i) => [w, wk[i]]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => HP.WEATHER[x[1]].name.toLowerCase());
    const here = WD.MISSIONS.filter(m => m.site === s.id);
    const nextW = WD.MISSIONS.find(m => !LF.done.includes(m.id));
    $('#worldPanel').innerHTML = `${nextW ? `<div class="callout"><div><b>Landfall: next mission</b><span>${esc(nextW.title)} · ${esc(siteBy(nextW.site).name)}</span></div><button id="wNext">Play</button></div>` : ''}<h2>${esc(s.name)}</h2><p class="spec">${esc(reg.name)} · ${esc(B.name)} · ${s.kind === 'battle' ? 'battle site' : s.kind === 'supply' ? 'supply point' : 'sealed'}</p>
      <p>${esc(s.blurb)}</p><p class="hint">${esc(reg.text)}</p>${s.kind !== 'core' ? `<p class="hint">Usual weather: ${top.join(', ')}.</p>` : ''}
      ${here.length ? `<p><b>Landfall:</b> ${here.map(m => esc(m.title)).join('; ')}.</p>` : ''}
      ${s.kind === 'battle' ? '<button id="wSkirm" class="ghost wide">Set up a skirmish at this site</button><p class="hint">Free play, outside the story. It opens the skirmish set-up with this site\'s own map, which stays the same every time.</p>' : s.kind === 'supply' ? '<p class="hint">Supply points have no battle map. In a season they change hands with the battle site next door.</p>' : ''}`;
    const allDone = WD.MISSIONS.filter(m => LF.done.includes(m.id)).length;
    $('#landfall').innerHTML = `<h2>Landfall <span class="hint">${allDone} of ${WD.MISSIONS.length} missions done</span></h2>` + WD.CHAPTERS.map((ch, ci) => {
      const doneN = ch.missions.filter(id => LF.done.includes(id)).length, locked = ci > 0 && !WD.CHAPTERS[ci - 1].missions.every(id => LF.done.includes(id));
      return `<div class="dace">${DACE}<div><b>${esc(ch.title)}</b> <span class="hint">${locked ? 'locked: finish the chapter before' : doneN + ' of ' + ch.missions.length + ' done'}</span><p>${esc(ch.text)}</p></div></div>
      <div class="mlist">${ch.missions.map(id => WD.MISSIONS.find(m => m.id === id)).map(m => { const done = LF.done.includes(m.id), open = mOpen(m); return `<div class="mrow ${done ? 'done' : open ? 'open' : 'locked'}"><div><b>${esc(m.title)}</b><span class="spec"> · ${esc(siteBy(m.site).name)}${done ? ' · done' : open ? '' : ' · locked'}</span><div class="hint">${esc(m.teaches)}</div></div><button data-m="${m.id}" ${open ? '' : 'disabled'} class="${done ? 'ghost' : ''}">${done ? 'Play again' : 'Play'}</button></div>`; }).join('')}</div>
      ${doneN === ch.missions.length ? `<p class="haul"><b>${esc(ch.title.split(':')[0])} complete.</b> ${esc(ch.next)}</p>` : ''}`; }).join('');
    if ($('#wNext')) $('#wNext').onclick = () => { unlockAudio(); S.click(); openMission(nextW); };
    if ($('#wSkirm')) $('#wSkirm').onclick = () => { S.select(); const site = s; $('#world').hidden = true; gExit(); biomeSel = site.biome; $('#biomeSel').value = biomeSel; mirrored = false; $('#mirrored').checked = false; $('#seed').value = site.seed; renderAll(); };
  }
  $('#worldMap').addEventListener('click', e => {
    const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 60;
    const best = landAt(x, y) < 1.03 ? WD.SITES[siteAt(x, y)] : null; // click anywhere in a territory
    if (best) { wSel = best.id; unlockAudio(); S.click(); renderWorld(); }
  });
  let mPick = null;
  function openMission(m) {
    mPick = m; wSel = m.site; renderWorld(); setSteps('mission', 0);
    $('#mBody').innerHTML = `<h2>${esc(m.title)}</h2><div class="dace">${DACE}<div>${m.intro.map(t => `<p>${esc(t)}</p>`).join('')}</div></div><p class="haul"><b>You will learn:</b> ${esc(m.teaches)}</p>
      ${m.pick ? `<h3>Choose your second pilot</h3><div class="hall">${WD.RECRUITS.map((p, i) => `<label class="pcard pick"><input type="radio" name="rec" value="${i}"${(LF.recruit == null ? 2 : LF.recruit) === i ? ' checked' : ''}><div><b>${esc(p.callsign)}</b> ${esc(p.surname)}</div><div class="bio">${esc(p.bio)}</div><div class="pstats">${statLine(p)}</div><div class="chips">${traitChips(p)}</div></label>`).join('')}</div>` : ''}`;
    if (m.pickWeather) $('#mBody').insertAdjacentHTML('beforeend', `<h3>Choose when to attack</h3><div class="hall">${m.pickWeather.map(([w, when, text]) => `<label class="pcard pick"><input type="radio" name="wx" value="${w}"${((LF.wx || {})[m.id] || m.weather) === w ? ' checked' : ''}><div><b>${esc(when)}</b> · ${esc(HP.WEATHER[w].name)}</div><div class="bio">${esc(text)}</div></label>`).join('')}</div>`);
    if (m.company) $('#mBody').insertAdjacentHTML('beforeend', `<p class="haul"><b>Fighting for ${esc(F[LF.faction || 'holds'].name)}.</b> They lend you a ${esc(Object.values(CH).find(c => c.sig === (LF.faction || 'holds')).name)} and bring their own support. To change sides, replay mission 8.</p>`);
    if (m.pickFaction) $('#mBody').insertAdjacentHTML('beforeend', `<h3>Choose who to fight for</h3><div class="hall">${['dir', 'holds', 'ash', 'unb'].map(id => F[id]).map(f => { const sig = Object.values(CH).find(c => c.sig === f.id); return `<label class="pcard pick" style="--fc:${f.color}"><input type="radio" name="fac" value="${f.id}"${(LF.faction || 'holds') === f.id ? ' checked' : ''}><div><b style="color:${f.color}">${esc(f.name)}</b></div><div class="bio">${esc(f.motto)}</div><div class="hint"><b>${esc(f.trait)}:</b> ${esc(f.traitText)}</div><div class="hint"><b>Lends you:</b> a ${esc(sig.name)} (${sig.tons} t). ${esc(sig.blurb)}</div><div class="hint"><b>${esc(f.support)}:</b> ${esc(f.supportText)}</div></label>`; }).join('')}</div>`);
    $('#mdlg').showModal();
  }
  $('#landfall').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; unlockAudio(); S.click(); openMission(WD.MISSIONS.find(x => x.id === b.dataset.m)); });
  $('#mBegin').addEventListener('click', () => {
    if (!mPick) return; const rec = document.querySelector('#mBody input[name=rec]:checked'); if (rec) { LF.recruit = +rec.value; setJ('hp_landfall', LF); }
    const wxr = document.querySelector('#mBody input[name=wx]:checked'); if (wxr) { LF.wx = LF.wx || {}; LF.wx[mPick.id] = wxr.value; setJ('hp_landfall', LF); }
    const fc = document.querySelector('#mBody input[name=fac]:checked'); if (fc) { LF.faction = fc.value; setJ('hp_landfall', LF); }
    $('#mdlg').close(); S.select(); startMission(mPick);
  });
  $('#mCancel').addEventListener('click', () => { $('#mdlg').close(); setSteps(null); });
  function startMission(m, keep) {
    if (!skirm) skirm = snap();
    const stockP = { callsign: 'Rook', surname: 'Okafor', gun: 3, pil: 3, nerve: 3, tech: 2, tac: 2, traits: [] };
    // missions 1 to 9 each teach one lesson, tuned for an average pilot: the commander keeps their name but flies with standard skills there
    const youP = !commander ? stockP : WD.MISSIONS.indexOf(m) < 9 ? Object.assign(stockP, { callsign: commander.callsign, surname: commander.surname }) : clone(commander);
    gBattle = null; faction = 'yard'; tonCap = 999; mirrored = false; neutralsOn = false; weatherSel = (m.pickWeather && LF.wx && LF.wx[m.id]) || m.weather || 'clear'; biomeSel = m.biome || ''; bribe = 0; ship = 'small'; $('#seed').value = m.seed;
    MS = null; ensureMap();
    const su = m.setup(map, { you: youP, recruit: LF.recruit != null ? clone(WD.RECRUITS[LF.recruit]) : null, faction: LF.faction || 'holds' });
    if (!m.resources) map.resources = [];
    MS = { m, su, tips: new Set() };
    drop = su.player; faction = su.faction || 'yard'; oppFaction = su.oppFaction || 'scrap'; oppDrop = su.enemy;
    if (keep) { ship = keep.ship; keep.drop.forEach((q, i) => { const d = drop[i]; if (!d || d.design !== q.design) return; for (const k2 of ['role', 'target', 'heat', 'rules', 'obj', 'build']) if (q[k2] !== undefined) d[k2] = clone(q[k2]); if (q.hex >= 0 && su.zone.includes(q.hex)) d.hex = q.hex; }); }
    setColours(); A.music.setTheme(su.faction || 'holds'); $('#world').hidden = true; $('#home').hidden = true; $('#tip').hidden = true; enterField();
  }
  function missionPanel() {
    const m = MS.m, LAB = { heat: 'Heat', role: 'Role', target: 'Target' }, SRC = { heat: HP.HEATS, role: HP.ROLES, target: HP.TARGETS };
    const shipCtl = m.allow.includes('ship') ? `<label>Salvage ship<select id="mShip">${Object.entries(HP.SHIPS).map(([k2, x]) => `<option value="${k2}"${k2 === ship ? ' selected' : ''}>${esc(x.name)}: lifts ${x.cap} t${x.cost ? ', owner takes ' + (m.haulerFee || x.cost) + ' credits' : ', free'}</option>`).join('')}</select></label>` : '';
    $('#panelA').innerHTML = `<h3>${esc(m.title)}</h3><p class="hint">${esc(m.teaches)}</p>${shipCtl}` + drop.map((p, i) => {
      const sp = spec(p);
      let ctl = m.allow.filter(k => LAB[k]).map(k => `<label>${LAB[k]}<select data-mi="${i}" data-mk="${k}">${opt(SRC[k], p[k])}</select></label>`).join('');
      if (m.allow.includes('rules') && !p.loan) ctl += '<div class="rules"><b>Rules</b> (checked top to bottom)' + [0, 1, 2].map(r => { const rl = p.rules[r] || {}; return `<div class="rl"><span>${r + 1}.</span><select data-mi="${i}" data-mr="${r}" data-mp="if" aria-label="Rule ${r + 1} condition">${opt(HP.CONDS, rl.if || '', 'If… (no rule)')}</select><select data-mi="${i}" data-mr="${r}" data-mp="then" aria-label="Rule ${r + 1} action">${opt(HP.ACTIONS, rl.then || '', 'then…')}</select></div>`; }).join('') + '</div>';
      if (m.allow.includes('lab')) ctl += `<button class="ghost small" data-mlab="${i}">Refit in the mech lab</button>${p.build && p.build.custom ? '<span class="hint"> Refitted.</span>' : ''}`;
      const ob = m.objectives ? `<label>First<select data-u="${i}" data-o="0">${objOptions(i, objValue(p.obj[0]))}</select></label><label>Then<select data-u="${i}" data-o="1">${objOptions(i, objValue(p.obj[1] || { t: 'hunt' }))}</select></label>` : '';
      return `<div class="dr${i === sel ? ' sel' : ''}" data-u="${i}"><div><b>${esc(p.pilot.callsign)}</b> ${esc(sp.name)}, ${sp.tons} t</div><div class="chips">${traitChips(p.pilot)}</div>
        <div class="where${p.hex < 0 ? ' no' : ''}">${p.hex < 0 ? 'Not placed: click a marked hex' : 'Placed. Click another marked hex to move her.'}</div>${ctl}${ob}
        ${m.allow.includes('role') ? `<div class="hint">${esc(HP.ROLES[p.role].text)}</div>` : ''}</div>`;
    }).join('');
    $('#deployMsg').textContent = drop.some(p => p.hex < 0) ? 'Click a marked hex to place each mech.' : 'Ready when you are. Launch to see how it goes.';
    $('#backCompany').textContent = 'Back to the map';
  }
  function showTip(text) { $('#tip p').textContent = text; $('#tip').hidden = false; if (P) setPlaying(false); }
  $('#tip button').addEventListener('click', () => { $('#tip').hidden = true; S.click(); if (P && !P.ended) setPlaying(true); });
  function missionTip(e) {
    if (!$('#tip').hidden) return;
    for (const [i, tp] of MS.m.tips.entries()) {
      if (MS.tips.has(i) || !tp.type || tp.type !== e.type) continue;
      if (tp.side != null && (e.u == null || R.units[e.u].side !== tp.side)) continue;
      if (tp.test && !tp.test(e, R)) continue;
      MS.tips.add(i); showTip(tp.text); return;
    }
  }
  function missionTime() { if (!$('#tip').hidden) return; for (const [i, tp] of MS.m.tips.entries()) if (tp.at != null && !MS.tips.has(i) && P.t >= tp.at) { MS.tips.add(i); showTip(tp.text); return; } }
  function missionResult() {
    const m = MS.m, won = m.win ? m.win(R, { ship }) : R.result.winner === 0, ch = WD.CHAPTERS.find(c => c.missions.includes(m.id));
    const extra = m.debrief ? m.debrief(R, { ship }) : m.scoreWin ? `Final score ${R.result.score[0]} to ${R.result.score[1]}; first to ${m.scoreWin} wins.` : '';
    if (won && !LF.done.includes(m.id)) { LF.done.push(m.id); setJ('hp_landfall', LF); }
    const last = won && m.id === ch.missions[ch.missions.length - 1];
    const nextM = WD.MISSIONS.find(x => !LF.done.includes(x.id));
    setSteps('mission', 3);
    const box = $('#result');
    box.innerHTML = `<div class="box" style="--c:${won ? 'var(--ok)' : 'var(--bad)'}"><h2>${won ? 'Mission complete' : 'Mission failed'}</h2><div class="dace">${DACE}<p>${esc(won ? m.debriefWin : m.debriefLose)}</p></div>
      ${extra ? `<p class="haul">${esc(extra)}</p>` : ''}${last ? `<p class="haul"><b>${esc(ch.title.split(':')[0])} complete.</b> ${esc(ch.next)}</p>` : ''}
      <h3 class="nx">What next?</h3><div class="next">${won
        ? `<button id="mNext">${nextM ? 'Next mission' : 'Back to the start'}</button><span>${nextM ? esc(nextM.title) + '. Dace will brief you.' : 'That was the last mission so far. Try a skirmish or a Gauntlet run next.'}</span>`
        : '<button id="mRetry">Try again</button><span>The same mission from the start. Change the settings Dace mentioned, or drop somewhere else.</span>'}<button id="rAgain" class="ghost">Watch again</button><span>Replay this battle from the start.</span>${won ? '' : '<button id="mMap" class="ghost">Back to the map</button><span>Leave the mission for now.</span>'}</div></div>`;
    box.hidden = false; $('#tip').hidden = true;
    $('#rAgain').onclick = () => { S.click(); MS.tips = new Set(MS.m.tips.map((_, i) => i)); seek(0); setPlaying(true); };
    if ($('#mNext')) $('#mNext').onclick = () => { S.click(); if (nextM) { toWorld(); openMission(nextM); } else goHome(); };
    if ($('#mRetry')) $('#mRetry').onclick = () => { S.click(); if (m.pickWeather || m.pickFaction) { toWorld(); openMission(m); } else startMission(m, { drop: clone(drop), ship }); }; // a mission with a choice on its briefing goes back to the briefing
    if ($('#mMap')) $('#mMap').onclick = () => { S.click(); toWorld(); };
    if (won) A.victory(MS.su.faction || 'holds'); else A.defeat(MS.su.faction || 'holds');
    A.music.setLevel(0);
  }


  // ============================================================ home screen, step guide and navigation
  const STEPS = {
    skirmish: ['Study the map', 'Build your drop', 'Drop points and objectives', 'Watch the battle', 'Result'],
    gauntlet: ['Headquarters', 'Drop points and objectives', 'Watch the battle', 'After action'],
    mission: ['Briefing', 'Set-up', 'Watch the battle', 'Debrief'],
    season: ['War room', 'Drop points and objectives', 'Watch the battle', 'Result'],
  };
  const STEP_NAME = { skirmish: 'Skirmish', gauntlet: 'Gauntlet', mission: 'Landfall', season: 'Season' };
  function setSteps(kind, cur) {
    const el = $('#steps'); if (!kind) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<b>${STEP_NAME[kind]}</b><ol>${STEPS[kind].map((t, i) => `<li class="${i < cur ? 'done' : i === cur ? 'cur' : ''}"><i>${i + 1}</i>${esc(t)}</li>`).join('')}</ol>`;
  }
  function leaveAll() { // back to a clean skirmish set-up from wherever we are
    if (gBattle && !gBattle.fought && G) { G.credits += gBattle.spent; gSave(); }
    if (P) P.playing = false; A.music.setLevel(0); A.wind(0); A.rain(0);
    $('#tip').hidden = true; $('#home').hidden = true; $('#world').hidden = true;
    gExit();
  }
  function renderHome() {
    const next = WD.MISSIONS.find(m => !LF.done.includes(m.id)), doneN = LF.done.length, run = G && !G.over;
    $('#home').innerHTML = `<div class="homehead"><h2>Command a company of walking tanks</h2><p>You choose the mechs and pilots, where each one drops and how it fights. Then the battle plays out and you watch. Pick where to begin.</p></div>
      <div class="homecards">
        <article class="hcardL rec"><span class="tag">${doneN ? 'Carry on here' : 'New? Start here'}</span><h3>Landfall: the story</h3><p>Short missions with Old Dace, a mechanic who teaches the game one idea at a time. About three minutes each, and he tells you what to click.</p><p class="hint">${next ? `${doneN} of ${WD.MISSIONS.length} missions done. Next: ${esc(next.title)}.` : 'All three chapters complete. You can replay any mission.'}</p><button data-h="story" class="go small">${next ? (doneN ? 'Continue the story' : 'Start the story') : 'Replay missions'}</button></article>
        <article class="hcardL"><h3>Skirmish: one battle</h3><p>Set up everything yourself: the map, your faction, your mechs and pilots, and the opposition. Best once you know the basics.</p><p class="hint">Four steps, shown along the top as you go.</p><button data-h="skirm" class="ghost">Set up a skirmish</button></article>
        <article class="hcardL"><h3>Gauntlet: a campaign run</h3><p>One company through harder and harder contracts. Damage, money, pilot experience and mech tuning carry over. Three defeats end the run.</p><p class="hint">${run ? `Run in progress: stage ${G.stage}, ${G.credits} credits.` : `Best run so far: stage ${getJ('hp_gauntlet_best', 0) || 'none yet'}.`}</p><button data-h="gaunt" class="ghost">${run ? 'Continue the run' : 'Start a run'}</button></article>
        <article class="hcardL"><h3>Season: the war for Verge</h3><p>The campaign your group will play, here as a practice run against computer companies. Teams fight over the battle sites day by day, and your company defends every site it takes while you are away.</p><p class="hint">${SN && !SN.over ? `Season in progress: day ${SN.day} of ${SN.days}.` : 'A practice season is ten short days. You end each day when you are ready.'}</p><button data-h="season" class="ghost">${SN && !SN.over ? 'Continue the season' : 'Start a practice season'}</button></article>
        ${ON.k ? `<article class="hcardL rec"><span class="tag">With your group</span><h3>${ON.head ? esc(ON.head.name) : 'Your group\'s season'}</h3><p>The season you were invited to. Two sorties a day; your saved company defends what you hold while you are away.</p><p class="hint">${ON.on && ON.head ? `Day ${ON.head.day}. The day ends ${esc(oLeft())}.` : ON.err ? esc(ON.err) : 'Opens with your personal link.'}</p><button data-h="online" class="go small">Open the war room</button></article>` : ''}
      </div>
      <p class="homefoot">Also: the <button data-h="world" class="linkish">map of Verge</button>, where you can pick any battle site for a skirmish, and <button data-h="how" class="linkish">how to play</button>.</p>`;
  }
  function goHome() { leaveAll(); mode = 'home'; $('#company').hidden = true; $('#home').hidden = false; setSteps(null); renderHome(); window.scrollTo({ top: 0 }); }
  $('#home').addEventListener('click', e => {
    const b = e.target.closest('[data-h]'); if (!b) return; unlockAudio(); S.select();
    const k = b.dataset.h;
    if (k === 'how') { $('#how').showModal(); return; }
    if (k === 'skirm') { leaveAll(); window.scrollTo({ top: 0 }); return; }
    if (k === 'gaunt') { leaveAll(); toHQ(); return; }
    if (k === 'season') { leaveAll(); oLeave(); toSeason(); return; }
    if (k === 'online') { leaveAll(); toSeason(); oJoin(); return; }
    leaveAll(); toWorld();
    if (k === 'story') { const next = WD.MISSIONS.find(m => !LF.done.includes(m.id)); if (next) openMission(next); }
  });
  $('#homeBtn').addEventListener('click', () => { unlockAudio(); S.click(); goHome(); });
  $('#skirmBtn').addEventListener('click', () => { unlockAudio(); S.click(); leaveAll(); window.scrollTo({ top: 0 }); });
  $('#worldBtn').addEventListener('click', () => { unlockAudio(); S.click(); leaveAll(); toWorld(); });
  $('#gauntletBtn').addEventListener('click', () => { unlockAudio(); S.click(); leaveAll(); toHQ(); });
  $('#seasonBtn').addEventListener('click', () => { unlockAudio(); S.click(); leaveAll(); toSeason(); });

  window.HPDebug = { season: () => SN, SE, board: () => board, map: () => map, paint: () => paintBoard(), drop: () => drop, ms: () => MS, redraw: () => renderDeploy(), replay: () => R, cam, run: () => G, mission: () => MS, landfall: () => LF,
    sheet(c, cols, bg, per, from) { per = per || 6; from = from || 0; // every chassis at four facings, for looking at the miniatures
      const g = c.getContext('2d'), ids = Object.keys(HP.DESIGNS).slice(from, from + per * 2), cw = c.width / per, k = cw * 0.42; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bg || '#7d9659'; g.fillRect(0, 0, c.width, c.height);
      ids.forEach((id, i) => { const d = HP.DESIGNS[id], x = (i % per + 0.5) * cw, y = (Math.floor(i / per) + 0.5) * cw * 1.1, a = [-Math.PI / 2, 0.6, 2.4, -2.2][(i + from) % 4]; g.setTransform(k, 0, 0, k, x, y); g.beginPath(); g.ellipse(0.1, 0.15, 0.7, 0.7, 0, 0, 7); g.fillStyle = 'rgba(15,18,8,0.35)'; g.fill(); g.rotate(a); mechSprite(g, d, VSIZE[d.cls] * 1.2, { col: (cols || ['#3d8fd1', '#d9a441', '#c8553d', '#4fb39a'])[i % 4], lw: 1.2 / k, ang: a, phase: i }); g.setTransform(1, 0, 0, 1, 0, 0); g.font = '14px sans-serif'; g.fillStyle = '#111'; g.textAlign = 'center'; g.fillText(id, x, y + cw * 0.5); });
    } }; // for testing from the console
  renderAll();
  goHome();
  if (ON.k && location.hash.includes('k=')) { leaveAll(); toSeason(); oJoin(); } // opened from a player's link: straight to the war room
}
