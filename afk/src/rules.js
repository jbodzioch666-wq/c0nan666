/* ==========================================================================
 * DEPTHCRAWL AFK - rules.js  (the game rules; no DOM, no THREE, no clock,
 * no Math.random)
 * ==========================================================================
 * Classic script: sets window.AFK in the browser (after data.js) and
 * module.exports under Node. Deterministic: time enters only as `dt`, and every
 * random number comes from a mulberry32 generator whose state is in the save.
 *
 * ---- API -------------------------------------------------------------------
 *   AFK.newGame({name, cls, seed, pet})     -> state (plain JSON; people and faction follow from the class)
 *   AFK.step(state, dt)                     -> [event]   advance the game dt s
 *   AFK.view(state)                         -> what is happening now (for UI)
 *   AFK.heroStats(state)                    -> derived stats
 *   AFK.offline(state, seconds)             -> summary   catch-up (cap 12 h, 4 h below hero level 10; + 2 h a Shrine level)
 *   AFK.serialize(state) -> string    AFK.deserialize(str) -> state (throws on garbage; migrates older saves)
 *   Guide:  guideView(state) -> {step, total, done, hidden, goal, have, need}; guideHide(state, hide)
 *   Tasks:  setTask(state, task) / queueTask(state, task) / cancelTask(state, i) / clearTasks(state)
 *           task = {type:'fight', zone, foeLvl?, foe? (index in zone.foes), elite?:'auto'|'never'|'only', count?}
 *                | {type:'gather', node, count?} | {type:'craft', recipe, count?}
 *   Gear:   equip(state, itemId, slot?) / unequip(state, slot) / salvage / equipBest /
 *           usable(state, item) / itemStats(item, fam?) / itemValue(state, item) / itemScore(item, state?) / compareItem(state, item)
 *   Items:  useItem(state, bagKey) (food, potion, elixir); setPet(state, fam)
 *   Info:   foeDrops(zone, foe) (exact drop table), tradeCap(state), xpBonus(state), buffs(state)
 *   Formulas (pure): xpToNext(L) (hero), tradeXpToNext(L) (trades), foeXp(F, elite, rare), gapScale(L, F), hitChance(aL, dL, acc, eva),
 *           armourReduction(A, attackerLvl), foeStats(foe, elite, rare), actionTime(state, trade, reqLvl)
 *   v3:     questView / setQuestFocus / setTitle; talentView / learnTalent / resetTalents / talentAuto;
 *           temperView / temper (aliases honeView / hone); houseView / buildRoom; saveLoadout / applyLoadout /
 *           deleteLoadout / setAutoLoadout / loadoutView; bagSize(state), offlineCap(state)
 *   v4:     the simulated realm: syncClock / realmView / realmFeed / realmSay / heroesActive / rivalsView; marketView /
 *           marketSell / marketBuy / marketList / marketOrder / marketCancel / marketListGear / marketBuyGear; orderView /
 *           fillOrder; exchangeView / exchangeBuy; warView / warTurnIn; leaderboard; titlesView; dailyView; achView;
 *           recordView; itemGuide(key)
 *   Bounties: bountyView(state) / bountySwap(state, id); setQuestFocus(state, bountyId) shows one in the tracker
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
  // the trades' own curve (CONST tx*): the hero's v3 curve is steeper than a trade needs
  function tradeXpToNext(L) {
    if (L >= C.maxLevel) return Infinity;
    return Math.round(C.txA * Math.pow(L, C.txP) + C.txB + C.txC * Math.pow(Math.max(0, L - C.txL), C.txQ));
  }
  function foeXp(F, elite, rare) { return (C.foeXpBase + C.foeXpPerLvl * F) * (elite ? C.eliteXp : rare ? C.rareXp : 1); }
  function gapScale(L, F) {
    if (L <= F + C.gapFree) return 1;
    return clamp(1 - C.gapStep * (L - F - C.gapFree), C.gapMin, C.gapMax);
  }
  // how far a foe is out of the hero's reach: 1 up to CONST.outGap levels above, rising after (its damage times this, the hero's divided by it)
  function outmatched(L, F) { return 1 + C.outPer * Math.max(0, F - L - C.outGap); }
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
      it.aff.push(rollAffix(S, id, L));
    }
    return it;
  }
  function rollAffix(S, id, L) { var A = D.AFFIXES[id], v = rRange(S, A.lo, A.hi) * D.affixScale(id, L); return [id, Math.round(v * 1000) / 1000]; }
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
  // What a hero is worth in a fight against a foe of the same level: dmg (damage a second, misses and crits counted; a caster's mana a little) and
  // tough (the raw damage that fells the hero: health, armour, block, evasion).
  function heroDps(S, st) {
    var d = ((st.wmin + st.wmax) / 2 + st.power * st.wInterval / C.powerDivisor) / st.interval;
    if (S.cls === 'purse') d += ((st.offMin + st.offMax) / 2 + st.power * C.offInterval / C.powerDivisor) * C.offShare / st.offInterval;
    if (S.cls === 'hex') d *= 1 + C.hexShare;
    if (st.pet) d += (st.pet.avg + st.power * st.pet.baseIvl / C.powerDivisor) * st.pet.share / st.pet.interval;
    return d * st.dmg * (1 + st.crit * (st.critMult - 1));
  }
  function heroWorth(S) {
    var st = heroStats(S), L = S.hero.lvl;
    return { dmg: heroDps(S, st) * hitChance(L, L, st.accuracy, 0) * (st.maxMana ? Math.pow(st.maxMana, 0.1) : 1),
      tough: st.maxHp / ((1 - armourReduction(st.armour, L)) * (1 - Math.min(1, st.block) * C.blockReduce) * hitChance(L, L, 0, st.evasion)) };
  }
  // the hero's worth with this item (null: nothing) in its slot, all else as worn; a ring is weighed alone on the hand
  function worthWith(S, it, slot) {
    var T = Object.create(S), g = {}, k; for (k in S.gear) g[k] = S.gear[k];
    if (slot === 'ring' || slot === 'ring1' || slot === 'ring2') { g.ring1 = it; g.ring2 = null; } else g[slot] = it;
    T.gear = g; return heroWorth(T);
  }
  // Without a state: a rough order by price. With one: how good the item is for this hero, 1000 x ln(dmg x tough) with it worn, so a difference of 10
  // is one per cent. (It was the price until 2026-12-24: a Fine item of level 11 beat a Common one of 14 with better numbers.)
  function itemScore(it, S) {
    if (!S) return D.gearAt('value', ilvlOf(it)) * D.RARITIES[it.rar].value + it.aff.length;
    var cl = baseClasses(D.BASES[it.base]);
    if (cl && cl.indexOf(S.cls) < 0) return -1e6;
    var w = worthWith(S, it, it.slot); return 1000 * Math.log(w.dmg * w.tough);
  }
  // an item beside what is worn where it would go: {slot, worn, dmg, tough (shares: 0.02 = 2% more), d (the scores' difference)}
  function compareItem(S, it) {
    var slot = gearSlotFor(S, it), cur = S.gear[slot] || null, a = worthWith(S, it, slot), b = worthWith(S, cur, slot);
    return { slot: slot, worn: cur, dmg: a.dmg / b.dmg - 1, tough: a.tough / b.tough - 1, d: 1000 * Math.log(a.dmg * a.tough / (b.dmg * b.tough)) };
  }
  // What a piece is worth to a merchant: by its item level and rarity, and by how much material is in it (matUnits / 2.5, 2.5 the mean of what drops, so
  // drops pay as before). Until 2026-12-24 gauntlets of one bar sold for as much as a hauberk of four: 4 to 6 times the bar.
  function matUnits(base) { var I = D.BASES[base].ins, n = 0; for (var k in I) if (k !== 'good') n += I[k]; return n; }   // (an amulet's zone good is not counted)
  function gearWorth(it) { return D.gearAt('value', ilvlOf(it)) * D.RARITIES[it.rar].value * matUnits(it.base) / 2.5; }
  function itemValue(S, it) {
    var v = gearWorth(it);
    return Math.max(1, Math.round(v));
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

  // ---- v3 effects: talents, house, tempering --------------------------------------------
  // summed talent effects {key: value} (D.TALENT_FX keys)
  function talentFx(S) {
    var out = {}, R = S.talents && S.talents.ranks;
    if (R) for (var id in R) { var N = D.TALENT_NODES[id]; if (N && R[id] > 0) out[N.key] = (out[N.key] || 0) + N.v * R[id]; }
    return out;
  }
  // summed house effects {key: value} (rest, food, armour, trade_<id>, herbYield, pet, alone, xp, bag, trophy, offlineH)
  function houseFx(S) {
    var out = {}, H = S.house;
    if (H) for (var id in H) { var R = D.ROOMS[id], n = H[id]; if (R && n > 0) for (var k in R.fx) out[k] = (out[k] || 0) + R.fx[k] * n; }
    return out;
  }
  function collectedCount(S) { var n = 0; for (var k in (S.collection || {})) if (S.collection[k] && S.collection[k].n > 0) n++; return n; }
  function bagSize(S) { return C.bagSize + (houseFx(S).bag || 0) + ((S.realm && S.realm.bagPlus) || 0); }
  function offlineBase(S) { return S.hero.lvl < C.offlineFull ? C.offlineEarly : C.offlineCap; }
  function offlineCap(S) { return offlineBase(S) + 3600 * ((houseFx(S).offlineH || 0) + ((S.realm && S.realm.offlineH) || 0)); }
  function heroXpMul(S) { var T = talentFx(S), H = houseFx(S); return 1 + (T.xp || 0) + (H.xp || 0); }
  function temperRank(S, slot) { return (S.temper && S.temper[slot]) || 0; }

  // ---- Hero stats ---------------------------------------------------------------------
  function heroStats(S) {
    var L = S.hero.lvl, K = D.CLASSES[S.cls], P = S.people;
    var g = { armour: 0, block: 0, mana: 0, power: 0, hp: 0, crit: 0, haste: 0, accuracy: 0, evasion: 0 };
    var wpn = null, off = null, TF = talentFx(S), HF = houseFx(S);
    for (var i = 0; i < D.SLOTS.length; i++) {
      var it = S.gear[D.SLOTS[i]];
      if (!it) continue;
      var s = itemStats(it, K.fam), tr = temperRank(S, D.SLOTS[i]);
      if (tr) {   // tempering: +temperPct of the slot item's numbers a rank, +temperHp health a rank
        var tm = 1 + C.temperPct * tr;
        s.dmin *= tm; s.dmax *= tm; s.armour *= tm; s.mana *= tm; s.power *= tm; s.hp = s.hp * tm + C.temperHp * tr;
      }
      for (var k in g) g[k] += s[k];
      if (it.slot === 'weapon') wpn = s;
      if (it.base === 'dirk') off = s;
    }
    if (S.ench) for (var sl in S.ench) { var en = S.ench[sl]; if (en && D.ENCHANTS[sl]) g[D.ENCHANTS[sl].stat] += D.enchValue(sl, en.tier); }
    var bf = buffs(S), bDmg = 0, bArm = 0, bHaste = 0;
    for (var bk in bf) { var e = bf[bk]; if (e.stat === 'dmg') bDmg += e.v; else if (e.stat === 'armour') bArm += e.v; else if (e.stat === 'haste') bHaste += e.v; }
    var hpMul = K.hp * (P === 'human' ? 1 + C.humanHp : 1);
    var powMul = K.pow * (P === 'human' ? 1 + C.humanPow : 1);
    var hasPet = !!(K.pet || S.cls === 'hex');
    var trophy = HF.trophy ? HF.trophy * collectedCount(S) : 0;
    var maxHp = Math.round(((C.heroHpBase + C.heroHpPerLvl * L) * hpMul + g.hp) * (1 + (TF.hp || 0)) * (1 + trophy));
    var power = (C.heroPowBase + C.heroPowPerLvl * L) * powMul + g.power;
    var w = wpn || { dmin: 1, dmax: 2, interval: D.BASES[K.weapon].interval };
    var haste = g.haste + (S.cls === 'stalker' ? C.stalkHaste : 0) + bHaste + (TF.haste || 0);
    var wDps = (w.dmin + w.dmax) / 2 / w.interval;
    var petMul = 1 + (TF.pet || 0) + (HF.pet || 0);
    var st = {
      level: L, maxHp: maxHp, power: power,
      dmg: (K.dmg || 1) * (P === 'tiefling' ? 1 + C.tieflingDmg : 1) * (1 + bDmg) * (1 + (TF.dmg || 0)) *
        (1 + (hasPet ? 0 : HF.alone || 0)) * (1 + trophy),
      maxMana: K.caster ? Math.round(C.manaBase + C.manaPerLvl * L + g.mana) : 0,
      armour: g.armour * (1 + bArm) * (1 + (TF.armour || 0) + (HF.armour || 0)),
      crit: C.baseCrit + g.crit + (S.cls === 'purse' ? C.purseCrit : 0) + (P === 'halfling' ? C.halflingCrit : 0) + (TF.crit || 0),
      critMult: C.critMult + (P === 'gnome' ? C.gnomeCritMult : 0),
      haste: haste,
      accuracy: g.accuracy,
      evasion: g.evasion + (S.cls === 'stalker' ? C.stalkEva : 0) + (P === 'woodelf' ? C.elfEva : 0) + (TF.evasion || 0),
      block: g.block + (P === 'dwarf' ? C.dwarfBlock : 0) + (TF.block || 0),
      taken: (S.cls === 'warden' ? C.wardenTaken : S.cls === 'lantern' ? C.lanternTaken : 1) * (1 - (TF.taken || 0)),
      healMul: (P === 'halfling' ? 1 + C.halflingHeal : 1) * (1 + (TF.heal || 0)),
      foodMul: 1 + (HF.food || 0),
      wmin: w.dmin, wmax: w.dmax, wInterval: w.interval,
      interval: w.interval / (1 + haste),
      offMin: off ? off.dmin : w.dmin, offMax: off ? off.dmax : w.dmax,
      offInterval: C.offInterval / (1 + haste),
      pet: null,
      tal: TF, house: HF
    };
    if (K.pet) {
      var Pf = D.PETS[(S.pet && S.pet.fam) || 'wolf'];
      st.pet = { kind: 'pet', fam: Pf.id, name: Pf.name, baseIvl: Pf.interval, interval: Pf.interval / (1 + haste), avg: wDps * Pf.interval,
        share: C.petShare * (Pf.share || 1) * petMul, crit: Pf.crit, acc: Pf.acc, stagger: Pf.stagger };
    } else if (S.cls === 'hex') {
      st.pet = { kind: 'spirit', fam: 'spirit', name: D.SPIRIT.name, baseIvl: C.spiritInterval, interval: C.spiritInterval / (1 + haste),
        avg: wDps * C.spiritInterval, share: C.spiritShare * petMul, crit: 0, acc: 0, stagger: 0 };
    }
    return st;
  }

  // ---- New game -----------------------------------------------------------------------
  function newGame(o) {
    o = o || {};
    var cls = D.CLASSES[o.cls] ? o.cls : 'warden';
    var people = D.CLASSES[cls].people;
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
        gathered: 0, crafted: 0, fightTime: 0, got: {}, made: {}, rareKills: {}, collected: 0, quests: 0, questlines: 0,
        ordersFilled: 0, marketSold: 0, marketBought: 0, exchangeBought: 0, warTurnIns: 0, warPoints: 0, warWins: 0, dailyDone: 0, bounties: 0, zoneKills: {} },
      collection: {},
      settings: { autoEquip: true },
      guide: { step: 0, hidden: false },
      log: []
    };
    addV3(S);
    D.SLOTS.forEach(function (sl) { S.gear[sl] = null; });
    D.TRADE_IDS.forEach(function (t) { S.trades[t] = { lvl: 1, xp: 0 }; });
    D.TOOL_IDS.forEach(function (t) { S.tools[t] = 1; });
    var K = D.CLASSES[cls];
    S.gear.weapon = makeItem(S, K.weapon, 1, 0);
    S.bag.food1 = 10;
    var st = heroStats(S);
    S.hero.hp = st.maxHp; S.hero.mana = st.maxMana;
    questUnlock(S, null);
    addV4(S, o.now, o.tz);
    return S;
  }
  // the v3 fields (quests, titles, talents, tempering, house, loadouts), filled where missing
  function addV3(S) {
    if (!S.quests) S.quests = { active: {}, done: {}, lines: {}, focus: null };
    ['active', 'done', 'lines'].forEach(function (k) { if (!S.quests[k]) S.quests[k] = {}; });
    if (S.quests.focus === undefined) S.quests.focus = null;
    if (!S.titles) S.titles = [];
    if (S.title === undefined) S.title = null;
    if (!S.talents) S.talents = { ranks: {}, resets: 0, bonus: 0 };
    if (!S.talents.ranks) S.talents.ranks = {};
    if (S.talents.resets == null) S.talents.resets = 0;
    if (S.talents.bonus == null) S.talents.bonus = 0;
    if (!S.temper) S.temper = {};
    if (!S.temperTools) S.temperTools = {};
    if (!S.house) S.house = {};
    if (!S.loadouts) S.loadouts = [];
    if (!S.autoLoadout) S.autoLoadout = { fight: null, gather: null, craft: null };
    if (S.curLoadout === undefined) S.curLoadout = null;
    if (S.stats) { if (S.stats.quests == null) S.stats.quests = 0; if (S.stats.questlines == null) S.stats.questlines = 0; }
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
    while (T.lvl < C.maxLevel && T.lvl < cap && T.xp >= tradeXpToNext(T.lvl)) {
      T.xp -= tradeXpToNext(T.lvl); T.lvl++;
      ev(S, E, { type: 'tradeLevel', trade: trade, level: T.lvl });
      log(S, D.TRADES[trade].name + ' reached level ' + T.lvl + '.');
    }
    if (T.lvl >= C.maxLevel) T.xp = 0;
    else if (T.lvl >= cap && T.xp > tradeXpToNext(T.lvl)) T.xp = tradeXpToNext(T.lvl);   // capped: the bar stays full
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
      autoLoadout(S, E, t.type);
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
    var nFree = C.freeShots + (st.tal.freeShot || 0);
    if (S.cls === 'stalker' && nFree > 0) {
      S.act.f.freeLeft = nFree; S.act.f.freeN = nFree;
      S.act.tm.free = C.approachTime / (nFree + 1);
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
    if (S.cls === 'reaver') raw *= 1 + C.rageMax * (1 + (st.tal.rage || 0)) * clamp(1 - H.hp / st.maxHp, 0, 1);
    var crit = o.crit || rand(S) < st.crit + (o.critAdd || 0);
    if (crit) raw *= st.critMult;
    raw *= (1 - armourReduction(foe.armour, H.lvl)) / outmatched(H.lvl, foe.lvl);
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
    var A = S.act, f = A.f, st = heroStats(S), H = S.hero, cls = S.cls, T = st.tal;
    var o = { min: st.wmin, max: st.wmax, ivl: st.wInterval, mult: 1, hand: 'main' };
    var sp = T.spec || 0;
    function every(n) { return Math.max(2, n - sp); }
    var first = f.first;
    if (f.first) { f.first = false; if (cls === 'purse') { o.crit = true; o.noMiss = true; o.special = 'Opening Strike'; } }
    if (cls === 'warden') {
      f.swings++;
      if (f.swings % every(C.slamEvery) === 0) { o.mult = C.slamMult; o.special = 'Shield Slam'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (cls === 'pyro' || cls === 'hex') {
      var cost = (cls === 'pyro' ? C.castCost : C.hexCost) * (1 - (T.mana || 0));
      if (H.mana >= cost) {
        H.mana -= cost;
        f.casts++;
        o.hand = 'cast';
        if (cls === 'pyro') {
          o.mult = 1 + (C.kindleStep + (T.kindleStep || 0)) * f.kindle;
          if (f.casts % every(C.cinderEvery) === 0) { o.mult *= C.cinderMult; o.special = 'Cinderfall'; }
          ev(S, E, { type: 'cast', who: 'hero', special: o.special || null, kindle: f.kindle, mana: H.mana });
          f.kindle = Math.min(C.kindleMax + (T.kindleMax || 0), f.kindle + 1);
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
      if (f.shots % every(C.aimedEvery) === 0) { o.mult = C.aimedMult; o.noMiss = true; o.special = 'Aimed Shot'; }
      o.hand = 'shot';
      ev(S, E, { type: 'swing', who: 'hero', hand: 'shot', special: o.special || null, free: !!free });
    } else if (cls === 'lantern') {
      f.swings++;
      if (f.swings % every(C.smiteEvery) === 0) { o.mult = C.smiteMult; o.noMiss = true; o.special = 'Smite'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (cls === 'vow') {
      f.swings++;
      if (f.swings % every(C.judgeEvery) === 0) { o.mult = C.judgeMult; o.special = 'Judgement'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else if (cls === 'reaver') {
      f.swings++;
      if (f.swings % every(C.sunderEvery) === 0) { o.mult = C.sunderMult; o.special = 'Sundering Blow'; }
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    } else {
      ev(S, E, { type: 'swing', who: 'hero', hand: 'main', special: o.special || null });
    }
    if (o.special && o.special !== 'Free Shot') ev(S, E, { type: 'special', who: 'hero', name: o.special });
    if (o.special && o.special !== 'Free Shot' && o.special !== 'Opening Strike' && T.specMult) o.mult *= 1 + T.specMult;
    if (first && T.first) o.mult *= 1 + T.first;
    var dmg = heroStrike(S, E, st, o);
    if (dmg > 0) {
      f.hits++;
      if (o.special === 'Shield Slam' && A.tm.foe != null) {
        A.tm.foe += C.slamDelay;
        ev(S, E, { type: 'stagger', who: 'foe', dur: C.slamDelay });
      }
      if (cls === 'purse' && f.hits % C.bleedEvery === 0) {
        var total = dmg * C.bleedShare * (1 + (T.bleed || 0)) + (f.bleed ? f.bleed.per * f.bleed.left : 0);
        var ticks = Math.round(C.bleedTime);
        f.bleed = { left: ticks, per: total / ticks };
        A.tm.bleed = 1;
        ev(S, E, { type: 'special', who: 'hero', name: 'Bleed' });
      }
      if (o.hex) {
        var tot = dmg * C.hexShare * (1 + (T.hex || 0)) + (f.curse ? f.curse.per * f.curse.left : 0), n = Math.round(C.hexTime);
        f.curse = { left: n, per: tot / n };
        if (A.tm.dot == null) A.tm.dot = 1;
      }
      if (o.special === 'Sundering Blow' && !f.sundered) {
        f.sundered = true; A.foe.armour *= 1 - Math.min(0.9, C.sunderArmour * (1 + (T.sunder || 0)));
        ev(S, E, { type: 'sunder', who: 'foe', armour: Math.round(A.foe.armour) });
      }
      if (cls === 'vow') heal(S, E, st, dmg * C.mercyShare * (1 + (T.mercy || 0)), 'Vow of Mercy');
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
    heroStrike(S, E, st, { min: st.offMin, max: st.offMax, ivl: C.offInterval, mult: C.offShare * (1 + (st.tal.offShare || 0)), hand: 'off', special: 'Twin Knives' });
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
    var st = heroStats(S), H = S.hero, h = Math.min(dmg * C.siphonShare * (1 + (st.tal.siphon || 0)), st.maxHp - H.hp);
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
    raw *= (1 - armourReduction(st.armour, foe.lvl)) * outmatched(H.lvl, foe.lvl);
    raw *= st.taken;
    var blocked = rand(S) < st.block;
    if (blocked) raw *= 1 - C.blockReduce;
    var veil = 0;
    if (S.cls === 'pyro' && H.mana > st.maxMana / 2) {
      veil = Math.min(H.mana, raw * Math.min(0.9, C.veilShare * (1 + (st.tal.veil || 0))));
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
      f.aegis = true; f.ward = C.aegisShare * (1 + (st.tal.aegis || 0)) * st.maxHp;
      ev(S, E, { type: 'special', who: 'hero', name: 'Aegis' });
      ev(S, E, { type: 'ward', who: 'hero', amount: Math.round(f.ward) });
    }
    // Mending Light: a quarter of the mana for a fifth of the health
    var mCost = C.mendCost * (1 - (st.tal.mana || 0)) * st.maxMana;
    if (S.cls === 'lantern' && f.mendCd <= 0 && H.hp < C.mendBelow * st.maxHp && H.mana >= mCost) {
      H.mana -= mCost; f.mendCd = C.mendCd;
      ev(S, E, { type: 'special', who: 'hero', name: 'Mending Light' });
      heal(S, E, st, C.mendHeal * (1 + (st.tal.mend || 0)) * st.maxHp, 'Mending Light');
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
    var H = S.hero, heal2 = Math.min(D.FOODS[k].heal * st.healMul * (st.foodMul || 1), st.maxHp - H.hp);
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
    if (foe.zone && S.stats.zoneKills) S.stats.zoneKills[foe.zone] = (S.stats.zoneKills[foe.zone] || 0) + 1;
    if (foe.elite) { S.stats.elites++; log(S, 'Slew the elite ' + foe.nm + '.'); }
    if (foe.rare) {
      S.stats.rares++; S.stats.rareKills[foe.rareId] = (S.stats.rareKills[foe.rareId] || 0) + 1;
      log(S, 'Slew the rare beast ' + foe.title + '.');
    }
    var xp = Math.round(foeXp(foe.lvl, foe.elite, foe.rare) * gapScale(H.lvl, foe.lvl) * xpBonus(S) * heroXpMul(S));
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
    if (Z.min >= C.wyrdFrom) T.goods.push({ key: 'wyrd', name: D.MATS.wyrd.name, chance: kind === 'normal' ? C.wyrdNormal : kind === 'elite' ? C.wyrdElite : C.wyrdRare, n: 1 });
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
  // put a new item in the bag (or wear it, or salvage it if the bag is full); returns a view of what happened
  // keep: a piece that is never salvaged by a full bag (the bag holds one more)
  function addItem(S, E, it, keep) {
    var res = { id: it.id, name: it.name, rar: it.rar, tier: it.tier, ilvl: it.ilvl, slot: it.slot, base: it.base, to: 'bag' };
    if (it.rar >= 2) log(S, 'Found ' + D.RARITIES[it.rar].name + ' ' + it.name + '.');
    if (S.settings.autoEquip && usable(S, it)) {
      var gs = gearSlotFor(S, it), cur = S.gear[gs];
      if (!cur || itemScore(it, S) > itemScore(cur, S)) {
        S.gear[gs] = it;
        res.to = 'worn'; res.gearSlot = gs;
        var lo = S.curLoadout != null && S.loadouts && S.loadouts[S.curLoadout];
        if (lo && lo.gear) lo.gear[gs] = it.id;   // the worn loadout follows an automatic upgrade
        if (cur) { it = cur; keep = false; } else return res;
      }
    }
    if (S.items.length >= bagSize(S) && !it.offer && !keep) {   // (a piece taken off with a reforging offer open is never salvaged unasked: the bag holds one more)
      var sv = salvageOf(it);
      bagAdd(S, sv.key, sv.bars); if (sv.ess) bagAdd(S, sv.essKey, sv.ess);
      if (res.to === 'bag') res.to = 'salvaged';
      res.salvaged = { id: it.id, key: sv.key, n: sv.bars, essKey: sv.essKey, ess: sv.ess };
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
    // v3: talents, house rooms and tool tempering
    var v3 = 1 + (talentFx(S)['trade_' + trade] || 0) + (houseFx(S)['trade_' + trade] || 0) +
      (T.tool && S.temperTools ? C.temperToolPct * (S.temperTools[T.tool] || 0) : 0);
    return base * Math.pow(C.toolMult, toolT - 1) / (1 + C.tradeSpeedPerLvl * over) / hero / gnome / v3;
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
    if (N.trade === 'herbalism') bonusP += houseFx(S).herbYield || 0;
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
    return Math.round(C.craftXp * (R.trade === 'enchanting' ? C.enchXp : R.trade === 'jewelcrafting' ? C.jewelXp : R.trade === 'cooking' ? C.cookXp : 1) * foeXp(R.lvl) * (1 + n) * 10) / 10;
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
      A.restRate = (S.people === 'orc' ? C.orcRest : C.restPct) * (1 + (st.tal.rest || 0) + (st.house.rest || 0)) * st.maxHp / C.restTime;
      ev(S, E, { type: 'rest', who: 'hero', dur: C.restTime, amount: Math.round(Math.min(A.restRate * C.restTime, Math.max(0, st.maxHp - S.hero.hp))) });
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
      if (A.phase === 'approach' && A.f.freeLeft > 0) A.tm.free = C.approachTime / ((A.f.freeN || C.freeShots) + 1);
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
    questScan(S, E, E);
    questTick(S, E);
    bountyScan(S, E, E);
    bountyTick(S, E);
    guideTick(S, E);
    if (S.realm) { recordScan(S, E); realmAdvance(S, dt, E, false); }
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

  // ---- Zone questlines (v3, D.QUESTS / D.QUESTLINES) --------------------------------------------
  // state.quests = {active: {qid: [progress per objective]}, done: {qid: clock}, lines: {zone: clock}, focus}. Every
  // opened quest is tracked at once; a zone's first quest opens at the zone's first level, the next when one is done.
  function questReward(q) {
    var Q = typeof q === 'string' ? D.QUESTS[q] : q, m = Q.n === 4 ? C.questLastMult : 1;
    return { coins: Math.round(C.questCoins * (2 + 1.5 * Q.lvl) * m), xp: Math.round(C.questXp * xpToNext(Math.min(Q.lvl, C.maxLevel - 1)) * m),
      item: { slot: Q.slot, rar: Q.rar, ilvl: Q.lvl, tier: D.tierFor(Q.lvl) }, mark: Q.mark };
  }
  function lineReward(zone) {
    var QL = D.QUESTLINES[zone], Z = zoneById(zone), last = questReward(QL.quests[QL.quests.length - 1]);
    return { coins: Math.round(C.lineCoins * last.coins), xp: Math.round(C.lineXp * xpToNext(Math.min(Z.max, C.maxLevel - 1))),
      marks: QL.marks, talent: QL.talent, title: QL.title, titleName: D.TITLES[QL.title].name };
  }
  function questOpen(S, E, id) {
    if (S.quests.active[id] || S.quests.done[id]) return;
    S.quests.active[id] = D.QUESTS[id].obj.map(function () { return 0; });
    if (E) ev(S, E, { type: 'questOpen', who: 'hero', id: id, zone: D.QUESTS[id].zone, title: D.QUESTS[id].title });
  }
  // open each reached zone's first quest
  function questUnlock(S, E) {
    var Q = S.quests;
    // a quest under way from an older save: as many counts as it has objectives now (kept where they stand)
    for (var id in Q.active) if (D.QUESTS[id]) {
      var n = D.QUESTS[id].obj.length, pr = Q.active[id];
      while (pr.length < n) pr.push(0);
      if (pr.length > n) pr.length = n;
    }
    for (var i = 0; i < D.ZONES.length; i++) {
      var Z = D.ZONES[i];
      if (S.hero.lvl < Z.min) continue;
      var q1 = D.QUESTLINES[Z.id].quests[0];
      if (!Q.active[q1] && !Q.done[q1]) questOpen(S, E, q1);
    }
  }
  function zoneActive(S, zone) {
    var out = [];
    for (var id in S.quests.active) if (D.QUESTS[id] && D.QUESTS[id].zone === zone) out.push(id);
    return out;
  }
  // count kills (by foe name; elites; any) for the zone's open quests; returns the quest ids that moved
  function questCredit(S, zone, byName, elites, any, changed) {
    var ids = zoneActive(S, zone), Z = zoneById(zone);
    for (var i = 0; i < ids.length; i++) {
      var Qd = D.QUESTS[ids[i]], pr = S.quests.active[ids[i]], moved = false;
      for (var j = 0; j < Qd.obj.length; j++) {
        var o = Qd.obj[j], add = 0;
        if (o.kind === 'slay') add = o.foe == null ? any : (byName[Z.foes[o.foe].nm] || 0);
        else if (o.kind === 'elite') add = elites;
        if (add > 0 && pr[j] < o.n) { pr[j] = Math.min(o.n, pr[j] + add); moved = true; }
      }
      if (moved && changed.indexOf(ids[i]) < 0) changed.push(ids[i]);
    }
  }
  function questCount(S, kind, key, n, changed) {
    for (var id in S.quests.active) {
      var Qd = D.QUESTS[id], pr = S.quests.active[id];
      if (!Qd) continue;
      for (var j = 0; j < Qd.obj.length; j++) {
        var o = Qd.obj[j];
        if (o.kind === kind && o.key === key && pr[j] < o.n) { pr[j] = Math.min(o.n, pr[j] + n); if (changed.indexOf(id) < 0) changed.push(id); }
      }
    }
  }
  // progress from events (foeDeath, gather, craft); emits questProgress into E (if given)
  function questScan(S, Ev, E) {
    var changed = [], one = {};
    for (var i = 0; i < Ev.length; i++) {
      var e = Ev[i];
      if (e.type === 'foeDeath' && e.foe && e.foe.zone) {
        one = {}; if (!e.foe.elite && !e.foe.rare) one[e.foe.name] = 1;
        questCredit(S, e.foe.zone, one, e.foe.elite ? 1 : 0, 1, changed);
      } else if (e.type === 'gather') questCount(S, 'gather', e.out, e.n || 1, changed);
      else if (e.type === 'craft' && !e.burnt) questCount(S, 'craft', e.recipe, 1, changed);
    }
    if (E) for (var c = 0; c < changed.length; c++) {
      var pr = S.quests.active[changed[c]];
      if (pr) ev(S, E, { type: 'questProgress', who: 'hero', id: changed[c], zone: D.QUESTS[changed[c]].zone, progress: pr.slice() });
    }
    return changed;
  }
  function objHave(S, o, p) {
    if (o.kind === 'level') return Math.min(o.n, S.hero.lvl);
    if (o.kind === 'deliver') return Math.min(o.n, S.bag[o.key] || 0);
    return p;
  }
  // hand in finished quests (deliveries consumed), pay rewards, open the next; a finished line gives its title
  function questTick(S, E) {
    if (!S.quests) addV3(S);
    questUnlock(S, E);
    for (var guard = 0; guard < 50; guard++) {
      var doneOne = false;
      for (var id in S.quests.active) {
        var Qd = D.QUESTS[id], pr = S.quests.active[id];
        if (!Qd) { delete S.quests.active[id]; continue; }
        var ok = true;
        for (var j = 0; j < Qd.obj.length; j++) if (objHave(S, Qd.obj[j], pr[j]) < Qd.obj[j].n) { ok = false; break; }
        if (!ok) continue;
        questFinish(S, E, Qd);
        doneOne = true;
        break;
      }
      if (!doneOne) break;
    }
  }
  function slotBase(S, slot) {
    var K = D.CLASSES[S.cls];
    if (slot === 'weapon') return K.weapon;
    if (slot === 'offhand') return K.offhand || 'amulet';
    if (slot === 'ring') return 'ring';
    if (slot === 'neck') return 'amulet';
    return D.FAMILIES[K.fam].bases[slot];
  }
  function questFinish(S, E, Qd) {
    Qd.obj.forEach(function (o) { if (o.kind === 'deliver') bagAdd(S, o.key, -o.n); });
    delete S.quests.active[Qd.id];
    S.quests.done[Qd.id] = Math.round(S.clock);
    if (S.quests.focus === Qd.id) S.quests.focus = Qd.next;
    S.stats.quests = (S.stats.quests || 0) + 1;
    var R = questReward(Qd);
    S.coins += R.coins; S.stats.coins += R.coins;
    var it = makeItem(S, slotBase(S, R.item.slot), R.item.tier, R.item.rar, R.item.ilvl);
    var iv = addItem(S, E, it);
    if (R.mark) bagAdd(S, 'mark', R.mark);
    ev(S, E, { type: 'questDone', who: 'hero', id: Qd.id, zone: Qd.zone, title: Qd.title, coins: R.coins, xp: R.xp, item: iv, mark: R.mark });
    log(S, 'Quest done: ' + Qd.title + ' (+' + R.coins + ' coins).');
    gainXp(S, E, R.xp);
    if (Qd.next) questOpen(S, E, Qd.next);
    else if (!S.quests.lines[Qd.zone]) {
      var L = lineReward(Qd.zone);
      S.quests.lines[Qd.zone] = Math.round(S.clock);
      S.stats.questlines = (S.stats.questlines || 0) + 1;
      S.coins += L.coins; S.stats.coins += L.coins;
      bagAdd(S, 'mark', L.marks);
      if (L.talent) S.talents.bonus += L.talent;
      if (S.titles.indexOf(L.title) < 0) S.titles.push(L.title);
      ev(S, E, { type: 'questlineDone', who: 'hero', zone: Qd.zone, name: D.QUESTLINES[Qd.zone].name, title: L.title, titleName: L.titleName,
        coins: L.coins, xp: L.xp, marks: L.marks, talent: L.talent });
      log(S, 'Questline complete: ' + D.QUESTLINES[Qd.zone].name + '. Title earned: ' + L.titleName + '.');
      gainXp(S, E, L.xp);
    }
  }
  function objText(o, Z) {
    var M = o.key ? D.MATS[o.key] : null, many = (o.nm || '').replace(/^the /, '');   // ('Slay 350 x frozen titan')
    if (o.kind === 'slay') return o.foe == null ? 'Slay ' + o.n + ' foes in ' + Z.name : 'Slay ' + o.n + ' x ' + many;
    if (o.kind === 'elite') return o.n > 1 ? 'Slay ' + o.n + ' x ' + many + ' (elite)' : 'Slay the elite ' + o.nm;
    if (o.kind === 'gather') return 'Gather ' + o.n + ' ' + (M ? M.name : o.key);
    if (o.kind === 'craft') return 'Make ' + o.n + ' ' + (D.RECIPES[o.key] ? D.RECIPES[o.key].name : o.key);
    if (o.kind === 'deliver') return 'Hand over ' + o.n + ' ' + (M ? M.name : o.key);
    if (o.kind === 'level') return 'Reach level ' + o.n;
    return o.kind;
  }
  function questInfo(S, id) {
    var Qd = D.QUESTS[id], Z = zoneById(Qd.zone), Q = S.quests, pr = Q.active[id];
    var state = Q.done[id] != null ? 'done' : pr ? 'active' : 'locked';
    return { id: id, zone: Qd.zone, n: Qd.n, title: Qd.title, text: Qd.text, lvl: Qd.lvl, state: state, focus: Q.focus === id,
      unlockAt: Qd.n === 1 ? Z.min : null,
      objectives: Qd.obj.map(function (o, j) {
        var have = state === 'done' ? o.n : state === 'active' ? objHave(S, o, pr[j]) : 0;
        return { kind: o.kind, text: objText(o, Z), have: have, need: o.n, done: have >= o.n, foe: o.foe != null ? o.foe : null, key: o.key || null };
      }),
      reward: questReward(Qd) };
  }
  // questView: per zone its line and quests; active (open) quests, available (first quests of zones not reached yet,
  // with their level), done ids, titles
  function questView(S) {
    var Q = S.quests, out = { zones: [], active: [], available: [], done: Object.keys(Q.done), titles: S.titles.slice(), title: S.title, focus: Q.focus };
    D.ZONES.forEach(function (Z) {
      var QL = D.QUESTLINES[Z.id], qs = QL.quests.map(function (id) { return questInfo(S, id); });
      qs.forEach(function (q) { if (q.state === 'active') out.active.push(q); });
      if (qs[0].state === 'locked') out.available.push(qs[0]);
      out.zones.push({ zone: Z.id, name: Z.name, line: QL.name, title: QL.title, titleName: D.TITLES[QL.title].name, done: Q.lines[Z.id] != null,
        reward: lineReward(Z.id), quests: qs });
    });
    return out;
  }
  // one thing at most is tracked: a quest, or a bounty ('b12')
  function setQuestFocus(S, id) {
    var b = id != null && bountyAt(S, id) >= 0;
    if (b || id == null) { if (S.bounty) S.bounty.focus = b ? id : null; S.quests.focus = null; return { ok: true }; }
    if (id != null && !S.quests.active[id]) return { ok: false, why: 'not open' };
    S.quests.focus = id;
    if (S.bounty) S.bounty.focus = null;
    return { ok: true };
  }

  // ---- Bounties (D.BOUNTY): hunts that keep coming ------------------------------------------------------------
  // state.bounty = {list: [{id, kind, zone, foe?, key?, n, have, tokens, size, lvl, at}], serial, last, lvl, focus, swaps?}, absent below level 20 and in older
  // saves (the first tick makes a board). All of them count at once; a full one is paid and replaced on the spot, so events are counted one by one. What is
  // drawn is hashed from the realm's seed and the serial, never from state.rng. Goods count as they are found from then on (never what lies in the bag
  // already or is bought), what open quests ask for is left to them.
  function bountyAt(S, id) { var l = S.bounty ? S.bounty.list : []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return i; return -1; }
  function bountyKey(b) { return b.kind + ':' + b.zone + ':' + (b.kind === 'foe' ? b.foe : b.kind === 'goods' ? b.key : ''); }
  function bestMin(L) { var m = 0; D.ZONES.forEach(function (Z) { if (Z.min <= L) m = Math.max(m, Z.min); }); return m; }
  // the chance a foe of the zone drops a good: roaming at the hero's level, or hunting the one foe near it that carries it (when that is clearly better)
  function goodsFrom(S, Z, key) {
    var L = S.hero.lvl, c = 0, best = { foe: null };
    function of(d) { var g = foeDrops(Z, d).goods.filter(function (x) { return x.key === key; })[0]; return g ? g.chance : 0; }
    C.foeSpread.forEach(function (w, i) { c += w * of(coverDef(Z, clamp(clamp(L, Z.min, Z.max) + i - 1, Z.min, Z.max))); });
    best.chance = best.roam = c;
    Z.foes.forEach(function (d) { if (d.lvl <= L && d.max >= Math.min(L, Z.max) - 4 && of(d) > best.chance * 1.2) { best.chance = of(d); best.foe = d.i; } });
    return best;
  }
  function questNeeds(S, key) {
    var n = 0;
    for (var id in S.quests.active) if (D.QUESTS[id]) D.QUESTS[id].obj.forEach(function (o) { if (o.kind === 'deliver' && o.key === key) n += o.n; });
    return n;
  }
  // done by plain roaming where the hero's own level is
  function bountyFits(S, b) {
    var Z = zoneById(b.zone), L = S.hero.lvl, f = Z.foes[b.foe];
    return Z.min === bestMin(L) && b.kind !== 'elite' && (b.kind !== 'foe' || (f.lvl <= L + 1 && f.max >= Math.min(L, Z.max) - 1));
  }
  function bountyStale(S, b) { return S.hero.lvl > zoneById(b.zone).max + D.BOUNTY.stale; }
  // units an hour towards a bounty at the hero's level now
  function bountyPace(S, b) {
    var L = S.hero.lvl, r = D.bountyRate('kills', L);
    return b.kind === 'elite' ? D.bountyRate('elites', L) : b.kind === 'rare' ? r * C.rareChance : b.kind === 'goods' ? r * goodsFrom(S, zoneById(b.zone), b.key).chance : r;
  }
  function bountyTargets(S) {
    var L = S.hero.lvl, B = D.BOUNTY, best = bestMin(L), out = [];
    D.ZONES.forEach(function (Z) {
      if (L < Z.min || L > Z.max + B.over) return;
      var w = Z.min === best ? 2 : 1;
      function add(o) { o.zone = Z.id; o.w = w; out.push(o); }
      add({ kind: 'zone' });
      Z.foes.forEach(function (f) { if (f.lvl <= L && f.max >= L - 2) add({ kind: 'foe', foe: f.i }); });
      Z.goods.forEach(function (g) { if (goodsFrom(S, Z, g).roam >= B.goodsMin && !questNeeds(S, g)) add({ kind: 'goods', key: g }); });
      if (L >= Z.max - C.eliteFromTop) add({ kind: 'elite' });
      if (Z.rares.some(function (r) { return L >= r.lvl - 2; })) add({ kind: 'rare' });
    });
    return out;
  }
  // a new bounty beside the others: a kind of its own; never the target just swapped away, the one just done again only where the hero is fighting; when none of the others can be done by roaming at the hero's
  // level this one can
  function bountyMake(S, others, was) {
    var B = S.bounty, id = ++B.serial, seed = S.realm.seed, all = bountyTargets(S), kinds = {}, keys = {}, zones = {}, must = !others.some(function (b) { return bountyFits(S, b); });
    var tk = S.tasks[0], at = tk && tk.type === 'fight' ? tk.zone : null;   // where the hero fights now: the next one is found there too when it can be, so an absence does several
    others.forEach(function (b) { kinds[b.kind] = 1; keys[bountyKey(b)] = b; zones[b.zone] = (zones[b.zone] || 0) + 1; });
    all = all.filter(function (t) { return !keys[bountyKey(t)] && (!must || bountyFits(S, t)); });
    [function (t) { return !kinds[t.kind]; }, function (t) { return bountyKey(t) !== B.last || (!was && t.zone === at); }, function (t) { return !was || t.kind !== was; }, function (t) { return !was || bountyKey(t) !== B.last; }].forEach(function (f) { var l = all.filter(f); if (l.length) all = l; });
    function draw(list, wOf, salt) {
      var tot = 0, x, i; list.forEach(function (t) { tot += wOf(t); }); x = hr(seed, salt, id, 0) * tot;
      for (i = 0; i < list.length; i++) { x -= wOf(list[i]); if (x < 0) return list[i]; }
      return list[list.length - 1];
    }
    var ks = Object.keys(D.BOUNTY.kinds).filter(function (k) { return all.some(function (t) { return t.kind === k; }); });
    var kind = draw(ks, function (k) { return D.BOUNTY.kinds[k].w; }, 111), K = D.BOUNTY.kinds[kind];
    var t = draw(all.filter(function (x) { return x.kind === kind; }), function (x) { return x.zone === at ? (bountyKey(x) === B.last ? 1 : 4) : x.w / (1 + 2 * (zones[x.zone] || 0)); }, 112);   // (else spread over the zones)
    var b = { id: 'b' + id, kind: kind, zone: t.zone, n: 1, have: 0, tokens: K.tokens, size: 'long', lvl: S.hero.lvl, at: Math.round(S.clock) };
    if (t.foe != null) b.foe = t.foe;
    if (t.key) b.key = t.key;
    if (kind !== 'rare') {
      b.size = K.sizes[Math.floor(hr(seed, 113, id, 0) * K.sizes.length)];
      var Z = D.BOUNTY.sizes[b.size], u = Z.h * (0.9 + 0.2 * hr(seed, 114, id, 0)) * bountyPace(S, b), r = kind === 'foe' || kind === 'zone' ? 10 : 5;
      b.n = Math.max(r, Math.round(u / r) * r);
      if (r === 10) b.n = Math.min(D.BOUNTY.killMax, b.n);
      b.tokens = Z.tokens + (K.extra || 0);
    }
    return b;
  }
  function bountyText(b) {
    var Z = zoneById(b.zone);
    if (b.kind === 'rare') return 'Slay a rare beast in ' + Z.name;
    return objText({ kind: b.kind === 'goods' ? 'deliver' : b.kind === 'elite' ? 'elite' : 'slay', n: b.n, key: b.key, foe: b.kind === 'foe' ? b.foe : null, nm: b.kind === 'elite' ? Z.elite.nm : b.kind === 'foe' ? Z.foes[b.foe].nm : '' }, Z);
  }
  function bountyPut(S, E, i, was) {
    var B = S.bounty, others = B.list.filter(function (b, j) { return j !== i; }), b = bountyMake(S, others, was);
    if (i < B.list.length && B.focus === B.list[i].id) B.focus = null;
    B.list[i] = b;
    rev(S, E, { type: 'bountyNew', who: 'hero', id: b.id, kind: b.kind, zone: b.zone, text: bountyText(b) });
    return b;
  }
  function bountyHave(S, b) { return Math.min(b.n, b.kind === 'goods' ? Math.min(b.have, Math.max(0, (S.bag[b.key] || 0) - questNeeds(S, b.key))) : b.have); }
  // pay those that are full, each with a new one in its place
  function bountyPay(S, E) {
    for (var i = 0; i < S.bounty.list.length; i++) {
      var b = S.bounty.list[i];
      if (bountyHave(S, b) < b.n) continue;
      if (b.kind === 'goods') bagAdd(S, b.key, -b.n);
      bagAdd(S, 'gtoken', b.tokens);
      S.stats.bounties = (S.stats.bounties || 0) + 1;
      var chest = S.stats.bounties % D.BOUNTY.chestEvery === 0 ? bountyChest(S, E, b) : null, text = bountyText(b);
      rev(S, E, { type: 'bountyDone', who: 'hero', id: b.id, kind: b.kind, zone: b.zone, text: text, tokens: b.tokens, chest: !!chest, item: chest ? chest.item : null, wyrd: chest ? chest.wyrd : 0,
        done: S.stats.bounties, secs: Math.round(S.clock) - b.at });
      log(S, 'Bounty done: ' + text + ' (+' + b.tokens + ' guild tokens' + (chest ? ' and a bounty chest: ' + D.RARITIES[chest.item.rar].name + ' ' + chest.item.name : '') + ').');
      S.bounty.last = bountyKey(b);
      bountyPut(S, E, i, null);
    }
  }
  // every chestEvery-th: a Heroic piece of the hero's level in the class's own gear (now and then Mythic), from level 60 a Wyrdstone Shard too; never sold by a full bag
  function bountyChest(S, E, b) {
    var L = S.hero.lvl, K = D.CLASSES[S.cls], slots = ['weapon'].concat(K.offhand ? ['offhand'] : [], D.ARMOUR_SLOTS, ['ring', 'neck']);
    return withRng(S, h32(S.realm.seed, 115, +b.id.slice(1), 0), function () {
      var it = makeItem(S, slotBase(S, rPick(S, slots)), D.tierFor(L), rand(S) < D.BOUNTY.mythic ? 4 : 3, L), wyrd = L >= D.BOUNTY.wyrdLvl ? 1 : 0;
      if (wyrd) bagAdd(S, 'wyrd', wyrd);
      return { item: addItem(S, E || [], it, true), wyrd: wyrd };
    });
  }
  function bountyKill(S, E, zone, name, elite, rare) {
    var moved = false;
    S.bounty.list.forEach(function (b) {
      if (b.zone !== zone || (b.kind === 'elite' ? !elite : b.kind === 'rare' ? !rare : b.kind === 'foe' ? elite || rare || zoneById(zone).foes[b.foe].nm !== name : b.kind !== 'zone')) return;
      b.have++; moved = true;
    });
    if (moved) bountyPay(S, E);
  }
  function bountyGoods(S, E, key, n) {
    if (!(n > 0)) return;
    S.bounty.list.forEach(function (b) { if (b.kind === 'goods' && b.key === key) b.have += n; });
    bountyPay(S, E);
  }
  // progress from a stretch's events (foeDeath, loot); E takes the bounties' own events (may be the same list)
  function bountyScan(S, Ev, E) {
    if (!S.bounty) return;
    for (var i = 0, n = Ev.length; i < n; i++) {
      var e = Ev[i];
      if (e.type === 'foeDeath' && e.foe && e.foe.zone) bountyKill(S, E, e.foe.zone, e.foe.name, e.foe.elite, e.foe.rare);
      else if (e.type === 'loot' && e.goodsList) e.goodsList.forEach(function (g) { bountyGoods(S, E, g.key, g.n); });
    }
  }
  // a long stretch away, told in numbers: its kills one after the other, foes and elites evenly mixed in the sample's shares, each rare beast after the kill it
  // came with, the goods spread over them all
  function bountyStretch(S, E, zone, kills, elites, byName, goods, rareAt) {
    if (!S.bounty) return;
    var names = Object.keys(byName), tot = 0, due = {}, i, r = 0;
    names.forEach(function (k) { tot += byName[k]; due[k] = 0; });
    for (i = 0; i < kills; i++) {
      if (Math.floor((i + 1) * elites / kills) > Math.floor(i * elites / kills)) bountyKill(S, E, zone, null, true, false);
      else {
        var top = null;
        names.forEach(function (k) { due[k] += byName[k] / tot; if (top == null || due[k] > due[top]) top = k; });
        if (top != null) due[top]--;
        bountyKill(S, E, zone, top, false, false);
      }
      for (var g in goods) bountyGoods(S, E, g, Math.floor((i + 1) * goods[g] / kills) - Math.floor(i * goods[g] / kills));
      for (; r < rareAt.length && rareAt[r] <= i; r++) bountyKill(S, E, zone, null, false, true);
    }
  }
  function bountyTick(S, E) {
    if (S.hero.lvl < D.BOUNTY.lvl || !S.realm) return;
    var B = S.bounty, i;
    if (!B) { B = S.bounty = { list: [], serial: 0, last: null, lvl: 0, focus: null }; rev(S, E, { type: 'bountyOpen', who: 'hero' }); }
    while (B.list.length < D.BOUNTY.slots) bountyPut(S, E, B.list.length, null);
    if (B.lvl !== S.hero.lvl) {
      // a new level: what the hero has not begun and has outgrown makes way, and one of the three can always be done by roaming at the hero's level (one with
      // progress or in the tracker is never taken away: swapping an outgrown one costs nothing)
      B.lvl = S.hero.lvl;
      var idle = function (b) { return !b.have && B.focus !== b.id; };
      for (i = 0; i < B.list.length; i++) if (bountyStale(S, B.list[i]) && idle(B.list[i])) bountyPut(S, E, i, null);
      if (!B.list.some(function (b) { return bountyFits(S, b); })) for (i = 0; i < B.list.length; i++) if (idle(B.list[i])) { bountyPut(S, E, i, null); break; }
    }
    bountyPay(S, E);   // (goods the merchant or a quest had taken may be back)
  }
  function swapsToday(S) { var w = S.bounty && S.bounty.swaps; return w && w.day === dayKey(S) ? w.n : 0; }
  function swapCost(S) { return Math.max(50, Math.round(D.coinHour(S.hero.lvl) * D.BOUNTY.swapHours * (1 + swapsToday(S)) / 50) * 50); }
  // list: {id, kind, kindName, zone, zoneName, foe, key, name (the target), text, lvls [from, to], have, need, hours (the whole), left (hours), tokens, focus, task,
  // swap {cost, can, why}}; done in all, toChest (bounties to the next chest), chestEvery, swaps {n today, cost, resetsIn}
  function bountyView(S) {
    var B = S.bounty, L = S.hero.lvl, open = !!B && L >= D.BOUNTY.lvl, done = S.stats.bounties || 0, every = D.BOUNTY.chestEvery;
    return { open: open, lvl: D.BOUNTY.lvl, done: done, toChest: every - done % every, chestEvery: every, tokens: S.bag.gtoken || 0,
      swaps: { n: swapsToday(S), cost: open ? swapCost(S) : 0, resetsIn: S.realm ? dayLeft(S) : 0 }, focus: B ? B.focus : null,
      list: !open ? [] : B.list.map(function (b) {
        var Z = zoneById(b.zone), f = b.kind === 'foe' ? Z.foes[b.foe] : null, r = Z.rares[0], have = bountyHave(S, b), pace = bountyPace(S, b), free = bountyStale(S, b), cost = free ? 0 : swapCost(S);
        var g = b.kind === 'goods' ? goodsFrom(S, Z, b.key) : null, task = { type: 'fight', zone: Z.id };
        if (f) { task.foe = f.i; task.elite = 'never'; } else if (b.kind === 'elite') task.elite = 'only'; else if (g && g.foe != null) { task.foe = g.foe; task.elite = 'never'; }
        return { id: b.id, kind: b.kind, kindName: D.BOUNTY.kinds[b.kind].name, zone: Z.id, zoneName: Z.name, foe: f ? f.i : null, key: b.key || null,
          name: f ? f.nm : b.kind === 'elite' ? Z.elite.nm : g ? D.MATS[b.key].name : b.kind === 'rare' ? 'A rare beast' : 'Foes of ' + Z.name, text: bountyText(b),
          lvls: f ? [f.lvl, f.max] : b.kind === 'elite' ? [Z.elite.lvl, Z.elite.lvl] : b.kind === 'rare' ? [r.lvl, r.lvl] : [Z.min, Z.max],
          have: have, need: b.n, hours: b.n / pace, left: (b.n - have) / pace, tokens: b.tokens, focus: B.focus === b.id, task: task,
          swap: { cost: cost, can: S.coins >= cost, why: S.coins >= cost ? null : 'coins' } };
      }) };
  }
  // another bounty in place of this one, for coins (one the hero has outgrown: free)
  function bountySwap(S, id) {
    if (S.hero.lvl < D.BOUNTY.lvl) return { ok: false, why: 'level' };
    var i = bountyAt(S, id); if (i < 0) return { ok: false, why: 'unknown' };
    var b = S.bounty.list[i], free = bountyStale(S, b), cost = free ? 0 : swapCost(S), res = { ok: true, cost: cost, events: [] };
    if (S.coins < cost) return { ok: false, why: 'coins' };
    S.coins -= cost;
    if (!free) S.bounty.swaps = { day: dayKey(S), n: swapsToday(S) + 1 };
    S.bounty.last = bountyKey(b);
    res.id = bountyPut(S, res.events, i, b.kind).id;
    return res;
  }
  function setTitle(S, id) {
    if (id != null && S.titles.indexOf(id) < 0) return { ok: false, why: 'not earned' };
    S.title = id == null ? null : id;
    return { ok: true };
  }

  // ---- Talents (v3, D.TALENTS) ---------------------------------------------------------------------
  function levelTalentPoints(L) { return L < C.talentFrom ? 0 : Math.min(C.talentMax, Math.floor((L - C.talentFrom) / C.talentEvery) + 1); }
  function talentPoints(S) { return levelTalentPoints(S.hero.lvl) + ((S.talents && S.talents.bonus) || 0); }
  function talentSpent(S, ranks) { var n = 0, R = ranks || S.talents.ranks; for (var k in R) n += R[k]; return n; }
  // points spent in a branch on nodes shallower than depth d
  function branchSpent(ranks, cls, b, d) {
    var n = 0;
    for (var k in ranks) { var N = D.TALENT_NODES[k]; if (N && N.cls === cls && N.branch === b && N.depth < d) n += ranks[k]; }
    return n;
  }
  function talentWhy(S, id) {
    var N = D.TALENT_NODES[id], R = S.talents.ranks;
    if (!N) return 'unknown';
    if (N.cls !== S.cls) return 'class';
    if ((R[id] || 0) >= N.ranks) return 'max';
    if (talentSpent(S) >= talentPoints(S)) return 'points';
    if (branchSpent(R, S.cls, N.branch, N.depth) < N.need) return 'locked';
    return null;
  }
  function learnTalent(S, id) {
    var why = talentWhy(S, id);
    if (why) return { ok: false, why: why };
    S.talents.ranks[id] = (S.talents.ranks[id] || 0) + 1;
    S.curLoadout = null;
    clampVitals(S);
    return { ok: true, rank: S.talents.ranks[id] };
  }
  function respecCost(S) { return Math.round(C.respecBase * (1 + Math.pow(S.hero.lvl, 1.5)) * (1 + Math.min(4, S.talents.resets || 0))); }
  function resetTalents(S) {
    if (!talentSpent(S)) return { ok: false, why: 'nothing' };
    var cost = respecCost(S);
    if (S.coins < cost) return { ok: false, why: 'coins', cost: cost };
    S.coins -= cost;
    S.talents.ranks = {}; S.talents.resets = (S.talents.resets || 0) + 1;
    S.curLoadout = null;
    clampVitals(S);
    return { ok: true, cost: cost };
  }
  // a whole build is legal for this hero: its class, ranks in range, prerequisites, within the points
  function validBuild(S, ranks) {
    if (talentSpent(S, ranks) > talentPoints(S)) return false;
    for (var k in ranks) {
      var N = D.TALENT_NODES[k];
      if (!N || N.cls !== S.cls || ranks[k] < 0 || ranks[k] > N.ranks) return false;
      if (ranks[k] > 0 && branchSpent(ranks, S.cls, N.branch, N.depth) < N.need) return false;
    }
    return true;
  }
  // spend the free points in the class's suggested order
  function talentAuto(S) {
    var n = 0, B = D.TALENTS[S.cls].build;
    for (var i = 0; i < B.length; i++) if (!talentWhy(S, B[i])) { learnTalent(S, B[i]); n++; }
    return { ok: true, n: n };
  }
  function talentView(S) {
    var T = D.TALENTS[S.cls], R = S.talents.ranks, pts = talentPoints(S), spent = talentSpent(S), L = S.hero.lvl, next = null;
    for (var l = L + 1; l <= C.maxLevel; l++) if (levelTalentPoints(l) > levelTalentPoints(L)) { next = l; break; }
    return { points: pts, spent: spent, free: pts - spent, fromLevels: levelTalentPoints(L), fromQuests: S.talents.bonus || 0, nextAt: next,
      resetCost: respecCost(S), resets: S.talents.resets || 0, effects: talentFx(S),
      branches: T.branches.map(function (br) {
        return { id: br.id, name: br.name, spent: branchSpent(R, S.cls, br.id, 99), nodes: br.nodes.map(function (id) {
          var N = D.TALENT_NODES[id], why = talentWhy(S, id);
          return { id: id, name: N.name, text: N.text, key: N.key, v: N.v, depth: N.depth, rank: R[id] || 0, ranks: N.ranks, need: N.need, can: !why, why: why };
        }) };
      }) };
  }

  // ---- Tempering (v3: each gear slot's own rank, and the gathering tools) ---------------------------
  function temperTarget(t) { return D.SLOTS.indexOf(t) >= 0 ? 'slot' : D.TOOLS[t] ? 'tool' : null; }
  function temperNext(S, t) {
    var kind = temperTarget(t);
    if (!kind) return { why: 'unknown' };
    var r = kind === 'slot' ? temperRank(S, t) : (S.temperTools[t] || 0), max = kind === 'slot' ? C.temperMax : C.temperToolMax;
    if (r >= max) return { rank: r, max: max, cost: null, why: 'max' };
    var cost = kind === 'slot' ? D.temperCost(r + 1) : D.temperToolCost(t, r + 1), why = null;
    if (S.hero.lvl < C.temperLvl || S.hero.lvl < cost.lvl) why = 'level';
    else if (S.coins < cost.coins) why = 'coins';
    else if (!bagHas(S, cost.ins)) why = 'materials';
    return { rank: r, max: max, cost: cost, why: why };
  }
  function temper(S, t) {
    var n = temperNext(S, t);
    if (n.why) return { ok: false, why: n.why, cost: n.cost || null };
    S.coins -= n.cost.coins;
    for (var k in n.cost.ins) bagAdd(S, k, -n.cost.ins[k]);
    if (temperTarget(t) === 'slot') S.temper[t] = n.rank + 1; else S.temperTools[t] = n.rank + 1;
    log(S, 'Tempered the ' + (D.TOOLS[t] ? D.TOOLS[t].name : t) + ' to rank ' + (n.rank + 1) + '.');
    return { ok: true, rank: n.rank + 1, cost: n.cost };
  }
  function temperView(S) {
    return { unlocked: S.hero.lvl >= C.temperLvl, lvl: C.temperLvl,
      slots: D.SLOTS.map(function (sl) {
        var n = temperNext(S, sl), r = temperRank(S, sl);
        return { slot: sl, rank: r, max: C.temperMax, pct: C.temperPct * r, hp: C.temperHp * r, item: S.gear[sl] ? S.gear[sl].name : null,
          next: n.cost, can: !n.why, why: n.why, wyrd: n.cost ? (n.cost.ins.wyrd || 0) : 0 };
      }),
      tools: D.TOOL_IDS.map(function (to) {
        var n = temperNext(S, to), r = S.temperTools[to] || 0;
        return { tool: to, name: D.TOOLS[to].name, rank: r, max: C.temperToolMax, speed: C.temperToolPct * r, next: n.cost, can: !n.why, why: n.why };
      }) };
  }

  // ---- Reforging: coins for another bonus on a piece (2026-12-24) -------------------------------------
  // One bonus of a worn or carried piece is drawn anew as makeItem draws it: any kind the piece does not have in its other bonuses, the same range for its
  // item level. The new one is an offer the player takes or leaves; the coins are gone either way. On the item: rf (tries so far), offer {i, aff}; both absent
  // on a piece never reforged. The piece's worth, price and salvage do not change.
  function ownItem(S, id) {
    var i = findItem(S, id); if (i >= 0) return { it: S.items[i], slot: null };
    for (var s in S.gear) if (S.gear[s] && S.gear[s].id === id) return { it: S.gear[s], slot: s };
    return null;
  }
  function reforgeCost(it) {
    var c = C.rfHours * D.coinHour(ilvlOf(it)) * C.rfRar[it.rar], r = c >= 1000 ? 50 : 10;
    return Math.round(Math.max(1, Math.round(c / r)) * r * Math.min(C.rfTop, 1 + C.rfStep * (it.rf || 0)));
  }
  function reforgeWhy(S, it) { return !it.aff.length ? 'no bonuses' : it.offer ? 'offer' : S.coins < reforgeCost(it) ? 'coins' : null; }
  function affixRange(id, L) { var A = D.AFFIXES[id], k = D.affixScale(id, L); return [A.lo * k, A.hi * k]; }
  function bonusText(a) { return '+' + (D.AFFIXES[a[0]].grow === 'flat' ? (a[1] * 100).toFixed(1) + '%' : a[0] === 'power' ? a[1].toFixed(1) : Math.round(a[1])) + ' ' + D.AFFIXES[a[0]].name; }
  // the piece with bonus i put to a (null: left out)
  function withBonus(it, i, a) { var o = Object.assign({}, it); o.aff = it.aff.slice(); if (a) o.aff[i] = a; else o.aff.splice(i, 1); return o; }
  // {item, slot (worn in), usable, tries, cost, can, why, top (the price is at its highest), aff: [bonus], kinds: [{key, lo, hi}] every kind there is,
  //  offer: null | {i, old, now: bonus, d}}; a bonus: {key, v, lo, hi, dmg, tough (shares it adds for this hero), d (the same as a score)}; offer.d: new less old
  function reforgeView(S, id) {
    var O = ownItem(S, id); if (!O) return null;
    var it = O.it, L = ilvlOf(it), cl = baseClasses(D.BASES[it.base]), mine = !cl || cl.indexOf(S.cls) >= 0, slot = O.slot || it.slot, why = reforgeWhy(S, it);
    function bonus(i, a) {
      var r = affixRange(a[0], L), o = { key: a[0], v: a[1], lo: r[0], hi: r[1], dmg: 0, tough: 0, d: 0 };
      if (mine) { var x = worthWith(S, withBonus(it, i, a), slot), y = worthWith(S, withBonus(it, i, null), slot); o.dmg = x.dmg / y.dmg - 1; o.tough = x.tough / y.tough - 1; o.d = 1000 * Math.log(x.dmg * x.tough / (y.dmg * y.tough)); }
      return o;
    }
    var f = it.offer, old = f && bonus(f.i, it.aff[f.i]), now = f && bonus(f.i, f.aff);
    return { item: it, slot: O.slot, usable: mine, tries: it.rf || 0, cost: reforgeCost(it), can: !why, why: why, top: 1 + C.rfStep * (it.rf || 0) >= C.rfTop,
      aff: it.aff.map(function (a, i) { return bonus(i, a); }),
      kinds: D.AFFIX_IDS.map(function (k) { var r = affixRange(k, L); return { key: k, lo: r[0], hi: r[1] }; }),
      offer: f ? { i: f.i, old: old, now: now, d: now.d - old.d } : null };
  }
  function reforge(S, id, i) {
    var O = ownItem(S, id); if (!O) return { ok: false, why: 'no item' };
    var it = O.it, why = reforgeWhy(S, it); if (why) return { ok: false, why: why };
    if (!it.aff[i]) return { ok: false, why: 'unknown' };
    var cost = reforgeCost(it), pool = D.AFFIX_IDS.filter(function (k) { return !it.aff.some(function (a, j) { return j !== i && a[0] === k; }); });
    S.coins -= cost;
    it.offer = { i: i, aff: rollAffix(S, rPick(S, pool), ilvlOf(it)) }; it.rf = (it.rf || 0) + 1;
    var res = { ok: true, cost: cost, old: it.aff[i], now: it.offer.aff, events: [] };
    ev(S, res.events, { type: 'reforge', id: it.id, item: it.name, old: bonusText(res.old), now: bonusText(res.now), coins: cost });
    return res;
  }
  // take the offered bonus, or keep the old one
  function reforgeAnswer(S, id, take) {
    var O = ownItem(S, id); if (!O) return { ok: false, why: 'no item' };
    var it = O.it, f = it.offer; if (!f) return { ok: false, why: 'unknown' };
    var old = it.aff[f.i]; delete it.offer;
    var res = { ok: true, take: !!take, old: old, now: f.aff, events: [] };
    if (take) { it.aff[f.i] = f.aff; if (O.slot) clampVitals(S); log(S, 'Reforged the ' + it.name + ': ' + bonusText(old) + ' became ' + bonusText(f.aff) + '.'); }
    ev(S, res.events, { type: 'reforged', id: it.id, item: it.name, take: res.take, old: bonusText(old), now: bonusText(f.aff) });
    return res;
  }

  // ---- Lessons: coins for a trade's XP, a few a real day (2026-12-24) ----------------------------------
  // What an hour of a trade's own work brings at a level, with the best tool of the level and no other help: the best recipe or node, the time for its goods
  // counted (gathered or won; what refining them in the same trade gives is counted too).
  var tradeHour = {};
  function plainTime(trade, L, req) { var T = D.TRADES[trade], t = T.kind === 'gather' ? C.gatherTime * Math.pow(C.toolMult, D.tierFor(L) - 1) : C.craftTime; return t / (1 + C.tradeSpeedPerLvl * Math.max(0, L - req)); }
  function goodsTime(key, L, trade) {   // [seconds, XP in the trade] for one of a bag key
    var N = D.NODES[key], R = D.RECIPES[key], M = D.MATS[key];
    if (N) return [plainTime(N.trade, L, N.lvl), 0];
    if (M.kind === 'gem') return [plainTime('mining', L, D.TIERS[M.tier - 1].lvl) / C.gemChance, 0];
    if (R && R.out === key) return recipeTime(R, L, trade);
    return [M.kind === 'ess' ? C.lessonEss : C.lessonGood, 0];
  }
  function recipeTime(R, L, trade) {
    var t = plainTime(R.trade, L, R.lvl), x = R.trade === trade ? recipeXp(R) * (R.burn ? 1 - Math.max(0, C.burnBase - C.burnPerLvl * Math.max(0, L - R.lvl)) / 2 : 1) : 0;
    for (var k in R.ins) { var g = goodsTime(k, L, trade); t += R.ins[k] * g[0]; x += R.ins[k] * g[1]; }
    return [t, x];
  }
  function tradeXpHour(trade, L) {
    var key = trade + L, best = 0, k, g; if (tradeHour[key]) return tradeHour[key];
    if (D.TRADES[trade].kind === 'gather') { for (k in D.NODES) if (D.NODES[k].trade === trade && D.NODES[k].lvl <= L) best = Math.max(best, C.gatherXp * foeXp(D.NODES[k].lvl) / plainTime(trade, L, D.NODES[k].lvl)); }
    else for (k in D.RECIPES) if (D.RECIPES[k].trade === trade && D.RECIPES[k].lvl <= L) { g = recipeTime(D.RECIPES[k], L, trade); best = Math.max(best, g[1] / g[0]); }
    return (tradeHour[key] = best * 3600);
  }
  function lessonsLeft(S) { var o = S.lessons; return Math.max(0, C.lessonDay - (o && o.day === dayKey(S) ? o.n : 0)); }
  // {trade, master, xp (what the trade can still take under its cap), cost, left, day (lessons a day), resetsIn, can, why: cap | lessons | coins}
  function lessonView(S, trade) {
    var T = S.trades[trade]; if (!T || !D.TRADES[trade]) return null;
    var cap = Math.min(C.maxLevel, tradeCap(S)), room = -T.xp, l, c = C.lessonHours * D.coinHour(S.hero.lvl), left = lessonsLeft(S), capped = T.lvl >= cap;
    for (l = T.lvl; l < Math.min(cap + 1, C.maxLevel); l++) room += tradeXpToNext(l);
    var cost = Math.round(c / 50) * 50, why = capped ? 'cap' : !left ? 'lessons' : S.coins < cost ? 'coins' : null;
    return { trade: trade, master: D.MASTERS[trade], xp: capped ? 0 : Math.round(Math.min(room, C.lessonXpHours * tradeXpHour(trade, T.lvl))), cost: cost, left: left, day: C.lessonDay,
      resetsIn: dayLeft(S), can: !why, why: why };
  }
  function lesson(S, trade) {
    var V = lessonView(S, trade); if (!V) return { ok: false, why: 'unknown' };
    if (V.why) return { ok: false, why: V.why };
    var E = [], l0 = S.trades[trade].lvl, res = { ok: true, trade: trade, xp: V.xp, cost: V.cost, left: V.left - 1, events: [] };
    S.coins -= V.cost; S.lessons = { day: dayKey(S), n: C.lessonDay - V.left + 1 };
    ev(S, res.events, { type: 'lesson', trade: trade, master: V.master, xp: V.xp, coins: V.cost, left: res.left });
    log(S, 'Lesson from the ' + V.master + ': +' + V.xp + ' ' + D.TRADES[trade].name + ' XP for ' + V.cost + ' coins.');
    gainTradeXp(S, E, trade, V.xp);   // (its 'tradeXp' event stands for work done: left out)
    E.forEach(function (e) { if (e.type !== 'tradeXp') res.events.push(e); });
    res.levels = S.trades[trade].lvl - l0;
    return res;
  }

  // ---- The house (v3, D.ROOMS) ---------------------------------------------------------------------
  function roomNext(S, id) {
    var R = D.ROOMS[id];
    if (!R) return { why: 'unknown' };
    var k = (S.house[id] || 0);
    if (k >= R.max) return { level: k, cost: null, why: 'max' };
    var cost = D.roomCost(id, k + 1), why = null;
    if (S.hero.lvl < C.houseLvl || S.hero.lvl < cost.req) why = 'level';
    else if (S.coins < cost.coins) why = 'coins';
    else if (!bagHas(S, cost.ins)) why = 'materials';
    return { level: k, cost: cost, why: why };
  }
  function buildRoom(S, id) {
    var n = roomNext(S, id);
    if (n.why) return { ok: false, why: n.why, cost: n.cost || null };
    S.coins -= n.cost.coins;
    for (var k in n.cost.ins) bagAdd(S, k, -n.cost.ins[k]);
    S.house[id] = n.level + 1;
    log(S, (n.level ? 'Raised the ' : 'Built the ') + D.ROOMS[id].name + (n.level ? ' to level ' + (n.level + 1) : '') + '.');
    clampVitals(S);
    return { ok: true, level: n.level + 1, cost: n.cost };
  }
  function houseView(S) {
    return { unlocked: S.hero.lvl >= C.houseLvl, lvl: C.houseLvl, effects: houseFx(S), bagSize: bagSize(S), offlineCap: offlineCap(S),
      rooms: D.ROOM_IDS.map(function (id) {
        var R = D.ROOMS[id], n = roomNext(S, id), k = S.house[id] || 0, fx = {};
        for (var e in R.fx) fx[e] = R.fx[e] * k;
        return { id: id, name: R.name, text: R.text, level: k, max: R.max, fx: fx, perLevel: R.fx, next: n.cost, can: !n.why, why: n.why };
      }) };
  }

  // ---- Loadouts (v3) ---------------------------------------------------------------------------------
  // state.loadouts [{name, gear {slot: item id}, talents {node: rank}, pet}], state.autoLoadout {fight|gather|craft: index},
  // state.curLoadout: the one worn (cleared by a manual gear or talent change)
  function saveLoadout(S, name, i) {
    var lo = { name: String(name || ('Loadout ' + (S.loadouts.length + 1))).slice(0, 40), gear: {}, talents: JSON.parse(JSON.stringify(S.talents.ranks)),
      pet: S.pet ? S.pet.fam : null };
    D.SLOTS.forEach(function (sl) { lo.gear[sl] = S.gear[sl] ? S.gear[sl].id : null; });
    if (i != null && i >= 0 && i < S.loadouts.length) S.loadouts[i] = lo;
    else {
      if (S.loadouts.length >= C.loadoutMax) return { ok: false, why: 'full' };
      S.loadouts.push(lo); i = S.loadouts.length - 1;
    }
    S.curLoadout = i;
    return { ok: true, i: i };
  }
  function applyLoadout(S, i) {
    var lo = S.loadouts[i];
    if (!lo) return { ok: false, why: 'none' };
    var res = { ok: true, i: i, name: lo.name, equipped: [], missing: [], talents: null, pet: null };
    D.SLOTS.forEach(function (sl) {
      var id = lo.gear[sl];
      if (id == null) return;
      var cur = S.gear[sl];
      if (cur && cur.id === id) return;
      if (sl === 'ring1' || sl === 'ring2') {
        var other = sl === 'ring1' ? 'ring2' : 'ring1';
        if (S.gear[other] && S.gear[other].id === id) { S.gear[sl] = S.gear[other]; S.gear[other] = cur; res.equipped.push(sl); return; }
      }
      var k = findItem(S, id);
      if (k < 0) { res.missing.push({ slot: sl, id: id, why: 'gone' }); return; }
      var it = S.items[k], fits = it.slot === 'ring' ? (sl === 'ring1' || sl === 'ring2') : it.slot === sl;
      if (!fits || !usable(S, it)) { res.missing.push({ slot: sl, id: id, why: 'cannot use' }); return; }
      S.items.splice(k, 1); S.gear[sl] = it;
      if (cur) S.items.push(cur);
      res.equipped.push(sl);
    });
    if (lo.talents) {
      if (validBuild(S, lo.talents)) { S.talents.ranks = JSON.parse(JSON.stringify(lo.talents)); res.talents = true; }
      else res.talents = 'invalid';
    }
    if (lo.pet && S.pet && D.PETS[lo.pet]) { S.pet.fam = lo.pet; res.pet = lo.pet; }
    S.curLoadout = i;
    clampVitals(S);
    return res;
  }
  function deleteLoadout(S, i) {
    if (!S.loadouts[i]) return { ok: false, why: 'none' };
    S.loadouts.splice(i, 1);
    function fix(x) { return x == null ? null : x === i ? null : x > i ? x - 1 : x; }
    for (var k in S.autoLoadout) S.autoLoadout[k] = fix(S.autoLoadout[k]);
    S.curLoadout = fix(S.curLoadout);
    return { ok: true };
  }
  function setAutoLoadout(S, kind, i) {
    if (kind !== 'fight' && kind !== 'gather' && kind !== 'craft') return { ok: false, why: 'kind' };
    if (i != null && !S.loadouts[i]) return { ok: false, why: 'none' };
    S.autoLoadout[kind] = i == null ? null : i;
    return { ok: true };
  }
  // wear the loadout set for a task type when a task of that type starts
  function autoLoadout(S, E, kind) {
    var a = S.autoLoadout, i = a ? a[kind] : null;
    if (i == null || !S.loadouts || !S.loadouts[i] || S.curLoadout === i) return null;
    var r = applyLoadout(S, i);
    if (E) ev(S, E, { type: 'loadout', who: 'hero', i: i, name: r.name, auto: true, kind: kind, equipped: r.equipped, missing: r.missing });
    log(S, 'Changed into "' + r.name + '" for ' + kind + (r.missing.length ? ' (' + r.missing.length + ' missing)' : '') + '.');
    return r;
  }
  function loadoutView(S) {
    return { max: C.loadoutMax, current: S.curLoadout, auto: Object.assign({}, S.autoLoadout),
      list: S.loadouts.map(function (lo, i) {
        var missing = 0, n = 0;
        D.SLOTS.forEach(function (sl) {
          var id = lo.gear[sl]; if (id == null) return; n++;
          if (findItem(S, id) < 0 && !D.SLOTS.some(function (s2) { return S.gear[s2] && S.gear[s2].id === id; })) missing++;
        });
        return { i: i, name: lo.name, slots: n, missing: missing, talents: talentSpent(S, lo.talents || {}), pet: lo.pet, worn: S.curLoadout === i };
      }) };
  }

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
    S.curLoadout = null;
    clampVitals(S);
    return { ok: true, slot: gs };
  }
  function unequip(S, slot) {
    if (slot === 'ring') slot = S.gear.ring1 ? 'ring1' : 'ring2';
    var cur = S.gear[slot];
    if (!cur) return { ok: false, why: 'empty' };
    if (S.items.length >= bagSize(S)) return { ok: false, why: 'bag full' };
    S.gear[slot] = null; S.items.push(cur);
    S.curLoadout = null;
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
  function matValue(S, key) {
    var M = D.MATS[key];
    return M ? M.value : 0;
  }
  var SALVAGE_MAT = { ore: 'bar', wood: 'plank', lea: 'leather', fibre: 'cloth', gem: 'gem' };
  // salvage: the item's refined material (bars for metal, planks, leather, cloth, gems) and essences of its tier
  // Always less than went into it: at most all but one of its materials; a piece of a single bar (gauntlets, a dirk) gives one ore (hide, fibre), a ring
  // its bar. (Until 2026-12-24 gauntlets gave back 1.14 bars for each bar: smithing without end for nothing.)
  var SALVAGE_RAW = { bar: 'ore', plank: 'log', leather: 'skin', cloth: 'fibre' };
  function salvageMat(base) { var B = D.BASES[base], m = B.slot === 'ring' ? 'bar' : SALVAGE_MAT[B.mat || 'ore']; return matUnits(base) > 1 ? m : SALVAGE_RAW[m]; }
  function salvageOf(it) {
    var en = D.SALVAGE_ESS[it.rar];
    return { bars: Math.max(1, Math.min(D.SALVAGE_BARS[it.rar], matUnits(it.base) - 1)), key: salvageMat(it.base) + it.tier, ess: en, essKey: en ? 'ess' + it.tier : null };
  }
  function salvage(S, id) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    var r = salvageOf(S.items[i]);
    S.items.splice(i, 1);
    bagAdd(S, r.key, r.bars);
    if (r.ess) bagAdd(S, r.essKey, r.ess);
    r.ok = true; return r;
  }

  // ---- Offline -----------------------------------------------------------------------------------
  function newSummary(S, req, secs) {
    return { requested: req, seconds: secs, capped: req > secs, cap: offlineCap(S), early: S.hero.lvl < C.offlineFull,   // (the cap as it was when the hero was left)
      xp: 0, lvlFrom: S.hero.lvl, lvlTo: S.hero.lvl,
      kills: 0, elites: 0, rares: 0, defeats: 0, coins: 0, goods: {}, items: [], food: {}, potions: {}, gathered: {}, crafted: {},
      used: {}, tradeXp: {}, tradeLevels: {}, collected: [], tasksDone: 0, ended: [], stoppedBy: null, idle: 0, quests: [], questlines: [],
      bounties: { done: 0, tokens: 0, chests: 0, wyrd: 0 } };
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
        case 'questDone': if (sum.quests) sum.quests.push({ id: e.id, title: e.title, zone: e.zone, coins: e.coins, xp: e.xp }); break;
        case 'bountyDone': if (sum.bounties) { sum.bounties.done++; sum.bounties.tokens += e.tokens; sum.bounties.wyrd += e.wyrd; if (e.chest) { sum.bounties.chests++; sum.items.push(e.item); } } break;
        case 'questlineDone': if (sum.questlines) sum.questlines.push({ zone: e.zone, name: e.name, titleName: e.titleName }); break;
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
      var E0 = [], BE = [];
      if (S.act.phase !== 'idle' && S.act.phase !== 'rest' && S.act.phase !== 'recover') S.act = idleAct();
      var used = stepInner(S, chunk, E0, { stopOnTaskChange: true });
      absorb(sum, E0, S);
      questScan(S, E0, null);
      bountyScan(S, E0, BE);
      absorb(sum, BE, null);
      return Math.max(used, 1e-6);
    }
    var c = clone(S);
    c.tasks = [Object.assign({}, task, { count: null, done: 0 })];
    c.act = idleAct();
    c.noRare = true;                 // rare beasts are rolled below, kill by kill
    var sampleT = Math.min(chunk, C.offlineSample);
    var samp = newSummary(c, 0, 0), E = [];
    stepInner(c, sampleT, E, null);
    var drops = { normal: [], elite: [] }, byName = {}, i;
    for (i = 0; i < E.length; i++) {
      if (E[i].type === 'loot' && E[i].item) drops[E[i].elite ? 'elite' : 'normal'].push(E[i].lvl);
      if (E[i].type === 'foeDeath' && !E[i].foe.elite && !E[i].foe.rare) byName[E[i].foe.name] = (byName[E[i].foe.name] || 0) + 1;
    }
    absorb(samp, E, null);
    if (samp.kills === 0) {
      sum.defeats += samp.defeats;
      var t0 = Math.min(chunk, sampleT);
      S.clock += t0;
      var whyNone = sum.foodOut && !foodCount(S) ? 'food' : 'defeats';   // (it won while it had food)
      endTask(S, [], whyNone); taskEnded(sum, task, whyNone);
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
    if (S.stats.zoneKills && kills) S.stats.zoneKills[task.zone] = (S.stats.zoneKills[task.zone] || 0) + kills;
    task.done += kills;
    // quest progress from the stretch's counts (kills of each foe in the sample's shares)
    var qn = {};
    for (var nm in byName) qn[nm] = Math.round(byName[nm] * f);
    questCredit(S, task.zone, qn, elites, kills, []);
    var coins = Math.round(samp.coins * f);
    S.coins += coins; S.stats.coins += coins; sum.coins += coins;
    var zg = {}, rareAt = [];   // (for the bounties)
    for (var g in samp.goods) { var gn = sRound(S, samp.goods[g] * f); bagAdd(S, g, gn); addTo(sum.goods, g, gn); if (D.MATS[g].goods) zg[g] = gn; }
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
        if (S.hero.lvl >= r.lvl - 2) { grantKill(S, E3, makeFoe(r, Z, 'rare', r.lvl)); sum.kills++; sum.rares++; rareAt.push(i); }
        else { S.stats.defeats++; sum.defeats++; }
      }
    }
    for (k2 = 0; k2 < E3.length; k2++) if (E3[k2].type === 'xp' || E3[k2].type === 'loot' || E3[k2].type === 'collect') absorb(sum, [E3[k2]], null);
    var E4 = [];
    bountyStretch(S, E4, task.zone, kills, elites, byName, zg, rareAt);
    bountyScan(S, E3.filter(function (e) { return e.type === 'loot'; }), E4);   // (the rare beasts' own goods)
    absorb(sum, E4, null);
    var xp = Math.round(samp.xp * f);
    sum.xp += xp;
    gainXp(S, E2, xp);
    S.stats.fightTime += (c.stats.fightTime - S.stats.fightTime) * f;
    S.clock += t;
    sum.lvlTo = S.hero.lvl;
    S.act = idleAct();
    // the food is gone: the hero fights on without, as in live play (until 2026-12-24 the task ended here and the hero stood idle all night, while one
    // who had set out with no food at all fought on); the next stretch is sampled with the empty bag
    if (starve) sum.foodOut = true;
    if (done) { endTask(S, [], 'done'); taskEnded(sum, task, 'done'); }
    return Math.max(t, 1e-6);
  }
  function offline(S, seconds) {
    var secs = clamp(seconds || 0, 0, offlineCap(S));
    var sum = newSummary(S, seconds || 0, secs);
    var left = secs, guard = 0;
    while (left > 1e-6 && guard++ < 1000) {
      var task = S.tasks[0];
      if (!task) { S.clock += left; sum.idle += left; break; }
      autoLoadout(S, null, task.type);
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
        questScan(S, E, null);
        left -= Math.max(used, 1e-6);
      }
      pruneBuffs(S, []);
      var QE = [];
      questTick(S, QE);
      bountyTick(S, QE);
      absorb(sum, QE, null);
    }
    var GE = [];
    guideTick(S, GE);
    sum.guide = GE.map(function (e) { sum.coins += e.reward; return { id: e.id, title: e.title, reward: e.reward }; });
    sum.lvlTo = S.hero.lvl;
    // v4: the realm moves on for the whole absence (not only the capped part: rivals do not stop), up to realmCatchMax
    if (S.realm) {
      var rs = clamp(seconds || 0, 0, C.realmCatchMax), RE = [];
      sum.realm = realmAdvance(S, rs, RE, true);
      sum.realm.seconds = rs;
      sum.realmEvents = RE;
    }
    return sum;
  }

  // ==== v4: the simulated realm =======================================================================
  // Realm time state.realm.t (seconds) runs with step and offline; once a realm tick (C.realmTick, a realm minute) the
  // realm moves: rival milestones and chatter into the feed, market listings and buy orders fill, guild orders expire
  // and refresh, the war effort starts / ends, realm-first titles are claimed, daily tasks roll over, achievements and
  // records are checked. Rivals are pure functions of the realm seed and realm time (nothing about them is saved).
  // The realm never draws from state.rng (its randomness is hashed from the realm seed), so fights are unchanged;
  // the few items it makes (gear offers, crates) use a hashed RNG swapped in for the call (withRng).
  function h32(a, b, c, d) {
    var h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B);
    h ^= h >>> 15; h = Math.imul(h ^ (b | 0), 0xC2B2AE35);
    h ^= h >>> 13; h = Math.imul(h ^ (c | 0), 0x27D4EB2F);
    h ^= h >>> 16; h = Math.imul(h ^ (d | 0), 0x165667B1);
    h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
    return h >>> 0;
  }
  function hr(a, b, c, d) { return h32(a, b, c, d) / 4294967296; }
  function noise1(seed, kh, t, P) {
    var x = t / P, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
    var a = hr(seed, kh, i, P) * 2 - 1, b = hr(seed, kh, i + 1, P) * 2 - 1;
    return a + (b - a) * s;
  }
  function withRng(S, seed, fn) { var keep = S.rng; S.rng = seed >>> 0; try { return fn(); } finally { S.rng = keep; } }
  function rev(S, E, o) { if (E) ev(S, E, o); return o; }
  function fillT(tpl, o) { return tpl.replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  function kindOf(key) { return String(key).replace(/\d+$/, ''); }
  function tierOfKey(key) { var m = /(\d+)$/.exec(key); return m ? +m[1] : 0; }
  var GATHER_IDS = D.TRADE_IDS.filter(function (t) { return D.TRADES[t].kind === 'gather'; });
  var CRAFT_IDS = D.TRADE_IDS.filter(function (t) { return D.TRADES[t].kind === 'craft'; });
  var ALL_RARES = []; D.ZONES.forEach(function (Z) { Z.rares.forEach(function (r) { ALL_RARES.push(r); }); });
  var H100 = D.RIVAL_LVL_HOURS[D.RIVAL_LVL_HOURS.length - 1][1];
  var N_COLL = Object.keys(D.COLLECTIBLES).length;

  // ---- rivals -------------------------------------------------------------------------------------------
  var RCACHE = {};
  function realmData(S) {
    var seed = S.realm.seed, c = RCACHE[seed];
    if (!c) c = RCACHE[seed] = { rivals: genRivals(seed), firsts: null, shareH: null, share: null };
    return c;
  }
  function genRivals(seed) {
    var kinds = [], i, j;
    D.RIVAL_KIND_IDS.forEach(function (k) { for (var n = 0; n < D.RIVAL_KINDS[k].n; n++) kinds.push(k); });
    while (kinds.length < C.rivalCount) kinds.push('steady');
    for (i = kinds.length - 1; i > 0; i--) { j = Math.floor(hr(seed, 1, i, 0) * (i + 1)); var tmp = kinds[i]; kinds[i] = kinds[j]; kinds[j] = tmp; }
    var used = {}, out = [], p0 = Math.floor(hr(seed, 2, 0, 0) * 8);
    for (i = 0; i < C.rivalCount; i++) {
      var people = D.PEOPLE_IDS[(i + p0) % 8], pool = D.RIVAL_NAMES[people], g = pool[0];
      var st = Math.floor(hr(seed, 3, i, 0) * pool.length);
      for (j = 0; j < pool.length; j++) { g = pool[(st + j) % pool.length]; if (!used[g]) break; }
      used[g] = 1;
      var fam = D.RIVAL_FAMILIES[Math.floor(hr(seed, 4, i, 0) * D.RIVAL_FAMILIES.length)];
      var K = D.RIVAL_KINDS[kinds[i]];
      function rr(r, k) { return r[0] + (r[1] - r[0]) * hr(seed, k, i, 0); }
      var t1 = GATHER_IDS[Math.floor(hr(seed, 9, i, 0) * GATHER_IDS.length)], t2 = CRAFT_IDS[Math.floor(hr(seed, 10, i, 0) * CRAFT_IDS.length)];
      var fav = hr(seed, 11, i, 0) < 0.5 ? [t1, t2] : [t2, t1];
      if (hr(seed, 12, i, 0) < 0.6) { var rest = D.TRADE_IDS.filter(function (t) { return fav.indexOf(t) < 0; }); fav.push(rest[Math.floor(hr(seed, 13, i, 0) * rest.length)]); }
      var shares = {}; fav.forEach(function (t, k) { shares[t] = D.RIVAL_SHARES[k]; });
      out.push({ i: i, id: 'r' + i, name: g + ' ' + fam, given: g, people: people, cls: D.PEOPLES[people].cls, faction: D.PEOPLES[people].faction, kind: K.id,
        rate: rr(K.rate, 6), skill: rr(K.skill, 7), head: rr(K.head, 8), tskill: rr([0.8, 1.25], 15), luck: rr([0.6, 1.5], 16), phase: hr(seed, 14, i, 0) * 2 * Math.PI, fav: fav, shares: shares,
        other: K.id === 'nolife' ? C.rivalOtherNolife : C.rivalOther });
    }
    return out;
  }
  // play hours by realm time t: a steady rate with a weekly wave (monotone: the wave is smaller than the rate)
  function rivalHours(R, t) {
    var w = 2 * Math.PI / (7 * 86400);
    return Math.max(0, R.head + R.rate * (t + C.rivalWobble * (Math.cos(R.phase) - Math.cos(w * t + R.phase)) / w) / 3600);
  }
  function tabLvl(tab, h) {
    if (h <= 0) return 1;
    for (var j = 1; j < tab.length; j++) if (h <= tab[j][1]) return tab[j - 1][0] + (tab[j][0] - tab[j - 1][0]) * (h - tab[j - 1][1]) / (tab[j][1] - tab[j - 1][1]);
    return tab[tab.length - 1][0];
  }
  function rivalLevel(R, h) { return clamp(Math.floor(tabLvl(D.RIVAL_LVL_HOURS, h * R.skill) + 1e-9), 1, C.maxLevel); }
  function rivalTrade(R, trade, h, L) {
    var lv = Math.floor(tabLvl(D.RIVAL_TRADE_HOURS, h * (R.shares[trade] || R.other) * (R.tskill || 1)) + 1e-9);
    return clamp(lv, 1, Math.min(C.maxLevel, L + (L < C.capHeroLvl ? C.capLow : C.capHigh)));
  }
  function rivalRares(R, h, L) { return L >= 9 ? Math.floor(Math.max(0, h - 4) * C.rivalRareRate * (R.luck || 1)) : 0; }
  function rivalColl(h, R) { return Math.min(N_COLL, Math.floor(h * C.rivalCollRate * ((R && R.luck) || 1))); }
  function rivalLines(R, h, L) {
    var n = 0;
    for (var i = 0; i < D.ZONES.length; i++) {
      var Z = D.ZONES[i], dv = Z.kind === 'delve';
      if (Z.max >= C.maxLevel ? (L >= C.maxLevel && h * R.skill >= H100 + (dv ? 20 : 10)) : L >= Z.max + (dv ? 2 : 1)) n++;
    }
    return n;
  }
  function rivalSnap(R, t) {
    var h = rivalHours(R, t), L = rivalLevel(R, h), tr = {}, sum = 0;
    D.TRADE_IDS.forEach(function (k) { tr[k] = rivalTrade(R, k, h, L); sum += tr[k]; });
    var rares = rivalRares(R, h, L), coll = rivalColl(h, R), lines = rivalLines(R, h, L);
    return { hours: h, lvl: L, trades: tr, rares: rares, coll: coll, lines: lines,
      ach: Math.round(L * 5 + sum / 2 + lines * 15 + rares * 3 + coll * 5) };
  }
  function rivalMeets(R, id, t) {
    var h = rivalHours(R, t), L = rivalLevel(R, h);
    switch (id) {
      case 'rf_lvl60': return L >= 60;
      case 'rf_lvl100': return L >= 100;
      case 'rf_gather100': return GATHER_IDS.some(function (k) { return rivalTrade(R, k, h, L) >= 100; });
      case 'rf_craft100': return CRAFT_IDS.some(function (k) { return rivalTrade(R, k, h, L) >= 100; });
      case 'rf_trades': return D.TRADE_IDS.every(function (k) { return rivalTrade(R, k, h, L) >= 100; });
      case 'rf_quests': return rivalLines(R, h, L) >= D.ZONES.length;
      case 'rf_rares': return L >= 100 && rivalRares(R, h, L) >= 4 * ALL_RARES.length;
      case 'rf_collect': return rivalColl(h, R) >= 40;
      case 'rf_temper': return L >= 100 && h * R.skill >= H100 + 60;
    }
    return false;
  }
  // when each realm-first would fall to a rival (the earliest rival; bisection on a monotone test), or null
  function firstTimes(S) {
    var c = realmData(S);
    if (c.firsts) return c.firsts;
    var out = {};
    D.REALM_FIRST_IDS.forEach(function (id) {
      var best = null;
      c.rivals.forEach(function (R) {
        if (!rivalMeets(R, id, C.firstHorizon)) return;
        var lo = 0, hi = C.firstHorizon;
        if (rivalMeets(R, id, 0)) hi = 0;
        else for (var k = 0; k < 40; k++) { var mid = (lo + hi) / 2; if (rivalMeets(R, id, mid)) hi = mid; else lo = mid; }
        if (!best || hi < best.t) best = { t: Math.ceil(hi), rival: R.i, name: R.name };
      });
      out[id] = best;
    });
    c.firsts = out;
    return out;
  }
  function playerMeets(S, id) {
    switch (id) {
      case 'rf_lvl60': return S.hero.lvl >= 60;
      case 'rf_lvl100': return S.hero.lvl >= 100;
      case 'rf_gather100': return GATHER_IDS.some(function (k) { return S.trades[k].lvl >= 100; });
      case 'rf_craft100': return CRAFT_IDS.some(function (k) { return S.trades[k].lvl >= 100; });
      case 'rf_trades': return D.TRADE_IDS.every(function (k) { return S.trades[k].lvl >= 100; });
      case 'rf_quests': return (S.stats.questlines || 0) >= D.ZONES.length;
      case 'rf_rares': return ALL_RARES.every(function (r) { return (S.stats.rareKills || {})[r.id] > 0; });
      case 'rf_collect': return collectedCount(S) >= 40;
      case 'rf_temper': return D.SLOTS.every(function (sl) { return temperRank(S, sl) >= C.temperMax; });
    }
    return false;
  }
  function tierShare(S, tier) {
    var c = realmData(S), hI = Math.floor(S.realm.t / 3600);
    if (c.shareH !== hI) {
      c.shareH = hI; c.share = [];
      for (var k = 0; k <= D.TIERS.length; k++) c.share.push(0);
      c.rivals.forEach(function (R) { c.share[D.tierFor(rivalLevel(R, rivalHours(R, S.realm.t)))]++; });
    }
    return c.share[tier] / c.rivals.length;
  }

  // ---- realm state ----------------------------------------------------------------------------------------
  function newRealm(S, now, tz, t0) {
    t0 = t0 || 0;
    var R = S.realm = { seed: h32(S.seed, 0x5EA1, 7, 0), t: t0, tick: Math.floor(t0 / C.realmTick), wall: now != null ? now : C.realmEpoch, tz: tz || 0,
      feed: [], feedN: 0,
      market: { p: {}, pt: {}, listings: [], buys: [], gear: [], offers: [], offersAt: -1, hist: [], nextId: 1 },
      orders: { board: [], serial: 0, standing: 0 },
      exch: { week: -1, bought: {} }, owned: {}, bagPlus: 0, offlineH: 0, unlocks: [], mounts: [],
      war: { cur: null, last: -1, history: [], bestTier: 0 },
      firsts: {}, daily: { day: null, tasks: [], streak: 0, best: 0 }, hour: null };
    ordersRefresh(S, null);
    offersRefresh(S);
    dailyCheck(S, null);
    for (var m = R.tick - 15; m <= R.tick; m++) feedMinute(S, m, null, true);
    return R;
  }
  function addV4(S, now, tz) {
    var st = S.stats;
    ['ordersFilled', 'marketSold', 'marketBought', 'exchangeBought', 'warTurnIns', 'warPoints', 'warWins', 'dailyDone'].forEach(function (k) { if (st[k] == null) st[k] = 0; });
    if (!st.zoneKills) st.zoneKills = {};
    if (!S.ach) S.ach = {};
    if (!S.records) S.records = { best: {}, timeline: [], marks: {} };
    if (!S.realm) newRealm(S, now, tz, Math.round(S.clock || 0));
  }
  // the page tells the rules the real clock (ms) and the time zone offset (minutes, Date#getTimezoneOffset): daily
  // tasks and the "heroes active" count follow it
  function syncClock(S, nowMs, tzMin) {
    if (isFinite(nowMs)) S.realm.wall = nowMs;
    if (isFinite(tzMin)) S.realm.tz = tzMin;
    return { ok: true, day: dayKey(S) };
  }
  // advance realm time by dt seconds; events into E; returns the realm summary of what happened (see realmAbsorb)
  function realmAdvance(S, dt, E, offline) {
    var R = S.realm, E2 = E || [], n0 = E2.length;
    if (offline) dailyCheck(S, E2);
    var tEnd = R.t + Math.max(0, dt), wEnd = R.wall + Math.max(0, dt) * 1000, last = Math.floor(tEnd / C.realmTick);
    while (R.tick < last) {
      R.tick++;
      var tm = R.tick * C.realmTick;
      R.wall += (tm - R.t) * 1000; R.t = tm;
      realmMinute(S, R.tick, E2, offline);
    }
    R.t = tEnd; R.wall = wEnd;
    if (offline) { R.hour = null; realmChecks(S, E2); }
    return realmAbsorb(E2.slice(n0));
  }
  function realmMinute(S, m, E, offline) {
    feedMinute(S, m, E, false);
    marketMinute(S, E);
    ordersMinute(S, m, E);
    warMinute(S, E);
    dailyCheck(S, E);
    realmChecks(S, E);
    if (!offline) hourRecord(S);
  }
  // realm-firsts, achievements and the record book's milestones (also callable by the page after an action)
  function realmChecks(S, E) {
    var E2 = E || [];
    firstsCheck(S, E2);
    achTick(S, E2);
    milestoneTick(S, E2);
    return E2;
  }
  function realmAbsorb(E) {
    var s = { feed: 0, milestones: 0, marketSold: {}, marketCoins: 0, bought: {}, gearSold: 0, gearCoins: 0, expired: 0, ordersNew: 0, ordersExpired: 0,
      war: [], warStarted: [], firsts: [], achievements: [], daily: [], dailyAll: 0, standing: null };
    E.forEach(function (e) {
      switch (e.type) {
        case 'feed': s.feed++; if (e.kind === 'milestone') s.milestones++; break;
        case 'marketSale': addTo(s.marketSold, e.key, e.n); s.marketCoins += e.coins; break;
        case 'marketBought': addTo(s.bought, e.key, e.n); break;
        case 'marketGearSold': s.gearSold++; s.gearCoins += e.coins; break;
        case 'marketExpired': s.expired++; break;
        case 'orderNew': s.ordersNew++; break;
        case 'orderExpired': s.ordersExpired++; break;
        case 'warStart': s.warStarted.push(e.name); break;
        case 'warEnd': s.war.push({ name: e.name, won: e.won, faction: e.faction, tier: e.tier, mount: e.mount }); break;
        case 'realmFirst': s.firsts.push({ id: e.id, name: e.name, title: e.title, who: e.who, you: e.you }); break;
        case 'achievement': s.achievements.push({ id: e.id, name: e.name, pts: e.pts }); break;
        case 'dailyDone': s.daily.push({ id: e.id, text: e.text }); break;
        case 'dailyAll': s.dailyAll++; break;
        case 'standing': s.standing = e.level; break;
      }
    });
    return s;
  }

  // ---- feed ---------------------------------------------------------------------------------------------------
  function feedPush(S, E, ch, msg, who, kind, at) {
    var R = S.realm, f = { t: at != null ? at : R.t, ch: ch, msg: msg, who: who || null, kind: kind || ch };
    R.feed.push(f);
    if (R.feed.length > C.feedSize) R.feed.splice(0, R.feed.length - C.feedSize);
    R.feedN++;
    rev(S, E, { type: 'feed', ch: ch, msg: msg, who: f.who, kind: f.kind });
  }
  function pickT(arr, seed, a, b) { return arr[Math.floor(hr(seed, a, b, 7) * arr.length)]; }
  var CHAT_KINDS = ['ore', 'bar', 'log', 'plank', 'herb', 'fibre', 'cloth', 'fish', 'skin', 'leather', 'gem', 'ess', 'food', 'pot', 'might', 'guard', 'swift'];
  function fmtPrice(p) { return p >= 10 ? String(Math.round(p)) : String(Math.round(p * 10) / 10); }
  function feedMinute(S, m, E, prime) {
    var R = S.realm, seed = R.seed, c = realmData(S), t1 = m * C.realmTick, t0 = t1 - C.realmTick, F = D.FEED, k = 0;
    // each rival's values at the minute before are kept (pure functions of the seed and time, so shared by saves)
    var P = c.fm && c.fm.m === m - 1 ? c.fm : null, N = { m: m, h: [], L: [], tr: [], q: [] };
    c.rivals.forEach(function (Rv, ri) {
      var h0 = P ? P.h[ri] : rivalHours(Rv, t0), h1 = rivalHours(Rv, t1);
      var L0 = P ? P.L[ri] : rivalLevel(Rv, h0), L1 = rivalLevel(Rv, h1);
      var tr0 = P ? P.tr[ri] : Rv.fav.map(function (tr) { return rivalTrade(Rv, tr, h0, L0); }), tr1 = Rv.fav.map(function (tr) { return rivalTrade(Rv, tr, h1, L1); });
      var q0 = P ? P.q[ri] : rivalLines(Rv, h0, L0), q1 = L1 !== L0 || L1 >= C.maxLevel || !P ? rivalLines(Rv, h1, L1) : q0;
      N.h.push(h1); N.L.push(L1); N.tr.push(tr1); N.q.push(q1);
      if (h1 - h0 < 1e-12) return;
      var o = { who: Rv.name };
      function post(arr, extra) { for (var x in extra) o[x] = extra[x]; feedPush(S, E, 'general', fillT(pickT(arr, seed, m, Rv.i * 8 + (k++)), o), Rv.name, 'milestone', t1); }
      if (L1 > L0 && (L1 % 5 === 0 || L1 >= 90)) post(F.level, { lvl: L1 });
      Rv.fav.forEach(function (tr, j) {
        var a = tr0[j], b = tr1[j];
        if (Math.floor(b / 25) > Math.floor(a / 25)) post(F.trade, { lvl: Math.floor(b / 25) * 25, trade: D.TRADES[tr].name, noun: D.TRADE_NOUNS[tr] });
      });
      if (q1 > q0) post(F.line, { line: D.QUESTLINES[D.ZONES[Math.min(q1, D.ZONES.length) - 1].id].name });
      if (rivalRares(Rv, h1, L1) > rivalRares(Rv, h0, L0)) {
        var el = ALL_RARES.filter(function (r) { return r.lvl <= L1 + 2 && r.lvl >= L1 - 15; });
        if (!el.length) el = ALL_RARES.filter(function (r) { return r.lvl <= L1 + 2; });
        if (el.length) post(F.rare, { beast: el[Math.floor(hr(seed, 15, m, Rv.i) * el.length)].title });
      }
      if (rivalColl(h1, Rv) > rivalColl(h0, Rv)) {
        var zs = D.ZONES.filter(function (Z) { return Z.min <= L1; }), Z = zs[Math.floor(hr(seed, 16, m, Rv.i) * zs.length)] || D.ZONES[0];
        post(F.collect, { thing: D.COLLECTIBLES[hr(seed, 17, m, Rv.i) < 0.7 ? Z.trophy : Z.mount].name });
      }
    });
    c.fm = N;
    // chatter: trade offers and requests at the market's prices, small talk, war talk
    var x = hr(seed, 20, m, 0), Rc = c.rivals[Math.floor(hr(seed, 21, m, 0) * c.rivals.length)], Lc = rivalLevel(Rc, rivalHours(Rc, t1));
    if (x < 0.22) {
      var key = CHAT_KINDS[Math.floor(hr(seed, 22, m, 0) * CHAT_KINDS.length)] + D.tierFor(Lc), y = hr(seed, 23, m, 0), mid = mkPrice(S, key);
      var arr = y < 0.5 ? F.sell : y < 0.85 ? F.buy : F.price, pr = y < 0.5 ? mid * (1 + C.mkSpread * (hr(seed, 24, m, 0) * 2 - 0.5)) : y < 0.85 ? mid * (1 - C.mkSpread * hr(seed, 24, m, 0)) : mid;
      feedPush(S, E, 'trade', fillT(pickT(arr, seed, m, 1), { who: Rc.name, item: D.MATS[key].name, n: 5 + Math.floor(hr(seed, 25, m, 0) * 56), price: fmtPrice(pr) }), Rc.name, 'trade', t1);
    } else if (x < 0.30) {
      feedPush(S, E, 'general', fillT(pickT(F.chat, seed, m, 2), { who: Rc.name, zone: zoneForLevel(Lc).name }), Rc.name, 'chat', t1);
    }
    var W = R.war.cur;
    if (W && !prime && hr(seed, 26, m, 0) < 0.12) {
      var cat = W.cats[Math.floor(hr(seed, 27, m, 0) * W.cats.length)], f = Rc.faction;
      var pct = Math.round(100 * warTotal(S, W, f, cat, t1) / W.goal[f][cat]);
      feedPush(S, E, 'faction', fillT(pickT(F.war, seed, m, 3), { who: Rc.name, faction: D.FACTIONS[f].name, cat: D.WAR_CATS[cat].name.toLowerCase(), pct: pct, war: W.name }),
        Rc.name, f, t1);
    }
  }
  function realmFeed(S, ch, n) {
    n = n || C.feedSize;
    if (ch === 'story') return S.log.slice(-n).map(function (l) { return { t: l.t, ch: 'story', msg: l.msg, who: null, kind: 'story' }; });
    var out = S.realm.feed.filter(function (f) { return !ch || ch === 'all' || f.ch === ch || (ch === 'faction' && f.ch === 'faction'); });
    if (ch === 'faction') out = out.filter(function (f) { return f.kind === S.faction || f.kind === 'war' || f.who === S.name; });
    return out.slice(-n);
  }
  // the player cannot really talk to anyone: what they say goes to their own log (and the feed) as "You say"
  function realmSay(S, text) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text) return { ok: false, why: 'empty' };
    log(S, 'You say: ' + text);
    feedPush(S, null, 'general', S.name + ': ' + text, S.name, 'say');
    return { ok: true };
  }
  // a plausible count of heroes about, by the local hour (busy in the evening, quiet before dawn), and the named
  // rivals among them
  // the share of the realm about at each local hour (busiest at 20:00, quietest at 05:00)
  var DAY_CURVE = [0.6, 0.45, 0.32, 0.22, 0.15, 0.12, 0.14, 0.2, 0.28, 0.35, 0.42, 0.48, 0.53, 0.55, 0.56, 0.6, 0.68, 0.77, 0.87, 0.95, 1, 0.97, 0.88, 0.74];
  function heroesActive(S) {
    var R = S.realm, local = (R.wall - R.tz * 60000) / 3600000, hour = ((local % 24) + 24) % 24, day = Math.floor(local / 24);
    var dow = ((day + 4) % 7 + 7) % 7, weekend = dow === 0 || dow === 6;   // 1970-01-01 was a Thursday
    var hi = Math.floor(hour), hf = hour - hi, f = DAY_CURVE[hi] + (DAY_CURVE[(hi + 1) % 24] - DAY_CURVE[hi]) * hf, slot = Math.floor(local * 6);
    var noise = (hr(R.seed, 30, slot, 0) * 2 - 1) * 0.08;
    var n = Math.round(C.realmPop * (0.25 + 0.75 * f) * (weekend ? 1.1 : 1) * (1 + noise));
    var named = realmData(S).rivals.filter(function (Rv) { return hr(R.seed, 31, slot, Rv.i) < Math.min(0.95, Rv.rate * 1.6 * (0.4 + 0.6 * f)); }).map(function (Rv) { return Rv.name; });
    return { count: n, hour: Math.floor(hour), named: named };
  }

  // ---- market -----------------------------------------------------------------------------------------------
  function mkOk(key) { return !!D.MATS[key] && !D.MARKET_EXCLUDE[key]; }
  var MK_KEYS = null;
  function marketKeys() { if (!MK_KEYS) MK_KEYS = Object.keys(D.MATS).filter(mkOk); return MK_KEYS; }
  function mkTier(key) { var M = D.MATS[key]; if (M.tier) return M.tier; if (M.zone) return zoneById(M.zone).tier; return key === 'wyrd' ? 9 : 1; }
  // what the hero must reach before the market sells them a thing (the user, 2026-12-26: what we can't gather or make we can't buy): the trade level that gathers
  // or makes it (gems: that mines their ore), for what only foes carry the hero level they are met at. {trade | null, lvl, have}, null when open. Selling is free
  var MK_FROM = null;
  function marketNeed(S, key) {
    if (!MK_FROM) {
      MK_FROM = {};
      [D.NODES, D.RECIPES].forEach(function (L) { for (var id in L) { var N = L[id], F = N.out && MK_FROM[N.out]; if (N.out && (!F || N.lvl < F.lvl)) MK_FROM[N.out] = { trade: N.trade, lvl: N.lvl }; } });
      marketKeys().forEach(function (k) {
        var M = D.MATS[k]; if (MK_FROM[k]) return;
        MK_FROM[k] = M.kind === 'gem' ? { trade: 'mining', lvl: D.NODES['ore' + M.tier].lvl } : { trade: null, lvl: k === 'wyrd' ? 60 : M.zone ? zoneById(M.zone).min : D.TIERS[mkTier(k) - 1].lvl };
      });
    }
    var F = MK_FROM[key]; if (!F) return null;
    var have = F.trade ? S.trades[F.trade].lvl : S.hero.lvl;
    return have >= F.lvl ? null : { trade: F.trade, lvl: F.lvl, have: have };
  }
  function mkDepth(key) { return clamp(Math.round(C.mkDepthK / Math.max(1, D.MATS[key].value)), 5, 400); }
  function mkPress(S, key) {
    var M = S.realm.market, p = M.p[key];
    if (!p) return 0;
    return p * Math.pow(0.5, Math.max(0, S.realm.t - (M.pt[key] || 0)) / C.mkHalfLife);
  }
  function mkPush(S, key, d) {
    var M = S.realm.market, p = clamp(mkPress(S, key) + d, -C.mkPressMax, C.mkPressMax);
    if (Math.abs(p) < 1e-5) { delete M.p[key]; delete M.pt[key]; return; }
    M.p[key] = p; M.pt[key] = S.realm.t;
  }
  // what is on the shelf now, and at most (CONST.mkStock); market.out {key: {n: taken, t}} fills up again over mkRestock
  function mkStockMax(key) { var K = C.mkStock, f = key.replace(/\d+$/, ''); return key === 'wyrd' ? K.wyrd : ELIX[f] ? K.elixir : K[f] || K.other; }
  var ELIX = { might: 1, guard: 1, swift: 1 };
  function mkTaken(S, key) {
    var o = (S.realm.market.out || {})[key];
    return o ? Math.max(0, o.n - Math.max(0, S.realm.t - o.t) / C.mkRestock * mkStockMax(key)) : 0;
  }
  function mkStock(S, key) { return Math.max(0, Math.floor(mkStockMax(key) - mkTaken(S, key) + 1e-6)); }
  function mkTake(S, key, n) {
    var M = S.realm.market, v = clamp(mkTaken(S, key) + n, 0, mkStockMax(key)); if (!M.out) M.out = {};
    if (v < 1e-6) delete M.out[key]; else M.out[key] = { n: v, t: S.realm.t };
  }
  // what n at once would cost now: no more than the shelf holds; dearer as it empties (the mean over what is taken)
  function marketQuote(S, key, n) {
    if (!mkOk(key)) return { n: 0, cost: 0, price: 0, stock: 0 };
    var st = mkStock(S, key), mx = mkStockMax(key), a = clamp(mkTaken(S, key) / mx, 0, 1), k = Math.max(0, Math.min(st, Math.floor(n || 0))), b = Math.min(1, a + k / mx), c = C.mkScarce;
    var sc = b - a > 1e-9 ? (Math.exp(c * b) - Math.exp(c * a)) / (c * (b - a)) : Math.exp(c * a);
    var avg = mkPrice(S, key) * (1 + C.mkSpread) * Math.exp(0.5 * C.mkImpact * k / mkDepth(key)) * sc;
    return { n: k, cost: Math.ceil(k * avg), price: avg, stock: st };
  }
  // the mid price of a bag key: merchant value x mkBase x (slow walk x rival demand for its tier x e^pressure)
  function mkPrice(S, key, t) {
    var R = S.realm, M = D.MATS[key];
    if (!M) return 0;
    t = t == null ? R.t : t;
    var kh = hashSeed(key), sd = R.seed;
    var walk = 1 + 0.12 * noise1(sd, kh, t, 2 * 86400) + 0.06 * noise1(sd, kh ^ 0x55, t, 8 * 3600) + 0.03 * noise1(sd, kh ^ 0xAA, t, 3600);
    var dem = clamp(1 + 1.2 * (tierShare(S, mkTier(key)) - 1 / 12), 0.92, 1.3);
    var f = clamp(walk * dem * Math.exp(mkPress(S, key)), C.mkMin, C.mkMax);
    return Math.round(Math.max(1, M.value) * C.mkBase * f * 100) / 100;
  }
  function mkFee(S) { return S.people === 'human' ? 0 : Math.max(0, C.mkFee + standingPerk(S, 'fee')); }
  function mkHist(S, o) { var H = S.realm.market.hist; o.t = S.realm.t; H.push(o); if (H.length > 30) H.splice(0, H.length - 30); }
  function mkOpen(S) { var M = S.realm.market; return M.listings.length + M.buys.length + M.gear.length; }
  function marketView(S, key) {
    var R = S.realm, M = R.market, fee = mkFee(S);
    if (!key) {
      return { fee: fee, open: mkOpen(S), max: C.mkMaxOrders, listings: M.listings.slice(), buys: M.buys.slice(), gear: M.gear.slice(),
        offers: M.offers.map(function (o, i) { return { i: i, item: o.item, price: o.price }; }), offersIn: (M.offersAt + 1) * C.mkGearRefresh - R.t,
        hist: M.hist.slice(),
        items: marketKeys().map(function (k) {
          var p = mkPrice(S, k), p0 = mkPrice(S, k, Math.max(0, R.t - 86400));
          return { key: k, name: D.MATS[k].name, kind: D.MATS[k].kind, tier: D.MATS[k].tier, price: p, bid: Math.round(p * (1 - C.mkSpread) * 100) / 100,
            ask: Math.round(p * (1 + C.mkSpread) * Math.exp(C.mkScarce * mkTaken(S, k) / mkStockMax(k)) * 100) / 100, stock: mkStock(S, k), lock: marketNeed(S, k), change: p0 ? Math.round((p / p0 - 1) * 1000) / 1000 : 0, have: S.bag[k] || 0, vendor: matValue(S, k) };
        }) };
    }
    if (!mkOk(key)) return null;
    var p = mkPrice(S, key), dep = mkDepth(key), bid = p * (1 - C.mkSpread), ask = p * (1 + C.mkSpread) * Math.exp(C.mkScarce * mkTaken(S, key) / mkStockMax(key)), seed = R.seed, kh = hashSeed(key), left = mkStock(S, key), slot = Math.floor(R.t / 420);
    var book = { asks: [], bids: [] };
    for (var i = 0; i < 5; i++) {
      var an = i === 4 ? left : Math.min(left, Math.ceil(left * (0.1 + 0.2 * hr(seed, kh, slot, 40 + i)))); left -= an;   // (together what the shelf holds)
      book.asks.push({ price: Math.round(ask * (1 + 0.015 * i) * 100) / 100, n: an });
      book.bids.push({ price: Math.round(bid * (1 - 0.015 * i) * 100) / 100, n: Math.max(1, Math.round(dep * (0.1 + 0.4 * hr(seed, kh, slot, 50 + i)))) });
    }
    var recent = [];
    for (var j = 0; j < 8; j++) {
      var ts = (slot - j) * 420;
      if (ts < 0) break;
      var side = hr(seed, kh, slot - j, 60) < 0.5 ? 'buy' : 'sell';
      recent.push({ t: ts, side: side, n: Math.max(1, Math.round(dep * 0.25 * hr(seed, kh, slot - j, 61))), price: Math.round(mkPrice(S, key, ts) * (side === 'buy' ? 1 + C.mkSpread : 1 - C.mkSpread) * 100) / 100 });
    }
    M.hist.forEach(function (h) { if (h.key === key) recent.push({ t: h.t, side: h.side, n: h.n, price: Math.round(h.price * 100) / 100, you: true }); });
    recent.sort(function (a, b) { return b.t - a.t; });
    var history = [];
    for (var hI = 24; hI >= 0; hI--) { var th = R.t - hI * 3600; if (th >= 0) history.push({ t: th, price: mkPrice(S, key, th) }); }
    return { key: key, name: D.MATS[key].name, kind: D.MATS[key].kind, tier: mkTier(key), price: p, bid: Math.round(bid * 100) / 100, ask: Math.round(ask * 100) / 100,
      lock: marketNeed(S, key), depth: dep, stock: mkStock(S, key), stockMax: mkStockMax(key), fullIn: mkTaken(S, key) / mkStockMax(key) * C.mkRestock, fee: fee, vendor: matValue(S, key), have: S.bag[key] || 0, book: book, recent: recent.slice(0, 12), history: history,
      listings: M.listings.filter(function (l) { return l.key === key; }), buys: M.buys.filter(function (b) { return b.key === key; }) };
  }
  // instant sale to the best bids (the price slips as the amount grows); the fee comes off
  function marketSell(S, key, n) {
    if (!mkOk(key)) return { ok: false, why: 'unknown' };
    var have = S.bag[key] || 0;
    n = n == null ? have : Math.min(have, Math.floor(n));
    if (!(n > 0)) return { ok: false, why: 'none' };
    var dep = mkDepth(key), avg = mkPrice(S, key) * (1 - C.mkSpread) * Math.exp(-0.5 * C.mkImpact * n / dep);
    var gross = n * avg, fee = gross * mkFee(S), coins = Math.max(0, Math.round(gross - fee));
    bagAdd(S, key, -n);
    S.coins += coins; S.stats.coins += coins; S.stats.marketSold += n;
    mkPush(S, key, -C.mkImpact * n / dep); mkTake(S, key, -n);
    mkHist(S, { key: key, side: 'sell', n: n, price: avg });
    recBest(S, 'bigSale', coins, { what: n + ' ' + D.MATS[key].name });
    return { ok: true, n: n, coins: coins, price: Math.round(avg * 100) / 100, fee: Math.round(fee) };
  }
  // instant purchase from the best offers
  function marketBuy(S, key, n) {
    if (!mkOk(key)) return { ok: false, why: 'unknown' };
    n = Math.floor(n || 1);
    if (!(n > 0)) return { ok: false, why: 'none' };
    var nd = marketNeed(S, key); if (nd) return { ok: false, why: 'cannot make', need: nd };
    var q = marketQuote(S, key, n), dep = mkDepth(key), avg = q.price, cost = q.cost;
    if (!q.n) return { ok: false, why: 'sold out' };
    n = q.n;   // (what there is)
    if (S.coins < cost) return { ok: false, why: 'coins', cost: cost };
    S.coins -= cost; bagAdd(S, key, n); S.stats.marketBought += n;
    mkPush(S, key, C.mkImpact * n / dep); mkTake(S, key, n);
    mkHist(S, { key: key, side: 'buy', n: n, price: avg });
    return { ok: true, n: n, cost: cost, price: Math.round(avg * 100) / 100 };
  }
  // list n of a bag key at a price (they leave the bag); they sell over time while the price is competitive
  function marketList(S, key, n, price) {
    if (!mkOk(key)) return { ok: false, why: 'unknown' };
    n = Math.floor(n); price = Math.round(+price * 100) / 100;
    if (!(n > 0) || (S.bag[key] || 0) < n) return { ok: false, why: 'none' };
    if (!(price > 0)) return { ok: false, why: 'price' };
    if (mkOpen(S) >= C.mkMaxOrders) return { ok: false, why: 'full' };
    var M = S.realm.market, L = { id: M.nextId++, key: key, n: n, left: n, price: price, acc: 0, sold: 0, paid: 0, at: S.realm.t, until: S.realm.t + C.mkListHours * 3600 };
    bagAdd(S, key, -n);
    M.listings.push(L);
    return { ok: true, id: L.id, listing: L };
  }
  // a standing buy order: the coins are held now; it fills over time while the price is competitive
  function marketOrder(S, key, n, price) {
    if (!mkOk(key)) return { ok: false, why: 'unknown' };
    n = Math.floor(n); price = Math.round(+price * 100) / 100;
    if (!(n > 0)) return { ok: false, why: 'none' };
    if (!(price > 0)) return { ok: false, why: 'price' };
    var nd = marketNeed(S, key); if (nd) return { ok: false, why: 'cannot make', need: nd };
    if (mkOpen(S) >= C.mkMaxOrders) return { ok: false, why: 'full' };
    var esc = Math.ceil(n * price);
    if (S.coins < esc) return { ok: false, why: 'coins' };
    var M = S.realm.market, B = { id: M.nextId++, key: key, n: n, left: n, price: price, acc: 0, got: 0, escrow: esc, at: S.realm.t, until: S.realm.t + C.mkListHours * 3600 };
    S.coins -= esc;
    M.buys.push(B);
    return { ok: true, id: B.id, order: B };
  }
  function buyRefund(B) { return Math.max(0, B.escrow - Math.ceil(B.got * B.price - 1e-9)); }
  function marketCancel(S, id) {
    var M = S.realm.market, i;
    for (i = 0; i < M.listings.length; i++) if (M.listings[i].id === id) { var L = M.listings.splice(i, 1)[0]; bagAdd(S, L.key, L.left); return { ok: true, back: L.left }; }
    for (i = 0; i < M.buys.length; i++) if (M.buys[i].id === id) { var B = M.buys.splice(i, 1)[0], r = buyRefund(B); S.coins += r; return { ok: true, refund: r }; }
    for (i = 0; i < M.gear.length; i++) if (M.gear[i].id === id) { var G = M.gear.splice(i, 1)[0]; S.items.push(G.item); return { ok: true, item: G.item.id }; }
    return { ok: false, why: 'unknown' };
  }
  function gearFair(S, it) { return Math.max(1, Math.round(gearWorth(it) * C.mkGearFair)); }
  // list a gear item from the bag: it sells at the price after a while if the price is at most mkGearTop x fair
  function marketListGear(S, id, price) {
    var i = findItem(S, id);
    if (i < 0) return { ok: false, why: 'no item' };
    price = Math.round(+price);
    if (!(price > 0)) return { ok: false, why: 'price' };
    if (mkOpen(S) >= C.mkMaxOrders) return { ok: false, why: 'full' };
    var it = S.items.splice(i, 1)[0], M = S.realm.market; delete it.offer;   // (a reforging offer lapses)
    var fair = gearFair(S, it), r = price / fair, gid = M.nextId++;
    var delay = (1800 + 5400 * hr(S.realm.seed, 32, gid, 0)) * (r <= 1 ? Math.max(0.3, r) : 1 + 6 * (r - 1));
    var G = { id: gid, item: it, price: price, fair: fair, at: S.realm.t, sellAt: r <= C.mkGearTop ? Math.round(S.realm.t + delay) : null, until: S.realm.t + C.mkListHours * 3600 };
    M.gear.push(G);
    return { ok: true, id: gid, fair: fair, sellAt: G.sellAt };
  }
  function offersRefresh(S) {
    var R = S.realm, M = R.market, at = Math.floor(R.t / C.mkGearRefresh);
    if (M.offersAt === at) return;
    M.offersAt = at;
    var L = S.hero.lvl, Z = zoneForLevel(L);
    M.offers = withRng(S, h32(R.seed, 33, at, 0), function () {
      var out = [];
      for (var k = 0; k < C.mkGearOffers; k++) {
        var it = rollGear(S, Z, k === C.mkGearOffers - 1 ? 'rare' : 'elite', clamp(L + rInt(S, -2, 1), 1, C.maxLevel));
        out.push({ item: it, price: Math.max(1, Math.round(gearWorth(it) * C.mkGearBuy)) });
      }
      return out;
    });
  }
  function marketBuyGear(S, i) {
    var M = S.realm.market, o = M.offers[i];
    if (!o) return { ok: false, why: 'unknown' };
    if (S.coins < o.price) return { ok: false, why: 'coins' };
    if (S.items.length >= bagSize(S)) return { ok: false, why: 'bag full' };
    S.coins -= o.price; S.items.push(o.item); M.offers.splice(i, 1);
    return { ok: true, item: o.item, cost: o.price };
  }
  function fillRate(g, dep) { return dep / 60 * C.mkFillK * g * C.realmTick / 60; }
  function marketMinute(S, E) {
    var R = S.realm, M = R.market, fee = mkFee(S), s = C.mkSpread, i;
    for (i = M.listings.length - 1; i >= 0; i--) {
      var L = M.listings[i], mid = mkPrice(S, L.key), dep = mkDepth(L.key), r = L.price / mid;
      var g = r <= 1 - s ? 1.5 : r <= 1 ? 1 + 0.5 * (1 - r) / s : Math.max(0, (C.mkListTop - r) / (C.mkListTop - 1));
      L.acc += fillRate(g, dep);
      var k = Math.min(L.left, Math.floor(L.acc + 1e-9));
      if (k > 0) {
        L.acc -= k; L.left -= k; L.sold += k;
        var due = Math.floor(L.sold * L.price * (1 - fee) + 1e-9) - L.paid;
        L.paid += due; S.coins += due; S.stats.coins += due; S.stats.marketSold += k;
        mkPush(S, L.key, -C.mkImpact * k / dep); mkTake(S, L.key, -k);
        mkHist(S, { key: L.key, side: 'sell', n: k, price: L.price });
        rev(S, E, { type: 'marketSale', id: L.id, key: L.key, n: k, coins: due, left: L.left });
      }
      if (L.left <= 0) { M.listings.splice(i, 1); recBest(S, 'bigSale', L.paid, { what: L.sold + ' ' + D.MATS[L.key].name }); }
      else if (R.t >= L.until) { M.listings.splice(i, 1); bagAdd(S, L.key, L.left); rev(S, E, { type: 'marketExpired', id: L.id, key: L.key, n: L.left }); }
    }
    for (i = M.buys.length - 1; i >= 0; i--) {
      var B = M.buys[i], mid2 = mkPrice(S, B.key), dep2 = mkDepth(B.key), r2 = B.price / mid2;
      var g2 = r2 >= 1 + s ? 1.5 : r2 >= 1 ? 1 + 0.5 * (r2 - 1) / s : Math.max(0, (r2 - C.mkBuyLow) / (1 - C.mkBuyLow));
      B.acc += fillRate(g2, dep2);
      var have2 = mkStock(S, B.key), k2 = Math.min(B.left, have2, Math.floor(B.acc + 1e-9));
      if (B.acc > have2 + 1) B.acc = have2 + 1;   // (an empty shelf: nothing is saved up for later)
      if (k2 > 0) {
        B.acc -= k2; B.left -= k2; B.got += k2; bagAdd(S, B.key, k2); S.stats.marketBought += k2;
        mkPush(S, B.key, C.mkImpact * k2 / dep2); mkTake(S, B.key, k2);
        mkHist(S, { key: B.key, side: 'buy', n: k2, price: B.price });
        rev(S, E, { type: 'marketBought', id: B.id, key: B.key, n: k2, left: B.left });
      }
      if (B.left <= 0 || R.t >= B.until) {
        M.buys.splice(i, 1);
        var rf = buyRefund(B); S.coins += rf;
        if (B.left > 0) rev(S, E, { type: 'marketExpired', id: B.id, key: B.key, n: B.left, refund: rf });
      }
    }
    for (i = M.gear.length - 1; i >= 0; i--) {
      var G = M.gear[i];
      if (G.sellAt != null && R.t >= G.sellAt) {
        var cg = Math.round(G.price * (1 - fee));
        M.gear.splice(i, 1); S.coins += cg; S.stats.coins += cg; S.stats.marketSold++;
        recBest(S, 'bigSale', cg, { what: G.item.name });
        rev(S, E, { type: 'marketGearSold', id: G.id, item: G.item.name, coins: cg });
      } else if (R.t >= G.until) { M.gear.splice(i, 1); S.items.push(G.item); rev(S, E, { type: 'marketExpired', id: G.id, item: G.item.name, n: 1 }); }
    }
    offersRefresh(S);
  }

  // ---- guild orders (the Guild of Hands) ------------------------------------------------------------------------
  function standingLevel(pts) { var l = 0; for (var i = 0; i < D.STANDING.length; i++) if (pts >= D.STANDING[i].pts) l = i; return l; }
  function standingPerk(S, k) {
    var l = standingLevel(S.realm.orders.standing), v = 0;
    for (var i = 0; i <= l; i++) v += D.STANDING[i].perk[k] || 0;
    return v;
  }
  function orderSlots(S) { return C.ordBoard + standingPerk(S, 'slots'); }
  // the best tier of an order's goods the hero can make or gather by the trade's own level (gems: what they mine); 0 none yet
  function orderTier(S, kind) {
    for (var t = D.tierFor(S.hero.lvl); t > 0; t--) {
      var X = kind === 'gem' ? D.NODES['ore' + t] : D.NODES[kind + t] || D.RECIPES[kind + t];
      if ((S.trades[X.trade] || { lvl: 1 }).lvl >= X.lvl) return t;   // (an old save on its way in may not have the trade yet)
    }
    return 0;
  }
  function makeOrder(S, serial) {
    var R = S.realm, seed = R.seed, ks = D.ORDER_KINDS, ki = Math.floor(hr(seed, 101, serial, 0) * ks.length);
    for (var g = 0; g < ks.length && !orderTier(S, ks[ki].kind); g++) ki = (ki + 1) % ks.length;   // (not even tier 1 yet: the next kind)
    var K = ks[ki], pt = orderTier(S, K.kind);
    var x = hr(seed, 102, serial, 0), d = x < D.ORDER_DIFF[0].w ? 0 : x < D.ORDER_DIFF[0].w + D.ORDER_DIFF[1].w ? 1 : 2, Df = D.ORDER_DIFF[d];
    var hard = hr(seed, 103, serial, 0) < C.ordHard;
    var tier = clamp(pt - (hr(seed, 104, serial, 0) < 0.35 ? 1 : 0) + (hard ? 1 : 0), 1, D.TIERS.length), key = K.kind + tier;
    var n = Math.max(1, Math.round(Df.n * K.n));
    return { id: serial, key: key, name: D.MATS[key].name, n: n, filled: 0, tier: tier, diff: Df.id, hard: hard,
      coins: Math.round(n * D.MATS[key].value * Df.pay * (hard ? 1.3 : 1) * (1 + standingPerk(S, 'coins'))),
      tokens: Math.round((Df.tokens + (hard ? 1 : 0)) * (1 + standingPerk(S, 'tokens'))),
      standing: Math.round(Df.standing * (hard ? 1.5 : 1)), at: R.t, until: R.t + Df.hours * 3600 };
  }
  function ordersRefresh(S, E) {
    var O = S.realm.orders;
    while (O.board.length < orderSlots(S)) {
      O.serial++;
      var o = makeOrder(S, O.serial);
      O.board.push(o);
      rev(S, E, { type: 'orderNew', id: o.id, key: o.key, n: o.n });
    }
  }
  function ordersMinute(S, m, E) {
    var O = S.realm.orders;
    for (var i = O.board.length - 1; i >= 0; i--) if (O.board[i].until <= S.realm.t) {
      var o = O.board.splice(i, 1)[0];
      rev(S, E, { type: 'orderExpired', id: o.id, key: o.key, n: o.n, filled: o.filled });
    }
    if ((m * C.realmTick) % C.ordRefresh === 0) ordersRefresh(S, E);
  }
  // hand in goods for a guild order (part deliveries count); a full order pays coins, guild tokens and standing
  function fillOrder(S, id, n) {
    var O = S.realm.orders, o = null, i;
    for (i = 0; i < O.board.length; i++) if (O.board[i].id === id) { o = O.board[i]; break; }
    if (!o) return { ok: false, why: 'unknown' };
    var give = Math.min(S.bag[o.key] || 0, o.n - o.filled, n == null ? Infinity : Math.floor(n));
    if (!(give > 0)) return { ok: false, why: 'none' };
    bagAdd(S, o.key, -give);
    o.filled += give;
    var res = { ok: true, given: give, done: o.filled >= o.n, events: [] };
    if (res.done) {
      O.board.splice(i, 1);
      var l0 = standingLevel(O.standing);
      S.coins += o.coins; S.stats.coins += o.coins; bagAdd(S, 'gtoken', o.tokens); O.standing += o.standing;
      S.stats.ordersFilled++;
      res.coins = o.coins; res.tokens = o.tokens; res.standing = o.standing;
      ev(S, res.events, { type: 'orderDone', id: o.id, key: o.key, n: o.n, coins: o.coins, tokens: o.tokens, standing: o.standing });
      log(S, 'Guild order filled: ' + o.n + ' ' + o.name + ' (+' + o.coins + ' coins, +' + o.tokens + ' guild tokens).');
      var l1 = standingLevel(O.standing);
      if (l1 > l0) {
        ev(S, res.events, { type: 'standing', level: l1, name: D.STANDING[l1].name });
        log(S, 'Guild standing: ' + D.STANDING[l1].name + '.');
        timelineAdd(S, 'realm', 'Guild standing ' + l1 + ': ' + D.STANDING[l1].name + '.');
        ordersRefresh(S, res.events);
      }
    }
    return res;
  }
  function orderView(S) {
    var O = S.realm.orders, l = standingLevel(O.standing), nx = D.STANDING[l + 1] || null;
    return { board: O.board.map(function (o) { var c = {}; for (var k in o) c[k] = o[k]; c.have = S.bag[o.key] || 0; c.left = o.n - o.filled; c.ends = o.until - S.realm.t; return c; }),
      slots: orderSlots(S), nextRefresh: (Math.floor(S.realm.t / C.ordRefresh) + 1) * C.ordRefresh - S.realm.t,
      standing: { pts: O.standing, level: l, name: D.STANDING[l].name, next: nx ? { level: nx.lvl, name: nx.name, pts: nx.pts, text: nx.text } : null,
        perks: D.STANDING.slice(1, l + 1).map(function (s) { return s.text; }) },
      tokens: S.bag.gtoken || 0 };
  }

  // ---- token exchange ------------------------------------------------------------------------------------
  function exchWeek(S) { return Math.floor(S.realm.t / C.exchWeek); }
  function exchBought(S, id) { var X = S.realm.exch; return X.week === exchWeek(S) ? X.bought[id] || 0 : 0; }
  function exchGive(S, X) {
    var g = X.give, t = D.tierFor(S.hero.lvl);
    if (g.key) return { key: g.key, n: g.n };
    if (g.kind) return { key: g.kind + t, n: g.n };
    return null;
  }
  function exchWhy(S, X) {
    if (X.lvl && S.hero.lvl < X.lvl) return 'level';
    if (X.once && S.realm.owned[X.id]) return 'owned';
    if (!X.once && exchBought(S, X.id) >= X.stock + standingPerk(S, 'stock')) return 'sold out';
    if (X.give.bag && S.realm.bagPlus + X.give.bag > C.bagPlusMax) return 'max';
    if (X.give.offlineH && S.realm.offlineH + X.give.offlineH > C.offlinePlusMax) return 'max';
    if ((S.bag[X.cur] || 0) < X.cost) return X.cur === 'warbond' ? 'warbonds' : 'tokens';
    return null;
  }
  function exchangeView(S) {
    return { week: exchWeek(S), resetsIn: (exchWeek(S) + 1) * C.exchWeek - S.realm.t, gtoken: S.bag.gtoken || 0, warbond: S.bag.warbond || 0,
      items: D.EXCHANGE.map(function (X) {
        var stock = X.once ? 1 : X.stock + standingPerk(S, 'stock'), left = X.once ? (S.realm.owned[X.id] ? 0 : 1) : stock - exchBought(S, X.id), why = exchWhy(S, X);
        return { id: X.id, name: X.name, text: X.text, cur: X.cur, cost: X.cost, stock: stock, left: left, once: !!X.once, lvl: X.lvl || 0, give: exchGive(S, X),
          title: X.give.title || null, unlock: X.give.unlock || null, can: !why, why: why };
      }) };
  }
  function exchangeBuy(S, id) {
    var X = null;
    for (var i = 0; i < D.EXCHANGE.length; i++) if (D.EXCHANGE[i].id === id) X = D.EXCHANGE[i];
    if (!X) return { ok: false, why: 'unknown' };
    var why = exchWhy(S, X);
    if (why) return { ok: false, why: why };
    var Xs = S.realm.exch;
    if (Xs.week !== exchWeek(S)) { Xs.week = exchWeek(S); Xs.bought = {}; }
    bagAdd(S, X.cur, -X.cost);
    Xs.bought[X.id] = (Xs.bought[X.id] || 0) + 1;
    if (X.once) S.realm.owned[X.id] = Math.round(S.realm.t);
    S.stats.exchangeBought++;
    var g = X.give, res = { ok: true, id: X.id };
    var gv = exchGive(S, X);
    if (gv) { bagAdd(S, gv.key, gv.n); res.got = gv; }
    if (g.bag) { S.realm.bagPlus += g.bag; res.bag = bagSize(S); }
    if (g.offlineH) { S.realm.offlineH += g.offlineH; res.offlineCap = offlineCap(S); }
    if (g.title && S.titles.indexOf(g.title) < 0) { S.titles.push(g.title); res.title = g.title; }
    if (g.unlock && S.realm.unlocks.indexOf(g.unlock) < 0) { S.realm.unlocks.push(g.unlock); res.unlock = g.unlock; }
    if (g.crate) res.crate = openCrate(S, g.crate, h32(S.realm.seed, 34, S.stats.exchangeBought, Math.round(S.realm.t)));
    log(S, 'Bought ' + X.name + ' at the Token Exchange.');
    return res;
  }
  // a crate of grade 1..5 (D.CRATES): coins, refined materials of the hero's tier, maybe an elixir, a shard, gear
  function openCrate(S, grade, seed) {
    var Cr = D.CRATES[clamp(grade, 1, D.CRATES.length) - 1], L = S.hero.lvl, t = D.tierFor(L);
    return withRng(S, seed, function () {
      var loot = { grade: Cr.grade, name: Cr.name, coins: Math.round(10 * (2 + 1.5 * L) * Cr.grade), mats: {}, item: null };
      S.coins += loot.coins; S.stats.coins += loot.coins;
      ['bar', 'plank', 'leather', 'cloth'].forEach(function (k) { if (rand(S) < 0.6) { var n = rInt(S, Math.ceil(Cr.mats / 2), Cr.mats); bagAdd(S, k + t, n); addTo(loot.mats, k + t, n); } });
      if (rand(S) < Cr.elixir) { var ek = D.ELIXIR_IDS[rInt(S, 0, 2)] + t; bagAdd(S, ek, 1); addTo(loot.mats, ek, 1); }
      if (rand(S) < Cr.wyrd) { bagAdd(S, 'wyrd', 1); addTo(loot.mats, 'wyrd', 1); }
      if (rand(S) < Cr.gear) loot.item = addItem(S, [], rollGear(S, zoneForLevel(L), Cr.rar, L));
      return loot;
    });
  }

  // ---- the war effort ------------------------------------------------------------------------------------------
  function warStartAt(c) { return C.warFirst + c * C.warCycle; }
  function warCycleAt(t) { return t < C.warFirst ? -1 : Math.floor((t - C.warFirst) / C.warCycle); }
  function warNew(S, c) {
    var R = S.realm, seed = R.seed, ids = D.WAR_CAT_IDS.slice(), cats = [], i;
    for (i = 0; i < 4; i++) cats.push(ids.splice(Math.floor(hr(seed, 40, c, i) * ids.length), 1)[0]);
    var start = warStartAt(c), rv = realmData(S).rivals, W = { c: c, name: D.WAR_NAMES[Math.floor(hr(seed, 41, c, 0) * D.WAR_NAMES.length)], start: start,
      end: start + C.warLength, cats: cats, goal: {}, str: {}, shape: {}, mine: {}, points: 0, tier: 0, bonds: 0, crates: [],
      U: 10 * D.MATS['bar' + D.tierFor(S.hero.lvl)].value };
    D.FACTION_IDS.forEach(function (f, fi) {
      W.goal[f] = {}; W.str[f] = {}; W.shape[f] = {};
      cats.forEach(function (cat, ci) {
        var G = 0, kind = D.WAR_CATS[cat].kinds[0];
        rv.forEach(function (Rv) { if (Rv.faction === f) G += Rv.rate * C.warLength / 3600 * C.warUnitsHour * D.MATS[kind + D.tierFor(rivalLevel(Rv, rivalHours(Rv, start)))].value * C.warGoalK; });
        W.goal[f][cat] = Math.max(1000, Math.round(G));
        W.str[f][cat] = 0.8 + 0.35 * hr(seed, 42, c, fi * 16 + ci);
        W.shape[f][cat] = 0.85 + 0.3 * hr(seed, 43, c, fi * 16 + ci);
      });
    });
    cats.forEach(function (cat) { W.mine[cat] = 0; });
    return W;
  }
  function warTotal(S, W, f, cat, t) {
    var x = clamp((t - W.start) / (W.end - W.start), 0, 1);
    var v = W.goal[f][cat] * W.str[f][cat] * Math.pow(x, W.shape[f][cat]);
    if (f === S.faction) v += W.mine[cat] || 0;
    return v;
  }
  function warProgress(S, W, f, t) {
    var s = 0;
    W.cats.forEach(function (cat) { s += Math.min(1.5, warTotal(S, W, f, cat, t) / W.goal[f][cat]); });
    return s / W.cats.length;
  }
  function warCat(W, key) {
    var k = kindOf(key);
    for (var i = 0; i < W.cats.length; i++) if (D.WAR_CATS[W.cats[i]].kinds.indexOf(k) >= 0) return W.cats[i];
    return null;
  }
  // send goods to the war effort: points = merchant value; warbonds and the personal track's crates as they come
  function warTurnIn(S, key, n) {
    var W = S.realm.war.cur;
    if (!W) return { ok: false, why: 'no campaign' };
    var cat = warCat(W, key);
    if (!cat || !D.MATS[key] || !tierOfKey(key)) return { ok: false, why: 'not wanted' };
    var have = S.bag[key] || 0;
    n = n == null ? have : Math.min(have, Math.floor(n));
    if (!(n > 0)) return { ok: false, why: 'none' };
    var pts = n * D.MATS[key].value, res = { ok: true, n: n, points: pts, cat: cat, crates: [], events: [] };
    bagAdd(S, key, -n);
    W.mine[cat] += pts; W.points += pts;
    S.stats.warTurnIns++; S.stats.warPoints += pts;
    var tot = Math.floor(W.points * C.warBondK / W.U), bonds = tot - W.bonds;
    if (bonds > 0) { W.bonds = tot; bagAdd(S, 'warbond', bonds); }
    res.bonds = Math.max(0, bonds);
    while (W.tier < D.WAR_TRACK.length && W.points >= D.WAR_TRACK[W.tier].x * W.U) {
      var T = D.WAR_TRACK[W.tier];
      W.tier++;
      var loot = openCrate(S, T.crate, h32(S.realm.seed, 44, W.c, W.tier));
      W.crates.push({ tier: W.tier, grade: T.crate });
      res.crates.push(loot);
      ev(S, res.events, { type: 'warTier', tier: W.tier, crate: loot });
      log(S, W.name + ': reached tier ' + W.tier + ' (' + loot.name + ').');
    }
    if (W.tier > S.realm.war.bestTier) S.realm.war.bestTier = W.tier;
    recBest(S, 'warPoints', W.points, { what: W.name });
    res.tier = W.tier;
    return res;
  }
  function warMinute(S, E) {
    var R = S.realm, Wr = R.war, t = R.t, W = Wr.cur;
    if (W && t >= W.end) {
      var mine = warProgress(S, W, S.faction, W.end), foe = D.FACTION_IDS.filter(function (f) { return f !== S.faction; })[0], theirs = warProgress(S, W, foe, W.end);
      var won = mine > theirs, winner = won ? S.faction : foe, mount = null;
      if (won) {
        S.stats.warWins++;
        var bonus = 5 * W.tier; if (bonus) bagAdd(S, 'warbond', bonus);
        if (W.tier >= D.WAR_TRACK.length) {
          var Mt = D.REALM_MOUNTS[S.faction];
          if (R.mounts.indexOf(Mt.id) < 0) { R.mounts.push(Mt.id); mount = Mt.id; log(S, 'War mount earned: ' + Mt.name + '!'); timelineAdd(S, 'war', 'Earned the ' + Mt.name + '.'); }
        }
        timelineAdd(S, 'war', W.name + ' won for ' + D.FACTIONS[S.faction].name + '.');
      }
      Wr.history.push({ c: W.c, name: W.name, won: won, winner: winner, mine: Math.round(mine * 1000) / 1000, theirs: Math.round(theirs * 1000) / 1000, points: W.points, tier: W.tier });
      if (Wr.history.length > 10) Wr.history.splice(0, Wr.history.length - 10);
      Wr.cur = null;
      rev(S, E, { type: 'warEnd', name: W.name, won: won, faction: winner, tier: W.tier, mount: mount });
      feedPush(S, E, 'faction', fillT(D.FEED.warEnd[0], { war: W.name, faction: D.FACTIONS[winner].name }), null, 'war');
      log(S, W.name + ' is over: ' + (won ? 'your faction won.' : 'your faction lost.'));
      W = null;
    }
    if (!W) {
      var c = warCycleAt(t);
      if (c >= 0 && c > Wr.last && t < warStartAt(c) + C.warLength) {
        Wr.last = c;
        W = Wr.cur = warNew(S, c);
        rev(S, E, { type: 'warStart', name: W.name, cats: W.cats.slice(), end: W.end });
        feedPush(S, E, 'faction', fillT(D.FEED.warStart[0], { war: W.name, cats: W.cats.map(function (k) { return D.WAR_CATS[k].name.toLowerCase(); }).join(', ') }), null, 'war');
      }
    }
  }
  function warView(S) {
    var R = S.realm, W = R.war.cur, t = R.t, foe = D.FACTION_IDS.filter(function (f) { return f !== S.faction; })[0];
    var c = warCycleAt(t), next = W ? null : warStartAt(c < 0 || t >= warStartAt(c) ? c + 1 : c);
    var out = { active: !!W, faction: S.faction, next: next, nextIn: next != null ? next - t : null, history: R.war.history.slice(), bestTier: R.war.bestTier,
      mounts: R.mounts.slice(), mount: D.REALM_MOUNTS[S.faction], warbonds: S.bag.warbond || 0 };
    if (!W) return out;
    out.name = W.name; out.start = W.start; out.end = W.end; out.left = W.end - t;
    out.cats = W.cats.map(function (cat) {
      var o = { id: cat, name: D.WAR_CATS[cat].name, kinds: D.WAR_CATS[cat].kinds.slice(), goal: {}, total: {}, pct: {}, mine: W.mine[cat] };
      D.FACTION_IDS.forEach(function (f) { o.goal[f] = W.goal[f][cat]; o.total[f] = Math.round(warTotal(S, W, f, cat, t)); o.pct[f] = Math.round(1000 * o.total[f] / o.goal[f]) / 10; });
      return o;
    });
    out.progress = {}; D.FACTION_IDS.forEach(function (f) { out.progress[f] = Math.round(warProgress(S, W, f, t) * 1000) / 1000; });
    out.leading = out.progress[S.faction] >= out.progress[foe] ? S.faction : foe;
    out.you = { points: W.points, tier: W.tier, bonds: W.bonds, U: W.U, next: D.WAR_TRACK[W.tier] ? D.WAR_TRACK[W.tier].x * W.U : null,
      track: D.WAR_TRACK.map(function (T) { return { tier: T.tier, need: T.x * W.U, crate: T.crate, crateName: D.CRATES[T.crate - 1].name, got: W.tier >= T.tier }; }) };
    out.wanted = Object.keys(S.bag).filter(function (k) { return S.bag[k] > 0 && tierOfKey(k) && warCat(W, k); });
    return out;
  }

  // ---- daily tasks -------------------------------------------------------------------------------------------
  function dayKey(S) { var R = S.realm; return Math.floor((R.wall - R.tz * 60000) / 86400000); }
  function bandZones(L) { var b = 0; for (var i = 0; i < D.BANDS.length; i++) if (L >= D.BANDS[i][0]) b = i; return [D.ZONES[2 * b].id, D.ZONES[2 * b + 1].id]; }
  function dailyStat(S, T) {
    if (T.id === 'slay') { var z = S.stats.zoneKills || {}; return (z[T.zones[0]] || 0) + (z[T.zones[1]] || 0); }
    var k = { elite: 'elites', gather: 'gathered', craft: 'crafted', order: 'ordersFilled', market: 'marketSold', coins: 'coins', war: 'warTurnIns' }[T.id];
    return S.stats[k] || 0;
  }
  function dailyGen(S, day) {
    var R = S.realm, L = S.hero.lvl, pool = D.DAILY.filter(function (T) { return (!T.war || R.war.cur) && L >= (T.lvl || 0); }), out = [];
    for (var i = 0; i < C.dailyCount && pool.length; i++) {
      var T = pool.splice(Math.floor(hr(day, R.seed, i, 50) * pool.length), 1)[0];
      var n = T.id === 'coins' ? Math.round(30 * (2 + 1.5 * L) / 10) * 10 : T.n;
      var o = { id: T.id, n: n, text: fillT(T.text, { n: n }), tokens: T.tokens, coins: Math.round(C.dailyCoins * (2 + 1.5 * L)), done: false };
      if (T.id === 'slay') { o.zones = bandZones(L); o.text += ' (' + o.zones.map(function (z) { return zoneById(z).name; }).join(', ') + ')'; }
      o.base = dailyStat(S, o);
      out.push(o);
    }
    return out;
  }
  function dailyCheck(S, E) {
    var R = S.realm, Dd = R.daily, day = dayKey(S);
    if (Dd.day !== day) {
      var all = Dd.tasks.length && Dd.tasks.every(function (x) { return x.done; });
      if (Dd.day != null && (!all || day !== Dd.day + 1)) Dd.streak = 0;
      Dd.day = day; Dd.tasks = dailyGen(S, day); Dd.allPaid = false;
    }
    var newly = false;
    Dd.tasks.forEach(function (T) {
      if (T.done || dailyStat(S, T) - T.base < T.n) return;
      T.done = true; newly = true;
      S.coins += T.coins; S.stats.coins += T.coins; bagAdd(S, 'gtoken', T.tokens); S.stats.dailyDone++;
      rev(S, E, { type: 'dailyDone', id: T.id, text: T.text, coins: T.coins, tokens: T.tokens });
      log(S, 'Daily task done: ' + T.text + ' (+' + T.tokens + ' guild tokens).');
    });
    if (newly && !Dd.allPaid && Dd.tasks.every(function (x) { return x.done; })) {
      Dd.allPaid = true; Dd.streak++; if (Dd.streak > Dd.best) Dd.best = Dd.streak;
      var bonus = Math.min(Dd.streak, C.dailyStreakMax);
      bagAdd(S, 'gtoken', bonus);
      recBest(S, 'dailyStreak', Dd.streak, {});
      rev(S, E, { type: 'dailyAll', streak: Dd.streak, tokens: bonus });
      log(S, 'All daily tasks done (streak ' + Dd.streak + ', +' + bonus + ' guild tokens).');
    }
  }
  // seconds to the next real day
  function dayLeft(S) { var local = S.realm.wall - S.realm.tz * 60000; return Math.round(((Math.floor(local / 86400000) + 1) * 86400000 - local) / 1000); }
  function dailyView(S) {
    var Dd = S.realm.daily;
    return { day: Dd.day, streak: Dd.streak, best: Dd.best, allDone: Dd.tasks.length > 0 && Dd.tasks.every(function (x) { return x.done; }),
      resetsIn: dayLeft(S), streakBonus: Math.min(Dd.streak + 1, C.dailyStreakMax),
      tasks: Dd.tasks.map(function (T) { return { id: T.id, text: T.text, have: Math.min(T.n, T.done ? T.n : dailyStat(S, T) - T.base), need: T.n, done: T.done, coins: T.coins, tokens: T.tokens }; }) };
  }

  // ---- realm-first titles --------------------------------------------------------------------------------
  function firstsCheck(S, E) {
    var R = S.realm, F = null;
    D.REALM_FIRSTS.forEach(function (X) {
      if (R.firsts[X.id]) return;
      if (playerMeets(S, X.id)) {
        R.firsts[X.id] = { who: 'you', name: S.name, t: Math.round(R.t) };
        if (S.titles.indexOf(X.title) < 0) S.titles.push(X.title);
        rev(S, E, { type: 'realmFirst', id: X.id, name: X.name, title: X.title, who: S.name, you: true });
        feedPush(S, E, 'general', fillT(D.FEED.first[0], { who: S.name, thing: X.text.replace(/^First hero in the realm (to )?/, '').replace(/\.$/, '').replace(/^with/, 'have'), title: X.name }), S.name, 'first');
        log(S, 'Realm first! Title earned: ' + X.name + '.');
        timelineAdd(S, 'first', 'Realm first: ' + X.name + '.');
        return;
      }
      F = F || firstTimes(S);
      var f = F[X.id];
      if (f && f.t <= R.t) {
        R.firsts[X.id] = { who: 'r' + f.rival, name: f.name, t: f.t };
        rev(S, E, { type: 'realmFirst', id: X.id, name: X.name, title: X.title, who: f.name, you: false });
        feedPush(S, E, 'general', fillT(D.FEED.first[0], { who: f.name, thing: X.text.replace(/^First hero in the realm (to )?/, '').replace(/\.$/, '').replace(/^with/, 'have'), title: X.name }), f.name, 'first');
      }
    });
  }
  function titlesView(S) {
    var R = S.realm;
    return { firsts: D.REALM_FIRSTS.map(function (X) {
      var h = R.firsts[X.id] || null;
      return { id: X.id, name: X.name, text: X.text, title: X.title, holder: h, you: !!(h && h.who === 'you'), open: !h, meets: playerMeets(S, X.id) };
    }), titles: S.titles.slice(), title: S.title };
  }

  // ---- leaderboards -----------------------------------------------------------------------------------------
  function achPoints(S) { var p = 0; for (var id in S.ach) if (D.ACH[id]) p += D.ACH[id].pts; return p; }
  function leaderboard(S, board) {
    var B = null;
    for (var i = 0; i < D.BOARDS.length; i++) if (D.BOARDS[i].id === board) B = D.BOARDS[i];
    if (!B) return null;
    var t = S.realm.t, rows = realmData(S).rivals.map(function (Rv) {
      var sn = rivalSnap(Rv, t), v = board === 'level' ? sn.lvl : B.trade ? sn.trades[board] : board === 'rares' ? sn.rares : board === 'collection' ? sn.coll : sn.ach;
      return { name: Rv.name, people: Rv.people, cls: Rv.cls, faction: Rv.faction, value: v, tie: sn.hours, you: false };
    });
    var yv = board === 'level' ? S.hero.lvl : B.trade ? S.trades[board].lvl : board === 'rares' ? (S.stats.rares || 0) : board === 'collection' ? collectedCount(S) : achPoints(S);
    var ytie = board === 'level' ? S.hero.xp / Math.max(1, xpToNext(S.hero.lvl)) * 1e-3 + S.clock / 3600 : B.trade ? S.clock / 3600 : S.clock / 3600;
    rows.push({ name: S.name, people: S.people, cls: S.cls, faction: S.faction, value: yv, tie: ytie, you: true });
    rows.sort(function (a, b) { return b.value - a.value || b.tie - a.tie || (a.you ? -1 : b.you ? 1 : 0); });
    var me = null;
    rows.forEach(function (r, k) { r.rank = k + 1; if (r.you) me = { rank: r.rank, value: r.value }; delete r.tie; });
    return { board: board, name: B.name, top: rows.slice(0, 10), you: me, total: rows.length };
  }
  function rivalsView(S) {
    var t = S.realm.t, on = heroesActive(S).named;
    return realmData(S).rivals.map(function (Rv) {
      var sn = rivalSnap(Rv, t);
      return { id: Rv.id, name: Rv.name, people: Rv.people, cls: Rv.cls, faction: Rv.faction, kind: Rv.kind, kindName: D.RIVAL_KINDS[Rv.kind].name,
        lvl: sn.lvl, fav: Rv.fav.map(function (tr) { return { trade: tr, lvl: sn.trades[tr] }; }), rares: sn.rares, coll: sn.coll, lines: sn.lines, ach: sn.ach,
        online: on.indexOf(Rv.name) >= 0 };
    });
  }
  function realmView(S) {
    var R = S.realm, W = R.war.cur;
    return { t: R.t, day: dayKey(S), active: heroesActive(S), feedN: R.feedN, rivals: realmData(S).rivals.length,
      war: W ? { name: W.name, left: W.end - R.t } : null, orders: R.orders.board.length, gtoken: S.bag.gtoken || 0, warbond: S.bag.warbond || 0,
      firsts: Object.keys(R.firsts).length, standing: standingLevel(R.orders.standing) };
  }

  // ---- achievements ---------------------------------------------------------------------------------------------
  function achHave(S, c) {
    if (c.stat) return [S.stats[c.stat] || 0, c.n];
    if (c.trade) return [S.trades[c.trade].lvl, c.lvl];
    if (c.heroLvl) return [S.hero.lvl, c.heroLvl];
    if (c.zone) return [((S.stats.zoneKills || {})[c.zone]) || 0, c.n || 1];
    var R = S.realm, v = 0, k;
    switch (c.fn) {
      case 'collected': v = collectedCount(S); break;
      case 'mounts': for (k in S.collection) if (S.collection[k] && S.collection[k].n > 0 && D.COLLECTIBLES[k] && D.COLLECTIBLES[k].kind === 'mount') v++; v += R.mounts.length; break;
      case 'coinsHeld': v = Math.max(S.coins, (S.records.best.richest && S.records.best.richest.v) || 0); break;
      case 'standing': v = standingLevel(R.orders.standing); break;
      case 'warTier': v = R.war.bestTier; break;
      case 'realmFirsts': for (k in R.firsts) if (R.firsts[k].who === 'you') v++; break;
      case 'dailyStreak': v = R.daily.best; break;
      case 'rooms': for (k in S.house) if (S.house[k] > 0) v++; break;
      case 'roomLevels': for (k in S.house) v += S.house[k] || 0; break;
      case 'vault': v = S.house.vault || 0; break;
      case 'talentSpent': v = talentSpent(S); break;
      case 'resets': v = S.talents.resets || 0; break;
      case 'temperMax': D.SLOTS.forEach(function (sl) { v = Math.max(v, temperRank(S, sl)); }); break;
      case 'temperAll': v = Infinity; D.SLOTS.forEach(function (sl) { v = Math.min(v, temperRank(S, sl)); }); break;
      case 'toolMax': for (k in S.temperTools) v = Math.max(v, S.temperTools[k] || 0); break;
      case 'zones': for (k in (S.stats.zoneKills || {})) if (S.stats.zoneKills[k] > 0) v++; break;
    }
    return [v, c.n];
  }
  function achTick(S, E) {
    for (var i = 0; i < D.ACHIEVEMENTS.length; i++) {
      var A = D.ACHIEVEMENTS[i];
      if (S.ach[A.id]) continue;
      var h = achHave(S, A.check);
      if (h[0] < h[1]) continue;
      S.ach[A.id] = { t: Math.round(S.clock), wall: S.realm.wall };
      if (A.title && S.titles.indexOf(A.title) < 0) S.titles.push(A.title);
      rev(S, E, { type: 'achievement', id: A.id, name: A.name, pts: A.pts, title: A.title || null, titleName: A.title ? D.TITLES[A.title].name : null });
      log(S, 'Achievement: ' + A.name + ' (' + A.pts + ' points' + (A.title ? ', title ' + D.TITLES[A.title].name : '') + ').');
      if (A.title || A.pts >= 50) timelineAdd(S, 'achievement', 'Achievement: ' + A.name + '.');
    }
  }
  function achView(S) {
    var all = D.ACHIEVEMENTS, done = 0;
    var cats = D.ACH_CATS.map(function (Ct) {
      var list = all.filter(function (A) { return A.cat === Ct.id; }).map(function (A) {
        var g = S.ach[A.id], h = g ? [A.check.n || A.check.lvl || A.check.heroLvl || 1, A.check.n || A.check.lvl || A.check.heroLvl || 1] : achHave(S, A.check);
        if (g) done++;
        return { id: A.id, name: A.name, text: A.text, pts: A.pts, title: A.title || null, titleName: A.title ? D.TITLES[A.title].name : null, done: !!g,
          when: g ? g.t : null, wall: g ? g.wall : null, have: Math.min(h[0], h[1]), need: h[1] };
      });
      return { id: Ct.id, name: Ct.name, done: list.filter(function (a) { return a.done; }).length, of: list.length,
        points: list.reduce(function (s, a) { return s + (a.done ? a.pts : 0); }, 0), list: list };
    });
    return { points: achPoints(S), total: all.reduce(function (s, A) { return s + A.pts; }, 0), done: done, of: all.length, cats: cats };
  }

  // ---- the record book --------------------------------------------------------------------------------------------
  function recBest(S, key, v, extra) {
    var Rd = null; for (var i = 0; i < D.RECORDS.length; i++) if (D.RECORDS[i].id === key) Rd = D.RECORDS[i];
    if (!Rd || !S.records || !(v > 0)) return false;
    var b = S.records.best[key];
    if (b && (Rd.lower ? v >= b.v : v <= b.v)) return false;
    var o = { v: Math.round(v * 100) / 100, t: Math.round(S.clock), wall: S.realm ? S.realm.wall : null };
    for (var k in extra) o[k] = extra[k];
    S.records.best[key] = o;
    return true;
  }
  function timelineAdd(S, kind, text) {
    if (!S.records) return;
    var T = S.records.timeline;
    T.push({ t: Math.round(S.clock), wall: S.realm ? S.realm.wall : null, kind: kind, text: text });
    if (T.length > C.timelineSize) T.splice(0, T.length - C.timelineSize);
  }
  // records from a step's events (live play)
  function recordScan(S, E) {
    for (var i = 0; i < E.length; i++) {
      var e = E[i];
      if ((e.type === 'hit' || e.type === 'crit') && e.who === 'hero' && e.amount > 0) {
        var b = S.records.best.bigHit;
        if (!b || e.amount > b.v) recBest(S, 'bigHit', e.amount, { what: S.act.foe ? (S.act.foe.title || S.act.foe.nm) : null, crit: e.type === 'crit' });
      } else if (e.type === 'foeDeath' && e.foe && e.fightTime > 0) {
        if (e.foe.elite) recBest(S, 'fastestElite', e.fightTime, { what: e.foe.name });
        if (e.foe.rare) recBest(S, 'fastestRare', e.fightTime, { what: e.foe.title || e.foe.name });
      }
    }
  }
  function hourRecord(S) {
    var R = S.realm, h = Math.floor(R.t / 3600), H = R.hour;
    if (H && H.h === h) return;
    if (H && H.h === h - 1) {
      recBest(S, 'coinsHour', S.stats.coins - H.c0, {});
      recBest(S, 'killsHour', S.stats.kills - H.k0, {});
    }
    R.hour = { h: h, c0: S.stats.coins, k0: S.stats.kills };
  }
  // the record book's "first time" milestones (checked from the state, so offline play counts too)
  function milestoneTick(S, E) {
    var Mk = S.records.marks, st = S.stats;
    function mark(id, kind, text) { if (Mk[id]) return; Mk[id] = Math.round(S.clock); timelineAdd(S, kind, text); rev(S, E, { type: 'milestone', id: id, text: text }); }
    if (st.kills >= 1) mark('kill1', 'combat', 'First foe slain.');
    if (st.elites >= 1) mark('elite1', 'combat', 'First elite slain.');
    if (st.rares >= 1) mark('rare1', 'combat', 'First rare beast slain.');
    if (st.collected >= 1) mark('coll1', 'collection', 'First collectible found.');
    if (st.quests >= 1) mark('quest1', 'quests', 'First quest done.');
    if (st.bounties >= 1) mark('bounty1', 'quests', 'First bounty done.');
    if (st.questlines >= 1) mark('line1', 'quests', 'First questline finished.');
    if (st.ordersFilled >= 1) mark('order1', 'realm', 'First guild order filled.');
    if (st.marketSold >= 1) mark('sale1', 'realm', 'First sale on the market.');
    if (st.warWins >= 1) mark('war1', 'war', 'First war effort won.');
    for (var L = 10; L <= S.hero.lvl && L <= C.maxLevel; L += 10) mark('lvl' + L, 'level', 'Reached level ' + L + '.');
    D.TRADE_IDS.forEach(function (t) {
      [25, 50, 75, 100].forEach(function (n) { if (S.trades[t].lvl >= n) mark(t + n, 'trades', D.TRADES[t].name + ' reached level ' + n + '.'); });
    });
    recBest(S, 'streak', st.bestStreak, {});
    recBest(S, 'richest', S.coins, {});
  }
  function recordView(S) {
    var B = S.records.best;
    return { records: D.RECORDS.map(function (Rd) { var b = B[Rd.id] || null; return { id: Rd.id, name: Rd.name, unit: Rd.unit, lower: !!Rd.lower, live: !!Rd.live, best: b }; }),
      timeline: S.records.timeline.slice().reverse(), firsts: S.records.marks };
  }

  // ---- item guide (for an encyclopedia page) --------------------------------------------------------------------------
  // where a bag key or a gear base (base or base+tier) comes from and what uses it
  function itemGuide(key) {
    var M = D.MATS[key], gm = /^([a-z]+?)(\d+)$/.exec(key), base = D.BASES[key] ? key : gm && D.BASES[gm[1]] ? gm[1] : null, btier = base && gm && D.BASES[gm[1]] ? +gm[2] : null;
    if (!M && !base) return null;
    var out = { key: key, name: M ? M.name : base && btier ? itemName(base, btier) : D.BASES[base].fmt.replace('% ', '').replace('%', ''), kind: M ? M.kind : 'gear',
      tier: M ? M.tier : btier, value: M ? M.value : null, text: M && M.text ? M.text : null,
      from: { drops: [], recipes: [], nodes: [], salvage: null, exchange: [], crates: false, quests: [], market: M ? mkOk(key) : true, gear: null },
      uses: { recipes: [], temper: [], tools: [], house: [], orders: false, war: [], quests: [], use: null, exchange: [] } };
    var F = out.from, U = out.uses;
    if (M) {
      D.ZONES.forEach(function (Z) {
        var defs = Z.foes.map(function (f) { return { def: f, kind: 'normal' }; }).concat([{ def: Z.elite, kind: 'elite' }], Z.rares.map(function (r) { return { def: r, kind: 'rare' }; }));
        defs.forEach(function (o) {
          var lvls = o.kind === 'normal' ? [o.def.lvl, o.def.max] : [o.def.lvl], seen = false;
          lvls.forEach(function (lv) {
            if (seen) return;
            var T = foeDrops(Z, { nm: o.def.nm, lvl: lv, i: o.def.i, elite: o.kind === 'elite', rare: o.kind === 'rare', rareId: o.def.id });
            var g = T.goods.filter(function (x) { return x.key === key; })[0] || (T.ess.key === key ? T.ess : null);
            if (g) { seen = true; F.drops.push({ zone: Z.id, zoneName: Z.name, foe: o.def.title || o.def.nm, kind: o.kind, lvl: lv, chance: g.chance, n: g.n || 1 }); }
          });
        });
      });
      for (var rid in D.RECIPES) {
        var Rc = D.RECIPES[rid];
        if (Rc.out === key) F.recipes.push({ id: rid, name: Rc.name, trade: Rc.trade, lvl: Rc.lvl, ins: Rc.ins });
        if (Rc.ins[key]) U.recipes.push({ id: rid, name: Rc.name, trade: Rc.trade, lvl: Rc.lvl, n: Rc.ins[key] });
      }
      for (var nid in D.NODES) {
        var N = D.NODES[nid];
        if (N.out === key) F.nodes.push({ id: nid, name: N.name, trade: N.trade, lvl: N.lvl, chance: 1 });
        if (M.kind === 'gem' && N.trade === 'mining' && 'gem' + N.tier === key) F.nodes.push({ id: nid, name: N.name, trade: N.trade, lvl: N.lvl, chance: C.gemChance });
      }
      var k = kindOf(key), t = M.tier;
      if (t && ['bar', 'plank', 'leather', 'cloth', 'gem', 'ess'].indexOf(k) >= 0) F.salvage = { tier: t, text: k === 'ess' ? 'Salvage Fine or better gear of this tier' : 'Salvage gear of this tier made of it' };
      if (t && ['bar', 'plank', 'leather', 'cloth'].indexOf(k) >= 0 || key === 'wyrd' || (t && D.ELIXIR_IDS.indexOf(k) >= 0)) F.crates = true;
      if (key === 'mark') D.ZONES.forEach(function (Z) { D.QUESTLINES[Z.id].quests.forEach(function (qid) { if (D.QUESTS[qid].mark) F.quests.push({ id: qid, title: D.QUESTS[qid].title, zone: Z.id, n: D.QUESTS[qid].mark }); }); });
      D.EXCHANGE.forEach(function (X) { if (X.give.key === key || (X.give.kind && X.give.kind === k)) F.exchange.push({ id: X.id, name: X.name, cur: X.cur, cost: X.cost }); });
      if (key === 'gtoken') { F.orders = true; F.daily = true; }
      if (key === 'warbond') F.war = true;
      for (var r = 1; r <= C.temperMax; r++) { var tc = D.temperCost(r); if (tc.ins[key]) U.temper.push({ rank: r, n: tc.ins[key] }); }
      D.TOOL_IDS.forEach(function (tool) { for (var r2 = 1; r2 <= C.temperToolMax; r2++) { var tt = D.temperToolCost(tool, r2); if (tt.ins[key]) U.tools.push({ tool: tool, rank: r2, n: tt.ins[key] }); } });
      D.ROOM_IDS.forEach(function (id) { for (var lv = 1; lv <= D.ROOMS[id].max; lv++) { var rc = D.roomCost(id, lv); if (rc.ins[key]) U.house.push({ room: id, name: D.ROOMS[id].name, level: lv, n: rc.ins[key] }); } });
      U.orders = D.ORDER_KINDS.some(function (o) { return o.kind === k; }) && !!t;
      D.WAR_CAT_IDS.forEach(function (c) { if (t && D.WAR_CATS[c].kinds.indexOf(k) >= 0) U.war.push({ id: c, name: D.WAR_CATS[c].name }); });
      for (var qid in D.QUESTS) D.QUESTS[qid].obj.forEach(function (o) { if (o.kind === 'deliver' && o.key === key) U.quests.push({ id: qid, title: D.QUESTS[qid].title, zone: D.QUESTS[qid].zone, n: o.n }); });
      if (D.FOODS[key]) U.use = { kind: 'food', heal: D.FOODS[key].heal };
      else if (D.POTIONS[key]) U.use = { kind: 'potion', heal: D.POTIONS[key].heal };
      else if (D.ELIXIRS[key]) U.use = { kind: 'elixir', stat: D.ELIXIRS[key].stat, v: D.ELIXIRS[key].v, dur: D.ELIXIRS[key].dur };
      if (key === 'gtoken' || key === 'warbond') D.EXCHANGE.forEach(function (X) { if (X.cur === key) U.exchange.push({ id: X.id, name: X.name, cost: X.cost }); });
    } else {
      var B = D.BASES[base];
      for (var rid2 in D.RECIPES) { var R2 = D.RECIPES[rid2]; if (R2.base === base && (!btier || R2.tier === btier)) F.recipes.push({ id: rid2, name: R2.name, trade: R2.trade, lvl: R2.lvl, tier: R2.tier, ins: R2.ins }); }
      var ss = 0, sk; for (sk in DROP_SLOTS) ss += DROP_SLOTS[sk];
      var dslot = B.slot === 'ring' ? 'ring' : B.slot === 'neck' ? 'neck' : B.slot, share = (DROP_SLOTS[dslot] || 0) / ss;
      var who = B.slot === 'weapon' || B.slot === 'offhand' ? 'weapon' : B.fam ? 'armour' : 'jewel';
      var lo = btier ? D.TIERS[btier - 1].lvl : 1, hi = btier && btier < D.TIERS.length ? D.TIERS[btier].lvl - 1 : C.maxLevel;
      F.gear = { slotShare: share, normal: C.gearChance * share, elite: C.eliteGearChance * share, rare: C.rareGearChance * share, levels: [lo, hi],
        note: who === 'weapon' ? 'Weapons and off-hands drop 75% for your own class, 25% for any class' : who === 'armour' ? 'Armour drops 75% in your own family, 25% in any' : 'Rings and amulets drop for everyone',
        zones: D.ZONES.filter(function (Z) { return Z.max >= lo && Z.min <= hi; }).map(function (Z) { return Z.id; }) };
      F.crates = true;
      U.use = { kind: 'gear', slot: B.slot, classes: baseClasses(B), fam: B.fam || null };
      U.salvage = { mat: salvageMat(base), tier: btier };
      F.market = true;
    }
    return out;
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
    // v2 -> v3: questlines (each reached zone's first quest opens), titles, talents (no points spent; the hero's level
    // gives its points), tempering ranks 0, no house rooms, no loadouts. Nothing old changes.
    if (v < 3) {
      addV3(S);
      if (S.migratedFrom == null) S.migratedFrom = v;
    }
    // v3 -> v4: the simulated realm starts (realm time = the save's game clock, so rivals are as old as the hero),
    // new stats at 0, no achievements or records yet (they are checked at the first realm tick: anything already
    // done counts then), no tokens. Nothing old changes.
    if (v < 4) {
      if (S.hero && S.stats) addV4(S);
      if (S.migratedFrom == null) S.migratedFrom = v;
    }
    // v4 -> v5: races are gone, each class is one hero (deserialize sets people and faction from the class). Everything
    // is kept: war points, tier and warbonds count on for the class's faction, mounts already won stay.
    if (v < 5 && S.migratedFrom == null) S.migratedFrom = v;
  }
  function deserialize(str) {
    var o = typeof str === 'string' ? JSON.parse(str) : str;
    if (!o || o.format !== 'depthcrawl-afk' || !o.state) throw new Error('not a Depthcrawl AFK save');
    if (o.v > C.saveVersion) throw new Error('save is from a newer version (' + o.v + ')');
    var S = o.state;
    if (!D.CLASSES[S.cls]) throw new Error('unknown class');
    if (S.act && S.act.left === -1) S.act.left = Infinity;
    // people and faction always follow from the class (before v5 a hero could be of another people)
    var was = S.people, wasF = D.PEOPLES[was] ? D.PEOPLES[was].faction : S.faction;
    S.people = D.CLASSES[S.cls].people; S.faction = D.PEOPLES[S.people].faction;
    migrate(S, o.v || 1);
    // repair: fill fields a fresh game has
    var fresh = newGame({ cls: S.cls, seed: S.seed, name: S.name });
    for (var k in fresh) if (S[k] === undefined || (S[k] === null && k !== 'pet')) S[k] = fresh[k];
    ['hero', 'stats', 'settings', 'tools', 'trades', 'quests', 'talents', 'autoLoadout'].forEach(function (k2) {
      for (var j in fresh[k2]) if (S[k2][j] == null) S[k2][j] = fresh[k2][j];
    });
    addV3(S);
    addV4(S);
    if (S.hero) questUnlock(S, null);
    if (S.bounty) S.bounty.list = (S.bounty.list || []).filter(function (b) { var Z = zoneById(b.zone); return Z && (b.kind !== 'foe' || Z.foes[b.foe]) && (!b.key || D.MATS[b.key]); });
    // the trades' own curve (v3.1): levels stay; XP past a level's need is clamped (just below it, full at the cap)
    if (S.hero) for (var tk in S.trades) {
      var Tt = S.trades[tk], need = tradeXpToNext(Tt.lvl);
      if (Tt.xp > need) Tt.xp = Tt.lvl >= tradeCap(S) ? need : need - 1;
    }
    D.SLOTS.forEach(function (sl) { if (S.gear[sl] === undefined) S.gear[sl] = null; });
    if (!S.act || !S.act.phase) S.act = idleAct();
    if (S.act.f) ['potCd', 'mendCd', 'ward'].forEach(function (k3) { if (S.act.f[k3] == null) S.act.f[k3] = 0; });
    S.tasks = (S.tasks || []).filter(function (t) { return !!normTask(t); });
    if (was !== S.people) {   // another hero's body: its health and mana may be over the new maximum; told once, in "Your story"
      var st = heroStats(S);
      S.hero.hp = Math.min(S.hero.hp, st.maxHp); S.hero.mana = Math.min(S.hero.mana, st.maxMana);
      log(S, 'Every class is now one hero with a look of its own, so ' + S.name + ' the ' + D.CLASSES[S.cls].name + ' looks different' +
        (wasF !== S.faction ? ' and now stands with ' + D.FACTIONS[S.faction].name : '') + '. Level, gear, trades and deeds are all as they were.');
    }
    S.v = C.saveVersion;
    return S;
  }

  var AFK = {
    DATA: D, VERSION: C.saveVersion,
    newGame: newGame, step: step, view: view, heroStats: heroStats, offline: offline,
    serialize: serialize, deserialize: deserialize, migrate: migrate,
    setTask: setTask, queueTask: queueTask, cancelTask: cancelTask, clearTasks: clearTasks,
    equip: equip, unequip: unequip, equipBest: equipBest, salvage: salvage, salvageOf: salvageOf, gearWorth: gearWorth, gearFair: gearFair,
    usable: usable, itemStats: itemStats, itemValue: itemValue, itemScore: itemScore, compareItem: compareItem, heroDps: heroDps, matValue: matValue, gearSlotFor: gearSlotFor,
    makeItem: makeItem, rollGear: rollGear, recipeXp: recipeXp, foeDrops: foeDrops, makeFoe: makeFoe,
    useItem: useItem, setPet: setPet, buffs: buffs, tradeCap: tradeCap, xpBonus: xpBonus,
    guideView: guideView, guideCount: guideCount, guideHide: guideHide, guideTick: guideTick,
    xpToNext: xpToNext, tradeXpToNext: tradeXpToNext, foeXp: foeXp, gapScale: gapScale, outmatched: outmatched, hitChance: hitChance, armourReduction: armourReduction,
    foeStats: foeStats, actionTime: actionTime, zoneById: zoneById, zoneForLevel: zoneForLevel, coverDef: coverDef,
    rand: rand, foodCount: foodCount, potionCount: potionCount, absorb: absorb, newSummary: newSummary, clone: clone,
    // v3 systems
    questView: questView, questReward: questReward, lineReward: lineReward, setQuestFocus: setQuestFocus, setTitle: setTitle, questTick: questTick,
    bountyView: bountyView, bountySwap: bountySwap, bountyTick: bountyTick,
    talentView: talentView, learnTalent: learnTalent, resetTalents: resetTalents, respecCost: respecCost, talentPoints: talentPoints,
    levelTalentPoints: levelTalentPoints, talentAuto: talentAuto, talentFx: talentFx, validBuild: validBuild,
    temperView: temperView, temper: temper, honeView: temperView, hone: temper,
    reforgeView: reforgeView, reforge: reforge, reforgeAnswer: reforgeAnswer, reforgeCost: reforgeCost, bonusText: bonusText,
    lessonView: lessonView, lesson: lesson, tradeXpHour: tradeXpHour,
    houseView: houseView, buildRoom: buildRoom, houseFx: houseFx, bagSize: bagSize, offlineCap: offlineCap, offlineBase: offlineBase, heroXpMul: heroXpMul,
    saveLoadout: saveLoadout, applyLoadout: applyLoadout, deleteLoadout: deleteLoadout, setAutoLoadout: setAutoLoadout, loadoutView: loadoutView,
    // v4: the simulated realm
    syncClock: syncClock, realmView: realmView, realmFeed: realmFeed, realmSay: realmSay, heroesActive: heroesActive, rivalsView: rivalsView,
    realmChecks: realmChecks, realmAdvance: realmAdvance,
    marketView: marketView, marketPrice: mkPrice, marketSell: marketSell, marketBuy: marketBuy, marketQuote: marketQuote, marketList: marketList, marketOrder: marketOrder,
    marketCancel: marketCancel, marketListGear: marketListGear, marketBuyGear: marketBuyGear, marketFee: mkFee, marketKeys: marketKeys, marketNeed: marketNeed, marketDepth: mkDepth,
    orderView: orderView, fillOrder: fillOrder, standingLevel: standingLevel,
    exchangeView: exchangeView, exchangeBuy: exchangeBuy, openCrate: openCrate,
    warView: warView, warTurnIn: warTurnIn,
    leaderboard: leaderboard, titlesView: titlesView, dailyView: dailyView, dayKey: dayKey,
    achView: achView, achPoints: achPoints, achHave: achHave, recordView: recordView, itemGuide: itemGuide,
    // for tests only
    _internal: { spawnFoe: spawnFoe, engage: engage, heroAttack: heroAttack, foeAttack: foeAttack, phaseEnd: phaseEnd, pickFoe: pickFoe,
      realmData: realmData, rivalHours: rivalHours, rivalLevel: rivalLevel, rivalTrade: rivalTrade, rivalSnap: rivalSnap, rivalMeets: rivalMeets,
      firstTimes: firstTimes, playerMeets: playerMeets, warProgress: warProgress, warTotal: warTotal, warStartAt: warStartAt, newRealm: newRealm,
      ordersRefresh: ordersRefresh, makeOrder: makeOrder, h32: h32, bountyFits: bountyFits, bountyKey: bountyKey, bountyStretch: bountyStretch }
  };
  if (typeof window !== 'undefined') window.AFK = AFK;
  if (typeof module !== 'undefined' && module.exports) module.exports = AFK;
})();
