// Kaiju Escape - the Math Tower.
// A second way to play: climb a tower of battles where the right answer is your attack.
// Made for practising the maths of grades 2 to 4: adding, taking away, times tables, dividing and more.
'use strict';

const MATH_KEY = 'kaijuMath1';
const Mth = { save: null, run: null, view: 'menu', end: null };

// ---------- saved progress (kept apart from the adventure save) ----------
function mathLoad() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(MATH_KEY)); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') d = {};
  const obj = (v) => (v && typeof v === 'object' ? v : {});
  Mth.save = { kaiju: KAIJU[d.kaiju] ? d.kaiju : null, clock: ['off', 'slow', 'fast'].includes(d.clock) ? d.clock : 'slow',
    zones: obj(d.zones), inf: +d.inf || 0, skills: obj(d.skills), facts: obj(d.facts), solved: +d.solved || 0 };
  return Mth.save;
}
function mathSave() { return Mth.save || mathLoad(); }
function mathStore() { try { localStorage.setItem(MATH_KEY, JSON.stringify(Mth.save)); } catch (e) { /* private mode */ } }
// Brain Boost: every tower zone you have beaten makes your adventure kaiju a little stronger.
function mathBoost() { const s = mathSave(); let n = 0; for (const z of MZONES) if (!z.endless && s.zones[z.id] && s.zones[z.id].stars) n++; return n; }

// ---------- making problems ----------
// A problem is { text: '7 × 8', ans: 56, wrong: [likely mistakes], how: 'a tip shown after a miss' }.
// "ask" is what is shown if it is not just text + ' = ?', and "full" is the finished sentence if it is not text + ' = ' + ans.
const mShuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = b[i]; b[i] = b[j]; b[j] = t; } return b; };
// "340 + 200 = 540, then + 50 = 590." Adds or takes away one place at a time.
function mChain(a, b, sign) {
  const op = sign > 0 ? '+' : '−', steps = [];
  let cur = a;
  for (const u of [100, 10, 1]) {
    const p = Math.floor(b / u) % 10 * u; if (!p) continue;
    const digit = Math.floor(cur / u) % 10, pd = p / u;
    // crossing a ten or a hundred is easier in two hops: 54 + 7 is 54 + 6 = 60, then + 1 = 61
    const hop = sign > 0 ? (digit > 0 && digit + pd > 10 ? (10 - digit) * u : 0) : (digit > 0 && digit < pd ? digit * u : 0);
    for (const q of hop ? [hop, p - hop] : [p]) { steps.push([cur, q, cur + sign * q]); cur += sign * q; }
  }
  return steps.map((st, i) => i === 0 ? st[0] + ' ' + op + ' ' + st[1] + ' = ' + st[2] : 'then ' + op + ' ' + st[1] + ' = ' + st[2]).join(', ') + '.';
}
// The small facts worth knowing by heart. key: 'add:7:8', 'sub:15:7' (15 − 7), 'mul:7:8', 'div:56:7' (56 ÷ 7)
function mFact(key) {
  const bits = key.split(':'), op = bits[0], a = +bits[1], b = +bits[2], flip = Math.random() < 0.5;
  if (op === 'add') {
    const s = a + b, hi = Math.max(a, b), lo = Math.min(a, b), k = 10 - hi;
    return { fact: key, text: flip ? b + ' + ' + a : a + ' + ' + b, ans: s, wrong: [s + 1, s - 1, s + 2, s - 2, s + 10, hi - lo],
      how: hi < 10 && s > 10 ? 'Make ten first: ' + hi + ' + ' + k + ' = 10, then ' + (lo - k) + ' more makes ' + s + '.' : hi + ' + ' + lo + ' = ' + s + '.' };
  }
  if (op === 'sub') {
    const d = a - b;
    return { fact: key, text: a + ' − ' + b, ans: d, wrong: [d + 1, d - 1, d + 2, d - 2, a + b, d + 10], how: 'Think: ' + b + ' + ? = ' + a + '. It is ' + d + '.' };
  }
  if (op === 'mul') {
    // count by whichever number is easier to count by
    const m = a * b, easy = [10, 5, 2, 3, 4].find(v => v === a || v === b), hi = easy ? easy : Math.max(a, b), lo = m / hi, list = [];
    for (let i = 1; i <= lo; i++) list.push(hi * i);
    return { fact: key, text: flip ? b + ' × ' + a : a + ' × ' + b, ans: m, wrong: [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b, a + b, m + 10, m - 10],
      how: lo === 1 ? 'One lot of ' + hi + ' is ' + hi + '.' : 'Count by ' + hi + 's, ' + lo + ' times: ' + list.join(', ') + '.' };
  }
  const q = a / b;
  return { fact: key, text: a + ' ÷ ' + b, ans: q, wrong: [q + 1, q - 1, q + 2, q - 2, b, a - b], how: 'Think: ' + b + ' × ? = ' + a + '. ' + b + ' × ' + q + ' = ' + a + '.' };
}
const mulFact = (t, n) => mFact('mul:' + Math.min(t, n) + ':' + Math.max(t, n));

