/* ==========================================================================
   Depthcrawl Idle - m3d.js : the 3D creatures of Depthcrawl @@GAME_VERSION@@ as a standalone module
   --------------------------------------------------------------------------
   One classic script, one global: DC3D (plus the kit files' entry point, see GLOBALS). Everything between the two
   "DEPTHCRAWL SLICE" marks is the game's own code, cut out of depthcrawl.html by name with
   tools/build-idle-3d.py (never retyped); the rest is this wrapper, tools/idle-3d-shim.js. To change the wrapper
   edit that file; to follow a new depthcrawl.html re-run

       python3 tools/build-idle-3d.py /path/to/depthcrawl.html      (its models/ directory next to it)

   NEEDS  three.js @@THREE_VERSION@@ (idle/vendor/three.min.js) loaded first as window.THREE - the version the game runs on.
          Without THREE or WebGL nothing throws: DC3D.supported() is false, the data tables (ROSTERS, KITS ...)
          still work (also under Node: require('./m3d.js') returns DC3D), creature() returns null.
   FILES  models/<kit>.js          the skinned-mesh kits, the game's own files, unmodified (100-550 KB each)
          models/parts/<NAME>.js   the people rig's base meshes (the 100 KB - 3 MB data lines of depthcrawl.html),
                                   moved out of the script by the build and fetched when a figure first needs one
          Both load by an injected <script src> (works from file://), from DC3D.setModelBase(url), default
          'models/' relative to the page.
   GLOBALS  DC3D, and mobkLoaded(name, data, rig): the kit files call it by that name. Nothing else.
   THREE IS PATCHED, as the game patches it (gfxThreeSetup, once, at the first DC3D call that needs THREE):
          ColorManagement.enabled = false, SkinnedMesh bounds taken from the rest shape, Frustum/InstancedMesh
          culling, Mesh.castShadow honouring "too small to cast", a no-op world-curve term in the shader chunks,
          Scene.prototype.onBeforeRender (keeps bows and staves upright). Make the renderer with
          DC3D.renderer() so it has the game's settings (legacy lights, sRGB output, ACES tone mapping);
          the figures' colours are tuned for exactly that.

   CONVENTIONS
     * Units are the game's: 1 = one dungeon tile. A man-sized monster stands about 0.74 high, the hero 0.86,
       a giant 1.3 - 2.4, a dragon up to 2.4 (a monster's size is the game's own, monSizeK).
     * A handle's object3D is a THREE.Group you own: put it in your scene, move/turn/scale it freely.
       Inside it the figure stands with its feet on y = 0 at the origin and FACES +Z (three's default
       "towards the viewer"). To face +X: object3D.rotation.y = Math.PI/2; to face -X: -Math.PI/2.
       Fliers and ghosts hover: their holder is lifted by handle.lift.
     * Nothing animates by itself: call handle.update(dt) (seconds) once a frame for every handle in view.
     * The game re-poses the figure inside object3D every update (a strike lunges about 0.16 forward).

   ---------------------------------------------------------------- DATA (no THREE needed)
   DC3D.VERSION            the depthcrawl.html release the slice came from, e.g. 'rs-983'
   DC3D.THREE_VERSION      the three.js version that release runs on
   DC3D.ROSTER_KEYS        ['dungeon','beast','swamp','desert','tundra','sea','human','cultist','construct','undead']
   DC3D.ROSTERS[key]       exactly 20 entries, weakest to strongest, the game's own tables (MONSTER_LEVELS and its
                           terrain/site skins, merged as pickSkinnedMonsterEntry merges them):
       { lvl 1..20, cb (combat level 3..126), nm, sym, hd, ac, atk, dmg1, dmg2, xp, undead, rgb:[r,g,b],
         abilities:[ids known to DCCore.DEFS.abilities], art (the old 2D recipe, for DCArt fallbacks),
         roster, color:'rgb(..)', kit: first kit name | null, kits:[names], model:'kit'|'figure',
         sizeK (monSizeK: 0.6 vermin .. 2.7 dragon), h (portrait height factor), lift, spirit }
       model 'kit'    wears a skinned kit from models/ (over the old jointed figure, which animates it)
             'figure' the game's own jointed/sculpted figure (no kit exists for it; "stand-in" in the brief)
   DC3D.EXTRAS             more names the game can build that no roster holds (pyramid, hell, pirates, the brief's
                           kit creatures: werewolf, kalphite, dagannoth ...): [{nm, undead, kit, kits, model, sizeK}]
   DC3D.NAMES              every name with a portrait (MONSTER_PORTRAITS + UNDEAD_PORTRAITS keys)
   DC3D.KITS               { name: { hash, file:'<name>.js', used:bool } } - the game's MOBK_LIST; used = some
                           roster/extra/hero wears it (those are the files the build copies by default)
   DC3D.PARTS              { NAME: bytes } - every figure-data table of the game; the build writes the ones in
                           DC3D.usedParts() to models/parts/ (all of them with --parts all)
   DC3D.CLASSES            { Fighter:{race, gear...}, ... } the hero looks (see hero())
   DC3D.kitFor(entryOrName)   -> kit name | null         DC3D.kitsFor(entryOrName) -> [names]
   DC3D.info(entryOrName)     -> { nm, undead, kit, kits, model, sizeK, h, lift }
   DC3D.usedKits() / DC3D.usedParts()   what the build copies

   ---------------------------------------------------------------- SETUP
   DC3D.supported()        true when THREE is loaded and a WebGL context can be made (checked once)
   DC3D.setModelBase(url)  where models/ lives (a trailing / is added). Call before the first creature.
   DC3D.config(o)          { budgetMs:8   a figure is built in slices of this many ms (sculpting is slow)
                             cache:true   keep sculpted shapes in IndexedDB 'dc-sculpt' between sessions, as the
                                          game does (silently off where IndexedDB is refused)
                             standIn:true show the old figure while a kit is on its way (as the game does) }
   DC3D.renderer(opts)     -> THREE.WebGLRenderer with the game's settings. opts: { canvas, alpha:true,
                           antialias:true, pixelRatio, shadows:false, preserveDrawingBuffer }. You own it.
   DC3D.lights(scene, mood) adds the bestiary's own lights (bvLights: a soft sky, a warm key from the front
                           right, a cool rim behind) and returns { hemi, key, rim, group, dispose() }.
                           mood: 'bestiary' (default) | 'dungeon' (dimmer sky, plus a warm torch PointLight,
                           returned as .torch) | { shadow:true } to let the key light cast shadows
                           (needs renderer.shadowMap.enabled, see renderer({shadows:true})).
   DC3D.ground(opts)       -> THREE.Mesh: a round floor that receives shadows. { radius:3, color:'#3a3630',
                           shadowOnly:false (true: invisible but for the shadows on it) }
   DC3D.blob(radius)       -> THREE.Mesh: the game's soft round blob shadow (m3dShadowMat), for scenes without
                           shadow maps; lay it under a figure (y = 0.005).

   ---------------------------------------------------------------- FIGURES
   DC3D.creature(entryOrName, opts) -> handle | null (no THREE/WebGL)
       entryOrName  a roster entry, any { nm, undead?, baseNm?, worldBoss?, lairBoss? } or a name. An unknown
                    name gets the nearest kind the bestiary would show (bvPortrait: dragon, knight, bandit ...).
       opts  { standIn, budgetMs (as config), boss:false (a floor boss stands 1.2x), scale:1, seed,
               coarse: how coarsely sculpted shapes are cut - the game's 1.6 for monsters, 1.45 for the hero;
               larger = fewer triangles on the sculpted parts (kits are fixed meshes and do not change) }
   DC3D.hero(classOrLook, opts) -> handle
       classOrLook  'Fighter' | 'Rogue' | 'Cleric' | 'Ranger' | 'Wizard' | 'Barbarian' | 'Paladin' | 'Warlock'
                    | 'Hero' (the adventurer), case-insensitive, or a look object like DC3D.CLASSES.Fighter:
                    { race:'Human'|'Dwarf'|'Wood Elf'|'High Elf'|'Half-Elf'|'Half-Orc'|'Halfling'|'Gnome'|
                           'Tiefling'|'Dragonborn',
                      look:{ body:0 man|1 woman, skin, hair, hairCol, beard, beardCol, eyes ... } (the game's
                           character-creation indices, see lookDefault), ranged:bool (fights with the bow),
                      gear:{ weapon, offhand, head, chest, legs, arms, feet, cape, ranged } each an item
                           { basis:'Longsword', fam:'metal'|'hide'|'cloth', tier:0..6, col, nm, staff, elem } }
                    The figure is the game's own player figure (rsPlayerLook + the people rig) in that gear.
   Both return at once. Until handle.ready resolves the group may be empty or hold the stand-in.

   handle = {
     object3D   THREE.Group (see CONVENTIONS)            name      the creature's / class's name
     ready      Promise<handle>, never rejects: resolved when the final figure (kit fitted) is in the group,
                or when it gave up (kit failed -> stays the old figure; nothing buildable -> handle.failed)
     kit        the kit it wears now (null while it is the stand-in or when it has none)
     kits       every kit it asked for                    model     'kit' | 'figure' | 'pending'
     height     standing height in units (0 until built)  radius    half its widest horizontal extent
     lift       hover height                              box       THREE.Box3 of the posed figure, local
     state      'idle' | 'walk' | 'attack' | 'cast' | 'breath' | 'hurt' | 'spawn' | 'death' | 'dead' | 'gone'
     anims      ['idle','walk','attack','cast','hurt','spawn','death','fade'] (+ 'breath' for dragons and hydras;
                no 'cast' for the few tentacled things without jointed arms: play('cast') strikes instead)
     weapon     'melee' | 'bow' | 'xbow' | 'staff' | null (what the attack clip is)
     update(dt)             advance and pose. Cheap to skip for figures out of view.
     play(anim, opts) -> seconds the clip takes (0 for the loops). Clips, all the game's own poses:
         'idle'    loop: breathing, weight shifts, a beast looking about            (m3dPose, moving 0)
         'walk'    loop: the gait in place - move object3D yourself                 (m3dPose, moving 1)
         'attack'  the creature's own strike: swing/stab/crush by its weapon, a bite, claws, a sting; an
                   archer draws and looses, about 0.41 s melee, 1.11 s bow. handle.hitTime('attack') is when it
                   lands (0.16 s melee, 0.44 s bow loose). Returns to the loop it was in.
         'cast'    arms raised (a beast throws its head back), 0.9 s                (m3dPoseExtra)
         'breath'  dragons and hydras: the breath pose, 1.2 s
         'hurt'    the game's white hit flash, 0.3 s (the game dropped flinches in RS-175). opts.strength 0..1
         'spawn'   claws its way up out of the floor, 0.83 s (the game's summoned-creature rise)
         'death'   the game's death for its kind - ragdoll for folk and beasts, a bug on its back, bones in a
                   heap, an ooze's puddle, a ghost thinning away - and it STAYS lying (state 'dead').
                   opts { dmg, maxHp, kind:'melee'|'ranged'|'magic'|'poison', elem, crit, from:[x,z] }
                   steer the throw (m3dBlowOf); from = where the blow came from in the handle's frame,
                   default [0,1] (the front). dmg defaults to 3 of maxHp 10 (a heavier blow throws it further; the
                   body stops within 0.9 of where it stood, the game's rule). About 0.9 s to fall; ragdolls
                   settle up to 1.5 s more.
                   (ghosts and whirlwinds leave nothing: state goes straight to 'gone')
         'fade'    a corpse fades out, 0.65 s, then state 'gone' and the group is empty
         Any clip after 'death' stands a fresh copy up first (handle.reset()), at once: its template is cached.
     hitTime(anim)          seconds into the clip when the blow lands
     duration(anim)         seconds, without playing
     reset()                a fresh standing copy (after a death), cheap: the template is cached
     setFlash(0..1)         drive the hit flash yourself            setEnraged(bool)  the game's red pulse
     tris()                 { triangles, meshes, skinned, bones } of the figure as built
     dispose()              remove from its parent and free its own GPU resources (shared templates stay
                            cached for the next copy; DC3D.dispose() frees those)
   }
   DC3D.preload(names) -> Promise: fetch kits (and build nothing). names: kit names, creature names or entries.
   DC3D.warm(entriesOrNames, opts) -> Promise: build the templates ahead (sliced), so creature() is instant.
   DC3D.portrait(entryOrName | {hero:'Fighter'} , sizePx | [w,h], opts) -> Promise<HTMLCanvasElement>
       The boss-card picture (the game's mthFrameJob framing: three-quarters, a long beast side-on, framed by
       its own points, transparent ground) drawn by ONE shared offscreen renderer and cached (LRU of 60).
       opts { small:bool (head-and-shoulders crop of long beasts), background:css|null, fresh:bool,
              coarse: as creature()/hero() - pass the value the live scene uses and the picture is drawn from the
              template already built for it instead of building a second, finer one }
       Resolves null without WebGL. The same request returns the same canvas while it is cached: drawImage it or
       put it in the page, but do not draw on it or resize it.
   DC3D.projectile(kind, col) -> THREE.Group: the game's ammo model: 'arrow' | 'bolt' | 'dart' | 'knife',
       pointing -Z; DC3D.aim(obj, dirVector3) turns it along a direction.
   DC3D.bursts(scene) -> { burst(x, y, z, color, count, speed), update(dt), points, dispose() }
       the game's particle bursts (fpBurst: blood, dust, sparks) as one THREE.Points in your scene.
       NOTE the game's burst coordinates are (x, z-on-floor, height): burst(x, y, z) here takes world x, y, z.
   ---------------------------------------------------------------- SCENERY (the game's own backdrop pieces)
   The pieces the game dresses its own dungeons, graveyards and land with, cut out by name like the figures. Units are tiles, as
   above; everything is built at the origin for you to place. All of it shares the game's caches: free a backdrop with release().
   DC3D.scenery.THEMES          the game's place looks (FP_THEME_SPECS): 'dungeon', 'necro', 'catacomb', 'graveyard', 'forest',
                                'swamp', 'dgForest', 'dgSwamp', 'dgHaunt', 'mine', 'temple', 'pyramid', 'lair', 'dgFrost' ...
   DC3D.scenery.material(theme, part, o) -> THREE.MeshPhongMaterial: that place's tiled stone, earth or water, one tile per texture
                                repeat, with its normal and specular maps (fpdMaterial, as fpdBuild's matFor makes it).
       part  'wall' 'wall2' 'trim' 'ceil' 'floor' 'floor2' 'water' 'edge' 'rock' 'bush' 'mound' 'wood' 'crate' 'fence', and the graveyard's
             'tomb' 'tomb2' 'cryptStone' 'cryptFloor' 'cryptCeil' 'hs1' 'hs2' 'tombRoof' 'ironDoor' 'bone' 'skull' 'cloth' 'wax'
       o     { vc:false (true: the geometry has a 'color' attribute - ambient occlusion), damp (moss in the joints, 0..1; default the
               place's own), wet (a sheen where water lies), worn:false (the plain generator), mossCol, tag (a separate copy) }
   DC3D.scenery.PROPS / prop(kind, seed, o) -> THREE.Group: a dungeon furnishing (dgPropModel, merged as the game merges it):
       'barrel' 'crate' 'rubble' 'cobweb' 'chains' 'rack' 'bench' 'sacks' 'shrine' 'column' 'heap' 'moss' 'skulls' 'brazier' 'puddle'
       'drip' 'flood'. seed picks its variation; o { rot }. A prop that moves has userData.anim(t, phase) (flames, glows) and/or
       userData.near(t, phase, distance, dt) (chains swing, webs sway; distance 9 = nobody near): call them each frame.
   DC3D.scenery.sconce()        -> Group: a wall torch facing +z, back plate on z = 0, its flame 1.6 up (userData.flame, a group to
                                flicker; userData.light, the local point for a light)
   DC3D.scenery.flame(scale)    -> Group: the game's flame of two additive cones (dgkFlame), 0.22 high at scale 1
   DC3D.scenery.trees(list, o)  -> Group: broadleaf trees and firs (shireTree, shirePine) - bark merged into one mesh, leaves as cards
                                that sway with tick(). list [{ kind:'oak'|'pine', x, y, z, scale, seed, leaves:false for a bare one }],
                                o { tint:[r,g,b] leaves, bark:[r,g,b], leafK: 0..1 of the leaves kept }
   DC3D.scenery.grass(A, B, o)  -> Mesh: the land's grass (shireGrassMat over shireBladeGeo): one curved blade per entry, swaying with
                                tick(). A Float32Array [x, y, z, rnd 0..1] per blade, B [height, width, yaw, lean 0..1] (the game's
                                blades: height 0.1 - 0.25, width 0.007 - 0.013, lean about 0.2); o { tint:[r,g,b] for all of it,
                                sun:[x,y,z] toward the sun, sunCol:[r,g,b] its light through the blades }
   DC3D.scenery.boulder(r, seed, o) -> Mesh: a land boulder (o3RockMake over o3RockTex), o { color:'#9a948a' }
   DC3D.scenery.rockGeo(seed)   -> BufferGeometry: a chipped stone of radius ~1 (dgkRockGeo, cached - do not dispose)
   DC3D.scenery.lumpy(detail, amp, seed, smooth) -> BufferGeometry: the field's rock or bush lump (fpdLumpy)
   DC3D.scenery.horizon(kind, seed) -> CanvasTexture 2048x256: a far skyline in white on clear (fpdHorizonTex): 'trees' | 'bare' | 'hills'
   DC3D.scenery.arch(w, h)      -> THREE.Shape: the game's pointed arch (fpdArch), w wide, h high, its foot on y = 0
   DC3D.scenery.graves(L)       -> Group: mausoleums and headstones (fpdGraveyard over a plot staged for it). L { cols, rows,
                                tombs:[[x,y]] (not on the plot's edge), graves:[[x,y]], face: turn every tomb (0: door toward +z) }
                                Tile (x, y) stands at (x + 0.5, 0, y + 0.5).
   DC3D.scenery.bones()         -> kit: .skull(x,y,z, turn, seed) .bone(x,y,z, turn, length) .shroud(x,y,z, turn) .candles(x,z, y0, seed)
                                .heap(x,z, turn, seed) (chainable), then .build() -> Group of the catacombs' instanced dead (fpdCatacombProps)
   DC3D.scenery.FURN / furn(k)  -> Group: a furnishing of the game's houses (furnModel: turned, rounded parts merged one mesh to a
                                material), a copy sharing the cached shapes, its foot on y = 0, its front toward +z: 'banner'
                                'tapestry' 'shield' 'wrack' 'armour' 'candle' 'candelabra' 'brazier' 'lamppost' 'chest' 'cask'
                                'vase' 'books' 'tidol' 'tskull' 'fountain' 'well' ... (FURN lists them all)
   DC3D.scenery.column(L, seed) -> BufferGeometry: the dungeon's fluted column shaft, L long, centred on the origin (dgkColumnGeo, cached)
   DC3D.scenery.rbox(w,h,d,r)   -> BufferGeometry: the game's box with rounded edges (v3RBoxGeo, cached - do not dispose)
   DC3D.scenery.crystal()       -> BufferGeometry: a six-sided crystal about 0.19 high (o3CrystalGeo, new each call)
   DC3D.scenery.hallMats()      -> { stone, pillar, gold, frame, carpet, banner, ... }: the castle throne hall's materials (fpdHallMats)
   DC3D.scenery.tick(t)         the leaves' wind clock (seconds)
   DC3D.scenery.release(group)  take it out of its parent and free every geometry, material and texture in it that no figure uses; the
                                game's caches forget the materials and pictures freed (they are made again when next asked for)

   DC3D.stats()   { templates, sculpts, kitsLoaded, partsLoaded, handles, buildMs:{name:ms} }
   DC3D.dispose() free every GPU resource the module holds (templates, sculpts, atlases, the portrait renderer
                  and its cache). Live handles become 'gone'. The module stays usable: figures rebuild on demand.
   ========================================================================== */
