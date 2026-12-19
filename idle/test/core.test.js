#!/usr/bin/env node
/* Depthcrawl Idle - core tests.   node idle/test/core.test.js   (exit code 1 on any failure) */
'use strict';
const assert = require('node:assert');
const path = require('path');
const DCCore = require('../core.js');
const { loadRosters, mimicRosters, makeBot } = require('./sim.js');

const A = DCCore.actions, V = DCCore.view;
const ROSTERS = loadRosters();
let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + String(e && e.stack || e).split('\n').slice(0, 4).join('\n       ')); }
}
function ms(fn) { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; }

// every number anywhere in `x` must be finite
function assertFinite(x, where, allowInf) {
  const stack = [[x, where]];
  while (stack.length) {
    const [v, p] = stack.pop();
    if (typeof v === 'number') {
      if (v !== v) assert.fail('NaN at ' + p);
      if (!allowInf && (v === Infinity || v === -Infinity)) assert.fail('Infinity at ' + p);
    } else if (v && typeof v === 'object') {
      for (const k of Object.keys(v)) stack.push([v[k], p + '.' + k]);
    }
  }
}
function allViews(s) {
  const out = {};
  for (const k of Object.keys(V)) { if (k === 'bulk' || k === 'biome') continue; out[k] = V[k](s); }
  out.biome = V.biome(s); out.biomeN = V.biome(123); out.hazardN = V.hazard(s, 1234);
  out.talents = DCCore.DEFS.party.map(p => V.talents(s, p.id));
  out.bulkT = V.bulk(s, 'training', 'might', 'max'); out.bulkP = V.bulk(s, 'party', 'fighter', 10); out.bulkR = V.bulk(s, 'rune', 'ash', 'max');
  return out;
}
// a scripted "player": deterministic mix of ticks and actions
function script(s, steps) {
  for (let i = 0; i < steps; i++) {
    DCCore.tick(s, 0.25 + (i % 7) * 0.11);
    if (i % 3 === 0) A.strike(s);
    if (i % 11 === 0) A.buyTraining(s, ['might', 'vitality', 'fortune', 'swiftness', 'precision'][i % 5], 1);
    if (i % 17 === 0) A.buyTraining(s, 'might', 'max');
    if (i % 23 === 0) for (const p of DCCore.DEFS.party) A.levelParty(s, p.id, 1);
    if (i % 41 === 0) { A.equipBest(s); A.salvageAll(s, 0); for (const sl of DCCore.DEFS.slots) A.reforge(s, sl.id); }
    if (i % 97 === 0) A.setTrade(s, DCCore.DEFS.trades[(i / 97) % 4].id);
    if (i % 131 === 0) A.toggleAuto(s, 'descend', true);
    if (i % 50 === 0) DCCore.drainEvents(s);
  }
  return s;
}
// a bot-played game of `secs` seconds
function played(secs, seed, craft) {
  const s = DCCore.create(ROSTERS, { seed: seed || 7 }), bot = makeBot(s, { stall: 600, craft: craft ? 1 : 0 });
  for (let t = 1; t <= secs; t++) { DCCore.tick(s, 1); DCCore.drainEvents(s); if (t % 10 === 0) bot.act(); }
  return s;
}
const MID = DCCore.save(played(1500)); // ~25 min in: party, gear, a boss wall

console.log('core.js v' + DCCore.VERSION + ' - rosters: ' + Object.keys(ROSTERS).join(', '));

// ------------------------------------------------------------ basics
test('create: sane fresh state, all views work', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(s.v, DCCore.VERSION);
  assert.strictEqual(s.depth, 1); assert.strictEqual(s.gold, 0); assert.strictEqual(s.loadError, null);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  const m = V.monster(s);
  assert.strictEqual(m.biome, 'dungeon'); assert.strictEqual(m.index, 0); assert.strictEqual(m.nm, ROSTERS.dungeon[0].nm);
  assert.strictEqual(V.training(s).length, DCCore.DEFS.training.length);
  assert.strictEqual(V.party(s).length, 8); assert.strictEqual(V.gear(s).length, 8);
  assert.ok(DCCore.DEFS.achievements.length >= 20);
  for (const p of DCCore.DEFS.party) assert.ok(typeof p.cls === 'string' && p.cls.length > 0);
});

test('biomes cycle every 20 depths through all ten rosters', () => {
  const keys = DCCore.DEFS.biomes.map(b => b.key);
  assert.deepStrictEqual(keys, ['dungeon', 'beast', 'swamp', 'desert', 'tundra', 'sea', 'human', 'cultist', 'construct', 'undead']);
  assert.strictEqual(V.biome(1).key, 'dungeon'); assert.strictEqual(V.biome(20).key, 'dungeon'); assert.strictEqual(V.biome(21).key, 'beast');
  assert.strictEqual(V.biome(200).key, 'undead'); assert.strictEqual(V.biome(201).key, 'dungeon'); assert.strictEqual(V.biome(201).cycle, 1);
  assert.strictEqual(V.biome(25).index, 4); assert.strictEqual(V.biome(25).isBossDepth, true); assert.strictEqual(V.biome(24).isBossDepth, false);
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.maxDepth = 400;
  for (const d of [1, 21, 47, 105, 399]) {
    A.setDepth(s, d);
    const m = V.monster(s), b = V.biome(d);
    assert.strictEqual(m.biome, b.key); assert.strictEqual(m.nm, ROSTERS[b.key][(d - 1) % 20].nm);
  }
});

test('missing / partial / junk rosters fall back to dungeon', () => {
  for (const r of [null, undefined, {}, { dungeon: ROSTERS.dungeon }, { dungeon: [], beast: 'x' }, { beast: [{ nm: 'only one' }] }, mimicRosters()]) {
    const s = DCCore.create(r, { seed: 3 });
    s.maxDepth = 60; A.setDepth(s, 30);
    for (let i = 0; i < 50; i++) DCCore.tick(s, 0.5);
    const m = V.monster(s);
    assert.ok(typeof m.nm === 'string' && m.nm.length > 0);
    assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  }
  const s = DCCore.create({ dungeon: ROSTERS.dungeon }, { seed: 3 });
  s.maxDepth = 60; A.setDepth(s, 25);
  assert.strictEqual(V.monster(s).biome, 'dungeon'); assert.strictEqual(V.biome(25).key, 'beast');
});

test('format / formatTime', () => {
  assert.strictEqual(DCCore.format(0), '0'); assert.strictEqual(DCCore.format(999), '999'); assert.strictEqual(DCCore.format(12.34), '12.3');
  assert.strictEqual(DCCore.format(1234), '1.23K'); assert.strictEqual(DCCore.format(4.56e6), '4.56M'); assert.strictEqual(DCCore.format(999999), '1.00M');
  assert.strictEqual(DCCore.format(1e9), '1.00B'); assert.strictEqual(DCCore.format(1.5e33), '1.50Dc'); assert.strictEqual(DCCore.format(1.234e45), '1.23e45');
  assert.strictEqual(DCCore.format(-1500), '-1.50K'); assert.strictEqual(DCCore.format(NaN), '0'); assert.strictEqual(DCCore.format(Infinity), '\u221e');
  assert.strictEqual(DCCore.format(1e300), '1.00e300'); assert.strictEqual(DCCore.format(undefined), '0');
  assert.strictEqual(DCCore.formatTime(5), '5s'); assert.strictEqual(DCCore.formatTime(65), '1m 05s'); assert.strictEqual(DCCore.formatTime(3720), '1h 02m');
  assert.strictEqual(DCCore.formatTime(90000), '1d 01h'); assert.strictEqual(DCCore.formatTime(NaN), '0s'); assert.strictEqual(DCCore.formatTime(-3), '0s');
});

// ------------------------------------------------------------ determinism / saves
test('determinism: same seed + same actions = identical save', () => {
  const a = script(DCCore.create(ROSTERS, { seed: 42 }), 3000), b = script(DCCore.create(ROSTERS, { seed: 42 }), 3000);
  assert.strictEqual(DCCore.save(a), DCCore.save(b));
  assert.ok(a.stats.kills > 50, 'the script should actually play');
  const c = script(DCCore.create(ROSTERS, { seed: 43 }), 3000);
  assert.notStrictEqual(DCCore.save(a), DCCore.save(c));
});

test('save: plain JSON without events / loadError', () => {
  const s = script(DCCore.create(ROSTERS, { seed: 5 }), 400);
  assert.ok(s.events.length > 0);
  const o = JSON.parse(DCCore.save(s));
  assert.ok(!('events' in o)); assert.ok(!('loadError' in o)); assert.strictEqual(o.v, DCCore.VERSION);
  assert.ok(DCCore.save(s).length < 20000, 'save stays compact');
});

test('save/load round trip mid-game, and both copies continue identically', () => {
  const a = DCCore.load(ROSTERS, MID);
  assert.strictEqual(a.loadError, null);
  assert.strictEqual(DCCore.save(a), MID);
  assert.ok(a.inv.length + V.gear(a).filter(g => g.item).length > 0, 'fixture has gear');
  const b = DCCore.load(ROSTERS, JSON.parse(MID)); // object input works too
  script(a, 1500); script(b, 1500);
  assert.strictEqual(DCCore.save(a), DCCore.save(b));
  // mid-fight round trip (monster alive, timers running)
  const c = DCCore.create(ROSTERS, { seed: 9 });
  for (let i = 0; i < 37; i++) DCCore.tick(c, 0.05);
  assert.ok(c.mon.hp > 0);
  const d = DCCore.load(ROSTERS, DCCore.save(c));
  assert.strictEqual(DCCore.save(d), DCCore.save(c));
  script(c, 300); script(d, 300);
  assert.strictEqual(DCCore.save(c), DCCore.save(d));
});

test('load: garbage never throws, returns a fresh state with loadError', () => {
  const junk = [undefined, null, '', 'not json', '{', '[]', '[1,2]', 'null', '42', '"str"', 42, true, [], '{}', {}, { gold: 5 }, '{"v":"x"}', { v: NaN }];
  for (const j of junk) {
    const s = DCCore.load(ROSTERS, j);
    assert.ok(typeof s.loadError === 'string' && s.loadError.length > 0, 'expected an error flag for ' + JSON.stringify(j));
    assert.strictEqual(s.depth, 1); assert.strictEqual(s.gold, 0);
    DCCore.tick(s, 1); assertFinite(s, 'state');
  }
});

test('load: partial / old / hostile saves are repaired field by field', () => {
  let s = DCCore.load(ROSTERS, { v: 1 });
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.depth, 1);
  s = DCCore.load(ROSTERS, { v: 0, gold: 500, depth: 7, maxDepth: 3 }); // older version, inconsistent depth
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.gold, 500); assert.strictEqual(s.depth, 7); assert.ok(s.maxDepth >= 7);
  s = DCCore.load(ROSTERS, { v: 99, gold: 1 });
  assert.ok(/newer/.test(s.loadError)); assert.strictEqual(s.gold, 1);
  const hostile = {
    v: 1, gold: -5, shards: 'lots', runes: 1e999, depth: -3, maxDepth: 'deep', kills: null, rng: 'x', seed: -1,
    hero: { lvl: 0, xp: NaN, hp: -1, dead: 999, stun: 'y' }, mon: { hp: 5, max: 0 }, training: { might: -4, swiftness: 9999, bogus: 3 },
    party: [1, 2, 3], pT: 'no', gear: { weapon: { s: 'ring', q: 2, il: 5, a: [] }, head: 'hat', chest: { s: 'chest', q: 99, il: -4, up: 1e9, a: [['dmg', 5], ['nope', 1], 7] } },
    inv: [null, 5, { s: 'weapon' }, { s: 'pants' }].concat(new Array(100).fill({ s: 'ring', q: 1, il: 3, a: [['gold', 0.7]] })),
    auto: { descend: 'yes', salvage: 77 }, trades: { active: 'baking', xp: { mining: -1, fishing: 1e999 } }, runeUp: { ash: 2.7, iron: 500 },
    ach: { first_blood: true, nope: 1 }, stats: { kills: 'many', bestDepth: 4 }, run: null, nextId: -1, extra: { a: 1 }
  };
  s = DCCore.load(ROSTERS, JSON.stringify(hostile));
  assert.strictEqual(s.loadError, null);
  assert.strictEqual(s.gold, 0); assert.strictEqual(s.depth, 1); assert.strictEqual(s.hero.lvl, 1);
  assert.strictEqual(s.training.might, 0); assert.strictEqual(s.training.swiftness, 50); assert.ok(!('bogus' in s.training));
  assert.strictEqual(s.gear.weapon, null); assert.strictEqual(s.gear.head, null);
  assert.strictEqual(s.gear.chest.q, 4); assert.strictEqual(s.gear.chest.il, 1); assert.strictEqual(s.gear.chest.up, DCCore.DEFS.balance.maxUp);
  assert.deepStrictEqual(s.gear.chest.a, [['dmg', 1]]);
  assert.strictEqual(s.inv.length, DCCore.DEFS.balance.invCap);
  assert.strictEqual(new Set(s.inv.map(i => i.id)).size, s.inv.length, 'item ids are unique');
  assert.strictEqual(s.trades.active, 'mining'); assert.strictEqual(s.runeUp.ash, 2); assert.strictEqual(s.runeUp.iron, 20);
  assert.deepStrictEqual(s.ach, { first_blood: 1 }); assert.strictEqual(s.auto.salvage, 4);
  assert.ok(!('extra' in s));
  assertFinite(s, 'state');
  script(s, 300); assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  // every single field knocked out of a real save still loads
  const base = JSON.parse(MID);
  for (const k of Object.keys(base)) {
    for (const bad of [undefined, null, 'x', -1, [], {}]) {
      const o = JSON.parse(MID);
      if (bad === undefined) delete o[k]; else o[k] = bad;
      if (k === 'v' && typeof bad !== 'number') { assert.ok(DCCore.load(ROSTERS, o).loadError); continue; }
      const t = DCCore.load(ROSTERS, o);
      DCCore.tick(t, 2); assertFinite(t, 'state after bad ' + k); assertFinite(allViews(t), 'views after bad ' + k, true);
    }
  }
});

// ------------------------------------------------------------ actions
test('strike: hits, cooldown, refusals', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.strike(s), false, 'nothing spawned yet');
  DCCore.tick(s, 0.5);
  s.mon.hp = s.mon.max = 1e6; // a punching bag
  DCCore.drainEvents(s);
  assert.strictEqual(V.hero(s).strikeReady, true);
  assert.strictEqual(A.strike(s), true);
  const ev = DCCore.drainEvents(s).filter(e => e.src === 'strike');
  assert.strictEqual(ev.length, 1);
  assert.ok(ev[0].t === 'hit' && ev[0].dmg >= V.hero(s).strikeDamage - 1e-9);
  assert.strictEqual(A.strike(s), false, 'cooldown');
  DCCore.tick(s, 0.25);
  assert.strictEqual(A.strike(s), true);
  assert.strictEqual(s.stats.strikes, 2);
  s.hero.dead = 3; s.sCd = 0;
  assert.strictEqual(A.strike(s), false, 'dead heroes do not strike');
});

