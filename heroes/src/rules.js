/* Depthcrawl Heroes - src/rules.js : the adventure-map rules (no DOM, no THREE).
   Game state, the seeded RNG, hero movement and pathfinding, objects, towns, the economy, days and weeks, heroes'
   levels, the tavern, the market, victory and defeat, save and load. See src/README.md for the API.
   The whole state is plain JSON: R.serialize / R.deserialize round-trip it exactly. */
(function (root) {
  'use strict';
  var DH = root.DH || (root.DH = {});
  if (typeof module === 'object' && module.exports && !DH.data) require('./data.js');
  if (DH.rules) { if (typeof module === 'object' && module.exports) module.exports = DH; return; }
  var D = DH.data;

  // ------------------------------------------------------------------ seeded RNG (mulberry32)
  // every random draw goes through an object's integer field .rng (the game state, a battle, the map generator)
  function rand(o) {
    var t = (o.rng = (o.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function randInt(o, lo, hi) { return lo + Math.floor(rand(o) * (hi - lo + 1)); }
  function pick(o, arr) { return arr[Math.floor(rand(o) * arr.length)]; }
  function weighted(o, arr) {
    var tot = 0, i; for (i = 0; i < arr.length; i++) tot += arr[i].weight || 1;
    var x = rand(o) * tot; for (i = 0; i < arr.length; i++) { x -= arr[i].weight || 1; if (x < 0) return arr[i]; }
    return arr[arr.length - 1];
  }
  function shuffle(o, arr) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rand(o) * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  DH.util = { rand: rand, randInt: randInt, pick: pick, weighted: weighted, shuffle: shuffle, clone: clone };

  var STATS = ['atk', 'def', 'pow', 'kno'];
  var STAT_NAMES = { atk: 'Attack', def: 'Defense', pow: 'Power', kno: 'Knowledge' };

  // ------------------------------------------------------------------ lookups
  function player(st, id) { return st.players[id]; }
  function hero(st, id) { for (var i = 0; i < st.heroes.length; i++) if (st.heroes[i].id === id) return st.heroes[i]; return null; }
  function obj(st, id) { for (var i = 0; i < st.objects.length; i++) if (st.objects[i].id === id) return st.objects[i]; return null; }
  function objAt(st, x, y) { for (var i = 0; i < st.objects.length; i++) { var o = st.objects[i]; if (o.x === x && o.y === y) return o; } return null; }
  function heroAt(st, x, y) { for (var i = 0; i < st.heroes.length; i++) { var h = st.heroes[i]; if (h.x === x && h.y === y) return h; } return null; }
  function towns(st, pid) { return st.objects.filter(function (o) { return o.type === 'town' && (pid === undefined || o.owner === pid); }); }
  function heroesOf(st, pid) { return st.heroes.filter(function (h) { return h.owner === pid; }); }
  function inBounds(st, x, y) { return x >= 0 && y >= 0 && x < st.map.w && y < st.map.h; }
  function terrainAt(st, x, y) { return st.map.terrain[y * st.map.w + x]; }
  function passable(st, x, y) { return inBounds(st, x, y) && D.TERRAIN[terrainAt(st, x, y)].pass; }
  function townOfHero(st, h) { var o = objAt(st, h.x, h.y); return o && o.type === 'town' ? o : null; }

  // ------------------------------------------------------------------ armies
  function emptyArmy() { return [null, null, null, null, null, null, null]; }
  function armyStacks(army) { return (army || []).filter(function (s) { return s && s.count > 0; }); }
  // add creatures to an army: merge with the same unit, else the first empty slot. false when there is no room.
  function addToArmy(army, unit, count) {
    var i; for (i = 0; i < army.length; i++) if (army[i] && army[i].unit === unit) { army[i].count += count; return true; }
    for (i = 0; i < army.length; i++) if (!army[i]) { army[i] = { unit: unit, count: count }; return true; }
    return false;
  }
  // a fighting-strength estimate of an army (+ its hero), for the AI and the UI's "threat" labels
  function armyStrength(army, h) {
    var hp = 0, dmg = 0;
    armyStacks(army).forEach(function (s) {
      var p = D.unitPower(s.unit); hp += s.count * p; dmg += s.count * p;
    });
    var mul = h ? (1 + 0.05 * (h.atk || 0)) * (1 + 0.05 * (h.def || 0)) * (1 + 0.04 * (h.pow || 0) * Math.min(1, (h.mana || 0) / 10)) : 1;
    return Math.sqrt(hp * dmg) * mul;
  }
  function armyValue(army) { var v = 0; armyStacks(army).forEach(function (s) { v += s.count * D.unitValue(s.unit); }); return v; }
  function heroMpMax(h) {
    var st = armyStacks(h.army); if (!st.length) return D.MP_PER_DAY;
    var mn = Math.min.apply(null, st.map(function (s) { return D.UNITS[s.unit].spd; }));
    return Math.max(1300, Math.min(2000, 1250 + 50 * mn));
  }

  // ------------------------------------------------------------------ new game
  /* the game's difficulty row (D.DIFFICULTY): Normal for a save from before difficulty existed */
  function diff(st) { return D.DIFFICULTY[st && st.difficulty] || D.DIFFICULTY.normal; }
  function hasHuman(st) { return st.players.some(function (p) { return p.human; }); }

  /* R.newGame({ seed, size:'S'|'M'|'L', difficulty:'easy'|'normal'|'hard', players: [{ faction, human, name? }] }) -> state */
  function newGame(opts) {
    if (!DH.mapgen && typeof module === 'object' && module.exports) require('./mapgen.js');
    var seed = (opts.seed == null ? Date.now() : opts.seed) >>> 0;
    var plist = opts.players && opts.players.length ? opts.players : [{ faction: 'kingdom', human: true }, { faction: 'undead', human: false }];
    var gen = DH.mapgen.generate({ seed: seed, size: opts.size || 'M', factions: plist.map(function (p) { return p.faction; }) });
    var st = {
      version: 1, seed: seed, rng: seed ^ 0x2545F491, size: opts.size || 'M', day: 1, current: 0, nextId: gen.nextId,
      difficulty: D.DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal',
      map: gen.map, objects: gen.objects, heroes: [], players: [], over: false, winner: null, pending: null, log: []
    };
    plist.forEach(function (p, i) {
      var f = D.FACTIONS[p.faction];
      st.players.push({ id: i, faction: p.faction, human: !!p.human, name: p.name || (p.human ? 'You' : f.name + ' (AI)'),
        color: f.color, res: clone(D.START_RESOURCES), alive: true, daysNoTown: 0, ai: clone(f.ai) });
    });
    // each start town: owner, buildings, first week's creatures, and a starting hero inside it
    gen.starts.forEach(function (s, i) {
      var t = obj(st, s.town);
      t.owner = i;
      D.START_BUILDINGS.forEach(function (k) { if (t.built.indexOf(k) < 0) t.built.push(k); });
      t.built.forEach(function (k) { if (D.BUILDINGS[k].dwelling) growDwelling(t, D.BUILDINGS[k].dwelling); });
      spawnHero(st, i, t.x, t.y, true);
    });
    // difficulty: the rivals' purse, and lighter guards around the human's start
    var df = diff(st);
    if (hasHuman(st)) st.players.forEach(function (p) {
      if (p.human) return;
      for (var r in p.res) p.res[r] = Math.round(p.res[r] * df.aiStart);
    });
    if (df.guardEase < 1) gen.starts.forEach(function (s, i) {
      if (!st.players[i].human) return;
      st.objects.forEach(function (o) {
        var army = o.type === 'neutral' ? o.army : o.guard;
        if (!army || Math.max(Math.abs(o.x - s.x), Math.abs(o.y - s.y)) > df.guardEaseRange) return;
        army.forEach(function (g) { if (g) g.count = Math.max(1, Math.round(g.count * df.guardEase)); });
      });
    });
    return st;
  }

  function growDwelling(t, tier) {
    var key = D.FACTIONS[t.faction].units[tier - 1];
    t.avail[key] = (t.avail[key] || 0) + D.UNITS[key].growth;
  }

  function spawnHero(st, pid, x, y, first) {
    var p = st.players[pid], f = D.FACTIONS[p.faction];
    var used = st.heroes.map(function (h) { return h.name; }).concat(st.fallen || []);
    var names = D.HERO_NAMES[p.faction].filter(function (n) { return used.indexOf(n) < 0; });
    var name = names.length ? pick(st, names) : f.name + ' Captain ' + st.nextId;
    var cs = f.classStats, u = f.units;
    var h = { id: st.nextId++, owner: pid, name: name, faction: p.faction, cls: f.heroClass, x: x, y: y,
      atk: cs[0], def: cs[1], pow: cs[2], kno: cs[3], xp: 0, level: 1, mana: cs[3] * 10, mp: 0, mpMax: 0,
      army: emptyArmy(), spells: f.startSpells.slice(), levelUps: [] };
    h.army[0] = { unit: u[0], count: randInt(st, first ? 18 : 10, first ? 26 : 16) };
    h.army[1] = { unit: u[1], count: randInt(st, first ? 5 : 3, first ? 8 : 6) };
    if (first) h.army[2] = { unit: u[0], count: randInt(st, 8, 14) };
    if (first) { h.army[0].count += h.army[2].count; h.army[2] = null; }
    h.mpMax = heroMpMax(h); h.mp = h.mpMax;
    st.heroes.push(h);
    return h;
  }

  // ------------------------------------------------------------------ movement
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function stepCost(st, h, fx, fy, tx, ty) {
    var w = st.map.w, t = D.TERRAIN[terrainAt(st, tx, ty)], c = t.cost;
    if (D.FACTIONS[h.faction] && D.FACTIONS[h.faction].terrain === terrainAt(st, tx, ty)) c = Math.min(c, D.NATIVE_COST);
    if (st.map.road[fy * w + fx] && st.map.road[ty * w + tx]) c = D.ROAD_COST;
    if (fx !== tx && fy !== ty) c = Math.round(c * D.DIAGONAL);
    return c;
  }
  // occupancy: tiles a path may end on but not pass through (objects, other heroes). The hero's own unguarded mines
  // can be walked over.
  function occupancy(st, h) {
    var occ = {}, w = st.map.w;
    st.objects.forEach(function (o) {
      if (o.type === 'mine' && o.owner === h.owner && !(o.guard && armyStacks(o.guard).length)) return;
      occ[o.y * w + o.x] = 1;
    });
    st.heroes.forEach(function (o) { if (o !== h) occ[o.y * w + o.x] = 1; });
    return occ;
  }
  // a binary heap on [priority, value]
  function Heap() { this.a = []; }
  Heap.prototype.push = function (p, v) {
    var a = this.a; a.push([p, v]); var i = a.length - 1;
    while (i > 0) { var j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; var t = a[i]; a[i] = a[j]; a[j] = t; i = j; }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; var i = 0;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break; var t = a[i]; a[i] = a[m]; a[m] = t; i = m;
      }
    }
    return top;
  };
  Object.defineProperty(Heap.prototype, 'size', { get: function () { return this.a.length; } });

  /* R.findPath(st, heroId, x, y) -> null | { steps:[{x, y, cost, total, today}], cost, today: steps doable today,
       days: days needed (1 = today) }  (A*; the start tile is not in steps; the last step may be an object/hero) */
  function findPath(st, heroId, tx, ty) {
    var h = hero(st, heroId); if (!h || !passable(st, tx, ty) || (h.x === tx && h.y === ty)) return null;
    var w = st.map.w, n = w * st.map.h, occ = occupancy(st, h), goal = ty * w + tx, start = h.y * w + h.x;
    var g = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
    var heap = new Heap(); g[start] = 0;
    function hfun(i) { var dx = Math.abs(i % w - tx), dy = Math.abs(((i / w) | 0) - ty); return D.ROAD_COST * (Math.max(dx, dy) + 0.41 * Math.min(dx, dy)); }
    heap.push(hfun(start), start);
    while (heap.size) {
      var cur = heap.pop()[1]; if (closed[cur]) continue; closed[cur] = 1;
      if (cur === goal) break;
      if (cur !== start && occ[cur]) continue;
      var cx = cur % w, cy = (cur / w) | 0;
      for (var k = 0; k < 8; k++) {
        var nx = cx + DIRS[k][0], ny = cy + DIRS[k][1];
        if (!passable(st, nx, ny)) continue;
        var ni = ny * w + nx; if (closed[ni]) continue;
        var ng = g[cur] + stepCost(st, h, cx, cy, nx, ny);
        if (ng < g[ni]) { g[ni] = ng; prev[ni] = cur; heap.push(ng + hfun(ni), ni); }
      }
    }
    if (g[goal] === Infinity) return null;
    var chain = []; for (var i = goal; i !== start; i = prev[i]) chain.unshift(i);
    return pathInfo(st, h, chain);
  }
  function pathInfo(st, h, chain) {
    var w = st.map.w, steps = [], px = h.x, py = h.y, total = 0, mp = h.mp, day = 1, today = 0;
    chain.forEach(function (i) {
      var x = i % w, y = (i / w) | 0, c = stepCost(st, h, px, py, x, y);
      if (c > mp) { day++; mp = h.mpMax; }
      mp -= c; total += c;
      steps.push({ x: x, y: y, cost: c, total: total, today: day === 1, day: day });
      if (day === 1) today++;
      px = x; py = y;
    });
    return { steps: steps, cost: total, today: today, days: day };
  }
  /* R.explore(st, heroId) -> { cost: Float64Array (movement points to reach each tile, multi-day; Infinity if never),
       prev: Int32Array } (Dijkstra; object and hero tiles are reached but not passed through) */
  function explore(st, heroId, maxCost) {
    var h = hero(st, heroId), w = st.map.w, n = w * st.map.h, occ = occupancy(st, h), start = h.y * w + h.x;
    var g = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = new Heap();
    g[start] = 0; heap.push(0, start); maxCost = maxCost || Infinity;
    while (heap.size) {
      var e = heap.pop(), cur = e[1]; if (e[0] > g[cur]) continue;
      if (cur !== start && occ[cur]) continue;
      var cx = cur % w, cy = (cur / w) | 0;
      for (var k = 0; k < 8; k++) {
        var nx = cx + DIRS[k][0], ny = cy + DIRS[k][1];
        if (!passable(st, nx, ny)) continue;
        var ni = ny * w + nx, ng = g[cur] + stepCost(st, h, cx, cy, nx, ny);
        if (ng < g[ni] && ng <= maxCost) { g[ni] = ng; prev[ni] = cur; heap.push(ng, ni); }
      }
    }
    return { cost: g, prev: prev, w: w, start: start };
  }
  // the path (tile indices) to tile i out of an explore() result
  function chainTo(ex, i) { var c = []; while (i !== ex.start && i >= 0) { c.unshift(i); i = ex.prev[i]; } return i === ex.start ? c : null; }
  /* tiles reachable today: [{x, y, cost}] (for the UI's move highlight) */
  function reachableToday(st, heroId) {
    var h = hero(st, heroId), ex = explore(st, heroId, h.mp), out = [];
    for (var i = 0; i < ex.cost.length; i++) if (ex.cost[i] < Infinity && i !== ex.start) out.push({ x: i % ex.w, y: (i / ex.w) | 0, cost: ex.cost[i] });
    return out;
  }

  /* R.moveHero(st, heroId, x, y) -> { events, battle: pending-battle info | null, path }
     Walks the path as far as today's movement points allow. The last tile may hold something: a pile or chest is
     picked up, a mine flagged, an own town entered, an own hero met; a guard, a neutral stack, an enemy hero or an
     enemy town starts a battle: the hero stops next to it and st.pending is set (then R.startBattle /
     R.resolveBattle, or R.quickBattle). Events: {type:'move', hero, path:[{x,y}]}, then 'pickup' | 'flag' |
     'visit' | 'meet' | 'capture' | 'battle'. */
  function moveHero(st, heroId, tx, ty, pathOverride) {
    var h = hero(st, heroId), ev = [];
    if (!h || h.owner !== st.current || st.over) return { events: ev, battle: null, error: 'not your hero' };
    if (st.pending) return { events: ev, battle: st.pending, error: 'a battle is pending' };
    var p = pathOverride || findPath(st, heroId, tx, ty);
    if (!p || !p.steps.length) return { events: ev, battle: null, error: 'no path' };
    var walked = [], last = p.steps[p.steps.length - 1];
    for (var i = 0; i < p.steps.length; i++) {
      var s = p.steps[i], isLast = i === p.steps.length - 1;
      var c = stepCost(st, h, h.x, h.y, s.x, s.y);
      if (c > h.mp) break;
      if (isLast && (objAt(st, s.x, s.y) || heroAt(st, s.x, s.y)) && !ownMine(st, h, s.x, s.y)) {
        if (walked.length) ev.push({ type: 'move', hero: h.id, path: walked.slice() });
        walked = [];
        var r = interact(st, h, s.x, s.y, c, ev);
        return { events: ev, battle: r, path: p, arrived: h.x === s.x && h.y === s.y };
      }
      h.mp -= c; h.x = s.x; h.y = s.y; walked.push({ x: s.x, y: s.y });
    }
    if (walked.length) ev.push({ type: 'move', hero: h.id, path: walked });
    return { events: ev, battle: null, path: p, arrived: h.x === last.x && h.y === last.y };
  }

  function ownMine(st, h, x, y) { var o = objAt(st, x, y); return !!o && o.type === 'mine' && o.owner === h.owner && !(o.guard && armyStacks(o.guard).length) && !heroAt(st, x, y); }
  function enterTile(st, h, x, y, c, ev) {
    h.mp = Math.max(0, h.mp - c); h.x = x; h.y = y;
    ev.push({ type: 'move', hero: h.id, path: [{ x: x, y: y }] });
  }

  function interact(st, h, x, y, c, ev) {
    var o = objAt(st, x, y), other = heroAt(st, x, y);
    var pend = function (kind, extra) {
      h.mp = Math.max(0, h.mp - c);
      st.pending = { kind: kind, hero: h.id, x: x, y: y, obj: o ? o.id : null, target: other ? other.id : null };
      if (extra) for (var k in extra) st.pending[k] = extra[k];
      ev.push({ type: 'battle', hero: h.id, kind: kind, x: x, y: y, obj: st.pending.obj, target: st.pending.target });
      return st.pending;
    };
    if (o && o.type === 'town') {
      if (o.owner === h.owner) {
        if (other && other !== h) { ev.push({ type: 'meet', hero: h.id, other: other.id }); return null; }
        enterTile(st, h, x, y, c, ev); visitTown(st, h, o, ev); return null;
      }
      if (other || townDefenders(st, o).army.length) return pend('town');
      enterTile(st, h, x, y, c, ev); captureTown(st, h, o, ev); return null;
    }
    if (other) {
      if (other.owner === h.owner) { ev.push({ type: 'meet', hero: h.id, other: other.id }); return null; }
      return pend('hero');
    }
    if (!o) return null;
    if (o.type === 'neutral') return pend('neutral');
    if (o.guard && armyStacks(o.guard).length) return pend('guard');
    enterTile(st, h, x, y, c, ev);
    takeObject(st, h, o, ev);
    return null;
  }

  function takeObject(st, h, o, ev) {
    var p = st.players[h.owner];
    if (o.type === 'pile') {
      p.res[o.res] += o.amount; removeObj(st, o);
      ev.push({ type: 'pickup', hero: h.id, res: o.res, amount: o.amount, obj: o.id });
    } else if (o.type === 'chest') {
      if (o.xp) { ev.push({ type: 'pickup', hero: h.id, xp: o.xp, obj: o.id }); gainXp(st, h, o.xp, ev); }
      else { p.res.gold += o.gold; ev.push({ type: 'pickup', hero: h.id, res: 'gold', amount: o.gold, obj: o.id }); }
      removeObj(st, o);
    } else if (o.type === 'mine') {
      if (o.owner !== h.owner) { o.owner = h.owner; ev.push({ type: 'flag', hero: h.id, obj: o.id, res: o.res, owner: h.owner }); }
    }
  }
  function removeObj(st, o) { var i = st.objects.indexOf(o); if (i >= 0) st.objects.splice(i, 1); }

  function visitTown(st, h, t, ev) {
    var lvl = guildLevel(t), learned = [];
    if (lvl > 0) {
      D.SPELL_KEYS.forEach(function (k) {
        if (D.SPELLS[k].level <= lvl && h.spells.indexOf(k) < 0) { h.spells.push(k); learned.push(k); }
      });
      h.mana = Math.max(h.mana, h.kno * 10);
    }
    ev.push({ type: 'visit', hero: h.id, town: t.id, learned: learned });
  }
  /* the townsfolk: every town is also defended by a guard of its tier 1 and 2 creatures (two weeks' growth of
     tier 1, one of tier 2; twice that behind walls). It costs nothing, never leaves the town, is whole again at
     every attack, and fights beside the garrison and a visiting hero in the army places they leave free. */
  function townGuard(t) {
    var army = emptyArmy(), u = D.FACTIONS[t.faction].units, k = t.built.indexOf('walls') >= 0 ? 2 : 1;
    D.TOWN_GUARD.forEach(function (g, i) { var n = Math.round(D.UNITS[u[g.tier - 1]].growth * g.weeks * k); if (n > 0) army[i] = { unit: u[g.tier - 1], count: n }; });
    return army;
  }
  /* R.townDefenders(st, town) -> { army: [stacks, 7 at most], hero }: who fights when the town is attacked - the
     visiting hero's stacks, then the garrison's, then the townsfolk guard in the places left */
  function townDefenders(st, t) {
    var h = heroAt(st, t.x, t.y), army = (h ? armyStacks(h.army) : []).concat(armyStacks(t.garrison));
    army = army.concat(armyStacks(townGuard(t))).slice(0, 7);
    return { army: army, hero: h };
  }
  function guildLevel(t) { var l = 0; t.built.forEach(function (k) { var g = D.BUILDINGS[k].guild; if (g > l) l = g; }); return l; }

  function captureTown(st, h, t, ev) {
    var old = t.owner; t.owner = h.owner; t.garrison = emptyArmy();
    ev.push({ type: 'capture', hero: h.id, town: t.id, from: old, owner: h.owner });
    st.players[h.owner].daysNoTown = 0;
    checkPlayers(st, ev);
  }

  // ------------------------------------------------------------------ battles from the map
  /* R.startBattle(st, opts) -> battle (DH.battle) for st.pending. opts.seed overrides the seed (drawn from the
     state's RNG by default); opts.ai:true makes every side AI-controlled (quick combat). The hero who walked in is
     the attacker (side 0). */
  function startBattle(st, opts) {
    opts = opts || {};
    var pd = st.pending; if (!pd) return null;
    var h = hero(st, pd.hero), o = pd.obj != null ? obj(st, pd.obj) : null, t = pd.target != null ? hero(st, pd.target) : null;
    var att = { army: h.army, hero: h, owner: h.owner, ai: opts.ai || !st.players[h.owner].human, name: h.name };
    var def, map = null;
    if (pd.kind === 'neutral') def = { army: o.army, hero: null, owner: null, ai: true, name: 'Neutral' };
    else if (pd.kind === 'guard') def = { army: o.guard, hero: null, owner: null, ai: true, name: 'Guards' };
    else if (pd.kind === 'hero') def = { army: t.army, hero: t, owner: t.owner, ai: opts.ai || !st.players[t.owner].human, name: t.name };
    else if (pd.kind === 'town') {
      // the visiting hero's stacks first, then the garrison's into the free places (7 at most)
      var army = [], origin = [];
      if (t) t.army.forEach(function (s, i) { if (s) { army.push(s); origin.push({ hero: t.id, slot: i }); } });
      o.garrison.forEach(function (s, i) { if (s && army.length < 7) { army.push(s); origin.push({ town: o.id, slot: i }); } });
      townGuard(o).forEach(function (s) { if (s && army.length < 7) { army.push(s); origin.push({ guard: true }); } });
      map = origin;
      def = { army: army, hero: t, owner: o.owner, ai: opts.ai || o.owner == null || !st.players[o.owner].human, name: t ? t.name : o.name };
    }
    var seed = opts.seed != null ? opts.seed : randInt(st, 0, 0x7fffffff);
    var b = DH.battle.create({ attacker: att, defender: def, seed: seed });
    pd.origin = map;
    b.map = { kind: pd.kind, terrain: terrainAt(st, pd.x, pd.y) };
    return b;
  }

  function applySurvivors(army, survivors) {
    var out = emptyArmy();
    survivors.forEach(function (s) { if (s.slot >= 0 && s.slot < 7) out[s.slot] = { unit: s.unit, count: s.count }; });
    for (var i = 0; i < 7; i++) army[i] = out[i];
  }

  /* R.resolveBattle(st, battle) -> events. Applies a finished battle to the map: survivors, xp, mana, the loser's
     hero removed, the guard/neutral removed, the town captured, the pile/chest taken or the mine flagged. */
  function resolveBattle(st, b) {
    var pd = st.pending, ev = [];
    if (!pd || !b.over) return ev;
    var r = DH.battle.result(b), h = hero(st, pd.hero), o = pd.obj != null ? obj(st, pd.obj) : null;
    var t = pd.target != null ? hero(st, pd.target) : null;
    st.pending = null;
    ev.push({ type: 'battleResult', winner: r.winner, kind: pd.kind, hero: h.id, result: r });
    // attacker side
    applySurvivors(h.army, r.sides[0].survivors); h.mana = r.sides[0].mana;
    // defender side
    if (pd.kind === 'neutral') { var na = []; r.sides[1].survivors.forEach(function (s) { na[s.slot] = { unit: s.unit, count: s.count }; }); for (var i = 0; i < o.army.length; i++) o.army[i] = na[i] || null; }
    else if (pd.kind === 'guard') { var ga = []; r.sides[1].survivors.forEach(function (s) { ga[s.slot] = { unit: s.unit, count: s.count }; }); for (var j = 0; j < o.guard.length; j++) o.guard[j] = ga[j] || null; }
    else if (pd.kind === 'hero') { applySurvivors(t.army, r.sides[1].survivors); t.mana = r.sides[1].mana; }
    else if (pd.kind === 'town') {
      if (t) { t.army = emptyArmy(); t.mana = r.sides[1].mana; }
      var gar = o.garrison.map(function (s, i) { return pd.origin.some(function (q) { return q.town != null && q.slot === i; }) ? null : s; });
      o.garrison = gar;
      r.sides[1].survivors.forEach(function (s) {
        var q = pd.origin[s.slot]; if (!q) return;
        if (q.hero != null && t) t.army[q.slot] = { unit: s.unit, count: s.count };
        else if (q.town != null) o.garrison[q.slot] = { unit: s.unit, count: s.count };
      });
    }
    if (r.winner === 0) {
      gainXp(st, h, r.sides[0].xp, ev);
      if (t && pd.kind !== 'town') killHero(st, t, ev);
      if (pd.kind === 'neutral') { removeObj(st, o); enterTile(st, h, pd.x, pd.y, 0, ev); }
      else if (pd.kind === 'guard') { o.guard = null; enterTile(st, h, pd.x, pd.y, 0, ev); takeObject(st, h, o, ev); }
      else if (pd.kind === 'hero') { /* the winner stays where it stood */ }
      else if (pd.kind === 'town') { if (t) killHero(st, t, ev); enterTile(st, h, pd.x, pd.y, 0, ev); captureTown(st, h, o, ev); }
    } else {
      if (t) gainXp(st, t, r.sides[1].xp, ev);
      killHero(st, h, ev);
    }
    checkPlayers(st, ev);
    return ev;
  }

  /* resolve st.pending with the AI on both sides (quick combat) -> events */
  function quickBattle(st) {
    var b = startBattle(st, { ai: true }); if (!b) return [];
    DH.battle.quick(b);
    return resolveBattle(st, b);
  }

  function killHero(st, h, ev) {
    var i = st.heroes.indexOf(h); if (i < 0) return;
    st.heroes.splice(i, 1);
    (st.fallen = st.fallen || []).push(h.name);
    ev.push({ type: 'heroDefeated', hero: h.id, owner: h.owner, name: h.name });
  }

  // ------------------------------------------------------------------ heroes: xp and levels
  function xpForLevel(l) { return l < D.XP_TABLE.length ? D.XP_TABLE[l] : D.XP_TABLE[D.XP_TABLE.length - 1] + 5000 * (l - D.XP_TABLE.length + 1); }
  function gainXp(st, h, xp, ev) {
    if (!xp) return;
    h.xp += Math.round(xp);
    ev.push({ type: 'xp', hero: h.id, amount: Math.round(xp), total: h.xp });
    while (h.xp >= xpForLevel(h.level + 1 + h.levelUps.length)) {
      var w = D.FACTIONS[h.faction].levelWeights.map(function (x, i) { return { stat: STATS[i], weight: x }; });
      var a = weighted(st, w).stat, rest = w.filter(function (q) { return q.stat !== a; }), b = weighted(st, rest).stat;
      h.levelUps.push({ level: h.level + 1 + h.levelUps.length, choices: [a, b] });
      ev.push({ type: 'levelUp', hero: h.id, level: h.level + h.levelUps.length, choices: [a, b] });
    }
  }
  /* R.chooseLevel(st, heroId, 0|1) -> true: applies the oldest pending level-up with the chosen stat */
  function chooseLevel(st, heroId, choice) {
    var h = hero(st, heroId); if (!h || !h.levelUps.length) return false;
    var lu = h.levelUps.shift(), stat = lu.choices[choice ? 1 : 0];
    h[stat] += 1; h.level = lu.level;
    if (stat === 'kno') h.mana += 10;
    return true;
  }

  // ------------------------------------------------------------------ towns
  function canAfford(res, cost) { for (var r in cost) if ((res[r] || 0) < cost[r]) return false; return true; }
  function pay(res, cost) { for (var r in cost) res[r] -= cost[r]; }
  /* R.canBuild(st, townId, key) -> { ok, reason } */
  function canBuild(st, townId, key) {
    var t = obj(st, townId), b = D.BUILDINGS[key];
    if (!t || t.type !== 'town') return { ok: false, reason: 'no such town' };
    if (!b) return { ok: false, reason: 'no such building' };
    if (t.owner !== st.current) return { ok: false, reason: 'not your town' };
    if (t.built.indexOf(key) >= 0) return { ok: false, reason: 'already built' };
    if (t.builtToday) return { ok: false, reason: 'already built today' };
    for (var i = 0; i < b.needs.length; i++) if (t.built.indexOf(b.needs[i]) < 0) return { ok: false, reason: 'needs ' + D.buildingName(t.faction, b.needs[i]), needs: b.needs[i] };
    if (!canAfford(st.players[t.owner].res, b.cost)) return { ok: false, reason: 'not enough resources' };
    return { ok: true };
  }
  function build(st, townId, key) {
    var c = canBuild(st, townId, key); if (!c.ok) return c;
    var t = obj(st, townId), b = D.BUILDINGS[key];
    pay(st.players[t.owner].res, b.cost);
    t.built.push(key); t.builtToday = true;
    if (b.dwelling) growDwelling(t, b.dwelling);
    return { ok: true, events: [{ type: 'build', town: t.id, building: key }] };
  }
  /* creatures a town can recruit now: [{unit, tier, avail, cost, max (affordable)}] */
  function recruitable(st, townId) {
    var t = obj(st, townId), res = st.players[t.owner] ? st.players[t.owner].res : null, out = [];
    D.FACTIONS[t.faction].units.forEach(function (k, i) {
      if (t.built.indexOf('dw' + (i + 1)) < 0) return;
      var u = D.UNITS[k], max = t.avail[k] || 0;
      if (res) for (var r in u.cost) if (u.cost[r] > 0) max = Math.min(max, Math.floor((res[r] || 0) / u.cost[r]));
      out.push({ unit: k, tier: i + 1, avail: t.avail[k] || 0, cost: u.cost, max: Math.max(0, max) });
    });
    return out;
  }
  /* R.recruit(st, townId, unitKey, count) -> { ok, reason? }: into the garrison, or the visiting hero if the
     garrison has no room */
  function recruit(st, townId, unitKey, count) {
    var t = obj(st, townId); count = Math.floor(count);
    if (!t || t.owner !== st.current) return { ok: false, reason: 'not your town' };
    var row = recruitable(st, townId).filter(function (r) { return r.unit === unitKey; })[0];
    if (!row) return { ok: false, reason: 'no dwelling for it' };
    if (count <= 0 || count > row.max) return { ok: false, reason: 'not available or not affordable' };
    var u = D.UNITS[unitKey], cost = {};
    for (var r in u.cost) cost[r] = u.cost[r] * count;
    var vis = heroAt(st, t.x, t.y);
    if (!addToArmy(t.garrison, unitKey, count) && !(vis && addToArmy(vis.army, unitKey, count))) return { ok: false, reason: 'no free army slot' };
    pay(st.players[t.owner].res, cost);
    t.avail[unitKey] -= count;
    if (vis) vis.mpMax = heroMpMax(vis);
    return { ok: true };
  }
  /* R.moveTroops(st, from, fromSlot, to, toSlot, count) -> { ok }. from/to: {hero:id} | {town:id}. Moves `count`
     creatures (all by default) onto toSlot: merges with the same unit, swaps whole stacks otherwise. The two must be
     together: a hero in the town, or two heroes next to each other. An army keeps at least one stack. */
  function armyRef(st, ref) { if (ref.hero != null) { var h = hero(st, ref.hero); return h && { army: h.army, owner: h.owner, x: h.x, y: h.y, hero: h }; } var t = obj(st, ref.town); return t && { army: t.garrison, owner: t.owner, x: t.x, y: t.y, town: t }; }
  function moveTroops(st, from, fromSlot, to, toSlot, count) {
    var a = armyRef(st, from), b = armyRef(st, to);
    if (!a || !b || a.owner !== st.current || b.owner !== st.current) return { ok: false, reason: 'not yours' };
    if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 1) return { ok: false, reason: 'not together' };
    var s = a.army[fromSlot]; if (!s) return { ok: false, reason: 'empty slot' };
    count = count == null ? s.count : Math.min(s.count, Math.floor(count));
    if (count <= 0) return { ok: false, reason: 'nothing to move' };
    var dst = b.army[toSlot];
    var leftA = armyStacks(a.army).length - (count === s.count ? 1 : 0);
    if (a.hero && a.army !== b.army && leftA <= 0 && !(dst && dst.unit !== s.unit)) return { ok: false, reason: 'a hero needs at least one stack' };
    if (dst && dst.unit !== s.unit) {
      if (count !== s.count) return { ok: false, reason: 'slot taken' };
      a.army[fromSlot] = dst; b.army[toSlot] = s;
    } else {
      if (dst) dst.count += count; else b.army[toSlot] = { unit: s.unit, count: count };
      s.count -= count; if (!s.count) a.army[fromSlot] = null;
    }
    [a, b].forEach(function (x) { if (x.hero) x.hero.mpMax = heroMpMax(x.hero); });
    return { ok: true };
  }
  /* R.hireHero(st, townId) -> { ok, hero }: needs a tavern, HERO_COST gold, an empty town square */
  function hireHero(st, townId) {
    var t = obj(st, townId), p = st.players[st.current];
    if (!t || t.owner !== st.current) return { ok: false, reason: 'not your town' };
    if (t.built.indexOf('tavern') < 0) return { ok: false, reason: 'needs a tavern' };
    if (heroAt(st, t.x, t.y)) return { ok: false, reason: 'a hero is already in the town' };
    if (heroesOf(st, p.id).length >= D.MAX_HEROES) return { ok: false, reason: 'too many heroes' };
    if (p.res.gold < D.HERO_COST) return { ok: false, reason: 'not enough gold' };
    p.res.gold -= D.HERO_COST;
    var h = spawnHero(st, p.id, t.x, t.y, false);
    return { ok: true, hero: h, events: [{ type: 'hire', hero: h.id, town: t.id }] };
  }

  // ------------------------------------------------------------------ market
  function hasMarket(st, pid) { return towns(st, pid).some(function (t) { return t.built.indexOf('market') >= 0; }); }
  /* R.tradeQuote(give, get, amount) -> what `amount` of `give` buys of `get` (fixed bad rates) */
  function tradeQuote(give, get, amount) {
    if (give === get) return 0;
    if (give === 'gold') return Math.floor(amount / D.MARKET.buy[get]);
    if (get === 'gold') return amount * D.MARKET.sell[give];
    return Math.floor(amount * D.MARKET.sell[give] / D.MARKET.buy[get]);
  }
  function trade(st, give, get, amount) {
    var p = st.players[st.current]; amount = Math.floor(amount);
    if (!hasMarket(st, p.id)) return { ok: false, reason: 'needs a market' };
    if (amount <= 0 || p.res[give] < amount) return { ok: false, reason: 'not enough ' + give };
    var got = tradeQuote(give, get, amount); if (got <= 0) return { ok: false, reason: 'too little to trade' };
    p.res[give] -= amount; p.res[get] += got;
    return { ok: true, got: got };
  }

  // ------------------------------------------------------------------ economy and days
  function townIncome(t) { var g = D.BASE_TOWN_INCOME; t.built.forEach(function (k) { g += D.BUILDINGS[k].income || 0; }); return g; }
  /* R.income(st, pid) -> {gold, wood, ore, crystal} earned each day */
  function income(st, pid) {
    var inc = { gold: 0, wood: 0, ore: 0, crystal: 0 };
    towns(st, pid).forEach(function (t) { inc.gold += townIncome(t); });
    st.objects.forEach(function (o) { if (o.type === 'mine' && o.owner === pid) inc[D.MINES[o.res].res] += D.MINES[o.res].daily; });
    // difficulty: a rival's gold income is scaled when it plays against a human
    var p = st.players[pid];
    if (p && !p.human && hasHuman(st)) inc.gold = Math.round(inc.gold * diff(st).aiIncome);
    return inc;
  }

  /* R.endTurn(st) -> events: the current player ends the turn; the next living player starts (a new day after the
     last one: income, movement, mana, and on day 8, 15, ... the weekly growth) */
  function endTurn(st) {
    var ev = [{ type: 'turnEnd', player: st.current }];
    if (st.over) return ev;
    var n = st.players.length, cur = st.current, wrapped = false;
    for (var k = 1; k <= n; k++) {
      var nx = (cur + k) % n;
      if (nx <= cur && !wrapped) { wrapped = true; newDay(st, ev); if (st.over) return ev; }
      if (st.players[nx].alive) { st.current = nx; break; }
    }
    ev.push({ type: 'turnStart', player: st.current, day: st.day });
    return ev;
  }
  function newDay(st, ev) {
    st.day++;
    var week = (st.day - 1) % 7 === 0;
    ev.push({ type: 'day', day: st.day, week: Math.floor((st.day - 1) / 7) + 1, newWeek: week });
    st.players.forEach(function (p) {
      if (!p.alive) return;
      var inc = income(st, p.id); for (var r in inc) p.res[r] += inc[r];
      if (!towns(st, p.id).length) p.daysNoTown++; else p.daysNoTown = 0;
    });
    st.heroes.forEach(function (h) {
      h.mpMax = heroMpMax(h); h.mp = h.mpMax;
      var t = townOfHero(st, h), max = h.kno * 10;
      if (t && t.owner === h.owner && guildLevel(t) > 0) h.mana = Math.max(h.mana, max);
      else if (h.mana < max) h.mana = Math.min(max, h.mana + 1 + Math.floor(h.kno / 2));
    });
    st.objects.forEach(function (o) {
      if (o.type !== 'town') return;
      o.builtToday = false;
      if (week) o.built.forEach(function (k) { if (D.BUILDINGS[k].dwelling) growDwelling(o, D.BUILDINGS[k].dwelling); });
    });
    // a player who still holds a town but has lost every hero is not left helpless: a captain answers the call at
    // dawn, free of charge, in the first town with an empty square
    st.players.forEach(function (p) {
      if (!p.alive || heroesOf(st, p.id).length) return;
      var t = towns(st, p.id).filter(function (o) { return !heroAt(st, o.x, o.y); })[0];
      if (!t) return;
      var h = spawnHero(st, p.id, t.x, t.y, false);
      ev.push({ type: 'hire', hero: h.id, town: t.id, free: true });
    });
    checkPlayers(st, ev);
  }

  // ------------------------------------------------------------------ victory and defeat
  function checkPlayers(st, ev) {
    st.players.forEach(function (p) {
      if (!p.alive) return;
      var nt = towns(st, p.id).length, nh = heroesOf(st, p.id).length;
      if ((nt === 0 && nh === 0) || (nt === 0 && p.daysNoTown >= D.DAYS_WITHOUT_TOWN)) {
        p.alive = false;
        st.heroes = st.heroes.filter(function (h) { return h.owner !== p.id; });
        st.objects.forEach(function (o) { if (o.type === 'mine' && o.owner === p.id) o.owner = null; });
        ev && ev.push({ type: 'eliminated', player: p.id });
      }
    });
    var alive = st.players.filter(function (p) { return p.alive; });
    if (alive.length <= 1 && !st.over) {
      st.over = true; st.winner = alive.length ? alive[0].id : null;
      ev && ev.push({ type: 'gameOver', winner: st.winner });
    }
    if (!st.over && !st.players[st.current].alive && ev) {
      // the current player was knocked out during its own turn: pass on
    }
  }

  // ------------------------------------------------------------------ save and load
  function serialize(st) { return JSON.stringify(st); }
  function deserialize(json) {
    var st = typeof json === 'string' ? JSON.parse(json) : clone(json);
    if (!st || st.version !== 1 || !st.map || !st.players) throw new Error('not a Depthcrawl Heroes save');
    if (!D.DIFFICULTY[st.difficulty]) st.difficulty = 'normal';   // saves from before difficulty levels
    return st;
  }

  DH.rules = {
    STATS: STATS, STAT_NAMES: STAT_NAMES,
    newGame: newGame, player: player, hero: hero, obj: obj, objAt: objAt, heroAt: heroAt, towns: towns,
    heroesOf: heroesOf, terrainAt: terrainAt, passable: passable, townOfHero: townOfHero,
    emptyArmy: emptyArmy, armyStacks: armyStacks, addToArmy: addToArmy, armyStrength: armyStrength, armyValue: armyValue,
    heroMpMax: heroMpMax, stepCost: stepCost, findPath: findPath, explore: explore, chainTo: chainTo, pathInfo: pathInfo,
    reachableToday: reachableToday, moveHero: moveHero, startBattle: startBattle, resolveBattle: resolveBattle,
    quickBattle: quickBattle, gainXp: gainXp, xpForLevel: xpForLevel, chooseLevel: chooseLevel, guildLevel: guildLevel,
    canAfford: canAfford, canBuild: canBuild, build: build, recruitable: recruitable, recruit: recruit,
    moveTroops: moveTroops, hireHero: hireHero, hasMarket: hasMarket, tradeQuote: tradeQuote, trade: trade,
    townIncome: townIncome, income: income, townGuard: townGuard, townDefenders: townDefenders, diff: diff,
    hasHuman: hasHuman, endTurn: endTurn, checkPlayers: checkPlayers,
    serialize: serialize, deserialize: deserialize, spawnHero: spawnHero
  };
  if (typeof module === 'object' && module.exports) module.exports = DH;
})(typeof window !== 'undefined' ? window : globalThis);
