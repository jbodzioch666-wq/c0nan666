/* ==========================================================================
 * DEPTHCRAWL AFK - finish3d.js  (what each material tier looks like on a hero's armour; THREE only, no rules, no scene)
 * ==========================================================================
 * One classic script, one global: AFKFinish. body3d.js asks it for every body and gear file that carries tex.mask (tools/afk-heroes/mask.py); files
 * without a mask keep their own colours and METAL_TINT. A file has a family (famOf: a weapon by what it is made of, all else by its class) and the
 * mask's channels go by it: R the main stuff (metal: plate, hide: leather, cloth: the main cloth, wood: the wood), G trim metal, B the second, dyed cloth.
 *
 *   AFKFinish.famOf(file, cls) -> 'metal' | 'hide' | 'cloth' | 'wood'
 *   AFKFinish.get(fam, tier, cls) -> a finish | null (worn as made: AS_MADE)     the row of FAMILIES[fam] with the class's cloth (CLOTH) and its own changes (OVER) over it
 *   AFKFinish.apply(T, m, o)      m: a MeshStandardMaterial with its maps; o { fin, mask, glow (textures), lum [3], unit (metres a unit of its points), box (the file's: its foot and height) }:
 *                                 wires m's shader, sets m.userData.fin (the uniforms); returns the cache key's tail
 *   AFKFinish.edges(T, g, unit, limb)   the geometry's worn edges and hollows (attribute aEdge: x -1 hollow .. 1 sharp edge), from its own points; y: limb [0..1 a point], boots and bracers
 *   AFKFinish.beat(m, t)          each frame: the glow's slow pulse on the figure's clock
 *
 * One shader for every finish (features are uniforms), so a new tier compiles nothing. The painted detail is kept: a texel's brightness over
 * the piece's mean (tex.lum) times the finish's colour. The patterns lie in the piece's own space as bound (its points before the bones move
 * them), three ways round, from three small tiling pictures made here once: they never swim and have no seam at the atlas's islands.
 * Metal needs something to mirror and the fight scenes have no environment map: the shader mirrors a plain sky-and-floor made of the scene's own
 * hemisphere light (no light added; the portraits have a studio room and use that).
 * ========================================================================== */
