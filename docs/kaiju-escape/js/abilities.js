'use strict';
// ============================================================
//  abilities.js - everything the player can DO.
//   J  three-hit combo (the third hit is a big slam)
//   Shift  dash (you cannot be hurt while dashing)
//   K / L  two special moves, different for each kaiju
//   I  the ULTIMATE, once the Rage bar is full
// ============================================================

function abilReset() { G.slashes = []; G.tornados = []; G.spikes = []; G.domes = []; G.fields = []; G.lobs = []; G.waves = []; }

// Aim help: if an enemy is roughly in front of you, aim straight at it.
function aimDir(p, range, cone) {
  let best = null, bd = range;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = dist(p.x, p.y - 14, e.x, eY(e));
    if (d >= bd) continue;
    const a = Math.atan2(eY(e) - (p.y - 14), e.x - p.x);
    if (Math.abs(angDiff(p.dir, a)) < cone) { best = a; bd = d; }
  }
  return best === null ? p.dir : best;
}
function specialPower(p) { return (p.up.surge ? 1.3 : 1); }
function noEnergy(p) { if (!(G.denyT > 0)) { G.denyT = 0.6; sfx('deny'); floatText(p.x, p.y - 70, 'No energy!', '#7fd0ff', 9); } }

// ---------- basic attack ----------
function playerAttack(p) {
  if (p.atkCd > 0 || p.ultT > 0 || p.rollT > 0 || p.cycloneT > 0 || p.beam) return;
  const step = p.comboT > 0 ? (p.comboStep % 3) + 1 : 1, heavy = step === 3;
  p.comboStep = step; p.comboT = 0.75;
  const a = aimDir(p, 130, 1.35), s = p.scale;
  if (Math.abs(Math.cos(a)) > 0.25) p.face = Math.cos(a) > 0 ? 1 : -1;
  const vw = p.up.vinewhip ? 1.25 : 1;
  const reach = (heavy ? 40 : 32) * s * vw, r = (heavy ? (p.up.stomp ? 68 : 50) : 33) * s * vw;
  const cx = p.x + Math.cos(a) * reach, cy = p.y - 8 + Math.sin(a) * reach;
  const dmg = p.atk * (heavy ? (p.up.stomp ? 2.8 : 2.2) : 1);
  const n = hitEnemies(cx, cy - 6, r, dmg, heavy ? 240 : 90);
  const m = smashCircle(cx, cy, r * 0.82, p.smash * (heavy ? 2 : 1));
  hitCreatures(cx, cy, r, dmg); hitProps(cx, cy, r, dmg); clearShots(cx, cy - 8, r, false);
  G.slashes.push({ x: p.x + Math.cos(a) * reach * 0.6, y: p.y - 18 * s + Math.sin(a) * reach * 0.6, ang: a, r: r * 0.95, life: 0.16, max: 0.16, heavy, flip: step === 2 });
  p.atkCd = heavy ? 0.4 : 0.21; p.atkAnim = 0.01;
  p.kx += Math.cos(a) * (heavy ? 150 : 70); p.ky += Math.sin(a) * (heavy ? 150 : 70);
  sfx('swing', { gap: 0.05 });
  if (n) { sfx('hit', { gap: 0.04 }); hitStop(heavy ? 0.07 : 0.03); }
  if (heavy) { sfx('heavy'); ring(cx, cy, r * 1.3, '#ffffff', 0.3, 5); shake(n || m ? 8 : 4); puff(cx, cy, 5, '#d8d0bc', 8, 20); if (!isWaterG(groundAtPx(cx, cy))) decal(cx, cy, 'crack', r * 0.7); }
  else if (n || m) shake(2.5);
}
function playerDash(p) {
  if (p.dashCd > 0 || p.rollT > 0 || p.ultT > 0 || p.cycloneT > 0) return;
  p.dashT = 0.2; p.dashCd = p.up.feet ? 0.75 : 1.05; p.iframes = Math.max(p.iframes, 0.34);
  p.dashDir = p.dir; p.dashHit = {}; p.dashE = new Set();
  if (p.beam) stopBeam(p);
  sfx('dash'); puff(p.x, p.y, 4, '#ffffff', 7, 10);
}

// ---------- special moves ----------
function trySpecial(p, i) {
  const ab = KAIJU[p.kind].abil[i];
  if (p.ultT > 0 || p.rollT > 0 || p.cycloneT > 0) return;
  if (i === 1 && p.level < LEVEL_UNLOCK.special2) { if (!(G.denyT > 0)) { G.denyT = 1; sfx('deny'); floatText(p.x, p.y - 70, 'Unlocks at Level ' + LEVEL_UNLOCK.special2, '#ffffff', 9); } return; }
  if (ab.hold) return;                      // held moves (the beam) are handled every frame
  if (p.cd[i] > 0) return;
  if (p.en < ab.cost) return noEnergy(p);
  p.en -= ab.cost; p.cd[i] = ab.cd * (p.up.turbo ? 0.75 : 1);
  SPECIALS[ab.id](p);
}
const SPECIALS = {
  // Gojirex: spin and smack everything nearby
  tailwhip(p) {
    const r = 88 * (1 + 0.12 * p.stage) * p.scale / BASE_SCALE, pw = specialPower(p);
    p.spinT = 0.4; p.iframes = Math.max(p.iframes, 0.3);
    hitEnemies(p.x, p.y - 12, r, p.atk * 2.4 * pw, 300);
    smashCircle(p.x, p.y - 6, r * 0.82, 2 + p.smash);
    hitCreatures(p.x, p.y, r, 99); hitProps(p.x, p.y, r, p.atk * 2);
    const n = clearShots(p.x, p.y - 14, r + 20, true);
    if (n) floatText(p.x, p.y - 80, 'Blocked!', '#ffe680', 10);
    ring(p.x, p.y - 4, r, '#ffffff', 0.3, 7); ring(p.x, p.y - 4, r * 0.7, KAIJU[p.kind].glow[p.stage], 0.4, 4);
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; puff(p.x + Math.cos(a) * r * 0.7, p.y + Math.sin(a) * r * 0.6, 1, '#d8d0bc', 9, 16); }
    sfx('swing'); sfx('heavy'); shake(8); hitStop(0.05);
  },
  // Mothrai: three tornadoes
  gale(p) {
    const a = aimDir(p, 320, 0.9);
    for (const off of [-0.3, 0, 0.3]) G.tornados.push({ x: p.x + Math.cos(a + off) * 26, y: p.y - 4 + Math.sin(a + off) * 26, vx: Math.cos(a + off) * 250, vy: Math.sin(a + off) * 250, life: 1.5, t: Math.random() * 3, tick: 0, s: 1 + 0.2 * p.stage, draw: drawTornado });
    p.atkAnim = 0.01; sfx('wind'); sfx('swing'); shake(3);
  },
  // Mothrai: a healing, slowing, bullet-eating cloud
  dust(p) {
    p.dustT = 5; sfx('heal'); ring(p.x, p.y - 10, 115, KAIJU[p.kind].glow[p.stage], 0.6, 5);
    for (let k = 0; k < 30; k++) part(p.x + rand(-90, 90), p.y - 20 + rand(-70, 70), rand(-20, 20), rand(-30, 10), rand(0.6, 1.4), rand(1.5, 3.5), pick(['#ffe680', '#ffb0f0', '#ffffff']), 0, { add: true });
  },
  // Kragodon: stomp
  slam(p) {
    const r = 118 * (1 + 0.12 * p.stage), pw = specialPower(p);
    hitEnemies(p.x, p.y - 8, r, p.atk * 2.7 * pw, 200, { stun: 1.7 });
    smashCircle(p.x, p.y - 6, r * 0.75, 3 + p.smash);
    hitCreatures(p.x, p.y, r, 99); hitProps(p.x, p.y, r, p.atk * 2.5); clearShots(p.x, p.y - 10, r, false);
    ring(p.x, p.y, r, '#ffffff', 0.35, 8); ring(p.x, p.y, r * 0.6, '#ffb43c', 0.45, 5);
    decal(p.x, p.y, 'crack', r * 0.75);
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; burst(p.x + Math.cos(a) * r * 0.6, p.y + Math.sin(a) * r * 0.5, 'rock', 2, 1.3); }
    p.atkAnim = 0.01; sfx('heavy'); sfx('boom'); shake(12); hitStop(0.07);
  },
  // Kragodon: become a boulder
  roll(p) { p.rollT = 2.6; p.rollFire = false; p.rollHitT = 0; p.rollE = new Map(); sfx('dash'); sfx('rock'); },
};
function stopBeam(p) { p.beam = false; beamSound(false); }

