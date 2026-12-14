'use strict';
// ============================================================
//  render.js - draws the world.
//  The ground is painted in big square "chunks" that are made
//  once and then reused, so the game stays fast. Everything
//  standing on the ground is drawn back-to-front so that things
//  lower on the screen overlap things higher up.
// ============================================================

const CHUNK_T = 8;                    // tiles per chunk side
const CHUNK_WU = CHUNK_T * TILE;      // 256 world units
const Chunks = { map: new Map(), pool: [], max: 60, low: null, lowCtx: null, tick: 0, res: 2 };    // res: painted pixels per world unit

const C_RGB = {};
function crgb(hex) { return C_RGB[hex] || (C_RGB[hex] = hexRgb(hex)); }

function isWaterG(g) { return g === GR.DEEP || g === GR.SHALLOW; }

// A square of smooth noise, worked out quickly for a whole chunk at once
const NF = {};
function noiseField(name, ox, oy, S, scx, scy, seed) {
  const out = NF[name] || (NF[name] = new Float32Array(S * S));
  const gx0 = Math.floor((ox + 0.5) / scx), gy0 = Math.floor((oy + 0.5) / scy);
  const nx = Math.floor((ox + S) / scx) - gx0 + 2, ny = Math.floor((oy + S) / scy) - gy0 + 2;
  const lat = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) lat[y * nx + x] = hash2(gx0 + x, gy0 + y, seed);
  const xi = new Int32Array(S), xf = new Float32Array(S);
  for (let px = 0; px < S; px++) { const g = (ox + px + 0.5) / scx, f0 = Math.floor(g), t = g - f0; xi[px] = f0 - gx0; xf[px] = t * t * (3 - 2 * t); }
  let p = 0;
  for (let py = 0; py < S; py++) {
    const g = (oy + py + 0.5) / scy, f0 = Math.floor(g), t = g - f0, ty = t * t * (3 - 2 * t), r0 = (f0 - gy0) * nx, r1 = r0 + nx;
    for (let px = 0; px < S; px++) {
      const i = xi[px], tx = xf[px];
      const a = lat[r0 + i] + (lat[r0 + i + 1] - lat[r0 + i]) * tx, b = lat[r1 + i] + (lat[r1 + i + 1] - lat[r1 + i]) * tx;
      out[p++] = a + (b - a) * ty;
    }
  }
  return out;
}

