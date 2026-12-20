/* Depthcrawl AFK - rules tests.   node --test afk/test/rules.test.js   (or: node afk/test/rules.test.js) */
'use strict';
var test = require('node:test');
var assert = require('node:assert');
var path = require('path');
var D = require(path.join(__dirname, '../src/data.js'));
var A = require(path.join(__dirname, '../src/rules.js'));
var C = D.CONST, I = A._internal;

function hero(cls, people, L, seed) {
  var S = A.newGame({ cls: cls, people: people || 'human', seed: seed == null ? 1 : seed });
  S.hero.lvl = L || 1;
  // Fine gear of the hero's level, armour of the class's family
  var L0 = S.hero.lvl, t = D.tierFor(L0), K = D.CLASSES[S.cls];
  S.gear.weapon = A.makeItem(S, K.weapon, t, 1, L0);
  if (K.offhand) S.gear.offhand = A.makeItem(S, K.offhand, t, 1, L0);
  D.ARMOUR_SLOTS.forEach(function (sl) { S.gear[sl] = A.makeItem(S, D.FAMILIES[K.fam].bases[sl], t, 1, L0); });
  S.bag = { food1: 200 };
  var st = A.heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana;
  return S;
}
function run(S, secs) { return A.step(S, secs); }
function fightTask(S, extra) { return A.setTask(S, Object.assign({ type: 'fight', zone: A.zoneForLevel(S.hero.lvl).id }, extra || {})); }
function near(a, b, tol, msg) { assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b); }

// ---------------------------------------------------------------- formulas
test('formulas: xp curve, foe xp, level gap', function () {
  assert.strictEqual(A.xpToNext(1), Math.round(C.xpA) + C.xpB);
  assert.strictEqual(A.xpToNext(10), Math.round(C.xpA * Math.pow(10, C.xpP)) + C.xpB);
  assert.strictEqual(A.xpToNext(C.maxLevel), Infinity);
  for (var L = 1; L < 19; L++) assert.ok(A.xpToNext(L + 1) > A.xpToNext(L));
  assert.strictEqual(A.foeXp(4, false), 8 + 5 * 4);
  assert.strictEqual(A.foeXp(4, true), 3 * (8 + 5 * 4));
  assert.strictEqual(A.gapScale(5, 5), 1);
  assert.strictEqual(A.gapScale(7, 5), 1);
  near(A.gapScale(8, 5), 0.9, 1e-9);
  assert.strictEqual(A.gapScale(40, 1), 0.2);
});
test('formulas: hit chance and armour', function () {
  near(A.hitChance(5, 5, 0, 0), 0.90, 1e-12);
  near(A.hitChance(7, 5, 0, 0), 0.94, 1e-12);
  assert.strictEqual(A.hitChance(1, 40, 0, 0), 0.50);
  assert.strictEqual(A.hitChance(40, 1, 0, 0), 0.98);
  near(A.hitChance(5, 5, 0.03, 0.06), 0.87, 1e-12);
  assert.strictEqual(A.armourReduction(0, 5), 0);
  near(A.armourReduction(100, 5), 100 / (100 + 40 + 60), 1e-12);
  assert.strictEqual(A.armourReduction(1e6, 1), 0.75);
});
test('formulas: foe stats, elites, intervals by size', function () {
  var f = A.foeStats({ lvl: 10, sizeK: 1 }, false);
  assert.strictEqual(f.hp, Math.round(C.foeHpBase + C.foeHpLin * 10 + C.foeHpSq * 100));
  assert.strictEqual(f.armour, 50);
  assert.strictEqual(f.interval, 2.4);
  near(f.dmin, (2 + 15) * 2.4 / 2.5 * C.foeDmgMult, 1e-9);
  var e = A.foeStats({ lvl: 10, sizeK: 1 }, true);
  assert.strictEqual(e.hp, Math.round((C.foeHpBase + C.foeHpLin * 10 + C.foeHpSq * 100) * C.eliteHp));
  near(e.dmax / f.dmax, C.eliteDmg, 1e-9);
  var r = A.foeStats({ lvl: 10, sizeK: 1 }, false, true);
  assert.strictEqual(r.hp, Math.round((C.foeHpBase + C.foeHpLin * 10 + C.foeHpSq * 100) * C.rareHp));
  near(r.dmax / f.dmax, C.rareDmg, 1e-9);
  assert.strictEqual(A.foeStats({ lvl: 1, sizeK: 0.95 }).interval, 2.0);
  assert.strictEqual(A.foeStats({ lvl: 1, sizeK: 2.7 }).interval, 3.0);
});

// ---------------------------------------------------------------- hero stats
test('hero stats: base, class and people', function () {
  var w = A.newGame({ cls: 'warden', people: 'dwarf' }); w.gear.weapon = null;
  var st = A.heroStats(w);
  assert.strictEqual(st.maxHp, Math.round((50 + 14) * 1.2));
  near(st.power, C.heroPowBase + C.heroPowPerLvl, 1e-9);
  near(st.block, 0.05, 1e-9);          // dwarf block without a shield
  near(st.taken, 0.88, 1e-9);
  var h = A.newGame({ cls: 'pyro', people: 'human' }); h.gear.weapon = null;
  st = A.heroStats(h);
  assert.strictEqual(st.maxHp, Math.round(64 * 0.9 * 1.04));
  near(st.power, (C.heroPowBase + C.heroPowPerLvl) * 1.04, 1e-9);
  assert.strictEqual(st.maxMana, 40 + 6);
  var p = A.newGame({ cls: 'purse', people: 'orc' });
  near(A.heroStats(p).crit, 0.05 + 0.12, 1e-9);
  var s = A.newGame({ cls: 'stalker', people: 'orc' });
  st = A.heroStats(s);
  near(st.haste, 0.10, 1e-9); near(st.evasion, 0.06, 1e-9);
  near(st.interval, 2.6 / 1.1, 1e-9);
  // gear adds: a shield gives block and armour
  var g = hero('warden', 'human', 3);
  st = A.heroStats(g);
  assert.ok(st.armour > 0); near(st.block, D.GEAR.shieldBlock, 1e-9);
});

// ---------------------------------------------------------------- determinism and saves
test('determinism: same seed, same events; other seed differs', function () {
  function go(seed) { var S = hero('purse', 'orc', 3, seed); fightTask(S); return JSON.stringify(run(S, 900)); }
  assert.strictEqual(go(42), go(42));
  assert.notStrictEqual(go(42), go(43));
});
test('save round trip: serialize/deserialize keeps the game identical', function () {
  var S = hero('pyro', 'human', 7, 5);
  fightTask(S); run(S, 123.4);
  var str = A.serialize(S);
  var T = A.deserialize(str);
  assert.deepStrictEqual(JSON.parse(A.serialize(T)), JSON.parse(str));
  assert.strictEqual(JSON.stringify(run(S, 600)), JSON.stringify(run(T, 600)));
  assert.throws(function () { A.deserialize('{"x":1}'); });
  assert.throws(function () { A.deserialize('not json'); });
  // an idle game (act.left = Infinity) survives too
  var U = A.newGame({ cls: 'warden' });
  assert.strictEqual(A.deserialize(A.serialize(U)).act.left, Infinity);
});

// ---------------------------------------------------------------- fight flow
test('fight flow: approach, engage, kill, loot, rest, next foe', function () {
  var S = hero('warden', 'human', 3, 9); fightTask(S, { foeLvl: 3, elite: 'never' });
  var E = run(S, 120), types = E.map(function (e) { return e.type; });
  ['taskStart', 'spawn', 'approach', 'engage', 'swing', 'foeDeath', 'xp', 'loot', 'rest'].forEach(function (t) {
    assert.ok(types.indexOf(t) >= 0, 'missing ' + t);
  });
  assert.ok(types.indexOf('engage') > types.indexOf('approach'));
  var sp = E.filter(function (e) { return e.type === 'spawn'; });
  assert.ok(sp.length >= 3);
  assert.strictEqual(sp[0].foe.name, 'brown bear');
  assert.strictEqual(sp[0].foe.roster, 'beast');
  var v = A.view(S);
  assert.ok(['approach', 'fight', 'loot', 'rest'].indexOf(v.phase) >= 0);
  assert.ok(v.hero.maxHp > 0);
  // the engage is approachTime after spawn
  var s0 = E.find(function (e) { return e.type === 'spawn'; }), g0 = E.find(function (e) { return e.type === 'engage'; });
  near(g0.t - s0.t, C.approachTime, 1e-6);
});
test('defeat: 15 s recovery, streak resets, then fights on', function () {
  var S = hero('purse', 'human', 1, 3); S.bag = {};
  fightTask(S, { elite: 'only' });       // a level-1 hero against the owlbear
  var E = run(S, 200);
  var d = E.find(function (e) { return e.type === 'heroDefeat'; });
  assert.ok(d, 'hero should lose');
  var r = E.find(function (e) { return e.type === 'spawn' && e.t > d.t; });
  near(r.t - d.t, C.recoverTime, 1e-6);
  assert.strictEqual(S.stats.streak, 0);
  assert.ok(S.stats.defeats >= 1);
});
test('food: eaten in a fight below 35% and between fights below 60%', function () {
  var S = hero('purse', 'human', 10, 4); S.bag = { food1: 50 };
  fightTask(S, { elite: 'only' });       // the zone's elite at its top level
  var E = run(S, 400);
  var eats = E.filter(function (e) { return e.type === 'eat'; });
  assert.ok(eats.length > 0);
  assert.ok(S.bag.food1 < 50);
  assert.strictEqual(S.stats.foodEaten, 50 - (S.bag.food1 || 0));
});

