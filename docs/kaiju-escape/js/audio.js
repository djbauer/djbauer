'use strict';
// ============================================================
//  audio.js - every sound in the game is made by the computer
//  right here, so there are no sound files to download.
//   * sfx('boom')        plays a sound effect
//   * setMusic('battle') switches the background music
//  The music is a tiny "step sequencer": each tune is written
//  as rows of notes, sixteen steps to a bar.
// ============================================================

const Snd = { ctx: null, ready: false, theme: null, themeName: '', step: 0, nextT: 0, themeGain: null, beam: null, last: {} };

function audioInit() {
  if (Snd.ctx) { if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    const ac = Snd.ctx = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    Snd.master = ac.createGain(); Snd.master.gain.value = 0.9;
    Snd.master.connect(comp); comp.connect(ac.destination);
    Snd.sfxBus = ac.createGain(); Snd.musBus = ac.createGain();
    Snd.sfxBus.connect(Snd.master); Snd.musBus.connect(Snd.master);
    // a simple echoey room (reverb) made from fading noise
    const len = Math.floor(ac.sampleRate * 1.9), imp = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = imp.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    Snd.rev = ac.createConvolver(); Snd.rev.buffer = imp;
    const revOut = ac.createGain(); revOut.gain.value = 0.5; Snd.rev.connect(revOut); revOut.connect(Snd.master);
    // noise for explosions, wind and drums
    const nl = ac.sampleRate * 2, nb = ac.createBuffer(1, nl, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    Snd.noise = nb;
    // crunchy distortion for roars
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 5); }
    Snd.curve = curve;
    Snd.ready = true;
    setVolumes();
    if (Snd.wantTheme) { const w = Snd.wantTheme; Snd.wantTheme = null; setMusic(w); }
    if (!Snd.timer) Snd.timer = setInterval(audioTick, 70);
  } catch (e) { Snd.ready = false; }
}
function setVolumes() {
  if (!Snd.ready) return;
  const s = G.settings || { sfx: 0.8, music: 0.6 };
  Snd.sfxBus.gain.value = s.sfx; Snd.musBus.gain.value = s.music * 0.55;
}