// Paint one pixel-perfect ground chunk
// (the slow per-pixel part can be done a few rows at a time so the game never stutters)
function makeChunkJob(cx, cy) {
  const w = G.world, W = w.w, H = w.h, S = CHUNK_WU;
  if (!Chunks.low) { Chunks.low = makeCanvas(S, S); Chunks.lowCtx = ctx2d(Chunks.low, true); }
  const img = Chunks.lowCtx.createImageData(S, S), d = img.data;
  const ox = cx * S, oy = cy * S;
  const landAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= W || ty >= H) ? 0 : (isWaterG(w.ground[ty * W + tx]) ? 0 : 1);
  const deepAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= W || ty >= H) ? 1 : (w.ground[ty * W + tx] === GR.DEEP ? 1 : 0);
  const shoreAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= W || ty >= H) ? 12 : w.shore[ty * W + tx];
  const F1 = noiseField('a', ox, oy, S, 30, 30, 11), F2 = noiseField('b', ox, oy, S, 30, 30, 12), F3 = noiseField('c', ox, oy, S, 7, 7, 13);
  const F4 = noiseField('d', ox, oy, S, 14, 5, 21), F5 = noiseField('e', ox, oy, S, 70, 70, 31), F6 = noiseField('f', ox, oy, S, 9, 9, 41);
  let p = 0, q = 0, rowAt = 0;
  const step = (rows) => {
  const end = Math.min(S, rowAt + rows);
  for (let py = rowAt; py < end; py++) {
    const wy = oy + py + 0.5;
    for (let px = 0; px < S; px++, q++) {
      const wx = ox + px + 0.5;
      const n1 = F1[q], n2 = F2[q], n3 = F3[q];
      const sx = wx + (n1 - 0.5) * 24 + (n3 - 0.5) * 6, sy = wy + (n2 - 0.5) * 24 + (n3 - 0.5) * 6;
      const fx = sx / TILE - 0.5, fy = sy / TILE - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
      const L = (landAt(x0, y0) * (1 - ax) + landAt(x0 + 1, y0) * ax) * (1 - ay) + (landAt(x0, y0 + 1) * (1 - ax) + landAt(x0 + 1, y0 + 1) * ax) * ay;
      let r, g, b;
      if (L < 0.5) {
        // ---- water ----
        const D = (deepAt(x0, y0) * (1 - ax) + deepAt(x0 + 1, y0) * ax) * (1 - ay) + (deepAt(x0, y0 + 1) * (1 - ax) + deepAt(x0 + 1, y0 + 1) * ax) * ay;
        const sh = (shoreAt(x0, y0) * (1 - ax) + shoreAt(x0 + 1, y0) * ax) * (1 - ay) + (shoreAt(x0, y0 + 1) * (1 - ax) + shoreAt(x0 + 1, y0 + 1) * ax) * ay;
        if (D < 0.5) {
          const t = clamp(sh / 3.5, 0, 1);
          r = lerp(126, 62, t); g = lerp(222, 172, t); b = lerp(232, 226, t);
          if (D > 0.4) { r -= 14; g -= 16; b -= 6; }         // dark rim: the deep starts here
        } else {
          const t = clamp((sh - 3) / 7, 0, 1), band = Math.floor(t * 4) / 4;
          r = lerp(40, 22, band); g = lerp(112, 62, band); b = lerp(190, 128, band);
        }
        const wv = F4[q];
        if (wv > 0.72) { r += 12; g += 12; b += 10; }
        if (L > 0.36) { const f = (L - 0.36) / 0.14; r = lerp(r, 235, f * 0.85); g = lerp(g, 250, f * 0.85); b = lerp(b, 252, f * 0.85); }   // foam
      } else {
        // ---- land ----
        const tx = clamp(Math.floor(sx / TILE), 0, W - 1), ty = clamp(Math.floor(sy / TILE), 0, H - 1), ti = ty * W + tx;
        let gt = w.ground[ti];
        if (isWaterG(gt)) gt = GR.SAND;
        const big = F5[q], tone = Math.floor((big * 0.7 + n3 * 0.3) * 4) / 4 - 0.4;
        let c;
        switch (gt) {
          case GR.GRASS: c = crgb(LAND.tint[w.region[ti]] || LAND.tint[0]); r = c[0] + tone * 26; g = c[1] + tone * 22; b = c[2] + tone * 16; break;
          case GR.SAND: r = 240 + tone * 10; g = 222 + tone * 12; b = 164 + tone * 14; if (n3 > 0.8) { r -= 14; g -= 14; b -= 12; } break;
          case GR.SNOW: r = 238; g = 245; b = 252; if (tone < -0.1) { r = 216; g = 230; b = 246; } break;
          case GR.ASH: r = 94 + tone * 22; g = 87 + tone * 20; b = 100 + tone * 20; if (n3 < 0.2) { r -= 16; g -= 16; b -= 14; } break;
          case GR.LAVA: { const v = F6[q]; r = 255; g = 120 + v * 110; b = 20 + v * 50; if (v < 0.22) { r = 150; g = 50; b = 30; } break; }
          case GR.PAVE: { const k = ((Math.floor(wx / 16) + Math.floor(wy / 16)) & 1) ? 4 : -2; r = 190 + k + tone * 6; g = 186 + k + tone * 6; b = 176 + k + tone * 6; break; }
          case GR.CAVE: r = 124 + tone * 14; g = 102 + tone * 12; b = 82 + tone * 10; if (n3 > 0.78) { r -= 14; g -= 12; b -= 10; } break;
          case GR.FARM: {
            const kind = w.variant[ti] % 3, row = (Math.floor(sy / 5) & 1);
            if (kind === 0) { r = row ? 168 : 146; g = row ? 201 : 184; b = row ? 87 : 74; }
            else if (kind === 1) { r = row ? 232 : 214; g = row ? 208 : 186; b = row ? 110 : 92; }
            else { r = row ? 142 : 120; g = row ? 206 : 190; b = row ? 160 : 170; }
            break;
          }
          case GR.SPRING: r = 150 + n3 * 40; g = 236; b = 226; break;
          case GR.MUD: r = 112 + tone * 16; g = 118 + tone * 14; b = 72 + tone * 10; if (n3 > 0.74) { r -= 22; g -= 16; b -= 4; } else if (n3 < 0.12) { r += 10; g += 22; b += 30; } break;
          default: r = 179 + tone * 14; g = 154 + tone * 12; b = 112 + tone * 12;
        }
        if (L < 0.58 && gt !== GR.CAVE) { r -= 22; g -= 20; b -= 10; }   // wet edge at the waterline
      }
      d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255; p += 4;
    }
  }
  rowAt = end;
  return rowAt >= S;
  };
  const finish = (canvas) => {
  Chunks.lowCtx.putImageData(img, 0, 0);
  const R = Chunks.res, PX = Math.round(CHUNK_WU * R);
  if (canvas.width !== PX || canvas.height !== PX) { canvas.width = PX; canvas.height = PX; }
  const c = canvas.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.imageSmoothingEnabled = true;
  c.drawImage(Chunks.low, 0, 0, PX, PX);
  // ---- crisp details on top: roads, bridges, grass tufts ----
  c.setTransform(R, 0, 0, R, -ox * R, -oy * R);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const tx0 = cx * CHUNK_T - 1, ty0 = cy * CHUNK_T - 1, tx1 = tx0 + CHUNK_T + 1, ty1 = ty0 + CHUNK_T + 1;
  const rd = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : w.road[y * W + x];
  for (let ty = ty0 + 1; ty < ty1; ty++) for (let tx = tx0 + 1; tx < tx1; tx++) {
    const i = ty * W + tx, g = w.ground[i], v = w.variant[i];
    if (w.road[i] || g === GR.PAVE) continue;
    const bx = tx * TILE, by = ty * TILE, r = mulberry32(v * 977 + i);
    if (g === GR.GRASS) {
      const n = v % 4;
      for (let k = 0; k < n; k++) {
        const x = bx + 4 + r() * 24, y = by + 6 + r() * 22;
        if (r() < 0.82) {
          c.strokeStyle = 'rgba(40,95,45,0.5)'; c.lineWidth = 1.1;
          c.beginPath(); c.moveTo(x - 2.5, y); c.lineTo(x - 3.5, y - 4); c.moveTo(x, y); c.lineTo(x, y - 5.5); c.moveTo(x + 2.5, y); c.lineTo(x + 3.8, y - 4); c.stroke();
        } else {
          c.fillStyle = ['#ffffff', '#ffe36a', '#ff9ac4', '#c9a8ff'][(v >> 3) & 3];
          for (let q = 0; q < 3; q++) { c.beginPath(); c.arc(x + (r() - 0.5) * 8, y + (r() - 0.5) * 6, 1.3, 0, TAU); c.fill(); }
        }
      }
    } else if (g === GR.SAND && v % 5 === 0) {
      c.fillStyle = 'rgba(160,130,90,0.5)';
      for (let q = 0; q < 2; q++) { c.beginPath(); c.arc(bx + r() * 30, by + r() * 30, 1 + r() * 1.2, 0, TAU); c.fill(); }
    } else if (g === GR.SNOW && v % 4 === 0) {
      c.fillStyle = 'rgba(150,180,225,0.45)';
      c.beginPath(); c.ellipse(bx + r() * 30, by + r() * 30, 4 + r() * 4, 1.6, 0, 0, TAU); c.fill();
    } else if (g === GR.ASH && v % 4 === 0) {
      c.strokeStyle = 'rgba(30,25,35,0.45)'; c.lineWidth = 1;
      const x = bx + r() * 28, y = by + r() * 28;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5, y + 3); c.lineTo(x + 7, y + 8); c.moveTo(x + 5, y + 3); c.lineTo(x + 10, y + 2); c.stroke();
    } else if (g === GR.SHALLOW && v % 9 === 0 && w.shore[i] <= 1) {
      c.fillStyle = 'rgba(40,110,120,0.35)';
      c.beginPath(); c.ellipse(bx + r() * 30, by + r() * 30, 3 + r() * 3, 2, r() * 3, 0, TAU); c.fill();
    }
  }
  // roads are drawn as fat rounded lines between neighbouring road tiles
  // Each road tile joins the middles of its edges, which turns staircases into smooth diagonals.
  const segs = { 1: [], 2: [], 3: [] }, dash = { 1: [], 2: [], 3: [] };
  const NB = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const a = rd(tx, ty);
    if (!a) continue;
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, m = [];
    for (const [ox, oy] of NB) if (rd(tx + ox, ty + oy)) m.push(x + ox * TILE / 2, y + oy * TILE / 2);
    if (m.length === 4) { segs[a].push(m[0], m[1], m[2], m[3]); dash[a].push(m[0], m[1], m[2], m[3]); }
    else if (m.length === 0) segs[a].push(x, y, x, y);
    else for (let k = 0; k < m.length; k += 2) segs[a].push(x, y, m[k], m[k + 1]);
  }
  const strokeSegs = (list, width, style, dash, oyy) => {
    c.lineWidth = width; c.strokeStyle = style; c.setLineDash(dash || []);
    c.beginPath();
    for (let k = 0; k < list.length; k += 4) { c.moveTo(list[k], list[k + 1] + (oyy || 0)); c.lineTo(list[k + 2], list[k + 3] + (oyy || 0)); }
    c.stroke(); c.setLineDash([]);
  };
  strokeSegs(segs[3], 15, 'rgba(120,95,60,0.55)'); strokeSegs(segs[3], 12, '#cdb283');
  strokeSegs(segs[2], 24, 'rgba(10,25,70,0.3)', null, 7);
  strokeSegs(segs[1], 25, '#8d8a84'); strokeSegs(segs[1], 21, '#5b5a66');
  strokeSegs(segs[2], 27, '#6e5236'); strokeSegs(segs[2], 23, '#c9a372'); strokeSegs(segs[2], 19, '#5b5a66');
  strokeSegs(dash[1], 1.6, '#f2e6a6', [7, 9]); strokeSegs(dash[2], 1.6, '#f2e6a6', [7, 9]);
  };
  return { cx, cy, step, finish };
}

