/* Depthcrawl Heroes - test/run.js : the headless rule tests. Plain Node, no framework: node test/run.js
   Exit code 1 on any failure. `node test/run.js quick` skips the slower balance sim and AI games. */
'use strict';
const path = require('path');
const DH = require('../src/data.js');
require('../src/rules.js'); require('../src/battle.js'); require('../src/ai.js'); require('../src/mapgen.js');
const D = DH.data, R = DH.rules, B = DH.battle, AI = DH.ai, M = DH.mapgen;
const QUICK = process.argv.indexOf('quick') >= 0;

let pass = 0, fail = 0, group = '';
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('  FAIL [' + group + '] ' + msg); } }
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function section(name, fn) {
  group = name; const f0 = fail, t = Date.now();
  try { fn(); } catch (e) { fail++; console.log('  FAIL [' + name + '] threw: ' + (e.stack || e)); }
  console.log((fail === f0 ? 'ok   ' : 'FAIL ') + name + ' (' + (Date.now() - t) + ' ms)');
}

// ---------------------------------------------------------------- helpers
// a plain grass map with no objects but one town and one hero (for movement tests)
function flatGame(seed) {
  const st = R.newGame({ seed: seed || 1, size: 'S', players: [{ faction: 'kingdom', human: true }, { faction: 'undead' }] });
  const n = st.map.w * st.map.h;
  st.map.terrain = new Array(n).fill('grass'); st.map.road = new Array(n).fill(0);
  const h = st.heroes[0];
  st.objects = st.objects.filter(o => o.type === 'town');
  st.objects.forEach(o => { o.x = o.owner === 0 ? 2 : st.map.w - 3; o.y = o.owner === 0 ? 2 : st.map.h - 3; });
  st.heroes.forEach(x => { const t = st.objects.find(o => o.owner === x.owner); x.x = t.x; x.y = t.y; });
  h.x = 10; h.y = 10; h.mp = h.mpMax = 1500;
  return st;
}
function addObj(st, o) { o.id = st.nextId++; st.objects.push(o); return o; }
// a test unit with a fixed damage roll
function testUnit(key, props) {
  D.UNITS[key] = Object.assign({ key, name: key, faction: null, tier: 1, model: 'skeleton', hp: 10, atk: 10, def: 10,
    dmg: [5, 5], spd: 5, growth: 1, cost: { gold: 10 }, abilities: [] }, props || {});
}
function battleWith(a, d, hexesA, hexesD, opts) {
  const b = B.create(Object.assign({ seed: 7, attacker: { army: a }, defender: { army: d }, obstacles: false }, opts || {}));
  b.stacks.forEach(s => { const list = s.side ? hexesD : hexesA; if (list && list[s.slot] != null) s.hex = list[s.slot]; });
  return b;
}
// make stack `id` the active one (tests drive the turn order directly)
function activate(b, id) { b.active = id; }

// ---------------------------------------------------------------- data
section('every unit model resolves to a 3D kit', () => {
  const DC3D = require(path.join(__dirname, '..', 'm3d.js'));
  Object.keys(D.UNITS).forEach(k => {
    const info = DC3D.info(D.UNITS[k].model);
    ok(info && info.kit, k + ': model "' + D.UNITS[k].model + '" has no kit');
  });
  eq(Object.keys(D.UNIT_ROWS).length, 56, 'unit rows');
  D.FACTION_KEYS.forEach(f => {
    eq(D.FACTION_UNITS[f].length, 7, f + ' has 7 tiers');
    ok(DC3D.CLASSES[D.FACTIONS[f].heroClass], f + ' hero class ' + D.FACTIONS[f].heroClass + ' is a DC3D class');
    ok(D.HERO_NAMES[f].length >= 4, f + ' hero names');
  });
});

section('unit stats rise by tier', () => {
  D.FACTION_KEYS.forEach(f => {
    const us = D.FACTION_UNITS[f].map(k => D.UNITS[k]);
    for (let t = 1; t < 7; t++) {
      const a = us[t - 1], b = us[t];
      ok(b.hp > a.hp, f + ' hp tier ' + t + '->' + (t + 1) + ' ' + a.hp + '->' + b.hp);
      ok(b.dmg[0] + b.dmg[1] > a.dmg[0] + a.dmg[1] || (b.abilities.indexOf('doubleStrike') >= 0 && 2 * (b.dmg[0] + b.dmg[1]) > a.dmg[0] + a.dmg[1]), f + ' damage tier ' + (t + 1));
      ok(b.atk + b.def >= a.atk + a.def, f + ' atk+def tier ' + (t + 1));
      ok(D.costValue(b.cost) > D.costValue(a.cost), f + ' cost tier ' + (t + 1));
      ok(b.growth <= a.growth, f + ' growth tier ' + (t + 1));
      ok(b.abilities.filter(x => x !== 'undead').length <= 2, b.key + ' has at most 2 abilities (+ the undead trait)');
    }
    ok(us[4].cost.ore || us[4].cost.crystal || us[4].cost.wood, f + ' tier 5 costs a resource');
  });
});