// ---------------------------------------------------------------- class perks
test('Shieldwarden: every 4th swing is a Shield Slam that delays the foe swing by 0.6 s', function () {
  var S = hero('warden', 'human', 8, 2); fightTask(S, { foeLvl: 8, elite: 'never' });
  var E = run(S, 60);
  var swings = E.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; });
  swings.slice(0, 8).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 4 === 0 ? 'Shield Slam' : null); });
  // a stagger pushes the next foe swing back by slamDelay
  // (the level-8 foe's interval by its size) - check every stagger that falls between two foe swings of one fight
  var foeIvl = D.foeInterval(E.find(function (e) { return e.type === 'spawn'; }).foe.sizeK);
  var checked = 0, lastFoe = null, pending = false;
  E.forEach(function (e) {
    if (e.type === 'engage' || e.type === 'foeDeath') { lastFoe = null; pending = false; }
    if (e.type === 'stagger') pending = true;
    if (e.type === 'swing' && e.who === 'foe') {
      if (lastFoe != null) { near(e.t - lastFoe, foeIvl + (pending ? C.slamDelay : 0), 1e-6, 'foe swing gap'); checked++; }
      lastFoe = e.t; pending = false;
    }
    if (e.type === 'eat') lastFoe = null;
  });
  assert.ok(checked > 5 && E.some(function (e) { return e.type === 'stagger'; }));
  // slam deals 1.8x: average slam hit vs average normal hit
  var hits = [], slams = [];
  E.forEach(function (e) { if ((e.type === 'hit') && e.who === 'hero') (e.special === 'Shield Slam' ? slams : hits).push(e.amount); });
  if (slams.length && hits.length) {
    var r = slams.reduce(function (a, b) { return a + b; }) / slams.length / (hits.reduce(function (a, b) { return a + b; }) / hits.length);
    assert.ok(r > 1.4 && r < 2.3, 'slam ratio ' + r);
  }
  assert.ok(foeIvl > 0);
});
test('Cutpurse: opening crit, Twin Knives on their own rhythm, bleed every 3rd hit', function () {
  var S = hero('purse', 'human', 4, 6); fightTask(S, { foeLvl: 4, elite: 'never' }); S.settings.autoEquip = false;
  var E = run(S, 200);
  // the first strike of every fight crits
  var engaged = false;
  E.forEach(function (e) {
    if (e.type === 'engage') engaged = true;
    if (engaged && e.who === 'hero' && (e.type === 'crit' || e.type === 'hit' || e.type === 'miss') && e.hand === 'main') {
      assert.strictEqual(e.type, 'crit'); assert.strictEqual(e.special, 'Opening Strike'); engaged = false;
    }
  });
  var offs = E.filter(function (e) { return e.type === 'swing' && e.hand === 'off'; });
  assert.ok(offs.length > 4);
  near(offs[2].t - offs[1].t, C.offInterval, 1e-6);    // starting gear has no haste
  assert.ok(E.some(function (e) { return e.type === 'bleed'; }));
  // bleed ticks come in fours, one second apart
  var b = E.filter(function (e) { return e.type === 'bleed'; });
  near(b[1].t - b[0].t, 1, 1e-6);
});
test('Pyromancer: casts cost mana, Kindling stacks to 5, Cinderfall every 5th cast, Mana Veil, empty staff', function () {
  var S = hero('pyro', 'human', 8, 7); fightTask(S, { foeLvl: 8, elite: 'never' });
  var E = run(S, 25);
  var casts = [];
  for (var i = 0; i < E.length && E[i].type !== 'foeDeath'; i++) if (E[i].type === 'cast') casts.push(E[i]);
  assert.ok(casts.length >= 5);
  casts.forEach(function (c, i) { assert.strictEqual(c.kindle, Math.min(i, 5)); });
  assert.strictEqual(casts[4].special, 'Cinderfall');
  assert.strictEqual(casts[3].special, null);
  // mana veil: hits taken at more than half mana move 20% onto mana
  var hitsTaken = E.filter(function (e) { return (e.type === 'hit' || e.type === 'block') && e.who === 'foe'; });
  assert.ok(hitsTaken.some(function (e) { return e.veil > 0; }));
  // without mana the staff hits for half and there is no veil
  var T = hero('pyro', 'human', 8, 7); fightTask(T, { foeLvl: 8, elite: 'never' });
  var saved = C.castCost; C.castCost = 1e9;
  T.hero.mana = 0;
  var E2 = run(T, 25);
  C.castCost = saved;
  assert.ok(E2.some(function (e) { return e.type === 'swing' && e.weak; }));
  assert.ok(!E2.some(function (e) { return e.type === 'cast'; }));
});
test('Stalker: 2 free shots while the foe closes, Aimed Shot every 4th shot never misses', function () {
  var S = hero('stalker', 'human', 3, 8); fightTask(S, { foeLvl: 3, elite: 'never' });
  var E = run(S, 5);
  var eng = E.find(function (e) { return e.type === 'engage'; });
  var free = E.filter(function (e) { return e.type === 'swing' && e.free && e.t < eng.t; });
  assert.ok(!E.some(function (e) { return e.type === 'swing' && e.hand === 'pet' && e.t < eng.t; }), 'the companion waits for the engage');
  assert.strictEqual(free.length, 2);
  // low hit chance: a level-1 stalker against a level-5 foe; aimed shots still land
  var T = hero('stalker', 'human', 1, 11); T.bag = { food1: 1000 };
  fightTask(T, { foeLvl: 5, elite: 'never' });
  var E2 = run(T, 600), aimed = 0;
  for (var i = 0; i < E2.length; i++) {
    var e = E2[i];
    if (e.who === 'hero' && e.special === 'Aimed Shot' && (e.type === 'hit' || e.type === 'crit' || e.type === 'miss')) {
      aimed++; assert.notStrictEqual(e.type, 'miss');
    }
  }
  assert.ok(aimed > 5);
  var shots = E2.filter(function (e) { return e.type === 'swing' && e.hand === 'shot'; });
  shots.slice(0, 12).forEach(function (e, i) { if ((i + 1) % 4 === 0) assert.strictEqual(e.special, 'Aimed Shot'); });
});

// ---------------------------------------------------------------- people perks
test('Half-Orc: rage below 30% HP and hearty rest', function () {
  // rage: the same strike with the same RNG hits harder at low HP
  function strike(hpShare) {
    var S = hero('warden', 'orc', 10, 21); fightTask(S, { foeLvl: 10, elite: 'never' });
    run(S, 0.01); I.engage(S, []);
    S.hero.hp = A.heroStats(S).maxHp * hpShare;
    var E = []; I.heroAttack(S, E, false);
    var h = E.find(function (e) { return e.type === 'hit' || e.type === 'crit'; });
    return h ? h.amount : 0;
  }
  var lo = strike(0.2), hi = strike(1);
  assert.ok(lo > hi, 'rage ' + lo + ' vs ' + hi);
  // hearty: 40% of max back over the rest instead of 25%
  function restGain(people) {
    var S = hero('warden', people, 5, 2); S.bag = {};
    fightTask(S, { foeLvl: 5, elite: 'never' });
    var E = run(S, 200);
    var r = E.find(function (e) { return e.type === 'rest'; });
    var after = E.find(function (e) { return e.type === 'spawn' && e.t > r.t; });
    return { r: r, after: after, S: S };
  }
  // measure the rate directly on the act
  var S = hero('warden', 'orc', 5, 2); fightTask(S, { foeLvl: 5, elite: 'never' });
  while (S.act.phase !== 'rest') run(S, 0.5);
  near(S.act.restRate * C.restTime / A.heroStats(S).maxHp, 0.40, 1e-9);
  var H = hero('warden', 'human', 5, 2); fightTask(H, { foeLvl: 5, elite: 'never' });
  while (H.act.phase !== 'rest') run(H, 0.5);
  near(H.act.restRate * C.restTime / A.heroStats(H).maxHp, 0.25, 1e-9);
  assert.ok(restGain('orc').r);
});
test('Dwarf: blocks without a shield, Ore Sense ~8% second ore', function () {
  var S = hero('pyro', 'dwarf', 6, 3); fightTask(S, { foeLvl: 6, elite: 'never' });
  var E = run(S, 1200);
  var taken = E.filter(function (e) { return e.who === 'foe' && (e.type === 'hit' || e.type === 'block'); });
  var blocks = taken.filter(function (e) { return e.type === 'block'; }).length / taken.length;
  assert.ok(blocks > 0.02 && blocks < 0.09, 'block share ' + blocks);
  var M = A.newGame({ cls: 'warden', people: 'dwarf', seed: 4 });
  A.setTask(M, { type: 'gather', node: 'ore1' });
  var G = run(M, 3000).filter(function (e) { return e.type === 'gather'; });
  var bonus = G.filter(function (e) { return e.n === 2; }).length / G.length;
  assert.ok(bonus > 0.04 && bonus < 0.12, 'ore sense ' + bonus);
  var N = A.newGame({ cls: 'warden', people: 'human', seed: 4 });
  A.setTask(N, { type: 'gather', node: 'ore1' });
  assert.ok(!run(N, 600).some(function (e) { return e.type === 'gather' && e.n === 2; }));
});
test('Human: merchants pay 10% more', function () {
  var H = A.newGame({ cls: 'warden', people: 'human' }), W = A.newGame({ cls: 'warden', people: 'dwarf' });
  var it = A.makeItem(H, 'helm', 3, 2);
  assert.strictEqual(A.itemValue(H, it), Math.round(D.GEAR.value[2] * D.RARITIES[2].value * 1.1));
  assert.strictEqual(A.itemValue(W, it), Math.round(D.GEAR.value[2] * D.RARITIES[2].value));
});