function chunkCanvas() {
  if (Chunks.map.size < Chunks.max) return makeCanvas(4, 4);       // finish() sets its real size
  let oldK = null, oldT = Infinity;
  for (const [k, v] of Chunks.map) if (v.t < oldT) { oldT = v.t; oldK = k; }
  const canvas = Chunks.map.get(oldK).canvas; Chunks.map.delete(oldK);
  return canvas;
}
function finishJob() {
  const j = Chunks.job; Chunks.job = null;
  if (!j) return;
  j.step(9999);
  const canvas = chunkCanvas();
  j.finish(canvas);
  Chunks.map.set(j.cx * 1000 + j.cy, { canvas, t: Chunks.tick });
}

function getChunk(cx, cy, allowBuild) {
  const key = cx * 1000 + cy;
  let ch = Chunks.map.get(key);
  if (ch) { ch.t = Chunks.tick; return ch.canvas; }
  if (!allowBuild) return null;
  finishJob();                               // only one chunk can be painted at a time
  if ((ch = Chunks.map.get(key))) return ch.canvas;
  Chunks.job = makeChunkJob(cx, cy);
  finishJob();
  return Chunks.map.get(key).canvas;
}
function clearChunks() { Chunks.map.clear(); Chunks.job = null; }
// How sharp to paint the ground: no sharper than the screen can show, and gentler on small computers.
function setChunkRes() {
  const exact = (G.baseZoom || 1) * (G.dpr || 1);
  // Simple graphics paints the ground at exactly the size it is shown, so it can be copied to the screen without any stretching (much faster).
  const want = G.simple ? clamp(Math.round(exact * 256) / 256, 0.75, 2) : clamp(Math.ceil(exact * 2) / 2, 1, G.lowMem ? 1.5 : 2);
  Chunks.max = G.lowMem ? 48 : 60;
  if (want !== Chunks.res) { Chunks.res = want; clearChunks(); G.chunkSync = true; }
}
// If the graphics chip resets (it can on small computers), every picture we drew ahead of time is gone. Draw them again.
function rebuildGraphics() {
  Chunks.low = null; G.lightC = null; G.miniC = null;
  if (typeof UI !== 'undefined') UI.icons = {};
  buildObjectSprites(); clearChunks();
  if (G.world) buildMapCanvas();
  G.chunkSync = true;
}

