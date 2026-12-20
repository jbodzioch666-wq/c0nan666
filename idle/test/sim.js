#!/usr/bin/env node
/* Depthcrawl Idle - bot playtest.
 *   node idle/test/sim.js [compare] [hours=8] [--every=10] [--seed=1] [--craft=1] [--core=path/to/core.js] [--summary=1]
 *        [--skills=0|1] [--talents=rec|alt|off] [--form=default|flip] [--analytic=60] [--bal=k:v,...] [--camp=1]
 *   node idle/test/sim.js campcompare [hours=8] [--seeds=1,2,3] [--craft=1]
 *
 * A greedy bot plays through the public DCCore API only: every `--every`
 * seconds of game time it buys the best value-per-gold upgrade it can afford
 * (saving up for something better when that is under ~90s of income away),
 * salvages junk, reforges, rotates trades, and Ascends once the run has
 * stalled. With --craft=1 it also uses the Workshop: brews and auto-drinks
 * Might and Vigour (and the region's tonic), cuts and combines Rubies and
 * Emeralds and sockets them, and punches sockets. Prints a pacing table
 * (--summary=1: one JSON line of milestones instead). --core runs another
 * core.js (e.g. an older one) under the same bot (crafting needs the new API).
 * Companion skills: --skills=0 turns the whole system off (DEFS.balance.skills = 0, the baseline row);
 * --talents=rec (auto-pick the recommended talents, the default) | alt (plan choice 2 of every tier through
 * pickTalent, auto-pick off) | off (auto-pick off, nothing picked); --form=flip swaps the rows (front: cleric,
 * ranger, wizard, warlock). --analytic=N advances the game N seconds at a time (N > 30: every step is the analytic
 * fast-forward) and lets the bot act after each step - the averaged skill model at work without live casting.
 * `compare` runs the same bot with skills off and on and prints the two pacing tables side by side.
 * --camp=1: the bot also builds the Camp - whenever no job runs it starts the affordable building with the lowest
 * level + priority bias (Library and Shrine first, then Tavern, Forge, Storehouse, Watchtower, Apothecary; with
 * --craft the Apothecary moves up), and with --craft its gem cutting / combining and Socket Punch leave the
 * materials of the building it is saving for alone (potions still come first). `campcompare` runs camp off and on
 * over several seeds and prints the pacing marks side by side (with their means) and the camp levels reached.
 * Columns: skill = skill share of the DPS (view.rates().skillShare), tal = talent tiers active, guard = the front
 * row's guard.
 * Also exports loadRosters() - the monster roster fixture the tests use
 * (parsed out of ../../depthcrawl.html when it is there, otherwise a
 * generated stand-in).
 */