// ---------------------------------------------------------------- loot and gear
test('loot: coins every kill, gear at about the drop rate, rarity sets affix count', function () {
  var S = hero('warden', 'human', 3, 12); fightTask(S, { foeLvl: 3, elite: 'never' }); S.settings.autoEquip = false;
  var E = run(S, 3 * 3600);
  var loots = E.filter(function (e) { return e.type === 'loot'; });
  assert.ok(loots.length > 300);
  assert.ok(loots.every(function (e) { return e.coins > 0; }));
  var rate = loots.filter(function (e) { return e.item; }).length / loots.length;
  assert.ok(rate > C.gearChance * 0.6 && rate < C.gearChance * 1.5, 'gear rate ' + rate);
  for (var r = 0; r < 5; r++) assert.strictEqual(A.makeItem(S, 'helm', 2, r).aff.length, D.RARITIES[r].affixes);
  var it = A.makeItem(S, 'helm', 2, 4);
  var ids = it.aff.map(function (a) { return a[0]; });
  assert.strictEqual(new Set(ids).size, ids.length);   // no duplicate affixes
  // elites drop more and rarer
  var T = hero('warden', 'human', 10, 13); fightTask(T, { elite: 'only' });
  var E2 = run(T, 3600).filter(function (e) { return e.type === 'loot'; });
  assert.ok(E2.length > 10);
  assert.ok(E2.filter(function (e) { return e.item; }).every(function (e) { return e.item.rar >= 1; }));
});
test('gear: equip, unequip, class limits, sell, salvage, equip best', function () {
  var S = A.newGame({ cls: 'stalker', people: 'human', seed: 3 });
  var bow = A.makeItem(S, 'bow', 1, 3), sword = A.makeItem(S, 'sword', 1, 3), high = A.makeItem(S, 'helm', 3, 0);
  S.items.push(bow, sword, high);
  assert.strictEqual(A.equip(S, sword.id).ok, false);
  assert.strictEqual(A.equip(S, high.id).why, 'cannot use');      // tier 3 needs level 10
  var before = A.heroStats(S).wmax;
  assert.ok(A.equip(S, bow.id).ok);
  assert.ok(A.heroStats(S).wmax > before);
  assert.strictEqual(S.items.length, 3);                          // old bow back in the bag
  assert.ok(A.unequip(S, 'weapon').ok);
  assert.strictEqual(S.gear.weapon, null);
  var c0 = S.coins, r = A.sellItem(S, sword.id);
  assert.ok(r.ok && S.coins === c0 + r.coins);
  var helm = A.makeItem(S, 'helm', 1, 3); S.items.push(helm);
  var sv = A.salvage(S, helm.id);
  assert.strictEqual(S.bag.bar1, D.SALVAGE_BARS[3]); assert.strictEqual(sv.bars, 3);
  A.equipBest(S);
  assert.strictEqual(S.gear.weapon.base, 'bow');
  S.bag.hide = 10; var m = A.sellMat(S, 'hide');
  assert.strictEqual(m.coins, Math.round(D.MATS.hide.value * 1.1 * 10));
});

// ---------------------------------------------------------------- trades
test('trades: action time, tool tiers, level gates, xp and levels', function () {
  var S = A.newGame({ cls: 'warden', people: 'human', seed: 1 });
  near(A.actionTime(S, 'mining', 1), 3, 1e-9);
  near(A.actionTime(S, 'smithing', 1), 4, 1e-9);
  S.tools.pick = 3; near(A.actionTime(S, 'mining', 1), 3 * 0.81, 1e-9);
  S.trades.mining.lvl = 11; near(A.actionTime(S, 'mining', 1), 3 * 0.81 / 1.10, 1e-9);
  S.tools.pick = 1; S.trades.mining.lvl = 1;
  assert.strictEqual(A.setTask(S, { type: 'gather', node: 'ore2' }).why, 'level');
  assert.ok(A.setTask(S, { type: 'gather', node: 'ore1', count: 10 }).ok);
  var E = run(S, 29.99);
  assert.strictEqual(E.filter(function (e) { return e.type === 'gather'; }).length, 9);
  run(S, 0.02);
  assert.strictEqual(S.bag.ore1, 10);
  assert.strictEqual(S.tasks.length, 0);
  // xp: enough mining levels the trade
  A.setTask(S, { type: 'gather', node: 'ore1' });
  var E2 = run(S, 3600);
  assert.ok(E2.some(function (e) { return e.type === 'tradeLevel' && e.trade === 'mining'; }));
  assert.ok(S.trades.mining.lvl >= 3);
});
test('trades: smithing bars, gear and tools; cooking with burns; craft stops without materials', function () {
  var S = A.newGame({ cls: 'warden', people: 'dwarf', seed: 2 });
  S.bag = { ore1: 10 };
  assert.strictEqual(A.setTask(S, { type: 'craft', recipe: 'bar2' }).why, 'level');
  assert.ok(A.setTask(S, { type: 'craft', recipe: 'bar1' }).ok);
  var E = run(S, 100);
  assert.strictEqual(S.bag.bar1, 5); assert.ok(!S.bag.ore1);
  assert.ok(E.some(function (e) { return e.type === 'taskEnd' && e.reason === 'materials'; }));
  S.trades.smithing.lvl = 5;
  S.bag.bar1 = 20;
  A.setTask(S, { type: 'craft', recipe: 'sword1', count: 2 });
  var Es = run(S, 20).filter(function (e) { return e.type === 'craft'; });
  assert.strictEqual(Es.length, 2);
  assert.ok(Es.every(function (e) { return e.item && e.item.base === 'sword' && e.item.tier === 1; }));
  assert.strictEqual(S.bag.bar1, 14);
  A.setTask(S, { type: 'craft', recipe: 'pick1' }); run(S, 4.1);
  assert.strictEqual(S.tools.pick, 1);
  S.trades.smithing.lvl = 5; S.bag.bar2 = 2;
  A.setTask(S, { type: 'craft', recipe: 'pick2' }); run(S, 5);
  assert.strictEqual(S.tools.pick, 2);
  var K = A.newGame({ cls: 'pyro', people: 'human', seed: 3 });
  K.bag = { fish1: 200 };
  A.setTask(K, { type: 'craft', recipe: 'food1' });
  var E3 = run(K, 4000);
  var cooked = E3.filter(function (e) { return e.type === 'craft'; });
  assert.strictEqual(cooked.length, 200);
  var burnt = cooked.filter(function (e) { return e.burnt; }).length;
  assert.ok(burnt > 10 && burnt < 70, 'burnt ' + burnt);
  assert.strictEqual((K.bag.food1 || 0) + (K.bag.burnt || 0), 200);
});
test('task queue: up to 4, counted tasks run in order', function () {
  var S = hero('warden', 'human', 2, 5);
  assert.ok(A.setTask(S, { type: 'fight', zone: 'bramblewood', count: 2, elite: 'never' }).ok);
  assert.ok(A.queueTask(S, { type: 'gather', node: 'fish1', count: 3 }).ok);
  assert.ok(A.queueTask(S, { type: 'craft', recipe: 'food1', count: 3 }).ok);
  assert.ok(A.queueTask(S, { type: 'gather', node: 'ore1' }).ok);
  assert.strictEqual(A.queueTask(S, { type: 'gather', node: 'ore1' }).why, 'queue full');
  assert.strictEqual(A.queueTask(S, { type: 'nope' }).why, 'bad task');
  var E = run(S, 200);
  var ends = E.filter(function (e) { return e.type === 'taskEnd'; }).map(function (e) { return e.task.type + ':' + e.reason; });
  assert.deepStrictEqual(ends.slice(0, 3), ['fight:done', 'gather:done', 'craft:done']);
  assert.strictEqual(S.stats.kills, 2);
  assert.strictEqual(S.tasks[0].type, 'gather');
  A.clearTasks(S); run(S, 10);
  assert.strictEqual(A.view(S).phase, 'idle');
});

// ---------------------------------------------------------------- offline
test('offline: agrees with live play within 10% (kills, xp, coins; 2 h, two seeds each)', function () {
  [['warden', 'human', 3], ['purse', 'human', 1], ['pyro', 'orc', 12], ['stalker', 'dwarf', 18], ['warden', 'dwarf', 7]].forEach(function (c) {
    var live = { kills: 0, xp: 0, coins: 0 }, off = { kills: 0, xp: 0, coins: 0 };
    [77, 78].forEach(function (seed) {
      // auto-wear off: drops now follow the foe's level, and one lucky weapon would swamp the rate comparison
      var L = hero(c[0], c[1], c[2], seed); L.settings.autoEquip = false;
      var O = A.clone(L);
      fightTask(L); fightTask(O);
      var l = A.newSummary(L, 0, 0); A.absorb(l, run(L, 2 * 3600), L);
      var o = A.offline(O, 2 * 3600);
      for (var k in live) { live[k] += l[k]; off[k] += o[k]; }
      near(O.clock, L.clock, 1e-3);
      assert.ok(Math.abs(o.lvlTo - l.lvlTo) <= 1);
    });
    for (var k in live) {
      var r = off[k] / live[k];
      assert.ok(r > 0.90 && r < 1.10, c.join(' ') + ' ' + k + ' live ' + live[k] + ' offline ' + off[k]);
    }
  });
});
test('offline: capped at 12 h, deterministic, levels the hero, drops items', function () {
  var S = hero('purse', 'human', 2, 31); S.hero.lvl = 2; fightTask(S);
  var T = A.clone(S);
  var a = A.offline(S, 20 * 3600), b = A.offline(T, 20 * 3600);
  assert.strictEqual(a.seconds, 12 * 3600); assert.ok(a.capped);
  assert.deepStrictEqual(a, b);
  assert.ok(a.lvlTo > a.lvlFrom);
  assert.ok(a.items.length > 5);
  assert.ok(a.kills > 500);
});
test('offline: a run that would starve stops when the food runs out', function () {
  var S = hero('purse', 'human', 10, 8); S.bag = { food1: 6 };
  fightTask(S, { elite: 'only' });
  A.queueTask(S, { type: 'gather', node: 'ore1' });
  var sum = A.offline(S, 3 * 3600);
  assert.strictEqual(sum.stoppedBy, 'food');
  assert.ok(!S.bag.food1);
  assert.strictEqual(sum.food.food1, 6);
  assert.ok(sum.gathered.ore1 > 100, 'next task ran');
});
test('offline: gathering and crafting are exact; crafting stops when materials run out', function () {
  var S = A.newGame({ cls: 'warden', people: 'human', seed: 3 });
  A.setTask(S, { type: 'gather', node: 'ore1' });
  var sum = A.offline(S, 3600);
  var L = A.newGame({ cls: 'warden', people: 'human', seed: 3 });
  A.setTask(L, { type: 'gather', node: 'ore1' }); run(L, 3600);
  assert.strictEqual(S.bag.ore1, L.bag.ore1);
  assert.strictEqual(sum.gathered.ore1, L.bag.ore1);
  var K = A.newGame({ cls: 'warden', people: 'human', seed: 3 }); K.bag = { ore1: 20 };
  A.setTask(K, { type: 'craft', recipe: 'bar1' });
  var s2 = A.offline(K, 3600);
  assert.strictEqual(s2.crafted.bar1, 10); assert.strictEqual(s2.stoppedBy, 'materials');
  assert.ok(s2.idle > 3000);
});