(function(root){
/* ---- what the slice expects around it: settings, sound and the log are cut out (tools/build-idle-3d.py CUT) */
let SET = {}; const SET_DEF = {};
function sfx(){} function logMsg(){} function notify(){}
const canvas = null, ctx = null;
let DC_BASE = 'models/';
const DC_CFG = { budgetMs:8, cache:true, standIn:true };
/* the people rig's base meshes, moved out to models/parts/: zParts' own lazy table, except that a table that
   is not here yet says so (DC_NEED) and the build is tried again once its file has come */
const DC_PARTS_B64 = {}, DC_PARTS_ST = {}, DC_PARTS_CB = {}, DC_NEED = new Set();
function dcParts(name){ let D = null;
  const get = ()=>{ if (D) return D; const b = DC_PARTS_B64[name];
    if (b===undefined){ if (DC_PARTS_ST[name]==='fail') return (D = {}); DC_NEED.add(name); throw { dcNeed:name }; }
    const r = atob(b), u = new Uint8Array(r.length); for (let i=0;i<r.length;i++) u[i] = r.charCodeAt(i);
    D = JSON.parse(new TextDecoder().decode(zInflate(u))); delete DC_PARTS_B64[name]; DC_PARTS_B64[name] = ''; return D; };
  return new Proxy({}, { get:(t, k)=>get()[k], has:(t, k)=>k in get(), ownKeys:()=>Reflect.ownKeys(get()), getOwnPropertyDescriptor:(t, k)=>{ const d = Object.getOwnPropertyDescriptor(get(), k); if (d) d.configurable = true; return d; } }); }

/* ======================= DEPTHCRAWL SLICE (generated - do not edit) ======================= */
/*@@DEPTHCRAWL_SLICE@@*/
/* ======================= END OF DEPTHCRAWL SLICE ======================= */

/* (reg: what the templates own, so that freeing one copy leaves it alone. Weak: a template the game lets go (m3dTplTrim) frees its
   own shapes, and nothing here may keep their arrays alive after it) */
const dcRegNew = ()=>({ g:new WeakSet(), x:new WeakSet(), m:new WeakSet() });
const DC = { tq:Promise.resolve(), setup:false, ok:null, handles:new Set(), buildMs:{}, pr:null, prCache:new Map(), prQ:Promise.resolve(), reg:dcRegNew() };
const DC_PARTS_LIST = /*@@PARTS_LIST@@*/;
/* the floor a dying body is thrown across: open everywhere (the game keeps a body within 0.9 of where it fell) */
const DC_ROW = new Proxy({}, { get:()=>-1 }), DC_MAP = new Proxy({}, { get:()=>DC_ROW }), DC_POS = { x:0, y:0, mv:0 };
const has3 = ()=>typeof THREE!=='undefined';
function dcSupported(){
  if (DC.ok!==null) return DC.ok; DC.ok = false;
  try{ if (!has3() || typeof document==='undefined') return false; const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    DC.ok = !!gl; if (gl){ const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } }catch(e){ DC.ok = false; }
  return DC.ok;
}
/* the game state the figures read: a player to face and be sized against, no floor, no walls */
function dcSetup(){
  if (DC.setup) return true; if (!has3()) return false; DC.setup = true;
  gfxThreeSetup();
  G.player = { x:0, y:0, hp:10, turnCount:0, facing:0, race:'Human' }; G.gameMode = 2; G.mon = []; G.map = DC_MAP; G.gear = {};   /* (2: a roadside fight - an open floor with the arena's edge) */
  FPD.ok = true; FPD.scene = { add(){}, remove(){}, traverse(f){ for (const h of DC.handles) if (h.object3D) h.object3D.traverse(f); if (DC.pr && DC.pr.scene) DC.pr.scene.traverse(f); } };
  if (DC_CFG.cache) try{ sculptDbOpen(); }catch(e){}
  return true;
}
const dcNext = ()=>new Promise(res=>setTimeout(res, 0));
/* ---- files: the figure-data tables load like the kits, through the same entry point */
function dcScript(src, done){ try{ const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ()=>done(true); s.onerror = ()=>done(false); (document.head || document.documentElement).appendChild(s); }catch(e){ done(false); } }
function dcLoadParts(names){
  return Promise.all(names.map(n=>new Promise(res=>{
    if (DC_PARTS_B64[n]!==undefined || DC_PARTS_ST[n]==='fail') return res();
    (DC_PARTS_CB[n] = DC_PARTS_CB[n] || []).push(res); if (DC_PARTS_ST[n]==='load') return; DC_PARTS_ST[n] = 'load';
    let over = false; const fin = ok=>{ if (over) return; over = true; clearTimeout(to); if (DC_PARTS_B64[n]===undefined){ DC_PARTS_ST[n] = 'fail'; console.warn('DC3D: figure data ' + DC_BASE + 'parts/' + n + '.js ' + (ok ? 'holds nothing' : 'did not load') + ': figures that need it are built without it'); } else DC_PARTS_ST[n] = 'ok';
      const cb = DC_PARTS_CB[n]; delete DC_PARTS_CB[n]; for (const f of cb || []) f(); };
    const to = setTimeout(()=>fin(false), 30000); dcScript(DC_BASE + 'parts/' + n + '.js', fin); })));
}
const dcGameLoaded = mobkLoaded;
function dcLoaded(n, b64, rig){ if (rig && rig.dcParts===1){ if (typeof n==='string' && typeof b64==='string' && DC_PARTS_B64[n]===undefined) DC_PARTS_B64[n] = b64; return; } return dcGameLoaded(n, b64, rig); }

/* ---- which portrait, which kits */
function dcMon(x){
  if (x && typeof x==='object'){ const m = { nm:String(x.nm || ''), undead:!!x.undead }; for (const k of ['baseNm', 'worldBoss', 'orcus', 'lairBoss', 'mythicBeastIdx', 'corrupted', 'ghost']) if (x[k]!==undefined) m[k] = x[k]; return m; }
  const nm = String(x || ''), k = nm.toLowerCase(), e = DC_BY_NAME[k];
  return { nm, undead: e ? !!e.undead : (BV_UNDEAD_RE.test(k) && !!undeadPortraitFor(k, true)) };
}
function dcPortrait0(m){ return monsterPortraitFor(m.nm, m.undead) || (m.baseNm && m.baseNm!==m.nm ? monsterPortraitFor(m.baseNm, m.undead) : null); }
function dcKitNames(m){
  const out = [], add = n=>{ if (n && MOBK_LIST[n]!==undefined && !out.includes(n)) out.push(n); };
  try{ const p0 = dcPortrait0(m); if (!p0) return out;
    if (p0.o && p0.o.kitSk && !p0.noKit) add(p0.o.kitSk);
    const q = m3dBuilders().has(p0.paint) ? p0 : (p0.paint===udPaintSkeleton && !(p0.o && p0.o.kitSk) ? null : m3dFromUndead(p0));
    if (q) for (const n of mobkNames(q)) add(n); }catch(e){}
  return out;
}
/* the portrait to build now: the game's (m3dPortrait - a kit skeleton only once its kit is here), else null for the
   sculpted skeleton, else the bestiary's nearest kind */
/* (the game's order: a skeleton or a lich is the sculpted skeleton, sk3, unless its kit is here; then the portrait) */
function dcPt(m){ if (sk3Wanted(m)) return null; let pt = null; try{ pt = m3dPortrait(m); }catch(e){} if (pt) return pt; try{ return bvPortrait(m); }catch(e){ return null; } }

/* ---- the hero: the game's player look (rsPlayerLook) over gear made up of the game's own item fields */
const DC_METAL = {}; RS_METALS.forEach((m, i)=>{ DC_METAL[m[0].toLowerCase()] = i; });
function dcItem(slot, it){
  if (!it) return null; if (typeof it==='string') it = { basis:it };
  const o = { used:true, basis:it.basis || '', nm:it.nm || it.basis || '', rsTier:it.tier||0 };
  const fam = it.fam || (slot==='weapon' || slot==='ranged' || slot==='cape' ? null : 'metal');
  if (fam){ o.rsFam = fam; const T = RS_ARMOUR[fam].tiers[Math.min(RS_ARMOUR[fam].tiers.length - 1, o.rsTier)]; o.rsCol = it.col || T[3]; }
  else if (slot==='weapon' || slot==='offhand'){ o.rsCol = it.col || RS_METALS[Math.min(RS_METALS.length - 1, o.rsTier)][5]; }
  else if (it.col) o.rsCol = it.col;
  if (it.staff){ o.rsStaff = 1; if (it.elem) o.rsElem = it.elem; }
  if (slot==='ranged'){ o.range = 6; if (it.xbow) o.xbow = 1; }
  if (slot==='offhand' && it.weapon) o.offWeapon = 1;
  for (const k of ['trimDye', 'dye', 'capeCol', 'capeTier', 'uniqueId', 'lookFam', 'orcWand', 'godCape', 'skillCape']) if (it[k]!==undefined) o[k] = it[k];
  return o;
}
const DC_CLASSES = {
  Hero:      { race:'Human', look:{}, gear:{ weapon:{ basis:'Longsword', tier:3 }, offhand:{ basis:'Kiteshield', fam:'metal', tier:3 }, chest:{ fam:'metal', tier:3 }, legs:{ fam:'metal', tier:3 }, feet:{ fam:'metal', tier:3 }, arms:{ fam:'metal', tier:3 }, cape:{ nm:'Blue Cape', col:'#2a40a0' } } },
  Fighter:   { race:'Human', look:{ hair:1, hairCol:1, beard:1, beardCol:1 }, gear:{ weapon:{ basis:'Longsword', tier:2 }, offhand:{ basis:'Kiteshield', fam:'metal', tier:2 }, head:{ fam:'metal', tier:2 }, chest:{ fam:'metal', tier:2 }, legs:{ fam:'metal', tier:2 }, feet:{ fam:'metal', tier:2 }, arms:{ fam:'metal', tier:2 }, cape:{ nm:'Red Cape', col:'#a02020' } } },
  Rogue:     { race:'Halfling', look:{}, gear:{ weapon:{ basis:'Dagger', tier:2 }, offhand:{ basis:'Dagger', tier:2, weapon:1, col:RS_METALS[2][5] }, head:{ fam:'hide', tier:1 }, chest:{ fam:'hide', tier:1 }, legs:{ fam:'hide', tier:1 }, arms:{ fam:'hide', tier:1 }, cape:{ nm:'Black Cape', col:'#1a1a1e' } } },
  Cleric:    { race:'Dwarf', look:{}, gear:{ weapon:{ basis:'Mace', tier:3 }, offhand:{ basis:'Kiteshield', fam:'metal', tier:3 }, chest:{ fam:'metal', tier:3 }, legs:{ fam:'metal', tier:1 }, feet:{ fam:'metal', tier:1 }, arms:{ fam:'metal', tier:1 }, cape:{ nm:'Saradomin Cape', col:'#2a4ab0', godCape:1 } } },
  Ranger:    { race:'Wood Elf', look:{}, ranged:true, gear:{ ranged:{ basis:'Longbow', nm:'Yew Longbow' }, weapon:{ basis:'Shortsword', tier:2 }, chest:{ fam:'hide', tier:3 }, legs:{ fam:'hide', tier:3 }, arms:{ fam:'hide', tier:3 }, feet:{ fam:'hide', tier:3 }, cape:{ basis:'Quiver', nm:'Leather Quiver', col:'#7a5230' } } },
  Wizard:    { race:'High Elf', look:{ body:1 }, gear:{ weapon:{ basis:'Staff', nm:'Mystic Fire Staff', staff:1, elem:'fire' }, offhand:{ basis:'Tome', fam:'cloth', tier:2 }, head:{ fam:'cloth', tier:2 }, chest:{ fam:'cloth', tier:2 }, legs:{ fam:'cloth', tier:2 }, feet:{ fam:'cloth', tier:2 } } },
  Barbarian: { race:'Half-Orc', look:{}, gear:{ weapon:{ basis:'Battleaxe', tier:4 }, legs:{ fam:'hide', tier:0 }, feet:{ fam:'hide', tier:0 }, arms:{ fam:'hide', tier:2 }, cape:{ nm:'Legends Cape', col:'#6a5440', capeTier:4 } } },
  Paladin:   { race:'Human', look:{ body:1, hair:2, hairCol:5 }, gear:{ weapon:{ basis:'Warhammer', tier:5 }, offhand:{ basis:'Kiteshield', fam:'metal', tier:5 }, chest:{ fam:'metal', tier:5 }, legs:{ fam:'metal', tier:5 }, feet:{ fam:'metal', tier:5 }, arms:{ fam:'metal', tier:5 }, cape:{ nm:'Legends Cape', col:'#e0d8c0' } } },
  Warlock:   { race:'Half-Elf', look:{ hairCol:0, beard:2, beardCol:0, eyes:5 }, gear:{ weapon:{ basis:'Staff', nm:'Ancient Staff', staff:1 }, offhand:{ basis:'Tome', fam:'cloth', tier:4 }, chest:{ fam:'cloth', tier:4 }, legs:{ fam:'cloth', tier:4 }, feet:{ fam:'cloth', tier:4 }, arms:{ fam:'cloth', tier:4 }, cape:{ nm:'Zamorak Cape', col:'#a01e1e', godCape:1 } } },
};
function dcClass(x){ if (x && typeof x==='object') return x; const k = String(x || 'Hero').toLowerCase(); for (const n in DC_CLASSES) if (n.toLowerCase()===k) return DC_CLASSES[n]; return DC_CLASSES.Hero; }
function dcHeroPt(C){
  const p0 = G.player, g0 = G.gear, gear = {}; for (const k of ['weapon', 'offhand', 'head', 'chest', 'legs', 'arms', 'feet', 'cape', 'ranged']) gear[k] = dcItem(k, C.gear && C.gear[k]);
  G.gear = gear; G.player = Object.assign({}, p0, { race:C.race || 'Human', look:Object.assign({}, C.look || {}), rsLastType:C.ranged ? 'ranged' : 'melee', hideLook:null, cosmetic:null, emblem:C.emblem || null, capeEmblem:C.capeEmblem || null });
  try{ return rsPlayerLook(); } finally { G.gear = g0; G.player = p0; }
}

/* ---- building: a template made a slice at a time (m3dTemplateTry), its data files fetched as it asks for them */
/* one template at a time: the game keeps only a handful of half-built ones (M3D_TRY), and a dozen figures asked for
   at once would push each other out of it for ever */
function dcTemplate(pt, budget, coarse){ const run = ()=>dcTemplate1(pt, budget, coarse), p = DC.tq.then(run, run); DC.tq = p.catch(()=>{}); return p; }
async function dcTemplate1(pt, budget, coarse){
  for (let round = 0; round < 12; round++){
    DC_NEED.clear(); let t = null, err = null, guard = 0;
    while (!t){
      try{ t = coarse(()=>m3dTemplateTry(pt, performance.now() + budget)); }catch(e){ err = e; break; }
      if (DC_NEED.size) break; if (!t){ if (++guard > 4000) throw new Error('DC3D: a figure never finished building'); await dcNext(); }
    }
    if (!DC_NEED.size){ if (err) throw err; return t; }
    try{ const k = coarse(()=>m3dTplKey(pt)); M3D.tpl.delete(k); M3D_TRY.delete(k); }catch(e){}
    await dcLoadParts([...DC_NEED]);
  }
  throw new Error('DC3D: figure data kept missing');
}
function dcReg(t, again){ if (!t || (t.userData.dcReg && !again)) return; t.userData.dcReg = 1; t.traverse(o=>{ if (o.geometry) DC.reg.g.add(o.geometry); for (const m of [].concat(o.material || [])) if (m){ DC.reg.m.add(m); for (const k in m){ const v = m[k]; if (v && v.isTexture) DC.reg.x.add(v); } } }); }
async function dcSkeleton(wait){ for (let i=0;i<(wait ? 3000 : 1);i++){ if (sk3Init() && SK3.ok) return true; if (SK3.ok===false && SK3.started && !SK3.building) return false; if (wait) await new Promise(r=>setTimeout(r, 20)); } return false; }
/* (how coarsely the sculpted shapes are cut: the game's own 1.45 for the player, 1.6 for monsters, unless asked) */
function dcWrap(h){ const cz = +h.opts.coarse; return cz >= 1 ? (fn=>{ const c0 = M3D_COARSE; M3D_COARSE = cz; try{ return fn(); } finally { M3D_COARSE = c0; } }) : (h.hero ? m3dPlayerBuild : fpdMonBuild); }
/* a copy from a template that is there (or the sculpted skeleton, once sculpted): no waiting */
function dcInst(h, pt, wrap){
  const m = h.m; let E = null;
  if (h.hero){ E = wrap(()=>m3dInstance(m, pt)); E.pt = pt; E.holder.scale.setScalar(0.86*(pt.stature || 1)/E.H); E.dcH = 0.86*(pt.stature || 1); }
  else if (!pt){ E = sk3Instance(m); if (!E) return null; E.dcH = E.H; }
  else { const b0 = G.isBossFloor, m0 = G.mon, g0 = G.gameMode;
    if (h.opts.boss){ G.gameMode = 1; G.isBossFloor = true; G.mon = [m]; G.bossIdx = 0; }
    try{ E = wrap(()=>m3dInstance(m, pt)); } finally { G.gameMode = g0; G.isBossFloor = b0; G.mon = m0; }
    E.pt = pt; E.dcH = E.H; }
  MOBK_WAIT.delete(E);   /* (the swap for a late kit is ours: dcProduce builds the figure again once the kit is here) */
  if (E.tpl) dcReg(E.tpl); if (h.opts.seed!==undefined) E.seed = h.opts.seed;
  return E;
}
function dcBuildNow(h){ try{ const wrap = dcWrap(h), pt = h.hero ? (h.pt || (h.pt = dcHeroPt(h.cls))) : dcPt(h.m);
    if (!pt){ if (h.hero || !SK3.ok) return null; } else if (!M3D.tpl.has(wrap(()=>m3dTplKey(pt)))) return null;
    return dcInst(h, pt, wrap); }catch(e){ return null; } }
/* one figure for a handle, as the game makes it: E = { holder, root, rig, H, ... } */
async function dcBuild(h, final){
  const m = h.m, budget = h.opts.budgetMs || DC_CFG.budgetMs, t0 = performance.now(), wrap = dcWrap(h); let pt = null;
  if (h.hero){ pt = h.pt || (h.pt = dcHeroPt(h.cls)); await dcTemplate(pt, budget, wrap); }
  else { pt = dcPt(m); if (!pt){ if (!(await dcSkeleton(final))) return null; } else await dcTemplate(pt, budget, wrap); }
  const E = dcInst(h, pt, wrap); if (!E) return null;
  const nm = h.name + (final ? '' : ' (stand-in)'); if (DC.buildMs[nm]===undefined) DC.buildMs[nm] = Math.round(performance.now() - t0);
  return E;
}
async function dcProduce(h){
  try{
    if (!dcSetup()) return;
    const names = h.kits, pend = names.some(n=>!MOBK_RIGS[n] && MOBK_ST[n]!=='fail');
    /* (its kits here and its template cached: the copy stands at once - through the template queue it would wait for every
       figure asked for before it, and a foe killed in under a second was never seen in 3D) */
    if (!pend){ const E0 = dcBuildNow(h); if (E0){ if (h._dead) dcFree(E0); else h._set(E0); return; } }
    if (pend){ for (const n of names) mobkLoad(n);
      if ((h.opts.standIn===undefined ? DC_CFG.standIn : h.opts.standIn)){ try{ const E = await dcBuild(h, false); if (E && !h._dead && !h.e) h._set(E); }catch(e){ if (!(e && e.dcNeed)) console.warn('DC3D: ' + h.name + ' stand-in: ' + (e && e.message || e)); } }
      await mobkReady(names); }
    if (h._dead) return;
    if (h.e && h.e.sk && sk3Wanted(h.m)){ /* the sculpted skeleton is what it is */ }
    else if (h.e && !h.e.sk && h.e.pt && !h.hero && dcPt(h.m)===h.e.pt && !mobkNames(h.e.pt).some(n=>MOBK_RIGS[n]) ){ /* nothing came: it is what it will be */ }
    else { const E = await dcBuild(h, true); if (h._dead){ if (E) dcFree(E); return; } if (E) h._set(E); }
    if (!h.e) h.failed = true;
  }catch(e){ console.warn('DC3D: ' + h.name + ': ' + (e && e.stack || e && e.message || e)); if (!h.e) h.failed = true; }
  finally { dcDropBench(); }
}
function dcFree(E){ if (!E) return; try{ if (E.holder && E.holder.parent) E.holder.parent.remove(E.holder); }catch(e){}
  /* what is this figure's alone (a robe's skirt and its weave, a cape's cloth, its own materials) goes with it; what its template and
     the kits share stays for the next one */
  const mats = new Set(), own = new Set(); try{ if (E.tpl) dcReg(E.tpl, true);
    E.holder.traverse(o=>{ if (o.geometry && !DC.reg.g.has(o.geometry) && !(o.geometry.userData && o.geometry.userData.keep)) own.add(o.geometry);
      for (const m of [].concat(o.material || [])) if (m){ mats.add(m); if (!DC.reg.m.has(m)) for (const k in m){ const v = m[k]; if (v && v.isTexture && !DC.reg.x.has(v)) own.add(v); } } }); }catch(e){}
  try{ if (E.rig && E.rig.ups) for (const p of E.rig.ups) M3D_UPS.delete(p); }catch(e){}
  try{ if (E.sk){ E.holder.traverse(o=>{ if (o.isSkinnedMesh && o.skeleton && o.skeleton.boneTexture) o.skeleton.dispose(); }); } else m3dRelease(E); }catch(e){}
  for (const m of mats) if (!DC.reg.m.has(m)) try{ m.dispose(); }catch(e){}
  for (const v of own) try{ v.dispose(); }catch(e){}
  M3D.live.delete(E); MOBK_WAIT.delete(E);
}

/* ---- the handle */
const DC_CLIP = { idle:0, walk:0, cast:0.9, breath:1.2, hurt:0.3, spawn:1/1.2, death:1.4/1.6, fade:1/1.6 };
function DCHandle(name, m, opts){
  this.name = name; this.m = m; this.opts = opts || {}; this.object3D = new THREE.Group(); this.object3D.name = 'DC3D:' + name; this.object3D.userData.dc3d = this;
  if (this.opts.scale) this.object3D.scale.setScalar(this.opts.scale);
  this.e = null; this.t = 1 + Math.random()*50; this.state = 'idle'; this.loop = 'idle'; this.flash = 0; this.flashK = 0; this.until = 0; this.height = 0; this.radius = 0; this.lift = 0; this.box = new THREE.Box3();
  this.kit = null; this.kits = []; this.model = 'pending'; this.failed = false; this._dead = false; this.hero = false; this.weapon = null;
  m.x = -0.5; m.y = -0.5; m.hp = m.maxHp = 10; m.alive = true; m.faceAt = { x:-0.5, y:0.5 }; m.wolf = 1;   /* (a werewolf shows the wolf, as the bestiary does) */
}
DCHandle.prototype = {
  _set(E){
    const old = this.e; if (old) dcFree(old); this.e = E; M3D.inst.set(this.m, E); this.object3D.add(E.holder);
    E.holder.position.set(0, E.lift || 0, 0); E.holder.rotation.set(0, 0, 0);
    const pk = E.pt ? mobkNames(E.pt).filter(n=>MOBK_RIGS[n]) : []; this.kit = pk[0] || null; this.model = this.kit ? 'kit' : 'figure';
    const wk = E.rig && E.rig.wk; this.weapon = E.rig ? (wk==='bow' || wk==='xbow' ? wk : wk==='staff' ? 'staff' : (E.rig.weapon || wk) ? 'melee' : null) : null;
    this.lift = E.lift || 0; this.state = this.loop; this.until = 0; this._fresh = true;
    try{ this._pose(0); this.object3D.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(this.object3D.matrixWorld).invert(), P = mthPoints(E.holder), b = this.box.makeEmpty(), v = new THREE.Vector3();
      for (let i=0;i<P.length;i+=3) b.expandByPoint(v.set(P[i], P[i+1], P[i+2]).applyMatrix4(inv));
      if (b.isEmpty()) b.setFromObject(E.holder); this.height = Math.max(0.05, b.max.y); this.radius = Math.max(Math.abs(b.min.x), b.max.x, Math.abs(b.min.z), b.max.z); }catch(e){ this.height = (E.dcH || 0.7) + this.lift; this.radius = 0.3; }
    /* (the game's casting pose lifts two jointed arms: a thing of tentacles has none, and never casts there) */
    const ar = E.rig && E.rig.arms; this.noCast = !!(ar && ar.length >= 2 && !(ar[0] && ar[0].sh && ar[0].el && ar[1] && ar[1].sh && ar[1].el));
    this.anims = ['idle', 'walk', 'attack'].concat(this.noCast ? [] : ['cast'], ['hurt', 'spawn', 'death', 'fade']).concat(E.rig && (E.rig.dragon || E.rig.necks) ? ['breath'] : []);
    const pd = this._pend; this._pend = null; if (pd && this.t - pd[2] < 0.5) this.play(pd[0], pd[1]);
  },
  _pose(dt){
    const E = this.e, m = this.m; if (!E) return; FP.t = this.t; FP.dt = dt; G.player.x = -0.5; G.player.y = 0.5; M3D.stamp++; E.stamp = M3D.stamp;
    const mv = this.loop==='walk' && this.state!=='spawn' ? 1 : 0, fl = this.flash;
    if (E.sk){ sk3Update(m, DC_POS, fl, mv); E.holder.rotation.y = 0; E.face = 0; E.holder.position.x = 0; return; }
    m3dPose(E, DC_POS, m, mv, fl);
    /* the game turns a figure towards its foe (and lets a beast look about): here it keeps facing +Z, with its lunge */
    const f = E.face || 0, hp = E.holder.position, back = -(hp.x*Math.sin(f) + hp.z*Math.cos(f)); hp.x = 0; hp.z = -back; E.holder.rotation.y = 0; E.face = 0;
  },
  update(dt){
    dt = Math.max(0, Math.min(0.1, +dt || 0)); const E = this.e; this.t += dt; if (!E || this.state==='gone') return;
    if (this.flashK > 0){ this.flashK = Math.max(0, this.flashK - dt/DC_CLIP.hurt); this.flash = this.flashS*this.flashK; }
    if (E.dying >= 0){
      FP.t = this.t; FP.dt = dt; const live = M3D.live, one = new Set([E]); M3D.live = one; try{ m3dSweep(); }catch(e){ console.warn(e); } finally { M3D.live = live; }
      if (!one.has(E) || E.released){ dcFree(E); this.e = null; this.state = 'gone'; M3D.inst.delete(this.m); return; }
      if (this.state==='death' && this.t >= this.until) this.state = 'dead';
      return;
    }
    if (this.until && this.t >= this.until){ this.until = 0; this.state = this.loop; }
    /* (a pose the game never asks of this kind must not stop the caller's frame: the clip is dropped, once, with a note) */
    try{ this._pose(dt); }catch(e){ const m = this.m; m._castT = m._breathT = m._atkT = undefined; this.until = 0; this.state = this.loop;
      if (!this._warned){ this._warned = true; console.warn('DC3D: ' + this.name + ': ' + (e && e.message || e)); } }
  },
  duration(a){ if (a==='attack') return this.weapon==='bow' || this.weapon==='xbow' ? 1/BOW_RATE : (this.e && this.e.sk ? 0.82 : 0.78)/1.9; return DC_CLIP[a] || 0; },
  hitTime(a){ if (a==='attack') return this.weapon==='bow' || this.weapon==='xbow' ? 0.4/BOW_RATE : (this.e && this.e.sk ? 0.3 : 0.3)/1.9; if (a==='cast') return 0.45; if (a==='breath') return 0.4; return 0; },
  reset(){ const E = this.e; if (this._dead) return this; if (E && !(E.dying >= 0) && this.state!=='gone') return this;
    this.state = this.loop = 'idle'; this.until = 0; this.flash = this.flashK = 0; const m = this.m; delete m._atkT; delete m._castT; delete m._breathT; m.alive = true;
    if (E) dcFree(E); this.e = null;
    /* (its template is cached, so the fresh copy stands at once; only after DC3D.dispose() is it built again over a few frames) */
    const E1 = dcBuildNow(this); if (E1){ this._set(E1); return this; }
    this._again = (this._again || Promise.resolve()).then(()=>this._dead || this.e ? null : dcBuild(this, true)).then(E2=>{ if (!E2) return; if (this._dead || this.e){ dcFree(E2); return; } this._set(E2); }, e=>console.warn('DC3D: ' + (e && e.message || e)));
    return this; },
  play(a, o){
    o = o || {}; const m = this.m; let E = this.e; if (this._dead) return 0;
    if (a!=='fade' && a!=='death' && (this.state==='gone' || (E && E.dying >= 0))){ this.reset(); E = this.e; }
    if (a==='cast' && this.noCast) a = 'attack';
    const d = this.duration(a), now = this.t || 0.001;
    if (a==='idle' || a==='walk'){ this.loop = a; if (!this.until) this.state = a; return 0; }
    if (!E){ if (a==='death') this.state = 'gone'; else this._pend = [a, o, this.t]; return d; }   /* (asked while a copy is on its way: played as it stands up, if that is within half a second) */
    if (a==='attack'){ m._atkT = now; E.atkSeen = null; E.atk = 0; }
    else if (a==='cast'){ m._castT = now; }
    else if (a==='breath'){ m._breathT = now; }
    else if (a==='hurt'){ this.flashS = o.strength===undefined ? 1 : +o.strength; this.flashK = 1; this.flash = this.flashS; return d; }
    else if (a==='spawn'){ E.rise = 0; }
    else if (a==='death'){
      if (E.dying >= 0) return 0; const f = o.from || [0, 1]; G.player.x = m.x + f[0]; G.player.y = m.y + f[1]; m.alive = false; this.flash = this.flashK = 0;
      for (const mt of E.mats || []) if (mt.emissive){ if (mt.userData.em0) mt.emissive.copy(mt.userData.em0); else mt.emissive.setScalar(0); }
      M3D.inst.set(m, E); this.object3D.updateMatrixWorld(true);
      try{ m3dKill(m, { dmg:o.dmg===undefined ? 3 : o.dmg, maxHp:o.maxHp || 10, kind:o.kind || 'melee', elem:o.elem, crit:!!o.crit }); }catch(e){ console.warn(e); }
      G.player.x = -0.5; G.player.y = 0.5; if (!(E.dying >= 0)) E.dying = 0; E.deathTurn = 0; G.player.turnCount = 0;
    }
    else if (a==='fade'){ if (E.dying >= 0){ E.deathTurn = -99; if (E.dying < 1.4) E.dying = 1.4; this.state = 'fade'; this.until = 0; return d; } return 0; }
    else return 0;
    this.state = a; this.until = this.t + d; return d;
  },
  setFlash(v){ this.flashK = 0; this.flash = Math.max(0, Math.min(1, +v || 0)); },
  setEnraged(b){ this.m.enraged = !!b; },
  tris(){ const r = { triangles:0, meshes:0, skinned:0, bones:0 }, seen = new Set(); if (this.e) this.e.holder.traverse(o=>{ if (!o.isMesh || !o.geometry || o.visible===false) return; const g = o.geometry, n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0); r.triangles += Math.floor(n/3)*(o.isInstancedMesh ? o.count : 1); r.meshes++; if (o.isSkinnedMesh){ r.skinned++; if (o.skeleton && !seen.has(o.skeleton)){ seen.add(o.skeleton); r.bones += o.skeleton.bones.length; } } }); return r; },
  dispose(){ if (this._dead) return; this._dead = true; DC.handles.delete(this); const E = this.e; this.e = null; if (E) dcFree(E); M3D.inst.delete(this.m); if (this.object3D.parent) this.object3D.parent.remove(this.object3D); this.state = 'gone'; },
};
function dcCreature(x, opts){
  if (!dcSupported() || !dcSetup()) return null;
  const m = dcMon(x), h = new DCHandle(m.nm, m, opts); h.kits = dcKitNames(m); DC.handles.add(h);
  h.ready = dcProduce(h).then(()=>h); return h;
}
function dcHero(x, opts){
  if (!dcSupported() || !dcSetup()) return null;
  const C = dcClass(x), nm = typeof x==='string' ? x : (C.name || 'hero'), h = new DCHandle(nm, { nm:'', hero:true }, opts); h.hero = true; h.cls = C; h.kits = []; DC.handles.add(h);
  h.ready = dcProduce(h).then(()=>h); return h;
}

/* ---- pictures: the boss card's framing (mthFrameJob), one renderer for all of them */
function dcRenderer(o){
  o = o || {}; dcSetup(); const T = THREE;
  const r = gfxThreeR(new T.WebGLRenderer({ canvas:o.canvas, alpha:o.alpha!==false, antialias:o.antialias!==false, preserveDrawingBuffer:!!o.preserveDrawingBuffer }));
  r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.setClearColor(0x000000, 0);
  r.setPixelRatio(o.pixelRatio || Math.min(2, (typeof window!=='undefined' && window.devicePixelRatio) || 1));
  if (o.shadows){ r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; }
  return r;
}
function dcLights(scene, mood){
  dcSetup(); const T = THREE, g = new T.Group(); g.name = 'DC3D:lights'; bvLights(g); const [hemi, key, rim] = g.children, out = { group:g, hemi, key, rim, torch:null };
  const o = typeof mood==='object' && mood ? mood : { mood };
  if (o.mood==='dungeon'){ hemi.intensity = 0.45; key.intensity = 1.1; const t = out.torch = new T.PointLight(0xffa860, 1.6, 9, 1.6); t.position.set(-1.6, 1.5, 1.2); g.add(t); }
  if (o.shadow){ key.castShadow = true; const s = key.shadow; s.mapSize.set(o.shadowSize || 1024, o.shadowSize || 1024); const c = s.camera, R = o.shadowRadius || 4; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 0.1; c.far = 30; s.bias = -0.0015; s.normalBias = 0.02; key.position.multiplyScalar(3); }
  if (scene) scene.add(g); out.dispose = ()=>{ if (g.parent) g.parent.remove(g); if (key.shadow && key.shadow.map) key.shadow.map.dispose(); };
  return out;
}
function dcGround(o){ o = o || {}; dcSetup(); const T = THREE, R = o.radius || 3, geo = new T.CircleGeometry(R, 48); geo.rotateX(-Math.PI/2);
  const mat = o.shadowOnly ? new T.ShadowMaterial({ opacity:0.45 }) : new T.MeshStandardMaterial({ color:m3dCol(o.color || '#3a3630'), roughness:0.95, metalness:0 });
  const m = new T.Mesh(geo, mat); m.receiveShadow = true; m.name = 'DC3D:ground'; return m; }
function dcBlob(r){ dcSetup(); const T = THREE, g = new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI/2); const m = new T.Mesh(g, m3dShadowMat()); m.scale.setScalar((r || 0.4)*2.4); m.position.y = 0.005; m.renderOrder = -1; m.name = 'DC3D:blob'; return m; }
function dcPortraitKey(x, W, H, o){ return (x && x.hero ? 'H:' + JSON.stringify(x.hero) : (()=>{ const m = dcMon(x); return (m.undead ? 'u:' : 'm:') + m.nm.toLowerCase() + (m.baseNm ? '/' + m.baseNm : '') + (m.worldBoss ? '!w' : '') + (m.lairBoss ? '!l' : ''); })()) + '|' + W + 'x' + H + (o.small ? 's' : '') + (o.background || '') + (o.yaw!==undefined ? 'y' + o.yaw : '') + (+o.coarse >= 1 ? 'c' + (+o.coarse) : ''); }
function dcPortrait(x, size, o){
  o = o || {}; if (!dcSupported() || !dcSetup()) return Promise.resolve(null);
  const W = Math.max(8, Math.round(Array.isArray(size) ? size[0] : size || 128)), H = Math.max(8, Math.round(Array.isArray(size) ? size[1] : size || 128)), key = dcPortraitKey(x, W, H, o);
  if (!o.fresh && DC.prCache.has(key)){ const c = DC.prCache.get(key); DC.prCache.delete(key); DC.prCache.set(key, c); return Promise.resolve(c); }
  const job = DC.prQ.then(async ()=>{
    if (!o.fresh && DC.prCache.has(key)) return DC.prCache.get(key);
    const T = THREE; if (!DC.pr){ const r = dcRenderer({ pixelRatio:1, preserveDrawingBuffer:true }); r.setSize(256, 256, false); const scene = new T.Scene(); bvLights(scene); DC.pr = { r, scene, cam:new T.PerspectiveCamera(26, 1, 0.01, 100) }; }
    const ho = { standIn:false }; if (+o.coarse >= 1) ho.coarse = +o.coarse;
    const P = DC.pr, h = x && x.hero ? dcHero(x.hero, ho) : dcCreature(x, ho); if (!h) return null;
    try{
      await h.ready; if (!h.e) return null;
      P.scene.add(h.object3D); const E = h.e; E.holder.position.set(0, E.lift || 0, 0); E.holder.rotation.set(0, 0, 0);
      MTH.cam = P.cam; mthFrameJob({ W, H, small:!!o.small || Math.min(W, H) < 80 }, { e:E });
      if (o.yaw!==undefined){ E.holder.rotation.y = o.yaw; E.holder.updateMatrixWorld(true); const pts = mthPoints(E.holder); if (pts.length >= 9) mthFrame(P.cam, pts, W/H); }
      const sz = P.r.getSize(new T.Vector2()); if (sz.x!==W || sz.y!==H) P.r.setSize(W, H, false);
      P.cam.aspect = W/H; P.cam.updateProjectionMatrix(); P.r.setClearColor(0x000000, 0); P.r.render(P.scene, P.cam);
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (o.background){ g.fillStyle = o.background; g.fillRect(0, 0, W, H); } g.drawImage(P.r.domElement, 0, 0, W, H);
      DC.prCache.set(key, c); while (DC.prCache.size > 60) DC.prCache.delete(DC.prCache.keys().next().value);   /* (dropped from the cache only: whoever holds the canvas keeps its picture) */
      return c;
    } finally { try{ P.scene.remove(h.object3D); h.dispose(); }catch(e){} }
  });
  DC.prQ = job.then(()=>{}, ()=>{}); return job.catch(e=>{ console.warn('DC3D.portrait: ' + (e && e.message || e)); return null; });
}
/* ---- small things that came with the slice */
function dcBursts(scene){
  dcSetup(); const T = THREE, MAX = 600, pos = new Float32Array(MAX*3), col = new Float32Array(MAX*3), geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const mat = new T.PointsMaterial({ size:0.05, vertexColors:true, transparent:true, depthWrite:false, sizeAttenuation:true }), pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.name = 'DC3D:bursts'; if (scene) scene.add(pts);
  let parts = []; const cc = new T.Color();
  return { points:pts,
    burst(x, y, z, color, n, spd){ const p0 = FP.parts; FP.parts = []; try{ fpBurst(x, z, y, color || '#8a1a10', n || 12, spd || 1); for (const p of FP.parts) parts.push(p); } finally { FP.parts = p0; } if (parts.length > MAX) parts = parts.slice(-MAX); },
    update(dt){ let n = 0; const keep = []; for (const p of parts){ p.age += dt; if (p.age >= p.life) continue; p.vz -= p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; if (p.z < 0.01){ p.z = 0.01; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
        const a = 1 - p.age/p.life; cc.set(p.col).convertSRGBToLinear(); pos[n*3] = p.x; pos[n*3+1] = p.z; pos[n*3+2] = p.y; col[n*3] = cc.r*a; col[n*3+1] = cc.g*a; col[n*3+2] = cc.b*a; n++; keep.push(p); }
      parts = keep; geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; },
    dispose(){ if (pts.parent) pts.parent.remove(pts); geo.dispose(); mat.dispose(); parts = []; } };
}
/* ---- scenery: the game's own stone, props, trees and graves, for a backdrop round the figures (DC3D.scenery) */
/* (the damp of each place, as fpdBuild has it: moss creeps into the joints of the stone) */
const DC_SC_DAMP = { catacomb:0.32, temple:0.4, city:0.3, swamp:0.5, necro:0.14, dungeon:0.12, mine:0.08, dgSwamp:0.5, dgForest:0.3, dgHaunt:0.2, dgJungle:0.4 };
const DC_SC_GY = { tomb:1, tomb2:1, cryptStone:1, cryptFloor:1, cryptCeil:1, hs1:1, hs2:1 };
/* a place's stone, earth or water, made exactly as fpdBuild's matFor makes it (fpdMaterial: a 256px picture of the game's own generator,
   a normal map and a specular map from its brightness). Cached under its key in FPD.mats, as the game caches it */
function dcScMat(key, part, o){
  o = o || {}; dcSetup(); const spec = FP_THEME_SPECS[key] || FP_THEME_SPECS.dungeon, out = !!spec.outdoor, vc = !!o.vc, bw = /mine|lair/.test(key) ? 5 : 11;
  const damp = o.damp!==undefined ? o.damp : (DC_SC_DAMP[key] || 0), wetFloor = o.wet!==undefined ? !!o.wet : /catacomb|temple|swamp/.test(key);
  const worn = (fn, s)=>out && o.worn===undefined ? fn : (o.worn===false ? fn : fpWorn(fn, s, { damp, mossCol:o.mossCol }));
  const id = (k)=>'idle:' + k + (vc ? ':vc' : '') + (o.tag ? ':' + o.tag : '');
  const F = (k, fn, opt)=>fpdMaterial(id(k), fn, Object.assign({ vc }, opt));
  if (DC_SC_GY[part] || FPD_GY_GENS[part] || part==='crate'){ const gm = (k, fn, opt)=>fpdMaterial(k + (vc ? ':vc' : ''), fn, Object.assign({ vc }, opt));
    if (part==='tomb') return gm('tomb', fpdTombGen([158,154,142], 161), { bump:9 });
    if (part==='tomb2') return gm('tomb2', fpdTombGen([140,136,128], 163), { bump:9 });
    if (part==='cryptStone') return gm('cryptStone', fpdTombGen([150,146,134], 165), { bump:9 });
    if (part==='cryptFloor') return gm('cryptFloor', fpBricks({base:[118,112,102], mc:[48,44,40], rows:2, cols:2, seed:169, stagger:false, mortar:3}), { bump:9, rough:0.6 });
    if (part==='cryptCeil') return gm('cryptCeil', fpRock({base:[80,76,70], seed:167}), { bump:5 });
    if (part==='hs1') return gm('hs1', fpdHeadstoneGen([128,128,134], 191), { bump:6, rough:0.7 });
    if (part==='hs2') return gm('hs2', fpdHeadstoneGen([170,162,142], 195), { bump:6 });
    if (part==='crate') return gm('crate', (x,y)=>{ const edge = x<6 || x>=58 || y<6 || y>=58, pl = Math.floor(y/14.5); let k2 = 0.55 + fpNoise(x, y*3%FP_TEX, 16, 51+pl)*0.3 + fpFbm(x,y,52)*0.2;
      if (!edge && y%14.5 < 1.2) k2 *= 0.45; if (edge) k2 *= (x<1 || x>=63 || y<1 || y>=63) ? 0.5 : 0.85;
      if (edge && ((x<6&&y<6) || (x>=58&&y<6) || (x<6&&y>=58) || (x>=58&&y>=58))) return fpScale([70,68,66], 0.8+fpFbm(x,y,53)*0.4); return fpScale([128,90,52], k2); }, { bump:10 });
    return gm(part, FPD_GY_GENS[part](), { bump: part==='ironDoor' ? 10 : 5, rough: part==='ironDoor' ? 0.55 : 0.85 }); }
  if (part==='fence') return F(key + ':fence', spec.fence || spec.wall, { bump:6, rough:0.5 });
  if (part==='wall') return F(key + ':wall', worn(spec.wall, 11), { bump:bw });
  if (part==='wall2') return F(key + ':wall2', worn(spec.wall2 || spec.wall, 17), { bump:bw });
  if (part==='trim') return F(key + ':trim', key==='mine' ? spec.ceil : (key==='lair' || key==='catacomb') ? spec.wall2 : spec.wall, { bump:bw });
  if (part==='ceil') return F(key + ':ceil', spec.ceil || spec.wall2 || spec.wall, { bump:6 });
  if (part==='rock') return F(key + ':rock', /desert|tundra/.test(key) ? spec.wall : (spec.wall2 || spec.wall), { bump:6 });
  if (part==='bush') return F(key + ':bush', spec.wall, { bump:9 });
  if (part==='mound') return F(key + ':mound', spec.floor, { bump:6 });
  if (part==='wood') return F('wood', (x,y)=>{ const g = fpNoise(x, y*4%FP_TEX, 16, 41), k2 = 0.5 + g*0.4 + fpFbm(x,y,44)*0.25 - (fpNoise(x, y*8%FP_TEX, 32, 45)>0.8 ? 0.15 : 0); return fpScale([112,74,42], k2); }, { bump:8 });
  const s = { floor:0, floor2:1, water:6, edge:7 }[part]; if (s===undefined) throw new Error('DC3D.scenery.material: no part ' + part);
  const fn = [spec.floor, spec.floor2 || spec.floor, 0, 0, 0, 0, fpWater(), spec.edge || spec.floor][s], wet = s===6 || (key==='swamp' && s===1) || (key==='sea' && s===7);
  const fm = F(key + ':f' + s, wet ? fn : worn(fn, 12 + s), wet ? { rough:0.15, bump:3, glow:0.6 } : { rough:0.55, glow:1.6, bump:bw*0.8, wet:wetFloor });
  if (key==='swamp' && s===1) fm.color.setRGB(0.4, 0.48, 0.3);   /* (marsh water is murky, not sea blue) */
  return fm;
}
/* the dungeon's furnishings (dgPropModel), each as the game builds and merges it: the outer group is yours to place and turn */
const DC_SC_PROPS = ['barrel', 'crate', 'rubble', 'cobweb', 'chains', 'rack', 'bench', 'sacks', 'shrine', 'column', 'heap', 'moss', 'skulls', 'brazier', 'puddle', 'drip', 'flood', 'lchest'];
function dcScProp(kind, seed, o){
  o = o || {}; dcSetup(); if (!DC_SC_PROPS.includes(kind)) throw new Error('DC3D.scenery.prop: no prop ' + kind);
  const T = THREE, outer = new T.Group(), g = new T.Group(), M = isoPropMat, add = (geo, mat, x, y, z)=>{ const m = new T.Mesh(geo, mat); m.position.set(x||0, y||0, z||0); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const mats = { wood:M('wood', '#6a4424'), dwood:M('dwood', '#3a2414'), stone:M('stone', '#7a766e', { roughness:0.95, flatShading:true }), iron:M('iron', '#4a4e54', { metalness:0.6, roughness:0.45 }),
    gold:M('gold', '#e8b830', { metalness:0.8, roughness:0.3, emissive:new T.Color('#5a3a00').convertSRGBToLinear() }) };
  const sd = (seed|0) || 1, p = { d:kind, rot:o.rot || 0, x:sd % 997, y:Math.floor(sd/997) + 13 }, h = (i)=>fpHash(p.x, p.y, 600+i);
  outer.add(g); dgPropModel(p, g, add, M, mats, h);
  if (DGK_MERGE.has(kind)){ try{ v3GrainFix(g); dgkMerge(g); }catch(e){ console.warn('DC3D.scenery.prop: ' + (e && e.message || e)); } }
  const ud = g.userData; if (ud.anim) outer.userData.anim = ud.anim; if (ud.near) outer.userData.near = ud.near;
  outer.name = 'DC3D:prop:' + kind; return outer;
}
/* a wall torch: the game's sconce (v3SconceModel - built facing +z, its back plate on z = 0, the cup 1.5 up) with a flame of its own
   (dgkFlame) in the cup. userData.flame is the flame's group, userData.light the point (local) a light belongs at */
function dcScSconce(){
  dcSetup(); const T = THREE, g = new T.Group(), s = v3SconceModel(null), up = s.userData.up; g.add(s);
  const p = up(0.36), fl = dgkFlame(g, 0.85, p[0], p[1] - 0.02, p[2]); const l = up(0.5);
  g.userData.flame = fl; g.userData.light = new T.Vector3(l[0], l[1], l[2] + 0.12); g.name = 'DC3D:sconce'; return g;
}
/* trees from the shire's own builders: a broadleaf (shireTree) or a fir (shirePine), their bark merged into one mesh and their leaves
   as the swaying cards (shireLeaves). list: [{ kind:'oak'|'pine', x, y, z, scale, seed, leaves:true }]; o: { tint:[r,g,b] on the leaves,
   bark:[r,g,b] on the bark (a dead or wet wood), leafK: share of the leaf cards kept (0..1) } */
function dcScTrees(list, o){
  o = o || {}; dcSetup(); dcScUniforms(); const T = THREE, g = new T.Group(), bark = [], cards = [];
  for (const t of list || []){ const sink = t.leaves===false ? [] : cards; (t.kind==='pine' ? shirePine : shireTree)(t.x || 0, t.y || 0, t.z || 0, t.scale || 1, (t.seed|0) || 1, bark, sink); }
  let cc = cards; if (o.leafK!==undefined && o.leafK < 1){ const R = shireRng(77); cc = cards.filter(()=>R() < o.leafK); }
  if (o.tint) for (const c of cc) c.t = [c.t[0]*o.tint[0], c.t[1]*o.tint[1], c.t[2]*o.tint[2]];
  if (bark.length){ let bm = shireBarkMat(); if (o.bark){ const b0 = bm; bm = b0.clone(); bm.color.setRGB(o.bark[0], o.bark[1], o.bark[2]); bm.onBeforeCompile = b0.onBeforeCompile; bm.customProgramCacheKey = b0.customProgramCacheKey; }
    const m = new T.Mesh(shireMerge(bark), bm); m.castShadow = m.receiveShadow = true; m.name = 'DC3D:bark'; g.add(m); }
  if (cc.length) shireLeaves(g, cc);
  g.name = 'DC3D:trees'; return g;
}
/* the shire's shared uniforms: its leaves sway on uGT; its see-through (the trees between the camera and you dissolve) is pointed away,
   below the world, so nothing here ever dissolves */
function dcScUniforms(){ const U = shireUniforms(); U.uCamP.value.set(0, -1e4, 0); U.uFocus.value.set(0, -1e4 + 1, 0); return U; }
/* the land's grass, unbent (a flat field: no one walks through it) */
let DC_SC_FIELD = null;
function dcScGrass(A, B, o){
  o = o || {}; dcSetup(); const T = THREE, U = dcScUniforms();
  if (!DC_SC_FIELD){ DC_SC_FIELD = new T.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); DC_SC_FIELD.needsUpdate = true; }
  U.tField.value = DC_SC_FIELD; U.uFR.value.set(0, 0, 1, 1);
  U.uTurf.value.fromArray(o.tint || [1, 1, 1]); U.uSunV.value.fromArray(o.sun || [0.3, 0.8, -0.5]).normalize(); U.uSunC.value.setRGB.apply(U.uSunC.value, o.sunCol || [1, 0.95, 0.85]);
  const bg = shireBladeGeo(), g = new T.InstancedBufferGeometry(); g.index = bg.index; g.setAttribute('position', bg.attributes.position);
  g.setAttribute('aA', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new T.InstancedBufferAttribute(B, 4)); g.instanceCount = A.length / 4;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i=0;i<A.length;i+=4){ x0 = Math.min(x0, A[i]); x1 = Math.max(x1, A[i]); z0 = Math.min(z0, A[i + 2]); z1 = Math.max(z1, A[i + 2]); }
  g.boundingSphere = new T.Sphere(new T.Vector3((x0 + x1)/2, 0.5, (z0 + z1)/2), Math.hypot(x1 - x0, z1 - z0)/2 + 1.5);
  const m = new T.Mesh(g, shireGrassMat(false)); m.receiveShadow = true; m.castShadow = false; m.name = 'DC3D:grass'; return m;
}
/* a land boulder (o3RockMake: a cube blown round, ridged and cut, over the bare-rock picture o3RockTex), tinted */
const DC_SC_ROCKM = {};
function dcScBoulder(r, seed, o){
  o = o || {}; dcSetup(); const T = THREE, col = o.color || '#9a948a', k = col + (o.moss ? 'm' : '');
  let m = DC_SC_ROCKM[k]; if (!m || m.userData.dcGone){ const rk = o3RockTex(); m = DC_SC_ROCKM[k] = new T.MeshStandardMaterial({ map:rk, bumpMap:rk, bumpScale:1.3, color:m3dCol(col), roughness:0.94 }); }
  const me = new T.Mesh(o3RockMake(r || 1, seed || 1, o.segs || 6), m); me.castShadow = me.receiveShadow = true; me.name = 'DC3D:boulder'; return me;
}
/* graves: fpdGraveyard over a plot staged for it - tombs (mausoleums, on its wall tiles) and headstones over their graves (its 'grave'
   tiles). L: { cols, rows, tombs:[[x,y]], graves:[[x,y]], face: the tombs' turn (0 = their doors toward +z) }. Tile (x, y) stands at
   (x + 0.5, 0, y + 0.5) in the group */