// ---------- building blocks ----------
// A beep that can slide in pitch. o: f, f2, type, dur, vol, a(ttack), delay, lp, rev, dest, vib
function tone(o) {
  const ac = Snd.ctx, t0 = ac.currentTime + (o.delay || 0), dur = o.dur || 0.2;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f, t0);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + dur);
  if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibAmt || o.f * 0.06; l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t0 + dur + 0.05); }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(o.vol || 0.3, t0 + (o.a || 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = osc;
  if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; }
  if (o.dist) { const ws = ac.createWaveShaper(); ws.curve = Snd.curve; node.connect(ws); node = ws; }
  node.connect(g);
  const dest = o.dest || Snd.sfxBus;
  g.connect(dest);
  if (o.rev) { const s = ac.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(Snd.rev); }
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
// A burst of hiss pushed through a filter. o: dur, vol, f, f2, q, type, delay, a, rev, dest
function hiss(o) {
  const ac = Snd.ctx, t0 = ac.currentTime + (o.delay || 0), dur = o.dur || 0.2;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = Snd.noise; src.loop = true;
  f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8;
  f.frequency.setValueAtTime(o.f || 1000, t0);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(o.vol || 0.3, t0 + (o.a || 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g);
  g.connect(o.dest || Snd.sfxBus);
  if (o.rev) { const s = ac.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(Snd.rev); }
  src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
}

// ---------- sound effects ----------
const SFX = {
  click:   () => { tone({ f: 700, f2: 900, dur: 0.05, vol: 0.18, type: 'triangle' }); },
  deny:    () => { tone({ f: 180, f2: 120, dur: 0.14, vol: 0.2, type: 'square', lp: 900 }); },
  swing:   () => { hiss({ type: 'bandpass', f: 500, f2: 1800, dur: 0.13, vol: 0.2, q: 1.5 }); },
  hit:     () => { hiss({ type: 'bandpass', f: 1100, f2: 300, dur: 0.09, vol: 0.4 }); tone({ f: 170, f2: 60, dur: 0.1, vol: 0.35, type: 'square', lp: 800 }); },
  heavy:   () => { hiss({ f: 700, f2: 70, dur: 0.3, vol: 0.55 }); tone({ f: 120, f2: 32, dur: 0.35, vol: 0.6 }); },
  tree:    () => { hiss({ type: 'bandpass', f: 2200, f2: 500, dur: 0.16, vol: 0.32, q: 1.2 }); tone({ f: 330, f2: 110, dur: 0.12, vol: 0.2, type: 'triangle' }); hiss({ type: 'highpass', f: 3000, dur: 0.28, vol: 0.1, delay: 0.05 }); },
  rock:    () => { hiss({ type: 'bandpass', f: 700, f2: 180, dur: 0.22, vol: 0.45 }); tone({ f: 95, f2: 45, dur: 0.2, vol: 0.4, type: 'square', lp: 500 }); },
  crystal: () => { for (let k = 0; k < 4; k++) tone({ f: 1500 + Math.random() * 2200, dur: 0.28, vol: 0.11, delay: k * 0.03, rev: 0.5 }); hiss({ type: 'highpass', f: 4000, dur: 0.12, vol: 0.14 }); },
  glass:   () => { hiss({ type: 'highpass', f: 3500, dur: 0.35, vol: 0.2 }); for (let k = 0; k < 5; k++) tone({ f: 2000 + Math.random() * 3000, dur: 0.12, vol: 0.06, delay: Math.random() * 0.2 }); },
  crumble: () => { hiss({ f: 500, f2: 50, dur: 0.9, vol: 0.55, rev: 0.25 }); tone({ f: 75, f2: 28, dur: 0.8, vol: 0.5 }); for (let k = 0; k < 6; k++) hiss({ type: 'bandpass', f: 400 + Math.random() * 1200, dur: 0.06, vol: 0.18, delay: 0.12 + Math.random() * 0.6 }); },
  boom:    () => { hiss({ f: 1100, f2: 50, dur: 0.5, vol: 0.6, rev: 0.2 }); tone({ f: 130, f2: 28, dur: 0.55, vol: 0.6 }); },
  bigboom: () => { hiss({ f: 1600, f2: 40, dur: 1.3, vol: 0.8, rev: 0.5 }); tone({ f: 100, f2: 22, dur: 1.3, vol: 0.85 }); tone({ f: 52, f2: 26, dur: 1.6, vol: 0.5, type: 'triangle', delay: 0.05 }); hiss({ type: 'highpass', f: 2500, dur: 0.25, vol: 0.25 }); },
  shot:    () => { tone({ f: 560, f2: 170, dur: 0.07, vol: 0.12, type: 'square', lp: 2500 }); hiss({ type: 'highpass', f: 2500, dur: 0.04, vol: 0.1 }); },
  cannon:  () => { hiss({ f: 1400, f2: 180, dur: 0.2, vol: 0.38 }); tone({ f: 160, f2: 48, dur: 0.22, vol: 0.4 }); },
  missile: () => { hiss({ type: 'bandpass', f: 500, f2: 2600, dur: 0.55, vol: 0.22, q: 2 }); },
  maserCharge: () => { tone({ f: 220, f2: 1500, dur: 0.9, vol: 0.1, type: 'sawtooth', lp: 3000, a: 0.3 }); },
  maser:   () => { tone({ f: 1500, f2: 260, dur: 0.35, vol: 0.22, type: 'sawtooth', lp: 4000 }); hiss({ type: 'bandpass', f: 3000, f2: 800, dur: 0.3, vol: 0.18, q: 3 }); },
  zap:     () => { tone({ f: 1900, f2: 180, dur: 0.13, vol: 0.2, type: 'sawtooth' }); hiss({ type: 'highpass', f: 2000, dur: 0.1, vol: 0.2 }); },
  thunder: () => { hiss({ type: 'highpass', f: 1500, dur: 0.12, vol: 0.5 }); hiss({ f: 380, f2: 40, dur: 1.4, vol: 0.7, rev: 0.6, delay: 0.03 }); tone({ f: 80, f2: 30, dur: 1, vol: 0.4, delay: 0.03 }); },
  wind:    () => { hiss({ type: 'bandpass', f: 300, f2: 1100, dur: 0.6, vol: 0.3, q: 1.2, a: 0.15 }); },
  dash:    () => { hiss({ type: 'bandpass', f: 400, f2: 2400, dur: 0.2, vol: 0.28, q: 1.6 }); tone({ f: 200, f2: 420, dur: 0.15, vol: 0.12, type: 'triangle' }); },
  step:    () => { tone({ f: 75, f2: 38, dur: 0.1, vol: 0.2 }); hiss({ f: 260, dur: 0.06, vol: 0.1 }); },
  splash:  () => { hiss({ type: 'bandpass', f: 1500, f2: 500, dur: 0.22, vol: 0.14, q: 1 }); },
  hurt:    () => { tone({ f: 260, f2: 110, dur: 0.18, vol: 0.3, type: 'square', lp: 1400 }); hiss({ f: 900, f2: 200, dur: 0.12, vol: 0.25 }); },
  pickup:  (o) => { const p = 1 + Math.min(12, (o && o.chain) || 0) * 0.06; tone({ f: 880 * p, dur: 0.08, vol: 0.13, type: 'triangle' }); tone({ f: 1320 * p, dur: 0.12, vol: 0.12, type: 'triangle', delay: 0.05 }); },
  heal:    () => { tone({ f: 520, f2: 1040, dur: 0.4, vol: 0.14, a: 0.05, rev: 0.4 }); tone({ f: 780, f2: 1560, dur: 0.4, vol: 0.08, a: 0.05, delay: 0.08 }); },
  craft:   () => { for (const [f, d] of [[784, 0], [1047, 0.09], [1568, 0.18]]) tone({ f, dur: 0.5, vol: 0.16, type: 'triangle', delay: d, rev: 0.5 }); hiss({ type: 'bandpass', f: 900, dur: 0.07, vol: 0.2 }); },
  levelup: () => { [523, 659, 784, 1047, 1319].forEach((f, k) => tone({ f, dur: 0.3, vol: 0.2, type: 'triangle', delay: k * 0.085, rev: 0.4 })); },
  mission: () => { [587, 784, 988, 1175].forEach((f, k) => { tone({ f, dur: 0.45, vol: 0.16, type: 'triangle', delay: k * 0.11, rev: 0.5 }); tone({ f: f / 2, dur: 0.45, vol: 0.08, type: 'sawtooth', lp: 1500, delay: k * 0.11 }); }); },
  evolve:  () => { tone({ f: 110, f2: 880, dur: 1.6, vol: 0.25, type: 'sawtooth', lp: 2400, a: 0.4, rev: 0.5 }); hiss({ type: 'bandpass', f: 300, f2: 4000, dur: 1.6, vol: 0.2, a: 0.6, q: 2 }); [523, 659, 784, 1047, 1319, 1568].forEach((f, k) => tone({ f, dur: 0.8, vol: 0.16, type: 'triangle', delay: 1.6 + k * 0.07, rev: 0.6 })); },
  gong:    () => { for (const [f, v] of [[98, 0.4], [147.5, 0.25], [196.6, 0.18], [277, 0.12], [415, 0.06]]) tone({ f, f2: f * 0.985, dur: 2.6, vol: v, rev: 0.6 }); hiss({ f: 900, f2: 200, dur: 0.3, vol: 0.2 }); },
  star:    () => { tone({ f: 880, dur: 0.12, vol: 0.14, type: 'square', lp: 3000 }); tone({ f: 1175, dur: 0.2, vol: 0.14, type: 'square', lp: 3000, delay: 0.1 }); },
  alarm:   () => { for (let k = 0; k < 4; k++) tone({ f: k % 2 ? 620 : 830, dur: 0.16, vol: 0.09, type: 'square', lp: 2200, delay: k * 0.16 }); },
  ultready:() => { [392, 523, 659, 784].forEach((f, k) => tone({ f, dur: 0.22, vol: 0.2, type: 'sawtooth', lp: 3000, delay: k * 0.06 })); },
  ult:     () => { tone({ f: 70, f2: 700, dur: 0.95, vol: 0.3, type: 'sawtooth', lp: 3200, a: 0.3 }); hiss({ type: 'bandpass', f: 200, f2: 5000, dur: 0.95, vol: 0.25, a: 0.5, q: 1.5 }); },
  ko:      () => { tone({ f: 440, f2: 90, dur: 0.9, vol: 0.3, type: 'triangle' }); tone({ f: 220, f2: 45, dur: 1.1, vol: 0.25, type: 'sawtooth', lp: 900 }); },
  talk:    (o) => { tone({ f: ((o && o.pitch) || 300) * (0.9 + Math.random() * 0.25), dur: 0.06, vol: 0.12, type: 'square', lp: 1800 }); },
  win:     () => { [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, k) => { tone({ f, dur: 0.5, vol: 0.2, type: 'triangle', delay: k * 0.14, rev: 0.5 }); tone({ f: f / 2, dur: 0.5, vol: 0.1, type: 'sawtooth', lp: 1800, delay: k * 0.14 }); }); },
  bubble:  () => { tone({ f: 320, f2: 980, dur: 0.16, vol: 0.2 }); tone({ f: 520, f2: 1500, dur: 0.14, vol: 0.14, delay: 0.09 }); },
  pop:     () => { tone({ f: 1100, f2: 180, dur: 0.09, vol: 0.32 }); hiss({ type: 'highpass', f: 2500, dur: 0.12, vol: 0.22 }); },
  wave:    () => { hiss({ f: 260, f2: 2200, dur: 0.7, vol: 0.5, rev: 0.4 }); hiss({ f: 2200, f2: 200, dur: 1.2, vol: 0.45, delay: 0.6, rev: 0.4 }); tone({ f: 80, f2: 36, dur: 1.5, vol: 0.45 }); },
  fire:    () => { hiss({ type: 'bandpass', f: 500, f2: 2600, dur: 0.45, vol: 0.34, q: 0.8 }); tone({ f: 140, f2: 70, dur: 0.4, vol: 0.3, type: 'sawtooth', lp: 700 }); },
  pinch:   () => { for (let k = 0; k < 2; k++) { tone({ f: 1500, f2: 260, dur: 0.06, vol: 0.34, type: 'square', lp: 3800, delay: k * 0.07 }); hiss({ type: 'highpass', f: 3000, dur: 0.05, vol: 0.26, delay: k * 0.07 }); } },
  // Roars! Each kaiju sounds different. o.kind picks which.
  roar:    (o) => {
    const k = (o && o.kind) || 'gojirex', v = (o && o.vol) || 1;
    if (k === 'mothrai') { tone({ f: 900, f2: 1700, dur: 0.35, vol: 0.2 * v, type: 'sawtooth', vib: 26, vibAmt: 140, lp: 5000, rev: 0.6 }); tone({ f: 1700, f2: 1000, dur: 0.5, vol: 0.18 * v, type: 'sawtooth', vib: 30, vibAmt: 180, lp: 5000, rev: 0.6, delay: 0.3 }); hiss({ type: 'bandpass', f: 3000, dur: 0.7, vol: 0.08 * v, q: 3 }); }
    else if (k === 'kragodon' || k === 'glacius') { tone({ f: 95, f2: 48, dur: 1.2, vol: 0.5 * v, type: 'sawtooth', vib: 19, vibAmt: 14, dist: true, lp: 900, rev: 0.5 }); tone({ f: 142, f2: 60, dur: 1.1, vol: 0.25 * v, type: 'square', vib: 23, vibAmt: 18, lp: 700 }); hiss({ f: 500, f2: 120, dur: 1.1, vol: 0.3 * v, rev: 0.4 }); }
    else if (k === 'mecha') { tone({ f: 220, f2: 110, dur: 0.9, vol: 0.3 * v, type: 'square', vib: 50, vibAmt: 60, lp: 2600, rev: 0.4 }); tone({ f: 660, f2: 330, dur: 0.9, vol: 0.14 * v, type: 'sawtooth', vib: 71, vibAmt: 120, lp: 4000 }); hiss({ type: 'bandpass', f: 2400, f2: 600, dur: 0.8, vol: 0.12 * v, q: 4 }); }
    else if (k === 'raijura' || k === 'venomaw') { tone({ f: 420, f2: 1250, dur: 0.5, vol: 0.26 * v, type: 'sawtooth', vib: 34, vibAmt: 90, dist: true, lp: 4200, rev: 0.5 }); tone({ f: 1250, f2: 520, dur: 0.7, vol: 0.24 * v, type: 'sawtooth', vib: 40, vibAmt: 120, lp: 4200, rev: 0.5, delay: 0.45 }); hiss({ type: 'bandpass', f: 3600, f2: 1800, dur: 1.1, vol: 0.2 * v, q: 2, rev: 0.4 }); tone({ f: 130, f2: 80, dur: 1.0, vol: 0.2 * v, type: 'square', lp: 600 }); }
    else if (k === 'krabnok' || k === 'scrapking') { for (let q = 0; q < 6; q++) { tone({ f: 520 - q * 40, f2: 180, dur: 0.07, vol: 0.3 * v, type: 'square', lp: 2600, delay: q * 0.085 }); hiss({ type: 'highpass', f: 2600, dur: 0.04, vol: 0.16 * v, delay: q * 0.085 }); } tone({ f: 120, f2: 52, dur: 1.0, vol: 0.42 * v, type: 'sawtooth', vib: 24, vibAmt: 16, dist: true, lp: 800, rev: 0.4, delay: 0.3 }); hiss({ f: 600, f2: 120, dur: 0.9, vol: 0.22 * v, delay: 0.3 }); }
    else if (k === 'cindertusk' || k === 'igneox') { tone({ f: 190, f2: 380, dur: 0.35, vol: 0.34 * v, type: 'sawtooth', vib: 22, vibAmt: 30, dist: true, lp: 2400, rev: 0.5 }); tone({ f: 380, f2: 150, dur: 1.1, vol: 0.36 * v, type: 'sawtooth', vib: 18, vibAmt: 36, dist: true, lp: 2000, rev: 0.5, delay: 0.32 }); tone({ f: 72, f2: 40, dur: 1.4, vol: 0.4 * v, type: 'square', vib: 15, vibAmt: 8, lp: 480 }); hiss({ f: 800, f2: 140, dur: 1.3, vol: 0.26 * v, rev: 0.4 }); }
    else if (k === 'pip') { tone({ f: 900, f2: 1400, dur: 0.16, vol: 0.18 * v, type: 'triangle', vib: 30, vibAmt: 80 }); }
    else { const hi = k === 'ravok' ? 0.8 : 1;
      tone({ f: 300 * hi, f2: 560 * hi, dur: 0.3, vol: 0.32 * v, type: 'sawtooth', vib: 31, vibAmt: 40, dist: true, lp: 2800, rev: 0.5 });
      tone({ f: 560 * hi, f2: 150 * hi, dur: 1.0, vol: 0.34 * v, type: 'sawtooth', vib: 27, vibAmt: 50, dist: true, lp: 2400, rev: 0.5, delay: 0.28 });
      tone({ f: 110 * hi, f2: 60, dur: 1.2, vol: 0.3 * v, type: 'square', vib: 21, vibAmt: 12, lp: 600 });
      hiss({ type: 'bandpass', f: 1400, f2: 500, dur: 1.2, vol: 0.2 * v, q: 1.2, rev: 0.4 }); }
  },
};
// gap: do not repeat this sound more often than this many seconds (stops ear-splitting pile-ups)
function sfx(name, o) {
  if (!Snd.ready || !SFX[name]) return;
  const now = Snd.ctx.currentTime, gap = (o && o.gap) || 0.035;
  if (Snd.last[name] && now - Snd.last[name] < gap) return;
  Snd.last[name] = now;
  try { SFX[name](o); } catch (e) { /* sound is never worth crashing for */ }
}
// The Atomic Breath hum keeps going for as long as the beam does
function beamSound(on, pitch) {
  if (!Snd.ready) return;
  const ac = Snd.ctx;
  if (on && !Snd.beam) {
    const g = ac.createGain(); g.gain.value = 0.0001; g.connect(Snd.sfxBus);
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), n = ac.createBufferSource(), f = ac.createBiquadFilter(), ng = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o1.type = 'sawtooth'; o1.frequency.value = 92 * (pitch || 1); o2.type = 'square'; o2.frequency.value = 185.5 * (pitch || 1);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
    lfo.frequency.value = 34; lg.gain.value = 9; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    n.buffer = Snd.noise; n.loop = true; f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.7; ng.gain.value = 0.5;
    o1.connect(lp); o2.connect(lp); lp.connect(g); n.connect(f); f.connect(ng); ng.connect(g);
    o1.start(); o2.start(); n.start(); lfo.start();
    g.gain.linearRampToValueAtTime(0.3, ac.currentTime + 0.08);
    Snd.beam = { g, nodes: [o1, o2, n, lfo] };
  } else if (!on && Snd.beam) {
    const b = Snd.beam; Snd.beam = null;
    b.g.gain.cancelScheduledValues(ac.currentTime); b.g.gain.setValueAtTime(b.g.gain.value, ac.currentTime);
    b.g.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.15);
    for (const nd of b.nodes) nd.stop(ac.currentTime + 0.2);
  }
}

