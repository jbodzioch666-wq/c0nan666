#!/usr/bin/env node
/* Depthcrawl AFK - headless balance simulator.
 *
 *   node afk/test/balance.js [--quick] [--set key=value,key=value] [--rarity 1] [--json] [--xpfit]
 *
 * For every class x people at sampled levels 1..99 the hero wears a full set of Fine gear of its own level
 * (weapon, off-hand, the class's armour family, two rings, an amulet), carries food and healing draughts of the
 * tier, and fights in the open-land zone of its level:
 *   - even-level normal foes: win rate, mean fight time (engage to death), HP lost per fight
 *   - one hour of the zone task as a player runs it (foe spread, auto elites, rare beasts, rest, food):
 *     kills/hour and xp/hour -> hours per level (xp/hour interpolated between the sampled levels)
 *   - every zone's elite at the zone's top level (win rate, fight time, food + potions per fight)
 *   - trades: hours to each level for a gathering and a crafting trade (analytic: best node / refining recipe,
 *     best tool, hero level = trade level)
 * The trade XP bonus to the hero is left out (trades at 1). --set overrides CONST numbers for a run;
 * --xpfit prints the XP curve constants that would meet the time-to-level targets with the measured xp/hour.
 *
 * v3: by default the hero uses all the systems (--bare: none of them, the v2 measurement):
 *   - talents: the level's points plus one per delve questline of the bands passed, spent in the class's suggested
 *     order (offence, defence, trades: AFK.talentAuto)
 *   - tempering: every slot at rank clamp(floor((L - 24) / 4), 0, 20)
 *   - house: every room at the number of room levels whose hero level is reached (D.ROOM_REQ), up to its max
 *   - Trophy Hall: floor(L / 5) collectibles found
 *   - questlines: every quest's and line's XP is counted at its level in the hours to level (both zones of a band)
 */
'use strict';
var path = require('path');
var D = require(path.join(__dirname, '../src/data.js'));
var A = require(path.join(__dirname, '../src/rules.js'));
var C = D.CONST;

var args = process.argv.slice(2);
var QUICK = args.indexOf('--quick') >= 0;
var JSON_OUT = args.indexOf('--json') >= 0;
var XPFIT = args.indexOf('--xpfit') >= 0;
var TRADEFIT = args.indexOf('--tradefit') >= 0;   // fit the trades' own curve (CONST tx*) to TRADE_TARGET
var TRADES_ONLY = args.indexOf('--trades') >= 0 || TRADEFIT;   // only the trade hours (no fights)
var BARE = args.indexOf('--bare') >= 0;
var SYS = { talents: 1, temper: 1, house: 1, quests: 1 };   // --sys talents,temper,house,quests: only these
for (var si = 0; si < args.length; si++) if (args[si] === '--sys') { SYS = {}; args[si + 1].split(',').forEach(function (k) { SYS[k] = 1; }); }
var RAR = 1;
for (var i = 0; i < args.length; i++) {
  if (args[i] === '--set') args[i + 1].split(',').forEach(function (kv) {
    var p = kv.split('='); C[p[0]] = JSON.parse(p[1]);
  });
  if (args[i] === '--rarity') RAR = +args[i + 1];
}

var NORMAL_FIGHTS = QUICK ? 40 : 150;
var ELITE_FIGHTS = QUICK ? 12 : 40;
var HOUR = 3600;
var LEVELS = QUICK ? [1, 3, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 99]
  : [1, 2, 3, 5, 7, 10, 12, 15, 18, 20, 23, 26, 30, 33, 36, 40, 43, 46, 50, 53, 56, 60, 63, 66, 70, 73, 76, 80, 83, 86, 90, 93, 96, 99];
var PEOPLE = QUICK ? ['human', 'orc', 'gnome', 'tiefling'] : D.PEOPLE_IDS;
var TARGET_H = { 10: 1.5, 20: 12, 35: 40, 50: 90, 60: 150, 100: 600 };

// a class may not take every people: fall back to human for the measurement (noted in the table)
function peopleFor(cls, p) { return A.canPlay(cls, p) ? p : 'human'; }