// ---------- camera ----------
function updateView() {
  const z = G.zoom, hw = G.W / 2 / z, hh = G.H / 2 / z;
  G.view = { x0: G.cam.x - hw, y0: G.cam.y - hh, x1: G.cam.x + hw, y1: G.cam.y + hh };
}
function worldTransform(ctx) {
  const z = G.zoom * G.dpr;
  const sx = G.shakeX || 0, sy = G.shakeY || 0;
  ctx.setTransform(z, 0, 0, z, Math.round((G.W / 2) * G.dpr - (G.cam.x + sx) * z), Math.round((G.H / 2) * G.dpr - (G.cam.y + sy) * z));
}
function onScreen(x, y, m) { const v = G.view; return x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m; }

// ---------- time of day ----------
// G.dayT runs 0..1. Returns how "night" it is (0 = day, 1 = deep night) and the light colour.
function dayInfo() {
  if (G.simple) return { night: 0, dusk: 0, r: 255, g: 255, b: 255 };      // Simple graphics: always daytime
  const t = G.dayT || 0;
  let night = 0, dusk = 0;
  if (t > 0.56 && t <= 0.66) { dusk = Math.sin((t - 0.56) / 0.10 * Math.PI); night = (t - 0.56) / 0.10; }
  else if (t > 0.66 && t <= 0.9) night = 1;
  else if (t > 0.9) { night = 1 - (t - 0.9) / 0.1; dusk = Math.sin((t - 0.9) / 0.1 * Math.PI) * 0.7; }
  const r = lerp(lerp(255, 104, night), 255, dusk * 0.6), g = lerp(lerp(255, 118, night), 170, dusk * 0.5), b = lerp(lerp(255, 196, night), 150, dusk * 0.45);
  return { night, dusk, r, g, b };
}