// ---------------------------------------------------------------- data
test('data: zone foes, elites and rare beasts name real DC3D.ROSTERS / DC3D.EXTRAS creatures (kit, size)', function () {
  var M = require(path.join(__dirname, '../m3d.js'));
  var DC = globalThis.DC3D || M.DC3D || M;
  function ex(nm) { for (var k in DC.EXTRAS) if (DC.EXTRAS[k].nm === nm) return DC.EXTRAS[k]; return null; }
  var seen = {};
  assert.strictEqual(D.ZONES.length, 18);
  D.ZONES.forEach(function (Z, zi) {
    assert.ok(Z.name && Z.desc && (Z.kind === 'open' || Z.kind === 'delve') && Z.tag, Z.id);
    assert.ok(Z.foes.length >= 4 && Z.foes.length <= 6, Z.id + ' foes');
    assert.ok(Z.rares.length >= 1 && Z.rares.length <= 2, Z.id + ' rares');
    assert.ok(Z.goods.length >= 2 && Z.goods.length <= 3 && Z.goods.every(function (g) { return D.MATS[g] && D.MATS[g].goods; }), Z.id + ' goods');
    assert.ok(Z.quests.length >= 3 && Z.quests.length <= 5);
    assert.strictEqual(Z.min, D.BANDS[Z.band][0]); assert.strictEqual(Z.max, D.BANDS[Z.band][1]);
    assert.strictEqual(Z.foes[0].lvl, Z.min, Z.id + ' first foe at the zone min');
    Z.foes.forEach(function (f, i) { if (i) assert.ok(f.lvl > Z.foes[i - 1].lvl); assert.ok(f.max >= f.lvl && f.max <= Z.max); });
    assert.strictEqual(Z.elite.lvl, Z.max + 1, Z.id + ' elite level');
    Z.foes.concat([Z.elite], Z.rares).forEach(function (f) {
      var e = f.src === 'extras' ? ex(f.nm) : DC.ROSTERS[f.roster][f.r - 1];
      assert.ok(e, Z.id + ' ' + f.nm);
      assert.strictEqual(e.nm, f.nm, Z.id + ' ' + f.nm);
      assert.strictEqual(e.kit, f.kit, f.nm + ' kit'); assert.strictEqual(e.sizeK, f.sizeK, f.nm + ' size');
      seen[f.nm] = (seen[f.nm] || 0) + 1;
    });
    Z.rares.forEach(function (r) { assert.ok(r.title && r.id && D.COLLECTIBLES[r.id], r.nm); assert.ok(r.lvl > Z.min && r.lvl <= Z.max); });
    assert.ok(D.COLLECTIBLES[Z.trophy] && D.COLLECTIBLES[Z.mount]);
  });
  for (var k in seen) assert.ok(seen[k] <= 2, k + ' is used in ' + seen[k] + ' zones');
  // the v1 zones keep their ids and elites
  assert.deepStrictEqual(D.ZONES.slice(0, 4).map(function (z) { return z.id + ':' + z.elite.nm; }), ['bramblewood:owlbear', 'delvings:wight', 'fen:hydra', 'barrows:royal mummy']);
  var bz = D.ZONES[3].elite, rm = ex(bz.nm);
  assert.ok(rm.kit && rm.undead);
});
test('data: every recipe input exists, every recipe output is known', function () {
  for (var id in D.RECIPES) {
    var R = D.RECIPES[id];
    for (var k in R.ins) assert.ok(D.MATS[k], id + ' input ' + k);
    assert.ok(R.out ? D.MATS[R.out] : R.base ? D.BASES[R.base] : R.tool ? D.TOOLS[R.tool] : R.ench && D.ENCHANTS[R.ench.slot], id);
    assert.ok(D.TRADES[R.trade] && D.TRADES[R.trade].kind === 'craft', id + ' trade');
    assert.ok(R.lvl >= 1 && R.lvl <= C.maxLevel);
  }
  D.CLASS_IDS.forEach(function (c) { var K = D.CLASSES[c]; assert.ok(D.BASES[K.weapon] && (K.offhand === null ? D.BASES[K.weapon].twoHand : D.BASES[K.offhand]), c); });
  for (var n in D.NODES) { var N = D.NODES[n]; assert.ok(D.MATS[N.out] && D.TRADES[N.trade].kind === 'gather' && D.TOOLS[D.TRADES[N.trade].tool], n); }
});
test('out of a fight the hero heals 2% a second (idle, gathering, crafting)', function () {
  var S = hero('pyro', 'human', 5, 1);
  var st = A.heroStats(S);
  S.hero.hp = 1; S.hero.mana = 0;
  A.setTask(S, { type: 'gather', node: 'fish1' });
  run(S, 10);
  near(S.hero.hp, 1 + C.idleRegen * st.maxHp * 10, 1e-6);
  run(S, 100);
  assert.strictEqual(S.hero.hp, st.maxHp); assert.strictEqual(S.hero.mana, st.maxMana);
});
test('browser form: data.js then rules.js as classic scripts set window.AFK_DATA and window.AFK', function () {
  var vm = require('vm'), fs = require('fs');
  var ctx = { window: {} }; ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext('var window = this.window;' + fs.readFileSync(path.join(__dirname, '../src/data.js'), 'utf8'), ctx);
  vm.runInContext('var window = this.window;' + fs.readFileSync(path.join(__dirname, '../src/rules.js'), 'utf8'), ctx);
  assert.ok(ctx.window.AFK_DATA && ctx.window.AFK);
  var S = ctx.window.AFK.newGame({ cls: 'stalker', people: 'dwarf', seed: 9 });
  ctx.window.AFK.setTask(S, { type: 'fight', zone: 'bramblewood' });
  assert.ok(ctx.window.AFK.step(S, 30).length > 10);
});
test('offline: a stretch shorter than the sample (a short absence, the tail of a long one) is played out, never ends the task', function () {
  // (found by the browser test: 2 h and a few seconds ended a winning fight task as 'defeats' on its last 5 s chunk)
  [5, 40, 7205, 2 * C.offlineChunk + 30].forEach(function (secs) {
    var S = hero('warden', 'human', 3, 7);
    fightTask(S);
    A.queueTask(S, { type: 'gather', node: 'ore1', count: 5 });
    run(S, 3);
    var sum = A.offline(S, secs);
    assert.ok(!sum.ended.some(function (e) { return e.reason === 'defeats'; }), secs + ' s: ' + JSON.stringify(sum.ended));
    assert.strictEqual(S.tasks[0].type, 'fight', secs + ' s: the fight task is still first');
    if (secs >= 40) assert.ok(sum.kills >= 1, secs + ' s: kills ' + sum.kills);
  });
});
test('first steps guide: goals in order, coins paid once, checked offline, survives a save, old saves start at 0', function () {
  var S = A.newGame({ cls: 'warden', people: 'human', seed: 3 });
  assert.deepStrictEqual(S.guide, { step: 0, hidden: false });
  var g0 = A.guideView(S);
  assert.strictEqual(g0.goal.id, D.GUIDE[0].id); assert.strictEqual(g0.total, D.GUIDE.length); assert.strictEqual(g0.have, 0);
  D.GUIDE.forEach(function (g) { assert.ok(g.id && g.title && g.text && g.reward > 0 && g.page && g.check, g.id); });
  // the first kill pays and advances
  fightTask(S, { elite: 'never' });
  var c0 = S.coins, E = [], ge = null;
  for (var i = 0; i < 400 && !ge; i++) { E = run(S, 0.5); ge = E.find(function (e) { return e.type === 'guide'; }); }
  assert.ok(ge, 'no guide event after the first kill');
  assert.strictEqual(ge.id, 'firstblood'); assert.strictEqual(ge.reward, D.GUIDE[0].reward);
  assert.strictEqual(S.stats.kills, 1); assert.strictEqual(S.guide.step, 1);
  assert.ok(S.coins >= c0 + ge.reward);
  // a second kill pays nothing more for it
  var more = run(S, 120).filter(function (e) { return e.type === 'guide'; });
  assert.strictEqual(more.length, 0);
  // gathering is counted (stats.got) and checked offline
  A.setTask(S, { type: 'gather', node: 'ore1' });
  assert.strictEqual(A.guideView(S).goal.id, 'ore');
  var sum = A.offline(S, 60);
  assert.ok(S.stats.got.ore1 >= 10, 'ore ' + S.stats.got.ore1);
  assert.deepStrictEqual(sum.guide.map(function (g) { return g.id; }), ['ore']);
  // smelting counts made bars; burnt fish do not count as made
  A.setTask(S, { type: 'craft', recipe: 'bar1', count: 5 });
  var E2 = run(S, 60);
  assert.strictEqual(S.stats.made.bar1, 5);
  assert.ok(E2.some(function (e) { return e.type === 'guide' && e.id === 'bars'; }));
  // wear a second piece; hide; save round trip keeps the step and the hidden flag
  var it = A.makeItem(S, 'boots', 1, 0); S.items.push(it); A.equip(S, it.id);
  assert.ok(run(S, 0.1).some(function (e) { return e.type === 'guide' && e.id === 'wear'; }));
  A.guideHide(S, true);
  var T = A.deserialize(A.serialize(S));
  assert.strictEqual(T.guide.step, 4); assert.strictEqual(T.guide.hidden, true);
  // an old save without the guide (or the new stats) starts at step 0 and loads
  var o = JSON.parse(A.serialize(A.newGame({ cls: 'pyro', seed: 9 })));
  delete o.state.guide; delete o.state.stats.got; delete o.state.stats.made;
  var U = A.deserialize(JSON.stringify(o));
  assert.deepStrictEqual(U.guide, { step: 0, hidden: false });
  assert.deepStrictEqual(U.stats.made, {});
  // the 'any' check: a Fine item worn meets the last goal
  var V = A.newGame({ cls: 'warden', seed: 4 }); V.guide.step = D.GUIDE.length - 1;
  assert.strictEqual(A.guideView(V).have, 0);
  V.gear.head = A.makeItem(V, 'helm', 1, 1);
  run(V, 0.1);
  assert.ok(A.guideView(V).done);
});