// t: seconds before the foe attacks (the Fast clock). fast: answer within this many seconds for a double hit.
const MSKILLS = {
  add20: { name: 'Adding to 20', facts: true, t: 14, fast: 4, gen() { const a = randi(2, 10), b = randi(2, 10); return mFact('add:' + Math.min(a, b) + ':' + Math.max(a, b)); } },
  sub20: { name: 'Taking away to 20', facts: true, t: 14, fast: 4, gen() { const b = randi(2, 10), q = randi(1, 10); return mFact('sub:' + (b + q) + ':' + b); } },
  add100: { name: 'Adding to 100', t: 24, fast: 8, gen() {
    const a = randi(12, 78), b = Math.random() < 0.4 ? randi(3, 9) : randi(11, 99 - a), s = a + b;
    return { text: a + ' + ' + b, ans: s, wrong: [s + 10, s - 10, s + 1, s - 1, s + 2, s - 9, s + 9], how: mChain(a, b, 1) };
  } },
  sub100: { name: 'Taking away to 100', t: 24, fast: 8, gen() {
    const a = randi(21, 99), b = Math.random() < 0.4 || a < 16 ? randi(3, 9) : randi(11, a - 3), d = a - b;
    const mix = Math.abs(Math.floor(a / 10) - Math.floor(b / 10)) * 10 + Math.abs(a % 10 - b % 10);     // taking the small digit from the big one each time
    return { text: a + ' − ' + b, ans: d, wrong: [mix, d + 10, d - 10, d + 1, d - 1, d + 2, d + 9], how: mChain(a, b, -1) };
  } },
  mul2510: { name: 'Times tables: 2, 5 and 10', facts: true, t: 14, fast: 4, gen() { return mulFact(pick([2, 5, 10]), randi(2, 10)); } },
  mul34: { name: 'Times tables: 3 and 4', facts: true, t: 14, fast: 4, gen() { return mulFact(pick([3, 4]), randi(2, 10)); } },
  mul69: { name: 'Times tables: 6, 7, 8 and 9', facts: true, t: 16, fast: 5, gen() { return mulFact(pick([6, 7, 8, 9]), randi(3, 10)); } },
  div: { name: 'Dividing', facts: true, t: 16, fast: 5, gen() { const b = randi(2, 10), q = randi(2, 10); return mFact('div:' + b * q + ':' + b); } },
  missing: { name: 'Missing numbers', t: 20, fast: 6, gen() {
    const k = randi(0, 3);
    if (k === 0) { const a = randi(2, 12), x = randi(2, 12), c = a + x; return { text: Math.random() < 0.5 ? '? + ' + a + ' = ' + c : a + ' + ? = ' + c, ans: x, wrong: [x + 1, x - 1, x + 2, c + a, x + 10], how: 'Take away to find it: ' + c + ' − ' + a + ' = ' + x + '.' }; }
    if (k === 1) { const a = randi(2, 12), x = randi(2, 10), c = a + x; return { text: c + ' − ? = ' + a, ans: x, wrong: [x + 1, x - 1, x + 2, c + a, x + 10], how: c + ' − ' + a + ' = ' + x + ', so ' + c + ' − ' + x + ' = ' + a + '.' }; }
    const a = randi(2, 10), x = randi(2, 10), c = a * x;
    return { text: Math.random() < 0.5 ? a + ' × ? = ' + c : '? × ' + a + ' = ' + c, ans: x, wrong: [x + 1, x - 1, x + 2, c - a, a], how: 'Divide to find it: ' + c + ' ÷ ' + a + ' = ' + x + '.' };
  } },
  place: { name: 'Place value and rounding', t: 22, fast: 7, gen() {
    const k = randi(0, 4);
    if (k === 0) {
      const h = randi(1, 9), t = randi(1, 9), o = randi(1, 9), n = h * 100 + t * 10 + o;
      return { text: h * 100 + ' + ' + t * 10 + ' + ' + o, ans: n, wrong: [h * 100 + o * 10 + t, h * 100 + t + o, n + 10, n - 10, n + 100, h * 10 + t * 10 + o],
        how: h + (h === 1 ? ' hundred, ' : ' hundreds, ') + t + (t === 1 ? ' ten and ' : ' tens and ') + o + (o === 1 ? ' one make ' : ' ones make ') + n + '.' };
    }
    if (k === 1) {
      const n = randi(205, 889), step = pick([10, 100]), up = Math.random() < 0.5, a = up ? n + step : n - step;
      return { text: step + (up ? ' more than ' : ' less than ') + n, ask: 'What is ' + step + (up ? ' more than ' : ' less than ') + n + '?', full: step + (up ? ' more than ' : ' less than ') + n + ' is ' + a,
        ans: a, wrong: [up ? n - step : n + step, up ? n + step / 10 : n - step / 10, up ? n + 110 - step : n - 110 + step, a + 1, a - 1],
        how: 'Only the ' + (step === 10 ? 'tens' : 'hundreds') + ' digit changes: ' + n + (up ? ' + ' : ' − ') + step + ' = ' + a + '.' };
    }
    if (k === 2 || k === 3) {
      const unit = k === 2 ? 10 : 100, word = k === 2 ? 'ten' : 'hundred';
      let n = k === 2 ? randi(11, 99) : randi(110, 990);
      if (n % unit === 0) n += k === 2 ? 3 : 30;
      const lo = Math.floor(n / unit) * unit, hi = lo + unit, part = n % unit, a = part >= unit / 2 ? hi : lo;
      return { text: 'Round ' + n + ' to the nearest ' + word, ask: 'Round ' + n + ' to the nearest ' + word, full: n + ' rounds to ' + a, ans: a,
        wrong: [a === hi ? lo : hi, a + unit, a - unit, k === 3 ? Math.round(n / 10) * 10 : 100, a + unit * 2],
        how: n + ' is between ' + lo + ' and ' + hi + '. It is ' + (part >= unit / 2 ? (part === unit / 2 ? 'right in the middle, so round up' : 'closer to ' + hi) : 'closer to ' + lo) + '.' };
    }
    const ds = mShuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3), n = ds[0] * 100 + ds[1] * 10 + ds[2], i = randi(0, 2), d = ds[i], worth = d * [100, 10, 1][i];
    return { text: 'In ' + n + ', the ' + d + ' is worth', ask: 'In ' + n + ', what is the ' + d + ' worth?', full: 'In ' + n + ', the ' + d + ' is worth ' + worth, ans: worth,
      wrong: [d, d * 10, d * 100, n % 100, ds[(i + 1) % 3] * [100, 10, 1][i]], how: 'The ' + d + ' is in the ' + ['hundreds', 'tens', 'ones'][i] + ' place, so it is worth ' + worth + '.' };
  } },
  add1000: { name: 'Adding big numbers', t: 28, fast: 9, gen() {
    const k = randi(0, 3); let a, b;
    if (k === 0) { a = randi(11, 79) * 10; b = randi(11, Math.min(89, 98 - a / 10)) * 10; }
    else if (k === 1) { a = randi(10, 98) * 10 + randi(5, 9); b = randi(11 - a % 10, 9); }
    else if (k === 2) { a = randi(105, 895); b = randi(2, 9) * 10; }
    else { a = randi(35, 95); b = randi(Math.max(15, 105 - a), 95); }
    const s = a + b;
    return { text: a + ' + ' + b, ans: s, wrong: [s + 10, s - 10, s + 100, s - 100, s + 1, s - 1], how: mChain(a, b, 1) };
  } },
  sub1000: { name: 'Taking away big numbers', t: 28, fast: 9, gen() {
    const k = randi(0, 3); let a, b;
    if (k === 0) { a = randi(30, 99) * 10; b = randi(11, a / 10 - 5) * 10; }
    else if (k === 1) { a = randi(110, 990); b = randi(2, 9) * 10; }
    else if (k === 2) { a = randi(11, 99) * 10 + randi(0, 4); b = randi(a % 10 + 1, 9); }
    else { a = pick([100, 100, 200, 500, 1000]); b = a === 1000 ? pick([randi(1, 9) * 100, randi(11, 99) * 10]) : randi(11, a - 11); }
    const d = a - b;
    return { text: a + ' − ' + b, ans: d, wrong: [d + 10, d - 10, d + 100, d - 100, d + 1, d - 1], how: mChain(a, b, -1) };
  } },
  mulbig: { name: 'Multiplying big numbers', t: 30, fast: 10, gen() {
    const k = randi(0, 3); let a, b, how;
    if (k === 0) { a = randi(11, 25); b = randi(2, 6); const t = a - a % 10, o = a % 10; how = o ? t + ' × ' + b + ' = ' + t * b + ' and ' + o + ' × ' + b + ' = ' + o * b + '. Add them: ' + a * b + '.' : a / 10 + ' × ' + b + ' = ' + a / 10 * b + ', so ' + a + ' × ' + b + ' = ' + a * b + '.'; }
    else if (k === 1) { a = randi(2, 9) * 10; b = randi(2, 9); how = a / 10 + ' × ' + b + ' = ' + a / 10 * b + ', so ' + a + ' × ' + b + ' = ' + a * b + '.'; }
    else if (k === 2) { a = randi(12, 99); b = pick([10, 100]); how = a + (b === 10 ? ' tens' : ' hundreds') + ' is ' + a * b + '.'; }
    else { a = pick([11, 12]); b = randi(2, 9); how = '10 × ' + b + ' = ' + 10 * b + ' and ' + (a - 10) + ' × ' + b + ' = ' + (a - 10) * b + '. Add them: ' + a * b + '.'; }
    const m = a * b;
    return { text: a + ' × ' + b, ans: m, wrong: [m + b, m - b, m + 10, m - 10, (a - a % 10) * b + a % 10, k === 2 ? m / 10 : m + a, k === 2 ? m * 10 : m - a], how };
  } },
  divbig: { name: 'Dividing big numbers', t: 30, fast: 10, gen() {
    const k = randi(0, 2); let c, b, q, how;
    if (k === 0) { q = randi(2, 9) * 10; b = randi(2, 9); c = q * b; how = c / 10 + ' ÷ ' + b + ' = ' + q / 10 + ', so ' + c + ' ÷ ' + b + ' = ' + q + '.'; }
    else if (k === 1) { q = randi(11, 24); b = randi(2, 5); c = q * b; how = 'Think: ' + b + ' × ? = ' + c + '. ' + b + ' × ' + q + ' = ' + c + '.'; }
    else { q = randi(12, 99); b = 10; c = q * b; how = c + ' is ' + q + ' tens.'; }
    return { text: c + ' ÷ ' + b, ans: q, wrong: [q + 1, q - 1, q + 10, q - 10, q + 2, k === 0 ? q / 10 : q + 5, k === 0 ? q * 10 : q - 5], how };
  } },
  frac: { name: 'Halves, quarters and doubles', t: 22, fast: 7, gen() {
    const k = randi(0, 4);
    if (k === 0) { const n = randi(4, 50) * 2, a = n / 2; return { text: 'Half of ' + n, ans: a, wrong: [n * 2, a + 1, a - 1, a + 10, a - 10, a + 5], how: a + ' + ' + a + ' = ' + n + ', so half of ' + n + ' is ' + a + '.' }; }
    if (k === 1) { const n = randi(6, 50), a = n * 2; return { text: 'Double ' + n, ans: a, wrong: [a + 2, a - 2, a + 10, a - 10, n + 2, a + 1], how: n + ' + ' + n + ' = ' + a + '.' }; }
    if (k === 2) { const n = randi(2, 12) * 4, a = n / 4; return { text: 'A quarter of ' + n, ans: a, wrong: [n / 2, a + 1, a - 1, n - 4, a + 2, a * 3], how: 'Half of ' + n + ' is ' + n / 2 + '. Half again is ' + a + '.' }; }
    if (k === 3) { const n = randi(2, 10) * 3, a = n / 3; return { text: 'One third of ' + n, ans: a, wrong: [a + 1, a - 1, n - 3, a + 2, a * 2, n * 3], how: 'Share ' + n + ' into 3 equal groups: ' + a + ' in each.' }; }
    const n = randi(2, 12) * 10, a = n / 10; return { text: 'One tenth of ' + n, ans: a, wrong: [a + 1, a - 1, n - 10, a * 2, a + 10, a + 2], how: n + ' ÷ 10 = ' + a + '.' };
  } },
};
// The answer and three wrong answers, in a mixed-up order. The wrong ones are the mistakes people really make.
function mathChoices(p) {
  const least = p.ans > 2 ? 1 : 0, set = [], ok = (v) => Number.isInteger(v) && v >= least && v !== p.ans && !set.includes(v);
  for (const w of mShuffle(p.wrong || [])) if (set.length < 3 && ok(w)) set.push(w);
  const span = Math.max(3, Math.round(p.ans * 0.15));
  for (let guard = 0; set.length < 3 && guard < 80; guard++) { const v = p.ans + randi(-span, span); if (ok(v)) set.push(v); }
  for (let v = p.ans + 1; set.length < 3; v++) if (ok(v)) set.push(v);
  return mShuffle(set.concat([p.ans]));
}
// what to show: the question, and the finished sum. ('? + 8 = 15' already has its question mark.)
function mathQ(p) { return p.ask || (p.text.includes('?') ? p.text : p.text + ' = ?'); }
function mathFull(p) { return p.full || (p.text.includes('?') ? p.text.replace('?', p.ans) : p.text + ' = ' + p.ans); }

// ---------- the tower ----------
const MZONES = [
  { id: 'z1', name: 'Sandy Shore', grade: 'Grade 2', skills: ['add20', 'sub20'], foes: ['tank', 'heli', 'missile', 'artillery'], boss: 'ravok', sky: ['#4fb3e8', '#c9f0ff'], hill: '#5fbf6a', ground: '#e8cf8a', edge: '#f7e6b0' },
  { id: 'z2', name: 'Bamboo Heights', grade: 'Grade 2', skills: ['add100', 'sub100'], foes: ['maser', 'jet', 'ship', 'tank'], boss: 'glacius', sky: ['#7fc8a8', '#e8ffd8'], hill: '#3f9d47', ground: '#8fcf6a', edge: '#b9e88a' },
  { id: 'z3', name: 'Storm Deck', grade: 'Grade 3', skills: ['mul2510', 'mul34'], foes: ['heli', 'ship', 'maser', 'jet'], boss: 'mecha', sky: ['#3a4a8c', '#a8b8e8'], hill: '#4a5a9a', ground: '#7a86a8', edge: '#a8b4d0' },
  { id: 'z4', name: 'Iron Works', grade: 'Grade 3', skills: ['mul69', 'div'], foes: ['bot', 'walker', 'drone', 'zapper'], boss: 'scrapking', sky: ['#5a3a4a', '#f0a868'], hill: '#6a4a52', ground: '#8a7a78', edge: '#b0a09a' },
  { id: 'z5', name: 'Glow Marsh', grade: 'Grades 3 and 4', skills: ['missing', 'place', 'add1000', 'sub1000'], foes: ['drone', 'walker', 'saucer', 'zapper'], boss: 'venomaw', sky: ['#2a2460', '#7a5ac8'], hill: '#3a6a5a', ground: '#4a8a6a', edge: '#7ad0a0' },
  { id: 'z6', name: 'Titan Peak', grade: 'Grade 4', skills: ['mulbig', 'divbig', 'frac', 'mul69'], foes: ['saucer', 'walker', 'zapper', 'bot'], boss: 'igneox', sky: ['#3a1a2a', '#ff8a4a'], hill: '#5a2a2a', ground: '#6a4a48', edge: '#a06a58' },
  { id: 'inf', name: 'Infinity Tower', grade: 'Everything you have learned', endless: true, sky: ['#14122a', '#5a3a9a'], hill: '#2a2452', ground: '#3b3170', edge: '#6a5ab8' },
];
const MBOSSES = ['ravok', 'glacius', 'mecha', 'scrapking', 'venomaw', 'igneox'];
function mathZone(id) { return MZONES.find(z => z.id === id) || MZONES[0]; }
function mathSkillNames(z) { return z.endless ? 'A mix that follows what you find tricky' : z.skills.filter((s, i) => z.skills.indexOf(s) === i).map(s => MSKILLS[s].name).join(', '); }
// The Infinity Tower uses the skills of every zone you have beaten, plus the next one.
function mathOpenSkills() {
  const s = mathSave(), out = [];
  for (const z of MZONES) { if (z.endless) continue; for (const k of z.skills) if (!out.includes(k)) out.push(k); if (!(s.zones[z.id] && s.zones[z.id].stars)) break; }
  return out;
}
function mathAcc(id) { const k = mathSave().skills[id]; return k && k[0] + k[1] >= 4 ? k[0] / (k[0] + k[1]) : 0.7; }

function mathLayout() {
  const W = G.W, H = G.H, k = clamp(Math.min(W / 1150, H / 720), 0.5, 1.8), zf = 1.85 * k;
  return { k, zf, SW: W / zf, gy: H * 0.57 / zf, px: W * 0.26 / zf, fx: W * 0.74 / zf };
}
function mAfter(t, fn) { Mth.run.timers.push({ t, fn }); }

