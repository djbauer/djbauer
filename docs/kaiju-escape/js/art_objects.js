'use strict';
// ============================================================
//  art_objects.js - drawing tools, plus every tree, rock,
//  building and landmark. Each one is drawn once with smooth
//  shapes into a hidden canvas (a "sprite") and then stamped
//  onto the screen, which is very fast.
// ============================================================

let SPR_RES = 3;            // sprite pixels per world unit (keeps art crisp when zoomed). Set to 2 on small computers.
const BIG_SPRITE = 50000;   // sprites bigger than this (the great mountains) never need more than 2
const Sprites = {};
const OUT = '#1e1b2e';      // the dark outline colour used on everything

function defSprite(name, w, h, ox, oy, draw) {
  const res = w * h > BIG_SPRITE ? Math.min(SPR_RES, 2) : SPR_RES;
  const c = makeCanvas(w * res, h * res), x = c.getContext('2d');
  x.scale(res, res); x.translate(ox, oy);
  x.lineJoin = 'round'; x.lineCap = 'round';
  draw(x);
  Sprites[name] = { c, ox, oy, w, h };
}
function spr(ctx, name, x, y, sx, sy) {
  const s = Sprites[name];
  if (!s) return;
  if (sx === undefined) { ctx.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h); return; }
  ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy === undefined ? sx : sy);
  ctx.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
  ctx.restore();
}

// ---------- drawing tools ----------
// A smooth curve through a list of points
function smooth(c, pts, closed) {
  const n = pts.length;
  const get = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)];
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) c.closePath();
}
// A tail / arm / horn shape: a line that gets thinner toward the end
function taper(c, pts, w0, w1) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    L.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    R.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  smooth(c, L.concat(R.reverse()), true);
}
function poly(c, pts) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
}
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
// fill the current shape and give it a dark outline
function fs(c, fill, lw, stroke) {
  c.fillStyle = fill; c.fill();
  if (lw === undefined) lw = 1.6;
  if (lw > 0) { c.lineWidth = lw; c.strokeStyle = stroke || OUT; c.stroke(); }
}
function vgrad(c, y0, y1, c0, c1) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, c0); g.addColorStop(1, c1);
  return g;
}
function shadow(c, x, y, rx, ry, a) {
  c.fillStyle = 'rgba(15,20,45,' + (a === undefined ? 0.26 : a) + ')';
  ell(c, x, y, rx, ry); c.fill();
}
// several overlapping circles with one shared outline (tree tops, clouds, bushes)
function cluster(c, cs, fill, lw) {
  c.strokeStyle = OUT; c.lineWidth = lw * 2;
  for (const k of cs) { circ(c, k[0], k[1], k[2]); c.stroke(); }
  c.fillStyle = fill;
  for (const k of cs) { circ(c, k[0], k[1], k[2]); c.fill(); }
}
function glowDot(c, x, y, r, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha(col, a === undefined ? 0.9 : a)); g.addColorStop(1, alpha(col, 0));
  c.fillStyle = g; circ(c, x, y, r); c.fill();
}

// ---------- natural objects (anchor: bottom-centre of the map square) ----------
function artTree(c, v, leaf, light, trunk) {
  const r = mulberry32(v * 7 + 3), s = 0.92 + r() * 0.22;
  shadow(c, 1, -3, 14 * s, 5);
  poly(c, [[-3.6, -3], [-2.4, -19], [2.4, -19], [3.6, -3]]); fs(c, trunk, 1.4);
  const cs = [[-8 * s, -22 * s, 9.5 * s], [8 * s, -23 * s, 9.5 * s], [0, -31 * s, 11.5 * s], [-2 * s, -20 * s, 8 * s], [4 * s, -19 * s, 7.5 * s]];
  cluster(c, cs, leaf, 1.5);
  c.fillStyle = light;
  for (let i = 0; i < 3; i++) { circ(c, cs[i][0] - 2.5, cs[i][1] - 3, cs[i][2] * 0.55); c.fill(); }
  c.fillStyle = 'rgba(20,40,30,0.18)';
  for (let i = 0; i < 2; i++) { circ(c, cs[i][0] + 2, cs[i][1] + 4, cs[i][2] * 0.5); c.fill(); }
}
function artPine(c, v) {
  const r = mulberry32(v * 5 + 1), s = 0.95 + r() * 0.2;
  shadow(c, 1, -3, 12 * s, 4.5);
  poly(c, [[-2.6, -3], [-2, -12], [2, -12], [2.6, -3]]); fs(c, '#6b4a2b', 1.3);
  const tiers = [[-9, 14 * s, 13], [-19, 11.5 * s, 12], [-28, 9 * s, 12]];
  for (const [y, w, h] of tiers) {
    poly(c, [[-w, y], [0, y - h * s], [w, y]]); fs(c, '#2f7d5a', 1.5);
    c.fillStyle = '#ffffff'; poly(c, [[-w * 0.5, y - h * s * 0.45], [0, y - h * s], [w * 0.5, y - h * s * 0.45], [w * 0.2, y - h * s * 0.35], [0, y - h * s * 0.5], [-w * 0.25, y - h * s * 0.33]]); c.fill();
  }
}
function artBamboo(c, v) {
  const r = mulberry32(v * 3 + 9);
  shadow(c, 0, -3, 12, 4);
  for (let i = 0; i < 5; i++) {
    const bx = -9 + i * 4.5 + (r() - 0.5) * 2, h = 30 + r() * 14, lean = (r() - 0.5) * 4;
    c.lineWidth = 4.4; c.strokeStyle = OUT; c.beginPath(); c.moveTo(bx, -3); c.lineTo(bx + lean, -h); c.stroke();
    c.lineWidth = 2.6; c.strokeStyle = i % 2 ? '#8fd162' : '#74bf4f'; c.beginPath(); c.moveTo(bx, -3); c.lineTo(bx + lean, -h); c.stroke();
    c.strokeStyle = '#4c8f3a'; c.lineWidth = 0.8;
    for (let k = 1; k < 4; k++) { const t = k / 4; c.beginPath(); c.moveTo(bx + lean * t - 1.3, -3 - (h - 3) * t); c.lineTo(bx + lean * t + 1.3, -3 - (h - 3) * t); c.stroke(); }
    for (let k = 0; k < 3; k++) { c.save(); c.translate(bx + lean, -h + k * 4); c.rotate((r() - 0.5) * 2.4); ell(c, 4.5, 0, 5, 1.7); fs(c, '#5fb648', 0.9); c.restore(); }
  }
}
function artRock(c, v, base, hi) {
  const r = mulberry32(v * 11 + 5), s = 0.85 + r() * 0.3;
  shadow(c, 1, -2, 14 * s, 4.5);
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = Math.PI + i / 7 * Math.PI, rad = (11 + r() * 4) * s; pts.push([Math.cos(a) * rad * 1.1, -3 + Math.sin(a) * rad * 1.25]); }
  poly(c, pts); fs(c, vgrad(c, -20, -2, hi, base), 1.6);
  c.strokeStyle = 'rgba(30,27,46,0.35)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(pts[2][0], pts[2][1]); c.lineTo(-1, -8 * s); c.lineTo(pts[5][0], pts[5][1]); c.moveTo(-1, -8 * s); c.lineTo(2, -3); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.3)'; poly(c, [pts[2], pts[3], [0, -9 * s]]); c.fill();
}
function artCrystal(c, v, c0, c1, c2) {
  const r = mulberry32(v * 13 + 7);
  shadow(c, 0, -2, 13, 4);
  glowDot(c, 0, -14, 22, c1, 0.35);
  const shards = [[-7, 16, -0.35], [6, 19, 0.3], [0, 26, 0], [-2, 12, -0.9], [9, 11, 0.85]];
  for (const [bx, h0, a] of shards) {
    const h = h0 * (0.85 + r() * 0.3), w = 4.2;
    c.save(); c.translate(bx, -3); c.rotate(a);
    poly(c, [[-w, 0], [-w, -h * 0.7], [0, -h], [w, -h * 0.7], [w, 0]]); fs(c, vgrad(c, -h, 0, c2, c0), 1.4);
    c.fillStyle = 'rgba(255,255,255,0.55)'; poly(c, [[-w + 1, -1], [-w + 1, -h * 0.68], [0, -h + 1.5], [-0.6, -1]]); c.fill();
    c.restore();
  }
}
function artMountain(c, v, snow) {
  const r = mulberry32(v * 17 + 2), px = (r() - 0.5) * 10, h = 40 + r() * 12;
  const rock = snow ? '#9aa6bd' : '#8b8f9c', dark = snow ? '#6f7c98' : '#666a78';
  const L = [-23, 1], R = [23, 1], Pk = [px, -h], M = [px + 3 + r() * 4, -h * 0.45], Bm = [px + (r() - 0.5) * 6, 1];
  poly(c, [L, [(-23 + px) / 2 - 3, -h * 0.55], Pk, [(23 + px) / 2 + 2, -h * 0.5], R]); fs(c, rock, 1.8);
  c.fillStyle = dark; poly(c, [Pk, [(23 + px) / 2 + 2, -h * 0.5], R, Bm, M]); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.16)'; poly(c, [Pk, [(-23 + px) / 2 - 3, -h * 0.55], [-12, -h * 0.25], [px - 2, -h * 0.5]]); c.fill();
  // snow cap (small on normal mountains, big on snowy ones)
  const sc = snow ? 0.55 : 0.28;
  c.fillStyle = '#ffffff';
  poly(c, [Pk, [px - h * sc * 0.45, -h * (1 - sc)], [px - h * sc * 0.2, -h * (1 - sc * 0.75)], [px, -h * (1 - sc * 1.05)], [px + h * sc * 0.22, -h * (1 - sc * 0.72)], [px + h * sc * 0.42, -h * (1 - sc)]]); c.fill();
  poly(c, [L, [(-23 + px) / 2 - 3, -h * 0.55], Pk, [(23 + px) / 2 + 2, -h * 0.5], R]); c.lineWidth = 1.8; c.strokeStyle = OUT; c.stroke();
}
function artWall(c, v) {
  const r = mulberry32(v * 19 + 4);
  rrect(c, -17, -40, 34, 40, 7); fs(c, vgrad(c, -40, 0, '#75675c', '#4b4039'), 1.8);
  rrect(c, -15, -40, 30, 12, 6); c.fillStyle = '#8d7d6f'; c.fill();
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1;
  for (let i = 0; i < 3; i++) { const x = -10 + r() * 20, y = -24 + r() * 16; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 8, y + 5); c.stroke(); }
}

