'use strict';
// ============================================================
//  entities.js - everything that moves or can be picked up:
//  the player, the army, bosses, animals, loot, and the red
//  warning shapes ("zones") that big attacks paint on the ground.
// ============================================================

// Where each kind of thing is allowed to go
const RULES = {
  walk: { ground: true, water: true },
  swim: { ground: true, water: true, deep: true },
  army: { ground: true, nobase: true, nolava: true },
  boss: { ground: true, water: true, deep: true, nobase: true },
  boat: { water: true, deep: true, nobase: true },
  air:  { flying: true },
  fish: { water: true, nobase: true },
};
const BASE_SCALE = 1.12;

function inHomeZone(x, y) { const tx = x / TILE, ty = y / TILE; return tx >= HOME_ZONE.x0 && tx <= HOME_ZONE.x1 + 1 && ty >= HOME_ZONE.y0 && ty <= HOME_ZONE.y1 + 1; }

// ---------- smashing the map ----------
// THE BUG FIX: an object's health can never drop below zero (it used to wrap around
// to 255 when a strong hit did more damage than the object had health left).
function damageObj(tx, ty, dmg) {
  if (!inMap(tx, ty)) return false;
  const w = G.world, i = ty * w.w + tx, o = w.obj[i], info = OBJ_INFO[o];
  if (!info.hp) return false;
  const x = (tx + 0.5) * TILE, y = (ty + 1) * TILE - 4;
  w.ohp[i] = Math.max(0, w.ohp[i] - dmg);
  w.shakes.set(i, 0.25);
  const snd = { leaf: 'tree', pine: 'tree', petal: 'tree', rock: 'rock', crystal: 'crystal', firecrystal: 'crystal', house: 'tree', concrete: 'rock', glass: 'glass', shell: 'rock', gold: 'crystal', shroom: 'tree', bone: 'rock', sun: 'crystal', metal: 'rock' }[info.fx] || 'rock';
  if (w.ohp[i] > 0) { burst(x, y, info.fx, 3, 0.6); sfx(snd, { gap: 0.06 }); return true; }
  w.obj[i] = info.building ? OB.RUBBLE : OB.NONE;
  w.regrow.push({ i, t: info.regrow * (0.85 + Math.random() * 0.3) });
  burst(x, y, info.fx, info.building ? 16 : 9, 1.2);
  puff(x, y - 8, info.building ? 6 : 2, info.building ? '#cfc8be' : '#d8e8c8', info.building ? 12 : 7, 26);
  dropLoot(x, y - 6, info.drops);
  if (G.player.up.lucky && Math.random() < 0.3) { dropLoot(x, y - 6, info.drops); floatText(x, y - 40, 'Lucky!', '#ffd54a', 9); }
  G.stats.objects++;
  if (info.building) {
    sfx(info.fx === 'glass' ? 'glass' : 'crumble', { gap: 0.09 }); sfx('boom', { gap: 0.25 });
    shake(o === OB.TOWER || o === OB.PYLON ? 8 : 4);
    G.stats.smashed++; addAlert(info.alert * 0.075); addRage(3); addCombo(1); addXp(1 + info.alert);
    missionEvent('smash');
    if (info.alert >= 3) explosion(x, y - 20, 28);
  } else { sfx(snd, { gap: 0.05 }); addCombo(1); addRage(0.6); }
  return true;
}
// hit every smashable thing in a circle
function smashCircle(cx, cy, r, dmg) {
  const tx0 = Math.floor((cx - r) / TILE), tx1 = Math.floor((cx + r) / TILE), ty0 = Math.floor((cy - r) / TILE), ty1 = Math.floor((cy + r) / TILE);
  let n = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const ox = clamp(cx, tx * TILE, tx * TILE + TILE), oy = clamp(cy, ty * TILE, ty * TILE + TILE);
    if ((ox - cx) * (ox - cx) + (oy - cy) * (oy - cy) <= r * r && damageObj(tx, ty, dmg)) n++;
  }
  return n;
}
function updateWorldShakes(dt) { for (const [k, v] of G.world.shakes) { if (v - dt <= 0) G.world.shakes.delete(k); else G.world.shakes.set(k, v - dt); } }

// ---------- loot ----------
function dropLoot(x, y, drops) {
  if (!drops) return;
  for (const k of Object.keys(drops)) {
    let n = drops[k];
    while (n > 0) { const take = n > 3 ? 2 : 1; spawnPickup(x, y, k, take); n -= take; }
  }
}
function spawnPickup(x, y, kind, n) {
  if (G.pickups.length > 150) { addItem(kind, n, true); return; }
  const a = Math.random() * TAU, sp = 40 + Math.random() * 70;
  G.pickups.push({ x, y, kind, n, t: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, draw: drawPickup });
}
function updatePickups(dt) {
  const p = G.player, range = (p.up.magnet ? 300 : 135) * (G.flags.pip ? 1.4 : 1);
  for (let k = G.pickups.length - 1; k >= 0; k--) {
    const u = G.pickups[k];
    u.t += dt;
    const dx = p.x - u.x, dy = p.y - 12 - u.y, d = Math.hypot(dx, dy) || 1;
    if (u.t < 0.3) { u.x += u.vx * dt; u.y += u.vy * dt; u.vx *= 0.92; u.vy *= 0.92; continue; }
    if (d < range || u.pull) { u.pull = true; const sp = Math.min(620, 160 + u.t * 500); u.x += dx / d * sp * dt; u.y += dy / d * sp * dt; }
    if (d < 20) { addItem(u.kind, u.n); G.pickups.splice(k, 1); }
    else if (u.t > 90) G.pickups.splice(k, 1);
  }
}
function drawPickup(ctx, u) {
  const b = Math.sin(u.t * 6 + u.x) * 2;
  shadow(ctx, u.x, u.y + 6, 5, 2, 0.2);
  drawIcon(ctx, u.kind, u.x, u.y - 2 + b, 13);
}
function addItem(kind, n, quiet) {
  const p = G.player;
  p.inv[kind] = (p.inv[kind] || 0) + n;
  G.pickChain = (G.pickT > 0 ? G.pickChain + 1 : 0); G.pickT = 0.5;
  if (!quiet) { sfx('pickup', { chain: G.pickChain, gap: 0.03 }); floatText(p.x, p.y - 62, '+' + n + ' ' + ITEMS[kind].name, ITEMS[kind].col, 9); }
  G.gotT = 3; G.gotKind = kind;
  if (ITEMS[kind].tip && !G.flags['got_' + kind]) { G.flags['got_' + kind] = true; toast('New treasure: ' + ITEMS[kind].name + '! ' + ITEMS[kind].tip, kind); }
  missionEvent('item');
}

// ---------- growing stronger ----------
function recalcStats(p) {
  const k = KAIJU[p.kind], u = p.up, lv = p.level - 1, brain = 1 + 0.03 * mathBoost();      // Brain Boost: 3% for every Math Tower zone beaten
  p.maxHp = Math.round((k.hp * (1 + 0.09 * lv) + (u.hide ? 30 : 0) + (u.giant ? 60 : 0) + (u.sunheart ? 80 : 0) + p.relics * 8 + p.stage * 25) * brain);
  p.atk = (k.atk + 1.6 * lv + (u.claws ? 4 : 0) + (u.titan ? 8 : 0) + (u.fangs ? 12 : 0) + p.relics + p.stage * 3) * brain;
  p.speed = k.speed * (u.feet ? 1.12 : 1) * (1 + p.stage * 0.04);
  p.maxEn = k.en + (u.core ? 40 : 0) + (u.solar ? 50 : 0) + p.stage * 15;
  p.armor = Math.min(0.7, k.armor + (u.scales ? 0.2 : 0) + (u.fossilarmor ? 0.12 : 0));
  p.smash = 1 + (u.claws ? 1 : 0) + (u.titan ? 1 : 0) + (u.fangs ? 1 : 0) + p.stage;
  p.scale = BASE_SCALE * (1 + 0.15 * p.stage);
  p.hp = Math.min(p.hp, p.maxHp); p.en = Math.min(p.en, p.maxEn);
}
function addXp(n) {
  const p = G.player;
  if (p.level >= MAX_LEVEL || n <= 0) return;
  p.xp += n * (p.up.crown ? 1.25 : 1);
  while (p.level < MAX_LEVEL && p.xp >= xpForLevel(p.level)) {
    p.xp -= xpForLevel(p.level); p.level++;
    recalcStats(p); p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5);
    sfx('levelup'); floatText(p.x, p.y - 84, 'LEVEL ' + p.level + '!', '#ffe14a', 15); ring(p.x, p.y, 120, '#ffe14a', 0.6, 6);
    for (let k = 0; k < 16; k++) sparks(p.x, p.y - 30, 1, '#ffe14a', 220);
    if (p.level === LEVEL_UNLOCK.special2) banner('NEW MOVE!', KAIJU[p.kind].abil[1].name + '  (press L)');
    else if (p.level === LEVEL_UNLOCK.ult) banner('ULTIMATE UNLOCKED!', 'Fill your Rage bar, then press I');
    else if (p.level === LEVEL_UNLOCK.evolve1 || p.level === LEVEL_UNLOCK.evolve2) G.evolveQueued = true;
    else toast('Level ' + p.level + '! Stronger and tougher.', 'star');
    missionEvent('level');
  }
}
function addRage(n) {
  const p = G.player;
  if (p.level < LEVEL_UNLOCK.ult || p.ultT > 0 || p.stormT > 0 || p.cycloneT > 0 || p.eruptT > 0) return;
  const before = p.rage;
  p.rage = Math.min(100, p.rage + n * (p.up.rage ? 1.5 : 1));
  if (before < 100 && p.rage >= 100) { sfx('ultready'); floatText(p.x, p.y - 90, 'ULTIMATE READY!', '#ff7a3c', 13); }
}
function addCombo(n) { G.combo += n; G.comboT = 3.2; if (G.combo > G.stats.bestCombo) G.stats.bestCombo = G.combo; }

