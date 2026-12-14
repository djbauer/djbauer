'use strict';
// ============================================================
//  fx.js - the juice: particles, explosions, shockwaves,
//  lightning, floating numbers, screen shake and weather.
// ============================================================

function fxReset() {
  G.particles = []; G.decals = []; G.texts = []; G.rings = []; G.bolts = []; G.beams = []; G.tlights = []; G.weather = [];
  G.shakeMag = 0; G.shakeX = 0; G.shakeY = 0; G.hitstop = 0; G.slowmo = 0; G.flash = { col: '#ffffff', a: 0 };
}

function shake(m) { if (G.settings && G.settings.shake === false) m *= 0.25; G.shakeMag = Math.min(26, Math.max(G.shakeMag, m)); }
function hitStop(t) { G.hitstop = Math.max(G.hitstop, t); }
function flash(col, a) { G.flash.col = col; G.flash.a = Math.max(G.flash.a, a); }
function tempLight(x, y, r, life) { G.tlights.push({ x, y, r, life, max: life }); }

// shape: 0 dot, 1 chunk (spinning square), 2 streak, 3 puff (grows and fades), 4 leaf
function part(x, y, vx, vy, life, size, col, shape, o) {
  if (G.particles.length > 900) return null;
  const p = { x, y, vx, vy, life, max: life, size, col, shape: shape || 0, g: 0, drag: 0, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, add: false, fy: null, grow: 0 };
  if (o) Object.assign(p, o);
  G.particles.push(p);
  return p;
}

const BURST = {
  leaf:     { cols: ['#3f9d47', '#63c067', '#2f7d3a', '#8a5a2c'], shape: 4 },
  pine:     { cols: ['#2f7d5a', '#ffffff', '#3c8a66', '#6b4a2b'], shape: 4 },
  petal:    { cols: ['#f7b4cf', '#fddbe8', '#f3a2c2', '#ffffff'], shape: 4 },
  rock:     { cols: ['#787f8c', '#b4bcc8', '#5f6570'], shape: 1 },
  crystal:  { cols: ['#5cecec', '#d8ffff', '#1fb6c9'], shape: 1, add: true },
  firecrystal: { cols: ['#ff9a3c', '#fff0b0', '#e0491e'], shape: 1, add: true },
  house:    { cols: ['#efe4cc', '#9a4b3c', '#4f6f8f', '#8a6b4a'], shape: 1 },
  concrete: { cols: ['#cfd4dd', '#9aa2ad', '#e0cfae', '#6b6f7c'], shape: 1 },
  glass:    { cols: ['#bfe9ff', '#5d86c6', '#ffffff', '#7a77c9'], shape: 1 },
  metal:    { cols: ['#6d8a52', '#3a3d46', '#b9c4d6', '#ffb43c'], shape: 1 },
  shell:    { cols: ['#f4c8e0', '#ffffff', '#c98fb5', '#9fe8ff'], shape: 1 },
  gold:     { cols: ['#ffd54a', '#fff3b0', '#c98a1c', '#8d949c'], shape: 1, add: true },
  shroom:   { cols: ['#b98cff', '#e6d4ff', '#7a4fd0', '#7fffd0'], shape: 4, add: true },
  bone:     { cols: ['#efe6d0', '#ffffff', '#c9bc9a'], shape: 1 },
  sun:      { cols: ['#ffe36a', '#ffffff', '#ffb43c'], shape: 1, add: true },
};
// chunks flying out of something that got smashed
function burst(x, y, kind, n, power) {
  const B = BURST[kind] || BURST.rock, pw = power || 1;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = (40 + Math.random() * 120) * pw;
    part(x + (Math.random() - 0.5) * 16, y - 8 - Math.random() * 24, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 90 * pw, 0.5 + Math.random() * 0.6,
      2 + Math.random() * 3.5, pick(B.cols), B.shape, { g: 420, fy: y + 2 + Math.random() * 10, add: !!B.add });
  }
}
function sparks(x, y, n, col, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = (speed || 160) * (0.4 + Math.random() * 0.8);
    part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.2 + Math.random() * 0.3, 1.6 + Math.random() * 1.6, col || '#ffe680', 2, { add: true, drag: 3 });
  }
}
function puff(x, y, n, col, size, up) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = 10 + Math.random() * 40;
    part(x + (Math.random() - 0.5) * 12, y + (Math.random() - 0.5) * 8, Math.cos(a) * sp, Math.sin(a) * sp * 0.5 - (up || 20), 0.5 + Math.random() * 0.7, (size || 7) * (0.6 + Math.random() * 0.8), col || '#cfc8be', 3, { grow: 14, drag: 1.5 });
  }
}
function ring(x, y, maxR, col, life, width) { G.rings.push({ x, y, r: 4, maxR, col: col || '#ffffff', life: life || 0.4, max: life || 0.4, w: width || 5 }); }
function floatText(x, y, txt, col, size) {
  if (G.texts.length > 40) G.texts.shift();
  G.texts.push({ x: x + (Math.random() - 0.5) * 10, y, txt, col: col || '#ffffff', size: size || 11, life: 0.9, max: 0.9 });
}
function decal(x, y, type, r) {
  if (G.decals.length > 70) G.decals.shift();
  G.decals.push({ x, y, type, r, life: 28, rot: Math.random() * TAU, seed: (Math.random() * 1000) | 0 });
}
function explosion(x, y, r, col) {
  const c0 = col || '#ff9a3c';
  for (let i = 0; i < 8 + r / 5; i++) {
    const a = Math.random() * TAU, d = Math.random() * r * 0.5;
    part(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7 - 6, Math.cos(a) * 30, Math.sin(a) * 20 - 30, 0.3 + Math.random() * 0.35, r * (0.25 + Math.random() * 0.3), pick([c0, '#ffe680', '#ff6a2c']), 3, { add: true, grow: -10 });
  }
  puff(x, y - 6, 5 + r / 10, '#5d5660', r * 0.3, 34);
  sparks(x, y - 6, 8 + r / 5, '#ffe680', 150 + r * 2);
  ring(x, y, r * 1.25, '#fff3c4', 0.3, 4);
  tempLight(x, y, r * 3.2, 0.35);
  if (r >= 30) decal(x, y, 'scorch', r * 0.7);
}
function bolt(x0, y0, x1, y1, col, w) {
  const pts = [[x0, y0]], n = Math.max(3, Math.floor(dist(x0, y0, x1, y1) / 22));
  for (let i = 1; i < n; i++) { const t = i / n; pts.push([lerp(x0, x1, t) + (Math.random() - 0.5) * 26, lerp(y0, y1, t) + (Math.random() - 0.5) * 12]); }
  pts.push([x1, y1]);
  G.bolts.push({ pts, col: col || '#bfe9ff', life: 0.22, max: 0.22, w: w || 3 });
}
function beamFx(x0, y0, x1, y1, w, col, life) { G.beams.push({ x0, y0, x1, y1, w, col, life: life || 0.06, max: life || 0.06 }); }