// ---------- buildings ----------
function windows(c, x0, y0, cols, rows, dx, dy, w, h, seed, lit, glass) {
  const r = mulberry32(seed);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const on = r() < 0.62;
    if (lit) { if (!on) continue; c.fillStyle = r() < 0.8 ? '#ffe38a' : '#bfe9ff'; }
    else c.fillStyle = glass || '#3d4c6e';
    c.fillRect(x0 + i * dx, y0 + j * dy, w, h);
    if (!lit) { c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x0 + i * dx, y0 + j * dy, w, h * 0.4); }
  }
}
function artHouse(c, v, lit) {
  const roofs = ['#4f6f8f', '#9a4b3c', '#4d7a5a', '#6a5a8a'], roof = roofs[v % 4];
  if (lit) { c.fillStyle = '#ffe38a'; c.fillRect(-9, -13, 4.5, 5); if (v % 3) c.fillRect(4, -13, 4.5, 5); return; }
  shadow(c, 2, -1.5, 16, 4.5);
  rrect(c, -12, -18, 24, 17, 1.5); fs(c, '#efe4cc', 1.6);
  c.fillStyle = '#8a6b4a'; c.fillRect(-2, -10, 5, 9);
  c.fillStyle = '#3d4c6e'; c.fillRect(-9, -13, 4.5, 5); c.fillRect(4, -13, 4.5, 5);
  poly(c, [[-16, -17], [-13, -20], [-8, -29], [8, -29], [13, -20], [16, -17]]); fs(c, roof, 1.6);
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-10, -25); c.lineTo(10, -25); c.moveTo(-12, -21); c.lineTo(12, -21); c.stroke();
}
function artBuilding(c, v, lit) {
  const cols = ['#cfd4dd', '#e0cfae', '#afc0d9', '#d9b0a8', '#bcd6c4', '#d8d0e6'], col = cols[v % 6];
  const h = 36 + (v % 4) * 4;
  if (lit) { windows(c, -10.5, -h + 5, 3, Math.floor((h - 12) / 8), 8, 8, 5, 5, v + 50, true); return; }
  shadow(c, 3, -1, 17, 5);
  rrect(c, -14, -h, 28, h - 1, 1.5); fs(c, vgrad(c, -h, 0, col, darken(col, 0.18)), 1.7);
  rrect(c, -15, -h - 5, 30, 6.5, 2); fs(c, lighten(col, 0.35), 1.6);
  c.fillStyle = '#8f96a6'; c.fillRect(-9 + (v % 3) * 5, -h - 9, 6, 5); c.strokeStyle = OUT; c.lineWidth = 1.2; c.strokeRect(-9 + (v % 3) * 5, -h - 9, 6, 5);
  windows(c, -10.5, -h + 5, 3, Math.floor((h - 12) / 8), 8, 8, 5, 5, v + 50, false);
  c.fillStyle = '#4a4356'; c.fillRect(-3, -8, 6, 7);
}
function artTower(c, v, lit) {
  const cols = ['#5d86c6', '#5aa7b8', '#7a77c9', '#5c93a6'], col = cols[v % 4];
  const h = 66 + (v % 3) * 9;
  if (lit) {
    windows(c, -9.5, -h + 5, 4, Math.floor((h - 10) / 6), 5, 6, 3.6, 3.6, v + 80, true);
    glowDot(c, 0, -h - 13, 5, '#ff4040', 1);
    return;
  }
  shadow(c, 4, -1, 16, 5);
  rrect(c, -12, -h, 24, h - 1, 1.5); fs(c, vgrad(c, -h, 0, lighten(col, 0.2), darken(col, 0.25)), 1.7);
  c.fillStyle = 'rgba(255,255,255,0.16)'; poly(c, [[-11, -h + 1], [-3, -h + 1], [-11, -h + 26]]); c.fill();
  windows(c, -9.5, -h + 5, 4, Math.floor((h - 10) / 6), 5, 6, 3.6, 3.6, v + 80, false, '#27345a');
  rrect(c, -13, -h - 4, 26, 5.5, 1.5); fs(c, lighten(col, 0.45), 1.6);
  c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -h - 4); c.lineTo(0, -h - 13); c.stroke();
  circ(c, 0, -h - 13, 1.5); fs(c, '#ff4040', 0.8);
}
function artFactory(c, v, lit) {
  if (lit) { c.fillStyle = '#ffe38a'; for (let i = 0; i < 3; i++) c.fillRect(-11 + i * 8, -12, 5, 4); return; }
  shadow(c, 3, -1, 18, 5);
  // chimney
  rrect(c, 6, -44, 7, 30, 1); fs(c, '#d8d2c8', 1.5);
  c.fillStyle = '#d2503f'; c.fillRect(6.8, -40, 5.4, 4); c.fillRect(6.8, -31, 5.4, 4);
  rrect(c, -15, -20, 30, 19, 1.5); fs(c, v % 2 ? '#b8997c' : '#a7a9b3', 1.7);
  poly(c, [[-15, -20], [-15, -27], [-7, -20], [-7, -27], [1, -20], [1, -27], [9, -20]]); fs(c, '#7b6f78', 1.5);
  c.fillStyle = '#3d4c6e'; for (let i = 0; i < 3; i++) c.fillRect(-11 + i * 8, -12, 5, 4);
  c.fillStyle = '#4a4356'; c.fillRect(-2, -7, 7, 6);
}
function artRubble(c, v) {
  const r = mulberry32(v * 23 + 1);
  c.fillStyle = 'rgba(60,50,45,0.35)'; ell(c, 0, -14, 15, 9); c.fill();
  for (let i = 0; i < 9; i++) {
    const x = (r() - 0.5) * 24, y = -14 + (r() - 0.5) * 14, s = 2 + r() * 3.5;
    c.save(); c.translate(x, y); c.rotate(r() * 3);
    poly(c, [[-s, -s * 0.6], [s * 0.6, -s], [s, s * 0.5], [-s * 0.5, s * 0.8]]); fs(c, r() < 0.5 ? '#a8a29a' : '#857c74', 1);
    c.restore();
  }
}

