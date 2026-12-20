#!/usr/bin/env node
/* Depthcrawl AFK - headless balance simulator.
 *
 *   node afk/test/balance.js [--quick] [--set key=value,key=value] [--rarity 1] [--json]
 *
 * For every class x people and every level 1..20 the hero wears a full set of the
 * zone's tier (default rarity Fine) and fights in the zone of its level:
 *   - even-level normal foes: win rate, mean fight time (engage to death), HP lost per fight
 *   - one hour of the zone task as a player would run it (foe spread, auto elites, rest, food):
 *     kills/hour and xp/hour -> hours per level and total hours 1 -> 20
 *   - at each zone's top level: the zone elite (win rate, fight time, food eaten per fight)
 * --set overrides CONST numbers for a run (for tuning); the table goes to stdout.
 */
'use strict';
var path = require('path');
var D = require(path.join(__dirname, '../src/data.js'));
var A = require(path.join(__dirname, '../src/rules.js'));
var C = D.CONST;

var args = process.argv.slice(2);
var QUICK = args.indexOf('--quick') >= 0;
var JSON_OUT = args.indexOf('--json') >= 0;
var RAR = 1;
for (var i = 0; i < args.length; i++) {
  if (args[i] === '--set') args[i + 1].split(',').forEach(function (kv) {
    var p = kv.split('='); C[p[0]] = JSON.parse(p[1]);
  });
  if (args[i] === '--rarity') RAR = +args[i + 1];
}

var NORMAL_FIGHTS = QUICK ? 60 : 200;
var ELITE_FIGHTS = QUICK ? 20 : 60;
var HOUR = 3600;

function makeHero(cls, people, L, seed) {
  var S = A.newGame({ cls: cls, people: people, seed: seed });
  S.hero.lvl = L;
  S.hero.xp = -1e15;   // never levels during the run; stats.xp counts the gain
  var Z = A.zoneForLevel(L), t = Z.tier, K = D.CLASSES[cls];
  S.gear.weapon = A.makeItem(S, K.weapon, t, RAR);
  S.gear.offhand = A.makeItem(S, K.offhand, t, RAR);
  ['helm', 'hauberk', 'greaves', 'gloves', 'boots'].forEach(function (b) {
    var it = A.makeItem(S, b, t, RAR); S.gear[it.slot] = it;
  });
  S.bag = {}; S.bag['food' + t] = 100000;
  S.settings.autoEquip = false;
  var st = A.heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana;
  return { S: S, Z: Z };
}

// fight n foes; returns per-fight stats
function fightRun(cls, people, L, task, n, seed) {
  var h = makeHero(cls, people, L, seed), S = h.S;
  A.setTask(S, Object.assign({ type: 'fight', zone: h.Z.id }, task));
  var res = { n: 0, wins: 0, time: 0, food: 0, hpLost: 0 };
  var inFight = false, healed = 0, food = 0, hp0 = 0, maxHp = A.heroStats(S).maxHp, guard = 0;
  while (res.n < n && guard++ < 100000) {
    var E = A.step(S, 5);
    for (var j = 0; j < E.length; j++) {
      var e = E[j];
      if (e.type === 'engage') { inFight = true; food = 0; hp0 = e.heroHp; }
      if (e.type === 'eat') { food++; if (inFight) healed += e.amount; }
      if (e.type === 'foeDeath' || e.type === 'heroDefeat') {
        res.n++;
        if (e.type === 'foeDeath') { res.wins++; res.time += e.fightTime; }
        res.food += food; food = 0;
        res.hpLost += (hp0 - (e.type === 'foeDeath' ? e.heroHp : 0) + healed) / maxHp; healed = 0;
        inFight = false;
      }
    }
  }
  return {
    win: res.wins / res.n, time: res.wins ? res.time / res.wins : NaN,
    food: res.food / res.n, hpLost: res.hpLost / res.n
  };
}
// an hour of the zone task as a player runs it
function hourRun(cls, people, L, seed) {
  var h = makeHero(cls, people, L, seed), S = h.S;
  A.setTask(S, { type: 'fight', zone: h.Z.id });
  A.step(S, HOUR);
  return { kph: S.stats.kills, xph: S.stats.xp, food: S.stats.foodEaten, defeats: S.stats.defeats };
}

var levels = []; for (var L = 1; L <= 20; L++) levels.push(L);
var out = { levels: {}, elites: {}, classes: {} };
var seedN = 1;
D.CLASS_IDS.forEach(function (cls) { out.classes[cls] = { kph: 0, xph: 0, hours: 0, byPeople: {} }; });

