'use strict';
// ============================================================
//  art_creatures.js - kaiju, army units, robots, animals, friends and
//  icons. These are drawn fresh every frame from smooth shapes,
//  which is what lets them walk, breathe, flap and roar.
//  Everything is drawn facing RIGHT with its feet at (0,0).
// ============================================================

const WHITE_PAL = { body: '#ffffff', dark: '#f1f1f1', belly: '#ffffff', spike: '#ffffff', eye: '#ffffff', claw: '#ffffff', shell: '#ffffff', shell2: '#ffffff', wing1: '#ffffff', wing2: '#ffffff', wing3: '#dddddd' };
const LWK = 1.7;

function plate(c, x, y, s, rot, fill, glow, ch) {
  c.save(); c.translate(x, y); c.rotate(rot);
  if (ch > 0.05) glowDot(c, 0, -s * 0.7, s * 2.4, glow, ch * 0.8);
  poly(c, [[-s * 0.55, 1], [-s * 0.3, -s * 0.75], [0, -s * 1.5], [s * 0.32, -s * 0.7], [s * 0.55, 1]]);
  fs(c, fill, 1.4);
  c.restore();
}

// ---------- two-legged kaiju: Gojirex, Ravok, Mecha-Kaiju, Pip ----------
function drawTheropod(c, o) {
  const P = o.flash ? WHITE_PAL : o.pal, t = o.t || 0, mv = o.move || 0, ph = o.ph || 0;
  const st = o.stage || 0, ch = o.charge || 0, jaw = o.jaw || 0, atk = o.atk || 0, glow = o.glow || P.spike;
  const bob = Math.abs(Math.sin(ph)) * 1.6 * mv + Math.sin(t * 2.4) * 0.7;
  const sway = Math.sin(t * 2.2) * 3 + Math.sin(ph) * 3 * mv;
  c.lineJoin = c.lineCap = 'round';
  const leg = (hx, phase, col) => {
    const sx = Math.sin(phase) * 7 * mv, lift = Math.max(0, Math.cos(phase)) * 5 * mv;
    const fx = hx + 2 + sx, fy = -lift;
    taper(c, [[hx, -22 + bob], [hx + 4 + sx * 0.4, -11 - lift * 0.5], [fx, -4 + fy]], 15, 8); fs(c, col, LWK);
    smooth(c, [[fx - 5, fy - 5], [fx + 4, fy - 5.5], [fx + 10, fy - 2], [fx + 10, fy], [fx - 5, fy]], true); fs(c, col, LWK);
    c.fillStyle = P.claw;
    for (let k = 0; k < 3; k++) { poly(c, [[fx + 3 + k * 2.6, fy - 0.2], [fx + 5 + k * 2.6, fy - 3], [fx + 6.4 + k * 2.6, fy - 0.2]]); c.fill(); }
  };
  const arm = (col, off) => {
    const swing = atk > 0 ? lerp(-1.7, 0.8, easeOut(atk)) : 0;
    c.save(); c.translate(9, -37 + bob); c.rotate(-0.1 + off + Math.sin(ph) * 0.25 * mv + swing);
    taper(c, [[0, 0], [7, 4], [12, 2]], 6.5, 4); fs(c, col, LWK);
    c.fillStyle = P.claw; poly(c, [[11, 0], [15.5, -1], [12, 2]]); c.fill(); poly(c, [[11, 2], [16, 3], [11.5, 4.5]]); c.fill();
    c.restore();
  };
  // tail
  taper(c, [[-5, -27 + bob], [-20, -22 + bob * 0.5], [-34, -14 + sway * 0.5], [-48, -9 + sway]], 18, 2.5); fs(c, P.body, LWK);
  if (o.mech) { c.strokeStyle = 'rgba(30,27,46,0.4)'; c.lineWidth = 1; for (const k of [-16, -26, -36]) { c.beginPath(); c.moveTo(k, -27 - k * 0.3 + sway * 0.2); c.lineTo(k - 1, -15 - k * 0.2 + sway * 0.4); c.stroke(); } }
  leg(-2, ph + Math.PI, P.dark);
  arm(P.dark, -0.3);
  // back plates
  if (!o.baby || true) {
    const pm = (o.baby ? 0.6 : 1) * (1 + st * 0.24), pf = ch > 0.05 ? mixHex(P.spike, '#ffffff', ch * 0.75) : P.spike;
    const PL = [[4, -50, 5.5, -0.15, 0], [-4, -47, 8, -0.45, 0], [-10, -40, 10, -0.72, 0], [-15, -31, 9, -0.98, 0], [-22, -24, 7, -1.12, 0.2], [-30, -18, 5.5, -1.2, 0.45], [-38, -14, 4, -1.25, 0.7]];
    for (const [x, y, s, r, sw] of PL) plate(c, x, y + bob * (1 - sw) + sway * sw, s * pm, r, pf, glow, ch);
  }
  // neck and body
  taper(c, [[2, -38 + bob], [8, -46 + bob], [12, -51 + bob]], 19, 13); fs(c, P.body, LWK);
  ell(c, 1, -30 + bob, 14.5, 18, 0.28); fs(c, P.body, LWK);
  c.save(); ell(c, 1, -30 + bob, 14.5, 18, 0.28); c.clip();
  c.fillStyle = 'rgba(0,0,0,0.14)'; ell(c, -6, -22 + bob, 16, 14, 0.3); c.fill();
  ell(c, 9, -27 + bob, 8.5, 15, 0.28); c.fillStyle = P.belly; c.fill();
  c.strokeStyle = 'rgba(30,27,46,0.22)'; c.lineWidth = 1;
  for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(3, -36 + k * 6 + bob); c.quadraticCurveTo(9, -34 + k * 6 + bob, 15, -37 + k * 6 + bob); c.stroke(); }
  c.restore();
  if (o.mech) {
    glowDot(c, 8, -30 + bob, 10, glow, 0.6 + 0.3 * Math.sin(t * 5));
    circ(c, 8, -30 + bob, 4); fs(c, glow, 1.3);
    c.fillStyle = 'rgba(30,27,46,0.5)'; for (const [x, y] of [[-6, -40], [-8, -26], [-2, -17], [10, -18]]) { circ(c, x, y + bob, 0.9); c.fill(); }
    rrect(c, -8, -50 + bob, 12, 8, 2); fs(c, P.dark, 1.4);
  }
  leg(4, ph, P.body);
  arm(P.body, 0.15);
  // head
  c.save(); c.translate(13, -52 + bob); c.rotate(o.headAng || 0);
  if (o.baby) c.scale(1.35, 1.35);
  if (o.horns) {
    taper(c, [[-4, -7], [-11, -13], [-10, -21]], 5.5, 1); fs(c, P.claw, 1.4);
    taper(c, [[1, -9], [-3, -17], [0, -24]], 5.5, 1); fs(c, P.claw, 1.4);
  }
  if (jaw > 0.05) { poly(c, [[-2, 0], [15, 0], [14, 3 + jaw * 7], [-1, 3 + jaw * 5]]); c.fillStyle = '#7a1f2a'; c.fill(); if (ch > 0.1) glowDot(c, 13, 4, 9, glow, ch); }
  c.save(); c.translate(-3, 2); c.rotate(jaw * 0.6);
  smooth(c, [[-2, -1], [7, 0], [17, 0.3], [16.5, 3.5], [7, 5.2], [-2, 4.2]], true); fs(c, P.body, LWK);
  if (!o.baby && jaw > 0.2) { c.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { poly(c, [[8 + k * 3, 0.3], [9.2 + k * 3, -2.4], [10.4 + k * 3, 0.3]]); c.fill(); } }
  c.restore();
  smooth(c, [[-9, -1], [-7, -7.5], [0, -10.5], [9, -8.5], [16, -4.5], [17, 0.3], [9, 2], [-5, 3]], true); fs(c, P.body, LWK);
  if (!o.baby) { c.fillStyle = '#ffffff'; for (let k = 0; k < 4; k++) { poly(c, [[5.5 + k * 2.8, 1.3], [6.7 + k * 2.8, 4.2], [7.9 + k * 2.8, 1.3]]); c.fill(); } }
  if (o.mech) {
    rrect(c, 0, -6.2, 11, 3.6, 1.6); fs(c, P.eye, 1.2); glowDot(c, 5.5, -4.4, 9, P.eye, 0.55);
    c.strokeStyle = 'rgba(30,27,46,0.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-5, -8.5); c.lineTo(-4, 2.5); c.stroke();
    c.strokeStyle = OUT; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-6, -8); c.lineTo(-10, -18); c.stroke(); circ(c, -10, -18, 1.4); fs(c, glow, 0.8);
  } else if (o.baby) {
    circ(c, 4, -3.5, 4.2); fs(c, '#ffffff', 1.1); circ(c, 5, -3.3, 2.5); c.fillStyle = '#1e1b2e'; c.fill(); circ(c, 5.9, -4.4, 0.9); c.fillStyle = '#ffffff'; c.fill();
    c.fillStyle = 'rgba(255,120,140,0.5)'; ell(c, 9, 0.2, 2.4, 1.3); c.fill();
  } else {
    ell(c, 4, -3.4, 3.2, 2.7); fs(c, '#ffffff', 1); circ(c, 4.9, -3.1, 1.9); c.fillStyle = P.eye; c.fill();
    c.fillStyle = '#1e1b2e'; c.fillRect(4.5, -4.8, 0.9, 3.4);
    c.strokeStyle = OUT; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-0.5, -7.6); c.lineTo(8, -4.9); c.stroke();
  }
  c.fillStyle = '#1e1b2e'; circ(c, 14, -3.6, 0.8); c.fill();
  c.restore();
}