// ================================================================ the full game (v2): classes, peoples, trades, loot, saves
// events of each fight (engage .. foeDeath/heroDefeat)
function fights(E) {
  var out = [], cur = null;
  E.forEach(function (e) {
    if (e.type === 'engage') { cur = []; out.push(cur); }
    if (cur) cur.push(e);
    if (e.type === 'foeDeath' || e.type === 'heroDefeat') cur = null;
  });
  return out;
}
// set up a fight against an even foe of the hero's zone, engaged at once
function engaged(cls, people, L, seed, extra) {
  var S = hero(cls, people, L, seed); fightTask(S, Object.assign({ foeLvl: L, elite: 'never' }, extra || {}));
  run(S, 0.01); I.engage(S, []);
  return S;
}
// let the foe swing until one lands (hit or block); returns the events
function foeLands(S) {
  var E = [];
  for (var i = 0; i < 60; i++) { I.foeAttack(S, E); if (E.some(function (e) { return e.who === 'foe' && (e.type === 'hit' || e.type === 'block'); })) break; }
  return E;
}
function withConst(o, fn) { var old = {}; for (var k in o) { old[k] = C[k]; C[k] = o[k]; } try { return fn(); } finally { for (var k2 in old) C[k2] = old[k2]; } }

test('data: 8 classes, 8 peoples in 2 factions of 4, 13 trades, 12 tiers, 10 gear slots, class gear and families', function () {
  assert.strictEqual(D.CLASS_IDS.length, 8); assert.strictEqual(D.PEOPLE_IDS.length, 8); assert.strictEqual(D.TRADE_IDS.length, 13);
  assert.strictEqual(D.TIERS.length, 12); assert.strictEqual(D.SLOTS.length, 10);
  D.FACTION_IDS.forEach(function (f) {
    assert.strictEqual(D.FACTIONS[f].peoples.length, 4);
    D.FACTIONS[f].peoples.forEach(function (p) { assert.strictEqual(D.PEOPLES[p].faction, f); });
  });
  var looks = {};
  D.CLASS_IDS.forEach(function (c) {
    var K = D.CLASSES[c];
    assert.ok(K.name && K.role && K.line && K.perks.length >= 3 && K.peoples.length >= 5, c);
    assert.ok(D.FAMILIES[K.fam], c + ' family'); looks[K.look] = 1;
    var S = A.newGame({ cls: c, people: K.peoples[0] });
    assert.ok(A.usable(S, A.makeItem(S, K.weapon, 1, 0)), c + ' weapon');
    if (K.offhand) assert.ok(A.usable(S, A.makeItem(S, K.offhand, 1, 0)), c + ' off-hand');
  });
  assert.strictEqual(Object.keys(looks).length, 8, 'one DC3D hero look each');
  D.PEOPLE_IDS.forEach(function (p) { assert.ok(D.PEOPLES[p].perks.length === 2 && D.PEOPLES[p].race, p); });
  assert.strictEqual(D.TRADE_IDS.filter(function (t) { return D.TRADES[t].kind === 'gather'; }).length, 5);
  D.TIERS.forEach(function (T, i) { if (i) assert.ok(T.lvl > D.TIERS[i - 1].lvl); });
  // the v1 tiers are unchanged
  assert.deepStrictEqual(D.TIERS.slice(0, 5).map(function (T) { return T.lvl + T.ore + T.fish; }), ['1CopperMinnow', '5IronTrout', '10BlacksteelPike', '15MoonsilverEel', '20DragonglassDeepfin']);
});

test('classes and peoples: canPlay restrictions, newGame falls back to an allowed people, faction stored', function () {
  assert.ok(A.canPlay('warden', 'tiefling')); assert.ok(!A.canPlay('vow', 'tiefling')); assert.ok(!A.canPlay('reaver', 'gnome'));
  var S = A.newGame({ cls: 'vow', people: 'tiefling' });
  assert.strictEqual(S.people, D.CLASSES.vow.peoples[0]);
  assert.strictEqual(A.newGame({ cls: 'hex', people: 'tiefling' }).faction, 'thorn');
  assert.strictEqual(A.newGame({ cls: 'warden', people: 'gnome' }).faction, 'hearth');
  // every v1 combination is still allowed
  D.V1.classes.forEach(function (c) { D.V1.peoples.forEach(function (p) { assert.ok(A.canPlay(c, p), c + ' ' + p); }); });
});

test('Lanternbearer: Smite every 3rd swing never misses; Mending Light below half health, a quarter of the mana, 8 s apart', function () {
  var S = hero('lantern', 'human', 5, 3); fightTask(S, { foeLvl: 9, elite: 'never' }); S.bag = { food1: 500 };
  var E = run(S, 900);
  fights(E).forEach(function (F) {
    F.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; }).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 3 === 0 ? 'Smite' : null); });
  });
  var sm = E.filter(function (e) { return e.who === 'hero' && e.special === 'Smite' && /hit|crit|miss/.test(e.type); });
  assert.ok(sm.length > 20 && sm.every(function (e) { return e.type !== 'miss'; }));
  assert.ok(E.some(function (e) { return e.who === 'hero' && e.type === 'miss' && !e.special; }), 'plain swings can miss');
  var T = engaged('lantern', 'human', 20, 4), st = A.heroStats(T);
  T.hero.hp = 0.3 * st.maxHp; T.hero.mana = st.maxMana;
  var E2 = foeLands(T), h = E2.find(function (e) { return e.type === 'heal'; });
  assert.ok(h && h.source === 'Mending Light'); near(h.amount, C.mendHeal * st.maxHp, 1);
  near(T.hero.mana, st.maxMana * (1 - C.mendCost), 1e-6);
  T.hero.hp = 0.3 * A.heroStats(T).maxHp;
  assert.ok(!foeLands(T).some(function (e) { return e.type === 'heal'; }), 'cooldown');
  near(A.heroStats(T).taken, C.lanternTaken, 1e-9);
});

test('Vowblade: Judgement every 5th swing, Vow of Mercy heals 8% of damage dealt, Aegis once a fight soaks 25% of health', function () {
  var S = hero('vow', 'dwarf', 20, 5); fightTask(S, { foeLvl: 20, elite: 'never' });
  var E = run(S, 300);
  fights(E).forEach(function (F) {
    F.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; }).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 5 === 0 ? 'Judgement' : null); });
  });
  var T = engaged('vow', 'human', 20, 6), st = A.heroStats(T);
  T.hero.hp = st.maxHp * 0.5;
  var E2 = []; I.heroAttack(T, E2, false);
  var hit = E2.find(function (e) { return e.who === 'hero' && (e.type === 'hit' || e.type === 'crit'); }), hl = E2.find(function (e) { return e.type === 'heal'; });
  if (hit) { assert.ok(hl && hl.source === 'Vow of Mercy'); near(hl.amount, hit.amount * C.mercyShare, 1); }
  T.hero.hp = st.maxHp * C.aegisBelow + 1;
  var E3 = foeLands(T);
  var w = E3.find(function (e) { return e.type === 'ward'; });
  assert.ok(w, 'aegis'); near(w.amount, C.aegisShare * st.maxHp, 1);
  var E4 = foeLands(T), h4 = E4.find(function (e) { return e.who === 'foe' && (e.type === 'hit' || e.type === 'block'); });
  assert.ok(h4.ward > 0, 'the ward soaks the next hit');
  T.hero.hp = st.maxHp * 0.3; T.act.f.ward = 0;
  assert.ok(!foeLands(T).some(function (e) { return e.type === 'ward'; }), 'once a fight');
});

test('Bloodreaver: two-hander, no off-hand; Sundering Blow every 3rd swing cuts armour 30% once; Blood Rage grows as health falls', function () {
  var S = A.newGame({ cls: 'reaver', people: 'orc', seed: 2 });
  assert.ok(D.BASES[S.gear.weapon.base].twoHand);
  assert.ok(!A.usable(S, A.makeItem(S, 'shield', 1, 0)));
  var R = hero('reaver', 'human', 20, 7); fightTask(R, { foeLvl: 20, elite: 'never' });
  var E = run(R, 300);
  fights(E).forEach(function (F) {
    F.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; }).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 3 === 0 ? 'Sundering Blow' : null); });
    assert.ok(F.filter(function (e) { return e.type === 'sunder'; }).length <= 1);
  });
  assert.ok(E.some(function (e) { return e.type === 'sunder'; }));
  var T = engaged('reaver', 'human', 20, 8), a0 = T.act.foe.armour;
  T.act.f.swings = 2; I.heroAttack(T, [], false);
  if (T.act.f.sundered) near(T.act.foe.armour, a0 * (1 - C.sunderArmour), 1e-9);
  function strike(share) {
    var U = engaged('reaver', 'human', 20, 21); U.hero.hp = A.heroStats(U).maxHp * share;
    var E2 = []; I.heroAttack(U, E2, false);
    var h = E2.find(function (e) { return e.type === 'hit' || e.type === 'crit'; }); return h ? h.amount : 0;
  }
  var lo = strike(0.2), hi = strike(1);
  assert.ok(lo > hi * 1.3, 'rage ' + lo + ' vs ' + hi);
});

test('Hexbinder: casts cost 6 mana and lay a Withering Hex (ticks a second apart, Soul Siphon heals); the Bound Spirit strikes every 3 s and never misses', function () {
  var S = hero('hex', 'tiefling', 12, 9); fightTask(S, { foeLvl: 12, elite: 'never' });
  var E = run(S, 400);
  var casts = E.filter(function (e) { return e.type === 'cast'; });
  assert.ok(casts.length > 20 && casts.every(function (e) { return e.hex; }));
  var dots = E.filter(function (e) { return e.type === 'dot'; });
  assert.ok(dots.length > 20 && dots[0].name === 'Withering Hex');
  near(dots[1].t - dots[0].t, 1, 2e-3);
  var F = fights(E)[1];
  var sp = F.filter(function (e) { return e.type === 'swing' && e.hand === 'spirit'; });
  assert.ok(sp.length >= 2); near(sp[1].t - sp[0].t, C.spiritInterval / (1 + A.heroStats(S).haste), 2e-3);
  assert.ok(!E.some(function (e) { return e.type === 'miss' && e.hand === 'spirit'; }));
  assert.ok(E.some(function (e) { return (e.type === 'hit' || e.type === 'crit') && e.hand === 'spirit'; }));
  var T = engaged('hex', 'human', 12, 10), st = A.heroStats(T);
  T.hero.mana = st.maxMana; T.act.f.curse = { left: 3, per: 40 }; T.act.tm.dot = 0.5; T.hero.hp = st.maxHp / 2;
  var E2 = run(T, 1.0), dt = E2.find(function (e) { return e.type === 'dot'; });
  assert.ok(dt && dt.heal > 0, 'siphon heals');
  near(dt.heal, dt.amount * C.siphonShare, 0.1);
  var U = engaged('hex', 'human', 12, 11), m0 = U.hero.mana = A.heroStats(U).maxMana;
  var E3 = []; I.heroAttack(U, E3, false);
  near(U.hero.mana, m0 - C.hexCost, 1e-9);
});