// ---------- ultimates ----------
function tryUlt(p) {
  if (p.ultT > 0 || p.stormT > 0 || p.cycloneT > 0 || p.eruptT > 0) return;
  if (p.level < LEVEL_UNLOCK.ult) { if (!(G.denyT > 0)) { G.denyT = 1; sfx('deny'); floatText(p.x, p.y - 70, 'Ultimate unlocks at Level ' + LEVEL_UNLOCK.ult, '#ffffff', 9); } return; }
  if (p.rage < 100) { if (!(G.denyT > 0)) { G.denyT = 0.8; sfx('deny'); floatText(p.x, p.y - 70, 'Rage not full yet!', '#ff9a6a', 9); } return; }
  p.rage = 0; p.rollT = 0; if (p.beam) stopBeam(p);
  G.stats.ults++;
  const k = KAIJU[p.kind];
  banner(k.abil[2].name + '!', '', 1.3);
  sfx('roar', { kind: p.kind, vol: 1.2 }); sfx('ult');
  switch (k.abil[2].id) {
    case 'pulse': p.ultT = 1.0; p.ultKind = 'pulse'; G.slowmo = 0.9; break;
    case 'storm': p.stormT = 4.6; p.strikeT = 0.4; flash('#bfe9ff', 0.4); break;
    case 'tsunami': p.ultT = 0.85; p.ultKind = 'tsunami'; p.ultAng = aimDir(p, 520, 0.7); if (Math.abs(Math.cos(p.ultAng)) > 0.2) p.face = Math.cos(p.ultAng) > 0 ? 1 : -1; G.slowmo = 0.5; break;
    case 'cyclone': p.cycloneT = 3.6 + 0.3 * p.stage; p.cyTick = 0; p.shieldT = 0; break;
    case 'erupt': p.eruptT = 3.0; p.eruptTick = 0; flash('#ffb46a', 0.4); break;
    default: p.ultT = 2.2; p.ultKind = 'quake'; p.quakeN = 0;
  }
  shake(8);
}
function nuclearPulse(p) {
  const R = (300 + 40 * p.stage), col = KAIJU[p.kind].glow[p.stage], pw = ultPower(p);
  for (const e of G.enemies) { if (e.dead) continue; const d = dist(p.x, p.y, e.x, e.y); if (d < R + 30) hurtEnemy(e, p.atk * (e.boss ? 7 : 9) * pw, (e.x - p.x) / (d || 1) * 380, (e.y - p.y) / (d || 1) * 380); }
  smashCircle(p.x, p.y, 190 + 20 * p.stage, 99);
  hitCreatures(p.x, p.y, R, 99); hitProps(p.x, p.y, R, 999); G.shots.length = 0;
  G.domes.push({ x: p.x, y: p.y - 10, r: 20, maxR: R, life: 0.7, max: 0.7, col });
  ring(p.x, p.y, R, '#ffffff', 0.7, 12); ring(p.x, p.y, R * 0.75, col, 0.9, 8); ring(p.x, p.y, R * 0.45, col, 1.1, 6);
  for (let k = 0; k < 26; k++) { const a = Math.random() * TAU, d = Math.random() * R * 0.7; explosion(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, rand(18, 40), col); }
  decal(p.x, p.y, 'scorch', 130); tempLight(p.x, p.y, 900, 0.8);
  flash('#ffffff', 0.95); shake(26); hitStop(0.12); sfx('bigboom'); G.slowmo = 0.5;
}
function quakeWave(p, n) {
  const R = 300 + n * 40 + 30 * p.stage, pw = ultPower(p);
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d > R) continue;
    G.spikes.push({ x: e.x + rand(-6, 6), y: e.y + 4, life: 1.1, max: 1.1, h: e.boss ? 80 : 46, draw: drawSpike });
    hurtEnemy(e, p.atk * 3.3 * pw, 0, 0); e.stun = Math.max(e.stun || 0, e.boss ? 0.5 : 2.2);
  }
  for (let k = 0; k < 9; k++) { const a = Math.random() * TAU, d = rand(50, R * 0.8); G.spikes.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.8, life: 1.0, max: 1.0, h: rand(26, 50), draw: drawSpike }); }
  smashCircle(p.x, p.y, 130 + n * 30, 5 + p.smash);
  hitCreatures(p.x, p.y, R, 99); hitProps(p.x, p.y, R, 999); clearShots(p.x, p.y, R, true);
  ring(p.x, p.y, R, '#ffffff', 0.6, 10); ring(p.x, p.y, R * 0.6, '#ffb43c', 0.7, 7);
  decal(p.x + rand(-40, 40), p.y + rand(-30, 30), 'crack', 90 + n * 20);
  for (let k = 0; k < 14; k++) { const a = Math.random() * TAU, d = Math.random() * R * 0.6; burst(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 'rock', 2, 1.5); }
  sfx('bigboom', { gap: 0.2 }); sfx('heavy', { gap: 0.1 }); shake(20); hitStop(0.06); flash('#ffe6b0', 0.3);
  p.atkAnim = 0.01;
}
function stormStrike(p) {
  const pw = ultPower(p), col = KAIJU[p.kind].glow[p.stage];
  let tgt = null, bd = 430;
  for (const e of G.enemies) { if (e.dead || e.struck > G.time) continue; const d = dist(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; tgt = e; } }
  let x, y;
  if (tgt) { x = tgt.x; y = eY(tgt); tgt.struck = G.time + (tgt.boss ? 0.35 : 0.7); }
  else { const a = Math.random() * TAU, d = rand(60, 300); x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d * 0.8; }
  bolt(x + rand(-60, 60), y - 420, x, y, '#dff3ff', 4); bolt(x + rand(-30, 30), y - 200, x, y, col, 2);
  hitEnemies(x, y, 58, p.atk * 3.4 * pw, 120, { stun: 0.5 });
  smashCircle(x, y + 6, 34, 4 + p.smash); hitCreatures(x, y, 50, 99); hitProps(x, y, 50, p.atk * 3);
  explosion(x, y, 24, '#bfe9ff'); ring(x, y, 60, '#ffffff', 0.25, 4); tempLight(x, y, 300, 0.25);
  flash('#dff3ff', 0.22); shake(7); sfx('thunder', { gap: 0.3 }); sfx('zap', { gap: 0.05 });
}

