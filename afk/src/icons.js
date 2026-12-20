/* ==========================================================================
 * DEPTHCRAWL AFK - icons.js  (icon paths; no DOM, no THREE)
 * ==========================================================================
 * Classic script: sets window.AFK_ICONS in the browser and module.exports
 * under Node. Paths are relative to afk/index.html. Every icon is a 128x128
 * WebP in afk/icons/, made with ComfyUI + FLUX.2 klein (one family: centred
 * object, three-quarter view, warm rim light, dark brown-black ground).
 *
 * Key naming (keys match afk/src/data.js exactly):
 *   ore1..ore5, bar1..bar5, fish1..fish5, food1..food5, burnt  - MATS bag keys
 *     (tier 1..5 = Copper, Iron, Blacksteel, Moonsilver, Dragonglass;
 *      Minnow, Trout, Pike, Eel, Deepfin)
 *   hide, fang, trinket, tallow, resin, scale, gravesilver, bonedust - GOODS
 *   <base><tier> for every BASES key x tier 1..5, e.g. sword3, gloves5
 *     (same as the smithing RECIPES ids) - use AFK_ICONS.gear(base, tier)
 *   pick1..pick5, harpoon1..harpoon5 - tools (RECIPES ids) - AFK_ICONS.tool(tool, tier)
 *   coins, guide, nav_mining, nav_fishing, nav_smithing, nav_cooking, nav_combat,
 *   nav_hero, nav_merchant, nav_records, tab_bag, tab_equipment, tab_abilities
 * AFK_ICONS.get(key) returns the path or null.
 * ========================================================================== */
(function () {
  'use strict';

  var DIR = 'icons/';
  var ICONS = {};
  function add(k) { ICONS[k] = DIR + k + '.webp'; }

  var t;
  for (t = 1; t <= 5; t++) {
    ['ore', 'bar', 'fish', 'food'].forEach(function (p) { add(p + t); });
  }
  add('burnt');
  ['hide', 'fang', 'trinket', 'tallow', 'resin', 'scale', 'gravesilver', 'bonedust'].forEach(add);
  var GEAR_BASES = ['sword', 'dagger', 'staff', 'bow', 'shield', 'dirk', 'censer', 'quiver',
    'helm', 'hauberk', 'greaves', 'gloves', 'boots'];
  var TOOLS = ['pick', 'harpoon'];
  GEAR_BASES.concat(TOOLS).forEach(function (b) { for (var i = 1; i <= 5; i++) add(b + i); });
  ['coins', 'guide', 'nav_mining', 'nav_fishing', 'nav_smithing', 'nav_cooking', 'nav_combat',
    'nav_hero', 'nav_merchant', 'nav_records', 'tab_bag', 'tab_equipment', 'tab_abilities'].forEach(add);

  function clampTier(tier) {
    tier = Math.round(+tier || 1);
    return tier < 1 ? 1 : tier > 5 ? 5 : tier;
  }
  // gear(baseKey, tier): per-tier icon (every base has all five); a base with no
  // tier given gets its tier-1 icon. Unknown base: null.
  function gear(base, tier) {
    var k = base + clampTier(tier);
    return ICONS[k] || ICONS[base] || null;
  }

  var API = ICONS;
  Object.defineProperty(API, 'gear', { value: gear, enumerable: false });
  Object.defineProperty(API, 'tool', { value: gear, enumerable: false });
  Object.defineProperty(API, 'get', { value: function (k) { return ICONS[k] || null; }, enumerable: false });
  Object.defineProperty(API, 'GEAR_BASES', { value: GEAR_BASES, enumerable: false });
  Object.defineProperty(API, 'TOOLS', { value: TOOLS, enumerable: false });

  if (typeof window !== 'undefined') window.AFK_ICONS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
