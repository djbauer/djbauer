'use strict';
// ============================================================
//  ui.js - everything you read: the HUD drawn on the game
//  canvas (health, minimap, missions, ability buttons) and the
//  menu screens, which are ordinary web page elements.
// ============================================================

const UI_FONT = "'Fredoka', 'Baloo 2', 'Nunito', 'Trebuchet MS', 'Segoe UI', sans-serif";
const TITLE_FONT = "'Bangers', 'Fredoka', 'Impact', sans-serif";
const STAGE_NAME = ['', 'MEGA ', 'TITAN '];
const UI = { screen: null, icons: {}, portraits: [], sel: 'gojirex', dlg: null };

function $(id) { return document.getElementById(id); }
function uiScale() { return clamp(Math.min(G.H / 720, G.W / 1150), 0.62, 1.8); }
function iconURL(name) {
  if (UI.icons[name]) return UI.icons[name];
  const c = makeCanvas(64, 64); drawIcon(c.getContext('2d'), name, 32, 32, 56);
  return (UI.icons[name] = c.toDataURL());
}
function chip(kind, n, have) {
  const ok = have === undefined || have >= n;
  return '<span class="chip' + (ok ? '' : ' short') + '"><img src="' + iconURL(kind) + '" alt="">' + (have === undefined ? '' : have + ' / ') + n + '</span>';
}

// ---------- messages ----------
function toast(text, icon) { G.toasts.push({ text, icon: icon || null, t: 4.5 }); if (G.toasts.length > 4) G.toasts.shift(); }
function banner(title, sub, dur) { G.banner = { title, sub: sub || '', t: 0, dur: dur || 3 }; }
function story(lines) { for (const l of lines) G.story.push({ text: l, t: 0 }); }