function updateFx(dt) {
  let k;
  for (k = G.particles.length - 1; k >= 0; k--) {
    const p = G.particles[k];
    p.life -= dt;
    if (p.life <= 0) { G.particles[k] = G.particles[G.particles.length - 1]; G.particles.pop(); continue; }
    if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    if (p.grow) p.size = Math.max(0.5, p.size + p.grow * dt);
    if (p.fy !== null && p.y > p.fy && p.vy > 0) { p.y = p.fy; p.vy *= -0.35; p.vx *= 0.5; p.vr *= 0.4; if (Math.abs(p.vy) < 20) { p.vy = 0; p.g = 0; p.vx = 0; p.vr = 0; } }
  }
  for (k = G.rings.length - 1; k >= 0; k--) { const r = G.rings[k]; r.life -= dt; if (r.life <= 0) { G.rings.splice(k, 1); continue; } r.r = lerp(4, r.maxR, easeOut(1 - r.life / r.max)); }
  for (k = G.texts.length - 1; k >= 0; k--) { const t = G.texts[k]; t.life -= dt; t.y -= 26 * dt; if (t.life <= 0) G.texts.splice(k, 1); }
  for (k = G.decals.length - 1; k >= 0; k--) { G.decals[k].life -= dt; if (G.decals[k].life <= 0) G.decals.splice(k, 1); }
  for (k = G.bolts.length - 1; k >= 0; k--) { G.bolts[k].life -= dt; if (G.bolts[k].life <= 0) G.bolts.splice(k, 1); }
  for (k = G.beams.length - 1; k >= 0; k--) { G.beams[k].life -= dt; if (G.beams[k].life <= 0) G.beams.splice(k, 1); }
  for (k = G.tlights.length - 1; k >= 0; k--) { G.tlights[k].life -= dt; if (G.tlights[k].life <= 0) G.tlights.splice(k, 1); }
  // screen shake
  if (G.shakeMag > 0.1) { G.shakeX = (Math.random() - 0.5) * G.shakeMag; G.shakeY = (Math.random() - 0.5) * G.shakeMag; G.shakeMag *= Math.pow(0.0018, dt); }
  else { G.shakeMag = 0; G.shakeX = 0; G.shakeY = 0; }
  if (G.flash.a > 0) G.flash.a = Math.max(0, G.flash.a - dt * 2.2);
}