// ---------- every frame ----------
function updateAbilities(p, dt) {
  const k = KAIJU[p.kind], s = p.scale;
  if (G.denyT > 0) G.denyT -= dt;
  if (pressed('attack')) playerAttack(p);
  if (pressed('dash')) playerDash(p);
  if (pressed('s1')) trySpecial(p, 0);
  if (pressed('s2')) trySpecial(p, 1);
  if (pressed('ult')) tryUlt(p);
  if (pressed('berry')) useItem(p, 'berry');
  if (pressed('snack')) useItem(p, 'snack');
  if (pressed('bubble')) useItem(p, 'bubble');
  // dash and boulder roll run things over
  if (p.dashT > 0) for (const e of G.enemies) {
    if (e.dead || p.dashE.has(e)) continue;
    if (dist(p.x, p.y - 12, e.x, eY(e)) < 30 * s + eR(e)) { p.dashE.add(e); hurtEnemy(e, p.atk * (p.up.spikes ? 3.5 : 1.4), Math.cos(p.dashDir) * 280, Math.sin(p.dashDir) * 280); sfx('hit', { gap: 0.04 }); shake(4); hitStop(0.03); }
  }
  if (p.rollT > 0) {
    for (const e of G.enemies) {
      if (e.dead || (p.rollE.get(e) || 0) > G.time) continue;
      if (dist(p.x, p.y - 12, e.x, eY(e)) < 28 * s + eR(e)) { p.rollE.set(e, G.time + 0.4); const a = Math.atan2(e.y - p.y, e.x - p.x); hurtEnemy(e, p.atk * 2.6 * specialPower(p), Math.cos(a) * 320, Math.sin(a) * 320); sfx('hit', { gap: 0.04 }); sfx('rock', { gap: 0.08 }); shake(5); }
    }
    hitCreatures(p.x, p.y, 26, 99); hitProps(p.x + Math.cos(p.dir) * 20, p.y, 26, p.atk * dt * 8);
  }
  // Gojirex: Atomic Breath (hold the button)
  if (k.abil[0].hold) {
    const want = held('s1') && p.ultT <= 0 && p.dashT <= 0 && (p.beam ? p.en > 0 : p.en > 10);
    if (want && !p.beam) { p.beam = true; p.beamAng = aimDir(p, 340, 0.8); p.beamTick = 0; beamSound(true, 1 + p.stage * 0.12); sfx('roar', { kind: p.kind, vol: 0.5, gap: 2.5 }); }
    else if (!want && p.beam) { if (p.en <= 0) noEnergy(p); stopBeam(p); }
    if (p.beam) {
      p.en = Math.max(0, p.en - 21 * dt);
      p.beamAng += clamp(angDiff(p.beamAng, aimDir(p, 340, 0.7)), -3.2 * dt, 3.2 * dt);
      if (Math.abs(Math.cos(p.beamAng)) > 0.15) p.face = Math.cos(p.beamAng) > 0 ? 1 : -1;
      const m = mouthPos(p), L = 300 * (1 + 0.16 * p.stage), w = 17 * (1 + 0.32 * p.stage), col = k.glow[p.stage];
      const ex = m.x + Math.cos(p.beamAng) * L, ey = m.y + Math.sin(p.beamAng) * L + 30 * s;      // the beam slants down to the ground
      beamFx(m.x, m.y, ex, ey, w, col, 0.05);
      const dps = p.atk * 2.5 * specialPower(p);
      for (const e of G.enemies) {
        if (e.dead) continue;
        const vx = ex - m.x, vy = ey - m.y, t = clamp(((e.x - m.x) * vx + (eY(e) - m.y) * vy) / (vx * vx + vy * vy), 0, 1);
        if (Math.hypot(e.x - (m.x + vx * t), eY(e) - (m.y + vy * t)) < w * 0.6 + (e.boss ? e.w * 0.6 : eR(e))) { hurtEnemy(e, dps * dt, Math.cos(p.beamAng) * 14, Math.sin(p.beamAng) * 14, { quiet: true }); if (Math.random() < 0.4) sparks(e.x, eY(e), 2, col, 160); }
      }
      p.beamTick -= dt;
      if (p.beamTick <= 0) {
        p.beamTick = 0.11;
        const fx0 = p.x + p.face * 20 * s, fy0 = p.y - 6, gx = fx0 + Math.cos(p.beamAng) * L, gy = fy0 + Math.sin(p.beamAng) * L;
        for (let q = 0.12; q <= 1.001; q += 0.08) { const bx = lerp(fx0, gx, q), by = lerp(fy0, gy, q); smashCircle(bx, by, w * 0.55, 1 + p.stage); hitCreatures(bx, by, w, 99); hitProps(bx, by, w, dps * 0.11); }
        clearShots((m.x + ex) / 2, (m.y + ey) / 2, 1, false);
        const q = Math.random(); if (Math.random() < 0.5) decal(lerp(fx0, gx, q), lerp(fy0, gy, q), 'scorch', w * 0.9);
        sparks(ex, ey, 4, col, 200); part(ex, ey, rand(-30, 30), -rand(20, 60), 0.4, rand(8, 14), col, 3, { add: true, grow: -10 });
      }
      for (let q = 0; q < 2; q++) { const t = Math.random(); part(lerp(m.x, ex, t) + rand(-w, w) * 0.5, lerp(m.y, ey, t) + rand(-w, w) * 0.5, rand(-30, 30), rand(-30, 30), 0.3, rand(1.5, 3), '#ffffff', 0, { add: true }); }
      shake(2.2 + p.stage);
    }
  }
  // ultimate timers
  if (p.ultT > 0) {
    const before = p.ultT; p.ultT -= dt;
    if (p.ultKind === 'pulse') {
      for (let q = 0; q < 4; q++) { const a = Math.random() * TAU, d = rand(80, 200); part(p.x + Math.cos(a) * d, p.y - 30 + Math.sin(a) * d, -Math.cos(a) * d * 2.4, -Math.sin(a) * d * 2.4, 0.4, rand(2, 4), k.glow[p.stage], 2, { add: true }); }
      shake(3 + (1 - p.ultT) * 6);
      if (p.ultT <= 0) nuclearPulse(p);
    } else if (p.ultKind === 'tsunami') {
      for (let q = 0; q < 5; q++) { const a = Math.random() * TAU, d = rand(60, 160); part(p.x + Math.cos(a) * d, p.y - 20 + Math.sin(a) * d * 0.7, -Math.cos(a) * d * 2.6, -Math.sin(a) * d * 1.8, 0.35, rand(2, 4), pick(['#ffffff', '#9fd8ff']), 0, { add: true }); }
      shake(4);
      if (before > 0.3 && p.ultT <= 0.3) launchTsunami(p);
    } else {
      for (const [n, at] of [[0, 1.7], [1, 1.05], [2, 0.4]]) if (before > at && p.ultT <= at) quakeWave(p, n);
      shake(3);
    }
    if (p.ultT <= 0) { p.ultT = 0; p.iframes = 0.8; }
  }
  if (p.stormT > 0) {
    p.stormT -= dt; p.strikeT -= dt;
    if (p.strikeT <= 0) { p.strikeT = 0.2; stormStrike(p); }
    if (p.stormT <= 0) p.iframes = 0.8;
  }
  if (p.dustT > 0) {
    p.dustT -= dt;
    for (const e of G.enemies) if (!e.dead && dist(e.x, e.y, p.x, p.y) < 120) e.slow = 0.5;
    if (Math.random() < dt * 30) part(p.x + rand(-100, 100), p.y - 20 + rand(-80, 80), rand(-14, 14), rand(-24, 4), rand(0.5, 1.1), rand(1.5, 3), pick(['#ffe680', '#ffb0f0', '#ffffff']), 0, { add: true });
  }
  // tornadoes
  for (let q = G.tornados.length - 1; q >= 0; q--) {
    const t = G.tornados[q];
    t.life -= dt; t.t += dt; t.x += t.vx * dt; t.y += t.vy * dt; t.tick -= dt;
    if (t.tick <= 0) {
      t.tick = 0.14;
      hitEnemies(t.x, t.y - 10, 30 * t.s, p.atk * 0.75 * specialPower(p), 0, { quiet: true, slow: 0.4 });
      smashCircle(t.x, t.y, 24 * t.s, 1 + p.smash); hitCreatures(t.x, t.y, 26, 99); hitProps(t.x, t.y, 26, p.atk * 0.5); clearShots(t.x, t.y - 10, 34, true);
      part(t.x + rand(-14, 14), t.y, rand(-60, 60), -rand(40, 120), 0.5, rand(2, 3.5), pick(['#ffffff', '#cfe9d8', '#9ad07a']), 4, {});
    }
    if (t.life <= 0) { puff(t.x, t.y - 10, 4, '#ffffff', 8, 20); G.tornados.splice(q, 1); }
  }
  for (const list of [G.slashes, G.spikes, G.domes]) for (let q = list.length - 1; q >= 0; q--) { list[q].life -= dt; if (list[q].life <= 0) list.splice(q, 1); }
  for (const d of G.domes) d.r = lerp(20, d.maxR, easeOut(1 - d.life / d.max));
  updateNewAbilities(p, dt);
}
function useItem(p, kind) {
  if (!(p.inv[kind] > 0)) { if (!(G.denyT > 0)) { G.denyT = 0.6; sfx('deny'); floatText(p.x, p.y - 70, 'No ' + ITEMS[kind].name + '!', '#ffffff', 9); } return; }
  if (kind === 'berry') {
    if (p.hp >= p.maxHp) { floatText(p.x, p.y - 70, 'Already healthy!', '#9affc8', 9); return; }
    p.inv.berry--; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.45); sfx('heal');
    floatText(p.x, p.y - 70, 'Yum! +' + Math.round(p.maxHp * 0.45), '#9affc8', 11);
    for (let q = 0; q < 14; q++) part(p.x + rand(-16, 16), p.y - rand(0, 50), 0, -rand(30, 70), 0.8, 2.5, '#9affc8', 0, { add: true });
  } else if (kind === 'bubble') {
    if (p.shieldT > 0) { floatText(p.x, p.y - 70, 'Already in a bubble!', '#9fe8ff', 9); return; }
    p.inv.bubble--; p.shieldT = 5; p.shieldPop = false; sfx('bubble'); sfx('heal');
    floatText(p.x, p.y - 70, 'BUBBLE!', '#9fe8ff', 12); ring(p.x, p.y - 20, 80, '#9fe8ff', 0.5, 5);
  } else {
    p.inv.snack--; p.powerT = 20; sfx('levelup'); floatText(p.x, p.y - 70, 'POWER UP!', '#ffd54a', 12); ring(p.x, p.y, 90, '#ffd54a', 0.5, 6);
  }
}