test('buyTraining: costs, bulk, max levels, refusals', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.buyTraining(s, 'might'), false, 'no gold');
  assert.strictEqual(A.buyTraining(s, 'nope', 1), false);
  s.gold = 1e6;
  const row = V.training(s).find(r => r.id === 'might');
  assert.ok(row.affordable && row.dDps > 0);
  const dmg0 = V.hero(s).damage;
  assert.strictEqual(A.buyTraining(s, 'might'), true);
  assert.strictEqual(s.gold, 1e6 - row.cost); assert.strictEqual(s.training.might, 1);
  assert.ok(V.hero(s).damage > dmg0);
  for (const bad of [0, -1, 'lots', NaN, null, 0.5]) assert.strictEqual(A.buyTraining(s, 'might', bad), false);
  const b = V.bulk(s, 'training', 'might', 10), g = s.gold;
  assert.strictEqual(b.count, 10); assert.strictEqual(A.buyTraining(s, 'might', 10), true);
  assert.strictEqual(s.training.might, 11); assert.ok(Math.abs(g - s.gold - b.cost) < 1e-6);
  s.gold = 100;
  assert.strictEqual(A.buyTraining(s, 'vitality', 1000), false, 'cannot afford all 1000 -> refuse');
  assert.strictEqual(s.training.vitality, 0);
  const bm = V.bulk(s, 'training', 'vitality', 'max');
  assert.ok(bm.count >= 1 && bm.cost <= 100);
  assert.strictEqual(A.buyTraining(s, 'vitality', 'max'), true);
  assert.strictEqual(s.training.vitality, bm.count); assert.ok(s.gold >= 0);
  assert.strictEqual(V.bulk(s, 'training', 'vitality', 'max').count, 0);
  assert.strictEqual(A.buyTraining(s, 'vitality', 'max'), false);
  s.gold = 1e300;
  assert.strictEqual(A.buyTraining(s, 'swiftness', 'max'), true);
  assert.strictEqual(s.training.swiftness, 50);
  assert.strictEqual(A.buyTraining(s, 'swiftness', 1), false, 'maxed');
  const sw = V.training(s).find(r => r.id === 'swiftness');
  assert.ok(sw.maxed && !sw.affordable);
  assert.strictEqual(A.buyTraining(s, 'precision', 1000), true, 'count is clamped to the cap');
  assert.strictEqual(s.training.precision, 45);
});

test('levelParty / hire: order, costs, milestones', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.hire(s, 'fighter'), false, 'no gold');
  s.gold = 1e12;
  assert.strictEqual(A.hire(s, 'rogue'), false, 'must hire in order');
  assert.strictEqual(A.levelParty(s, 'warlock', 1), false);
  assert.strictEqual(A.hire(s, 'bard'), false);
  const rows = V.party(s);
  assert.ok(rows[0].unlocked && !rows[1].unlocked && !rows[0].hired && rows[0].nextDps > 0);
  assert.strictEqual(A.hire(s, 'fighter'), true);
  assert.strictEqual(A.hire(s, 'fighter'), false, 'already hired');
  assert.strictEqual(s.party.fighter, 1); assert.strictEqual(s.gold, 1e12 - rows[0].cost);
  assert.ok(V.party(s)[1].unlocked);
  const d1 = V.party(s)[0].dps;
  assert.strictEqual(A.levelParty(s, 'fighter', 9), true);
  const r10 = V.party(s)[0];
  assert.strictEqual(r10.level, 10); assert.strictEqual(r10.milestoneMult, 2); assert.strictEqual(r10.nextMilestone, 25);
  assert.ok(Math.abs(r10.dps / d1 - 20) < 1e-6, 'level 10 = 10 levels x2 milestone');
  for (const p of DCCore.DEFS.party.slice(1)) assert.strictEqual(A.hire(s, p.id), true);
  assert.strictEqual(V.party(s).filter(r => r.hired).length, 8);
  const h = V.hero(s);
  assert.strictEqual(h.breakdown.length, 9);
  assert.ok(Math.abs(h.breakdown.reduce((a, b) => a + b.share, 0) - 1) < 1e-9);
  assert.ok(Math.abs(h.heroDps + h.partyDps - h.totalDps) < h.totalDps * 1e-9);
  s.gold = 0;
  assert.strictEqual(A.levelParty(s, 'fighter', 'max'), false);
});

function giveItem(s, slot, q, il) {
  const it = { id: s.nextId++, s: slot, n: 'Test ' + slot, q: q, il: il, up: 0, a: q > 0 ? [['dmg', 0.8]] : [] };
  s.inv.push(it);
  return it;
}
test('equip / unequip / salvage / reforge / equipBest', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.equip(s, 12345), false); assert.strictEqual(A.salvage(s, 12345), false);
  assert.strictEqual(A.unequip(s, 'weapon'), false); assert.strictEqual(A.reforge(s, 'weapon'), false);
  assert.strictEqual(A.salvageAll(s), false); assert.strictEqual(A.equipBest(s), false);
  const w1 = giveItem(s, 'weapon', 0, 5), w2 = giveItem(s, 'weapon', 2, 10), r1 = giveItem(s, 'ring', 1, 5), r2 = giveItem(s, 'ring', 1, 6), r3 = giveItem(s, 'ring', 3, 9);
  let iv = V.inventory(s);
  assert.strictEqual(iv.count, 5);
  assert.ok(iv.items[0].compare.upgrade && iv.items[0].compare.dDps > 0 && iv.items[0].compare.slot === 'weapon');
  assert.strictEqual(A.equip(s, w1.id, 'head'), false, 'wrong slot');
  const dps0 = V.hero(s).totalDps;
  assert.strictEqual(A.equip(s, w1.id), true);
  assert.ok(V.hero(s).totalDps > dps0); assert.strictEqual(s.gear.weapon.id, w1.id); assert.strictEqual(s.inv.length, 4);
  assert.strictEqual(A.equip(s, w1.id), false, 'no longer in the inventory');
  assert.strictEqual(A.equip(s, w2.id), true, 'swap');
  assert.strictEqual(s.gear.weapon.id, w2.id); assert.ok(s.inv.some(i => i.id === w1.id));
  assert.strictEqual(V.inventory(s).items.find(i => i.id === w1.id).compare.upgrade, false);
  assert.strictEqual(A.equip(s, r1.id), true); assert.strictEqual(s.gear.ring1.id, r1.id);
  assert.strictEqual(A.equip(s, r2.id), true); assert.strictEqual(s.gear.ring2.id, r2.id, 'second ring takes the empty slot');
  assert.strictEqual(A.equip(s, r3.id, 'weapon'), false);
  assert.strictEqual(A.equip(s, r3.id, 'ring2'), true); assert.strictEqual(s.gear.ring2.id, r3.id);
  // salvage
  const g = s.gold, sh = s.shards, v = V.inventory(s).items.find(i => i.id === w1.id).salvage;
  assert.strictEqual(A.salvage(s, w1.id), true);
  assert.ok(Math.abs(s.gold - g - v.gold) < 1e-9); assert.strictEqual(s.shards - sh, v.shards); assert.ok(v.shards >= 1);
  // reforge
  const gv = V.gear(s).find(x => x.slot === 'weapon');
  assert.ok(gv.item.equipped && gv.item.reforgeCost > 0);
  s.shards = 0; assert.strictEqual(A.reforge(s, 'weapon'), false, 'no shards');
  s.shards = 1e9;
  const before = V.hero(s).allDamageMult;
  assert.strictEqual(A.reforge(s, 'weapon'), true);
  assert.strictEqual(s.gear.weapon.up, 1); assert.strictEqual(s.shards, 1e9 - gv.item.reforgeCost); assert.ok(V.hero(s).allDamageMult > before);
  while (A.reforge(s, 'weapon')) { /* to the cap */ }
  assert.strictEqual(s.gear.weapon.up, DCCore.DEFS.balance.maxUp);
  assert.strictEqual(V.gear(s).find(x => x.slot === 'weapon').item.reforgeCost, null);
  assert.strictEqual(A.reforge(s, 'nope'), false);
  // unequip
  assert.strictEqual(A.unequip(s, 'weapon'), true); assert.strictEqual(s.gear.weapon, null);
  assert.strictEqual(A.unequip(s, 'weapon'), false);
  while (s.inv.length < DCCore.DEFS.balance.invCap) giveItem(s, 'head', 0, 1);
  assert.strictEqual(A.unequip(s, 'ring1'), false, 'inventory full');
  // equipBest + salvageAll
  assert.strictEqual(A.equipBest(s), true);
  assert.ok(s.gear.weapon && s.gear.head);
  assert.strictEqual(A.equipBest(s), false, 'nothing left to improve');
  giveItem(s, 'chest', 4, 3);
  const n = s.inv.length;
  assert.strictEqual(A.salvageAll(s, 0), true);
  assert.ok(s.inv.length < n && s.inv.every(i => i.q > 0));
  assert.strictEqual(A.salvageAll(s, -1), false); assert.strictEqual(A.salvageAll(s, 'x'), false);
  assert.strictEqual(A.salvageAll(s), true); assert.strictEqual(s.inv.length, 0);
  assertFinite(s, 'state');
});

test('auto-equip, auto-salvage and the inventory cap on drops', () => {
  const s = played(900, 11);
  assert.ok(s.stats.items > 5, 'loot dropped');
  assert.ok(V.gear(s).filter(g => g.item).length >= 3, 'auto-equip filled slots');
  assert.ok(s.inv.length <= DCCore.DEFS.balance.invCap);
  const t = DCCore.create(ROSTERS, { seed: 11 });
  A.toggleAuto(t, 'equip', false); assert.strictEqual(A.setAutoSalvage(t, 4), true);
  t.gold = 1e7; A.buyTraining(t, 'might', 60); A.buyTraining(t, 'vitality', 60);
  for (let i = 0; i < 900; i++) DCCore.tick(t, 1);
  assert.ok(t.stats.items > 5);
  assert.ok(V.gear(t).every(g => !g.item), 'auto-equip off');
  assert.ok(t.inv.every(i => i.q === 4), 'everything below Unique was salvaged');
  assert.ok(t.stats.salvaged > 0 && t.shards > 0);
  const lootEv = DCCore.drainEvents(t).filter(e => e.t === 'loot');
  assert.ok(lootEv.length > 0 && lootEv.every(e => e.item && (e.auto === 'salvaged' || e.auto === null)));
});

test('setTrade / toggleAuto / setAutoSalvage', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.strictEqual(A.setTrade(s, 'mining'), false, 'already active');
  assert.strictEqual(A.setTrade(s, 'smithing'), false);
  assert.strictEqual(A.setTrade(s, 'fishing'), true); assert.strictEqual(V.trades(s).active, 'fishing');
  assert.strictEqual(A.toggleAuto(s, 'nope'), false);
  assert.strictEqual(A.toggleAuto(s, 'descend'), true); assert.strictEqual(V.settings(s).autoDescend, false);
  assert.strictEqual(A.toggleAuto(s, 'descend', true), true); assert.strictEqual(s.auto.descend, true);
  assert.strictEqual(A.toggleAuto(s, 'equip', false), true); assert.strictEqual(V.settings(s).autoEquip, false);
  for (const bad of [-1, 5, 1.5, 'x', NaN]) assert.strictEqual(A.setAutoSalvage(s, bad), false);
  assert.strictEqual(A.setAutoSalvage(s, 2), true); assert.strictEqual(V.inventory(s).autoSalvage, 2);
});

test('trades: xp, levels 1-99, bonuses, only the active one trains', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  A.setTrade(s, 'woodcutting');
  const g0 = V.hero(s).goldMult;
  for (let i = 0; i < 600; i++) DCCore.tick(s, 1);
  const rows = V.trades(s).rows, wc = rows.find(r => r.id === 'woodcutting');
  assert.ok(wc.level >= 5 && wc.active && wc.progress >= 0 && wc.progress < 1 && wc.bonus > 0);
  assert.ok(rows.filter(r => r.id !== 'woodcutting').every(r => r.level === 1 && r.xp === 0));
  assert.ok(V.hero(s).goldMult > g0);
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'tradeLevel' && e.trade === 'woodcutting'));
  s.trades.xp.mining = 1e12;
  DCCore.tick(s, 1);
  const mi = V.trades(s).rows.find(r => r.id === 'mining');
  assert.strictEqual(mi.level, 99); assert.strictEqual(mi.progress, 1); assert.strictEqual(mi.nextMilestone, null);
  A.setTrade(s, 'mining'); DCCore.tick(s, 100); DCCore.applyOffline(s, 1000);
  assertFinite(s, 'state');
});

test('depth travel: setDepth / descend / ascendStairs, quota unlocks stairs', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  A.toggleAuto(s, 'descend', false);
  assert.strictEqual(A.descend(s), false, 'stairs locked'); assert.strictEqual(A.ascendStairs(s), false, 'already at the top');
  for (const bad of [0, -1, 2, 1.5, 'x', NaN, 1]) assert.strictEqual(A.setDepth(s, bad), false);
  s.gold = 1e5; A.buyTraining(s, 'might', 40);
  let guard = 0;
  while (s.maxDepth < 2 && guard++ < 2000) DCCore.tick(s, 0.1);
  const p = V.progress(s);
  assert.strictEqual(p.kills, p.quota); assert.strictEqual(p.depth, 1); assert.strictEqual(p.canDescend, true);
  assert.strictEqual(A.descend(s), true); assert.strictEqual(s.depth, 2); assert.strictEqual(s.kills, 0);
  assert.strictEqual(A.descend(s), false);
  assert.strictEqual(A.ascendStairs(s), true); assert.strictEqual(s.depth, 1);
  s.maxDepth = 50;
  assert.strictEqual(A.setDepth(s, 50), true); assert.strictEqual(A.setDepth(s, 51), false);
  assert.strictEqual(V.monster(s).isBoss, true, 'depth 50 at the frontier is a boss');
  A.setDepth(s, 45); assert.strictEqual(V.monster(s).isBoss, false, 'cleared boss depths are ordinary');
  s.hero.dead = 2; assert.strictEqual(A.setDepth(s, 3), false, 'not while dead');
});

