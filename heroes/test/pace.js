/* Depthcrawl Heroes - test/pace.js : the pace sim.
   How long does a beginner last? A "passive human" only builds and recruits in the home town (the hero stays inside
   and takes every recruit), while the rivals play their normal game. Over many seeds per map size and difficulty it
   reports the day the human's town first falls (or that it never does within the weeks played).
     node test/pace.js [seeds=12] [--sizes S,M,L] [--diff easy,normal,hard] [--rivals 2] [--weeks 12]
     node test/pace.js 12 --aivai [--weeks 20]     the length of 4-player AI-vs-AI games on M maps instead */
'use strict';
const DH = require('../src/ai.js');
require('../src/mapgen.js');
const D = DH.data, R = DH.rules, AI = DH.ai;

const PLAN = ['dw2', 'hall2', 'dw3', 'dw4', 'mage1', 'market', 'walls', 'dw5', 'hall3', 'dw6', 'dw7', 'mage2', 'mage3'];

// the passive human's day: one building, every recruit, all of it onto the hero in the town
function passiveTurn(st) {
  const p = st.players[st.current];
  R.towns(st, p.id).forEach(t => {
    const plan = PLAN.filter(k => t.built.indexOf(k) < 0);
    for (let i = 0; i < plan.length && !t.builtToday; i++) if (R.canBuild(st, t.id, plan[i]).ok) R.build(st, t.id, plan[i]);
    R.recruitable(st, t.id).sort((a, b) => b.tier - a.tier).forEach(row => { if (row.max > 0) R.recruit(st, t.id, row.unit, row.max); });
    const h = R.heroAt(st, t.x, t.y);
    if (h && h.owner === p.id) {
      while (h.levelUps.length) R.chooseLevel(st, h.id, 0);
      t.garrison.forEach((g, s) => {
        if (!g) return;
        let to = h.army.findIndex(a => a && a.unit === g.unit);
        if (to < 0) to = h.army.findIndex(a => !a);
        if (to >= 0) R.moveTroops(st, { town: t.id }, s, { hero: h.id }, to);
      });
    } else if (!h && R.heroesOf(st, p.id).length === 0) R.hireHero(st, t.id);
  });
}

/* one game: { fell: day the human's start town was first taken (null: never), out: day the human was eliminated
   (null), attacks: battles the rivals started against the human, firstAttack: day of the first one } */
function passiveGame(opts) {
  const facs = D.FACTION_KEYS, seed = opts.seed, n = opts.rivals || 2;
  const players = [{ faction: facs[seed % 8], human: true }];
  for (let i = 1; i <= n; i++) players.push({ faction: facs[(seed + i * 3) % 8] });
  const st = R.newGame({ seed, size: opts.size || 'M', difficulty: opts.difficulty, players });
  const home = R.towns(st, 0)[0].id, last = (opts.weeks || 12) * 7;
  const out = { fell: null, out: null, attacks: 0, firstAttack: null };
  let guard = 0;
  while (!st.over && st.day <= last && guard++ < 5000) {
    if (st.players[st.current].human) passiveTurn(st);
    else {
      const it = AI.turnSteps(st); let step;
      while (!(step = it.next()).done) if (step.value.battle) { out.attacks++; if (out.firstAttack == null) out.firstAttack = st.day; }
    }
    if (out.fell == null && R.obj(st, home).owner !== 0) out.fell = st.day;
    if (out.out == null && !st.players[0].alive) out.out = st.day;
    R.endTurn(st);
  }
  return out;
}

function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; }
/* the table row for one size and difficulty over `seeds` games: { n, falls, never (fraction), earliest, median
   (over every game, a town that never fell counting as later than any day: null when that is the median) } */
