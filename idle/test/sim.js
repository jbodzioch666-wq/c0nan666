#!/usr/bin/env node
/* Depthcrawl Idle - bot playtest.   node idle/test/sim.js [hours=8] [--every=10] [--seed=1] [--quiet]
 *
 * A greedy bot plays through the public DCCore API only: every `--every`
 * seconds of game time it buys the best value-per-gold upgrade it can afford
 * (saving up for something better when that is under ~90s of income away),
 * salvages junk, reforges, rotates trades, and Ascends once the run has
 * stalled. Prints a pacing table. Also exports loadRosters() - the monster
 * roster fixture the tests use (parsed out of ../../depthcrawl.html when it
 * is there, otherwise a generated stand-in).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const DCCore = require('../core.js');

// ----------------------------------------------------------- roster fixture
const SKIN_CONSTS = { MONSTER_LEVELS: 'dungeon', BEAST_SKIN: 'beast', SWAMP_SKIN: 'swamp', DESERT_SKIN: 'desert', TUNDRA_SKIN: 'tundra',
  SEA_SKIN: 'sea', HUMAN_SKIN: 'human', CULTIST_SKIN: 'cultist', CONSTRUCT_SKIN: 'construct', UNDEAD_SKIN: 'undead' };
function mimicRosters() {
  const out = {};
  for (const key of Object.values(SKIN_CONSTS)) {
    out[key] = Array.from({ length: 20 }, (_, i) => ({
      lvl: i + 1, nm: key + ' beast ' + (i + 1), sym: '?', hd: Math.max(1, Math.round(1.5 * (i + 1))), ac: 12, atk: i + 1, dmg1: 1, dmg2: 6,
      xp: 10 * (i + 1), undead: key === 'undead', rgb: [128, 128, 128], abilities: i === 13 ? ['regen'] : (i === 19 ? ['breath', 'legendary'] : (i % 4 === 3 ? ['multiattack2'] : []))
    }));
  }
  return out;
}
function loadRosters() {
  let src;
  try { src = fs.readFileSync(path.join(__dirname, '..', '..', 'depthcrawl.html'), 'utf8'); } catch (e) { return mimicRosters(); }
  const lines = src.split('\n'), out = {};
  for (const [cname, key] of Object.entries(SKIN_CONSTS)) {
    let i = lines.findIndex(l => l.startsWith('const ' + cname + ' = ['));
    if (i < 0) continue;
    const rows = [];
    for (i++; i < lines.length && !lines[i].startsWith('];'); i++) {
      const l = lines[i];
      const nm = /nm:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/.exec(l);
      if (!/^\s*\{/.test(l) || !nm) continue;
      const n = (re) => { const m = re.exec(l); return m ? Number(m[1]) : undefined; };
      const ab = /abilities:\s*\[([^\]]*)\]/.exec(l);
      rows.push({ nm: (nm[1] || nm[2]).replace(/\\(.)/g, '$1'), sym: (/sym:\s*'(.)'/.exec(l) || [])[1],
        hd: n(/\bhd:\s*(\d+)/), xp: n(/\bxp:\s*(\d+)/), undead: /undead:\s*true/.test(l),
        abilities: ab ? (ab[1].match(/[A-Za-z0-9]+/g) || []) : [] });
    }
    if (rows.length === 20) out[key] = rows;
  }
  if (!out.dungeon) return mimicRosters();
  for (const key of Object.keys(out)) { // skins share the dungeon power curve unless they override it
    out[key] = out[key].map((r, i) => Object.assign({ lvl: i + 1 }, out.dungeon[i], JSON.parse(JSON.stringify(r))));
  }
  return out;
}

// ----------------------------------------------------------------- the bot
function makeBot(state, opts) {
  const A = DCCore.actions, V = DCCore.view;
  const bot = { lastDeaths: 0, hpFocusUntil: 0, reviveAt: -1, firstBoss: null, firstHire: null, ascends: [], lastTradeSwap: 0 };
  function buyUpgrades() {
    for (let n = 0; n < 60; n++) {
      const rates = V.rates(state), now = state.stats.time;
      const wHp = (now < bot.hpFocusUntil || !rates.safe || !rates.bossSafe) ? 1.5 : 0.3;
      const budget = state.gold + 90 * rates.goldPerSec;
      let best = null;
      const consider = (kind, r) => {
        if (r.maxed || !r.unlocked || r.cost > budget) return;
        const gain = Math.log(1 + r.dDps) + 0.5 * Math.log(1 + r.dGold) + wHp * Math.log(1 + r.dHp);
        const v = gain / r.cost;
        if (!best || v > best.v) best = { v, kind, id: r.id, cost: r.cost };
      };
      V.training(state).forEach(r => consider('t', r));
      V.party(state).forEach(r => consider('p', r));
      if (!best || best.cost > state.gold) return;
      const ok = best.kind === 't' ? A.buyTraining(state, best.id, 1) : A.levelParty(state, best.id, 1);
      if (!ok) return;
      if (best.kind === 'p' && bot.firstHire === null) bot.firstHire = state.stats.time;
    }
  }
  function spendRunes() {
    for (let n = 0; n < 500; n++) {
      const rows = V.runes(state).rows.filter(r => !r.maxed && r.affordable);
      const pick = (id) => rows.find(r => r.id === id);
      const ash = pick('ash'), bone = pick('bone'), iron = pick('iron'), vd = pick('void');
      // cheapest of Ash / Bone / Iron (ties in that order); Void only with spare change
      let c = null;
      for (const r of [ash, bone, iron]) if (r && (!c || r.cost < c.cost)) c = r;
      if (!c) c = vd;
      if (!c || !A.buyRune(state, c.id, 1)) return;
    }
  }
  bot.act = function () {
    const now = state.stats.time;
    if (state.stats.bosses > 0 && bot.firstBoss === null) bot.firstBoss = now;
    if (state.stats.deaths > bot.lastDeaths) { bot.lastDeaths = state.stats.deaths; bot.hpFocusUntil = now + 180; bot.reviveAt = now + 20; }
    // prestige: the run has stalled and there are runes on the table
    const p = V.prestige(state);
    if (p.available && p.runesNow >= 1 && state.run.stall > opts.stall && state.run.time > 300) {
      const info = { at: now, run: state.run.time, depth: p.cleared, runes: p.runesNow };
      if (A.ascend(state)) { bot.ascends.push(info); spendRunes(); bot.hpFocusUntil = 0; }
    }
    if (state.runes > 0) spendRunes();
    buyUpgrades();
    if (!state.auto.descend && now >= bot.reviveAt) A.toggleAuto(state, 'descend', true);
    // gear
    for (const g of V.gear(state)) while (g.item && A.reforge(state, g.slot)) { /* spend shards */ }
    if (state.inv.length >= 20) { A.equipBest(state); A.salvageAll(state, 4); }
    // trades: keep them level with each other
    if (now - bot.lastTradeSwap > 600) {
      bot.lastTradeSwap = now;
      const rows = V.trades(state).rows.slice().sort((a, b) => a.level - b.level);
      A.setTrade(state, rows[0].id);
    }
  };
  return bot;
}