test('combat: boss timer fail pushes back, boss kill unlocks, death retreats and stops auto-descend', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.maxDepth = 5; A.setDepth(s, 5);
  s.gold = 1e6; A.buyTraining(s, 'vitality', 80); s.hero.hp = V.hero(s).maxHp; // sturdy but weak
  let ev = [], guard = 0;
  while (s.depth === 5 && guard++ < 1000) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  assert.ok(ev.some(e => e.t === 'bossStart' && e.depth === 5 && e.time === 30));
  assert.ok(ev.some(e => e.t === 'bossFail' && e.depth === 5));
  assert.strictEqual(s.depth, 4); assert.strictEqual(s.stats.bossFails, 1); assert.strictEqual(s.maxDepth, 5);
  assert.ok(guard > 250 && guard < 400, 'the timer is 30s');
  A.buyTraining(s, 'might', 60); // now strong
  ev = []; guard = 0;
  while (s.maxDepth < 6 && guard++ < 3000) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  assert.ok(ev.some(e => e.t === 'bossKill' && e.depth === 5));
  assert.ok(ev.some(e => e.t === 'kill' && e.boss && e.gold > 0 && e.xp > 0));
  assert.ok(ev.some(e => e.t === 'loot'), 'bosses always drop');
  assert.ok(ev.some(e => e.t === 'depth' && e.depth === 5 && e.from === 4), 'auto-descend retried the boss');
  assert.ok(ev.some(e => e.t === 'levelUp'));
  assert.strictEqual(s.stats.bosses, 1);
  // death
  const d = DCCore.create(ROSTERS, { seed: 2 });
  d.maxDepth = 60; A.setDepth(d, 60);
  ev = []; guard = 0;
  while (d.stats.deaths === 0 && guard++ < 3000) { DCCore.tick(d, 0.1); ev = ev.concat(DCCore.drainEvents(d)); }
  assert.strictEqual(d.stats.deaths, 1); assert.strictEqual(d.depth, 59); assert.strictEqual(d.auto.descend, false);
  assert.ok(ev.some(e => e.t === 'heroHurt' && e.dmg > 0)); assert.ok(ev.some(e => e.t === 'death' && e.depth === 60));
  assert.ok(V.hero(d).dead && V.hero(d).reviveIn > 0 && !V.monster(d).alive);
  assert.strictEqual(A.strike(d), false);
  DCCore.tick(d, 6);
  assert.ok(!V.hero(d).dead && V.hero(d).hp > 0);
  assert.ok(DCCore.drainEvents(d).some(e => e.t === 'revive'));
});

test('buyRune + ascend: validation and reset correctness', () => {
  const s = DCCore.load(ROSTERS, MID);
  assert.strictEqual(A.buyRune(s, 'ash'), false, 'no runes yet'); assert.strictEqual(A.buyRune(s, 'nope'), false);
  s.maxDepth = 20; s.stats.bestDepth = 20;
  assert.strictEqual(V.prestige(s).available, false); assert.strictEqual(A.ascend(s), false);
  s.maxDepth = 30; assert.strictEqual(A.ascend(s), false, 'depth 30 must be cleared, not merely reached');
  s.maxDepth = 46; s.stats.bestDepth = 46; s.gold = 12345; s.shards = 77; s.trades.xp.fishing = 5000;
  s.runeUp.iron = 2; s.runes = 3; s.stats.runes = 9; s.ach.first_blood = 1;
  const p = V.prestige(s);
  assert.ok(p.available && p.runesNow >= 5 && p.cleared === 45 && p.nextAt > 45 && p.runesNext > p.runesNow);
  let prev = 0;
  for (let d = 30; d < 2000; d += 7) { s.maxDepth = d + 1; const r = V.prestige(s).runesNow; assert.ok(r >= prev && r > 0); prev = r; } // monotone
  s.maxDepth = 46;
  const keep = JSON.parse(DCCore.save(s)), time = s.stats.time;
  DCCore.drainEvents(s);
  assert.strictEqual(A.ascend(s), true);
  assert.strictEqual(s.runes, 3 + p.runesNow); assert.strictEqual(s.stats.runes, 9 + p.runesNow); assert.strictEqual(s.stats.ascensions, keep.stats.ascensions + 1);
  assert.strictEqual(s.depth, 11); assert.strictEqual(s.maxDepth, 11); assert.strictEqual(p.startDepth, 11, 'Iron 2 = start at depth 11');
  assert.ok(s.gold > 0 && s.gold < 12345 * 1e3, 'head-start gold only'); assert.strictEqual(s.shards, 0); assert.strictEqual(s.kills, 0);
  assert.deepStrictEqual(s.hero.lvl, 1); assert.strictEqual(s.hero.xp, 0); assert.strictEqual(s.hero.hp, V.hero(s).maxHp);
  assert.ok(Object.values(s.training).every(v => v === 0)); assert.ok(Object.values(s.party).every(v => v === 0));
  assert.ok(Object.values(s.gear).every(v => v === null)); assert.strictEqual(s.inv.length, 0);
  assert.deepStrictEqual(s.trades, keep.trades); assert.deepStrictEqual(s.runeUp, keep.runeUp);
  assert.ok(s.ach.first_blood && s.ach.ascended, 'achievements kept (+ Ascended earned)');
  assert.strictEqual(s.stats.kills, keep.stats.kills); assert.strictEqual(s.stats.bestDepth, 46); assert.strictEqual(s.stats.time, time);
  assert.strictEqual(s.stats.fastest, keep.run.time); assert.strictEqual(s.run.time, 0);
  assert.deepStrictEqual(s.auto, keep.auto);
  const ev = DCCore.drainEvents(s);
  assert.ok(ev.some(e => e.t === 'ascend' && e.runes === p.runesNow && e.depth === 46));
  assert.strictEqual(A.ascend(s), false, 'not again until depth 30 is cleared again');
  // runes
  const rr = V.runes(s);
  assert.strictEqual(rr.runes, s.runes); assert.strictEqual(rr.rows.length, 4);
  const dmg0 = V.hero(s).allDamageMult, gold0 = V.hero(s).goldMult, hp0 = V.hero(s).maxHp, off0 = V.offline(s);
  const have = s.runes, c = rr.rows.find(r => r.id === 'ash').cost;
  assert.strictEqual(A.buyRune(s, 'ash'), true); assert.strictEqual(s.runes, have - c);
  assert.ok(Math.abs(V.hero(s).allDamageMult / dmg0 - 1.5) < 1e-9);
  s.runes = 1000;
  assert.strictEqual(A.buyRune(s, 'bone', 2), true); assert.ok(Math.abs(V.hero(s).goldMult / gold0 - 2) < 1e-9);
  assert.strictEqual(A.buyRune(s, 'iron', 1), true); assert.ok(V.hero(s).maxHp > hp0);
  assert.strictEqual(A.buyRune(s, 'void', 'max'), true);
  assert.strictEqual(s.runeUp.void, 10); assert.strictEqual(A.buyRune(s, 'void'), false, 'maxed');
  const off1 = V.offline(s);
  assert.ok(off1.cap > off0.cap && off1.efficiency > off0.efficiency && off1.efficiency <= 1);
  s.runes = 0; assert.strictEqual(A.buyRune(s, 'ash'), false);
  script(s, 500); assertFinite(s, 'state');
});

test('achievements unlock, pay out and fire one event each', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.ok(V.achievements(s).every(a => !a.done && a.progress >= 0 && a.progress < 1 && a.bonusText));
  const base = V.hero(s).allDamageMult;
  let ev = [];
  for (let i = 0; i < 200 && !s.ach.first_blood; i++) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  assert.strictEqual(ev.filter(e => e.t === 'achievement' && e.id === 'first_blood').length, 1);
  assert.ok(V.achievements(s).find(a => a.id === 'first_blood').done);
  assert.ok(V.hero(s).allDamageMult > base);
  for (let i = 0; i < 100; i++) DCCore.tick(s, 0.1);
  assert.strictEqual(DCCore.drainEvents(s).filter(e => e.t === 'achievement' && e.id === 'first_blood').length, 0);
  const st = V.stats(s);
  assert.ok(st.length >= 12 && st.every(r => typeof r.text === 'string' && r.label));
  assert.ok(st.find(r => r.id === 'kills').value >= 1);
});

// ------------------------------------------------------------ events
test('events: bounded queue, drain empties it, shapes are sane', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.gold = 1e9; A.buyTraining(s, 'might', 50); for (const p of DCCore.DEFS.party) A.levelParty(s, p.id, 5);
  const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    DCCore.tick(s, 0.1);
    assert.ok(s.events.length <= DCCore.DEFS.balance.maxEvents);
    if (i % 400 === 399) for (const e of DCCore.drainEvents(s)) { assert.ok(typeof e.t === 'string'); seen.add(e.t); }
  }
  for (let i = 0; i < 3000; i++) DCCore.tick(s, 0.1); // never drained
  assert.strictEqual(s.events.length, DCCore.DEFS.balance.maxEvents);
  const ev = DCCore.drainEvents(s);
  assert.strictEqual(ev.length, DCCore.DEFS.balance.maxEvents); assert.strictEqual(s.events.length, 0);
  assert.deepStrictEqual(DCCore.drainEvents(s), []);
  for (const t of ['spawn', 'hit', 'kill', 'depth', 'levelUp']) assert.ok(seen.has(t), 'saw ' + t);
  assert.ok(ev.filter(e => e.t === 'hit').every(e => e.dmg > 0 && typeof e.crit === 'boolean' && typeof e.src === 'string'));
  delete s.events; DCCore.tick(s, 1); assert.ok(Array.isArray(s.events), 'a missing queue is recreated');
});

// ------------------------------------------------------------ big dt / offline
test('tick: bad dt is ignored; huge dt is safe, fast and summarised', () => {
  const s = DCCore.load(ROSTERS, MID), snap = DCCore.save(s);
  for (const bad of [0, -5, NaN, Infinity, -Infinity, 'x', null, undefined]) DCCore.tick(s, bad);
  assert.strictEqual(DCCore.save(s), snap);
  DCCore.drainEvents(s);
  for (const dt of [31, 600, 3600, 86400, 1e7, 1e12]) {
    const t = DCCore.load(ROSTERS, MID), gold = t.stats.gold;
    const took = ms(() => DCCore.tick(t, dt));
    assert.ok(took < 50, 'tick(' + dt + ') took ' + took.toFixed(1) + 'ms');
    assertFinite(t, 'state after dt ' + dt);
    const ev = DCCore.drainEvents(t);
    assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].t, 'catchup'); assert.strictEqual(ev[0].seconds, Math.min(dt, 30 * 86400));
    if (dt >= 600) assert.ok(t.stats.gold > gold && ev[0].kills > 0 && ev[0].gold > 0);
    assert.ok(t.stats.time - s.stats.time <= 30 * 86400 + 1, 'catch-up is capped at 30 days');
  }
  // dt just under the threshold is really simulated, in bounded time
  const t = DCCore.load(ROSTERS, MID);
  const took = ms(() => DCCore.tick(t, 30));
  assert.ok(took < 50, 'tick(30) took ' + took.toFixed(1) + 'ms');
  assert.ok(Math.abs(t.stats.time - s.stats.time - 30) < 1e-6);
  // real and analytic paths agree to within an order of magnitude
  const a = DCCore.load(ROSTERS, MID), b = DCCore.load(ROSTERS, MID), g0 = a.stats.gold;
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const ra = a.stats.gold - g0, rb = b.stats.gold - g0;
  assert.ok(rb > ra / 10 && rb < ra * 10, 'real ' + ra + ' vs fast ' + rb);
  assert.ok(Math.abs(a.maxDepth - b.maxDepth) <= 10);
});

test('applyOffline: cap, efficiency, timing, summary, no events', () => {
  const base = DCCore.load(ROSTERS, MID);
  DCCore.drainEvents(base);
  const info = V.offline(base);
  assert.strictEqual(info.cap, 12 * 3600); assert.strictEqual(info.efficiency, 0.5);
  for (const bad of [0, -1, NaN, Infinity, 'x', undefined]) {
    const s = DCCore.load(ROSTERS, MID), sum = DCCore.applyOffline(s, bad);
    assert.strictEqual(sum.seconds, 0); assert.strictEqual(sum.gold, 0); assert.strictEqual(DCCore.save(s), MID);
  }
  const s = DCCore.load(ROSTERS, MID);
  let sum;
  const took = ms(() => { sum = DCCore.applyOffline(s, 7 * 86400); });
  assert.ok(took < 50, 'offline cap took ' + took.toFixed(1) + 'ms');
  assert.strictEqual(sum.requested, 7 * 86400); assert.strictEqual(sum.seconds, 12 * 3600); assert.strictEqual(sum.capped, true);
  assert.strictEqual(sum.cap, 12 * 3600); assert.strictEqual(sum.efficiency, 0.5);
  for (const k of ['gold', 'xp', 'kills', 'bosses', 'deaths', 'levels', 'items', 'depthFrom', 'depthTo', 'depthGained', 'tradeXp']) assert.ok(typeof sum[k] === 'number' && sum[k] >= 0, k);
  assert.ok(sum.gold > 0 && sum.xp > 0 && sum.kills > 100 && sum.tradeXp > 0);
  assert.strictEqual(sum.depthTo - sum.depthFrom, sum.depthGained); assert.strictEqual(sum.depthTo, s.maxDepth);
  assert.deepStrictEqual(Object.keys(sum.tradeLevels).sort(), ['fishing', 'foraging', 'mining', 'woodcutting']);
  assert.ok(Object.values(sum.tradeLevels).reduce((a, b) => a + b, 0) > 0);
  assert.ok(Array.isArray(sum.achievements));
  assert.ok(Math.abs(s.stats.gold - base.stats.gold - sum.gold) <= sum.gold * 0.5 + 1, 'summary gold matches what was banked (salvage aside)');
  assert.strictEqual(s.stats.time - base.stats.time, 12 * 3600); assert.strictEqual(s.stats.offline, 12 * 3600);
  assert.strictEqual(s.events.length, 0, 'offline progress is silent');
  assertFinite(s, 'state'); assertFinite(sum, 'summary'); assertFinite(allViews(s), 'views', true);
  // short absences are not capped; efficiency halves the take
  const a = DCCore.load(ROSTERS, MID), b = DCCore.load(ROSTERS, MID);
  A.toggleAuto(a, 'descend', false); A.toggleAuto(b, 'descend', false);
  const sa = DCCore.applyOffline(a, 600);
  assert.strictEqual(sa.capped, false); assert.strictEqual(sa.seconds, 600);
  b.runeUp.void = 10;
  const sb = DCCore.applyOffline(b, 600);
  assert.strictEqual(sb.efficiency, 1); assert.strictEqual(sb.cap, 32 * 3600);
  assert.ok(sb.gold > sa.gold * 1.5, 'Void improves offline efficiency');
  // deterministic
  const c = DCCore.load(ROSTERS, MID), d = DCCore.load(ROSTERS, MID);
  DCCore.applyOffline(c, 5000); DCCore.applyOffline(d, 5000);
  assert.strictEqual(DCCore.save(c), DCCore.save(d));
  // a brand-new game left alone
  const n = DCCore.create(ROSTERS, { seed: 1 }), sn = DCCore.applyOffline(n, 86400);
  assert.ok(sn.depthGained >= 1 && sn.kills > 0); assertFinite(n, 'state');
});