function dcScGraves(L){
  dcSetup(); const T = THREE, world = new T.Group(), c0 = COLS, r0 = ROWS, m0 = G.map, d0 = G.dungeonDeco, cols = L.cols|0, rows = L.rows|0;
  COLS = cols; ROWS = rows; G.map = []; G.dungeonDeco = [];
  for (let x=0;x<cols;x++){ G.map.push(new Array(rows).fill(T_FLOOR)); G.dungeonDeco.push(new Array(rows).fill('')); }
  for (const [x, y] of L.tombs || []) if (x > 0 && y > 0 && x < cols - 1 && y < rows - 1) G.map[x][y] = T_WALL;
  for (const [x, y] of L.graves || []) if (G.map[x] && G.map[x][y]===T_FLOOR) G.dungeonDeco[x][y] = 'grave';
  try{ fpdGraveyard(world, k=>dcScMat('graveyard', k)); }
  finally { COLS = c0; ROWS = r0; G.map = m0; G.dungeonDeco = d0; FPD.cryptRoof = null; }
  if (L.face!==undefined){ const at = new Set((L.tombs || []).map(([x, y])=>(x + 0.5) + ',' + (y + 0.5)));
    for (const c of world.children) if (c.isGroup && at.has(c.position.x + ',' + c.position.z)) c.rotation.y = L.face; }
  world.name = 'DC3D:graves'; return world;
}
/* the catacombs' dead, instanced as fpdBuild lays them (fpdCatacombProps): call the returned kit's skull/bones/shroud/candles to lay them,
   then build() -> Group */
