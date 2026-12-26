/* Depthcrawl AFK - rules tests.   node --test afk/test/rules.test.js   (or: node afk/test/rules.test.js) */
'use strict';
var test = require('node:test');
var assert = require('node:assert');
var path = require('path');
var D = require(path.join(__dirname, '../src/data.js'));
var A = require(path.join(__dirname, '../src/rules.js'));
var C = D.CONST, I = A._internal;

function hero(cls, L, seed) {
  var S = A.newGame({ cls: cls, seed: seed == null ? 1 : seed });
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
test('hero stats: base and class kits (with what came from their people)', function () {
  function bare(cls) { var S = A.newGame({ cls: cls }); S.gear.weapon = null; return A.heroStats(S); }
  var pow = C.heroPowBase + C.heroPowPerLvl, st = bare('warden');
  assert.strictEqual(st.maxHp, Math.round((50 + 14) * 1.2 * 1.04));
  near(st.power, pow * 1.04, 1e-9); near(st.taken, 0.88, 1e-9); near(st.block, 0, 1e-9);
  st = bare('vow');
  assert.strictEqual(st.maxHp, Math.round(64 * D.CLASSES.vow.hp)); near(st.power, pow, 1e-9);
  near(st.block, 0.05, 1e-9);          // without a shield
  st = bare('pyro');
  assert.strictEqual(st.maxHp, Math.round(64 * 0.9)); assert.strictEqual(st.maxMana, 40 + 6);
  near(st.critMult, C.critMult + C.gnomeCritMult, 1e-9);
  st = bare('purse');
  near(st.crit, 0.05 + 0.12 + 0.03, 1e-9); near(st.healMul, 1.25, 1e-9);
  st = A.heroStats(A.newGame({ cls: 'stalker' }));
  near(st.haste, 0.10, 1e-9); near(st.evasion, 0.06 + 0.05, 1e-9);
  near(st.interval, 2.6 / 1.1, 1e-9);
  near(bare('hex').dmg, D.CLASSES.hex.dmg * 1.04, 1e-9);
  // gear adds: a shield gives block and armour
  var g = hero('warden', 3);
  st = A.heroStats(g);
  assert.ok(st.armour > 0); near(st.block, D.GEAR.shieldBlock, 1e-9);
});

// ---------------------------------------------------------------- determinism and saves
test('determinism: same seed, same events; other seed differs', function () {
  function go(seed) { var S = hero('purse', 3, seed); fightTask(S); return JSON.stringify(run(S, 900)); }
  assert.strictEqual(go(42), go(42));
  assert.notStrictEqual(go(42), go(43));
});
test('save round trip: serialize/deserialize keeps the game identical', function () {
  var S = hero('pyro', 7, 5);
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
  var S = hero('warden', 3, 9); fightTask(S, { foeLvl: 3, elite: 'never' });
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
  var S = hero('purse', 1, 3); S.bag = {};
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
  var S = hero('purse', 10, 4); S.bag = { food1: 50 };
  fightTask(S, { elite: 'only' });       // the zone's elite at its top level
  var E = run(S, 400);
  var eats = E.filter(function (e) { return e.type === 'eat'; });
  assert.ok(eats.length > 0);
  assert.ok(S.bag.food1 < 50);
  assert.strictEqual(S.stats.foodEaten, 50 - (S.bag.food1 || 0));
});

// ---------------------------------------------------------------- class perks
test('Shieldwarden: every 4th swing is a Shield Slam that delays the foe swing by 0.6 s', function () {
  var S = hero('warden', 8, 2); fightTask(S, { foeLvl: 8, elite: 'never' });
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
  var S = hero('purse', 4, 6); fightTask(S, { foeLvl: 4, elite: 'never' }); S.settings.autoEquip = false;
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
  var S = hero('pyro', 8, 7); fightTask(S, { foeLvl: 8, elite: 'never' });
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
  var T = hero('pyro', 8, 7); fightTask(T, { foeLvl: 8, elite: 'never' });
  var saved = C.castCost; C.castCost = 1e9;
  T.hero.mana = 0;
  var E2 = run(T, 25);
  C.castCost = saved;
  assert.ok(E2.some(function (e) { return e.type === 'swing' && e.weak; }));
  assert.ok(!E2.some(function (e) { return e.type === 'cast'; }));
});
test('Stalker: 2 free shots while the foe closes, Aimed Shot every 4th shot never misses', function () {
  var S = hero('stalker', 3, 8); fightTask(S, { foeLvl: 3, elite: 'never' });
  var E = run(S, 5);
  var eng = E.find(function (e) { return e.type === 'engage'; });
  var free = E.filter(function (e) { return e.type === 'swing' && e.free && e.t < eng.t; });
  assert.ok(!E.some(function (e) { return e.type === 'swing' && e.hand === 'pet' && e.t < eng.t; }), 'the companion waits for the engage');
  assert.strictEqual(free.length, 2);
  // low hit chance: a level-1 stalker against a level-5 foe; aimed shots still land
  var T = hero('stalker', 1, 11); T.bag = { food1: 1000 };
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

// ---------------------------------------------------------------- the rest of the kits
test('Bloodreaver: Last Fury below 30% HP and hearty rest', function () {
  // the same strike with the same RNG hits harder below 30% than Blood Rage alone makes it
  function strike(hpShare) {
    var S = hero('reaver', 10, 21); fightTask(S, { foeLvl: 10, elite: 'never' });
    run(S, 0.01); I.engage(S, []);
    S.hero.hp = A.heroStats(S).maxHp * hpShare;
    var E = []; I.heroAttack(S, E, false);
    var h = E.find(function (e) { return e.type === 'hit' || e.type === 'crit'; });
    return h ? h.amount : 0;
  }
  var lo = strike(0.299), hi = strike(0.301);
  assert.ok(lo > hi * 1.05, 'fury ' + lo + ' vs ' + hi);
  // hearty: 40% of max back over the rest instead of 25%
  // measure the rate directly on the act
  var S = hero('reaver', 5, 2); fightTask(S, { foeLvl: 5, elite: 'never' });
  while (S.act.phase !== 'rest') run(S, 0.5);
  near(S.act.restRate * C.restTime / A.heroStats(S).maxHp, 0.40, 1e-9);
  var H = hero('warden', 5, 2); fightTask(H, { foeLvl: 5, elite: 'never' });
  while (H.act.phase !== 'rest') run(H, 0.5);
  near(H.act.restRate * C.restTime / A.heroStats(H).maxHp, 0.25, 1e-9);
});
test('Vowblade: blocks without a shield, Ore Sense ~8% second ore', function () {
  var S = hero('vow', 6, 3); S.gear.offhand = null; fightTask(S, { foeLvl: 6, elite: 'never' });
  var E = run(S, 1200);
  var taken = E.filter(function (e) { return e.who === 'foe' && (e.type === 'hit' || e.type === 'block'); });
  var blocks = taken.filter(function (e) { return e.type === 'block'; }).length / taken.length;
  assert.ok(blocks > 0.02 && blocks < 0.09, 'block share ' + blocks);
  var M = A.newGame({ cls: 'vow', seed: 4 });
  A.setTask(M, { type: 'gather', node: 'ore1' });
  var G = run(M, 3000).filter(function (e) { return e.type === 'gather'; });
  var bonus = G.filter(function (e) { return e.n === 2; }).length / G.length;
  assert.ok(bonus > 0.04 && bonus < 0.12, 'ore sense ' + bonus);
  var N = A.newGame({ cls: 'warden', seed: 4 });
  A.setTask(N, { type: 'gather', node: 'ore1' });
  assert.ok(!run(N, 600).some(function (e) { return e.type === 'gather' && e.n === 2; }));
});
test('Shieldwarden: the market takes no fee', function () {
  var H = A.newGame({ cls: 'warden' }), W = A.newGame({ cls: 'vow' });
  var it = A.makeItem(H, 'helm', 3, 2);
  assert.strictEqual(A.itemValue(H, it), Math.round(D.GEAR.value[2] * D.RARITIES[2].value * 0.8));   // (a helm: two bars of the mean's 2.5)
  assert.strictEqual(A.marketFee(H), 0); assert.ok(A.marketFee(W) > 0);
  // buying at once and selling at once again never pays, whatever the size
  H.hero.lvl = 40; H.trades.smithing.lvl = 40; H.bag.bar3 = 0; [1, 5, 20, 80].forEach(function (n) { var X = A.clone(H); X.coins = 1e7; var b = A.marketBuy(X, 'bar3', n), s = A.marketSell(X, 'bar3', X.bag.bar3); assert.ok(b.ok && s.ok && s.coins < b.cost, n + ': ' + b.cost + ' -> ' + s.coins); });
});

// ---------------------------------------------------------------- loot and gear
test('loot: coins every kill, gear at about the drop rate, rarity sets affix count', function () {
  var S = hero('warden', 3, 12); fightTask(S, { foeLvl: 3, elite: 'never' }); S.settings.autoEquip = false;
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
  var T = hero('warden', 10, 13); fightTask(T, { elite: 'only' });
  var E2 = run(T, 3600).filter(function (e) { return e.type === 'loot'; });
  assert.ok(E2.length > 10);
  assert.ok(E2.filter(function (e) { return e.item; }).every(function (e) { return e.item.rar >= 1; }));
});
test('gear: equip, unequip, class limits, sell, salvage, equip best', function () {
  var S = A.newGame({ cls: 'stalker', seed: 3 });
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
  var c0 = S.coins; assert.ok(A.salvage(S, sword.id).ok); assert.strictEqual(S.coins, c0); S.bag = {};
  var helm = A.makeItem(S, 'helm', 1, 3); S.items.push(helm);
  var sv = A.salvage(S, helm.id);
  assert.strictEqual(S.bag.bar1, 1); assert.strictEqual(sv.bars, 1);   // (never as much as the two that went in)
  A.equipBest(S);
  assert.strictEqual(S.gear.weapon.base, 'bow');
});
test('a full bag salvages what drops, no coins, nothing over the size', function () {
  var S = A.newGame({ cls: 'warden', seed: 3 }); S.hero.lvl = 40; S.settings.autoEquip = false; A.setTask(S, { type: 'fight', zone: 'bramblewood', elite: 'only' });
  while (S.items.length < A.bagSize(S)) S.items.push(A.makeItem(S, 'dagger', 1, 0));
  var L = run(S, 3000).filter(function (e) { return e.type === 'loot' && e.item; }); assert.ok(L.length > 3, 'drops ' + L.length);
  L.forEach(function (e) { assert.strictEqual(e.item.to, 'salvaged'); assert.ok(e.item.salvaged.n > 0 && S.bag[e.item.salvaged.key] >= e.item.salvaged.n); });
  assert.strictEqual(S.items.length, A.bagSize(S));
});

// ---------------------------------------------------------------- trades
test('trades: action time, tool tiers, level gates, xp and levels', function () {
  var S = A.newGame({ cls: 'warden', seed: 1 });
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
  var S = A.newGame({ cls: 'warden', seed: 2 });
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
  var K = A.newGame({ cls: 'pyro', seed: 3 });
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
  var S = hero('warden', 2, 5);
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
  [['warden', 3], ['purse', 1], ['pyro', 12], ['stalker', 18], ['warden', 7]].forEach(function (c) {
    var live = { kills: 0, xp: 0, coins: 0 }, off = { kills: 0, xp: 0, coins: 0 };
    [77, 78].forEach(function (seed) {
      // auto-wear off: drops now follow the foe's level, and one lucky weapon would swamp the rate comparison
      var L = hero(c[0], c[1], seed); L.settings.autoEquip = false;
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
  var S = hero('purse', 10, 31); fightTask(S);
  var T = A.clone(S);
  var a = A.offline(S, 20 * 3600), b = A.offline(T, 20 * 3600);
  assert.strictEqual(a.seconds, 12 * 3600); assert.ok(a.capped);
  assert.deepStrictEqual(a, b);
  assert.ok(a.lvlTo > a.lvlFrom);
  assert.ok(a.items.length > 5);
  assert.ok(a.kills > 500);
});
test('offline: a hero who can not win without food stops when it runs out, and the next task runs', function () {
  var S = hero('purse', 10, 8); S.bag = { food1: 6 };
  fightTask(S, { elite: 'only' });
  A.queueTask(S, { type: 'gather', node: 'ore1' });
  var sum = A.offline(S, 3 * 3600);
  assert.strictEqual(sum.stoppedBy, 'food');
  assert.ok(!S.bag.food1);
  assert.strictEqual(sum.food.food1, 6);
  assert.ok(sum.gathered.ore1 > 100, 'next task ran');
});
test('offline: a hero whose food runs out fights on without it, as in live play (not idle all night)', function () {
  // (several seeds, worn gear fixed: one run's drops move the kills by a third)
  function run(food, live, seed) {
    var S = hero('purse', 9, seed); S.settings.autoEquip = false; S.bag = food ? { food2: food } : {}; fightTask(S, {});
    if (live) { A.step(S, 4 * 3600); return { kills: S.stats.kills }; }
    return A.offline(S, 4 * 3600);
  }
  function sum(food, live) { var o = { kills: 0, idle: 0, foodOut: 0, stoppedBy: null }; for (var s = 5; s < 11; s++) { var r = run(food, live, s); o.kills += r.kills; o.idle += r.idle || 0; o.foodOut += r.foodOut ? 1 : 0; o.stoppedBy = o.stoppedBy || r.stoppedBy; } return o; }
  var a = sum(3), none = sum(0), l = sum(3, true);
  assert.ok(a.foodOut >= 4 && !none.foodOut, 'the summary says the food ran out');
  assert.strictEqual(a.idle, 0); assert.strictEqual(a.stoppedBy, null);
  assert.ok(a.kills > none.kills * 0.85, 'three meals are no worse than none: ' + a.kills + ' against ' + none.kills);
  assert.ok(Math.abs(a.kills / l.kills - 1) < 0.15, 'as many as live: ' + a.kills + ' against ' + l.kills);
});
test('offline: gathering and crafting are exact; crafting stops when materials run out', function () {
  var S = A.newGame({ cls: 'warden', seed: 3 });
  A.setTask(S, { type: 'gather', node: 'ore1' });
  var sum = A.offline(S, 3600);
  var L = A.newGame({ cls: 'warden', seed: 3 });
  A.setTask(L, { type: 'gather', node: 'ore1' }); run(L, 3600);
  assert.strictEqual(S.bag.ore1, L.bag.ore1);
  assert.strictEqual(sum.gathered.ore1, L.bag.ore1);
  var K = A.newGame({ cls: 'warden', seed: 3 }); K.bag = { ore1: 20 };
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
  var S = hero('pyro', 5, 1);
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
  var S = ctx.window.AFK.newGame({ cls: 'stalker', seed: 9 });
  ctx.window.AFK.setTask(S, { type: 'fight', zone: 'bramblewood' });
  assert.ok(ctx.window.AFK.step(S, 30).length > 10);
});
test('offline: a stretch shorter than the sample (a short absence, the tail of a long one) is played out, never ends the task', function () {
  // (found by the browser test: 2 h and a few seconds ended a winning fight task as 'defeats' on its last 5 s chunk)
  [5, 40, 7205, 2 * C.offlineChunk + 30].forEach(function (secs) {
    var S = hero('warden', 3, 7);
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
  var S = A.newGame({ cls: 'warden', seed: 3 });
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
function engaged(cls, L, seed, extra) {
  var S = hero(cls, L, seed); fightTask(S, Object.assign({ foeLvl: L, elite: 'never' }, extra || {}));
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

test('data: 8 classes in 2 factions of 4, one people each, 13 trades, 12 tiers, 10 gear slots, class gear and families', function () {
  assert.strictEqual(D.CLASS_IDS.length, 8); assert.strictEqual(D.PEOPLE_IDS.length, 8); assert.strictEqual(D.TRADE_IDS.length, 13);
  assert.strictEqual(D.TIERS.length, 12); assert.strictEqual(D.SLOTS.length, 10);
  D.FACTION_IDS.forEach(function (f) {
    assert.strictEqual(D.FACTIONS[f].classes.length, 4);
    D.FACTIONS[f].classes.forEach(function (c) { assert.strictEqual(D.PEOPLES[D.CLASSES[c].people].faction, f); });
  });
  var looks = {};
  D.CLASS_IDS.forEach(function (c) {
    var K = D.CLASSES[c];
    assert.ok(K.name && K.role && K.line && K.perks.length >= 4 && D.PEOPLES[K.people].cls === c, c);
    assert.ok(D.FAMILIES[K.fam], c + ' family'); looks[K.look] = 1;
    var S = A.newGame({ cls: c });
    assert.ok(A.usable(S, A.makeItem(S, K.weapon, 1, 0)), c + ' weapon');
    if (K.offhand) assert.ok(A.usable(S, A.makeItem(S, K.offhand, 1, 0)), c + ' off-hand');
  });
  assert.strictEqual(Object.keys(looks).length, 8, 'one DC3D hero look each');
  D.PEOPLE_IDS.forEach(function (p) { assert.ok(D.PEOPLES[p].race && D.CLASSES[D.PEOPLES[p].cls].people === p, p); });
  assert.strictEqual(D.TRADE_IDS.filter(function (t) { return D.TRADES[t].kind === 'gather'; }).length, 5);
  D.TIERS.forEach(function (T, i) { if (i) assert.ok(T.lvl > D.TIERS[i - 1].lvl); });
  // the v1 tiers are unchanged
  assert.deepStrictEqual(D.TIERS.slice(0, 5).map(function (T) { return T.lvl + T.ore + T.fish; }), ['1CopperMinnow', '5IronTrout', '10BlacksteelPike', '15MoonsilverEel', '20DragonglassDeepfin']);
});

// the one hero of each class
var PAIRS = { warden: 'human', vow: 'dwarf', pyro: 'gnome', purse: 'halfling', stalker: 'woodelf', reaver: 'orc', hex: 'tiefling', lantern: 'dragonborn' };
test('a class is one hero: people and faction follow from it, a people passed in is ignored', function () {
  Object.keys(PAIRS).forEach(function (c, i) {
    var S = A.newGame({ cls: c, people: 'human' });
    assert.strictEqual(S.people, PAIRS[c]); assert.strictEqual(S.faction, i < 4 ? 'hearth' : 'thorn');
  });
});

test('Lanternbearer: Smite every 3rd swing never misses; Mending Light below half health, a quarter of the mana, 8 s apart', function () {
  var S = hero('lantern', 5, 3); fightTask(S, { foeLvl: 9, elite: 'never' }); S.bag = { food1: 500 };
  var E = run(S, 900);
  fights(E).forEach(function (F) {
    F.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; }).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 3 === 0 ? 'Smite' : null); });
  });
  var sm = E.filter(function (e) { return e.who === 'hero' && e.special === 'Smite' && /hit|crit|miss/.test(e.type); });
  assert.ok(sm.length > 20 && sm.every(function (e) { return e.type !== 'miss'; }));
  assert.ok(E.some(function (e) { return e.who === 'hero' && e.type === 'miss' && !e.special; }), 'plain swings can miss');
  var T = engaged('lantern', 20, 4), st = A.heroStats(T);
  T.hero.hp = 0.3 * st.maxHp; T.hero.mana = st.maxMana;
  var E2 = foeLands(T), h = E2.find(function (e) { return e.type === 'heal'; });
  assert.ok(h && h.source === 'Mending Light'); near(h.amount, C.mendHeal * st.maxHp, 1);
  near(T.hero.mana, st.maxMana * (1 - C.mendCost), 1e-6);
  T.hero.hp = 0.3 * A.heroStats(T).maxHp;
  assert.ok(!foeLands(T).some(function (e) { return e.type === 'heal'; }), 'cooldown');
  near(A.heroStats(T).taken, C.lanternTaken, 1e-9);
});

test('Vowblade: Judgement every 5th swing, Vow of Mercy heals 8% of damage dealt, Aegis once a fight soaks 25% of health', function () {
  var S = hero('vow', 20, 5); fightTask(S, { foeLvl: 20, elite: 'never' });
  var E = run(S, 300);
  fights(E).forEach(function (F) {
    F.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; }).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 5 === 0 ? 'Judgement' : null); });
  });
  var T = engaged('vow', 20, 6), st = A.heroStats(T);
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
  var S = A.newGame({ cls: 'reaver', seed: 2 });
  assert.ok(D.BASES[S.gear.weapon.base].twoHand);
  assert.ok(!A.usable(S, A.makeItem(S, 'shield', 1, 0)));
  var R = hero('reaver', 20, 7); fightTask(R, { foeLvl: 20, elite: 'never' });
  var E = run(R, 300);
  fights(E).forEach(function (F) {
    F.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; }).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 3 === 0 ? 'Sundering Blow' : null); });
    assert.ok(F.filter(function (e) { return e.type === 'sunder'; }).length <= 1);
  });
  assert.ok(E.some(function (e) { return e.type === 'sunder'; }));
  var T = engaged('reaver', 20, 8), a0 = T.act.foe.armour;
  T.act.f.swings = 2; I.heroAttack(T, [], false);
  if (T.act.f.sundered) near(T.act.foe.armour, a0 * (1 - C.sunderArmour), 1e-9);
  function strike(share) {
    var U = engaged('reaver', 20, 21); U.hero.hp = A.heroStats(U).maxHp * share;
    var E2 = []; I.heroAttack(U, E2, false);
    var h = E2.find(function (e) { return e.type === 'hit' || e.type === 'crit'; }); return h ? h.amount : 0;
  }
  var lo = strike(0.2), hi = strike(1);
  assert.ok(lo > hi * 1.3, 'rage ' + lo + ' vs ' + hi);
});