function mathOpen() {
  mathLoad(); Mth.run = null; Mth.bg = null; Mth.view = 'menu';
  G.player = null; G.state = 'mathmenu'; fxReset(); setMusic('title'); buildMath();
}
function mathStart(zoneId, floor) {
  const s = mathSave();
  Mth.run = { zone: mathZone(zoneId), floor: floor || 1, kaiju: KAIJU[s.kaiju] ? s.kaiju : (KAIJU[UI.sel] ? UI.sel : 'gojirex'), hearts: 5, streak: 0, best: 0, kos: 0,
    asked: 0, first: 0, count: 0, missed: {}, queue: [], recent: [], timers: [], t: 0, pt: 0, phase: 'intro', prob: null, opts: [], picked: -1,
    clock: 0, clockMax: Infinity, qt: 0, lunge: 0, flunge: 0, pflash: 0, ult: 0, foe: null, tip: !s.solved,
    pops: [], banner: null, twinkle: null, ust: null, freeze: 0, zoom: 0, dark: 0, cpop: 0, nova: 0, fast: false, dmg: 1, sdur: 0.74, ddur: 1.7, intro: 1.3, fwT: 0, scene: null, smashed: 0, wipe: false };
  G.state = 'math'; fxReset(); showScreen('math'); mathFloor();
}
function mathFloor() {
  const r = Mth.run, z = r.zone, bossFloor = r.floor % 5 === 0;
  let type = null, boss = null, hp;
  if (bossFloor) { boss = z.endless ? MBOSSES[(Math.floor(r.floor / 5) - 1) % MBOSSES.length] : z.boss; hp = z.endless ? 10 + Math.min(8, Math.floor(r.floor / 5) * 2) : 12; }
  else if (z.endless) { type = pick(['tank', 'heli', 'maser', 'jet', 'bot', 'walker', 'drone', 'zapper', 'saucer', 'missile']); hp = 4 + Math.min(5, Math.floor(r.floor / 4)); }
  else { type = z.foes[(r.floor - 1) % z.foes.length]; hp = 4 + Math.ceil(r.floor / 2); }
  r.foe = { type, boss, hp, max: hp, name: boss ? BOSS[boss].name : ENEMY[type].name, slide: 0, flash: 0, t: 0, dead: 0, kx: 0, tilt: 0, hop: 0 };
  r.scene = mScnMake(z, r.floor);      // a new place, time of day and weather on every floor
  r.phase = 'intro'; r.pt = 0; r.prob = null; r.timers.length = 0; r.lunge = 0; r.flunge = 0;
  setMusic(bossFloor ? 'boss' : 'battle');
  r.intro = boss ? 2.9 : 1.3; r.pops.length = 0; r.ust = null; r.ult = 0; r.nova = 0; r.twinkle = null;
  const L = mathLayout();
  if (boss) {      // a boss gets a proper entrance: alarms, stomping, and a roar that shakes the screen
    const glow = BOSS_LOOK[boss].glow;
    sfx('alarm'); mAfter(0.75, () => sfx('alarm'));
    for (let i = 0; i < 4; i++) mAfter(0.75 + i * 0.3, () => { shake(9 + i * 2); sfx('step'); sfx('heavy', { gap: 0.02 }); const bx = L.fx + (1 - r.foe.slide) * L.SW * 0.45; puff(bx, L.gy - 4, 6, '#b9a98a', 10, 24); mBlast(r.scene, bx, 50, 9); mMark(r.scene, 'crack', bx + rand(-16, 16), rand(0, 16), 24); });
    mAfter(1.95, () => {
      sfx('roar', { kind: BOSS[boss].roar || boss, vol: 0.8 }); shake(20); mFlash(glow, 0.25); r.zoom = 0.08;
      for (let k = 0; k < 3; k++) mAfter(k * 0.14, () => ring(L.fx - 30, L.gy - 62, 240, glow, 0.6, 7));
      mBanner(BOSS[boss].name.toUpperCase() + '!', glow, 'BOSS BATTLE', 1.0); mScnRattle(r.scene, true);
    });
  } else mAfter(0.9, () => { puff(L.fx, L.gy - 4, 6, '#cfc8be', 9, 20); shake(4); });
  mathPanel();
}
function mathSkillNow() {
  const r = Mth.run, z = r.zone;
  if (!z.endless) return r.floor % 5 === 0 ? pick(z.skills) : z.skills[(r.floor - 1) % z.skills.length];
  const list = mathOpenSkills(); let total = 0;
  const w = list.map(id => { const v = 1 + 4 * (1 - mathAcc(id)); total += v; return v; });
  let x = Math.random() * total;
  for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) return list[i]; }
  return list[list.length - 1];
}
function mathNew() {
  const r = Mth.run, s = mathSave(), id = mathSkillNow(), sk = MSKILLS[id];
  let p = null;
  for (let tries = 0; tries < 12; tries++) {
    p = null;
    if (sk.facts && Math.random() < 0.35) {      // bring back the facts that were missed before
      const tricky = Object.keys(s.facts).filter(k => s.facts[k].k === id && s.facts[k].s < 3);
      if (tricky.length) p = mFact(pick(tricky));
    }
    if (!p) p = sk.gen();
    if (!r.recent.includes(p.fact || p.text)) break;
  }
  p.skill = id;
  r.recent.push(p.fact || p.text); if (r.recent.length > 4) r.recent.shift();
  return p;
}
function mathAsk(same) {
  const r = Mth.run, s = mathSave();
  if (!same) {
    let retry = null;
    for (let i = 0; i < r.queue.length; i++) if (r.queue[i].due <= r.count) { retry = r.queue.splice(i, 1)[0].p; break; }
    r.prob = retry || mathNew(); r.retry = !!retry; r.scored = false; r.count++; r.slow = false;
    if (!retry) r.asked++;
    r.opts = mathChoices(r.prob);
  }
  // after one "too slow" the clock stops for that problem, so nobody gets stuck losing hearts
  r.clock = 0; r.qt = 0; r.clockMax = s.clock === 'off' || r.slow ? Infinity : MSKILLS[r.prob.skill].t * (s.clock === 'slow' ? 1.8 : 1);
  r.phase = 'ask'; r.pt = 0; r.reveal = false; r.picked = -1;
  mathPanel();
}
// keep score: how each skill is going, and which small facts need more practice
function mathScore(ok) {
  const r = Mth.run, s = mathSave(), p = r.prob;
  if (ok) s.solved++;
  if (!r.scored && !r.retry) { const k = s.skills[p.skill] || (s.skills[p.skill] = [0, 0]); k[ok ? 0 : 1]++; if (ok) r.first++; }
  if (p.fact && (!r.scored || !ok)) {
    let f = s.facts[p.fact];
    if (!ok) { f = f || (s.facts[p.fact] = { w: 0, s: 0, k: p.skill }); f.w++; f.s = 0; }
    else if (f) { f.s++; if (f.s >= 3 && f.w <= 1) delete s.facts[p.fact]; }
  }
  r.scored = true;
  mathStore();
}
function mathAnswer(i) {
  const r = Mth.run;
  if (!r || G.state !== 'math' || r.phase !== 'ask' || !(i >= 0 && i < r.opts.length)) return;
  r.picked = i;
  if (r.opts[i] === r.prob.ans) mathHit(); else mathMiss(i);
}
function mathHit() {
  const r = Mth.run, sk = MSKILLS[r.prob.skill], fast = !r.slow && r.qt <= sk.fast;
  mathScore(true);
  r.streak++; r.best = Math.max(r.best, r.streak); r.cpop = 0.35;
  const ult = r.streak % 5 === 0, dmg = 1 + (fast ? 1 : 0) + (ult ? 2 : 0);
  r.phase = 'strike'; r.pt = 0; r.ult = ult ? Math.min(3, r.streak / 5) : 0; r.fast = fast && !ult; r.dmg = dmg; r.sdur = ult ? 2.75 : r.fast ? 0.98 : 0.74;
  sfx('star');
  if (r.streak % 5 === 4) sfx('ultready');
  const cheer = MCHEERS[r.streak] || (r.streak > 20 && r.streak % 5 === 3 ? 'KAIJU GENIUS!' : '');
  if (cheer) { mBanner(cheer, '#ff9a3c', r.streak + ' in a row', 1.25); shake(8); }
  mathPanel();
  if (ult) { mathUlt(); return; }
  sfx('dash');
  mAfter(r.fast ? 0.2 : 0.27, () => mathImpact(r.fast ? 1 : dmg, false));
  if (r.fast) mAfter(0.58, () => mathImpact(dmg - 1, true));
}
// the moment a hit lands: a tiny freeze, a comic-book star and the foe knocked back
function mathImpact(dmg, second) {
  const r = Mth.run, L = mathLayout(), f = r.foe, col = KAIJU[r.kaiju].glow[0], y = L.gy - 40;
  f.hp = Math.max(0, f.hp - dmg); f.flash = 0.28; f.kx = 22 + dmg * 6; f.tilt = 0.22;
  r.freeze = 0.07; r.zoom = Math.max(r.zoom, 0.05);
  mBlast(r.scene, L.fx + 18, 62 + dmg * 22, 1); mMark(r.scene, second || dmg > 1 ? 'crater' : 'crack', L.fx + rand(-26, 30), rand(-2, 18), 16 + dmg * 6);
  sfx(second ? 'heavy' : 'hit'); shake(8 + dmg * 3);
  burst(L.fx, L.gy - 10, f.boss ? 'crystal' : 'metal', mN(10 + dmg * 4), 1.3);
  sparks(L.fx - 10, y, mN(14), col, 260);
  ring(L.fx - 10, y, 70, '#ffffff', 0.3, 5);
  if (second) explosion(L.fx + rand(-14, 14), y, 30, col);
  mPop(L.fx - 22 + rand(-12, 12), y - 22 + rand(-12, 8), second ? 'DOUBLE HIT!' : pick(MWORDS), second ? '#7fe9ff' : '#ffe14a', second ? 19 : 24);
  floatText(L.fx + 34, L.gy - 108, '−' + dmg, '#ffffff', 20);
}
// five in a row: each kaiju has its own gigantic move
function mathUlt() {
  const r = Mth.run, L = mathLayout(), K = KAIJU[r.kaiju], col = K.glow[0], lvl = r.ult, style = MULT_STYLE[r.kaiju] || 'beam';
  const ab = K.abil.find(a => a.ult), T0 = 0.95, fy = L.gy - 40, items = [], sc = r.scene;
  const tick = (n, t0, t1, fn) => { for (let i = 0; i < n; i++) mAfter(t0 + (t1 - t0) * i / n, () => fn(i)); };
  r.ust = { style, items };
  mBanner((ab ? ab.name : 'ULTIMATE') + '!', col, MULT_RANK[lvl].replace('!', ''), 1.3);
  sfx('ult'); sfx('roar', { kind: r.kaiju, vol: 0.7 }); mFlash(col, 0.3); shake(8);
  // charging up: energy rushes in from all around
  tick(9, 0.3, 0.93, (i) => {
    const a = rand(0, TAU), d = rand(90, 150), x = L.px + 20, y = L.gy - 55;
    for (let k = 0; k < mN(4); k++) { const a2 = a + k * 1.6; part(x + Math.cos(a2) * d, y + Math.sin(a2) * d * 0.7, -Math.cos(a2) * d * 2.6, -Math.sin(a2) * d * 1.8, 0.36, rand(2, 3.4), k % 2 ? col : '#ffffff', 2, { add: true }); }
    ring(x, y, 30, col, 0.25, 3); shake(3 + i);
  });
  if (style === 'beam') {
    mAfter(T0, () => { sfx('maser'); sfx('boom'); mFlash('#ffffff', 0.35); });
    tick(12, T0, 1.9, () => { shake(9); sparks(L.fx, fy + rand(-20, 20), mN(8), col, 320); if (Math.random() < 0.5) explosion(L.fx + rand(-30, 40), fy + rand(-30, 20), 22, col); r.foe.flash = 0.12; r.foe.kx = Math.max(r.foe.kx, 10);
      const q = sc.props.find(p => !p.st && p.x > L.fx - 20); if (q) { explosion(q.x, q.y - q.def.h * q.s * 0.5, 26, col); mPropHurt(sc, q, 9, 1); } });      // the beam carries on and cuts down everything behind the foe
  } else if (style === 'storm') {
    sfx('wind');
    tick(9 + lvl * 2, T0, 1.9, (i) => {
      const x = L.fx + rand(-34, 34), y = L.gy - rand(4, 60);
      bolt(x + rand(-110, 110), -30, x, y, '#ffffff', 5); bolt(x + rand(-60, 60), -30, x, y, col, 3);
      sparks(x, y, mN(8), col, 240); ring(x, L.gy - 4, 46, col, 0.25, 3); shake(8); sfx(i % 2 ? 'zap' : 'thunder');
      if (i % 3 === 0) mFlash('#ffffff', 0.16);
      r.foe.flash = 0.1;
      const q = mPropPick(sc);      // stray bolts set the scenery alight
      if (q && i % 2 === 0) { const ty = q.y - q.def.h * q.s * 0.8; bolt(q.x + rand(-80, 80), -30, q.x, ty, '#ffffff', 4); sparks(q.x, ty, mN(6), col, 200); mPropHurt(sc, q, 2, q.x > L.SW / 2 ? 1 : -1); if (q.def.burn && !q.st) q.fire = 30; }
    });
    tick(10, 0.6, 1.9, () => { for (let k = 0; k < mN(5); k++) part(rand(-20, L.SW * 0.5), rand(20, L.gy), rand(420, 640), rand(-30, 30), 0.5, rand(1.5, 2.6), '#ffffff', 2, { add: true }); });
  } else if (style === 'quake') {
    mAfter(T0, () => { shake(24); sfx('bigboom'); ring(L.px, L.gy - 4, 150, '#fff3c4', 0.5, 8); burst(L.px, L.gy - 4, 'rock', mN(18), 1.6); puff(L.px, L.gy - 6, 8, '#b9a98a', 12, 30); r.freeze = 0.08; mScnRattle(sc, false); mMark(sc, 'crater', L.px, 8, 34); });
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = lerp(L.px + 74, L.fx + 26, i / (n - 1)), t0 = T0 + 0.12 + i * 0.07;
      items.push({ x, t0, h: 46 + i * 11 + lvl * 8, w: 20 + i * 2.4 });
      mAfter(t0, () => { burst(x, L.gy - 4, 'rock', mN(7), 1.4); shake(9); sfx('rock', { gap: 0.03 }); mBlast(sc, x, 44, 9); mMark(sc, 'crack', x, rand(2, 14), 22); if (i === n - 1) { r.foe.hop = 0.001; r.foe.flash = 0.2; } });
    }
  } else if (style === 'wave') {
    mAfter(T0 - 0.1, () => sfx('wave')); mAfter(T0 + 0.5, () => sfx('wave'));
    tick(13, T0, 2.05, () => { const x = mWaveX(r, L); for (let k = 0; k < mN(6); k++) part(x + rand(-40, 30), L.gy - rand(60, 170), rand(-40, 160), rand(-200, -60), 0.6, rand(2, 4), pick(['#ffffff', '#bfe9ff', '#7fd0ff']), 0, { g: 520 }); shake(6); mSweep(sc, x - 30); });
    mAfter(2.2, () => mSweep(sc, 1e9));
  } else if (style === 'cyclone') {
    sfx('wind');
    tick(6 + lvl, T0 + 0.08, 1.9, (i) => {
      items.push({ t0: r.pt, a: rand(-0.9, 0.9) + (i % 2 ? 1.6 : 0), x: L.fx + rand(-14, 14), y: fy + rand(-16, 16) });
      sparks(L.fx, fy, mN(10), '#ffffff', 300); sfx('pinch', { gap: 0.02 }); shake(10);
      r.foe.flash = 0.1; r.foe.kx = 14; r.foe.tilt = (i % 2 ? -1 : 1) * 0.3;
      mBlast(sc, L.fx + rand(-80, 80), 56, 2); mBlast(sc, rand(L.px, L.fx), 40, 1);
      mPop(L.fx + rand(-56, 56), fy - rand(24, 76), pick(['SLASH!', 'SNIP!', 'CHOP!', 'CRUNCH!']), '#ffffff', 14, false);
    });
  } else {      // a volcano on legs: it erupts, and the sky falls on the foe
    mAfter(0.45, () => { sfx('fire'); sfx('boom'); shake(14); for (let k = 0; k < mN(26); k++) part(L.px - 10 + rand(-12, 12), L.gy - 80, rand(-70, 70), rand(-420, -200), rand(0.5, 0.9), rand(4, 9), pick(['#ff8a2c', '#ffe36a', '#ff5a3c']), 3, { add: true, g: 300, grow: -5 }); });
    const n = 8 + lvl * 3;
    for (let i = 0; i < n; i++) {
      const t0 = T0 - 0.2 + 0.95 * i / n, x1 = L.fx + rand(-64, 64), y1 = L.gy - rand(0, 46);
      items.push({ t0, x1, y1, x0: x1 - rand(120, 220), y0: -40, d: 0.3, r: rand(9, 15) });
      mAfter(t0 + 0.3, () => { explosion(x1, y1, 30, '#ff8a2c'); shake(10); sfx(i % 2 ? 'boom' : 'cannon', { gap: 0.05 }); r.foe.flash = 0.1; r.foe.kx = 10; mBlast(sc, x1, 46, 2); mMark(sc, 'crater', x1, rand(-2, 16), 20, 1); });
    }
    for (let i = 0; i < 3 + lvl; i++) {      // a few go astray and land on the scenery
      const q = mPropPick(sc); if (!q) break;
      const t0 = T0 + rand(0, 0.9), x1 = q.x, y1 = q.y - q.def.h * q.s * 0.5;
      items.push({ t0, x1, y1, x0: x1 - rand(120, 220), y0: -40, d: 0.3, r: rand(8, 13) });
      mAfter(t0 + 0.3, () => { explosion(x1, y1, 28, '#ff8a2c'); shake(8); mPropHurt(sc, q, 9, 1); mMark(sc, 'crater', x1, rand(0, 12), 18, 1); });
    }
  }
  // the final blow
  mAfter(1.98, () => {
    const f = r.foe, dmg = r.dmg;
    f.hp = Math.max(0, f.hp - dmg); f.flash = 0.4; f.kx = 60; f.tilt = 0.5; r.freeze = 0.14; r.zoom = 0.12; r.nova = 0.001;
    sfx('bigboom'); sfx('heavy'); shake(26); mFlash('#ffffff', 0.55);
    for (let k = 0; k < 3; k++) ring(L.fx, fy, 120 + k * 70, k ? col : '#ffffff', 0.5 + k * 0.15, 9 - k * 2);
    for (let k = 0; k < mN(3 + lvl * 2); k++) mAfter(k * 0.06, () => explosion(L.fx + rand(-60, 60), fy + rand(-50, 26), rand(26, 40), col));
    burst(L.fx, L.gy - 10, f.boss ? 'crystal' : 'metal', mN(26), 2); sparks(L.fx, fy, mN(30), col, 420);
    mPop(L.fx - 30, fy - 34, MULT_RANK[lvl], col, 24 + lvl * 2);
    floatText(L.fx + 30, L.gy - 132, '−' + dmg, '#ffffff', 26);
    mBlast(sc, L.fx, lvl >= 3 ? 9999 : 150 + lvl * 60, 9); mMark(sc, 'crater', L.fx, 6, 50 + lvl * 8, 1); mScnReact(sc);      // and the scenery pays for it
  });
}
function mWaveX(r, L) { const T = r.pt; return -120 + (L.fx + 200) * clamp((T - 0.95) / 1.03, 0, 1) + Math.max(0, T - 1.98) * 1500; }
function mathMiss(i) {
  const r = Mth.run, p = r.prob, L = mathLayout(), late = i < 0;
  mathScore(false);
  r.streak = 0; r.missed[p.fact || p.text] = p;
  r.phase = 'ouch'; r.pt = 0; r.reveal = !late; r.slow = true;
  if (!late) { r.queue.push({ p, due: r.count + 2 }); sfx('deny'); }
  mAfter(0.3, () => {
    r.hearts--; r.pflash = 0.3;
    sfx('hurt'); shake(9); flash('#ff3b3b', 0.22);
    burst(L.px, L.gy - 20, 'rock', 8, 1);
    mBlast(r.scene, L.px - 14, 84, 1); mMark(r.scene, 'scorch', L.px + rand(-30, 20), rand(0, 16), 22);
    floatText(L.px, L.gy - 112, late ? 'Too slow!' : 'Ouch!', '#ff9a8a', 15);
  });
  mathPanel();
}
function mathFoeDown() {
  const r = Mth.run, L = mathLayout(), f = r.foe;
  r.phase = 'down'; r.pt = 0; r.ddur = f.boss ? 3.7 : 1.7; r.lunge = 0;
  if (f.boss) {      // a boss goes down in a chain of explosions, then one enormous one
    r.freeze = 0.25; sfx('boom'); shake(14);
    for (let k = 0; k < 13; k++) mAfter(0.1 + k * 0.12, () => { explosion(L.fx + rand(-46, 46), L.gy - rand(6, 96), rand(22, 38), pick(['#ff9a3c', '#ffe14a', '#ffffff'])); f.flash = 0.07; shake(8 + k); sfx(k % 2 ? 'boom' : 'cannon', { gap: 0.05 }); const q = mPropPick(r.scene); if (q) mPropHurt(r.scene, q, 2, q.x > L.fx ? 1 : -1); });
    mAfter(1.75, () => {
      sfx('bigboom'); sfx('levelup'); sfx('roar', { kind: r.kaiju, vol: 0.7 }); shake(26); mFlash('#ffffff', 0.6); r.nova = 0.001; r.zoom = 0.12; r.freeze = 0.12;
      for (let k = 0; k < 3; k++) ring(L.fx, L.gy - 40, 160 + k * 90, k ? '#ffe14a' : '#ffffff', 0.6 + k * 0.2, 10 - k * 2);
      burst(L.fx, L.gy - 10, 'gold', mN(30), 2.2); burst(L.fx, L.gy - 10, 'crystal', mN(20), 1.8);
      mBlast(r.scene, L.fx, 9999, 9); mScnReact(r.scene); mMark(r.scene, 'crater', L.fx, 6, 70, 1);      // nothing is left standing
      mBanner('BOSS DEFEATED!', '#ffe14a', r.zone.endless ? '' : r.zone.name.toUpperCase() + ' IS YOURS', 1.9); mConfetti(L, 40);
    });
    mAfter(2.32, () => { shake(16); sfx('heavy'); puff(L.fx + 46, L.gy - 4, 10, '#b9a98a', 12, 24); mMark(r.scene, 'crack', L.fx + 60, 8, 40); });
    for (let k = 0; k < 9; k++) mAfter(2.0 + k * 0.17, () => mFirework(rand(30, L.SW - 30), rand(60, L.gy - 60)));
  } else {      // everything else is sent flying over the horizon
    sfx('boom'); sfx('levelup'); shake(14); r.freeze = 0.1;
    explosion(L.fx, L.gy - 30, 40, '#ff9a3c'); burst(L.fx, L.gy - 10, 'metal', mN(18), 1.8);
    ring(L.fx, L.gy - 30, 170, '#fff3c4', 0.6, 8);
    mBlast(r.scene, L.fx, 130, 1); mMark(r.scene, 'crater', L.fx, 6, 34, 1);
    mAfter(0.95, () => { r.twinkle = { x: L.SW - 34, y: 76, t: 0 }; sfx('star'); sfx('pickup'); });
    mAfter(0.5, () => mFirework(L.SW / 2 - 70, L.gy - 180)); mAfter(0.8, () => mFirework(L.SW / 2 + 70, L.gy - 200));
  }
  mathPanel();
}
function mathNextFloor() {
  const r = Mth.run, s = mathSave(), z = r.zone;
  if (z.endless && r.floor > s.inf) { s.inf = r.floor; mathStore(); }
  if (!z.endless && r.floor >= 5) { mathEnd('clear'); return; }
  r.floor++; r.hearts = Math.min(5, r.hearts + 1); r.wipe = true;
  mathFloor();
}
function mathEnd(kind) {
  const r = Mth.run, s = mathSave(), z = r.zone, acc = r.asked ? r.first / r.asked : 1;
  const e = Mth.end = { kind, zone: z, floor: r.floor, acc, asked: r.asked, first: r.first, best: r.best, missed: Object.keys(r.missed).map(k => r.missed[k]), stars: 0, newBoost: false, smashed: r.smashed };
  if (kind === 'clear') {
    e.stars = Math.min(r.kos ? 2 : 3, acc >= 0.9 ? 3 : acc >= 0.75 ? 2 : 1);
    const old = s.zones[z.id] || { stars: 0, clears: 0 };
    e.newBoost = !old.stars;
    s.zones[z.id] = { stars: Math.max(old.stars, e.stars), clears: old.clears + 1 };
    mathStore(); sfx('win'); setMusic('win');
  } else { sfx('ko'); setMusic('title'); }
  G.state = 'mathmenu'; Mth.view = 'end'; buildMath();
}
// knocked out: try the same floor again with full hearts (it costs the third star)
function mathRetry() {
  const r = Mth.run; if (!r) { mathOpen(); return; }
  if (r.zone.endless) { mathStart('inf', 1); return; }
  r.kos++; r.hearts = 5; r.streak = 0; r.queue.length = 0; r.wipe = false;
  G.state = 'math'; fxReset(); showScreen('math'); mathFloor();
}