function makeHero(cls, people, L, seed) {
  var S = A.newGame({ cls: cls, people: people, seed: seed });
  S.people = people;
  S.hero.lvl = L;
  S.hero.xp = -1e15;   // never levels during the run; stats.xp counts the gain
  var Z = A.zoneForLevel(L), t = D.tierFor(L), K = D.CLASSES[cls];
  S.gear.weapon = A.makeItem(S, K.weapon, t, RAR, L);
  if (K.offhand) S.gear.offhand = A.makeItem(S, K.offhand, t, RAR, L);
  D.ARMOUR_SLOTS.forEach(function (sl) { S.gear[sl] = A.makeItem(S, D.FAMILIES[K.fam].bases[sl], t, RAR, L); });
  S.gear.ring1 = A.makeItem(S, 'ring', t, RAR, L);
  S.gear.ring2 = A.makeItem(S, 'ring', t, RAR, L);
  S.gear.neck = A.makeItem(S, 'amulet', t, RAR, L);
  S.bag = {}; S.bag['food' + t] = 100000; S.bag['pot' + t] = 100000;
  S.settings.autoEquip = false;
  if (!BARE) systems(S, L);
  var st = A.heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana;
  return { S: S, Z: Z };
}

// v3: the systems a hero of level L would have (see the header)
function systems(S, L) {
  if (SYS.talents) {
    S.talents.bonus = D.ZONES.filter(function (Z) { return Z.kind === 'delve' && Z.max < L; }).length;
    A.talentAuto(S);
  }
  var r = Math.max(0, Math.min(C.temperMax, Math.floor((L - C.temperLvl) / C.temperStep)));
  if (SYS.temper) D.SLOTS.forEach(function (sl) { S.temper[sl] = r; });
  if (SYS.house) D.ROOM_IDS.forEach(function (id) {
    var k = D.ROOM_REQ.filter(function (q) { return q <= L; }).length;
    S.house[id] = Math.min(D.ROOMS[id].max, k);
  });
  var keys = SYS.house ? Object.keys(D.COLLECTIBLES).slice(0, Math.floor(L / 5)) : [];
  keys.forEach(function (k) { S.collection[k] = { n: 1, t: 0 }; });
}
// quest and questline XP handed out at each level (with an XP curve fn), both zones of every band
function questXpAt(fn) {
  var q = [];
  for (var L = 0; L <= 100; L++) q[L] = 0;
  if (BARE || !SYS.quests) return q;
  for (var id in D.QUESTS) {
    var Qd = D.QUESTS[id], lv = Math.min(99, Qd.lvl);
    q[lv] += Math.round(C.questXp * fn(lv) * (Qd.n === 4 ? C.questLastMult : 1));
  }
  D.ZONES.forEach(function (Z) { var lv = Math.min(99, Z.max); q[lv] += Math.round(C.lineXp * fn(lv)); });
  return q;
}

function fightRun(cls, people, L, task, n, seed, zone) {
  var h = makeHero(cls, people, L, seed), S = h.S;
  A.setTask(S, Object.assign({ type: 'fight', zone: zone || h.Z.id }, task));
  var res = { n: 0, wins: 0, time: 0, food: 0, hpLost: 0 };
  var inFight = false, healed = 0, food = 0, hp0 = 0, maxHp = A.heroStats(S).maxHp, guard = 0;
  while (res.n < n && guard++ < 100000) {
    var E = A.step(S, 5);
    for (var j = 0; j < E.length; j++) {
      var e = E[j];
      if (e.type === 'engage') { inFight = true; food = 0; hp0 = e.heroHp; }
      if (e.type === 'eat' || e.type === 'drink') { food++; if (inFight) healed += e.amount; }
      if (e.type === 'heal' && inFight) healed += e.amount;
      if (e.type === 'foeDeath' || e.type === 'heroDefeat') {
        res.n++;
        if (e.type === 'foeDeath') { res.wins++; res.time += e.fightTime; }
        res.food += food; food = 0;
        res.hpLost += (hp0 - (e.type === 'foeDeath' ? e.heroHp : 0) + healed) / maxHp; healed = 0;
        inFight = false;
      }
    }
  }
  return { win: res.wins / res.n, time: res.wins ? res.time / res.wins : NaN, food: res.food / res.n, hpLost: res.hpLost / res.n };
}
function hourRun(cls, people, L, seed) {
  var h = makeHero(cls, people, L, seed), S = h.S;
  A.setTask(S, { type: 'fight', zone: h.Z.id });
  A.step(S, HOUR);
  return { kph: S.stats.kills, xph: S.stats.xp, food: S.stats.foodEaten + S.stats.potions, defeats: S.stats.defeats };
}