// ---------- big landmarks (anchor: bottom-centre) ----------
function artCloud(c, x, y, s) {
  c.fillStyle = 'rgba(255,255,255,0.92)';
  for (const k of [[-18, 2, 11], [-4, -4, 15], [14, 0, 12], [28, 4, 8], [-30, 5, 7]]) { circ(c, x + k[0] * s, y + k[1] * s, k[2] * s); c.fill(); }
}
function artFuji(c) {
  shadow(c, 0, -4, 208, 20, 0.22);
  const body = () => {
    c.beginPath(); c.moveTo(-205, -4); c.bezierCurveTo(-120, -28, -62, -150, -30, -236);
    c.quadraticCurveTo(-15, -247, 0, -240); c.quadraticCurveTo(15, -249, 30, -236);
    c.bezierCurveTo(62, -150, 120, -28, 205, -4); c.quadraticCurveTo(0, 12, -205, -4); c.closePath();
  };
  const g = c.createLinearGradient(0, -240, 0, 0);
  g.addColorStop(0, '#93a5d6'); g.addColorStop(0.55, '#7385b7'); g.addColorStop(0.85, '#6c8f7c'); g.addColorStop(1, '#6aa55a');
  body(); c.fillStyle = g; c.fill();
  c.save(); body(); c.clip();
  c.fillStyle = 'rgba(30,30,90,0.2)'; poly(c, [[8, -255], [230, 10], [60, 10]]); c.fill();
  c.fillStyle = '#ffffff';
  poly(c, [[-70, -255], [70, -255], [80, -150], [64, -132], [50, -160], [34, -126], [18, -164], [2, -128], [-14, -162], [-30, -130], [-46, -158], [-62, -136], [-78, -150]]); c.fill();
  c.fillStyle = 'rgba(120,140,200,0.3)'; poly(c, [[8, -255], [80, -255], [80, -120], [50, -160], [34, -126], [18, -164]]); c.fill();
  c.strokeStyle = 'rgba(40,50,100,0.25)'; c.lineWidth = 2;
  for (const k of [-120, -70, 60, 110, 150]) { c.beginPath(); c.moveTo(k * 0.25, -120); c.quadraticCurveTo(k * 0.7, -60, k, -8); c.stroke(); }
  c.restore();
  body(); c.lineWidth = 2.6; c.strokeStyle = OUT; c.stroke();
  artCloud(c, -105, -118, 1.25); artCloud(c, 118, -92, 1.05);
}
function artVolcano(c) {
  shadow(c, 0, -4, 150, 16, 0.25);
  const body = () => {
    c.beginPath(); c.moveTo(-148, -3); c.bezierCurveTo(-90, -20, -60, -90, -36, -138);
    c.lineTo(-20, -130); c.lineTo(-4, -140); c.lineTo(14, -131); c.lineTo(34, -139);
    c.bezierCurveTo(60, -90, 92, -20, 148, -3); c.quadraticCurveTo(0, 10, -148, -3); c.closePath();
  };
  body(); c.fillStyle = vgrad(c, -140, 0, '#3f3944', '#5f5560'); c.fill();
  c.save(); body(); c.clip();
  c.fillStyle = 'rgba(0,0,0,0.22)'; poly(c, [[10, -150], [170, 10], [40, 10]]); c.fill();
  // glowing lava running down the sides
  const lava = (pts, w) => { c.lineWidth = w + 3; c.strokeStyle = '#b3260f'; smooth(c, pts, false); c.stroke(); c.lineWidth = w; c.strokeStyle = '#ff9a2e'; smooth(c, pts, false); c.stroke(); c.lineWidth = w * 0.4; c.strokeStyle = '#ffe680'; smooth(c, pts, false); c.stroke(); };
  lava([[-14, -134], [-26, -100], [-22, -70], [-44, -40], [-60, -6]], 6);
  lava([[8, -134], [16, -104], [10, -78], [30, -48], [26, -8]], 5);
  lava([[26, -136], [48, -100], [70, -60], [96, -14]], 4);
  c.restore();
  body(); c.lineWidth = 2.6; c.strokeStyle = OUT; c.stroke();
  glowDot(c, 0, -134, 44, '#ff8a1f', 0.75);
  ell(c, -1, -134, 30, 6); fs(c, '#ffb43c', 1.6);
  ell(c, -1, -134, 20, 3.4); c.fillStyle = '#fff2a8'; c.fill();
}
function artPeak(c) {
  shadow(c, 0, -4, 160, 16, 0.2);
  const peaks = [[-90, -110, 70], [70, -130, 80], [-10, -190, 95]];
  for (const [px, ph, w] of peaks) {
    poly(c, [[px - w, -3], [px - w * 0.3, ph * 0.55], [px, ph], [px + w * 0.35, ph * 0.5], [px + w, -3]]); fs(c, vgrad(c, ph, 0, '#eaf6ff', '#9fc3e8'), 2.4);
    c.fillStyle = 'rgba(70,110,180,0.35)'; poly(c, [[px, ph], [px + w * 0.35, ph * 0.5], [px + w, -3], [px + w * 0.15, -3], [px + 8, ph * 0.45]]); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.9)'; poly(c, [[px, ph], [px - w * 0.2, ph * 0.7], [px - w * 0.05, ph * 0.76], [px + w * 0.02, ph * 0.66], [px + w * 0.16, ph * 0.74]]); c.fill();
  }
  // ice crystals at the foot
  for (const [bx, h, a] of [[-40, 44, -0.2], [-26, 30, 0.25], [36, 50, 0.15], [50, 28, -0.3]]) {
    c.save(); c.translate(bx, -3); c.rotate(a);
    poly(c, [[-7, 0], [-7, -h * 0.7], [0, -h], [7, -h * 0.7], [7, 0]]); fs(c, vgrad(c, -h, 0, '#ffffff', '#7fd0f5'), 1.8);
    c.restore();
  }
}
function artTokyoTower(c) {
  shadow(c, 0, -2, 26, 7);
  c.strokeStyle = OUT; c.lineWidth = 6;
  const legs = () => { c.beginPath(); c.moveTo(-22, -2); c.quadraticCurveTo(-8, -40, -5, -78); c.lineTo(-2, -128); c.moveTo(22, -2); c.quadraticCurveTo(8, -40, 5, -78); c.lineTo(2, -128); };
  legs(); c.stroke(); c.strokeStyle = '#e9472f'; c.lineWidth = 3.4; legs(); c.stroke();
  c.strokeStyle = '#e9472f'; c.lineWidth = 1.6;
  for (let k = 0; k < 7; k++) { const y = -10 - k * 11, w = 20 - k * 2.4; c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y - 8); c.moveTo(w, y); c.lineTo(-w, y - 8); c.stroke(); }
  rrect(c, -13, -50, 26, 8, 2); fs(c, '#f4f1ea', 1.6);
  rrect(c, -8, -92, 16, 7, 2); fs(c, '#f4f1ea', 1.6);
  c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -128); c.lineTo(0, -152); c.stroke();
  c.strokeStyle = '#f4f1ea'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -128); c.lineTo(0, -152); c.stroke();
  circ(c, 0, -153, 2.2); fs(c, '#ff4040', 1);
}
function artCastle(c) {
  shadow(c, 0, -3, 60, 10);
  poly(c, [[-56, -2], [-44, -30], [44, -30], [56, -2]]); fs(c, vgrad(c, -30, 0, '#a9a8b2', '#777584'), 2);
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1;
  for (let y = -24; y < -4; y += 7) { c.beginPath(); c.moveTo(-50 + (-24 - y) * 0.3, y); c.lineTo(50 - (-24 - y) * 0.3, y); c.stroke(); }
  const tier = (y, w, h) => {
    rrect(c, -w, y - h, w * 2, h, 1); fs(c, '#f5f1e6', 1.8);
    c.fillStyle = '#3d4c6e'; for (let x = -w + 6; x < w - 6; x += 10) c.fillRect(x, y - h + 4, 4, 5);
    c.beginPath(); c.moveTo(-w - 12, y - h + 1); c.quadraticCurveTo(-w - 4, y - h - 3, -w + 4, y - h - 12); c.lineTo(w - 4, y - h - 12); c.quadraticCurveTo(w + 4, y - h - 3, w + 12, y - h + 1); c.closePath(); fs(c, '#2f6f72', 1.8);
  };
  tier(-30, 34, 18); tier(-58, 25, 15); tier(-83, 16, 13);
  circ(c, -6, -109, 2.4); fs(c, '#ffd54a', 1); circ(c, 6, -109, 2.4); fs(c, '#ffd54a', 1);
}
function artPagoda(c) {
  shadow(c, 0, -2, 30, 6);
  for (let k = 0; k < 5; k++) {
    const y = -2 - k * 19, w = 22 - k * 3;
    rrect(c, -w * 0.6, y - 12, w * 1.2, 12, 1); fs(c, '#c8503c', 1.6);
    c.beginPath(); c.moveTo(-w - 7, y - 10); c.quadraticCurveTo(-w, y - 13, -w + 5, y - 19); c.lineTo(w - 5, y - 19); c.quadraticCurveTo(w, y - 13, w + 7, y - 10); c.closePath(); fs(c, '#3c3a4c', 1.6);
  }
  c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -97); c.lineTo(0, -116); c.stroke();
  c.strokeStyle = '#ffd54a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -97); c.lineTo(0, -116); c.stroke();
}
function artTorii(c, on) {
  shadow(c, 0, -1, 28, 5);
  if (on) glowDot(c, 0, -24, 46, '#7fe9ff', 0.45);
  const red = on ? '#ff5a3c' : '#c9432f';
  rrect(c, -20, -40, 6, 39, 1.5); fs(c, red, 1.6); rrect(c, 14, -40, 6, 39, 1.5); fs(c, red, 1.6);
  rrect(c, -24, -36, 48, 5, 1.5); fs(c, red, 1.6);
  c.beginPath(); c.moveTo(-30, -46); c.quadraticCurveTo(0, -41, 30, -46); c.lineTo(28, -52); c.quadraticCurveTo(0, -47, -28, -52); c.closePath(); fs(c, '#2c2a3a', 1.6);
  rrect(c, -3, -44, 6, 9, 1); fs(c, on ? '#7fe9ff' : '#d8c27a', 1.2);
  // stone lantern
  rrect(c, 25, -9, 6, 8, 1); fs(c, '#a9a8b2', 1.3); rrect(c, 23.5, -15, 9, 6, 1.5); fs(c, on ? '#fff0a0' : '#c9c8d2', 1.3); poly(c, [[22, -15], [28, -20], [34, -15]]); fs(c, '#8a8996', 1.3);
}
function artAltar(c) {
  shadow(c, 0, -2, 18, 5);
  glowDot(c, 0, -18, 24, '#5cecec', 0.35);
  poly(c, [[-14, -2], [-11, -14], [11, -14], [14, -2]]); fs(c, '#8d8796', 1.7);
  rrect(c, -15, -22, 30, 9, 2.5); fs(c, vgrad(c, -22, -13, '#c9c5d2', '#9a95a6'), 1.7);
  c.strokeStyle = '#5cecec'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-5, -8); c.lineTo(0, -11.5); c.lineTo(5, -8); c.moveTo(0, -11.5); c.lineTo(0, -4.5); c.stroke();
  poly(c, [[-4, -22], [0, -31], [4, -22]]); fs(c, '#5cecec', 1.3);
}
function artCooling(c) {
  shadow(c, 0, -3, 52, 9);
  for (const bx of [-24, 24]) {
    c.beginPath(); c.moveTo(bx - 22, -2); c.quadraticCurveTo(bx - 9, -34, bx - 15, -66); c.lineTo(bx + 15, -66); c.quadraticCurveTo(bx + 9, -34, bx + 22, -2); c.closePath();
    fs(c, vgrad(c, -66, 0, '#f1efe9', '#b9b6ae'), 2);
    c.fillStyle = '#d2503f'; c.fillRect(bx - 13.5, -58, 27, 5);
    ell(c, bx, -66, 15, 3.5); fs(c, '#6b6a74', 1.6);
  }
}
function artLab(c) {
  shadow(c, 0, -2, 46, 8);
  rrect(c, -40, -22, 80, 21, 2); fs(c, '#dfe5ee', 1.9);
  c.beginPath(); c.arc(0, -22, 26, Math.PI, 0); c.closePath(); fs(c, vgrad(c, -48, -22, '#bff2ff', '#69b9de'), 1.9);
  c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.2;
  for (const a of [0.6, 1.1, 1.57, 2.04, 2.54]) { c.beginPath(); c.moveTo(0, -22); c.lineTo(Math.cos(a) * 26, -22 - Math.sin(a) * 26); c.stroke(); }
  c.fillStyle = '#3d4c6e'; for (let i = 0; i < 6; i++) c.fillRect(-35 + i * 12.5, -15, 7, 6);
  c.fillStyle = '#ff5a3c'; c.fillRect(-40, -8, 80, 2.5);
  c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath(); c.moveTo(30, -22); c.lineTo(30, -40); c.stroke(); circ(c, 30, -41, 2); fs(c, '#ff4040', 1);
}
function artHangar(c) {
  shadow(c, 0, -2, 50, 8);
  c.beginPath(); c.moveTo(-44, -2); c.lineTo(-44, -18); c.quadraticCurveTo(0, -52, 44, -18); c.lineTo(44, -2); c.closePath(); fs(c, vgrad(c, -40, 0, '#93a58a', '#62745e'), 2);
  c.beginPath(); c.moveTo(-28, -2); c.lineTo(-28, -17); c.quadraticCurveTo(0, -36, 28, -17); c.lineTo(28, -2); c.closePath(); fs(c, '#2f3440', 1.6);
  c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = 1; for (let x = -20; x <= 20; x += 10) { c.beginPath(); c.moveTo(x, -3); c.lineTo(x, -22); c.stroke(); }
}
function artRadar(c) {
  shadow(c, 0, -1, 14, 4);
  poly(c, [[-8, -1], [-3, -26], [3, -26], [8, -1]]); fs(c, '#8f96a6', 1.6);
  c.save(); c.translate(0, -30); c.rotate(-0.5);
  c.beginPath(); c.ellipse(0, 0, 16, 7, 0, 0, Math.PI); c.closePath(); fs(c, '#eef2f7', 1.6);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -10); c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke(); circ(c, 0, -10, 1.8); fs(c, '#ff4040', 0.8);
  c.restore();
}
function artLighthouse(c) {
  shadow(c, 0, -1, 14, 4);
  poly(c, [[-9, -1], [-6, -52], [6, -52], [9, -1]]); fs(c, '#f4f1ea', 1.8);
  c.fillStyle = '#d2503f'; poly(c, [[-8.3, -14], [-7.5, -26], [7.5, -26], [8.3, -14]]); c.fill(); poly(c, [[-6.8, -38], [-6.2, -48], [6.2, -48], [6.8, -38]]); c.fill();
  rrect(c, -8, -62, 16, 10, 2); fs(c, '#fff0a0', 1.6);
  poly(c, [[-10, -62], [0, -72], [10, -62]]); fs(c, '#d2503f', 1.6);
}
function artBuoy(c) {
  ell(c, 0, 0, 12, 4); c.fillStyle = 'rgba(255,255,255,0.4)'; c.fill();
  poly(c, [[-8, 0], [-5, -14], [5, -14], [8, 0]]); fs(c, '#e9472f', 1.6);
  c.fillStyle = '#f4f1ea'; c.fillRect(-6.2, -9, 12.4, 3.5);
  c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -14); c.lineTo(0, -24); c.stroke();
  circ(c, 0, -26, 3); fs(c, '#ffd54a', 1.3);
}
function artCage(c) {
  shadow(c, 0, -1, 22, 5);
  rrect(c, -20, -6, 40, 6, 2); fs(c, '#6b6a74', 1.6);
  c.strokeStyle = OUT; c.lineWidth = 4;
  for (let x = -16; x <= 16; x += 8) { c.beginPath(); c.moveTo(x, -6); c.lineTo(x, -38); c.stroke(); }
  c.strokeStyle = '#c9c8d2'; c.lineWidth = 2;
  for (let x = -16; x <= 16; x += 8) { c.beginPath(); c.moveTo(x, -6); c.lineTo(x, -38); c.stroke(); }
  rrect(c, -20, -42, 40, 6, 2); fs(c, '#8a8996', 1.6);
  circ(c, 0, -22, 4); fs(c, '#ffd54a', 1.4);
}
function artStall(c) {
  shadow(c, 0, -1, 26, 5);
  rrect(c, -20, -14, 40, 13, 1.5); fs(c, '#a9774a', 1.6);
  c.strokeStyle = OUT; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-19, -14); c.lineTo(-19, -34); c.moveTo(19, -14); c.lineTo(19, -34); c.stroke();
  poly(c, [[-25, -30], [-21, -42], [21, -42], [25, -30]]); fs(c, '#f4f1ea', 1.6);
  c.fillStyle = '#e9472f'; for (let i = 0; i < 4; i++) poly(c, [[-25 + i * 12.5 + 1, -30], [-21 + i * 10.5 + 1, -42], [-21 + i * 10.5 + 6, -42], [-25 + i * 12.5 + 7, -30]]), c.fill();
  poly(c, [[-25, -30], [-21, -42], [21, -42], [25, -30]]); c.lineWidth = 1.6; c.strokeStyle = OUT; c.stroke();
  rrect(c, -15, -21, 9, 7, 1); fs(c, '#d8b36a', 1.2); circ(c, 4, -17, 3.5); fs(c, '#5cecec', 1.2); circ(c, 12, -17, 3); fs(c, '#ff7a5c', 1.2);
}

