/* ==========================================================================
 * DEPTHCRAWL AFK - rules.js  (the game rules; no DOM, no THREE, no clock,
 * no Math.random)
 * ==========================================================================
 * Classic script: sets window.AFK in the browser (after data.js) and
 * module.exports under Node. Deterministic: time enters only as `dt`, and every
 * random number comes from a mulberry32 generator whose state is in the save.
 *
 * ---- API -------------------------------------------------------------------
 *   AFK.newGame({name, people, cls, seed})  -> state (plain JSON)
 *   AFK.step(state, dt)                     -> [event]   advance the game dt s
 *   AFK.view(state)                         -> what is happening now (for UI)
 *   AFK.heroStats(state)                    -> derived stats
 *   AFK.offline(state, seconds)             -> summary   catch-up (cap 12 h)
 *   AFK.serialize(state) -> string    AFK.deserialize(str) -> state (throws on garbage)
 *   Guide:  guideView(state) -> {step, total, done, hidden, goal, have, need}; guideHide(state, hide);
 *           goals (D.GUIDE) are checked at the end of step() and offline(): event {type:'guide', id, reward}
 *   Tasks:  setTask(state, task) / queueTask(state, task) / cancelTask(state, i) / clearTasks(state)
 *           task = {type:'fight', zone, foeLvl?, elite?:'auto'|'never'|'only', count?}
 *                | {type:'gather', node, count?} | {type:'craft', recipe, count?}
 *           count null/undefined = until stopped. Returns {ok, why}.
 *   Gear:   equip(state, itemId) / unequip(state, slot) / sellItem(state, itemId) /
 *           sellMat(state, key, n) / salvage(state, itemId) / equipBest(state) /
 *           usable(state, item) / itemStats(item) / itemValue(state, item) / itemScore(item)
 *   Formulas (pure): xpToNext(L), foeXp(F, elite), gapScale(L, F), hitChance(aL, dL, acc, eva),
 *           armourReduction(A, attackerLvl), foeStats(foe, elite), actionTime(state, trade, reqLvl)
 *   See CLAUDE.md "Rules API" for the event list.
 * ========================================================================== */
