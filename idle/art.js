/* ==========================================================================
   Depthcrawl Idle - art.js
   --------------------------------------------------------------------------
   Every piece of 2D art, palette, data table and sound effect of Depthcrawl,
   lifted out of depthcrawl.html into one dependency-free classic script.
   Defines exactly one global: DCArt. No network, no three.js, no DOM element
   needs to exist (offscreen canvases are created with document.createElement).

   The painters, recipes and tables are copied verbatim from depthcrawl.html
   (the region between the BEGIN/END DEPTHCRAWL markers); drawMonster output
   is pixel-identical to the game's own portrait panels at the same size.

   CONVENTIONS
     * Every draw call is (ctx, <what>, cx, cy, size, opts): the thing is drawn
       centred on (cx,cy) in a size x size box, in the ctx's current user
       space. ctx state (transform, alpha, styles) is left as it was found.
     * HiDPI: scale the ctx (ctx.scale(dpr,dpr)) and draw in CSS pixels; the
       internal sprite cache renders at the ctx's real device resolution.
     * Results are cached per (thing, pixel size). Animating `size` every
       frame defeats the cache - animate with ctx.scale()/translate() around a
       fixed size instead, or use the *Sprite() canvases.
     * Common draw opts (all painted/cached draws):
         fit   'box'  the game's -50..50 authoring box maps onto the size box:
                      every creature stands on the same baseline (feet at
                      about cy + 0.43*size) and keeps its relative height.
                      Auras/glows may spill up to 16% outside the box.
               'crop' the art is cropped to its real bounds and scaled to fit
                      inside the box (how the game sizes map and HUD icons).
         align 'bottom'|'top'   (fit:'crop' only) rest on the box's bottom/top
                      edge instead of centring vertically.
         alpha 0..1   opacity.
         flash 0..1   white hit-flash overlay strength.

   ---------------------------------------------------------------- PALETTE
   DCArt.COL            {amber, green, red, dim, gold, cyan, purple, text, blue,
                         yellow, white, floor, wall, logdefault, bossOrange,
                         tavern, brightGreen, brightRed, encounter, copper,
                         mythic}  - css colour strings
   DCArt.QUALITY        [{index, name, color, cssClass}] x5:
                         0 Normal, 1 Magic, 2 Rare, 3 Set, 4 Unique
                         (cssClass = theme.css class: qN qMagic qRare qSet qUnique)
   DCArt.qualityColor(q)            -> css colour for quality 0..4
   DCArt.RUNES          ['Ash','Bone','Iron','Void']
   DCArt.RUNE_COLORS    {Ash, Bone, Iron, Void} ; DCArt.runeColor(name)

   -------------------------------------------------------------- CREATURES
   DCArt.ROSTER_KEYS    ['dungeon','beast','swamp','desert','tundra','sea',
                         'human','cultist','construct','undead']
   DCArt.ROSTERS[key]   array of exactly 20 entries, index i = level i+1,
                        merged over the base level curve exactly as the game's
                        pickSkinnedMonsterEntry() does:
       { lvl, nm, sym, hd, ac, atk, dmg1, dmg2, xp, undead, rgb:[r,g,b],
         abilities:[string], art:[recipe],
         // added for convenience:
         roster, color:'rgb(r,g,b)', painted:bool, h, lift, spirit }
       hd = d8 hit dice, dmg1 d dmg2 = damage dice, h = standing height
       relative to a man-sized creature (0.42 rat .. 1.34 giant/dragon),
       lift = hover height (spirits), spirit = translucent.
       ALL 200 roster creatures have a painted portrait (painted === true);
       their `art` recipe (the older body-plan silhouette) is still available
       through opts.flat / drawRecipe.
   DCArt.ROSTER_INFO[key] { name, site, theme, bg, floor, edge, accent, bright }
       name   display name ('The Dungeon', 'The Wild Forest', 'The Swamp',
              'The Desert', 'The Tundra', 'The Open Sea', 'The Castle',
              'The Sunken Temple', 'The Mine', "The Necromancer's Tower")
       theme  texture/backdrop theme key (see BACKDROPS)
       bg / floor / edge   dark backdrop tones from the game's 2D map palette
       accent the game's map colour for that site/terrain; bright = its
              brighter badge colour. site = EXTRA_ART site icon name or null.
   DCArt.drawMonster(ctx, entry, cx, cy, size, opts)
       Best art the game has for the creature: the painted portrait when
       monsterPortraitFor(entry.nm, entry.undead) finds one (matched by name,
       longest contained name wins, so "Champion ghoul" works), otherwise the
       shaded recipe entry.art in entry.rgb. `entry` may be a roster entry,
       any {nm, undead?, art?, rgb?|color?} object, or just a name string.
       opts: common opts plus
         corrupted  violet-tainted variant (purple wash on portraits, the
                    game's COL.purple on recipes)
         flat       force the flat one-colour recipe silhouette (needs art)
         color      override the recipe colour (recipes only)
       Default fit 'box'. Scale by entry.h yourself if you want giants bigger.
   DCArt.monsterInfo(entryOrName)  -> { painted, h, lift, spirit }
   DCArt.monsterSprite(entry, {corrupted?}) -> { img, shade, wht, aspect } | null
       The game's own billboard sprite (canvases, ~256px, cropped to the art,
       dark outline + rim light + grain): img = art, shade = black silhouette,
       wht = white silhouette, aspect = w/h. Draw with ctx.drawImage.
   DCArt.PORTRAIT_NAMES  every creature name that has a painted portrait
                         (rosters plus extras such as 'imp', 'balor', 'wolf').
   DCArt.COMPANIONS      {wolf, direwolf, winterwolf, bear, directbear, treant,
                          panther, hawk, imp, vrock, succubus, balor}: entries
                          {nm, undead, rgb, art} usable with drawMonster.
   DCArt.drawRecipe(ctx, recipe, color, cx, cy, size, shaded=true)
       Raw recipe drawing, uncached, centred with no offset: size is the full
       -50..50 authoring box. shaded=false gives the flat silhouette.
       Recipe segments: ['e',cx,cy,rx,ry] ellipse, ['c',cx,cy,r] circle,
       ['r',x,y,w,h] rect, ['p',[x,y,...]] polygon, ['l',x1,y1,x2,y2,w] line,
       ['q',x1,y1,cx,cy,x2,y2,w] curve, ['d',cx,cy,r,color] accent dot.
   DCArt.EXTRA_ART[name] = { art:recipe, color }   for drawRecipe:
       mythic encounter villager questgiver summon boat stairsDown stairsUp
       playerSword playerStaff buildingDwarf buildingElf buildingHuman
       buildingOrc siteTown siteDungeon siteCastle siteNecrotower siteTemple
       siteGraveyard siteMine siteLair torch flame goldPile vault corruptChest
       shop tavern blacksmith alchemist exit itemPotion itemWeapon itemMisc
       decoThrone decoBanner decoRune decoAltar decoIdol decoPool decoGrave
       decoOre gearHelmet gearAmulet gearChest gearArms gearLegs gearRing
       gearBow gearWand weaponDagger weaponSword weaponAxe weaponBlunt
       weaponPolearm weaponStaff

   ---------------------------------------------------------------- OBJECTS
   DCArt.OBJECT_KINDS   (painted objects; default fit 'crop')
       gold
       chest chest-gold chest-corrupt
       potion potion-mana potion-strength potion-speed potion-shadow
       potion-poison potion-food
       scroll
       weapon weapon-sword weapon-greatsword weapon-dagger weapon-scimitar
       weapon-axe weapon-greataxe weapon-hammer weapon-mace weapon-club
       weapon-spear weapon-trident weapon-staff weapon-bow weapon-wand
       armor armor-chest armor-head armor-arms armor-legs armor-ring
       armor-amulet
       portal portal-exit portal-flee
       sign sign-sealed
       throne banner banner-necro banner-bard altar idol
       grave grave-1 grave-2 grave-3
       ore stall anvil cauldron tavern flame tomb railing
   DCArt.drawObject(ctx, kind, cx, cy, size, opts)
       opts: common opts, plus painter options that override the preset:
         chest {gold, corrupt}   potion {col:'#hex'}   portal {rgb:'r,g,b'}
         weapon {kind}   armor {kind, metal:'#hex', gem:'#hex'}
         banner {col:'#hex'}   sign {sealed}   grave {v:0..3, stone:'#hex'}
         idol {stone:'#hex', eye:'r,g,b'}
   DCArt.objectSprite(kind, opts) -> { img, shade, wht, aspect } | null
   DCArt.drawFlame(ctx, cx, cy, size, t?, seed?)
       The torch flame with its warm additive glow; pass t (seconds) to
       flicker the way the game's torches do. DCArt.flameFlicker(t, seed)
       -> the 0.72..1.08 scale factor on its own.

   ------------------------------------------------------- HERO AND PEOPLE
   DCArt.drawHero(ctx, className, cx, cy, size, opts)
       opts: common opts plus
         style  'painted' (default) the game's painted figure for that class
                (its town-hub player look: plate+shield Fighter, robed
                Wizard with staff, ...);  'icon' the white map figure
                (sword pose, or staff pose when the weapon is a Quarterstaff)
         race   race name; the game varies the look for names containing
                orc / dwarf / elf / tiefling (others look human)
         weapon (icon only) 'Quarterstaff' forces the staff pose
         shaded, color (icon only)
   DCArt.heroSprite(className, race) -> { img, shade, wht, aspect } | null
   DCArt.drawClassIcon(ctx, className, cx, cy, size, opts)
       The HUD's class emblem (a painted wand, dagger, bow, greataxe, altar,
       idol, staff or sword). Default fit 'crop'.
   DCArt.NPC_KINDS  ['blacksmith','tavern','alchemist','shop','questgiver','villager']
   DCArt.drawNpc(ctx, kind, cx, cy, size, opts)   opts for 'villager':
       {variant:int, race:'human'|'elf'|'dwarf'|'orc'}

   ------------------------------------------------------------------- GEAR
   DCArt.GEAR_SLOTS  [{key,label}]: head necklace weapon chest arms ranged
                     ring1 ring2 legs   (the paper doll's nine slots)
   DCArt.drawGearIcon(ctx, slotKey, item, cx, cy, size, opts)
       The paper-doll slot icon (small one-colour recipe, shaded) in the
       item's quality colour. slotKey: a GEAR_SLOTS key, or 'ring' / 'armor'.
       item: null/undefined = the empty-slot ghost icon, else
         { quality: 0..4,
           // weapons: any one of these picks the archetype icon
           basis: 'Longsword' | name/nm containing a WEAPONS name | baseIndex,
           kind: 'wand' }            // ranged slot: wand instead of bow
       opts: common opts plus {color, flat}. The icons sit small in their box
       like in the game; use fit:'crop' to fill the box.
   DCArt.drawItem(ctx, item, cx, cy, size, opts)
       The richer painted loot icon for an item (default fit 'crop'). item:
         { slot: 'weapon'|'ranged'|'head'|'chest'|'arms'|'legs'|'ring'|'necklace',
           quality: 0..4, name|nm, basis?, baseIndex?,
           kind: 'scroll'|'wand'?, consumable: true? (a potion, coloured by name) }

   ------------------------------------------------------------ DATA TABLES
   DCArt.CLASSES [{index, name, primary:'str'|'dex'|'int'|'wis'|'cha', hpDie,
                   weapon, armor, ability, abilityDesc, charges (-1 = at will),
                   finesse, wandUser}]
       Fighter Rogue Wizard Cleric Barbarian Ranger Paladin Warlock Monk
       Sorcerer Druid
   DCArt.RACES   [{index, name, blurb, stats:{str,dex,con,int,wis,cha},
                   statArray:[6], trait, traitDesc, bonus:{...}, visionBonus}]
   DCArt.WEAPONS [{index, name, d1, d2, bonus, minDepth, dmgType:'pierce'|
                   'blunt'|'slash', classes:[names], range, ranged, slot:
                   'weapon'|'ranged', archetype:'dagger'|'sword'|'axe'|'blunt'|
                   'polearm'|'staff'|'bow'}]          (damage = d1 d d2 + bonus)
   DCArt.ARMOR   [{index, name, ac, minDepth, weight:'cloth'|'light'|'medium'|
                   'heavy', classes:[names]}]
   DCArt.JEWEL   [{index, name, ac, minDepth}]
   DCArt.SLOTS   [{key, label, weight}]  head chest legs arms necklace ring
   DCArt.POTIONS [{index, name, d1, d2, minDepth, price}]

   -------------------------------------------------- TEXTURES / BACKDROPS
   DCArt.THEMES         dungeon castle necro temple graveyard catacomb mine
                        lair forest swamp desert tundra sea
   DCArt.TEXTURE_SLOTS  wall wall2 wallTorch floor floor2 ceil fence edge pit
                        rune water
   DCArt.texture(themeOrRosterKey, slot) -> 128x128 seamless canvas | null
       (null where a theme has no such slot, e.g. ceil outdoors; 'fence' and
       graveyard walls have transparent parts)
   DCArt.drawTiles(ctx, theme, slot, x, y, w, h, tileSize=64)  tiled fill
   DCArt.themeInfo(key) -> { theme, outdoor, sky:[top,bottom]|null,
                             hasCeiling, hasFence }
   DCArt.drawBackdrop(ctx, w, h, rosterOrThemeKey, t, opts)
       Fills (0,0,w,h) with a scene built from that theme's own textures: a
       torch-lit back wall and receding floor indoors; sky, a far row of
       hedges/rocks/railings and open ground outdoors. Pass t (seconds) to
       animate the torch flames, omit for a still. The static part is cached
       per (theme, pixel size).
       Returns { theme, horizon, groundY, tile, torches:[{x,y}] }:
       horizon = y where wall meets floor, groundY = a good y for feet.
       NOTE the composition is new (the game shows these textures in a
       first-person view); the textures, colours and flames are the game's.

   --------------------------------------------------------------------- FX
   new DCArt.Fx(unit=64)   the game's hit sparks and floating damage numbers
       in 2D; unit = pixels per "tile" (scales speeds and particle size)
     fx.burst(x, y, color, n=10, speed=1.6, floorY?)  spark burst (bounces on
                                                      floorY when given)
     fx.ember(x, y)                    one rising additive torch ember
     fx.float(x, y, text, color, sizePx=22)   rising, fading number/text
     fx.update(dtSeconds); fx.draw(ctx); fx.active (bool)

   ------------------------------------------------------------------ SOUND
   DCArt.SFX_NAMES   hit miss crit playerHurt death monsterDie levelUp loot
                     gold potion spell stairs achievement error vault
   DCArt.sfx(name)   plays it; creates the AudioContext lazily on first call
                     (call from a user gesture at least once so the browser
                     lets it start); never throws, unknown names are ignored.
   DCArt.setMuted(bool), DCArt.isMuted(), DCArt.setVolume(0..1)

   ------------------------------------------------------------------- MISC
   DCArt.clearCaches()   drop cached sprite layers and backdrops
   DCArt.VERSION
   ========================================================================== */
(function(root){
'use strict';
// ======================================================================
// Everything between the BEGIN/END DEPTHCRAWL markers below is copied
// verbatim (by line range) from depthcrawl.html; only the plumbing around
// it (globals -> closure variables / explicit parameters) is new.
// ======================================================================
function clamp(x,lo,hi){ return x<lo?lo:(x>hi?hi:x); }
function mn(a,b){ return a<b?a:b; }
function mx(a,b){ return a>b?a:b; }
const OW_GRASS=0, OW_FOREST=1, OW_WATER=2, OW_MOUNTAIN=3, OW_DUNGEON=4, OW_TOWN=5,
      OW_TUNDRA=6, OW_DESERT=7, OW_SWAMP=8, OW_RIVER=9, OW_CASTLE=10, OW_NECROTOWER=11,
      OW_TEMPLE=12, OW_GRAVEYARD=13, OW_MINE=14, OW_LAIR=15, OW_MOUNTAINPASS=16;
// ---- sound (depthcrawl.html 820-859, context creation re-plumbed) ----
let _actx = null, _master = null, _muted = false, _volume = 1;
function audioCtx(){
  if (_muted) return null;
  if (_actx){ try{ if (_actx.state==='suspended') _actx.resume(); }catch(e){} return _actx; }
  const AC = (typeof window!=='undefined') && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try {
    _actx = new AC();
    _master = _actx.createGain(); _master.gain.value = _volume; _master.connect(_actx.destination);
  } catch(e){ _actx = null; _master = null; return null; }
  return _actx;
}
function playTone(freq, dur, type, gainPeak, delay){
  const ctx = audioCtx();
  if (!ctx) return;
  try{
    const t0 = ctx.currentTime + (delay||0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type||'square';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak||0.15, t0+0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0+dur);
    osc.connect(gain); gain.connect(_master || ctx.destination);
    osc.start(t0); osc.stop(t0+dur+0.02);
  }catch(e){ /* never let a sound glitch break gameplay */ }
}
// a short run of notes back-to-back, for multi-note stings (level up,
// achievement, victory) - built from playTone's own delay parameter so no
// separate scheduling logic is needed
function playSeq(notes){
  let t=0;
  for (const [freq,dur,type,gain] of notes){ playTone(freq,dur,type,gain,t); t += dur*0.85; }
}
const SFX = {
  hit:         ()=> playTone(180, 0.09, 'square', 0.14),
  miss:        ()=> playTone(110, 0.07, 'triangle', 0.08),
  crit:        ()=> playSeq([[440,0.06,'square',0.16],[660,0.09,'square',0.16]]),
  playerHurt:  ()=> playTone(140, 0.14, 'sawtooth', 0.16),
  death:       ()=> playSeq([[200,0.15,'sawtooth',0.18],[80,0.3,'sawtooth',0.18]]),
  monsterDie:  ()=> playSeq([[300,0.05,'square',0.12],[150,0.1,'square',0.1]]),
  levelUp:     ()=> playSeq([[392,0.09,'triangle',0.16],[494,0.09,'triangle',0.16],[587,0.09,'triangle',0.16],[784,0.18,'triangle',0.18]]),
  loot:        ()=> playTone(660, 0.07, 'sine', 0.12),
  gold:        ()=> playTone(880, 0.05, 'sine', 0.1),
  potion:      ()=> playSeq([[523,0.06,'sine',0.12],[659,0.08,'sine',0.12]]),
  spell:       ()=> playTone(523, 0.12, 'sine', 0.14),
  stairs:      ()=> playSeq([[220,0.08,'triangle',0.12],[330,0.1,'triangle',0.12]]),
  achievement: ()=> playSeq([[523,0.08,'triangle',0.16],[659,0.08,'triangle',0.16],[784,0.08,'triangle',0.16],[1046,0.2,'triangle',0.2]]),
  error:       ()=> playTone(120, 0.08, 'square', 0.1),
  vault:       ()=> playSeq([[220,0.05,'square',0.1],[440,0.05,'square',0.1]]),
};
function sfx(name){ const f = SFX[name]; if (f){ try{ f(); }catch(e){} } }
// ---- data tables ----
const WEAPONS = [
  // simple weapons - every class gets these, Warlock included (Warlock is
  // simple-weapons-only in real D&D, so it never appears on a martial row)
  ["Dagger",         1,4, 0, 1,  "pierce", ["Fighter","Rogue","Wizard","Cleric","Barbarian","Ranger","Paladin","Warlock","Sorcerer","Druid"]],
  ["Club",           1,4, 0, 1,  "blunt",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  ["Light Hammer",   1,4, 0, 1,  "blunt",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock"]],
  ["Mace",           1,6, 0, 2,  "blunt",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  // Monk is Quarterstaff-only (its one and only weapon proficiency,
  // deliberately - see the useAbility Monk case, where wielding one buffs
  // Flurry of Blows) - every other simple-weapon row below lost "Monk"
  ["Quarterstaff",   1,6, 0, 2,  "blunt",  ["Fighter","Rogue","Wizard","Cleric","Barbarian","Ranger","Paladin","Warlock","Monk","Sorcerer","Druid"]],
  ["Sickle",         1,4, 0, 3,  "slash",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  ["Spear",          1,6, 0, 3,  "pierce", ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  ["Handaxe",        1,6, 0, 4,  "slash",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock"]],
  // martial weapons - Barbarian, Ranger and Paladin are all martial-weapon
  // proficient in real D&D; Warlock is not, so it never appears here.
  // Druid gets Scimitar (their one signature non-metal martial weapon in 5e)
  ["Shortsword",     1,6, 0, 4,  "slash",  ["Fighter","Rogue","Barbarian","Ranger","Paladin"]],
  ["Scimitar",       1,6, 0, 5,  "slash",  ["Fighter","Barbarian","Ranger","Paladin","Druid"]],
  ["Warhammer",      1,8, 0, 6,  "blunt",  ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Longsword",      1,8, 0, 7,  "slash",  ["Fighter","Rogue","Barbarian","Ranger","Paladin"]],
  ["Battleaxe",      1,8, 0, 7,  "slash",  ["Fighter","Barbarian","Ranger","Paladin"]],
  ["Morningstar",    1,8, 0, 8,  "blunt",  ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Rapier",         1,8, 0, 9,  "pierce", ["Fighter","Rogue","Barbarian","Ranger","Paladin"]],
  ["War Pick",       1,8, 0, 9,  "pierce", ["Fighter","Barbarian","Ranger","Paladin"]],
  ["Flail",          1,8, 0, 10, "blunt",  ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Halberd",        1,10,0, 12, "slash",  ["Fighter","Barbarian","Ranger","Paladin"]],
  ["Maul",           2,6, 0, 14, "blunt",  ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Greataxe",       1,12,0, 16, "slash",  ["Fighter","Barbarian","Ranger","Paladin"]],
  ["Greatsword",     2,8, 0, 20, "slash",  ["Fighter","Barbarian","Ranger","Paladin"]],
  // ranged weapons - Ranger and Rogue only, not a universal martial category
  // the way the melee weapons above are. Needs arrows to fire (G.player.arrows,
  // bought at the general store - see buyArrows) whether fired via a bump
  // (adjacent, like any other weapon) or the ranged attack action (R - see
  // rangedAttack, which can reach anywhere within the trailing range value
  // below). The 8th field marks a row as ranged - genBaseInto/findWeapon
  // copy it onto the item as it.range, and canEquip/singlePlayerAttack key
  // off it existing at all, not off the weapon's name.
  ["Shortbow",       1,6, 0, 3,  "pierce", ["Ranger","Rogue"], 8],
  ["Longbow",        1,8, 0, 10, "pierce", ["Ranger","Rogue"], 10],
];
const ARMOR = [
  ["Cloth",           1, 1,  "cloth",  ["Fighter","Rogue","Wizard","Cleric","Warlock","Monk","Sorcerer"]],
  ["Padded",          2, 1,  "light",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  ["Leather",         3, 3,  "light",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  ["Hide",            3, 3,  "medium", ["Fighter","Cleric","Barbarian","Ranger","Paladin","Druid"]],
  ["Studded Leather", 4, 5,  "light",  ["Fighter","Rogue","Cleric","Barbarian","Ranger","Paladin","Warlock","Druid"]],
  ["Chain Shirt",     4, 6,  "medium", ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Ring Mail",       5, 7,  "heavy",  ["Fighter","Paladin"]],
  ["Scale Mail",      5, 9,  "medium", ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Chain Mail",      6, 11, "heavy",  ["Fighter","Paladin"]],
  ["Breastplate",     6, 12, "medium", ["Fighter","Cleric","Barbarian","Ranger","Paladin"]],
  ["Splint",          7, 15, "heavy",  ["Fighter","Paladin"]],
  ["Plate",           8, 19, "heavy",  ["Fighter","Paladin"]],
];
// jewelry: material, ac, minDepth
const JEWEL = [
  ["Copper",0,1],["Bronze",0,2],["Silver",1,4],["Gold",1,7],
  ["Platinum",2,10],["Mythril",2,14],["Ancient",3,18],
];
// slot key, label, weight
const SLOTS = [
  ["head","Helm",0.5],["chest","Armor",1.0],["legs","Greaves",0.7],
  ["arms","Bracers",0.4],["necklace","Necklace",0.2],["ring","Ring",0.1],
];
const POTIONS = [
  ["Minor Healing Potion",2,4,1,15],
  ["Healing Potion",2,8,3,28],
  ["Greater Healing Potion",4,10,7,50],
  ["Superior Healing Potion",6,12,12,90],
  // two higher tiers so late-game HP pools (a level-20 Barbarian's d12 hit
  // die alone can clear 200 HP before gear) still have a potion worth
  // drinking - gated behind steep depth/level requirements like Superior
  // already was, so they show up at the alchemist once you're that far in
  ["Major Healing Potion",8,12,16,150],
  ["Supreme Healing Potion",12,12,20,250],
];
const QNAME = ["", "Magic", "Rare", "Set", "Unique"];
const RUNES = ["Ash","Bone","Iron","Void"]; // roughly low to high tier
// a distinct color per rune so a glance at an inventory list, a socket pip,
// or an "insert a rune" button tells them apart without reading the letter
const RUNE_COLORS = { Ash:'#9a9a96', Bone:'#d9cba3', Iron:'#8fa3b8', Void:'#a689d1' };
const RACES = [
  ["Human","jack of all trades",[1,1,1,1,1,1], "Adaptable","learns fast - a small bonus to all experience gained", {xpfind:0.05}, 0],
  ["Elf","quick, keen-minded",[0,2,-1,1,0,0], "Fey Senses","darkvision - see further in the dark depths", {}, 3],
  ["Dwarf","stout, hard to kill",[1,0,2,0,0,-1], "Stonecunning","hardy against poison and the elements - bonus resistance", {resist:8}, 2],
  ["Halfling","nimble, lucky",[-1,2,0,0,0,1], "Nimble","small and hard to pin down - bonus to land a solid hit", {crit:1}, 0],
  ["Half-Orc","brutal, thick-skinned",[2,0,1,-1,0,0], "Relentless","never lets up - bonus to hit", {atk:1}, 2],
  ["Gnome","small, clever, curious",[0,1,0,2,0,-1], "Tinker's Eye","a knack for spotting what's valuable - bonus magic find", {magicfind:5}, 2],
  ["Dragonborn","proud, draconic heritage",[2,0,0,0,0,1], "Draconic Might","ancestral strength in every blow - bonus weapon damage", {flatdmg:2}, 0],
  ["Tiefling","infernal blood, sharp mind",[0,0,0,1,0,2], "Infernal Resistance","born of fire and hard to burn - bonus resistance", {resist:8}, 2],
  ["Half-Elf","charming, versatile",[0,1,0,0,1,2], "Silver Tongue","a natural way with people - bonus gold find", {goldfind:0.15}, 3],
];
const CLASSES = [
  ["Fighter","str",10,"Shortsword","Leather","Second Wind","heal 1d10+level HP",1,false],
  ["Rogue","dex",8,"Dagger","Padded","Sneak Attack","next hit is a guaranteed critical",1,true],
  ["Wizard","int",6,"Dagger","Cloth","Wand Channel","fires whatever wand you have equipped in your ranged slot, spending one of its charges",-1,false],
  ["Cleric","wis",8,"Warhammer","Padded","Channel Divinity: Turn Undead","2d6+3*level radiant dmg to undead nearby",2,false],
  ["Barbarian","str",12,"Greataxe","Hide","Rage","+2 melee dmg and half damage taken for 3 turns",2,false],
  ["Ranger","dex",10,"Shortsword","Leather","(none - see spellbook)","rangers have no active class feature of their own - all their tricks are spells now",0,true],
  ["Paladin","str",10,"Longsword","Chain Mail","Lay on Hands","heal 5*level HP",2,false],
  ["Warlock","cha",8,"Light Hammer","Padded","Wand Channel","fires whatever wand you have equipped in your ranged slot, spending one of its charges",-1,false],
  // three new classes - Monk is a real martial class with its own useAbility
  // case; Sorcerer and Druid both get their own hand-authored spell lists
  // (SPELLS.Sorcerer, 'cha'-keyed; SPELLS.Druid, 'wis'-keyed - see those
  // sections, and Druid's 4 familiar tiers too) rather than aliasing
  // another class's list - Sorcerer's leans elemental blast + mobility,
  // real overlap with Wizard/Warlock's own lists is expected (all three
  // share most of the core arcane spell list in actual 5e) but the
  // selection itself is its own.
  ["Monk","dex",8,"Quarterstaff","Cloth","Flurry of Blows","two quick strikes at the nearest foe in range, each hitting exactly as hard as your equipped quarterstaff (or 1d4 unarmed)",-1,true],
  ["Sorcerer","cha",6,"Dagger","Cloth","Wand Channel","fires whatever wand you have equipped in your ranged slot, spending one of its charges",-1,false],
  ["Druid","wis",8,"Scimitar","Hide","(none - see spellbook)","druids have no active class feature of their own - all their tricks are spells now",0,false],
];
// short proficiency blurb shown on the character-creation screen, so players
const WAND_CLASSES = ['Wizard','Warlock','Sorcerer'];
const MYTHIC_ART = [['c',0,-4,20],['d',-8,-7,5,'#0a0a0a'],['d',8,-7,5,'#0a0a0a'],['r',-10,14,20,10]];
// ---- monster art kit + bestiary ----
function quad(bx,by,brx,bry,hx,hy,hr,ear,tail,legs){
  // ear: 0 none, 1 round, 2 pointed, 3 horns. tail: 0 none, 1 curl, 2 long, 3 stub
  const parts=[['e',bx,by,brx,bry],['c',hx,hy,hr]];
  if (ear===1){ parts.push(['c',hx-hr*0.55,hy-hr,hr*0.32]); parts.push(['c',hx+hr*0.55,hy-hr,hr*0.32]); }
  else if (ear===2){ parts.push(['p',[hx-hr*0.8,hy-hr*0.5, hx-hr*0.35,hy-hr*2.0, hx-hr*0.05,hy-hr*0.45]]); parts.push(['p',[hx+hr*0.05,hy-hr*0.45, hx+hr*0.35,hy-hr*2.0, hx+hr*0.8,hy-hr*0.5]]); }
  else if (ear===3){ parts.push(['p',[hx-hr*0.7,hy-hr*0.3, hx-hr*1.5,hy-hr*1.9, hx-hr*0.25,hy-hr*0.55]]); parts.push(['p',[hx+hr*0.25,hy-hr*0.55, hx+hr*1.5,hy-hr*1.9, hx+hr*0.7,hy-hr*0.3]]); }
  const tx = bx-brx;
  if (tail===1) parts.push(['q',tx+4,by, tx-16,by-12, tx-8,by-22, 4]);
  else if (tail===2) parts.push(['q',tx+2,by+2, tx-20,by+8, tx-30,by-8, 4]);
  else if (tail===3) parts.push(['e',tx-2,by,5,4]);
  const legY=by+bry*0.35, legH=bry*1.15, legW=5;
  for (const lx of legs) parts.push(['r', bx+lx-legW/2, legY, legW, legH]);
  parts.push(['d',hx-hr*0.4,hy-hr*0.1,hr*0.14]);
  return parts;
}
function biped(hx,hy,hr,tw,th,ty,arm,legSpread){
  // arm: 0 none, 1 down at sides, 2 one raised/weapon-ready
  const parts=[['r',hx-tw/2,ty,tw,th],['c',hx,hy,hr]];
  if (arm===1){ parts.push(['l',hx-tw/2,ty+4,hx-tw/2-8,ty+th-6,4]); parts.push(['l',hx+tw/2,ty+4,hx+tw/2+8,ty+th-6,4]); }
  else if (arm===2){ parts.push(['l',hx-tw/2,ty+4,hx-tw/2-10,ty+th-14,4]); parts.push(['l',hx+tw/2,ty+2,hx+tw/2+16,ty-16,5]); }
  parts.push(['r',hx-legSpread-2,ty+th,5,16]);
  parts.push(['r',hx+legSpread-2,ty+th,5,16]);
  parts.push(['d',hx-hr*0.35,hy-hr*0.1,hr*0.16]);
  parts.push(['d',hx+hr*0.35,hy-hr*0.1,hr*0.16]);
  return parts;
}
function serpent(x1,y1,cx,cy,x2,y2,headR,wing,legs){
  const parts=[['q',x1,y1,cx,cy,x2,y2,11],['c',x2,y2,headR]];
  if (wing) parts.push(['p',[cx-6,cy-8, cx+16,cy-26, cx+20,cy-6]]);
  if (legs){ parts.push(['r',cx-8,cy+4,5,12]); parts.push(['r',cx+2,cy+8,5,12]); }
  parts.push(['d',x2+headR*0.3,y2-headR*0.2,headR*0.18]);
  return parts;
}
function blob(pts, eyes){
  const parts=[['p',pts]];
  for (const e of (eyes||[])) parts.push(['d',e[0],e[1],e[2]||3]);
  return parts;
}
function tentacled(hx,hy,hr,tentacles){
  const parts=[['c',hx,hy,hr]];
  for (const t of tentacles) parts.push(['q',t[0],t[1],t[2],t[3],t[4],t[5],4]);
  parts.push(['d',hx-hr*0.4,hy-hr*0.15,hr*0.18]);
  parts.push(['d',hx+hr*0.4,hy-hr*0.15,hr*0.18]);
  return parts;
}
function swarm(pts){ return pts.map(p=>['c',p[0],p[1],p[2]]); }

const MONSTER_LEVELS = [
  {lvl:1,  sym:'r', nm:'giant rat',      hd:1,  ac:12, atk:1,  dmg1:1, dmg2:3,  xp:10,   undead:false, rgb:[150,120,90],  abilities:[], art:quad(0,10,20,10,26,2,8,1,1,[-12,4])},
  {lvl:2,  sym:'k', nm:'kobold',         hd:1,  ac:12, atk:2,  dmg1:1, dmg2:4,  xp:15,   undead:false, rgb:[188,110,70],  abilities:['packTactics'], art:biped(0,-20,9,16,20,-2,1,6)},
  {lvl:3,  sym:'g', nm:'goblin',         hd:2,  ac:15, atk:3,  dmg1:1, dmg2:6,  xp:25,   undead:false, rgb:[110,168,96],  abilities:['nimbleEscape'], art:biped(0,-22,10,18,22,-2,2,7)},
  {lvl:4,  sym:'s', nm:'skeleton',       hd:2,  ac:13, atk:3,  dmg1:1, dmg2:6,  xp:35,   undead:true,  rgb:[216,216,216], abilities:['vulnBludgeon'], art:biped(0,-24,9,13,24,-2,1,5)},
  {lvl:5,  sym:'o', nm:'orc',            hd:3,  ac:13, atk:4,  dmg1:1, dmg2:8,  xp:50,   undead:false, rgb:[106,158,95],  abilities:['aggressive'], art:biped(0,-24,11,22,24,-2,2,9)},
  {lvl:6,  sym:'n', nm:'gnoll',          hd:4,  ac:15, atk:5,  dmg1:1, dmg2:10, xp:70,   undead:false, rgb:[196,168,110], abilities:['rampage'], art:quad(0,8,24,11,30,-4,9,2,2,[-14,-2,10,18])},
  {lvl:7,  sym:'H', nm:'hobgoblin',      hd:5,  ac:18, atk:5,  dmg1:2, dmg2:6,  xp:95,   undead:false, rgb:[178,96,80],   abilities:['martialAdvantage'], art:biped(0,-24,10,20,24,-2,2,8)},
  {lvl:8,  sym:'G', nm:'ghoul',          hd:6,  ac:12, atk:6,  dmg1:1, dmg2:6,  xp:125,  undead:true,  rgb:[154,127,196], abilities:['paralyze','multiattack2'], art:biped(0,-22,9,16,22,-2,1,7)},
  {lvl:9,  sym:'b', nm:'bugbear',        hd:7,  ac:16, atk:7,  dmg1:2, dmg2:8,  xp:160,  undead:false, rgb:[150,110,80],  abilities:['surpriseAttack'], art:biped(0,-26,12,24,26,-4,2,10)},
  {lvl:10, sym:'O', nm:'ogre',           hd:9,  ac:11, atk:8,  dmg1:2, dmg2:10, xp:200,  undead:false, rgb:[150,130,90],  abilities:[], art:biped(0,-30,15,30,30,-8,2,13)},
  {lvl:11, sym:'W', nm:'wight',          hd:10, ac:14, atk:8,  dmg1:2, dmg2:4,  xp:250,  undead:true,  rgb:[150,160,168], abilities:['multiattack2','drain'], art:biped(0,-24,10,18,24,-2,1,7)},
  {lvl:12, sym:'w', nm:'wraith',         hd:12, ac:13, atk:9,  dmg1:3, dmg2:8,  xp:310,  undead:true,  rgb:[126,168,201], abilities:['drain','incorporeal'], art:tentacled(0,-16,15,[[-9,2,-16,14,-9,28],[0,4,2,16,-1,30],[9,2,15,14,9,28]])},
  {lvl:13, sym:'u', nm:'owlbear',        hd:14, ac:13, atk:10, dmg1:2, dmg2:6,  xp:380,  undead:false, rgb:[140,105,70],  abilities:['multiattack2'], art:[['e',0,10,32,22],['c',0,-22,20],['d',-7,-24,6],['d',7,-24,6],['d',-7,-24,2.4,'#1a1206'],['d',7,-24,2.4,'#1a1206'],['p',[-3,-14,0,-8,3,-14]],['p',[-13,-32,-8,-42,-4,-31]],['p',[13,-32,8,-42,4,-31]],['q',-28,10,-40,2,-36,-12,4],['q',28,10,40,2,36,-12,4],['r',-13,28,9,17],['r',5,28,9,17]]},
  {lvl:14, sym:'T', nm:'troll',          hd:16, ac:15, atk:10, dmg1:1, dmg2:10, xp:460,  undead:false, rgb:[110,150,100], abilities:['regen','multiattack3'], art:biped(0,-28,13,24,30,-6,1,12)},
  {lvl:15, sym:'m', nm:'manticore',      hd:18, ac:14, atk:11, dmg1:1, dmg2:11, xp:550,  undead:false, rgb:[190,130,90],  abilities:['multiattack3'], art:quad(0,8,26,13,32,-6,10,0,0,[-16,-4,10,20]).concat([['d',26,-8,3],['p',[-26,10,-40,20,-32,2]],['p',[-40,20,-46,32,-34,26]]])},
  {lvl:16, sym:'y', nm:'wyvern',         hd:21, ac:13, atk:12, dmg1:2, dmg2:10, xp:650,  undead:false, rgb:[90,140,110],  abilities:['multiattack2','poison'], art:serpent(-24,14,-2,-8,22,-16,10,1,1)},
  {lvl:17, sym:'h', nm:'hill giant',     hd:24, ac:13, atk:13, dmg1:5, dmg2:8,  xp:760,  undead:false, rgb:[150,120,80],  abilities:[], art:biped(0,-30,15,32,32,-10,2,14)},
  {lvl:18, sym:'d', nm:'hydra',          hd:28, ac:15, atk:14, dmg1:1, dmg2:10, xp:900,  undead:false, rgb:[80,140,90],   abilities:['multiattack5'], art:[['e',0,20,30,14],['q',-14,10,-22,-10,-16,-26,8],['c',-16,-26,8],['d',-19,-28,2],['q',0,6,0,-16,0,-32,8],['c',0,-32,8],['d',-3,-34,2],['q',14,10,22,-10,16,-26,8],['c',16,-26,8],['d',13,-28,2],['r',-16,30,6,14],['r',10,30,6,14]]},
  {lvl:19, sym:'L', nm:'lich',           hd:32, ac:17, atk:15, dmg1:2, dmg2:8,  xp:1100, undead:true,  rgb:[168,126,201], abilities:['spellcast','paralyze','drain','multiattack3','legendary'], art:[['p',[-30,40,-34,0,-18,-20,0,-34,18,-20,34,0,30,40]],['p',[-22,40,-26,58,26,58,22,40]],['d',-9,-6,4],['d',9,-6,4],['l',-14,6,14,6,3],['l',34,-4,46,52,3],['c',34,-10,7]]},
  // a real ancient dragon should be a spike above the rest of the level-20
  // curve, not a same-curve clone with a different name - see the dragon
  // stat-override comment above the skin tables for the reasoning
  {lvl:20, sym:'D', nm:'ancient dragon', hd:53, ac:24, atk:18, dmg1:2, dmg2:14, xp:1400, undead:false, rgb:[224,80,60],   abilities:['multiattack3','breath','frightful','legendary'], art:serpent(-34,20,0,-14,26,-30,13,1,1).concat([['p',[6,-40,20,-58,26,-38]],['p',[-6,-38,4,-52,12,-34]]])},
];
const NMLVL = MONSTER_LEVELS.length; // 20
function isUndead(m){ return !!m.undead; }
function monsterCol(entry){ return `rgb(${entry.rgb[0]},${entry.rgb[1]},${entry.rgb[2]})`; }
const SEA_SKIN = [
  {sym:'c', nm:'giant crab',            undead:false, rgb:[196,120,100], abilities:[], art:quad(0,14,22,10,0,14,9,0,0,[-16,-6,6,16]).concat([['p',[-22,4,-34,-6,-24,10]],['p',[22,4,34,-6,24,10]]])},
  {sym:'q', nm:'quipper swarm',         undead:false, rgb:[140,170,190], abilities:[], art:swarm([[-16,-6,6],[6,-14,5],[18,2,6],[-6,10,5],[-20,14,4],[10,16,5]])},
  {sym:'m', nm:'merfolk raider',        undead:false, rgb:[90,150,180],  abilities:[], art:biped(0,-20,9,15,20,-4,2,3).concat([['q',-3,16,-10,28,-2,40,6],['q',3,16,10,28,2,40,6]])},
  {sym:'e', nm:'giant eel',             undead:false, rgb:[90,160,140],  abilities:[], art:serpent(-28,10,0,-6,26,-14,7,0,0)},
  {sym:'r', nm:'reef shark',            undead:false, rgb:[140,160,180], abilities:['multiattack2'], art:serpent(-26,12,0,0,26,-8,9,1,0)},
  {sym:'p', nm:'merrow',                undead:false, rgb:[80,140,110],  abilities:['martialAdvantage'], art:biped(0,-26,12,22,26,-6,2,10).concat([['q',-4,20,-12,32,-4,44,6],['q',4,20,12,32,4,44,6]])},
  {sym:'g', nm:'giant octopus',         undead:false, rgb:[150,90,170],  abilities:[], art:tentacled(0,-10,16,[[-12,0,-26,16,-18,32],[-5,4,-10,22,-4,36],[5,4,10,22,4,36],[12,0,26,16,18,32],[-14,-4,-30,4,-30,20],[14,-4,30,4,30,20]])},
  {sym:'j', nm:'giant jellyfish swarm', undead:false, rgb:[190,150,210], abilities:['poison'], art:[['e',-14,-6,10,7],['e',10,2,9,6],['e',-2,14,8,5],['l',-14,0,-16,20,3],['l',-18,0,-20,18,3],['l',10,8,8,26,3],['l',13,8,16,24,3],['l',-2,20,-4,36,3],['d',-14,-8,2],['d',10,0,2]]},
  {sym:'n', nm:'sahuagin raider',       undead:false, rgb:[70,150,120],  abilities:['surpriseAttack'], art:biped(0,-22,10,17,22,-4,2,8)},
  {sym:'w', nm:'drowned wretch',        undead:true,  rgb:[110,150,160], abilities:['drain'], art:biped(0,-22,9,13,22,-2,1,5)},
  {sym:'S', nm:'hunter shark',          undead:false, rgb:[120,140,170], abilities:['multiattack2'], art:serpent(-30,14,0,-2,28,-12,10,1,0)},
  {sym:'W', nm:'wraith of the depths',  undead:true,  rgb:[126,168,201], abilities:['drain','incorporeal'], art:tentacled(0,-16,15,[[-9,2,-16,14,-9,28],[0,4,2,16,-1,30],[9,2,15,14,9,28]])},
  {sym:'h', nm:'sea hag',               undead:false, rgb:[110,140,100], abilities:['frightful'], art:biped(0,-18,10,16,18,0,2,6)},
  {sym:'T', nm:'giant sea troll',       undead:false, rgb:[110,150,100], abilities:['regen','multiattack3'], art:biped(0,-28,13,24,30,-6,1,12)},
  {sym:'x', nm:'plesiosaurus',          undead:false, rgb:[110,140,90],  abilities:['multiattack2'], art:quad(0,14,26,12,-30,-10,7,0,0,[-10,4,10,20]).concat([['q',30,4,20,14,10,18,4],['q',-30,-6,-40,-16,-46,-20,4]])},
  {sym:'K', nm:'giant shark',           undead:false, rgb:[100,120,150], abilities:['multiattack2'], art:serpent(-32,16,0,0,30,-14,12,1,0)},
  {sym:'E', nm:'water elemental lord',  undead:false, rgb:[90,160,210],  abilities:[], art:blob([-18,20,-24,-4,-8,-30,8,-30,24,-6,20,20,0,10],[[-8,-14,3],[8,-14,3]])},
  {sym:'H', nm:'hydra of the tides',    undead:false, rgb:[90,150,110],  abilities:['multiattack5'], art:[['e',0,20,30,14],['q',-14,10,-22,-10,-16,-26,8],['c',-16,-26,8],['d',-19,-28,2],['q',0,6,0,-16,0,-32,8],['c',0,-32,8],['d',-3,-34,2],['q',14,10,22,-10,16,-26,8],['c',16,-26,8],['d',13,-28,2],['r',-16,30,6,14],['r',10,30,6,14]]},
  {sym:'K', nm:'the kraken',            undead:false, rgb:[70,50,100],   hd:53, ac:24, atk:18, dmg2:14, abilities:['multiattack3','frightful'], art:[['c',0,-8,18],['d',-7,-12,3],['d',7,-12,3],['q',-14,4,-38,10,-46,-14,5],['q',14,4,38,10,46,-14,5],['q',-10,10,-22,34,-8,48,5],['q',10,10,22,34,8,48,5],['q',-6,14,-30,26,-40,10,5],['q',6,14,30,26,40,10,5]]},
  {sym:'D', nm:'dragon turtle',         undead:false, rgb:[100,150,90],  hd:45, ac:19, atk:16, dmg2:10, abilities:['multiattack3','breath'], art:[['e',0,10,30,18],['q',-24,6,-38,-6,-34,-20,8],['c',-34,-20,7],['d',-37,-22,2],['r',-18,26,7,10],['r',6,26,7,10],['p',[24,4,40,-2,42,10,26,16]]]},
];
// same trick as SEA_SKIN above - a reskin of MONSTER_LEVELS's exact power
// curve (hd/ac/atk/dmg/xp untouched) with a different Monster Manual roster,
// so any of these hits exactly as hard as a generic dungeon monster at the
// same level, just with a theme-appropriate name/look/ability kit
const UNDEAD_SKIN = [
  {sym:'z', nm:'zombie',            undead:true, rgb:[130,150,110], abilities:[], art:biped(0,-22,10,17,22,-2,1,6)},
  {sym:'s', nm:'skeletal warrior',  undead:true, rgb:[200,200,190], abilities:['vulnBludgeon'], art:biped(0,-24,9,13,24,-2,2,7)},
  {sym:'d', nm:'shadow',            undead:true, rgb:[90,90,110],   abilities:['incorporeal'], art:[['p',[-10,20,-14,-10,-4,-30,4,-30,14,-10,10,20]],['d',-5,-14,2.4],['d',5,-14,2.4]]},
  {sym:'g', nm:'ghast',             undead:true, rgb:[154,127,196], abilities:['poison'], art:biped(0,-22,9,16,22,-2,2,7)},
  {sym:'p', nm:'specter',           undead:true, rgb:[140,150,190], abilities:['incorporeal'], art:[['p',[-12,24,-16,-6,-6,-28,0,-14,6,-28,16,-6,12,24]],['d',-6,-16,2.4],['d',6,-16,2.4]]},
  {sym:'G', nm:'ghoul pack leader', undead:true, rgb:[154,127,196], abilities:['multiattack2'], art:biped(0,-24,10,18,24,-2,2,8)},
  {sym:'K', nm:'skeletal knight',   undead:true, rgb:[200,200,190], abilities:['martialAdvantage'], art:biped(0,-25,10,16,25,-4,2,9)},
  {sym:'M', nm:'ghast marauder',    undead:true, rgb:[154,127,196], abilities:['poison','multiattack2'], art:biped(0,-24,10,18,24,-4,2,9)},
  {sym:'W', nm:'wight',             undead:true, rgb:[150,160,168], abilities:['drain'], art:biped(0,-24,10,18,24,-2,1,7)},
  {sym:'b', nm:'barrow wraith',     undead:true, rgb:[126,168,201], abilities:['drain','incorporeal'], art:tentacled(0,-16,14,[[-8,2,-14,14,-8,26],[0,4,1,16,-1,28],[8,2,14,14,8,26]])},
  {sym:'m', nm:'mummy',             undead:true, rgb:[190,170,120], abilities:['poison'], art:biped(0,-24,10,18,24,-2,1,7)},
  {sym:'R', nm:'revenant',          undead:true, rgb:[150,90,90],   abilities:['drain'], art:biped(0,-25,10,17,25,-4,2,8)},
  {sym:'D', nm:'death knight',      undead:true, rgb:[110,60,60],   abilities:['multiattack2'], art:biped(0,-27,12,22,27,-6,2,11)},
  {sym:'B', nm:'banshee',           undead:true, rgb:[190,190,220], abilities:['frightful','incorporeal'], art:[['p',[-14,28,-18,-8,-6,-32,0,-18,6,-32,18,-8,14,28]],['d',-7,-18,3],['d',7,-18,3]]},
  {sym:'L', nm:'mummy lord',        undead:true, rgb:[190,170,120], abilities:['spellcast','poison'], art:biped(0,-26,11,20,26,-4,2,9)},
  {sym:'V', nm:'vampire spawn',     undead:true, rgb:[130,40,50],   abilities:['drain','multiattack2'], art:biped(0,-25,10,17,25,-4,2,8)},
  {sym:'W', nm:'dread wraith',      undead:true, rgb:[126,168,201], abilities:['drain','incorporeal'], art:tentacled(0,-18,16,[[-10,2,-18,16,-10,32],[0,4,2,18,-1,34],[10,2,18,16,10,32]])},
  {sym:'A', nm:'lich acolyte',      undead:true, rgb:[168,126,201], abilities:['spellcast','paralyze'], art:[['p',[-24,32,-28,0,-14,-16,0,-28,14,-16,28,0,24,32]],['p',[-18,32,-20,46,20,46,18,32]],['d',-7,-4,3],['d',7,-4,3],['l',-10,6,10,6,2]]},
  {sym:'L', nm:'lich',              undead:true, rgb:[168,126,201], abilities:['spellcast','paralyze','drain','multiattack3'], art:[['p',[-30,40,-34,0,-18,-20,0,-34,18,-20,34,0,30,40]],['p',[-22,40,-26,58,26,58,22,40]],['d',-9,-6,4],['d',9,-6,4],['l',-14,6,14,6,3],['l',34,-4,46,52,3],['c',34,-10,7]]},
  {sym:'A', nm:'archlich',          undead:true, rgb:[168,126,201], abilities:['spellcast','paralyze','drain','multiattack3','frightful'], art:[['p',[-34,44,-38,0,-20,-24,0,-40,20,-24,38,0,34,44]],['p',[-24,44,-28,64,28,64,24,44]],['d',-10,-8,4.5],['d',10,-8,4.5],['l',-16,6,16,6,3],['l',38,-6,52,58,3],['c',38,-12,8],['q',-30,-10,-46,-30,-40,-46,4],['q',30,-10,46,-30,40,-46,4]]},
];
const HUMAN_SKIN = [
  {sym:'b', nm:'bandit',              undead:false, rgb:[178,150,110], abilities:[], art:biped(0,-22,9,15,22,-2,1,6)},
  {sym:'t', nm:'thug',                undead:false, rgb:[160,120,100], abilities:[], art:biped(0,-22,9,16,22,-2,1,7)},
  {sym:'g', nm:'castle guard',        undead:false, rgb:[150,150,160], abilities:[], art:biped(0,-23,9,17,23,-2,2,7)},
  {sym:'m', nm:'mercenary',           undead:false, rgb:[150,110,80],  abilities:[], art:biped(0,-23,9,17,23,-3,2,7)},
  {sym:'a', nm:'man-at-arms',         undead:false, rgb:[150,150,160], abilities:[], art:biped(0,-24,10,18,24,-3,2,8)},
  {sym:'d', nm:'duelist',             undead:false, rgb:[178,96,80],   abilities:[], art:biped(0,-24,9,14,24,-3,2,6)},
  {sym:'G', nm:'guard captain',       undead:false, rgb:[150,150,160], abilities:['martialAdvantage'], art:biped(0,-25,10,19,25,-4,2,9)},
  {sym:'v', nm:'veteran soldier',     undead:false, rgb:[150,110,80],  abilities:[], art:biped(0,-25,10,18,25,-4,2,8)},
  {sym:'K', nm:'knight',              undead:false, rgb:[190,190,200], abilities:[], art:biped(0,-25,10,20,25,-4,2,9)},
  {sym:'S', nm:'knight-sergeant',     undead:false, rgb:[190,190,200], abilities:['multiattack2'], art:biped(0,-26,10,20,26,-4,2,9)},
  {sym:'c', nm:'battle cleric',       undead:false, rgb:[200,190,150], abilities:['spellcast'], art:biped(0,-25,10,19,25,-4,2,8)},
  {sym:'w', nm:'warlord',             undead:false, rgb:[150,120,80],  abilities:[], art:biped(0,-26,11,21,26,-5,2,10)},
  {sym:'C', nm:'knight-captain',      undead:false, rgb:[190,190,200], abilities:['multiattack2'], art:biped(0,-26,11,21,26,-5,2,10)},
  {sym:'D', nm:'champion duelist',    undead:false, rgb:[178,96,80],   abilities:[], art:biped(0,-25,10,16,25,-4,2,8)},
  {sym:'B', nm:"castellan's blade",   undead:false, rgb:[190,190,200], abilities:['martialAdvantage'], art:biped(0,-26,11,20,26,-5,2,10)},
  {sym:'W', nm:'warlord commander',   undead:false, rgb:[150,120,80],  abilities:['multiattack2'], art:biped(0,-27,11,22,27,-6,2,11)},
  {sym:'H', nm:'high commander',      undead:false, rgb:[190,190,200], abilities:['martialAdvantage'], art:biped(0,-27,11,22,27,-6,2,11)},
  {sym:'R', nm:'royal champion',      undead:false, rgb:[210,190,140], abilities:['multiattack3'], art:biped(0,-28,12,23,28,-6,2,12)},
  {sym:'P', nm:'pretender knight',    undead:false, rgb:[190,190,200], abilities:['multiattack2','martialAdvantage'], art:biped(0,-28,12,23,28,-6,2,12)},
  {sym:'U', nm:'the usurper king',    undead:false, rgb:[217,178,92],  abilities:['multiattack3','frightful'], art:biped(0,-30,13,25,30,-8,2,13).concat([['p',[-8,-42,0,-52,8,-42]],['d',0,-44,2,'#ffd76b']])},
];
const CULTIST_SKIN = [
  {sym:'f', nm:'fanatic',                    undead:false, rgb:[150,90,90],   abilities:[], art:biped(0,-22,9,15,22,-2,1,6)},
  {sym:'a', nm:'cult acolyte',               undead:false, rgb:[140,100,140], abilities:[], art:biped(0,-22,9,16,22,-2,1,6)},
  {sym:'t', nm:'tide cultist',               undead:false, rgb:[90,130,150],  abilities:[], art:biped(0,-23,9,16,23,-2,1,7)},
  {sym:'z', nm:'cult zealot',                undead:false, rgb:[150,90,90],   abilities:[], art:biped(0,-23,9,17,23,-3,2,7)},
  {sym:'d', nm:'deep cultist',               undead:false, rgb:[90,130,150],  abilities:[], art:biped(0,-23,9,17,23,-3,1,7)},
  {sym:'P', nm:'cult priest',                undead:false, rgb:[140,100,140], abilities:['spellcast'], art:biped(0,-24,10,18,24,-3,2,8)},
  {sym:'i', nm:'fanged initiate',            undead:false, rgb:[150,90,90],   abilities:[], art:biped(0,-22,9,15,22,-2,1,6)},
  {sym:'T', nm:'aberrant thrall',            undead:false, rgb:[130,90,160],  abilities:[], art:tentacled(0,-20,12,[[-7,-4,-16,4,-14,16]])},
  {sym:'I', nm:'cult inquisitor',            undead:false, rgb:[140,100,140], abilities:['martialAdvantage'], art:biped(0,-25,10,19,25,-4,2,8)},
  {sym:'h', nm:'deep one hybrid',            undead:false, rgb:[90,130,150],  abilities:[], art:biped(0,-23,10,17,23,-3,1,7).concat([['q',-8,20,-16,30,-8,40,4],['q',8,20,16,30,8,40,4]])},
  {sym:'H', nm:'tentacled horror',           undead:false, rgb:[110,70,140],  abilities:['multiattack2'], art:tentacled(0,-14,15,[[-9,0,-20,10,-16,26],[0,3,1,14,-1,28],[9,0,20,10,16,26],[-14,-4,-28,-2,-30,10]])},
  {sym:'C', nm:'cult high priest',           undead:false, rgb:[140,100,140], abilities:['spellcast'], art:biped(0,-26,11,20,26,-5,2,9)},
  {sym:'M', nm:'mind-touched zealot',        undead:false, rgb:[150,90,90],   abilities:[], art:biped(0,-23,9,17,23,-3,2,7)},
  {sym:'A', nm:'aberration',                 undead:false, rgb:[110,70,140],  abilities:['poison'], art:tentacled(0,-12,16,[[-10,0,-22,12,-18,28],[0,4,1,16,-1,30],[10,0,22,12,18,28],[-16,-6,-32,-4,-34,8],[16,-6,32,-4,34,8]])},
  {sym:'S', nm:'star-touched prophet',       undead:false, rgb:[140,100,140], abilities:['spellcast'], art:biped(0,-26,11,20,26,-5,2,9)},
  {sym:'E', nm:'deep one elder',             undead:false, rgb:[90,130,150],  abilities:[], art:biped(0,-25,11,19,25,-4,1,8).concat([['q',-9,22,-18,33,-9,45,5],['q',9,22,18,33,9,45,5]])},
  {sym:'O', nm:'chosen of the deep',         undead:false, rgb:[90,130,150],  abilities:['multiattack2'], art:tentacled(0,-16,17,[[-10,0,-22,14,-18,30],[0,4,1,18,-1,32],[10,0,22,14,18,30]])},
  {sym:'V', nm:'avatar of the depths',       undead:false, rgb:[110,70,140],  abilities:['multiattack2','spellcast'], art:tentacled(0,-18,19,[[-12,0,-26,16,-20,34],[0,5,1,20,-1,36],[12,0,26,16,20,34],[-18,-6,-36,-2,-38,12],[18,-6,36,-2,38,12]])},
  {sym:'G', nm:'high prophet of the abyss',  undead:false, rgb:[140,100,140], abilities:['spellcast','frightful'], art:biped(0,-28,12,22,28,-7,2,11).concat([['p',[-10,-40,0,-52,10,-40]],['d',0,-42,2,'#c99bff']])},
  {sym:'X', nm:"the drowned god's herald",   undead:false, rgb:[70,50,100],   abilities:['spellcast','multiattack3','frightful'], art:tentacled(0,-20,22,[[-14,0,-30,18,-24,38],[0,6,1,22,-1,40],[14,0,30,18,24,38],[-20,-8,-42,-4,-44,14],[20,-8,42,-4,44,14],[0,10,0,30,0,46]])},
];
const CONSTRUCT_SKIN = [
  {sym:'r', nm:'giant rat',        undead:false, rgb:[130,110,90],  abilities:[], art:quad(0,10,20,10,26,2,8,1,1,[-12,4])},
  {sym:'k', nm:'kobold miner',     undead:false, rgb:[150,110,80],  abilities:[], art:biped(0,-20,9,16,20,-2,1,6)},
  {sym:'s', nm:'giant spider',     undead:false, rgb:[80,70,70],    abilities:[], art:quad(0,6,20,14,0,6,10,0,0,[-16,-8,8,16]).concat([['r',-20,2,10,2],['r',12,2,10,2]])},
  {sym:'d', nm:'duergar scout',    undead:false, rgb:[120,120,130], abilities:[], art:biped(0,-21,9,15,21,-2,1,6)},
  {sym:'R', nm:'rust monster',     undead:false, rgb:[180,110,70],  abilities:[], art:quad(0,8,22,11,28,0,9,0,0,[-14,-2,10,18]).concat([['l',28,-6,36,-16,3],['l',28,-6,20,-18,3]])},
  {sym:'o', nm:'gray ooze',        undead:false, rgb:[130,140,130], abilities:[], art:blob([-20,16,-24,-4,-6,-18,10,-14,22,4,14,18,-4,20],[])},
  {sym:'D', nm:'duergar warrior',  undead:false, rgb:[120,120,130], abilities:['martialAdvantage'], art:biped(0,-23,10,17,23,-3,2,7)},
  {sym:'j', nm:'ochre jelly',      undead:false, rgb:[180,150,60],  abilities:['poison'], art:blob([-22,18,-26,-2,-4,-22,14,-16,24,6,10,20,-8,22],[])},
  {sym:'t', nm:'cave troll',       undead:false, rgb:[110,150,100], abilities:['regen'], art:biped(0,-28,13,24,30,-6,1,12)},
  {sym:'W', nm:'duergar warlord',  undead:false, rgb:[120,120,130], abilities:['multiattack2'], art:biped(0,-25,10,19,25,-4,2,9)},
  {sym:'U', nm:'umber hulk',       undead:false, rgb:[90,80,70],    abilities:[], art:quad(0,4,22,14,0,4,12,0,0,[-16,-4,8,18]).concat([['d',-4,0,3],['d',4,0,3],['d',0,-6,3]])},
  {sym:'a', nm:'animated statue',  undead:false, rgb:[140,140,150], abilities:[], art:biped(0,-25,10,20,25,-3,1,9)},
  {sym:'M', nm:'mine golem',       undead:false, rgb:[130,110,80],  abilities:[], art:biped(0,-26,11,22,26,-4,1,10)},
  {sym:'P', nm:'roper',            undead:false, rgb:[110,110,90],  abilities:[], art:tentacled(0,-14,14,[[-8,0,-16,10,-10,22],[8,0,16,10,10,22],[0,3,0,14,0,26]])},
  {sym:'I', nm:'iron golem',       undead:false, rgb:[150,150,160], abilities:[], art:biped(0,-28,12,24,28,-5,1,11)},
  {sym:'x', nm:'xorn',             undead:false, rgb:[110,100,90],  abilities:[], art:blob([-18,-18,0,-26,18,-18,24,0,18,18,0,26,-18,18,-24,0],[[-8,-6,3],[8,-6,3],[0,4,3]])},
  {sym:'g', nm:'stone giant',      undead:false, rgb:[140,140,140], abilities:[], art:biped(0,-30,15,30,32,-8,2,13)},
  {sym:'w', nm:'purple worm',      undead:false, rgb:[150,90,150],  abilities:['multiattack2'], art:serpent(-30,16,0,4,30,-14,11,0,0)},
  {sym:'K', nm:'deep dwarf king',  undead:false, rgb:[150,150,170], abilities:['multiattack2','martialAdvantage'], art:biped(0,-26,12,21,26,-4,2,10).concat([['p',[-9,-38,0,-48,9,-38]]])},
  {sym:'T', nm:'the buried titan', undead:false, rgb:[100,90,80],   abilities:['multiattack3','frightful'], art:biped(0,-34,17,32,36,-10,2,16).concat([['d',-6,-36,3,'#3a3228'],['d',6,-36,3,'#3a3228']])},
];
const BEAST_SKIN = [
  {sym:'w', nm:'wolf',                  undead:false, rgb:[140,140,140], abilities:[], art:quad(0,8,20,10,26,-2,8,1,1,[-14,-2,8,16])},
  {sym:'s', nm:'giant spider',          undead:false, rgb:[80,70,70],    abilities:[], art:quad(0,6,20,14,0,6,10,0,0,[-16,-8,8,16]).concat([['r',-20,2,10,2],['r',12,2,10,2]])},
  {sym:'b', nm:'brown bear',            undead:false, rgb:[130,100,70],  abilities:[], art:quad(0,10,24,13,28,-4,10,1,3,[-16,-2,10,20])},
  {sym:'D', nm:'dire wolf',             undead:false, rgb:[110,110,120], abilities:[], art:quad(0,8,24,11,30,-4,9,2,1,[-16,-2,10,18])},
  {sym:'p', nm:'giant boar',            undead:false, rgb:[120,90,80],   abilities:[], art:quad(0,10,22,12,28,2,9,0,3,[-14,0,8,18]).concat([['l',30,4,38,10,3]])},
  {sym:'O', nm:'owlbear',               undead:false, rgb:[140,105,70],  abilities:[], art:[['e',0,10,32,22],['c',0,-22,20],['d',-7,-24,6],['d',7,-24,6],['d',-7,-24,2.4,'#1a1206'],['d',7,-24,2.4,'#1a1206'],['p',[-3,-14,0,-8,3,-14]],['p',[-13,-32,-8,-42,-4,-31]],['p',[13,-32,8,-42,4,-31]],['q',-28,10,-40,2,-36,-12,4],['q',28,10,40,2,36,-12,4],['r',-13,28,9,17],['r',5,28,9,17]]},
  {sym:'d', nm:'dryad',                 undead:false, rgb:[110,160,110], abilities:[], art:biped(0,-24,9,14,24,-3,1,6).concat([['p',[-9,-34,0,-46,9,-34]]])},
  {sym:'e', nm:'giant elk',             undead:false, rgb:[140,110,80],  abilities:[], art:quad(0,10,24,12,28,-6,9,0,1,[-16,-2,10,18]).concat([['p',[26,-14,18,-30,32,-24]],['p',[30,-14,38,-30,24,-26]]])},
  {sym:'W', nm:'winter wolf',           undead:false, rgb:[190,200,210], abilities:[], art:quad(0,8,22,11,28,-4,9,2,1,[-15,-2,9,17])},
  {sym:'x', nm:'displacer beast',       undead:false, rgb:[70,90,130],   abilities:[], art:quad(0,8,23,12,29,-4,9,2,1,[-15,-2,9,17]).concat([['l',-16,-8,-26,-24,3],['l',-8,-10,-16,-28,3]])},
  {sym:'T', nm:'forest troll',          undead:false, rgb:[110,150,100], abilities:['regen'], art:biped(0,-28,13,24,30,-6,1,12)},
  {sym:'t', nm:'treant',                undead:false, rgb:[100,130,80],  abilities:[], art:biped(0,-32,14,20,32,-8,1,10).concat([['p',[-14,-44,0,-60,14,-44]]])},
  {sym:'m', nm:'shambling mound',       undead:false, rgb:[90,120,70],   abilities:[], art:blob([-20,20,-24,-6,-4,-24,12,-18,22,2,10,22,-6,24],[[-6,-10,2],[6,-10,2]])},
  {sym:'g', nm:'giant owl',             undead:false, rgb:[150,140,110], abilities:[], art:[['e',0,10,20,16],['c',0,-14,14],['d',-6,-16,4],['d',6,-16,4],['p',[-20,4,-32,-6,-24,14]],['p',[20,4,32,-6,24,14]],['r',-8,24,5,10],['r',5,24,5,10]]},
  {sym:'A', nm:'alpha displacer beast', undead:false, rgb:[70,90,130],   abilities:['multiattack2'], art:quad(0,8,25,13,31,-5,10,2,1,[-16,-2,10,18]).concat([['l',-18,-9,-30,-27,3],['l',-9,-11,-18,-31,3]])},
  {sym:'E', nm:'elder treant',          undead:false, rgb:[100,130,80],  abilities:[], art:biped(0,-34,16,24,34,-10,1,13).concat([['p',[-18,-48,0,-66,18,-48]]])},
  {sym:'y', nm:'forest wyrm',           undead:false, rgb:[90,140,90],   abilities:['breath'], art:serpent(-28,16,0,-4,26,-18,10,1,0)},
  {sym:'Y', nm:'greater forest wyrm',   undead:false, rgb:[90,140,90],   abilities:['multiattack2','breath'], art:serpent(-32,18,0,-4,30,-20,12,1,1)},
  {sym:'a', nm:'ancient dryad queen',   undead:false, rgb:[110,160,110], abilities:['spellcast'], art:biped(0,-27,11,17,27,-4,2,8).concat([['p',[-12,-40,0,-54,12,-40]]])},
  {sym:'V', nm:'the verdant horror',    undead:false, rgb:[80,120,70],   abilities:['multiattack3','frightful'], art:blob([-26,26,-32,-10,-6,-32,16,-24,30,4,14,28,-8,32],[[-8,-14,3],[8,-14,3]]).concat([['p',[-30,10,-46,-4,-40,-20]],['p',[30,10,46,-4,40,-20]]])},
];
const SWAMP_SKIN = [
  {sym:'f', nm:'giant frog',              undead:false, rgb:[110,140,90],  abilities:[], art:quad(0,10,18,12,20,-4,10,0,0,[-10,6]).concat([['d',16,-8,2],['d',24,-8,2]])},
  {sym:'l', nm:'lizardfolk',              undead:false, rgb:[110,140,100], abilities:[], art:biped(0,-22,9,15,22,-2,1,6).concat([['q',0,20,4,32,-2,42,4]])},
  {sym:'e', nm:'giant leech',             undead:false, rgb:[110,90,90],   abilities:[], art:serpent(-20,10,0,0,20,-6,7,0,0)},
  {sym:'z', nm:'bog zombie',              undead:true,  rgb:[110,120,90],  abilities:[], art:biped(0,-22,9,17,22,-2,1,6)},
  {sym:'t', nm:'giant toad',              undead:false, rgb:[110,140,90],  abilities:[], art:quad(0,10,20,13,22,-2,11,0,0,[-12,7])},
  {sym:'S', nm:'lizardfolk shaman',       undead:false, rgb:[110,140,100], abilities:['spellcast'], art:biped(0,-23,9,16,23,-3,2,7).concat([['q',0,21,4,33,-2,43,4]])},
  {sym:'y', nm:'black dragon wyrmling',   undead:false, rgb:[60,90,70],    hd:7, ac:20, atk:6, dmg2:8, abilities:['breath'], art:serpent(-22,12,0,-4,20,-16,8,1,1)},
  {sym:'W', nm:'will-o-wisp',             undead:false, rgb:[150,220,180], abilities:['incorporeal'], art:[['c',0,0,10],['d',0,0,4,'#fff8d0']]},
  {sym:'c', nm:'giant constrictor snake', undead:false, rgb:[90,120,80],   abilities:[], art:serpent(-30,16,0,2,28,-12,9,0,0)},
  {sym:'C', nm:'lizardfolk chieftain',    undead:false, rgb:[110,140,100], abilities:['martialAdvantage'], art:biped(0,-24,10,18,24,-4,2,8).concat([['q',0,22,5,35,-2,46,5]])},
  {sym:'h', nm:'bog hag',                 undead:false, rgb:[100,110,80],  abilities:['frightful'], art:biped(0,-19,10,16,19,0,2,6)},
  {sym:'m', nm:'shambling mound',         undead:false, rgb:[90,120,70],   abilities:[], art:blob([-20,20,-24,-6,-4,-24,12,-18,22,2,10,22,-6,24],[[-6,-10,2],[6,-10,2]])},
  {sym:'Y', nm:'black dragon',            undead:false, rgb:[50,80,60],    hd:20, ac:15, atk:11, dmg2:8, abilities:['breath','multiattack2','legendary'], art:serpent(-32,18,0,-6,28,-24,12,1,1)},
  {sym:'g', nm:'giant crocodile',         undead:false, rgb:[90,110,80],   abilities:['multiattack2'], art:quad(0,10,28,10,32,4,8,0,2,[-18,-2,8,18])},
  {sym:'v', nm:'vine horror',             undead:false, rgb:[90,120,70],   abilities:[], art:biped(0,-24,9,15,24,-3,1,7).concat([['q',-8,-30,-16,-40,-6,-46,3],['q',8,-30,16,-40,6,-46,3]])},
  {sym:'H', nm:'hydra',                   undead:false, rgb:[90,150,110],  abilities:['multiattack5'], art:[['e',0,20,30,14],['q',-14,10,-22,-10,-16,-26,8],['c',-16,-26,8],['d',-19,-28,2],['q',0,6,0,-16,0,-32,8],['c',0,-32,8],['d',-3,-34,2],['q',14,10,22,-10,16,-26,8],['c',16,-26,8],['d',13,-28,2],['r',-16,30,6,14],['r',10,30,6,14]]},
  {sym:'P', nm:'poison wyrm',             undead:false, rgb:[110,150,80],  abilities:['poison'], art:serpent(-26,14,0,-4,24,-16,9,0,0)},
  {sym:'T', nm:'swamp troll',             undead:false, rgb:[110,150,100], abilities:['regen'], art:biped(0,-28,13,24,30,-6,1,12)},
  // dragons are the endgame apex of every terrain's roster now - each
  // "ancient X dragon" sits at the very top slot (level 20) of its table,
  // swapped with whatever named unique used to be there; that displaced
  // creature keeps the exact same stats it already had (explicit hd/ac/atk/
  // dmg2 overrides added below) rather than getting quietly weaker just
  // from inheriting a lower level slot's base curve
  {sym:'R', nm:'the rot king',            undead:true,  rgb:[80,100,60],   hd:53, ac:24, atk:18, dmg2:14, abilities:['multiattack3','poison','frightful'], art:biped(0,-30,13,22,30,-7,2,12).concat([['q',-10,-40,-20,-52,-8,-58,3],['q',10,-40,20,-52,8,-58,3]])},
  {sym:'A', nm:'ancient black dragon',    undead:false, rgb:[40,70,50],    hd:45, ac:19, atk:16, dmg2:10, abilities:['breath','multiattack3','legendary'], art:serpent(-36,20,0,-8,32,-28,14,1,1)},
];
const DESERT_SKIN = [
  {sym:'s', nm:'giant scorpion',        undead:false, rgb:[196,160,90],  abilities:[], art:quad(0,8,20,10,24,4,7,0,0,[-14,-2,8,16]).concat([['q',-20,4,-32,-6,-28,-18,4],['p',[-16,-6,-24,-14,-16,-16]],['p',[-24,-16,-32,-10,-30,-4]]])},
  {sym:'j', nm:'jackal',                undead:false, rgb:[180,150,110], abilities:[], art:quad(0,8,18,9,24,-2,7,2,1,[-12,-2,7,14])},
  {sym:'v', nm:'giant vulture',         undead:false, rgb:[150,130,100], abilities:[], art:[['e',0,10,18,14],['c',2,-12,9],['p',[-18,2,-32,-8,-22,12]],['p',[18,2,32,-8,22,12]],['r',-6,22,4,10],['r',4,22,4,10]]},
  {sym:'b', nm:'dune bandit',           undead:false, rgb:[196,170,110], abilities:[], art:biped(0,-22,9,15,22,-2,1,6)},
  {sym:'S', nm:'giant desert scorpion', undead:false, rgb:[196,160,90],  abilities:[], art:quad(0,8,22,11,26,4,8,0,0,[-15,-3,9,17]).concat([['q',-22,4,-36,-8,-30,-22,4]])},
  {sym:'g', nm:'sand golem',            undead:false, rgb:[210,190,140], abilities:[], art:biped(0,-25,11,21,25,-3,1,9)},
  {sym:'m', nm:'mummy',                 undead:true,  rgb:[190,170,120], abilities:['poison'], art:biped(0,-24,10,18,24,-2,1,7)},
  {sym:'H', nm:'giant hyena pack',      undead:false, rgb:[170,140,100], abilities:['rampage'], art:swarm([[-14,4,7],[6,-4,7],[16,8,6],[-4,10,6]])},
  {sym:'d', nm:'dust mephit',           undead:false, rgb:[200,190,160], abilities:[], art:tentacled(0,-6,11,[[-6,2,-12,10,-8,20],[6,2,12,10,8,20]])},
  {sym:'M', nm:'mummy lord',            undead:true,  rgb:[190,170,120], abilities:['spellcast','poison'], art:biped(0,-26,11,20,26,-4,2,9)},
  {sym:'w', nm:'sandworm',              undead:false, rgb:[210,180,120], abilities:[], art:serpent(-28,20,0,0,22,-22,12,0,0)},
  {sym:'y', nm:'blue dragon wyrmling',  undead:false, rgb:[90,110,170],  hd:17, ac:15, atk:10, dmg2:10, abilities:['breath'], art:serpent(-22,12,0,-4,20,-16,8,1,1)},
  {sym:'C', nm:'giant scorpion swarm',  undead:false, rgb:[196,160,90],  abilities:[], art:swarm([[-14,4,6],[6,-6,6],[16,6,5],[-4,10,5],[2,14,5]])},
  {sym:'D', nm:'dust devil',            undead:false, rgb:[200,190,160], abilities:[], art:[['q',0,24,-8,4,4,-16,7],['q',0,4,8,-10,-6,-24,5],['d',0,-24,2]]},
  {sym:'Y', nm:'blue dragon',           undead:false, rgb:[70,90,150],   hd:25, ac:16, atk:12, dmg2:13, abilities:['breath','multiattack2','legendary'], art:serpent(-32,18,0,-6,28,-24,12,1,1)},
  {sym:'G', nm:'sand giant',            undead:false, rgb:[210,190,140], abilities:[], art:biped(0,-30,15,30,32,-8,2,13)},
  {sym:'W', nm:'greater sandworm',      undead:false, rgb:[210,180,120], abilities:['multiattack2'], art:serpent(-32,22,0,0,26,-26,14,0,0)},
  {sym:'T', nm:'the sandstorm titan',   undead:false, rgb:[200,170,100], hd:53, ac:24, atk:18, dmg2:14, abilities:['multiattack3','frightful'], art:biped(0,-33,16,30,35,-9,2,15).concat([['q',-20,-20,-34,-40,-24,-54,4],['q',20,-20,34,-40,24,-54,4]])},
  {sym:'P', nm:'the sun-scorched pharaoh', undead:true, rgb:[210,190,110], abilities:['spellcast'], art:biped(0,-27,11,19,27,-4,1,8).concat([['p',[-11,-40,0,-52,11,-40]],['d',0,-42,2,'#ffd76b']])},
  {sym:'A', nm:'ancient blue dragon',   undead:false, rgb:[50,70,130],   hd:45, ac:19, atk:16, dmg2:10, abilities:['breath','multiattack3','legendary'], art:serpent(-36,20,0,-8,32,-28,14,1,1)},
];
const TUNDRA_SKIN = [
  {sym:'i', nm:'ice mephit',           undead:false, rgb:[190,220,230], abilities:['vulnFire'], art:tentacled(0,-6,11,[[-6,2,-12,10,-8,20],[6,2,12,10,8,20]])},
  {sym:'w', nm:'winter wolf',          undead:false, rgb:[190,200,210], abilities:[], art:quad(0,8,22,11,28,-4,9,2,1,[-15,-2,9,17])},
  {sym:'y', nm:'yeti',                 undead:false, rgb:[210,215,220], abilities:[], art:biped(0,-27,12,22,27,-5,1,10)},
  {sym:'s', nm:'frost spider',         undead:false, rgb:[150,180,200], abilities:[], art:quad(0,6,20,14,0,6,10,0,0,[-16,-8,8,16]).concat([['r',-20,2,10,2],['r',12,2,10,2]])},
  {sym:'b', nm:'polar bear',           undead:false, rgb:[220,220,220], abilities:[], art:quad(0,10,25,13,29,-4,10,1,3,[-16,-2,10,20])},
  {sym:'t', nm:'frost troll',          undead:false, rgb:[150,180,190], abilities:['regen'], art:biped(0,-28,13,24,30,-6,1,12)},
  {sym:'g', nm:'ice golem',            undead:false, rgb:[190,220,230], abilities:['vulnFire'], art:biped(0,-25,11,21,25,-3,1,9)},
  {sym:'D', nm:'white dragon wyrmling',undead:false, rgb:[200,220,230], hd:8, ac:14, atk:7, dmg2:8, abilities:['breath'], art:serpent(-22,12,0,-4,20,-16,8,1,1)},
  {sym:'R', nm:'remorhaz',             undead:false, rgb:[200,90,60],   abilities:[], art:serpent(-26,16,0,0,24,-14,10,0,1)},
  {sym:'F', nm:'frost giant',          undead:false, rgb:[170,190,210], abilities:['martialAdvantage'], art:biped(0,-29,14,27,31,-7,2,12)},
  {sym:'W', nm:'winter wolf alpha',    undead:false, rgb:[190,200,210], abilities:['rampage'], art:quad(0,8,24,12,30,-5,10,2,1,[-16,-2,10,18])},
  {sym:'G', nm:'ice golem elder',      undead:false, rgb:[190,220,230], abilities:['vulnFire'], art:biped(0,-27,12,23,27,-5,1,10)},
  {sym:'Y', nm:'white dragon',         undead:false, rgb:[180,210,225], hd:20, ac:15, atk:11, dmg2:8, abilities:['breath','multiattack2','legendary'], art:serpent(-32,18,0,-6,28,-24,12,1,1)},
  {sym:'A', nm:'yeti alpha',           undead:false, rgb:[210,215,220], abilities:['multiattack2'], art:biped(0,-28,13,23,28,-6,1,11)},
  {sym:'J', nm:'frost giant jarl',     undead:false, rgb:[170,190,210], abilities:['martialAdvantage','multiattack2'], art:biped(0,-30,15,28,32,-8,2,13)},
  {sym:'E', nm:'remorhaz elder',       undead:false, rgb:[200,90,60],   abilities:[], art:serpent(-30,18,0,0,26,-16,12,0,1)},
  // was hd34/ac15/atk14 when this table's ancient dragon sat at level 17 -
  // bumped to match the black/blue ancient dragons' power now that it's
  // serving the same "top of this table" role at level 20
  {sym:'Z', nm:'the frozen titan',     undead:false, rgb:[180,205,220], hd:53, ac:24, atk:18, dmg2:14, abilities:['multiattack3','frightful'], art:biped(0,-34,17,32,36,-10,2,16).concat([['d',-6,-36,3,'#a8d8ee'],['d',6,-36,3,'#a8d8ee']])},
  {sym:'C', nm:'frost giant warlord',  undead:false, rgb:[170,190,210], abilities:['multiattack2','martialAdvantage'], art:biped(0,-31,15,29,33,-8,2,14)},
  {sym:'N', nm:'the winter wraith',    undead:true,  rgb:[200,220,235], abilities:['incorporeal','frightful'], art:tentacled(0,-18,17,[[-10,2,-18,16,-10,32],[0,4,2,18,-1,34],[10,2,18,16,10,32]])},
  {sym:'A', nm:'ancient white dragon', undead:false, rgb:[160,200,220], hd:45, ac:19, atk:16, dmg2:10, abilities:['breath','multiattack3','legendary'], art:serpent(-36,20,0,-8,32,-28,14,1,1)},
];
const COL = {
  amber:'#e8a54b', green:'#74bf7e', red:'#d1495b', dim:'#7c8994', gold:'#d9b25c',
  cyan:'#57b8ab', purple:'#a689d1', text:'#ffffff', blue:'#6fa0d6', yellow:'#d8c76a',
  white:'#f2f5f6', floor:'#232c36', wall:'#171b21', logdefault:'#9fb2bb',
  bossOrange:'#ff5a28', tavern:'#ff9f43',
  brightGreen:'#39ff6e', brightRed:'#ff2d2d',
  encounter:'#ff000d', // the wandering '!' threats roaming the overworld map - see moveOverworldEncounters/renderOverworldMap
  copper:'#c47a3d', // mine site icon/badge/legend color - a mined-metal tone instead of the generic yellow every other site badge already had its own distinct color, this one was still borrowing
  mythic:'#e63cff', // a mythic beast's own map marker - distinct from the plain wandering-encounter red, reads as "rarer/different" at a glance
};
// per-shop building wall colors for the walkable village view
const VILLAGE_BUILDING_COLORS = {
  buildingShop: '#8a6a3f', buildingSmith: '#5a5a60',
  buildingAlch: '#4d6a4a', buildingTavern: '#7a4632',
};
// every building in a village now reads as the SAME race's architecture
// (color + a real silhouette drawn once per building, not a flat tile-by-
// tile color fill) instead of always looking the same regardless of who
// lives there - which specific race a village is comes from its own
// generated town flavor (see generateTownFlavor/G.villageRace). Function
// (shop vs tavern vs...) is still communicated the same way it always was,
// by the $/&/*/H glyph drawn on the door tile - this only changes the
// building's OWN look, not what it does.
const VILLAGE_RACE_THEME = {
  dwarf: { color:'#9a9aa2', art:[['r',-42,-4,84,44],['p',[-48,-4,0,-26,48,-4]]] },
  elf:   { color:'#5a8f5e', art:[['r',-22,0,44,40],['e',0,-22,42,20]] },
  human: { color:'#a9764a', art:[['r',-34,4,68,36],['p',[-40,4,0,-34,40,4]],['r',16,-46,8,14]] },
  orc:   { color:'#6b6040', art:[['p',[-38,40,-28,-4,28,-4,38,40]],['p',[-32,-4,0,-24,32,-4]],['d',0,-28,5,'#7a1010']] },
};
// a small ambient villager - purely decorative wandering NPCs (see
// moveVillagers/G.villagers), not an interactive or hostile entity
const VILLAGER_ART = [['c',0,-24,10],['r',-10,-12,20,26],['l',-6,14,-6,30,4],['l',6,14,6,30,4]];
function qualityColor(q){ return [COL.text, COL.blue, COL.yellow, COL.green, COL.gold][q]; }
// ---- flat recipe renderer + recipe icons ----
function drawMonsterArt(px, py, size, recipe, color, targetCtx){
  if (!recipe || !recipe.length) return;
  const c = targetCtx || ctx; // default to the main dungeon canvas context
  const s = size/100;
  c.save();
  c.translate(px, py);
  c.scale(s, s);
  c.fillStyle = color; c.strokeStyle = color;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const seg of recipe){
    const k = seg[0];
    c.beginPath();
    if (k==='e'){ c.ellipse(seg[1],seg[2],seg[3],seg[4],0,0,Math.PI*2); c.fill(); }
    else if (k==='c'){ c.arc(seg[1],seg[2],seg[3],0,Math.PI*2); c.fill(); }
    else if (k==='r'){ c.fillRect(seg[1],seg[2],seg[3],seg[4]); }
    else if (k==='p'){ const pts=seg[1]; c.moveTo(pts[0],pts[1]); for(let i=2;i<pts.length;i+=2) c.lineTo(pts[i],pts[i+1]); c.closePath(); c.fill(); }
    else if (k==='l'){ c.lineWidth=seg[5]||3; c.moveTo(seg[1],seg[2]); c.lineTo(seg[3],seg[4]); c.stroke(); }
    else if (k==='q'){ c.lineWidth=seg[7]||3; c.moveTo(seg[1],seg[2]); c.quadraticCurveTo(seg[3],seg[4],seg[5],seg[6]); c.stroke(); }
    else if (k==='d'){ c.fillStyle=seg[4]||'#1a1a1a'; c.arc(seg[1],seg[2],seg[3],0,Math.PI*2); c.fill(); c.fillStyle=color; }
  }
  c.restore();
}
const TORCH_ART = [['p',[0,-38, 14,-10, 8,18, 0,30, -8,18, -14,-10]], ['d',0,4,10,'#fff3c4']];
const VAULT_ART = [['r',-32,-6,64,36], ['p',[-32,-6,0,-26,32,-6]], ['d',0,4,8,'#1a1a1a']];
const CORRUPT_CHEST_ART = [['r',-30,-4,60,34], ['p',[-30,-4,0,-24,30,-4]], ['l',-6,-14,6,14,4], ['d',0,6,7,'#2a0a3a']];
const SHOP_ART = [['e',-6,12,24,13], ['e',2,-2,24,13], ['e',10,-16,24,13]];
const TAVERN_ART = [['r',-18,-24,36,52], ['p',[18,-14,34,-14,34,10,18,10]], ['r',-18,-34,36,10]];
const BLACKSMITH_ART = [['p',[-34,10,-34,-4,-10,-4,-6,-16,6,-16,10,-4,34,-4,34,10]], ['r',-8,10,16,24]];
const ALCHEMIST_ART = [['r',-6,-40,12,16], ['p',[-6,-24,6,-24,22,30,-22,30]], ['d',0,10,10,'#8fe0c9']];
const EXIT_ART = [['p',[-26,30,-26,-10,0,-34,26,-10,26,30]], ['d',10,10,8,'#0a0a0a']];
const ITEM_POTION_ART = [['r',-4,-36,8,14], ['p',[-4,-22,4,-22,14,26,-14,26]], ['d',0,8,7,'#ffffff']];
const ITEM_WEAPON_ART = [['l',-20,20,20,-20,7], ['l',-26,26,-14,14,10], ['d',-26,26,5,'#3a2a1a']];
const ITEM_MISC_ART = [['p',[0,-26,20,0,0,26,-20,0]]];
const THRONE_ART = [['r',-24,-36,48,16], ['r',-24,-36,10,60], ['r',14,-36,10,60], ['r',-24,10,58,14]];
const BANNER_ART = [['r',-4,-40,8,70], ['p',[4,-36,34,-30,34,20,4,26]]];
const RUNE_ART = [['p',[0,-34,18,-6,12,30,-12,30,-18,-6]], ['l',-6,14,6,-10,4]];
const ALTAR_ART = [['r',-30,-4,60,14], ['r',-20,10,10,24], ['r',10,10,10,24]];
const IDOL_ART = [['e',0,-20,14,16], ['p',[-16,30,-10,-6,10,-6,16,30]]];
const POOL_ART = [['e',0,6,32,14], ['q',-20,2,-6,-8,8,2,4], ['q',0,10,14,0,28,10,4]];
const GRAVE_ART = [['p',[-16,30,-16,-10,0,-28,16,-10,16,30]]];
const ORE_ART = [['p',[-20,20,-24,0,-8,-18,10,-14,22,4,14,20]], ['d',-4,0,6,'#ffe38a']];
const DECO_ART = { throne:[THRONE_ART,COL.gold], banner:[BANNER_ART,COL.brightRed], rune:[RUNE_ART,COL.purple],
  altar:[ALTAR_ART,COL.purple], idol:[IDOL_ART,COL.cyan], pool:[POOL_ART,COL.blue], grave:[GRAVE_ART,COL.dim], ore:[ORE_ART,COL.yellow] };
const ARENA_PALETTE = {
  forest: {bg:'#182315', wall:'#1c2a1c', edge:'#2c4029', floor:'#233a24', obstacle:['\u2663', COL.green]}, // clover clump reads as a bush/tree at this scale (escaped: a raw literal here gets mangled if the host serves the page under the wrong charset - itch.io does this - \u escapes are pure ASCII in the source so they decode correctly no matter what charset the browser assumes)
  swamp:  {bg:'#141d13', wall:'#1b241a', edge:'#28331f', floor:'#212b1c', obstacle:['"', '#7a8a52']},
  desert: {bg:'#2a2213', wall:'#332a18', edge:'#3d3420', floor:'#362e1a', obstacle:['^', COL.yellow]},
  tundra: {bg:'#151d24', wall:'#1c262e', edge:'#26333d', floor:'#202a32', obstacle:['^', '#cfe8f0']},
  sea:    {bg:'#0a1c28', wall:'#0f2a3a', edge:'#123a4d', floor:'#0e2f40', obstacle:['*', '#4fa8b0']},
};
const VILLAGE_PALETTE = {
  forest:   {bg:'#1c2a1c', ground:'#233a24', obstacle:['\u2663', COL.green], hedgeColor:'#2f5233'}, // escaped clover glyph for the same charset-safety reason as elsewhere in this file
  swamp:    {bg:'#161f14', ground:'#212b1c', obstacle:['"', '#7a8a52'],     hedgeColor:'#4a5a35'},
  desert:   {bg:'#2a2213', ground:'#362e1a', obstacle:['^', COL.yellow],   hedgeColor:'#8a7038'},
  tundra:   {bg:'#182229', ground:'#202a32', obstacle:['^', '#cfe8f0'],    hedgeColor:'#3a4a55'},
  // a village whose surrounding region reads as OW_MOUNTAIN had no palette
  // entry at all before - VILLAGE_TERRAIN_THEME's own `|| 'forest'` fallback
  // silently themed it as a plain forest village (green ground, clover
  // obstacles) regardless of the rocky terrain actually around it, most
  // visible for a dwarven village since v138 specifically biases those
  // toward mountain-adjacent placement - stone-gray tones here instead
  mountain: {bg:'#232323', ground:'#2c2c2e', obstacle:['^', '#8a8a92'],    hedgeColor:'#4a4a52'},
};
const OW_BIOME_BG = {
  [OW_WATER]:'rgb(20,55,95)', [OW_RIVER]:'rgb(24,66,100)', [OW_MOUNTAIN]:'rgb(55,50,48)',
  [OW_TUNDRA]:'rgb(56,64,70)', [OW_DESERT]:'rgb(72,62,36)', [OW_SWAMP]:'rgb(28,44,32)',
  [OW_MOUNTAINPASS]:'rgb(120,108,90)', // a lighter, worn-path tone against the dark mountain rock around it
};
const SITE_ART = {
  [OW_TOWN]:       [['p',[-26,-6,0,-34,26,-6]],['r',-20,-6,40,32],['r',12,-32,7,16],['d',0,12,4,'#1a1206']],
  [OW_DUNGEON]:    [['e',0,10,34,26],['p',[-30,-4,-18,-20,-6,-4]],['p',[-4,-8,8,-26,20,-8]],['p',[16,-2,28,-16,36,2]],['d',0,18,15,'#100c04']],
  [OW_CASTLE]:     [['r',-30,-4,60,34],['r',-28,-14,8,10],['r',-14,-14,8,10],['r',6,-14,8,10],['r',20,-14,8,10],
                     ['r',-40,-28,15,58],['p',[-40,-28,-32.5,-44,-25,-28]],['r',25,-28,15,58],['p',[25,-28,32.5,-44,40,-28]],
                     ['d',0,20,8,'#100404']],
  [OW_NECROTOWER]: [['r',-14,-40,28,72],['p',[-14,-40,-6,-56,2,-42,10,-58,14,-40]],['d',0,-8,6,'#e6d9ff']],
  [OW_TEMPLE]:     [['p',[-32,-14,0,-34,32,-14]],['l',-24,-14,-24,20,6],['l',-8,-14,-8,20,6],['l',8,-14,8,20,6],['l',24,-14,24,20,6],['r',-34,20,68,8]],
  [OW_GRAVEYARD]:  [['e',0,40,28,8],['r',-34,20,9,15],['e',-29.5,20,4.5,4.5],['r',-17,-2,34,42],['e',0,-2,17,17],['l',0,-38,0,-14,5],['l',-9,-28,9,-28,5]],
  [OW_MINE]:       [['e',0,32,38,10],['l',-32,30,-11,-42,8],['l',32,30,11,-42,8],['l',-21,-16,21,-16,8],['d',0,15,18,'#100c04']],
  [OW_LAIR]:       [['p',[-36,20,-10,-28,0,-12,10,-32,36,20]],['l',-10,-26,-16,-40,4],['l',10,-30,16,-44,4],['d',0,16,13,'#100400']],
};
// a wandering roamer's own kind (plain fight vs. merchant vs. elite band vs.
// named elite vs. terrain set-piece) isn't decided until the player actually
// walks onto it (see resolveOverworldEncounter) - so unlike a site, there's
// no specific creature/kind art to show in advance. One shared "danger
// ahead" icon (crossed blades) stands in for all of them, same color
// (COL.encounter) the plain '!' used before.
// two crossed sword blades (long thick strokes) each with a short
// perpendicular crossguard and a round pommel at its hilt end, plus a small
// "clash" circle where they cross - reads as actual swords, not just a bare X
const ENCOUNTER_ART = [
  ['l',-36,-36,36,36,10],['l',8,28,28,8,5],['c',36,36,4],
  ['l',36,-36,-36,36,10],['l',-28,8,-8,28,5],['c',-36,36,4],
  ['c',0,0,7],
];
// the player's own on-map icon - a heroic silhouette (round head with a
// face, a tapered tunic-shaped torso, an off-hand down at the side) with a
// raised weapon arm, always drawn in COL.white regardless of race - one
// icon replaces '@' everywhere, the same way one letter always did. Which
// weapon that raised arm is holding is decided per-draw by drawPlayerIcon
// off the player's actually equipped weapon (G.gear.weapon.basis), not by
// class - a Wizard wielding a Quarterstaff gets the staff pose exactly like
// a Monk would, and a caster who's stuck with their starting Dagger still
// gets the sword pose, matching w.basis==='Quarterstaff' the same way the
// Monk's own Flurry-of-Blows bonus already checks it (see useAbility).
const PLAYER_BASE = [
  ['c',0,-32,9],
  ['d',-3,-33,1.6],['d',3,-33,1.6],
  ['p',[-13,-22,13,-22,9,10,-9,10]],
  ['r',-9,10,7,20],['r',2,10,7,20],
  ['l',-13,-18,-19,6,4],
];
const PLAYER_ART_SWORD = PLAYER_BASE.concat([
  ['l',13,-18,24,-30,4],
  ['l',24,-30,34,-48,5],
  ['l',18,-32,30,-28,4],
  ['c',20,-24,3],
]);
const PLAYER_ART_STAFF = PLAYER_BASE.concat([
  ['l',13,-18,24,-30,4],
  ['l',24,-30,20,32,4],
  ['c',25,-38,5],
  ['d',25,-38,2,'#e6d9ff'],
]);
// per-companion-kind icons for the Ranger companion / Warlock familiar /
// Druid spirit (see COMPANION_KINDS) - reuses the SAME quad()/biped()
// builder calls the real bestiary entries for these exact creatures already
// use (wolf/dire wolf/winter wolf/brown bear/treant - see MONSTER_LEVELS'
// terrain-skin tables) so a companion looks like a smaller version of the
// real monster of that name instead of a new, inconsistent design. The
// fiend/spirit kinds with no direct bestiary equivalent (imp/vrock/
// succubus/balor/hawk/panther) get new recipes built from the same two
// builders plus hand-added horn/wing/ear accents, so they still match the
// house style. directbear intentionally reuses bear's own recipe outright
// (color alone already distinguishes it, same "one recipe, two table
// entries" pattern owlbear already uses in the bestiary).
const COMPANION_ART = {
  wolf:       quad(0,8,20,10,26,-2,8,1,1,[-14,-2,8,16]),
  direwolf:   quad(0,8,24,11,30,-4,9,2,1,[-16,-2,10,18]),
  winterwolf: quad(0,8,22,11,28,-4,9,2,1,[-15,-2,9,17]),
  bear:       quad(0,10,24,13,28,-4,10,1,3,[-16,-2,10,20]),
  directbear: quad(0,10,24,13,28,-4,10,1,3,[-16,-2,10,20]),
  treant:     biped(0,-32,14,20,32,-8,1,10).concat([['p',[-14,-44,0,-60,14,-44]]]),
  panther:    quad(0,10,22,10,27,-3,8,2,2,[-15,-2,8,17]),
  hawk:       [['e',0,8,12,9],['c',0,-9,6],['p',[-10,4,-24,-6,-14,10]],['p',[10,4,24,-6,14,10]],['d',2,-10,1.6]],
  imp:        biped(0,-14,7,10,14,-4,1,4).concat([['p',[-5,-19,-8,-28,-2,-20]],['p',[2,-20,8,-28,5,-19]],['p',[-5,-2,-16,-10,-14,4]],['p',[5,-2,16,-10,14,4]]]),
  vrock:      biped(0,-24,10,16,20,-8,1,7).concat([['p',[-8,-4,-30,-16,-24,8]],['p',[8,-4,30,-16,24,8]]]),
  succubus:   biped(0,-24,9,14,22,-6,2,6).concat([['p',[-4,-30,-7,-38,-1,-31]],['p',[1,-31,7,-38,4,-30]],['p',[-7,-6,-26,-16,-20,10]],['p',[7,-6,26,-16,20,10]]]),
  balor:      biped(0,-30,13,22,28,-10,2,10).concat([['p',[-6,-38,-14,-52,-2,-40]],['p',[2,-40,14,-52,6,-38]],['p',[-10,-10,-38,-24,-30,14]],['p',[10,-10,38,-24,30,14]]]),
};
// the temporary Conjure-spell summon (see spawnSummon) isn't one fixed
// creature - Conjure Animals/Elemental/Fey/Woodland Beings/Create Undead
// all land in the same G.player.summon slot with only a flavor name
// (spell.name) changing, no creature-kind data to key real art off. One
// shared "summoned spirit" icon (a glowing core with two arcane swirls)
// stands in for all of them, same way ENCOUNTER_ART stands in for every
// kind of wandering roamer.
const SUMMON_ART = [['c',0,0,14],['q',-14,10,-22,-6,-10,-20,4],['q',14,10,22,-6,10,-20,4],['d',0,0,5,'#e6d9ff']];
// a small rowboat - hull, mast, sail - replacing the old plain 'b' glyph
// shown on the overworld tile the player is standing on while G.player.hasBoat
// and actually out on open water (see renderOverworldMap's sailing check)
const BOAT_ART = [
  ['p',[-38,6,38,6,30,16,20,24,-24,24,-32,16]],          // hull, bow to the right
  ['l',-34,6,36,6,3],                                   // gunwale
  ['l',-4,6,-4,-40,4],                                  // mast
  ['p',[-2,-38,-2,-2,26,-2,20,-20]],                    // sail, bellied
  ['p',[-6,-36,-6,-4,-26,-4]],                          // jib
  ['p',[-4,-40,10,-44,-4,-36]],                         // pennant
  ['d',-14,14,3,'#3a2a18'], ['d',4,14,3,'#3a2a18'], ['d',22,14,3,'#3a2a18'],
];
// a real staircase silhouette (three receding steps) in place of the old
// plain '<'/'>' glyphs, shared between the up and down variants so they
// read as the same staircase - only the chevron arrow differs (below the
// steps pointing further down, or above them pointing further up), the
// same way the two directions were already told apart by color (amber
// down, green up) before this - now shape reinforces it too
const STAIRS_STEPS = [['r',-22,10,44,10],['r',-22,-4,30,10],['r',-22,-18,16,10]];
const STAIRS_DOWN_ART = STAIRS_STEPS.concat([['p',[-10,16,10,16,0,32]]]);
const STAIRS_UP_ART = STAIRS_STEPS.concat([['p',[-10,-24,10,-24,0,-40]]]);
const PM_SITE_BRIGHT = { [OW_TOWN]:'#7dff8a', [OW_DUNGEON]:'#ffb84a', [OW_CASTLE]:'#ff6a5a', [OW_NECROTOWER]:'#d49aff', [OW_TEMPLE]:'#5ae8e0',
  [OW_GRAVEYARD]:'#dcdcdc', [OW_MINE]:'#ff9a5a', [OW_LAIR]:'#ff7a2a' };
// ---- procedural textures (the first-person view's wall/floor generators) ----
const FP_TEX = 64;          // procedural texture design space - generators below are written in 0..63 coordinates
const FP_TR = 128;          // rendered texture resolution (power of two, tiles seamlessly) - generators are sampled at half-texel steps
const FP = { sprites:new Map(), glyphs:new Map(), grain:null };
function fpHash(x,y,s){
  let h = Math.imul(x|0, 374761393) ^ Math.imul(y|0, 668265263) ^ Math.imul(s|0, 1442695041);
  h = Math.imul(h ^ (h>>>13), 1274126177);
  h ^= h>>>16;
  return (h>>>0)/4294967296;
}
// value noise with L lattice cells across the texture, wrapping at the edges
// so every texture tiles without a seam
function fpNoise(x,y,L,s){
  const fx = x/FP_TEX*L, fy = y/FP_TEX*L;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx-ix, ty = fy-iy;
  const sx = tx*tx*(3-2*tx), sy = ty*ty*(3-2*ty);
  const x0 = ((ix%L)+L)%L, x1 = (x0+1)%L, y0 = ((iy%L)+L)%L, y1 = (y0+1)%L;
  const a = fpHash(x0,y0,s), b = fpHash(x1,y0,s), c = fpHash(x0,y1,s), d = fpHash(x1,y1,s);
  return a + (b-a)*sx + (c-a)*sy + (a-b-c+d)*sx*sy;
}
function fpFbm(x,y,s){ return fpNoise(x,y,4,s)*0.5 + fpNoise(x,y,8,s+1)*0.25 + fpNoise(x,y,16,s+2)*0.15 + fpNoise(x,y,32,s+3)*0.1; }
function fpMix(a,b,t){ return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]||0]; }
function fpScale(c,k){ return [c[0]*k, c[1]*k, c[2]*k, c[3]||0]; }
function fpMakeTex(fn){
  const n = FP_TR*FP_TR, r = new Uint8Array(n), g = new Uint8Array(n), b = new Uint8Array(n);
  const st = FP_TEX/FP_TR;
  let e = null, a = null;
  for (let y=0;y<FP_TR;y++) for (let x=0;x<FP_TR;x++){
    const c = fn(x*st,y*st), i = y*FP_TR+x;
    if (!c){ if (!a) a = new Uint8Array(n); a[i] = 1; continue; }
    r[i] = clamp(c[0],0,255); g[i] = clamp(c[1],0,255); b[i] = clamp(c[2],0,255);
    if (c[3]){ if (!e) e = new Uint8Array(n); e[i] = clamp(c[3],0,255); }
  }
  return {r,g,b,e,a};
}
function fpBricks(o){
  const rows=o.rows||4, cols=o.cols||2, bh=FP_TEX/rows, bw=FP_TEX/cols, m=o.mortar||2, s=o.seed||1;
  return (x,y)=>{
    const row = Math.floor(y/bh);
    const off = o.stagger===false ? 0 : (row%2)*bw/2;
    const bx = (x+off)%FP_TEX, col = Math.floor(bx/bw);
    const lx = bx-col*bw, ly = y-row*bh;
    const n = fpFbm(x,y,s);
    if (lx<m || ly<m) return fpScale(o.mc, 0.55+n*0.6);
    let k = (0.7 + n*0.55) * (1 + (fpHash(col,row,s+7)-0.5)*(o.jitter||0.3));
    if (lx-m<1 || ly-m<1) k *= 1.2;                  // lit top/left bevel
    else if (bw-1-lx<1 || bh-1-ly<1) k *= 0.66;      // shadowed bottom/right bevel
    let c = fpScale(o.base, k);
    if (o.moss){
      const mv = fpNoise(x,y,8,s+20)*0.8 + (ly/bh)*0.25;
      if (mv > 1-o.moss) c = fpMix(c, fpScale(o.mossCol||[62,96,48], 0.7+n*0.5), Math.min(1,(mv-(1-o.moss))/0.12)*0.85);
    }
    const sp = fpHash(x,y,s+3);
    if (sp>0.975) c = fpScale(c,1.22); else if (sp<0.03) c = fpScale(c,0.72);
    return c;
  };
}
function fpRock(o){
  const s = o.seed||5;
  return (x,y)=>{
    const n = fpFbm(x,y,s);
    const r = Math.abs(fpNoise(x,y,8,s+9)*2-1);
    let k = 0.5 + n*0.8;
    if (r<0.07) k *= 0.45 + r*7;
    const sp = fpHash(x,y,s+4); if (sp>0.965) k *= 1.25;
    let c = fpScale(o.base, k);
    if (o.lava){
      const v = Math.abs((fpNoise(x,y,4,s+50)*0.7 + fpNoise(x,y,8,s+51)*0.3)*2-1);
      if (v<0.035) return [255, 80+v*1600, 18, 110];
      if (v<0.075) c = fpMix(c, [150,44,16], (0.075-v)/0.04*0.8);
    }
    if (o.ore && fpNoise(x,y,16,s+30)>0.74 && fpHash(x,y,s+31)>0.35) return [236,196,96,70];
    return c;
  };
}
function fpDirt(o){
  const s = o.seed||9;
  return (x,y)=>{
    const n = fpFbm(x,y,s), p = fpHash(x,y,s+2);
    let k = 0.62 + n*0.55;
    if (p>0.96) k *= 1.3; else if (p<0.05) k *= 0.7;
    if (fpNoise(x,y,16,s+6)>0.76) k *= 1.15;       // pebbles
    return fpScale(o.base, k);
  };
}
function fpGrass(o){
  const s = o.seed||7;
  return (x,y)=>{
    const n = fpFbm(x,y,s), b = fpHash(x,y,s+5);
    let k = 0.62 + n*0.55;
    if (b>0.9) k *= 1.28; else if (b<0.1) k *= 0.72;
    let c = fpScale(o.base, k);
    if (o.flowers && b>0.996) c = [230,210,120];
    return c;
  };
}
function fpSand(o){
  const s = o.seed||8;
  return (x,y)=>{
    const n = fpFbm(x,y,s);
    const rip = Math.sin((y + fpNoise(x,y,4,s+3)*14) * (Math.PI*2/8));
    return fpScale(o.base, 0.8 + n*0.3 + rip*0.07 + (fpHash(x,y,s+1)>0.97?0.15:0));
  };
}
function fpSnow(o){
  const s = o.seed||6;
  return (x,y)=>{
    const n = fpFbm(x,y,s);
    const sp = fpHash(x,y,s+2)>0.985 ? 0.18 : 0;
    return fpScale(o.base, 0.84 + n*0.2 + sp);
  };
}
function fpHedge(o){
  const s = o.seed||71;
  return (x,y)=>{
    const n = fpFbm(x,y,s), leaf = fpNoise(x,y,16,s+3), b = fpHash(x,y,s+8);
    let k = 0.4 + n*0.55 + (leaf>0.58 ? 0.28 : 0) + (b>0.92 ? 0.2 : 0) - (b<0.06 ? 0.2 : 0);
    k *= 0.78 + 0.4*(1-y/FP_TEX);                     // sunlit crown, shaded base
    return fpScale(o.base, k);
  };
}
function fpBeams(fn){
  return (x,y)=>{
    const post = x<7 || x>=57, lintel = y<7;
    if (!post && !lintel) return fn(x,y);
    const grain = post ? fpNoise(x*4%FP_TEX, y, 16, 41) : fpNoise(x, y*4%FP_TEX, 16, 43);
    let k = 0.55 + grain*0.45 + fpFbm(x,y,44)*0.2;
    if (x===6 || x===57 || y===6) k *= 0.45;
    if ((post && (y===20 || y===44) && (x===3 || x===60))) return [70,70,76];   // iron nails
    return fpScale([118,78,44], k);
  };
}
// iron sconce riveted to a wall - the flame itself is a separate glowing sprite
function fpSconce(fn){
  return (x,y)=>{
    if (x>=27 && x<=36 && y>=38 && y<=46) return fpScale([58,54,50], (x===27||y===38)?1.4:0.9);
    if (x>=30 && x<=33 && y>=30 && y<38) return fpScale([48,44,40], x===30?1.4:1);
    if (x>=28 && x<=35 && y>=26 && y<30) return [86,60,34];
    const d = Math.hypot(x-31.5, y-24);
    const c = fn(x,y);
    return d<16 ? fpScale(c, 0.8 + d/80) : c;         // soot stain above the flame
  };
}
// a little stone mausoleum: pitched pediment roof (open sky above it), carved
// cross, pilasters and an arched iron door - or, for the variant, a sealed slab
function fpMausoleum(o){
  const stone = fpBricks({base:o.base, mc:fpScale(o.base,0.4), rows:6, cols:2, seed:o.seed, moss:0.3});
  const s = o.seed;
  return (x,y)=>{
    const ax = Math.abs(x-31.5);
    const roofY = 3 + ax*0.42;
    if (y < roofY) return null;
    const n = fpFbm(x,y,s+9);
    if (y < roofY+2.2) return fpScale(o.base, 1.25+n*0.25);              // lit roof edge
    if (y < roofY+6) return fpScale(o.base, 0.62+n*0.3);                  // roof slope
    if (y < 19) {
      // pediment with a carved cross
      if ((ax<1.6 && y>8 && y<17.5) || (Math.abs(y-11.5)<1.4 && ax<4.4)) return fpScale(o.base, 0.38+n*0.2);
      return fpScale(o.base, 0.95+n*0.3);
    }
    if (y < 23) return fpScale(o.base, y<20 ? 1.3 : (y>21.8 ? 0.5 : 0.85+n*0.2)); // cornice
    if (y > 58) return fpScale(o.base, y<59.2 ? 1.2 : 0.55+n*0.25);       // plinth
    // pilasters
    const px = Math.min(Math.abs(x-7), Math.abs(x-56));
    if (px < 3.5) return fpScale(o.base, (px<1 ? 1.25 : (px>2.6 ? 0.62 : 1.05)) * (0.85+n*0.3) * (y<25 ? 1.15 : 1));
    // doorway: an arch over a dark iron (or sealed stone) door
    const dx = x-31.5, archCy = 36;
    const inArch = ax < 10 && (y > archCy || Math.hypot(dx, y-archCy) < 10);
    const inFrame = ax < 12.5 && (y > archCy || Math.hypot(dx, y-archCy) < 12.5);
    if (inArch){
      if (o.sealed){
        const plaque = ax<6 && y>40 && y<48;
        if (plaque) return fpScale([150,142,120], (y<41||ax>5.2)?0.6:0.9+n*0.2);
        if (ax<1.2 && y>50 && y<57) return fpScale(o.base,0.4);
        return fpScale(o.base, 0.75+n*0.3);
      }
      let k = 0.26 + n*0.12;
      if (ax>0.6 && ax<1.4 && y>archCy-2) k = 0.12;                      // the gap between the two leaves
      if (Math.abs(y-40)<0.8 || Math.abs(y-52)<0.8) k = 0.42;             // iron straps
      if ((Math.abs(y-40)<1.3 || Math.abs(y-52)<1.3) && (Math.abs(ax-4)<1.1 || Math.abs(ax-8)<1.1)) k = 0.7; // rivets
      if (ax>2 && ax<3.4 && Math.abs(y-46)<1.4) k = 0.8;                  // ring pulls
      return fpScale([90,94,104], k);
    }
    if (inFrame) return fpScale(o.base, 1.15+n*0.2);
    return fpScale(stone(x,y), 1);
  };
}
// wrought-iron railings: spear-tipped bars on rails between stone posts,
// open above and between the bars so the misty field beyond shows through
function fpIronFence(){
  return (x,y)=>{
    const post = x<4 || x>=60;
    if (post){
      if (y < 30) return null;
      const lx = x<4 ? x : x-60;
      if (y < 32) return [150,146,138];
      return fpScale([112,108,100], (lx<1 ? 1.25 : lx>3 ? 0.6 : 0.9) * (0.8+fpFbm(x,y,5)*0.4));
    }
    const bx = (x-4) % 7, fromBar = Math.abs(bx-3.5);
    // spear tips
    if (y>=33 && y<38){ const w = (y-33)*0.45; if (fromBar < w) return [70,72,80]; return null; }
    if (y >= 38 && fromBar < 0.9) return fpScale([54,56,64], bx<3.5 ? 1.3 : 0.8);
    if ((y>=40 && y<42) || (y>=58 && y<60)) return fpScale([60,62,70], y===40||y===58 ? 1.3 : 0.85);
    // little scroll between the bars under the top rail
    if (y>=42 && y<46 && Math.abs(Math.hypot(bx-0, y-44)-2)<0.6) return [58,60,68];
    return null;
  };
}
function fpRuneWall(fn, col){
  return (x,y)=>{
    const d = Math.hypot(x-31.5, y-31.5), a = Math.atan2(y-31.5, x-31.5);
    const ring = d>13 && d<15.5;
    const spoke = d<13 && Math.abs(Math.sin(a*2.5))<0.12;
    if (ring || spoke) return [col[0], col[1], col[2], 190];
    return fn(x,y);
  };
}
function fpPit(fn){
  return (x,y)=>{
    const r = Math.hypot(x-31.5, y-31.5), jag = 19 + fpNoise(x,y,8,99)*7;
    if (r<jag) return fpScale([30,26,22], Math.pow(r/jag,3)*0.8);
    if (r<jag+2.5) return fpScale(fn(x,y), 0.5);
    return fn(x,y);
  };
}
function fpRuneFloor(fn){
  return fpRuneWall(fn, [196,130,255]);
}
function fpWater(o){
  const s = (o&&o.seed)||91;
  return (x,y)=>{
    const n = fpFbm(x,y,s), c = 1 - Math.abs(fpNoise(x,y,8,s+1)*2-1);
    const k = 0.5 + n*0.3 + Math.pow(c,6)*0.6;
    return [36*k, 92*k, 128*k, c>0.93 ? 40 : 0];
  };
}

// catacomb walls: dressed stone lined with two rows of burial niches, each
// holding a skull and bones (the GPU renderer cuts real niches instead - this
// painted version is for the classic renderer, and the plain stone around them)
function fpNicheWall(o){
  const stone = fpBricks({base:o.base, mc:fpScale(o.base,0.45), rows:5, cols:2, seed:o.seed, jitter:0.25, moss:0.12, mossCol:[92,96,70]});
  return (x,y)=>{
    const inCol = (x>=5 && x<29) || (x>=35 && x<59), row = y>=8 && y<26 ? 0 : (y>=33 && y<51 ? 1 : -1);
    if (!inCol || row<0) return stone(x,y);
    const lx = x<32 ? x-5 : x-35, ly = row ? y-33 : y-8, n = fpFbm(x,y,o.seed+4);
    let c = fpScale([34,30,26], 0.7+n*0.5);                                  // the dark of the niche
    const sx = lx-12, sy = ly-9, skull = (sx*sx)/30 + (sy*sy)/22 < 1;         // a skull lying in it
    if (skull){
      const eye = (Math.hypot(sx+2.5, sy+0.5) < 1.6) || (Math.hypot(sx-2.5, sy+0.5) < 1.6);
      c = eye ? [40,34,28] : fpScale([196,184,156], 0.72+n*0.35-(sy>2?0.2:0));
    } else if (ly>=14 && ly<16 && lx>2 && lx<22) c = fpScale([186,174,146], 0.7+n*0.3);   // a long bone beside it
    if (ly<1 || lx<1 || lx>=23) c = fpScale(c, 0.6);
    return c;
  };
}
// per-site look. Colors are albedo; the lighting pass decides how bright
// any of it actually ends up.
const FP_THEME_SPECS = {
  dungeon: {
    wall: fpBricks({base:[132,128,124], mc:[46,44,44], rows:4, cols:2, seed:11, jitter:0.35}),
    wall2: fpBricks({base:[124,124,118], mc:[42,42,40], rows:4, cols:2, seed:17, jitter:0.4, moss:0.3}),
    floor: fpBricks({base:[108,100,94], mc:[38,35,32], rows:2, cols:2, seed:12, mortar:3, stagger:false}),
    floor2: fpRock({base:[98,94,90], seed:14}),
    ceil: fpRock({base:[70,68,70], seed:13}),
  },
  castle: {
    wall: fpBricks({base:[172,150,118], mc:[72,62,50], rows:3, cols:2, seed:21, jitter:0.22}),
    wall2: fpBricks({base:[160,140,112], mc:[66,56,46], rows:3, cols:2, seed:27, jitter:0.3, moss:0.18}),
    floor: fpBricks({base:[138,122,106], mc:[60,52,44], rows:4, cols:4, seed:22, stagger:false}),
    floor2: fpBricks({base:[120,62,58], mc:[60,40,34], rows:4, cols:4, seed:24, stagger:false, jitter:0.15}),
    ceil: fpBeams(fpBricks({base:[112,78,50], mc:[40,26,16], rows:1, cols:4, seed:23, stagger:false})),
  },
  necro: {
    wall: fpBricks({base:[96,82,118], mc:[24,18,32], rows:4, cols:2, seed:31}),
    wall2: fpRuneWall(fpBricks({base:[92,78,112], mc:[24,18,32], rows:4, cols:2, seed:37}), [180,110,255]),
    floor: fpRock({base:[70,62,84], seed:32}),
    floor2: fpBricks({base:[74,64,88], mc:[22,18,28], rows:2, cols:2, seed:34, stagger:false}),
    ceil: fpRock({base:[46,40,58], seed:33}),
  },
  temple: {
    wall: fpBricks({base:[112,142,128], mc:[36,48,44], rows:3, cols:2, seed:41, moss:0.35}),
    wall2: fpBricks({base:[104,136,122], mc:[34,46,42], rows:3, cols:2, seed:47, moss:0.6}),
    floor: fpBricks({base:[96,116,110], mc:[30,40,38], rows:2, cols:2, seed:42, stagger:false, moss:0.25}),
    floor2: fpWater({seed:44}),
    ceil: fpRock({base:[60,74,70], seed:43}),
  },
  graveyard: {
    // no walls either: the plot is ringed by iron railings you can see through
    // and the solid blocks inside are free-standing mausoleums
    wall: fpMausoleum({base:[128,126,118], seed:51}),
    wall2: fpMausoleum({base:[118,118,110], seed:57, sealed:true}),
    fence: fpIronFence(),
    floor: fpGrass({base:[66,82,52], seed:54}),
    floor2: fpDirt({base:[98,84,64], seed:52}),
    // no ceiling - a graveyard is an open plot under a moonlit sky
    outdoor:true, yard:true, sky:[[6,9,22],[30,38,58]],
  },
  catacomb: {
    wall: fpNicheWall({base:[150,140,118], seed:151}),
    wall2: fpBricks({base:[146,136,114], mc:[60,54,44], rows:5, cols:2, seed:153, jitter:0.3, moss:0.1}),
    floor: fpBricks({base:[112,104,90], mc:[46,42,36], rows:2, cols:2, seed:152, stagger:false, mortar:3}),
    floor2: fpDirt({base:[104,92,74], seed:154}),
    ceil: fpRock({base:[82,76,66], seed:155}),
  },
  mine: {
    wall: fpBeams(fpRock({base:[136,104,78], seed:61})),
    wall2: fpRock({base:[128,98,74], seed:67, ore:true}),
    floor: fpDirt({base:[108,90,66], seed:62}),
    floor2: fpRock({base:[100,84,64], seed:64}),
    ceil: fpRock({base:[78,64,54], seed:63}),
  },
  lair: {
    wall: fpRock({base:[126,74,56], seed:81, lava:true}),
    wall2: fpRock({base:[118,68,52], seed:87}),
    floor: fpRock({base:[94,60,48], seed:82}),
    floor2: fpRock({base:[90,50,40], seed:84, lava:true}),
    ceil: fpRock({base:[66,42,34], seed:83}),
  },
  // roadside encounters - open sky, obstacles become hedges and boulders
  forest: { outdoor:true, sky:[[70,124,194],[198,222,234]],
    wall: fpHedge({base:[62,108,58], seed:71}), wall2: fpRock({base:[128,128,124], seed:72}),
    floor: fpGrass({base:[80,122,64], seed:73, flowers:true}), floor2: fpGrass({base:[74,114,58], seed:75}), edge: fpDirt({base:[116,96,68], seed:74}) },
  swamp: { outdoor:true, sky:[[86,102,96],[164,174,152]],
    wall: fpHedge({base:[72,92,54], seed:76}), wall2: fpRock({base:[96,100,86], seed:77}),
    floor: fpGrass({base:[74,86,52], seed:78}), floor2: fpWater({seed:79}), edge: fpDirt({base:[80,70,52], seed:80}) },
  desert: { outdoor:true, sky:[[92,148,210],[238,216,172]],
    wall: fpRock({base:[200,160,106], seed:85}), wall2: fpRock({base:[176,140,96], seed:86}),
    floor: fpSand({base:[216,184,130], seed:87}), floor2: fpSand({base:[206,176,124], seed:88}), edge: fpSand({base:[194,162,114], seed:89}) },
  tundra: { outdoor:true, sky:[[118,148,190],[222,232,242]],
    wall: fpRock({base:[180,200,216], seed:95}), wall2: fpRock({base:[150,160,170], seed:96}),
    floor: fpSnow({base:[226,234,244], seed:97}), floor2: fpSnow({base:[214,224,236], seed:98}), edge: fpSnow({base:[200,210,222], seed:99}) },
  sea: { outdoor:true, sky:[[68,118,180],[192,216,232]],
    wall: fpRock({base:[98,114,122], seed:101}), wall2: fpRock({base:[90,104,110], seed:102}),
    floor: fpBricks({base:[134,100,66], mc:[60,40,24], rows:4, cols:1, seed:103, jitter:0.2}), floor2: fpBricks({base:[126,94,62], mc:[56,38,22], rows:4, cols:1, seed:104}), edge: fpWater({seed:105}) },
};
// ---- sprites, shaded recipes, painted creatures and objects ----
const FP_GOLD_ART = [['e',-14,26,16,7],['e',12,28,17,7],['e',-2,20,15,6],['e',6,12,12,5],['e',-8,10,10,4],['d',-4,8,3,'#fff6c8'],['d',10,24,3,'#fff6c8']];
const FP_FLAME_ART = [['p',[0,-44, 16,-12, 12,16, 0,30, -12,16, -16,-12]], ['e',0,12,9,14], ['d',0,10,7,'#fff3c4']];
// renders a recipe once into its own canvas, cropped to the art's real
// bounds so a creature's feet land on the floor, plus black/white copies
// used to darken it by distance and flash it when it takes a hit
function fpBuildSprite(draw, fancy, soft){
  const S = fancy ? 256 : 160;
  const raw = document.createElement('canvas'); raw.width = raw.height = S;
  const rc = raw.getContext('2d');
  draw(rc, S);
  let minX=S, minY=S, maxX=-1, maxY=-1;
  try{
    const d = rc.getImageData(0,0,S,S).data;
    for (let y=0;y<S;y++) for (let x=0;x<S;x++) if (d[(y*S+x)*4+3]>8){
      if (x<minX) minX=x; if (x>maxX) maxX=x; if (y<minY) minY=y; if (y>maxY) maxY=y;
    }
  }catch(e){ minX=0; minY=0; maxX=S-1; maxY=S-1; }
  if (maxX<0){ minX=0; minY=0; maxX=S-1; maxY=S-1; }
  const pad = 3, w = maxX-minX+1+pad*2, h = maxY-minY+1+pad*2;
  const mk = ()=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; };
  const sil = mk(), sc = sil.getContext('2d');
  sc.drawImage(raw, minX-pad, minY-pad, w, h, 0, 0, w, h);
  sc.globalCompositeOperation = 'source-in'; sc.fillStyle = '#000'; sc.fillRect(0,0,w,h);
  const img = mk(), ic = img.getContext('2d');
  // dark outline so a creature reads against any wall, then the art itself,
  // then a top-lit/bottom-shaded wash for a bit of volume
  ic.globalAlpha = soft ? 0 : 0.85;
  if (!soft) for (const [ox,oy] of [[-2,0],[2,0],[0,-2],[0,2]]) ic.drawImage(sil, ox, oy);
  ic.globalAlpha = 1;
  ic.drawImage(raw, minX-pad, minY-pad, w, h, 0, 0, w, h);
  ic.globalCompositeOperation = 'source-atop';
  const gr = ic.createLinearGradient(0,0,0,h);
  gr.addColorStop(0,'rgba(255,255,255,0.22)'); gr.addColorStop(0.45,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(0,0,0,0.38)');
  ic.fillStyle = gr; ic.fillRect(0,0,w,h);
  if (fancy && !soft){
    // fine skin/fur grain, then a thin moonlit rim along the upper-left edge
    ic.globalAlpha = 0.16; ic.fillStyle = fpGrainPattern(ic); ic.fillRect(0,0,w,h); ic.globalAlpha = 1;
    const rim = mk(), rmc = rim.getContext('2d');
    rmc.drawImage(sil,0,0); rmc.globalCompositeOperation='source-in'; rmc.fillStyle='rgba(255,246,225,0.55)'; rmc.fillRect(0,0,w,h);
    rmc.globalCompositeOperation='destination-out'; rmc.drawImage(sil, 3, 3);
    ic.drawImage(rim,0,0);
  }
  ic.globalCompositeOperation = 'source-over';
  const shade = mk(), shc = shade.getContext('2d');
  shc.drawImage(img,0,0); shc.globalCompositeOperation='source-in'; shc.fillStyle='#000'; shc.fillRect(0,0,w,h);
  const wht = mk(), wc = wht.getContext('2d');
  wc.drawImage(img,0,0); wc.globalCompositeOperation='source-in'; wc.fillStyle='#fff'; wc.fillRect(0,0,w,h);
  return { img, shade, wht, aspect: w/h };
}
function fpSprite(recipe, color, glowEyes){
  let byR = FP.sprites.get(recipe);
  if (!byR){ byR = new Map(); FP.sprites.set(recipe, byR); }
  const key = color + (glowEyes ? '|g' : '');
  let e = byR.get(key);
  if (!e){ e = fpBuildSprite((c,S)=>drawMonsterArtShaded(c, S/2, S/2, S*0.92, recipe, color, glowEyes), true); byR.set(key, e); }
  return e;
}
function fpGrainPattern(c){
  if (!FP.grain){
    const g = document.createElement('canvas'); g.width = g.height = 64;
    const gc = g.getContext('2d'), im = gc.createImageData(64,64);
    for (let i=0;i<64*64;i++){
      const v = fpHash(i&63, i>>6, 21), dark = v<0.5;
      im.data[i*4] = im.data[i*4+1] = im.data[i*4+2] = dark ? 0 : 255;
      im.data[i*4+3] = Math.abs(v-0.5)*2*255*(fpHash(i&63, i>>6, 22)>0.55 ? 1 : 0.3);
    }
    gc.putImageData(im,0,0);
    FP.grain = g;
  }
  return c.createPattern(FP.grain, 'repeat');
}
// ---------- volumetric monster art ----------
// the same vector recipes drawMonsterArt paints flat, but every primitive
// gets lit like a solid form: ellipses and heads become shaded spheres,
// limbs become lit cylinders, bodies get a soft key light from the upper
// left and fall off into shadow, and eyes get a wet highlight (or an eerie
// glow on the undead)
function fpParseCol(c){
  if (c[0]==='#'){
    let h = c.slice(1); if (h.length===3) h = h.split('').map(x=>x+x).join('');
    const n = parseInt(h,16); return [(n>>16)&255,(n>>8)&255,n&255];
  }
  const m = c.match(/[\d.]+/g); return m ? [+m[0],+m[1],+m[2]] : [200,200,200];
}
function fpTone(rgb,k){
  return k>=0 ? `rgb(${rgb.map(v=>Math.round(v+(255-v)*k)).join(',')})`
              : `rgb(${rgb.map(v=>Math.round(v*(1+k))).join(',')})`;
}
function drawMonsterArtShaded(c, px, py, size, recipe, color, glowEyes){
  if (!recipe || !recipe.length) return;
  const base = fpParseCol(color);
  const hi = fpTone(base,0.42), mid = color, lo = fpTone(base,-0.58), deep = fpTone(base,-0.78);
  const s = size/100;
  c.save(); c.translate(px,py); c.scale(s,s);
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const seg of recipe){
    const k = seg[0];
    c.beginPath();
    if (k==='e' || k==='c'){
      const cx=seg[1], cy=seg[2], rx=seg[3], ry = k==='e' ? seg[4] : seg[3];
      const g = c.createRadialGradient(cx-rx*0.38, cy-ry*0.45, Math.min(rx,ry)*0.08, cx, cy, Math.max(rx,ry)*1.08);
      g.addColorStop(0,hi); g.addColorStop(0.5,mid); g.addColorStop(0.85,lo); g.addColorStop(1,deep);
      c.fillStyle = g;
      if (k==='e') c.ellipse(cx,cy,rx,ry,0,0,Math.PI*2); else c.arc(cx,cy,rx,0,Math.PI*2);
      c.fill();
    } else if (k==='r'){
      const x=seg[1], y=seg[2], w=seg[3], h=seg[4];
      const g = w<h ? c.createLinearGradient(x,0,x+w,0) : c.createLinearGradient(0,y,0,y+h);
      g.addColorStop(0,mid); g.addColorStop(0.3,hi); g.addColorStop(0.65,mid); g.addColorStop(1,deep);
      c.fillStyle = g; c.fillRect(x,y,w,h);
    } else if (k==='p'){
      const pts = seg[1];
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      for (let i=0;i<pts.length;i+=2){ x0=Math.min(x0,pts[i]); x1=Math.max(x1,pts[i]); y0=Math.min(y0,pts[i+1]); y1=Math.max(y1,pts[i+1]); }
      const w=x1-x0, h=y1-y0;
      const g = c.createRadialGradient(x0+w*0.32, y0+h*0.25, 1, x0+w*0.5, y0+h*0.5, Math.max(w,h)*0.85);
      g.addColorStop(0,hi); g.addColorStop(0.5,mid); g.addColorStop(1,deep);
      c.fillStyle = g;
      c.moveTo(pts[0],pts[1]); for (let i=2;i<pts.length;i+=2) c.lineTo(pts[i],pts[i+1]); c.closePath(); c.fill();
    } else if (k==='l' || k==='q'){
      const lw = (k==='l' ? seg[5] : seg[7]) || 3;
      const path = ()=>{ c.beginPath(); c.moveTo(seg[1],seg[2]); if (k==='l') c.lineTo(seg[3],seg[4]); else c.quadraticCurveTo(seg[3],seg[4],seg[5],seg[6]); };
      // a lit tube: dark core outline, body, then a narrow highlight
      path(); c.strokeStyle = deep; c.lineWidth = lw*1.2; c.stroke();
      path(); c.strokeStyle = mid; c.lineWidth = lw*0.9; c.stroke();
      c.save(); c.translate(-lw*0.18,-lw*0.2);
      path(); c.strokeStyle = hi; c.lineWidth = lw*0.32; c.stroke();
      c.restore();
    } else if (k==='d'){
      const cx=seg[1], cy=seg[2], r=seg[3], fixed = seg[4];
      const isEye = !fixed || fixed==='#1a1a1a' || fixed==='#0a0a0a';
      if (isEye && glowEyes){
        const g = c.createRadialGradient(cx,cy,0,cx,cy,r*2.6);
        g.addColorStop(0,'rgba(170,255,240,1)'); g.addColorStop(0.35,'rgba(90,230,210,0.85)'); g.addColorStop(1,'rgba(40,200,180,0)');
        c.fillStyle = g; c.arc(cx,cy,r*2.6,0,Math.PI*2); c.fill();
      } else {
        const fc = fixed || '#141210';
        c.fillStyle = fc; c.arc(cx,cy,r,0,Math.PI*2); c.fill();
        if (isEye){
          c.beginPath(); c.fillStyle = 'rgba(255,255,255,0.9)';
          c.arc(cx-r*0.32, cy-r*0.34, Math.max(0.6, r*0.34), 0, Math.PI*2); c.fill();
        }
      }
    }
  }
  c.restore();
}
function fpGlyphSprite(ch, color){
  const key = ch+'|'+color;
  let e = FP.glyphs.get(key);
  if (!e){
    e = fpBuildSprite((c,S)=>{
      c.fillStyle = color; c.textAlign='center'; c.textBaseline='middle';
      c.font = `700 ${Math.round(S*0.8)}px 'JetBrains Mono', 'DepthcrawlCardSuits', monospace`;
      c.fillText(ch, S/2, S/2);
    });
    FP.glyphs.set(key, e);
  }
  return e;
}
function udCurve(c, cmds){
  c.beginPath();
  for (const k of cmds){
    const t = k[0];
    if (t==='M') c.moveTo(k[1],k[2]);
    else if (t==='L') c.lineTo(k[1],k[2]);
    else if (t==='Q') c.quadraticCurveTo(k[1],k[2],k[3],k[4]);
    else if (t==='C') c.bezierCurveTo(k[1],k[2],k[3],k[4],k[5],k[6]);
    else if (t==='Z') c.closePath();
  }
}
function udLin(c,x0,y0,x1,y1,stops){ const g=c.createLinearGradient(x0,y0,x1,y1); for (const [o,col] of stops) g.addColorStop(o,col); return g; }
function udRad(c,x,y,r,stops,fx,fy){ const g=c.createRadialGradient(fx!==undefined?fx:x, fy!==undefined?fy:y, 0, x, y, r); for (const [o,col] of stops) g.addColorStop(o,col); return g; }
function udGlow(c,x,y,r,rgb,a){
  c.save(); c.globalCompositeOperation='lighter';
  c.fillStyle = udRad(c,x,y,r,[[0,`rgba(${rgb},${a})`],[0.4,`rgba(${rgb},${a*0.45})`],[1,`rgba(${rgb},0)`]]);
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); c.restore();
}
// a pair of eyes: dark sockets, then either a wet glint or a burning glow
function udEyes(c, x, y, gap, r, glow){
  for (const s of [-1,1]){
    c.fillStyle = '#0b0806'; c.beginPath(); c.ellipse(x+s*gap, y, r*1.25, r, 0, 0, Math.PI*2); c.fill();
    if (glow){
      c.fillStyle = `rgb(${glow})`; c.beginPath(); c.arc(x+s*gap, y, r*0.55, 0, Math.PI*2); c.fill();
      udGlow(c, x+s*gap, y, r*3.2, glow, 0.9);
    }
  }
}
function udBone(c,x1,y1,x2,y2,w,bone,shade){
  c.lineCap='round';
  c.strokeStyle=shade; c.lineWidth=w*1.25; c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke();
  c.strokeStyle=bone; c.lineWidth=w*0.8; c.beginPath(); c.moveTo(x1-0.3,y1-0.3); c.lineTo(x2-0.3,y2-0.3); c.stroke();
  for (const [x,y] of [[x1,y1],[x2,y2]]){
    c.fillStyle=shade; c.beginPath(); c.arc(x,y,w*0.85,0,Math.PI*2); c.fill();
    c.fillStyle=bone; c.beginPath(); c.arc(x-0.3,y-0.3,w*0.62,0,Math.PI*2); c.fill();
  }
}
function udSkull(c, x, y, s, o){
  const bone = o.bone||'#ddd5bf', shade = o.shade||'#8a7f66';
  // cranium and cheekbones
  c.fillStyle = udRad(c, x, y, s*1.2, [[0,'#f4efe0'],[0.55,bone],[1,shade]], x-s*0.35, y-s*0.5);
  udCurve(c, [['M',x-s,y-s*0.1],['C',x-s*1.05,y-s*1.25,x+s*1.05,y-s*1.25,x+s,y-s*0.1],['Q',x+s*0.95,y+s*0.45,x+s*0.6,y+s*0.55],
    ['L',x+s*0.5,y+s*0.95],['L',x-s*0.5,y+s*0.95],['L',x-s*0.6,y+s*0.55],['Q',x-s*0.95,y+s*0.45,x-s,y-s*0.1],['Z']]);
  c.fill();
  c.strokeStyle='rgba(60,50,35,0.55)'; c.lineWidth=0.5; c.stroke();
  // temple crack
  c.strokeStyle='rgba(60,45,30,0.6)'; c.lineWidth=0.45;
  c.beginPath(); c.moveTo(x+s*0.3,y-s*0.95); c.lineTo(x+s*0.45,y-s*0.6); c.lineTo(x+s*0.35,y-s*0.4); c.stroke();
  udEyes(c, x, y+s*0.08, s*0.4, s*0.24, o.eyes);
  // nasal cavity
  c.fillStyle='#120d08'; udCurve(c,[['M',x,y+s*0.3],['L',x-s*0.12,y+s*0.55],['L',x+s*0.12,y+s*0.55],['Z']]); c.fill();
  // teeth
  c.fillStyle='#efe8d4'; c.fillRect(x-s*0.42, y+s*0.62, s*0.84, s*0.24);
  c.strokeStyle='#3a2e20'; c.lineWidth=0.35;
  for (let i=-3;i<=3;i++){ c.beginPath(); c.moveTo(x+i*s*0.12, y+s*0.62); c.lineTo(x+i*s*0.12, y+s*0.86); c.stroke(); }
  c.beginPath(); c.moveTo(x-s*0.42,y+s*0.74); c.lineTo(x+s*0.42,y+s*0.74); c.stroke();
}
// a shaded blade held at an angle
function udSword(c, hx, hy, ang, len, o){
  c.save(); c.translate(hx,hy); c.rotate(ang);
  const w = o.w||2.6;
  c.fillStyle = udLin(c,-w,0,w,0,[[0,o.dark||'#50575d'],[0.45,o.light||'#dfe5e8'],[0.55,o.mid||'#a9b2b8'],[1,o.dark||'#50575d']]);
  udCurve(c,[['M',-w,-3],['L',-w,-len*0.88],['L',0,-len],['L',w,-len*0.88],['L',w,-3],['Z']]); c.fill();
  if (o.rust){ c.fillStyle='rgba(120,60,20,0.45)'; for (let i=0;i<5;i++){ c.beginPath(); c.arc((i%2?1:-1)*w*0.4, -len*(0.2+i*0.14), w*0.55, 0, Math.PI*2); c.fill(); } }
  c.fillStyle = o.guard||'#6b5534'; c.fillRect(-w*3,-4,w*6,2.4);
  c.fillStyle = '#3b2a1a'; c.fillRect(-w*0.6,-2,w*1.2,7);
  c.fillStyle = o.guard||'#6b5534'; c.beginPath(); c.arc(0,5.8,w*0.9,0,Math.PI*2); c.fill();
  c.restore();
}
function udHand(c, x, y, ang, len, col, shade){
  c.save(); c.translate(x,y); c.rotate(ang); c.lineCap='round';
  for (let i=-1.5;i<=1.5;i++){
    c.strokeStyle=shade; c.lineWidth=1.3; c.beginPath(); c.moveTo(i*1.2,0); c.quadraticCurveTo(i*1.8,len*0.6,i*1.5+0.8,len); c.stroke();
    c.strokeStyle=col; c.lineWidth=0.7; c.beginPath(); c.moveTo(i*1.2,0); c.quadraticCurveTo(i*1.8,len*0.6,i*1.5+0.8,len); c.stroke();
  }
  c.restore();
}

// ---- skeleton / skeletal warrior / skeletal knight ----
function udPaintSkeleton(c, o){
  const bone='#ddd5bf', shade='#7e735c';
  // legs
  for (const s of [-1,1]){
    udBone(c, s*6, 6, s*8, 26, 2.6, bone, shade);
    udBone(c, s*8, 27, s*9, 45, 2.2, bone, shade);
    c.fillStyle=shade; c.beginPath(); c.ellipse(s*10.5, 47.5, 4.2, 2, 0, 0, Math.PI*2); c.fill();
    c.fillStyle=bone; c.beginPath(); c.ellipse(s*10.2, 47, 3.4, 1.4, 0, 0, Math.PI*2); c.fill();
  }
  // pelvis
  c.fillStyle = udRad(c,0,4,12,[[0,'#efe8d5'],[1,shade]],-3,1);
  udCurve(c,[['M',-11,0],['Q',-12,8,-5,10],['L',0,7],['L',5,10],['Q',12,8,11,0],['Q',0,4,-11,0],['Z']]); c.fill();
  c.fillStyle='#1a140d'; c.beginPath(); c.ellipse(-5,5,2,2.4,0,0,Math.PI*2); c.ellipse(5,5,2,2.4,0,0,Math.PI*2); c.fill();
  // spine
  for (let y=-24; y<=2; y+=3.2){ c.fillStyle=shade; c.fillRect(-1.8,y,3.6,2.6); c.fillStyle=bone; c.fillRect(-1.4,y+0.2,2.8,1.8); }
  // ribcage
  c.lineCap='round';
  for (let i=0;i<6;i++){
    const y = -21 + i*3.4, wdt = 11 - Math.abs(i-2)*1.1;
    for (const s of [-1,1]){
      c.strokeStyle=shade; c.lineWidth=2.1; c.beginPath(); c.moveTo(0,y); c.quadraticCurveTo(s*wdt*1.15, y-1.5, s*wdt*0.75, y+4); c.stroke();
      c.strokeStyle=bone; c.lineWidth=1.3; c.beginPath(); c.moveTo(0,y-0.3); c.quadraticCurveTo(s*wdt*1.15, y-1.8, s*wdt*0.75, y+3.6); c.stroke();
    }
  }
  c.fillStyle=bone; c.fillRect(-1.3,-22,2.6,14);
  // collarbones and arms
  udBone(c,-13,-24,13,-24,1.8,bone,shade);
  udBone(c,-14,-23,-18,-6,2.2,bone,shade);
  udBone(c,-18,-6,-17,10,1.8,bone,shade);
  udHand(c,-17,11,0.1,6,bone,shade);
  if (o.shield){
    c.fillStyle = udLin(c,-30,-10,-12,14,[[0,'#6d6f6c'],[0.5,'#4a4c49'],[1,'#2c2d2b']]);
    udCurve(c,[['M',-29,-10],['L',-13,-10],['L',-13,4],['Q',-14,14,-21,17],['Q',-28,14,-29,4],['Z']]); c.fill();
    c.strokeStyle='#8c7a4a'; c.lineWidth=1.2; c.stroke();
    c.strokeStyle='rgba(20,20,20,0.6)'; c.lineWidth=0.6; c.beginPath(); c.moveTo(-24,-6); c.lineTo(-18,6); c.moveTo(-26,2); c.lineTo(-20,-4); c.stroke();
  }
  // weapon arm raised
  udBone(c,14,-23,20,-14,2.2,bone,shade);
  udBone(c,20,-14,23,-25,1.8,bone,shade);
  udSword(c, 23.5, -25, 0.55, 27, {rust:true, w:2.2});
  // skull
  udSkull(c, 0, -35, 8.6, {bone, shade, eyes: o.eyes});
  if (o.helm){
    c.fillStyle = udLin(c,-10,-48,10,-36,[[0,'#8d9092'],[0.5,'#5c5f61'],[1,'#303234']]);
    udCurve(c,[['M',-10,-37],['C',-11,-50,11,-50,10,-37],['L',7,-38],['L',-7,-38],['Z']]); c.fill();
    c.fillStyle='#3d4042'; c.fillRect(-1.2,-45,2.4,11);
    c.strokeStyle='rgba(200,200,200,0.35)'; c.lineWidth=0.6; c.beginPath(); c.arc(0,-40,7.5,-2.6,-1.2); c.stroke();
  }
  if (o.armor){
    c.fillStyle = udLin(c,-12,-22,12,-4,[[0,'#7a7d7f'],[0.5,'#4b4e50'],[1,'#27292b']]);
    udCurve(c,[['M',-12,-23],['L',12,-23],['L',10,-9],['Q',0,-5,-10,-9],['Z']]); c.fill();
    c.fillStyle='rgba(110,55,20,0.4)'; c.beginPath(); c.arc(5,-14,2.5,0,Math.PI*2); c.arc(-6,-18,1.8,0,Math.PI*2); c.fill();
  }
}

// ---- zombies: shambling rotten corpses ----
function udPaintZombie(c, o){
  const skin=o.skin||'#7f8f6a', skinD=o.skinD||'#3f4a33', cloth=o.cloth||'#4c4033', clothD=o.clothD||'#241d15';
  // legs in torn trousers
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*9,8,s*3,8,[[0,clothD],[0.5,cloth],[1,clothD]]);
    udCurve(c,[['M',s*2,6],['L',s*11,6],['L',s*(10+ (s>0?1:0)),44],['L',s*4,44],['Z']]); c.fill();
    c.fillStyle=skinD; c.fillRect(s>0?4:-10,40,6,4);
    c.fillStyle='#2a2119'; c.beginPath(); c.ellipse(s*7.5, 47, 5.5, 2.6, 0, 0, Math.PI*2); c.fill();
  }
  c.fillStyle='rgba(20,15,10,0.5)'; c.beginPath(); c.moveTo(-9,30); c.lineTo(-5,36); c.lineTo(-10,38); c.fill();
  // torso in a ragged shirt
  c.fillStyle = udLin(c,-14,0,14,0,[[0,clothD],[0.35,cloth],[0.7,cloth],[1,clothD]]);
  udCurve(c,[['M',-13,-24],['Q',0,-27,13,-24],['L',12,8],['L',8,5],['L',5,9],['L',1,6],['L',-3,10],['L',-7,6],['L',-12,9],['Z']]); c.fill();
  // rotten flesh showing through a tear, with ribs
  c.fillStyle = udRad(c,4,-10,8,[[0,'#9a5c4c'],[0.6,'#6e3a2e'],[1,'#3a1d16']]);
  udCurve(c,[['M',-1,-17],['Q',8,-19,9,-11],['Q',8,-2,1,-3],['Q',-3,-10,-1,-17],['Z']]); c.fill();
  c.strokeStyle='#d8ccb0'; c.lineWidth=0.9; c.lineCap='round';
  for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(1,-15+i*4); c.quadraticCurveTo(5,-16+i*4,8,-13+i*4); c.stroke(); }
  // blood and grime
  c.fillStyle='rgba(90,20,15,0.55)'; c.beginPath(); c.ellipse(-6,-6,3,5,0.3,0,Math.PI*2); c.fill();
  // arms reaching forward
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*12,-22,s*20,-8,[[0,skin],[1,skinD]]);
    udCurve(c,[['M',s*11,-23],['Q',s*19,-22,s*21,-13],['L',s*19,-4],['L',s*15,-6],['Q',s*14,-14,s*10,-15],['Z']]); c.fill();
    c.fillStyle=cloth; udCurve(c,[['M',s*11,-24],['Q',s*18,-23,s*19,-16],['L',s*14,-15],['Z']]); c.fill();
    udHand(c, s*18, -5, s*0.25, 7, skin, skinD);
  }
  // head lolling to one side
  c.save(); c.translate(-1.5,-33); c.rotate(-0.18);
  c.fillStyle = skinD; c.fillRect(-3,4,6,6);
  c.fillStyle = udRad(c,0,0,10,[[0,o.skinL||'#a3b08a'],[0.6,skin],[1,skinD]],-3,-4);
  udCurve(c,[['M',-7,-6],['C',-8,-12,8,-12,7,-6],['Q',8,2,5,7],['Q',0,10,-5,7],['Q',-8,2,-7,-6],['Z']]); c.fill();
  // stringy hair
  c.strokeStyle=o.hair||'#2b261d'; c.lineWidth=0.7;
  for (let i=-5;i<=5;i+=1.6){ c.beginPath(); c.moveTo(i,-9); c.quadraticCurveTo(i*1.3,-4,i*1.4+(i>0?1:-1),1); c.stroke(); }
  udEyes(c, 0, -2, 3, 1.5, o.eyes);
  // slack jaw
  c.fillStyle='#1b0f0b'; c.beginPath(); c.ellipse(0.5,4.2,2.6,1.8,0,0,Math.PI*2); c.fill();
  c.fillStyle='#cfc4a8'; c.fillRect(-1.5,2.7,3.5,0.8);
  c.restore();
  if (o.weed){
    c.strokeStyle='#2f5a3a'; c.lineWidth=1.2;
    for (const [x,y,l] of [[-9,-22,14],[8,-2,12],[-5,-40,10],[12,-18,9]]){ c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+3,y+l*0.5,x-1,y+l); c.stroke(); }
    c.fillStyle='rgba(120,180,200,0.5)'; for (const [x,y] of [[-4,-20],[6,12],[-12,20]]){ c.beginPath(); c.ellipse(x,y,0.8,1.4,0,0,Math.PI*2); c.fill(); }
  }
  if (o.moss){
    c.fillStyle='rgba(70,95,40,0.75)';
    for (const [x,y,r] of [[-10,-20,3],[9,-18,2.5],[-3,-42,3],[6,20,3],[-8,30,2.5]]){ c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); }
  }
  if (o.crown){
    c.fillStyle = udLin(c,-8,-50,8,-42,[[0,'#f1d27a'],[1,'#8a6a22']]);
    udCurve(c,[['M',-8,-42],['L',-8,-48],['L',-5,-45],['L',-2,-50],['L',1,-45],['L',4,-50],['L',6,-45],['L',8,-48],['L',8,-42],['Z']]); c.fill();
    c.fillStyle='rgba(150,190,80,0.8)'; for (const [x,y,r] of [[-12,-14,3.2],[11,-6,2.6],[-9,4,2.2],[13,-20,2]]){ c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); c.fillStyle='rgba(210,230,140,0.8)'; c.beginPath(); c.arc(x-r*0.3,y-r*0.3,r*0.35,0,Math.PI*2); c.fill(); c.fillStyle='rgba(150,190,80,0.8)'; }
  }
}

// ---- ghouls / ghasts: hunched, starved flesh-eaters with long claws ----
function udPaintGhoul(c, o){
  const skin=o.skin||'#8e8aa0', skinD=o.skinD||'#433e55', skinL=o.skinL||'#bdb8cc';
  // crouched legs
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*4,10,s*16,40,[[0,skin],[1,skinD]]);
    udCurve(c,[['M',s*4,8],['Q',s*18,14,s*17,28],['L',s*12,46],['L',s*7,46],['L',s*10,30],['Q',s*6,22,s*2,18],['Z']]); c.fill();
    c.fillStyle=skinD; c.beginPath(); c.ellipse(s*11,47.5,5,2,0,0,Math.PI*2); c.fill();
    c.strokeStyle='#1a1510'; c.lineWidth=0.8; for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(s*(8+i*2.2),48); c.lineTo(s*(8.5+i*2.4),49.8); c.stroke(); }
  }
  c.fillStyle='#2e2618'; udCurve(c,[['M',-7,4],['L',7,4],['L',5,14],['L',-5,14],['Z']]); c.fill();
  // hunched, emaciated torso leaning forward
  c.fillStyle = udRad(c,0,-8,20,[[0,skinL],[0.55,skin],[1,skinD]],-4,-14);
  udCurve(c,[['M',-13,-18],['Q',0,-26,13,-18],['Q',15,-4,8,8],['Q',0,11,-8,8],['Q',-15,-4,-13,-18],['Z']]); c.fill();
  c.strokeStyle='rgba(40,34,52,0.65)'; c.lineWidth=0.9;
  for (let i=0;i<4;i++){ for (const s of [-1,1]){ c.beginPath(); c.moveTo(s*2,-13+i*4); c.quadraticCurveTo(s*8,-15+i*4,s*11,-10+i*4); c.stroke(); } }
  c.beginPath(); c.moveTo(0,-16); c.lineTo(0,4); c.stroke();
  // long dangling arms with hooked claws
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*12,-18,s*22,20,[[0,skin],[1,skinD]]);
    udCurve(c,[['M',s*11,-19],['Q',s*23,-14,s*22,4],['L',s*23,24],['L',s*19,24],['L',s*17,6],['Q',s*16,-8,s*10,-12],['Z']]); c.fill();
    c.strokeStyle='#e6ddc8'; c.lineWidth=1; c.lineCap='round';
    for (let i=0;i<4;i++){ c.beginPath(); c.moveTo(s*(18.5+i*1.4),24); c.quadraticCurveTo(s*(19+i*1.6),31,s*(16.5+i*1.5),34); c.stroke(); }
  }
  // gaunt head thrust forward: pointed ears, sunken cheeks, long teeth
  const hx=0, hy=-27;
  for (const s of [-1,1]){ c.fillStyle=skinD; udCurve(c,[['M',hx+s*6,hy-4],['L',hx+s*13,hy-11],['L',hx+s*7,hy+1],['Z']]); c.fill(); }
  c.fillStyle = udRad(c,hx,hy,10,[[0,skinL],[0.6,skin],[1,skinD]],hx-3,hy-5);
  udCurve(c,[['M',hx-7,hy-5],['C',hx-7,hy-13,hx+7,hy-13,hx+7,hy-5],['Q',hx+7,hy+3,hx+3,hy+8],['L',hx-3,hy+8],['Q',hx-7,hy+3,hx-7,hy-5],['Z']]); c.fill();
  c.fillStyle='rgba(40,30,50,0.45)'; c.beginPath(); c.ellipse(hx-4,hy+2,1.5,3,0,0,Math.PI*2); c.ellipse(hx+4,hy+2,1.5,3,0,0,Math.PI*2); c.fill();
  udEyes(c, hx, hy-3, 3.1, 1.5, o.eyes||'255,210,90');
  c.fillStyle='#1a0707'; c.beginPath(); c.ellipse(hx,hy+5,3.4,2.3,0,0,Math.PI*2); c.fill();
  c.fillStyle='#efe6cf'; for (let i=-2;i<=2;i++){ udCurve(c,[['M',hx+i*1.3-0.5,hy+3.2],['L',hx+i*1.3+0.5,hy+3.2],['L',hx+i*1.3,hy+5.4],['Z']]); c.fill(); }
  if (o.scars){ c.strokeStyle='rgba(120,20,20,0.8)'; c.lineWidth=0.8; c.beginPath(); c.moveTo(-9,-14); c.lineTo(-2,-4); c.moveTo(4,-16); c.lineTo(10,-8); c.stroke(); }
  if (o.drool){ c.fillStyle='rgba(120,160,60,0.7)'; c.beginPath(); c.ellipse(hx+1,hy+10,0.9,2.6,0,0,Math.PI*2); c.fill(); }
}

// ---- wights / revenants: armored corpses that still remember their war ----
function udPaintWight(c, o){
  const skin=o.skin||'#8f8a78', skinD=o.skinD||'#3d3a31', mail='#5d6264', mailD='#2a2d2f';
  // tattered cloak behind
  c.fillStyle = udLin(c,-18,-24,18,46,[[0,o.cloak||'#2c3036'],[1,'#121417']]);
  udCurve(c,[['M',-13,-24],['L',13,-24],['L',19,40],['L',14,34],['L',10,44],['L',5,37],['L',0,46],['L',-5,37],['L',-10,44],['L',-14,34],['L',-19,40],['Z']]); c.fill();
  // legs in greaves
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*3,0,s*11,0,[[0,mailD],[0.5,mail],[1,mailD]]);
    c.fillRect(s>0?2.5:-10.5, 6, 8, 38);
    c.fillStyle='#1b1c1d'; c.beginPath(); c.ellipse(s*7,47,5.5,2.4,0,0,Math.PI*2); c.fill();
  }
  // chainmail hauberk
  c.fillStyle = udLin(c,-14,0,14,0,[[0,mailD],[0.4,mail],[0.6,mail],[1,mailD]]);
  udCurve(c,[['M',-14,-25],['L',14,-25],['L',13,12],['L',-13,12],['Z']]); c.fill();
  c.strokeStyle='rgba(15,15,15,0.45)'; c.lineWidth=0.4;
  for (let y=-23;y<12;y+=2){ c.beginPath(); for (let x=-13;x<13;x+=2){ c.moveTo(x,y); c.arc(x+1,y,1,Math.PI,0,true); } c.stroke(); }
  c.fillStyle='#3b2a1c'; c.fillRect(-14,2,28,3); c.fillStyle='#8a7442'; c.fillRect(-2,1.5,4,4);
  c.fillStyle='rgba(120,70,30,0.35)'; c.beginPath(); c.arc(-6,-12,3,0,Math.PI*2); c.arc(7,-2,2.4,0,Math.PI*2); c.fill();
  // pauldrons
  for (const s of [-1,1]){
    c.fillStyle = udRad(c,s*14,-24,7,[[0,'#8e9496'],[1,'#303436']],s*12,-27);
    c.beginPath(); c.ellipse(s*14,-23,7,4.5,0,Math.PI,0); c.fill();
  }
  // withered arms: one gripping the weapon, one clawing
  c.fillStyle = udLin(c,-20,-20,-14,10,[[0,skin],[1,skinD]]);
  udCurve(c,[['M',-17,-21],['Q',-22,-8,-19,6],['L',-16,6],['Q',-17,-8,-13,-19],['Z']]); c.fill();
  udHand(c,-17.5,6,0.15,6,skin,skinD);
  c.fillStyle = udLin(c,14,-20,20,-2,[[0,skin],[1,skinD]]);
  udCurve(c,[['M',13,-21],['Q',21,-14,20,-3],['L',16,-4],['Q',16,-12,12,-17],['Z']]); c.fill();
  if (o.axe){
    c.save(); c.translate(18,-4); c.rotate(-0.35);
    c.fillStyle='#4a3524'; c.fillRect(-1.2,-34,2.4,42);
    c.fillStyle = udLin(c,0,-40,18,-18,[[0,'#dfe4e6'],[0.5,'#8e969b'],[1,'#3d4347']]);
    udCurve(c,[['M',1,-36],['Q',9,-40,15,-44],['Q',21,-30,15,-14],['Q',9,-19,1,-21],['Z']]); c.fill();
    c.strokeStyle='rgba(255,255,255,0.7)'; c.lineWidth=0.6; c.beginPath(); c.moveTo(15,-43); c.quadraticCurveTo(20.5,-30,15,-15); c.stroke();
    c.fillStyle='#2c2f33'; c.fillRect(-2,-37,4,17);
    c.fillStyle='rgba(110,20,15,0.65)'; c.beginPath(); c.arc(14,-24,2.2,0,Math.PI*2); c.arc(16,-32,1.4,0,Math.PI*2); c.fill();
    c.restore();
  } else udSword(c, 18, -4, 0.25, 36, {w:2.4, dark:'#3c4247', light:'#c7cfd4', mid:'#8a949a'});
  // desiccated head, drawn-back lips, burning eyes
  const hy=-35;
  c.fillStyle=skinD; c.fillRect(-3,hy+6,6,5);
  c.fillStyle = udRad(c,0,hy,9,[[0,'#b6ae98'],[0.6,skin],[1,skinD]],-3,hy-4);
  udCurve(c,[['M',-7,hy-4],['C',-7,hy-12,7,hy-12,7,hy-4],['Q',7,hy+4,3,hy+8],['L',-3,hy+8],['Q',-7,hy+4,-7,hy-4],['Z']]); c.fill();
  c.fillStyle='rgba(30,25,20,0.5)'; c.beginPath(); c.ellipse(-4,hy+2,1.4,2.6,0,0,Math.PI*2); c.ellipse(4,hy+2,1.4,2.6,0,0,Math.PI*2); c.fill();
  udEyes(c, 0, hy-2, 3, 1.5, o.eyes||'140,210,255');
  c.fillStyle='#1b120c'; c.fillRect(-3,hy+4,6,2.2);
  c.fillStyle='#d8cdb2'; for (let i=-2;i<=2;i++) c.fillRect(i*1.2-0.4,hy+4,0.8,1.2);
  c.strokeStyle='#cfcac0'; c.lineWidth=0.5;
  for (let i=-6;i<=6;i+=1.5){ c.beginPath(); c.moveTo(i,hy-9); c.quadraticCurveTo(i*1.4,hy-2,i*1.6,hy+6); c.stroke(); }
  if (o.helm){
    c.fillStyle = udLin(c,-9,hy-12,9,hy-4,[[0,'#7c8284'],[1,'#2c3032']]);
    udCurve(c,[['M',-8.5,hy-3],['C',-9,hy-14,9,hy-14,8.5,hy-3],['Z']]); c.fill();
    c.fillStyle='#9a8452'; c.fillRect(-8.6,hy-4,17.2,1.4);
  }
}

// ---- spirits: wraiths, specters, shadows, banshees ----
function udPaintSpirit(c, o){
  const body=o.body||'45,52,68', edge=o.edge||'120,140,170';
  // wispy lower body trailing away into nothing
  c.fillStyle = udLin(c,0,-10,0,48,[[0,`rgba(${body},0.95)`],[0.55,`rgba(${body},0.6)`],[1,`rgba(${body},0)`]]);
  udCurve(c,[['M',-14,-22],['Q',-22,6,-16,22],['Q',-19,34,-12,46],['Q',-8,36,-5,44],['Q',-1,34,2,47],['Q',5,35,9,43],['Q',12,33,17,44],['Q',21,26,17,10],['Q',21,-8,14,-22],['Z']]);
  c.fill();
  // flowing robe folds
  c.strokeStyle=`rgba(${edge},0.35)`; c.lineWidth=0.9;
  for (const x of [-9,-4,2,8]){ c.beginPath(); c.moveTo(x,-14); c.quadraticCurveTo(x+(x>0?3:-3),10,x+(x>0?2:-2),32); c.stroke(); }
  // arms outstretched with long spectral claws
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*12,-20,s*30,0,[[0,`rgba(${body},0.95)`],[1,`rgba(${body},0.55)`]]);
    udCurve(c,[['M',s*11,-22],['Q',s*26,-20,s*30,-6],['L',s*25,-3],['Q',s*21,-12,s*11,-12],['Z']]); c.fill();
    if (!o.noHands) udHand(c, s*28, -4, s*0.55, 8, `rgba(${o.hand||'200,210,225'},0.9)`, `rgba(${body},0.8)`);
  }
  if (o.sword) udSword(c, 27, -6, 0.3, 30, {w:2.2, dark:'#1c2230', light:'#9fb3d6', mid:'#5a6a8a'});
  // hood (or wild hair for a banshee) around a face of darkness
  if (o.hair){
    c.fillStyle = udLin(c,0,-48,0,-4,[[0,`rgba(${o.hair},0.95)`],[1,`rgba(${o.hair},0)`]]);
    udCurve(c,[['M',-9,-44],['Q',-20,-36,-18,-10],['Q',-12,-20,-10,-30],['L',10,-30],['Q',12,-20,18,-10],['Q',20,-36,9,-44],['Q',0,-50,-9,-44],['Z']]); c.fill();
    c.fillStyle = udRad(c,0,-34,9,[[0,'rgba(236,240,248,0.98)'],[0.7,'rgba(190,200,220,0.95)'],[1,'rgba(120,130,160,0.9)']],-2,-38);
    udCurve(c,[['M',-6,-40],['C',-7,-46,7,-46,6,-40],['Q',7,-30,0,-25],['Q',-7,-30,-6,-40],['Z']]); c.fill();
    udEyes(c, 0, -36, 2.6, 1.3, o.eyes||'170,220,255');
    c.fillStyle='#0c0a10'; c.beginPath(); c.ellipse(0,-30,1.8,2.8,0,0,Math.PI*2); c.fill();
  } else {
    c.fillStyle = udLin(c,-12,-48,12,-24,[[0,`rgba(${edge},0.95)`],[0.4,`rgba(${body},1)`],[1,`rgba(${body},0.95)`]]);
    udCurve(c,[['M',-12,-22],['Q',-14,-40,0,-49],['Q',14,-40,12,-22],['Q',0,-26,-12,-22],['Z']]); c.fill();
    c.fillStyle = udRad(c,0,-33,9,[[0,'#000'],[0.8,'#05060a'],[1,'rgba(5,6,10,0)']]);
    c.beginPath(); c.ellipse(0,-33,7,9,0,0,Math.PI*2); c.fill();
    udEyes(c, 0, -34, 2.8, 1.4, o.eyes||'150,220,255');
  }
  if (o.crown){
    c.fillStyle = udLin(c,-8,-50,8,-44,[[0,'#d8c27a'],[1,'#6e5a24']]);
    udCurve(c,[['M',-7,-44],['L',-8,-50],['L',-4,-46],['L',0,-51],['L',4,-46],['L',8,-50],['L',7,-44],['Z']]); c.fill();
  }
  if (o.drip){ c.fillStyle=`rgba(${edge},0.6)`; for (const [x,y] of [[-14,6],[16,2],[-6,24],[9,30]]){ c.beginPath(); c.ellipse(x,y,0.8,2,0,0,Math.PI*2); c.fill(); } }
  if (o.frost){ c.strokeStyle='rgba(220,240,255,0.7)'; c.lineWidth=0.6; for (const [x,y] of [[-16,-4],[14,-16],[-4,14],[10,20]]){ for (let a=0;a<3;a++){ const an=a*Math.PI/3; c.beginPath(); c.moveTo(x-Math.cos(an)*2,y-Math.sin(an)*2); c.lineTo(x+Math.cos(an)*2,y+Math.sin(an)*2); c.stroke(); } } }
  udGlow(c, 0, -10, 34, edge, o.aura||0.12);
}

// ---- mummies: linen-bound dead of the desert tombs ----
function udPaintMummy(c, o){
  const lin='#cbbd98', linD='#6f6147', linL='#e9dfc2';
  // bandage-wrapped silhouette (legs, torso, arms reaching, head)
  const shape = ()=>{
    udCurve(c,[['M',-10,-26],['Q',0,-29,10,-26],['L',12,6],['L',10,46],['L',3,46],['L',1,12],['L',-1,12],['L',-3,46],['L',-10,46],['L',-12,6],['Z']]);
  };
  c.fillStyle = udLin(c,-12,0,12,0,[[0,linD],[0.35,lin],[0.6,linL],[1,linD]]); shape(); c.fill();
  // wrapped arms reaching forward, hands clawing
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*9,-24,s*20,-4,[[0,linL],[0.5,lin],[1,linD]]);
    udCurve(c,[['M',s*8,-26],['Q',s*18,-25,s*20,-14],['L',s*21,-4],['L',s*15,-4],['L',s*14,-13],['Q',s*12,-17,s*8,-17],['Z']]); c.fill();
    c.strokeStyle='rgba(70,58,38,0.6)'; c.lineWidth=0.55;
    for (let k=0;k<6;k++){ const yy=-22+k*3.2; c.beginPath(); c.moveTo(s*(10+k*0.9),yy); c.lineTo(s*(18+k*0.5),yy+1.4); c.stroke(); }
    udHand(c, s*18, -4, s*0.15, 6, lin, linD);
  }
  // wrapping strips at slight angles
  c.save(); shape(); c.clip();
  for (let y=-26; y<46; y+=3.1){
    const tilt = Math.sin(y*1.7)*1.4;
    c.strokeStyle='rgba(70,58,38,0.55)'; c.lineWidth=0.6;
    c.beginPath(); c.moveTo(-13,y+tilt); c.lineTo(13,y-tilt); c.stroke();
    c.strokeStyle='rgba(255,250,230,0.25)'; c.lineWidth=0.5;
    c.beginPath(); c.moveTo(-13,y+tilt+0.8); c.lineTo(13,y-tilt+0.8); c.stroke();
  }
  c.fillStyle='rgba(60,45,25,0.3)'; c.beginPath(); c.ellipse(-4,20,4,7,0.3,0,Math.PI*2); c.ellipse(6,-6,3,5,-0.2,0,Math.PI*2); c.fill();
  c.restore();
  // loose trailing bandage ends
  c.strokeStyle=lin; c.lineWidth=1.8; c.lineCap='round';
  for (const [x,y,dx,dy] of [[12,-2,5,12],[-11,10,-6,11],[-3,30,-3,10]]){ c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+dx*0.7,y+dy*0.4,x+dx,y+dy); c.stroke(); }
  // head
  const hy=-35;
  c.fillStyle = udRad(c,0,hy,10,[[0,linL],[0.6,lin],[1,linD]],-3,hy-4);
  c.beginPath(); c.ellipse(0,hy,7.5,9,0,0,Math.PI*2); c.fill();
  c.save(); c.beginPath(); c.ellipse(0,hy,7.5,9,0,0,Math.PI*2); c.clip();
  for (let y=hy-9;y<hy+9;y+=2.4){ c.strokeStyle='rgba(80,64,40,0.55)'; c.lineWidth=0.5; c.beginPath(); c.moveTo(-8,y+1.2); c.lineTo(8,y-1.2); c.stroke(); }
  c.restore();
  // one eye gleaming through a gap in the wrappings
  c.fillStyle='#0d0906'; c.fillRect(-5.5,hy-2.8,11,2.6);
  c.fillStyle=`rgb(${o.eyes||'120,230,160'})`; c.beginPath(); c.arc(2.6,hy-1.5,0.9,0,Math.PI*2); c.fill();
  udGlow(c,2.6,hy-1.5,4.5,o.eyes||'120,230,160',0.9);
  if (o.nemes){
    // striped royal headdress and a broad jeweled collar
    const gold='#d9b44a';
    c.fillStyle=gold; udCurve(c,[['M',-9,hy-8],['Q',0,hy-14,9,hy-8],['L',12,hy+14],['L',7,hy+6],['L',-7,hy+6],['L',-12,hy+14],['Z']]); c.fill();
    c.save(); c.clip();
    for (let y=hy-12;y<hy+16;y+=2.2){ c.fillStyle='#2b4f8a'; c.fillRect(-13,y,26,1.1); }
    c.restore();
    c.fillStyle = udLin(c,-12,-26,12,-18,[[0,'#f6dc86'],[1,'#8a6a22']]);
    udCurve(c,[['M',-12,-26],['Q',0,-16,12,-26],['L',10,-21],['Q',0,-12,-10,-21],['Z']]); c.fill();
    for (let i=-8;i<=8;i+=4){ c.fillStyle= i%8===0 ? '#3aa0a0' : '#b83a2a'; c.beginPath(); c.arc(i,-20+Math.abs(i)*0.2,1.1,0,Math.PI*2); c.fill(); }
    if (o.mask){
      c.fillStyle = udRad(c,0,hy,9,[[0,'#fff0b0'],[0.5,'#e2bf55'],[1,'#8c6a1e']],-3,hy-4);
      c.beginPath(); c.ellipse(0,hy+0.5,6.5,8,0,0,Math.PI*2); c.fill();
      c.fillStyle='#1b2f52'; c.fillRect(-5,hy-2,4,1.6); c.fillRect(1,hy-2,4,1.6);
      c.fillStyle='#f4ffe8'; c.beginPath(); c.arc(-3,hy-1.2,0.8,0,Math.PI*2); c.arc(3,hy-1.2,0.8,0,Math.PI*2); c.fill();
      udGlow(c,-3,hy-1.2,4,'255,230,140',0.9); udGlow(c,3,hy-1.2,4,'255,230,140',0.9);
      c.fillStyle='#2b4f8a'; c.fillRect(-1,hy+6,2,5);
    }
    if (o.crook){
      c.strokeStyle='#d9b44a'; c.lineWidth=2; c.lineCap='round';
      c.beginPath(); c.moveTo(-21,-8); c.lineTo(-24,40); c.stroke();
      c.beginPath(); c.moveTo(-21,-8); c.quadraticCurveTo(-20,-18,-26,-16); c.stroke();
      c.strokeStyle='#2b4f8a'; c.lineWidth=2.1; for (let y=0;y<36;y+=6){ c.beginPath(); c.moveTo(-21.4-y*0.06,y); c.lineTo(-21.7-y*0.06,y+2.4); c.stroke(); }
    }
  }
}

// ---- death knight: black plate, a burning helm and a greatsword ----
function udPaintDeathKnight(c, o){
  const plate='#3a3d44', plateL='#8b919c', plateD='#101216', trim='#8a1f1f';
  // tattered cape
  c.fillStyle = udLin(c,-20,-26,20,48,[[0,'#5a1414'],[1,'#1c0505']]);
  udCurve(c,[['M',-15,-26],['L',15,-26],['L',22,46],['L',16,40],['L',11,48],['L',5,41],['L',0,48],['L',-6,41],['L',-12,48],['L',-17,40],['L',-22,46],['Z']]); c.fill();
  // legs in plate
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*2,0,s*12,0,[[0,plateD],[0.45,plateL],[0.6,plate],[1,plateD]]);
    c.fillRect(s>0?2:-11, 8, 9, 36);
    c.fillStyle=plateL; c.beginPath(); c.ellipse(s*6.5,26,4.8,3,0,0,Math.PI*2); c.fill();
    c.fillStyle=plateD; c.beginPath(); c.ellipse(s*7,47,6,2.6,0,0,Math.PI*2); c.fill();
  }
  // cuirass
  c.fillStyle = udLin(c,-15,0,15,0,[[0,plateD],[0.35,plate],[0.5,plateL],[0.65,plate],[1,plateD]]);
  udCurve(c,[['M',-15,-26],['L',15,-26],['L',13,-2],['L',11,10],['L',-11,10],['L',-13,-2],['Z']]); c.fill();
  c.strokeStyle=trim; c.lineWidth=1.1; c.beginPath(); c.moveTo(0,-24); c.lineTo(0,8); c.moveTo(-12,-2); c.quadraticCurveTo(0,4,12,-2); c.stroke();
  c.fillStyle=trim; c.beginPath(); c.arc(0,-14,2.3,0,Math.PI*2); c.fill();
  // spiked pauldrons
  for (const s of [-1,1]){
    c.fillStyle = udRad(c,s*16,-24,9,[[0,plateL],[0.5,plate],[1,plateD]],s*14,-28);
    c.beginPath(); c.ellipse(s*16,-23,9,6,0,Math.PI,0); c.fill();
    c.fillStyle=plateD; udCurve(c,[['M',s*12,-28],['L',s*16,-38],['L',s*18,-28],['Z']]); c.fill();
  }
  // gauntlets resting on a planted greatsword
  c.save();
  c.fillStyle = udLin(c,-2.8,0,2.8,0,[[0,'#2a2e36'],[0.5,'#c4ccd8'],[1,'#2a2e36']]);
  udCurve(c,[['M',-2.8,2],['L',-2.8,44],['L',0,48],['L',2.8,44],['L',2.8,2],['Z']]); c.fill();
  c.strokeStyle='rgba(180,40,40,0.8)'; c.lineWidth=0.7; c.beginPath(); c.moveTo(0,6); c.lineTo(0,40); c.stroke();
  c.fillStyle='#1d1f24'; c.fillRect(-10,-1,20,3.2);
  c.fillStyle='#2a1a14'; c.fillRect(-1.5,-10,3,9);
  c.fillStyle=trim; c.beginPath(); c.arc(0,-11,2.2,0,Math.PI*2); c.fill();
  c.restore();
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*15,-20,s*4,-6,[[0,plate],[1,plateD]]);
    udCurve(c,[['M',s*13,-22],['Q',s*16,-12,s*5,-8],['L',s*2,-5],['L',s*2,-1],['L',s*6,-2],['Q',s*18,-8,s*18,-20],['Z']]); c.fill();
  }
  // horned great helm with a burning eye slit
  const hy=-36;
  for (const s of [-1,1]){ c.fillStyle='#1a1b1f'; udCurve(c,[['M',s*6,hy-5],['Q',s*16,hy-10,s*15,hy-20],['Q',s*12,hy-12,s*5,hy-9],['Z']]); c.fill(); }
  c.fillStyle = udLin(c,-8,hy-10,8,hy+8,[[0,plateL],[0.4,plate],[1,plateD]]);
  udCurve(c,[['M',-8,hy+8],['L',-8.5,hy-5],['Q',0,hy-14,8.5,hy-5],['L',8,hy+8],['Q',0,hy+10,-8,hy+8],['Z']]); c.fill();
  c.fillStyle='#050305'; c.fillRect(-6,hy-2,12,2.2);
  c.fillStyle='#ff5a3c'; c.fillRect(-4.6,hy-1.6,3,1.3); c.fillRect(1.6,hy-1.6,3,1.3);
  udGlow(c,-3,hy-1,6,'255,70,40',0.9); udGlow(c,3,hy-1,6,'255,70,40',0.9);
  c.strokeStyle='rgba(0,0,0,0.7)'; c.lineWidth=0.5; for (let i=-4;i<=4;i+=2){ c.beginPath(); c.moveTo(i,hy+2); c.lineTo(i,hy+7); c.stroke(); }
  udGlow(c, 0, -6, 30, '160,20,20', 0.14);
}

// ---- vampire spawn: pale, gaunt and hungry ----
function udPaintVampire(c, o){
  const skin='#d9d3d6', skinD='#7a6c78';
  // high-collared cape
  c.fillStyle = udLin(c,-20,-30,20,46,[[0,'#241424'],[1,'#0a060a']]);
  udCurve(c,[['M',-9,-30],['L',-17,-36],['L',-15,-24],['Q',-24,10,-21,44],['L',21,44],['Q',24,10,15,-24],['L',17,-36],['L',9,-30],['Z']]); c.fill();
  c.fillStyle='#6a0f1e'; udCurve(c,[['M',-9,-28],['L',-14,-33],['L',-12,-24],['L',-6,-22],['Z']]); c.fill();
  c.fillStyle='#6a0f1e'; udCurve(c,[['M',9,-28],['L',14,-33],['L',12,-24],['L',6,-22],['Z']]); c.fill();
  // body in a torn dark coat
  for (const s of [-1,1]){ c.fillStyle='#1a1418'; c.fillRect(s>0?2:-9, 6, 7, 38); c.fillStyle='#0c0a0c'; c.beginPath(); c.ellipse(s*5.5,46.5,5,2.2,0,0,Math.PI*2); c.fill(); }
  c.fillStyle = udLin(c,-12,0,12,0,[[0,'#140f13'],[0.5,'#3a2c36'],[1,'#140f13']]);
  udCurve(c,[['M',-11,-24],['L',11,-24],['L',10,10],['L',-10,10],['Z']]); c.fill();
  c.fillStyle='#d8d0cc'; udCurve(c,[['M',-4,-24],['L',4,-24],['L',0,-12],['Z']]); c.fill();
  c.fillStyle='rgba(140,10,20,0.8)'; c.beginPath(); c.ellipse(1,-16,1.4,3,0,0,Math.PI*2); c.fill();
  // clawed hands raised to strike
  for (const s of [-1,1]){
    c.fillStyle='#231a21'; udCurve(c,[['M',s*10,-23],['Q',s*21,-20,s*22,-30],['L',s*18,-33],['Q',s*16,-25,s*9,-16],['Z']]); c.fill();
    c.save(); c.translate(s*20,-33); c.rotate(s*0.2+Math.PI);
    c.fillStyle=skin; c.beginPath(); c.ellipse(0,1,2.4,3,0,0,Math.PI*2); c.fill();
    c.strokeStyle='#e9e2e4'; c.lineWidth=0.8; c.lineCap='round';
    for (let i=-1.5;i<=1.5;i++){ c.beginPath(); c.moveTo(i*1.2,2); c.quadraticCurveTo(i*1.6,7,i*1.3+0.6,10); c.stroke(); }
    c.restore();
  }
  // pale, hollow-cheeked face, slicked hair, fangs
  const hy=-36;
  c.fillStyle = udRad(c,0,hy,10,[[0,'#f6f1f3'],[0.6,skin],[1,skinD]],-3,hy-4);
  udCurve(c,[['M',-6.5,hy-4],['C',-7,hy-12,7,hy-12,6.5,hy-4],['Q',6.5,hy+4,2,hy+9],['L',-2,hy+9],['Q',-6.5,hy+4,-6.5,hy-4],['Z']]); c.fill();
  c.fillStyle='#110c10'; udCurve(c,[['M',-7,hy-3],['C',-8,hy-13,8,hy-13,7,hy-3],['Q',3,hy-8,0,hy-5],['Q',-3,hy-8,-7,hy-3],['Z']]); c.fill();
  for (const s of [-1,1]){ c.fillStyle=skinD; udCurve(c,[['M',s*6.3,hy-2],['L',s*9.5,hy-7],['L',s*6.5,hy+2],['Z']]); c.fill(); }
  udEyes(c, 0, hy-1.5, 2.8, 1.35, '255,40,50');
  c.fillStyle='#3a0610'; c.beginPath(); c.ellipse(0,hy+5,2.8,1.8,0,0,Math.PI*2); c.fill();
  c.fillStyle='#fff'; udCurve(c,[['M',-1.9,hy+3.6],['L',-1.1,hy+3.6],['L',-1.5,hy+6.4],['Z']]); c.fill();
  udCurve(c,[['M',1.1,hy+3.6],['L',1.9,hy+3.6],['L',1.5,hy+6.4],['Z']]); c.fill();
  c.fillStyle='rgba(150,10,20,0.85)'; c.beginPath(); c.ellipse(0.8,hy+8,0.7,1.6,0,0,Math.PI*2); c.fill();
}

// ---- liches: robed sorcerer-skeletons crowned in stolen power ----
function udPaintLich(c, o){
  const robe=o.robe||'#3a2350', robeD=o.robeD||'#150a1f', gold='#caa24a';
  if (o.aura) udGlow(c, 0, -14, 46, o.auraCol||'170,110,255', o.aura);
  // robe
  c.fillStyle = udLin(c,-18,0,18,0,[[0,robeD],[0.35,robe],[0.6,robe],[1,robeD]]);
  udCurve(c,[['M',-12,-26],['L',12,-26],['Q',17,10,21,47],['L',-21,47],['Q',-17,10,-12,-26],['Z']]); c.fill();
  c.strokeStyle='rgba(0,0,0,0.45)'; c.lineWidth=0.9;
  for (const x of [-10,-4,3,9]){ c.beginPath(); c.moveTo(x*0.6,-18); c.quadraticCurveTo(x,14,x*1.4,46); c.stroke(); }
  c.fillStyle=gold; udCurve(c,[['M',-21,47],['L',21,47],['L',20.5,43],['L',-20.5,43],['Z']]); c.fill();
  c.fillStyle=gold; c.fillRect(-1.6,-24,3.2,68);
  c.fillStyle='rgba(20,10,30,0.8)'; for (let y=-20;y<42;y+=6){ c.beginPath(); c.arc(0,y,0.9,0,Math.PI*2); c.fill(); }
  // high collar
  for (const s of [-1,1]){ c.fillStyle = robeD; udCurve(c,[['M',s*4,-26],['L',s*14,-40],['L',s*15,-24],['Z']]); c.fill(); c.strokeStyle=gold; c.lineWidth=0.7; c.stroke(); }
  // bony arms: one grips a staff, one cradles a spell
  c.fillStyle=robe; udCurve(c,[['M',-11,-24],['Q',-22,-18,-22,-4],['L',-16,-4],['Q',-16,-14,-9,-16],['Z']]); c.fill();
  udBone(c,-19,-4,-21,4,1.5,'#ddd5bf','#7e735c');
  udHand(c,-21,4,0.1,5,'#ddd5bf','#7e735c');
  c.fillStyle=robe; udCurve(c,[['M',11,-24],['Q',22,-22,23,-10],['L',18,-8],['Q',16,-16,9,-16],['Z']]); c.fill();
  // staff with a crowning gem
  c.strokeStyle = udLin(c,24,-48,24,48,[[0,'#5a4028'],[1,'#2a1c10']]); c.lineWidth=2.2; c.lineCap='round';
  c.beginPath(); c.moveTo(22,-40); c.lineTo(25,47); c.stroke();
  c.strokeStyle=gold; c.lineWidth=1.1; c.beginPath(); c.arc(22,-44,4.6,0.4,Math.PI*2-0.4); c.stroke();
  c.fillStyle=`rgb(${o.gem||'190,130,255'})`; c.beginPath(); c.arc(22,-44,2.6,0,Math.PI*2); c.fill();
  udGlow(c,22,-44,11,o.gem||'190,130,255',1);
  udHand(c,21,-9,-0.3,5,'#ddd5bf','#7e735c');
  // a spell gathering in the free hand
  udGlow(c,-21,8,9,o.gem||'190,130,255',0.9);
  c.fillStyle='rgba(255,245,255,0.9)'; c.beginPath(); c.arc(-21,8,1.6,0,Math.PI*2); c.fill();
  // skull, hood thrown back, crown
  if (!o.noHood){ c.fillStyle=robeD; udCurve(c,[['M',-11,-24],['Q',-13,-44,0,-47],['Q',13,-44,11,-24],['Q',0,-30,-11,-24],['Z']]); c.fill(); }
  udSkull(c, 0, -35, 8, {eyes: o.eyes||'200,150,255'});
  if (o.crown){
    c.fillStyle = udLin(c,-9,-52,9,-42,[[0,'#ffe28a'],[1,'#8a6a22']]);
    udCurve(c,[['M',-8,-42],['L',-9,-50],['L',-5,-45],['L',-2,-53],['L',0,-45],['L',2,-53],['L',5,-45],['L',9,-50],['L',8,-42],['Z']]); c.fill();
    c.fillStyle=`rgb(${o.gem||'190,130,255'})`; c.beginPath(); c.arc(0,-44,1.4,0,Math.PI*2); c.fill();
  }
  if (o.spikes){
    for (const s of [-1,1]){
      c.fillStyle = udLin(c,s*14,-40,s*26,-30,[[0,'#caa24a'],[1,'#4a3510']]);
      udCurve(c,[['M',s*14,-30],['L',s*28,-44],['L',s*18,-27],['Z']]); c.fill();
      udGlow(c,s*28,-44,5,o.gem||'190,130,255',0.8);
    }
  }
}

const UNDEAD_PORTRAITS = {
  'skeleton':          {paint:udPaintSkeleton, o:{eyes:null}},
  'skeletal warrior':  {paint:udPaintSkeleton, o:{eyes:'255,180,80', armor:true}},
  'skeletal knight':   {paint:udPaintSkeleton, o:{eyes:'120,200,255', armor:true, helm:true, shield:true}, h:1.04},
  'zombie':            {paint:udPaintZombie, o:{}},
  'bog zombie':        {paint:udPaintZombie, o:{skin:'#6f6a48', skinD:'#34301c', skinL:'#958e62', cloth:'#3d3524', moss:true}},
  'drowned wretch':    {paint:udPaintZombie, o:{skin:'#7f98a0', skinD:'#34464d', skinL:'#aac0c6', cloth:'#2e3c40', clothD:'#141c1f', weed:true, eyes:'140,230,230'}},
  'the rot king':      {paint:udPaintZombie, o:{skin:'#6f7a4c', skinD:'#2f3620', skinL:'#9aa36a', cloth:'#4a2a3a', clothD:'#1e0f18', crown:true, eyes:'200,255,120'}, h:1.12},
  'ghoul':             {paint:udPaintGhoul, o:{}, h:0.84},
  'ghoul pack leader': {paint:udPaintGhoul, o:{scars:true, eyes:'255,120,60'}, h:0.92},
  'ghast':             {paint:udPaintGhoul, o:{skin:'#8a9a78', skinD:'#3c4a30', skinL:'#b9c6a2', drool:true}, h:0.84},
  'ghast marauder':    {paint:udPaintGhoul, o:{skin:'#8a9a78', skinD:'#3c4a30', skinL:'#b9c6a2', drool:true, scars:true, eyes:'255,120,60'}, h:0.92},
  'wight':             {paint:udPaintWight, o:{}},
  'revenant':          {paint:udPaintWight, o:{axe:true, helm:true, eyes:'255,80,50', cloak:'#3a1e1c', skin:'#8e7b6c'}},
  'wraith':            {paint:udPaintSpirit, o:{}, lift:0.12, spirit:true},
  'barrow wraith':     {paint:udPaintSpirit, o:{crown:true, body:'40,50,48', edge:'140,170,150', eyes:'170,255,190'}, lift:0.12, spirit:true},
  'dread wraith':      {paint:udPaintSpirit, o:{sword:true, body:'22,18,28', edge:'150,60,80', eyes:'255,60,70', aura:0.2}, lift:0.12, h:1.12, spirit:true},
  'wraith of the depths': {paint:udPaintSpirit, o:{drip:true, body:'24,56,66', edge:'90,200,210', eyes:'120,255,240'}, lift:0.12, spirit:true},
  'the winter wraith': {paint:udPaintSpirit, o:{frost:true, body:'150,180,205', edge:'230,245,255', eyes:'200,240,255', hand:'240,250,255', aura:0.2}, lift:0.12, h:1.1, spirit:true},
  'specter':           {paint:udPaintSpirit, o:{body:'110,135,175', edge:'210,230,255', eyes:'230,245,255', aura:0.18}, lift:0.16, spirit:true},
  'shadow':            {paint:udPaintSpirit, o:{body:'8,8,12', edge:'40,40,56', eyes:'230,230,255', aura:0.02, hand:'30,30,40'}, lift:0.06, spirit:true},
  'banshee':           {paint:udPaintSpirit, o:{hair:'235,240,250', body:'150,165,200', edge:'225,235,255', eyes:'180,230,255', aura:0.2}, lift:0.16, spirit:true},
  'mummy':             {paint:udPaintMummy, o:{}},
  'mummy lord':        {paint:udPaintMummy, o:{nemes:true, crook:true}, h:1.06},
  'the sun-scorched pharaoh': {paint:udPaintMummy, o:{nemes:true, mask:true, crook:true, eyes:'255,220,120'}, h:1.1},
  'death knight':      {paint:udPaintDeathKnight, o:{}, h:1.12},
  'vampire spawn':     {paint:udPaintVampire, o:{}},
  'lich acolyte':      {paint:udPaintLich, o:{robe:'#2c2c3a', robeD:'#0e0e16', gem:'120,200,255', eyes:'140,210,255'}},
  'lich':              {paint:udPaintLich, o:{crown:true, aura:0.14, noHood:true}, h:1.06},
  'archlich':          {paint:udPaintLich, o:{crown:true, spikes:true, aura:0.22, noHood:true, robe:'#1c2a46', robeD:'#070c18', gem:'120,220,255', eyes:'150,230,255', auraCol:'110,190,255'}, h:1.12},
  'risen lich-lord':   {paint:udPaintLich, o:{crown:true, spikes:true, aura:0.22, noHood:true}, h:1.12},
};
const UNDEAD_PORTRAIT_KEYS = Object.keys(UNDEAD_PORTRAITS).sort((a,b)=>b.length-a.length);
// matches a live monster's (possibly decorated) name - "Champion ghoul",
// "Gravemaw the wight", "zombie overlord" - back to its base undead kind
function undeadPortraitFor(nm, undead){
  if (!undead || !nm) return null;
  const n = String(nm).toLowerCase();
  for (const k of UNDEAD_PORTRAIT_KEYS) if (n.includes(k)) return UNDEAD_PORTRAITS[k];
  return null;
}
// paints a portrait into a 2D context centered at (px,py) filling a size box
// - the painted-undead counterpart of drawMonsterArt/drawMonsterArtShaded
function drawUndeadPortrait(c, px, py, size, entry){
  c.save(); c.translate(px,py); c.scale(size/100, size/100);
  c.lineJoin='round';
  entry.paint(c, entry.o||{});
  c.restore();
}
function fpUndeadSprite(entry, corrupted){
  const key = corrupted ? '|corrupt' : '|plain';
  let byE = FP.sprites.get(entry);
  if (!byE){ byE = new Map(); FP.sprites.set(entry, byE); }
  let e = byE.get(key);
  if (!e){
    e = fpBuildSprite((c,S)=>{
      drawUndeadPortrait(c, S/2, S/2, S*0.92, entry);
      if (corrupted){
        // a corrupted creature seethes with violet taint
        c.save(); c.globalCompositeOperation='source-atop';
        c.fillStyle='rgba(150,70,220,0.35)'; c.fillRect(0,0,S,S); c.restore();
      }
    }, true, !!entry.spirit);
    byE.set(key, e);
  }
  return e;
}

// ---------- painted living monsters ----------
// the rest of the bestiary, painted the same way as the undead above: a set
// of body-type painters (humanoids, four-legged beasts, dragons, serpents
// and worms, spiders/scorpions/crabs, oozes, tentacled horrors, birds, fish,
// whirlwinds, treants, hydras, frogs and crocodiles), each taking an options
// object for colors, heads, gear and extras. MONSTER_PORTRAITS then maps
// every creature name in the game onto one of them.
function mpTone(hex, k){ return fpTone(fpParseCol(hex), k); }
function mpFur(c, x0, y0, x1, y1, n, col, len, seed){
  c.strokeStyle = col; c.lineWidth = 0.55; c.lineCap = 'round';
  for (let i=0;i<n;i++){
    const x = x0 + fpHash(i,1,seed)*(x1-x0), y = y0 + fpHash(i,2,seed)*(y1-y0), a = 1.2 + fpHash(i,3,seed)*0.8;
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+Math.cos(a)*len, y+Math.sin(a)*len); c.stroke();
  }
}
function mpScales(c, x0, y0, x1, y1, col, r){
  c.strokeStyle = col; c.lineWidth = 0.45;
  for (let y=y0, row=0; y<y1; y+=r*1.3, row++) for (let x=x0+(row%2)*r; x<x1; x+=r*2){ c.beginPath(); c.arc(x,y,r,0.2,Math.PI-0.2); c.stroke(); }
}
// ---- weapons and shields ----
function mpWeapon(c, kind, x, y, ang, s, o){
  s = s||1;
  c.save(); c.translate(x,y); c.rotate(ang); c.scale(s,s);
  const steel = [[0,'#4c5358'],[0.45,'#e2e8eb'],[0.55,'#a7b0b6'],[1,'#4c5358']];
  const wood = (x0,x1)=>udLin(c,x0,0,x1,0,[[0,'#3a2716'],[0.5,'#86592f'],[1,'#3a2716']]);
  if (kind==='sword' || kind==='greatsword' || kind==='dagger' || kind==='scimitar'){
    const len = kind==='greatsword' ? 40 : kind==='dagger' ? 13 : 27, w = kind==='greatsword' ? 2.8 : 2.1;
    c.fillStyle = udLin(c,-w,0,w,0,steel);
    if (kind==='scimitar') udCurve(c,[['M',-w,-3],['Q',-w-5,-len*0.6,w+2,-len],['Q',w-1,-len*0.5,w,-3],['Z']]);
    else udCurve(c,[['M',-w,-3],['L',-w,-len*0.88],['L',0,-len],['L',w,-len*0.88],['L',w,-3],['Z']]);
    c.fill();
    c.fillStyle = o&&o.gold ? '#caa24a' : '#6b5534'; c.fillRect(-w*2.8,-4,w*5.6,2.2);
    c.fillStyle = '#3b2a1a'; c.fillRect(-1,-2,2,kind==='greatsword'?10:7);
  } else if (kind==='axe' || kind==='greataxe'){
    const big = kind==='greataxe';
    c.fillStyle = wood(-1.3,1.3); c.fillRect(-1.3,-30,2.6,40);
    c.fillStyle = udLin(c,0,-34,14,-18,[[0,'#dfe4e6'],[0.5,'#8e969b'],[1,'#3d4347']]);
    udCurve(c,[['M',1,-30],['Q',9,-33,14,-38],['Q',big?21:18,-26,14,-12],['Q',8,-16,1,-18],['Z']]); c.fill();
    if (big){ udCurve(c,[['M',-1,-30],['Q',-9,-33,-14,-38],['Q',-21,-26,-14,-12],['Q',-8,-16,-1,-18],['Z']]); c.fill(); }
  } else if (kind==='spear' || kind==='trident'){
    c.fillStyle = wood(-1.1,1.1); c.fillRect(-1.1,-40,2.2,52);
    c.fillStyle = udLin(c,-3,0,3,0,steel);
    if (kind==='trident'){
      c.fillRect(-7,-42,14,2);
      for (const px of [-6,0,6]){ udCurve(c,[['M',px-1.2,-41],['L',px,-50],['L',px+1.2,-41],['Z']]); c.fill(); }
    } else { udCurve(c,[['M',0,-52],['L',3,-44],['L',0,-38],['L',-3,-44],['Z']]); c.fill(); }
  } else if (kind==='club'){
    c.fillStyle = udLin(c,-5,0,5,0,[[0,'#3a2716'],[0.5,'#8a5e34'],[1,'#3a2716']]);
    udCurve(c,[['M',-1.5,6],['L',-5,-26],['Q',0,-33,5,-26],['L',1.5,6],['Z']]); c.fill();
    c.fillStyle='#2a1c10'; for (const [px,py] of [[-2,-20],[2,-14],[-1,-8]]){ c.beginPath(); c.arc(px,py,0.9,0,Math.PI*2); c.fill(); }
  } else if (kind==='mace' || kind==='hammer'){
    c.fillStyle = wood(-1.2,1.2); c.fillRect(-1.2,-24,2.4,32);
    if (kind==='hammer'){ c.fillStyle = udLin(c,-8,-30,8,-22,steel); c.fillRect(-8,-31,16,8); }
    else { c.fillStyle = udRad(c,0,-27,6,[[0,'#e8edf0'],[1,'#3d4449']],-2,-29); c.beginPath(); c.arc(0,-27,5.5,0,Math.PI*2); c.fill();
      c.fillStyle='#5a6268'; for (let a=0;a<6;a++){ const an=a*Math.PI/3; udCurve(c,[['M',Math.cos(an)*5,-27+Math.sin(an)*5],['L',Math.cos(an)*9,-27+Math.sin(an)*9],['L',Math.cos(an+0.4)*5,-27+Math.sin(an+0.4)*5],['Z']]); c.fill(); } }
  } else if (kind==='staff'){
    c.fillStyle = wood(-1.2,1.2); c.fillRect(-1.2,-44,2.4,56);
    const g = (o&&o.gem)||'150,220,255';
    c.fillStyle=`rgb(${g})`; c.beginPath(); c.arc(0,-46,3,0,Math.PI*2); c.fill(); udGlow(c,0,-46,10,g,0.9);
  } else if (kind==='bow'){
    c.strokeStyle = udLin(c,0,-30,0,30,[[0,'#3a2716'],[0.5,'#8a5e34'],[1,'#3a2716']]); c.lineWidth=2.2;
    c.beginPath(); c.moveTo(0,-26); c.quadraticCurveTo(-12,0,0,26); c.stroke();
    c.strokeStyle='#ddd'; c.lineWidth=0.5; c.beginPath(); c.moveTo(0,-26); c.lineTo(0,26); c.stroke();
  } else if (kind==='claws'){
    c.strokeStyle='#efe8d4'; c.lineWidth=1.2; c.lineCap='round';
    for (let i=-1;i<=1;i++){ c.beginPath(); c.moveTo(i*2,0); c.quadraticCurveTo(i*2.5,5,i*2+1.5,8); c.stroke(); }
  }
  c.restore();
}
function mpShield(c, x, y, o){
  const col = (o&&o.col)||'#6a2a24', rim = (o&&o.rim)||'#b89a52';
  c.fillStyle = udLin(c,x-9,y-10,x+9,y+14,[[0,mpTone(col,0.3)],[0.5,col],[1,mpTone(col,-0.5)]]);
  udCurve(c,[['M',x-9,y-11],['L',x+9,y-11],['L',x+9,y+2],['Q',x+8,y+12,x,y+16],['Q',x-8,y+12,x-9,y+2],['Z']]); c.fill();
  c.strokeStyle = rim; c.lineWidth = 1.4; c.stroke();
  c.fillStyle = rim; c.beginPath(); c.arc(x,y,2.4,0,Math.PI*2); c.fill();
  if (o && o.emblem){ c.fillStyle = o.emblem; c.fillRect(x-1,y-8,2,17); c.fillRect(x-6,y-3,12,2); }
}

// ---- humanoids: everyone who walks upright ----
function mpHumanoid(c, o){
  const b = o.bulk||1;
  const skin = o.skin||'#c9a07c', skinD = mpTone(skin,-0.5), skinL = mpTone(skin,0.3);
  const cloth = o.cloth||'#5a4630', clothD = mpTone(cloth,-0.55), clothL = mpTone(cloth,0.25);
  const outfit = o.outfit||'leather';
  const robeLong = outfit==='robe';
  const sh = 13*b, wa = 10*b, hy = -36 - (o.headLift||0), hs = o.headScale||1;
  // back layers: wings, cape, tail
  if (o.wings){
    const wc = o.wingCol||skinD;
    for (const s of [-1,1]){
      c.fillStyle = udLin(c,s*10,-30,s*44,-10,[[0,wc],[1,mpTone(wc,-0.4)]]);
      if (o.wings==='feather') udCurve(c,[['M',s*8,-24],['Q',s*30,-46,s*46,-38],['L',s*40,-30],['L',s*44,-24],['L',s*36,-18],['L',s*38,-10],['L',s*28,-8],['Q',s*18,-12,s*8,-12],['Z']]);
      else udCurve(c,[['M',s*8,-24],['L',s*40,-44],['L',s*36,-28],['L',s*46,-20],['L',s*34,-16],['L',s*38,-6],['L',s*24,-10],['Q',s*16,-8,s*8,-12],['Z']]);
      c.fill();
      c.strokeStyle = mpTone(wc,-0.6); c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(s*9,-22); c.lineTo(s*40,-44); c.moveTo(s*12,-18); c.lineTo(s*44,-22); c.moveTo(s*12,-15); c.lineTo(s*36,-8); c.stroke();
    }
  }
  if (o.cape){
    c.fillStyle = udLin(c,-sh,-26,sh,46,[[0,o.cape],[1,mpTone(o.cape,-0.65)]]);
    udCurve(c,[['M',-sh+1,-26],['L',sh-1,-26],['L',sh+5,44],['Q',0,48,-sh-5,44],['Z']]); c.fill();
  }
  if (o.tail){
    c.strokeStyle = o.tailCol||skinD; c.lineWidth = 3.4*b; c.lineCap='round';
    c.beginPath(); c.moveTo(4,4); c.quadraticCurveTo(22,20,26,42); c.stroke();
    if (o.tail==='spade'){ c.fillStyle = o.tailCol||skinD; udCurve(c,[['M',26,40],['L',31,46],['L',25,48],['L',22,43],['Z']]); c.fill(); }
  }
  // legs
  if (!robeLong){
    for (const s of [-1,1]){
      const legCol = ['none','loin','fur','stone','ice','metal','sand','vines','scales'].includes(outfit) ? skin : (outfit==='plate' ? '#6f757c' : clothD);
      c.fillStyle = udLin(c,s*2,0,s*(6+wa*0.55),0,[[0,mpTone(legCol,-0.45)],[0.5,legCol],[1,mpTone(legCol,-0.55)]]);
      udCurve(c,[['M',s*1.5,4],['L',s*(wa*0.95),4],['Q',s*(wa*0.9),26,s*(4+b*4),44],['L',s*(1.5+b*1.5),44],['Q',s*1.5,24,s*1.5,4],['Z']]); c.fill();
      if (o.feet==='claw' || o.feet==='paw'){
        c.fillStyle = skinD; c.beginPath(); c.ellipse(s*(4+b*3),46.5,4.2*b,2.4,0,0,Math.PI*2); c.fill();
        c.strokeStyle='#e8e0cc'; c.lineWidth=0.7; for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(s*(2+b*3+i*1.6),48); c.lineTo(s*(2.3+b*3+i*1.7),50); c.stroke(); }
      } else if (o.feet!=='none'){
        c.fillStyle = outfit==='plate' ? '#2a2d31' : '#2a1d12';
        c.beginPath(); c.ellipse(s*(4.5+b*3),46.8,5*b,2.5,0,0,Math.PI*2); c.fill();
      }
    }
  }
  // torso
  const torso = ()=> udCurve(c,[['M',-sh,-25],['Q',0,-29,sh,-25],['Q',sh*0.95,-8,wa,6],['L',-wa,6],['Q',-sh*0.95,-8,-sh,-25],['Z']]);
  const robe = ()=> udCurve(c,[['M',-sh,-25],['Q',0,-29,sh,-25],['Q',sh+2,10,sh+6,47],['L',-sh-6,47],['Q',-sh-2,10,-sh,-25],['Z']]);
  const bodyCol = ['none','loin','stone','ice','metal','sand','vines','scales','fur'].includes(outfit) ? skin : cloth;
  c.fillStyle = udLin(c,-sh,0,sh,0,[[0,mpTone(bodyCol,-0.5)],[0.35,bodyCol],[0.55,mpTone(bodyCol,0.18)],[1,mpTone(bodyCol,-0.6)]]);
  (robeLong ? robe : torso)(); c.fill();
  if (outfit==='none' || outfit==='loin' || outfit==='scales'){
    c.strokeStyle = mpTone(skin,-0.45); c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(-sh*0.7,-14); c.quadraticCurveTo(-sh*0.3,-10,0,-14); c.quadraticCurveTo(sh*0.3,-10,sh*0.7,-14); c.stroke();
    c.beginPath(); c.moveTo(0,-12); c.lineTo(0,4); c.stroke();
    for (let y=-8;y<4;y+=4){ c.beginPath(); c.moveTo(-4*b,y); c.lineTo(4*b,y); c.stroke(); }
    if (outfit==='scales'){ c.save(); torso(); c.clip(); mpScales(c,-sh,-26,sh,6,mpTone(skin,-0.35),1.6); c.restore(); c.fillStyle=o.belly||mpTone(skin,0.35); udCurve(c,[['M',-5*b,-18],['L',5*b,-18],['L',4*b,5],['L',-4*b,5],['Z']]); c.fill(); }
  }
  if (outfit==='loin' || outfit==='fur'){
    c.fillStyle = outfit==='fur' ? (o.furCol||'#6b5236') : cloth;
    udCurve(c,[['M',-wa-1,2],['L',wa+1,2],['L',wa-1,16],['L',wa-4,12],['L',2,18],['L',-3,12],['L',-wa+1,17],['Z']]); c.fill();
    if (outfit==='fur'){ c.fillStyle = o.furCol||'#6b5236'; udCurve(c,[['M',-sh-2,-26],['Q',0,-20,sh+2,-26],['L',sh,-16],['L',-sh,-16],['Z']]); c.fill(); mpFur(c,-sh,-26,sh,-16,40,mpTone(o.furCol||'#6b5236',-0.4),2.2,7); }
  }
  if (outfit==='leather' || outfit==='rags'){
    c.fillStyle = '#2d1f12'; c.fillRect(-wa-0.5,0,wa*2+1,3.2); c.fillStyle='#a88a4a'; c.fillRect(-1.6,0,3.2,3.2);
    c.strokeStyle = 'rgba(20,12,6,0.5)'; c.setLineDash([1,1.2]); c.lineWidth=0.5;
    c.beginPath(); c.moveTo(-sh*0.7,-24); c.lineTo(-wa*0.6,-1); c.moveTo(sh*0.7,-24); c.lineTo(wa*0.6,-1); c.stroke(); c.setLineDash([]);
    if (outfit==='rags'){ c.fillStyle = clothD; for (const [x,y] of [[-6,-12],[5,-6]]){ c.beginPath(); c.ellipse(x,y,2.4,3.2,0.3,0,Math.PI*2); c.fill(); } }
  }
  if (outfit==='chain'){
    c.save(); torso(); c.clip();
    c.fillStyle = udLin(c,-sh,0,sh,0,[[0,'#2c3033'],[0.5,'#7a8185'],[1,'#2c3033']]); c.fillRect(-sh-2,-30,sh*2+4,40);
    c.strokeStyle='rgba(15,15,15,0.5)'; c.lineWidth=0.4;
    for (let y=-27;y<7;y+=2){ c.beginPath(); for (let x=-sh-1;x<sh+1;x+=2){ c.moveTo(x,y); c.arc(x+1,y,1,Math.PI,0,true); } c.stroke(); }
    if (o.tabard){ c.fillStyle = udLin(c,-5,0,5,0,[[0,mpTone(o.tabard,-0.4)],[0.5,o.tabard],[1,mpTone(o.tabard,-0.4)]]); c.fillRect(-6*b,-26,12*b,34); if (o.emblem){ c.fillStyle=o.emblem; c.fillRect(-1,-20,2,12); c.fillRect(-4,-16,8,2); } }
    c.restore();
    c.fillStyle='#2d1f12'; c.fillRect(-wa-0.5,1,wa*2+1,3);
  }
  if (outfit==='plate' || outfit==='metal'){
    c.save(); torso(); c.clip();
    c.fillStyle = udLin(c,-sh,0,sh,0,[[0,'#2a2e33'],[0.4,o.plate||'#9aa2aa'],[0.55,'#e3e8ec'],[0.7,o.plate||'#9aa2aa'],[1,'#2a2e33']]); c.fillRect(-sh-2,-30,sh*2+4,40);
    c.strokeStyle='rgba(20,22,26,0.6)'; c.lineWidth=0.7; for (const y of [-12,-4,2]){ c.beginPath(); c.moveTo(-sh,y); c.quadraticCurveTo(0,y+3,sh,y); c.stroke(); }
    if (o.tabard){ c.fillStyle = o.tabard; c.fillRect(-5*b,-6,10*b,14); }
    c.restore();
  }
  if (o.runes){ c.save(); torso(); c.clip(); c.strokeStyle=`rgba(${o.runes},0.9)`; c.lineWidth=0.8; c.beginPath(); c.moveTo(-4,-20); c.lineTo(0,-14); c.lineTo(4,-20); c.moveTo(0,-14); c.lineTo(0,-4); c.moveTo(-5,-6); c.lineTo(5,-6); c.stroke(); udGlow(c,0,-12,12,o.runes,0.5); c.restore(); }
  if (outfit==='stone' || outfit==='ice' || outfit==='sand' || outfit==='metal'){
    c.save(); torso(); c.clip();
    c.strokeStyle = outfit==='ice' ? 'rgba(255,255,255,0.6)' : 'rgba(20,16,12,0.55)'; c.lineWidth=0.6;
    for (let i=0;i<7;i++){ const x = -sh + fpHash(i,4,9)*sh*2, y = -24 + fpHash(i,5,9)*28; c.beginPath(); c.moveTo(x,y); c.lineTo(x+3,y+4); c.lineTo(x+1,y+8); c.stroke(); }
    if (o.ore){ c.fillStyle='#f0cf6a'; for (let i=0;i<5;i++){ c.beginPath(); c.arc(-sh*0.7+fpHash(i,6,3)*sh*1.4,-20+fpHash(i,7,3)*22,1.2,0,Math.PI*2); c.fill(); } }
    c.restore();
  }
  if (outfit==='vines'){ c.save(); torso(); c.clip(); c.strokeStyle='#2f5a24'; c.lineWidth=1.3; for (let i=0;i<6;i++){ c.beginPath(); c.moveTo(-sh+i*5,-26); c.bezierCurveTo(-sh+i*5+6,-14,-sh+i*5-4,-6,-sh+i*5+2,6); c.stroke(); } c.restore(); }
  if (robeLong){
    c.strokeStyle='rgba(0,0,0,0.4)'; c.lineWidth=0.8; for (const x of [-7,-2,3,8]){ c.beginPath(); c.moveTo(x*0.6,-18); c.quadraticCurveTo(x,14,x*1.35,46); c.stroke(); }
    if (o.trim){ c.fillStyle=o.trim; c.fillRect(-1.3,-24,2.6,70); udCurve(c,[['M',-sh-6,47],['L',sh+6,47],['L',sh+5.6,44],['L',-sh-5.6,44],['Z']]); c.fill(); }
    if (o.sigil){ c.strokeStyle=`rgba(${o.sigil},0.95)`; c.lineWidth=0.9; c.beginPath(); c.arc(0,-12,4,0,Math.PI*2); c.moveTo(0,-16); c.lineTo(0,-8); c.moveTo(-4,-12); c.lineTo(4,-12); c.stroke(); udGlow(c,0,-12,9,o.sigil,0.7); }
  }
  // shoulders
  if (outfit==='plate' || o.pauldrons){
    for (const s of [-1,1]){ c.fillStyle = udRad(c,s*sh,-24,8*b,[[0,'#dfe5ea'],[0.5,o.plate||'#8f979f'],[1,'#2c3035']],s*(sh-2),-28); c.beginPath(); c.ellipse(s*sh,-23,7.5*b,5*b,0,Math.PI,0); c.fill(); }
  }
  // arms
  const armCol = ['none','loin','stone','ice','metal','sand','vines','scales','fur'].includes(outfit) ? skin : (outfit==='plate' ? (o.plate||'#8f979f') : (outfit==='chain' ? '#6a7074' : cloth));
  const armW = 4.2*b;
  const arm = (s, ex, ey, hx2, hy2)=>{
    c.strokeStyle = mpTone(armCol,-0.55); c.lineWidth = armW*1.25; c.lineCap='round';
    c.beginPath(); c.moveTo(s*(sh-2),-23); c.quadraticCurveTo(ex,ey,hx2,hy2); c.stroke();
    c.strokeStyle = armCol; c.lineWidth = armW*0.95;
    c.beginPath(); c.moveTo(s*(sh-2),-23.5); c.quadraticCurveTo(ex,ey,hx2,hy2); c.stroke();
    c.strokeStyle = mpTone(armCol,0.3); c.lineWidth = armW*0.3;
    c.beginPath(); c.moveTo(s*(sh-2)-0.8,-24.2); c.quadraticCurveTo(ex-0.8,ey-0.8,hx2-0.8,hy2-0.8); c.stroke();
    const handCol = outfit==='plate' ? '#4a5056' : skin;
    c.fillStyle = udRad(c,hx2,hy2,3.2*b,[[0,mpTone(handCol,0.3)],[1,mpTone(handCol,-0.5)]],hx2-1,hy2-1); c.beginPath(); c.arc(hx2,hy2,2.8*b,0,Math.PI*2); c.fill();
    if (o.claws){ c.strokeStyle='#efe8d4'; c.lineWidth=0.9; for (let i=-1;i<=1;i++){ c.beginPath(); c.moveTo(hx2+i*1.6,hy2+2); c.lineTo(hx2+i*2.2+s*0.6,hy2+6); c.stroke(); } }
  };
  const lhx = -sh-5*b, lhy = 6, rhx = sh+6*b, rhy = -4;
  arm(-1, -sh-6*b, -10, lhx, lhy);
  if (o.shield) mpShield(c, -sh-4*b, -2, o.shield);
  arm(1, sh+8*b, -14, rhx, rhy);
  if (o.weapon) mpWeapon(c, o.weapon, rhx, rhy+2, o.weaponAng!==undefined ? o.weaponAng : 0.35, Math.min(1.15, b*(o.weaponScale||1)), o);
  if (o.offhand) mpWeapon(c, o.offhand, lhx, lhy+2, -0.25, b, o);
  // neck and head
  c.fillStyle = skinD; c.fillRect(-3*hs,hy+6*hs,6*hs,6);
  c.save(); c.translate(0,hy); c.scale(hs,hs);
  mpHead(c, o, skin, skinD, skinL);
  c.restore();
  if (o.aura) udGlow(c, 0, -10, 42, o.aura, o.auraA||0.16);
}
function mpHead(c, o, skin, skinD, skinL){
  const head = o.head||'human', eyes = o.eyes;
  const face = (sx, sy)=>{ c.fillStyle = udRad(c,0,0,9*Math.max(sx,sy),[[0,skinL],[0.6,skin],[1,skinD]],-3,-4); c.beginPath(); c.ellipse(0,0,7.2*sx,8.8*sy,0,0,Math.PI*2); c.fill(); };
  if (head==='golem'){
    c.fillStyle = udLin(c,-8,-8,8,8,[[0,skinL],[0.5,skin],[1,skinD]]); c.fillRect(-7,-8,14,15);
    c.fillStyle='rgba(0,0,0,0.35)'; c.fillRect(-7,-1,14,1.2);
    c.fillStyle='#050505'; c.fillRect(-5,-3.5,3.4,2.2); c.fillRect(1.6,-3.5,3.4,2.2);
    const g = eyes||'255,170,60'; c.fillStyle=`rgb(${g})`; c.fillRect(-4.6,-3.1,2.6,1.4); c.fillRect(2,-3.1,2.6,1.4); udGlow(c,-3.3,-2.4,5,g,0.9); udGlow(c,3.3,-2.4,5,g,0.9);
    return;
  }
  if (head==='mandible'){
    c.fillStyle = udRad(c,0,0,11,[[0,skinL],[0.5,skin],[1,skinD]],-3,-5); c.beginPath(); c.ellipse(0,-1,9,9.5,0,0,Math.PI*2); c.fill();
    for (const [x,y] of [[-4,-3],[4,-3],[0,-6],[-2.5,1],[2.5,1]]){ c.fillStyle='#0a0508'; c.beginPath(); c.arc(x,y,1.6,0,Math.PI*2); c.fill(); c.fillStyle='rgba(255,210,120,0.8)'; c.beginPath(); c.arc(x-0.4,y-0.4,0.5,0,Math.PI*2); c.fill(); }
    c.fillStyle='#e8dcc0'; for (const s of [-1,1]){ udCurve(c,[['M',s*3,5],['Q',s*10,8,s*4,13],['Q',s*6,8,s*1.5,7],['Z']]); c.fill(); }
    return;
  }
  if (head==='tentacle'){
    face(1.05,1.05);
    c.fillStyle = skinD; for (let i=-2;i<=2;i++){ c.strokeStyle = skin; c.lineWidth=1.8; c.lineCap='round'; c.beginPath(); c.moveTo(i*1.8,3); c.bezierCurveTo(i*2.5,9,i*1.2+2,12,i*2.2,16+Math.abs(i)); c.stroke(); }
    udEyes(c,0,-2,3.2,1.6,eyes||'230,240,180');
    return;
  }
  if (head==='hood'){
    c.fillStyle = udLin(c,-10,-12,10,8,[[0,mpTone(o.cloth||'#3a2a44',0.2)],[1,mpTone(o.cloth||'#3a2a44',-0.6)]]);
    udCurve(c,[['M',-10,10],['Q',-12,-8,0,-13],['Q',12,-8,10,10],['Q',0,6,-10,10],['Z']]); c.fill();
    c.fillStyle = udRad(c,0,1,8,[[0,'#050307'],[0.8,'#0c0810'],[1,'rgba(12,8,16,0)']]); c.beginPath(); c.ellipse(0,1,6,8,0,0,Math.PI*2); c.fill();
    if (o.faceShow){ c.fillStyle = skin; c.beginPath(); c.ellipse(0,3,4,5,0,0,Math.PI*2); c.fill(); }
    udEyes(c,0,0,2.6,1.3,eyes||'255,200,120');
    return;
  }
  if (head==='gnoll' || head==='canine' || head==='kobold' || head==='lizard' || head==='fish'){
    // animal-headed folk: a muzzle thrust toward the viewer
    const snout = head==='kobold' ? 0.8 : head==='fish' ? 0.6 : 1.1;
    face(head==='fish'?1.1:0.95, 0.95);
    c.fillStyle = udRad(c,0,5,7,[[0,skinL],[1,skinD]],-1,2); c.beginPath(); c.ellipse(0,4.5,4.6*snout,4.2,0,0,Math.PI*2); c.fill();
    c.fillStyle='#120a08'; c.beginPath(); c.ellipse(0,2.2,1.8,1.1,0,0,Math.PI*2); c.fill();
    c.fillStyle='#1a0707'; c.beginPath(); c.ellipse(0,7.2,3.6*snout,1.3,0,0,Math.PI*2); c.fill();
    c.fillStyle='#eee4cc'; for (let i=-2;i<=2;i++){ udCurve(c,[['M',i*1.3-0.5,6.4],['L',i*1.3+0.5,6.4],['L',i*1.3,8.2],['Z']]); c.fill(); }
    if (head==='gnoll'){ c.fillStyle=skinD; for (const s of [-1,1]){ c.beginPath(); c.ellipse(s*6,-8,2.6,4.4,s*0.4,0,Math.PI*2); c.fill(); } c.fillStyle=o.mane||'#3a2a18'; udCurve(c,[['M',-3,-9],['L',0,-14],['L',3,-9],['L',2,6],['L',-2,6],['Z']]); c.fill(); c.fillStyle='rgba(50,30,15,0.6)'; for (const [x,y] of [[-5,-3],[4,-4],[-3,2],[5,1]]){ c.beginPath(); c.arc(x,y,1,0,Math.PI*2); c.fill(); } }
    if (head==='kobold' || head==='lizard'){ c.save(); c.beginPath(); c.ellipse(0,0,7,8.6,0,0,Math.PI*2); c.clip(); mpScales(c,-8,-9,8,8,mpTone(skin,-0.35),1.3); c.restore(); if (head==='kobold'){ c.fillStyle='#e8dcc0'; for (const s of [-1,1]){ udCurve(c,[['M',s*4,-6],['L',s*8,-13],['L',s*6,-5],['Z']]); c.fill(); } } else { c.fillStyle=o.crest||'#c0462c'; udCurve(c,[['M',-2,-9],['L',0,-15],['L',2,-9],['L',1,-2],['L',-1,-2],['Z']]); c.fill(); } }
    if (head==='fish'){ for (const s of [-1,1]){ c.fillStyle = o.fin||mpTone(skin,-0.2); udCurve(c,[['M',s*6.5,-4],['L',s*13,-9],['L',s*12,-2],['L',s*14,3],['L',s*6.5,4],['Z']]); c.fill(); c.strokeStyle=skinD; c.lineWidth=0.5; c.beginPath(); c.moveTo(s*7,-2); c.lineTo(s*12,-6); c.moveTo(s*7,1); c.lineTo(s*13,1); c.stroke(); } c.fillStyle=o.fin||skinD; udCurve(c,[['M',-1.5,-8],['L',0,-15],['L',1.5,-8],['Z']]); c.fill(); }
    const big = head==='fish' ? 2 : 1.4;
    udEyes(c,0,-2.5,3.4,big,eyes||(head==='fish'?'230,240,200':'255,200,60'));
    return;
  }
  // human-like faces (human, goblin, orc, troll, dwarf, giant, hag, yeti, fiend, dryad, bugbear)
  const wide = head==='goblin' ? 1.15 : head==='orc'||head==='troll'||head==='bugbear' ? 1.08 : 1;
  if (head==='goblin' || head==='orc' || head==='troll' || head==='fiend' || head==='dryad' || head==='hag'){
    const ear = head==='goblin' ? 13 : head==='troll' ? 11 : 9;
    for (const s of [-1,1]){ c.fillStyle = skinD; udCurve(c,[['M',s*6,-3],['L',s*ear,-6-(head==='goblin'?2:0)],['L',s*6.5,2],['Z']]); c.fill(); }
  }
  if (head==='bugbear' || head==='yeti'){ c.fillStyle = o.hair||skinD; c.beginPath(); c.ellipse(0,-1,10,11,0,0,Math.PI*2); c.fill(); mpFur(c,-10,-11,10,9,70,mpTone(o.hair||skinD,-0.4),2.4,4); }
  face(wide, 1);
  if (head==='bugbear' || head==='yeti'){ c.fillStyle = mpTone(skin,0.1); c.beginPath(); c.ellipse(0,2,5,5.5,0,0,Math.PI*2); c.fill(); }
  // hair / helm first so eyes sit over them
  if (o.hair && head!=='bugbear' && head!=='yeti'){
    c.fillStyle = o.hair;
    if (head==='hag' || head==='dryad' || o.longHair){ udCurve(c,[['M',-8,2],['Q',-10,-12,0,-10],['Q',10,-12,8,2],['Q',11,10,9,16],['Q',6,6,6,-4],['Q',0,-7,-6,-4],['Q',-6,6,-9,16],['Q',-11,10,-8,2],['Z']]); c.fill(); if (head==='dryad'){ c.fillStyle='#4f8a3a'; for (const [x,y] of [[-6,-8],[0,-10],[6,-8],[-8,-2],[8,-2]]){ c.beginPath(); c.ellipse(x,y,2.6,1.4,x*0.1,0,Math.PI*2); c.fill(); } } }
    else { udCurve(c,[['M',-7.2,-1],['Q',-8,-10,0,-9.6],['Q',8,-10,7.2,-1],['Q',5,-6,0,-6],['Q',-5,-6,-7.2,-1],['Z']]); c.fill(); }
  }
  // brow shadow, eyes, nose, mouth
  c.fillStyle='rgba(0,0,0,0.25)'; c.fillRect(-6*wide,-3.6,12*wide,1.4);
  const eyeGlow = eyes || null;
  if (head==='fiend' || head==='troll' || head==='orc' || head==='goblin' || head==='yeti' || head==='bugbear') udEyes(c,0,-1.6,2.9*wide,1.25,eyeGlow||(head==='goblin'?'255,210,60':head==='fiend'?'255,120,40':null));
  else {
    for (const s of [-1,1]){ c.fillStyle='#f4efe6'; c.beginPath(); c.ellipse(s*2.9,-1.4,1.5,0.9,0,0,Math.PI*2); c.fill(); c.fillStyle = eyeGlow ? `rgb(${eyeGlow})` : '#3a2a1a'; c.beginPath(); c.arc(s*2.9,-1.4,0.7,0,Math.PI*2); c.fill(); }
    if (eyeGlow){ udGlow(c,-2.9,-1.4,3.5,eyeGlow,0.8); udGlow(c,2.9,-1.4,3.5,eyeGlow,0.8); }
  }
  c.fillStyle = mpTone(skin,-0.35);
  const nose = head==='goblin'||head==='hag'||head==='troll' ? 1.8 : 1;
  udCurve(c,[['M',0,-1],['L',-1.2*nose,3.2*nose*0.8+0.4],['L',1.2*nose,3.2*nose*0.8+0.4],['Z']]); c.fill();
  c.strokeStyle='#3a1c14'; c.lineWidth=0.7; c.beginPath(); c.moveTo(-2.4,5.4); c.quadraticCurveTo(0,head==='goblin'?7.4:6,2.4,5.4); c.stroke();
  if (head==='orc' || head==='troll'){ c.fillStyle='#f0e6cc'; for (const s of [-1,1]){ udCurve(c,[['M',s*2,6],['L',s*3.4,2],['L',s*3.2,6],['Z']]); c.fill(); } }
  if (head==='goblin'){ c.fillStyle='#fff'; for (let i=-1;i<=1;i++) c.fillRect(i*1.2-0.3,5.4,0.7,1); }
  if (head==='fiend' || o.horns){ c.fillStyle = o.hornCol||'#2a2020'; for (const s of [-1,1]){ udCurve(c,[['M',s*3,-7],['Q',s*9,-12,s*8,-19],['Q',s*6,-12,s*1,-8],['Z']]); c.fill(); } }
  if (o.beard){ c.fillStyle = o.beard; udCurve(c,[['M',-6.5,2],['Q',0,6,6.5,2],['Q',6,14,0,17],['Q',-6,14,-6.5,2],['Z']]); c.fill(); c.strokeStyle=mpTone(o.beard,-0.4); c.lineWidth=0.5; for (let i=-4;i<=4;i+=2){ c.beginPath(); c.moveTo(i,5); c.lineTo(i*0.8,15); c.stroke(); } c.strokeStyle='#3a1c14'; c.lineWidth=0.7; c.beginPath(); c.moveTo(-2,5.2); c.lineTo(2,5.2); c.stroke(); }
  if (o.warts){ c.fillStyle=mpTone(skin,-0.3); for (const [x,y] of [[2.5,1.2],[-3.5,3.5],[4,-5]]){ c.beginPath(); c.arc(x,y,0.7,0,Math.PI*2); c.fill(); } }
  // headgear
  const helm = o.helm;
  if (helm==='kettle' || helm==='great' || helm==='horned' || helm==='winged' || helm==='dwarf'){
    const st = o.helmCol||'#8a9096';
    c.fillStyle = udLin(c,-8,-11,8,0,[[0,mpTone(st,0.4)],[0.5,st],[1,mpTone(st,-0.55)]]);
    if (helm==='great'){ udCurve(c,[['M',-8,9],['L',-8.4,-4],['Q',0,-13,8.4,-4],['L',8,9],['Q',0,11,-8,9],['Z']]); c.fill(); c.fillStyle='#070707'; c.fillRect(-6,-2.4,12,2); c.fillRect(-0.8,-1,1.6,6); if (o.eyes){ udGlow(c,-3,-1.4,4,o.eyes,0.8); udGlow(c,3,-1.4,4,o.eyes,0.8); } }
    else { udCurve(c,[['M',-8.2,-1.5],['Q',-8,-12,0,-12],['Q',8,-12,8.2,-1.5],['Z']]); c.fill(); if (helm==='kettle'){ c.fillStyle = mpTone(st,-0.3); c.beginPath(); c.ellipse(0,-1.6,11,2,0,0,Math.PI*2); c.fill(); } if (helm==='dwarf'){ c.fillStyle='#b89a52'; c.fillRect(-8.3,-3,16.6,1.6); c.fillRect(-0.8,-11,1.6,9); } c.fillStyle=mpTone(st,-0.4); c.fillRect(-0.8,-2,1.6,5); }
    if (helm==='horned'){ c.fillStyle='#e8dcc0'; for (const s of [-1,1]){ udCurve(c,[['M',s*7,-6],['Q',s*15,-8,s*14,-18],['Q',s*11,-10,s*6,-9],['Z']]); c.fill(); } }
    if (helm==='winged'){ c.fillStyle='#e8e8e8'; for (const s of [-1,1]){ udCurve(c,[['M',s*7,-6],['L',s*15,-14],['L',s*13,-8],['L',s*16,-9],['L',s*8,-3],['Z']]); c.fill(); } }
  }
  if (helm==='crown' || o.crown){
    c.fillStyle = udLin(c,-7,-15,7,-8,[[0,'#ffe28a'],[1,'#8a6a22']]);
    udCurve(c,[['M',-6.5,-7],['L',-7,-14],['L',-4,-10],['L',-1.5,-15],['L',1.5,-10],['L',4,-15],['L',7,-14],['L',6.5,-7],['Z']]); c.fill();
    c.fillStyle='#c0303a'; c.beginPath(); c.arc(0,-9,1,0,Math.PI*2); c.fill();
  }
  if (helm==='cowl'){ c.fillStyle = o.cloth||'#4a3a30'; udCurve(c,[['M',-9,8],['Q',-10,-10,0,-12],['Q',10,-10,9,8],['L',6,6],['Q',7,-6,0,-7],['Q',-7,-6,-6,6],['Z']]); c.fill(); }
  if (helm==='bandana'){ c.fillStyle = o.band||'#8a2424'; udCurve(c,[['M',-7.4,-3],['Q',0,-8,7.4,-3],['L',7.4,-6],['Q',0,-11,-7.4,-6],['Z']]); c.fill(); udCurve(c,[['M',7,-5],['L',11,-2],['L',10,1],['Z']]); c.fill(); }
  if (o.mask){ c.fillStyle='#1b1b1f'; c.fillRect(-7,-3,14,3); }
}

// ---- four-legged beasts (side view) ----
function mpBeast(c, o){
  const fur = o.fur||'#7a6a58', furD = mpTone(fur,-0.55), furL = mpTone(fur,0.3), belly = o.belly||mpTone(fur,0.25);
  const L = o.len||1, H = o.tall||1, headT = o.head||'canine';
  const by = 12, bx = -2, brx = 24*L, bry = 12*H;
  const legTop = by+bry*0.4, legLen = (o.legs==='short'?14:o.legs==='long'?26:20)*H;
  const foot = legTop+legLen;
  // tail
  if (o.tail!=='none'){
    const tx = bx-brx+2, ty = by-4;
    c.strokeStyle = o.tail==='rat' ? '#c9a6a0' : furD; c.lineCap='round';
    if (o.tail==='rat'){ c.lineWidth=1.8; c.beginPath(); c.moveTo(tx,ty+6); c.quadraticCurveTo(tx-18,ty+2,tx-30,ty+16); c.stroke(); }
    else if (o.tail==='stub'){ c.fillStyle=furD; c.beginPath(); c.ellipse(tx-2,ty,4,3,0,0,Math.PI*2); c.fill(); }
    else if (o.tail==='spiked'){ c.lineWidth=3.5; c.beginPath(); c.moveTo(tx,ty); c.bezierCurveTo(tx-16,ty-4,tx-20,ty-26,tx-6,ty-34); c.stroke(); c.fillStyle='#d8ccb0'; for (let i=0;i<5;i++){ const px=tx-8-i*1.6+i*i*0.9, py=ty-18-i*3.4; udCurve(c,[['M',px,py],['L',px-5,py-2],['L',px,py+2],['Z']]); c.fill(); } }
    else if (o.tail==='cat'){ c.lineWidth=3; c.beginPath(); c.moveTo(tx,ty); c.bezierCurveTo(tx-14,ty+6,tx-20,ty-8,tx-14,ty-16); c.stroke(); }
    else { c.fillStyle = udLin(c,tx,ty,tx-22,ty+10,[[0,fur],[1,furD]]); udCurve(c,[['M',tx+2,ty-3],['Q',tx-18,ty-8,tx-24,ty+8],['Q',tx-14,ty+4,tx+2,ty+5],['Z']]); c.fill(); mpFur(c,tx-22,ty-4,tx,ty+6,20,furD,2.2,5); }
  }
  if (o.tentacles){ c.strokeStyle = furD; c.lineWidth=2.4; for (const s of [0,1]){ c.beginPath(); c.moveTo(bx+8,by-bry+2); c.bezierCurveTo(bx+2-s*6,by-bry-18,bx-16-s*8,by-bry-12,bx-20-s*8,by-bry-24); c.stroke(); c.fillStyle='#2b2f44'; c.beginPath(); c.ellipse(bx-20-s*8,by-bry-24,3.4,2,0.6,0,Math.PI*2); c.fill(); c.fillStyle='#c8d0ff'; for (let k=0;k<3;k++){ c.beginPath(); c.arc(bx-21-s*8+k*1.4,by-bry-25+k*0.6,0.5,0,Math.PI*2); c.fill(); } } }
  if (o.wings){ c.fillStyle = udLin(c,bx,by-bry,bx-10,by-bry-34,[[0,o.wingCol||furD],[1,mpTone(o.wingCol||furD,-0.4)]]); udCurve(c,[['M',bx+6,by-bry+2],['L',bx-4,by-bry-34],['L',bx-12,by-bry-20],['L',bx-22,by-bry-26],['L',bx-20,by-bry-10],['L',bx-30,by-bry-8],['Q',bx-14,by-bry+6,bx+6,by-bry+2],['Z']]); c.fill(); c.strokeStyle=mpTone(o.wingCol||furD,-0.6); c.lineWidth=0.8; c.beginPath(); c.moveTo(bx+4,by-bry+1); c.lineTo(bx-4,by-bry-34); c.moveTo(bx+2,by-bry+2); c.lineTo(bx-22,by-bry-26); c.moveTo(bx,by-bry+3); c.lineTo(bx-30,by-bry-8); c.stroke(); }
  // far legs
  const leg = (x, near)=>{
    const col = near ? fur : furD;
    c.fillStyle = udLin(c,x-4,0,x+4,0,[[0,mpTone(col,-0.4)],[0.5,col],[1,mpTone(col,-0.5)]]);
    udCurve(c,[['M',x-4.5*H,legTop-4],['L',x+4.5*H,legTop-4],['Q',x+3.2,legTop+legLen*0.5,x+2.4,foot-2],['L',x-2.2,foot-2],['Q',x-3.2,legTop+legLen*0.5,x-4.5*H,legTop-4],['Z']]); c.fill();
    if (o.hoof){ c.fillStyle='#1c1612'; c.fillRect(x-2.6,foot-3,5.2,3.2); }
    else { c.fillStyle = near ? furD : mpTone(furD,-0.3); c.beginPath(); c.ellipse(x+1.4,foot-1.2,4,2,0,0,Math.PI*2); c.fill(); if (o.claws){ c.strokeStyle='#e8e0cc'; c.lineWidth=0.6; for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(x+2.5+i*1.1,foot-0.6); c.lineTo(x+3.4+i*1.1,foot+1); c.stroke(); } } }
  };
  leg(bx-brx*0.62, false); leg(bx+brx*0.55, false);
  // body
  c.fillStyle = udRad(c,bx,by,brx*1.1,[[0,furL],[0.55,fur],[1,furD]],bx+brx*0.2,by-bry*0.6);
  c.beginPath(); c.ellipse(bx,by,brx,bry,0,0,Math.PI*2); c.fill();
  c.fillStyle = belly; c.globalAlpha=0.55; c.beginPath(); c.ellipse(bx+2,by+bry*0.55,brx*0.72,bry*0.36,0,0,Math.PI*2); c.fill(); c.globalAlpha=1;
  if (o.stripes){ c.strokeStyle=o.stripes; c.lineWidth=1.6; for (let i=0;i<6;i++){ const x=bx-brx*0.6+i*brx*0.24; c.beginPath(); c.moveTo(x,by-bry*0.9); c.quadraticCurveTo(x+3,by,x-1,by+bry*0.5); c.stroke(); } }
  if (o.spots){ c.fillStyle=o.spots; for (let i=0;i<14;i++){ c.beginPath(); c.ellipse(bx-brx*0.8+fpHash(i,1,3)*brx*1.6, by-bry*0.7+fpHash(i,2,3)*bry*1.1, 1.6,1.2,0,0,Math.PI*2); c.fill(); } }
  if (o.bristle){ c.fillStyle=furD; udCurve(c,[['M',bx-brx*0.6,by-bry+2],['L',bx-brx*0.3,by-bry-6],['L',bx,by-bry-2],['L',bx+brx*0.3,by-bry-8],['L',bx+brx*0.6,by-bry+2],['Z']]); c.fill(); }
  if (o.carapace){ c.strokeStyle=mpTone(fur,-0.6); c.lineWidth=0.9; for (let i=1;i<5;i++){ const x=bx-brx+i*brx*0.4; c.beginPath(); c.moveTo(x,by-bry*0.95); c.quadraticCurveTo(x+4,by,x,by+bry*0.9); c.stroke(); } }
  if (o.frost){ c.fillStyle='rgba(230,245,255,0.55)'; for (let i=0;i<10;i++){ c.beginPath(); c.arc(bx-brx+fpHash(i,3,8)*brx*2, by-bry+fpHash(i,4,8)*bry, 1,0,Math.PI*2); c.fill(); } }
  if (!o.carapace) mpFur(c,bx-brx*0.9,by-bry*0.9,bx+brx*0.8,by+bry*0.6,60,mpTone(fur,-0.35),2.4,11);
  // near legs
  leg(bx-brx*0.48, true); leg(bx+brx*0.68, true);
  // neck and head
  const nx = bx+brx*0.78, ny = by-bry*0.35;
  const hx = nx+ (o.headOut||10)*L, hy = ny-(o.headUp!==undefined?o.headUp:10)*H;
  c.fillStyle = udLin(c,nx,ny-8,hx,hy+8,[[0,fur],[1,furD]]);
  udCurve(c,[['M',nx-8,ny-bry*0.6],['Q',hx-6,hy-8,hx,hy-5],['L',hx+2,hy+7],['Q',nx,ny+10,nx-6,ny+bry*0.5],['Z']]); c.fill();
  if (o.mane){ c.fillStyle = o.mane; c.beginPath(); c.ellipse(hx-4,hy+1,10,11,0,0,Math.PI*2); c.fill(); mpFur(c,hx-14,hy-10,hx+4,hy+12,60,mpTone(o.mane,-0.4),3,21); }
  mpBeastHead(c, headT, hx, hy, o, fur, furD, furL);
}
function mpBeastHead(c, t, x, y, o, fur, furD, furL){
  const eyeCol = o.eyes;
  const eye = (ex, ey, r)=>{ c.fillStyle='#0c0806'; c.beginPath(); c.arc(ex,ey,r,0,Math.PI*2); c.fill(); if (eyeCol){ c.fillStyle=`rgb(${eyeCol})`; c.beginPath(); c.arc(ex,ey,r*0.6,0,Math.PI*2); c.fill(); udGlow(c,ex,ey,r*3,eyeCol,0.8); } else { c.fillStyle='rgba(255,255,255,0.85)'; c.beginPath(); c.arc(ex-r*0.35,ey-r*0.35,r*0.35,0,Math.PI*2); c.fill(); } };
  const skull = (rx, ry)=>{ c.fillStyle = udRad(c,x,y,rx*1.2,[[0,furL],[0.6,fur],[1,furD]],x-2,y-3); c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2); c.fill(); };
  if (t==='owl'){
    skull(10,10);
    c.fillStyle = mpTone(fur,0.35); c.beginPath(); c.ellipse(x+2,y+1,7.5,8,0,0,Math.PI*2); c.fill();
    for (const s of [-1,1]){ c.fillStyle='#f2d36a'; c.beginPath(); c.arc(x+2+s*3.4,y-1,2.6,0,Math.PI*2); c.fill(); c.fillStyle='#120a04'; c.beginPath(); c.arc(x+2+s*3.4,y-1,1.3,0,Math.PI*2); c.fill(); }
    c.fillStyle='#3a2a18'; udCurve(c,[['M',x,y+2],['L',x+4,y+2],['L',x+2,y+8],['Z']]); c.fill();
    c.fillStyle=furD; for (const s of [-1,1]){ udCurve(c,[['M',x+2+s*5,y-7],['L',x+2+s*8,y-14],['L',x+2+s*2,y-8],['Z']]); c.fill(); }
    return;
  }
  if (t==='bug'){
    skull(7,6);
    c.strokeStyle=furD; c.lineWidth=1.2; for (const s of [0,1]){ c.beginPath(); c.moveTo(x+2,y-4); c.quadraticCurveTo(x+10+s*4,y-16,x+16+s*4,y-12); c.stroke(); c.fillStyle='#c8733a'; c.beginPath(); c.arc(x+16+s*4,y-12,1.6,0,Math.PI*2); c.fill(); }
    eye(x+3,y-1,1.3); return;
  }
  // snouted heads, facing right
  const snoutL = t==='canine' ? 11 : t==='rat' ? 11 : t==='boar' ? 9 : t==='elk' ? 12 : t==='bear' ? 7 : t==='cat' ? 5 : t==='hyena' ? 9 : 8;
  const rx = t==='bear'||t==='cat' ? 8.5 : 7.5, ry = t==='rat' ? 6 : 7.5;
  if (t==='canine' || t==='hyena' || t==='cat' || t==='rat' || t==='bear'){
    const e = t==='bear' ? 'round' : t==='rat' ? 'rat' : 'pointed';
    c.fillStyle = furD;
    if (e==='round' || e==='rat'){ const er = e==='rat'?4.5:3.2; c.beginPath(); c.arc(x-3,y-ry+1,er,0,Math.PI*2); c.fill(); if (e==='rat'){ c.fillStyle='#d8a6a0'; c.beginPath(); c.arc(x-3,y-ry+1,er*0.6,0,Math.PI*2); c.fill(); } }
    else { udCurve(c,[['M',x-6,y-4],['L',x-4,y-ry-8],['L',x+1,y-5],['Z']]); c.fill(); udCurve(c,[['M',x-1,y-5],['L',x+2,y-ry-7],['L',x+5,y-4],['Z']]); c.fill(); }
  }
  skull(rx, ry);
  // muzzle
  c.fillStyle = udLin(c,x,y-4,x+snoutL+rx,y+4,[[0,fur],[1,furD]]);
  udCurve(c,[['M',x+2,y-5],['Q',x+rx+snoutL*0.6,y-4.5,x+rx+snoutL,y-0.5],['Q',x+rx+snoutL+1,y+3,x+rx+snoutL-1,y+4],['L',x+2,y+5.5],['Z']]); c.fill();
  const tipx = x+rx+snoutL;
  if (t==='boar'){ c.fillStyle='#caa0a0'; c.beginPath(); c.ellipse(tipx,y+0.5,2,3.2,0,0,Math.PI*2); c.fill(); c.fillStyle='#f4ecd8'; udCurve(c,[['M',tipx-5,y+3],['Q',tipx-1,y+2,tipx-2,y-4],['L',tipx-4,y+1],['Z']]); c.fill(); }
  else { c.fillStyle = t==='rat' ? '#d88a8a' : '#140c0a'; c.beginPath(); c.ellipse(tipx-0.5,y-0.2,1.8,1.5,0,0,Math.PI*2); c.fill(); }
  if (o.snarl !== false && t!=='elk'){
    c.fillStyle='#2a0a0a'; udCurve(c,[['M',x+4,y+3],['L',tipx-1,y+2.5],['L',tipx-3,y+6],['L',x+5,y+6],['Z']]); c.fill();
    c.fillStyle='#f0e8d4'; for (let i=0;i<4;i++){ const px = x+6+i*(tipx-x-9)/3; udCurve(c,[['M',px-0.6,y+2.7],['L',px+0.6,y+2.7],['L',px,y+4.8],['Z']]); c.fill(); }
  }
  if (t==='rat'){ c.strokeStyle='rgba(230,230,230,0.7)'; c.lineWidth=0.3; for (const d of [-1.5,0,1.5]){ c.beginPath(); c.moveTo(tipx-2,y); c.lineTo(tipx+6,y+d*1.4); c.stroke(); } }
  if (t==='cat'){ c.strokeStyle='rgba(240,240,240,0.7)'; c.lineWidth=0.3; for (const d of [-1.5,0,1.5]){ c.beginPath(); c.moveTo(tipx-2,y+1); c.lineTo(tipx+7,y+1+d*1.6); c.stroke(); } }
  if (t==='elk' && o.antlers!==false){
    c.strokeStyle='#d8c8a4'; c.lineWidth=1.6; c.lineCap='round';
    for (const s of [0,1]){ const ax=x-2+s*3; c.beginPath(); c.moveTo(ax,y-6); c.quadraticCurveTo(ax-8,y-18,ax-4,y-28); c.stroke(); c.beginPath(); c.moveTo(ax-5,y-14); c.lineTo(ax-12,y-18); c.moveTo(ax-5,y-20); c.lineTo(ax+2,y-24); c.moveTo(ax-4,y-24); c.lineTo(ax-10,y-30); c.stroke(); }
  }
  if (o.horns){ c.fillStyle='#e0d4b8'; udCurve(c,[['M',x-2,y-5],['Q',x-6,y-16,x+2,y-18],['Q',x-2,y-12,x+2,y-5],['Z']]); c.fill(); }
  eye(x+3, y-2.4, 1.5);
  if (o.breath){ udGlow(c,tipx+6,y+3,9,o.breath,0.7); }
}

// ---- dragons, wyverns, wyrms, drakes ----
function mpDragon(c, o){
  const sc = o.scale||'#8a2a24', scD = mpTone(sc,-0.6), scL = mpTone(sc,0.35), belly = o.belly||'#d8b878';
  // far wing
  if (o.wings!==false){
    c.fillStyle = udLin(c,-4,-20,-40,-44,[[0,mpTone(sc,-0.35)],[1,mpTone(sc,-0.7)]]);
    udCurve(c,[['M',2,-6],['L',-12,-46],['L',-20,-30],['L',-32,-42],['L',-34,-24],['L',-46,-28],['L',-38,-8],['Q',-18,-2,2,-6],['Z']]); c.fill();
  }
  // tail
  c.strokeStyle = udLin(c,-10,20,-46,30,[[0,sc],[1,scD]]); c.lineWidth = 8; c.lineCap='round';
  c.beginPath(); c.moveTo(-6,22); c.bezierCurveTo(-30,30,-40,18,-46,34); c.stroke();
  if (o.stinger){ c.fillStyle='#e8dcc0'; udCurve(c,[['M',-46,32],['L',-52,42],['L',-43,37],['Z']]); c.fill(); }
  c.fillStyle=scD; for (let i=0;i<5;i++){ const px=-12-i*7, py=24+Math.sin(i*1.3)*3; udCurve(c,[['M',px,py-3],['L',px-2,py-7],['L',px-4,py-3],['Z']]); c.fill(); }
  // legs
  const legs = o.legs===undefined ? 4 : o.legs;
  const dleg = (x, near)=>{ const col = near?sc:scD; c.fillStyle = udLin(c,x-5,0,x+5,0,[[0,mpTone(col,-0.4)],[0.5,col],[1,mpTone(col,-0.5)]]); udCurve(c,[['M',x-5,20],['L',x+5,20],['Q',x+6,34,x+3,46],['L',x-3,46],['Q',x-5,34,x-5,20],['Z']]); c.fill(); c.strokeStyle='#e8e0cc'; c.lineWidth=0.9; for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(x-1+i*2.2,46); c.lineTo(x+i*2.4,49); c.stroke(); } };
  if (legs>=4){ dleg(-14,false); dleg(12,false); }
  // body
  c.fillStyle = udRad(c,0,16,26,[[0,scL],[0.55,sc],[1,scD]],4,6);
  c.beginPath(); c.ellipse(0,16,22,13,0,0,Math.PI*2); c.fill();
  c.save(); c.beginPath(); c.ellipse(0,16,22,13,0,0,Math.PI*2); c.clip(); mpScales(c,-22,3,22,28,mpTone(sc,-0.4),1.8); c.restore();
  c.fillStyle = udLin(c,0,20,0,30,[[0,belly],[1,mpTone(belly,-0.4)]]); c.beginPath(); c.ellipse(4,25,15,4.5,0,0,Math.PI*2); c.fill();
  c.strokeStyle=mpTone(belly,-0.45); c.lineWidth=0.5; for (let x=-8;x<18;x+=3){ c.beginPath(); c.moveTo(x,21); c.lineTo(x,29); c.stroke(); }
  if (o.shell){ c.fillStyle = udRad(c,-2,6,22,[[0,'#7a8a5a'],[1,'#2c3420']],-6,0); udCurve(c,[['M',-22,14],['Q',-18,-8,0,-10],['Q',18,-8,22,14],['Z']]); c.fill(); c.strokeStyle='#1c2414'; c.lineWidth=0.8; for (const x of [-12,-4,4,12]){ c.beginPath(); c.moveTo(x,-7); c.lineTo(x*1.2,13); c.stroke(); } c.beginPath(); c.moveTo(-18,3); c.quadraticCurveTo(0,-1,18,3); c.stroke(); }
  if (o.flippers){ c.fillStyle=scD; for (const x of [-12,12]){ udCurve(c,[['M',x-3,24],['L',x+10,40],['L',x+2,38],['Z']]); c.fill(); } }
  if (legs>=2){ dleg(-10,true); dleg(16,true); }
  // spines along the back and up the neck
  c.fillStyle = o.spine||scD;
  for (let i=0;i<7;i++){ const px=-16+i*5, py=4-Math.sin(i/6*Math.PI)*2; udCurve(c,[['M',px,py+2],['L',px+2,py-5],['L',px+4,py+2],['Z']]); c.fill(); }
  // neck and head raised high
  const hx = o.neckOut!==undefined ? o.neckOut : 26, hy = o.neckUp!==undefined ? -30 + (30-o.neckUp) : -30;
  c.strokeStyle = udLin(c,14,10,hx,hy,[[0,sc],[1,scL]]); c.lineWidth=9; c.lineCap='round';
  c.beginPath(); c.moveTo(14,8); c.bezierCurveTo(24,-2,hx-8,hy+14,hx-2,hy+4); c.stroke();
  c.strokeStyle=belly; c.lineWidth=3; c.beginPath(); c.moveTo(18,8); c.bezierCurveTo(27,0,hx-4,hy+16,hx+1,hy+7); c.stroke();
  mpDragonHead(c, hx, hy, o, sc, scD, scL);
  // near wing
  if (o.wings!==false){
    c.fillStyle = udLin(c,6,-10,30,-48,[[0,mpTone(sc,-0.1)],[1,mpTone(sc,-0.55)]]);
    udCurve(c,[['M',4,-2],['L',12,-48],['L',16,-34],['L',26,-46],['L',24,-30],['L',38,-36],['L',30,-16],['Q',16,-4,4,-2],['Z']]); c.fill();
    c.strokeStyle=scD; c.lineWidth=1.1; c.beginPath(); c.moveTo(5,-3); c.lineTo(12,-48); c.moveTo(6,-4); c.lineTo(26,-46); c.moveTo(7,-4); c.lineTo(38,-36); c.stroke();
  }
  if (o.aura) udGlow(c,0,0,48,o.aura,0.14);
}
function mpDragonHead(c, x, y, o, sc, scD, scL){
  c.fillStyle = udRad(c,x,y,10,[[0,scL],[0.6,sc],[1,scD]],x-2,y-3);
  udCurve(c,[['M',x-6,y-5],['Q',x,y-9,x+6,y-5],['L',x+16,y-1],['Q',x+18,y+2,x+16,y+4],['L',x+6,y+7],['Q',x-4,y+8,x-6,y+2],['Z']]); c.fill();
  // horns
  c.fillStyle = o.hornCol||'#e0d4b8';
  udCurve(c,[['M',x-4,y-5],['Q',x-12,y-14,x-8,y-22],['Q',x-8,y-12,x+1,y-6],['Z']]); c.fill();
  udCurve(c,[['M',x+1,y-6],['Q',x-2,y-16,x+4,y-22],['Q',x+2,y-12,x+5,y-5],['Z']]); c.fill();
  // jaw open with teeth and breath
  c.fillStyle='#2a0808'; udCurve(c,[['M',x+2,y+3],['L',x+16,y+3],['L',x+13,y+9],['L',x+3,y+7],['Z']]); c.fill();
  c.fillStyle='#f0e8d4'; for (let i=0;i<5;i++){ const px=x+4+i*2.6; udCurve(c,[['M',px-0.5,y+3],['L',px+0.5,y+3],['L',px,y+5],['Z']]); c.fill(); }
  c.fillStyle=scD; udCurve(c,[['M',x+3,y+7],['L',x+13,y+9],['L',x+12,y+11],['L',x+2,y+9],['Z']]); c.fill();
  const eyeCol = o.eyes||'255,200,60';
  c.fillStyle=`rgb(${eyeCol})`; c.beginPath(); c.ellipse(x+3,y-2.5,1.8,1.1,-0.2,0,Math.PI*2); c.fill(); c.fillStyle='#000'; c.fillRect(x+2.8,y-3.4,0.5,1.8);
  udGlow(c,x+3,y-2.5,4,eyeCol,0.6);
  if (o.breath) udGlow(c,x+18,y+6,12,o.breath,0.9);
}

// ---- snakes, eels, leeches, worms ----
function mpSerpent(c, o){
  const sc = o.scale||'#4a6a3a', scD = mpTone(sc,-0.6), scL = mpTone(sc,0.35), belly = o.belly||mpTone(sc,0.45);
  const kind = o.kind||'snake', w = (o.thick||1)*7;
  if (kind==='worm'){
    // a huge segmented worm rearing out of the ground, round toothy maw toward us
    for (let i=6;i>=0;i--){
      const y = 44 - i*11, x = Math.sin(i*0.7)*6, r = w*1.7 - i*0.7;
      c.fillStyle = udRad(c,x,y,r*1.2,[[0,scL],[0.6,sc],[1,scD]],x-r*0.4,y-r*0.3); c.beginPath(); c.ellipse(x,y,r,r*0.62,0,0,Math.PI*2); c.fill();
      c.strokeStyle=scD; c.lineWidth=0.7; c.beginPath(); c.ellipse(x,y-r*0.3,r*0.98,r*0.25,0,0,Math.PI); c.stroke();
    }
    const mx0 = 0, my0 = -32, mr = w*1.9;
    c.fillStyle = udRad(c,mx0,my0,mr,[[0,'#1a0606'],[0.6,'#4a1010'],[1,scD]]); c.beginPath(); c.ellipse(mx0,my0,mr,mr*0.8,0,0,Math.PI*2); c.fill();
    c.fillStyle='#f0e6cc'; for (let a=0;a<14;a++){ const an=a/14*Math.PI*2, px=mx0+Math.cos(an)*mr*0.85, py=my0+Math.sin(an)*mr*0.68; udCurve(c,[['M',px,py],['L',mx0+Math.cos(an)*mr*0.5,my0+Math.sin(an)*mr*0.4],['L',mx0+Math.cos(an+0.2)*mr*0.85,my0+Math.sin(an+0.2)*mr*0.68],['Z']]); c.fill(); }
    c.fillStyle = mpTone(sc,-0.2); c.fillRect(-w*2.6,44,w*5.2,6);
    return;
  }
  if (kind==='centipede'){
    // remorhaz: a segmented many-legged body, back plates glowing with heat
    // segments follow one smooth curve from the tail on the ground up to the raised head
    const P0=[-36,32], P1=[-6,34], P2=[12,20], P3=[22,-6];
    const bez = t=>{ const u=1-t; return [u*u*u*P0[0]+3*u*u*t*P1[0]+3*u*t*t*P2[0]+t*t*t*P3[0], u*u*u*P0[1]+3*u*u*t*P1[1]+3*u*t*t*P2[1]+t*t*t*P3[1]]; };
    for (let i=0;i<9;i++){
      const [x,y] = bez(i/8);
      c.fillStyle = udRad(c,x,y,8,[[0,scL],[1,scD]],x-2,y-3); c.beginPath(); c.ellipse(x,y,6.5,5.5,0,0,Math.PI*2); c.fill();
      c.strokeStyle=scD; c.lineWidth=1.2; c.beginPath(); c.moveTo(x-2,y+4); c.lineTo(x-4,y+14); c.moveTo(x+2,y+4); c.lineTo(x+3,y+14); c.stroke();
      c.fillStyle='#ffb34a'; udCurve(c,[['M',x-2,y-4],['L',x,y-10],['L',x+2,y-4],['Z']]); c.fill(); udGlow(c,x,y-7,5,'255,150,50',0.6);
    }
    const hx=26, hy=-12;
    c.fillStyle = udRad(c,hx,hy,10,[[0,scL],[1,scD]],hx-2,hy-3); c.beginPath(); c.ellipse(hx,hy,9,7.5,0,0,Math.PI*2); c.fill();
    c.fillStyle='#e8dcc0'; for (const s of [-1,1]){ udCurve(c,[['M',hx+3,hy+s*3],['Q',hx+14,hy+s*6,hx+10,hy+s*10],['L',hx+6,hy+s*5],['Z']]); c.fill(); }
    udEyes(c,hx+2,hy-3,2.6,1.2,'120,220,255');
    return;
  }
  // coiled body (snake/eel/leech) with a raised head
  const coil = (y, rx, ry)=>{ c.fillStyle = udRad(c,0,y,rx,[[0,scL],[0.6,sc],[1,scD]],-rx*0.3,y-ry*0.4); c.beginPath(); c.ellipse(0,y,rx,ry,0,0,Math.PI*2); c.fill();
    if (o.bands){ c.save(); c.beginPath(); c.ellipse(0,y,rx,ry,0,0,Math.PI*2); c.clip(); c.fillStyle=o.bands; for (let x=-rx;x<rx;x+=6) c.fillRect(x,y-ry,2.4,ry*2); c.restore(); }
    if (kind==='leech'){ c.strokeStyle=scD; c.lineWidth=0.6; for (let x=-rx+3;x<rx;x+=3){ c.beginPath(); c.moveTo(x,y-ry*0.9); c.quadraticCurveTo(x+1,y,x,y+ry*0.9); c.stroke(); } }
    else { c.save(); c.beginPath(); c.ellipse(0,y,rx,ry,0,0,Math.PI*2); c.clip(); mpScales(c,-rx,y-ry,rx,y+ry,mpTone(sc,-0.4),1.4); c.restore(); } };
  coil(42, w*4.2, w*1.1); coil(34, w*3.4, w*1.05); coil(26, w*2.6, w*1);
  // rising neck
  c.strokeStyle = udLin(c,0,24,6,-20,[[0,sc],[1,scL]]); c.lineWidth = w*1.6; c.lineCap='round';
  c.beginPath(); c.moveTo(-4,26); c.bezierCurveTo(-14,8,10,0,4,-18); c.stroke();
  c.strokeStyle = belly; c.lineWidth = w*0.6; c.beginPath(); c.moveTo(-1,25); c.bezierCurveTo(-10,8,13,1,7,-17); c.stroke();
  if (kind==='eel'){ c.fillStyle = mpTone(sc,-0.2); udCurve(c,[['M',-8,16],['L',-16,4],['L',-8,8],['L',-12,-4],['L',-4,6],['Z']]); c.fill(); }
  // head
  const hx = 5, hy = -22;
  if (kind==='leech'){
    c.fillStyle = udRad(c,hx,hy,w*1.4,[[0,scL],[1,scD]]); c.beginPath(); c.ellipse(hx,hy,w*1.3,w*1.1,0,0,Math.PI*2); c.fill();
    c.fillStyle='#3a0a0a'; c.beginPath(); c.ellipse(hx,hy+1,w*0.8,w*0.65,0,0,Math.PI*2); c.fill();
    c.fillStyle='#e8d8c0'; for (let a=0;a<10;a++){ const an=a/10*Math.PI*2; c.beginPath(); c.arc(hx+Math.cos(an)*w*0.55,hy+1+Math.sin(an)*w*0.45,0.6,0,Math.PI*2); c.fill(); }
    return;
  }
  c.fillStyle = udRad(c,hx,hy,w*1.8,[[0,scL],[0.6,sc],[1,scD]],hx-2,hy-3);
  udCurve(c,[['M',hx-w*1.1,hy+2],['Q',hx-w*1.2,hy-w*1.2,hx,hy-w*1.25],['Q',hx+w*1.2,hy-w*1.2,hx+w*1.1,hy+2],['Q',hx+w*0.6,hy+w*1.2,hx,hy+w*1.3],['Q',hx-w*0.6,hy+w*1.2,hx-w*1.1,hy+2],['Z']]); c.fill();
  udEyes(c,hx,hy-w*0.3,w*0.55,w*0.2,o.eyes||'255,220,80');
  c.fillStyle='#2a0808'; c.beginPath(); c.ellipse(hx,hy+w*0.75,w*0.6,w*0.3,0,0,Math.PI*2); c.fill();
  c.fillStyle='#fff'; for (const s of [-1,1]){ udCurve(c,[['M',hx+s*w*0.35,hy+w*0.6],['L',hx+s*w*0.25,hy+w*1.05],['L',hx+s*w*0.15,hy+w*0.6],['Z']]); c.fill(); }
  if (kind==='snake'){ c.strokeStyle='#c02a3a'; c.lineWidth=0.7; c.beginPath(); c.moveTo(hx,hy+w*1.1); c.lineTo(hx,hy+w*1.9); c.lineTo(hx-1,hy+w*2.3); c.moveTo(hx,hy+w*1.9); c.lineTo(hx+1,hy+w*2.3); c.stroke(); }
  if (o.frill){ c.fillStyle = o.frill; for (const s of [-1,1]){ udCurve(c,[['M',hx+s*w*0.9,hy-2],['L',hx+s*w*2.2,hy-w*1.6],['L',hx+s*w*2,hy+w*0.4],['Z']]); c.fill(); } }
}

// ---- spiders, scorpions, crabs ----
function mpArachnid(c, o){
  const ch = o.chitin||'#3a3030', chD = mpTone(ch,-0.6), chL = mpTone(ch,0.4), kind = o.kind||'spider';
  const leg = (x0,y0,x1,y1,x2,y2,w)=>{ c.strokeStyle=chD; c.lineWidth=w*1.3; c.lineCap='round'; c.lineJoin='round'; c.beginPath(); c.moveTo(x0,y0); c.lineTo(x1,y1); c.lineTo(x2,y2); c.stroke(); c.strokeStyle=ch; c.lineWidth=w*0.8; c.beginPath(); c.moveTo(x0,y0); c.lineTo(x1,y1); c.lineTo(x2,y2); c.stroke(); };
  if (kind==='spider'){
    for (let i=0;i<4;i++) for (const s of [-1,1]) leg(s*6,14+i*2, s*(22+i*4),-2+i*6, s*(30+i*3),46-i*2, 2.2);
    c.fillStyle = udRad(c,0,-2,20,[[0,chL],[0.6,ch],[1,chD]],-5,-10); c.beginPath(); c.ellipse(0,-2,17,15,0,0,Math.PI*2); c.fill();
    if (o.mark){ c.fillStyle=o.mark; udCurve(c,[['M',0,-12],['L',4,-4],['L',0,0],['L',-4,-4],['Z']]); c.fill(); }
    c.fillStyle='rgba(255,255,255,0.12)'; for (let i=0;i<30;i++){ c.beginPath(); c.arc(-14+fpHash(i,1,5)*28,-14+fpHash(i,2,5)*24,0.6,0,Math.PI*2); c.fill(); }
    c.fillStyle = udRad(c,0,18,11,[[0,chL],[1,chD]],-3,14); c.beginPath(); c.ellipse(0,18,10,8,0,0,Math.PI*2); c.fill();
    for (const [x,y,r] of [[-3,15,1.6],[3,15,1.6],[-6,17,1],[6,17,1],[-1.5,19,0.9],[1.5,19,0.9]]){ c.fillStyle='#0a0000'; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); c.fillStyle=`rgb(${o.eyes||'255,40,40'})`; c.beginPath(); c.arc(x,y,r*0.55,0,Math.PI*2); c.fill(); }
    udGlow(c,0,16,8,o.eyes||'255,40,40',0.5);
    c.fillStyle='#1a0e0e'; for (const s of [-1,1]){ udCurve(c,[['M',s*2,23],['Q',s*4,29,s*1,31],['L',s*0.5,24],['Z']]); c.fill(); }
    if (o.frost){ c.fillStyle='rgba(230,245,255,0.6)'; for (let i=0;i<12;i++){ c.beginPath(); c.arc(-14+fpHash(i,3,6)*28,-14+fpHash(i,4,6)*24,1.1,0,Math.PI*2); c.fill(); } }
    return;
  }
  if (kind==='scorpion'){
    for (let i=0;i<4;i++) for (const s of [-1,1]) leg(s*6,20+i*3, s*(18+i*3),14+i*4, s*(24+i*3),46, 1.8);
    // tail arching overhead
    for (let i=0;i<6;i++){ const an = -0.4 + i*0.55, x = Math.sin(an)*14 - 4, y = 14 - Math.cos(an)*6 - i*8; c.fillStyle = udRad(c,x,y,6,[[0,chL],[1,chD]],x-1,y-2); c.beginPath(); c.ellipse(x,y,5-i*0.3,4.2-i*0.2,0,0,Math.PI*2); c.fill(); }
    c.fillStyle='#e8d0a0'; udCurve(c,[['M',6,-34],['Q',16,-38,12,-26],['L',8,-30],['Z']]); c.fill(); udGlow(c,12,-28,5,'180,255,120',0.5);
    c.fillStyle = udRad(c,0,24,16,[[0,chL],[0.6,ch],[1,chD]],-3,18); c.beginPath(); c.ellipse(0,24,13,10,0,0,Math.PI*2); c.fill();
    c.strokeStyle=chD; c.lineWidth=0.7; for (let y=18;y<32;y+=4){ c.beginPath(); c.moveTo(-12,y); c.quadraticCurveTo(0,y+2,12,y); c.stroke(); }
    for (const s of [-1,1]){ leg(s*8,26, s*20,22, s*24,10, 3); c.fillStyle = udRad(c,s*26,6,7,[[0,chL],[1,chD]],s*24,3); udCurve(c,[['M',s*20,10],['Q',s*22,-4,s*30,0],['L',s*27,6],['L',s*32,8],['Q',s*28,14,s*20,10],['Z']]); c.fill(); }
    udEyes(c,0,20,2.4,1,o.eyes||'255,200,80');
    return;
  }
  // crab
  for (let i=0;i<3;i++) for (const s of [-1,1]) leg(s*12,28+i*2, s*(26+i*3),22+i*4, s*(30+i*2),46, 2);
  c.fillStyle = udRad(c,0,22,24,[[0,chL],[0.6,ch],[1,chD]],-5,14); udCurve(c,[['M',-22,24],['Q',-20,6,0,6],['Q',20,6,22,24],['Q',0,36,-22,24],['Z']]); c.fill();
  c.fillStyle='rgba(255,255,255,0.15)'; for (let i=0;i<14;i++){ c.beginPath(); c.arc(-16+fpHash(i,1,9)*32,10+fpHash(i,2,9)*18,0.8,0,Math.PI*2); c.fill(); }
  for (const s of [-1,1]){
    leg(s*16,18, s*26,8, s*24,-4, 3.4);
    c.fillStyle = udRad(c,s*24,-10,9,[[0,chL],[1,chD]],s*22,-14); udCurve(c,[['M',s*18,-6],['Q',s*18,-22,s*30,-20],['L',s*26,-12],['L',s*32,-10],['Q',s*30,-2,s*18,-6],['Z']]); c.fill();
    c.strokeStyle=chD; c.lineWidth=1.2; c.beginPath(); c.moveTo(s*5,12); c.lineTo(s*6,4); c.stroke(); c.fillStyle='#0a0a0a'; c.beginPath(); c.arc(s*6,3.5,1.6,0,Math.PI*2); c.fill(); c.fillStyle='#fff'; c.beginPath(); c.arc(s*5.6,3,0.5,0,Math.PI*2); c.fill();
  }
}

// ---- oozes, jellies, mounds, water and wisps ----
function mpOoze(c, o){
  const col = o.col||'120,140,120', kind = o.kind||'ooze';
  if (kind==='wisp'){
    udGlow(c,0,0,34,col,0.5); udGlow(c,0,0,16,col,0.9);
    c.fillStyle='rgba(255,255,240,0.95)'; c.beginPath(); c.arc(0,0,5,0,Math.PI*2); c.fill();
    c.strokeStyle=`rgba(${col},0.5)`; c.lineWidth=1; for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(0,4); c.quadraticCurveTo(-6+i*6,20,-3+i*3,34); c.stroke(); }
    return;
  }
  if (kind==='mound'){
    c.fillStyle = udRad(c,0,14,34,[[0,'#6a8a44'],[0.6,'#3f5a2a'],[1,'#1c2a12']],-6,0);
    udCurve(c,[['M',-26,48],['Q',-32,10,-14,-14],['Q',0,-30,14,-14],['Q',32,10,26,48],['Z']]); c.fill();
    c.strokeStyle='#2a4018'; c.lineWidth=1.3; for (let i=0;i<14;i++){ const x=-22+fpHash(i,1,4)*44, y=-14+fpHash(i,2,4)*56; c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x+6,y+4,x-4,y+8,x+2,y+12); c.stroke(); }
    c.fillStyle='#7a9a4a'; for (let i=0;i<18;i++){ c.beginPath(); c.ellipse(-22+fpHash(i,3,4)*44,-12+fpHash(i,4,4)*50,2.6,1.2,fpHash(i,5,4)*3,0,Math.PI*2); c.fill(); }
    for (const s of [-1,1]){ c.strokeStyle='#3f5a2a'; c.lineWidth=5; c.lineCap='round'; c.beginPath(); c.moveTo(s*20,0); c.quadraticCurveTo(s*34,10,s*30,26); c.stroke(); }
    udEyes(c,0,-8,4,1.6,o.eyes||'230,220,120');
    return;
  }
  if (kind==='water' || kind==='fire'){
    // an elemental: a surging column of water shaped like a torso and arms
    c.fillStyle = udLin(c,0,-40,0,48,[[0,`rgba(${col},0.95)`],[1,`rgba(${col},0.6)`]]);
    udCurve(c,[['M',-24,48],['Q',-12,20,-14,0],['Q',-30,-8,-26,-22],['Q',-18,-18,-10,-18],['Q',-12,-40,0,-44],['Q',12,-40,10,-18],['Q',18,-18,26,-22],['Q',30,-8,14,0],['Q',12,20,24,48],['Z']]); c.fill();
    c.strokeStyle='rgba(255,255,255,0.55)'; c.lineWidth=1; for (let i=0;i<7;i++){ const y=-36+i*11; c.beginPath(); c.moveTo(-8,y); c.quadraticCurveTo(0,y-4,8,y+1); c.stroke(); }
    udEyes(c,0,-32,3.4,1.5,o.eyes||'230,250,255');
    udGlow(c,0,0,44,col,0.18);
    return;
  }
  if (kind==='jelly'){
    const bell = (x,y,s)=>{ c.fillStyle = udRad(c,x,y,10*s,[[0,`rgba(${col},0.9)`],[1,`rgba(${col},0.35)`]],x-2*s,y-4*s); udCurve(c,[['M',x-9*s,y+2*s],['Q',x-9*s,y-10*s,x,y-10*s],['Q',x+9*s,y-10*s,x+9*s,y+2*s],['Q',x,y+5*s,x-9*s,y+2*s],['Z']]); c.fill();
      c.strokeStyle=`rgba(${col},0.7)`; c.lineWidth=0.9*s; for (let i=-3;i<=3;i++){ c.beginPath(); c.moveTo(x+i*2.4*s,y+2*s); c.bezierCurveTo(x+i*3*s+3,y+10*s,x+i*2*s-3,y+16*s,x+i*2.6*s,y+24*s); c.stroke(); }
      udGlow(c,x,y-3*s,12*s,col,0.35); };
    bell(-14,-6,1); bell(12,-18,0.8); bell(4,10,0.9);
    return;
  }
  // a gelatinous blob with things dissolving inside it
  c.fillStyle = udRad(c,0,20,34,[[0,`rgba(${col},0.88)`],[0.7,`rgba(${col},0.72)`],[1,`rgba(${col},0.5)`]],-8,8);
  udCurve(c,[['M',-30,48],['Q',-36,20,-20,6],['Q',-10,-6,4,-2],['Q',22,0,28,16],['Q',36,32,30,48],['Z']]); c.fill();
  c.strokeStyle='rgba(255,255,255,0.35)'; c.lineWidth=1.2; c.beginPath(); c.moveTo(-18,10); c.quadraticCurveTo(-8,0,6,2); c.stroke();
  c.fillStyle='rgba(230,220,200,0.5)'; c.beginPath(); c.ellipse(-8,30,5,4,0.3,0,Math.PI*2); c.fill(); c.fillRect(6,24,10,2);
  c.fillStyle='rgba(255,255,255,0.3)'; for (let i=0;i<9;i++){ c.beginPath(); c.arc(-20+fpHash(i,1,7)*44,8+fpHash(i,2,7)*36,0.8+fpHash(i,3,7)*1.6,0,Math.PI*2); c.fill(); }
}

// ---- octopi, krakens, ropers, aberrations ----
function mpTentacled(c, o){
  const sk = o.skin||'#8a4a7a', skD = mpTone(sk,-0.6), skL = mpTone(sk,0.35), kind = o.kind||'octopus';
  const tent = (x0,y0,cx1,cy1,cx2,cy2,x1,y1,w)=>{ c.strokeStyle=skD; c.lineWidth=w*1.2; c.lineCap='round'; c.beginPath(); c.moveTo(x0,y0); c.bezierCurveTo(cx1,cy1,cx2,cy2,x1,y1); c.stroke(); c.strokeStyle=sk; c.lineWidth=w*0.85; c.beginPath(); c.moveTo(x0,y0); c.bezierCurveTo(cx1,cy1,cx2,cy2,x1,y1); c.stroke(); c.fillStyle=mpTone(sk,0.5); for (let t=0.2;t<0.95;t+=0.15){ const u=1-t, x=u*u*u*x0+3*u*u*t*cx1+3*u*t*t*cx2+t*t*t*x1, y=u*u*u*y0+3*u*u*t*cy1+3*u*t*t*cy2+t*t*t*y1; c.beginPath(); c.arc(x,y,w*0.22*(1-t*0.5),0,Math.PI*2); c.fill(); } };
  if (kind==='roper'){
    c.fillStyle = udLin(c,-14,0,14,0,[[0,skD],[0.5,sk],[1,skD]]); udCurve(c,[['M',-16,48],['Q',-12,0,0,-36],['Q',12,0,16,48],['Z']]); c.fill();
    c.strokeStyle='rgba(0,0,0,0.3)'; c.lineWidth=0.8; for (let y=-20;y<46;y+=6){ c.beginPath(); c.moveTo(-14*(y+36)/84,y); c.lineTo(14*(y+36)/84,y+1); c.stroke(); }
    udEyes(c,0,-14,0.01,2.6,o.eyes||'255,220,90');
    c.fillStyle='#1a0808'; c.beginPath(); c.ellipse(0,0,5,3,0,0,Math.PI*2); c.fill();
    c.fillStyle='#e8dcc0'; for (let i=-3;i<=3;i++) { udCurve(c,[['M',i*1.3-0.5,-2.5],['L',i*1.3+0.5,-2.5],['L',i*1.3,0],['Z']]); c.fill(); }
    for (const s of [-1,1]){ tent(s*6,-6, s*24,-18, s*34,6, s*28,26, 2); tent(s*8,4, s*20,10, s*30,30, s*22,40, 1.6); }
    return;
  }
  // tentacles below/around, then the body
  const n = o.arms||8;
  for (let i=0;i<n;i++){ const a = -0.4 + i/(n-1)*(Math.PI+0.8), ex = Math.cos(a)*38, ey = 18+Math.sin(a)*28; tent(Math.cos(a)*8,12, Math.cos(a)*22,18+Math.sin(a)*4, ex*0.9,ey+10, ex,ey+8, 4.4-i%3*0.6); }
  if (kind==='eye'){
    // an aberrant floating orb of flesh ringed in eyes
    c.fillStyle = udRad(c,0,-2,24,[[0,skL],[0.6,sk],[1,skD]],-6,-10); c.beginPath(); c.arc(0,-2,20,0,Math.PI*2); c.fill();
    c.fillStyle='#f4efe0'; c.beginPath(); c.arc(0,-2,10,0,Math.PI*2); c.fill();
    c.fillStyle=`rgb(${o.eyes||'200,60,200'})`; c.beginPath(); c.arc(0,-2,5.5,0,Math.PI*2); c.fill(); c.fillStyle='#000'; c.beginPath(); c.ellipse(0,-2,1.6,4.2,0,0,Math.PI*2); c.fill();
    udGlow(c,0,-2,14,o.eyes||'200,60,200',0.5);
    for (let i=0;i<7;i++){ const a=i/7*Math.PI*2, x=Math.cos(a)*15, y=-2+Math.sin(a)*15; c.fillStyle='#f4efe0'; c.beginPath(); c.arc(x,y,2.4,0,Math.PI*2); c.fill(); c.fillStyle='#200'; c.beginPath(); c.arc(x,y,1.1,0,Math.PI*2); c.fill(); }
    if (o.aura) udGlow(c,0,0,48,o.aura,0.2);
    return;
  }
  c.fillStyle = udRad(c,0,-8,26,[[0,skL],[0.6,sk],[1,skD]],-6,-18);
  udCurve(c,[['M',-16,14],['Q',-22,-10,-14,-28],['Q',0,-44,14,-28],['Q',22,-10,16,14],['Q',0,20,-16,14],['Z']]); c.fill();
  c.fillStyle='rgba(0,0,0,0.2)'; for (let i=0;i<10;i++){ c.beginPath(); c.arc(-12+fpHash(i,1,3)*24,-30+fpHash(i,2,3)*36,1+fpHash(i,3,3)*1.5,0,Math.PI*2); c.fill(); }
  for (const s of [-1,1]){ c.fillStyle='#f0e0a0'; c.beginPath(); c.ellipse(s*7,4,4,3,0,0,Math.PI*2); c.fill(); c.fillStyle='#000'; c.fillRect(s*7-2.6,3.4,5.2,1.3); }
  if (o.eyes){ udGlow(c,-7,4,6,o.eyes,0.7); udGlow(c,7,4,6,o.eyes,0.7); }
  if (o.crown){ c.fillStyle='#caa24a'; udCurve(c,[['M',-10,-30],['L',-12,-40],['L',-6,-34],['L',0,-44],['L',6,-34],['L',12,-40],['L',10,-30],['Z']]); c.fill(); }
  if (o.aura) udGlow(c,0,-6,48,o.aura,0.2);
}

// ---- birds ----
function mpBird(c, o){
  const f = o.feather||'#6a5a48', fD = mpTone(f,-0.6), fL = mpTone(f,0.35);
  for (const s of [-1,1]){
    c.fillStyle = udLin(c,s*6,-10,s*42,10,[[0,f],[1,fD]]);
    udCurve(c,[['M',s*8,-14],['Q',s*30,-30,s*46,-18],['L',s*42,-12],['L',s*46,-6],['L',s*38,-4],['L',s*42,4],['L',s*32,4],['L',s*34,12],['Q',s*18,8,s*8,6],['Z']]); c.fill();
    c.strokeStyle=fD; c.lineWidth=0.6; for (let i=0;i<5;i++){ c.beginPath(); c.moveTo(s*(12+i*5),-6); c.lineTo(s*(22+i*5),8-i); c.stroke(); }
  }
  c.fillStyle = udRad(c,0,10,18,[[0,fL],[0.6,f],[1,fD]],-3,2); c.beginPath(); c.ellipse(0,10,12,18,0,0,Math.PI*2); c.fill();
  mpFur(c,-10,-4,10,26,40,fD,2.4,31);
  c.strokeStyle='#d8a040'; c.lineWidth=1.6; for (const s of [-1,1]){ c.beginPath(); c.moveTo(s*4,26); c.lineTo(s*5,46); c.stroke(); for (let i=-1;i<=1;i++){ c.beginPath(); c.moveTo(s*5,46); c.lineTo(s*5+i*3,49); c.stroke(); } }
  const hy = -14;
  if (o.owl){
    c.fillStyle = udRad(c,0,hy,12,[[0,fL],[1,fD]],-2,hy-3); c.beginPath(); c.ellipse(0,hy,11,10,0,0,Math.PI*2); c.fill();
    c.fillStyle = mpTone(f,0.45); c.beginPath(); c.ellipse(-4.5,hy,5,5,0,0,Math.PI*2); c.ellipse(4.5,hy,5,5,0,0,Math.PI*2); c.fill();
    for (const s of [-1,1]){ c.fillStyle='#f2c040'; c.beginPath(); c.arc(s*4.5,hy,3,0,Math.PI*2); c.fill(); c.fillStyle='#000'; c.beginPath(); c.arc(s*4.5,hy,1.6,0,Math.PI*2); c.fill(); c.fillStyle='#fff'; c.beginPath(); c.arc(s*4,hy-0.6,0.5,0,Math.PI*2); c.fill(); }
    c.fillStyle='#3a2a18'; udCurve(c,[['M',-1.4,hy+2],['L',1.4,hy+2],['L',0,hy+6],['Z']]); c.fill();
    c.fillStyle=fD; for (const s of [-1,1]){ udCurve(c,[['M',s*5,hy-8],['L',s*9,hy-15],['L',s*2,hy-9],['Z']]); c.fill(); }
    return;
  }
  // vulture/hawk: bald or feathered head, hooked beak
  c.strokeStyle = o.bald ? '#c89080' : f; c.lineWidth=4; c.lineCap='round'; c.beginPath(); c.moveTo(0,-4); c.lineTo(2,hy+4); c.stroke();
  if (o.bald){ c.fillStyle = f; c.beginPath(); c.ellipse(0,-4,9,4,0,0,Math.PI*2); c.fill(); mpFur(c,-9,-7,9,-1,20,fD,2,3); }
  c.fillStyle = udRad(c,2,hy,7,[[0,o.bald?'#e0a898':fL],[1,o.bald?'#8a4a40':fD]],0,hy-2); c.beginPath(); c.ellipse(2,hy,5.5,5,0,0,Math.PI*2); c.fill();
  c.fillStyle='#e0c060'; udCurve(c,[['M',5,hy-1],['Q',12,hy-1,11,hy+4],['L',9,hy+2.4],['L',5,hy+2.4],['Z']]); c.fill();
  c.fillStyle='#1a0a00'; c.beginPath(); c.arc(3,hy-1.6,1.2,0,Math.PI*2); c.fill(); c.fillStyle='#fff'; c.beginPath(); c.arc(2.7,hy-2,0.4,0,Math.PI*2); c.fill();
}

// ---- sharks, eels-in-the-water, piranhas ----
function mpFish(c, o){
  const sk = o.skin||'#6a7a8a', skD = mpTone(sk,-0.55), belly = o.belly||'#e0e4e8';
  const L = o.len||1;
  c.save(); c.scale(L,1);
  c.fillStyle = skD; udCurve(c,[['M',-30,8],['L',-46,-8],['L',-40,10],['L',-46,26],['Z']]); c.fill();
  c.fillStyle = udLin(c,0,-10,0,24,[[0,mpTone(sk,0.2)],[0.55,sk],[0.6,belly],[1,mpTone(belly,-0.3)]]);
  udCurve(c,[['M',-32,10],['Q',-10,-8,20,-2],['Q',38,2,44,12],['Q',34,20,20,22],['Q',-10,26,-32,10],['Z']]); c.fill();
  c.fillStyle = skD; udCurve(c,[['M',-2,-4],['L',6,-22],['L',12,-2],['Z']]); c.fill();
  udCurve(c,[['M',6,18],['L',-4,32],['L',16,20],['Z']]); c.fill();
  c.strokeStyle=skD; c.lineWidth=0.7; for (let i=0;i<4;i++){ c.beginPath(); c.moveTo(24+i*2.4,4); c.lineTo(22+i*2.4,12); c.stroke(); }
  c.fillStyle='#1a0808'; udCurve(c,[['M',30,14],['Q',38,14,43,13],['Q',38,20,30,17],['Z']]); c.fill();
  c.fillStyle='#fff'; for (let i=0;i<6;i++){ const px=32+i*1.8; udCurve(c,[['M',px-0.5,14],['L',px+0.5,14],['L',px,15.8],['Z']]); c.fill(); }
  c.restore();
  c.fillStyle='#050505'; c.beginPath(); c.arc(36*L,6,1.6,0,Math.PI*2); c.fill(); c.fillStyle='rgba(255,255,255,0.8)'; c.beginPath(); c.arc(35.6*L,5.5,0.5,0,Math.PI*2); c.fill();
  if (o.stripes){ c.strokeStyle=o.stripes; c.lineWidth=2; for (let i=0;i<4;i++){ c.beginPath(); c.moveTo((-14+i*9)*L,-2); c.lineTo((-12+i*9)*L,10); c.stroke(); } }
}

// ---- whirlwinds and dust devils ----
function mpVortex(c, o){
  const col = o.col||'200,180,140';
  for (let i=0;i<14;i++){
    const y = 48 - i*6.4, r = 4 + i*2.2 + Math.sin(i)*1.5;
    c.strokeStyle = `rgba(${col},${0.35+0.4*(i%2)})`; c.lineWidth = 2.2;
    c.beginPath(); c.ellipse(Math.sin(i*0.8)*4, y, r, r*0.28, 0, 0, Math.PI*2); c.stroke();
  }
  c.fillStyle=`rgba(${col},0.25)`; udCurve(c,[['M',-4,48],['L',4,48],['L',34,-40],['L',-34,-40],['Z']]); c.fill();
  c.fillStyle='rgba(160,128,80,0.6)';
  for (let i=0;i<30;i++){ c.beginPath(); c.arc(-30+fpHash(i,1,2)*60,-40+fpHash(i,2,2)*86,0.7,0,Math.PI*2); c.fill(); }
  if (o.eyes) udEyes(c,0,-26,4,1.6,o.eyes);
}

// ---- treants and the verdant horror ----
function mpTreant(c, o){
  const bark = o.bark||'#5a4028', barkD = mpTone(bark,-0.6), leaf = o.leaf||'#3f6a2c';
  // leafy crown
  for (let i=0;i<14;i++){ const x=-30+fpHash(i,1,1)*60, y=-44+fpHash(i,2,1)*22, r=8+fpHash(i,3,1)*6; c.fillStyle = udRad(c,x,y,r,[[0,mpTone(leaf,0.35)],[1,mpTone(leaf,-0.5)]],x-2,y-3); c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); }
  // branch arms
  for (const s of [-1,1]){ c.strokeStyle=bark; c.lineWidth=6; c.lineCap='round'; c.beginPath(); c.moveTo(s*10,-14); c.quadraticCurveTo(s*30,-18,s*34,4); c.stroke(); c.lineWidth=2.4; c.beginPath(); c.moveTo(s*32,0); c.lineTo(s*40,8); c.moveTo(s*33,2); c.lineTo(s*36,12); c.moveTo(s*31,-6); c.lineTo(s*40,-10); c.stroke(); }
  // trunk body with roots for legs
  c.fillStyle = udLin(c,-14,0,14,0,[[0,barkD],[0.45,mpTone(bark,0.25)],[1,barkD]]);
  udCurve(c,[['M',-12,-30],['L',12,-30],['Q',14,10,16,34],['L',22,48],['L',10,44],['L',4,48],['L',0,40],['L',-4,48],['L',-10,44],['L',-22,48],['L',-16,34],['Q',-14,10,-12,-30],['Z']]); c.fill();
  c.strokeStyle='rgba(20,12,4,0.6)'; c.lineWidth=0.9; for (let i=0;i<8;i++){ const x=-10+i*2.8; c.beginPath(); c.moveTo(x,-28); c.bezierCurveTo(x+2,-10,x-2,10,x+1,36); c.stroke(); }
  // a face in the bark
  c.fillStyle='#120a04'; c.beginPath(); c.ellipse(-4.5,-16,2.4,1.6,0.2,0,Math.PI*2); c.ellipse(4.5,-16,2.4,1.6,-0.2,0,Math.PI*2); c.fill();
  udGlow(c,-4.5,-16,4,o.eyes||'200,255,120',0.8); udGlow(c,4.5,-16,4,o.eyes||'200,255,120',0.8);
  c.fillStyle='#120a04'; udCurve(c,[['M',-5,-8],['Q',0,-4,5,-8],['Q',0,-2,-5,-8],['Z']]); c.fill();
  if (o.thorns){ c.fillStyle='#d8c8a0'; for (let i=0;i<18;i++){ const x=-14+fpHash(i,4,2)*28, y=-28+fpHash(i,5,2)*64, s=fpHash(i,6,2)>0.5?1:-1; udCurve(c,[['M',x,y],['L',x+s*5,y-2],['L',x,y+2],['Z']]); c.fill(); } }
  if (o.flowers){ for (let i=0;i<8;i++){ const x=-26+fpHash(i,7,1)*52, y=-44+fpHash(i,8,1)*20; c.fillStyle=o.flowers; c.beginPath(); c.arc(x,y,1.8,0,Math.PI*2); c.fill(); } }
}

// ---- hydras ----
function mpHydra(c, o){
  const sc = o.scale||'#4a7a4a', scD = mpTone(sc,-0.6), scL = mpTone(sc,0.35);
  c.fillStyle = scD; for (const x of [-14,14]) c.fillRect(x-4,24,8,22);
  c.fillStyle = udRad(c,0,24,26,[[0,scL],[0.6,sc],[1,scD]],-4,14); c.beginPath(); c.ellipse(0,24,24,14,0,0,Math.PI*2); c.fill();
  c.save(); c.beginPath(); c.ellipse(0,24,24,14,0,0,Math.PI*2); c.clip(); mpScales(c,-24,10,24,38,mpTone(sc,-0.4),1.8); c.restore();
  const heads = o.heads||5;
  for (let i=0;i<heads;i++){
    const t = heads===1 ? 0.5 : i/(heads-1), x1 = -30+t*60, y1 = -26-Math.sin(t*Math.PI)*18;
    c.strokeStyle = udLin(c,0,14,x1,y1,[[0,sc],[1,scL]]); c.lineWidth=6; c.lineCap='round';
    c.beginPath(); c.moveTo(-8+t*16,14); c.bezierCurveTo(-10+t*20,-2,x1*0.8,y1+14,x1,y1+2); c.stroke();
    c.fillStyle = udRad(c,x1,y1,6,[[0,scL],[1,scD]],x1-1,y1-2);
    udCurve(c,[['M',x1-5,y1+1],['Q',x1-4,y1-6,x1+2,y1-5],['L',x1+9,y1-1],['L',x1+8,y1+3],['L',x1+2,y1+5],['Q',x1-4,y1+5,x1-5,y1+1],['Z']]); c.fill();
    c.fillStyle='#2a0808'; udCurve(c,[['M',x1+2,y1+1.5],['L',x1+9,y1+1],['L',x1+7,y1+4],['Z']]); c.fill();
    c.fillStyle=`rgb(${o.eyes||'255,200,60'})`; c.beginPath(); c.arc(x1+1,y1-2,0.9,0,Math.PI*2); c.fill();
  }
}

// ---- frogs, toads and crocodiles ----
function mpFrog(c, o){
  const sk = o.skin||'#5a8a3a', skD = mpTone(sk,-0.55), skL = mpTone(sk,0.35), belly = o.belly||'#d8d098';
  if (o.croc){
    c.fillStyle = skD; for (const x of [-18,12]) c.fillRect(x-3,26,7,18);
    c.strokeStyle = sk; c.lineWidth = 8; c.lineCap='round'; c.beginPath(); c.moveTo(-18,26); c.quadraticCurveTo(-36,30,-46,40); c.stroke();
    c.fillStyle = udLin(c,0,14,0,38,[[0,skL],[0.6,sk],[1,skD]]); udCurve(c,[['M',-24,26],['Q',-20,14,0,14],['L',44,20],['Q',48,24,44,28],['L',0,36],['Q',-20,36,-24,26],['Z']]); c.fill();
    c.fillStyle=skD; for (let i=0;i<9;i++){ const x=-20+i*6; udCurve(c,[['M',x,16],['L',x+2,11],['L',x+4,16],['Z']]); c.fill(); }
    c.fillStyle='#f0e8d4'; for (let i=0;i<8;i++){ const x=18+i*3.2; udCurve(c,[['M',x,26],['L',x+1,23],['L',x+2,26],['Z']]); c.fill(); }
    c.fillStyle=skD; for (const x of [-12,20]) c.fillRect(x-3,28,7,18);
    udEyes(c,14,15,0.01,1.6,'230,200,60');
    return;
  }
  for (const s of [-1,1]){ c.fillStyle = skD; c.beginPath(); c.ellipse(s*22,38,12,9,s*0.4,0,Math.PI*2); c.fill(); c.fillStyle=sk; c.beginPath(); c.ellipse(s*30,46,7,3,0,0,Math.PI*2); c.fill(); }
  c.fillStyle = udRad(c,0,20,32,[[0,skL],[0.6,sk],[1,skD]],-6,8); c.beginPath(); c.ellipse(0,22,26,22,0,0,Math.PI*2); c.fill();
  c.fillStyle = belly; c.beginPath(); c.ellipse(0,32,16,12,0,0,Math.PI*2); c.fill();
  if (o.warts){ c.fillStyle=skD; for (let i=0;i<16;i++){ c.beginPath(); c.arc(-20+fpHash(i,1,6)*40,4+fpHash(i,2,6)*22,1+fpHash(i,3,6)*1.2,0,Math.PI*2); c.fill(); } }
  if (o.spots){ c.fillStyle=o.spots; for (let i=0;i<10;i++){ c.beginPath(); c.arc(-18+fpHash(i,4,6)*36,4+fpHash(i,5,6)*20,1.6,0,Math.PI*2); c.fill(); } }
  for (const s of [-1,1]){ c.fillStyle = sk; c.beginPath(); c.arc(s*11,2,7,0,Math.PI*2); c.fill(); c.fillStyle='#e8d060'; c.beginPath(); c.arc(s*11,1.5,4.4,0,Math.PI*2); c.fill(); c.fillStyle='#000'; c.beginPath(); c.ellipse(s*11,1.5,3,1.2,0,0,Math.PI*2); c.fill(); }
  c.strokeStyle='#2a1810'; c.lineWidth=1.1; c.beginPath(); c.moveTo(-18,16); c.quadraticCurveTo(0,24,18,16); c.stroke();
  for (const s of [-1,1]){ c.fillStyle=sk; c.beginPath(); c.ellipse(s*10,44,6,3,0,0,Math.PI*2); c.fill(); }
}

// ---- xorn: a three-armed boulder with a mouth on top ----
function mpXorn(c, o){
  const st = '#7a6a5a', stD = mpTone(st,-0.6), stL = mpTone(st,0.35);
  for (const s of [-1,0,1]){ c.fillStyle=stD; c.fillRect(s*14-3,34,6,14); }
  for (const s of [-1,1]){ c.strokeStyle=st; c.lineWidth=5; c.lineCap='round'; c.beginPath(); c.moveTo(s*14,4); c.quadraticCurveTo(s*30,6,s*32,22); c.stroke(); mpWeapon(c,'claws',s*32,22,0,1.3); }
  c.fillStyle = udRad(c,0,14,26,[[0,stL],[0.6,st],[1,stD]],-6,2);
  udCurve(c,[['M',-22,30],['Q',-26,4,-14,-10],['L',14,-10],['Q',26,4,22,30],['Q',0,40,-22,30],['Z']]); c.fill();
  c.strokeStyle='rgba(20,14,10,0.6)'; c.lineWidth=0.8; for (let i=0;i<8;i++){ const x=-18+fpHash(i,1,3)*36, y=-6+fpHash(i,2,3)*32; c.beginPath(); c.moveTo(x,y); c.lineTo(x+4,y+3); c.lineTo(x+2,y+7); c.stroke(); }
  for (const [x,y] of [[-9,6],[9,6],[0,-2]]){ c.fillStyle='#0a0808'; c.beginPath(); c.arc(x,y,2.6,0,Math.PI*2); c.fill(); c.fillStyle='#f0c060'; c.beginPath(); c.arc(x,y,1.4,0,Math.PI*2); c.fill(); udGlow(c,x,y,5,'240,190,90',0.6); }
  c.fillStyle='#1a0a06'; c.beginPath(); c.ellipse(0,-11,12,4,0,0,Math.PI*2); c.fill();
  c.fillStyle='#e8dcc0'; for (let i=-4;i<=4;i++){ udCurve(c,[['M',i*2.6-0.8,-13],['L',i*2.6+0.8,-13],['L',i*2.6,-9],['Z']]); c.fill(); }
}

// a pack: several copies of one painter, staggered
function mpSwarm(c, o){
  const spots = o.spots||[[-18,10,0.55],[16,4,0.5],[0,20,0.6]];
  for (const [x,y,s] of spots){ c.save(); c.translate(x,y); c.scale(s,s); o.paint(c, o.o||{}); c.restore(); }
}

// which painter (and options) every living creature uses. h is standing
// height relative to an ordinary man-sized monster.
const MP = (paint, o, h, extra)=>Object.assign({paint, o:o||{}, h:h||1}, extra||{});
const HUM = (o,h,x)=>MP(mpHumanoid,o,h,x);
const BST = (o,h)=>MP(mpBeast,o,h);
const DRG = (o,h)=>MP(mpDragon,o,h);
const GIANT = (skin, extra)=>Object.assign({head:'human', bulk:1.45, skin, outfit:'fur', furCol:'#6b5236', weapon:'club', weaponScale:1.2, beard:mpTone(skin,-0.6), hair:mpTone(skin,-0.6)}, extra||{});
const TROLL = (skin, extra)=>Object.assign({head:'troll', bulk:1.3, skin, outfit:'loin', cloth:'#3a2a1a', claws:true, feet:'claw', hair:'#2a3020', eyes:'255,210,60'}, extra||{});
const MONSTER_PORTRAITS = {
  // ---- the core roster ----
  'giant rat':        BST({head:'rat', fur:'#6e5a4a', tail:'rat', legs:'short', len:0.9, eyes:'255,60,60'}, 0.42),
  'kobold':           HUM({head:'kobold', skin:'#a0522d', outfit:'rags', cloth:'#5a4a30', weapon:'spear', tail:true, tailCol:'#7a3e22', feet:'claw', headScale:1.15}, 0.66),
  'kobold miner':     HUM({head:'kobold', skin:'#8a4e2e', outfit:'leather', cloth:'#4a3a28', weapon:'hammer', tail:true, tailCol:'#6a3a20', feet:'claw', headScale:1.15, helm:'kettle', helmCol:'#8a7a5a'}, 0.66),
  'goblin':           HUM({head:'goblin', skin:'#6f9a4a', outfit:'rags', cloth:'#5a3a24', weapon:'scimitar', shield:{col:'#5a3a20',rim:'#6a6a6a'}, headScale:1.25, feet:'none'}, 0.72),
  'orc':              HUM({head:'orc', skin:'#5f8a45', outfit:'fur', furCol:'#4a3a28', weapon:'greataxe', bulk:1.15, hair:'#1a1a14', eyes:'255,80,40'}, 1.02),
  'gnoll':            HUM({head:'gnoll', skin:'#b8905a', outfit:'leather', cloth:'#4a3522', weapon:'spear', feet:'paw', claws:true, bulk:1.05}, 1.08),
  'hobgoblin':        HUM({head:'orc', skin:'#b85a3a', outfit:'chain', tabard:'#4a1a1a', emblem:'#d8b050', weapon:'sword', shield:{col:'#3a1a1a',rim:'#b8943a'}, helm:'kettle', helmCol:'#6a5a4a', hair:'#1a0a0a'}, 1.0),
  'bugbear':          HUM({head:'bugbear', skin:'#9a7a5a', hair:'#5a4028', outfit:'leather', cloth:'#3a2a1a', weapon:'mace', bulk:1.25, claws:true, eyes:'255,200,80'}, 1.12),
  'ogre':             HUM({head:'orc', skin:'#b09a6a', outfit:'loin', cloth:'#5a4028', weapon:'club', weaponScale:1.3, bulk:1.55, hair:'#2a2014'}, 1.22),
  'owlbear':          BST({head:'owl', fur:'#7a5a3a', tall:1.2, len:0.95, claws:true, tail:'stub'}, 0.95),
  'troll':            HUM(TROLL('#5a7a4a'), 1.18),
  'manticore':        BST({head:'cat', fur:'#b8844a', mane:'#6a3a1a', wings:true, wingCol:'#6a4a3a', tail:'spiked', claws:true, eyes:'255,120,60'}, 0.95),
  'wyvern':           DRG({scale:'#4a6a4a', belly:'#b8b890', legs:2, stinger:true, eyes:'255,220,80'}, 1.15),
  'hill giant':       HUM(GIANT('#c49a74'), 1.34),
  'hydra':            MP(mpHydra,{scale:'#4a7a4a'},1.1),
  'ancient dragon':   DRG({scale:'#a02a1e', belly:'#e0b870', breath:'255,120,40', eyes:'255,220,60', aura:'255,90,40'}, 1.34),
  // ---- the sea ----
  'giant crab':       MP(mpArachnid,{kind:'crab', chitin:'#b8503a'},0.62),
  'quipper swarm':    MP(mpSwarm,{paint:mpFish, o:{skin:'#7a8a9a', belly:'#e0b0a0'}, spots:[[-16,-10,0.42],[14,-4,0.4],[-4,12,0.44],[18,18,0.36]]},0.62),
  'merfolk raider':   HUM({head:'fish', skin:'#6a9aa8', outfit:'scales', fin:'#3a7a8a', weapon:'trident', feet:'none'}, 1.0),
  'giant eel':        MP(mpSerpent,{kind:'eel', scale:'#4a6a58', belly:'#b8c098'},0.95),
  'reef shark':       MP(mpFish,{skin:'#6a7a8a'},0.62),
  'merrow':           HUM({head:'fish', skin:'#4f7a5a', outfit:'scales', fin:'#2f5a3a', weapon:'trident', bulk:1.35, claws:true, feet:'claw'}, 1.2),
  'giant octopus':    MP(mpTentacled,{skin:'#b0506a'},0.95),
  'giant jellyfish swarm': MP(mpOoze,{kind:'jelly', col:'200,150,220'},0.95),
  'sahuagin raider':  HUM({head:'fish', skin:'#3f7a6a', outfit:'scales', fin:'#2a5a4a', weapon:'trident', claws:true, feet:'claw', eyes:'255,220,80'}, 1.0),
  'hunter shark':     MP(mpFish,{skin:'#5a6a80', len:1.1},0.7),
  'sea hag':          HUM({head:'hag', skin:'#7a9a7a', hair:'#3a5a4a', outfit:'rags', cloth:'#2a3a30', claws:true, warts:true, eyes:'180,255,200'}, 0.96),
  'giant sea troll':  HUM(TROLL('#4a7a78',{hair:'#2a4a4a'}), 1.26),
  'plesiosaurus':     DRG({scale:'#5a7a5a', belly:'#c0c8a0', wings:false, legs:0, flippers:true, horns:false},1.05),
  'giant shark':      MP(mpFish,{skin:'#4a5a6a', len:1.2},0.8),
  'water elemental lord': MP(mpOoze,{kind:'water', col:'90,160,220'},1.25),
  'hydra of the tides': MP(mpHydra,{scale:'#3a6a78'},1.15),
  'the kraken':       MP(mpTentacled,{skin:'#5a3a6a', arms:10, eyes:'255,220,80', crown:false, aura:'120,80,200'},1.34),
  'dragon turtle':    DRG({scale:'#4a7a4a', belly:'#c8c090', wings:false, shell:true, breath:'220,240,255'},1.15),
  // ---- the castle garrison ----
  'bandit':           HUM({outfit:'leather', cloth:'#5a4a38', weapon:'dagger', helm:'bandana', band:'#6a2424', hair:'#3a2618', mask:true}),
  'thug':             HUM({outfit:'rags', cloth:'#4a4038', weapon:'club', bulk:1.2, hair:'#2a1a10', beard:'#2a1a10'}),
  'castle guard':     HUM({outfit:'chain', tabard:'#2a4a8a', emblem:'#d8b050', weapon:'spear', helm:'kettle', hair:'#5a3a20'}),
  'mercenary':        HUM({outfit:'leather', cloth:'#3a3a30', weapon:'axe', helm:'cowl', cloth2:'#3a3a30', beard:'#4a3018', hair:'#4a3018'}),
  'man-at-arms':      HUM({outfit:'chain', tabard:'#8a2424', emblem:'#e8e0c0', weapon:'sword', shield:{col:'#8a2424',rim:'#c8c8c8',emblem:'#e8e0c0'}, helm:'kettle'}),
  'duelist':          HUM({outfit:'leather', cloth:'#7a2a3a', weapon:'sword', weaponAng:0.8, cape:'#3a1a24', hair:'#1a1210'}),
  'guard captain':    HUM({outfit:'plate', tabard:'#2a4a8a', weapon:'sword', shield:{col:'#2a4a8a',rim:'#d8b050',emblem:'#d8b050'}, helm:'kettle', cape:'#2a3a6a'}),
  'veteran soldier':  HUM({outfit:'chain', tabard:'#4a5a3a', weapon:'axe', shield:{col:'#5a4a30',rim:'#8a8a8a'}, beard:'#8a8a8a', hair:'#8a8a8a'}),
  'knight':           HUM({outfit:'plate', weapon:'sword', shield:{col:'#e0e0e0',rim:'#8a8a8a',emblem:'#b02424'}, helm:'great', cape:'#8a2424'}, 1.04),
  'knight-sergeant':  HUM({outfit:'plate', weapon:'mace', shield:{col:'#2a5a2a',rim:'#c8c8c8',emblem:'#e0d080'}, helm:'kettle', beard:'#5a3a20'}, 1.04),
  'battle cleric':    HUM({outfit:'chain', tabard:'#e8e0c8', emblem:'#c89a2a', weapon:'hammer', shield:{col:'#e8e0c8',rim:'#c89a2a',emblem:'#c89a2a'}, hair:'#8a6a40'}),
  'warlord':          HUM({outfit:'plate', plate:'#6a6a6a', weapon:'greataxe', helm:'horned', cape:'#4a2a1a', bulk:1.15}, 1.08),
  'knight-captain':   HUM({outfit:'plate', weapon:'sword', shield:{col:'#2a2a6a',rim:'#d8b050',emblem:'#d8b050'}, helm:'great', cape:'#2a2a6a', gold:true}, 1.06),
  'champion duelist': HUM({outfit:'leather', cloth:'#5a1a2a', weapon:'sword', offhand:'dagger', cape:'#1a0a10', hair:'#1a1210', gold:true}, 1.02),
  "castellan's blade":HUM({outfit:'plate', plate:'#b0b8c0', weapon:'greatsword', helm:'winged', cape:'#6a1a1a'}, 1.08),
  'warlord commander':HUM({outfit:'plate', plate:'#5a5a5a', weapon:'greataxe', helm:'horned', cape:'#6a1a1a', bulk:1.2}, 1.1),
  'high commander':   HUM({outfit:'plate', plate:'#c0a060', weapon:'sword', shield:{col:'#6a1a1a',rim:'#e0c060',emblem:'#e0c060'}, helm:'great', cape:'#6a1a1a', gold:true}, 1.1),
  'royal champion':   HUM({outfit:'plate', plate:'#d0b060', weapon:'greatsword', helm:'winged', helmCol:'#d0b060', cape:'#3a1a6a', gold:true}, 1.12),
  'pretender knight': HUM({outfit:'plate', plate:'#3a3a44', weapon:'sword', shield:{col:'#1a1a1a',rim:'#8a1a1a',emblem:'#8a1a1a'}, helm:'great', helmCol:'#3a3a44', eyes:'255,60,40', cape:'#1a0a0a'}, 1.1),
  'the usurper king': HUM({outfit:'plate', plate:'#d0b060', weapon:'greatsword', crown:true, cape:'#4a1a6a', beard:'#3a2010', hair:'#3a2010', gold:true, aura:'255,210,120'}, 1.14),
  'castellan usurper':HUM({outfit:'plate', plate:'#c0a060', weapon:'greatsword', crown:true, cape:'#6a1a1a', beard:'#5a3a20', hair:'#5a3a20', gold:true, aura:'255,210,120'}, 1.14),
  // ---- the drowned cult ----
  'fanatic':          HUM({outfit:'robe', cloth:'#7a2a24', head:'hood', weapon:'dagger', eyes:'255,160,90'}),
  'cult acolyte':     HUM({outfit:'robe', cloth:'#4a2a5a', head:'hood', weapon:'dagger', trim:'#8a6a2a'}),
  'tide cultist':     HUM({outfit:'robe', cloth:'#1f5a6a', head:'hood', weapon:'trident', eyes:'140,255,230'}),
  'cult zealot':      HUM({outfit:'robe', cloth:'#8a2020', head:'hood', weapon:'sword', trim:'#1a1a1a'}),
  'deep cultist':     HUM({outfit:'robe', cloth:'#1a3a44', head:'fish', skin:'#6a9a9a', fin:'#2a5a5a', weapon:'dagger'}),
  'cult priest':      HUM({outfit:'robe', cloth:'#3a1a4a', head:'hood', faceShow:true, weapon:'staff', gem:'200,120,255', trim:'#b8943a', sigil:'200,120,255'}),
  'fanged initiate':  HUM({outfit:'robe', cloth:'#5a1a1a', head:'hood', weapon:'dagger', eyes:'255,40,40', claws:true}),
  'aberrant thrall':  HUM({outfit:'loin', skin:'#8a7aa0', cloth:'#2a1a3a', head:'tentacle', claws:true}),
  'cult inquisitor':  HUM({outfit:'robe', cloth:'#1a1a1f', head:'hood', weapon:'sword', trim:'#8a1a1a', eyes:'255,80,60'}),
  'deep one hybrid':  HUM({outfit:'scales', skin:'#4a8a7a', head:'fish', fin:'#2a6a5a', claws:true, feet:'claw', weapon:'claws'}),
  'tentacled horror': MP(mpTentacled,{skin:'#6a3a7a', arms:6, eyes:'220,255,120'},1.05),
  'cult high priest': HUM({outfit:'robe', cloth:'#2a0a3a', head:'hood', weapon:'staff', gem:'255,120,255', trim:'#d8b050', sigil:'255,120,255', aura:'200,90,255'}, 1.04),
  'mind-touched zealot': HUM({outfit:'robe', cloth:'#5a2a5a', head:'hood', weapon:'sword', eyes:'230,120,255', aura:'200,90,255', auraA:0.08}),
  'aberration':       MP(mpTentacled,{kind:'eye', skin:'#7a4a6a', arms:7, eyes:'220,60,200'},1.0),
  'star-touched prophet': HUM({outfit:'robe', cloth:'#1a2a5a', head:'hood', weapon:'staff', gem:'200,220,255', trim:'#d8d8f0', sigil:'200,220,255', aura:'150,180,255'}, 1.04),
  'deep one elder':   HUM({outfit:'scales', skin:'#3a7a6a', head:'fish', fin:'#1a5a4a', weapon:'trident', crown:true, bulk:1.2, claws:true, feet:'claw'}, 1.1),
  'chosen of the deep': MP(mpTentacled,{skin:'#2a6a6a', arms:8, eyes:'120,255,220', aura:'90,220,200'},1.15),
  'avatar of the depths': MP(mpTentacled,{kind:'eye', skin:'#3a3a7a', arms:9, eyes:'120,200,255', aura:'120,160,255'},1.25),
  'high prophet of the abyss': HUM({outfit:'robe', cloth:'#1a0a2a', head:'tentacle', skin:'#7a6a9a', weapon:'staff', gem:'200,255,120', trim:'#d8b050', crown:true, aura:'160,90,255'}, 1.1),
  "the drowned god's herald": MP(mpTentacled,{skin:'#2a3a5a', arms:12, eyes:'255,240,120', crown:true, aura:'90,140,255'},1.34),
  // ---- the mines ----
  'giant spider':     MP(mpArachnid,{chitin:'#3a302c', mark:'#b02424'},0.72),
  'duergar scout':    HUM({skin:'#7a7a80', outfit:'leather', cloth:'#3a3438', weapon:'dagger', beard:'#4a4a50', hair:'#4a4a50', helm:'dwarf', helmCol:'#5a5a60', bulk:1.15, eyes:'255,120,60'}, 0.74),
  'rust monster':     BST({head:'bug', fur:'#b85a2a', carapace:true, tail:'bushy', legs:'short'}, 0.62),
  'gray ooze':        MP(mpOoze,{col:'130,140,130'},0.62),
  'duergar warrior':  HUM({skin:'#7a7a80', outfit:'chain', weapon:'axe', shield:{col:'#3a3a40',rim:'#8a7a50'}, beard:'#4a4a50', helm:'dwarf', helmCol:'#5a5a60', bulk:1.2, eyes:'255,120,60'}, 0.78),
  'ochre jelly':      MP(mpOoze,{col:'200,160,60'},0.68),
  'cave troll':       HUM(TROLL('#6a6a6a',{hair:'#2a2a2a'}), 1.2),
  'duergar warlord':  HUM({skin:'#7a7a80', outfit:'plate', plate:'#5a5a62', weapon:'hammer', beard:'#3a3a40', helm:'horned', helmCol:'#4a4a52', bulk:1.25, eyes:'255,120,60', cape:'#3a1a1a'}, 0.84),
  'umber hulk':       HUM({head:'mandible', skin:'#4a3a30', outfit:'none', claws:true, feet:'claw', bulk:1.5}, 1.2),
  'animated statue':  HUM({head:'golem', skin:'#9a9a98', outfit:'stone', weapon:'sword', eyes:'140,200,255'}, 1.08),
  'mine golem':       HUM({head:'golem', skin:'#7a6a58', outfit:'stone', ore:true, bulk:1.35, eyes:'255,170,60'}, 1.15),
  'roper':            MP(mpTentacled,{kind:'roper', skin:'#7a7060'},1.0),
  'iron golem':       HUM({head:'golem', skin:'#6a7078', outfit:'metal', plate:'#6a7078', bulk:1.45, runes:'255,140,60', eyes:'255,140,60', weapon:'greatsword'}, 1.25),
  'xorn':             MP(mpXorn,{},0.8),
  'stone giant':      HUM(GIANT('#8a8a88',{outfit:'loin', cloth:'#4a4038', beard:false, hair:'#4a4a48'}), 1.34),
  'purple worm':      MP(mpSerpent,{kind:'worm', scale:'#6a3a7a', thick:1.3},1.3),
  'deep dwarf king':  HUM({skin:'#8a8088', outfit:'plate', plate:'#8a8a92', weapon:'hammer', beard:'#8a8a8a', crown:true, bulk:1.3, cape:'#4a1a1a', gold:true}, 0.9),
  'the buried titan': HUM({head:'golem', skin:'#6a5a4a', outfit:'stone', bulk:1.6, runes:'255,200,90', eyes:'255,200,90', aura:'255,180,80'}, 1.34),
  // ---- the forest ----
  'wolf':             BST({head:'canine', fur:'#7a7470', eyes:'255,210,90'}, 0.58),
  'brown bear':       BST({head:'bear', fur:'#6a4a30', tall:1.2, len:1.05, claws:true, tail:'stub', snarl:true}, 0.82),
  'bear':             BST({head:'bear', fur:'#6a4a30', tall:1.2, claws:true, tail:'stub'}, 0.78),
  'dire wolf':        BST({head:'canine', fur:'#4a4a50', tall:1.1, len:1.1, eyes:'255,120,60', bristle:true}, 0.7),
  'dire bear':        BST({head:'bear', fur:'#3a2a20', tall:1.3, len:1.1, claws:true, tail:'stub', bristle:true, eyes:'255,120,60'}, 0.9),
  'giant boar':       BST({head:'boar', fur:'#5a4030', legs:'short', hoof:true, tail:'stub', bristle:true}, 0.66),
  'dryad':            HUM({head:'dryad', skin:'#7aa86a', hair:'#3a6a2a', outfit:'vines', feet:'none', weapon:'staff', gem:'180,255,140'}, 1.0),
  'giant elk':        BST({head:'elk', fur:'#8a6a48', legs:'long', hoof:true, tail:'stub', snarl:false, tall:1.1}, 1.05),
  'winter wolf':      BST({head:'canine', fur:'#d8e0e8', eyes:'140,210,255', frost:true, breath:'200,235,255'}, 0.64),
  'winter wolf alpha':BST({head:'canine', fur:'#e8eef4', eyes:'140,210,255', frost:true, breath:'200,235,255', tall:1.15, len:1.1, bristle:true}, 0.74),
  'displacer beast':  BST({head:'cat', fur:'#3a4058', tentacles:true, tail:'cat', eyes:'120,255,160'}, 0.66),
  'alpha displacer beast': BST({head:'cat', fur:'#2a3048', tentacles:true, tail:'cat', eyes:'120,255,160', tall:1.1, len:1.1}, 0.76),
  'panther':          BST({head:'cat', fur:'#1f1f24', tail:'cat', eyes:'160,255,120'}, 0.56),
  'forest troll':     HUM(TROLL('#4a6a3a',{hair:'#2a3a1a'}), 1.2),
  'treant':           MP(mpTreant,{},1.25),
  'shambling mound':  MP(mpOoze,{kind:'mound'},0.95),
  'giant owl':        MP(mpBird,{feather:'#8a7458', owl:true},0.72),
  'hawk':             MP(mpBird,{feather:'#7a5a3a'},0.5),
  'elder treant':     MP(mpTreant,{bark:'#4a3420', leaf:'#2f5a24', flowers:'#e8d0f0'},1.34),
  'forest wyrm':      DRG({scale:'#3a6a3a', belly:'#b8c088', legs:2, breath:'150,255,90', eyes:'255,240,90'}, 1.1),
  'greater forest wyrm': DRG({scale:'#2a5a2a', belly:'#a8b078', breath:'150,255,90', eyes:'255,240,90'}, 1.22),
  'ancient dryad queen': HUM({head:'dryad', skin:'#8ab87a', hair:'#4a8a3a', outfit:'vines', feet:'none', weapon:'staff', gem:'200,255,160', crown:true, aura:'160,255,120'}, 1.08),
  'the verdant horror': MP(mpTreant,{bark:'#2a3a1a', leaf:'#2a4a1a', thorns:true, flowers:'#c02a4a', eyes:'255,80,80'},1.34),
  // ---- the swamp ----
  'giant frog':       MP(mpFrog,{skin:'#5a8a3a'},0.5),
  'lizardfolk':       HUM({head:'lizard', skin:'#5a7a4a', outfit:'scales', weapon:'spear', shield:{col:'#6a5030',rim:'#3a2a18'}, tail:true, tailCol:'#4a6a3a', feet:'claw'}),
  'giant leech':      MP(mpSerpent,{kind:'leech', scale:'#4a3a38'},0.5),
  'giant toad':       MP(mpFrog,{skin:'#7a6a3a', warts:true},0.56),
  'lizardfolk shaman':HUM({head:'lizard', skin:'#4a7a5a', outfit:'robe', cloth:'#3a4a2a', weapon:'staff', gem:'150,255,150', tail:true, tailCol:'#3a6a4a', crest:'#3a8ac0'}),
  'black dragon wyrmling': DRG({scale:'#2a3a30', belly:'#6a7a5a', breath:'150,220,80'}, 0.72),
  'will-o-wisp':      MP(mpOoze,{kind:'wisp', col:'170,255,210'},0.5, {lift:0.28}),
  'giant constrictor snake': MP(mpSerpent,{scale:'#6a7a3a', bands:'rgba(40,30,10,0.5)'},0.8),
  'lizardfolk chieftain': HUM({head:'lizard', skin:'#4a6a3a', outfit:'scales', weapon:'greataxe', crown:true, cape:'#5a2a1a', tail:true, tailCol:'#3a5a2a', feet:'claw', bulk:1.2}, 1.1),
  'bog hag':          HUM({head:'hag', skin:'#8a8a5a', hair:'#3a3a28', outfit:'rags', cloth:'#3a3024', claws:true, warts:true, eyes:'255,220,80'}, 0.96),
  'black dragon':     DRG({scale:'#1f2a24', belly:'#5a6a4a', breath:'150,220,80', eyes:'180,255,90'}, 1.24),
  'giant crocodile':  MP(mpFrog,{croc:true, skin:'#4a5a3a'},0.52),
  'vine horror':      HUM({head:'golem', skin:'#3a5a2a', outfit:'vines', claws:true, feet:'claw', eyes:'255,220,80', bulk:1.1}),
  'poison wyrm':      MP(mpSerpent,{scale:'#5a8a3a', frill:'#b0402a', eyes:'255,240,90', thick:1.2},1.0),
  'swamp troll':      HUM(TROLL('#5a6a3a',{hair:'#3a4020'}), 1.2),
  'ancient black dragon': DRG({scale:'#1a2420', belly:'#4a5a3a', breath:'150,220,80', eyes:'180,255,90', aura:'120,200,60'}, 1.34),
  // ---- the desert ----
  'giant scorpion':   MP(mpArachnid,{kind:'scorpion', chitin:'#8a5a2a'},0.66),
  'jackal':           BST({head:'canine', fur:'#b89a6a', tall:0.9, len:0.9}, 0.5),
  'giant vulture':    MP(mpBird,{feather:'#4a3a30', bald:true},0.72),
  'dune bandit':      HUM({outfit:'leather', cloth:'#b89a6a', weapon:'scimitar', helm:'cowl', cloth2:'#d8c8a0', mask:true, skin:'#a07a58'}),
  'giant desert scorpion': MP(mpArachnid,{kind:'scorpion', chitin:'#b88a4a'},0.74),
  'sand golem':       HUM({head:'golem', skin:'#c8a878', outfit:'sand', bulk:1.3, eyes:'255,200,90'}, 1.12),
  'giant hyena pack': MP(mpSwarm,{paint:mpBeast, o:{head:'hyena', fur:'#9a7a4a', spots:'rgba(50,30,15,0.7)', bristle:true}, spots:[[-18,-4,0.62],[16,6,0.58],[-2,14,0.66]]},0.66),
  'dust mephit':      HUM({head:'fiend', skin:'#a89070', outfit:'none', wings:'bat', wingCol:'#8a7458', claws:true, feet:'claw', eyes:'255,210,120'}, 0.62, {lift:0.18}),
  'sandworm':         MP(mpSerpent,{kind:'worm', scale:'#b89a6a'},1.15),
  'blue dragon wyrmling': DRG({scale:'#2a4a8a', belly:'#b0c0d8', breath:'140,200,255'}, 0.72),
  'giant scorpion swarm': MP(mpSwarm,{paint:mpArachnid, o:{kind:'scorpion', chitin:'#8a5a2a'}, spots:[[-18,4,0.5],[16,0,0.46],[0,18,0.55]]},0.62),
  'dust devil':       MP(mpVortex,{col:'200,176,130', eyes:'255,220,140'},1.15),
  'blue dragon':      DRG({scale:'#2a4a8a', belly:'#a0b0c8', breath:'140,200,255', eyes:'200,240,255'}, 1.24),
  'sand giant':       HUM(GIANT('#b08a60',{outfit:'loin', cloth:'#8a6a40', helm:'cowl', cloth2:'#c8b088'}), 1.34),
  'greater sandworm': MP(mpSerpent,{kind:'worm', scale:'#a88a5a', thick:1.35},1.34),
  'the sandstorm titan': HUM({head:'golem', skin:'#c8a070', outfit:'sand', bulk:1.6, eyes:'255,220,140', aura:'230,200,140', auraA:0.3}, 1.34),
  'ancient blue dragon': DRG({scale:'#1f3a7a', belly:'#90a0c0', breath:'140,200,255', eyes:'200,240,255', aura:'120,170,255'}, 1.34),
  // ---- the tundra ----
  'ice mephit':       HUM({head:'fiend', skin:'#a8d0e8', outfit:'ice', wings:'bat', wingCol:'#c8e4f4', claws:true, feet:'claw', eyes:'200,240,255'}, 0.62, {lift:0.18}),
  'yeti':             HUM({head:'yeti', skin:'#c8c0b8', hair:'#e8e8ec', outfit:'fur', furCol:'#e8e8ec', claws:true, feet:'claw', bulk:1.35, eyes:'140,210,255'}, 1.18),
  'yeti alpha':       HUM({head:'yeti', skin:'#c0b8b0', hair:'#f4f4f8', outfit:'fur', furCol:'#f4f4f8', claws:true, feet:'claw', bulk:1.5, eyes:'140,210,255'}, 1.26),
  'frost spider':     MP(mpArachnid,{chitin:'#8aa8c0', frost:true, eyes:'140,220,255'},0.72),
  'polar bear':       BST({head:'bear', fur:'#e0e4e8', tall:1.25, len:1.1, claws:true, tail:'stub'}, 0.86),
  'frost troll':      HUM(TROLL('#8ab0c0',{hair:'#d8e8f0', eyes:'140,210,255'}), 1.2),
  'ice golem':        HUM({head:'golem', skin:'#a8d0e8', outfit:'ice', bulk:1.3, eyes:'180,240,255'}, 1.12),
  'ice golem elder':  HUM({head:'golem', skin:'#98c4e0', outfit:'ice', bulk:1.5, eyes:'180,240,255', aura:'180,230,255'}, 1.25),
  'white dragon wyrmling': DRG({scale:'#c8d8e8', belly:'#8aa0b8', breath:'220,240,255', eyes:'120,200,255'}, 0.72),
  'remorhaz':         MP(mpSerpent,{kind:'centipede', scale:'#8aa0b0'},0.8),
  'remorhaz elder':   MP(mpSerpent,{kind:'centipede', scale:'#6a8898'},0.95),
  'frost giant':      HUM(GIANT('#a8c8d8',{outfit:'chain', weapon:'greataxe', beard:'#e8f0f8', hair:'#e8f0f8', helm:'horned', helmCol:'#6a7888'}), 1.34),
  'frost giant jarl': HUM(GIANT('#98bcd0',{outfit:'plate', plate:'#8a9aa8', weapon:'greataxe', beard:'#f0f4f8', hair:'#f0f4f8', crown:true, cape:'#2a3a6a'}), 1.34),
  'frost giant warlord': HUM(GIANT('#98bcd0',{outfit:'plate', plate:'#6a7a88', weapon:'greatsword', beard:'#e8eef4', helm:'horned', helmCol:'#4a5a68', cape:'#6a1a1a'}), 1.34),
  'white dragon':     DRG({scale:'#d8e4f0', belly:'#9ab0c4', breath:'220,240,255', eyes:'120,200,255'}, 1.24),
  'the frozen titan': HUM({head:'golem', skin:'#a8c8e0', outfit:'ice', bulk:1.6, eyes:'180,240,255', aura:'180,230,255', auraA:0.25}, 1.34),
  'ancient white dragon': DRG({scale:'#e8f0f8', belly:'#a8bcd0', breath:'220,240,255', eyes:'120,200,255', aura:'200,230,255'}, 1.34),
  // ---- familiars and summons ----
  'imp':              HUM({head:'fiend', skin:'#b03a2a', outfit:'none', wings:'bat', wingCol:'#6a1a1a', tail:'spade', tailCol:'#8a2a1a', claws:true, feet:'claw'}, 0.55, {lift:0.15}),
  'vrock':            HUM({head:'fiend', skin:'#6a7a4a', outfit:'none', wings:'feather', wingCol:'#4a4a2a', claws:true, feet:'claw', eyes:'255,80,40'}, 1.0),
  'succubus':         HUM({head:'fiend', skin:'#c87a8a', hair:'#1a0a14', longHair:true, outfit:'leather', cloth:'#3a0a1a', wings:'bat', wingCol:'#4a0a1a', tail:'spade', tailCol:'#8a2a3a'}, 0.98),
  'balor':            HUM({head:'fiend', skin:'#8a1a0a', outfit:'loin', cloth:'#1a0a0a', wings:'bat', wingCol:'#3a0a0a', weapon:'sword', bulk:1.5, eyes:'255,180,40', aura:'255,90,20', auraA:0.3}, 1.3),
};
const MONSTER_PORTRAIT_KEYS = Object.keys(MONSTER_PORTRAITS).sort((a,b)=>b.length-a.length);
// every creature's painted figure, undead or not - the exact name first,
// then the longest known name it contains (so "Champion dire wolf" or
// "Grimjaw the ogre" or "your wolf companion" still resolve)
function monsterPortraitFor(nm, undead){
  const ud = undeadPortraitFor(nm, undead);
  if (ud) return ud;
  if (!nm) return null;
  const n = String(nm).toLowerCase();
  if (MONSTER_PORTRAITS[n]) return MONSTER_PORTRAITS[n];
  for (const k of MONSTER_PORTRAIT_KEYS) if (n.includes(k)) return MONSTER_PORTRAITS[k];
  return null;
}

// ---------- painted objects ----------
// everything on the floor that isn't a creature - treasure, loot, shrines,
// headstones, portals, the flame on a wall torch - painted the same way as
// the monsters (the -50..50 box, resting on y=46) instead of flat one-color
// shapes, and shared by the 3D view and the top-down map
function obShadow(c, x, y, rx, ry){
  c.fillStyle = udRad(c, x, y, rx, [[0,'rgba(0,0,0,0.45)'],[1,'rgba(0,0,0,0)']]);
  c.save(); c.translate(x,y); c.scale(1, ry/rx); c.beginPath(); c.arc(0,0,rx,0,Math.PI*2); c.fill(); c.restore();
}
function obStone(c, x0, x1, base){
  return udLin(c, x0, 0, x1, 0, [[0,mpTone(base,-0.45)],[0.35,mpTone(base,0.18)],[0.6,base],[1,mpTone(base,-0.5)]]);
}
function obSparkle(c, x, y, r){
  c.save(); c.globalCompositeOperation='lighter'; c.fillStyle='rgba(255,250,220,0.95)';
  udCurve(c,[['M',x,y-r],['Q',x,y,x+r,y],['Q',x,y,x,y+r],['Q',x,y,x-r,y],['Q',x,y,x,y-r],['Z']]); c.fill();
  c.restore();
}
function obCoin(c, x, y, r, tilt){
  c.fillStyle = mpTone('#b8862a',-0.35); c.beginPath(); c.ellipse(x, y+1.1, r, r*tilt, 0, 0, Math.PI*2); c.fill();
  c.fillStyle = udRad(c, x-r*0.3, y-r*0.2, r*1.2, [[0,'#fff1a8'],[0.5,'#e8b940'],[1,'#8d5f16']]);
  c.beginPath(); c.ellipse(x, y, r, r*tilt, 0, 0, Math.PI*2); c.fill();
  c.strokeStyle='rgba(120,78,16,0.8)'; c.lineWidth=0.5; c.beginPath(); c.ellipse(x, y, r*0.66, r*tilt*0.66, 0, 0, Math.PI*2); c.stroke();
}
function obPaintGold(c, o){
  obShadow(c, 0, 44, 34, 7);
  c.fillStyle = udRad(c, -4, 30, 34, [[0,'#ffe48a'],[0.55,'#c9922c'],[1,'#6a4410']]);
  udCurve(c,[['M',-32,45],['Q',-24,24,-6,20],['Q',8,14,18,24],['Q',30,32,32,45],['Z']]); c.fill();
  const pts = [[-24,40],[-14,42],[-2,43],[10,42],[22,41],[-18,33],[-6,34],[6,33],[16,35],[-10,26],[2,25],[10,28],[-2,19]];
  pts.forEach(([x,y],i)=> obCoin(c, x+(fpHash(i,1,5)-0.5)*3, y, 5.4, 0.45+fpHash(i,2,5)*0.35));
  obCoin(c, 26, 44, 4.6, 0.95); obCoin(c, -30, 44, 4.2, 0.9);
  obSparkle(c, -6, 22, 5); obSparkle(c, 14, 30, 3.4);
}
// a heavy chest: wood planks, iron straps, a domed lid; o.corrupt turns it
// into a blackened thing seeping violet light, o.gold gives it gilt fittings
function obPaintChest(c, o){
  obShadow(c, 0, 45, 40, 7);
  const wood = o.corrupt ? '#3a2438' : '#7a4e28', metal = o.corrupt ? '#4a3a58' : (o.gold ? '#d9a93a' : '#6e7478');
  // body
  c.fillStyle = udLin(c, 0, 4, 0, 46, [[0,mpTone(wood,0.15)],[1,mpTone(wood,-0.45)]]);
  c.fillRect(-34, 4, 68, 42);
  c.strokeStyle = mpTone(wood,-0.55); c.lineWidth = 0.8;
  for (const y of [15, 26, 37]){ c.beginPath(); c.moveTo(-34,y); c.lineTo(34,y); c.stroke(); }
  // lid
  c.fillStyle = udLin(c, 0, -20, 0, 4, [[0,mpTone(wood,0.35)],[1,mpTone(wood,-0.2)]]);
  udCurve(c,[['M',-36,4],['L',-36,-6],['Q',-36,-22,0,-22],['Q',36,-22,36,-6],['L',36,4],['Z']]); c.fill();
  c.strokeStyle = mpTone(wood,-0.5); c.lineWidth = 0.7;
  for (const y of [-14, -6]){ c.beginPath(); c.moveTo(-35,y); c.lineTo(35,y); c.stroke(); }
  // straps and corners
  const strap = udLin(c, 0, -22, 0, 46, [[0,mpTone(metal,0.35)],[0.5,metal],[1,mpTone(metal,-0.45)]]);
  c.fillStyle = strap;
  for (const x of [-26, 20]){
    udCurve(c,[['M',x,46],['L',x,-6],['Q',x,-19.5,x+3,-20.5],['L',x+6,-20.5],['Q',x+6,-19.5,x+6,-6],['L',x+6,46],['Z']]); c.fill();
  }
  c.fillRect(-37, 2, 74, 5);
  for (const [x,y] of [[-34,44],[34,44]]){ c.beginPath(); c.moveTo(x,y); c.lineTo(x+(x<0?8:-8),y); c.lineTo(x,y-8); c.fill(); }
  c.fillStyle = mpTone(metal,0.55);
  for (const x of [-23, 23]) for (const y of [-12, 12, 30, 42]){ c.beginPath(); c.arc(x,y,1,0,Math.PI*2); c.fill(); }
  // lock plate
  c.fillStyle = strap; c.fillRect(-7, 0, 14, 16);
  c.fillStyle = '#120c08'; c.beginPath(); c.arc(0, 7, 2.2, 0, Math.PI*2); c.fill(); c.fillRect(-1, 7, 2, 5);
  if (o.corrupt){
    // a crack under the lid spilling violet light, a staring eye on the lock
    c.save(); c.globalCompositeOperation='lighter';
    c.fillStyle = udLin(c, 0, -2, 0, 10, [[0,'rgba(200,120,255,0)'],[0.5,'rgba(210,140,255,0.9)'],[1,'rgba(200,120,255,0)']]);
    c.fillRect(-36, 1, 72, 8);
    c.restore();
    udGlow(c, 0, 5, 44, '170,90,240', 0.35);
    c.fillStyle = '#e8d8ff'; c.beginPath(); c.ellipse(0, 7, 4.6, 3, 0, 0, Math.PI*2); c.fill();
    c.fillStyle = '#7a1fd0'; c.beginPath(); c.arc(0, 7, 2.2, 0, Math.PI*2); c.fill();
    c.fillStyle = '#000'; c.beginPath(); c.ellipse(0, 7, 0.7, 2, 0, 0, Math.PI*2); c.fill();
    c.strokeStyle = 'rgba(40,10,60,0.9)'; c.lineWidth = 1.6; c.lineCap='round';
    for (const [x,s] of [[-30,1],[30,-1]]){ udCurve(c,[['M',x,46],['Q',x+s*-8,50,x+s*-14,47]]); c.stroke(); }
  } else if (o.gold){
    c.save(); c.globalCompositeOperation='lighter';
    c.fillStyle = 'rgba(255,220,120,0.55)'; c.fillRect(-30, 1, 60, 3);
    c.restore();
    obSparkle(c, 22, -16, 4); obSparkle(c, -18, 10, 3);
  }
}
function obPaintPotion(c, o){
  const liq = o.col || '#d63a4a';
  obShadow(c, 0, 45, 22, 5);
  // flask body
  c.fillStyle = 'rgba(200,225,235,0.28)';
  udCurve(c,[['M',-5,-18],['L',-5,-4],['Q',-24,4,-24,24],['Q',-24,46,0,46],['Q',24,46,24,24],['Q',24,4,5,-4],['L',5,-18],['Z']]); c.fill();
  // liquid
  c.fillStyle = udRad(c, -6, 22, 30, [[0,mpTone(liq,0.45)],[0.5,liq],[1,mpTone(liq,-0.55)]]);
  udCurve(c,[['M',-22.5,16],['Q',0,11,22.5,16],['Q',24,20,23.4,26],['Q',22,45,0,45],['Q',-22,45,-23.4,26],['Q',-24,20,-22.5,16],['Z']]); c.fill();
  c.fillStyle = mpTone(liq,0.3); c.beginPath(); c.ellipse(0, 15.5, 22, 3.4, 0, 0, Math.PI*2); c.fill();
  udGlow(c, 0, 30, 30, fpParseCol(liq).join(','), 0.28);
  // glass edge and highlights
  c.strokeStyle = 'rgba(230,245,250,0.55)'; c.lineWidth = 1.1;
  udCurve(c,[['M',-5,-18],['L',-5,-4],['Q',-24,4,-24,24],['Q',-24,46,0,46],['Q',24,46,24,24],['Q',24,4,5,-4],['L',5,-18]]); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.65)';
  udCurve(c,[['M',-17,14],['Q',-19,24,-15,34],['Q',-20,26,-17,14],['Z']]); c.fill();
  c.beginPath(); c.ellipse(-12, 8, 2.6, 1.6, -0.6, 0, Math.PI*2); c.fill();
  // bubbles
  c.fillStyle = 'rgba(255,255,255,0.5)';
  for (const [x,y,r] of [[6,30,1.4],[10,24,1],[2,36,0.9],[-4,26,0.8]]){ c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); }
  // cork and wax
  c.fillStyle = udLin(c, -6, 0, 6, 0, [[0,'#6b4524'],[0.5,'#b98a54'],[1,'#6b4524']]); c.fillRect(-6, -28, 12, 11);
  c.fillStyle = mpTone(liq,-0.3); c.fillRect(-7, -19, 14, 3);
}
function obPaintScroll(c, o){
  obShadow(c, 0, 44, 30, 5);
  c.save(); c.translate(0, 30); c.rotate(-0.18);
  // unrolled sheet
  c.fillStyle = udLin(c, 0, -14, 0, 12, [[0,'#efe0b8'],[1,'#b99a64']]);
  udCurve(c,[['M',-24,-10],['Q',0,-14,24,-10],['L',24,10],['Q',0,6,-24,10],['Z']]); c.fill();
  c.strokeStyle = 'rgba(90,50,30,0.7)'; c.lineWidth = 0.8;
  for (let i=0;i<4;i++){ c.beginPath(); c.moveTo(-16, -6+i*4.2); c.lineTo(8+fpHash(i,3,9)*8, -6.5+i*4.2); c.stroke(); }
  // rolled ends
  for (const x of [-26, 26]){
    c.fillStyle = udLin(c, 0, -13, 0, 13, [[0,'#f4e6c0'],[0.5,'#d8bf8c'],[1,'#8a6c40']]);
    c.beginPath(); c.ellipse(x, 0, 4.2, 13, 0, 0, Math.PI*2); c.fill();
    c.fillStyle = '#6a4a28'; c.beginPath(); c.ellipse(x, -12, 3, 1.4, 0, 0, Math.PI*2); c.fill();
  }
  // wax seal and ribbon
  c.fillStyle = '#8c1c1c'; c.fillRect(2, 6, 3, 12); c.fillRect(7, 6, 3, 10);
  c.fillStyle = udRad(c, 5, 5, 6, [[0,'#e04848'],[1,'#7a1414']]); c.beginPath(); c.arc(5, 5, 5, 0, Math.PI*2); c.fill();
  c.restore();
}
// a weapon lying on the ground (a bow, wand or blade by the item's basis)
function obPaintWeapon(c, o){
  obShadow(c, 0, 44, 36, 5);
  const k = o.kind || 'sword';
  if (k==='wand'){
    c.save(); c.translate(0, 36); c.rotate(-0.45);
    c.fillStyle = udLin(c, 0, -2, 0, 2, [[0,'#8a5a30'],[0.5,'#d8a868'],[1,'#4a2a14']]);
    c.fillRect(-26, -2, 46, 4);
    c.fillStyle = '#c9a44a'; c.fillRect(-10, -2.6, 3, 5.2); c.fillRect(-26, -2.6, 4, 5.2);
    c.restore();
    const gx = 18*Math.cos(-0.45)+0, gy = 36+18*Math.sin(-0.45)*1;
    c.fillStyle = udRad(c, gx, gy, 6, [[0,'#ffffff'],[0.4,'#9fe8ff'],[1,'#2a70c0']]);
    c.beginPath(); c.arc(gx, gy, 5, 0, Math.PI*2); c.fill();
    udGlow(c, gx, gy, 20, '120,200,255', 0.8);
    return;
  }
  const s = k==='greatsword'||k==='greataxe'||k==='hammer' ? 1.45 : k==='dagger' ? 1.6 : k==='bow'||k==='spear'||k==='staff' ? 1.2 : 1.35;
  mpWeapon(c, k, k==='bow' ? 4 : -18, k==='bow' ? 30 : 38, k==='bow' ? 0.35 : 1.1, s, {});
}
function obPaintArmor(c, o){
  obShadow(c, 0, 45, 30, 6);
  const m = o.metal || '#9aa3a8';
  const plate = udLin(c, -24, 0, 24, 0, [[0,mpTone(m,-0.55)],[0.35,mpTone(m,0.35)],[0.55,m],[1,mpTone(m,-0.6)]]);
  const k = o.kind || 'chest';
  if (k==='chest'){
    c.fillStyle = plate;
    udCurve(c,[['M',-14,-8],['Q',-26,-6,-30,4],['L',-24,12],['L',-20,10],['Q',-20,30,-16,42],['Q',0,46,16,42],['Q',20,30,20,10],['L',24,12],['L',30,4],['Q',26,-6,14,-8],['Q',0,2,-14,-8],['Z']]); c.fill();
    c.strokeStyle = mpTone(m,-0.6); c.lineWidth = 0.9;
    udCurve(c,[['M',0,0],['L',0,42]]); c.stroke();
    for (const y of [26, 34]){ udCurve(c,[['M',-18,y],['Q',0,y+4,18,y]]); c.stroke(); }
    c.fillStyle = mpTone(m,0.6); for (const [x,y] of [[-22,4],[22,4],[-12,12],[12,12]]){ c.beginPath(); c.arc(x,y,1.1,0,Math.PI*2); c.fill(); }
  } else if (k==='head'){
    c.fillStyle = plate;
    udCurve(c,[['M',-22,40],['L',-22,10],['Q',-22,-14,0,-16],['Q',22,-14,22,10],['L',22,40],['Q',12,44,8,36],['L',8,22],['L',-8,22],['L',-8,36],['Q',-12,44,-22,40],['Z']]); c.fill();
    c.fillStyle = '#0c0c10'; c.fillRect(-16, 12, 32, 4); c.fillRect(-2.5, 16, 5, 16);
    c.fillStyle = '#9a2020'; udCurve(c,[['M',-3,-15],['Q',0,-30,14,-34],['Q',6,-24,3,-15],['Z']]); c.fill();
  } else if (k==='arms'){
    for (const s of [-1,1]){
      c.save(); c.translate(s*12, 22); c.scale(s,1);
      c.fillStyle = plate;
      udCurve(c,[['M',-8,-22],['L',8,-22],['L',9,2],['Q',14,6,12,14],['L',-10,18],['Q',-12,8,-8,2],['Z']]); c.fill();
      c.strokeStyle = mpTone(m,-0.55); c.lineWidth=0.8; for (const y of [-12,-4]){ c.beginPath(); c.moveTo(-8,y); c.lineTo(8,y); c.stroke(); }
      c.restore();
    }
  } else if (k==='legs'){
    for (const s of [-1,1]){
      c.save(); c.translate(s*11, 0);
      c.fillStyle = udLin(c, -8, 0, 8, 0, [[0,'#3a2616'],[0.5,'#7a5230'],[1,'#3a2616']]);
      udCurve(c,[['M',-7,-8],['L',7,-8],['L',7,34],['Q',s*16+2,36,s*16+2,44],['L',-7,44],['Z']]); c.fill();
      c.fillStyle = plate; c.fillRect(-7.5, -8, 15, 20);
      c.fillStyle = mpTone(m,0.4); c.beginPath(); c.arc(0, 12, 4, 0, Math.PI*2); c.fill();
      c.restore();
    }
  } else if (k==='ring'){
    const g = o.gem || '#d63a4a';
    c.lineWidth = 5; c.strokeStyle = udLin(c, -18, 0, 18, 0, [[0,'#7a5214'],[0.4,'#ffe38a'],[0.6,'#d9a93a'],[1,'#6a4410']]);
    c.beginPath(); c.ellipse(0, 30, 16, 9, 0, 0, Math.PI*2); c.stroke();
    c.fillStyle = '#c9982c'; c.beginPath(); c.moveTo(-7,20); c.lineTo(7,20); c.lineTo(4,14); c.lineTo(-4,14); c.fill();
    c.fillStyle = udRad(c, -2, 8, 10, [[0,'#ffffff'],[0.3,mpTone(g,0.3)],[1,mpTone(g,-0.5)]]);
    c.beginPath(); c.moveTo(0,0); c.lineTo(8,8); c.lineTo(0,16); c.lineTo(-8,8); c.closePath(); c.fill();
    udGlow(c, 0, 8, 18, fpParseCol(g).join(','), 0.5);
  } else {
    // necklace / amulet
    const g = o.gem || '#3aa0d6';
    c.lineWidth = 1.6; c.strokeStyle = '#d9a93a';
    udCurve(c,[['M',-20,-14],['Q',-26,14,0,22],['Q',26,14,20,-14]]); c.stroke();
    c.setLineDash([1.6,1.4]); c.strokeStyle='#fff1a8'; c.lineWidth=0.8; c.stroke(); c.setLineDash([]);
    c.fillStyle = udLin(c, -10, 0, 10, 0, [[0,'#7a5214'],[0.5,'#ffe38a'],[1,'#6a4410']]);
    c.beginPath(); c.arc(0, 30, 11, 0, Math.PI*2); c.fill();
    c.fillStyle = udRad(c, -3, 27, 10, [[0,'#ffffff'],[0.35,mpTone(g,0.2)],[1,mpTone(g,-0.6)]]);
    c.beginPath(); c.arc(0, 30, 7.5, 0, Math.PI*2); c.fill();
    udGlow(c, 0, 30, 22, fpParseCol(g).join(','), 0.55);
  }
}
// a stone archway filled with a swirling portal (the way out, or back)
function obPaintPortal(c, o){
  const rgb = o.rgb || '90,220,255';
  obShadow(c, 0, 46, 40, 6);
  const st = '#8a8a90';
  c.fillStyle = obStone(c, -38, 38, st);
  udCurve(c,[['M',-36,46],['L',-36,-8],['Q',-36,-44,0,-44],['Q',36,-44,36,-8],['L',36,46],['L',24,46],['L',24,-8],['Q',24,-32,0,-32],['Q',-24,-32,-24,-8],['L',-24,46],['Z']]); c.fill();
  // voussoir joints
  c.strokeStyle = 'rgba(30,30,36,0.7)'; c.lineWidth = 0.8;
  for (let i=0;i<=8;i++){ const a = Math.PI + i*Math.PI/8; c.beginPath(); c.moveTo(Math.cos(a)*24, -8+Math.sin(a)*24); c.lineTo(Math.cos(a)*36, -8+Math.sin(a)*36); c.stroke(); }
  for (const y of [4, 18, 32]) for (const x of [-36, 24]){ c.beginPath(); c.moveTo(x,y); c.lineTo(x+12,y); c.stroke(); }
  // keystone rune
  c.fillStyle = `rgb(${rgb})`; udGlow(c, 0, -38, 10, rgb, 0.9);
  // portal
  c.save();
  udCurve(c,[['M',-24,46],['L',-24,-8],['Q',-24,-32,0,-32],['Q',24,-32,24,-8],['L',24,46],['Z']]); c.clip();
  c.fillStyle = udRad(c, 0, 10, 40, [[0,'rgba(255,255,255,0.95)'],[0.2,`rgba(${rgb},0.9)`],[0.7,`rgba(${rgb.split(',').map(v=>v*0.35|0).join(',')},0.95)`],[1,'rgba(4,6,14,1)']]);
  c.fillRect(-26, -34, 52, 82);
  c.globalCompositeOperation = 'lighter'; c.lineWidth = 1.4; c.lineCap='round';
  for (let i=0;i<7;i++){
    c.strokeStyle = `rgba(${rgb},${0.25+fpHash(i,1,3)*0.35})`;
    c.beginPath();
    for (let t=0;t<=1.001;t+=0.05){ const a = i*0.9 + t*5, r = 3 + t*26; const x = Math.cos(a)*r, y = 10 + Math.sin(a)*r*1.3; t===0 ? c.moveTo(x,y) : c.lineTo(x,y); }
    c.stroke();
  }
  c.restore();
  udGlow(c, 0, 12, 46, rgb, 0.35);
}
function obPaintSignpost(c, o){
  obShadow(c, 0, 45, 18, 4);
  c.fillStyle = udLin(c, -3, 0, 3, 0, [[0,'#3a2716'],[0.5,'#86592f'],[1,'#3a2716']]); c.fillRect(-3, -30, 6, 76);
  const col = o.sealed ? '#6a6a6a' : '#a02828';
  c.fillStyle = udLin(c, 0, -26, 0, -8, [[0,mpTone('#9a6a3a',0.2)],[1,mpTone('#9a6a3a',-0.35)]]);
  udCurve(c,[['M',-26,-26],['L',18,-26],['L',30,-17],['L',18,-8],['L',-26,-8],['Z']]); c.fill();
  c.strokeStyle = '#3a2210'; c.lineWidth = 1; c.stroke();
  c.fillStyle = col; udCurve(c,[['M',-18,-17],['L',8,-17],['M',2,-22],['L',10,-17],['L',2,-12]]);
  c.strokeStyle = col; c.lineWidth = 2.4; c.stroke();
  if (o.sealed){ c.strokeStyle='#222'; c.lineWidth=3; udCurve(c,[['M',-20,-30],['L',24,-4],['M',24,-30],['L',-20,-4]]); c.stroke(); }
}
function obPaintThrone(c, o){
  obShadow(c, 0, 45, 34, 6);
  const gold = udLin(c, -30, 0, 30, 0, [[0,'#6a4410'],[0.3,'#ffe38a'],[0.55,'#d9a93a'],[1,'#5a3a0c']]);
  // dais
  c.fillStyle = obStone(c, -36, 36, '#6a6470'); c.fillRect(-36, 38, 72, 8);
  c.fillStyle = gold;
  // tall back with crest
  udCurve(c,[['M',-22,20],['L',-22,-30],['Q',-22,-44,-10,-40],['Q',0,-50,10,-40],['Q',22,-44,22,-30],['L',22,20],['Z']]); c.fill();
  c.fillStyle = udLin(c, 0, -36, 0, 16, [[0,'#8a1a28'],[1,'#3a0610']]);
  udCurve(c,[['M',-15,16],['L',-15,-28],['Q',0,-38,15,-28],['L',15,16],['Z']]); c.fill();
  c.fillStyle = 'rgba(255,220,140,0.5)'; for (let y=-24;y<14;y+=8) for (let x=-10;x<=10;x+=10){ c.beginPath(); c.arc(x,y,0.9,0,Math.PI*2); c.fill(); }
  // seat and arms
  c.fillStyle = gold; c.fillRect(-28, 12, 56, 8);
  c.fillStyle = udLin(c, 0, 12, 0, 20, [[0,'#b02838'],[1,'#5a0c18']]); c.fillRect(-20, 10, 40, 5);
  c.fillStyle = gold;
  for (const s of [-1,1]){
    c.fillRect(s>0?20:-30, -2, 10, 14);
    c.beginPath(); c.arc(s*25, -3, 5.5, 0, Math.PI*2); c.fill();
    c.fillRect(s>0?22:-28, 20, 6, 18);
  }
  c.fillStyle = '#c02030'; c.beginPath(); c.arc(0, -40, 3.2, 0, Math.PI*2); c.fill();
  obSparkle(c, 0, -40, 4);
}
function obPaintBanner(c, o){
  obShadow(c, 0, 45, 14, 3);
  c.fillStyle = udLin(c, -2, 0, 2, 0, [[0,'#3a2716'],[0.5,'#8a5c30'],[1,'#3a2716']]); c.fillRect(-2, -44, 4, 90);
  c.fillStyle = '#d9a93a'; c.beginPath(); c.arc(0, -45, 3, 0, Math.PI*2); c.fill();
  c.fillStyle = udLin(c, -24, 0, 24, 0, [[0,'#4a1a0c'],[0.5,'#8a6a3a'],[1,'#4a1a0c']]); c.fillRect(-24, -38, 48, 3);
  const cl = o.col || '#a01e28';
  c.fillStyle = udLin(c, -22, 0, 22, 0, [[0,mpTone(cl,-0.5)],[0.25,mpTone(cl,0.1)],[0.5,mpTone(cl,-0.25)],[0.75,mpTone(cl,0.1)],[1,mpTone(cl,-0.5)]]);
  udCurve(c,[['M',-22,-35],['L',22,-35],['L',22,18],['L',0,30],['L',-22,18],['Z']]); c.fill();
  c.strokeStyle = '#d9a93a'; c.lineWidth = 1.4;
  udCurve(c,[['M',-19,-32],['L',19,-32],['L',19,16],['L',0,26.5],['L',-19,16],['Z']]); c.stroke();
  // heraldic device - a rampant crowned shape
  c.fillStyle = '#e8c860';
  udCurve(c,[['M',-8,-8],['L',-10,-20],['L',-5,-14],['L',0,-22],['L',5,-14],['L',10,-20],['L',8,-8],['Z']]); c.fill();
  c.beginPath(); c.moveTo(0,-4); c.lineTo(8,4); c.lineTo(0,14); c.lineTo(-8,4); c.closePath(); c.fill();
}
function obPaintAltar(c, o){
  obShadow(c, 0, 45, 40, 6);
  const st = '#6e6878';
  c.fillStyle = obStone(c, -34, 34, st); c.fillRect(-32, 0, 64, 46);
  c.fillStyle = obStone(c, -38, 38, mpTone(st,0.15)); c.fillRect(-38, -6, 76, 8);
  c.strokeStyle = 'rgba(20,16,26,0.7)'; c.lineWidth = 0.8;
  c.strokeRect(-24, 8, 48, 30);
  // carved sigil glowing faintly
  c.strokeStyle = '#c070ff'; c.lineWidth = 1.2;
  c.beginPath(); c.arc(0, 23, 9, 0, Math.PI*2); c.stroke();
  udCurve(c,[['M',0,13],['L',8,28],['L',-8,28],['Z']]); c.stroke();
  udGlow(c, 0, 23, 20, '180,100,255', 0.45);
  // cloth runner
  c.fillStyle = udLin(c, 0, -6, 0, 18, [[0,'#6a1a8a'],[1,'#2a0a3a']]);
  udCurve(c,[['M',-10,-6],['L',10,-6],['L',10,14],['L',0,10],['L',-10,14],['Z']]); c.fill();
  // candles
  for (const x of [-28, -18, 18, 28]){
    const h = 10 + fpHash(x,1,4)*6;
    c.fillStyle = udLin(c, x-2, 0, x+2, 0, [[0,'#b8a888'],[0.5,'#f4ecd8'],[1,'#a89878']]);
    c.fillRect(x-2, -6-h, 4, h);
    c.fillStyle = udRad(c, x, -9-h, 4, [[0,'#ffffff'],[0.3,'#ffe08a'],[1,'rgba(255,140,40,0)']]);
    c.beginPath(); c.ellipse(x, -9-h, 2, 4, 0, 0, Math.PI*2); c.fill();
    udGlow(c, x, -9-h, 10, '255,190,90', 0.6);
  }
  // a relic on top
  c.fillStyle = udRad(c, -2, -14, 8, [[0,'#ffffff'],[0.3,'#e0a0ff'],[1,'#5a1a9a']]);
  c.beginPath(); c.moveTo(0,-24); c.lineTo(6,-14); c.lineTo(0,-6); c.lineTo(-6,-14); c.closePath(); c.fill();
  udGlow(c, 0, -15, 16, '200,130,255', 0.7);
}
function obPaintIdol(c, o){
  obShadow(c, 0, 45, 26, 5);
  const st = o.stone || '#5c7a74';
  // plinth
  c.fillStyle = obStone(c, -22, 22, mpTone(st,-0.2)); c.fillRect(-22, 30, 44, 16);
  c.fillStyle = obStone(c, -24, 24, mpTone(st,0.05)); c.fillRect(-24, 27, 48, 5);
  // squat seated figure with a many-armed silhouette
  c.fillStyle = obStone(c, -22, 22, st);
  udCurve(c,[['M',-18,27],['Q',-22,8,-12,-2],['L',12,-2],['Q',22,8,18,27],['Z']]); c.fill();
  c.lineWidth = 5; c.lineCap = 'round'; c.strokeStyle = obStone(c, -30, 30, mpTone(st,-0.1));
  for (const s of [-1,1]){
    udCurve(c,[['M',s*12,2],['Q',s*26,0,s*24,-14]]); c.stroke();
    udCurve(c,[['M',s*14,8],['Q',s*28,14,s*22,22]]); c.stroke();
  }
  c.fillStyle = obStone(c, -14, 14, mpTone(st,0.1));
  c.beginPath(); c.ellipse(0, -14, 12, 13, 0, 0, Math.PI*2); c.fill();
  // headdress
  c.fillStyle = obStone(c, -16, 16, mpTone(st,-0.15));
  udCurve(c,[['M',-13,-20],['L',-16,-36],['L',-6,-26],['L',0,-40],['L',6,-26],['L',16,-36],['L',13,-20],['Z']]); c.fill();
  // carved face with gem eyes
  c.strokeStyle = 'rgba(10,20,20,0.7)'; c.lineWidth = 0.9;
  udCurve(c,[['M',-5,-6],['Q',0,-3,5,-6]]); c.stroke();
  const eye = o.eye || '80,230,255';
  for (const s of [-1,1]){ c.fillStyle = `rgb(${eye})`; c.beginPath(); c.ellipse(s*4.5, -14, 2.4, 1.6, 0, 0, Math.PI*2); c.fill(); udGlow(c, s*4.5, -14, 8, eye, 0.9); }
  c.strokeStyle = 'rgba(10,20,20,0.6)'; c.lineWidth = 0.7;
  udCurve(c,[['M',-10,6],['L',10,6],['M',-12,16],['L',12,16]]); c.stroke();
}
// headstones - a few shapes chosen per plot
function obPaintGrave(c, o){
  obShadow(c, 0, 45, 26, 5);
  const st = o.stone || '#8c8c90', v = o.v|0;
  // a low mound of turned earth in front
  c.fillStyle = udRad(c, 0, 44, 30, [[0,'#4a3a28'],[1,'rgba(40,30,20,0)']]);
  c.beginPath(); c.ellipse(0, 44, 28, 5, 0, 0, Math.PI*2); c.fill();
  c.fillStyle = obStone(c, -18, 18, st);
  if (v===0){
    udCurve(c,[['M',-15,46],['L',-15,-14],['Q',-15,-32,0,-32],['Q',15,-32,15,-14],['L',15,46],['Z']]); c.fill();
  } else if (v===1){
    udCurve(c,[['M',-5,46],['L',-5,-6],['L',-20,-6],['L',-20,-16],['L',-5,-16],['L',-5,-36],['L',5,-36],['L',5,-16],['L',20,-16],['L',20,-6],['L',5,-6],['L',5,46],['Z']]); c.fill();
    c.strokeStyle = mpTone(st,-0.45); c.lineWidth = 1.2; c.beginPath(); c.arc(0, -11, 8.5, 0, Math.PI*2); c.stroke();
  } else if (v===2){
    udCurve(c,[['M',-11,46],['L',-8,-22],['L',0,-38],['L',8,-22],['L',11,46],['Z']]); c.fill();
    c.fillStyle = obStone(c, -15, 15, mpTone(st,-0.1)); c.fillRect(-15, 36, 30, 10);
  } else {
    udCurve(c,[['M',-18,46],['L',-18,-8],['L',-12,-20],['L',12,-20],['L',18,-8],['L',18,46],['Z']]); c.fill();
    c.fillStyle = mpTone(st,-0.35); c.fillRect(-18, -8, 36, 2);
  }
  // weathering: crack, moss, and a carved name
  c.strokeStyle = 'rgba(20,20,24,0.55)'; c.lineWidth = 0.8;
  if (v!==1){ for (let i=0;i<3;i++){ c.beginPath(); c.moveTo(-7, -4+i*6); c.lineTo(7-fpHash(i,v,3)*5, -4+i*6); c.stroke(); } }
  udCurve(c,[['M',8,-10],['L',5,0],['L',9,8],['L',6,16]]); c.stroke();
  c.fillStyle = 'rgba(70,110,50,0.75)';
  for (let i=0;i<14;i++){ const x = (fpHash(i,1,v+11)-0.5)*26, y = 30+fpHash(i,2,v+11)*16; c.beginPath(); c.arc(x, y, 1.2+fpHash(i,3,v)*1.8, 0, Math.PI*2); c.fill(); }
  // grass tufts at the base
  c.strokeStyle = '#4e6a38'; c.lineWidth = 0.9;
  for (let i=0;i<12;i++){ const x = -22+i*4; c.beginPath(); c.moveTo(x, 46); c.lineTo(x+(fpHash(i,4,v)-0.5)*4, 40-fpHash(i,5,v)*4); c.stroke(); }
}
function obPaintOre(c, o){
  obShadow(c, 0, 45, 30, 5);
  c.fillStyle = udRad(c, -8, 18, 36, [[0,'#8a7a6a'],[0.6,'#5a4c40'],[1,'#2a221c']]);
  udCurve(c,[['M',-30,46],['L',-32,26],['L',-18,8],['L',-4,4],['L',14,10],['L',28,24],['L',30,46],['Z']]); c.fill();
  c.strokeStyle = 'rgba(20,16,12,0.6)'; c.lineWidth = 0.8;
  udCurve(c,[['M',-18,8],['L',-12,28],['L',-24,46],['M',-12,28],['L',8,30],['L',14,10],['M',8,30],['L',14,46]]); c.stroke();
  // glittering veins and a few gold nuggets
  c.strokeStyle = '#e8c050'; c.lineWidth = 1.4;
  udCurve(c,[['M',-26,32],['Q',-16,24,-6,30],['Q',4,36,18,26]]); c.stroke();
  for (const [x,y,r] of [[-8,18,4],[10,20,3.2],[-20,36,3],[18,38,3.6],[2,40,2.4]]){
    c.fillStyle = udRad(c, x-1, y-1, r*1.5, [[0,'#fff1a8'],[0.5,'#e0a830'],[1,'#7a4c10']]);
    c.beginPath(); c.moveTo(x,y-r); c.lineTo(x+r,y); c.lineTo(x+r*0.4,y+r); c.lineTo(x-r,y+r*0.6); c.lineTo(x-r*0.8,y-r*0.4); c.closePath(); c.fill();
  }
  obSparkle(c, -8, 14, 4); obSparkle(c, 18, 34, 3);
}
function obPaintStall(c, o){
  obShadow(c, 0, 45, 38, 6);
  c.fillStyle = '#4a3020'; for (const x of [-34, 30]) c.fillRect(x, -26, 4, 72);
  c.fillStyle = udLin(c, 0, 14, 0, 46, [[0,'#8a5c30'],[1,'#3a2410']]); c.fillRect(-34, 14, 68, 32);
  for (let i=0;i<6;i++){
    c.fillStyle = i%2 ? '#e8dcc0' : '#b02838';
    c.beginPath(); c.moveTo(-38+i*12.7, -30); c.lineTo(-38+(i+1)*12.7, -30); c.lineTo(-38+(i+1)*12.7, -18); c.quadraticCurveTo(-38+(i+0.5)*12.7, -12, -38+i*12.7, -18); c.fill();
  }
  // wares: sacks, a potion, coins
  c.fillStyle = udRad(c, -18, 6, 12, [[0,'#d8c090'],[1,'#7a6040']]); c.beginPath(); c.ellipse(-18, 7, 9, 8, 0, 0, Math.PI*2); c.fill();
  c.fillStyle = udRad(c, 0, 8, 10, [[0,'#ff8a8a'],[1,'#7a1a1a']]); c.beginPath(); c.arc(0, 8, 6, 0, Math.PI*2); c.fill(); c.fillRect(-1.5, -2, 3, 5);
  obCoin(c, 16, 12, 4, 0.5); obCoin(c, 20, 10, 4, 0.5); obCoin(c, 18, 7, 4, 0.5);
}
function obPaintAnvil(c, o){
  obShadow(c, 0, 45, 30, 6);
  c.fillStyle = udLin(c, 0, 20, 0, 46, [[0,'#6a4a2a'],[1,'#2a1a0c']]); c.fillRect(-14, 20, 28, 26);
  const iron = udLin(c, 0, -6, 0, 20, [[0,'#b0b8c0'],[0.3,'#5a6068'],[1,'#22262a']]);
  c.fillStyle = iron;
  udCurve(c,[['M',-36,-4],['Q',-24,-6,-18,-6],['L',24,-6],['L',24,4],['L',12,6],['L',10,14],['L',16,20],['L',-16,20],['L',-10,14],['L',-12,6],['L',-22,4],['Q',-30,2,-36,-4],['Z']]); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-18,-5.5); c.lineTo(24,-5.5); c.stroke();
  // hammer resting on it
  c.save(); c.translate(6, -12); c.rotate(-0.3);
  c.fillStyle = '#6a4424'; c.fillRect(-2, -2, 30, 4);
  c.fillStyle = iron; c.fillRect(-8, -7, 10, 14);
  c.restore();
  udGlow(c, -6, -8, 10, '255,140,60', 0.5);
}
function obPaintCauldron(c, o){
  obShadow(c, 0, 45, 30, 6);
  for (const x of [-12, 0, 12]){ c.fillStyle = udRad(c, x, 42, 7, [[0,'#ffe08a'],[0.5,'#ff7a20'],[1,'rgba(160,30,0,0)']]); c.beginPath(); c.ellipse(x, 40, 5, 8, 0, 0, Math.PI*2); c.fill(); }
  c.fillStyle = udRad(c, -8, 10, 36, [[0,'#5a5e66'],[0.6,'#26282e'],[1,'#0c0c10']]);
  c.beginPath(); c.ellipse(0, 16, 30, 22, 0, 0, Math.PI*2); c.fill();
  c.fillStyle = '#1a1a1e'; c.beginPath(); c.ellipse(0, -2, 28, 6, 0, 0, Math.PI*2); c.fill();
  c.fillStyle = udRad(c, 0, -2, 26, [[0,'#b8ffb0'],[0.5,'#3ac050'],[1,'#0c4a18']]);
  c.beginPath(); c.ellipse(0, -1, 24, 4.4, 0, 0, Math.PI*2); c.fill();
  udGlow(c, 0, -4, 30, '90,240,120', 0.5);
  c.fillStyle = 'rgba(180,255,180,0.5)';
  for (const [x,y,r] of [[-8,-10,3],[4,-16,2.2],[10,-8,2.6],[-2,-22,1.6]]){ c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); }
}
function obPaintTavern(c, o){
  obShadow(c, 0, 45, 26, 6);
  c.fillStyle = udLin(c, -22, 0, 22, 0, [[0,'#3a2410'],[0.4,'#9a6a3a'],[1,'#3a2410']]);
  udCurve(c,[['M',-18,46],['Q',-24,14,-18,-18],['L',18,-18],['Q',24,14,18,46],['Z']]); c.fill();
  c.fillStyle = '#5a5e64'; for (const y of [-12, 14, 40]) c.fillRect(-21, y, 42, 3);
  // a foaming mug on top
  c.fillStyle = udLin(c, -8, 0, 8, 0, [[0,'#7a5a2a'],[0.5,'#e0b060'],[1,'#7a5a2a']]); c.fillRect(-7, -34, 14, 16);
  c.fillStyle = '#f4f0e0'; c.beginPath(); c.ellipse(0, -35, 8, 4, 0, 0, Math.PI*2); c.fill();
  c.strokeStyle = '#7a5a2a'; c.lineWidth = 2; c.beginPath(); c.arc(9, -26, 4, -1.4, 1.4); c.stroke();
}
// a living flame - soft-edged and additive, for wall torches
function obPaintFlame(c, o){
  const g = udRad(c, 0, 18, 44, [[0,'rgba(255,250,220,1)'],[0.25,'rgba(255,214,110,0.95)'],[0.6,'rgba(255,120,30,0.7)'],[1,'rgba(200,40,0,0)']]);
  c.fillStyle = g;
  udCurve(c,[['M',0,-46],['Q',6,-24,18,-8],['Q',26,10,14,26],['Q',6,34,0,34],['Q',-6,34,-14,26],['Q',-26,10,-18,-8],['Q',-10,4,-8,-10],['Q',-6,-26,0,-46],['Z']]); c.fill();
  c.fillStyle = udRad(c, 0, 18, 14, [[0,'rgba(255,255,255,1)'],[1,'rgba(255,240,180,0)']]);
  c.beginPath(); c.ellipse(0, 16, 8, 14, 0, 0, Math.PI*2); c.fill();
}

// map-view stand-ins for the graveyard's mausoleums and iron railings
function obPaintTomb(c, o){
  const st = '#8a887e';
  c.fillStyle = obStone(c, -38, 38, mpTone(st,-0.1)); c.fillRect(-40, 36, 80, 10);
  c.fillStyle = obStone(c, -34, 34, st); c.fillRect(-34, -10, 68, 48);
  c.fillStyle = obStone(c, -40, 40, mpTone(st,0.15));
  udCurve(c,[['M',-42,-8],['L',0,-40],['L',42,-8],['Z']]); c.fill();
  c.fillStyle = mpTone(st,-0.45); c.fillRect(-3, -32, 6, 18); c.fillRect(-9, -26, 18, 5);
  c.fillStyle = obStone(c, -34, 34, mpTone(st,0.25)); for (const x of [-30, 22]) c.fillRect(x, -8, 8, 44);
  c.fillStyle = '#1a1c22'; udCurve(c,[['M',-12,38],['L',-12,8],['Q',0,-6,12,8],['L',12,38],['Z']]); c.fill();
  c.fillStyle = 'rgba(80,110,50,0.8)'; for (let i=0;i<10;i++){ c.beginPath(); c.arc(-30+fpHash(i,1,7)*60, 30+fpHash(i,2,7)*12, 2+fpHash(i,3,7)*2, 0, Math.PI*2); c.fill(); }
}
function obPaintRailing(c, o){
  c.strokeStyle = '#3a3c44'; c.lineWidth = 3;
  for (const y of [-6, 36]){ c.beginPath(); c.moveTo(-50,y); c.lineTo(50,y); c.stroke(); }
  c.lineWidth = 2.6;
  for (let x=-44; x<=44; x+=11){
    c.beginPath(); c.moveTo(x, 44); c.lineTo(x, -14); c.stroke();
    c.fillStyle = '#4a4c56'; c.beginPath(); c.moveTo(x-3.4,-12); c.lineTo(x,-22); c.lineTo(x+3.4,-12); c.closePath(); c.fill();
  }
}
const OB_PAINTERS = { gold:obPaintGold, chest:obPaintChest, potion:obPaintPotion, scroll:obPaintScroll, weapon:obPaintWeapon,
  armor:obPaintArmor, portal:obPaintPortal, sign:obPaintSignpost, throne:obPaintThrone, banner:obPaintBanner, altar:obPaintAltar,
  idol:obPaintIdol, grave:obPaintGrave, ore:obPaintOre, stall:obPaintStall, anvil:obPaintAnvil, cauldron:obPaintCauldron,
  tavern:obPaintTavern, flame:obPaintFlame, tomb:obPaintTomb, railing:obPaintRailing };
// one shared entry per painter+options, so each is only ever rendered once
const OB_ENTRIES = new Map();
function obEntry(kind, o){
  const key = kind + JSON.stringify(o||{});
  let e = OB_ENTRIES.get(key);
  if (!e){ e = { paint:OB_PAINTERS[kind], o:o||{}, spirit: kind==='flame' }; OB_ENTRIES.set(key, e); }
  return e;
}
const OB_WEAPON_KIND = [['greatsword','greatsword'],['greataxe','greataxe'],['maul','hammer'],['warhammer','hammer'],['hammer','hammer'],
  ['halberd','spear'],['spear','spear'],['pike','spear'],['trident','trident'],['quarterstaff','staff'],['staff','staff'],['axe','axe'],['pick','axe'],
  ['scimitar','scimitar'],['sickle','scimitar'],['dagger','dagger'],['club','club'],['mace','mace'],['morningstar','mace'],['flail','mace'],
  ['bow','bow'],['crossbow','bow'],['sling','club'],['dart','dagger'],['javelin','spear']];
const OB_GEMS = ['#d63a4a','#3aa0d6','#3ac070','#b060e0','#e8c040','#e87a30'];
// the painted icon for a floor item, by what kind of thing it is
function obItemEntry(fi){
  const q = fi.quality|0;
  if (fi.kind==='scroll') return obEntry('scroll');
  if (fi.consumable){
    const n = (fi.nm||'').toLowerCase();
    const col = /heal|life|vital/.test(n) ? '#d63a4a' : /mana|magic|mind/.test(n) ? '#3a70e0' : /strength|giant|might/.test(n) ? '#e87a30'
      : /speed|haste|swift/.test(n) ? '#e8d040' : /invis|shadow/.test(n) ? '#8a8aa8' : /poison|venom|antidote/.test(n) ? '#4ac040' : OB_GEMS[(n.length*7)%OB_GEMS.length];
    return obEntry('potion', {col});
  }
  if (fi.kind==='wand') return obEntry('weapon', {kind:'wand'});
  if (fi.slot==='weapon' || fi.slot==='ranged'){
    const b = (fi.basis||fi.nm||'').toLowerCase();
    let kind = fi.slot==='ranged' ? 'bow' : 'sword';
    for (const [k,v] of OB_WEAPON_KIND) if (b.includes(k)){ kind = v; break; }
    return obEntry('weapon', {kind});
  }
  const metal = ['#8e969c','#9aa8b8','#c8b060','#6ac0a0','#e0b040'][q] || '#9aa3a8';
  if (fi.slot==='ring') return obEntry('armor', {kind:'ring', gem:OB_GEMS[q%OB_GEMS.length]});
  if (fi.slot==='necklace') return obEntry('armor', {kind:'amulet', gem:OB_GEMS[(q+1)%OB_GEMS.length]});
  const kind = fi.slot==='head' ? 'head' : fi.slot==='arms' ? 'arms' : fi.slot==='legs' ? 'legs' : 'chest';
  return obEntry('armor', {kind, metal});
}
function fpRgba(hex, a){
  if (hex.startsWith('rgb')) return hex;
  const h = hex.replace('#','');
  const f = h.length===3 ? h.split('').map(c=>c+c).join('') : h;
  const n = parseInt(f,16);
  return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a})`;
}
// ---- paper-doll gear icons ----
const HELMET_ART = [['e',0,-2,18,16],['r',-18,10,36,6],['d',0,-2,3,'#0a0a0a']];
const AMULET_ART = [['q',-16,-18,0,-8,16,-18,4],['c',0,12,10],['d',0,12,4,'#e6d9ff']];
const CHEST_ART  = [['p',[-20,-22,20,-22,24,8,14,28,-14,28,-24,8]],['l',0,-18,0,24,3]];
const ARMS_ART   = [['r',-10,-20,20,36],['l',-10,-8,10,-8,3],['l',-10,4,10,4,3]];
const LEGS_ART   = [['r',-16,-24,12,48],['r',4,-24,12,48],['l',-16,-4,-4,-4,2],['l',4,-4,16,-4,2]];
const RING_ART   = [['c',0,4,13],['c',0,4,7,'#1a1f26'],['d',0,-6,4,'#7ecbe8']];
const WEAPON_ARCHETYPE_ART = {
  dagger:  [['l',0,-26,0,4,7],['l',-8,2,8,2,5],['l',0,4,0,16,5],['c',0,20,4]],
  sword:   [['l',0,-40,0,8,7],['l',-12,6,12,6,6],['l',0,8,0,26,6],['c',0,30,5]],
  axe:     [['l',0,-30,0,26,6],['p',[0,-34,-22,-20,-14,2,0,-8]]],
  blunt:   [['l',0,-10,0,30,7],['c',0,-24,14]],
  polearm: [['l',0,-40,0,34,5],['p',[0,-46,-8,-30,8,-30]]],
  staff:   [['l',0,-38,0,34,6],['c',0,-42,7],['d',0,-42,3,'#e6d9ff']],
};
// which archetype icon each real WEAPONS-table basis name falls into -
// unmapped names (shouldn't happen, but see weaponArtFor's own fallback)
// default to the plain sword shape
const WEAPON_ARCHETYPE_BY_BASIS = {
  Dagger:'dagger', Sickle:'dagger',
  Shortsword:'sword', Scimitar:'sword', Longsword:'sword', Rapier:'sword', Greatsword:'sword',
  Handaxe:'axe', Battleaxe:'axe', Greataxe:'axe',
  Club:'blunt', 'Light Hammer':'blunt', Mace:'blunt', Warhammer:'blunt', Morningstar:'blunt',
  'War Pick':'blunt', Flail:'blunt', Maul:'blunt',
  Spear:'polearm', Halberd:'polearm',
  Quarterstaff:'staff',
};
const BOW_ART = [['q',0,-34,-20,0,0,34,6],['l',0,-34,0,34,2]];
const WAND_ART = [['l',0,-24,0,20,5],['d',0,-28,5,'#e6d9ff']];
function weaponArtFor(it){ return WEAPON_ARCHETYPE_ART[WEAPON_ARCHETYPE_BY_BASIS[it && it.basis] || 'sword']; }
function rangedArtFor(it){ return (it && it.kind==='wand') ? WAND_ART : BOW_ART; }
// resolves the right icon recipe for a paper doll slot - either off the
// item actually equipped there, or (candidate===null, an empty slot) a
// sensible default shape so an empty slot still shows what KIND of gear
// belongs there, just dimmed - same "ghost icon" convention Diablo/PoE use
// for empty equip slots, instead of this game's old plain empty circle
function gearIconArtFor(slotKey, it){
  if (slotKey==='weapon') return weaponArtFor(it);
  if (slotKey==='ranged') return rangedArtFor(it);
  if (slotKey==='ring1' || slotKey==='ring2') return RING_ART;
  return {head:HELMET_ART, necklace:AMULET_ART, chest:CHEST_ART, arms:ARMS_ART, legs:LEGS_ART}[slotKey];
}
const EMPTY_SLOT_COL = 'rgba(255,255,255,0.22)';
const PAPERDOLL_SLOTS = [
  {key:'head',     label:'Head'},
  {key:'necklace', label:'Neck'},
  {key:'weapon',   label:'Weapon'},
  {key:'chest',    label:'Chest'},
  {key:'arms',     label:'Arms'},
  {key:'ranged',   label:'Ranged'},
  {key:'ring1',    label:'Ring'},
  {key:'ring2',    label:'Ring'},
  {key:'legs',     label:'Legs'},
];
// ---- people (the town hub's looks for the player and the townsfolk) ----
const V3_LOOK = {
  blacksmith: ()=>HUM({ outfit:'leather', cloth:'#4a3020', weapon:'hammer', bulk:1.18, beard:'#3a2616', hair:'#3a2616' }),
  tavern:     ()=>HUM({ outfit:'rags', cloth:'#8a6a44', bulk:1.15, hair:'#6a4a2a', beard:'#6a4a2a' }),
  alchemist:  ()=>HUM({ outfit:'robe', cloth:'#2a5a4a', head:'hood', faceShow:true, weapon:'staff', gem:'120,255,160', trim:'#b8943a' }),
  shop:       ()=>HUM({ outfit:'robe', cloth:'#6a3a7a', hair:'#2a1a10', beard:'#2a1a10', trim:'#d8b050' }),
  questgiver: ()=>HUM({ outfit:'chain', tabard:'#2a4a8a', emblem:'#d8b050', weapon:'spear', helm:'kettle', cape:'#2a3a6a', hair:'#5a3a20' }),
};
const V3_RACE_LOOK = { human:{}, elf:{ hair:'#e0d090', skin:'#f0d8c0' }, dwarf:{ bulk:1.22, beard:'#6a3a1a', hair:'#6a3a1a' }, orc:{ head:'orc', skin:'#6a8a4a' } };
function heroLook(c, raceName){
  const race = (raceName||'').toLowerCase();
  const base = { Fighter:{outfit:'plate', weapon:'sword', shield:{col:'#8a2424',rim:'#c8c8c8',emblem:'#e8e0c0'}, helm:'kettle'},
    Barbarian:{outfit:'fur', weapon:'greataxe', bulk:1.15}, Paladin:{outfit:'plate', weapon:'sword', shield:{col:'#e8e0c8',rim:'#c89a2a',emblem:'#c89a2a'}, cape:'#e8e0c8'},
    Ranger:{outfit:'leather', cloth:'#3a5a2a', weapon:'bow', cape:'#2a4a2a', helm:'cowl', cloth2:'#2a4a2a'}, Rogue:{outfit:'leather', cloth:'#2a2a30', weapon:'dagger', helm:'cowl', cloth2:'#1a1a22'},
    Wizard:{outfit:'robe', cloth:'#2a3a8a', head:'hood', faceShow:true, weapon:'staff', gem:'140,180,255'}, Sorcerer:{outfit:'robe', cloth:'#7a2a2a', weapon:'staff', gem:'255,140,80'},
    Warlock:{outfit:'robe', cloth:'#3a1a4a', head:'hood', faceShow:true, weapon:'staff', gem:'200,120,255'}, Cleric:{outfit:'chain', tabard:'#e8e0c8', emblem:'#c89a2a', weapon:'mace', shield:{col:'#e8e0c8',rim:'#c89a2a'}},
    Druid:{outfit:'robe', cloth:'#4a5a2a', weapon:'staff', gem:'140,255,140'}, Monk:{outfit:'robe', cloth:'#c07a2a', weapon:'staff'}, Bard:{outfit:'leather', cloth:'#7a2a4a', weapon:'sword', cape:'#3a1a2a'} }[c] || {outfit:'leather', weapon:'sword'};
  const r = /orc/.test(race) ? { head:'orc', skin:'#7a9a5a' } : /dwarf/.test(race) ? { bulk:1.2, beard:'#8a4a20', hair:'#8a4a20' } : /elf/.test(race) ? { hair:'#e8d8a0' } : /tiefling/.test(race) ? { skin:'#b05050' } : {};
  return HUM(Object.assign({}, r, base));
}
function v3VillagerLook(i, villageRace){
  const cloths = ['#6a4a2a','#4a5a6a','#7a3a2a','#5a6a3a','#6a5a7a','#8a7a5a','#3a4a3a'];
  const outfits = ['rags','leather','robe','rags','leather'];
  return HUM(Object.assign({ outfit: outfits[i%outfits.length], cloth: cloths[i%cloths.length], hair: ['#3a2618','#8a6a3a','#1a1210','#aaa090'][i%4], beard: i%3===0 ? '#4a3018' : undefined }, V3_RACE_LOOK[villageRace]||{}));
}
// ======================= END DEPTHCRAWL SOURCE =======================

// =====================================================================
//                              DCArt API
// =====================================================================
const HAS_DOM = typeof document!=='undefined' && !!document.createElement;
function mkCanvas(w,h){ const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function ctxScale(ctx){
  try{ const m = ctx.getTransform(); const k = Math.sqrt(Math.abs(m.a*m.d - m.b*m.c)); return (k>0 && isFinite(k)) ? k : 1; }catch(e){ return 1; }
}

// ---------- data tables, as plain objects ----------
const T_WEAPONS = WEAPONS.map((r,i)=>({ index:i, name:r[0], d1:r[1], d2:r[2], bonus:r[3], minDepth:r[4], dmgType:r[5],
  classes:r[6].slice(), range:r[7]||0, ranged:!!r[7], slot:r[7]?'ranged':'weapon',
  archetype: r[7] ? 'bow' : (WEAPON_ARCHETYPE_BY_BASIS[r[0]]||'sword') }));
const T_ARMOR = ARMOR.map((r,i)=>({ index:i, name:r[0], ac:r[1], minDepth:r[2], weight:r[3], classes:r[4].slice() }));
const T_JEWEL = JEWEL.map((r,i)=>({ index:i, name:r[0], ac:r[1], minDepth:r[2] }));
const T_SLOTS = SLOTS.map(r=>({ key:r[0], label:r[1], weight:r[2] }));
const T_POTIONS = POTIONS.map((r,i)=>({ index:i, name:r[0], d1:r[1], d2:r[2], minDepth:r[3], price:r[4] }));
const STAT_KEYS = ['str','dex','con','int','wis','cha'];
const T_RACES = RACES.map((r,i)=>{ const stats = {}; STAT_KEYS.forEach((k,j)=>{ stats[k] = r[2][j]; });
  return { index:i, name:r[0], blurb:r[1], stats, statArray:r[2].slice(), trait:r[3], traitDesc:r[4], bonus:Object.assign({}, r[5]), visionBonus:r[6] }; });
const T_CLASSES = CLASSES.map((r,i)=>({ index:i, name:r[0], primary:r[1], hpDie:r[2], weapon:r[3], armor:r[4],
  ability:r[5], abilityDesc:r[6], charges:r[7], finesse:!!r[8], wandUser:WAND_CLASSES.includes(r[0]) }));
const QUALITY = [0,1,2,3,4].map(q=>({ index:q, name:QNAME[q]||'Normal', color:qualityColor(q), cssClass:['qN','qMagic','qRare','qSet','qUnique'][q] }));

// ---------- rosters ----------
const ROSTER_SKINS = { dungeon:null, beast:BEAST_SKIN, swamp:SWAMP_SKIN, desert:DESERT_SKIN, tundra:TUNDRA_SKIN,
  sea:SEA_SKIN, human:HUMAN_SKIN, cultist:CULTIST_SKIN, construct:CONSTRUCT_SKIN, undead:UNDEAD_SKIN };
const ROSTERS = {};
for (const key of Object.keys(ROSTER_SKINS)){
  const skin = ROSTER_SKINS[key];
  ROSTERS[key] = MONSTER_LEVELS.map((base,i)=>{
    // the same merge pickSkinnedMonsterEntry() does in the game
    const e = Object.assign({}, base, skin ? skin[i] : null, {lvl:i+1});
    e.abilities = (e.abilities||[]).slice();
    e.rgb = e.rgb.slice();
    const p = monsterPortraitFor(e.nm, e.undead);
    e.roster = key; e.color = monsterCol(e);
    e.painted = !!p; e.h = (p && p.h) || 1; e.lift = (p && p.lift) || 0; e.spirit = !!(p && p.spirit);
    return e;
  });
}
// display name + theming per roster. `theme` is the first-person texture
// theme the game uses for that site/terrain (FP_THEME_SPECS); bg/floor/edge
// are the game's own 2D map palette for it (ARENA_PALETTE for the terrain
// rosters; for site rosters the theme's floor albedo, darkened the way the
// top-down map's COL.floor/COL.wall are); accent is the colour the game
// gives that site/terrain on its maps (site icon colour / arena obstacle).
function _dark(rgb,k){ return 'rgb('+rgb.map(v=>Math.round(v*k)).join(',')+')'; }
const ROSTER_INFO = {
  dungeon:   { name:'The Dungeon',          site:'dungeon',    theme:'dungeon', bg:COL.wall, floor:COL.floor, edge:'#2c3540', accent:COL.amber,      bright:PM_SITE_BRIGHT[OW_DUNGEON] },
  beast:     { name:'The Wild Forest',      site:null,         theme:'forest',  bg:ARENA_PALETTE.forest.bg, floor:ARENA_PALETTE.forest.floor, edge:ARENA_PALETTE.forest.edge, accent:ARENA_PALETTE.forest.obstacle[1], bright:'#7dff8a' },
  swamp:     { name:'The Swamp',            site:null,         theme:'swamp',   bg:ARENA_PALETTE.swamp.bg,  floor:ARENA_PALETTE.swamp.floor,  edge:ARENA_PALETTE.swamp.edge,  accent:ARENA_PALETTE.swamp.obstacle[1],  bright:'#a8c060' },
  desert:    { name:'The Desert',           site:null,         theme:'desert',  bg:ARENA_PALETTE.desert.bg, floor:ARENA_PALETTE.desert.floor, edge:ARENA_PALETTE.desert.edge, accent:ARENA_PALETTE.desert.obstacle[1], bright:'#f0d878' },
  tundra:    { name:'The Tundra',           site:null,         theme:'tundra',  bg:ARENA_PALETTE.tundra.bg, floor:ARENA_PALETTE.tundra.floor, edge:ARENA_PALETTE.tundra.edge, accent:ARENA_PALETTE.tundra.obstacle[1], bright:'#cfe8f0' },
  sea:       { name:'The Open Sea',         site:null,         theme:'sea',     bg:ARENA_PALETTE.sea.bg,    floor:ARENA_PALETTE.sea.floor,    edge:ARENA_PALETTE.sea.edge,    accent:ARENA_PALETTE.sea.obstacle[1],    bright:'#6fd0e0' },
  human:     { name:'The Castle',           site:'castle',     theme:'castle',  bg:_dark([138,122,106],0.14), floor:_dark([138,122,106],0.24), edge:_dark([172,150,118],0.3),  accent:COL.brightRed, bright:PM_SITE_BRIGHT[OW_CASTLE] },
  cultist:   { name:'The Sunken Temple',    site:'temple',     theme:'temple',  bg:_dark([96,116,110],0.14),  floor:_dark([96,116,110],0.24),  edge:_dark([112,142,128],0.3),  accent:COL.cyan,      bright:PM_SITE_BRIGHT[OW_TEMPLE] },
  construct: { name:'The Mine',             site:'mine',       theme:'mine',    bg:_dark([108,90,66],0.14),   floor:_dark([108,90,66],0.24),   edge:_dark([136,104,78],0.3),   accent:COL.copper,    bright:PM_SITE_BRIGHT[OW_MINE] },
  undead:    { name:"The Necromancer's Tower", site:'necrotower', theme:'necro', bg:_dark([70,62,84],0.16),   floor:_dark([70,62,84],0.3),     edge:_dark([96,82,118],0.34),   accent:COL.purple,    bright:PM_SITE_BRIGHT[OW_NECROTOWER] },
};

// ---------- cached offscreen layers ----------
// every painted thing is described by a paint(c) function that draws in the
// game's -50..50 authoring box around the origin. A layer is that painting
// rendered once at exactly the pixel size it is needed at, then blitted.
const BOX = [-66,-66,66,66];          // authoring box plus room for auras/glows
const LAYERS = new Map(), LAYER_CAP = 420;
const BOUNDS = new Map();
function layerGet(key){ const v = LAYERS.get(key); if (v){ LAYERS.delete(key); LAYERS.set(key, v); } return v; }
function layerPut(key, v){
  LAYERS.set(key, v);
  if (LAYERS.size > LAYER_CAP){ const first = LAYERS.keys().next().value; LAYERS.delete(first); }
}
function boundsOf(key, paint){
  let b = BOUNDS.get(key);
  if (b) return b;
  b = BOX;
  try{
    const q = 2, S = Math.round((BOX[2]-BOX[0])*q);
    const cv = mkCanvas(S,S), c = cv.getContext('2d');
    c.setTransform(q,0,0,q,-BOX[0]*q,-BOX[1]*q); paint(c);
    const d = c.getImageData(0,0,S,S).data;
    let x0=S, y0=S, x1=-1, y1=-1;
    for (let y=0;y<S;y++) for (let x=0;x<S;x++) if (d[(y*S+x)*4+3]>8){ if (x<x0) x0=x; if (x>x1) x1=x; if (y<y0) y0=y; if (y>y1) y1=y; }
    if (x1>=0) b = [BOX[0]+x0/q-1, BOX[1]+y0/q-1, BOX[0]+(x1+1)/q+1, BOX[1]+(y1+1)/q+1];
  }catch(e){ b = BOX; }
  BOUNDS.set(key, b);
  return b;
}
function whiteOf(layer){
  if (!layer._wht){
    const w = mkCanvas(layer.width, layer.height), wc = w.getContext('2d');
    wc.drawImage(layer,0,0); wc.globalCompositeOperation = 'source-in'; wc.fillStyle = '#fff'; wc.fillRect(0,0,w.width,w.height);
    layer._wht = w;
  }
  return layer._wht;
}
// draws paint(c) centred on (cx,cy) in a size x size box.
//   fit 'box'  : the authoring box maps onto the size box (feet of every
//                creature on the same baseline, auras may spill a little)
//   fit 'crop' : the painting is cropped to its real bounds and scaled to
//                fit inside the size box (how the game sizes map/HUD icons)
function drawPainted(ctx, key, paint, cx, cy, size, opts, defFit){
  if (!(size>0)) return;
  opts = opts || {};
  const fit = opts.fit || defFit || 'box';
  const alpha = opts.alpha===undefined ? 1 : opts.alpha;
  ctx.save();
  try{
    if (!HAS_DOM){                     // no offscreen canvases: paint straight in
      ctx.translate(cx,cy); ctx.scale(size/100,size/100); ctx.globalAlpha *= alpha; paint(ctx);
      return;
    }
    const b = fit==='crop' ? boundsOf(key, paint) : BOX;
    const bw = b[2]-b[0], bh = b[3]-b[1];
    const u = fit==='crop' ? size/Math.max(bw,bh) : size/100;          // css px per authoring unit
    // layers are rendered at exactly the device resolution they are shown at,
    // with the origin on a whole pixel, so a blit is pixel-identical to
    // painting straight onto the target
    const k = ctxScale(ctx);
    const q = Math.min(16, Math.max(0.05, u*k));
    const lkey = key+'|'+fit+'|'+q.toFixed(3);
    let layer = layerGet(lkey);
    if (!layer){
      const ox = Math.ceil(-b[0]*q), oy = Math.ceil(-b[1]*q);
      layer = mkCanvas(ox+Math.ceil(b[2]*q), oy+Math.ceil(b[3]*q));
      layer._ox = ox; layer._oy = oy;
      const c = layer.getContext('2d');
      c.setTransform(q,0,0,q,ox,oy);
      paint(c);
      layerPut(lkey, layer);
    }
    const s = u/q;                                   // css px per layer px (1/k unless clamped)
    const w = layer.width*s, h = layer.height*s;
    // where the authoring origin goes
    let ax = cx, ay = cy;
    if (fit==='crop'){
      ax = cx - (b[0]+b[2])/2*u;
      ay = opts.align==='bottom' ? cy+size/2-b[3]*u : opts.align==='top' ? cy-size/2-b[1]*u : cy-(b[1]+b[3])/2*u;
    }
    const dx = ax-layer._ox*s, dy = ay-layer._oy*s;
    ctx.globalAlpha *= alpha;
    ctx.drawImage(layer, dx, dy, w, h);
    if (opts.flash>0){ ctx.globalAlpha *= Math.min(1, opts.flash); ctx.drawImage(whiteOf(layer), dx, dy, w, h); }
  } finally { ctx.restore(); }
}
const _ids = new WeakMap(); let _idN = 0;
function idOf(obj){ let i = _ids.get(obj); if (!i){ i = ++_idN; _ids.set(obj, i); } return i; }

// ---------- creatures ----------
function portraitPaint(pe, corrupted){
  return (c)=>{
    // drawUndeadPortrait() at the 0.94 scale renderMiniMonsterArt uses
    c.save(); c.scale(0.94,0.94); c.lineJoin = 'round';
    pe.paint(c, pe.o||{});
    c.restore();
    if (corrupted){
      // a corrupted creature seethes with violet taint (fpUndeadSprite)
      c.save(); c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(150,70,220,0.35)'; c.fillRect(-200,-200,400,400); c.restore();
    }
  };
}
function entryColor(entry, opts){
  if (opts && opts.color) return opts.color;
  if (opts && opts.corrupted) return COL.purple;        // as the game tints a corrupted recipe monster
  if (entry.color) return entry.color;
  if (entry.rgb) return monsterCol(entry);
  if (entry.col) return entry.col;
  return COL.text;
}
function drawMonster(ctx, entry, cx, cy, size, opts){
  if (!entry) return;
  if (typeof entry==='string') entry = { nm:entry };
  opts = opts || {};
  const pe = opts.flat ? null : monsterPortraitFor(entry.nm, entry.undead);
  if (pe){
    drawPainted(ctx, 'mp|'+idOf(pe)+(opts.corrupted?'|c':''), portraitPaint(pe, !!opts.corrupted), cx, cy, size, opts, 'box');
    return;
  }
  const recipe = entry.art;
  if (!recipe || !recipe.length) return;
  const color = entryColor(entry, opts);
  // renderMiniMonsterArt's placement: 90% of the box, nudged down 12%
  const paint = opts.flat
    ? (c)=>drawMonsterArt(0, 10.8, 90, recipe, color, c)
    : (c)=>drawMonsterArtShaded(c, 0, 10.8, 90, recipe, color, !!entry.undead);
  drawPainted(ctx, 'mr|'+idOf(recipe)+'|'+color+(opts.flat?'|f':'')+(entry.undead?'|u':''), paint, cx, cy, size, opts, 'box');
}
function monsterInfo(entry){
  if (typeof entry==='string') entry = { nm:entry };
  const p = entry ? monsterPortraitFor(entry.nm, entry.undead) : null;
  return { painted:!!p, h:(p && p.h)||1, lift:(p && p.lift)||0, spirit:!!(p && p.spirit) };
}
// the game's own billboard sprite for a creature: cropped to the art, dark
// outline, top-lit wash, grain and rim light, plus black and white copies
function monsterSprite(entry, opts){
  if (!HAS_DOM || !entry) return null;
  if (typeof entry==='string') entry = { nm:entry };
  opts = opts || {};
  try{
    const pe = monsterPortraitFor(entry.nm, entry.undead);
    if (pe) return fpUndeadSprite(pe, !!opts.corrupted);
    if (entry.art && entry.art.length) return fpSprite(entry.art, entryColor(entry, opts), !!entry.undead);
  }catch(e){}
  return null;
}
function drawRecipe(ctx, recipe, color, cx, cy, size, shaded){
  if (!recipe || !recipe.length) return;
  if (shaded===undefined) shaded = true;
  if (shaded && typeof shaded==='object') shaded = shaded.shaded!==false;
  ctx.save();
  try{
    if (shaded) drawMonsterArtShaded(ctx, cx, cy, size, recipe, color||COL.text, false);
    else drawMonsterArt(cx, cy, size, recipe, color||COL.text, ctx);
  } finally { ctx.restore(); }
}

// ---------- objects ----------
const OBJECT_PRESETS = {
  'gold':['gold',{}],
  'chest':['chest',{}], 'chest-gold':['chest',{gold:true}], 'chest-corrupt':['chest',{corrupt:true}],
  'potion':['potion',{col:'#d63a4a'}], 'potion-mana':['potion',{col:'#3a70e0'}], 'potion-strength':['potion',{col:'#e87a30'}],
  'potion-speed':['potion',{col:'#e8d040'}], 'potion-shadow':['potion',{col:'#8a8aa8'}], 'potion-poison':['potion',{col:'#4ac040'}],
  'potion-food':['potion',{col:'#c8843a'}],
  'scroll':['scroll',{}],
  'weapon':['weapon',{kind:'sword'}], 'weapon-sword':['weapon',{kind:'sword'}], 'weapon-greatsword':['weapon',{kind:'greatsword'}],
  'weapon-dagger':['weapon',{kind:'dagger'}], 'weapon-scimitar':['weapon',{kind:'scimitar'}], 'weapon-axe':['weapon',{kind:'axe'}],
  'weapon-greataxe':['weapon',{kind:'greataxe'}], 'weapon-hammer':['weapon',{kind:'hammer'}], 'weapon-mace':['weapon',{kind:'mace'}],
  'weapon-club':['weapon',{kind:'club'}], 'weapon-spear':['weapon',{kind:'spear'}], 'weapon-trident':['weapon',{kind:'trident'}],
  'weapon-staff':['weapon',{kind:'staff'}], 'weapon-bow':['weapon',{kind:'bow'}], 'weapon-wand':['weapon',{kind:'wand'}],
  'armor':['armor',{kind:'chest', metal:'#9aa3a8'}], 'armor-chest':['armor',{kind:'chest', metal:'#9aa3a8'}], 'armor-head':['armor',{kind:'head', metal:'#9aa3a8'}],
  'armor-arms':['armor',{kind:'arms', metal:'#9aa3a8'}], 'armor-legs':['armor',{kind:'legs', metal:'#9aa3a8'}],
  'armor-ring':['armor',{kind:'ring', gem:OB_GEMS[0]}], 'armor-amulet':['armor',{kind:'amulet', gem:OB_GEMS[1]}],
  'portal':['portal',{rgb:'90,220,255'}], 'portal-exit':['portal',{rgb:'90,220,255'}], 'portal-flee':['portal',{rgb:'255,90,70'}],
  'sign':['sign',{sealed:false}], 'sign-sealed':['sign',{sealed:true}],
  'throne':['throne',{}],
  'banner':['banner',{col:'#a01e28'}], 'banner-necro':['banner',{col:'#4a2a70'}], 'banner-bard':['banner',{col:'#2a6ab0'}],
  'altar':['altar',{}], 'idol':['idol',{}],
  'grave':['grave',{v:0, stone:'#8c8c90'}], 'grave-1':['grave',{v:1, stone:'#9a968a'}], 'grave-2':['grave',{v:2, stone:'#8c8c90'}], 'grave-3':['grave',{v:3, stone:'#9a968a'}],
  'ore':['ore',{}], 'stall':['stall',{}], 'anvil':['anvil',{}], 'cauldron':['cauldron',{}], 'tavern':['tavern',{}],
  'flame':['flame',{}], 'tomb':['tomb',{}], 'railing':['railing',{}],
};
const OBJECT_KINDS = Object.keys(OBJECT_PRESETS);
const DRAW_OPT_KEYS = { fit:1, align:1, alpha:1, flash:1 };
function objectEntryFor(kind, opts){
  const pre = OBJECT_PRESETS[kind];
  if (!pre) return null;
  let o = pre[1], extra = false;
  if (opts) for (const k in opts) if (!DRAW_OPT_KEYS[k] && opts[k]!==undefined){ if (!extra){ o = Object.assign({}, o); extra = true; } o[k] = opts[k]; }
  return obEntry(pre[0], o);
}
function entryPaint(e){ return (c)=>{ c.save(); c.scale(0.94,0.94); c.lineJoin = 'round'; e.paint(c, e.o||{}); c.restore(); }; }
function drawEntry(ctx, e, cx, cy, size, opts, defFit){
  if (!e || !e.paint) return;
  drawPainted(ctx, 'ob|'+idOf(e), entryPaint(e), cx, cy, size, opts, defFit);
}
function drawObject(ctx, kind, cx, cy, size, opts){ drawEntry(ctx, objectEntryFor(kind, opts), cx, cy, size, opts, 'crop'); }
function objectSprite(kind, opts){
  if (!HAS_DOM) return null;
  const e = objectEntryFor(kind, opts);
  try{ return e ? fpUndeadSprite(e, false) : null; }catch(err){ return null; }
}
// flame flicker, as the first-person view scales its torch flames
function flameFlicker(t, seed){ seed = seed||0; return 0.9 + 0.12*Math.sin(t*13+seed*40) + 0.06*Math.sin(t*31+seed*9); }
function drawFlame(ctx, cx, cy, size, t, seed){
  const fl = t===undefined || t===null ? 1 : flameFlicker(t, seed);
  ctx.save();
  try{
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size*1.4);
    g.addColorStop(0, 'rgba(255,171,74,'+(0.3*fl).toFixed(3)+')'); g.addColorStop(1, 'rgba(255,171,74,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, size*1.4, 0, Math.PI*2); ctx.fill();
  } finally { ctx.restore(); }
  const s = size*fl;
  drawObject(ctx, 'flame', cx, cy+size/2-s/2, s, {fit:'crop', align:'bottom'});
}

// ---------- items / gear ----------
function normItem(item, slotKey){
  if (!item) return null;
  const it = Object.assign({}, item);
  if (it.nm===undefined && it.name!==undefined) it.nm = it.name;
  let slot = it.slot || slotKey || '';
  if (slot==='ring1' || slot==='ring2') slot = 'ring';
  it.slot = slot;
  if (!it.basis && (slot==='weapon' || slot==='ranged' || (!slot && it.baseIndex!==undefined))){
    if (it.baseIndex!==undefined && WEAPONS[it.baseIndex]) it.basis = WEAPONS[it.baseIndex][0];
    else if (it.nm){
      const n = String(it.nm).toLowerCase(); let best = '';
      for (const w of WEAPONS) if (n.includes(w[0].toLowerCase()) && w[0].length>best.length) best = w[0];
      if (best) it.basis = best;
    }
  }
  if (it.basis && !it.kind){ const w = WEAPONS.find(r=>r[0]===it.basis); if (w && w[7] && !item.slot && !slotKey) it.slot = 'ranged'; }
  it.quality = Math.max(0, Math.min(4, it.quality|0));
  return it;
}
function drawGearIcon(ctx, slotKey, item, cx, cy, size, opts){
  opts = opts || {};
  let key = slotKey;
  if (key==='ring') key = 'ring1';
  if (key==='armor') key = 'chest';
  const it = normItem(item, key);
  const art = gearIconArtFor(key, it);
  if (!art) return;
  const color = opts.color || (it ? qualityColor(it.quality) : EMPTY_SLOT_COL);
  // renderPaperDollIcons -> renderMiniMonsterArt placement
  const paint = opts.flat ? (c)=>drawMonsterArt(0, 10.8, 90, art, color, c) : (c)=>drawMonsterArtShaded(c, 0, 10.8, 90, art, color, false);
  drawPainted(ctx, 'gi|'+idOf(art)+'|'+color+(opts.flat?'|f':''), paint, cx, cy, size, opts, 'box');
}
function drawItem(ctx, item, cx, cy, size, opts){
  const it = normItem(item, null);
  if (!it) return;
  drawEntry(ctx, obItemEntry(it), cx, cy, size, opts, 'crop');
}

// ---------- hero, classes, townsfolk ----------
const HERO_ENTRIES = new Map();
function heroEntry(className, race){
  const k = className+'|'+(race||'');
  let e = HERO_ENTRIES.get(k);
  if (!e){ e = heroLook(className, race); HERO_ENTRIES.set(k, e); }
  return e;
}
function classStartsWithStaff(className){ const c = CLASSES.find(r=>r[0]===className); return !!c && c[3]==='Quarterstaff'; }
function drawHero(ctx, className, cx, cy, size, opts){
  opts = opts || {};
  if (opts.style==='icon'){
    // drawPlayerIcon(): staff pose when a Quarterstaff is equipped, sword pose otherwise, always COL.white
    const staff = opts.weapon ? opts.weapon==='Quarterstaff' : classStartsWithStaff(className);
    const art = staff ? PLAYER_ART_STAFF : PLAYER_ART_SWORD, color = opts.color || COL.white;
    const paint = opts.shaded ? (c)=>drawMonsterArtShaded(c, 0, 10.8, 90, art, color, false) : (c)=>drawMonsterArt(0, 10.8, 90, art, color, c);
    drawPainted(ctx, 'hi|'+idOf(art)+'|'+color+(opts.shaded?'|s':''), paint, cx, cy, size, opts, 'box');
    return;
  }
  const pe = heroEntry(className, opts.race);
  drawPainted(ctx, 'mp|'+idOf(pe), portraitPaint(pe, false), cx, cy, size, opts, 'box');
}
function heroSprite(className, race){ if (!HAS_DOM) return null; try{ return fpUndeadSprite(heroEntry(className, race), false); }catch(e){ return null; } }
function drawClassIcon(ctx, className, cx, cy, size, opts){ drawEntry(ctx, dhClassIcon(className), cx, cy, size, opts, 'crop'); }
// dhClassIcon(), verbatim logic (depthcrawl.html 10975)
function dhClassIcon(cls){
  if (WAND_CLASSES.includes(cls)) return obEntry('weapon',{kind:'wand'});
  if (cls==='Rogue') return obEntry('weapon',{kind:'dagger'});
  if (cls==='Ranger') return obEntry('weapon',{kind:'bow'});
  if (cls==='Barbarian') return obEntry('weapon',{kind:'greataxe'});
  if (cls==='Cleric' || cls==='Paladin') return obEntry('altar');
  if (cls==='Druid') return obEntry('idol');
  if (cls==='Monk') return obEntry('weapon',{kind:'staff'});
  if (cls==='Bard') return obEntry('banner',{col:'#2a6ab0'});
  return obEntry('weapon',{kind:'sword'});
}
const NPC_KINDS = ['blacksmith','tavern','alchemist','shop','questgiver','villager'];
const NPC_ENTRIES = new Map();
function drawNpc(ctx, kind, cx, cy, size, opts){
  opts = opts || {};
  const k = kind==='villager' ? 'villager|'+((opts.variant|0))+'|'+(opts.race||'') : kind;
  let e = NPC_ENTRIES.get(k);
  if (!e){
    e = kind==='villager' ? v3VillagerLook(Math.abs(opts.variant|0), opts.race) : (V3_LOOK[kind] ? V3_LOOK[kind]() : null);
    if (!e) return;
    NPC_ENTRIES.set(k, e);
  }
  drawPainted(ctx, 'mp|'+idOf(e), portraitPaint(e, false), cx, cy, size, opts, 'box');
}

// ---------- extra recipe art ----------
const EXTRA_ART = {
  mythic:        { art:MYTHIC_ART, color:COL.mythic },
  encounter:     { art:ENCOUNTER_ART, color:COL.encounter },
  villager:      { art:VILLAGER_ART, color:COL.cyan },
  questgiver:    { art:VILLAGER_ART, color:COL.gold },
  summon:        { art:SUMMON_ART, color:COL.purple },
  boat:          { art:BOAT_ART, color:COL.cyan },
  stairsDown:    { art:STAIRS_DOWN_ART, color:COL.amber },
  stairsUp:      { art:STAIRS_UP_ART, color:COL.green },
  playerSword:   { art:PLAYER_ART_SWORD, color:COL.white },
  playerStaff:   { art:PLAYER_ART_STAFF, color:COL.white },
  buildingDwarf: { art:VILLAGE_RACE_THEME.dwarf.art, color:VILLAGE_RACE_THEME.dwarf.color },
  buildingElf:   { art:VILLAGE_RACE_THEME.elf.art,   color:VILLAGE_RACE_THEME.elf.color },
  buildingHuman: { art:VILLAGE_RACE_THEME.human.art, color:VILLAGE_RACE_THEME.human.color },
  buildingOrc:   { art:VILLAGE_RACE_THEME.orc.art,   color:VILLAGE_RACE_THEME.orc.color },
  siteTown:      { art:SITE_ART[OW_TOWN], color:COL.brightGreen },
  siteDungeon:   { art:SITE_ART[OW_DUNGEON], color:COL.amber },
  siteCastle:    { art:SITE_ART[OW_CASTLE], color:COL.brightRed },
  siteNecrotower:{ art:SITE_ART[OW_NECROTOWER], color:COL.purple },
  siteTemple:    { art:SITE_ART[OW_TEMPLE], color:COL.cyan },
  siteGraveyard: { art:SITE_ART[OW_GRAVEYARD], color:COL.dim },
  siteMine:      { art:SITE_ART[OW_MINE], color:COL.copper },
  siteLair:      { art:SITE_ART[OW_LAIR], color:COL.bossOrange },
  torch:         { art:TORCH_ART, color:COL.amber },
  flame:         { art:FP_FLAME_ART, color:'#ffab4a' },
  goldPile:      { art:FP_GOLD_ART, color:COL.gold },
  vault:         { art:VAULT_ART, color:COL.gold },
  corruptChest:  { art:CORRUPT_CHEST_ART, color:COL.purple },
  shop:          { art:SHOP_ART, color:COL.gold },
  tavern:        { art:TAVERN_ART, color:COL.tavern },
  blacksmith:    { art:BLACKSMITH_ART, color:COL.dim },
  alchemist:     { art:ALCHEMIST_ART, color:COL.green },
  exit:          { art:EXIT_ART, color:COL.cyan },
  itemPotion:    { art:ITEM_POTION_ART, color:COL.red },
  itemWeapon:    { art:ITEM_WEAPON_ART, color:COL.text },
  itemMisc:      { art:ITEM_MISC_ART, color:COL.cyan },
  decoThrone:    { art:DECO_ART.throne[0], color:DECO_ART.throne[1] },
  decoBanner:    { art:DECO_ART.banner[0], color:DECO_ART.banner[1] },
  decoRune:      { art:DECO_ART.rune[0], color:DECO_ART.rune[1] },
  decoAltar:     { art:DECO_ART.altar[0], color:DECO_ART.altar[1] },
  decoIdol:      { art:DECO_ART.idol[0], color:DECO_ART.idol[1] },
  decoPool:      { art:DECO_ART.pool[0], color:DECO_ART.pool[1] },
  decoGrave:     { art:DECO_ART.grave[0], color:DECO_ART.grave[1] },
  decoOre:       { art:DECO_ART.ore[0], color:DECO_ART.ore[1] },
  gearHelmet:    { art:HELMET_ART, color:COL.text },
  gearAmulet:    { art:AMULET_ART, color:COL.text },
  gearChest:     { art:CHEST_ART, color:COL.text },
  gearArms:      { art:ARMS_ART, color:COL.text },
  gearLegs:      { art:LEGS_ART, color:COL.text },
  gearRing:      { art:RING_ART, color:COL.text },
  gearBow:       { art:BOW_ART, color:COL.text },
  gearWand:      { art:WAND_ART, color:COL.text },
};
for (const k of Object.keys(WEAPON_ARCHETYPE_ART)) EXTRA_ART['weapon'+k[0].toUpperCase()+k.slice(1)] = { art:WEAPON_ARCHETYPE_ART[k], color:COL.text };
const COMPANION_COLORS = { wolf:[150,150,150], direwolf:[120,120,130], winterwolf:[200,220,235], bear:[140,100,70], directbear:[110,80,60],
  treant:[110,140,80], panther:[70,70,90], hawk:[180,150,110], imp:[200,80,60], vrock:[130,140,90], succubus:[200,120,140], balor:[200,60,40] };
const COMPANIONS = {};
for (const k of Object.keys(COMPANION_ART)){
  const nm = { direwolf:'dire wolf', winterwolf:'winter wolf', directbear:'dire bear', bear:'brown bear' }[k] || k;
  COMPANIONS[k] = { nm, undead:false, rgb:COMPANION_COLORS[k]||[200,200,200], art:COMPANION_ART[k] };
}

// ---------- textures and backdrops ----------
const THEMES = Object.keys(FP_THEME_SPECS);
const TEXTURE_SLOTS = ['wall','wall2','wallTorch','floor','floor2','ceil','fence','edge','pit','rune','water'];
const TEXTURES = new Map();
function texGen(theme, slot){
  const s = FP_THEME_SPECS[theme];
  if (!s) return null;
  // the same slots fpTheme() builds for the first-person view
  switch (slot){
    case 'wall': return s.wall;
    case 'wall2': return s.wall2 || s.wall;
    case 'wallTorch': return fpSconce(s.wall);
    case 'floor': return s.floor;
    case 'floor2': return s.floor2 || s.floor;
    case 'ceil': return s.ceil || null;
    case 'fence': return s.fence || null;
    case 'edge': return s.edge || s.floor;
    case 'pit': return fpPit(s.floor);
    case 'rune': return fpRuneFloor(s.floor);
    case 'water': return fpWater();
  }
  return null;
}
function texture(theme, slot){
  if (!HAS_DOM) return null;
  if (ROSTER_INFO[theme]) theme = ROSTER_INFO[theme].theme;
  slot = slot || 'wall';
  const key = theme+'|'+slot;
  if (TEXTURES.has(key)) return TEXTURES.get(key);
  let cv = null;
  const fn = texGen(theme, slot);
  if (fn){
    try{
      const t = fpMakeTex(fn);
      cv = mkCanvas(FP_TR, FP_TR);
      const c = cv.getContext('2d'), im = c.createImageData(FP_TR, FP_TR), d = im.data;
      for (let i=0;i<FP_TR*FP_TR;i++){ d[i*4] = t.r[i]; d[i*4+1] = t.g[i]; d[i*4+2] = t.b[i]; d[i*4+3] = (t.a && t.a[i]) ? 0 : 255; }
      c.putImageData(im,0,0);
    }catch(e){ cv = null; }
  }
  TEXTURES.set(key, cv);
  return cv;
}
function drawTiles(ctx, theme, slot, x, y, w, h, tile){
  const tex = texture(theme, slot);
  if (!tex) return;
  const s = (tile||64)/FP_TR;
  ctx.save();
  try{
    ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
    ctx.translate(x,y); ctx.scale(s,s);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = ctx.createPattern(tex, 'repeat');
    ctx.fillRect(0,0,w/s+1,h/s+1);
  } finally { ctx.restore(); }
}
function themeOf(key){ return ROSTER_INFO[key] ? ROSTER_INFO[key].theme : (FP_THEME_SPECS[key] ? key : 'dungeon'); }
function themeInfo(key){
  const theme = themeOf(key), s = FP_THEME_SPECS[theme];
  return { theme, outdoor:!!s.outdoor, sky: s.sky ? [fpTone(s.sky[0],0), fpTone(s.sky[1],0)] : null, hasCeiling:!!s.ceil, hasFence:!!s.fence };
}
// a scene composed from the game's own wall/floor textures, sky colours,
// torch-flame sprite and torch-light colour: a back wall (or, outdoors, a
// sky over a far row of hedges/rocks/railings) and a floor receding toward
// the viewer. The layout is new (the game renders these textures in a
// first-person raycaster/3D view); every pixel of texture is the game's.
const BACKDROPS = new Map();
function backdropLayout(theme, W, H){
  const s = FP_THEME_SPECS[theme], outdoor = !!s.outdoor;
  const hor = Math.round(H*(outdoor ? 0.56 : 0.6));               // where wall meets floor
  const tile = Math.max(8, Math.round(outdoor ? H*0.24 : hor));   // one wall cell, in px
  const eye = hor - tile/2;                                        // eye line: half a cell above the floor
  const cols = [];
  const n = Math.ceil(W/2/tile + 0.5);
  for (let i=-n;i<=n;i++){
    const x = W/2 - tile/2 + i*tile;
    let slot = fpHash(i, 3, 77) > 0.62 ? 'wall2' : 'wall', torch = false;
    if (s.yard){ slot = (((i%4)+4)%4===2) ? (fpHash(i,5,77)>0.5 ? 'wall2' : 'wall') : 'fence'; }
    else if (!outdoor && (((i%3)+3)%3===1)){ slot = 'wallTorch'; torch = true; }
    cols.push({ i, x, slot, torch });
  }
  return { outdoor, hor, tile, eye, cols, night: !!s.yard };
}
function buildBackdrop(theme, W, H){
  const s = FP_THEME_SPECS[theme], L = backdropLayout(theme, W, H);
  const cv = mkCanvas(W,H), c = cv.getContext('2d');
  const { hor, tile, eye } = L;
  // sky / void
  if (s.sky){
    const g = c.createLinearGradient(0,0,0,hor);
    g.addColorStop(0, fpTone(s.sky[0],0)); g.addColorStop(1, fpTone(s.sky[1],0));
    c.fillStyle = g; c.fillRect(0,0,W,hor);
  } else { c.fillStyle = '#05070a'; c.fillRect(0,0,W,H); }
  // floor: one texture row per scanline, widening toward the viewer
  const ftex = texture(theme, 'floor');
  if (ftex){
    const pat = c.createPattern(ftex, 'repeat');
    const f = tile*(L.outdoor ? 6 : 4);                             // wall stands 6 (outdoors) / 4 cells away
    c.fillStyle = pat;
    for (let y=hor; y<H; y++){
      const d = y-eye+0.5, tp = 2*d, zt = f*0.5/d;
      const v = Math.floor((zt*FP_TR) % FP_TR), sx = tp/FP_TR;
      c.setTransform(sx,0,0,1,W/2,y-v);
      c.fillRect(-W/2/sx-1, v, W/sx+2, 1);
    }
    c.setTransform(1,0,0,1,0,0);
  }
  // back wall
  for (const col of L.cols){
    const tex = texture(theme, col.slot) || texture(theme, 'wall');
    if (tex) c.drawImage(tex, col.x, hor-tile, tile+0.5, tile);
  }
  const torches = L.cols.filter(k=>k.torch).map(k=>({ x:k.x+tile*(31.5/64), y:hor-tile+tile*(21/64), seed:k.i }));
  if (!L.outdoor || L.night){
    // darkness, with warm pools around the torches (multiply by a light map)
    const lm = mkCanvas(W,H), lc = lm.getContext('2d');
    lc.fillStyle = L.night ? 'rgb(128,140,186)' : 'rgb(92,92,108)'; lc.fillRect(0,0,W,H);
    lc.globalCompositeOperation = 'lighter';
    for (const t of torches){
      const r = tile*1.4, g = lc.createRadialGradient(t.x,t.y,0,t.x,t.y,r);
      g.addColorStop(0,'rgba(255,214,150,0.95)'); g.addColorStop(0.35,'rgba(255,171,74,0.5)'); g.addColorStop(1,'rgba(255,171,74,0)');
      lc.fillStyle = g; lc.fillRect(t.x-r,t.y-r,r*2,r*2);
      const fy = hor + (H-hor)*0.3, g2 = lc.createRadialGradient(t.x,fy,0,t.x,fy,r);
      g2.addColorStop(0,'rgba(255,171,74,0.5)'); g2.addColorStop(1,'rgba(255,171,74,0)');
      lc.save(); lc.translate(0,fy); lc.scale(1,0.45); lc.translate(0,-fy); lc.fillStyle = g2; lc.fillRect(t.x-r,fy-r,r*2,r*2); lc.restore();
    }
    if (!torches.length && !L.night){
      const g = lc.createRadialGradient(W/2,hor,0,W/2,hor,Math.max(W,H)*0.6);
      g.addColorStop(0,'rgba(255,200,140,0.55)'); g.addColorStop(1,'rgba(255,171,74,0)');
      lc.fillStyle = g; lc.fillRect(0,0,W,H);
    }
    c.globalCompositeOperation = 'multiply'; c.drawImage(lm,0,0); c.globalCompositeOperation = 'source-over';
    // the floor falls into shadow toward the wall
    const fg = c.createLinearGradient(0,hor,0,H);
    fg.addColorStop(0,'rgba(5,7,10,0.4)'); fg.addColorStop(0.7,'rgba(5,7,10,0)');
    c.fillStyle = fg; c.fillRect(0,hor,W,H-hor);
  } else {
    // open air: haze where the ground meets the far row, a soft shadow under it
    const hz = c.createLinearGradient(0,hor,0,H);
    hz.addColorStop(0, fpRgba(fpToHex(s.sky[1]), 0.42)); hz.addColorStop(0.6, fpRgba(fpToHex(s.sky[1]), 0));
    c.fillStyle = hz; c.fillRect(0,hor,W,H-hor);
    const sh = c.createLinearGradient(0,hor,0,hor+tile*0.3);
    sh.addColorStop(0,'rgba(0,0,0,0.35)'); sh.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle = sh; c.fillRect(0,hor,W,tile*0.3);
  }
  // vignette
  const vg = c.createRadialGradient(W/2,H*0.55,Math.min(W,H)*0.35,W/2,H*0.55,Math.hypot(W,H)*0.62);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1, L.outdoor && !L.night ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0.6)');
  c.fillStyle = vg; c.fillRect(0,0,W,H);
  return { cv, torches, hor, tile };
}
function fpToHex(rgb){ return '#'+rgb.map(v=>('0'+Math.round(clamp(v,0,255)).toString(16)).slice(-2)).join(''); }
function drawBackdrop(ctx, w, h, key, t, opts){
  const theme = themeOf(key);
  const info = { theme, horizon:h*0.6, groundY:h*0.86, tile:h*0.6, torches:[] };
  if (!(w>0 && h>0)) return info;
  if (!HAS_DOM){
    ctx.save(); ctx.fillStyle = (ROSTER_INFO[key] && ROSTER_INFO[key].bg) || '#05070a'; ctx.fillRect(0,0,w,h); ctx.restore();
    return info;
  }
  const k = Math.min(3, ctxScale(ctx));
  const W = Math.max(2, Math.round(w*k)), H = Math.max(2, Math.round(h*k));
  const bkey = theme+'|'+W+'|'+H;
  let b = BACKDROPS.get(bkey);
  if (!b){
    b = buildBackdrop(theme, W, H);
    BACKDROPS.set(bkey, b);
    if (BACKDROPS.size > 14){ const first = BACKDROPS.keys().next().value; BACKDROPS.delete(first); }
  }
  const sx = w/W, sy = h/H;
  ctx.save();
  try{
    ctx.drawImage(b.cv, 0, 0, w, h);
    for (const tc of b.torches){
      const x = tc.x*sx, y = tc.y*sy, fs = b.tile*sy*0.2;
      if (t===undefined || t===null) drawFlame(ctx, x, y - fs*0.5, fs);
      else drawFlame(ctx, x, y - fs*0.5, fs, t, tc.seed);
      info.torches.push({ x, y });
    }
  } finally { ctx.restore(); }
  info.horizon = b.hor*sy; info.tile = b.tile*sy;
  info.groundY = info.horizon + (h-info.horizon)*0.62;
  return info;
}

// ---------- hit sparks and floating numbers ----------
// the first-person view's particle bursts (fpBurst) and floating damage
// numbers (fpDrawParticles), re-plumbed from its 3D world space to 2D
// canvas pixels: `unit` is how many pixels one dungeon tile is worth.
function Fx(unit){
  if (!(this instanceof Fx)) return new Fx(unit);
  this.unit = unit || 64; this.parts = []; this.floats = [];
}
Fx.prototype.burst = function(x, y, col, n, spd, floorY){
  n = n===undefined ? 10 : n; spd = spd===undefined ? 1.6 : spd;
  for (let i=0;i<n;i++){
    const a = Math.random()*Math.PI*2, s = (0.3+Math.random()*0.7)*spd;
    this.parts.push({ x, y, vx:Math.cos(a)*s*0.5, vz:(Math.random()*0.9+0.2)*s, g:2.4,
      life:0.5+Math.random()*0.5, age:0, col:col||COL.red, r:0.02+Math.random()*0.02, floorY });
  }
};
Fx.prototype.ember = function(x, y){
  this.parts.push({ x:x+(Math.random()-0.5)*0.05*this.unit, y, vx:(Math.random()-0.5)*0.08, vz:0.25+Math.random()*0.2,
    life:1.2+Math.random(), age:0, col:'#ffb45c', add:true, r:0.012 });
};
Fx.prototype.float = function(x, y, txt, col, sizePx){
  this.floats.push({ x, y, txt:String(txt), col:col||COL.white, age:0, size:sizePx||22 });
};
Fx.prototype.update = function(dt){
  const U = this.unit, keep = [];
  for (const p of this.parts){
    p.age += dt;
    if (p.age>p.life) continue;
    p.x += p.vx*U*dt; p.y -= p.vz*U*dt;
    if (p.g) p.vz -= p.g*dt;
    if (p.floorY!==undefined && p.y>p.floorY){ p.y = p.floorY; p.vz *= -0.3; p.vx *= 0.6; }
    keep.push(p);
  }
  this.parts = keep.length>400 ? keep.slice(-400) : keep;
  const fk = [];
  for (const f of this.floats){ f.age += dt; if (f.age<=1.1) fk.push(f); }
  this.floats = fk;
};
Fx.prototype.draw = function(ctx){
  const U = this.unit;
  ctx.save();
  try{
    for (const p of this.parts){
      ctx.globalAlpha = Math.max(0, 1 - p.age/p.life);
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.6, p.r*U), 0, Math.PI*2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const f of this.floats){
      const size = f.size*(f.age<0.12 ? 0.7+f.age*2.5 : 1);
      ctx.globalAlpha = clamp((1.1-f.age)/0.4, 0, 1);
      ctx.font = "800 "+Math.round(size)+"px 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, size*0.16); ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      const y = f.y - f.age*0.45*U;
      ctx.strokeText(f.txt, f.x, y);
      ctx.fillStyle = f.col; ctx.fillText(f.txt, f.x, y);
    }
  } finally { ctx.restore(); }
};
Object.defineProperty(Fx.prototype, 'active', { get(){ return this.parts.length>0 || this.floats.length>0; } });

// ---------- sound ----------
function setMuted(m){ _muted = !!m; }
function setVolume(v){
  _volume = clamp(+v||0, 0, 1);
  try{ if (_master) _master.gain.value = _volume; }catch(e){}
}

const DCArt = {
  VERSION: 1,
  COL, QUALITY, RUNES: RUNES.slice(), RUNE_COLORS: Object.assign({}, RUNE_COLORS),
  qualityColor(q){ return qualityColor(Math.max(0, Math.min(4, q|0))); },
  runeColor(name){ return RUNE_COLORS[name] || '#cdd6d9'; },
  ROSTERS, ROSTER_KEYS: Object.keys(ROSTERS), ROSTER_INFO,
  PORTRAIT_NAMES: Object.keys(UNDEAD_PORTRAITS).concat(Object.keys(MONSTER_PORTRAITS)),
  drawMonster, monsterInfo, monsterSprite, drawRecipe, EXTRA_ART, COMPANIONS,
  OBJECT_KINDS, drawObject, objectSprite, drawFlame, flameFlicker,
  CLASSES: T_CLASSES, RACES: T_RACES, WEAPONS: T_WEAPONS, ARMOR: T_ARMOR, JEWEL: T_JEWEL, SLOTS: T_SLOTS, POTIONS: T_POTIONS,
  GEAR_SLOTS: PAPERDOLL_SLOTS.map(s=>({ key:s.key, label:s.label })),
  drawHero, heroSprite, drawClassIcon, NPC_KINDS, drawNpc,
  drawGearIcon, drawItem,
  THEMES, TEXTURE_SLOTS, texture, drawTiles, themeInfo, drawBackdrop,
  Fx,
  sfx, SFX_NAMES: Object.keys(SFX), setMuted, setVolume,
  isMuted(){ return _muted; },
  clearCaches(){ LAYERS.clear(); BACKDROPS.clear(); },
};
root.DCArt = DCArt;

})(typeof window!=='undefined' ? window : (typeof globalThis!=='undefined' ? globalThis : this));