// ---------- drawing ----------
function drawDecals(ctx) {
  for (const d of G.decals) {
    if (!onScreen(d.x, d.y, d.r + 20)) continue;
    const a = clamp(d.life / 6, 0, 1);
    if (d.type === 'scorch') {
      const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
      g.addColorStop(0, 'rgba(25,20,28,' + (0.55 * a).toFixed(2) + ')'); g.addColorStop(0.6, 'rgba(25,20,28,' + (0.32 * a).toFixed(2) + ')'); g.addColorStop(1, 'rgba(25,20,28,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.7, 0, 0, TAU); ctx.fill();
    } else if (d.type === 'crack') {
      const r = mulberry32(d.seed);
      ctx.strokeStyle = 'rgba(30,25,35,' + (0.6 * a).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < 7; k++) {
        const ang = d.rot + k * TAU / 7 + (r() - 0.5) * 0.5; let x = d.x, y = d.y; ctx.moveTo(x, y);
        for (let s = 0; s < 3; s++) { const l = d.r * (0.22 + r() * 0.2), a2 = ang + (r() - 0.5) * 0.9; x += Math.cos(a2) * l; y += Math.sin(a2) * l * 0.7; ctx.lineTo(x, y); }
      }
      ctx.stroke();
    } else if (d.type === 'foot') {
      ctx.fillStyle = 'rgba(30,40,30,' + (0.16 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.6, 0, 0, TAU); ctx.fill();
    } else if (d.type === 'poison') {
      ctx.fillStyle = 'rgba(120,200,50,' + (0.42 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(200,255,120,' + (0.4 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(d.x - d.r * 0.25, d.y - d.r * 0.15, d.r * 0.3, d.r * 0.18, 0, 0, TAU); ctx.fill();
    } else if (d.type === 'ice') {
      ctx.fillStyle = 'rgba(200,235,255,' + (0.5 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.7, 0, 0, TAU); ctx.fill();
    }
  }
}
function drawParticles(ctx, layer) {
  const addL = layer === 1;
  for (const p of G.particles) {
    if (p.add !== addL) continue;
    const t = p.life / p.max;
    ctx.globalAlpha = p.shape === 3 ? t * (addL ? 0.9 : 0.55) : Math.min(1, t * 2.2);
    ctx.fillStyle = p.col;
    if (p.shape === 0) { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); }
    else if (p.shape === 3) { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); }
    else if (p.shape === 2) { ctx.strokeStyle = p.col; ctx.lineWidth = p.size; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); }
    else {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.shape === 4) { ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.6, 0, 0, TAU); ctx.fill(); }
      else { ctx.fillRect(-p.size, -p.size * 0.8, p.size * 2, p.size * 1.6); if (!addL) { ctx.strokeStyle = 'rgba(30,27,46,0.55)'; ctx.lineWidth = 0.8; ctx.strokeRect(-p.size, -p.size * 0.8, p.size * 2, p.size * 1.6); } }
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}
function drawRings(ctx) {
  for (const r of G.rings) {
    const t = r.life / r.max;
    ctx.strokeStyle = alpha(r.col, t * 0.9); ctx.lineWidth = r.w * (0.4 + t);
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.86, 0, 0, TAU); ctx.stroke();
  }
}
function drawTexts(ctx) {
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const t of G.texts) {
    const a = clamp(t.life / t.max * 2.5, 0, 1), pop = 1 + Math.max(0, (t.life / t.max - 0.8)) * 2.5;
    ctx.globalAlpha = a; ctx.font = '700 ' + (t.size * pop).toFixed(1) + 'px ' + UI_FONT;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,18,35,0.9)'; ctx.strokeText(t.txt, t.x, t.y);
    ctx.fillStyle = t.col; ctx.fillText(t.txt, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}
