/* ==========================================================================
 * DEPTHCRAWL AFK - ui.js  (the DOM: top bar, nav, task card, guide, pages, log dock, bag column, popover, modals,
 * new-game screen)
 * ==========================================================================
 * One classic script, one global: AFKUI. No rules here: it reads the state, view() and guideView() and calls AFK's own
 * functions (setTask, queueTask, equip, sellItem ...) through the game object main.js hands it. Every name, perk, zone,
 * trade, slot and tier comes from data.js (AFK_DATA); nothing about the content is written here.
 *
 *   AFKUI.create(game) -> ui       game = { state (getter), act(fn(S)) (runs a change, saves, refreshes), use(bagKey) (food,
 *                                           potion or elixir: its events go to the scene and the log),
 *                                           start({name, cls}), exportSave(), importSave(text) -> error|null,
 *                                           reset(), save(), portrait(look) -> Promise<canvas|null>,
 *                                           foePortrait(zoneId|null, def) -> Promise<canvas|null> }
 *   ui.frame(view)        top bar, task card bars (every frame); nav, guide, page, bag redraw only when what they show changed
 *   ui.events(list)       the rules' events: lines in the log dock, "!" markers on the nav
 *   ui.page(name)         a trade id (mining ... jewelcrafting) | 'combat' | 'quests' | 'talents' | 'hero' | 'collection' | 'house' |
 *                         the realm pages (realmui.js): 'realm' | 'market' (tabs Trade and Quick sell; 'merchant' opens it at Quick sell) | 'orders' | 'exchange' | 'war' | 'daily' |
 *                         'achievements' | 'titles' | 'records' | 'guide' | 'leaderboards'
 *   ui.invTab(name)       'bag' | 'equipment' | 'loadouts' | 'abilities'
 *   ui.logTab(name)       'all' | 'general' | 'trade' | 'faction' (the realm's channels) | 'combat' | 'loot' | 'trades' | 'story'
 *   ui.say(text)          the log's say box (AFK.realmSay)
 *   ui.mobile(name)       phone tab bar: 'tasks' | 'bag' | 'log'
 *   ui.showNewGame() / hideNewGame() / showOffline(summary, seconds) / showMenu() / showSave() / closeModal() / refresh()
 *   ui.iconKeys()         every icon key the screen has asked AFK_ICONS for so far (for matching the icon set)
 * Icons: window.AFK_ICONS (src/icons.js, optional): get(key), gear(base, tier, cls), tool(tool, tier); keys are the data.js bag
 * keys, collectible ids, nav_<page>, tab_<tab>, pet_<fam>, coins. Without it (or when an image fails) every icon falls back
 * to a tinted tile with the item's initials.
 * ========================================================================== */
