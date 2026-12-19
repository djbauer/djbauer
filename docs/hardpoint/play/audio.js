/* HARDPOINT audio: synthesised sound effects and an adaptive soundtrack.
 * Web Audio only, no files. Browser-only (not loaded by the headless runner).
 */
(function (root) {
  'use strict';
  const A = {};
  let ctx = null, master, comp, sfxBus, musicBus, verbIn, noiseBuf, distCurve, softCurve;
  const store = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const saved = store ? JSON.parse(store.getItem('hp_audio') || '{}') : {};
  A.vol = { master: saved.master ?? 0.8, sfx: saved.sfx ?? 0.9, music: saved.music ?? 0.55 };
  A.muted = !!saved.muted;
  A.ready = () => !!ctx;

  function save() { if (store) store.setItem('hp_audio', JSON.stringify({ ...A.vol, muted: A.muted })); }

  A.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = A.muted ? 0 : A.vol.master;
    sfxBus = ctx.createGain(); sfxBus.gain.value = A.vol.sfx;
    musicBus = ctx.createGain(); musicBus.gain.value = A.vol.music;
    sfxBus.connect(comp); musicBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    // reverb from a generated impulse
    const conv = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    conv.buffer = ir;
    verbIn = ctx.createGain(); verbIn.gain.value = 0.35;
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.6;
    verbIn.connect(conv); conv.connect(verbOut); verbOut.connect(comp);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    distCurve = curve(28); softCurve = curve(6);
    Music.setup();
  };
  function curve(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
    return c;
  }
  A.setVol = function (k, v) {
    A.vol[k] = v; save();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (k === 'master') master.gain.setTargetAtTime(A.muted ? 0 : v, t, 0.05);
    if (k === 'sfx') sfxBus.gain.setTargetAtTime(v, t, 0.05);
    if (k === 'music') musicBus.gain.setTargetAtTime(v, t, 0.05);
  };
  A.toggleMute = function () {
    A.muted = !A.muted; save();
    if (ctx) master.gain.setTargetAtTime(A.muted ? 0 : A.vol.master, ctx.currentTime, 0.05);
    return A.muted;
  };

  // ---------------------------------------------------------- building blocks
  function out(pan, wet) {
    const g = ctx.createGain();
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
    node.connect(sfxBus);
    if (wet) { const s = ctx.createGain(); s.gain.value = wet; node.connect(s); s.connect(verbIn); }
    return g;
  }
  function env(g, t, a, peak, d, sustain) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    if (sustain) g.gain.setValueAtTime(peak, t + a + sustain);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + (sustain || 0) + d);
  }
  function tone(type, f0, f1, t, dur, dest, peak, a) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    env(g, t, a || 0.004, peak, dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function noise(t, dur, type, f0, f1, q, dest, peak, a) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); env(g, t, a || 0.003, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    return f;
  }
  function shaper(dest, c) { const w = ctx.createWaveShaper(); w.curve = c || distCurve; w.oversample = '2x'; w.connect(dest); return w; }

  // throttle: stop the same sound stacking up
  const last = {};
  let voices = 0;
  function ok(key, gap) {
    if (!ctx || A.muted) return false;
    const now = ctx.currentTime;
    if (last[key] && now - last[key] < gap) return false;
    if (voices > 48) return false;
    last[key] = now; voices++; setTimeout(() => { voices--; }, 600);
    return true;
  }
  const T = () => ctx.currentTime + 0.01;

  // ---------------------------------------------------------- effects
  const S = {};
  S.click = () => { if (!ok('click', 0.03)) return; const t = T(); const o = out(0); tone('square', 1400, 900, t, 0.04, o, 0.08); };
  S.hover = () => { if (!ok('hover', 0.05)) return; const t = T(); const o = out(0); tone('sine', 2200, 2000, t, 0.03, o, 0.03); };
  S.select = () => { if (!ok('select', 0.05)) return; const t = T(); const o = out(0); tone('triangle', 660, 660, t, 0.06, o, 0.12); tone('triangle', 990, 990, t + 0.06, 0.09, o, 0.1); };
  S.deny = () => { if (!ok('deny', 0.1)) return; const t = T(); const o = out(0); tone('square', 180, 140, t, 0.18, shaper(o, softCurve), 0.12); };
  S.deploy = () => { // dropship klaxon + servo surge
    if (!ok('deploy', 0.5)) return; const t = T(); const o = out(0, 0.4);
    for (let i = 0; i < 3; i++) { tone('sawtooth', 520, 520, t + i * 0.32, 0.2, shaper(o, softCurve), 0.12); tone('sawtooth', 390, 390, t + i * 0.32 + 0.16, 0.16, shaper(o, softCurve), 0.1); }
    tone('sine', 40, 90, t + 0.9, 1.0, o, 0.5, 0.3);
    noise(t + 0.9, 1.0, 'bandpass', 300, 2400, 3, o, 0.12, 0.4);
  };

  S.step = (size, pan) => { // footstep: weight you can feel
    if (!ok('step' + Math.round(pan * 4), 0.09)) return;
    const t = T(); const o = out(pan * 0.7, 0.05);
    const k = Math.min(1, size / 22);
    tone('sine', 85 - 35 * k, 32, t, 0.18 + 0.12 * k, o, 0.22 + 0.4 * k);
    noise(t, 0.08, 'lowpass', 500, 120, 1, o, 0.12 + 0.15 * k);
    if (Math.random() < 0.35) noise(t + 0.03, 0.12, 'bandpass', 1800, 900, 6, o, 0.03); // hydraulic hiss
  };
  S.laser = (pan, heavy, pitch) => {
    if (!ok('laser', 0.035)) return;
    const t = T(); const o = out(pan, 0.2); pitch = pitch || 1;
    const d = heavy ? 0.38 : 0.2;
    const sh = shaper(o, softCurve);
    tone('sawtooth', 2400 * pitch, 260 * pitch, t, d, sh, heavy ? 0.2 : 0.13);
    tone('square', 1210 * pitch, 140 * pitch, t, d * 0.9, sh, heavy ? 0.08 : 0.05);
    tone('sine', heavy ? 120 : 220, 60, t, d, o, heavy ? 0.3 : 0.12);
    noise(t, d * 0.8, 'highpass', 5000, 3000, 1, o, 0.05);
  };
  S.arc = (pan) => {
    if (!ok('arc', 0.06)) return;
    const t = T(); const o = out(pan, 0.35);
    const sh = shaper(o);
    const osc = tone('sawtooth', 900, 120, t, 0.45, sh, 0.16);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.type = 'square'; lfo.frequency.value = 37; lg.gain.value = 300;
    lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + 0.5);
    for (let i = 0; i < 6; i++) noise(t + Math.random() * 0.35, 0.03, 'highpass', 3000, 3000, 1, o, 0.12);
    tone('sine', 90, 40, t, 0.5, o, 0.35);
  };
  S.gun = (pan, heavy, n, gap) => { // autocannon / rivet / tank burst
    if (!ok('gun', 0.05)) return;
    const t = T(); const o = out(pan, 0.12);
    const sh = shaper(o);
    for (let i = 0; i < n; i++) {
      const ti = t + i * gap;
      noise(ti, heavy ? 0.09 : 0.06, 'bandpass', heavy ? 900 : 1500, 300, 1.2, sh, heavy ? 0.5 : 0.32);
      tone('sine', heavy ? 140 : 190, 45, ti, heavy ? 0.12 : 0.08, o, heavy ? 0.5 : 0.3);
      tone('square', 2600, 1200, ti, 0.015, o, 0.04); // mechanism tick
    }
  };
  S.railCharge = (pan) => {
    if (!ok('rcharge', 0.2)) return;
    const t = T(); const o = out(pan, 0.2);
    tone('sine', 180, 2400, t, 0.8, o, 0.1, 0.6);
    tone('sawtooth', 90, 1200, t, 0.8, shaper(o, softCurve), 0.04, 0.6);
  };
  S.rail = (pan) => {
    if (!ok('rail', 0.1)) return;
    const t = T(); const o = out(pan, 0.45);
    noise(t, 0.05, 'highpass', 4000, 2000, 1, o, 0.7);
    tone('square', 3200, 200, t, 0.12, shaper(o), 0.15);
    tone('sine', 70, 28, t, 0.7, o, 0.7);
    noise(t + 0.02, 0.6, 'lowpass', 1400, 120, 1, o, 0.2);
  };
  S.missiles = (pan, n, big) => {
    if (!ok('msl', 0.08)) return;
    const t = T(); const o = out(pan, 0.25);
    const k = Math.min(n, 6);
    for (let i = 0; i < k; i++) {
      const ti = t + i * 0.06;
      noise(ti, 0.5, 'bandpass', 500, 2600, 2.5, o, big ? 0.12 : 0.15, 0.01);
      tone('sine', 160, 70, ti, 0.1, o, 0.15);
    }
  };
  S.flame = (pan) => {
    if (!ok('flame', 0.12)) return;
    const t = T(); const o = out(pan, 0.15);
    const f = noise(t, 0.55, 'lowpass', 1400, 500, 0.8, shaper(o, softCurve), 0.32, 0.03);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 14; lg.gain.value = 400; lfo.connect(lg); lg.connect(f.frequency); lfo.start(t); lfo.stop(t + 0.6);
    tone('sine', 60, 50, t, 0.5, o, 0.2, 0.05);
  };
  S.melee = (pan) => { // a struck bell of steel
    if (!ok('melee', 0.08)) return;
    const t = T(); const o = out(pan, 0.5);
    [173, 412, 779, 1342, 2117].forEach((f, i) => tone('sine', f, f * 0.98, t, 0.9 - i * 0.13, o, 0.18 - i * 0.025));
    tone('sine', 110, 40, t, 0.25, o, 0.6);
    noise(t, 0.12, 'bandpass', 2400, 800, 1.5, o, 0.4);
  };
  S.impact = (pan, big) => {
    if (!ok('impact', 0.03)) return;
    const t = T(); const o = out(pan, 0.08);
    const f = 500 + Math.random() * 600;
    tone('sine', f, f * 0.9, t, 0.18, o, big ? 0.1 : 0.06);
    tone('sine', f * 2.37, f * 2.2, t, 0.12, o, big ? 0.06 : 0.04);
    noise(t, 0.05, 'bandpass', 3000, 1500, 2, o, big ? 0.2 : 0.12);
  };
  S.crunch = (pan) => { // a body part tearing off
    if (!ok('crunch', 0.1)) return;
    const t = T(); const o = out(pan, 0.3);
    noise(t, 0.35, 'lowpass', 2600, 200, 1, shaper(o), 0.5);
    tone('sawtooth', 220, 50, t, 0.3, shaper(o), 0.2);
    for (let i = 0; i < 5; i++) noise(t + 0.05 + Math.random() * 0.3, 0.02, 'highpass', 4000, 4000, 1, o, 0.15);
  };
  S.explosion = (pan, size) => {
    if (!ok('boom', 0.08)) return;
    const t = T(); const k = Math.min(1.4, (size || 15) / 18);
    const o = out(pan * 0.6, 0.6);
    tone('sine', 70, 22, t, 0.9 * k + 0.3, o, 0.9);
    tone('triangle', 120, 30, t, 0.5 * k, shaper(o), 0.3);
    noise(t, 1.4 * k + 0.2, 'lowpass', 2400, 90, 0.7, shaper(o, softCurve), 0.7);
    for (let i = 0; i < 10; i++) noise(t + 0.1 + Math.random() * 0.9 * k, 0.025, 'highpass', 2500 + Math.random() * 3000, 2000, 1, o, 0.14); // debris crackle
  };
  S.cookoff = (pan) => {
    if (!ok('cook', 0.2)) return;
    const t = T(); const o = out(pan, 0.4);
    for (let i = 0; i < 8; i++) {
      const ti = t + i * 0.07 + Math.random() * 0.04;
      noise(ti, 0.1, 'bandpass', 1200, 400, 1, shaper(o), 0.35);
      tone('sine', 120, 40, ti, 0.12, o, 0.3);
    }
  };
  S.alarm = () => {
    if (!ok('alarm', 0.6)) return;
    const t = T(); const o = out(0);
    for (let i = 0; i < 4; i++) tone('square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, t + i * 0.13, 0.11, o, 0.05);
  };
  S.powerDown = (pan) => {
    if (!ok('pdown', 0.2)) return;
    const t = T(); const o = out(pan, 0.2);
    tone('sawtooth', 420, 35, t, 1.3, shaper(o, softCurve), 0.12);
    tone('sine', 210, 20, t, 1.3, o, 0.15);
  };
  S.powerUp = (pan) => {
    if (!ok('pup', 0.2)) return;
    const t = T(); const o = out(pan, 0.2);
    tone('sawtooth', 40, 380, t, 0.9, shaper(o, softCurve), 0.08, 0.6);
    tone('sine', 880, 880, t + 0.9, 0.12, o, 0.06);
  };
  S.eject = (pan) => {
    if (!ok('eject', 0.2)) return;
    const t = T(); const o = out(pan, 0.3);
    noise(t, 0.04, 'highpass', 3000, 3000, 1, o, 0.4); // bolts
    noise(t + 0.03, 0.9, 'bandpass', 600, 3000, 2, o, 0.18, 0.05); // rocket
    tone('sine', 300, 900, t + 0.03, 0.9, o, 0.05);
  };
  S.jets = (pan) => {
    if (!ok('jets', 0.2)) return;
    const t = T(); const o = out(pan, 0.25);
    noise(t, 1.0, 'bandpass', 350, 700, 1.5, shaper(o, softCurve), 0.3, 0.12);
    noise(t, 1.0, 'highpass', 3000, 2000, 1, o, 0.06, 0.1);
  };
  S.land = (pan, size) => {
    if (!ok('land', 0.15)) return;
    const t = T(); const o = out(pan, 0.3);
    tone('sine', 70, 24, t, 0.6, o, 0.8);
    noise(t, 0.4, 'lowpass', 900, 100, 1, o, 0.4);
    S.melee(pan);
  };
  S.whistle = (pan) => {
    if (!ok('whistle', 0.5)) return;
    const t = T(); const o = out(pan, 0.4);
    tone('sine', 2100, 500, t, 2.3, o, 0.06, 0.3);
    tone('sine', 2120, 505, t, 2.3, o, 0.04, 0.3);
  };
  S.radio = (pan) => {
    if (!ok('radio', 0.25)) return;
    const t = T(); const o = out(pan * 0.3);
    noise(t, 0.06, 'bandpass', 2200, 2200, 4, o, 0.12); // squelch
    tone('square', 1800, 1800, t, 0.015, o, 0.05);
    for (let i = 0; i < 6; i++) { // clipped voice babble
      const f = 300 + Math.random() * 500;
      const ti = t + 0.08 + i * 0.07;
      const g = ctx.createGain(); env(g, ti, 0.01, 0.035, 0.06);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.5;
      const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(f, ti); os.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.4), ti + 0.07);
      os.connect(bp); bp.connect(g); g.connect(o); os.start(ti); os.stop(ti + 0.09);
    }
    noise(t + 0.55, 0.05, 'bandpass', 2200, 2200, 4, o, 0.08); // release
  };
  S.weld = (pan) => { // jury-rig: clank and sparks
    if (!ok('weld', 0.2)) return;
    const t = T(); const o = out(pan, 0.2);
    tone('square', 700, 650, t, 0.05, o, 0.1); tone('square', 900, 850, t + 0.12, 0.05, o, 0.1);
    for (let i = 0; i < 8; i++) noise(t + 0.2 + i * 0.03, 0.02, 'highpass', 6000, 6000, 1, o, 0.08);
  };
  S.ability = (pan) => {
    if (!ok('abil', 0.2)) return;
    const t = T(); const o = out(pan, 0.3);
    tone('triangle', 440, 440, t, 0.1, o, 0.08); tone('triangle', 660, 660, t + 0.08, 0.1, o, 0.08); tone('triangle', 880, 880, t + 0.16, 0.2, o, 0.08);
  };
  S.drone = (pan) => {
    if (!ok('drn', 0.06)) return;
    const t = T(); const o = out(pan, 0.1);
    tone('sine', 3000, 1800, t, 0.06, o, 0.04);
  };
  S.mortar = (pan) => { // smoke mortar: a deep thump, then the shell whistling out
    if (!ok('mortar', 0.2)) return;
    const t = T(); const o = out(pan, 0.4);
    tone('sine', 110, 38, t, 0.35, o, 0.8); noise(t, 0.12, 'lowpass', 900, 200, 1, o, 0.5);
    tone('sine', 900, 1700, t + 0.1, 0.5, o, 0.035, 0.2);
  };
  S.puff = (pan) => { // smoke shell bursting
    if (!ok('puff', 0.15)) return;
    const t = T(); const o = out(pan, 0.5);
    noise(t, 1.4, 'bandpass', 700, 250, 0.8, o, 0.35, 0.03); tone('sine', 90, 45, t, 0.3, o, 0.4);
    noise(t, 2.2, 'highpass', 4000, 2500, 1, o, 0.04, 0.2);
  };
  S.crackle = (pan) => { // burning woods
    if (!ok('crackle', 0.35)) return;
    const t = T(); const o = out(pan, 0.2);
    noise(t, 0.5, 'lowpass', 500, 300, 0.7, o, 0.09, 0.1);
    for (let i = 0; i < 7; i++) noise(t + Math.random() * 0.45, 0.012 + Math.random() * 0.02, 'highpass', 1800 + Math.random() * 3000, 1500, 1, o, 0.1 + Math.random() * 0.1);
  };
  S.capture = (good) => {
    if (!ok('capture', 0.3)) return;
    const t = T(); const o = out(0, 0.4);
    const f = good ? [523, 659, 784] : [440, 370, 311];
    f.forEach((x, i) => tone('triangle', x, x, t + i * 0.11, 0.35, o, 0.1));
  };
  // wind bed: a looping filtered noise whose level follows the wind strength
  let windNode = null;
  A.wind = function (str) {
    if (!ctx) return;
    if (!windNode) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = 0;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 180; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start();
      windNode = g;
    }
    windNode.gain.setTargetAtTime([0, 0.02, 0.05, 0.1][str] || 0, ctx.currentTime, 0.8);
  };
  S.thunder = (pan) => {
    if (!ok('thunder', 0.6)) return;
    const t = T(); const o = out(pan * 0.4, 0.8);
    noise(t, 0.08, 'highpass', 2500, 1500, 1, o, 0.5);
    noise(t + 0.03, 2.6, 'lowpass', 500, 60, 0.8, shaper(o, softCurve), 0.8, 0.02);
    tone('sine', 60, 24, t + 0.03, 2.2, o, 0.7);
    for (let i = 0; i < 5; i++) noise(t + 0.4 + Math.random() * 1.6, 0.25, 'lowpass', 300, 80, 1, o, 0.3);
  };
  let rainNode = null;
  A.rain = function (on) {
    if (!ctx) return;
    if (!rainNode) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800;
      const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 7000;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(f2); f2.connect(g); g.connect(sfxBus); s.start();
      rainNode = g;
    }
    rainNode.gain.setTargetAtTime(on ? 0.06 : 0, ctx.currentTime, 0.8);
  };
  A.sfx = S;

  // ---------------------------------------------------------- music
  // Each faction: tempo, key, chords (semitones from root), patterns (16 steps), colours.
  const THEMES = {
    dir: { bpm: 108, root: 50, chords: [[0, 3, 7, 10], [-2, 2, 5, 9], [-4, 0, 3, 7], [-5, -1, 2, 5]],
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', hat2: 'xxxxxxxxxxxxxxxx',
      bass: 'x..x..x.x..x..x.', arp: 'x.x.x.x.x.x.x.x.', arpType: 'triangle', lead: 'square', perc: null, padType: 'sawtooth', padCut: 1400 },
    holds: { bpm: 96, root: 45, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]],
      kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', hat2: 'xxxxxxxxxxxxxxxx',
      bass: 'x.......x.x.....', arp: 'x..x..x.x..x..x.', arpType: 'pluck', lead: 'pluck', perc: 'clap', padType: 'triangle', padCut: 1100 },
    ash: { bpm: 124, root: 40, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5]],
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', hat2: 'x.xxx.xxx.xxx.xx',
      bass: 'xxx.xx.xxxx.xx.x', arp: 'x...x...x...x.x.', arpType: 'sawtooth', lead: 'dist', perc: 'anvil', padType: 'sawtooth', padCut: 800 },
    unb: { bpm: 92, root: 49, chords: [[0, 3, 7], [1, 4, 8], [-1, 3, 6], [0, 3, 6]],
      kick: 'x......x..x.....', snare: '....x.......x..x', hat: '..x..x....x..x..', hat2: 'x.x.xx.x.xx.x.x.',
      bass: 'x.......x..x....', arp: 'x...x..x..x...x.', arpType: 'bell', lead: 'bell', perc: 'glitch', padType: 'choir', padCut: 1200 },
  };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  const Music = {
    theme: 'dir', level: -1, playing: false, step: 0, next: 0, timer: null, layers: null,
    setup() {
      const mk = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(musicBus); return g; };
      this.layers = { pad: mk(), drums: mk(), bass: mk(), arp: mk(), lead: mk() };
      // a short ping-pong delay for arps and leads
      const dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain();
      dl.delayTime.value = 0.28; fb.gain.value = 0.32; wet.gain.value = 0.3;
      dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(musicBus);
      this.delay = dl;
      const vs = ctx.createGain(); vs.gain.value = 0.25; vs.connect(verbIn); this.verbSend = vs;
      this.layers.pad.connect(vs); this.layers.lead.connect(vs);
    },
    setTheme(id) { if (THEMES[id]) this.theme = id; },
    // 0 = hangar (ambient), 1 = battle, 2 = desperate
    setLevel(lv) {
      if (!ctx) return;
      this.level = lv;
      const t = ctx.currentTime;
      const L = this.layers;
      const set = (g, v) => g.gain.setTargetAtTime(v, t, 0.6);
      set(L.pad, lv >= 0 ? 0.22 : 0);
      set(L.arp, lv === 0 ? 0.12 : lv >= 1 ? 0.1 : 0);
      set(L.drums, lv >= 1 ? 0.55 : 0);
      set(L.bass, lv >= 1 ? 0.4 : lv === 0 ? 0.12 : 0);
      set(L.lead, lv >= 2 ? 0.16 : 0);
      if (lv >= 0 && !this.playing) this.start();
    },
    start() {
      if (!ctx || this.playing) return;
      this.playing = true; this.step = 0; this.next = ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.tick(), 25);
    },
    stop() { this.playing = false; clearInterval(this.timer); this.timer = null; this.setLevel(-1); },
    tick() {
      if (!ctx) return;
      const th = THEMES[this.theme];
      const spb = 60 / th.bpm / 4; // seconds per 16th
      while (this.next < ctx.currentTime + 0.15) { this.play(th, this.step, this.next, spb); this.step++; this.next += spb; }
    },
    play(th, step, t, spb) {
      const L = this.layers, s = step % 16, bar = Math.floor(step / 16);
      const ch = th.chords[bar % th.chords.length];
      const root = th.root;
      const lv = this.level;
      // pad: new chord each bar
      if (s === 0) ch.forEach((iv, i) => this.pad(th, mtof(root + 12 + iv), t, spb * 16, i));
      // drums
      if (lv >= 1) {
        if (th.kick[s] === 'x') this.kick(t, th);
        if (th.snare[s] === 'x') this.snare(t, th);
        const hp = lv >= 2 ? th.hat2 : th.hat;
        if (hp[s] === 'x') this.hat(t, s % 4 === 2 ? 0.07 : 0.04);
        if (th.perc === 'anvil' && s === 14 && bar % 2 === 1) this.anvil(t);
        if (th.perc === 'clap' && (s === 4 || s === 12)) this.clap(t);
        if (th.perc === 'glitch' && ((step * 7919) % 13) < 2) this.glitch(t);
      } else if (lv === 0 && s === 0 && bar % 2 === 0) this.kick(t, th, 0.25);
      // bass
      if (th.bass[s] === 'x' && lv >= 0) {
        const n = root + ch[0] + (s >= 8 && th.bass === THEMES.ash.bass && s % 3 === 0 ? 12 : 0);
        this.bass(th, mtof(n), t, spb * (lv >= 1 ? 1.6 : 3));
      }
      // arp
      if (th.arp[s] === 'x') {
        const idx = (step * 3 + bar) % ch.length;
        const oct = (Math.floor(step / 2) % 2) ? 24 : 12;
        this.arp(th, mtof(root + oct + ch[idx]), t, spb * 1.5);
      }
      // lead: a simple motif on top when it gets desperate
      if (lv >= 2 && (s === 0 || s === 6 || s === 10)) {
        const motif = [0, 2, 1, 0, 2, 3, 1, 2];
        const n = root + 24 + ch[motif[(bar * 3 + s) % motif.length] % ch.length];
        this.lead(th, mtof(n), t, spb * (s === 0 ? 5 : 3));
      }
    },
    pad(th, f, t, dur, i) {
      const L = this.layers;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.05);
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = th.padCut; flt.Q.value = 0.7;
      if (th.padType === 'choir') { // formant pad: sounds like distant voices
        flt.type = 'bandpass'; flt.frequency.value = [700, 1100, 850, 1300][i % 4]; flt.Q.value = 4;
      }
      g.connect(L.pad); flt.connect(g);
      [-7, 0, 7].forEach(dt => {
        const o = ctx.createOscillator(); o.type = th.padType === 'choir' ? 'sawtooth' : th.padType;
        o.frequency.value = f; o.detune.value = dt + (Math.random() - 0.5) * 4;
        if (th.padType === 'choir') { const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 5 + Math.random(); vg.gain.value = 6; v.connect(vg); vg.connect(o.detune); v.start(t); v.stop(t + dur * 1.1); }
        o.connect(flt); o.start(t); o.stop(t + dur * 1.1);
      });
    },
    kick(t, th, v) {
      const g = ctx.createGain(); env(g, t, 0.002, (v || 1) * (th === THEMES.ash ? 1 : 0.85), 0.32);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      o.connect(g); g.connect(this.layers.drums); o.start(t); o.stop(t + 0.4);
      if (th === THEMES.ash) { const w = shaper(this.layers.drums); const g2 = ctx.createGain(); env(g2, t, 0.002, 0.3, 0.15); o.connect(g2); g2.connect(w); }
    },
    snare(t, th) {
      const D = this.layers.drums;
      const s = ctx.createBufferSource(); s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = th === THEMES.holds ? 1200 : 1900; f.Q.value = 0.8;
      const g = ctx.createGain(); env(g, t, 0.002, 0.45, th === THEMES.ash ? 0.25 : 0.16);
      s.connect(f); f.connect(g); g.connect(D); s.start(t, Math.random()); s.stop(t + 0.3);
      const vs = ctx.createGain(); vs.gain.value = 0.4; g.connect(vs); vs.connect(verbIn);
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      const og = ctx.createGain(); env(og, t, 0.002, 0.25, 0.08); o.connect(og); og.connect(D); o.start(t); o.stop(t + 0.12);
    },
    hat(t, v) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8000;
      const g = ctx.createGain(); env(g, t, 0.001, v * 1.4, 0.04);
      s.connect(f); f.connect(g); g.connect(this.layers.drums); s.start(t, Math.random()); s.stop(t + 0.06);
    },
    clap(t) {
      for (let i = 0; i < 3; i++) {
        const s = ctx.createBufferSource(); s.buffer = noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2;
        const g = ctx.createGain(); env(g, t + i * 0.012, 0.001, 0.25, 0.09);
        s.connect(f); f.connect(g); g.connect(this.layers.drums); s.start(t + i * 0.012, Math.random()); s.stop(t + 0.15);
      }
    },
    anvil(t) {
      [311, 742, 1187, 1663].forEach((f, i) => {
        const o = ctx.createOscillator(); o.frequency.value = f;
        const g = ctx.createGain(); env(g, t, 0.001, 0.12 - i * 0.02, 0.7 - i * 0.12);
        o.connect(g); g.connect(this.layers.drums); g.connect(this.verbSend); o.start(t); o.stop(t + 0.8);
      });
    },
    glitch(t) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(2000 + Math.random() * 3000, t);
      const g = ctx.createGain(); env(g, t, 0.001, 0.04, 0.03);
      o.connect(g); g.connect(this.layers.drums); o.start(t); o.stop(t + 0.05);
    },
    bass(th, f, t, dur) {
      const L = this.layers;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 6;
      flt.frequency.setValueAtTime(th === THEMES.ash ? 1400 : 900, t); flt.frequency.exponentialRampToValueAtTime(140, t + dur);
      const g = ctx.createGain(); env(g, t, 0.005, 0.35, dur);
      let dest = g;
      if (th === THEMES.ash) dest = shaper(g);
      flt.connect(dest); g.connect(L.bass);
      [0, 7].forEach(dt => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(flt); o.start(t); o.stop(t + dur + 0.05); });
      const sub = ctx.createOscillator(); sub.frequency.value = f / 2; const sg = ctx.createGain(); env(sg, t, 0.005, 0.3, dur); sub.connect(sg); sg.connect(L.bass); sub.start(t); sub.stop(t + dur + 0.05);
    },
    voice(type, f, t, dur, dest, peak) {
      if (type === 'pluck') { // twangy pluck: bright saw closing fast
        const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 3; flt.frequency.setValueAtTime(4000, t); flt.frequency.exponentialRampToValueAtTime(400, t + 0.25);
        const g = ctx.createGain(); env(g, t, 0.002, peak, dur * 1.4);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(flt); flt.connect(g); g.connect(dest); o.start(t); o.stop(t + dur * 1.6);
        return g;
      }
      if (type === 'bell') {
        const g = ctx.createGain(); env(g, t, 0.003, peak, dur * 2);
        [1, 2.76, 5.4].forEach((m, i) => { const o = ctx.createOscillator(); o.frequency.value = f * m; const og = ctx.createGain(); og.gain.value = [1, 0.4, 0.15][i]; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur * 2.2); });
        g.connect(dest); return g;
      }
      const g = ctx.createGain(); env(g, t, 0.004, peak, dur);
      const o = ctx.createOscillator(); o.type = type === 'dist' ? 'sawtooth' : type; o.frequency.value = f;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 2600;
      if (type === 'dist') { o.connect(flt); flt.connect(shaper(g)); } else { o.connect(flt); flt.connect(g); }
      g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
      return g;
    },
    arp(th, f, t, dur) { const g = this.voice(th.arpType, f, t, dur, this.layers.arp, 0.18); g.connect(this.delay); },
    lead(th, f, t, dur) { const g = this.voice(th.lead, f, t, dur, this.layers.lead, 0.22); g.connect(this.delay); },
  };
  A.music = Music;

  // stings
  A.victory = function (theme) {
    if (!ctx || A.muted) return;
    const th = THEMES[theme] || THEMES.dir; const t = T();
    const o = out(0, 0.5);
    [0, 4, 7, 12, 16].forEach((iv, i) => tone('sawtooth', mtof(th.root + 12 + iv), mtof(th.root + 12 + iv), t + i * 0.12, 1.4 - i * 0.12, shaper(o, softCurve), 0.07));
    tone('sine', mtof(th.root), mtof(th.root), t, 2, o, 0.3, 0.05);
  };
  A.defeat = function (theme) {
    if (!ctx || A.muted) return;
    const th = THEMES[theme] || THEMES.dir; const t = T();
    const o = out(0, 0.5);
    [12, 10, 7, 3, 0].forEach((iv, i) => tone('triangle', mtof(th.root + 12 + iv), mtof(th.root + 12 + iv) * 0.97, t + i * 0.22, 1.2, o, 0.1));
    tone('sine', mtof(th.root - 12), mtof(th.root - 14), t + 0.4, 2.5, o, 0.35, 0.2);
  };

  root.HPAudio = A;
})(typeof self !== 'undefined' ? self : this);