// ------------------------------------------------------------ numbers
test('no NaN/Infinity after a long bot run (2h, with ascensions)', () => {
  const s = played(7200, 3);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  assert.ok(s.stats.bestDepth >= 30 && s.stats.kills > 1000);
  const o = DCCore.load(ROSTERS, DCCore.save(s));
  assert.strictEqual(DCCore.save(o), DCCore.save(s));
});

test('no NaN/Infinity at depth 2000 and beyond (force-set), weak and godlike heroes', () => {
  for (const depth of [500, 1000, 2000, 2400, 5000, 100000]) {
    for (const god of [false, true]) {
      const s = DCCore.create(ROSTERS, { seed: depth });
      s.maxDepth = depth; s.stats.bestDepth = depth; A.setDepth(s, depth);
      if (god) {
        s.training.might = 20000; s.training.vitality = 20000; s.training.fortune = 5000; s.hero.lvl = 3000;
        for (const p of DCCore.DEFS.party) s.party[p.id] = 15000;
        s.runeUp.ash = 1000; s.runeUp.bone = 1000; s.runeUp.iron = 20; s.gold = 1e299;
        s.gear.weapon = { id: s.nextId++, s: 'weapon', n: 'Big Stick', q: 4, il: depth, up: 10, a: [['dmg', 1], ['critDmg', 1], ['speed', 1]] };
      }
      for (let i = 0; i < 300; i++) { DCCore.tick(s, 0.1); if (i % 5 === 0) A.strike(s); }
      assertFinite(s, 'state d' + depth); assertFinite(allViews(s), 'views d' + depth, true);
      if (god && depth <= 2000) assert.ok(s.stats.kills > 0, 'a godlike hero still kills at depth ' + depth);
      A.buyTraining(s, 'might', 'max'); A.levelParty(s, 'fighter', 'max'); A.buyTraining(s, 'fortune', 10);
      DCCore.tick(s, 5000);
      const sum = DCCore.applyOffline(s, 1e6);
      assertFinite(sum, 'summary d' + depth); assertFinite(s, 'state d' + depth + ' after offline');
      if (s.maxDepth > 30) { assert.strictEqual(A.ascend(s), true); assertFinite(s, 'state after ascend'); }
      DCCore.tick(s, 10); assertFinite(allViews(s), 'views after ascend', true);
      const r = DCCore.load(ROSTERS, DCCore.save(s));
      assertFinite(r, 'reloaded');
      for (const k of ['monster', 'hero', 'progress']) assert.ok(DCCore.format(V[k](r).depth || 0) !== undefined);
    }
  }
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.maxDepth = 2000; A.setDepth(s, 2000); DCCore.tick(s, 1);
  const m = V.monster(s);
  assert.ok(m.maxHp > 1e100 && m.maxHp < 1e300, 'depth-2000 health is a real number: ' + m.maxHp);
  assert.ok(V.rates(s).goldPerKill > 1e50 && V.rates(s).goldPerKill < 1e300);
  assert.ok(/e\d+$/.test(DCCore.format(m.maxHp)));
});

test('offline / catch-up at every stage of a run is fast (<50ms) and finite', () => {
  const s = DCCore.create(ROSTERS, { seed: 21 }), bot = makeBot(s, { stall: 600 });
  let worst = 0;
  for (let t = 1; t <= 5400; t++) {
    DCCore.tick(s, 1); DCCore.drainEvents(s);
    if (t % 10 === 0) bot.act();
    if (t % 300 === 0) {
      const c = DCCore.load(ROSTERS, DCCore.save(s));
      worst = Math.max(worst, ms(() => DCCore.applyOffline(c, 1e9)));
      assertFinite(c, 'offline copy at t=' + t);
      assert.ok(c.maxDepth >= s.maxDepth && c.stats.gold >= s.stats.gold);
    }
  }
  assert.ok(worst < 50, 'worst offline call ' + worst.toFixed(1) + 'ms');
});

test('stats view: depth / level are plain integers and "fastest ascension" is a dash until there is one (QA regression)', () => {
  const s = DCCore.create(ROSTERS, { seed: 3 });
  const txt = (id) => V.stats(s).find((r) => r.id === id).text;
  assert.strictEqual(txt('fastest'), '\u2014');
  s.stats.bestDepth = 2000; s.stats.bestLevel = 6000; s.stats.fastest = 754;
  assert.strictEqual(txt('bestDepth'), '2000');
  assert.strictEqual(txt('bestLevel'), '6000');
  assert.strictEqual(txt('fastest'), DCCore.formatTime(754));
  assert.strictEqual(txt('kills'), '0');
});

// ------------------------------------------------------------ the Workshop
const BAL = DCCore.DEFS.balance;
function fill(s, n) { for (const k of ['ore', 'fish', 'logs', 'herbs']) s.mats[k] = n; s.shards = n; }
const noParty = (s) => { for (const k of Object.keys(s.party)) s.party[k] = 0; };

test('materials: the active trade produces its material; live, catch-up and offline agree', () => {
  const mk = () => { const s = DCCore.create(ROSTERS, { seed: 4 }); A.toggleAuto(s, 'descend', false); A.setTrade(s, 'foraging'); return s; };
  const a = mk(), b = mk(), c = mk();
  const rate = V.trades(a).rows.find(r => r.id === 'foraging').matPerMin;
  assert.ok(Math.abs(rate - 0.8) < 1e-9, 'level 1: 0.8 herbs a minute');
  assert.strictEqual(V.workshop(a).mats.find(m => m.id === 'herbs').perMin, rate);
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const sum = DCCore.applyOffline(c, 1800);
  assert.ok(a.mats.herbs > 24, 'about half an hour of foraging: ' + a.mats.herbs);
  assert.ok(Math.abs(a.mats.herbs - b.mats.herbs) < 0.01 * a.mats.herbs, 'live ' + a.mats.herbs + ' vs catch-up ' + b.mats.herbs);
  assert.ok(Math.abs(a.mats.herbs - c.mats.herbs) < 0.01 * a.mats.herbs, 'live ' + a.mats.herbs + ' vs offline ' + c.mats.herbs);
  assert.ok(Math.abs(sum.mats.herbs - c.mats.herbs) < 1e-6, 'the offline summary lists the materials');
  assert.strictEqual(a.mats.ore + a.mats.fish + a.mats.logs, 0, 'only the active trade produces');
  // a first craft inside ten minutes for a fresh player on the default trade (Mining -> a Chipped gem)
  const f = DCCore.create(ROSTERS, { seed: 4 });
  let at = 0;
  for (let t = 1; t <= 900 && !at; t++) { DCCore.tick(f, 1); if (A.craft(f, 'ruby1')) at = t; }
  assert.ok(at > 0 && at <= 600, 'first craft at ' + at + 's');
  // elites and bosses drop the region's material
  const g = DCCore.create(ROSTERS, { seed: 5 });
  g.gold = 1e12; A.buyTraining(g, 'might', 200); A.buyTraining(g, 'vitality', 200); A.setTrade(g, 'fishing');
  for (let i = 0; i < 1200; i++) DCCore.tick(g, 1);
  assert.ok(g.stats.bosses > 0 && g.mats.ore >= 3, 'dungeon bosses and elites drop ore: ' + g.mats.ore);
});

test('recipes: every cost is taken and every product arrives', () => {
  const W0 = V.workshop(DCCore.create(ROSTERS, { seed: 1 }));
  assert.strictEqual(W0.recipes.length, DCCore.DEFS.recipes.length);
  assert.ok(W0.recipes.every(r => !r.affordable && r.max === 0 && r.cost.length > 0 && r.desc));
  for (const r of DCCore.DEFS.recipes) {
    const s = DCCore.create(ROSTERS, { seed: 1 });
    assert.strictEqual(A.craft(s, r.id), false, 'nothing to craft with: ' + r.id);
    fill(s, 100);
    if (r.cost.gem) { const g = r.cost.gem; s.gems[g.slice(0, -1)][Number(g.slice(-1)) - 1] = 10; }
    const before = JSON.parse(JSON.stringify({ mats: s.mats, gems: s.gems, shards: s.shards }));
    const row = V.workshop(s).recipes.find(x => x.id === r.id);
    assert.ok(row.affordable && row.max >= 1, r.id);
    assert.strictEqual(A.craft(s, r.id, 2), true, r.id);
    for (const k of ['ore', 'fish', 'logs', 'herbs']) assert.ok(Math.abs(before.mats[k] - s.mats[k] - 2 * (r.cost[k] || 0)) < 1e-9, r.id + ' ' + k);
    assert.strictEqual(before.shards - s.shards, 2 * (r.cost.shards || 0), r.id + ' shards');
    if (r.cost.gem) { const g = r.cost.gem; assert.strictEqual(s.gems[g.slice(0, -1)][Number(g.slice(-1)) - 1], 10 - 2 * r.cost.gemN); }
    if (r.group === 'potion') assert.strictEqual(s.potions[r.id], 2);
    else if (r.group === 'gem') assert.strictEqual(s.gems[r.id.slice(0, -1)][Number(r.id.slice(-1)) - 1], 2);
    else assert.strictEqual(s.reagents[r.id], 2);
    assert.strictEqual(s.stats.crafted, 2);
    // max: as many as the stock allows, never more
    assert.ok(V.bulk(s, 'craft', r.id, 'max').count >= 1);
    assert.strictEqual(A.craft(s, r.id, 'max'), true);
    assert.strictEqual(V.bulk(s, 'craft', r.id, 'max').count, 0); assert.strictEqual(A.craft(s, r.id), false);
    assertFinite(s, 'state after crafting ' + r.id);
  }
  const s = DCCore.create(ROSTERS, { seed: 1 }); fill(s, 1000);
  for (const bad of [0, -1, 'x', NaN, 1.5e9]) assert.strictEqual(A.craft(s, 'might', bad), false, 'count ' + bad);
  assert.strictEqual(A.craft(s, 'nope'), false);
});

test('potions: effects, timers, one of a kind, auto-drink (also across a fast-forward)', () => {
  const s = DCCore.create(ROSTERS, { seed: 2 });
  A.toggleAuto(s, 'descend', false);
  fill(s, 1000);
  for (const p of DCCore.DEFS.potions) A.craft(s, p.id, 3);
  const h0 = V.hero(s), r0 = h0.resist;
  assert.strictEqual(A.drink(s, 'nope'), false);
  for (const p of DCCore.DEFS.potions) assert.strictEqual(A.drink(s, p.id), true, p.id);
  assert.strictEqual(A.drink(s, 'might'), false, 'one of each kind at a time');
  const h1 = V.hero(s);
  assert.ok(Math.abs(s.buffs.might.p - 0.2) < 1e-9, 'Foraging 1: base strength');
  assert.ok(Math.abs(h1.allDamageMult / h0.allDamageMult - 1.2) < 1e-9, 'Might');
  assert.ok(h1.maxHp / h0.maxHp > 1.24 && h1.regenPerSec / h1.maxHp > h0.regenPerSec / h0.maxHp, 'Vigour');
  assert.ok(Math.abs(h1.goldMult / h0.goldMult - 1.3) < 1e-9 && Math.abs(h1.xpMult / h0.xpMult - 1.3) < 1e-9, 'Fortune, Insight');
  for (const k of ['poison', 'cold', 'heat', 'shadow']) assert.ok(Math.abs(h1.resist[k] - r0[k] - 0.4) < 1e-9, 'tonic ' + k);
  assert.strictEqual(V.buffs(s).length, 8); assert.ok(V.buffs(s).every(b => b.timeLeft === 600 && b.effectText));
  assert.strictEqual(s.stats.potions, 8);
  for (let i = 0; i < 599; i++) DCCore.tick(s, 1);
  assert.strictEqual(V.buffs(s).length, 8);
  DCCore.drainEvents(s); DCCore.tick(s, 2);
  assert.strictEqual(V.buffs(s).length, 0, 'ten minutes of game time');
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'buffEnd' && e.id === 'might'));
  assert.ok(s.buffs.might.t === 0 && s.buffs.might.p === 0);
  const dNow = V.hero(s).allDamageMult; s.buffs.might = { t: 5, p: 0.2 }; DCCore.tick(s, 0.01);
  assert.ok(Math.abs(V.hero(s).allDamageMult / dNow - 1.2) < 1e-9, 'the buff is all that changed');
  DCCore.tick(s, 6); assert.ok(Math.abs(V.hero(s).allDamageMult / dNow - 1) < 1e-3);
  // strength grows with Foraging
  s.trades.xp.foraging = 1e9; A.drink(s, 'might');
  assert.ok(Math.abs(s.buffs.might.p - 0.2 * (1 + 0.01 * 98)) < 1e-9);
  // auto-drink: live
  const a = DCCore.create(ROSTERS, { seed: 2 }); A.toggleAuto(a, 'descend', false); a.potions.might = 3;
  assert.strictEqual(A.setAutoDrink(a, 'might', true), true); assert.strictEqual(A.setAutoDrink(a, 'nope', true), false);
  DCCore.tick(a, 0.5);
  assert.ok(a.buffs.might.t > 0 && a.potions.might === 2, 'auto-drink starts one at once');
  for (let i = 0; i < 1500; i++) DCCore.tick(a, 1);
  assert.strictEqual(a.potions.might, 0); assert.ok(a.buffs.might.t > 0 && a.buffs.might.t < 600);
  for (let i = 0; i < 400; i++) DCCore.tick(a, 1);
  assert.strictEqual(a.buffs.might.t, 0, 'runs out with the stock');
  // auto-drink across a fast-forward (catch-up and offline)
  for (const how of ['tick', 'offline']) {
    const b = DCCore.create(ROSTERS, { seed: 2 }); A.toggleAuto(b, 'descend', false); b.potions.vigour = 3; A.setAutoDrink(b, 'vigour', true);
    DCCore.tick(b, 0.5);
    if (how === 'tick') DCCore.tick(b, 1500); else { const sum = DCCore.applyOffline(b, 1500); assert.strictEqual(sum.potionsUsed.vigour, 2); }
    assert.strictEqual(b.potions.vigour, 0, how); assert.ok(Math.abs(b.buffs.vigour.t - (1800 - 1500.5)) < 1e-6, how + ' ' + b.buffs.vigour.t);
    DCCore.tick(b, 1000);
    assert.strictEqual(b.buffs.vigour.t, 0, how);
  }
});