function drawGround(ctx) {
  const v = G.view;
  Chunks.tick++;
  const cx0 = Math.floor(v.x0 / CHUNK_WU), cx1 = Math.floor(v.x1 / CHUNK_WU), cy0 = Math.floor(v.y0 / CHUNK_WU), cy1 = Math.floor(v.y1 / CHUNK_WU);
  const sync = G.chunkSync; G.chunkSync = false;      // set G.chunkSync after a teleport to paint everything at once
  ctx.imageSmoothingEnabled = !G.simple;
  let want = null, wantD = Infinity;
  for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
    const vis = cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1;
    const c = getChunk(cx, cy, sync && vis);
    if (!c) {
      const d = Math.hypot((cx + 0.5) * CHUNK_WU - G.cam.x, (cy + 0.5) * CHUNK_WU - G.cam.y) - (vis ? 5000 : 0);
      if (d < wantD) { wantD = d; want = [cx, cy]; }
    }
    if (!vis) continue;
    if (c) ctx.drawImage(c, cx * CHUNK_WU, cy * CHUNK_WU, CHUNK_WU + 0.5, CHUNK_WU + 0.5);
    else { ctx.fillStyle = '#2f7fc0'; ctx.fillRect(cx * CHUNK_WU, cy * CHUNK_WU, CHUNK_WU + 0.5, CHUNK_WU + 0.5); }
  }
  // paint missing chunks a little each frame, nearest first
  if (!Chunks.job && want) Chunks.job = makeChunkJob(want[0], want[1]);
  if (Chunks.job && Chunks.job.step(wantD < 0 ? 128 : 52)) finishJob();
  ctx.imageSmoothingEnabled = true;
}

