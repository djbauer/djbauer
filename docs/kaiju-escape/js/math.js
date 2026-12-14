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
  mathLoad(); Mth.run = null; Mth.view = 'menu';
  G.player = null; G.state = 'mathmenu'; fxReset(); setMusic('title'); buildMath();
}
function mathStart(zoneId, floor) {
  const s = mathSave();
  Mth.run = { zone: mathZone(zoneId), floor: floor || 1, kaiju: KAIJU[s.kaiju] ? s.kaiju : (KAIJU[UI.sel] ? UI.sel : 'gojirex'), hearts: 5, streak: 0, best: 0, kos: 0,
    asked: 0, first: 0, count: 0, missed: {}, queue: [], recent: [], timers: [], t: 0, pt: 0, phase: 'intro', prob: null, opts: [], picked: -1,
    clock: 0, clockMax: Infinity, qt: 0, lunge: 0, flunge: 0, pflash: 0, ult: 0, foe: null, tip: !s.solved };
  G.state = 'math'; fxReset(); showScreen('math'); mathFloor();
}
function mathFloor() {
  const r = Mth.run, z = r.zone, bossFloor = r.floor % 5 === 0;
  let type = null, boss = null, hp;
  if (bossFloor) { boss = z.endless ? MBOSSES[(Math.floor(r.floor / 5) - 1) % MBOSSES.length] : z.boss; hp = z.endless ? 10 + Math.min(8, Math.floor(r.floor / 5) * 2) : 12; }
  else if (z.endless) { type = pick(['tank', 'heli', 'maser', 'jet', 'bot', 'walker', 'drone', 'zapper', 'saucer', 'missile']); hp = 4 + Math.min(5, Math.floor(r.floor / 4)); }
  else { type = z.foes[(r.floor - 1) % z.foes.length]; hp = 4 + Math.ceil(r.floor / 2); }
  r.foe = { type, boss, hp, max: hp, name: boss ? BOSS[boss].name : ENEMY[type].name, slide: 0, flash: 0, t: 0, dead: 0 };
  r.phase = 'intro'; r.pt = 0; r.prob = null; r.timers.length = 0; r.lunge = 0; r.flunge = 0;
  setMusic(bossFloor ? 'boss' : 'battle');
  if (boss) sfx('roar', { kind: BOSS[boss].roar || boss, vol: 0.7 });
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
  const r = Mth.run, sk = MSKILLS[r.prob.skill], fast = !r.slow && r.qt <= sk.fast, L = mathLayout();
  mathScore(true);
  r.streak++; r.best = Math.max(r.best, r.streak);
  const ult = r.streak % 5 === 0, dmg = 1 + (fast ? 1 : 0) + (ult ? 2 : 0), look = KAIJU[r.kaiju];
  r.phase = 'strike'; r.pt = 0; r.ult = ult ? 1 : 0;
  sfx('star');
  if (ult) { sfx('ult'); sfx('roar', { kind: r.kaiju, vol: 0.6 }); flash(look.glow[0], 0.35); }
  mathPanel();
  mAfter(ult ? 0.5 : 0.27, () => {
    const f = r.foe, y = L.gy - 34;
    f.hp = Math.max(0, f.hp - dmg); f.flash = 0.28;
    sfx(dmg >= 3 ? 'heavy' : 'hit'); shake(5 + dmg * 3);
    burst(L.fx, L.gy - 10, f.boss ? 'crystal' : 'metal', 8 + dmg * 5, 1.2);
    sparks(L.fx, y, 8 + dmg * 4, look.glow[0], 220);
    if (dmg >= 2) explosion(L.fx + rand(-14, 14), y, 22 + dmg * 6, look.glow[0]);
    if (ult) { ring(L.fx, y, 150, look.glow[0], 0.6, 8); sfx('boom'); for (let k = 0; k < 3; k++) explosion(L.fx + rand(-40, 40), y + rand(-30, 20), 30, look.glow[0]); }
    floatText(L.fx, L.gy - 96, '−' + dmg, '#ffe14a', 20);
    if (ult) floatText(L.fx, L.gy - 122, 'ULTIMATE!', look.glow[0], 17);
    else if (fast) floatText(L.fx, L.gy - 120, 'FAST! Double hit', '#7fe9ff', 13);
  });
}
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
    floatText(L.px, L.gy - 112, late ? 'Too slow!' : 'Ouch!', '#ff9a8a', 15);
  });
  mathPanel();
}
function mathFoeDown() {
  const r = Mth.run, L = mathLayout(), f = r.foe;
  r.phase = 'down'; r.pt = 0;
  sfx(f.boss ? 'bigboom' : 'boom'); sfx('levelup'); shake(f.boss ? 20 : 12);
  for (let k = 0; k < (f.boss ? 7 : 3); k++) mAfter(k * 0.13, () => explosion(L.fx + rand(-34, 34), L.gy - rand(8, 80), rand(24, 40), '#ff9a3c'));
  ring(L.fx, L.gy - 30, 170, '#fff3c4', 0.7, 8);
  floatText(L.SW / 2, L.gy - 130, f.boss ? 'BOSS DEFEATED!' : 'Floor cleared!', '#ffe14a', 20);
  mathPanel();
}
function mathNextFloor() {
  const r = Mth.run, s = mathSave(), z = r.zone;
  if (z.endless && r.floor > s.inf) { s.inf = r.floor; mathStore(); }
  if (!z.endless && r.floor >= 5) { mathEnd('clear'); return; }
  r.floor++; r.hearts = Math.min(5, r.hearts + 1);
  mathFloor();
}
function mathEnd(kind) {
  const r = Mth.run, s = mathSave(), z = r.zone, acc = r.asked ? r.first / r.asked : 1;
  const e = Mth.end = { kind, zone: z, floor: r.floor, acc, asked: r.asked, first: r.first, best: r.best, missed: Object.keys(r.missed).map(k => r.missed[k]), stars: 0, newBoost: false };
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
  r.kos++; r.hearts = 5; r.streak = 0; r.queue.length = 0;
  G.state = 'math'; fxReset(); showScreen('math'); mathFloor();
}