function dcScBones(){
  dcSetup(); const T = THREE, props = { skull:[], bone:[], shroud:[], candle:[], flame:[], glow:[] }, Qn = new T.Quaternion(), Eu = new T.Euler();
  const prop = (list, px, py, pz, ry, sx, sy, sz, rx, rz)=>{ Eu.set(rx||0, ry, rz||0); Qn.setFromEuler(Eu); list.push(new T.Matrix4().compose(new T.Vector3(px,py,pz), Qn, new T.Vector3(sx,sy,sz))); };
  const K = {
    skull(px, py, pz, ry, seed){ prop(props.skull, px, py, pz, ry + (fpHash(seed,2,241)-0.5)*0.8, 0.056, 0.06, 0.068, (fpHash(seed,3,241)-0.5)*0.3, (fpHash(seed,4,241)-0.5)*0.3); return K; },
    bone(px, py, pz, ang, len){ prop(props.bone, px, py, pz, ang, len, 0.011, 0.011); return K; },
    shroud(px, py, pz, ang){ prop(props.shroud, px, py, pz, ang, 0.29, 0.085, 0.13); return K; },
    candles(px, pz, y0, seed){ const n = 2 + Math.floor(fpHash(seed, 1, 231)*3);
      for (let i=0;i<n;i++){ const a = fpHash(seed, i, 232)*6.28, d = 0.02 + fpHash(seed, i, 233)*0.07, h = 0.05 + fpHash(seed, i, 234)*0.09, cx = px + Math.cos(a)*d, cz = pz + Math.sin(a)*d;
        prop(props.candle, cx, y0+h/2, cz, 0, 0.012, h, 0.012); prop(props.flame, cx, y0+h+0.014, cz, 0, 0.006, 0.028, 0.006); }
      props.glow.push(new T.Vector3(px, y0+0.12, pz)); return K; },
    /* a heap against a wall, as a 'bones' floor tile has it: long bones and a skull or two */
    heap(px, pz, faceAng, seed){ for (let i=0;i<6;i++) K.bone(px+(fpHash(seed,i,261)-0.5)*0.3, 0.012+i*0.006, pz+(fpHash(seed,i,262)-0.5)*0.2, fpHash(seed,i,263)*6.28, 0.14+fpHash(seed,i,264)*0.1);
      K.skull(px+(fpHash(seed,9,265)-0.5)*0.2, 0.05, pz, faceAng, seed); if (fpHash(seed,10,266) < 0.5) K.skull(px+0.12, 0.05, pz-0.05, faceAng + 0.4, seed+1); return K; },
    build(){ const w = new T.Group(); fpdCatacombProps(props, k=>dcScMat('catacomb', k), w); w.name = 'DC3D:bones'; return w; }
  };
  return K;
}
/* free a backdrop's GPU resources: every geometry, material and texture in it that no figure's template uses (DC.reg), and the game's
   caches let go of the materials and pictures freed (FPD.mats, the props', the sconces', the trees'), so they are made afresh next time
   and nothing of a backdrop no longer shown stays in memory. Shared shapes the caches keep (DGK, V3_RB) are only freed on the card:
   they go up again when next used */