test('sockets and gems: counts by quality, socket / unsocket, compare, salvage and Ascend return them', () => {
  const s = DCCore.create(ROSTERS, { seed: 3 });
  assert.deepStrictEqual(DCCore.DEFS.sockets, [0, 1, 1, 2, 2]);
  const w = giveItem(s, 'weapon', 3, 10), n = giveItem(s, 'head', 0, 10), u = giveItem(s, 'chest', 4, 10);
  s.gems.ruby = [5, 1, 1]; s.gems.diamond = [2, 0, 0];
  assert.strictEqual(A.socket(s, n.id, 'ruby1'), false, 'Normal items have no socket');
  assert.strictEqual(A.socket(s, w.id, 'nope'), false); assert.strictEqual(A.socket(s, 999, 'ruby1'), false);
  assert.strictEqual(A.equip(s, w.id), true);
  const dmg0 = V.hero(s).allDamageMult;
  assert.strictEqual(A.socket(s, w.id, 'ruby3'), true);
  assert.ok(Math.abs(V.hero(s).allDamageMult / dmg0 - 1.15) < 1e-9, 'a Brilliant Ruby multiplies all damage');
  assert.strictEqual(A.socket(s, w.id, 'ruby1'), true);
  assert.strictEqual(A.socket(s, w.id, 'ruby1'), false, 'two sockets on a Set item');
  assert.deepStrictEqual(s.gems.ruby, [4, 1, 0]);
  const iv = V.gear(s).find(g => g.slot === 'weapon').item;
  assert.strictEqual(iv.sockets, 2); assert.strictEqual(iv.gems.length, 2);
  assert.ok(/Brilliant Ruby/.test(iv.gems[0].name) && /\+15% all damage/.test(iv.gems[0].text), iv.gems[0].text);
  // a pack item's gems count in its compare
  const cmp0 = V.inventory(s).items.find(i => i.id === u.id).compare.dHp;
  assert.strictEqual(A.socket(s, u.id, 'diamond1'), true); s.gems.emerald = [0, 0, 1]; assert.strictEqual(A.socket(s, u.id, 'emerald3'), true);
  assert.ok(V.inventory(s).items.find(i => i.id === u.id).compare.dHp > cmp0, 'an Emerald raises the compare');
  const r0 = V.hero(s).resist.heat;
  assert.strictEqual(A.equip(s, u.id), true);
  assert.ok(Math.abs(V.hero(s).resist.heat - r0 - 0.06) < 1e-9, 'Diamond: every resistance');
  // unsocket costs shards
  s.shards = 3;
  assert.strictEqual(A.unsocket(s, w.id, 0), false, 'a Brilliant costs 12 shards');
  assert.strictEqual(A.unsocket(s, w.id, 1), true); assert.strictEqual(s.shards, 1); assert.deepStrictEqual(s.gems.ruby, [5, 1, 0]);
  assert.strictEqual(A.unsocket(s, w.id, 5), false); assert.strictEqual(A.unsocket(s, w.id, -1), false);
  // equipping over a socketed item carries its gems into the new one's free sockets
  const w2 = giveItem(s, 'weapon', 4, 12);
  assert.strictEqual(A.equip(s, w2.id), true);
  assert.deepStrictEqual(s.gear.weapon.g, ['ruby3']); assert.deepStrictEqual(s.inv.find(i => i.id === w.id).g, []);
  // salvage returns gems
  A.unequip(s, 'weapon');
  assert.strictEqual(A.salvage(s, w2.id), true); assert.deepStrictEqual(s.gems.ruby, [5, 1, 1]);
  // Ascend returns everything socketed, keeps materials / potions / gems
  A.equip(s, w.id); A.socket(s, w.id, 'ruby3'); const keepMats = { ore: 7, fish: 1, logs: 2, herbs: 3 }; s.mats = Object.assign({}, keepMats); s.potions.might = 4;
  s.maxDepth = 46; s.stats.bestDepth = 46;
  assert.strictEqual(A.ascend(s), true);
  assert.deepStrictEqual(s.gems.ruby, [5, 1, 1]); assert.deepStrictEqual(s.gems.diamond, [2, 0, 0]); assert.deepStrictEqual(s.gems.emerald, [0, 0, 1]);
  assert.deepStrictEqual(s.mats, keepMats); assert.strictEqual(s.potions.might, 4);
  assertFinite(s, 'state');
});

test('reagents: Chisel rerolls one affix, Socket Punch adds one socket', () => {
  const s = DCCore.create(ROSTERS, { seed: 6 });
  const it = { id: s.nextId++, s: 'ring', n: 'Test Ring', q: 2, il: 20, up: 0, a: [['dmg', 0.8], ['gold', 0.6]], g: [], x: 0 };
  s.inv.push(it);
  assert.strictEqual(A.chisel(s, it.id, 0), false, 'no chisel'); assert.strictEqual(A.punch(s, it.id), false, 'no punch');
  s.reagents.chisel = 200; s.reagents.punch = 2;
  assert.strictEqual(A.chisel(s, it.id, 2), false, 'no third affix'); assert.strictEqual(A.chisel(s, 999, 0), false);
  const seen = new Set();
  for (let i = 0; i < 150; i++) {
    assert.strictEqual(A.chisel(s, it.id, 0), true);
    assert.strictEqual(it.a[1][0], 'gold', 'the other affix stays'); assert.strictEqual(it.a[1][1], 0.6);
    assert.notStrictEqual(it.a[0][0], 'gold', 'never a duplicate'); assert.ok(it.a[0][1] >= 0.5 && it.a[0][1] <= 1);
    seen.add(it.a[0][0]);
  }
  assert.strictEqual(s.reagents.chisel, 50);
  assert.ok(seen.size >= 6 && ![...seen].some(k => /^res/.test(k)), 'item level 20: no resistances, got ' + [...seen]);
  // resistances roll from the depth their hazard first appears
  const hi = { id: s.nextId++, s: 'ring', n: 'Deep Ring', q: 1, il: 150, up: 0, a: [['dmg', 0.8]], g: [], x: 0 }; s.inv.push(hi);
  const deep = new Set(); for (let i = 0; i < 50; i++) { A.chisel(s, hi.id, 0); deep.add(hi.a[0][0]); }
  for (const k of ['resPoison', 'resHeat', 'resCold', 'resShadow']) assert.ok(deep.has(k), 'il 150 rolls ' + k);
  const mid = { id: s.nextId++, s: 'ring', n: 'Mid Ring', q: 1, il: 70, up: 0, a: [['dmg', 0.8]], g: [], x: 0 }; s.inv.push(mid);
  const m2 = new Set(); s.reagents.chisel = 60; for (let i = 0; i < 60; i++) { A.chisel(s, mid.id, 0); m2.add(mid.a[0][0]); }
  assert.ok(m2.has('resPoison') && m2.has('resHeat') && !m2.has('resCold') && !m2.has('resShadow'), 'il 70: poison and heat only, got ' + [...m2]);
  // punch
  assert.strictEqual(V.inventory(s).items.find(i => i.id === it.id).sockets, 1);
  assert.strictEqual(A.punch(s, it.id), true);
  assert.strictEqual(V.inventory(s).items.find(i => i.id === it.id).sockets, 2);
  assert.strictEqual(A.punch(s, it.id), false, 'one punch per item');
  const nm = { id: s.nextId++, s: 'head', n: 'Cap', q: 0, il: 5, up: 0, a: [], g: [], x: 0 }; s.inv.push(nm);
  assert.strictEqual(A.chisel(s, nm.id, 0), false, 'a Normal item has no affix to chisel');
  assert.strictEqual(A.punch(s, nm.id), true); s.gems.topaz = [1, 0, 0];
  assert.strictEqual(A.socket(s, nm.id, 'topaz1'), true, 'a punched Normal item takes a gem');
  assertFinite(s, 'state');
});

// ------------------------------------------------------------ elites
function strongAt(seed, depth, k) {
  const s = DCCore.create(ROSTERS, { seed });
  s.maxDepth = depth + 1; s.stats.bestDepth = depth + 1; A.setDepth(s, depth); A.toggleAuto(s, 'descend', false);
  k = k || 1; s.training.might = 400 * k; s.training.vitality = 400 * k; s.hero.lvl = 200 * k;
  for (const p of DCCore.DEFS.party) s.party[p.id] = 300 * k;
  s.hero.hp = V.hero(s).maxHp;
  return s;
}
test('elites: none before depth 6, ~10% rising to 20%, two modifiers past depth 200, rewards and stats', () => {
  const count = (depth, n) => {
    const s = strongAt(11, depth, depth > 200 ? 8 : 1); let sp = 0, el = 0, two = 0; const kills = [];
    for (let i = 0; i < 60000 && sp < n; i++) {
      DCCore.tick(s, 0.1);
      for (const e of DCCore.drainEvents(s)) {
        if (e.t === 'spawn' && !e.boss && !e.copy) { sp++; if (e.elite) { el++; if (e.elite.length === 2) two++; } }
        if (e.t === 'kill') kills.push(e);
      }
    }
    return { s, sp, el, two, kills };
  };
  const a = count(4, 300); assert.strictEqual(a.el, 0, 'no elites before depth 6');
  const b = count(30, 1500), fb = b.el / b.sp;
  assert.ok(b.sp >= 1500 && fb > 0.07 && fb < 0.14, 'about 10% at depth 30: ' + fb + ' of ' + b.sp);
  assert.strictEqual(b.two, 0);
  const c = count(250, 1500), fc = c.el / c.sp;
  assert.ok(c.sp >= 1500 && fc > 0.14 && fc < 0.26, 'about 20% deep down: ' + fc); assert.strictEqual(c.two, c.el, 'two modifiers each past depth 200');
  const ek = b.kills.find(e => e.elite && !e.copy), nk = b.kills.find(e => !e.elite && !e.copy && !e.boss);
  assert.ok(ek && nk && Math.abs(ek.gold / nk.gold - BAL.eliteGold) < 0.01 * BAL.eliteGold, 'elites pay 4x gold');
  assert.ok(b.s.stats.elites > 0 && b.s.stats.elites === b.kills.filter(e => e.elite).length);
  assert.ok(b.s.ach.elite_1 && b.s.ach.elite_100, 'elite achievements');
  assert.ok(V.stats(b.s).find(r => r.id === 'elites').value > 0);
});

// a sturdy hero (no party) facing a freshly spawned elite with `mods` at depth 17 (no abilities, no hazard)
function eliteBag(mods, depth) {
  const s = strongAt(13, depth || 17);
  noParty(s); s.training.might = 50; s.hero.lvl = 50; s.hero.hp = V.hero(s).maxHp;
  DCCore.tick(s, 0.5); // spawn
  const m = s.mon;
  m.el = mods.slice(); m.max = m.hp = 1e9; m.tl = 45; m.sh = m.shm = mods.indexOf('shielded') >= 0 ? 3e8 : 0;
  DCCore.drainEvents(s);
  return s;
}
function passive(s) { noParty(s); s.hero.atkT = -1e9; } // nobody hits the monster
function strikeHit(s) { // a Strike that lands -> its hit event
  for (let i = 0; i < 20; i++) { s.sCd = 0; A.strike(s); const h = DCCore.drainEvents(s).find(e => e.t === 'hit' && e.src === 'strike'); if (h) return h; }
  return null;
}
test('elite modifiers: shielded, regenerating, splitting, enraged, vampiric, armoured, and slipping away', () => {
  // shielded: the shield takes the blows first, Strike twice as hard
  let s = eliteBag(['shielded']);
  let ev = strikeHit(s), hv = V.hero(s);
  assert.ok(ev.shield > 0 && s.mon.hp === 1e9 && Math.abs(3e8 - s.mon.sh - ev.shield) < 1, 'the shield took it');
  assert.ok(Math.abs(ev.shield - 2 * hv.strikeDamage * (ev.crit ? hv.critMult : 1)) < 1e-6 * ev.shield, 'Strike: double against shields');
  assert.ok(V.monster(s).isElite && V.monster(s).shield > 0 && V.monster(s).shieldMax === 3e8);
  s.mon.sh = 1; strikeHit(s);
  assert.ok(s.mon.sh === 0 && s.mon.hp < 1e9, 'a broken shield lets the rest through');
  // regenerating: heals 2.5%/s
  s = eliteBag(['regenerating']); passive(s);
  s.mon.hp = 5e8; s.mon.atkT = -1e9; DCCore.tick(s, 1);
  assert.ok(Math.abs(s.mon.hp - 5e8 - 0.025 * 1e9) < 1e3, 'regenerating: ' + (s.mon.hp - 5e8));
  // vampiric: every landed blow heals 5%
  s = eliteBag(['vampiric']); passive(s);
  s.mon.hp = 5e8; s.mon.atkT = 1.49; DCCore.tick(s, 0.05);
  assert.ok(Math.abs(s.mon.hp - 5.5e8) < 1, 'vampiric: ' + s.mon.hp);
  // enraged: below half health it hits 50% harder and swings 50% faster
  const swing = (hp) => {
    const t = eliteBag(['enraged']); passive(t); t.mon.hp = hp; let n = 0, dmg = 0;
    for (let i = 0; i < 300; i++) { DCCore.tick(t, 0.1); t.hero.hp = V.hero(t).maxHp; for (const e of DCCore.drainEvents(t)) if (e.t === 'heroHurt') { n++; dmg = e.dmg; } }
    return { n, dmg, enr: V.monster(t).enraged };
  };
  const calm = swing(9e8), mad = swing(4e8);
  assert.ok(!calm.enr && mad.enr);
  assert.ok(Math.abs(mad.dmg / calm.dmg - 1.5) < 1e-6, 'enraged damage x1.5');
  assert.ok(mad.n >= calm.n * 1.4, 'enraged speed: ' + calm.n + ' -> ' + mad.n);
  // armoured: every hit loses 0.6% of its health, a fifth always gets through
  s = eliteBag(['armoured']); ev = strikeHit(s); hv = V.hero(s);
  const raw = hv.strikeDamage * (ev.crit ? hv.critMult : 1);
  assert.ok(Math.abs(ev.dmg - Math.max(raw * 0.2, raw - 0.006 * 1e9)) < 1e-6 * raw, 'armour: ' + raw + ' -> ' + ev.dmg);
  s.mon.max = 1e3; ev = strikeHit(s); const raw2 = hv.strikeDamage * (ev.crit ? hv.critMult : 1);
  assert.ok(raw2 > 100 && Math.abs(ev.dmg - (raw2 - 6)) < 1e-6 * raw2, 'a big blow barely notices');
  // splitting: two lesser copies follow (35% health each), paid a quarter, not counted toward the quota
  s = eliteBag(['splitting']); s.mon.max = s.mon.hp = 1000; const kills0 = s.kills;
  ev = []; for (let i = 0; i < 200 && ev.filter(e => e.t === 'kill').length < 3; i++) { DCCore.tick(s, 0.1); ev = ev.concat(DCCore.drainEvents(s)); }
  const ks = ev.filter(e => e.t === 'kill'), sp = ev.filter(e => e.t === 'spawn');
  assert.ok(ev.some(e => e.t === 'split' && e.n === 2));
  assert.ok(ks[0].elite && ks[1].copy && ks[2].copy, 'elite, copy, copy');
  assert.ok(sp[0].copy && sp[1].copy && /^lesser /.test(sp[0].nm));
  assert.ok(Math.abs(ks[1].gold / ks[0].gold - BAL.splitReward / BAL.eliteGold) < 0.02);
  assert.strictEqual(s.kills, kills0 + 1, 'copies do not count toward the quota');
  // an elite not slain in 45 s slips away
  s = eliteBag(['regenerating']); passive(s); s.training.vitality = 5000;
  for (let i = 0; i < 460; i++) { DCCore.tick(s, 0.1); s.hero.hp = V.hero(s).maxHp; }
  assert.ok(DCCore.drainEvents(s).some(e => e.t === 'flee')); assert.strictEqual(s.kills, 0);
  // view: plate data
  s = eliteBag(['shielded', 'enraged'], 250);
  const mv = V.monster(s);
  assert.deepStrictEqual(mv.elite.map(e => e.id), ['shielded', 'enraged']); assert.ok(mv.elite.every(e => e.name && e.desc));
  assert.ok(mv.name.startsWith('Shielded Enraged ')); assert.ok(mv.fleeIn > 0 && mv.isElite);
  assertFinite(mv, 'monster view');
});

