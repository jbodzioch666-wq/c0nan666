/* ==========================================================================
 * DEPTHCRAWL AFK - icons.js  (icon paths; no DOM, no THREE)
 * ==========================================================================
 * Classic script: sets window.AFK_ICONS in the browser and module.exports
 * under Node. Paths are relative to afk/index.html. Every icon is a WebP in
 * afk/icons/ (128x128; class_ and people_ portraits 256x256), made with
 * ComfyUI + FLUX.2 klein (one family: centred object, three-quarter view,
 * warm rim light, dark brown-black ground).
 *
 * Keys match afk/src/data.js exactly (every key below is an own property):
 *   Materials, tier t = 1..12, one icon per tier (colours run the same way
 *   across a tier: Copper/Birch/Mintleaf/Flax/Minnow/Thin/Agate/Faint ...):
 *     ore bar log plank herb fibre cloth fish skin leather gem ess  + t
 *     food dish pot + t (foods and healing draughts); burnt
 *   Elixirs might/guard/swift + t: one look per gear look (below), so
 *     might7 is might6.webp.
 *   Zone goods by id (hide, fang, ... voidshard, soulglass).
 *   Collectibles by id: <zone>_trophy, <zone>_mount, <zone>_rare1/_rare2.
 *   Gear: <base><t> for all 31 BASES (weapons, off-hands, plate helm..boots,
 *     leather hood..treads, cloth cowl..slippers, ring, amulet), t = 1..12;
 *     tools pick/axe/sickle/harpoon/knife + t (both = the RECIPES ids).
 *     Looks: tiers 1-5 have their own picture, then one per tier group:
 *     6-7 -> 6, 8-9 -> 8, 10-12 -> 10 (Stormsilver, Sunsteel, Starmetal).
 *     sword7 therefore points at icons/sword6.webp. Use gear(base, tier) /
 *     tool(tool, tier), which also clamp the tier.
 *   Menu: coins, guide, nav_<tradeId> for all 13 trades, nav_combat, nav_hero,
 *     nav_collection, nav_merchant, nav_records, tab_bag, tab_equipment,
 *     tab_abilities.
 *   class_<classId> (8; not asked for now), people_<peopleId> (8, 256 px: a class's hero by its race, in lists),
 *     faction_hearth, faction_thorn. portrait(kind, id) = get(kind + '_' + id).
 *   The realm (v4): currencies gtoken (Guild Token), warbond, mark (Mason's
 *     Mark), wyrd (Wyrdstone Shard), standing (guild standing);
 *     nav_quests, nav_talents, nav_house, nav_realm, nav_market, nav_orders,
 *     nav_exchange, nav_war, nav_leaderboards, nav_titles, nav_daily,
 *     nav_achievements, nav_guide; tab_loadouts, tab_general, tab_trade,
 *     tab_faction; war mounts war_hearth, war_thorn (REALM_MOUNTS ids);
 *     pet looks pet_ashwolf, pet_frosthawk (UNLOCKS ids); crate1..5 (CRATES
 *     grades); title_realm (any title); ach_<ACH_CATS id> (11 medallions).
 *     Token Exchange entries by their EXCHANGE id: x_strap and x_hourglass
 *     have their own; the others point at what they give (x_might ->
 *     might1, x_gems -> gem1, x_wyrd -> wyrd, x_crate -> crate2, x_t_* ->
 *     title_realm, x_pet_* -> pet_*).
 * AFK_ICONS.get(key) returns the path or null. AFK_ICONS.FILES lists the
 * distinct files; AFK_ICONS.lookOf(tier) gives the look tier.
 * ========================================================================== */