function dcScRelease(root){
  if (!root || !has3()) return; const G_ = new Set(), Mt = new Set(), X = new Set();
  root.traverse(o=>{ if (o.geometry && !DC.reg.g.has(o.geometry)) G_.add(o.geometry); if (o.customDepthMaterial) Mt.add(o.customDepthMaterial);
    for (const m of [].concat(o.material || [])) if (m && !DC.reg.m.has(m) && m!==M3D.shMat) Mt.add(m); });   /* (the blob shadow's material is the figures' own) */
  for (const m of Mt){ for (const k in m){ const v = m[k]; if (v && v.isTexture && !DC.reg.x.has(v)) X.add(v); } if (m.uniforms) for (const k in m.uniforms){ const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture && !DC.reg.x.has(v)) X.add(v); } }
  if (root.parent) root.parent.remove(root);
  for (const g of G_) try{ g.dispose(); }catch(e){} for (const x of X) try{ x.dispose(); }catch(e){} for (const m of Mt) try{ m.dispose(); m.userData.dcGone = 1; }catch(e){}
  const purge = (tb)=>{ if (tb) for (const k of Object.keys(tb)){ const v = tb[k]; if (v && ((v.isMaterial && Mt.has(v)) || (v.isTexture && X.has(v)))) delete tb[k]; } };
  purge(FPD.mats); purge(ISO.pm); purge(ISO.wmats); purge(SCONCE_MATS); purge(V3.tex); purge(DC_SC_ROCKM);
  if (SCONCE_MATS.tpl){ let gone = false; SCONCE_MATS.tpl.traverse(o=>{ if (o.material && Mt.has(o.material)) gone = true; }); if (gone) delete SCONCE_MATS.tpl; }
  if (O3_ROCKTEX && X.has(O3_ROCKTEX)) O3_ROCKTEX = null;
  for (const k of ['webTex', 'webTex2']) if (ISO[k] && X.has(ISO[k])) ISO[k] = null;
  if (typeof O3_CANVASTEX!=='undefined' && O3_CANVASTEX && X.has(O3_CANVASTEX)) O3_CANVASTEX = null;
  /* (the house's furnishings: their materials and the shapes cached with them go together) */
  if (FURN_M && Object.values(FURN_M).some(v=>[].concat(v).some(m=>Mt.has(m)))){ FURN_M = null; furnModel.c = null; }
}
/* (RS-906) a furnishing of the house (furnModel: the game's turned, rounded and merged pieces, one mesh to a material), as a copy that
   shares the game's cached shapes - free it with release() like the rest */