// ------------------------------------------------------------ hazards
test('hazards: one per region (not the Dungeon), stronger each cycle, scaled down by resistance', () => {
  const at = (d, res, setup) => {
    const s = DCCore.create(ROSTERS, { seed: 1 });
    s.training.might = 50; s.training.vitality = 50; s.training.swiftness = 10; s.training.precision = 20;
    for (const p of DCCore.DEFS.party.slice(0, 4)) s.party[p.id] = 20;
    s.gear.chest = { id: s.nextId++, s: 'chest', n: 'Plate', q: 0, il: 60, up: 0, a: [], g: [], x: 0 };
    if (setup) setup(s);
    s.maxDepth = d + 1; A.setDepth(s, d);
    if (res) for (const p of DCCore.DEFS.potions) if (p.res) s.buffs[p.id] = { t: 600, p: 1 };
    return { h: V.hero(s), z: V.hazard(s), s };
  };
  const ids = DCCore.DEFS.biomes.map((b, i) => (V.hazard(DCCore.create(ROSTERS), i * 20 + 1) || { id: null }).id);
  assert.deepStrictEqual(ids, [null, 'savage', 'miasma', 'scorching', 'cold', 'crushing', 'drilled', 'curse', 'furnace', 'undying']);
  for (const d of [41, 61, 81, 101, 141, 161, 181]) {
    const off = at(d), on = at(d, true);
    assert.ok(off.z.effect > 0 && off.z.resistance === 0 && off.z.effectText && off.z.counter && off.z.resName, 'hazard at ' + d);
    assert.strictEqual(on.z.resistance, 1); assert.strictEqual(on.z.effect, 0, 'full resistance: no effect at ' + d);
  }
  const sc = at(61), scR = at(61, true);
  assert.ok(Math.abs(sc.h.attackSpeed / scR.h.attackSpeed - 0.8) < 1e-9 && Math.abs(sc.h.partyDps / scR.h.partyDps - 0.8) < 1e-9, 'Scorching: -20% attack speed');
  const co = at(81), coR = at(81, true);
  assert.ok(Math.abs(co.h.attackSpeed / coR.h.attackSpeed - 0.88) < 1e-9 && Math.abs(co.h.regenPerSec / coR.h.regenPerSec - 0.52) < 1e-9, 'Bitter Cold');
  const cr = at(101), crR = at(101, true);
  assert.ok(Math.abs(cr.h.armor / crR.h.armor - 0.5) < 1e-9, 'Crushing Deep: armour halved');
  const cu = at(141), cuR = at(141, true);
  assert.ok(Math.abs(cu.h.critChance / cuR.h.critChance - 0.5) < 1e-9 && Math.abs(cu.h.goldMult / cuR.h.goldMult - 0.75) < 1e-9, 'Curse');
  const fu = at(161), fuR = at(161, true);
  assert.ok(Math.abs((1 - fu.h.damageReduction) / (1 - fuR.h.damageReduction) - 1.3) < 1e-9, 'Furnace Heat: +30% damage taken');
  const dr = at(121), drR = at(121, true), dun = at(19);
  assert.ok(Math.abs(dr.h.partyDps / dun.h.partyDps - 0.7) < 1e-9 && dr.h.damage === dun.h.damage, 'Drilled Ranks: the party -30%, the hero untouched');
  assert.strictEqual(dr.z.res, null); assert.strictEqual(drR.z.effect, dr.z.effect, 'Drilled Ranks cannot be resisted');
  assert.strictEqual(at(21, true).z.effect, at(21).z.effect, 'Savage cannot be resisted');
  // half resistance: half the effect; the next cycle: x1.5
  const half = at(61, false, (s) => { s.buffs.cooling = { t: 600, p: 0.5 }; });
  assert.ok(Math.abs(half.z.effect - 0.1) < 1e-9);
  const deep = at(261); assert.ok(Math.abs(deep.z.effect - 0.3) < 1e-9 && deep.z.cycle === 1, 'cycle II: x1.5');
  // live effects: Miasma drains health, Undying heals monsters, Savage speeds their swings
  const m = at(41).s; passive(m);
  DCCore.tick(m, 1); m.hero.hp = V.hero(m).maxHp * 0.5; const hp0 = m.hero.hp; m.mon.atkT = -1e9; DCCore.tick(m, 1);
  const net = (m.hero.hp - hp0) / V.hero(m).maxHp;
  assert.ok(Math.abs(net - (V.hero(m).regenPerSec / V.hero(m).maxHp - 0.008)) < 1e-6, 'Miasma: -0.8%/s, ' + net);
  const u = at(181).s; passive(u); DCCore.tick(u, 0.5);
  u.mon.hp = u.mon.max / 2; const mh = u.mon.hp; DCCore.tick(u, 1);
  assert.ok(u.mon.hp > mh * 1.02, 'Undying heals monsters');
  const sw = (d) => { const t = at(d).s; passive(t); t.training.vitality = 5000; let n = 0;
    for (let i = 0; i < 300; i++) { DCCore.tick(t, 0.1); t.hero.hp = V.hero(t).maxHp; for (const e of DCCore.drainEvents(t)) if (e.t === 'heroHurt') n++; } return n; };
  assert.ok(sw(21) >= sw(17) * 1.2, 'Savage: faster swings');
  // the depth bar's data
  const pv = V.progress(at(41).s); assert.strictEqual(pv.hazard.name, 'Miasma'); assert.strictEqual(pv.hazard.res, 'poison');
  assert.strictEqual(V.progress(at(15).s).hazard, null);
});

// ------------------------------------------------------------ saves v1 -> v2, live vs fast-forward with the new systems
test('a v1 save loads with the new systems defaulted, and v2 round-trips them', () => {
  const v1 = JSON.parse(MID);
  for (const k of ['mats', 'potions', 'buffs', 'autoDrink', 'gems', 'reagents']) delete v1[k];
  for (const it of v1.inv.concat(Object.values(v1.gear).filter(Boolean))) { delete it.g; delete it.x; }
  for (const k of ['el', 'sh', 'shm', 'lc', 'cp', 'cph']) delete v1.mon[k];
  delete v1.stats.elites; delete v1.stats.crafted; delete v1.stats.potions;
  v1.v = 1;
  const s = DCCore.load(ROSTERS, JSON.stringify(v1));
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.v, DCCore.VERSION);
  assert.deepStrictEqual(s.mats, { ore: 0, fish: 0, logs: 0, herbs: 0 });
  assert.ok(Object.values(s.potions).every(v => v === 0) && Object.values(s.buffs).every(b => b.t === 0) && Object.values(s.autoDrink).every(v => v === false));
  assert.ok(Object.values(s.gems).every(g => g.join() === '0,0,0') && s.reagents.chisel === 0 && s.reagents.punch === 0);
  assert.ok(s.inv.concat(Object.values(s.gear).filter(Boolean)).every(it => Array.isArray(it.g) && it.g.length === 0 && it.x === 0));
  assert.strictEqual(s.stats.elites, 0); assert.strictEqual(s.gold, v1.gold); assert.strictEqual(s.maxDepth, v1.maxDepth);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  // the new state survives a round trip
  fill(s, 50); A.craft(s, 'might', 2); A.drink(s, 'might'); A.setAutoDrink(s, 'might', true); A.craft(s, 'ruby1', 3); A.craft(s, 'chisel');
  const slot = Object.keys(s.gear).find(k => s.gear[k] && s.gear[k].q >= 1);
  if (slot) assert.strictEqual(A.socket(s, s.gear[slot].id, 'ruby1'), true);
  const txt = DCCore.save(s), r = DCCore.load(ROSTERS, txt);
  assert.strictEqual(DCCore.save(r), txt);
  assert.deepStrictEqual(r.buffs.might, s.buffs.might); assert.strictEqual(r.autoDrink.might, true); assert.strictEqual(r.reagents.chisel, 1);
  if (slot) assert.deepStrictEqual(r.gear[slot].g, ['ruby1']);
  // hostile new fields
  const bad = JSON.parse(txt);
  bad.mats = { ore: -5, fish: 'x', logs: 1e999 }; bad.potions = { might: -2, vigour: 1.5 }; bad.buffs = { might: { t: 1e9, p: NaN }, fortune: 'x' };
  bad.gems = { ruby: [1, -1, 'x'], topaz: 'no' }; bad.reagents = { chisel: 1e999 }; bad.autoDrink = { might: 'yes' };
  bad.inv = [{ s: 'ring', q: 0, il: 5, a: [], g: ['ruby1', 'nope'], x: 7 }, { s: 'ring', q: 4, il: 5, a: [], g: ['ruby1', 'ruby9', 'emerald3', 'topaz2', 'topaz1'], x: 1 }];
  bad.mon = { hp: 5, max: 10, el: ['shielded', 'bogus', 'shielded'], sh: 99, shm: 3, cp: 9 };
  const h = DCCore.load(ROSTERS, bad);
  assert.strictEqual(h.loadError, null);
  assert.deepStrictEqual(h.mats, { ore: 0, fish: 0, logs: 0, herbs: 0 }); assert.strictEqual(h.potions.vigour, 1); assert.strictEqual(h.buffs.might.t, 600);
  assert.deepStrictEqual(h.gems.ruby, [1, 0, 0]); assert.strictEqual(h.autoDrink.might, false);
  assert.deepStrictEqual(h.inv[0].g, [], 'a Normal item has no socket'); assert.strictEqual(h.inv[0].x, 0);
  assert.deepStrictEqual(h.inv[1].g, ['ruby1', 'emerald3', 'topaz2'], 'Unique + punch: three sockets');
  assert.deepStrictEqual(h.mon.el, ['shielded']); assert.strictEqual(h.mon.sh, 3); assert.strictEqual(h.mon.cp, 2);
  DCCore.tick(h, 5); assertFinite(h, 'state'); assertFinite(allViews(h), 'views', true);
});

test('live play and the analytic fast-forward agree with hazards and elites on', () => {
  const src = played(4200, 8); // a bot game down in the hazard regions, elites about
  assert.ok(src.maxDepth > 25 && V.hazard(src, src.maxDepth) && V.rates(src).killTime > 0, 'fixture deep enough: ' + src.maxDepth);
  const snap = DCCore.save(src);
  const a = DCCore.load(ROSTERS, snap), b = DCCore.load(ROSTERS, snap), g0 = a.stats.gold, e0 = a.stats.elites;
  for (let i = 0; i < 1800; i++) DCCore.tick(a, 1);
  DCCore.tick(b, 1800);
  const ra = a.stats.gold - g0, rb = b.stats.gold - g0;
  assert.ok(rb > ra / 10 && rb < ra * 10, 'real ' + ra + ' vs fast ' + rb);
  assert.ok(Math.abs(a.maxDepth - b.maxDepth) <= 10, 'depth ' + a.maxDepth + ' vs ' + b.maxDepth);
  const ea = a.stats.elites - e0, eb = b.stats.elites - e0;
  assert.ok(ea > 0 && eb > ea / 4 && eb < ea * 4, 'elites ' + ea + ' vs ' + eb + ' at depth ' + src.depth);
});

test('no NaN/Infinity: a crafting bot for 2h, and the Workshop at depth 2000', () => {
  const s = played(7200, 5, true);
  assert.ok(s.stats.potions > 5 && s.stats.crafted > 10, 'the bot crafted: ' + s.stats.crafted + ', drank ' + s.stats.potions);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  const o = DCCore.load(ROSTERS, DCCore.save(s)); assert.strictEqual(DCCore.save(o), DCCore.save(s));
  const d = DCCore.create(ROSTERS, { seed: 1 }); d.maxDepth = 2000; A.setDepth(d, 2000); fill(d, 1e9);
  for (const r of DCCore.DEFS.recipes) A.craft(d, r.id, 'max');
  for (const p of DCCore.DEFS.potions) A.drink(d, p.id);
  DCCore.tick(d, 10); DCCore.tick(d, 5000); DCCore.applyOffline(d, 1e6);
  assertFinite(d, 'state'); assertFinite(allViews(d), 'views', true);
});

// ------------------------------------------------------------ v3: companion skills, talents, formation (stage A1)
const PIDS = DCCore.DEFS.party.map(p => p.id);
const NEW_FIELDS = ['cd', 'aura', 'ext', 'ward', 'wardBlk', 'bash', 'carry', 'saveT', 'tal', 'form'];
function withBal(k, v, fn) { const old = BAL[k]; BAL[k] = v; try { return fn(); } finally { BAL[k] = old; } }
function frontOf(s) { return V.formation(s).front; }