// ---------- screens ----------
function showScreen(name) {
  UI.screen = name;
  for (const el of document.querySelectorAll('.screen')) el.classList.toggle('on', el.id === 'scr-' + name);
  $('overlay').classList.toggle('dim', !!name && name !== 'title' && name !== 'select' && name !== 'dialog' && name !== 'math');
  if (name) { const b = document.querySelector('#scr-' + name + ' .btn:not([disabled])'); if (b && name !== 'dialog') b.focus(); }
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
const TOOL_ROW = '<div class="rowb center tools"><button class="btn small" data-act="fullscreen">Full Screen (F)</button><button class="btn small" data-act="export">Save to File</button>';
// Simple graphics: for computers where the picture glitches. Changing it reloads the page.
function simpleRow() { const on = !!G.settings.simple; return '<div class="rowb center tools"><button class="btn small' + (on ? ' sel' : '') + '" data-act="simple" title="Turn this on if the picture flickers, tears or goes black.">Simple Graphics: ' + (on ? 'On' : 'Off') + '</button></div>'; }
function menuNote(text) { for (const el of document.querySelectorAll('.menu-note')) el.textContent = text; }
function buildTitle() {
  $('title-menu').innerHTML = (hasSave() ? '<button class="btn big" data-act="continue">Continue</button>' : '') +
    '<div class="rowb center"><button class="btn' + (hasSave() ? '' : ' big') + '" data-act="new">New Game</button><button class="btn math' + (hasSave() ? '' : ' big') + '" data-act="math">Math Tower</button></div>' +
    '<div class="rowb center tools"><button class="btn small" data-act="howto">How to Play</button><button class="btn small" data-act="fullscreen">Full Screen (F)</button><button class="btn small" data-act="export">Save to File</button>' +
    '<button class="btn small" data-act="import">Load from File</button>' + simpleRow().replace('<div class="rowb center tools">', '') + '<p class="note menu-note"></p>';
  showScreen('title');
}
// where each kind of body sits in a picture: [x, y, scale] for the big cards, then for the little round HUD picture
const PORTRAIT = {
  theropod: { card: [122, 172, 2.5], hud: [-26, 112, 1.9] }, quad: { card: [118, 172, 2.3], hud: [-56, 54, 1.9] }, moth: { card: [130, 176, 2.5], hud: [0, 66, 1.5] },
  serpent: { card: [150, 172, 2.2], hud: [-38, 96, 1.9] }, crab: { card: [130, 170, 2.5], hud: [0, 44, 1.5] }, mammoth: { card: [116, 172, 2.4], hud: [-42, 60, 1.7] },
};
function buildSelect() {
  if (!KAIJU[UI.sel]) UI.sel = 'gojirex';
  let h = '';
  for (const id of Object.keys(KAIJU)) {
    const k = KAIJU[id];
    h += '<button class="card btn' + (UI.sel === id ? ' sel' : '') + '" data-act="pick" data-id="' + id + '"><canvas width="260" height="190" data-k="' + id + '"></canvas><h3>' + k.name + '</h3></button>';
  }
  $('cards').innerHTML = h;
  const k = KAIJU[UI.sel];
  const bars = ['Power', 'Speed', 'Toughness'].map((n, i) => '<div class="stat"><span>' + n + '</span><i>' + '<b class="on"></b>'.repeat(k.bars[i]) + '<b></b>'.repeat(5 - k.bars[i]) + '</i></div>').join('');
  $('kinfo').innerHTML = '<div class="kleft"><h3>' + k.name + '</h3><em>' + k.title + '</em><p>' + k.desc + '</p>' + bars + '</div>' +
    '<ul>' + k.abil.map((a, i) => '<li' + (a.ult ? ' class="ult"' : '') + '><b>' + a.name + '</b><span>' + a.desc + '</span><kbd>' + ['K', 'L', 'I'][i] + '</kbd></li>').join('') + '</ul>';
  $('diff').innerHTML = '<span>Difficulty:</span>' + Object.keys(DIFFICULTY).map(d => '<button class="btn small' + (G.settings.difficulty === d ? ' sel' : '') + '" data-act="diff" data-id="' + d + '" title="' + DIFFICULTY[d].desc + '">' + DIFFICULTY[d].name + '</button>').join('') +
    '<small>' + DIFFICULTY[G.settings.difficulty].desc + '</small>';
  UI.portraits = Array.from(document.querySelectorAll('#cards canvas'));
  showScreen('select');
  const b = document.querySelector('#cards .card.sel'); if (b) b.focus();
}
function drawPortraits(t) {
  for (const c of UI.portraits) {
    const x = c.getContext('2d'), id = c.dataset.k, k = KAIJU[id], sel = UI.sel === id, P = (PORTRAIT[k.body] || PORTRAIT.theropod).card;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 260, 190);
    const g = x.createRadialGradient(130, 120, 10, 130, 120, 150); g.addColorStop(0, alpha(k.glow[0], sel ? 0.55 : 0.25)); g.addColorStop(1, alpha(k.glow[0], 0));
    x.fillStyle = g; x.fillRect(0, 0, 260, 190);
    drawKaijuFig(x, { body: k.body, pal: k.pal, glow: k.glow[0] }, { x: P[0], y: P[1], t, ph: t * (sel ? 6 : 0), move: sel ? 1 : 0, face: 1, scale: P[2], charge: sel ? 0.5 + 0.5 * Math.sin(t * 3) : 0, jaw: sel ? 0.5 + 0.5 * Math.sin(t * 3) : 0 });
  }
}
function buildHowto() {
  $('howto-body').innerHTML = '<div class="keys">' + KEY_HELP.map(k => '<div><kbd>' + k[0] + '</kbd><span>' + k[1] + '</span></div>').join('') + '</div>' +
    '<ul class="tips"><li>Smash trees, rocks and buildings to collect stuff.</li><li>Take it home to the cave and craft new powers at the Altar.</li>' +
    '<li>Red shapes on the ground mean DANGER. Dash out of them!</li><li>The more you smash, the more stars you get, and the more army shows up.</li>' +
    '<li>Wake up shrines to fast travel. Hot springs heal you.</li><li>After you escape Japan, a whole new land opens up: the Titan Isles!</li><li>A gamepad works too. Press F for full screen.</li><li>If the picture ever flickers or goes black, turn on Simple Graphics in the pause menu.</li><li>Try the Math Tower on the title screen: every right answer is an attack, and beating a zone makes your adventure kaiju stronger.</li></ul>';
  showScreen('howto');
}
function buildPause() {
  const s = G.settings;
  $('pause-body').innerHTML =
    '<button class="btn big" data-act="resume">Resume</button>' +
    '<label>Sound effects <input type="range" min="0" max="100" value="' + Math.round(s.sfx * 100) + '" data-set="sfx"></label>' +
    '<label>Music <input type="range" min="0" max="100" value="' + Math.round(s.music * 100) + '" data-set="music"></label>' +
    '<div class="rowb"><span>Difficulty</span>' + Object.keys(DIFFICULTY).map(d => '<button class="btn small' + (s.difficulty === d ? ' sel' : '') + '" data-act="pdiff" data-id="' + d + '">' + DIFFICULTY[d].name + '</button>').join('') + '</div>' +
    '<div class="rowb"><span>Screen shake</span><button class="btn small' + (s.shake !== false ? ' sel' : '') + '" data-act="shake">' + (s.shake !== false ? 'On' : 'Off') + '</button></div>' +
    TOOL_ROW + '<button class="btn small' + (s.simple ? ' sel' : '') + '" data-act="simple" title="Turn this on if the picture flickers, tears or goes black.">Simple Graphics: ' + (s.simple ? 'On' : 'Off') + '</button></div><p class="note menu-note"></p>' +
    '<button class="btn" data-act="howto">How to Play</button><button class="btn" data-act="quit">Save and Quit</button>';
  showScreen('pause');
}
function islesOpen() { return !!G.flags.isles || G.land === 1; }
function invBar() { const p = G.player; return '<div class="inv">' + RESOURCES.filter((r, i) => i < 5 || p.inv[r] > 0 || islesOpen()).map(r => chip(r, p.inv[r] || 0)).join('') + '</div>'; }
function canPay(cost) { const p = G.player; return Object.keys(cost).every(k => (p.inv[k] || 0) >= cost[k]); }
function recipeLock(r) {
  const p = G.player;
  if (r.needs && !p.up[r.needs]) return 'Craft ' + RECIPES.find(q => q.id === r.needs).name + ' first';
  if (r.flag && !G.flags[r.flag]) return r.flagText || 'Not yet';
  return '';
}
function buildCraft() {
  const p = G.player;
  let h = invBar() + '<div class="list">';
  for (const sec of Object.keys(RECIPE_SECTIONS)) {
    const list = RECIPES.filter(r => r.sec === sec && (!r.land || islesOpen()));
    if (!list.length) continue;
    const isOwned = r => !r.item && p.up[r.id];
    list.sort((a, b) => (isOwned(a) ? 1 : 0) - (isOwned(b) ? 1 : 0));      // things you already made sink to the bottom
    h += '<h4 class="sec">' + RECIPE_SECTIONS[sec] + ' <small>' + (sec === 'snack' ? 'make as many as you like' : list.filter(isOwned).length + ' of ' + list.length) + '</small></h4>';
    for (const r of list) {
      const owned = isOwned(r), lock = recipeLock(r), ok = !owned && !lock && canPay(r.cost);
      h += '<div class="item' + (owned ? ' owned' : '') + '"><img src="' + iconURL(r.icon) + '" alt=""><div class="info"><b>' + r.name + (r.item ? ' <small>(you have ' + (p.inv[r.item] || 0) + ')</small>' : '') + '</b><span>' + r.desc + '</span>' +
        '<div class="cost">' + (owned ? '<span class="done">Crafted!</span>' : lock ? '<span class="lock">' + lock + '</span>' : Object.keys(r.cost).map(k => chip(k, r.cost[k], p.inv[k] || 0)).join('')) + '</div></div>' +
        '<button class="btn small" data-act="craft" data-id="' + r.id + '"' + (ok ? '' : ' disabled') + '>' + (owned ? 'Done' : 'Craft') + '</button></div>';
    }
  }
  $('craft-body').innerHTML = h + '</div>';
  showScreen('craft');
}
function doCraft(id) {
  const p = G.player, r = RECIPES.find(q => q.id === id);
  if (!r || !canPay(r.cost) || (!r.item && p.up[r.id]) || recipeLock(r)) { sfx('deny'); return; }
  for (const k of Object.keys(r.cost)) p.inv[k] -= r.cost[k];
  if (r.item) p.inv[r.item] = (p.inv[r.item] || 0) + 1;
  else { p.up[r.id] = true; const hp0 = p.maxHp; recalcStats(p); p.hp += p.maxHp - hp0; }
  sfx('craft'); G.stats.crafted++;
  const sc = document.querySelector('#craft-body .list'), top = sc ? sc.scrollTop : 0;
  buildCraft();
  const sc2 = document.querySelector('#craft-body .list'); if (sc2) sc2.scrollTop = top;
  const b = document.querySelector('#craft-body [data-id="' + id + '"]'); if (b && !b.disabled) b.focus();
  if (!r.item) toast(r.name + ' crafted! ' + r.desc, r.icon);
  missionEvent('craft'); saveGame();
}
function buildTrade() {
  let h = '<p class="say">' + pick(TANUKI_LINES) + '</p>' + invBar() + '<div class="list">';
  TRADES.forEach((t, i) => {
    if (t.land && !islesOpen()) return;
    h += '<div class="item"><div class="info trade">' + Object.keys(t.give).map(k => chip(k, t.give[k], G.player.inv[k] || 0)).join('') + '<span class="arrow">for</span>' + Object.keys(t.get).map(k => chip(k, t.get[k])).join('') + '</div>' +
      '<button class="btn small" data-act="trade" data-id="' + i + '"' + (canPay(t.give) ? '' : ' disabled') + '>Swap</button></div>';
  });
  $('trade-body').innerHTML = h + '</div>';
  showScreen('trade');
}
function doTrade(i) {
  const p = G.player, t = TRADES[i];
  if (!t || !canPay(t.give)) { sfx('deny'); return; }
  for (const k of Object.keys(t.give)) p.inv[k] -= t.give[k];
  for (const k of Object.keys(t.get)) p.inv[k] = (p.inv[k] || 0) + t.get[k];
  sfx('pickup'); buildTrade();
  const b = document.querySelector('#trade-body [data-id="' + i + '"]'); if (b && !b.disabled) b.focus();
  missionEvent('item');
}
function openCraft() { sfx('click'); G.state = 'craft'; buildCraft(); }
function openTrade() { sfx('click'); G.state = 'trade'; buildTrade(); }
function openDialog(who, lines, pitch, onDone) {
  UI.dlg = { who, lines, i: 0, n: 0, t: 0, pitch: pitch || 300, onDone };
  G.state = 'dialog';
  $('dlg-who').textContent = who; $('dlg-text').textContent = '';
  showScreen('dialog');
}
function dialogTick(dt) {
  const d = UI.dlg; if (!d) return;
  const line = d.lines[d.i];
  if (d.n < line.length) {
    d.t += dt * 46; const n = Math.min(line.length, Math.floor(d.t));
    if (n !== d.n) { d.n = n; $('dlg-text').textContent = line.slice(0, n); if (n % 3 === 0) sfx('talk', { pitch: d.pitch, gap: 0.05 }); }
  }
}
function dialogNext() {
  const d = UI.dlg; if (!d) return;
  const line = d.lines[d.i];
  if (d.n < line.length) { d.n = line.length; d.t = line.length; $('dlg-text').textContent = line; return; }
  d.i++; d.n = 0; d.t = 0;
  if (d.i >= d.lines.length) { UI.dlg = null; G.state = 'play'; showScreen(null); if (d.onDone) d.onDone(); }
  else $('dlg-text').textContent = '';
}
function buildDead(lost) {
  const where = G.respawnName || 'your cave';
  $('dead-body').innerHTML = '<p>The army got you this time. You wake up at <b>' + where + '</b>.</p>' +
    (lost.length ? '<p>You dropped: ' + lost.join(' ') + '</p>' : '<p>You kept all your stuff!</p>') +
    '<p class="hint">Tip: ' + pick(['Dash (Shift) makes you impossible to hit for a moment.', 'Craft Thick Hide and Iron Scales to get tougher.', 'Healing Berries are cheap. Carry a few!', 'Red shapes on the ground show where attacks will land.', 'Run back to the cave or a hot spring to heal.', 'Your Ultimate clears the whole screen. Save it for emergencies.']) + '</p>' +
    '<button class="btn big" data-act="respawn">Get back up!</button>';
  showScreen('dead');
}
function buildWin(which) {
  const s = G.stats, p = G.player, m = Math.floor(G.time / 60), name = STAGE_NAME[p.stage] + KAIJU[p.kind].name;
  const allRelics = LANDS.reduce((a, L) => a + L.relicNames.length, 0);
  const stats = '<div class="stats"><div><b>' + s.smashed + '</b>buildings smashed</div><div><b>' + s.kills + '</b>enemies beaten</div><div><b>' + p.relics + ' / ' + allRelics + '</b>relics found</div><div><b>' + p.level + '</b>level reached</div><div><b>' + s.bestCombo + '</b>best combo</div><div><b>' + m + ' min</b>play time</div></div>';
  if (which === 2) {
    $('win-logo').innerHTML = '<span>ISLES</span><span>FREED!</span>';
    $('win-body').innerHTML = '<p>The Citadel Core goes dark. All across the Titan Isles, the robots of the Iron Legion fall silent.</p><p>Igneox roars from his volcano, the hatchlings dance, and Old Turtle smiles a very slow smile.</p><p><b>' + name + ' is the hero of the Titan Isles!</b></p>' + stats +
      '<button class="btn big" data-act="keepgoing">Keep Exploring</button><button class="btn" data-act="quit">Back to Title</button>';
  } else {
    $('win-logo').innerHTML = '<span>YOU</span><span>ESCAPED!</span>';
    $('win-body').innerHTML = '<p>' + name + ' dives into the deep blue Pacific. No army can follow you now.</p><p><b>You are FREE!</b> But far across the ocean, the Titan Isles are calling...</p>' + stats +
      '<button class="btn big" data-act="chapter2">Chapter 2: The Titan Isles</button><button class="btn" data-act="keepgoing">Keep Exploring Japan</button><button class="btn" data-act="quit">Back to Title</button>';
  }
  showScreen('win');
}
// arrow keys move between buttons in a menu
function menuKey(code) {
  const scr = UI.screen && $('scr-' + UI.screen); if (!scr) return false;
  const list = Array.from(scr.querySelectorAll('.btn:not([disabled])')); if (!list.length) return false;
  let i = list.indexOf(document.activeElement);
  const horiz = UI.screen === 'select';
  if (code === 'ArrowDown' || code === 'KeyS' || (horiz && (code === 'ArrowRight' || code === 'KeyD'))) i = (i + 1) % list.length;
  else if (code === 'ArrowUp' || code === 'KeyW' || (horiz && (code === 'ArrowLeft' || code === 'KeyA'))) i = (i - 1 + list.length) % list.length;
  else return false;
  list[i].focus(); list[i].scrollIntoView({ block: 'nearest' }); sfx('click', { gap: 0.03 });
  return true;
}