var out = { levels: {}, elites: {}, classes: {}, peoples: {} };
var seedN = 1;
D.CLASS_IDS.forEach(function (cls) { out.classes[cls] = { byLevel: {} }; });
PEOPLE.forEach(function (p) { out.peoples[p] = { kph: 0, n: 0 }; });

(TRADES_ONLY ? [] : LEVELS).forEach(function (L) {
  var row = {};
  D.CLASS_IDS.forEach(function (cls) {
    var agg = { win: 0, time: 0, hpLost: 0, food: 0, kph: 0, xph: 0, hfood: 0, def: 0 }, np = PEOPLE.length;
    PEOPLE.forEach(function (p0) {
      var p = peopleFor(cls, p0);
      var f = fightRun(cls, p, L, { foeLvl: L, elite: 'never' }, NORMAL_FIGHTS, seedN++);
      var hr = hourRun(cls, p, L, seedN++);
      agg.win += f.win / np; agg.time += f.time / np; agg.hpLost += f.hpLost / np; agg.food += f.food / np;
      agg.kph += hr.kph / np; agg.xph += hr.xph / np; agg.hfood += hr.food / np; agg.def += hr.defeats / np;
      if (p === p0) { out.peoples[p0].kph += hr.kph; out.peoples[p0].n++; out.peoples[p0]['c_' + cls] = (out.peoples[p0]['c_' + cls] || 0) + hr.kph; }
    });
    row[cls] = agg;
    out.classes[cls].byLevel[L] = agg.kph;
  });
  out.levels[L] = row;
});
(TRADES_ONLY ? [] : D.ZONES).forEach(function (Z) {
  var row = {};
  D.CLASS_IDS.forEach(function (cls) {
    var agg = { win: 0, time: 0, food: 0 }, ps = QUICK ? ['human'] : ['human', 'orc'];
    ps.forEach(function (p0) {
      var p = peopleFor(cls, p0);
      var f = fightRun(cls, p, Z.max, { elite: 'only' }, ELITE_FIGHTS, seedN++, Z.id);
      agg.win += f.win / ps.length; agg.time += f.time / ps.length; agg.food += f.food / ps.length;
    });
    row[cls] = agg;
  });
  out.elites[Z.id] = row;
});

// xp per hour at every level 1..99 (class average), interpolated between the sampled levels
function xphAt(L) {
  var lo = LEVELS[0], hi = LEVELS[LEVELS.length - 1];
  for (var i = 0; i < LEVELS.length; i++) { if (LEVELS[i] <= L) lo = LEVELS[i]; if (LEVELS[i] >= L) { hi = LEVELS[i]; break; } }
  function avg(l) { var s = 0; D.CLASS_IDS.forEach(function (c) { s += out.levels[l][c].xph; }); return s / D.CLASS_IDS.length; }
  if (lo === hi) return avg(lo);
  return avg(lo) + (avg(hi) - avg(lo)) * (L - lo) / (hi - lo);
}
var XPH = []; if (!TRADES_ONLY) for (var L1 = 1; L1 < 100; L1++) XPH[L1] = xphAt(L1);
function hoursTo(xpFn) {
  var cum = [0, 0], h = 0, Q = questXpAt(xpFn), carry = 0;
  for (var L = 1; L < 100; L++) {
    var need = xpFn(L) - Q[L] - carry;
    carry = need < 0 ? -need : 0;
    h += Math.max(0, need) / XPH[L]; cum[L + 1] = h;
  }
  return cum;
}
var CUM = TRADES_ONLY ? null : hoursTo(A.xpToNext);