'use strict';
const fs = require('fs');
const path = require('path');
let DCCore = require('../core.js');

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
  const bot = { lastDeaths: 0, hpFocusUntil: 0, reviveAt: -1, firstBoss: null, firstHire: null, ascends: [], lastTradeSwap: 0, campFirst: null };
  // talents and formation are a build: set once (picks and rows are kept through Ascend)
  if (A.pickTalent && (opts.talents === 'alt' || opts.talents === 'off')) {
    A.toggleAuto(state, 'talents', false);
    if (opts.talents === 'alt') for (const p of DCCore.DEFS.party) for (let t = 0; t < 5; t++) A.pickTalent(state, p.id, t, 2);
  }
  if (A.setFormation && opts.form === 'flip') A.setFormation(state, ['cleric', 'ranger', 'wizard', 'warlock']);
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
  const TONIC = { poison: 'antivenom', cold: 'warming', heat: 'cooling', shadow: 'blessed' };
  // ---- the Camp ----
  const CAMP_BIAS = { library: 0, shrine: 0, tavern: 0.5, forge: 1, storehouse: 1, watchtower: 1.5, apothecary: opts.craft ? 0.5 : 1.5 };
  const campScore = (r) => r.level + (CAMP_BIAS[r.id] || 0);
  function campPick(rows) { let best = null; for (const r of rows) if (!best || campScore(r) < campScore(best)) best = r; return best; }
  // the materials of the building the bot is saving for (gem cutting leaves them alone)
  function campReserve() {
    const out = { ore: 0, fish: 0, logs: 0, herbs: 0 };
    if (!opts.camp || !V.camp) return out;
    const t = campPick(V.camp(state).rows.filter(r => !r.maxed));
    if (t && !state.camp.job) for (const c of t.cost) out[c.k] = c.n;
    return out;
  }
  function camp() {
    if (state.camp.job) return;
    const pick = campPick(V.camp(state).rows.filter(r => r.canBuild));
    if (pick && A.build(state, pick.id) && bot.campFirst === null) bot.campFirst = state.stats.time;
  }
  function craft() {
    const hz = V.hazard(state), tonic = hz && hz.res ? TONIC[hz.res] : null, rs = campReserve(), spare = (k) => state.mats[k] - rs[k];
    const want = ['might', 'vigour'].concat(tonic ? [tonic] : []);
    for (const p of DCCore.DEFS.potions) A.setAutoDrink(state, p.id, want.indexOf(p.id) >= 0);
    // the tonic first (it decides whether a region can be held), then damage, then health
    for (const id of (tonic ? [tonic] : []).concat(['might', 'vigour'])) if (state.potions[id] < 2) A.craft(state, id, 1);
    // gems: Rubies, then Emeralds once there are three Rubies for every Emerald; combine every three
    for (let n = 0; n < 20 && spare('ore') >= 6; n++) {
      const r = state.gems.ruby, e = state.gems.emerald;
      const tot = (g) => g[0] + 3 * g[1] + 9 * g[2];
      if (!A.craft(state, tot(r) > 3 * tot(e) + 3 ? 'emerald1' : 'ruby1', 1)) break;
    }
    for (const g of ['ruby', 'emerald']) for (const t of [2, 3]) while (spare('logs') >= (t === 2 ? 2 : 5) && A.craft(state, g + t, 1)) { /* combine */ }
    // punch the weapon and chest once there is plenty
    if (state.reagents.punch < 1 && spare('ore') > 30 && spare('logs') > 20 && state.shards > 60) A.craft(state, 'punch', 1);
    for (const slot of ['weapon', 'chest', 'head', 'legs']) { const it = state.gear[slot]; if (it && !it.x && state.reagents.punch > 0) A.punch(state, it.id); }
    // socket the best gems in the stash into every free socket (swap a weaker one out when a better one waits)
    const best = () => { for (const t of [3, 2, 1]) for (const g of ['ruby', 'emerald']) if (state.gems[g][t - 1] > 0) return g + t; return null; };
    for (const g of V.gear(state)) {
      if (!g.item) continue;
      for (let k = g.item.gems.length; k < g.item.sockets; k++) { const b = best(); if (!b || !A.socket(state, g.item.id, b)) break; }
    }
  }
  bot.act = function () {
    const now = state.stats.time;
    if (opts.camp) camp();
    if (opts.craft) craft();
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
  if (opts.core) DCCore = require(path.resolve(opts.core));
  if (opts.bal) for (const kv of String(opts.bal).split(',')) { const [k, v] = kv.split(':'); DCCore.DEFS.balance[k] = Number(v); } // tuning: --bal=eliteHp:3.5,eliteGold:3
  if (opts.skills !== undefined) DCCore.DEFS.balance.skills = Number(opts.skills);
  const state = DCCore.create(loadRosters(), { seed: opts.seed });
  const bot = makeBot(state, opts);
  const marks = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 420, 480, 600, 720, 960, 1200, 1440].filter(m => m <= opts.hours * 60);
  const rows = [], ms = { d30: null, asc1: null, d100: null, at: {}, m30: null, max2h: null, camp2h: null };
  const campLv = () => state.camp ? Object.values(state.camp.lv).reduce((a, b) => a + b, 0) : 0;
  let mi = 0, lastGold = 0, lastT = 0;
  const total = Math.round(opts.hours * 3600), stepS = opts.analytic > 0 ? Math.max(31, Math.round(opts.analytic)) : 1;
  for (let t = stepS; t <= total; t += stepS) {
    DCCore.tick(state, stepS);
    DCCore.drainEvents(state);
    if (stepS > 1 || t % opts.every === 0) bot.act();
    if (ms.m30 === null && t >= 1800) ms.m30 = state.depth;
    if (ms.max2h === null && t >= 7200) { ms.max2h = state.maxDepth; ms.camp2h = campLv(); }
    if (ms.d30 === null && state.stats.bestDepth > 30) ms.d30 = t;
    if (ms.d100 === null && state.stats.bestDepth >= 100) ms.d100 = t;
    if (ms.asc1 === null && state.stats.ascensions > 0) ms.asc1 = t;
    if (t % 7200 < stepS) ms.at[Math.floor(t / 7200) * 2] = state.stats.bestDepth;
    if (mi < marks.length && t >= marks[mi] * 60) {
      const h = DCCore.view.hero(state), pr = DCCore.view.party(state), rt = DCCore.view.rates(state);
      const tal = DCCore.DEFS.balance.skills > 0 ? pr.reduce((n, r) => n + (r.talents ? r.talents.filter(x => x.reached && x.pick > 0).length : 0), 0) : 0;
      rows.push({ min: marks[mi], depth: state.depth, max: state.maxDepth, best: state.stats.bestDepth, lvl: h.level, dps: h.totalDps,
        gps: (state.stats.gold - lastGold) / (t - lastT), party: pr.filter(r => r.hired).length,
        asc: state.stats.ascensions, runes: state.stats.runes, deaths: state.stats.deaths, fails: state.stats.bossFails,
        skill: rt.skillShare || 0, tal: tal, guard: h.guard || 0 });
      lastGold = state.stats.gold; lastT = t; mi++;
    }
  }
  ms.deaths = state.stats.deaths; ms.elites = Math.floor(state.stats.elites || 0); ms.potions = state.stats.potions || 0; ms.best = state.stats.bestDepth;
  ms.asc = state.stats.ascensions;
  ms.best2h = ms.at[2] === undefined ? null : ms.at[2]; ms.camp = campLv(); ms.campFirst = bot.campFirst; ms.campLv = state.camp ? Object.assign({}, state.camp.lv) : null;
  return { state, bot, rows, ms };
}