function dcScFurn(k){ dcSetup(); if (!FURN[k] || FURN[k].door) throw new Error('DC3D.scenery.furn: no furnishing ' + k); const g = furnModel(k).clone(); g.name = 'DC3D:furn:' + k; return g; }
/* the game's weapon bench (fpwInit) opens a WebGL context of its own to bake a reflection it only uses in its own view; the weapons'
   materials are made by then, so the context is given straight back */
function dcDropBench(){ try{ if (typeof FPW==='undefined' || !FPW.r) return; try{ if (FPW.scene && FPW.scene.environment){ FPW.scene.environment.dispose(); FPW.scene.environment = null; } }catch(e){}
  FPW.r.dispose(); try{ FPW.r.forceContextLoss(); }catch(e){} FPW.r = null; if (FPW.cv) FPW.cv.width = FPW.cv.height = 1; }catch(e){} }
function dcDispose(){
  for (const h of [...DC.handles]) try{ h.dispose(); }catch(e){}
  if (!has3()) return; dcDropBench();
  const G_ = new Set(), X = new Set(), Mt = new Set(), walk = t=>{ try{ t.traverse(o=>{ if (o.geometry) G_.add(o.geometry); if (o.isSkinnedMesh && o.skeleton) try{ o.skeleton.dispose(); }catch(e){} for (const m of [].concat(o.material || [])) if (m){ Mt.add(m); for (const k in m){ const v = m[k]; if (v && v.isTexture) X.add(v); } } }); }catch(e){} };
  for (const t of M3D.tpl.values()) walk(t); if (typeof SK3!=='undefined' && SK3.m && SK3.m.root) walk(SK3.m.root);
  if (M3D.sculpt) for (const g of M3D.sculpt.values()) if (g && g.dispose) G_.add(g);
  for (const k of ['pat', 'gm']) if (M3D[k]) for (const n in M3D[k]){ const v = M3D[k][n]; if (v && v.isMaterial) Mt.add(v); else if (v) for (const q in v) if (v[q] && v[q].isTexture) X.add(v[q]); }
  for (const k of ['tex', 'trimHem']) if (M3D[k] && M3D[k].isTexture) X.add(M3D[k]);
  if (M3D.atlas) for (const k of ['map', 'nrm']) if (M3D.atlas[k] && M3D.atlas[k].isTexture) X.add(M3D.atlas[k]);
  for (const tb of [typeof MOBK_FACE!=='undefined' && MOBK_FACE, typeof MOBK_STEX!=='undefined' && MOBK_STEX]) if (tb) for (const n in tb){ const F = tb[n], v = F && (F.isTexture ? F : F.map && F.map.value); if (v && v.isTexture) X.add(v); }   /* (the kits' faces and the serpents' skins: uniforms, not material maps) */
  if (typeof MOBK_SGEO!=='undefined') for (const n in MOBK_SGEO){ const g = MOBK_SGEO[n]; if (g && g.isBufferGeometry) G_.add(g); }
  if (M3D.shMat){ Mt.add(M3D.shMat); if (M3D.shMat.map) X.add(M3D.shMat.map); }
  for (const m of Mt){ for (const k in m){ const v = m[k]; if (v && v.isTexture) X.add(v); } }
  for (const g of G_) try{ g.dispose(); }catch(e){} for (const x of X) try{ x.dispose(); }catch(e){} for (const m of Mt) try{ m.dispose(); }catch(e){}
  DC.reg = dcRegNew(); for (const t of M3D.tpl.values()) delete t.userData.dcReg;
  DC.prCache.clear();
  if (DC.pr){ try{ DC.pr.r.dispose(); DC.pr.r.forceContextLoss(); }catch(e){} DC.pr = null; }
}