function run(opts) {
  const state = DCCore.create(loadRosters(), { seed: opts.seed });
  const bot = makeBot(state, opts);
  const marks = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 420, 480, 600, 720].filter(m => m <= opts.hours * 60);
  const rows = [];
  let mi = 0, lastGold = 0, lastT = 0;
  const total = Math.round(opts.hours * 3600);
  for (let t = 1; t <= total; t++) {
    DCCore.tick(state, 1);
    DCCore.drainEvents(state);
    if (t % opts.every === 0) bot.act();
    if (mi < marks.length && t >= marks[mi] * 60) {
      const h = DCCore.view.hero(state);
      rows.push({ min: marks[mi], depth: state.depth, max: state.maxDepth, best: state.stats.bestDepth, lvl: h.level, dps: h.totalDps,
        gps: (state.stats.gold - lastGold) / (t - lastT), party: DCCore.view.party(state).filter(r => r.hired).length,
        asc: state.stats.ascensions, runes: state.stats.runes, deaths: state.stats.deaths, fails: state.stats.bossFails });
      lastGold = state.stats.gold; lastT = t; mi++;
    }
  }
  return { state, bot, rows };
}

function pad(s, n) { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; }
function printReport(res) {
  const F = DCCore.format, T = DCCore.formatTime;
  console.log('  time | depth  max best | lvl |      dps |   gold/s | party | asc runes | deaths fails');
  console.log('-------+-----------------+-----+----------+----------+-------+-----------+-------------');
  for (const r of res.rows) {
    console.log(pad(T(r.min * 60), 6) + ' |' + pad(r.depth, 5) + pad(r.max, 5) + pad(r.best, 5) + ' |' + pad(r.lvl, 4) + ' |' + pad(F(r.dps), 9) + ' |' +
      pad(F(r.gps), 9) + ' |' + pad(r.party, 6) + ' |' + pad(r.asc, 4) + pad(r.runes, 6) + ' |' + pad(r.deaths, 7) + pad(r.fails, 6));
  }
  const b = res.bot;
  console.log('\nfirst boss killed: ' + (b.firstBoss === null ? 'never' : T(b.firstBoss)) + '   first hire: ' + (b.firstHire === null ? 'never' : T(b.firstHire)));
  console.log('ascensions (' + b.ascends.length + '):');
  b.ascends.forEach((a, i) => console.log('  #' + (i + 1) + ' at ' + pad(T(a.at), 8) + '  run length ' + pad(T(a.run), 8) + '  cleared depth ' + pad(a.depth, 4) + '  +' + a.runes + ' runes'));
  const tr = DCCore.view.trades(res.state).rows.map(r => r.name + ' ' + r.level).join(', ');
  const ach = DCCore.view.achievements(res.state).filter(a => a.done).length;
  console.log('trades: ' + tr + '   achievements: ' + ach + '/' + DCCore.DEFS.achievements.length);
}

module.exports = { loadRosters, mimicRosters, makeBot, run, printReport };

if (require.main === module) {
  const opts = { hours: 8, every: 10, seed: 1, stall: 600 };
  for (const a of process.argv.slice(2)) {
    const m = /^--(\w+)=(.+)$/.exec(a);
    if (m) opts[m[1]] = Number(m[2]); else if (!isNaN(Number(a))) opts.hours = Number(a);
  }
  const t0 = process.hrtime.bigint();
  const res = run(opts);
  printReport(res);
  console.log('\n(simulated ' + opts.hours + 'h in ' + (Number(process.hrtime.bigint() - t0) / 1e9).toFixed(1) + 's wall, bot acts every ' + opts.every + 's)');
}