levels.forEach(function (L) {
  var row = {};
  D.CLASS_IDS.forEach(function (cls) {
    var agg = { win: 0, time: 0, hpLost: 0, food: 0, kph: 0, xph: 0, hfood: 0, def: 0 };
    D.PEOPLE_IDS.forEach(function (p) {
      var f = fightRun(cls, p, L, { foeLvl: L, elite: 'never' }, NORMAL_FIGHTS, seedN++);
      var hr = hourRun(cls, p, L, seedN++);
      agg.win += f.win / 3; agg.time += f.time / 3; agg.hpLost += f.hpLost / 3; agg.food += f.food / 3;
      agg.kph += hr.kph / 3; agg.xph += hr.xph / 3; agg.hfood += hr.food / 3; agg.def += hr.defeats / 3;
      var bp = out.classes[cls].byPeople[p] = out.classes[cls].byPeople[p] || { kph: 0 };
      bp.kph += hr.kph / 20;
    });
    row[cls] = agg;
    out.classes[cls].kph += agg.kph / 20;
    if (L < 20) out.classes[cls].hours += A.xpToNext(L) / agg.xph;
  });
  out.levels[L] = row;
});
D.ZONES.forEach(function (Z) {
  var row = {};
  D.CLASS_IDS.forEach(function (cls) {
    var agg = { win: 0, time: 0, food: 0 };
    D.PEOPLE_IDS.forEach(function (p) {
      var f = fightRun(cls, p, Z.max, { elite: 'only' }, ELITE_FIGHTS, seedN++);
      agg.win += f.win / 3; agg.time += f.time / 3; agg.food += f.food / 3;
    });
    row[cls] = agg;
  });
  out.elites[Z.id] = row;
});

if (JSON_OUT) { console.log(JSON.stringify(out)); process.exit(0); }

function f1(x) { return isFinite(x) ? x.toFixed(1) : '-'; }
function pc(x) { return (x * 100).toFixed(0) + '%'; }
function pad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
console.log('Depthcrawl AFK balance  (gear rarity ' + D.RARITIES[RAR].name + ', ' + NORMAL_FIGHTS + ' even fights, 1 h zone run per class x people x level)');
console.log('\nEven-level normal foes: win% / fight s / HP lost per fight, then kills per hour (zone task, auto elites)');
console.log(pad('lv', 3) + D.CLASS_IDS.map(function (c) { return pad(c, 26); }).join(''));
levels.forEach(function (L) {
  var r = out.levels[L];
  console.log(pad(L, 3) + D.CLASS_IDS.map(function (c) {
    var a = r[c];
    return pad(pc(a.win) + ' ' + f1(a.time) + 's ' + pc(a.hpLost) + ' ' + Math.round(a.kph) + 'k/h', 26);
  }).join(''));
});
console.log('\nElite at the zone top level: win% / fight s / food per fight');
D.ZONES.forEach(function (Z) {
  var r = out.elites[Z.id];
  console.log(pad(Z.id + ' L' + Z.max, 18) + D.CLASS_IDS.map(function (c) {
    var a = r[c]; return pad(pc(a.win) + ' ' + f1(a.time) + 's ' + a.food.toFixed(1), 22);
  }).join(''));
});
console.log('\nMinutes per level (class average; xp needed / xp per hour of the zone task)');
var tot = 0, line = '';
levels.slice(0, 19).forEach(function (L) {
  var xph = 0; D.CLASS_IDS.forEach(function (c) { xph += out.levels[L][c].xph / 4; });
  var m = A.xpToNext(L) / xph * 60; tot += m;
  line += 'L' + L + ' ' + m.toFixed(0) + 'm  ';
});
console.log(line);
console.log('Total 1 -> 20: ' + (tot / 60).toFixed(1) + ' h');
console.log('\nClass spread (kills/hour averaged over levels 1-20; hours 1 -> 20)');
var kmin = Infinity, kmax = 0;
D.CLASS_IDS.forEach(function (c) {
  var o = out.classes[c];
  kmin = Math.min(kmin, o.kph); kmax = Math.max(kmax, o.kph);
  console.log(pad(D.CLASSES[c].name, 14) + pad(o.kph.toFixed(1), 8) + ' k/h ' + pad(o.hours.toFixed(1), 6) + ' h   ' +
    D.PEOPLE_IDS.map(function (p) { return p + ' ' + o.byPeople[p].kph.toFixed(1); }).join('  '));
});
console.log('spread (max/min - 1): ' + ((kmax / kmin - 1) * 100).toFixed(1) + '%');