(function () {
  'use strict';

  var DIR = 'icons/';
  var NT = 12;
  var ICONS = {};
  var FILES = [];
  function file(f) { if (FILES.indexOf(f) < 0) FILES.push(f); return DIR + f + '.webp'; }
  function add(k) { ICONS[k] = file(k); }
  function alias(k, f) { ICONS[k] = file(f); }

  // look tier of an item tier: 1-5 own, 6-7 -> 6, 8-9 -> 8, 10-12 -> 10
  function clampTier(tier) {
    tier = Math.round(+tier || 1);
    return tier < 1 ? 1 : tier > NT ? NT : tier;
  }
  function lookOf(tier) {
    var t = clampTier(tier);
    return t <= 6 ? t : t <= 7 ? 6 : t <= 9 ? 8 : 10;
  }

  var t;
  var MAT_KINDS = ['ore', 'bar', 'log', 'plank', 'herb', 'fibre', 'cloth', 'fish', 'skin', 'leather', 'gem', 'ess',
    'food', 'dish', 'pot'];
  MAT_KINDS.forEach(function (p) { for (t = 1; t <= NT; t++) add(p + t); });
  var ELIXIRS = ['might', 'guard', 'swift'];
  ELIXIRS.forEach(function (p) { for (t = 1; t <= NT; t++) alias(p + t, p + lookOf(t)); });
  add('burnt');

  var GOODS = ['hide', 'fang', 'trinket', 'tallow', 'resin', 'scale', 'gravesilver', 'bonedust', 'pearl', 'kelp', 'tar',
    'cog', 'geode', 'sunglass', 'venom', 'seal', 'gilt', 'warsteel', 'rimecore', 'tusk', 'idol', 'ink', 'amber', 'spore',
    'scarab', 'linen', 'wyvernscale', 'stormquill', 'runestone', 'quicksilver', 'ambergris', 'stormpearl', 'brimstone',
    'demonhorn', 'glacierheart', 'rimeglass', 'voidshard', 'soulglass'];
  GOODS.forEach(add);

  var ZONES = ['bramblewood', 'delvings', 'fen', 'barrows', 'saltmarrow', 'rustgut', 'ashdune', 'crownkeep', 'rimefang',
    'drownchapel', 'thornwild', 'necropolis', 'wyrmspine', 'undervault', 'brinewrack', 'cinderthrone', 'frostcrown', 'abyss'];
  var TWO_RARES = ['fen', 'necropolis'];
  ZONES.forEach(function (z) {
    add(z + '_trophy'); add(z + '_mount'); add(z + '_rare1');
    if (TWO_RARES.indexOf(z) >= 0) add(z + '_rare2');
  });

  var GEAR_BASES = ['sword', 'dagger', 'staff', 'bow', 'mace', 'hammer', 'greataxe', 'wand',
    'shield', 'dirk', 'censer', 'quiver', 'relic', 'grimoire',
    'helm', 'hauberk', 'greaves', 'gloves', 'boots',
    'hood', 'jerkin', 'breeches', 'bracers', 'treads',
    'cowl', 'robe', 'trousers', 'wraps', 'slippers',
    'ring', 'amulet'];
  var TOOLS = ['pick', 'axe', 'sickle', 'harpoon', 'knife'];
  GEAR_BASES.concat(TOOLS).forEach(function (b) { for (var i = 1; i <= NT; i++) alias(b + i, b + lookOf(i)); });

  var TRADE_IDS = ['mining', 'woodcutting', 'herbalism', 'fishing', 'skinning', 'smithing', 'woodworking',
    'leatherworking', 'tailoring', 'alchemy', 'cooking', 'enchanting', 'jewelcrafting'];
  ['coins', 'guide', 'nav_combat', 'nav_hero', 'nav_collection', 'nav_merchant', 'nav_records',
    'tab_bag', 'tab_equipment', 'tab_abilities'].forEach(add);
  TRADE_IDS.forEach(function (id) { add('nav_' + id); });

  var CLASS_IDS = ['warden', 'purse', 'pyro', 'stalker', 'lantern', 'vow', 'reaver', 'hex'];
  var PEOPLE_IDS = ['human', 'dwarf', 'gnome', 'halfling', 'orc', 'woodelf', 'tiefling', 'dragonborn'];
  CLASS_IDS.forEach(function (id) { add('class_' + id); });
  PEOPLE_IDS.forEach(function (id) { add('people_' + id); });
  ['faction_hearth', 'faction_thorn'].forEach(add);

  // v4 realm: currencies, pages, tabs, rewards, achievement categories
  ['gtoken', 'warbond', 'mark', 'wyrd', 'standing'].forEach(add);
  ['quests', 'talents', 'house', 'realm', 'market', 'orders', 'exchange', 'war', 'leaderboards', 'titles', 'daily',
    'achievements', 'guide'].forEach(function (id) { add('nav_' + id); });
  ['tab_loadouts', 'tab_general', 'tab_trade', 'tab_faction'].forEach(add);
  ['war_hearth', 'war_thorn', 'pet_ashwolf', 'pet_frosthawk', 'x_strap', 'x_hourglass', 'title_realm'].forEach(add);
  for (t = 1; t <= 5; t++) add('crate' + t);
  var ACH_CATS = ['combat', 'level', 'trades', 'quests', 'collection', 'wealth', 'realm', 'house', 'talents', 'tempering',
    'explore'];
  ACH_CATS.forEach(function (id) { add('ach_' + id); });
  // Token Exchange entries by id (data.js EXCHANGE): the picture of what they give (elixirs, draughts, gems and
  // essences show tier 1)
  var X_ALIAS = { x_might: 'might1', x_guard: 'guard1', x_swift: 'swift1', x_pots: 'pot1', x_gems: 'gem1', x_ess: 'ess1',
    x_wyrd: 'wyrd', x_wyrd_w: 'wyrd', x_mark: 'mark', x_crate: 'crate2', x_t_stalwart: 'title_realm',
    x_t_provisioner: 'title_realm', x_t_banner: 'title_realm', x_pet_ashwolf: 'pet_ashwolf', x_pet_frosthawk: 'pet_frosthawk' };
  Object.keys(X_ALIAS).forEach(function (k) { alias(k, X_ALIAS[k]); });

  // gear(baseKey, tier): the base's icon for that tier's look; no tier = tier 1. Unknown base: null.
  function gear(base, tier) {
    return ICONS[base + clampTier(tier)] || ICONS[base] || null;
  }
  function get(k) { return Object.prototype.hasOwnProperty.call(ICONS, k) ? ICONS[k] : null; }
  function portrait(kind, id) { return get(kind + '_' + id); }

  var API = ICONS;
  function hide(name, v) { Object.defineProperty(API, name, { value: v, enumerable: false }); }
  hide('gear', gear);
  hide('tool', gear);
  hide('get', get);
  hide('portrait', portrait);
  hide('lookOf', lookOf);
  hide('GEAR_BASES', GEAR_BASES);
  hide('TOOLS', TOOLS);
  hide('FILES', FILES);

  if (typeof window !== 'undefined') window.AFK_ICONS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
