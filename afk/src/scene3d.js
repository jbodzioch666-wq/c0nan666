/* ==========================================================================
 * DEPTHCRAWL AFK - scene3d.js  (the 3D fight view; THREE and DC3D only, no game rules)
 * ==========================================================================
 * One classic script, one global: AFKScene. It owns a WebGL canvas inside a container and draws the hero, the foe and the
 * hero's companion (DC3D figures from m3d.js) in the zone's place (DCScenery3D, scenery3d.js), with the skill effects of
 * fx3d.js (DCFx3D), the particle bursts of DC3D.bursts and DOM text over the canvas (damage numbers, callouts, banners).
 * main.js hands it the rules' events and a little of view(); it never reads the rules itself.
 *
 *   AFKScene.available()               -> true when THREE, DC3D and WebGL are there
 *   AFKScene.create({container, text}) -> scene | null
 *       text(e) -> string | null       labels for gather / craft / loot / drink / buff / collect events (main.js names them)
 *   scene
 *     .setHero({cls, people, gear})    the hero's look: class, people, worn items ({slot: {tier, rar, base, fam}}); rebuilt when it changes
 *     .setCompanion({kind, fam}|null)  the Stalker's beast (wolf | hawk | panther | bear) or the Hexbinder's Bound Spirit, by the hero in fights
 *     .setContext(ctx)                 {mode:'fight', zone} | {mode:'work', trade, tier}: the place, its light, the station
 *                                      | {mode:'place', id, focus}: a place of places3d.js (the house, the realm's), its state by .placeData
 *     .placeData(data)                 the shown place's state (ui.placeData: plain JSON)
 *     .sync(v)                         every frame: {phase, foe} from view(): spawns or drops the foe figure to match
 *     .events(list)                    the rules' events of this frame, in order
 *     .frame(dt)                       advance (game seconds: main scales dt by its time scale) and draw
 *     .info()                          figures, region, counts of events handled, renderer numbers, fps of the last second
 *     .dispose()
 *
 * The stage (world units = Depthcrawl tiles): the hero's feet at (0, 0, 0.25) facing +x (turned FACE toward the camera, a
 * three-quarter view), the foe at (foeX, 0, 0) facing -x, foeX from its size (1.15 - 2.8), the companion behind the hero at
 * (-0.35, 0, -0.45). The camera looks from +z, 11 degrees down, drifting slowly side to side, at the distance that keeps all the
 * figures inside the view's safe area (clear of the bars).
 * Places: each of the 18 zones has one (ZONE_REGION: a region of scenery3d.js, or an afk_<zone> variant of one in the zone's
 * own tint, air and weather) with its own light (ZONE_LIGHT); each trade has its work place (WORK_REGION) and station.
 * ========================================================================== */