/* ---- the tables (no THREE) */
const DC_ABIL = { regen:1, multiattack2:1, multiattack3:1, multiattack5:1, drain:1, poison:1, incorporeal:1, nimbleEscape:1, breath:1, legendary:1, frightful:1, paralyze:1, spellcast:1, martialAdvantage:1, aggressive:1, rampage:1, packTactics:1, surpriseAttack:1, vulnFire:1, vulnBludgeon:1 };
const DC_BY_NAME = {};
function dcInfo(x){ const m = dcMon(x), kits = dcKitNames(m); let p = null; try{ p = dcPortrait0(m); }catch(e){}
  return { nm:m.nm, undead:m.undead, kit:kits[0] || null, kits, model:kits.length ? 'kit' : 'figure', sizeK:monSizeK(m), h:(p && p.h) || 1, lift:(p && p.lift) || 0, spirit:!!(p && p.spirit) }; }
const DC_SKINS = { dungeon:null, beast:BEAST_SKIN, swamp:SWAMP_SKIN, desert:DESERT_SKIN, tundra:TUNDRA_SKIN, sea:SEA_SKIN, human:HUMAN_SKIN, cultist:CULTIST_SKIN, construct:CONSTRUCT_SKIN, undead:UNDEAD_SKIN };
const DC_ROSTERS = {};
for (const key of Object.keys(DC_SKINS)){ const skin = DC_SKINS[key];
  if (skin && skin.length!==MONSTER_LEVELS.length) throw new Error('DC3D: the ' + key + ' roster is not ' + MONSTER_LEVELS.length + ' long');
  DC_ROSTERS[key] = MONSTER_LEVELS.map((base, i)=>{
    const e = Object.assign({}, base, skin ? skin[i] : null, { lvl:i + 1, cb:Math.round(cbOfTier(i + 1)) });
    e.abilitiesAll = (e.abilities || []).slice(); e.abilities = e.abilitiesAll.filter(a=>DC_ABIL[a]); e.rgb = e.rgb.slice(); e.undead = !!e.undead;
    e.roster = key; e.color = 'rgb(' + e.rgb.join(',') + ')'; DC_BY_NAME[e.nm.toLowerCase()] = e; Object.assign(e, dcInfo(e)); return e; });
}
const DC_EXTRA_NAMES = ['werewolf', 'kalphite worker', 'kalphite soldier', 'kalphite guardian', 'kalphite queen', 'dagannoth', 'dagannoth rex', 'dagannoth prime', 'dagannoth supreme',
  'giant mole', 'king black dragon', 'mimic', 'tomb scarab', 'tomb jackal', 'asp', 'ushabti', 'mummy priest', 'anubis warden', 'sacred crocodile', 'sphinx', 'royal mummy', 'tomb colossus',
  'imp', 'hellhound', 'lesser demon', 'vrock', 'succubus', 'greater demon', 'black demon', 'abyssal demon', 'balor', 'pirate cutthroat', 'pirate gunner', 'pirate captain',
  'fire giant', 'moss giant', 'cyclops', 'minotaur', 'gargoyle', 'giant bat', 'cave bear', 'lion', 'panther', 'hawk', 'vampire', 'apep', 'jester', 'prisoner', 'servant', 'maid'];