test('skills: a fresh state has idle timers, the default 4/4 formation, and well-formed DEFS', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(Object.values(s.aura).every(v => v === 0) && Object.keys(s.aura).length === 14);
  assert.ok(Object.values(s.ext).every(v => v === 0));
  assert.strictEqual(s.ward, 0); assert.strictEqual(s.wardBlk, 0); assert.strictEqual(s.bash, 0); assert.strictEqual(s.carry, 0);
  assert.deepStrictEqual(s.saveT, { last: 0, rise: 0 }); assert.strictEqual(s.mon.st, 0); assert.strictEqual(s.auto.talents, true);
  for (const id of PIDS) assert.deepStrictEqual(s.tal[id], [0, 0, 0, 0, 0]);
  assert.deepStrictEqual(frontOf(s), ['fighter', 'rogue', 'barbarian', 'paladin']);
  assert.deepStrictEqual(V.formation(s).back, ['cleric', 'ranger', 'wizard', 'warlock']);
  const D = DCCore.DEFS;
  assert.deepStrictEqual(D.skillOrder, ['cry', 'backstab', 'hallow', 'volley', 'fireball', 'rage', 'aegis', 'hex']);
  assert.deepStrictEqual(D.talentLevels, [10, 25, 50, 75, 100]);
  for (const [i, id] of D.skillOrder.entries()) {
    const k = D.skills[id];
    assert.ok(k.name && k.desc && k.fx && k.strike && k.hooks.length > 0 && k.cd > 0, id);
    assert.strictEqual(k.owner, PIDS[i]);
  }
  for (const id of PIDS) {
    const tiers = D.talents[id];
    assert.deepStrictEqual(tiers.map(t => t.length), [2, 2, 3, 2, 2], id);
    const keys = new Set();
    for (const t of tiers) {
      assert.strictEqual(t.filter(c => c.rec).length, 1); assert.ok(t[0].rec);
      for (const [j, c] of t.entries()) {
        assert.strictEqual(c.n, j + 1); assert.ok(c.name && c.desc && typeof c.changes === 'boolean' && c.mods && Object.keys(c.mods).length);
        assert.ok(!keys.has(c.key), 'unique key ' + c.key); keys.add(c.key);
      }
    }
    assert.ok(tiers[2].filter(c => c.changes).length === 2, id + ': two T50 choices change the ability');
    const P = D.formation.perks[id];
    assert.ok(P.front.name && P.front.desc && P.back.name && P.back.desc && D.formation.guard[id] > 0);
  }
  assert.strictEqual(D.formation.guardCap, 0.25);
  // the views: neutral, finite, the right shapes
  const h = V.hero(s);
  assert.strictEqual(h.guard, 0, 'nobody hired, no guard'); assert.strictEqual(h.ward, 0); assert.strictEqual(h.wardMax, 0);
  assert.deepStrictEqual(h.strikeBonus, { mult: 1, crit: false, why: [] }); assert.strictEqual(h.effDps, h.totalDps);
  assert.deepStrictEqual(V.auras(s), []);
  DCCore.tick(s, 0.6);
  const m = V.monster(s); assert.ok(m.alive); assert.deepStrictEqual(m.suppressed, []); assert.deepStrictEqual(m.marks, []);
  const rows = V.party(s);
  for (const r of rows) {
    const k = r.skill;
    assert.ok(k.name && k.text && k.cd > 0 && k.cdLeft === 0 && k.ready === false && k.active === false, r.id + ' unhired: not ready');
    assert.strictEqual(r.talents.length, 5); assert.strictEqual(r.talentPending, false);
    assert.ok(r.row === 'front' || r.row === 'back'); assert.ok(r.slot >= 0 && r.slot < 4); assert.strictEqual(r.guard, 0);
    assert.ok(/^(Front|Back): /.test(r.perkText));
  }
  s.gold = 1e9; A.hire(s, 'fighter');
  const f = V.party(s)[0];
  assert.ok(f.skill.ready && f.skill.cdLeft === 0 && f.skill.id === 'cry' && f.skill.fx === 'warcry' && f.guard === 0.10);
  assert.strictEqual(V.hero(s).guard, 0.10);
  assert.strictEqual(V.talents(s, 'nobody'), null);
  const tv = V.talents(s, 'rogue');
  assert.strictEqual(tv.tiers.length, 5); assert.deepStrictEqual(tv.tiers.map(t => t.choices.length), [2, 2, 3, 2, 2]);
  assert.ok(tv.tiers.every(t => !t.reached && t.free && t.cost === 0 && t.pick === 0));
  assert.strictEqual(V.settings(s).autoTalents, true);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
});

test('skills: new views are finite at depths 1, 200 and 2000, weak and godlike', () => {
  for (const depth of [1, 200, 2000]) for (const god of [false, true]) {
    const s = DCCore.create(ROSTERS, { seed: depth }); s.maxDepth = depth; if (depth > 1) A.setDepth(s, depth);
    if (god) { for (const id of PIDS) s.party[id] = 5000; s.training.vitality = 5000; s.hero.lvl = 2000; }
    else s.party.fighter = 3;
    DCCore.tick(s, 1);
    for (const v of [V.party(s), V.formation(s), V.auras(s), V.hero(s), V.monster(s), PIDS.map(id => V.talents(s, id))]) assertFinite(v, 'd' + depth + (god ? ' god' : ''));
    if (god) {
      const rows = V.party(s);
      assert.ok(rows.every(r => r.skill.cd >= 1 && r.talents.every(t => t.reached)));
      // all hired at Lv 5000: the unpicked tiers count as their auto picks (auto on), so Shieldbrothers lifts the cap
      assert.ok(Math.abs(V.hero(s).guard - 0.35) < 1e-12, 'guard ' + V.hero(s).guard);
    }
  }
});

test('skills: v2 saves (and MID) load with defaults; hostile v3 fields are clamped; round trips are stable', () => {
  const v2 = JSON.parse(MID);
  for (const k of NEW_FIELDS) delete v2[k];
  delete v2.auto.talents; delete v2.mon.st; v2.v = 2;
  const s = DCCore.load(ROSTERS, JSON.stringify(v2));
  assert.strictEqual(s.loadError, null); assert.strictEqual(s.v, 3);
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]); assert.ok(Object.values(s.aura).every(v => v === 0));
  assert.strictEqual(s.auto.talents, true); assert.deepStrictEqual(frontOf(s), ['fighter', 'rogue', 'barbarian', 'paladin']);
  // reached tiers of the v2 party were auto-picked on load (the recommended choice, marked auto)
  for (const id of PIDS) {
    const lv = s.party[id];
    [10, 25, 50, 75, 100].forEach((L, t) => assert.strictEqual(s.tal[id][t], lv >= L ? 11 : 0, id + ' tier ' + t));
  }
  assert.ok(PIDS.some(id => s.party[id] >= 10), 'fixture has a companion past Lv 10');
  assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, DCCore.save(s))), DCCore.save(s));
  assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, MID)), MID);
  assertFinite(s, 'state'); assertFinite(allViews(s), 'views', true);
  // auto off in a v2-style save: nothing is picked, the tiers are pending
  const v2off = JSON.parse(JSON.stringify(v2)); v2off.auto.talents = false;
  const so = DCCore.load(ROSTERS, v2off);
  assert.ok(PIDS.every(id => so.tal[id].every(x => x === 0)));
  assert.ok(V.party(so).some(r => r.talentPending));
  // hostile values
  const bad = JSON.parse(MID);
  bad.cd = [5, -3, 'x', 1e9, NaN, null, 2.5]; bad.aura = { cry: 99, mark: -1, hex: 'x', bogus: 5, hallow: 3 }; bad.ext = { cry: 1e9, nope: 1 };
  bad.ward = 1e12; bad.wardBlk = 7; bad.bash = true; bad.carry = -4; bad.saveT = { last: 1e6, rise: -2 };
  bad.tal = { fighter: [1, 2, 3, 4, 5], rogue: [11, 13, 13, 12, 10], cleric: 'x', ranger: [0.5, -1, 3, 12, 99], bogus: [1, 1, 1, 1, 1] };
  bad.form = { fighter: 0, rogue: 0, cleric: 0, ranger: 0, wizard: 0, barbarian: 1, paladin: 1, warlock: 1 };
  bad.auto.talents = false; bad.pT = [-5, 0.5, 11, 'x']; bad.mon = { hp: 5, max: 10, st: 99 };
  const h = DCCore.load(ROSTERS, bad);
  assert.strictEqual(h.loadError, null);
  assert.deepStrictEqual(h.cd, [5, 0, 0, 120, 0, 0, 2.5, 0]);
  assert.strictEqual(h.aura.cry, 60); assert.strictEqual(h.aura.mark, 0); assert.strictEqual(h.aura.hex, 0); assert.strictEqual(h.aura.hallow, 3);
  assert.ok(!('bogus' in h.aura) && !('nope' in h.ext)); assert.strictEqual(h.ext.cry, 60);
  assert.strictEqual(h.ward, V.hero(h).maxHp); assert.strictEqual(h.wardBlk, 0); assert.strictEqual(h.bash, 0); assert.strictEqual(h.carry, 0);
  assert.deepStrictEqual(h.saveT, { last: 300, rise: 0 });
  assert.deepStrictEqual(h.tal.fighter, [1, 2, 3, 0, 0], 'a choice past the tier\'s count becomes 0');
  assert.deepStrictEqual(h.tal.rogue, [11, 0, 13, 12, 0]);
  assert.deepStrictEqual(h.tal.cleric, [0, 0, 0, 0, 0]); assert.deepStrictEqual(h.tal.ranger, [0, 0, 3, 12, 0]); assert.ok(!('bogus' in h.tal));
  assert.deepStrictEqual(frontOf(h), ['fighter', 'rogue', 'barbarian', 'paladin'], 'a 5/3 formation falls back to the default');
  assert.deepStrictEqual(h.pT.slice(0, 4), [-1, 0.5, 10, 0]); assert.strictEqual(h.mon.st, 5); assert.strictEqual(h.auto.talents, false);
  const ok = JSON.parse(MID); ok.form = { fighter: 1, rogue: 0, cleric: 0, ranger: 1, wizard: 1, barbarian: 0, paladin: 1, warlock: 0 };
  assert.deepStrictEqual(frontOf(DCCore.load(ROSTERS, ok)), ['rogue', 'cleric', 'barbarian', 'warlock'], 'a valid 4/4 formation is kept');
  const t1 = DCCore.save(h); assert.strictEqual(DCCore.save(DCCore.load(ROSTERS, t1)), t1);
  DCCore.tick(h, 5); assertFinite(h, 'state'); assertFinite(allViews(h), 'views', true);
});

test('skills: determinism with talents and formation in play', () => {
  const run = (seed) => {
    const s = DCCore.create(ROSTERS, { seed });
    for (let i = 0; i < 2500; i++) {
      DCCore.tick(s, 0.3 + (i % 5) * 0.1);
      if (i % 3 === 0) A.strike(s);
      if (i % 19 === 0) for (const id of PIDS) A.levelParty(s, id, 'max');
      if (i % 101 === 0) A.swapRow(s, 'fighter', 'cleric');
      if (i % 307 === 0) A.pickTalent(s, 'rogue', 0, 2);
      if (i % 50 === 0) DCCore.drainEvents(s);
    }
    return DCCore.save(s);
  };
  const a = run(11);
  assert.strictEqual(a, run(11)); assert.notStrictEqual(a, run(12));
  assert.ok(JSON.parse(a).stats.kills > 50);
});

test('skills: RNG parity - with BAL.skills = 0 a 600 s run equals the pre-skills core (ignoring the new fields)', () => {
  // the reference: core.js as committed before the skills system (3de2bda); skipped when git is not at hand
  let Old = null;
  try {
    const cp = require('child_process'), os = require('os'), fs = require('fs');
    const src = cp.execSync('git show 3de2bda:idle/core.js', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const f = path.join(os.tmpdir(), 'dc-core-before-skills-' + process.pid + '.js');
    fs.writeFileSync(f, src);
    const g = globalThis.DCCore;
    try { Old = require(f); } finally { globalThis.DCCore = g; fs.unlinkSync(f); }
  } catch (e) { console.log('       (git reference not available - skipped)'); return; }
  const play = (M, seed) => {
    const s = M.create(ROSTERS, { seed }), parties = M.DEFS.party.map(p => p.id), tr = ['might', 'vitality', 'fortune', 'swiftness', 'precision'];
    for (let i = 0; s.stats.time < 600; i++) {
      M.tick(s, 0.25 + (i % 7) * 0.11);
      if (i % 3 === 0) M.actions.strike(s);
      if (i % 11 === 0) M.actions.buyTraining(s, tr[i % 5], 1);
      if (i % 23 === 0) for (const id of parties) M.actions.levelParty(s, id, 1);
      if (i % 41 === 0) { M.actions.equipBest(s); M.actions.salvageAll(s, 0); }
      if (i % 50 === 0) M.drainEvents(s);
    }
    return s;
  };
  const strip = (txt) => { const o = JSON.parse(txt); for (const k of NEW_FIELDS) delete o[k]; delete o.v; delete o.auto.talents; delete o.mon.st; return JSON.stringify(o); };
  for (const seed of [42, 7]) {
    const ref = Old.save(play(Old, seed));
    const now = withBal('skills', 0, () => DCCore.save(play(DCCore, seed)));
    assert.strictEqual(strip(now), strip(ref), 'seed ' + seed);
    assert.ok(JSON.parse(ref).stats.kills > 50, 'the run actually plays');
  }
});

test('skills: cooldowns scale with milestones (x max(0.6, 1 - 0.04 per milestone)); talents and perks resolve', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  const cdAt = (id, lv) => { s.party[id] = lv; DCCore.tick(s, 0.01); return V.party(s).find(r => r.id === id).skill; };
  assert.strictEqual(cdAt('fighter', 9).cd, 20);
  assert.ok(Math.abs(cdAt('fighter', 10).cd - 20 * 0.96) < 1e-9);
  assert.ok(Math.abs(cdAt('fighter', 125).cd - 20 * 0.76) < 1e-9, 'Lv 125 = 6 milestones');
  assert.ok(Math.abs(cdAt('fighter', 1000).cd - 20 * 0.6) < 1e-9, 'the floor');
  // the cry's strength: +3% per milestone, capped at 45%
  assert.ok(Math.abs(cdAt('fighter', 9).pow - 0.15) < 1e-9 && Math.abs(cdAt('fighter', 25).pow - 0.21) < 1e-9 && Math.abs(cdAt('fighter', 1000).pow - 0.45) < 1e-9);
  // Rallying Cry (auto pick at Lv 10) adds 3 s; Legion (T100 choice 2) cuts the cooldown by 35% once reached
  s.tal.fighter = [11, 11, 11, 11, 2];
  assert.strictEqual(cdAt('fighter', 9).dur, 6, 'tier not reached: no talent');
  assert.strictEqual(cdAt('fighter', 10).dur, 9);
  assert.ok(Math.abs(cdAt('fighter', 99).cd - 20 * 0.84) < 1e-9, 'Lv 99: Legion planned but not reached');
  assert.ok(Math.abs(cdAt('fighter', 100).cd - 20 * 0.8 * 0.65) < 1e-9);
  // rogue: Quick Hands (-2 s) in front; Shadows (back perk, -1.5 s) after a swap; Flanking (front) x1.25 burst
  s.party.rogue = 10; s.tal.rogue = [11, 0, 0, 0, 0];
  let r = cdAt('rogue', 10);
  assert.ok(Math.abs(r.cd - 6 * 0.96) < 1e-9 && r.mul === 1.25 && r.B === 3);
  A.swapRow(s, 'rogue', 'cleric'); r = cdAt('rogue', 10);
  assert.ok(Math.abs(r.cd - 4.5 * 0.96) < 1e-9 && r.mul === 1);
  // a form-changing pick: Flurry sets 3 hits worth 4.2 s
  s.tal.rogue = [11, 11, 1, 0, 0]; r = cdAt('rogue', 50);
  assert.ok(r.n === 3 && r.B === 4.2 && r.flags.flurry === 0.3);
  // with the system off nothing resolves
  withBal('skills', 0, () => { DCCore.tick(s, 0.01); const k = V.party(s).find(x => x.id === 'rogue').skill; assert.ok(k.mul === 1 && k.n === 1 && !k.ready); });
});