// ---------- four-legged kaiju: Kragodon, Glacius ----------
function drawQuad(c, o) {
  const P = o.flash ? WHITE_PAL : o.pal, t = o.t || 0, mv = o.move || 0, ph = o.ph || 0;
  const st = o.stage || 0, ch = o.charge || 0, jaw = o.jaw || 0, atk = o.atk || 0, glow = o.glow || P.spike;
  c.lineJoin = c.lineCap = 'round';
  if (o.roll) {     // curled up into a spinning boulder
    const a = o.roll;
    c.save(); c.translate(0, -22); c.rotate(a);
    for (let k = 0; k < 8; k++) plate(c, Math.cos(k * TAU / 8) * 20, Math.sin(k * TAU / 8) * 20, 6 * (1 + st * 0.2), k * TAU / 8 + Math.PI / 2, P.spike, glow, ch);
    circ(c, 0, 0, 22); fs(c, P.shell, 2);
    c.strokeStyle = 'rgba(30,27,46,0.4)'; c.lineWidth = 1.3;
    for (let k = 0; k < 6; k++) { const b = k * TAU / 6; c.beginPath(); c.moveTo(Math.cos(b) * 9, Math.sin(b) * 9); c.lineTo(Math.cos(b) * 21, Math.sin(b) * 21); c.stroke(); }
    circ(c, 0, 0, 9); fs(c, P.shell2, 1.3);
    c.restore();
    return;
  }
  const bob = Math.abs(Math.sin(ph)) * 1.2 * mv + Math.sin(t * 2) * 0.6;
  const sway = Math.sin(t * 2) * 2.5 + Math.sin(ph) * 2.5 * mv;
  const leg = (hx, phase, col) => {
    const sx = Math.sin(phase) * 5 * mv, lift = Math.max(0, Math.cos(phase)) * 4 * mv;
    taper(c, [[hx, -14 + bob], [hx + sx * 0.5, -7 - lift * 0.5], [hx + sx, -3.5 - lift]], 13, 10.5); fs(c, col, LWK);
    c.fillStyle = P.claw; for (let k = 0; k < 3; k++) { poly(c, [[hx + sx - 3 + k * 3.2, -lift - 0.2], [hx + sx - 1.6 + k * 3.2, -lift - 3], [hx + sx - 0.2 + k * 3.2, -lift - 0.2]]); c.fill(); }
  };
  // tail with a club
  const tx = -50, tyy = -20 + sway - atk * 4;
  taper(c, [[-20, -19 + bob], [-34, -15 + sway * 0.4], [-44, -16 + sway * 0.8], [tx, tyy]], 12, 5); fs(c, P.body, LWK);
  for (let k = 0; k < 5; k++) plate(c, tx + Math.cos(2.2 + k * 0.9) * 5.5, tyy + Math.sin(2.2 + k * 0.9) * 5.5, 3.2, k * 0.9 + 2.2 + Math.PI / 2, P.spike, glow, ch);
  circ(c, tx, tyy, 6.5); fs(c, P.shell, LWK);
  leg(-15, ph + Math.PI, P.dark); leg(13, ph, P.dark);
  // body
  ell(c, 0, -19 + bob, 25, 13); fs(c, P.body, LWK);
  c.save(); ell(c, 0, -19 + bob, 25, 13); c.clip(); c.fillStyle = P.belly; ell(c, 2, -9 + bob, 22, 6); c.fill(); c.restore();
  // shell and its crystals
  const pm = 1 + st * 0.25, pf = ch > 0.05 ? mixHex(P.spike, '#ffffff', ch * 0.75) : P.spike;
  const SP = o.ice ? [[-16, -33, 7, -0.6], [-7, -39, 10, -0.25], [4, -40, 12, 0.05], [14, -34, 8, 0.45], [-1, -41, 7, -0.1]] : [[-15, -34, 6, -0.6], [-5, -40, 8.5, -0.2], [7, -39, 7.5, 0.25], [16, -32, 5.5, 0.6]];
  for (const [x, y, s, r] of SP) plate(c, x, y + bob, s * pm, r, pf, glow, ch);
  smooth(c, [[-26, -18 + bob], [-21, -31 + bob], [-8, -40 + bob], [6, -40 + bob], [18, -32 + bob], [24, -19 + bob], [10, -15 + bob], [-12, -14 + bob]], true);
  fs(c, vgrad(c, -42, -14, P.shell2, P.shell), LWK);
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(-18, -22 + bob); c.quadraticCurveTo(-12, -34 + bob, -2, -30 + bob); c.quadraticCurveTo(8, -36 + bob, 16, -24 + bob);
  c.moveTo(-2, -30 + bob); c.lineTo(-3, -16 + bob); c.moveTo(-12, -29 + bob); c.lineTo(-14, -17 + bob); c.moveTo(8, -31 + bob); c.lineTo(9, -16 + bob); c.stroke();
  leg(-17, ph, P.body); leg(11, ph + Math.PI, P.body);
  // head
  c.save(); c.translate(28, -19 + bob + atk * 3); c.rotate((o.headAng || 0) * 0.6);
  if (jaw > 0.05) { poly(c, [[0, 2], [13, 2], [12, 5 + jaw * 6], [0, 5 + jaw * 4]]); c.fillStyle = '#7a1f2a'; c.fill(); if (ch > 0.1) glowDot(c, 12, 5, 8, glow, ch); }
  c.save(); c.translate(-2, 3); c.rotate(jaw * 0.5);
  smooth(c, [[-2, -1], [8, 0], [15, 1], [14, 4.5], [6, 6], [-2, 5]], true); fs(c, P.body, LWK);
  c.restore();
  smooth(c, [[-9, 0], [-7, -8], [1, -10.5], [10, -7.5], [16, -2], [15.5, 3], [6, 4], [-6, 5]], true); fs(c, P.body, LWK);
  taper(c, [[11, -6], [14, -12], [18, -15]], 5.5, 1); fs(c, P.claw, 1.4);
  poly(c, [[-8, -5], [-14, -12], [-4, -9]]); fs(c, P.shell, 1.4);
  ell(c, 3, -3, 3.1, 2.6); fs(c, '#ffffff', 1); circ(c, 3.9, -2.8, 1.8); c.fillStyle = P.eye; c.fill(); c.fillStyle = '#1e1b2e'; c.fillRect(3.5, -4.4, 0.9, 3.2);
  c.strokeStyle = OUT; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-1.5, -7); c.lineTo(7, -4.4); c.stroke();
  c.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { poly(c, [[6 + k * 3, 3.6], [7.2 + k * 3, 6.4], [8.4 + k * 3, 3.6]]); c.fill(); }
  c.restore();
}

// ---------- flying kaiju: Mothrai (seen from the front, hovering) ----------
function drawMoth(c, o) {
  const P = o.flash ? WHITE_PAL : o.pal, t = o.t || 0, st = o.stage || 0, ch = o.charge || 0, atk = o.atk || 0, glow = o.glow || P.spike;
  const alt = 26 + Math.sin(t * 3) * 2.5;
  const flap = atk > 0 ? Math.cos(atk * Math.PI) : Math.sin(t * (9 + (o.move || 0) * 3));
  const wsx = 0.62 + 0.38 * (0.5 + 0.5 * flap), ws = 1 + st * 0.16;
  c.lineJoin = c.lineCap = 'round';
  c.save(); c.translate(0, -alt);
  if (ch > 0.05 || st > 0) glowDot(c, 0, -6, 60 * ws, glow, 0.16 * st + ch * 0.5);
  for (const side of [-1, 1]) {
    c.save(); c.scale(side * wsx * ws, ws);
    // lower wing
    smooth(c, [[1, 0], [14, 6], [27, 18], [22, 31], [9, 27], [2, 12]], true); fs(c, P.wing2, LWK);
    circ(c, 16, 20, 4.5); c.fillStyle = P.wing1; c.fill(); circ(c, 16, 20, 2); c.fillStyle = P.wing3; c.fill();
    // upper wing
    smooth(c, [[1, -4], [14, -26], [36, -32], [47, -17], [39, 3], [17, 7], [2, 3]], true); fs(c, P.wing1, LWK);
    c.save(); smooth(c, [[1, -4], [14, -26], [36, -32], [47, -17], [39, 3], [17, 7], [2, 3]], true); c.clip();
    c.lineWidth = 6; c.strokeStyle = P.wing3; smooth(c, [[14, -26], [36, -32], [47, -17], [39, 3]], false); c.stroke();
    c.lineWidth = 5; c.strokeStyle = P.wing2; smooth(c, [[9, -18], [27, -23], [37, -13], [31, 0], [14, 4]], false); c.stroke();
    c.restore();
    circ(c, 29, -13, 6.5); fs(c, P.wing3, 1.2); circ(c, 29, -13, 4); c.fillStyle = st > 1 ? glow : P.eye; c.fill(); circ(c, 27.6, -14.6, 1.4); c.fillStyle = '#ffffff'; c.fill();
    c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(3, -2); c.lineTo(20, -22); c.moveTo(3, 0); c.lineTo(36, -2); c.moveTo(3, 3); c.lineTo(20, 22); c.stroke();
    c.restore();
  }
  // body
  ell(c, 0, 9, 6, 12); fs(c, P.body, LWK);
  c.strokeStyle = P.dark; c.lineWidth = 1.6; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-5 + k * 0.6, 5 + k * 5); c.lineTo(5 - k * 0.6, 5 + k * 5); c.stroke(); }
  cluster(c, [[0, -3, 8.5], [-5, -1, 5], [5, -1, 5], [0, 2, 6]], P.belly, 0.85);
  // antennae
  c.strokeStyle = OUT; c.lineWidth = 1.6;
  for (const side of [-1, 1]) { c.beginPath(); c.moveTo(side * 3, -19); c.quadraticCurveTo(side * 9, -30, side * 15, -29 + Math.sin(t * 4 + side) * 1.5); c.stroke(); c.fillStyle = P.wing1; circ(c, side * 15, -29 + Math.sin(t * 4 + side) * 1.5, 2); c.fill(); c.stroke(); }
  circ(c, 0, -14, 7.2); fs(c, P.body, LWK);
  for (const side of [-1, 1]) { ell(c, side * 3.8, -14.5, 3, 3.6, side * 0.25); fs(c, P.eye, 1.1); circ(c, side * 3.1, -15.8, 1.1); c.fillStyle = '#ffffff'; c.fill(); }
  c.restore();
}

// A ribbon whose width changes along its length (serpent bodies)
function ribbon(c, pts, ws) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
    const w = ws[i] / 2;
    L.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    R.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  smooth(c, L.concat(R.reverse()), true);
}