const DC_EXTRAS = [];
for (const n of DC_EXTRA_NAMES){ const ud = !MONSTER_PORTRAITS[n] && !!undeadPortraitFor(n, true), m = { nm:n, undead:ud }; let p = null; try{ p = dcPortrait0(m); }catch(e){}
  if (!p) continue; const e = Object.assign({ nm:n, undead:ud }, dcInfo(m)); if (!DC_BY_NAME[n]) DC_BY_NAME[n] = e; DC_EXTRAS.push(e); }
function dcUsedKits(){ const s = new Set(); for (const k in DC_ROSTERS) for (const e of DC_ROSTERS[k]) for (const n of e.kits) s.add(n); for (const e of DC_EXTRAS) for (const n of e.kits) s.add(n); return [...s].sort(); }
/* the figure-data files the rosters, the extras and the hero looks need (found by building every one of them: the
   gallery's "data files asked for" line lists what a session really fetched - keep this in step with it).
   The other races a hero look may name (Tiefling, Dragonborn, Gnome) and a few creatures outside the rosters (Orcus,
   the mind flayer) need the rest: build with --parts all. A figure whose data file is missing is still built, without
   the shapes that file held, and says so on the console. null = every file. */
const DC_USED_PARTS = ['DWF_PARTS', 'HALF_PARTS', 'HELF_PARTS', 'HFL_PARTS', 'HMN_PARTS', 'HORC_PARTS', 'KBD_PARTS', 'WELF_PARTS'];
const DC_KITS = {}; { const u = new Set(dcUsedKits()); for (const n in MOBK_LIST) DC_KITS[n] = { hash:MOBK_LIST[n], file:n + '.js', used:u.has(n) }; }

const DC3D = {
  VERSION:'@@GAME_VERSION@@', THREE_VERSION:'@@THREE_VERSION@@',
  ROSTER_KEYS:Object.keys(DC_ROSTERS), ROSTERS:DC_ROSTERS, EXTRAS:DC_EXTRAS, NAMES:Object.keys(MONSTER_PORTRAITS).concat(Object.keys(UNDEAD_PORTRAITS).filter(k=>!MONSTER_PORTRAITS[k])),
  KITS:DC_KITS, PARTS:DC_PARTS_LIST, CLASSES:DC_CLASSES,
  kitFor(x){ return dcKitNames(dcMon(x))[0] || null; }, kitsFor(x){ return dcKitNames(dcMon(x)); }, info:dcInfo, usedKits:dcUsedKits,
  usedParts(){ return DC_USED_PARTS ? DC_USED_PARTS.slice() : Object.keys(DC_PARTS_LIST); },
  supported:dcSupported,
  setModelBase(u){ u = String(u || 'models/'); DC_BASE = u.endsWith('/') ? u : u + '/'; },
  config(o){ if (o) for (const k in DC_CFG) if (o[k]!==undefined) DC_CFG[k] = o[k]; return Object.assign({}, DC_CFG); },
  renderer:dcRenderer, lights:dcLights, ground:dcGround, blob:dcBlob,
  creature:dcCreature, hero:dcHero, portrait:dcPortrait,
  preload(list){ if (!has3() || typeof document==='undefined') return Promise.resolve({}); const s = new Set(); for (const x of [].concat(list || [])){ if (typeof x==='string' && MOBK_LIST[x]!==undefined) s.add(x); else for (const n of dcKitNames(dcMon(x))) s.add(n); } return mobkReady([...s]); },
  async warm(list, o){ if (!dcSupported() || !dcSetup()) return; for (const x of [].concat(list || [])){ const h = x && x.hero ? dcHero(x.hero, Object.assign({ standIn:false }, o)) : dcCreature(x, Object.assign({ standIn:false }, o)); if (h){ await h.ready; h.dispose(); } } },
  projectile(kind, col){ dcSetup(); return ammoModel(kind || 'arrow', col); }, aim(g, dir){ ammoAim(g, dir); },
  bursts:dcBursts,
  scenery:{ THEMES:Object.keys(FP_THEME_SPECS), PROPS:DC_SC_PROPS.slice(), material:dcScMat, prop:dcScProp, sconce:dcScSconce, flame(s){ dcSetup(); const g = new THREE.Group(); dgkFlame(g, s || 1, 0, 0, 0); return g; },
    trees:dcScTrees, grass:dcScGrass, boulder:dcScBoulder, rockGeo(s){ dcSetup(); return dgkRockGeo(s|0); }, lumpy(d, a, s, sm){ dcSetup(); return fpdLumpy(d, a, s, sm); }, horizon(kind, seed){ dcSetup(); return fpdHorizonTex(kind, seed || 7); },
    graves:dcScGraves, bones:dcScBones, arch(w, h){ dcSetup(); return fpdArch(w, h); }, tick(t){ dcScUniforms().uGT.value = t; }, release:dcScRelease,
    FURN:Object.keys(FURN).filter(k=>!FURN[k].door), furn:dcScFurn, column(L, s){ dcSetup(); return dgkColumnGeo(L, s|0); }, rbox(w, h, d, r){ dcSetup(); return v3RBoxGeo(w, h, d, r); },
    crystal(){ dcSetup(); return o3CrystalGeo(); }, hallMats(){ dcSetup(); return fpdHallMats(); } },
  stats(){ return { templates:M3D.tpl.size, sculpts:M3D.sculpt ? M3D.sculpt.size : 0, kitsLoaded:Object.keys(MOBK_RIGS), kitState:Object.assign({}, MOBK_ST), partsLoaded:Object.keys(DC_PARTS_ST).filter(k=>DC_PARTS_ST[k]==='ok'), partsState:Object.assign({}, DC_PARTS_ST), handles:DC.handles.size, buildMs:Object.assign({}, DC.buildMs) }; },
  dispose:dcDispose,
};
root.mobkLoaded = dcLoaded;
root.DC3D = DC3D; if (typeof module==='object' && module && module.exports) module.exports = DC3D;
})(typeof globalThis!=='undefined' ? globalThis : this);