function passiveStats(size, difficulty, seeds, opts) {
  opts = opts || {};
  const days = [], att = [];
  let n = 0;
  for (let s = 0; s < seeds; s++) {
    const r = passiveGame({ seed: (opts.seed0 || 101) + s * 7, size, difficulty, rivals: opts.rivals, weeks: opts.weeks });
    n++; if (r.fell != null) days.push(r.fell); if (r.firstAttack != null) att.push(r.firstAttack);
  }
  const all = days.concat(new Array(n - days.length).fill(Infinity)).sort((a, b) => a - b), med = all[Math.floor((n - 1) / 2)];
  return { n, falls: days.length, never: (n - days.length) / n, earliest: days.length ? Math.min.apply(null, days) : null,
    median: med === Infinity ? null : med, medianOfFalls: median(days), firstAttack: att.length ? Math.min.apply(null, att) : null };
}

/* a 4-player AI-vs-AI game on an M map: { day, over, winner } */
function aiGame(seed, opts) {
  opts = opts || {};
  const facs = D.FACTION_KEYS.slice((seed * 2) % 8).concat(D.FACTION_KEYS).slice(0, opts.players || 4);
  const st = R.newGame({ seed, size: opts.size || 'M', difficulty: opts.difficulty, players: facs.map(f => ({ faction: f, human: false })) });
  const last = (opts.weeks || 20) * 7, firstOut = [];
  let guard = 0;
  while (!st.over && st.day <= last && guard++ < 5000) {
    AI.playTurn(st); R.endTurn(st);
    st.players.forEach(p => { if (!p.alive && firstOut.indexOf(p.id) < 0) { firstOut.push(p.id); firstOut['d' + p.id] = st.day; } });
  }
  return { day: st.day, over: st.over, winner: st.over && st.winner != null ? st.players[st.winner].faction : null, facs,
    firstOut: firstOut.length ? firstOut['d' + firstOut[0]] : null };
}

const wk = d => d == null ? '  -' : 'day ' + String(d).padStart(2) + ' (wk ' + (Math.floor((d - 1) / 7) + 1) + ')';

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
  const seeds = +process.argv[2] || 12, weeks = +arg('--weeks', 0);
  const t0 = Date.now();
  if (process.argv.indexOf('--aivai') >= 0) {
    const days = [];
    for (let s = 1; s <= seeds; s++) {
      const r = aiGame(s, { weeks: weeks || 20, difficulty: arg('--diff', undefined) });
      days.push(r.over ? r.day : Infinity);
      console.log('seed ' + String(s).padStart(2) + ' [' + r.facs.join(', ') + ']: ' + (r.over ? 'won by ' + r.winner + ' on ' + wk(r.day) : 'no winner after ' + (r.day - 1) + ' days') +
        ', first player out ' + wk(r.firstOut));
    }
    const weeksOf = days.map(d => d === Infinity ? Infinity : Math.floor((d - 1) / 7) + 1).sort((a, b) => a - b);
    console.log('game length in weeks: ' + weeksOf.map(w => w === Infinity ? '>' + (weeks || 20) : w).join(' ') + '   (6-14 weeks: ' +
      weeksOf.filter(w => w >= 6 && w <= 14).length + ' of ' + weeksOf.length + ')');
  } else {
    const sizes = arg('--sizes', 'S,M,L').split(','), diffs = arg('--diff', 'easy,normal,hard').split(',');
    console.log('the day the passive human\'s town first falls (' + seeds + ' seeds, ' + (+arg('--rivals', 2)) + ' rivals, ' + (weeks || 12) + ' weeks)');
    console.log('size diff     median           earliest         never   first attack');
    sizes.forEach(size => diffs.forEach(df => {
      const r = passiveStats(size, df, seeds, { rivals: +arg('--rivals', 2), weeks: weeks || 12 });
      console.log(size.padEnd(5) + df.padEnd(9) + (r.median == null ? 'never' : wk(r.median)).padEnd(17) + wk(r.earliest).padEnd(17) +
        (Math.round(r.never * 100) + '%').padEnd(8) + wk(r.firstAttack));
    }));
  }
  console.log((Date.now() - t0) + ' ms');
}
module.exports = { passiveGame, passiveStats, passiveTurn, aiGame };