(function () {
  'use strict';
  // A finish (colours as seen on the piece's mean brightness):
  //   plate [colour, roughness, metalness], trim [colour, roughness], cloth colour (else the class's CLOTH)
  //   det: how much of the painted light and dark stays (1 all, 0 none)
  //   edge [colour, amount]: bared metal on edges and scratches;  grime [colour, amount, how much of it on the open plate]: rust, verdigris, soot in the hollows
  //   mott: broad uneven tone;  ham: hammer marks;  dam: damascus lines;  eng [colour, amount, 0 fine lines .. 1 rich scrollwork]
  //   sheen [colour, amount]: the colour of its glancing light;  spk: specks of light;  refl: how strongly it mirrors
  //   glow [colour, amount, cracks]: tex.glow where the file has one, else cracks in the plate (between scales, in the damask), the hollows and the trim (a fourth: the colour of its heart)
  //   hot [trim, picture, hem, paint, veins]: only with glow. trim: how much the trim on leather, cloth and wood glows as a whole (without it only its edges, faintly); picture > 0: cracks and trim glow by so much beside a tex.glow picture (without it the picture alone); hem: how broad the cloth's glowing thread is; paint: the embers painted in the file's own colours shine; veins: pale gold lines on green and brown do
  // and for what is no metal:
  //   grain: a leather's pebbles;  scales [amount, tiles a metre (8 scales each)];  weave: threads;  fuzz: a nap that catches the light at the rim (wool, velvet)
  //   dmk [amount, tiles a metre (2 motifs each)]: a woven motif, tone on tone, near hems and cuffs;  wood [grain amount, dark dashes]: its grain in `mot`
  //   mot: the pattern's second colour;  dip [colour, amount, up to (share of the height)]: dyed or smoked from the hem up;  trefl: how the trim mirrors
  var METAL = [
    /* 1 Copper      */ { plate: ['#703a24', 0.48, 0.86], trim: ['#5e3822', 0.55], det: 0.75, edge: ['#b8764c', 0.5], grime: ['#4a7560', 0.9, 0.5], mott: 0.5, ham: 1, refl: 0.75 },
    /* 2 Iron        */ { plate: ['#6a6b6b', 0.62, 0.6], trim: ['#45423e', 0.65], det: 0.85, edge: ['#a9abac', 0.45], grime: ['#5a2f19', 0.9, 0.55], mott: 0.5, ham: 0.35, refl: 0.6 },
    /* 3 Blacksteel  */ { plate: ['#1d1f23', 0.38, 0.85], trim: ['#55575b', 0.4], det: 0.6, edge: ['#c4c9d0', 1.0], grime: ['#0b0c0d', 0.5, 0.2], mott: 0.35, refl: 1.4 },
    /* 4 Moonsilver  */ { plate: ['#939eaf', 0.3, 0.94], trim: ['#7c89a2', 0.3], det: 0.8, edge: ['#f4f8ff', 0.4], grime: ['#2e333d', 0.6, 0.05], mott: 0.15, sheen: ['#a8c4f4', 0.25], refl: 0.95 },
    /* 5 Dragonglass */ { plate: ['#0a1c16', 0.13, 0.6], trim: ['#48685a', 0.24], det: 0.4, edge: ['#3d7a62', 0.4], grime: ['#030c08', 0.5, 0.1], mott: 0.4, sheen: ['#2f9c74', 0.45], refl: 2.2 },
    /* 6 Stormsilver */ { plate: ['#4e5b6c', 0.32, 0.9], trim: ['#a3b0c2', 0.3], det: 0.6, edge: ['#c4d4e8', 0.4], grime: ['#1c232e', 0.6, 0.05], mott: 0.12, dam: 1, sheen: ['#7c98c0', 0.25], refl: 1.0 },
    /* 7 Duskgold    */ { plate: ['#5a3c1c', 0.4, 0.88], trim: ['#2a1f18', 0.42], det: 0.75, edge: ['#c4a262', 0.5], grime: ['#22160a', 0.85, 0.4], mott: 0.5, eng: ['#2a1a09', 0.45, 0], refl: 1.0 },
    /* 8 Sunsteel    */ { plate: ['#a08a5e', 0.2, 0.95], trim: ['#cf8c1e', 0.24], det: 0.7, edge: ['#fff2d4', 0.35], grime: ['#3d3122', 0.55, 0], mott: 0.1, eng: ['#7a5a28', 0.35, 0], sheen: ['#ffb650', 0.45], refl: 1.1 },
    /* 9 Voidiron    */ { plate: ['#1a1522', 0.32, 0.82], trim: ['#b2b5c6', 0.28], det: 0.55, edge: ['#6f6288', 0.6], grime: ['#0a0710', 0.5, 0.15], mott: 0.4, eng: ['#6a5a94', 0.35, 0], sheen: ['#6a48a8', 0.4], refl: 1.35 },
    /* 10 Starmetal  */ { plate: ['#15243a', 0.22, 0.88], trim: ['#cc9128', 0.24], det: 0.55, edge: ['#6884a8', 0.4], grime: ['#070f1a', 0.5, 0], mott: 0.25, sheen: ['#3c6cb0', 0.35], spk: 1, refl: 1.4 },
    /* 11 Aetherite  */ { plate: ['#b9b3a8', 0.27, 0.78], trim: ['#d2992f', 0.24], det: 0.65, edge: ['#ffffff', 0.25], grime: ['#6f685c', 0.6, 0], mott: 0.08, eng: ['#5f574c', 0.9, 1], sheen: ['#ffe8bc', 0.3], refl: 0.8 },
    /* 12 Worldheart */ { plate: ['#1a1615', 0.44, 0.8], trim: ['#4e2a18', 0.45], det: 0.6, edge: ['#746056', 0.55], grime: ['#080606', 0.6, 0.3], mott: 0.5, glow: ['#ff4a0c', 1.0, 1], refl: 1.2 }
  ];
  // the leathers (AFK_DATA.TIERS `lea`)
  var HIDE = [
    /* 1 Thin     */ { plate: ['#665039', 0.84, 0], trim: ['#5c5144', 0.65], det: 0.8, edge: ['#a08a6c', 0.45], grime: ['#3c2a1a', 0.6, 0.3], mott: 0.55, grain: 0.3, refl: 0.6 },
    /* 2 Coarse   */ { plate: ['#3a2a1c', 0.9, 0], trim: ['#5a4c42', 0.7], det: 1, edge: ['#7c6142', 0.8], grime: ['#1e120a', 0.8, 0.4], mott: 0.8, grain: 0.9, refl: 0.45 },
    /* 3 Heavy    */ { plate: ['#1d1613', 0.5, 0], trim: ['#50535a', 0.4], det: 0.85, edge: ['#54402f', 0.6], grime: ['#0c0807', 0.6, 0.2], mott: 0.35, grain: 0.5, refl: 1.4 },
    /* 4 Thick    */ { plate: ['#3f281d', 0.55, 0], trim: ['#98763c', 0.34], det: 0.95, edge: ['#7c5338', 0.4], grime: ['#1e100a', 0.7, 0.1], mott: 0.3, grain: 0.25, refl: 1.2 },
    /* 5 Scaled   */ { plate: ['#262a1d', 0.48, 0], trim: ['#7e8a5e', 0.36], det: 0.75, edge: ['#5f5a3c', 0.35], grime: ['#0d120b', 0.6, 0.1], mott: 0.6, scales: [0.75, 6], mot: '#444a30', sheen: ['#7c8c5c', 0.2], refl: 1.4 },
    /* 6 Storm    */ { plate: ['#242a31', 0.48, 0], trim: ['#b2bfd0', 0.26], det: 0.9, edge: ['#69645c', 0.45], grime: ['#0e1216', 0.65, 0.15], mott: 0.55, grain: 0.3, dam: 0.18, sheen: ['#8a9cb4', 0.2], refl: 1.4 },
    /* 7 Dusk     */ { plate: ['#2a1a1d', 0.55, 0], trim: ['#a8743a', 0.32], det: 0.85, edge: ['#674538', 0.4], grime: ['#12080c', 0.7, 0.1], mott: 0.4, grain: 0.2, eng: ['#7a4c30', 0.8, 1], refl: 1.1, dip: ['#17101a', 0.6, 0.5] },
    /* 8 Sunscale */ { plate: ['#4a331b', 0.42, 0.05], trim: ['#e0a838', 0.22], det: 0.75, edge: ['#a98a58', 0.35], grime: ['#251407', 0.65, 0.05], mott: 0.4, scales: [0.75, 6], mot: '#6c5434', sheen: ['#d8a85c', 0.3], refl: 1.4 },
    /* 9 Void     */ { plate: ['#110c15', 0.34, 0], trim: ['#a9a6c0', 0.26], det: 0.65, edge: ['#46394c', 0.5], grime: ['#060408', 0.5, 0.1], mott: 0.3, eng: ['#4a3a68', 0.7, 1], sheen: ['#7450b4', 0.65], refl: 2.0 },
    /* 10 Star    */ { plate: ['#151a27', 0.44, 0], trim: ['#cf9a34', 0.24], det: 0.8, edge: ['#5a5552', 0.4], grime: ['#070a12', 0.55, 0.05], mott: 0.4, grain: 0.15, spk: 0.45, sheen: ['#5470a4', 0.3], refl: 1.5 },
    /* 11 Aether  */ { plate: ['#5c5243', 0.58, 0], trim: ['#d8a238', 0.22], det: 0.85, edge: ['#b0a38a', 0.35], grime: ['#3e3222', 0.6, 0.1], mott: 0.25, grain: 0.15, eng: ['#94713a', 0.8, 1], sheen: ['#e4d4b0', 0.2], refl: 1.0 },
    /* 12 Wyrm    */ { plate: ['#1f0d0b', 0.42, 0], trim: ['#5a2c18', 0.4], det: 0.7, edge: ['#5c2e22', 0.35], grime: ['#0a0504', 0.6, 0.1], mott: 0.5, scales: [0.9, 5], mot: '#43201a', sheen: ['#a8442c', 0.25], glow: ['#ff4a0c', 0.7, 1], refl: 1.6 }
  ];
  // the cloths (`fibre`); the main cloth's colour is the class's (HUE), the stuff is the tier's
  var WOVEN = [
    /* 1 Flax        */ { plate: ['#6c604e', 0.95, 0], trim: ['#5e5040', 0.7], det: 0.8, grime: ['#4a3c2c', 0.4, 0.25], mott: 0.45, weave: 1, refl: 0.15 },
    /* 2 Nettle      */ { plate: ['#47462e', 0.95, 0], trim: ['#54504a', 0.6], det: 0.95, grime: ['#23200f', 0.7, 0.4], mott: 0.75, weave: 0.9, refl: 0.12, dip: ['#2c2a16', 0.75, 0.42] },
    /* 3 Cottongrass */ { plate: ['#847a6d', 0.95, 0], trim: ['#6a6c70', 0.4], det: 0.7, grime: ['#5c4c40', 0.35, 0], mott: 0.2, fuzz: 1, refl: 0.1 },
    /* 4 Silkweed    */ { plate: ['#69231d', 0.4, 0], trim: ['#a8b2c0', 0.3], det: 0.85, mott: 0.12, sheen: ['#ffffff', 0.35], refl: 1.5 },
    /* 5 Moonflax    */ { plate: ['#60606a', 0.6, 0], trim: ['#c2ccda', 0.26], det: 0.7, mott: 0.12, weave: 0.35, dmk: [0.55, 18], sheen: ['#c4d4f0', 0.4], refl: 0.9 },
    /* 6 Stormhemp   */ { plate: ['#2f3640', 0.9, 0], trim: ['#98a6b8', 0.3], det: 0.9, grime: ['#12161c', 0.6, 0.25], mott: 0.6, weave: 1, dip: ['#20303f', 0.85, 0.7], refl: 0.15 },
    /* 7 Duskcotton  */ { plate: ['#371c24', 0.95, 0], trim: ['#a87838', 0.32], det: 0.75, mott: 0.2, fuzz: 1.4, dip: ['#20122a', 0.95, 0.75], refl: 0.1 },
    /* 8 Sunsilk     */ { plate: ['#8e5926', 0.34, 0.1], trim: ['#e8b040', 0.2], det: 0.75, mott: 0.08, dmk: [0.7, 18], sheen: ['#ffd070', 0.6], refl: 1.7 },
    /* 9 Voidthread  */ { plate: ['#100b16', 0.55, 0], trim: ['#a8a4c4', 0.26], det: 0.6, mott: 0.2, eng: ['#5a4590', 0.6, 0], sheen: ['#7a4ce0', 0.9], fuzz: 0.5, refl: 1.4 },
    /* 10 Starflax   */ { plate: ['#141c35', 0.6, 0], trim: ['#d6a63c', 0.22], det: 0.65, mott: 0.15, weave: 0.2, spk: 1.2, sheen: ['#5c80d8', 0.4], dip: ['#0a1024', 0.7, 0.6], refl: 0.9 },
    /* 11 Aetherweave */ { plate: ['#9b9587', 0.6, 0], trim: ['#dca63a', 0.2], det: 0.75, mott: 0.06, dmk: [0.7, 18], sheen: ['#fff2d0', 0.35], refl: 0.9 },
    /* 12 Heartsilk  */ { plate: ['#1e080b', 0.38, 0], trim: ['#5c2a18', 0.36], det: 0.65, mott: 0.15, dmk: [0.6, 18], sheen: ['#d03c28', 0.5], glow: ['#ff4a0c', 0.62, 1], refl: 1.4 }
  ];
  // the woods (`wood`) of bows, staves and wands
  var WOOD = [
    /* 1 Birch      */ { plate: ['#c0a884', 0.7, 0], trim: ['#7a4e34', 0.5], det: 0.5, grime: ['#2e241a', 0.5, 0], mott: 0.2, wood: [0.35, 1], mot: '#9a7c56', refl: 0.6 },
    /* 2 Ash        */ { plate: ['#94754c', 0.66, 0], trim: ['#66645f', 0.55], det: 0.6, grime: ['#36281a', 0.5, 0], mott: 0.2, wood: [1, 0], mot: '#4e3820', refl: 0.7 },
    /* 3 Yew        */ { plate: ['#743f1b', 0.45, 0], trim: ['#3c3e44', 0.4], det: 0.6, grime: ['#2a1408', 0.5, 0], mott: 0.3, wood: [0.9, 0], mot: '#a87a48', refl: 1.3 },
    /* 4 Ironbark   */ { plate: ['#544a40', 0.62, 0], trim: ['#a4afbf', 0.3], det: 0.8, edge: ['#8a7c6c', 0.4], grime: ['#1c1814', 0.8, 0.15], mott: 0.5, wood: [1, 0], mot: '#2a241e', refl: 0.9 },
    /* 5 Bloodwood  */ { plate: ['#40201a', 0.36, 0], trim: ['#5e7060', 0.3], det: 0.6, edge: ['#a84430', 0.3], grime: ['#240807', 0.6, 0], mott: 0.3, wood: [0.8, 0], mot: '#360a0a', refl: 1.6 },
    /* 6 Ghostwood  */ { plate: ['#a9aaa4', 0.6, 0], trim: ['#7e8da4', 0.28], det: 0.65, grime: ['#40444a', 0.6, 0], mott: 0.3, wood: [0.85, 0], mot: '#6c727a', sheen: ['#c4d6f0', 0.3], refl: 0.9 },
    /* 7 Stormoak   */ { plate: ['#2f3a48', 0.5, 0], trim: ['#a8743a', 0.32], det: 0.7, edge: ['#6a7c90', 0.4], grime: ['#0e1218', 0.6, 0.1], mott: 0.4, wood: [0.9, 0], mot: '#53687e', refl: 1.2 },
    /* 8 Sunwood    */ { plate: ['#6e4a1e', 0.32, 0], trim: ['#e6b040', 0.2], det: 0.5, edge: ['#ffe0a0', 0.25], grime: ['#4a2808', 0.6, 0], mott: 0.2, wood: [0.7, 0], mot: '#b08a4c', sheen: ['#ffc85c', 0.5], refl: 1.6 },
    /* 9 Duskwillow */ { plate: ['#2e1c3a', 0.4, 0], trim: ['#aeb0c4', 0.26], det: 0.6, edge: ['#644c80', 0.4], grime: ['#0e0814', 0.6, 0], mott: 0.3, wood: [0.8, 0], mot: '#463654', sheen: ['#7a50d0', 0.4], refl: 1.6 },
    /* 10 Starpine  */ { plate: ['#172a33', 0.36, 0], trim: ['#d09a34', 0.24], det: 0.55, edge: ['#4c7c94', 0.3], grime: ['#06121a', 0.6, 0], mott: 0.25, wood: [0.6, 0], mot: '#2c4a58', spk: 1, sheen: ['#4c8cd0', 0.4], refl: 1.7 },
    /* 11 Aetherwood */ { plate: ['#c6bca4', 0.45, 0], trim: ['#d8a238', 0.22], det: 0.6, edge: ['#ffffff', 0.25], grime: ['#75674c', 0.6, 0], mott: 0.1, wood: [0.35, 0], mot: '#a8946c', eng: ['#b07c2a', 0.8, 1], sheen: ['#fff0cc', 0.3], refl: 1.2 },
    /* 12 Worldroot */ { plate: ['#201512', 0.55, 0], trim: ['#5a2c18', 0.4], det: 0.7, edge: ['#5c4034', 0.4], grime: ['#080504', 0.7, 0.15], mott: 0.5, wood: [0.7, 0], mot: '#0c0807', glow: ['#ff4a0c', 1.0, 1], refl: 1.2 }
  ];
  var FAMILIES = { metal: METAL, hide: HIDE, cloth: WOVEN, wood: WOOD };
  // whose stuff a file is: a piece by the last word of its name when what it is made of does not go by the class, else the class's armour
  var CLASS_FAM = { warden: 'metal', vow: 'metal', lantern: 'metal', reaver: 'hide', purse: 'hide', stalker: 'hide', pyro: 'cloth', hex: 'cloth' };
  var PIECE_FAM = { sword: 'metal', shield: 'metal', hammer: 'metal', mace: 'metal', relic: 'metal', axe: 'metal', dagger: 'metal', dirk: 'metal', censer: 'metal', bow: 'wood', arrow: 'wood', staff: 'wood', wand: 'wood' };
  function famOf(file, cls) { return PIECE_FAM[String(file).split('_').pop()] || CLASS_FAM[cls] || 'metal'; }
  // the class's own dye by tier (the mask's B). The Shieldwarden's reds, from faded brick to deep crimson, near black with Voidiron and Worldheart
  var CLOTH = {
    warden: ['#4e2420', '#4c2220', '#48191c', '#46131a', '#38111a', '#3f131e', '#43180f', '#4c1016', '#1c1019', '#440e19', '#460e15', '#180d0e'],
    // the Vowblade's blues, from washed-out pale to deep
    vow: ['#7c8993', '#697885', '#56677b', '#758fa4', '#4d707a', '#566f8c', '#334a62', '#345885', '#1c2138', '#203766', '#2c4a80', '#131726'],
    // the Lanternbearer's cream and gold
    lantern: ['#a89878', '#9a8c72', '#8c7a5c', '#aea48c', '#a8a684', '#a4a8a8', '#b3a585', '#cfc3a6', '#4a4054', '#d2c8b0', '#e0d4b4', '#3a332e'],
    // the Bloodreaver's furs and rags: charcoal and blood red
    reaver: ['#4d423a', '#3b3129', '#252321', '#2c2b28', '#2a2822', '#2b2e33', '#271817', '#1f1210', '#1a131a', '#201a20', '#2a1814', '#130909'],
    // the Cutpurse's greys and dark greens
    purse: ['#565750', '#424538', '#2d302d', '#3c3f41', '#262b20', '#404850', '#323038', '#29291d', '#1d1923', '#1a2626', '#3f443a', '#161413'],
    // the Stalker's forest greens
    stalker: ['#4f5440', '#3a4030', '#263120', '#2c3e28', '#1f2c22', '#2a3636', '#2c351f', '#33361f', '#19231f', '#182b28', '#39462f', '#141d13'],
    // the Pyromancer's over-robe: soot, charcoal and ash
    pyro: ['#352b24', '#28251d', '#4a392b', '#211c1b', '#401f24', '#1f252c', '#1f1116', '#2c0f0c', '#200e10', '#17110f', '#2b2624', '#15100f'],
    // the Hexbinder's tunic and lapels
    hex: ['#3e3b44', '#2a2830', '#413948', '#22222b', '#2b2b3d', '#1f262f', '#1c121c', '#241a2e', '#1a1424', '#17132e', '#2a2038', '#0a060a']
  };
  // the cloth classes' own main colour by tier (in place of the row's): the Pyromancer's ember reds, the Hexbinder's violets
  var HUE = {
    pyro: ['#6a4836', '#4a2a1a', '#5e3a30', '#4a1a1c', '#4a2e34', '#45201d', '#40141a', '#5a3312', '#170b10', '#4a1420', '#6e604e', '#2c0d0b'],
    hex: ['#5a525c', '#3c3640', '#453a4b', '#46304e', '#444659', '#2c2a40', '#2e1828', '#2b1026', '#120c1c', '#15122e', '#3a3348', '#1a0a14']
  };
  // a class's own changes to a tier's finish: { cls: { tier: { field: value } } }
  var OVER = { vow: { 6: { trim: ['#8c7240', 0.32] }, 12: { trim: ['#2a1610', 0.5], hot: [0.55, 0.85, 0] } }, lantern: { 6: { trim: ['#94783e', 0.3] } },
    purse: { 10: { pipe: ['#b08a42', 0.4] }, 11: { pipe: ['#c79c4c', 0.38] }, 12: { pipe: ['#8a4a26', 0.42], glow: ['#ff4a0c', 1.0, 1], hot: [0.85, 0.8, 0] } },
    stalker: { 7: { pipe: ['#94703a', 0.45] }, 8: { pipe: ['#b08c42', 0.4] }, 9: { pipe: ['#8a8698', 0.4] }, 10: { pipe: ['#a8843e', 0.42] }, 11: { pipe: ['#b8924a', 0.4] }, 12: { pipe: ['#8a4a26', 0.42], glow: ['#ff4a0c', 1.0, 1], hot: [0.9, 0.8, 0, 0, 0.75] } },
    pyro: { 12: { glow: ['#ff4a0c', 1.0, 1], hot: [0.8, 0.5, 0.015, 1] } }, hex: { 12: { glow: ['#9a2cff', 1.0, 1, '#e08cff'], hot: [0.85, 0.8, 0.05] } } };   // (his brass borders, the Lanternbearer's gold sun; `pipe`: the Cutpurse's long coat is piped in gold, the Stalker's leaves are edged in it, not in forged iron)
  // the looks the user approved: at this tier the class wears its files in their own painted colours, no finish on them
  var AS_MADE = { vow: 4, lantern: 4, reaver: 4, purse: 4, stalker: 4, pyro: 4, hex: 4 };
  // trim on leather, cloth and wood is forged iron, blackened and rough, with a hint of the tier's own metal
  var IRON = [0x24, 0x22, 0x21];
  function forged(h) { var o = '#'; for (var i = 0; i < 3; i++) o += ('0' + Math.round(IRON[i] * 0.84 + parseInt(h.substr(1 + i * 2, 2), 16) * 0.16).toString(16)).slice(-2); return [o, 0.62]; }
  var DEF_LUM = [0.22, 0.3, 0.03];

  function get(fam, tier, cls) {
    if (AS_MADE[cls] === tier) return null;
    var F = FAMILIES[fam || 'metal'];
    var i = Math.max(0, Math.min(11, (tier || 1) - 1)), f = {}, k, a = F[i], b = OVER[cls] && OVER[cls][i + 1];
    if (CLOTH[cls]) f.cloth = CLOTH[cls][i];
    for (k in a) f[k] = a[k]; if (fam === 'cloth' && HUE[cls]) f.plate = [HUE[cls][i], a.plate[1], a.plate[2]]; for (k in b) f[k] = b[k]; f.tier = i + 1; f.fam = fam || 'metal';
    if (f.fam !== 'metal') { f.trim = f.pipe || forged(f.trim[0]); f.trefl = f.pipe ? 0.7 : 0.3; }
   
    return f;
  }

  // ---------------------------------------------------------------- the three tiling pictures
  function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // value noise that tiles: n cells across
  function lattice(n, seed) { var r = rng(seed), a = new Float32Array(n * n); for (var i = 0; i < a.length; i++) a[i] = r(); return function (x, y) { x *= n; y *= n; var xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var g = function (p, q) { return a[((q % n + n) % n) * n + (p % n + n) % n]; }; return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v; }; }
  // cells that tile: the distances to the two nearest points
  function cells(n, seed, jit) { var r = rng(seed), P = []; for (var i = 0; i < n * n; i++) P.push([0.5 + (r() - 0.5) * jit, 0.5 + (r() - 0.5) * jit, r()]); return function (x, y) { x *= n; y *= n; var xi = Math.floor(x), yi = Math.floor(y), a = 9, b = 9, id = 0; for (var q = -1; q < 2; q++) for (var p = -1; p < 2; p++) { var c = P[((yi + q) % n + n) % n * n + ((xi + p) % n + n) % n], dx = xi + p + c[0] - x, dy = yi + q + c[1] - y, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; id = c[2]; } else if (d < b) b = d; } return [a, b, id]; }; }
  var PAT = null;
  function patterns(T) {
    if (PAT) return PAT;
    var N = 512, A = new Uint8Array(N * N * 4), M = 256, C = new Uint8Array(M * M * 4), x, y, i;
    var dents = cells(14, 11, 0.8), n4 = lattice(4, 3), n9 = lattice(9, 5), n23 = lattice(23, 7), n60 = lattice(60, 8), crack = cells(5, 21, 0.95), crack2 = cells(11, 23, 0.95);
    var S = scroll(N);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var u = x / N, v = y / N; i = (y * N + x) * 4;
      // R: hammer marks, shallow overlapping bowls; G: folded steel, lines drawn out and curled round; B: scrollwork; A: cracks, wide and hair ones
      var d = dents(u, v); var rim = Math.exp(-(d[1] - d[0]) * 7); A[i] = 255 * Math.min(1, d[0] * d[0] * 1.5 * (1 - 0.4 * rim) + d[2] * 0.12 * (1 - rim));
      var w = n4(u, v) * 1.6 + n9(u, v) * 0.55 + n23(u, v) * 0.12, l = 0.5 + 0.5 * Math.sin((w * 5 + v * 9) * 2 * Math.PI); A[i + 1] = 255 * Math.pow(l, 1.6);
      A[i + 2] = S[y * N + x];
      var ux = u + (n9(u, v) - 0.5) * 0.09, vx = v + (n9(v, u) - 0.5) * 0.09, c = crack(ux, vx), c2 = crack2(ux, vx), gate = n4(v, u);
      A[i + 3] = 255 * Math.max(Math.max(0, 1 - (c[1] - c[0]) / (0.05 + 0.09 * n9(u, v))), Math.max(0, 1 - (c2[1] - c2[0]) / 0.07) * 0.6 * Math.max(0, Math.min(1, (gate - 0.45) * 5)));
    }
    var R = rng(99), star = new Float32Array(M * M), scr = new Float32Array(M * M), q, t;
    for (i = 0; i < 70; i++) { q = Math.floor(R() * M * M); star[q] = 0.35 + 0.65 * R() * R(); }
    for (i = 0; i < 90; i++) { var sx = R() * M, sy = R() * M, an = (R() - 0.5) * 1.1 + (R() < 0.3 ? 1.4 : 0), ln = 12 + R() * 50, k = 0.4 + 0.6 * R(); for (t = 0; t < ln; t++) { q = ((Math.round(sy + Math.sin(an) * t) % M + M) % M) * M + (Math.round(sx + Math.cos(an) * t) % M + M) % M; scr[q] = Math.max(scr[q], k * Math.sin(Math.PI * t / ln)); } }
    for (y = 0; y < M; y++) for (x = 0; x < M; x++) {
      u = x / M; v = y / M; i = (y * M + x) * 4;
      // R: broad blotches; G: scratches; B: specks; A: fine grain
      C[i] = 255 * (n4(u, v) * 0.45 + n9(u, v) * 0.3 + n23(u, v) * 0.17 + n60(u, v) * 0.08); C[i + 1] = 255 * scr[y * M + x]; C[i + 2] = 255 * star[y * M + x]; C[i + 3] = 255 * (n60(u, v) * 0.5 + R() * 0.5);
    }
    var mk = function (D, n) { var t2 = new T.DataTexture(D, n, n, T.RGBAFormat); t2.wrapS = t2.wrapT = T.RepeatWrapping; t2.magFilter = T.LinearFilter; t2.minFilter = T.LinearMipmapLinearFilter; t2.generateMipmaps = true; t2.anisotropy = 4; t2.needsUpdate = true; return t2; };
    var bl = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat); bl.needsUpdate = true;
    return (PAT = { a: mk(A, N), b: mk(C, M), c: mk(stuffs(N), N), black: bl });
  }
  // leather, scales, damask, threads: R pebbles, G scales like roof tiles (high at their lower tips, 0 in the gaps), B the motif, A the weave
  function stuffs(N) {
    var O = new Uint8Array(N * N * 4), peb = cells(38, 31, 0.85), n30 = lattice(30, 41), dm = damask(N), S = 8, x, y, i;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var u = x / N, v = y / N, p = peb(u, v), h = 0; i = (y * N + x) * 4;
      O[i] = 255 * Math.max(0, Math.min(1, (p[1] - p[0]) * 2.2)) * (0.75 + 0.25 * p[2]);
      // (a scale hangs from its middle: the highest row that covers the point lies on top)
      var su = u * S, sv = v * S * 1.5, r0 = Math.floor(sv);
      for (var r = r0 + 2; r >= r0 - 1; r--) {
        var c = Math.floor(su - ((r % 2 + 2) % 2 ? 0.5 : 0) + 0.5) + ((r % 2 + 2) % 2 ? 0.5 : 0), dx = Math.abs(su - c), dy = r + 0.5 - sv;   // (dy > 0: below its middle)
        var rim = 0.5 - 0.5 * Math.pow(Math.max(0, dy) / 1.25, 2.2); if (dy > 1.25 || dy < -0.9 || dx > rim) continue;
        var e = Math.min(1, (rim - dx) / 0.09); h = (0.35 + 0.65 * Math.max(0, Math.min(1, (dy + 0.3) / 1.4))) * (0.25 + 0.75 * e) * (1 - 0.16 * Math.exp(-dx * dx * 120)); break;
      }
      O[i + 1] = 255 * h; O[i + 2] = dm[y * N + x];
      var tx = u * 64, ty = v * 64, ov = (Math.floor(tx) + Math.floor(ty)) % 2, th = ov ? Math.sin(Math.PI * (tx % 1)) * (0.6 + 0.4 * Math.sin(Math.PI * (ty % 1))) : Math.sin(Math.PI * (ty % 1)) * (0.6 + 0.4 * Math.sin(Math.PI * (tx % 1)));
      O[i + 3] = 255 * Math.min(1, th * (0.62 + 0.38 * (ov ? n30(u, 0.3) : n30(0.7, v))) * (ov ? 1 : 0.8));
    }
    return O;
  }
  // a damask: a lily with two curled leaves in every field of an ogee net, half dropped
  function damask(N) {
    var c = document.createElement('canvas'); c.width = c.height = N; var x = c.getContext('2d', { willReadFrequently: true }), K = N / 2; x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
    var petal = function (a, l, w) { x.save(); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w, -l * 0.3, w * 0.9, -l * 0.7, 0, -l); x.bezierCurveTo(-w * 0.9, -l * 0.7, -w, -l * 0.3, 0, 0); x.fill(); x.restore(); };
    for (var j = -1; j <= 4; j++) for (var i = -1; i <= 3; i++) {
      x.save(); x.translate((i + (j % 2 ? 0.5 : 0)) * K, N - j * K * 0.5); x.scale(K / 100, K / 100);
      x.lineWidth = 3.2; [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(0, 50); x.bezierCurveTo(s * 8, 24, s * 50, 26, s * 50, 0); x.stroke(); x.beginPath(); x.moveTo(0, -50); x.bezierCurveTo(s * 8, -24, s * 50, -26, s * 50, 0); x.stroke(); });
      x.translate(0, 10); petal(0, 36, 13); petal(Math.PI, 24, 6); x.lineWidth = 4; [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(0, 2); x.bezierCurveTo(s * 12, -6, s * 15, -26, s * 25, -20); x.bezierCurveTo(s * 32, -14, s * 24, -6, s * 19, -11); x.stroke(); }); x.fillRect(-9, 0, 18, 4);
      x.restore();
    }
    var d = x.getImageData(0, 0, N, N).data, o = new Uint8Array(N * N); for (i = 0; i < o.length; i++) o[i] = d[(N - 1 - Math.floor(i / N)) * N * 4 + (i % N) * 4]; return o;
  }
  // scrollwork: vines that curl into spirals with leaves on them, drawn so the picture tiles
  function scroll(N) {
    var c = document.createElement('canvas'); c.width = c.height = N; var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
    var K = N / 4;
    function leaf(px, py, a, s) { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(s * 0.45, -s * 0.42, s, 0); x.quadraticCurveTo(s * 0.45, s * 0.2, 0, 0); x.fill(); x.restore(); }
    function curl(cx, cy, r, a0, dir) {   // a spiral from its rim in to its eye, leaves along its outer side
      x.lineWidth = K * 0.075; x.beginPath(); for (var i = 0; i <= 60; i++) { var t = i / 60, a = a0 + dir * t * 4.3 * Math.PI / 1.6, q = r * (1 - t * 0.86); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.stroke();
      x.beginPath(); x.arc(cx + 0, cy + 0, r * 0.13, 0, 7); x.fill();
      for (i = 0; i < 5; i++) { t = 0.04 + i * 0.1; a = a0 + dir * t * 4.3 * Math.PI / 1.6; q = r * (1 - t * 0.86); leaf(cx + Math.cos(a) * q, cy + Math.sin(a) * q, a + dir * 0.7, r * (0.5 - i * 0.05)); }
    }
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
      x.save(); x.translate(ox * N, oy * N);
      for (var j = 0; j < 2; j++) for (var i = 0; i < 2; i++) {
        var X = (i * 2 + 1 + (j ? 1 : 0)) * K, Y = (j * 2 + 1) * K, s = (i + j) % 2 ? 1 : -1;
        curl(X, Y, K * 0.72, s > 0 ? Math.PI : 0, s);
        x.lineWidth = K * 0.075; x.beginPath(); x.moveTo(X - s * K * 0.72, Y); x.bezierCurveTo(X - s * K * 0.8, Y + K * 0.9, X + s * K * 0.2, Y + K * 0.75, X + s * K * 0.28, Y + K * 1.28); x.stroke();   // (its stem to the next row)
        leaf(X + s * K * 0.95, Y - K * 0.35, s > 0 ? -0.9 : Math.PI + 0.9, K * 0.42); leaf(X + s * K * 0.95, Y - K * 0.35, s > 0 ? 0.8 : Math.PI - 0.8, K * 0.36);
      }
      x.restore();
    }
    var d = x.getImageData(0, 0, N, N).data, o = new Uint8Array(N * N); for (i = 0; i < o.length; i++) o[i] = d[i * 4]; return o;
  }

  // ---------------------------------------------------------------- worn edges and hollows
  // at every point: how its neighbours' normals part (an edge, > 0) or close (a hollow, < 0), over the way to them; points on the same spot count as one
  function edges(T, g, unit, limb) {
    var p = g.attributes.position.array, na = g.attributes.normal, ix = g.index.array, n = p.length / 3, id = new Int32Array(n), M = new Map(), m = 0, i, j, k, s;
    var P = [], q = unit / 0.0004;   // (0.4 mm)
    for (i = 0; i < n; i++) { k = Math.round((p[i * 3] * q) + 8192) + ',' + Math.round((p[i * 3 + 1] * q) + 8192) + ',' + Math.round((p[i * 3 + 2] * q) + 8192); j = M.get(k); if (j === undefined) { M.set(k, j = m++); P.push(p[i * 3] * unit, p[i * 3 + 1] * unit, p[i * 3 + 2] * unit); } id[i] = j; }
    var Nn = new Float32Array(m * 3), E = new Float32Array(m), W = new Float32Array(m);
    for (i = 0; i < n; i++) { j = id[i] * 3; Nn[j] += na.getX(i); Nn[j + 1] += na.getY(i); Nn[j + 2] += na.getZ(i); }
    for (i = 0; i < m; i++) { s = Math.hypot(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]) || 1; Nn[i * 3] /= s; Nn[i * 3 + 1] /= s; Nn[i * 3 + 2] /= s; }
    var edge = function (a, b) { if (a === b) return; a *= 3; b *= 3; var dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = dx * dx + dy * dy + dz * dz; if (l < 1e-10) return; var c = ((Nn[b] - Nn[a]) * dx + (Nn[b + 1] - Nn[a + 1]) * dy + (Nn[b + 2] - Nn[a + 2]) * dz) / Math.sqrt(l); l = Math.sqrt(l); E[a / 3] += c; E[b / 3] += c; W[a / 3] += l; W[b / 3] += l; };   // (its turn over the way there: 1 / the radius)
    for (i = 0; i < ix.length; i += 3) { edge(id[ix[i]], id[ix[i + 1]]); edge(id[ix[i + 1]], id[ix[i + 2]]); edge(id[ix[i + 2]], id[ix[i]]); }
    for (i = 0; i < m; i++) E[i] = W[i] ? E[i] / W[i] : 0;
    // (once with its neighbours: the bakes' single bumps go, an edge stays)
    var F = new Float32Array(m), G = new Float32Array(m); for (i = 0; i < ix.length; i += 3) for (j = 0; j < 3; j++) { var a = id[ix[i + j]], b = id[ix[i + (j + 1) % 3]]; F[a] += E[b]; F[b] += E[a]; G[a]++; G[b]++; }
    var o = new Int8Array(n * 4); for (i = 0; i < n; i++) { j = id[i]; var o1 = (E[j] * 0.5 + (G[j] ? F[j] / G[j] : 0) * 0.5); q = o1 < 0 ? -1 : 1; o[i * 4] = 127 * q * Math.max(0, Math.min(1, (Math.abs(o1) - 24) / 90)); if (limb) o[i * 4 + 1] = 127 * limb[i]; }   // (a limb's or a breastplate's own roundness, 24 a metre, is no edge)
    g.setAttribute('aEdge', new T.BufferAttribute(o, 4, true));
  }

  // ---------------------------------------------------------------- the shader
  var VERT = 'attribute vec4 aEdge;\nattribute vec3 aFin;\nuniform float uFinU;\nvarying vec3 vFinP;\nvarying vec3 vFinN;\nvarying float vFinE;\nvarying float vFinL;\n';
  var HEAD = [
    'uniform sampler2D uFinMask, uFinGlow, uFinA, uFinB, uFinC;',
    'uniform vec3 uFinLum, uFinPlate, uFinTrim, uFinCloth, uFinEdge, uFinGrime, uFinEngC, uFinSheen, uFinHot, uFinMot, uFinDip;',
    'uniform vec4 uFinS1, uFinS2, uFinS3, uFinS4;',   // S1: plate roughness, metalness, trim roughness, detail; S2: edge, grime, grime on the open plate, mottling; S3: hammer, damascus, engraving, scrollwork; S4: sheen, specks, mirror, glow
    'uniform vec3 uFinG, uFinH, uFinCore; uniform vec2 uFinI;',                             // cracks, a glow picture there (0 / 1), the pulse
    // K1: pebbles, scales, weave, damask; K2: tiles a metre (scales, pebbles, threads; the motif), nap, how the trim mirrors; K3: wood grain, dashes, 0 metal, 1 cloth and wood, 2 leather; D: dip amount, up to, the piece's foot, 1 / its height
    'uniform vec4 uFinK1, uFinK2, uFinD; uniform vec3 uFinK3;',
    'varying vec3 vFinP;', 'varying vec3 vFinN;', 'varying float vFinE;', 'varying float vFinL;',
    'vec4 finTri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }',
    'float finH(vec3 p, vec3 w) { vec4 a = finTri(uFinA, p * mix(3.6, 5.2, uFinS3.w) * (1.0 + 2.0 * min(uFinK3.z, 1.0)), w); return a.r * uFinS3.x * 0.0022 - a.b * uFinS3.z * uFinS3.w * (uFinK3.z > 0.0 ? 0.0004 : 0.0007); }',
    'float finH2(vec3 p, vec3 w) { vec4 a = finTri(uFinC, p * uFinK2.x, w); return a.r * uFinK1.x * 0.0007 + a.g * uFinK1.y * 0.012 / uFinK2.x + a.a * uFinK1.z * 0.0006; }',
    ''].join('\n');
  // after the colour map
  var COLOUR = [
    '  vec4 fMk = texture2D(uFinMask, vMapUv); vec3 fM = fMk.rgb, fW = pow(abs(normalize(vFinN)), vec3(5.0)); fW /= fW.x + fW.y + fW.z;',
    // what is no metal: patterns lie one way at a time (a narrow blend, the front's before the top's), and near hems, cuffs and borders (the mask's alpha: mask.py --hem), nearly gone on the open cloth
    '  float fNm = min(uFinK3.z, 1.0), fHd = step(1.5, uFinK3.z), fEmb = 1.0; vec3 fWn = fW;',
    '  if (fNm > 0.0) { fWn = pow(abs(normalize(vFinN)) * vec3(1.0, 0.8, 1.12), vec3(18.0)); fWn /= fWn.x + fWn.y + fWn.z; fEmb = mix(0.12, 1.0, smoothstep(0.2, 0.75, (1.0 - fMk.a) / 0.75)); }',
    '  float fAll = min(1.0, fM.r + fM.g + fM.b), fMet = min(1.0, fM.r + fM.g), fHot = 0.0, fGr = 0.0, fEd = 0.0, fStar = 0.0, fScr = 0.0;',
    '  vec3 fPat = vFinP;',
    '  {',
    '    float fL = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));',
    '    vec4 fA = finTri(uFinA, fPat * mix(3.6, 5.2, uFinS3.w) * (1.0 + 2.0 * fNm), fWn), fB = finTri(uFinB, fPat * 1.7, fW), fC = finTri(uFinB, fPat.yzx * 6.1 + 0.37, fW.yzx);',
    '    float fN = fB.r * 0.6 + fC.r * 0.4;',
    '    vec3 fr = pow(clamp(vec3(fL) / uFinLum, 0.12, 4.0), vec3(uFinS1.w, uFinS1.w * 0.8, 0.75));',
    '    vec3 pl = uFinPlate * fr.x * (1.0 + (fN - 0.5) * 2.4 * uFinS2.w), tr = uFinTrim * min(fr.y, 1.9), cl = uFinCloth * min(fr.z, 2.6) * (0.92 + 0.16 * fC.r);',
    '    vec4 fD = vec4(0.0); float fDm = 0.0;',
    '    if (uFinK3.z > 0.0) {',                                                                         // (leather, cloth, wood)
    '      fD = finTri(uFinC, fPat * uFinK2.x, fWn); fDm = uFinK1.w > 0.0 ? finTri(uFinC, fPat * uFinK2.y, fWn).b * fEmb : 0.0;',
    '      pl *= 1.0 - uFinK1.x * 0.42 * (1.0 - fD.r); pl *= mix(1.0, 0.22 + 1.05 * fD.g, uFinK1.y); pl = mix(pl, uFinMot * fr.x, uFinK1.y * 0.5 * smoothstep(0.62, 0.95, fD.g));',
    '      float fWv = 1.0 + uFinK1.z * (fD.a - 0.5) * 0.75; pl *= fWv; cl *= fWv;',
    '      if (uFinK3.x > 0.0) { float g1 = finTri(uFinA, fPat * vec3(8.0, 0.7, 8.0), fW).g, g2 = finTri(uFinB, fPat * vec3(16.0, 0.9, 16.0), fW).a; pl = mix(pl, uFinMot * fr.x, uFinK3.x * clamp(smoothstep(0.25, 0.85, g1) * 0.7 + (g2 - 0.5) * 0.8, 0.0, 1.0)); }',
    '      if (uFinK3.y > 0.0) pl = mix(pl, uFinGrime, uFinK3.y * 0.85 * smoothstep(0.12, 0.45, finTri(uFinB, fPat.yxy * vec3(9.0, 2.0, 9.0), fW).g));',
    '      float fHy = (vFinP.y - uFinD.z) * uFinD.w + (fN - 0.5) * 0.25; pl = mix(pl, uFinDip * mix(1.0, fr.x, 0.8), uFinD.x * (1.0 - smoothstep(uFinD.y * 0.25, uFinD.y, fHy)));',
    '      pl *= 1.0 + 0.55 * uFinK1.w * (fDm - 0.35 * fEmb);',                                            // (damask: the same thread, turned to the light)
    // leather: dark in its creases, rubbed brown where it is handled, boots and bracers a step darker and browner than the jerkin
    '      if (fHd > 0.0) { pl *= 1.0 - 0.5 * smoothstep(0.0, 0.5, -vFinE); pl = mix(pl, uFinEdge * fr.x * 0.5, 0.32 * smoothstep(0.46, 0.62, fN)); pl = mix(pl, vec3(0.040, 0.022, 0.013) * fr.x + pl * 0.25, 0.55 * vFinL); }',
    '    }',
    '    pl *= 1.0 - uFinS3.x * 0.30 * (0.45 - fA.r);',                                                 // (the bowls of the hammer hold a little shade)
    '    pl *= mix(1.0, 0.52 + 1.25 * fA.g, uFinS3.y);',                                                // folded steel
    '    fScr = fC.g * smoothstep(0.42, 0.62, fB.r) * (1.0 - uFinS3.w);',
    // fine lines: the vine's stems alone, thin and faint; rich: all of it, its ground a little darker
    '    float fE = fA.b * uFinS3.z * mix(0.75 * smoothstep(0.35, 0.6, fB.r), 1.0, uFinS3.w) * fEmb;',
    '    pl = mix(pl, mix(uFinEngC * min(fr.x, 1.4), pl * 1.5 + uFinEngC * 0.12, fNm), fE);',
    '    fGr = uFinS2.y * max(smoothstep(0.02, 0.45, -vFinE + (fN - 0.5) * 0.55), uFinS2.z * smoothstep(0.52, 0.66, fN));',
    '    pl = mix(pl, uFinGrime * (0.7 + 0.6 * fC.r), fGr); tr = mix(tr, uFinGrime, fGr * 0.5);',
    '    float fE0 = smoothstep(0.16, 0.5, vFinE + (fN - 0.5) * 0.3); fEd = uFinS2.x * clamp(fE0 + fScr * 0.4, 0.0, 1.0) * (1.0 - fGr);',
    '    pl = mix(pl, uFinEdge * (0.75 + 0.25 * fr.x), fEd); tr = mix(tr, min(uFinTrim * mix(1.7, 5.0, fNm), vec3(1.0)), mix(fEd * 0.5, fE0 * 0.6, fNm)); tr *= 1.0 - 0.35 * fNm * (fN - 0.4);',
    '    fStar = uFinS4.y * fM.r * smoothstep(0.10, 0.5, max(finTri(uFinB, fPat * 5.0, fW).b, fC.b));',
    '    fHot = uFinS4.w * mix(max(fM.r * uFinG.x * mix(mix(smoothstep(0.12, 0.75, fA.a), 1.0 - smoothstep(0.02, 0.3, fD.g), uFinK1.y), 0.0, step(0.01, uFinK1.w)) * smoothstep(0.42, 0.6, fB.r + max(0.0, -vFinE) * 0.4), fM.g * mix(uFinH.y > 0.0 ? uFinH.x * (0.45 + 0.75 * smoothstep(0.42, 0.62, fB.r)) : 0.85, max(0.35 * fE0, uFinH.x * (0.62 + 0.38 * fE0) * (0.7 + 0.6 * fC.r)), fNm) * smoothstep(0.45 - 0.3 * step(0.001, uFinH.x), 1.3 - 0.6 * step(0.001, uFinH.x), fr.y)) * mix(1.0, uFinH.y, uFinG.y), texture2D(uFinGlow, vMapUv).r, uFinG.y * (1.0 - step(0.001, uFinH.y)));',
    '    if (uFinI.x + uFinI.y > 0.0) { vec3 q = sampledDiffuseColor.rgb; float qr = max(q.r, 0.001);',
    '      vec3 q2 = texture2D(map, vMapUv, 5.0).rgb; float thin = smoothstep(0.1, 0.45, (q.r - q2.r) / qr), pt = mix(0.3, 1.0, thin) * smoothstep(0.13, 0.36, q.r) * (1.0 - smoothstep(0.34, 0.44, q.g / qr)) * (1.0 - smoothstep(0.05, 0.1, q.b / qr));',
    '      float vn = min(1.0, fM.b + fM.g + fM.r) * smoothstep(0.92, 1.15, q.r / max(q.g, 0.001)) * smoothstep(0.065, 0.15, fL) * mix(0.25, 1.0, thin) * (1.0 - smoothstep(0.5, 0.75, q.b / qr));',
    '      fHot = max(fHot, uFinS4.w * max(uFinI.x * pt, uFinI.y * vn)); }',
    '    if (uFinH.y > 0.0) fHot = max(fHot, uFinS4.w * uFinG.y * texture2D(uFinGlow, vMapUv).r);',
    // (the last cloth: a thin thread that runs along its hems, brighter and fainter as it goes)
    '    if (uFinK1.w > 0.0 && uFinS4.w > 0.0) { float fH1 = (1.0 - fMk.a) / 0.75, fw = max(fwidth(fH1), 0.02); fHot = max(fHot, uFinS4.w * fM.r * 0.8 * smoothstep(0.3 - uFinH.z * 3.0, 0.6 - uFinH.z * 3.0, fC.r) * (1.0 - smoothstep(0.02 + uFinH.z, 0.02 + uFinH.z + fw, abs(fH1 - 0.80)))); }',
    '    diffuseColor.rgb = (sampledDiffuseColor.rgb * (1.0 - fAll) + pl * fM.r + tr * fM.g + cl * fM.b) * diffuse;',
    '  }', ''].join('\n');
  var ROUGH = [
    '  float fTr = 0.75;\n#ifdef USE_ROUGHNESSMAP\n  fTr = texelRoughness.g;\n#endif\n  { float fr1 = clamp(uFinS1.x * (0.72 + 0.56 * fTr) + fGr * 0.3 - fEd * 0.08, 0.08, 1.0), fr2 = clamp(uFinS1.z * (0.72 + 0.5 * fTr) + fGr * 0.2, 0.08, 1.0);',
    '    roughnessFactor = roughnessFactor * (1.0 - fAll) + fr1 * fM.r + fr2 * fM.g + 0.86 * fM.b; }', ''].join('\n');
  var METALN = '  metalnessFactor = metalnessFactor * (1.0 - fAll) + (uFinS1.y * fM.r + 0.8 * fM.g) * (1.0 - 0.75 * fGr) * (1.0 - fHot * 0.6);\n';
  // the patterns' relief (as three's bump map does it, from the height at this point and one pixel over)
  var RELIEF = [
    '  if (uFinS3.x + uFinS3.z * uFinS3.w > 0.0) {',
    '    vec3 px = dFdx(fPat), py = dFdy(fPat); float h0 = finH(fPat, fWn); vec2 dh = vec2(finH(fPat + px, fWn) - h0, finH(fPat + py, fWn) - h0) * fM.r * fEmb;',
    '    vec3 sx = normalize(dFdx(vViewPosition)) * length(px), sy = normalize(dFdy(vViewPosition)) * length(py), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);',
    '    vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(max(abs(det), 1e-9) * normal + gr);',
    '  }',
    '  if (uFinK1.x + uFinK1.y + uFinK1.z > 0.0) {',
    '    vec3 px = dFdx(fPat), py = dFdy(fPat); float h0 = finH2(fPat, fWn); vec2 dh = vec2(finH2(fPat + px, fWn) - h0, finH2(fPat + py, fWn) - h0) * (fM.r + fM.b * step(0.01, uFinK1.z));',
    '    vec3 sx = normalize(dFdx(vViewPosition)) * length(px), sy = normalize(dFdy(vViewPosition)) * length(py), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);',
    '    vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(max(abs(det), 1e-9) * normal + gr);',
    '  }', ''].join('\n');
  var EMIT = [
    '  totalEmissiveRadiance += mix(uFinHot, uFinCore, smoothstep(0.6, 1.0, fHot) * 0.55) * fHot * fHot * 1.7 * uFinG.z + vec3(0.75, 0.86, 1.0) * fStar * 0.55;', ''].join('\n');
  var MIRROR = [
    '  {',
    '    vec3 fV = normalize(vViewPosition), fUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), fRv = reflect(-fV, normal);',
    '    float fFr = pow(1.0 - min(abs(dot(fV, normal)), 1.0), 4.0), fRo = material.roughness;',
    '    vec3 fF = material.specularColor + (max(vec3(1.0 - fRo), material.specularColor) - material.specularColor) * fFr;',
    '    float fSoft = 1.0 - fNm * (0.8 * fM.r + 0.88 * fM.b); reflectedLight.directSpecular *= fSoft;',   // (leather, cloth and wood hardly mirror anything)
    '    vec3 fSh = uFinSheen * uFinS4.x * (0.10 + 0.9 * fFr);',
    '    #if ! defined( USE_ENVMAP ) && NUM_HEMI_LIGHTS > 0',
    '      float fu = dot(fRv, fUp), fs = fRv.x, w = 0.05 + fRo * 0.5;',                                 // (a pale sky over a dark floor, a bright band at the horizon's height and a window to the left)
    '      float fk = mix(0.10, 0.95, smoothstep(-0.25 - w, 0.25 + w, fu)) + (1.0 - fRo) * (1.5 * smoothstep(0.55, 0.0, abs(fu - 0.42) / (0.35 + w)) + 1.3 * smoothstep(0.30 + w, 0.0, abs(fs + 0.55)) * smoothstep(-0.2, 0.3, fu));',
    '      vec3 fS = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-0.3, 0.3, fu)) + 0.10;',
    '      reflectedLight.indirectSpecular += (fM.r * uFinS4.z * fSoft + fM.g * uFinK2.w) * fS * fk * (fF * 1.15 + fSh * (0.5 - 0.3 * fNm));',
    '    #else',
    '      reflectedLight.indirectSpecular += fMet * fSh * 0.35;',
    '    #endif',
    '    #if NUM_HEMI_LIGHTS > 0',                                                                       // (a nap: soft light at the rim, a little less where one looks straight into it)
    '      { float fz = uFinK2.z * (fM.r + 0.6 * fM.b), nv = min(abs(dot(fV, normal)), 1.0); reflectedLight.directDiffuse *= 1.0 - 0.22 * min(fz, 1.0) * nv; reflectedLight.indirectDiffuse += fz * diffuseColor.rgb * hemisphereLights[0].skyColor * pow(1.0 - nv, 2.0) * 0.9; }',
    '    #endif',
    '    if (dot(fV, normal) < 0.0) reflectedLight.indirectSpecular *= 0.3;',   // (a baked normal that looks away from the eye at a plate's rim: no white flecks there)
    '  }', ''].join('\n');
  function put(fs, chunk, add) { var t = '#include <' + chunk + '>'; if (fs.indexOf(t) < 0) console.warn('AFKFinish: no ' + chunk); return fs.replace(t, t + '\n' + add); }
  function wire(sh, U) {
    for (var k in U) sh.uniforms[k] = U[k];
    sh.vertexShader = VERT + put(sh.vertexShader, 'begin_vertex', '  vFinP = (dot(aFin, aFin) > 0.0 ? aFin : position) * uFinU; vFinN = normal; vFinE = aEdge.x; vFinL = aEdge.y;');
    var fs = sh.fragmentShader;
    fs = put(fs, 'map_fragment', COLOUR); fs = put(fs, 'roughnessmap_fragment', ROUGH); fs = put(fs, 'metalnessmap_fragment', METALN); fs = put(fs, 'normal_fragment_maps', RELIEF);
    fs = put(fs, 'emissivemap_fragment', EMIT); fs = put(fs, 'lights_fragment_end', MIRROR);
    sh.fragmentShader = HEAD + fs;
  }
  function apply(T, m, o) {
    var f = o.fin, P = patterns(T), L = (o.lum || DEF_LUM).map(function (v, i) { return v > 0.002 ? v : DEF_LUM[i]; });
    // (DC3D switches three's colour management off: the table's colours are as seen, the shader's are linear)
    var c = function (h) { var q = new T.Color(h || '#000000'); if (T.ColorManagement && T.ColorManagement.enabled === false) q.convertSRGBToLinear(); return { value: q }; }, v4 = function (a, b, d, e) { return { value: new T.Vector4(a || 0, b || 0, d || 0, e || 0) }; };
    var e = f.edge || [], g = f.grime || [], n = f.eng || [], s = f.sheen || [], w = f.glow || [], h = f.hot || [], sc = f.scales || [], dk = f.dmk || [], wd = f.wood || [], dp = f.dip || [], bx = o.box, Y = bx ? [bx[1], 1 / Math.max(1e-3, bx[4] - bx[1])] : [0, 1], rf = f.refl == null ? 1 : f.refl;
    var U = {
      uFinMask: { value: o.mask }, uFinGlow: { value: o.glow || P.black }, uFinA: { value: P.a }, uFinB: { value: P.b }, uFinC: { value: P.c }, uFinU: { value: o.unit || 1 },
      uFinLum: { value: new T.Vector3(L[0], L[1], L[2]) }, uFinPlate: c(f.plate[0]), uFinTrim: c(f.trim[0]), uFinCloth: c(f.cloth || '#6a1a24'), uFinEdge: c(e[0]), uFinGrime: c(g[0]), uFinEngC: c(n[0]), uFinSheen: c(s[0]), uFinHot: c(w[0]), uFinMot: c(f.mot), uFinDip: c(dp[0]),
      uFinS1: v4(f.plate[1], f.plate[2], f.trim[1], f.det == null ? 0.7 : f.det), uFinS2: v4(e[1], g[1], g[2], f.mott), uFinS3: v4(f.ham, f.dam, n[1], n[2]), uFinS4: v4(s[1], f.spk, rf, w[1]),
      uFinK1: v4(f.grain, sc[0], f.weave, dk[0]), uFinK2: v4(sc[1] || 6, dk[1] || 4, f.fuzz, f.trefl == null ? rf : f.trefl), uFinK3: { value: new T.Vector3(wd[0] || 0, wd[1] || 0, f.fam === 'metal' ? 0 : f.fam === 'hide' ? 2 : 1) }, uFinD: v4(dp[1], dp[2], Y[0], Y[1]),
      uFinG: { value: new T.Vector3(w[2] || 0, o.glow ? 1 : 0, 1) }, uFinH: { value: new T.Vector3(h[0] || 0, h[1] || 0, h[2] || 0) }, uFinI: { value: new T.Vector2(h[3] || 0, h[4] || 0) }, uFinCore: w[3] ? c(w[3]) : { value: new T.Color().setRGB(1, 0.42, 0.08) }
    };
    m.userData.fin = U; m.userData.finTier = f.tier; m.userData.texs = [o.mask].concat(o.glow ? [o.glow] : []);
    return function (sh) { wire(sh, U); };
  }
  function beat(m, t) { var U = m.userData.fin; if (U && U.uFinS4.value.w > 0) U.uFinG.value.z = 0.78 + 0.22 * Math.sin(t * 1.5) + 0.05 * Math.sin(t * 5.3 + 1.1); }

  // (its own light, for the picture's glow (AFKPost.shine): the cracks and the hot trim with their pulse; not the starmetal's specks)
  var OWN = 'vec3(fHot * uFinG.z)', SHINE = 0.42;

  window.AFKFinish = { OWN: OWN, SHINE: SHINE, get: get, famOf: famOf, apply: apply, edges: edges, beat: beat, FAMILIES: FAMILIES, CLOTH: CLOTH, HUE: HUE, OVER: OVER, AS_MADE: AS_MADE };
})();
