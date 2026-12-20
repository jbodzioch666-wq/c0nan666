/* Depthcrawl Heroes - test/sim.js : the balance sim.
   Every faction against every other with armies of equal gold value at tiers 1-3, 4-5 and 6-7 (quick battles, AI on
   both sides, no heroes; each army splits its budget at random between the band's tiers, and every pair of armies
   fights twice with the sides swapped), printing a win-rate matrix per band and overall.
     node test/sim.js [battlesPerPair=300]          run and print
     node test/sim.js 200 --tune [rounds=6] [--step 0.12]   nudge DH.data.COST_TUNE / HP_TUNE toward 50% each round
                                                          and print the tables to paste into src/data.js */
'use strict';
const DH = require('../src/ai.js');
const D = DH.data, B = DH.battle;

const BANDS = [{ name: 'tiers 1-3', tiers: [1, 2, 3], budget: 8000 },
  { name: 'tiers 4-5', tiers: [4, 5], budget: 20000 },
  { name: 'tiers 6-7', tiers: [6, 7], budget: 60000 }];

// an army of the band's tiers worth band.budget gold. With an rng object ({rng: int}) the budget is split at random
// between the tiers (each gets 20-100% weight) and a tier may come as two stacks; without one, evenly.
function army(fac, band, r) {
  const U = DH.util, w = band.tiers.map(() => r ? 0.2 + 0.8 * U.rand(r) : 1), tot = w.reduce((a, b) => a + b, 0), out = [];
  band.tiers.forEach((t, i) => {
    const key = D.FACTION_UNITS[fac][t - 1];
    const n = Math.max(1, Math.round(band.budget * w[i] / tot / D.costValue(D.UNITS[key].cost)));
    if (r && n >= 4 && U.rand(r) < 0.3) { const h = Math.floor(n / 2); out.push({ unit: key, count: h }, { unit: key, count: n - h }); }
    else out.push({ unit: key, count: n });
  });
  return out;
}

function run(n, opts) {
  opts = opts || {};
  const F = D.FACTION_KEYS, res = {};
  BANDS.forEach((band, bi) => {
    const m = F.map(() => F.map(() => 0));
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      let wi = 0;
      for (let k = 0; k < n; k++) {
        // the same pair of random armies is fought twice, once from each side
        const rr = { rng: 1000003 * bi + 7919 * i + 104729 * j + (k >> 1) * 31 };
        const swap = k % 2 === 1, a = army(F[i], band, rr), d = army(F[j], band, rr);
        const b = B.create({ seed: 1000003 * bi + 7919 * i + 104729 * j + k, attacker: { army: swap ? d : a, ai: true }, defender: { army: swap ? a : d, ai: true } });
        const r = B.quick(b);
        if ((r.winner === 0) !== swap) wi++;
      }
      m[i][j] = wi / n; m[j][i] = 1 - wi / n;
    }
    res[band.name] = m;
  });
  return res;
}

function print(res) {
  const F = D.FACTION_KEYS;
  let worst = 0.5, worstPair = '';
  const overall = F.map(() => F.map(() => 0));
  Object.keys(res).forEach(name => {
    const m = res[name];
    console.log('\n' + name + ' (row faction win rate vs column)');
    console.log('          ' + F.map(f => f.slice(0, 7).padStart(8)).join(''));
    F.forEach((f, i) => {
      console.log(f.padEnd(10) + F.map((g, j) => (i === j ? '   -' : Math.round(m[i][j] * 100) + '%').padStart(8)).join('') +
        '   avg ' + Math.round(m[i].reduce((a, b, j) => a + (i === j ? 0 : b), 0) / (F.length - 1) * 100) + '%');
      F.forEach((g, j) => { if (i !== j) { overall[i][j] += m[i][j] / BANDS.length; if (m[i][j] < worst) { worst = m[i][j]; worstPair = f + ' vs ' + g + ' (' + name + ')'; } } });
    });
  });
  console.log('\noverall');
  F.forEach((f, i) => console.log(f.padEnd(10) + F.map((g, j) => (i === j ? '   -' : Math.round(overall[i][j] * 100) + '%').padStart(8)).join('')));
  console.log('\nworst pairing: ' + Math.round(worst * 100) + '% for ' + worstPair);
  return { worst, worstPair, overall };
}

function tune(n, rounds, step) {
  step = step || 0.12;
  const F = D.FACTION_KEYS;
  for (let r = 0; r < rounds; r++) {
    const res = run(n), avgs = [];
    BANDS.forEach((band, bi) => {
      const m = res[band.name];
      F.forEach((f, i) => {
        const avg = m[i].reduce((a, b, j) => a + (i === j ? 0 : b), 0) / (F.length - 1);
        avgs.push(f.slice(0, 3) + bi + ':' + Math.round(avg * 100));
        // a stronger faction pays more: price ~ strength^(1/2) in a square-law fight
        // damped: the outcome is steep (a 10% edge wins ~85%), so small steps that shrink every round
        // (strength goes as hp / cost, so each round moves it by k^2: at most about +-20%, less every round)
        const k = Math.exp(step * (avg - 0.5) / (1 + r * 0.08));
        D.COST_TUNE[f][bi] = Math.round(Math.max(0.6, Math.min(1.6, D.COST_TUNE[f][bi] * k)) * 1000) / 1000;
        D.HP_TUNE[f][bi] = Math.round(Math.max(0.6, Math.min(1.6, D.HP_TUNE[f][bi] / k)) * 1000) / 1000;
      });
    });
    D.rebuildUnits();
    console.log('round ' + (r + 1) + ' averages ' + avgs.join(' '));
    console.log('round ' + (r + 1) + ': cost ' + JSON.stringify(D.COST_TUNE) + ' hp ' + JSON.stringify(D.HP_TUNE));
  }
  const res = run(n);
  print(res);
  console.log('\nCOST_TUNE = ' + JSON.stringify(D.COST_TUNE) + '\nHP_TUNE = ' + JSON.stringify(D.HP_TUNE));
}

if (require.main === module) {
  const n = +process.argv[2] || 300;
  if (process.argv.indexOf('--tune') >= 0) tune(n, +process.argv[process.argv.indexOf('--tune') + 1] || 6, process.argv.indexOf('--step') >= 0 ? +process.argv[process.argv.indexOf('--step') + 1] : 0);
  else { const t = Date.now(); print(run(n)); console.log((Date.now() - t) + ' ms'); }
}
module.exports = { run, print, BANDS, army };
