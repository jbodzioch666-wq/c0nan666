/* ==========================================================================
 * DEPTHCRAWL AFK - data.js  (tables and tunable numbers; no DOM, no THREE)
 * ==========================================================================
 * Classic script: sets window.AFK_DATA in the browser and module.exports
 * under Node. Every tunable number lives in CONST (or in the small per-tier
 * tables next to it) so the balance simulator (test/balance.js) can tune them.
 * The rules (rules.js) never read m3d.js: the zone foe tables below copy the
 * roster key, roster level (r), name, kit and size of each Depthcrawl creature,
 * and test/rules.test.js checks them against DC3D.ROSTERS / DC3D.EXTRAS.
 * Most tables are generated below from short per-tier name lists.
 * ========================================================================== */
(function () {
  'use strict';

  // ---- Tunable constants ------------------------------------------------------
  // See CLAUDE.md "Design" for the final numbers and why.
  var CONST = {
    saveVersion: 5,
    maxLevel: 100,          // hero and trade level cap

    // XP to the next level: round(xpA * L^xpP + xpB + xpC * max(0, L - xpL)^xpQ)
    // (v1: 31 * L^2.33 + 185 to level 20; the second term is the slow endgame)
    // (v3: xpA 24 -> 28, xpC 0.5 -> 4, refitted with balance.js --xpfit for a hero using talents, tempering, the house
    // and questlines)
    xpA: 28, xpP: 2.33, xpB: 100, xpC: 4, xpL: 20, xpQ: 3.0,
    // trades' own XP to the next level: round(txA * L^txP + txB + txC * max(0, L - txL)^txQ) (v3.1: trades had shared
    // the steeper v3 hero curve, 277 h gathering / 304 h crafting to 100; their own curve brings back the v2 pace with
    // all the systems: balance.js --tradefit, v2's shape with txA and txC refitted)
    txA: 24.5, txP: 2.33, txB: 100, txC: 1.25, txL: 20, txQ: 3.0,
    // XP from a foe of level F: foeXpBase + foeXpPerLvl * F, x eliteXp for an elite, x rareXp for a rare beast
    foeXpBase: 8, foeXpPerLvl: 5, eliteXp: 3, rareXp: 6,
    // level-gap scale when L > F + gapFree: clamp(1 - gapStep*(L - F - gapFree), gapMin, gapMax)
    gapFree: 2, gapStep: 0.1, gapMin: 0.2, gapMax: 1.2,
    // trades and the hero help each other: +tradeXpBonus hero XP per trade level above 1 (all trades),
    // +heroTradeSpeed trade speed per hero level above heroTradeFrom
    tradeXpBonus: 0.0005, heroTradeSpeed: 0.005, heroTradeFrom: 20,
    // a trade can't go above hero level + capLow (hero below capHeroLvl), then hero level + capHigh
    capLow: 15, capHigh: 30, capHeroLvl: 10,

    // hero base
    heroHpBase: 50, heroHpPerLvl: 14,
    heroPowBase: 3.4, heroPowPerLvl: 1.6,
    manaBase: 40, manaPerLvl: 6, manaRegen: 0.04,  // regen: share of max per second in a fight
    castCost: 8, emptyStaff: 0.5,                   // a staff swing without mana hits for half

    // swings
    powerDivisor: 2.5,      // damage = roll + power * weapon interval / powerDivisor
    outGap: 10, outPer: 0.08,   // a foe more than so many levels over the hero: each level beyond makes it hit that much harder and the hero that much weaker
    baseHit: 0.90, hitPerLvl: 0.02, hitMin: 0.50, hitMax: 0.98,
    baseCrit: 0.05, critMult: 1.6,
    blockReduce: 0.30,      // a blocked hit loses 30%
    armK: 40, armPerLvl: 12, armCap: 0.75,   // reduction = A / (A + armK + armPerLvl * attacker level)
    twoHand: 1.30,          // a two-hander's damage roll (no off-hand)
    famBonus: 0.10,         // armour of the class's own family gives 10% more armour

    // foes of level F
    foeHpBase: 60, foeHpLin: 12, foeHpSq: 1.2,
    foeDminBase: 2, foeDminLvl: 1.5, foeDmaxBase: 4, foeDmaxLvl: 2.2,
    foeDmgMult: 0.65,
    foeArmPerLvl: 5,
    foeRefInterval: 2.5,    // foe damage is scaled by interval / foeRefInterval (same dps for fast and slow kinds)
    eliteHp: 3.6, eliteDmg: 2.0,
    eliteChance: 0.05,      // per spawn, task elite mode 'auto'
    eliteFromTop: 1,        // ...once the hero is at least (zone max - eliteFromTop)
    foeSpread: [0.2, 0.6, 0.2],  // chance of a foe one level below / even / one above the hero (clamped to the zone)
    rareChance: 0.005,      // a rare beast instead of a normal foe (1 in 200), once the hero is at least rare lvl - rareFrom
    rareFrom: 4, rareHp: 2.2, rareDmg: 1.15, rareCoins: 8,

    // fight flow
    approachTime: 2.5, firstSwing: 0.4, foeFirstSwing: 0.6,
    restTime: 3, restPct: 0.25, restEatBelow: 0.60,
    eatInFightBelow: 0.35, eatCd: 5, eatDelay: 1.0,
    potBelow: 0.45, potCd: 12,   // healing potions: drunk below 45% health, 12 s apart, no swing delay
    recoverTime: 15,
    idleRegen: 0.02,
    lootTime: 0.8,

    // class perks
    wardenHp: 1.20, wardenTaken: 0.88, slamEvery: 4, slamMult: 1.8, slamDelay: 0.6,
    purseCrit: 0.12, offInterval: 1.7, offShare: 0.40, bleedEvery: 3, bleedShare: 0.30, bleedTime: 4,
    pyroHp: 0.90, kindleStep: 0.06, kindleMax: 5, cinderEvery: 5, cinderMult: 2.4, veilShare: 0.20,
    stalkHaste: 0.10, stalkEva: 0.06, freeShots: 2, aimedEvery: 4, aimedMult: 2.0,
    petShare: 0.30,         // the Stalker's companion: share of a weapon strike at the pet's own interval
    lanternTaken: 0.92, smiteEvery: 3, smiteMult: 1.6, mendBelow: 0.50, mendCost: 0.25, mendHeal: 0.20, mendCd: 8,
    mercyShare: 0.08, judgeEvery: 5, judgeMult: 2.2, aegisBelow: 0.40, aegisShare: 0.25,
    rageMax: 0.50, sunderEvery: 3, sunderMult: 1.5, sunderArmour: 0.30,
    hexCost: 6, hexShare: 0.25, hexTime: 5, spiritInterval: 3.0, spiritShare: 0.35, siphonShare: 0.30,
    // the rest of the class kits, by the class's people (warden human, vow dwarf, reaver orc, stalker woodelf, pyro gnome,
    // purse halfling, hex tiefling, lantern dragonborn)
    humanHp: 0.04, humanPow: 0.04,
    dwarfBlock: 0.05, dwarfOre: 0.08,
    orcRageBelow: 0.30, orcRage: 0.15, orcRest: 0.40, orcSkin: 0.08,
    elfEva: 0.05, elfHerb: 0.08,
    gnomeCritMult: 0.20, gnomeCraft: 0.08,
    halflingCrit: 0.03, halflingHeal: 0.25, halflingBurn: 0.5,
    tieflingDmg: 0.04, tieflingBrew: 0.10,
    breathMult: 0.3, dragonKeep: 0.08,

    // trades
    gatherTime: 3, craftTime: 4, toolMult: 0.9, tradeSpeedPerLvl: 0.01,
    gatherXp: 0.20,         // trade xp per gather = gatherXp * foe xp of the node's level
    craftXp: 0.20,          // trade xp per craft  = craftXp * foe xp of the recipe level * (1 + inputs)
    burnBase: 0.30, burnPerLvl: 0.03,
    enchXp: 10,             // an enchant's trade xp x this: its essences come only from fights (with essChance: a hero who fights gets enough to keep enchanting near their own level)
    cookXp: 1.3,            // a dish's trade xp x this (one fish a dish, and some burn: without it a third slower than the other crafts)
    jewelXp: 2.5,           // a ring's or amulet's trade xp x this: gems only come now and then with the ore (with gemChance: as long to 100 as smithing, mining included)
    gemChance: 0.12,        // mining: a gem of the vein's tier (0.05 until 2026-12-24)
    elixirTime: 3600,

    // loot
    gearChance: 0.06, eliteGearChance: 0.75, rareGearChance: 1,
    goodsChance: 0.5,       // a normal foe: its main good (70% of this) or another zone good (30%)
    essChance: 0.25, eliteEssChance: 1,   // (0.04 and 0.5 until 2026-12-24: enchanting to 100 took 16000 hours of fighting)
    coinMin: [1, 1], coinMax: [3, 2],   // coins: [a + b*F] .. [c + d*F], x eliteCoins / rareCoins
    eliteCoins: 3,
    mountChance: 0.000002,  // a zone's mount-like collectible from a normal foe (0.0002%)
    eliteTrophy: 0.005, eliteMount: 0.00002, rareTrophy: 0.25, rareMount: 0.02,

    // offline
    // (a stretch also ends at a level-up, but lasts at least offlineMinStretch)
    // (below hero level offlineFull an absence counts offlineEarly at most: one night took a hero from level 2 to 17; the level is the one at the start)
    offlineCap: 12 * 3600, offlineEarly: 4 * 3600, offlineFull: 10, offlineChunk: 1200, offlineSample: 600, offlineMinStretch: 60,

    // misc
    bagSize: 40, logSize: 100, queueMax: 4,
    maxStepIter: 200000,

    // ---- v3 systems ----
    // zone questlines: coins questCoins x (2 + 1.5 Lq), XP questXp x xpToNext(Lq) (the 4th quest x1.5); a finished
    // line: lineCoins x the 4th quest's coins, lineXp x xpToNext(zone max), 2 Mason's Marks, a title, delve lines +1
    // talent point
    questCoins: 30, questXp: 0.15, lineXp: 0.30, lineCoins: 4, questLastMult: 1.5,
    // talents: 1 point at hero level talentFrom and every talentEvery levels after (talentMax in all, at 95), plus
    // questline points; a node at depth d needs talentDepthPts x d points spent in its branch; a reset costs
    // respecBase x (1 + L^1.5) x (1 + resets so far, max 4)
    talentFrom: 10, talentEvery: 5, talentMax: 18, talentDepthPts: 2, respecBase: 20,
    // tempering (each gear slot's own rank, kept through item changes): opens at hero level temperLvl. The first ranks
    // (temperEarly: hero level, tier of the goods, coins of rank 1, 2, ...) come early and far apart; from the next rank on
    // rank r needs hero level temperBase + temperStep (r - 1), goods of that level's tier and temperCoins r (2 + 1.5 level)
    // coins. +temperPct of the slot item's numbers and +temperHp health a rank; ranks past 10 need
    // Wyrdstone Shards (foes of zones from level wyrdFrom). Tools: temperToolEarly, then temperBase +
    // temperToolStep (r - 1); +temperToolPct speed a rank.
    temperLvl: 12, temperBase: 24, temperStep: 4, temperMax: 20, temperPct: 0.02, temperHp: 2, temperCoins: 10,
    temperEarly: { lvl: [12, 18, 25, 32, 38], tier: [1, 2, 3, 5, 6], coins: [1000, 2000, 2700, 3200, 3700] },
    temperToolEarly: { lvl: [12, 24, 36], tier: [1, 3, 5], coins: [600, 1200, 1800] },
    temperToolMax: 10, temperToolStep: 8, temperToolPct: 0.03, temperToolCoins: 8,
    wyrdFrom: 60, wyrdNormal: 0.01, wyrdElite: 0.10, wyrdRare: 0.6,
    // the house: from hero level houseLvl; room level k costs roomCoins x k^2 x (2 + 1.5 x its level), planks, bars
    // and the room's own goods of that level's tier, and Mason's Marks from level 3 (k - 2)
    houseLvl: 10, roomCoins: 20,
    // loadouts
    loadoutMax: 5,

    // ---- v4: the simulated realm (see CLAUDE.md "The realm") ----
    // realm time state.realm.t runs with step and offline; the realm is processed once a realm tick (60 s)
    realmTick: 60, realmEpoch: Date.UTC(2026, 11, 20), feedSize: 80, realmPop: 320, timelineSize: 300,
    realmCatchMax: 14 * 86400,   // offline: the realm catches up at most this much of an absence
    // rivals: play hours = head + rate x realm hours x (1 + rivalWobble x a weekly wave); levels from those hours on
    // D.RIVAL_LVL_HOURS / D.RIVAL_TRADE_HOURS (x skill); favoured trades get a share of the hours, others rivalOther
    rivalCount: 40, rivalWobble: 0.3, rivalOther: 0.03, rivalOtherNolife: 0.06, rivalRareRate: 0.06, rivalCollRate: 0.04,
    firstHorizon: 400 * 86400,
    // market: base price mkBase x the merchant value; walk 1 +- 0.12/0.06/0.03 (2 days, 8 h, 1 h waves); rival
    // demand by tier; the player's own trades push a pressure p (price x e^p, |p| <= mkPressMax) that halves every
    // mkHalfLife; spread +-mkSpread; fee mkFee on what the player sells; depth units a realm hour = mkDepthK / value
    mkBase: 1.5, mkSpread: 0.06, mkFee: 0.02, mkImpact: 0.1, mkPressMax: 0.5, mkHalfLife: 6 * 3600, mkMin: 0.5, mkMax: 2,
    mkDepthK: 900, mkFillK: 0.5, mkListTop: 1.25, mkBuyLow: 0.85, mkListHours: 48, mkMaxOrders: 10,
    // what is for sale (2026-12-24: buying had no limit): each item's shelf holds mkStock[kind] pieces and fills up again over mkRestock; buying at once
    // and buy orders both take from it, what the player sells goes back on it; the emptier, the dearer to buy at once (up to x e^mkScarce)
    mkStock: { ore: 200, log: 200, herb: 200, fibre: 200, fish: 200, skin: 200, bar: 80, plank: 80, leather: 80, cloth: 80, food: 60, other: 30, elixir: 10, wyrd: 2 }, mkRestock: 86400, mkScarce: 0.4,
    mkGearFair: 3, mkGearBuy: 6, mkGearOffers: 6, mkGearRefresh: 6 * 3600, mkGearTop: 1.5,
    // guild orders (goods of the tier the hero's own trade for them has reached, never above the hero's tier; hard ones one tier up): a board of ordBoard (+ standing perks) refreshed every ordRefresh realm seconds
    ordBoard: 4, ordRefresh: 2 * 3600, ordHard: 0.2,
    // war effort: a campaign every warCycle, warLength long, the first warFirst after the realm starts
    warFirst: 2 * 86400, warCycle: 21 * 86400, warLength: 7 * 86400, warGoalK: 0.25, warUnitsHour: 60, warBondK: 2,
    // token exchange: stock resets every exchWeek; permanent buys capped
    exchWeek: 7 * 86400, bagPlusMax: 20, offlinePlusMax: 4,
    // daily tasks: dailyCount a real day, rewards dailyCoins x (2 + 1.5 L) and guild tokens, streak bonus up to
    // dailyStreakMax tokens
    dailyCount: 3, dailyCoins: 20, dailyStreakMax: 7,

    // ---- uses for coins without end (2026-12-24) ----
    // what a hero of level L earns in an hour of fights, all gear and zone goods at their plain value: coinHour x (2 + 1.5 L) x (1 + coinHourL L), within a fifth of what was measured
    // (15: 9500, 20: 15600, 40: 29500, 60: 60000, 90: 110000)
    coinHour: 380, coinHourL: 0.01,
    // reforging one bonus of a piece: rfHours of that income at the item's level x rfRar[rarity] x (1 + rfStep a try before on this piece, at most rfTop)
    rfHours: 0.125, rfRar: [1, 1, 0.75, 1, 1.3], rfStep: 0.5, rfTop: 4,
    // lessons: lessonXpHours of the trade's own work at its level (its goods gathered or won too: an essence lessonEss s, a zone good lessonGood s of fights),
    // for lessonHours of the income at the hero's level; lessonDay a real day over all trades
    lessonXpHours: 0.5, lessonHours: 0.4167, lessonDay: 3, lessonEss: 72, lessonGood: 45
  };

  // ---- Tiers ------------------------------------------------------------------
  // 12 material tiers. The first five are the core slice's (levels 1-20), unchanged so v1 saves keep their items.
  var TIER_LVLS = [1, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90];
  var N = {
    ore:   ['Copper', 'Iron', 'Blacksteel', 'Moonsilver', 'Dragonglass', 'Stormsilver', 'Duskgold', 'Sunsteel', 'Voidiron', 'Starmetal', 'Aetherite', 'Worldheart'],
    wood:  ['Birch', 'Ash', 'Yew', 'Ironbark', 'Bloodwood', 'Ghostwood', 'Stormoak', 'Sunwood', 'Duskwillow', 'Starpine', 'Aetherwood', 'Worldroot'],
    herb:  ['Mintleaf', 'Bitterroot', 'Fenwort', 'Moonpetal', 'Dragontongue', 'Stormbloom', 'Duskcap', 'Sunthistle', 'Voidlily', 'Starmoss', 'Aetherbloom', 'Heartvine'],
    fibre: ['Flax', 'Nettle', 'Cottongrass', 'Silkweed', 'Moonflax', 'Stormhemp', 'Duskcotton', 'Sunsilk', 'Voidthread', 'Starflax', 'Aetherweave', 'Heartsilk'],
    fish:  ['Minnow', 'Trout', 'Pike', 'Eel', 'Deepfin', 'Stormcod', 'Duskray', 'Sunfin', 'Voidgar', 'Starscale', 'Aetherkoi', 'Heartfin'],
    lea:   ['Thin', 'Coarse', 'Heavy', 'Thick', 'Scaled', 'Storm', 'Dusk', 'Sunscale', 'Void', 'Star', 'Aether', 'Wyrm'],
    gem:   ['Agate', 'Jasper', 'Garnet', 'Moonstone', 'Bloodstone', 'Storm Opal', 'Dusk Sapphire', 'Sun Topaz', 'Void Onyx', 'Star Diamond', 'Aether Pearl', 'Heartstone'],
    ess:   ['Faint', 'Dim', 'Glimmering', 'Bright', 'Radiant', 'Storm', 'Dusk', 'Sun', 'Void', 'Star', 'Aether', 'Heart'],
    skinNode: ['Hare Meadow', 'Boar Thicket', 'Elk Run', 'Bear Hollow', 'Drake Fen', 'Storm Crags', 'Dusk Moor', 'Sunscale Dunes', 'Void Rift', 'Starfall Plain', 'Aether Heights', 'Wyrm Graveyard']
  };
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  var TIERS = TIER_LVLS.map(function (lvl, i) {
    return { t: i + 1, lvl: lvl, ore: N.ore[i], wood: N.wood[i], herb: N.herb[i], fibre: N.fibre[i], fish: N.fish[i],
      lea: N.lea[i], gem: N.gem[i], ess: N.ess[i], roman: ROMAN[i] };
  });
  var NT = TIERS.length;
  function tierFor(lvl) { var t = 1; for (var i = 0; i < NT; i++) if (lvl >= TIERS[i].lvl) t = i + 1; return t; }

  // ---- Gear curves by item level ----------------------------------------------------
  // Item level (ilvl, 1-100) sets the numbers; the tier (material) sets the name and the level needed to wear it.
  // To ilvl 20 the values are the core slice's per-tier numbers (at ilvl 1, 5, 10, 15, 20), interpolated; above,
  // each grows with what it answers (weapons with foe health, armour with foe level, health with hero health), so a
  // hero in gear of its level fights about as long at 90 as at 20.
  var GEAR = {
    lowLvls: [1, 5, 10, 15, 20],
    wDps:   [1.84, 5.06, 9.66, 15.53, 23],
    wSpread: 0.2,
    armour: [24, 70, 150, 255, 380],
    // share of the armour on each slot (the shield's share is on top: wardens wear more)
    armShare: { head: 0.18, chest: 0.32, legs: 0.24, hands: 0.13, feet: 0.13, offhand: 0.30, relic: 0.15 },
    shieldBlock: 0.15,
    censerMana: [10, 18, 28, 40, 54],
    censerPow:  [0.8, 2, 3.6, 5.6, 8],
    quiverAcc:  0.02,
    quiverPow:  [0.8, 2, 3.6, 5.6, 8],
    ringPow: 0.5, ringHp: 0.5, neckPow: 0.8, neckHp: 0.8,   // x censer power / x the hp affix scale
    dirkShare:  1.0,
    value: [6, 20, 55, 120, 240],
    wDpsHi: 21          // above ilvl 20: weapon dps ~ foe health / wDpsHi - hero power / powerDivisor
  };
  function lerpLow(arr, L) {
    var X = GEAR.lowLvls;
    if (L <= X[0]) return arr[0];
    for (var i = 1; i < X.length; i++) if (L <= X[i]) return arr[i - 1] + (arr[i] - arr[i - 1]) * (L - X[i - 1]) / (X[i] - X[i - 1]);
    return arr[arr.length - 1];
  }
  function foeHpAt(L) { return CONST.foeHpBase + CONST.foeHpLin * L + CONST.foeHpSq * L * L; }
  function powAt(L) { return CONST.heroPowBase + CONST.heroPowPerLvl * L; }
  function wGrow(L) { return foeHpAt(L) / GEAR.wDpsHi - powAt(L) / CONST.powerDivisor; }
  function offenceAt(L) { return gearAt('wDps', L) + powAt(L) / CONST.powerDivisor; }
  // gearAt(key, ilvl): wDps | armour | censerMana | censerPow | quiverPow | value
  function gearAt(key, L) {
    if (L <= 20) return lerpLow(GEAR[key], L);
    var top = GEAR[key][4];
    switch (key) {
      case 'wDps': return top * wGrow(L) / wGrow(20);
      case 'armour': return top * (CONST.armK + CONST.armPerLvl * L) / (CONST.armK + CONST.armPerLvl * 20);
      case 'censerMana': return top * (CONST.manaBase + CONST.manaPerLvl * L) / (CONST.manaBase + CONST.manaPerLvl * 20);
      case 'value': return top * (2 + 1.5 * L) / 32;
      default: return top * offenceAt(L) / offenceAt(20);   // censerPow, quiverPow
    }
  }

  var RARITIES = [
    { id: 0, name: 'Common',   mult: 1.00, affixes: 0, value: 1.0 },
    { id: 1, name: 'Fine',     mult: 1.15, affixes: 0, value: 1.6 },
    { id: 2, name: 'Superior', mult: 1.35, affixes: 1, value: 2.6 },
    { id: 3, name: 'Heroic',   mult: 1.60, affixes: 2, value: 4.5 },
    { id: 4, name: 'Mythic',   mult: 2.00, affixes: 3, value: 8.0 }
  ];
  // drop rarity weights (normal foe, elite, rare beast)
  var RARITY_WEIGHTS = { normal: [60, 28, 9, 2.5, 0.5], elite: [0, 40, 40, 16, 4], rare: [0, 0, 55, 35, 10] };
  // salvage: refined material of the item's tier, and essences, per rarity
  var SALVAGE_BARS = [1, 1, 2, 3, 4];
  var SALVAGE_ESS = [0, 1, 2, 3, 5];

  // Affixes: value range at ilvl L = [lo, hi] * scale(L). scale: the core slice's values at ilvl 1/5/10/15/20,
  // then grows like: power with the hero's offence, hp with hero health, armour with armour; the rest +0.03 by 100.
  var AFFIXES = {
    power:    { name: 'Power',    lo: 0.6, hi: 1.0, scale: [1.2, 2.5, 4.2, 6.2, 8.5], grow: 'offence' },
    hp:       { name: 'Health',   lo: 0.6, hi: 1.0, scale: [8, 18, 32, 50, 72], grow: 'hp' },
    armour:   { name: 'Armour',   lo: 0.6, hi: 1.0, scale: [5, 14, 30, 50, 75], grow: 'armour' },
    crit:     { name: 'Crit',     lo: 0.6, hi: 1.0, scale: [0.03, 0.035, 0.04, 0.045, 0.05], grow: 'flat' },
    haste:    { name: 'Haste',    lo: 0.6, hi: 1.0, scale: [0.03, 0.035, 0.04, 0.045, 0.05], grow: 'flat' },
    accuracy: { name: 'Accuracy', lo: 0.6, hi: 1.0, scale: [0.02, 0.025, 0.03, 0.035, 0.04], grow: 'flat' },
    evasion:  { name: 'Evasion',  lo: 0.6, hi: 1.0, scale: [0.02, 0.025, 0.03, 0.035, 0.04], grow: 'flat' },
    block:    { name: 'Block',    lo: 0.6, hi: 1.0, scale: [0.03, 0.035, 0.04, 0.045, 0.05], grow: 'flat' }
  };
  var AFFIX_IDS = ['power', 'hp', 'armour', 'crit', 'haste', 'accuracy', 'evasion', 'block'];
  function affixScale(id, L) {
    var A = AFFIXES[id];
    if (L <= 20) return lerpLow(A.scale, L);
    var top = A.scale[4];
    if (A.grow === 'offence') return top * offenceAt(L) / offenceAt(20);
    if (A.grow === 'hp') return top * (CONST.heroHpBase + CONST.heroHpPerLvl * L) / (CONST.heroHpBase + CONST.heroHpPerLvl * 20);
    if (A.grow === 'armour') return top * gearAt('armour', L) / GEAR.armour[4];
    return top + 0.03 * (L - 20) / 80;
  }

  // ---- Item bases ---------------------------------------------------------------
  // slot: gear slot kind ('ring' fits ring1 or ring2). cls: the main class (UI label); classes: all who may use it.
  // fam: armour family (metal = plate/mail, hide = leather, cloth) matching the DC3D hero gear's fam.
  // mat: which tier name goes in the % (ore, wood, lea, fibre, gem). trade: who makes it; ins: inputs per tier.
  var SLOTS = ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet', 'ring1', 'ring2', 'neck'];
  var BASES = {
    sword:    { slot: 'weapon',  cls: 'warden',  interval: 2.4, fmt: '% Sword',        mat: 'ore',  trade: 'smithing',     ins: { bar: 3 } },
    dagger:   { slot: 'weapon',  cls: 'purse',   interval: 1.7, fmt: '% Dagger',       mat: 'ore',  trade: 'smithing',     ins: { bar: 2 } },
    staff:    { slot: 'weapon',  cls: 'pyro',    interval: 2.8, fmt: '%-shod Staff',   mat: 'ore',  trade: 'woodworking',  ins: { plank: 2, bar: 1 } },
    bow:      { slot: 'weapon',  cls: 'stalker', interval: 2.6, fmt: '% Bow',          mat: 'wood', trade: 'woodworking',  ins: { plank: 3 } },
    mace:     { slot: 'weapon',  cls: 'lantern', interval: 2.4, fmt: '% Mace',         mat: 'ore',  trade: 'smithing',     ins: { bar: 2, plank: 1 } },
    hammer:   { slot: 'weapon',  cls: 'vow',     interval: 2.6, fmt: '% Warhammer',    mat: 'ore',  trade: 'smithing',     ins: { bar: 3, plank: 1 } },
    greataxe: { slot: 'weapon',  cls: 'reaver',  interval: 3.2, fmt: '% Greataxe',     mat: 'ore',  trade: 'smithing',     ins: { bar: 4, plank: 2 }, twoHand: true },
    wand:     { slot: 'weapon',  cls: 'hex',     interval: 2.0, fmt: '% Wand',         mat: 'wood', trade: 'woodworking',  ins: { plank: 2 } },
    shield:   { slot: 'offhand', cls: 'warden', classes: ['warden', 'vow'], fmt: '% Shield', mat: 'ore', trade: 'woodworking', ins: { plank: 2, bar: 1 } },
    dirk:     { slot: 'offhand', cls: 'purse',   fmt: '% Off-hand Dirk', mat: 'ore',  trade: 'smithing',       ins: { bar: 1 } },
    censer:   { slot: 'offhand', cls: 'pyro',    fmt: '% Censer',        mat: 'ore',  trade: 'smithing',       ins: { bar: 2 } },
    quiver:   { slot: 'offhand', cls: 'stalker', fmt: '% Leather Quiver', mat: 'lea', trade: 'leatherworking', ins: { leather: 2 } },
    relic:    { slot: 'offhand', cls: 'lantern', fmt: '% Holy Relic',    mat: 'ore',  trade: 'smithing',       ins: { bar: 2 } },
    grimoire: { slot: 'offhand', cls: 'hex',     fmt: '% Grimoire',      mat: 'fibre', trade: 'tailoring',     ins: { cloth: 2, leather: 1 } },
    // plate (Smithing)
    helm:     { slot: 'head',  fam: 'metal', fmt: '% Helm',       mat: 'ore', trade: 'smithing', ins: { bar: 2 } },
    hauberk:  { slot: 'chest', fam: 'metal', fmt: '% Hauberk',    mat: 'ore', trade: 'smithing', ins: { bar: 4 } },
    greaves:  { slot: 'legs',  fam: 'metal', fmt: '% Greaves',    mat: 'ore', trade: 'smithing', ins: { bar: 3 } },
    gloves:   { slot: 'hands', fam: 'metal', fmt: '% Gauntlets',  mat: 'ore', trade: 'smithing', ins: { bar: 1 } },
    boots:    { slot: 'feet',  fam: 'metal', fmt: '% Boots',      mat: 'ore', trade: 'smithing', ins: { bar: 1 } },
    // leather (Leatherworking)
    hood:     { slot: 'head',  fam: 'hide', fmt: '% Leather Hood',     mat: 'lea', trade: 'leatherworking', ins: { leather: 2 } },
    jerkin:   { slot: 'chest', fam: 'hide', fmt: '% Leather Jerkin',   mat: 'lea', trade: 'leatherworking', ins: { leather: 4 } },
    breeches: { slot: 'legs',  fam: 'hide', fmt: '% Leather Breeches', mat: 'lea', trade: 'leatherworking', ins: { leather: 3 } },
    bracers:  { slot: 'hands', fam: 'hide', fmt: '% Leather Bracers',  mat: 'lea', trade: 'leatherworking', ins: { leather: 1 } },
    treads:   { slot: 'feet',  fam: 'hide', fmt: '% Leather Treads',   mat: 'lea', trade: 'leatherworking', ins: { leather: 1 } },
    // cloth (Tailoring)
    cowl:     { slot: 'head',  fam: 'cloth', fmt: '% Cowl',     mat: 'fibre', trade: 'tailoring', ins: { cloth: 2 } },
    robe:     { slot: 'chest', fam: 'cloth', fmt: '% Robe',     mat: 'fibre', trade: 'tailoring', ins: { cloth: 4 } },
    trousers: { slot: 'legs',  fam: 'cloth', fmt: '% Trousers', mat: 'fibre', trade: 'tailoring', ins: { cloth: 3 } },
    wraps:    { slot: 'hands', fam: 'cloth', fmt: '% Wraps',    mat: 'fibre', trade: 'tailoring', ins: { cloth: 1 } },
    slippers: { slot: 'feet',  fam: 'cloth', fmt: '% Slippers', mat: 'fibre', trade: 'tailoring', ins: { cloth: 1 } },
    // jewellery (Jewelcrafting)
    ring:     { slot: 'ring', fmt: '% Ring',   mat: 'gem', trade: 'jewelcrafting', ins: { bar: 1, gem: 1 } },
    amulet:   { slot: 'neck', fmt: '% Amulet', mat: 'gem', trade: 'jewelcrafting', ins: { bar: 2, gem: 2, good: 1 } }
  };
  // the armour bases of each family by slot; the old SLOT_BASES (plate) kept for v1 readers
  var FAMILIES = {
    metal: { id: 'metal', name: 'Plate', trade: 'smithing', bases: { head: 'helm', chest: 'hauberk', legs: 'greaves', hands: 'gloves', feet: 'boots' } },
    hide:  { id: 'hide', name: 'Leather', trade: 'leatherworking', bases: { head: 'hood', chest: 'jerkin', legs: 'breeches', hands: 'bracers', feet: 'treads' } },
    cloth: { id: 'cloth', name: 'Cloth', trade: 'tailoring', bases: { head: 'cowl', chest: 'robe', legs: 'trousers', hands: 'wraps', feet: 'slippers' } }
  };
  var FAMILY_IDS = ['metal', 'hide', 'cloth'];
  var SLOT_BASES = FAMILIES.metal.bases;
  var ARMOUR_SLOTS = ['head', 'chest', 'legs', 'hands', 'feet'];

  // ---- Classes ------------------------------------------------------------------
  // Each class is one hero of one people (people: PEOPLES key; its body, names and faction follow from it).
  // pow: class power multiplier; dmg: class multiplier on all the hero's damage (tuning knobs that even out kills per
  // hour across the kits). fam: armour family worn best. look: DC3D.CLASSES key.
  var CLASSES = {
    warden:  { id: 'warden', name: 'Shieldwarden', look: 'Fighter', weapon: 'sword', offhand: 'shield', fam: 'metal', hp: 1.20, pow: 1, dmg: 1.41, people: 'human',
      role: 'Sword and shield', line: 'Stands in front and takes the blows.',
      perks: ['+25% health, +4% power, takes 12% less damage', 'Every 4th swing is a Shield Slam: x1.8 damage, staggers the foe', 'Can raise a shield to block', 'Haggler: the market takes no fee from you'] },
    purse:   { id: 'purse', name: 'Cutpurse', look: 'Rogue', weapon: 'dagger', offhand: 'dirk', fam: 'hide', hp: 1.00, pow: 1, dmg: 1.00, people: 'halfling',
      role: 'Twin daggers', line: 'Quick blades, lucky strikes, open veins.',
      perks: ['+15% critical chance', 'Twin Knives: the off-hand dirk strikes on its own rhythm for 40%', 'The first strike of every fight crits; every 3rd hit bleeds', 'Well Fed: food and potions heal 25% more', 'Hearth Cook: burns food half as often'] },
    pyro:    { id: 'pyro', name: 'Pyromancer', look: 'Wizard', weapon: 'staff', offhand: 'censer', fam: 'cloth', hp: 0.90, pow: 1, dmg: 1.045, caster: true, people: 'gnome',
      role: 'Staff and censer', line: 'Fire that grows hotter the longer a fight lasts.',
      perks: ['Casts fire for 8 mana; Kindling adds +6% fire a cast (up to 5)', 'Every 5th cast is Cinderfall: x2.4 damage', 'Mana Veil: above half mana, 20% of each hit comes off mana', 'Clever Strikes: critical hits deal x1.8 instead of x1.6', 'Tinker: crafting is 8% faster', '-10% health'] },
    stalker: { id: 'stalker', name: 'Stalker', look: 'Ranger', weapon: 'bow', offhand: 'quiver', fam: 'hide', hp: 1.00, pow: 1, dmg: 0.69, pet: true, people: 'woodelf',
      role: 'Bow, quiver and beast', line: 'Shoots first, shoots often, and never hunts alone.',
      perks: ['+10% haste, +11% evasion', 'Two free shots while the foe closes in', 'Every 4th shot is an Aimed Shot: x2 damage, never misses', 'A companion beast fights at your side on its own rhythm', 'Herb Lore: 8% chance of a second herb or fibre'] },
    lantern: { id: 'lantern', name: 'Lanternbearer', look: 'Cleric', weapon: 'mace', offhand: 'relic', fam: 'metal', hp: 1.15, pow: 1, dmg: 1.29, caster: true, people: 'dragonborn',
      role: 'Mace and holy relic', line: 'Carries a light into the dark, and mends what the dark breaks.',
      perks: ['+15% health, takes 8% less damage', 'Mending Light: below half health, a quarter of the mana heals 20% of health (8 s apart)', 'Every 3rd swing is a Smite: x1.6, never misses', 'Dragon Breath: the first strike of each fight is followed by a gout of flame for 30% of a strike (never misses)', 'Forgeheart: 8% chance smithing and jewelcrafting keep their materials'] },
    vow:     { id: 'vow', name: 'Vowblade', look: 'Paladin', weapon: 'hammer', offhand: 'shield', fam: 'metal', hp: 1.10, pow: 1, dmg: 1.36, people: 'dwarf',
      role: 'Warhammer and shield', line: 'Sworn to finish every fight it starts.',
      perks: ['Vow of Mercy: heals 8% of the damage it deals', 'Aegis: once a fight, below 40% health, a ward soaks 25% of health', 'Every 5th swing is a Judgement: x2.2 damage', 'Can raise a shield to block; +5% block chance even without one', 'Ore Sense: 8% chance of a second ore'] },
    reaver:  { id: 'reaver', name: 'Bloodreaver', look: 'Barbarian', weapon: 'greataxe', offhand: null, fam: 'hide', hp: 1.15, pow: 1, dmg: 1.09, people: 'orc',
      role: 'Greataxe, two hands', line: 'Grows deadlier with every wound.',
      perks: ['+15% health; a two-handed greataxe (no off-hand)', 'Blood Rage: up to +50% damage as health falls', 'Every 3rd swing is a Sundering Blow: x1.5, and the foe\'s armour drops 30% for the fight', 'Last Fury: below 30% health, +15% power', 'Hearty: rests back 40% of health between fights', 'Butcher\'s Eye: 8% chance of a second hide'] },
    hex:     { id: 'hex', name: 'Hexbinder', look: 'Warlock', weapon: 'wand', offhand: 'grimoire', fam: 'cloth', hp: 0.90, pow: 1, dmg: 0.955, caster: true, people: 'tiefling',
      role: 'Wand, grimoire and spirit', line: 'Curses that eat at the foe, and a bound spirit that never tires.',
      perks: ['Casts for 6 mana; each cast lays a Withering Hex: 25% more over 5 s', 'A Bound Spirit strikes on its own 3 s rhythm', 'Soul Siphon: 30% of hex damage heals you', 'Hellblood: +4% damage', 'Brewer: 10% chance of a second potion or elixir', '-10% health'] }
  };
  var CLASS_IDS = ['warden', 'purse', 'pyro', 'stalker', 'lantern', 'vow', 'reaver', 'hex'];
  // the Stalker's companions (state.pet.fam); model: what the scene draws. Each strikes for petShare x a weapon strike at
  // its interval, with its own edge. Taming rare beasts can add more later (state.pet.tamed).
  var PETS = {
    wolf:    { id: 'wolf', name: 'Grey Wolf', interval: 2.0, crit: 0, acc: 0, stagger: 0, model: { roster: 'beast', nm: 'wolf' } },
    hawk:    { id: 'hawk', name: 'Hunting Hawk', interval: 1.5, crit: 0, acc: 0.08, stagger: 0, share: 0.95, model: { src: 'extras', nm: 'hawk' } },
    panther: { id: 'panther', name: 'Panther', interval: 1.8, crit: 0.12, acc: 0, stagger: 0, share: 0.92, model: { src: 'extras', nm: 'panther' } },
    bear:    { id: 'bear', name: 'Cave Bear', interval: 2.8, crit: 0, acc: 0, stagger: 0.4, share: 1.0, model: { src: 'extras', nm: 'cave bear' } }
  };
  var PET_IDS = ['wolf', 'hawk', 'panther', 'bear'];
  var SPIRIT = { name: 'Bound Spirit', model: { src: 'extras', nm: 'imp' } };

  // classes: the faction's four, in the new-game screen's order
  var FACTIONS = {
    hearth: { id: 'hearth', name: 'The Hearthward Compact', line: 'Towns, roads and guild halls: the old peoples who keep the lamps lit.',
      classes: ['warden', 'vow', 'pyro', 'purse'] },
    thorn:  { id: 'thorn', name: 'The Thornmarch Covenant', line: 'Wild-born and fire-blooded, sworn to the borderlands no crown can hold.',
      classes: ['stalker', 'reaver', 'hex', 'lantern'] }
  };
  var FACTION_IDS = ['hearth', 'thorn'];
  // The peoples, internal only (a hero's or rival's people picks its body, its names and its faction; the player picks a
  // class). race: DC3D hero race; cls: the one class of that people (from CLASSES).
  var PEOPLES = {
    human:      { id: 'human', name: 'Human', race: 'Human', faction: 'hearth' },
    dwarf:      { id: 'dwarf', name: 'Dwarf', race: 'Dwarf', faction: 'hearth' },
    gnome:      { id: 'gnome', name: 'Gnome', race: 'Gnome', faction: 'hearth' },
    halfling:   { id: 'halfling', name: 'Halfling', race: 'Halfling', faction: 'hearth' },
    orc:        { id: 'orc', name: 'Half-Orc', race: 'Half-Orc', faction: 'thorn' },
    woodelf:    { id: 'woodelf', name: 'Wood Elf', race: 'Wood Elf', faction: 'thorn' },
    tiefling:   { id: 'tiefling', name: 'Tiefling', race: 'Tiefling', faction: 'thorn' },
    dragonborn: { id: 'dragonborn', name: 'Dragonborn', race: 'Dragonborn', faction: 'thorn' }
  };
  for (var pc in CLASSES) PEOPLES[CLASSES[pc].people].cls = pc;
  var PEOPLE_IDS = ['human', 'dwarf', 'gnome', 'halfling', 'orc', 'woodelf', 'tiefling', 'dragonborn'];

  // ---- Trades ---------------------------------------------------------------------
  var TRADES = {
    mining:         { id: 'mining', name: 'Mining', kind: 'gather', tool: 'pick', group: 'gathering', text: 'Break ore (and now and then a gem) from the veins.' },
    woodcutting:    { id: 'woodcutting', name: 'Woodcutting', kind: 'gather', tool: 'axe', group: 'gathering', text: 'Fell trees for logs; woodworkers plane them into planks.' },
    herbalism:      { id: 'herbalism', name: 'Herbalism', kind: 'gather', tool: 'sickle', group: 'gathering', text: 'Pick herbs for potions and dishes, and fibre plants for cloth.' },
    fishing:        { id: 'fishing', name: 'Fishing', kind: 'gather', tool: 'harpoon', group: 'gathering', text: 'Cast a line in the pools for fish for the cook.' },
    skinning:       { id: 'skinning', name: 'Skinning', kind: 'gather', tool: 'knife', group: 'gathering', text: 'Hunt the wild grounds for hides; leatherworkers tan them.' },
    smithing:       { id: 'smithing', name: 'Smithing', kind: 'craft', group: 'crafting', text: 'Smelt ore into bars; forge blades, maces, plate and tools.' },
    woodworking:    { id: 'woodworking', name: 'Woodworking', kind: 'craft', group: 'crafting', text: 'Plane logs into planks; make bows, staves, wands, shields and fishing rods.' },
    leatherworking: { id: 'leatherworking', name: 'Leatherworking', kind: 'craft', group: 'crafting', text: 'Tan hides into leather; stitch leather armour and quivers.' },
    tailoring:      { id: 'tailoring', name: 'Tailoring', kind: 'craft', group: 'crafting', text: 'Weave fibre into cloth; sew robes and grimoires.' },
    alchemy:        { id: 'alchemy', name: 'Alchemy', kind: 'craft', group: 'crafting', text: 'Brew healing draughts for fights and elixirs that last an hour.' },
    cooking:        { id: 'cooking', name: 'Cooking', kind: 'craft', group: 'crafting', text: 'Grill fish, and bake herbed dishes that heal more.' },
    enchanting:     { id: 'enchanting', name: 'Enchanting', kind: 'craft', group: 'crafting', text: 'Bind essences into a gear slot for a lasting small edge. Essences come from the foes you slay, and from salvaged gear.' },
    jewelcrafting:  { id: 'jewelcrafting', name: 'Jewelcrafting', kind: 'craft', group: 'crafting', text: 'Set gems in rings and amulets.' }
  };
  // who teaches a trade for coins (rules.js lesson)
  var MASTERS = { mining: 'Pit Foreman', woodcutting: 'Head Feller', herbalism: 'Hedge Gatherer', fishing: 'Old Angler', skinning: 'Master Trapper', smithing: 'Forge Master',
    woodworking: 'Master Joiner', leatherworking: 'Master Tanner', tailoring: 'Master Cutter', alchemy: 'Still Keeper', cooking: 'Head Cook', enchanting: 'Rune Binder', jewelcrafting: 'Gem Setter' };
  var TRADE_IDS = ['mining', 'woodcutting', 'herbalism', 'fishing', 'skinning',
    'smithing', 'woodworking', 'leatherworking', 'tailoring', 'alchemy', 'cooking', 'enchanting', 'jewelcrafting'];
  var TOOLS = {
    pick:    { id: 'pick', name: 'Pickaxe', trade: 'mining', maker: 'smithing', mat: 'ore' },
    axe:     { id: 'axe', name: 'Felling Axe', trade: 'woodcutting', maker: 'smithing', mat: 'ore' },
    sickle:  { id: 'sickle', name: 'Sickle', trade: 'herbalism', maker: 'smithing', mat: 'ore' },
    // (the fishing rod keeps the id 'harpoon' of the first versions: saves, state.tools, recipe ids harpoon1..12, icon keys)
    harpoon: { id: 'harpoon', name: 'Fishing Rod', trade: 'fishing', maker: 'woodworking', mat: 'wood' },
    knife:   { id: 'knife', name: 'Skinning Knife', trade: 'skinning', maker: 'smithing', mat: 'ore' }
  };
  var TOOL_IDS = ['pick', 'axe', 'sickle', 'harpoon', 'knife'];

  // ---- Materials --------------------------------------------------------------------
  // Bag keys (t = 1..12): ore, bar, log, plank, herb, fibre, cloth, fish, skin, leather, gem, ess, food, dish, pot,
  // might/guard/swift (elixirs); burnt; zone goods by id.
  var MATS = {};
  var FOODS = {};
  var POTIONS = {};
  var ELIXIRS = {};
  var FOOD_HEAL = [40, 90, 160, 250, 360];
  function foodHeal(i) {   // tiers past the core slice: ~ hero health five levels past the tier
    if (i < 5) return FOOD_HEAL[i];
    var L = TIERS[i].lvl + 5;
    return Math.round(360 * (CONST.heroHpBase + CONST.heroHpPerLvl * L) / (CONST.heroHpBase + CONST.heroHpPerLvl * 25) / 5) * 5;
  }
  // elixir kinds: stat bonus at tier 1, +4% of it per tier above
  var ELIXIR_KINDS = {
    might: { id: 'might', name: 'Might Elixir', stat: 'dmg', v: 0.08, text: 'more damage' },
    guard: { id: 'guard', name: 'Bulwark Elixir', stat: 'armour', v: 0.15, text: 'more armour' },
    swift: { id: 'swift', name: 'Quicksilver Elixir', stat: 'haste', v: 0.06, text: 'haste' }
  };
  var ELIXIR_IDS = ['might', 'guard', 'swift'];
  function mv(i, a, b) { return a + b * i * i + Math.round(a * i); }
  TIERS.forEach(function (T, i) {
    var t = i + 1, v = function (a, b) { return mv(i, a, b); };
    MATS['ore' + t]     = { name: T.ore + ' Ore', tier: t, value: v(1, 2), kind: 'ore' };
    MATS['bar' + t]     = { name: T.ore + ' Bar', tier: t, value: v(3, 5), kind: 'bar' };
    MATS['log' + t]     = { name: T.wood + ' Log', tier: t, value: v(1, 2), kind: 'log' };
    MATS['plank' + t]   = { name: T.wood + ' Plank', tier: t, value: v(3, 5), kind: 'plank' };
    MATS['herb' + t]    = { name: T.herb, tier: t, value: v(1, 2), kind: 'herb' };
    MATS['fibre' + t]   = { name: T.fibre, tier: t, value: v(1, 2), kind: 'fibre' };
    MATS['cloth' + t]   = { name: T.fibre + ' Cloth', tier: t, value: v(3, 5), kind: 'cloth' };
    MATS['fish' + t]    = { name: 'Raw ' + T.fish, tier: t, value: v(1, 2), kind: 'fish' };
    MATS['skin' + t]    = { name: T.lea + ' Hide', tier: t, value: v(1, 2), kind: 'skin' };
    MATS['leather' + t] = { name: T.lea + ' Leather', tier: t, value: v(3, 5), kind: 'leather' };
    MATS['gem' + t]     = { name: T.gem, tier: t, value: v(3, 4.5), kind: 'gem' };
    MATS['ess' + t]     = { name: T.ess + ' Essence', tier: t, value: v(1, 1.2), kind: 'essence' };
    MATS['food' + t]    = { name: 'Grilled ' + T.fish, tier: t, value: v(2, 3), food: true, kind: 'food' };
    MATS['dish' + t]    = { name: T.herb + ' ' + T.fish + ' Bake', tier: t, value: v(4, 5), food: true, kind: 'food' };
    MATS['pot' + t]     = { name: 'Healing Draught ' + T.roman, tier: t, value: v(4, 5), potion: true, kind: 'potion' };
    FOODS['food' + t] = { heal: foodHeal(i), tier: t };
    FOODS['dish' + t] = { heal: Math.round(foodHeal(i) * 1.5), tier: t };
    POTIONS['pot' + t] = { heal: Math.round(foodHeal(i) * 0.8), tier: t };
    ELIXIR_IDS.forEach(function (k) {
      var K = ELIXIR_KINDS[k];
      MATS[k + t] = { name: K.name + ' ' + T.roman, tier: t, value: v(6, 6), elixir: true, kind: 'elixir' };
      ELIXIRS[k + t] = { kind: k, stat: K.stat, tier: t, v: Math.round(K.v * (1 + 0.04 * i) * 1000) / 1000, dur: CONST.elixirTime };
    });
  });
  MATS.burnt = { name: 'Burnt Fish', tier: 0, value: 0, kind: 'junk' };
  // v3: tempering past rank 10 needs Wyrdstone Shards (foes of zones from level 60); house rooms from level 3 need
  // Mason's Marks (quest rewards only)
  MATS.wyrd = { name: 'Wyrdstone Shard', tier: 0, value: 250, kind: 'goods', special: 'temper',
    text: 'A splinter of stone that remembers being a star. Foes past level 60 carry them now and then; tempering past rank 10 needs them.' };
  MATS.mark = { name: 'Mason\'s Mark', tier: 0, value: 0, kind: 'goods', special: 'house',
    text: 'A builder\'s token, struck for those who help a region. House rooms past level 2 need them.' };

  // zone goods: dropped by the zone's foes and used by trades (amulets, elixirs, enchants of the band's tiers)
  var GOODS = {
    hide:        { name: 'Rough Hide', value: 2 },          fang:       { name: 'Fang', value: 3 },
    trinket:     { name: 'Tarnished Trinket', value: 8 },   tallow:     { name: 'Cave Tallow', value: 6 },
    resin:       { name: 'Bog Resin', value: 16 },          scale:      { name: 'Mire Scale', value: 20 },
    gravesilver: { name: 'Grave Silver', value: 34 },       bonedust:   { name: 'Bone Dust', value: 28 },
    pearl:       { name: 'Saltwater Pearl', value: 44 },    kelp:       { name: 'Brinekelp', value: 36 },  tar: { name: 'Wreck Tar', value: 32 },
    cog:         { name: 'Rusted Cog', value: 40 },         geode:      { name: 'Hollow Geode', value: 48 },
    sunglass:    { name: 'Sunglass Shard', value: 66 },     venom:      { name: 'Scorpion Venom', value: 62 },
    seal:        { name: 'Broken Seal', value: 60 },        gilt:       { name: 'Gilt Thread', value: 64 }, warsteel: { name: 'Notched Warsteel', value: 70 },
    rimecore:    { name: 'Rime Core', value: 84 },          tusk:       { name: 'Yeti Tusk', value: 80 },
    idol:        { name: 'Sea-Glass Idol', value: 86 },     ink:        { name: 'Deep Ink', value: 82 },
    amber:       { name: 'Thorn Amber', value: 98 },        spore:      { name: 'Glowspore', value: 94 },
    scarab:      { name: 'Gold Scarab', value: 104 },       linen:      { name: 'Grave Linen', value: 96 },
    wyvernscale: { name: 'Wyvern Scale', value: 112 },      stormquill: { name: 'Storm Quill', value: 108 },
    runestone:   { name: 'Rune Fragment', value: 116 },     quicksilver: { name: 'Quicksilver Bead', value: 110 },
    ambergris:   { name: 'Grey Amber', value: 128 },        stormpearl: { name: 'Storm Pearl', value: 132 },
    brimstone:   { name: 'Brimstone', value: 124 },         demonhorn:  { name: 'Demon Horn', value: 136 },
    glacierheart: { name: 'Glacier Heart', value: 148 },    rimeglass:  { name: 'Rimeglass', value: 140 },
    voidshard:   { name: 'Void Shard', value: 150 },        soulglass:  { name: 'Soulglass', value: 156 }
  };
  Object.keys(GOODS).forEach(function (k) { MATS[k] = { name: GOODS[k].name, tier: 0, value: GOODS[k].value, goods: true, kind: 'goods' }; });

  // ---- Zones ----------------------------------------------------------------------
  // 18 zones, two per level band (an open land and a delve). foes: weakest first; foe i covers levels
  // lvl .. (next foe's lvl - 1), the last to the zone's max; a spawned foe has the level picked (stats by level).
  // roster/r: DC3D.ROSTERS[roster][r - 1] (or src 'extras': DC3D.EXTRAS by nm). elite: zone max + 1. rares: rare beasts
  // (1 in 200 spawns, title = their name; rewards x rareXp/rareCoins, Superior+ gear, their own trophy).
  // goods: drop materials. quests: questline hook (ids only; quests come later).
  var ZONES = [
    { id: 'bramblewood', name: 'Bramblewood', kind: 'open', tag: 'wilds', roster: 'beast', min: 1, max: 10,
      desc: 'A tangled old wood of wolves, spiders and boar, a day from the last farm.',
      goods: ['hide', 'fang'],
      foes: [
        { lvl: 1, roster: 'beast', r: 1, nm: 'wolf', kit: 'wolf', sizeK: 1 },
        { lvl: 2, roster: 'beast', r: 2, nm: 'giant spider', kit: 'spider', sizeK: 0.95 },
        { lvl: 3, roster: 'beast', r: 3, nm: 'brown bear', kit: 'bear', sizeK: 1.3 },
        { lvl: 5, roster: 'beast', r: 4, nm: 'dire wolf', kit: 'wolf', sizeK: 1 },
        { lvl: 7, roster: 'beast', r: 5, nm: 'giant boar', kit: 'boar', sizeK: 1.75 },
        { lvl: 9, roster: 'beast', r: 8, nm: 'giant elk', kit: 'elk', sizeK: 1.75 }
      ],
      elite: { lvl: 11, roster: 'beast', r: 6, nm: 'owlbear', kit: 'owlbear', sizeK: 1.3 },
      rares: [
        { lvl: 9, src: 'extras', nm: 'panther', kit: 'panther', sizeK: 1, title: 'Mother Ashpelt', id: 'bramblewood_rare1' }
      ] },
    { id: 'delvings', name: 'The Old Delvings', kind: 'delve', tag: 'delve', roster: 'dungeon', min: 1, max: 10,
      desc: 'Torch-lit halls dug by a people long gone, now full of kobolds, gnolls and worse.',
      goods: ['trinket', 'tallow'],
      foes: [
        { lvl: 1, roster: 'dungeon', r: 2, nm: 'kobold', kit: 'kobold', sizeK: 0.95 },
        { lvl: 3, roster: 'dungeon', r: 3, nm: 'goblin', kit: 'goblin', sizeK: 0.95 },
        { lvl: 5, roster: 'dungeon', r: 6, nm: 'gnoll', kit: 'gnoll', sizeK: 1 },
        { lvl: 6, roster: 'dungeon', r: 7, nm: 'hobgoblin', kit: 'hobgoblin', sizeK: 0.95 },
        { lvl: 8, roster: 'dungeon', r: 9, nm: 'bugbear', kit: 'bugbear', sizeK: 1.3 },
        { lvl: 9, roster: 'dungeon', r: 10, nm: 'ogre', kit: 'ogre', sizeK: 1.3 }
      ],
      elite: { lvl: 11, roster: 'dungeon', r: 11, nm: 'wight', kit: 'uwight', sizeK: 1 },
      rares: [
        { lvl: 9, src: 'extras', nm: 'mimic', kit: 'mimic', sizeK: 1, title: 'The Grinning Coffer', id: 'delvings_rare1' }
      ] },
    { id: 'fen', name: 'Sunken Fen', kind: 'open', tag: 'mire', roster: 'swamp', min: 10, max: 20,
      desc: 'Black water over drowned villages; the reeds hide teeth.',
      goods: ['resin', 'scale'],
      foes: [
        { lvl: 10, roster: 'swamp', r: 9, nm: 'giant constrictor snake', kit: 'python', sizeK: 1.75 },
        { lvl: 12, roster: 'swamp', r: 11, nm: 'bog hag', kit: 'hag', sizeK: 1 },
        { lvl: 14, roster: 'swamp', r: 12, nm: 'shambling mound', kit: 'mound', sizeK: 1 },
        { lvl: 16, roster: 'swamp', r: 14, nm: 'giant crocodile', kit: 'croc', sizeK: 1.75 },
        { lvl: 18, roster: 'swamp', r: 15, nm: 'vine horror', kit: 'vinehorror', sizeK: 1.3 }
      ],
      elite: { lvl: 21, roster: 'swamp', r: 16, nm: 'hydra', kit: 'hydra', sizeK: 2.7 },
      rares: [
        { lvl: 19, src: 'extras', nm: 'sacred crocodile', kit: 'croc', sizeK: 2.1, title: 'Greatjaw', id: 'fen_rare1' },
        { lvl: 19, roster: 'swamp', r: 19, nm: 'the rot king', kit: 'uzombie', sizeK: 1, title: 'The Rot King', id: 'fen_rare2' }
      ] },
    { id: 'barrows', name: 'Barrow Downs', kind: 'delve', tag: 'barrows', roster: 'undead', min: 10, max: 20,
      desc: 'Grey mounds of kings who will not stay buried.',
      goods: ['gravesilver', 'bonedust'],
      foes: [
        { lvl: 10, roster: 'undead', r: 9, nm: 'wight', kit: 'uwight', sizeK: 1 },
        { lvl: 12, roster: 'undead', r: 10, nm: 'barrow wraith', kit: null, sizeK: 1 },
        { lvl: 14, roster: 'undead', r: 11, nm: 'mummy', kit: 'mummy', sizeK: 1 },
        { lvl: 16, roster: 'undead', r: 12, nm: 'revenant', kit: 'uwight', sizeK: 1 },
        { lvl: 18, roster: 'undead', r: 13, nm: 'death knight', kit: 'deathknight', sizeK: 1 }
      ],
      elite: { lvl: 21, src: 'extras', nm: 'royal mummy', kit: 'mummy', sizeK: 1 },
      rares: [
        { lvl: 19, roster: 'undead', r: 14, nm: 'banshee', kit: null, sizeK: 1, title: 'The Weeping Lady', id: 'barrows_rare1' }
      ] },
    { id: 'saltmarrow', name: 'Saltmarrow Coast', kind: 'open', tag: 'coast', roster: 'sea', min: 20, max: 35,
      desc: 'Wreck-strewn shingle where crabs, raiders and pirates pick over the tide.',
      goods: ['pearl', 'kelp', 'tar'],
      foes: [
        { lvl: 20, roster: 'sea', r: 1, nm: 'giant crab', kit: 'crab', sizeK: 1.7 },
        { lvl: 23, src: 'extras', nm: 'pirate cutthroat', kit: 'pirate', sizeK: 1 },
        { lvl: 26, roster: 'sea', r: 3, nm: 'merfolk raider', kit: 'sahuagin', sizeK: 1 },
        { lvl: 29, src: 'extras', nm: 'pirate gunner', kit: 'pirate', sizeK: 1 },
        { lvl: 32, roster: 'sea', r: 7, nm: 'giant octopus', kit: 'octopus', sizeK: 1.75 }
      ],
      elite: { lvl: 36, src: 'extras', nm: 'pirate captain', kit: 'piratecaptain', sizeK: 1 },
      rares: [
        { lvl: 34, roster: 'sea', r: 11, nm: 'hunter shark', kit: 'shark', sizeK: 1, title: 'Brinefang', id: 'saltmarrow_rare1' }
      ] },
    { id: 'rustgut', name: 'Rustgut Delve', kind: 'delve', tag: 'mine', roster: 'construct', min: 20, max: 35,
      desc: 'An abandoned mine where grey dwarves still work the seams, and things eat the iron.',
      goods: ['cog', 'geode'],
      foes: [
        { lvl: 20, roster: 'construct', r: 2, nm: 'kobold miner', kit: 'kobold', sizeK: 0.95 },
        { lvl: 23, roster: 'construct', r: 4, nm: 'duergar scout', kit: 'duergar', sizeK: 1 },
        { lvl: 26, roster: 'construct', r: 5, nm: 'rust monster', kit: null, sizeK: 1 },
        { lvl: 29, roster: 'construct', r: 7, nm: 'duergar warrior', kit: 'duergar', sizeK: 1 },
        { lvl: 32, roster: 'construct', r: 9, nm: 'cave troll', kit: 'troll', sizeK: 1.3 }
      ],
      elite: { lvl: 36, roster: 'construct', r: 10, nm: 'duergar warlord', kit: 'duergar', sizeK: 1 },
      rares: [
        { lvl: 34, src: 'extras', nm: 'giant mole', kit: 'mole', sizeK: 1.75, title: 'The Deepdigger', id: 'rustgut_rare1' }
      ] },
    { id: 'ashdune', name: 'Ashdune Waste', kind: 'open', tag: 'desert', roster: 'desert', min: 35, max: 50,
      desc: 'Grey dunes over a buried road, crossed by bandits, scorpions and walking sand.',
      goods: ['sunglass', 'venom'],
      foes: [
        { lvl: 35, roster: 'desert', r: 2, nm: 'jackal', kit: 'jackal', sizeK: 1 },
        { lvl: 38, roster: 'desert', r: 4, nm: 'dune bandit', kit: 'bandit', sizeK: 1 },
        { lvl: 41, roster: 'desert', r: 5, nm: 'giant desert scorpion', kit: 'scorpion', sizeK: 1.75 },
        { lvl: 44, roster: 'desert', r: 6, nm: 'sand golem', kit: 'sandgolem', sizeK: 1.3 },
        { lvl: 47, roster: 'desert', r: 8, nm: 'giant hyena pack', kit: 'hyena', sizeK: 1.75 }
      ],
      elite: { lvl: 51, roster: 'desert', r: 11, nm: 'sandworm', kit: 'sandworm', sizeK: 1 },
      rares: [
        { lvl: 49, src: 'extras', nm: 'sphinx', kit: 'lion', sizeK: 1, title: 'The Riddling Sphinx', id: 'ashdune_rare1' }
      ] },
    { id: 'crownkeep', name: 'Hollowcrown Keep', kind: 'delve', tag: 'castle', roster: 'human', min: 35, max: 50,
      desc: 'A border keep whose lord crowned himself; his soldiers still hold the halls.',
      goods: ['seal', 'gilt', 'warsteel'],
      foes: [
        { lvl: 35, roster: 'human', r: 3, nm: 'castle guard', kit: 'soldier', sizeK: 1 },
        { lvl: 38, roster: 'human', r: 5, nm: 'man-at-arms', kit: 'soldier', sizeK: 1 },
        { lvl: 41, roster: 'human', r: 6, nm: 'duelist', kit: 'duelist', sizeK: 1 },
        { lvl: 44, roster: 'human', r: 7, nm: 'guard captain', kit: 'soldier', sizeK: 1 },
        { lvl: 47, roster: 'human', r: 9, nm: 'knight', kit: 'knight', sizeK: 1 }
      ],
      elite: { lvl: 51, roster: 'human', r: 12, nm: 'warlord', kit: 'warlord', sizeK: 1 },
      rares: [
        { lvl: 49, src: 'extras', nm: 'jester', kit: 'jester', sizeK: 1, title: 'The Laughing Fool', id: 'crownkeep_rare1' }
      ] },
    { id: 'rimefang', name: 'Rimefang Steppe', kind: 'open', tag: 'tundra', roster: 'tundra', min: 50, max: 60,
      desc: 'Wind-scoured snowfields where the yeti and the white bear hunt.',
      goods: ['rimecore', 'tusk'],
      foes: [
        { lvl: 50, roster: 'tundra', r: 2, nm: 'winter wolf', kit: 'wolf', sizeK: 1 },
        { lvl: 52, roster: 'tundra', r: 3, nm: 'yeti', kit: 'yeti', sizeK: 1.3 },
        { lvl: 54, roster: 'tundra', r: 5, nm: 'polar bear', kit: 'bear', sizeK: 1.3 },
        { lvl: 56, roster: 'tundra', r: 6, nm: 'frost troll', kit: 'troll', sizeK: 1.3 },
        { lvl: 58, roster: 'tundra', r: 7, nm: 'ice golem', kit: 'icegolem', sizeK: 1.3 }
      ],
      elite: { lvl: 61, roster: 'tundra', r: 10, nm: 'frost giant', kit: 'frostgiant', sizeK: 1.75 },
      rares: [
        { lvl: 59, roster: 'tundra', r: 9, nm: 'remorhaz', kit: 'remorhaz', sizeK: 1, title: 'The Burrowing Furnace', id: 'rimefang_rare1' }
      ] },
    { id: 'drownchapel', name: 'The Drowned Chapel', kind: 'delve', tag: 'cult', roster: 'cultist', min: 50, max: 60,
      desc: 'A sea-flooded chapel where a cult sings to something under the water.',
      goods: ['idol', 'ink'],
      foes: [
        { lvl: 50, roster: 'cultist', r: 4, nm: 'cult zealot', kit: 'cultist', sizeK: 1 },
        { lvl: 52, roster: 'cultist', r: 5, nm: 'deep cultist', kit: 'cultist', sizeK: 1 },
        { lvl: 54, roster: 'cultist', r: 6, nm: 'cult priest', kit: 'cultpriest', sizeK: 1 },
        { lvl: 56, roster: 'cultist', r: 7, nm: 'fanged initiate', kit: 'cultist', sizeK: 1 },
        { lvl: 58, roster: 'cultist', r: 8, nm: 'aberrant thrall', kit: 'thrall', sizeK: 1 }
      ],
      elite: { lvl: 61, roster: 'cultist', r: 12, nm: 'cult high priest', kit: 'cultpriest', sizeK: 1 },
      rares: [
        { lvl: 59, roster: 'cultist', r: 11, nm: 'tentacled horror', kit: 'octopus', sizeK: 1.3, title: 'The Thing Below', id: 'drownchapel_rare1' }
      ] },
    { id: 'thornwild', name: 'Thornwild Deeps', kind: 'open', tag: 'deepwood', roster: 'beast', min: 60, max: 70,
      desc: 'The old forest past the maps, where the trees walk and the shadows blink.',
      goods: ['amber', 'spore'],
      foes: [
        { lvl: 60, roster: 'beast', r: 7, nm: 'dryad', kit: 'dryad', sizeK: 1 },
        { lvl: 62, roster: 'beast', r: 10, nm: 'displacer beast', kit: 'displacer', sizeK: 1 },
        { lvl: 64, roster: 'beast', r: 11, nm: 'forest troll', kit: 'troll', sizeK: 1.3 },
        { lvl: 66, roster: 'beast', r: 12, nm: 'treant', kit: 'treant', sizeK: 1.75 },
        { lvl: 68, roster: 'beast', r: 14, nm: 'giant owl', kit: null, sizeK: 1.75 }
      ],
      elite: { lvl: 71, roster: 'beast', r: 16, nm: 'elder treant', kit: 'treant', sizeK: 1.75 },
      rares: [
        { lvl: 69, roster: 'beast', r: 15, nm: 'alpha displacer beast', kit: 'displacer', sizeK: 1, title: 'Flickerclaw', id: 'thornwild_rare1' }
      ] },
    { id: 'necropolis', name: 'The Sun-Drowned Necropolis', kind: 'delve', tag: 'tomb', roster: 'desert', min: 60, max: 70,
      desc: 'A city of tombs under the sand, still guarded by its servants of clay and bone.',
      goods: ['scarab', 'linen'],
      foes: [
        { lvl: 60, src: 'extras', nm: 'tomb scarab', kit: null, sizeK: 0.6 },
        { lvl: 62, src: 'extras', nm: 'tomb jackal', kit: 'jackal', sizeK: 1 },
        { lvl: 64, src: 'extras', nm: 'asp', kit: 'asp', sizeK: 1 },
        { lvl: 66, src: 'extras', nm: 'ushabti', kit: 'ushabti', sizeK: 1 },
        { lvl: 68, src: 'extras', nm: 'mummy priest', kit: 'mummy', sizeK: 1 }
      ],
      elite: { lvl: 71, src: 'extras', nm: 'anubis warden', kit: 'anubis', sizeK: 1 },
      rares: [
        { lvl: 69, src: 'extras', nm: 'tomb colossus', kit: 'ushabti', sizeK: 2.1, title: 'The Sleeping Colossus', id: 'necropolis_rare1' },
        { lvl: 69, src: 'extras', nm: 'apep', kit: 'apep', sizeK: 1, title: 'The Coiled Dark', id: 'necropolis_rare2' }
      ] },
    { id: 'wyrmspine', name: 'Wyrmspine Heights', kind: 'open', tag: 'peaks', roster: 'dungeon', min: 70, max: 80,
      desc: 'Bare ridges where wyverns nest and giants throw boulders at anything that climbs.',
      goods: ['wyvernscale', 'stormquill'],
      foes: [
        { lvl: 70, roster: 'dungeon', r: 14, nm: 'troll', kit: 'troll', sizeK: 1.3 },
        { lvl: 72, roster: 'dungeon', r: 15, nm: 'manticore', kit: 'manticore', sizeK: 1.3 },
        { lvl: 74, roster: 'dungeon', r: 16, nm: 'wyvern', kit: 'wyvern', sizeK: 1.3 },
        { lvl: 76, roster: 'dungeon', r: 17, nm: 'hill giant', kit: 'hillgiant', sizeK: 1.75 },
        { lvl: 78, src: 'extras', nm: 'moss giant', kit: 'hillgiant', sizeK: 1.75 }
      ],
      elite: { lvl: 81, roster: 'beast', r: 17, nm: 'forest wyrm', kit: 'fwyrm', sizeK: 2.7 },
      rares: [
        { lvl: 79, src: 'extras', nm: 'king black dragon', kit: null, sizeK: 2.7, title: 'The Black Sovereign', id: 'wyrmspine_rare1' }
      ] },
    { id: 'undervault', name: 'The Undervault', kind: 'delve', tag: 'deephalls', roster: 'construct', min: 70, max: 80,
      desc: 'Halls below the mountains, kept by golems that outlived their makers.',
      goods: ['runestone', 'quicksilver'],
      foes: [
        { lvl: 70, roster: 'construct', r: 11, nm: 'umber hulk', kit: 'umberhulk', sizeK: 1 },
        { lvl: 72, roster: 'construct', r: 12, nm: 'animated statue', kit: 'stonegolem', sizeK: 1 },
        { lvl: 74, roster: 'construct', r: 13, nm: 'mine golem', kit: 'stonegolem', sizeK: 1.3 },
        { lvl: 76, roster: 'construct', r: 15, nm: 'iron golem', kit: 'irongolem', sizeK: 1.3 },
        { lvl: 78, roster: 'construct', r: 16, nm: 'xorn', kit: 'xorn', sizeK: 1 }
      ],
      elite: { lvl: 81, roster: 'construct', r: 17, nm: 'stone giant', kit: 'stonegiant', sizeK: 1.75 },
      rares: [
        { lvl: 79, roster: 'construct', r: 18, nm: 'purple worm', kit: 'purpleworm', sizeK: 1.75, title: 'The Gullet', id: 'undervault_rare1' }
      ] },
    { id: 'brinewrack', name: 'Brinewrack Reach', kind: 'open', tag: 'stormsea', roster: 'sea', min: 80, max: 90,
      desc: 'Storm-wrecked reefs far out to sea, where the big things surface.',
      goods: ['ambergris', 'stormpearl'],
      foes: [
        { lvl: 80, roster: 'sea', r: 14, nm: 'giant sea troll', kit: 'troll', sizeK: 1.75 },
        { lvl: 82, roster: 'sea', r: 15, nm: 'plesiosaurus', kit: 'plesio', sizeK: 1 },
        { lvl: 84, roster: 'sea', r: 16, nm: 'giant shark', kit: 'shark', sizeK: 1.75 },
        { lvl: 86, src: 'extras', nm: 'dagannoth', kit: 'dagannoth', sizeK: 1 },
        { lvl: 88, roster: 'sea', r: 18, nm: 'hydra of the tides', kit: 'hydra', sizeK: 2.7 }
      ],
      elite: { lvl: 91, roster: 'sea', r: 20, nm: 'dragon turtle', kit: 'dturtle', sizeK: 2.7 },
      rares: [
        { lvl: 89, roster: 'sea', r: 19, nm: 'the kraken', kit: 'octopus', sizeK: 2.1, title: 'The Kraken of the Reach', id: 'brinewrack_rare1' }
      ] },
    { id: 'cinderthrone', name: 'The Cinder Throne', kind: 'delve', tag: 'hell', roster: 'extras', min: 80, max: 90,
      desc: 'A rift of ash and fire under a dead volcano, ruled by demons.',
      goods: ['brimstone', 'demonhorn'],
      foes: [
        { lvl: 80, src: 'extras', nm: 'imp', kit: 'imp', sizeK: 0.6 },
        { lvl: 82, src: 'extras', nm: 'hellhound', kit: 'wolf', sizeK: 1 },
        { lvl: 84, src: 'extras', nm: 'lesser demon', kit: 'demon', sizeK: 1 },
        { lvl: 86, src: 'extras', nm: 'vrock', kit: 'vrock', sizeK: 1 },
        { lvl: 88, src: 'extras', nm: 'succubus', kit: 'succubus', sizeK: 1 }
      ],
      elite: { lvl: 91, src: 'extras', nm: 'greater demon', kit: 'greaterdemon', sizeK: 1 },
      rares: [
        { lvl: 89, src: 'extras', nm: 'fire giant', kit: 'firegiant', sizeK: 1.75, title: 'The Ashbound Giant', id: 'cinderthrone_rare1' }
      ] },
    { id: 'frostcrown', name: 'The Frostcrown', kind: 'open', tag: 'glacier', roster: 'tundra', min: 90, max: 100,
      desc: 'The roof of the world: ice that never melts, and the giants and wyrms who rule it.',
      goods: ['glacierheart', 'rimeglass'],
      foes: [
        { lvl: 90, roster: 'tundra', r: 15, nm: 'frost giant jarl', kit: 'frostgiant', sizeK: 1.75 },
        { lvl: 92, roster: 'tundra', r: 16, nm: 'remorhaz elder', kit: 'remorhaz', sizeK: 1 },
        { lvl: 94, roster: 'tundra', r: 17, nm: 'the frozen titan', kit: 'icegolem', sizeK: 2.1 },
        { lvl: 96, roster: 'tundra', r: 18, nm: 'frost giant warlord', kit: 'frostgiant', sizeK: 1.75 },
        { lvl: 98, roster: 'tundra', r: 20, nm: 'ancient white dragon', kit: 'dragon', sizeK: 2.7 }
      ],
      elite: { lvl: 101, roster: 'tundra', r: 19, nm: 'the winter wraith', kit: null, sizeK: 1 },
      rares: [
        { lvl: 99, roster: 'tundra', r: 14, nm: 'yeti alpha', kit: 'yeti', sizeK: 1.3, title: 'Whitemane', id: 'frostcrown_rare1' }
      ] },
    { id: 'abyss', name: 'The Abyssal Gate', kind: 'delve', tag: 'abyss', roster: 'cultist', min: 90, max: 100,
      desc: 'Where the drowned god\'s faithful opened a door, and the deep came through.',
      goods: ['voidshard', 'soulglass'],
      foes: [
        { lvl: 90, src: 'extras', nm: 'black demon', kit: 'greaterdemon', sizeK: 1 },
        { lvl: 92, src: 'extras', nm: 'abyssal demon', kit: 'demon', sizeK: 1 },
        { lvl: 94, roster: 'cultist', r: 18, nm: 'avatar of the depths', kit: null, sizeK: 1 },
        { lvl: 96, roster: 'cultist', r: 19, nm: 'high prophet of the abyss', kit: 'cultpriest', sizeK: 1 },
        { lvl: 98, src: 'extras', nm: 'balor', kit: 'balor', sizeK: 2.1 }
      ],
      elite: { lvl: 101, roster: 'cultist', r: 20, nm: 'the drowned god\'s herald', kit: 'octopus', sizeK: 1 },
      rares: [
        { lvl: 99, roster: 'undead', r: 20, nm: 'archlich', kit: null, sizeK: 1, title: 'The Last Archlich', id: 'abyss_rare1' }
      ] }
  ];
  ZONES.forEach(function (Z, zi) {
    Z.tier = tierFor(Z.min);
    Z.band = Math.floor(zi / 2);
    Z.quests = [1, 2, 3, 4].map(function (n) { return Z.id + '_q' + n; });
    Z.foes.forEach(function (f, i) { f.max = i + 1 < Z.foes.length ? Z.foes[i + 1].lvl - 1 : Z.max; f.zone = Z.id; f.i = i; });
    Z.elite.zone = Z.id; Z.elite.boss = true;
    Z.rares.forEach(function (r) { r.zone = Z.id; r.rare = true; });
    Z.goods.forEach(function (g) { GOODS[g].zone = Z.id; MATS[g].zone = Z.id; });
  });
  var BANDS = [[1, 10], [10, 20], [20, 35], [35, 50], [50, 60], [60, 70], [70, 80], [80, 90], [90, 100]];
  // goods of the band whose levels hold tier t (for trade recipes)
  function bandGoods(t) {
    var L = TIERS[t - 1].lvl, b = 0;
    for (var i = 0; i < BANDS.length; i++) if (L >= BANDS[i][0]) b = i;
    return ZONES[2 * b].goods.concat(ZONES[2 * b + 1].goods);
  }

  // collectibles: trophies and mount-like keepsakes, state.collection[id] = {n, t}
  var COLL_NAMES = {
    bramblewood: ['Owlbear Crest', 'Bramble Stag', ['Ashpelt\'s Collar']],
    delvings: ['Wight-King\'s Signet', 'Tunnel Pony', ['Coffer Tongue']],
    fen: ['Hydra Fang Necklace', 'Fen Strider', ['Greatjaw Tooth', 'Rot King\'s Crown']],
    barrows: ['Royal Burial Mask', 'Barrow Hound', ['Weeping Veil']],
    saltmarrow: ['Captain\'s Tricorn', 'Tide Turtle', ['Brinefang Fin']],
    rustgut: ['Warlord\'s Brass Beard-Ring', 'Ore Mule', ['Deepdigger Claw']],
    ashdune: ['Sandworm Tooth', 'Dune Strider', ['Riddle Stone']],
    crownkeep: ['False Crown', 'Barded Warhorse', ['Fool\'s Bell-Cap']],
    rimefang: ['Jarl-Giant\'s Torc', 'Snow Elk', ['Furnace Heart']],
    drownchapel: ['High Priest\'s Censer', 'Pale Seahorse', ['Eye of the Thing Below']],
    thornwild: ['Elder Treant Heartseed', 'Thorn Stag', ['Flickerclaw Pelt']],
    necropolis: ['Warden\'s Jackal Mask', 'Bone Camel', ['Colossus Eye', 'Coil of the Dark']],
    wyrmspine: ['Wyrm Horn', 'Ridge Wyvern', ['Sovereign Scale']],
    undervault: ['Giant\'s Runed Knuckle', 'Clockwork Ram', ['Gullet Tooth']],
    brinewrack: ['Turtle Shell Shard', 'Storm Ray', ['Kraken Beak']],
    cinderthrone: ['Greater Demon Horn', 'Cinder Nightmare', ['Ashbound Brand']],
    frostcrown: ['Winter Crown Shard', 'Frost Wyrmling', ['Whitemane\'s Mane']],
    abyss: ['Herald\'s Drowned Bell', 'Abyssal Ray', ['Archlich Phylactery']]
  };
  var COLLECTIBLES = {};
  ZONES.forEach(function (Z) {
    var nm = COLL_NAMES[Z.id];
    COLLECTIBLES[Z.id + '_trophy'] = { id: Z.id + '_trophy', name: nm[0], kind: 'trophy', zone: Z.id, from: 'elite' };
    COLLECTIBLES[Z.id + '_mount'] = { id: Z.id + '_mount', name: nm[1], kind: 'mount', zone: Z.id, from: 'any' };
    Z.rares.forEach(function (r, i) { COLLECTIBLES[r.id] = { id: r.id, name: nm[2][i], kind: 'trophy', zone: Z.id, from: r.id }; r.trophy = r.id; });
    Z.trophy = Z.id + '_trophy'; Z.mount = Z.id + '_mount';
  });
  // foe swing interval by size
  function foeInterval(sizeK) {
    if (sizeK <= 0.95) return 2.0;
    if (sizeK <= 1.0) return 2.4;
    if (sizeK <= 1.3) return 2.6;
    if (sizeK <= 1.75) return 2.8;
    return 3.0;
  }

  // ---- Gathering nodes ------------------------------------------------------------
  var NODES = {};
  TIERS.forEach(function (T, i) {
    var t = i + 1;
    NODES['ore' + t]   = { id: 'ore' + t,   trade: 'mining',      tier: t, lvl: T.lvl, out: 'ore' + t,   name: T.ore + ' Vein' };
    NODES['log' + t]   = { id: 'log' + t,   trade: 'woodcutting', tier: t, lvl: T.lvl, out: 'log' + t,   name: T.wood + ' Grove' };
    NODES['herb' + t]  = { id: 'herb' + t,  trade: 'herbalism',   tier: t, lvl: T.lvl, out: 'herb' + t,  name: T.herb + ' Patch' };
    NODES['fibre' + t] = { id: 'fibre' + t, trade: 'herbalism',   tier: t, lvl: T.lvl, out: 'fibre' + t, name: T.fibre + ' Field' };
    NODES['fish' + t]  = { id: 'fish' + t,  trade: 'fishing',     tier: t, lvl: T.lvl, out: 'fish' + t,  name: T.fish + ' Pool' };
    NODES['skin' + t]  = { id: 'skin' + t,  trade: 'skinning',    tier: t, lvl: T.lvl, out: 'skin' + t,  name: N.skinNode[i] };
  });

  // ---- Recipes --------------------------------------------------------------------
  // {id, trade, lvl, tier, ins: {bagKey: n}, name} and one of: out (bag key, n), base (gear), tool, ench ({slot}).
  // Levels: refining and tools at the tier level, weapons and off-hands +1, armour +2, jewellery +1/+3, dishes +3,
  // elixirs +2, enchants +0..+4 by slot. Crafted gear has item level = recipe level (drops: the foe's level), so it
  // leads at the start of a tier and drops overtake it before the next; rarity Fine 25% (+3%/level over), Superior 4%.
  var RECIPES = {};
  function lvlAt(t, off) { return Math.min(CONST.maxLevel, TIERS[t - 1].lvl + off); }
  function mk() { var o = {}; for (var i = 0; i < arguments.length; i += 2) o[arguments[i]] = (o[arguments[i]] || 0) + arguments[i + 1]; return o; }
  function insFor(spec, t) {
    var o = {}, g = bandGoods(t);
    for (var k in spec) { if (k === 'good') o[g[(t - 1) % g.length]] = spec[k]; else o[k + t] = spec[k]; }
    return o;
  }
  // enchants: per gear slot, the stat it adds (value = enchK x the affix's top at the tier's level)
  var ENCHANTS = {
    weapon: { stat: 'power', off: 1 }, offhand: { stat: 'crit', off: 1 }, head: { stat: 'hp', off: 2 }, chest: { stat: 'armour', off: 2 },
    legs: { stat: 'hp', off: 2 }, hands: { stat: 'haste', off: 3 }, feet: { stat: 'evasion', off: 3 }, ring1: { stat: 'accuracy', off: 4 },
    ring2: { stat: 'crit', off: 4 }, neck: { stat: 'power', off: 4 }
  };
  var ENCH_K = 0.5;
  TIERS.forEach(function (T, i) {
    var t = i + 1;
    function add(R) { R.tier = t; RECIPES[R.id] = R; }
    // refining
    add({ id: 'bar' + t, trade: 'smithing', lvl: lvlAt(t, 0), ins: mk('ore' + t, 2), out: 'bar' + t, name: T.ore + ' Bar' });
    add({ id: 'plank' + t, trade: 'woodworking', lvl: lvlAt(t, 0), ins: mk('log' + t, 2), out: 'plank' + t, name: T.wood + ' Plank' });
    add({ id: 'leather' + t, trade: 'leatherworking', lvl: lvlAt(t, 0), ins: mk('skin' + t, 2), out: 'leather' + t, name: T.lea + ' Leather' });
    add({ id: 'cloth' + t, trade: 'tailoring', lvl: lvlAt(t, 0), ins: mk('fibre' + t, 2), out: 'cloth' + t, name: T.fibre + ' Cloth' });
    // gear
    Object.keys(BASES).forEach(function (b) {
      var B = BASES[b];
      var off = B.slot === 'weapon' || B.slot === 'offhand' ? 1 : B.slot === 'ring' ? 1 : B.slot === 'neck' ? 3 : 2;
      add({ id: b + t, trade: B.trade, lvl: b === 'ring' && t === 1 ? 1 : lvlAt(t, off), ins: insFor(B.ins, t), base: b, name: B.fmt.replace('%', T[B.mat]) });
    });
    // tools
    TOOL_IDS.forEach(function (k) {
      var To = TOOLS[k];
      add({ id: k + t, trade: To.maker, lvl: lvlAt(t, 0), ins: To.maker === 'woodworking' ? mk('plank' + t, 2, 'bar' + t, 1) : mk('bar' + t, 2),
        tool: k, name: T[To.mat || 'ore'] + ' ' + To.name });
    });
    // cooking (food: the v1 recipe ids)
    add({ id: 'food' + t, trade: 'cooking', lvl: lvlAt(t, 0), ins: mk('fish' + t, 1), out: 'food' + t, name: 'Grilled ' + T.fish, burn: true });
    add({ id: 'dish' + t, trade: 'cooking', lvl: lvlAt(t, 3), ins: mk('fish' + t, 1, 'herb' + t, 1), out: 'dish' + t, name: MATS['dish' + t].name, burn: true });
    // alchemy
    add({ id: 'pot' + t, trade: 'alchemy', lvl: lvlAt(t, 0), ins: mk('herb' + t, 2), out: 'pot' + t, name: MATS['pot' + t].name, brew: true });
    var g = bandGoods(t);
    ELIXIR_IDS.forEach(function (k, j) {
      add({ id: k + t, trade: 'alchemy', lvl: lvlAt(t, 2), ins: mk('herb' + t, 3, g[j % g.length], 1), out: k + t, name: MATS[k + t].name, brew: true });
    });
    // enchanting: ess x2 (+1 per 4 tiers) and a band good
    // (the first ring and the first weapon and off-hand enchants open at level 1: a trade with nothing at level 1 could never be begun)
    SLOTS.forEach(function (sl) {
      var En = ENCHANTS[sl], n = 2 + Math.floor(i / 4);
      add({ id: 'ench_' + sl + '_' + t, trade: 'enchanting', lvl: t === 1 && En.off === 1 ? 1 : lvlAt(t, En.off), ins: mk('ess' + t, n, g[(i + 1) % g.length], 1),
        ench: { slot: sl, stat: En.stat }, name: T.ess + ' ' + AFFIXES[En.stat].name + ' Enchant (' + sl.replace(/(\d)$/, ' $1') + ')' });
    });
  });
  // enchant value for a slot at tier t
  function enchValue(slot, t) {
    var En = ENCHANTS[slot], L = TIERS[t - 1].lvl;
    return Math.round(ENCH_K * affixScale(En.stat, L) * 1000) / 1000;
  }

  // ---- First steps guide --------------------------------------------------------
  // Ordered goals for a new hero. check: what the rules test on the state (rules.js guideCount):
  //   {stat: key in state.stats, n} | {got: bag key gathered, n} | {made: recipe id crafted, n} |
  //   {worn: n slots filled} | {rarity: r, any worn item at least this rarity} | {heroLvl: n} |
  //   {trade: id, lvl} | {have: bag key, n} | {any: [checks]} (the first that is met).
  var GUIDE = [
    { id: 'firstblood', title: 'First blood', page: 'combat', reward: 10, check: { stat: 'kills', n: 1 },
      text: 'Send your hero into Bramblewood and win a fight.' },
    { id: 'ore', title: 'Break the rock', page: 'mining', reward: 15, check: { got: 'ore1', n: 10 },
      text: 'Mine 10 Copper Ore at the Copper Vein.' },
    { id: 'bars', title: 'Into the furnace', page: 'smithing', reward: 20, check: { made: 'bar1', n: 5 },
      text: 'Smelt 5 Copper Bars: each takes 2 ore.' },
    { id: 'wear', title: 'Wear your own work', page: 'smithing', reward: 25, check: { worn: 2 },
      text: 'Wear a second piece of gear. Smithing 3 opens copper boots and gauntlets, one bar each: smelt on until then. A piece from a foe or a quest counts too.' },
    { id: 'fish', title: 'A line in the water', page: 'fishing', reward: 15, check: { got: 'fish1', n: 10 },
      text: 'Catch 10 Raw Minnow at the Minnow Pool.' },
    { id: 'cook', title: 'Supper over coals', page: 'cooking', reward: 20, check: { made: 'food1', n: 5 },
      text: 'Grill 5 Minnow. Food keeps your hero standing in longer fights.' },
    { id: 'lvl4', title: 'Seasoned', page: 'combat', reward: 40, check: { heroLvl: 4 },
      text: 'Fight on until your hero reaches level 4.' },
    { id: 'elite', title: 'Better than Common', page: 'combat', reward: 75, check: { any: [{ stat: 'elites', n: 1 }, { rarity: 1 }] },
      text: 'Slay an elite, or wear a Fine (green) item or better: smiths make them too.' }
  ];

  // ---- Zone questlines (v3) --------------------------------------------------------
  // Each zone: a line (name, the title it grants) and 4 quests in order. Objective specs (tier = the zone's tier):
  //   'slay:i:n' foe i of the zone (n kills) | 'slay:*:n' any foe in the zone | 'elite' or 'elite:n' the zone's elite |
  //   'gather:<kind>:n' (ore|log|herb|fibre|fish|skin of the tier) | 'craft:<recipe kind>:n' (bar|plank|leather|
  //   cloth|food|pot of the tier) | 'deliver:g<i>:n' zone good i (handed over: consumed) | 'deliver:<bag kind>:n' |
  //   'level:n'. A kind may name its own tier ('gather:herb2:12').
  // A zone's first quest opens at the zone's first level; each next one when the last is done. Quest level Lq: see QUEST_AT.
  // From level 10 up a quest is sized by time (2026-12-24): about 35 minutes of fighting at 10-20, 1.5 h at 20-35, 2 h and a little more above, no
  // hunt over 400; gathering and crafting ask for tiers that trades trained evenly have by then. The place of an objective in its list is what a save
  // keeps its progress by: add new ones at the end. Rewards: coins, XP, an item of level Lq (Fine, Fine, Superior, Heroic; from
  // level 10 up Superior, Superior, Superior, Heroic), a Mason's Mark from the 2nd and 4th quests.
  var QUEST_TEXT = {
    bramblewood: { line: 'The Bramble Road', title: 'Bramble Warden', q: [
      ['Wolves at the Fence', 'The last farm loses a lamb a night. Thin the wolf packs on the edge of the wood.', ['slay:0:6']],
      ['Silk and Venom', 'Webs choke the old cart track. Burn out the giant spiders and bring hides for the farmer\'s roof.', ['slay:1:8', 'deliver:g0:4']],
      ['Smoke and Copper', 'A charcoal burner will stay if he has tools. Mine copper, smelt bars, and keep the boar off his clearing.', ['gather:ore:10', 'craft:bar:4', 'slay:4:6']],
      ['The Feathered Terror', 'Something with a beak and a bear\'s arms has taken the woodcutters\' camp. End it.', ['elite']]] },
    delvings: { line: 'Lamps in the Delvings', title: 'Delver', q: [
      ['Rats with Spears', 'Kobolds have moved into the upper halls and stolen the miners\' lamps. Drive them out.', ['slay:0:8']],
      ['Tallow and Torchlight', 'The lamp-keeper wants cave tallow to light the long stair, and fewer goblins on it.', ['slay:1:8', 'deliver:g1:4']],
      ['The Gnoll Warren', 'Gnolls have dug a warren into the old forges. Clear it, and grill a hot meal for the scouts.', ['slay:2:10', 'craft:food:5']],
      ['The Wight Below', 'At the bottom of the Delvings a dead lord still holds court. Put him back in his grave.', ['elite']]] },
    fen: { line: 'The Drowned Villages', title: 'Fenwalker', q: [
      ['Coils in the Reeds', 'Constrictors drag the ferry ponies under. Clear the crossing.', ['slay:0:120']],
      ['The Hag\'s Bargain', 'A bog hag curses anyone who poles past her island. Break her hold and her sisters\', and bring bog resin to seal the ferry.', ['slay:1:130', 'deliver:g0:30']],
      ['Moss and Teeth', 'Pick bitterroot for the ferryman\'s poultices, and thin the crocodiles that nest by the drowned church.', ['gather:herb2:150', 'slay:3:150']],
      ['Many Heads', 'The hydra has woken in the deepest pool, and it does not stay dead. Put it down three times, and clear out all it has stirred up.', ['elite:3', 'slay:*:160']]] },
    barrows: { line: 'Kings Under the Hill', title: 'Barrow-Breaker', q: [
      ['Restless Mounds', 'The barrow dead walk at dusk. Lay six score of them low, whatever they are, for the shepherds.', ['slay:*:120']],
      ['Grave Silver', 'Robbers\' silver keeps the dead awake, says the hedge-priest. Bring some back, and silence the wraiths.', ['slay:1:130', 'deliver:g0:30']],
      ['Wrappings and Wards', 'The priest needs healing draughts for the wounded, and fewer mummies in the long barrow. The bitterroot for them grows wild.', ['craft:pot2:60', 'slay:2:140', 'gather:herb2:120']],
      ['The Buried Queen', 'The oldest mound has opened. Its royal dead must be put down before the next moon, and the death knights sworn to them.', ['elite:3', 'slay:4:150']]] },
    saltmarrow: { line: 'Wreckers\' Tide', title: 'Tidebreaker', q: [
      ['Pincers on the Shingle', 'Giant crabs pick the wrecks clean before the salvagers can. Clear the beach.', ['slay:0:320']],
      ['Cutthroats\' Cove', 'Pirates have taken the fishing hamlet\'s boats. Take them back, and catch and grill trout for the hungry families.', ['slay:1:320', 'craft:food2:100', 'gather:fish2:100']],
      ['Raiders from the Deep', 'Merfolk raid the kelp beds at night. Beat them back and bring brinekelp to the netmakers.', ['slay:2:350', 'deliver:g1:120']],
      ['The Captain\'s Last Stand', 'The pirate captain holds the old lighthouse, and his crews never lack for a next one. Rout the gunners, and bring down five captains, hats and all.', ['elite:5', 'slay:3:350']]] },
    rustgut: { line: 'The Iron Seams', title: 'Seam-Keeper', q: [
      ['Miners in the Dark', 'Kobold miners have tunnelled into the old seams. Push them back.', ['slay:0:320']],
      ['Iron Veins', 'The guild wants proof the old veins still run. Mine the iron, smelt it into bars, and keep the duergar scouts off the diggers.', ['gather:ore2:200', 'craft:bar2:100', 'slay:1:320']],
      ['Rust and Ruin', 'Rust monsters eat the rails faster than they can be laid. Clear them, and bring geodes for the surveyors.', ['slay:2:350', 'deliver:g1:120']],
      ['The Grey Warlord', 'A duergar warlord has claimed the Delve as his kingdom, and his warriors crown a new one each time he falls. Unseat five, and break the warriors.', ['elite:5', 'slay:3:350']]] },
    ashdune: { line: 'The Buried Road', title: 'Dunerunner', q: [
      ['Jackals at the Well', 'The last caravan well is ringed by jackals. Drive them off.', ['slay:0:350']],
      ['Bandit Toll', 'Dune bandits charge a toll in blood. Break their camps, and bring scorpion venom for the antidote-maker.', ['slay:1:350', 'deliver:g1:200']],
      ['Walking Sand', 'Sand golems rise where the old road lies. Shatter them and push on to the far waystones.', ['slay:3:350', 'level:45']],
      ['The Worm Beneath', 'The ground itself hunts here, and no worm hunts alone. Kill ten of them, and all that runs before them, and the road can open.', ['elite:10', 'slay:*:350']]] },
    crownkeep: { line: 'The False Crown', title: 'Crownbreaker', q: [
      ['The Gate Watch', 'The keep\'s gate is held by soldiers who never heard the war was over. Get through.', ['slay:0:350']],
      ['Steel for the Townsfolk', 'The townsfolk inside want to rise. Mine blacksteel and smelt them bars for blades, and cut down the men-at-arms.', ['craft:bar3:120', 'slay:1:350', 'gather:ore3:240']],
      ['Duel in the Long Hall', 'The self-crowned lord\'s duelists guard his court. Beat them, and bring back notched warsteel as proof.', ['slay:2:350', 'deliver:g2:150']],
      ['Uncrowning', 'The warlord sits on a throne he stole, and every knight in the hall means to have it next. Knock ten of them off it, and thin the rest.', ['elite:10', 'slay:4:350']]] },
    rimefang: { line: 'White Wind', title: 'Rimewalker', q: [
      ['Wolves in the Whiteout', 'Winter wolves stalk the herders\' sleds. Hunt the packs.', ['slay:0:350']],
      ['Furs for the Camp', 'The steppe camp freezes. Skin hides for the tents, drive off the yeti that raid it, and bring their tusks for tent pegs.', ['gather:skin4:300', 'slay:1:300', 'deliver:g1:180']],
      ['Hearts of Rime', 'The camp\'s fire-keeper needs rime cores to keep the fires lit. Break ice golems for them.', ['slay:4:350', 'deliver:g0:250']],
      ['The Giant\'s Stride', 'Frost giants walk south with the storm, and the trolls run ahead of them. Meet them before they reach the camp.', ['elite:12', 'slay:3:350']]] },
    drownchapel: { line: 'The Song Under the Water', title: 'Chapel-Cleanser', q: [
      ['Zealots on the Steps', 'Cult zealots meet pilgrims at the chapel steps with knives. Clear the way.', ['slay:0:350']],
      ['Ink of the Deep', 'The cult writes its hymns in deep ink. Take it from them, and pick moonpetal and brew draughts for the hurt pilgrims.', ['deliver:g1:180', 'craft:pot4:120', 'gather:herb4:240']],
      ['The Choir', 'Cult priests lead the drowned choir. Silence them, one verse at a time, and drown their idols for good.', ['slay:2:350', 'deliver:g0:250']],
      ['The High Priest\'s Sermon', 'The high priest calls to the thing below, and another takes up the book whenever he falls. End the sermon, and lay its thralls to rest.', ['elite:12', 'slay:4:350']]] },
    thornwild: { line: 'Past the Maps', title: 'Thornwarden', q: [
      ['The Angry Grove', 'Dryads lure woodcutters into the thorn. Break their glamour.', ['slay:0:350']],
      ['Shadows that Blink', 'Displacer beasts hunt the trail. Kill them, and fell wood for new trail-markers.', ['slay:1:350', 'gather:log4:350']],
      ['Walking Trees', 'Treants march on the clearing. Fell them and take the thorn amber from their bark.', ['slay:3:350', 'deliver:g0:250']],
      ['The Eldest', 'The elder treants are the forest\'s heart and its fury. Calm them the only way left, and all that rages with them.', ['elite:12', 'slay:*:400']]] },
    necropolis: { line: 'The City of Tombs', title: 'Tombwalker', q: [
      ['Scarab Tide', 'Tomb scarabs boil out of every crack. Stamp them down.', ['slay:0:400']],
      ['Gold in the Dust', 'Gather gold scarabs from the dead city for the diggers\' purse, and keep the jackals off them.', ['deliver:g0:250', 'slay:1:350']],
      ['Servants of Clay', 'Ushabti still guard the inner tombs. Break them, and catch and grill eel for the diggers.', ['slay:3:350', 'craft:food4:200', 'gather:fish4:200']],
      ['The Jackal-Headed Warden', 'The anubis wardens weigh every heart that enters. Make them weigh yours, and fail, and silence the priests who hold the scales.', ['elite:12', 'slay:4:350']]] },
    wyrmspine: { line: 'The Ridge Climb', title: 'Ridgeclimber', q: [
      ['Troll Bridge', 'Trolls hold the only pass. Make them move.', ['slay:0:400']],
      ['Spines and Stings', 'Manticores roost on the cliffs. Bring them down, and mine ore for the climbing spikes.', ['slay:1:350', 'gather:ore5:400']],
      ['Wyvern Nests', 'Wyverns raid the lowland herds. Take the nests, and their scales.', ['slay:2:350', 'deliver:g0:300']],
      ['The Old Wyrm', 'Forest wyrms coil on the summit, old ones and their kin. The ridge belongs to whoever clears it.', ['elite:15', 'slay:*:400']]] },
    undervault: { line: 'Below the Mountain', title: 'Vault-Warden', q: [
      ['Tunnellers', 'Umber hulks chew new halls into the vault. Stop them.', ['slay:0:400']],
      ['Statues that Walk', 'Animated statues guard the rune doors. Break them, and bring rune fragments to the scholars.', ['slay:1:350', 'deliver:g0:250']],
      ['Iron Hearts', 'Iron golems still keep the old forges. Mine ore and smelt bars to show the scholars the forges work, and silence the golems.', ['craft:bar5:150', 'slay:3:350', 'gather:ore5:300']],
      ['The Stone King', 'Stone giants have made the deepest hall their throne room, one king after another, with xorn for a guard. Dethrone them.', ['elite:15', 'slay:4:350']]] },
    brinewrack: { line: 'Out Past the Reefs', title: 'Reefrunner', q: [
      ['Trolls on the Reef', 'Sea trolls wreck every boat on the outer reef. Clear them.', ['slay:0:400']],
      ['Long Necks', 'Plesiosaurs hunt the pearl divers. Drive them off, and catch fish for the divers\' boats.', ['slay:1:350', 'gather:fish5:400']],
      ['Fins in the Storm', 'Giant sharks circle the wreck of the treasure fleet. Kill them and bring up grey amber.', ['slay:2:350', 'deliver:g0:300']],
      ['The Island that Moves', 'The dragon turtle is not an island, and it is not the only one. Prove it, and clear the hydras that follow in its wake.', ['elite:15', 'slay:4:400']]] },
    cinderthrone: { line: 'Ash and Fire', title: 'Ashbane', q: [
      ['Imps in the Ash', 'Imps spill out of the rift by the hundred. Stamp them out.', ['slay:0:400']],
      ['Hounds of the Rift', 'Hellhounds hunt anyone near the rift. Kill them, and pick dragontongue and brew healing for the watch.', ['slay:1:350', 'craft:pot5:150', 'gather:herb5:300']],
      ['Brimstone and Horn', 'The rift wardens need brimstone to seal the rift, and proof the demons can die.', ['deliver:g0:300', 'slay:2:350']],
      ['The Cinder King', 'Greater demons rule from the throne of ash, each on the bones of the last, with succubi at their feet. Cast them down.', ['elite:15', 'slay:4:400']]] },
    frostcrown: { line: 'The Roof of the World', title: 'Frostcrowned', q: [
      ['Jarls of the Ice', 'Frost giant jarls hold the glacier halls. Bring them down.', ['slay:0:400']],
      ['Burrowers', 'Remorhaz elders melt tunnels under the camp. Kill them, and mine the ore their tunnels open.', ['slay:1:350', 'gather:ore6:400']],
      ['Titans in the Ice', 'Titans sleep in the ice and must not wake. Break those that stir, and bring rimeglass from their tombs.', ['slay:2:350', 'deliver:g1:260']],
      ['The Winter Wraith', 'At the top of the world the wraiths of winter wait, with white dragons for heralds. End the long cold.', ['elite:15', 'slay:4:400']]] },
    abyss: { line: 'The Open Door', title: 'Gatecloser', q: [
      ['What Came Through', 'Demons pour from the gate. Hold the line.', ['slay:0:400']],
      ['Void Shards', 'The gate is held open by void shards. Take them from the fallen.', ['slay:1:350', 'deliver:g0:240']],
      ['The Prophets\' Lie', 'The high prophets promise the deep will spare its faithful. Show them otherwise.', ['slay:3:400', 'level:97']],
      ['The Herald', 'The drowned god sends herald after herald to the threshold, and balors to open their way. Close the door behind the last.', ['elite:15', 'slay:4:400']]] }
  };
  // quest level = zone min + (max - min) x this: the first band as it was; from level 10 up the two lines of a band take turns
  // (level 10-20: 10 10 12 13 15 16 18 19), so that one is always in reach
  var QUEST_AT = { first: [0, 1 / 3, 2 / 3, 1], open: [0, 0.3, 0.6, 0.9], delve: [0, 0.2, 0.45, 0.8] };
  var QUEST_RARITY = [1, 1, 2, 3], QUEST_RARITY_LONG = [2, 2, 2, 3];
  var QUEST_SLOTS = ['weapon', 'chest', 'head', 'legs', 'ring', 'hands', 'feet', 'offhand', 'neck', 'ring'];
  var QUESTS = {}, QUESTLINES = {}, TITLES = {};
  function ofTier(k, t) { return /\d$/.test(k) ? k : k + t; }
  function parseObj(spec, Z) {
    var p = spec.split(':'), k = p[0], t = Z.tier;
    if (k === 'elite') return { kind: 'elite', n: +p[1] || 1, nm: Z.elite.nm };
    if (k === 'level') return { kind: 'level', n: +p[1] };
    if (k === 'slay') return p[1] === '*' ? { kind: 'slay', foe: null, n: +p[2] } : { kind: 'slay', foe: +p[1], nm: Z.foes[+p[1]].nm, n: +p[2] };
    if (k === 'gather') return { kind: 'gather', key: ofTier(p[1], t), n: +p[2] };
    if (k === 'craft') return { kind: 'craft', key: ofTier(p[1], t), n: +p[2] };
    if (k === 'deliver') return { kind: 'deliver', key: p[1].charAt(0) === 'g' && /^g\d$/.test(p[1]) ? Z.goods[+p[1].slice(1)] : p[1] + t, n: +p[2] };
    throw new Error('bad quest objective ' + spec);
  }
  ZONES.forEach(function (Z, zi) {
    var Q = QUEST_TEXT[Z.id], ids = [], at = QUEST_AT[Z.min < 10 ? 'first' : Z.kind], rar = Z.min < 10 ? QUEST_RARITY : QUEST_RARITY_LONG;
    Q.q.forEach(function (row, i) {
      var id = Z.id + '_q' + (i + 1);
      QUESTS[id] = { id: id, zone: Z.id, n: i + 1, title: row[0], text: row[1], obj: row[2].map(function (s) { return parseObj(s, Z); }),
        lvl: Math.round(Z.min + (Z.max - Z.min) * at[i]), rar: rar[i], slot: QUEST_SLOTS[(zi * 4 + i) % QUEST_SLOTS.length],
        mark: i === 1 || i === 3 ? 1 : 0, next: i + 1 < Q.q.length ? Z.id + '_q' + (i + 2) : null };
      ids.push(id);
    });
    var tid = 'title_' + Z.id;
    QUESTLINES[Z.id] = { id: Z.id, name: Q.line, title: tid, quests: ids, marks: 2, talent: Z.kind === 'delve' ? 1 : 0 };
    TITLES[tid] = { id: tid, name: Q.title, zone: Z.id };
    Z.quests = ids;
  });

  // ---- Talents (v3) ------------------------------------------------------------------
  // Each class: three branches of five nodes (depth 0..4). Node ranks 3,3,2,2,1; a node at depth d needs
  // talentDepthPts x d points spent in its branch. eff: per-rank values of an effect key (TALENT_FX). The usual
  // shape: branch a offence (crit, damage, a class edge, haste, a capstone), b defence (health, armour, a class
  // edge, healing, a capstone), c the class's two trades, rest, XP and a capstone. build: the suggested order
  // (balance.js and talentAuto spend points this way).
  var TALENT_FX = {
    crit: { text: '+% critical chance', pct: 1 }, dmg: { text: '+% damage', pct: 1 }, haste: { text: '+% haste', pct: 1 },
    hp: { text: '+% health', pct: 1 }, armour: { text: '+% armour', pct: 1 }, block: { text: '+% block chance', pct: 1 },
    evasion: { text: '+% evasion', pct: 1 }, taken: { text: '% less damage taken', pct: 1 }, heal: { text: 'food and potions heal % more', pct: 1 },
    rest: { text: 'rests restore % more health', pct: 1 }, xp: { text: '+% hero XP', pct: 1 },
    spec: { text: 'the class special comes # swing sooner' }, specMult: { text: 'specials hit % harder', pct: 1 },
    first: { text: 'the first strike of a fight hits % harder', pct: 1 }, mana: { text: 'casts and Mending Light cost % less mana', pct: 1 },
    pet: { text: 'the companion strikes % harder', pct: 1 }, offShare: { text: 'Twin Knives strike % harder', pct: 1 },
    bleed: { text: 'bleeds deal % more', pct: 1 }, kindleMax: { text: '+# Kindling stack' }, kindleStep: { text: 'each Kindling stack adds % more fire', pct: 1 }, veil: { text: 'Mana Veil soaks % more', pct: 1 },
    freeShot: { text: '+# free shot while the foe closes in' }, mend: { text: 'Mending Light heals % more', pct: 1 },
    mercy: { text: 'Vow of Mercy heals % more', pct: 1 }, aegis: { text: 'the Aegis ward is % larger', pct: 1 },
    rage: { text: 'Blood Rage rises % higher', pct: 1 }, sunder: { text: 'Sundering Blow strips % more armour', pct: 1 },
    hex: { text: 'Withering Hex deals % more', pct: 1 }, siphon: { text: 'Soul Siphon heals % more', pct: 1 }
  };
  // trade_<id>: that trade works % faster (added per trade below)
  TRADE_IDS.forEach(function (t) { TALENT_FX['trade_' + t] = { text: TRADES[t].name + ' works % faster', pct: 1 }; });
  var TALENT_RANKS = [3, 3, 2, 2, 1];
  // per class: branch names, then 15 nodes [name, effect key, value a rank] in branch order a0..a4, b0..b4, c0..c4
  var TALENT_TEXT = {
    warden: { b: ['Iron Tempo', 'Living Wall', 'Garrison Crafts'], n: [
      ['Measured Cuts', 'crit', 0.015], ['Weight of Steel', 'dmg', 0.025], ['Slam Drill', 'specMult', 0.05], ['Quick Guard', 'haste', 0.02], ['Hammering Rhythm', 'spec', 1],
      ['Broad Shoulders', 'hp', 0.03], ['Riveted Plate', 'armour', 0.04], ['Shield Wall', 'block', 0.02], ['Field Rations', 'heal', 0.10], ['Unbroken', 'taken', 0.04],
      ['Vein Reader', 'trade_mining', 0.04], ['Camp Discipline', 'rest', 0.10], ['Forge Hand', 'trade_smithing', 0.04], ['Veteran\'s Eye', 'xp', 0.02], ['Opening Bash', 'first', 0.5]] },
    purse: { b: ['Knife Work', 'Slippery', 'Street Trades'], n: [
      ['Keen Edge', 'crit', 0.015], ['Dirty Fighting', 'dmg', 0.03], ['Quick Hands', 'offShare', 0.10], ['Light Feet', 'haste', 0.02], ['Deep Cuts', 'bleed', 0.5],
      ['Wiry', 'hp', 0.03], ['Studded Leather', 'armour', 0.04], ['Sidestep', 'evasion', 0.02], ['Pocket Snacks', 'heal', 0.10], ['Hard to Pin', 'taken', 0.04],
      ['Clean Skinner', 'trade_skinning', 0.04], ['Catnap', 'rest', 0.10], ['Tanner\'s Knack', 'trade_leatherworking', 0.04], ['Quick Study', 'xp', 0.02], ['Ambush', 'first', 0.5]] },
    pyro: { b: ['Wildfire', 'Ash Shield', 'Hearth Arts'], n: [
      ['Hot Coals', 'crit', 0.015], ['Searing', 'dmg', 0.035], ['Stoked Kindling', 'kindleStep', 0.02], ['Quick Ignition', 'haste', 0.02], ['Cinder Storm', 'spec', 1],
      ['Warm Blood', 'hp', 0.03], ['Smoke Robes', 'armour', 0.04], ['Thick Veil', 'veil', 0.25], ['Herbal Tonic', 'heal', 0.10], ['Ember Ward', 'taken', 0.04],
      ['Herb Finder', 'trade_herbalism', 0.04], ['Meditation', 'rest', 0.10], ['Still Keeper', 'trade_alchemy', 0.04], ['Scholar', 'xp', 0.02], ['Fire Economy', 'mana', 0.25]] },
    stalker: { b: ['Deadeye', 'Wild Ways', 'Woodcraft'], n: [
      ['Steady Aim', 'crit', 0.015], ['Broadheads', 'dmg', 0.025], ['Pack Hunter', 'pet', 0.06], ['Quick Draw', 'haste', 0.02], ['Called Shot', 'spec', 1],
      ['Trail Hardened', 'hp', 0.03], ['Ranger\'s Hide', 'armour', 0.04], ['Fade', 'evasion', 0.02], ['Forager', 'heal', 0.10], ['Thick Pelt', 'taken', 0.04],
      ['Feller', 'trade_woodcutting', 0.04], ['Camp Fire', 'rest', 0.10], ['Bowyer', 'trade_woodworking', 0.04], ['Tracker', 'xp', 0.02], ['Third Arrow', 'freeShot', 1]] },
    lantern: { b: ['Radiance', 'Sanctuary', 'Pilgrim\'s Ways'], n: [
      ['Bright Blows', 'crit', 0.015], ['Holy Weight', 'dmg', 0.03], ['Burning Smite', 'specMult', 0.06], ['Zeal', 'haste', 0.02], ['Dawnstrike', 'specMult', 0.12],
      ['Blessed Vigour', 'hp', 0.03], ['Consecrated Plate', 'armour', 0.04], ['Mending Grace', 'mend', 0.15], ['Shared Bread', 'heal', 0.10], ['Lantern Shield', 'taken', 0.04],
      ['Patient Line', 'trade_fishing', 0.04], ['Vigil', 'rest', 0.10], ['Alms Kitchen', 'trade_cooking', 0.04], ['Devotion', 'xp', 0.02], ['Deep Wick', 'mana', 0.20]] },
    vow: { b: ['Oathstrike', 'Mercy', 'Hall Crafts'], n: [
      ['True Aim', 'crit', 0.015], ['Heavy Hammer', 'dmg', 0.03], ['Righteous Judgement', 'specMult', 0.12], ['Swift Oath', 'haste', 0.02], ['Swift Verdict', 'spec', 1],
      ['Oathbound', 'hp', 0.03], ['Sworn Plate', 'armour', 0.04], ['Greater Mercy', 'mercy', 0.25], ['Steadfast', 'block', 0.02], ['Bright Aegis', 'aegis', 0.4],
      ['Prospector', 'trade_mining', 0.04], ['Quiet Hours', 'rest', 0.10], ['Gem Setter', 'trade_jewelcrafting', 0.04], ['Pilgrim', 'xp', 0.02], ['Opening Verdict', 'first', 0.5]] },
    reaver: { b: ['Carnage', 'Thick Skin', 'Wild Hunt'], n: [
      ['Savage Strikes', 'crit', 0.015], ['Heavy Swings', 'dmg', 0.035], ['Deep Sunder', 'sunder', 0.5], ['Frenzy', 'haste', 0.02], ['Red Mist', 'rage', 0.3],
      ['Brawn', 'hp', 0.03], ['Scarred Hide', 'armour', 0.04], ['Shrug It Off', 'taken', 0.03], ['Glutton', 'heal', 0.10], ['Iron Will', 'taken', 0.04],
      ['Flayer', 'trade_skinning', 0.04], ['Long Rest', 'rest', 0.10], ['Spit Roast', 'trade_cooking', 0.04], ['Battle Lessons', 'xp', 0.02], ['Headlong Charge', 'first', 0.5]] },
    hex: { b: ['Malice', 'Pact', 'Occult Crafts'], n: [
      ['Spite', 'crit', 0.015], ['Dark Power', 'dmg', 0.035], ['Lingering Hex', 'hex', 0.15], ['Quick Words', 'haste', 0.02], ['Spirit Fury', 'pet', 0.3],
      ['Pale Vigour', 'hp', 0.03], ['Warded Robes', 'armour', 0.04], ['Deep Siphon', 'siphon', 0.25], ['Grave Herbs', 'heal', 0.10], ['Soul Ward', 'taken', 0.04],
      ['Spinner', 'trade_tailoring', 0.04], ['Trance', 'rest', 0.10], ['Rune Binder', 'trade_enchanting', 0.04], ['Forbidden Lore', 'xp', 0.02], ['Thrift', 'mana', 0.25]] }
  };
  var TALENTS = {}, TALENT_NODES = {};
  Object.keys(TALENT_TEXT).forEach(function (cls) {
    var T = TALENT_TEXT[cls], tree = { cls: cls, branches: [], nodes: [], build: [] };
    ['a', 'b', 'c'].forEach(function (b, bi) {
      var br = { id: b, name: T.b[bi], nodes: [] };
      for (var d = 0; d < 5; d++) {
        var row = T.n[bi * 5 + d], id = cls + '_' + b + d, fx = TALENT_FX[row[1]];
        var node = { id: id, cls: cls, branch: b, depth: d, name: row[0], key: row[1], v: row[2], ranks: TALENT_RANKS[d],
          need: CONST.talentDepthPts * d, text: fx.text.replace('%', fx.pct ? (Math.round(row[2] * 1000) / 10) + '%' : '').replace('#', row[2]) + ' a rank' };
        node.text = node.text.replace(/^\+\s*/, '+');
        br.nodes.push(id); tree.nodes.push(id); TALENT_NODES[id] = node;
      }
      tree.branches.push(br);
    });
    // suggested order: offence, then defence, then the trade branch
    tree.branches.forEach(function (br) { br.nodes.forEach(function (id) { for (var r = 0; r < TALENT_NODES[id].ranks; r++) tree.build.push(id); }); });
    TALENTS[cls] = tree;
  });

  // ---- Tempering (v3, our take on slot upgrades) ------------------------------------
  // temperCost(rank) for a gear slot; temperToolCost(tool, rank) for a gathering tool. Goods from many trades,
  // of the tier at the rank's hero level (the early ranks: CONST.temperEarly, what trades trained evenly can make by then).
  function earlyRank(E, r, k) { return r <= E.lvl.length ? E[k][r - 1] : null; }
  function temperLvlFor(r) { return earlyRank(CONST.temperEarly, r, 'lvl') || Math.min(CONST.maxLevel, CONST.temperBase + CONST.temperStep * (r - 1)); }
  function temperCost(r) {
    var L = temperLvlFor(r), t = earlyRank(CONST.temperEarly, r, 'tier') || tierFor(L), n = 2 + Math.floor(r / 2), ins = {};
    ins['bar' + t] = n; ins['plank' + t] = n; ins['leather' + t] = n; ins['cloth' + t] = n;
    ins['gem' + t] = Math.ceil(n / 2); ins['ess' + t] = n; ins['pot' + t] = Math.ceil(n / 2);
    if (r > 10) ins.wyrd = Math.ceil((r - 10) / 2);
    return { rank: r, lvl: L, tier: t, coins: earlyRank(CONST.temperEarly, r, 'coins') || Math.round(CONST.temperCoins * r * (2 + 1.5 * L)), ins: ins };
  }
  // what an hour of fights brings at level L, in coins (the measure of the reforging and lesson prices)
  function coinHour(L) { return CONST.coinHour * (2 + 1.5 * L) * (1 + CONST.coinHourL * L); }
  function temperToolLvlFor(r) { return earlyRank(CONST.temperToolEarly, r, 'lvl') || Math.min(CONST.maxLevel, CONST.temperBase + CONST.temperToolStep * (r - 1)); }
  function temperToolCost(tool, r) {
    var L = temperToolLvlFor(r), t = earlyRank(CONST.temperToolEarly, r, 'tier') || tierFor(L), n = 2 + r, ins = {};
    ins['bar' + t] = n; ins['plank' + t] = n; ins['gem' + t] = Math.ceil(n / 3);
    return { rank: r, lvl: L, tier: t, coins: earlyRank(CONST.temperToolEarly, r, 'coins') || Math.round(CONST.temperToolCoins * r * (2 + 1.5 * L)), ins: ins };
  }

  // ---- The house (v3) ------------------------------------------------------------------
  // Rooms, each with levels (max), an effect per level (fx: key -> value a level) and its own goods. Level k needs hero
  // level ROOM_REQ[k - 1]; costs by roomCost(id, k). Effect keys: rest (rest heal +), food (food heals +), armour (+),
  // trade_<id> (speed +), herbYield (chance of a second herb or fibre), pet (companion damage +), alone (damage + for
  // heroes without a companion), xp (+), bag (bag slots +), trophy (damage and health + per collectible found),
  // offlineH (offline hours +).
  var ROOM_REQ = [10, 25, 45, 65, 85, 95];
  var ROOMS = {
    hearth:   { id: 'hearth', name: 'Hearth', max: 4, goods: ['food'], fx: { rest: 0.10, trade_cooking: 0.05 },
      text: 'A deep fireplace and a good chair. Rests restore 10% more health a level; cooking works 5% faster a level.' },
    larder:   { id: 'larder', name: 'Larder', max: 4, goods: ['fish'], fx: { food: 0.08 },
      text: 'Cold shelves, salt and smoke. Food heals 8% more a level.' },
    armoury:  { id: 'armoury', name: 'Armoury', max: 5, goods: ['leather'], fx: { armour: 0.03 },
      text: 'Racks, oil and a whetstone wheel. +3% armour a level.' },
    forge:    { id: 'forge', name: 'Forge', max: 4, goods: ['gem'], fx: { trade_smithing: 0.05, trade_jewelcrafting: 0.05 },
      text: 'A home forge with a proper bellows. Smithing and jewelcrafting work 5% faster a level.' },
    workshop: { id: 'workshop', name: 'Workshop', max: 4, goods: ['leather'], fx: { trade_woodworking: 0.05, trade_leatherworking: 0.05 },
      text: 'Benches, clamps and tanning racks. Woodworking and leatherworking work 5% faster a level.' },
    loom:     { id: 'loom', name: 'Loom Room', max: 4, goods: ['cloth'], fx: { trade_tailoring: 0.05 },
      text: 'A wide loom by a bright window. Tailoring works 5% faster a level.' },
    still:    { id: 'still', name: 'Still Room', max: 4, goods: ['pot'], fx: { trade_alchemy: 0.05 },
      text: 'Copper coils, glass and drying herbs. Alchemy works 5% faster a level.' },
    garden:   { id: 'garden', name: 'Herb Garden', max: 4, goods: ['herb'], fx: { herbYield: 0.04 },
      text: 'Walled beds of herbs and fibre plants. +4% chance of a second herb or fibre a level.' },
    kennel:   { id: 'kennel', name: 'Kennel', max: 4, goods: ['leather'], fx: { pet: 0.04, alone: 0.015 },
      text: 'Runs, straw and a training yard. A companion strikes 4% harder a level; a hero who fights alone trains with the hounds for +1.5% damage a level.' },
    library:  { id: 'library', name: 'Library', max: 5, goods: ['cloth', 'ess'], fx: { xp: 0.02 },
      text: 'Maps, bestiaries and old campaign journals. +2% hero XP a level.' },
    vault:    { id: 'vault', name: 'Vault', max: 5, goods: ['gem'], fx: { bag: 8 },
      text: 'A stone room behind an iron door. +8 bag slots a level.' },
    trophy:   { id: 'trophy', name: 'Trophy Hall', max: 3, goods: ['gem'], fx: { trophy: 0.001 },
      text: 'Every trophy and keepsake on show. +0.1% damage and health a level for each collectible found.' },
    shrine:   { id: 'shrine', name: 'Shrine', max: 6, goods: ['ess'], fx: { offlineH: 2 },
      text: 'A quiet shrine that keeps watch while you are away. Time away counts 2 hours longer a level (up to 24 hours).' }
  };
  var ROOM_IDS = ['hearth', 'larder', 'armoury', 'forge', 'workshop', 'loom', 'still', 'garden', 'kennel', 'library', 'vault', 'trophy', 'shrine'];
  // (level 1 asks for tier 1: at hero level 10 trades trained evenly are at 2 or 3; from level 2 on the tier of its hero level)
  function roomCost(id, k) {
    var R = ROOMS[id], req = ROOM_REQ[k - 1], t = k === 1 ? 1 : tierFor(req), n = 4 + 4 * k, ins = {};
    ins['plank' + t] = n; ins['bar' + t] = (ins['bar' + t] || 0) + n;
    R.goods.forEach(function (g) { ins[g + t] = (ins[g + t] || 0) + Math.ceil(n / 2); });
    if (k >= 3) ins.mark = k - 2;
    return { level: k, req: req, tier: t, coins: Math.round(CONST.roomCoins * k * k * (2 + 1.5 * req)), ins: ins };
  }

  // ---- v4: the simulated realm ----------------------------------------------------
  // Single-player, so other heroes are simulated: 40 named rivals made from the save seed. Names, titles and text
  // are this game's own.
  MATS.gtoken = { name: 'Guild Token', tier: 0, value: 0, kind: 'goods', special: 'currency',
    text: 'Struck by the Guild of Hands for work done to order. Spent at the Token Exchange.' };
  MATS.warbond = { name: 'Warbond', tier: 0, value: 0, kind: 'goods', special: 'currency',
    text: 'A sealed promise from your faction\'s war chest, paid for goods sent to the front. Spent at the Token Exchange.' };
  // rival names: given names by people (unique in a realm) and family names
  var RIVAL_NAMES = {
    human: ['Aldric', 'Maren', 'Tobin', 'Elsbeth', 'Corwin', 'Isolde', 'Garrick', 'Wynne', 'Roderic', 'Liesel', 'Bram', 'Odette'],
    dwarf: ['Durgan', 'Helga', 'Torvik', 'Ingra', 'Barrim', 'Skadda', 'Kordun', 'Ulfa', 'Grimma', 'Bofrek', 'Hjalda', 'Murrin'],
    gnome: ['Pip', 'Fizzwick', 'Nottle', 'Bimble', 'Tansy', 'Quillo', 'Dabbin', 'Sprocket', 'Wrenna', 'Gimlet', 'Pocket', 'Tibbet'],
    halfling: ['Posy', 'Hobb', 'Tamsin', 'Fenwick', 'Dilly', 'Alder', 'Clover', 'Barnaby', 'Pansy', 'Corbin', 'Hollis', 'Juniper'],
    orc: ['Grak', 'Ursha', 'Morg', 'Thokka', 'Brakka', 'Durz', 'Gorha', 'Krull', 'Shagra', 'Vosk', 'Ruuk', 'Hagga'],
    woodelf: ['Elowen', 'Thalric', 'Sylwen', 'Faerel', 'Ilyra', 'Caelan', 'Ysolde', 'Vaelis', 'Merith', 'Sereth', 'Talwyn', 'Oriel'],
    tiefling: ['Vexa', 'Malric', 'Seraphine', 'Kazra', 'Nihra', 'Damaris', 'Ashka', 'Cinder', 'Vesper', 'Ozric', 'Lilka', 'Belkis'],
    dragonborn: ['Vharos', 'Kessith', 'Zorvan', 'Thessa', 'Drakkan', 'Surra', 'Balekh', 'Isvar', 'Korrath', 'Myrrhis', 'Ravvik', 'Ostrea']
  };
  var RIVAL_FAMILIES = ['Ashford', 'Blackbriar', 'Coldwater', 'Emberly', 'Fairwind', 'Greymantle', 'Hollowell', 'Ironside', 'Larkspur',
    'Marrowby', 'Nettlefield', 'Oakheart', 'Quickwater', 'Redfern', 'Saltmarsh', 'Stonefist', 'Thornbury', 'Underbough', 'Vantwood',
    'Whitlock', 'Wolfsbane', 'Yarrow', 'Brightforge', 'Deepdelve', 'Duskmantle', 'Embergrin', 'Frostmere', 'Gravelbeard', 'Highmoor', 'Kettleblack'];
  // personalities: how many of the 40, play hours per realm hour [lo, hi], skill (speed through the levels) [lo, hi],
  // head start in play hours [lo, hi]
  var RIVAL_KINDS = {
    casual:  { id: 'casual', name: 'Casual', n: 14, rate: [0.04, 0.12], skill: [0.8, 1.0], head: [0, 4] },
    steady:  { id: 'steady', name: 'Steady', n: 14, rate: [0.14, 0.26], skill: [0.9, 1.1], head: [1, 8] },
    fast:    { id: 'fast', name: 'Fast', n: 9, rate: [0.3, 0.45], skill: [1.0, 1.15], head: [2, 12] },
    nolife:  { id: 'nolife', name: 'Never logs off', n: 3, rate: [0.55, 0.72], skill: [1.05, 1.2], head: [4, 16] }
  };
  var RIVAL_KIND_IDS = ['casual', 'steady', 'fast', 'nolife'];
  // hours of play to reach a level (our hero curve's targets, all systems) and a trade level (best node, all systems)
  var RIVAL_LVL_HOURS = [[1, 0], [5, 0.4], [10, 1.6], [15, 4.5], [20, 9.5], [25, 17], [30, 27], [35, 39], [40, 56], [45, 75], [50, 97],
    [55, 124], [60, 153], [70, 225], [80, 315], [90, 440], [100, 609]];
  var RIVAL_TRADE_HOURS = [[1, 0], [10, 1.4], [20, 5.5], [35, 18], [50, 39], [60, 56], [80, 100], [100, 155]];
  var RIVAL_SHARES = [0.45, 0.35, 0.25];   // play-hour shares of a rival's 1st, 2nd and 3rd favoured trade

  // realm-first titles: only one hero in the realm can hold each; rivals claim them at their (distant) times
  var REALM_FIRSTS = [
    { id: 'rf_lvl60', name: 'Trailblazer of the Realm', text: 'First hero in the realm to reach level 60.' },
    { id: 'rf_lvl100', name: 'Peerless', text: 'First hero in the realm to reach level 100.' },
    { id: 'rf_gather100', name: 'Earthwise', text: 'First hero in the realm to bring a gathering trade to level 100.' },
    { id: 'rf_craft100', name: 'Grand Artisan', text: 'First hero in the realm to bring a crafting trade to level 100.' },
    { id: 'rf_trades', name: 'Hand of Every Trade', text: 'First hero in the realm with all 13 trades at level 100.' },
    { id: 'rf_quests', name: 'Keeper of Every Road', text: 'First hero in the realm to finish all 18 questlines.' },
    { id: 'rf_rares', name: 'Bane of Legends', text: 'First hero in the realm to slay every rare beast.' },
    { id: 'rf_collect', name: 'Curator of Wonders', text: 'First hero in the realm to find 40 collectibles.' },
    { id: 'rf_temper', name: 'Flawless Steel', text: 'First hero in the realm with all ten gear slots tempered to rank 20.' }
  ];
  REALM_FIRSTS.forEach(function (F) { TITLES['title_' + F.id] = { id: 'title_' + F.id, name: F.name, zone: null, realm: true, from: 'first' }; F.title = 'title_' + F.id; });
  var REALM_FIRST_IDS = REALM_FIRSTS.map(function (F) { return F.id; });

  // market: every bag key but these is traded
  var MARKET_EXCLUDE = { burnt: 1, mark: 1, gtoken: 1, warbond: 1 };

  // guild orders (the Guild of Hands): what is asked for (bag kind + tier; n multiplier), sizes and pay by difficulty
  var ORDER_KINDS = [
    { kind: 'bar', n: 1 }, { kind: 'plank', n: 1 }, { kind: 'leather', n: 1 }, { kind: 'cloth', n: 1 }, { kind: 'food', n: 1 },
    { kind: 'dish', n: 0.75 }, { kind: 'pot', n: 0.75 }, { kind: 'ore', n: 1.5 }, { kind: 'log', n: 1.5 }, { kind: 'herb', n: 1.5 },
    { kind: 'fish', n: 1.5 }, { kind: 'skin', n: 1.5 }, { kind: 'gem', n: 0.25 }, { kind: 'might', n: 0.2 }, { kind: 'guard', n: 0.2 },
    { kind: 'swift', n: 0.2 }
  ];
  var ORDER_DIFF = [
    { id: 'plain', name: 'Plain', w: 0.5, n: 10, pay: 1.8, tokens: 2, standing: 10, hours: 8 },
    { id: 'sizeable', name: 'Sizeable', w: 0.35, n: 20, pay: 2.1, tokens: 4, standing: 20, hours: 16 },
    { id: 'grand', name: 'Grand', w: 0.15, n: 40, pay: 2.5, tokens: 7, standing: 35, hours: 24 }
  ];
  // standing with the Guild of Hands: points to reach a level and the perk it adds (perks add up)
  var STANDING = [
    { lvl: 0, name: 'Stranger', pts: 0, perk: {} },
    { lvl: 1, name: 'Known Face', pts: 100, perk: { coins: 0.05 }, text: '+5% coins from orders' },
    { lvl: 2, name: 'Trusted Hand', pts: 250, perk: { fee: -0.005 }, text: 'Market fee 0.5% lower' },
    { lvl: 3, name: 'Guild Friend', pts: 500, perk: { slots: 1 }, text: '+1 order on the board' },
    { lvl: 4, name: 'Guild Brother', pts: 900, perk: { tokens: 0.1 }, text: '+10% guild tokens from orders' },
    { lvl: 5, name: 'Guild Stalwart', pts: 1500, perk: { stock: 1 }, text: '+1 stock of everything at the Exchange' },
    { lvl: 6, name: 'Hallkeeper', pts: 2500, perk: { slots: 1 }, text: '+1 order on the board' },
    { lvl: 7, name: 'Honoured of the Guild', pts: 4000, perk: { fee: -0.005, coins: 0.05 }, text: 'Market fee 0.5% lower, +5% coins from orders' }
  ];

  // the Token Exchange: cur gtoken | warbond; stock a realm week (+ standing perk); give: {key, n} | {kind (tier = the
  // hero's), n} | {elixir} | {bag} | {offlineH} | {title} | {unlock} | {crate}; once: bought once ever; lvl: hero level
  var EXCHANGE = [
    { id: 'x_might', name: 'Might Elixir', cur: 'gtoken', cost: 6, stock: 5, give: { kind: 'might', n: 1 }, text: 'A Might Elixir of your tier.' },
    { id: 'x_guard', name: 'Bulwark Elixir', cur: 'gtoken', cost: 6, stock: 5, give: { kind: 'guard', n: 1 }, text: 'A Bulwark Elixir of your tier.' },
    { id: 'x_swift', name: 'Quicksilver Elixir', cur: 'gtoken', cost: 6, stock: 5, give: { kind: 'swift', n: 1 }, text: 'A Quicksilver Elixir of your tier.' },
    { id: 'x_pots', name: 'Satchel of Draughts', cur: 'gtoken', cost: 4, stock: 10, give: { kind: 'pot', n: 5 }, text: 'Five Healing Draughts of your tier.' },
    { id: 'x_gems', name: 'Pouch of Gems', cur: 'gtoken', cost: 8, stock: 5, give: { kind: 'gem', n: 6 }, text: 'Six gems of your tier.' },
    { id: 'x_ess', name: 'Vial of Essences', cur: 'gtoken', cost: 8, stock: 5, give: { kind: 'ess', n: 20 }, text: 'Twenty essences of your tier.' },
    { id: 'x_wyrd', name: 'Wyrdstone Shard', cur: 'gtoken', cost: 30, stock: 2, lvl: 50, give: { key: 'wyrd', n: 1 }, text: 'A Wyrdstone Shard for tempering past rank 10.' },
    { id: 'x_wyrd_w', name: 'Wyrdstone Shard', cur: 'warbond', cost: 20, stock: 2, lvl: 50, give: { key: 'wyrd', n: 1 }, text: 'A Wyrdstone Shard, from the war chest.' },
    { id: 'x_mark', name: 'Mason\'s Mark', cur: 'gtoken', cost: 35, stock: 1, give: { key: 'mark', n: 1 }, text: 'A builder\'s token for the house.' },
    { id: 'x_strap', name: 'Packmaker\'s Strap', cur: 'gtoken', cost: 60, stock: 1, give: { bag: 2 }, text: '+2 bag slots for good (up to +20).' },
    { id: 'x_hourglass', name: 'Wayfarer\'s Hourglass', cur: 'gtoken', cost: 80, stock: 1, give: { offlineH: 1 }, text: 'Time away counts 1 hour longer for good (up to +4 hours).' },
    { id: 'x_crate', name: 'Field Supply Crate', cur: 'warbond', cost: 15, stock: 3, give: { crate: 2 }, text: 'A war crate: coins, materials of your tier, a chance of an elixir or gear.' },
    { id: 'x_t_stalwart', name: 'Title: Steady Hand', cur: 'gtoken', cost: 150, stock: 1, once: true, give: { title: 'title_x_steadyhand' }, text: 'A title to wear under your name.' },
    { id: 'x_t_provisioner', name: 'Title: the Provisioner', cur: 'gtoken', cost: 300, stock: 1, once: true, give: { title: 'title_x_provisioner' }, text: 'A title to wear under your name.' },
    { id: 'x_t_banner', name: 'Title: Banner-Sworn', cur: 'warbond', cost: 120, stock: 1, once: true, give: { title: 'title_x_bannersworn' }, text: 'A title to wear under your name.' },
    { id: 'x_pet_ashwolf', name: 'Ash-Grey Coat', cur: 'warbond', cost: 200, stock: 1, once: true, give: { unlock: 'pet_ashwolf' }, text: 'A smoke-grey coat for a wolf companion (a look; any hero can keep it).' },
    { id: 'x_pet_frosthawk', name: 'Frost Plumage', cur: 'gtoken', cost: 250, stock: 1, once: true, give: { unlock: 'pet_frosthawk' }, text: 'Pale winter plumage for a hawk companion (a look; any hero can keep it).' }
  ];
  // Bounties (2026-12-24): hunts that keep coming, three on the board from hero level lvl on; rules.js "Bounties".
  // kills: foes an hour of roaming by hero level (balance.js), elites: elites an hour; a size is h hours of that (kills at most killMax) for so many guild
  // tokens; zones: the hero's band and one below it for `over` levels past its top (foes there still give 90% of their XP); every chestEvery-th pays a chest.
  // Swap: swapHours of D.coinHour, that much again for every swap of the real day.
  var BOUNTY = {
    lvl: 20, slots: 3, over: 3, stale: 5, killMax: 400, chestEvery: 5, mythic: 0.08, wyrdLvl: 60, swapHours: 5 / 60, goodsMin: 0.14,
    kills: [[20, 175], [30, 200], [50, 210], [70, 228], [100, 240]], elites: [[20, 58], [35, 68], [50, 80], [100, 92]],
    sizes: { short: { h: 1, tokens: 2 }, medium: { h: 2, tokens: 4 }, long: { h: 3.3, tokens: 6 } },
    kinds: {
      foe: { id: 'foe', name: 'Marked foe', w: 3, sizes: ['short', 'medium'] },
      zone: { id: 'zone', name: 'Any foe', w: 3, sizes: ['short', 'medium'] },
      elite: { id: 'elite', name: 'Elite', w: 2, sizes: ['short'] },
      rare: { id: 'rare', name: 'Rare beast', w: 2, tokens: 3 },   // (one beast: 1 in 200 while roaming, about an hour, now and then three)
      goods: { id: 'goods', name: 'Goods', w: 2.5, sizes: ['short', 'medium', 'long'], extra: 1 }   // (extra: a token for the goods themselves)
    }
  };
  function bountyRate(table, L) {
    var T = BOUNTY[table];
    for (var i = 1; i < T.length; i++) if (L <= T[i][0]) { var a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * Math.max(0, L - a[0]) / (b[0] - a[0]); }
    return T[T.length - 1][1];
  }
  TITLES.title_x_steadyhand = { id: 'title_x_steadyhand', name: 'Steady Hand', zone: null, realm: true, from: 'exchange' };
  TITLES.title_x_provisioner = { id: 'title_x_provisioner', name: 'the Provisioner', zone: null, realm: true, from: 'exchange' };
  TITLES.title_x_bannersworn = { id: 'title_x_bannersworn', name: 'Banner-Sworn', zone: null, realm: true, from: 'exchange' };
  var UNLOCKS = {
    pet_ashwolf: { id: 'pet_ashwolf', name: 'Ash-Grey Coat', pet: 'wolf', text: 'A smoke-grey wolf coat.' },
    pet_frosthawk: { id: 'pet_frosthawk', name: 'Frost Plumage', pet: 'hawk', text: 'Pale winter hawk plumage.' }
  };

  // the war effort: categories of goods (bag kinds), campaign names, the personal track (points in units U = the value
  // of 10 bars of the hero's tier at the campaign's start), crate grades, and the winner's mount per faction
  var WAR_CATS = {
    bars: { id: 'bars', name: 'Bars', kinds: ['bar'] }, planks: { id: 'planks', name: 'Planks', kinds: ['plank'] },
    leather: { id: 'leather', name: 'Leather', kinds: ['leather'] }, cloth: { id: 'cloth', name: 'Cloth', kinds: ['cloth'] },
    food: { id: 'food', name: 'Field rations', kinds: ['food', 'dish'] }, potions: { id: 'potions', name: 'Healing draughts', kinds: ['pot'] },
    hides: { id: 'hides', name: 'Hides', kinds: ['skin'] }, ore: { id: 'ore', name: 'Ore', kinds: ['ore'] },
    gems: { id: 'gems', name: 'Gems', kinds: ['gem'] }, elixirs: { id: 'elixirs', name: 'Elixirs', kinds: ['might', 'guard', 'swift'] },
    herbs: { id: 'herbs', name: 'Herbs', kinds: ['herb'] }, timber: { id: 'timber', name: 'Timber', kinds: ['log'] }
  };
  var WAR_CAT_IDS = ['bars', 'planks', 'leather', 'cloth', 'food', 'potions', 'hides', 'ore', 'gems', 'elixirs', 'herbs', 'timber'];
  var WAR_NAMES = ['The Ember Muster', 'The Long Winter Levy', 'The Saltroad Campaign', 'The Siege of Greyhold', 'The Border Fires',
    'The Iron Tithe', 'The March of Lanterns', 'The Thornwall Push', 'The Drowned Ford Levy', 'The Ashen Banner Call', 'The Rimewatch Muster',
    'The Hollow Crown War'];
  var WAR_TRACK = [
    { tier: 1, x: 1, crate: 1 }, { tier: 2, x: 3, crate: 1 }, { tier: 3, x: 6, crate: 2 }, { tier: 4, x: 10, crate: 2 },
    { tier: 5, x: 15, crate: 3 }, { tier: 6, x: 22, crate: 3 }, { tier: 7, x: 30, crate: 4 }, { tier: 8, x: 40, crate: 5 }
  ];
  var CRATES = [
    { grade: 1, name: 'Supply Crate', mats: 3, gear: 0.2, elixir: 0.3, wyrd: 0, rar: 'normal' },
    { grade: 2, name: 'Field Crate', mats: 6, gear: 0.35, elixir: 0.5, wyrd: 0, rar: 'normal' },
    { grade: 3, name: 'Quartered Crate', mats: 9, gear: 0.5, elixir: 0.6, wyrd: 0.1, rar: 'elite' },
    { grade: 4, name: 'Captain\'s Crate', mats: 12, gear: 0.75, elixir: 0.8, wyrd: 0.25, rar: 'elite' },
    { grade: 5, name: 'War Chest', mats: 15, gear: 1, elixir: 1, wyrd: 0.6, rar: 'rare' }
  ];
  var REALM_MOUNTS = {
    hearth: { id: 'war_hearth', name: 'Lamplit Destrier', faction: 'hearth', text: 'A barded grey warhorse with lanterns at the saddle, given to the Compact\'s best when a campaign is won.' },
    thorn: { id: 'war_thorn', name: 'Thornback Strider', faction: 'thorn', text: 'A long-legged thorn-hided strider, given to the Covenant\'s best when a campaign is won.' }
  };

  // daily tasks: 3 a real day picked by the date; n by the hero level; reward guild tokens (and coins)
  var DAILY = [
    { id: 'slay', text: 'Slay {n} foes in your level band\'s zones', n: 50, tokens: 2 },
    { id: 'elite', text: 'Slay {n} elites', n: 3, tokens: 3, lvl: 8 },
    { id: 'gather', text: 'Gather {n} materials', n: 60, tokens: 2 },
    { id: 'craft', text: 'Craft {n} things', n: 30, tokens: 2 },
    { id: 'order', text: 'Fill a guild order', n: 1, tokens: 3 },
    { id: 'market', text: 'Sell {n} goods on the market', n: 20, tokens: 2 },
    { id: 'coins', text: 'Earn {n} coins', n: 0, tokens: 2 },
    { id: 'war', text: 'Send goods to the war effort', n: 1, tokens: 3, war: true }
  ];

  // realm feed lines (our words): {who} {lvl} {beast} {line} {trade} {noun} {item} {n} {price} {faction} {cat} {pct}
  // {title} {thing}
  var FEED = {
    level: ['{who} reached level {lvl}.', '{who} is now level {lvl}.', 'Level {lvl} for {who}. Well climbed!', '{who} hit level {lvl} at last.'],
    rare: ['{who} slew the rare beast {beast}.', '{who} brought down {beast}!', '{beast} has fallen to {who}.', '{who} took a trophy from {beast}.'],
    line: ['{who} finished the questline {line}.', '{who} saw {line} through to the end.', '{line}: done, says {who}.'],
    trade: ['{who} became a level {lvl} {noun}.', '{who}\'s {trade} reached level {lvl}.', '{who} is a level {lvl} {noun} now.'],
    collect: ['{who} found {thing}!', '{who} is showing off {thing}.', '{thing} found its way to {who}.'],
    first: ['Realm first! {who} is the first to {thing} and now goes by {title}.'],
    sell: ['{who}: selling {n} {item}, {price} coins apiece.', '{who}: {n} {item} going cheap at {price} each.', '{who}: anyone need {item}? Have {n}, {price} each.',
      '{who}: clearing my bags, {n} {item} at {price}.'],
    buy: ['{who}: buying {item}, paying {price} each, up to {n}.', '{who}: looking for {n} {item}, {price} apiece.', '{who}: need {item} for an order, {price} each.'],
    price: ['{who}: {item} is up to {price} on the board. Who is buying it all?', '{who}: {item} down to {price}. Good time to stock up.'],
    chat: ['{who}: anyone else stuck on the elite in {zone}?', '{who}: tip for the new ones: eat before the big fights.', '{who}: the Guild of Hands board has a grand order up.',
      '{who}: just finished a long night shift of mining. My arms.', '{who}: does Trophy Hall stack with the Library? Asking for a friend.', '{who}: grats on the level ups tonight, all.',
      '{who}: {zone} is busy tonight.', '{who}: reminder: the Exchange restocks at the turn of the week.', '{who}: who keeps buying up every healing draught?',
      '{who}: looking for tips on tempering. Shards are so rare.', '{who}: back from a week away, what did I miss?', '{who}: good morning, realm.'],
    war: ['{who}: {faction} is at {pct}% on {cat}. Bring what you can!', '{who}: send {cat}! We are falling behind.', '{who}: just sent a cartload of {cat} to the front.',
      '{who}: {faction} leads on {cat}. Keep it up.', '{who}: two days left in {war}. Every crate counts.'],
    warStart: ['The call goes out: {war} has begun. Both factions gather {cats}.'],
    warEnd: ['{war} is over. {faction} carries the day.']
  };
  var TRADE_NOUNS = { mining: 'miner', woodcutting: 'woodcutter', herbalism: 'herbalist', fishing: 'fisher', skinning: 'skinner', smithing: 'smith',
    woodworking: 'woodworker', leatherworking: 'leatherworker', tailoring: 'tailor', alchemy: 'alchemist', cooking: 'cook', enchanting: 'enchanter',
    jewelcrafting: 'jeweller' };

  // leaderboards: hero level, each trade, and records
  var BOARDS = [{ id: 'level', name: 'Hero level' }].concat(TRADE_IDS.map(function (t) { return { id: t, name: TRADES[t].name, trade: true }; }),
    [{ id: 'rares', name: 'Rare beasts slain' }, { id: 'collection', name: 'Collectibles' }, { id: 'achievements', name: 'Achievement points' }]);

  // achievements: {id, cat, name, text, check, pts, title?}; check: {stat, n} | {trade, lvl} | {heroLvl} | {zone} |
  // {fn, n} (rules.js achHave)
  var ACH_CATS = [
    { id: 'combat', name: 'Combat' }, { id: 'level', name: 'Hero' }, { id: 'trades', name: 'Trades' }, { id: 'quests', name: 'Quests' },
    { id: 'collection', name: 'Collection' }, { id: 'wealth', name: 'Wealth' }, { id: 'realm', name: 'The realm' }, { id: 'house', name: 'House' },
    { id: 'talents', name: 'Talents' }, { id: 'tempering', name: 'Tempering' }, { id: 'explore', name: 'Exploration' }
  ];
  var ACHIEVEMENTS = [], ACH = {};
  var PTS = [5, 10, 25, 50, 100];
  function achAdd(id, cat, name, text, check, pts, title) {
    var a = { id: id, cat: cat, name: name, text: text, check: check, pts: pts };
    if (title) { a.title = 'title_' + id; TITLES[a.title] = { id: a.title, name: title, zone: null, realm: true, from: 'achievement' }; }
    ACHIEVEMENTS.push(a); ACH[id] = a;
  }
  function ladder(cat, base, check, steps, fmt) {
    steps.forEach(function (s, i) {
      var c = {}; for (var k in check) c[k] = check[k]; c.n = s[0];
      achAdd(base + '_' + s[0], cat, s[1], fmt.replace('{n}', String(s[0]).replace(/\B(?=(\d{3})+(?!\d))/g, ',')), c, s[3] || PTS[Math.min(4, i)], s[2]);
    });
  }
  ladder('combat', 'kills', { stat: 'kills' }, [[10, 'Blooded'], [100, 'Seasoned Blade'], [1000, 'A Thousand Fallen'], [10000, 'Scourge of the Wilds'],
    [100000, 'The Unrelenting', 'the Unrelenting']], 'Slay {n} foes.');
  ladder('combat', 'elites', { stat: 'elites' }, [[1, 'The Bigger They Come'], [10, 'Elite Hunter'], [100, 'Breaker of Champions'],
    [1000, 'Champion\'s Bane', 'Champion\'s Bane']], 'Slay {n} elites.');
  ladder('combat', 'rares', { stat: 'rares' }, [[1, 'Something Rare'], [10, 'Legend Hunter'], [50, 'Myth-Ender', 'the Myth-Ender', 50]], 'Slay {n} rare beasts.');
  ladder('combat', 'streak', { stat: 'bestStreak' }, [[25, 'On a Roll'], [100, 'Unbroken'], [500, 'Ceaseless', 'the Ceaseless']], 'Win {n} fights in a row.');
  achAdd('defeat_1', 'combat', 'Back on Your Feet', 'Lose a fight, and get up again.', { stat: 'defeats', n: 1 }, 5);
  [[10, 'Finding Your Feet'], [20, 'Road-Worn'], [30, 'Tested'], [40, 'Veteran'], [50, 'Halfway Up the Mountain'], [60, 'Battle-Hardened'],
    [70, 'Storied'], [80, 'Renowned'], [90, 'Living Legend'], [100, 'The Summit', 'of the Summit']].forEach(function (s, i) {
    achAdd('lvl_' + s[0], 'level', s[1], 'Reach hero level ' + s[0] + '.', { heroLvl: s[0] }, [5, 5, 10, 10, 25, 25, 25, 50, 50, 100][i], s[2]);
  });
  var TRADE_RANKS = [[10, 'Apprentice'], [25, 'Journeyman'], [50, 'Adept'], [75, 'Expert'], [100, 'Master']];
  TRADE_IDS.forEach(function (t) {
    var nn = TRADE_NOUNS[t], Nn = nn.charAt(0).toUpperCase() + nn.slice(1);
    TRADE_RANKS.forEach(function (r, i) {
      achAdd(t + '_' + r[0], 'trades', r[1] + ' ' + Nn, 'Bring ' + TRADES[t].name + ' to level ' + r[0] + '.', { trade: t, lvl: r[0] }, PTS[i], r[0] === 100 ? 'Master ' + Nn : null);
    });
  });
  ladder('quests', 'quests', { stat: 'quests' }, [[10, 'Errand-Runner'], [36, 'Road-Warden'], [72, 'Every Road Walked', null, 50]], 'Finish {n} quests.');
  ladder('quests', 'lines', { stat: 'questlines' }, [[1, 'A Story Told'], [5, 'Teller of Tales'], [9, 'Half the Map'], [18, 'Keeper of the Long Roads', 'Keeper of the Long Roads']],
    'Finish {n} questlines.');
  ladder('quests', 'bounties', { stat: 'bounties' }, [[10, 'Reader of the Board'], [50, 'Paid by the Head'], [200, 'No Trail Too Long', 'the Tireless Hunter']], 'Finish {n} bounties.');
  ladder('collection', 'coll', { fn: 'collected' }, [[1, 'Keepsake'], [10, 'Cabinet of Curios'], [25, 'Collector'], [40, 'Hoarder of Wonders', 'Hoarder of Wonders']],
    'Find {n} collectibles.');
  ladder('collection', 'mounts', { fn: 'mounts' }, [[1, 'Saddled'], [5, 'Stablemaster', 'the Stablemaster', 50]], 'Own {n} mounts (zone mounts and war mounts).');
  ladder('wealth', 'earned', { stat: 'coins' }, [[1000, 'Pocket Money'], [10000, 'Comfortable'], [100000, 'Well Off'], [1000000, 'Rich as a Dragon'],
    [10000000, 'Gold Beyond Counting', 'the Gilded']], 'Earn {n} coins in all.');
  achAdd('held_100000', 'wealth', 'Nest Egg', 'Hold 100,000 coins at once.', { fn: 'coinsHeld', n: 100000 }, 10);
  ladder('realm', 'orders', { stat: 'ordersFilled' }, [[1, 'Guild Hand'], [10, 'Reliable Supplier'], [50, 'Guild Pillar'], [200, 'Pride of the Guild', 'Pride of the Guild']],
    'Fill {n} guild orders.');
  ladder('realm', 'standing', { fn: 'standing' }, [[3, 'Known at the Hall', null, 10], [7, 'Honoured of the Guild', 'Honoured of the Guild', 50]], 'Reach guild standing {n}.');
  ladder('realm', 'sold', { stat: 'marketSold' }, [[1, 'First Sale'], [100, 'Stallholder'], [1000, 'Merchant Prince', 'Merchant Prince', 25]], 'Sell {n} goods on the market.');
  ladder('realm', 'exch', { stat: 'exchangeBought' }, [[1, 'Token Spender'], [25, 'Regular Customer']], 'Buy {n} things at the Token Exchange.');
  achAdd('war_turnin', 'realm', 'For the Banner', 'Send goods to a war effort.', { stat: 'warTurnIns', n: 1 }, 5);
  achAdd('war_tier8', 'realm', 'Filled the War Chest', 'Reach the top of a war effort\'s track.', { fn: 'warTier', n: 8 }, 25);
  ladder('realm', 'warwins', { stat: 'warWins' }, [[1, 'Victory'], [3, 'Thrice Victorious', 'the Victorious', 25]], 'Be on the winning side of {n} war efforts.');
  achAdd('realm_first', 'realm', 'First in the Realm', 'Claim a realm-first title.', { fn: 'realmFirsts', n: 1 }, 50);
  achAdd('daily_1', 'realm', 'Daily Bread', 'Finish a daily task.', { stat: 'dailyDone', n: 1 }, 5);
  ladder('realm', 'dstreak', { fn: 'dailyStreak' }, [[7, 'A Week of Toil', null, 10], [30, 'A Month of Toil', 'the Diligent', 50]], 'Finish every daily task {n} days running.');
  achAdd('rooms_1', 'house', 'A Roof Overhead', 'Build a house room.', { fn: 'rooms', n: 1 }, 5);
  ladder('house', 'roomlv', { fn: 'roomLevels' }, [[10, 'Homemaker', null, 10], [30, 'Lord of the Manor', null, 25], [56, 'Master of the House', 'Master of the House', 50]],
    'Build {n} room levels in all.');
  achAdd('vault_5', 'house', 'Strongroom', 'Raise the Vault to level 5.', { fn: 'vault', n: 5 }, 10);
  ladder('talents', 'tal', { fn: 'talentSpent' }, [[1, 'First Insight'], [10, 'Specialist'], [27, 'Fully Studied', null, 25]], 'Spend {n} talent points.');
  achAdd('respec_1', 'talents', 'Second Thoughts', 'Reset your talents.', { fn: 'resets', n: 1 }, 5);
  ladder('tempering', 'tmax', { fn: 'temperMax' }, [[1, 'Tempered'], [10, 'Well Honed'], [20, 'Flawless Edge', null, 25]], 'Temper a gear slot to rank {n}.');
  ladder('tempering', 'tall', { fn: 'temperAll' }, [[10, 'Steel Throughout', null, 25], [20, 'Tempered to Perfection', 'Tempered to Perfection', 100]], 'Temper all ten gear slots to rank {n}.');
  achAdd('tool_10', 'tempering', 'Keen Tools', 'Temper a gathering tool to rank 10.', { fn: 'toolMax', n: 10 }, 10);
  ZONES.forEach(function (Z) { achAdd('zone_' + Z.id, 'explore', 'Into ' + Z.name, 'Win a fight in ' + Z.name + '.', { zone: Z.id, n: 1 }, 5); });
  achAdd('zone_all', 'explore', 'Wanderer of Every Land', 'Win a fight in all 18 zones.', { fn: 'zones', n: 18 }, 50, 'the Wanderer');

  // the record book: lifetime bests (lower: smaller is better; live: counted in live play only)
  var RECORDS = [
    { id: 'bigHit', name: 'Biggest hit', unit: 'damage' },
    { id: 'fastestElite', name: 'Fastest elite kill', unit: 's', lower: true },
    { id: 'fastestRare', name: 'Fastest rare beast kill', unit: 's', lower: true },
    { id: 'streak', name: 'Longest winning streak', unit: 'fights' },
    { id: 'coinsHour', name: 'Most coins in an hour', unit: 'coins', live: true },
    { id: 'killsHour', name: 'Most kills in an hour', unit: 'kills', live: true },
    { id: 'richest', name: 'Most coins held', unit: 'coins' },
    { id: 'bigSale', name: 'Biggest market sale', unit: 'coins' },
    { id: 'dailyStreak', name: 'Longest daily streak', unit: 'days' },
    { id: 'warPoints', name: 'Most sent to one war effort', unit: 'points' }
  ];

  // ---- v1 save migration tables ---------------------------------------------------
  // v1 had these exact class, people, zone, tier and item ids; all are kept, so v1 -> v2 only adds fields
  // (see rules.js migrate). Listed so the migration test can check every v1 id still resolves.
  var V1 = { classes: ['warden', 'purse', 'pyro', 'stalker'], peoples: ['human', 'dwarf', 'orc'],
    zones: ['bramblewood', 'delvings', 'fen', 'barrows'], tiers: 5, slots: ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet'],
    tools: ['pick', 'harpoon'], trades: ['mining', 'fishing', 'smithing', 'cooking'] };

  var DATA = {
    CONST: CONST, TIERS: TIERS, GEAR: GEAR, RARITIES: RARITIES, RARITY_WEIGHTS: RARITY_WEIGHTS,
    SALVAGE_BARS: SALVAGE_BARS, SALVAGE_ESS: SALVAGE_ESS, AFFIXES: AFFIXES, AFFIX_IDS: AFFIX_IDS, SLOTS: SLOTS, BASES: BASES,
    SLOT_BASES: SLOT_BASES, ARMOUR_SLOTS: ARMOUR_SLOTS, FAMILIES: FAMILIES, FAMILY_IDS: FAMILY_IDS,
    CLASSES: CLASSES, CLASS_IDS: CLASS_IDS, PEOPLES: PEOPLES, PEOPLE_IDS: PEOPLE_IDS, FACTIONS: FACTIONS, FACTION_IDS: FACTION_IDS,
    PETS: PETS, PET_IDS: PET_IDS, SPIRIT: SPIRIT,
    MATS: MATS, FOODS: FOODS, POTIONS: POTIONS, ELIXIRS: ELIXIRS, ELIXIR_KINDS: ELIXIR_KINDS, ELIXIR_IDS: ELIXIR_IDS,
    GOODS: GOODS, ZONES: ZONES, BANDS: BANDS, COLLECTIBLES: COLLECTIBLES, TRADES: TRADES, TRADE_IDS: TRADE_IDS, TOOLS: TOOLS, TOOL_IDS: TOOL_IDS,
    NODES: NODES, RECIPES: RECIPES, ENCHANTS: ENCHANTS, GUIDE: GUIDE, V1: V1,
    QUESTS: QUESTS, QUESTLINES: QUESTLINES, TITLES: TITLES, TALENTS: TALENTS, TALENT_NODES: TALENT_NODES, TALENT_FX: TALENT_FX,
    ROOMS: ROOMS, ROOM_IDS: ROOM_IDS, ROOM_REQ: ROOM_REQ,
    RIVAL_NAMES: RIVAL_NAMES, RIVAL_FAMILIES: RIVAL_FAMILIES, RIVAL_KINDS: RIVAL_KINDS, RIVAL_KIND_IDS: RIVAL_KIND_IDS,
    RIVAL_LVL_HOURS: RIVAL_LVL_HOURS, RIVAL_TRADE_HOURS: RIVAL_TRADE_HOURS, RIVAL_SHARES: RIVAL_SHARES,
    REALM_FIRSTS: REALM_FIRSTS, REALM_FIRST_IDS: REALM_FIRST_IDS, MARKET_EXCLUDE: MARKET_EXCLUDE, ORDER_KINDS: ORDER_KINDS, ORDER_DIFF: ORDER_DIFF,
    STANDING: STANDING, EXCHANGE: EXCHANGE, BOUNTY: BOUNTY, bountyRate: bountyRate, UNLOCKS: UNLOCKS, WAR_CATS: WAR_CATS, WAR_CAT_IDS: WAR_CAT_IDS, WAR_NAMES: WAR_NAMES, WAR_TRACK: WAR_TRACK,
    CRATES: CRATES, REALM_MOUNTS: REALM_MOUNTS, DAILY: DAILY, FEED: FEED, TRADE_NOUNS: TRADE_NOUNS, BOARDS: BOARDS,
    ACH_CATS: ACH_CATS, ACHIEVEMENTS: ACHIEVEMENTS, ACH: ACH, RECORDS: RECORDS,
    foeInterval: foeInterval, tierFor: tierFor, gearAt: gearAt, affixScale: affixScale, enchValue: enchValue, bandGoods: bandGoods,
    temperCost: temperCost, temperToolCost: temperToolCost, temperLvlFor: temperLvlFor, temperToolLvlFor: temperToolLvlFor, roomCost: roomCost,
    coinHour: coinHour, MASTERS: MASTERS
  };

  if (typeof window !== 'undefined') window.AFK_DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})();