// ---------- sea serpent kaiju: Raijura, Venomaw (seen from the side) ----------
function drawSerpent(c, o) {
  const P = o.flash ? WHITE_PAL : o.pal, t = o.t || 0, mv = o.move || 0, ph = o.ph || 0;
  const st = o.stage || 0, ch = o.charge || 0, jaw = o.jaw || 0, atk = o.atk || 0, glow = o.glow || P.spike;
  c.lineJoin = c.lineCap = 'round';
  const amp = 1.5 + 2.4 * mv, wv = k => Math.sin(t * 3 + ph * 0.8 - k * 1.25) * amp;
  const bob = Math.sin(t * 2.4) * 0.9, lunge = Math.sin(clamp(atk, 0, 1) * Math.PI) * 10;
  const pf = ch > 0.05 ? mixHex(P.spike, '#ffffff', ch * 0.75) : P.spike;
  // the spine, from the tip of the tail to the back of the head
  const S = [[-46, -7 + wv(0) * 0.6], [-37, -15 + wv(1)], [-27, -8 + wv(2) * 0.5], [-17, -20 + wv(3)], [-7, -9.5 + wv(4) * 0.4], [3, -15 + wv(5) * 0.4], [10, -28 + bob], [14 + lunge * 0.5, -40 + bob + lunge * 0.2], [18 + lunge, -49 + bob + lunge * 0.5]];
  const WD = [2.5, 6.5, 10.5, 13.5, 16, 17, 15.5, 13, 11];
  // tail fin
  c.save(); c.translate(S[0][0], S[0][1]); c.rotate(Math.sin(t * 3 + ph) * 0.25);
  smooth(c, [[3, 0], [-5, -9 - st * 2], [-12 - st * 2, -6], [-8, 0], [-12 - st * 2, 6], [-4, 6 + st]], true); fs(c, pf, 1.4);
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(-9, -5); c.moveTo(0, 0); c.lineTo(-9, 4); c.stroke();
  c.restore();
  const flipper = (x, y, phase, col) => {
    c.save(); c.translate(x, y); c.rotate(0.9 + Math.sin(phase) * 0.45 * (0.3 + mv));
    smooth(c, [[-3, 0], [3, -1], [5, 8], [1, 13], [-3, 8]], true); fs(c, col, 1.4);
    c.restore();
  };
  flipper(S[5][0] - 3, S[5][1] + 1, t * 3 + ph + Math.PI, P.dark);
  // glowing fins along the back
  const pm = 1 + st * 0.24, FS = [0, 3.5, 5, 6.5, 7, 7, 6.5, 5.5, 0];
  for (let i = 1; i < 8; i++) {
    const a = S[i - 1], b = S[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty) || 1;
    const ux = ty / len, uy = -tx / len;
    plate(c, S[i][0] + ux * WD[i] * 0.38, S[i][1] + uy * WD[i] * 0.38, FS[i] * pm, Math.atan2(ty, tx), pf, glow, ch);
  }
  // body
  ribbon(c, S, WD); fs(c, P.body, LWK);
  c.save(); ribbon(c, S, WD); c.clip();
  ribbon(c, S.map((q, i) => [q[0] + (i > 5 ? 4.5 : 0), q[1] + (i > 5 ? 1 : WD[i] * 0.36)]), WD.map(w => w * 0.62)); c.fillStyle = P.belly; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 2.6;
  for (let i = 1; i < 8; i++) {
    const a = S[i - 1], b = S[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty) || 1;
    const ux = ty / len, uy = -tx / len;
    c.beginPath(); c.moveTo(S[i][0] + ux * WD[i] * 0.5, S[i][1] + uy * WD[i] * 0.5); c.lineTo(S[i][0] + ux * 0.5, S[i][1] + uy * 0.5); c.stroke();
  }
  if (st > 0 || ch > 0.05) for (const i of [2, 3, 4, 5, 6]) glowDot(c, S[i][0], S[i][1] - 1, 5 + st, glow, Math.min(0.9, 0.22 * st + ch * 0.6));
  c.restore();
  flipper(S[5][0] + 2, S[5][1] + 3, t * 3 + ph, P.body);
  // head
  const H = S[8];
  c.save(); c.translate(H[0], H[1]); c.rotate(o.headAng || 0);
  const fr = 1 + st * 0.2;
  smooth(c, [[-3, -6], [-9 * fr, -15 * fr], [-13 * fr, -8 * fr], [-11 * fr, -2], [-15 * fr, 3], [-8, 5], [-3, 3]], true); fs(c, pf, 1.4);
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-4, -3); c.lineTo(-10 * fr, -11 * fr); c.moveTo(-4, 0); c.lineTo(-12 * fr, -3); c.moveTo(-4, 2); c.lineTo(-11 * fr, 3); c.stroke();
  if (o.horns) {
    taper(c, [[-4, -7], [-13, -14], [-12, -25]], 6, 1); fs(c, P.claw, 1.4);
    taper(c, [[1, -9], [-4, -19], [1, -28]], 6, 1); fs(c, P.claw, 1.4);
  } else {
    taper(c, [[-2, -8], [-5, -13], [-4, -17 - st * 2]], 3.6, 1); fs(c, P.claw, 1.2);
  }
  if (jaw > 0.05) { poly(c, [[-2, 0], [17, 0], [16, 3 + jaw * 7], [-1, 3 + jaw * 5]]); c.fillStyle = '#7a1f2a'; c.fill(); if (ch > 0.1) glowDot(c, 15, 4, 9, glow, ch); }
  c.save(); c.translate(-3, 2); c.rotate(jaw * 0.6);
  smooth(c, [[-2, -1], [8, 0], [20, 0.5], [19, 3.2], [8, 5], [-2, 4.2]], true); fs(c, P.belly, LWK);
  if (jaw > 0.2) { c.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { poly(c, [[9 + k * 3.2, 0.3], [10.2 + k * 3.2, -2.6 - (o.horns ? 1.5 : 0)], [11.4 + k * 3.2, 0.3]]); c.fill(); } }
  c.restore();
  smooth(c, [[-9, -1], [-7, -7.5], [0, -10], [9, -8], [17, -5], [20, -1.5], [19, 0.8], [9, 2], [-5, 3]], true); fs(c, P.body, LWK);
  c.fillStyle = '#ffffff';
  if (o.horns) { for (const k of [8, 14]) { poly(c, [[k, 1.2], [k + 1.4, 6.5], [k + 2.8, 1.2]]); c.fill(); } }
  else for (let k = 0; k < 3; k++) { poly(c, [[8 + k * 3.2, 1.2], [9.2 + k * 3.2, 3.8], [10.4 + k * 3.2, 1.2]]); c.fill(); }
  // whiskers
  const wk = Math.sin(t * 4) * 2, wl = 1 + st * 0.22;
  for (const lw of [2.8, 1.3]) {
    c.strokeStyle = lw > 2 ? OUT : pf; c.lineWidth = lw;
    c.beginPath(); c.moveTo(17, -3); c.quadraticCurveTo(26, -6, 23, (-15 + wk) * wl);
    c.moveTo(17, 0); c.quadraticCurveTo(26, 3, 24, (10 + wk) * wl); c.stroke();
  }
  ell(c, 5, -3.6, 3.2, 2.7); fs(c, '#ffffff', 1); circ(c, 5.9, -3.3, 1.9); c.fillStyle = P.eye; c.fill();
  c.fillStyle = '#1e1b2e'; c.fillRect(5.5, -5, 0.9, 3.4);
  c.strokeStyle = OUT; c.lineWidth = o.horns ? 2.8 : 2.2; c.beginPath(); c.moveTo(0.5, -8 - (o.horns ? 1 : 0)); c.lineTo(9, -5); c.stroke();
  c.fillStyle = '#1e1b2e'; circ(c, 17, -3.4, 0.8); c.fill();
  c.restore();
}

// ---------- crab kaiju: Krabnok, the Scrap King (seen from the front) ----------
function drawCrab(c, o) {
  const P = o.flash ? WHITE_PAL : o.pal, t = o.t || 0, mv = o.move || 0, ph = o.ph || 0;
  const st = o.stage || 0, ch = o.charge || 0, jaw = o.jaw || 0, atk = o.atk || 0, glow = o.glow || P.spike;
  const K = h => o.flash ? '#ffffff' : h;
  const spinning = typeof o.spin === 'number', sa = spinning ? o.spin : 0;
  c.lineJoin = c.lineCap = 'round';
  const bob = Math.abs(Math.sin(ph * 2)) * 1.2 * mv + Math.sin(t * 2.6) * 0.7 - (spinning ? 5 : 0);
  const pf = ch > 0.05 ? mixHex(P.spike, '#ffffff', ch * 0.75) : P.spike;
  const cs = 1 + st * 0.12;       // claws grow as it evolves
  const claw = (x, y, rot, sz, open, saw) => {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(sz, sz);
    if (saw) {
      c.save(); c.translate(11, 0); c.rotate(t * 14);
      const p = []; for (let k = 0; k < 20; k++) { const a = k * TAU / 20, r = k % 2 ? 7 : 10; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
      poly(c, p); fs(c, K('#dfe5ee'), 1.3); circ(c, 0, 0, 2.6); fs(c, P.spike, 1.1);
      c.restore();
      rrect(c, -6, -5.5, 15, 11, 4); fs(c, P.body, LWK);
      c.fillStyle = 'rgba(30,27,46,0.5)'; for (const [bx, by] of [[-3, -3], [-3, 3], [5, -3], [5, 3]]) { circ(c, bx, by, 0.9); c.fill(); }
      c.restore(); return;
    }
    c.save(); c.rotate(-open);
    smooth(c, [[-2, -1], [3, -7], [12, -7.5], [19, -2], [10, -2.5], [3, -1]], true); fs(c, P.body, LWK);
    poly(c, [[14.5, -6.6], [19.5, -1.8], [14, -3.4]]); c.fillStyle = P.claw; c.fill();
    c.restore();
    smooth(c, [[-6, 0], [-4, -6], [4, -4], [8, 1], [19, 2], [12, 7], [2, 8], [-5, 5]], true); fs(c, P.body, LWK);
    poly(c, [[14, 2.4], [19.5, 2.2], [14.5, 5.6]]); c.fillStyle = P.claw; c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; ell(c, 1, 2, 4, 2.2, 0.3); c.fill();
    c.restore();
  };
  if (spinning) {     // whirling like a top: claws flung out wide, streaks of wind
    c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(0, -30 + k * 9, 48 - k * 5, 9 - k, 0, sa * 1.3 + k * 2.1, sa * 1.3 + k * 2.1 + 1.7); c.stroke(); }
  }
  c.save();
  if (spinning) c.scale(0.74 + 0.26 * Math.abs(Math.cos(sa)), 1);
  // legs
  for (let k = 2; k >= 0; k--) for (const s of [-1, 1]) {
    const phase = ph * 2 + k * 2.1 + (s > 0 ? 0 : Math.PI), m2 = spinning ? 0 : mv;
    const sx = Math.sin(phase) * 3 * m2, lift = Math.max(0, Math.cos(phase)) * 4 * m2 + (spinning ? 3 : 0);
    taper(c, [[s * (13 + k * 3), -13 + bob], [s * (24 + k * 4), -21 + k * 3 - lift * 0.5 + bob * 0.5], [s * (28 + k * 3.5) + sx, -0.5 - lift]], 5.6, 1.6); fs(c, k === 0 ? P.body : P.dark, 1.5);
  }
  // shell spikes
  const pm = 1 + st * 0.25;
  if (st > 1 || ch > 0.05) glowDot(c, 0, -26 + bob, 46, glow, Math.min(0.8, 0.1 * st + ch * 0.45));
  for (const [x, y, s, r] of [[-20, -28, 5, -0.75], [-13, -35, 6.5, -0.4], [13, -35, 6.5, 0.4], [20, -28, 5, 0.75], [0, -39, o.mech ? 0 : 5.5, 0]]) if (s) plate(c, x, y + bob, s * pm, r, pf, glow, ch);
  // underside and face
  ell(c, 0, -13 + bob, 19, 8.5); fs(c, P.belly, LWK);
  if (jaw > 0.05) { ell(c, 0, -10 + bob, 5 + jaw * 2, 1.5 + jaw * 3.5); c.fillStyle = '#7a1f2a'; c.fill(); if (ch > 0.1) glowDot(c, 0, -10 + bob, 9, glow, ch); }
  else { c.strokeStyle = OUT; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-4, -10 + bob); c.quadraticCurveTo(0, -7 + bob, 4, -10 + bob); c.stroke(); }
  // the shell
  const SH = [[-25, -15], [-23, -27], [-13, -36], [0, -39], [13, -36], [23, -27], [25, -15], [12, -12.5], [-12, -12.5]].map(q => [q[0], q[1] + bob]);
  smooth(c, SH, true); fs(c, vgrad(c, -40, -12, P.shell2 || P.body, P.shell || P.dark), LWK);
  c.save(); smooth(c, SH, true); c.clip();
  c.fillStyle = 'rgba(255,255,255,0.22)'; ell(c, -8, -31 + bob, 9, 4, -0.4); c.fill();
  c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(-20, -17 + bob); c.quadraticCurveTo(-12, -24 + bob, 0, -22 + bob); c.quadraticCurveTo(12, -24 + bob, 20, -17 + bob);
  c.moveTo(0, -22 + bob); c.lineTo(0, -39 + bob); c.moveTo(-11, -23 + bob); c.lineTo(-14, -35 + bob); c.moveTo(11, -23 + bob); c.lineTo(14, -35 + bob); c.stroke();
  if (o.mech) {
    c.fillStyle = 'rgba(30,27,46,0.55)'; for (const [x, y] of [[-19, -20], [-8, -26], [8, -26], [19, -20], [-5, -34], [5, -34], [-14, -30], [14, -30]]) { circ(c, x, y + bob, 0.95); c.fill(); }
    c.fillStyle = K('#ffd54a'); c.fillRect(-26, -17.5 + bob, 52, 2.2);
    c.fillStyle = K('#2c2a3a'); for (let k = 0; k < 9; k++) { poly(c, [[-26 + k * 6, -15.3 + bob], [-23.5 + k * 6, -17.5 + bob], [-21.5 + k * 6, -17.5 + bob], [-24 + k * 6, -15.3 + bob]]); c.fill(); }
  } else {
    c.fillStyle = 'rgba(255,255,255,0.2)'; for (const [x, y, r] of [[-15, -21, 2], [6, -30, 2.4], [16, -22, 1.6], [-4, -27, 1.5]]) { circ(c, x, y + bob, r); c.fill(); }
  }
  c.restore();
  // eyes
  if (o.mech) {
    c.strokeStyle = OUT; c.lineWidth = 4.4; c.beginPath(); c.moveTo(0, -37 + bob); c.lineTo(0, -44 + bob); c.stroke();
    c.strokeStyle = K('#8f9ab0'); c.lineWidth = 2.2; c.stroke();
    rrect(c, -7, -51 + bob, 14, 8.5, 3.5); fs(c, P.dark, 1.4);
    glowDot(c, 1.5, -46.7 + bob, 10, P.eye, 0.55 + 0.25 * Math.sin(t * 5));
    circ(c, 1.5, -46.7 + bob, 2.9); fs(c, P.eye, 1.1); c.fillStyle = '#ffffff'; circ(c, 0.6, -47.6 + bob, 0.9); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-5, -51 + bob); c.lineTo(-8, -57 + bob); c.stroke(); circ(c, -8, -57 + bob, 1.3); fs(c, glow, 0.8);
  } else for (const s of [-1, 1]) {
    const ex = s * 7 + Math.sin(t * 2 + s) * 0.6, ey = -45 + bob + Math.sin(t * 3 + s * 2) * 0.8;
    c.strokeStyle = OUT; c.lineWidth = 4.2; c.beginPath(); c.moveTo(s * 5.5, -34 + bob); c.lineTo(ex, ey + 2); c.stroke();
    c.strokeStyle = P.body; c.lineWidth = 2.2; c.stroke();
    circ(c, ex, ey, 3.9); fs(c, '#ffffff', 1.2);
    circ(c, ex + 1.1, ey + 0.3, 1.9); c.fillStyle = '#1e1b2e'; c.fill(); circ(c, ex + 0.3, ey - 0.9, 0.8); c.fillStyle = '#ffffff'; c.fill();
  }
  c.restore();
  // arms and claws
  if (spinning) {
    for (const s of [-1, 1]) {
      const cx = s * Math.cos(sa) * 42, cy = -24 + bob + s * Math.sin(sa) * 5, sg = cx >= 0 ? 1 : -1;
      c.strokeStyle = OUT; c.lineWidth = 7; c.beginPath(); c.moveTo(sg * 12, -20 + bob); c.lineTo(cx - sg * 4, cy); c.stroke();
      c.strokeStyle = P.dark; c.lineWidth = 4.4; c.stroke();
      c.save(); c.translate(cx, cy); c.scale(sg, 1); claw(0, 0, 0, cs, 0.7, o.mech && s > 0); c.restore();
    }
    return;
  }
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1);
    const lead = s > 0 && atk > 0, reach = lead ? Math.sin(clamp(atk, 0, 1) * Math.PI) : 0;
    const wx = 33 + reach * 13, wy = -36 + bob + reach * 13;
    taper(c, [[17, -17 + bob], [27 + reach * 4, -25 + bob + reach * 2], [wx, wy]], 7, 5); fs(c, P.dark, LWK);
    const open = lead ? (atk < 0.5 ? 0.85 : 0.08) : 0.32 + 0.2 * Math.sin(t * 3 + s);
    claw(wx, wy, lerp(-1.75, -0.15, reach), cs, open, o.mech && s > 0);
    c.restore();
  }
}