function mathUpdate(dt) {
  const r = Mth.run;
  if (r && G.state === 'math' && r.freeze > 0) { r.freeze -= dt; dt *= 0.06; }      // a tiny freeze when a big hit lands
  updateFx(dt);
  if (!r || G.state === 'math' || Mth.view === 'end') mScnUpdate(mScene(), dt);      // (the scenery holds still while paused)
  if (!r) return;
  if (G.state !== 'math') { mathParty(dt); return; }
  r.t += dt; r.pt += dt;
  const f = r.foe, ease = Math.pow(0.0006, dt);
  f.t += dt; if (f.flash > 0) f.flash -= dt; if (r.pflash > 0) r.pflash -= dt;
  f.kx *= ease; f.tilt *= ease; r.zoom *= Math.pow(0.003, dt); if (r.cpop > 0) r.cpop -= dt;
  if (f.hop > 0) { f.hop += dt; if (f.hop > 0.75) f.hop = 0; }
  if (r.nova > 0) { r.nova += dt; if (r.nova > 0.7) r.nova = 0; }
  if (r.twinkle) { r.twinkle.t += dt; if (r.twinkle.t > 0.5) r.twinkle = null; }
  for (let k = r.pops.length - 1; k >= 0; k--) { const p = r.pops[k]; p.t += dt; if (p.t >= p.life) r.pops.splice(k, 1); }
  if (r.banner) { r.banner.t += dt; if (r.banner.t >= r.banner.life) r.banner = null; }
  r.dark = lerp(r.dark, r.ult && r.phase === 'strike' && r.pt < 2.2 ? 1 : 0, 1 - Math.pow(0.0005, dt));
  mathAura(r, dt);
  for (let k = r.timers.length - 1; k >= 0; k--) { const q = r.timers[k]; q.t -= dt; if (q.t <= 0) { r.timers.splice(k, 1); q.fn(); if (Mth.run !== r || G.state !== 'math') return; } }
  switch (r.phase) {
    case 'intro':
      f.slide = f.boss ? easeOut(clamp((r.pt - 0.6) / 1.2, 0, 1)) : easeOut(clamp(r.pt / 0.9, 0, 1));
      if (r.pt > r.intro) { f.slide = 1; mathAsk(); }
      break;
    case 'ask': r.qt += dt; if (r.clockMax < 1e8) { r.clock += dt; if (r.clock >= r.clockMax) mathMiss(-1); } break;
    case 'strike': {
      const u = clamp(r.pt / (r.fast ? 0.78 : 0.55), 0, 1);
      r.lunge = r.ult ? 0 : r.fast ? Math.abs(Math.sin(u * TAU)) : Math.sin(u * Math.PI);
      if (r.pt > r.sdur) { r.lunge = 0; r.ult = 0; r.ust = null; if (f.hp <= 0) mathFoeDown(); else mathAsk(); }
      break;
    }
    case 'ouch':
      r.flunge = Math.sin(clamp(r.pt / 0.6, 0, 1) * Math.PI);
      if (r.pt > 0.85) { r.flunge = 0; if (r.hearts <= 0) mathEnd('ko'); else if (r.reveal) { r.phase = 'reveal'; r.pt = 0; mathPanel(); } else mathAsk(true); }
      break;
    case 'down': f.dead += dt; if (r.pt > r.ddur) mathNextFloor(); break;
  }
}
// the longer the streak, the more the kaiju burns with power
function mathAura(r, dt) {
  if (r.phase === 'down' || r.phase === 'intro') return;
  const L = mathLayout(), col = KAIJU[r.kaiju].glow[0], pips = r.streak % 5, heat = Math.min(1, r.streak / 10) * 0.5 + (pips === 4 ? 0.5 : 0);
  if (heat > 0 && Math.random() < heat * dt * 40) part(L.px + rand(-30, 30), L.gy - rand(0, 60), rand(-10, 10), -rand(50, 110), rand(0.4, 0.7), rand(3, 6), Math.random() < 0.3 ? '#ffffff' : col, 3, { add: true, grow: -6 });
  if (pips === 4 && r.phase === 'ask' && Math.random() < dt * 5) { const a = rand(0, TAU); bolt(L.px + Math.cos(a) * 20, L.gy - 50 + Math.sin(a) * 20, L.px + Math.cos(a) * 66, L.gy - 50 + Math.sin(a) * 48, col, 2); }
}
// fireworks behind the "zone cleared" screen
function mathParty(dt) {
  const e = Mth.end, r = Mth.run;
  if (Mth.view !== 'end' || !e || e.kind !== 'clear' || !r) return;
  e.pt = (e.pt || 0) + dt; r.fwT -= dt;
  if (r.fwT <= 0) { const L = mathLayout(); r.fwT = e.pt < 5 ? rand(0.22, 0.5) : rand(0.6, 1.2); mFirework(rand(20, L.SW - 20), rand(20, L.gy - 30), null, e.pt > 3); mConfetti(L, 5); }
}
// the letter keys A B C D answer (not numbers: they get mixed up with the answers); Enter or Space moves on after a miss
function mathKey(code) {
  const r = Mth.run; if (!r || G.state !== 'math') return false;
  const k = ['KeyA', 'KeyB', 'KeyC', 'KeyD'].indexOf(code);
  if (k >= 0 && r.phase === 'ask') { mathAnswer(k); return true; }
  if (r.phase === 'reveal' && (code === 'Enter' || code === 'Space' || code === 'NumpadEnter')) { if (r.pt > 0.35) mathAsk(); return true; }
  return false;
}
function mathEscape() {
  if (G.state === 'math') { G.state = 'mathmenu'; Mth.view = 'pause'; buildMath(); }
  else if (Mth.view === 'pause') mathAct('mresume');
  else if (Mth.view === 'menu') mathAct('mquit');
  else mathAct('mmenu');
}
function mathAct(name, id) {
  const s = mathSave();
  const refocus = (sel) => { const b = document.querySelector(sel); if (b) b.focus(); };
  switch (name) {
    case 'math': mathOpen(); break;
    case 'mkaiju': if (KAIJU[id]) { s.kaiju = id; mathStore(); sfx('roar', { kind: id, vol: 0.5, gap: 0.4 }); buildMath(); refocus('#math-body [data-act="mkaiju"][data-id="' + id + '"]'); } break;
    case 'mclock': s.clock = id; mathStore(); buildMath(); refocus('#math-body [data-act="mclock"][data-id="' + id + '"]'); break;
    case 'mzone': mathStart(id, 1); break;
    case 'mans': mathAnswer(+id); break;
    case 'mnext': if (Mth.run && G.state === 'math' && Mth.run.phase === 'reveal') mathAsk(); break;
    case 'mcard': Mth.view = 'card'; buildMath(); break;
    case 'mmenu': Mth.run = null; Mth.bg = null; Mth.view = 'menu'; G.state = 'mathmenu'; setMusic('title'); buildMath(); break;
    case 'mretry': mathRetry(); break;
    case 'mresume': if (Mth.run) { G.state = 'math'; showScreen('math'); mathPanel(); } break;
    case 'mquit': Mth.run = null; G.state = 'title'; setMusic('title'); buildTitle(); break;
  }
}