test('Hexbinder: casts cost 6 mana and lay a Withering Hex (ticks a second apart, Soul Siphon heals); the Bound Spirit strikes every 3 s and never misses', function () {
  var S = hero('hex', 12, 9); fightTask(S, { foeLvl: 12, elite: 'never' });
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
  var T = engaged('hex', 12, 10), st = A.heroStats(T);
  T.hero.mana = st.maxMana; T.act.f.curse = { left: 3, per: 40 }; T.act.tm.dot = 0.5; T.hero.hp = st.maxHp / 2;
  var E2 = run(T, 1.0), dt = E2.find(function (e) { return e.type === 'dot'; });
  assert.ok(dt && dt.heal > 0, 'siphon heals');
  near(dt.heal, dt.amount * C.siphonShare, 0.1);
  var U = engaged('hex', 12, 11), m0 = U.hero.mana = A.heroStats(U).maxMana;
  var E3 = []; I.heroAttack(U, E3, false);
  near(U.hero.mana, m0 - C.hexCost, 1e-9);
});

test('Stalker companion: strikes on its own rhythm from the engage; families differ (hawk 1.5 s, bear staggers); setPet; others have none', function () {
  var S = hero('stalker', 10, 12); fightTask(S, { foeLvl: 10, elite: 'never' });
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

test('kits: Pyromancer crafts faster, Cutpurse eats and cooks better, Stalker herbs, Hexbinder brews, Lanternbearer breath and forge, Bloodreaver hides', function () {
  var g = A.newGame({ cls: 'pyro' });
  near(A.actionTime(g, 'smithing', 1), C.craftTime / (1 + C.gnomeCraft), 1e-9);
  near(A.actionTime(g, 'mining', 1), C.gatherTime, 1e-9);
  var hf = A.newGame({ cls: 'purse' });
  hf.hero.hp = 1; assert.ok(A.useItem(hf, 'food1').ok); near(hf.hero.hp, 1 + D.FOODS.food1.heal * (1 + C.halflingHeal), 1e-6);
  function burnt(c) { var K = A.newGame({ cls: c, seed: 3 }); K.bag = { fish1: 600 }; A.setTask(K, { type: 'craft', recipe: 'food1' }); run(K, 3000); return (K.bag.burnt || 0) / 600; }
  var bh = burnt('warden'), bf = burnt('purse');
  assert.ok(bf < bh * 0.7 && bf > bh * 0.3, 'burn ' + bf + ' vs ' + bh);
  function doubles(c, node) { var M = A.newGame({ cls: c, seed: 4 }); A.setTask(M, { type: 'gather', node: node }); var G = run(M, 3000).filter(function (e) { return e.type === 'gather'; }); return G.filter(function (e) { return e.n === 2; }).length / G.length; }
  var d = doubles('stalker', 'herb1'); assert.ok(d > 0.04 && d < 0.12, 'herb lore ' + d);
  assert.ok(doubles('stalker', 'fibre1') > 0.04);
  assert.strictEqual(doubles('warden', 'herb1'), 0);
  var o = doubles('reaver', 'skin1'); assert.ok(o > 0.04 && o < 0.12, 'butcher ' + o);
  var T = A.newGame({ cls: 'hex', seed: 5 }); T.bag = { herb1: 1000 };
  A.setTask(T, { type: 'craft', recipe: 'pot1' });
  var B = run(T, 3000).filter(function (e) { return e.type === 'craft'; }), two = B.filter(function (e) { return e.n === 2; }).length / B.length;
  assert.ok(two > 0.05 && two < 0.16, 'brewer ' + two);
  assert.strictEqual(T.bag.pot1, B.length + B.filter(function (e) { return e.n === 2; }).length);
  var Db = hero('lantern', 5, 6); fightTask(Db, { foeLvl: 5, elite: 'never' });
  fights(run(Db, 200)).forEach(function (F) {
    var i = F.findIndex(function (e) { return e.type === 'special' && e.name === 'Dragon Breath'; });
    assert.ok(i >= 0, 'breath each fight');
    assert.ok(F.filter(function (e) { return e.hand === 'breath'; }).every(function (e) { return e.type !== 'miss'; }));
  });
  var Sm = A.newGame({ cls: 'lantern', seed: 7 }); Sm.bag = { ore1: 2000 };
  A.setTask(Sm, { type: 'craft', recipe: 'bar1' });
  var Bc = run(Sm, 3000).filter(function (e) { return e.type === 'craft'; }), kept = Bc.filter(function (e) { return e.kept; }).length;
  assert.ok(kept / Bc.length > 0.04 && kept / Bc.length < 0.13, 'forgeheart ' + kept / Bc.length);
  assert.strictEqual(Sm.bag.ore1, 2000 - 2 * (Bc.length - kept));
});

test('gathering trades: woodcutting, herbalism, skinning with their tools; mining finds gems', function () {
  var S = A.newGame({ cls: 'warden', seed: 8 });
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
  assert.ok(Math.abs((gems) / D.CONST.gemChance - 1) < 0.5, 'gems ' + gems);
  assert.strictEqual(S.bag.gem1, G.filter(function (e) { return e.gem; }).length);
});

test('crafting trades: woodworking, leatherworking, tailoring, alchemy, cooking dishes, jewelcrafting, enchanting; crafted gear has the recipe level as item level', function () {
  var S = A.newGame({ cls: 'stalker', seed: 9 }); S.settings.autoEquip = false;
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
  assert.strictEqual(S.trades.mining.xp, A.tradeXpToNext(16));
  S.hero.lvl = 2; run(S, 3);
  assert.strictEqual(S.trades.mining.lvl, 17);
});

test('trades level on their own curve (tradeXpToNext), gentler than the hero\'s; a save keeps its trade levels and clamps the XP', function () {
  assert.strictEqual(A.tradeXpToNext(1), Math.round(C.txA) + C.txB);
  assert.strictEqual(A.tradeXpToNext(C.maxLevel), Infinity);
  for (var L = 1; L < 99; L++) assert.ok(A.tradeXpToNext(L + 1) > A.tradeXpToNext(L));
  for (var L2 = 21; L2 < 100; L2++) assert.ok(A.tradeXpToNext(L2) < A.xpToNext(L2), 'trade curve below the hero curve at ' + L2);
  // a trade levels by the trade curve, not the hero's
  var S = A.newGame({ cls: 'warden', seed: 12 });
  S.hero.lvl = 60; S.trades.mining.lvl = 40; S.trades.mining.xp = A.tradeXpToNext(40) - 1;
  A.setTask(S, { type: 'gather', node: 'ore1' });
  run(S, 10);
  assert.strictEqual(S.trades.mining.lvl, 41);
  // an old save with XP past the new need: level kept, XP clamped below it (at the cap: full)
  S.trades.smithing.lvl = 50; S.trades.smithing.xp = A.xpToNext(50) - 5;
  S.trades.cooking.lvl = 90; S.trades.cooking.xp = A.xpToNext(90) - 5;
  var T = A.deserialize(A.serialize(S));
  assert.strictEqual(T.trades.smithing.lvl, 50); assert.strictEqual(T.trades.smithing.xp, A.tradeXpToNext(50) - 1);
  assert.strictEqual(T.trades.cooking.lvl, 90); assert.strictEqual(T.trades.cooking.xp, A.tradeXpToNext(90));
});

test('hero and trades help each other: +0.05% hero XP per trade level, +0.5% trade speed per hero level past 20', function () {
  var S = hero('warden', 3, 11);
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
  var S = hero('purse', 10, 12); S.bag = { pot1: 40 };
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
  var T = hero('purse', 10, 13); T.bag = { food1: 300, pot1: 300 };
  fightTask(T, { elite: 'only' });
  var sum = A.offline(T, 2 * 3600);
  assert.ok(sum.potions.pot1 > 10, 'offline potions ' + JSON.stringify(sum.potions));
  assert.strictEqual(T.bag.pot1, 300 - sum.potions.pot1);
});

test('elixirs: a timed buff (hero.buffs) that ends after an hour, honoured offline; useItem checks', function () {
  var S = hero('warden', 10, 14); S.bag.might1 = 2; S.bag.might3 = 1; S.bag.swift1 = 1;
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
  var T = hero('warden', 10, 15); T.bag.might1 = 1; T.settings.autoEquip = false; fightTask(T, { elite: 'never' });
  var U = A.clone(T);
  A.useItem(T, 'might1');
  var a = A.offline(T, 3 * 3600), b = A.offline(U, 3 * 3600);
  assert.deepStrictEqual(T.hero.buffs, {});
  assert.ok(a.kills > b.kills && a.kills < b.kills * 1.06, 'buffed ' + a.kills + ' vs ' + b.kills);
});

test('rare beasts: about 1 spawn in 200 once the hero is near their level; titled, stronger, big rewards, counted in stats', function () {
  var S = hero('warden', 9, 16), task = { zone: 'bramblewood', elite: 'never' }, n = 0;
  for (var i = 0; i < 40000; i++) if (I.pickFoe(S, task).kind === 'rare') n++;
  assert.ok(n / 40000 > C.rareChance * 0.7 && n / 40000 < C.rareChance * 1.3, 'rare rate ' + n / 40000);
  var L1 = hero('warden', 1, 17), m = 0;
  for (var j = 0; j < 5000; j++) if (I.pickFoe(L1, task).kind === 'rare') m++;
  assert.strictEqual(m, 0, 'not for a level-1 hero');
  withConst({ rareChance: 1 }, function () {
    var T = hero('warden', 10, 18); fightTask(T, { elite: 'never' });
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
    var S = hero('warden', 5, 19); fightTask(S, { foeLvl: 5, elite: 'never' });
    var E = run(S, 120), co = E.filter(function (e) { return e.type === 'collect'; });
    assert.ok(co.length >= 2);
    assert.ok(co[0].first && !co[1].first && co[0].key === 'bramblewood_mount');
    assert.strictEqual(S.collection.bramblewood_mount.n, co.length);
    assert.strictEqual(S.stats.collected, 1);
    var T = hero('warden', 5, 20); fightTask(T, { foeLvl: 5, elite: 'never' });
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
      var zg = T.goods.filter(function (g) { return g.key !== 'wyrd'; });   // v3: Wyrdstone Shards from zones of level 60+
      if (T.kind === 'normal') near(zg.reduce(function (a, g) { return a + g.chance; }, 0), C.goodsChance, 1e-9);
      else assert.ok(zg.every(function (g) { return g.chance === 1; }));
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
  var S = hero('warden', 15, 21); fightTask(S, { foeLvl: 15, elite: 'never' }); S.settings.autoEquip = false;
  var L = run(S, 4 * 3600).filter(function (e) { return e.type === 'loot'; }), T0 = A.foeDrops('fen', { name: 'shambling mound', lvl: 15 });
  var g = L.filter(function (e) { return e.goodsList.length; }).length / L.length, es = L.filter(function (e) { return e.ess; }).length / L.length;
  // each zone good is rolled on its own: P(any) = 1 - prod(1 - chance)
  var pAny = 1 - T0.goods.reduce(function (p, x) { return p * (1 - x.chance); }, 1);
  assert.ok(Math.abs(g - pAny) < 0.05, 'goods ' + g + ' vs ' + pAny);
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
  assert.strictEqual(S.people, 'woodelf'); assert.strictEqual(S.faction, 'thorn');   // (a Dwarf Stalker in v1)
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
  [['hex', 25], ['lantern', 40], ['vow', 55], ['reaver', 70], ['stalker', 90]].forEach(function (c) {
    var live = { kills: 0, xp: 0, coins: 0 }, off = { kills: 0, xp: 0, coins: 0 };
    [81, 82].forEach(function (seed) {
      var L = hero(c[0], c[1], seed); L.settings.autoEquip = false; L.bag['pot' + D.tierFor(c[1])] = 500;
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
    var S = hero('warden', 10, 23); fightTask(S, { elite: 'never' }); S.settings.autoEquip = false;
    var sum = A.offline(S, 2 * 3600);
    assert.ok(sum.rares > 10, 'rares ' + sum.rares);
    assert.strictEqual(S.stats.rares, sum.rares);
    assert.ok(sum.items.filter(function (it) { return it.rar >= 2; }).length >= sum.rares * 0.9);
  });
});

// ================================================================ v3: questlines, talents, tempering, house, loadouts
function give(S, ins) { for (var k in ins) S.bag[k] = (S.bag[k] || 0) + ins[k]; }
function nodeOf(cls, key) { return D.TALENTS[cls].nodes.filter(function (id) { return D.TALENT_NODES[id].key === key; })[0]; }
function withRank(S, id, r) { S.talents.ranks = {}; if (id) S.talents.ranks[id] = r == null ? 1 : r; return S; }

test('questlines: 18 zones x 4 quests with titles, text and trackable objectives; first quests open at the zone level, in order', function () {
  assert.strictEqual(Object.keys(D.QUESTS).length, 72);
  var kinds = {}, titles = {};
  D.ZONES.forEach(function (Z) {
    var QL = D.QUESTLINES[Z.id];
    assert.ok(QL && QL.name && D.TITLES[QL.title] && D.TITLES[QL.title].name, Z.id);
    assert.ok(!titles[D.TITLES[QL.title].name]); titles[D.TITLES[QL.title].name] = 1;
    assert.deepStrictEqual(QL.quests, Z.quests); assert.strictEqual(QL.quests.length, 4);
    assert.strictEqual(QL.talent, Z.kind === 'delve' ? 1 : 0);
    QL.quests.forEach(function (id, i) {
      var Q = D.QUESTS[id];
      assert.ok(Q.title && Q.text.length > 20 && Q.zone === Z.id, id);
      assert.ok(Q.obj.length >= 1 && Q.obj.length <= 3);
      // the first band as it was; from level 10 up the two lines of a band take turns: the first quests at the zone's first level, the last within it
      if (Z.min < 10) assert.strictEqual(Q.lvl, Math.round(Z.min + (Z.max - Z.min) * i / 3));
      else assert.ok(i ? Q.lvl > D.QUESTS[QL.quests[i - 1]].lvl && Q.lvl < Z.max : Q.lvl === Z.min, id + ' ' + Q.lvl);
      Q.obj.forEach(function (o) {
        kinds[o.kind] = 1;
        if (o.kind === 'gather') assert.ok(D.NODES[o.key] && D.NODES[o.key].lvl <= Q.lvl, id + ' ' + o.key);
        if (o.kind === 'craft') assert.ok(D.RECIPES[o.key] && D.RECIPES[o.key].lvl <= Q.lvl + 5, id + ' ' + o.key);
        if (o.kind === 'deliver') assert.ok(D.MATS[o.key], id + ' ' + o.key);
        if (o.kind === 'slay' && o.foe != null) assert.ok(Z.foes[o.foe] && Z.foes[o.foe].lvl <= Q.lvl + 2, id);
      });
      assert.strictEqual(Q.next, i < 3 ? QL.quests[i + 1] : null);
    });
    assert.ok(D.QUESTS[QL.quests[3]].obj.some(function (o) { return o.kind === 'elite'; }));
  });
  ['slay', 'elite', 'gather', 'craft', 'deliver', 'level'].forEach(function (k) { assert.ok(kinds[k], k); });
  var S = A.newGame({ cls: 'warden', seed: 1 });
  assert.deepStrictEqual(Object.keys(S.quests.active).sort(), ['bramblewood_q1', 'delvings_q1']);
  S.hero.lvl = 10;
  var E = A.step(S, 0.1);
  assert.ok(S.quests.active.fen_q1 && S.quests.active.barrows_q1);
  assert.ok(E.some(function (e) { return e.type === 'questOpen' && e.id === 'fen_q1'; }));
  var v = A.questView(S);
  assert.strictEqual(v.zones.length, 18); assert.strictEqual(v.active.length, 4);
  assert.ok(v.available.some(function (q) { return q.id === 'saltmarrow_q1' && q.unlockAt === 20; }));
  assert.strictEqual(v.zones[0].quests[1].state, 'locked');
  assert.ok(A.setQuestFocus(S, 'fen_q1').ok); assert.strictEqual(A.questView(S).focus, 'fen_q1');
  assert.strictEqual(A.setQuestFocus(S, 'fen_q2').why, 'not open');
});

test('quests: slay a zone foe and hand over goods (consumed); rewards coins, XP, a fixed-rarity item of the quest level, a Mason\'s Mark; the next quest opens', function () {
  var S = hero('warden', 2, 5); S.settings.autoEquip = false;
  A.setTask(S, { type: 'fight', zone: 'bramblewood', foe: 0 });
  var E = A.step(S, 600);
  var d = E.find(function (e) { return e.type === 'questDone' && e.id === 'bramblewood_q1'; });
  assert.ok(d, 'quest 1 done');
  assert.ok(E.some(function (e) { return e.type === 'questProgress' && e.id === 'bramblewood_q1'; }));
  var R = A.questReward('bramblewood_q1');
  assert.strictEqual(d.coins, R.coins); assert.strictEqual(d.xp, R.xp);
  assert.strictEqual(R.coins, Math.round(C.questCoins * (2 + 1.5 * 1))); assert.strictEqual(R.xp, Math.round(C.questXp * A.xpToNext(1)));
  assert.strictEqual(d.item.rar, 1); assert.strictEqual(d.item.ilvl, 1); assert.strictEqual(d.item.slot, D.QUESTS.bramblewood_q1.slot);
  assert.ok(S.quests.done.bramblewood_q1 != null);
  assert.ok(S.quests.active.bramblewood_q2, 'quest 2 opened');
  assert.ok(S.log.some(function (l) { return /Quest done: Wolves at the Fence/.test(l.msg); }));
  // quest 2: 8 spiders and 4 Rough Hide, handed over (consumed) once everything else is done
  A.clearTasks(S);
  S.quests.active.bramblewood_q2 = [8, 0]; S.bag.hide = 3;
  A.step(S, 0.01);
  assert.ok(S.quests.active.bramblewood_q2, 'not enough hides yet');
  assert.strictEqual(A.questView(S).zones[0].quests[1].objectives[1].have, 3);
  S.bag.hide = 6;
  A.step(S, 0.01);
  assert.ok(S.quests.done.bramblewood_q2 != null); assert.strictEqual(S.bag.hide, 2);
  assert.strictEqual(S.bag.mark, 1);
  assert.ok(S.quests.active.bramblewood_q3);
  assert.strictEqual(S.stats.quests, 2);
});

test('quests: gather, craft and slay-any objectives count from play; level objectives check the hero; the elite ends the line: title, marks, a talent point from delve lines', function () {
  var S = hero('warden', 7, 6); S.settings.autoEquip = false;
  S.quests.done = { bramblewood_q1: 0, bramblewood_q2: 0 }; S.quests.active = { bramblewood_q3: [0, 0, 0] };
  S.bag.ore1 = 0;
  A.setTask(S, { type: 'gather', node: 'ore1', count: 10 });
  A.queueTask(S, { type: 'craft', recipe: 'bar1', count: 4 });
  A.queueTask(S, { type: 'fight', zone: 'bramblewood', foe: 4, count: 6 });
  run(S, 300);
  assert.ok(S.quests.done.bramblewood_q3 != null, 'quest 3 done: ' + JSON.stringify(S.quests.active.bramblewood_q3));
  assert.ok(S.quests.active.bramblewood_q4);
  // the elite ends the line (open land: no talent point)
  var S2 = hero('warden', 16, 7); S2.settings.autoEquip = false;
  S2.quests.done = { bramblewood_q1: 0, bramblewood_q2: 0, bramblewood_q3: 0, delvings_q1: 0, delvings_q2: 0, delvings_q3: 0 };
  S2.quests.active = { bramblewood_q4: [0], delvings_q4: [0] };
  A.setTask(S2, { type: 'fight', zone: 'bramblewood', elite: 'only', count: 1 });
  var E = run(S2, 300);
  var ld = E.find(function (e) { return e.type === 'questlineDone'; });
  assert.ok(ld && ld.zone === 'bramblewood' && ld.titleName === 'Bramble Warden');
  assert.deepStrictEqual(S2.titles, ['title_bramblewood']); assert.strictEqual(S2.bag.mark, 1 + 2);
  assert.strictEqual(S2.talents.bonus, 0); assert.ok(S2.quests.lines.bramblewood != null);
  assert.ok(A.setTitle(S2, 'title_bramblewood').ok); assert.strictEqual(A.setTitle(S2, 'title_fen').why, 'not earned');
  // a delve line gives a talent point
  A.setTask(S2, { type: 'fight', zone: 'delvings', elite: 'only', count: 1 });
  run(S2, 300);
  assert.strictEqual(S2.talents.bonus, 1); assert.strictEqual(A.talentPoints(S2), A.levelTalentPoints(16) + 1);
  assert.strictEqual(S2.stats.questlines, 2);
  // slay any foe of the zone (Barrow Downs, quest 1)
  var S3 = hero('warden', 12, 8); S3.settings.autoEquip = false;
  A.questTick(S3, []);   // hero() set the level after newGame: open the zones' first quests (kills before that don't count)
  assert.ok(S3.quests.active.barrows_q1);
  A.setTask(S3, { type: 'fight', zone: 'barrows' });
  var any = run(S3, 600).filter(function (e) { return e.type === 'foeDeath'; }).length;
  assert.ok(any > 5); assert.deepStrictEqual(S3.quests.active.barrows_q1, [any]);   // (every foe counts, whatever it is)
  S3.quests.active.barrows_q1 = [D.QUESTS.barrows_q1.obj[0].n - 1]; run(S3, 120);
  assert.ok(S3.quests.done.barrows_q1 != null);
  // a level objective
  var S4 = hero('warden', 44, 9);
  S4.quests.done.ashdune_q1 = 0; S4.quests.done.ashdune_q2 = 0; delete S4.quests.active.ashdune_q1; S4.quests.active.ashdune_q3 = [D.QUESTS.ashdune_q3.obj[0].n, 0];
  A.step(S4, 0.01); assert.ok(S4.quests.active.ashdune_q3, 'level 44 is short');
  S4.hero.lvl = 45; A.step(S4, 0.01); assert.ok(S4.quests.done.ashdune_q3 != null);
});

test('quests offline: progress from the offline counts (fights by the sample\'s foe shares, gathering exact); rewards in the summary', function () {
  var S = hero('warden', 3, 8); S.settings.autoEquip = false;
  delete S.quests.active.bramblewood_q1; S.quests.done.bramblewood_q1 = 0; S.quests.active.bramblewood_q2 = [0, 0];
  A.setTask(S, { type: 'fight', zone: 'bramblewood', foe: 1 });
  var sum = A.offline(S, 2 * 3600);
  assert.ok(S.quests.done.bramblewood_q2 != null, 'quest 2 done offline');
  assert.ok(sum.quests.some(function (q) { return q.id === 'bramblewood_q2'; }));
  // gathering offline counts exactly
  S.quests.active.bramblewood_q3 = [0, 0, 0];
  A.setTask(S, { type: 'gather', node: 'ore1', count: 7 });
  A.offline(S, 600);
  assert.strictEqual(S.quests.active.bramblewood_q3[0], 7);
});

test('talents: points by level (+ questline points), prerequisites by branch depth, ranks, class trees; a reset costs coins and the cost grows', function () {
  [[9, 0], [10, 1], [14, 1], [15, 2], [50, 9], [95, 18], [100, 18]].forEach(function (p) { assert.strictEqual(A.levelTalentPoints(p[0]), p[1], 'L' + p[0]); });
  D.CLASS_IDS.forEach(function (c) {
    var T = D.TALENTS[c], names = {};
    assert.strictEqual(T.branches.length, 3); assert.strictEqual(T.nodes.length, 15);
    T.nodes.forEach(function (id) { var N = D.TALENT_NODES[id]; assert.ok(D.TALENT_FX[N.key], id); assert.ok(!names[N.name], N.name); names[N.name] = 1; assert.ok(N.text.length > 5); });
    assert.strictEqual(T.build.length, 33);
  });
  var S = hero('warden', 9, 1);
  assert.strictEqual(A.learnTalent(S, 'warden_a0').why, 'points');
  S.hero.lvl = 20;   // 3 points
  assert.strictEqual(A.learnTalent(S, 'purse_a0').why, 'class');
  assert.strictEqual(A.learnTalent(S, 'nope').why, 'unknown');
  assert.strictEqual(A.learnTalent(S, 'warden_a1').why, 'locked');
  assert.ok(A.learnTalent(S, 'warden_a0').ok); assert.strictEqual(A.learnTalent(S, 'warden_a1').why, 'locked');
  assert.ok(A.learnTalent(S, 'warden_a0').ok); assert.ok(A.learnTalent(S, 'warden_a1').ok);
  assert.strictEqual(A.learnTalent(S, 'warden_a1').why, 'points');
  S.talents.bonus = 5;
  assert.ok(A.learnTalent(S, 'warden_a0').ok); assert.strictEqual(A.learnTalent(S, 'warden_a0').why, 'max');
  var v = A.talentView(S);
  assert.strictEqual(v.spent, 4); assert.strictEqual(v.points, 8); assert.strictEqual(v.free, 4); assert.strictEqual(v.nextAt, 25);
  assert.strictEqual(v.branches[0].spent, 4); assert.strictEqual(v.branches[0].nodes[2].can, true); assert.strictEqual(v.branches[0].nodes[4].why, 'locked');
  near(A.heroStats(S).crit - A.heroStats(withRank(A.clone(S), null)).crit, 0.045, 1e-9);
  // reset
  S.coins = 0; assert.strictEqual(A.resetTalents(S).why, 'coins');
  S.coins = 1e6; var c1 = A.respecCost(S);
  assert.strictEqual(c1, Math.round(C.respecBase * (1 + Math.pow(20, 1.5))));
  var r = A.resetTalents(S);
  assert.ok(r.ok); assert.strictEqual(r.cost, c1); assert.strictEqual(S.coins, 1e6 - c1); assert.strictEqual(A.talentView(S).spent, 0);
  assert.strictEqual(A.respecCost(S), c1 * 2);
  assert.strictEqual(A.resetTalents(S).why, 'nothing');
  // the suggested build spends every point legally; talents survive a save
  A.talentAuto(S);
  assert.strictEqual(A.talentView(S).free, 0); assert.ok(A.validBuild(S, S.talents.ranks));
  assert.deepStrictEqual(A.deserialize(A.serialize(S)).talents, S.talents);
  assert.ok(!A.validBuild(S, { warden_a4: 1 })); assert.ok(!A.validBuild(S, { purse_a0: 1 }));
});

test('talent effects on stats: crit, damage, health, armour, haste, block, evasion, less damage taken, healing, rest, XP, trade speed', function () {
  function cmp(cls, key, fn) {
    var a = hero(cls, 30, 2), b = withRank(A.clone(a), nodeOf(cls, key), 1);
    return fn(a, b, D.TALENT_NODES[nodeOf(cls, key)].v);
  }
  cmp('warden', 'crit', function (a, b, v) { near(A.heroStats(b).crit - A.heroStats(a).crit, v, 1e-9); });
  cmp('warden', 'dmg', function (a, b, v) { near(A.heroStats(b).dmg / A.heroStats(a).dmg, 1 + v, 1e-9); });
  cmp('warden', 'hp', function (a, b, v) { near(A.heroStats(b).maxHp / A.heroStats(a).maxHp, 1 + v, 0.002); });
  cmp('warden', 'armour', function (a, b, v) { near(A.heroStats(b).armour / A.heroStats(a).armour, 1 + v, 1e-9); });
  cmp('warden', 'haste', function (a, b, v) { near(A.heroStats(b).haste - A.heroStats(a).haste, v, 1e-9); });
  cmp('warden', 'block', function (a, b, v) { near(A.heroStats(b).block - A.heroStats(a).block, v, 1e-9); });
  cmp('purse', 'evasion', function (a, b, v) { near(A.heroStats(b).evasion - A.heroStats(a).evasion, v, 1e-9); });
  cmp('warden', 'taken', function (a, b, v) { near(A.heroStats(b).taken / A.heroStats(a).taken, 1 - v, 1e-9); });
  cmp('warden', 'heal', function (a, b, v) { near(A.heroStats(b).healMul / A.heroStats(a).healMul, 1 + v, 1e-9); });
  cmp('warden', 'xp', function (a, b, v) { near(A.heroXpMul(b), 1 + v, 1e-9); });
  cmp('warden', 'trade_mining', function (a, b, v) { near(A.actionTime(a, 'mining', 1) / A.actionTime(b, 'mining', 1), 1 + v, 1e-9); });
  cmp('warden', 'rest', function (a, b, v) {
    [a, b].forEach(function (S) { S.act = { phase: 'loot', left: 0, tm: {}, foe: null, f: { eatCd: 0, potCd: 0, mendCd: 0 } }; I.phaseEnd(S, []); });
    near(b.act.restRate / a.act.restRate, 1 + v, 1e-9);
  });
});

test('talent effects in fights: specials sooner and harder, the first strike, mana costs, a free shot, Twin Knives, bleeds, Kindling, Mana Veil, Mending Light, Mercy, Aegis, Blood Rage, Sunder, Withering Hex, Soul Siphon, companions', function () {
  // a hero of the class against the zone elite with and without the node (same seed): the first matching event
  // of each run is the same moment of the fight
  function pair(cls, key, rank, L, prep) {
    var out = [];
    [0, rank].forEach(function (r) {
      var S = hero(cls, L || 30, 11); S.settings.autoEquip = false; S.bag = {};
      withRank(S, r ? nodeOf(cls, key) : null, r);
      if (prep) prep(S);
      A.setTask(S, { type: 'fight', zone: A.zoneForLevel(S.hero.lvl).id, elite: 'only' });
      out.push({ S: S, E: run(S, 40) });
    });
    return out;
  }
  function first(E, f) { return E.find(f); }
  var hitT = function (e) { return (e.type === 'hit' || e.type === 'crit') && e.who === 'hero'; };
  // Shieldwarden: Shield Slam every 3rd swing instead of 4th
  var p = pair('warden', 'spec', 1);
  var sw = p[1].E.filter(function (e) { return e.type === 'swing' && e.who === 'hero' && e.hand === 'main'; });
  assert.strictEqual(sw[2].special, 'Shield Slam'); assert.strictEqual(sw[3].special, null);
  // specials hit harder (Lanternbearer's Smite)
  p = pair('lantern', 'specMult', 2);
  var sm = p.map(function (x) { return first(x.E, function (e) { return hitT(e) && e.special === 'Smite'; }).amount; });
  near(sm[1] / sm[0], 1.12, 0.02);
  // the first strike (Cutpurse: its opening strike always crits and never misses)
  p = pair('purse', 'first', 1);
  var fs = p.map(function (x) { return first(x.E, hitT).amount; });
  near(fs[1] / fs[0], 1.5, 0.02);
  // Twin Knives
  p = pair('purse', 'offShare', 2);
  var tk = p.map(function (x) { return first(x.E, function (e) { return hitT(e) && e.hand === 'off'; }).amount; });
  near(tk[1] / tk[0], 1.2, 0.03);
  // bleeds
  p = pair('purse', 'bleed', 1);
  var bl = p.map(function (x) { return first(x.E, function (e) { return e.type === 'bleed'; }).amount; });
  near(bl[1] / bl[0], 1.5, 0.05);
  // Pyromancer: casts cost less mana; Kindling adds more a stack; Mana Veil soaks more
  p = pair('pyro', 'mana', 1);
  var mc = p.map(function (x) { return first(x.E, function (e) { return e.type === 'cast'; }).mana; });
  near(mc[1] - mc[0], C.castCost * 0.25, 1e-6);
  p = pair('pyro', 'kindleStep', 2);
  var k2 = p.map(function (x) { return x.E.filter(function (e) { return hitT(e) && e.hand === 'cast'; })[1].amount; });
  near(k2[1] / k2[0], (1 + (C.kindleStep + 0.04) * 1) / (1 + C.kindleStep * 1), 0.02);
  p = pair('pyro', 'veil', 1);
  var vl = p.map(function (x) { return first(x.E, function (e) { return e.who === 'foe' && e.veil > 0; }).veil; });
  near(vl[1] / vl[0], 1.25, 0.03);
  // Stalker: a third free shot; the companion strikes harder
  p = pair('stalker', 'freeShot', 1);
  assert.strictEqual(p[1].E.filter(function (e) { return e.type === 'swing' && e.free; }).length, C.freeShots + 1);
  assert.strictEqual(p[0].E.filter(function (e) { return e.type === 'swing' && e.free; }).length, C.freeShots);
  p = pair('stalker', 'pet', 2);
  var pt = p.map(function (x) { return first(x.E, function (e) { return hitT(e) && e.hand === 'pet'; }).amount; });
  near(pt[1] / pt[0], 1.12, 0.03);
  // Lanternbearer: Mending Light heals more
  p = pair('lantern', 'mend', 1, 30, function (S) { S.hero.hp = A.heroStats(S).maxHp * 0.6; });
  var md = p.map(function (x) { var e = first(x.E, function (e) { return e.type === 'heal' && e.source === 'Mending Light'; }); return e && e.amount; });
  assert.ok(md[0] && md[1], 'Mending Light ' + md); near(md[1] / md[0], 1.15, 0.03);
  // Vowblade: Mercy heals more (an uncapped heal is 8% x 1.25 of the hit before it); the Aegis ward is larger
  p = pair('vow', 'mercy', 1, 30, function (S) { S.hero.hp = A.heroStats(S).maxHp * 0.5; });
  var E = p[1].E, ok = false;
  for (var i = 1; i < E.length; i++) if (E[i].type === 'heal' && E[i].source === 'Vow of Mercy' && hitT(E[i - 1])) { near(E[i].amount, E[i - 1].amount * C.mercyShare * 1.25, 0.6); ok = true; break; }
  assert.ok(ok, 'a Mercy heal');
  p = pair('vow', 'aegis', 1, 30, function (S) { S.hero.hp = A.heroStats(S).maxHp * 0.42; });
  var wd = first(p[1].E, function (e) { return e.type === 'ward'; });
  near(wd.amount, Math.round(C.aegisShare * 1.4 * A.heroStats(p[1].S).maxHp), 1);
  // Bloodreaver: Blood Rage rises higher (at half health); Sunder strips more armour
  p = pair('reaver', 'rage', 1, 30, function (S) { S.hero.hp = A.heroStats(S).maxHp * 0.5; });
  var rg = p.map(function (x) { return first(x.E, hitT).amount; });
  near(rg[1] / rg[0], (1 + C.rageMax * 1.3 * 0.5) / (1 + C.rageMax * 0.5), 0.02);
  p = pair('reaver', 'sunder', 1);
  var su = p.map(function (x) { return first(x.E, function (e) { return e.type === 'sunder'; }).armour; });
  near(su[1] / su[0], (1 - C.sunderArmour * 1.5) / (1 - C.sunderArmour), 0.02);
  // Hexbinder: the hex deals more; Soul Siphon heals more
  p = pair('hex', 'hex', 1);
  var hx = p.map(function (x) { return first(x.E, function (e) { return e.type === 'dot'; }).amount; });
  near(hx[1] / hx[0], 1.15, 0.1);
  p = pair('hex', 'siphon', 1, 30, function (S) { S.hero.hp = A.heroStats(S).maxHp * 0.5; });
  var sp = p.map(function (x) { return first(x.E, function (e) { return e.type === 'dot'; }).heal; });
  near(sp[1] / sp[0], 1.25, 0.05);
});

test('questlines at 10-20: the quests of Fen and Barrows come one after the other, no more than 3 levels apart, in reach of evenly trained trades; a save with them open or done loads and goes on', function () {
  var q = [], n = { fen: 0, barrows: 0 };
  for (var id in D.QUESTS) { var Q = D.QUESTS[id]; if (Q.zone in n) { q.push(Q.lvl); assert.ok(Q.lvl >= n[Q.zone], id); n[Q.zone] = Q.lvl;
    Q.obj.forEach(function (o) { var R = o.kind === 'gather' ? D.NODES[o.key] : o.kind === 'craft' ? D.RECIPES[o.key] : null; if (R) assert.ok(R.lvl <= 5, id + ' ' + o.key); }); } }
  q.sort(function (a, b) { return a - b; }); assert.strictEqual(q.length, 8); assert.strictEqual(q[0], 10);
  for (var i = 1; i < 8; i++) assert.ok(q[i] - q[i - 1] <= 3, q.join(' '));
  assert.ok(q[7] >= 18);
  // a save from before: fen 3 half done (its herbs then were fenwort), barrows 3 done
  var S = hero('warden', 17, 3);
  ['bramblewood', 'delvings'].forEach(function (z) { for (var k = 1; k < 5; k++) S.quests.done[z + '_q' + k] = 1; S.quests.lines[z] = 1; });
  S.quests.active = { fen_q3: [7, 8], barrows_q4: [1] }; S.quests.done.fen_q1 = S.quests.done.fen_q2 = S.quests.done.barrows_q1 = S.quests.done.barrows_q2 = S.quests.done.barrows_q3 = 1;
  var T = A.deserialize(A.serialize(S)); assert.deepStrictEqual(T.quests.active, { fen_q3: [7, 8], barrows_q4: [1, 0] });   // (its progress stands, it only asks for more)
  T.trades.herbalism.lvl = 5; A.setTask(T, { type: 'gather', node: 'herb2', count: 5 }); A.step(T, 60);
  assert.strictEqual(T.quests.active.fen_q3[0], 7 + 5 + (T.bag.herb2 - 5)); assert.ok(!T.quests.done.fen_q3);
  T.quests.active.fen_q3 = D.QUESTS.fen_q3.obj.map(function (o) { return o.n; }); A.step(T, 0.1);
  assert.ok(T.quests.done.fen_q3 && T.quests.active.fen_q4);
  assert.strictEqual(A.questReward('fen_q4').item.ilvl, 19);
});

test('questlines from level 10: sized by hours, no hunt over 400, the band\'s two lines take turns, trades trained evenly can make what is asked, goods drop in the zone', function () {
  // the trade level all 13 trades have when a third of the hours goes to them in turn (early.js: 9 at 30, 10 at 35; above from the hours to level, no systems)
  function even(L) { return L < 35 ? 5 : L < 50 ? 10 : L < 70 ? 15 : L < 90 ? 20 : 30; }
  D.BANDS.forEach(function (B) {
    if (B[0] < 10) return;
    var lv = [];
    D.ZONES.filter(function (Z) { return Z.min === B[0]; }).forEach(function (Z) {
      Z.quests.forEach(function (id) {
        var Q = D.QUESTS[id], kills = 0, drops = 0; lv.push(Q.lvl);
        Q.obj.forEach(function (o) {
          if (o.kind === 'slay') { assert.ok(o.n >= 100 && o.n <= 400, id); kills += o.n; }
          if (o.kind === 'elite') assert.ok(o.n >= 3 && o.n <= 15, id);
          if (o.kind === 'gather' || o.kind === 'craft') assert.ok((D.NODES[o.key] || D.RECIPES[o.key]).lvl <= even(Q.lvl), id + ' ' + o.key);
          if (o.kind === 'craft') { var R = D.RECIPES[o.key], g = Q.obj.filter(function (x) { return x.kind === 'gather' && R.ins[x.key]; })[0]; assert.ok(g && g.n === R.ins[g.key] * o.n, id + ' asks for what the making takes'); }
          if (o.kind === 'deliver') { assert.ok(Z.goods.indexOf(o.key) >= 0, id); drops = o.n / (Z.foes.reduce(function (a, f) { return a + A.foeDrops(Z, f).goods.filter(function (x) { return x.key === o.key; })[0].chance; }, 0) / Z.foes.length); }
        });
        assert.ok(Math.max(kills, drops) >= 100 && drops <= 1300, id + ' ' + kills + ' ' + drops);
      });
    });
    lv.sort(function (a, b) { return a - b; });
    for (var i = 2; i < 8; i++) assert.ok(lv[i] > lv[i - 1] && lv[i] - lv[i - 1] <= 3, lv.join(' '));   // one after the other
  });
  // several elites: counted, told
  var S = hero('warden', 40, 4); S.settings.autoEquip = false; S.quests.active = { fen_q4: [0, 0] };
  A.setTask(S, { type: 'fight', zone: 'fen', elite: 'only', count: 2 }); run(S, 300);
  assert.deepStrictEqual(S.quests.active.fen_q4, [2, 2]);
  var o = A.questView(S).active.filter(function (q) { return q.id === 'fen_q4'; })[0].objectives[0];
  assert.deepStrictEqual([o.text, o.have, o.need], ['Slay 3 x hydra (elite)', 2, 3]);
  // a long hunt away from the screen: the long stretches count as many as live play, and the quest is handed in
  function hunt(away) {
    var H = hero('warden', 31, 5); H.settings.autoEquip = false; H.hero.xp = -1e9; A.questTick(H, []); H.quests.active = { rustgut_q4: [5, 0] };
    A.setTask(H, { type: 'fight', zone: 'rustgut', foe: 3, elite: 'never' });
    if (away) A.offline(H, 3600); else run(H, 3600);
    return H;
  }
  var a = hunt(true).quests.active.rustgut_q4[1], b = hunt(false).quests.active.rustgut_q4[1];
  assert.ok(b > 60 && b < 350 && Math.abs(a / b - 1) < 0.1, 'away ' + a + ', live ' + b);
  var W = hunt(true); A.offline(W, 4 * 3600); assert.ok(W.quests.done.rustgut_q4 != null);
});

test('tempering: from level 12 each slot has its own rank 0-20 (+2% of the item\'s numbers, +2 health a rank, kept through item changes); costs from many trades and coins; past rank 10 Wyrdstone Shards; tools 0-10 for speed', function () {
  var S = hero('warden', 11, 3);
  assert.strictEqual(A.temper(S, 'weapon').why, 'level');
  assert.strictEqual(A.temperView(S).unlocked, false);
  S.hero.lvl = 30; S.coins = 0;
  assert.strictEqual(A.temper(S, 'weapon').why, 'coins');
  S.coins = 1e7;
  assert.strictEqual(A.temper(S, 'weapon').why, 'materials');
  var c1 = D.temperCost(1);
  assert.ok(['bar', 'plank', 'leather', 'cloth', 'gem', 'ess', 'pot'].every(function (k) { return c1.ins[k + c1.tier] > 0; }), 'goods of many trades');
  give(S, c1.ins);
  var st0 = A.heroStats(S), r = A.temper(S, 'weapon');
  assert.ok(r.ok); assert.strictEqual(S.temper.weapon, 1); assert.strictEqual(S.coins, 1e7 - c1.coins);
  for (var k in c1.ins) assert.ok(!S.bag[k], k + ' used');
  var st1 = A.heroStats(S);
  near(st1.wmin / st0.wmin, 1 + C.temperPct, 1e-9); near(st1.maxHp - st0.maxHp, C.temperHp, 1);
  // the rank stays with the slot when the weapon changes
  var w2 = A.makeItem(S, 'sword', D.tierFor(30), 0, 30); S.items.push(w2); A.equip(S, w2.id);
  assert.strictEqual(S.temper.weapon, 1);
  var noT = A.clone(S); noT.temper = {};
  near(A.heroStats(S).wmin / A.heroStats(noT).wmin, 1 + C.temperPct, 1e-9);
  // the early ranks by their table, from rank 6 on (tools: 4) hero level 24 + 4 (r - 1) (tools: 8) and the old costs
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7, 20].map(D.temperLvlFor), [12, 18, 25, 32, 38, 44, 48, 100]);
  assert.deepStrictEqual([1, 2, 3, 4, 5, 10].map(D.temperToolLvlFor), [12, 24, 36, 48, 56, 96]);
  assert.strictEqual(D.temperCost(6).coins, 4080); assert.strictEqual(D.temperCost(6).ins.bar7, 5); assert.strictEqual(D.temperToolCost('pick', 4).coins, 2368);
  for (var q = 1; q < 20; q++) { assert.ok(D.temperCost(q + 1).coins > D.temperCost(q).coins && D.temperLvlFor(q + 1) >= D.temperLvlFor(q)); assert.ok(D.temperLvlFor(q) <= 24 + 4 * (q - 1), 'no rank of a save comes later than before'); }
  assert.strictEqual(D.temperCost(1).tier, 1); assert.strictEqual(D.temperCost(2).tier, 2);
  S.temper.weapon = 3; assert.strictEqual(A.temper(S, 'weapon').why, 'level');
  // past rank 10: Wyrdstone Shards
  S.hero.lvl = 64; S.temper.chest = 10;
  var c11 = D.temperCost(11); assert.strictEqual(c11.ins.wyrd, 1); assert.strictEqual(D.temperCost(20).ins.wyrd, 5); assert.ok(!D.temperCost(10).ins.wyrd);
  var no = Object.assign({}, c11.ins); delete no.wyrd; give(S, no);
  assert.strictEqual(A.temper(S, 'chest').why, 'materials');
  S.bag.wyrd = 1; assert.ok(A.temper(S, 'chest').ok); assert.strictEqual(S.temper.chest, 11);
  S.temper.head = 20; assert.strictEqual(A.temper(S, 'head').why, 'max');
  assert.strictEqual(A.temper(S, 'nope').why, 'unknown');
  var tv = A.temperView(S); assert.strictEqual(tv.slots.length, 10); assert.strictEqual(tv.tools.length, 5); assert.strictEqual(tv.slots[3].rank, 11);
  assert.strictEqual(A.honeView, A.temperView); assert.strictEqual(A.hone, A.temper);
  // tools: +3% speed a rank, up to 10
  var t0 = A.actionTime(S, 'mining', 1);
  give(S, D.temperToolCost('pick', 1).ins); assert.ok(A.temper(S, 'pick').ok);
  near(t0 / A.actionTime(S, 'mining', 1), 1 + C.temperToolPct, 1e-9);
  S.temperTools.pick = 10; assert.strictEqual(A.temper(S, 'pick').why, 'max');
  // Wyrdstone Shards drop only in zones from level 60, rarely (elites and rares more often)
  D.ZONES.forEach(function (Z) {
    var w = A.foeDrops(Z, Z.foes[0]).goods.filter(function (g) { return g.key === 'wyrd'; })[0];
    if (Z.min >= C.wyrdFrom) {
      assert.ok(w && w.chance === C.wyrdNormal, Z.id);
      assert.strictEqual(A.foeDrops(Z, Z.elite).goods.filter(function (g) { return g.key === 'wyrd'; })[0].chance, C.wyrdElite);
      assert.strictEqual(A.foeDrops(Z, Z.rares[0]).goods.filter(function (g) { return g.key === 'wyrd'; })[0].chance, C.wyrdRare);
    } else assert.ok(!w, Z.id);
  });
});

test('time away: 4 h at most below hero level 10 (by the level at the start), 12 h from then on; Shrine and Hourglass add; the realm follows the whole absence', function () {
  var S = hero('warden', 9, 3); A.clearTasks(S);
  assert.strictEqual(A.offlineCap(S), 4 * 3600);
  S.house.shrine = 1; S.realm.offlineH = 1; assert.strictEqual(A.offlineCap(S), 7 * 3600); S.house = {}; S.realm.offlineH = 0;
  // a night with a fight running: past level 10 on the way, still 4 hours
  A.setTask(S, { type: 'fight', zone: 'bramblewood' }); var t0 = S.realm.t, k0 = S.clock, sum = A.offline(S, 10 * 3600);
  assert.ok(S.hero.lvl >= 10, 'level ' + S.hero.lvl);
  assert.strictEqual(sum.seconds, 4 * 3600); assert.strictEqual(sum.cap, 4 * 3600); assert.ok(sum.capped && sum.early);
  near(S.clock - k0, 4 * 3600, 60); assert.strictEqual(S.realm.t - t0, 10 * 3600); assert.strictEqual(sum.realm.seconds, 10 * 3600);
  assert.strictEqual(A.offlineCap(S), 12 * 3600);
  var u = A.offline(S, 10 * 3600); assert.strictEqual(u.seconds, 10 * 3600); assert.ok(!u.capped && !u.early);
});

test('house: rooms built with coins, goods and Mason\'s Marks give lasting bonuses (bag, offline cap, trade speed, herb yield, food, rest, armour, XP, companion, trophies)', function () {
  var S = hero('stalker', 9, 4);
  assert.strictEqual(D.ROOM_IDS.length, 13);
  assert.strictEqual(A.buildRoom(S, 'vault').why, 'level');
  S.hero.lvl = 12; S.coins = 1e8;
  assert.strictEqual(A.buildRoom(S, 'vault').why, 'materials');
  D.ROOM_IDS.forEach(function (id) {   // level 1 of every room: tier 1 goods; later levels the tier of their hero level
    for (var k in D.roomCost(id, 1).ins) assert.strictEqual(D.MATS[k].tier, 1, id + ' ' + k);
    assert.strictEqual(D.roomCost(id, 1).coins, 340); assert.strictEqual(D.roomCost(id, 2).tier, D.tierFor(25)); assert.strictEqual(D.roomCost(id, 3).tier, D.tierFor(45));
  });
  var c = D.roomCost('vault', 1); give(S, c.ins);
  var r = A.buildRoom(S, 'vault');
  assert.ok(r.ok); assert.strictEqual(S.house.vault, 1); assert.strictEqual(A.bagSize(S), C.bagSize + 8); assert.strictEqual(S.coins, 1e8 - c.coins);
  give(S, D.roomCost('vault', 2).ins); assert.strictEqual(A.buildRoom(S, 'vault').why, 'level');   // level 2 needs hero level 25
  S.hero.lvl = 50; assert.ok(A.buildRoom(S, 'vault').ok);
  var c3 = D.roomCost('vault', 3); assert.strictEqual(c3.ins.mark, 1);
  var no = Object.assign({}, c3.ins); delete no.mark; give(S, no);
  assert.strictEqual(A.buildRoom(S, 'vault').why, 'materials');
  S.bag.mark = 1; assert.ok(A.buildRoom(S, 'vault').ok); assert.strictEqual(A.bagSize(S), C.bagSize + 24);
  // the bag size is honoured
  S.items = []; for (var i = 0; i < C.bagSize + 5; i++) S.items.push(A.makeItem(S, 'ring', 1, 0));
  assert.ok(A.unequip(S, 'head').ok);
  // shrine: the offline cap grows 2 h a level
  S.house.shrine = 3; assert.strictEqual(A.offlineCap(S), C.offlineCap + 6 * 3600);
  A.clearTasks(S); var sum = A.offline(S, 30 * 3600);
  assert.strictEqual(sum.seconds, C.offlineCap + 6 * 3600); assert.ok(sum.capped);
  // trade speed, herb yield, food, rest, armour, XP, companion, trophies
  var B = hero('stalker', 30, 4), H = A.clone(B);
  H.house = { forge: 2, garden: 4, larder: 2, hearth: 3, armoury: 5, library: 5, kennel: 4, trophy: 2 };
  near(A.actionTime(B, 'smithing', 1) / A.actionTime(H, 'smithing', 1), 1.10, 1e-9);
  near(A.actionTime(B, 'jewelcrafting', 1) / A.actionTime(H, 'jewelcrafting', 1), 1.10, 1e-9);
  near(A.actionTime(B, 'cooking', 1) / A.actionTime(H, 'cooking', 1), 1.15, 1e-9);
  near(A.heroStats(H).foodMul, 1.16, 1e-9);
  near(A.heroStats(H).armour / A.heroStats(B).armour, 1.15, 1e-9);
  near(A.heroXpMul(H), 1.10, 1e-9);
  near(A.heroStats(H).pet.share / A.heroStats(B).pet.share, 1.16, 1e-9);
  var W = hero('warden', 30, 4), W2 = A.clone(W); W2.house = { kennel: 4 };
  near(A.heroStats(W2).dmg / A.heroStats(W).dmg, 1.06, 1e-9);
  [B, H].forEach(function (S) { S.act = { phase: 'loot', left: 0, tm: {}, foe: null, f: { eatCd: 0, potCd: 0, mendCd: 0 } }; I.phaseEnd(S, []); });
  near(H.act.restRate / B.act.restRate, 1.30, 1e-9);
  var T = A.clone(H); T.collection = {}; Object.keys(D.COLLECTIBLES).slice(0, 10).forEach(function (k) { T.collection[k] = { n: 1, t: 0 }; });
  var T0 = A.clone(H); T0.collection = {};
  near(A.heroStats(T).dmg / A.heroStats(T0).dmg, 1 + 0.002 * 10, 1e-9);
  // food heals more (Larder)
  B.hero.hp = 10; H.hero.hp = 10; B.bag.food3 = 1; H.bag.food3 = 1;
  var eb = A.useItem(B, 'food3').events[0].amount, eh = A.useItem(H, 'food3').events[0].amount;
  near(eh / eb, 1.16, 0.01);
  // herb garden: +4% a second herb a level
  var G = A.newGame({ cls: 'warden', seed: 12 }); G.house = { garden: 4 };
  A.setTask(G, { type: 'gather', node: 'herb1', count: 1500 });
  var ge = run(G, 1500 * 3).filter(function (e) { return e.type === 'gather'; });
  var bonus = ge.filter(function (e) { return e.bonus; }).length / ge.length;
  assert.ok(bonus > 0.12 && bonus < 0.20, 'second herb ' + bonus);
  // max levels and the view
  S.house.trophy = 3; assert.strictEqual(A.buildRoom(S, 'trophy').why, 'max');
  assert.strictEqual(A.buildRoom(S, 'nope').why, 'unknown');
  var hv = A.houseView(S); assert.strictEqual(hv.rooms.length, 13); assert.strictEqual(hv.bagSize, A.bagSize(S));
  assert.strictEqual(D.ROOMS.shrine.max, 6);
});

test('loadouts: save up to 5 (gear, talents, companion), apply in one call (missing items reported), delete, auto-switch per task type live and offline; a worn loadout follows automatic upgrades', function () {
  var S = hero('stalker', 30, 5); S.settings.autoEquip = false;
  var bow1 = S.gear.weapon.id;
  A.learnTalent(S, 'stalker_a0'); A.learnTalent(S, 'stalker_a0'); A.learnTalent(S, 'stalker_a0'); A.learnTalent(S, 'stalker_a1'); A.learnTalent(S, 'stalker_a1');
  var build1 = JSON.parse(JSON.stringify(S.talents.ranks));
  var r = A.saveLoadout(S, 'Hunt'); assert.ok(r.ok); assert.strictEqual(r.i, 0);
  var bow2 = A.makeItem(S, 'bow', 2, 0, 5); S.items.push(bow2); A.equip(S, bow2.id);
  assert.strictEqual(S.curLoadout, null, 'a manual change leaves the loadout');
  S.coins = 1e6; A.resetTalents(S); A.learnTalent(S, 'stalker_c0'); A.learnTalent(S, 'stalker_c0');
  A.setPet(S, 'hawk');
  A.saveLoadout(S, 'Woods');
  var a = A.applyLoadout(S, 0);
  assert.ok(a.ok); assert.deepStrictEqual(a.equipped, ['weapon']); assert.strictEqual(S.gear.weapon.id, bow1);
  assert.strictEqual(a.talents, true); assert.deepStrictEqual(S.talents.ranks, build1); assert.strictEqual(S.pet.fam, 'wolf');
  assert.ok(S.items.some(function (it) { return it.id === bow2.id; })); assert.strictEqual(S.curLoadout, 0);
  // missing gear is skipped and reported
  A.salvage(S, bow2.id);
  var b = A.applyLoadout(S, 1);
  assert.deepStrictEqual(b.missing.map(function (m) { return m.slot; }), ['weapon']); assert.strictEqual(S.gear.weapon.id, bow1);
  assert.strictEqual(b.talents, true); assert.strictEqual(S.pet.fam, 'hawk');
  // a build the hero can't afford any more is not applied
  S.hero.lvl = 10; assert.strictEqual(A.applyLoadout(S, 0).talents, 'invalid'); S.hero.lvl = 30;
  // up to 5; delete keeps the auto choices pointing at the same loadouts
  A.saveLoadout(S, 'c'); A.saveLoadout(S, 'd'); A.saveLoadout(S, 'e');
  assert.strictEqual(A.saveLoadout(S, 'f').why, 'full');
  assert.ok(A.saveLoadout(S, 'e2', 4).ok); assert.strictEqual(S.loadouts[4].name, 'e2');
  A.setAutoLoadout(S, 'gather', 4); A.setAutoLoadout(S, 'craft', 2);
  assert.strictEqual(A.setAutoLoadout(S, 'dance', 1).why, 'kind'); assert.strictEqual(A.setAutoLoadout(S, 'fight', 9).why, 'none');
  A.deleteLoadout(S, 2);
  assert.strictEqual(S.autoLoadout.gather, 3); assert.strictEqual(S.autoLoadout.craft, null); assert.strictEqual(S.loadouts.length, 4);
  assert.strictEqual(A.loadoutView(S).list.length, 4);
  // auto-switch: a gathering task wears the gathering loadout, a fight the fighting one
  var T = hero('stalker', 30, 6); T.settings.autoEquip = false;
  var fightBow = T.gear.weapon.id;
  A.saveLoadout(T, 'Fight');
  var gb = A.makeItem(T, 'bow', 1, 0, 1); T.items.push(gb); A.equip(T, gb.id);
  A.learnTalent(T, 'stalker_c0');
  A.saveLoadout(T, 'Gather');
  A.setAutoLoadout(T, 'fight', 0); A.setAutoLoadout(T, 'gather', 1);
  A.applyLoadout(T, 0);
  A.setTask(T, { type: 'gather', node: 'log1' });
  var E = run(T, 5);
  assert.ok(E.some(function (e) { return e.type === 'loadout' && e.auto && e.i === 1; }));
  assert.strictEqual(T.gear.weapon.id, gb.id); assert.strictEqual(T.talents.ranks.stalker_c0, 1);
  A.setTask(T, { type: 'fight', zone: 'saltmarrow' }); run(T, 5);
  assert.strictEqual(T.gear.weapon.id, fightBow); assert.strictEqual(T.curLoadout, 0);
  // offline too
  A.setTask(T, { type: 'gather', node: 'log1' });
  A.offline(T, 60);
  assert.strictEqual(T.curLoadout, 1); assert.strictEqual(T.gear.weapon.id, gb.id);
  // a worn loadout follows an automatic upgrade (a quest reward weapon worn by auto-wear)
  var U = A.newGame({ cls: 'warden', seed: 3 });
  A.saveLoadout(U, 'Main');
  U.quests.active.bramblewood_q1 = [6];
  var QE = A.step(U, 0.01), qd = QE.find(function (e) { return e.type === 'questDone'; });
  assert.strictEqual(qd.item.to, 'worn'); assert.strictEqual(U.loadouts[0].gear.weapon, qd.item.id);
});

test('save migration v2 -> v3: quests open for the zones reached, talents start empty with the level\'s points, no ranks, rooms or loadouts; the game runs on and round-trips', function () {
  var S = hero('hex', 37, 9); fightTask(S); run(S, 300);
  var o = JSON.parse(A.serialize(S)); o.v = 2; var st = o.state; st.v = 2;
  ['quests', 'titles', 'title', 'talents', 'temper', 'temperTools', 'house', 'loadouts', 'autoLoadout', 'curLoadout'].forEach(function (k) { delete st[k]; });
  delete st.stats.quests; delete st.stats.questlines;
  var T = A.deserialize(JSON.stringify(o));
  assert.strictEqual(T.v, C.saveVersion); assert.ok(C.saveVersion >= 3); assert.strictEqual(T.migratedFrom, 2);
  var reached = D.ZONES.filter(function (Z) { return Z.min <= 37; }).map(function (Z) { return Z.id + '_q1'; }).sort();
  assert.deepStrictEqual(Object.keys(T.quests.active).sort(), reached);
  assert.deepStrictEqual(T.talents, { ranks: {}, resets: 0, bonus: 0 }); assert.strictEqual(A.talentView(T).free, A.levelTalentPoints(37));
  assert.deepStrictEqual(T.temper, {}); assert.deepStrictEqual(T.temperTools, {}); assert.deepStrictEqual(T.house, {});
  assert.deepStrictEqual(T.loadouts, []); assert.deepStrictEqual(T.autoLoadout, { fight: null, gather: null, craft: null });
  assert.deepStrictEqual(T.titles, []); assert.strictEqual(T.stats.quests, 0);
  assert.strictEqual(T.coins, st.coins); assert.strictEqual(T.rng, st.rng); assert.strictEqual(T.hero.lvl, 37);
  assert.deepStrictEqual(T.gear, st.gear); assert.deepStrictEqual(T.items, st.items);
  assert.ok(run(T, 600).some(function (e) { return e.type === 'foeDeath'; }));
  assert.deepStrictEqual(JSON.parse(A.serialize(A.deserialize(A.serialize(T)))), JSON.parse(A.serialize(T)));
  // a v3 save keeps its v3 fields
  A.talentAuto(T); T.house.vault = 2; T.temper.weapon = 3; A.saveLoadout(T, 'x'); A.setAutoLoadout(T, 'fight', 0);
  var U = A.deserialize(A.serialize(T));
  assert.deepStrictEqual(U.talents, T.talents); assert.deepStrictEqual(U.house, T.house); assert.deepStrictEqual(U.temper, T.temper);
  assert.deepStrictEqual(U.loadouts, T.loadouts); assert.deepStrictEqual(U.autoLoadout, T.autoLoadout);
});

test('offline with talents, tempering and the house: agrees with live play within 10%', function () {
  [['vow', 60], ['pyro', 45], ['stalker', 80]].forEach(function (c) {
    var live = { kills: 0, xp: 0, coins: 0 }, off = { kills: 0, xp: 0, coins: 0 };
    [91, 92].forEach(function (seed) {
      var L = hero(c[0], c[1], seed); L.settings.autoEquip = false; L.bag['pot' + D.tierFor(c[1])] = 500;
      L.talents.bonus = 4; A.talentAuto(L);
      D.SLOTS.forEach(function (sl) { L.temper[sl] = Math.floor((c[1] - 24) / 4); });
      L.house = { armoury: 3, kennel: 3, library: 3, hearth: 3, larder: 3, trophy: 2 };
      var O = A.clone(L);
      fightTask(L); fightTask(O);
      var l = A.newSummary(L, 0, 0); A.absorb(l, run(L, 2 * 3600), L);
      var o = A.offline(O, 2 * 3600);
      for (var k in live) { live[k] += l[k]; off[k] += o[k]; }
    });
    for (var k in live) {
      var r = off[k] / live[k];
      assert.ok(r > 0.90 && r < 1.10, c.join(' ') + ' ' + k + ' live ' + live[k] + ' offline ' + off[k]);
    }
  });
});

// ---------------------------------------------------------------- v4: the simulated realm
var RI = A._internal;
function realmGame(seed, o) { return A.newGame(Object.assign({ cls: 'warden', seed: seed == null ? 3 : seed, now: Date.UTC(2026, 11, 21, 12), tz: 0 }, o || {})); }
function adv(S, secs) { return A.realmAdvance(S, secs, [], false); }

test('realm rivals: 40 from the seed (5 of each class, factions, personalities), the same seed gives the same realm', function () {
  var S = realmGame(3), T = realmGame(3), U = realmGame(4);
  var rv = RI.realmData(S).rivals;
  assert.strictEqual(rv.length, 40);
  assert.deepStrictEqual(rv.map(function (r) { return r.name; }), RI.realmData(T).rivals.map(function (r) { return r.name; }));
  assert.notDeepStrictEqual(rv.map(function (r) { return r.name; }), RI.realmData(U).rivals.map(function (r) { return r.name; }));
  var names = {}, per = {}, kinds = {};
  rv.forEach(function (r) {
    assert.ok(!names[r.given], 'unique given name ' + r.given); names[r.given] = 1;
    per[r.people] = (per[r.people] || 0) + 1; kinds[r.kind] = (kinds[r.kind] || 0) + 1;
    assert.strictEqual(PAIRS[r.cls], r.people);
    assert.strictEqual(r.faction, D.PEOPLES[r.people].faction);
    assert.ok(r.fav.length >= 2 && r.fav.length <= 3);
    assert.ok(r.fav.some(function (t) { return D.TRADES[t].kind === 'gather'; }) && r.fav.some(function (t) { return D.TRADES[t].kind === 'craft'; }));
  });
  D.PEOPLE_IDS.forEach(function (p) { assert.strictEqual(per[p], 5); });
  assert.deepStrictEqual(kinds, { casual: 14, steady: 14, fast: 9, nolife: 3 });
  // a realm from before v5 keeps its rivals: all but the class is as v4 made it (hash of v4's own list for this seed)
  var h = 5381, s = JSON.stringify(rv.map(function (r) { return Object.assign({}, r, { cls: 0 }); }));
  for (var i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  assert.strictEqual(h, 1050489813);
});

test('realm rivals: closed-form progress by realm time, never going back; plausible rates by personality; trade caps', function () {
  var S = realmGame(5), rv = RI.realmData(S).rivals, day = 86400;
  rv.forEach(function (r) {
    var last = 0, lastT = {};
    for (var t = 0; t <= 60 * day; t += day / 4) {
      var sn = RI.rivalSnap(r, t);
      assert.ok(sn.lvl >= last, r.name + ' level went back'); last = sn.lvl;
      for (var k in sn.trades) {
        assert.ok(sn.trades[k] >= (lastT[k] || 0), 'trade went back');
        lastT[k] = sn.trades[k];
        assert.ok(sn.trades[k] <= Math.min(100, sn.lvl + (sn.lvl < 10 ? 15 : 30)), 'trade over the cap');
      }
    }
  });
  function avgLvl(kind, t) { var a = rv.filter(function (r) { return r.kind === kind; }); return a.reduce(function (s, r) { return s + RI.rivalSnap(r, t).lvl; }, 0) / a.length; }
  var w = 7 * day;
  assert.ok(avgLvl('nolife', w) > avgLvl('fast', w) && avgLvl('fast', w) > avgLvl('steady', w) && avgLvl('steady', w) > avgLvl('casual', w));
  assert.ok(avgLvl('nolife', w) >= 50 && avgLvl('nolife', w) <= 65, 'no-lifers after a week ' + avgLvl('nolife', w));
  assert.ok(avgLvl('casual', w) < 25, 'casuals after a week ' + avgLvl('casual', w));
  assert.deepStrictEqual(RI.rivalSnap(rv[7], 12345), RI.rivalSnap(rv[7], 12345));
  // the hours-to-level table is the hero's: a skill-1 rival with 153 play hours is level 60
  var r0 = Object.assign({}, rv[0], { skill: 1 });
  assert.strictEqual(RI.rivalLevel(r0, 153), 60); assert.strictEqual(RI.rivalLevel(r0, 9.5), 20);
  // rare beasts and collectibles at plausible rates (a few a week for the keenest)
  var nl = rv.filter(function (r) { return r.kind === 'nolife'; })[0], sn2 = RI.rivalSnap(nl, w);
  assert.ok(sn2.rares >= 2 && sn2.rares <= 30, 'rares ' + sn2.rares); assert.ok(sn2.coll >= 1 && sn2.coll <= 15, 'collectibles ' + sn2.coll);
});

test('realm feed: rival milestones, trade and faction talk by channel, deterministic, a ring buffer; "heroes active" by the hour; the player only echoes', function () {
  var S = realmGame(7), T = realmGame(7);
  adv(S, 3 * 86400); adv(T, 86400); adv(T, 2 * 86400);
  assert.deepStrictEqual(S.realm.feed, T.realm.feed);
  assert.strictEqual(S.realm.feed.length, C.feedSize);
  assert.ok(S.realm.feedN > 500, 'feed lines in 3 days ' + S.realm.feedN);
  var g = A.realmFeed(S, 'general'), tr = A.realmFeed(S, 'trade');
  assert.ok(g.length > 0 && g.every(function (f) { return f.ch === 'general'; }));
  assert.ok(tr.length > 0 && tr.every(function (f) { return f.ch === 'trade'; }));
  // war talk once a campaign runs (day 2 onwards): the faction channel shows the player's faction and war news
  var fa = realmGame(7); var Ef = []; A.realmAdvance(fa, 5 * 86400, Ef, false);
  assert.ok(Ef.some(function (e) { return e.type === 'feed' && e.ch === 'faction'; }), 'faction lines');
  // a "reached level N" line is true: that rival has level N at the line's time
  var rv = RI.realmData(S).rivals, checked = 0;
  S.realm.feed.forEach(function (f) {
    var m = /^(.+?) (reached level|is now level|hit level) (\d+)/.exec(f.msg) || /^Level (\d+) for (.+)\. Well/.exec(f.msg);
    if (!m || /'s /.test(m[0])) return;
    var nm = m[2] && /level/.test(m[2]) ? m[1] : m[2], L = m[2] && /level/.test(m[2]) ? +m[3] : +m[1];
    var r = rv.filter(function (x) { return x.name === nm; })[0];
    assert.ok(r, 'a rival ' + nm);
    assert.strictEqual(RI.rivalLevel(r, RI.rivalHours(r, f.t)), L);
    checked++;
  });
  assert.ok(checked > 0, 'level lines checked');
  // heroes active: busy in the evening, quiet before dawn (local time from the clock and the offset)
  A.syncClock(S, Date.UTC(2026, 11, 22, 20), 0); var eve = A.heroesActive(S);
  A.syncClock(S, Date.UTC(2026, 11, 22, 5), 0); var dawn = A.heroesActive(S);
  assert.ok(eve.count > dawn.count * 2, eve.count + ' vs ' + dawn.count); assert.strictEqual(eve.hour, 20);
  var ne = 0, nd = 0;
  for (var q = 0; q < 6; q++) {
    A.syncClock(S, Date.UTC(2026, 11, 22, 20, q * 10), 0); ne += A.heroesActive(S).named.length;
    A.syncClock(S, Date.UTC(2026, 11, 22, 5, q * 10), 0); nd += A.heroesActive(S).named.length;
  }
  assert.ok(ne > nd * 1.5, 'named rivals about: evening ' + ne + ', dawn ' + nd);
  A.syncClock(S, Date.UTC(2026, 11, 22, 5), -15 * 60);   // UTC+15: 20:00 local
  assert.strictEqual(A.heroesActive(S).hour, 20);
  // the player cannot post: it goes to the log as "You say"
  assert.ok(A.realmSay(S, '  hello   realm ').ok);
  assert.ok(/You say: hello realm/.test(S.log[S.log.length - 1].msg));
  assert.strictEqual(A.realmSay(S, '').ok, false);
  assert.ok(A.realmFeed(S, 'story').some(function (f) { return /You say/.test(f.msg); }));
  // the feed comes out as events in step (for the log's realm channels)
  var E = A.step(S, 3600);
  assert.ok(E.some(function (e) { return e.type === 'feed' && e.ch && e.msg; }));
});

test('market: prices drift within bounds and move with the player\'s own trades; instant sell and buy with the fee; book and recent trades', function () {
  var S = realmGame(9, { cls: 'vow' }), base = D.MATS.bar3.value * C.mkBase;
  var lo = Infinity, hi = 0;
  for (var d = 0; d < 30 * 24; d++) { var p = A.marketPrice(S, 'bar3', d * 3600); lo = Math.min(lo, p); hi = Math.max(hi, p); }
  assert.ok(lo >= base * 0.6 && hi <= base * 1.65, lo + '..' + hi + ' base ' + base);
  assert.ok(hi / lo > 1.1, 'prices move');
  S.bag.bar3 = 50;
  var mid = A.marketPrice(S, 'bar3'), dep = A.marketDepth('bar3'), c0 = S.coins;
  var r = A.marketSell(S, 'bar3', 20);
  var avg = mid * (1 - C.mkSpread) * Math.exp(-0.5 * C.mkImpact * 20 / dep);
  assert.ok(r.ok); assert.strictEqual(r.coins, Math.round(20 * avg * (1 - C.mkFee))); assert.strictEqual(S.coins - c0, r.coins);
  assert.strictEqual(S.bag.bar3, 30); assert.strictEqual(S.stats.marketSold, 20);
  near(r.fee, 20 * avg * C.mkFee, 1);
  assert.ok(A.marketPrice(S, 'bar3') < mid, 'selling pushes the price down');
  // ... and the push fades (half-life 6 h)
  var p0 = S.realm.market.p.bar3;
  adv(S, 3 * 86400);
  var left = S.realm.market.p.bar3 * Math.pow(0.5, (S.realm.t - S.realm.market.pt.bar3) / C.mkHalfLife);
  assert.ok(Math.abs(left) < Math.abs(p0) / 1000);
  S.coins = 100000; S.trades.smithing.lvl = 10;
  var b = A.marketBuy(S, 'bar3', 10);
  assert.ok(b.ok && b.price > A.marketPrice(S, 'bar3') * (1 - C.mkSpread)); assert.strictEqual(S.bag.bar3, 40);
  var poor = A.clone(S); poor.coins = 0; assert.strictEqual(A.marketBuy(poor, 'bar3', 10).why, 'coins');
  assert.strictEqual(A.marketSell(S, 'mark', 1).why, 'unknown'); assert.strictEqual(A.marketSell(S, 'bar9', 1).why, 'none');
  var V = A.marketView(S, 'bar3');
  assert.strictEqual(V.book.asks.length, 5); assert.ok(V.book.asks[0].price > V.book.bids[0].price);
  assert.ok(V.recent.length > 0 && V.recent.some(function (t) { return t.you; })); assert.ok(V.history.length >= 24);
  var all = A.marketView(S);
  assert.ok(all.items.length > 200 && all.items.every(function (it) { return it.price > 0 && !D.MARKET_EXCLUDE[it.key]; }));
});

test('market: a limited stock of everything: shared by buying at once and buy orders, dearer as it empties, full again after a day, more when the player sells', function () {
  var S = realmGame(21), k = 'ore3', mx = C.mkStock.ore; S.coins = 1e9; S.trades.mining.lvl = 10;
  var V = A.marketView(S, k); assert.strictEqual(V.stock, mx); assert.strictEqual(V.book.asks.reduce(function (a, o) { return a + o.n; }, 0), mx);
  var few = A.marketQuote(S, k, 1).price, q = A.marketQuote(S, k, 1e6), r = A.marketBuy(S, k, 1e6);
  assert.ok(r.ok); assert.strictEqual(r.n, mx); assert.strictEqual(r.cost, q.cost); assert.strictEqual(S.bag[k], mx); assert.ok(r.cost > few * mx * 1.1, 'no dearer in bulk');
  assert.strictEqual(A.marketBuy(S, k, 1).why, 'sold out'); assert.strictEqual(A.marketView(S).items.filter(function (i) { return i.key === k; })[0].stock, 0);
  assert.strictEqual(A.marketView(S, 'ore4').stock, mx, 'another item is not touched');
  // what the player sells can be bought back
  A.marketSell(S, k, 30); assert.strictEqual(A.marketView(S, k).stock, 30); A.marketBuy(S, k, 30);
  // half a day fills half; a full day all, never more
  var H = A.deserialize(A.serialize(S)); adv(H, 43200); near(A.marketView(H, k).stock, mx / 2, 2); adv(H, 3 * 86400); assert.strictEqual(A.marketView(H, k).stock, mx);
  // buy orders draw on the same shelf, live and away
  var O = A.clone(S); assert.ok(A.marketOrder(O, k, 5000, 1000).ok); var b0 = O.bag[k]; A.offline(O, 12 * 3600); var got = O.bag[k] - b0; assert.ok(got > mx * 0.4 && got <= mx * 0.55, 'the order brought ' + got + ' in half a day');
  // a save from before has no list of what is gone
  delete S.realm.market.out; assert.strictEqual(A.marketView(A.deserialize(A.serialize(S)), k).stock, mx);
});

test('market: only what the hero could gather, make or win is sold to them; selling is free', function () {
  var S = realmGame(23); S.coins = 1e8; S.hero.lvl = 9; for (var t in S.trades) S.trades[t].lvl = 9;
  function why(k) { var X = A.clone(S), a = A.marketBuy(X, k, 1), b = A.marketOrder(X, k, 1, 1); assert.strictEqual(a.ok, b.ok, k); assert.strictEqual(a.ok, !A.marketView(S, k).lock); return a.ok ? '' : a.why; }
  ['ore2', 'bar2', 'plank1', 'food2', 'gem2', 'ess2', 'fang'].forEach(function (k) { assert.strictEqual(why(k), '', k); });
  ['ore3', 'bar3', 'gem3', 'ess3', 'resin', 'wyrd', 'bar12'].forEach(function (k) { assert.strictEqual(why(k), 'cannot make', k); });
  S.trades.mining.lvl = 10; assert.strictEqual(why('ore3'), ''); assert.strictEqual(why('gem3'), ''); assert.strictEqual(why('bar3'), 'cannot make');
  assert.deepStrictEqual(A.marketNeed(S, 'bar3'), { trade: 'smithing', lvl: 10, have: 9 }); assert.deepStrictEqual(A.marketNeed(S, 'resin'), { trade: null, lvl: 10, have: 9 });
  S.hero.lvl = 10; assert.strictEqual(why('resin'), ''); assert.strictEqual(why('ess3'), '');
  S.bag.bar3 = 5; assert.ok(A.marketSell(S, 'bar3', 2).ok); assert.ok(A.marketList(S, 'bar3', 2, 10).ok);
  S.hero.lvl = 100; for (t in S.trades) S.trades[t].lvl = 100; A.marketKeys().forEach(function (k) { assert.strictEqual(A.marketNeed(S, k), null, k); });
});

test('market: listings sell over time when competitive (live and offline), buy orders fill, cancel returns goods / coins; gear listings and offers', function () {
  var S = realmGame(11, { cls: 'vow' });
  S.bag.bar1 = 100; S.bag.ore1 = 100;
  var mid = A.marketPrice(S, 'bar1');
  var L1 = A.marketList(S, 'bar1', 20, Math.round(mid * 0.95 * 100) / 100);
  var L2 = A.marketList(S, 'ore1', 20, A.marketPrice(S, 'ore1') * 1.4);   // too dear: never sells
  assert.ok(L1.ok && L2.ok); assert.strictEqual(S.bag.bar1, 80);
  var c0 = S.coins;
  var E = A.step(S, 15 * 60);
  assert.ok(E.some(function (e) { return e.type === 'marketSale'; }));
  assert.ok(!S.realm.market.listings.some(function (l) { return l.id === L1.id; }), 'the fair listing sold out');
  var price = L1.listing.price;
  assert.strictEqual(S.coins - c0, Math.floor(20 * price * (1 - C.mkFee) + 1e-9));
  assert.strictEqual(S.realm.market.listings.filter(function (l) { return l.id === L2.id; })[0].left, 20);
  assert.ok(A.marketCancel(S, L2.id).ok); assert.strictEqual(S.bag.ore1, 100);
  // a buy order: coins held, goods come in over time; cancel refunds the rest
  var c1 = S.coins, bp = Math.round(A.marketPrice(S, 'plank1') * 1.07 * 100) / 100;
  S.coins += 10000; c1 = S.coins;
  var B = A.marketOrder(S, 'plank1', 300, bp);
  assert.ok(B.ok); assert.strictEqual(c1 - S.coins, Math.ceil(300 * bp));
  A.step(S, 10 * 60);
  var got = S.bag.plank1 || 0;
  assert.ok(got > 0 && got < 300, 'part filled ' + got);
  var rf = A.marketCancel(S, B.id);
  assert.strictEqual(rf.refund, Math.ceil(300 * bp) - Math.ceil(got * bp - 1e-9));
  // offline: a listing fills while away and is in the summary
  var O = A.clone(S);
  A.marketList(O, 'bar1', 40, Math.round(A.marketPrice(O, 'bar1') * 0.97 * 100) / 100);
  var sum = A.offline(O, 3600);
  assert.strictEqual(sum.realm.marketSold.bar1, 40); assert.ok(sum.realm.marketCoins > 0);
  for (var i = 0; i < C.mkMaxOrders; i++) A.marketList(O, 'bar1', 1, 999);
  assert.strictEqual(A.marketList(O, 'bar1', 1, 999).why, 'full');
  // gear: a listing at a fair price sells within hours; a dear one does not; gear offers can be bought
  var G = realmGame(12);
  G.items.push(A.makeItem(G, 'sword', 1, 1, 3)); G.items.push(A.makeItem(G, 'sword', 1, 1, 3));
  var f1 = A.marketListGear(G, G.items[0].id, 1), it2 = G.items[0];
  var f2 = A.marketListGear(G, it2.id, 100000);
  assert.ok(f1.ok && f1.sellAt != null && f2.ok && f2.sellAt == null);
  assert.strictEqual(G.items.length, 0);
  var cg = G.coins; adv(G, 3 * 3600);
  assert.strictEqual(G.coins - cg, Math.round(1 * (1 - C.mkFee)));
  assert.strictEqual(G.realm.market.gear.length, 1);
  assert.strictEqual(A.marketView(G).offers.length, C.mkGearOffers);
  var off = A.marketView(G).offers[0]; G.coins = off.price;
  var bg = A.marketBuyGear(G, 0);
  assert.ok(bg.ok); assert.strictEqual(G.coins, 0); assert.strictEqual(G.items[G.items.length - 1].id, off.item.id);
  assert.ok(off.item.rar >= 1, 'offers are Fine or better');
});

test('guild orders: a board of 4 that refreshes on a timer; part and full deliveries pay coins, guild tokens and standing; standing levels add perks', function () {
  var S = realmGame(13), O = S.realm.orders;
  assert.strictEqual(O.board.length, 4);
  var T = realmGame(13);
  assert.deepStrictEqual(O.board, T.realm.orders.board, 'deterministic');
  var o = O.board[0];
  assert.ok(o.n > 0 && o.coins > 0 && o.tokens > 0 && o.standing > 0 && o.until > S.realm.t);
  assert.strictEqual(A.fillOrder(S, o.id).why, 'none');
  S.bag[o.key] = o.n;
  var p = A.fillOrder(S, o.id, 1);
  assert.ok(p.ok && !p.done && p.given === 1);
  var c0 = S.coins;
  var r = A.fillOrder(S, o.id);
  assert.ok(r.done); assert.strictEqual(S.coins - c0, o.coins); assert.strictEqual(S.bag.gtoken, o.tokens);
  assert.strictEqual(O.standing, o.standing); assert.strictEqual(S.stats.ordersFilled, 1);
  assert.strictEqual(O.board.length, 3);
  assert.ok(r.events.some(function (e) { return e.type === 'orderDone'; }));
  // the board refills at the next refresh; orders past their deadline go
  adv(S, C.ordRefresh);
  assert.strictEqual(O.board.length, 4);
  adv(S, 25 * 3600);
  assert.ok(O.board.every(function (x) { return x.until > S.realm.t; }));
  // standing: 500 points is level 3 (+1 order on the board)
  O.standing = 499; S.bag[O.board[0].key] = 999;
  var st = A.fillOrder(S, O.board[0].id);
  assert.ok(st.events.some(function (e) { return e.type === 'standing' && e.level === 3; }));
  assert.strictEqual(A.orderView(S).slots, 5); assert.strictEqual(O.board.length, 5);
  assert.strictEqual(A.orderView(S).standing.name, D.STANDING[3].name);
  // harder orders pay more per item
  var plain = [], grand = [];
  for (var k = 1; k < 400; k++) { var x = RI.makeOrder(S, k); (x.diff === 'plain' ? plain : x.diff === 'grand' ? grand : []).push(x.coins / x.n / D.MATS[x.key].value); }
  function mean(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
  assert.ok(mean(grand) > mean(plain));
});

test('guild orders ask for what the hero\'s own trades can make: the tier by the trade\'s level, at most the hero\'s; hard ones one above; a hero with untrained trades gets tier 1', function () {
  function lvOf(o) { var k = o.key.replace(/^gem/, 'ore'), X = D.NODES[k] || D.RECIPES[k]; return { need: X.lvl, trade: X.trade }; }
  function all(S) { var a = []; for (var k = 1; k <= 400; k++) a.push(RI.makeOrder(S, k)); return a; }
  var S = realmGame(13); S.hero.lvl = 22; D.TRADE_IDS.forEach(function (t, i) { S.trades[t].lvl = 3 + i % 5; }); S.trades.smithing.lvl = 60;
  all(S).forEach(function (o) {
    var x = lvOf(o), T = D.TIERS[o.tier - 1];
    if (!o.hard) assert.ok(x.need <= S.trades[x.trade].lvl, o.key); else assert.ok(o.tier <= 6 && (x.trade === 'smithing' || o.tier <= 3), o.key);
    assert.ok(o.tier <= D.tierFor(22) + (o.hard ? 1 : 0) && T);
    assert.ok(o.coins >= Math.round(o.n * D.MATS[o.key].value * 1.8) , 'pay follows the tier');
  });
  assert.ok(all(S).some(function (o) { return o.key === 'bar' + D.tierFor(22); }), 'a trade past the hero\'s tier: the hero\'s tier');
  var F = realmGame(13); F.hero.lvl = 40;
  var f = all(F); f.forEach(function (o) { assert.ok(o.tier === 1 || o.hard && o.tier === 2, o.key); if (!o.hard) assert.ok(lvOf(o).need <= 1, o.key); });
  // the top: as before
  var Z = realmGame(13); Z.hero.lvl = 100; D.TRADE_IDS.forEach(function (t) { Z.trades[t].lvl = 100; });
  assert.ok(all(Z).every(function (o) { return o.tier >= 11; }));
});

test('token exchange: costs, weekly stock (resets), once-only titles and looks, bag and offline charms with caps, level gates', function () {
  var S = realmGame(15);
  S.bag.gtoken = 1000; S.bag.warbond = 1000;
  var t = D.tierFor(S.hero.lvl);
  var r = A.exchangeBuy(S, 'x_might');
  assert.ok(r.ok); assert.strictEqual(S.bag['might' + t], 1); assert.strictEqual(S.bag.gtoken, 994);
  for (var i = 1; i < 5; i++) assert.ok(A.exchangeBuy(S, 'x_might').ok);
  assert.strictEqual(A.exchangeBuy(S, 'x_might').why, 'sold out');
  adv(S, C.exchWeek);
  assert.ok(A.exchangeBuy(S, 'x_might').ok, 'a new week restocks');
  assert.strictEqual(A.exchangeBuy(S, 'x_wyrd').why, 'level');
  S.hero.lvl = 50; assert.ok(A.exchangeBuy(S, 'x_wyrd').ok); assert.strictEqual(S.bag.wyrd, 1);
  var b0 = A.bagSize(S); assert.ok(A.exchangeBuy(S, 'x_strap').ok); assert.strictEqual(A.bagSize(S), b0 + 2);
  assert.strictEqual(A.exchangeBuy(S, 'x_strap').why, 'sold out');
  var o0 = A.offlineCap(S); assert.ok(A.exchangeBuy(S, 'x_hourglass').ok); assert.strictEqual(A.offlineCap(S), o0 + 3600);
  S.realm.offlineH = C.offlinePlusMax; adv(S, C.exchWeek); assert.strictEqual(A.exchangeBuy(S, 'x_hourglass').why, 'max');
  assert.ok(A.exchangeBuy(S, 'x_t_banner').ok); assert.ok(S.titles.indexOf('title_x_bannersworn') >= 0); assert.ok(A.setTitle(S, 'title_x_bannersworn').ok);
  assert.strictEqual(A.exchangeBuy(S, 'x_t_banner').why, 'owned');
  assert.ok(A.exchangeBuy(S, 'x_pet_ashwolf').ok); assert.ok(S.realm.unlocks.indexOf('pet_ashwolf') >= 0);
  var cr = A.exchangeBuy(S, 'x_crate'); assert.ok(cr.ok && cr.crate.coins > 0);
  var poor = realmGame(15); assert.strictEqual(A.exchangeBuy(poor, 'x_might').why, 'tokens'); assert.strictEqual(A.exchangeBuy(poor, 'x_crate').why, 'warbonds');
  var V = A.exchangeView(S);
  assert.strictEqual(V.items.length, D.EXCHANGE.length); assert.ok(V.items.every(function (x) { return x.cost > 0 && (x.cur === 'gtoken' || x.cur === 'warbond'); }));
  assert.ok(S.stats.exchangeBought > 8);
  assert.strictEqual(A.exchangeBuy(S, 'nope').why, 'unknown');
});

test('war effort: a week-long campaign every 3 weeks; rivals of both factions add up; turn-ins give warbonds and track crates; the outcome is settled (live and offline); the winner\'s mount', function () {
  var S = realmGame(17);
  assert.strictEqual(A.warView(S).active, false); assert.strictEqual(A.warView(S).nextIn, C.warFirst);
  var E = []; A.realmAdvance(S, C.warFirst + 60, E, false);
  assert.ok(E.some(function (e) { return e.type === 'warStart'; }));
  var V = A.warView(S);
  assert.ok(V.active && V.cats.length === 4 && V.left > C.warLength - 120);
  var p1 = V.progress.hearth; adv(S, 3 * 86400);
  assert.ok(A.warView(S).progress.hearth > p1);
  assert.strictEqual(A.warTurnIn(S, 'mark', 1).why, 'not wanted');
  var W = S.realm.war.cur;
  W.cats.forEach(function (cat) { var key = D.WAR_CATS[cat].kinds[0] + '1'; S.bag[key] = Math.ceil(W.goal[S.faction][cat] * 2 / D.MATS[key].value); });
  var res = W.cats.map(function (cat) { return A.warTurnIn(S, D.WAR_CATS[cat].kinds[0] + '1'); });
  assert.ok(res.every(function (r) { return r.ok; }));
  assert.strictEqual(W.tier, 8); assert.ok(S.bag.warbond > 0);
  assert.strictEqual(S.bag.warbond, Math.floor(W.points * C.warBondK / W.U));
  assert.strictEqual(res.reduce(function (a, r) { return a + r.crates.length; }, 0), 8);
  assert.ok(A.warView(S).progress[S.faction] >= 1.49);
  var sum = A.offline(S, 5 * 86400);
  assert.strictEqual(sum.realm.war.length, 1); assert.strictEqual(sum.realm.war[0].won, true);
  assert.deepStrictEqual(S.realm.mounts, [D.REALM_MOUNTS[S.faction].id]); assert.strictEqual(S.stats.warWins, 1);
  assert.strictEqual(S.realm.war.cur, null); assert.strictEqual(S.realm.war.history.length, 1);
  assert.strictEqual(A.warTurnIn(S, 'bar1', 1).why, 'no campaign');
  // without the player, the outcome is the rivals' (deterministic: same seed, same winner)
  var T = realmGame(19), U = realmGame(19);
  adv(T, C.warFirst + C.warLength + 120); adv(U, C.warFirst + 3600); adv(U, C.warLength);
  assert.deepStrictEqual(T.realm.war.history, U.realm.war.history);
  assert.ok(T.realm.war.history[0].mine > 0.5 && T.realm.war.history[0].theirs > 0.5);
  adv(T, C.warCycle - C.warLength);
  assert.ok(T.realm.war.cur && T.realm.war.cur.c === 1);
  assert.strictEqual(T.realm.war.cur.start, C.warFirst + C.warCycle);
});

test('leaderboards: the player ranked among the rivals (top 10 and own rank) for hero level, each trade and records', function () {
  var S = realmGame(21);
  adv(S, 5 * 86400);
  var B = A.leaderboard(S, 'level');
  assert.strictEqual(B.top.length, 10); assert.strictEqual(B.total, 41);
  for (var i = 1; i < B.top.length; i++) assert.ok(B.top[i - 1].value >= B.top[i].value);
  assert.ok(B.you.rank > 10, 'a level-1 hero is far down: ' + B.you.rank);
  S.hero.lvl = 100;
  B = A.leaderboard(S, 'level');
  assert.strictEqual(B.you.rank, 1); assert.ok(B.top[0].you);
  S.trades.mining.lvl = 100;
  assert.strictEqual(A.leaderboard(S, 'mining').you.rank, 1);
  D.BOARDS.forEach(function (b) { var L = A.leaderboard(S, b.id); assert.ok(L && L.you.rank >= 1 && L.top.length === 10, b.id); });
  assert.strictEqual(A.leaderboard(S, 'nope'), null);
  var rv = A.rivalsView(S); assert.strictEqual(rv.length, 40); assert.ok(rv.every(function (r) { return r.lvl >= 1 && r.fav.length >= 2; }));
});

test('realm-first titles: the player claims one by getting there first; a rival claims it at its time and then it is gone', function () {
  var S = realmGame(23);
  var F = RI.firstTimes(S);
  D.REALM_FIRST_IDS.forEach(function (id) { assert.ok(F[id] && F[id].t > 3 * 86400, id + ' falls to a rival only after days: ' + (F[id] && F[id].t)); });
  assert.ok(F.rf_lvl60.t < F.rf_lvl100.t && F.rf_lvl100.t < F.rf_trades.t);
  S.hero.lvl = 60;
  var E = A.realmChecks(S);
  assert.ok(E.some(function (e) { return e.type === 'realmFirst' && e.you && e.id === 'rf_lvl60'; }));
  assert.strictEqual(S.realm.firsts.rf_lvl60.who, 'you'); assert.ok(S.titles.indexOf('title_rf_lvl60') >= 0);
  assert.ok(A.setTitle(S, 'title_rf_lvl60').ok);
  assert.ok(S.realm.feed.some(function (f) { return /^Realm first!/.test(f.msg) && f.who === S.name; }));
  var T = realmGame(23), E2 = [];
  A.realmAdvance(T, F.rf_lvl60.t + 120, E2, false);
  assert.ok(E2.some(function (e) { return e.type === 'realmFirst' && !e.you && e.id === 'rf_lvl60' && e.who === F.rf_lvl60.name; }));
  assert.strictEqual(T.realm.firsts.rf_lvl60.name, F.rf_lvl60.name);
  T.hero.lvl = 60; A.realmChecks(T);
  assert.notStrictEqual(T.realm.firsts.rf_lvl60.who, 'you'); assert.ok(T.titles.indexOf('title_rf_lvl60') < 0);
  var V = A.titlesView(T); assert.strictEqual(V.firsts.length, 9); assert.ok(V.firsts.filter(function (x) { return x.id === 'rf_lvl60'; })[0].holder);
  var U = realmGame(23); var sum = A.offline(U, F.rf_lvl60.t + 120);
  assert.ok(sum.realm.firsts.some(function (f) { return f.id === 'rf_lvl60' && !f.you; }));
});

test('daily tasks: no elites are asked of a hero below level 8 (the weakest elite is level 11, not to be beaten at 1-2, one time in ten at 3-4); from 8 they are', function () {
  function seen(L) {
    var n = 0;
    for (var s = 1; s <= 40; s++) {
      var S = A.newGame({ name: 'D', cls: 'warden', seed: s }); S.hero.lvl = L;
      A.syncClock(S, Date.UTC(2026, 11, 22, 9), 0); adv(S, 60); A.syncClock(S, Date.UTC(2026, 11, 23, 9), 0); adv(S, 60);
      assert.strictEqual(S.realm.daily.tasks.length, 3);
      if (S.realm.daily.tasks.some(function (t) { return t.id === 'elite'; })) n++;
    }
    return n;
  }
  assert.strictEqual(seen(1), 0); assert.strictEqual(seen(7), 0); assert.ok(seen(8) > 5);
});
test('daily tasks: 3 a real day picked by the date; done by play they pay coins and guild tokens; all three build a streak; a missed day resets it', function () {
  var S = realmGame(25), T = realmGame(25);
  assert.deepStrictEqual(A.dailyView(S).tasks.map(function (t) { return t.id; }), A.dailyView(T).tasks.map(function (t) { return t.id; }));
  var days = {};
  for (var d = 0; d < 6; d++) { A.syncClock(T, Date.UTC(2026, 11, 21 + d, 9), 0); adv(T, 60); days[A.dailyView(T).tasks.map(function (t) { return t.id; }).join()] = 1; }
  assert.ok(Object.keys(days).length >= 3, 'different days, different tasks');
  function doAll(G) {
    G.realm.daily.tasks.forEach(function (t) {
      if (t.id === 'slay') G.stats.zoneKills[t.zones[0]] = (G.stats.zoneKills[t.zones[0]] || 0) + t.n;
      else { var k = { elite: 'elites', gather: 'gathered', craft: 'crafted', order: 'ordersFilled', market: 'marketSold', coins: 'coins', war: 'warTurnIns' }[t.id]; G.stats[k] += t.n; }
    });
  }
  assert.strictEqual(A.dailyView(S).tasks.length, 3); assert.strictEqual(S.realm.daily.streak, 0);
  var tk0 = S.bag.gtoken || 0;
  doAll(S); var E = []; A.realmAdvance(S, 60, E, false);
  assert.strictEqual(E.filter(function (e) { return e.type === 'dailyDone'; }).length, 3);
  assert.ok(E.some(function (e) { return e.type === 'dailyAll' && e.streak === 1; }));
  var want = S.realm.daily.tasks.reduce(function (a, t) { return a + t.tokens; }, 0) + 1;
  assert.strictEqual(S.bag.gtoken - tk0, want); assert.strictEqual(S.stats.dailyDone, 3); assert.ok(A.dailyView(S).allDone);
  A.syncClock(S, Date.UTC(2026, 11, 22, 9), 0); adv(S, 60);
  assert.strictEqual(S.realm.daily.streak, 1); assert.ok(!A.dailyView(S).allDone);
  doAll(S); adv(S, 60); assert.strictEqual(S.realm.daily.streak, 2);
  A.syncClock(S, Date.UTC(2026, 11, 24, 9), 0); adv(S, 60);
  assert.strictEqual(S.realm.daily.streak, 0); assert.strictEqual(S.realm.daily.best, 2);
  // progress made while away counts (checked when the realm catches up)
  var O = realmGame(26); doAll(O); var sum = A.offline(O, 600);
  assert.strictEqual(sum.realm.daily.length, 3); assert.strictEqual(sum.realm.dailyAll, 1);
});

test('achievements: ~150 in 11 categories with points and some titles; a sample across categories unlocks from the state; offline-safe', function () {
  assert.ok(D.ACHIEVEMENTS.length >= 150, 'count ' + D.ACHIEVEMENTS.length);
  assert.strictEqual(D.ACH_CATS.length, 11);
  var ids = {}; D.ACHIEVEMENTS.forEach(function (a) { assert.ok(!ids[a.id]); ids[a.id] = 1; assert.ok(a.pts > 0 && a.name && a.text); if (a.title) assert.ok(D.TITLES[a.title]); });
  assert.ok(D.ACHIEVEMENTS.filter(function (a) { return a.title; }).length >= 20);
  D.TRADE_IDS.forEach(function (t) { assert.ok(D.ACH[t + '_100']); });
  var S = realmGame(27);
  A.realmChecks(S);
  assert.deepStrictEqual(Object.keys(S.ach), []);
  S.stats.kills = 100000; S.trades.fishing.lvl = 25; S.stats.questlines = 1; S.collection.bramblewood_trophy = { n: 1, t: 0 }; S.stats.collected = 1;
  S.stats.coins = 1000; S.stats.ordersFilled = 1; S.house.vault = 5; S.temper.weapon = 10; S.stats.zoneKills.fen = 1; S.hero.lvl = 20;
  A.learnTalent(S, A.talentView(S).branches[0].nodes[0].id);
  var E = A.realmChecks(S);
  ['kills_10', 'kills_100000', 'fishing_10', 'fishing_25', 'lines_1', 'coll_1', 'earned_1000', 'orders_1', 'rooms_1', 'vault_5', 'tmax_1', 'tmax_10', 'zone_fen', 'lvl_20', 'tal_1']
    .forEach(function (id) { assert.ok(S.ach[id], id); });
  assert.ok(!S.ach.fishing_50 && !S.ach.zone_abyss && !S.ach.lvl_30);
  assert.ok(S.titles.indexOf('title_kills_100000') >= 0, 'achievement title');
  assert.ok(E.filter(function (e) { return e.type === 'achievement'; }).length >= 15);
  var V = A.achView(S);
  assert.strictEqual(V.of, D.ACHIEVEMENTS.length); assert.strictEqual(V.points, A.achPoints(S)); assert.ok(V.points > 0);
  var fish = V.cats.filter(function (c) { return c.id === 'trades'; })[0].list.filter(function (a) { return a.id === 'fishing_50'; })[0];
  assert.strictEqual(fish.have, 25); assert.strictEqual(fish.need, 50); assert.strictEqual(fish.done, false);
  // offline: earned during an absence they land in the summary
  var O = hero('warden', 5, 28);
  fightTask(O); var sum = A.offline(O, 3600);
  assert.ok(sum.realm.achievements.some(function (a) { return a.id === 'kills_10'; }));
  assert.ok(O.ach.zone_bramblewood);
});

test('record book: biggest hit, fastest elite, streak, coins in an hour (live), richest; a timeline of firsts with dates', function () {
  var S = hero('warden', 12, 31); A.syncClock(S, Date.UTC(2026, 11, 21, 10), 0);
  fightTask(S); for (var i = 0; i < 120; i++) run(S, 60);   // live play comes in small steps
  A.setTask(S, { type: 'fight', zone: 'bramblewood', elite: 'only' }); run(S, 300);
  var V = A.recordView(S), B = {};
  V.records.forEach(function (r) { B[r.id] = r.best; });
  assert.strictEqual(V.records.length, D.RECORDS.length);
  assert.ok(B.bigHit && B.bigHit.v > 0 && B.bigHit.wall >= Date.UTC(2026, 11, 21, 10));
  assert.ok(B.fastestElite && B.fastestElite.v > 0 && B.fastestElite.what === 'owlbear', JSON.stringify(B.fastestElite));
  assert.strictEqual(B.streak.v, S.stats.bestStreak);
  assert.ok(B.coinsHour && B.coinsHour.v > 0 && B.killsHour.v > 50, 'an hour of live play: ' + JSON.stringify(B.killsHour));
  assert.ok(B.richest.v > 0);
  var txt = V.timeline.map(function (t) { return t.text; });
  assert.ok(txt.indexOf('First foe slain.') >= 0 && txt.indexOf('First elite slain.') >= 0, txt.join(' | '));
  assert.ok(V.timeline.every(function (t) { return t.wall > 0 && t.t >= 0; }));
  var S2 = hero('warden', 12, 32); fightTask(S2); var E = run(S2, 600), mx = 0;
  E.forEach(function (e) { if ((e.type === 'hit' || e.type === 'crit') && e.who === 'hero') mx = Math.max(mx, e.amount); });
  assert.strictEqual(S2.records.best.bigHit.v, mx);
  S2.hero.lvl = 20; A.realmChecks(S2);
  assert.ok(A.recordView(S2).timeline.some(function (t) { return t.text === 'Reached level 20.'; }));
});

test('item guide: where a material, a good, a potion and a gear base come from and what uses them', function () {
  var g = A.itemGuide('ore1');
  assert.deepStrictEqual(g.from.nodes.map(function (n) { return n.id; }), ['ore1']);
  assert.ok(g.uses.recipes.some(function (r) { return r.id === 'bar1' && r.n === 2; }));
  g = A.itemGuide('bar5');
  assert.deepStrictEqual(g.from.recipes.map(function (r) { return r.id; }), ['bar5']); assert.deepStrictEqual(g.from.recipes[0].ins, { ore5: 2 });
  assert.ok(g.uses.recipes.some(function (r) { return r.id === 'sword5'; }) && g.uses.recipes.some(function (r) { return r.id === 'pick5'; }));
  assert.ok(g.uses.temper.length > 0 && g.uses.temper.every(function (t) { return D.temperCost(t.rank).ins.bar5 === t.n; }));
  assert.ok(g.uses.house.length > 0); assert.ok(g.uses.orders); assert.deepStrictEqual(g.uses.war.map(function (w) { return w.id; }), ['bars']);
  assert.ok(g.from.market && g.from.salvage);
  // a zone good: dropped by Bramblewood's foes (the main good of foe 0 at 35%, every elite), used by recipes and a quest
  g = A.itemGuide('hide');
  var wolf = g.from.drops.filter(function (d) { return d.zone === 'bramblewood' && d.foe === 'wolf'; })[0];
  near(wolf.chance, C.goodsChance * 0.7, 1e-9);
  assert.ok(g.from.drops.some(function (d) { return d.kind === 'elite' && d.chance === 1; }));
  g.from.drops.filter(function (d) { return d.kind === 'normal'; }).forEach(function (d) {
    var Z = A.zoneById(d.zone), def = Z.foes.filter(function (f) { return f.nm === d.foe; })[0];
    var T = A.foeDrops(Z, def);
    assert.ok(T.goods.some(function (x) { return x.key === 'hide' && x.chance === d.chance; }), d.zone + ' ' + d.foe);
  });
  assert.ok(g.uses.quests.some(function (q) { return q.id === 'bramblewood_q2'; }));
  g = A.itemGuide('pot1');
  assert.deepStrictEqual(g.from.recipes.map(function (r) { return r.trade; }), ['alchemy']); assert.strictEqual(g.uses.use.kind, 'potion');
  assert.strictEqual(g.uses.use.heal, D.POTIONS.pot1.heal);
  assert.ok(g.from.exchange.some(function (x) { return x.id === 'x_pots'; }));
  assert.ok(g.uses.orders && g.uses.war.some(function (w) { return w.id === 'potions'; }));
  g = A.itemGuide('sword3');
  assert.strictEqual(g.name, 'Blacksteel Sword'); assert.deepStrictEqual(g.from.recipes.map(function (r) { return r.id; }), ['sword3']);
  assert.ok(g.from.gear.normal > 0 && g.from.gear.normal < C.gearChance && g.from.gear.elite > g.from.gear.normal);
  assert.deepStrictEqual(g.from.gear.levels, [D.TIERS[2].lvl, D.TIERS[3].lvl - 1]);
  assert.strictEqual(g.uses.use.slot, 'weapon');
  assert.strictEqual(A.itemGuide('sword').from.recipes.length, 12);
  g = A.itemGuide('wyrd');
  assert.ok(g.from.drops.length > 0 && g.from.drops.every(function (d) { return A.zoneById(d.zone).min >= C.wyrdFrom; }));
  assert.deepStrictEqual(g.uses.temper.map(function (t) { return t.rank; }), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.strictEqual(A.itemGuide('nothing'), null);
});

test('realm: deterministic and offline-safe (an absence equals the same realm time live), never touches state.rng, cheap', function () {
  var S = realmGame(33), T = realmGame(33);
  var r0 = S.rng;
  adv(S, 2 * 86400);
  assert.strictEqual(S.rng, r0, 'the realm does not draw from state.rng');
  A.offline(T, 2 * 86400);
  ['feed', 'orders', 'war', 'firsts', 'tick'].forEach(function (k) { assert.deepStrictEqual(T.realm[k], S.realm[k], k); });
  assert.strictEqual(T.realm.t, S.realm.t);
  var U = realmGame(34), t0 = Date.now();
  A.offline(U, 14 * 86400);
  assert.ok(Date.now() - t0 < 3000, '14 days of realm in ' + (Date.now() - t0) + ' ms');
  assert.ok(U.realm.t >= 14 * 86400 - 1);
  var V = realmGame(35), t1 = Date.now();
  for (var i = 0; i < 6000; i++) A.step(V, 1 / 60);
  assert.ok(Date.now() - t1 < 2000);
});

test('save migration v3 -> v4: the realm starts at the save\'s clock (board, daily tasks, no tokens), new stats 0, nothing old changes; runs on and round-trips', function () {
  var S = hero('vow', 33, 41); fightTask(S); run(S, 600);
  S.quests.done.bramblewood_q1 = 1; S.house.vault = 1; S.titles.push('title_bramblewood');
  var o = JSON.parse(A.serialize(S)); o.v = 3; var st = o.state; st.v = 3;
  delete st.realm; delete st.ach; delete st.records; delete st.bag.gtoken; delete st.bag.warbond;
  ['ordersFilled', 'marketSold', 'marketBought', 'exchangeBought', 'warTurnIns', 'warPoints', 'warWins', 'dailyDone', 'zoneKills'].forEach(function (k) { delete st.stats[k]; });
  var T = A.deserialize(JSON.stringify(o));
  assert.strictEqual(T.v, C.saveVersion); assert.strictEqual(T.migratedFrom, 3);
  assert.strictEqual(T.realm.t, Math.round(st.clock)); assert.strictEqual(T.realm.orders.board.length, 4);
  assert.strictEqual(T.realm.daily.tasks.length, 3); assert.deepStrictEqual(T.realm.firsts, {});
  assert.strictEqual(T.stats.ordersFilled, 0); assert.deepStrictEqual(T.stats.zoneKills, {}); assert.deepStrictEqual(T.ach, {});
  assert.strictEqual(T.bag.gtoken, undefined);
  assert.strictEqual(T.coins, st.coins); assert.strictEqual(T.rng, st.rng); assert.deepStrictEqual(T.gear, st.gear); assert.deepStrictEqual(T.quests, st.quests);
  assert.deepStrictEqual(T.house, st.house); assert.deepStrictEqual(T.titles, st.titles);
  var E = run(T, 120);
  assert.ok(T.ach.lvl_30 && T.ach.kills_10 && T.ach.rooms_1);
  assert.ok(E.some(function (e) { return e.type === 'foeDeath'; }));
  assert.deepStrictEqual(JSON.parse(A.serialize(A.deserialize(A.serialize(T)))), JSON.parse(A.serialize(T)));
  var v1 = { format: 'depthcrawl-afk', v: 1, state: { cls: 'warden', people: 'human', seed: 5, rng: 5, nextId: 3, clock: 100, name: 'Old', hero: { lvl: 4, xp: 10, hp: 50, mana: 0 },
    gear: { weapon: { id: 1, base: 'sword', slot: 'weapon', tier: 1, rar: 0, name: 'x', aff: [] } }, items: [], bag: { food1: 3 }, coins: 7, trades: {}, tools: {}, tasks: [],
    stats: { kills: 3 }, settings: {}, log: [] } };
  var V1 = A.deserialize(JSON.stringify(v1));
  assert.strictEqual(V1.v, C.saveVersion); assert.ok(V1.realm && V1.realm.orders.board.length === 4);
});

test('save migration v4 -> v5: a hero of any old people becomes the class\'s own, everything else kept, told once', function () {
  assert.strictEqual(C.saveVersion, 5);
  var note = function (S) { return S.log.filter(function (l) { return /one hero with a look of its own/.test(l.msg); }).length; };
  function v4(S, people) { var o = JSON.parse(A.serialize(S)); o.v = 4; o.state.v = 4; o.state.people = people; o.state.faction = D.PEOPLES[people].faction; return o; }
  Object.keys(PAIRS).forEach(function (c, i) {
    var S = hero(c, 30, 50 + i), old = Object.keys(PAIRS)[(i + 3) % 8], was = PAIRS[old];
    fightTask(S); run(S, 60); A.talentAuto(S); S.house.vault = 1; S.coins = 777;
    S.realm.mounts = ['war_hearth'];
    var o = v4(S, was), st = o.state; st.hero.hp = 1e6; st.hero.mana = 1e6;
    var T = A.deserialize(JSON.stringify(o)), h = A.heroStats(T);
    assert.strictEqual(T.v, 5); assert.strictEqual(T.migratedFrom, 4);
    assert.strictEqual(T.people, PAIRS[c]); assert.strictEqual(T.faction, D.PEOPLES[PAIRS[c]].faction);
    assert.strictEqual(T.hero.hp, h.maxHp); assert.strictEqual(T.hero.mana, h.maxMana);
    assert.strictEqual(T.hero.lvl, 30); assert.strictEqual(T.hero.xp, st.hero.xp);
    ['name', 'cls', 'gear', 'items', 'bag', 'coins', 'trades', 'tools', 'talents', 'quests', 'house', 'realm', 'pet', 'stats', 'tasks', 'rng', 'ach', 'records'].forEach(function (k) { assert.deepStrictEqual(T[k], st[k], c + ' ' + k); });
    assert.strictEqual(note(T), 1); assert.strictEqual(/now stands with/.test(T.log[T.log.length - 1].msg), D.PEOPLES[was].faction !== T.faction);
    var U = A.deserialize(A.serialize(T)); assert.strictEqual(note(U), 1);   // (once)
    assert.ok(run(U, 200).some(function (e) { return e.type === 'foeDeath'; }), c + ' plays on');
    // the class's own people already: nothing to tell
    assert.strictEqual(note(A.deserialize(JSON.stringify(v4(S, PAIRS[c])))), 0);
  });
});
test('save migration v4 -> v5 in a war: own points, tier and warbonds kept and counted for the new faction; an impossible v1 pair loads', function () {
  var S = realmGame(3, { cls: 'stalker' }); adv(S, 2.5 * 86400);
  assert.ok(S.realm.war.cur);
  S.hero.lvl = 20; D.WAR_CAT_IDS.forEach(function (c) { S.bag[D.WAR_CATS[c].kinds[0] + 3] = 30; });
  A.warView(S).wanted.forEach(function (k) { A.warTurnIn(S, k); });
  var o = JSON.parse(A.serialize(S)); o.v = 4; o.state.people = 'human'; o.state.faction = 'hearth';
  var T = A.deserialize(JSON.stringify(o)), a = A.warView(S), b = A.warView(T);
  assert.ok(a.you.points > 0 && b.faction === 'thorn'); assert.deepStrictEqual(b.you, a.you); assert.strictEqual(T.bag.warbond, S.bag.warbond);
  assert.deepStrictEqual(b.progress, a.progress); assert.strictEqual(b.mount.faction, 'thorn');
  adv(T, 7 * 86400); assert.strictEqual(T.realm.war.cur, null); assert.strictEqual(T.realm.war.history.length, 1); assert.strictEqual(T.realm.war.history[0].points, a.you.points);
  // a Gnome Vowblade could never be made; an unknown people is no reason to refuse a save either
  ['gnome', 'giant'].forEach(function (p) {
    var v = { format: 'depthcrawl-afk', v: 1, state: { cls: 'vow', people: p, seed: 5, rng: 5, nextId: 3, clock: 100, name: 'Old', hero: { lvl: 4, xp: 10, hp: 50, mana: 0 },
      gear: { weapon: { id: 1, base: 'hammer', slot: 'weapon', tier: 1, rar: 0, name: 'x', aff: [] } }, items: [], bag: {}, coins: 7, trades: {}, tools: {}, tasks: [], stats: { kills: 3 }, settings: {}, log: [] } };
    var V = A.deserialize(JSON.stringify(v)); assert.strictEqual(V.people, 'dwarf'); assert.strictEqual(V.faction, 'hearth'); assert.strictEqual(V.hero.hp, 50);
  });
});

test('fishing rod: the fishing tool is a rod named by its wood (id harpoon kept for saves and recipes)', function () {
  assert.strictEqual(D.TOOLS.harpoon.name, 'Fishing Rod');
  assert.strictEqual(D.TRADES.fishing.tool, 'harpoon');
  assert.strictEqual(D.RECIPES.harpoon1.name, D.TIERS[0].wood + ' Fishing Rod');
  assert.strictEqual(D.RECIPES.harpoon12.name, D.TIERS[11].wood + ' Fishing Rod');
  assert.strictEqual(D.RECIPES.harpoon1.trade, 'woodworking');
  assert.ok(!/harpoon/i.test(JSON.stringify(D.TRADES)) || D.TRADES.fishing.tool === 'harpoon');
  assert.ok(!/harpoon|spear fish/i.test(D.TRADES.fishing.text + D.TRADES.woodworking.text));
});

test('every trade can be begun by a new hero and grows from there', function () {
  Object.keys(D.TRADES).forEach(function (tr) {
    var S = A.newGame({ name: 'New', cls: 'warden', seed: 5 }), task;
    var r = Object.keys(D.RECIPES).map(function (k) { return D.RECIPES[k]; }).filter(function (x) { return x.trade === tr && x.lvl === 1; })[0];
    var n = Object.keys(D.NODES).filter(function (k) { return D.NODES[k].trade === tr && D.NODES[k].lvl === 1; })[0];
    assert.ok(r || n, tr + ': nothing to do at level 1');
    if (r) { Object.keys(r.ins).forEach(function (k) { S.bag[k] = r.ins[k] * 3; }); task = { type: 'craft', recipe: r.id }; } else task = { type: 'gather', node: n };
    var o = A.setTask(S, task); assert.ok(o.ok, tr + ': ' + o.why);
    for (var i = 0; i < 100; i++) A.step(S, 0.1);
    assert.ok(S.trades[tr].xp > 0 || S.trades[tr].lvl > 1, tr + ' earned nothing');
  });
});

test('gear is no money or bar machine: a piece sells by the material in it, and salvage gives back less than went in', function () {
  var S = A.newGame({ cls: 'pyro', seed: 3 }), W = [0.45, 0.4, 0.1, 0.05, 0], id = 0;   // a crafter's rarities, five levels over the recipe
  Object.keys(D.BASES).forEach(function (b) { for (var t = 1; t <= 12; t++) {
    var R = D.RECIPES[b + t], ins = 0, n = 0, out = 0, back = 0;
    for (var k in R.ins) { ins += R.ins[k] * D.MATS[k].value; n += R.ins[k]; }
    W.forEach(function (p, r) {
      var it = A.makeItem(S, b, t, r, R.lvl); out += p * A.gearWorth(it);
      if (r === 4) return;
      S.items.push(it); var s = A.salvage(S, it.id); assert.ok(s.ok && s.bars >= 1 && D.MATS[s.key], b + t);
      back += p * s.bars * D.MATS[s.key].value;
    });
    assert.ok(out / ins < (t === 1 ? 3 : 2.6), b + t + ' sells for ' + (out / ins).toFixed(2) + ' of its materials');
    assert.ok(back / ins < 0.8, b + t + ' gives back ' + (back / ins).toFixed(2) + ' of its materials');
  } });
  // what drops is worth what it was, on the mean
  var a = 0, c = 0, Z = A.zoneById('fen');
  for (id = 0; id < 6000; id++) { var it2 = A.rollGear(S, Z, 'normal', 15); a += A.gearWorth(it2); c += D.gearAt('value', 15) * D.RARITIES[it2.rar].value; }
  near(a / c, 1, 0.08, 'drops');
});
test('better means better for this hero, not dearer', function () {
  var S = A.newGame({ cls: 'warden', seed: 4 }); S.hero.lvl = 14;
  var mk = function (base, tier, rar, ilvl, aff) { var it = A.makeItem(S, base, tier, rar, ilvl); if (aff) it.aff = aff; return it; };
  // two amulets: more power and more health on the Common one of level 14
  S.gear.neck = mk('amulet', 3, 1, 11); var am = mk('amulet', 3, 0, 14), c = A.compareItem(S, am);
  assert.ok(A.itemValue(S, S.gear.neck) > A.itemValue(S, am), 'the worn one is dearer');
  assert.ok(c.dmg > 0 && c.tough > 0 && c.d > 0, JSON.stringify(c)); S.items.push(am);
  A.equipBest(S); assert.strictEqual(S.gear.neck.id, am.id);
  // the answer is the hero's own numbers: worn, they change by what the card says
  var chest = mk('hauberk', 3, 3, 11, [['block', 0.035], ['hp', 32]]), jerkin = mk('jerkin', 3, 3, 11, [['haste', 0.035], ['armour', 33]]);
  S.gear.chest = chest; c = A.compareItem(S, jerkin); var d0 = A.heroDps(S, A.heroStats(S)); S.gear.chest = jerkin;
  assert.ok(Math.abs(A.heroDps(S, A.heroStats(S)) / d0 - 1 - c.dmg) < 1e-9 && c.dmg > 0 && c.tough < 0, JSON.stringify(c)); console.log('chest', c.dmg, c.tough, c.d);
  // every class: a higher tier of its own gear is better in every slot, another class's weapon never
  Object.keys(D.CLASSES).forEach(function (cls) {
    var T = hero(cls, 40, 3);
    D.SLOTS.forEach(function (s) { var it = T.gear[s]; if (!it) return; var up = JSON.parse(JSON.stringify(it)); up.id = 9999; up.ilvl = it.ilvl + 10; up.aff = []; it = T.gear[s] = Object.assign({}, it, { aff: [] });
      assert.ok(A.compareItem(T, up).d > 0 || A.compareItem(T, up).slot !== s, cls + ' ' + s); });
    var other = A.makeItem(T, D.CLASSES[cls === 'warden' ? 'pyro' : 'warden'].weapon, 8, 4); assert.ok(A.itemScore(other, T) < A.itemScore(T.gear.weapon, T), cls);
  });
  // wearing the best stops, and nothing left in the bag would make the hero better
  var B = hero('purse', 60, 9); B.settings.autoEquip = false; for (var i = 0; i < 60; i++) B.items.push(A.rollGear(B, D.ZONES[8], 'elite', 45 + i % 16));
  var t0 = Date.now(); A.equipBest(B); assert.ok(Date.now() - t0 < 400, 'quick: ' + (Date.now() - t0));
  B.items.forEach(function (it) { if (A.usable(B, it)) assert.ok(A.compareItem(B, it).d <= 1e-6, it.name); });
});

test('jewelcrafting takes about as long to 100 as smithing, each with the mining for it; mining pays about the same coins', function () {
  var LV = [1, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100], hrs = { smithing: 0, jewelcrafting: 0 };
  for (var i = 0; i < 12; i++) {
    var t = i + 1, need = 0, l, S = A.newGame({ name: 'a', cls: 'warden', seed: 1 }); for (l = LV[i]; l < LV[i + 1]; l++) need += A.tradeXpToNext(l);
    S.hero.lvl = S.trades.mining.lvl = S.trades.smithing.lvl = S.trades.jewelcrafting.lvl = LV[i]; S.tools.pick = t;
    var mine = A.actionTime(S, 'mining', LV[i]) / 3600, nb = need / A.recipeXp(D.RECIPES['bar' + t]), nr = need / A.recipeXp(D.RECIPES['ring' + t]);
    hrs.smithing += nb * (2 * mine + A.actionTime(S, 'smithing', LV[i]) / 3600);
    hrs.jewelcrafting += nr * (Math.max(1 / D.CONST.gemChance, 2) * mine + A.actionTime(S, 'jewelcrafting', LV[i]) / 3600);
    assert.ok(D.CONST.gemChance * D.MATS['gem' + t].value < 0.45 * D.MATS['ore' + t].value, 'gems of tier ' + t + ' are worth too much for how often they come');
  }
  var r = hrs.jewelcrafting / hrs.smithing; assert.ok(r > 0.7 && r < 1.2, 'jewelcrafting ' + hrs.jewelcrafting.toFixed(0) + ' h, smithing ' + hrs.smithing.toFixed(0) + ' h');
});
test('the crafts take about as long as each other to 100, the gathering for them counted (and the food that burns)', function () {
  var LV = [1, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100], IN = { smithing: ['bar', 'mining'], woodworking: ['plank', 'woodcutting'], leatherworking: ['leather', 'skinning'], tailoring: ['cloth', 'herbalism'], alchemy: ['pot', 'herbalism'], cooking: ['food', 'fishing'] }, hrs = {};
  Object.keys(IN).forEach(function (tr) {
    hrs[tr] = 0;
    for (var i = 0; i < 12; i++) {
      var t = i + 1, l, S = A.newGame({ name: 'a', cls: 'warden', seed: 1 }), R = D.RECIPES[IN[tr][0] + t], n = 0, k; for (k in R.ins) n += R.ins[k];
      S.hero.lvl = LV[i]; S.trades[tr].lvl = S.trades[IN[tr][1]].lvl = LV[i]; for (k in S.tools) S.tools[k] = t;
      var h = (n * A.actionTime(S, IN[tr][1], LV[i]) + A.actionTime(S, tr, LV[i])) / 3600;
      for (l = LV[i]; l < LV[i + 1]; l++) hrs[tr] += A.tradeXpToNext(l) / (A.recipeXp(R) * (1 - (R.burn ? Math.max(0, D.CONST.burnBase - D.CONST.burnPerLvl * (l - LV[i])) / 2 : 0))) * h;
    }
  });
  for (var x in hrs) assert.ok(Math.abs(hrs[x] / hrs.smithing - 1) < 0.1, JSON.stringify(hrs));
});
test('enchanting keeps pace with a hero who fights: the essences of the hours a band takes carry the trade through it, at every tier', function () {
  var H = D.RIVAL_LVL_HOURS, LV = [5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100], KPH = [150, 165, 175, 180, 190, 200, 210, 220, 230, 240, 245];
  function hours(l) { for (var i = 1; i < H.length; i++) if (l <= H[i][0]) return H[i - 1][1] + (H[i][1] - H[i - 1][1]) * (l - H[i - 1][0]) / (H[i][0] - H[i - 1][0]); }
  for (var i = 0; i < 11; i++) {
    var a = LV[i], b = LV[i + 1], t = D.tierFor(a), R = D.RECIPES['ench_ring1_' + t], need = 0, l, W = D.RARITY_WEIGHTS.normal, s = 0, w = 0;
    for (l = a; l < b; l++) need += A.tradeXpToNext(l);
    W.forEach(function (x, j) { s += x; w += x * D.SALVAGE_ESS[j]; });
    var got = (hours(b) - hours(a)) * KPH[i] * (D.CONST.essChance + D.CONST.gearChance * w / s), pace = got * A.recipeXp(R) / R.ins['ess' + t] / need;
    assert.ok(pace > 0.6 && pace < 2.2, 'level ' + a + ': the essences carry ' + pace.toFixed(2) + ' of the band');
  }
  assert.ok(D.MATS.ess12.value * D.CONST.essChance < 60, 'essences worth too much for how often they fall');
});

// ---- reforging and lessons (2026-12-24) ----------------------------------------------------------------------
function rich(cls, L, seed) { var S = hero(cls, L, seed); S.coins = 1e9; S.settings.autoEquip = false; return S; }
test('reforging: the new bonus is one the piece could have rolled, in its item level\'s range, never a second of a kind; nothing changes until it is taken', function () {
  var S = rich('warden', 40, 11), seen = {}, i;
  [[2, 12], [3, 27], [4, 40]].forEach(function (q) {
    var it = A.makeItem(S, 'hauberk', D.tierFor(q[1]), q[0], q[1]); S.items.push(it);
    var worth = [A.gearWorth(it), A.itemValue(S, it), JSON.stringify(A.salvageOf(it)), A.itemScore(it)];
    for (i = 0; i < 300; i++) {
      var k = i % it.aff.length, was = JSON.stringify(it.aff), r = A.reforge(S, it.id, k);
      assert.ok(r.ok, r.why); assert.strictEqual(JSON.stringify(it.aff), was, 'changed before the answer');
      assert.deepStrictEqual(A.reforge(S, it.id, 0), { ok: false, why: 'offer' });
      var a = it.offer.aff, Af = D.AFFIXES[a[0]], sc = D.affixScale(a[0], q[1]); seen[a[0]] = 1;
      assert.ok(a[1] >= Af.lo * sc - 0.001 && a[1] <= Af.hi * sc + 0.001, a.join(' '));
      it.aff.forEach(function (x, j) { if (j !== k) assert.notStrictEqual(x[0], a[0], 'two of a kind'); });
      var v = A.reforgeView(S, it.id); assert.strictEqual(v.offer.i, k); assert.strictEqual(v.why, 'offer');
      assert.ok(A.reforgeAnswer(S, it.id, i % 3 > 0).ok); assert.ok(!it.offer);
      assert.strictEqual(JSON.stringify(it.aff) === was, i % 3 === 0 || JSON.stringify(a) === JSON.stringify(JSON.parse(was)[k]));
    }
    assert.strictEqual(it.aff.length, D.RARITIES[q[0]].affixes); assert.strictEqual(it.rf, 300);
    assert.deepStrictEqual([A.gearWorth(it), A.itemValue(S, it), JSON.stringify(A.salvageOf(it)), A.itemScore(it)], worth, 'worth more than before');
  });
  assert.strictEqual(Object.keys(seen).length, D.AFFIX_IDS.length);
  // a piece without a bonus, no coins, no such piece, no answer wanted
  var fine = A.makeItem(S, 'helm', 3, 1, 12), sup = S.gear.head = A.makeItem(S, 'helm', 3, 2, 12); S.items.push(fine);
  assert.strictEqual(A.reforge(S, fine.id, 0).why, 'no bonuses'); assert.strictEqual(A.reforge(S, 999999, 0).why, 'no item'); assert.strictEqual(A.reforge(S, sup.id, 5).why, 'unknown'); assert.strictEqual(A.reforgeAnswer(S, sup.id, true).why, 'unknown');
  S.coins = A.reforgeCost(sup) - 1; assert.strictEqual(A.reforge(S, sup.id, 0).why, 'coins'); S.coins++; assert.ok(A.reforge(S, sup.id, 0).ok && S.coins === 0, 'a worn piece');
});
test('reforging costs 5-10 minutes of income at first and about half an hour at most, near what heroes really earn', function () {
  // (coins an hour of fights in even gear, all gear and zone goods sold, measured for three classes)
  [[15, 9460], [20, 15614], [40, 29475], [60, 60026], [90, 110093]].forEach(function (m) {
    near(D.coinHour(m[0]) / m[1], 1, 0.2, 'income at ' + m[0]);
    var S = rich('warden', m[0], 3), last = 0;
    [2, 3, 4].forEach(function (r) {
      var it = A.makeItem(S, 'sword', D.tierFor(m[0]), r, m[0]), c = A.reforgeCost(it), min = c / m[1] * 60; assert.ok(c > last); last = c; assert.ok(min > 4.4 && min < 11.5, 'first try ' + min);
      var p = c; for (var i = 1; i < 12; i++) { it.rf = i; var n = A.reforgeCost(it); assert.ok(n >= p); p = n; } near(p / c, C.rfTop, 0.05, 'the highest price');
      assert.ok(p / m[1] * 60 > 17 && p / m[1] * 60 < 46, 'the highest price ' + p / m[1] * 60);
    });
  });
});
test('a reforging offer goes with the save, lapses on the market, and a full bag never salvages the piece unasked', function () {
  var S = rich('warden', 20, 5), it = S.gear.chest = A.makeItem(S, 'hauberk', 4, 3, 15); A.reforge(S, it.id, 1);
  var T = A.deserialize(A.serialize(S)); assert.deepStrictEqual(T.gear.chest, S.gear.chest); assert.ok(T.gear.chest.offer);
  // a much better hauberk drops into a full bag: it is worn, the old one with its offer is kept
  T.settings.autoEquip = true; T.items = []; while (T.items.length < A.bagSize(T)) T.items.push(A.makeItem(T, 'dagger', 1, 0));
  for (var i = 0; i < 400 && T.gear.chest.id === it.id; i++) { T.trades.smithing.lvl = 40; give(T, D.RECIPES.hauberk5.ins); A.setTask(T, { type: 'craft', recipe: 'hauberk5', count: 1 }); run(T, 5); }
  assert.notStrictEqual(T.gear.chest.id, it.id, 'never replaced'); assert.ok(T.items.some(function (x) { return x.id === it.id && x.offer; }), 'the piece and its offer are gone');
  // sold, salvaged: gone with the piece; listed: the piece comes back without the offer
  var L = A.deserialize(A.serialize(S)); A.unequip(L, 'chest'); var g = A.marketListGear(L, it.id, 5); assert.ok(g.ok); assert.ok(A.marketCancel(L, g.id).ok); var back = L.items.filter(function (x) { return x.id === it.id; })[0]; assert.ok(back && !back.offer && back.rf === 1);
  // a loadout still finds it, reforged or not
  A.saveLoadout(S, 'a'); A.reforgeAnswer(S, it.id, true); A.unequip(S, 'chest'); assert.ok(A.applyLoadout(S, 0).ok); assert.strictEqual(S.gear.chest.id, it.id);
});
test('fights stay the same maths with reforging and lessons in between: the same acts give the same hero, saved and loaded or not', function () {
  function play(reload) {
    var S = rich('purse', 25, 77), ids; S.gear.chest = A.makeItem(S, 'jerkin', 5, 4, 22); ids = S.gear.chest.id; fightTask(S);
    for (var i = 0; i < 6; i++) { run(S, 300); A.reforge(S, ids, i % 3); if (reload) S = A.deserialize(A.serialize(S)); A.reforgeAnswer(S, ids, i % 2 === 0); if (i < 2) A.lesson(S, 'fishing'); }
    run(S, 600); return A.serialize(S);
  }
  assert.strictEqual(play(false), play(true));
  var S = rich('purse', 25, 77), T = A.deserialize(A.serialize(S)); S.gear.chest = A.makeItem(S, 'jerkin', 5, 4, 22); A.reforgeView(S, S.gear.chest.id); A.lessonView(S, 'mining'); T.gear.chest = A.makeItem(T, 'jerkin', 5, 4, 22);
  assert.strictEqual(S.rng, T.rng, 'looking drew from the dice');
});
test('lessons: half an hour of the trade\'s own XP, three a real day over all trades, never past the cap, and nothing but the trade moves', function () {
  // half an hour: a gathering trade against what the rules give for its best node with the level's tool
  [5, 10, 20, 50, 80].forEach(function (L) {
    var S = rich('warden', L, 3), t = D.tierFor(L); S.trades.mining = { lvl: L, xp: 0 }; S.tools.pick = t;
    near(A.lessonView(S, 'mining').xp / (1800 / A.actionTime(S, 'mining', D.TIERS[t - 1].lvl) * C.gatherXp * A.foeXp(D.TIERS[t - 1].lvl)), 1, 0.25, 'mining ' + L);
    D.TRADE_IDS.forEach(function (tr) { S.trades[tr] = { lvl: L, xp: 0 }; var x = A.lessonView(S, tr).xp / A.lessonView(S, 'mining').xp; assert.ok(x > 0.2 && x < 1.5, tr + ' ' + L + ' ' + x); });
    var m = A.lessonView(S, 'mining').cost / D.coinHour(L) * 60; assert.ok(m >= 20 && m <= 30, 'price ' + m);
  });
  var S = rich('warden', 30, 4), now = Date.UTC(2026, 11, 24, 15); A.syncClock(S, now, 0); S.trades.cooking = { lvl: 8, xp: 10 };
  var b4 = JSON.parse(JSON.stringify(S)), v = A.lessonView(S, 'cooking'), r = A.lesson(S, 'cooking');
  assert.ok(r.ok && r.left === 2 && S.coins === b4.coins - v.cost && S.trades.cooking.lvl > 8); assert.strictEqual(r.events[0].type, 'lesson'); assert.ok(r.events.some(function (e) { return e.type === 'tradeLevel'; }) && !r.events.some(function (e) { return e.type === 'tradeXp'; }));
  ['stats', 'quests', 'realm', 'bag', 'hero', 'tasks', 'rng'].forEach(function (k) { assert.deepStrictEqual(JSON.parse(JSON.stringify(S[k])), b4[k], k + ' moved'); });
  assert.ok(A.lesson(S, 'mining').ok && A.lesson(S, 'cooking').ok); assert.strictEqual(A.lesson(S, 'mining').why, 'lessons');
  S = A.deserialize(A.serialize(S)); assert.strictEqual(A.lessonView(S, 'mining').left, 0); assert.strictEqual(A.lessonView(S, 'mining').resetsIn, 9 * 3600);
  A.syncClock(S, now + 9 * 3600e3 + 1000, 0); assert.strictEqual(A.lessonView(S, 'mining').left, 3);
  // the cap: none there, and never past it; a poor hero gets none
  var cap = A.tradeCap(S); S.trades.mining = { lvl: cap, xp: 0 }; assert.strictEqual(A.lesson(S, 'mining').why, 'cap');
  S.hero.lvl = 2; cap = A.tradeCap(S); S.trades.mining = { lvl: cap - 1, xp: A.tradeXpToNext(cap - 1) - 1 }; v = A.lessonView(S, 'mining'); assert.strictEqual(v.xp, Math.min(1 + A.tradeXpToNext(cap), v.xp)); A.lesson(S, 'mining'); assert.ok(S.trades.mining.lvl === cap && S.trades.mining.xp <= A.tradeXpToNext(cap));
  S.coins = 0; assert.strictEqual(A.lesson(S, 'fishing').why, 'coins'); assert.strictEqual(A.lesson(S, 'nothing').why, 'unknown');
  D.TRADE_IDS.forEach(function (t) { assert.ok(D.MASTERS[t], t); });
});

// ---- bounties ---------------------------------------------------------------------------------------------------------------
function bountyHero(cls, L, seed) { var S = rich(cls, L, seed); S.coins = 1e7; S.hero.xp = -1e12; run(S, 0.1); return S; }
function only(S, o) { S.bounty.list.forEach(function (b, i) { b.kind = 'elite'; b.zone = 'bramblewood'; b.n = 9999 + i; b.have = 0; delete b.foe; delete b.key; }); Object.assign(S.bounty.list[0], { have: 0 }, o); S.bounty.lvl = S.hero.lvl; return S.bounty.list[0]; }
test('bounties: three of three kinds at every level from 20, all within reach, one always done by roaming where the hero\'s level is', function () {
  var S = bountyHero('warden', 19, 1); assert.ok(!S.bounty && !A.bountyView(S).open && !A.bountyView(S).list.length); assert.strictEqual(A.bountySwap(S, 'b1').why, 'level');
  for (var L = 20; L <= 100; L++) for (var seed = 1; seed <= 12; seed++) {
    S = A.newGame({ cls: D.CLASS_IDS[seed % 8], seed: seed }); S.hero.lvl = L; run(S, 0.1);
    var V = A.bountyView(S), kinds = {}; assert.strictEqual(V.list.length, 3); assert.strictEqual(V.toChest, 5);
    V.list.forEach(function (b) {
      var Z = A.zoneById(b.zone), t = b.task; kinds[b.kind] = 1;
      assert.ok(L >= Z.min && L <= Z.max + 3, L + ' in ' + b.zone);
      if (b.kind === 'elite') assert.ok(L >= Z.max - 1 && t.elite === 'only', 'elite at ' + L); else if (b.kind === 'rare') assert.ok(Z.rares.every(function (r) { return L >= r.lvl - 2; }) && b.need === 1 && t.foe == null, 'rare at ' + L); else assert.ok(b.lvls[0] <= L, b.text);
      if (b.kind === 'foe') assert.ok(t.foe === b.foe && Z.foes[b.foe].max >= L - 2);
      if (b.kind === 'foe' || b.kind === 'zone') assert.ok(b.need <= 400 && b.need >= 100, b.text);
      assert.ok(b.hours > 0.7 && b.hours < 4, L + ' ' + b.text + ' ' + b.hours); assert.ok(b.tokens >= 2 && b.tokens <= 7); assert.ok(A.setTask(S, t).ok);
    });
    assert.strictEqual(Object.keys(kinds).length, 3, L + ' ' + Object.keys(kinds)); assert.ok(S.bounty.list.some(function (b) { return I.bountyFits(S, b); }), 'nothing to roam for at ' + L);
  }
});
test('bounties: growing up keeps one in the hero\'s own band, never takes one begun, and an outgrown one is swapped for nothing', function () {
  var S = bountyHero('hex', 20, 5); S.bounty.list[0].have = 3; var kept = S.bounty.list[0].id;
  for (var L = 21; L <= 100; L++) { S.hero.lvl = L; run(S, 0.1); assert.ok(S.bounty.list.some(function (b) { return I.bountyFits(S, b); }), 'level ' + L); assert.strictEqual(S.bounty.list[0].id, kept); }
  S.bounty.list.slice(1).forEach(function (b) { assert.ok(A.zoneById(b.zone).max >= 95, b.zone); });
  var c = S.coins; assert.strictEqual(A.bountyView(S).list[0].swap.cost, 0); var r = A.bountySwap(S, kept); assert.ok(r.ok && r.cost === 0 && S.coins === c && r.events[0].type === 'bountyNew'); assert.strictEqual(A.bountyView(S).swaps.n, 0);
});
test('bounties never draw from the save\'s dice, and the board is the same for the same seed', function () {
  function play(on) { var keep = D.BOUNTY.lvl; if (!on) D.BOUNTY.lvl = 999; try { var S = rich('purse', 30, 9); fightTask(S); for (var i = 0; i < 90; i++) run(S, 200); return S; } finally { D.BOUNTY.lvl = keep; } }
  var a = play(true), b = play(false), c = play(true); assert.ok(a.stats.bounties > 0 && !b.stats.bounties); assert.strictEqual(a.rng, b.rng);
  ['kills', 'defeats', 'xp', 'foodEaten'].forEach(function (k) { assert.strictEqual(a.stats[k], b.stats[k], k); }); assert.strictEqual(a.hero.hp, b.hero.hp); assert.deepStrictEqual(a.bounty, c.bounty);
});
test('bounties: each kind counts its own, pays once and is replaced on the spot; goods count from when they are found and what quests ask for is left', function () {
  var S = bountyHero('warden', 45, 2), b = only(S, { kind: 'zone', zone: 'ashdune', n: 3, tokens: 4 }), id = b.id, c0;
  A.setTask(S, { type: 'fight', zone: 'ashdune', elite: 'never', count: 3 }); var E = run(S, 600), d = E.filter(function (e) { return e.type === 'bountyDone'; });
  assert.strictEqual(d.length, 1); assert.strictEqual(d[0].id, id); assert.strictEqual(d[0].tokens, 4); assert.ok(S.bag.gtoken >= 4); assert.ok(E.some(function (e) { return e.type === 'bountyNew'; })); assert.ok(S.bounty.list.length === 3 && S.bounty.list[0].id !== id);
  assert.ok(!d[0].item && d[0].coins == null && d[0].xp == null); assert.strictEqual(S.stats.bounties, 1);
  // a marked foe: only that one; elites and rares are not it
  b = only(S, { kind: 'foe', zone: 'ashdune', foe: 2, n: 50 }); A.setTask(S, { type: 'fight', zone: 'ashdune', foe: 1, elite: 'never', count: 4 }); run(S, 400); assert.strictEqual(b.have, 0);
  A.setTask(S, { type: 'fight', zone: 'ashdune', foe: 2, elite: 'never', count: 4 }); run(S, 400); assert.strictEqual(b.have, 4);
  b = only(S, { kind: 'elite', zone: 'ashdune', n: 50 }); S.hero.lvl = 50; S.bounty.lvl = 50; A.setTask(S, { type: 'fight', zone: 'ashdune', elite: 'only', count: 2 }); run(S, 600); assert.strictEqual(b.have, 2);
  withConst({ rareChance: 1 }, function () { b = only(S, { kind: 'rare', zone: 'ashdune', n: 1, tokens: 3 }); id = b.id; A.setTask(S, { type: 'fight', zone: 'ashdune', elite: 'never', count: 1 }); run(S, 300); assert.ok(S.bounty.list[0].id !== id && S.stats.bounties === 2); });
  // goods: 500 in the bag already do not count; what an open quest asks for stays
  b = only(S, { kind: 'goods', zone: 'ashdune', key: 'venom', n: 5 }); id = b.id; S.bag.venom = 500; run(S, 1); assert.strictEqual(A.bountyView(S).list[0].have, 0);
  A.setTask(S, { type: 'fight', zone: 'ashdune', elite: 'never' }); for (var i = 0; i < 200 && S.bounty.list[0].id === id; i++) { c0 = S.bag.venom; run(S, 5); } assert.ok(S.bounty.list[0].id !== id); assert.ok(S.bag.venom >= 500 && S.bag.venom < 504, 'left ' + S.bag.venom);
  b = only(S, { kind: 'goods', zone: 'ashdune', key: 'venom', n: 5, have: 5 }); id = b.id; S.quests.active.ashdune_q2 = D.QUESTS.ashdune_q2.obj.map(function () { return 0; });
  var ask = 0; D.QUESTS.ashdune_q2.obj.forEach(function (o) { if (o.key === 'venom') ask = o.n; }); if (ask) { S.bag.venom = ask + 4; A.clearTasks(S); run(S, 1); assert.strictEqual(S.bounty.list[0].id, id); assert.strictEqual(A.bountyView(S).list[0].have, 4); }
});
test('bounties: every fifth pays a chest, a Heroic or Mythic piece of the hero\'s level it can wear, a shard from 60, kept in a full bag', function () {
  D.CLASS_IDS.forEach(function (cls, ci) {
    [30, 60].forEach(function (L) {
      var S = bountyHero(cls, L, 20 + ci), chests = [], n0 = S.items.length, w0 = S.bag.wyrd || 0; while (S.items.length < A.bagSize(S)) S.items.push(A.makeItem(S, 'dagger', 1, 0));
      for (var i = 1; i <= 10; i++) { S.bounty.list[0].have = S.bounty.list[0].n; if (S.bounty.list[0].kind === 'goods') S.bag[S.bounty.list[0].key] = 1000; run(S, 0.1).forEach(function (e) { if (e.type === 'bountyDone') { assert.strictEqual(e.chest, e.done % 5 === 0); if (e.chest) chests.push(e); } }); assert.strictEqual(A.bountyView(S).toChest, 5 - S.stats.bounties % 5); }
      assert.strictEqual(chests.length, 2, cls); assert.strictEqual((S.bag.wyrd || 0) - w0, L >= 60 ? 2 : 0);
      chests.forEach(function (e) { var it = S.items.filter(function (x) { return x.id === e.item.id; })[0]; assert.ok(it && it.rar >= 3 && it.ilvl === L && A.usable(S, it), cls + ' ' + JSON.stringify(e.item)); assert.ok(!e.item.sold); if (it.fam && it.slot !== 'offhand') assert.strictEqual(it.fam, D.CLASSES[cls].fam); });
    });
  });
});
test('bounties: a swap costs about five minutes of income, more with each that day, and never brings the same back', function () {
  var S = bountyHero('warden', 45, 3), now = Date.UTC(2026, 11, 24, 15), i; A.syncClock(S, now, 0);
  var c = A.bountyView(S).swaps.cost; near(c / D.coinHour(45) * 60, 5, 0.2);
  for (i = 0; i < 3; i++) { var b = S.bounty.list[i], k = I.bountyKey(b), c0 = S.coins, r = A.bountySwap(S, b.id); assert.ok(r.ok); near(c0 - S.coins, c * (i + 1), 100); assert.notStrictEqual(I.bountyKey(S.bounty.list[i]), k); assert.strictEqual(S.bounty.list[i].id, r.id); }
  S = A.deserialize(A.serialize(S)); assert.strictEqual(A.bountyView(S).swaps.n, 3); A.syncClock(S, now + 10 * 3600e3, 0); assert.strictEqual(A.bountyView(S).swaps.cost, c);
  S.coins = 0; assert.strictEqual(A.bountySwap(S, S.bounty.list[0].id).why, 'coins'); assert.strictEqual(A.bountySwap(S, 'b999').why, 'unknown');
  // one thing in the tracker: a bounty or a quest
  var id = S.bounty.list[1].id, q = Object.keys(S.quests.active)[0]; assert.ok(A.setQuestFocus(S, id).ok && A.bountyView(S).list[1].focus && !S.quests.focus); assert.ok(A.setQuestFocus(S, q).ok && S.quests.focus === q && !S.bounty.focus); A.setQuestFocus(S, id); A.setQuestFocus(S, null); assert.ok(!S.bounty.focus && !S.quests.focus);
});
test('bounties: ten hours away count like ten hours watched, several done in one absence', function () {
  var live = 0, off = 0, dl = 0;
  function part(S) { return A.bountyView(S).list.reduce(function (n, b) { return n + b.tokens * b.have / b.need; }, 0); }
  withConst({ rareChance: 0 }, function () {   // (a rare beast is luck: counted below)
    [['warden', 45], ['stalker', 100], ['pyro', 45], ['hex', 100]].forEach(function (x, i) {
      function mk() { var S = bountyHero(x[0], x[1], i + 1), t = D.tierFor(x[1]); S.bag['food' + t] = S.bag['pot' + t] = 1e5; A.setTask(S, { type: 'fight', zone: S.bounty.list.filter(function (b) { return I.bountyFits(S, b); })[0].zone }); return S; }
      var S = mk(); for (var h = 0; h < 36000; h += 20) run(S, 20).forEach(function (e) { if (e.type === 'bountyDone') live += e.tokens; }); live += part(S);
      S = mk(); var s = A.offline(S, 36000); off += s.bounties.tokens + part(S); assert.ok(s.bounties.done >= 2, x + ' only ' + s.bounties.done); assert.strictEqual(s.bounties.done, S.stats.bounties); assert.ok(S.bag.gtoken >= s.bounties.tokens); assert.strictEqual(s.bounties.chests, Math.floor(s.bounties.done / 5)); dl += s.bounties.done;
    });
  });
  near(off / live, 1, 0.1, 'tokens away and watched ' + off + ' / ' + live); assert.ok(dl >= 12);
  var S = bountyHero('warden', 60, 3), E = [], b = only(S, { kind: 'rare', zone: 'rimefang', n: 1, tokens: 3 }); I.bountyStretch(S, E, 'rimefang', 50, 2, { yeti: 3, 'polar bear': 1 }, {}, [20]); assert.strictEqual(E.filter(function (e) { return e.type === 'bountyDone'; }).length, 1);
  b = only(S, { kind: 'foe', zone: 'rimefang', foe: 1, n: 999 }); I.bountyStretch(S, E, 'rimefang', 50, 2, { yeti: 3, 'polar bear': 1 }, {}, []); near(b.have, 36, 1);
});
test('bounties: a save without a board gets one, and one with a board keeps it', function () {
  var S = bountyHero('lantern', 70, 4); S.bounty.list[1].have = 1; var T = A.deserialize(A.serialize(S)); assert.deepStrictEqual(JSON.parse(JSON.stringify(T.bounty)), JSON.parse(JSON.stringify(S.bounty)));
  var o = JSON.parse(A.serialize(S)); delete o.state.bounty; delete o.state.stats.bounties; T = A.deserialize(JSON.stringify(o)); assert.ok(!T.bounty && T.stats.bounties === 0); assert.ok(!A.bountyView(T).open); assert.ok(run(T, 0.1).some(function (e) { return e.type === 'bountyOpen'; })); assert.strictEqual(A.bountyView(T).list.length, 3);
  T.stats.bounties = 9; T.bounty.list[0].have = T.bounty.list[0].n; if (T.bounty.list[0].kind === 'goods') T.bag[T.bounty.list[0].key] = 999; run(T, 0.1); A.realmChecks(T); assert.ok(T.ach.bounties_10 && T.records.marks.bounty1 != null); assert.strictEqual(D.TITLES[D.ACH.bounties_200.title].name, 'the Tireless Hunter');
});

test('a foe far above the hero is out of reach, one of their own band is not', () => {
  assert.equal(A.outmatched(31, 41), 1); assert.equal(A.outmatched(90, 100), 1); assert.ok(A.outmatched(31, 96) > 4);
  const play = (zone, foe, lvl) => {
    const S = A.newGame({ name: 'x', cls: 'warden', seed: 5 }); S.hero.lvl = 31;
    for (const b of ['sword', 'shield', 'helm', 'hauberk', 'greaves', 'gloves', 'boots', 'ring', 'amulet']) S.items.push(A.makeItem(S, b, 6, 4, 31));
    A.equipBest(S); S.hero.hp = A.heroStats(S).maxHp; S.bag.food6 = 500; S.bag.pot6 = 200;
    assert.ok(A.setTask(S, { type: 'fight', zone, foe, foeLvl: lvl, elite: 'never' }).ok); let won = 0, lost = 0;
    for (let i = 0; i < 2400 && won + lost < 4; i++) for (const e of A.step(S, 0.25)) { if (e.type === 'foeDeath') won++; if (e.type === 'heroDefeat') lost++; }
    return { won, lost };
  };
  assert.equal(play('abyss', 3, 96).won, 0, 'a level 96 foe is not worn down on food and potions');
  assert.equal(play('ashdune', 0, 35).lost, 0);
});
