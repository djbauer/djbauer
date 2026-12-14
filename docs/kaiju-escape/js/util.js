'use strict';
// ============================================================
//  util.js - small helpers shared by every other file.
// ============================================================

const TILE = 32;              // size of one map square in world units
const TAU = Math.PI * 2;

const G = {};                 // the one big game-state object (filled in by game.js)

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[(Math.random() * arr.length) | 0];
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Seeded random numbers: the same seed always gives the same world
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// A repeatable "random" number 0..1 for any grid position
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Smooth noise (used for coastlines, forests, mountains, wobbly ground edges)
function vnoise(x, y, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const tx = x - x0, ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash2(x0, y0, s), b = hash2(x0 + 1, y0, s), c = hash2(x0, y0 + 1, s), d = hash2(x0 + 1, y0 + 1, s);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}
function fbm(x, y, s, oct) {
  let v = 0, a = 1, t = 0;
  for (let i = 0; i < oct; i++) { v += vnoise(x, y, s + i * 17) * a; t += a; a *= 0.5; x *= 2; y *= 2; }
  return v / t;
}

// ---------- colours ----------
function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgb(r, g, b, a) {
  return a == null ? 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')' : 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')';
}
function mix(h1, h2, t) {
  const a = hexRgb(h1), b = hexRgb(h2);
  return rgb(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
}
function mixHex(h1, h2, t) {
  const a = hexRgb(h1), b = hexRgb(h2);
  const v = (Math.round(lerp(a[0], b[0], t)) << 16) | (Math.round(lerp(a[1], b[1], t)) << 8) | Math.round(lerp(a[2], b[2], t));
  return '#' + v.toString(16).padStart(6, '0');
}
const lighten = (h, t) => mixHex(h, '#ffffff', t);
const darken = (h, t) => mixHex(h, '#000000', t);
function alpha(h, a) { const c = hexRgb(h); return rgb(c[0], c[1], c[2], a); }

// The 2D drawing surface of a canvas. soft = true keeps the picture in ordinary memory, which suits
// canvases whose pixels we write directly (the map, the fog, ground tiles) and avoids graphics-chip trouble.
function ctx2d(canvas, soft) { return canvas.getContext('2d', soft ? { willReadFrequently: true } : undefined); }
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  if (G.simple) ctx2d(c, true);            // Simple graphics: every picture stays off the graphics chip
  return c;
}
