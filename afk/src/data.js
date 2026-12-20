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
    saveVersion: 2,
    maxLevel: 100,          // hero and trade level cap

    // XP to the next level: round(xpA * L^xpP + xpB + xpC * max(0, L - xpL)^xpQ)
    // (v1: 31 * L^2.33 + 185 to level 20; the second term is the slow endgame)
    xpA: 24, xpP: 2.33, xpB: 100, xpC: 0.5, xpL: 20, xpQ: 3.0,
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
    // people perks
    humanHp: 0.04, humanPow: 0.04, humanSell: 0.10,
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
    gemChance: 0.05,        // mining: a gem of the vein's tier
    elixirTime: 3600,

    // loot
    gearChance: 0.06, eliteGearChance: 0.75, rareGearChance: 1,
    goodsChance: 0.5,       // a normal foe: its main good (70% of this) or another zone good (30%)
    essChance: 0.04, eliteEssChance: 0.5,
    coinMin: [1, 1], coinMax: [3, 2],   // coins: [a + b*F] .. [c + d*F], x eliteCoins / rareCoins
    eliteCoins: 3,
    mountChance: 0.000002,  // a zone's mount-like collectible from a normal foe (0.0002%)
    eliteTrophy: 0.005, eliteMount: 0.00002, rareTrophy: 0.25, rareMount: 0.02,

    // offline
    // (a stretch also ends at a level-up, but lasts at least offlineMinStretch)
    offlineCap: 12 * 3600, offlineChunk: 1200, offlineSample: 600, offlineMinStretch: 60,

    // misc
    bagSize: 40, logSize: 100, queueMax: 4,
    maxStepIter: 200000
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

  // ---- Classes and peoples -----------------------------------------------------
  // pow: class power multiplier; dmg: class multiplier on all the hero's damage (tuning knobs that even out kills per
  // hour across the kits). fam: armour family worn best. peoples: who may play it. look: DC3D.CLASSES key.
  var ALL_P = ['human', 'dwarf', 'gnome', 'halfling', 'orc', 'woodelf', 'tiefling', 'dragonborn'];
  function but() { var x = [].slice.call(arguments); return ALL_P.filter(function (p) { return x.indexOf(p) < 0; }); }
  var CLASSES = {
    warden:  { id: 'warden', name: 'Shieldwarden', look: 'Fighter', weapon: 'sword', offhand: 'shield', fam: 'metal', hp: 1.20, pow: 1, dmg: 1.41, peoples: ALL_P,
      role: 'Sword and shield', line: 'Stands in front and takes the blows.',
      perks: ['+20% health, takes 12% less damage', 'Every 4th swing is a Shield Slam: x1.8 damage, staggers the foe', 'Can raise a shield to block'] },
    purse:   { id: 'purse', name: 'Cutpurse', look: 'Rogue', weapon: 'dagger', offhand: 'dirk', fam: 'hide', hp: 1.00, pow: 1, dmg: 1.00, peoples: but('dragonborn'),
      role: 'Twin daggers', line: 'Quick blades, lucky strikes, open veins.',
      perks: ['+12% critical chance', 'Twin Knives: the off-hand dirk strikes on its own rhythm for 40%', 'The first strike of every fight crits; every 3rd hit bleeds'] },
    pyro:    { id: 'pyro', name: 'Pyromancer', look: 'Wizard', weapon: 'staff', offhand: 'censer', fam: 'cloth', hp: 0.90, pow: 1, dmg: 1.045, caster: true, peoples: ALL_P,
      role: 'Staff and censer', line: 'Fire that grows hotter the longer a fight lasts.',
      perks: ['Casts fire for 8 mana; Kindling adds +6% fire a cast (up to 5)', 'Every 5th cast is Cinderfall: x2.4 damage', 'Mana Veil: above half mana, 20% of each hit comes off mana', '-10% health'] },
    stalker: { id: 'stalker', name: 'Stalker', look: 'Ranger', weapon: 'bow', offhand: 'quiver', fam: 'hide', hp: 1.00, pow: 1, dmg: 0.69, pet: true, peoples: but('gnome'),
      role: 'Bow, quiver and beast', line: 'Shoots first, shoots often, and never hunts alone.',
      perks: ['+10% haste, +6% evasion', 'Two free shots while the foe closes in', 'Every 4th shot is an Aimed Shot: x2 damage, never misses', 'A companion beast fights at your side on its own rhythm'] },
    lantern: { id: 'lantern', name: 'Lanternbearer', look: 'Cleric', weapon: 'mace', offhand: 'relic', fam: 'metal', hp: 1.15, pow: 1, dmg: 1.29, caster: true, peoples: but('tiefling'),
      role: 'Mace and holy relic', line: 'Carries a light into the dark, and mends what the dark breaks.',
      perks: ['+15% health, takes 8% less damage', 'Mending Light: below half health, a quarter of the mana heals 20% of health (8 s apart)', 'Every 3rd swing is a Smite: x1.6, never misses'] },
    vow:     { id: 'vow', name: 'Vowblade', look: 'Paladin', weapon: 'hammer', offhand: 'shield', fam: 'metal', hp: 1.10, pow: 1, dmg: 1.36, peoples: ['human', 'dwarf', 'halfling', 'orc', 'dragonborn'],
      role: 'Warhammer and shield', line: 'Sworn to finish every fight it starts.',
      perks: ['Vow of Mercy: heals 8% of the damage it deals', 'Aegis: once a fight, below 40% health, a ward soaks 25% of health', 'Every 5th swing is a Judgement: x2.2 damage', 'Can raise a shield to block'] },
    reaver:  { id: 'reaver', name: 'Bloodreaver', look: 'Barbarian', weapon: 'greataxe', offhand: null, fam: 'hide', hp: 1.15, pow: 1, dmg: 1.06, peoples: but('gnome', 'halfling'),
      role: 'Greataxe, two hands', line: 'Grows deadlier with every wound.',
      perks: ['+15% health; a two-handed greataxe (no off-hand)', 'Blood Rage: up to +50% damage as health falls', 'Every 3rd swing is a Sundering Blow: x1.5, and the foe\'s armour drops 30% for the fight'] },
    hex:     { id: 'hex', name: 'Hexbinder', look: 'Warlock', weapon: 'wand', offhand: 'grimoire', fam: 'cloth', hp: 0.90, pow: 1, dmg: 0.955, caster: true, peoples: but('dwarf', 'halfling'),
      role: 'Wand, grimoire and spirit', line: 'Curses that eat at the foe, and a bound spirit that never tires.',
      perks: ['Casts for 6 mana; each cast lays a Withering Hex: 25% more over 5 s', 'A Bound Spirit strikes on its own 3 s rhythm', 'Soul Siphon: 30% of hex damage heals you', '-10% health'] }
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

  var FACTIONS = {
    hearth: { id: 'hearth', name: 'The Hearthward Compact', line: 'Towns, roads and guild halls: the old peoples who keep the lamps lit.',
      peoples: ['human', 'dwarf', 'gnome', 'halfling'] },
    thorn:  { id: 'thorn', name: 'The Thornmarch Covenant', line: 'Wild-born and fire-blooded, sworn to the borderlands no crown can hold.',
      peoples: ['orc', 'woodelf', 'tiefling', 'dragonborn'] }
  };
  var FACTION_IDS = ['hearth', 'thorn'];
  // race: DC3D hero race
  var PEOPLES = {
    human:      { id: 'human', name: 'Human', race: 'Human', faction: 'hearth', line: 'Sturdy all-rounders and shrewd traders.',
      perks: ['+4% health and +4% power', 'Merchants pay 10% more'] },
    dwarf:      { id: 'dwarf', name: 'Dwarf', race: 'Dwarf', faction: 'hearth', line: 'Stubborn in a fight, at home under the rock.',
      perks: ['+5% block chance, even without a shield', 'Ore Sense: 8% chance of a second ore'] },
    gnome:      { id: 'gnome', name: 'Gnome', race: 'Gnome', faction: 'hearth', line: 'Small, sharp and always taking something apart.',
      perks: ['Clever Strikes: critical hits deal x1.8 instead of x1.6', 'Tinker: crafting is 8% faster'] },
    halfling:   { id: 'halfling', name: 'Halfling', race: 'Halfling', faction: 'hearth', line: 'Lucky, well fed and hard to pin down.',
      perks: ['Lucky: +3% critical chance; food and potions heal 25% more', 'Hearth Cook: burns food half as often'] },
    orc:        { id: 'orc', name: 'Half-Orc', race: 'Half-Orc', faction: 'thorn', line: 'Hardest to put down when hurt the worst.',
      perks: ['Below 30% health, +15% power; rests back 40% of health between fights', 'Butcher\'s Eye: 8% chance of a second hide'] },
    woodelf:    { id: 'woodelf', name: 'Wood Elf', race: 'Wood Elf', faction: 'thorn', line: 'Quiet feet and old knowledge of green things.',
      perks: ['Fleetfoot: +5% evasion', 'Herb Lore: 8% chance of a second herb or fibre'] },
    tiefling:   { id: 'tiefling', name: 'Tiefling', race: 'Tiefling', faction: 'thorn', line: 'Fire in the blood, and a gift for dangerous mixtures.',
      perks: ['Hellblood: +4% damage', 'Brewer: 10% chance of a second potion or elixir'] },
    dragonborn: { id: 'dragonborn', name: 'Dragonborn', race: 'Dragonborn', faction: 'thorn', line: 'Scaled, proud, and born with a furnace in the chest.',
      perks: ['Dragon Breath: the first strike of each fight is followed by a gout of flame for 30% of a strike (never misses)', 'Forgeheart: 8% chance smithing and jewelcrafting keep their materials'] }
  };
  var PEOPLE_IDS = ['human', 'dwarf', 'gnome', 'halfling', 'orc', 'woodelf', 'tiefling', 'dragonborn'];

  // ---- Trades ---------------------------------------------------------------------
  var TRADES = {
    mining:         { id: 'mining', name: 'Mining', kind: 'gather', tool: 'pick', group: 'gathering', text: 'Break ore (and now and then a gem) from the veins.' },
    woodcutting:    { id: 'woodcutting', name: 'Woodcutting', kind: 'gather', tool: 'axe', group: 'gathering', text: 'Fell trees for logs; woodworkers plane them into planks.' },
    herbalism:      { id: 'herbalism', name: 'Herbalism', kind: 'gather', tool: 'sickle', group: 'gathering', text: 'Pick herbs for potions and dishes, and fibre plants for cloth.' },
    fishing:        { id: 'fishing', name: 'Fishing', kind: 'gather', tool: 'harpoon', group: 'gathering', text: 'Spear fish in the pools for the cook.' },
    skinning:       { id: 'skinning', name: 'Skinning', kind: 'gather', tool: 'knife', group: 'gathering', text: 'Hunt the wild grounds for hides; leatherworkers tan them.' },
    smithing:       { id: 'smithing', name: 'Smithing', kind: 'craft', group: 'crafting', text: 'Smelt ore into bars; forge blades, maces, plate and tools.' },
    woodworking:    { id: 'woodworking', name: 'Woodworking', kind: 'craft', group: 'crafting', text: 'Plane logs into planks; make bows, staves, wands, shields and harpoons.' },
    leatherworking: { id: 'leatherworking', name: 'Leatherworking', kind: 'craft', group: 'crafting', text: 'Tan hides into leather; stitch leather armour and quivers.' },
    tailoring:      { id: 'tailoring', name: 'Tailoring', kind: 'craft', group: 'crafting', text: 'Weave fibre into cloth; sew robes and grimoires.' },
    alchemy:        { id: 'alchemy', name: 'Alchemy', kind: 'craft', group: 'crafting', text: 'Brew healing draughts for fights and elixirs that last an hour.' },
    cooking:        { id: 'cooking', name: 'Cooking', kind: 'craft', group: 'crafting', text: 'Grill fish, and bake herbed dishes that heal more.' },
    enchanting:     { id: 'enchanting', name: 'Enchanting', kind: 'craft', group: 'crafting', text: 'Bind essences into a gear slot for a lasting small edge.' },
    jewelcrafting:  { id: 'jewelcrafting', name: 'Jewelcrafting', kind: 'craft', group: 'crafting', text: 'Set gems in rings and amulets.' }
  };
  var TRADE_IDS = ['mining', 'woodcutting', 'herbalism', 'fishing', 'skinning',
    'smithing', 'woodworking', 'leatherworking', 'tailoring', 'alchemy', 'cooking', 'enchanting', 'jewelcrafting'];
  var TOOLS = {
    pick:    { id: 'pick', name: 'Pickaxe', trade: 'mining', maker: 'smithing', mat: 'ore' },
    axe:     { id: 'axe', name: 'Felling Axe', trade: 'woodcutting', maker: 'smithing', mat: 'ore' },
    sickle:  { id: 'sickle', name: 'Sickle', trade: 'herbalism', maker: 'smithing', mat: 'ore' },
    harpoon: { id: 'harpoon', name: 'Harpoon', trade: 'fishing', maker: 'woodworking', mat: 'ore' },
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
    MATS['gem' + t]     = { name: T.gem, tier: t, value: v(5, 8), kind: 'gem' };
    MATS['ess' + t]     = { name: T.ess + ' Essence', tier: t, value: v(4, 6), kind: 'essence' };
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
      add({ id: b + t, trade: B.trade, lvl: lvlAt(t, off), ins: insFor(B.ins, t), base: b, name: B.fmt.replace('%', T[B.mat]) });
    });
    // tools
    TOOL_IDS.forEach(function (k) {
      var To = TOOLS[k];
      add({ id: k + t, trade: To.maker, lvl: lvlAt(t, 0), ins: To.maker === 'woodworking' ? mk('plank' + t, 2, 'bar' + t, 1) : mk('bar' + t, 2),
        tool: k, name: T.ore + ' ' + To.name });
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
    SLOTS.forEach(function (sl) {
      var En = ENCHANTS[sl], n = 2 + Math.floor(i / 4);
      add({ id: 'ench_' + sl + '_' + t, trade: 'enchanting', lvl: lvlAt(t, En.off), ins: mk('ess' + t, n, g[(i + 1) % g.length], 1),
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
      text: 'Smith a piece of copper armour (boots and gauntlets take one bar) and put it on.' },
    { id: 'fish', title: 'A line in the water', page: 'fishing', reward: 15, check: { got: 'fish1', n: 10 },
      text: 'Catch 10 Raw Minnow at the Minnow Pool.' },
    { id: 'cook', title: 'Supper over coals', page: 'cooking', reward: 20, check: { made: 'food1', n: 5 },
      text: 'Grill 5 Minnow. Food keeps your hero standing in longer fights.' },
    { id: 'lvl4', title: 'Seasoned', page: 'combat', reward: 40, check: { heroLvl: 4 },
      text: 'Fight on until your hero reaches level 4.' },
    { id: 'elite', title: 'Better than Common', page: 'combat', reward: 75, check: { any: [{ stat: 'elites', n: 1 }, { rarity: 1 }] },
      text: 'Slay an elite, or wear a Fine (green) item or better: smiths make them too.' }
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
    foeInterval: foeInterval, tierFor: tierFor, gearAt: gearAt, affixScale: affixScale, enchValue: enchValue, bandGoods: bandGoods
  };

  if (typeof window !== 'undefined') window.AFK_DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})();