(function () {
  'use strict';
  var D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : window.AFK_DATA;
  var C = D.CONST;
  var EPS = 1e-9;

  // ---- RNG (mulberry32 on state.rng) ---------------------------------------------
  function rand(S) {
    var a = (S.rng = (S.rng + 0x6D2B79F5) >>> 0);
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rRange(S, a, b) { return a + (b - a) * rand(S); }
  function rInt(S, a, b) { return a + Math.floor(rand(S) * (b - a + 1)); }
  function rPick(S, arr) { return arr[Math.floor(rand(S) * arr.length)]; }
  function rWeighted(S, w) {
    var tot = 0, i;
    for (i = 0; i < w.length; i++) tot += w[i];
    var x = rand(S) * tot;
    for (i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; }
    return w.length - 1;
  }
  // stochastic rounding: 2.3 -> 2 (70%) or 3 (30%)
  function sRound(S, x) { var f = Math.floor(x); return f + (rand(S) < x - f ? 1 : 0); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function hashSeed(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return seed >>> 0;
    var s = String(seed == null ? 'depthcrawl' : seed), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---- Formulas -------------------------------------------------------------------
  function xpToNext(L) {
    if (L >= C.maxLevel) return Infinity;
    return Math.round(C.xpA * Math.pow(L, C.xpP)) + C.xpB;
  }
  function foeXp(F, elite) { return (C.foeXpBase + C.foeXpPerLvl * F) * (elite ? C.eliteXp : 1); }
  function gapScale(L, F) {
    if (L <= F + C.gapFree) return 1;
    return clamp(1 - C.gapStep * (L - F - C.gapFree), C.gapMin, C.gapMax);
  }
  function hitChance(aL, dL, acc, eva) {
    return clamp(C.baseHit + C.hitPerLvl * (aL - dL) + (acc || 0) - (eva || 0), C.hitMin, C.hitMax);
  }
  function armourReduction(A, attackerLvl) {
    if (A <= 0) return 0;
    return Math.min(C.armCap, A / (A + C.armK + C.armPerLvl * attackerLvl));
  }
  function foeStats(foe, elite) {
    var F = foe.lvl;
    var ivl = D.foeInterval(foe.sizeK || 1);
    var dscale = ivl / C.foeRefInterval * C.foeDmgMult * (elite ? C.eliteDmg : 1);
    var hp = Math.round((C.foeHpBase + C.foeHpLin * F + C.foeHpSq * F * F) * (elite ? C.eliteHp : 1));
    return {
      lvl: F, hp: hp, maxHp: hp, interval: ivl,
      dmin: (C.foeDminBase + C.foeDminLvl * F) * dscale,
      dmax: (C.foeDmaxBase + C.foeDmaxLvl * F) * dscale,
      armour: C.foeArmPerLvl * F
    };
  }

  // ---- Lookups ----------------------------------------------------------------------
  function zoneById(id) {
    for (var i = 0; i < D.ZONES.length; i++) if (D.ZONES[i].id === id) return D.ZONES[i];
    return null;
  }
  function zoneForLevel(L) {
    for (var i = 0; i < D.ZONES.length; i++) if (L <= D.ZONES[i].max) return D.ZONES[i];
    return D.ZONES[D.ZONES.length - 1];
  }

  // ---- Items --------------------------------------------------------------------------
  function itemName(base, tier) { return D.BASES[base].fmt.replace('%', D.TIERS[tier - 1].ore); }
  function makeItem(S, base, tier, rar) {
    var B = D.BASES[base];
    var it = { id: S.nextId++, base: base, slot: B.slot, tier: tier, rar: rar, name: itemName(base, tier), aff: [] };
    var n = D.RARITIES[rar].affixes;
    var pool = D.AFFIX_IDS.slice();
    for (var i = 0; i < n && pool.length; i++) {
      var k = Math.floor(rand(S) * pool.length);
      var id = pool.splice(k, 1)[0];
      var A = D.AFFIXES[id];
      var v = rRange(S, A.lo, A.hi) * A.scale[tier - 1];
      it.aff.push([id, Math.round(v * 1000) / 1000]);
    }
    return it;
  }
  function itemStats(it) {
    var G = D.GEAR, t = it.tier, m = D.RARITIES[it.rar].mult, B = D.BASES[it.base];
    var s = { dmin: 0, dmax: 0, interval: 0, armour: 0, block: 0, mana: 0, power: 0, hp: 0,
      crit: 0, haste: 0, accuracy: 0, evasion: 0 };
    if (B.slot === 'weapon') {
      var avg = G.wDps[t - 1] * B.interval * m;
      s.dmin = avg * (1 - G.wSpread); s.dmax = avg * (1 + G.wSpread); s.interval = B.interval;
    } else if (it.base === 'dirk') {
      var a2 = G.wDps[t - 1] * C.offInterval * G.dirkShare * m;
      s.dmin = a2 * (1 - G.wSpread); s.dmax = a2 * (1 + G.wSpread); s.interval = C.offInterval;
    } else if (it.base === 'shield') {
      s.armour = G.armour[t - 1] * G.armShare.offhand * m; s.block = G.shieldBlock;
    } else if (it.base === 'censer') {
      s.mana = G.censerMana[t - 1] * m; s.power = G.censerPow[t - 1] * m;
    } else if (it.base === 'quiver') {
      s.accuracy = G.quiverAcc; s.power = G.quiverPow[t - 1] * m;
    } else {
      s.armour = G.armour[t - 1] * G.armShare[B.slot] * m;
    }
    for (var i = 0; i < it.aff.length; i++) s[it.aff[i][0]] += it.aff[i][1];
    return s;
  }
  function itemScore(it) { return D.GEAR.value[it.tier - 1] * D.RARITIES[it.rar].value + it.aff.length; }
  function itemValue(S, it) {
    var v = D.GEAR.value[it.tier - 1] * D.RARITIES[it.rar].value;
    return Math.max(1, Math.round(v * (S.people === 'human' ? 1 + C.humanSell : 1)));
  }
  function usable(S, it) {
    var B = D.BASES[it.base];
    if (B.cls && B.cls !== S.cls) return false;
    return S.hero.lvl >= D.TIERS[it.tier - 1].lvl;
  }

  // ---- Hero stats ---------------------------------------------------------------------
  function heroStats(S) {
    var L = S.hero.lvl, K = D.CLASSES[S.cls], P = S.people;
    var g = { armour: 0, block: 0, mana: 0, power: 0, hp: 0, crit: 0, haste: 0, accuracy: 0, evasion: 0 };
    var wpn = null, off = null;
    for (var i = 0; i < D.SLOTS.length; i++) {
      var it = S.gear[D.SLOTS[i]];
      if (!it) continue;
      var s = itemStats(it);
      for (var k in g) g[k] += s[k];
      if (it.slot === 'weapon') wpn = s;
      if (it.base === 'dirk') off = s;
    }
    var hpMul = K.hp * (P === 'human' ? 1 + C.humanHp : 1);
    var powMul = K.pow * (P === 'human' ? 1 + C.humanPow : 1);
    var maxHp = Math.round((C.heroHpBase + C.heroHpPerLvl * L) * hpMul + g.hp);
    var power = (C.heroPowBase + C.heroPowPerLvl * L) * powMul + g.power;
    var w = wpn || { dmin: 1, dmax: 2, interval: D.BASES[K.weapon].interval };
    var haste = g.haste + (S.cls === 'stalker' ? C.stalkHaste : 0);
    return {
      level: L, maxHp: maxHp, power: power, dmg: K.dmg || 1,
      maxMana: K.caster ? Math.round(C.manaBase + C.manaPerLvl * L + g.mana) : 0,
      armour: g.armour,
      crit: C.baseCrit + g.crit + (S.cls === 'purse' ? C.purseCrit : 0),
      haste: haste,
      accuracy: g.accuracy,
      evasion: g.evasion + (S.cls === 'stalker' ? C.stalkEva : 0),
      block: g.block + (P === 'dwarf' ? C.dwarfBlock : 0),
      taken: S.cls === 'warden' ? C.wardenTaken : 1,
      wmin: w.dmin, wmax: w.dmax, wInterval: w.interval,
      interval: w.interval / (1 + haste),
      offMin: off ? off.dmin : w.dmin, offMax: off ? off.dmax : w.dmax,
      offInterval: C.offInterval / (1 + haste)
    };
  }

  // ---- New game -----------------------------------------------------------------------
  function newGame(o) {
    o = o || {};
    var cls = D.CLASSES[o.cls] ? o.cls : 'warden';
    var people = D.PEOPLES[o.people] ? o.people : 'human';
    var seed = hashSeed(o.seed == null ? 12345 : o.seed);
    var S = {
      v: C.saveVersion, seed: seed, rng: seed, nextId: 1, clock: 0,
      name: String(o.name || 'Hero'), people: people, cls: cls,
      hero: { lvl: 1, xp: 0, hp: 0, mana: 0 },
      gear: {}, items: [], bag: {}, coins: 0,
      trades: {}, tools: { pick: 1, harpoon: 1 },
      tasks: [],
      act: idleAct(),
      stats: { kills: 0, elites: 0, defeats: 0, streak: 0, bestStreak: 0, xp: 0, coins: 0, foodEaten: 0,
        gathered: 0, crafted: 0, fightTime: 0, got: {}, made: {} },
      settings: { autoEquip: true },
      guide: { step: 0, hidden: false },
      log: []
    };
    D.SLOTS.forEach(function (sl) { S.gear[sl] = null; });
    D.TRADE_IDS.forEach(function (t) { S.trades[t] = { lvl: 1, xp: 0 }; });
    var K = D.CLASSES[cls];
    S.gear.weapon = makeItem(S, K.weapon, 1, 0);
    S.bag.food1 = 10;
    var st = heroStats(S);
    S.hero.hp = st.maxHp; S.hero.mana = st.maxMana;
    return S;
  }
  function idleAct() { return { phase: 'idle', left: Infinity, tm: {}, foe: null, f: null }; }

  // ---- Bag ------------------------------------------------------------------------------
  function bagAdd(S, k, n) { if (n) S.bag[k] = (S.bag[k] || 0) + n; if (S.bag[k] <= 0) delete S.bag[k]; }
  function bagHas(S, ins, times) {
    for (var k in ins) if ((S.bag[k] || 0) < ins[k] * (times || 1)) return false;
    return true;
  }
  function bestFood(S) {
    var best = null;
    for (var k in D.FOODS) if ((S.bag[k] || 0) > 0 && (!best || D.FOODS[k].heal > D.FOODS[best].heal)) best = k;
    return best;
  }
  function foodCount(S) { var n = 0; for (var k in D.FOODS) n += S.bag[k] || 0; return n; }

  // ---- Log ---------------------------------------------------------------------------
  function log(S, msg) {
    S.log.push({ t: Math.round(S.clock * 10) / 10, msg: msg });
    if (S.log.length > C.logSize) S.log.splice(0, S.log.length - C.logSize);
  }
  function ev(S, E, o) { o.t = Math.round(S.clock * 1000) / 1000; E.push(o); return o; }

  // ---- XP and levels --------------------------------------------------------------------
  function gainXp(S, E, xp) {
    var H = S.hero;
    if (H.lvl >= C.maxLevel) return;
    var before = heroStats(S);
    H.xp += xp; S.stats.xp += xp;
    var up = false;
    while (H.lvl < C.maxLevel && H.xp >= xpToNext(H.lvl)) {
      H.xp -= xpToNext(H.lvl); H.lvl++; up = true;
      ev(S, E, { type: 'levelUp', who: 'hero', level: H.lvl });
      log(S, 'Reached level ' + H.lvl + '.');
    }
    if (H.lvl >= C.maxLevel) H.xp = 0;
    if (up) {
      var after = heroStats(S);
      H.hp = Math.min(after.maxHp, H.hp + (after.maxHp - before.maxHp));
      H.mana = Math.min(after.maxMana, H.mana + (after.maxMana - before.maxMana));
    }
  }
  function gainTradeXp(S, E, trade, xp) {
    var T = S.trades[trade];
    ev(S, E, { type: 'tradeXp', trade: trade, amount: xp });
    if (T.lvl >= C.maxLevel) return;
    T.xp += xp;
    while (T.lvl < C.maxLevel && T.xp >= xpToNext(T.lvl)) {
      T.xp -= xpToNext(T.lvl); T.lvl++;
      ev(S, E, { type: 'tradeLevel', trade: trade, level: T.lvl });
      log(S, D.TRADES[trade].name + ' reached level ' + T.lvl + '.');
    }
    if (T.lvl >= C.maxLevel) T.xp = 0;
  }

  // ---- Tasks ------------------------------------------------------------------------------
  function normTask(t) {
    if (!t || typeof t !== 'object') return null;
    var o = { type: t.type, count: t.count > 0 ? Math.floor(t.count) : null, done: 0 };
    if (t.type === 'fight') {
      if (!zoneById(t.zone)) return null;
      o.zone = t.zone; o.foeLvl = t.foeLvl || null;
      o.elite = t.elite === 'never' || t.elite === 'only' ? t.elite : 'auto';
    } else if (t.type === 'gather') {
      if (!D.NODES[t.node]) return null;
      o.node = t.node;
    } else if (t.type === 'craft') {
      if (!D.RECIPES[t.recipe]) return null;
      o.recipe = t.recipe;
    } else return null;
    return o;
  }
  function taskCheck(S, t) {
    if (t.type === 'gather') {
      var N = D.NODES[t.node];
      if (S.trades[N.trade].lvl < N.lvl) return 'level';
    } else if (t.type === 'craft') {
      var R = D.RECIPES[t.recipe];
      if (S.trades[R.trade].lvl < R.lvl) return 'level';
      if (!bagHas(S, R.ins)) return 'materials';
    }
    return null;
  }
  function setTask(S, t) {
    var n = normTask(t);
    if (!n) return { ok: false, why: 'bad task' };
    var why = taskCheck(S, n);
    if (why) return { ok: false, why: why };
    S.tasks = [n];
    S.act = idleAct();
    return { ok: true };
  }
  function queueTask(S, t) {
    var n = normTask(t);
    if (!n) return { ok: false, why: 'bad task' };
    if (S.tasks.length >= C.queueMax) return { ok: false, why: 'queue full' };
    S.tasks.push(n);
    return { ok: true };
  }
  function cancelTask(S, i) {
    if (i < 0 || i >= S.tasks.length) return { ok: false, why: 'no task' };
    S.tasks.splice(i, 1);
    if (i === 0) S.act = restOrIdle(S);
    return { ok: true };
  }
  function clearTasks(S) { S.tasks = []; S.act = restOrIdle(S); return { ok: true }; }
  // leaving a fight mid-way: the foe is let go; hero keeps its HP
  function restOrIdle(S) { return idleAct(); }

  function endTask(S, E, reason) {
    var t = S.tasks.shift();
    if (t) {
      ev(S, E, { type: 'taskEnd', task: t, reason: reason });
      log(S, 'Task ended (' + reason + ').');
    }
    S.act = idleAct();
  }
  function startTask(S, E) {
    for (var guard = 0; guard < 10; guard++) {
      var t = S.tasks[0];
      if (!t) { S.act = idleAct(); return; }
      var why = taskCheck(S, t);
      if (why) { endTask(S, E, why); continue; }
      ev(S, E, { type: 'taskStart', task: t });
      if (t.type === 'fight') spawnFoe(S, E);
      else if (t.type === 'gather') startGather(S, E);
      else startCraft(S, E);
      return;
    }
  }

  // ---- Fight -------------------------------------------------------------------------------
  function pickFoe(S, task) {
    var Z = zoneById(task.zone);
    // 'auto': the zone's elite only comes out for a hero near the zone's top level
    var elite = task.elite === 'only' ||
      (task.elite === 'auto' && S.hero.lvl >= Z.max - C.eliteFromTop && rand(S) < C.eliteChance);
    if (elite) return { def: Z.elite, elite: true, zone: Z };
    var lvl;
    if (task.foeLvl) lvl = clamp(task.foeLvl, Z.min, Z.max);
    else {
      var base = clamp(S.hero.lvl, Z.min, Z.max);
      lvl = clamp(base + rWeighted(S, C.foeSpread) - 1, Z.min, Z.max);
    }
    for (var i = 0; i < Z.foes.length; i++) if (Z.foes[i].lvl === lvl) return { def: Z.foes[i], elite: false, zone: Z };
    return { def: Z.foes[0], elite: false, zone: Z };
  }
  function spawnFoe(S, E) {
    var task = S.tasks[0];
    var p = pickFoe(S, task);
    var fs = foeStats(p.def, p.elite);
    var foe = {
      nm: p.def.nm, roster: p.def.src === 'extras' ? null : (p.def.roster || p.zone.roster), extras: p.def.src === 'extras',
      kit: p.def.kit, sizeK: p.def.sizeK, lvl: fs.lvl, elite: p.elite, zone: p.zone.id,
      hp: fs.hp, maxHp: fs.maxHp, interval: fs.interval, dmin: fs.dmin, dmax: fs.dmax, armour: fs.armour
    };
    S.act = { phase: 'approach', left: C.approachTime, tm: {}, foe: foe,
      f: { swings: 0, hits: 0, casts: 0, shots: 0, kindle: 0, first: true, bleed: null, eatCd: 0, freeLeft: 0, t: 0 } };
    var st = heroStats(S);
    if (S.cls === 'pyro' && S.hero.mana > st.maxMana) S.hero.mana = st.maxMana;
    ev(S, E, { type: 'spawn', who: 'foe', foe: viewFoe(foe) });
    ev(S, E, { type: 'approach', who: 'foe', dur: C.approachTime });
    if (S.cls === 'stalker' && C.freeShots > 0) {
      S.act.f.freeLeft = C.freeShots;
      S.act.tm.free = C.approachTime / (C.freeShots + 1);
    }
  }
  function engage(S, E) {
    var A = S.act, st = heroStats(S);
    A.phase = 'fight'; A.left = Infinity;
    delete A.tm.free;
    A.tm.hero = C.firstSwing;
    A.tm.foe = A.foe.interval * C.foeFirstSwing;
    if (S.cls === 'purse') A.tm.off = C.firstSwing + st.offInterval / 2;
    ev(S, E, { type: 'engage', who: 'foe', heroHp: Math.round(S.hero.hp) });
  }

  // one strike by the hero; returns the damage dealt (0 on a miss)
  function heroStrike(S, E, st, o) {
    var A = S.act, foe = A.foe, H = S.hero;
    var hc = hitChance(H.lvl, foe.lvl, st.accuracy, 0);
    if (!o.noMiss && rand(S) >= hc) {
      ev(S, E, { type: 'miss', who: 'hero', hand: o.hand, special: o.special || null });
      return 0;
    }
    var power = st.power;
    if (S.people === 'orc' && H.hp < C.orcRageBelow * st.maxHp) power *= 1 + C.orcRage;
    var raw = rRange(S, o.min, o.max) + power * o.ivl / C.powerDivisor;
    raw *= o.mult * st.dmg;
    var crit = o.crit || rand(S) < st.crit;
    if (crit) raw *= C.critMult;
    raw *= 1 - armourReduction(foe.armour, H.lvl);
    var dmg = Math.max(1, Math.round(raw));
    foe.hp -= dmg;
    ev(S, E, { type: crit ? 'crit' : 'hit', who: 'hero', target: 'foe', amount: dmg, hand: o.hand,
      special: o.special || null, foeHp: Math.max(0, foe.hp) });
    return dmg;
  }

  function heroAttack(S, E, free) {
    var A = S.act, f = A.f, st = heroStats(S), H = S.hero;
    var o = { min: st.wmin, max: st.wmax, ivl: st.wInterval, mult: 1, hand: 'main' };
    if (f.first) { f.first = false; if (S.cls === 'purse') { o.crit = true; o.noMiss = true; o.special = 'Opening Strike'; } }
    if (S.cls === 'warden') {
      f.swings++;
      if (f.swings % C.slamEvery === 0) { o.mult = C.slamMult; o.special = 'Shield Slam'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (S.cls === 'pyro') {
      if (H.mana >= C.castCost) {
        H.mana -= C.castCost;
        f.casts++;
        o.mult = 1 + C.kindleStep * f.kindle;
        if (f.casts % C.cinderEvery === 0) { o.mult *= C.cinderMult; o.special = 'Cinderfall'; }
        o.hand = 'cast';
        ev(S, E, { type: 'cast', who: 'hero', special: o.special || null, kindle: f.kindle, mana: H.mana });
        f.kindle = Math.min(C.kindleMax, f.kindle + 1);
      } else {
        o.mult = C.emptyStaff;
        o.special = null;
        ev(S, E, { type: 'swing', who: 'hero', hand: 'main', weak: true });
      }
    } else if (S.cls === 'stalker') {
      f.shots++;
      if (free) o.special = 'Free Shot';
      if (f.shots % C.aimedEvery === 0) { o.mult = C.aimedMult; o.noMiss = true; o.special = 'Aimed Shot'; }
      o.hand = 'shot';
      ev(S, E, { type: 'swing', who: 'hero', hand: 'shot', special: o.special || null, free: !!free });
    } else {
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    }
    if (o.special && o.special !== 'Free Shot') ev(S, E, { type: 'special', who: 'hero', name: o.special });
    var dmg = heroStrike(S, E, st, o);
    if (dmg > 0) {
      f.hits++;
      if (o.special === 'Shield Slam' && A.tm.foe != null) {
        A.tm.foe += C.slamDelay;
        ev(S, E, { type: 'stagger', who: 'foe', dur: C.slamDelay });
      }
      if (S.cls === 'purse' && f.hits % C.bleedEvery === 0) {
        var total = dmg * C.bleedShare + (f.bleed ? f.bleed.per * f.bleed.left : 0);
        var ticks = Math.round(C.bleedTime);
        f.bleed = { left: ticks, per: total / ticks };
        A.tm.bleed = 1;
        ev(S, E, { type: 'special', who: 'hero', name: 'Bleed' });
      }
    }
    if (!free) A.tm.hero = st.interval;
    checkFoeDead(S, E);
  }
  function offAttack(S, E) {
    var A = S.act, st = heroStats(S);
    ev(S, E, { type: 'swing', who: 'hero', hand: 'off', special: 'Twin Knives' });
    heroStrike(S, E, st, { min: st.offMin, max: st.offMax, ivl: C.offInterval, mult: C.offShare, hand: 'off', special: 'Twin Knives' });
    A.tm.off = st.offInterval;
    checkFoeDead(S, E);
  }
  function bleedTick(S, E) {
    var A = S.act, b = A.f.bleed;
    if (!b) { delete A.tm.bleed; return; }
    var dmg = Math.max(1, Math.round(b.per));
    A.foe.hp -= dmg;
    b.left--;
    ev(S, E, { type: 'bleed', who: 'hero', target: 'foe', amount: dmg, foeHp: Math.max(0, A.foe.hp) });
    if (b.left <= 0) { A.f.bleed = null; delete A.tm.bleed; } else A.tm.bleed = 1;
    checkFoeDead(S, E);
  }
  function foeAttack(S, E) {
    var A = S.act, foe = A.foe, H = S.hero, st = heroStats(S);
    ev(S, E, { type: 'swing', who: 'foe' });
    A.tm.foe = foe.interval;
    var hc = hitChance(foe.lvl, H.lvl, 0, st.evasion);
    if (rand(S) >= hc) { ev(S, E, { type: 'miss', who: 'foe' }); return; }
    var raw = rRange(S, foe.dmin, foe.dmax);
    raw *= 1 - armourReduction(st.armour, foe.lvl);
    raw *= st.taken;
    var blocked = rand(S) < st.block;
    if (blocked) raw *= 1 - C.blockReduce;
    var veil = 0;
    if (S.cls === 'pyro' && H.mana > st.maxMana / 2) {
      veil = Math.min(H.mana, raw * C.veilShare);
      H.mana -= veil; raw -= veil;
      veil = Math.round(veil * 10) / 10;
    }
    var dmg = Math.max(1, Math.round(raw));
    H.hp -= dmg;
    ev(S, E, { type: blocked ? 'block' : 'hit', who: 'foe', target: 'hero', amount: dmg, veil: veil, heroHp: Math.max(0, H.hp) });
    if (H.hp <= 0) { heroDefeat(S, E); return; }
    if (H.hp < C.eatInFightBelow * st.maxHp && A.f.eatCd <= 0) {
      var k = bestFood(S);
      if (k) {
        eat(S, E, k, st);
        A.f.eatCd = C.eatCd;
        if (A.tm.hero != null) A.tm.hero += C.eatDelay;
      }
    }
  }
  function eat(S, E, k, st) {
    var H = S.hero, heal = Math.min(D.FOODS[k].heal, st.maxHp - H.hp);
    H.hp += heal;
    bagAdd(S, k, -1);
    S.stats.foodEaten++;
    ev(S, E, { type: 'eat', who: 'hero', food: k, amount: Math.round(heal), heroHp: Math.round(H.hp) });
  }
  function checkFoeDead(S, E) {
    var A = S.act;
    if (!A.foe || A.foe.hp > 0 || A.phase === 'loot') return;
    var foe = A.foe, task = S.tasks[0], H = S.hero;
    ev(S, E, { type: 'foeDeath', who: 'foe', foe: viewFoe(foe), fightTime: Math.round(A.f.t * 100) / 100, heroHp: Math.round(H.hp) });
    S.stats.kills++; if (foe.elite) S.stats.elites++;
    S.stats.streak++; if (S.stats.streak > S.stats.bestStreak) S.stats.bestStreak = S.stats.streak;
    if (foe.elite) log(S, 'Slew the elite ' + foe.nm + '.');
    var xp = Math.round(foeXp(foe.lvl, foe.elite) * gapScale(H.lvl, foe.lvl));
    ev(S, E, { type: 'xp', who: 'hero', amount: xp });
    gainXp(S, E, xp);
    rollLoot(S, E, foe);
    if (task) task.done++;
    A.phase = 'loot'; A.left = C.lootTime; A.tm = {}; A.f.bleed = null;
  }
  function heroDefeat(S, E) {
    var A = S.act;
    S.hero.hp = 0;
    S.stats.defeats++; S.stats.streak = 0;
    ev(S, E, { type: 'heroDefeat', who: 'hero', foe: viewFoe(A.foe) });
    log(S, 'Defeated by ' + (A.foe.elite ? 'the elite ' : 'a ') + A.foe.nm + '.');
    A.phase = 'recover'; A.left = C.recoverTime; A.tm = {}; A.foe = null;
    ev(S, E, { type: 'recover', who: 'hero', dur: C.recoverTime });
  }

  // ---- Loot ------------------------------------------------------------------------------
  function rollGear(S, Z, elite) {
    var rar = rWeighted(S, elite ? D.RARITY_WEIGHTS.elite : D.RARITY_WEIGHTS.normal);
    var slot = rPick(S, D.SLOTS), base;
    if (slot === 'weapon' || slot === 'offhand') {
      var cls = rand(S) < 0.75 ? S.cls : rPick(S, D.CLASS_IDS);
      base = D.CLASSES[cls][slot === 'weapon' ? 'weapon' : 'offhand'];
    } else base = D.SLOT_BASES[slot];
    return makeItem(S, base, Z.tier, rar);
  }
  function rollLoot(S, E, foe) {
    var Z = zoneById(foe.zone), F = foe.lvl;
    var coins = rInt(S, Math.round(C.coinMin[0] + C.coinMin[1] * F), Math.round(C.coinMax[0] + C.coinMax[1] * F));
    if (foe.elite) coins *= C.eliteCoins;
    var loot = { type: 'loot', who: 'hero', coins: coins, goods: null, item: null, elite: !!foe.elite };
    S.coins += coins; S.stats.coins += coins;
    var gn = foe.elite ? 2 : (rand(S) < C.goodsChance ? 1 : 0);
    if (gn) { var g = rPick(S, Z.goods); bagAdd(S, g, gn); loot.goods = { key: g, n: gn }; }
    if (rand(S) < (foe.elite ? C.eliteGearChance : C.gearChance)) {
      var it = rollGear(S, Z, foe.elite);
      loot.item = addItem(S, E, it);
    }
    ev(S, E, loot);
  }
  // put a new item in the bag (or wear it, or sell it if the bag is full); returns a view of what happened
  function addItem(S, E, it) {
    var res = { id: it.id, name: it.name, rar: it.rar, tier: it.tier, slot: it.slot, base: it.base, to: 'bag' };
    if (it.rar >= 2) log(S, 'Found ' + D.RARITIES[it.rar].name + ' ' + it.name + '.');
    if (S.settings.autoEquip && usable(S, it)) {
      var cur = S.gear[it.slot];
      if (!cur || itemScore(it) > itemScore(cur)) {
        S.gear[it.slot] = it;
        res.to = 'worn';
        if (cur) { it = cur; } else return res;
      }
    }
    if (S.items.length >= C.bagSize) {
      var v = itemValue(S, it);
      S.coins += v; S.stats.coins += v;
      if (res.to === 'bag') res.to = 'sold';
      res.sold = { id: it.id, coins: v };
      return res;
    }
    S.items.push(it);
    return res;
  }

  // ---- Gathering and crafting --------------------------------------------------------------
  function actionTime(S, trade, reqLvl) {
    var T = D.TRADES[trade], base = T.kind === 'gather' ? C.gatherTime : C.craftTime;
    var toolT = T.tool ? (S.tools[T.tool] || 1) : 1;
    var over = Math.max(0, S.trades[trade].lvl - reqLvl);
    return base * Math.pow(C.toolMult, toolT - 1) / (1 + C.tradeSpeedPerLvl * over);
  }
  function startGather(S, E) {
    var t = S.tasks[0], N = D.NODES[t.node];
    S.act = { phase: 'gather', left: Infinity, tm: { act: actionTime(S, N.trade, N.lvl) }, foe: null, f: null, node: N.id };
    ev(S, E, { type: 'gatherStart', trade: N.trade, node: N.id, dur: S.act.tm.act });
  }
  function doGather(S, E) {
    var t = S.tasks[0], N = D.NODES[t.node];
    var n = 1;
    if (N.trade === 'mining' && S.people === 'dwarf' && rand(S) < C.dwarfOre) n = 2;
    bagAdd(S, N.out, n);
    S.stats.gathered += n;
    S.stats.got[N.out] = (S.stats.got[N.out] || 0) + n;
    ev(S, E, { type: 'gather', trade: N.trade, node: N.id, out: N.out, n: n, bonus: n > 1 });
    gainTradeXp(S, E, N.trade, Math.round(C.gatherXp * foeXp(N.lvl) * 10) / 10);
    t.done++;
    if (t.count && t.done >= t.count) { endTask(S, E, 'done'); startTask(S, E); return; }
    S.act.tm.act = actionTime(S, N.trade, N.lvl);
    ev(S, E, { type: 'gatherStart', trade: N.trade, node: N.id, dur: S.act.tm.act });
  }
  function recipeXp(R) {
    var n = 0; for (var k in R.ins) n += R.ins[k];
    return Math.round(C.craftXp * foeXp(R.lvl) * (1 + n) * 10) / 10;
  }
  function startCraft(S, E) {
    var t = S.tasks[0], R = D.RECIPES[t.recipe];
    if (!bagHas(S, R.ins)) { endTask(S, E, 'materials'); startTask(S, E); return; }
    S.act = { phase: 'craft', left: Infinity, tm: { act: actionTime(S, R.trade, R.lvl) }, foe: null, f: null, recipe: R.id };
    ev(S, E, { type: 'craftStart', trade: R.trade, recipe: R.id, dur: S.act.tm.act });
  }
  function craftRarity(S, over) {
    var w = [0, Math.min(0.5, 0.25 + 0.03 * over), Math.min(0.15, 0.04 + 0.01 * over), Math.min(0.05, 0.005 * over), 0];
    w[0] = 1 - w[1] - w[2] - w[3];
    return rWeighted(S, w);
  }
  function doCraft(S, E) {
    var t = S.tasks[0], R = D.RECIPES[t.recipe];
    if (!bagHas(S, R.ins)) { endTask(S, E, 'materials'); startTask(S, E); return; }
    for (var k in R.ins) bagAdd(S, k, -R.ins[k]);
    var over = Math.max(0, S.trades[R.trade].lvl - R.lvl);
    var e = { type: 'craft', trade: R.trade, recipe: R.id, out: null };
    var xp = recipeXp(R);
    if (R.burn && rand(S) < Math.max(0, C.burnBase - C.burnPerLvl * over)) {
      bagAdd(S, 'burnt', 1); e.out = 'burnt'; e.burnt = true; xp = Math.round(xp * 5) / 10;
    } else if (R.out) {
      bagAdd(S, R.out, 1); e.out = R.out;
    } else if (R.tool) {
      if (S.tools[R.tool] < R.tier) S.tools[R.tool] = R.tier;
      e.out = R.tool; e.tier = R.tier;
    } else if (R.base) {
      var it = makeItem(S, R.base, R.tier, craftRarity(S, over));
      e.item = addItem(S, E, it);
    }
    S.stats.crafted++;
    if (!e.burnt) S.stats.made[R.id] = (S.stats.made[R.id] || 0) + 1;
    ev(S, E, e);
    gainTradeXp(S, E, R.trade, xp);
    t.done++;
    if (t.count && t.done >= t.count) { endTask(S, E, 'done'); startTask(S, E); return; }
    if (!bagHas(S, R.ins)) { endTask(S, E, 'materials'); startTask(S, E); return; }
    S.act.tm.act = actionTime(S, R.trade, R.lvl);
    ev(S, E, { type: 'craftStart', trade: R.trade, recipe: R.id, dur: S.act.tm.act });
  }

  // ---- Phase ends ---------------------------------------------------------------------------
  function phaseEnd(S, E) {
    var A = S.act;
    if (A.phase === 'approach') { engage(S, E); return; }
    if (A.phase === 'loot') {
      A.phase = 'rest'; A.left = C.restTime; A.foe = null; A.tm = {};
      var st = heroStats(S);
      A.restRate = (S.people === 'orc' ? C.orcRest : C.restPct) * st.maxHp / C.restTime;
      ev(S, E, { type: 'rest', who: 'hero', dur: C.restTime });
      return;
    }
    if (A.phase === 'rest' || A.phase === 'recover') {
      var s2 = heroStats(S), H = S.hero;
      if (A.phase === 'recover') H.hp = s2.maxHp;
      H.mana = s2.maxMana;
      while (H.hp < C.restEatBelow * s2.maxHp) {
        var k = bestFood(S);
        if (!k) break;
        eat(S, E, k, s2);
      }
      var task = S.tasks[0];
      if (!task || task.type !== 'fight') { S.act = idleAct(); startTask(S, E); return; }
      if (task.count && task.done >= task.count) { endTask(S, E, 'done'); startTask(S, E); return; }
      spawnFoe(S, E);
      return;
    }
  }

  // ---- Step -----------------------------------------------------------------------------------
  var ORDER = ['free', 'hero', 'off', 'bleed', 'foe', 'act'];
  function advance(S, h) {
    var A = S.act;
    S.clock += h;
    if (A.left !== Infinity) A.left -= h;
    for (var k in A.tm) A.tm[k] -= h;
    if (A.f) {
      A.f.eatCd -= h;
      if (A.phase === 'fight') { A.f.t += h; S.stats.fightTime += h; }
      if ((A.phase === 'fight' || A.phase === 'approach') && S.cls === 'pyro') {
        var st = heroStats(S);
        S.hero.mana = Math.min(st.maxMana, S.hero.mana + C.manaRegen * st.maxMana * h);
      }
    }
    if (A.phase === 'rest' && A.restRate) {
      var mx = heroStats(S).maxHp;
      S.hero.hp = Math.min(mx, S.hero.hp + A.restRate * h);
    } else if (A.phase === 'idle' || A.phase === 'gather' || A.phase === 'craft') {
      var s3 = heroStats(S);
      if (S.hero.hp < s3.maxHp) S.hero.hp = Math.min(s3.maxHp, S.hero.hp + C.idleRegen * s3.maxHp * h);
      if (S.hero.mana < s3.maxMana) S.hero.mana = Math.min(s3.maxMana, S.hero.mana + C.idleRegen * s3.maxMana * h);
    }
  }
  function fire(S, E, k) {
    var A = S.act;
    delete A.tm[k];
    if (k === 'free') {
      if (A.phase !== 'approach' || !A.foe) return;
      heroAttack(S, E, true);
      A.f.freeLeft--;
      if (A.phase === 'approach' && A.f.freeLeft > 0) A.tm.free = C.approachTime / (C.freeShots + 1);
    } else if (k === 'hero') heroAttack(S, E, false);
    else if (k === 'off') offAttack(S, E);
    else if (k === 'bleed') bleedTick(S, E);
    else if (k === 'foe') foeAttack(S, E);
    else if (k === 'act') { if (A.phase === 'gather') doGather(S, E); else if (A.phase === 'craft') doCraft(S, E); }
  }
  // advance up to dt seconds; opts.stopOnTaskChange stops when the current task ends; returns time used
  function stepInner(S, dt, E, opts) {
    var rem = dt, iter = 0;
    var task0 = S.tasks[0];
    if (S.act.phase === 'idle' && S.tasks.length) startTask(S, E);
    while (rem > EPS && iter++ < C.maxStepIter) {
      if (opts && opts.stopOnTaskChange && S.tasks[0] !== task0) break;
      var A = S.act;
      if (A.phase === 'idle') { advance(S, rem); rem = 0; break; }
      var next = A.left;
      for (var k in A.tm) if (A.tm[k] < next) next = A.tm[k];
      var h = Math.min(rem, Math.max(0, next));
      advance(S, h);
      rem -= h;
      var ph = A.phase, a0 = A;
      for (var i = 0; i < ORDER.length; i++) {
        var key = ORDER[i];
        if (S.act !== a0 || S.act.phase !== ph) break;
        if (a0.tm[key] != null && a0.tm[key] <= EPS) fire(S, E, key);
      }
      if (S.act === a0 && S.act.phase === ph && a0.left !== Infinity && a0.left <= EPS) phaseEnd(S, E);
    }
    return dt - rem;
  }
  function step(S, dt) {
    var E = [];
    if (!(dt > 0)) return E;
    stepInner(S, dt, E, null);
    guideTick(S, E);
    return E;
  }

  // ---- First steps guide (D.GUIDE) ------------------------------------------------------------
  // [have, need] for one check (see data.js GUIDE); met when have >= need
  function guideCount(S, c) {
    if (c.any) {
      var best = [0, 1];
      for (var i = 0; i < c.any.length; i++) { var r = guideCount(S, c.any[i]); if (r[0] >= r[1]) return r; if (r[0] / r[1] > best[0] / best[1]) best = r; }
      return best;
    }
    if (c.stat) return [S.stats[c.stat] || 0, c.n];
    if (c.got) return [(S.stats.got && S.stats.got[c.got]) || 0, c.n];
    if (c.made) return [(S.stats.made && S.stats.made[c.made]) || 0, c.n];
    if (c.have) return [S.bag[c.have] || 0, c.n];
    if (c.heroLvl) return [S.hero.lvl, c.heroLvl];
    if (c.trade) return [S.trades[c.trade].lvl, c.lvl];
    if (c.worn) { var n = 0; D.SLOTS.forEach(function (sl) { if (S.gear[sl]) n++; }); return [n, c.worn]; }
    if (c.rarity != null) { var m = 0; D.SLOTS.forEach(function (sl) { if (S.gear[sl] && S.gear[sl].rar >= c.rarity) m = 1; }); return [m, 1]; }
    return [0, 1];
  }
  // pay and advance past every goal that is met; emits {type:'guide', id, title, reward, step}
  function guideTick(S, E) {
    var G = S.guide, L = D.GUIDE;
    if (!G) G = S.guide = { step: 0, hidden: false };
    while (G.step < L.length) {
      var g = L[G.step], r = guideCount(S, g.check);
      if (r[0] < r[1]) break;
      G.step++;
      S.coins += g.reward; S.stats.coins += g.reward;
      ev(S, E, { type: 'guide', who: 'hero', id: g.id, title: g.title, reward: g.reward, step: G.step });
      log(S, 'First steps: ' + g.title + ' (+' + g.reward + ' coins).');
    }
  }
  // what the guide card shows: {step, total, done, hidden, goal (D.GUIDE entry) | null, have, need}
  function guideView(S) {
    var G = S.guide || { step: 0, hidden: false }, L = D.GUIDE, g = L[G.step] || null;
    var r = g ? guideCount(S, g.check) : [0, 0];
    return { step: G.step, total: L.length, done: G.step >= L.length, hidden: !!G.hidden, goal: g, have: Math.min(r[0], r[1]), need: r[1] };
  }
  function guideHide(S, hide) { if (!S.guide) S.guide = { step: 0, hidden: false }; S.guide.hidden = hide !== false; return { ok: true }; }

  // ---- View -------------------------------------------------------------------------------------
  function viewFoe(foe) {
    if (!foe) return null;
    return { name: foe.nm, roster: foe.roster, extras: !!foe.extras, kit: foe.kit, sizeK: foe.sizeK, lvl: foe.lvl,
      elite: foe.elite, hp: Math.max(0, Math.round(foe.hp)), maxHp: foe.maxHp, zone: foe.zone };
  }
  function view(S) {
    var st = heroStats(S), A = S.act;
    return {
      phase: A.phase, phaseLeft: A.left === Infinity ? null : A.left,
      task: S.tasks[0] || null, queue: S.tasks.slice(1),
      foe: viewFoe(A.foe),
      hero: { name: S.name, cls: S.cls, people: S.people, lvl: S.hero.lvl, xp: S.hero.xp, xpNext: xpToNext(S.hero.lvl),
        hp: Math.round(S.hero.hp), maxHp: st.maxHp, mana: Math.round(S.hero.mana), maxMana: st.maxMana },
      kindle: A.f ? A.f.kindle : 0, streak: S.stats.streak,
      action: A.tm && A.tm.act != null ? { left: A.tm.act, node: A.node || null, recipe: A.recipe || null } : null,
      coins: S.coins, food: foodCount(S), clock: S.clock
    };
  }

  // ---- Gear actions -----------------------------------------------------------------------------
  function findItem(S, id) { for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return i; return -1; }
  function equip(S, id) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    var it = S.items[i];
    if (!usable(S, it)) return { ok: false, why: 'cannot use' };
    var cur = S.gear[it.slot];
    S.items.splice(i, 1);
    S.gear[it.slot] = it;
    if (cur) S.items.push(cur);
    clampVitals(S);
    return { ok: true };
  }
  function unequip(S, slot) {
    var cur = S.gear[slot];
    if (!cur) return { ok: false, why: 'empty' };
    if (S.items.length >= C.bagSize) return { ok: false, why: 'bag full' };
    S.gear[slot] = null; S.items.push(cur);
    clampVitals(S);
    return { ok: true };
  }
  function clampVitals(S) {
    var st = heroStats(S);
    S.hero.hp = Math.min(S.hero.hp, st.maxHp);
    S.hero.mana = Math.min(S.hero.mana, st.maxMana);
  }
  function equipBest(S) {
    var n = 0;
    for (var guard = 0; guard < 50; guard++) {
      var best = -1, gain = 0;
      for (var i = 0; i < S.items.length; i++) {
        var it = S.items[i];
        if (!usable(S, it)) continue;
        var cur = S.gear[it.slot], g = itemScore(it) - (cur ? itemScore(cur) : 0);
        if (g > gain) { gain = g; best = i; }
      }
      if (best < 0) break;
      equip(S, S.items[best].id); n++;
    }
    return { ok: true, n: n };
  }
  function sellItem(S, id) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    var v = itemValue(S, S.items[i]);
    S.items.splice(i, 1);
    S.coins += v; S.stats.coins += v;
    return { ok: true, coins: v };
  }
  function matValue(S, key) {
    var M = D.MATS[key];
    return M ? M.value * (S.people === 'human' ? 1 + C.humanSell : 1) : 0;
  }
  function sellMat(S, key, n) {
    var have = S.bag[key] || 0;
    n = n == null ? have : Math.min(have, Math.floor(n));
    if (n <= 0) return { ok: false, why: 'none' };
    var v = Math.round(matValue(S, key) * n);
    bagAdd(S, key, -n);
    S.coins += v; S.stats.coins += v;
    return { ok: true, coins: v };
  }
  function salvage(S, id) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    var it = S.items[i], n = D.SALVAGE_BARS[it.rar];
    S.items.splice(i, 1);
    bagAdd(S, 'bar' + it.tier, n);
    return { ok: true, bars: n, key: 'bar' + it.tier };
  }

  // ---- Offline -----------------------------------------------------------------------------------
  function newSummary(S, req, secs) {
    return { requested: req, seconds: secs, capped: req > secs, xp: 0, lvlFrom: S.hero.lvl, lvlTo: S.hero.lvl,
      kills: 0, elites: 0, defeats: 0, coins: 0, goods: {}, items: [], food: {}, gathered: {}, crafted: {},
      used: {}, tradeXp: {}, tradeLevels: {}, tasksDone: 0, ended: [], stoppedBy: null, idle: 0 };
  }
  function addTo(o, k, n) { o[k] = (o[k] || 0) + n; }
  // fold live events into a summary
  function absorb(sum, E, S) {
    for (var i = 0; i < E.length; i++) {
      var e = E[i];
      switch (e.type) {
        case 'foeDeath': sum.kills++; if (e.foe.elite) sum.elites++; break;
        case 'heroDefeat': sum.defeats++; break;
        case 'xp': sum.xp += e.amount; break;
        case 'loot':
          sum.coins += e.coins;
          if (e.goods) addTo(sum.goods, e.goods.key, e.goods.n);
          if (e.item) sum.items.push(e.item);
          break;
        case 'eat': addTo(sum.food, e.food, 1); break;
        case 'gather': addTo(sum.gathered, e.out, e.n); break;
        case 'craft':
          var R = D.RECIPES[e.recipe];
          for (var k in R.ins) addTo(sum.used, k, R.ins[k]);
          if (e.item) sum.items.push(e.item); else addTo(sum.crafted, e.out, 1);
          break;
        case 'tradeXp': addTo(sum.tradeXp, e.trade, e.amount); break;
        case 'tradeLevel': addTo(sum.tradeLevels, e.trade, 1); break;
        case 'taskEnd': taskEnded(sum, e.task, e.reason); break;
      }
    }
    if (S) sum.lvlTo = S.hero.lvl;
  }
  function taskEnded(sum, t, reason) {
    sum.tasksDone++;
    sum.ended.push({ type: t.type, zone: t.zone, node: t.node, recipe: t.recipe, reason: reason });
    if (reason !== 'done') sum.stoppedBy = reason;
  }
  function clone(S) { return JSON.parse(JSON.stringify(S)); }

  // one chunk of offline fighting by rate x time; returns seconds used
  function offlineFight(S, task, left, sum) {
    var chunk = Math.min(left, C.offlineChunk);
    // a stretch shorter than the sample (a short absence, or the end of a long one) is played out exactly: a sample
    // of a few seconds holds no kill and would wrongly end the task as too strong
    if (chunk < C.offlineSample) {
      var E0 = [];
      if (S.act.phase !== 'idle' && S.act.phase !== 'rest' && S.act.phase !== 'recover') S.act = idleAct();
      var used = stepInner(S, chunk, E0, { stopOnTaskChange: true });
      absorb(sum, E0, S);
      return Math.max(used, 1e-6);
    }
    var c = clone(S);
    c.tasks = [Object.assign({}, task, { count: null, done: 0 })];
    c.act = idleAct();
    var sampleT = Math.min(chunk, C.offlineSample);
    var samp = newSummary(c, 0, 0), E = [];
    stepInner(c, sampleT, E, null);
    var normalDrops = 0, eliteDrops = 0, i;
    for (i = 0; i < E.length; i++) if (E[i].type === 'loot' && E[i].item) { if (E[i].elite) eliteDrops++; else normalDrops++; }
    absorb(samp, E, null);
    if (samp.kills === 0) {
      // cannot win (or too slow to finish a fight in the sample): stop this task
      sum.defeats += samp.defeats;
      var t0 = Math.min(chunk, sampleT);
      S.clock += t0;
      endTask(S, [], 'defeats'); taskEnded(sum, task, 'defeats');
      return t0;
    }
    var t = chunk, starve = false, done = false;
    var killRate = samp.kills / sampleT;
    if (task.count) {
      var need = task.count - task.done, tNeed = need / killRate;
      if (tNeed <= t) { t = tNeed; done = true; }
    }
    var foodRate = 0;
    for (var fk in samp.food) foodRate += samp.food[fk] / sampleT;
    var have = foodCount(S);
    if (foodRate > 0 && foodRate * t > have) { t = have / foodRate; starve = true; done = false; }
    var f = t / sampleT;
    var kills = task.count && done ? task.count - task.done : sRound(S, samp.kills * f);
    var elites = Math.min(kills, sRound(S, samp.elites * f));
    sum.kills += kills; sum.elites += elites; sum.defeats += sRound(S, samp.defeats * f);
    S.stats.kills += kills; S.stats.elites += elites;
    task.done += kills;
    var coins = Math.round(samp.coins * f);
    S.coins += coins; S.stats.coins += coins; sum.coins += coins;
    for (var g in samp.goods) { var gn = sRound(S, samp.goods[g] * f); bagAdd(S, g, gn); addTo(sum.goods, g, gn); }
    // food: eat the same kinds, best first, never more than we have
    var eatN = starve ? have : Math.min(have, sRound(S, foodRate * t));
    var keys = Object.keys(D.FOODS).sort(function (a, b) { return D.FOODS[b].heal - D.FOODS[a].heal; });
    for (i = 0; i < keys.length && eatN > 0; i++) {
      var n = Math.min(eatN, S.bag[keys[i]] || 0);
      if (n > 0) { bagAdd(S, keys[i], -n); addTo(sum.food, keys[i], n); S.stats.foodEaten += n; eatN -= n; }
    }
    // drops, rolled with the save's own RNG
    var Z = zoneById(task.zone), E2 = [];
    var nd = sRound(S, normalDrops * f), ne = sRound(S, eliteDrops * f);
    for (i = 0; i < nd + ne; i++) sum.items.push(addItem(S, E2, rollGear(S, Z, i >= nd)));
    var xp = Math.round(samp.xp * f);
    sum.xp += xp;
    gainXp(S, E2, xp);
    S.stats.fightTime += (c.stats.fightTime - S.stats.fightTime) * f;
    S.clock += t;
    sum.lvlTo = S.hero.lvl;
    S.act = idleAct();
    if (starve) { endTask(S, [], 'food'); taskEnded(sum, task, 'food'); }
    else if (done) { endTask(S, [], 'done'); taskEnded(sum, task, 'done'); }
    return Math.max(t, 1e-6);
  }
  function offline(S, seconds) {
    var secs = clamp(seconds || 0, 0, C.offlineCap);
    var sum = newSummary(S, seconds || 0, secs);
    var left = secs, guard = 0;
    while (left > 1e-6 && guard++ < 1000) {
      var task = S.tasks[0];
      if (!task) { S.clock += left; sum.idle += left; break; }
      if (task.type === 'fight') {
        // a hero who is out of food still fights (normal foes need little); starving is judged by rate
        var sampled = Math.min(left, C.offlineChunk) >= C.offlineSample;
        left -= offlineFight(S, task, left, sum);
        // after a sampled fight chunk the hero is rested and full (a short one was played out as it fell)
        if (sampled) { var st = heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana; }
      } else {
        var E = [];
        var used = stepInner(S, left, E, { stopOnTaskChange: true });
        absorb(sum, E, S);
        left -= Math.max(used, 1e-6);
      }
    }
    var GE = [];
    guideTick(S, GE);
    sum.guide = GE.map(function (e) { sum.coins += e.reward; return { id: e.id, title: e.title, reward: e.reward }; });
    sum.lvlTo = S.hero.lvl;
    return sum;
  }

  // ---- Save / load ---------------------------------------------------------------------------------
  function serialize(S) {
    var o = clone(S);
    // Infinity does not survive JSON
    if (o.act) o.act.left = S.act.left === Infinity ? -1 : S.act.left;
    return JSON.stringify({ format: 'depthcrawl-afk', v: C.saveVersion, state: o });
  }
  function deserialize(str) {
    var o = typeof str === 'string' ? JSON.parse(str) : str;
    if (!o || o.format !== 'depthcrawl-afk' || !o.state) throw new Error('not a Depthcrawl AFK save');
    if (o.v > C.saveVersion) throw new Error('save is from a newer version (' + o.v + ')');
    var S = o.state;
    if (S.act && S.act.left === -1) S.act.left = Infinity;
    // repair: fill fields a fresh game has
    var fresh = newGame({ cls: S.cls, people: S.people, seed: S.seed, name: S.name });
    for (var k in fresh) if (S[k] == null) S[k] = fresh[k];
    ['hero', 'stats', 'settings', 'tools', 'trades'].forEach(function (k2) {
      for (var j in fresh[k2]) if (S[k2][j] == null) S[k2][j] = fresh[k2][j];
    });
    D.SLOTS.forEach(function (sl) { if (S.gear[sl] === undefined) S.gear[sl] = null; });
    if (!S.act || !S.act.phase) S.act = idleAct();
    S.v = C.saveVersion;
    return S;
  }

  var AFK = {
    DATA: D, VERSION: C.saveVersion,
    newGame: newGame, step: step, view: view, heroStats: heroStats, offline: offline,
    serialize: serialize, deserialize: deserialize,
    setTask: setTask, queueTask: queueTask, cancelTask: cancelTask, clearTasks: clearTasks,
    equip: equip, unequip: unequip, equipBest: equipBest, sellItem: sellItem, sellMat: sellMat, salvage: salvage,
    usable: usable, itemStats: itemStats, itemValue: itemValue, itemScore: itemScore, matValue: matValue,
    makeItem: makeItem, rollGear: rollGear, recipeXp: recipeXp,
    guideView: guideView, guideCount: guideCount, guideHide: guideHide, guideTick: guideTick,
    xpToNext: xpToNext, foeXp: foeXp, gapScale: gapScale, hitChance: hitChance, armourReduction: armourReduction,
    foeStats: foeStats, actionTime: actionTime, zoneById: zoneById, zoneForLevel: zoneForLevel,
    rand: rand, foodCount: foodCount, absorb: absorb, newSummary: newSummary, clone: clone,
    // for tests only
    _internal: { spawnFoe: spawnFoe, engage: engage, heroAttack: heroAttack, foeAttack: foeAttack, phaseEnd: phaseEnd }
  };
  if (typeof window !== 'undefined') window.AFK = AFK;
  if (typeof module !== 'undefined' && module.exports) module.exports = AFK;
})();
