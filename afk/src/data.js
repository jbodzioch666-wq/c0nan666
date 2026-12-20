/* ==========================================================================
 * DEPTHCRAWL AFK - data.js  (tables and tunable numbers; no DOM, no THREE)
 * ==========================================================================
 * Classic script: sets window.AFK_DATA in the browser and module.exports
 * under Node. Every tunable number lives in CONST (or in the small per-tier
 * tables next to it) so the balance simulator (test/balance.js) can tune them.
 * The rules (rules.js) never read m3d.js: the zone foe tables below copy the
 * roster key, level, name, kit and size of each Depthcrawl creature, and
 * test/rules.test.js checks them against DC3D.ROSTERS / DC3D.EXTRAS.
 * ========================================================================== */
(function () {
  'use strict';

  // ---- Tunable constants ------------------------------------------------------
  // Values marked "design" are the CLAUDE.md first tuning; the rest were set by
  // test/balance.js (see CLAUDE.md "Design" for the final numbers and why).
  var CONST = {
    saveVersion: 1,
    maxLevel: 20,           // hero and trade level cap of the core slice

    // XP to the next level: round(xpA * L^xpP) + xpB   (design: 80 * L^1.9, no xpB)
    xpA: 31, xpP: 2.33, xpB: 185,
    // XP from a foe of level F: foeXpBase + foeXpPerLvl * F, x eliteXp for an elite
    foeXpBase: 8, foeXpPerLvl: 5, eliteXp: 3,
    // level-gap scale when L > F + gapFree: clamp(1 - gapStep*(L - F - gapFree), gapMin, gapMax)
    gapFree: 2, gapStep: 0.1, gapMin: 0.2, gapMax: 1.2,

    // hero base
    heroHpBase: 50, heroHpPerLvl: 14,
    heroPowBase: 3.4, heroPowPerLvl: 1.6,   // design: 3 + 1.4L
    manaBase: 40, manaPerLvl: 6, manaRegen: 0.04,  // regen: share of max per second in a fight
    castCost: 8, emptyStaff: 0.5,                   // a staff swing without mana hits for half

    // swings
    powerDivisor: 2.5,      // damage = roll + power * weapon interval / powerDivisor
    baseHit: 0.90, hitPerLvl: 0.02, hitMin: 0.50, hitMax: 0.98,
    baseCrit: 0.05, critMult: 1.6,
    blockReduce: 0.30,      // a blocked hit loses 30%
    armK: 40, armPerLvl: 12, armCap: 0.75,   // reduction = A / (A + armK + armPerLvl * attacker level)

    // foes of level F
    foeHpBase: 60, foeHpLin: 12, foeHpSq: 1.2,   // design: 35 + 16F + 1.2F^2
    foeDminBase: 2, foeDminLvl: 1.5, foeDmaxBase: 4, foeDmaxLvl: 2.2,
    foeDmgMult: 0.65,       // global scale on foe damage (design: 1)
    foeArmPerLvl: 5,
    foeRefInterval: 2.5,    // foe damage is scaled by interval / foeRefInterval (same dps for fast and slow kinds)
    eliteHp: 2.8, eliteDmg: 1.3,
    eliteChance: 0.05,      // per spawn, task elite mode 'auto'
    eliteFromTop: 1,        // ...once the hero is at least (zone max - eliteFromTop)
    foeSpread: [0.2, 0.6, 0.2],  // chance of a foe one level below / even / one above the hero (clamped to the zone)

    // fight flow
    approachTime: 2.5,      // the foe walks in
    firstSwing: 0.4,        // hero's first swing after the approach
    foeFirstSwing: 0.6,     // share of the foe interval before its first swing
    restTime: 3, restPct: 0.25, restEatBelow: 0.60,
    eatInFightBelow: 0.35, eatCd: 5, eatDelay: 1.0,
    recoverTime: 15,
    idleRegen: 0.02,        // share of max HP and mana a second while idle, gathering or crafting
    lootTime: 0.8,          // pause after a kill (loot event) before resting

    // class perks
    wardenHp: 1.20, wardenTaken: 0.88, slamEvery: 4, slamMult: 1.8, slamDelay: 0.6,
    purseCrit: 0.12, offInterval: 1.7, offShare: 0.40, bleedEvery: 3, bleedShare: 0.30, bleedTime: 4,
    pyroHp: 0.90, kindleStep: 0.06, kindleMax: 5, cinderEvery: 5, cinderMult: 2.4, veilShare: 0.20,
    stalkHaste: 0.10, stalkEva: 0.06, freeShots: 2, aimedEvery: 4, aimedMult: 2.0,
    // people perks
    humanHp: 0.04, humanPow: 0.04, humanSell: 0.10,
    dwarfBlock: 0.05, dwarfOre: 0.08,
    orcRageBelow: 0.30, orcRage: 0.15, orcRest: 0.40,

    // trades
    gatherTime: 3, craftTime: 4, toolMult: 0.9, tradeSpeedPerLvl: 0.01,
    gatherXp: 0.20,         // trade xp per gather = gatherXp * foe xp of the node's level
    craftXp: 0.12,          // trade xp per craft  = craftXp * foe xp of the recipe level * (1 + inputs)
    burnBase: 0.30, burnPerLvl: 0.03,

    // loot
    gearChance: 0.06, eliteGearChance: 0.75,
    goodsChance: 0.5,
    coinMin: [1, 1], coinMax: [3, 2],   // coins: [a + b*F] .. [c + d*F], x eliteCoins
    eliteCoins: 3,

    // offline
    offlineCap: 12 * 3600, offlineChunk: 1200, offlineSample: 600,   // each 20 min chunk: sample 10 min, grant rate x 20 min

    // misc
    bagSize: 40, logSize: 100, queueMax: 4,
    maxStepIter: 200000
  };

  // ---- Tiers ------------------------------------------------------------------
  var TIERS = [
    { t: 1, lvl: 1,  ore: 'Copper',      fish: 'Minnow' },
    { t: 2, lvl: 5,  ore: 'Iron',        fish: 'Trout' },
    { t: 3, lvl: 10, ore: 'Blacksteel',  fish: 'Pike' },
    { t: 4, lvl: 15, ore: 'Moonsilver',  fish: 'Eel' },
    { t: 5, lvl: 20, ore: 'Dragonglass', fish: 'Deepfin' }
  ];

  // Per-tier gear base numbers (before rarity). wDps: weapon damage per second of
  // interval (avg roll = wDps * interval, min/max = avg * (1 -/+ wSpread)).
  // armour: total of the five armour pieces plus the shield at this tier.
  var GEAR = {
    wDps:   [1.84, 5.06, 9.66, 15.53, 23],
    wSpread: 0.2,
    armour: [24, 70, 150, 255, 380],
    // share of the tier armour on each slot (shield's share is on top: wardens wear more)
    armShare: { head: 0.18, chest: 0.32, legs: 0.24, hands: 0.13, feet: 0.13, offhand: 0.30 },
    shieldBlock: 0.15,
    censerMana: [10, 18, 28, 40, 54],
    censerPow:  [0.8, 2, 3.6, 5.6, 8],
    quiverAcc:  0.02,
    quiverPow:  [0.8, 2, 3.6, 5.6, 8],
    dirkShare:  1.0,         // off-hand dirk roll = dirkShare * dagger roll of its tier at 1.7 s
    value: [6, 20, 55, 120, 240]   // merchant price of a Common item of the tier
  };

  var RARITIES = [
    { id: 0, name: 'Common',   mult: 1.00, affixes: 0, value: 1.0 },
    { id: 1, name: 'Fine',     mult: 1.15, affixes: 0, value: 1.6 },
    { id: 2, name: 'Superior', mult: 1.35, affixes: 1, value: 2.6 },
    { id: 3, name: 'Heroic',   mult: 1.60, affixes: 2, value: 4.5 },
    { id: 4, name: 'Mythic',   mult: 2.00, affixes: 3, value: 8.0 }
  ];
  // drop rarity weights (normal foe, elite)
  var RARITY_WEIGHTS = { normal: [60, 28, 9, 2.5, 0.5], elite: [0, 40, 40, 16, 4] };
  // salvage: bars of the item's tier per rarity
  var SALVAGE_BARS = [1, 1, 2, 3, 4];

  // Affixes: value range at tier t = [lo, hi] * scale[t-1]
  var AFFIXES = {
    power:    { name: 'Power',    lo: 0.6, hi: 1.0,  scale: [1.2, 2.5, 4.2, 6.2, 8.5] },
    hp:       { name: 'Health',   lo: 0.6, hi: 1.0,  scale: [8, 18, 32, 50, 72] },
    armour:   { name: 'Armour',   lo: 0.6, hi: 1.0,  scale: [5, 14, 30, 50, 75] },
    crit:     { name: 'Crit',     lo: 0.6, hi: 1.0,  scale: [0.03, 0.035, 0.04, 0.045, 0.05] },
    haste:    { name: 'Haste',    lo: 0.6, hi: 1.0,  scale: [0.03, 0.035, 0.04, 0.045, 0.05] },
    accuracy: { name: 'Accuracy', lo: 0.6, hi: 1.0,  scale: [0.02, 0.025, 0.03, 0.035, 0.04] },
    evasion:  { name: 'Evasion',  lo: 0.6, hi: 1.0,  scale: [0.02, 0.025, 0.03, 0.035, 0.04] },
    block:    { name: 'Block',    lo: 0.6, hi: 1.0,  scale: [0.03, 0.035, 0.04, 0.045, 0.05] }
  };
  var AFFIX_IDS = ['power', 'hp', 'armour', 'crit', 'haste', 'accuracy', 'evasion', 'block'];

  // ---- Item bases ---------------------------------------------------------------
  // kind: weapon type or armour piece. Names are "<Metal> <noun>" (fmt replaces %).
  var SLOTS = ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet'];
  var BASES = {
    sword:   { slot: 'weapon',  cls: 'warden',  interval: 2.4, fmt: '% Sword',       bars: 3 },
    dagger:  { slot: 'weapon',  cls: 'purse',   interval: 1.7, fmt: '% Dagger',      bars: 2 },
    staff:   { slot: 'weapon',  cls: 'pyro',    interval: 2.8, fmt: '%-shod Staff',  bars: 2 },
    bow:     { slot: 'weapon',  cls: 'stalker', interval: 2.6, fmt: '%-tipped Bow',  bars: 2 },
    shield:  { slot: 'offhand', cls: 'warden',  fmt: '% Shield',       bars: 3 },
    dirk:    { slot: 'offhand', cls: 'purse',   fmt: '% Off-hand Dirk', bars: 1 },
    censer:  { slot: 'offhand', cls: 'pyro',    fmt: '% Censer',       bars: 2 },
    quiver:  { slot: 'offhand', cls: 'stalker', fmt: '%-banded Quiver', bars: 1 },
    helm:    { slot: 'head',  fmt: '% Helm',      bars: 2 },
    hauberk: { slot: 'chest', fmt: '% Hauberk',   bars: 4 },
    greaves: { slot: 'legs',  fmt: '% Greaves',   bars: 3 },
    gloves:  { slot: 'hands', fmt: '% Gauntlets', bars: 1 },
    boots:   { slot: 'feet',  fmt: '% Boots',     bars: 1 }
  };
  var SLOT_BASES = { head: 'helm', chest: 'hauberk', legs: 'greaves', hands: 'gloves', feet: 'boots' };

  // ---- Classes and peoples -----------------------------------------------------
  // pow: class power multiplier; dmg: class multiplier on all the hero's damage. Both are
  // tuning knobs (the design only scales HP) that even out kills per hour across the kits.
  var CLASSES = {
    warden:  { id: 'warden',  name: 'Shieldwarden', look: 'fighter', weapon: 'sword',  offhand: 'shield', hp: 1.20, pow: 1.00, dmg: 1.37 },
    purse:   { id: 'purse',   name: 'Cutpurse',     look: 'rogue',   weapon: 'dagger', offhand: 'dirk',   hp: 1.00, pow: 1.00, dmg: 1.00 },
    pyro:    { id: 'pyro',    name: 'Pyromancer',   look: 'wizard',  weapon: 'staff',  offhand: 'censer', hp: 0.90, pow: 1.00, dmg: 1.00, caster: true },
    stalker: { id: 'stalker', name: 'Stalker',      look: 'ranger',  weapon: 'bow',    offhand: 'quiver', hp: 1.00, pow: 1.00, dmg: 0.81 }
  };
  var CLASS_IDS = ['warden', 'purse', 'pyro', 'stalker'];
  var PEOPLES = {
    human: { id: 'human', name: 'Human' },
    dwarf: { id: 'dwarf', name: 'Dwarf' },
    orc:   { id: 'orc',   name: 'Half-Orc' }
  };
  var PEOPLE_IDS = ['human', 'dwarf', 'orc'];

  // ---- Materials, foods, goods ------------------------------------------------
  // Bag keys: ore1..ore5, bar1..bar5, fish1..fish5, food1..food5, burnt, goods ids.
  var MATS = {};
  var FOODS = {};
  var FOOD_HEAL = [40, 90, 160, 250, 360];
  TIERS.forEach(function (T, i) {
    var t = i + 1;
    MATS['ore' + t]  = { name: T.ore + ' Ore',  tier: t, value: 1 + 2 * i * i + i };
    MATS['bar' + t]  = { name: T.ore + ' Bar',  tier: t, value: 3 + 5 * i * i + 3 * i };
    MATS['fish' + t] = { name: 'Raw ' + T.fish, tier: t, value: 1 + 2 * i * i + i };
    MATS['food' + t] = { name: 'Grilled ' + T.fish, tier: t, value: 2 + 3 * i * i + 2 * i, food: true };
    FOODS['food' + t] = { heal: FOOD_HEAL[i], tier: t };
  });
  MATS.burnt = { name: 'Burnt Fish', tier: 0, value: 0 };

  var GOODS = {
    hide:    { name: 'Rough Hide',        value: 2 },
    fang:    { name: 'Fang',              value: 3 },
    trinket: { name: 'Tarnished Trinket', value: 8 },
    tallow:  { name: 'Cave Tallow',       value: 6 },
    resin:   { name: 'Bog Resin',         value: 16 },
    scale:   { name: 'Mire Scale',        value: 20 },
    gravesilver: { name: 'Grave Silver',  value: 34 },
    bonedust:    { name: 'Bone Dust',     value: 28 }
  };
  Object.keys(GOODS).forEach(function (k) { MATS[k] = { name: GOODS[k].name, tier: 0, value: GOODS[k].value, goods: true }; });

  // ---- Zones ----------------------------------------------------------------------
  // foes: copied from DC3D.ROSTERS[roster] (lvl = roster lvl = foe level). sizeK sets
  // the swing interval (vermin fast, giants slow). elite: the zone's elite.
  var ZONES = [
    { id: 'bramblewood', name: 'Bramblewood', tier: 1, min: 1, max: 5, roster: 'beast', goods: ['hide', 'fang'],
      foes: [
        { lvl: 1, nm: 'wolf',         kit: 'wolf',   sizeK: 1 },
        { lvl: 2, nm: 'giant spider', kit: 'spider', sizeK: 0.95 },
        { lvl: 3, nm: 'brown bear',   kit: 'bear',   sizeK: 1.3 },
        { lvl: 4, nm: 'dire wolf',    kit: 'wolf',   sizeK: 1 },
        { lvl: 5, nm: 'giant boar',   kit: 'boar',   sizeK: 1.75 }
      ],
      elite: { src: 'roster', roster: 'beast', lvl: 6, nm: 'owlbear', kit: 'owlbear', sizeK: 1.3 } },
    { id: 'delvings', name: 'The Old Delvings', tier: 2, min: 6, max: 10, roster: 'dungeon', goods: ['trinket', 'tallow'],
      foes: [
        { lvl: 6,  nm: 'gnoll',     kit: 'gnoll',     sizeK: 1 },
        { lvl: 7,  nm: 'hobgoblin', kit: 'hobgoblin', sizeK: 0.95 },
        { lvl: 8,  nm: 'ghoul',     kit: 'ughoul',    sizeK: 1 },
        { lvl: 9,  nm: 'bugbear',   kit: 'bugbear',   sizeK: 1.3 },
        { lvl: 10, nm: 'ogre',      kit: 'ogre',      sizeK: 1.3 }
      ],
      elite: { src: 'roster', roster: 'dungeon', lvl: 11, nm: 'wight', kit: 'uwight', sizeK: 1 } },
    { id: 'fen', name: 'Sunken Fen', tier: 3, min: 11, max: 15, roster: 'swamp', goods: ['resin', 'scale'],
      foes: [
        { lvl: 11, nm: 'bog hag',         kit: 'hag',        sizeK: 1 },
        { lvl: 12, nm: 'shambling mound', kit: 'mound',      sizeK: 1 },
        { lvl: 13, nm: 'black dragon',    kit: 'dragon',     sizeK: 2.7 },
        { lvl: 14, nm: 'giant crocodile', kit: 'croc',       sizeK: 1.75 },
        { lvl: 15, nm: 'vine horror',     kit: 'vinehorror', sizeK: 1.3 }
      ],
      elite: { src: 'roster', roster: 'swamp', lvl: 16, nm: 'hydra', kit: 'hydra', sizeK: 2.7 } },
    { id: 'barrows', name: 'Barrow Downs', tier: 4, min: 16, max: 20, roster: 'undead', goods: ['gravesilver', 'bonedust'],
      foes: [
        { lvl: 16, nm: 'vampire spawn', kit: 'vampyre', sizeK: 1 },
        { lvl: 17, nm: 'dread wraith',  kit: null,      sizeK: 1 },
        { lvl: 18, nm: 'lich acolyte',  kit: null,      sizeK: 1 },
        { lvl: 19, nm: 'lich',          kit: null,      sizeK: 1 },
        { lvl: 20, nm: 'archlich',      kit: null,      sizeK: 1 }
      ],
      // a named boss from DC3D.EXTRAS (undead, has the mummy kit): fits a royal barrow
      elite: { src: 'extras', lvl: 21, nm: 'royal mummy', kit: 'mummy', sizeK: 1 } }
  ];
  // foe swing interval by size
  function foeInterval(sizeK) {
    if (sizeK <= 0.95) return 2.0;
    if (sizeK <= 1.0) return 2.4;
    if (sizeK <= 1.3) return 2.6;
    if (sizeK <= 1.75) return 2.8;
    return 3.0;
  }

  // ---- Trades ---------------------------------------------------------------------
  var TRADES = {
    mining:   { name: 'Mining',   kind: 'gather', tool: 'pick' },
    fishing:  { name: 'Fishing',  kind: 'gather', tool: 'harpoon' },
    smithing: { name: 'Smithing', kind: 'craft' },
    cooking:  { name: 'Cooking',  kind: 'craft' }
  };
  var TRADE_IDS = ['mining', 'fishing', 'smithing', 'cooking'];
  // gathering nodes: one per tier per gathering trade
  var NODES = {};
  TIERS.forEach(function (T, i) {
    var t = i + 1;
    NODES['ore' + t]  = { id: 'ore' + t,  trade: 'mining',  tier: t, lvl: T.lvl, out: 'ore' + t,  name: T.ore + ' Vein' };
    NODES['fish' + t] = { id: 'fish' + t, trade: 'fishing', tier: t, lvl: T.lvl, out: 'fish' + t, name: T.fish + ' Pool' };
  });

  // recipes: {id, trade, lvl, tier, ins:{bagKey:n}, out: bagKey | {base} | {tool}}
  var RECIPES = {};
  function lvlAt(t, off) { return Math.min(CONST.maxLevel, TIERS[t - 1].lvl + off); }
  TIERS.forEach(function (T, i) {
    var t = i + 1;
    RECIPES['bar' + t] = { id: 'bar' + t, trade: 'smithing', lvl: lvlAt(t, 0), tier: t, ins: mk('ore' + t, 2), out: 'bar' + t, name: T.ore + ' Bar' };
    Object.keys(BASES).forEach(function (b) {
      var B = BASES[b];
      var off = B.slot === 'weapon' || B.slot === 'offhand' ? 1 : 2;
      RECIPES[b + t] = { id: b + t, trade: 'smithing', lvl: lvlAt(t, off), tier: t, ins: mk('bar' + t, B.bars), base: b, name: B.fmt.replace('%', T.ore) };
    });
    RECIPES['pick' + t] = { id: 'pick' + t, trade: 'smithing', lvl: lvlAt(t, 0), tier: t, ins: mk('bar' + t, 2), tool: 'pick', name: T.ore + ' Pickaxe' };
    RECIPES['harpoon' + t] = { id: 'harpoon' + t, trade: 'smithing', lvl: lvlAt(t, 0), tier: t, ins: mk('bar' + t, 2), tool: 'harpoon', name: T.ore + ' Harpoon' };
    RECIPES['food' + t] = { id: 'food' + t, trade: 'cooking', lvl: lvlAt(t, 0), tier: t, ins: mk('fish' + t, 1), out: 'food' + t, name: 'Grilled ' + T.fish, burn: true };
  });
  function mk(k, n) { var o = {}; o[k] = n; return o; }

  // ---- First steps guide --------------------------------------------------------
  // Ordered goals for a new hero. check: what the rules test on the state (rules.js guideCount):
  //   {stat: key in state.stats, n} | {got: bag key gathered, n} | {made: recipe id crafted, n} |
  //   {worn: n slots filled} | {rarity: r, any worn item at least this rarity} | {heroLvl: n} |
  //   {trade: id, lvl} | {have: bag key, n} | {any: [checks]} (the first that is met).
  // page: the nav page the guide's "Show me" opens. reward: coins.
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

  var DATA = {
    CONST: CONST, TIERS: TIERS, GEAR: GEAR, RARITIES: RARITIES, RARITY_WEIGHTS: RARITY_WEIGHTS,
    SALVAGE_BARS: SALVAGE_BARS, AFFIXES: AFFIXES, AFFIX_IDS: AFFIX_IDS, SLOTS: SLOTS, BASES: BASES,
    SLOT_BASES: SLOT_BASES, CLASSES: CLASSES, CLASS_IDS: CLASS_IDS, PEOPLES: PEOPLES, PEOPLE_IDS: PEOPLE_IDS,
    MATS: MATS, FOODS: FOODS, GOODS: GOODS, ZONES: ZONES, TRADES: TRADES, TRADE_IDS: TRADE_IDS,
    NODES: NODES, RECIPES: RECIPES, GUIDE: GUIDE, foeInterval: foeInterval
  };

  if (typeof window !== 'undefined') window.AFK_DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})();
