/* ==========================================================================
 * DEPTHCRAWL AFK - rules.js  (the game rules; no DOM, no THREE, no clock,
 * no Math.random)
 * ==========================================================================
 * Classic script: sets window.AFK in the browser (after data.js) and
 * module.exports under Node. Deterministic: time enters only as `dt`, and every
 * random number comes from a mulberry32 generator whose state is in the save.
 *
 * ---- API -------------------------------------------------------------------
 *   AFK.newGame({name, people, cls, seed, pet})  -> state (plain JSON)
 *   AFK.step(state, dt)                     -> [event]   advance the game dt s
 *   AFK.view(state)                         -> what is happening now (for UI)
 *   AFK.heroStats(state)                    -> derived stats
 *   AFK.offline(state, seconds)             -> summary   catch-up (cap 12 h)
 *   AFK.serialize(state) -> string    AFK.deserialize(str) -> state (throws on garbage; migrates v1 saves)
 *   Guide:  guideView(state) -> {step, total, done, hidden, goal, have, need}; guideHide(state, hide)
 *   Tasks:  setTask(state, task) / queueTask(state, task) / cancelTask(state, i) / clearTasks(state)
 *           task = {type:'fight', zone, foeLvl?, foe? (index in zone.foes), elite?:'auto'|'never'|'only', count?}
 *                | {type:'gather', node, count?} | {type:'craft', recipe, count?}
 *   Gear:   equip(state, itemId, slot?) / unequip(state, slot) / sellItem / sellMat / salvage / equipBest /
 *           usable(state, item) / itemStats(item, fam?) / itemValue(state, item) / itemScore(item, state?)
 *   Items:  useItem(state, bagKey) (food, potion, elixir); setPet(state, fam); canPlay(cls, people)
 *   Info:   foeDrops(zone, foe) (exact drop table), tradeCap(state), xpBonus(state), buffs(state)
 *   Formulas (pure): xpToNext(L), foeXp(F, elite, rare), gapScale(L, F), hitChance(aL, dL, acc, eva),
 *           armourReduction(A, attackerLvl), foeStats(foe, elite, rare), actionTime(state, trade, reqLvl)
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
    return Math.round(C.xpA * Math.pow(L, C.xpP) + C.xpB + C.xpC * Math.pow(Math.max(0, L - C.xpL), C.xpQ));
  }
  function foeXp(F, elite, rare) { return (C.foeXpBase + C.foeXpPerLvl * F) * (elite ? C.eliteXp : rare ? C.rareXp : 1); }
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
  function foeStats(foe, elite, rare) {
    var F = foe.lvl;
    elite = elite || (foe.boss && elite !== false);
    rare = rare || foe.rare;
    var ivl = D.foeInterval(foe.sizeK || 1);
    var dscale = ivl / C.foeRefInterval * C.foeDmgMult * (elite ? C.eliteDmg : rare ? C.rareDmg : 1);
    var hp = Math.round((C.foeHpBase + C.foeHpLin * F + C.foeHpSq * F * F) * (elite ? C.eliteHp : rare ? C.rareHp : 1));
    return {
      lvl: F, hp: hp, maxHp: hp, interval: ivl,
      dmin: (C.foeDminBase + C.foeDminLvl * F) * dscale,
      dmax: (C.foeDmaxBase + C.foeDmaxLvl * F) * dscale,
      armour: C.foeArmPerLvl * F
    };
  }
  // hero XP from trades: +tradeXpBonus per trade level above 1
  function xpBonus(S) {
    var n = 0;
    for (var k in S.trades) n += Math.max(0, S.trades[k].lvl - 1);
    return 1 + C.tradeXpBonus * n;
  }
  function tradeCap(S) {
    var L = S.hero.lvl;
    return Math.min(C.maxLevel, L + (L < C.capHeroLvl ? C.capLow : C.capHigh));
  }

  // ---- Lookups ----------------------------------------------------------------------
  function zoneById(id) {
    for (var i = 0; i < D.ZONES.length; i++) if (D.ZONES[i].id === id) return D.ZONES[i];
    return null;
  }
  // the first zone (an open land) whose band holds level L
  function zoneForLevel(L) {
    for (var i = 0; i < D.ZONES.length; i++) if (L <= D.ZONES[i].max) return D.ZONES[i];
    return D.ZONES[D.ZONES.length - 1];
  }
  function coverDef(Z, lvl) {
    var d = Z.foes[0];
    for (var i = 0; i < Z.foes.length; i++) if (Z.foes[i].lvl <= lvl) d = Z.foes[i];
    return d;
  }
  function canPlay(cls, people) { var K = D.CLASSES[cls]; return !!(K && D.PEOPLES[people] && K.peoples.indexOf(people) >= 0); }

  // ---- Items --------------------------------------------------------------------------
  function ilvlOf(it) { return it.ilvl || D.TIERS[it.tier - 1].lvl; }
  function itemName(base, tier) { var B = D.BASES[base]; return B.fmt.replace('%', D.TIERS[tier - 1][B.mat || 'ore']); }
  function baseClasses(B) { return B.classes || (B.cls ? [B.cls] : null); }
  function makeItem(S, base, tier, rar, ilvl) {
    var B = D.BASES[base];
    var L = ilvl || D.TIERS[tier - 1].lvl;
    var it = { id: S.nextId++, base: base, slot: B.slot, tier: tier, ilvl: L, rar: rar, name: itemName(base, tier), aff: [] };
    if (B.fam) it.fam = B.fam;
    var n = D.RARITIES[rar].affixes;
    var pool = D.AFFIX_IDS.slice();
    for (var i = 0; i < n && pool.length; i++) {
      var k = Math.floor(rand(S) * pool.length);
      var id = pool.splice(k, 1)[0];
      var A = D.AFFIXES[id];
      var v = rRange(S, A.lo, A.hi) * D.affixScale(id, L);
      it.aff.push([id, Math.round(v * 1000) / 1000]);
    }
    return it;
  }
  // stats of an item; fam: the wearer's armour family (own family: +famBonus armour)
  function itemStats(it, fam) {
    var G = D.GEAR, L = ilvlOf(it), m = D.RARITIES[it.rar].mult, B = D.BASES[it.base];
    var s = { dmin: 0, dmax: 0, interval: 0, armour: 0, block: 0, mana: 0, power: 0, hp: 0,
      crit: 0, haste: 0, accuracy: 0, evasion: 0 };
    if (B.slot === 'weapon') {
      var avg = D.gearAt('wDps', L) * B.interval * m * (B.twoHand ? C.twoHand : 1);
      s.dmin = avg * (1 - G.wSpread); s.dmax = avg * (1 + G.wSpread); s.interval = B.interval;
    } else if (it.base === 'dirk') {
      var a2 = D.gearAt('wDps', L) * C.offInterval * G.dirkShare * m;
      s.dmin = a2 * (1 - G.wSpread); s.dmax = a2 * (1 + G.wSpread); s.interval = C.offInterval;
    } else if (it.base === 'shield') {
      s.armour = D.gearAt('armour', L) * G.armShare.offhand * m; s.block = G.shieldBlock;
    } else if (it.base === 'censer' || it.base === 'grimoire') {
      s.mana = D.gearAt('censerMana', L) * m; s.power = D.gearAt('censerPow', L) * m;
    } else if (it.base === 'relic') {
      s.armour = D.gearAt('armour', L) * G.armShare.relic * m; s.mana = D.gearAt('censerMana', L) * m;
    } else if (it.base === 'quiver') {
      s.accuracy = G.quiverAcc; s.power = D.gearAt('quiverPow', L) * m;
    } else if (B.slot === 'ring') {
      s.power = D.gearAt('censerPow', L) * G.ringPow * m; s.hp = D.affixScale('hp', L) * G.ringHp * m;
    } else if (B.slot === 'neck') {
      s.power = D.gearAt('censerPow', L) * G.neckPow * m; s.hp = D.affixScale('hp', L) * G.neckHp * m;
    } else {
      s.armour = D.gearAt('armour', L) * G.armShare[B.slot] * m * (fam && B.fam === fam ? 1 + C.famBonus : 1);
    }
    for (var i = 0; i < it.aff.length; i++) s[it.aff[i][0]] += it.aff[i][1];
    return s;
  }
  // sort/compare score; with a state, armour outside the class's family and gear it can't use count less
  function itemScore(it, S) {
    var v = D.gearAt('value', ilvlOf(it)) * D.RARITIES[it.rar].value + it.aff.length;
    if (S) {
      var B = D.BASES[it.base], K = D.CLASSES[S.cls], cl = baseClasses(B);
      if (B.fam && B.fam !== K.fam) v *= 0.75;
      if (cl && cl.indexOf(S.cls) < 0) v *= 0.1;
    }
    return v;
  }
  function itemValue(S, it) {
    var v = D.gearAt('value', ilvlOf(it)) * D.RARITIES[it.rar].value;
    return Math.max(1, Math.round(v * (S.people === 'human' ? 1 + C.humanSell : 1)));
  }
  function usable(S, it) {
    var B = D.BASES[it.base], cl = baseClasses(B);
    if (cl && cl.indexOf(S.cls) < 0) return false;
    return S.hero.lvl >= D.TIERS[it.tier - 1].lvl;
  }
  // the gear slot an item goes to (a ring: an empty ring slot, else the weaker ring)
  function gearSlotFor(S, it) {
    if (it.slot !== 'ring') return it.slot;
    if (!S.gear.ring1) return 'ring1';
    if (!S.gear.ring2) return 'ring2';
    return itemScore(S.gear.ring1, S) <= itemScore(S.gear.ring2, S) ? 'ring1' : 'ring2';
  }

  // ---- Buffs (elixirs) ----------------------------------------------------------------
  function buffs(S) {
    var out = {}, B = S.hero.buffs || {};
    for (var k in B) if (B[k].until > S.clock) out[k] = B[k];
    return out;
  }
  function nextBuffEnd(S) {
    var B = S.hero.buffs || {}, m = Infinity;
    for (var k in B) if (B[k].until > S.clock && B[k].until < m) m = B[k].until;
    return m;
  }

  // ---- Hero stats ---------------------------------------------------------------------
  function heroStats(S) {
    var L = S.hero.lvl, K = D.CLASSES[S.cls], P = S.people;
    var g = { armour: 0, block: 0, mana: 0, power: 0, hp: 0, crit: 0, haste: 0, accuracy: 0, evasion: 0 };
    var wpn = null, off = null;
    for (var i = 0; i < D.SLOTS.length; i++) {
      var it = S.gear[D.SLOTS[i]];
      if (!it) continue;
      var s = itemStats(it, K.fam);
      for (var k in g) g[k] += s[k];
      if (it.slot === 'weapon') wpn = s;
      if (it.base === 'dirk') off = s;
    }
    if (S.ench) for (var sl in S.ench) { var en = S.ench[sl]; if (en && D.ENCHANTS[sl]) g[D.ENCHANTS[sl].stat] += D.enchValue(sl, en.tier); }
    var bf = buffs(S), bDmg = 0, bArm = 0, bHaste = 0;
    for (var bk in bf) { var e = bf[bk]; if (e.stat === 'dmg') bDmg += e.v; else if (e.stat === 'armour') bArm += e.v; else if (e.stat === 'haste') bHaste += e.v; }
    var hpMul = K.hp * (P === 'human' ? 1 + C.humanHp : 1);
    var powMul = K.pow * (P === 'human' ? 1 + C.humanPow : 1);
    var maxHp = Math.round((C.heroHpBase + C.heroHpPerLvl * L) * hpMul + g.hp);
    var power = (C.heroPowBase + C.heroPowPerLvl * L) * powMul + g.power;
    var w = wpn || { dmin: 1, dmax: 2, interval: D.BASES[K.weapon].interval };
    var haste = g.haste + (S.cls === 'stalker' ? C.stalkHaste : 0) + bHaste;
    var wDps = (w.dmin + w.dmax) / 2 / w.interval;
    var st = {
      level: L, maxHp: maxHp, power: power,
      dmg: (K.dmg || 1) * (P === 'tiefling' ? 1 + C.tieflingDmg : 1) * (1 + bDmg),
      maxMana: K.caster ? Math.round(C.manaBase + C.manaPerLvl * L + g.mana) : 0,
      armour: g.armour * (1 + bArm),
      crit: C.baseCrit + g.crit + (S.cls === 'purse' ? C.purseCrit : 0) + (P === 'halfling' ? C.halflingCrit : 0),
      critMult: C.critMult + (P === 'gnome' ? C.gnomeCritMult : 0),
      haste: haste,
      accuracy: g.accuracy,
      evasion: g.evasion + (S.cls === 'stalker' ? C.stalkEva : 0) + (P === 'woodelf' ? C.elfEva : 0),
      block: g.block + (P === 'dwarf' ? C.dwarfBlock : 0),
      taken: S.cls === 'warden' ? C.wardenTaken : S.cls === 'lantern' ? C.lanternTaken : 1,
      healMul: P === 'halfling' ? 1 + C.halflingHeal : 1,
      wmin: w.dmin, wmax: w.dmax, wInterval: w.interval,
      interval: w.interval / (1 + haste),
      offMin: off ? off.dmin : w.dmin, offMax: off ? off.dmax : w.dmax,
      offInterval: C.offInterval / (1 + haste),
      pet: null
    };
    if (K.pet) {
      var Pf = D.PETS[(S.pet && S.pet.fam) || 'wolf'];
      st.pet = { kind: 'pet', fam: Pf.id, name: Pf.name, baseIvl: Pf.interval, interval: Pf.interval / (1 + haste), avg: wDps * Pf.interval,
        share: C.petShare * (Pf.share || 1), crit: Pf.crit, acc: Pf.acc, stagger: Pf.stagger };
    } else if (S.cls === 'hex') {
      st.pet = { kind: 'spirit', fam: 'spirit', name: D.SPIRIT.name, baseIvl: C.spiritInterval, interval: C.spiritInterval / (1 + haste),
        avg: wDps * C.spiritInterval, share: C.spiritShare, crit: 0, acc: 0, stagger: 0 };
    }
    return st;
  }

  // ---- New game -----------------------------------------------------------------------
  function newGame(o) {
    o = o || {};
    var cls = D.CLASSES[o.cls] ? o.cls : 'warden';
    var people = D.PEOPLES[o.people] ? o.people : 'human';
    if (!canPlay(cls, people)) people = D.CLASSES[cls].peoples[0];
    var seed = hashSeed(o.seed == null ? 12345 : o.seed);
    var S = {
      v: C.saveVersion, seed: seed, rng: seed, nextId: 1, clock: 0,
      name: String(o.name || 'Hero'), people: people, cls: cls, faction: D.PEOPLES[people].faction,
      hero: { lvl: 1, xp: 0, hp: 0, mana: 0, buffs: {} },
      gear: {}, items: [], bag: {}, coins: 0,
      trades: {}, tools: {}, ench: {},
      pet: D.CLASSES[cls].pet ? { fam: D.PETS[o.pet] ? o.pet : 'wolf', tamed: [] } : null,
      tasks: [],
      act: idleAct(),
      stats: { kills: 0, elites: 0, rares: 0, defeats: 0, streak: 0, bestStreak: 0, xp: 0, coins: 0, foodEaten: 0, potions: 0,
        gathered: 0, crafted: 0, fightTime: 0, got: {}, made: {}, rareKills: {}, collected: 0 },
      collection: {},
      settings: { autoEquip: true },
      guide: { step: 0, hidden: false },
      log: []
    };
    D.SLOTS.forEach(function (sl) { S.gear[sl] = null; });
    D.TRADE_IDS.forEach(function (t) { S.trades[t] = { lvl: 1, xp: 0 }; });
    D.TOOL_IDS.forEach(function (t) { S.tools[t] = 1; });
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
  function bestOf(S, table) {
    var best = null;
    for (var k in table) if ((S.bag[k] || 0) > 0 && (!best || table[k].heal > table[best].heal)) best = k;
    return best;
  }
  function bestFood(S) { return bestOf(S, D.FOODS); }
  function bestPotion(S) { return bestOf(S, D.POTIONS); }
  function foodCount(S) { var n = 0; for (var k in D.FOODS) n += S.bag[k] || 0; return n; }
  function potionCount(S) { var n = 0; for (var k in D.POTIONS) n += S.bag[k] || 0; return n; }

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
    var cap = tradeCap(S);
    T.xp += xp;
    while (T.lvl < C.maxLevel && T.lvl < cap && T.xp >= xpToNext(T.lvl)) {
      T.xp -= xpToNext(T.lvl); T.lvl++;
      ev(S, E, { type: 'tradeLevel', trade: trade, level: T.lvl });
      log(S, D.TRADES[trade].name + ' reached level ' + T.lvl + '.');
    }
    if (T.lvl >= C.maxLevel) T.xp = 0;
    else if (T.lvl >= cap && T.xp > xpToNext(T.lvl)) T.xp = xpToNext(T.lvl);   // capped: the bar stays full
  }

  // ---- Tasks ------------------------------------------------------------------------------
  function normTask(t) {
    if (!t || typeof t !== 'object') return null;
    var o = { type: t.type, count: t.count > 0 ? Math.floor(t.count) : null, done: 0 };
    if (t.type === 'fight') {
      var Z = zoneById(t.zone);
      if (!Z) return null;
      o.zone = t.zone; o.foeLvl = t.foeLvl || null;
      if (t.foe != null && Z.foes[t.foe]) o.foe = t.foe;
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
    if (i === 0) S.act = idleAct();
    return { ok: true };
  }
  function clearTasks(S) { S.tasks = []; S.act = idleAct(); return { ok: true }; }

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
    var Z = zoneById(task.zone), L = S.hero.lvl;
    var elite = task.elite === 'only' ||
      (task.elite === 'auto' && L >= Z.max - C.eliteFromTop && rand(S) < C.eliteChance);
    if (elite) return { def: Z.elite, kind: 'elite', lvl: Z.elite.lvl, zone: Z };
    if (task.elite !== 'only' && !S.noRare && Z.rares.length && task.foe == null && !task.foeLvl && rand(S) < C.rareChance) {
      var r = rPick(S, Z.rares);
      if (L >= r.lvl - C.rareFrom) return { def: r, kind: 'rare', lvl: r.lvl, zone: Z };
    }
    var lvl, def;
    if (task.foe != null && Z.foes[task.foe]) { def = Z.foes[task.foe]; lvl = clamp(L, def.lvl, def.max); }
    else {
      if (task.foeLvl) lvl = clamp(task.foeLvl, Z.min, Z.max);
      else lvl = clamp(clamp(L, Z.min, Z.max) + rWeighted(S, C.foeSpread) - 1, Z.min, Z.max);
      def = coverDef(Z, lvl);
    }
    return { def: def, kind: 'normal', lvl: lvl, zone: Z };
  }
  // a live foe from a zone def; kind normal | elite | rare
  function makeFoe(def, Z, kind, lvl) {
    var fs = foeStats({ lvl: lvl, sizeK: def.sizeK }, kind === 'elite', kind === 'rare');
    return {
      nm: def.nm, title: def.title || null, roster: def.src === 'extras' ? null : (def.roster || Z.roster), extras: def.src === 'extras',
      kit: def.kit, sizeK: def.sizeK, lvl: fs.lvl, elite: kind === 'elite', rare: kind === 'rare', rareId: kind === 'rare' ? def.id : null,
      fi: kind === 'normal' ? def.i : null, zone: Z.id,
      hp: fs.hp, maxHp: fs.maxHp, interval: fs.interval, dmin: fs.dmin, dmax: fs.dmax, armour: fs.armour
    };
  }
  function spawnFoe(S, E) {
    var task = S.tasks[0];
    var p = pickFoe(S, task);
    var foe = makeFoe(p.def, p.zone, p.kind, p.lvl);
    S.act = { phase: 'approach', left: C.approachTime, tm: {}, foe: foe,
      f: { swings: 0, hits: 0, casts: 0, shots: 0, kindle: 0, first: true, bleed: null, curse: null, eatCd: 0, potCd: 0, mendCd: 0,
        ward: 0, aegis: false, sundered: false, freeLeft: 0, t: 0 } };
    var st = heroStats(S);
    if (st.maxMana && S.hero.mana > st.maxMana) S.hero.mana = st.maxMana;
    ev(S, E, { type: 'spawn', who: 'foe', foe: viewFoe(foe) });
    if (foe.rare) log(S, 'A rare beast appears: ' + foe.title + '!');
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
    if (st.pet) A.tm.pet = C.firstSwing + st.pet.interval / 2;
    ev(S, E, { type: 'engage', who: 'foe', heroHp: Math.round(S.hero.hp) });
  }

  // one strike by the hero (or its pet); returns the damage dealt (0 on a miss)
  function heroStrike(S, E, st, o) {
    var A = S.act, foe = A.foe, H = S.hero;
    var hc = hitChance(H.lvl, foe.lvl, st.accuracy + (o.acc || 0), 0);
    if (!o.noMiss && rand(S) >= hc) {
      ev(S, E, { type: 'miss', who: 'hero', hand: o.hand, special: o.special || null });
      return 0;
    }
    var power = st.power;
    if (S.people === 'orc' && H.hp < C.orcRageBelow * st.maxHp) power *= 1 + C.orcRage;
    var raw = rRange(S, o.min, o.max) + power * o.ivl / C.powerDivisor;
    raw *= o.mult * st.dmg;
    if (S.cls === 'reaver') raw *= 1 + C.rageMax * clamp(1 - H.hp / st.maxHp, 0, 1);
    var crit = o.crit || rand(S) < st.crit + (o.critAdd || 0);
    if (crit) raw *= st.critMult;
    raw *= 1 - armourReduction(foe.armour, H.lvl);
    var dmg = Math.max(1, Math.round(raw));
    foe.hp -= dmg;
    ev(S, E, { type: crit ? 'crit' : 'hit', who: 'hero', target: 'foe', amount: dmg, hand: o.hand,
      special: o.special || null, foeHp: Math.max(0, foe.hp) });
    return dmg;
  }
  function heal(S, E, st, amount, source) {
    var H = S.hero, h = Math.min(amount, st.maxHp - H.hp);
    if (h <= 0) return 0;
    H.hp += h;
    ev(S, E, { type: 'heal', who: 'hero', source: source, amount: Math.round(h), heroHp: Math.round(H.hp) });
    return h;
  }

  function heroAttack(S, E, free) {
    var A = S.act, f = A.f, st = heroStats(S), H = S.hero, cls = S.cls;
    var o = { min: st.wmin, max: st.wmax, ivl: st.wInterval, mult: 1, hand: 'main' };
    var first = f.first;
    if (f.first) { f.first = false; if (cls === 'purse') { o.crit = true; o.noMiss = true; o.special = 'Opening Strike'; } }
    if (cls === 'warden') {
      f.swings++;
      if (f.swings % C.slamEvery === 0) { o.mult = C.slamMult; o.special = 'Shield Slam'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (cls === 'pyro' || cls === 'hex') {
      var cost = cls === 'pyro' ? C.castCost : C.hexCost;
      if (H.mana >= cost) {
        H.mana -= cost;
        f.casts++;
        o.hand = 'cast';
        if (cls === 'pyro') {
          o.mult = 1 + C.kindleStep * f.kindle;
          if (f.casts % C.cinderEvery === 0) { o.mult *= C.cinderMult; o.special = 'Cinderfall'; }
          ev(S, E, { type: 'cast', who: 'hero', special: o.special || null, kindle: f.kindle, mana: H.mana });
          f.kindle = Math.min(C.kindleMax, f.kindle + 1);
        } else {
          o.hex = true;
          ev(S, E, { type: 'cast', who: 'hero', special: null, kindle: 0, mana: H.mana, hex: true });
        }
      } else {
        o.mult = C.emptyStaff;
        o.special = null;
        ev(S, E, { type: 'swing', who: 'hero', hand: 'main', weak: true });
      }
    } else if (cls === 'stalker') {
      f.shots++;
      if (free) o.special = 'Free Shot';
      if (f.shots % C.aimedEvery === 0) { o.mult = C.aimedMult; o.noMiss = true; o.special = 'Aimed Shot'; }
      o.hand = 'shot';
      ev(S, E, { type: 'swing', who: 'hero', hand: 'shot', special: o.special || null, free: !!free });
    } else if (cls === 'lantern') {
      f.swings++;
      if (f.swings % C.smiteEvery === 0) { o.mult = C.smiteMult; o.noMiss = true; o.special = 'Smite'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (cls === 'vow') {
      f.swings++;
      if (f.swings % C.judgeEvery === 0) { o.mult = C.judgeMult; o.special = 'Judgement'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (cls === 'reaver') {
      f.swings++;
      if (f.swings % C.sunderEvery === 0) { o.mult = C.sunderMult; o.special = 'Sundering Blow'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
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
      if (cls === 'purse' && f.hits % C.bleedEvery === 0) {
        var total = dmg * C.bleedShare + (f.bleed ? f.bleed.per * f.bleed.left : 0);
        var ticks = Math.round(C.bleedTime);
        f.bleed = { left: ticks, per: total / ticks };
        A.tm.bleed = 1;
        ev(S, E, { type: 'special', who: 'hero', name: 'Bleed' });
      }
      if (o.hex) {
        var tot = dmg * C.hexShare + (f.curse ? f.curse.per * f.curse.left : 0), n = Math.round(C.hexTime);
        f.curse = { left: n, per: tot / n };
        if (A.tm.dot == null) A.tm.dot = 1;
      }
      if (o.special === 'Sundering Blow' && !f.sundered) {
        f.sundered = true; A.foe.armour *= 1 - C.sunderArmour;
        ev(S, E, { type: 'sunder', who: 'foe', armour: Math.round(A.foe.armour) });
      }
      if (cls === 'vow') heal(S, E, st, dmg * C.mercyShare, 'Vow of Mercy');
    }
    // Dragon Breath: the first strike of each fight is followed by a gout of flame
    if (first && S.people === 'dragonborn' && A.foe.hp > 0) {
      ev(S, E, { type: 'special', who: 'hero', name: 'Dragon Breath' });
      heroStrike(S, E, st, { min: st.wmin, max: st.wmax, ivl: st.wInterval, mult: C.breathMult, hand: 'breath', noMiss: true, special: 'Dragon Breath' });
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
  // the Stalker's companion or the Hexbinder's Bound Spirit
  function petAttack(S, E) {
    var A = S.act, st = heroStats(S), P = st.pet;
    if (!P) return;
    ev(S, E, { type: 'swing', who: 'hero', hand: P.kind, pet: P.fam });
    var spr = D.GEAR.wSpread;
    var dmg = heroStrike(S, E, st, { min: P.avg * (1 - spr), max: P.avg * (1 + spr), ivl: P.baseIvl, mult: P.share, hand: P.kind,
      critAdd: P.crit, acc: P.acc, noMiss: P.kind === 'spirit' });
    if (dmg > 0 && P.stagger && A.tm.foe != null) { A.tm.foe += P.stagger; ev(S, E, { type: 'stagger', who: 'foe', dur: P.stagger }); }
    A.tm.pet = P.interval;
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
  // Withering Hex ticks; Soul Siphon heals
  function dotTick(S, E) {
    var A = S.act, c = A.f.curse;
    if (!c) { delete A.tm.dot; return; }
    var dmg = Math.max(1, Math.round(c.per));
    A.foe.hp -= dmg;
    c.left--;
    var st = heroStats(S), H = S.hero, h = Math.min(dmg * C.siphonShare, st.maxHp - H.hp);
    if (h > 0) H.hp += h;
    ev(S, E, { type: 'dot', who: 'hero', target: 'foe', name: 'Withering Hex', amount: dmg, heal: Math.round(Math.max(0, h) * 10) / 10,
      foeHp: Math.max(0, A.foe.hp), heroHp: Math.round(H.hp) });
    if (c.left <= 0) { A.f.curse = null; delete A.tm.dot; } else A.tm.dot = 1;
    checkFoeDead(S, E);
  }
  function foeAttack(S, E) {
    var A = S.act, foe = A.foe, H = S.hero, st = heroStats(S), f = A.f;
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
    var dmg = Math.max(1, Math.round(raw)), ward = 0;
    if (f.ward > 0) { ward = Math.min(f.ward, dmg); f.ward -= ward; dmg -= ward; ward = Math.round(ward); }
    H.hp -= dmg;
    ev(S, E, { type: blocked ? 'block' : 'hit', who: 'foe', target: 'hero', amount: dmg, veil: veil, ward: ward, heroHp: Math.max(0, H.hp) });
    if (H.hp <= 0) { heroDefeat(S, E); return; }
    // Aegis: once a fight, a ward
    if (S.cls === 'vow' && !f.aegis && H.hp < C.aegisBelow * st.maxHp) {
      f.aegis = true; f.ward = C.aegisShare * st.maxHp;
      ev(S, E, { type: 'special', who: 'hero', name: 'Aegis' });
      ev(S, E, { type: 'ward', who: 'hero', amount: Math.round(f.ward) });
    }
    // Mending Light: a quarter of the mana for a fifth of the health
    if (S.cls === 'lantern' && f.mendCd <= 0 && H.hp < C.mendBelow * st.maxHp && H.mana >= C.mendCost * st.maxMana) {
      H.mana -= C.mendCost * st.maxMana; f.mendCd = C.mendCd;
      ev(S, E, { type: 'special', who: 'hero', name: 'Mending Light' });
      heal(S, E, st, C.mendHeal * st.maxHp, 'Mending Light');
    }
    if (H.hp < C.potBelow * st.maxHp && f.potCd <= 0) {
      var pk = bestPotion(S);
      if (pk) { drink(S, E, pk, st); f.potCd = C.potCd; }
    }
    if (H.hp < C.eatInFightBelow * st.maxHp && f.eatCd <= 0) {
      var k = bestFood(S);
      if (k) {
        eat(S, E, k, st);
        f.eatCd = C.eatCd;
        if (A.tm.hero != null) A.tm.hero += C.eatDelay;
      }
    }
  }
  function eat(S, E, k, st) {
    var H = S.hero, heal2 = Math.min(D.FOODS[k].heal * st.healMul, st.maxHp - H.hp);
    H.hp += heal2;
    bagAdd(S, k, -1);
    S.stats.foodEaten++;
    ev(S, E, { type: 'eat', who: 'hero', food: k, amount: Math.round(heal2), heroHp: Math.round(H.hp) });
  }
  function drink(S, E, k, st) {
    var H = S.hero, h = Math.min(D.POTIONS[k].heal * st.healMul, st.maxHp - H.hp);
    H.hp += h;
    bagAdd(S, k, -1);
    S.stats.potions++;
    ev(S, E, { type: 'drink', who: 'hero', potion: k, amount: Math.round(h), heroHp: Math.round(H.hp) });
  }
  function checkFoeDead(S, E) {
    var A = S.act;
    if (!A.foe || A.foe.hp > 0 || A.phase === 'loot') return;
    var foe = A.foe, task = S.tasks[0], H = S.hero;
    ev(S, E, { type: 'foeDeath', who: 'foe', foe: viewFoe(foe), fightTime: Math.round(A.f.t * 100) / 100, heroHp: Math.round(H.hp) });
    S.stats.streak++; if (S.stats.streak > S.stats.bestStreak) S.stats.bestStreak = S.stats.streak;
    grantKill(S, E, foe);
    if (task) task.done++;
    A.phase = 'loot'; A.left = C.lootTime; A.tm = {}; A.f.bleed = null; A.f.curse = null;
  }
  // a won fight's rewards (also used offline for rare beasts)
  function grantKill(S, E, foe) {
    var H = S.hero;
    S.stats.kills++;
    if (foe.elite) { S.stats.elites++; log(S, 'Slew the elite ' + foe.nm + '.'); }
    if (foe.rare) {
      S.stats.rares++; S.stats.rareKills[foe.rareId] = (S.stats.rareKills[foe.rareId] || 0) + 1;
      log(S, 'Slew the rare beast ' + foe.title + '.');
    }
    var xp = Math.round(foeXp(foe.lvl, foe.elite, foe.rare) * gapScale(H.lvl, foe.lvl) * xpBonus(S));
    ev(S, E, { type: 'xp', who: 'hero', amount: xp });
    gainXp(S, E, xp);
    rollLoot(S, E, foe);
  }
  function heroDefeat(S, E) {
    var A = S.act;
    S.hero.hp = 0;
    S.stats.defeats++; S.stats.streak = 0;
    ev(S, E, { type: 'heroDefeat', who: 'hero', foe: viewFoe(A.foe) });
    log(S, 'Defeated by ' + (A.foe.elite ? 'the elite ' : A.foe.rare ? '' : 'a ') + (A.foe.title || A.foe.nm) + '.');
    A.phase = 'recover'; A.left = C.recoverTime; A.tm = {}; A.foe = null;
    ev(S, E, { type: 'recover', who: 'hero', dur: C.recoverTime });
  }

  // ---- Loot ------------------------------------------------------------------------------
  var DROP_SLOTS = { weapon: 1, offhand: 1, head: 1, chest: 1, legs: 1, hands: 1, feet: 1, ring: 1, neck: 0.5 };
  function foeKind(foe) { return foe.rare ? 'rare' : (foe.elite || foe.boss) ? 'elite' : 'normal'; }
  // The exact drop table of a foe: zone (id or zone) and a foe (a def of the zone: foes[i], elite, rares[j]; or a
  // live / view foe with name|nm, lvl, elite, rare). Chances are 0..1; n: how many when it drops.
  function foeDrops(zone, foe) {
    var Z = typeof zone === 'string' ? zoneById(zone) : zone;
    var kind = foeKind(foe), F = foe.lvl, nm = foe.nm || foe.name;
    var i = foe.fi != null ? foe.fi : foe.i != null ? foe.i : -1;
    if (kind === 'normal' && i < 0) for (var j = 0; j < Z.foes.length; j++) if (Z.foes[j].nm === nm) i = j;
    if (i < 0) i = 0;
    var cm = kind === 'elite' ? C.eliteCoins : kind === 'rare' ? C.rareCoins : 1;
    var T = { kind: kind, lvl: F, zone: Z.id,
      coins: [Math.round(C.coinMin[0] + C.coinMin[1] * F) * cm, Math.round(C.coinMax[0] + C.coinMax[1] * F) * cm],
      goods: [], ess: null, gear: null, collectibles: [], xp: foeXp(F, kind === 'elite', kind === 'rare') };
    var G = Z.goods, n = G.length;
    G.forEach(function (g, gi) {
      var ch, k = 1;
      if (kind === 'normal') ch = n === 1 ? C.goodsChance : gi === i % n ? C.goodsChance * 0.7 : C.goodsChance * 0.3 / (n - 1);
      else { ch = 1; k = kind === 'rare' ? 3 : 1; }
      T.goods.push({ key: g, name: D.MATS[g].name, chance: ch, n: k });
    });
    var t = D.tierFor(F), ek = 'ess' + t;
    T.ess = { key: ek, name: D.MATS[ek].name, chance: kind === 'normal' ? C.essChance : kind === 'elite' ? C.eliteEssChance : 1, n: kind === 'rare' ? 2 : 1 };
    var W = D.RARITY_WEIGHTS[kind], ws = W.reduce(function (a, b) { return a + b; }, 0), ss = 0, s;
    for (s in DROP_SLOTS) ss += DROP_SLOTS[s];
    var slots = {}; for (s in DROP_SLOTS) slots[s] = DROP_SLOTS[s] / ss;
    T.gear = { chance: kind === 'normal' ? C.gearChance : kind === 'elite' ? C.eliteGearChance : C.rareGearChance, ilvl: Math.min(C.maxLevel, F), tier: t,
      rarity: W.map(function (w) { return w / ws; }), slots: slots };
    var CO = D.COLLECTIBLES;
    function col(key, ch) { T.collectibles.push({ key: key, name: CO[key].name, kind: CO[key].kind, chance: ch }); }
    if (kind === 'normal') col(Z.mount, C.mountChance);
    else if (kind === 'elite') { col(Z.trophy, C.eliteTrophy); col(Z.mount, C.eliteMount); }
    else { var rid = foe.rareId || foe.id; if (rid && CO[rid]) col(rid, C.rareTrophy); col(Z.mount, C.rareMount); }
    return T;
  }
  // a random item for this hero from a zone: kind normal|elite|rare (or true = elite), ilvl (default the zone's first level)
  function rollGear(S, Z, kind, ilvl) {
    if (kind === true) kind = 'elite'; else if (!kind) kind = 'normal';
    var L = Math.min(C.maxLevel, ilvl || Z.min), K = D.CLASSES[S.cls];
    var rar = rWeighted(S, D.RARITY_WEIGHTS[kind]);
    var keys = Object.keys(DROP_SLOTS), slot = keys[rWeighted(S, keys.map(function (k) { return DROP_SLOTS[k]; }))], base;
    if (slot === 'weapon' || slot === 'offhand') {
      var cls = rand(S) < 0.75 ? S.cls : rPick(S, D.CLASS_IDS);
      base = D.CLASSES[cls][slot] || D.CLASSES[cls].weapon;
    } else if (slot === 'ring') base = 'ring';
    else if (slot === 'neck') base = 'amulet';
    else {
      var fam = rand(S) < 0.75 ? K.fam : rPick(S, D.FAMILY_IDS);
      base = D.FAMILIES[fam].bases[slot];
    }
    return makeItem(S, base, D.tierFor(L), rar, L);
  }
  function collect(S, E, key) {
    var Co = D.COLLECTIBLES[key];
    var c = S.collection[key] || (S.collection[key] = { n: 0, t: Math.round(S.clock) });
    c.n++;
    if (c.n === 1) { S.stats.collected++; log(S, 'Collected: ' + Co.name + '!'); }
    ev(S, E, { type: 'collect', who: 'hero', key: key, name: Co.name, kind: Co.kind, first: c.n === 1 });
    return { key: key, name: Co.name, kind: Co.kind };
  }
  function rollLoot(S, E, foe) {
    var Z = zoneById(foe.zone), T = foeDrops(Z, foe);
    var coins = rInt(S, T.coins[0], T.coins[1]);
    var loot = { type: 'loot', who: 'hero', coins: coins, goods: null, goodsList: [], ess: null, item: null, elite: !!foe.elite, rare: !!foe.rare,
      lvl: foe.lvl, collect: [] };
    S.coins += coins; S.stats.coins += coins;
    for (var i = 0; i < T.goods.length; i++) {
      var g = T.goods[i];
      if (rand(S) < g.chance) { bagAdd(S, g.key, g.n); loot.goodsList.push({ key: g.key, n: g.n }); }
    }
    loot.goods = loot.goodsList[0] || null;
    if (rand(S) < T.ess.chance) { bagAdd(S, T.ess.key, T.ess.n); loot.ess = { key: T.ess.key, n: T.ess.n }; }
    if (rand(S) < T.gear.chance) loot.item = addItem(S, E, rollGear(S, Z, T.kind, T.gear.ilvl));
    for (var c = 0; c < T.collectibles.length; c++) if (rand(S) < T.collectibles[c].chance) loot.collect.push(collect(S, E, T.collectibles[c].key));
    ev(S, E, loot);
  }
  // put a new item in the bag (or wear it, or sell it if the bag is full); returns a view of what happened
  function addItem(S, E, it) {
    var res = { id: it.id, name: it.name, rar: it.rar, tier: it.tier, ilvl: it.ilvl, slot: it.slot, base: it.base, to: 'bag' };
    if (it.rar >= 2) log(S, 'Found ' + D.RARITIES[it.rar].name + ' ' + it.name + '.');
    if (S.settings.autoEquip && usable(S, it)) {
      var gs = gearSlotFor(S, it), cur = S.gear[gs];
      if (!cur || itemScore(it, S) > itemScore(cur, S)) {
        S.gear[gs] = it;
        res.to = 'worn'; res.gearSlot = gs;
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
    var hero = 1 + C.heroTradeSpeed * Math.max(0, S.hero.lvl - C.heroTradeFrom);
    var gnome = T.kind === 'craft' && S.people === 'gnome' ? 1 + C.gnomeCraft : 1;
    return base * Math.pow(C.toolMult, toolT - 1) / (1 + C.tradeSpeedPerLvl * over) / hero / gnome;
  }
  function startGather(S, E) {
    var t = S.tasks[0], N = D.NODES[t.node];
    S.act = { phase: 'gather', left: Infinity, tm: { act: actionTime(S, N.trade, N.lvl) }, foe: null, f: null, node: N.id };
    ev(S, E, { type: 'gatherStart', trade: N.trade, node: N.id, dur: S.act.tm.act });
  }
  function doGather(S, E) {
    var t = S.tasks[0], N = D.NODES[t.node], P = S.people;
    var n = 1, bonusP = 0;
    if (N.trade === 'mining' && P === 'dwarf') bonusP = C.dwarfOre;
    else if (N.trade === 'skinning' && P === 'orc') bonusP = C.orcSkin;
    else if (N.trade === 'herbalism' && P === 'woodelf') bonusP = C.elfHerb;
    if (bonusP && rand(S) < bonusP) n = 2;
    bagAdd(S, N.out, n);
    S.stats.gathered += n;
    S.stats.got[N.out] = (S.stats.got[N.out] || 0) + n;
    var e = ev(S, E, { type: 'gather', trade: N.trade, node: N.id, out: N.out, n: n, bonus: n > 1 });
    if (N.trade === 'mining' && rand(S) < C.gemChance) {
      var gk = 'gem' + N.tier;
      bagAdd(S, gk, 1); S.stats.got[gk] = (S.stats.got[gk] || 0) + 1;
      e.gem = gk;
    }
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
    var t = S.tasks[0], R = D.RECIPES[t.recipe], P = S.people;
    if (!bagHas(S, R.ins)) { endTask(S, E, 'materials'); startTask(S, E); return; }
    var kept = P === 'dragonborn' && (R.trade === 'smithing' || R.trade === 'jewelcrafting') && rand(S) < C.dragonKeep;
    if (!kept) for (var k in R.ins) bagAdd(S, k, -R.ins[k]);
    var over = Math.max(0, S.trades[R.trade].lvl - R.lvl);
    var e = { type: 'craft', trade: R.trade, recipe: R.id, out: null };
    if (kept) e.kept = true;
    var xp = recipeXp(R);
    var burn = Math.max(0, C.burnBase - C.burnPerLvl * over) * (P === 'halfling' ? C.halflingBurn : 1);
    if (R.burn && rand(S) < burn) {
      bagAdd(S, 'burnt', 1); e.out = 'burnt'; e.burnt = true; xp = Math.round(xp * 5) / 10;
    } else if (R.out) {
      var n = 1;
      if (R.brew && P === 'tiefling' && rand(S) < C.tieflingBrew) n = 2;
      bagAdd(S, R.out, n); e.out = R.out; if (n > 1) { e.n = n; e.bonus = true; }
    } else if (R.tool) {
      if ((S.tools[R.tool] || 1) < R.tier) S.tools[R.tool] = R.tier;
      e.out = R.tool; e.tier = R.tier;
    } else if (R.base) {
      var it = makeItem(S, R.base, R.tier, craftRarity(S, over), R.lvl);
      e.item = addItem(S, E, it);
    } else if (R.ench) {
      S.ench[R.ench.slot] = { tier: R.tier, stat: R.ench.stat };
      e.out = 'ench'; e.ench = { slot: R.ench.slot, stat: R.ench.stat, tier: R.tier, value: D.enchValue(R.ench.slot, R.tier) };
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

  // ---- Using items from the bag --------------------------------------------------------------
  // food and potions heal now; an elixir starts (or replaces, if not weaker) its buff for an hour of game time
  function useItem(S, key) {
    if (!(S.bag[key] > 0)) return { ok: false, why: 'none' };
    var st = heroStats(S), E = [];
    if (D.FOODS[key] || D.POTIONS[key]) {
      if (S.hero.hp >= st.maxHp) return { ok: false, why: 'full health' };
      if (D.FOODS[key]) eat(S, E, key, st); else drink(S, E, key, st);
      return { ok: true, events: E };
    }
    var X = D.ELIXIRS[key];
    if (X) {
      if (S.hero.lvl < D.TIERS[X.tier - 1].lvl) return { ok: false, why: 'level' };
      var cur = buffs(S)[X.kind];
      if (cur && cur.v > X.v) return { ok: false, why: 'stronger active' };
      S.hero.buffs = S.hero.buffs || {};
      S.hero.buffs[X.kind] = { kind: X.kind, stat: X.stat, v: X.v, tier: X.tier, key: key, until: S.clock + X.dur };
      bagAdd(S, key, -1);
      var e = ev(S, E, { type: 'buff', who: 'hero', kind: X.kind, key: key, v: X.v, until: S.clock + X.dur });
      clampVitals(S);
      return { ok: true, events: E, buff: e };
    }
    return { ok: false, why: 'cannot use' };
  }
  function pruneBuffs(S, E) {
    var B = S.hero.buffs;
    if (!B) return;
    for (var k in B) if (B[k].until <= S.clock) { delete B[k]; ev(S, E, { type: 'buffEnd', who: 'hero', kind: k }); clampVitals(S); }
  }
  function setPet(S, fam) {
    if (!D.CLASSES[S.cls].pet) return { ok: false, why: 'no companion' };
    if (!D.PETS[fam]) return { ok: false, why: 'unknown' };
    if (!S.pet) S.pet = { fam: fam, tamed: [] };
    S.pet.fam = fam;
    return { ok: true };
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
  var ORDER = ['free', 'hero', 'off', 'pet', 'bleed', 'dot', 'foe', 'act'];
  function advance(S, h) {
    var A = S.act;
    S.clock += h;
    if (A.left !== Infinity) A.left -= h;
    for (var k in A.tm) A.tm[k] -= h;
    if (A.f) {
      A.f.eatCd -= h; A.f.potCd -= h; A.f.mendCd -= h;
      if (A.phase === 'fight') { A.f.t += h; S.stats.fightTime += h; }
      if ((A.phase === 'fight' || A.phase === 'approach') && D.CLASSES[S.cls].caster) {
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
    else if (k === 'pet') petAttack(S, E);
    else if (k === 'bleed') bleedTick(S, E);
    else if (k === 'dot') dotTick(S, E);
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
    pruneBuffs(S, E);
    guideTick(S, E);
    return E;
  }

  // ---- First steps guide (D.GUIDE) ------------------------------------------------------------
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
  function guideView(S) {
    var G = S.guide || { step: 0, hidden: false }, L = D.GUIDE, g = L[G.step] || null;
    var r = g ? guideCount(S, g.check) : [0, 0];
    return { step: G.step, total: L.length, done: G.step >= L.length, hidden: !!G.hidden, goal: g, have: Math.min(r[0], r[1]), need: r[1] };
  }
  function guideHide(S, hide) { if (!S.guide) S.guide = { step: 0, hidden: false }; S.guide.hidden = hide !== false; return { ok: true }; }

  // ---- View -------------------------------------------------------------------------------------
  function viewFoe(foe) {
    if (!foe) return null;
    return { name: foe.nm, title: foe.title || null, roster: foe.roster, extras: !!foe.extras, kit: foe.kit, sizeK: foe.sizeK, lvl: foe.lvl,
      elite: foe.elite, rare: !!foe.rare, rareId: foe.rareId || null, hp: Math.max(0, Math.round(foe.hp)), maxHp: foe.maxHp, zone: foe.zone };
  }
  function view(S) {
    var st = heroStats(S), A = S.act;
    return {
      phase: A.phase, phaseLeft: A.left === Infinity ? null : A.left,
      task: S.tasks[0] || null, queue: S.tasks.slice(1),
      foe: viewFoe(A.foe),
      hero: { name: S.name, cls: S.cls, people: S.people, faction: S.faction, lvl: S.hero.lvl, xp: S.hero.xp, xpNext: xpToNext(S.hero.lvl),
        hp: Math.round(S.hero.hp), maxHp: st.maxHp, mana: Math.round(S.hero.mana), maxMana: st.maxMana },
      kindle: A.f ? A.f.kindle : 0, streak: S.stats.streak,
      ward: A.f ? Math.round(A.f.ward || 0) : 0, curse: A.f && A.f.curse ? Math.round(A.f.curse.per * A.f.curse.left) : 0,
      pet: st.pet ? { kind: st.pet.kind, fam: st.pet.fam, name: st.pet.name } : null,
      buffs: buffs(S),
      action: A.tm && A.tm.act != null ? { left: A.tm.act, node: A.node || null, recipe: A.recipe || null } : null,
      coins: S.coins, food: foodCount(S), potions: potionCount(S), clock: S.clock
    };
  }

  // ---- Gear actions -----------------------------------------------------------------------------
  function findItem(S, id) { for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return i; return -1; }
  function equip(S, id, slot) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    var it = S.items[i];
    if (!usable(S, it)) return { ok: false, why: 'cannot use' };
    var gs = it.slot === 'ring' && (slot === 'ring1' || slot === 'ring2') ? slot : gearSlotFor(S, it);
    var cur = S.gear[gs];
    S.items.splice(i, 1);
    S.gear[gs] = it;
    if (cur) S.items.push(cur);
    clampVitals(S);
    return { ok: true, slot: gs };
  }
  function unequip(S, slot) {
    if (slot === 'ring') slot = S.gear.ring1 ? 'ring1' : 'ring2';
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
        var cur = S.gear[gearSlotFor(S, it)], g = itemScore(it, S) - (cur ? itemScore(cur, S) : 0);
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
  var SALVAGE_MAT = { ore: 'bar', wood: 'plank', lea: 'leather', fibre: 'cloth', gem: 'gem' };
  // salvage: the item's refined material (bars for metal, planks, leather, cloth, gems) and essences of its tier
  function salvage(S, id) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    var it = S.items[i], n = D.SALVAGE_BARS[it.rar], B = D.BASES[it.base];
    var key = SALVAGE_MAT[B.mat || 'ore'] + it.tier, en = D.SALVAGE_ESS[it.rar], ek = 'ess' + it.tier;
    S.items.splice(i, 1);
    bagAdd(S, key, n);
    if (en) bagAdd(S, ek, en);
    return { ok: true, bars: n, key: key, ess: en, essKey: en ? ek : null };
  }

  // ---- Offline -----------------------------------------------------------------------------------
  function newSummary(S, req, secs) {
    return { requested: req, seconds: secs, capped: req > secs, xp: 0, lvlFrom: S.hero.lvl, lvlTo: S.hero.lvl,
      kills: 0, elites: 0, rares: 0, defeats: 0, coins: 0, goods: {}, items: [], food: {}, potions: {}, gathered: {}, crafted: {},
      used: {}, tradeXp: {}, tradeLevels: {}, collected: [], tasksDone: 0, ended: [], stoppedBy: null, idle: 0 };
  }
  function addTo(o, k, n) { o[k] = (o[k] || 0) + n; }
  function absorb(sum, E, S) {
    for (var i = 0; i < E.length; i++) {
      var e = E[i];
      switch (e.type) {
        case 'foeDeath': sum.kills++; if (e.foe.elite) sum.elites++; if (e.foe.rare) sum.rares++; break;
        case 'heroDefeat': sum.defeats++; break;
        case 'xp': sum.xp += e.amount; break;
        case 'loot':
          sum.coins += e.coins;
          if (e.goodsList) e.goodsList.forEach(function (g) { addTo(sum.goods, g.key, g.n); });
          else if (e.goods) addTo(sum.goods, e.goods.key, e.goods.n);
          if (e.ess) addTo(sum.goods, e.ess.key, e.ess.n);
          if (e.item) sum.items.push(e.item);
          break;
        case 'collect': sum.collected.push({ key: e.key, name: e.name, kind: e.kind }); break;
        case 'eat': addTo(sum.food, e.food, 1); break;
        case 'drink': addTo(sum.potions, e.potion, 1); break;
        case 'gather': addTo(sum.gathered, e.out, e.n); if (e.gem) addTo(sum.gathered, e.gem, 1); break;
        case 'craft':
          var R = D.RECIPES[e.recipe];
          if (!e.kept) for (var k in R.ins) addTo(sum.used, k, R.ins[k]);
          if (e.item) sum.items.push(e.item); else if (e.ench) addTo(sum.crafted, R.id, 1); else addTo(sum.crafted, e.out, e.n || 1);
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
  // eat (or drink) n of a table's kinds, best first; returns how many
  function consume(S, table, n, into, stat) {
    var keys = Object.keys(table).sort(function (a, b) { return table[b].heal - table[a].heal; }), done = 0;
    for (var i = 0; i < keys.length && n > 0; i++) {
      var m = Math.min(n, S.bag[keys[i]] || 0);
      if (m > 0) { bagAdd(S, keys[i], -m); addTo(into, keys[i], m); S.stats[stat] += m; n -= m; done += m; }
    }
    return done;
  }

  // one chunk of offline fighting by rate x time; returns seconds used
  function offlineFight(S, task, left, sum) {
    var chunk = Math.min(left, C.offlineChunk);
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
    c.noRare = true;                 // rare beasts are rolled below, kill by kill
    var sampleT = Math.min(chunk, C.offlineSample);
    var samp = newSummary(c, 0, 0), E = [];
    stepInner(c, sampleT, E, null);
    var drops = { normal: [], elite: [] }, i;
    for (i = 0; i < E.length; i++) if (E[i].type === 'loot' && E[i].item) drops[E[i].elite ? 'elite' : 'normal'].push(E[i].lvl);
    absorb(samp, E, null);
    if (samp.kills === 0) {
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
    var foodRate = 0, potRate = 0, fk;
    for (fk in samp.food) foodRate += samp.food[fk] / sampleT;
    for (fk in samp.potions) potRate += samp.potions[fk] / sampleT;
    var have = foodCount(S);
    if (foodRate > 0 && foodRate * t > have) { t = have / foodRate; starve = true; done = false; }
    // the stretch ends at a level-up, so the next one is sampled at the new level (foes and stats move with it)
    var xpRate = samp.xp / sampleT, toLvl = xpToNext(S.hero.lvl) - S.hero.xp;
    if (xpRate > 0 && isFinite(toLvl)) {
      var tl = Math.max(C.offlineMinStretch, toLvl / xpRate);
      if (tl < t) { t = tl; starve = false; done = false; }
    }
    var f = t / sampleT;
    var kills = task.count && done ? task.count - task.done : sRound(S, samp.kills * f);
    var elites = Math.min(kills, sRound(S, samp.elites * f));
    sum.kills += kills; sum.elites += elites; sum.defeats += sRound(S, samp.defeats * f);
    S.stats.kills += kills; S.stats.elites += elites;
    task.done += kills;
    var coins = Math.round(samp.coins * f);
    S.coins += coins; S.stats.coins += coins; sum.coins += coins;
    for (var g in samp.goods) { var gn = sRound(S, samp.goods[g] * f); bagAdd(S, g, gn); addTo(sum.goods, g, gn); }
    consume(S, D.FOODS, starve ? have : Math.min(have, sRound(S, foodRate * t)), sum.food, 'foodEaten');
    consume(S, D.POTIONS, Math.min(potionCount(S), sRound(S, potRate * t)), sum.potions, 'potions');
    // drops, rolled with the save's own RNG at the levels of the sample's drops
    var Z = zoneById(task.zone), E2 = [];
    var nd = sRound(S, drops.normal.length * f), ne = sRound(S, drops.elite.length * f);
    for (i = 0; i < nd; i++) sum.items.push(addItem(S, E2, rollGear(S, Z, 'normal', rPick(S, drops.normal))));
    for (i = 0; i < ne; i++) sum.items.push(addItem(S, E2, rollGear(S, Z, 'elite', rPick(S, drops.elite))));
    // collectibles and rare beasts, kill by kill
    var nTab = foeDrops(Z, Z.foes[0]), eTab = foeDrops(Z, Z.elite), E3 = [], k2, c2;
    for (i = 0; i < kills; i++) {
      var tab = i < elites ? eTab : nTab;
      for (c2 = 0; c2 < tab.collectibles.length; c2++) if (rand(S) < tab.collectibles[c2].chance) collect(S, E3, tab.collectibles[c2].key);
      if (i >= elites && task.elite !== 'only' && task.foe == null && !task.foeLvl && Z.rares.length && rand(S) < C.rareChance) {
        var r = rPick(S, Z.rares);
        if (S.hero.lvl < r.lvl - C.rareFrom) continue;
        if (S.hero.lvl >= r.lvl - 2) { grantKill(S, E3, makeFoe(r, Z, 'rare', r.lvl)); sum.kills++; sum.rares++; }
        else { S.stats.defeats++; sum.defeats++; }
      }
    }
    for (k2 = 0; k2 < E3.length; k2++) if (E3[k2].type === 'xp' || E3[k2].type === 'loot' || E3[k2].type === 'collect') absorb(sum, [E3[k2]], null);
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
        // a stretch ends where an elixir runs out, so the buff is not counted past its hour
        var lim = left, nb = nextBuffEnd(S) - S.clock;
        if (nb > 1 && nb < lim) lim = nb;
        var sampled = Math.min(lim, C.offlineChunk) >= C.offlineSample;
        left -= offlineFight(S, task, lim, sum);
        if (sampled) { var st = heroStats(S); S.hero.hp = st.maxHp; S.hero.mana = st.maxMana; }
      } else {
        var E = [];
        var used = stepInner(S, left, E, { stopOnTaskChange: true });
        absorb(sum, E, S);
        left -= Math.max(used, 1e-6);
      }
      pruneBuffs(S, []);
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
    if (o.act) o.act.left = S.act.left === Infinity ? -1 : S.act.left;
    delete o.noRare;
    return JSON.stringify({ format: 'depthcrawl-afk', v: C.saveVersion, state: o });
  }
  // v1 -> v2: every v1 id (classes, peoples, zones, tiers 1-5, items, recipes, nodes) still exists, so the migration
  // only adds: item levels (= the tier's level: same stats as before), armour family, ring and neck slots, new trades
  // and tools at 1, enchants, buffs, the Stalker's wolf, faction, collection, new stats; hero XP past the new curve's
  // next level is trimmed to just below it (a v1 hero at the old cap of 20 keeps level 20 and can go on).
  function migrate(S, v) {
    if (v < 2) {
      var all = S.items.slice();
      for (var sl in S.gear) if (S.gear[sl]) all.push(S.gear[sl]);
      all.forEach(function (it) {
        if (it.ilvl == null) it.ilvl = D.TIERS[it.tier - 1].lvl;
        var B = D.BASES[it.base];
        if (B && B.fam && !it.fam) it.fam = B.fam;
        if (B) it.name = itemName(it.base, it.tier);
      });
      if (S.hero) {
        if (!S.hero.buffs) S.hero.buffs = {};
        var nx = xpToNext(S.hero.lvl);
        if (S.hero.xp >= nx) S.hero.xp = nx - 1;
      }
      if (D.CLASSES[S.cls] && D.CLASSES[S.cls].pet && !S.pet) S.pet = { fam: 'wolf', tamed: [] };
      S.migratedFrom = v || 1;
    }
  }
  function deserialize(str) {
    var o = typeof str === 'string' ? JSON.parse(str) : str;
    if (!o || o.format !== 'depthcrawl-afk' || !o.state) throw new Error('not a Depthcrawl AFK save');
    if (o.v > C.saveVersion) throw new Error('save is from a newer version (' + o.v + ')');
    var S = o.state;
    if (!D.CLASSES[S.cls] || !D.PEOPLES[S.people]) throw new Error('unknown class or people');
    if (S.act && S.act.left === -1) S.act.left = Infinity;
    migrate(S, o.v || 1);
    // repair: fill fields a fresh game has
    var fresh = newGame({ cls: S.cls, people: S.people, seed: S.seed, name: S.name });
    fresh.people = S.people; fresh.faction = D.PEOPLES[S.people].faction;
    for (var k in fresh) if (S[k] === undefined || (S[k] === null && k !== 'pet')) S[k] = fresh[k];
    ['hero', 'stats', 'settings', 'tools', 'trades'].forEach(function (k2) {
      for (var j in fresh[k2]) if (S[k2][j] == null) S[k2][j] = fresh[k2][j];
    });
    D.SLOTS.forEach(function (sl) { if (S.gear[sl] === undefined) S.gear[sl] = null; });
    if (!S.act || !S.act.phase) S.act = idleAct();
    if (S.act.f) ['potCd', 'mendCd', 'ward'].forEach(function (k3) { if (S.act.f[k3] == null) S.act.f[k3] = 0; });
    S.tasks = (S.tasks || []).filter(function (t) { return !!normTask(t); });
    S.v = C.saveVersion;
    return S;
  }

  var AFK = {
    DATA: D, VERSION: C.saveVersion,
    newGame: newGame, step: step, view: view, heroStats: heroStats, offline: offline,
    serialize: serialize, deserialize: deserialize, migrate: migrate,
    setTask: setTask, queueTask: queueTask, cancelTask: cancelTask, clearTasks: clearTasks,
    equip: equip, unequip: unequip, equipBest: equipBest, sellItem: sellItem, sellMat: sellMat, salvage: salvage,
    usable: usable, itemStats: itemStats, itemValue: itemValue, itemScore: itemScore, matValue: matValue, gearSlotFor: gearSlotFor,
    makeItem: makeItem, rollGear: rollGear, recipeXp: recipeXp, foeDrops: foeDrops, makeFoe: makeFoe,
    useItem: useItem, setPet: setPet, canPlay: canPlay, buffs: buffs, tradeCap: tradeCap, xpBonus: xpBonus,
    guideView: guideView, guideCount: guideCount, guideHide: guideHide, guideTick: guideTick,
    xpToNext: xpToNext, foeXp: foeXp, gapScale: gapScale, hitChance: hitChance, armourReduction: armourReduction,
    foeStats: foeStats, actionTime: actionTime, zoneById: zoneById, zoneForLevel: zoneForLevel, coverDef: coverDef,
    rand: rand, foodCount: foodCount, potionCount: potionCount, absorb: absorb, newSummary: newSummary, clone: clone,
    // for tests only
    _internal: { spawnFoe: spawnFoe, engage: engage, heroAttack: heroAttack, foeAttack: foeAttack, phaseEnd: phaseEnd, pickFoe: pickFoe }
  };
  if (typeof window !== 'undefined') window.AFK = AFK;
  if (typeof module !== 'undefined' && module.exports) module.exports = AFK;
})();