// ---------- mammoth kaiju: Cindertusk, Igneox (seen from the side) ----------
function drawMammoth(c, o) {
  const P = o.flash ? WHITE_PAL : o.pal, t = o.t || 0, mv = o.move || 0, ph = o.ph || 0;
  const st = o.stage || 0, ch = o.charge || 0, jaw = o.jaw || 0, atk = o.atk || 0, glow = o.glow || P.spike;
  const K = h => o.flash ? '#ffffff' : h;
  const charging = !!o.roll, mvv = charging ? 1 : mv, php = charging ? o.roll * 1.4 : ph;
  c.lineJoin = c.lineCap = 'round';
  const bob = Math.abs(Math.sin(php)) * 1.3 * mvv + Math.sin(t * 2) * 0.6;
  const sway = Math.sin(t * 2.2) * 2 + Math.sin(php) * 2 * mvv;
  const pf = ch > 0.05 ? mixHex(P.spike, '#ffffff', ch * 0.75) : P.spike;
  c.save();
  if (charging) { c.translate(10, 0); c.rotate(0.13); c.translate(-10, 0); }     // head down, tusks first
  const leg = (hx, phase, col, cuff) => {
    const sx = Math.sin(phase) * 5 * mvv, lift = Math.max(0, Math.cos(phase)) * 4 * mvv;
    taper(c, [[hx, -18 + bob], [hx + sx * 0.5, -9 - lift * 0.5], [hx + sx, -3.5 - lift]], 13, 11.5); fs(c, col, LWK);
    c.fillStyle = P.claw; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(hx + sx - 3.4 + k * 3.4, -lift - 0.4, 1.7, Math.PI, 0); c.fill(); }
    if (cuff) {
      const cx = hx + sx * 0.7, cy = -9 - lift * 0.7;
      rrect(c, cx - 7, cy, 14, 4, 1.6); fs(c, K('#8a8f9c'), 1.2);
      for (let k = 0; k < 3; k++) { ell(c, cx - 8.5 - k * 2.4, cy + 4.5 + k * 2.4 + Math.sin(t * 5 + k + hx) * 0.6, 1.9, 1.3, 0.7); c.lineWidth = 1.3; c.strokeStyle = K('#5f6470'); c.stroke(); }
    }
  };
  // tail with a little flame on the end
  taper(c, [[-25, -36 + bob], [-33, -30 + bob], [-36, -21 + sway]], 4.5, 2); fs(c, P.body, LWK);
  glowDot(c, -36, -18 + sway, 7, glow, 0.5 + ch * 0.4);
  smooth(c, [[-38.5, -20 + sway], [-36, -24 + sway], [-33.5, -20 + sway], [-34, -15 + sway], [-36, -12 + sway + Math.sin(t * 9)], [-38, -15 + sway]], true); fs(c, pf, 1.2);
  leg(-15, php + Math.PI, P.dark, false); leg(13, php, P.dark, false);
  // the crater on its back
  const cy0 = -44 + bob, top = -53 - st * 1.5 + bob;
  if (!o.flash) for (let k = 0; k < 3; k++) { const p2 = (t * 0.5 + k / 3) % 1; c.fillStyle = 'rgba(95,85,95,' + ((1 - p2) * 0.45).toFixed(2) + ')'; circ(c, -5 + Math.sin(k * 2 + t) * 2 - p2 * (charging ? 22 : 6), top - 3 - p2 * 16, 2.2 + p2 * 3.2); c.fill(); }
  glowDot(c, -5, top - 1, 11 + st * 3 + ch * 6, glow, Math.min(0.95, 0.5 + ch * 0.4 + 0.1 * Math.sin(t * 6)));
  poly(c, [[-15, cy0 + 2], [-10, top], [0, top], [5, cy0 + 2]]); fs(c, P.shell || P.dark, LWK);
  ell(c, -5, top, 5, 1.8); fs(c, pf, 1.2);
  if (st > 1) { plate(c, 9, -43 + bob, 6, 0.35, P.shell2 || P.body, glow, 0); plate(c, -19, -41 + bob, 5.5, -0.55, P.shell2 || P.body, glow, 0); }
  if (charging) {     // flames streaming off the back
    for (let k = 0; k < 5; k++) {
      const x = -8 - k * 8, y = -47 + bob + k * 2.2, f = Math.sin(t * 18 + k * 1.7) * 3, sz = 1 + st * 0.15 - k * 0.08;
      smooth(c, [[x + 6, y + 4], [x + 2, y - 6 * sz], [x - 11 * sz - f, y - 8 * sz], [x - 4, y - 1], [x - 13 * sz - f, y + 3], [x + 2, y + 6]], true); fs(c, pf, 1.2);
      smooth(c, [[x + 4, y + 3], [x + 1, y - 3 * sz], [x - 6 * sz - f * 0.6, y - 4 * sz], [x - 1, y + 1], [x + 1, y + 4]], true); c.fillStyle = K('#ffe36a'); c.fill();
    }
  }
  // body: a great lump of cracked rock
  const BD = [[-28, -26], [-25, -40], [-12, -47], [2, -46], [16, -42], [24, -32], [22, -18], [6, -13], [-14, -13], [-25, -17]].map(q => [q[0], q[1] + bob]);
  smooth(c, BD, true); fs(c, P.body, LWK);
  c.save(); smooth(c, BD, true); c.clip();
  c.fillStyle = P.belly; ell(c, -2, -12 + bob, 22, 6); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.14)'; ell(c, -14, -22 + bob, 16, 14, 0.3); c.fill();
  c.strokeStyle = 'rgba(30,27,46,0.32)'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(-24, -30 + bob); c.lineTo(-15, -33 + bob); c.lineTo(-9, -44 + bob); c.moveTo(-15, -33 + bob); c.lineTo(-11, -22 + bob); c.lineTo(-18, -15 + bob);
  c.moveTo(4, -45 + bob); c.lineTo(6, -36 + bob); c.lineTo(15, -32 + bob); c.moveTo(6, -36 + bob); c.lineTo(1, -27 + bob); c.lineTo(5, -16 + bob); c.stroke();
  // glowing lava seams
  const SEAMS = [[[-20, -37], [-15, -30], [-18, -24], [-14, -19]], [[-3, -44], [-1, -36], [-6, -29], [-2, -21]], [[11, -41], [13, -34], [9, -27]]];
  if (st > 0) SEAMS.push([[-9, -26], [-4, -18]], [[18, -30], [15, -22]]);
  if (st > 1) SEAMS.push([[-24, -24], [-20, -18]], [[4, -30], [9, -20]]);
  for (const sm of SEAMS) {
    if (!o.flash) glowDot(c, sm[1][0], sm[1][1] + bob, 7 + st * 1.5 + ch * 5, glow, Math.min(0.9, 0.3 + st * 0.1 + ch * 0.5));
    for (const lw of [2.4, 0.9]) {
      c.strokeStyle = lw > 2 ? pf : K('#ffe9a0'); c.lineWidth = lw;
      c.beginPath(); c.moveTo(sm[0][0], sm[0][1] + bob); for (let k = 1; k < sm.length; k++) c.lineTo(sm[k][0], sm[k][1] + bob); c.stroke();
    }
  }
  c.restore();
  leg(-18, php, P.body, o.chained); leg(10, php + Math.PI, P.body, o.chained);
  // head
  const lift = Math.max(clamp(jaw, 0, 1), Math.sin(clamp(atk, 0, 1) * Math.PI));
  const tm = 1 + st * 0.2;
  const tusk = (x, y, col) => { c.save(); c.translate(x, y); c.scale(tm, tm); taper(c, [[0, 0], [7, 6], [15, 3.5], [19, -5]], 4.8, 1); fs(c, col, 1.4); c.restore(); };
  c.save(); c.translate(24, -33 + bob + (charging ? 3 : 0)); c.rotate((o.headAng || 0) * 0.6 + (charging ? 0.22 : 0));
  // ear
  c.save(); c.translate(-6, -3); c.rotate(Math.sin(t * 2.5) * 0.12 + (charging ? -0.5 : 0));
  smooth(c, [[1, -6], [-8, -10], [-12, 0], [-7, 9], [0, 5]], true); fs(c, P.dark, LWK);
  c.restore();
  tusk(7, 3, o.flash ? '#f1f1f1' : mixHex(P.claw, '#000000', 0.18));
  // trunk
  const sw = Math.sin(t * 2) * 1.5 * (1 - lift);
  const TR = [[9, -1], [lerp(15, 21, lift), lerp(10, 4, lift)], [lerp(15 + sw, 27, lift), lerp(19, -5, lift)], [lerp(18 + sw * 1.6, 25, lift), lerp(25, -15, lift)]];
  taper(c, TR, 9, 4.2); fs(c, P.body, LWK);
  c.strokeStyle = 'rgba(30,27,46,0.28)'; c.lineWidth = 1;
  for (const k of [1, 2]) { c.beginPath(); c.moveTo(TR[k][0] - 3, TR[k][1] - 1); c.lineTo(TR[k][0] + 3, TR[k][1] + 1); c.stroke(); }
  if (ch > 0.1) glowDot(c, TR[3][0], TR[3][1], 8, glow, ch);
  if (jaw > 0.05) { poly(c, [[3, 6], [12, 5], [11, 8 + jaw * 5], [4, 8 + jaw * 4]]); c.fillStyle = '#7a1f2a'; c.fill(); if (ch > 0.1) glowDot(c, 10, 8, 8, glow, ch); }
  smooth(c, [[-9, -2], [-8, -11], [0, -15], [9, -12], [14, -4], [13, 5], [6, 9], [-4, 8]], true); fs(c, P.body, LWK);
  for (const lw of [2, 0.8]) { c.strokeStyle = lw > 1 ? pf : K('#ffe9a0'); c.lineWidth = lw; c.beginPath(); c.moveTo(-3, -13); c.lineTo(-1, -8); c.lineTo(-5, -4); c.stroke(); }
  tusk(5, 5, P.claw);
  ell(c, 5, -4, 3.1, 2.6); fs(c, '#ffffff', 1); circ(c, 5.9, -3.8, 1.8); c.fillStyle = P.eye; c.fill(); c.fillStyle = '#1e1b2e'; c.fillRect(5.5, -5.4, 0.9, 3.2);
  c.strokeStyle = OUT; c.lineWidth = 2.2; c.beginPath(); c.moveTo(0.5, -8); c.lineTo(9, -5.6); c.stroke();
  if (o.chained) {     // the Legion's control helmet
    smooth(c, [[-10, -5], [-9, -13], [0, -18], [10, -14], [14, -7], [3, -9.5]], true); fs(c, K('#8a8f9c'), 1.5);
    c.fillStyle = 'rgba(30,27,46,0.55)'; for (const [x, y] of [[-6, -9], [1, -12], [9, -10]]) { circ(c, x, y, 0.9); c.fill(); }
    c.strokeStyle = OUT; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-3, -17); c.lineTo(-5, -24); c.stroke();
    glowDot(c, -5, -25, 8, '#ff3b3b', 0.5 + 0.4 * Math.sin(t * 8));
    circ(c, -5, -25, 2.1); fs(c, K('#ff3b3b'), 1);
  }
  c.restore();
  c.restore();
}

