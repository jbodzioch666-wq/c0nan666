/* Depthcrawl Heroes - src/data.js : the static tables of the game (no DOM, no THREE).
   Resources, terrain, the 8 factions and their 56 units, buildings, spells, neutral and treasure tables, hero
   names, AI personalities. Everything here is plain data (JSON-safe); rules.js, battle.js, ai.js and mapgen.js
   read it through DH.data. Unit stats are derived once at load from a base row per tier, a faction modifier and a
   per-unit row (see UNIT_ROWS); the derived table DH.data.UNITS is the one to read.

   Module pattern (the same in every rule file): attaches to window.DH in the browser, module.exports = DH under
   Node (DH is shared through globalThis, so requiring rules.js under Node also gives data.js). */
(function (root) {
  'use strict';
  var DH = root.DH || (root.DH = {});
  if (DH.data) { if (typeof module === 'object' && module.exports) module.exports = DH; return; }

  // ------------------------------------------------------------------ resources
  var RESOURCES = ['gold', 'wood', 'ore', 'crystal'];
  // gold value of one unit of each resource, for army values, AI scoring and the balance sim
  var RES_VALUE = { gold: 1, wood: 125, ore: 125, crystal: 250 };

  // ------------------------------------------------------------------ terrain
  // cost: movement points to enter a tile (a hero has MP_PER_DAY). pass:false = obstacle.
  // A road tile entered from a road tile costs ROAD_COST. A faction's own terrain costs NATIVE_COST to its heroes.
  var TERRAIN = {
    grass:    { name: 'Grassland', cost: 100, pass: true },
    deadland: { name: 'Dead Land', cost: 110, pass: true },
    lava:     { name: 'Ashfields', cost: 125, pass: true },
    rough:    { name: 'Rough Land', cost: 125, pass: true },
    forest:   { name: 'Forest', cost: 150, pass: true },
    sand:     { name: 'Sand', cost: 150, pass: true },
    rock:     { name: 'Underrock', cost: 110, pass: true },
    snow:     { name: 'Snow', cost: 150, pass: true },
    swamp:    { name: 'Swamp', cost: 175, pass: true },
    water:    { name: 'Water', cost: 0, pass: false },
    mountain: { name: 'Mountains', cost: 0, pass: false }
  };
  var ROAD_COST = 70, NATIVE_COST = 100, MP_PER_DAY = 1500, DIAGONAL = 1.41;

  // ------------------------------------------------------------------ abilities
  var ABILITIES = {
    ranged: 'Shoots from afar when no enemy stands next to it. Half damage in contact or beyond 10 hexes.',
    flying: 'Flies (or leaps, or burrows) past every obstacle and stack.',
    noRetaliation: 'Its targets cannot strike back.',
    doubleStrike: 'Strikes twice in each attack.',
    regen: 'At the start of its turn its top creature heals to full.',
    lifeDrain: 'Heals itself by half the damage it deals (raising the fallen of its own stack); no gain from undead.',
    breath: 'Its melee attack also hits the stack in the hex behind the target.',
    undead: 'Undead: immune to morale (never rallies or falters), never drained by life drain, unaffected by Mend and Mire.'
  };

  // ------------------------------------------------------------------ unit tables
  // base stats per tier 1..7: hp, atk, def, dmg[min,max], speed, weekly growth, gold, extra resource count
  var TIER_BASE = [
    null,
    { hp: 8,   atk: 4,  def: 3,  dmg: [1, 3],   spd: 5, growth: 14, gold: 60,   res: 0 },
    { hp: 16,  atk: 6,  def: 5,  dmg: [2, 5],   spd: 6, growth: 9,  gold: 140,  res: 0 },
    { hp: 30,  atk: 8,  def: 7,  dmg: [4, 8],   spd: 6, growth: 6,  gold: 280,  res: 0 },
    { hp: 50,  atk: 11, def: 9,  dmg: [7, 12],  spd: 7, growth: 4,  gold: 520,  res: 0 },
    { hp: 85,  atk: 14, def: 12, dmg: [12, 18], spd: 7, growth: 3,  gold: 950,  res: 1 },
    { hp: 145, atk: 17, def: 15, dmg: [20, 30], spd: 8, growth: 2,  gold: 1800, res: 1 },
    { hp: 260, atk: 21, def: 19, dmg: [34, 50], spd: 9, growth: 1,  gold: 3600, res: 2 }
  ];

  // faction modifiers: hp multiplier, atk/def/spd added, growth multiplier, the resource high tiers cost
  var FACTION_MOD = {
    kingdom: { hp: 1.00, atk: 0,  def: 1,  spd: 0,  growth: 1.0, res: 'crystal' },
    undead:  { hp: 1.10, atk: -1, def: 0,  spd: -1, growth: 1.1, res: 'ore' },
    inferno: { hp: 0.85, atk: 2,  def: -2, spd: 0,  growth: 1.0, res: 'crystal' },
    horde:   { hp: 0.92, atk: 1,  def: -1, spd: 0,  growth: 1.3, res: 'ore' },
    wilds:   { hp: 0.95, atk: 0,  def: -1, spd: 2,  growth: 1.0, res: 'wood' },
    sands:   { hp: 1.18, atk: 0,  def: 2,  spd: -1, growth: 0.9, res: 'ore' },
    deep:    { hp: 1.08, atk: 0,  def: 1,  spd: -1, growth: 1.0, res: 'crystal' },
    peaks:   { hp: 1.10, atk: 1,  def: 0,  spd: -1, growth: 1.0, res: 'crystal' }
  };

  // one row per unit: key, display name, faction, tier, model (a DC3D name that wears a kit), abilities (at most 2,
  // not counting the 'undead' trait), tweaks.
  // tweaks: hp/dmg multipliers, atk/def/spd added. (Prices and the last word on hp come from the tuned tables below.)
  var UNIT_ROWS = [
    // Kingdom: steady, armoured, one good shooter
    ['militia',     'Militia',          'kingdom', 1, 'man-at-arms',    [],                         { def: 1 }],
    ['duelist',     'Duelist',          'kingdom', 2, 'duelist',        ['ranged'],                 { hp: 0.9 }],
    ['knight',      'Knight',           'kingdom', 3, 'knight',         [],                         { def: 2, hp: 1.1 }],
    ['warhawk',     'War Hawk',         'kingdom', 4, 'hawk',           ['flying'],                 { spd: 2, hp: 0.85 }],
    ['warlord',     'Warlord',          'kingdom', 5, 'warlord',        ['doubleStrike'],           { dmg: 0.7 }],
    ['sovereign',   'Sovereign',        'kingdom', 6, 'king',           ['noRetaliation'],          {}],
    ['colossus',    'Stone Colossus',   'kingdom', 7, 'animated statue',['regen'],                  { def: 3, spd: -2 }],
    // Undead: slow, tough, draining
    ['skeleton',    'Skeleton',         'undead',  1, 'skeleton',       ['undead'],                 {}],
    ['zombie',      'Zombie',           'undead',  2, 'zombie',         ['undead'],                 { hp: 1.3, spd: -2, atk: -1 }],
    ['ghoul',       'Ghoul',            'undead',  3, 'ghoul',          ['undead', 'flying', 'doubleStrike'], { dmg: 0.65, spd: 2 }],   // the pack's leapers: the low tiers' answer to shooters
    ['wight',       'Wight',            'undead',  4, 'wight',          ['undead', 'ranged'],       { hp: 0.85 }],
    ['mummy',       'Mummy',            'undead',  5, 'mummy',          ['undead', 'noRetaliation'],{ hp: 1.15 }],
    ['vampyre',     'Vampyre',          'undead',  6, 'vampyre',        ['undead', 'lifeDrain', 'flying'], { spd: 2 }],
    ['deathknight', 'Death Knight',     'undead',  7, 'death knight',   ['undead', 'doubleStrike'], { dmg: 0.65, spd: 1 }],
    // Inferno: hits hard, breaks easily
    ['imp',         'Imp',              'inferno', 1, 'imp',            ['flying'],                 { spd: 2 }],
    ['mephit',      'Cinder Mephit',    'inferno', 2, 'dust mephit',    ['ranged'],                 {}],
    ['zealot',      'Zealot',           'inferno', 3, 'cult zealot',    ['doubleStrike'],           { dmg: 0.65 }],
    ['succubus',    'Succubus',         'inferno', 4, 'succubus',       ['noRetaliation'],          { spd: 1 }],
    ['vrock',       'Vrock',            'inferno', 5, 'vrock',          ['flying'],                 { spd: 2 }],
    ['pitdemon',    'Pit Demon',        'inferno', 6, 'abyssal demon',  ['doubleStrike'],           { dmg: 0.65 }],
    ['balor',       'Balor',            'inferno', 7, 'balor',          ['flying', 'breath'],       {}],
    // Horde: many and cheap, brutal attack, poor armour
    ['goblin',      'Goblin',           'horde',   1, 'goblin',         [],                         { spd: 1 }],
    ['hobgoblin',   'Hobgoblin Archer', 'horde',   2, 'hobgoblin',      ['ranged'],                 {}],
    ['orc',         'Orc Raider',       'horde',   3, 'orc',            [],                         { atk: 2, hp: 1.1 }],
    ['gnoll',       'Gnoll Archer',     'horde',   4, 'gnoll',          ['ranged'],                 { spd: 1 }],
    ['ogre',        'Ogre',             'horde',   5, 'ogre',           [],                         { hp: 1.2, dmg: 1.1, spd: -1 }],
    ['troll',       'Troll',            'horde',   6, 'troll',          ['regen'],                  {}],
    ['hillgiant',   'Hill Giant',       'horde',   7, 'hill giant',     ['breath'],                 {}],
    // Wilds: fast hunters
    ['wolf',        'Wolf',             'wilds',   1, 'wolf',           [],                         { spd: 1 }],
    ['boar',        'Tusk Boar',        'wilds',   2, 'giant boar',     ['noRetaliation'],          { hp: 1.1 }],
    ['dryad',       'Dryad',            'wilds',   3, 'dryad',          ['ranged'],                 { hp: 0.9 }],
    ['panther',     'Panther',          'wilds',   4, 'panther',        ['flying', 'doubleStrike'], { dmg: 0.65 }],
    ['owlbear',     'Owlbear',          'wilds',   5, 'owlbear',        [],                         { hp: 1.15, atk: 1, spd: -1 }],
    ['treant',      'Treant',           'wilds',   6, 'treant',         ['regen'],                  { spd: -3, hp: 1.15 }],
    ['manticore',   'Manticore',        'wilds',   7, 'manticore',      ['flying', 'ranged'],       { hp: 0.9 }],
    // Sands: patient and very hard to kill
    ['jackal',      'Jackal',           'sands',   1, 'jackal',         [],                         { spd: 2 }],
    ['scorpion',    'Dune Scorpion',    'sands',   2, 'giant scorpion', ['doubleStrike'],           { dmg: 0.65 }],
    ['ushabti',     'Ushabti',          'sands',   3, 'ushabti',        [],                         { def: 2 }],
    ['sandgolem',   'Sand Golem',       'sands',   4, 'sand golem',     ['regen'],                  { spd: -1 }],
    ['anubis',      'Jackal Warden',    'sands',   5, 'anubis warden',  ['ranged'],                 {}],
    ['sandworm',    'Sandworm',         'sands',   6, 'sandworm',       ['flying', 'noRetaliation'],{ hp: 1.1 }],
    ['apep',        'Apep',             'sands',   7, 'apep',           ['breath'],                 { spd: 1 }],
    // Deep: stubborn diggers with the best top tier
    ['kobold',      'Kobold',           'deep',    1, 'kobold',         [],                         { spd: 1 }],
    ['duergar',     'Duergar Bolter',   'deep',    2, 'duergar warrior',['ranged'],                 { def: 1 }],
    ['lizardfolk',  'Lizardfolk',       'deep',    3, 'lizardfolk',     [],                         { hp: 1.1 }],
    ['umberhulk',   'Umber Hulk',       'deep',    4, 'umber hulk',     ['flying', 'noRetaliation'],{ spd: 2 }],
    ['xorn',        'Xorn',             'deep',    5, 'xorn',           ['regen'],                  { def: 2 }],
    ['purpleworm',  'Purple Worm',      'deep',    6, 'purple worm',    ['doubleStrike'],           { hp: 1.1, dmg: 0.65 }],
    ['blackdragon', 'Black Dragon',     'deep',    7, 'black dragon',   ['flying', 'breath'],       { spd: 1 }],
    // Peaks: big frost-bitten brutes
    ['yeti',        'Yeti',             'peaks',   1, 'yeti',           [],                         { hp: 1.1 }],
    ['icegolem',    'Ice Golem',        'peaks',   2, 'ice golem',      [],                         { def: 2, hp: 1.1 }],
    ['frostgiant',  'Frost Giant',      'peaks',   3, 'frost giant',    ['ranged'],                 {}],
    ['wyvern',      'Wyvern',           'peaks',   4, 'wyvern',         ['flying', 'doubleStrike'], { spd: 2, dmg: 0.65 }],   // bite and sting
    ['firegiant',   'Fire Giant',       'peaks',   5, 'fire giant',     ['breath'],                 { spd: 1 }],
    ['hydra',       'Hydra',            'peaks',   6, 'hydra',          ['regen', 'noRetaliation'], { spd: -1, dmg: 0.85 }],
    ['wyrm',        'Great Wyrm',       'peaks',   7, 'great wyrm',     ['flying', 'breath'],       {}]
  ];

  // Cost multipliers per faction and tier band [tiers 1-3, 4-5, 6-7], tuned with test/sim.js so that equal gold
  // buys equal strength. (Applied to gold; the extra resource count is fixed per tier.)
  var COST_TUNE = {
    kingdom: [1.067, 0.944, 1.054],
    undead: [0.848, 1.034, 1.04],
    inferno: [0.974, 0.933, 0.872],
    horde: [1.01, 0.997, 0.954],
    wilds: [1.031, 0.992, 1.007],
    sands: [0.987, 1.034, 1.104],
    deep: [1.046, 1.081, 0.976],
    peaks: [1.052, 0.978, 0.972]
  };
  // HP multipliers per faction and tier band, tuned the same way (half of each correction goes to cost, half to hp)
  var HP_TUNE = {
    kingdom: [0.96, 1.06, 0.951],
    undead: [1.143, 0.968, 0.963],
    inferno: [1.03, 1.07, 1.154],
    horde: [0.985, 1.003, 1.049],
    wilds: [0.947, 1.011, 0.991],
    sands: [1.034, 0.968, 0.905],
    deep: [0.961, 0.919, 1.023],
    peaks: [0.954, 1.026, 1.029]
  };

  // Per-unit multipliers [cost, hp], tuned by the same sim (see test/sim.js): inside a faction's band, a unit whose
  // share of an army raises its win rate pays more, its band-mates less, so every unit is worth its price.
  var UNIT_TUNE = {
    militia: [1.027, 1], duelist: [1.005, 1], knight: [0.937, 1], warhawk: [1.045, 0.956], warlord: [0.956, 1.045], sovereign: [1.002, 0.994], colossus: [0.994, 1.002],
    skeleton: [1.044, 1], zombie: [0.944, 1], ghoul: [1.045, 1], wight: [0.867, 1.156], mummy: [1.156, 0.867], vampyre: [1.031, 0.973], deathknight: [0.973, 1.031],
    imp: [1.039, 1], mephit: [1.1, 1], zealot: [0.923, 1], succubus: [1.139, 0.879], vrock: [0.879, 1.139], pitdemon: [0.977, 1.022], balor: [1.022, 0.977],
    goblin: [0.995, 1], hobgoblin: [1.031, 1], orc: [0.995, 1], gnoll: [0.941, 1.062], ogre: [1.062, 0.941], troll: [1, 0.999], hillgiant: [0.999, 1],
    wolf: [0.994, 1], boar: [1.005, 1], dryad: [1.065, 1], panther: [1.019, 0.98], owlbear: [0.98, 1.019], treant: [1.073, 0.927], manticore: [0.927, 1.073],
    jackal: [1.133, 1], scorpion: [0.922, 1], ushabti: [0.955, 1], sandgolem: [1.156, 0.863], anubis: [0.863, 1.156], sandworm: [1.018, 0.985], apep: [0.985, 1.018],
    kobold: [1.034, 1], duergar: [1.07, 1], lizardfolk: [0.913, 1], umberhulk: [1.084, 0.919], xorn: [0.919, 1.084], purpleworm: [0.977, 1.02], blackdragon: [1.02, 0.977],
    yeti: [0.998, 1], icegolem: [1.03, 1], frostgiant: [0.938, 1], wyvern: [1.094, 0.913], firegiant: [0.913, 1.094], hydra: [1.01, 0.989], wyrm: [0.989, 1.01]
  };

  // the hero spell's summon (not recruitable)
  var EXTRA_UNITS = {
    guardian: { key: 'guardian', name: 'Earth Guardian', faction: null, tier: 4, model: 'mine golem',
      hp: 50, atk: 10, def: 12, dmg: [6, 10], spd: 5, growth: 0, cost: { gold: 0 }, abilities: [], summoned: true }
  };

  function band(tier) { return tier <= 3 ? 0 : tier <= 5 ? 1 : 2; }
  // prices in steps of 5 gold; the cheapest creatures (under 100) to the gold piece, so the tuner can price them finely
  function round5(n) { return n < 100 ? Math.max(5, Math.round(n)) : Math.round(n / 5) * 5; }

  var UNITS = {}, FACTION_UNITS = {};
  function buildUnits() {
    UNIT_ROWS.forEach(function (row) {
      var key = row[0], fac = row[2], tier = row[3], tw = row[6] || {};
      var b = TIER_BASE[tier], m = FACTION_MOD[fac], ut = UNIT_TUNE[key] || [1, 1];
      var hpMul = m.hp * (tw.hp || 1) * HP_TUNE[fac][band(tier)] * ut[1], dmgMul = tw.dmg || 1;
      var u = {
        key: key, name: row[1], faction: fac, tier: tier, model: row[4], abilities: row[5].slice(),
        hp: Math.max(1, Math.round(b.hp * hpMul)),
        atk: b.atk + m.atk + (tw.atk || 0),
        def: b.def + m.def + (tw.def || 0),
        dmg: [Math.max(1, Math.round(b.dmg[0] * dmgMul)), Math.max(1, Math.round(b.dmg[1] * dmgMul))],
        spd: Math.max(2, b.spd + m.spd + (tw.spd || 0)),
        growth: Math.max(1, Math.round(b.growth * m.growth)),
        cost: { gold: round5(b.gold * COST_TUNE[fac][band(tier)] * ut[0]) }
      };
      if (b.res) u.cost[m.res] = b.res;
      UNITS[key] = u;
      (FACTION_UNITS[fac] = FACTION_UNITS[fac] || [])[tier - 1] = key;
    });
    for (var k in EXTRA_UNITS) UNITS[k] = EXTRA_UNITS[k];
  }
  buildUnits();

  // gold value of a cost object (resources at RES_VALUE)
  function costValue(cost) {
    var v = 0; for (var r in cost) v += (cost[r] || 0) * (RES_VALUE[r] || 0); return v;
  }
  // a rough fighting strength of one creature (for AI estimates; not used by the battle rules)
  function unitPower(key) {
    var u = UNITS[key]; if (!u) return 0;
    var avg = (u.dmg[0] + u.dmg[1]) / 2, mul = 1, a = u.abilities;
    if (a.indexOf('ranged') >= 0) mul *= 1.3;
    if (a.indexOf('flying') >= 0) mul *= 1.1;
    if (a.indexOf('doubleStrike') >= 0) mul *= 1.6;
    if (a.indexOf('noRetaliation') >= 0) mul *= 1.15;
    if (a.indexOf('regen') >= 0) mul *= 1.1;
    if (a.indexOf('lifeDrain') >= 0) mul *= 1.25;
    if (a.indexOf('breath') >= 0) mul *= 1.1;
    return Math.sqrt(u.hp * avg * mul) * (1 + 0.04 * (u.atk + u.def)) * (1 + 0.03 * u.spd);
  }

  // ------------------------------------------------------------------ factions
  // heroClass is a DC3D.CLASSES key. classStats: starting [atk, def, pow, kno]; levelWeights: chance weights of
  // each stat being offered at a level-up. buildOrder and recruit: AI personality (see ai.js).
  var FACTIONS = {
    kingdom: { name: 'Kingdom', terrain: 'grass', heroClass: 'Paladin', color: '#c9a227',
      townNames: ['Highmere', 'Brightwall', 'Aldenhold', 'Crownford'],
      guild: 'Chapel of Light', fortName: 'Keep',
      classStats: [2, 2, 1, 1], levelWeights: [30, 35, 15, 20], startSpells: ['heal'],
      ai: { name: 'Steadfast', aggression: 0.45, reserve: 0.15, magic: 0.4, economy: 0.5 } },
    undead: { name: 'Undead', terrain: 'deadland', heroClass: 'Wizard', color: '#6d7f6a',
      townNames: ['Gravemoor', 'Ashenreach', 'Hollowmere', 'Duskbarrow'],
      guild: 'Ossuary of Whispers', fortName: 'Bonewall',
      classStats: [1, 1, 2, 2], levelWeights: [15, 20, 35, 30], startSpells: ['slow'],
      ai: { name: 'Patient', aggression: 0.4, reserve: 0.1, magic: 0.8, economy: 0.4 } },
    inferno: { name: 'Inferno', terrain: 'lava', heroClass: 'Warlock', color: '#b33a1e',
      townNames: ['Cindergate', 'Brimhollow', 'Scorchspire', 'Ashkarth'],
      guild: 'Pyre Sanctum', fortName: 'Ember Ramparts',
      classStats: [2, 1, 2, 1], levelWeights: [30, 15, 35, 20], startSpells: ['firebolt'],
      ai: { name: 'Reckless', aggression: 0.75, reserve: 0.05, magic: 0.6, economy: 0.3 } },
    horde: { name: 'Horde', terrain: 'rough', heroClass: 'Barbarian', color: '#8a5a2b',
      townNames: ['Gorgrak', 'Skullhold', 'Rustmaw', 'Blacktusk'],
      guild: 'Shaman Hut', fortName: 'Palisade',
      classStats: [3, 1, 1, 1], levelWeights: [45, 30, 10, 15], startSpells: ['haste'],
      ai: { name: 'Raider', aggression: 0.8, reserve: 0.05, magic: 0.2, economy: 0.3 } },
    wilds: { name: 'Wilds', terrain: 'forest', heroClass: 'Ranger', color: '#3f7d3a',
      townNames: ['Thornvale', 'Mossholt', 'Greenhollow', 'Briarwood'],
      guild: 'Circle of Stones', fortName: 'Bramble Wall',
      classStats: [2, 1, 1, 2], levelWeights: [30, 25, 20, 25], startSpells: ['haste'],
      ai: { name: 'Hunter', aggression: 0.6, reserve: 0.1, magic: 0.4, economy: 0.5 } },
    sands: { name: 'Sands', terrain: 'sand', heroClass: 'Cleric', color: '#d1a35a',
      townNames: ['Kheperu', 'Sunhallow', 'Duneveil', 'Ankhara'],
      guild: 'House of Life', fortName: 'Sunstone Walls',
      classStats: [1, 2, 2, 1], levelWeights: [20, 35, 25, 20], startSpells: ['shield'],
      ai: { name: 'Builder', aggression: 0.35, reserve: 0.2, magic: 0.5, economy: 0.8 } },
    deep: { name: 'Deep', terrain: 'rock', heroClass: 'Rogue', color: '#5b4f86',
      townNames: ['Underhold', 'Gloomdelve', 'Stonedeep', 'Veinreach'],
      guild: 'Glyph Vault', fortName: 'Rune Gate',
      classStats: [2, 2, 1, 1], levelWeights: [30, 30, 20, 20], startSpells: ['firebolt'],
      ai: { name: 'Hoarder', aggression: 0.45, reserve: 0.25, magic: 0.4, economy: 0.9 } },
    peaks: { name: 'Peaks', terrain: 'snow', heroClass: 'Fighter', color: '#9fc3d6',
      townNames: ['Frostspire', 'Hrimfell', 'Coldcrag', 'Winterhorn'],
      guild: 'Rime Shrine', fortName: 'Icewall',
      classStats: [2, 2, 1, 1], levelWeights: [35, 35, 15, 15], startSpells: ['shield'],
      ai: { name: 'Stalwart', aggression: 0.55, reserve: 0.15, magic: 0.3, economy: 0.5 } }
  };
  var FACTION_KEYS = Object.keys(FACTIONS);
  FACTION_KEYS.forEach(function (f) { FACTIONS[f].units = FACTION_UNITS[f]; FACTIONS[f].key = f; });

  // ------------------------------------------------------------------ buildings (the same plan for every town)
  // needs: buildings that must stand first. dwelling: the tier it houses. income: daily gold it adds (hall line).
  var BUILDINGS = {
    hall2:   { name: 'Town Hall', cost: { gold: 2500 }, needs: ['tavern'], income: 500 },
    hall3:   { name: 'City Hall', cost: { gold: 5000, wood: 10, ore: 10 }, needs: ['hall2', 'market'], income: 1000 },
    tavern:  { name: 'Tavern', cost: { gold: 500, wood: 5 }, needs: [] },
    market:  { name: 'Market', cost: { gold: 600, wood: 5 }, needs: [] },
    mage1:   { name: 'Mage Guild I', cost: { gold: 1500, wood: 5, ore: 5 }, needs: [], guild: 1 },
    mage2:   { name: 'Mage Guild II', cost: { gold: 2500, wood: 5, ore: 5, crystal: 4 }, needs: ['mage1'], guild: 2 },
    mage3:   { name: 'Mage Guild III', cost: { gold: 4000, wood: 5, ore: 5, crystal: 8 }, needs: ['mage2'], guild: 3 },
    walls:   { name: 'Walls', cost: { gold: 2000, ore: 10 }, needs: [] },
    dw1:     { name: 'Dwelling I', cost: { gold: 300 }, needs: [], dwelling: 1 },
    dw2:     { name: 'Dwelling II', cost: { gold: 700, wood: 5 }, needs: ['dw1'], dwelling: 2 },
    dw3:     { name: 'Dwelling III', cost: { gold: 1200, ore: 5 }, needs: ['dw2'], dwelling: 3 },
    dw4:     { name: 'Dwelling IV', cost: { gold: 2000, wood: 5, ore: 5 }, needs: ['dw3'], dwelling: 4 },
    dw5:     { name: 'Dwelling V', cost: { gold: 3500, ore: 10, crystal: 3 }, needs: ['dw4', 'mage1'], dwelling: 5 },
    dw6:     { name: 'Dwelling VI', cost: { gold: 6000, wood: 10, crystal: 6 }, needs: ['dw5'], dwelling: 6 },
    dw7:     { name: 'Dwelling VII', cost: { gold: 10000, ore: 10, crystal: 10 }, needs: ['dw6', 'hall2'], dwelling: 7 }
  };
  var BUILDING_KEYS = Object.keys(BUILDINGS);
  var BASE_TOWN_INCOME = 500;
  var START_BUILDINGS = ['dw1', 'tavern'];
  var START_RESOURCES = { gold: 7500, wood: 20, ore: 20, crystal: 5 };
  var HERO_COST = 2500, MAX_HEROES = 4, DAYS_WITHOUT_TOWN = 7;
  /* Difficulty (st.difficulty; R.diff(st) reads the row). Everything here is about the computer rivals:
       aiStart      their starting resources, x the normal purse (only in a game with a human)
       aiIncome     their daily gold, x the normal income (only in a game with a human)
       townPeace    no rival attacks another player's town up to and including this day
       heroPeace    ... nor another player's hero in the field (a hero next to its town may still be driven off)
       edge         how much stronger than a human's army (by R.armyStrength) a rival wants to be before it attacks
       loss         the share of its army's value a rival accepts to lose in an attack on a human (x its usual limit)
       raidGap      days a rival waits after an attack on the human before it attacks the human again
       aiHeroes     how many heroes a rival keeps
       aiReserve    the share of its gold a rival keeps back when recruiting (added to its personality's reserve)
       aiBuildRest  it builds nothing on every Nth day (0: it builds every day)
       guardEase    neutral guards within guardEaseRange tiles of the human's start are this much of their normal size */
  var DIFFICULTY = {
    easy:   { name: 'Easy', text: 'Rivals are poorer, slower to build, and only attack you with a clear edge.',
      aiStart: 0.6, aiIncome: 0.75, townPeace: 42, heroPeace: 28, edge: 2, loss: 0.3, raidGap: 14, aiHeroes: 2,
      aiReserve: 0.25, aiBuildRest: 3, guardEase: 0.6, guardEaseRange: 10 },
    normal: { name: 'Normal', text: 'Rivals develop for three weeks before they come for you.',
      aiStart: 1, aiIncome: 1, townPeace: 21, heroPeace: 10, edge: 1.15, loss: 0.6, raidGap: 4, aiHeroes: 3,
      aiReserve: 0, aiBuildRest: 0, guardEase: 1, guardEaseRange: 0 },
    hard:   { name: 'Hard', text: 'Rivals are richer and strike as soon as they can win.',
      aiStart: 1.3, aiIncome: 1.2, townPeace: 14, heroPeace: 5, edge: 1, loss: 1.2, raidGap: 0, aiHeroes: 4,
      aiReserve: 0, aiBuildRest: 0, guardEase: 1, guardEaseRange: 0 }
  };
  var DIFFICULTY_KEYS = ['easy', 'normal', 'hard'];
  // the guard of a town left with no garrison and no hero: weeks of growth of its tier 1 and 2 (x2 with walls)
  var TOWN_GUARD = [{ tier: 1, weeks: 2 }, { tier: 2, weeks: 1 }];
  // the faction-flavoured name of a building, for the UI
  function buildingName(faction, key) {
    var b = BUILDINGS[key], f = FACTIONS[faction];
    if (!b) return key;
    if (b.dwelling) return UNITS[f.units[b.dwelling - 1]].name + ' Dwelling';
    if (b.guild) return f.guild + ' ' + ['I', 'II', 'III'][b.guild - 1];
    if (key === 'walls') return f.fortName;
    return b.name;
  }

  // ------------------------------------------------------------------ market (fixed, poor rates)
  var MARKET = { sell: { wood: 25, ore: 25, crystal: 50 }, buy: { wood: 250, ore: 250, crystal: 500 } };

  // ------------------------------------------------------------------ mines
  var MINES = {
    gold:    { name: 'Gold Mine', res: 'gold', daily: 1000 },
    wood:    { name: 'Sawmill', res: 'wood', daily: 2 },
    ore:     { name: 'Ore Pit', res: 'ore', daily: 2 },
    crystal: { name: 'Crystal Cavern', res: 'crystal', daily: 1 }
  };

  // ------------------------------------------------------------------ spells
  // kind: damage (one enemy), area (a hex and its 6 neighbours, friend and foe), heal (one ally), buff/debuff
  // (stat for `rounds` = max(2, power) rounds), summon (a guardian stack on a free hex near the caster's side).
  // amount = base + perPower * hero power.
  var SPELLS = {
    firebolt:  { name: 'Ember Bolt', level: 1, mana: 5, kind: 'damage', target: 'enemy', base: 15, perPower: 10 },
    heal:      { name: 'Mend', level: 1, mana: 5, kind: 'heal', target: 'ally', base: 25, perPower: 15 },
    haste:     { name: 'Quicken', level: 1, mana: 6, kind: 'buff', target: 'ally', stat: 'spd', amount: 3 },
    shield:    { name: 'Stoneskin', level: 1, mana: 5, kind: 'buff', target: 'ally', stat: 'def', amount: 5 },
    slow:      { name: 'Mire', level: 2, mana: 6, kind: 'debuff', target: 'enemy', stat: 'spd', amount: -3 },
    lightning: { name: 'Storm Lance', level: 2, mana: 10, kind: 'damage', target: 'enemy', base: 30, perPower: 20 },
    summon:    { name: 'Call Guardian', level: 3, mana: 14, kind: 'summon', target: 'none', unit: 'guardian', base: 2, perPower: 1 },
    meteor:    { name: 'Starfall', level: 3, mana: 16, kind: 'area', target: 'hex', base: 20, perPower: 15 }
  };
  var SPELL_KEYS = Object.keys(SPELLS);

  // ------------------------------------------------------------------ heroes
  // xp needed to reach level n+1 is XP_TABLE[n] (level 1 starts at 0); beyond the table +5000 a level
  var XP_TABLE = [0, 0, 1000, 2000, 3200, 4600, 6200, 8000, 10000, 12200, 14700, 17500, 20600, 24000, 27800, 32000];
  var HERO_NAMES = {
    kingdom: ['Sir Aldric Vane', 'Dame Isolde Marr', 'Sir Corwin Hale', 'Lady Brenna Thorne', 'Sir Edric Lorne', 'Dame Maelis Crane'],
    undead:  ['Morvane the Pale', 'Sister Ghessa', 'Vorlath Grim', 'The Hollow Abbot', 'Lady Nyreth', 'Osric Duskward'],
    inferno: ['Xarrith Emberclaw', 'Vesh the Scorched', 'Malkhar Cinderborn', 'Ysolde Ashtongue', 'Drazhek', 'Kalyx Brand'],
    horde:   ['Grukk Ironjaw', 'Varga Skullsplitter', 'Torrak Bloodtusk', 'Mogha the Loud', 'Skarn Ripmaw', 'Hulda Stonefist'],
    wilds:   ['Elowen Briar', 'Fenric Mossback', 'Sylva Thornwhisper', 'Rowan Ashgrove', 'Kestra Fernfall', 'Old Bramm'],
    sands:   ['Nefrumet', 'Akhenset the Wise', 'Seshara', 'Teremun Sandseer', 'Hathet', 'Iriset of the Dunes'],
    deep:    ['Durgan Coalbeard', 'Vessa Shadowvein', 'Brokk Deepdelver', 'Ilsa Gloomweaver', 'Thrain Stoneback', 'Murka'],
    peaks:   ['Hrolf Frostmane', 'Sigrun Iceborn', 'Bjarki Coldhand', 'Ylva Stormpeak', 'Ragnvald Rime', 'Eira Snowveil']
  };

  // ------------------------------------------------------------------ neutrals and treasure
  // neutral strength levels: tiers drawn from, and the gold value of the stack (count = value / unit value)
  var NEUTRAL_LEVELS = [
    { tiers: [1, 2], value: [400, 900] },
    { tiers: [2, 3], value: [1000, 2000] },
    { tiers: [3, 4], value: [2200, 4000] },
    { tiers: [4, 5], value: [4500, 8000] },
    { tiers: [5, 6], value: [9000, 15000] },
    { tiers: [6, 7], value: [16000, 26000] }
  ];
  var TREASURE = {
    piles: [
      { res: 'gold', min: 500, max: 1000, step: 100, weight: 4 },
      { res: 'wood', min: 5, max: 10, step: 1, weight: 3 },
      { res: 'ore', min: 5, max: 10, step: 1, weight: 3 },
      { res: 'crystal', min: 2, max: 5, step: 1, weight: 2 }
    ],
    chests: [
      { gold: [1000, 2000], weight: 3 },
      { xp: [800, 1500], weight: 2 }
    ]
  };

  DH.data = {
    RESOURCES: RESOURCES, RES_VALUE: RES_VALUE, TERRAIN: TERRAIN, ROAD_COST: ROAD_COST, NATIVE_COST: NATIVE_COST,
    MP_PER_DAY: MP_PER_DAY, DIAGONAL: DIAGONAL, ABILITIES: ABILITIES, TIER_BASE: TIER_BASE, FACTION_MOD: FACTION_MOD,
    UNIT_ROWS: UNIT_ROWS, COST_TUNE: COST_TUNE, HP_TUNE: HP_TUNE, UNIT_TUNE: UNIT_TUNE, UNITS: UNITS, FACTION_UNITS: FACTION_UNITS, FACTIONS: FACTIONS,
    FACTION_KEYS: FACTION_KEYS, BUILDINGS: BUILDINGS, BUILDING_KEYS: BUILDING_KEYS, BASE_TOWN_INCOME: BASE_TOWN_INCOME,
    START_BUILDINGS: START_BUILDINGS, START_RESOURCES: START_RESOURCES, HERO_COST: HERO_COST, MAX_HEROES: MAX_HEROES,
    TOWN_GUARD: TOWN_GUARD, DIFFICULTY: DIFFICULTY, DIFFICULTY_KEYS: DIFFICULTY_KEYS,
    DAYS_WITHOUT_TOWN: DAYS_WITHOUT_TOWN, MARKET: MARKET, MINES: MINES, SPELLS: SPELLS, SPELL_KEYS: SPELL_KEYS,
    XP_TABLE: XP_TABLE, HERO_NAMES: HERO_NAMES, NEUTRAL_LEVELS: NEUTRAL_LEVELS, TREASURE: TREASURE,
    costValue: costValue, unitPower: unitPower, buildingName: buildingName,
    unitValue: function (key) { return costValue(UNITS[key].cost) || unitPower(key) * 10; },
    // rebuild UNITS after changing COST_TUNE / FACTION_MOD / TIER_BASE (used by the balance tuner)
    rebuildUnits: function () { for (var k in UNITS) delete UNITS[k]; buildUnits(); }
  };
  if (typeof module === 'object' && module.exports) module.exports = DH;
})(typeof window !== 'undefined' ? window : globalThis);