// ---------- drawing helpers ----------
function txt(ctx, s, x, y, size, col, align, weight, stroke) {
  ctx.font = (weight || 600) + ' ' + size.toFixed(1) + 'px ' + UI_FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  if (stroke !== 0) { ctx.lineJoin = 'round'; ctx.lineWidth = stroke || Math.max(2.5, size * 0.22); ctx.strokeStyle = 'rgba(22,18,40,0.85)'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = col || '#ffffff'; ctx.fillText(s, x, y);
}
function bigTxt(ctx, s, x, y, size, col, align) {
  ctx.font = size.toFixed(1) + 'px ' + TITLE_FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.2; ctx.strokeStyle = '#1e1b2e'; ctx.strokeText(s, x, y + size * 0.05);
  ctx.fillStyle = col || '#ffe14a'; ctx.fillText(s, x, y);
}
function uiBar(ctx, x, y, w, h, frac, c1, c2) {
  ctx.fillStyle = 'rgba(22,18,40,0.8)'; rrect(ctx, x - 2, y - 2, w + 4, h + 4, h / 2 + 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rrect(ctx, x, y, w, h, h / 2); ctx.fill();
  const f = clamp(frac, 0, 1);
  if (f > 0.005) {
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, c1); g.addColorStop(1, c2 || c1);
    ctx.fillStyle = g; rrect(ctx, x, y, Math.max(h, w * f), h, h / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; rrect(ctx, x + 3, y + 1.5, Math.max(1, w * f - 6), h * 0.3, h * 0.15); ctx.fill();
  }
}
function panel(ctx, x, y, w, h, r) { ctx.fillStyle = 'rgba(22,18,40,0.62)'; rrect(ctx, x, y, w, h, r); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.5; ctx.stroke(); }
function wrapText(ctx, s, maxW) {
  const words = s.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}
function abilityIcon(ctx, id, x, y, s, col) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24); ctx.lineJoin = ctx.lineCap = 'round';
  const C = col || '#ffffff';
  switch (id) {
    case 'attack': drawIcon(ctx, 'claw', 0, 0, 24); break;
    case 'dash': drawIcon(ctx, 'boot', 0, 0, 24); break;
    case 'breath': poly(ctx, [[-10, -2], [10, -8], [10, 8], [-10, 2]]); fs(ctx, C, 1.6); ctx.fillStyle = '#ffffff'; poly(ctx, [[-9, -0.8], [10, -3], [10, 3], [-9, 0.8]]); ctx.fill(); circ(ctx, -9, 0, 3.4); fs(ctx, '#ffffff', 1.4); break;
    case 'tailwhip': ctx.strokeStyle = OUT; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.arc(0, 0, 7.5, 0.4, 5.2); ctx.stroke(); ctx.strokeStyle = C; ctx.lineWidth = 3.6; ctx.stroke(); poly(ctx, [[1, -11], [9, -8], [3, -2]]); fs(ctx, C, 1.4); break;
    case 'chain': drawIcon(ctx, 'bolt', -4, -2, 21); drawIcon(ctx, 'bolt', 6, 4, 13); break;
    case 'whirl': for (let k = 0; k < 3; k++) { const r = 10.5 - k * 3.6; ctx.strokeStyle = OUT; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.arc(0, 0, r, k * 1.9, k * 1.9 + 4.4); ctx.stroke(); ctx.strokeStyle = k === 1 ? '#ffffff' : C; ctx.lineWidth = 2.4; ctx.stroke(); } break;
    case 'pinch': for (const f of [1, -1]) { poly(ctx, [[-10, f * 2], [-3, f * 11], [9, f * 9], [11, f * 2.5], [3, f * 5], [-2, f * 2]]); fs(ctx, C, 1.6); } break;
    case 'bubble': circ(ctx, 0, 0, 10); ctx.fillStyle = alpha(C, 0.35); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, 6.5, -2.6, -1.7); ctx.stroke(); break;
    case 'lavacharge': drawIcon(ctx, 'flame', -4, 0, 20); poly(ctx, [[2, -5], [12, 0], [2, 5], [4, 0]]); fs(ctx, '#ffffff', 1.5); break;
    case 'magma': for (const [px, py, r] of [[-6, 4, 5], [5, 6, 4], [1, -6, 5.5]]) { circ(ctx, px, py, r); fs(ctx, C, 1.5); ctx.fillStyle = '#fff3b0'; circ(ctx, px - r * 0.25, py - r * 0.25, r * 0.4); ctx.fill(); } break;
    case 'pulse': case 'quake': case 'storm': case 'tsunami': case 'cyclone': case 'erupt': { const p = []; for (let k = 0; k < 16; k++) { const a = k * TAU / 16, r = k % 2 ? 6 : 11; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(ctx, p); fs(ctx, C, 1.6); if (id === 'storm') drawIcon(ctx, 'bolt', 0, 0, 15);
      else if (id === 'tsunami') { ctx.strokeStyle = OUT; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-6, 3); ctx.quadraticCurveTo(-3, -6, 2, -3); ctx.quadraticCurveTo(5, -1, 3, 2); ctx.moveTo(-6, 5); ctx.lineTo(6, 5); ctx.stroke(); }
      else if (id === 'cyclone') { ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 0, 4.6, 0.3, 4.6); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 1.6, 3.4, 7.6); ctx.stroke(); }
      else if (id === 'erupt') { poly(ctx, [[-5.5, 5], [-2, -2], [2, -2], [5.5, 5]]); ctx.fillStyle = OUT; ctx.fill(); ctx.fillStyle = '#ffffff'; circ(ctx, 0, -5, 1.8); ctx.fill(); circ(ctx, -3.5, -6.5, 1.1); ctx.fill(); circ(ctx, 3.5, -6.5, 1.1); ctx.fill(); }
      else if (id === 'quake') { ctx.strokeStyle = OUT; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(0, 0); ctx.lineTo(-2, 5); ctx.moveTo(0, 0); ctx.lineTo(5, -2); ctx.stroke(); } else { circ(ctx, 0, 0, 3.6); ctx.fillStyle = '#ffffff'; ctx.fill(); } break; }
    case 'gale': for (let k = 0; k < 4; k++) { ell(ctx, Math.sin(k * 1.3) * 1.5, 8 - k * 5.5, 3 + k * 2.4, 2.2); fs(ctx, k % 2 ? '#ffffff' : C, 1.4); } break;
    case 'dust': for (const [px, py, r] of [[-5, -4, 4], [5, 2, 5], [-4, 6, 3], [6, -7, 2.5]]) { const p = []; for (let k = 0; k < 8; k++) { const a = k * TAU / 8, rr = k % 2 ? r * 0.4 : r; p.push([px + Math.cos(a) * rr, py + Math.sin(a) * rr]); } poly(ctx, p); fs(ctx, C, 1.2); } break;
    case 'slam': poly(ctx, [[-6, -11], [6, -11], [8, 0], [-8, 0]]); fs(ctx, C, 1.6); ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(11, 4); ctx.moveTo(-8, 8); ctx.lineTo(-3, 8); ctx.moveTo(3, 8); ctx.lineTo(8, 8); ctx.stroke(); break;
    case 'roll': circ(ctx, 0, 0, 9.5); fs(ctx, C, 1.6); ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(Math.cos(k * 1.26) * 4, Math.sin(k * 1.26) * 4); ctx.lineTo(Math.cos(k * 1.26) * 9, Math.sin(k * 1.26) * 9); ctx.stroke(); } break;
  }
  ctx.restore();
}

