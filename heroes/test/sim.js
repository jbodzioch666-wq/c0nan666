/* Depthcrawl Heroes - test/sim.js : the balance sim.
   Every faction against every other with armies of equal gold value at tiers 1-3, 4-5 and 6-7 (quick battles, AI on
   both sides, no heroes; each army splits its budget at random between the band's tiers, and every pair of armies
   fights twice with the sides swapped), printing a win-rate matrix per band and overall.
     node test/sim.js [battlesPerPair=300] [--seed N]     run and print (another --seed draws other armies and rolls)
     node test/sim.js 200 --tune [rounds=8] [--step 0.1]  nudge the prices toward balance each round and print the
                                                          tables to paste into src/data.js
     node test/sim.js 300 --edge                          how steep a battle is: the win rate of a 10% and a 20%
                                                          bigger army of the same faction
   The tuner works at two levels. Per faction and band (D.COST_TUNE / D.HP_TUNE): a faction that wins more than half
   its battles pays more and gets less hp. Per unit (D.UNIT_TUNE): inside a faction's band, when armies with a bigger
   share of one unit win more often, that unit is under-priced, and it pays more (and from tier 4 gets less hp) while
   its band-mates pay less - so no unit is a bargain and none is dead weight, which is what kept single pairings
   lopsided when the faction averages were already even. */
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
// the share of an army's gold value held by each unit: { unitKey: 0..1 }
function shares(a) {
  const out = {}; let tot = 0;
  a.forEach(s => { const v = s.count * D.costValue(D.UNITS[s.unit].cost); out[s.unit] = (out[s.unit] || 0) + v; tot += v; });
  for (const k in out) out[k] /= tot;
  return out;
}

/* run(n, {seed, bands:[indices], units:true}) -> { 'tiers 1-3': matrix, ... } (matrix[i][j] = faction i's win rate
   against j). With units:true the result also has .units = { unitKey: slope }: how much the win rate of its
   faction's armies rises from an army with none of that unit to an army of nothing else (a regression over every
   battle of the band). */
function run(n, opts) {
  opts = opts || {};
  const F = D.FACTION_KEYS, res = {}, off = (opts.seed | 0) * 7907, acc = {};
  function note(a, won) {
    const sh = shares(a);
    for (const k in sh) { const q = acc[k] || (acc[k] = { n: 0, s: 0, ss: 0, w: 0, sw: 0 }); q.n++; q.s += sh[k]; q.ss += sh[k] * sh[k]; q.w += won; q.sw += sh[k] * won; }
  }
  const slope = q => { const v = q.ss / q.n - (q.s / q.n) * (q.s / q.n); return v > 1e-9 ? (q.sw / q.n - (q.s / q.n) * (q.w / q.n)) / v : 0; };
  BANDS.forEach((band, bi) => {
    if (opts.bands && opts.bands.indexOf(bi) < 0) return;
    const m = F.map(() => F.map(() => 0));
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      let wi = 0;
      for (let k = 0; k < n; k++) {
        // the same pair of random armies is fought twice, once from each side
        const rr = { rng: off + 1000003 * bi + 7919 * i + 104729 * j + (k >> 1) * 31 };
        const swap = k % 2 === 1, a = army(F[i], band, rr), d = army(F[j], band, rr);
        const b = B.create({ seed: off + 1000003 * bi + 7919 * i + 104729 * j + k, attacker: { army: swap ? d : a, ai: true }, defender: { army: swap ? a : d, ai: true } });
        const r = B.quick(b), won = (r.winner === 0) !== swap;
        if (won) wi++;
        if (opts.units) { note(a, won ? 1 : 0); note(d, won ? 0 : 1); }
      }
      m[i][j] = wi / n; m[j][i] = 1 - wi / n;
    }
    res[band.name] = m;
  });
  if (opts.units) {
    const u = {};
    for (const k in acc) u[k] = slope(acc[k]);
    Object.defineProperty(res, 'units', { value: u, enumerable: false });
  }
  return res;
}

// the worst pairing of each band and of the three bands averaged: { bands: {name: {rate, pair}}, overall: {rate, pair}, matrix }
function worst(res) {
  const F = D.FACTION_KEYS, names = Object.keys(res), out = { bands: {}, overall: { rate: 0.5, pair: '' } };
  const overall = F.map(() => F.map(() => 0));
  names.forEach(name => {
    const m = res[name], w = out.bands[name] = { rate: 0.5, pair: '' };
    F.forEach((f, i) => F.forEach((g, j) => {
      if (i === j) return;
      overall[i][j] += m[i][j] / names.length;
      if (m[i][j] < w.rate) { w.rate = m[i][j]; w.pair = f + ' vs ' + g; }
    }));
  });
  F.forEach((f, i) => F.forEach((g, j) => { if (i !== j && overall[i][j] < out.overall.rate) { out.overall.rate = overall[i][j]; out.overall.pair = f + ' vs ' + g; } }));
  out.matrix = overall;
  return out;
}