// Draw any kaiju at a place in the world. look = { body, pal, glow, ...flags }
function drawKaijuFig(c, look, o) {
  const s = o.scale || 1, B = look.body, wade = B === 'moth' ? 0 : (o.wade || 0);
  const wide = B === 'quad' || B === 'mammoth' ? 32 : B === 'serpent' || B === 'crab' ? 30 : B === 'moth' ? 20 : 24;
  if (!wade) shadow(c, o.x - (B === 'serpent' ? 8 * s * (o.face || 1) : 0), o.y - 1, wide * s, (B === 'moth' ? 5 : 8) * s, B === 'moth' ? 0.2 : 0.3);
  c.save(); c.translate(o.x, o.y);
  if (wade) { c.beginPath(); c.rect(-260, -420, 520, 420); c.clip(); c.translate(0, wade * s); }
  if (o.spin && B !== 'crab') c.scale(Math.cos(o.spin) >= 0 ? 1 : -1, 1);
  c.scale(s * (o.face || 1), s);
  if (o.lean) c.rotate(o.lean);
  const args = Object.assign({}, look, o);
  if (B === 'moth') drawMoth(c, args); else if (B === 'quad') drawQuad(c, args); else if (B === 'serpent') drawSerpent(c, args);
  else if (B === 'crab') drawCrab(c, args); else if (B === 'mammoth') drawMammoth(c, args); else drawTheropod(c, args);
  c.restore();
  if (wade) {
    const r = (wide > 28 ? 34 : 22) * s, tt = (o.t || 0) * 2;
    c.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      const p2 = (tt * 0.5 + k * 0.5) % 1;
      c.strokeStyle = 'rgba(255,255,255,' + ((1 - p2) * 0.7).toFixed(2) + ')';
      ell(c, o.x, o.y, r * (0.8 + p2 * 0.7), r * 0.26 * (0.8 + p2 * 0.7)); c.stroke();
    }
  }
}

// ---------- the army ----------
function drawEnemyFig(c, e) {
  const T = e.type, fl = e.flash > 0, t = e.t || 0;
  const A = e.aim || 0, ax = Math.cos(A), ay = Math.sin(A) * 0.75;
  const col = (h) => fl ? '#ffffff' : h;
  c.lineJoin = c.lineCap = 'round';
  c.save(); c.translate(e.x, e.y);
  if (T === 'soldier') {
    shadow(c, 0, 0, 5, 2, 0.25);
    const st = Math.sin(t * 12) * (e.moving ? 2 : 0);
    c.strokeStyle = OUT; c.lineWidth = 3.2; c.beginPath(); c.moveTo(-1.5, -4); c.lineTo(-1.5 - st, 0); c.moveTo(1.5, -4); c.lineTo(1.5 + st, 0); c.stroke();
    rrect(c, -3.2, -10, 6.4, 7, 2); fs(c, col('#5f7f4a'), 1.2);
    circ(c, 0, -12, 3); fs(c, col('#f2cfa4'), 1.1);
    c.beginPath(); c.arc(0, -12.6, 3.3, Math.PI, 0); c.closePath(); fs(c, col('#3f5a36'), 1.1);
    c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -7.5); c.lineTo(ax * 7, -7.5 + ay * 7); c.stroke();
  } else if (T === 'tank' || T === 'maser' || T === 'missile' || T === 'artillery') {
    shadow(c, 0, 0, 17, 5, 0.28);
    c.scale(e.face || 1, 1);
    const fax = ax * (e.face || 1);
    rrect(c, -15, -8, 30, 8.5, 4); fs(c, col('#3a3d46'), 1.5);
    c.fillStyle = col('#6b6f7c'); for (let k = 0; k < 5; k++) { circ(c, -11 + k * 5.5, -3.6, 2); c.fill(); }
    const hull = T === 'maser' ? '#5c7fa8' : T === 'missile' ? '#7a8456' : T === 'artillery' ? '#6f7a5a' : '#6d8a52';
    if (T === 'missile') {
      rrect(c, -14, -15, 20, 8, 2); fs(c, col(hull), 1.5);
      rrect(c, 7, -17, 8, 10, 2); fs(c, col(hull), 1.5); c.fillStyle = '#bfe9ff'; c.fillRect(10, -15.5, 4, 3.5);
      c.save(); c.translate(-4, -15); c.rotate(-0.5);
      rrect(c, -9, -7, 18, 7, 1.5); fs(c, col('#565e44'), 1.4);
      c.fillStyle = col('#e9472f'); for (let k = 0; k < 3; k++) { circ(c, 9, -5.4 + k * 2, 1.1); c.fill(); }
      c.restore();
    } else {
      smooth(c, [[-14, -8], [-12, -14], [11, -14], [15, -8]], true); fs(c, col(hull), 1.5);
      if (T === 'tank') {
        c.strokeStyle = OUT; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -17); c.lineTo(fax * 17, -17 + ay * 17); c.stroke();
        c.strokeStyle = col('#4f6a3c'); c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, -17); c.lineTo(fax * 17, -17 + ay * 17); c.stroke();
        ell(c, 0, -16.5, 7.5, 5); fs(c, col('#7fa05e'), 1.5);
      } else if (T === 'artillery') {
        c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.moveTo(-2, -15); c.lineTo(13, -30); c.stroke();
        c.strokeStyle = col('#55603f'); c.lineWidth = 3.4; c.beginPath(); c.moveTo(-2, -15); c.lineTo(13, -30); c.stroke();
        ell(c, -2, -15, 7, 5); fs(c, col('#85906a'), 1.5);
      } else {
        const chg = e.charge || 0;
        c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(0, -21); c.stroke();
        c.save(); c.translate(0, -23); c.rotate(Math.atan2(ay, fax));
        if (chg > 0) glowDot(c, 6, 0, 8 + chg * 12, '#7fe9ff', 0.4 + chg * 0.6);
        c.beginPath(); c.arc(-2, 0, 9, -1.1, 1.1); c.lineWidth = 4.6; c.strokeStyle = OUT; c.stroke(); c.lineWidth = 2.4; c.strokeStyle = col('#dfe9f5'); c.stroke();
        c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(8, 0); c.stroke(); circ(c, 8, 0, 1.8); fs(c, '#7fe9ff', 1);
        c.restore();
      }
    }
  } else if (T === 'heli') {
    shadow(c, 0, 0, 14, 4, 0.2);
    c.translate(0, -46 + Math.sin(t * 3) * 2); c.scale(e.face || 1, 1);
    c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-6, 7); c.lineTo(8, 7); c.moveTo(-3, 3); c.lineTo(-4, 7); c.moveTo(5, 3); c.lineTo(6, 7); c.stroke();
    taper(c, [[-4, -2], [-16, -4], [-24, -6]], 6, 2.4); fs(c, col('#56704a'), 1.5);
    poly(c, [[-25, -11], [-22, -5], [-26, -3]]); fs(c, col('#56704a'), 1.3);
    ell(c, 1, 0, 11, 6.5); fs(c, col('#6d8a52'), 1.5);
    c.beginPath(); c.ellipse(5, -1, 5.5, 4.2, 0, -1.9, 1.2); c.closePath(); fs(c, '#bfe9ff', 1.2);
    c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -6); c.lineTo(0, -10); c.stroke();
    c.fillStyle = 'rgba(40,40,60,0.28)'; ell(c, 0, -10, 22, 3); c.fill();
    c.strokeStyle = 'rgba(30,27,46,0.7)'; c.lineWidth = 1.5; const rr = Math.cos(t * 40) * 22; c.beginPath(); c.moveTo(-rr, -10); c.lineTo(rr, -10); c.stroke();
  } else if (T === 'jet') {
    shadow(c, 0, 0, 13, 4, 0.18);
    c.translate(0, -70); c.rotate(e.heading || 0);
    poly(c, [[18, 0], [2, -4], [-8, -14], [-13, -14], [-9, -4], [-15, -3], [-18, -8], [-21, -8], [-19, 0], [-21, 8], [-18, 8], [-15, 3], [-9, 4], [-13, 14], [-8, 14], [2, 4]]);
    fs(c, col('#9aa6b8'), 1.5);
    ell(c, 7, 0, 4.5, 1.8); c.fillStyle = '#3d4c6e'; c.fill();
    glowDot(c, -21, 0, 6, '#ffb43c', 0.9);
  } else if (T === 'ship') {
    c.fillStyle = 'rgba(255,255,255,0.35)'; ell(c, 0, 1, 30, 5); c.fill();
    c.scale(e.face || 1, 1); const fax = ax * (e.face || 1);
    poly(c, [[-25, -9], [27, -9], [21, 1], [-21, 1]]); fs(c, col('#7d8798'), 1.6);
    c.fillStyle = col('#b3463c'); c.fillRect(-20.5, -2, 41, 2.4);
    rrect(c, -9, -20, 15, 11, 1.5); fs(c, col('#a7b0bf'), 1.5); rrect(c, -5, -27, 7, 7, 1); fs(c, col('#c4ccd8'), 1.4);
    c.fillStyle = '#3d4c6e'; c.fillRect(-7, -17, 11, 2.4);
    c.strokeStyle = OUT; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-1.5, -27); c.lineTo(-1.5, -34); c.stroke();
    for (const bx of [-17, 15]) {
      c.strokeStyle = OUT; c.lineWidth = 4; c.beginPath(); c.moveTo(bx, -12); c.lineTo(bx + fax * 11, -12 + ay * 11); c.stroke();
      c.strokeStyle = col('#596273'); c.lineWidth = 2; c.beginPath(); c.moveTo(bx, -12); c.lineTo(bx + fax * 11, -12 + ay * 11); c.stroke();
      ell(c, bx, -11.5, 4.5, 3.2); fs(c, col('#8f99aa'), 1.3);
    }
  } else if (T === 'bot') {            // ----- the Iron Legion -----
    shadow(c, 0, 0, 6, 2.2, 0.25);
    const st = Math.sin(t * 12) * (e.moving ? 2 : 0);
    for (const lw of [3.8, 1.6]) { c.strokeStyle = lw > 3 ? OUT : col('#8f9ab0'); c.lineWidth = lw; c.beginPath(); c.moveTo(-2, -4.5); c.lineTo(-2 - st, -0.5); c.moveTo(2, -4.5); c.lineTo(2 + st, -0.5); c.stroke(); }
    rrect(c, -4.4, -11.5, 8.8, 8, 2.2); fs(c, col('#8f9ab0'), 1.2);
    c.fillStyle = col('#ffd54a'); c.fillRect(-3.6, -7.2, 7.2, 1.7);
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -17); c.lineTo(0, -20.5); c.stroke(); circ(c, 0, -21, 1.2); fs(c, col('#ff5a3c'), 0.8);
    rrect(c, -4, -17.6, 8, 6.6, 2.2); fs(c, col('#c9d2e0'), 1.2);
    if (!fl) glowDot(c, ax * 1.3, -14.3, 5, '#ff3b3b', 0.7);
    circ(c, ax * 1.3, -14.3, 1.8); fs(c, col('#ff3b3b'), 0.9);
    for (const lw of [2.8, 1.2]) { c.strokeStyle = lw > 2 ? OUT : col('#5f6880'); c.lineWidth = lw; c.beginPath(); c.moveTo(0, -8); c.lineTo(ax * 8, -8 + ay * 8); c.stroke(); }
  } else if (T === 'walker') {
    shadow(c, 0, 0, 16, 5, 0.28);
    c.scale(e.face || 1, 1);
    const fax = ax * (e.face || 1), wk = e.moving ? 1 : 0, hop = Math.abs(Math.sin(t * 7)) * 1.5 * wk;
    const leg = (hx, phase, shade) => {
      const sx = Math.sin(phase) * 5 * wk, lift = Math.max(0, Math.cos(phase)) * 4 * wk;
      for (const lw of [5.6, 3]) { c.strokeStyle = lw > 5 ? OUT : col(shade); c.lineWidth = lw; c.beginPath(); c.moveTo(hx, -13 - hop); c.lineTo(hx - 5 + sx * 0.3, -7 - lift * 0.5); c.lineTo(hx + sx, -2.5 - lift); c.stroke(); }
      rrect(c, hx + sx - 5, -3.6 - lift, 11, 3.6, 1.5); fs(c, col('#5f6880'), 1.3);
    };
    leg(-5, t * 7 + Math.PI, '#6b7489');
    for (const lw of [5.6, 3]) { c.strokeStyle = lw > 5 ? OUT : col('#5f6880'); c.lineWidth = lw; c.beginPath(); c.moveTo(2, -20 - hop); c.lineTo(2 + fax * 17, -20 - hop + ay * 17); c.stroke(); }
    rrect(c, -11, -27 - hop, 22, 14, 5); fs(c, col('#8f9ab0'), 1.5);
    c.save(); rrect(c, -11, -27 - hop, 22, 14, 5); c.clip();
    c.fillStyle = col('#ffd54a'); c.fillRect(-11, -17 - hop, 22, 2.6);
    c.fillStyle = col('#2c2a3a'); for (let k = 0; k < 5; k++) { poly(c, [[-11 + k * 5, -14.4 - hop], [-8.5 + k * 5, -17 - hop], [-6.5 + k * 5, -17 - hop], [-9 + k * 5, -14.4 - hop]]); c.fill(); }
    c.restore();
    if (!fl) glowDot(c, 5, -22.5 - hop, 7, '#ff3b3b', 0.5);
    rrect(c, 1, -24.6 - hop, 8, 4.2, 1.8); fs(c, col('#ff3b3b'), 1.2);
    leg(6, t * 7, '#aeb7c8');
  } else if (T === 'zapper') {
    shadow(c, 0, 0, 13, 4.5, 0.28);
    const chg = e.charge || 0, oy = -29;
    poly(c, [[-11, 0], [-7, -8], [7, -8], [11, 0]]); fs(c, col('#5f6880'), 1.5);
    c.fillStyle = col('#ffd54a'); c.fillRect(-7.4, -7.2, 14.8, 2);
    poly(c, [[-4, -8], [-2.5, -24], [2.5, -24], [4, -8]]); fs(c, col('#8f9ab0'), 1.5);
    for (let k = 0; k < 3; k++) { ell(c, 0, -12 - k * 4.5, 5.6 - k * 0.7, 1.7); fs(c, col('#c98a4a'), 1.1); }
    if (!fl) {
      glowDot(c, 0, oy, 11 + chg * 12, '#7fe9ff', Math.min(0.95, 0.45 + chg * 0.5));
      c.strokeStyle = '#d8ffff'; c.lineWidth = 1.1;
      for (let k = 0; k < 3; k++) { const a0 = t * 9 + k * 2.1, r = 8 + chg * 6; c.beginPath(); c.moveTo(Math.cos(a0) * 4.5, oy + Math.sin(a0) * 4.5); c.lineTo(Math.cos(a0 + 0.5) * r * 0.7, oy + Math.sin(a0 + 0.5) * r * 0.7); c.lineTo(Math.cos(a0 + 0.2) * r, oy + Math.sin(a0 + 0.2) * r); c.stroke(); }
    }
    c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(ax * 4, oy + ay * 4); c.lineTo(ax * 11, oy + ay * 11); c.stroke(); circ(c, ax * 11, oy + ay * 11, 1.8); fs(c, col('#ffd54a'), 1);
    circ(c, 0, oy, 5); fs(c, col('#7fe9ff'), 1.4); c.fillStyle = '#ffffff'; circ(c, -1.5, oy - 1.6, 1.4); c.fill();
  } else if (T === 'drone') {
    shadow(c, 0, 0, 13, 4, 0.2);
    c.translate(0, -46 + Math.sin(t * 3.4) * 2); c.scale(e.face || 1, 1);
    const fax = ax * (e.face || 1);
    const rotor = (x, y, r) => {
      c.strokeStyle = OUT; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, y); c.stroke();
      c.fillStyle = 'rgba(40,40,60,0.26)'; ell(c, x, y, r, r * 0.24); c.fill();
      const rr = Math.cos(t * 42 + x) * r; c.strokeStyle = 'rgba(30,27,46,0.7)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x - rr, y); c.lineTo(x + rr, y); c.stroke();
    };
    rotor(-7, -9, 6); rotor(8, -9, 6);
    for (const lw of [4.4, 2.2]) { c.strokeStyle = lw > 4 ? OUT : col('#6b7489'); c.lineWidth = lw; c.beginPath(); c.moveTo(-14, -1); c.lineTo(14, -1); c.stroke(); }
    for (const lw of [3, 1.2]) { c.strokeStyle = lw > 2 ? OUT : col('#5f6880'); c.lineWidth = lw; c.beginPath(); c.moveTo(1, 4); c.lineTo(1 + fax * 8, 4 + Math.max(0, ay) * 8 + 2); c.stroke(); }
    rrect(c, -7.5, -5, 15, 10, 4.5); fs(c, col('#aeb7c8'), 1.5);
    c.fillStyle = col('#ffd54a'); c.fillRect(-6.4, 1.2, 12.8, 1.8);
    if (!fl) glowDot(c, 3.5, -1, 6, '#7fe9ff', 0.6);
    circ(c, 3.5, -1, 2.4); fs(c, col('#7fe9ff'), 1.1);
    rotor(-14, -5, 8); rotor(14, -5, 8);
  } else if (T === 'saucer') {
    shadow(c, 0, 0, 14, 4, 0.18);
    c.translate(0, -70 + Math.sin(t * 4) * 1.5); c.rotate(Math.sin(t * 2.5) * 0.08);
    if (!fl) glowDot(c, 0, 6, 13, '#7fe9ff', 0.45);
    c.beginPath(); c.arc(0, -3, 8, Math.PI, 0); c.closePath(); fs(c, col('#9fe8ff'), 1.4);
    c.fillStyle = 'rgba(255,255,255,0.6)'; ell(c, -3, -7, 2.4, 1.3, -0.5); c.fill();
    ell(c, 0, 0, 20, 6); fs(c, col('#aeb7c8'), 1.5);
    ell(c, 0, 1.6, 13, 3.2); c.fillStyle = col('#6b7489'); c.fill();
    for (let k = 0; k < 5; k++) { const on = Math.floor(t * 6 + k) % 2 === 0; circ(c, -14 + k * 7, -1.6 + Math.abs(k - 2) * 0.5, 1.4); fs(c, col(on ? '#ffd54a' : '#ff5a3c'), 0.8); }
    rrect(c, -3, 3.4, 6, 3.4, 1); fs(c, col('#2c2a3a'), 1.1);
  }
  c.restore();
}