// ---------- the question and the answer buttons (under the battle) ----------
function mathPanel() {
  const r = Mth.run, q = $('math-q'), o = $('math-opts'), h = $('math-how');
  if (!r || !q) return;
  if (r.phase === 'intro' || r.phase === 'down') {
    q.textContent = r.phase === 'down' ? (r.foe.boss ? 'Boss defeated!' : 'Floor cleared!') : r.foe.boss ? 'BOSS: ' + r.foe.name + '!' : 'Floor ' + r.floor + ': ' + r.foe.name;
    o.innerHTML = ''; h.textContent = r.phase === 'intro' && r.tip ? 'Pick the right answer to attack. The keys A B C D work too.' : '';
    return;
  }
  const p = r.prob, done = r.phase !== 'ask', show = r.phase === 'strike' || r.reveal;
  q.textContent = done && show ? mathFull(p) : mathQ(p);
  o.innerHTML = r.opts.map((v, i) => '<button class="btn mopt' + (done && show && v === p.ans ? ' right' : '') + (done && i === r.picked && v !== p.ans ? ' wrong' : '') +
    '" data-act="mans" data-id="' + i + '"' + (done ? ' disabled' : '') + '><kbd>' + 'ABCD'[i] + '</kbd>' + v + '</button>').join('');
  if (done && r.reveal) {
    h.innerHTML = '<span></span>' + (r.phase === 'reveal' ? '<button class="btn small" data-act="mnext">Got it!</button>' : '');
    h.firstChild.textContent = p.how || mathFull(p);
    const b = h.querySelector('button'); if (b) b.focus();
  } else {
    h.textContent = r.phase === 'ouch' ? 'Too slow! Take your time on this one.' : r.tip && r.count <= 2 ? 'Answer fast for a double hit. Five right in a row is an ULTIMATE!' : '';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();     // so Space or Enter cannot pick an answer by accident
  }
}
// ---------- the tower menu, the end of a run, the report card, and pause ----------
function mathStars(n) { return '<em class="stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i></em>'; }
function buildMath() {
  const s = mathSave(), v = Mth.view, T = $('math-title'), B = $('math-body');
  let h = '';
  if (v === 'menu') {
    const mine = KAIJU[s.kaiju] ? s.kaiju : (KAIJU[UI.sel] ? UI.sel : 'gojirex'), boost = mathBoost();
    T.textContent = 'Math Tower';
    h = '<p class="hint">Every right answer is an attack. Answer fast for a double hit. Five in a row is an ULTIMATE!</p>' +
      '<div class="rowb center"><span>Your kaiju</span>' + Object.keys(KAIJU).map(id => '<button class="btn small' + (id === mine ? ' sel' : '') + '" data-act="mkaiju" data-id="' + id + '">' + KAIJU[id].name + '</button>').join('') + '</div>' +
      '<div class="rowb center"><span>Battle clock</span>' + [['off', 'Off'], ['slow', 'Slow'], ['fast', 'Fast']].map(c => '<button class="btn small' + (s.clock === c[0] ? ' sel' : '') + '" data-act="mclock" data-id="' + c[0] + '">' + c[1] + '</button>').join('') +
      '<small>' + (s.clock === 'off' ? 'Foes wait for you.' : s.clock === 'slow' ? 'Foes attack if you take a long time.' : 'Foes attack sooner.') + '</small></div>' +
      '<div id="mzones">' + MZONES.map((z, i) => {
        const done = s.zones[z.id];
        return '<button class="btn mzone" data-act="mzone" data-id="' + z.id + '"><b>' + (z.endless ? '∞ ' : (i + 1) + '. ') + z.name + '</b>' +
          (z.endless ? '<em class="stars">' + (s.inf ? 'Best: floor ' + s.inf : '') + '</em>' : mathStars(done ? done.stars : 0)) + '<span>' + z.grade + ': ' + mathSkillNames(z) + '</span></button>';
      }).join('') + '</div>' +
      '<p class="note">' + (boost ? 'Brain Boost: your adventure kaiju is ' + boost * 3 + '% stronger. ' : '') + 'Beat a zone boss to earn a Brain Boost for your adventure. ' + (s.solved ? s.solved + ' problems solved so far.' : '') + '</p>' +
      '<div class="rowb center"><button class="btn" data-act="mcard">Report Card</button><button class="btn" data-act="mquit">Back</button></div>';
  } else if (v === 'card') {
    T.textContent = 'Report Card';
    const rows = Object.keys(MSKILLS).map(id => {
      const k = s.skills[id], n = k ? k[0] + k[1] : 0, pct = n ? Math.round(k[0] / n * 100) : 0;
      return '<tr' + (n ? '' : ' class="none"') + '><td>' + MSKILLS[id].name + '</td><td>' + (n ? k[0] + ' of ' + n : 'not tried yet') + '</td><td><i class="bar"><b style="width:' + pct + '%" class="' + (pct >= 85 ? 'good' : pct >= 65 ? 'ok' : 'low') + '"></b></i></td><td>' + (n ? pct + '%' : '') + '</td></tr>';
    }).join('');
    const tricky = Object.keys(s.facts).filter(k => s.facts[k].s < 3).sort((a, b) => s.facts[b].w - s.facts[a].w).slice(0, 14);
    h = '<p class="hint">Right first time, for each kind of problem.</p><div class="mscroll"><table class="mcard">' + rows + '</table></div>' +
      '<p class="mtricky"><b>Facts to practise:</b> ' + (tricky.length ? tricky.map(k => '<span>' + mathFull(mFact(k)) + '</span>').join('') : 'none right now. Nice!') + '</p>' +
      '<p class="note">' + s.solved + ' problems solved. Missed facts come back more often until they are answered right three times.</p>' +
      '<div class="rowb center"><button class="btn" data-act="mmenu">Back</button></div>';
  } else if (v === 'pause') {
    T.textContent = 'Paused';
    h = '<div class="menu"><button class="btn big" data-act="mresume">Resume</button>' +
      '<label>Sound effects <input type="range" min="0" max="100" value="' + Math.round(G.settings.sfx * 100) + '" data-set="sfx"></label>' +
      '<label>Music <input type="range" min="0" max="100" value="' + Math.round(G.settings.music * 100) + '" data-set="music"></label>' +
      '<button class="btn" data-act="mmenu">Leave the Tower</button></div>';
  } else {
    const e = Mth.end, z = e.zone, pct = Math.round(e.acc * 100);
    const review = e.missed.length ? '<p class="mtricky"><b>Worth another look:</b> ' + e.missed.slice(0, 8).map(p => '<span>' + mathFull(p) + '</span>').join('') + '</p>' : '<p class="hint">Not a single miss. Amazing!</p>';
    const line = '<p>' + e.first + ' of ' + e.asked + ' right first time (' + pct + '%). Best streak: ' + e.best + '.' + (e.smashed ? ' Things smashed: ' + e.smashed + '.' : '') + '</p>';
    if (e.kind === 'clear') {
      const nx = MZONES[MZONES.indexOf(z) + 1];
      T.textContent = z.name + ' cleared!';
      h = '<p class="bigstars">' + mathStars(e.stars) + '</p>' + line +
        (e.newBoost ? '<p class="hint">Brain Boost! Your adventure kaiju is now ' + mathBoost() * 3 + '% stronger.</p>' : '') +
        (e.stars < 3 ? '<p class="note">' + (e.acc >= 0.9 ? 'Clear it without being knocked out for 3 stars.' : 'Get 9 out of 10 right first time for 3 stars.') + '</p>' : '') + review +
        '<div class="rowb center">' + (nx ? '<button class="btn big" data-act="mzone" data-id="' + nx.id + '">Next: ' + nx.name + '</button>' : '') + '<button class="btn" data-act="mmenu">Tower Menu</button></div>';
    } else {
      T.textContent = 'Knocked out!';
      h = '<p>' + (z.endless ? 'You climbed ' + (e.floor - 1) + ' floor' + (e.floor === 2 ? '' : 's') + ' of the Infinity Tower. Your best is ' + mathSave().inf + '.' : 'The ' + (e.floor % 5 === 0 ? 'boss' : 'foe') + ' on floor ' + e.floor + ' got you this time.') + '</p>' + line + review +
        '<div class="rowb center"><button class="btn big" data-act="mretry">' + (z.endless ? 'Climb Again' : 'Try Floor ' + e.floor + ' Again') + '</button><button class="btn" data-act="mmenu">Tower Menu</button></div>';
    }
  }
  B.innerHTML = h;
  showScreen('mathmenu');
  if (v === 'menu') { const b = document.querySelector('#mzones .btn'); if (b) b.focus(); }
}