function mathUpdate(dt) {
  updateFx(dt);
  const r = Mth.run;
  if (!r || G.state !== 'math') return;
  r.t += dt; r.pt += dt;
  const f = r.foe;
  f.t += dt; if (f.flash > 0) f.flash -= dt; if (r.pflash > 0) r.pflash -= dt;
  for (let k = r.timers.length - 1; k >= 0; k--) { const q = r.timers[k]; q.t -= dt; if (q.t <= 0) { r.timers.splice(k, 1); q.fn(); if (Mth.run !== r || G.state !== 'math') return; } }
  switch (r.phase) {
    case 'intro': f.slide = easeOut(clamp(r.pt / 0.9, 0, 1)); if (r.pt > 1.3) { f.slide = 1; mathAsk(); } break;
    case 'ask': r.qt += dt; if (r.clockMax < 1e8) { r.clock += dt; if (r.clock >= r.clockMax) mathMiss(-1); } break;
    case 'strike':
      r.lunge = Math.sin(clamp(r.pt / (r.ult ? 0.9 : 0.55), 0, 1) * Math.PI);
      if (r.pt > (r.ult ? 1.15 : 0.72)) { r.lunge = 0; r.ult = 0; if (f.hp <= 0) mathFoeDown(); else mathAsk(); }
      break;
    case 'ouch':
      r.flunge = Math.sin(clamp(r.pt / 0.6, 0, 1) * Math.PI);
      if (r.pt > 0.85) { r.flunge = 0; if (r.hearts <= 0) mathEnd('ko'); else if (r.reveal) { r.phase = 'reveal'; r.pt = 0; mathPanel(); } else mathAsk(true); }
      break;
    case 'down': f.dead += dt; if (r.pt > 1.5) mathNextFloor(); break;
  }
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
    case 'mmenu': Mth.run = null; Mth.view = 'menu'; G.state = 'mathmenu'; setMusic('title'); buildMath(); break;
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
    const line = '<p>' + e.first + ' of ' + e.asked + ' right first time (' + pct + '%). Best streak: ' + e.best + '.</p>';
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

// ---------- drawing the battle ----------
function mHeart(c, x, y, s, col) {
  c.beginPath(); c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.8, y - s * 1.25, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.8, y - s * 1.25, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
  c.fillStyle = col; c.fill(); c.lineWidth = Math.max(1.5, s * 0.22); c.strokeStyle = '#1e1b2e'; c.stroke();
}
function mathRender(ctx) {
  const W = G.W, H = G.H, L = mathLayout(), r = Mth.run, z = r ? r.zone : MZONES[0], t = G.realT, k = L.k, gyp = L.gy * L.zf;
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // sky, hills and ground
  const g = ctx.createLinearGradient(0, 0, 0, gyp); g.addColorStop(0, z.sky[0]); g.addColorStop(1, z.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = z.hill;
  for (let i = 0; i < 5; i++) { ell(ctx, W * (0.02 + i * 0.25), gyp + 10 * k, W * 0.2, (70 + 46 * hash2(i, 2, 11)) * k); ctx.fill(); }
  // the tower itself, with a lit window for every floor you have beaten
  const floors = 5, at = r ? (r.floor - 1) % 5 : -1, tw = 150 * k, th = 52 * k, tx = W / 2;
  for (let i = 0; i < floors; i++) {
    const w = tw * (1 - i * 0.1), y = gyp - (i + 1) * th;
    ctx.fillStyle = mixHex(z.ground, '#1e1b2e', 0.45 + i * 0.05); rrect(ctx, tx - w / 2, y, w, th + 2, 6 * k); ctx.fill();
    ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 3 * k; ctx.stroke();
    const lit = r && (i < at || (r.phase === 'down' && i === at)), now = r && i === at && r.phase !== 'down';
    ctx.fillStyle = lit ? '#ffe14a' : now ? alpha('#ff6a3c', 0.55 + 0.45 * Math.sin(t * 5)) : 'rgba(20,18,40,0.6)';
    rrect(ctx, tx - 13 * k, y + 13 * k, 26 * k, 26 * k, 6 * k); ctx.fill();
  }
  ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.moveTo(tx, gyp - floors * th); ctx.lineTo(tx, gyp - floors * th - 46 * k); ctx.stroke();
  ctx.fillStyle = '#ff6a3c'; ctx.beginPath(); ctx.moveTo(tx, gyp - floors * th - 46 * k); ctx.lineTo(tx + (30 + 4 * Math.sin(t * 3)) * k, gyp - floors * th - 36 * k); ctx.lineTo(tx, gyp - floors * th - 26 * k); ctx.fill();
  ctx.fillStyle = z.ground; ctx.fillRect(0, gyp - 14 * k, W, H);
  ctx.fillStyle = z.edge; ctx.fillRect(0, gyp - 14 * k, W, 7 * k);
  ctx.fillStyle = 'rgba(30,27,46,0.12)'; for (let i = 0; i < 9; i++) { ell(ctx, W * hash2(i, 5, 3), gyp + (20 + 150 * hash2(i, 6, 3)) * k, (30 + 50 * hash2(i, 7, 3)) * k, 5 * k); ctx.fill(); }

  // the fighters, in "stage" units so the particle effects are the right size
  const sx = G.shakeX || 0, sy = G.shakeY || 0, ZF = L.zf * G.dpr;
  ctx.setTransform(ZF, 0, 0, ZF, sx * G.dpr, sy * G.dpr);
  const kid = r ? r.kaiju : (KAIJU[mathSave().kaiju] ? mathSave().kaiju : (KAIJU[UI.sel] ? UI.sel : 'gojirex')), K = KAIJU[kid], stage = Math.min(2, Math.floor(mathBoost() / 2));
  const lunge = r ? r.lunge : 0, ready = r ? (r.streak % 5) / 5 : 0;
  const px = L.px + lunge * (r && r.ult ? 16 : 92);
  drawKaijuFig(ctx, { body: K.body, pal: K.pal, glow: K.glow[stage] }, { x: px, y: L.gy, t, ph: 0, move: lunge > 0.05 ? 1 : 0, face: 1, scale: BASE_SCALE * 1.2, stage,
    charge: r && r.ult ? 1 : ready * 0.6, jaw: lunge, atk: lunge, flash: !!(r && r.pflash > 0) });
  if (r) {
    const f = r.foe, fade = f.dead > 0 ? clamp(1 - f.dead / 0.5, 0, 1) : 1;
    const fx = L.fx + (1 - f.slide) * L.SW * 0.45 - r.flunge * 96, charge = r.clockMax < 1e8 && r.phase === 'ask' ? r.clock / r.clockMax : 0;
    if (fade > 0.01) {
      ctx.globalAlpha = fade;
      if (f.boss) {
        drawKaijuFig(ctx, BOSS_LOOK[f.boss], { x: fx, y: L.gy + f.dead * 30, t: f.t, ph: 1.7, move: r.flunge > 0.05 ? 1 : 0, face: -1, scale: BASE_SCALE * 1.45, stage: 1,
          charge, jaw: Math.max(r.flunge, charge > 0.8 ? 0.6 : 0), atk: r.flunge, flash: f.flash > 0 });
      } else {
        const E = ENEMY[f.type], sc = E.fly ? 2.6 : clamp(84 / E.w, 2.2, 5.2);
        ctx.save();
        if (E.fly) {      // flying machines are drawn high above their own shadow: bring them down to hover just over the ground
          const alt = f.type === 'jet' || f.type === 'saucer' ? 70 : 46;
          shadow(ctx, fx, L.gy, 30, 7, 0.22);
          ctx.beginPath(); ctx.rect(fx - 320, -80, 640, L.gy + 72); ctx.clip();
          ctx.translate(0, alt * sc - 56 + Math.sin(f.t * 2) * 3);
        }
        ctx.translate(fx, L.gy + f.dead * 30); ctx.scale(sc, sc);
        drawEnemyFig(ctx, { type: f.type, x: 0, y: 0, t: f.t, aim: Math.PI, heading: Math.PI, face: -1, moving: r.flunge > 0.05, flash: f.flash, charge });
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // the ULTIMATE: a great beam of light
    if (r.ult && r.phase === 'strike' && r.pt > 0.3 && r.pt < 0.95) {
      const a = Math.sin((r.pt - 0.3) / 0.65 * Math.PI), y0 = L.gy - 62, col = K.glow[0];
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const [w, al, c] of [[38, 0.25, col], [22, 0.55, col], [10, 1, '#ffffff']]) { ctx.strokeStyle = alpha(c, al * a); ctx.lineWidth = w * (0.9 + 0.1 * Math.sin(t * 60)); ctx.beginPath(); ctx.moveTo(px + 34, y0); ctx.lineTo(L.fx, L.gy - 40); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  drawParticles(ctx, 0); drawRings(ctx);
  ctx.globalCompositeOperation = 'lighter'; drawParticles(ctx, 1); ctx.globalCompositeOperation = 'source-over';
  drawTexts(ctx);
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
  if (G.flash && G.flash.a > 0.01) { ctx.fillStyle = alpha(G.flash.col, clamp(G.flash.a, 0, 1)); ctx.fillRect(0, 0, W, H); }
  if (!r || G.state !== 'math') return;

  // hearts and the ULTIMATE meter on the left, the foe on the right
  const u = uiScale(), f = r.foe;
  panel(ctx, 12 * u, 10 * u, 270 * u, 84 * u, 16 * u);
  for (let i = 0; i < 5; i++) mHeart(ctx, (38 + i * 36) * u, 36 * u, 12 * u * (i === r.hearts && r.pflash > 0 ? 1.4 : 1), i < r.hearts ? '#ff4a5a' : 'rgba(255,255,255,0.18)');
  const pips = r.streak % 5, hot = pips === 4;
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < pips ? K.glow[0] : 'rgba(255,255,255,0.18)'; rrect(ctx, (24 + i * 26) * u, 62 * u, 21 * u, 12 * u, 5 * u); ctx.fill(); ctx.strokeStyle = '#1e1b2e'; ctx.lineWidth = 2 * u; ctx.stroke(); }
  txt(ctx, hot ? 'NEXT: ULTIMATE!' : 'Ultimate', 158 * u, 68 * u, (hot ? 12.5 + Math.sin(t * 8) : 13) * u, hot ? '#ffe14a' : '#ffffff', 'left', 700);
  bigTxt(ctx, z.name.toUpperCase(), W / 2, 30 * u, 30 * u, '#ffe14a');
  txt(ctx, 'Floor ' + r.floor + (z.endless ? '' : ' of 5') + (r.streak >= 2 ? '   Streak ' + r.streak : ''), W / 2, 60 * u, 16 * u, '#ffffff', 'center', 600);
  const bw = 230 * u, bx = W - 24 * u - bw;
  panel(ctx, bx - 12 * u, 10 * u, bw + 24 * u, (r.clockMax < 1e8 ? 84 : 62) * u, 16 * u);
  txt(ctx, f.name, bx + bw, 27 * u, 16 * u, f.boss ? '#ffb43c' : '#ffffff', 'right', 700);
  uiBar(ctx, bx, 42 * u, bw, 15 * u, f.hp / f.max, '#ff7a6a', '#c93a3a');
  if (r.clockMax < 1e8) {
    const c = r.phase === 'ask' ? r.clock / r.clockMax : 0;
    uiBar(ctx, bx, 70 * u, bw, 9 * u, c, c > 0.75 ? '#ff5a3c' : '#ffd54a', c > 0.75 ? '#c93a2c' : '#ff9a2c');
  }
  ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
}