// ---------- animals and friends ----------
function drawCreatureFig(c, e) {
  const t = e.t || 0, st = Math.sin(t * 9) * (e.moving ? 2.2 : 0);
  c.lineJoin = c.lineCap = 'round';
  c.save(); c.translate(e.x, e.y);
  if (e.type === 'fish') {
    const j = Math.max(0, Math.sin(t * 2.2 + e.seed));
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.4; ell(c, 0, 0, 7 + j * 3, 2.2); c.stroke();
    if (j > 0.05) { c.translate(0, -j * 12); c.scale(e.face || 1, 1); c.rotate(-0.5 + j * 0.4);
      poly(c, [[-9, 0], [-14, -5], [-14, 5]]); fs(c, '#4a78b8', 1.2);
      ell(c, 0, 0, 9, 4.6); fs(c, vgrad(c, -5, 5, '#4a78b8', '#dfe9f5'), 1.3); circ(c, 5.5, -1, 1); c.fillStyle = OUT; c.fill(); }
    c.restore(); return;
  }
  shadow(c, 0, 0, 9, 3, 0.25);
  c.scale(e.face || 1, 1);
  if (e.type === 'cow') {
    c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(-6, -6); c.lineTo(-6 - st, 0); c.moveTo(-2, -6); c.lineTo(-2 + st, 0); c.moveTo(4, -6); c.lineTo(4 - st, 0); c.moveTo(7, -6); c.lineTo(7 + st, 0); c.stroke();
    rrect(c, -10, -15, 20, 10.5, 5); fs(c, '#ffffff', 1.3);
    c.fillStyle = '#2c2a3a'; ell(c, -4, -11, 3.5, 2.6); c.fill(); ell(c, 4, -8.5, 2.6, 2); c.fill();
    rrect(c, 7, -19, 8.5, 8, 3); fs(c, '#ffffff', 1.3); c.fillStyle = '#f7b4cf'; rrect(c, 11, -15, 5, 4, 2); c.fill();
    c.fillStyle = OUT; circ(c, 10.5, -16.4, 0.9); c.fill();
  } else if (e.type === 'deer') {
    c.strokeStyle = OUT; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-5, -8); c.lineTo(-5 - st, 0); c.moveTo(-2, -8); c.lineTo(-2 + st, 0); c.moveTo(4, -8); c.lineTo(4 - st, 0); c.moveTo(6, -8); c.lineTo(6 + st, 0); c.stroke();
    ell(c, 0, -11, 9, 5); fs(c, '#c08a55', 1.3);
    taper(c, [[6, -13], [9, -19], [10, -22]], 5, 4); fs(c, '#c08a55', 1.3);
    ell(c, 11.5, -22.5, 4, 3); fs(c, '#c08a55', 1.3);
    c.strokeStyle = OUT; c.lineWidth = 1.3; c.beginPath(); c.moveTo(10, -25); c.lineTo(8, -31); c.lineTo(5, -32); c.moveTo(8, -31); c.lineTo(10, -34); c.stroke();
    c.fillStyle = '#ffffff'; circ(c, -9, -12, 1.8); c.fill(); c.fillStyle = OUT; circ(c, 12.5, -23, 0.8); c.fill();
  } else {   // crane
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-1, -7); c.lineTo(-1 - st * 0.5, 0); c.moveTo(2, -7); c.lineTo(2 + st * 0.5, 0); c.stroke();
    ell(c, 0, -10, 6.5, 4); fs(c, '#ffffff', 1.2); poly(c, [[-5, -11], [-11, -8], [-5, -8]]); fs(c, '#2c2a3a', 1);
    c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(4, -12); c.quadraticCurveTo(7, -16, 6, -20); c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(4, -12); c.quadraticCurveTo(7, -16, 6, -20); c.stroke();
    circ(c, 6, -21, 2.2); fs(c, '#ffffff', 1); c.fillStyle = '#e9472f'; circ(c, 6, -22.6, 1.1); c.fill(); poly(c, [[8, -21.5], [13, -20.5], [8, -20]]); fs(c, '#ffd54a', 0.8);
  }
  c.restore();
}
function drawTurtle(c, x, y, t) {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  shadow(c, 0, 0, 22, 6, 0.28);
  const b = Math.sin(t * 1.6) * 0.8;
  for (const lx of [-13, 11]) { rrect(c, lx - 4, -8, 9, 8, 3.5); fs(c, '#7fae6a', 1.5); }
  smooth(c, [[-21, -8], [-17, -24 + b], [-3, -31 + b], [12, -26 + b], [18, -9], [0, -5]], true); fs(c, vgrad(c, -32, -5, '#8a9a5a', '#5f7045'), 1.7);
  c.strokeStyle = 'rgba(30,27,46,0.35)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-13, -12); c.lineTo(-8, -24 + b); c.lineTo(5, -25 + b); c.lineTo(11, -12); c.moveTo(-8, -24 + b); c.lineTo(-10, -29); c.moveTo(5, -25 + b); c.lineTo(8, -28); c.moveTo(-2, -25 + b); c.lineTo(-1, -8); c.stroke();
  taper(c, [[14, -13], [20, -19 + b], [23, -23 + b]], 8, 7); fs(c, '#8fbe76', 1.5);
  ell(c, 25, -25 + b, 7.5, 6); fs(c, '#8fbe76', 1.5);
  c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.moveTo(23, -27 + b); c.lineTo(28, -26 + b); c.stroke();        // sleepy wise eye
  c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(30, -22 + b); c.quadraticCurveTo(33, -18, 31, -13); c.moveTo(27, -20 + b); c.quadraticCurveTo(27, -15, 24, -12); c.stroke();   // whiskers
  c.strokeStyle = '#7a5230'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(16, 0); c.lineTo(19, -20); c.stroke();
  c.restore();
}
function drawTanuki(c, x, y, t) {
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = 'round';
  shadow(c, 0, 0, 13, 4, 0.28);
  const b = Math.sin(t * 3) * 0.8;
  taper(c, [[-8, -6], [-15, -8], [-18, -14]], 9, 6); fs(c, '#8a6442', 1.5);
  ell(c, 0, -11 + b, 10.5, 11); fs(c, '#a87b52', 1.6);
  ell(c, 0, -8 + b, 7, 7.5); c.fillStyle = '#f3e3c4'; c.fill();
  for (const sx of [-1, 1]) { poly(c, [[sx * 4, -29 + b], [sx * 9, -33 + b], [sx * 9, -26 + b]]); fs(c, '#8a6442', 1.4); }
  ell(c, 0, -24 + b, 9.5, 7.5); fs(c, '#a87b52', 1.6);
  for (const sx of [-1, 1]) { ell(c, sx * 4, -24 + b, 3.6, 2.8, sx * 0.4); c.fillStyle = '#4a3828'; c.fill(); circ(c, sx * 3.6, -24 + b, 1.2); c.fillStyle = '#ffffff'; c.fill(); }
  circ(c, 0, -21 + b, 1.5); c.fillStyle = OUT; c.fill();
  poly(c, [[-13, -29 + b], [0, -38 + b], [13, -29 + b]]); fs(c, '#e3c877', 1.5);     // straw hat
  ell(c, 3, -39 + b, 4, 2, -0.5); fs(c, '#5fb648', 1.1);                             // lucky leaf
  c.restore();
}