// ---------------------------------------------------------------- map generator
section('mapgen: 20 seeds x 2-4 players', () => {
  const facs = D.FACTION_KEYS;
  for (let seed = 1; seed <= 20; seed++) {
    const np = 2 + seed % 3, fl = [];
    for (let i = 0; i < np; i++) fl.push(facs[(seed + i * 3) % facs.length]);
    const g = M.generate({ seed, size: seed % 4 === 0 ? 'L' : seed % 5 === 0 ? 'S' : 'M', factions: fl });
    const w = g.map.w, towns = g.objects.filter(o => o.type === 'town');
    eq(towns.length, np, 'seed ' + seed + ' towns');
    towns.forEach(t => {
      const seen = M.reachableFrom(g.map, g.objects, t.x, t.y);
      towns.forEach(u => ok(seen[u.y * w + u.x], 'seed ' + seed + ': town ' + t.id + ' reaches town ' + u.id));
    });
    const used = {};
    g.objects.forEach(o => {
      ok(D.TERRAIN[g.map.terrain[o.y * w + o.x]].pass, 'seed ' + seed + ': ' + o.type + ' on an obstacle');
      ok(!used[o.y * w + o.x], 'seed ' + seed + ': two objects on one tile'); used[o.y * w + o.x] = 1;
    });
    g.starts.forEach(s => {
      const near = g.objects.filter(o => o.type === 'mine' && Math.max(Math.abs(o.x - s.x), Math.abs(o.y - s.y)) <= 10);
      ok(near.some(o => o.res === 'wood') && near.some(o => o.res === 'ore'), 'seed ' + seed + ': wood and ore mines near start');
      ok(near.length >= 3, 'seed ' + seed + ': at least 3 mines near start (' + near.length + ')');
    });
    // all objects reachable from the first town (guards can be fought)
    const seen0 = M.reachableFrom(g.map, g.objects, towns[0].x, towns[0].y);
    g.objects.forEach(o => ok(seen0[o.y * w + o.x], 'seed ' + seed + ': ' + o.type + ' at ' + o.x + ',' + o.y + ' unreachable'));
    // same seed, same map
    const g2 = M.generate({ seed, size: seed % 4 === 0 ? 'L' : seed % 5 === 0 ? 'S' : 'M', factions: fl });
    ok(JSON.stringify(g2) === JSON.stringify(g), 'seed ' + seed + ' is reproducible');
  }
});

// ---------------------------------------------------------------- movement
section('pathfinding costs and movement points', () => {
  let st = flatGame(), h = st.heroes[0];
  let p = R.findPath(st, h.id, 15, 10);
  eq(p.cost, 500, '5 grass steps');
  eq(p.steps.length, 5, 'steps');
  p = R.findPath(st, h.id, 13, 13);
  eq(p.cost, 3 * Math.round(100 * D.DIAGONAL), '3 diagonal grass steps');
  st.map.terrain[10 * st.map.w + 11] = 'swamp';
  eq(R.findPath(st, h.id, 11, 10).cost, 175, 'one swamp step');
  eq(R.findPath(st, h.id, 12, 10).cost, 275, 'through the swamp (175 + 100) beats two diagonals (282)');
  st.map.terrain[10 * st.map.w + 12] = 'swamp';
  eq(R.findPath(st, h.id, 13, 10).cost, 2 * Math.round(100 * D.DIAGONAL) + 100, 'round two swamp tiles');
  // roads
  st = flatGame(); h = st.heroes[0];
  for (let x = 10; x <= 20; x++) st.map.road[10 * st.map.w + x] = 1;
  eq(R.findPath(st, h.id, 20, 10).cost, 10 * D.ROAD_COST, 'road steps');
  // native terrain: kingdom's grass is native anyway; try sand for a Sands hero
  st = flatGame(); h = st.heroes[0];
  st.map.terrain = st.map.terrain.map(() => 'sand');
  eq(R.findPath(st, h.id, 12, 10).cost, 300, 'sand for a Kingdom hero');
  h.faction = 'sands';
  eq(R.findPath(st, h.id, 12, 10).cost, 200, 'sand is native for Sands');
  // obstacles
  st = flatGame(); h = st.heroes[0];
  for (let y = 0; y < st.map.h; y++) if (y !== 0) st.map.terrain[y * st.map.w + 12] = 'mountain';
  p = R.findPath(st, h.id, 14, 10);
  ok(p && p.steps.every(s => R.passable(st, s.x, s.y)), 'path avoids mountains');
  ok(p.steps.some(s => s.y === 0), 'path goes through the gap');
  // movement points: 20 tiles east, 1500 mp -> 15 today
  st = flatGame(); h = st.heroes[0];
  p = R.findPath(st, h.id, 30 > st.map.w - 1 ? st.map.w - 1 : 30, 10);
  const r = R.moveHero(st, h.id, st.map.w - 1, 10);
  eq(h.x, 10 + Math.min(15, st.map.w - 1 - 10), 'walked as far as mp allow');
  eq(h.mp, 1500 - 100 * (h.x - 10), 'mp spent');
  eq(p.today, Math.min(15, p.steps.length), 'path preview: steps today');
  ok(r.events[0].type === 'move' && r.events[0].path.length === h.x - 10, 'move event lists the tiles');
  R.endTurn(st); R.endTurn(st);
  eq(h.mp, h.mpMax, 'mp restored the next day');
  ok(R.reachableToday(st, h.id).length > 50, 'reachable tiles for the UI');
});

section('picking up, chests, flagging mines, income', () => {
  const st = flatGame(), h = st.heroes[0], p = st.players[0];
  const g0 = p.res.gold, w0 = p.res.wood;
  const pile = addObj(st, { type: 'pile', x: 11, y: 10, res: 'wood', amount: 7, guard: null });
  let r = R.moveHero(st, h.id, 11, 10);
  eq(p.res.wood, w0 + 7, 'wood picked up');
  ok(!R.obj(st, pile.id), 'pile removed');
  eq(h.x, 11, 'hero stands on the tile');
  ok(r.events.some(e => e.type === 'pickup'), 'pickup event');
  addObj(st, { type: 'chest', x: 12, y: 10, xp: 1200, guard: null });
  R.moveHero(st, h.id, 12, 10);
  eq(h.xp, 1200, 'xp chest');
  eq(h.levelUps.length, 1, 'a level-up is waiting');
  const lu = h.levelUps[0], before = h[lu.choices[1]];
  ok(lu.choices[0] !== lu.choices[1], 'two different stats offered');
  R.chooseLevel(st, h.id, 1);
  eq(h[lu.choices[1]], before + 1, 'chosen stat raised');
  eq(h.level, 2, 'level 2');
  const mine = addObj(st, { type: 'mine', x: 13, y: 10, res: 'gold', owner: null, guard: null });
  R.moveHero(st, h.id, 13, 10);
  eq(mine.owner, 0, 'mine flagged');
  eq(R.income(st, 0).gold, R.townIncome(R.towns(st, 0)[0]) + 1000, 'income with the gold mine');
  const goldBefore = p.res.gold;
  R.endTurn(st); R.endTurn(st);
  eq(p.res.gold, goldBefore + R.income(st, 0).gold, 'daily income paid');
  ok(g0 > 0, 'start gold');
  // a guarded pile starts a battle; quick combat resolves it
  const gp = addObj(st, { type: 'pile', x: h.x + 1, y: h.y, res: 'ore', amount: 5, guard: [{ unit: 'skeleton', count: 3 }, null, null, null, null, null, null] });
  r = R.moveHero(st, h.id, gp.x, gp.y);
  ok(r.battle && st.pending && st.pending.kind === 'guard', 'guard battle pending');
  const ore0 = p.res.ore, ev = R.quickBattle(st);
  ok(ev.some(e => e.type === 'battleResult' && e.winner === 0), 'hero beats 3 skeletons');
  eq(p.res.ore, ore0 + 5, 'guarded pile taken after the win');
  ok(!st.pending, 'nothing pending');
});