function pad(s, n) { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; }
function pctS(x) { return Math.round(x * 100) + '%'; }
function rowText(r) {
  const F = DCCore.format, T = DCCore.formatTime;
  return pad(T(r.min * 60), 7) + ' |' + pad(r.depth, 5) + pad(r.max, 5) + pad(r.best, 5) + ' |' + pad(r.lvl, 4) + ' |' + pad(F(r.dps), 9) + ' |' +
    pad(F(r.gps), 9) + ' |' + pad(r.party, 6) + ' |' + pad(r.asc, 4) + pad(r.runes, 6) + ' |' + pad(r.deaths, 7) + pad(r.fails, 6) +
    ' |' + pad(pctS(r.skill), 6) + pad(r.tal, 4) + pad(pctS(r.guard), 6);
}
const HEAD = '   time | depth  max best | lvl |      dps |   gold/s | party | asc runes | deaths fails | skill tal guard';
function printReport(res) {
  const T = DCCore.formatTime;
  console.log(HEAD);
  console.log('-'.repeat(HEAD.length));
  for (const r of res.rows) console.log(rowText(r));
  const b = res.bot;
  console.log('\nfirst boss killed: ' + (b.firstBoss === null ? 'never' : T(b.firstBoss)) + '   first hire: ' + (b.firstHire === null ? 'never' : T(b.firstHire)));
  console.log('ascensions (' + b.ascends.length + '):');
  b.ascends.forEach((a, i) => console.log('  #' + (i + 1) + ' at ' + pad(T(a.at), 8) + '  run length ' + pad(T(a.run), 8) + '  cleared depth ' + pad(a.depth, 4) + '  +' + a.runes + ' runes'));
  const tr = DCCore.view.trades(res.state).rows.map(r => r.name + ' ' + r.level).join(', ');
  const ach = DCCore.view.achievements(res.state).filter(a => a.done).length;
  console.log('trades: ' + tr + '   achievements: ' + ach + '/' + DCCore.DEFS.achievements.length);
}

// the pacing marks of the skills calibration (seed 1, 8 h): depth at 30 min, max depth at 2 h, first Ascend,
// ascensions, best depth
function marksOf(res) { return { m30: res.ms.m30, max2h: res.ms.max2h, asc1: res.ms.asc1, asc: res.ms.asc, best: res.ms.best }; }
// skills off and on under the same bot, side by side
function compare(opts) {
  const was = DCCore.DEFS.balance.skills;
  const off = run(Object.assign({}, opts, { skills: 0 })), on = run(Object.assign({}, opts, { skills: opts.skills === undefined || opts.skills === 0 ? (was || 1) : opts.skills }));
  DCCore.DEFS.balance.skills = was;
  const half = (r) => r ? rowText(r).slice(8, 76) : '';
  console.log('   time |' + ' '.repeat(26) + 'skills OFF' + ' '.repeat(32) + '|' + ' '.repeat(26) + 'skills ON');
  console.log('   time |' + HEAD.slice(8, 76) + '|' + HEAD.slice(8));
  for (let i = 0; i < Math.max(off.rows.length, on.rows.length); i++) {
    const a = off.rows[i], b = on.rows[i], r = a || b;
    console.log(pad(DCCore.formatTime(r.min * 60), 7) + ' |' + half(a) + '|' + (b ? rowText(b).slice(8) : ''));
  }
  const mo = marksOf(off), mn = marksOf(on), T = DCCore.formatTime;
  const rel = (x, y) => (y > 0 && x !== null && y !== null ? (x / y - 1 >= 0 ? '+' : '') + Math.round((x / y - 1) * 100) + '%' : '-');
  console.log('\nmark             off        on    on/off');
  for (const [k, name, fmt] of [['m30', 'depth at 30m', String], ['max2h', 'max depth at 2h', String], ['asc1', 'first Ascend', (x) => x === null ? 'never' : T(x)],
    ['asc', 'ascensions', String], ['best', 'best depth', String]]) console.log(pad(name, 16) + pad(fmt(mo[k]), 10) + pad(fmt(mn[k]), 10) + pad(rel(mn[k], mo[k]), 10));
  return { off, on };
}