// sparkles on the water, glow on lava, steam on hot springs
function drawGroundFx(ctx) {
  const w = G.world, v = G.view, t = G.time;
  const tx0 = Math.max(0, Math.floor(v.x0 / TILE)), tx1 = Math.min(w.w - 1, Math.floor(v.x1 / TILE));
  const ty0 = Math.max(0, Math.floor(v.y0 / TILE)), ty1 = Math.min(w.h - 1, Math.floor(v.y1 / TILE));
  ctx.lineCap = 'round';
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * w.w + tx, g = w.ground[i], vr = w.variant[i];
    if (g === GR.DEEP || g === GR.SHALLOW) {
      if (vr > 46 || w.road[i] === 2) continue;
      const ph = t * 0.9 + vr * 0.7, a = Math.sin(ph);
      if (a <= 0) continue;
      const x = tx * TILE + (vr * 13 % 28) + Math.sin(ph * 0.5) * 3, y = ty * TILE + (vr * 7 % 28);
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * (g === GR.DEEP ? 0.35 : 0.6)).toFixed(2) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4, y - 2.5, x + 8, y); ctx.quadraticCurveTo(x + 12, y + 2.5, x + 16, y); ctx.stroke();
    } else if (g === GR.LAVA) {
      const a = 0.25 + 0.2 * Math.sin(t * 2 + vr);
      ctx.fillStyle = 'rgba(255,230,120,' + a.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(tx * TILE + 8 + vr % 16, ty * TILE + 8 + (vr >> 2) % 16, 3 + (vr % 3), 0, TAU); ctx.fill();
    } else if (g === GR.SPRING) {
      for (let k = 0; k < 2; k++) {
        const ph = (t * 0.35 + vr * 0.13 + k * 0.5) % 1;
        ctx.fillStyle = 'rgba(255,255,255,' + ((1 - ph) * 0.45).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(tx * TILE + 10 + k * 12 + Math.sin(ph * 6 + vr) * 4, ty * TILE + 20 - ph * 34, 4 + ph * 7, 0, TAU); ctx.fill();
      }
    }
  }
}

// ---------- everything that stands up ----------
function drawWorldObjects(ctx, lit) {
  const w = G.world, v = G.view, W = w.w;
  const tx0 = Math.max(0, Math.floor(v.x0 / TILE) - 1), tx1 = Math.min(W - 1, Math.floor(v.x1 / TILE) + 1);
  const ty0 = Math.max(0, Math.floor(v.y0 / TILE) - 1), ty1 = Math.min(w.h - 1, Math.floor(v.y1 / TILE) + 4);
  if (lit) {      // glowing windows at night
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = ty * W + tx, o = w.obj[i];
      if (!o || !OBJ_INFO[o].lit) continue;
      const vr = w.variant[i];
      const name = OBJ_INFO[o].lit + (o === OB.BUILDING ? vr % 6 : vr & 3);
      spr(ctx, name, (tx + 0.5) * TILE, (ty + 1) * TILE - 2);
    }
    return;
  }
  // flat things first
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * W + tx;
    if (w.obj[i] === OB.RUBBLE) spr(ctx, 'rubble' + (w.variant[i] & 3), (tx + 0.5) * TILE, (ty + 1) * TILE - 2);
  }
  // then rows of objects mixed with characters and landmarks, back to front
  const list = G.drawList; list.length = 0;
  collectDrawables(list);
  for (const dcr of w.decor) if (onScreen(dcr.x, dcr.y, 300)) list.push(dcr);
  list.sort((a, b) => a.y - b.y);
  let li = 0;
  for (let ty = ty0; ty <= ty1; ty++) {
    const rowY = (ty + 1) * TILE;
    for (let tx = tx0; tx <= tx1; tx++) {
      const i = ty * W + tx, o = w.obj[i];
      if (!o || o === OB.RUBBLE || o === OB.HIDDEN) continue;
      const name = objSpriteName(o, w.variant[i], w.ground[i]);
      if (!name) continue;
      let x = (tx + 0.5) * TILE;
      const sh = w.shakes.get(i);
      if (sh) x += Math.sin(sh * 60) * sh * 8;
      spr(ctx, name, x, rowY - 2);
    }
    while (li < list.length && list[li].y < rowY + 4) drawOne(ctx, list[li++]);
  }
  while (li < list.length) drawOne(ctx, list[li++]);
}
function drawOne(ctx, d) {
  if (d.sprite) {
    let y = d.y;
    if (d.bob) y += Math.sin(G.time * 2) * 2;
    spr(ctx, d.sprite === 'core' && G.flags && G.flags.core ? 'core_broken' : d.sprite, d.x, y);
  } else if (d.draw) d.draw(ctx, d);
}