section('build, recruit, weekly growth and income across a week', () => {
  const st = R.newGame({ seed: 3, size: 'S', players: [{ faction: 'horde', human: true }, { faction: 'sands' }] });
  const t = R.towns(st, 0)[0], p = st.players[0];
  const goblin = D.FACTIONS.horde.units[0], hob = D.FACTIONS.horde.units[1];
  eq(t.avail[goblin], D.UNITS[goblin].growth, 'first week of tier 1');
  let r = R.build(st, t.id, 'dw3');
  ok(!r.ok && /needs/.test(r.reason), 'dw3 needs dw2');
  r = R.build(st, t.id, 'dw2'); ok(r.ok, 'built dw2');
  eq(t.avail[hob], D.UNITS[hob].growth, 'new dwelling starts with a week of creatures');
  r = R.build(st, t.id, 'market'); ok(!r.ok && /today/.test(r.reason), 'one building a day');
  const g0 = p.res.gold;
  r = R.recruit(st, t.id, goblin, 5); ok(r.ok, 'recruit 5 goblins');
  eq(p.res.gold, g0 - 5 * D.UNITS[goblin].cost.gold, 'paid for them');
  eq(t.avail[goblin], D.UNITS[goblin].growth - 5, 'availability drops');
  ok(t.garrison.some(s => s && s.unit === goblin && s.count === 5), 'in the garrison');
  r = R.recruit(st, t.id, goblin, 999); ok(!r.ok, 'cannot recruit more than available');
  // move them to the hero standing in the town
  const h = R.heroesOf(st, 0)[0];
  const slot = t.garrison.findIndex(s => s && s.unit === goblin), hs = h.army.findIndex(s => s && s.unit === goblin);
  const before = h.army[hs].count;
  r = R.moveTroops(st, { town: t.id }, slot, { hero: h.id }, hs);
  ok(r.ok && h.army[hs].count === before + 5, 'garrison stack merged into the hero');
  // days pass: income each day, growth on day 8
  const avail0 = t.avail[goblin];
  let gold = p.res.gold;
  for (let d = 1; d < 7; d++) {
    R.endTurn(st); R.endTurn(st);
    eq(p.res.gold, gold + R.income(st, 0).gold, 'income day ' + st.day); gold = p.res.gold;
    eq(t.avail[goblin], avail0, 'no growth before the week ends (day ' + st.day + ')');
  }
  R.endTurn(st); R.endTurn(st);
  eq(st.day, 8, 'day 8');
  eq(t.avail[goblin], avail0 + D.UNITS[goblin].growth, 'weekly growth on day 8');
  eq(t.avail[hob], D.UNITS[hob].growth * 2, 'every built dwelling grows');
  // tavern and market
  h.x += 1;   // step out of the town
  const hr = R.hireHero(st, t.id); ok(hr.ok, 'hire a hero in the tavern');
  eq(R.heroesOf(st, 0).length, 2, 'two heroes');
  ok(!R.hireHero(st, t.id).ok, 'the town square is taken now');
  ok(!R.trade(st, 'gold', 'wood', 1000).ok, 'no market yet');
  R.endTurn(st); R.endTurn(st);
  ok(R.build(st, t.id, 'market').ok, 'built a market');
  const w0 = p.res.wood, g1 = p.res.gold;
  r = R.trade(st, 'gold', 'wood', 1000); ok(r.ok && p.res.wood === w0 + 1000 / D.MARKET.buy.wood && p.res.gold === g1 - 1000, 'bought wood');
  r = R.trade(st, 'ore', 'crystal', 20); eq(r.got, Math.floor(20 * D.MARKET.sell.ore / D.MARKET.buy.crystal), 'ore for crystal');
});

section('victory and defeat', () => {
  const st = flatGame(5);
  const t1 = R.towns(st, 1)[0];
  // the AI player loses its town and keeps a hero: out after 7 days
  t1.owner = 0;
  for (let d = 0; d < 6; d++) { R.endTurn(st); R.endTurn(st); }
  ok(st.players[1].alive, 'still alive after 6 days without a town');
  R.endTurn(st); R.endTurn(st);
  ok(!st.players[1].alive, 'out after 7 days without a town');
  ok(st.over && st.winner === 0, 'player 0 wins');
  // losing the last hero with no town ends a player at once
  const s2 = flatGame(6);
  R.towns(s2, 1)[0].owner = 0;
  const eh = R.heroesOf(s2, 1)[0], h = s2.heroes[0];
  eh.x = h.x + 1; eh.y = h.y; eh.army = [{ unit: 'skeleton', count: 1 }, null, null, null, null, null, null];
  R.moveHero(s2, h.id, eh.x, eh.y);
  ok(s2.pending && s2.pending.kind === 'hero', 'hero battle');
  R.quickBattle(s2);
  ok(!s2.players[1].alive && s2.over && s2.winner === 0, 'no town and no hero: out');
  // an empty town is defended by its townsfolk guard; beating it captures the town
  const s3 = flatGame(7), h3 = s3.heroes[0], t3 = R.towns(s3, 1)[0];
  R.heroesOf(s3, 1)[0].x = 0; R.heroesOf(s3, 1)[0].y = 0;
  t3.x = h3.x + 2; t3.y = h3.y;
  const guard = R.armyStacks(R.townGuard(t3));
  eq(guard[0].count, Math.round(D.UNITS[D.FACTIONS.undead.units[0]].growth * D.TOWN_GUARD[0].weeks), 'guard: weeks of tier 1');
  h3.army = [{ unit: 'knight', count: 40 }, null, null, null, null, null, null];
  let r = R.moveHero(s3, h3.id, t3.x, t3.y);
  ok(r.battle && s3.pending.kind === 'town', 'the guard fights');
  const gb = R.startBattle(s3);
  eq(gb.stacks.filter(x => x.side === 1).length, guard.length, 'guard stacks in the battle');
  B.quick(gb);
  const ev3 = R.resolveBattle(s3, gb);
  ok(ev3.some(e => e.type === 'capture') && t3.owner === 0, 'town captured after beating the guard');
  ok(R.armyStacks(t3.garrison).length === 0, 'the guard never joins the garrison');
  t3.built.push('walls');
  eq(R.armyStacks(R.townGuard(t3))[0].count, 2 * guard[0].count, 'walls double the guard');
});