// ---------- drawing ----------
function drawTornado(ctx, t) {
  const a = clamp(t.life * 3, 0, 1), s = t.s;
  shadow(ctx, t.x, t.y, 16 * s, 5 * s, 0.2 * a);
  ctx.lineCap = 'round';
  for (let k = 0; k < 8; k++) {
    const y = t.y - k * 8.5 * s, rx = (5 + k * 3.6) * s, ox = Math.sin(t.t * 9 + k * 0.8) * (2 + k * 0.7);
    ctx.fillStyle = 'rgba(235,245,250,' + (0.22 * a).toFixed(2) + ')'; ell(ctx, t.x + ox, y, rx, rx * 0.36); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * a).toFixed(2) + ')'; ctx.lineWidth = 1.6;
    const st = (t.t * 14 + k * 1.3) % TAU;
    ctx.beginPath(); ctx.ellipse(t.x + ox, y, rx, rx * 0.36, 0, st, st + 2.4); ctx.stroke();
  }
}
function drawSpike(ctx, sp) {
  const t = 1 - sp.life / sp.max, up = t < 0.15 ? t / 0.15 : (t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1), h = sp.h * easeOut(clamp(up, 0, 1));
  if (h < 1) return;
  poly(ctx, [[sp.x - sp.h * 0.26, sp.y], [sp.x - sp.h * 0.08, sp.y - h * 0.6], [sp.x + 2, sp.y - h], [sp.x + sp.h * 0.12, sp.y - h * 0.5], [sp.x + sp.h * 0.26, sp.y]]);
  fs(ctx, '#8f8a84', 1.6);
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; poly(ctx, [[sp.x - sp.h * 0.26, sp.y], [sp.x - sp.h * 0.08, sp.y - h * 0.6], [sp.x + 2, sp.y - h], [sp.x, sp.y]]); ctx.fill();
}
function collectAbilityDrawables(list) {
  for (const t of G.tornados) list.push(t);
  for (const s of G.spikes) list.push(s);
}
function drawAbilityGlows(ctx) {
  const p = G.player, col = KAIJU[p.kind].glow[p.stage];
  if (p.stormT > 0) { const v = G.view; ctx.fillStyle = 'rgba(14,16,48,' + (0.3 * clamp(p.stormT, 0, 1)).toFixed(2) + ')'; ctx.fillRect(v.x0 - 20, v.y0 - 20, v.x1 - v.x0 + 40, v.y1 - v.y0 + 40); }
  ctx.globalCompositeOperation = 'lighter';
  for (const s of G.slashes) {
    const t = s.life / s.max;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.ang); if (s.flip) ctx.scale(1, -1);
    ctx.fillStyle = alpha(s.heavy ? col : '#ffffff', t * 0.85);
    ctx.beginPath(); ctx.arc(0, 0, s.r, -1.15, 1.15); ctx.arc(-s.r * 0.42, 0, s.r * 1.05, 0.85, -0.85, true); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (p.dustT > 0) glowDot(ctx, p.x, p.y - 20, 120, col, 0.22 * clamp(p.dustT, 0, 1));
  if (p.ultT > 0 && p.ultKind === 'pulse') { const t = 1 - p.ultT; glowDot(ctx, p.x, p.y - 30 * p.scale, 40 + t * 70, col, 0.5 + t * 0.4); glowDot(ctx, p.x, p.y - 30 * p.scale, 20 + t * 30, '#ffffff', 0.7); }
  if (p.beam) { const m = mouthPos(p); glowDot(ctx, m.x, m.y, 26 + p.stage * 8, col, 0.9); glowDot(ctx, m.x, m.y, 12, '#ffffff', 0.9); }
  for (const d of G.domes) {
    const t = d.life / d.max, g = ctx.createRadialGradient(d.x, d.y, d.r * 0.55, d.x, d.y, d.r);
    g.addColorStop(0, alpha(d.col, 0)); g.addColorStop(0.8, alpha(d.col, 0.5 * t)); g.addColorStop(1, alpha('#ffffff', 0.9 * t));
    ctx.fillStyle = g; circ(ctx, d.x, d.y, d.r); ctx.fill();
  }
  drawNewGlows(ctx);
  ctx.globalCompositeOperation = 'source-over';
}