test('skills: guard - only hired front-liners, x(1 - guard) on every swing, capped at 25% / 35%', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.party.fighter = 1; DCCore.tick(s, 0.01);
  assert.strictEqual(V.hero(s).guard, 0.10);
  s.party.rogue = 1; s.party.cleric = 1; DCCore.tick(s, 0.01);
  assert.ok(Math.abs(V.hero(s).guard - 0.13) < 1e-12, 'cleric hired but in the back');
  A.swapRow(s, 'fighter', 'cleric');
  assert.ok(Math.abs(V.hero(s).guard - 0.07) < 1e-12, 'rogue + cleric in front');
  A.setFormation(s, ['fighter', 'rogue', 'barbarian', 'paladin']);
  for (const id of PIDS) s.party[id] = 5; DCCore.tick(s, 0.01);
  assert.strictEqual(V.hero(s).guard, 0.25, '27% capped at 25%');
  assert.strictEqual(V.formation(s).guard, 0.25); assert.strictEqual(V.formation(s).guardCap, 0.25);
  s.party.fighter = 75; s.tal.fighter = [11, 11, 11, 11, 0]; DCCore.tick(s, 0.01); // Shieldbrothers: +2% per front-liner, cap 35%
  assert.ok(Math.abs(V.hero(s).guard - 0.35) < 1e-12); assert.ok(Math.abs(V.hero(s).guardCap - 0.35) < 1e-12);
  s.tal.fighter[3] = 2; DCCore.tick(s, 0.01);
  assert.strictEqual(V.hero(s).guard, 0.25, 'Second Wind instead: back to 25%');
  // the damage itself: same seed, guard on vs off -> the first swing is x0.9 (fighter alone in front)
  const hurt = (skills) => withBal('skills', skills, () => {
    const t = DCCore.create(ROSTERS, { seed: 3 }); t.maxDepth = 20; A.setDepth(t, 20); t.party.fighter = 1; DCCore.drainEvents(t);
    for (let i = 0; i < 400; i++) { DCCore.tick(t, 0.1); const ev = DCCore.drainEvents(t).find(e => e.t === 'heroHurt'); if (ev) return ev; }
    return null;
  });
  const on = hurt(1), off = hurt(0);
  assert.ok(on && off && on.kind === off.kind);
  assert.ok(Math.abs(on.dmg / off.dmg - 0.9) < 1e-9, on.dmg + ' vs ' + off.dmg);
  // the analytic side sees it too (S.taken): damage reduction rises by the guard
  const u = DCCore.create(ROSTERS, { seed: 1 }); u.party.fighter = 1; DCCore.tick(u, 0.01);
  const dr1 = V.hero(u).damageReduction, dr0 = withBal('skills', 0, () => { DCCore.tick(u, 0.01); return V.hero(u).damageReduction; });
  assert.ok(Math.abs((1 - dr1) / (1 - dr0) - 0.9) < 1e-9);
});

test('skills: pickTalent - free and paid paths, refusals, auto-pick once with its events', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  s.gold = 1e12; A.hire(s, 'fighter'); A.hire(s, 'rogue'); DCCore.drainEvents(s);
  // auto-pick when a tier is reached: talentReady + talent, once
  assert.strictEqual(A.levelParty(s, 'rogue', 9), true);
  let ev = DCCore.drainEvents(s);
  assert.deepStrictEqual(ev.filter(e => e.t === 'talentReady'), [{ t: 'talentReady', id: 'rogue', tier: 0, pending: false }]);
  assert.deepStrictEqual(ev.filter(e => e.t === 'talent'), [{ t: 'talent', id: 'rogue', tier: 0, pick: 1, auto: true, cost: 0 }]);
  assert.strictEqual(s.tal.rogue[0], 11);
  A.levelParty(s, 'rogue', 1); assert.strictEqual(DCCore.drainEvents(s).filter(e => /^talent/.test(e.t)).length, 0, 'not again');
  // bulk across two tiers: both announced
  A.levelParty(s, 'rogue', 20); ev = DCCore.drainEvents(s);
  assert.deepStrictEqual(ev.filter(e => e.t === 'talentReady').map(e => e.tier), [1]); assert.strictEqual(s.tal.rogue[1], 11);
  // validation
  for (const bad of [['nobody', 0, 1], ['rogue', 5, 1], ['rogue', -1, 1], ['rogue', 0.5, 1], ['rogue', 0, 0], ['rogue', 0, 3], ['rogue', 2, 4], ['rogue', 'x', 1], ['rogue', 0, 1.5]])
    assert.strictEqual(A.pickTalent(s, ...bad), false, JSON.stringify(bad));
  // first change of an auto pick is free
  let g = s.gold;
  assert.strictEqual(A.pickTalent(s, 'rogue', 0, 2), true); assert.strictEqual(s.gold, g); assert.strictEqual(s.tal.rogue[0], 2);
  ev = DCCore.drainEvents(s).filter(e => e.t === 'talent');
  assert.deepStrictEqual(ev, [{ t: 'talent', id: 'rogue', tier: 0, pick: 2, auto: false, cost: 0 }]);
  // the same manual pick again: refused; a changed manual pick of a reached tier: paid (5 levels' worth)
  assert.strictEqual(A.pickTalent(s, 'rogue', 0, 2), false);
  const tv = V.talents(s, 'rogue'), cost = tv.respecCost;
  assert.ok(cost > 0 && tv.tiers[0].cost === cost && !tv.tiers[0].free && tv.tiers[1].free && tv.tiers[2].free, 'auto pick and unreached tiers are free');
  g = s.gold;
  assert.strictEqual(A.pickTalent(s, 'rogue', 0, 1), true); assert.strictEqual(s.gold, g - cost); assert.strictEqual(s.tal.rogue[0], 1);
  assert.strictEqual(DCCore.drainEvents(s).find(e => e.t === 'talent').cost, cost);
  s.gold = cost - 1; assert.strictEqual(A.pickTalent(s, 'rogue', 0, 2), false, 'short of gold'); assert.strictEqual(s.tal.rogue[0], 1);
  assert.strictEqual(V.talents(s, 'rogue').tiers[0].affordable, false);
  // confirming an auto pick makes it manual, free
  assert.strictEqual(A.pickTalent(s, 'rogue', 1, 1), true); assert.strictEqual(s.tal.rogue[1], 1); assert.strictEqual(s.gold, cost - 1);
  // planning an unreached tier is free, also over and over; T50 has three choices
  s.gold = 0;
  assert.strictEqual(A.pickTalent(s, 'rogue', 2, 3), true); assert.strictEqual(A.pickTalent(s, 'rogue', 2, 2), true); assert.strictEqual(s.tal.rogue[2], 2);
  assert.strictEqual(V.party(s).find(r => r.id === 'rogue').talents[2].reached, false);
  // auto off: a reached tier stays pending (talentReady pending:true, no talent event) until toggled back on
  assert.strictEqual(A.toggleAuto(s, 'talents', false), true); assert.strictEqual(s.auto.talents, false);
  s.gold = 1e12; DCCore.drainEvents(s);
  A.levelParty(s, 'fighter', 9); ev = DCCore.drainEvents(s);
  assert.deepStrictEqual(ev.filter(e => /^talent/.test(e.t)), [{ t: 'talentReady', id: 'fighter', tier: 0, pending: true }]);
  assert.strictEqual(s.tal.fighter[0], 0); assert.strictEqual(V.party(s)[0].talentPending, true);
  assert.strictEqual(A.pickTalent(s, 'fighter', 0, 2), true, 'unchosen: free'); assert.strictEqual(s.tal.fighter[0], 2);
  s.tal.fighter[0] = 0; DCCore.drainEvents(s);
  assert.strictEqual(A.toggleAuto(s, 'talents'), true); assert.strictEqual(s.tal.fighter[0], 11);
  assert.deepStrictEqual(DCCore.drainEvents(s).filter(e => /^talent/.test(e.t)), [{ t: 'talent', id: 'fighter', tier: 0, pick: 1, auto: true, cost: 0 }]);
});

test('skills: Ascend keeps talents, formation and auto.talents, resets the timers; talents work again at their level', () => {
  const s = DCCore.load(ROSTERS, MID);
  s.maxDepth = 46; s.stats.bestDepth = 46; s.gold = 1e12;
  A.levelParty(s, 'fighter', 30); A.pickTalent(s, 'fighter', 0, 2); A.swapRow(s, 'fighter', 'wizard'); A.toggleAuto(s, 'talents', false);
  s.cd = [1, 2, 3, 4, 5, 6, 7, 8]; s.aura.cry = 4; s.aura.hex = 2; s.ext.cry = 1; s.ward = 10; s.wardBlk = 1; s.bash = 1; s.carry = 99; s.saveT = { last: 30, rise: 200 }; s.mon.st = 1;
  const tal = JSON.parse(JSON.stringify(s.tal)), form = JSON.parse(JSON.stringify(s.form));
  assert.strictEqual(V.party(s)[0].skill.flags.shieldWall, 0.25);
  assert.strictEqual(A.ascend(s), true);
  assert.deepStrictEqual(s.tal, tal); assert.deepStrictEqual(s.form, form); assert.strictEqual(s.auto.talents, false);
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]); assert.ok(Object.values(s.aura).every(v => v === 0)); assert.ok(Object.values(s.ext).every(v => v === 0));
  assert.strictEqual(s.ward, 0); assert.strictEqual(s.wardBlk, 0); assert.strictEqual(s.bash, 0); assert.strictEqual(s.carry, 0);
  assert.deepStrictEqual(s.saveT, { last: 0, rise: 0 }); assert.strictEqual(s.mon.st, 0);
  let f = V.party(s)[0];
  assert.ok(f.talents.every(t => !t.reached) && f.talents[0].pick === 2 && !('shieldWall' in f.skill.flags), 'kept but asleep');
  s.gold = 1e12; DCCore.drainEvents(s);
  A.levelParty(s, 'fighter', 10);
  f = V.party(s)[0];
  assert.ok(f.talents[0].reached && f.skill.flags.shieldWall === 0.25, 'works again at Lv 10');
  assert.deepStrictEqual(DCCore.drainEvents(s).filter(e => /^talent/.test(e.t)), [{ t: 'talentReady', id: 'fighter', tier: 0, pending: false }], 'planned: no new pick');
  // a fast-forward leaves no timer running
  s.cd[3] = 9; s.aura.mark = 3; s.ward = 5; s.carry = 7; s.saveT.rise = 100;
  DCCore.tick(s, 600);
  assert.deepStrictEqual(s.cd, [0, 0, 0, 0, 0, 0, 0, 0]); assert.strictEqual(s.aura.mark, 0); assert.strictEqual(s.ward, 0); assert.strictEqual(s.carry, 0);
  assert.strictEqual(s.saveT.rise, 100, 'saveT is left to the analytic stage');
});

test('skills: setFormation / swapRow validation; rows, slots, guard and perks follow', () => {
  const s = DCCore.create(ROSTERS, { seed: 1 });
  for (const bad of [null, 'fighter', [], ['fighter', 'rogue', 'cleric'], ['fighter', 'rogue', 'cleric', 'ranger', 'wizard'], ['fighter', 'fighter', 'rogue', 'cleric'],
    ['fighter', 'rogue', 'cleric', 'bard'], [1, 2, 3, 4]]) assert.strictEqual(A.setFormation(s, bad), false, JSON.stringify(bad));
  assert.deepStrictEqual(frontOf(s), ['fighter', 'rogue', 'barbarian', 'paladin']);
  assert.strictEqual(A.swapRow(s, 'fighter', 'rogue'), false, 'same row'); assert.strictEqual(A.swapRow(s, 'fighter', 'bard'), false);
  assert.strictEqual(A.swapRow(s, 'fighter', 'fighter'), false);
  assert.strictEqual(A.setFormation(s, ['warlock', 'wizard', 'ranger', 'cleric']), true);
  const fm = V.formation(s);
  assert.deepStrictEqual(fm.front, ['cleric', 'ranger', 'wizard', 'warlock'], 'PARTY order within a row');
  assert.deepStrictEqual(fm.back, ['fighter', 'rogue', 'barbarian', 'paladin']);
  assert.deepStrictEqual(fm.rows.map(r => r.slot), [0, 1, 0, 1, 2, 2, 3, 3]);
  assert.ok(fm.rows.every(r => r.hired === false && r.perkText && r.front.name && r.back.name));
  assert.strictEqual(A.swapRow(s, 'fighter', 'warlock'), true);
  assert.deepStrictEqual(frontOf(s), ['fighter', 'cleric', 'ranger', 'wizard']);
  // guard and perks follow the rows
  s.party.fighter = 1; s.party.ranger = 1; DCCore.tick(s, 0.01);
  assert.ok(Math.abs(V.hero(s).guard - 0.12) < 1e-12);
  let rows = V.party(s);
  assert.strictEqual(rows[3].row, 'front'); assert.ok(/^Front: Point Blank/.test(rows[3].perkText)); assert.strictEqual(rows[3].skill.mul, 1.4);
  assert.strictEqual(rows[0].skill.cd, 20, 'fighter in front: no Orders');
  A.swapRow(s, 'ranger', 'rogue'); A.swapRow(s, 'fighter', 'barbarian');
  rows = V.party(s);
  assert.ok(/^Back: Overwatch/.test(rows[3].perkText) && rows[3].skill.dur === 6 && rows[3].skill.mul === 1);
  assert.strictEqual(rows[0].skill.cd, 16, 'Orders: x0.8'); assert.strictEqual(V.hero(s).guard, 0);
  assert.strictEqual(rows[0].guard, 0); assert.strictEqual(rows[0].row, 'back');
  const t = DCCore.load(ROSTERS, DCCore.save(s));
  assert.deepStrictEqual(t.form, s.form, 'formation survives a save');
});

// ------------------------------------------------------------ optional: the real art.js rosters
test('works with the rosters exported by ../art.js (skipped if art.js is not loadable yet)', () => {
  let art = null;
  try { art = require(path.join(__dirname, '..', 'art.js')); } catch (e) { /* not ready */ }
  const r = art && (art.ROSTERS || (globalThis.DCArt && globalThis.DCArt.ROSTERS));
  if (!r) { console.log('       (art.js rosters not available - skipped)'); return; }
  const s = DCCore.create(r, { seed: 1 });
  s.maxDepth = 200;
  for (let d = 1; d <= 200; d += 13) {
    A.setDepth(s, d); DCCore.tick(s, 1);
    const m = V.monster(s), b = V.biome(d);
    assert.strictEqual(m.biome, b.key); assert.strictEqual(m.nm, r[b.key][m.index].nm);
  }
  assertFinite(s, 'state');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