section('save -> load round trip and reproducibility', () => {
  const st = R.newGame({ seed: 11, size: 'M', players: [{ faction: 'wilds' }, { faction: 'peaks' }, { faction: 'deep' }] });
  for (let i = 0; i < 9; i++) { AI.playTurn(st); R.endTurn(st); }
  const json = R.serialize(st), back = R.deserialize(json);
  eq(JSON.stringify(back), JSON.stringify(st), 'deserialize(serialize(st)) equals st');
  eq(R.serialize(back), json, 'serialize again gives the same text');
  for (let i = 0; i < 12; i++) { AI.playTurn(st); R.endTurn(st); AI.playTurn(back); R.endTurn(back); }
  eq(R.serialize(back), R.serialize(st), 'a loaded game plays on exactly like the original');
  let threw = false; try { R.deserialize('{"x":1}'); } catch (e) { threw = true; }
  ok(threw, 'a bad save is refused');
  const a = R.newGame({ seed: 99, players: [{ faction: 'kingdom' }, { faction: 'inferno' }] });
  const b = R.newGame({ seed: 99, players: [{ faction: 'kingdom' }, { faction: 'inferno' }] });
  eq(R.serialize(a), R.serialize(b), 'same seed, same game');
});

section('difficulty: saved, loaded, Normal by default, and what it changes', () => {
  const pl = [{ faction: 'kingdom', human: true }, { faction: 'horde' }, { faction: 'deep' }];
  const mk = d => R.newGame({ seed: 21, size: 'M', difficulty: d, players: pl });
  const e = mk('easy'), n = mk('normal'), h = mk('hard');
  eq(R.newGame({ seed: 21, size: 'S', players: pl }).difficulty, 'normal', 'no difficulty given: Normal');
  eq(mk('nightmare').difficulty, 'normal', 'an unknown difficulty: Normal');
  eq(JSON.stringify(D.DIFFICULTY_KEYS), '["easy","normal","hard"]', 'three levels');
  ['easy', 'normal', 'hard'].forEach(k => eq(R.deserialize(R.serialize(mk(k))).difficulty, k, k + ' survives save and load'));
  const old = JSON.parse(R.serialize(h)); delete old.difficulty;
  eq(R.deserialize(JSON.stringify(old)).difficulty, 'normal', 'a save from before difficulty loads as Normal');
  eq(R.diff(old).name, 'Normal', 'R.diff of a state without the field is Normal');
  eq(R.diff(e).name, 'Easy', 'R.diff reads the row');
  // the rivals' purse and income; the human's are never touched
  ok(e.players[1].res.gold < n.players[1].res.gold && n.players[1].res.gold < h.players[1].res.gold, 'rival purse: easy < normal < hard');
  eq(n.players[1].res.gold, D.START_RESOURCES.gold, 'Normal rivals start with the normal purse');
  [e, n, h].forEach(s => eq(s.players[0].res.gold, D.START_RESOURCES.gold, s.difficulty + ': the human purse is the normal one'));
  ok(R.income(e, 1).gold < R.income(n, 1).gold && R.income(n, 1).gold < R.income(h, 1).gold, 'rival income: easy < normal < hard');
  eq(R.income(e, 0).gold, R.income(h, 0).gold, 'the human income does not change');
  const aiOnly = R.newGame({ seed: 21, size: 'M', difficulty: 'hard', players: pl.map(p => ({ faction: p.faction })) });
  eq(aiOnly.players[1].res.gold, D.START_RESOURCES.gold, 'no human in the game: no bonus');
  eq(R.income(aiOnly, 1).gold, R.income(n, 1).gold, 'no human in the game: normal income');
  // Easy thins the neutral guards around the human start (the same map otherwise)
  const home = R.towns(n, 0)[0], near = s => { let c = 0; s.objects.forEach(o => { const a = o.type === 'neutral' ? o.army : o.guard;
    if (a && Math.max(Math.abs(o.x - home.x), Math.abs(o.y - home.y)) <= D.DIFFICULTY.easy.guardEaseRange) a.forEach(g => { if (g) c += g.count; }); }); return c; };
  const far = s => { let c = 0; s.objects.forEach(o => { const a = o.type === 'neutral' ? o.army : o.guard;
    if (a && Math.max(Math.abs(o.x - home.x), Math.abs(o.y - home.y)) > D.DIFFICULTY.easy.guardEaseRange) a.forEach(g => { if (g) c += g.count; }); }); return c; };
  ok(near(n) > 0 && near(e) < near(n), 'Easy: lighter guards near the human start (' + near(e) + ' < ' + near(n) + ')');
  eq(near(h), near(n), 'Hard: the same guards as Normal');
  eq(far(e), far(n), 'Easy: guards far from the human start are untouched');
  eq(JSON.stringify(e.map), JSON.stringify(n.map), 'the same map at every difficulty');
  // the peace: no rival walks into the human town (or hero) before the difficulty's day
  ['easy', 'normal', 'hard'].forEach(k => {
    const df = D.DIFFICULTY[k], st = R.newGame({ seed: 30, size: 'S', difficulty: k, players: [{ faction: 'kingdom', human: true }, { faction: 'horde' }] });
    // a human with nothing but a single militia at home: an easy target from day 1
    const hh = st.heroes.find(x => x.owner === 0); hh.army = [{ unit: 'militia', count: 1 }, null, null, null, null, null, null];
    let first = null;
    while (!st.over && st.day <= df.townPeace + 30 && first == null) {
      if (!st.players[st.current].human) { const it = AI.turnSteps(st); let s; while (!(s = it.next()).done) if (s.value.battle && first == null) first = st.day; }
      R.endTurn(st);
    }
    ok(first != null && first > df.townPeace, k + ': a defenceless human town is attacked, but only after day ' + df.townPeace + ' (day ' + first + ')');
  });
});