// the Camp off and on under the same bot, over several seeds: every pacing mark per seed and the means
function campCompare(opts) {
  const seeds = String(opts.seeds || '1,2,3').split(',').map(Number), T = DCCore.formatTime;
  const res = seeds.map(seed => ({ seed, off: run(Object.assign({}, opts, { seed, camp: 0 })).ms, on: run(Object.assign({}, opts, { seed, camp: 1 })).ms }));
  const marks = [['m30', 'depth at 30m', String], ['max2h', 'max depth at 2h', String], ['best2h', 'best depth at 2h', String], ['asc1', 'first Ascend', (x) => x === null ? 'never' : T(x)],
    ['asc', 'ascensions', String], ['best', 'best depth', String], ['d100', 'depth 100 at', (x) => x === null ? 'never' : T(x)],
    ['campFirst', 'first building', (x) => x === null ? 'never' : T(x)], ['camp2h', 'camp levels 2h', String], ['camp', 'camp levels end', String]];
  const mean = (xs) => xs.some(x => x === null) ? null : xs.reduce((a, b) => a + b, 0) / xs.length;
  const fmtM = (fmt, x) => x === null ? '-' : fmt === String ? (Math.round(x * 10) / 10).toString() : fmt(Math.round(x));
  console.log(pad('mark', 16) + seeds.map(s => pad('s' + s + ' off', 10) + pad('on', 8)).join('') + pad('mean off', 11) + pad('on', 9) + pad('on/off', 8));
  for (const [k, name, fmt] of marks) {
    const mo = mean(res.map(r => r.off[k])), mn = mean(res.map(r => r.on[k]));
    const rel = mo > 0 && mn !== null ? (mn / mo - 1 >= 0 ? '+' : '') + Math.round((mn / mo - 1) * 100) + '%' : '-';
    console.log(pad(name, 16) + res.map(r => pad(fmt(r.off[k]), 10) + pad(fmt(r.on[k]), 8)).join('') + pad(fmtM(fmt, mo), 11) + pad(fmtM(fmt, mn), 9) + pad(rel, 8));
  }
  for (const r of res) console.log('seed ' + r.seed + ' camp levels at the end: ' + JSON.stringify(r.on.campLv));
  return res;
}

module.exports = { loadRosters, mimicRosters, makeBot, run, printReport, compare, marksOf, campCompare };

if (require.main === module) {
  const opts = { hours: 8, every: 10, seed: 1, stall: 600 };
  let mode = 'run';
  for (const a of process.argv.slice(2)) {
    const m = /^--(\w+)=(.+)$/.exec(a);
    if (m) opts[m[1]] = isNaN(Number(m[2])) ? m[2] : Number(m[2]); else if (a === 'compare' || a === 'campcompare') mode = a; else if (!isNaN(Number(a))) opts.hours = Number(a);
  }
  const t0 = process.hrtime.bigint();
  if (mode === 'campcompare') { campCompare(opts); console.log('\n(' + (Number(process.hrtime.bigint() - t0) / 1e9).toFixed(1) + 's wall)'); process.exit(0); }
  if (mode === 'compare') { compare(opts); console.log('\n(' + (Number(process.hrtime.bigint() - t0) / 1e9).toFixed(1) + 's wall)'); process.exit(0); }
  const res = run(opts);
  if (opts.summary) { console.log(JSON.stringify(res.ms)); process.exit(0); }
  printReport(res);
  console.log('\n(simulated ' + opts.hours + 'h in ' + (Number(process.hrtime.bigint() - t0) / 1e9).toFixed(1) + 's wall, bot acts every ' + opts.every + 's)');
}