test('Stalker companion: strikes on its own rhythm from the engage; families differ (hawk 1.5 s, bear staggers); setPet; others have none', function () {
  var S = hero('stalker', 'woodelf', 10, 12); fightTask(S, { foeLvl: 10, elite: 'never' });
  assert.deepStrictEqual(S.pet, { fam: 'wolf', tamed: [] });
  var E = run(S, 120), st = A.heroStats(S);
  var F = fights(E)[0], ps = F.filter(function (e) { return e.type === 'swing' && e.hand === 'pet'; });
  assert.ok(ps.length >= 3); near(ps[1].t - ps[0].t, D.PETS.wolf.interval / (1 + st.haste), 2e-3);
  assert.ok(A.setPet(S, 'hawk').ok); assert.strictEqual(A.heroStats(S).pet.fam, 'hawk');
  var F2 = fights(run(S, 120))[1], ps2 = F2.filter(function (e) { return e.type === 'swing' && e.hand === 'pet'; });
  near(ps2[1].t - ps2[0].t, D.PETS.hawk.interval / (1 + st.haste), 2e-3);
  A.setPet(S, 'bear');
  assert.ok(run(S, 200).some(function (e) { return e.type === 'stagger'; }));
  assert.strictEqual(A.setPet(A.newGame({ cls: 'warden' }), 'wolf').ok, false);
  assert.strictEqual(A.newGame({ cls: 'warden' }).pet, null);
  assert.strictEqual(A.view(S).pet.fam, 'bear');
});

test('people perks: Gnome crits and crafts, Halfling luck and cooking, Wood Elf evasion and herbs, Tiefling damage and brews, Dragonborn breath and forge, Half-Orc hides', function () {
  var g = A.newGame({ cls: 'warden', people: 'gnome' }), h = A.newGame({ cls: 'warden', people: 'human' });
  near(A.heroStats(g).critMult, C.critMult + C.gnomeCritMult, 1e-9);
  near(A.actionTime(g, 'smithing', 1), C.craftTime / (1 + C.gnomeCraft), 1e-9);
  near(A.actionTime(g, 'mining', 1), C.gatherTime, 1e-9);
  var hf = A.newGame({ cls: 'warden', people: 'halfling' });
  near(A.heroStats(hf).crit - A.heroStats(h).crit, C.halflingCrit, 1e-9);
  hf.hero.hp = 1; assert.ok(A.useItem(hf, 'food1').ok); near(hf.hero.hp, 1 + D.FOODS.food1.heal * (1 + C.halflingHeal), 1e-6);
  function burnt(p) { var K = A.newGame({ cls: 'pyro', people: p, seed: 3 }); K.bag = { fish1: 600 }; A.setTask(K, { type: 'craft', recipe: 'food1' }); run(K, 3000); return (K.bag.burnt || 0) / 600; }
  var bh = burnt('human'), bf = burnt('halfling');
  assert.ok(bf < bh * 0.7 && bf > bh * 0.3, 'burn ' + bf + ' vs ' + bh);
  near(A.heroStats(A.newGame({ cls: 'warden', people: 'woodelf' })).evasion, C.elfEva, 1e-9);
  function doubles(p, node) { var M = A.newGame({ cls: 'warden', people: p, seed: 4 }); A.setTask(M, { type: 'gather', node: node }); var G = run(M, 3000).filter(function (e) { return e.type === 'gather'; }); return G.filter(function (e) { return e.n === 2; }).length / G.length; }
  var d = doubles('woodelf', 'herb1'); assert.ok(d > 0.04 && d < 0.12, 'herb lore ' + d);
  assert.ok(doubles('woodelf', 'fibre1') > 0.04);
  assert.strictEqual(doubles('human', 'herb1'), 0);
  var o = doubles('orc', 'skin1'); assert.ok(o > 0.04 && o < 0.12, 'butcher ' + o);
  near(A.heroStats(A.newGame({ cls: 'warden', people: 'tiefling' })).dmg, D.CLASSES.warden.dmg * (1 + C.tieflingDmg), 1e-9);
  var T = A.newGame({ cls: 'pyro', people: 'tiefling', seed: 5 }); T.bag = { herb1: 1000 };
  A.setTask(T, { type: 'craft', recipe: 'pot1' });
  var B = run(T, 3000).filter(function (e) { return e.type === 'craft'; }), two = B.filter(function (e) { return e.n === 2; }).length / B.length;
  assert.ok(two > 0.05 && two < 0.16, 'brewer ' + two);
  assert.strictEqual(T.bag.pot1, B.length + B.filter(function (e) { return e.n === 2; }).length);
  var Db = hero('warden', 'dragonborn', 5, 6); fightTask(Db, { foeLvl: 5, elite: 'never' });
  fights(run(Db, 200)).forEach(function (F) {
    var i = F.findIndex(function (e) { return e.type === 'special' && e.name === 'Dragon Breath'; });
    assert.ok(i >= 0, 'breath each fight');
    assert.ok(F.filter(function (e) { return e.hand === 'breath'; }).every(function (e) { return e.type !== 'miss'; }));
  });
  var Sm = A.newGame({ cls: 'warden', people: 'dragonborn', seed: 7 }); Sm.bag = { ore1: 2000 };
  A.setTask(Sm, { type: 'craft', recipe: 'bar1' });
  var Bc = run(Sm, 3000).filter(function (e) { return e.type === 'craft'; }), kept = Bc.filter(function (e) { return e.kept; }).length;
  assert.ok(kept / Bc.length > 0.04 && kept / Bc.length < 0.13, 'forgeheart ' + kept / Bc.length);
  assert.strictEqual(Sm.bag.ore1, 2000 - 2 * (Bc.length - kept));
});

test('gathering trades: woodcutting, herbalism, skinning with their tools; mining finds gems', function () {
  var S = A.newGame({ cls: 'warden', people: 'human', seed: 8 });
  [['log1', 'woodcutting', 'axe'], ['herb1', 'herbalism', 'sickle'], ['fibre1', 'herbalism', 'sickle'], ['skin1', 'skinning', 'knife']].forEach(function (x) {
    assert.strictEqual(D.TRADES[x[1]].tool, x[2]);
    A.setTask(S, { type: 'gather', node: x[0], count: 5 });
    run(S, 16);
    assert.strictEqual(S.bag[x[0]], 5, x[0]);
    assert.ok(S.trades[x[1]].xp > 0 || S.trades[x[1]].lvl > 1);
  });
  S.tools.axe = 4; near(A.actionTime(S, 'woodcutting', 1), C.gatherTime * Math.pow(C.toolMult, 3), 1e-9);
  A.setTask(S, { type: 'gather', node: 'ore1' });
  var G = run(S, 6000).filter(function (e) { return e.type === 'gather'; });
  var gems = G.filter(function (e) { return e.gem === 'gem1'; }).length / G.length;
  assert.ok(gems > 0.03 && gems < 0.08, 'gems ' + gems);
  assert.strictEqual(S.bag.gem1, G.filter(function (e) { return e.gem; }).length);
});

test('crafting trades: woodworking, leatherworking, tailoring, alchemy, cooking dishes, jewelcrafting, enchanting; crafted gear has the recipe level as item level', function () {
  var S = A.newGame({ cls: 'stalker', people: 'human', seed: 9 }); S.settings.autoEquip = false;
  D.TRADE_IDS.forEach(function (t) { S.trades[t].lvl = 30; });
  S.hero.lvl = 30;
  S.bag = { log1: 4, skin1: 2, fibre1: 2, herb1: 6, fish1: 1, plank1: 5, bar1: 4, leather1: 5, cloth1: 6, gem1: 3, ess1: 2, hide: 3, fang: 3, trinket: 2, tallow: 2 };
  function craft(id, n) { var r = A.setTask(S, { type: 'craft', recipe: id, count: n || 1 }); assert.ok(r.ok, id + ' ' + r.why); return run(S, 10 * (n || 1)).filter(function (e) { return e.type === 'craft'; }); }
  craft('plank1', 2); assert.strictEqual(S.bag.plank1, 7);
  var bow = craft('bow1')[0]; assert.strictEqual(bow.item.base, 'bow'); assert.strictEqual(bow.item.ilvl, D.RECIPES.bow1.lvl);
  craft('harpoon1'); craft('leather1'); assert.strictEqual(S.bag.leather1, 6);
  var j = craft('jerkin1')[0]; assert.strictEqual(S.items.find(function (it) { return it.id === j.item.id; }).fam, 'hide');
  craft('quiver1'); craft('cloth1'); var rb = craft('robe1')[0]; assert.strictEqual(rb.item.base, 'robe');
  craft('pot1'); assert.strictEqual(S.bag.pot1, 1);
  var el = D.RECIPES.might1; craft('might1'); assert.ok(S.bag.might1 >= 1); assert.ok(Object.keys(el.ins).some(function (k) { return D.MATS[k].goods; }), 'elixirs need a zone good');
  craft('dish1'); assert.ok(S.bag.dish1 === 1 || S.bag.burnt === 1); assert.ok(D.FOODS.dish1.heal > D.FOODS.food1.heal);
  var rg = craft('ring1')[0]; assert.strictEqual(rg.item.slot, 'ring');
  var p0 = A.heroStats(S).power;
  craft('ench_weapon_1');
  assert.deepStrictEqual(S.ench.weapon, { tier: 1, stat: 'power' });
  near(A.heroStats(S).power - p0, D.enchValue('weapon', 1), 1e-9);
  assert.ok(D.enchValue('weapon', 12) > D.enchValue('weapon', 1) * 10);
  assert.ok(D.TRADE_IDS.every(function (t) { return D.TRADES[t].kind === 'gather' || Object.keys(D.RECIPES).some(function (r) { return D.RECIPES[r].trade === t; }); }));
});