function print(res) {
  const F = D.FACTION_KEYS, w = worst(res);
  Object.keys(res).forEach(name => {
    const m = res[name];
    console.log('\n' + name + ' (row faction win rate vs column)');
    console.log('          ' + F.map(f => f.slice(0, 7).padStart(8)).join(''));
    F.forEach((f, i) => {
      console.log(f.padEnd(10) + F.map((g, j) => (i === j ? '   -' : Math.round(m[i][j] * 100) + '%').padStart(8)).join('') +
        '   avg ' + Math.round(m[i].reduce((a, b, j) => a + (i === j ? 0 : b), 0) / (F.length - 1) * 100) + '%');
    });
    console.log('worst pairing: ' + Math.round(w.bands[name].rate * 100) + '% for ' + w.bands[name].pair);
  });
  console.log('\noverall');
  console.log('          ' + F.map(f => f.slice(0, 7).padStart(8)).join(''));
  F.forEach((f, i) => console.log(f.padEnd(10) + F.map((g, j) => (i === j ? '   -' : Math.round(w.matrix[i][j] * 100) + '%').padStart(8)).join('')));
  console.log('worst pairing overall: ' + Math.round(w.overall.rate * 100) + '% for ' + w.overall.pair);
  return w;
}

// how steep a battle is: the win rate of an army with `edge` times the gold against the same faction's army
function edge(n, e) {
  const F = D.FACTION_KEYS; let w = 0, t = 0;
  BANDS.forEach((band, bi) => F.forEach((f, i) => {
    for (let k = 0; k < n; k++) {
      const rr = { rng: 77 * bi + 31 * i + k * 1013 }, a = army(f, { tiers: band.tiers, budget: band.budget * e }, rr), d = army(f, band, rr);
      const sw = k % 2 === 1, b = B.create({ seed: 5 + bi * 100003 + i * 1009 + k, attacker: { army: sw ? d : a, ai: true }, defender: { army: sw ? a : d, ai: true } });
      if ((B.quick(b).winner === 0) !== sw) w++;
      t++;
    }
  }));
  return w / t;
}

const r3 = x => Math.round(x * 1000) / 1000, clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// one round of tuning (round r of the run, 0-based; later rounds take smaller steps); bands: indices, all by default
function tuneRound(n, r, step, bands) {
  step = step || 0.1;
  const F = D.FACTION_KEYS;
  {
    const res = run(n, { units: true, seed: r % 2, bands: bands }), avgs = [], damp = 1 / (1 + r * 0.08);
    BANDS.forEach((band, bi) => {
      const m = res[band.name];
      if (!m) return;
      F.forEach((f, i) => {
        const avg = m[i].reduce((a, b, j) => a + (i === j ? 0 : b), 0) / (F.length - 1);
        avgs.push(f.slice(0, 3) + bi + ':' + Math.round(avg * 100));
        // a stronger faction pays more: price ~ strength^(1/2) in a square-law fight
        // damped: the outcome is steep (a 10% edge wins ~75%), so small steps that shrink every round
        // (strength goes as hp / cost, so each round moves it by k^2: at most about +-20%, less every round).
        // Tiers 1-3 have too few hit points to tune in steps, so there the whole correction goes to the price.
        const k = Math.exp(step * (avg - 0.5) * damp);
        if (bi === 0) D.COST_TUNE[f][bi] = r3(clamp(D.COST_TUNE[f][bi] * k * k, 0.6, 1.6));
        else { D.COST_TUNE[f][bi] = r3(clamp(D.COST_TUNE[f][bi] * k, 0.6, 1.6)); D.HP_TUNE[f][bi] = r3(clamp(D.HP_TUNE[f][bi] / k, 0.6, 1.6)); }
        // the units of the band against each other
        band.tiers.forEach(t => {
          const key = D.FACTION_UNITS[f][t - 1], ku = Math.exp(step * 1.2 * clamp(res.units[key] || 0, -1, 1) * damp);
          const ut = D.UNIT_TUNE[key] || (D.UNIT_TUNE[key] = [1, 1]);
          if (bi === 0) ut[0] = r3(clamp(ut[0] * ku * ku, 0.6, 1.6));
          else { ut[0] = r3(clamp(ut[0] * ku, 0.7, 1.4)); ut[1] = r3(clamp(ut[1] / ku, 0.7, 1.4)); }
        });
      });
    });
    D.rebuildUnits();
    return avgs;
  }
}
function tune(n, rounds, step) {
  const F = D.FACTION_KEYS;
  for (let r = 0; r < rounds; r++) console.log('round ' + (r + 1) + ' averages ' + tuneRound(n, r, step).join(' '));
  const res = run(n);
  print(res);
  const row = o => '{\n' + F.map(f => '    ' + f + ': ' + JSON.stringify(o[f]).replace(/,/g, ', ')).join(',\n') + '\n  }';
  console.log('\n  var COST_TUNE = ' + row(D.COST_TUNE) + ';\n  var HP_TUNE = ' + row(D.HP_TUNE) + ';');
  console.log('  var UNIT_TUNE = {\n' + F.map(f => '    ' + D.FACTION_UNITS[f].map(k => k + ': ' + JSON.stringify(D.UNIT_TUNE[k] || [1, 1]).replace(',', ', ')).join(', ')).join(',\n') + '\n  };');
}

if (require.main === module) {
  const n = +process.argv[2] || 300, arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? +process.argv[i + 1] || d : d; };
  if (process.argv.indexOf('--tune') >= 0) tune(n, arg('--tune', 8), arg('--step', 0));
  else if (process.argv.indexOf('--edge') >= 0) [1.1, 1.2].forEach(e => console.log('an army ' + Math.round((e - 1) * 100) + '% bigger wins ' + Math.round(edge(Math.ceil(n / 5), e) * 100) + '%'));
  else { const t = Date.now(); print(run(n, { seed: arg('--seed', 0) })); console.log((Date.now() - t) + ' ms'); }
}
module.exports = { run, print, worst, edge, tuneRound, BANDS, army };