// ---------- treasures and plants (both lands) ----------
// a line with a dark outline around it (pipes, cables, cactus arms)
function tube(c, path, w, col) {
  c.lineWidth = w + 2.8; c.strokeStyle = OUT; path(); c.stroke();
  c.lineWidth = w; c.strokeStyle = col; path(); c.stroke();
}
function sparkle(c, x, y, r, col) {
  c.fillStyle = col || '#ffffff';
  const q = r * 0.24;
  poly(c, [[x, y - r], [x + q, y - q], [x + r, y], [x + q, y + q], [x, y + r], [x - q, y + q], [x - r, y], [x - q, y - q]]); c.fill();
}
// yellow and black warning stripes: the mark of the Iron Legion
function hazard(c, x, y, w, h) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = '#ffd23c'; c.fillRect(x, y, w, h);
  c.fillStyle = '#2c2a3a';
  for (let k = x - h; k < x + w; k += h * 1.7) { poly(c, [[k, y + h], [k + h, y], [k + h * 1.85, y], [k + h * 0.85, y + h]]); c.fill(); }
  c.restore();
  c.strokeStyle = OUT; c.lineWidth = 1.1; c.strokeRect(x, y, w, h);
}
function artClam(c, v) {
  const r = mulberry32(v * 29 + 3), s = 0.92 + r() * 0.18, tilt = (r() - 0.5) * 0.3;
  const col = [['#ffd0b8', '#ff8266'], ['#f8d6f4', '#c98ae0'], ['#fff0c0', '#ffb347'], ['#d8f8ea', '#4fc9a4']][v % 4];
  c.save(); c.translate(0, -11);
  // ripples in the water around it
  c.fillStyle = 'rgba(255,255,255,0.2)'; ell(c, 0, 4, 17, 5.5); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.2; ell(c, 0, 4, 17, 5.5); c.stroke();
  c.rotate(tilt); c.scale(s, s);
  // the top shell, open like a fan
  const fan = [[-12.5, 0]];
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.06 + 0.88 * i / 10), R = i % 2 ? 11.4 : 14; fan.push([Math.cos(a) * R, Math.sin(a) * R * 0.98]); }
  fan.push([12.5, 0]);
  smooth(c, fan, true); fs(c, vgrad(c, -14, 0, col[0], col[1]), 1.6);
  c.strokeStyle = 'rgba(30,27,46,0.28)'; c.lineWidth = 0.9;
  for (let i = 0; i <= 10; i += 2) { const a = Math.PI * (1.06 + 0.88 * i / 10); c.beginPath(); c.moveTo(Math.cos(a) * 3, Math.sin(a) * 3); c.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5); c.stroke(); }
  // the dark inside, and the pearl
  ell(c, 0, 0.5, 11.5, 4); fs(c, '#5a2348', 1.4);
  const px = (r() - 0.5) * 6;
  glowDot(c, px, -1.5, 9, '#ffd0e8', 0.6);
  circ(c, px, -1.5, 3.9); fs(c, '#ffc4e0', 1.2);
  c.fillStyle = '#fff4fa'; circ(c, px - 0.7, -2.2, 2.6); c.fill();
  c.fillStyle = '#ffffff'; circ(c, px - 1.4, -3, 1); c.fill();
  // the bottom shell
  c.beginPath(); c.moveTo(-12.8, 0.5); c.quadraticCurveTo(-12, 9, 0, 9.6); c.quadraticCurveTo(12, 9, 12.8, 0.5); c.quadraticCurveTo(0, 5.4, -12.8, 0.5); c.closePath();
  fs(c, vgrad(c, 0, 10, col[0], col[1]), 1.6);
  c.strokeStyle = 'rgba(30,27,46,0.28)'; c.lineWidth = 0.9;
  for (const x of [-7, -3.5, 0, 3.5, 7]) { c.beginPath(); c.moveTo(x, 4.6 - Math.abs(x) * 0.25); c.lineTo(x * 1.12, 8.6 - Math.abs(x) * 0.3); c.stroke(); }
  c.restore();
}
function artGoldRock(c, v) {
  artRock(c, v + 20, '#7d6a58', '#c9b59c');
  const r = mulberry32(v * 31 + 8);
  glowDot(c, 0, -10, 17, '#ffd54a', 0.3);
  for (let k = 0; k < 2; k++) {        // veins of gold
    const x0 = -9 + k * 8 + r() * 3, y0 = -4.5 - r() * 2;
    tube(c, () => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + 3, y0 - 4); c.lineTo(x0 + 1.5, y0 - 7); c.lineTo(x0 + 5, y0 - 10); }, 1.9, '#ffd23c');
  }
  for (let k = 0; k < 3; k++) {        // nuggets
    const x = -8 + r() * 16, y = -5 - r() * 8, s = 1.9 + r() * 1.3;
    poly(c, [[x - s, y], [x - s * 0.3, y - s], [x + s, y - s * 0.4], [x + s * 0.6, y + s * 0.8], [x - s * 0.5, y + s * 0.9]]); fs(c, '#ffd23c', 1);
    c.fillStyle = '#fff6b8'; circ(c, x - s * 0.15, y - s * 0.3, s * 0.36); c.fill();
  }
  sparkle(c, 7 - r() * 12, -16 - r() * 3, 3.6);
  sparkle(c, -9 + r() * 4, -9, 2.2, '#fff6b8');
}
function artShroom(c, v) {
  const r = mulberry32(v * 37 + 11);
  const cap = [['#8f52ea', '#c9a0ff'], ['#b04fd8', '#e6a8f8'], ['#6f62f0', '#b3acff'], ['#c452c0', '#f4aee8']][v % 4];
  shadow(c, 0, -2, 13, 4);
  glowDot(c, 0, -13, 21, '#b98cff', 0.42);
  const list = [[-8, 10 + r() * 3, 6.4], [8, 12 + r() * 4, 7], [0, 19 + r() * 5, 9.6]];      // x, height, cap size
  for (const [x, h, cr] of list) {
    const tx = x + (r() - 0.5) * 3;
    taper(c, [[x, -2], [(x + tx) / 2, -h * 0.5], [tx, -h]], 4.6, 3.2); fs(c, '#f6eedc', 1.3);
    c.beginPath(); c.moveTo(tx - cr, -h + 1); c.bezierCurveTo(tx - cr, -h - cr * 1.3, tx + cr, -h - cr * 1.3, tx + cr, -h + 1);
    c.quadraticCurveTo(tx, -h + 3.4, tx - cr, -h + 1); c.closePath();
    fs(c, vgrad(c, -h - cr, -h + 2, cap[1], cap[0]), 1.5);
    c.fillStyle = '#fff8dc';
    circ(c, tx - cr * 0.42, -h - cr * 0.4, cr * 0.2); c.fill();
    circ(c, tx + cr * 0.38, -h - cr * 0.28, cr * 0.16); c.fill();
    circ(c, tx + cr * 0.04, -h - cr * 0.7, cr * 0.15); c.fill();
  }
}
function artPalm(c, v) {
  const r = mulberry32(v * 41 + 5), lean = (r() - 0.5) * 12, h = 30 + r() * 6;
  const green = ['#3fae5a', '#58c46a', '#35a070', '#6ccb52'][v % 4];
  shadow(c, 1, -3, 13, 4.5);
  taper(c, [[0, -2], [lean * 0.25, -h * 0.35], [lean * 0.68, -h * 0.72], [lean, -h]], 5.8, 3.6); fs(c, '#b98a55', 1.5);
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 0.9;
  for (let k = 1; k < 6; k++) { const t = k / 6, x = lean * Math.pow(t, 1.3), y = -2 - (h - 2) * t; c.beginPath(); c.moveTo(x - 2.3, y); c.lineTo(x + 2.3, y - 0.9); c.stroke(); }
  // leaves: the ones at the back first
  const P = Math.PI, fronds = [[1.5 * P - 0.3, 14], [1.5 * P + 0.35, 14], [1.16 * P, 16], [1.84 * P, 16], [0.94 * P, 15], [0.06 * P, 15]];
  fronds.forEach(([a, L0], i) => {
    const L = L0 + r() * 3, dx = Math.cos(a), dy = Math.sin(a);
    const pts = [[lean, -h], [lean + dx * L * 0.5, -h + dy * L * 0.5 - 3.5], [lean + dx * L, -h + dy * L + 3.5]];
    taper(c, pts, 6.6, 1); fs(c, i < 2 ? darken(green, 0.12) : green, 1.4);
    c.strokeStyle = 'rgba(255,255,255,0.32)'; c.lineWidth = 0.9; smooth(c, pts, false); c.stroke();
  });
  for (const [ox, oy] of [[-2.2, 1.6], [2.2, 2], [0, 3.4]]) { circ(c, lean + ox, -h + oy, 2.3); fs(c, '#7a4a2a', 1.1); }
}
function artVineTree(c, v) {
  const r = mulberry32(v * 43 + 2), s = 0.95 + r() * 0.14;
  const leaf = ['#1f8a4c', '#268f42', '#1b7f58', '#2f9a3e'][v % 4], light = ['#4fc06a', '#5cc85a', '#45b87a', '#6ad058'][v % 4];
  shadow(c, 1, -3, 16 * s, 5.5);
  // a thick trunk with roots
  c.beginPath(); c.moveTo(-8.5, -2); c.quadraticCurveTo(-4, -6, -4.2, -20); c.lineTo(4.2, -20); c.quadraticCurveTo(4, -6, 8.5, -2);
  c.quadraticCurveTo(3.5, -4.5, 0, -2.6); c.quadraticCurveTo(-3.5, -4.5, -8.5, -2); c.closePath(); fs(c, '#6a4a30', 1.5);
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-1.2, -5.5); c.lineTo(-1.6, -18); c.moveTo(2, -7); c.lineTo(1.6, -16); c.stroke();
  const cs = [[-10 * s, -23 * s, 10 * s], [10 * s, -24 * s, 10 * s], [0, -33 * s, 12.5 * s], [-3 * s, -21 * s, 9 * s], [5 * s, -20 * s, 8.5 * s]];
  cluster(c, cs, leaf, 1.5);
  c.fillStyle = light;
  for (let i = 0; i < 3; i++) { circ(c, cs[i][0] - 2.5, cs[i][1] - 3.5, cs[i][2] * 0.52); c.fill(); }
  c.fillStyle = 'rgba(10,40,30,0.2)';
  for (let i = 0; i < 2; i++) { circ(c, cs[i][0] + 2, cs[i][1] + 4, cs[i][2] * 0.5); c.fill(); }
  // hanging vines
  for (let k = 0; k < 5; k++) {
    const x = (-16 + k * 8 + (r() - 0.5) * 3) * s, y0 = -17 * s, len = 7 + r() * 8, sway = (r() - 0.5) * 4;
    tube(c, () => { c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + sway, y0 + len * 0.5, x - sway * 0.4, y0 + len); }, 1.3, '#4fe07a');
    for (let j = 1; j <= 2; j++) { ell(c, x + (j % 2 ? 1.8 : -1.8), y0 + len * j / 2.4, 2, 1.1, j % 2 ? 0.6 : -0.6); fs(c, '#4fe07a', 0.8); }
  }
  // bright jungle flowers
  const fl = ['#ff5aa0', '#ffd23c', '#ff7a3c', '#f06aff'];
  for (let k = 0; k < 3; k++) {
    const q = cs[k], x = q[0] + (r() - 0.5) * q[2], y = q[1] + (r() - 0.5) * q[2];
    circ(c, x, y, 2.5); fs(c, fl[(v + k) % 4], 0.9); c.fillStyle = '#fff6b8'; circ(c, x, y, 0.9); c.fill();
  }
}
function artCactus(c, v) {
  const r = mulberry32(v * 47 + 6), h = 25 + r() * 8, g0 = '#63c476', g1 = '#3a9a55';
  shadow(c, 1, -2, 11, 4);
  const arm = (side, y, len, up) => tube(c, () => { c.beginPath(); c.moveTo(side * 2, y); c.quadraticCurveTo(side * len, y, side * len, y - up); }, 4.6, g1);
  arm(-1, -h * 0.42 - r() * 3, 9 + r() * 2, 8 + r() * 4);
  if (v % 4 !== 3) arm(1, -h * 0.58 - r() * 3, 9 + r() * 2, 7 + r() * 4);
  rrect(c, -4.8, -h, 9.6, h - 1.5, 4.8); fs(c, vgrad(c, -h, 0, g0, g1), 1.6);
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 0.9;
  for (const x of [-1.8, 1.4]) { c.beginPath(); c.moveTo(x, -h + 4); c.lineTo(x, -4); c.stroke(); }
  c.fillStyle = '#f6ffe8';
  for (let k = 0; k < 6; k++) { circ(c, (k % 2 ? 3.4 : -3.6), -5 - k * (h - 9) / 6, 0.6); c.fill(); }
  // a flower on top
  const fc = v % 2 ? '#ff6aa8' : '#ffd23c';
  for (const [ox, oy] of [[-2, 0], [2, 0], [0, -1.8]]) { circ(c, ox, -h - 0.6 + oy, 1.9); fs(c, fc, 0.8); }
  c.fillStyle = '#fff6b8'; circ(c, 0, -h - 0.9, 1); c.fill();
}
function artBones(c, v) {
  const r = mulberry32(v * 53 + 4), bone = '#f6eed8', shade = '#cdbf9c';
  c.fillStyle = 'rgba(110,80,30,0.22)'; ell(c, 1, -3, 18, 5.5); c.fill();
  if (v % 2 === 0) {            // a row of ribs sticking out of the sand
    for (let k = 0; k < 3; k++) { circ(c, -9 + k * 8, -4, 2.6); fs(c, shade, 1.1); }
    for (let k = 0; k < 4; k++) {
      const x = -13 + k * 8, h = 12 + (k === 1 || k === 2 ? 6 : 0) + r() * 3;
      taper(c, [[x, -2], [x - 1.2, -h * 0.6], [x + 2.5, -h], [x + 7, -h + 2.5]], 3.8, 1.5); fs(c, bone, 1.3);
    }
  } else {                      // a horned skull
    c.save(); c.rotate((r() - 0.5) * 0.24);
    taper(c, [[-6, -14], [-12, -20], [-11, -27]], 4.6, 0.8); fs(c, bone, 1.3);
    taper(c, [[6, -14], [12, -19], [12.5, -26]], 4.6, 0.8); fs(c, bone, 1.3);
    smooth(c, [[-9.5, -3], [-11, -11], [-5.5, -17.5], [5.5, -17.5], [11, -11], [9.5, -3], [0, -1.2]], true); fs(c, vgrad(c, -17, -2, bone, shade), 1.5);
    c.fillStyle = '#3a3246'; ell(c, -4.6, -10.5, 2.7, 3.1); c.fill(); ell(c, 4.6, -10.5, 2.7, 3.1); c.fill();
    poly(c, [[-1.3, -6.4], [1.3, -6.4], [0, -4.2]]); c.fill();
    c.strokeStyle = 'rgba(30,27,46,0.4)'; c.lineWidth = 0.8; c.beginPath();
    for (const x of [-4, -1.4, 1.4, 4]) { c.moveTo(x, -3.6); c.lineTo(x, -1.6); }
    c.stroke();
    c.restore();
  }
  c.fillStyle = 'rgba(240,222,164,0.92)'; ell(c, 0, -1.4, 15, 2.4); c.fill();      // sand drifted over the bottom
}
function artRuin(c, v) {
  const r = mulberry32(v * 59 + 9), h = 24 + r() * 12;
  shadow(c, 1, -2, 13, 4.5);
  if (v % 2) { poly(c, [[9, -1.5], [10, -6.5], [15, -7.5], [16.5, -2]]); fs(c, '#a9a292', 1.2); }     // a fallen block
  rrect(c, -10, -7, 20, 6, 1.2); fs(c, '#8d8676', 1.5);
  const top = [[-6.5, -h + 3 + r() * 3], [-3.5, -h - r() * 2], [-0.5, -h + 2.5 + r() * 2], [2.5, -h - 1 - r() * 3], [6.5, -h + 2 + r() * 3]];
  poly(c, [[-6.5, -7]].concat(top, [[6.5, -7]])); fs(c, vgrad(c, -h, -7, '#ded7c6', '#a9a292'), 1.6);
  c.strokeStyle = 'rgba(30,27,46,0.2)'; c.lineWidth = 0.9; c.beginPath();
  for (const x of [-3.3, 0, 3.3]) { c.moveTo(x, -8); c.lineTo(x, -h + 6); }
  for (let y = -15; y > -h + 7; y -= 8) { c.moveTo(-6.5, y); c.lineTo(6.5, y); }
  c.stroke();
  // a carved sign that still glows a little
  const gy = -7 - (h - 7) * 0.5;
  rrect(c, -4, gy - 4.6, 8, 9.2, 1.2); fs(c, '#6f6a5e', 1);
  c.strokeStyle = '#ffd86a'; c.lineWidth = 1.2; c.beginPath();
  if (v % 2) { c.moveTo(-2.4, gy + 3); c.lineTo(0, gy - 3); c.lineTo(2.4, gy + 3); c.moveTo(-1.4, gy + 0.8); c.lineTo(1.4, gy + 0.8); }
  else { c.arc(0, gy - 0.6, 2.2, 0, TAU); c.moveTo(0, gy + 1.6); c.lineTo(0, gy + 3.4); }
  c.stroke();
  // moss
  c.fillStyle = '#5fb24c';
  for (const [x, y, s] of [[-8, -7, 2.6], [-5, -6.4, 2], [7, -7, 2.2], [-5.5, -h * 0.72, 1.8], [5.6, -h * 0.5, 1.6]]) { circ(c, x, y, s); c.fill(); }
  c.fillStyle = '#86d466'; circ(c, -8.4, -7.8, 1.2); c.fill(); circ(c, 6.6, -7.6, 1); c.fill();
}

