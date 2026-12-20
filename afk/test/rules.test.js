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
  var Z = A.zoneForLevel(S.hero.lvl), K = D.CLASSES[S.cls];
  S.gear.weapon = A.makeItem(S, K.weapon, Z.tier, 1);
  S.gear.offhand = A.makeItem(S, K.offhand, Z.tier, 1);
  ['helm', 'hauberk', 'greaves', 'gloves', 'boots'].forEach(function (b) { var it = A.makeItem(S, b, Z.tier, 1); S.gear[it.slot] = it; });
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
  assert.strictEqual(e.hp, Math.round((C.foeHpBase + C.foeHpLin * 10 + C.foeHpSq * 100) * 2.8));
  near(e.dmax / f.dmax, 1.3, 1e-9);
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
  var S = hero('purse', 'human', 5, 4); S.bag = { food1: 50 };
  fightTask(S, { elite: 'only' });
  var E = run(S, 400);
  var eats = E.filter(function (e) { return e.type === 'eat'; });
  assert.ok(eats.length > 0);
  assert.ok(S.bag.food1 < 50);
  assert.strictEqual(S.stats.foodEaten, 50 - S.bag.food1);
});

// ---------------------------------------------------------------- class perks
test('Shieldwarden: every 4th swing is a Shield Slam that delays the foe swing by 0.6 s', function () {
  var S = hero('warden', 'human', 8, 2); fightTask(S, { foeLvl: 8, elite: 'never' });
  var E = run(S, 60);
  var swings = E.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; });
  swings.slice(0, 8).forEach(function (e, i) { assert.strictEqual(e.special, (i + 1) % 4 === 0 ? 'Shield Slam' : null); });
  // a stagger pushes the next foe swing back by slamDelay
  // (ghoul, level 8: 2.4 s interval) - check every stagger that falls between two foe swings of one fight
  var checked = 0, lastFoe = null, pending = false;
  E.forEach(function (e) {
    if (e.type === 'engage' || e.type === 'foeDeath') { lastFoe = null; pending = false; }
    if (e.type === 'stagger') pending = true;
    if (e.type === 'swing' && e.who === 'foe') {
      if (lastFoe != null) { near(e.t - lastFoe, 2.4 + (pending ? C.slamDelay : 0), 1e-6, 'foe swing gap'); checked++; }
      lastFoe = e.t; pending = false;
    }
    if (e.type === 'eat') lastFoe = null;
  });
  assert.ok(checked > 5 && E.some(function (e) { return e.type === 'stagger'; }));
  var foeIvl = 2.4;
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
  var shots = E2.filter(function (e) { return e.type === 'swing' && e.who === 'hero'; });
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
  var T = hero('warden', 'human', 5, 13); fightTask(T, { elite: 'only' });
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
      var L = hero(c[0], c[1], c[2], seed), O = A.clone(L);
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
  var S = hero('purse', 'human', 5, 8); S.bag = { food1: 6 };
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
test('data: zone foes match DC3D.ROSTERS, the Barrow elite is a DC3D.EXTRAS boss with a kit', function () {
  var M = require(path.join(__dirname, '../m3d.js'));
  var DC = globalThis.DC3D || M.DC3D || M;
  D.ZONES.forEach(function (Z) {
    var R = DC.ROSTERS[Z.roster];
    assert.ok(R && R.length === 20, Z.roster);
    Z.foes.concat(Z.elite.src === 'roster' ? [Z.elite] : []).forEach(function (f) {
      var e = DC.ROSTERS[f.roster || Z.roster][f.lvl - 1];
      assert.strictEqual(e.lvl, f.lvl); assert.strictEqual(e.nm, f.nm, Z.id + ' ' + f.nm);
      assert.strictEqual(e.kit, f.kit, f.nm + ' kit'); assert.strictEqual(e.sizeK, f.sizeK, f.nm + ' size');
    });
    assert.strictEqual(Z.foes.length, 5);
    Z.foes.forEach(function (f, i) { assert.strictEqual(f.lvl, Z.min + i); });
  });
  var bz = D.ZONES[3].elite, ex = null;
  for (var k in DC.EXTRAS) if (DC.EXTRAS[k].nm === bz.nm) ex = DC.EXTRAS[k];
  assert.ok(ex, 'extras ' + bz.nm);
  assert.strictEqual(ex.kit, bz.kit); assert.ok(ex.kit); assert.ok(ex.undead);
  // the design's elites
  assert.deepStrictEqual(D.ZONES.map(function (z) { return z.elite.nm; }), ['owlbear', 'wight', 'hydra', 'royal mummy']);
  assert.strictEqual(D.ZONES[2].elite.lvl, 16);
});
test('data: every recipe input exists, every recipe output is known', function () {
  for (var id in D.RECIPES) {
    var R = D.RECIPES[id];
    for (var k in R.ins) assert.ok(D.MATS[k], id + ' input ' + k);
    assert.ok(R.out ? D.MATS[R.out] : (R.base ? D.BASES[R.base] : R.tool), id);
    assert.ok(R.lvl >= 1 && R.lvl <= C.maxLevel);
  }
  D.CLASS_IDS.forEach(function (c) { var K = D.CLASSES[c]; assert.ok(D.BASES[K.weapon] && D.BASES[K.offhand]); });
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