test('trade caps: a trade stops at hero level + 15 (below hero level 10), then + 30; the bar stays full until the hero catches up', function () {
  var S = A.newGame({ cls: 'warden', seed: 10 });
  assert.strictEqual(A.tradeCap(S), 16);
  S.hero.lvl = 9; assert.strictEqual(A.tradeCap(S), 24);
  S.hero.lvl = 10; assert.strictEqual(A.tradeCap(S), 40);
  S.hero.lvl = 80; assert.strictEqual(A.tradeCap(S), 100);
  S.hero.lvl = 1;
  S.trades.mining.lvl = 16; S.trades.mining.xp = 0;
  A.setTask(S, { type: 'gather', node: 'ore4' });
  run(S, 3600);
  assert.strictEqual(S.trades.mining.lvl, 16);
  assert.strictEqual(S.trades.mining.xp, A.xpToNext(16));
  S.hero.lvl = 2; run(S, 3);
  assert.strictEqual(S.trades.mining.lvl, 17);
});

test('hero and trades help each other: +0.05% hero XP per trade level, +0.5% trade speed per hero level past 20', function () {
  var S = hero('warden', 'human', 3, 11);
  assert.strictEqual(A.xpBonus(S), 1);
  S.trades.mining.lvl = 41; S.trades.cooking.lvl = 21;
  near(A.xpBonus(S), 1 + C.tradeXpBonus * 60, 1e-12);
  fightTask(S, { foeLvl: 3, elite: 'never' });
  var x = run(S, 60).find(function (e) { return e.type === 'xp'; });
  assert.strictEqual(x.amount, Math.round(A.foeXp(3) * A.xpBonus(S)));
  var T = A.newGame({ cls: 'warden' }); T.hero.lvl = 60;
  near(A.actionTime(T, 'mining', 1), C.gatherTime / (1 + 40 * C.heroTradeSpeed), 1e-9);
});

test('potions: drunk below 45% health, 12 s apart, apart from food; consumed offline too', function () {
  var S = hero('purse', 'human', 10, 12); S.bag = { pot1: 40 };
  fightTask(S, { elite: 'only' });
  var E = run(S, 600);
  var dr = E.filter(function (e) { return e.type === 'drink'; });
  assert.ok(dr.length > 3);
  assert.strictEqual(S.stats.potions, 40 - (S.bag.pot1 || 0));
  dr.forEach(function (e) { assert.ok(e.heroHp - e.amount < C.potBelow * A.heroStats(S).maxHp + 1); });
  fights(E).forEach(function (F) {
    var d = F.filter(function (e) { return e.type === 'drink'; });
    for (var i = 1; i < d.length; i++) assert.ok(d[i].t - d[i - 1].t >= C.potCd - 1e-6);
  });
  assert.ok(!E.some(function (e) { return e.type === 'eat'; }), 'no food carried');
  var T = hero('purse', 'human', 10, 13); T.bag = { food1: 300, pot1: 300 };
  fightTask(T, { elite: 'only' });
  var sum = A.offline(T, 2 * 3600);
  assert.ok(sum.potions.pot1 > 10, 'offline potions ' + JSON.stringify(sum.potions));
  assert.strictEqual(T.bag.pot1, 300 - sum.potions.pot1);
});

test('elixirs: a timed buff (hero.buffs) that ends after an hour, honoured offline; useItem checks', function () {
  var S = hero('warden', 'human', 10, 14); S.bag.might1 = 2; S.bag.might3 = 1; S.bag.swift1 = 1;
  var d0 = A.heroStats(S).dmg, h0 = A.heroStats(S).haste;
  var r = A.useItem(S, 'might1');
  assert.ok(r.ok); near(A.heroStats(S).dmg, d0 * (1 + D.ELIXIRS.might1.v), 1e-9);
  assert.strictEqual(S.hero.buffs.might.until, S.clock + C.elixirTime);
  assert.ok(A.useItem(S, 'swift1').ok); near(A.heroStats(S).haste, h0 + D.ELIXIRS.swift1.v, 1e-9);
  assert.ok(A.useItem(S, 'might3').ok, 'a stronger one replaces it');
  assert.strictEqual(A.useItem(S, 'might1').why, 'stronger active');
  assert.strictEqual(A.useItem(S, 'nothing').why, 'none');
  var low = A.newGame({}); low.bag.might5 = 1; assert.strictEqual(A.useItem(low, 'might5').why, 'level');
  var E = run(S, C.elixirTime + 1);
  assert.ok(E.some(function (e) { return e.type === 'buffEnd' && e.kind === 'might'; }));
  near(A.heroStats(S).dmg, d0, 1e-9);
  // offline: an elixir drunk before a 3 h absence lasts its hour only
  var T = hero('warden', 'human', 10, 15); T.bag.might1 = 1; T.settings.autoEquip = false; fightTask(T, { elite: 'never' });
  var U = A.clone(T);
  A.useItem(T, 'might1');
  var a = A.offline(T, 3 * 3600), b = A.offline(U, 3 * 3600);
  assert.deepStrictEqual(T.hero.buffs, {});
  assert.ok(a.kills > b.kills && a.kills < b.kills * 1.06, 'buffed ' + a.kills + ' vs ' + b.kills);
});

test('rare beasts: about 1 spawn in 200 once the hero is near their level; titled, stronger, big rewards, counted in stats', function () {
  var S = hero('warden', 'human', 9, 16), task = { zone: 'bramblewood', elite: 'never' }, n = 0;
  for (var i = 0; i < 40000; i++) if (I.pickFoe(S, task).kind === 'rare') n++;
  assert.ok(n / 40000 > C.rareChance * 0.7 && n / 40000 < C.rareChance * 1.3, 'rare rate ' + n / 40000);
  var L1 = hero('warden', 'human', 1, 17), m = 0;
  for (var j = 0; j < 5000; j++) if (I.pickFoe(L1, task).kind === 'rare') m++;
  assert.strictEqual(m, 0, 'not for a level-1 hero');
  withConst({ rareChance: 1 }, function () {
    var T = hero('warden', 'human', 10, 18); fightTask(T, { elite: 'never' });
    var E = run(T, 200);
    var sp = E.find(function (e) { return e.type === 'spawn'; });
    assert.ok(sp.foe.rare && sp.foe.title === 'Mother Ashpelt' && sp.foe.name === 'panther');
    assert.strictEqual(sp.foe.maxHp, A.foeStats({ lvl: 9, sizeK: 1 }, false, true).maxHp);
    var lt = E.find(function (e) { return e.type === 'loot' && e.rare; });
    assert.ok(lt && lt.item && lt.item.rar >= 2, 'rare gear');
    assert.ok(T.stats.rares >= 1 && T.stats.rareKills.bramblewood_rare1 === T.stats.rares);
  });
});

test('collectibles: rare drops go to state.collection (count, first time flagged); offline rolls them kill by kill', function () {
  withConst({ mountChance: 1 }, function () {
    var S = hero('warden', 'human', 5, 19); fightTask(S, { foeLvl: 5, elite: 'never' });
    var E = run(S, 120), co = E.filter(function (e) { return e.type === 'collect'; });
    assert.ok(co.length >= 2);
    assert.ok(co[0].first && !co[1].first && co[0].key === 'bramblewood_mount');
    assert.strictEqual(S.collection.bramblewood_mount.n, co.length);
    assert.strictEqual(S.stats.collected, 1);
    var T = hero('warden', 'human', 5, 20); fightTask(T, { foeLvl: 5, elite: 'never' });
    var sum = A.offline(T, 2 * 3600);
    assert.ok(T.collection.bramblewood_mount.n >= sum.kills - 1 - sum.elites, 'offline ' + T.collection.bramblewood_mount.n + ' of ' + sum.kills);
    assert.ok(sum.collected.length > 0);
  });
  assert.ok(Object.keys(D.COLLECTIBLES).length >= 3 * 18);
});

test('foeDrops: exact tables (chances sum right, per foe, elite and rare kinds) and live drops follow them', function () {
  D.ZONES.forEach(function (Z) {
    Z.foes.concat([Z.elite], Z.rares).forEach(function (f) {
      var T = A.foeDrops(Z.id, f);
      near(T.gear.rarity.reduce(function (a, b) { return a + b; }, 0), 1, 1e-9);
      var ss = 0; for (var s in T.gear.slots) ss += T.gear.slots[s]; near(ss, 1, 1e-9);
      assert.ok(T.coins[1] >= T.coins[0] && T.coins[0] > 0);
      if (T.kind === 'normal') near(T.goods.reduce(function (a, g) { return a + g.chance; }, 0), C.goodsChance, 1e-9);
      else assert.ok(T.goods.every(function (g) { return g.chance === 1; }));
      assert.ok(T.collectibles.length >= 1 && T.collectibles.every(function (c) { return D.COLLECTIBLES[c.key] && c.chance > 0 && c.chance <= 1; }));
      assert.strictEqual(T.gear.ilvl, Math.min(100, f.lvl));
      assert.ok(D.MATS[T.ess.key]);
    });
    assert.strictEqual(A.foeDrops(Z, Z.elite).kind, 'elite'); assert.strictEqual(A.foeDrops(Z, Z.rares[0]).kind, 'rare');
    assert.ok(A.foeDrops(Z, Z.foes[0]).collectibles[0].chance < 1e-5, 'the mount is very rare');
  });
  // different foes of a zone favour different goods
  var Z0 = D.ZONES[0];
  assert.notDeepStrictEqual(A.foeDrops(Z0, Z0.foes[0]).goods.map(function (g) { return g.chance; }), A.foeDrops(Z0, Z0.foes[1]).goods.map(function (g) { return g.chance; }));
  // live: goods, essences and gear at the table's rates; drops at the foe's level
  var S = hero('warden', 'human', 15, 21); fightTask(S, { foeLvl: 15, elite: 'never' }); S.settings.autoEquip = false;
  var L = run(S, 4 * 3600).filter(function (e) { return e.type === 'loot'; }), T0 = A.foeDrops('fen', { name: 'shambling mound', lvl: 15 });
  var g = L.filter(function (e) { return e.goodsList.length; }).length / L.length, es = L.filter(function (e) { return e.ess; }).length / L.length;
  assert.ok(Math.abs(g - C.goodsChance) < 0.07, 'goods ' + g);
  assert.ok(es > T0.ess.chance * 0.5 && es < T0.ess.chance * 1.6, 'essence ' + es);
  assert.ok(L.filter(function (e) { return e.item; }).every(function (e) { return e.item.ilvl === 15; }));
});