// ---------- the HUD ----------
function drawHUD(ctx) {
  const p = G.player, u = uiScale(), W = G.W, H = G.H, k = KAIJU[p.kind], glow = k.glow[p.stage];
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // low health warning
  if (p.hp < p.maxHp * 0.3 && !p.dead) { const a = 0.25 + 0.15 * Math.sin(G.time * 6); const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, 'rgba(255,30,30,' + a.toFixed(2) + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  // --- portrait and bars ---
  const px = 48 * u, py = 48 * u, pr = 34 * u;
  ctx.fillStyle = 'rgba(22,18,40,0.8)'; circ(ctx, px, py, pr + 4 * u); ctx.fill();
  ctx.save(); circ(ctx, px, py, pr); ctx.clip();
  ctx.fillStyle = mixHex(glow, '#1e1b2e', 0.55); ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  const HP = (PORTRAIT[k.body] || PORTRAIT.theropod).hud, hs = HP[2] * u;
  drawKaijuFig(ctx, playerLook(p), { x: px + HP[0] * u, y: py + HP[1] * u, t: G.time, ph: 0, move: 0, face: 1, scale: hs, stage: p.stage, charge: p.charge, jaw: p.jaw, flash: p.flash > 0 });
  ctx.restore();
  ctx.strokeStyle = p.rage >= 100 ? '#ff7a3c' : '#ffffff'; ctx.lineWidth = 2.5 * u; circ(ctx, px, py, pr); ctx.stroke();
  ctx.fillStyle = '#1e1b2e'; circ(ctx, px + pr * 0.72, py + pr * 0.72, 13 * u); ctx.fill(); ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 2 * u; ctx.stroke();
  txt(ctx, '' + p.level, px + pr * 0.72, py + pr * 0.74, 14 * u, '#ffe14a', 'center', 700, 0);
  const bx = 96 * u;
  uiBar(ctx, bx, 18 * u, 220 * u, 19 * u, p.hp / p.maxHp, p.hp < p.maxHp * 0.3 ? '#ff5a5a' : '#6fe36a', p.hp < p.maxHp * 0.3 ? '#c92a3a' : '#2fae4a');
  txt(ctx, Math.ceil(p.hp) + ' / ' + p.maxHp, bx + 110 * u, 28 * u, 12 * u, '#ffffff', 'center', 700);
  uiBar(ctx, bx, 44 * u, 180 * u, 12 * u, p.en / p.maxEn, '#7fd8ff', '#3a8fe0');
  if (p.level >= LEVEL_UNLOCK.ult) {
    const full = p.rage >= 100, pulse = full ? 0.5 + 0.5 * Math.sin(G.time * 10) : 0;
    uiBar(ctx, bx, 63 * u, 180 * u, 11 * u, p.rage / 100, full ? mixHex('#ff9a3c', '#ffffff', pulse * 0.6) : '#ffb43c', '#ff5a2c');
    if (full) txt(ctx, 'ULTIMATE READY!  [I]', bx + 190 * u, 69 * u, 12 * u, mixHex('#ffe14a', '#ffffff', pulse), 'left', 700);
  }
  uiBar(ctx, bx, 81 * u, 180 * u, 6 * u, p.level >= MAX_LEVEL ? 1 : p.xp / xpForLevel(p.level), '#ffe14a', '#e0a020');
  // --- resources ---
  let rx = 20 * u; const ry = 112 * u;
  panel(ctx, 12 * u, ry - 16 * u, 318 * u, 32 * u, 16 * u);
  const resChip = (r, y) => {
    const hot = G.gotT > 0 && G.gotKind === r;
    drawIcon(ctx, r, rx + 10 * u, y, (hot ? 24 : 20) * u); txt(ctx, '' + (p.inv[r] || 0), rx + 24 * u, y + 1 * u, 14 * u, hot ? '#ffe14a' : '#ffffff', 'left', 700);
    rx += 62 * u;
  };
  for (const r of RESOURCES.slice(0, 5)) resChip(r, ry);
  // rarer treasures get a second row once you have found some
  const extra = RESOURCES.slice(5).filter(r => p.inv[r] > 0);
  let iy = ry + 36 * u;
  if (extra.length) { panel(ctx, 12 * u, iy - 16 * u, (extra.length * 62 + 8) * u, 32 * u, 16 * u); rx = 20 * u; for (const r of extra) resChip(r, iy); iy += 36 * u; }
  for (const [it, key] of [['berry', 'H'], ['snack', 'N'], ['bubble', 'B']]) {
    if (!(p.inv[it] > 0)) continue;
    panel(ctx, 12 * u, iy - 15 * u, 92 * u, 30 * u, 15 * u);
    drawIcon(ctx, it, 30 * u, iy, 20 * u); txt(ctx, 'x' + p.inv[it], 44 * u, iy + 1 * u, 14 * u, '#ffffff', 'left', 700);
    keycap(ctx, key, 84 * u, iy, 9 * u);
    iy += 36 * u;
  }
  if (p.powerT > 0) { panel(ctx, 12 * u, iy - 15 * u, 150 * u, 30 * u, 15 * u); drawIcon(ctx, 'snack', 30 * u, iy, 20 * u); txt(ctx, 'POWER x2  ' + Math.ceil(p.powerT) + 's', 46 * u, iy + 1 * u, 13 * u, '#ffe14a', 'left', 700); }
  // --- alert stars ---
  const stars = Math.floor(G.alert + 0.001);
  if (G.alert > 0.02) {
    const sx0 = W / 2 - 60 * u;
    panel(ctx, sx0 - 22 * u, 10 * u, 164 * u, 36 * u, 18 * u);
    for (let i = 0; i < 5; i++) {
      const f = clamp(G.alert - i, 0, 1);
      ctx.globalAlpha = 0.28; drawIcon(ctx, 'star', sx0 + i * 30 * u, 28 * u, 24 * u); ctx.globalAlpha = 1;
      if (f > 0) { ctx.save(); ctx.beginPath(); ctx.rect(sx0 + i * 30 * u - 14 * u, 10 * u, 28 * u * f, 40 * u); ctx.clip(); drawIcon(ctx, 'star', sx0 + i * 30 * u, 28 * u, (24 + (i < stars ? Math.sin(G.time * 6 + i) * 2 : 0)) * u); ctx.restore(); }
    }
  }
  // --- boss health ---
  if (G.boss && !G.boss.dead) {
    const b = G.boss, bw = Math.min(460 * u, W * 0.5), bxx = W / 2 - bw / 2, byy = 62 * u;
    bigTxt(ctx, BOSS[b.boss].name, W / 2, byy, 24 * u, '#ffffff');
    uiBar(ctx, bxx, byy + 16 * u, bw, 16 * u, b.hp / b.maxHp, b.enraged ? '#ff9a3c' : '#ff5a7a', b.enraged ? '#d23a1c' : '#b3204a');
  }
  drawMinimap(ctx, u);
  drawMissionBox(ctx, u);
  drawAbilityBar(ctx, u);
  // --- combo ---
  if (G.combo >= 3 && G.comboT > 0) {
    const a = clamp(G.comboT, 0, 1), sz = (30 + Math.min(26, G.combo * 0.7)) * u * (1 + Math.max(0, G.comboT - 3) * 1.5);
    ctx.globalAlpha = a; bigTxt(ctx, 'x' + G.combo, W - 80 * u, H * 0.5, sz, G.combo >= 30 ? '#ff5aa0' : G.combo >= 15 ? '#ff9a3c' : '#ffe14a');
    txt(ctx, G.combo >= 30 ? 'UNSTOPPABLE!' : G.combo >= 15 ? 'RAMPAGE!' : 'SMASH COMBO', W - 80 * u, H * 0.5 + 30 * u, 12 * u, '#ffffff', 'center', 700); ctx.globalAlpha = 1;
  }
  // --- prompt above something you can use ---
  if (G.prompt && G.state === 'play') {
    const sx = (G.prompt.x - G.view.x0) * G.zoom, sy = (G.prompt.y - G.view.y0) * G.zoom - 74 * G.zoom / 2 - 10 * u + Math.sin(G.time * 5) * 3;
    ctx.font = '700 ' + (14 * u).toFixed(1) + 'px ' + UI_FONT; const tw = ctx.measureText(G.prompt.label).width;
    panel(ctx, sx - tw / 2 - 30 * u, sy - 16 * u, tw + 52 * u, 32 * u, 16 * u);
    keycap(ctx, 'E', sx - tw / 2 - 10 * u, sy, 10 * u); txt(ctx, G.prompt.label, sx - tw / 2 + 8 * u, sy + 1, 14 * u, '#ffffff', 'left', 700);
  }
  // --- arrow to the mission target ---
  const mt = missionTarget();
  if (mt && G.state === 'play') {
    const tx = (mt[0] + 0.5) * TILE, ty = (mt[1] + 0.5) * TILE;
    const sx = (tx - G.view.x0) * G.zoom, sy = (ty - G.view.y0) * G.zoom;
    if (sx < 40 || sx > W - 40 || sy < 60 || sy > H - 60) {
      const a = Math.atan2(sy - H / 2, sx - W / 2), rad = Math.min(W, H) * 0.36;
      const ax = W / 2 + Math.cos(a) * rad * (W / H > 1 ? 1.25 : 1), ay = H / 2 + Math.sin(a) * rad;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); const s = (1 + Math.sin(G.time * 5) * 0.12) * u;
      poly(ctx, [[16 * s, 0], [-10 * s, -12 * s], [-4 * s, 0], [-10 * s, 12 * s]]); fs(ctx, '#ffe14a', 2.5 * u); ctx.restore();
      txt(ctx, Math.round(dist(p.x, p.y, tx, ty) / TILE) + ' steps', ax - Math.cos(a) * 34 * u, ay - Math.sin(a) * 34 * u, 11 * u, '#ffe14a', 'center', 700);
    } else if (dist(p.x, p.y, tx, ty) > 90) {
      const b = Math.sin(G.time * 5) * 5 * u;
      ctx.save(); ctx.translate(sx, sy - 70 * u + b); poly(ctx, [[0, 16 * u], [-11 * u, -4 * u], [11 * u, -4 * u]]); fs(ctx, '#ffe14a', 2.5 * u); ctx.restore();
    }
  }
  // --- toasts, story strip, banner ---
  let ty2 = H - 150 * u;
  for (let i = G.toasts.length - 1; i >= 0; i--) {
    const t = G.toasts[i], a = clamp(t.t, 0, 1) * clamp((4.5 - t.t) * 5, 0, 1);
    ctx.globalAlpha = a; ctx.font = '600 ' + (14 * u).toFixed(1) + 'px ' + UI_FONT;
    const tw = ctx.measureText(t.text).width + (t.icon ? 34 * u : 0) + 28 * u;
    panel(ctx, 14 * u - (1 - a) * 40, ty2 - 17 * u, tw, 34 * u, 17 * u);
    if (t.icon) drawIcon(ctx, t.icon, 34 * u, ty2, 22 * u);
    txt(ctx, t.text, (t.icon ? 52 : 28) * u, ty2 + 1, 14 * u, '#ffffff', 'left', 600);
    ty2 -= 40 * u;
  }
  ctx.globalAlpha = 1;
  if (G.story.length && G.state === 'play') {
    const s = G.story[0], a = clamp(s.t * 3, 0, 1) * clamp((6 - s.t) * 3, 0, 1);
    ctx.globalAlpha = a; ctx.font = '600 ' + (16 * u).toFixed(1) + 'px ' + UI_FONT;
    const lines = wrapText(ctx, s.text, Math.min(W * 0.6, 640 * u)), bh = (lines.length * 22 + 20) * u, by = H - 118 * u - bh;
    let bw = 0; for (const l of lines) bw = Math.max(bw, ctx.measureText(l).width);
    panel(ctx, W / 2 - bw / 2 - 22 * u, by, bw + 44 * u, bh, 16 * u);
    lines.forEach((l, i) => txt(ctx, l, W / 2, by + (21 + i * 22) * u, 16 * u, '#fff6d8', 'center', 600));
    ctx.globalAlpha = 1;
  }
  if (G.banner) {
    const b = G.banner, a = clamp(b.t * 4, 0, 1) * clamp((b.dur - b.t) * 3, 0, 1), sc = 1 + Math.max(0, 0.25 - b.t) * 2.4;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(22,18,40,0.55)'; ctx.fillRect(0, H * 0.27 - 46 * u, W, (b.sub ? 108 : 84) * u);
    bigTxt(ctx, b.title, W / 2, H * 0.27, Math.min(54 * u, W / (b.title.length * 0.55 + 2)) * sc, '#ffe14a');
    if (b.sub) txt(ctx, b.sub, W / 2, H * 0.27 + 42 * u, 17 * u, '#ffffff', 'center', 600);
    ctx.globalAlpha = 1;
  }
  if (G.regionT > 0 && G.regionName) { ctx.globalAlpha = clamp(G.regionT, 0, 1) * clamp((4 - G.regionT) * 2, 0, 1); bigTxt(ctx, G.regionName, W / 2, H * 0.16, 30 * u, '#ffffff'); ctx.globalAlpha = 1; }
}
function keycap(ctx, label, x, y, r) {
  ctx.fillStyle = '#f4f1ea'; rrect(ctx, x - r - (label.length > 1 ? r * 0.9 : 0), y - r, r * 2 + (label.length > 1 ? r * 1.8 : 0), r * 2, r * 0.45); ctx.fill();
  ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.font = '700 ' + (r * (label.length > 1 ? 1.0 : 1.3)).toFixed(1) + 'px ' + UI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1e1b2e'; ctx.fillText(label, x, y + r * 0.08);
}
function drawAbilityBar(ctx, u) {
  const p = G.player, k = KAIJU[p.kind], glow = k.glow[p.stage], S = 58 * u, gap = 10 * u, W = G.W, H = G.H;
  const slots = [
    { id: 'attack', key: 'J', cd: p.atkCd / 0.4, name: 'Attack' },
    { id: 'dash', key: 'Shift', cd: p.dashCd / 1.05, name: 'Dash' },
    { id: k.abil[0].id, key: 'K', cd: k.abil[0].hold ? 0 : p.cd[0] / k.abil[0].cd, name: k.abil[0].name, cost: k.abil[0].hold ? 10 : k.abil[0].cost, active: p.beam },
    { id: k.abil[1].id, key: 'L', cd: p.cd[1] / k.abil[1].cd, name: k.abil[1].name, cost: k.abil[1].cost, lock: p.level < LEVEL_UNLOCK.special2 ? LEVEL_UNLOCK.special2 : 0, active: p.rollT > 0 || p.dustT > 0 || (p.shieldT > 0 && p.shieldPop) },
    { id: k.abil[2].id, key: 'I', cd: 0, name: 'Ultimate', lock: p.level < LEVEL_UNLOCK.ult ? LEVEL_UNLOCK.ult : 0, ult: true, active: p.cycloneT > 0 || p.eruptT > 0 },
  ];
  const total = slots.length * S + (slots.length - 1) * gap + 14 * u; let x = W / 2 - total / 2; const y = H - S - 18 * u;
  for (const s of slots) {
    if (s.ult) x += 14 * u;
    const ready = s.ult && p.rage >= 100 && !s.lock, pulse = 0.5 + 0.5 * Math.sin(G.time * 9);
    const low = s.cost && p.en < s.cost;
    if (ready) { ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, x + S / 2, y + S / 2, S * (0.9 + pulse * 0.25), '#ff7a3c', 0.6); ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = s.active ? mixHex(glow, '#1e1b2e', 0.3) : 'rgba(22,18,40,0.78)'; rrect(ctx, x, y, S, S, 14 * u); ctx.fill();
    ctx.strokeStyle = ready ? mixHex('#ff7a3c', '#ffe14a', pulse) : s.active ? '#ffffff' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = (ready ? 3.5 : 2) * u; ctx.stroke();
    ctx.globalAlpha = s.lock || low || (s.ult && !ready) ? 0.35 : 1;
    abilityIcon(ctx, s.id, x + S / 2, y + S / 2 - 2 * u, 34 * u, s.ult ? '#ff9a3c' : (s.id === 'attack' || s.id === 'dash') ? '#ffffff' : glow);
    ctx.globalAlpha = 1;
    if (s.ult && !s.lock && !ready) { ctx.save(); rrect(ctx, x, y, S, S, 14 * u); ctx.clip(); ctx.fillStyle = 'rgba(255,122,60,0.4)'; ctx.fillRect(x, y + S * (1 - p.rage / 100), S, S); ctx.restore(); }
    if (s.cd > 0.02) { ctx.save(); rrect(ctx, x, y, S, S, 14 * u); ctx.clip(); ctx.fillStyle = 'rgba(10,8,25,0.7)'; ctx.beginPath(); ctx.moveTo(x + S / 2, y + S / 2); ctx.arc(x + S / 2, y + S / 2, S, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(s.cd, 0, 1)); ctx.closePath(); ctx.fill(); ctx.restore(); }
    if (s.lock) { drawIcon(ctx, 'lock', x + S / 2, y + S / 2 - 4 * u, 22 * u); txt(ctx, 'Lv ' + s.lock, x + S / 2, y + S - 12 * u, 10 * u, '#ffffff', 'center', 700); }
    keycap(ctx, s.key, x + S / 2, y - 3 * u, 9 * u);
    x += S + gap;
  }
}
// Where the yellow arrow points. If the mission is in the other land, it points at the buoy that takes you there.
function missionHere(m) { return m.goal.type === 'land' ? G.land !== m.goal.n : (m.land || 0) === G.land; }
function missionTarget() {
  const m = MISSIONS[G.mission];
  if (!m) return null;
  return missionHere(m) ? m.target : [G.world.gate.x, G.world.gate.y];
}
function drawMissionBox(ctx, u) {
  const m = MISSIONS[G.mission], W = G.W;
  const mw = 250 * u, mx = W - mw - 14 * u, my = 14 * u + 170 * u + 12 * u;
  if (!m) { panel(ctx, mx, my, mw, 40 * u, 12 * u); txt(ctx, G.flags.won2 ? 'The Titan Isles are free!' : G.flags.won ? 'You escaped! Explore freely.' : '', mx + 14 * u, my + 20 * u, 13 * u, '#ffe14a', 'left', 700); return; }
  ctx.font = '500 ' + (13 * u).toFixed(1) + 'px ' + UI_FONT;
  const lines = wrapText(ctx, m.text, mw - 28 * u), g = m.goal;
  let prog = '';
  if (g.type === 'collect') prog = Object.keys(g.items).map(k => ITEMS[k].name + ' ' + Math.min(g.items[k], G.player.inv[k] || 0) + '/' + g.items[k]).join('   ');
  else if (g.type === 'smash' || g.type === 'kill') prog = Math.min(g.n, G.mprog) + ' / ' + g.n;
  else if (g.type === 'level') prog = 'Level ' + G.player.level + ' / ' + g.n;
  else if (g.type === 'free') prog = 'Cages ' + freedCount() + ' / ' + g.n;
  if (!missionHere(m)) prog = 'Swim back to ' + LANDS[m.land || 0].name + ' first!';
  const mh = (34 + lines.length * 17 + (prog ? 20 : 0) + 8) * u;
  panel(ctx, mx, my, mw, mh, 12 * u);
  const fresh = G.missionT < 2 ? 0.5 + 0.5 * Math.sin(G.time * 12) : 0;
  txt(ctx, 'MISSION ' + (G.mission + 1) + ': ' + m.title, mx + 14 * u, my + 18 * u, 13.5 * u, mixHex('#ffe14a', '#ffffff', fresh), 'left', 700);
  lines.forEach((l, i) => txt(ctx, l, mx + 14 * u, my + (38 + i * 17) * u, 13 * u, '#ffffff', 'left', 500, 2));
  if (prog) txt(ctx, prog, mx + 14 * u, my + (40 + lines.length * 17) * u, 13 * u, '#9affc8', 'left', 700, 2);
}
function mapMarkers(ctx, toXY, s, full) {
  const p = G.player, w = G.world;
  const seen = (tx, ty) => w.explored[clamp(ty, 0, w.h - 1) * w.w + clamp(tx, 0, w.w - 1)];
  SHRINES.forEach((sh, i) => { if (!G.shrines[i] && !seen(sh.x, sh.y)) return; const q = toXY(sh.x + 0.5, sh.y); if (!q) return; ctx.globalAlpha = G.shrines[i] ? 1 : 0.5; drawIcon(ctx, 'torii', q[0], q[1], s * (G.shrines[i] ? 1.15 : 0.9)); ctx.globalAlpha = 1; });
  const hq = toXY(HOME.x1 - 3, HOME.door.y); if (hq) drawIcon(ctx, 'home', hq[0], hq[1], s * 1.1);
  if (G.flags.won) { const gq = toXY(w.gate.x + 0.5, w.gate.y + 0.5); if (gq) { ctx.fillStyle = '#ff5a3c'; circ(ctx, gq[0], gq[1], s * 0.3); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); } }
  if (full || p.up.radar) w.relics.forEach((r, i) => { if (G.relics[i] || (!seen(r.x, r.y) && !p.up.radar)) return; const q = toXY(r.x + 0.5, r.y + 0.5); if (q) drawIcon(ctx, 'relic', q[0], q[1], s * 0.8); });
  for (const e of G.enemies) { if (e.dead) continue; const q = toXY(e.x / TILE, e.y / TILE); if (!q) continue; if (e.boss) drawIcon(ctx, 'skull', q[0], q[1], s * 1.2); else { ctx.fillStyle = '#ff4a4a'; circ(ctx, q[0], q[1], s * 0.16); ctx.fill(); } }
  const mt = missionTarget();
  if (mt) { const q = toXY(mt[0] + 0.5, mt[1] + 0.5, true); if (q) { const b = 1 + Math.sin(G.time * 6) * 0.15; drawIcon(ctx, 'star', q[0], q[1], s * 1.2 * b); } }
  const q = toXY(p.x / TILE, p.y / TILE);
  if (q) { ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(p.dir); poly(ctx, [[s * 0.55, 0], [-s * 0.4, -s * 0.38], [-s * 0.2, 0], [-s * 0.4, s * 0.38]]); fs(ctx, '#ffffff', 2); ctx.restore(); }
}
function drawMinimap(ctx, u) {
  const p = G.player, S = 170 * u, x = G.W - S - 14 * u, y = 14 * u, span = 64;
  const cx = p.x / TILE, cy = p.y / TILE, sc = S / span, di = dayInfo();
  // Paint just the patch of map around the player onto a small canvas of its own, round its corners, then stamp it on the screen.
  const PX = Math.max(8, Math.round(S * G.dpr));
  if (!G.miniC) G.miniC = makeCanvas(PX, PX);
  const mc = G.miniC;
  if (mc.width !== PX || mc.height !== PX) { mc.width = PX; mc.height = PX; }
  const m = mc.getContext('2d');
  m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1;
  m.fillStyle = '#1b4f93'; m.fillRect(0, 0, PX, PX);
  m.imageSmoothingEnabled = true;
  const patch = (img, perTile) => {        // perTile: how many of the picture's pixels make one map tile
    let sx = (cx - span / 2) * perTile, sy = (cy - span / 2) * perTile, sw = span * perTile, sh = span * perTile, dx = 0, dy = 0;
    const k = PX / sw;
    if (sx < 0) { dx = -sx * k; sw += sx; sx = 0; }
    if (sy < 0) { dy = -sy * k; sh += sy; sy = 0; }
    sw = Math.min(sw, img.width - sx); sh = Math.min(sh, img.height - sy);
    if (sw > 0 && sh > 0) m.drawImage(img, sx, sy, sw, sh, dx, dy, sw * k, sh * k);
  };
  patch(G.mapC, 2); patch(G.fogC, 1);
  if (di.night > 0.05) { m.fillStyle = 'rgba(20,24,70,' + (di.night * 0.35).toFixed(2) + ')'; m.fillRect(0, 0, PX, PX); }
  m.globalCompositeOperation = 'destination-in'; m.fillStyle = '#000000'; rrect(m, 0, 0, PX, PX, 16 * u * G.dpr); m.fill();
  m.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(mc, x, y, S, S);
  const edge = 6 * u;
  const toXY = (tx, ty, clampIt) => { let mx = x + (tx - cx + span / 2) * sc, my = y + (ty - cy + span / 2) * sc; if (clampIt) { mx = clamp(mx, x + 10 * u, x + S - 10 * u); my = clamp(my, y + 10 * u, y + S - 10 * u); } else if (mx < x + edge || mx > x + S - edge || my < y + edge || my > y + S - edge) return null; return [mx, my]; };
  mapMarkers(ctx, toXY, 15 * u, false);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5 * u; rrect(ctx, x, y, S, S, 16 * u); ctx.stroke();
  ctx.strokeStyle = 'rgba(22,18,40,0.8)'; ctx.lineWidth = 1.5 * u; rrect(ctx, x - 2 * u, y - 2 * u, S + 4 * u, S + 4 * u, 18 * u); ctx.stroke();
  keycap(ctx, 'M', x + 14 * u, y + S - 14 * u, 9 * u);
  // sun or moon
  const ix = x + S - 18 * u, iy = y + 18 * u;
  ctx.fillStyle = 'rgba(22,18,40,0.7)'; circ(ctx, ix, iy, 12 * u); ctx.fill();
  if (di.night > 0.5) { ctx.fillStyle = '#fff6c8'; circ(ctx, ix, iy, 7 * u); ctx.fill(); ctx.fillStyle = 'rgba(22,18,40,0.95)'; circ(ctx, ix + 3.5 * u, iy - 2 * u, 6 * u); ctx.fill(); }
  else { ctx.fillStyle = di.dusk > 0.3 ? '#ff9a3c' : '#ffe14a'; circ(ctx, ix, iy, 6.5 * u); ctx.fill(); }
}
// ---------- the big map ----------
function mapLayout() {
  const w = G.world, s = Math.min((G.W - 60) / w.w, (G.H - 150) / w.h);
  return { s, x: (G.W - w.w * s) / 2, y: (G.H - w.h * s) / 2 + 14 };
}
function canTravel() { return G.mapTravel || G.player.up.charm || G.safe; }
function drawMapScreen(ctx) {
  const u = uiScale(), W = G.W, H = G.H, w = G.world, L = mapLayout();
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  ctx.fillStyle = 'rgba(14,12,30,0.88)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); rrect(ctx, L.x, L.y, w.w * L.s, w.h * L.s, 14); ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(G.mapC, L.x, L.y, w.w * L.s, w.h * L.s);
  ctx.drawImage(G.fogC, L.x, L.y, w.w * L.s, w.h * L.s);
  ctx.restore();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; rrect(ctx, L.x, L.y, w.w * L.s, w.h * L.s, 14); ctx.stroke();
  const toXY = (tx, ty) => [L.x + tx * L.s, L.y + ty * L.s];
  for (const lm of w.landmarks) {
    if (!w.explored[lm.y * w.w + lm.x]) continue;
    const q = toXY(lm.x + 0.5, lm.y + 0.5);
    txt(ctx, lm.name, q[0], q[1] - (lm.icon === 'city' ? lm.r * L.s * 0.5 + 8 : 16) * 1, 11.5 * u, lm.icon === 'city' ? '#ffffff' : '#ffe9a8', 'center', 700);
  }
  mapMarkers(ctx, toXY, 20 * u, true);
  bigTxt(ctx, LAND.mapTitle, W / 2, 34 * u, 34 * u, '#ffe14a');
  const got = G.shrines.filter(Boolean).length;
  txt(ctx, 'Shrines ' + got + ' / ' + SHRINES.length + '      Relics ' + G.relics.filter(Boolean).length + ' / ' + RELIC_NAMES.length, W / 2, 64 * u, 13 * u, '#ffffff', 'center', 600);
  if (G.flags.won) {       // the way to the other land
    const other = LANDS[1 - G.land].name, ok = canSail();
    ctx.font = '700 ' + (13 * u).toFixed(1) + 'px ' + UI_FONT;
    const label = ok ? 'Swim to ' + other : 'Swim to ' + other + ' from your cave or a shrine', tw = ctx.measureText(label).width;
    panel(ctx, 16 * u, 18 * u, tw + 52 * u, 32 * u, 16 * u);
    ctx.globalAlpha = ok ? 1 : 0.5; keycap(ctx, 'T', 34 * u, 34 * u, 9 * u); ctx.globalAlpha = 1;
    txt(ctx, label, 52 * u, 35 * u, 13 * u, ok ? '#7fe9ff' : '#ffffff', 'left', 700);
  }
  // fast travel
  const list = SHRINES.map((s, i) => i).filter(i => G.shrines[i]);
  if (list.length && canTravel()) {
    if (G.mapSel === undefined || !G.shrines[G.mapSel]) G.mapSel = list[0];
    const s = SHRINES[G.mapSel], q = toXY(s.x + 0.5, s.y);
    ctx.strokeStyle = '#7fe9ff'; ctx.lineWidth = 3; circ(ctx, q[0], q[1], (16 + Math.sin(G.time * 6) * 3) * u); ctx.stroke();
    panel(ctx, W / 2 - 250 * u, H - 62 * u, 500 * u, 44 * u, 22 * u);
    txt(ctx, 'Fast travel to  ' + s.name, W / 2 - 20 * u, H - 40 * u, 15 * u, '#7fe9ff', 'center', 700);
    keycap(ctx, 'A', W / 2 - 228 * u, H - 40 * u, 9 * u); keycap(ctx, 'D', W / 2 - 206 * u, H - 40 * u, 9 * u); keycap(ctx, 'Enter', W / 2 + 196 * u, H - 40 * u, 10 * u);
  } else {
    panel(ctx, W / 2 - 250 * u, H - 62 * u, 500 * u, 44 * u, 22 * u);
    txt(ctx, list.length ? 'Stand at a shrine or in your cave to fast travel.' : 'Wake up a shrine to unlock fast travel.', W / 2, H - 40 * u, 14 * u, '#ffffff', 'center', 600);
  }
  txt(ctx, 'M or Esc to close', W - 24 * u, 34 * u, 12 * u, '#ffffff', 'right', 600);
}
function mapClick(mx, my) {
  if (!canTravel()) return;
  const L = mapLayout(); let best = -1, bd = 30 * uiScale();
  SHRINES.forEach((s, i) => { if (!G.shrines[i]) return; const d = dist(mx, my, L.x + (s.x + 0.5) * L.s, L.y + s.y * L.s); if (d < bd) { bd = d; best = i; } });
  if (best < 0) return;
  if (G.mapSel === best) fastTravel(best); else { G.mapSel = best; sfx('click'); }
}