// ---------- the player ----------
function makePlayer(kind) {
  const p = { kind, x: (HOME.x1 + 6.5) * TILE, y: (HOME.door.y + 1) * TILE, w: 22, h: 14, face: 1, dir: 0, level: 1, xp: 0, stage: 0, relics: 0,
    inv: { wood: 0, stone: 0, metal: 0, crystal: 0, food: 0, berry: 1, snack: 0, fang: 0, frostheart: 0 }, up: {},
    hp: 1, en: 1, rage: 0, t: 0, ph: 0, move: 0, atkCd: 0, atkAnim: 0, comboStep: 0, comboT: 0, dashT: 0, dashCd: 0, iframes: 0, cd: [0, 0],
    flash: 0, kx: 0, ky: 0, lastHurt: -99, powerT: 0, ultT: 0, beam: false, beamAng: 0, spinT: 0, rollT: 0, stormT: 0, dustT: 0, jaw: 0, charge: 0, vx: 0, vy: 0, burnT: 0, ghosts: [] };
  for (const it of Object.keys(ITEMS)) if (p.inv[it] === undefined) p.inv[it] = 0;
  p.shieldT = 0; p.cycloneT = 0; p.eruptT = 0; p.phoenixAt = 0;
  recalcStats(p); p.hp = p.maxHp; p.en = p.maxEn;
  p.draw = drawPlayer;
  return p;
}
function playerRules(p) { return p.up.lungs ? RULES.swim : RULES.walk; }
function playerWade(p) {
  const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
  if (!inMap(tx, ty) || G.world.road[ty * G.world.w + tx] === 2) return 0;
  const g = groundAt(tx, ty);
  if (g === GR.SHALLOW || g === GR.SPRING) return 7;
  if (g === GR.DEEP) { const b = KAIJU[p.kind].body; return b === 'quad' || b === 'crab' || b === 'mammoth' ? 15 : b === 'serpent' ? 18 : 25; }
  return 0;
}
function updatePlayer(p, dt) {
  const k = KAIJU[p.kind];
  p.t += dt;
  for (const key of ['atkCd', 'dashCd', 'iframes', 'flash', 'comboT', 'powerT', 'spinT']) if (p[key] > 0) p[key] = Math.max(0, p[key] - dt);
  p.cd[0] = Math.max(0, p.cd[0] - dt); p.cd[1] = Math.max(0, p.cd[1] - dt);
  if (p.atkAnim > 0) { p.atkAnim += dt / 0.22; if (p.atkAnim >= 1) p.atkAnim = 0; }
  // which way are we being pushed?
  let ix = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), iy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0);
  if (G.padX || G.padY) { ix = G.padX; iy = G.padY; }
  let il = Math.hypot(ix, iy);
  if (il > 1) { ix /= il; iy /= il; il = 1; }
  if (p.ultT > 0 && p.kind !== 'mothrai') { ix = 0; iy = 0; il = 0; }
  if (il > 0.2) { p.dir = Math.atan2(iy, ix); if (Math.abs(ix) > 0.2 && !p.beam) p.face = ix > 0 ? 1 : -1; }
  const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE), g = groundAt(tx, ty);
  const onBridge = inMap(tx, ty) && G.world.road[ty * G.world.w + tx] === 2;
  let gs = onBridge ? 1 : GROUND_INFO[g].speed;
  if (k.flies && g !== GR.DEEP) gs = 1;
  if (g === GR.DEEP && p.up.lungs) gs = 0.85;
  if (p.up.boots && gs < 1 && g !== GR.DEEP && g !== GR.LAVA) gs = 1;
  if (k.swims && isWaterG(g) && !onBridge) gs = g === GR.DEEP ? 1.2 : 1.3;
  let sp = p.speed * gs;
  if (p.beam) sp *= 0.45;
  if (p.rollT > 0) sp *= 2.1;
  if (p.stormT > 0) sp *= 1.3;
  if (p.cycloneT > 0) sp *= 1.35;
  if (p.eruptT > 0) sp *= 0.6;
  let vx = ix * sp, vy = iy * sp;
  if (p.rollT > 0 && il < 0.2) { vx = Math.cos(p.dir) * sp; vy = Math.sin(p.dir) * sp; }
  if (p.dashT > 0) {
    p.dashT -= dt; vx = Math.cos(p.dashDir) * 560; vy = Math.sin(p.dashDir) * 560;
    if (Math.random() < 0.6) p.ghosts.push({ x: p.x, y: p.y, life: 0.22 });
  }
  vx += p.kx; vy += p.ky; p.kx *= Math.pow(0.002, dt); p.ky *= Math.pow(0.002, dt);
  p.vx = vx; p.vy = vy;
  const res = moveBox(p, vx * dt, vy * dt, playerRules(p));
  if (res.blocked && res.o > 0 && isSmashable(res.o)) {
    if (p.dashT > 0) { if (!p.dashHit[res.tx + ',' + res.ty]) { p.dashHit[res.tx + ',' + res.ty] = 1; damageObj(res.tx, res.ty, (p.up.spikes ? 5 : 2) + p.smash); shake(3); } }
    else if (p.rollT > 0) { p.rollHitT -= dt; if (p.rollHitT <= 0) { p.rollHitT = 0.1; damageObj(res.tx, res.ty, 3 + p.smash); shake(3); } }
  }
  if (res.blocked && res.o === 0 && il > 0 && g !== GR.DEEP && !p.up.lungs && groundAt(res.tx, res.ty) === GR.DEEP) { G.deepWarn = (G.deepWarn || 0) + dt; if (G.deepWarn > 0.6) { G.deepWarn = -6; toast('The dark water is too deep to swim... for now.', 'lungs'); } }
  // walking animation, footsteps
  const moving = il > 0.2 || p.dashT > 0 || p.rollT > 0;
  p.move = lerp(p.move, moving ? 1 : 0, Math.min(1, dt * 10));
  if (moving) {
    const before = Math.floor(p.ph / Math.PI);
    p.ph += dt * (k.body === 'quad' ? 9 : 7.5) * (sp / k.speed);
    if (Math.floor(p.ph / Math.PI) !== before && !k.flies) {
      if (isWaterG(g) && !onBridge) { sfx('splash', { gap: 0.12 }); ring(p.x, p.y, 26, '#ffffff', 0.4, 2); }
      else { sfx('step', { gap: 0.12 }); if (p.stage > 0) shake(0.8 + p.stage * 0.5); if (g !== GR.PAVE && g !== GR.CAVE) puff(p.x - p.face * 6, p.y, 1, '#d8d0bc', 4, 8); }
    }
  }
  if (p.rollT > 0) { p.rollT -= dt; p.rollAng = (p.rollAng || 0) + dt * 14 * p.face; if (Math.random() < 0.5) puff(p.x, p.y, 1, '#c9b89a', 6, 10);
    if (p.rollFire) { p.fireT = (p.fireT || 0) - dt; if (p.fireT <= 0) { p.fireT = 0.08; if (!isWaterG(g)) addField('fire', p.x - Math.cos(p.dir) * 14, p.y, 24, 2.6); } part(p.x + rand(-12, 12), p.y - rand(4, 40), rand(-30, 30), -rand(30, 90), 0.4, rand(7, 13), pick(['#ff7a2c', '#ffd54a', '#ff4a2c']), 3, { add: true, grow: -14 }); }
    if (p.rollT <= 0) p.iframes = Math.max(p.iframes, 0.3); }
  for (let q = p.ghosts.length - 1; q >= 0; q--) { p.ghosts[q].life -= dt; if (p.ghosts[q].life <= 0) p.ghosts.splice(q, 1); }
  // the ground under your feet
  G.safe = g === GR.CAVE;
  G.safeZone = inHomeZone(p.x, p.y);
  if (g === GR.LAVA && k.lavaProof) {
    if (p.hp < p.maxHp) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.06 * dt); if (Math.random() < dt * 9) part(p.x + rand(-14, 14), p.y - rand(0, 40), 0, -30, 0.7, 2.5, '#ffb43c', 0, { add: true }); }
    if (!G.flags.lavaBath) { G.flags.lavaBath = true; toast('Ahh! Lava does not burn ' + k.name + '. It heals!', 'flame'); }
  } else if (g === GR.LAVA && !k.flies && p.ultT <= 0 && !(p.shieldT > 0) && !(p.cycloneT > 0)) { p.burnT -= dt; if (p.burnT <= 0) { p.burnT = 0.5; hurtPlayer(4, p.x, p.y, true); sparks(p.x, p.y - 6, 5, '#ff9a3c', 90); if (!G.lavaTip) { G.lavaTip = true; toast('Ouch! Lava burns. Step around the orange bits.', 'flame'); } } }
  let regen = (G.time - p.lastHurt > (p.up.tide ? 3 : 6)) ? 0.015 : 0;
  if (p.up.tide && isWaterG(g) && !onBridge) regen += 0.035;
  if (g === GR.SPRING) { regen = 0.14; if (p.hp < p.maxHp && Math.random() < dt * 8) part(p.x + rand(-14, 14), p.y - rand(0, 40), 0, -30, 0.7, 2.5, '#9affc8', 0, { add: true }); if (!G.springTip && p.hp < p.maxHp) { G.springTip = true; toast('Ahh! Hot springs heal you.', 'heart'); } }
  if (G.safe) regen = 0.3;
  if (p.dustT > 0) regen += 0.055;
  if (regen && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * regen * dt);
  if (!p.beam) p.en = Math.min(p.maxEn, p.en + (p.up.core ? 15 : 9.5) * (G.safe || g === GR.SPRING ? 4 : 1) * dt);
  p.jaw = lerp(p.jaw, p.beam || p.ultT > 0 || p.eruptT > 0 ? 1 : (p.atkAnim > 0 ? 0.6 : 0), Math.min(1, dt * 14));
  p.charge = lerp(p.charge, p.beam || p.ultT > 0 || p.stormT > 0 || p.cycloneT > 0 || p.eruptT > 0 ? 1 : (p.rage >= 100 ? 0.35 + 0.2 * Math.sin(p.t * 6) : 0), Math.min(1, dt * 8));
  updateAbilities(p, dt);
}
// true while nothing can hurt the player (dashing, mid-ultimate, inside a bubble...)
function invuln(p) { return p.iframes > 0 || p.ultT > 0 || p.stormT > 0 || p.cycloneT > 0 || p.eruptT > 0 || p.shieldT > 0; }
function hurtPlayer(dmg, sx, sy, raw) {
  const p = G.player;
  if (p.dead || G.state !== 'play') return false;
  if (p.shieldT > 0) { if (!(G.blockT > G.time)) { G.blockT = G.time + 0.5; floatText(p.x, p.y - 70, 'Blocked!', '#9fe8ff', 10); sfx('bubble', { gap: 0.2 }); } return false; }
  if (!raw && invuln(p)) return false;
  let d = dmg * DIFFICULTY[G.settings.difficulty].dmg * (1 - p.armor);
  if (p.rollT > 0) d *= 0.2;
  d = Math.max(1, Math.round(d));
  p.hp -= d; p.flash = 0.12; p.lastHurt = G.time; if (!raw) p.iframes = 0.25;
  floatText(p.x, p.y - 60, '-' + d, '#ff6a6a', 11);
  shake(Math.min(10, 3 + d * 0.4)); sfx('hurt', { gap: 0.1 });
  addRage(d * 0.7);
  if (!raw && (sx !== p.x || sy !== p.y)) { const a = Math.atan2(p.y - sy, p.x - sx); p.kx += Math.cos(a) * 90; p.ky += Math.sin(a) * 90; }
  if (p.hp <= 0) {
    if (p.up.phoenix && G.time >= (p.phoenixAt || 0)) {       // Second Wind: bounce right back, once every three minutes
      p.phoenixAt = G.time + 180; p.hp = Math.round(p.maxHp * 0.5); p.iframes = 2.5;
      banner('SECOND WIND!', 'You bounce right back!', 2); sfx('heal'); sfx('levelup'); flash('#ffe6a0', 0.5);
      ring(p.x, p.y, 180, '#ffd54a', 0.7, 8); clearShots(p.x, p.y, 220, true); hitEnemies(p.x, p.y - 10, 150, p.atk * 2, 380, { stun: 1 });
    } else { p.hp = 0; knockOut(); }
  }
  else if (p.hp < p.maxHp * 0.3 && !G.lowTip && p.inv.berry > 0) { G.lowTip = true; toast('Low health! Press H to eat a Healing Berry.', 'berry'); }
  return true;
}
function playerLook(p) {
  const k = KAIJU[p.kind];
  return { body: k.body, pal: k.pal, glow: k.glow[p.stage] };
}
function drawPlayer(ctx, p) {
  const look = playerLook(p);
  const o = { x: p.x, y: p.y, t: p.t, ph: p.ph, move: p.move, face: p.face, scale: p.scale, stage: p.stage, charge: p.charge, jaw: p.jaw, atk: p.atkAnim, flash: p.flash > 0, wade: playerWade(p) };
  if (p.beam) o.headAng = clamp(Math.atan2(Math.sin(p.beamAng), Math.abs(Math.cos(p.beamAng))), -0.9, 0.9);
  if (p.spinT > 0) o.spin = (1 - p.spinT / 0.4) * TAU * 2;
  if (p.cycloneT > 0) o.spin = p.t * 22;
  if (p.rollT > 0) o.roll = p.rollAng || 0.01;
  if (p.dashT > 0) o.lean = 0.25;
  if (p.ultT > 0 && p.kind !== 'mothrai') { o.x += (Math.random() - 0.5) * 2.5; }
  for (const gh of p.ghosts) { ctx.globalAlpha = gh.life * 1.6; drawKaijuFig(ctx, look, Object.assign({}, o, { x: gh.x, y: gh.y, flash: true, wade: 0 })); }
  ctx.globalAlpha = (p.iframes > 0 && p.dashT <= 0 && Math.sin(p.t * 50) > 0) ? 0.55 : 1;
  if (p.powerT > 0) glowDot(ctx, p.x, p.y - 26 * p.scale, 50 * p.scale, '#ffd54a', 0.3 + 0.1 * Math.sin(p.t * 10));
  drawKaijuFig(ctx, look, o);
  ctx.globalAlpha = 1;
  if (p.shieldT > 0) drawBubble(ctx, p.x, p.y - 26 * p.scale, 46 * p.scale, p.shieldT);
}
function drawBubble(ctx, x, y, r, left) {
  if (left < 1 && Math.sin(left * 40) > 0.4) return;         // flickers just before it pops
  const wob = Math.sin(G.time * 5) * 1.5;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.7, 'rgba(140,225,255,0.16)'); g.addColorStop(1, 'rgba(120,215,255,0.5)');
  ctx.fillStyle = g; ell(ctx, x, y, r + wob, r - wob); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y, r * 0.78, -2.5, -1.9); ctx.stroke();
}
function mouthPos(p) {
  const s = p.scale, k = KAIJU[p.kind];
  if (k.body === 'quad') return { x: p.x + p.face * 42 * s, y: p.y - 17 * s };
  if (k.body === 'moth') return { x: p.x, y: p.y - 40 * s };
  if (k.body === 'serpent') return { x: p.x + p.face * 34 * s, y: p.y - 46 * s + playerWade(p) * s };
  if (k.body === 'crab') return { x: p.x + p.face * 33 * s, y: p.y - 34 * s };
  if (k.body === 'mammoth') return { x: p.x + p.face * 34 * s, y: p.y - 26 * s };
  return { x: p.x + p.face * 29 * s, y: p.y - 50 * s + playerWade(p) * s };
}