// trades (analytic) on the trades' own curve (A.tradeXpToNext, or fn). sys: the v3 speed-ups a hero of that level
// has: tool tempering at the highest rank its level allows, the house rooms (D.ROOM_REQ) and a Shieldwarden's talents
// (its trades are mining and smithing; talentAuto, plus the delve questlines' points)
function tradeHours(kind, sys, fn) {
  var cum = [0, 0], h = 0;
  fn = fn || A.tradeXpToNext;
  for (var T = 1; T < 100; T++) {
    var t = D.tierFor(T), Tl = D.TIERS[t - 1].lvl;
    var S = A.newGame({ cls: 'warden', people: 'human', seed: 1 });
    S.hero.lvl = T;
    D.TRADE_IDS.forEach(function (k) { S.trades[k] = { lvl: T, xp: 0 }; });
    D.TOOL_IDS.forEach(function (k) { S.tools[k] = t; });
    if (sys) {
      var tr = T < C.temperLvl ? 0 : Math.min(C.temperToolMax, Math.floor((T - C.temperLvl) / C.temperToolStep) + 1);
      D.TOOL_IDS.forEach(function (k) { S.temperTools[k] = tr; });
      D.ROOM_IDS.forEach(function (id) { S.house[id] = Math.min(D.ROOMS[id].max, D.ROOM_REQ.filter(function (q) { return q <= T; }).length); });
      S.talents.bonus = D.ZONES.filter(function (Z) { return Z.kind === 'delve' && Z.max < T; }).length;
      A.talentAuto(S);
    }
    var xp, secs;
    if (kind === 'gather') { secs = A.actionTime(S, 'mining', Tl); xp = Math.round(C.gatherXp * A.foeXp(Tl) * 10) / 10; }
    else { var R = D.RECIPES['bar' + t]; secs = A.actionTime(S, 'smithing', R.lvl); xp = A.recipeXp(R); }
    h += fn(T) / (xp * 3600 / secs); cum[T + 1] = h;
  }
  return cum;
}
var TRADE_TARGET = { gather: 150, craft: 160 };   // hours to 100 with all the systems (the v2 pace)
var TG = tradeHours('gather', true), TC = tradeHours('craft', true), TG0 = tradeHours('gather', false), TC0 = tradeHours('craft', false);