(function () {
  'use strict';

  // the zones' places: the first four and one zone of each other region use the region itself; zones that share a region use
  // scenery3d's afk_<zone> variant of it
  var OCTO_ZONE = { saltmarrow: 1, brinewrack: 1, drownchapel: 1, abyss: 1 }, OCTO_NAME = { 'giant octopus': 1, 'the kraken': 1, 'tentacled horror': 1, 'the drowned god\'s herald': 1 };   // (octopus3d.js)
  var ZONE_REGION = {
    bramblewood: 'beast', delvings: 'dungeon', fen: 'swamp', barrows: 'undead',
    saltmarrow: 'afk_saltmarrow', rustgut: 'construct', ashdune: 'afk_ashdune', crownkeep: 'human',
    rimefang: 'tundra', drownchapel: 'sea', thornwild: 'afk_thornwild', necropolis: 'afk_necropolis',
    wyrmspine: 'afk_wyrmspine', undervault: 'afk_undervault', brinewrack: 'afk_brinewrack', cinderthrone: 'afk_cinderthrone',
    frostcrown: 'afk_frostcrown', abyss: 'cultist'
  };
  // foes that swim where the fighting ground is dry land: the sea comes up over it while one is there (coast3d.js `flood`), by zone and kit (scene units, at sizeK 1).
  // sink: how much lower than DC3D has it in the air it swims, so that its back is out of the water; len, wid: half of what shows at the surface; dead: how high it floats; near: how much closer it comes than others of its size (its snout lies under water, out of a blade's way)
  var SHALLOWS = (function () {
    var shark = { sink: 0.26, len: 0.30, wid: 0.055, dead: 0, near: 0.10 }, big = { sink: 0.52, len: 0.52, wid: 0.10, dead: -0.06, near: 0.22 }, plesio = { sink: -0.02, len: 0.34, wid: 0.13, dead: -0.05 };
    return { saltmarrow: { shark: shark }, brinewrack: { shark: big, plesio: plesio } };
  })();
  // how thick each zone's weather is (scenery3d setHazard)
  var ZONE_HAZARD = {
    bramblewood: 0.7, delvings: 0, fen: 0.75, barrows: 0.9, saltmarrow: 0.3, rustgut: 0.6, ashdune: 0.9, crownkeep: 0.7,
    rimefang: 0.9, drownchapel: 0.8, thornwild: 1.1, necropolis: 0.5, wyrmspine: 0.55, undervault: 0.45, brinewrack: 1,
    cinderthrone: 0, frostcrown: 1.5, abyss: 1.4
  };
  var WORK_REGION = {
    mining: 'afkMine', woodcutting: 'afkGrove', herbalism: 'afkHerbs', fishing: 'swamp', skinning: 'afkHunt',
    smithing: 'afkSmithy', woodworking: 'afkWoodshop', leatherworking: 'afkTannery', tailoring: 'afkLoom', alchemy: 'afkStill',
    cooking: 'afkKitchen', enchanting: 'afkShrine', jewelcrafting: 'afkJeweller'
  };
  var WORK_HAZARD = { smithing: 1, skinning: 1, fishing: 0.5, cooking: 0.4 };
  // each place's light: hemi [sky, ground, intensity], key [colour, intensity], rim [colour, intensity], torch intensity
  var LIGHT = {
    beast:     { hemi: [0xd6ead0, 0x1e2a16, 0.72], key: [0xfff0c8, 1.3],  rim: [0xa8d8a0, 0.85], torch: 0.25 },
    dungeon:   { hemi: [0xd8dcea, 0x2a2018, 0.58], key: [0xffd6a0, 1.25], rim: [0x9fb4ff, 0.9],  torch: 1.4 },
    swamp:     { hemi: [0xcadcb8, 0x1a2214, 0.66], key: [0xeef2c0, 1.15], rim: [0x88c8a0, 0.95], torch: 0.2 },
    undead:    { hemi: [0xccccE4, 0x181020, 0.58], key: [0xccd4ff, 1.1],  rim: [0xb48cff, 1.1],  torch: 0.45 },
    construct: { hemi: [0xe4d6c6, 0x302010, 0.66], key: [0xffcc98, 1.3],  rim: [0xffa060, 0.85], torch: 1.1 },
    desert:    { hemi: [0xf2e0c4, 0x3a2614, 0.7],  key: [0xffe0b0, 1.35], rim: [0xffb070, 0.8],  torch: 0.6 },
    tundra:    { hemi: [0xd8e6ff, 0x1a2230, 0.7],  key: [0xe8f0ff, 1.2],  rim: [0x9cc4ff, 1.0],  torch: 0.2 },
    sea:       { hemi: [0xc8e4e4, 0x10201e, 0.64], key: [0xd8f4f0, 1.15], rim: [0x70d0c8, 1.0],  torch: 0.5 },
    human:     { hemi: [0xdcdcea, 0x24202a, 0.66], key: [0xffe8c8, 1.25], rim: [0xa0b0e8, 0.85], torch: 0.8 },
    cultist:   { hemi: [0xd0c4e4, 0x140c1c, 0.56], key: [0xe8d0ff, 1.1],  rim: [0xa070ff, 1.15], torch: 0.7 }
  };
  // the zone variants: their own light
  LIGHT.afk_saltmarrow = { hemi: [0xd2dde6, 0x3a3834, 0.62], key: [0xfff0dc, 1.3], rim: [0xc0d4e2, 1.05], torch: 0.05, sun: 0.95 };
  LIGHT.afk_thornwild = { hemi: [0xb8d8b0, 0x0c140a, 0.6], key: [0xe8f4c0, 1.15], rim: [0x70c070, 1.1], torch: 0.15 };
  LIGHT.afk_necropolis = { hemi: [0xd8c8b0, 0x1a1008, 0.5], key: [0xffc888, 1.3], rim: [0xd8a060, 0.9], torch: 1.4 };
  LIGHT.afk_wyrmspine = { hemi: [0xcfe0f4, 0x4a4034, 0.52], key: [0xfff0d8, 1.4], rim: [0xd6e6f6, 1.35], torch: 0.05, sun: 1.45 };
  LIGHT.afk_undervault = { hemi: [0xc8d4ea, 0x10141c, 0.6], key: [0xd0e0ff, 1.2], rim: [0x70a0ff, 1.0], torch: 0.9 };
  LIGHT.afk_ashdune = { hemi: [0xe0dcd4, 0x5a4a36, 0.6], key: [0xfff0da, 1.05], rim: [0xffd8a0, 1.5], torch: 0.05, sun: 1.7, from: [-0.72, 0.42, -0.62] };   // (from: a low sun, dune3d.js SUN)
  LIGHT.afk_brinewrack = { hemi: [0xc2d2de, 0x2c3238, 0.62], key: [0xe8f0f6, 1.3], rim: [0xa4c6de, 1.2], torch: 0.05, sun: 0.7 };
  LIGHT.afk_cinderthrone = { hemi: [0xeac0a0, 0x300a04, 0.6], key: [0xffa060, 1.35], rim: [0xff5020, 1.2], torch: 1.8 };
  LIGHT.afk_frostcrown = { hemi: [0xeef4ff, 0x30384a, 0.85], key: [0xf4f8ff, 1.3], rim: [0xb8d8ff, 1.1], torch: 0.1 };
  LIGHT.afkSmithy = { hemi: [0xb0acc0, 0x4a3020, 0.4], key: [0xffd8ac, 0.62], rim: [0xff9a58, 1.1], torch: 0.3, sun: 0.12 };   // (the forge does the rest: smithy3d.js)
  LIGHT.afkWoodshop = { hemi: [0xdcd2c4, 0x5a4028, 0.42], key: [0xffe2b8, 0.62], rim: [0xffcf90, 1.05], torch: 0.12, sun: 0.4 };   // (workshops3d.js: evening sun through the window)
  LIGHT.afkTannery = { hemi: [0xb0b0a4, 0x3a2a1a, 0.38], key: [0xffdcb0, 0.62], rim: [0xffa868, 1.0], torch: 0.25, sun: 0.14 };   // (workshops3d.js: a lamp, coals, a small window)
  LIGHT.afkGrove = LIGHT.beast; LIGHT.afkHerbs = LIGHT.beast;
  LIGHT.afkHunt = LIGHT.beast;
  LIGHT.afkKitchen = { hemi: [0xe4d4bc, 0x5a3c24, 0.44], key: [0xffe0b4, 0.66], rim: [0xffb070, 1.05], torch: 0.2, sun: 0.26 };   // (cookery3d.js: a hearth, the range's coals, a garden window)
  LIGHT.afkStill = { hemi: [0xa4b4d8, 0x2a2430, 0.4], key: [0xffdcb4, 0.62], rim: [0x9cbcff, 1.15], torch: 0.16, sun: 0.1 };   // (cookery3d.js: moonlight, a lamp, the furnace)
  LIGHT.afkShrine = { hemi: [0xa4b2d8, 0x342a24, 0.36], key: [0xffdcb4, 0.62], rim: [0x9cbcff, 1.05], torch: 0.2, sun: 0.14 };   // (sanctum3d.js: candles, moonlight through a window)
  LIGHT.afkMine = { hemi: [0x98a4bc, 0x3a2c20, 0.4], key: [0xffdcb4, 0.62], rim: [0xc0a890, 0.4], torch: 0.2, sun: 0.16 };   // (mine3d.js: lanterns in the dark)
  LIGHT.afkLoom = { hemi: [0xfff0dc, 0x6a5038, 0.62], key: [0xffe4bc, 0.95], rim: [0xffd8a0, 1.0], torch: 0.25, sun: 0.35 }; LIGHT.afkJeweller = { hemi: [0x9a90b0, 0x3a261c, 0.38], key: [0xffd0a0, 0.7], rim: [0xffa868, 1.0], torch: 0.25, sun: 0.14 };   // (finecraft3d.js: an evening window; a lamp and a small furnace)
  // the class's Depthcrawl look (DC3D.CLASSES) and its own armour family; the people's DC3D race
  var CLASS_LOOK = { warden: 'Fighter', purse: 'Rogue', pyro: 'Wizard', stalker: 'Ranger', lantern: 'Cleric', vow: 'Paladin', reaver: 'Barbarian', hex: 'Warlock' };
  var CLASS_FAM = { warden: 'metal', purse: 'hide', pyro: 'cloth', stalker: 'hide', lantern: 'metal', vow: 'metal', reaver: 'hide', hex: 'cloth' };
  var RACE = { human: 'Human', dwarf: 'Dwarf', gnome: 'Gnome', halfling: 'Halfling', orc: 'Half-Orc', woodelf: 'Wood Elf', tiefling: 'Tiefling', dragonborn: 'Dragonborn' };
  var GEAR_KEY = { weapon: 'weapon', offhand: 'offhand', head: 'head', chest: 'chest', legs: 'legs', hands: 'arms', feet: 'feet' };
  // the companions: the Stalker's beasts and the Hexbinder's Bound Spirit (a roster entry by name, or a DC3D.EXTRAS name), their scale
  var COMPANION = {
    wolf: { roster: 'beast', nm: 'wolf', scale: 0.78 }, hawk: { nm: 'hawk', scale: 0.85 }, panther: { nm: 'panther', scale: 0.8 },
    bear: { nm: 'cave bear', scale: 0.66 }, spirit: { roster: 'undead', nm: 'specter', scale: 0.82, ghost: true }
  };
  var PET_POS = { x: 0.34, z: -0.62 };
  // the ores (copper .. worldheart), for the tools made of them (work3d.js); the burst colours of the other gathering trades
  var ORE = [
    { col: 0xa0522d, emi: 0x1a0800, rock: '#8a7a6a', metal: 0.85, rough: 0.4 }, { col: 0x6f7378, emi: 0x000000, rock: '#7c7a74', metal: 0.9, rough: 0.45 },
    { col: 0x22262e, emi: 0x060a14, rock: '#5a5a5e', metal: 0.9, rough: 0.3 }, { col: 0xcfd8ec, emi: 0x202838, rock: '#8a8c92', metal: 0.9, rough: 0.2 },
    { col: 0x0e2a1c, emi: 0x0a4a2a, rock: '#4a4e4a', metal: 0.1, rough: 0.06 }, { col: 0x9ab4d8, emi: 0x18304a, rock: '#6a7078', metal: 0.85, rough: 0.18 },
    { col: 0xb08a3a, emi: 0x2a1800, rock: '#5e564c', metal: 0.95, rough: 0.25 }, { col: 0xf0c060, emi: 0x4a2a00, rock: '#8a7c64', metal: 0.95, rough: 0.15 },
    { col: 0x2a1a3a, emi: 0x2a0a4a, rock: '#3e3a44', metal: 0.7, rough: 0.2 },  { col: 0xd8e8ff, emi: 0x3050a0, rock: '#6a6e80', metal: 0.6, rough: 0.08 },
    { col: 0x80e8e0, emi: 0x10605a, rock: '#5a6a6a', metal: 0.3, rough: 0.05 }, { col: 0xc02a20, emi: 0x601008, rock: '#4a3a36', metal: 0.4, rough: 0.1 }
  ];
  var WORK_BURST = { woodcutting: 0xc8a070, herbalism: 0x9ad070, skinning: 0x8a1010, woodworking: 0xd8b888, leatherworking: 0xa07850,
    tailoring: 0xe8dcc0, alchemy: 0x80e0a0, enchanting: 0xb080ff, jewelcrafting: 0xfff0b0 };
  var CARCASS = ['giant boar', 'wolf', 'giant elk', 'brown bear', 'giant crocodile', 'winter wolf', 'dire wolf', 'jackal', 'displacer beast', 'polar bear', 'wyvern', 'forest wyrm'];
  // where the float lands (the Mire's water, past the reeds of its edge) and the bank the hero fishes from (work3d.js's)
  var FISH = window.AFKWork ? window.AFKWork.FISH.float : { x: 1.6, z: -3.9 }, FISH_STAND = window.AFKWork ? window.AFKWork.FISH.stand : { x: 0.95, z: -1.5 };
  var LAMP = 2.4;   // (the hand lantern's light at its brightest)
  var FACE = 0.42, HERO_Z = 0.25, FOV = 30, PITCH = 11 * Math.PI / 180;
  var SAFE = { x0: 0.05, x1: 0.95, y0: 0.1, y1: 0.97 };   // (closer in, 2026-12-20: the user wanted the hero bigger)

  function available() {
    try { return !!(window.THREE && window.DC3D && window.DC3D.supported()); } catch (e) { return false; }
  }

  // How an item of tier 1..12 (copper .. worldheart) looks. DC3D's armour has 7 detail steps for plate and leather and 5
  // for robes (each finer than the last: pads, rivets or studs, trim, a tabard or fur collar, gold or silver trim, spikes;
  // robes a sash, a trim band, stitched runes, gold trim, a mantle), and gives each step one colour of its own game's
  // metals and hides (a bright green or blue dragonhide, a beige robe at the second step). Here the detail climbs with our
  // tier and never starts at the bare step (a plain smooth body read as a crude box), and the colour is our own material's,
  // muted and natural: the tier's metal for plate and blades, tanned and dyed leathers, wool and silk in the class's tones.
  var TIER_DETAIL = {
    metal: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6],
    hide:  [2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 6, 6],
    cloth: [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4]
  };
  // copper, iron, blacksteel, moonsilver, dragonglass, stormsilver, duskgold, sunsteel, voidiron, starmetal, aetherite, worldheart
  var METAL_COL = ['#8a5634', '#6e7278', '#34363c', '#a8b0bc', '#264438', '#6e8098', '#7a5e2e', '#b08a40', '#342c40', '#c4ccd8', '#42787a', '#62221c'];
  // thin .. wyrm leather: tanned browns, then oiled dark hides, dyed and scaled ones
  var HIDE_COL = ['#5c3e26', '#4e3420', '#3e2a1a', '#4a3a2a', '#343a28', '#3c4048', '#30241e', '#5e4c30', '#28222c', '#4c4842', '#243a38', '#461812'];
  // robes by the wearer: the Pyromancer in ember wool, the Hexbinder in dusk and violet, anyone else in plain dyed wool
  var CLOTH_COL = {
    pyro: ['#5a2a20', '#62301e', '#4a1e18', '#6e341c', '#3e1a14', '#7a3a1e', '#4e1c14', '#84481e', '#32140e', '#722a1a', '#8a4226', '#4a100c'],
    hex: ['#3a2c46', '#342640', '#281e34', '#4a2e5a', '#22182c', '#3e2450', '#2a1a36', '#52306a', '#1a1222', '#3c2c5c', '#5a3a7a', '#2c0e2c'],
    any: ['#3c4a62', '#4a4238', '#2e3a4e', '#56483a', '#283448', '#3a4a5a', '#2a2a36', '#5a4a30', '#22222e', '#4a5468', '#2e4a52', '#4a1e1e']
  };
  function tierIdx(t) { return Math.max(1, Math.min(12, t || 1)) - 1; }
  function tierLook(fam, t) { return (TIER_DETAIL[fam] || TIER_DETAIL.metal)[tierIdx(t)]; }
  function tierCol(fam, t, cls) {
    if (fam === 'hide') return HIDE_COL[tierIdx(t)];
    if (fam === 'cloth') return (CLOTH_COL[cls] || CLOTH_COL.any)[tierIdx(t)];
    return METAL_COL[tierIdx(t)];
  }
  // an armour piece of a family at a tier, as DC3D wants it
  function armour(fam, t, cls) { return { fam: fam, tier: tierLook(fam, t), col: tierCol(fam, t, cls) }; }

  // the hero's look: the class's Depthcrawl look in the people's race, its pieces at the tier (and armour family) of what is
  // worn. Nothing worn in a body slot: the plain first-tier piece of the class's own family (not underclothes).
  function heroLook(o) {
    var lk = CLASS_LOOK[o.cls] || 'Fighter', base = window.DC3D.CLASSES[lk] || window.DC3D.CLASSES.Fighter;
    var look = JSON.parse(JSON.stringify(base)), own = CLASS_FAM[o.cls] || 'metal', cls = o.cls;
    look.race = RACE[o.people] || 'Human';
    // the Lanternbearer carries a holy book for its relic, not the Cleric's shield
    if (o.cls === 'lantern' && look.gear.offhand) look.gear.offhand = { basis: 'Tome', fam: 'cloth', tier: 2 };
    var g = o.gear || {};
    for (var s in GEAR_KEY) {
      var k = GEAR_KEY[s], piece = look.gear[k], it = g[s];
      if (s === 'weapon' || s === 'offhand') {
        if (!piece) continue;
        if (!it) { if (s === 'offhand') delete look.gear[k]; continue; }
        if (piece.staff) continue;
        if (piece.fam === 'cloth') { piece.tier = tierLook('cloth', it.tier); piece.col = tierCol('cloth', it.tier, cls); continue; }   // a tome
        // a blade, a mace, a shield: the detail of its metal step, the colour of our metal
        piece.tier = tierLook('metal', it.tier); piece.col = METAL_COL[tierIdx(it.tier)];
        continue;
      }
      if (!it) {
        // nothing worn: no helm, no gloves; a bare chest stays bare for the Barbarian; the rest plain gear of tier 1
        if (s === 'head' || s === 'hands') { delete look.gear[k]; continue; }
        if (piece) look.gear[k] = armour(own, 1, cls);
        continue;
      }
      look.gear[k] = armour(it.fam || own, it.tier, cls);
    }
    return look;
  }

  // (work: at a trade - the body wears no class gear there)
  function bodyOptOf(spec, look, work) {
    var g = (spec && spec.gear) || {}, t = function (it) { return it && it.tier || 1; };
    return { chest: t(g.chest), head: t(g.head), weapon: t(g.weapon), offhand: t(g.offhand), helm: !!(look && look.gear && look.gear.head), cape: !!(look && look.gear && look.gear.cape),
      headOn: window.AFKBody ? window.AFKBody.headOn(spec && spec.cls, spec && spec.headgear) : true,   // (the head slot's switch: the hood up, the helm shown)
      set: window.AFKBody ? window.AFKBody.gearSet(spec, !!work) : null };
  }

  function create(o) {
    if (!available()) return null;
    o = o || {};
    var T = window.THREE, D3 = window.DC3D;
    var box = o.container;
    var canvas = document.createElement('canvas'); canvas.className = 'scene3d';
    box.appendChild(canvas);
    var overlay = document.createElement('div'); overlay.className = 'scene-fx';
    box.appendChild(overlay);
    var R;
    try { R = D3.renderer({ canvas: canvas, antialias: true, shadows: true, pixelRatio: Math.min(2, window.devicePixelRatio || 1) }); } catch (e) { R = null; }
    if (!R) { canvas.remove(); overlay.remove(); return null; }
    R.shadowMap.type = T.PCFSoftShadowMap;

    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(FOV, 1, 0.1, 140);
    var L = D3.lights(scene, 'dungeon');
    var target = new T.Object3D(); scene.add(target); L.key.target = target;
    var keyDir = new T.Vector3(0.35, 1.0, 0.85).normalize();
    // the shadows come from a light of their own nearly overhead (the key is on the camera's side and would hide them)
    var sun = new T.DirectionalLight(0xffffff, 0.6); sun.target = target; sun.castShadow = true; scene.add(sun);
    var sunDir = new T.Vector3(0.28, 1.0, 0.32).normalize();
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    // the hand lantern's light (body3d's lamp): one soft point light that is always in the scene, dark while no lantern is held - lights
    // coming and going change every program's light count and rebuild them all in the middle of a fight
    // (made before the scenery and the effects, which compile theirs as they are made)
    var lampL = new T.PointLight(0xffa24a, 0, 2.6, 1.6); lampL.name = 'afkLamp'; lampL.castShadow = false; scene.add(lampL);
    // (the furnishings' shared wood is painted now, while the page is still coming up: 60 ms in one piece, which the guild hall's and the war camp's first opening had)
    try { D3.scenery.furn('brazier'); } catch (e) { /* made when it is asked for */ }
    var SC = window.DCScenery3D ? window.DCScenery3D.create({ scene: scene, quality: 'high' }) : null;
    var TR = window.AFKTrees && SC ? window.AFKTrees.create({ scene: scene }) : null;   // (the grove of the wood that is felled: trees3d.js)
    var PT = window.AFKPlants && SC ? window.AFKPlants.create({ scene: scene }) : null;   // (the plants that are picked: plants3d.js)
    var QY = window.AFKQuarry && SC ? window.AFKQuarry.create({ scene: scene }) : null;   // (the animal that is skinned: quarry3d.js)
    var MT = window.AFKMount ? window.AFKMount.create({ T: T, D3: D3, scene: scene }) : null;   // (the mount that stands by the hero: mount3d.js)
    var FX = null;
    try { if (window.DCFx3D) FX = window.DCFx3D.create({ scene: scene, camera: cam, renderer: R, quality: 'high' }); } catch (e) { FX = null; }
    var PO = window.AFKPost ? window.AFKPost.create(R) : null;   // (the glow and the soft shadows: post3d.js)
    var BU = D3.bursts(scene);
    // a plain floor under everything until the place is built (and where it has none)
    var floor = D3.ground({ radius: 30, color: '#26231f' }); floor.position.y = -0.002; scene.add(floor);

    var Tm = 0, disposed = false, region = null, lightKey = null, ctx = { mode: 'fight', zone: 'bramblewood' }, ctxKey = '';
    var hero = null, heroKey = '', heroNext = null, foe = null, corpses = [], heroDown = false, riseAt = 0;
    var pet = null, petKey = '';
    var sched = [], last = { hero: null, foe: null }, counts = {}, deadKey = null;
    var station = null, workPeriod = 2, phase = 'idle';
    var camS = null, shake = 0, ering = null, camHold = null, ctxAt = -9, wetAt = -9;   // (camHold: a fixed camera {cx, cz, ly, D, yaw} for close-up test shots)
    var fps = { n: 0, t: 0, v: 0 };
    var arrows = [];
    var tmpV = new T.Vector3(), tmpS = new T.Vector3();
    // the hero at work (work3d.js): tools in hand, work clothes, the trade's motion; heroSpec: the last setHero
    var heroSpec = null, heroLookNow = null;
    var WK = window.AFKWork ? window.AFKWork.create({ T: T, D3: D3, metal: METAL_COL, ore: ORE, onChange: function () { refreshLook(); } }) : null;
    // the 3D places (places3d.js: the house, the realm's places): shown for { mode: 'place', id, focus }
    var PL = window.AFKPlaces ? window.AFKPlaces.create({ T: T, D3: D3, scene: scene, SC: SC, BU: BU, overlay: overlay, get walk() { return WA; }, get BODY() { return BODY; }, project: function (x, y, z) { return project(x, y, z); },
      body: function (spec, work) { return placeBody(spec, work); }, ease: function (f) { homePose(f, 'ease', null); }, creature: function (what, o2) { var f = mkFig('foe', what, {}); if (f && (o2.ghost || o2.coat)) f.onReady = function () { if (o2.ghost) ghostly(f); if (o2.coat) coat(f, o2.coat); }; return f; }, drop: function (f) { dropFig(f); }, workAt: function (trade, at, rot) { return WK && hero ? WK.place(trade, null, rot, WK.sizeOf(hero), at) : null; }, size: function () { return hero && hero.h.e && hero.h.e.dcH ? hero.h.e.dcH / 0.86 : 1; }, compile: function (g) { try { R.compile(g, cam, scene); } catch (e) { /* when it is shown */ } }, send: sendPics, linked: linked, busy: busy }) : null;
    var sunK = 0.6;
    // how the hero walks in a place (walk3d.js); a heel that comes down is heard, by the floor
    var WA = window.AFKWalk ? window.AFKWalk.create({ T: T }) : null, floorNow = null;
    if (WA) WA.onStep = function (foot, k) { if (window.AFKSound && hero) window.AFKSound.foot(floorNow, k, pan(hero), hero.h.e && hero.h.e.dcH ? hero.h.e.dcH / 0.86 : 1); };
    function inPlace() { return !!(PL && ctx.mode === 'place'); }
    function working() { return !!(WK && (ctx.mode === 'work' || ctx.work) && !ctx.preview && WK.TRADES[ctx.trade]); }
    // (a trade worked in the hero's own house: { mode: 'place', id: 'house', focus: 'work:<trade>', trade, tier, work: true } - the place's room, the
    // trade's own motion, tool and timing as at its general place; with preview: the hero idle there in work clothes)
    function workAnchor() { var d = inPlace() && ctx.trade && window.AFKPlaces.get(ctx.id), s = d && d.spots[ctx.focus]; return s && s.point || null; }
    // the realistic bodies (body3d.js, AFKBody.BODIES): a class's own design in fights, the same person in work clothes at work
    var BODY = window.AFKBody ? window.AFKBody.create({ T: T, onChange: function () {} }) : null;
    function bodyFor(spec, work) { return BODY ? window.AFKBody.pick(spec, work) : null; }

    // the skins of our own over DC3D's foes (foeskin3d.js)
    var FS = window.AFKFoeSkin || null, FSENV = { R: R, cam: cam, scene: scene, busy: function () { return busy(); } };

    // ------------------------------------------------------------- figures
    function mkFig(kind, what, opts) {
      var h = kind === 'hero' ? D3.hero(what, opts || {}) : D3.creature(what, opts || {});
      if (!h) return null;
      var f = { kind: kind, h: h, ready: false, busyTo: 0, flashAt: -9, dead: false, x: 0, z: 0, rot: 0 };
      scene.add(h.object3D);
      h.object3D.traverse(function (m) { if (m.isMesh) { m.castShadow = true; } });
      h.ready.then(function () {
        if (f.dead) return;
        f.ready = !h.failed && h.height > 0;
        h.object3D.traverse(function (m) { if (m.isMesh) m.castShadow = true; });
        if (OC && kind === 'foe' && f.ready && OC.is(h)) { OC.want(); if (OC.state === 1) { f.ready = false; h.object3D.visible = false; octoQ.push({ f: f, t: performance.now() }); return; } OC.wear(f); }   // (an octopus wears a skin of its own: octopus3d.js)
        if (BODY && f.bodyKey && !f.later) BODY.update(f);   // (later: in a frame of its own - places3d.js)
        if (f.onReady) { var fn = f.onReady; f.onReady = null; fn(); }
      });
      return f;
    }
    // (its file still on the way when the first one comes: out of sight until it is there, DC3D's own figure after 2.5 s)
    var OC = window.AFKOctopus || null, octoQ = [];
    function octoWait() {
      OC.frame(0, { R: R, cam: cam, scene: scene, busy: busy });
      for (var i = octoQ.length - 1; i >= 0; i--) { var q = octoQ[i], f = q.f; if (f.dead) { octoQ.splice(i, 1); continue; } if (OC.state === 1 && performance.now() - q.t < 2500) continue; OC.wear(f); octoQ.splice(i, 1); f.ready = true; f.h.object3D.visible = true; if (f.onReady) { var fn = f.onReady; f.onReady = null; fn(); } }
    }
    function dropFig(f) { if (!f || f.dead) return; if (BODY) BODY.detach(f); if (OC) OC.off(f); if (FS) FS.drop(f); f.dead = true; try { f.h.dispose(); } catch (e) { /* ignore */ } }
    function alive(f) { if (!f || f.dead) return false; var s = f.h.state; return s !== 'death' && s !== 'dead' && s !== 'gone' && s !== 'fade'; }
    function figH(f) { return f && f.h.height > 0 ? f.h.height * (f.h.object3D.scale.y || 1) : (f && f.kind === 'foe' ? 0.74 * (f.sizeK || 1) : 0.86); }
    function figR(f) { return f && f.h.height > 0 ? Math.max(0.15, f.h.radius * (f.h.object3D.scale.x || 1)) : (f && f.kind === 'foe' ? 0.32 * (f.sizeK || 1) : 0.3); }
    // (nearer to a hero with blows of his own, fight3d.js: at DC3D's distance his backhand and shield ended 40 to 50 cm before a man-sized foe; a giant's legs are near enough)
    // (FI.near: how much closer the class asks for; big foes' legs are near enough, but a short hero still wants most of it)
    function foeX(f) { var x = Math.max(1.15, Math.min(2.8, 0.55 + figR(f) * 0.95 + 0.3)) - (f.wade && f.wade.near || 0); var FI = FG && hero && FG.info(hero); return FI && FI.near ? x - (figH(f) > 1.4 ? FI.near - 0.15 : FI.near) : x; }
    // a roster entry by name (in the roster given, else any), or the name itself (DC3D builds EXTRAS and the nearest kind by name)
    function entryByName(nm, roster) {
      var keys = roster ? [roster] : D3.ROSTER_KEYS || [];
      for (var k = 0; k < keys.length; k++) { var list = D3.ROSTERS[keys[k]] || []; for (var i = 0; i < list.length; i++) if (list[i].nm === nm) return list[i]; }
      return nm;
    }

    // the tiers a body tints by and the pieces its look shows (a helm when the head slot is worn, the cape when DC3D's look has one)
    function bodyOpt(spec, look, work) { return bodyOptOf(spec, look, work); }
    // at home: the hero's work-clothes body with nothing in hand (DC3D's figure in plain cloth without one)
    // (DC3D's own figure is out of sight under a realistic body: only its joints and what is held matter. Its clothes and hair - a tenth of a second and
    // more to make, in one piece - are left out (and a Tiefling's own shapes, 0.1 s to unpack: its joints are a Human's); without a chest it wears a plain shirt, should the body's file not come)
    function underLook(look) { var g = look.gear || {}; ['head', 'cape', 'chest', 'arms', 'legs', 'feet'].forEach(function (k) { delete g[k]; }); if (look.race === 'Tiefling') look.race = 'Human'; look.look = Object.assign({}, look.look, { hairStyle: 'bald', hair: null, beard: 0, beardStyle: null }); return look; }
    function homeLook(look, body) {
      var L2 = JSON.parse(JSON.stringify(look)), g = L2.gear || (L2.gear = {}); ['head', 'cape', 'weapon', 'offhand', 'ranged', 'arms'].forEach(function (k) { delete g[k]; }); L2.ranged = false;
      if (body) return underLook(L2); g.chest = { fam: 'cloth', tier: 1, col: '#5a4a38' }; return L2;
    }
    // (armour is for fights: in every place and where a trade is only looked at the hero has work clothes on and nothing in hand; the user, 2026-12-26)
    function atHome() { return !working() && (inPlace() || ctx.mode === 'work'); }
    // a hero body for a place (a rival on a plinth, a shopper): in the class's gear, or (work) in work clothes
    function placeBody(spec, work) {
      var look = heroLook(spec), dc = look; if (work) dc = look = homeLook(look, bodyFor(spec, true));
      else if (bodyFor(spec, false)) dc = underLook(JSON.parse(JSON.stringify(look)));
      var f = mkFig('hero', dc); if (f) f.later = f.slice = true; if (!f) return null; f.look = look; f.work = null;
      if (BODY) BODY.set(f, bodyFor(spec, work), bodyOpt(spec, look, work)); return f;
    }
    function setHero(spec) { heroSpec = spec; var bk = bodyFor(spec, false); if (bk) BODY.want(bk, window.AFKBody.gearSet(spec, false)); var wk = bodyFor(spec, true); if (wk) BODY.want(wk, null); refreshLook();
      // (the head slot's switch alone: the same figure, its body dressed again)
      if (BODY && !working() && !atHome()) [hero, heroNext].forEach(function (f0) { var o0 = f0 && !f0.dead && f0.bodyKey && f0.bodyOpt, on = window.AFKBody.headOn(spec.cls, spec.headgear); if (o0 && o0.set && o0.headOn !== on) { var n0 = {}; for (var k0 in o0) n0[k0] = o0[k0]; n0.headOn = on; BODY.set(f0, f0.bodyKey, n0); } });
    }
    // the look shown: the worn gear in fights (and while viewing a zone), the trade's work look at work, else plain work clothes
    function refreshLook() {
      if (!heroSpec) return;
      var look = heroLook(heroSpec);
      if (working()) look = WK.look(look, heroSpec, ctx.trade, ctx.tier);
      var home = atHome(); if (home) look = homeLook(look, bodyFor(heroSpec, true));
      var key = (home ? 'home' : '') + JSON.stringify(look);
      if (key === heroKey) {
        // (the same clothes for the next trade - a cloth chest kept at the brazier and at the shrine: no new figure, but its tools are the new trade's)
        if (working()) [heroNext || hero].forEach(function (f0) { if (f0 && f0.worker) f0.work = ctx.trade; });
        return;
      }
      heroKey = key;
      var f = mkFig('hero', look);
      if (!f) return;
      f.look = look; f.work = working() ? ctx.trade : null; f.worker = !!f.work;
      f.later = f.slice = !!hero;   // (out of sight until it is whole: its body is made a step a frame)
      if (BODY) BODY.set(f, bodyFor(heroSpec, !!f.work || home), bodyOpt(heroSpec, look, !!f.work || home));
      if (!hero) { hero = f; return; }
      // the new look swaps in once it is built (the old one stays up meanwhile)
      f.h.object3D.visible = false;
      if (heroNext) dropFig(heroNext);
      heroNext = f;
      // (and once its body and gear are on, their shaders linked and their pictures on the card - `dressed` below: a new tier may be another
      // body from a file of its own, and the figure was shown bare or in DC3D's own until it had come)
      f.swap = function () {
        if (heroNext !== f) return;
        var old = hero; hero = f; heroNext = null; f.slice = false; f.h.object3D.visible = true;
        var oo = old.h.object3D; f.h.object3D.position.copy(oo.position); f.h.object3D.rotation.y = oo.rotation.y;
        if (heroDown) { f.h.play('death', { dmg: 5, maxHp: 10 }); f.busyTo = Tm + 1e9; }
        if (WK) WK.detach(old);
        if (FG && old.fight) f.fight = old.fight;   // (a blow goes on in the new gear)
        dropFig(old);
      };
    }
    function dressed(f) {
      if (!f.ready) return false;
      var now = performance.now(); f.t0 = f.t0 || now; if (!BODY || !f.bodyKey || now - f.t0 > 6000) return true;
      if (!BODY.whole(f)) return false;
      if (!f.mats) { try { f.mats = Array.from(R.compile(f.h.object3D, cam, scene)); } catch (e) { f.mats = []; } f.pics = BODY.pictures(f); return false; }
      if (!linked(f.mats)) return false;
      return sendPics(f.pics);
    }
    function linked(mats) { return window.AFKPics ? window.AFKPics.linked(R, mats) : mats.every(function (m) { var p = R.properties.get(m).currentProgram; return !p || !p.isReady || p.isReady(); }); }
    function sendPics(list) { if (window.AFKPics) return window.AFKPics.send(R, list); var t = list.shift(); if (t) try { R.initTexture(t); } catch (e) { /* when it is drawn */ } return !list.length; }
    // the companion: built once per kind, shown in fights only
    function setCompanion(c) {
      var key = c ? (c.kind === 'spirit' ? 'spirit' : c.fam) : '', pk = key + (c && c.coat ? ':' + c.coat : '');
      if (pk === petKey) return;
      petKey = pk;
      if (pet) { dropFig(pet); pet = null; }
      var M = COMPANION[key]; if (!M) return;
      var f = mkFig('pet', entryByName(M.nm, M.roster), { scale: M.scale });
      if (!f) return;
      f.ghost = !!M.ghost; f.key = key;
      f.h.object3D.position.set(PET_POS.x, 0, PET_POS.z);
      f.h.object3D.rotation.y = Math.PI / 2 - 0.15;
      f.onReady = function () { if (f.ghost) ghostly(f); if (c.coat) coat(f, c.coat); };
      pet = f;
    }
    // a coat of the Exchange over the companion's own (its light and shade kept, its colour changed): the kennel shows it too (house3d.js)
    var COAT = { pet_ashwolf: { col: [0.62, 0.65, 0.7], k: 0.92, lift: 0.75 }, pet_frosthawk: { col: [1.25, 1.36, 1.5], k: 0.94, lift: 0.6 } };
    function coat(f, id) {
      var C = COAT[id]; if (!C || !f.h) return;
      f.h.object3D.traverse(function (m) {
        if (!m.isMesh || !m.material || m.userData.afkCoat === id) return; m.userData.afkCoat = id;
        var one = function (mt) {
          var c2 = mt.clone(), was = mt.onBeforeCompile, ck = mt.customProgramCacheKey ? mt.customProgramCacheKey() : '';
          c2.onBeforeCompile = function (sh, r) { if (was) was.call(mt, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  { float cl = pow(max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.0), ' + C.lift.toFixed(2) + '); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(' + C.col.map(function (v) { return v.toFixed(3); }).join(', ') + ') * cl, ' + C.k.toFixed(2) + '); }'); };
          c2.customProgramCacheKey = function () { return ck + '|afkcoat:' + id; }; return c2;
        };
        m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); m.userData.afkOwn = true;
      });
    }
    // the Bound Spirit: see-through, a cold glow
    function ghostly(f) {
      f.h.object3D.traverse(function (m) {
        if (!m.isMesh || !m.material) return;
        var mats = Array.isArray(m.material) ? m.material : [m.material];
        var out = mats.map(function (mt) { var c = mt.clone(); c.transparent = true; c.opacity = 0.62; c.depthWrite = false; if (c.emissive) { c.emissive.setHex(0x5a3aa0); c.emissiveIntensity = 0.6; } return c; });
        m.material = Array.isArray(m.material) ? out : out[0]; m.castShadow = false; m.userData.afkOwn = true;
      });
    }

    function foeKey(v) { return v ? [v.name, v.lvl, v.elite ? 1 : 0, v.rare ? 1 : 0, v.maxHp].join('|') : ''; }
    function foeEntry(v) {
      if (!v.extras && v.roster && D3.ROSTERS[v.roster]) {
        var e = D3.ROSTERS[v.roster][v.lvl - 1];
        if (e && e.nm === v.name) return e;
        var list = D3.ROSTERS[v.roster];
        for (var i = 0; i < list.length; i++) if (list[i].nm === v.name) return list[i];
      }
      return v.name;
    }
    function spawnFoe(v, walk) {
      if (foe) removeFoe(true);
      var entry = foeEntry(v);
      var f = mkFig('foe', entry, { boss: !!(v.elite || v.rare) });
      if (!f) return;
      f.key = foeKey(v); f.v = v; f.sizeK = v.sizeK || 1; f.elite = !!v.elite; f.rare = !!v.rare;
      f.undead = !!(entry && entry.undead) || /mummy|wraith|lich|ghoul|wight|vampire|specter|banshee/.test(v.name);
      f.wade = SHALLOWS[v.zone] && SHALLOWS[v.zone][v.kit] || null;
      f.x = foeX(f) + (walk ? 3.4 : 0); f.z = 0;
      f.h.object3D.rotation.y = -Math.PI / 2 + FACE;
      f.h.object3D.position.set(f.x, f.wade ? -f.wade.sink : 0, 0);
      if (walk) { f.walk = { t0: Tm, dur: 2.3 }; f.h.play('walk'); }
      foe = f; deadKey = null;
    }
    // the foe leaves: dropped at once (a new one comes), or walks off to the right and fades (the hero fell, the task changed)
    function removeFoe(now) {
      var f = foe; foe = null; if (!f) return;
      if (now || !f.ready) { dropFig(f); return; }
      f.leaving = { t0: Tm }; f.h.play('walk'); f.h.object3D.rotation.y = Math.PI / 2 - 0.3;
      corpses.push(f);
    }
    function killFoe(f) {
      if (!f || f.dead) return;
      if (foe === f) foe = null;
      f.walk = null; f.dying = true; if (MT) MT.stir();   // (the mount lifts its head)
      if (!f.ready || f.h.height <= 0) { dropFig(f); return; }
      if (MO) MO.drop(f);
      f.h.play('death', { dmg: f.elite || f.rare ? 9 : 6, maxHp: 10 });
      f.fadeAt = Tm + 2.0;
      corpses.push(f);
      while (corpses.length > 3) dropFig(corpses.shift());
    }

    // ------------------------------------------------------------- the place
    function setContext(c) {
      if (c.mode === 'place' && PL && window.AFKPlaces.get(c.id)) { setPlace(c); return; }
      var key = (c.preview ? 'p' : '') + (c.mode === 'fight' ? 'f:' + c.zone : 'w:' + c.trade + ':' + (c.trade === 'herbalism' && c.node || c.tier || 1) + (c.slot ? ':' + c.slot : '') + (c.kind || ''));
      if (key === ctxKey) return;
      ctxKey = key; if (inPlace()) leavePlace(); ctx = c; if (FS && c.mode === 'fight') FS.zone(c.zone);
      var reg = c.mode === 'fight' ? ZONE_REGION[c.zone] || 'beast' : WORK_REGION[c.trade] || 'construct', QU = window.AFKQuarry;
      if (reg === 'afkHunt' && QU) reg = QU.region(c.tier || 1);   // (each hunting ground its own land: quarry3d.js)
      if (reg !== region) {
        region = reg; ctxAt = Tm; if (FD) FD.snap(0);
        var B = /^afkHunt\d/.test(reg) && QU.light(c.tier || 1) || LIGHT[reg] || LIGHT.dungeon;
        setLight(B);
        if (SC) SC.setRegion(reg);
      }
      if (TR) TR.set(reg === 'afkGrove' ? c.tier || 1 : null);   // (the wood that is felled)
      if (PT) PT.set(reg === 'afkHerbs' ? c.node || 'herb' + (c.tier || 1) : null);   // (the plant that is picked)
      if (window.AFKFinecraft) window.AFKFinecraft.set(reg === 'afkLoom' || reg === 'afkJeweller' ? c.tier || 1 : null);   // (the cloth on the shelves, the stones on the bench)
      if (window.AFKSanctum) window.AFKSanctum.set(reg === 'afkShrine' ? c.tier || 1 : null, c.slot);   // (the essence, and the piece on the plinth)
      if (window.AFKMine) window.AFKMine.set(reg === 'afkMine' ? c.tier || 1 : null);   // (the ore in the face)
      if (window.AFKCookery) window.AFKCookery.set(reg === 'afkKitchen' || reg === 'afkStill' ? c.trade : null, c.tier, c.kind);   // (the fish on the boards, the draught in the flasks)
      if (QY) QY.set(/^afkHunt\d/.test(reg) ? 'skin' + (c.tier || 1) : null);   // (the animal that is skinned)
      if (OC && c.mode === 'fight' && OCTO_ZONE[c.zone]) OC.want();   // (one of them lives here: its skin is made ready before it comes)
      if (SC) SC.setHazard(c.mode === 'fight' ? (ZONE_HAZARD[c.zone] || 0) : (WORK_HAZARD[c.trade] || 0));
      setStation(c.mode === 'work' ? c.trade : null, c.tier || 1);
      // (at work, or viewing a place, the real foe is not there: sync() brings it back when the real fight is shown again)
      if (c.mode === 'work' || c.preview) { if (foe) removeFoe(true); while (corpses.length) dropFig(corpses.pop()); sched.length = 0; }
      refreshLook();
    }
    function setLight(B) {
      L.hemi.color.setHex(B.hemi[0]); L.hemi.groundColor.setHex(B.hemi[1]); L.hemi.intensity = B.hemi[2];
      L.key.color.setHex(B.key[0]); L.key.intensity = B.key[1]; L.rim.color.setHex(B.rim[0]); L.rim.intensity = B.rim[1];
      if (L.torch) { L.torch.intensity = Math.max(0.06, B.torch); L.torch.visible = true; }   // (never out of the scene: a light fewer rebuilds every shader)
      sun.intensity = B.sun == null ? sunK : B.sun; if (B.from) sunDir.fromArray(B.from).normalize(); else sunDir.set(0.28, 1.0, 0.32).normalize();
    }
    // a place of places3d.js: its shell is a region of scenery3d ('place:<id>'), the rest the manager's; a new focus only moves the camera
    function setPlace(c) {
      var key = 'pl:' + c.id, d = window.AFKPlaces.get(c.id);
      if (key !== ctxKey) {
        if (TR) TR.set(null); if (PT) PT.set(null); if (QY) QY.set(null); if (window.AFKFinecraft) window.AFKFinecraft.set(null); if (window.AFKSanctum) window.AFKSanctum.set(null); if (window.AFKMine) window.AFKMine.set(null); if (window.AFKCookery) window.AFKCookery.set(null);
        ctxKey = key; if (inPlace()) leavePlace(); ctx = c; region = 'place:' + c.id;
        PL.show(c.id); setLight(plcLight = PL.light() || LIGHT.human);
        if (SC) { SC.setRegion(region); SC.setHazard(d.hazard || 0); }
        setStation(null, 1); if (foe) removeFoe(true); while (corpses.length) dropFig(corpses.pop()); sched.length = 0;
        for (var i = 0; i < arrows.length; i++) { arrows[i].busy = false; arrows[i].g.visible = false; }
        for (var j = 0; j < texts.length; j++) texts[j].el.remove(); texts.length = 0;
        plcKey = '';
      }
      // (looking round the house, working in it, a trade's room looked at: the same place, another look of the hero; the lines over it go with the change)
      var pk = (c.trade || '') + (c.work ? 'w' : '') + (c.preview ? 'p' : ''); ctx = c;
      if (pk !== plcKey) { plcKey = pk; for (var q = 0; q < texts.length; q++) texts[q].el.remove(); texts.length = 0; }
      if (pk + (c.tier || '') !== plcLook) { plcLook = pk + (c.tier || ''); refreshLook(); }
      // (three works every matrix out again under a parent that works out its own: a place that says `still` keeps the scene's and its own still, so
      // what it froze stays frozen)
      scene.matrixAutoUpdate = !d.still; PL.focus(c.focus);
    }
    var plcKey = '', plcLook = '', plcLight = null;
    function leavePlace() { PL.hide(); plcLook = ''; scene.matrixAutoUpdate = true; cam.clearViewOffset(); camS = null; homeWork = null; if (hero) { homePose(hero, null); hero.work = null; if (WK) WK.detach(hero); hero.placeClip = null; hero.h.object3D.visible = true; if (hero.ready && alive(hero)) hero.h.play('idle'); } }
    // the hero in a place, laid over DC3D's idle after it has posed (the breath and the looks about stay): 'ease' the arms hanging (DC3D holds
    // them out for a weapon), 'sit' on a seat (hp.seat, units; hp.foot: how high the feet rest), 'walk' (hp.ph: the steps taken - the feet stand
    // still on the floor while the body goes over them). The trades' and the house's own small motions are work3d's.
    var LV = new T.Vector3(), LW = new T.Vector3(), WT = new T.Vector3(), QA = new T.Quaternion(), QB = new T.Quaternion(), DOWNV = new T.Vector3(0, -1, 0), XV = new T.Vector3(1, 0, 0);
    // a leg to a foot's place (z forward, y up, figure's frame): hip and knee in the leg's own plane, the sole kept level (pitch: turned)
    function legTo(O, Lg, z, y, pitch) {
      if (!Lg.ankle) return; if (!Lg.afkL) { O.updateMatrixWorld(true); var h0 = Lg.hip.getWorldPosition(new T.Vector3()), k0 = Lg.knee.getWorldPosition(new T.Vector3()), a0 = Lg.ankle.getWorldPosition(new T.Vector3()); Lg.afkL = [h0.distanceTo(k0), k0.distanceTo(a0)]; }
      Lg.hip.updateWorldMatrix(true, false); O.worldToLocal(Lg.hip.getWorldPosition(LV));
      var A = Lg.afkL[0], B = Lg.afkL[1], dz = z - LV.z, dy = LV.y - y, d = Math.min((A + B) * 0.998, Math.max(Math.abs(A - B) * 1.02 + 0.01, Math.hypot(dz, dy)));
      var kn = Math.PI - Math.acos(Math.max(-1, Math.min(1, (A * A + B * B - d * d) / (2 * A * B)))), th = Math.acos(Math.max(-1, Math.min(1, (A * A + d * d - B * B) / (2 * A * d))));
      var hx = -(Math.atan2(dz, dy) + th); Lg.hip.rotation.set(hx, 0, (Lg.s || 1) * 0.03); Lg.knee.rotation.set(kn, 0, 0); Lg.ankle.rotation.set(-(hx + kn) + (pitch || 0), 0, 0);
    }
    // sitting at a table: bent a little over it, the forearms on its top, the hands at the book (house3d.js lays it there); two bones a side, the elbows low and out
    function atDesk(O, r, hp, sz, q) {
      if (r.torso) r.torso.rotation.x = 0.16 + 0.012 * Math.sin(q * 0.9); if (r.head) r.head.rotation.x = 0.36 + 0.03 * Math.sin(q * 0.4); O.updateMatrixWorld(true);
      r.arms.forEach(function (A, i) {
        var s = A.s || (i ? 1 : -1), turn = i ? 0 : 0.02 * Math.max(0, Math.sin(q * 0.35) - 0.9) * 10, p = A.sh.parent, S0 = A.sh.position, a, b; A.el.getWorldPosition(LW); a = LW.distanceTo(A.sh.getWorldPosition(LV)); b = LW.distanceTo(A.hand.getWorldPosition(LV));   // (the joints hang in offset groups: their lengths are read in the world)
        WT.set(0, 0, 0); for (var n = 0; n < 3; n++) {   // (the hand joint lies a little off the forearm's line: aimed again by what is left)
        O.localToWorld(LV.set(s * 0.09 * (0.4 + 0.6 * sz), hp.desk + 0.03 * Math.max(0.7, sz) + turn, 0.155)); LV.add(WT); p.worldToLocal(LV); LV.sub(S0);
        var d = Math.max(Math.abs(a - b) + 0.01, Math.min((a + b) * 0.995, LV.length())), fl = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - d * d) / (2 * a * b)))), be = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
        // (the arm bent in its own plane, that plane turned so the hand is where it should be: first the straight line to the hand, then the elbow swung outward about it)
        QA.setFromUnitVectors(DOWNV, LW.copy(LV).normalize()); QB.setFromAxisAngle(LW, s * 0.55); QA.premultiply(QB); QB.setFromAxisAngle(XV, be); QA.multiply(QB); A.sh.quaternion.copy(QA); A.el.rotation.set(-fl, 0, 0); A.hand.rotation.set(0.12, -s * 1.1, 0);
        A.sh.updateMatrixWorld(true); O.localToWorld(LV.set(s * 0.09 * (0.4 + 0.6 * sz), hp.desk + 0.03 * Math.max(0.7, sz) + turn, 0.155)); WT.add(LV).sub(A.hand.getWorldPosition(LW)); if (WT.length() > 0.08) WT.setLength(0.08); }
      });
    }
    function homePose(f, clip, hp) {
      var r = f && f.ready && f.h.e && f.h.e.rig; if (!r || !r.arms || !r.legs || f.making) return;   // (making: its body is being bound to the joints as they stand: not to be moved)
      var on = clip === 'ease' || clip === 'sit' || clip === 'walk' ? clip : null; if (!on && !f.homePosed) return;
      var O = f.h.object3D, sz = (f.h.e.dcH || 0.86) / 0.86, q = f.h.t || 0, ank = Math.max(0.01, r.afkAnkleY || 0.035), ph = (hp && hp.ph || 0) * Math.PI * 2, book = !!(hp && hp.book);
      if (!on) { r.arms.forEach(function (A) { A.sh.rotation.y = 0; A.el.rotation.y = 0; A.hand.rotation.set(0, 0, 0); }); r.hips.rotation.set(0, 0, 0); r.legs.forEach(function (Lg) { Lg.hip.rotation.y = 0; Lg.hip.rotation.z = 0; if (Lg.ankle) Lg.ankle.rotation.set(0, 0, 0); }); f.homePosed = null; return; }
      r.arms.forEach(function (A, i) {
        var s = A.s || (i ? 1 : -1), b = 0.015 * Math.sin(q * 1.1 + i);
        if (on === 'sit' && book) { A.sh.rotation.set(-0.42 + b * 0.5, 0, s * 0.02); A.el.rotation.set(-1.28, -s * 0.35, 0); A.hand.rotation.set(-0.1, -s * 0.5, 0); }
        else if (on === 'sit') { A.sh.rotation.set(-0.3 + b * 0.6, 0, s * 0.16); A.el.rotation.set(-0.98, -s * 0.7, 0); A.hand.rotation.set(-0.1, -s * 0.9, 0); }
        else { var sw = on === 'walk' ? 0.3 * Math.sin(ph + (s > 0 ? Math.PI : 0)) : 0; A.sh.rotation.set(0.05 + b - sw, 0, s * 0.12); var pl = window.AFKWalk ? window.AFKWalk.palm(f, i) : null; A.el.rotation.set(-0.24 - Math.max(0, sw) * 0.7, pl == null ? -s * 0.5 : pl * 0.55, 0); A.hand.rotation.set(-0.04, pl == null ? -s * 0.9 : pl * 0.45, 0); }
      });
      if (on === 'ease') { if (f.homePosed && f.homePosed !== 'ease') { r.hips.rotation.set(0, 0, 0); r.legs.forEach(function (Lg) { Lg.hip.rotation.y = 0; }); } f.homePosed = on; return; }
      O.updateMatrixWorld(true); O.worldToLocal(r.hips.getWorldPosition(LV)); var y = Math.max(0.01, LV.y);
      if (on === 'sit') {
        r.hips.position.y *= ((hp.seat || 0.22) + 0.045 * sz) / y; r.hips.rotation.set(-0.05, 0, 0); O.updateMatrixWorld(true);
        r.legs.forEach(function (Lg, i) { legTo(O, Lg, (0.2 + 0.045 * i) * Math.max(0.62, sz), (hp.foot || 0) + ank, 0); });
        if (book && r.head) r.head.rotation.x = 0.42 + 0.03 * Math.sin(q * 0.4);
        if (hp.desk) atDesk(O, r, hp, sz, q);
      } else {
        // (a step is hp.step long: the standing foot goes back under the body as fast as the body goes on)
        var st = hp.step || 0.3; r.hips.position.y *= 0.972 + 0.012 * Math.cos(ph * 2); r.hips.rotation.set(0, 0.07 * Math.sin(ph), 0); if (r.torso) { r.torso.rotation.x = 0.04; r.torso.rotation.y = -0.09 * Math.sin(ph); } O.updateMatrixWorld(true);
        r.legs.forEach(function (Lg) {
          var s = Lg.s || 1, u = (((hp.ph || 0) + (s > 0 ? 0.5 : 0)) % 1 + 1) % 1, z, up = 0, pt = 0;
          if (u < 0.5) { z = st * (0.5 - u * 2); pt = u < 0.08 ? -0.25 * (1 - u / 0.08) : u > 0.4 ? 0.4 * (u - 0.4) / 0.1 : 0; up = u > 0.4 ? 0.02 * (u - 0.4) / 0.1 : 0; }
          else { var w = (u - 0.5) * 2, e = w * w * (3 - 2 * w); z = st * (-0.5 + e); up = 0.055 * Math.sin(Math.PI * w) * sz + 0.02 * (1 - w); pt = 0.4 * (1 - w) - 0.25 * w; }
          legTo(O, Lg, z + 0.01, ank + up, pt);
        });
      }
      f.homePosed = on;
    }
    // the work station by the hero: the ore's place (mining: the face itself is mine3d.js's) or the quarry laid
    // down on the hunting ground (skinning: a beast of the tier, fallen); the other trades' stations are part of their place
    function setStation(trade, tier) {
      var key = trade === 'mining' || trade === 'skinning' ? trade + tier : '';
      if (station && station.key === key) return;
      if (station) {
        if (station.fig) dropFig(station.fig);
        station = null;
      }
      if (!key) return;
      if (trade === 'skinning') {
        if (QY && !QY.failed('skin' + tier)) { station = { key: key, lie: QY.lie, x: 0.95, z: -0.05, wait: 0, r: window.AFKQuarry.wide(tier) }; return; }   // (quarry3d.js; the old carcass when its file is missing)
        var f = mkFig('foe', entryByName(CARCASS[(tier - 1) % CARCASS.length]), { scale: tier >= 11 ? 0.55 : 0.85 });
        if (!f) return;
        f.h.object3D.position.set(0.95, 0, -0.05); f.h.object3D.rotation.y = -Math.PI / 2 + 0.9;
        f.onReady = function () { f.h.play('death', { dmg: 2, maxHp: 10, from: [0, 1] }); };
        station = { key: key, fig: f, x: 0.95, z: -0.05, calm: 0, wait: 0 };   // (the hero begins when it lies there; not waited for longer than 8 s)
        f.h.object3D.visible = false;
        return;
      }
      station = { key: key, x: 0.8, z: 0.1 };
    }

    // ------------------------------------------------------------- text over the canvas
    var texts = [];
    function project(x, y, z) {
      tmpV.set(x, y, z).project(cam);
      return [(tmpV.x + 1) / 2 * box.clientWidth, (1 - tmpV.y) / 2 * box.clientHeight, tmpV.z];
    }
    function at(f, k) {
      if (!f) return null;
      var p = f.h.object3D.position;
      return { x: p.x, y: figH(f) * (k == null ? 1 : k) + (f.h.lift || 0) + (f.wade ? p.y : 0), z: p.z };
    }
    // a floating line: cls 'dmg' | 'crit' | 'hurt' | 'miss' | 'heal' | 'xp' | 'coin' | 'item r0..r4' | 'call' | 'bleed' | 'gain' | 'hex' | 'ward' | 'pet'
    function float(where, text, cls, o) {
      if (!where) return;
      o = o || {};
      var el = document.createElement('div');
      el.className = 'fnum ' + cls; el.textContent = text;
      overlay.appendChild(el);
      var jx = o.jx != null ? o.jx : (Math.random() - 0.5) * 0.25;
      texts.push({ el: el, w: { x: where.x + jx, y: where.y, z: where.z }, t0: Tm, life: o.life || (cls.indexOf('crit') >= 0 ? 1.5 : 1.15), rise: o.rise || 46, dy: o.dy || 0 });
      while (texts.length > 48) { var old = texts.shift(); old.el.remove(); }
    }
    function banner(text, sub, cls) {
      var el = document.createElement('div'); el.className = 'banner ' + (cls || '');
      el.innerHTML = '<b></b><span></span>';
      el.firstChild.textContent = text; el.lastChild.textContent = sub || '';
      overlay.appendChild(el);
      setTimeout(function () { el.classList.add('out'); }, 2200);
      setTimeout(function () { el.remove(); }, 2900);
    }
    function updateTexts() {
      var fr = box.clientWidth < 560 && o.free && o.free(), top = fr ? fr.y0 * box.clientHeight : 0;   // (a phone: the lines rise below the cards, not behind them)
      for (var i = texts.length - 1; i >= 0; i--) {
        var t = texts[i], u = (Tm - t.t0) / t.life;
        if (u >= 1) { t.el.remove(); texts.splice(i, 1); continue; }
        var p = project(t.w.x, t.w.y, t.w.z);
        var y = p[1] - 14 - t.rise * (1 - Math.pow(1 - u, 2)) + t.dy;
        // (kept inside the view: a long line over a figure near the edge would run off it)
        if (!t.hw) { t.hw = t.el.offsetWidth / 2 || 1; t.hh = t.el.offsetHeight; }
        if (top) y = Math.max(y, top + t.hh + 2 + 22 * (1 - u) * (1 - u));
        p[0] = Math.max(t.hw + 4, Math.min(box.clientWidth - t.hw - 4, p[0]));
        var sc = t.el.classList.contains('crit') ? (u < 0.12 ? 0.6 + u / 0.12 * 0.7 : 1.3 - Math.min(0.3, (u - 0.12) * 1.2)) : 1;
        t.el.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%) scale(' + sc.toFixed(3) + ')';
        t.el.style.opacity = u < 0.7 ? 1 : (1 - (u - 0.7) / 0.3).toFixed(3);
      }
    }

    // ------------------------------------------------------------- blows
    function later(when, fn) { sched.push({ at: when, fn: fn }); }
    // what is seen is heard (sound.js): from where it stands on the screen, and what the hero has on
    var SN = window.AFKSound || null;
    function pan(f) { if (!f || !f.h || !box.clientWidth) return 0; var p = f.h.object3D.position; return Math.max(-1, Math.min(1, project(p.x, 0.6, p.z)[0] / box.clientWidth * 2 - 1)) * 0.75; }
    function heard() { var g = heroSpec && heroSpec.gear || {}; return { cls: heroSpec && heroSpec.cls, shield: g.offhand ? g.offhand.tier : 0, chest: !!g.chest, pet: pet && pet.key }; }
    function cls() { return heroSpec && heroSpec.cls; }
    function play(f, clip, o2) {
      if (!f || !f.ready || !alive(f)) return 0;
      var an = f.h.anims || [];
      if (an.indexOf(clip) < 0) clip = 'attack';
      var d = f.h.play(clip, o2);
      f.busyTo = Tm + d + 0.05;
      return clip === 'cast' ? Math.min(0.45, d * 0.5) : f.h.hitTime(clip);
    }
    var MO = window.AFKFoe || null;   // (foe3d.js: how foes and the companion move, laid over DC3D's own motion)
    var FG = window.AFKFight || null;   // (fight3d.js: a class's own guard and blows, laid over DC3D's swing)
    // (a foe that is low, a wolf or a crocodile: how high it stands and how far off its skin is; null for any other - fight_low3d.js, measured once a foe)
    function lowFoe() {
      var FL = window.AFKFightLow; if (!FL || FL.off || !foe || !foe.ready || foe.walk || !alive(foe) || !hero) return null;
      if (foe.low === undefined) foe.low = FL.measure(foe.h.object3D); if (!foe.low) return null;
      var a = hero.h.object3D.position, b = foe.h.object3D.position; foe.low.x = b.x - foe.low.front - a.x; foe.low.z = b.z - a.z; return foe.low;
    }
    function heroStrike(off, special) {
      if (!hero || !hero.ready || !alive(hero)) return 0.15;
      var hq = hero.h.object3D.position, fq = foe && foe.ready ? foe.h.object3D.position : null;
      var own = FG && !off ? FG.strike(hero, special, fq ? Math.hypot(fq.x - hq.x, fq.z - hq.z) - figR(foe) * 0.3 : 0) : null;
      if (own != null) { if (Tm >= hero.busyTo) play(hero, 'attack'); hero.busyTo = Tm + FG.busy(hero); return own; }
      if (off && FG && FG.off2 && (own = FG.off2(hero, fq ? Math.hypot(fq.x - hq.x, fq.z - hq.z) - figR(foe) * 0.3 : 0)) != null) return own;   // (the left blade's own blow, over the right one's when that is under way: fight_hands3d.js)
      if (off && Tm < hero.busyTo) return 0.15;   // (the off-hand's quick stab during a main-hand swing: no clip of its own)
      if (Tm < hero.busyTo) return Math.max(0.05, hero.busyTo - Tm - 0.2);
      return play(hero, 'attack');
    }
    function petStrike() {
      if (!pet || !pet.ready || !alive(pet)) return 0.2;
      if (Tm < pet.busyTo) return Math.max(0.05, pet.busyTo - Tm - 0.2);
      var mo = MO ? MO.strike(pet, foe ? foe.h.object3D.position.distanceTo(pet.h.object3D.position) : 1) : null; if (mo != null) { pet.busyTo = Tm + MO.busy(pet); return mo; }
      return play(pet, pet.ghost && (pet.h.anims || []).indexOf('cast') >= 0 ? 'cast' : 'attack');
    }
    function heroShot(e) {
      var flight = 0.22, own = FG && hero && hero.ready && alive(hero) ? FG.strike(hero, e.special, 0, aimAt) : null, rel;   // (an archer's own shot, fight_bow3d.js)
      if (own != null) { if (Tm >= hero.busyTo) play(hero, 'attack'); hero.busyTo = Tm + own; rel = own; }
      else rel = Tm < (hero ? hero.busyTo : 0) ? 0.1 : play(hero, 'attack');
      later(Tm + rel, function () { fireArrow(flight, e.special === 'Aimed Shot'); });
      if (SN) SN.bow(rel, pan(hero));
      return rel + flight;
    }
    function aimAt(out) { if (!foe || !foe.ready || foe.dead) return false; var fp = foe.h.object3D.position; out.set(fp.x - figR(foe) * 0.4, figH(foe) * 0.55 + (foe.h.lift || 0) + (foe.wade ? fp.y : 0), fp.z); return true; }
    function fireArrow(dur, aimed) {
      if (!hero || !foe) return;
      // (the set's own arrow when the body brings one, else DC3D's)
      var a = null, own = hero.afkBody && hero.afkBody.shown.arrow || '';
      for (var i = 0; i < arrows.length; i++) if (!arrows[i].busy && arrows[i].own === own) { a = arrows[i]; break; }
      if (!a) { if (arrows.length >= 8) return; var g = own ? BODY.arrow(hero) : null; if (!g) { g = D3.projectile('arrow'); if (!g) return; g.scale.setScalar(1.2); } scene.add(g); a = { g: g, own: own }; arrows.push(a); }
      var hp = hero.h.object3D.position, fp = foe.h.object3D.position;
      a.busy = true; a.t0 = Tm; a.dur = dur; a.aimed = aimed; a.g.visible = true;
      a.from = new T.Vector3(hp.x + 0.25, figH(hero) * 0.66, hp.z);
      a.to = new T.Vector3(fp.x - figR(foe) * 0.4, figH(foe) * 0.55 + (foe.h.lift || 0) + (foe.wade ? fp.y : 0), fp.z);
      // (from the string she let go, on along its own line)
      var FB = window.AFKFightBow, len = FB ? FB.loose(hero, a.from, tmpV) : 0; a.straight = len > 0; if (len > 0) a.from.addScaledVector(tmpV, len / 2);
    }
    function updateArrows() {
      for (var i = 0; i < arrows.length; i++) {
        var a = arrows[i]; if (!a.busy) continue;
        var u = (Tm - a.t0) / a.dur;
        if (u >= 1) { a.busy = false; a.g.visible = false; continue; }
        var x = a.from.x + (a.to.x - a.from.x) * u, y = a.from.y + (a.to.y - a.from.y) * u + (a.straight ? 0 : Math.sin(u * Math.PI) * 0.08), z = a.from.z + (a.to.z - a.from.z) * u;
        a.g.position.set(x, y, z);
        tmpV.set(a.to.x - a.from.x, (a.to.y - a.from.y) + (a.straight ? 0 : Math.cos(u * Math.PI) * 0.25), a.to.z - a.from.z).normalize();
        D3.aim(a.g, tmpV);
        if (a.aimed) BU.burst(x, y, z, 0xffd878, 3, 0.2);
      }
    }
    function heroCast(e) {
      if (!hero || !foe || !hero.ready) return 0.4;
      var rel = FG ? FG.cast(hero, e.special) : null;   // (fight3d.js: his own cast; the spell gathers at the ember stone or the wand's tip and leaves it `rel` seconds from now)
      if (Tm >= hero.busyTo) play(hero, 'cast'); if (rel != null) { hero.busyTo = Tm + FG.busy(hero); rel = Math.max(0.06, rel); }
      var r = null, src = BODY && BODY.ember(hero, tmpS) ? (function (f) { return function (out) { return BODY.ember(f, out); }; })(hero) : null;   // (from the staff's ember stone when a set brings one)
      if (FX && foe.ready) r = e.hex ? FX.cast('curse', hero.h, foe.h, rel != null ? { src: src, charge: rel, pull: FG.info(hero).take === 'claw' } : null) : FX.cast('fireball', hero.h, foe.h, { fromHeight: figH(hero) * 0.8, src: src, charge: rel, size: rel != null && e.special === 'Cinderfall' ? 1.5 : 1 });
      var d = r ? r.hitAt : 0.45;
      if (SN) SN.cast(!!e.hex, d, e.special === 'Cinderfall', pan(hero), rel);
      if (e.special === 'Cinderfall') {
        var f = foe;
        later(Tm + d, function () {
          if (SN) SN.special('Cinderfall', pan(f), 0);
          if (FX && f && f.ready && !f.dead) FX.cast('rage', f.h, null, { duration: 1.3 });
          var p = at(f, 0.5); if (p) { BU.burst(p.x, p.y, p.z, 0xff7a20, 60, 1.4); BU.burst(p.x, 0.1, p.z, 0xffc060, 30, 0.9); }
          shake = Math.max(shake, 7);
        });
      }
      return d;
    }
    // a frame of a figure that fights: DC3D's pose, its own motion over it
    // a foe's foot comes down: heard then. Many feet are each softer than two, what is big is louder, a foot set anew in the fight is only just heard
    if (MO) MO.onfoot = function (f) {
      if (!SN || f !== foe || !f.ready || f.gait === 0) return; var ago = Tm - (f.trod == null ? -9 : f.trod); if (ago < 0.09) return; f.trod = Tm;
      SN.step(f.v, ctx.zone, pan(f), { k: Math.max(0.55, Math.min(1.25, 0.6 + 0.45 * (f.h.height || 0.8))) * Math.max(0.45, Math.min(1, Math.sqrt(ago / 0.3))) * (f.walk ? 1 : 0.4), h: f.h.height || 0.8 });
    };
    function moved(f, dt, walking) { if (FS) FS.tend(f, FSENV); if (MO) { MO.undo(f); MO.on(f, walking); } f.h.update(dt); if (MO) MO.pose(f, dt); if (f.octo) OC.after(f, dt); if (FS) FS.move(f, dt); }
    function foeStrike() {
      if (!foe || !foe.ready || !alive(foe) || foe.walk) return 0.1;
      if (Tm < foe.busyTo) return 0.1;
      var mo = MO ? MO.strike(foe, hero ? Math.hypot(foe.h.object3D.position.x - hero.h.object3D.position.x, foe.h.object3D.position.z - hero.h.object3D.position.z) : 1) : null; if (mo != null) { foe.busyTo = Tm + MO.busy(foe); return mo; }   // (foe3d.js: its own blow)
      var an = foe.h.anims || [], clip = an.indexOf('breath') >= 0 && Math.random() < 0.25 ? 'breath' : 'attack';
      return play(foe, clip);
    }
    function blowAt(who, e) { var Lw = last[who]; return Lw && Math.abs(Lw.t - e.t) < 1e-6 ? Math.max(Tm, Lw.at) : Tm; }
    function showHit(e) {
      var tgt = e.target === 'foe' ? foe : hero;
      if (!tgt || tgt.dead) return;
      var p = at(tgt, 0.72);
      if (SN) SN.hit(e, e.hand === 'pet' || e.hand === 'spirit' || e.hand === 'breath' ? e.hand : e.target === 'foe' && last.hero && last.hero.how || 'strike', (e.target === 'foe' ? tgt : foe || tgt).v, heard(), pan(tgt));
      if (e.type === 'miss') { float(p, 'Miss', 'miss'); return; }
      var big = e.type === 'crit';
      if (e.target === 'foe') {
        var cls = big ? 'crit' : e.hand === 'off' ? 'dmg off' : e.hand === 'pet' || e.hand === 'spirit' ? 'dmg pet' : e.hand === 'breath' ? 'dmg breath' : 'dmg';
        float(p, big ? e.amount + '!' : String(e.amount), cls);
        var bp = at(tgt, 0.55); BU.burst(bp.x - figR(tgt) * 0.3, bp.y, bp.z + 0.1, tgt.undead ? 0xbdb6a0 : 0x8a1010, big ? 26 : 12, big ? 1.1 : 0.7);
        if (big) shake = Math.max(shake, 5);
      } else {
        float(p, (e.type === 'block' ? 'Blocked ' : '-') + e.amount, e.type === 'block' ? 'block' : 'hurt');
        if (e.veil > 0) float(at(tgt, 0.95), 'Veil -' + Math.round(e.veil) + ' mana', 'veil', { jx: 0.2 });
        if (e.ward > 0) float(at(tgt, 0.95), 'Ward -' + e.ward, 'ward', { jx: -0.2 });
        var hp2 = at(tgt, 0.6); BU.burst(hp2.x + 0.12, hp2.y, hp2.z + 0.1, e.type === 'block' ? 0xffe8b0 : 0x8a1010, e.type === 'block' ? 14 : 10, 0.7);
        if (FX && e.ward > 0 && hero && hero.ready) FX.hit(hero.h, foe ? foe.h : null);
      }
      if (tgt.ready && alive(tgt) && Tm - tgt.flashAt > 0.25) { tgt.flashAt = Tm; tgt.h.play('hurt', { strength: big ? 1 : 0.7 }); }
    }
    // a heal: the number in green over the hero and, like a special's callout, what healed (food, draught, Mending Light,
    // Vow of Mercy, Soul Siphon, rest); sources that fire often name themselves at most every few seconds
    var healSaid = {};
    function healFx(amount, label, o2) {
      if (!hero) return;
      o2 = o2 || {};
      var n = amount >= 1 ? ' +' + Math.round(amount) : '';
      if (label && (!o2.every || !healSaid[label] || Tm - healSaid[label] > o2.every)) {
        // one line, name and amount, a little below the specials' callouts (those sit at the shoulder, toward the foe)
        healSaid[label] = Tm;
        var hp0 = at(hero, 0.74); if (hp0) { hp0.x += 0.1; float(hp0, label + n, 'call heal' + (o2.small ? ' small' : ''), { jx: 0, life: 1.6, rise: 30 }); }
      } else if (n) float(at(hero, 0.8), n.slice(1), 'heal' + (o2.small ? ' small' : ''), o2.small ? { jx: -0.1 } : null);
      if (!o2.quiet && FX && hero.ready && alive(hero)) FX.cast('heal', hero.h, hero.h);
      if (SN && !o2.quiet && !o2.mute) SN.heal(pan(hero));
    }

    // ------------------------------------------------------------- events
    function onEvent(e) {
      counts[e.type] = (counts[e.type] || 0) + 1;
      var d, f;
      switch (e.type) {
        case 'spawn':
          spawnFoe(e.foe, true);
          if (e.foe.rare) {
            counts.rareSeen = (counts.rareSeen || 0) + 1;
            banner('A rare beast appears', e.foe.title || e.foe.name, 'rare');
            if (SN) SN.rareCall(0.5);
            var rp = { x: foeX(foe || { h: { height: 0 } }) + 2.6, y: 0.4, z: 0 }; BU.burst(rp.x, rp.y, rp.z, 0xc8a8ff, 40, 1.0);
          }
          break;
        case 'approach': if (foe && foe.walk) foe.walk.dur = Math.max(0.5, e.dur - 0.2); break;
        case 'engage': if (foe && foe.walk) { foe.walk = null; foe.x = foeX(foe); if (foe.ready && alive(foe)) foe.h.play('idle'); } break;
        case 'swing':
          if (e.who === 'hero') {
            if (e.hand === 'pet' || e.hand === 'spirit') { d = petStrike(); last.hero = { t: e.t, at: Tm + d }; break; }
            if (e.hand === 'breath') { d = 0.25; last.hero = { t: e.t, at: Tm + d }; break; }
            d = e.hand === 'shot' ? heroShot(e) : heroStrike(e.hand === 'off', e.special);
            if (SN && e.hand !== 'shot') SN.swing(cls(), d, pan(hero), e.hand === 'off');
            last.hero = { t: e.t, at: Tm + d, how: e.hand === 'shot' ? 'shot' : 'strike' };
          } else { d = foeStrike(); if (SN && foe) SN.foeSwing(foe.v, d, pan(foe)); last.foe = { t: e.t, at: Tm + d }; }
          break;
        case 'cast': d = heroCast(e); last.hero = { t: e.t, at: Tm + d, how: e.hex ? 'hex' : 'cast' }; break;
        case 'special': special(e); break;
        case 'hit': case 'crit': case 'miss': case 'block':
          if (FG && (e.target === 'hero' || e.type === 'miss' && e.who === 'foe')) FG.react(hero, e.type === 'block' ? 'block' : e.type === 'miss' ? 'dodge' : 'hurt', blowAt(e.who, e) - Tm);
          if (MO && foe && (e.target === 'foe' || e.type === 'miss' && e.who === 'hero')) MO.react(foe, e.type, blowAt('hero', e) - Tm, Math.min(1, (e.amount || 0) / Math.max(1, foe.v && foe.v.maxHp || 1) * 4));
          (function (ev) { later(blowAt(ev.who, ev) + (ev.hand === 'breath' ? (breathIn(ev) && 0.6) : 0), function () { showHit(ev); }); })(e);
          break;
        case 'stagger': f = foe; if (MO && f) MO.react(f, 'stagger', blowAt('hero', e) - Tm, 1); later(blowAt('hero', e) + 0.05, function () { float(at(f, 1.0), 'Staggered', 'call small'); }); break;
        case 'bleed': f = foe; if (f) { float(at(f, 0.6), String(e.amount), 'bleed'); var bp = at(f, 0.45); BU.burst(bp.x, bp.y, bp.z + 0.1, 0x9a0808, 8, 0.4); } break;
        case 'dot':
          f = foe;
          if (f) { float(at(f, 0.62), String(e.amount), 'hex'); var hp3 = at(f, 0.5); BU.burst(hp3.x, hp3.y, hp3.z + 0.1, 0x9a5aff, 8, 0.4); }
          if (e.heal >= 1 && hero) healFx(e.heal, 'Soul Siphon', { small: true, every: 4, quiet: true });
          break;
        case 'eat': healFx(e.amount, (o.text ? o.text(e) : null) || 'Food', { mute: true }); if (SN) SN.play('eat', { pan: pan(hero) }); break;
        case 'drink':
          healFx(e.amount, (o.text ? o.text(e) : null) || 'Healing draught', { mute: true });
          if (SN) SN.play('drink', { pan: pan(hero) });
          var pp = at(hero, 0.7); if (pp) BU.burst(pp.x + 0.1, pp.y, pp.z, 0xff5a6a, 18, 0.5);
          break;
        case 'heal': healFx(e.amount, e.source || 'Healed', e.source === 'Vow of Mercy' ? { every: 4, small: true, quiet: true } : null); break;
        case 'rest': if (e.amount >= 1) later((last.death || Tm) + 1.1, function () { healFx(e.amount, 'Rest', { quiet: true }); }); break;
        case 'ward':
          if (FX && hero && hero.ready && alive(hero)) FX.cast('shield', hero.h, hero.h, { duration: 6 });
          if (SN) SN.special('Aegis', pan(hero));
          float(at(hero, 1.0), 'Ward ' + e.amount, 'ward', { jx: 0, rise: 30 });
          break;
        case 'sunder': f = foe; later(blowAt('hero', e) + 0.1, function () { float(at(f, 1.05), 'Armour sundered', 'call small'); var p = at(f, 0.5); if (p) BU.burst(p.x, p.y, p.z, 0xd8d8d8, 22, 1.0); }); break;
        case 'buff': if (SN) SN.play('drink', { pan: pan(hero) }); if (hero) { float(at(hero, 1.05), (o.text ? o.text(e) : null) || 'Elixir', 'gain', { jx: 0, life: 1.8 }); var bp2 = at(hero, 0.5); BU.burst(bp2.x, bp2.y, bp2.z, 0xffd060, 30, 0.8); } break;
        case 'collect':
          later((last.death || Tm) + 1.0, function () {
            if (SN) SN.play('find');
            banner(e.first ? 'New for your collection' : 'Found again', (o.text ? o.text(e) : null) || e.name || '', 'coll');
          });
          break;
        case 'foeDeath':
          f = foe; deadKey = foeKey(e.foe);
          d = blowAt('hero', e);
          last.death = d;
          later(d + 0.04, function () { if (SN && f && !f.dead) SN.foeDeath(f.v, pan(f)); killFoe(f); });
          if (e.foe && e.foe.rare) later(d + 0.5, function () { banner('Rare beast slain', e.foe.title || e.foe.name, 'rare'); });
          break;
        case 'xp': later((last.death || Tm) + 0.35, function () { float(at(hero, 1.05), '+' + e.amount + ' XP', 'xp', { jx: 0 }); }); break;
        case 'levelUp':
          later((last.death || Tm) + 0.7, function () {
            banner('Level ' + e.level, 'Your hero grows stronger', 'lvl');
            if (SN) SN.play('level');
            if (FX && hero && hero.ready && alive(hero)) FX.cast('smite', hero.h, hero.h);
            var p = at(hero, 0.1); if (p) BU.burst(p.x, 0.1, p.z, 0xffd27a, 50, 1.2);
          });
          break;
        case 'loot':
          (function (ev, cf, when) {
            later(when + 0.6, function () {
              var p = cf ? { x: cf.h.object3D.position.x, y: 0.55, z: cf.h.object3D.position.z } : at(hero, 1);
              if (ev.coins) float(p, '+' + ev.coins + ' coins', 'coin', { jx: -0.1 });
              if (SN && ev.coins) SN.play('coins', { pan: 0.2, gain: 0.8 });
              if (SN && ev.item) SN.play(ev.item.fam === 'metal' || /sword|dagger|mace|hammer|axe|ring|amulet/.test(ev.item.base) ? 'get_metal' : 'get_soft', { pan: 0.2, delay: 0.5 });
              var gl = o.text ? o.text({ type: 'lootGoods', goods: ev.goods, goodsList: ev.goodsList, ess: ev.ess }) : null;
              if (gl) later(Tm + 0.25, function () { float(p, gl, 'gain', { jx: 0.15, dy: -24 }); });
              if (ev.item) later(Tm + 0.5, function () { float(p, ev.item.name + (ev.item.to === 'worn' ? ' (worn)' : ev.item.to === 'salvaged' ? ' (salvaged)' : ''), 'item r' + ev.item.rar, { life: 2.2, rise: 60, jx: 0 }); BU.burst(p.x, 0.3, p.z, 0xffe7a0, 24, 0.8); });
            });
          })(e, corpses[corpses.length - 1] || null, last.death || Tm);
          break;
        case 'heroDefeat':
          d = blowAt('foe', e);
          later(d + 0.05, function () { heroDie(); });
          break;
        case 'recover': riseAt = Tm + Math.max(1, e.dur - 1.0); break;
        case 'gatherStart': case 'craftStart': workPeriod = e.dur; if (WK) WK.cycle(e.dur); break;
        case 'gather': case 'craft':
          (function (ev) {
            var s = o.text ? o.text(ev) : null;
            var p = station ? { x: station.x, y: 0.7, z: station.z } : ctx.trade === 'fishing' ? { x: FISH.x, y: 0.5, z: FISH.z } : ctx.mode === 'work' ? { x: 0.8, y: 0.75, z: 0.1 } : workAnchor() || at(hero, 1.0);
            if (s) float(p, s, ev.burnt ? 'miss' : ev.item ? 'item r' + ev.item.rar : 'gain', { life: ev.item ? 2.0 : 1.4, jx: 0 });
          })(e);
          break;
        case 'tradeLevel': if (SN) SN.play('level', { gain: 0.7, rate: 1.12 }); banner((o.text ? o.text(e) : e.trade) || e.trade, 'Level ' + e.level, 'trade'); break;
      }
    }
    // Dragon Breath with a class's own blows: after the first blow has landed, not with it (0: at once, as it was)
    function breathIn(e) { return FG && FG.owns(hero, 'Smite') && alive(foe) ? blowAt('hero', e) - Tm + 0.42 : 0; }
    function special(e) {
      var n = e.name;
      if (n === 'Bleed') { if (foe) float(at(foe, 1.08), 'Bleeding', 'call small red'); return; }
      // (the callout between the two, at the hero's shoulder: over the head it ran into the bars on a near camera; Mending Light's name comes with its amount, healFx)
      var hp0 = n === 'Mending Light' ? null : at(hero, 0.92); if (hp0) { hp0.x += 0.5; float(hp0, n, 'call', { jx: 0, life: 1.4, rise: 26 }); }
      var f = foe;
      var slam = FG && FG.owns(hero, n) ? blowAt('hero', e) - Tm : 0.17;   // (its own blow: when the shield lands)
      if (SN && n !== 'Aegis') SN.special(n, pan(n === 'Dragon Breath' ? hero : f), n === 'Smite' && !(FG && FG.owns(hero, n)) ? 0.1 : n === 'Dragon Breath' ? breathIn(e) : slam);
      // (a shaft of light takes 0.22 s to come down: with a blow of his own it lands as the weapon does)
      if (n === 'Judgement' && FG && FG.owns(hero, n)) later(Tm + Math.max(0, slam - 0.22), function () { if (FX && f && f.ready && !f.dead && alive(hero)) FX.cast('smite', f.h, null); });
      if (n === 'Shield Slam' || n === 'Judgement' || n === 'Sundering Blow') {
        later(Tm + slam, function () {
          var own = (n === 'Shield Slam' || n === 'Sundering Blow') && FG && FG.owns(hero, n) && at(hero, 0.6);   // (the blow is the shield's or the axe's: the light is where it lands, not over his head)
          if (own) { var tf = foe ? at(foe, 0.5) : own; BU.burst(own.x * 0.45 + tf.x * 0.55, n === 'Sundering Blow' ? tf.y : own.y, own.z * 0.6 + tf.z * 0.4, 0xffe2a0, 26, 1.1); if (n === 'Sundering Blow') { BU.burst(tf.x - 0.12, 0.06, tf.z + 0.1, 0xb09a78, 44, 1.5); BU.burst(tf.x - 0.12, tf.y, tf.z + 0.1, 0xffb060, 30, 1.6); } }
          else if (n === 'Judgement' && FG && FG.owns(hero, n)) { /* (its light is on its way) */ }
          else if (FX && hero && hero.ready && alive(hero)) FX.cast(n === 'Judgement' ? 'smite' : 'warcry', n === 'Judgement' && f ? f.h : hero.h, null);
          shake = Math.max(shake, 6);
          var p = at(f, 0.5); if (p) BU.burst(p.x - 0.2, p.y, p.z, n === 'Judgement' ? 0xfff6c8 : 0xfff0c0, 30, 1.2);
        });
      } else if (n === 'Smite') {
        later(Tm + (FG && FG.owns(hero, n) ? Math.max(0, slam - 0.22) : 0), function () { if (FX && f && f.ready && !f.dead) FX.cast('smite', f.h, f.h); });
      } else if (n === 'Opening Strike') {
        if (FX && hero && hero.ready && f && f.ready) FX.cast('backstab', hero.h, f.h);
      } else if (n === 'Aimed Shot') {
        var p = at(hero, 0.7); if (p) BU.burst(p.x + 0.2, p.y, p.z, 0xffe08a, 16, 0.5);
      } else if (n === 'Dragon Breath') {
        var brt = breathIn(e); if (brt && FG) FG.react(hero, 'breath', brt);
        later(Tm + brt, function () {
          if (FX && hero && hero.ready && f && f.ready) FX.cast('fireball', hero.h, f.h, { fromHeight: figH(hero) * 0.85 });
          var hb = at(hero, 0.85); if (hb) BU.burst(hb.x + 0.2, hb.y, hb.z, 0xff8a30, 34, 1.1);
        });
      } else if (n === 'Mending Light') {
        if (FG && FG.info(hero)) FG.react(hero, 'raise', 0);   // (the lantern held up high)
        if (FX && hero && hero.ready) FX.cast('smite', hero.h, hero.h);
      } else if (n === 'Aegis') {
        shake = Math.max(shake, 3);
      }
    }
    function heroDie() {
      if (!hero) return; heroDown = true;
      if (SN && !ctx.preview) SN.heroDeath(cls(), pan(hero));
      if (hero.ready) { hero.h.play('death', { dmg: 5, maxHp: 10 }); hero.busyTo = Tm + 1e9; }
      else hero.onReady = function () { if (heroDown) { hero.h.play('death', { dmg: 5, maxHp: 10 }); hero.busyTo = Tm + 1e9; } };
      if (foe) removeFoe(false);
      float(at(hero, 0.9), 'Defeated', 'call red', { jx: 0, life: 2.4, rise: 20 });
    }
    function heroRise() {
      heroDown = false; riseAt = 0; if (!hero) return;
      hero.onReady = null;
      if (hero.ready) { hero.h.reset(); hero.busyTo = Tm + hero.h.play('spawn'); hero.h.object3D.traverse(function (m) { if (m.isMesh) m.castShadow = true; }); }
    }

    // ------------------------------------------------------------- sync with view()
    function sync(v) {
      phase = v.phase;
      if (ctx.mode === 'fight' && !ctx.preview) {
        if (v.foe && v.foe.hp > 0 && (!foe || foe.key !== foeKey(v.foe)) && foeKey(v.foe) !== deadKey) spawnFoe(v.foe, v.phase === 'approach');
        // (the foe gone from the rules with no event seen - a step taken without the scene: it died, or it won and leaves)
        if (!v.foe && foe && !foe.walk) { if (v.phase === 'rest' || v.phase === 'loot') killFoe(foe); else removeFoe(false); }
      } else if (foe) removeFoe(true);
      if (v.phase === 'recover' && !heroDown && !sched.length && !ctx.preview) heroDie();
      if ((v.phase !== 'recover' || ctx.preview) && heroDown && !sched.length) heroRise();
    }

    // ------------------------------------------------------------- camera
    function petShown() { return !!(pet && ctx.mode === 'fight' && !pet.dead); }
    // (the kitchen, the still room: a place of cookery3d.js is shown)
    function cookery() { return ctx.mode === 'work' && (region === 'afkKitchen' || region === 'afkStill'); }
    var safeY0 = SAFE.y0, phone = false;
    function subjects() {
      var list = [];
      var hp = heroPos();
      list.push({ x: hp.x, z: hp.z, H: figH(hero) + 0.12 + (cookery() || phone ? hp.lift || 0 : 0), r: 0.32 });   // (the kitchen and the still room, and any place on a phone: a short hero on the chest whole in the picture)
      if (ctx.mode === 'fight') {
        var f = foe || corpses.filter(function (c) { return c.dying; }).pop();
        var fx = f ? foeX(f) : 1.6;
        list.push({ x: fx, z: 0, H: f ? figH(f) + (f.h.lift || 0) : 0.8, r: f ? figR(f) : 0.35 });
        if (petShown()) list.push({ x: PET_POS.x, z: PET_POS.z, H: figH(pet) + (pet.h.lift || 0), r: figR(pet) });
      } else if (ctx.trade === 'fishing') {
        list.push({ x: FISH.x, z: FISH.z, H: 0.3, r: 0.3 });
      } else if (ctx.trade === 'woodcutting') {
        list.push({ x: 1.05, z: -0.15, H: 1.1, r: 0.4 });
      } else list.push({ x: station ? station.x + (station.r ? station.r - 0.45 : 0) : 0.9, z: station ? station.z : 0.1, H: 0.7, r: station && station.r || 0.45 });
      return list;
    }
    // a short hero at a high station (work3d's `step`: a Halfling at the brazier) stands on the camp's flat-lidded travel chest (DC3D's
    // own iron-bound one, in its own proportions for a Halfling or a Gnome, its lid `lift` up; a Dwarf's low step is a flatter one)
    var stepBox = null;
    function stepAt(hp) {
      if (hp && hp.box) hp = hp.box;   // (walk3d.js: it stands where he will step up, before he is there)
      var on = !!(hp && hp.lift > 0);
      if (on && !stepBox && D3.scenery && D3.scenery.prop) {
        var g = D3.scenery.prop('lchest', 3); if (g) {
          var bb = new T.Box3().setFromObject(g), w = new T.Group(); w.name = 'afkStep'; w.add(g);
          g.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
          w.userData.h = Math.max(1e-3, bb.max.y - bb.min.y); w.userData.w = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
          w.traverse(function (m) { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
          scene.add(w); stepBox = w;
        }
      }
      if (!stepBox) return;
      stepBox.visible = on;
      if (on) {
        // (as high as the lift; no smaller than holds the feet: 0.28 across)
        var k = hp.lift / stepBox.userData.h, kw = Math.max(k, 0.28 / stepBox.userData.w);
        stepBox.scale.set(kw, k, kw); stepBox.position.set(hp.x, 0, hp.z); stepBox.rotation.y = hp.rot;
      }
    }
    function heroPos() {
      if (inPlace()) return PL.heroStep(0) || { x: 0, z: 0, rot: 0, hide: true };
      if (working()) { var wp = WK.place(ctx.trade, station, Math.PI / 2 - FACE, WK.sizeOf(hero)); if (wp) return wp; }
      if (ctx.mode === 'work' && ctx.trade === 'fishing') return { x: FISH_STAND.x, z: FISH_STAND.z, rot: Math.atan2(FISH.x - FISH_STAND.x, FISH.z - FISH_STAND.z) };
      return { x: 0, z: HERO_Z, rot: Math.PI / 2 - FACE };
    }
    function camAt(c, D) {
      var yaw = c.yaw, cp = Math.cos(PITCH);
      cam.position.set(c.cx + Math.sin(yaw) * D * cp, c.ly + D * Math.sin(PITCH), c.cz + Math.cos(yaw) * D * cp);
      cam.lookAt(c.cx, c.ly, c.cz);
      cam.updateMatrixWorld(true);
    }
    function fits(c, D, S) {
      camAt(c, D);
      for (var i = 0; i < S.length; i++) {
        var s = S[i];
        var pts = [[s.x - s.r, 0, s.z + s.r * 0.6], [s.x + s.r, 0, s.z + s.r * 0.6], [s.x - s.r, s.H, s.z], [s.x + s.r, s.H, s.z]];
        for (var j = 0; j < 4; j++) {
          tmpV.set(pts[j][0], pts[j][1], pts[j][2]).project(cam);
          var X = (tmpV.x + 1) / 2, Y = (1 - tmpV.y) / 2;
          if (X < SAFE.x0 || X > SAFE.x1 || Y < safeY0 || Y > SAFE.y1) return false;
        }
      }
      return true;
    }
    // the camera's place for these subjects: all of them inside the safe area, as near as that allows
    function frameOf(S) {
      var x0 = 1e9, x1 = -1e9, z = 0, H = 0;
      for (var i = 0; i < S.length; i++) { x0 = Math.min(x0, S[i].x - S[i].r); x1 = Math.max(x1, S[i].x + S[i].r); z += S[i].z; H = Math.max(H, S[i].H); }
      var want = { cx: (x0 + x1) / 2, cz: z / S.length, ly: Math.min(H, 1.6) * (0.42 + 1.1 * (safeY0 - SAFE.y0)), yaw: 0.1 + 0.07 * Math.sin(Tm * 0.11) };
      var lo = 1.4, hi = 40;
      var near = function () {
        lo = 1.4; hi = 40; if (fits(want, lo, S)) return lo;
        for (var k = 0; k < 16; k++) { var m = (lo + hi) / 2; if (fits(want, m, S)) hi = m; else lo = m; }
        return hi;
      };
      want.D = near();
      // (a phone: the figures are set in the middle of what the cards leave free, so that they can stand as near as it allows)
      if (phone) for (var n = 0; n < 3; n++) {
        camAt(want, want.D); var a0 = 1e9, a1 = -1e9;
        for (i = 0; i < S.length; i++) { a1 = Math.max(a1, (1 - tmpV.set(S[i].x, 0, S[i].z + S[i].r * 0.6).project(cam).y) / 2); a0 = Math.min(a0, (1 - tmpV.set(S[i].x, S[i].H, S[i].z).project(cam).y) / 2); }
        want.ly -= ((a0 + a1) / 2 - (safeY0 + SAFE.y1) / 2) * 2 * want.D * Math.tan(FOV * Math.PI / 360); want.D = near();
      }
      return want;
    }
    function camUpdate(dt) {
      var w = box.clientWidth, h = box.clientHeight;
      if (inPlace() && !camHold) return PL.camera(dt, cam, w, h, FOV, (o.free && o.free()) || { x0: 0.05, x1: 0.95, y0: 0.05, y1: 0.95 });
      cam.aspect = w / Math.max(1, h); cam.fov = FOV; cam.updateProjectionMatrix();
      // (on a phone the head stays under the cards that lie along the top)
      phone = w < 560; var fr = phone && o.free && o.free(); safeY0 = fr ? Math.max(SAFE.y0, fr.y0 + 0.01) : SAFE.y0;
      var want = frameOf(subjects()), a = 2.2;
      // what is big comes in from outside the picture: the camera starts as near as it stands between two fights and draws back with its steps
      if (foe && foe.walk && ctx.mode === 'fight') {
        var S0 = subjects(), tight; S0[1] = { x: 1.6, z: 0, H: 0.8, r: 0.35 }; tight = frameOf(S0);
        if (tight.D * 1.15 < want.D) { var u = Math.max(0, Math.min(1, (Tm - foe.walk.t0) / foe.walk.dur / 0.9)); u = u * u * (3 - 2 * u); ['cx', 'cz', 'ly', 'D'].forEach(function (k) { want[k] = tight[k] + (want[k] - tight[k]) * u; }); a = 5; }
      }
      if (!camS) camS = { cx: want.cx, cz: want.cz, ly: want.ly, D: want.D, yaw: want.yaw };
      a = 1 - Math.exp(-dt * a);
      camS.cx += (want.cx - camS.cx) * a; camS.cz += (want.cz - camS.cz) * a; camS.ly += (want.ly - camS.ly) * a; camS.D += (want.D - camS.D) * a; camS.yaw = want.yaw;
      if (camHold) { camAt(camHold, camHold.D); return camHold; }
      // a slow breath in and out
      camAt(camS, camS.D * (1 + 0.015 * Math.sin(Tm * 0.23)));
      if (shake > 0.3) { cam.position.x += (Math.random() - 0.5) * shake * 0.004 * camS.D; cam.position.y += (Math.random() - 0.5) * shake * 0.004 * camS.D; cam.updateMatrixWorld(true); }
      shake *= Math.exp(-dt * 12);
      return camS;
    }

    // ------------------------------------------------------------- elite / rare ring
    function eliteRing() {
      var want = foe && (foe.elite || foe.rare) && !foe.walk && foe.ready && alive(foe);
      if (want && !ering) {
        var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d');
        var g = x.createRadialGradient(64, 64, 30, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.2)'); g.addColorStop(0.78, 'rgba(255,255,255,1)'); g.addColorStop(0.86, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        var geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
        ering = new T.Mesh(geo, new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: 0xffa040, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
        ering.renderOrder = 1; scene.add(ering);
      }
      if (!ering) return;
      ering.visible = !!want; if (!want) return;
      ering.material.color.setHex(foe.rare ? 0xb890ff : 0xffa040);
      var r = Math.max(0.7, figR(foe) * 2.2 + 0.35); ering.scale.set(r, 1, r);
      var on = FD && FD.k > 0 ? FD.at(foe.h.object3D.position.x, 0) : 0; ering.renderOrder = on ? 3 : 1;   // (on the water while there is some)
      ering.position.set(foe.h.object3D.position.x, on ? on + 0.04 : 0.02, 0);
      ering.material.opacity = 0.7 + Math.sin(Tm * 2.2) * 0.15;
    }

    // ------------------------------------------------------------- the sea over the fighting ground (SHALLOWS; coast3d.js has the water)
    var FD = window.AFKCoast && window.AFKCoast.flood || null, tmpF = new T.Vector3();
    // it follows from the foe that is there: in with one that swims, out again when another comes, when the place is left at once
    function flood(dt) {
      if (!FD) return; var here = ctx.mode === 'fight' && SHALLOWS[ctx.zone], c = null, i;
      if (!here) { if (FD.k || FD.wet) FD.snap(0); return; }
      if (foe && !foe.wade) FD.to = 0;
      else { for (i = 0; i < corpses.length; i++) if (corpses[i].wade) c = corpses[i]; if (foe || c) { FD.to = 1; wetAt = Tm; } else if (Tm - wetAt > (heroDown ? 0.8 : 6) || ctx.preview) FD.to = 0; }
      if (FD.to && FD.k < 1 && (!SC || !SC.ready || Tm - ctxAt < 0.4) && !(foe && foe.walk)) FD.snap(1);   // (come back in the middle of such a fight: it has been in all the while)
      FD.step(dt); if (pet && pet.ghost && pet.ready && pet.over !== (FD.k > 0)) { pet.over = FD.k > 0; pet.h.object3D.traverse(function (m) { if (m.isMesh) m.renderOrder = pet.over ? 3 : 0; }); }   // (see-through: drawn after the water, or it is painted over)
      if (FD.k > 0) BU.points.renderOrder = 3; else if (BU.points.renderOrder) BU.points.renderOrder = 0;   // (drops are seen before the water, not through it)
    }
    // how high it swims: low, its back out; up out of the water in its blow; fig.breach 0..1 is read by its motion too (foe_odd3d.js)
    function wade(f, dt) {
      var w = f.wade, o = f.h.object3D, W = FD ? FD.at(o.position.x, 0) : 0, m = MO && !f.dying ? MO.info(f) : null, b = 0; if (!FD) return;
      if (f.dying) { f.dip += (w.dead + W - FD.LEVEL - f.dip) * (1 - Math.exp(-dt * 3)); o.position.y = f.dip; return; }
      if (m && m.kind === 'fish') b = Math.max(m.s || 0, 0.25 * (m.g || 0)); var was = f.breach || 0; f.breach = b;
      f.dip = -w.sink * (1 - 0.62 * b * Math.max(0.55, Math.min(1, figH(hero) / 0.86))) + (W - FD.LEVEL) * (FD.k > 0.4 ? 1 : 0) * (1 - b); o.position.y = f.dip; o.position.x += (w.near || 0) * b;   // (its lunge is as long as ever: it would go through the hero from so near)
      if (!f.ready || FD.k < 0.3) return; var hx = o.position.x - w.len * 1.5, k = w.len / 0.5;
      if (b > 0.3 && was <= 0.3) { FD.splash(hx + 0.15 * k, 0.1, 0.55 + 0.5 * k); f.stir = 1; }
      if (b < 0.45 && was >= 0.45) { FD.splash(hx, 0.1, 0.5 + 0.4 * k); f.stir = 1; }
    }
    // what stands in it, for the foam and the rings
    function stirs(dt) {
      if (!FD || !(FD.k > 0)) return; var i, L = hero && hero.ready && hero.h.e && hero.h.e.rig && hero.h.e.rig.legs || [], sz = figH(hero) / 0.9;
      for (i = 0; i < 2; i++) { var a = L[i] && L[i].ankle, kn = L[i] && L[i].knee; if (!a || !kn || heroDown) { FD.none(i); continue; } a.getWorldPosition(tmpF); var ax = tmpF.x, ay = tmpF.y, az = tmpF.z; kn.getWorldPosition(tmpF); var u = Math.max(0, Math.min(1, (FD.LEVEL - ay) / Math.max(0.02, tmpF.y - ay))), x = ax + (tmpF.x - ax) * u, z = az + (tmpF.z - az) * u;
        var q = stirs[i] || (stirs[i] = { x: x, z: z, v: 0 }), v = dt > 0 ? Math.hypot(x - q.x, z - q.z) / dt : 0; q.x = x; q.z = z; q.v += (Math.min(1, v * 1.2) - q.v) * (1 - Math.exp(-dt * 5)); FD.body(i, x, z, 0.055 * sz, 0.055 * sz, 0, 0.12 + 0.6 * q.v, 0); }
      var f = foe && foe.ready ? foe : corpses.filter(function (c) { return c.ready && !c.dead; }).pop();
      if (f) { var o = f.h.object3D, w = f.wade; f.stir = (f.stir || 0) * Math.exp(-dt * 1.6); var sp = f.walk && w ? 1 : 0; f.wake = (f.wake || 0) + (sp - (f.wake || 0)) * (1 - Math.exp(-dt * 2.2));
        tmpF.copy(o.position); if (f.dying && w && f.h.e && f.h.e.rig && f.h.e.rig.body) f.h.e.rig.body.getWorldPosition(tmpF);   // (a fall may carry it a good way: DC3D's)
        FD.body(2, tmpF.x, tmpF.z, w ? w.len : figR(f) * 0.6, w ? w.wid : figR(f) * 0.45, w ? o.rotation.y + Math.PI / 2 : 0, Math.min(1, 0.2 + 0.8 * f.stir + 0.5 * f.wake), w ? f.wake : 0); } else FD.none(2);
      if (petShown() && pet.ready && !pet.ghost && figH(pet) + (pet.h.lift || 0) > 0 && (pet.h.lift || 0) < 0.2) FD.body(3, PET_POS.x, PET_POS.z, figR(pet) * 0.75, figR(pet) * 0.4, 0, 0.18, 0); else FD.none(3);
    }

    // ------------------------------------------------------------- frame
    var lay = { w: 0, h: 0, pr: 0 };
    // long work (a step of a body, of a place's build, a picture sent) is not piled up in one frame: `busy()` once this frame has had its share, or
    // the page was held up since the last one (DC3D making a figure); never more than three frames in a row, so nothing waits for ever on a slow machine
    var wk = { t0: 0, end: 0, gap: 4, late: 0, row: 0 };
    function busy() { return wk.late > 0 || performance.now() - wk.t0 > 12; }
    function begin() {
      var t = performance.now(), g = wk.end ? t - wk.end : 0; wk.late = g > 14 && g > wk.gap * 2.5 && wk.row < 3 ? g : 0; wk.row = wk.late ? wk.row + 1 : 0;
      wk.gap += (Math.min(g, 50) - wk.gap) * 0.1; wk.t0 = t; if (window.AFKPics) window.AFKPics.frame(wk.late > 0);
    }
    function frame(dt) {
      if (disposed) return false;
      dt = Math.min(0.25, Math.max(0, dt)); begin();
      Tm += dt;
      var w = box.clientWidth, h = box.clientHeight, pr = Math.min(2, window.devicePixelRatio || 1);
      if (w < 10 || h < 10) return false;
      if (w !== lay.w || h !== lay.h || pr !== lay.pr) { lay.w = w; lay.h = h; lay.pr = pr; R.setPixelRatio(pr); R.setSize(w, h, false); }
      // what is due
      if (sched.length) {
        sched.sort(function (a, b) { return a.at - b.at; });
        while (sched.length && sched[0].at <= Tm) { var s = sched.shift(); try { s.fn(); } catch (e) { console.warn('scene: ' + (e && e.message || e)); } }
      }
      if (riseAt && Tm >= riseAt) heroRise();
      // the hero
      if (hero) {
        var plc = inPlace(), hp = plc ? PL.heroStep(dt, { fig: hero.ready && alive(hero) && !hero.making ? hero : null, cls: cls(), flat: !!ctx.trade && (!ctx.work || !!ctx.preview) }) || { x: 0, z: 0, rot: 0, hide: true } : heroPos(), ho = hero.h.object3D;
        if (plc) {
          // (a trade's room: at work the trade's own stance, the station's motion the real task's; looked at only: idle, the arms let down)
          if (hp.own && hp.clip === 'walk') hp.go = true; if (ctx.trade) { if (hp.clip !== 'walk') hp.clip = 'idle'; if (!ctx.work || ctx.preview) { hp.trade = null; hp.lift = 0; } }
          if (hp.clip === 'idle' && atHome() && !(hero.bodyOpt && hero.bodyOpt.set)) hp.clip = 'ease';
          ho.visible = !hp.hide && !!SC && SC.ready && !heroNext;
          if (hero.ready && alive(hero) && hp.clip && hero.placeClip !== hp.clip) { hero.placeClip = hp.clip; hero.h.play('idle'); }
          hp.lift = (hp.y || 0) + (hp.lift || 0);
        }
        ho.position.set(hp.x, hp.lift || 0, hp.z);
        stepAt(hp); floorNow = hp.floor;
        var da = Math.atan2(Math.sin(hp.rot - ho.rotation.y), Math.cos(hp.rot - ho.rotation.y));
        ho.rotation.y += hp.own ? da : da * (1 - Math.exp(-dt * 8));
        // (with his fight gear on he keeps its stance as he walks, the cloth follows his legs: body3d.js calls the pose; in work clothes it is laid on last, below)
        var armed = !!(hp.own && hero.bodyOpt && hero.bodyOpt.set); if (WA) WA.undo(hero); hero.stride = armed ? WA : null;
        if (FG) { FG.undo(hero); FG.on(hero, cls(), ctx.mode === 'fight' && !plc && !working() && !heroDown, lowFoe()); }
        hero.h.update(dt); if (hp.own) WA.base(hero);
        if (BODY) BODY.update(hero, dt);
        // (a peaceful place: the set's stance of the portraits, the weapon down by the leg, the shield low)
        if (hero.bodyOpt) { var pd = plc && window.AFKPlaces.get(ctx.id); if (pd && (pd.ease || ctx.trade && ctx.preview)) hero.bodyOpt.rest = true; else if (hero.bodyOpt.rest) hero.bodyOpt.rest = false; }
        if (plc && !hp.hide) homePose(hero, hp.go ? armed ? null : 'ease' : hp.clip, hp);
        // (still in armour where a trade is looked at: out of sight until the work clothes are on)
        if (!plc) { var undress = !!(heroNext && atHome() && hero.bodyOpt && hero.bodyOpt.set); if (undress || hero.undress) { ho.visible = !undress; hero.undress = undress; } }
        if (!plc) homePose(hero, atHome() && !(hero.bodyOpt && hero.bodyOpt.set) ? 'ease' : null, null);
        // working: the trade's motion with its tool (work3d.js), a burst where the tool meets the work
        // (in a place: the trade or the small motion the hero is about there, hp.trade)
        if (WK && working() && plc) { homeWork = null; WK.update(hero, dt, hp.trade === ctx.trade && (phase === 'gather' || phase === 'craft') && hero.ready && alive(hero) && !heroDown, ctx, heroSpec, { impact: workImpact, splash: workSplash }); }
        else if (WK && plc) { var wc = hp.trade ? { mode: 'work', trade: hp.trade, tier: hp.tier || 1, node: hp.node || null, house: true } : homeWork; if (hp.trade) { homeWork = wc; hero.work = hp.trade; } if (wc) WK.update(hero, dt, !!hp.trade && hero.ready && alive(hero), wc, heroSpec, { impact: placeImpact }); }
        else if (WK) WK.update(hero, dt, ctx.mode === 'work' && !ctx.preview && (phase === 'gather' || phase === 'craft') && !(station && (station.fig && station.calm < 40 || station.lie && !station.lie()) && (station.wait += dt) < 8) && hero.ready && alive(hero) && !heroDown, ctx, heroSpec, { impact: workImpact, splash: workSplash, cast: function () { if (SN) SN.fishCast(pan(hero)); } });
        if (hp.own && !armed) WA.pose(hero, dt, false);
      }
      var lk = BODY && hero ? BODY.lamp(hero, tmpS) : 0;
      if (lk > 0) lampL.position.copy(tmpS);
      lampL.intensity += (lk * LAMP - lampL.intensity) * (lk > 0 ? Math.min(1, dt / 0.05) : 1);
      if (heroNext) { if (!heroNext.making) heroNext.h.update(dt); if (BODY) BODY.update(heroNext, dt); if (heroNext.swap && dressed(heroNext)) heroNext.swap(); }
      // the companion, at the hero's back in fights
      if (pet) {
        var show = petShown();
        pet.h.object3D.visible = show;
        if (show) { pet.h.object3D.position.set(PET_POS.x, FD && FD.k > 0 && !pet.ghost ? Math.max(0, FD.at(PET_POS.x, PET_POS.z) - 0.32 * figH(pet)) : 0, PET_POS.z); moved(pet, dt, false); }
      }
      if (station && station.lie && QY.failed(station.key.replace('skinning', 'skin'))) { station = null; setStation('skinning', ctx.tier || 1); }
      if (station && station.fig) {
        // (the quarry has lain there a while: its fall is worked out unseen in the first moments, 4 s of it over 40 frames, and only then is it shown)
        if (station.fig.ready && station.calm < 41) { for (var cq = 0; cq < 6; cq++) station.fig.h.update(1 / 60); if (++station.calm === 40 && WK && hero) WK.place('skinning', station, Math.PI / 2 - FACE, WK.sizeOf(hero)); if (station.calm === 41) station.fig.h.object3D.visible = true; }
        else station.fig.h.update(dt);
      }
      // the foe
      flood(dt); if (OC) octoWait();
      if (foe) {
        var fo = foe.h.object3D, fxp = foeX(foe);
        if (foe.walk) {
          var u = Math.min(1, (Tm - foe.walk.t0) / foe.walk.dur); if (foe.wade) u = Math.max(0, (u - 0.24) / 0.76);   // (the water first)
          var wy = MO ? MO.way(foe, u, foe.walk.dur) : null; foe.x = fxp + (wy != null ? wy : 3.4 * (1 - u) * (1 - u * 0.15));
          if (SN && foe.ready && foe.gait == null) foe.gait = SN.gait(foe.v);
          if (SN && foe.ready && foe.gait !== 0 && (SN.foe(foe.v).gait === 'wings' || !(MO && MO.info(foe))) && !(MO && MO.feet(foe)) && Tm >= (foe.stepAt || 0) && u < 0.96) { foe.gait = SN.gait(foe.v); foe.stepAt = Tm + foe.gait; if (foe.gait) SN.step(foe.v, ctx.zone, pan(foe)); }
          if (u >= 1) { foe.walk = null; if (foe.ready && alive(foe)) foe.h.play('idle'); }
          else if (foe.ready && foe.h.loop !== 'walk' && foe.h.state !== 'attack') foe.h.play('walk');
        } else {
          foe.x += (fxp - foe.x) * (1 - Math.exp(-dt * 6));
          // (arrived: back on the idle loop. The walk-in's end plays 'idle' only on a ready figure; a kit still loading then
          // (the python) stayed on its slither loop the whole fight and lay rolled over after its first strike)
          if (foe.ready && alive(foe) && foe.h.loop === 'walk' && foe.h.state === 'walk') foe.h.play('idle');
        }
        fo.position.set(foe.x, 0, 0); if (foe.wade) wade(foe, dt);
        moved(foe, dt, !!foe.walk);
      }
      for (var i = corpses.length - 1; i >= 0; i--) {
        var c = corpses[i], co = c.h.object3D;
        if (ctx.mode === 'fight' && c.v && c.v.zone && c.v.zone !== ctx.zone) { dropFig(c); corpses.splice(i, 1); continue; }   // (it stays behind with its zone)
        if (c.leaving) {
          var lu = Tm - c.leaving.t0; co.position.x += dt * 1.4;
          if (lu > 2.2 && !c.fadeAt) { c.fadeAt = Tm; }
        }
        if (c.fadeAt && Tm >= c.fadeAt && !c.faded) { c.faded = true; if (c.h.state === 'dead' || c.h.state === 'death') c.h.play('fade'); else { dropFig(c); } }
        if (c.wade) { if (c.leaving) { c.dying = false; } wade(c, dt); }
        moved(c, dt, !!c.leaving);
        if (c.dead || c.h.state === 'gone') { dropFig(c); corpses.splice(i, 1); }
      }
      eliteRing(); stirs(dt);
      // camera, lights, the place
      var cs = camUpdate(dt);
      target.position.set(cs.cx, 0, cs.cz); target.updateMatrixWorld();
      L.key.position.copy(keyDir).multiplyScalar(8).add(target.position);
      sun.position.copy(sunDir).multiplyScalar(10).add(target.position);
      var sc = sun.shadow.camera, Rr = inPlace() && PL.def && PL.def.shadow || 6; sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 0.5; sc.far = 24; sc.updateProjectionMatrix();
      if (L.torch) L.torch.position.set(cs.cx - 1.8, 1.6, cs.cz + 1.4);
      if (PL && inPlace()) { PL.frame(dt, R, cam); var pl = PL.light(); if (pl && pl !== plcLight) setLight(plcLight = pl); }   // (a room of its own light)
      if (SC) {
        SC.frame(dt, { camera: cam, D0: cs.D, e: cam.position.y, cx: cs.cx, busy: busy }, R);
        floor.visible = !SC.ready;
        scene.background = SC.background;
        if (TR) TR.frame(dt, { R: R, cam: cam, busy: busy, shown: SC.ready && region === 'afkGrove' });
        if (PT) PT.frame(dt, { R: R, cam: cam, busy: busy, shown: SC.ready && region === 'afkHerbs' });
        if (QY) QY.frame(dt, { R: R, cam: cam, busy: busy, shown: SC.ready && /^afkHunt\d/.test(region) });
        if (MT) MT.frame(dt, { R: R, cam: cam, busy: busy, spot: window.AFKMount.spot(ctx), up: SC.ready, size: hero && hero.h.e && hero.h.e.dcH ? hero.h.e.dcH / 0.86 : 1 });
        if (SC.ready && !lay.warmed) { lay.warmed = true; if (FX) FX.warm(R); }
        if (!SC.ready) lay.warmed = false;
      }
      updateArrows();
      BU.update(dt);
      if (FX) FX.update(dt);
      if (R.getContext().isContextLost()) return false;
      if (PO) PO.render(scene, cam); else R.render(scene, cam);
      if (inPlace()) PL.after(R);
      updateTexts();
      if (inPlace()) PL.labels(w, h);
      wk.end = performance.now();
      var now = performance.now(); fps.n++; if (!fps.t) fps.t = now; if (now - fps.t >= 1000) { fps.v = fps.n * 1000 / (now - fps.t); fps.n = 0; fps.t = now; }
      return true;
    }

    var homeWork = null;
    function workPlant() { var c = inPlace() && homeWork || ctx; return c.node || 'herb' + (c.tier || 1); }
    function placeImpact(tr, tip, last) { if (tip && WORK_BURST[tr] || tr === 'smithing') workImpact(tr, tip, last); else if (SN) SN.work(tr, last, pan(hero)); }
    // a stroke lands (work3d.js): chips of ore, sparks off the anvil, a splash, chips of wood, the shrine's glow ...
    function workImpact(tr, tip, last) {
      if (SN) SN.work(tr, last, pan(hero) + 0.1);
      if (!tip) return;
      var k = last ? 1.25 : 1;
      if (tr === 'mining') { if (window.AFKMine) window.AFKMine.hit(tip, k); else { BU.burst(tip.x, tip.y, tip.z, (ORE[(ctx.tier || 1) - 1] || ORE[0]).col, Math.round(18 * k), 0.9); BU.burst(tip.x, tip.y, tip.z, 0xb8a890, 8, 0.6); } shake = Math.max(shake, 1.5); }
      else if (tr === 'smithing') { BU.burst(tip.x, tip.y + 0.01, tip.z, 0xffb040, Math.round(26 * k), 1.3); shake = Math.max(shake, 1.2); }
      else if (tr === 'fishing') BU.burst(tip.x, Math.max(-0.05, tip.y), tip.z, 0xbcd8e0, 26, 0.9);
      else if (tr === 'cooking') BU.burst(tip.x, tip.y + 0.03, tip.z, 0xff9a40, 10, 0.4);
      else if (tr === 'enchanting') { if (window.AFKSanctum) window.AFKSanctum.hit(tip); }   // (the light runs out through the lines: sanctum3d.js)
      else if (tr === 'woodcutting') { BU.burst(tip.x, tip.y, tip.z, TR ? TR.chip() : WORK_BURST[tr], Math.round(20 * k), 1.0); if (TR) TR.hit([tip.x, tip.y, tip.z]); }
      else if (tr === 'herbalism' && PT) { BU.burst(tip.x, tip.y, tip.z, window.AFKPlants.chip(workPlant()), last ? 14 : 6, last ? 0.7 : 0.4); window.AFKPlants.cut(tip, last); }
      else BU.burst(tip.x, tip.y, tip.z, tr === 'skinning' && window.AFKQuarry && window.AFKQuarry.chip(ctx.tier || 1) || WORK_BURST[tr] || 0xffe0a0, last ? 14 : 6, last ? 0.7 : 0.4);
    }

    // the float lands on the water (work3d.js): a small splash
    function workSplash(p, k) { if (SN) SN.fishLand(0.25); if (p) BU.burst(p.x, p.y + 0.01, p.z, 0xbcd8e0, Math.round(12 * (k || 1)), 0.45 * (k || 1)); }

    // a new game: what the last hero left in the scene goes
    function reset() {
      if (foe) removeFoe(true); while (corpses.length) dropFig(corpses.pop());
      sched.length = 0; counts = {}; last = { hero: null, foe: null }; deadKey = null; riseAt = 0;
      for (var i = 0; i < texts.length; i++) texts[i].el.remove(); texts.length = 0;
      if (heroDown && hero) { heroDown = false; if (hero.ready) { hero.h.reset(); hero.busyTo = 0; } }
      heroDown = false;
    }

    // what the hero shows: the work look or the fight look, and whether the class's own weapon, shield, helm, cape are out
    function lookInfo() {
      if (!hero || !hero.look) return null;
      var g = hero.look.gear || {}, r = hero.h.e && hero.h.e.rig, wpn = r && r.weapon && r.weapon !== hero.afkFbWeapon && r.weapon.visible && !!r.weapon.parent;
      return { work: hero.work, classWeapon: !!(g.weapon && !hero.work) && !!wpn, weaponShown: !!wpn, shield: !!(r && r.shield && r.shield.visible), head: !!g.head, cape: !!g.cape,
        chest: g.chest ? g.chest.fam + ':' + g.chest.col : null, arms: g.arms ? g.arms.fam : null, legs: g.legs ? g.legs.fam + ':' + g.legs.col : null, feet: g.feet ? g.feet.fam : null, tool: g.weapon && hero.work ? g.weapon.basis : null };
    }

    var API = {
      setHero: setHero,
      setCompanion: setCompanion,
      setMount: function (key) { if (MT) MT.set(key); }, get mount() { return MT; }, figures: function () { return { hero: hero && hero.h.object3D, foe: foe && foe.h.object3D, pet: pet && pet.h.object3D.visible ? pet.h.object3D : null }; },   // (mount3d.js: a mount's key, or null)
      reset: reset,
      setContext: setContext,
      placeData: function (d) { if (inPlace()) PL.sync(d); },
      get places() { return PL; }, get walker() { return WA; },
      sync: sync,
      events: function (list) { for (var i = 0; i < list.length; i++) { try { onEvent(list[i]); } catch (e) { console.warn('scene event ' + list[i].type + ': ' + (e && e.stack || e)); } } },
      frame: frame,
      project: project,
      get renderer() { return R; }, get camera() { return cam; }, get scene() { return scene; },
      get time() { return Tm; },
      get foeFig() { return foe; },   // (debug: the foe's figure, for probes)
      get camHold() { return camHold; }, set camHold(v) { camHold = v || null; },
      get heroFig() { return hero; },   // (tests: the hero's figure {h: DC3D handle, afkBody, afkWork})
      info: function () {
        var ri = R.info;
        var fig = function (f) { return f ? { name: f.h.name, state: f.h.state, ready: f.ready, model: f.h.model, kit: f.h.kit, height: +f.h.height.toFixed(2), x: +f.h.object3D.position.x.toFixed(2) } : null; };
        return {
          region: region, ctx: ctx, sceneryReady: SC ? SC.ready : false, scenery: SC ? SC.info() : null,
          hero: fig(hero), heroBody: BODY ? BODY.info(hero) : 'dc3d', heroGear: BODY ? BODY.gearInfo(hero) : null, heroPending: !!heroNext, heroArt: BODY && BODY.mem(), gpu: { textures: R.info.memory.textures, geometries: R.info.memory.geometries, programs: R.info.programs.length }, work: WK ? WK.info(hero, ctx, heroSpec) : null, step: stepBox && stepBox.visible ? +(stepBox.scale.y * stepBox.userData.h).toFixed(3) : 0, look: lookInfo(), foe: fig(foe), pet: pet ? Object.assign(fig(pet), { key: pet.key, shown: petShown() }) : null,
          trees: TR ? TR.info() : null, plants: PT ? PT.info() : null, quarry: QY ? QY.info() : null, mount: MT ? MT.info() : null,
          station: station ? { key: station.key, fig: fig(station.fig || null) } : null,
          corpses: corpses.length, heroDown: heroDown, counts: Object.assign({}, counts),
          post: PO ? PO.info() : null, place: inPlace() ? PL.info() : null, lights: (function () { var n = 0; scene.traverse(function (m) { if (m.isLight && m.visible) n++; }); return n; })(),
          texts: texts.length, fps: +fps.v.toFixed(1), lamp: +lampL.intensity.toFixed(3), camD: camS ? +camS.D.toFixed(2) : 0, headY: hero && !inPlace() ? +(project(hero.h.object3D.position.x, hero.h.object3D.position.y + figH(hero), hero.h.object3D.position.z)[1] / box.clientHeight).toFixed(3) : null,
          renderer: { calls: ri.render.calls, triangles: ri.render.triangles, programs: ri.programs ? ri.programs.length : 0 }
        };
      },
      dispose: function () {
        if (disposed) return; disposed = true;
        dropFig(hero); dropFig(heroNext); dropFig(foe); dropFig(pet); if (inPlace()) PL.hide(); if (station && station.fig) dropFig(station.fig); corpses.forEach(dropFig);
        if (PO) PO.dispose(); if (FX) FX.dispose(); if (TR) TR.dispose(); if (PT) PT.dispose(); if (QY) QY.dispose(); if (MT) MT.dispose(); if (SC) SC.dispose(); BU.dispose(); L.dispose();
        try { R.dispose(); R.forceContextLoss(); } catch (e) { /* ignore */ }
        canvas.remove(); overlay.remove();
      }
    };
    return API;
  }


  // ---------------------------------------------------------------- portraits of the realistic bodies
  // AFKScene.portrait({cls, people, gear}, [w, h]) -> Promise<canvas | null>: the hero drawn offscreen as a full figure from the front
  // three-quarters (its sword side), standing idle in its look's gear, when AFKBody.pick gives it a realistic body; null when it has
  // none (the caller draws DC3D.portrait). One renderer and one body driver for all of them, one job at a time, cached (40).
  var PR = null, PRQ = Promise.resolve(), PRC = new Map();
  function prSetup() {
    if (PR) return PR;
    var T = window.THREE, D3 = window.DC3D, cv = document.createElement('canvas');
    var r = D3.renderer({ canvas: cv, antialias: true, alpha: true, shadows: false, pixelRatio: 1, preserveDrawingBuffer: true });
    r.setClearColor(0x000000, 0);
    var sc = new T.Scene();
    sc.add(new T.HemisphereLight(0xdfe4ee, 0x2a2219, 0.75));
    var key = new T.DirectionalLight(0xffe6c8, 2.1); key.position.set(-1.4, 2.2, 2.0); sc.add(key);
    var fill = new T.DirectionalLight(0xc8d4ff, 0.55); fill.position.set(1.8, 0.8, 1.2); sc.add(fill);
    var rim = new T.DirectionalLight(0xb0c4ff, 1.3); rim.position.set(1.2, 1.8, -2.2); sc.add(rim);
    // a soft studio room for the steel to reflect (a warm floor, a pale ceiling, a brighter key side)
    try {
      var room = new T.Scene(), g = new T.SphereGeometry(5, 32, 16), cols = [], pa = g.attributes.position;
      for (var i = 0; i < pa.count; i++) { var y = pa.getY(i) / 5, x = pa.getX(i) / 5, c = new T.Color().setRGB(0.18, 0.15, 0.12).lerp(new T.Color(0.95, 0.95, 1.0), Math.max(0, Math.min(1, y * 0.6 + 0.45))); c.multiplyScalar(1 + Math.max(0, -x) * 0.6); cols.push(c.r, c.g, c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      room.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
      var pm = new T.PMREMGenerator(r); sc.environment = pm.fromScene(room, 0.04).texture; pm.dispose(); g.dispose();
    } catch (e) { /* no room: lights only */ }
    var cam = new T.PerspectiveCamera(24, 1, 0.02, 40);
    PR = { r: r, sc: sc, cam: cam, body: window.AFKBody.create({ T: T, onChange: function () {} }) };
    return PR;
  }
  function portrait(o, size) {
    if (!available() || !window.AFKBody || !o) return Promise.resolve(null);
    var key = window.AFKBody.pick(o, false); if (!key) return Promise.resolve(null);
    var W = Math.round(size && size[0] || 300), H = Math.round(size && size[1] || 380), ck = key + '|' + o.cls + '|' + W + 'x' + H + '|' + window.AFKBody.headOn(o.cls, o.headgear) + JSON.stringify(o.gear || {});
    if (PRC.has(ck)) return Promise.resolve(PRC.get(ck));
    var job = PRQ.then(function () { return prDraw(o, key, W, H, ck); });
    PRQ = job.then(function () {}, function () {});
    return job.catch(function (e) { console.warn('AFKScene.portrait: ' + (e && e.message || e)); return null; });
  }
  // the head's points (the body's above the neck joint, world) and the held pieces (every drawn rigid mesh but the helm: weapon,
  // shield, bow, DC3D's own off-hand) as world boxes
  function prFace(fig, B) {
    var T = window.THREE, Bd = fig.afkBody, r = fig.h.e && fig.h.e.rig; if (!Bd || !r) return null;
    var nk = (r.neck || r.head).getWorldPosition(new T.Vector3()), m = Bd.mesh, pa = m.geometry.attributes.position, v = new T.Vector3(), pts = [];
    for (var i = 0; i < pa.count; i += 3) { m.getVertexPosition(i, v); m.localToWorld(v); if (v.y > nk.y) pts.push(v.clone()); }
    if (!pts.length) return null;
    var helm = B.gearInfo(fig), held = [];
    fig.h.object3D.traverse(function (o) {
      if (!o.isMesh || o.isSkinnedMesh || o.layers.mask !== 1 || !o.geometry) return;
      if (helm && helm.helm && o.name === 'afkGear:' + helm.helm) return;
      for (var p = o; p; p = p.parent) if (p.visible === false) return;
      var ga = o.geometry.attributes.position, st = Math.max(1, Math.floor(ga.count / 4000));
      for (var j = 0; j < ga.count; j += st) held.push(new T.Vector3().fromBufferAttribute(ga, j).applyMatrix4(o.matrixWorld));
    });
    return { pts: pts, held: held };
  }
  // the share of the face's screen box behind something held: a 24 x 24 grid over the box, a cell covered where a held point nearer
  // the camera than the head's middle falls in it (and the cells beside it: the thing's own thickness between its points)
  function prCover(F, cam) {
    var T = window.THREE, v = new T.Vector3(), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, fz = 0, cp = cam.position, N = 24;
    F.pts.forEach(function (p) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); fz += p.distanceTo(cp); });
    fz /= F.pts.length;
    if (!(x1 > x0 && y1 > y0)) return 0;
    var grid = new Uint8Array(N * N), n = 0;
    F.held.forEach(function (p) {
      if (p.distanceTo(cp) >= fz) return;
      v.copy(p).project(cam);
      var gx = Math.floor((v.x - x0) / (x1 - x0) * N), gy = Math.floor((v.y - y0) / (y1 - y0) * N);
      if (gx < -1 || gy < -1 || gx > N || gy > N) return;
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var cx = gx + a, cy = gy + b; if (cx >= 0 && cy >= 0 && cx < N && cy < N && !grid[cy * N + cx]) { grid[cy * N + cx] = 1; n++; } }
    });
    return n / (N * N);
  }
  function prDraw(o, key, W, H, ck) {
    if (PRC.has(ck)) return PRC.get(ck);
    var T = window.THREE, P = prSetup(), look = heroLook(o), h = window.DC3D.hero(look, {});
    if (!h) return null;
    var fig = { kind: 'hero', h: h, ready: false, dead: false }, B = P.body;
    P.sc.add(h.object3D);
    var done = function () { B.detach(fig); fig.dead = true; P.sc.remove(h.object3D); try { h.dispose(); } catch (e) { /* ignore */ } };
    return h.ready.then(function () {
      fig.ready = !h.failed && h.height > 0; if (!fig.ready) { done(); return null; }
      h.play('idle'); h.update(0.016);
      var bo = bodyOptOf(o, look, false); bo.rest = true;   // (the set's portrait stance: the weapon low, the face clear)
      B.set(fig, key, bo);
      return B.ready(fig);
    }).then(function (ok) {
      if (!ok || !fig.afkBody) { done(); return null; }
      // the idle pose, and the cape settled
      for (var i = 0; i < 90; i++) { h.update(1 / 60); B.update(fig, 1 / 60); }
      var O = h.object3D; O.updateMatrixWorld(true);
      var bb = new T.Box3(), v = new T.Vector3();
      O.traverse(function (m) {
        if (!m.isMesh || !m.visible || m.layers.mask !== 1) return;
        for (var pa0 = m.parent; pa0; pa0 = pa0.parent) if (pa0.visible === false) return;   // (a hidden string half, the arrow)
        if (m.isSkinnedMesh) { var pa = m.geometry.attributes.position; for (var j = 0; j < pa.count; j += 7) { m.getVertexPosition(j, v); bb.expandByPoint(m.localToWorld(v)); } }
        else bb.expandByObject(m);
      });
      if (bb.isEmpty()) { done(); return null; }
      // (a set whose rest pose says frame: 'body' - a staff taller than its small bearer - is framed on the body alone: the held piece
      // may be cut by the edge, the figure keeps its size in the picture)
      var rs = fig.afkBody.set && fig.afkBody.set.pose && fig.afkBody.set.pose.rest;
      if (rs && rs.frame === 'body') { var bm = fig.afkBody.mesh, bpa = bm.geometry.attributes.position; bb.makeEmpty(); for (var j2 = 0; j2 < bpa.count; j2 += 7) { bm.getVertexPosition(j2, v); bb.expandByPoint(bm.localToWorld(v)); } }
      var c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()), cam = P.cam;
      cam.aspect = W / H; cam.fov = 24; cam.updateProjectionMatrix();
      var fh = Math.max(sz.y, Math.max(sz.x, sz.z) / cam.aspect) * 1.12, dist = fh / 2 / Math.tan(cam.fov * Math.PI / 360);
      // the face kept clear: the camera's side picked so nothing held (the weapon, the shield, a bow) lies between it and the
      // head - the front three-quarters from the weapon side first, then the other side, then nearer the front
      var face = prFace(fig, B), best = null;
      [-0.5, 0.5, -0.3, 0.3, 0].some(function (yaw) {
        cam.position.set(c.x + Math.sin(yaw) * dist, c.y + sz.y * 0.06, c.z + Math.cos(yaw) * dist); cam.lookAt(c.x, c.y, c.z);
        cam.updateMatrixWorld(true);
        var cover = face ? prCover(face, cam) : 0;
        if (!best || cover < best.cover - 1e-3) best = { yaw: yaw, cover: cover };
        return cover < 0.04;
      });
      cam.position.set(c.x + Math.sin(best.yaw) * dist, c.y + sz.y * 0.06, c.z + Math.cos(best.yaw) * dist); cam.lookAt(c.x, c.y, c.z);
      var sz2 = P.r.getSize(new T.Vector2()); if (sz2.x !== W || sz2.y !== H) P.r.setSize(W, H, false);
      P.r.render(P.sc, cam);
      var out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(P.r.domElement, 0, 0, W, H);
      out.afkBody = fig.afkBody.key; out.afkFace = { yaw: best.yaw, cover: +best.cover.toFixed(3) };
      // (how upright a shield stands: its long way's share of straight up)
      var shn = fig.afkBody.shown.shield, shm = shn && O.getObjectByName('afkGear:' + shn); if (shm) out.afkFace.shield = +new T.Vector3(0, 1, 0).transformDirection(shm.matrixWorld).y.toFixed(2);
      done();
      PRC.set(ck, out); while (PRC.size > 40) PRC.delete(PRC.keys().next().value);
      return out;
    }, function (e) { done(); throw e; });
  }

  // the skins AFK gives a foe, for its picture: how each is asked for, put on, taken off, stood and looked at (state: 1 on its way, 2 there)
  function pictureSkin(nm) {
    var T = window.THREE, OC = window.AFKOctopus, FS = window.AFKFoeSkin, kit = FS && !FS.off && FS.kitOf(nm), MO = window.AFKFoe;
    if (OC && OCTO_NAME[nm]) return {
      want: function () { OC.want(); }, state: function () { return OC.state; }, wear: function (f) { return OC.is(f.h) && OC.wear(f); }, off: function (f) { OC.off(f); }, pictures: function () { return OC.pictures(); },
      stand: function (f) { for (var i = 0; i < 6; i++) f.h.update(1 / 60); },
      // (near enough for its face: the ends of its arms run out of the picture)
      frame: function (f, cam) {
        var bb = OC.box(f), c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()), dist = Math.max(sz.y * 1.25, sz.x * 0.56 / cam.aspect) / 2 / Math.tan(cam.fov * Math.PI / 360) + sz.z * 0.25, yaw = 0.5; cam.position.set(c.x + Math.sin(yaw) * dist, c.y + dist * 0.17, c.z + Math.cos(yaw) * dist); cam.lookAt(c.x, c.y * 0.98, c.z);
        f.h.object3D.traverse(function (s) { if (s.isSprite) s.visible = false; }); OC.dim(f, 0.42);
      },
      mark: function (f, cv) { cv.afkOctopus = OC.info(f).look; }
    };
    return kit ? {
      want: function () { FS.want(kit); }, state: function () { return { loading: 1, ready: 2 }[FS.state(kit)] || 0; }, wear: function (f) { return FS.wear(f); }, off: function (f) { FS.drop(f); }, pictures: function (f) { return FS.pictures(f); },
      stand: function (f) { for (var i = 0; i < 80; i++) { if (MO) { MO.undo(f); MO.on(f, false); } f.h.update(1 / 60); if (MO) MO.pose(f, 1 / 60); FS.move(f, 1 / 60); } },
      // (its head and breast, from a little to the side of where it looks)
      frame: function (f, cam) { var h = f.h.height, p = f.h.e.rig.head.getWorldPosition(new T.Vector3()), D = h * 0.62 / 2 / Math.tan(cam.fov * Math.PI / 360), e = f.h.e.rig.head.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]) + 0.42, y = p.y - h * 0.1; cam.position.set(p.x + Math.sin(yaw) * D, y + h * 0.04, p.z + Math.cos(yaw) * D); cam.lookAt(p.x, y, p.z); },
      mark: function (f, cv) { cv.afkFoe = f.skin.rank; }
    } : null;
  }
  // a foe's picture in the skin AFK gives it; null for any other: the caller draws DC3D.portrait
  function foePortrait(entry, size) {
    var D3 = window.DC3D, nm = entry && (entry.nm || entry), SK = available() && entry ? pictureSkin(nm) : null; if (!SK) return Promise.resolve(null);
    var W = size[0], H = size[1], ck = 'foe|' + nm + '|' + W + 'x' + H; if (PRC.has(ck)) return Promise.resolve(PRC.get(ck));
    var wait = function (ok, ms) { var t0 = performance.now(); return new Promise(function (done) { (function look() { var v = ok(); if (v || performance.now() - t0 > ms) done(!!v); else setTimeout(look, 40); })(); }); };
    SK.want();
    // (its file is waited for outside the line: the heroes' pictures need not wait with it)
    var draw = function () {
      if (PRC.has(ck)) return PRC.get(ck); if (SK.state() !== 2) return null;
      var h = D3.creature(entry, {}); if (!h) return null; var f = { kind: 'foe', h: h, ready: false, v: { name: nm } }, P = prSetup(), T = window.THREE, end = function () { SK.off(f); P.sc.remove(h.object3D); try { h.dispose(); } catch (e) { /* ignore */ } };
      return h.ready.then(function () {
        f.ready = !h.failed; if (h.failed || !SK.wear(f)) { end(); return null; }
        P.sc.add(h.object3D); h.play('idle'); h.update(0.016); var pics = SK.pictures(f), mats = Array.from(P.r.compile(h.object3D, P.cam, P.sc)), K = window.AFKPics;
        return wait(function () { if (pics.some(function (t) { return !t.version; })) return false; var a = !K || K.send(P.r, pics), b = !K || K.linked(P.r, mats); return a && b; }, 6000).then(function () {
          SK.stand(f); h.object3D.updateMatrixWorld(true); var cam = P.cam; cam.aspect = W / H; cam.fov = 24; cam.updateProjectionMatrix(); SK.frame(f, cam);
          var s2 = P.r.getSize(new T.Vector2()); if (s2.x !== W || s2.y !== H) P.r.setSize(W, H, false); P.r.render(P.sc, cam);
          var out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(P.r.domElement, 0, 0, W, H); SK.mark(f, out); end(); PRC.set(ck, out); return out;
        });
      });
    };
    return wait(function () { return SK.state() !== 1; }, 12000).then(function () { var job = PRQ.then(draw); PRQ = job.then(function () {}, function () {}); return job; }).catch(function (e) { console.warn('AFKScene.foePortrait: ' + (e && e.message || e)); return null; });
  }

  window.AFKScene = { available: available, foePortrait: foePortrait, create: create, heroLook: heroLook, bodyOpt: bodyOptOf, portrait: portrait, ZONE_REGION: ZONE_REGION, WORK_REGION: WORK_REGION };
})();