test('gear: item level sets the numbers (v1 values to 20, rising to 100), rings fill ring1 then ring2 then replace the weaker, amulet in neck', function () {
  var S = A.newGame({ cls: 'warden', seed: 22 }); S.hero.lvl = 50; S.settings.autoEquip = false;
  var h3 = A.makeItem(S, 'helm', 3, 0);
  near(A.itemStats(h3).armour, D.GEAR.armour[2] * D.GEAR.armShare.head, 1e-9);
  var hi = A.makeItem(S, 'helm', 8, 0, 55), lo = A.makeItem(S, 'helm', 8, 0, 50);
  assert.ok(A.itemStats(hi).armour > A.itemStats(lo).armour);
  near(A.itemStats(A.makeItem(S, 'sword', 12, 0, 100)).dmax / A.itemStats(A.makeItem(S, 'sword', 5, 0, 20)).dmax, D.gearAt('wDps', 100) / D.gearAt('wDps', 20), 1e-9);
  assert.ok(A.itemStats(lo, 'metal').armour > A.itemStats(lo).armour, 'own family');
  var r1 = A.makeItem(S, 'ring', 8, 0), r2 = A.makeItem(S, 'ring', 8, 2), r3 = A.makeItem(S, 'ring', 8, 4), am = A.makeItem(S, 'amulet', 8, 1);
  S.items.push(r1, r2, r3, am);
  var p0 = A.heroStats(S).power;
  assert.strictEqual(A.equip(S, r1.id).slot, 'ring1');
  assert.strictEqual(A.equip(S, r2.id).slot, 'ring2');
  assert.strictEqual(A.equip(S, r3.id).slot, 'ring1', 'replaces the weaker ring');
  assert.strictEqual(A.equip(S, am.id).slot, 'neck');
  assert.ok(A.heroStats(S).power > p0 && A.heroStats(S).maxHp > 0);
  assert.ok(A.unequip(S, 'ring').ok); assert.strictEqual(S.gear.ring1, null);
  assert.strictEqual(A.unequip(S, 'ring').ok, true); assert.strictEqual(S.gear.ring2, null);
  var it = A.rollGear(S, D.ZONES[8], 'elite', 55); assert.strictEqual(it.ilvl, 55); assert.strictEqual(it.tier, D.tierFor(55));
  assert.ok(A.itemScore(A.makeItem(S, 'robe', 8, 0), S) < A.itemScore(A.makeItem(S, 'hauberk', 8, 0), S));
  // salvage gives the family's material and essences
  var rb = A.makeItem(S, 'robe', 2, 2); S.items.push(rb);
  var sv = A.salvage(S, rb.id); assert.strictEqual(sv.key, 'cloth2'); assert.strictEqual(sv.ess, D.SALVAGE_ESS[2]); assert.strictEqual(S.bag.ess2, D.SALVAGE_ESS[2]);
});

test('save migration v1 -> v2: v1 ids keep working, items keep their stats, new fields filled, hero XP trimmed, game runs on', function () {
  // a v1 save as the core slice wrote it
  var v1 = {
    v: 1, seed: 7, rng: 12345, nextId: 20, clock: 5000, name: 'Old', people: 'dwarf', cls: 'stalker',
    hero: { lvl: 20, xp: 0, hp: 200, mana: 0 },
    gear: { weapon: { id: 1, base: 'bow', slot: 'weapon', tier: 5, rar: 2, name: 'Dragonglass-tipped Bow', aff: [['crit', 0.04]] },
      offhand: { id: 2, base: 'quiver', slot: 'offhand', tier: 4, rar: 1, name: 'Moonsilver-banded Quiver', aff: [] },
      head: { id: 3, base: 'helm', slot: 'head', tier: 3, rar: 0, name: 'Blacksteel Helm', aff: [] }, chest: null, legs: null, hands: null, feet: null },
    items: [{ id: 4, base: 'sword', slot: 'weapon', tier: 2, rar: 1, name: 'Iron Sword', aff: [] }],
    bag: { ore3: 5, food4: 12, hide: 3 }, coins: 999,
    trades: { mining: { lvl: 18, xp: 10 }, fishing: { lvl: 9, xp: 0 }, smithing: { lvl: 20, xp: 0 }, cooking: { lvl: 12, xp: 5 } },
    tools: { pick: 4, harpoon: 2 },
    tasks: [{ type: 'fight', zone: 'delvings', foeLvl: 8, elite: 'auto', count: null, done: 3 }, { type: 'gather', node: 'ore3', count: 10, done: 0 }],
    act: { phase: 'idle', left: -1, tm: {}, foe: null, f: null },
    stats: { kills: 900, elites: 4, defeats: 2, streak: 3, bestStreak: 50, xp: 99999, coins: 5000, foodEaten: 30, gathered: 100, crafted: 50, fightTime: 9000, got: { ore1: 10 }, made: { bar1: 5 } },
    settings: { autoEquip: true }, guide: { step: 8, hidden: true }, log: [{ t: 1, msg: 'hi' }]
  };
  var oldHelm = D.GEAR.armour[2] * D.GEAR.armShare.head;
  var S = A.deserialize(JSON.stringify({ format: 'depthcrawl-afk', v: 1, state: v1 }));
  assert.strictEqual(S.v, C.saveVersion); assert.strictEqual(S.migratedFrom, 1);
  assert.strictEqual(S.gear.ring1, null); assert.strictEqual(S.gear.neck, null);
  assert.strictEqual(S.tools.axe, 1); assert.strictEqual(S.tools.pick, 4);
  assert.deepStrictEqual(S.trades.alchemy, { lvl: 1, xp: 0 }); assert.strictEqual(S.trades.smithing.lvl, 20);
  assert.strictEqual(S.gear.head.ilvl, 10); assert.strictEqual(S.gear.head.fam, 'metal');
  near(A.itemStats(S.gear.head).armour, oldHelm, 1e-9);
  assert.strictEqual(S.items[0].ilvl, 5);
  assert.deepStrictEqual(S.pet, { fam: 'wolf', tamed: [] });
  assert.strictEqual(S.faction, 'hearth');
  assert.deepStrictEqual(S.hero.buffs, {}); assert.deepStrictEqual(S.ench, {}); assert.deepStrictEqual(S.collection, {});
  assert.strictEqual(S.stats.rares, 0); assert.strictEqual(S.stats.kills, 900);
  assert.strictEqual(S.hero.lvl, 20); assert.ok(S.hero.xp < A.xpToNext(20));
  assert.strictEqual(S.tasks.length, 2); assert.strictEqual(S.tasks[0].zone, 'delvings');
  assert.strictEqual(S.guide.step, 8); assert.strictEqual(S.coins, 999); assert.strictEqual(S.act.left, Infinity);
  // every v1 zone, node, recipe and item base still resolves
  D.V1.zones.forEach(function (z) { assert.ok(A.zoneById(z)); });
  for (var t = 1; t <= 5; t++) ['ore', 'fish'].forEach(function (k) { assert.ok(D.NODES[k + t]); });
  for (var t2 = 1; t2 <= 5; t2++) ['bar', 'food', 'pick', 'harpoon', 'sword', 'dagger', 'staff', 'bow', 'shield', 'dirk', 'censer', 'quiver', 'helm', 'hauberk', 'greaves', 'gloves', 'boots'].forEach(function (k) { assert.ok(D.RECIPES[k + t2], k + t2); });
  // it plays on: the old fight task, then a round trip as v2
  var E = run(S, 600);
  assert.ok(E.some(function (e) { return e.type === 'foeDeath'; }));
  var T = A.deserialize(A.serialize(S));
  assert.deepStrictEqual(JSON.parse(A.serialize(T)), JSON.parse(A.serialize(S)));
  // garbage still throws; an unknown class throws
  var bad = JSON.parse(JSON.stringify(v1)); bad.cls = 'paladin';
  assert.throws(function () { A.deserialize(JSON.stringify({ format: 'depthcrawl-afk', v: 1, state: bad })); });
});

test('offline with the new systems: the new classes (pet, spirit, heals, wards, rage) agree with live play within 10%', function () {
  [['hex', 'tiefling', 25], ['lantern', 'dwarf', 40], ['vow', 'human', 55], ['reaver', 'orc', 70], ['stalker', 'woodelf', 90]].forEach(function (c) {
    var live = { kills: 0, xp: 0, coins: 0 }, off = { kills: 0, xp: 0, coins: 0 };
    [81, 82].forEach(function (seed) {
      var L = hero(c[0], c[1], c[2], seed); L.settings.autoEquip = false; L.bag['pot' + D.tierFor(c[2])] = 500;
      var O = A.clone(L);
      fightTask(L); fightTask(O);
      var l = A.newSummary(L, 0, 0); A.absorb(l, run(L, 2 * 3600), L);
      var o = A.offline(O, 2 * 3600);
      for (var k in live) { live[k] += l[k]; off[k] += o[k]; }
      near(O.clock, L.clock, 1e-3);
    });
    for (var k in live) {
      var r = off[k] / live[k];
      assert.ok(r > 0.90 && r < 1.10, c.join(' ') + ' ' + k + ' live ' + live[k] + ' offline ' + off[k]);
    }
  });
});

test('offline: rare beasts are rolled kill by kill and paid out (xp, coins, gear, trophy chance)', function () {
  withConst({ rareChance: 0.1 }, function () {
    var S = hero('warden', 'human', 10, 23); fightTask(S, { elite: 'never' }); S.settings.autoEquip = false;
    var sum = A.offline(S, 2 * 3600);
    assert.ok(sum.rares > 10, 'rares ' + sum.rares);
    assert.strictEqual(S.stats.rares, sum.rares);
    assert.ok(sum.items.filter(function (it) { return it.rar >= 2; }).length >= sum.rares * 0.9);
  });
});