// ---------- night ----------
// Night is a dark, see-through sheet laid over the world, with a soft hole cut out for every light.
// (It only uses the plainest kinds of blending, which every graphics chip gets right.)
function drawLighting(ctx, di) {
  const mn = Math.min(di.r, di.g, di.b), dark = 1 - mn / 255;      // how dark the sheet is
  if (dark < 0.02) return;
  if (G.lowMem) { plainNight(ctx, di, mn, dark); return; }
  if (!G.lightC) { G.lightC = makeCanvas(4, 4); }
  const lw = Math.ceil(G.W / 4), lh = Math.ceil(G.H / 4), lc = G.lightC;
  if (lc.width !== lw || lc.height !== lh) { lc.width = lw; lc.height = lh; }
  const l = lc.getContext('2d');
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1;
  l.clearRect(0, 0, lw, lh);
  const k = 0.58 / dark;                                           // the sheet's colour: deep blue at night, rosy at dusk
  l.fillStyle = rgb((di.r - mn) * k, (di.g - mn) * k, (di.b - mn) * k);
  l.globalAlpha = dark; l.fillRect(0, 0, lw, lh);
  if (di.night > 0.05) {
    l.globalCompositeOperation = 'destination-out';
    const z = G.zoom / 4, v = G.view, img = Sprites.light.c;
    const put = (x, y, r, a) => { l.globalAlpha = clamp(a * di.night, 0, 1); const s = r * z; l.drawImage(img, (x - v.x0 - (G.shakeX || 0)) * z - s, (y - v.y0 - (G.shakeY || 0)) * z - s, s * 2, s * 2); };
    for (const L of G.lights) put(L.x, L.y, L.r, L.a);
    l.globalCompositeOperation = 'source-over';
  }
  l.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lc, 0, 0, G.canvas.width, G.canvas.height);
}
// Night for small computers (Chromebooks). Some of their graphics chips tear the picture when one small image is
// stretched over the whole screen, so here nothing is stretched: the dark is plain colour laid down in blocks,
// and each light is a soft glow added on top.
function plainNight(ctx, di, mn, dark) {
  const W = G.canvas.width, H = G.canvas.height, k = 0.58 / dark, COLS = 4, ROWS = 3;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = dark * 0.86;
  ctx.fillStyle = rgb((di.r - mn) * k, (di.g - mn) * k, (di.b - mn) * k);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const x0 = Math.round(W * i / COLS), x1 = Math.round(W * (i + 1) / COLS), y0 = Math.round(H * j / ROWS), y1 = Math.round(H * (j + 1) / ROWS);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);      // whole pixels, so the blocks meet with no seams
  }
  if (di.night > 0.05) {
    worldTransform(ctx);
    ctx.globalCompositeOperation = 'lighter';
    const img = Sprites.light_warm.c;
    for (const L of G.lights) { ctx.globalAlpha = clamp(L.a * di.night * 0.3, 0, 1); ctx.drawImage(img, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
function addLight(x, y, r, a) { if (G.lights.length < 90) G.lights.push({ x, y, r, a: a === undefined ? 0.8 : a }); }

// Lights that belong to the map itself (lava, crystals, cities)
function collectWorldLights() {
  const w = G.world, v = G.view;
  const tx0 = Math.max(0, Math.floor(v.x0 / TILE) - 2), tx1 = Math.min(w.w - 1, Math.floor(v.x1 / TILE) + 2);
  const ty0 = Math.max(0, Math.floor(v.y0 / TILE) - 2), ty1 = Math.min(w.h - 1, Math.floor(v.y1 / TILE) + 3);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * w.w + tx, o = w.obj[i], g = w.ground[i], vr = w.variant[i];
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE;
    if (g === GR.LAVA && (vr & 1)) addLight(x, y, 70, 0.55);
    else if (o === OB.CRYSTAL || o === OB.FIRECRYSTAL || o === OB.SUNSTONE || o === OB.SHROOM) addLight(x, y - 8, 46, 0.5);
    else if (o === OB.TOWER || o === OB.PYLON || o === OB.REACTOR || ((o === OB.BUILDING || o === OB.BUNKER) && vr % 3 === 0)) addLight(x, y - 20, 80, 0.3);
    else if (w.road[i] === 1 && vr % 7 === 0) addLight(x, y, 60, 0.28);
  }
}

// ---------- one whole frame of the world ----------
function renderWorld(ctx) {
  updateView();
  const di = dayInfo();
  G.lights.length = 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  worldTransform(ctx);
  drawGround(ctx);
  drawGroundFx(ctx);
  drawDecals(ctx);
  drawZones(ctx);
  drawFields(ctx);
  drawWorldObjects(ctx, false);
  drawFlyers(ctx);
  drawParticles(ctx, 0);
  // darkness, then everything that glows
  if (di.night > 0.05) { collectWorldLights(); collectEntityLights(); }
  drawLighting(ctx, di);
  worldTransform(ctx);
  if (di.night > 0.3) { ctx.globalAlpha = clamp((di.night - 0.3) / 0.5, 0, 1); drawWorldObjects(ctx, true); ctx.globalAlpha = 1; }
  drawGlows(ctx);
  ctx.globalCompositeOperation = 'lighter';
  drawParticles(ctx, 1);
  ctx.globalCompositeOperation = 'source-over';
  drawRings(ctx);
  drawTexts(ctx);
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  drawWeather(ctx);
  if (G.flash && G.flash.a > 0.01) { ctx.fillStyle = alpha(G.flash.col, clamp(G.flash.a, 0, 1)); ctx.fillRect(0, 0, G.W, G.H); }
}

// ---------- the map (used by the minimap and the big map screen) ----------
function buildMapCanvas() {
  const w = G.world, S = 2;
  const c = makeCanvas(w.w * S, w.h * S), x = ctx2d(c, true);
  const img = x.createImageData(w.w * S, w.h * S), d = img.data;
  for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
    const i = ty * w.w + tx, o = w.obj[i];
    let col = GROUND_INFO[w.ground[i]].mini;
    if (w.road[i] === 1) col = '#6b6a78'; else if (w.road[i] === 2) col = '#c9a372'; else if (w.road[i] === 3) col = '#c9b086';
    let rgbv = crgb(col);
    if (w.ground[i] === GR.DEEP) { const t = clamp((w.shore[i] - 3) / 8, 0, 1); rgbv = [lerp(40, 24, t), lerp(112, 70, t), lerp(190, 140, t)]; }
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      let c2 = rgbv;
      if (o && OBJ_INFO[o].mini && !w.road[i]) {
        const big = o === OB.MOUNTAIN || OBJ_INFO[o].building;
        if (big || (sx === 0 && sy === 0)) c2 = crgb(OBJ_INFO[o].mini);
      }
      const p = ((ty * S + sy) * w.w * S + tx * S + sx) * 4;
      d[p] = c2[0]; d[p + 1] = c2[1]; d[p + 2] = c2[2]; d[p + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  G.mapC = c;
  // fog: one pixel per tile, dark where you have not been yet
  const f = makeCanvas(w.w, w.h), fx = ctx2d(f, true);
  fx.fillStyle = '#141a33'; fx.fillRect(0, 0, w.w, w.h);
  G.fogC = f; G.fogX = fx;
  for (let i = 0; i < w.explored.length; i++) if (w.explored[i]) fx.clearRect(i % w.w, (i / w.w) | 0, 1, 1);
}
function exploreAround(px, py) {
  const w = G.world, cx = Math.floor(px / TILE), cy = Math.floor(py / TILE), R = 13;
  if (G.lastExp && G.lastExp.x === cx && G.lastExp.y === cy) return;
  G.lastExp = { x: cx, y: cy };
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
    if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > R * R) continue;
    const i = y * w.w + x;
    if (!w.explored[i]) { w.explored[i] = 1; if (G.fogX) G.fogX.clearRect(x, y, 1, 1); }
  }
}