// ---------- icons (drawn in a 24 x 24 box around the centre) ----------
function drawIcon(c, name, x, y, size) {
  c.save(); c.translate(x, y); c.scale(size / 24, size / 24); c.lineJoin = c.lineCap = 'round';
  switch (name) {
    case 'wood':
      c.save(); c.rotate(-0.4); rrect(c, -10, -4.5, 20, 9, 4); fs(c, '#b5793f', 1.6); ell(c, 8, 0, 3, 4.5); fs(c, '#e8c48e', 1.3); c.strokeStyle = '#8a5a2c'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -1); c.lineTo(2, -1); c.moveTo(-4, 2); c.lineTo(4, 2); c.stroke(); c.restore(); break;
    case 'stone': poly(c, [[-9, 6], [-10, -2], [-4, -8], [5, -7], [10, 0], [8, 7]]); fs(c, '#9aa2ad', 1.6); c.fillStyle = 'rgba(255,255,255,0.35)'; poly(c, [[-4, -8], [5, -7], [1, -2], [-6, -2]]); c.fill(); break;
    case 'metal': poly(c, [[-10, 5], [-6, -5], [8, -5], [11, 5]]); fs(c, '#b9c4d6', 1.6); c.fillStyle = 'rgba(255,255,255,0.55)'; poly(c, [[-5, -3.5], [7, -3.5], [8, -1], [-6, -1]]); c.fill(); break;
    case 'crystal': poly(c, [[0, -11], [7, -3], [4, 9], [-4, 9], [-7, -3]]); fs(c, '#5cecec', 1.6); c.fillStyle = 'rgba(255,255,255,0.6)'; poly(c, [[0, -11], [-7, -3], [-1, -3]]); c.fill(); c.strokeStyle = 'rgba(30,27,46,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-7, -3); c.lineTo(7, -3); c.stroke(); break;
    case 'food': smooth(c, [[0, -10], [9, 4], [7, 9], [-7, 9], [-9, 4]], true); fs(c, '#ffffff', 1.6); rrect(c, -5, 1, 10, 8.5, 1.5); fs(c, '#2f4a3a', 1.2); break;
    case 'berry': circ(c, -3, 3, 6); fs(c, '#ff5aa0', 1.5); circ(c, 4, 1, 5); fs(c, '#ff7ab6', 1.5); c.fillStyle = '#ffffff'; circ(c, -5, 1, 1.4); c.fill(); ell(c, 2, -7, 5, 2.4, -0.5); fs(c, '#5fb648', 1.2); break;
    case 'snack': { const p = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * TAU / 10, r = k % 2 ? 5 : 11; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(c, p); fs(c, '#ffd54a', 1.6); circ(c, 0, 0, 2.6); c.fillStyle = '#ff8a3c'; c.fill(); break; }
    case 'fang': smooth(c, [[-7, -9], [6, -8], [5, 0], [0, 11], [-4, 1]], true); fs(c, '#fff3d6', 1.6); c.fillStyle = '#ffb43c'; poly(c, [[-7, -9], [6, -8], [5, -4], [-6, -5]]); c.fill(); break;
    case 'frostheart': glowDot(c, 0, 0, 14, '#aee6ff', 0.6); c.beginPath(); c.moveTo(0, 9); c.bezierCurveTo(-14, -1, -8, -12, 0, -5); c.bezierCurveTo(8, -12, 14, -1, 0, 9); fs(c, '#aee6ff', 1.6); c.fillStyle = '#ffffff'; circ(c, -3.5, -3.5, 1.8); c.fill(); break;
    case 'heart': c.beginPath(); c.moveTo(0, 9); c.bezierCurveTo(-14, -1, -8, -12, 0, -5); c.bezierCurveTo(8, -12, 14, -1, 0, 9); fs(c, '#ff5a6a', 1.6); c.fillStyle = 'rgba(255,255,255,0.6)'; circ(c, -3.5, -3.5, 1.8); c.fill(); break;
    case 'claw': for (let k = -1; k <= 1; k++) { c.save(); c.translate(k * 6, 0); c.rotate(k * 0.25); smooth(c, [[-2.6, 8], [-2, -4], [2, -11], [2.6, 8]], true); fs(c, '#f4f1ea', 1.5); c.restore(); } break;
    case 'boot': smooth(c, [[-6, -10], [1, -10], [2, 1], [10, 4], [10, 9], [-7, 9]], true); fs(c, '#6fc3ff', 1.6); c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-11, -4); c.lineTo(-8, -4); c.moveTo(-12, 1); c.lineTo(-8, 1); c.stroke(); break;
    case 'magnet': c.beginPath(); c.arc(0, 0, 8, 0, Math.PI); c.lineWidth = 8; c.strokeStyle = OUT; c.stroke(); c.lineWidth = 5; c.strokeStyle = '#e9472f'; c.stroke(); c.fillStyle = '#dfe5ee'; c.fillRect(-10.5, -8, 5, 5); c.fillRect(5.5, -8, 5, 5); c.strokeStyle = OUT; c.lineWidth = 1.4; c.strokeRect(-10.5, -8, 5, 8); c.strokeRect(5.5, -8, 5, 8); break;
    case 'bolt': poly(c, [[3, -11], [-7, 2], [-1, 2], [-3, 11], [8, -3], [1, -3]]); fs(c, '#ffe14a', 1.6); break;
    case 'shield': smooth(c, [[0, -10], [9, -7], [8, 3], [0, 11], [-8, 3], [-9, -7]], true); fs(c, '#9fb4d6', 1.6); c.fillStyle = 'rgba(255,255,255,0.45)'; poly(c, [[0, -8], [-7, -5.5], [-6, 2], [0, 8]]); c.fill(); break;
    case 'star': { const p = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * TAU / 10, r = k % 2 ? 4.6 : 11; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(c, p); fs(c, '#ffd54a', 1.6); break; }
    case 'flame': smooth(c, [[0, -11], [7, -1], [6, 7], [0, 10], [-6, 7], [-7, 0], [-3, -3]], true); fs(c, '#ff7a2c', 1.6); smooth(c, [[0, -2], [3.5, 4], [0, 8], [-3.5, 4]], true); c.fillStyle = '#ffe14a'; c.fill(); break;
    case 'torii': c.fillStyle = '#e9472f'; c.strokeStyle = OUT; c.lineWidth = 1.4; for (const r of [[-7.5, -5, 3, 15], [4.5, -5, 3, 15], [-10, -4, 20, 2.6]]) { c.fillRect(r[0], r[1], r[2], r[3]); c.strokeRect(r[0], r[1], r[2], r[3]); } poly(c, [[-12, -7], [12, -7], [11, -10.5], [-11, -10.5]]); fs(c, '#2c2a3a', 1.4); break;
    case 'lungs': circ(c, 0, 1, 9); fs(c, '#6fc3ff', 1.6); c.fillStyle = 'rgba(255,255,255,0.7)'; circ(c, -3, -3, 2.6); c.fill(); circ(c, 7, -9, 2.4); fs(c, '#bfe9ff', 1.2); circ(c, 10, -3, 1.4); fs(c, '#bfe9ff', 1); break;
    case 'relic': glowDot(c, 0, 0, 14, '#ffd54a', 0.6); poly(c, [[0, -10], [8, 0], [0, 10], [-8, 0]]); fs(c, '#ffd54a', 1.6); c.fillStyle = 'rgba(255,255,255,0.7)'; poly(c, [[0, -10], [-8, 0], [0, -2]]); c.fill(); break;
    case 'lock': rrect(c, -7, -2, 14, 11, 2.5); fs(c, '#8a8996', 1.6); c.beginPath(); c.arc(0, -2, 4.6, Math.PI, 0); c.lineWidth = 2.4; c.strokeStyle = OUT; c.stroke(); break;
    case 'home': poly(c, [[-10, 0], [0, -10], [10, 0], [7, 0], [7, 9], [-7, 9], [-7, 0]]); fs(c, '#ffd54a', 1.6); c.fillStyle = '#8a5a2c'; c.fillRect(-2, 2, 4.5, 7); break;
    case 'skull': circ(c, 0, -2, 9); fs(c, '#ff5a3c', 1.6); c.fillStyle = OUT; circ(c, -3.5, -3, 2.3); c.fill(); circ(c, 3.5, -3, 2.3); c.fill(); poly(c, [[-5, 6], [5, 6], [4, 10], [-4, 10]]); fs(c, '#ff5a3c', 1.4); break;
    // ----- new treasures -----
    case 'pearl': smooth(c, [[-10, 2], [-6, 9], [6, 9], [10, 2], [0, 5]], true); fs(c, '#c9a2d8', 1.5); glowDot(c, 0, -2, 12, '#ffffff', 0.5); circ(c, 0, -2, 6.5); fs(c, '#fbe6f2', 1.5); c.fillStyle = '#ffffff'; circ(c, -2.2, -4.2, 1.8); c.fill(); break;
    case 'gold': poly(c, [[-10, 6], [-7, -4], [0, -8], [8, -5], [11, 4], [5, 9], [-5, 9]]); fs(c, '#ffd54a', 1.6); c.fillStyle = 'rgba(255,255,255,0.6)'; poly(c, [[-7, -4], [0, -8], [2, -3], [-4, 0]]); c.fill(); c.fillStyle = '#e0a020'; poly(c, [[5, 9], [11, 4], [6, 2], [2, 6]]); c.fill(); break;
    case 'shroom': glowDot(c, 0, -2, 14, '#b98cff', 0.45); rrect(c, -3, -1, 6, 10.5, 2.5); fs(c, '#f3e3ff', 1.5); c.beginPath(); c.arc(0, 0, 10, Math.PI, 0); c.closePath(); fs(c, '#b98cff', 1.6); c.fillStyle = '#f0e0ff'; circ(c, -4, -4, 1.8); c.fill(); circ(c, 3, -6, 1.5); c.fill(); circ(c, 5.5, -2.2, 1.2); c.fill(); break;
    case 'gear': { const p = []; for (let k = 0; k < 16; k++) { const a = k * TAU / 16, r = (k % 2) ? 7 : 10.5; p.push([Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r], [Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r]); } poly(c, p); fs(c, '#c9d2e0', 1.6); circ(c, 0, 0, 3.2); fs(c, '#5f6880', 1.3); break; }
    case 'vine': for (const lw of [4.6, 2.4]) { c.strokeStyle = lw > 4 ? OUT : '#4fd06a'; c.lineWidth = lw; c.beginPath(); c.moveTo(-8, 9); c.bezierCurveTo(-10, -4, 8, 4, 4, -10); c.stroke(); } for (const [lx, ly, r] of [[-7, 1, -0.6], [1, -1, 0.9], [6, -7, -0.3]]) { ell(c, lx, ly, 4.2, 2.2, r); fs(c, '#7be08a', 1.2); } break;
    case 'fossil': c.save(); c.rotate(-0.6); cluster(c, [[-8, -2.4, 3], [-8, 2.4, 3], [8, -2.4, 3], [8, 2.4, 3]], '#efe6d0', 0.8); rrect(c, -8, -2.4, 16, 4.8, 2); fs(c, '#efe6d0', 1.6); c.fillStyle = '#efe6d0'; c.fillRect(-9.5, -1.5, 19, 3); c.restore(); break;
    case 'sunstone': glowDot(c, 0, 0, 14, '#ffe36a', 0.6); poly(c, [[0, -10], [8, -5], [8, 5], [0, 10], [-8, 5], [-8, -5]]); fs(c, '#ffe36a', 1.6); c.fillStyle = 'rgba(255,255,255,0.65)'; poly(c, [[0, -10], [-8, -5], [-8, 1], [0, -3]]); c.fill(); c.fillStyle = '#ff9a2c'; poly(c, [[0, 10], [8, 5], [8, -1], [0, 3]]); c.fill(); break;
    case 'bubble': circ(c, 0, 0, 9.5); fs(c, 'rgba(159,232,255,0.8)', 1.6); c.strokeStyle = '#ffffff'; c.lineWidth = 1.8; c.beginPath(); c.arc(0, 0, 6.5, Math.PI * 1.05, Math.PI * 1.5); c.stroke(); circ(c, 8, -9, 2.2); fs(c, 'rgba(159,232,255,0.7)', 1); break;
    case 'kingclaw': glowDot(c, 0, 0, 14, '#ffd54a', 0.5); c.save(); c.rotate(-0.5); smooth(c, [[-9, 2], [-6, -6], [2, -9], [11, -6], [3, -4], [1, -1]], true); fs(c, '#ffd54a', 1.5); smooth(c, [[-9, 2], [0, 1], [11, 1], [5, 7], [-4, 8]], true); fs(c, '#e0a020', 1.5); circ(c, -5, 2, 1.6); fs(c, '#8f9ab0', 1); c.restore(); break;
    case 'mireheart': glowDot(c, 0, 0, 14, '#b6ff5a', 0.6); c.beginPath(); c.moveTo(0, 9); c.bezierCurveTo(-14, -1, -8, -12, 0, -5); c.bezierCurveTo(8, -12, 14, -1, 0, 9); fs(c, '#9be33a', 1.6); c.fillStyle = '#ffffff'; circ(c, -3.5, -3.5, 1.8); c.fill(); c.fillStyle = '#7a4fb8'; circ(c, 3, 1, 1.5); c.fill(); break;
    // ----- new recipes -----
    case 'spike': rrect(c, -10, 4, 20, 5.5, 2); fs(c, '#8f9ab0', 1.5); for (let k = -1; k <= 1; k++) { poly(c, [[k * 6.5 - 3.4, 4.5], [k * 6.5, -9 + Math.abs(k) * 3], [k * 6.5 + 3.4, 4.5]]); fs(c, '#ffd54a', 1.5); } break;
    case 'stomp': smooth(c, [[-6, -11], [3, -11], [4, -3], [9, 0], [9, 4], [-7, 4]], true); fs(c, '#7fd28a', 1.6); c.fillStyle = '#f4f1ea'; for (let k = 0; k < 3; k++) { poly(c, [[1.5 + k * 2.6, 4], [3 + k * 2.6, 0.6], [4.4 + k * 2.6, 4]]); c.fill(); } c.strokeStyle = '#ffe14a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-11, 7); c.lineTo(-7, 9.5); c.moveTo(-2, 8); c.lineTo(3, 10.5); c.moveTo(8, 9.5); c.lineTo(11.5, 7); c.stroke(); break;
    case 'phoenix': glowDot(c, 0, 0, 14, '#ff8a2c', 0.45); for (const s of [-1, 1]) { smooth(c, [[0, 2], [s * 5, -7], [s * 11, -9], [s * 9, -2], [s * 11, 3], [s * 5, 4]], true); fs(c, '#ff8a2c', 1.5); } smooth(c, [[0, -7], [3.2, 0], [0, 11], [-3.2, 0]], true); fs(c, '#ffe14a', 1.4); circ(c, 0, -7, 2.6); fs(c, '#ffd54a', 1.2); poly(c, [[1.6, -7.6], [5, -6.6], [1.6, -5.6]]); fs(c, '#ff5a3c', 0.8); break;
    case 'crown': poly(c, [[-10, 7], [-11, -6], [-5, 0], [0, -9], [5, 0], [11, -6], [10, 7]]); fs(c, '#ffd54a', 1.6); c.fillStyle = '#e0a020'; c.fillRect(-9.2, 3.4, 18.4, 2.6); for (const [gx, gy, gc] of [[-11, -6, '#ff5a6a'], [0, -9, '#5cecec'], [11, -6, '#ff5a6a']]) { circ(c, gx, gy, 1.9); fs(c, gc, 1); } break;
    case 'radar': circ(c, 0, 0, 10); fs(c, '#1f4a3a', 1.6); c.strokeStyle = '#5fe08a'; c.lineWidth = 1; circ(c, 0, 0, 6.2); c.stroke(); circ(c, 0, 0, 2.6); c.stroke(); c.fillStyle = 'rgba(95,224,138,0.45)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 9.4, -1.2, -0.3); c.closePath(); c.fill(); c.fillStyle = '#ffd54a'; circ(c, 4, 3.4, 1.6); c.fill(); break;
    case 'pip': poly(c, [[-3.4, -6.5], [0, -12], [3.4, -6.5]]); fs(c, '#ffd54a', 1.2); circ(c, 0, 1, 9); fs(c, '#8fd98a', 1.6); for (const s of [-1, 1]) { circ(c, s * 3.6, -0.8, 2.9); fs(c, '#ffffff', 1); circ(c, s * 3.6 + 0.6, -0.5, 1.6); c.fillStyle = OUT; c.fill(); } c.strokeStyle = OUT; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-2.6, 4.6); c.quadraticCurveTo(0, 7, 2.6, 4.6); c.stroke(); break;
    case 'breaker': c.save(); c.rotate(0.7); rrect(c, -1.7, -3, 3.4, 14, 1.5); fs(c, '#8a5a2c', 1.4); glowDot(c, 0, -6, 12, '#ffe36a', 0.5); rrect(c, -9, -11, 18, 9, 2.5); fs(c, '#ffd54a', 1.6); c.fillStyle = '#9be33a'; circ(c, 0, -6.5, 2.3); c.fill(); c.restore(); break;
    // ----- places on the map of the Titan Isles -----
    case 'titan': glowDot(c, 0, -9, 8, '#ff8a2c', 0.7); poly(c, [[-11, 9], [-3, -7], [3, -7], [11, 9]]); fs(c, '#6a5560', 1.6); c.fillStyle = '#ff8a2c'; poly(c, [[-3, -7], [3, -7], [2, -2], [0, 2], [-2, -3]]); c.fill(); break;
    case 'crater': ell(c, 0, 2, 10.5, 7); fs(c, '#6a5560', 1.6); ell(c, 0, 2, 6, 3.6); fs(c, '#ff8a2c', 1.2); c.fillStyle = '#ffe36a'; ell(c, 0, 2, 3, 1.6); c.fill(); break;
    case 'mire': ell(c, 0, 3, 10.5, 6); fs(c, '#6f7a4a', 1.6); c.fillStyle = '#9be33a'; ell(c, 0, 3, 7, 3.4); c.fill(); circ(c, -3, -4, 2.2); fs(c, '#b6ff5a', 1); circ(c, 3, -8, 1.5); fs(c, '#b6ff5a', 0.9); break;
    case 'scrap': poly(c, [[-11, 9], [-7, -1], [-1, -5], [6, -2], [11, 9]]); fs(c, '#8f9ab0', 1.6); c.strokeStyle = 'rgba(30,27,46,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-7, -1); c.lineTo(-2, 9); c.moveTo(6, -2); c.lineTo(3, 9); c.stroke(); circ(c, 4, -6, 4); fs(c, '#ffd54a', 1.4); circ(c, 4, -6, 1.4); c.fillStyle = OUT; c.fill(); break;
    case 'temple': rrect(c, -10, -9.5, 20, 3.8, 1); fs(c, '#d8cfb8', 1.4); for (const px of [-8, -1.7, 4.6]) { rrect(c, px, -5.6, 3.4, 12.4, 1); fs(c, '#efe6d0', 1.3); } rrect(c, -11, 6.6, 22, 3.2, 1); fs(c, '#d8cfb8', 1.4); break;
    case 'bones': circ(c, 0, -2, 8); fs(c, '#efe6d0', 1.6); rrect(c, -4.5, 3.5, 9, 5.5, 1.5); fs(c, '#efe6d0', 1.4); c.fillStyle = OUT; circ(c, -3.2, -2.5, 2.2); c.fill(); circ(c, 3.2, -2.5, 2.2); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1; c.beginPath(); c.moveTo(-1.5, 5); c.lineTo(-1.5, 9); c.moveTo(1.5, 5); c.lineTo(1.5, 9); c.stroke(); break;
    case 'atoll': ell(c, 0, 4, 11, 6); fs(c, '#f2dfa2', 1.6); c.fillStyle = '#5cc8e8'; ell(c, -1, 4, 6, 2.8); c.fill(); c.strokeStyle = '#8a5a2c'; c.lineWidth = 2; c.beginPath(); c.moveTo(6, 3); c.quadraticCurveTo(5, -3, 7, -7); c.stroke(); for (const r of [-0.9, -0.1, 0.7, 2.6]) { c.save(); c.translate(7, -7); c.rotate(r); ell(c, 4, 0, 4.5, 1.7); fs(c, '#5fb648', 1); c.restore(); } break;
    case 'core': glowDot(c, 0, 0, 14, '#ff3b3b', 0.6); poly(c, [[-8, 9], [-10, -3], [0, -10], [10, -3], [8, 9]]); fs(c, '#5f6880', 1.6); circ(c, 0, 0, 4.6); fs(c, '#ff3b3b', 1.4); c.fillStyle = '#ffffff'; circ(c, -1.4, -1.4, 1.2); c.fill(); break;
    default: circ(c, 0, 0, 5); fs(c, '#dfe5ee', 1.4);       // an icon we do not know: a plain dot
  }
  c.restore();
}