// ---------- music ----------
// Notes are steps of a scale: 0 is the home note, 5 is one octave up (in a 5 note scale), '.' is silence.
const SCALES = { penta: [0, 2, 4, 7, 9], yo: [0, 2, 5, 7, 9], minor: [0, 3, 5, 7, 10], insen: [0, 1, 5, 7, 10], hira: [0, 2, 3, 7, 8], major: [0, 2, 4, 5, 7, 9, 11] };
const THEMES = {
  title: { bpm: 80, root: 50, scale: 'hira', order: 'AB',
    A: { koto: '0 . . 2 . . 3 . 4 . . . . . 3 . 2 . . 0 . . -1 . 0 . . . . . . .', bass: '0 . . . . . . . . . . . 0 . . . -2 . . . . . . . . . . . -1 . . .', pad: '0+2+4 . . . . . . . . . . . . . . . -2+0+3 . . . . . . . . . . . . . . .', taiko: 'x.......x.....x.x.......x...x.x.' },
    B: { koto: '4 . . 5 . . 7 . 5 . . 4 . . 3 . 4 . . 3 . . 2 . 0 . . . . . . .', flute: '. . . . . . . . 7 . . . . . 5 . . . . . . . . . 4 . . . 2 . . .', bass: '3 . . . . . . . . . . . 3 . . . 0 . . . . . . . . . . . 0 . . .', pad: '3+5+7 . . . . . . . . . . . . . . . 0+2+4 . . . . . . . . . . . . . . .', taiko: 'x.......x.....x.x...x...x.x.xxxx' } },
  explore: { bpm: 100, root: 62, scale: 'yo', order: 'AABAAC',
    A: { koto: '4 . 3 . 2 . 3 4 . . 2 . 0 . . . 2 . 3 . 4 . 5 4 . . 3 . 2 . . .', bass: '0 . . . . . 0 . 3 . . . . . 3 . 2 . . . . . 2 . 4 . . . 3 . . .', pad: '0+2+4 . . . . . . . 3+5+7 . . . . . . . 2+4+6 . . . . . . . 1+4+6 . . . . . . .', taiko: 'x.....x...x.....x.....x...x..x..', shaker: '..x...x...x...x...x...x...x...x.' },
    B: { koto: '5 . . 4 5 . 7 . 5 . 4 . 3 . . . 4 . . 3 4 . 5 . 3 . 2 . 0 . . .', flute: '. . . . . . . . . . . . 7 . 8 . 9 . . . . . 8 . 7 . . . . . . .', bass: '3 . . . . . 3 . 2 . . . . . 2 . 1 . . . . . 1 . 0 . . . 0 . . .', pad: '3+5+7 . . . . . . . 2+4+6 . . . . . . . 1+3+5 . . . . . . . 0+2+4 . . . . . . .', taiko: 'x.....x...x.....x.....x...x.x.x.', shaker: '..x...x...x...x...x...x...x...x.' },
    C: { flute: '9 . . . 8 . 7 . . . 5 . 7 . . . 8 . . . 7 . 5 . . . 4 . 5 . . .', koto: '0 . 2 . 4 . 2 . 3 . 5 . 7 . 5 . 2 . 4 . 6 . 4 . 0 . 2 . 4 . . .', bass: '0 . . . . . . . 3 . . . . . . . 2 . . . . . . . 0 . . . . . . .', pad: '0+2+4 . . . . . . . 3+5+7 . . . . . . . 2+4+6 . . . . . . . 0+2+4 . . . . . . .', shaker: '..x...x...x...x...x...x...x...x.' } },
  isles: { bpm: 108, root: 57, scale: 'penta', order: 'AABAAC',
    A: { koto: '0 . 2 0 . 2 4 . 3 . 2 . 0 . . . 2 . 4 2 . 4 5 . 4 . 3 . 2 . . .', bass: '0 . . 0 . . 0 . 3 . . 3 . . 3 . 2 . . 2 . . 2 . 0 . . 0 . . 4 .', pad: '0+2+4 . . . . . . . 3+5+7 . . . . . . . 2+4+6 . . . . . . . 0+2+4 . . . . . . .', taiko: 'x..x..x...x.x...x..x..x...x.x.x.', shaker: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    B: { flute: '7 . . . 5 . 4 . 5 . . . . . 4 . 5 . . . 7 . 9 . 7 . . . . . . .', koto: '4 . 2 . 4 . 5 . 4 . 2 . 0 . 2 . 3 . 2 . 3 . 5 . 4 . 2 . 0 . . .', bass: '3 . . 3 . . 3 . 2 . . 2 . . 2 . 1 . . 1 . . 1 . 0 . . 0 . . 0 .', pad: '3+5+7 . . . . . . . 2+4+6 . . . . . . . 1+3+5 . . . . . . . 0+2+4 . . . . . . .', taiko: 'x..x..x...x.x...x..x..x...x.xxxx', shaker: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    C: { flute: '9 . . 8 . . 7 . 5 . . . 7 . . . 8 . . 7 . . 5 . 4 . . . 5 . . .', koto: '0 . 4 . 2 . 4 . 0 . 4 . 2 . 4 . 1 . 4 . 3 . 4 . 0 . 2 . 4 . . .', bass: '0 . . . . . 0 . 0 . . . . . 0 . 1 . . . . . 1 . 0 . . . . . . .', pad: '0+2+4 . . . . . . . . . . . . . . . 1+3+5 . . . . . . . 0+2+4 . . . . . . .', shaker: '..x...x...x...x...x...x...x...x.' } },
  home: { bpm: 72, root: 67, scale: 'yo', order: 'AB',
    A: { koto: '0 . 2 . 4 . . . 2 . 4 . 5 . . . 3 . 4 . 7 . . . 4 . 2 . 0 . . .', pad: '0+2+4 . . . . . . . . . . . . . . . 3+5+7 . . . . . . . . . . . . . . .', bass: '0 . . . . . . . . . . . . . . . 3 . . . . . . . . . . . . . . .' },
    B: { koto: '7 . 5 . 4 . . . 5 . 4 . 2 . . . 4 . 2 . 0 . . . 2 . . . 0 . . .', flute: '. . . . . . . . . . . . . . . . 9 . . . . . 7 . . . 5 . . . . .', pad: '2+4+6 . . . . . . . . . . . . . . . 0+2+4 . . . . . . . . . . . . . . .', bass: '2 . . . . . . . . . . . . . . . 0 . . . . . . . . . . . . . . .' } },
  battle: { bpm: 150, root: 57, scale: 'minor', order: 'AABA',
    A: { lead: '4 . . 4 . 3 . 4 . . 5 . 4 . 3 . 2 . . 2 . 3 . 4 . . . . . . . .', bass: '0 . 0 . 0 . 3 . 0 . 0 . 4 . 3 . 0 . 0 . 0 . 3 . 0 . 0 . -1 . -1 .', taiko: 'x..x..x.x..x..x.x..x..x.x.x.xxxx', snare: '....x.......x.......x.......x...', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', stab: '0+2+4 . . . . . . . . . . . . . . . 0+2+4 . . . . . . . . . . . . . . .' },
    B: { lead: '5 . . 7 . 5 . 4 . . 5 . 7 . 8 . 9 . . 8 . 7 . 5 . . 4 . 5 . . .', bass: '3 . 3 . 3 . 5 . 3 . 3 . 6 . 5 . 2 . 2 . 2 . 4 . 2 . 2 . 4 . 4 .', taiko: 'x..x..x.x..x..x.x..x..x.x.xxx.xx', snare: '....x.......x.......x.......x.x.', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', stab: '3+5+7 . . . . . . . . . . . . . . . 2+4+6 . . . . . . . . . . . . . . .' } },
  boss: { bpm: 164, root: 52, scale: 'insen', order: 'AABB',
    A: { lead: '0 . . 1 . 0 . . 3 . . 2 . 1 . . 0 . . 1 . 0 . . 4 . 3 . 2 . 1 .', bass: '0 0 . 0 0 . 0 . 0 0 . 0 1 . 1 . 0 0 . 0 0 . 0 . -1 -1 . -1 -2 . -2 .', taiko: 'x.x..x.xx.x..x.xx.x..x.xx.xxx.xx', snare: '....x.......x.......x.......x...', hat: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', stab: '0+3+5 . . . . . . . 1+3+6 . . . . . . . 0+3+5 . . . . . . . -1+2+4 . . . . . . .' },
    B: { lead: '5 . . 6 . 5 . 4 . 3 . . 5 . . . 6 . . 7 . 6 . 5 . 4 . 3 . 1 . .', bass: '3 3 . 3 3 . 3 . 3 3 . 3 4 . 4 . 2 2 . 2 2 . 2 . 1 1 . 1 0 . 0 .', taiko: 'x.x..x.xx.x..x.xx.x..x.xxxx.xxxx', snare: '....x.......x.......x.......x.xx', hat: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', stab: '3+5+8 . . . . . . . . . . . . . . . 2+5+7 . . . . . . . 1+3+6 . . . . . . .' } },
  win: { bpm: 116, root: 60, scale: 'major', order: 'A',
    A: { koto: '0 . 2 . 4 . 7 . 4 . 7 . 9 . . . 8 . 7 . 5 . 4 . 7 . . . . . . .', flute: '7 . . . 9 . . . 11 . . . 14 . . . 12 . . . 11 . . . 14 . . . . . . .', bass: '0 . . . 0 . . . 3 . . . 3 . . . 4 . . . 4 . . . 0 . . . 0 . . .', pad: '0+2+4 . . . . . . . 3+5+7 . . . . . . . 4+6+8 . . . . . . . 0+2+4 . . . . . . .', taiko: 'x...x...x...x.x.x...x...x.x.xxxx', shaker: '..x...x...x...x...x...x...x...x.' } },
};
const TRACK_OCT = { koto: 0, flute: 12, bass: -24, pad: -12, lead: 0, stab: -12 };

function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function degToMidi(th, deg, oct) {
  const sc = SCALES[th.scale], n = sc.length, o = Math.floor(deg / n), i = ((deg % n) + n) % n;
  return th.root + sc[i] + 12 * o + oct;
}
function playInst(inst, midi, t, stepDur, dest) {
  const ac = Snd.ctx, f = midiHz(midi);
  const env = (g, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const mk = (type, freq, det) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (det) o.detune.value = det; return o; };
  const g = ac.createGain(); g.connect(dest);
  let oscs = [], stop = 1;
  if (inst === 'koto') {
    const o1 = mk('triangle', f), o2 = mk('sawtooth', f, 4), g2 = ac.createGain(), lp = ac.createBiquadFilter();
    o1.frequency.setValueAtTime(f * 1.012, t); o1.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    g2.gain.value = 0.22; lp.type = 'lowpass'; lp.frequency.setValueAtTime(3600, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.4);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); env(g, 0.004, 0.3, 0.75); oscs = [o1, o2]; stop = 0.85;
    const s = ac.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(Snd.rev);
  } else if (inst === 'flute') {
    const o1 = mk('sine', f), o2 = mk('triangle', f * 2), g2 = ac.createGain(), l = mk('sine', 5.2), lg = ac.createGain();
    g2.gain.value = 0.1; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + 0.3); l.connect(lg); lg.connect(o1.frequency);
    const d = stepDur * 3.2;
    o1.connect(g); o2.connect(g2); g2.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.07); g.gain.setValueAtTime(0.2, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    oscs = [o1, o2, l]; stop = d + 0.05;
    const s = ac.createGain(); s.gain.value = 0.45; g.connect(s); s.connect(Snd.rev);
  } else if (inst === 'bass') {
    const o1 = mk('sawtooth', f), o2 = mk('sine', f), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, t); lp.frequency.exponentialRampToValueAtTime(180, t + 0.3);
    o1.connect(lp); lp.connect(g); o2.connect(g); env(g, 0.006, 0.34, Math.max(0.22, stepDur * 2.4)); oscs = [o1, o2]; stop = Math.max(0.3, stepDur * 2.6);
  } else if (inst === 'lead') {
    const o1 = mk('sawtooth', f, -7), o2 = mk('sawtooth', f, 7), o3 = mk('square', f / 2), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(900, t + 0.25);
    const g3 = ac.createGain(); g3.gain.value = 0.3; o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp); lp.connect(g); env(g, 0.006, 0.15, 0.3); oscs = [o1, o2, o3]; stop = 0.36;
  } else if (inst === 'pad') {
    const d = stepDur * 9, lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    for (const det of [-9, 0, 9]) { const o = mk(det ? 'sawtooth' : 'triangle', f, det); o.connect(lp); oscs.push(o); }
    lp.connect(g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055, t + d * 0.3); g.gain.linearRampToValueAtTime(0.045, t + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + d); stop = d + 0.05;
  } else if (inst === 'stab') {
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.5);
    for (const det of [-8, 8]) { const o = mk('sawtooth', f, det); o.connect(lp); oscs.push(o); }
    lp.connect(g); env(g, 0.01, 0.1, 0.6); stop = 0.7;
  }
  for (const o of oscs) { o.start(t); o.stop(t + stop + 0.05); }
}
function playDrum(kind, t, dest) {
  const ac = Snd.ctx;
  const nz = (type, freq, dur, vol, f2) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = Snd.noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.02); return g; };
  if (kind === 'taiko') {
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.22);
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
    const n = nz('lowpass', 900, 0.1, 0.3, 200); const s = ac.createGain(); s.gain.value = 0.25; g.connect(s); n.connect(s); s.connect(Snd.rev);
  } else if (kind === 'snare') { nz('bandpass', 1900, 0.14, 0.3); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.12); }
  else if (kind === 'hat') nz('highpass', 7500, 0.035, 0.07);
  else if (kind === 'shaker') nz('highpass', 5000, 0.07, 0.07);
}
function setMusic(name) {
  if (!Snd.ready) { Snd.wantTheme = name; return; }
  if (Snd.themeName === name) return;
  const ac = Snd.ctx;
  if (Snd.themeGain) { const og = Snd.themeGain; og.gain.cancelScheduledValues(ac.currentTime); og.gain.setValueAtTime(og.gain.value, ac.currentTime); og.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.7); setTimeout(() => { try { og.disconnect(); } catch (e) { /* already gone */ } }, 3500); }
  Snd.themeName = name; Snd.theme = THEMES[name] || null;
  if (!Snd.theme) { Snd.themeGain = null; return; }
  if (!Snd.theme.parsed) {
    Snd.theme.parsed = {};
    for (const sec of Object.keys(Snd.theme)) {
      if (sec.length !== 1) continue;
      const P = {};
      for (const tr of Object.keys(Snd.theme[sec])) {
        const str = Snd.theme[sec][tr];
        P[tr] = str.indexOf(' ') >= 0 ? str.split(/\s+/).map(tok => tok === '.' ? null : tok.split('+').map(Number)) : str.split('').map(ch => ch === 'x');
      }
      Snd.theme.parsed[sec] = P;
    }
  }
  const g = ac.createGain(); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(1, ac.currentTime + 0.6); g.connect(Snd.musBus);
  Snd.themeGain = g; Snd.step = 0; Snd.nextT = ac.currentTime + 0.12;
}
// Schedule the next few notes. Called many times a second.
function audioTick() {
  if (!Snd.ready || !Snd.theme || !Snd.themeGain) return;
  const ac = Snd.ctx, th = Snd.theme, sd = 60 / th.bpm / 4;
  if (Snd.nextT < ac.currentTime - 0.3) Snd.nextT = ac.currentTime + 0.05;       // we fell behind (tab was hidden)
  let guard = 0;
  while (Snd.nextT < ac.currentTime + 0.28 && guard++ < 16) {
    const sec = th.order[Math.floor(Snd.step / 32) % th.order.length], P = th.parsed[sec], i = Snd.step % 32, t = Snd.nextT;
    for (const tr of Object.keys(P)) {
      const v = P[tr][i];
      if (!v) continue;
      if (v === true) playDrum(tr, t, Snd.themeGain);
      else for (const deg of v) playInst(tr, degToMidi(th, deg, TRACK_OCT[tr] || 0), t, sd, Snd.themeGain);
    }
    Snd.step++; Snd.nextT += sd;
  }
}