// ---------- the army ----------
function spawnEnemy(type, x, y, o) {
  o = o || {};
  const info = ENEMY[type], tier = o.tier || tierAt(x, y);
  const e = { type, x, y, w: info.w, h: info.h, hp: info.hp * (1 + 0.32 * (tier - 1)), dmg: info.dmg * (1 + 0.16 * (tier - 1)), cd: rand(0.8, info.cd), t: rand(0, 10),
    aim: 0, face: 1, flash: 0, stun: 0, slow: 0, kx: 0, ky: 0, homeX: x, homeY: y, city: o.city === undefined ? -1 : o.city, slot: o.slot, wave: !!o.wave, hot: 0,
    alt: info.fly ? (info.ai === 'jet' ? 70 : 46) : 0, heading: rand(0, TAU), orbit: rand(0, TAU), tier, hitT: 0 };
  e.maxHp = e.hp;
  e.rules = info.fly ? RULES.air : info.sea ? RULES.boat : RULES.army;
  e.draw = drawEnemy;
  G.enemies.push(e);
  return e;
}
function eY(e) { return e.y - (e.alt ? e.alt * 0.6 : 6); }
function eR(e) { return Math.max(e.w, e.h) / 2 + (e.alt ? 14 : 5); }
function fireShot(e, kind, tx, ty, speed, extra) {
  const sx = e.x + Math.cos(e.aim) * 10, sy = e.y - (e.alt ? e.alt : 12);
  const a = Math.atan2(ty - sy, tx - sx);
  const s = Object.assign({ x: sx, y: sy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, kind, dmg: e.dmg, life: 2.4, r: 4, t: 0 }, extra || {});
  G.shots.push(s);
  return s;
}
function updateEnemy(e, dt) {
  if (e.boss) return updateBoss(e, dt);
  const info = ENEMY[e.type], p = G.player;
  e.t += dt; if (e.flash > 0) e.flash -= dt; if (e.hitT > 0) e.hitT -= dt;
  if (Math.abs(e.kx) + Math.abs(e.ky) > 4) { moveBox(e, e.kx * dt, e.ky * dt, e.rules); const f = Math.pow(0.01, dt); e.kx *= f; e.ky *= f; }
  if (e.stun > 0) { e.stun -= dt; e.moving = false; return; }
  let slow = 1; if (e.slow > 0) { e.slow -= dt; slow = 0.4; }
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
  const peace = G.safeZone || G.safe || p.dead;
  if (!peace && d < info.range * 1.4) e.hot = 7; else if (e.hot > 0) e.hot -= dt;
  const sees = !peace && (e.hot > 0 || e.wave) && d < 1000;
  e.moving = false;
  const go = (ax, ay, sp) => { const l = Math.hypot(ax, ay) || 1; const r = moveBox(e, ax / l * sp * slow * dt, ay / l * sp * slow * dt, e.rules); e.moving = true; if (r.blocked && !e.alt) { e.side = e.side || (Math.random() < 0.5 ? 1 : -1); moveBox(e, -ay / l * sp * slow * dt * e.side, ax / l * sp * slow * dt * e.side, e.rules); if (Math.random() < dt * 0.7) e.side = -e.side; } };
  if (info.ai === 'jet') {             // jets never stop: they swoop past, drop bombs and circle back
    if (sees) { const want = Math.atan2(dy, dx); if (d > 250) e.heading += clamp(angDiff(e.heading, want), -1.7 * dt, 1.7 * dt); }
    e.x += Math.cos(e.heading) * info.speed * slow * dt; e.y += Math.sin(e.heading) * info.speed * slow * dt;
    e.cd -= dt;
    if (sees && e.cd <= 0 && d < 300 && Math.abs(angDiff(e.heading, Math.atan2(dy, dx))) < 0.6) {
      e.cd = info.cd;
      for (let k = 0; k < 3; k++) addZone({ shape: 'circle', x: p.x + Math.cos(e.heading) * (k * 62 - 50), y: p.y + Math.sin(e.heading) * (k * 62 - 50), r: 42, dur: 1.0 + k * 0.18, dmg: e.dmg, fx: 'boom' });
      sfx('missile', { gap: 0.3 });
    }
    if (!sees && d > 1500) e.dead = true;
    return;
  }
  if (!sees) {
    const hx = e.homeX - e.x, hy = e.homeY - e.y;
    if (!info.still && Math.hypot(hx, hy) > 30 && !e.wave) go(hx, hy, info.speed * 0.7);
    e.cd = Math.max(e.cd, 0.7);
    return;
  }
  if (e.charge > 0) { e.charge += dt; return; }        // a maser tank stands still while charging
  e.aim = Math.atan2(dy - 14, dx); e.face = dx >= 0 ? 1 : -1;
  e.cd -= dt * slow;
  const inRange = d < info.range;
  if (info.ai === 'heli') {
    e.orbit += dt * 0.5;
    const ox = p.x + Math.cos(e.orbit) * 150 - e.x, oy = p.y + Math.sin(e.orbit) * 110 - e.y;
    if (Math.hypot(ox, oy) > 12) go(ox, oy, info.speed);
    if (inHomeZone(e.x, e.y)) { e.x -= dx / d * 40 * dt; e.y -= dy / d * 40 * dt; }
    if (e.burst > 0) { e.burstT -= dt; if (e.burstT <= 0) { e.burst--; e.burstT = 0.13; fireShot(e, 'bullet', p.x + rand(-14, 14), p.y - 18 + rand(-10, 10), 250); sfx('shot', { gap: 0.05 }); } }
    else if (e.cd <= 0 && inRange) { e.cd = info.cd; e.burst = 3; e.burstT = 0; }
    return;
  }
  if (info.ai === 'soldier' && d < 64) go(-dx, -dy, info.speed * 1.2);
  else if (!info.still && d > info.range * 0.78) go(dx, dy, info.speed);
  if (e.cd > 0 || !inRange) return;
  e.cd = info.cd * rand(0.85, 1.2);
  switch (info.shot) {
    case 'bullet': fireShot(e, 'bullet', p.x + rand(-12, 12), p.y - 16 + rand(-10, 10), 240); sfx('shot', { gap: 0.06 }); break;
    case 'shell': fireShot(e, 'shell', p.x, p.y - 10, 195, { r: 6, life: info.range / 195 + 0.3 }); sfx('cannon', { gap: 0.1 }); puff(e.x + Math.cos(e.aim) * 18, e.y - 16, 2, '#e8e2d4', 5, 10); break;
    case 'missile': fireShot(e, 'missile', p.x, p.y - 10, 150, { r: 7, life: 5.5, homing: 2.1, hp: 1 }); sfx('missile', { gap: 0.2 }); break;
    case 'lob': addZone({ shape: 'circle', x: p.x + p.vx * 0.5, y: p.y + p.vy * 0.5, r: 46, dur: 1.5, dmg: e.dmg, fx: 'boom' }); sfx('cannon', { gap: 0.1 }); puff(e.x + 12, e.y - 30, 3, '#e8e2d4', 7, 20); break;
    case 'maser': {
      const a = Math.atan2(dy, dx), L = info.range + 40;
      e.charge = 0.001; sfx('maserCharge', { gap: 0.2 });
      addZone({ shape: 'line', x: e.x, y: e.y - 8, x2: e.x + Math.cos(a) * L, y2: e.y - 8 + Math.sin(a) * L, w: 20, dur: 1.0, dmg: e.dmg, fx: 'maser', col: '#7fe9ff', owner: e });
      break;
    }
  }
}
function drawEnemy(ctx, e) {
  if (e.boss) return drawBoss(ctx, e);
  drawEnemyFig(ctx, e);
  if (e.hp < e.maxHp && e.hp > 0) {
    const w = Math.max(18, e.w), y = e.y - (e.alt ? e.alt + 18 : e.h + 16);
    ctx.fillStyle = 'rgba(20,18,35,0.75)'; rrect(ctx, e.x - w / 2 - 1, y - 1, w + 2, 5, 2); ctx.fill();
    ctx.fillStyle = '#ff5a5a'; rrect(ctx, e.x - w / 2, y, w * clamp(e.hp / e.maxHp, 0, 1), 3, 1.5); ctx.fill();
  }
  if (e.stun > 0) for (let k = 0; k < 3; k++) { const a = e.t * 5 + k * 2.1; drawIcon(ctx, 'star', e.x + Math.cos(a) * 10, e.y - e.h - 18 - e.alt + Math.sin(a) * 3, 7); }
}
// All damage the player does to enemies goes through here
function hurtEnemy(e, dmg, kx, ky, o) {
  if (e.dead || e.hp <= 0) return false;
  const p = G.player;
  if (p.powerT > 0) dmg *= 2;
  if (e.boss === 'core' && !p.up.breaker) { if (e.hitT <= 0) { e.hitT = 0.6; floatText(e.x, e.y - 90, 'You need the Citadel Breaker!', '#ff9a6a', 11); sfx('deny', { gap: 0.3 }); } return false; }
  e.hp -= dmg; e.flash = 0.09; e.hot = 9;
  e.acc = (e.acc || 0) + dmg;
  if (!o || !o.quiet || e.hitT <= 0) { floatText(e.x, eY(e) - 16 - (e.boss ? 60 : 0), '' + Math.round(e.acc), e.boss ? '#ffe680' : '#ffffff', e.boss ? 12 : 9); e.acc = 0; e.hitT = 0.28; }
  if (!e.boss && (kx || ky)) { e.kx += kx; e.ky += ky; }
  addRage(Math.min(7, dmg * 0.13));
  if (e.hp <= 0) killEnemy(e);
  return true;
}
function killEnemy(e) {
  e.dead = true;
  if (e.boss) return bossDefeated(e);
  const info = ENEMY[e.type];
  if (info.vehicle) { explosion(e.x, eY(e), 26 + e.w * 0.5); burst(e.x, eY(e), 'metal', 8, 1.1); sfx('boom', { gap: 0.06 }); shake(5); if (!e.alt && !info.sea) decal(e.x, e.y, 'scorch', 22); }
  else { puff(e.x, e.y - 8, 5, '#ffffff', 6, 30); floatText(e.x, e.y - 20, 'Eek!', '#ffffff', 8); sfx('hit', { gap: 0.05 }); }
  dropLoot(e.x, eY(e), info.drops);
  addXp(Math.round(info.xp * (1 + 0.25 * (e.tier - 1))));
  addAlert(info.alert); addRage(3); addCombo(1);
  G.stats.kills++;
  if (e.city >= 0 && e.slot !== undefined) G.garrison[e.city].dead[e.slot] = G.time;
  missionEvent('kill');
}
// damage every enemy in a circle. Returns how many were hit.
function hitEnemies(cx, cy, r, dmg, knock, o) {
  let n = 0;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const dx = e.x - cx, dy = eY(e) - cy, rr = r + (e.boss ? e.w * 0.5 : eR(e));
    if (dx * dx + dy * dy > rr * rr) continue;
    const d = Math.hypot(dx, dy) || 1;
    if (hurtEnemy(e, dmg, knock ? dx / d * knock : 0, knock ? dy / d * knock : 0, o)) { n++; if (o && o.stun) e.stun = Math.max(e.stun || 0, e.boss ? o.stun * 0.3 : o.stun); if (o && o.slow) e.slow = o.slow; }
  }
  return n;
}
function clearShots(cx, cy, r, all) {
  let n = 0;
  for (let k = G.shots.length - 1; k >= 0; k--) {
    const s = G.shots[k];
    if ((s.x - cx) * (s.x - cx) + (s.y - cy) * (s.y - cy) > r * r) continue;
    if (!all && !s.hp) continue;
    sparks(s.x, s.y, 5, '#ffe680', 120); G.shots.splice(k, 1); n++;
  }
  return n;
}