// ============================================================
//  Moves for Raijura, Krabnok and Cindertusk
// ============================================================
Object.assign(SPECIALS, {
  // Raijura: lightning that jumps from enemy to enemy
  chain(p) {
    const pw = specialPower(p), col = KAIJU[p.kind].glow[p.stage], m = mouthPos(p), jumps = 4 + p.stage;
    const a0 = aimDir(p, 340, 1.0);
    if (Math.abs(Math.cos(a0)) > 0.25) p.face = Math.cos(a0) > 0 ? 1 : -1;
    let tgt = null, bd = 340;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = dist(p.x, p.y - 14, e.x, eY(e));
      if (d < bd && Math.abs(angDiff(a0, Math.atan2(eY(e) - (p.y - 14), e.x - p.x))) < 1.2) { bd = d; tgt = e; }
    }
    let from = { x: m.x, y: m.y }, dmg = p.atk * 2.6 * pw, n = 0;
    const hit = new Set();
    const zap = (x, y) => { bolt(from.x, from.y, x, y, '#ffffff', 4); bolt(from.x, from.y, x, y, col, 2); sparks(x, y, 6, col, 180); smashCircle(x, y + 6, 26, 1 + p.smash); hitCreatures(x, y, 30, 99); hitProps(x, y, 30, dmg); from = { x, y }; };
    if (!tgt) {        // nothing to zap: the bolt shoots straight ahead and breaks whatever is there
      for (const q of [90, 160, 230]) zap(p.x + Math.cos(a0) * q, p.y - 8 + Math.sin(a0) * q);
    }
    while (tgt && n <= jumps) {
      const x = tgt.x, y = eY(tgt);
      hit.add(tgt); zap(x, y);
      hurtEnemy(tgt, dmg, 0, 0); tgt.stun = Math.max(tgt.stun || 0, tgt.boss ? 0.12 : 0.45);
      dmg *= 0.86; n++;
      let nx = null, nd = 200;
      for (const e of G.enemies) { if (e.dead || hit.has(e)) continue; const d = dist(x, y, e.x, eY(e)); if (d < nd) { nd = d; nx = e; } }
      tgt = nx;
    }
    if (n >= 3) floatText(p.x, p.y - 84, 'CHAIN x' + n + '!', col, 11);
    p.atkAnim = 0.01; sfx('zap'); sfx('thunder', { gap: 0.6 }); shake(3 + n); tempLight(from.x, from.y, 260, 0.25);
  },
  // Raijura: a pool that drags enemies in
  whirl(p) {
    const col = KAIJU[p.kind].glow[p.stage], a = aimDir(p, 300, 1.0);
    let x = p.x + Math.cos(a) * 130, y = p.y + Math.sin(a) * 130, bd = 300;
    for (const e of G.enemies) { if (e.dead) continue; const d = dist(p.x, p.y, e.x, e.y); if (d < bd && Math.abs(angDiff(a, Math.atan2(e.y - p.y, e.x - p.x))) < 1.0) { bd = d; x = e.x; y = e.y; } }
    addField('whirl', x, y, 100 * (1 + 0.1 * p.stage), 3.6, { col });
    ring(x, y, 110, '#ffffff', 0.4, 5); ring(x, y, 70, col, 0.5, 4);
    p.atkAnim = 0.01; sfx('wave'); sfx('splash'); shake(4);
  },
  // Krabnok: one enormous pinch
  pinch(p) {
    const a = aimDir(p, 150, 1.4), s = p.scale, pw = specialPower(p), col = KAIJU[p.kind].glow[p.stage];
    if (Math.abs(Math.cos(a)) > 0.25) p.face = Math.cos(a) > 0 ? 1 : -1;
    const reach = 44 * s, r = 54 * s * (1 + 0.1 * p.stage), cx = p.x + Math.cos(a) * reach, cy = p.y - 8 + Math.sin(a) * reach;
    const n = hitEnemies(cx, cy - 6, r, p.atk * 4.6 * pw, 170, { stun: 1.3 });
    const m = smashCircle(cx, cy, r * 0.8, 5 + p.smash * 2);
    hitCreatures(cx, cy, r, 99); hitProps(cx, cy, r, p.atk * 4.6); clearShots(cx, cy - 8, r, true);
    for (const flip of [false, true]) G.slashes.push({ x: p.x + Math.cos(a) * reach * 0.7, y: p.y - 18 * s + Math.sin(a) * reach * 0.7, ang: a, r: r * 0.95, life: 0.22, max: 0.22, heavy: true, flip });
    ring(cx, cy, r * 1.2, col, 0.3, 6); sparks(cx, cy - 8, 12, '#ffffff', 240);
    p.atkCd = 0.3; p.atkAnim = 0.01; p.kx += Math.cos(a) * 120; p.ky += Math.sin(a) * 120;
    sfx('heavy'); sfx('pinch'); shake(n || m ? 11 : 5);
    if (n) { hitStop(0.08); floatText(cx, cy - 50, 'CRUNCH!', '#ffffff', 13); }
  },
  // Krabnok: a bubble nothing can get through
  bubble(p) {
    p.shieldT = 4.5 + 0.5 * p.stage; p.shieldPop = true;
    sfx('bubble'); sfx('heal'); ring(p.x, p.y - 20, 80, '#9fe8ff', 0.5, 5);
    for (let k = 0; k < 14; k++) part(p.x + rand(-30, 30), p.y - rand(0, 50), rand(-20, 20), -rand(30, 80), rand(0.5, 1), rand(2, 4), '#cfeeff', 0, { add: true });
  },
  // Cindertusk: charge with a trail of fire
  lavacharge(p) {
    p.rollT = 1.5 + 0.2 * p.stage; p.rollFire = true; p.rollHitT = 0; p.rollE = new Map(); p.fireT = 0;
    sfx('dash'); sfx('fire'); sfx('roar', { kind: p.kind, vol: 0.5, gap: 2 }); shake(4);
  },
  // Cindertusk: five lava bombs
  magma(p) {
    const a = aimDir(p, 320, 1.1), s = p.scale;
    if (Math.abs(Math.cos(a)) > 0.25) p.face = Math.cos(a) > 0 ? 1 : -1;
    const near = G.enemies.filter(e => !e.dead && dist(p.x, p.y, e.x, e.y) < 330 && Math.abs(angDiff(a, Math.atan2(e.y - p.y, e.x - p.x))) < 1.3)
      .sort((u, v) => dist(p.x, p.y, u.x, u.y) - dist(p.x, p.y, v.x, v.y));
    for (let k = 0; k < 5; k++) {
      let x, y;
      if (near.length) { const e = near[k % near.length], sp = k >= near.length ? 34 : 8; x = e.x + rand(-sp, sp); y = e.y + rand(-sp, sp) * 0.7; }
      else { const d = 110 + k * 34, off = (k % 2 ? 1 : -1) * (0.08 + k * 0.05); x = p.x + Math.cos(a + off) * d; y = p.y + Math.sin(a + off) * d; }
      addLob(p.x - p.face * 6 * s, p.y - 44 * s, x, y, 0.5 + k * 0.05, 80 + k * 8, (lx, ly) => magmaLand(p, lx, ly, false), { delay: k * 0.07 });
    }
    p.atkAnim = 0.01; sfx('fire'); sfx('cannon'); shake(4); puff(p.x - p.face * 6 * s, p.y - 46 * s, 4, '#5a4a52', 8, 30);
  },
});
function ultPower(p) { return specialPower(p) * (p.up.overdrive ? 1.4 : 1); }