// ---------- Iron Legion buildings (the robot army) ----------
function artBarrack(c, v, lit) {
  const eye = v % 2 ? '#5cf0ff' : '#ff5a4a', ax = v & 2 ? 7 : -7;
  if (lit) {
    glowDot(c, 0, -11.8, 11, eye, 0.55);
    c.fillStyle = eye; rrect(c, -6.6, -13.4, 13.2, 3.2, 1.5); c.fill();
    glowDot(c, ax, -31, 4.5, '#ff4040', 1);
    return;
  }
  shadow(c, 2, -1.5, 16, 4.5);
  c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.moveTo(ax, -18); c.lineTo(ax, -30); c.stroke();
  circ(c, ax, -31, 1.7); fs(c, '#ff4040', 0.9);
  c.beginPath(); c.moveTo(-14, -1.5); c.lineTo(-14, -9); c.bezierCurveTo(-14, -27, 14, -27, 14, -9); c.lineTo(14, -1.5); c.closePath();
  fs(c, vgrad(c, -24, 0, '#c9d0dd', '#6f768c'), 1.6);
  c.strokeStyle = 'rgba(30,27,46,0.22)'; c.lineWidth = 0.9; c.beginPath();
  c.moveTo(-6.5, -21); c.quadraticCurveTo(-9, -15, -9, -7); c.moveTo(6.5, -21); c.quadraticCurveTo(9, -15, 9, -7); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.32)'; ell(c, -6, -18.6, 3.6, 1.7, -0.6); c.fill();
  hazard(c, -14, -6.6, 28, 4);
  rrect(c, -8, -14.6, 16, 5.6, 2.4); fs(c, '#232033', 1.3);
  c.fillStyle = eye; rrect(c, -6.6, -13.4, 13.2, 3.2, 1.5); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(-5, -13, 3.4, 1);
  c.fillStyle = '#3a3650'; for (const x of [-11.5, 11.5]) { circ(c, x, -9.6, 0.9); c.fill(); }
}
function artBunker(c, v, lit) {
  const h = 22 + (v % 2) * 6, tx = v & 2 ? 5 : -5, eye = '#ff5a4a';
  const slits = () => { for (let i = 0; i < 3; i++) c.fillRect(-9.6 + i * 7, -h + 6, 5.2, 2.4); };
  if (lit) {
    glowDot(c, 0, -h + 7, 15, eye, 0.4);
    c.fillStyle = '#ff8a6a'; slits();
    glowDot(c, tx, -h - 6.2, 4.5, '#5cf0ff', 0.95);
    return;
  }
  shadow(c, 3, -1, 18, 5);
  poly(c, [[-16, -1], [-13.5, -h], [13.5, -h], [16, -1]]); fs(c, vgrad(c, -h, 0, '#b3bbcb', '#5f6680'), 1.7);
  c.fillStyle = 'rgba(255,255,255,0.14)'; poly(c, [[-13.1, -h + 0.8], [-4, -h + 0.8], [-6.5, -9], [-15, -9]]); c.fill();
  c.fillStyle = 'rgba(20,20,50,0.14)'; poly(c, [[6, -h + 0.8], [13.1, -h + 0.8], [15, -9], [8, -9]]); c.fill();
  // a little gun turret on the roof
  rrect(c, v & 2 ? tx + 3 : tx - 10, -h - 8, 7, 2.2, 1); fs(c, '#3a3650', 1.1);
  c.beginPath(); c.arc(tx, -h - 3.2, 5.2, Math.PI, 0); c.closePath(); fs(c, '#8b93a6', 1.4);
  circ(c, tx, -h - 6.2, 1.3); fs(c, '#5cf0ff', 0.7);
  rrect(c, -15, -h - 3.5, 30, 5, 1.5); fs(c, '#7d859a', 1.6);
  rrect(c, -11.4, -h + 4.6, 22.8, 5.2, 1.6); fs(c, '#232033', 1.2);
  c.fillStyle = eye; slits();
  hazard(c, -15.3, -8.4, 30.6, 3.6);
  c.fillStyle = '#3a3650'; for (const x of [-11, -4, 4, 11]) { circ(c, x, -2.8, 0.9); c.fill(); }
  if (h > 24) { c.strokeStyle = 'rgba(30,27,46,0.25)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-14.4, -13.5); c.lineTo(14.4, -13.5); c.stroke(); }
}
function artPylon(c, v, lit) {
  const h = 66 + (v % 3) * 9, orb = v % 2 ? '#ffe14a' : '#5cf0ff';
  const W = y => lerp(8, 2.5, (-12 - y) / (h - 12));          // how wide the mast is at height y
  if (lit) {
    glowDot(c, 0, -h - 6, 17, orb, 0.95);
    c.fillStyle = '#ffffff'; circ(c, 0, -h - 6, 3.2); c.fill();
    c.fillStyle = orb; for (const t of [0.3, 0.55, 0.8]) c.fillRect(-1.3, lerp(-12, -h, t) - 1, 2.6, 2);
    c.fillStyle = '#ff7a6a'; c.fillRect(-6, -9.4, 3, 2); c.fillRect(3, -9.4, 3, 2);
    return;
  }
  shadow(c, 4, -1, 15, 5);
  rrect(c, -11, -12, 22, 11, 1.5); fs(c, vgrad(c, -12, 0, '#b3bbcb', '#5f6680'), 1.7);
  hazard(c, -11, -5.6, 22, 3.4);
  c.fillStyle = '#ff5a4a'; c.fillRect(-6, -9.4, 3, 2); c.fillRect(3, -9.4, 3, 2);
  // the mast: two legs with cross braces
  c.strokeStyle = '#59607a'; c.lineWidth = 1.2; c.beginPath();
  for (let y = -12; y > -h + 9; y -= 10) { c.moveTo(-W(y), y); c.lineTo(W(y - 10), y - 10); c.moveTo(W(y), y); c.lineTo(-W(y - 10), y - 10); }
  c.stroke();
  tube(c, () => { c.beginPath(); c.moveTo(-8, -12); c.lineTo(-2.5, -h); c.moveTo(8, -12); c.lineTo(2.5, -h); }, 2.2, '#9aa2b6');
  for (const t of [0.3, 0.55, 0.8]) { const y = lerp(-12, -h, t), w = W(y) + 3.4; rrect(c, -w, y - 1.7, w * 2, 3.4, 1.7); fs(c, '#e0a53e', 1.2); }
  poly(c, [[-5.6, -h - 1.5], [-3, -h + 3], [3, -h + 3], [5.6, -h - 1.5]]); fs(c, '#59607a', 1.4);
  glowDot(c, 0, -h - 6, 12, orb, 0.5);
  circ(c, 0, -h - 6, 5.2); fs(c, orb, 1.5);
  c.fillStyle = 'rgba(255,255,255,0.85)'; circ(c, -1.6, -h - 7.6, 1.7); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 0.9; c.beginPath();
  c.moveTo(4.6, -h - 8); c.lineTo(8, -h - 11); c.lineTo(7.4, -h - 7.4); c.lineTo(11, -h - 9.4);
  c.moveTo(-4.8, -h - 4.4); c.lineTo(-8.4, -h - 2.4); c.lineTo(-7.6, -h - 5.6); c.lineTo(-11, -h - 4);
  c.stroke();
}
function artReactor(c, v, lit) {
  const core = ['#5cf0ff', '#8dff6a', '#ffb43c', '#ff6ad0'][v % 4];
  if (lit) {
    glowDot(c, -1, -17, 18, core, 0.9);
    c.fillStyle = '#ffffff'; circ(c, -1, -17, 3.4); c.fill();
    glowDot(c, 11.5, -41, 4.5, '#ff4040', 1);
    return;
  }
  shadow(c, 3, -1, 20, 5.5);
  rrect(c, 9, -40, 5, 15, 1); fs(c, '#59607a', 1.4);                 // vent stack
  circ(c, 11.5, -41, 1.6); fs(c, '#ff4040', 0.8);
  rrect(c, 11, -24, 8.5, 23, 3.5); fs(c, vgrad(c, -24, 0, '#9aa2b6', '#59607a'), 1.5);   // side tank
  c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(13, -21, 1.6, 16);
  rrect(c, -15, -30, 28, 29, 5); fs(c, vgrad(c, -30, 0, '#c3cad8', '#5f6680'), 1.7);
  c.beginPath(); c.moveTo(-13, -29.5); c.quadraticCurveTo(-1, -42, 11, -29.5); c.closePath(); fs(c, '#8b93a6', 1.6);
  c.fillStyle = 'rgba(255,255,255,0.3)'; ell(c, -5, -33.6, 3.4, 1.3, -0.35); c.fill();
  hazard(c, -15, -8, 28, 3.6);
  // the glowing core window
  circ(c, -1, -17, 8.2); fs(c, '#232033', 1.6);
  glowDot(c, -1, -17, 9, core, 0.6);
  circ(c, -1, -17, 5.6); fs(c, core, 1.2);
  c.fillStyle = 'rgba(255,255,255,0.8)'; circ(c, -2.7, -18.8, 1.9); c.fill();
  c.fillStyle = '#8b93a6'; for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + 0.5; circ(c, -1 + Math.cos(a) * 7, -17 + Math.sin(a) * 7, 0.8); c.fill(); }
  tube(c, () => { c.beginPath(); c.moveTo(-15, -23); c.quadraticCurveTo(-21, -23, -21, -15); c.lineTo(-21, -2.5); }, 2.4, '#e0a53e');
}