// ---------- title screen background ----------
function drawTitleScene(ctx, t) {
  const W = G.W, H = G.H;
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a1f5c'); g.addColorStop(0.45, '#c9457a'); g.addColorStop(0.72, '#ff9a5a'); g.addColorStop(1, '#ffd98a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const s = H / 720, gy = H * 0.8;
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < 40; k++) { const x = hash2(k, 1, 5) * W, y = hash2(k, 2, 5) * H * 0.4; circ(ctx, x, y, (0.6 + hash2(k, 3, 5)) * s * (0.7 + 0.3 * Math.sin(t * 2 + k))); ctx.fill(); }
  glowDot(ctx, W * 0.5, gy - 60 * s, 380 * s, '#ffe9a0', 0.7); ctx.fillStyle = '#fff3c4'; circ(ctx, W * 0.5, gy - 60 * s, 120 * s); ctx.fill();
  for (let k = 0; k < 4; k++) { const x = ((hash2(k, 7, 9) * W + t * (8 + k * 4) * s) % (W + 300 * s)) - 150 * s; ctx.globalAlpha = 0.55; artCloud(ctx, x, H * (0.2 + k * 0.08), (1.6 + k * 0.4) * s); ctx.globalAlpha = 1; }
  spr(ctx, 'fuji', W * 0.5, gy + 6 * s, 2.1 * s);
  // city
  ctx.fillStyle = '#3c2a5e'; ctx.fillRect(0, gy, W, H - gy);
  for (let k = 0; k * 40 * s < W + 80; k++) { const v = (hash2(k, 3, 2) * 24) | 0, x = k * 40 * s, tall = v % 3 === 0; spr(ctx, (tall ? 'tower' : 'building') + (v % (tall ? 4 : 6)), x, gy + 30 * s + hash2(k, 5, 2) * 30 * s, 1.5 * s); }
  const hz = ctx.createLinearGradient(0, gy - 200 * s, 0, gy + 40 * s); hz.addColorStop(0, 'rgba(42,31,92,0)'); hz.addColorStop(1, 'rgba(42,31,92,0.45)'); ctx.fillStyle = hz; ctx.fillRect(0, gy - 200 * s, W, H);
  // searchlights
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 3; k++) { const x = W * (0.2 + k * 0.3), a = -Math.PI / 2 + Math.sin(t * 0.6 + k * 2) * 0.5; ctx.fillStyle = 'rgba(255,255,220,0.1)'; ctx.beginPath(); ctx.moveTo(x, gy + 20 * s); ctx.lineTo(x + Math.cos(a - 0.06) * H, gy + Math.sin(a - 0.06) * H); ctx.lineTo(x + Math.cos(a + 0.06) * H, gy + Math.sin(a + 0.06) * H); ctx.closePath(); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  // the stars of the show
  const kg = KAIJU.gojirex, beam = (t % 7) > 4.4 && (t % 7) < 6.4, ch = clamp(((t % 7) - 3.6), 0, 1) * (beam || (t % 7) < 4.4 ? 1 : 0);
  const kx = W * 0.8, ky = H * 0.98, ks = 5.2 * s;
  drawKaijuFig(ctx, { body: 'theropod', pal: kg.pal, glow: kg.glow[0] }, { x: kx, y: ky, t, ph: 0, move: 0, face: -1, scale: ks, charge: ch, jaw: beam ? 1 : ch * 0.4, headAng: -0.12 });
  if (beam) { const mx = kx - 29 * ks, my = ky - 51 * ks; ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter'; for (const [w, a, c] of [[70, 0.25, '#5cecec'], [40, 0.5, '#5cecec'], [22, 0.9, '#aef6ff'], [9, 1, '#ffffff']]) { ctx.strokeStyle = alpha(c, a); ctx.lineWidth = w * s * (1 + Math.sin(t * 50) * 0.08); ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - W, my + 60 * s); ctx.stroke(); } glowDot(ctx, mx, my, 90 * s, '#aef6ff', 0.9); ctx.globalCompositeOperation = 'source-over'; }
  const km = KAIJU.mothrai;
  drawKaijuFig(ctx, { body: 'moth', pal: km.pal, glow: km.glow[0] }, { x: W * 0.16 + Math.sin(t * 0.5) * 30 * s, y: H * 0.5 + Math.sin(t * 0.9) * 20 * s, t, face: 1, scale: 2.3 * s });
  drawEnemyFig(ctx, { type: 'heli', x: W * 0.36 + Math.sin(t * 0.4) * 60 * s, y: H * 0.42, face: 1, t, aim: 0 });
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.95); v.addColorStop(0, 'rgba(20,10,50,0)'); v.addColorStop(1, 'rgba(20,10,50,0.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
// ---------- evolution! ----------
function drawEvolve(ctx) {
  const e = G.evo, p = G.player, W = G.W, H = G.H, u = uiScale(), k = KAIJU[p.kind], t = e.t;
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  ctx.fillStyle = 'rgba(12,10,32,' + clamp(t * 2, 0, 0.86).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H * 0.62, col = k.glow[Math.min(2, e.to)];
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + t * 0.6, len = H * (0.5 + 0.3 * Math.sin(t * 3 + i)); ctx.fillStyle = alpha(col, 0.13 + (t > 1.6 ? 0.12 : 0)); ctx.beginPath(); ctx.moveTo(cx, cy - 80 * u); ctx.lineTo(cx + Math.cos(a - 0.07) * len, cy - 80 * u + Math.sin(a - 0.07) * len); ctx.lineTo(cx + Math.cos(a + 0.07) * len, cy - 80 * u + Math.sin(a + 0.07) * len); ctx.closePath(); ctx.fill(); }
  glowDot(ctx, cx, cy - 80 * u, (160 + t * 60) * u, col, 0.6);
  ctx.globalCompositeOperation = 'source-over';
  const after = t >= 1.6, st = after ? e.to : e.to - 1, grow = after ? 1 + Math.max(0, 0.35 - (t - 1.6)) * 0.8 : 1;
  const sc = 3.2 * u * (1 + st * 0.15) * grow, jit = after ? 0 : (t / 1.6) * 5;
  drawKaijuFig(ctx, { body: k.body, pal: k.pal, glow: k.glow[st] }, { x: cx + (Math.random() - 0.5) * jit - (k.body === 'quad' ? 10 * u : 0), y: cy + (Math.random() - 0.5) * jit, t: G.time, ph: 0, move: 0, face: 1, scale: sc, stage: st, charge: 1, jaw: after ? 1 : 0, flash: !after && Math.sin(t * t * 30) > 0.3 });
  if (after) { const f = clamp(1 - (t - 1.6) * 2, 0, 1); if (f > 0) { ctx.fillStyle = 'rgba(255,255,255,' + f.toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); } }
  bigTxt(ctx, after ? STAGE_NAME[e.to] + k.name.toUpperCase() + '!' : 'EVOLUTION...', cx, H * 0.16, 58 * u, '#ffe14a');
  if (after) txt(ctx, 'Bigger. Stronger. Every move is more powerful!', cx, H * 0.16 + 50 * u, 17 * u, '#ffffff', 'center', 600);
}