// bright things that are drawn after night-time darkness, so they really glow
function drawGlows(ctx) {
  drawBoltsBeams(ctx);
  drawEntityGlows(ctx);
}
function drawBoltsBeams(ctx) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const b of G.beams) {
    const t = clamp(b.life / b.max, 0, 1), wob = 1 + Math.sin(G.time * 60) * 0.12;
    const pass = (w, a, col) => { ctx.strokeStyle = alpha(col, a * t); ctx.lineWidth = w * wob; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke(); };
    pass(b.w * 2.6, 0.22, b.col); pass(b.w * 1.5, 0.5, b.col); pass(b.w * 0.8, 0.9, b.col); pass(b.w * 0.36, 1, '#ffffff');
  }
  for (const b of G.bolts) {
    const t = b.life / b.max;
    for (const [w, a, col] of [[b.w * 4, 0.25, b.col], [b.w * 1.6, 0.8, b.col], [b.w * 0.7, 1, '#ffffff']]) {
      ctx.strokeStyle = alpha(col, a * t); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(b.pts[0][0], b.pts[0][1]);
      for (let k = 1; k < b.pts.length; k++) ctx.lineTo(b.pts[k][0], b.pts[k][1]);
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- weather (drawn straight on the screen) ----------
function updateWeather(dt) {
  const p = G.player; if (!p) return;
  const g = groundAtPx(p.x, p.y), reg = regionAt(p.x, p.y);
  let kind = LAND.weather(g, reg);
  if (inHome(p.x, p.y) || G.simple) kind = null;
  G.weatherKind = kind;
  const want = kind === 'snow' ? 70 : kind === 'ember' ? 34 : kind === 'sand' ? 46 : kind === 'spore' ? 26 : kind ? 16 : 0;
  if (G.weather.length < want && Math.random() < 0.6) {
    const w = { x: Math.random() * G.W, y: -10, s: 1 + Math.random() * 2.2, ph: Math.random() * 6, kind };
    if (kind === 'ember' || kind === 'spore') w.y = G.H + 10;
    if (kind === 'sand') { w.x = -10; w.y = Math.random() * G.H; }
    G.weather.push(w);
  }
  for (let k = G.weather.length - 1; k >= 0; k--) {
    const w = G.weather[k];
    w.ph += dt * 2;
    if (w.kind === 'snow') { w.y += (40 + w.s * 26) * dt; w.x += Math.sin(w.ph) * 22 * dt - 14 * dt; }
    else if (w.kind === 'ember') { w.y -= (30 + w.s * 24) * dt; w.x += Math.sin(w.ph) * 26 * dt; }
    else if (w.kind === 'spore') { w.y -= (12 + w.s * 10) * dt; w.x += Math.sin(w.ph * 0.6) * 18 * dt; }
    else if (w.kind === 'sand') { w.x += (240 + w.s * 90) * dt; w.y += (18 + Math.sin(w.ph) * 26) * dt; }
    else { w.y += (30 + w.s * 12) * dt; w.x += (30 + Math.sin(w.ph) * 34) * dt; }
    if (w.y > G.H + 20 || w.y < -20 || w.x < -20 || w.x > G.W + 20 || (w.kind !== kind && Math.random() < dt * 2)) G.weather.splice(k, 1);
  }
}
function drawWeather(ctx) {
  for (const w of G.weather) {
    if (w.kind === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(w.x, w.y, w.s * 1.2, 0, TAU); ctx.fill(); }
    else if (w.kind === 'ember') { ctx.fillStyle = 'rgba(255,' + (140 + ((w.ph * 20) % 80) | 0) + ',60,0.8)'; ctx.beginPath(); ctx.arc(w.x, w.y, w.s, 0, TAU); ctx.fill(); }
    else if (w.kind === 'spore') { ctx.fillStyle = 'rgba(' + (w.s > 2 ? '150,255,200' : '200,160,255') + ',' + (0.45 + 0.35 * Math.sin(w.ph)).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(w.x, w.y, w.s * 1.1, 0, TAU); ctx.fill(); }
    else if (w.kind === 'sand') { ctx.fillStyle = 'rgba(235,210,150,0.5)'; ctx.fillRect(w.x, w.y, 7 + w.s * 5, 1.4); }
    else if (w.kind === 'leaf') { ctx.fillStyle = 'rgba(110,200,90,0.85)'; ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.ph); ctx.beginPath(); ctx.ellipse(0, 0, w.s * 2.2, w.s * 0.9, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    else { ctx.fillStyle = 'rgba(250,185,210,0.85)'; ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.ph); ctx.beginPath(); ctx.ellipse(0, 0, w.s * 2, w.s, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  }
}