// ---------- Titan Isles landmarks ----------
// The Citadel Core: the giant machine that runs the whole robot army
function artCore(c, broken) {
  shadow(c, 0, -3, 56, 10, 0.3);
  const cable = (pts, w) => tube(c, () => smooth(c, pts, false), w, '#3a3650');
  cable([[-30, -40], [-48, -34], [-50, -14], [-58, -4]], 3.4);
  cable([[30, -44], [47, -36], [52, -16], [60, -5]], 3.4);
  cable([[-26, -24], [-40, -14], [-44, -3]], 2.6);
  cable([[26, -26], [40, -15], [43, -3]], 2.6);
  // side towers with power orbs
  for (const sx of [-1, 1]) {
    const dead = broken && sx > 0;
    const top = dead ? -40 : -62;
    if (dead) poly(c, [[34, -12], [35, -36], [38, -42], [41, -35], [44, -44], [47, -12]]);
    else poly(c, [[sx * 34, -12], [sx * 36, top], [sx * 44, top], [sx * 47, -12]]);
    fs(c, vgrad(c, -62, -12, '#9aa2b6', '#4a5068'), 1.9);
    c.fillStyle = '#e0a53e'; c.fillRect(sx > 0 ? 35.5 : -45.5, -30, 10, 3); if (!dead) c.fillRect(sx > 0 ? 36 : -44.6, -48, 8.6, 3);
    if (!dead) {
      const oc = broken ? '#59607a' : '#5cf0ff';
      if (!broken) glowDot(c, sx * 40, -68, 13, oc, 0.6);
      circ(c, sx * 40, -68, 5.6); fs(c, oc, 1.6);
      if (!broken) { c.fillStyle = 'rgba(255,255,255,0.8)'; circ(c, sx * 40 - 1.6, -69.8, 1.8); c.fill(); }
    }
  }
  // base
  poly(c, [[-50, -2], [-46, -16], [46, -16], [50, -2]]); fs(c, vgrad(c, -16, 0, '#7d859a', '#4a5068'), 2);
  hazard(c, -44, -11.6, 88, 5.6);
  // main hull
  const hull = broken
    ? [[-32, -14], [-36, -44], [-30, -74], [-21, -66], [-12, -83], [-3, -71], [7, -87], [17, -73], [27, -80], [36, -44], [32, -14]]
    : [[-32, -14], [-36, -44], [-28, -84], [-16, -100], [16, -100], [28, -84], [36, -44], [32, -14]];
  poly(c, hull); fs(c, vgrad(c, -100, -14, broken ? '#8d93a2' : '#b3bbcb', '#555c76'), 2.2);
  c.save(); poly(c, hull); c.clip();
  c.fillStyle = 'rgba(255,255,255,0.13)'; poly(c, [[-40, -10], [-40, -104], [-12, -104], [-23, -80], [-28, -44], [-25, -10]]); c.fill();
  c.fillStyle = 'rgba(15,15,45,0.2)'; poly(c, [[40, -10], [40, -104], [14, -104], [23, -80], [28, -44], [25, -10]]); c.fill();
  if (broken) { c.fillStyle = 'rgba(20,16,28,0.4)'; for (const [x, y, r] of [[-14, -70, 11], [10, -74, 12], [22, -50, 8], [-24, -40, 7]]) { circ(c, x, y, r); c.fill(); } }
  c.restore();
  for (let i = 0; i < 5; i++) { rrect(c, -20.5 + i * 8.6, -31, 6.4, 10, 1.6); fs(c, '#232033', 1.1); }      // vents
  c.fillStyle = '#3a3650'; for (const [x, y] of [[-30, -20], [30, -20], [-32, -44], [32, -44], [-26, -78], [26, -78]]) { if (broken && y < -70) continue; circ(c, x, y, 1.3); c.fill(); }
  // the great eye
  circ(c, 0, -56, 19); fs(c, '#232033', 2.2);
  c.strokeStyle = '#6f768c'; c.lineWidth = 2; circ(c, 0, -56, 16); c.stroke();
  if (!broken) {
    glowDot(c, 0, -56, 32, '#ff3b3b', 0.5);
    const g = c.createRadialGradient(0, -56, 1, 0, -56, 14);
    g.addColorStop(0, '#fff0c0'); g.addColorStop(0.35, '#ff8a3c'); g.addColorStop(1, '#e01f1f');
    circ(c, 0, -56, 14); fs(c, g, 1.4);
    ell(c, 0, -56, 3.2, 9.5); c.fillStyle = '#3a0a14'; c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; circ(c, -5.5, -62, 3); c.fill();
    // angry armoured brows
    poly(c, [[-28, -80], [-3, -69], [-3, -76], [-24, -89]]); fs(c, '#3a3650', 1.8);
    poly(c, [[28, -80], [3, -69], [3, -76], [24, -89]]); fs(c, '#3a3650', 1.8);
    // horns and antenna
    taper(c, [[-13, -99], [-21, -110], [-18, -121]], 7, 1.2); fs(c, '#59607a', 1.7);
    taper(c, [[13, -99], [21, -110], [18, -121]], 7, 1.2); fs(c, '#59607a', 1.7);
    c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -100); c.lineTo(0, -120); c.stroke();
    glowDot(c, 0, -122, 7, '#ff4040', 0.7); circ(c, 0, -122, 2.6); fs(c, '#ff4040', 1.2);
  } else {
    circ(c, 0, -56, 14); fs(c, '#3a3246', 1.4);
    c.strokeStyle = '#8d93a2'; c.lineWidth = 1.3; c.beginPath();
    c.moveTo(-2, -58); c.lineTo(-9, -66); c.lineTo(-7, -60); c.lineTo(-13, -57);
    c.moveTo(-2, -58); c.lineTo(6, -63); c.lineTo(5, -56); c.lineTo(12, -52);
    c.moveTo(-2, -58); c.lineTo(-3, -49); c.lineTo(2, -46);
    c.stroke();
    // rubble, sparks and smoke
    for (const [x, y, s, a] of [[-44, -5, 5, 0.4], [41, -4, 6, -0.3], [-20, -3, 4, 1.1], [24, -2.5, 3.6, 0.2], [52, -3, 3.4, 0.8]]) {
      c.save(); c.translate(x, y); c.rotate(a); poly(c, [[-s, -s * 0.6], [s * 0.6, -s], [s, s * 0.5], [-s * 0.5, s * 0.8]]); fs(c, '#7d859a', 1.2); c.restore();
    }
    sparkle(c, -18, -72, 4, '#ffe14a'); sparkle(c, 21, -77, 3.2, '#ffe14a'); sparkle(c, 39, -46, 3, '#5cf0ff');
    for (const [x, y, r, a] of [[-6, -90, 9, 0.5], [7, -102, 11, 0.4], [-7, -114, 8.5, 0.3], [40, -52, 6, 0.4], [43, -62, 5, 0.28]]) { c.fillStyle = 'rgba(70,66,84,' + a + ')'; circ(c, x, y, r); c.fill(); }
  }
}
// The bones of a titan from long ago, half buried in the desert
function artSkeleton(c) {
  const bone = '#f6eed8', shade = '#cdbf9c';
  shadow(c, 0, -5, 98, 11, 0.16);
  const spine = x => -15 - Math.sin(clamp((x + 44) / 140, 0, 1) * Math.PI) * 10 + clamp((x + 44) / 140, 0, 1) * 9;
  // ribs
  for (let k = 0; k < 7; k++) {
    const x = -32 + k * 13, y = spine(x), H = 40 - Math.abs(k - 2.5) * 5.5;
    taper(c, [[x, y], [x - 6, y - H * 0.55], [x + 1, y - H], [x + 9, y - H + 6]], 5.4, 2); fs(c, k % 2 ? bone : '#ebe1c8', 1.6);
  }
  // backbone and tail
  for (let k = 0; k < 18; k++) { const t = k / 17, x = -44 + t * 140, r = lerp(5.6, 1.8, t); circ(c, x, spine(x), r); fs(c, k % 2 ? bone : shade, 1.4); }
  // loose leg bones
  taper(c, [[30, -9], [42, -5], [56, -6]], 4.4, 3.4); fs(c, bone, 1.4); circ(c, 57, -6, 2.8); fs(c, bone, 1.3); circ(c, 29, -9.5, 2.8); fs(c, bone, 1.3);
  // skull with horns
  taper(c, [[-60, -40], [-49, -56], [-36, -61]], 9, 1.4); fs(c, bone, 1.7);
  taper(c, [[-74, -43], [-68, -60], [-57, -69]], 8, 1.4); fs(c, bone, 1.7);
  taper(c, [[-50, -9], [-74, -3.5], [-97, -6]], 7, 3.4); fs(c, shade, 1.6);                     // jaw
  smooth(c, [[-99, -9], [-101, -22], [-89, -38], [-68, -45], [-50, -37], [-43, -21], [-50, -9], [-72, -7]], true);
  fs(c, vgrad(c, -45, -7, bone, shade), 2);
  c.fillStyle = '#3a3246'; ell(c, -68, -27, 7.5, 8.5, 0.2); c.fill(); ell(c, -93, -21, 2.2, 3, 0.3); c.fill();
  c.strokeStyle = 'rgba(30,27,46,0.35)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-82, -38); c.lineTo(-79, -31); c.lineTo(-84, -27); c.moveTo(-55, -30); c.lineTo(-52, -22); c.stroke();
  for (let k = 0; k < 6; k++) { const x = -95 + k * 6.5; poly(c, [[x - 2.4, -9.5], [x + 2.4, -9.5], [x, -3.5]]); fs(c, '#ffffff', 1.1); }
  // sand drifted over the bottom
  c.fillStyle = 'rgba(240,222,164,0.9)'; ell(c, -4, -1.5, 100, 4.2); c.fill();
}