section('less cascade: a captain for the heroless, the guard beside the garrison', () => {
  const st = flatGame(8), ai = st.players[1], t = R.towns(st, 1)[0];
  st.heroes = st.heroes.filter(h => h.owner !== 1);
  const gold = ai.res.gold;
  const ev = R.endTurn(st).concat(R.endTurn(st));
  ok(ai.alive, 'a player with a town and no hero stays in the game');
  const hs = R.heroesOf(st, 1);
  eq(hs.length, 1, 'a captain arrives at dawn');
  ok(hs[0].x === t.x && hs[0].y === t.y && R.armyStacks(hs[0].army).length > 0, 'in the town, with a small army');
  eq(ai.res.gold - gold, R.income(st, 1).gold, 'free of charge');
  ok(ev.some(e => e.type === 'hire' && e.free && e.hero === hs[0].id), 'a hire event marked free');
  R.endTurn(st); R.endTurn(st);
  eq(R.heroesOf(st, 1).length, 1, 'only while there is no hero at all');
  // no town and no hero is still the end
  const s2 = flatGame(9); R.towns(s2, 1)[0].owner = 0; s2.heroes = s2.heroes.filter(h => h.owner !== 1);
  R.endTurn(s2); R.endTurn(s2);
  ok(!s2.players[1].alive && s2.over && !R.heroesOf(s2, 1).length, 'no town and no hero: out, no captain');
  // the townsfolk guard fights beside a garrison and a visiting hero, in the places they leave free
  const s3 = flatGame(10), t3 = R.towns(s3, 1)[0], guard = R.armyStacks(R.townGuard(t3)), eh = R.heroesOf(s3, 1)[0];
  eh.x = 0; eh.y = 0;
  t3.garrison[0] = { unit: 'ghoul', count: 3 };
  let d = R.townDefenders(s3, t3);
  eq(d.army.length, 1 + guard.length, 'garrison + guard');
  eh.x = t3.x; eh.y = t3.y;
  d = R.townDefenders(s3, t3);
  eq(d.army.length, R.armyStacks(eh.army).length + 1 + guard.length, 'hero + garrison + guard');
  ok(d.hero === eh, 'led by the visiting hero');
  for (let i = 0; i < 7; i++) t3.garrison[i] = { unit: 'ghoul', count: 1 };
  eq(R.townDefenders(s3, t3).army.length, 7, 'seven stacks at most');
  for (let i = 1; i < 7; i++) t3.garrison[i] = null;
  const h3 = s3.heroes.find(x => x.owner === 0);
  h3.x = t3.x - 2; h3.y = t3.y; h3.army = [{ unit: 'knight', count: 400 }, null, null, null, null, null, null];
  R.moveHero(s3, h3.id, t3.x, t3.y);
  const b3 = R.startBattle(s3);
  eq(b3.stacks.filter(x => x.side === 1).length, d.army.length, 'the battle has them all');
  B.quick(b3); R.resolveBattle(s3, b3);
  ok(t3.owner === 0 && R.armyStacks(t3.garrison).length === 0, 'captured: nothing of the guard is left behind');
});