// ---------- pools that stay on the ground for a while: fire and whirlpools ----------
function addField(kind, x, y, r, life, o) {
  if (G.fields.length > 70) G.fields.shift();
  const f = Object.assign({ kind, x, y, r, life, max: life, tick: 0, t: Math.random() * 6 }, o || {});
  G.fields.push(f); return f;
}
function burnEnemies(x, y, r, dmg) {
  for (const e of G.enemies) {
    if (e.dead || e.alt || (e.burnAt || 0) > G.time) continue;
    const rr = r + (e.boss ? e.w * 0.5 : eR(e));
    if ((e.x - x) * (e.x - x) + (eY(e) - y) * (eY(e) - y) > rr * rr) continue;
    e.burnAt = G.time + 0.28; hurtEnemy(e, dmg, 0, 0, { quiet: true });
  }
}
function updateFields(p, dt) {
  const pw = specialPower(p);
  for (let q = G.fields.length - 1; q >= 0; q--) {
    const f = G.fields[q];
    f.life -= dt; f.t += dt; f.tick -= dt;
    if (f.life <= 0) { G.fields.splice(q, 1); continue; }
    if (f.kind === 'whirl') {
      for (const e of G.enemies) {
        if (e.dead || e.boss || !ENEMY[e.type].speed || ENEMY[e.type].ai === 'jet') continue;
        const dx = f.x - e.x, dy = f.y - e.y, d = Math.hypot(dx, dy) || 1;
        if (d < f.r * 1.5 && d > 8) { const pull = Math.min(d, 230 * dt); moveBox(e, dx / d * pull - dy / d * pull * 0.5, dy / d * pull + dx / d * pull * 0.5, e.rules); }
      }
      if (f.tick <= 0) {
        f.tick = 0.25;
        hitEnemies(f.x, f.y, f.r, p.atk * 0.6 * pw, 0, { quiet: true, slow: 0.6 });
        smashCircle(f.x, f.y, f.r * 0.45, 1 + p.smash); hitCreatures(f.x, f.y, f.r * 0.8, 99); hitProps(f.x, f.y, f.r * 0.6, p.atk * 0.5); clearShots(f.x, f.y - 10, f.r, false);
        sfx('splash', { gap: 0.2 });
      }
      if (Math.random() < dt * 34) { const a = rand(0, TAU), d = rand(0.3, 1) * f.r; part(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.7, -Math.sin(a) * 90, Math.cos(a) * 60, 0.4, rand(2, 3.5), pick(['#ffffff', '#bfe9ff', f.col || '#7fe9ff']), 0, {}); }
    } else {
      if (f.tick <= 0) { f.tick = 0.15; burnEnemies(f.x, f.y - 4, f.r, p.atk * 0.45 * pw); if (Math.random() < 0.5) { smashCircle(f.x, f.y, f.r * 0.6, 1); hitCreatures(f.x, f.y, f.r, 99); } }
      if (Math.random() < dt * 12) part(f.x + rand(-f.r, f.r) * 0.7, f.y + rand(-f.r, f.r) * 0.45, rand(-10, 10), -rand(30, 80), 0.45, rand(5, 11), pick(['#ff7a2c', '#ffd54a', '#ff4a2c']), 3, { add: true, grow: -12 });
    }
  }
}
// ---------- things lobbed through the air: magma bombs and eruption rocks ----------
function addLob(x0, y0, x1, y1, dur, h, onLand, o) { G.lobs.push(Object.assign({ x0, y0, x1, y1, t: 0, dur, h, onLand, r: 7, delay: 0 }, o || {})); }
function lobPos(l) { const t = clamp(l.t / l.dur, 0, 1); return { x: lerp(l.x0, l.x1, t), y: lerp(l.y0, l.y1, t) - Math.sin(t * Math.PI) * l.h, gx: lerp(l.x0, l.x1, t), gy: lerp(l.y0 + 40, l.y1, t), t }; }
function updateLobs(dt) {
  for (let q = G.lobs.length - 1; q >= 0; q--) {
    const l = G.lobs[q];
    if (l.delay > 0) { l.delay -= dt; continue; }
    l.t += dt;
    const c = lobPos(l);
    if (Math.random() < 0.7) part(c.x, c.y, rand(-10, 10), rand(-10, 10), 0.3, rand(4, 8), pick(['#ff7a2c', '#ffd54a']), 3, { add: true, grow: -14 });
    if (l.t >= l.dur) { G.lobs.splice(q, 1); l.onLand(l.x1, l.y1); }
  }
}
function drawLobs(ctx) {
  for (const l of G.lobs) {
    if (l.delay > 0) continue;
    const c = lobPos(l);
    shadow(ctx, c.gx, c.gy, 7, 3, 0.22);
    glowDot(ctx, c.x, c.y, l.r * 2.6, '#ff7a2c', 0.8);
    circ(ctx, c.x, c.y, l.r); fs(ctx, '#5a2c20', 1.4);
    ctx.fillStyle = '#ffd54a'; circ(ctx, c.x - l.r * 0.25, c.y - l.r * 0.25, l.r * 0.45); ctx.fill();
  }
}
function magmaLand(p, x, y, big) {
  const pw = big ? ultPower(p) : specialPower(p), r = big ? 62 : 52;
  explosion(x, y, big ? 34 : 28, '#ff9a3c');
  hitEnemies(x, y - 6, r, p.atk * (big ? 3.4 : 2.3) * pw, 150, big ? { stun: 0.3 } : undefined);
  smashCircle(x, y, r * 0.75, (big ? 7 : 4) + p.smash); hitCreatures(x, y, r, 99); hitProps(x, y, r, p.atk * 2.5);
  if (!isWaterG(groundAtPx(x, y))) { addField('fire', x, y, big ? 34 : 40, big ? 2.4 : 3.2); decal(x, y, 'scorch', r * 0.8); }
  else puff(x, y, 5, '#ffffff', 8, 30);
  sfx('boom', { gap: 0.06 }); shake(big ? 5 : 6); tempLight(x, y, 240, 0.25);
}
function eruptRock(p) {
  let tgt = null, bd = 470;
  for (const e of G.enemies) { if (e.dead || (e.struck || 0) > G.time) continue; const d = dist(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; tgt = e; } }
  let x, y;
  if (tgt) { x = tgt.x + rand(-10, 10); y = tgt.y + rand(-8, 8); tgt.struck = G.time + (tgt.boss ? 0.3 : 0.6); }
  else { const a = rand(0, TAU), d = rand(70, 330); x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d * 0.8; }
  const bx = p.x - p.face * 8 * p.scale, by = p.y - 46 * p.scale;
  addLob(bx, by, x, y, rand(0.55, 0.75), rand(150, 210), (lx, ly) => magmaLand(p, lx, ly, true), { r: 9 });
  part(bx, by, rand(-40, 40), -rand(120, 220), 0.5, rand(9, 15), pick(['#ff7a2c', '#ffd54a', '#ff4a2c']), 3, { add: true, grow: -16 });
  sfx('cannon', { gap: 0.12 });
}
// ---------- Raijura's tsunami ----------
function launchTsunami(p) {
  const a = p.ultAng;
  G.waves.push({ x: p.x, y: p.y, ang: a, d: 20, max: 700 + 60 * p.stage, speed: 520, w: 280 + 40 * p.stage, hit: new Set(), t: 0, tick: 0 });
  p.kx -= Math.cos(a) * 140; p.ky -= Math.sin(a) * 140; p.atkAnim = 0.01;
  sfx('wave'); sfx('bigboom'); shake(18); flash('#bfe9ff', 0.5); hitStop(0.08);
}
function waveHalf(w) { return w.w / 2 * (0.55 + 0.45 * Math.min(1, w.d / 180)); }
function updateWaves(p, dt) {
  const pw = ultPower(p);
  for (let q = G.waves.length - 1; q >= 0; q--) {
    const w = G.waves[q];
    w.t += dt; w.d += w.speed * dt;
    if (w.d >= w.max) { G.waves.splice(q, 1); continue; }
    const c = Math.cos(w.ang), s = Math.sin(w.ang), cx = w.x + c * w.d, cy = w.y + s * w.d, half = waveHalf(w);
    for (const e of G.enemies) {
      if (e.dead) continue;
      const rx = e.x - cx, ry = eY(e) - cy, along = rx * c + ry * s, side = -rx * s + ry * c, rr = e.boss ? e.w * 0.5 : eR(e);
      if (Math.abs(along) > 36 + rr || Math.abs(side) > half + rr) continue;
      if (!w.hit.has(e)) { w.hit.add(e); hurtEnemy(e, p.atk * (e.boss ? 15 : 9) * pw, c * 420, s * 420); e.stun = Math.max(e.stun || 0, e.boss ? 0.6 : 1.5); sparks(e.x, eY(e), 6, '#bfe9ff', 200); }
      else if (!e.boss && !!ENEMY[e.type].speed) moveBox(e, c * w.speed * 0.8 * dt, s * w.speed * 0.8 * dt, e.rules);     // carried along by the water
    }
    w.tick -= dt;
    if (w.tick <= 0) {
      w.tick = 0.05;
      for (let o = -half; o <= half; o += 26) { const bx = cx - s * o, by = cy + c * o; smashCircle(bx, by, 22, 99); hitCreatures(bx, by, 24, 99); hitProps(bx, by, 24, p.atk * 3); }
      clearShots(cx, cy, half + 30, true);
    }
    for (let k = 0; k < 3; k++) { const o = rand(-half, half); part(cx - s * o + c * 10, cy + c * o + s * 10, c * rand(40, 160) + rand(-30, 30), s * rand(40, 160) - rand(20, 90), rand(0.3, 0.6), rand(2.5, 5), pick(['#ffffff', '#dff3ff', '#9fd8ff']), 0, { g: 300 }); }
    shake(3);
  }
}
// ---------- drawn on the ground, under everything that stands up ----------
function drawFields(ctx) {
  for (const f of G.fields) {
    if (!onScreen(f.x, f.y, f.r + 30)) continue;
    const a = clamp(f.life * 2, 0, 1) * clamp((f.max - f.life) * 5, 0, 1);
    if (f.kind === 'whirl') {
      ctx.fillStyle = alpha('#2a6fd0', 0.38 * a); ell(ctx, f.x, f.y, f.r, f.r * 0.7); ctx.fill();
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const rr = f.r * (1 - k * 0.18), st = f.t * (3 + k) + k * 1.3;
        ctx.strokeStyle = alpha(k % 2 ? '#ffffff' : (f.col || '#7fe9ff'), (0.8 - k * 0.08) * a); ctx.lineWidth = 3 - k * 0.3;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * 0.7, 0, st, st + 2.2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * 0.7, 0, st + Math.PI, st + Math.PI + 1.6); ctx.stroke();
      }
    } else {
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, alpha('#ffd54a', 0.75 * a)); g.addColorStop(0.55, alpha('#ff7a2c', 0.6 * a)); g.addColorStop(1, alpha('#c9301c', 0));
      ctx.fillStyle = g; ell(ctx, f.x, f.y, f.r, f.r * 0.68); ctx.fill();
    }
  }
  // where magma bombs are about to land
  for (const l of G.lobs) { ctx.strokeStyle = alpha('#ffb43c', 0.55); ctx.lineWidth = 2; ell(ctx, l.x1, l.y1, 20, 13); ctx.stroke(); }
  for (const w of G.waves) {
    const a = clamp((1 - w.d / w.max) * 3, 0, 1), half = waveHalf(w);
    ctx.save(); ctx.translate(w.x + Math.cos(w.ang) * w.d, w.y + Math.sin(w.ang) * w.d); ctx.rotate(w.ang);
    const front = [], back = [];
    for (let k = 0; k <= 16; k++) { const o = (k / 8 - 1) * half, bow = 22 - Math.pow(o / half, 2) * 60 + Math.sin(w.t * 14 + k * 1.1) * 5; front.push([bow, o]); back.push([bow - 110, o * 0.92]); }
    const g = ctx.createLinearGradient(-110, 0, 24, 0);
    g.addColorStop(0, alpha('#2a6fd0', 0)); g.addColorStop(0.55, alpha('#3f8fe0', 0.5 * a)); g.addColorStop(1, alpha('#9fd8ff', 0.85 * a));
    ctx.fillStyle = g; poly(ctx, front.concat(back.reverse())); ctx.fill();
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = alpha('#ffffff', 0.95 * a); ctx.lineWidth = 7; ctx.beginPath(); front.forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
    ctx.strokeStyle = alpha('#dff3ff', 0.6 * a); ctx.lineWidth = 3; ctx.beginPath(); front.forEach((q, k) => k ? ctx.lineTo(q[0] - 16, q[1] * 0.97) : ctx.moveTo(q[0] - 16, q[1] * 0.97)); ctx.stroke();
    ctx.restore();
  }
}
// ---------- timers for the new moves, every frame ----------
function updateNewAbilities(p, dt) {
  const s = p.scale, col = KAIJU[p.kind].glow[p.stage];
  if (p.shieldT > 0) {
    p.shieldT -= dt;
    if (p.shieldT <= 0) {
      p.shieldT = 0; p.iframes = Math.max(p.iframes, 0.4);
      sfx('pop'); ring(p.x, p.y - 20, 130, '#cfeeff', 0.4, 6);
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; part(p.x + Math.cos(a) * 40, p.y - 24 + Math.sin(a) * 40, Math.cos(a) * 200, Math.sin(a) * 200, 0.4, 3, '#cfeeff', 0, { add: true }); }
      if (p.shieldPop) { hitEnemies(p.x, p.y - 10, 125, p.atk * 2.2 * specialPower(p), 340, { stun: 0.6 }); smashCircle(p.x, p.y, 70, 2 + p.smash); clearShots(p.x, p.y - 14, 150, true); shake(8); sfx('heavy'); }
    }
  }
  if (p.cycloneT > 0) {
    p.cycloneT -= dt; p.cyTick -= dt;
    const r = 78 * s * (1 + 0.08 * p.stage), pw = ultPower(p);
    if (p.cyTick <= 0) {
      p.cyTick = 0.12;
      const n = hitEnemies(p.x, p.y - 12, r, p.atk * 1.2 * pw, 260, { quiet: true });
      const m = smashCircle(p.x, p.y - 6, r * 0.85, 4 + p.smash);
      hitCreatures(p.x, p.y, r, 99); hitProps(p.x, p.y, r, p.atk * 1.5); clearShots(p.x, p.y - 14, r + 16, true);
      G.slashes.push({ x: p.x, y: p.y - 16 * s, ang: p.t * 20, r, life: 0.16, max: 0.16, heavy: true, flip: false });
      sfx('swing', { gap: 0.08 }); if (n || m) { sfx('hit', { gap: 0.06 }); shake(4); }
    }
    if (Math.random() < dt * 40) { const a = rand(0, TAU); part(p.x + Math.cos(a) * r * 0.8, p.y - 14 + Math.sin(a) * r * 0.6, -Math.sin(a) * 240, Math.cos(a) * 170, 0.3, rand(2, 4), pick(['#ffffff', col]), 0, { add: true }); }
    shake(1.5);
    if (p.cycloneT <= 0) {
      p.cycloneT = 0; p.iframes = 0.8;
      hitEnemies(p.x, p.y - 12, 120 * s, p.atk * 4 * pw, 420, { stun: 1 }); smashCircle(p.x, p.y, 90 * s, 6 + p.smash);
      ring(p.x, p.y, 150 * s, '#ffffff', 0.4, 8); ring(p.x, p.y, 100 * s, col, 0.5, 6); sfx('heavy'); sfx('boom'); shake(12);
    }
  }
  if (p.eruptT > 0) {
    p.eruptT -= dt; p.eruptTick -= dt;
    if (p.eruptTick <= 0) { p.eruptTick = 0.11; eruptRock(p); }
    shake(3);
    if (p.eruptT <= 0) { p.eruptT = 0; p.iframes = 0.8; }
  }
  updateFields(p, dt); updateLobs(dt); updateWaves(p, dt);
}
function drawNewGlows(ctx) {
  const p = G.player, col = KAIJU[p.kind].glow[p.stage];
  for (const f of G.fields) if (onScreen(f.x, f.y, f.r + 30)) glowDot(ctx, f.x, f.y, f.r * 1.2, f.kind === 'whirl' ? (f.col || '#7fe9ff') : '#ff7a2c', (f.kind === 'whirl' ? 0.16 : 0.22) * clamp(f.life * 2, 0, 1));
  for (const w of G.waves) glowDot(ctx, w.x + Math.cos(w.ang) * w.d, w.y + Math.sin(w.ang) * w.d, waveHalf(w) * 0.9, '#9fd8ff', 0.3 * clamp((1 - w.d / w.max) * 3, 0, 1));
  if (p.ultT > 0 && p.ultKind === 'tsunami') glowDot(ctx, p.x, p.y - 26 * p.scale, 60 + (0.85 - p.ultT) * 90, '#9fd8ff', 0.6);
  if (p.eruptT > 0) glowDot(ctx, p.x - p.face * 8 * p.scale, p.y - 46 * p.scale, 46 + Math.sin(G.time * 30) * 8, '#ff7a2c', 0.8);
  if (p.cycloneT > 0) glowDot(ctx, p.x, p.y - 16 * p.scale, 90 * p.scale, col, 0.25);
  if (p.rollT > 0 && p.rollFire) glowDot(ctx, p.x, p.y - 20 * p.scale, 60 * p.scale, '#ff7a2c', 0.45);
}