// Build every sprite. Called once when the game starts.
function buildObjectSprites() {
  for (let v = 0; v < 4; v++) {
    const greens = [['#3f9d47', '#63c067'], ['#4aa84a', '#72cc6a'], ['#35904a', '#58b468'], ['#52a83e', '#7fcf5e']][v];
    defSprite('tree' + v, 44, 52, 22, 50, c => artTree(c, v, greens[0], greens[1], '#7a5230'));
    defSprite('sakura' + v, 44, 52, 22, 50, c => artTree(c, v + 10, v % 2 ? '#f3a2c2' : '#f7b4cf', '#fddbe8', '#6a4038'));
    defSprite('pine' + v, 36, 50, 18, 48, c => artPine(c, v));
    defSprite('bamboo' + v, 36, 54, 18, 52, c => artBamboo(c, v));
    defSprite('rock' + v, 40, 30, 20, 27, c => artRock(c, v, '#787f8c', '#b4bcc8'));
    defSprite('crystal' + v, 52, 52, 26, 44, c => artCrystal(c, v, '#1fb6c9', '#5cecec', '#d8ffff'));
    defSprite('firecrystal' + v, 52, 52, 26, 44, c => artCrystal(c, v + 4, '#e0491e', '#ff9a3c', '#fff0b0'));
    defSprite('mountain' + v, 54, 62, 27, 58, c => artMountain(c, v, false));
    defSprite('mountain_snow' + v, 54, 62, 27, 58, c => artMountain(c, v, true));
    defSprite('wall' + v, 40, 46, 20, 44, c => artWall(c, v));
    defSprite('rubble' + v, 36, 28, 18, 26, c => artRubble(c, v));
    defSprite('house' + v, 40, 40, 20, 36, c => artHouse(c, v, false));
    defSprite('house_lit' + v, 40, 40, 20, 36, c => artHouse(c, v, true));
    defSprite('factory' + v, 44, 56, 22, 52, c => artFactory(c, v, false));
    defSprite('factory_lit' + v, 44, 56, 22, 52, c => artFactory(c, v, true));
    defSprite('tower' + v, 44, 112, 22, 106, c => artTower(c, v, false));
    defSprite('tower_lit' + v, 44, 112, 22, 106, c => artTower(c, v, true));
    defSprite('clam' + v, 40, 36, 20, 30, c => artClam(c, v));
    defSprite('goldrock' + v, 40, 32, 20, 29, c => artGoldRock(c, v));
    defSprite('shroom' + v, 40, 44, 20, 40, c => artShroom(c, v));
    defSprite('palm' + v, 60, 62, 30, 59, c => artPalm(c, v));
    defSprite('vinetree' + v, 50, 56, 25, 53, c => artVineTree(c, v));
    defSprite('cactus' + v, 36, 46, 18, 43, c => artCactus(c, v));
    defSprite('bones' + v, 44, 36, 22, 32, c => artBones(c, v));
    defSprite('sunstone' + v, 52, 52, 26, 44, c => { artCrystal(c, v + 8, '#e08a12', '#ffcf3a', '#fffbd0'); sparkle(c, v % 2 ? 9 : -9, -24 - v, 3.4); });
    defSprite('ruin' + v, 36, 48, 18, 44, c => artRuin(c, v));
    defSprite('barrack' + v, 40, 40, 20, 36, c => artBarrack(c, v, false));
    defSprite('barrack_lit' + v, 40, 40, 20, 36, c => artBarrack(c, v, true));
    defSprite('bunker' + v, 44, 48, 22, 44, c => artBunker(c, v, false));
    defSprite('bunker_lit' + v, 44, 48, 22, 44, c => artBunker(c, v, true));
    defSprite('pylon' + v, 44, 112, 22, 106, c => artPylon(c, v, false));
    defSprite('pylon_lit' + v, 44, 112, 22, 106, c => artPylon(c, v, true));
    defSprite('reactor' + v, 48, 56, 24, 52, c => artReactor(c, v, false));
    defSprite('reactor_lit' + v, 48, 56, 24, 52, c => artReactor(c, v, true));
  }
  for (let v = 0; v < 6; v++) {
    defSprite('building' + v, 44, 70, 22, 64, c => artBuilding(c, v, false));
    defSprite('building_lit' + v, 44, 70, 22, 64, c => artBuilding(c, v, true));
  }
  defSprite('fuji', 440, 290, 220, 272, artFuji);
  defSprite('volcano', 320, 190, 160, 176, artVolcano);
  defSprite('peak', 340, 220, 170, 204, artPeak);
  defSprite('tower', 60, 170, 30, 162, artTokyoTower);
  defSprite('castle', 130, 130, 65, 120, artCastle);
  defSprite('pagoda', 70, 130, 35, 122, artPagoda);
  defSprite('torii', 80, 66, 36, 58, c => artTorii(c, false));
  defSprite('torii_on', 110, 96, 55, 76, c => artTorii(c, true));
  defSprite('altar', 60, 60, 30, 46, artAltar);
  defSprite('cooling', 120, 84, 60, 76, artCooling);
  defSprite('lab', 100, 64, 50, 56, artLab);
  defSprite('hangar', 110, 56, 55, 50, artHangar);
  defSprite('radar', 50, 56, 25, 50, artRadar);
  defSprite('lighthouse', 34, 84, 17, 78, artLighthouse);
  defSprite('buoy', 30, 40, 15, 32, artBuoy);
  defSprite('cage', 50, 52, 25, 46, artCage);
  defSprite('stall', 60, 52, 30, 46, artStall);
  defSprite('core', 136, 142, 68, 132, c => artCore(c, false));
  defSprite('core_broken', 136, 142, 68, 132, c => artCore(c, true));
  defSprite('skeleton', 210, 84, 105, 76, artSkeleton);
  // soft round light used for night lighting and glows
  const lc = makeCanvas(128, 128), lx = lc.getContext('2d');
  const g = lx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  lx.fillStyle = g; lx.fillRect(0, 0, 128, 128);
  Sprites.light = { c: lc, ox: 64, oy: 64, w: 128, h: 128 };
  // the same, in warm lamp-light yellow (used for night on small computers)
  const wc = makeCanvas(128, 128), wx = wc.getContext('2d');
  const wg = wx.createRadialGradient(64, 64, 0, 64, 64, 64);
  wg.addColorStop(0, 'rgba(255,232,170,1)'); wg.addColorStop(0.35, 'rgba(255,220,150,0.5)'); wg.addColorStop(1, 'rgba(255,210,140,0)');
  wx.fillStyle = wg; wx.fillRect(0, 0, 128, 128);
  Sprites.light_warm = { c: wc, ox: 64, oy: 64, w: 128, h: 128 };
}

// Which sprite to use for a map object
const OBJ_SPRITE = [null, 'tree', 'pine', 'bamboo', 'sakura', 'rock', 'crystal', 'mountain', 'wall', 'house', 'building', 'tower', 'factory', 'rubble', null, 'firecrystal',
  'clam', 'goldrock', 'shroom', 'palm', 'vinetree', 'cactus', 'bones', 'sunstone', 'ruin', 'barrack', 'bunker', 'pylon', 'reactor'];
function objSpriteName(o, v, g) {
  const base = OBJ_SPRITE[o];
  if (!base) return null;
  if (o === OB.MOUNTAIN && g === GR.SNOW) return 'mountain_snow' + (v & 3);
  if (o === OB.BUILDING) return 'building' + (v % 6);
  return base + (v & 3);
}