(function () {
  'use strict';
  var D = window.AFK_DATA, A = window.AFK, C = D.CONST;

  // ---- tables built from data.js ------------------------------------------------------
  var RARITY = D.RARITIES.map(function (r) { return r.name; });
  var SLOT_NAME = { weapon: 'Weapon', offhand: 'Off-hand', head: 'Head', chest: 'Chest', legs: 'Legs', hands: 'Hands', feet: 'Feet', ring1: 'Ring', ring2: 'Ring', neck: 'Neck', ring: 'Ring' };
  var SLOT_LONG = { ring1: 'Ring (left)', ring2: 'Ring (right)' };
  var REASON = { done: 'finished', materials: 'out of materials', level: 'level too low', food: 'out of food', defeats: 'too strong' };
  var EXTRA_PAGES = { combat: 'Combat', quests: 'Quests', talents: 'Talents', hero: 'Hero', collection: 'Collection', house: 'House',
    // v4: the realm's pages (drawn by realmui.js)
    realm: 'Realm', market: 'Market', orders: 'Guild Orders', exchange: 'Exchange', war: 'War Effort', daily: 'Daily Tasks', achievements: 'Achievements',
    titles: 'Titles', records: 'Record Book', guide: 'Item Guide', leaderboards: 'Leaderboards' };
  var PAGE_NAME = {};
  D.TRADE_IDS.forEach(function (t) { PAGE_NAME[t] = D.TRADES[t].name; });
  for (var ep in EXTRA_PAGES) PAGE_NAME[ep] = EXTRA_PAGES[ep];
  function tradesOf(g) { return D.TRADE_IDS.filter(function (t) { return D.TRADES[t].group === g; }); }
  var NAV = [
    ['Gathering', tradesOf('gathering')],
    ['Crafting', tradesOf('crafting')],
    ['Adventure', ['combat', 'quests', 'talents', 'hero']],
    ['Realm', ['realm', 'market', 'orders', 'exchange', 'war', 'daily', 'achievements', 'collection', 'titles', 'records', 'guide', 'leaderboards']],
    ['Town', ['house']]
  ];
  var PAGE_DESC = {
    combat: 'Pick a foe and your hero fights it again and again, eating and drinking between blows. A defeat costs only time.',
    hero: 'Your hero\'s numbers, faction, kit, titles and companions.',
    quests: 'Every zone has a questline of four quests, told in order. Open quests count on their own while you fight, gather and craft; a finished line gives a title, Mason\'s Marks and, in the delves, a talent point.',
    talents: 'Points come with your levels and from the delve questlines. Spend them in three branches; deeper talents need points in their branch first. A reset gives every point back for coins.',
    house: 'Your own house in town. Each room you build or raise gives a lasting bonus; the higher levels need Mason\'s Marks from quests.',
    collection: 'Trophies of the elites and rare beasts you have slain, and the rare mounts that sometimes come with them.',
    records: 'Everything your hero has done, since the first day.'
  };
  // which tier name each trade's rows go by, and the word for its work
  var TRADE_MAT = { mining: 'ore', woodcutting: 'wood', herbalism: 'herb', fishing: 'fish', skinning: 'lea', smithing: 'ore', woodworking: 'wood',
    leatherworking: 'lea', tailoring: 'fibre', alchemy: 'herb', cooking: 'fish', enchanting: 'ess', jewelcrafting: 'gem' };
  var VERB = { mining: 'Mine', woodcutting: 'Cut', herbalism: 'Pick', fishing: 'Catch', skinning: 'Skin' };
  var REFINE_VERB = { smithing: 'Smelt', woodworking: 'Plane', leatherworking: 'Tan', tailoring: 'Weave', alchemy: 'Brew', cooking: 'Cook' };
  var MAKE_VERB = { smithing: 'Smith', woodworking: 'Make', leatherworking: 'Stitch', tailoring: 'Sew', jewelcrafting: 'Set' };
  // the bag's material groups
  var BAG_GROUPS = [
    ['use', 'Food and drink', ['food', 'potion', 'elixir']], ['metal', 'Ore and bars', ['ore', 'bar']], ['wood', 'Wood', ['log', 'plank']],
    ['plant', 'Herbs and cloth', ['herb', 'fibre', 'cloth']], ['fish', 'Fish', ['fish']], ['hide', 'Hides and leather', ['skin', 'leather']],
    ['gem', 'Gems and essences', ['gem', 'essence']], ['goods', 'Goods', ['goods']], ['junk', 'Junk', ['junk']]
  ];
  var KIND_ORDER = ['food', 'potion', 'elixir', 'ore', 'bar', 'log', 'plank', 'herb', 'fibre', 'cloth', 'fish', 'skin', 'leather', 'gem', 'essence', 'goods', 'junk'];
  var USE_PAGE = { ore: ['smithing', 'Smelt it'], bar: ['smithing', 'Smith with it'], log: ['woodworking', 'Plane it'], plank: ['woodworking', 'Work it'],
    herb: ['alchemy', 'Brew with it'], fibre: ['tailoring', 'Weave it'], cloth: ['tailoring', 'Sew with it'], fish: ['cooking', 'Cook it'],
    skin: ['leatherworking', 'Tan it'], leather: ['leatherworking', 'Stitch with it'], gem: ['jewelcrafting', 'Set it'], essence: ['enchanting', 'Enchant with it'] };
  // recipe groups on the trade pages
  function recipeGroup(R) {
    if (R.ench) return [9, 'Enchants'];
    if (R.tool) return [1, 'Tools'];
    if (R.base) { var B = D.BASES[R.base]; return B.slot === 'weapon' || B.slot === 'offhand' ? [2, 'Weapons and off-hands'] : B.slot === 'ring' || B.slot === 'neck' ? [4, 'Jewellery'] : [3, 'Armour']; }
    if (D.FOODS[R.out]) return [5, 'Food'];
    if (D.POTIONS[R.out]) return [6, 'Healing draughts'];
    if (D.ELIXIRS[R.out]) return [7, 'Elixirs'];
    return [0, 'Materials'];
  }
  var ROWS = {};   // ROWS[trade][tier] = [{node} | {recipe}] in page order
  D.TRADE_IDS.forEach(function (t) { ROWS[t] = {}; D.TIERS.forEach(function (T) { ROWS[t][T.t] = []; }); });
  Object.keys(D.NODES).forEach(function (k) { var N = D.NODES[k]; ROWS[N.trade][N.tier].push({ node: N }); });
  Object.keys(D.RECIPES).forEach(function (k) { var R = D.RECIPES[k]; ROWS[R.trade][R.tier].push({ recipe: R }); });
  var NODE_ORDER = { ore: 0, log: 0, herb: 0, fibre: 1, fish: 0, skin: 0 };
  D.TRADE_IDS.forEach(function (t) { for (var tt in ROWS[t]) ROWS[t][tt].sort(function (a, b) {
    if (a.node) return (NODE_ORDER[a.node.id.replace(/\d+$/, '')] || 0) - (NODE_ORDER[b.node.id.replace(/\d+$/, '')] || 0);
    var ga = recipeGroup(a.recipe)[0], gb = recipeGroup(b.recipe)[0];
    return ga - gb || a.recipe.lvl - b.recipe.lvl || (D.SLOTS.indexOf(a.recipe.ench ? a.recipe.ench.slot : '') - D.SLOTS.indexOf(b.recipe.ench ? b.recipe.ench.slot : ''));
  }); });
  var PET_EDGE = { wolf: 'steady, the all-rounder', hawk: 'quick strikes, +8% accuracy', panther: '+12% critical chance', bear: 'slow, heavy blows that stagger' };
  var LOG_TABS = [['all', 'All', 'tab_all'], ['general', 'General', 'tab_general'], ['trade', 'Trade', 'tab_trade'], ['faction', 'Faction', 'tab_faction'], ['combat', 'Combat'], ['loot', 'Loot'], ['trades', 'Trades'], ['story', 'Your story']];
  var FEED_CAT = { general: 'G', trade: 'R', faction: 'F' };

  // ---- small helpers --------------------------------------------------------------
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) {
    n = Math.round(n || 0);
    if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k';
    return n.toLocaleString('en-US');
  }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 0 : d) + '%'; }
  // a drop chance: exact for the tiny ones too (0.0002%)
  function chance(x) {
    var p = x * 100;
    if (p >= 99.95) return '100%';
    if (p >= 10) return p.toFixed(0) + '%';
    if (p >= 1) return p.toFixed(1).replace(/\.0$/, '') + '%';
    if (p >= 0.1) return p.toFixed(2).replace(/0$/, '') + '%';
    return String(+p.toPrecision(2)) + '%';
  }
  function fmtTime(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (h) return h + ' h ' + (m < 10 ? '0' : '') + m + ' m';
    if (m) return m + ' m ' + (sec < 10 ? '0' : '') + sec + ' s';
    return sec + ' s';
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function an(s) { return (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s; }
  function capWords(s) { return String(s).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
  function matName(k) { return D.MATS[k] ? D.MATS[k].name : D.COLLECTIBLES[k] ? D.COLLECTIBLES[k].name : k; }
  function matKind(k) { return D.MATS[k] ? D.MATS[k].kind : 'goods'; }
  function zoneName(id) { var z = A.zoneById(id); return z ? z.name : id; }
  function zoneOfBand(b) { return [D.ZONES[2 * b], D.ZONES[2 * b + 1]]; }
  function foeDefOf(t) {
    var Z = A.zoneById(t.zone); if (!Z) return null;
    if (t.elite === 'only') return Z.elite;
    if (t.foe != null && Z.foes[t.foe]) return Z.foes[t.foe];
    if (t.foeLvl) for (var i = 0; i < Z.foes.length; i++) if (Z.foes[i].lvl === t.foeLvl) return Z.foes[i];
    return null;
  }
  function plural(nm) { return /(ch|sh|s|x)$/.test(nm) ? nm + 'es' : /[^aeiou]y$/.test(nm) ? nm.slice(0, -1) + 'ies' : /wolf$/.test(nm) ? nm.slice(0, -1) + 'ves' : /pack$/.test(nm) ? nm + 's' : nm + 's'; }
  function recipeVerb(R) {
    if (R.ench) return 'Enchant';
    if (R.tool) return 'Make';
    if (R.base) return MAKE_VERB[R.trade] || 'Make';
    if (R.trade === 'smithing' && /^bar/.test(R.out)) return 'Smelt';
    return REFINE_VERB[R.trade] || 'Make';
  }
  function taskName(t) {
    if (!t) return 'Nothing to do';
    if (t.type === 'fight') {
      var f = foeDefOf(t);
      if (f) return 'Hunt ' + (t.elite === 'only' ? 'the elite ' + f.nm : plural(f.nm));
      return 'Fight in ' + zoneName(t.zone) + (t.elite === 'only' ? ' (elites only)' : t.elite === 'never' ? ' (no elites)' : '');
    }
    if (t.type === 'gather') { var N = D.NODES[t.node]; return (VERB[N.trade] || 'Gather') + ' ' + matName(N.out).replace(/^Raw /, ''); }
    var R = D.RECIPES[t.recipe];
    if (R.ench) return 'Enchant: ' + R.name.replace(/ Enchant \(.*\)$/, '') + ' (' + (SLOT_LONG[R.ench.slot] || SLOT_NAME[R.ench.slot]).toLowerCase() + ')';
    return recipeVerb(R) + ' ' + R.name.replace(/^Grilled /, '');
  }
  function bar(cls, v, max, label) {
    var w = max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
    return '<div class="bar ' + cls + '"><i style="width:' + w.toFixed(1) + '%"></i><span>' + (label || '') + '</span></div>';
  }
  function kv(k, v, cls) { return '<div class="kv' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function statNum(k, v) {
    var pc = ['crit', 'haste', 'accuracy', 'evasion', 'block'].indexOf(k) >= 0;
    return pc ? pct(v, 1) : k === 'power' ? v.toFixed(1) : String(Math.round(v));
  }
  var SAME = 2;   // items closer than this (0.2% of the hero's worth) are called about the same
  // (the item's own numbers; what its affixes add stands in their own lines. fam: the hero's armour family)
  function itemStatLines(it, fam) {
    var s = A.itemStats({ base: it.base, tier: it.tier, ilvl: it.ilvl, rar: it.rar, slot: it.slot, aff: [] }, fam), out = [];
    if (s.dmax) out.push(['Damage', s.dmin.toFixed(1) + ' - ' + s.dmax.toFixed(1)], ['Speed', s.interval.toFixed(1) + ' s']);
    if (s.armour) out.push(['Armour', Math.round(s.armour)]);
    if (s.block) out.push(['Block', pct(s.block)]);
    if (s.mana) out.push(['Mana', '+' + Math.round(s.mana)]);
    if (s.power) out.push(['Power', '+' + s.power.toFixed(1)]);
    if (s.hp) out.push(['Health', '+' + Math.round(s.hp)]);
    if (s.accuracy) out.push(['Accuracy', '+' + pct(s.accuracy)]);
    return out;
  }
  function affText(a) { return '+' + statNum(a[0], a[1]) + ' ' + D.AFFIXES[a[0]].name; }
  function xpLabel(xp, nxt) { return nxt === Infinity ? 'Max level' : fmt(xp) + ' / ' + fmt(nxt) + ' XP'; }
  function buffText(b) { var X = D.ELIXIR_KINDS[b.kind]; return '+' + pct(b.v, 1) + ' ' + (X ? X.text : b.stat); }
  function bandOf(Z) { return Z.band; }
  // v3 effect texts: a talent or house effect key and a value -> '+3% damage' (the words from D.TALENT_FX; the house's own
  // few keys phrased here)
  var HOUSE_FX = { food: 'food heals % more', herbYield: '+% chance of a second herb or fibre', alone: '+% damage when you fight alone',
    bag: '+# bag slots', trophy: '+% damage and health for each collectible found', offlineH: '+# hours of time away counted' };
  function pctv(v) { return (Math.round(v * 1000) / 10) + '%'; }
  function fxText(key, v) {
    var F = HOUSE_FX[key] ? { text: HOUSE_FX[key], pct: /%/.test(HOUSE_FX[key]) } : D.TALENT_FX[key];
    if (!F) return key + ' ' + v;
    return F.text.replace('%', F.pct ? pctv(v) : '').replace('#', Math.round(v * 100) / 100).replace(/^\+\s*/, '+');
  }
  function fxList(fx) { var out = []; for (var k in fx) if (fx[k]) out.push(fxText(k, fx[k])); return out; }
  // a cost {ins, coins} as inline chips with have-counts
  function costHtml(S, cost) {
    if (!cost) return '';
    var out = [];
    for (var k in cost.ins) { var have = S.bag[k] || 0, n = cost.ins[k]; out.push('<span class="inl cst ' + (have >= n ? 'ok' : 'no') + '">' + n + ' ' + matIcon(k, 'xs') + esc(matName(k)) + ' <small>(' + fmt(have) + ')</small></span>'); }
    out.push('<span class="inl cst ' + (S.coins >= cost.coins ? 'ok' : 'no') + '">' + coinIcon() + fmt(cost.coins) + '</span>');
    return out.join(' ');
  }
  function pips(n, max, cls) { var h = '<span class="pips ' + (cls || '') + '">'; for (var i = 0; i < max; i++) h += '<i class="' + (i < n ? 'on' : '') + '"></i>'; return h + '</span>'; }

  // ---- icons (AFK_ICONS when there, else a tinted tile with initials) --------------------
  var asked = {};
  function icons() { return window.AFK_ICONS || null; }
  function iconUrl(key) {
    asked[key] = 1;
    var I = icons(); if (!I) return null;
    try { if (typeof I.get === 'function') return I.get(key) || null; } catch (e) { return null; }
    return typeof I[key] === 'string' ? I[key] : null;
  }
  var lookCls = null;   // (the class looking: its own armour's pictures: icons.js gear)
  function gearUrl(base, tier) { asked[base + tier] = 1; var I = icons(); try { return I && typeof I.gear === 'function' ? I.gear(base, tier, lookCls ? lookCls() : null) || null : null; } catch (e) { return null; } }
  function toolUrl(tool, tier) { asked[tool + tier] = 1; var I = icons(); try { return I && typeof I.tool === 'function' ? I.tool(tool, tier) || null : iconUrl(tool + tier); } catch (e) { return null; } }
  function initials(name) { var w = String(name).replace(/^(Raw|The) /, '').split(/[\s-]+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase(); }
  function ico(url, fb, cls, tip) {
    cls = 'ico ' + (cls || '');
    var t = tip ? ' data-tip="' + esc(tip) + '"' : '';
    if (!url) return '<span class="' + cls + ' fb"' + t + '>' + esc(fb) + '</span>';
    return '<span class="' + cls + '" data-fb="' + esc(fb) + '"' + t + '><img src="' + esc(url) + '" alt="" draggable="false"></span>';
  }
  // hover tooltips (2026-12-21): every item icon carries data-tip (k:<bag key>, i:<item id>, b:<base>:<tier>, t:<tool>:<tier>,
  // c:<collectible>); ui.js's tooltip reads it. Items are kept by id (the latest copy) so a tip can find bag, worn, offered
  // and listed gear alike.
  var tipItems = {}, tipAnon = 0;
  function tipOfItem(it) { var id = it.id != null ? 'n' + it.id : 'a' + (++tipAnon % 2000); tipItems[id] = it; return 'i:' + id; }
  // a failed image becomes the fallback tile (one listener for the whole page)
  document.addEventListener('error', function (e) {
    var im = e.target; if (!im || im.tagName !== 'IMG' || !im.parentNode || !im.parentNode.hasAttribute || !im.parentNode.hasAttribute('data-fb')) return;
    var p = im.parentNode; p.classList.add('fb'); p.textContent = p.getAttribute('data-fb');
  }, true);
  function matTint(k) {
    var M = D.MATS[k]; if (!M) return 't0';
    if (M.kind === 'ore' || M.kind === 'bar') return 't' + Math.min(12, M.tier);
    return 'k-' + M.kind;
  }
  function matIcon(k, size) { return ico(iconUrl(k), initials(matName(k)), (size || '') + ' ' + matTint(k), D.MATS[k] ? 'k:' + k : D.COLLECTIBLES[k] ? 'c:' + k : null); }
  var BASE_CODE = { sword: 'Sw', dagger: 'Dg', staff: 'St', bow: 'Bw', mace: 'Mc', hammer: 'Wh', greataxe: 'Ax', wand: 'Wd', shield: 'Sh', dirk: 'Dk', censer: 'Cn',
    quiver: 'Qv', relic: 'Rl', grimoire: 'Gr', helm: 'Hm', hauberk: 'Hb', greaves: 'Gv', gloves: 'Gl', boots: 'Bt', hood: 'Hd', jerkin: 'Jk', breeches: 'Br',
    bracers: 'Bc', treads: 'Td', cowl: 'Cw', robe: 'Rb', trousers: 'Tr', wraps: 'Wr', slippers: 'Sl', ring: 'Rg', amulet: 'Am' };
  function itemIcon(it, size) { return ico(gearUrl(it.base, it.tier), BASE_CODE[it.base] || initials(it.base), (size || '') + ' t' + Math.min(12, it.tier), tipOfItem(it)); }
  function baseIcon(base, tier, size) { return ico(gearUrl(base, tier), BASE_CODE[base] || initials(base), (size || '') + ' t' + Math.min(12, tier), D.BASES[base] ? 'b:' + base + ':' + tier : null); }
  function toolIcon(tool, tier, size) { return ico(toolUrl(tool, tier), D.TOOLS[tool].name.split(' ').pop().slice(0, 2), (size || '') + ' t' + Math.min(12, tier), 't:' + tool + ':' + tier); }
  function navIcon(id, size) { return ico(iconUrl('nav_' + id), PAGE_NAME[id] ? PAGE_NAME[id].slice(0, 2) : id.slice(0, 2), (size || '') + ' navi'); }
  function coinIcon(size) { var u = iconUrl('coins'); return u ? ico(u, '', (size || 'xs') + ' plain coin img') : '<span class="ico ' + (size || 'xs') + ' coin"></span>'; }
  function recipeIcon(R, size) {
    if (R.base) return baseIcon(R.base, R.tier, size);
    if (R.tool) return toolIcon(R.tool, R.tier, size);
    if (R.ench) return ico(iconUrl('ess' + R.tier), initials(matName('ess' + R.tier)), (size || '') + ' k-essence');
    return matIcon(R.out, size);
  }
  function collIcon(key, size, found) { var Co = D.COLLECTIBLES[key]; return ico(iconUrl(key), initials(Co.name), (size || '') + ' k-coll' + (found ? '' : ' unfound'), 'c:' + key); }

  function create(game) {
    var ui = {}, feed = [], marks = {}, portraits = {}, popAt = null;
    lookCls = function () { return game.state ? game.state.cls : null; };
    var st8 = { page: 'combat', spot: {}, show: {}, placeOff: null, inv: 'bag', log: 'all', mobile: 'tasks', count: 0, tier: {}, band: null, zone: null, roam: 'auto', bagTab: 'all', enchSlot: 'weapon',
      qband: null, qshow: {}, temper: 'weapon', trackHide: null, loMsg: null, rename: null, navShut: {}, who: false };
    var sig = { nav: '', card: '', guide: '', page: '', inv: '', log: '', track: '' };
    var el = {
      coins: $('#tCoins'), coinIco: $('#tCoinIco'), away: $('#tAway'), tok: $('#tTok'), bond: $('#tBond'), bondBox: $('#tBondBox'),
      heroName: $('#hName'), heroSub: $('#hSub'), heroTitle: $('#hTitle'), track: $('#qTrack'), hp: $('#hHp'), mana: $('#hMana'), xp: $('#hXp'),
      nav: $('#nav'), card: $('#taskCard'), guide: $('#guide'), page: $('#page'), logTabs: $('#logTabs'), logList: $('#logList'),
      invTabs: $('#invTabs'), invBody: $('#invBody'), pop: $('#pop'), modal: $('#modal'), ng: $('#newgame'), mTabs: $('#mTabs'),
      actPill: $('#actPill'), whoPop: $('#whoPop'), sayForm: $('#sayForm'), sayIn: $('#sayIn')
    };
    el.coinIco.innerHTML = coinIcon('sm');
    // the v4 realm pages (realmui.js) get this file's helpers
    var RX = window.AFKRealmUI ? window.AFKRealmUI.create({
      esc: esc, fmt: fmt, kv: kv, bar: bar, pct: pct, chance: chance, matIcon: matIcon, matName: matName, coinIcon: coinIcon, ico: ico, iconUrl: iconUrl, pageHead: pageHead,
      st8: st8, game: game, ui: ui, toast: toast, modal: modal, closePop: closePop, el: el, cap: cap, capWords: capWords, initials: initials, groupOf: groupOf, BAG_GROUPS: BAG_GROUPS,
      KIND_ORDER: KIND_ORDER, itemIcon: itemIcon, baseIcon: baseIcon, RARITY: RARITY, SLOT_NAME: SLOT_NAME, itemStatLines: itemStatLines, zoneName: zoneName,
      titleSource: titleSource, statsHtml: statsHtml, tipOf: tipOfItem, fmtTime: fmtTime, quickSell: quickSell, quickSig: function (S) { return S.items.map(itSig).join(',') + gearSig(S) + JSON.stringify(st8.bulk) + JSON.stringify(S.loadouts); }, foundIn: foundIn, foundFrom: foundFrom
    }) : null;
    ui.rx = RX;
    if ($('#tTokIco')) $('#tTokIco').innerHTML = matIcon('gtoken', 'sm');
    if ($('#tBondIco')) $('#tBondIco').innerHTML = matIcon('warbond', 'sm');
    ['#tTokBox', '#tBondBox'].forEach(function (s) { var n = $(s); if (n) n.addEventListener('click', function () { ui.page(n.getAttribute('data-go')); }); });
    // the offline cap badge: the rules' cap (12 h, 4 h below hero level 10; + the Shrine's and the charms')
    var awayH = -1;
    // below the level of the full cap: "12 h from hero level 10" (the Shrine's and the charms' hours counted in)
    function capNote(S) { return S.hero.lvl < C.offlineFull ? Math.round((A.offlineCap(S) - A.offlineBase(S) + C.offlineCap) / 3600) + ' h from hero level ' + C.offlineFull : ''; }
    function awayBadge(S) {
      var h = Math.round(A.offlineCap(S) / 3600), more = h - A.offlineBase(S) / 3600, key = h + '|' + capNote(S); if (key === awayH) return; awayH = key;
      el.away.innerHTML = '&#9790; ' + h + 'h';
      el.away.title = 'Time away that still counts: up to ' + h + ' hours' + (more ? ' (' + more + ' of them from the Shrine and charms)' : '') + (capNote(S) ? '; ' + capNote(S) : '') + '.';
    }

    // ---- XP an hour -----------------------------------------------------------------------
    // measured from what the running task really brings: the hero's or the trade's XP events of the last 10 minutes of game time, from the first to the
    // last of them (before there are two: since the task was begun). A new task starts afresh; quest rewards are no part of it.
    var rate = { key: '', who: '', t0: 0, ev: [], v: 0 };
    function rateTask(S) {
      var t = S.tasks[0], k = t ? [t.type, t.zone, t.foe, t.foeLvl, t.elite, t.node, t.recipe].join('|') : '';
      if (rate.S !== S || rate.key !== k) rate = { S: S, key: k, who: !t ? '' : t.type === 'fight' ? 'hero' : t.type === 'gather' ? D.NODES[t.node].trade : D.RECIPES[t.recipe].trade, t0: S.clock, ev: [], v: 0 };
    }
    function rateEvents(S, list) {
      rateTask(S); var R = rate, n = R.ev.length;
      list.forEach(function (e) { if (e.type === 'xp' ? R.who === 'hero' : e.type === 'tradeXp' && e.trade === R.who) R.ev.push([e.t, e.amount]); });
      if (R.ev.length === n) return;
      var last = R.ev[R.ev.length - 1][0]; while (R.ev.length > 2 && (last - R.ev[0][0] > 600 || R.ev[1][0] - R.ev[0][0] > 600)) R.ev.shift();
      var first = R.ev[0], sum = 0, dt; R.ev.forEach(function (x) { sum += x[1]; });
      if (last > first[0]) { sum -= first[1]; dt = last - first[0]; } else dt = last - R.t0;
      if (dt > 0.5) R.v = sum / dt * 3600;
    }
    // ' · 1,240 / h' for the hero's bar or a trade's while that XP is being earned, else ''
    function perHour(S, who) { rateTask(S); return rate.who === who && rate.v > 0 ? '  \u00b7  ' + fmt(rate.v) + ' / h' : ''; }

    // ---- top bar ------------------------------------------------------------------------
    function setBar(node, v, max, label) {
      var i = node.firstChild, s = node.lastChild, w = max > 0 ? Math.max(0, Math.min(100, v / max * 100)) : 0;
      var ws = w.toFixed(1) + '%'; if (i.style.width !== ws) i.style.width = ws; if (s.textContent !== label) s.textContent = label;
    }
    function setText(node, t) { if (node && node.textContent !== t) node.textContent = t; }
    function topBar(v, S) {
      var H = v.hero;
      setText(el.heroName, H.name);
      setText(el.heroSub, (window.innerWidth < 380 ? 'Lv ' : 'Level ') + H.lvl + ' ' + D.CLASSES[H.cls].name + (window.innerWidth <= 820 ? '' : ' \u00b7 ' + D.FACTIONS[S.faction].name.replace(/^The /, '')));   // (a phone has no room for the faction)
      setBar(el.hp, H.hp, H.maxHp, 'Health ' + fmt(H.hp) + ' / ' + fmt(H.maxHp) + (v.ward ? '  \u00b7  Ward ' + fmt(v.ward) : ''));
      el.mana.style.display = H.maxMana ? '' : 'none';
      if (H.maxMana) setBar(el.mana, H.mana, H.maxMana, 'Mana ' + fmt(H.mana) + ' / ' + fmt(H.maxMana) + (v.kindle ? '  \u00b7  Kindling ' + v.kindle : ''));
      setBar(el.xp, H.xpNext === Infinity ? 1 : H.xp, H.xpNext === Infinity ? 1 : H.xpNext, H.xpNext === Infinity ? 'Max level' : 'XP ' + fmt(H.xp) + ' / ' + fmt(H.xpNext) + perHour(S, 'hero'));
      setText(el.coins, fmt(S.coins));
      if (el.tok) setText(el.tok, fmt(S.bag.gtoken || 0));
      if (el.bond) setText(el.bond, fmt(S.bag.warbond || 0));
      var T = S.title && D.TITLES[S.title];
      if (el.heroTitle) { setText(el.heroTitle, T ? T.name : ''); el.heroTitle.style.display = T ? '' : 'none'; }
      awayBadge(S);
    }

    // ---- per frame --------------------------------------------------------------------------
    ui.frame = function (v) {
      if (ui.tipTick) ui.tipTick();
      var S = game.state; if (!S) return;
      if (!qSeeded) seedProg(S);
      topBar(v, S);
      actPill(S);
      var s;
      s = navSig(S); if (s !== sig.nav) { sig.nav = s; renderNav(S); }
      taskCard(v, S);
      s = guideSig(S); if (s !== sig.guide) { sig.guide = s; renderGuide(S); }
      s = trackSig(S); if (s !== sig.track) { sig.track = s; renderTrack(S); }
      s = pageSig(S, v); if (s !== sig.page) { sig.page = s; renderPage(S); }
      s = invSig(S, v); if (s !== sig.inv) { sig.inv = s; renderInv(S, v); }
      if (sig.log === '') { sig.log = 'x'; renderLog(); }
      placeNav();
    };
    ui.refresh = function () { for (var k in sig) sig[k] = ''; qSeeded = false; ui.placeDirty = true; };
    // the quests' progress as last seen (a log line when an objective finishes)
    var qSeeded = false;
    function seedProg(S) { qSeeded = true; for (var id in S.quests.active) qProg[id] = S.quests.active[id].slice(); }
    // a new hero: the last one's log lines and marks go
    ui.newHero = function () { feed.length = 0; foeNm0 = null; for (var k in marks) delete marks[k]; for (var q in qProg) delete qProg[q]; st8.band = null; st8.zone = null; st8.tier = {}; st8.qband = null; st8.trackHide = null; st8.loMsg = null; st8.inp = {}; if (st8.mk) { st8.mk.key = null; st8.mk.hl = null; } if (st8.gd) st8.gd.key = null; actKey = ''; ui.refresh(); renderLog(); };
    ui.iconKeys = function () { return Object.keys(asked).sort(); };

    // ---- nav -------------------------------------------------------------------------------
    function navLevel(S, id) {
      if (S.trades[id]) { var T = S.trades[id], cp = A.tradeCap(S); return { lvl: T.lvl, xp: T.xp, nxt: A.tradeXpToNext(T.lvl), capped: T.lvl >= cp && T.lvl < C.maxLevel }; }
      if (id === 'quests') return { lvl: Object.keys(S.quests.done).length + '/' + Object.keys(D.QUESTS).length, small: true };
      if (id === 'talents') { var tv = A.talentPoints(S), sp = 0; for (var r in S.talents.ranks) sp += S.talents.ranks[r]; return { lvl: tv - sp > 0 ? (tv - sp) + ' free' : sp ? sp + '' : '', small: tv - sp > 0, free: tv - sp > 0 }; }
      if (id === 'house') { var hl = 0, hm = 0; D.ROOM_IDS.forEach(function (k) { hl += S.house[k] || 0; hm += D.ROOMS[k].max; }); return S.hero.lvl < C.houseLvl ? { lvl: 'lvl ' + C.houseLvl, small: true } : { lvl: hl + '/' + hm, small: true }; }
      if (id === 'combat') return { lvl: S.hero.lvl, xp: S.hero.xp, nxt: A.xpToNext(S.hero.lvl) };
      if (id === 'hero') return { lvl: S.hero.lvl };
      if (id === 'collection') return { lvl: Object.keys(S.collection || {}).length + '/' + Object.keys(D.COLLECTIBLES).length, small: true };
      if (RX && S.realm) return RX.navLevel(S, id);
      return null;
    }
    function navSig(S) { return st8.page + JSON.stringify(S.trades) + S.hero.lvl + '|' + Math.floor(S.hero.xp) + JSON.stringify(marks) + Object.keys(S.collection || {}).length + '|' + Object.keys(S.quests.done).length + JSON.stringify(S.talents) + JSON.stringify(S.house) + JSON.stringify(st8.navShut) + (RX && S.realm ? RX.navSig(S) : ''); }
    function renderNav(S) {
      var h = '';
      NAV.forEach(function (g) {
        var shut = !!st8.navShut[g[0]], rows = '', bangs = 0;
        g[1].forEach(function (p) {
          var L = navLevel(S, p);
          var full = L && L.capped, bang = marks[p] || (L && (L.free || L.bang));
          if (bang) bangs++;
          if (shut && st8.page !== p) return;
          rows += '<button class="nv' + (st8.page === p ? ' on' : '') + '" data-page="' + p + '">' + navIcon(p) +
            '<span class="nm">' + PAGE_NAME[p] + '</span><span class="lv' + (L && L.small ? ' sm' : '') + (full ? ' capd' : '') + '"' + (full ? ' title="At the cap for your hero level"' : L && L.title ? ' title="' + esc(L.title) + '"' : '') + '>' + (L ? L.lvl : '') + '</span>' +
            (L && L.nxt ? bar('thin ' + (p === 'combat' ? 'xp' : full ? 'capb' : 'gold'), L.nxt === Infinity || full ? 1 : L.xp, L.nxt === Infinity || full ? 1 : L.nxt) : '') +
            (bang ? '<span class="new" title="' + esc(marks[p] ? 'Something new' : L.free ? 'Talent points to spend' : L.bangText || 'Something to do') + '">!</span>' : '') + '</button>';
        });
        h += '<button class="ng-h' + (shut ? ' shut' : '') + '" data-navg="' + g[0] + '" title="' + (shut ? 'Show' : 'Hide') + ' this group"><span>' + g[0] + '</span>' + (shut && bangs ? '<i class="nb">' + bangs + '</i>' : '') + '<span class="car">' + (shut ? '&#9656;' : '&#9662;') + '</span></button>' + rows;
      });
      el.nav.innerHTML = h;
    }
    el.nav.addEventListener('click', function (e) {
      var g = e.target.closest('[data-navg]'); if (g) { var k = g.getAttribute('data-navg'); st8.navShut[k] = !st8.navShut[k]; sig.nav = ''; return; }
      var b = e.target.closest('[data-page]'); if (b) ui.page(b.getAttribute('data-page'));
    });
    // the place the open page shows in the scene (a trade's work place at the page's tier, the Combat page's zone) for VIEW_MS after
    // the left-menu click (or a band / zone / tier pick); null otherwise. main.js shows it when it is not where the hero is working.
    var VIEW_MS = 15000;
    // the 3D places (places3d.js): the page -> { id, focus }; a realm page brings its own (realmui.js: pages[p].place(S), placeData(id, S))
    var PLACE_OF = {
      house: function () { return { id: 'house', focus: st8.spot.house || null }; }
    };
    function placeOf() {
      var S = game.state, p = st8.page, f = PLACE_OF[p] || (RX && RX.placeOf && RX.placeOf(p)), r = S && f ? f(S) : null;
      return r && window.AFKPlaces && window.AFKPlaces.get(r.id) ? r : null;
    }
    // plain JSON of the state the place shows
    ui.placeData = function (id) {
      var S = game.state; if (!S) return null;
      if (id === 'house') return houseData(S);
      return RX && RX.placeData ? RX.placeData(id, S) : null;
    };
    ui.placeLeave = function () { st8.placeOff = st8.page; };
    ui.taskName = function (t) { return taskName(t); };
    // look at a spot of the shown place (the arrows on the banner, a room's card)
    ui.placeSpot = function (id, spot) { st8.spot[id] = spot; st8.placeOff = null; ui.placeDirty = true; };
    ui.placeStep = function (d) {
      if (RX && RX.show(game.state)) { RX.showStep(d); return; }
      var r = placeOf(); if (!r) return; var def = window.AFKPlaces.get(r.id), o = def.order || []; if (!o.length) return;
      var i = Math.max(0, o.indexOf(r.focus || def.first || o[0])); ui.placeSpot(r.id, o[(i + d + o.length) % o.length]);
    };
    // the part of the banner no card lies over, as shares of it: { x0, x1, y0, y1 } (looked up twice a second)
    var freeAt = 0, freeR = { x0: 0.03, x1: 0.97, y0: 0.05, y1: 0.95 };
    ui.freeRect = function () {
      var now = performance.now(); if (now - freeAt < 500) return freeR; freeAt = now;
      var b = el.card.parentNode.getBoundingClientRect(); if (!b.width || !b.height) return freeR;
      var x0 = 0.02, y0 = 0.05, x1 = 0.98, cards = [el.card, document.getElementById('qTrack')], small = b.width < 560;
      cards.forEach(function (c) {
        if (!c) return; var q = c.getBoundingClientRect(); if (!q.width || !q.height) return;
        if (small) y0 = Math.max(y0, Math.min(0.4, (q.bottom - b.top) / b.height));   // (a phone: the cards lie side by side along the top)
        else x0 = Math.max(x0, Math.min(0.45, (q.right - b.left + 8) / b.width));
      });
      var y1 = 0.93; if (capOn) { y1 = Math.max(0.4, (capEl.getBoundingClientRect().top - b.top) / b.height); if (!small) y0 = 0.03; }
      freeR = { x0: x0, x1: x1, y0: y0, y1: y1 }; return freeR;
    };
    // the arrows over the banner with the spot's words between them
    var navEl = null, capEl = null, capOn = false, stage = el.card.parentNode;
    // the words of what the hall shows (realmui.js RX.caption) along the banner's foot: page text, always as large, always as high
    function showCap(pv) {
      var S = game.state, hall = !!(RX && pv && pv.mode === 'place' && pv.id === 'hall'), q = hall ? RX.show(S) : null, c = hall ? RX.caption(S) : null;
      if (!c) { if (capOn) { capOn = false; freeAt = 0; capEl.style.display = 'none'; stage.classList.remove('show', 'capped'); sig.cap = ''; } return null; }
      if (!capEl) { capEl = document.createElement('div'); capEl.className = 'showcap'; stage.appendChild(capEl); }
      if (!capOn) { capOn = true; capEl.style.display = ''; } stage.classList.add('capped');
      if (stage.classList.contains('show') !== !!q) { stage.classList.toggle('show', !!q); freeAt = 0; }
      var h = '<div class="sct">' + esc(c.top || '') + '</div><div class="scn"><b>' + esc(c.name) + '</b>' + (c.tag ? '<em' + (c.on ? ' class="on"' : '') + '>' + esc(c.tag) + '</em>' : '') + '</div>' +
        c.lines.map(function (t) { return t ? '<div class="scl">' + esc(t) + '</div>' : ''; }).join('') + (c.bar ? '<div class="scl scb"><i><u style="width:' + (c.bar[1] ? Math.min(100, c.bar[0] / c.bar[1] * 100) : 0).toFixed(1) + '%"></u></i>' + fmt(c.bar[0]) + ' / ' + fmt(c.bar[1]) + '</div>' : '');
      if (sig.cap !== h) { sig.cap = h; capEl.innerHTML = h; var nm = capEl.querySelector('.scn'); if (nm.scrollWidth > nm.clientWidth) nm.classList.add('long'); }
      // (its row or tile on the page is marked)
      if (q) { var m = el.page.querySelector('.seen[data-show]'); if (!m || m.getAttribute('data-show') !== q.item.id) Array.prototype.forEach.call(el.page.querySelectorAll('[data-show]'), function (n) { n.classList.toggle('seen', n.getAttribute('data-show') === q.item.id); }); }
      return q;
    }
    // a swipe across the banner goes through the pieces too
    var swipe = null;
    stage.addEventListener('pointerdown', function (e) { swipe = capOn && e.pointerType !== 'mouse' && !e.target.closest('button, .taskcard, .qtrack') ? [e.clientX, e.clientY, e.pointerId] : null; });
    stage.addEventListener('pointerup', function (e) { if (!swipe || swipe[2] !== e.pointerId) return; var dx = e.clientX - swipe[0], dy = e.clientY - swipe[1]; swipe = null; if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.4) ui.placeStep(dx < 0 ? 1 : -1); });
    stage.addEventListener('pointercancel', function () { swipe = null; });
    function placeNav() {
      var pv = ui.viewPlace(); if (st8.page === 'house') markRoom(pv);
      var q = showCap(pv), def = pv && pv.mode === 'place' ? window.AFKPlaces.get(pv.id) : null, on = !!(q || def && def.order && def.order.length);
      if (!on) { if (navEl) navEl.style.display = 'none'; return; }
      if (!navEl) {
        navEl = document.createElement('div'); navEl.className = 'placenav'; navEl.innerHTML = '<button data-d="-1" title="Previous (left arrow)" aria-label="Previous">&#8249;</button><span></span><button data-d="1" title="Next (right arrow)" aria-label="Next">&#8250;</button>';
        navEl.addEventListener('click', function (e) { var b = e.target.closest('[data-d]'); if (b) ui.placeStep(+b.getAttribute('data-d')); }); el.card.parentNode.appendChild(navEl);
      }
      navEl.style.display = ''; var f = pv.focus || def.first, t = q ? (q.i + 1) + ' / ' + q.n : def.label ? def.label(f, ui.placeData(pv.id)) : '';
      if (sig.placeNav !== t) { sig.placeNav = t; navEl.children[1].textContent = t; }
    }
    // the card of the room the banner looks at is marked
    function markRoom(pv) { var f = st8.page === 'house' && pv && pv.mode === 'place' ? pv.focus || 'hearth' : ''; Array.prototype.forEach.call(el.page.querySelectorAll('.room'), function (c) { c.classList.toggle('seen', c.getAttribute('data-room') === f); }); }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      var pv = ui.viewPlace(); if (!pv || pv.mode !== 'place' || !document.getElementById('modal').classList.contains('hidden')) return;
      ui.placeStep(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault();
    });
    ui.viewPlace = function () {
      var pl = st8.placeOff === st8.page ? null : placeOf();
      if (pl) return { mode: 'place', id: pl.id, focus: pl.focus || null };   // (for as long as the page is open)
      if (!st8.viewAt || Date.now() - st8.viewAt > VIEW_MS) return null;
      if (D.TRADES[st8.page]) return st8.viewTierOf === st8.page ? { mode: 'work', trade: st8.page, tier: st8.viewTier || 1, slot: st8.page === 'enchanting' ? st8.enchSlot : undefined } : null;   // (once the page has drawn)
      if (st8.page === 'combat' && st8.viewZone) return { mode: 'fight', zone: st8.viewZone };
      return null;
    };
    ui.page = function (name) {
      st8.bulk = null; if (name === 'merchant') { name = 'market'; st8.mk.tab = 'quick'; }   // (the merchant is the market page's Quick sell)
      if (!PAGE_NAME[name]) return;
      st8.page = name; st8.placeOff = null; st8.show = {}; st8.showAt = performance.now(); delete marks[name]; sig.nav = ''; sig.page = ''; el.page.scrollTop = 0; closePop();
      st8.viewAt = Date.now();   // (the scene shows this page's place for a while: ui.viewPlace)
      if (st8.mobile !== 'tasks' && window.innerWidth <= 820) ui.mobile('tasks');
    };

    // ---- the current task card (over the scene) ------------------------------------------------
    var cardEl = {};
    function taskCard(v, S) {
      var t = v.task, F = v.foe;
      var key = JSON.stringify(t) + '|' + JSON.stringify(v.queue) + '|' + (F ? F.name + F.lvl + F.elite + F.rare : '') + '|' + v.phase;
      if (key !== sig.card) {
        sig.card = key;
        var h = '<div class="tt"><span class="tn"></span>' + (t ? '<button class="btn danger xs" data-act="cancel" data-i="0" title="Stop this task">Stop</button>' : '') + '</div>' +
          '<div class="ts"></div>' + '<div class="bar"><i></i><span></span></div>';
        if (v.queue.length) h += '<div class="chips">' + v.queue.map(function (q, i) {
          return '<span class="qchip" title="Queued"><span>' + (i + 1) + '. ' + esc(taskName(q)) + (q.count ? ' x' + q.count : '') + '</span><button class="x" data-act="cancel" data-i="' + (i + 1) + '" title="Remove">&times;</button></span>';
        }).join('') + '</div>';
        el.card.innerHTML = h;
        cardEl = { tn: el.card.querySelector('.tn'), ts: el.card.querySelector('.ts'), bar: el.card.querySelector('.bar') };
        el.card.classList.toggle('elite', !!(F && F.elite));
        el.card.classList.toggle('rare', !!(F && F.rare));
      }
      var name = t ? taskName(t) : 'No task', sub = '', bv = 0, bm = 1, bl = '', bcls = 'gold';
      var p = v.phase;
      if (!t) { sub = 'Pick a foe on Combat, or a trade.'; bl = 'Idle'; }
      else if (t.type === 'fight') {
        var cnt = t.done + ' slain' + (t.count ? ' of ' + t.count : '');
        if (F) {
          sub = cnt + ' \u00b7 ' + (F.rare ? esc(F.title) + ' (' + esc(F.name) + ')' : capWords(F.name)) + ' lvl ' + F.lvl + (F.elite ? ' <em>Elite</em>' : F.rare ? ' <em class="rare">Rare</em>' : '');
          bv = F.hp; bm = F.maxHp; bcls = 'fhp'; bl = (p === 'approach' ? 'Closing in \u00b7 ' : '') + fmt(F.hp) + ' / ' + fmt(F.maxHp);
        } else {
          sub = cnt + (v.streak > 1 ? ' \u00b7 streak ' + v.streak : '');
          if (p === 'rest') { bv = 1 - v.phaseLeft / C.restTime; bl = 'Resting'; }
          else if (p === 'recover') { bv = 1 - v.phaseLeft / C.recoverTime; bl = 'Back on your feet in ' + Math.ceil(v.phaseLeft) + ' s'; bcls = 'hp'; }
          else if (p === 'loot') { bv = 1; bl = 'Looting'; }
          else { bl = 'Looking for a foe'; }
        }
      } else {
        var req = t.type === 'gather' ? D.NODES[t.node] : D.RECIPES[t.recipe];
        var tot = A.actionTime(S, req.trade, req.lvl);
        sub = t.done + ' done' + (t.count ? ' of ' + t.count : '') + ' \u00b7 ' + tot.toFixed(1) + ' s each';
        var hr = game.homeRoom && game.homeRoom(req.trade); if (hr) sub += ' \u00b7 ' + (hr === 'hearth' ? 'at' : 'in') + ' your ' + D.ROOMS[hr].name.toLowerCase();   // (worked in the hero's own house)
        if (v.action) { bv = 1 - v.action.left / tot; bl = Math.max(0, v.action.left).toFixed(1) + ' s'; } else bl = 'Getting ready';
      }
      if (cardEl.tn.textContent !== name) cardEl.tn.textContent = name;
      if (cardEl.ts.innerHTML !== sub) cardEl.ts.innerHTML = sub;
      var bc = 'bar ' + bcls; if (cardEl.bar.className !== bc) cardEl.bar.className = bc;
      setBar(cardEl.bar, bv, bm, bl);
    }

    // ---- guide --------------------------------------------------------------------------------
    function guideSig(S) { var g = A.guideView(S); return g.step + '|' + g.have + '|' + g.hidden; }
    function renderGuide(S) {
      var g = A.guideView(S);
      if (g.hidden) { el.guide.classList.add('hidden'); el.guide.innerHTML = ''; return; }
      el.guide.classList.remove('hidden');
      var dots = ''; for (var i = 0; i < g.total; i++) dots += '<i class="' + (i < g.step ? 'd' : i === g.step ? 'c' : '') + '"></i>';
      var left = '<div class="gl"><span class="gk">First steps \u00b7 ' + g.step + ' of ' + g.total + ' done</span><span class="dots">' + dots + '</span></div>';
      el.guide.classList.toggle('done', g.done);
      if (g.done) {
        el.guide.innerHTML = left + '<div class="gm"><div class="gt">All first steps done</div><div class="gx">Your hero can stand on their own now. The deeper zones are waiting.</div></div>' +
          '<div class="ga"><button class="btn ghost sm" data-g="hide">Hide</button></div>';
        return;
      }
      var G = g.goal;
      el.guide.innerHTML = left + '<div class="gm"><div class="gt">' + esc(G.title) + (g.need > 1 ? ' <small>' + g.have + ' / ' + g.need + '</small>' : '') + '</div><div class="gx">' + esc(G.text) + '</div>' +
        '<div class="gr">Reward: <b>' + G.reward + ' coins</b></div></div>' +
        '<div class="ga"><button class="btn sm" data-g="show" data-p="' + G.page + '">Show me</button><button class="btn ghost sm" data-g="hide">Hide</button></div>';
    }
    el.guide.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      if (b.getAttribute('data-g') === 'show') ui.page(b.getAttribute('data-p'));
      else game.act(function (S) { return A.guideHide(S, true); });
    });

    // ---- pages ---------------------------------------------------------------------------------
    function pageSig(S, v) {
      var p = st8.page, b = p + '|' + JSON.stringify(S.tasks) + '|' + S.hero.lvl + '|' + st8.count;
      if (D.TRADES[p]) return b + JSON.stringify(S.trades) + JSON.stringify(S.bag) + JSON.stringify(S.tools) + JSON.stringify(S.temperTools) + S.coins + JSON.stringify(S.ench) + st8.tier[p] + st8.enchSlot + S.people + JSON.stringify(S.house) + JSON.stringify(S.talents.ranks) + JSON.stringify(S.lessons) + A.dayKey(S);
      if (p === 'quests') return b + JSON.stringify(S.quests) + JSON.stringify(S.bag) + st8.qband + JSON.stringify(st8.qshow) + S.title + JSON.stringify(S.trades) + JSON.stringify(S.bounty || 0) + (S.bounty ? A.bountyView(S).list.map(function (b) { return b.swap.cost + '' + b.swap.can; }) : '');
      if (p === 'talents') return b + JSON.stringify(S.talents) + S.coins;
      if (p === 'house') return b + JSON.stringify(S.house) + JSON.stringify(S.bag) + S.coins + Object.keys(S.collection || {}).length;
      if (p === 'combat') return b + st8.band + st8.zone + st8.roam + gearSig(S) + JSON.stringify(S.bag) + Math.floor(S.clock / 20) + JSON.stringify(S.hero.buffs) + ':' + Object.keys(portraits).length;
      if (p === 'hero') return b + gearSig(S) + JSON.stringify(S.tools) + JSON.stringify(S.temperTools) + S.title + S.titles.join() + JSON.stringify(S.talents.ranks) + JSON.stringify(S.pet) + JSON.stringify(S.ench) + JSON.stringify(S.hero.buffs) + Math.floor(S.clock / 20) + ':' + Object.keys(portraits).length + mountSig(S);
      if (p === 'collection') return b + mountSig(S) + JSON.stringify(S.collection) + JSON.stringify(S.stats.rareKills) + ':' + Object.keys(portraits).length;
      if (RX && RX.pages[p] && S.realm) return b + RX.pages[p].sig(S);
      return b;
    }
    // (a reforged piece keeps its id: its tries and an open offer are part of the signature)
    function itSig(it) { return it.id + (it.rf ? '.' + it.rf + (it.offer ? 'o' : '') : ''); }
    function gearSig(S) { return D.SLOTS.map(function (s) { return S.gear[s] ? itSig(S.gear[s]) : '-'; }).join(','); }
    var navShown = null;
    function renderPage(S) {
      var p = st8.page, h = mnav();
      if (p === 'enchanting') h += enchantPage(S);
      else if (D.TRADES[p]) h += tradePage(S, p);
      else if (p === 'combat') h += combatPage(S);
      else if (p === 'quests') h += questsPage(S);
      else if (p === 'talents') h += talentsPage(S);
      else if (p === 'house') h += housePage(S);
      else if (p === 'hero') h += heroPage(S);
      else if (p === 'collection') h += collectionPage(S);
      else if (RX && RX.pages[p] && S.realm) h += RX.pages[p].render(S);
      // a re-render keeps the scroll, the inner lists' scroll, and the focused box (its value is in st8.inp)
      var top = el.page.scrollTop, ae = document.activeElement, fk = ae && el.page.contains(ae) && ae.getAttribute('data-in'), fs = fk ? ae.selectionStart : null;
      var inner = {}; Array.prototype.forEach.call(el.page.querySelectorAll('.mkrows'), function (n, i) { inner[i] = n.scrollTop; });
      var nav0 = el.page.querySelector('.mnav'), navX = nav0 ? nav0.scrollLeft : 0;
      el.page.innerHTML = h;
      el.page.scrollTop = top;
      // the phone's page chips stay where they were pushed to; a newly opened page's chip comes into view
      var nav1 = el.page.querySelector('.mnav'), on = nav1.querySelector('.on'); nav1.scrollLeft = navX;
      if (navShown !== p && nav1.clientWidth) { navShown = p; nav1.scrollLeft = on.offsetLeft - nav1.offsetLeft - (nav1.clientWidth - on.offsetWidth) / 2; }
      Array.prototype.forEach.call(el.page.querySelectorAll('.mkrows'), function (n, i) { if (inner[i]) n.scrollTop = inner[i]; });
      if (fk) { var nf = el.page.querySelector('[data-in="' + fk + '"]'); if (nf) { nf.focus(); try { if (fs != null) nf.setSelectionRange(fs, fs); } catch (e) { /* number inputs */ } } }
      loadPortraits();
    }
    function mnav() {
      var h = '<div class="mnav">';
      NAV.forEach(function (g) { g[1].forEach(function (p) { h += '<button class="chip' + (st8.page === p ? ' on' : '') + '" data-page="' + p + '">' + PAGE_NAME[p] + (marks[p] ? ' !' : '') + '</button>'; }); });
      return h + '</div>';
    }
    function pageHead(title, lvl, desc) {
      return '<div class="ph"><h2>' + title + (lvl != null ? ' \u00b7 level ' + lvl : '') + '</h2></div>' + (desc ? '<p class="pdesc">' + esc(desc) + '</p>' : '');
    }

    // trade pages ---------------------------------------------------------------------------------
    // the trade cap: "Mining can reach level 31 at your hero level; reach hero level 2 to raise it to 32."
    function capNotice(S, tid) {
      var L = S.hero.lvl, cp = A.tradeCap(S), st = S.trades[tid], nm = D.TRADES[tid].name;
      if (cp >= C.maxLevel) return '';
      var nextL = L + 1, nextCap = Math.min(C.maxLevel, nextL + (nextL < C.capHeroLvl ? C.capLow : C.capHigh));
      if (L < C.capHeroLvl) { nextL = C.capHeroLvl; nextCap = Math.min(C.maxLevel, C.capHeroLvl + C.capHigh); }
      var at = st.lvl >= cp;
      return '<p class="notice' + (at ? ' capn' : '') + '">' + (at ? '<b>Capped.</b> ' : '') + esc(nm) + ' can reach level <b>' + cp + '</b> at your hero level; reach hero level <b>' + nextL + '</b> to raise it to <b>' + nextCap + '</b>.</p>';
    }
    function tradeHead(S, tid) {
      var st = S.trades[tid], nxt = A.tradeXpToNext(st.lvl), Tr = D.TRADES[tid], cp = A.tradeCap(S), capped = st.lvl >= cp && st.lvl < C.maxLevel;
      var h = pageHead(PAGE_NAME[tid], st.lvl, Tr.text);
      h += capNotice(S, tid);
      h += '<div class="xprow">' + bar('xpb' + (capped ? ' capb' : ''), nxt === Infinity || capped ? 1 : st.xp, nxt === Infinity || capped ? 1 : nxt, capped ? 'Capped at level ' + st.lvl + ' (full)' : xpLabel(st.xp, nxt) + (nxt === Infinity ? '' : perHour(S, tid)));
      var spd = [];
      if (Tr.tool) {
        var tt = S.tools[Tr.tool] || 1, To = D.TOOLS[Tr.tool], tr = (S.temperTools || {})[Tr.tool] || 0;
        h += '<span class="toolline">' + toolIcon(Tr.tool, tt, 'xs') + ' Tool: <b>' + esc(D.TIERS[tt - 1][To.mat || 'ore'] + ' ' + To.name) + '</b>' + (tr ? ' <span class="trank" title="Tempered">+' + tr + '</span>' : '') +
          ' (' + Math.round((1 / Math.pow(C.toolMult, tt - 1) - 1) * 100) + '% faster' + (tr ? ', tempered +' + pct(C.temperToolPct * tr) : '') + '; ' + esc(D.TRADES[To.maker].name) + ' makes better)</span>';
        h += toolTemperLine(S, Tr.tool);
      } else {
        spd.push('+' + Math.round(C.tradeSpeedPerLvl * 100) + '% speed a level over a recipe\'s');
        if (S.people === 'gnome') spd.push('Tinker: ' + pct(C.gnomeCraft) + ' faster');
        h += '<span class="toolline">' + spd.join(' \u00b7 ') + '</span>';
      }
      if (S.hero.lvl > C.heroTradeFrom) h += '<span class="toolline">Hero level: +' + pct(C.heroTradeSpeed * (S.hero.lvl - C.heroTradeFrom), 1) + ' speed</span>';
      var tsp = (A.talentFx(S)['trade_' + tid] || 0), hsp = (A.houseFx(S)['trade_' + tid] || 0);
      if (tsp || hsp) h += '<span class="toolline">' + [tsp ? 'Talents +' + pctv(tsp) : '', hsp ? 'House +' + pctv(hsp) : ''].filter(Boolean).join(' \u00b7 ') + ' speed</span>';
      return h + '</div>' + lessonLine(S, tid);
    }
    // lessons: a master teaches the trade for coins, a few a real day
    function lessonLine(S, tid) {
      var V = A.lessonView(S, tid); if (S.trades[tid].lvl >= C.maxLevel) return '';
      return '<div class="lesson"><div><b>Lessons</b> <small>The ' + esc(V.master) + ' teaches you for coins: half an hour of ' + esc(D.TRADES[tid].name.toLowerCase()) + ' XP at once.</small></div>' +
        '<div class="lrow"><button class="btn sm" data-act="lesson" data-t="' + tid + '"' + (V.can ? '' : ' disabled') + '>Take a lesson</button>' + (V.xp ? '<b class="lxp">+' + fmt(V.xp) + ' XP</b>' : '') +
        '<span class="inl cst ' + (S.coins >= V.cost ? 'ok' : 'no') + '">' + coinIcon() + fmt(V.cost) + '</span>' +
        '<small>' + (V.why === 'cap' ? '<span class="no">No lessons at the trade cap.</span>' : V.left ? V.left + ' of ' + V.day + ' left today, for all trades together' : '<span class="no">None left today.</span> ' + V.day + ' new ones at midnight') + '</small></div></div>';
    }
    function maxTierFor(S, tid) { var lv = S.trades[tid].lvl, t = 1; D.TIERS.forEach(function (T) { if (lv >= T.lvl) t = T.t; }); return t; }
    function tierPills(S, tid, tier) {
      var lv = S.trades[tid].lvl, mat = TRADE_MAT[tid];
      return '<div class="bands tiers">' + D.TIERS.map(function (T) {
        return '<button class="chip' + (T.t === tier ? ' on' : '') + (lv < T.lvl ? ' dimmed' : '') + '" data-act="tier" data-trade="' + tid + '" data-t="' + T.t + '" title="Tier ' + T.roman + ', level ' + T.lvl + '">' + esc(T[mat]) + ' <small>' + T.lvl + '</small></button>';
      }).join('') + '</div>';
    }
    function countRow() {
      return '<div class="opts-row"><span>How many</span>' + [0, 5, 10, 25, 100].map(function (n) {
        return '<button class="chip' + (st8.count === n ? ' on' : '') + '" data-act="count" data-n="' + n + '">' + (n ? n : 'Until stopped') + '</button>';
      }).join('') + '</div>';
    }
    function actBtns(kind, id, ok, cur) {
      return '<div class="ra">' + (cur ? '<span class="tag good">Working</span>' : '<button class="btn sm" data-act="' + kind + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Start</button>') +
        '<button class="btn sm ghost" data-act="q' + kind + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Queue</button></div>';
    }
    function nodeRow(S, N) {
      var tid = N.trade, st = S.trades[tid], t0 = S.tasks[0], ok = st.lvl >= N.lvl, t = A.actionTime(S, tid, N.lvl);
      var cur = t0 && t0.type === 'gather' && t0.node === N.id;
      var xp = Math.round(C.gatherXp * A.foeXp(N.lvl) * 10) / 10;
      var extra = tid === 'mining' ? ' <small>+ ' + pct(C.gemChance) + ' ' + esc(matName('gem' + N.tier)) + '</small>' : '';
      return '<div class="rrow' + (ok ? '' : ' locked') + (cur ? ' cur' : '') + '" data-row="' + N.id + '">' + matIcon(N.out, 'lg') +
        '<div><div class="rn">' + esc(N.name) + '</div><div class="rm">Level ' + N.lvl + ' \u00b7 ' + t.toFixed(1) + ' s \u00b7 ' + xp + ' XP</div></div>' +
        '<div class="rio"><span class="arr">&rarr;</span><span class="inl ok">' + matIcon(N.out, 'xs') + esc(matName(N.out)) + '</span><small>have ' + fmt(S.bag[N.out] || 0) + '</small>' + extra + '</div>' +
        actBtns('gather', N.id, ok, cur) + '</div>';
    }
    function recipeOut(S, R) {
      if (R.tool) return 'tool tier ' + R.tier + (S.tools[R.tool] >= R.tier ? ' <small>(have)</small>' : ' <small class="up">upgrade</small>');
      if (R.base) {
        var B = D.BASES[R.base], cls = B.classes || (B.cls ? [B.cls] : null), mine = !cls || cls.indexOf(S.cls) >= 0;
        var fam = B.fam ? D.FAMILIES[B.fam].name : '';
        return SLOT_NAME[B.slot] + (fam ? ' \u00b7 ' + fam : '') + ' \u00b7 item level ' + R.lvl + (cls ? ' <small class="' + (mine ? 'mine' : '') + '">' + esc(cls.map(function (c) { return D.CLASSES[c].name; }).join(', ')) + '</small>' : '') +
          (B.fam && B.fam === D.CLASSES[S.cls].fam ? ' <small class="mine">your armour</small>' : '');
      }
      if (R.ench) return esc(SLOT_LONG[R.ench.slot] || SLOT_NAME[R.ench.slot]) + ' +' + statNum(R.ench.stat, D.enchValue(R.ench.slot, R.tier)) + ' ' + D.AFFIXES[R.ench.stat].name;
      var extra = '';
      if (D.ELIXIRS[R.out]) { var X = D.ELIXIRS[R.out]; extra = ' <small>' + esc(buffText({ kind: X.kind, v: X.v, stat: X.stat })) + ' for 1 h</small>'; }
      else if (D.POTIONS[R.out]) extra = ' <small>heals ' + D.POTIONS[R.out].heal + '</small>';
      else if (D.FOODS[R.out]) extra = ' <small>heals ' + D.FOODS[R.out].heal + '</small>';
      return matIcon(R.out, 'xs') + esc(matName(R.out)) + ' <small>have ' + fmt(S.bag[R.out] || 0) + '</small>' + extra;
    }
    function recipeRow(S, R) {
      var tid = R.trade, st = S.trades[tid], t0 = S.tasks[0], okL = st.lvl >= R.lvl, ins = [], can = 1e9;
      for (var k in R.ins) {
        var have = S.bag[k] || 0; can = Math.min(can, Math.floor(have / R.ins[k]));
        ins.push('<span class="inl ' + (have >= R.ins[k] ? 'ok' : 'no') + '">' + R.ins[k] + ' ' + matIcon(k, 'xs') + esc(matName(k)) + ' <small>(' + fmt(have) + ')</small></span>');
      }
      var cur = t0 && t0.type === 'craft' && t0.recipe === R.id;
      var t = A.actionTime(S, tid, R.lvl);
      var mine = '';
      if (R.base) { var B = D.BASES[R.base], cl = B.classes || (B.cls ? [B.cls] : null); if ((cl && cl.indexOf(S.cls) >= 0) || (B.fam && B.fam === D.CLASSES[S.cls].fam)) mine = ' mine'; }
      return '<div class="rrow' + (okL ? '' : ' locked') + (cur ? ' cur' : '') + mine + '" data-row="' + R.id + '">' + recipeIcon(R, 'lg') +
        '<div><div class="rn">' + esc(R.name) + '</div><div class="rm">Level ' + R.lvl + ' \u00b7 ' + t.toFixed(1) + ' s \u00b7 ' + A.recipeXp(R) + ' XP' + (okL && can > 0 && can < 1e9 ? ' \u00b7 can make ' + can : '') + '</div></div>' +
        '<div class="rio">' + ins.join(' ') + '<span class="arr">&rarr;</span><span class="ok">' + recipeOut(S, R) + '</span></div>' +
        actBtns('craft', R.id, okL && can > 0, cur) + '</div>';
    }
    function nextUnlock(S, tid) {
      var lv = S.trades[tid].lvl, best = null;
      D.TIERS.forEach(function (T) { ROWS[tid][T.t].forEach(function (r) { var d = r.node || r.recipe; if (d.lvl > lv && (!best || d.lvl < best.lvl)) best = d; }); });
      return best ? '<p class="notice soft">Level ' + best.lvl + ' opens ' + esc(best.name) + '.</p>' : '';
    }
    function tradePage(S, tid) {
      var tier = st8.tier[tid] || maxTierFor(S, tid);
      st8.viewTier = tier; st8.viewTierOf = tid;
      var h = tradeHead(S, tid) + nextUnlock(S, tid) + tierPills(S, tid, tier) + countRow();
      var rows = ROWS[tid][tier], grp = null;
      h += '<div class="list">';
      rows.forEach(function (r) {
        if (r.recipe) {
          var g = recipeGroup(r.recipe)[1];
          if (g !== grp && D.TRADES[tid].kind === 'craft') { grp = g; h += '<div class="lgrp">' + g + (g === 'Elixirs' ? ' <small>one of each kind at a time; drink them from the bag</small>' : g === 'Healing draughts' ? ' <small>drunk in a fight below ' + pct(C.potBelow) + ' health, ' + C.potCd + ' s apart</small>' : '') + '</div>'; }
          h += recipeRow(S, r.recipe);
        } else h += nodeRow(S, r.node);
      });
      return h + '</div>';
    }
    // enchanting: a slot, then its enchants of every tier
    function enchantPage(S) {
      var tid = 'enchanting', sl = st8.enchSlot;
      st8.viewTier = maxTierFor(S, tid); st8.viewTierOf = tid;   // (the scene shows the enchanter's chamber: ui.viewPlace)
      var h = tradeHead(S, tid) + nextUnlock(S, tid);
      h += '<h3>Choose a slot</h3><div class="eslots">' + D.SLOTS.map(function (s) {
        var en = S.ench[s], it = S.gear[s];
        return '<button class="eslot' + (s === sl ? ' on' : '') + '" data-act="eslot" data-slot="' + s + '">' + (it ? itemIcon(it, 'sm') : '<span class="ico sm fb">' + SLOT_NAME[s].slice(0, 2) + '</span>') +
          '<span><b>' + esc(SLOT_LONG[s] || SLOT_NAME[s]) + '</b><small>' + (en ? '+' + statNum(en.stat, D.enchValue(s, en.tier)) + ' ' + D.AFFIXES[en.stat].name + ' (' + D.TIERS[en.tier - 1].ess + ')' : 'not enchanted') + '</small></span></button>';
      }).join('') + '</div>';
      var En = D.ENCHANTS[sl], cur = S.ench[sl];
      h += '<p class="pdesc">An enchant binds to the <b>' + esc((SLOT_LONG[sl] || SLOT_NAME[sl]).toLowerCase()) + '</b> slot, not the item: it stays through gear changes, and a new one replaces it. ' +
        (SLOT_NAME[sl]) + ' enchants add <b>' + D.AFFIXES[En.stat].name + '</b>.' + (cur ? ' Now: +' + statNum(cur.stat, D.enchValue(sl, cur.tier)) + ' ' + D.AFFIXES[cur.stat].name + '.' : '') + '</p>';
      h += countRow() + '<div class="list">';
      D.TIERS.forEach(function (T) { ROWS[tid][T.t].forEach(function (r) { if (r.recipe.ench.slot === sl) h += recipeRow(S, r.recipe); }); });
      return h + '</div>';
    }

    // combat page ---------------------------------------------------------------------------------
    var heroDps = A.heroDps;
    function difficulty(L, F, kind) {
      var d = F + (kind === 'elite' ? 3 : kind === 'rare' ? 2 : 0) - L;
      if (d <= -3) return ['easy', 'Easy'];
      if (d <= 0) return ['fair', 'Fair fight'];
      if (d <= 2) return ['hard', 'Hard'];
      return ['deadly', 'Deadly'];
    }
    function bestOf(S, table) { var best = null; for (var k in table) if ((S.bag[k] || 0) > 0 && (!best || table[k].heal > table[best].heal)) best = k; return best; }
    function consumableLine(S, table, count) {
      var best = bestOf(S, table);
      return best ? '<span class="inl">' + matIcon(best, 'xs') + esc(matName(best)) + ' <small>x' + fmt(S.bag[best]) + (count > S.bag[best] ? ' (' + fmt(count) + ' in all)' : '') + '</small></span>' : '<small>none</small>';
    }
    function buffsLine(S) {
      var B = A.buffs(S), out = [];
      for (var k in B) out.push('<span class="inl buffi" title="' + esc(buffText(B[k])) + '">' + matIcon(B[k].key, 'xs') + esc(matName(B[k].key)) + ' <small>' + esc(buffText(B[k])) + ', ' + fmtTime(B[k].until - S.clock) + ' left</small></span>');
      return out.length ? out.join(' ') : '<small>none (brew them in Alchemy)</small>';
    }
    function combatPage(S) {
      var st = A.heroStats(S), L = S.hero.lvl, t0 = S.tasks[0];
      var h = pageHead('Combat', null, PAGE_DESC.combat);
      h += '<div class="cstats">' + kv('Health', fmt(st.maxHp)) + kv('Weapon', fmt(st.wmin) + '\u2013' + fmt(st.wmax)) + kv('Power', fmt(st.power)) +
        kv('Speed', st.interval.toFixed(2) + ' s') + kv('Armour', fmt(st.armour)) + kv('Damage / s', fmt(heroDps(S, st))) +
        kv('Food', consumableLine(S, D.FOODS, A.foodCount(S)), 'wide') + kv('Potion', consumableLine(S, D.POTIONS, A.potionCount(S)), 'wide') + kv('Critical', pct(st.crit, 1)) + kv('Block', pct(st.block, 1)) +
        kv('Elixirs', buffsLine(S), 'full') + '</div>';
      var curZ = t0 && t0.type === 'fight' ? A.zoneById(t0.zone) : null;
      var band = st8.band != null ? st8.band : bandOf(curZ || A.zoneForLevel(L));
      h += '<div class="bands">' + D.BANDS.map(function (B, i) {
        return '<button class="chip' + (i === band ? ' on' : '') + (L < B[0] - 1 ? ' dimmed' : '') + '" data-act="band" data-band="' + i + '" title="' + esc(zoneOfBand(i).map(function (z) { return z.name; }).join(' and ')) + '">Level ' + B[0] + '\u2013' + B[1] + '</button>';
      }).join('') + '</div>';
      var Zs = zoneOfBand(band), zid = st8.zone && Zs.some(function (z) { return z.id === st8.zone; }) ? st8.zone : curZ && curZ.band === band ? curZ.id : Zs[0].id;
      st8.viewZone = zid;
      h += '<div class="ztabs">' + Zs.map(function (Z) {
        return '<button class="ztab' + (Z.id === zid ? ' on' : '') + '" data-act="zone" data-zone="' + Z.id + '"><span class="zn">' + esc(Z.name) + '</span> <span class="kind ' + Z.kind + ' k-' + Z.tag + '">' + esc(cap(Z.tag)) + '</span> <small>' + (Z.kind === 'delve' ? 'Delve' : 'Open land') + '</small></button>';
      }).join('') + '</div>';
      var Z = A.zoneById(zid);
      var roaming = t0 && t0.type === 'fight' && t0.zone === Z.id && t0.foe == null && !t0.foeLvl && t0.elite !== 'only';
      h += '<div class="zhead" data-zid="' + Z.id + '"><span class="zn">' + esc(Z.name) + ' (' + Z.min + '\u2013' + Z.max + ')</span><span class="kind ' + Z.kind + ' k-' + Z.tag + '">' + esc(cap(Z.tag)) + '</span><span class="sp"></span>' +
        '<label>Roam <select data-act="roam">' + [['auto', 'elites now and then'], ['never', 'no elites']].map(function (m) { return '<option value="' + m[0] + '"' + (st8.roam === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></label>' +
        (roaming ? '<span class="tag good">Roaming here</span>' : '<button class="btn sm ghost" data-act="roam-go" data-zone="' + Z.id + '" title="Foes near your level, picked for you; rare beasts only show while roaming">Roam the zone</button>') + '</div>' +
        '<p class="pdesc">' + esc(Z.desc || '') + '</p>';
      h += '<div class="foes">';
      Z.foes.forEach(function (f) { h += foeCard(S, Z, f, 'normal', t0, L); });
      h += foeCard(S, Z, Z.elite, 'elite', t0, L);
      Z.rares.forEach(function (r) { h += foeCard(S, Z, r, 'rare', t0, L); });
      return h + '</div>';
    }
    function dropRows(S, T, kind) {
      var out = '', K = D.CLASSES[S.cls];
      T.goods.forEach(function (g) { out += '<div class="drop">' + matIcon(g.key, 'xs') + '<span>' + esc(g.name) + (g.n > 1 ? ' x' + g.n : '') + '</span><span class="dp">' + chance(g.chance) + '</span></div>'; });
      if (T.ess) out += '<div class="drop">' + matIcon(T.ess.key, 'xs') + '<span>' + esc(T.ess.name) + (T.ess.n > 1 ? ' x' + T.ess.n : '') + '</span><span class="dp">' + chance(T.ess.chance) + '</span></div>';
      T.gear.rarity.forEach(function (w, r) {
        if (!w) return;
        out += '<div class="drop">' + baseIcon(K.weapon, T.gear.tier, 'xs') + '<span class="r' + r + 'c">' + RARITY[r] + ' gear <small>ilvl ' + T.gear.ilvl + '</small></span><span class="dp">' + chance(T.gear.chance * w) + '</span></div>';
      });
      T.collectibles.forEach(function (c) { out += '<div class="drop coll">' + collIcon(c.key, 'xs', !!(S.collection || {})[c.key]) + '<span>' + esc(c.name) + ' <small>' + c.kind + '</small></span><span class="dp">' + chance(c.chance) + '</span></div>'; });
      return out;
    }
    function foeCard(S, Z, f, kind, t0, L) {
      var T = A.foeDrops(Z, f), elite = kind === 'elite', rare = kind === 'rare';
      var lvl = kind === 'normal' ? Math.max(f.lvl, Math.min(f.max, L)) : f.lvl;
      var fs = A.foeStats({ lvl: lvl, sizeK: f.sizeK }, elite, rare), dif = difficulty(L, lvl, kind);
      var xp = Math.round(A.foeXp(lvl, elite, rare) * A.gapScale(L, lvl) * A.xpBonus(S));
      var c0 = Math.round(C.coinMin[0] + C.coinMin[1] * lvl) * (elite ? C.eliteCoins : rare ? C.rareCoins : 1), c1 = Math.round(C.coinMax[0] + C.coinMax[1] * lvl) * (elite ? C.eliteCoins : rare ? C.rareCoins : 1);
      var cur = t0 && t0.type === 'fight' && t0.zone === Z.id && (elite ? t0.elite === 'only' : kind === 'normal' ? (t0.foe === f.i || (t0.foe == null && t0.foeLvl && t0.foeLvl >= f.lvl && t0.foeLvl <= f.max)) && t0.elite !== 'only' : false);
      var pk = pkey(Z.id, kind, kind === 'rare' ? Z.rares.indexOf(f) : f.i || 0), src = portraits[pk];
      var nm = rare ? f.title : f.nm, roamFrom = rare ? f.lvl - C.rareFrom : 0;
      var btns;
      if (rare) btns = L >= roamFrom ? '<button class="btn sm ghost wide" data-act="roam-go" data-zone="' + Z.id + '" title="Rare beasts only show while roaming">Roam to find it</button>' : '<span class="tag dim">Shows from level ' + roamFrom + '</span>';
      else btns = (cur ? '<span class="tag good">Hunting</span>' : '<button class="btn sm" data-act="hunt-go">Fight</button>') + '<button class="btn sm ghost" data-act="hunt-q">Queue</button>';
      return '<div class="foe' + (elite ? ' elite' : '') + (rare ? ' rare' : '') + (cur ? ' cur' : '') + '"' + (rare ? '' : ' data-act="hunt"') + ' data-zone="' + Z.id + '" data-kind="' + kind + '" data-i="' + (kind === 'normal' ? f.i : -1) + '" data-lvl="' + f.lvl + '">' +
        '<div class="pt" data-pk="' + esc(pk) + '">' + (src ? '<img src="' + src + '" alt="">' : '<span class="ph0">' + esc(initials(f.nm)) + '</span>') + (rare ? '<span class="rb">Rare</span>' : elite ? '<span class="rb el">Elite</span>' : '') + '</div>' +
        '<div class="fn">' + esc(nm) + (rare ? ' <small class="sp2">' + esc(f.nm) + '</small>' : '') + '</div>' +
        (rare ? '<div class="fl rnote">Rare: appears now and then while you roam (' + chance(C.rareChance) + ' of foes)</div>' : '') +
        '<div class="fl">Level ' + (kind === 'normal' && f.max > f.lvl ? f.lvl + '\u2013' + f.max : f.lvl) + ' \u00b7 ' + fmt(fs.maxHp) + ' health</div>' +
        '<div class="fx"><span class="diff ' + dif[0] + '">' + dif[1] + '</span><span>' + fmt(xp) + ' XP</span></div>' +
        '<div class="fx"><span class="inl">' + coinIcon() + ' ' + fmt(c0) + '\u2013' + fmt(c1) + '</span><span class="fl">' + fs.interval.toFixed(1) + ' s swings</span></div>' +
        '<div class="drops">' + dropRows(S, T, kind) + '</div>' +
        '<div class="ra">' + btns + '</div></div>';
    }
    function pkey(zone, kind, i) { return zone + ':' + kind + ':' + i; }
    var pending = {};
    function defOfKey(pk) {
      var p = pk.split(':');
      if (p[0] === 'pet') return { zone: null, def: D.PETS[p[1]] ? D.PETS[p[1]].model : null };
      var Z = A.zoneById(p[0]); if (!Z) return null;
      return { zone: Z.id, def: p[1] === 'elite' ? Z.elite : p[1] === 'rare' ? Z.rares[+p[2]] : Z.foes[+p[2]] };
    }
    function loadPortraits() {
      if (!game.foePortrait) return;
      if (capOn || st8.page === 'collection') { restful(); return; }
      var nodes = el.page.querySelectorAll('.pt[data-pk]');
      Array.prototype.forEach.call(nodes, function (n) {
        drawPortrait(n.getAttribute('data-pk'));
      });
    }
    // under the hall's showpieces the beasts' pictures come one at a time, those in view first, the others after six quiet seconds, and none while a piece is on its way (each is a tenth of a second's work)
    var restAt = 0;
    function restful() {
      if (restAt) return;
      restAt = setTimeout(function () {
        restAt = 0; if (st8.page !== 'collection') return;
        var still = performance.now() - (st8.showAt || 0); if (still < 1400) { restful(); return; }
        var ns = Array.prototype.filter.call(el.page.querySelectorAll('.pt[data-pk]'), function (n) { var pk = n.getAttribute('data-pk'), o = !portraits[pk] && !pending[pk] && defOfKey(pk); return o && o.def; }); if (!ns.length) return;
        var b = el.page.getBoundingClientRect(), v = ns.filter(function (n) { var q = n.getBoundingClientRect(); return q.bottom > b.top && q.top < b.bottom; })[0];
        if (!v && still < 6000) { restful(); return; }
        drawPortrait((v || ns[0]).getAttribute('data-pk')).then(restful, restful);
      }, 120);
    }
    function drawPortrait(pk) {
        if (portraits[pk] || pending[pk]) return Promise.resolve();
        var o = defOfKey(pk); if (!o || !o.def) return Promise.resolve();
        pending[pk] = 1;
        return game.foePortrait(o.zone, o.def).then(function (c) {
          if (!c) return;
          try { portraits[pk] = c.toDataURL(); } catch (e) { return; }
          var ms = el.page.querySelectorAll('.pt[data-pk="' + pk + '"]');
          for (var i = 0; i < ms.length; i++) { var badge = ms[i].querySelector('.rb'); ms[i].innerHTML = '<img src="' + portraits[pk] + '" alt="">' + (badge ? badge.outerHTML : ''); }
        });
    }

    // hero page ---------------------------------------------------------------------------------------
    function heroPage(S) {
      var st = A.heroStats(S), K = D.CLASSES[S.cls], F = D.FACTIONS[S.faction];
      var h = pageHead('Hero', S.hero.lvl, S.name + ', ' + K.name + ' of ' + F.name.replace(/^The/, 'the') + '. ' + K.line);
      h += '<div class="xprow">' + bar('xpb', S.hero.xp, A.xpToNext(S.hero.lvl), xpLabel(S.hero.xp, A.xpToNext(S.hero.lvl)) + (S.hero.lvl >= C.maxLevel ? '' : perHour(S, 'hero'))) + '</div>';
      h += '<h3>Numbers</h3><div class="card grid3">' +
        kv('Health', fmt(st.maxHp)) + (st.maxMana ? kv('Mana', fmt(st.maxMana)) : kv('Mana', '-')) + kv('Power', st.power.toFixed(1)) +
        kv('Weapon', st.wmin.toFixed(1) + ' - ' + st.wmax.toFixed(1)) + kv('Attack speed', st.interval.toFixed(2) + ' s') + kv('Damage / s', heroDps(S, st).toFixed(1)) +
        kv('Armour', fmt(st.armour)) + kv('Damage taken', pct(st.taken)) + kv('Block', pct(st.block, 1)) +
        kv('Critical', pct(st.crit, 1) + ' <small>x' + st.critMult.toFixed(1) + '</small>') + kv('Haste', pct(st.haste, 1)) + kv('Accuracy', pct(st.accuracy, 1)) +
        kv('Evasion', pct(st.evasion, 1)) + kv('Hit vs even foe', pct(A.hitChance(S.hero.lvl, S.hero.lvl, st.accuracy, 0))) + kv('Armour cut (even)', pct(A.armourReduction(st.armour, S.hero.lvl), 1)) +
        kv('Healing taken', pct(st.healMul)) + kv('Hero XP from trades', '+' + pct(A.xpBonus(S) - 1, 1)) + kv('Trade cap', A.tradeCap(S)) + '</div>';
      var tl = S.titles || [];
      h += '<h3>Titles</h3>' + (tl.length ? '<div class="titles"><button class="chip' + (!S.title ? ' on' : '') + '" data-act="title" data-id="">None</button>' + tl.map(function (id) {
        var T = D.TITLES[id] || { name: id }; return '<button class="chip' + (S.title === id ? ' on' : '') + '" data-act="title" data-id="' + id + '" title="' + esc(titleSource(T)) + '">' + esc(T.name) + '</button>';
      }).join('') + '</div><p class="hint">The title you pick shows under your name. <a href="#" data-act="gopage" data-p="titles">All titles and the realm firsts</a></p>' : '<p class="hint">Finish a zone\'s questline to earn its title (Quests).</p>');
      var tfx = fxList(A.talentFx(S));
      h += '<h3>Talents</h3><p class="hint">' + (tfx.length ? esc(tfx.join(', ')) + '. ' : 'None learned yet. ') + '<a href="#" data-act="gopage" data-p="talents">Talents</a></p>';
      h += '<h3>Mount</h3>' + mountLine(S, true);
      h += '<div class="card faction f-' + F.id + '"><b>' + esc(F.name) + '</b><span>' + esc(F.line) + '</span><small>' + F.classes.map(function (c) { return D.CLASSES[c].name; }).join(' \u00b7 ') + '</small></div>';
      h += '<div class="card perks kit"><b>' + esc(K.name) + '</b> <small>' + esc(K.role) + '</small><ul>' + K.perks.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
      if (K.pet) {
        var curPet = (S.pet && S.pet.fam) || 'wolf';
        h += '<h3>Companion beast</h3><p class="hint">Your beast fights at your side on its own rhythm for ' + pct(C.petShare) + ' of a weapon strike. Change it at any time.</p><div class="pets">' + D.PET_IDS.map(function (id) {
          var Pt = D.PETS[id], pk = 'pet:' + id, src = portraits[pk];
          return '<button class="petc' + (id === curPet ? ' on' : '') + '" data-act="pet" data-fam="' + id + '"><div class="pt" data-pk="' + pk + '">' + (src ? '<img src="' + src + '" alt="">' : ico(iconUrl('pet_' + id), initials(Pt.name), 'lg')) + '</div>' +
            '<b>' + esc(Pt.name) + '</b><small>every ' + Pt.interval.toFixed(1) + ' s \u00b7 ' + esc(PET_EDGE[id] || '') + '</small>' + (id === curPet ? '<span class="tag good">At your side</span>' : '<span class="tag dim">Call</span>') + '</button>';
        }).join('') + '</div>';
      } else if (S.cls === 'hex') {
        h += '<h3>Bound Spirit</h3><div class="card"><b>' + esc(D.SPIRIT.name) + '</b><div class="hint">Strikes every ' + C.spiritInterval.toFixed(1) + ' s for ' + pct(C.spiritShare) + ' of a weapon strike and never misses.</div></div>';
      }
      var B = A.buffs(S), bk = Object.keys(B);
      h += '<h3>Elixirs</h3>' + (bk.length ? '<div class="card grid2">' + bk.map(function (k) { return kv(esc(matName(B[k].key)), esc(buffText(B[k])) + ' \u00b7 ' + fmtTime(B[k].until - S.clock) + ' left'); }).join('') + '</div>' : '<p class="hint">No elixir is working. Brew them in Alchemy and drink them from the bag; each lasts an hour of play.</p>');
      var en = D.SLOTS.filter(function (s) { return S.ench[s]; });
      h += '<h3>Enchants</h3>' + (en.length ? '<div class="card grid2">' + en.map(function (s) { var e = S.ench[s]; return kv(esc(SLOT_LONG[s] || SLOT_NAME[s]), '+' + statNum(e.stat, D.enchValue(s, e.tier)) + ' ' + D.AFFIXES[e.stat].name); }).join('') + '</div>' : '<p class="hint">No slot is enchanted yet (Enchanting).</p>');
      h += '<h3>Tools</h3><div class="card grid2">' + D.TOOL_IDS.map(function (k) { var t = S.tools[k] || 1, tr = (S.temperTools || {})[k] || 0; return kv('<span class="inl">' + toolIcon(k, t, 'xs') + esc(D.TOOLS[k].name) + '</span>', esc(D.TIERS[t - 1][D.TOOLS[k].mat || 'ore']) + ' (tier ' + t + ')' + (tr ? ' +' + tr : '') + ' \u00b7 ' + esc(D.TRADES[D.TOOLS[k].trade].name)); }).join('') + '</div>';
      return h;
    }


    // tempering a tool, on its trade page and in Equipment: rank, the next rank's cost with have-counts, Temper
    function toolTemperLine(S, tool) {
      var tv = A.temperView(S), T = tv.tools.filter(function (x) { return x.tool === tool; })[0];
      if (!T) return '';
      if (!tv.unlocked) return '<span class="toolline tline"><small>Tempering opens at hero level ' + tv.lvl + ' (+' + pct(C.temperToolPct) + ' speed a rank).</small></span>';
      if (!T.next) return '<span class="toolline tline">Tempered to the full rank ' + T.rank + ' (+' + pct(T.speed) + ')</span>';
      return '<span class="toolline tline"><button class="btn xs" data-act="temper" data-t="' + tool + '"' + (T.can ? '' : ' disabled') + ' title="Rank ' + (T.rank + 1) + ': +' + pct(C.temperToolPct) + ' speed">Temper to rank ' + (T.rank + 1) + '</button> ' +
        (T.why === 'level' ? '<small class="no">needs hero level ' + T.next.lvl + '</small> ' : '') + costHtml(S, T.next) + '</span>';
    }

    // quests page ------------------------------------------------------------------------------------------
    function questBand(S, qv) {
      if (st8.qband != null) return st8.qband;
      var f = qv.focus && D.QUESTS[qv.focus];
      if (f) return A.zoneById(f.zone).band;
      return bandOf(A.zoneForLevel(S.hero.lvl));
    }
    // the task an objective asks for: [label, task, ok, why]
    function objTask(S, q, o) {
      var Z = A.zoneById(q.zone);
      if (o.kind === 'slay' && o.foe != null) return ['Fight', { type: 'fight', zone: Z.id, foe: o.foe, elite: 'never' }, true];
      if (o.kind === 'slay') return ['Roam', { type: 'fight', zone: Z.id, elite: 'never' }, true];
      if (o.kind === 'elite') return ['Fight', { type: 'fight', zone: Z.id, elite: 'only' }, true];
      if (o.kind === 'deliver') return ['Roam', { type: 'fight', zone: Z.id, elite: 'never' }, true, 'drops from the foes of ' + Z.name];
      if (o.kind === 'gather') {
        var N = null; for (var k in D.NODES) if (D.NODES[k].out === o.key) { N = D.NODES[k]; break; }
        if (!N) return null;
        var okg = S.trades[N.trade].lvl >= N.lvl;
        return [VERB[N.trade] || 'Gather', { type: 'gather', node: N.id }, okg, okg ? null : D.TRADES[N.trade].name + ' level ' + N.lvl];
      }
      if (o.kind === 'craft') {
        var R = D.RECIPES[o.key]; if (!R) return null;
        var lvOk = S.trades[R.trade].lvl >= R.lvl, has = true; for (var i in R.ins) if ((S.bag[i] || 0) < R.ins[i]) has = false;
        return [recipeVerb(R), { type: 'craft', recipe: R.id }, lvOk && has, !lvOk ? D.TRADES[R.trade].name + ' level ' + R.lvl : !has ? 'needs materials' : null];
      }
      return null;
    }
    function rewardHtml(r) {
      var it = r.item, out = [];
      out.push('<span class="inl">' + coinIcon() + fmt(r.coins) + '</span>');
      out.push('<span class="inl rxp">' + fmt(r.xp) + ' XP</span>');
      if (it) out.push('<span class="inl r' + it.rar + 'c">' + RARITY[it.rar] + ' ' + esc(SLOT_NAME[it.slot] || it.slot).toLowerCase() + ' <small>ilvl ' + it.ilvl + '</small></span>');
      if (r.mark) out.push('<span class="inl">' + matIcon('mark', 'xs') + r.mark + ' ' + esc(matName('mark')) + '</span>');
      return out.join('');
    }
    function objRow(S, q, o, j, active) {
      var t = active && !o.done ? objTask(S, q, o) : null;
      var btn = t ? '<button class="btn xs' + (t[2] ? '' : ' ghost') + '" data-act="qgo" data-q="' + q.id + '" data-o="' + j + '"' + (t[2] ? '' : ' disabled') + (t[3] ? ' title="' + esc(t[3]) + '"' : '') + '>' + t[0] + '</button>' : '';
      return '<div class="qobj' + (o.done ? ' done' : '') + '"><span class="qot">' + (o.done ? '&#10003; ' : '') + esc(o.text) + (t && t[3] && !t[2] ? ' <small class="no">(' + esc(t[3]) + ')</small>' : t && t[3] ? ' <small>(' + esc(t[3]) + ')</small>' : '') + '</span>' +
        bar('thin2 ' + (o.done ? 'good' : 'gold'), o.have, o.need, o.have + ' / ' + o.need) + btn + '</div>';
    }
    function questCard(S, q, Z) {
      if (q.state === 'done' && !st8.qshow[q.id]) {
        return '<div class="quest done" data-qid="' + q.id + '"><button class="qhead" data-act="qshow" data-q="' + q.id + '"><span class="qn">&#10003; ' + esc(q.title) + '</span><small>done \u00b7 show</small></button></div>';
      }
      if (q.state === 'locked') {
        var when = q.unlockAt ? 'Opens at level ' + q.unlockAt : 'Opens when the quest before it is done';
        return '<div class="quest locked" data-qid="' + q.id + '"><div class="qhead"><span class="qn">' + esc(q.title) + '</span><small>' + when + ' \u00b7 quest level ' + q.lvl + '</small></div></div>';
      }
      var active = q.state === 'active';
      var h = '<div class="quest ' + q.state + (q.focus ? ' focus' : '') + '" data-qid="' + q.id + '"><div class="qhead"><span class="qn">' + (q.state === 'done' ? '&#10003; ' : '') + esc(q.title) + '</span><small>quest ' + q.n + ' of 4 \u00b7 level ' + q.lvl + '</small><span class="sp"></span>' +
        (active ? '<button class="btn xs ' + (q.focus ? '' : 'ghost') + '" data-act="qfocus" data-q="' + q.id + '" title="Show it in the tracker over the scene">' + (q.focus ? '&#9733; Tracked' : '&#9734; Track') + '</button>' : '<button class="btn xs ghost" data-act="qshow" data-q="' + q.id + '">Hide</button>') + '</div>' +
        '<p class="qtext">' + esc(q.text) + '</p>';
      q.objectives.forEach(function (o, j) { h += objRow(S, q, o, j, active); });
      return h + '<div class="qrew"><span class="qrl">Reward</span>' + rewardHtml(q.reward) + '</div></div>';
    }
    function questsPage(S) {
      var qv = A.questView(S), band = questBand(S, qv), L = S.hero.lvl;
      var h = pageHead('Quests', null, PAGE_DESC.quests);
      h += '<div class="cstats small">' + kv('Quests done', qv.done.length + ' / ' + Object.keys(D.QUESTS).length) + kv('Questlines', Object.keys(S.quests.lines).length + ' / ' + D.ZONES.length) +
        kv('Titles', S.titles.length) + kv('Mason\'s Marks', '<span class="inl">' + matIcon('mark', 'xs') + fmt(S.bag.mark || 0) + '</span>') + '</div>';
      if (qv.active.length) {
        h += '<div class="qopen"><span class="qrl">Open now</span>' + qv.active.map(function (q) {
          var Z = A.zoneById(q.zone), d = q.objectives.filter(function (o) { return o.done; }).length;
          return '<button class="chip' + (q.focus ? ' on' : '') + '" data-act="qband" data-band="' + Z.band + '" title="' + esc(Z.name) + '">' + esc(q.title) + ' <small>' + d + '/' + q.objectives.length + '</small></button>';
        }).join('') + '</div>';
      }
      h += bountySection(S);
      h += '<div class="bands">' + D.BANDS.map(function (B, i) {
        var zs = zoneOfBand(i), open = qv.active.some(function (q) { return zs.some(function (z) { return z.id === q.zone; }); });
        var all = zs.every(function (z) { return S.quests.lines[z.id] != null; });
        return '<button class="chip' + (i === band ? ' on' : '') + (L < B[0] ? ' dimmed' : '') + '" data-act="qband" data-band="' + i + '">Level ' + B[0] + '\u2013' + B[1] + (all ? ' &#10003;' : open ? ' &bull;' : '') + '</button>';
      }).join('') + '</div><div class="qzones">';
      qv.zones.filter(function (z) { return A.zoneById(z.zone).band === band; }).forEach(function (z) {
        var Z = A.zoneById(z.zone), nd = z.quests.filter(function (q) { return q.state === 'done'; }).length, r = z.reward;
        h += '<div class="qzone' + (z.done ? ' lined' : '') + '"><div class="qzh"><span class="zn">' + esc(Z.name) + '</span><span class="kind ' + Z.kind + ' k-' + Z.tag + '">' + esc(cap(Z.tag)) + '</span><span class="sp"></span><small>' + nd + ' / 4</small></div>' +
          '<div class="qline"><b>' + esc(z.line) + '</b>' + (z.done ? ' <span class="tag good">Complete</span>' : '') + '<div class="qlr">Whole line: <span class="ttl">&ldquo;' + esc(z.titleName) + '&rdquo;</span> title, ' +
          '<span class="inl">' + coinIcon() + fmt(r.coins) + '</span>, ' + fmt(r.xp) + ' XP, <span class="inl">' + matIcon('mark', 'xs') + r.marks + ' Marks</span>' + (r.talent ? ', <b class="tp">+1 talent point</b>' : '') + '</div></div>';
        z.quests.forEach(function (q) { h += questCard(S, q, Z); });
        h += '</div>';
      });
      return h + '</div>';
    }
    // bounties: three cards under the quests that are open ----
    function huntTime(b, h) {
      if (h < 0.3) return 'a few minutes';
      if (h < 0.75) return 'about half an hour';
      if (h < 1.25) return 'about an hour';
      var n = Math.round(h * 2);
      return 'about ' + (n >> 1) + (n % 2 ? '\u00bd' : '') + ' hours';
    }
    function huntNote(b) { return (b.have ? cap(huntTime(b, b.left)) + ' to go' : cap(huntTime(b, b.hours)) + ' of hunting') + (b.kind === 'rare' ? ', with luck' : ''); }
    function atBounty(S, b) { var t = S.tasks[0], w = b.task; return !!t && t.type === 'fight' && t.zone === w.zone && (w.foe == null ? t.foe == null && (t.elite === 'only') === (w.elite === 'only') : t.foe === w.foe && t.elite !== 'only'); }
    function bountyBtn(S, b, small) {
      if (atBounty(S, b)) return small ? '' : '<span class="tag good">Hunting</span>';
      return '<button class="btn xs" data-act="bgo" data-q="' + b.id + '"' + (b.task.foe == null && b.task.elite !== 'only' ? ' title="Fights the foes of the zone near your level"' : '') + '>' + (b.task.foe != null || b.task.elite === 'only' ? 'Fight' : 'Roam') + '</button>';
    }
    function bountyPic(S, b) {
      if (b.kind === 'goods') return '<div class="pt">' + matIcon(b.key, 'lg') + '</div>';
      var Z = A.zoneById(b.zone), f = b.kind === 'elite' ? Z.elite : b.kind === 'rare' ? Z.rares[0] : b.foe != null ? Z.foes[b.foe] : A.coverDef(Z, S.hero.lvl);
      var pk = pkey(Z.id, b.kind === 'elite' ? 'elite' : b.kind === 'rare' ? 'rare' : 'normal', b.kind === 'elite' || b.kind === 'rare' ? 0 : f.i), src = portraits[pk];
      return '<div class="pt" data-pk="' + esc(pk) + '">' + (src ? '<img src="' + src + '" alt="">' : '<span class="ph0">' + esc(initials(f.nm)) + '</span>') + '</div>';
    }
    function bountySection(S) {
      var V = A.bountyView(S), Bt = D.BOUNTY, k = V.done % V.chestEvery, pips = '';
      if (!V.open) return S.hero.lvl < V.lvl ? '<div class="btys closed"><b>Bounties</b> open at hero level ' + V.lvl + ': hunts that keep coming, for guild tokens and chests of gear.</div>' : '';
      for (var i = 0; i < V.chestEvery; i++) pips += '<i' + (i < k ? ' class="on"' : '') + '></i>';
      var h = '<div class="btys"><div class="btyh"><span class="zn">Bounties</span><small>' + fmt(V.done) + ' done</small><span class="sp"></span>' +
        '<span class="btyc" title="Every ' + V.chestEvery + 'th bounty pays a chest: a Heroic piece of your level for your class, now and then a Mythic one' + (S.hero.lvl >= Bt.wyrdLvl ? ', and a Wyrdstone Shard' : '') + '">Next chest <span class="pips">' + pips + '</span> <b>' + k + ' of ' + V.chestEvery + '</b></span></div>' +
        '<p class="hint">Hunts that keep coming. All three count while you fight; a finished one pays at once and a new one takes its place. Every ' + V.chestEvery + 'th also pays a chest with a Heroic piece of gear.</p><div class="btyg">';
      V.list.forEach(function (b) {
        h += '<div class="bty k-' + b.kind + (b.focus ? ' focus' : '') + (atBounty(S, b) ? ' cur' : '') + '" data-bid="' + b.id + '">' + bountyPic(S, b) + '<div class="btyt"><span class="btyk">' + esc(b.kindName) + '</span>' +
          '<div class="qn">' + esc(b.text) + '</div><small>' + (b.kind === 'zone' ? 'Level ' : esc(b.zoneName) + ' \u00b7 level ') + b.lvls[0] + (b.lvls[1] > b.lvls[0] ? '\u2013' + b.lvls[1] : '') + '</small></div>' +
          '<div class="btyb">' + bar('thin2 gold', b.have, b.need, fmt(b.have) + ' / ' + fmt(b.need)) + '<small>' + huntNote(b) + (b.kind === 'goods' ? '; counts what you find from now on, kept in your bag' : '') + '</small></div>' +
          '<div class="btyr"><span class="inl" title="Guild tokens, for the Exchange">' + matIcon('gtoken', 'xs') + '<b>' + b.tokens + '</b> guild tokens</span><span class="sp"></span>' + bountyBtn(S, b) + '</div>' +
          '<div class="btyr"><button class="btn xs ghost" data-act="qfocus" data-q="' + b.id + '" title="Show it in the tracker over the scene">' + (b.focus ? '&#9733; Tracked' : '&#9734; Track') + '</button><span class="sp"></span>' +
          '<button class="btn xs ghost" data-act="bswap" data-q="' + b.id + '"' + (b.swap.can ? '' : ' disabled') + ' title="' + (b.swap.cost ? 'Another bounty in its place, its progress lost. Each swap today costs more.' : 'You have outgrown this one: another in its place for nothing.') + '">Swap ' +
          (b.swap.cost ? '<span class="inl">' + coinIcon() + fmt(b.swap.cost) + '</span>' : 'free') + '</button></div></div>';
      });
      return h + '</div></div>';
    }
    // can the hero do anything for this quest now (a foe at most 3 levels up, a trade far enough, the goods for it there)
    function questDoable(S, q) {
      var Z = A.zoneById(q.zone), L = S.hero.lvl + 3;
      return q.objectives.some(function (o) { if (o.done) return false; var t = objTask(S, q, o); return !!t && t[2] && (o.kind === 'slay' && o.foe != null ? Z.foes[o.foe].lvl : o.kind === 'elite' ? Z.elite.lvl : Z.min) <= L; });
    }
    // the bounty the tracker shows: the one chosen, else (when no zone quest can be worked on) the one the hero is at, else the first; null: a quest or nothing
    function trackBounty(S) {
      var V = A.bountyView(S); if (!V.open) return null;
      var b = V.list.filter(function (x) { return x.focus; })[0]; if (b) return b;
      if (S.quests.focus || A.questView(S).active.some(function (q) { return questDoable(S, q); })) return null;
      return V.list.filter(function (x) { return atBounty(S, x); })[0] || V.list[0];
    }
    // the tracker over the scene: the focused quest, else the open quest of the hero's band nearest done
    function trackQuest(S) {
      var qv = A.questView(S);
      if (!qv.active.length) return null;
      var q = qv.active.filter(function (x) { return x.focus; })[0];
      if (!q) {
        var t0 = S.tasks[0], zone = t0 && t0.type === 'fight' ? t0.zone : null;
        q = qv.active.filter(function (x) { return x.zone === zone; })[0] || qv.active.slice().sort(function (a, b) { return Math.abs(a.lvl - S.hero.lvl) - Math.abs(b.lvl - S.hero.lvl); })[0];
      }
      return q;
    }
    function trackSig(S) { var b = trackBounty(S); if (b) return b.id + ':' + b.have + b.focus + st8.trackHide + atBounty(S, b); var q = trackQuest(S); return q ? q.id + JSON.stringify(q.objectives.map(function (o) { return o.have; })) + q.focus + st8.trackHide + (S.tasks[0] ? JSON.stringify(S.tasks[0]) : '') : '-'; }
    // the objective the tracker's button (and on a phone its one line) stands for: what the hero is at now, else the first that can be done, else the first open
    function nextObj(S, q) {
      var t = S.tasks[0], open = [], can = null, j;
      for (j = 0; j < q.objectives.length; j++) if (!q.objectives[j].done) {
        var o = q.objectives[j], a = objTask(S, q, o), w = a && a[1];
        open.push(j);
        if (a && a[2] && can == null) can = j;
        if (t && w && o.kind !== 'deliver' && t.type === w.type && (w.type === 'gather' ? t.node === w.node : w.type === 'craft' ? t.recipe === w.recipe
          : t.zone === w.zone && (o.kind === 'elite' ? t.elite === 'only' : t.elite !== 'only' && (w.foe == null || t.foe === w.foe)))) return j;
      }
      return can != null ? can : open.length ? open[0] : null;
    }
    function renderTrack(S) {
      if (!el.track) return;
      var b = trackBounty(S), q = b || trackQuest(S);
      if (!q || st8.trackHide === q.id) { el.track.classList.add('hidden'); el.track.innerHTML = ''; return; }
      if (b) {
        el.track.innerHTML = '<div class="tqh"><span class="tqk">' + (b.focus ? '&#9733; ' : '') + 'Bounty \u00b7 ' + esc(b.zoneName) + '</span><button class="x" data-act="qhide" data-q="' + b.id + '" title="Hide until the next one">&times;</button></div>' +
          '<div class="tqn" data-act="gopage" data-p="quests">' + esc(b.kind === 'zone' ? 'Bounty hunt' : b.name) + '</div><div class="tqo next"><span>' + esc(b.text) + '</span><b>' + b.have + '/' + b.need + '</b></div>' + bountyBtn(S, b, true);
        el.track.classList.remove('hidden'); return;
      }
      var Z = A.zoneById(q.zone), next = nextObj(S, q);
      var h = '<div class="tqh"><span class="tqk">' + (q.focus ? '&#9733; ' : '') + esc(Z.name) + '</span><button class="x" data-act="qhide" data-q="' + q.id + '" title="Hide until the next quest">&times;</button></div>' +
        '<div class="tqn" data-act="qpage" data-band="' + Z.band + '">' + esc(q.title) + '</div>';
      q.objectives.forEach(function (o, j) {
        h += '<div class="tqo' + (o.done ? ' done' : '') + (j === next ? ' next' : '') + '"><span>' + (o.done ? '&#10003; ' : '') + esc(o.text) + '</span><b>' + o.have + '/' + o.need + '</b></div>';
      });
      if (next != null) { var t = objTask(S, q, q.objectives[next]); if (t) h += '<button class="btn xs' + (t[2] ? '' : ' ghost') + '" data-act="qgo" data-q="' + q.id + '" data-o="' + next + '"' + (t[2] ? '' : ' disabled') + '>' + t[0] + '</button>'; }
      el.track.innerHTML = h; el.track.classList.remove('hidden');
    }

    // talents page ------------------------------------------------------------------------------------------
    var TWHY = { max: 'Full', points: 'No free points', class: 'Another class', unknown: '' };
    function talentsPage(S) {
      var tv = A.talentView(S), K = D.CLASSES[S.cls];
      var h = pageHead('Talents', null, PAGE_DESC.talents);
      h += '<div class="tpts"><div class="tpbig"><b>' + tv.free + '</b><small>free</small></div><div class="tpinfo"><div>' + tv.spent + ' of ' + tv.points + ' points spent \u00b7 ' + tv.fromLevels + ' from levels, ' + tv.fromQuests + ' from delve questlines</div>' +
        '<small>' + (tv.nextAt ? 'Next point at level ' + tv.nextAt + '.' : 'No more points from levels.') + ' Every finished delve questline gives one more.</small></div><span class="sp"></span>' +
        '<button class="btn sm" data-act="tauto"' + (tv.free ? '' : ' disabled') + ' title="Spend the free points in the ' + esc(K.name) + '\'s usual order">Auto</button>' +
        '<button class="btn sm ghost" data-act="treset"' + (tv.spent && S.coins >= tv.resetCost ? '' : ' disabled') + ' title="Every point back">Reset <span class="inl">' + coinIcon() + fmt(tv.resetCost) + '</span></button></div>';
      if (!tv.points) h += '<p class="notice">Your first talent point comes at level ' + C.talentFrom + '.</p>';
      var fx = fxList(tv.effects);
      if (fx.length) h += '<div class="tsum"><span class="qrl">All talents now</span>' + fx.map(function (t) { return '<span class="tfx">' + esc(t) + '</span>'; }).join('') + '</div>';
      h += '<div class="tbranches">' + tv.branches.map(function (br) {
        return '<div class="tbranch"><div class="tbh"><b>' + esc(br.name) + '</b><small>' + br.spent + ' point' + (br.spent === 1 ? '' : 's') + '</small></div>' + br.nodes.map(function (n) {
          var now = n.rank ? fxText(n.key, n.v * n.rank) : null, nxt = n.rank < n.ranks ? fxText(n.key, n.v * (n.rank + 1)) : null;
          var why = n.why === 'locked' ? 'Needs ' + n.need + ' points in ' + br.name + ' (' + br.spent + ')' : TWHY[n.why] != null ? TWHY[n.why] : '';
          return '<button class="tnode' + (n.rank ? ' some' : '') + (n.rank >= n.ranks ? ' full' : '') + (n.can ? ' can' : '') + (n.why === 'locked' ? ' locked' : '') + '" data-act="tlearn" data-id="' + n.id + '"' + (n.can ? '' : ' aria-disabled="true"') + '>' +
            '<span class="tnh"><b>' + esc(n.name) + '</b>' + pips(n.rank, n.ranks) + '</span>' +
            '<span class="tnt">' + (now ? 'Now: ' + esc(now) : esc(n.text)) + '</span>' + (nxt && n.rank ? '<span class="tnn">Next: ' + esc(nxt) + '</span>' : '') +
            '<span class="tnw">' + (n.can ? 'Learn' : esc(why)) + '</span></button>';
        }).join('') + '</div>';
      }).join('') + '</div>';
      return h;
    }

    // a room's card under the mouse (resting there a moment), or clicked, turns the banner to that room
    var hovRoom = null, hovT = 0, LISTED = { collection: 1, titles: 1, achievements: 1 }, coarse = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
    el.page.addEventListener('mousemove', function (e) {
      var c = st8.page === 'house' && e.target.closest('.room'), id = c ? c.getAttribute('data-room') : null; if (id === hovRoom) return;
      hovRoom = id; clearTimeout(hovT); if (id) hovT = setTimeout(function () { if (hovRoom === id && st8.page === 'house' && st8.placeOff !== 'house') ui.placeSpot('house', id); }, 220);
    });
    el.page.addEventListener('mouseleave', function () { hovRoom = null; clearTimeout(hovT); hovShow = null; clearTimeout(hovS); });
    // the same for the entries of Collection, Titles and Achievements: the hall brings theirs up (a click on a mount's own button: only that)
    var hovShow = null, hovS = 0;
    el.page.addEventListener('mousemove', function (e) {
      var c = RX && LISTED[st8.page] && e.target.closest('[data-show]'), id = c ? c.getAttribute('data-show') : null; if (id === hovShow) return;
      hovShow = id; clearTimeout(hovS); if (id && !coarse) hovS = setTimeout(function () { if (hovShow === id && LISTED[st8.page] && st8.placeOff !== st8.page) RX.showUp(id, true); }, 300);
    });
    el.page.addEventListener('click', function (e) { var c = RX && LISTED[st8.page] && e.target.closest('[data-show]'), b = c && e.target.closest('button'); if (c && (!b || b === c)) { RX.showUp(c.getAttribute('data-show')); hovShow = c.getAttribute('data-show'); clearTimeout(hovS); } });
    el.page.addEventListener('click', function (e) { var c = st8.page === 'house' && e.target.closest('.room'); if (c) ui.placeSpot('house', c.getAttribute('data-room')); });
    // the hero's house as the 3D place shows it (house3d.js): plain JSON of the save
    function houseData(S) {
      var g = {}; ['weapon', 'offhand', 'head', 'chest', 'legs', 'hands', 'feet'].forEach(function (sl) { var it = S.gear[sl]; if (it) g[sl] = { base: it.base, tier: it.tier, rar: it.rar, fam: it.fam || (D.BASES[it.base] && D.BASES[it.base].fam) || null }; });
      var rooms = {}; D.ROOM_IDS.forEach(function (k) { rooms[k] = S.house[k] || 0; });
      var un = (S.realm && S.realm.unlocks) || [], fam = S.pet ? S.pet.fam : null, coat = null;
      un.forEach(function (u) { if (D.UNLOCKS[u] && D.UNLOCKS[u].pet === fam) coat = u; });
      return { open: S.hero.lvl >= C.houseLvl, openAt: C.houseLvl, rooms: rooms, cls: S.cls, people: S.people, gear: g, pet: fam, coat: coat, finds: Object.keys(S.collection || {}).filter(function (k) { return D.COLLECTIBLES[k]; }).sort(),
        rich: S.coins < 100 ? 0 : Math.min(6, Math.floor(Math.log(S.coins) / Math.LN10) - 1) };   // (coins by the power of ten: the vault's heap)
    }

    // house page ---------------------------------------------------------------------------------------------
    var RWHY = { level: 'Hero level too low', coins: 'Not enough coins', materials: 'Missing materials', max: 'Finished' };
    function housePage(S) {
      var hv = A.houseView(S), L = S.hero.lvl;
      var h = pageHead('House', null, PAGE_DESC.house);
      if (!hv.unlocked) h += '<p class="notice">The house opens at hero level ' + hv.lvl + '.</p>';
      var nb = 0, nm = 0; hv.rooms.forEach(function (r) { nb += r.level; nm += r.max; });
      h += '<div class="cstats small">' + kv('Rooms', hv.rooms.filter(function (r) { return r.level; }).length + ' / ' + hv.rooms.length) + kv('Room levels', nb + ' / ' + nm) +
        kv('Bag', A.bagSize(S) + ' slots') + kv('Time away', Math.round(A.offlineCap(S) / 3600) + ' h') + '</div>' + (capNote(S) ? '<p class="hint">Time away counts ' + Math.round(A.offlineCap(S) / 3600) + ' h at most, ' + capNote(S) + '.</p>' : '');
      var fx = fxList(hv.effects);
      if (fx.length) h += '<div class="tsum"><span class="qrl">The house gives</span>' + fx.map(function (t) { return '<span class="tfx">' + esc(t) + '</span>'; }).join('') + '</div>';
      h += '<div class="rooms">' + hv.rooms.map(function (r) {
        var nowFx = fxList(r.fx), nxFx = r.next ? fxList(Object.keys(r.perLevel).reduce(function (o, k) { o[k] = r.perLevel[k] * (r.level + 1); return o; }, {})) : null;
        var trophyNote = r.id === 'trophy' ? ' <small>(' + Object.keys(S.collection || {}).length + ' found)</small>' : '';
        return '<div class="room' + (r.level ? ' built' : '') + (r.level >= r.max ? ' full' : '') + '" data-room="' + r.id + '"><div class="rmh"><b>' + esc(r.name) + '</b>' + pips(r.level, r.max, 'rp') + '<small>' + r.level + ' / ' + r.max + '</small></div>' +
          '<p class="rmt">' + esc(r.text) + '</p>' +
          '<div class="rmfx">' + (r.level ? '<div><span class="qrl">Now</span>' + esc(nowFx.join(', ')) + trophyNote + '</div>' : '<div><span class="qrl">Now</span><small>not built</small></div>') +
          (nxFx ? '<div><span class="qrl">Level ' + (r.level + 1) + '</span>' + esc(nxFx.join(', ')) + '</div>' : '') + '</div>' +
          (r.next ? '<div class="rmc">' + (L < r.next.req ? '<small class="no">Needs hero level ' + r.next.req + '</small> ' : '<small>Hero level ' + r.next.req + '</small> ') + costHtml(S, r.next) + '</div>' +
            '<div class="ra"><button class="btn sm" data-act="build" data-id="' + r.id + '"' + (r.can ? '' : ' disabled') + '>' + (r.level ? 'Raise to ' + (r.level + 1) : 'Build') + '</button>' + (r.can ? '' : '<small class="no">' + esc(RWHY[r.why] || r.why || '') + '</small>') + '</div>'
            : '<div class="ra"><span class="tag good">Finished</span></div>') + '</div>';
      }).join('') + '</div>';
      return h;
    }

    // collection page ---------------------------------------------------------------------------------------
    // the mount that stands by the hero in the open (mount3d.js): S.settings.mount, a look only
    var MT = window.AFKMount;
    function mountSig(S) { return '|' + (S.settings.mount || '') + ((S.realm && S.realm.mounts) || []).join(); }
    function mountBtn(S, k) {
      if (!MT || !MT.ready(k) || MT.owned(S).indexOf(k) < 0) return ''; var on = MT.chosen(S) === k;
      return '<button class="btn sm' + (on ? ' ghost' : '') + ' mtb" data-act="mount" data-k="' + (on ? 'none' : k) + '">' + (on ? 'Leave at home' : 'Ride out with') + '</button>';
    }
    function mountLine(S, link) {   // which one is out, in words
      var k = MT && MT.chosen(S), any = MT && MT.owned(S).some(function (q) { return MT.ready(q); }), go = link ? ' <a href="#" data-act="gopage" data-p="collection">' + (any ? 'Choose a mount' : 'Collection') + '</a>' : '';
      return '<p class="hint mline">' + (k ? '<b>' + esc(MT.name(k)) + '</b> is out with you: it waits near you in open country, not in delves or indoors.' : any ? 'Your mounts are at home.' : 'No mount yet: every zone hides one, and the war effort gives another.') + go + '</p>';
    }
    // where a collectible comes from, with its chance; and, once found, whose it was
    function foundFrom(k) {
      var Co = D.COLLECTIBLES[k], Z = A.zoneById(Co.zone);
      return Co.from === 'elite' ? 'Elite: ' + Z.elite.nm + ' (' + chance(C.eliteTrophy) + ')' : Co.from === 'any' ? 'Any foe of the zone (' + chance(C.mountChance) + '), elites ' + chance(C.eliteMount) + ', rare beasts ' + chance(C.rareMount) : 'Rare beast: ' + (Z.rares.filter(function (r) { return r.id === Co.from; })[0] || {}).title + ' (' + chance(C.rareTrophy) + ')';
    }
    function foundIn(k) { var Co = D.COLLECTIBLES[k], Z = A.zoneById(Co.zone); return Z.name + (Co.from === 'elite' ? ' \u00b7 elite: ' + Z.elite.nm : Co.from === 'any' ? ' \u00b7 any foe of the zone' : ' \u00b7 rare beast: ' + (Z.rares.filter(function (r) { return r.id === Co.from; })[0] || {}).title); }
    function collectionPage(S) {
      var col = S.collection || {}, all = Object.keys(D.COLLECTIBLES), got = all.filter(function (k) { return col[k]; }).length;
      var h = pageHead('Collection', null, PAGE_DESC.collection);
      h += '<div class="cstats small">' + kv('Collected', got + ' / ' + all.length) + kv('Trophies', all.filter(function (k) { return col[k] && D.COLLECTIBLES[k].kind === 'trophy'; }).length) +
        kv('Mounts', all.filter(function (k) { return col[k] && D.COLLECTIBLES[k].kind === 'mount'; }).length) + kv('Rare beasts slain', fmt(S.stats.rares || 0)) + '</div>' + mountLine(S);
      D.BANDS.forEach(function (B, bi) {
        h += '<div class="lgrp">Level ' + B[0] + '\u2013' + B[1] + '</div><div class="cbands">';
        zoneOfBand(bi).forEach(function (Z) {
          h += '<div class="czone"><div class="czh"><span class="zn">' + esc(Z.name) + '</span><span class="kind ' + Z.kind + ' k-' + Z.tag + '">' + esc(cap(Z.tag)) + '</span></div><div class="ctiles">';
          var keys = [Z.trophy].concat(Z.rares.map(function (r) { return r.trophy; }), [Z.mount]);
          keys.forEach(function (k) {
            var Co = D.COLLECTIBLES[k], c = col[k], from = foundFrom(k);
            h += '<div class="ctile' + (c ? ' got' : '') + ' ' + Co.kind + (MT && MT.chosen(S) === k ? ' out' : '') + '" data-show="' + k + '" title="' + esc(from) + '">' + collIcon(k, 'lg', !!c) +
              '<div><b>' + (c ? esc(Co.name) : 'Not found yet') + '</b><small>' + cap(Co.kind) + (c ? (c.n > 1 ? ' \u00b7 x' + c.n : '') + ' \u00b7 found at ' + fmtTime(c.t) + ' of play' : ' \u00b7 ' + esc(from)) + '</small></div>' + (Co.kind === 'mount' ? mountBtn(S, k) : '') + '</div>';
          });
          h += '</div></div>';
        });
        h += '</div>';
      });
      h += '<h3>Mounts of the war effort</h3><div class="ctiles cwar">';
      Object.keys(D.REALM_MOUNTS).forEach(function (f) {
        var M = D.REALM_MOUNTS[f], got = S.realm.mounts.indexOf(M.id) >= 0; if (!got && f !== S.faction) return;
        h += '<div class="ctilew' + (got ? ' got' : '') + (MT && MT.chosen(S) === M.id ? ' out' : '') + '">' + ico(iconUrl(M.id), 'Mt', 'lg' + (got ? '' : ' unfound')) + '<div><b>' + (got ? esc(M.name) : 'Not earned yet') + '</b><small>' + (got ? esc(M.text) : 'Win a war effort with tier ' + D.WAR_TRACK.length + ' on your own track') + '</small></div>' + mountBtn(S, M.id) + '</div>';
      });
      h += '</div><h3>Rare beasts</h3><div class="rarelist">';
      D.ZONES.forEach(function (Z) {
        Z.rares.forEach(function (r, i) {
          var n = (S.stats.rareKills || {})[r.id] || 0, pk = pkey(Z.id, 'rare', i), src = portraits[pk];
          h += '<div class="rarec' + (n ? ' got' : '') + '"><div class="pt" data-pk="' + pk + '">' + (src ? '<img src="' + src + '" alt="">' : '<span class="ph0">' + esc(initials(r.nm)) + '</span>') + '</div>' +
            '<div><b>' + esc(r.title) + '</b><small>' + esc(capWords(r.nm)) + ' \u00b7 level ' + r.lvl + ' \u00b7 ' + esc(Z.name) + '</small><small>' + (n ? 'Slain ' + n + (n > 1 ? ' times' : ' time') : 'Not met yet') + '</small></div></div>';
        });
      });
      return h + '</div>';
    }

    // the merchant (the market page's Quick sell) and records ------------------------------------------------------------------------------
    function bagKeys(S) { return Object.keys(S.bag).filter(function (k) { return S.bag[k] > 0; }).sort(function (a, b) { return KIND_ORDER.indexOf(matKind(a)) - KIND_ORDER.indexOf(matKind(b)) || ((D.MATS[a] && D.MATS[a].tier) || 0) - ((D.MATS[b] && D.MATS[b].tier) || 0) || (a < b ? -1 : 1); }); }
    // each stack with what all of it brings at the merchant's fixed price and on the market right now, the better one bright
    function quickSell(S, onMarket) {
      var h = S.people === 'human' ? '<p class="notice">Haggler: the merchant pays you ' + pct(C.humanSell) + ' more.</p>' : '';
      var keys = bagKeys(S);
      var total = 0; keys.forEach(function (k) { total += A.matValue(S, k) * S.bag[k]; });
      h += '<h3>Materials and goods <small>worth ' + fmt(total) + ' coins</small></h3>';
      if (!keys.length) h += '<p class="hint">Nothing to sell yet.</p>';
      else {
        h += '<table class="tbl merch mats"><tr class="th"><td>All you have</td><td></td><td class="a">Merchant</td><td class="a">Market</td></tr>';
        var lastG = null;
        keys.forEach(function (k) {
          var g = groupOf(matKind(k)); if (g !== lastG) { lastG = g; h += '<tr class="tgrp"><td colspan="4">' + esc(groupName(g)) + '</td></tr>'; }
          var v = A.matValue(S, k), one = Math.round(v * S.bag[k]), mk = onMarket(k), up = mk != null && mk > one;
          h += '<tr data-tip="k:' + k + '"><td><span class="inl">' + matIcon(k, 'sm') + esc(matName(k)) + '</span></td><td class="n">x' + fmt(S.bag[k]) + '</td>' +
            '<td class="a">' + (v > 0 ? '<button class="btn xs ghost one" data-act="sellMat1" data-k="' + k + '" title="' + (v % 1 ? v.toFixed(1) : v) + ' each">Sell 1</button> <button class="btn xs' + (up ? ' ghost' : '') + '" data-act="sellMat" data-k="' + k + '" title="Sell all to the merchant"><span class="inl">' + coinIcon() + fmt(one) + '</span></button>' : '<small>worthless</small>') + '</td>' +
            '<td class="a">' + (mk != null ? '<button class="btn xs' + (up ? '' : ' ghost') + '" data-act="mksellall" data-k="' + k + '" title="Sell all on the market at once, its fee taken off"><span class="inl">' + coinIcon() + fmt(mk) + '</span></button>' : '<small>-</small>') + '</td></tr>';
        });
        h += '</table>';
      }
      var junk = S.items.filter(isJunk.bind(null, S)), jv = 0; junk.forEach(function (it) { jv += A.itemValue(S, it); });
      h += '<h3>Gear <small>' + S.items.length + ' in the bag</small></h3><div class="row">' +
        '<button class="btn sm" data-act="sellJunk"' + (junk.length ? '' : ' disabled') + '>Sell junk (' + junk.length + ') for ' + fmt(jv) + '</button>' +
        '<small>Junk: gear you cannot use, or worse than what you wear.</small></div>' + (S.items.length ? bulkHtml(S) : '');
      if (S.items.length) {
        h += '<table class="tbl merch">';
        S.items.slice().sort(function (a, b) { return A.itemScore(a) - A.itemScore(b); }).forEach(function (it) {
          h += '<tr><td><span class="inl">' + itemIcon(it, 'sm') + '<span class="it r' + it.rar + '" data-item="' + it.id + '">' + esc(it.name) + '</span></span></td><td>' + RARITY[it.rar] + ' <small>ilvl ' + (it.ilvl || D.TIERS[it.tier - 1].lvl) + '</small>' + (isJunk(S, it) ? ' <small class="tag dim">junk</small>' : '') + '</td>' +
            '<td class="a"><button class="btn xs ghost" data-act="sell" data-id="' + it.id + '">Sell ' + fmt(A.itemValue(S, it)) + '</button> <button class="btn xs ghost" data-act="salvage" data-id="' + it.id + '">Salvage</button></td></tr>';
        });
        h += '</table>';
      }
      return h;
    }
    function groupOf(kind) { for (var i = 0; i < BAG_GROUPS.length; i++) if (BAG_GROUPS[i][2].indexOf(kind) >= 0) return BAG_GROUPS[i][0]; return 'goods'; }
    function groupName(g) { for (var i = 0; i < BAG_GROUPS.length; i++) if (BAG_GROUPS[i][0] === g) return BAG_GROUPS[i][1]; return g; }
    // a piece of a saved loadout: never junk, never in "all"
    function inSet(S, it) { return (S.loadouts || []).some(function (lo) { for (var sl in lo.gear) if (lo.gear[sl] === it.id) return true; return false; }); }
    // Sell all / Salvage all: every piece in the bag but those of a saved loadout. The first click asks and remembers the pieces, so a drop that comes in between is not taken along (st8.bulk {kind, ids})
    function bulkItems(S) { return S.items.filter(function (it) { return !it.offer && (st8.bulk ? st8.bulk.ids.indexOf(it.id) >= 0 : !inSet(S, it)); }); }   // (nor a piece with a reforging offer open)
    function bulkHtml(S) {
      var L = bulkItems(S), n = L.length, v = 0; L.forEach(function (it) { v += A.itemValue(S, it); });
      if (st8.bulk && n) {
        var up = L.filter(function (it) { return A.usable(S, it) && A.compareItem(S, it).d > SAME; }).length, sell = st8.bulk.kind === 'sell';
        return '<div class="row bulk"><span>' + (sell ? 'Sell ' : 'Salvage ') + n + (n === 1 ? ' piece' : ' pieces') + (sell ? ' for <b>' + fmt(v) + '</b> coins' : ' into materials') + '?' + (up ? ' <b class="warn">' + up + (up === 1 ? ' is' : ' are') + ' better than what you wear.</b>' : '') + '</span>' +
          '<button class="btn sm danger" data-act="bulkYes">' + (sell ? 'Yes, sell all' : 'Yes, salvage all') + '</button><button class="btn sm ghost" data-act="bulkNo">Keep them</button></div>';
      }
      var open = S.items.filter(function (it) { return it.offer; }).length, kept = S.items.length - n - open, dis = n ? '' : ' disabled';
      return '<div class="row bulk"><button class="btn sm" data-act="bulk" data-k="sell"' + dis + '>Sell all gear (' + n + ')</button><button class="btn sm" data-act="bulk" data-k="salvage"' + dis + '>Salvage all gear (' + n + ')</button>' +
        (kept && !st8.bulk ? '<small>' + kept + (kept === 1 ? ' piece of your loadouts stays' : ' pieces of your loadouts stay') + '.</small>' : '') + (open ? '<small>' + open + (open === 1 ? ' piece' : ' pieces') + ' with a new bonus to choose stay' + (open === 1 ? 's' : '') + '.</small>' : '') + '</div>';
    }
    function bulkDo(S) {
      var sell = st8.bulk.kind === 'sell', L = bulkItems(S), c = 0, got = {}; st8.bulk = null;
      L.forEach(function (it) { if (sell) { c += A.sellItem(S, it.id).coins || 0; return; } var r = A.salvage(S, it.id); if (!r.ok) return; got[r.key] = (got[r.key] || 0) + r.bars; if (r.essKey) got[r.essKey] = (got[r.essKey] || 0) + r.ess; });
      var K = Object.keys(got).sort(function (a, b) { return got[b] - got[a]; }), t = K.slice(0, 4).map(function (k) { return got[k] + ' ' + matName(k); }).join(', ') + (K.length > 4 ? ' and ' + (K.length - 4) + ' more kinds' : '');
      return { ok: true, text: sell ? 'Sold ' + L.length + ' for ' + fmt(c) + ' coins.' : 'Salvaged ' + L.length + ': ' + t + '.' };
    }
    function isJunk(S, it) {
      if (inSet(S, it) || it.offer) return false;
      var B = D.BASES[it.base], cl = B.classes || (B.cls ? [B.cls] : null);
      if (cl && cl.indexOf(S.cls) < 0) return true;
      var gs = A.gearSlotFor(S, it), w = S.gear[gs];
      return !!w && A.itemScore(it, S) <= A.itemScore(w, S);
    }
    // a title's source, for tooltips: a zone's questline, or (v4, zone null) a realm first, the Exchange, an achievement
    function titleSource(T) {
      if (!T) return '';
      if (T.zone) return zoneName(T.zone) + ' questline';
      return { first: 'Realm first', exchange: 'Token Exchange', achievement: 'Achievement' }[T.from] || 'Title';
    }
    // the lifetime counts (once the Records page; now at the bottom of the Record book)
    function statsHtml(S) {
      var s = S.stats, h = '';
      var made = 0; for (var k in (s.made || {})) made += s.made[k];
      h += '<h3>Fighting</h3><div class="card grid3">' + kv('Foes slain', fmt(s.kills)) + kv('Elites slain', fmt(s.elites)) + kv('Rare beasts slain', fmt(s.rares || 0)) + kv('Defeats', fmt(s.defeats)) +
        kv('Best streak', fmt(s.bestStreak)) + kv('Current streak', fmt(s.streak)) + kv('Time fighting', fmtTime(s.fightTime)) +
        kv('Experience earned', fmt(s.xp)) + kv('Food eaten', fmt(s.foodEaten)) + kv('Potions drunk', fmt(s.potions || 0)) + kv('Hero level', S.hero.lvl) + kv('Collected', fmt(s.collected || 0)) + '</div>';
      h += '<h3>Trades</h3><div class="card grid3">' + kv('Gathered', fmt(s.gathered)) + kv('Crafted', fmt(s.crafted)) + kv('Made (not burnt)', fmt(made)) +
        D.TRADE_IDS.map(function (t) { return kv(D.TRADES[t].name + ' level', S.trades[t].lvl); }).join('') + '</div>';
      var got = s.got || {}, gk = Object.keys(got);
      if (gk.length) h += '<h3>Gathered by kind</h3><div class="card grid3">' + gk.sort().map(function (k) { return kv(esc(matName(k)), fmt(got[k])); }).join('') + '</div>';
      h += '<h3>Wealth</h3><div class="card grid3">' + kv('Coins earned', fmt(s.coins)) + kv('Coins now', fmt(S.coins)) + kv('Items carried', S.items.length + ' / ' + A.bagSize(S)) + kv('Quests done', fmt(s.quests || 0)) + kv('Questlines', fmt(s.questlines || 0)) +
        kv('Time played', fmtTime(S.clock)) + kv('First steps', A.guideView(S).step + ' / ' + D.GUIDE.length) + (S.migratedFrom ? kv('Save', 'carried over from v' + S.migratedFrom) : '') + '</div>';
      if (S.realm) h += '<h3>The realm</h3><div class="card grid3">' + kv('Guild orders filled', fmt(s.ordersFilled || 0)) + kv('Sold on the market', fmt(s.marketSold || 0)) + kv('Bought on the market', fmt(s.marketBought || 0)) +
        kv('Bought at the Exchange', fmt(s.exchangeBought || 0)) + kv('War turn-ins', fmt(s.warTurnIns || 0)) + kv('War points', fmt(s.warPoints || 0)) + kv('War efforts won', fmt(s.warWins || 0)) + kv('Daily tasks done', fmt(s.dailyDone || 0)) +
        kv('Achievement points', fmt(A.achPoints(S))) + '</div>';
      return h;
    }

    // ---- right column -----------------------------------------------------------------------------
    var INV_TABS = [['bag', 'Bag', 'tab_bag'], ['equipment', 'Equipment', 'tab_equipment'], ['loadouts', 'Loadouts', 'tab_loadouts'], ['abilities', 'Abilities', 'tab_abilities']];
    function renderInvTabs() {
      el.invTabs.innerHTML = INV_TABS.map(function (t) { return '<button data-inv="' + t[0] + '" class="' + (st8.inv === t[0] ? 'on' : '') + '">' + ico(iconUrl(t[2]), t[1].slice(0, 2), 'sm navi') + '<span>' + t[1] + '</span></button>'; }).join('');
    }
    el.invTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-inv]'); if (b) ui.invTab(b.getAttribute('data-inv')); });
    ui.invTab = function (n) { st8.bulk = null; st8.inv = n; sig.inv = ''; renderInvTabs(); el.invBody.scrollTop = 0; closePop(); };
    function invSig(S, v) {
      var b = st8.inv + '|' + gearSig(S) + '|' + S.hero.lvl + JSON.stringify(S.ench);
      if (st8.inv === 'bag') return b + S.items.map(itSig).join(',') + JSON.stringify(S.bag) + S.coins + S.settings.autoEquip + st8.bagTab + JSON.stringify(st8.bulk) + JSON.stringify(S.loadouts);
      if (st8.inv === 'equipment') return b + JSON.stringify(S.tools) + S.settings.autoEquip + S.settings.headgear + JSON.stringify(S.temper) + JSON.stringify(S.temperTools) + st8.temper + S.coins + JSON.stringify(S.bag);
      if (st8.inv === 'loadouts') return b + S.items.map(function (i) { return i.id; }).join(',') + JSON.stringify(S.loadouts) + JSON.stringify(S.autoLoadout) + S.curLoadout + JSON.stringify(st8.loMsg) + st8.rename + JSON.stringify(S.talents.ranks) + JSON.stringify(S.pet);
      var f = S.act && S.act.f;
      return b + (f ? [f.swings, f.hits, f.casts, f.shots, f.kindle, f.first, f.aegis, f.sundered, Math.round(f.ward || 0), f.curse ? Math.round(f.curse.per * f.curse.left) : 0, f.mendCd > 0 ? 1 : 0, f.bleed ? 1 : 0].join(',') : '-') +
        v.streak + v.phase + Math.round(v.hero.hp / Math.max(1, v.hero.maxHp) * 20) + JSON.stringify(S.pet) + Object.keys(A.buffs(S)).join(',') + Math.floor(S.clock / 30);
    }
    function renderInv(S, v) {
      var h = st8.inv === 'bag' ? bagHtml(S) : st8.inv === 'equipment' ? equipHtml(S) : st8.inv === 'loadouts' ? loadoutHtml(S) : abilHtml(S, v);
      var top = el.invBody.scrollTop; el.invBody.innerHTML = h; el.invBody.scrollTop = top;
      if (popAt) refreshPop();
    }
    function offBadge(it) { return it.offer ? '<span class="offb" title="A new bonus waits for your choice">!</span>' : ''; }
    function bagHtml(S) {
      var items = S.items.slice().sort(function (a, b) { return D.SLOTS.indexOf(a.slot === 'ring' ? 'ring1' : a.slot) - D.SLOTS.indexOf(b.slot === 'ring' ? 'ring1' : b.slot) || A.itemScore(b) - A.itemScore(a); });
      var worth = 0; S.items.forEach(function (it) { worth += A.itemValue(S, it); }); for (var k in S.bag) worth += A.matValue(S, k) * S.bag[k];
      var h = '<h2>Bag</h2><p class="hint">Click an item to wear, use or sell it. Merchant value of everything: <b>' + fmt(worth) + '</b> coins. Bag: ' + S.items.length + ' of ' + A.bagSize(S) + '.</p>' +
        '<div class="legend">' + RARITY.map(function (r, i) { return '<span class="r' + i + 'c"><i style="background:var(--r' + i + ')"></i>' + r + '</span>'; }).join('') + '</div>' +
        '<div class="row"><button class="btn sm" data-act="equipBest">Wear the best</button><label class="tog"><input type="checkbox" data-act="auto"' + (S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>';
      h += '<h3>Gear</h3>' + (S.items.length ? bulkHtml(S) : '') + '<div class="grid">';
      items.forEach(function (it) {
        var d = A.compareItem(S, it).d, use = A.usable(S, it);
        var cmp = !use ? '' : d > SAME ? '<span class="cmp up">&#9650;</span>' : d < -SAME ? '<span class="cmp down">&#9660;</span>' : '';
        h += '<button class="tile r' + it.rar + (popAt && popAt.id === it.id ? ' sel' : '') + (use ? '' : ' nouse') + '" data-item="' + it.id + '">' + itemIcon(it) + '<span class="tl">T' + it.tier + '</span>' + cmp + offBadge(it) + '</button>';
      });
      var empty = items.length < 8 ? 8 - items.length : (4 - items.length % 4) % 4;
      for (var i = 0; i < empty; i++) h += '<div class="tile empty"></div>';
      h += '</div>';
      var keys = bagKeys(S), groups = {};
      keys.forEach(function (k2) { var g = groupOf(matKind(k2)); (groups[g] = groups[g] || []).push(k2); });
      var tab = st8.bagTab !== 'all' && !groups[st8.bagTab] ? 'all' : st8.bagTab;
      h += '<h3>Materials <small>' + keys.length + ' kinds</small></h3>';
      if (!keys.length) return h + '<p class="hint">No materials yet.</p>';
      h += '<div class="btabs"><button class="chip' + (tab === 'all' ? ' on' : '') + '" data-act="btab" data-g="all">All</button>' + BAG_GROUPS.filter(function (g) { return groups[g[0]]; }).map(function (g) {
        return '<button class="chip' + (tab === g[0] ? ' on' : '') + '" data-act="btab" data-g="' + g[0] + '">' + g[1] + ' <small>' + groups[g[0]].length + '</small></button>';
      }).join('') + '</div>';
      BAG_GROUPS.forEach(function (g) {
        if (!groups[g[0]] || (tab !== 'all' && tab !== g[0])) return;
        h += '<div class="bgh">' + g[1] + '</div><div class="grid">' + groups[g[0]].map(function (k3) {
          return '<button class="tile mat' + (popAt && popAt.mat === k3 ? ' sel' : '') + (D.POTIONS[k3] || D.ELIXIRS[k3] ? ' usable' : '') + '" data-mat="' + k3 + '">' + matIcon(k3) + '<span class="cnt">' + fmt(S.bag[k3]) + '</span></button>';
        }).join('') + '</div>';
      });
      return h;
    }
    var BODY = { ring1: [1, 1], head: [1, 2], neck: [1, 3], weapon: [2, 1], chest: [2, 2], offhand: [2, 3], hands: [3, 1], legs: [3, 2], ring2: [3, 3], feet: [4, 2] };
    // the head slot's switch (looks only; S.settings.headgear, kept with the hero): a hooded class's hood up or down whatever it wears, else the worn head
    // piece shown or hidden in fights and portraits; none for a class with no headwear of its own (AFKBody.headgear)
    function headBtn(S) {
      var kind = window.AFKBody && window.AFKBody.headgear ? window.AFKBody.headgear(S.cls) : null; if (!kind || (kind === 'helm' && !S.gear.head)) return '';
      var on = window.AFKBody.headOn(S.cls, S.settings.headgear), t = kind === 'hood' ? (on ? 'Hood up' : 'Hood down') : on ? 'Hide headgear' : 'Show headgear';
      return '<button class="btn sm ghost headtog' + (on ? ' on' : '') + '" data-act="headgear" aria-pressed="' + on + '" title="' + (kind === 'hood' ? 'The cloak&#39;s hood is ' + (on ? 'up: click to put it down' : 'down: click to put it up') : 'The worn head piece is ' + (on ? 'shown: click to hide it' : 'hidden: click to show it')) + ' (looks only)">' + t + '</button>';
    }
    function equipHtml(S) {
      var st = A.heroStats(S), K = D.CLASSES[S.cls];
      var h = '<h2>Equipment</h2><p class="hint">Click a piece to see it, take it off or reforge a bonus. Enchants (violet) and tempering ranks (+N) stay with the slot.</p><div class="body">';
      D.SLOTS.forEach(function (sl) {
        var it = S.gear[sl], p = BODY[sl], en = S.ench[sl], tr = (S.temper || {})[sl] || 0, trb = tr ? '<span class="trb" title="Tempered rank ' + tr + '">+' + tr + '</span>' : '';
        var none = sl === 'offhand' && !K.offhand;
        h += '<div class="slotbox' + (en ? ' ench' : '') + '" data-slot="' + sl + '" style="grid-row:' + p[0] + ';grid-column:' + p[1] + '">' +
          (it ? '<button class="tile r' + it.rar + '" data-item="' + it.id + '" data-worn="' + sl + '" title="' + esc(it.name) + '">' + itemIcon(it) + '<span class="tl">T' + it.tier + '</span>' + offBadge(it) + trb + (en ? '<span class="enb" title="Enchanted">&#10022;</span>' : '') + '</button>'
            : '<div class="tile empty' + (none ? ' na' : '') + '" title="' + (none ? 'Two hands on the greataxe' : 'Empty') + '">' + trb + (en ? '<span class="enb">&#10022;</span>' : '') + '</div>') +
          '<span class="sl">' + (SLOT_NAME[sl]) + '</span>' + (en ? '<span class="en">+' + statNum(en.stat, D.enchValue(sl, en.tier)) + ' ' + D.AFFIXES[en.stat].name + '</span>' : '') + (sl === 'head' ? headBtn(S) : '') + '</div>';
      });
      h += '</div><div class="row"><button class="btn sm" data-act="equipBest">Wear the best</button><label class="tog"><input type="checkbox" data-act="auto"' + (S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>';
      h += '<h3>Tools</h3><div class="tools">' + D.TOOL_IDS.map(function (k) { var t = S.tools[k] || 1, tr = (S.temperTools || {})[k] || 0; return '<div class="slotbox"><button class="tile mat' + (st8.temper === k ? ' tsel' : '') + '" data-act="tsel" data-t="' + k + '" title="' + esc(D.TIERS[t - 1][D.TOOLS[k].mat || 'ore'] + ' ' + D.TOOLS[k].name) + '">' + toolIcon(k, t) + '<span class="tl">T' + t + '</span>' + (tr ? '<span class="trb">+' + tr + '</span>' : '') + '</button><span class="sl">' + esc(D.TOOLS[k].name.split(' ').pop()) + '</span></div>'; }).join('') + '</div>';
      h += temperHtml(S);
      h += '<h3>All worn gear</h3><div class="card grid2">' + kv('Health', fmt(st.maxHp)) + kv('Power', st.power.toFixed(1)) + kv('Weapon', st.wmin.toFixed(1) + ' - ' + st.wmax.toFixed(1)) +
        kv('Speed', st.interval.toFixed(2) + ' s') + kv('Armour', fmt(st.armour)) + kv('Block', pct(st.block, 1)) + kv('Critical', pct(st.crit, 1)) + kv('Haste', pct(st.haste, 1)) +
        kv('Accuracy', pct(st.accuracy, 1)) + kv('Evasion', pct(st.evasion, 1)) + (st.maxMana ? kv('Mana', fmt(st.maxMana)) : '') + '</div>';
      return h;
    }
    // tempering: each slot's rank (and the tools'), the chosen one's detail: now, next, cost with have-counts, Temper
    function temperHtml(S) {
      var tv = A.temperView(S), sel = st8.temper;
      var h = '<h3>Tempering <small>' + (tv.unlocked ? 'slots 0\u2013' + C.temperMax + ', tools 0\u2013' + C.temperToolMax : 'opens at hero level ' + tv.lvl) + '</small></h3>';
      h += '<div class="tslots">' + tv.slots.map(function (x) {
        return '<button class="chip' + (sel === x.slot ? ' on' : '') + (x.can ? ' can' : '') + '" data-act="tsel" data-t="' + x.slot + '">' + esc(SLOT_LONG[x.slot] || SLOT_NAME[x.slot]) + ' <b>+' + x.rank + '</b></button>';
      }).join('') + '</div>';
      var X = tv.slots.filter(function (x) { return x.slot === sel; })[0], tool = null;
      if (!X) { tool = tv.tools.filter(function (x) { return x.tool === sel; })[0]; if (!tool) return h; }
      var name = X ? (SLOT_LONG[X.slot] || SLOT_NAME[X.slot]) + ' slot' : tool.name, rank = X ? X.rank : tool.rank, max = X ? X.max : tool.max, nx = X ? X.next : tool.next, can = X ? X.can : tool.can, why = X ? X.why : tool.why;
      var nowT = X ? (rank ? '+' + pct(X.pct) + ' of the ' + (X.item ? esc(X.item) : 'slot item') + '\'s numbers, +' + X.hp + ' health' : 'not tempered') : (rank ? '+' + pct(tool.speed) + ' ' + esc(D.TRADES[D.TOOLS[tool.tool].trade].name) + ' speed' : 'not tempered');
      var nxT = nx ? (X ? '+' + pct(C.temperPct * (rank + 1)) + ' of its numbers, +' + C.temperHp * (rank + 1) + ' health' : '+' + pct(C.temperToolPct * (rank + 1)) + ' speed') : null;
      h += '<div class="card tcard"><div class="tch"><b>' + esc(cap(name)) + '</b>' + pips(rank, max, 'tp') + '<small>rank ' + rank + ' / ' + max + '</small></div>' +
        kv('Now', nowT) + (nxT ? kv('Rank ' + (rank + 1), nxT) + kv('Needs', 'hero level ' + nx.lvl + (S.hero.lvl < nx.lvl ? ' <small class="no">(you: ' + S.hero.lvl + ')</small>' : '')) : '') +
        (nx ? '<div class="tcost">' + costHtml(S, nx) + '</div>' + (X && X.wyrd ? '<div class="hint">Past rank 10: ' + esc(matName('wyrd')) + ' from foes of level ' + C.wyrdFrom + ' and up.</div>' : '') +
          '<div class="row"><button class="btn sm" data-act="temper" data-t="' + sel + '"' + (can ? '' : ' disabled') + '>Temper to rank ' + (rank + 1) + '</button>' + (can ? '' : '<small class="no">' + esc(TMPWHY[why] || why || '') + '</small>') + '</div>'
          : '<div class="row"><span class="tag good">Full rank</span></div>') + '</div>';
      return h;
    }
    var TMPWHY = { level: 'Hero level too low', coins: 'Not enough coins', materials: 'Missing materials', max: 'Full rank' };

    // loadouts: up to 5 sets; save, rename, apply, delete; the missing-item report; auto-switch per task type
    var LO_KIND = [['fight', 'Fighting'], ['gather', 'Gathering'], ['craft', 'Crafting']];
    function loadoutHtml(S) {
      var lv = A.loadoutView(S);
      var h = '<h2>Loadouts</h2><p class="hint">A loadout remembers your worn gear, your talents and your companion. Apply it in one click, or let a task type put it on by itself.</p>';
      if (st8.loMsg) h += '<div class="notice lomsg">' + st8.loMsg + '</div>';
      h += '<div class="row"><input id="loName" class="lin" maxlength="40" placeholder="Name: e.g. Hunting, Mining"><button class="btn sm" data-act="losave"' + (lv.list.length >= lv.max ? ' disabled title="Five sets at most: overwrite one"' : '') + '>Save current</button></div>';
      if (!lv.list.length) h += '<p class="hint">No loadouts yet: dress your hero, then Save current.</p>';
      h += '<div class="los">' + lv.list.map(function (L) {
        var lo = S.loadouts[L.i], icons = '';
        D.SLOTS.forEach(function (sl) { var id = lo.gear[sl]; if (id == null) return; var it = null; for (var j = 0; j < D.SLOTS.length; j++) if (S.gear[D.SLOTS[j]] && S.gear[D.SLOTS[j]].id === id) it = S.gear[D.SLOTS[j]]; if (!it) it = S.items.filter(function (x) { return x.id === id; })[0]; icons += it ? '<span class="lot r' + it.rar + '" title="' + esc(it.name) + '">' + itemIcon(it, 'sm') + '</span>' : '<span class="lot gone" title="' + esc(SLOT_NAME[sl]) + ': gone">' + '<span class="ico sm fb">?</span></span>'; });
        var autos = LO_KIND.filter(function (k) { return lv.auto[k[0]] === L.i; }).map(function (k) { return k[1].toLowerCase(); });
        return '<div class="lo' + (L.worn ? ' worn' : '') + '"><div class="loh">' + (st8.rename === L.i ? '<input class="lin" data-act="lorn" data-i="' + L.i + '" maxlength="40" value="' + esc(L.name) + '">' : '<b>' + esc(L.name) + '</b>') + (L.worn ? '<span class="tag good">Worn</span>' : '') + '<span class="sp"></span>' +
          '<button class="btn xs" data-act="loapply" data-i="' + L.i + '"' + (L.worn ? ' disabled' : '') + '>Apply</button></div>' +
          '<div class="loi">' + icons + '</div><small>' + L.slots + ' pieces' + (L.missing ? ', <span class="no">' + L.missing + ' missing</span>' : '') + ' \u00b7 ' + L.talents + ' talent points' + (L.pet ? ' \u00b7 ' + esc(D.PETS[L.pet] ? D.PETS[L.pet].name : L.pet) : '') + (autos.length ? ' \u00b7 auto for ' + autos.join(', ') : '') + '</small>' +
          '<div class="row"><button class="btn xs ghost" data-act="loover" data-i="' + L.i + '" title="Store what you wear now in this set">Save here</button><button class="btn xs ghost" data-act="loren" data-i="' + L.i + '">' + (st8.rename === L.i ? 'Done' : 'Rename') + '</button><button class="btn xs danger" data-act="lodel" data-i="' + L.i + '">Delete</button></div></div>';
      }).join('') + '</div>';
      h += '<h3>Switch by itself</h3><p class="hint">When a task of this kind starts, the set is put on (if it is not worn already).</p><div class="card">' + LO_KIND.map(function (k) {
        return '<div class="kv"><span>' + k[1] + '</span><b><select data-act="loauto" data-k="' + k[0] + '"><option value="">No change</option>' + lv.list.map(function (L) { return '<option value="' + L.i + '"' + (lv.auto[k[0]] === L.i ? ' selected' : '') + '>' + esc(L.name) + '</option>'; }).join('') + '</select></b></div>';
      }).join('') + '</div>';
      return h;
    }
    function loReport(r) {
      if (!r || !r.ok) return null;
      var bits = ['<b>' + esc(r.name) + '</b> on' + (r.equipped.length ? ': ' + r.equipped.length + ' piece' + (r.equipped.length > 1 ? 's' : '') + ' changed' : '') + '.'];
      if (r.missing && r.missing.length) bits.push('Missing: ' + r.missing.map(function (m) { return esc(SLOT_LONG[m.slot] || SLOT_NAME[m.slot]) + ' (' + (m.why === 'gone' ? 'no longer in the bag' : 'cannot be worn') + ')'; }).join(', ') + '.');
      if (r.talents === 'invalid') bits.push('Its talents no longer fit your points: kept your own.');
      return bits.join(' ');
    }
    function abil(name, freq, desc, live) { return '<div class="abil"><b>' + name + '</b><span class="af">' + freq + '</span><span class="ad">' + desc + '</span>' + (live ? '<span class="al">' + live + '</span>' : '') + '</div>'; }
    function nextIn(n, every, word) { var k = every - (n % every); return 'Next in ' + k + ' ' + word + (k > 1 ? 's' : ''); }
    function ord(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
    function abilHtml(S, v) {
      var st = A.heroStats(S), f = S.act && S.act.phase !== 'idle' && S.act.f, fighting = !!(S.act && S.act.foe) && !!f, K = D.CLASSES[S.cls];
      var hpk = v.hero.maxHp ? v.hero.hp / v.hero.maxHp : 1;
      var h = '<h2>Abilities</h2><p class="hint">Your hero uses these on their own. Live counts show during a fight.</p><h3>' + esc(K.name) + ' <small>' + esc(K.role) + '</small></h3><div class="card">';
      switch (S.cls) {
        case 'warden':
          h += abil('Shield Slam', 'every ' + ord(C.slamEvery) + ' swing', 'x' + C.slamMult + ' damage; a hit delays the foe\'s next swing by ' + C.slamDelay + ' s.', fighting ? nextIn(f.swings, C.slamEvery, 'swing') : '');
          h += abil('Bulwark', 'always', '+' + pct(C.wardenHp * (1 + C.humanHp) - 1) + ' health, +' + pct(C.humanPow) + ' power, ' + pct(1 - C.wardenTaken) + ' less damage taken.');
          h += abil('Shield block', 'each hit taken', pct(st.block, 1) + ' chance to block ' + pct(C.blockReduce) + ' of a hit.');
          h += abil('Haggler', 'each sale', 'Merchants pay ' + pct(C.humanSell) + ' more.');
          break;
        case 'purse':
          h += abil('Opening Strike', 'first strike', 'The first strike of every fight crits and cannot miss.', fighting ? (f.first ? 'Ready' : 'Used this fight') : '');
          h += abil('Twin Knives', 'every ' + st.offInterval.toFixed(1) + ' s', 'The off-hand dirk strikes on its own rhythm for ' + pct(C.offShare) + '.');
          h += abil('Bleed', 'every ' + ord(C.bleedEvery) + ' hit', pct(C.bleedShare) + ' of the hit again over ' + C.bleedTime + ' s.', fighting ? nextIn(f.hits, C.bleedEvery, 'hit') + (f.bleed ? ' \u00b7 bleeding now' : '') : '');
          h += abil('Keen Eye', 'always', '+' + pct(C.purseCrit + C.halflingCrit) + ' critical chance.');
          h += abil('Well Fed', 'each bite', 'Food and potions heal ' + pct(C.halflingHeal) + ' more.');
          h += abil('Hearth Cook', 'each dish', 'Burns food half as often.');
          break;
        case 'pyro':
          h += abil('Firecast', 'each cast', 'Costs ' + C.castCost + ' mana; with none, the staff hits for half.');
          h += abil('Kindling', '+1 a cast', '+' + pct(C.kindleStep) + ' fire damage a stack, up to ' + C.kindleMax + ', for the fight.', fighting ? 'Stacks ' + (v.kindle || 0) + ' / ' + C.kindleMax : '');
          h += abil('Cinderfall', 'every ' + ord(C.cinderEvery) + ' cast', 'x' + C.cinderMult + ' damage.', fighting ? nextIn(f.casts, C.cinderEvery, 'cast') : '');
          h += abil('Mana Veil', 'above half mana', pct(C.veilShare) + ' of each hit taken comes off mana instead.', v.hero.maxMana ? (v.hero.mana > v.hero.maxMana / 2 ? 'Up' : 'Down') + ' (mana ' + fmt(v.hero.mana) + ')' : '');
          h += abil('Clever Strikes', 'each crit', 'Critical hits deal x' + (C.critMult + C.gnomeCritMult).toFixed(1) + ' instead of x' + C.critMult + '.');
          h += abil('Tinker', 'each craft', 'Crafting is ' + pct(C.gnomeCraft) + ' faster.');
          break;
        case 'stalker':
          h += abil('Free shots', C.freeShots + ' a fight', 'Shots loosed while the foe closes in.');
          h += abil('Aimed Shot', 'every ' + ord(C.aimedEvery) + ' shot', 'x' + C.aimedMult + ' damage and never misses.', fighting ? nextIn(f.shots, C.aimedEvery, 'shot') : '');
          h += abil('Fleet', 'always', '+' + pct(C.stalkHaste) + ' haste, +' + pct(C.stalkEva + C.elfEva) + ' evasion.');
          if (st.pet) h += abil('Companion: ' + esc(st.pet.name), 'every ' + st.pet.interval.toFixed(1) + ' s', 'Strikes for ' + pct(st.pet.share) + ' of a weapon strike' + (st.pet.crit ? ', +' + pct(st.pet.crit) + ' crit' : '') + (st.pet.acc ? ', +' + pct(st.pet.acc) + ' accuracy' : '') + (st.pet.stagger ? ', staggers' : '') + '. Change it on the Hero page.', fighting ? 'Fighting at your side' : 'At your side');
          h += abil('Herb Lore', pct(C.elfHerb) + ' of herbs', 'A second herb or fibre.');
          break;
        case 'lantern':
          h += abil('Smite', 'every ' + ord(C.smiteEvery) + ' swing', 'x' + C.smiteMult + ' damage, never misses.', fighting ? nextIn(f.swings, C.smiteEvery, 'swing') : '');
          h += abil('Mending Light', 'below ' + pct(C.mendBelow) + ' health', pct(C.mendCost) + ' of the mana heals ' + pct(C.mendHeal) + ' of health, ' + C.mendCd + ' s apart.', fighting ? (f.mendCd > 0 ? 'Again in ' + Math.ceil(f.mendCd) + ' s' : v.hero.mana >= C.mendCost * v.hero.maxMana ? 'Ready' : 'Not enough mana') : '');
          h += abil('Hallowed', 'always', '+' + pct(K.hp - 1) + ' health, ' + pct(1 - C.lanternTaken) + ' less damage taken.');
          h += abil('Dragon Breath', 'first strike', 'A gout of flame for ' + pct(C.breathMult) + ' of a strike, never misses.', fighting ? (f.first ? 'Ready' : 'Breathed this fight') : '');
          h += abil('Forgeheart', pct(C.dragonKeep) + ' of crafts', 'Smithing and jewelcrafting keep their materials.');
          break;
        case 'vow':
          h += abil('Judgement', 'every ' + ord(C.judgeEvery) + ' swing', 'x' + C.judgeMult + ' damage.', fighting ? nextIn(f.swings, C.judgeEvery, 'swing') : '');
          h += abil('Vow of Mercy', 'each hit', 'Heals ' + pct(C.mercyShare) + ' of the damage dealt.');
          h += abil('Aegis', 'once a fight', 'Below ' + pct(C.aegisBelow) + ' health, a ward soaks ' + pct(C.aegisShare) + ' of health.', fighting ? (v.ward ? 'Ward up: ' + fmt(v.ward) : f.aegis ? 'Used this fight' : 'Ready') : '');
          h += abil('Shield block', 'each hit taken', pct(st.block, 1) + ' chance to block ' + pct(C.blockReduce) + ' of a hit; ' + pct(C.dwarfBlock) + ' of it even without a shield.');
          h += abil('Ore Sense', pct(C.dwarfOre) + ' of ore', 'A second ore from the vein.');
          break;
        case 'reaver':
          h += abil('Blood Rage', 'as health falls', 'Up to +' + pct(C.rageMax) + ' damage at no health; now +' + pct(C.rageMax * Math.max(0, 1 - hpk)) + '.', fighting ? (hpk < 0.5 ? 'Raging' : 'Simmering') : '');
          h += abil('Sundering Blow', 'every ' + ord(C.sunderEvery) + ' swing', 'x' + C.sunderMult + ' damage; the first one cuts the foe\'s armour ' + pct(C.sunderArmour) + ' for the fight.', fighting ? nextIn(f.swings, C.sunderEvery, 'swing') + (f.sundered ? ' \u00b7 armour sundered' : '') : '');
          h += abil('Two hands', 'always', 'A greataxe: x' + C.twoHand + ' damage roll, no off-hand; +' + pct(K.hp - 1) + ' health.');
          h += abil('Last Fury', 'below ' + pct(C.orcRageBelow) + ' health', '+' + pct(C.orcRage) + ' power.', fighting ? (hpk < C.orcRageBelow ? 'Burning' : 'Calm') : '');
          h += abil('Hearty', 'each rest', 'Rests back ' + pct(C.orcRest) + ' of health between fights, not ' + pct(C.restPct) + '.');
          h += abil('Butcher\'s Eye', pct(C.orcSkin) + ' of hides', 'A second hide.');
          break;
        case 'hex':
          h += abil('Withering Hex', 'each cast', 'Costs ' + C.hexCost + ' mana; ' + pct(C.hexShare) + ' more of the hit over ' + C.hexTime + ' s, a tick a second.', fighting ? (v.curse ? 'Hex on the foe: ' + fmt(v.curse) + ' to come' : 'No hex on the foe') : '');
          h += abil('Soul Siphon', 'each tick', pct(C.siphonShare) + ' of the hex damage heals you.');
          if (st.pet) h += abil(esc(st.pet.name), 'every ' + st.pet.interval.toFixed(1) + ' s', 'Strikes for ' + pct(st.pet.share) + ' of a weapon strike and never misses.', fighting ? 'Bound and fighting' : 'Bound');
          h += abil('Hellblood', 'always', '+' + pct(C.tieflingDmg) + ' damage.');
          h += abil('Brewer', pct(C.tieflingBrew) + ' of brews', 'A second potion or elixir.');
          break;
      }
      var B = A.buffs(S), bk = Object.keys(B);
      h += '</div>' + (bk.length ? '<h3>Elixirs</h3><div class="card">' + bk.map(function (k) { return abil(esc(matName(B[k].key)), fmtTime(B[k].until - S.clock) + ' left', esc(buffText(B[k])) + '.'); }).join('') + '</div>' : '');
      h += '<h3>This hunt</h3><div class="card grid2">' + kv('Streak', v.streak) + kv('Food', fmt(v.food)) + kv('Potions', fmt(v.potions)) + kv('Eats below', pct(C.eatInFightBelow) + ' health') + kv('Drinks below', pct(C.potBelow) + ' health') + kv('Rest', C.restTime + ' s') + '</div>';
      return h;
    }

    // ---- popover (items and materials) ------------------------------------------------------------
    function findItem(S, id, slot) {
      if (slot) return S.gear[slot] && S.gear[slot].id === id ? S.gear[slot] : null;
      for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i];
      return null;
    }
    function itemPop(it, S, worn) {
      var B = D.BASES[it.base], cl = B.classes || (B.cls ? [B.cls] : null);
      var h = '<div class="tn r' + it.rar + '">' + esc(it.name) + '</div>' +
        '<div class="ts">' + RARITY[it.rar] + ' \u00b7 ' + (worn ? (SLOT_LONG[worn] || SLOT_NAME[worn]) : SLOT_NAME[it.slot]) + ' \u00b7 item level ' + (it.ilvl || D.TIERS[it.tier - 1].lvl) + (B.fam ? ' \u00b7 ' + D.FAMILIES[B.fam].name : '') + (cl ? ' \u00b7 ' + cl.map(function (c) { return D.CLASSES[c].name; }).join(', ') : '') + (worn ? ' \u00b7 worn' : '') + '</div>';
      itemStatLines(it, D.CLASSES[S.cls].fam).forEach(function (l) { h += kv(l[0], l[1]); });
      it.aff.forEach(function (a) { h += '<div class="aff">' + affText(a) + '</div>'; });
      if (it.offer) h += '<div class="aff rfw">A new bonus waits for your choice: ' + affText(it.offer.aff) + '</div>';
      if (worn && S.ench[worn]) { var e = S.ench[worn]; h += '<div class="aff ench">Slot enchant: +' + statNum(e.stat, D.enchValue(worn, e.tier)) + ' ' + D.AFFIXES[e.stat].name + '</div>'; }
      var trk = worn && S.temper ? S.temper[worn] || 0 : 0;
      if (trk) h += '<div class="aff temp">Tempered slot, rank ' + trk + ': +' + pct(C.temperPct * trk) + ' of these numbers, +' + C.temperHp * trk + ' health</div>';
      if (B.fam && B.fam !== D.CLASSES[S.cls].fam) h += '<div class="tf">Not your armour family: ' + D.FAMILIES[D.CLASSES[S.cls].fam].name + ' gives a ' + D.CLASSES[S.cls].name + ' ' + pct(C.famBonus) + ' more armour.</div>';
      if (!worn) {
        var cm = A.compareItem(S, it), gs = cm.slot, w = cm.worn, d = cm.d;
        var mine = !cl || cl.indexOf(S.cls) >= 0;
        var by = function (n, v) { var p = Math.round(v * 1000) / 10; return p ? '<span class="' + (p > 0 ? 'up' : 'down') + '">' + (p > 0 ? '+' : '\u2212') + Math.abs(p) + '% ' + n + '</span>' : ''; };
        if (w) { h += '<div class="worn">Worn' + (it.slot === 'ring' ? ' (' + (SLOT_LONG[gs]).toLowerCase() + ')' : '') + ': <span class="it r' + w.rar + '">' + esc(w.name) + '</span> ' + (!mine ? '' : d > SAME ? '<span class="up">&#9650; this is better</span>' : d < -SAME ? '<span class="down">&#9660; this is worse</span>' : '(about the same)') + '</div>';
          var ch = mine ? [by('damage', cm.dmg), by('toughness', cm.tough)].filter(Boolean).join(' \u00b7 ') : ''; if (ch) h += '<div class="worn">If you wear this: ' + ch + '</div>'; }
        else h += '<div class="worn">Nothing worn in this slot.</div>';
      }
      var need = D.TIERS[it.tier - 1].lvl, use = A.usable(S, it);
      h += '<div class="tf">Needs level ' + need + (cl && cl.indexOf(S.cls) < 0 ? ' \u00b7 not your class' : '') + ' \u00b7 sells for ' + fmt(A.itemValue(S, it)) + ' coins</div><div class="row">';
      var sv = A.salvageOf(it), salv = sv.bars + ' ' + matName(sv.key);
      if (worn) h += '<button class="btn sm ghost" data-act="unequip" data-slot="' + worn + '">Take off</button>';
      else {
        if (it.slot === 'ring' && use) h += '<button class="btn sm" data-act="equip" data-id="' + it.id + '" data-slot="ring1">Wear left</button><button class="btn sm" data-act="equip" data-id="' + it.id + '" data-slot="ring2">Wear right</button>';
        else h += use ? '<button class="btn sm" data-act="equip" data-id="' + it.id + '">Equip</button>' : '<button class="btn sm" disabled>Equip</button>';
        h += '<button class="btn sm ghost" data-act="sell" data-id="' + it.id + '">Sell ' + fmt(A.itemValue(S, it)) + '</button>' +
          '<button class="btn sm ghost" data-act="salvage" data-id="' + it.id + '">Salvage: ' + esc(salv) + '</button>' +
          (S.realm ? '<button class="btn sm ghost" data-act="mkgear" data-id="' + it.id + '" title="Sell it to another hero on the market">Market</button>' : '');
      }
      if (it.rar >= 1) h += '<button class="btn sm' + (it.offer ? '' : ' ghost') + '" data-act="rfopen" title="Pay coins to draw one of its bonuses anew">' + (it.offer ? 'Choose the bonus' : 'Reforge') + '</button>';
      h += '<button class="btn sm ghost" data-act="guideof" data-k="' + it.base + it.tier + '" title="Where it comes from (Item guide)">Guide</button>';
      return h + '</div>';
    }
    // the reforging panel (in the popover, popAt.rf): each bonus with its range and what it does for this hero, the price, what may come; with an offer open
    // the old and the new side by side
    function rfNum(k, v) { return statNum(k, v).replace('%', ''); }
    function rfRange(k, lo, hi) { return rfNum(k, lo) + '\u2013' + statNum(k, hi); }
    function rfWorth(o) {
      var p = [['damage', o.dmg], ['toughness', o.tough]].map(function (x) { var v = Math.round(x[1] * 1000) / 10; return v ? (v > 0 ? '+' : '\u2212') + Math.abs(v) + '% ' + x[0] : ''; }).filter(Boolean).join(', ');
      return p || 'hardly helps you now';
    }
    function reforgePop(it, S) {
      var V = A.reforgeView(S, it.id), F = V.offer;
      var h = '<div class="tn r' + it.rar + '">' + esc(it.name) + '</div><div class="ts">Reforging \u00b7 item level ' + (it.ilvl || D.TIERS[it.tier - 1].lvl) + '</div>';
      if (F) {
        var side = function (cls, t, o) { return '<div class="rfs ' + cls + '"><small>' + t + '</small><b>' + affText([o.key, o.v]) + '</b><small>range ' + rfRange(o.key, o.lo, o.hi) + '</small>' + (V.usable ? '<small class="rfd">' + rfWorth(o) + '</small>' : '') + '</div>'; };
        return h + '<p class="rfp">Which one stays? The coins are spent either way.</p><div class="rfpair">' + side('', 'Old', F.old) + side('new', 'New', F.now) + '</div>' +
          (V.usable ? '<div class="worn">' + (F.d > SAME ? '<span class="up">&#9650; The new one is better for you.</span>' : F.d < -SAME ? '<span class="down">&#9660; The old one is better for you.</span>' : 'Both are worth about the same to you.') + '</div>' : '') +
          '<div class="row rfb"><button class="btn sm" data-act="rfans" data-id="' + it.id + '" data-take="1">Take the new</button><button class="btn sm" data-act="rfans" data-id="' + it.id + '" data-take="0">Keep the old</button><button class="btn sm ghost" data-act="rfback">Later</button></div>';
      }
      if (!V.aff.length) return h + '<p class="rfp">This piece has no bonuses to reforge. Superior gear has one, Heroic two, Mythic three.</p><div class="row"><button class="btn sm ghost" data-act="rfback">Back</button></div>';
      h += '<p class="rfp">Pay coins to draw one bonus anew, by chance. You see the new one first and may keep the old.</p>';
      h += V.aff.map(function (o, i) {
        return '<div class="rfr"><div><b>' + affText([o.key, o.v]) + '</b> <small>range ' + rfRange(o.key, o.lo, o.hi) + '</small>' + (V.usable ? '<small class="rfd">' + rfWorth(o) + '</small>' : '') + '</div><button class="btn xs" data-act="rfgo" data-id="' + it.id + '" data-i="' + i + '"' + (V.can ? '' : ' disabled') + '>Reforge</button></div>';
      }).join('');
      h += '<div class="rfc"><span>Price</span><span class="inl cst ' + (S.coins >= V.cost ? 'ok' : 'no') + '">' + coinIcon() + fmt(V.cost) + ' a try</span>' + (V.why === 'coins' ? '<small class="no">Not enough coins</small>' : '') + '</div><div class="rfn"><small>' + (V.top ? 'The highest price for this piece.' : 'The price rises with each try on this piece, up to ' + C.rfTop + ' times the first.') + '</small></div>';
      var has = {}; it.aff.forEach(function (a) { has[a[0]] = 1; });
      h += '<div class="tf">May come: ' + V.kinds.filter(function (k) { return !has[k.key]; }).map(function (k) { return D.AFFIXES[k.key].name + ' ' + rfRange(k.key, k.lo, k.hi); }).join(', ') + ', or the same kind again.</div>';
      return h + '<div class="row"><button class="btn sm ghost" data-act="rfback">Back</button></div>';
    }
    function matPop(k, S) {
      var n = S.bag[k] || 0, v = A.matValue(S, k), M = D.MATS[k] || {}, kind = M.kind || 'goods';
      var use = USE_PAGE[kind] || null;
      var h = '<div class="tn">' + esc(matName(k)) + '</div><div class="ts">' + esc(cap(kind)) + (M.tier ? ' \u00b7 tier ' + M.tier : '') + (M.zone ? ' \u00b7 ' + esc(zoneName(M.zone)) : '') + '</div>';
      h += kv('In the bag', fmt(n)) + kv('Merchant pays', (v % 1 ? v.toFixed(1) : v) + ' each');
      var act = '';
      if (D.FOODS[k]) { h += kv('Heals', D.FOODS[k].heal + ' health') + '<div class="tf">Eaten on its own in a fight below ' + pct(C.eatInFightBelow) + ' health, best food first.</div>'; act = '<button class="btn sm" data-act="use" data-k="' + k + '">Eat now</button>'; }
      else if (D.POTIONS[k]) { h += kv('Heals', D.POTIONS[k].heal + ' health') + '<div class="tf">Drunk on its own in a fight below ' + pct(C.potBelow) + ' health (' + C.potCd + ' s apart), before food.</div>'; act = '<button class="btn sm" data-act="use" data-k="' + k + '">Drink now</button>'; }
      else if (D.ELIXIRS[k]) {
        var X = D.ELIXIRS[k], cur = A.buffs(S)[X.kind];
        h += kv('Effect', esc(buffText({ kind: X.kind, v: X.v, stat: X.stat }))) + kv('Lasts', fmtTime(X.dur)) + kv('Needs level', D.TIERS[X.tier - 1].lvl);
        if (cur) h += '<div class="tf">Working now: ' + esc(matName(cur.key)) + ', ' + fmtTime(cur.until - S.clock) + ' left. A stronger or equal one replaces it.</div>';
        act = '<button class="btn sm" data-act="use" data-k="' + k + '">Drink</button>';
      }
      if (M.goods) h += '<div class="tf">A good of ' + esc(zoneName(M.zone)) + ': amulets, elixirs and enchants of its band need it.</div>';
      if (M.special && M.text) h += '<div class="tf spec">' + esc(M.text) + '</div>';
      if (M.special === 'temper') use = ['_equipment', 'Temper with it'];
      if (M.special === 'house') use = ['house', 'Build with it'];
      if (M.special === 'currency') use = ['exchange', 'Spend it'];
      h += '<div class="row">' + act + (use ? '<button class="btn sm ghost" data-act="usemat" data-p="' + use[0] + '">' + use[1] + '</button>' : '') +
        (v > 0 ? '<button class="btn sm ghost" data-act="sellMat1" data-k="' + k + '">Sell 1</button><button class="btn sm ghost" data-act="sellMat" data-k="' + k + '">Sell all ' + fmt(Math.round(v * n)) + '</button>' : '') +
        (S.realm && !D.MARKET_EXCLUDE[k] && D.MATS[k] ? '<button class="btn sm ghost" data-act="mkof" data-k="' + k + '" title="Its price on the market">Market ' + (Math.round(A.marketPrice(S, k) * 10) / 10) + '</button>' : '') +
        '<button class="btn sm ghost" data-act="guideof" data-k="' + k + '" title="Where it comes from and what it is for (Item guide)">Guide</button>' + '</div>';
      return h;
    }
    function openPop(node) {
      var S = game.state; if (!S) return;
      if (node.hasAttribute('data-mat')) popAt = { mat: node.getAttribute('data-mat'), node: node };
      else popAt = { id: +node.getAttribute('data-item'), worn: node.getAttribute('data-worn'), node: node };
      if (!refreshPop()) return;
      placePop(node);
      var sel = document.querySelectorAll('.tile.sel'); for (var i = 0; i < sel.length; i++) sel[i].classList.remove('sel');
      node.classList.add('sel');
    }
    function refreshPop() {
      var S = game.state; if (!S || !popAt) return closePop();
      if (popAt.mat) { if (!S.bag[popAt.mat]) return closePop(); el.pop.innerHTML = matPop(popAt.mat, S); }
      else { var it = findItem(S, popAt.id, popAt.worn); if (!it) return closePop(); el.pop.innerHTML = popAt.rf ? reforgePop(it, S) : itemPop(it, S, popAt.worn); }
      el.pop.classList.remove('hidden');
      return true;
    }
    function placePop(node) {
      var r = node.getBoundingClientRect(), pw = el.pop.offsetWidth, ph = el.pop.offsetHeight;
      var x = r.left - pw - 10; if (x < 8) x = Math.min(window.innerWidth - pw - 8, r.right + 10); if (x < 8) x = 8;
      var y = Math.max(8, Math.min(window.innerHeight - ph - 8, r.top));
      if (window.innerWidth <= 820) { x = (window.innerWidth - pw) / 2; y = Math.max(8, Math.min(window.innerHeight - ph - 60, r.bottom + 8)); }
      el.pop.style.left = x + 'px'; el.pop.style.top = y + 'px';
    }
    // the reforging panel and the card take turns in the same place: kept inside the window
    function flipPop(rf) {
      if (!popAt) return; popAt.rf = rf; if (!refreshPop()) return;
      var low = window.innerHeight - el.pop.offsetHeight - (window.innerWidth <= 820 ? 60 : 8), y = parseFloat(el.pop.style.top) || 0; el.pop.style.top = Math.max(8, Math.min(y, low)) + 'px';
    }
    function closePop() { popAt = null; el.pop.classList.add('hidden'); var sel = document.querySelectorAll('.tile.sel'); for (var i = 0; i < sel.length; i++) sel[i].classList.remove('sel'); return false; }
    ui.closePop = closePop;
    document.addEventListener('mousedown', function (e) { if (popAt && !el.pop.contains(e.target) && !e.target.closest('[data-item],[data-mat]')) closePop(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closePop(); if (!el.modal.classList.contains('hidden')) ui.closeModal(); } });

    // ---- hover tooltips (2026-12-21: the market's items) -----------------------------------------
    // an element with data-tip="k:<bag key>" or "i:<n>" (an item put in tipItems by tipItem) shows a card by the mouse:
    // the popover's facts without its buttons, plus for bag keys the market's prices and what the item is for
    var tipEl = document.createElement('div'); tipEl.id = 'htip'; tipEl.className = 'pop htip hidden'; document.body.appendChild(tipEl);
    var tipOn = null;
    function noBtns(h) { var i = h.lastIndexOf('<div class="row">'); return i >= 0 ? h.slice(0, i) : h; }
    function usesLine(g) {
      var U = g.uses, out = [];
      if (U.recipes.length) {
        var names = U.recipes.slice(0, 3).map(function (r) { return r.name; });
        out.push('Used in ' + U.recipes.length + ' recipe' + (U.recipes.length > 1 ? 's' : '') + ': ' + names.join(', ') + (U.recipes.length > 3 ? ', \u2026' : ''));
      }
      if (U.temper.length) out.push('Tempering gear slots');
      if (U.tools.length) out.push('Tempering tools');
      if (U.house.length) out.push('Building the house');
      if (U.quests.length) out.push('Quest hand-ins');
      if (U.orders) out.push('Guild orders');
      if (U.war.length) out.push('The war effort');
      return out;
    }
    function fromLine(g) {
      var F = g.from, out = [];
      if (F.nodes.length) out.push('Gathered: ' + F.nodes.slice(0, 2).map(function (n) { return D.TRADES[n.trade].name + ' ' + n.lvl; }).join(', '));
      if (F.recipes.length) out.push('Made: ' + F.recipes.slice(0, 2).map(function (r) { return D.TRADES[r.trade].name + ' ' + r.lvl; }).join(', '));
      if (F.drops.length) out.push('Dropped in ' + F.drops.map(function (d) { return zoneName(d.zone); }).filter(function (z, i, a) { return a.indexOf(z) === i; }).slice(0, 3).join(', '));
      return out;
    }
    function matTip(k, S) {
      var h = noBtns(matPop(k, S));
      if (S.realm && D.MATS[k] && !D.MARKET_EXCLUDE[k]) {
        var mv = A.marketView(S, k);
        if (mv) {
          var hist = mv.history || [], ch = hist.length > 1 ? mv.price / hist[0].price - 1 : 0;
          h += '<div class="tsep">Market</div>' + kv('Mid price', money(mv.price)) + kv('Sell now', money(mv.bid) + ' each') + kv('Buy now', mv.stock ? money(mv.ask) + ' each, ' + fmt(mv.stock) + ' for sale' : 'sold out') +
            kv('24 h', (Math.abs(ch) < 0.005 ? 'steady' : (ch > 0 ? '&#9650; ' : '&#9660; ') + (Math.abs(ch) * 100).toFixed(1) + '%'));
          if (mv.vendor > 0) h += '<div class="tf">The market pays about ' + (mv.bid / mv.vendor).toFixed(1) + ' x what the merchant does.</div>';
        }
      }
      var g = A.itemGuide && A.itemGuide(k);
      if (g) {
        if (g.text && !(D.MATS[k] && D.MATS[k].special)) h += '<div class="tf">' + esc(g.text) + '</div>';
        var u = usesLine(g), f = fromLine(g);
        if (f.length) h += '<div class="tsep">Comes from</div>' + f.map(function (x) { return '<div class="tl2">' + esc(x) + '</div>'; }).join('');
        if (u.length) h += '<div class="tsep">For</div>' + u.map(function (x) { return '<div class="tl2">' + esc(x) + '</div>'; }).join('');
      }
      return h;
    }
    function money(v) { return v >= 100 ? fmt(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2); }
    function wornSlotOf(S, it) { for (var sl in S.gear) if (S.gear[sl] && S.gear[sl].id === it.id) return sl; return null; }
    function baseTip(base, tier, S) {
      var B = D.BASES[base], T = D.TIERS[tier - 1]; if (!B || !T) return '';
      var g = A.itemGuide && A.itemGuide(base + tier);
      var it = { id: -1, base: base, tier: tier, ilvl: T.lvl, rar: 0, slot: B.slot, fam: B.fam, aff: [], name: g ? g.name : base };
      var h = noBtns(itemPop(it, S, null)).replace('<div class="ts">Common \u00b7 ', '<div class="ts">');
      h += '<div class="tf">Numbers for a Common one of item level ' + T.lvl + '; Fine and better roll more and add affixes.</div>';
      if (g && g.from.recipes.length) h += '<div class="tsep">Made by</div>' + g.from.recipes.slice(0, 2).map(function (r) { return '<div class="tl2">' + esc(D.TRADES[r.trade].name + ' ' + r.lvl + ': ' + Object.keys(r.ins).map(function (k) { return r.ins[k] + ' ' + matName(k); }).join(', ')) + '</div>'; }).join('');
      return h;
    }
    function toolTip(tool, tier, S) {
      var To = D.TOOLS[tool], T = D.TIERS[tier - 1]; if (!To || !T) return '';
      var have = S.tools ? S.tools[tool] || 0 : 0, rk = S.temperTools ? S.temperTools[tool] || 0 : 0;
      var h = '<div class="tn">' + esc(T[To.mat || 'ore'] + ' ' + To.name) + '</div><div class="ts">Tool \u00b7 tier ' + tier + ' \u00b7 ' + esc(D.TRADES[To.trade].name) + '</div>';
      h += kv('Work speed', 'x' + (1 / Math.pow(0.9, tier - 1)).toFixed(2)) + kv('Made by', esc(D.TRADES[To.maker].name) + ' ' + T.lvl);
      h += '<div class="tf">' + (have >= tier ? 'You have ' + (have > tier ? 'a better one' : 'this one') : have ? 'Yours is tier ' + have + '; this one is ' + Math.round((Math.pow(0.9, have - tier) - 1) * -100) + '% quicker' : 'You have none yet') + (rk ? ' \u00b7 your tool is tempered +' + rk : '') + '.</div>';
      return h;
    }
    function collTip(k, S) {
      var Co = D.COLLECTIBLES[k]; if (!Co) return '';
      var c = S.collection && S.collection[k], Z = A.zoneById(Co.zone);
      var from = Co.from === 'elite' ? 'The elite ' + Z.elite.nm + ' (' + chance(C.eliteTrophy) + ')' : Co.from === 'any' ? 'Any foe of the zone (' + chance(C.mountChance) + '), elites ' + chance(C.eliteMount) + ', rare beasts ' + chance(C.rareMount) : 'The rare beast ' + ((Z.rares.filter(function (r) { return r.id === Co.from; })[0] || {}).title || '') + ' (' + chance(C.rareTrophy) + ')';
      return '<div class="tn">' + esc(Co.name) + '</div><div class="ts">' + esc(cap(Co.kind)) + ' \u00b7 ' + esc(Z.name) + '</div>' + kv('Found', c ? c.n + ' time' + (c.n > 1 ? 's' : '') : 'not yet') + '<div class="tf">From: ' + esc(from) + '</div>';
    }
    function tipHtml(spec, S) {
      var m = /^([kibtc]):([^:]+)(?::(\d+))?$/.exec(spec || ''); if (!m) return '';
      if (m[1] === 'k') return matTip(m[2], S);
      if (m[1] === 'b') return baseTip(m[2], +m[3], S);
      if (m[1] === 't') return toolTip(m[2], +m[3], S);
      if (m[1] === 'c') return collTip(m[2], S);
      var it = tipItems[m[2]]; if (!it) return '';
      return noBtns(itemPop(it, S, it.id != null ? wornSlotOf(S, it) : null));
    }
    function placeTip(e) {
      var pw = tipEl.offsetWidth, ph = tipEl.offsetHeight, x = e.clientX + 18, y = e.clientY + 14;
      if (x + pw > window.innerWidth - 8) x = e.clientX - pw - 14;
      if (y + ph > window.innerHeight - 8) y = Math.max(8, window.innerHeight - ph - 8);
      tipEl.style.left = Math.max(8, x) + 'px'; tipEl.style.top = y + 'px';
    }
    function hideTip() { tipOn = null; tipEl.classList.add('hidden'); }
    ui.hideTip = hideTip;
    document.addEventListener('mouseover', function (e) {
      var n = e.target.closest && e.target.closest('[data-tip]');
      if (!n) { if (tipOn) hideTip(); return; }
      if (n === tipOn) return;
      var S = game.state, h = S ? tipHtml(n.getAttribute('data-tip'), S) : '';
      if (!h) { hideTip(); return; }
      tipOn = n; tipEl.innerHTML = h; tipEl.classList.remove('hidden'); placeTip(e);
    });
    // a page redraw replaces the node under the mouse: keep the card when the new node there carries the same tip
    function tipRetarget(x, y) {
      if (!tipOn || document.body.contains(tipOn)) return;
      var spec = tipOn.getAttribute('data-tip'), at = document.elementFromPoint(x, y), n = at && at.closest && at.closest('[data-tip]');
      if (n && n.getAttribute('data-tip') === spec) tipOn = n; else hideTip();
    }
    var tipXY = [0, 0];
    document.addEventListener('mousemove', function (e) { tipXY = [e.clientX, e.clientY]; if (tipOn) { tipRetarget(e.clientX, e.clientY); if (tipOn) placeTip(e); } });
    ui.tipTick = function () { if (tipOn) tipRetarget(tipXY[0], tipXY[1]); };
    document.addEventListener('mousedown', hideTip, true);
    document.addEventListener('wheel', hideTip, { passive: true });

    // ---- the log dock --------------------------------------------------------------------------------
    var foeNm0 = null;
    function who(e) {
      if (e.hand === 'off') return 'Your off-hand strikes ';
      if (e.hand === 'cast') return game.state && game.state.cls === 'hex' ? 'Your hex strikes ' : 'Your fire burns ';
      if (e.hand === 'shot') return 'Your arrow hits ';
      if (e.hand === 'pet') { var st = game.state, P = st && D.PETS[(st.pet && st.pet.fam) || 'wolf']; return 'Your ' + (P ? P.name.toLowerCase() : 'beast') + ' savages '; }
      if (e.hand === 'spirit') return 'Your Bound Spirit strikes ';
      if (e.hand === 'breath') return 'Your dragon breath scorches ';
      return 'You hit ';
    }
    function line(e) {
      // the foe's name: from its spawn event, else (a page just loaded mid-fight) from the state
      var cf = game.state && game.state.act && game.state.act.foe, foeNm = foeNm0 || (cf ? (cf.title || 'the ' + cf.nm) : 'the foe');
      switch (e.type) {
        case 'spawn':
          foeNm0 = e.foe.rare ? e.foe.title : 'the ' + e.foe.name;
          if (e.foe.rare) return ['rare', 'cs', 'A rare beast appears: ' + e.foe.title + ' (' + e.foe.name + ', level ' + e.foe.lvl + ')!'];
          return e.foe.elite ? ['elite', 'c', 'An elite ' + e.foe.name + ' (level ' + e.foe.lvl + ') comes out!'] : ['spawn', 'c', cap(an(e.foe.name)) + ' (level ' + e.foe.lvl + ') approaches.'];
        case 'hit': return e.who === 'hero' ? ['hit', 'c', who(e) + foeNm + ' for ' + e.amount + '.'] : ['hurt', 'c', cap(foeNm) + ' hits you for ' + e.amount + (e.ward ? ' (the ward soaks ' + e.ward + ')' : '') + '.'];
        case 'crit': return ['crit', 'c', 'Critical! ' + e.amount + ' to ' + foeNm + (e.special && e.special !== 'Twin Knives' ? ' (' + e.special + ')' : e.hand === 'pet' || e.hand === 'spirit' ? ' (' + (e.hand === 'spirit' ? 'Bound Spirit' : 'your beast') + ')' : '') + '.'];
        case 'miss': return e.who === 'hero' ? ['miss', 'c', (e.hand === 'pet' ? 'Your beast misses ' : 'You miss ') + foeNm + '.'] : ['miss', 'c', cap(foeNm) + ' misses you.'];
        case 'block': return ['block', 'c', 'You block ' + foeNm + ': ' + e.amount + ' gets through.'];
        case 'special': return e.name === 'Bleed' ? ['special', 'c', cap(foeNm) + ' is bleeding.'] : ['special', 'c', e.name + '!'];
        case 'bleed': return ['bleed', 'c', cap(foeNm) + ' bleeds for ' + e.amount + '.'];
        case 'dot': return ['hex', 'c', 'Withering Hex eats at ' + foeNm + ' for ' + e.amount + (e.heal >= 1 ? ' (+' + Math.round(e.heal) + ' health)' : '') + '.'];
        case 'heal': return ['heal', 'c', e.source + ' heals you for ' + e.amount + '.'];
        case 'ward': return ['special', 'c', 'Aegis: a ward of ' + e.amount + ' surrounds you.'];
        case 'sunder': return ['special', 'c', cap(foeNm) + '\'s armour is sundered.'];
        case 'stagger': return ['special', 'c', cap(foeNm) + ' is staggered.'];
        case 'eat': return ['heal', 'c', 'You eat ' + matName(e.food) + ' (+' + e.amount + ' health).'];
        case 'drink': return ['heal', 'c', 'You drink ' + matName(e.potion) + ' (+' + e.amount + ' health).'];
        case 'buff': return ['buff', 'c', 'You drink ' + matName(e.key) + ': ' + buffText(e) + ' for ' + fmtTime(e.until - (game.state ? game.state.clock : 0)) + '.'];
        case 'buffEnd': var Xk = D.ELIXIR_KINDS[e.kind]; return ['buff', 'c', (Xk ? Xk.name : 'An elixir') + ' wears off.'];
        case 'collect': return ['coll', 'ls', (e.first ? 'Collected: ' : 'Found another ') + e.name + ' (' + e.kind + ')' + (e.first ? '!' : '.')];
        case 'foeDeath':
          if (e.foe && e.foe.rare) return ['rare', 'cs', (e.foe.title || cap(foeNm)) + ', the rare beast, falls (' + e.fightTime.toFixed(1) + ' s)!'];
          return [e.foe && e.foe.elite ? 'elite' : 'kill', e.foe && e.foe.elite ? 'cs' : 'c', cap(foeNm) + ' falls (' + e.fightTime.toFixed(1) + ' s).'];
        case 'xp': return ['xp', 'c', '+' + e.amount + ' XP.'];
        case 'levelUp': return ['level', 'cs', 'You reach level ' + e.level + '!'];
        case 'loot':
          var parts = [];
          if (e.coins) parts.push(e.coins + ' coins');
          (e.goodsList && e.goodsList.length ? e.goodsList : e.goods ? [e.goods] : []).forEach(function (g) { parts.push(matName(g.key) + (g.n > 1 ? ' x' + g.n : '')); });
          if (e.ess) parts.push(matName(e.ess.key) + (e.ess.n > 1 ? ' x' + e.ess.n : ''));
          if (e.item) parts.push(RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : e.item.to === 'sold' ? ' (bag full: sold)' : ''));
          return ['loot', e.item && e.item.rar >= 2 || e.rare ? 'ls' : 'l', 'Loot: ' + parts.join(', ') + '.', e.item ? e.item.rar : null];
        case 'heroDefeat': return ['defeat', 'c', 'You are defeated by ' + foeNm + '.'];
        case 'recover': return ['defeat', 'c', 'You crawl back to your feet (' + e.dur + ' s).'];
        case 'gather': return ['gain', 't', '+' + e.n + ' ' + matName(e.out) + (e.bonus ? ' (' + ({ mining: 'Ore Sense', skinning: 'Butcher\'s Eye', herbalism: 'Herb Lore' }[e.trade] || 'bonus') + ')' : '') + (e.gem ? ', and a gem: ' + matName(e.gem) + '!' : '.')];
        case 'craft':
          var R = D.RECIPES[e.recipe], kept = e.kept ? ' (Forgeheart kept the materials)' : '';
          if (e.burnt) return ['miss', 't', 'Burnt the fish.'];
          if (e.item) return ['loot', e.item.rar >= 2 ? 'tls' : 'tl', 'Made ' + RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : '') + kept + '.', e.item.rar];
          if (e.ench) return ['gain', 'ts', 'Enchanted the ' + (SLOT_LONG[e.ench.slot] || SLOT_NAME[e.ench.slot]).toLowerCase() + ' slot: +' + statNum(e.ench.stat, e.ench.value) + ' ' + D.AFFIXES[e.ench.stat].name + '.'];
          if (R.tool) return ['gain', 'ts', 'Made a ' + R.name + ': it is put to use.'];
          return ['gain', 't', 'Made ' + matName(e.out) + (e.n > 1 ? ' x' + e.n + ' (Brewer)' : '') + kept + '.'];
        case 'tradeLevel': return ['level', 'ts', D.TRADES[e.trade].name + ' reaches level ' + e.level + '!'];
        case 'reforge': return ['task', 'l', 'Reforging the ' + e.item + ' for ' + fmt(e.coins) + ' coins: ' + e.old + ' may become ' + e.now + '.'];
        case 'reforged': return e.take ? ['gain', 'ls', 'The ' + e.item + ' now has ' + e.now + ' in place of ' + e.old + '.'] : ['task', 'l', 'The ' + e.item + ' keeps ' + e.old + '.'];
        case 'lesson': return ['gain', 'ts', 'The ' + e.master + ' gives you a lesson: +' + fmt(e.xp) + ' ' + D.TRADES[e.trade].name + ' XP for ' + fmt(e.coins) + ' coins.'];
        case 'taskStart': return ['task', '', 'Task: ' + taskName(e.task) + '.'];
        case 'taskEnd': return ['task', '', 'Task over: ' + taskName(e.task) + ' (' + (REASON[e.reason] || e.reason) + ').'];
        case 'guide': return ['guide', 's', 'First steps: ' + e.title + ' done (+' + e.reward + ' coins).'];
        case 'questOpen': qProg[e.id] = (D.QUESTS[e.id] ? D.QUESTS[e.id].obj.map(function () { return 0; }) : []); return ['lqst', 's', 'New quest in ' + zoneName(e.zone) + ': ' + e.title + '.'];
        case 'questProgress':
          // only when an objective is finished (a kill a line would drown the log)
          var Qd = D.QUESTS[e.id], old = qProg[e.id], fin = [];
          if (!old) { qProg[e.id] = e.progress.slice(); return null; }
          if (Qd) Qd.obj.forEach(function (o, j) { if (o.kind !== 'deliver' && o.kind !== 'level' && e.progress[j] >= o.n && !((old[j] || 0) >= o.n)) fin.push(j); });
          qProg[e.id] = e.progress.slice();
          if (!fin.length) return null;
          return ['lqst', 's', 'Quest step done: ' + fin.map(function (j) { return objLabel(Qd, j); }).join(', ') + ' (' + Qd.title + ').'];
        case 'questDone':
          delete qProg[e.id];
          return ['lqstd', 'ls', 'Quest done: ' + e.title + ' (+' + fmt(e.coins) + ' coins, +' + fmt(e.xp) + ' XP' + (e.item ? ', ' + RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' (worn)' : '') : '') + (e.mark ? ', a Mason\'s Mark' : '') + ').', e.item ? e.item.rar : null];
        case 'bountyOpen': return ['lqst', 's', 'The bounty board is open to you: three hunts at a time, on the Quests page.'];
        case 'bountyNew': return ['lqst', 's', 'New bounty: ' + e.text + '.'];
        case 'bountyDone':
          return ['lqstd', 'ls', 'Bounty done: ' + e.text + ' (+' + e.tokens + ' guild tokens' + (e.chest ? '; bounty chest: ' + RARITY[e.item.rar] + ' ' + e.item.name + (e.item.to === 'worn' ? ' [worn]' : '') + (e.wyrd ? ' and a Wyrdstone Shard' : '') : '') + ').', e.item ? e.item.rar : null];
        case 'questlineDone': return ['lqstd', 'ls', 'Questline complete: ' + e.name + '. Title earned: ' + e.titleName + (e.talent ? '; +1 talent point' : '') + ' (+' + fmt(e.coins) + ' coins, ' + e.marks + ' Mason\'s Marks).'];
        case 'loadout': return ['task', '', 'Loadout "' + e.name + '" put on' + (e.auto ? ' for ' + ({ fight: 'fighting', gather: 'gathering', craft: 'crafting' }[e.kind] || e.kind) : '') + (e.missing && e.missing.length ? ' (' + e.missing.length + ' missing)' : '') + '.'];
        // v4: the realm (feed lines go to General / Trade / Faction; the rest to Your story)
        case 'feed': return ['feed k-' + e.kind, FEED_CAT[e.ch] || 'G', e.msg, null, e.who];
        case 'marketSale': return ['mk', 'Rs', 'Market: sold ' + fmt(e.n) + ' ' + matName(e.key) + ' (+' + fmt(e.coins) + ' coins)' + (e.left ? ', ' + fmt(e.left) + ' still listed.' : ', all sold.')];
        case 'marketBought': return ['mk', 'R', 'Market: your buy order got ' + fmt(e.n) + ' ' + matName(e.key) + (e.left ? ' (' + fmt(e.left) + ' to go).' : ' (filled).')];
        case 'marketGearSold': return ['mk', 'Rs', 'Market: ' + e.item + ' sold for ' + fmt(e.coins) + ' coins.'];
        case 'marketExpired': return ['mk', 'R', 'Market: ' + (e.item ? e.item + ' came back unsold.' : e.refund != null ? 'the buy order for ' + matName(e.key) + ' ran out (' + fmt(e.refund) + ' coins back).' : fmt(e.n) + ' ' + matName(e.key) + ' came back unsold.')];
        case 'orderExpired': return ['task', '', 'Guild order ran out: ' + fmt(e.n) + ' ' + matName(e.key) + '.'];
        case 'orderDone': return ['lqstd', 's', 'Guild order filled: ' + fmt(e.n) + ' ' + matName(e.key) + ' (+' + fmt(e.coins) + ' coins, +' + e.tokens + ' guild tokens, +' + e.standing + ' standing).'];
        case 'standing': return ['level', 's', 'Guild standing: ' + e.name + '.'];
        case 'warStart': return ['war', 's', 'A war effort begins: ' + e.name + '.'];
        case 'warTier': return ['lqstd', 's', 'War effort: tier ' + e.tier + (e.crate ? ' (' + e.crate.name + ')' : '') + '.'];
        case 'warEnd': return ['level', 's', e.name + ' is over: ' + (e.won ? 'your faction won' : 'your faction lost') + (e.mount ? '; a war mount is yours' : '') + '.'];
        case 'realmFirst': return e.you ? ['rare', 's', 'Realm first! Title earned: ' + e.name + '.'] : null;
        case 'dailyDone': return ['guide', 's', 'Daily task done: ' + e.text + ' (+' + e.tokens + ' guild tokens).'];
        case 'dailyAll': return ['guide', 's', 'All daily tasks done: streak ' + e.streak + ' (+' + e.tokens + ' guild tokens).'];
        case 'achievement': return ['ach', 's', 'Achievement: ' + e.name + ' (+' + e.pts + ' points' + (e.titleName ? ', title ' + e.titleName : '') + ').'];
      }
      return null;
    }
    var qProg = {};
    function objLabel(Qd, j) { var o = Qd.obj[j], Z = A.zoneById(Qd.zone); return o.kind === 'slay' ? (o.foe == null ? o.n + ' foes slain' : o.n + ' ' + plural(o.nm) + ' slain') : o.kind === 'elite' ? 'the ' + o.nm + ' slain' : o.kind === 'gather' ? o.n + ' ' + matName(o.key) : o.kind === 'craft' ? o.n + ' ' + (D.RECIPES[o.key] ? D.RECIPES[o.key].name : o.key) + ' made' : Z.name; }
    function stamp() { var d = new Date(), h = d.getHours(), m = d.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
    function markNew(e, S) {
      if (!S) return;
      if (e.type === 'tradeLevel') {
        var open = false;
        for (var k in D.NODES) if (D.NODES[k].trade === e.trade && D.NODES[k].lvl === e.level) open = true;
        for (var r in D.RECIPES) if (D.RECIPES[r].trade === e.trade && D.RECIPES[r].lvl === e.level) open = true;
        if (open && st8.page !== e.trade) { marks[e.trade] = 1; }
      }
      if (e.type === 'levelUp') D.ZONES.forEach(function (Z) { if (Z.min === e.level && st8.page !== 'combat') marks.combat = 1; });
      if (e.type === 'collect' && e.first && st8.page !== 'collection') marks.collection = 1;
      if ((e.type === 'questOpen' || e.type === 'questDone' || e.type === 'questlineDone') && st8.page !== 'quests') marks.quests = 1;
      // toasts: a quest opens, finishes, a line is done
      if (e.type === 'questDone') toast('<b>Quest done</b>' + esc(e.title) + '<small>+' + fmt(e.coins) + ' coins \u00b7 +' + fmt(e.xp) + ' XP' + (e.item ? ' \u00b7 ' + RARITY[e.item.rar] + ' ' + esc(e.item.name) : '') + '</small>', 'quest', true);
      else if (e.type === 'questlineDone') toast('<b>Questline complete</b>' + esc(e.name) + '<small>Title: ' + esc(e.titleName) + (e.talent ? ' \u00b7 +1 talent point' : '') + '</small>', 'quest line', true);
      else if (e.type === 'questOpen' && !e.batch) toast('<b>New quest</b>' + esc(e.title) + '<small>' + esc(zoneName(e.zone)) + '</small>', 'quest', true);
      else if (e.type === 'loadout' && e.auto) toast('Loadout: ' + e.name + (e.missing && e.missing.length ? ' (' + e.missing.length + ' missing)' : ''));
    }
    ui.events = function (list) {
      var add = false, S = game.state; rateEvents(S, list);
      // several quests opening at once (a level jump): one toast for all
      var opens = list.filter(function (e) { return e.type === 'questOpen'; });
      if (opens.length > 1) { opens.forEach(function (e) { e.batch = true; }); toast('<b>' + opens.length + ' new quests</b>' + esc(opens.slice(0, 3).map(function (e) { return e.title; }).join(', ') + (opens.length > 3 ? ', \u2026' : '')) + '<small>See Quests</small>', 'quest', true); }
      // bounties: one small toast for all of a moment's; the nav's "!" only for a chest
      var bd = list.filter(function (e) { return e.type === 'bountyDone'; });
      if (bd.length) {
        var tok = 0, ch = bd.filter(function (e) { return e.chest; }); bd.forEach(function (e) { tok += e.tokens; });
        if (ch.length && st8.page !== 'quests') marks.quests = 1;
        toast('<b>' + (bd.length > 1 ? bd.length + ' bounties done' : 'Bounty done') + '</b> +' + tok + ' guild tokens' + (ch.length ? '<br>Bounty chest: <span class="r' + ch[0].item.rar + 'c">' + RARITY[ch[0].item.rar] + ' ' + esc(ch[0].item.name) + '</span>' : ''), 'bounty', true);
      } else if (list.some(function (e) { return e.type === 'bountyOpen'; })) { if (st8.page !== 'quests') marks.quests = 1; toast('<b>Bounties</b> are open to you now: see Quests', 'bounty', true); }
      for (var i = 0; i < list.length; i++) {
        markNew(list[i], S);
        var l = line(list[i]); if (!l) continue;
        feed.push({ cls: l[0], cat: l[1], text: l[2], rar: l[3], who: l[4], t: stamp() }); add = true;
      }
      if (RX) RX.events(list, marks, st8.page);
      if (feed.length > 400) feed.splice(0, feed.length - 400);
      if (add && st8.log !== 'story') renderLog();
      if (add && st8.log === 'story' && list.some(function (e) { return /levelUp|tradeLevel|guide|foeDeath|loot|heroDefeat|collect|spawn|quest|loadout|order|war|daily|achievement|realmFirst|standing|market|reforged|lesson|bounty/.test(e.type); })) renderLog();
    };
    function renderLogTabs() {
      el.logTabs.innerHTML = LOG_TABS.map(function (t) { return '<button data-log="' + t[0] + '" class="' + (st8.log === t[0] ? 'on' : '') + (FEED_CAT[t[0]] ? ' rt' : '') + '">' + t[1] + '</button>'; }).join('') +
        '<select class="logsel" aria-label="Log channel">' + LOG_TABS.map(function (t) { return '<option value="' + t[0] + '"' + (st8.log === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>';
    }
    el.logTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-log]'); if (b) ui.logTab(b.getAttribute('data-log')); });
    el.logTabs.addEventListener('change', function (e) { if (e.target.classList.contains('logsel')) ui.logTab(e.target.value); });
    ui.logTab = function (n) { st8.log = n; renderLogTabs(); renderLog(); el.logList.scrollTop = 0; };
    // the log dock's height: drag its top edge up or down (kept in localStorage); double-click puts it back
    (function () {
      var dock = document.getElementById('logDock'), KEY = 'depthcrawl-afk-logh', DEF = 150;
      if (!dock) return;
      var grip = document.createElement('div');
      grip.className = 'loggrip'; grip.title = 'Drag to resize the log (double-click: default)';
      dock.insertBefore(grip, dock.firstChild);
      function maxH() { var mid = dock.parentNode, stg = document.getElementById('stage'); return Math.max(80, mid.clientHeight - (stg ? stg.offsetHeight : 220) - 60); }
      function setH(h, keep) {
        h = Math.round(Math.max(60, Math.min(maxH(), h)));
        dock.style.flexBasis = h + 'px';
        if (keep) try { localStorage.setItem(KEY, String(h)); } catch (e) { /* private mode */ }
      }
      var saved = 0; try { saved = +localStorage.getItem(KEY) || 0; } catch (e) { /* none */ }
      if (saved) setH(saved, false);
      var y0 = 0, h0 = 0, drag = false;
      grip.addEventListener('pointerdown', function (e) {
        drag = true; y0 = e.clientY; h0 = dock.getBoundingClientRect().height;
        grip.setPointerCapture(e.pointerId); document.body.classList.add('logdrag'); e.preventDefault();
      });
      grip.addEventListener('pointermove', function (e) { if (drag) setH(h0 + (y0 - e.clientY), false); });
      function end(e) { if (!drag) return; drag = false; document.body.classList.remove('logdrag'); setH(dock.getBoundingClientRect().height, true); }
      grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
      grip.addEventListener('dblclick', function () { dock.style.flexBasis = ''; try { localStorage.removeItem(KEY); } catch (e) { /* none */ } });
      window.addEventListener('resize', function () { if (dock.style.flexBasis) setH(parseFloat(dock.style.flexBasis), false); });
    })();
    function storyCls(m) {
      return /^Quest|^Questline|^Bounty/.test(m) ? 'lqstd' : /^Achievement/.test(m) ? 'ach' : /^You say/.test(m) ? 'feed k-say' : /^Realm first/.test(m) ? 'rare' : /^Guild/.test(m) ? 'lqstd' : /^(All )?[Dd]aily/.test(m) ? 'guide' :
        /^Changed into/.test(m) ? 'task' : /^Tempered|^Built|^Raised|^Reforged|^Lesson/.test(m) ? 'level' : /^First steps/.test(m) ? 'guide' : /rare beast/i.test(m) ? 'rare' : /^Collected/.test(m) ? 'coll' : /level/.test(m) ? 'level' : /^Found/.test(m) ? 'loot r2' : /elite/.test(m) ? 'elite' : /^Defeated/.test(m) ? 'defeat' : 'task';
    }
    // a realm feed line: the heroes' names stand out
    function feedHtml(text, who, kind) {
      var h = esc(text);
      if (who) { var w = esc(who); h = h.split(w).join('<b class="rname' + (kind === 'say' ? ' me' : '') + '">' + w + '</b>'); }
      return h;
    }
    function realmStamp(S, t) { var d = new Date(S.realm.wall - (S.realm.t - t) * 1000), h = d.getHours(), m = d.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
    function renderLog() {
      var S = game.state, out = [], mode = st8.log;
      if (mode === 'story') {
        if (S) for (var j = S.log.length - 1; j >= 0 && out.length < 120; j--) {
          var m = S.log[j].msg; if (/^Task ended/.test(m)) continue;
          out.push('<div class="ln ' + storyCls(m) + '">' + esc(m) + '</div>');
        }
      } else if (FEED_CAT[mode]) {
        // the realm's channels: straight from the saved feed (so they are full after a reload)
        if (S && S.realm) { var rf = A.realmFeed(S, mode, 150); for (var r = rf.length - 1; r >= 0; r--) { var x = rf[r]; out.push('<div class="ln feed k-' + x.kind + '"><span class="lt">' + realmStamp(S, x.t) + '</span>' + feedHtml(x.msg, x.who, x.kind) + '</div>'); } }
      } else {
        var c = { combat: 'c', loot: 'l', trades: 't' }[mode];
        for (var i = feed.length - 1; i >= 0 && out.length < 150; i--) {
          var f = feed[i]; if (c && f.cat.indexOf(c) < 0) continue;
          out.push('<div class="ln ' + f.cls + (f.rar != null ? ' r' + f.rar : '') + '"><span class="lt">' + f.t + '</span>' + (f.who ? feedHtml(f.text, f.who, /k-say/.test(f.cls) ? 'say' : '') : esc(f.text)) + '</div>');
        }
      }
      el.logList.innerHTML = out.join('') || '<div class="ln empty">Nothing here yet.</div>';
    }
    // "N heroes active" (click: who of the rivals is about) and the say box
    var actKey = '';
    function actPill(S) {
      if (!el.actPill || !S.realm) return;
      var k = Math.floor(S.realm.wall / 20000) + '|' + Math.floor(S.realm.t / 600); if (k === actKey) return; actKey = k;
      var ha = A.heroesActive(S);
      el.actPill.innerHTML = '<span class="dot on"></span>' + fmt(ha.count) + ' heroes active';
      if (st8.who) renderWho(S);
    }
    function renderWho(S) {
      var on = A.rivalsView(S).filter(function (r) { return r.online; }).sort(function (a, b) { return b.lvl - a.lvl; });
      el.whoPop.innerHTML = '<div class="wph"><b>Online now</b><small>' + on.length + ' of the 40 rivals you know</small><button class="x" data-who="close">&times;</button></div>' + (on.length ? on.map(function (r) {
        return '<div class="wpr"><span class="dot on"></span><b class="rname">' + esc(r.name) + '</b><small>' + r.lvl + ' ' + esc(D.CLASSES[r.cls].name) + '</small><span class="ftag f-' + r.faction + '"></span></div>';
      }).join('') : '<small>None of them right now.</small>') + '<div class="wpf"><a href="#" data-who="realm">All rivals (Realm)</a></div>';
    }
    if (el.actPill) el.actPill.addEventListener('click', function () { var S = game.state; if (!S || !S.realm) return; st8.who = !st8.who; el.whoPop.classList.toggle('hidden', !st8.who); if (st8.who) renderWho(S); });
    if (el.whoPop) el.whoPop.addEventListener('click', function (e) {
      var b = e.target.closest('[data-who]'); if (!b) return; e.preventDefault();
      st8.who = false; el.whoPop.classList.add('hidden');
      if (b.getAttribute('data-who') === 'realm') ui.page('realm');
    });
    if (el.sayForm) el.sayForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var t = el.sayIn.value, S = game.state; if (!S) return;
      var r = game.act(function (S2) { return A.realmSay(S2, t); });
      if (r && r.ok) {
        el.sayIn.value = '';
        var said = S.realm.feed[S.realm.feed.length - 1];
        feed.push({ cls: 'feed k-say', cat: 'G', text: said ? said.msg : S.name + ': ' + t, who: S.name, t: stamp() });
        if (st8.log !== 'general' && st8.log !== 'all' && st8.log !== 'story') ui.logTab('general'); else renderLog();
      }
    });
    ui.say = function (t) { if (el.sayIn) { el.sayIn.value = t; el.sayForm.dispatchEvent(new Event('submit', { cancelable: true })); } };

    // ---- actions ---------------------------------------------------------------------------------
    function count() { return st8.count || null; }
    function onClick(ev) {
      var b = ev.target.closest('[data-act],[data-item],[data-mat],[data-page]'); if (!b || b.disabled) return;
      if (b.hasAttribute('data-page') && !b.hasAttribute('data-act')) { ui.page(b.getAttribute('data-page')); return; }
      if (!b.hasAttribute('data-act')) { if (popAt && b === popAt.node) { closePop(); return; } openPop(b); return; }
      var a = b.getAttribute('data-act'), id = b.getAttribute('data-id');
      if (b.tagName === 'SELECT' || (b.tagName === 'INPUT' && b.type === 'checkbox')) return;
      // a piece with a reforging offer open is sold, salvaged or listed only after a second click: the offer goes with it
      if ((a === 'sell' || a === 'salvage' || a === 'mklistgear') && b.getAttribute('data-sure') !== '1') {
        var oi0 = game.state && findItem(game.state, +id);
        if (oi0 && oi0.offer) { b.setAttribute('data-sure', '1'); b.classList.add('danger'); b.textContent = 'Sure? Its new bonus is lost'; return; }
      }
      if (RX) {
        var rx = RX.click(a, b, ev);
        if (rx !== undefined) { if (rx.res && rx.res.ok === false) toast(whyText(rx.res.why === 'full' ? 'orders full' : rx.res.why)); ui.refresh(); return; }
      }
      var card = b.closest('.foe'), res = null;
      function hunt(q) {
        var z = card.getAttribute('data-zone'), kind = card.getAttribute('data-kind'), i = +card.getAttribute('data-i');
        if (kind === 'rare') return null;
        var t = kind === 'elite' ? { type: 'fight', zone: z, elite: 'only', count: q ? count() : null } : { type: 'fight', zone: z, foe: i, elite: 'never', count: q ? count() : null };
        return game.act(function (S) { return q ? A.queueTask(S, t) : A.setTask(S, t); });
      }
      switch (a) {
        case 'hunt': case 'hunt-go': res = hunt(false); break;
        case 'hunt-q': res = hunt(true); break;
        case 'roam-go': res = game.act(function (S) { return A.setTask(S, { type: 'fight', zone: b.getAttribute('data-zone'), elite: st8.roam }); }); break;
        case 'band': st8.band = +b.getAttribute('data-band'); st8.zone = null; st8.viewAt = Date.now(); break;
        case 'zone': st8.zone = b.getAttribute('data-zone'); st8.viewAt = Date.now(); break;
        case 'gather': res = game.act(function (S) { return A.setTask(S, { type: 'gather', node: id, count: count() }); }); break;
        case 'qgather': res = game.act(function (S) { return A.queueTask(S, { type: 'gather', node: id, count: count() }); }); break;
        case 'craft': res = game.act(function (S) { return A.setTask(S, { type: 'craft', recipe: id, count: count() }); }); break;
        case 'qcraft': res = game.act(function (S) { return A.queueTask(S, { type: 'craft', recipe: id, count: count() }); }); break;
        case 'cancel': res = game.act(function (S) { return A.cancelTask(S, +b.getAttribute('data-i')); }); break;
        case 'tier': st8.tier[b.getAttribute('data-trade')] = +b.getAttribute('data-t'); st8.viewAt = Date.now(); break;
        case 'eslot': st8.enchSlot = b.getAttribute('data-slot'); st8.viewAt = Date.now(); break;
        case 'count': st8.count = +b.getAttribute('data-n'); break;
        case 'btab': st8.bagTab = b.getAttribute('data-g'); break;
        case 'pet': res = game.act(function (S) { return A.setPet(S, b.getAttribute('data-fam')); }); if (res && res.ok) toast(D.PETS[b.getAttribute('data-fam')].name + ' comes to your side.'); break;
        case 'equip': res = game.act(function (S) { return A.equip(S, +id, b.getAttribute('data-slot') || undefined); }); closePop(); break;
        case 'unequip': res = game.act(function (S) { return A.unequip(S, b.getAttribute('data-slot')); }); closePop(); break;
        case 'sell': res = game.act(function (S) { return A.sellItem(S, +id); }); closePop(); break;
        case 'salvage': res = game.act(function (S) { return A.salvage(S, +id); }); closePop(); break;
        case 'headgear': res = game.act(function (S) { S.settings.headgear = !window.AFKBody.headOn(S.cls, S.settings.headgear); return { ok: true }; }); break;
        case 'mount': var mk = b.getAttribute('data-k'); game.act(function (S) { S.settings.mount = mk; return { ok: true }; }); toast(mk === 'none' ? 'Your mount stays at home.' : MT.name(mk) + ' rides out with you.'); if (mk !== 'none') ui.placeLeave(); break;   // (the banner goes back to the hero, to see it)
        case 'bulk': st8.bulk = null; var bk = b.getAttribute('data-k'); game.act(function (S) { st8.bulk = { kind: bk, ids: bulkItems(S).map(function (it) { return it.id; }) }; return { ok: true }; }); closePop(); break;
        case 'bulkNo': st8.bulk = null; break;
        case 'bulkYes': if (!st8.bulk) break; res = game.act(bulkDo); closePop(); if (res) toast(res.text); break;
        case 'equipBest': res = game.act(function (S) { return A.equipBest(S); }); break;
        case 'sellJunk': res = game.act(function (S) { var c = 0; S.items.filter(isJunk.bind(null, S)).forEach(function (i) { c += A.sellItem(S, i.id).coins || 0; }); return { ok: true, coins: c }; }); if (res) toast('Sold for ' + fmt(res.coins) + ' coins.'); break;
        case 'sellMat': res = game.act(function (S) { return A.sellMat(S, b.getAttribute('data-k')); }); if (popAt) refreshPop(); break;
        case 'sellMat1': res = game.act(function (S) { return A.sellMat(S, b.getAttribute('data-k'), 1); }); if (popAt) refreshPop(); break;
        case 'use':
          var uk = b.getAttribute('data-k');
          res = game.use ? game.use(uk) : game.act(function (S) { return A.useItem(S, uk); });
          if (res && res.ok) toast(D.ELIXIRS[uk] ? matName(uk) + ': ' + buffText(D.ELIXIRS[uk]) + ' for an hour.' : 'You ' + (D.FOODS[uk] ? 'eat ' : 'drink ') + matName(uk) + '.');
          if (popAt) refreshPop();
          break;
        case 'usemat': closePop(); if (b.getAttribute('data-p') === '_equipment') { st8.temper = st8.temper || 'weapon'; ui.invTab('equipment'); if (window.innerWidth <= 820) ui.mobile('bag'); } else ui.page(b.getAttribute('data-p')); break;
        case 'gopage': ev.preventDefault(); ui.page(b.getAttribute('data-p')); break;
        // quests
        case 'qband': st8.qband = +b.getAttribute('data-band'); break;
        case 'qpage': st8.qband = +b.getAttribute('data-band'); ui.page('quests'); break;
        case 'qshow': var qs = b.getAttribute('data-q'); st8.qshow[qs] = !st8.qshow[qs]; break;
        case 'qfocus': var qf = b.getAttribute('data-q'); res = game.act(function (S) { return A.setQuestFocus(S, S.quests.focus === qf || (S.bounty && S.bounty.focus === qf) ? null : qf); }); st8.trackHide = null; break;
        case 'bgo':
          var gb = A.bountyView(game.state).list.filter(function (x) { return x.id === b.getAttribute('data-q'); })[0];
          if (gb) { res = game.act(function (S) { return A.setTask(S, gb.task); }); if (res && res.ok) toast('Task: ' + taskName(gb.task) + '.'); }
          break;
        case 'bswap': var bq = b.getAttribute('data-q'); res = game.act(function (S) { return A.bountySwap(S, bq); }); if (res && res.ok) ui.events(res.events); break;
        case 'qhide': st8.trackHide = b.getAttribute('data-q'); break;
        case 'qgo':
          var gq = A.questView(game.state).active.filter(function (q) { return q.id === b.getAttribute('data-q'); })[0];
          var gt = gq && objTask(game.state, gq, gq.objectives[+b.getAttribute('data-o')]);
          if (gt && gt[2]) { res = game.act(function (S) { return A.setTask(S, gt[1]); }); if (res && res.ok) toast('Task: ' + taskName(gt[1]) + '.'); }
          break;
        case 'title': var tid = b.getAttribute('data-id') || null; res = game.act(function (S) { return A.setTitle(S, tid); }); break;
        // talents
        case 'tlearn':
          var tn = D.TALENT_NODES[id]; res = game.act(function (S) { return A.learnTalent(S, id); });
          if (res && res.ok) toast(tn.name + ' rank ' + res.rank + '.'); else if (res && res.why === 'locked') { res = null; toast('Needs ' + tn.need + ' points in its branch first.'); } else if (res && res.why === 'max') res = null;
          break;
        case 'tauto': res = game.act(function (S) { return A.talentAuto(S); }); if (res && res.ok) toast(res.n ? res.n + ' point' + (res.n > 1 ? 's' : '') + ' spent.' : 'Nothing to spend.'); break;
        case 'treset':
          if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.classList.add('danger'); b.innerHTML = 'Sure? Reset for ' + fmt(A.respecCost(game.state)); return; }
          res = game.act(function (S) { return A.resetTalents(S); }); if (res && res.ok) toast('Talents reset for ' + fmt(res.cost) + ' coins.'); break;
        // tempering
        case 'tsel': st8.temper = b.getAttribute('data-t'); sig.inv = ''; break;
        case 'temper':
          var tt = b.getAttribute('data-t'); res = game.act(function (S) { return A.temper(S, tt); });
          if (res && res.ok) toast((D.TOOLS[tt] ? D.TOOLS[tt].name : (SLOT_LONG[tt] || SLOT_NAME[tt]) + ' slot') + ' tempered to rank ' + res.rank + '.');
          break;
        // reforging, lessons
        case 'rfopen': flipPop(true); return;
        case 'rfback': flipPop(false); return;
        case 'rfgo': var ri = +b.getAttribute('data-i'); res = game.act(function (S) { return A.reforge(S, +id, ri); }); if (res && res.ok) ui.events(res.events); flipPop(true); break;
        case 'rfans':
          var rt = b.getAttribute('data-take') === '1'; res = game.act(function (S) { return A.reforgeAnswer(S, +id, rt); });
          if (res && res.ok) ui.events(res.events);
          flipPop(true); break;
        case 'lesson':
          var lt = b.getAttribute('data-t'); res = game.act(function (S) { return A.lesson(S, lt); });
          if (res && res.ok) { ui.events(res.events); toast('+' + fmt(res.xp) + ' ' + D.TRADES[lt].name + ' XP' + (res.levels ? ': now level ' + game.state.trades[lt].lvl : '') + '.'); }
          break;
        // house
        case 'build': var rid = id; res = game.act(function (S) { return A.buildRoom(S, rid); }); if (res && res.ok) ui.placeSpot('house', rid); if (res && res.ok) toast(D.ROOMS[rid].name + (res.level > 1 ? ' raised to level ' + res.level : ' built') + '.'); break;
        // loadouts
        case 'losave':
          var nm = (($('#loName') || {}).value || '').trim();
          res = game.act(function (S) { return A.saveLoadout(S, nm || null); }); if (res && res.ok) { st8.loMsg = 'Saved as <b>' + esc(game.state.loadouts[res.i].name) + '</b>.'; } break;
        case 'loover': var oi = +b.getAttribute('data-i'); res = game.act(function (S) { return A.saveLoadout(S, S.loadouts[oi].name, oi); }); if (res && res.ok) st8.loMsg = '<b>' + esc(game.state.loadouts[oi].name) + '</b> now holds what you wear.'; break;
        case 'loapply': var ai = +b.getAttribute('data-i'); res = game.act(function (S) { return A.applyLoadout(S, ai); }); st8.loMsg = loReport(res); if (res && res.ok) toast('Loadout: ' + res.name + (res.missing.length ? ' (' + res.missing.length + ' missing)' : '') + '.'); break;
        case 'lodel':
          if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = 'Sure?'; return; }
          var di = +b.getAttribute('data-i'); res = game.act(function (S) { return A.deleteLoadout(S, di); }); st8.loMsg = null; st8.rename = null; break;
        case 'loren':
          var ri = +b.getAttribute('data-i');
          if (st8.rename === ri) { commitRename(ri); st8.rename = null; } else st8.rename = ri;
          sig.inv = ''; break;
        default: return;
      }
      if (res && res.ok === false) toast(whyText(res.why));
      ui.refresh();
    }
    function commitRename(i) {
      var inp = el.invBody.querySelector('input[data-act="lorn"]'); if (!inp) return;
      var nm = inp.value.trim(); if (!nm) return;
      game.act(function (S) { if (S.loadouts[i]) S.loadouts[i].name = nm.slice(0, 40); return { ok: true }; });
    }
    function whyText(w) {
      return { level: 'Your level is too low.', materials: 'Not enough materials.', 'queue full': 'The queue is full (' + C.queueMax + ' tasks).', 'cannot use': 'Your hero cannot use that yet.', 'bag full': 'The bag is full.',
        'full health': 'You are at full health.', coins: 'Not enough coins.', full: 'Five loadouts at most: overwrite one.', points: 'No free talent points.', 'not open': 'That quest is not open.', 'not earned': 'Not earned yet.', nothing: 'Nothing to reset.', 'stronger active': 'A stronger elixir of that kind is working.', none: 'None left.', 'no companion': 'Only a Stalker has a companion beast.',
        'orders full': 'Ten market orders at most: cancel one first.', price: 'Set a price above nothing.', unknown: 'That is gone.', 'no item': 'That item is gone.', 'no campaign': 'No war effort right now.',
        'not wanted': 'This campaign does not want that.', owned: 'You own it already.', 'sold out': 'Sold out this week.', max: 'At the limit.', tokens: 'Not enough guild tokens.', warbonds: 'Not enough warbonds.', empty: 'Say something first.', offer: 'Choose between the old and the new bonus first.', 'no bonuses': 'This piece has no bonuses.', cap: 'No lessons at the trade cap.', lessons: 'No lessons left today.' }[w] || String(w);
    }
    function onChange(ev) {
      var b = ev.target, a = b.getAttribute('data-act');
      if (a === 'roam') { st8.roam = b.value; sig.page = ''; }
      if (a === 'auto') game.act(function (S) { S.settings.autoEquip = b.checked; return { ok: true }; });
      if (a === 'loauto') { var k = b.getAttribute('data-k'), v = b.value === '' ? null : +b.value; game.act(function (S) { return A.setAutoLoadout(S, k, v); }); }
    }
    [el.page, el.card, el.invBody, el.pop].concat(el.track ? [el.track] : []).forEach(function (n) { n.addEventListener('click', onClick); });
    el.invBody.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (t.getAttribute('data-act') === 'lorn') { commitRename(+t.getAttribute('data-i')); st8.rename = null; sig.inv = ''; }
      else if (t.id === 'loName') { var sb = el.invBody.querySelector('[data-act="losave"]'); if (sb && !sb.disabled) sb.click(); }
    });
    [el.page, el.invBody].forEach(function (n) { n.addEventListener('change', onChange); });
    el.page.addEventListener('input', function (ev) { if (RX && RX.input(ev)) sig.page = ''; });
    el.page.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.getAttribute && ev.target.getAttribute('data-in')) ev.preventDefault(); });
    el.page.addEventListener('scroll', function () { if (popAt) closePop(); });
    el.invBody.addEventListener('scroll', function () { if (popAt && popAt.node) placePop(popAt.node); });

    // phone tab bar
    ui.mobile = function (n) {
      st8.mobile = n; document.body.classList.remove('m-tasks', 'm-bag', 'm-log'); document.body.classList.add('m-' + n);
      var bs = el.mTabs.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-m') === n);
      closePop();
    };
    el.mTabs.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) ui.mobile(b.getAttribute('data-m')); });

    // toasts stack in the bottom-right corner (over the bag, clear of the page and the log), three at most;
    // a quest toast (html) stays a little longer
    var toastBox = document.createElement('div'); toastBox.className = 'toasts'; document.body.appendChild(toastBox);
    function toast(msg, cls, html, own) {
      // (over the new-game screen only that screen's own words: the hero there has not begun, and one put away has no news)
      if (!own && !el.ng.classList.contains('hidden')) return;
      var t = document.createElement('div'); t.className = 'toast' + (cls ? ' ' + cls : '');
      if (html) t.innerHTML = msg; else t.textContent = msg;
      toastBox.appendChild(t);
      while (toastBox.children.length > 3) toastBox.removeChild(toastBox.firstChild);
      var life = cls ? 3400 : 1800;
      setTimeout(function () { t.classList.add('out'); }, life); setTimeout(function () { t.remove(); }, life + 600);
    }
    ui.toast = toast;

    // ---- modals --------------------------------------------------------------------------
    function modal(html, cls) {
      closePop();
      el.modal.innerHTML = '<div class="box ' + (cls || '') + '">' + html + '</div>';
      el.modal.classList.remove('hidden');
    }
    ui.closeModal = function () { el.modal.classList.add('hidden'); el.modal.innerHTML = ''; };
    el.modal.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]');
      if (e.target === el.modal) { ui.closeModal(); return; }
      if (!b) return;
      var m = b.getAttribute('data-m');
      if (m === 'close') ui.closeModal();
      else if (m === 'export') { var ta = $('#saveText'); ta.value = game.exportSave(); ta.select(); try { navigator.clipboard.writeText(ta.value).catch(function () {}); toast('Save copied.'); } catch (er) { /* ignore */ } }
      else if (m === 'download') { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([game.exportSave()], { type: 'text/plain' })); a.download = 'depthcrawl-afk-save.txt'; document.body.appendChild(a); a.click(); a.remove(); }
      else if (m === 'import') { var err = game.importSave($('#saveText').value); if (err) toast('Could not load: ' + err); else { ui.closeModal(); toast('Save loaded.'); } }
      else if (m === 'reset1') { b.style.display = 'none'; $('#reset2').style.display = ''; }
      else if (m === 'reset2') { ui.closeModal(); game.reset(); }
      else if (m === 'newchar') { var er2 = game.createNew(); if (er2) toast(er2 === 'full' ? 'Eight heroes at most: delete one first.' : 'Could not put this hero away: ' + er2); else ui.closeModal(); }
      else if (m === 'charplay') { var er3 = game.switchTo(b.getAttribute('data-id')); if (er3) toast('Could not take up that hero: ' + er3); }
      else if (m === 'chardel1') { b.style.display = 'none'; var c2 = b.parentNode.querySelector('[data-m="chardel2"]'); if (c2) c2.style.display = ''; }
      else if (m === 'chardel2') { game.deleteChar(b.getAttribute('data-id')); if (game.state) ui.showMenu(); }
    });
    el.modal.addEventListener('change', function (e) {
      if (e.target.id === 'optAuto') game.act(function (S) { S.settings.autoEquip = e.target.checked; return { ok: true }; });
      if (e.target.id === 'optPost' && window.AFKPost) AFKPost.set({ on: e.target.checked });
      if (e.target.id === 'optGuide') game.act(function (S) { return A.guideHide(S, !e.target.checked); });
    });
    function fmtAway(ms) { var m = Math.floor(ms / 60000); return m < 60 ? Math.max(1, m) + ' min' : m < 2880 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' days'; }
    // ---- sound (sound.js): the speaker in the top bar, the Menu's sliders
    var SN = window.AFKSound || null, VOL = [['master', 'Overall'], ['fx', 'Effects'], ['amb', 'Surroundings'], ['music', 'Music']];
    function soundRows() {
      if (!SN) return ''; var s = SN.get();
      return '<h3>Sound</h3><div class="row"><label class="tog"><input type="checkbox" id="sndMute"' + (s.on ? '' : ' checked') + '> Mute</label></div>' +
        VOL.map(function (v) { var n = Math.round(s[v[0]] * 100); return '<label class="vol' + (s.on ? '' : ' off') + '"><span>' + v[1] + '</span><input type="range" min="0" max="100" value="' + n + '" data-vol="' + v[0] + '"><b>' + n + '%</b></label>'; }).join('');
    }
    function sndBtn() {
      var b = $('#sndBtn'); if (!b) return; if (!SN) { b.style.display = 'none'; return; }
      var on = SN.get().on; b.classList.toggle('off', !on); b.title = on ? 'Sound on (click to mute)' : 'Sound off (click to hear)'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.2h2.6L8 3.2v9.6L4.6 9.8H2z" fill="currentColor"/>' +
        (on ? '<path d="M10.3 5.8a3.2 3.2 0 0 1 0 4.4M12.3 4a6 6 0 0 1 0 8"/>' : '<path d="M10.6 6.2l3.6 3.6M14.2 6.2l-3.6 3.6"/>') + '</svg>';
      var m = $('#sndMute'); if (m) { m.checked = !on; el.modal.querySelectorAll('.vol').forEach(function (r) { r.classList.toggle('off', !on); }); }
    }
    el.modal.addEventListener('input', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-vol'); if (!k || !SN) return;
      var o = {}; o[k] = e.target.value / 100; SN.set(o); e.target.parentNode.querySelector('b').textContent = e.target.value + '%';
    });
    el.modal.addEventListener('change', function (e) {
      if (e.target.id === 'sndMute' && SN) { SN.set({ on: !e.target.checked }); sndBtn(); }
      else if (e.target.getAttribute('data-vol') === 'fx' || e.target.getAttribute('data-vol') === 'master') { if (SN) SN.play('coins'); }   // (a sample at the new level)
    });
    if ($('#sndBtn')) { sndBtn(); $('#sndBtn').addEventListener('click', function () { SN.set({ on: !SN.get().on }); sndBtn(); }); }
    // a main button or a page row: the lightest tick of wood
    document.addEventListener('click', function (e) { if (SN && e.target.closest && e.target.closest('button:not(#sndBtn), .btn, [data-page], [data-nav]')) SN.play('tick'); });
    ui.showMenu = function () {
      var S = game.state;
      var chars = game.characters ? game.characters() : [];
      var charRows = chars.map(function (c) {
        var K = D.CLASSES[c.cls];
        return '<div class="charrow' + (c.cur ? ' cur' : '') + '">' + ico(iconUrl('people_' + c.people), K ? K.name.slice(0, 2) : '?', 'lg navi') +
          '<div class="cn"><b>' + esc(c.name || 'Hero') + '</b><small>Level ' + (c.lvl || 1) + ' ' + esc(K ? K.name : '') + (c.cur ? '' : c.seen ? ' \u00b7 away ' + fmtAway(Date.now() - c.seen) : '') + '</small></div>' +
          (c.cur ? '<span class="tag good">Playing</span>' : '<button class="btn sm" data-m="charplay" data-id="' + esc(c.id) + '">Play</button>' +
            '<button class="btn sm ghost" data-m="chardel1">Delete</button><button class="btn sm danger" data-m="chardel2" data-id="' + esc(c.id) + '" style="display:none">Delete for good</button>') + '</div>';
      }).join('');
      var full = chars.length >= (game.maxCharacters || 8);
      modal('<h2>Menu</h2>' +
        '<h3>Characters <small>' + chars.length + ' of ' + (game.maxCharacters || 8) + '</small></h3>' +
        '<p class="hint">Each hero keeps their own save, realm and time away: one you are not playing carries on with their last task, as when the game is closed.</p>' +
        '<div class="chars">' + charRows + '</div>' +
        '<div class="row"><button class="btn" data-m="newchar"' + (full ? ' disabled title="Eight heroes at most"' : '') + '>Create new character</button></div>' +
        '<div class="row"><label class="tog"><input type="checkbox" id="optAuto"' + (S && S.settings.autoEquip ? ' checked' : '') + '> Auto-wear better drops</label></div>' +
        '<div class="row"><label class="tog"><input type="checkbox" id="optGuide"' + (S && !(S.guide && S.guide.hidden) ? ' checked' : '') + '> Show the First steps guide</label></div>' +
        (window.AFKPost ? '<div class="row"><label class="tog"><input type="checkbox" id="optPost"' + (AFKPost.get().on ? ' checked' : '') + '> Glow and soft shadows <small>(off: faster on a slow phone)</small></label></div>' : '') +
        soundRows() +
        '<h3>Save</h3><p class="hint">The game saves itself in this browser every few seconds. Copy the text to keep it elsewhere, or paste a save to load it.</p>' +
        '<textarea id="saveText" spellcheck="false" placeholder="Save text"></textarea>' +
        '<div class="row"><button class="btn" data-m="export">Export</button><button class="btn ghost" data-m="download">Download</button><button class="btn ghost" data-m="import">Import</button></div>' +
        '<h3>Delete this hero</h3><div class="row"><button class="btn danger" data-m="reset1">Delete ' + esc(S ? S.name : 'hero') + '</button>' +
        '<button class="btn danger" id="reset2" data-m="reset2" style="display:none">Yes, delete ' + esc(S ? S.name : 'my hero') + ' for good</button></div>' +
        '<div class="row end"><button class="btn ghost" data-m="close">Close</button></div>', 'menu');
    };
    ui.showSave = function () {
      if (game.save) game.save();
      modal('<h2>Saved</h2><p class="hint">Your hero is saved in this browser. To keep a copy elsewhere, copy or download the save text.</p>' +
        '<textarea id="saveText" spellcheck="false" readonly></textarea>' +
        '<div class="row"><button class="btn" data-m="export">Copy</button><button class="btn ghost" data-m="download">Download</button><span class="sp"></span><button class="btn ghost" data-m="close">Close</button></div>', 'menu');
      var ta = $('#saveText'); ta.value = game.exportSave();
    };
    ui.showOffline = function (s, secs) {
      var lines = [];
      var add = function (k, v) { lines.push(kv(k, v)); };
      if (s.kills) add('Foes slain', fmt(s.kills) + (s.elites ? ' <small>(' + s.elites + ' elite' + (s.elites > 1 ? 's' : '') + ')</small>' : '') + (s.rares ? ' <small class="rarec">(' + s.rares + ' rare)</small>' : ''));
      if (s.defeats) add('Defeats', fmt(s.defeats));
      if (s.xp) add('Experience', '+' + fmt(s.xp) + ' XP');
      if (s.lvlTo > s.lvlFrom) add('Level', s.lvlFrom + ' &rarr; ' + s.lvlTo);
      if (s.coins) add('Coins', '+' + fmt(s.coins));
      var list = function (o, k) { var a = []; for (var x in o) if (o[x]) a.push(fmt(o[x]) + ' ' + esc(D.RECIPES[x] && !D.MATS[x] ? D.RECIPES[x].name : matName(x))); if (a.length) add(k, a.join(', ')); };
      list(s.goods, 'Goods'); list(s.gathered, 'Gathered'); list(s.crafted, 'Made'); list(s.used, 'Used up'); list(s.food, 'Food eaten'); list(s.potions || {}, 'Potions drunk');
      if (s.foodOut) add('Food', 'ran out; your hero fought on without');
      var tl = []; for (var t in s.tradeLevels) tl.push(D.TRADES[t].name + ' +' + s.tradeLevels[t]); if (tl.length) add('Trade levels', tl.join(', '));
      if (s.collected && s.collected.length) add('Collected', s.collected.map(function (c) { return esc(c.name); }).join(', '));
      if (s.guide && s.guide.length) add('First steps', s.guide.map(function (g) { return esc(g.title); }).join(', '));
      if (s.quests && s.quests.length) add('Quests done', s.quests.map(function (q) { return esc(q.title) + ' <small>(' + esc(zoneName(q.zone)) + ')</small>'; }).join(', '));
      if (s.bounties && s.bounties.done) add('Bounties', s.bounties.done + ' done, ' + fmt(s.bounties.tokens) + ' guild tokens' + (s.bounties.chests ? ', ' + s.bounties.chests + ' chest' + (s.bounties.chests > 1 ? 's' : '') : '') + (s.bounties.wyrd ? ' <small>(' + s.bounties.wyrd + ' Wyrdstone Shard' + (s.bounties.wyrd > 1 ? 's' : '') + ')</small>' : ''));
      if (s.questlines && s.questlines.length) add('Questlines', s.questlines.map(function (q) { return esc(q.name) + ' <small>title: ' + esc(q.titleName) + '</small>'; }).join(', '));
      var items = s.items.map(function (it) { return '<div class="it r' + it.rar + '">' + esc(RARITY[it.rar] + ' ' + it.name) + (it.to === 'worn' ? ' <small>(worn)</small>' : it.to === 'sold' ? ' <small>(sold)</small>' : '') + '</div>'; });
      var ended = s.ended.map(function (e) { return '<div>' + esc(taskName(e)) + ': ' + esc(REASON[e.reason] || e.reason) + '</div>'; });
      var capH = Math.round((s.cap || C.offlineCap) / 3600), baseH = (s.early ? C.offlineEarly : C.offlineCap) / 3600;
      var realm = s.realm ? realmBlock(s.realm, game.state) : '';
      modal('<h2>While you were away</h2><p class="away">' + fmtTime(secs) + ' away' + (s.capped ? ' <span class="tag warn">counted up to ' + fmtTime(s.seconds) + '</span>' : '') + ' <small>(time away counts up to ' + capH + ' h' + (s.early ? ' below hero level ' + C.offlineFull + ', ' + (capH - baseH + C.offlineCap / 3600) + ' h from then on' : '') + (capH > baseH ? ', with the Shrine and charms' : '') + ')</small></p>' +
        (lines.length ? '<div class="card">' + lines.join('') + '</div>' : '<p class="hint">Your hero had nothing to do. Give them a task before you go.</p>') +
        (items.length ? '<h3>Items found (' + items.length + ')</h3><div class="card items">' + items.slice(0, 12).join('') + (items.length > 12 ? '<div class="hint">and ' + (items.length - 12) + ' more</div>' : '') + '</div>' : '') +
        (ended.length ? '<h3>Tasks</h3><div class="card">' + ended.join('') + '</div>' : '') + realm +
        (s.idle > 60 ? '<p class="hint">Idle for ' + fmtTime(s.idle) + ' with no task left.</p>' : '') +
        '<div class="row end"><button class="btn" data-m="close">Carry on</button></div>', 'offline');
    };

    // the offline summary's realm block: what the realm did while you were away (it runs for the whole absence)
    function realmBlock(R, S) {
      var rl = [], add = function (k, v) { rl.push(kv(k, v)); };
      var names = function (o) { var a = []; for (var k in o) if (o[k]) a.push(fmt(o[k]) + ' ' + esc(matName(k))); return a; };
      R.war.forEach(function (w) { add('War effort', esc(w.name) + ' ' + (w.won ? '<span class="tag good">won</span>' : '<span class="tag bad">lost</span>') + (w.tier ? ' <small>your tier ' + w.tier + '</small>' : '') + (w.mount ? ' <small>mount earned!</small>' : '')); });
      if (R.warStarted.length) add('War effort begun', R.warStarted.map(esc).join(', '));
      var sold = names(R.marketSold);
      if (sold.length || R.gearSold) add('Market sales', sold.concat(R.gearSold ? [R.gearSold + ' gear'] : []).join(', ') + ' <small>(+' + fmt(R.marketCoins + R.gearCoins) + ' coins)</small>');
      var got = names(R.bought); if (got.length) add('Your buy orders got', got.join(', '));
      if (R.expired) add('Came back unsold', fmt(R.expired) + ' listing' + (R.expired > 1 ? 's' : ''));
      if (R.ordersNew || R.ordersExpired) add('Guild orders', R.ordersNew + ' new' + (R.ordersExpired ? ', ' + R.ordersExpired + ' ran out' : ''));
      var mine = R.firsts.filter(function (f) { return f.you; }), theirs = R.firsts.filter(function (f) { return !f.you; });
      if (mine.length) add('Your realm firsts', mine.map(function (f) { return '<b class="ttl">' + esc(f.name) + '</b>'; }).join(', '));
      if (theirs.length) add('Titles claimed by rivals', theirs.map(function (f) { return esc(f.name) + ' <small>by</small> <b class="rname">' + esc(f.who) + '</b>'; }).join(', '));
      if (R.achievements.length) { var pts = 0; R.achievements.forEach(function (a) { pts += a.pts; }); add('Achievements', R.achievements.slice(0, 4).map(function (a) { return esc(a.name); }).join(', ') + (R.achievements.length > 4 ? ' and ' + (R.achievements.length - 4) + ' more' : '') + ' <small>(+' + pts + ' points)</small>'); }
      if (R.daily.length) add('Daily tasks done', R.daily.length + (R.dailyAll ? ' <small>(all three: streak kept)</small>' : ''));
      if (R.standing != null) add('Guild standing', esc(D.STANDING[R.standing].name));
      var ms = S && S.realm ? S.realm.feed.filter(function (f) { return f.kind === 'milestone' && f.t >= S.realm.t - R.seconds - 1; }) : [];
      if (R.milestones) add('Rival milestones', fmt(R.milestones));
      var lines = ms.slice(-6).reverse().map(function (f) { return '<div class="ln feed k-milestone">' + feedHtml(f.msg, f.who, f.kind) + '</div>'; }).join('');
      if (!rl.length && !lines) return '';
      return '<h3>The realm <small>moved on for ' + fmtTime(R.seconds) + ' · ' + fmt(R.feed) + ' lines in the feed</small></h3><div class="card realmsum">' + rl.join('') + (lines ? '<div class="rml">' + lines + '</div>' : '') + '</div>';
    }

    // ---- new game ---------------------------------------------------------------------------
    // one step: pick one of the eight heroes (four a faction), name them, begin
    var pick = 'warden', clsPics = {}, clsBody = {};
    function perkList(K, c) { return '<ul' + (c ? ' class="' + c + '"' : '') + '>' + K.perks.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>'; }
    function ngRows(fid) {
      return D.FACTIONS[fid].classes.map(function (c) {
        var K = D.CLASSES[c], on = pick === c, pic = clsPics[c];
        // (the perks in the picked row show on a phone only: a wide screen has them beside the portrait)
        return '<button class="opt cl' + (on ? ' on' : '') + '" data-cls="' + c + '"><span class="cpic" data-cp="' + c + '"' + (clsBody[c] ? ' data-body="' + clsBody[c] + '"' : '') + '>' + (pic ? '<img src="' + pic + '" alt="">' : baseIcon(K.weapon, 1, 'lg')) + '</span>' +
          '<div><b>' + esc(K.name) + '</b><i>' + esc(K.role) + '</i><span>' + esc(K.line) + '</span>' + (on ? perkList(K, 'inperks') : '') + '</div></button>';
      }).join('');
    }
    ui.showNewGame = function () {
      var h = '<div class="ng"><div class="nghead"><div><h1>Depthcrawl <span>AFK</span></h1><p class="tagline">Choose a hero. Give them work. Come back to the spoils.</p></div>' +
        (game.canCancelNew && game.canCancelNew() ? '<button class="btn ghost" id="ngBack">Back to my heroes</button>' : '') + '</div>' +
        '<div class="ngrow"><div class="ngpre"><div class="pv" id="ngPortrait"></div>' +
        '<div class="nggo"><input id="ngName" maxlength="18" placeholder="Name your hero" value="' + esc(randomName()) + '"><button class="btn big" id="ngStart">Begin</button></div>' +
        '<div class="ngsum" id="ngSum"></div></div><div class="ngfacs" id="ngClass">' +
        D.FACTION_IDS.map(function (fid) { var F = D.FACTIONS[fid]; return '<div class="fac f-' + fid + '"><div class="fh"><b>' + esc(F.name) + '</b><span>' + esc(F.line) + '</span></div><div class="opts" data-fac="' + fid + '"></div></div>'; }).join('') +
        '</div></div></div>';
      el.ng.innerHTML = h; el.ng.classList.remove('hidden');
      toastBox.innerHTML = '';   // (the last hero's toasts go with it)
      ngRefresh(); preview();
    };
    ui.hideNewGame = function () { el.ng.classList.add('hidden'); el.ng.innerHTML = ''; };
    function ngRefresh() {
      var s = $('#ngSum'); if (!s) return;
      D.FACTION_IDS.forEach(function (fid) { el.ng.querySelector('.opts[data-fac="' + fid + '"]').innerHTML = ngRows(fid); });
      var K = D.CLASSES[pick], F = D.FACTIONS[D.PEOPLES[K.people].faction];
      s.innerHTML = '<b>' + esc(K.name) + '</b><div class="fx2 f-' + F.id + '">' + esc(F.name) + '</div>' + perkList(K);
    }
    var picQ = [], picBusy = false;
    function classPics() {
      // the rows' pictures, one at a time after the big preview
      picQ = D.CLASS_IDS.filter(function (c) { return !clsPics[c]; });
      if (!picBusy) nextPic();
    }
    function nextPic() {
      var c = picQ.shift(); if (!c) { picBusy = false; return; }
      picBusy = true;
      game.portrait({ cls: c }, [260, 325]).then(function (cv) {
        if (cv) { try { clsPics[c] = cv.toDataURL(); if (cv.afkBody) clsBody[c] = cv.afkBody; } catch (e) { /* ignore */ } }
        var slot = el.ng.querySelector('.cpic[data-cp="' + c + '"]');
        if (slot && clsPics[c]) { slot.innerHTML = '<img src="' + clsPics[c] + '" alt="">'; if (clsBody[c]) slot.setAttribute('data-body', clsBody[c]); }
        nextPic();
      }, function () { nextPic(); });
    }
    function preview() {
      var box = $('#ngPortrait'); if (!box) return;
      var key = pick; box.setAttribute('data-k', key); box.classList.add('loading');
      game.portrait({ cls: key }, [560, 690]).then(function (c) {
        if (!c || box.getAttribute('data-k') !== key) return;
        box.innerHTML = ''; var im = document.createElement('img'); im.src = c.toDataURL(); box.appendChild(im); box.classList.remove('loading');
        if (c.afkBody) box.setAttribute('data-body', c.afkBody); else box.removeAttribute('data-body');
        if (c.afkFace) box.setAttribute('data-face', c.afkFace.cover); else box.removeAttribute('data-face');   // (the share of the face behind held gear)
        classPics();
      });
    }
    el.ng.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.hasAttribute('data-cls')) pick = b.getAttribute('data-cls');
      else if (b.id === 'ngBack') { var e4 = game.cancelNew(); if (e4) toast('Could not go back: ' + e4, '', false, true); return; }
      else if (b.id === 'ngStart') { var nm = ($('#ngName').value || '').trim() || 'Hero'; game.start({ name: nm, cls: pick }); return; }
      else return;
      ngRefresh(); preview();
    });
    ui.ngPick = function () { return { cls: pick }; };
    function randomName() { var a = ['Aldric', 'Brenna', 'Corwin', 'Dara', 'Edda', 'Fenn', 'Garrick', 'Hild', 'Ivo', 'Jessa', 'Kael', 'Liss', 'Maren', 'Orrin', 'Rowan', 'Sabine', 'Torvald', 'Wren']; return a[Math.floor(Math.random() * a.length)]; }

    $('#menuBtn').addEventListener('click', function () { ui.showMenu(); });
    $('#saveBtn').addEventListener('click', function () { ui.showSave(); });
    renderInvTabs(); renderLogTabs();
    ui.st = st8;
    return ui;
  }

  window.AFKUI = { create: create, fmt: fmt, fmtTime: fmtTime, taskName: taskName, chance: chance };
})();