// ---------- bullets, shells, missiles ----------
function updateShots(dt) {
  const p = G.player, py = p.y - 18 * p.scale, pr = 14 * p.scale;
  for (let k = G.shots.length - 1; k >= 0; k--) {
    const s = G.shots[k];
    s.t += dt; s.life -= dt;
    if (s.homing) { const want = Math.atan2(py - s.y, p.x - s.x), cur = Math.atan2(s.vy, s.vx), a = cur + clamp(angDiff(cur, want), -s.homing * dt, s.homing * dt), sp = Math.hypot(s.vx, s.vy); s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp; if (Math.random() < 0.5) part(s.x, s.y, 0, 0, 0.4, 3, '#d8d4cc', 3, { grow: 8 }); }
    s.x += s.vx * dt; s.y += s.vy * dt;
    const hit = !p.dead && (s.x - p.x) * (s.x - p.x) + (s.y - py) * (s.y - py) < (pr + s.r) * (pr + s.r);
    const dustEat = p.dustT > 0 && dist(s.x, s.y, p.x, p.y - 20) < 110;
    if (hit && p.shieldT > 0) { sparks(s.x, s.y, 5, '#9fe8ff', 120); sfx('bubble', { gap: 0.15 }); G.shots.splice(k, 1); continue; }      // pop!
    if (hit && invuln(p) && !dustEat) continue;       // dodged!
    if (hit || s.life <= 0 || dustEat) {
      if (dustEat) sparks(s.x, s.y, 4, '#ffe680', 90);
      else if (s.kind === 'bullet') { if (hit) hurtPlayer(s.dmg, s.x - s.vx, s.y - s.vy); sparks(s.x, s.y, 2, '#ffe680', 80); }
      else if (s.kind === 'shard' || s.kind === 'venom') { if (hit) hurtPlayer(s.dmg, s.x - s.vx, s.y - s.vy); sparks(s.x, s.y, 4, s.kind === 'venom' ? '#b6ff5a' : '#bfe9ff', 100); }
      else { explosion(s.x, s.y, s.kind === 'missile' ? 26 : 20); sfx('boom', { gap: 0.08 }); if (hit || dist(s.x, s.y, p.x, py) < 30) hurtPlayer(s.dmg, s.x, s.y); }
      G.shots.splice(k, 1);
    }
  }
}
function drawShots(ctx) {
  for (const s of G.shots) {
    if (!onScreen(s.x, s.y, 30)) continue;
    const a = Math.atan2(s.vy, s.vx);
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a);
    if (s.kind === 'bullet') { ctx.fillStyle = '#fff3a0'; rrect(ctx, -5, -1.6, 9, 3.2, 1.6); ctx.fill(); ctx.strokeStyle = '#c9772c'; ctx.lineWidth = 0.8; ctx.stroke(); }
    else if (s.kind === 'shell') { glowDot(ctx, 0, 0, 10, '#ffb43c', 0.6); ell(ctx, 0, 0, 6, 4); fs(ctx, '#3a3d46', 1.3); ctx.fillStyle = '#ffb43c'; ell(ctx, -4, 0, 3, 2); ctx.fill(); }
    else if (s.kind === 'missile') { glowDot(ctx, -9, 0, 9, '#ffb43c', 0.9); rrect(ctx, -8, -3, 14, 6, 3); fs(ctx, '#e8e8ee', 1.3); poly(ctx, [[6, -3], [11, 0], [6, 3]]); fs(ctx, '#e9472f', 1.2); poly(ctx, [[-8, -3], [-11, -6], [-5, -3]]); fs(ctx, '#e9472f', 1); poly(ctx, [[-8, 3], [-11, 6], [-5, 3]]); fs(ctx, '#e9472f', 1); }
    else if (s.kind === 'shard') { glowDot(ctx, 0, 0, 12, '#aee6ff', 0.5); poly(ctx, [[9, 0], [-2, -4.5], [-7, 0], [-2, 4.5]]); fs(ctx, '#dff6ff', 1.3); }
    else if (s.kind === 'venom') { glowDot(ctx, 0, 0, 12, '#9be33a', 0.55); ell(ctx, 0, 0, 7, 4.5); fs(ctx, '#b6ff5a', 1.3); ctx.fillStyle = '#f0ffd0'; circ(ctx, 2, -1, 1.8); ctx.fill(); }
    else if (s.kind === 'fire') { glowDot(ctx, 0, 0, 16, '#ff7a2c', 0.8); circ(ctx, 0, 0, 6); fs(ctx, '#ffd54a', 1.2); }
    ctx.restore();
  }
}