// ---------- the show: what makes a right answer feel enormous ----------
const MWORDS = ['POW!', 'BAM!', 'WHAM!', 'SMASH!', 'CRUNCH!', 'KA-POW!', 'BOOM!', 'THWACK!'];
const MCHEERS = { 3: 'ON FIRE!', 8: 'UNSTOPPABLE!', 13: 'MATH MONSTER!', 18: 'LEGENDARY!' };
const MULT_STYLE = { gojirex: 'beam', mothrai: 'storm', kragodon: 'quake', raijura: 'wave', krabnok: 'cyclone', cindertusk: 'meteor' };
const MULT_RANK = ['', 'ULTIMATE!', 'MEGA ULTIMATE!', 'GIGA ULTIMATE!'];
const M_FIREWORK = ['#ffe14a', '#ff6a8a', '#7fe9ff', '#9dff7a', '#ffb43c', '#d98bff'];
function mN(n) { return G.simple ? Math.ceil(n * 0.5) : n; }      // fewer bits on Simple Graphics
function mFlash(col, a) { flash(col, G.settings && G.settings.shake === false ? a * 0.35 : a); }
function mPop(x, y, word, col, size, star) {
  const r = Mth.run; if (r.pops.length > 14) r.pops.shift();
  r.pops.push({ x, y, word, col: col || '#ffe14a', size: size || 24, star: star !== false, t: 0, life: 0.8, rot: rand(-0.2, 0.2) });
}
function mBanner(text, col, sub, life) { Mth.run.banner = { text, col: col || '#ffe14a', sub: sub || '', t: 0, life: life || 1.3 }; }
function mFirework(x, y, col, quiet) {
  const c = col || pick(M_FIREWORK), n = mN(26);
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(-0.1, 0.1), sp = rand(90, 190); part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.6, 1), rand(1.8, 3), i % 4 ? c : '#ffffff', 2, { add: true, drag: 2.2, g: 90 }); }
  ring(x, y, 60, c, 0.4, 4); if (!quiet) sfx('pop', { gap: 0.09 });
}
function mConfetti(L, n) { for (let i = 0; i < mN(n); i++) part(rand(0, L.SW), rand(-30, -5), rand(-30, 30), rand(60, 150), rand(1.6, 2.6), rand(2, 3.6), pick(M_FIREWORK), 1, { g: 60, drag: 0.6 }); }
// a spiky comic-book star, drawn around the origin
function mStar(c, rx, ry, inner, n, rot) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? inner : 1; c.lineTo(Math.cos(a) * rx * q, Math.sin(a) * ry * q); }
  c.closePath();
}
// streaks of light rushing in toward one point (straight on the screen)
function mSpeedLines(ctx, cx, cy, W, H, col, a, t) {
  const n = 34, R = Math.hypot(W, H), fr = Math.floor(t * 20);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = alpha(col, 0.2 * a);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const ang = (i + hash2(i, fr, 7)) / n * TAU, r0 = R * (0.15 + 0.13 * hash2(i, fr, 9)), w = 0.012 + 0.02 * hash2(i, fr, 3);
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); ctx.lineTo(cx + Math.cos(ang - w) * R, cy + Math.sin(ang - w) * R); ctx.lineTo(cx + Math.cos(ang + w) * R, cy + Math.sin(ang + w) * R);
  }
  ctx.fill(); ctx.globalCompositeOperation = 'source-over';
}
function mGlowDisc(ctx, x, y, rad, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, alpha('#ffffff', a)); g.addColorStop(0.35, alpha(col, a * 0.8)); g.addColorStop(1, alpha(col, 0));
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
}
// the ULTIMATE moves themselves (in stage units, on top of the fighters)
function mathUltDraw(ctx, r, L, col, px, py, grow, t) {
  const T = r.pt, st = r.ust.style, lvl = r.ult, gy = L.gy;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (st === 'beam' && T > 0.95 && T < 2.08) {
    const e = clamp((T - 0.95) / 0.08, 0, 1) * clamp((2.08 - T) / 0.12, 0, 1), x0 = px + 40 * grow, y0 = py - 64 * grow, x1 = L.SW + 80;
    const y1 = y0 + (gy - 40 - y0) / (L.fx - x0) * (x1 - x0), w = (38 + lvl * 9) * e * (0.92 + 0.08 * Math.sin(t * 70));
    ctx.globalCompositeOperation = 'lighter';
    for (const [m, al, c] of [[1.9, 0.18, col], [1.25, 0.45, col], [0.75, 0.9, col], [0.36, 1, '#ffffff']]) { ctx.strokeStyle = alpha(c, al * e); ctx.lineWidth = w * m; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.strokeStyle = alpha('#ffffff', 0.55 * e); ctx.lineWidth = 2.5;
    for (let k = 0; k < 6; k++) { const u = (t * 2.4 + k / 6) % 1; ell(ctx, lerp(x0, x1, u), lerp(y0, y1, u), w * 0.22, w * (0.75 + u * 0.5)); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    mGlowDisc(ctx, x0, y0, w * 1.5, col, 0.9 * e);
  } else if (st === 'storm') {
    const a = clamp((T - 0.3) / 0.5, 0, 1) * clamp((2.5 - T) / 0.4, 0, 1);
    ctx.fillStyle = 'rgba(34,30,66,' + (0.8 * a).toFixed(2) + ')';
    for (let i = 0; i < 8; i++) { ell(ctx, L.SW * i / 7 + Math.sin(t * 0.8 + i) * 14, 6 + 16 * hash2(i, 3, 5), 100, 30 + 14 * hash2(i, 4, 5)); ctx.fill(); }
  } else if (st === 'quake') {
    for (const it of r.ust.items) {
      const e = easeOut(clamp((T - it.t0) / 0.1, 0, 1)) * clamp((2.6 - T) / 0.25, 0, 1); if (e <= 0) continue;
      const h = it.h * e, w = it.w, x = it.x;
      ctx.beginPath(); ctx.moveTo(x - w, gy + 3); ctx.lineTo(x - w * 0.15, gy - h); ctx.lineTo(x + w * 0.9, gy + 3); ctx.closePath(); ctx.fillStyle = '#9aa2ad'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - w * 0.15, gy - h); ctx.lineTo(x + w * 0.9, gy + 3); ctx.lineTo(x + w * 0.15, gy + 3); ctx.closePath(); ctx.fillStyle = '#5f6570'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - w, gy + 3); ctx.lineTo(x - w * 0.15, gy - h); ctx.lineTo(x + w * 0.9, gy + 3); ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 2.5; ctx.stroke();
    }
  } else if (st === 'wave' && T > 0.95) {
    const x = mWaveX(r, L), h = 150 + lvl * 14, wob = Math.sin(t * 9) * 5;
    ctx.beginPath(); ctx.moveTo(x - 760, gy + 14); ctx.lineTo(x - 600, gy - h * 0.42);
    ctx.bezierCurveTo(x - 300, gy - h * 0.5 + wob, x - 150, gy - h * 0.8, x - 40, gy - h);
    ctx.bezierCurveTo(x + 30, gy - h - 14, x + 74, gy - h * 0.8, x + 60, gy - h * 0.52);
    ctx.bezierCurveTo(x + 34, gy - h * 0.74, x + 4, gy - h * 0.5, x + 14, gy + 14); ctx.closePath();
    ctx.fillStyle = 'rgba(47,143,214,0.92)'; ctx.fill(); ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 600, gy - h * 0.26); ctx.bezierCurveTo(x - 300, gy - h * 0.3 + wob, x - 130, gy - h * 0.55, x - 46, gy - h * 0.82);
    ctx.lineTo(x - 26, gy - h * 0.56); ctx.bezierCurveTo(x - 140, gy - h * 0.3, x - 300, gy - h * 0.1 + wob, x - 600, gy - h * 0.06); ctx.closePath();
    ctx.fillStyle = 'rgba(140,214,255,0.6)'; ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 9; k++) { const u = k / 8; ell(ctx, x - 150 + u * 210 - (u > 0.8 ? (u - 0.8) * 90 : 0), gy - h * (0.8 + 0.2 * Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.5)) + (u > 0.8 ? (u - 0.8) * 170 : 0) - 4 + Math.sin(t * 12 + k) * 3, 13 - k * 0.4, 10); ctx.fill(); }
  } else if (st === 'cyclone') {
    ctx.globalCompositeOperation = 'lighter';
    if (T > 0.95 && T < 1.98) for (let k = 0; k < 3; k++) { ctx.strokeStyle = alpha(k ? col : '#ffffff', 0.6); ctx.lineWidth = 5 - k; ctx.beginPath(); ctx.ellipse(px, py - 34, 50 + k * 12, 30 + k * 7, 0, t * 19 + k * 2.1, t * 19 + k * 2.1 + 2.3); ctx.stroke(); }
    for (const it of r.ust.items) {
      const age = T - it.t0; if (age < 0 || age > 0.24) continue;
      const len = 95 * clamp(age / 0.07, 0, 1), f = 1 - age / 0.24, cx = Math.cos(it.a), sy = Math.sin(it.a);
      for (const [w, c] of [[11, col], [4.5, '#ffffff']]) { ctx.strokeStyle = alpha(c, f); ctx.lineWidth = w * f; ctx.beginPath(); ctx.moveTo(it.x - cx * len, it.y - sy * len); ctx.lineTo(it.x + cx * len, it.y + sy * len); ctx.stroke(); }
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (st === 'meteor') {
    for (const it of r.ust.items) {
      const u = (T - it.t0) / it.d; if (u <= 0 || u >= 1) continue;
      const x = lerp(it.x0, it.x1, u), y = lerp(it.y0, it.y1, u), dx = (it.x1 - it.x0), dy = (it.y1 - it.y0), dl = Math.hypot(dx, dy), tx = x - dx / dl * 80, ty = y - dy / dl * 80;
      ctx.globalCompositeOperation = 'lighter';
      for (const [w, c, al] of [[it.r * 1.9, '#ff5a2c', 0.35], [it.r * 0.9, '#ffe36a', 0.8]]) { ctx.strokeStyle = alpha(c, al); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath(); ctx.arc(x, y, it.r, 0, TAU); ctx.fillStyle = '#5a2c1c'; ctx.fill(); ctx.strokeStyle = '#ffb43c'; ctx.lineWidth = 3; ctx.stroke();
    }
  }
}

// ---------- drawing the battle ----------
function mHeart(c, x, y, s, col) {
  c.beginPath(); c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.8, y - s * 1.25, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.8, y - s * 1.25, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
  c.fillStyle = col; c.fill(); c.lineWidth = Math.max(1.5, s * 0.22); c.strokeStyle = '#1e1b2e'; c.stroke();
}
function mathRender(ctx) {
  const W = G.W, H = G.H, L = mathLayout(), r = Mth.run, z = r ? r.zone : MZONES[0], t = G.realT, k = L.k, gyp = L.gy * L.zf;
  const cz = 1 + (r ? r.zoom : 0), cox = W / 2 * (1 - cz) * G.dpr, coy = gyp * (1 - cz) * G.dpr;      // a little camera punch on big hits
  ctx.setTransform(G.dpr * cz, 0, 0, G.dpr * cz, cox, coy); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // the place itself: sky, far scenery, things to smash, the tower and the ground (see mathscene.js)
  const sc = mScene();
  mScnDraw(ctx, sc, L, r, t, cz, cox, coy);

  const kid = r ? r.kaiju : (KAIJU[mathSave().kaiju] ? mathSave().kaiju : (KAIJU[UI.sel] ? UI.sel : 'gojirex')), K = KAIJU[kid], stage = Math.min(2, Math.floor(mathBoost() / 2));
  const col = K.glow[0], ultOn = !!r && r.ult > 0 && r.phase === 'strike' && !!r.ust, T = r ? r.pt : 0;
  // an ULTIMATE dims the world and pulls every eye to the kaiju
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  if (r && r.dark > 0.01) { ctx.fillStyle = 'rgba(12,8,34,' + (0.62 * r.dark).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  if (ultOn && T < 1.98) mSpeedLines(ctx, L.px * L.zf, (L.gy - 55) * L.zf, W, H, col, clamp(T / 0.3, 0, 1), t);

  // the fighters, in "stage" units so the particle effects are the right size
  const sx = G.shakeX || 0, sy = G.shakeY || 0, ZF = L.zf * G.dpr;
  ctx.setTransform(ZF * cz, 0, 0, ZF * cz, cox + sx * G.dpr, coy + sy * G.dpr);
  const lunge = r ? r.lunge : 0, pips = r ? r.streak % 5 : 0;
  let px = L.px + lunge * 92, py = L.gy, grow = 1, spin, pjaw = lunge, patk = lunge, pmove = lunge > 0.05 ? 1 : 0, pcharge = pips / 5 * 0.6;
  if (ultOn) {
    const a = clamp((T - 0.95) / 1.03, 0, 1), st = r.ust.style, on = T > 0.95 && T < 1.98;
    grow = 1 + 0.22 * easeOut(clamp(T / 0.5, 0, 1)) * clamp((2.7 - T) / 0.4, 0, 1); pcharge = 1; pjaw = on ? 1 : 0.6; patk = on ? 1 : 0; pmove = 1;
    if (st === 'quake') py -= Math.sin(clamp((T - 0.55) / 0.4, 0, 1) * Math.PI) * 110;
    else if (st === 'storm') py -= 26 * (grow - 1) / 0.22;
    else if (st === 'cyclone' && on) { px = lerp(L.px, L.fx + 56, 1 - Math.abs(((a * 4) % 2) - 1)); spin = T * 28; }
    else if (st === 'beam' && on) px -= 6 + Math.sin(t * 50) * 1.5;
  } else if (r && r.phase === 'down') { py -= Math.abs(Math.sin(r.pt * 8)) * 14; pjaw = 1; }      // a happy stomp
  if (r && G.state === 'math' && pips === 4 && r.phase === 'ask') mGlowDisc(ctx, px, py - 46, 96 + 8 * Math.sin(t * 6), col, 0.3 + 0.1 * Math.sin(t * 6));
  const pscale = BASE_SCALE * 1.2 * grow, plook = { body: K.body, pal: K.pal, glow: K.glow[stage] };
  if (r && !r.ult && r.phase === 'strike' && lunge > 0.3) {      // speed ghosts behind a lunge
    for (let i = 2; i >= 1; i--) { ctx.globalAlpha = 0.14 * (3 - i); drawKaijuFig(ctx, plook, { x: px - i * 30, y: py, t, ph: 0, move: 1, face: 1, scale: pscale, stage, charge: 0, jaw: 0, atk: lunge }); }
    ctx.globalAlpha = 1;
  }
  drawKaijuFig(ctx, plook, { x: px, y: py, t, ph: 0, move: pmove, face: 1, scale: pscale, stage, charge: pcharge, jaw: pjaw, atk: patk, flash: !!(r && r.pflash > 0), spin });
  if (r) {
    const f = r.foe, d = f.dead, hop = f.hop > 0 ? Math.sin(f.hop / 0.75 * Math.PI) * 95 : 0;
    const fx = L.fx + (1 - f.slide) * L.SW * 0.45 - r.flunge * 96, charge = r.clockMax < 1e8 && r.phase === 'ask' ? r.clock / r.clockMax : 0;
    if (f.boss) {
      const fall = d > 1.75 ? Math.min(1, (d - 1.75) / 0.55) : 0, jit = d > 0 && d < 1.75 ? rand(-3, 3) : 0, fade = d > 2.7 ? clamp(1 - (d - 2.7) / 0.6, 0, 1) : 1;
      const roar = r.phase === 'intro' && r.pt > 1.95 && r.pt < 2.6 ? 1 : 0;
      if (fade > 0.01) {
        ctx.globalAlpha = fade;
        drawKaijuFig(ctx, BOSS_LOOK[f.boss], { x: fx + f.kx + jit, y: L.gy - hop, t: f.t, ph: 1.7, move: r.flunge > 0.05 || f.slide < 1 ? 1 : 0, face: -1, scale: BASE_SCALE * 1.45, stage: 1,
          charge: Math.max(charge, roar), jaw: Math.max(r.flunge, roar, charge > 0.8 ? 0.6 : 0), atk: r.flunge, flash: f.flash > 0, lean: -(f.tilt * 0.6 + fall * fall * 1.45) });
        ctx.globalAlpha = 1;
      }
    } else {
      const E = ENEMY[f.type], sc = E.fly ? 2.6 : clamp(84 / E.w, 2.2, 5.2), cy = E.fly ? -56 : -28;      // cy: the middle of the machine, above its feet
      let ox = fx + f.kx, oy = L.gy - hop, rot = f.tilt, s2 = 1, show = true;
      if (d > 0) { const u = d / 0.95; show = u < 1; ox = lerp(fx, L.SW - 34, u); oy = lerp(L.gy, 76 - cy, u) - Math.sin(u * Math.PI) * 30; rot = d * 15; s2 = 1 - 0.8 * u; }      // blasted off over the horizon
      if (show) {
        if (E.fly && !d) shadow(ctx, fx, L.gy, 30, 7, 0.22);
        ctx.save(); ctx.translate(ox, oy + cy); ctx.rotate(rot); ctx.scale(s2, s2); ctx.translate(0, -cy);
        if (E.fly) {      // flying machines are drawn high above their own shadow: bring them down to hover just over the ground
          ctx.beginPath(); ctx.rect(-320, -420, 640, 460); ctx.clip();
          ctx.translate(0, (f.type === 'jet' || f.type === 'saucer' ? 70 : 46) * sc - 56 + Math.sin(f.t * 2) * 3);
        }
        ctx.scale(sc, sc);
        drawEnemyFig(ctx, { type: f.type, x: 0, y: 0, t: f.t, aim: Math.PI, heading: Math.PI, face: -1, moving: r.flunge > 0.05, flash: f.flash, charge });
        ctx.restore();
      }
    }
    if (ultOn) mathUltDraw(ctx, r, L, col, px, py, grow, t);
    if (r.nova > 0) { const u = r.nova / 0.7; mGlowDisc(ctx, L.fx, L.gy - 40, 40 + 240 * easeOut(u), col, 1 - u); }
    if (r.twinkle) { const u = r.twinkle.t / 0.5, q = Math.sin(u * Math.PI) * 26; ctx.save(); ctx.translate(r.twinkle.x, r.twinkle.y); ctx.rotate(u * 1.4); mStar(ctx, q, q, 0.2, 4, 0); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore(); }
  }
  drawParticles(ctx, 0); drawRings(ctx);
  ctx.globalCompositeOperation = 'lighter'; drawParticles(ctx, 1); ctx.globalCompositeOperation = 'source-over';
  drawBoltsBeams(ctx);
  mScnRain(ctx, sc, L, t);
  if (r) {
    // comic-book words where the hits land
    for (const p of r.pops) {
      const u = p.t / p.life, q = u < 0.16 ? 0.4 + 0.95 * easeOut(u / 0.16) : 1.35 - 0.35 * clamp((u - 0.16) / 0.14, 0, 1);
      ctx.save(); ctx.globalAlpha = clamp((1 - u) * 4, 0, 1); ctx.translate(p.x, p.y - u * 14); ctx.rotate(p.rot); ctx.scale(q, q);
      if (p.star) {
        ctx.font = p.size.toFixed(1) + 'px ' + TITLE_FONT; const tw = ctx.measureText(p.word).width, rx = tw * 0.5 + p.size * 1.05, ry = p.size * 1.5;
        mStar(ctx, rx, ry, 0.74, 11, p.rot * 4); ctx.fillStyle = p.col; ctx.fill(); ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
        mStar(ctx, rx * 0.82, ry * 0.8, 0.74, 11, p.rot * 4); ctx.fillStyle = '#fffbe0'; ctx.fill();
        bigTxt(ctx, p.word, 0, 1, p.size, '#ff3b3b');
      } else bigTxt(ctx, p.word, 0, 0, p.size, p.col);
      ctx.restore();
    }
    // the streak, loud and proud above the kaiju
    if (G.state === 'math' && r.streak >= 2 && !ultOn && !r.banner && r.phase !== 'intro') {
      const q = 1 + clamp(r.cpop / 0.35, 0, 1) * 0.8, ccol = r.streak >= 15 ? '#ff6ad5' : r.streak >= 10 ? '#ff5a3c' : r.streak >= 5 ? '#ffb43c' : '#ffe14a';
      ctx.save(); ctx.translate(L.px - 4, L.gy - 146); ctx.rotate(-0.08); ctx.scale(q, q);
      txt(ctx, String(r.streak), 0, 0, 34, ccol, 'center', 700, 7); bigTxt(ctx, 'IN A ROW!', 0, 23, 14, '#ffffff');
      ctx.restore();
    }
  }
  drawTexts(ctx);
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  if (G.flash && G.flash.a > 0.01) { ctx.fillStyle = alpha(G.flash.col, clamp(G.flash.a, 0, 1)); ctx.fillRect(0, 0, W, H); }
  if (!r || G.state !== 'math') return;

  // hearts and the ULTIMATE meter on the left, the foe on the right
  const u = uiScale(), f = r.foe;
  panel(ctx, 12 * u, 10 * u, 270 * u, 84 * u, 16 * u);
  for (let i = 0; i < 5; i++) mHeart(ctx, (38 + i * 36) * u, 36 * u, 12 * u * (i === r.hearts && r.pflash > 0 ? 1.4 : 1), i < r.hearts ? '#ff4a5a' : 'rgba(255,255,255,0.18)');
  const hot = pips === 4;
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < pips ? col : 'rgba(255,255,255,0.18)'; rrect(ctx, (24 + i * 26) * u, 62 * u, 21 * u, 12 * u, 5 * u); ctx.fill(); ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 2 * u; ctx.stroke(); }
  txt(ctx, hot ? 'NEXT: ULTIMATE!' : 'Ultimate', 158 * u, 68 * u, (hot ? 12.5 + Math.sin(t * 8) : 13) * u, hot ? '#ffe14a' : '#ffffff', 'left', 700);
  bigTxt(ctx, z.name.toUpperCase(), W / 2, 30 * u, 30 * u, '#ffe14a');
  txt(ctx, 'Floor ' + r.floor + (z.endless ? '' : ' of 5'), W / 2, 60 * u, 16 * u, '#ffffff', 'center', 600);
  const bw = 230 * u, bx = W - 24 * u - bw;
  panel(ctx, bx - 12 * u, 10 * u, bw + 24 * u, (r.clockMax < 1e8 ? 84 : 62) * u, 16 * u);
  txt(ctx, f.name, bx + bw, 27 * u, 16 * u, f.boss ? '#ffb43c' : '#ffffff', 'right', 700);
  uiBar(ctx, bx, 42 * u, bw, 15 * u, f.hp / f.max, '#ff7a6a', '#c93a3a');
  if (r.clockMax < 1e8) {
    const c = r.phase === 'ask' ? r.clock / r.clockMax : 0;
    uiBar(ctx, bx, 70 * u, bw, 9 * u, c, c > 0.75 ? '#ff5a3c' : '#ffd54a', c > 0.75 ? '#c93a2c' : '#ff9a2c');
  }
  // a boss is coming: hazard tape and a big red warning
  if (f.boss && r.phase === 'intro' && r.pt < 1.9) {
    const a = clamp(r.pt / 0.2, 0, 1) * clamp((1.9 - r.pt) / 0.3, 0, 1), pulse = 0.5 + 0.5 * Math.sin(t * 9), h = 36 * u, step = 64 * u;
    ctx.fillStyle = 'rgba(255,40,40,' + (0.16 * a * pulse).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    for (const [y, dir] of [[H * 0.2, 1], [H * 0.46, -1]]) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, y, W, h); ctx.clip(); ctx.fillStyle = '#ffd21e'; ctx.fillRect(0, y, W, h); ctx.fillStyle = '#1e1b2e';
      for (let x = -step * 2 + ((t * 120 * dir) % step); x < W + step; x += step) { ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + h, y); ctx.lineTo(x + h + step * 0.45, y); ctx.lineTo(x + step * 0.45, y + h); ctx.fill(); }
      ctx.restore();
    }
    bigTxt(ctx, 'WARNING!', W / 2, H * 0.345, 74 * u * (1 + 0.05 * pulse), '#ff3b3b');
    ctx.globalAlpha = 1;
  }
  // banners that slam in across the screen
  if (r.banner) {
    const b = r.banner, bu = b.t / b.life, q = bu < 0.12 ? 3 - 2 * easeOut(bu / 0.12) : 1 + 0.03 * Math.sin(t * 14), y = H * 0.25;
    ctx.font = '100px ' + TITLE_FONT; const size = Math.min(80 * u, W * 0.86 / Math.max(1, ctx.measureText(b.text).width) * 100);
    ctx.globalAlpha = clamp((1 - bu) * 5, 0, 1) * clamp(bu / 0.06, 0, 1);
    ctx.beginPath(); ctx.moveTo(-20, y - size * 0.8); ctx.lineTo(W + 20, y - size * 1.02); ctx.lineTo(W + 20, y + size * 0.6); ctx.lineTo(-20, y + size * 0.82); ctx.closePath();
    ctx.fillStyle = 'rgba(22,18,40,0.74)'; ctx.fill();
    ctx.strokeStyle = b.col; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.moveTo(-20, y - size * 0.8); ctx.lineTo(W + 20, y - size * 1.02); ctx.moveTo(W + 20, y + size * 0.6); ctx.lineTo(-20, y + size * 0.82); ctx.stroke();
    ctx.save(); ctx.translate(W / 2, y); ctx.rotate(-0.03); ctx.scale(q, q);
    bigTxt(ctx, b.text, 0, size * 0.06, size, b.col);
    if (b.sub) txt(ctx, b.sub, 0, -size * 0.66, size * 0.27, '#ffffff', 'center', 700);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // a quick wipe hides the change of scenery between floors
  if (r.phase === 'down' && (z.endless || r.floor < 5) && r.pt > r.ddur - 0.3) mScnWipe(ctx, clamp((r.pt - (r.ddur - 0.3)) / 0.3, 0, 1), true);
  else if (r.phase === 'intro' && r.wipe && r.pt < 0.36) mScnWipe(ctx, r.pt / 0.36, false);
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
}