// ---------------------------------------------------------------- battles
section('battle: damage formula', () => {
  eq(B.damageFactor(10, 10), 1, 'equal');
  ok(Math.abs(B.damageFactor(20, 10) - 1.5) < 1e-9, '+10 attack = +50%');
  ok(Math.abs(B.damageFactor(10, 20) - 0.75) < 1e-9, '+10 defense = -25%');
  eq(B.damageFactor(200, 0), 4, 'attack cap +300%');
  eq(B.damageFactor(0, 200), 0.3, 'defense cap -70%');
  testUnit('tA', { atk: 10 }); testUnit('tD', { def: 10, hp: 100 });
  const b = battleWith([{ unit: 'tA', count: 10 }], [{ unit: 'tD', count: 5 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  activate(b, b.stacks[0].id);
  const ev = B.act(b, { type: 'attack', target: b.stacks[1].id });
  const dmg = ev.find(e => e.type === 'damage' && e.unit === b.stacks[1].id);
  ok(dmg.dmg === 50 || (dmg.lucky && dmg.dmg === 100), '10 x 5 x 1.0 = 50 (or lucky 100): ' + dmg.dmg);
  eq(B.totalHp(b.stacks[1]), 500 - dmg.dmg, 'hp taken');
  eq(dmg.killed, Math.floor(dmg.dmg / 100), 'killed whole creatures');
  eq(dmg.hp, 100 - dmg.dmg % 100 || 100, 'top creature keeps the leftover');
  // attack 20 vs defense 10 -> x1.5; with a hero's +5 attack -> x1.75
  testUnit('tA2', { atk: 20 });
  const b2 = battleWith([{ unit: 'tA2', count: 4 }], [{ unit: 'tD', count: 5 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  eq(B.expectedDamage(b2, b2.stacks[0], b2.stacks[1]), 30, '4 x 5 x 1.5');
  const b3 = battleWith([{ unit: 'tA', count: 4 }], [{ unit: 'tD', count: 5 }], [B.idx(5, 5)], [B.idx(6, 5)], { attacker: { army: [{ unit: 'tA', count: 4 }], hero: { atk: 5, def: 0 } } });
  eq(B.expectedDamage(b3, b3.stacks[0], b3.stacks[1]), 25, 'hero attack adds: 4 x 5 x 1.25');
  // defending adds 25% defense
  b2.stacks[1].defending = true;
  eq(B.defenseOf(b2, b2.stacks[1]), 13, 'defend: 10 + 3');
});

section('battle: one retaliation a round, noRetaliation, doubleStrike', () => {
  testUnit('tR', { hp: 1000, atk: 10, def: 10, dmg: [1, 1] });
  testUnit('tS', { hp: 1000, dmg: [1, 1] });
  const b = battleWith([{ unit: 'tS', count: 1 }, { unit: 'tS', count: 1 }], [{ unit: 'tR', count: 1 }], [B.idx(5, 4), B.idx(5, 6)], [B.idx(5, 5)]);
  const [a1, a2, d] = b.stacks;
  ok(B.dist(a1.hex, d.hex) === 1 && B.dist(a2.hex, d.hex) === 1, 'both attackers touch the defender');
  activate(b, a1.id);
  let ev = B.act(b, { type: 'attack', target: d.id });
  eq(ev.filter(e => e.type === 'retaliate').length, 1, 'first attack is answered');
  activate(b, a2.id);
  ev = B.act(b, { type: 'attack', target: d.id });
  eq(ev.filter(e => e.type === 'retaliate').length, 0, 'second attack in the round is not');
  // next round it may strike back again
  b.stacks.forEach(s => { s.retaliations = 1; });
  activate(b, a1.id);
  ev = B.act(b, { type: 'attack', target: d.id });
  eq(ev.filter(e => e.type === 'retaliate').length, 1, 'retaliation resets each round');
  // noRetaliation
  testUnit('tN', { hp: 1000, dmg: [1, 1], abilities: ['noRetaliation'] });
  const bn = battleWith([{ unit: 'tN', count: 1 }], [{ unit: 'tR', count: 1 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  activate(bn, bn.stacks[0].id);
  ev = B.act(bn, { type: 'attack', target: bn.stacks[1].id });
  eq(ev.filter(e => e.type === 'retaliate').length, 0, 'noRetaliation is not answered');
  // doubleStrike: attack, retaliation, attack
  testUnit('tW', { hp: 1000, dmg: [1, 1], abilities: ['doubleStrike'] });
  const bd = battleWith([{ unit: 'tW', count: 1 }], [{ unit: 'tR', count: 1 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  activate(bd, bd.stacks[0].id);
  ev = B.act(bd, { type: 'attack', target: bd.stacks[1].id });
  eq(ev.filter(e => e.type === 'attack' || e.type === 'retaliate').map(e => e.type + e.strike).join(','), 'attack1,retaliate1,attack2', 'double strike order');
});

section('battle: ranged rules', () => {
  testUnit('tB', { hp: 100, dmg: [10, 10], abilities: ['ranged'] });
  testUnit('tT', { hp: 1000 });
  let b = battleWith([{ unit: 'tB', count: 1 }], [{ unit: 'tT', count: 1 }], [B.idx(2, 5)], [B.idx(8, 5)]);
  activate(b, b.stacks[0].id);
  ok(B.canShoot(b, b.stacks[0].id), 'can shoot when free');
  let ev = B.act(b, { type: 'shoot', target: b.stacks[1].id });
  let d = ev.find(e => e.type === 'damage');
  ok(d.dmg === 10 || (d.lucky && d.dmg === 20), 'full damage within 10 hexes: ' + d.dmg);
  eq(ev.filter(e => e.type === 'retaliate').length, 0, 'no retaliation against a shot');
  b = battleWith([{ unit: 'tB', count: 1 }], [{ unit: 'tT', count: 1 }], [B.idx(0, 5)], [B.idx(14, 5)]);
  ok(B.dist(b.stacks[0].hex, b.stacks[1].hex) > B.LONG_RANGE, 'far apart');
  activate(b, b.stacks[0].id);
  ev = B.act(b, { type: 'shoot', target: b.stacks[1].id });
  d = ev.find(e => e.type === 'damage');
  ok(ev.find(e => e.type === 'shoot').penalty && (d.dmg === 5 || d.dmg === 10), 'half damage at long range: ' + d.dmg);
  b = battleWith([{ unit: 'tB', count: 1 }], [{ unit: 'tT', count: 1 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  activate(b, b.stacks[0].id);
  ok(!B.canShoot(b, b.stacks[0].id), 'cannot shoot in contact');
  let threw = false; try { B.act(b, { type: 'shoot', target: b.stacks[1].id }); } catch (e) { threw = true; }
  ok(threw, 'shooting in contact is refused');
  ev = B.act(b, { type: 'attack', target: b.stacks[1].id });
  d = ev.find(e => e.type === 'damage' && e.unit === b.stacks[1].id);
  ok(d.half && (d.dmg === 5 || d.dmg === 10), 'a shooter fights at half damage in melee: ' + d.dmg);
});

section('battle: movement, fliers cross blocks', () => {
  testUnit('tWalk', { spd: 4 }); testUnit('tFly', { spd: 4, abilities: ['flying'] });
  const wall = []; for (let r = 0; r < B.H; r++) wall.push(B.idx(4, r));
  const b = battleWith([{ unit: 'tWalk', count: 1 }, { unit: 'tFly', count: 1 }], [{ unit: 'tT', count: 1 }], [B.idx(2, 3), B.idx(2, 7)], [B.idx(13, 5)], { obstacles: wall });
  const walk = B.reachable(b, b.stacks[0].id), fly = B.reachable(b, b.stacks[1].id);
  ok(walk.every(h => B.hexCR(h).c < 4), 'the walker stays behind the wall');
  ok(fly.some(h => B.hexCR(h).c > 4), 'the flier goes over it');
  ok(fly.every(h => wall.indexOf(h) < 0), 'nobody lands on an obstacle');
  ok(walk.every(h => B.dist(h, b.stacks[0].hex) <= 4), 'speed limits the walk');
  activate(b, b.stacks[1].id);
  const target = fly.find(h => B.hexCR(h).c === 6);
  const ev = B.act(b, { type: 'move', to: target });
  ok(ev[0].type === 'move' && ev[0].fly && ev[0].path[0] === B.idx(2, 7) && ev[0].path[ev[0].path.length - 1] === target, 'move event with the path');
  let threw = false; activate(b, b.stacks[0].id);
  try { B.act(b, { type: 'move', to: B.idx(6, 3) }); } catch (e) { threw = true; }
  ok(threw, 'the walker cannot jump the wall');
  const bp = B.path(b, b.stacks[0].id, B.idx(3, 0));
  ok(bp && bp.every((h, i) => i === 0 || B.dist(h, bp[i - 1]) === 1), 'walk paths go hex by hex');
});

section('battle: lifeDrain, regen, breath, spells', () => {
  testUnit('tV', { hp: 20, dmg: [20, 20], abilities: ['lifeDrain'] });
  testUnit('tL', { hp: 1000, dmg: [1, 1] });
  testUnit('tU', { hp: 1000, dmg: [1, 1], abilities: ['undead'] });
  let b = battleWith([{ unit: 'tV', count: 5 }], [{ unit: 'tL', count: 1 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  const v = b.stacks[0];
  v.count = 3; v.hp = 1;   // 3 of 5 left, the top one nearly dead: 41 hp, deals 60, drains 30
  activate(b, v.id);
  let ev = B.act(b, { type: 'attack', target: b.stacks[1].id });
  const hl = ev.find(e => e.type === 'heal' && e.unit === v.id);
  ok(hl && hl.revived >= 1, 'life drain raises fallen creatures');
  ok(v.count <= 5, 'never beyond the starting count');
  b = battleWith([{ unit: 'tV', count: 5 }], [{ unit: 'tU', count: 1 }], [B.idx(5, 5)], [B.idx(6, 5)]);
  b.stacks[0].count = 3;
  activate(b, b.stacks[0].id);
  ev = B.act(b, { type: 'attack', target: b.stacks[1].id });
  ok(!ev.some(e => e.type === 'heal' && e.unit === b.stacks[0].id && e.source === 'lifeDrain'), 'no drain from undead');
  // breath hits the hex behind
  testUnit('tDr', { hp: 100, dmg: [5, 5], abilities: ['breath'] });
  b = battleWith([{ unit: 'tDr', count: 1 }], [{ unit: 'tL', count: 1 }, { unit: 'tL', count: 1 }], [B.idx(4, 4)], [B.idx(5, 4), B.idx(6, 4)]);
  activate(b, b.stacks[0].id);
  ev = B.act(b, { type: 'attack', target: b.stacks[1].id });
  ok(ev.some(e => e.type === 'damage' && e.unit === b.stacks[2].id && e.breath), 'breath hits the stack behind');
  // spells
  const hero = { name: 'T', atk: 0, def: 0, pow: 2, kno: 2, mana: 30, spells: ['firebolt', 'haste', 'heal'] };
  b = battleWith([{ unit: 'tL', count: 1 }], [{ unit: 'tL', count: 2 }], [B.idx(1, 5)], [B.idx(13, 5)], { attacker: { army: [{ unit: 'tL', count: 1 }], hero } });
  activate(b, b.stacks[0].id);
  ev = B.act(b, { type: 'cast', spell: 'firebolt', target: b.stacks[1].id });
  eq(ev[0].type, 'spell', 'spell event');
  eq(ev.find(e => e.type === 'damage').dmg, 15 + 10 * 2, 'Ember Bolt damage = 15 + 10 x power');
  eq(b.sides[0].hero.mana, 25, 'mana spent');
  eq(b.active, b.stacks[0].id, 'casting does not end the turn');
  let threw = false; try { B.act(b, { type: 'cast', spell: 'haste', target: b.stacks[0].id }); } catch (e) { threw = true; }
  ok(threw, 'one spell a round');
  ok(B.actions(b).spells.length === 0, 'no spells offered after casting');
});

section('battle: event list matches the hp changes (300 quick battles)', () => {
  let checked = 0;
  for (let i = 0; i < 300; i++) {
    const fa = D.FACTION_KEYS[i % 8], fb = D.FACTION_KEYS[(i * 3 + 1) % 8];
    const mk = f => D.FACTION_UNITS[f].map((k, t) => (i + t) % 3 === 0 ? null : { unit: k, count: Math.max(1, Math.round(20 / (t + 1))) });
    const heroA = i % 2 ? { atk: 2, def: 1, pow: 2, kno: 2, mana: 40, spells: D.SPELL_KEYS.slice() } : null;
    const b = B.create({ seed: i, attacker: { army: mk(fa), hero: heroA, ai: true }, defender: { army: mk(fb), ai: true } });
    const r = B.quick(b, { events: true });
    const track = {};
    b.stacks.forEach(s => { if (!s.summoned) track[s.id] = { count: s.startCount, hp: D.UNITS[s.unit].hp, u: D.UNITS[s.unit] }; });
    let bad = '';
    r.events.forEach(e => {
      if (e.type === 'summon') track[e.unit] = { count: e.count, hp: D.UNITS[e.unitKey].hp, u: D.UNITS[e.unitKey] };
      if (e.type !== 'damage' && e.type !== 'heal') return;
      const t = track[e.unit]; if (!t) { bad = 'unknown unit ' + e.unit; return; }
      const before = (t.count - 1) * t.u.hp + t.hp;
      const want = e.type === 'damage' ? Math.max(0, before - e.dmg) : before + e.amount;
      const got = e.count ? (e.count - 1) * t.u.hp + e.hp : 0;
      if (want !== got && !bad) bad = e.type + ' on ' + e.unit + ': ' + before + ' -> ' + got + ' (want ' + want + ')';
      if (e.type === 'damage' && e.killed !== t.count - e.count && !bad) bad = 'killed count';
      t.count = e.count; t.hp = e.hp;
    });
    b.stacks.forEach(s => { const t = track[s.id]; if (t && t.count !== s.count && !bad) bad = 'final count of ' + s.id; });
    ok(!bad, 'battle ' + i + ': ' + bad);
    const deaths = r.events.filter(e => e.type === 'death').length;
    eq(deaths, b.stacks.filter(s => !s.alive).length, 'battle ' + i + ': a death event per dead stack');
    const last = r.events[r.events.length - 1];
    ok(last.type === 'end' && last.winner === b.winner, 'battle ' + i + ' ends with an end event');
    ok(r.events.filter(e => e.type === 'end').length === 1, 'battle ' + i + ': one end event');
    checked++;
  }
  eq(checked, 300, 'battles checked');
});

section('battle: save mid-battle and continue identically', () => {
  const mk = () => B.create({ seed: 42, attacker: { army: [{ unit: 'knight', count: 10 }, { unit: 'duelist', count: 12 }], ai: true },
    defender: { army: [{ unit: 'ghoul', count: 12 }, { unit: 'wight', count: 6 }], ai: true } });
  const b = mk();
  for (let i = 0; i < 6 && !b.over; i++) B.aiAct(b);
  const copy = JSON.parse(JSON.stringify(b));
  const r1 = B.quick(b), r2 = B.quick(copy);
  eq(JSON.stringify(r1), JSON.stringify(r2), 'same result after a JSON round trip');
});

// ---------------------------------------------------------------- balance and AI games
if (!QUICK) section('balance sim: every pairing within 38-62% in each tier band and overall', () => {
  const S = require('./sim.js');
  const res = S.run(300), F = D.FACTION_KEYS, w = S.worst(res);
  Object.keys(res).forEach(name => {
    F.forEach((f, i) => {
      const avg = res[name][i].reduce((a, b, j) => a + (i === j ? 0 : b), 0) / (F.length - 1);
      ok(avg >= 0.44 && avg <= 0.56, f + ' ' + name + ' average win rate ' + Math.round(avg * 100) + '% within 44-56%');
      F.forEach((g, j) => { if (j > i) ok(res[name][i][j] >= 0.38 && res[name][i][j] <= 0.62, name + ': ' + f + ' vs ' + g + ' ' + Math.round(res[name][i][j] * 100) + '% within 38-62%'); });
    });
    console.log('     ' + name + ': worst pairing ' + Math.round(w.bands[name].rate * 100) + '% (' + w.bands[name].pair + ')');
  });
  F.forEach((f, i) => F.forEach((g, j) => { if (j > i) ok(w.matrix[i][j] >= 0.38 && w.matrix[i][j] <= 0.62, 'overall: ' + f + ' vs ' + g + ' ' + Math.round(w.matrix[i][j] * 100) + '% within 38-62%'); }));
  console.log('     overall: worst pairing ' + Math.round(w.overall.rate * 100) + '% (' + w.overall.pair + ')');
});

section('turn order skips the eliminated, one new day per round', () => {
  const st = R.newGame({ seed: 4, size: 'S', players: [{ faction: 'kingdom' }, { faction: 'undead' }, { faction: 'wilds' }, { faction: 'deep' }] });
  st.players[0].alive = false; st.players[1].alive = false;
  st.current = 3;
  const ev = R.endTurn(st);
  eq(ev.filter(e => e.type === 'day').length, 1, 'one new day');
  eq(st.current, 2, 'next living player');
  eq(st.day, 2, 'day 2');
});

section('AI turn steps: a battle against a human is handed to the caller', () => {
  let handed = 0;
  for (let seed = 30; seed < 34 && !handed; seed++) {
    const st = R.newGame({ seed, size: 'S', players: [{ faction: 'kingdom', human: true }, { faction: 'horde' }] });
    while (!st.over && st.day < 40 && !handed) {
      if (st.players[st.current].human) { R.endTurn(st); continue; }
      const it = AI.turnSteps(st); let n;
      while (!(n = it.next()).done) {
        if (!n.value.battle) continue;
        handed++;
        ok(st.pending, 'st.pending is set');
        const b = R.startBattle(st);
        ok(b.sides.some(sd => sd.owner === 0 && !sd.ai), 'the human side is not AI-controlled');
        // the UI would play it; here: AI for both
        b.sides.forEach(sd => { sd.ai = true; });
        B.quick(b);
        const ev = R.resolveBattle(st, b);
        ok(ev[0].type === 'battleResult' && !st.pending, 'resolved by the caller');
      }
      R.endTurn(st);
    }
  }
  ok(handed > 0, 'an AI attacked the human within 40 days');
});

if (!QUICK) section('pace: a passive human is left to learn the game (Easy and Normal, S and M)', () => {
  const P = require('./pace.js');
  let normalFalls = 0;
  ['S', 'M'].forEach(size => {
    const e = P.passiveStats(size, 'easy', 4), n = P.passiveStats(size, 'normal', 4);
    ok(e.earliest == null || e.earliest >= 36, size + ' Easy: the town does not fall before week 6 (earliest day ' + e.earliest + ')');
    ok(e.never >= 0.5, size + ' Easy: most towns never fall in 12 weeks (' + Math.round(e.never * 100) + '% never)');
    ok(n.earliest == null || n.earliest >= 22, size + ' Normal: the town does not fall before week 4 (earliest day ' + n.earliest + ')');
    ok(n.firstAttack == null || n.firstAttack >= 22, size + ' Normal: no attack on the human before week 4 (day ' + n.firstAttack + ')');
    normalFalls += n.falls;
    console.log('     ' + size + ': Easy earliest ' + e.earliest + ', ' + Math.round(e.never * 100) + '% never; Normal earliest ' + n.earliest + ', median ' + n.median + ', ' + Math.round(n.never * 100) + '% never');
  });
  ok(normalFalls >= 3, 'Normal: the rivals do come for a human who never leaves town (' + normalFalls + ' of 8 towns fell)');
});

if (!QUICK) section('AI vs AI: 4 players on M maps', () => {
  let winners = 0;
  [1, 2, 3, 4, 5, 6].forEach(seed => {
    const facs = D.FACTION_KEYS.slice((seed * 2) % 8).concat(D.FACTION_KEYS).slice(0, 4);
    const st = R.newGame({ seed, size: 'M', players: facs.map(f => ({ faction: f, human: false })) });
    const t = Date.now();
    let turns = 0;
    while (!st.over && st.day <= 140) {
      const day = st.day, cur = st.current;
      AI.playTurn(st); R.endTurn(st); turns++;
      ok(!st.pending, 'seed ' + seed + ': no battle left pending');
      ok(st.current !== cur || st.day !== day || st.over, 'seed ' + seed + ': the turn moved on');
      if (turns > 2000) { ok(false, 'seed ' + seed + ': too many turns'); break; }
    }
    ok(st.over || st.day > 140, 'seed ' + seed + ': a winner or 140 days');
    if (st.over) { winners++; ok(st.day >= 22, 'seed ' + seed + ': nobody is wiped out in the first three weeks'); }
    console.log('     seed ' + seed + ' [' + facs.join(', ') + ']: ' + (st.over ? 'won by ' + st.players[st.winner].faction + ' on day ' + st.day : 'no winner after ' + (st.day - 1) + ' days') + ' (' + (Date.now() - t) + ' ms)');
  });
  ok(winners >= 5, 'the games still end with a winner (' + winners + ' of 6 within 20 weeks)');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