function f1t(x) { return x.toFixed(1); }
function padt(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
function tradeReport() {
  console.log('\nTrade hours to level on the trades\' own curve (gathering: mining at the best vein; crafting: smelting at the best bar;\nbest tools; all systems: tool tempering, house rooms, a Shieldwarden\'s talents | none)');
  console.log(padt('', 5) + padt('gather', 10) + padt('craft', 10) + '   ' + padt('gather', 10) + padt('craft', 10));
  [10, 20, 35, 50, 60, 100].forEach(function (L) { console.log(padt('L' + L, 5) + padt(f1t(TG[L]) + ' h', 10) + padt(f1t(TC[L]) + ' h', 10) + '   ' + padt(f1t(TG0[L]) + ' h', 10) + padt(f1t(TC0[L]) + ' h', 10)); });
  console.log('target to 100 (all systems): gathering ' + TRADE_TARGET.gather + ' h, crafting ' + TRADE_TARGET.craft + ' h');
}
if (TRADES_ONLY) { tradeReport(); if (TRADEFIT) tradeFit(); process.exit(0); }
if (JSON_OUT) { console.log(JSON.stringify({ out: out, cum: CUM, xph: XPH })); process.exit(0); }

function f1(x) { return isFinite(x) ? x.toFixed(1) : '-'; }
function pc(x) { return (x * 100).toFixed(0) + '%'; }
function pad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
var CI = D.CLASS_IDS;
console.log((BARE ? '[bare: no v3 systems] ' : '[all systems: talents, tempering, house, quest XP] ') + 'Depthcrawl AFK balance  (gear ' + D.RARITIES[RAR].name + ' of the hero\'s level, ' + NORMAL_FIGHTS + ' even fights + 1 h zone run per class x people x level; peoples: ' + PEOPLE.join(' ') + ')');
console.log('\nEven-level normal foes: win% / fight s / HP lost per fight / kills per hour (zone task, auto elites)');
console.log(pad('lv', 3) + CI.map(function (c) { return pad(c, 23); }).join(''));
LEVELS.forEach(function (L) {
  var r = out.levels[L];
  console.log(pad(L, 3) + CI.map(function (c) { var a = r[c]; return pad(pc(a.win) + ' ' + f1(a.time) + 's ' + pc(a.hpLost) + ' ' + Math.round(a.kph), 23); }).join(''));
});
console.log('\nElite at the zone top level: win% / fight s / food+potions per fight');
D.ZONES.forEach(function (Z) {
  var r = out.elites[Z.id];
  console.log(pad(Z.id + ' L' + Z.max, 17) + CI.map(function (c) { var a = r[c]; return pad(pc(a.win) + ' ' + f1(a.time) + 's ' + a.food.toFixed(1), 18); }).join(''));
});
console.log('\nClass spread: kills/hour by band (all peoples), max/min - 1');
D.BANDS.forEach(function (B) {
  var ls = LEVELS.filter(function (L) { return L >= B[0] && L < (B[1] === 100 ? 101 : B[1]); });
  var k = CI.map(function (c) { var s = 0; ls.forEach(function (L) { s += out.levels[L][c].kph; }); return s / ls.length; });
  var mn = Math.min.apply(null, k), mx = Math.max.apply(null, k);
  console.log(pad(B[0] + '-' + B[1], 7) + CI.map(function (c, i) { return pad(c + ' ' + k[i].toFixed(0), 13); }).join('') + '   spread ' + ((mx / mn - 1) * 100).toFixed(1) + '%');
});
console.log('\nPeople spread (kills/hour summed over levels and the classes it may play, per class it plays):');
var pk = PEOPLE.map(function (p) {
  var o = out.peoples[p], cs = CI.filter(function (c) { return A.canPlay(c, p); });
  // compare each people against the human of the same classes
  var mine = 0, hum = 0;
  cs.forEach(function (c) { mine += o['c_' + c] || 0; hum += out.peoples.human['c_' + c] || 0; });
  return { p: p, rel: mine / hum, n: cs.length };
});
console.log(pk.map(function (x) { return x.p + ' ' + ((x.rel - 1) * 100).toFixed(1) + '%'; }).join('   ') + '   (vs Human on the same classes)');
var rels = pk.map(function (x) { return x.rel; });
console.log('people spread (max/min - 1): ' + ((Math.max.apply(null, rels) / Math.min.apply(null, rels) - 1) * 100).toFixed(1) + '%');
console.log('\nHours online to reach a level (class average, combat only) vs target');
[5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100].forEach(function (L) {
  console.log(pad('L' + L, 5) + pad(CUM[L].toFixed(1) + ' h', 10) + (TARGET_H[L] ? '   target ' + TARGET_H[L] + ' h' : '') +
    '   (minutes for level ' + (L - 1) + ': ' + (A.xpToNext(L - 1) / XPH[L - 1] * 60).toFixed(0) + ')');
});
tradeReport();

function tradeFit() {
  // the trades' curve: v2's shape (txP, txL, txQ kept), txA and txC scaled to meet the hours to 100 with all systems
  var tbest = null;
  for (var ta = 16; ta <= 40; ta += 0.5) for (var tc = 0.2; tc <= 1.6; tc += 0.05) {
    var tfn = function (L) { return L >= C.maxLevel ? Infinity : Math.round(ta * Math.pow(L, C.txP) + C.txB + tc * Math.pow(Math.max(0, L - C.txL), C.txQ)); };
    var g = tradeHours('gather', true, tfn)[100], cr = tradeHours('craft', true, tfn)[100];
    var terr = Math.pow(Math.log(g / TRADE_TARGET.gather), 2) + Math.pow(Math.log(cr / TRADE_TARGET.craft), 2);
    if (!tbest || terr < tbest.err) tbest = { err: terr, a: ta, c: Math.round(tc * 100) / 100, g: g, cr: cr };
  }
  console.log('\ntrade fit: txA=' + tbest.a + ' txC=' + tbest.c + '  gathering ' + tbest.g.toFixed(1) + ' h, crafting ' + tbest.cr.toFixed(1) + ' h to 100');
}

if (XPFIT) {
  // grid search the endgame term (xpC, xpQ, xpL) and the base scale for the targets, log error
  var best = null;
  [14, 16, 18, 20, 22, 24, 26, 28, 31].forEach(function (a) { [2.0, 2.2, 2.33, 2.5].forEach(function (pp) { [100, 150, 185].forEach(function (b) {
    [0.5, 1, 2, 3, 4, 6, 8].forEach(function (c) { [2.6, 2.7, 2.8, 2.9, 3.0, 3.1].forEach(function (q) { [10, 15, 20].forEach(function (l) {
      var fn = function (L) { return a * Math.pow(L, pp) + b + c * Math.pow(Math.max(0, L - l), q); };
      var cum = hoursTo(fn), err = 0;
      for (var k in TARGET_H) err += Math.pow(Math.log(cum[k] / TARGET_H[k]), 2);
      if (!best || err < best.err) best = { err: err, p: pp, a: a, b: b, c: c, q: q, l: l, cum: cum };
    }); }); });
  }); }); });
  console.log('\nxp fit: xpP=' + best.p + ' xpA=' + best.a + ' xpB=' + best.b + ' xpC=' + best.c + ' xpQ=' + best.q + ' xpL=' + best.l + '  err ' + best.err.toFixed(3));
  console.log(Object.keys(TARGET_H).map(function (k) { return 'L' + k + ' ' + best.cum[k].toFixed(1) + 'h'; }).join('  '));
}