// ---------- warning zones: red shapes that show where a big attack will land ----------
function addZone(z) { z.t = 0; z.col = z.col || '#ff3b3b'; G.zones.push(z); return z; }
function inZone(z, x, y) {
  if (z.shape === 'circle') return (x - z.x) * (x - z.x) + (y - z.y) * (y - z.y) <= z.r * z.r;
  if (z.shape === 'line') {
    const vx = z.x2 - z.x, vy = z.y2 - z.y, l2 = vx * vx + vy * vy || 1, t = clamp(((x - z.x) * vx + (y - z.y) * vy) / l2, 0, 1);
    return Math.hypot(x - (z.x + vx * t), y - (z.y + vy * t)) <= z.w / 2 + 6;
  }
  const d = Math.hypot(x - z.x, y - z.y);
  return d <= z.r && Math.abs(angDiff(z.ang, Math.atan2(y - z.y, x - z.x))) <= z.arc / 2;
}
function updateZones(dt) {
  const p = G.player;
  for (let k = G.zones.length - 1; k >= 0; k--) {
    const z = G.zones[k];
    z.t += dt;
    if (z.owner && (z.owner.dead || z.owner.stun > 0) && !z.fired) { if (z.owner.charge) z.owner.charge = 0; G.zones.splice(k, 1); continue; }
    if (!z.fired && z.t >= z.dur) {
      z.fired = true; z.live = z.hold || 0;
      const hit = inZone(z, p.x, p.y - 6);
      if (hit) hurtPlayer(z.dmg, z.x, z.y);
      if (z.fx === 'boom') { explosion(z.x, z.y, z.r * 0.9); sfx('boom', { gap: 0.07 }); shake(5); }
      else if (z.fx === 'maser' || z.fx === 'laser') { beamFx(z.x, z.y - 12, z.x2, z.y2 - 12, z.w * 0.8, z.fx === 'laser' ? z.col : '#7fe9ff', 0.3); sfx('maser', { gap: 0.1 }); tempLight((z.x + z.x2) / 2, (z.y + z.y2) / 2, 220, 0.3); if (z.owner) z.owner.charge = 0; }
      else if (z.fx === 'ice') { for (let q = 0; q < 10; q++) part(z.x + rand(-z.r, z.r) * 0.6, z.y + rand(-z.r, z.r) * 0.4, 0, -rand(120, 260), 0.45, 4, pick(['#dff6ff', '#aee6ff', '#ffffff']), 1, { g: 500, add: true }); decal(z.x, z.y, 'ice', z.r); ring(z.x, z.y, z.r, '#dff6ff', 0.35, 4); sfx('crystal', { gap: 0.08 }); shake(4); }
      else if (z.fx === 'slam') { ring(z.x, z.y, z.r, '#ffffff', 0.4, 7); ring(z.x, z.y, z.r * 0.7, z.col, 0.5, 5); decal(z.x, z.y, 'crack', z.r * 0.8); puff(z.x, z.y, 10, '#cfc8be', 12, 30); sfx('heavy'); shake(11); if (!z.gentle) smashCircle(z.x, z.y, z.r * 0.8, 99); }
      else if (z.fx === 'poison') { for (let q = 0; q < 10; q++) part(z.x + rand(-z.r, z.r) * 0.6, z.y + rand(-z.r, z.r) * 0.4, rand(-30, 30), -rand(60, 200), 0.5, rand(4, 8), pick(['#9be33a', '#d8ffb0', '#5fae2c']), 3, { g: 300, add: true }); decal(z.x, z.y, 'poison', z.r); ring(z.x, z.y, z.r, '#b6ff5a', 0.35, 4); sfx('splash', { gap: 0.08 }); sfx('rock', { gap: 0.1 }); shake(4); }
      else if (z.fx === 'claw') { ring(z.x, z.y, z.r, '#ffd9a0', 0.25, 5); sfx('swing'); sfx('hit'); shake(4); }
      else if (z.fx === 'fire') { sfx('boom', { gap: 0.2 }); }
      if (z.onFire) z.onFire(z);
    }
    if (z.fired) {
      if (z.live > 0) {
        z.live -= dt; z.tick = (z.tick || 0) - dt;
        if (z.fx === 'fire') { for (let q = 0; q < 3; q++) { const t = Math.random(); part(lerp(z.x, z.x2, t) + rand(-8, 8), lerp(z.y, z.y2, t) - 10 + rand(-8, 8), rand(-20, 20), -rand(10, 50), 0.35, rand(8, 16), pick(z.pcols || ['#ff7a2c', '#ffd54a', '#ff4a2c']), 3, { add: true, grow: -14 }); } tempLight((z.x + z.x2) / 2, (z.y + z.y2) / 2, 200, 0.1); }
        if (z.tick <= 0) { z.tick = 0.25; if (inZone(z, p.x, p.y - 6)) hurtPlayer(z.dmg * 0.5, z.x, z.y); }
      } else G.zones.splice(k, 1);
    }
  }
}
function drawZones(ctx) {
  for (const z of G.zones) {
    if (z.fired && z.fx !== 'fire') continue;
    const t = clamp(z.t / z.dur, 0, 1), pulse = 0.55 + 0.25 * Math.sin(G.time * 18);
    ctx.lineWidth = 2.5; ctx.strokeStyle = alpha(z.col, 0.9 * pulse + 0.1);
    if (z.shape === 'circle') {
      ctx.fillStyle = alpha(z.col, 0.16); circ(ctx, z.x, z.y, z.r); ctx.fill(); ctx.stroke();
      ctx.fillStyle = alpha(z.col, 0.3); circ(ctx, z.x, z.y, z.r * t); ctx.fill();
      drawIcon(ctx, 'skull', z.x, z.y, 12);
    } else if (z.shape === 'line') {
      const a = Math.atan2(z.y2 - z.y, z.x2 - z.x), L = Math.hypot(z.x2 - z.x, z.y2 - z.y);
      ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(a);
      ctx.fillStyle = alpha(z.col, 0.14); rrect(ctx, 0, -z.w / 2, L, z.w, z.w / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = alpha(z.col, 0.3); rrect(ctx, 0, -z.w / 2 * t, L, z.w * t, z.w / 2 * t); ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.arc(z.x, z.y, z.r, z.ang - z.arc / 2, z.ang + z.arc / 2); ctx.closePath();
      ctx.fillStyle = alpha(z.col, 0.16); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.arc(z.x, z.y, z.r * t, z.ang - z.arc / 2, z.ang + z.arc / 2); ctx.closePath(); ctx.fillStyle = alpha(z.col, 0.3); ctx.fill();
    }
  }
}

// ---------- bosses ----------
// Do something a little later, measured in game time (so pausing the game pauses these too).
// Works both ways round: after(500, fn) or after(fn, 500).
function after(a, b) { const fn = typeof a === 'function' ? a : b, ms = typeof a === 'function' ? b : a; G.timers.push({ t: (ms || 0) / 1000, fn }); }
function updateTimers(dt) { for (let k = G.timers.length - 1; k >= 0; k--) { const q = G.timers[k]; q.t -= dt; if (q.t <= 0) { G.timers.splice(k, 1); q.fn(); } } }
function spawnBoss(id, x, y) {
  const b = BOSS[id], look = BOSS_LOOK[id] || { glow: b.col };
  const e = { boss: id, type: 'boss', x, y, w: b.w, h: 20, hp: b.hp, maxHp: b.hp, dmg: b.dmg, speed: b.speed, t: 0, ph: 0, move: 0, face: -1, flash: 0, stun: 0, slow: 0, kx: 0, ky: 0,
    cd: 2.2, act: null, actT: 0, jaw: 0, charge: 0, atk: 0, z: 0, scale: b.scale, look, tier: 4, hitT: 0, last: '', enraged: false, alt: 0 };
  e.rules = RULES.boss; e.draw = drawEnemy;
  G.enemies.push(e); G.boss = e;
  banner(b.name, b.sub); sfx('roar', { kind: b.roar || id, vol: 1.2 }); shake(12);
  return e;
}
function updateBoss(e, dt) {
  const p = G.player, B = BOSS[e.boss], k = e.scale / 1.7;
  e.t += dt; if (e.flash > 0) e.flash -= dt; if (e.hitT > 0) e.hitT -= dt;
  if (e.stun > 0 && !B.still) { e.stun -= dt; e.move = 0; return; }
  e.stun = 0;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, slow = e.slow > 0 ? 0.6 : 1;
  if (e.slow > 0) e.slow -= dt;
  if (!e.enraged && e.hp < e.maxHp * 0.5) {
    e.enraged = true; sfx('roar', { kind: B.roar || e.boss, vol: 1.2 }); shake(12); ring(e.x, e.y, 200, e.look.glow, 0.6, 8);
    floatText(e.x, e.y - 130, B.still ? 'OVERLOAD!' : 'ENRAGED!', '#ff5a3c', 14);
    if (B.adds) for (let q = 0; q < 2; q++) spawnEnemy(B.adds, e.x + rand(-300, 300), e.y - 320, { wave: true, tier: 3 });
  }
  const rage = e.enraged ? 0.72 : 1;
  e.jaw = lerp(e.jaw, e.act && (e.act === 'breath' || e.act === 'roar') ? 1 : 0, Math.min(1, dt * 10));
  e.charge = lerp(e.charge, e.act ? 1 : (e.enraged ? 0.4 : 0), Math.min(1, dt * 6));
  if (e.act) {
    e.actT -= dt;
    if (e.act === 'leap') { const t = 1 - e.actT / e.actDur; e.z = Math.sin(clamp(t, 0, 1) * Math.PI) * 130; e.x = lerp(e.fromX, e.toX, easeInOut(clamp(t, 0, 1))); e.y = lerp(e.fromY, e.toY, easeInOut(clamp(t, 0, 1))); }
    else if (e.act === 'charge' && e.actT < e.actDur - 0.9) {
      const r = moveBox(e, Math.cos(e.actAng) * 620 * dt, Math.sin(e.actAng) * 620 * dt, e.rules);
      e.move = 1; e.ph += dt * 22;
      if (r.blocked && r.o > 0) smashCircle(e.x + Math.cos(e.actAng) * 30, e.y + Math.sin(e.actAng) * 30, 40, 99);
      if (Math.random() < 0.6) {
        if (B.trail === 'scorch') { decal(e.x, e.y, 'scorch', 24); part(e.x + rand(-14, 14), e.y - rand(0, 20), rand(-20, 20), -rand(20, 70), 0.4, rand(7, 13), pick(['#ff7a2c', '#ffd54a', '#ff4a2c']), 3, { add: true, grow: -14 }); }
        else decal(e.x, e.y, B.trail || 'ice', 20);
      }
      if (!e.hitP && d < 22 + e.w * 0.55) { e.hitP = true; hurtPlayer(e.dmg, e.x, e.y); }
    }
    else if (e.act === 'swipe') e.atk = clamp(1 - e.actT / 0.3, 0.01, 1);
    if (e.actT <= 0) { e.act = null; e.z = 0; e.atk = 0; e.cd = rand(1.0, 1.7) * rage; }
    return;
  }
  // walk toward the player (machines like the Citadel Core stay put)
  if (!B.still) {
    e.face = dx >= 0 ? 1 : -1;
    if (d > B.keep) { moveBox(e, dx / d * e.speed * slow * dt, dy / d * e.speed * slow * dt, e.rules); e.move = lerp(e.move, 1, dt * 8); e.ph += dt * 6; }
    else e.move = lerp(e.move, 0, dt * 8);
  }
  e.cd -= dt;
  if (e.cd > 0 || p.dead || (B.still && d > 620)) return;
  let list = B.near ? (d < 105 * k ? B.near : B.far) : (e.enraged && B.rageMoves ? B.rageMoves : B.moves);
  let c = pick(list); if (c === e.last && list.length > 1) c = pick(list.filter(q => q !== c)); e.last = c;
  bossMove(e, B, c, Math.atan2(dy, dx), k);
}
// Every big attack a boss can do. Bosses share these and paint them in their own colour.
function bossMove(e, B, c, a, k) {
  const p = G.player, col = B.col, roar = B.roar || e.boss, live = () => !e.dead && G.boss === e;
  const flames = B.trail === 'poison' ? ['#9be33a', '#d8ffb0', '#5fae2c'] : ['#ff7a2c', '#ffd54a', '#ff4a2c'];
  switch (c) {
    case 'swipe':
      e.act = 'swipe'; e.actT = e.actDur = 0.85;
      addZone({ shape: 'cone', x: e.x, y: e.y - 6, ang: a, arc: 1.9, r: 118 * k, dur: 0.55, dmg: e.dmg, fx: 'claw', col });
      break;
    case 'breath': {
      const L = 360 * k;
      e.act = 'breath'; e.actT = e.actDur = 2.1; sfx('roar', { kind: roar, vol: 0.7, gap: 1 });
      addZone({ shape: 'line', x: e.x + Math.cos(a) * 40, y: e.y - 8, x2: e.x + Math.cos(a) * L, y2: e.y - 8 + Math.sin(a) * L, w: 46 * k, dur: 0.85, hold: 1.0, dmg: e.dmg, fx: 'fire', col, pcols: flames });
      break;
    }
    case 'leap':
      e.act = 'leap'; e.actT = e.actDur = 1.05; e.fromX = e.x; e.fromY = e.y; e.toX = p.x; e.toY = p.y;
      addZone({ shape: 'circle', x: p.x, y: p.y, r: 92 * k, dur: 1.0, dmg: e.dmg * 1.2, fx: 'slam', col }); sfx('dash');
      break;
    case 'charge': {
      const L = 440;
      e.act = 'charge'; e.actT = e.actDur = 1.65; e.actAng = a; e.hitP = false; sfx('roar', { kind: roar, vol: 0.7, gap: 1 });
      addZone({ shape: 'line', x: e.x, y: e.y, x2: e.x + Math.cos(a) * L, y2: e.y + Math.sin(a) * L, w: 60 * k, dur: 0.9, dmg: 0, fx: 'none', col });
      break;
    }
    case 'shards': {
      e.act = 'roar'; e.actT = e.actDur = 1.3;
      const n = e.enraged ? 16 : 12, kind = B.shot || 'shard';
      for (let w = 0; w < 2; w++) after(350 + w * 480, () => {
        if (!live()) return;
        for (let q = 0; q < n; q++) { const an = q / n * TAU + w * Math.PI / n; G.shots.push({ x: e.x, y: e.y - 24, vx: Math.cos(an) * 170, vy: Math.sin(an) * 170, kind, dmg: e.dmg * 0.7, life: 2.6, r: 6, t: 0 }); }
        sfx(kind === 'shard' ? 'crystal' : 'cannon'); ring(e.x, e.y, 80, col, 0.3, 4);
      });
      break;
    }
    case 'spikes':
      e.act = 'roar'; e.actT = e.actDur = 1.9;
      for (let q = 0; q < (e.enraged ? 5 : 3); q++) after(q * 380, () => { if (live()) addZone({ shape: 'circle', x: p.x + p.vx * 0.3, y: p.y + p.vy * 0.3, r: 58, dur: 0.75, dmg: e.dmg, fx: B.spike || 'ice', col }); });
      break;
    case 'missiles':
      e.act = 'roar'; e.actT = e.actDur = 1.4;
      for (let q = 0; q < (e.enraged ? 6 : 4); q++) after(q * 170, () => {
        if (!live()) return;
        const an = -Math.PI / 2 + rand(-1, 1);
        G.shots.push({ x: e.x, y: e.y - 45 * e.scale, vx: Math.cos(an) * 150, vy: Math.sin(an) * 150, kind: B.shot === 'fire' ? 'fire' : 'missile', dmg: e.dmg * 0.7, life: 5, r: 7, t: 0, homing: 2.3, hp: 1 });
        sfx('missile', { gap: 0.05 });
      });
      break;
    case 'lasers':
      e.act = 'breath'; e.actT = e.actDur = 2.4;
      for (let q = 0; q < 3; q++) after(q * 640, () => {
        if (!live()) return;
        const sx = e.x + (B.still ? 0 : e.face * 40), sy = e.y - (B.still ? 40 : 14), an = Math.atan2(p.y - sy, p.x - sx), L = 520;
        sfx('maserCharge', { gap: 0.1 });
        addZone({ shape: 'line', x: sx, y: sy, x2: sx + Math.cos(an) * L, y2: sy + Math.sin(an) * L, w: 30, dur: 0.62, dmg: e.dmg, fx: 'laser', col });
      });
      break;
    case 'bombs':
      e.act = 'roar'; e.actT = e.actDur = 1.6;
      for (let q = 0; q < 5; q++) addZone({ shape: 'circle', x: p.x + rand(-130, 130), y: p.y + rand(-100, 100), r: 56, dur: 1.0 + q * 0.16, dmg: e.dmg, fx: 'boom' });
      addZone({ shape: 'circle', x: p.x, y: p.y, r: 56, dur: 1.25, dmg: e.dmg, fx: 'boom' }); sfx('missile');
      break;
    default:      // shock: a huge ring around the boss
      e.act = 'roar'; e.actT = e.actDur = 1.5; sfx('roar', { kind: roar, vol: 0.8 });
      addZone({ shape: 'circle', x: e.x, y: e.y, r: B.still ? 230 : 210, dur: 1.15, dmg: e.dmg * 1.2, fx: 'slam', col, gentle: !!B.still });
  }
}
function drawBoss(ctx, e) {
  const B = BOSS[e.boss];
  if (B.sprite) {       // a machine: the map already shows its body, so only add the glowing eye and the hit flash
    const y = e.y + TILE * 0.5, pulse = 0.5 + 0.5 * Math.sin(e.t * (e.enraged ? 14 : 6));
    if (e.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; spr(ctx, B.sprite, e.x, y); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    glowDot(ctx, e.x, e.y - 52, 26 + pulse * 10 + e.charge * 16, e.enraged ? '#ffb43c' : B.col, 0.5 + 0.3 * pulse);
    return;
  }
  const g = groundAtPx(e.x, e.y), wade = (g === GR.DEEP ? 24 : g === GR.SHALLOW ? 7 : 0);
  if (e.z > 4) shadow(ctx, e.x, e.y, 36, 11, 0.3);
  drawKaijuFig(ctx, e.look, { x: e.x, y: e.y - e.z, t: e.t, ph: e.ph, move: e.move, face: e.face, scale: e.scale, stage: 1, charge: e.charge, jaw: e.jaw, atk: e.atk, flash: e.flash > 0, wade: e.z > 4 ? 0 : wade, roll: e.act === 'charge' && e.look.body === 'mammoth' ? 0.01 : 0 });
  if (e.stun > 0) for (let k = 0; k < 4; k++) { const a = e.t * 5 + k * 1.57; drawIcon(ctx, 'star', e.x + Math.cos(a) * 22, e.y - 118 * e.scale / 1.7 + Math.sin(a) * 5, 10); }
}
function bossDefeated(e) {
  const B = BOSS[e.boss];
  G.boss = null; G.flags[e.boss] = true;
  G.slowmo = 1.6; flash('#ffffff', 0.9); shake(24); hitStop(0.12);
  sfx('bigboom'); sfx('roar', { kind: B.roar || e.boss, vol: 0.9 });
  for (let k = 0; k < (B.still ? 16 : 7); k++) after(k * 140, () => { explosion(e.x + rand(-50, 50) * (B.still ? 2 : 1), e.y - rand(0, 90), rand(30, 55), e.look.glow); sfx('boom', { gap: 0.05 }); });
  ring(e.x, e.y, 320, e.look.glow, 0.9, 10);
  G.zones.length = 0; G.shots.length = 0;
  for (const o of G.enemies) if (!o.boss && !o.dead && (o.wave || B.still)) { o.hp = 0; killEnemy(o); }     // when the Core dies, every robot nearby pops
  dropLoot(e.x, e.y - 20 + (B.still ? 80 : 0), LAND.id === 'japan' ? { crystal: 10, metal: 10, food: 6 } : { sunstone: 6, gear: 8, gold: 4, food: 6 });
  if (B.drop) { G.player.inv[B.drop] = 1; after(1500, () => toast('You got the ' + ITEMS[B.drop].name + '!', B.drop)); }
  addXp(B.xp); G.alert = 0;
  after(900, () => banner(B.name + ' DEFEATED!', B.winText || 'Amazing!'));
  if (e.boss === 'igneox') after(3200, () => { if (G.state === 'play') openDialog('Igneox', IGNEOX_LINES, 110); });
  missionEvent('boss'); saveGame();
}

// ---------- animals ----------
function spawnCreature(type, x, y) {
  const c = { type, x, y, w: 12, h: 8, t: rand(0, 10), face: 1, seed: rand(0, 6), wt: 0, wx: 0, wy: 0, hp: CREATURE[type].hp, moving: false };
  c.draw = drawCreature; G.creatures.push(c); return c;
}
function drawCreature(ctx, c) { drawCreatureFig(ctx, c); }
function updateCreatures(dt) {
  const p = G.player;
  for (let k = G.creatures.length - 1; k >= 0; k--) {
    const c = G.creatures[k], info = CREATURE[c.type];
    c.t += dt;
    const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d > 1100 || c.hp <= 0) {
      if (c.hp <= 0) { puff(c.x, c.y - 8, 6, '#ffffff', 7, 30); dropLoot(c.x, c.y - 6, info.drops); sfx('hit', { gap: 0.05 }); addRage(1); }
      G.creatures.splice(k, 1); continue;
    }
    c.wt -= dt;
    const scared = d < 95 && c.type !== 'fish';
    if (scared) { c.wx = dx / d; c.wy = dy / d; c.wt = 0.6; }
    else if (c.wt <= 0) { c.wt = rand(1, 3.5); if (Math.random() < 0.5) { c.wx = 0; c.wy = 0; } else { const a = rand(0, TAU); c.wx = Math.cos(a); c.wy = Math.sin(a); } }
    c.moving = !!(c.wx || c.wy);
    if (c.moving) { const sp = info.speed * (scared ? 1.7 : 0.5); const r = moveBox(c, c.wx * sp * dt, c.wy * sp * dt, info.water ? RULES.fish : RULES.army); if (r.blocked) c.wt = 0; if (c.wx) c.face = c.wx > 0 ? 1 : -1; }
  }
}
function hitCreatures(cx, cy, r, dmg) { for (const c of G.creatures) if (dist(c.x, c.y - 6, cx, cy) < r + 8) c.hp -= dmg; }

// ---------- shrines, relics, friends and other things you can use ----------
const CAGE_SPOTS = [[-5, 4], [5, 4], [0, 6]];
function buildProps() {
  const P = G.props = [];
  SHRINES.forEach((s, i) => P.push({ kind: 'shrine', i, x: (s.x + 0.5) * TILE, y: s.y * TILE, draw: (ctx, o) => { spr(ctx, G.shrines[i] ? 'torii_on' : 'torii', o.x, o.y); } }));
  G.world.relics.forEach((r, i) => P.push({ kind: 'relic', i, x: (r.x + 0.5) * TILE, y: (r.y + 0.7) * TILE, draw: (ctx, o) => {
    const b = Math.sin(G.time * 3 + i) * 3; shadow(ctx, o.x, o.y, 8, 3, 0.25);
    ctx.fillStyle = 'rgba(255,225,120,0.25)'; poly(ctx, [[o.x - 5, o.y - 10], [o.x + 5, o.y - 10], [o.x + 12, o.y - 90], [o.x - 12, o.y - 90]]); ctx.fill();
    drawIcon(ctx, 'relic', o.x, o.y - 14 + b, 20); } }));
  P.push({ kind: 'turtle', x: (HOME.turtle.x + 0.5) * TILE, y: (HOME.turtle.y + 0.8) * TILE, draw: (ctx, o) => drawTurtle(ctx, o.x, o.y, G.time) });
  P.push({ kind: 'tanuki', x: (HOME.trader.x + 0.5) * TILE, y: (HOME.trader.y + 0.9) * TILE, draw: (ctx, o) => { spr(ctx, 'stall', o.x - 34, o.y - 2); drawTanuki(ctx, o.x, o.y, G.time); } });
  // the buoy that marks the way to the other land (the world draws the buoy itself)
  P.push({ kind: 'gate', x: (G.world.gate.x + 0.5) * TILE, y: (G.world.gate.y + 0.5) * TILE });
  const cage = (id, look, x, y, hp) => P.push({ kind: 'cage', id, x, y, hp, draw: (ctx, o) => {
    drawKaijuFig(ctx, look, { x: o.x, y: o.y - 5, t: G.time, ph: 0, move: 0, face: 1, scale: 0.5 });
    spr(ctx, 'cage', o.x + (o.shakeT > 0 ? Math.sin(G.time * 70) * 2 : 0), o.y); } });
  if (LAND.id === 'japan') cage('pip', BOSS_LOOK.pip, (SITES.lab.x + 0.5) * TILE, (SITES.lab.y + 2.6) * TILE, 30);
  else {
    CAGE_SPOTS.forEach(([ox, oy], i) => cage('hatch' + i, BOSS_LOOK['hatch' + i], (SITES.cages.x + ox + 0.5) * TILE, (SITES.cages.y + oy + 0.6) * TILE, 70));
    // Igneox stays at his crater as a friend once the helmet is off
    const look = Object.assign({}, BOSS_LOOK.igneox, { chained: false, pal: Object.assign({}, BOSS_LOOK.igneox.pal, { eye: '#ffd54a' }) });
    P.push({ kind: 'friend', flag: 'igneox', x: (SITES.crater.x + 0.5) * TILE, y: (SITES.crater.y + 0.5) * TILE,
      draw: (ctx, o) => drawKaijuFig(ctx, look, { x: o.x, y: o.y, t: G.time, ph: 0, move: 0, face: -1, scale: 1.9, stage: 1, charge: 0.2 }) });
  }
}
function propHidden(o) { return (o.kind === 'relic' && G.relics[o.i]) || (o.kind === 'cage' && G.flags[o.id]) || (o.kind === 'friend' && (!G.flags[o.flag] || G.boss)); }
// What can the player use right now? Sets G.prompt for the HUD and for the E key.
function updateInteract(dt) {
  const p = G.player;
  G.prompt = null;
  let best = 70;
  const tryP = (x, y, label, fn, range) => { const d = dist(p.x, p.y, x, y); if (d < (range || 70) && d < best + (range ? range - 70 : 0)) { best = d; G.prompt = { x, y, label, fn }; } };
  for (let k = G.props.length - 1; k >= 0; k--) {
    const o = G.props[k];
    if (o.kind === 'runner') { o.t += dt; o.x += o.vx * dt; o.y += o.vy * dt; o.ph += dt * 16; if (o.t > 4) G.props.splice(k, 1); continue; }
    if (propHidden(o)) continue;
    if (o.kind === 'relic') { if (dist(p.x, p.y, o.x, o.y) < 30) collectRelic(o.i, o); continue; }
    if (o.kind === 'cage') { if (o.shakeT > 0) o.shakeT -= dt; continue; }
    if (Math.abs(o.x - p.x) > 200 || Math.abs(o.y - p.y) > 200) continue;
    if (o.kind === 'shrine') tryP(o.x, o.y + 16, G.shrines[o.i] ? 'Fast Travel' : 'Wake Shrine', () => useShrine(o.i), 62);
    else if (o.kind === 'turtle') tryP(o.x, o.y, 'Talk', talkTurtle);
    else if (o.kind === 'tanuki') tryP(o.x, o.y, 'Trade', () => openTrade());
    else if (o.kind === 'gate' && G.flags.won && !G.boss) tryP(o.x, o.y, 'Swim to ' + LANDS[1 - G.land].name, () => travelLand(1 - G.land), 96);
    else if (o.kind === 'friend') tryP(o.x, o.y + 20, 'Talk', () => openDialog('Igneox', [pick(['Rumble. The islands feel warm again.', 'The Core is across the iron bridge. Break it, little titan.', 'Lava is good for the skin. Try it. Oh. Maybe not you.', 'When I was small, this volcano was small too.'])], 110), 110);
  }
  tryP((HOME.altar.x + 0.5) * TILE, (HOME.altar.y + 1) * TILE, 'Craft', () => openCraft(), 64);
  if (G.prompt && pressed('interact')) { G.prompt.fn(); }
}
function collectRelic(i, o) {
  const p = G.player;
  G.relics[i] = true; p.relics++; recalcStats(p); p.hp = Math.min(p.maxHp, p.hp + 8);
  sfx('craft'); sfx('gong'); ring(o.x, o.y, 110, '#ffd54a', 0.7, 6); for (let k = 0; k < 14; k++) sparks(o.x, o.y - 14, 1, '#ffd54a', 200);
  banner('RELIC FOUND!', RELIC_NAMES[i] + '   Health +8, Attack +1   (' + G.relics.filter(Boolean).length + ' of ' + RELIC_NAMES.length + ' in ' + LAND.name + ')');
  addXp(30); saveGame();
}
function useShrine(i) {
  if (!G.shrines[i]) {
    const s = SHRINES[i], x = (s.x + 0.5) * TILE, y = s.y * TILE;
    G.shrines[i] = true; G.lastShrine = i;
    sfx('gong'); ring(x, y, 160, '#7fe9ff', 0.9, 7); ring(x, y, 90, '#ffffff', 0.6, 5); for (let k = 0; k < 20; k++) sparks(x, y - 30, 1, '#7fe9ff', 240);
    flash('#bff4ff', 0.3);
    banner(s.name.toUpperCase(), 'Shrine awake! Press E here to fast travel.');
    G.player.hp = G.player.maxHp; addXp(25); missionEvent('shrine'); saveGame();
  } else { G.lastShrine = i; openMap(true); }
}
function talkTurtle() {
  const lines = (TURTLE_LINES[G.mission] || TURTLE_LINES[TURTLE_LINES.length - 1]).slice();
  if (G.flags.talked) lines.push(pick(TURTLE_TIPS));
  G.flags.talked = true;
  openDialog('Old Turtle', lines, 180, () => missionEvent('talk'));
}
function freedCount() { return CAGE_SPOTS.filter((s, i) => G.flags['hatch' + i]).length; }
// attacks can break cages open
function hitProps(cx, cy, r, dmg) {
  for (const o of G.props) {
    if (o.kind !== 'cage' || G.flags[o.id]) continue;
    if (dist(o.x, o.y - 16, cx, cy) > r + 22) continue;
    o.hp -= dmg; o.shakeT = 0.2; sfx('rock', { gap: 0.08 }); sparks(o.x, o.y - 20, 6, '#ffe680', 140);
    if (o.hp > 0) continue;
    G.flags[o.id] = true; burst(o.x, o.y, 'metal', 14, 1.2); sfx('crumble'); shake(6);
    sfx('roar', { kind: 'pip' });
    if (o.id === 'pip') {
      G.pip = { x: o.x, y: o.y, t: 0, ph: 0, move: 0, face: 1, biteT: 2 }; G.pip.draw = drawPip;
      openDialog('Pip', PIP_LINES, 700, () => { missionEvent('rescue'); saveGame(); });
    } else {
      const n = +o.id.slice(5), look = BOSS_LOOK[o.id], a = Math.atan2(HOME.door.y * TILE - o.y, HOME.x1 * TILE - o.x);
      G.props.push({ kind: 'runner', x: o.x, y: o.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, t: 0, ph: 0,
        draw: (ctx, q) => { ctx.globalAlpha = clamp(4 - q.t, 0, 1); drawKaijuFig(ctx, look, { x: q.x, y: q.y, t: G.time, ph: q.ph, move: 1, face: q.vx >= 0 ? 1 : -1, scale: 0.5 }); ctx.globalAlpha = 1; } });
      floatText(o.x, o.y - 50, HATCHLING_LINES[n % HATCHLING_LINES.length], '#ffffff', 11);
      ring(o.x, o.y, 90, look.glow, 0.6, 5); addXp(60);
      toast('Hatchling freed! ' + freedCount() + ' of ' + CAGE_SPOTS.length, 'heart');
      missionEvent('free'); saveGame();
    }
  }
}
function updatePip(dt) {
  const q = G.pip, p = G.player; if (!q) return;
  q.t += dt;
  const tx = p.x - p.face * 46, ty = p.y + 10, d = dist(q.x, q.y, tx, ty);
  if (d > 600) { q.x = tx; q.y = ty; }
  if (d > 14) { const sp = Math.min(p.speed * 1.5, d * 4); q.x += (tx - q.x) / d * sp * dt; q.y += (ty - q.y) / d * sp * dt; q.face = tx > q.x ? 1 : -1; q.ph += dt * 14; q.move = lerp(q.move, 1, dt * 10); }
  else { q.move = lerp(q.move, 0, dt * 10); q.face = p.face; }
  q.biteT -= dt;
  if (q.biteT <= 0) {
    q.biteT = G.player.up.piparmor ? 1.1 : 2.2;
    let best = null, bd = 150;
    for (const e of G.enemies) { if (e.dead || e.boss || e.alt) continue; const dd = dist(e.x, e.y, q.x, q.y); if (dd < bd) { bd = dd; best = e; } }
    if (best) { hurtEnemy(best, (4 + G.player.level * 1.5) * (G.player.up.piparmor ? 2 : 1), 0, 0); sparks(best.x, best.y - 8, 5, '#fff3b8', 120); sfx('roar', { kind: 'pip', vol: 0.5, gap: 1 }); q.x = lerp(q.x, best.x, 0.5); q.y = lerp(q.y, best.y, 0.5); }
  }
}
function drawPip(ctx, q) { drawKaijuFig(ctx, BOSS_LOOK.pip, { x: q.x, y: q.y, t: q.t, ph: q.ph, move: q.move, face: q.face, scale: 0.5, wade: isWaterG(groundAtPx(q.x, q.y)) ? 6 : 0 }); }

// ---------- lists for the renderer ----------
function collectDrawables(list) {
  const p = G.player;
  p.y0 = p.y; list.push(p);
  for (const e of G.enemies) if (!e.alt && onScreen(e.x, e.y, 160)) list.push(e);
  for (const c of G.creatures) if (onScreen(c.x, c.y, 40)) list.push(c);
  for (const u of G.pickups) if (onScreen(u.x, u.y, 20)) list.push(u);
  for (const o of G.props) if (o.draw && !propHidden(o) && onScreen(o.x, o.y, 160)) list.push(o);
  if (G.pip) list.push(G.pip);
  collectAbilityDrawables(list);
}
function drawFlyers(ctx) {
  for (const e of G.enemies) if (e.alt && onScreen(e.x, e.y, 120)) drawEnemy(ctx, e);
  drawLobs(ctx);
  drawShots(ctx);
}
function collectEntityLights() {
  const p = G.player;
  addLight(p.x, p.y - 20, 190, 0.6);
  if (p.charge > 0.2) addLight(p.x, p.y - 30, 240, p.charge * 0.6);
  for (const t of G.tlights) addLight(t.x, t.y, t.r, clamp(t.life / t.max, 0, 1));
  for (const o of G.props) { if (propHidden(o) || !onScreen(o.x, o.y, 200)) continue; if (o.kind === 'shrine' && G.shrines[o.i]) addLight(o.x, o.y - 20, 150, 0.7); else if (o.kind === 'relic') addLight(o.x, o.y - 10, 90, 0.7); else if (o.kind === 'turtle' || o.kind === 'tanuki' || o.kind === 'gate') addLight(o.x, o.y - 10, 120, 0.6); }
  for (const f of G.fields) if (onScreen(f.x, f.y, 120)) addLight(f.x, f.y, f.r * 2.2, 0.45);
  for (const l of G.lobs) addLight(l.x1, l.y1, 60, 0.3);
  addLight((HOME.altar.x + 0.5) * TILE, (HOME.altar.y + 0.5) * TILE, 150, 0.7);
  for (const s of G.shots) addLight(s.x, s.y, 40, 0.5);
  for (const e of G.enemies) if (e.boss) addLight(e.x, e.y - 40, 240, 0.6); else if (ENEMY[e.type].fly && onScreen(e.x, e.y, 100)) addLight(e.x, e.y, 80, 0.4);
  for (const b of G.beams) addLight((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 200, 0.5);
}
function drawEntityGlows(ctx) { drawAbilityGlows(ctx); }
