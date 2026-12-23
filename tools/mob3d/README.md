# tools/mob3d: monsters by image-to-3D

Each monster is painted by FLUX in an A-pose, made solid by Pixal3D and rigged as **one skinned mesh** on the game's humanoid rig
(`skfKit`, the way Orcus, the mind flayer and the tiefling townsfolk are). The goblin (RS-956) was the first; the kobold, orc, hobgoblin,
bugbear, gnoll, ogre and troll (RS-957) followed.

| File | What it does |
|---|---|
| `mobs.json` | One entry per creature: the FLUX description, the kit name, rig options, joint overrides |
| `mob.py` | The driver: `gen`, `pick`, `to3d`, `rig`, `pack` |
| `rig.py` | Blender: finds the joints from the mesh, weights, swings the arms down, exports `out/<name>.json` and check renders |
| `fliprig.py`, `flipdump.py` | RS-979: the rigger for a flippered swimmer (`body: flipper`), in plain Python (numpy, scipy, trimesh); Blender only reads the mesh out and thins it (`flipdump.py`). See Flippers |
| `pack.py` | Writes each kit to `models/<kit>.js` (repo root, beside the html) and its hash into `MOBK_LIST` in `depthcrawl.html` (only the kits named; nothing else in the html changes) |
| `img/` | The chosen FLUX pictures |
| `glb/` | The Pixal3D meshes (7 MB each, gitignored) |
| `out/` | `<name>.json` (the rigged kit), `<name>_sheet.jpg` (check renders), `<name>_log.txt` (gitignored except the json) |
| `ref/` | The older one-off scripts this was generalised from (rigk.py, a949/a950.py, orig.py, zp.py, probes) |

## Adding the next creature

1. Add an entry to `mobs.json` (copy the goblin's). `desc` is only the creature; `mob.py` wraps it in the A-pose recipe
   (full body, arms 30 degrees out, legs apart, empty open hands, front view, realistic render, plain white background, no weapon).
2. Start ComfyUI (it holds ~10 GB of VRAM):
   ```
   cd ~/Tools/ComfyUI_windows_portable && ./python_embeded/python.exe -s ComfyUI/main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --disable-auto-launch
   ```
3. Pictures, look at them, keep the one with clean separate arms and legs and both hands visible:
   ```
   python tools/mob3d/mob.py gen <name> --n 4
   python tools/mob3d/mob.py pick <name> ~/Tools/comfy-gen/out/mob_<name>_<seed>.png
   ```
4. The mesh (~60 s), then **stop ComfyUI** (check `nvidia-smi` is back near 1 GB):
   ```
   python tools/mob3d/mob.py to3d <name>
   ```
5. Rig it (~10 s) and look at `out/<name>_sheet.jpg`: joints on the model (front, side), weights (front, back), skin class (red),
   the posed body (front, side, weights). If a joint is off, set it in `over` in mobs.json and rig again.
   ```
   python tools/mob3d/mob.py rig <name>
   ```
6. Pack it into the game (writes `models/<name>.js` and adds it to `MOBK_LIST` in the html: commit both) and point its portrait at it (`MONSTER_PORTRAITS` in depthcrawl.html):
   ```
   python tools/mob3d/mob.py pack <name>
   ```
   ```
   'goblin': HUM({mobk:'goblin', outfit:'none', leafDress:1, legWear:'skin', openHand:1, head:'goblin', weapon:'scimitar', shield:{...}}, 0.72),
   ```
   `outfit:'none', leafDress:1, legWear:'skin'` keep the generic body pieces off. The kit keeps the picture's own colours; `mobSkin` (optional)
   repaints the skin class keeping its shading, `mobTint` lays a colour over all of it (the golden goblin). `skin` is ignored by the kit. Leave out armour, helms and capes: they are fitted to the generic body, not this one.
7. Check it close up and in motion: `ZGOB=<portrait name> node tools/tests/run.js --headed --pos=-1608,228 zgob` writes
   `tools/tests/shots/zgob_*.jpg` (rest, two walk phases, wind-up, strike; five angles; a face close-up for the goblin) and prints the
   most stretched triangles per pose with their rest place and bones. Fix the weights until walks show `bad:0`.

## Where the kits live (RS-959)

The kits are not in the html. Each one is a side file, `models/<kit>.js` in the repo root, one ASCII line that hands the kit to the game:
`mobkLoaded('<kit>', '<packed base64>', {rig});`. The html keeps only `MOBK_LIST` (each kit's name and a hash of its file) and the loader,
both written by `pack.py`. The game adds a `<script src="models/<kit>.js">` tag the first time it wants a kit (a script tag, not fetch, so it
works opened straight from disk, `file://`, as the tests do; over http the hash goes on as `?v=` so a host's cache can't serve an old kit).
So the page stays under its host's 32 MiB limit however many kits come, and **the `models/` folder must travel with the html**: the itch zip
(`tools/build-itch.sh` copies it in) and the playable web copy (published with the folder beside `index.html`).

- `mobKit(name)` stays synchronous: if the kit is here it is built and returned; if not, its load starts (once) and it returns null, so the
  figure is built as before the remake from the same portrait - the plain body in the creature's skin colour, its old head, weapon and shield
  (`outfit:'none'`, so no clothes). That stand-in waits in `MOBK_WAIT`; when the kit arrives every waiting copy is rebuilt in place, in its own
  holder (`mobkSwap`/`mobkRebuild`), and templates made without the kit are let go (a template's key ends `|mk:<kit>+` or `-`, `mobkKey`).
- Areas ask for their creatures' kits as they are made (`mobkWantMons`): `loadLevel` (every dungeon floor), every monster on its first turn
  (`tickMonsters`), the land's roamers as they come into the 3D window (`o3SyncBeasts` waits a frame or two for a kit rather than build a
  stand-in), and the floor's make-ahead passes skip a creature whose kit is still on its way. The bestiary's figure is made again when its kit comes.
- A kit that can't be had (no file, a broken one, 15 s) keeps its stand-in with one `console.warn`; nothing throws.
- Tests and probes: `await page.evaluate(()=>mobkReady(Object.keys(MOBK_LIST)))` before building kit figures (`mobkReady(names)` resolves
  `{ name:'ok'|'fail' }`). `MOBK_PARTS`/`MOBK_RIGS` hold the kits that have loaded. `t_rs959` tests the loading; `ZSIDE_DIR=<unpacked itch zip> node tools/tests/run.js --headed zsideitch` checks a built zip from disk and over http.
- `pack.py --list` makes `MOBK_LIST` anew from what is in `models/`; `--drop=<kit>` deletes the file.

## What is automatic

`rig.py` cuts the mesh into horizontal sections (closed loops of the surface, from the triangles) and reads the body from them:

- **legs**: the loop either side of the middle just above the feet, followed up slice by slice until the two join (the crotch);
  hips 0.03 H above it, ankles 0.045 H above the ground, knees half-way, each on its own leg's centre line; toes the furthest-forward point of the foot;
- **arms**: the outermost loop each side at mid height, followed up until it joins the trunk (the armpit) and down to its end (the tips);
  the shoulder over the armpit, 55% of the way to the top of the shoulder, on the line of the upper arm; the wrist the narrowest section
  0.68-0.84 of the way down the arm, the elbow 0.56 of the way to the wrist;
- **neck**: the narrowest section of the trunk between the shoulders and the widest part of the head; crown the top; waist 0.36 of the way from pelvis to neck;
- both sides averaged and mirrored (the game mirrors the right side);
- **weights**: Blender bone heat; cloth below the hips far from the legs goes with the hips, a hem part-way (`hem`); hands stay hands;
  smoothed over the surface but never across arm-to-trunk, leg-to-leg or tail-to-leg edges, and triangles bridging those are cut; crumbs dropped;
  heat that bled across touching parts is stripped (arm weights off the hips and legs, leg and hip weights off the arms, the hips off the feet);
  if bone heat fails (its solver gives up on furry or self-touching meshes, `Bone Heat Weighting: failed`: the bugbear), a clean voxel copy
  of the body (`voxel` x H, only its biggest piece) is weighed instead and each vertex takes the weights of its nearest points on it;
- **tail** (`"tail": true` in the rig options; the kobold): a ray straight back from the pelvis finds where the tail leaves the body;
  geodesic distances (Dijkstra over the edges) from there; the tip is the furthest vertex clear of the legs, arms and trunk (`tailClear`, 0.1 H)
  below the waist; the path back, pulled into the tail's middle, is its centre line. A chain of bones along it takes the tail in bone heat,
  all counted as the game's one tail bone (16, `x.L`); `rig.tail` (its root, from the pelvis) is where the game hangs its swaying `rig.tfxTail`.
  The sheet's joint view shows the centre line;
- **skin class** (for recolouring): the forearms' chromaticity, cleaned by neighbour majority, dark creases filled (eyes and teeth kept);
- **arms swung down** to hang `armDeg` out from the body with these same weights (the game's poses swing them from hanging);
- **colour from the picture** (`project`): Pixal3D's own vertex paint comes out brown (its texture decoder loses greens; the glb has
  plain byte vertex colours, no texture - not a colour-space problem), so the FLUX picture is projected onto the front of the mesh:
  fitted by the foreground silhouette's box, then scale, aspect and shift by overlap (IoU, ~0.83 for the goblin), then a coarse
  optical flow per 64 px block (Pixal3D's brightness against the picture's), then the head moved and scaled so the yellow eyes land on
  the picture's. Front-facing, unhidden vertices take the picture's colour; the rest are filled from their coloured neighbours across
  the surface, blending toward their colour group's mean the further round the back they lie; Pixal3D's own fine brightness is kept
  as detail (wrinkles). `out/<name>_proj.png` shows the fit (green coloured from the picture, red filled). `"project": false` in the
  rig options turns it off. Refinements (RS-957): a vertex sampled within `edgeErode` (3) px of the picture's background is filled instead (no
  white rims on thin tails and fingers); the filled back is averaged with its mirror image (`symBack`, on: the picture's light falls from one
  side, so a fill spread round from the front left one half of the back darker); with no eyes to match, the head is moved and scaled so
  Pixal3D's light and dark best line up with the picture's (`headFit`, `headReach` px); `faceMin`/`faceRamp` (.15/.35) set how squarely a
  vertex must face the picture to take its colour - lower for a head bent down (the troll: 0/.2);
- **right hand closed** (`curl`, default 2.6 rad, knuckles at `knuckle` 0.42 of the hand): the fingers turned toward the palm in a
  spiral; the fist's middle goes into the rig as `grip`, and the game puts the weapon there. `"curl": 0` leaves it open.

In the game (hooks written by `pack.py`): a kit figure's weapon sits at `rig.grip`, its shield is strapped nearer the wrist and its
left hand folds at the wrist behind a raised shield (`r.mobk` in `m3dPoseHumanoid`).

Overrides in `mobs.json` `over`: any of `sh el wr tip hip knee ank toe` (right side, mirrored) or `neck crown pelvis waist`,
as a height (number), `[x, y, z]`, or `{ "x": ... }`, in the imported model's units (z up, -y front).

## The kits (RS-957)

| Kit | Portraits | Options | Packed |
|---|---|---|---|
| goblin | goblin, its four ranks, golden goblin (`mobTint`) | | 0.28 MB |
| kobold | kobold, kobold miner, kobold chieftain | 20k faces, `tail`, `headOwn` | 0.19 MB |
| orc | orc and its six ranks | | 0.29 MB |
| hobgoblin | hobgoblin | | 0.28 MB |
| bugbear | bugbear (mace `weaponScale` 1.6) | `headOwn` | 0.28 MB |
| gnoll | gnoll | | 0.28 MB |
| ogre | ogre | | 0.29 MB |
| troll | troll (own colours), cave, forest, swamp, frost/ice, giant sea troll (`mobSkin` from `TROLL`) | `curl: 0` (open claws), `faceMin`/`faceRamp` | 0.27 MB |

### Batch 3 (RS-958)

| Kit | Portraits | Options | Packed |
|---|---|---|---|
| hillgiant | hill giant, moss giant (`mobTint` deep green-grey) | `headOwn` 0.6 | 0.28 MB |
| firegiant | fire giant | | 0.29 MB |
| frostgiant | frost giant, jarl (greataxe), warlord (greatsword), ice giant | `bgFlood` (the pale face and white beard were taken for background), `headOwn` 0.5 | 0.29 MB |
| stonegiant | stone giant, sand giant (`mobSkin`) | | 0.28 MB |
| yeti | yeti, yeti alpha (`mobSkin` white, bare-handed; sized to stand with the ogre, `monSizeK` 1.3) | every joint in `over` (the fur fuses the limbs), `clothDist` 0.3, `hem` 0, `curl` 0, `headFit` off, `headOwn` 1, `smooth` 14 | 0.29 MB |
| lizardfolk | lizardfolk, shaman, chieftain | `tail`, `cxTrunk`, arm and neck `over`, `project: false` (Pixal3D's own paint) | 0.27 MB |
| duergar | duergar scout, warrior, warlord, deep dwarf king | | 0.29 MB |
| zombie | every zombie through `m3dFromUndead` (the bog zombie, drowned and rot king by `mobTint`, their skin's hue at the kit's mean brightness, `mobTintAt`) | `curl` 0 | 0.27 MB |
| mummy | every mummy through `m3dFromUndead` (crook as a staff; the lord in dark resin, the royal mummy and pharaoh gold-ochre, `MUM_TINT`) | | 0.28 MB |

Sizes: `HGI_S`..`MUM_S` beside `KOB_S`; `GKIT(kit, skin, extra)` is a giant's portrait. A skeleton kit was made and rigged but not
used: the skeletons and liches are the sculpted SK3 model (`sk3Wanted`), which looks better than a skinned scan of thin bones.
New rig options: `clothDist` (default 0.075 H: how far cloth below the hips may lie from the legs and still go with the hips; fur wants 0.3),
`cxTrunk` (the body's middle from the upper half only, when a tail skews the box), `ankleH` (default 0.08 H, where the leg search starts).
`pack.py --drop=<kit>` takes a kit out of the html again. `bgFlood`: the background only where the bright joins the picture's border
(for a pale creature on white); `occTol` (H): a vertex hidden only by something this near in front still takes the picture; `headSpread`:
`headOwn`'s contrast multiplied. A `mobTint` is the colour the kit's mean vertex colour takes, and the kits' means are dark (the mummy about
#533a22, the zombie #16110e): pick tints at that brightness (`tools/tests/t_zmean958.js` prints them), or the figure comes out pale.

Their sizes (`KOB_S`, `ORC_S`, ... before `MONSTER_PORTRAITS`) put each head where the old model's stood. `tools/tests/t_zmob.js` is the
`headOwn` (0 to 1) paints the head in Pixal3D's own colours, matched to the picture's mean and spread: use it when the picture's face lands off the mesh's (a head bent forward, a long snout).
A mesh eye pair counts only when level; otherwise `headFit` runs. The colour filled round the back is capped at the picture's 97th-percentile brightness.
`ZLINE='goblin,kobold,orc,bugbear,ogre,troll'` on the probe also writes `shots/zmob_lineup.jpg`, the portraits side by side at game size.

probe for any of them: `ZMOB='kobold,orc warrior' node tools/tests/run.js --headed --pos=-1608,228 zmob` writes `shots/zmob_<kit>.jpg`
(five views x rest / walk / wind-up / strike), `zmob_<kit>_head.jpg` and `zmob_<kit>_compare.jpg` (the picture beside renders on white).

### Batch 4 (RS-960): people

Photoreal people (`desc` starts "photorealistic, a real human person, ..."; every kit `headOwn` 1, `groups` 8, `backMirror` 1 unless noted).
Each portrait is `HUM(HKIT(kit, {...}), <SIZE>*<its old scale>)`: `HKIT` sets `mobk`, an open hand and no clothes of its own; the portrait keeps
its weapon, shield, aura and old height. No `mobSkin`: a family's colours are `mobDye`.

| Kit | Portraits (dye) | Options | Packed |
|---|---|---|---|
| bandit | bandit, thug, dune bandit (sand scarf), mercenary (dark) | | 0.28 MB |
| pirate | sailor (blue sash and scarf), pirate cutthroat, pirate gunner (black) | | 0.28 MB |
| piratecaptain | pirate captain | `backMirror` 0 (open coat), hip/knee `over` | 0.27 MB |
| soldier | castle guard (blue), man-at-arms, guard captain, veteran soldier, royal guard, castle warden, battle cleric (the tabard) | | 0.28 MB |
| knight | knight (red), knight-sergeant, knight-captain, pretender knight, royal champion, high commander (surcoat; the champion's and commander's steel gilded by a grey dye) | neck, shoulder, elbow `over` | 0.28 MB |
| duelist | duelist, champion duelist | | 0.27 MB |
| warlord | warlord, warlord commander | `armR` 0.07, hip/knee `over` | 0.28 MB |
| king | king, the usurper king (purple), castellan usurper | `backMirror` 0 (open robe), hip/knee `over` | 0.27 MB |
| servant | castle servant, cook, page, steward (the tunic) | | 0.28 MB |
| maid | castle maid | `headOwn` 0, `backMirror` 0, `bgFlood` with `bgEdge` 0.02 (white cap and apron) | 0.27 MB |
| prisoner | castle prisoner | hip/knee `over` | 0.27 MB |
| jester | jester | | 0.27 MB |
| cultist | fanatic, cult acolyte, tide cultist, cult zealot, deep cultist, fanged initiate, mind-touched zealot, cult inquisitor (the black robe dyed; the inquisitor stays black) | hip/knee `over` | 0.27 MB |
| cultpriest | cult priest, cult high priest, star-touched prophet, high prophet of the abyss (the purple robe) | hip/knee `over` | 0.28 MB |

Sizes: `BAN_S`..`CPR_S` beside `KOB_S` put each kit's head at 0.61 at scale 1 (the maid's at her old 0.587). Probes: `t_zhead960`
(every head height), `t_zvar960` (`shots/zmob_variants960.jpg`, all 47 portraits labelled), `t_zhue960` (a kit's cloth by hue, to aim a dye).
New rig options: `backMirror` (0 to 1): a point the picture can't see takes the colour of the front point opposite it through the body's
middle (`backReach`, default 0.05 H): a white shirt or a blue tabard is white or blue at the back too; leave it off for open coats, whose dark
front gap would be mirrored. `bgEdge` (with `bgFlood`): the background flood also stops at an edge in the picture's brightness, so a white cap
or apron against white stays cloth (0.02 works). `armR` (H): below the elbows, a point further than this from the forearm and hand bones
loses its arm weights (a coat's skirt beside the hand swung up with it).
`mobDye` `{h, w, s, to}` or a list: the cloth of hue `h` give or take `w` degrees, at least `s` saturated, dyed so its mean is `to`, each point
keeping its shading; `grey:1` takes the greys instead (darker than `vmax` if given), `g` under 1 softens the shading (a black robe's
creases come out blotchy dyed), `skipB` lists bones never dyed (the face and bare forearms `[2, 7, 8, 13, 14]`: the rig's skin class misses
much of a human face, and red and brown dyes reach skin; boots `[4, 5, 10, 11]`), `all:1` dyes the skin class too (a knight's skin class is
his steel). `warm` (a saturation): a grey dye keeps warm points (skin, lips, a hooded face's shadows) undyed.

Faces (RS-960 review). The kits' faces go through four steps, on by default:
- **Denser head** (`headDense` 3.5, `faceDense` 12, `facesDense` FACES x 1.1, `bodyMin` 0.6): the decimation runs per region in edit mode,
  the face's front (above the neck joint, facing forward, within 0.055 H of the middle) keeping 12x the body's density and the rest of the
  head 3.5x, the body no lower than 60% of its share. A face goes from a few hundred triangles to 4-7k; the kit stays near 0.28 MB.
- **No flow on the head** (`headNoFlow`): the 64 px block flow that aligns the clothes is faded out above the neck (it smeared eyes).
- **faceFit** (`faceFit`, `faceReach` 0.12): the face's own fit at the scale of an eye, the picture's band-passed brightness against the
  mesh's hollows (`cav`), scaled per axis and shifted; used when it beats the identity by 0.04.
- **face_colour** (`face`: true, 'picture' or 'own'; `faceT` 0.2, `faceTol` 2.2, `faceSpread`, `faceClose` 0.08, `faceDetail` off): the
  face's skin zone found in the picture (its skin colours closed over the eyes and mouth), the head fit's correlation choosing between the
  picture (at or above `faceT`: the head takes the projection, not `headOwn`) and Pixal3D's paint (chroma damped), then the zone's colours
  moved to the picture's skin mean and spread. `faceFlow` (block flow over the face) and `faceDump` (an npz for alignment probes) are off.
- **Face texture** (`faceTex`, on): vertex colours can't hold eyes and a mouth, so a kit with a bare face carries a crop of its picture
  round the face (`out/<kit>_facetex.png`; pack.py writes it as a 256 px JPEG under 25 KB of base64 into the kit's rig, `face`) and each
  vertex's place on it and weight (`fu`, `fw`; packed as u16 and u8 planes after the colours, header `fx`). The zone is face_colour's skin
  zone grown by `faceGrow` (1.2) over the brows and beard, inside the figure, facing the picture's camera by the facing smoothed over
  `texFaceRings` (5) rings (`texFace` [.3, .6]: the head's sides fade out, its own hollows don't), fading over `texRings` (3) rings.
  The vertex colours under and round it are baked from the picture (blurred), so the fade shows no seam. `noseFit` lines the picture's
  face axis (where its skin mirrors best) up with the mesh's nose tip. `faceFill` (16 passes) fills the hollows under the texture and
  flattens bumps by `faceFlat` (.35), keeping the nose; `faceRelax` (8) relaxes folds in all three axes. In the game (`mobkFace`,
  `mobkFaceSh`, `mobkFaceMat`): one material and one draw - m3dRimify adds the face to any material whose `userData.face` names a kit,
  so every copy keeps it; the shader mixes the crop (sRGB, mipmapped, anisotropy 8) over the vertex colour by the weight and drops the
  skin's tiled pattern and bumps there (their box-projected coordinates jump where a face turns down and drew grey bars under the eyes).
  The crop decodes once per kit; until then, or if it can't, the face is its vertex colours. Kits without `face` load and draw as before.
  Probes: `t_zfacedbg` (the face taken apart: normal, weight 1, texture off, the weight; `ZKIT`), `t_zgame960` (the people round you
  on a dungeon floor, `shots/zmob_game960.jpg`, and the frame time; `ZN` figures). `faces.py` also writes `zmob_faces960_q.jpg`
  (three-quarter left, front, three-quarter right, from t_zmob's `zmob_<kit>_faceq.jpg`).
`mob.py`'s recipe now asks for a calm, closed-mouth, straight-on, evenly lit face (a grin or squint is sculpted into the mesh).
`tools/mob3d/faces.py <kits>` makes `tests/shots/zmob_faces960.jpg`: each reference face crop beside the kit's `zmob_<kit>_face.jpg`
(t_zmob's front close-up on white), with the skin colour difference.

### Batch 5 (RS-961): monsters, wings

Photoreal dark-fantasy monsters. Each portrait is `HUM(MKIT(kit, {...}), <SIZE>*<its old scale>)`: `MKIT` is `HKIT` without the human
head and skin, the portrait keeping its weapon, aura, `lift` and old height; kin by `mobTint`, `mobSkin` or `mobDye`.

| Kit | Portraits (kin) | Options | Packed |
|---|---|---|---|
| stonegolem | animated statue, mine golem (brown tint), the buried titan (darker tint) | `clothDist` 0.3, `hem` 0, `face` off, `curl` 2.2, `backMirror` 1 | 0.29 MB |
| irongolem | iron golem | as stonegolem, `armDeg` 16 | 0.29 MB |
| icegolem | ice golem, ice golem elder, the frozen titan (tints) | as stonegolem | 0.28 MB |
| sandgolem | sand golem, the sandstorm titan (tint) | as stonegolem, `headOwn` 1 | 0.29 MB |
| ushabti | ushabti, tomb colossus (sandstone tint) | `headOwn` 1, `groups` 8, `backMirror` 1, `bgFlood` + `bgEdge` 0.02 (white kilt); face texture | 0.32 MB |
| sahuagin | sahuagin raider, deep one hybrid, deep one elder, merrow, merfolk raider (`mobSkin`) | `headOwn` 0.5, `face` off | 0.27 MB |
| hag | sea hag (`mobSkin` sea-green), bog hag | `headOwn` 1, `skinH`/`skinS` (grey-green skin), `faceDense` 40, `faceTol` 3; face texture | 0.27 MB |
| dryad | dryad, ancient dryad queen | `headOwn` 1, `skinH`/`skinS`, neck/shoulder/elbow `over` (the hair hid them); face texture | 0.30 MB |
| mephit | dust mephit, ice mephit (icy tint) | `wings`, `tail`, `armZ`, `face` off, `headOwn` 1 | 0.26 MB |
| imp | imp, treasure imp (gold tint); the warlock's imp familiar | `wings`, `tail`, `armZ`, `face` off, `headOwn` 1 | 0.26 MB |
| succubus | succubus; the familiar | `wings`, `tail`, `armZ`, `wingFold` [1.4, 1, .9, .4], `face` off, `headOwn` 1 | 0.27 MB |
| balor | balor (`monSizeK` 2.1 as before); the familiar | `wings`, `armZ`, `face` off, `headOwn` 1 | 0.27 MB |
| vrock | vrock; the familiar | `wings`, `armZ`, neck/shoulder `over` (the ruff hid them), `face` off, `headOwn` 1 | 0.23 MB |
| anubis | anubis warden | `face` off | 0.28 MB |

The castellan's blade and the king's champion wear the batch-4 knight kit (`mobDye` red, the champion's steel gilded; `skipB` the hands).
Left on the old model: the aberrant thrall (a tentacle head), the vine horror (no body to rig) and the umber hulk (FLUX would not draw its
mandibles). Sizes: `STG_S`..`ANU_S` beside `MKIT`; the golems and the ushabti match the old figure's top (their heads sit low or under a
nemes), the rest its head. Probes: `t_zhead961` (head and top, kit and old), `t_zvar961` (`shots/zmob_variants961.jpg`), `t_zmean961`
(a kit's mean colour, for tints), `t_zfold961` (a winged kit folded by other `wingFold` settings, `ZF`), `t_zgame961`.

Wings (`wings`: true). `wing_mask` finds the sheet spread behind the back: seeds far out to the sides above mid height (`wingSeed` 0.36 H),
a plane `y = a + b|x| + cz` fitted to them, the points within its tolerance (`wingTol` 0.02 H or 3 robust deviations) joined to the seeds.
The joints are found on the body's triangles alone (`body_tris`, also for headDense's quick copy); arm loops on the wing sheet are skipped,
and `armZ` ([.35, .6] for wings) keeps the arm's seed below the wings' inner edge. `wing_bones`: the root on the back (`wingRootX` 0.5 of
the way from the spine to the shoulder, `wingRootZ` 0.04 H over it, just inside the back), the tip the furthest wing point, the wrist the
top of the leading edge between 30% and 70% out; mirrored. Bone heat weighs bones `wa`/`wb` a side (17 to 20); then the mask grows over
what heat gives a wing away from the root (the leading edge bends out of the plane), loses what heat gives the head, an arm or a leg (hair,
horns), and never reaches the middle of the back (between the roots, or below them inside the shoulders: hair, a ruff); a wing point keeps
only its wing's bones (the chest within `wingRootR` 0.04 H of the root); off the mask, a wing's share fades over `wingReach` 0.08 H from the
wing, and is dropped on an arm, the head, a leg or in front of the back. Triangles between a wing and an arm or the hips are cut. Exported
as `rig.wing` {r: the root from the pelvis, e: the wrist from the root, f: the fold}. In the game (pack.py's once-hook): `skfKit`'s
`extra.more` hangs two groups a side from the chest (`rig.mkWings`), the generic HUM wings and tail are skipped when the kit has its own,
and `m3dPoseMkWings` folds them at rest - the inner bone swept back by f[0] and lowered by f[1], the outer swept by f[2] and lowered by
f[3] (default [.8, -.15, .8, .9]: a half fold, the wrists up and out behind the shoulders where they show from the front, the tips down and apart; per kit in `wingFold`: balor and vrock the default, succubus [.9, .4, .5, 1.8]; a walker sways them a little) - spreading them through the wind-up and strike, and a flyer
(`lift`) keeps them spread and beating. Monster faces (imp, mephit, vrock, balor, succubus) keep Pixal3D's own paint (`face` off,
`headOwn` 1): the face texture streaked them, and on the vrock it lost the bald head.

Other new rig options: `skinH`/`skinS` ([lo, hi] hue and saturation): a skin that isn't a human hue (the hag's grey-green, the dryad's
green) for face_colour. `armFar` (H) / `armMid` (of the shoulder's distance from the middle): points further from the arms, or nearer the
middle, lose their arm weights, before and after smoothing (tried on the dryad's hair; the fix there was the joints, so both are off).
`crumbs` (default 80): pieces of fewer triangles are dropped; small pieces are now logged with their place and bones.

### Four-legged beasts (RS-962): `qrig.py`, `m3dBeastKit`

A mobs.json entry with `"body": "beast"` is a beast: `gen` uses the beast prompt (a photoreal animal, white background, four separate
legs, the tail clear of them, mouth shut) and `--view s` (asks for a side view; the pictures come out three-quarter front with the
head in line, and those mesh cleanly; `q` turned heads to the camera and bent the bodies), the output `mob_<name>_<view>`. `rig` runs
`qrig.py` instead of rig.py (it loads rig.py's helpers). `python viewsheet.py glb/x.glb out.jpg` renders a mesh from six sides in Blender
(front, right, back, left, top, below) to check it before rigging; the rig sheet's ten views show it again with the joints and weights.

The rig (24 bones, in this order, the game's hosts in brackets): body (body), chest (chest), neck (neck), head (head), then for FL, FR,
HL, HR the upper leg (up), the lower leg (knee), the cannon or metatarsus (ank) and the paw (paw), then four tail bones (the tail chain).
qrig: the body's long axis by PCA over the ground, the head at -y; the legs from the points (`find_legs_v`: the paws' four blobs on the
ground by k-means, each traced up in thin slabs until it meets the belly between it and the leg on its side; `legLoops` 1 uses cut
loops instead, which the wolf needs); the joints per leg (`leg_joints`: the hock is the rearmost centre in the lower leg; `shFwd`,
`shUp`, `stifleFwd`, `hipBack`, `hipUp`); the spine, neck and head at the neck's thinnest slab; the tail by geodesic distance from a ray
behind the hips (`tailMax`, `tailMin`, `tailClear` in H; the bear's stub needs `tailMax` .14 or it takes the shaggy rump); bone heat with
the voxel fallback, then a strip of weights that bled (a leg's away from that leg, a tail's on a thigh, `legR`, `tailR`); smoothing
never across two legs or a leg and the tail; triangles bridging two legs cut (and a leg and the tail with `cutTail` 1 - the panther's
tail tip lies on its hock). Paint: the picture where it sees, the mirror across the middle, else Pixal3D's own paint matched to the
picture (`paint` "own": Pixal3D's alone - the boar, whose picture painted its head over its shoulder). The joints can be moved with
`over` like the people's (`FL.sh`, `HL.wr`, `mid`, `head`, ...).

In the game a BST portrait with `mobk` is built by `m3dBeastKit` (hooked at the top of `m3dBeast`): the old figure (`m3dWolf`/`m3dQuad`,
the same portrait without its kit) is built for its gait, bite, pounce and its height; a group rig with the old field names (body,
chest, neck, head, jaw, legs with hip/up/knee/ank/paw, tailJ) is laid out on the kit's joints with rest turns of zero, the hide sized to
the old figure's height, its bones hung from that rig, and the old animation drives it (the forelegs reach a little less in the pounce;
a cat's or bear's one tail swing spreads down the chain). The death chain (`m3dChainMakeQuad`) throws it as before; `mobkBeastDead`
keeps the legs, chest, neck and tail to a share of the chain's swing and sets the hide on the floor by its own lowest points.
`mobFur` recolours the coat (the fur class, each point keeping its light and dark; nose, eyes and pads kept); `crown` sets a crown on
the kit's head (the rat king). Until the kit has loaded the old figure is the stand-in (`mobkNote`/`mobkSwap` as for the people).
Probes: `t_zbst` (ZBST names, ZVAR=1 every wired portrait old beside new, ZLINE=1 the lineup), `t_zbstgame` (the open land); test `rs962`.

After the first review (still RS-962):

- **Pictures in strict profile** (`gen --view p`, mobs.json `view: "p"`): a three-quarter picture left the head turned in the mesh.
- **The head set straight by its own symmetry** (`level_head`): the plane that mirrors the head's points onto themselves best
  (searched over yaw and roll; a mane, jowls or ears don't fool it), turned to the body's middle plane, the neck half as far; the
  pitch is left as the picture has it (a boar's snout stays down). A plane less than 15% better than none is no turn. The muzzle's
  tip is taken from a band along that plane (no tusk tip), and the rig stores `skull`, `nose` and `eyes`.
- **Paint by projection** (`paint: "proj"`, the default): the picture where it sees the beast, its mirror image through the body's
  middle for the far side (`mirrorR`), the rest (top of the back, belly, inside the legs) filled along the surface from the nearest
  coloured points; Pixal3D's own paint only as a little light and dark. Then `colour_fix` brings each region (head, neck, back,
  flank, belly, each leg, tail, by leading bone and facing) to the picture's own mean and spread over that region; the log prints
  the per-region picture/kit means before (the old mix route), after projection and final, and the purple/green shares. The rig
  keeps the picture's means by group (`cref`) and hue shares (`chue`) for `t_rs962`.
- **Cut holes capped** (`cap_holes`, `capCuts`): a loop of open edges a tail-from-hock cut leaves is fanned shut, unless the loop
  runs round both a leg and the tail; the hide is drawn double-sided as well.
- **Two legs on one point**: such a point keeps only its main leg, the rest goes to the chest or body.
- **Dead**: `mobkBeastDead` blends the chain's pose, from 0.25 to 0.8 s of the fall, into the kit's own (`mobkBeastRest`): on its side
  (the side the fall leans it), legs out, the top legs drooping, head and tail toward the ground, facing as it fell; the chain keeps
  stepping until the blend is whole, then the hide is set on the floor by its lowest points.
- **Eyes**: `o.mobEyes` (the hellhound, the rats) hangs small lit beads at the rig's `eyes` in `o.eyes` colour.
- Probes: `t_zbst` with ZDEAD=1 (every kit killed with three seeds, `zbst_dead962.jpg`); its compare sets the kit, seen from the
  picture's side, into the box the beast fills in the picture, and prints the rendered colour by region in flat white light;
  `t_zcomp962` (the beast companions join, hit and show).

### Batch 7 (RS-964): the rest of the beasts, wings, and a dragon held back

- **Kits**: `jackal` (jackal; tomb jackal by `mobFur`; `tailMax .55` - the tail search ran down to the ground beside the far hind leg
  and `cutTail` cut that leg in pieces, a paw left lying on the floor), `manticore` (a lion with bat wings; `smooth 16`, `legR .075`),
  `elk` (giant elk; no tail of its own; `smooth 64`, `legR .075`) and `displacer` (displacer beast; alpha by `mobFur`). Left on the old
  figure: the owlbear (two pictures; the kit read as a plain bear, the owl face lost to the mesh), the giant mole (two prompt rounds,
  both rat-like), the `mpFrog` family (the crocodile mesh came out short-tailed and high on its legs), the wyvern (its mesh grew front
  legs), the hyena pack (below) and the dragons (below).
- **Hyena** (`b_hyena`, not in `models/`): a pale tan coat with small crisp spots. Pixal3D's own paint came out olive with blotches;
  projection gets the coat's colour (each region within 11/255 of the picture) but the spots smear: vertex colours at 30-38k faces are
  about as far apart as a spot is wide. `evenEdge` (in `rig.py`, any kit: decimate to `evenPre` x faces, then split every edge longer
  than `evenEdge` x the height, longest first, back up to the faces; colours from the full mesh's nearest point) halved the gaps and the
  spots show, but still as smudges. Needs a texture, not vertex colours.
- **Dragons** (`d_drake`, not in `models/`, no portrait wired): the kit was squat and upright beside the long-necked old dragon, its
  wings looked the same folded and spread, and its skin took the beast shader's fur strokes. The code stays for a dragon job (below:
  `m3dBeastKit(o, 'dragon')`, `mobBelly`); a dragon needs a long-bodied picture and a neck chain.
- **Wings in `qrig.py`** (`wings: true`): four more bones, `wa`/`wb` left and right (24-27), hung from the chest. The wing sheet is found by
  thickness (`thickness`, a ray inward from each point): points out from the spine (`wingSeed` x H) above `wingLow` and thinner than
  `wingThick` grow the mask, kept out of the legs', spine's and tail's search. Each wing's root sits `wingRootW` x H out from the spine
  (`wingRootZ` down), its tip is the farthest point, its wrist the highest between; `wingMirror: 'L'|'R'` takes the sound wing's wrist
  mirrored when the far wing is Pixal3D's guess. `wing_fix`: a wing's points keep only that wing's bones, blended in over `wingBlend` x H
  of the surface from where the sheet meets the body (the chest's share fading); off the wings no wing weight. `cxLegs`: the midline from
  the paws (on by default with wings). `wingFold` goes into the rig: the rest fold `[root down, root back, outer down, outer back]`
  (negative folds inward over the back). The rig also keeps `Hb`, the height without the wings, which sizes the kit.
- **Game** (`mobkBeastWings`): modelled raised, folded by `wingFold` at rest, a little sway on the walk, as modelled in the wind-up and
  strike and beating in flight (`e.lift`); dead they fold a quarter past the rest.
- **Other `qrig.py` options**: `tents` (the displacer's back tentacles: points above the back, clear of the head, ride the body and
  chest only; `tentZ`, `tentHead`), `headCap` (ears and antler roots above and before the neck joint start on the head; the elk),
  `neckLeg` (default on: a point under the neck or head and a foreleg keeps the larger), `tailScan` (try other heights and sides for
  the tail's root ray), `tailTop` (no tail above the hips: a wing's trailing edge), the tail search kept off tentacles.
- **The dragon kit** (`m3dBeastKit(o, 'dragon')`, for a dragon rig without the chain; since RS-965 `m3dDragon` calls `m3dDragonKit`, which hands a non-chain rig to it - no portrait uses it): the beast rig (28 bones with the wings) laid
  over the old DRK figure, which is built for its anim and size: the kit's groups also carry DRK's names (`necks[0]` with one link, the
  head and a jaw; each leg's `foot` - a foreleg's on its wrist, a hind leg's on its paw - and `r0` as plain `{x, y, z}` (an instance
  copies its rig field by field, and a THREE.Euler loses its getters); the tail's `r0`), so DRK's walk, breath rear, bite and the breath
  origin (`isoDrawBreath` reads `necks[].head`) all drive it. No `rig.dragon`: it dies as a beast does (`m3dChainMakeQuad`,
  `mobkBeastDead`), on its side, wings folded. Sized so its body top meets the old body's (meshes only, wings off: an ancient's aura is a
  sprite as tall as it); the meta height stays the old figure's. `o.aura` adds the old glow. Recoloured per portrait by `o.mobFur` (the
  scale colour, keeping 6% of the red's own hue) and `o.mobBelly` (`mobkBeastGeo`: points paler and greyer than the coat take the belly
  colour, by how much).
- **`mob.py`**: `body: dragon` takes the `DRAGON` prompt recipe (wings raised clear, tail clear, jaws closed) and rigs by `qrig.py`.
- **Dragon frame**: the raised wings fooled the PCA frame (head direction -101 degrees); `yaw: -62` turns it back, `noLevel` keeps the
  head as modelled (the symmetry levelling rolled it 37 degrees).
- Probes: `t_zb7` (from `t_zbst`; also dragons and swarm members; `ZKITS` limits ZVAR/ZDEAD to some kits), `t_zb7game` (a dragon,
  manticore, elk and displacer by you on the open land), `t_zdrk` (a dragon kit's size against the old figure).

### Dragons (RS-965): `qrig.py` chain mode, `m3dDragonKit`

- **`d_dragon`** (kit `dragon`, `models/dragon.js`): FLUX picture `img/dragon.png` (seed 132995976420 of three batches, 24 pictures;
  ten meshed and checked from six sides; picked for both wings full and clear of the body, the longest tail and four separate legs),
  1536x1024 (`w`, `h` in mobs.json), the `dragon2` recipe (`recipe` in mobs.json: a long low body in strict profile, the neck forward
  and up, both wings raised half open). Pixal3D shortened every neck: `neckStretch` 1.6 lengthens it after rigging.
- **The rig** (`chain: true`): 39 bones - the 24 of a beast with eight tail bones (`tailBones`, 20-27), three bones a wing (root to
  elbow, elbow to wrist, wrist to tip: `wa`/`wb`/`wc` L and R, 28-33), a neck of five links (`neck` and `neck1`..`neck4`, 34-37,
  `neckBones`) and a `jaw` (38). Non-chain kits keep their old bone numbers.
  - `find_neck_chain`: rings of equal surface distance from the nose (wings left out) give the neck's middle line; the skull is the
    widest ring within `skullMax` (.32 H) of the nose, the head joint the narrowest within `nape` (.18 H) after it (`headJ` overrides);
    the line stops where the rings swell `neckStop` x (2.4; the dragon 3.2) or at the root, resampled to the links.
  - `find_jaw`: in the head's middle band (`jawBand` .06 H), from `jawBack` (.3) of the head to its tip, the mouth is the widest inner
    gap (or `jawFrac` .42 of the depth); hinge and chin. `jaw_fix`: points before the hinge and under the mouth line go to the jaw,
    softened over `jawSoft` (.025 H).
  - `wing_bones_q` adds an elbow on the leading edge (`elbowA`/`elbowB`, .35-.6 of root to wrist); `wingMirror` mirrors every joint.
  - `level_head` turns the neck chain by each link's place on it (the root a little, the top nearly all) and the jaw with the head.
  - `neck_stretch` (`neckStretch`): every link `f` times as long, points moved by their bones' share of how far their joints moved,
    along each link by where they lie on it, so the neck keeps its sections and the chest stays put.
  - `drake_class` (on the turned points): 1 scales, 2 the pale belly (`bellySat` .42, `bellyL` .42; not head, wing or paw), 3 the
    membranes, 0 kept: pale horns above the head joint and horns of horn's own hue (`hornHue` [15, 75], within `hornR` .3 H of it,
    led by the head or the neck's top), pale teeth on the jaw, dark eyes and nostrils, claws.
  - `turn_frame`'s `axisZhi` (with `axisZ`): the PCA frame from a band of heights only (raised wings swung the head 141 degrees off).
  - `wingBlend` .4 for the dragon: its sheet meets the body down the whole flank; a narrow blend tore at any wing turn. (`wingRoot`, a
    share of the blend to the wing's root bone, was tried and is worse; it stays an option, default 0.)
- **The game side** (`m3dDragonKit(o)`, called from `m3dDragon` for `o.mobk`; the inert `m3dBeastKit(o, 'dragon')` stays for a non-chain
  rig): the old drake is built from the same portrait for its anim, height and foot (the meta is the old one's, so the hit box and the
  scale on the map are unchanged); the kit is sized to the old figure's length nose to tail x `DRK_KIT.len` (1.01; `o.kitLen`). Its
  groups wear DRK's names - `necks[0]` with the five links (`restE` from `DRK_KIT.neck`, set after the bind so the hide follows), the
  head, the jaw on its hinge, legs with `foot`/`r0`, `tailJ` - so DRK's sway, breath rear, bite and tail wave drive it. `N.mouth` is
  the nose, read by `isoDrawBreath`. The wings are `rig.dkW` (no `rig.wings`, so DRK's flap leaves them): `mobkDragonWings` turns each
  bone to lie along a direction in the chest's frame (`DRK_KIT.wd.fold` / `.spread`, the right wing's, mirrored; `mobkDragonAim`, kept as
  plain number arrays - an instance copies its rig and THREE objects lose their methods), folded at rest, spread on the wind-up, strike,
  breath and in flight (`e.lift`), beating then. Material: `'scales'` (normal 0.85, roughness .42, UVs `m3dUV` x `DRK_KIT.uv` 14),
  double sided, its inside drawn near black (`userData.dkBack`, a once-hook in `m3dRimify`: no pale painted inside at an open jaw).
  `mobkDragonGeo` recolours by class: `o.scale` on the scales, `o.belly` on the plates, the membranes the scale darker (`o.memb`),
  class 0 kept. Lit eye beads at the rig's eyes in `o.eyes`; `o.breath` a glow at the nose; `o.aura`.
- **Death**: as a beast (`m3dChainMakeQuad`, `mobkBeastDead`) on its side: `mobkBeastRest` gives a dragon the neck laid forward along
  the ground and the tail out behind, both bent by pitch (on its side the ground is the body's own up-and-down plane); the wings stay
  folded, turned in over its back (`DRK_KIT.deadIn`, the upper one further) and pressed flat (`deadSq`). `DRK_KIT.belly` 1 lies it on
  its belly with the legs splayed instead (tried: the legs held it up and the wings stood; off).
- **Wired**: the eleven four-legged drakes (`DRG({mobk:'dragon', ...})`: ancient, black, blue, white dragons and wyrmlings, the greater
  forest wyrm). Left on the old figure: the wyvern and forest wyrm (two legs, wing-arms), the King Black Dragon (three heads), the great
  wyrm, dragon turtle and plesiosaurus (other shapes), and the lair's set piece (`o3DragonLair` builds `mpDragon` without `mobk` and
  poses `R.wings`/`R.necks` itself).
- Probes: `t_zdr` (ZDR a portrait; ZDO sections main, head, compare, wings, var, dead; ZDEAD; ZDD JSON overrides of `DRK_KIT`), `t_zdrwf`
  (stretch and span for trial wing directions, ZWD), `t_zdrgame` (a black dragon by you on the open land; an ancient dragon breathing
  fire in a dungeon room), `t_zdrsz` (every DRG portrait's old size).
- **RS-966**: the dragon's death is now authored, not the beast's side-lying chain: on its belly, the neck stretched along the ground,
  the head flat, the tail curved, both wings flat out, the legs folded under (`DRK_KIT.dead`, `wd.dead` in `mobkDragonWings`, the
  `mobkBeastRest` dragon branch); the same every seed. `qrig.py`'s `wingArm` (`wing_arm_grow`) grows the wing-arm bone's region so the
  arm doesn't stand off as a fin (the dragon re-rigged with `wingArm` 0.02). The lair's set piece is now the kit, posed by
  `DRK_KIT.lairRear`, and swapped in late if the kit wasn't loaded when the lair was built. Probes `t_zdd` (the dead pose), `t_zdrlair` A dying kit settles onto the floor by a strided sample of its skin plus its 48 lowest points, found by a full scan every 20th frame (`userData.lowIx`): the stride missed claw and wing tips under the floor.

### Serpents (RS-966): `srig.py`, `m3dSerpentKit`

- **Recipe**: `body: serpent` in `mobs.json` (`SERPENT` prompt in `mob.py`: stretched out flat in a gentle S, no coils; the `top` view,
  from high above, gives the best meshes - curled or looped pictures make meshes the rig can't straighten). `mob.py rig` runs `srig.py`.
- **srig.py**: finds the two ends by geodesic distance (the head the thicker), a centre line by rings between them, and *straightens*
  the mesh: every vertex to (across, up, along) from the nearest centre-line segment within a window of its own ring (a global nearest
  makes spikes where the body passes near itself). Normalised so the neck (the narrowest section behind the head's widest) is at z 1.
  40 chain bones at even z, the last the head; a jaw bone hinged `mouthLen` head half-widths behind the nose at `mouthY`; the mouth
  is *cut* (`mouthCut`: triangles below the mouth line get their own copies of shared vertices, which take the jaw) so it opens on a
  gap, not a stretched curtain. Colour by projection from the picture (`paint_proj`, `colour_stats`, `colour_fix`), the belly from the
  picture's pale lower flank (`belly`); class 2 belly, 1 scales. A body texture (2048x256) is baked by ray casts, unrolled by (z,
  angle round the body): picture where seen, the mirror row, then vertex colour; belly plates every `plates` (L/150). Options: faces,
  nBones, rings, lineSmooth, window, headEnd, neckS, mouthLen, mouthY, mouthCut, mirrorL, belly, plates, texture, texW/texH.
- **Pack**: `pack.py` adds the texture as a JPEG in the rig (`stex`, under `STEX_KB` 190 KB).
- **In game**: `m3dSerpentKit(o)` (called first in `m3dSerpent` for `o.mobk`) builds the old figure for its rig (`spine`, `crawl`), then
  a holder per bone placed every frame by `m3dOnSpine` at its share of the old line (smoothed by `mobkSerpSmooth`), lowered by `rig.off`
  so the belly lies where the old flattened belly lay: the old coil, crawl trail, rear and strike drive it unchanged. Length: the
  old spine's arc (`kitLen`); thickness `SRP_KIT.fat` x the old radius (`kitFat`). A hood (`o.frill`) widens and flattens the neck bones
  (`SRP_KIT.hood*`). Jaw from the old jaw value x `SRP_KIT.jaw`; the old tongue moved to the head. Material `'scales'`, double sided,
  the texture by a shader hook (`mobkSerpSh`: by bind position, so it never swims; the inside drawn dark red); `o.kitTint` multiplies it.
- **Death**: `mobkSerpDead` (from `m3dChainPoseSerpent`): a loose S along the body's last heading, rolled belly up along the middle,
  laid by the sections' own heights, jaw slack, tongue out. The same every seed.
- **Wired**: giant constrictor snake (python), poison wyrm (cobra, hooded), apep (horned, from the top-view picture; `drop_islands`
  removes a horn the mesher left floating). On the old figure: the asp (every picture curled into a loop the rig can't straighten; the
  cobra tinted lost its gold bands), the giant eel (one mesh two-headed, the other a tail out of its head), worms, leech, remorhaz
  (other body plans), sharks and fish (not a spine chain).
- Probe: `t_zsp` (ZSP a portrait; ZSO sections main, head, compare, var, dead): five views per pose, stretch, belly heights, jaw; `t_zspgame` (the snakes by you in a dungeon room).

### Batch 10 (RS-967): treants, birds, the owlbear and the mole; `brig.py`, `arig.py`

- **Treant** (`models/treant.js`, `mobs.json` `treant`): a two-legged kit by `rig.py` (armDeg 10, hem 0, smooth 6, clothDist 0.3, face
  false, headOwn 1, backMirror 1, curl 0), worn through `m3dTreantKit(o)` (called first in `m3dTreant` for `o.mobk`): `m3dHumanoid` with
  the kit, `outfit:'none'`, `head:'golem'`, posed by `m3dPoseHumanoid`, its height the crown's top (as the old treant's), so it stands as
  tall as the old figure. The elder treant and the verdant horror wear it dyed (`o.hum.mobDye`, bark and leaves by hue).
- **Birds**: `body: bird` (`BIRD` prompt in `mob.py`: gliding with both wings spread flat; views `bf`, `bfa` (from above and ahead),
  `bt` (from the top), `bq`). `mob.py rig` runs `brig.py` (see its header): ten bones on the old bird's joints (body, neck, head, tail,
  two legs, two shoulders, two hands), the body axis from the middle band's spread across the span (`spanAxis`, `bodyAxis`, `midBand`),
  legs by place (`legs`, `legX`). The picture rides on as a feather texture (`texPx` 1024, `texKB` 200 in `pack.py` for a bird).
  In game: `m3dBirdKit(o)` (first in `m3dBird`) lays the hide on the old figure's rig; the old beat (scaled by `MOBK_BIRD.beat`), dive
  and strike drive it; `mobkBirdDead` (from `m3dRagdollStep`) eases the dead bird flat on its belly, wings spread and drooped, legs
  tucked, settled by the skin's lowest points. Wired: the hawk (`br_hawk`, wingIn .5, wingOut 1.7, wristBlend .08). The giant owl
  (`br_owl`: the mesh came pitched with V-raised wings and tore in every pose) and the giant vulture (`br_vulture`: the head hangs limp
  below the body in flight) stay on the old figure.
- **Owlbear** (`b_owlbear`, the beast kit by `qrig.py`, paint `own`, smooth 16, legR .075, `denseHead` 8): an owl's face on a bear's
  body. At an even 30k faces Pixal3D's own paint kept the disc and beak but the eye was a dull dot, so:
  - `denseHead` (rig.py, for beasts): the head keeps `denseHead` x the body's density (the body at least `bodyMin` .6 x faces) inside
    the sphere the last rig found it in - qrig.py writes `out/<name>_head.json` every run, so rig twice the first time.
  - `o.kitEye` (game, `mobkEyeSpots` in `m3dBeastKit`): a glossy eye (iris, black pupil, dark rim, a highlight; a canvas texture) on
    each of the kit's own painted eyes - found by colour on the head bone: `disc` the pale facial disc each side, the eye the iris-hued
    points inside it; the side with the bigger disc is trusted, the other side looked for in its height band (Pixal3D's far side is a
    guess) and else mirrored. Options: iris, iris2, disc, light, grey, ratio, near, eyeNear, dyB, xK, rMin, rMax, grow, tiltK, glow.
  - Tried and dropped: `headProj` (the head painted from the picture by projection: muddy, it lost the disc and beak) and `faceTex`
    (qrig.py's picture crop as a face texture on beasts, `mobkFaceMat(mats, R, 'fur')`: the picture didn't register on this head - the
    eye landed in the neck feathers). Both stay as options; the game takes a beast's face texture when its kit has one (`fu`/`fw`).
    Whether it would rescue the lion's pale face or the wolf's dark face depends on the same registration: on a side-on picture where
    Pixal3D's head matches the picture's it might; check the `_facetex.png` crop against the head shot before trusting it.
- **Giant mole** (`b_mole`, `qrig.py`, `noLevel` 1: the snout pointing down is the mole's own, levelling it twisted the head; tailMax
  .1): built `kitH` 0.3 and shown at the old figure's length by `o.kitLow` (in `m3dBeastKit`: the meta height stays the old one), as a
  mole is long and low and the old figure was a tall bear-like one.
- **Spiders**: `body: spider` (`SPIDER` prompt, view `hs`), `arig.py` (26 bones: body, abdomen, three a leg; a thickness map for the
  body, legs as the pieces beyond a ring round it, split by tip angle, knee and ankle by surface distance). Not wired: pictures 054 and
  055 had nine and ten legs; 058 has eight, but the thickness map finds only the abdomen (the arched hairy legs are as thick as the
  cephalothorax) and the pedipalps come out as two more legs. Still to do: find the cephalothorax where the legs meet, drop the
  pedipalps, then an `m3dSpiderKit` with its own gait and death. `tools/tests/shots/zb10_arachnid.jpg` has the old figure beside the mesh.
- Probes: `t_zb10` (ZK kits, ZP portraits, ZS sections main, head, compare, var, dead, wings, ZV for var; stretch by bone; waits for
  face textures), `t_zb10game` (the kits by you on the open land in daylight), `t_zb10mole` (the mole beside you and an owlbear from the
  game camera: at rest, walking, the camera turned, and the old figure in the same place; its spine pitch, size, ring and shadow).
- Dead kits are drawn unculled (`m3dKitLift`): three keeps a skinned mesh's bounds where it stood, and a body thrown a step away
  vanished at the screen's edge (the treant's empty death frame).

### Batch 11 (RS-968): crocodiles, frogs and toads; `frig.py`, `groundFit`, `mouthCut`

- **Recipes**: `mob.py` takes `recipe` in a `mobs.json` entry (`croc`, `frog`, `hydra`, `wyvern`, `octo`: the prompt's frame for that
  body), and two more views: `pl` (an exact side view, for a long straight profile) and `down` (from straight above, for an octopus).
- **Crocodile** (`b_croc`, `models/croc.js`, qrig.py chain mode: `neckBones` 2, `tailBones` 8, 36k faces; `over` places the neck links
  `NK0`..`NK2`, `hinge` and `chin`, as the found neck ran up into the skull):
  - `groundFit` (qrig.py `ground_tilt`): a picture from a little above leaves the mesh tilted (the crocodile 13.8 degrees), so its paws
    came out at four heights and the legs were found on one side. The plane under the lowest point of each cell of a `groundGrid` x
    `groundGrid` grid is fitted, cells more than `groundTol` x H above it dropped and fitted again, and the mesh turned level first.
  - `mouthCut` (qrig.py `mouth_cut`, chain mode): a picture's jaws are shut, so opening them stretched a curtain of skin between the
    lips. A head triangle in front of `jawBack` (+ `cutBack`) and under the mouth's line is the jaw's; the points the two sides share
    are copied, the copy all the jaw's, so the jaw opens on a gap (the hide's inside drawn dark by `dkBack`).
  - In game `m3dCrocKit(o)` (first in `m3dFrog` for `o.mobk && o.croc`): the old figure's length (`CRK_KIT.len`), the tail laid straight
    out behind by its joints' rest turns (the mesh's tail curls to one side; `o.kitTailStraight`), its own crawl (`m3dStride`), jaw
    (`CRK_KIT.jaw`: wide on the wind-up, snapped shut on the bite), tail wave; dead it goes the dragon way (`m3dDeathKind` 'dragon',
    `mobkBeastDead` with `r.mkDead = CRK_KIT.dead`: belly down, legs splayed). The sacred crocodile's gold collar and gems and the
    ammit's mane are sized from the hide's own neck points (`rig.collar`); the ammit is recoloured by `o.kitScale`/`o.kitBelly`.
- **Frog and toad** (`b_frog`, `b_toad`, `body: frog`, `models/frog.js`, `models/toad.js`): `mob.py rig` runs `frig.py` (see its
  header): seven bones on the old frog's joints (body, jaw, sac, hip.L/R, arm.L/R), weights by place (`hindX/Z/Y`, `armX/Z0/Z1/Y`,
  `jawDepth`, `sacY`, `blend`), the mouth's line from `over.mouth` with the same lip cut, its shared points laid on the line
  (`lipSnap`, else the cut is a saw of little teeth), split only along the lips (`lipBand`); `autoYaw` straightens a body turned by a
  three-quarter picture; `own` keeps the mesh's own paint, brought to the picture's colours region by region (`colour_fix`).
  `dbgplot.py <name>` draws `out/<name>_dbg.npz` (side, top, front by leading bone, and in the hide's colours).
  In game `m3dFrogKit(o)` (first in `m3dFrog` for `o.mobk` without `o.croc`): sized to the old length, the old hop, gape, croak (the sac
  bone swells) and tongue (the old tube, shot from the kit's mouth) drive it; `mobkFrogDead` slumps it on one flank, chin down, limbs
  eased out a little (bigger limb turns tore the hide at the one-bone joints), settled on the floor by its skin.
- **Hydra** (`d_hydra`): tried, not rigged. Both seed sets gave one head on a short thick neck (`hydra_p830395615437`, a horned
  crocodile on upright legs); five copies of that neck on the old figure's five chains would be a knot of heads at the shoulders, not
  the old figure's tall serpent necks. The plan if a picture gives a long neck: one body, and N copies of the neck-and-head part (the
  triangles led by neck1..head and jaw) each a SkinnedMesh on its own neck bones and the shared body bones, driven by the DRK anim.
- **Wyvern** (`d_wyvern`, recipe `wyvern`): meshed, not rigged. `wyvern_p357212208089` is a good mesh (two legs, wings raised,
  a long tail), but wiring it needs qrig.py's dragon mode taught two legs with wing-arms and a two-legged branch in `m3dDragonKit`
  over DRK's wyvern form; the old sculpted wyvern stays. The other holdouts (forest wyrm, King Black Dragon, great wyrm, dragon
  turtle, plesiosaurus) were not tried.
- **Giant octopus** (`o_octopus`, recipe `octo`, view `down`): not wired. From above FLUX draws six or seven arms, and Pixal3D
  makes a flat slab with four of them fused into two closed loops (`octopus_d893159624913`), so there are no eight free arms to
  lay on the old figure's tubes. A side or three-quarter picture of an octopus standing on its arms might work.
- Probes: `t_zb11` (as `t_zb10`, kits `croc,frog,toad,hydra,wyvern,octopus`; `ZOLD=1` renders the old figures; the head section adds
  two open-mouthed views), `t_zb11game` (the kits by you on the open land, and the camera turned a quarter).

### Batch 12 (RS-969): the shark, three upright holdouts; `fishrig.py`; the wyvern held back

- **Shark** (`f_shark`, `body: fish`): `fishrig.py` (Blender, built like `frig.py` on qrig's helpers) lays a hide on `nBones` (7)
  spine bones `sp0..sp6` from the snout (`head` .92 of the length from the tail) to the tail stock (`stock` .14), hat weights blended
  by `blend`, all behind `tailFin` on the last bone, and a `jaw` cut along `over.mouth` ([[nose z, y], [corner z, y]], fractions of
  length and height; `headX`, `jawDepth`, `lipBand`, `lipSnap` as `mouthCut`). `autoYaw` and `level` (pitch from section medians)
  straighten the mesh. Colour: `own` keeps Pixal3D's paint, `ownLevel` fits one `a*x+b` from its region means to the side projection's
  (the same for every channel, so the countershading stays); `sideProj` projects the picture's figure box (`boxCut`, `bgCut` .95 keeps a
  white belly) along x with an occlusion ray, the rest filled along the surface; `colourFix` off by default with `sideProj`. `mob.py rig`
  runs it for `body: fish`. In game `m3dFishKit(o)` (first in `m3dFish` for `o.mobk` without `o.quip`): sized to the old shark's
  length, a travelling wave down the chain over the old bob and lunge (`FSK_KIT.wave`, `lag`), the jaw gaping on the wind-up and bite;
  `mobkFishDead` rolls it onto a seeded flank with a slight curve and a slack jaw, settled by its skin. Reef, hunter and giant shark
  (the last two dyed by `mobFur`/`mobBelly`). The sea fight's Giant Shark is its own model (`seaSharkBuild`) and is not this kit.
  The quipper swarm is a school of piranha-like fish (`m3dSwarm` of `quip` fish), not sharks: left old.
- **Uprights** (`umberhulk`, `thrall`, `vinehorror`) on `rig.py`. New options: `crotchH` (the crotch at this fraction of the
  height when the leg trace finds it too low - the vine horror's vines bridge its legs; the hips then fit the trace's top points),
  `dropLoose` (loose pieces further than this fraction of the height from the body deleted - a hook floated over the thrall's head),
  `bodyOwn` (the whole hide in Pixal3D's own paint, matched to the picture's median and spread where the picture sees it - a glossy
  picture's highlights spread round the hulk's back as grey). Sizes `UMB_S`, `THR_S`, `VNH_S` (each so the kit stands as tall as the
  old figure did at the portrait's own size). The vine horror runs with `headOwn` 0: its own paint put a red crown on the head.
- **Wyvern** (`d_wyvern`): rigged, not wired. qrig.py's chain mode takes `legs: 2` (`biped`, with `legTop`, `legMeet`, `legJoin`,
  `cxLegs`, `stubDown`, `wingRootNear`/`W`/`Z` for the wing-arms); pack.py's `m3dDragonKit` has a two-legged branch (`rig.biped`: the
  tail held level on the rear, `DRK_KIT.wdW` fold/spread/dead wing aims, `mobkWyvernDead` from `DRK_KIT.deadW`, `kitOwn` to keep the
  mesh's paint). Held back: the folded wings stand up as tattered rags (folded span 1.09 against 1.84 spread), from above they make an
  uneven pinwheel, the open jaw shows shards, the corpse tangles its wings, and it came out 17% shorter and 11% taller than the old
  figure. The same kit recoloured for the forest wyrm went blotchy. The code is inert without a two-legged rig; `pack.py d_wyvern`
  packs it again for a second try. King Black Dragon (three heads) and great wyrm (the long `wyrm` form with a mane) not tried.
- **Hydra** (`s_hneck`, `hneck_160416539155`): a single long neck and head meshed for the plan in batch 11, not rigged.
- Probes: `t_zb12` (sections `main,head,compare,var,dead,wings`; `ZK` kits, `ZP` portraits; a fish's head shots on `sp0`),
  `t_zb12game` (the kits by you on the open land, and turned a quarter).

### Batch 13

- **Demons** on `rig.py`: `demon` (the lesser demon; the abyssal demon is the same kit with `mobTint` violet) and `greaterdemon`
  (bat wings `wingFold`, the black demon by a near-black `mobTint` - a tint is in the game's raw colours, ColorManagement is off, so it
  is the hue at the kit's mean brightness, about 0.04 to 0.08). The tail prompt asks for it raised off the ground and out to one side:
  tails lying on the floor across the feet gave two-ended loops and legs bridged to the tail. New uses: `cxTrunk` (the middle from the
  upper body when the tail widens the box), `tailZ` (the ray for the tail's root raised when it leaves the back above the pelvis),
  `crotchH` 0.40 for the greater demon, `bodyOwn` 1 (the picture's pale highlights came out as white blotches on the chest).
  Separate `claws`/`feet:'claw'` options dropped for these kits: they drew floating claw meshes by the hands, and dead they were the
  lowest point, so the corpse floated. Sizes `DEM_S`, `GDM_S`, `VAM_S`, `DAG_S`.
- **Vampyre** (`vampyre`, a dark-coated pale man) on the people's rig; the vampire spawn wears it too (`m3dFromUndead`'s
  `udPaintVampire` branch with `mobk:'vampyre'`, sized by `VAM_S`). **Dagannoth** (`dagannoth`): a spined toad-like sea brute.
- **Hydra**: the body `b_hydrabody` (qrig.py chain mode with the new `headless` option: the head, jaw and neck links past
  `headlessKeep` are cut off where more than `headlessW` of a point's weight is theirs, the hole capped, what's left on the neck's root
  bone) and the neck `s_hneck` (srig.py with the new `rigidHead`/`rigidBand`: the head and horns from that fraction of the length on
  carried whole along the straightened line, blended over the band - the horns had sheared into shards). pack.py's `m3dHydraKit` lays
  the body out as the dragon kit's and puts five copies of the neck hide on chains copied from the old figure's necks (five links, head,
  jaw), rooted round the stump; `mobkHydraNeckGeo` folds the neck's 40 spine bones onto the seven, thickens it toward the shoulders
  (`HYD_KIT.base`: the picture's neck runs into a thin tail) and binds it straight. `HYD_KIT` holds the size (`len`), the fan
  (`spread`, `fan`, `lean`), the thickness (`fat`) and the dead pose (`mobkHydraDead`). The portrait carries `kitNeck:{mobk:'hydraneck'}`
  so `mobkNames` waits for both kits. The hydra of the tides stayed old here (wrongly blamed on a shared shader key: see batch 14).
- `viewsheet.py` no longer waits two minutes when the Blender launcher's log stays empty: six settled renders will do.
- Probes: `t_zb13` (as `t_zb12`; the wings section also takes a winged upright, folded, wind-up and spread), `t_zb13game`, `t_zsz13`
  (a portrait's top as its kit and as its old figure, to set a size constant), `t_zhyd` (the hydra's necks against the old ones).

### Batch 14 (RS-971): the death knight, the mimic (`mrig.py`), the hydra of the tides, dark insides

- **Death knight** (`deathknight`) on `rig.py`: black plate, a horned closed helm with red eyes in the slit (the mesh's own paint),
  spiked pauldrons, a ragged cape. `m3dFromUndead`'s `udPaintDeathKnight` branch has `mobk:'deathknight'` and keeps the greatsword and
  the red aura; sized by `DKN_S` (1: the kit's top is the old figure's, 0.836). The Barrows brothers Dharok, Guthan, Verac and Torag
  and the necromancer's raised knight share the portrait. New in `rig.py`: `capeFix` (a cloak far behind the spine got the head bone
  from bone heat - 7,100 points, the head's middle below the chest; below the neck the head's share goes to the chest or the hips);
  `ankleH` 0.04 (the cape's hem hid the ankles at 0.08); `armR` 0.07.
- **Mimic** (`mimic`) on its own rig, `mrig.py` (`"body": "mimic"`): six bones, the chest, the lid and four legs. The chest's axes come
  from the yaw of the tightest box round its walls (a chest is near square, so PCA axes were ambiguous), in a right-handed frame (the
  first cut was mirrored: its faces came out inside out and all of it drew as `dkBack`'s dark inside, a muddy pinkish brown - check the
  frame's determinant in any new rig); its bottom and top from where the slices' point counts rise and fall; the lid stands lifted over
  the chest in the picture, so it is cut along the line from just over the walls' top at the back to just under the lid's lower edge on
  the front skin, hard weights, and a triangle across the line goes whole to the side of its middle, the points it shares copied (`cut:
  785 triangles, 428 points`). The picture's legs are long thin stilts: `legSquash` 0.5 pulls each leg's points up toward the box's
  bottom and `legThick` 1.6 fattens them round the leg's own line, eased in under the box, and the output is floored and scaled to the
  new height. Colour: the mesh's own paint at 90k faces (the glb has no texture and no UVs, only a 150k-point colour attribute; at 30k
  faces the planks, iron and teeth blurred to a brown mush), then `matFix`: its colours clustered (`matK` 16) and each cluster moved to
  the picture's median over the points of it the picture sees, softly (`matSig`), so each material takes the picture's colour and the
  paint's grain stays; `mat_stats` logs each material's share and mean (brass, ivory, red, plank, dark) for the paint, the fix and the
  picture. `lidMirror`: the lid's back (a smooth guess) takes the paint of the lid's front at its mirror point front to back. In the game
  (`m3dMimicKit`, `MMK_KIT`) the old breath, scuttle and bite drive it: the lid's rest is the old opening's `open0`, it gapes at most
  `gape` (0.5 rad) wider on the wind-up and claps `close` shut on the bite; the hips hang on the chest (on the root, the legs tore from
  the chest as it lunged). Material: the `wood` finish with no pattern map (the planks map multiplied over the paint dulled the brass)
  and its normal map at `nrm`. Sized by its top, `MMK_KIT.top` (1.08) times the old figure's (0.534 against 0.488). Dead
  (`mobkMimicDead`, `MMK_KIT.dead`), a broken chest on its base, tipped back and onto one corner, the lid fallen back past upright, the
  legs splayed flat, set on the floor by its skin.
- **Shared programs** (`m3dRimify`): `dkBack` materials shared the program key `m3drimdkb` whatever their kind, so the shark's (a skin,
  with the warm light under the skin) served the scaled kits and the mimic when it compiled first; a skin one is keyed apart now.
- **Hydra of the tides** on the hydra kit in sea colours: the neck's hide texture is dyed by `o.kitDye` (`mobkSerpSh`'s `uStDye`: the
  texture's luminance against its mean, `uStLum` measured when it loads, times the dye). The RS-970 note was wrong: three.js keeps
  uniforms per material even when the program is shared by key; the probes had never waited for the hide texture (`t_zb14` does).
- **Dark insides** (`rig.back`): `"back": true` in a kit's rig (or `splitCuts`) makes pack.py write `back:1`, and `skfKit` draws that
  hide two-sided with its inside dark (`userData.kitBack`, `m3dRimify`'s hook): the greater demon's holes at the right chest and the
  left thigh show the dark inside, not the floor. Its geometry is the RS-970 one; the kit file differs only by `"back":1`.
- **`splitCuts`** (`rig.py`, kept as an option, `splitMax`): each cut triangle re-added once per side, the far side's points copied
  with the weights of their nearest own point. It closed the greater demon's holes, but its 266 flaps shifted the ragdoll: the black
  demon's second dead seed stood a wing up (height 0.63 against 0.41). Not used by any kit.
- **Tried, not wired** (pictures and meshes in `zb14_variants.jpg`'s strip): the purple worm and sandworms (a fat, bent body with a
  hollow maw: `srig.py`'s straightening tore it; `pcaEnds` takes the tips at the ends of the long axis and `axisRings` cuts the rings
  along it, neither enough; a worm needs a straight picture); the asp (sticks fused to the body, a smeared neck); the remorhaz (thin
  broken legs, floating pieces; srig has no leg bones); the giant leech (every picture an eel with a head, top view too), the giant eel
  (gar or pike with pectoral fins), the shambling mound (a man's face in every picture, "no face" ignored), the plesiosaurus (a seal
  with ears), the xorn (a two-armed toad goblin). The dragon turtle's mesh is good (`glb/dturtle_p_487995993800.glb`): it needs a
  wingless four-legged branch in `m3dDragonKit` - the next batch. The werewolf stays on its RS-873 strand fur.
- New recipes in `mob.py`: `WORM`, `MIMIC`, `TURTLE`, `PLESIO`.
- Probes: `t_zb14` (as `t_zb13`; waits for serpent hide textures; `ZPRE` runs code first, and a portrait's `oldPt` is its old figure
  for the variants sheet - the death knight's plate), `t_zb14game`, `t_zdbg14` (evaluates `ZJS` once the kits are in).

### Batch 15: the dragon turtle, the hyena pack, the kalphite (`irig.py`); the owl and vulture tried again

- **Dragon turtle** (`b_dturtle`, `models/dturtle.js`, 40k faces): `qrig.py` chain mode (`neckBones` 4, `tailBones` 6, `mouthCut`,
  `groundFit`, `yaw` -10 and `cxLegs`: the frame came out yawed, the paws uneven; `tailDrop` 0.15 and `tailScan`: the tail search ran
  down into the hind paw), `paint` `own` (projection smeared the shell's plates). New in `qrig.py`:
  - `shell` (`shell_rigid`): the shell rigid on the body bone. A point is the shell's when it lies between `front` and `back` (game z,
    shares of the height from the nose end) and above `lo`, and either faces open sky (an upward ray finds nothing: the BVH) with less
    than `legW` of its weight on leg and tail bones, or stands above `top`; grown `grow` rings over low points, blended over `blend`
    rings, the chest's share moved to the body. Bone heat had spread the shell over the chest, the legs and the first tail bone, and
    the walk folded it (68 stretched edges at rest, 8 with it).
  - `legMatch` (`["HL"]`): a leg repainted from its partner (its partner's mean, its own light and dark): Pixal3D painted the far hind
    thigh a bright green the picture never shows.
  - In game, `m3dDragonKit` takes a wingless kit (`rig.dkW` empty), and new options on the portrait: `kitNeckStraight` (a head the
    picture turned aside looks along the body: the turn to the eyes' middle spread over the neck links' rest), `kitNeckRoot` (0.3: the
    root link's swing damped - it tore the neck from the shell's rim on the bite), `kitDead` (`'deadT'`: `DRK_KIT.deadT`, belly down,
    legs splayed flat, the neck laid forward on the ground, the tail flat), `kitNrm` (the tiled scales' relief, 0.3: the shell's own
    plates are in its paint), `kitLen` 0.92 and `neckRest` (the neck carried lower, as the old turtle's).
- **Hyena** (`b_hyena`, `models/hyena.js`) for the giant hyena pack: the old rig plus `faceTex`, `bodyTex`, `texPx` 1024, `texKB` 220
  and `edgeErode` 8. `bodyTex` (`face_tex_q`): the picture's crop as a texture over the whole body, not only the head (every point
  weighted, mirrored about the body's middle `cx`, not the nose), so the spots are the picture's, crisp; points whose picture pixel
  lies within `texBgR` px of the white background (`texBg`) take no texture (white flecks on the cheek and the legs' rims). Worn by
  the swarm's members (`o:{ mobk:'hyena', ... }` inside the swarm portrait; `mobkNames` finds it there). As the swarm dies each kit
  hyena is laid on its side in the beast kit's lying pose before the scatter throws it (`mobkSwarmLie`, once-hook in
  `m3dDeathPrep`'s swarm branch; spun only about the upright), or it landed standing.
- **Kalphite** (`i_kalphite`, `models/kalphite.js`; `"body": "bug"`, the `BUG` recipe: six legs spread, straight down from above,
  view `down`): `irig.py` (see its header), 20 bones: the carapace (one rigid shell), the head with its feelers, three a leg. It runs
  `arig.py`'s steps with: up's sign from the dome (the shell stands further above the legs' level than the belly below); the body's own
  long axis over the ground (arig's frame took the spread legs' axis: the body came out 1.6 times wider than long) and its head the
  narrower end; the neck the narrowest section in the front third; feelers dropped by the tip's angle (`feelerAng`); `legReach` 1.25
  (the front legs' outer pieces reached 1.36 ring radii). `paint` `own` by default (a top view sees only the back). In game
  `m3dBugKit` (first in `m3dArachnid` for `o.mobk`): a rig of its own, each leg on a hip turned along it (`hip`, its yaw `y0`), then
  `fe` (the femur raised, `BUG_KIT.lift`), `kn` and `an`, each joint about its own segment's level axis (yaw aligners `kY`, `aY`), so
  `+z` raises the outer end on every leg; the body lifted `BUG_KIT.clear` and each leg's knee bent till its foot reaches the floor (the
  mesh's legs lie at different heights); tripod gait, rears on the wind-up, lunges head down on the bite; dead, the old beetle death
  (`m3dDeathKind` 'bug', the box tumbles, the legs curl at `fe`). Sized by the old figure's length (`BUG_KIT.len` 0.78; its top then
  matches the old scorpion's). The kalphite queen wears it at her size; kalphite workers and soldiers find the portrait by name.
- **Tried, not wired**: the giant owl again (`br_owl2`, `owl_bt565197847666`: the `bt` picture shows the owl's face and breast, not its
  back, so the mesh is a belly-up owl - pitched face down in flight, flattened, torn x31 dead) and the giant vulture (`br_vulture2`,
  neck asked straight out: the mesh's neck is forward, but `brig.py` found the head below the body and it twisted up over the back; the
  picture's white background ran along the wing edges as streaks; legs dangling). `br_owl3`, `br_vulture3` and `i_kalphite2` are the
  other meshes, unrigged or unused. Owl pictures need a real back view (FLUX turns an owl's face to the camera from any angle).
- New: `mob.py` `BUG` recipe and the `bug` body (`irig.py`); probes `t_zb15` (as `t_zb14`, the old figure's copy keeps functions -
  a swarm's member painter), `t_zb15game`, `t_zbug` (an insect kit's joints and each bone's points posed and bound).

### Batch 16: the octopus family (`trig.py`, srig's tentacle mode, `m3dTentKit`), the giant eel; the great wyrm tried

- **The octopus, the hydra's way**: one body hide and N copies of one arm hide. The body is `trig.py` (`body: 'octopus'`): a whole
  octopus from its picture (`o_octobody`, recipe `octobody`, view `s`), its fused arm mass cut off below a plane at `cutF` (front) and
  `cutB` (back) of the height, the part joined to the top kept, the hole capped; framed by `front` (default `[-1,0,0]`), units of the
  kept height with the origin at the cut ring's middle; one bone `head`; rig `{tbody, H, ring, top, eyes, front, back, half, cref}`.
  Its paint, `paint: 'rank'` (new): the mesh's own luminance minus 0.85 of its broad (40-pass smoothed) luminance, ranked per region
  (head in front of 0.45 of the way back to front, mantle behind) and mapped onto the picture's sorted seen colours - an even dark red
  with crisp pale spots, where `own` came out milky on the unseen mantle and `proj` smeared; points that read as eye (saturated,
  bright, hue 28-75, with the dark pupils inside) keep their own paint. `colourFix: false` (it flattened the spots).
- **The arm**: `srig.py` with `rig.tentacle` (`s_tentacle`, recipe `tentacle`: one detached arm, cut flat at its base, tapering to a
  tip, suckers along the bottom; the `hq` view gave the round tube, `pl` gave flat strips and eyes at the base): `mouthCut` off, no
  jaw weights or belly plates, the head end is the thin end (`ta < tb`) so the bones run from the cut base (sp0) to the tip, `neckS` 1;
  `upZ` (take +z as up) is available but off here - the fitted ground plane is right for a three-quarter view. `lineSmooth` 30,
  `window` .08, `rings` 80 for the clean straight line the bumpy sucker rows need. Its picture unrolls into the hide texture (`stex`).
  `shots_s` frames the tip when there is no head beyond the last bone.
- **In game** (pack.py's CODE, once-hook on `m3dTentacled`): an octopus portrait with `mobk` and `kitArm:{mobk}` is built by
  `m3dTentKit`: the old figure is built (`m3dTentacled` without the kit), its mantle and eye beads and tube arms taken off, the body
  hide put on the old `rig.head` group (`TNT_KIT.h` tall, `y`, `z`), and on each old arm a copy of the arm hide: one holder a bone,
  placed by `mobkTentArm` on the old pose's line of points (the old pose calls `r.armSet(r, A, pts, F)` instead of `m3dTubeSet`), the
  first `TNT_KIT.sink` of the hide back inside the body along the line's first heading, each bone as thick as the old arm there times
  `TNT_KIT.girth` (1.5; per-bone scale capped at 1.5 - the hide's capped base is narrower than the old root). So the old curl, the
  front arms' rear and lash, the bob, and the 'tent' death (slump, sag, RS-963 floor lift) all drive the hides unchanged; `r.rad`
  carries the girth so the floor clamp keeps the thicker arms off the floor. `TNT_KIT.calm` 0.4 pulls the body's paint toward its
  mean (non-eye points): from the game's height the ranked mottling read as raw meat. Kin by `kitDye` (the body's paint and the arm
  texture by brightness, `uStDye`) and `kitEyes` (the painted eye points recoloured, `mobkTentBodyGeo`); a crown is moved onto the
  hide's crown. Skin hides with a texture get their own program key (`m3drimstex` + `s`). Wired: giant octopus (picture colours), the
  kraken, tentacled horror, chosen of the deep, the drowned god's herald. Not: the aberration and avatar of the depths (`kind:'eye'`,
  a great eye on stalks - an octopus body would make them another creature) and the roper (a stalagmite).
- **The giant eel** on the serpent kit (`s_eel3`, `hq` view, picture `894163`): a moray-like eel, swims at the old eel's height,
  gapes on the wind-up and bite, dies on its back on the floor.
- **Tried, not wired**: the great wyrm (`d_wyrm`, recipe `longdragon`, picture `089177`; the old figure is a four-legged winged
  dragon, `DRK` with `form:'wyrm'`, not a serpent, so the dragon kit). The mesh is good, but its wings stand nearly upright over the
  back beside a thin-haired mane: `wingSeed` .3 and .24 find only the left wing, .2 takes the mane and pulls the head into spikes. A
  rig needs a wing search that does not grow through hair (or a picture with the wings spread). Plesiosaurus (`b_plesio2`: seal-like
  with short necks, several with ears), xorn (`xorn2`: two arms and a face in all six), shambling mound (`mound2`: human faces in all
  six) and giant leech (`s_leech2`: eel heads with eyes) were left at the picture stage.
- New: `mob.py` recipes `OCTOBODY`, `TENTACLE`, `LONGDRAGON` and the `octopus` body (`trig.py`); probes `t_zb16` (as `t_zb15`) and
  `t_zb16game` (the octopus family round you on the open land).

### Polish (RS-974): beast heads in their own paint, the crocodile's lips

- The eight `qrig.py` beasts (b_lion, b_wolf, b_bear, b_rat, b_panther, b_boar, b_jackal, b_elk) re-rigged with `denseHead` 8 and
  `headOwn` 1 (rig twice: the first rig writes `out/<name>_head.json`, the second keeps the head dense). `headOwn` (qrig): the head
  (and `headOwnNeck`, default .35, of the neck; the lion 0, or the mane goes pale) takes the mesh's own paint, its mean and spread
  matched to the picture's head (gain capped by `headOwnGain`, default 1.0: higher gave the bear panda eyes and the panther yellow
  blobs), blended over the projection by head weight smoothed three rings. Green or purple points are greyed when the picture's head has
  almost none (the bear's ears). `headOwnLift` (the bear .5) lifts points darker than the picture's quantile, except the muzzle tip
  (`headOwnTip`, .07 H). Gains: eyes, nose leather, muzzle and chin where the projection had a blank smear; head points 3 to 30 times
  more; the fur variants (`mobFur`) recolour as before. Measures in `t_rs974`; probes `t_zp974` (`ZK`, `ZTAG`, `ZDEAD`: head side,
  3/4, front, mouth open, body, beside the picture and a registered picture view) and `t_zp974m` (head colour and nose from the
  geometry), `t_zp974game` (at play distance).
- b_croc: `jawRobust` (the lip line's rows: a running median, outliers past `jawTol` .03 replaced, blended `jawStraight` .5 with a
  straight fit; one row jumped .25 H at a tooth) and `lipSnapQ` (as frig.py's `lipSnap`: the cut's copied points within `lipBand` .06
  laid on the line, and every point only head triangles hold freed of the jaw's `jawSoft` share, which had dragged the upper lip down
  in shards when the jaw opened). Wind-up stretch 253 -> 2 of 36000 triangles, the shut mouth .079 -> .043 H.
- Tried and left: the dragon turtle with the same mouth options (no visible change, kept as it was); the duelist's face texture with a
  narrower (`texFace` [.5,.8]) and a wider ([.12,.42], 8 rings) facing range (the pale band at the temple and the cheek seam come from
  the picture's crop, not the fade; kept as it was).

### Second polish (RS-975): the lion's mane, whiskers, ears, eyes, deaths

Re-rigging is not deterministic (Pixal3D's dense head comes out with 1000 to 3000 points from run to run, and the colours move with it):
rig, look at the shots, and keep a good run. `t_zq975` (`ZK`, `ZTAG`, `ZDEAD`, `ZONLYDEAD`: the head sheet beside the picture, and three
seeds of the death from the side and from the game camera, with top / standing, the skin's lowest point and stretched triangles),
`t_zq975m` (a beast's face against its mane, for this tree and for git revisions loaded side by side, `ZREV`), `t_zq975e` (where
`mobkDarkEyes` puts the lit eyes).

- b_lion: `headOwnFace` [.09, .07] (the face: no further back than .09 H from the nose, within .07 H of the nose-to-head line; only the
  face takes the mesh's own paint, the ruff behind it stays the projection's; `headOwnFaceRef` true would take the picture's statistics
  from the face alone too - it went dull, left off), `headOwnRuff` (unseen head points off the face are corrected with the neck's
  region, not the face's), `maneTone` .55 (the mane - head and neck points off the face - matched to the picture's mane pixels, the
  seen ones dilated by `maneDil` 7 px, white dropped: mean and spread, then with `maneRank` (default on) each point's luminance rank
  mapped to the picture's (the top `maneTop` .95 kept, fine detail kept), and a chroma gain to the picture's (capped `maneSatMax` 1.8);
  1.0 made the head's mean .09 off RS-974's cref). Mane luminance .576 -> .526, the face .586, the mane's share darker than .35
  .18 -> .28. The ruff round the face stays pale gold: the picture's ruff is pale gold where it was sampled.
- b_rat: `despike` with `despikeStages` [[6, .9], [3, .8]] and `despikeBones` [1, 2, 3]: points whose ring neighbourhood is a line
  (PCA linearity over `despikeLin` within `despikeRing` rings) are whiskers; each is pulled back onto the nearest non-whisker point,
  with its colour, and the slivers left are dropped (889 points the first stage). `deflap` (thin flaps by `thickness` under `deflap` H
  on `deflapBones`) was tried on the wolf's chin and found 9 points: the pale band there is neck-led points on the dense head's seam.
- b_bear: `hueClean` (with `hueCleanShare` .05, `hueCleanSat` .18): on the head, neck and chest, saturated points whose 20-degree hue bin
  holds under that share of the picture's seen points there take the picture's mean colour at their own brightness (no brighter than
  the picture's 85th percentile): the yellow and teal ear patches. `denseGrade` (rig.py: the dense head's decimation stepped down
  through `denseGradeR` 1.3 of the head's radius) did not change the strips round the neck (they are the mesh's own; RS-973's bear had
  them too), so it is left off.
- b_wolf re-rigged with `despike` and with `headOwnNeck` 0 and kept as it was: no long whiskers, and the chin band stayed.
- Game code (pack.py CODE): `mobkDarkEyes` puts a lit-eyed beast's beads on the kit's own darkest patch behind the nose (`o.mobEyesAt`
  per portrait: the giant rat's eyes are neck-led, `bones` [2, 3]); `FUR_PALE_FLOOR` and `FUR_PALE_DARK` keep a pale coat's dark eye
  patches from going grey; `mobkSeed` gives a dead monster a number from the kill's own dice; `SRP_DEAD` (a serpent's S by the seed,
  rolled part-way, the head flat on its jaw, the skin kept above the floor); the frog's `FRK_KIT.dead.flank`, `up`, `dn` (onto a
  flank); the crocodile's `CRK_KIT.dead.roll` and `jaw`.

## Size

A 30k-face kit packs to about 0.28 MB (the JSON kits are 0.45 MB): triangles in Morton order, vertices by first use, high-water
index codes, 12-bit delta positions, planar attributes, one raw deflate. Since RS-959 the kits are side files (above), so their number
no longer counts against the html's 32 MiB; each is only fetched when a creature that wears it is about.

### Third polish (RS-976): faces, the death knight's cape, dead wings, lid and rim cuts, gloss

- **New pictures for faces** (duelist, castle servant): `mobs.json` `desc` starts "a natural relaxed face seen squarely from the
  front with even flat light from the front and no shadows on it", and `h: 1536, w: 1024` makes the figure, and so the face, bigger
  in the picture. Four candidates each; `duelist_182439060914` and `servant_695178257200` kept, rigged with the face texture as before.
  New `rig.py` options: `armFrom` (-1 or 1) traces both arms from one side and mirrors them (the servant's right arm ran into its
  apron); `crotchH` (RS-969) set the servant's crotch by hand at .362 (the apron hid it: traced at .274 of the height, the pelvis came
  out low and the kit 27% too tall, since the game's scale is the pelvis at .47).
- **Own paint for the head** (jester, cultist): `face: 'own', faceTex: false`; `ownWhite: [k, ring]` darkens head-front points in
  the face box brighter than the picture's skin mean + k spreads (the jester's pale streaks) to the zone's 6th-percentile colour.
- **mobDye `warmL`** (pack.py `MOBK_PAINT` and the html): a dye with `warm` skipped every warm patch whole; with `warmL` a warm
  point is still dyed when darker than `warmL` and eased in up to twice that (the cultists' robes were blotched brown).
- **Capes** (`cape.py <name> [--y0 --y1 --z0 --z1 --lz0 --lz1 --bone]`): post-processes `out/<name>.json` in place, no re-rig - the
  hips/chest-led (and, well behind the legs, thigh/shin-led) points behind and below the waist move to bone 15 and `rig.cape` holds its
  pivot. The death knight: `--y0 .64 --y1 .52 --z0 -.085 --z1 -.105 --lz0 -.085 --lz1 -.105`; run it again after any re-rig of that
  kit. In game `mobKit` hangs bone 15 from the hips (standing: unchanged), and `mobkCapeFlat` (called from `m3dChainPose`) presses
  the cape's world heights toward the floor by how far its sheet stands off level (`CAPE_FLAT`: sq .05 once it stands .25 of a
  quarter turn off level, over .8 s). Turning the sheet level (`CAPE_FLAT.turn`) tore it from the waist: off.
  RS-991 `calfback.py <name>` (after `cape.py`, in place): `cape.py` goes by place alone, and the death knight's calves and heels reach as
  far back as its cut, so their back plates had gone to the cape's bone and the cloth carried them off (RS-990 cut them from the shins,
  which then stood open behind). The faces the cape's bone leads fall into pieces that do not touch: the great one is the cloak, the small ones
  low down are the legs' again, their weights spread from the points round them. Mesh, paint and point order unchanged.
  Then `armstray.py <name>` (in place): the same fault from the arms and the chest. The left hand led part of the left hip plate and the chest
  the plates' and tabard's lower halves; the upper arms led the cloak below the shoulders. An arm flung out in death drew them into flat blades.
  The hands' and arms' own points are not touched. `t_zstretch.js` (tools/tests, not in the full run) measures it for any people's-rig kit:
  the longest growth of any edge over a set of falls, and which bones lead its ends (`ZK=deathknight ZV=1`).
- **`pack.py` leaves the html's code alone** (RS-991): it writes `models/<kit>.js` and that kit's hash in `MOBK_LIST`, nothing else. The
  kits' code is edited in the html; older notes below and above that speak of pack.py's CODE and once-hooks mean the html's MOBK block now.
- **Dead wings** (`mobkWingFlat`, `WING_FLAT`, called in `m3dKitLift` before the floor lift): a wing whose wrist points up from its
  root has its heights over the root scaled to `f` .3 - no more wings standing like sails off a body lying on its side.
- **Swarm boxes** (`mobkSwarmLow`): a laid pack beast's rigid box reaches as low as its posed hide (hyenas sank 1-2% into the floor).
- **`mrig.py lidSnap`** (the mimic: .03): every cut point and its copy laid on the lid's line, as `lipSnap` - a straight seam shut,
  a clean rim open. **`trig.py rimSnap`** (the octopus body: .05): the cut rim's points laid on the cut's line before the cap.
- **`gloss: [roughness, metalness, bump]`** in a people kit's rig (packed as `rig.gloss`, read by `skfKit`): the umber hulk
  `[.2, .15, .35]`.
- Probes: `t_zr976` (as `t_zq975`, plus undead portraits, `ZDEAD` with a fixed 1/60 step so deaths repeat run to run, `ZPRE` code
  run first, `ZSBY` stretch by bone pair, `ZMOUTH` gape rows, `ZLOW` low rim views); `t_zr976game` the touched kits in play.
- Tried and left: the shark's lips (`lipBand` .03/.07, `headX` .6 - the ragged corners come from a cut line that is straight in z
  while the mesh's mouth curves; .07 added a strut); spreading dead demon wings wider instead (`m3dKitLift`'s fold .4: wings stood up).

## Fable rigging (RS-977)

Four cases the riggers had failed on, each reproduced first with debug plots (`wdbg.py <name> [out.png] [--bones a,b] [--zoom x0,x1,y0,y1,z0,z1] [--mask]` paints a rig's points by leading bone with the wing joints drawn; `kitio.py` loads and saves an `out/<name>.json` as arrays).

**Wings: `wingrig.py <name> [--plot]`**, a stage after `qrig.py` for a dragon's wings (options in `mobs.json` `<name>.wingrig`; the first run keeps qrig's output as `out/<name>_pre.json` and every run starts from it). What was wrong with qrig's wings on the wyvern: the chain was placed by "tip = furthest point, wrist = highest between" (root deep in the body, one wing's tip the thumb claw and the other's a finger), most of both sheets was left on the chest (they tore into rags as soon as a wing bone turned), and the kit's frame was 0.08 H and 8 degrees off the trunk's own mirror plane, so the two wings looked like different poses. The stage:

- `reframe` (on by default): the trunk's own mirror plane, fitted on the thick body and chest points, becomes x = 0.
- Seeds: wing = thin points over the back's own top line (`thin`, `backUp`, `topX`); body = points whose mirror image lies on the surface (`symTol`, `symThick`), everything within the neck's and the tail's reach (`neckR`/`neckRabs`, `tailR`/`tailRabs`: this is what keeps a mane, horns and a head out of the wings), and the legs. Every other point goes to the nearer seed over the surface (`bias`).
- The root is the biggest ring where a wing meets the body (`rimJoin`); other contacts are cut (`rootR`). `rootDir` + `rootTop` pick the end of a long seam instead (a wing folded along the back: the great wyrm's shoulder).
- One wing is kept (`from` L or R), the other cut off, its holes capped, and the kept one mirrored with a collar buried under the skin (`collar`, `bury`), so both wings are the same sheet.
- Three bones lie along the wing's line from the root (`t1`, `t2`, `tBlend`); a point's weight is its place along that line, eased into the body's own weights over `rootBlend` of surface (0.15 for the wyvern: at 0.07 the root sheared when the wing turned). Bending at a joint about the line across the span rolls the sheet; nothing in it stretches.
- `neckKeep [r0, r1]`: a neck link keeps only what lies round the neck's own line, the rest goes to the chest (the upright wyvern's breast was on the links by the head).
- `stretch {z: [[z0, z1, f]], y: [[y0, y1, f]], wing: s}`: the body made longer or lower by slabs, joints with it; a wing rides on its root and grows `s` times. The great wyrm's picture is a maned lion a length and a half long; the old figure is a serpent two and a half long.
- The rig gets `wingRig: 2`, `wings` (root, two joints, tip per side), `wingN` (the sheet's upper normal), `wingC` (root to the sheet's middle), `wingL`.

In the game a `wingRig 2` kit's wings follow the old figure's (`mobkWingFollowMake`/`Set`/`mobkWingFollow`, `DRK_KIT.follow`, per portrait `o.kitWing {align, size, flex, sweep, turn}`): the kit rig's `rig.wings` are groups at the wing roots in the old body's frame, so the old animation itself turns them; under each, `al` lays the modelled wing along the old membrane (measured from the old figure's own mesh) and sizes it. Dead, a wing is laid from its root down to the floor. `DRK_KIT.deadW` now rolls the wyvern onto a flank by its seed. Other new portrait options: `kitTailLevel` (a four-legged kit's tail kept off the floor in the wind-up), `kitJawK` (the share of the old gape), `kitEyeK` (the lit eye beads' size), `kitEyeTo` (the beads moved that share of the way to the nose: qrig found the great wyrm's eyes at its ears).

`qrig.py` `jawAbs`: the mouth line a set height over the chin. With `jawFrac` a horned head's line ran through the eyes, the chin was the nose tip and the whole head hung on the jaw bone.

**Birds, `brig.py`** (all behind new options; the hawk is not re-rigged):

- `headBy: 'narrow'`: the head is the body's narrow end across, the tail a fan. The old rule (the thicker end) put the vulture's head at its tail: a bare neck is thin and the talons hang at the tail end.
- `upBy: 'wings'`: the back is the side the wings are on. `upCam` trusts the picture's view; asked for from above, FLUX still drew the owl face and breast to the camera and it came out belly up.
- `pitch` (degrees): the body's line turned about the span; the vulture's hanging legs pull the middle band's long axis 35 degrees off its back.
- `headPitch` (radians, + lowers the beak; or `headLevel` to find it from the beak's tip): the head's rest turn, held on the head's bone by `m3dBirdKit` (`rig.headPitch`). The mesh makes the head as the picture drew it: the vulture's bent up over its back, the owl's face turned down to the camera.
- `wingLow [a, b]`: no wing weight on what hangs under the body (the vulture's talons were torn off by every down beat). Keep the band wide: [0.45, 0.8] tore the flank, [0.6, 1.2] does not.
- In the game, `MOBK_BIRD.deadBy.<kit>` is a kit's own death pose over `MOBK_BIRD.dead` (with `roll`): the vulture, modelled wings up and talons down, was left standing on its talons belly down, and lies on its back.

Results (three portraits wired, the vulture and the owl left off; `t_rs977`, probes `t_zf`, `t_zfbad`, `t_zfgame`):

| name | kit | portraits | options that mattered |
|---|---|---|---|
| `d_wyvern` | `wyvern` | wyvern (own colours), forest wyrm (dyed) | qrig `jawAbs .07`; wingrig `from L`, `neckRabs .09`, `tailRabs .07`, `neckKeep [.11, .17]`, `rootBlend .15` |
| `d_wyrm` | `wyrm` | great wyrm | qrig `denseHead 8`, `headOwn 1`, `mouthCut`, `jawRobust`, `lipSnapQ`, `jawSoft .008` (a face in the mesh's own paint and a jaw that opens); wingrig `rootDir [0, -.3, 1]`, `rootR .09`, `stretch`; portrait `kitWing {align .3}`, `kitJawK .7`, `kitEyeK .5`, `kitEyeTo .3`, `kitTailLevel 2.4`, `kitLen .92` |
| `br_vulture2` | `vulture` | none (left off) | `headBy narrow`, `upBy wings`, `pitch 35`, `headPitch .9`, `legs 0`, `wingLow [.6, 1.2]` |
| `br_owl2` | `owl` | none (left off) | `headBy narrow`, `upBy wings`, `headPitch -1.1` |

Still wrong: the wyvern's strike bends its chest hard (about 1,100 stretched edges on the breast, none on the wings) and its dead under wing's root sinks 0.08 of its height into the floor; its wing tips stand a fifth higher than the old figure's. The great wyrm's trunk is visibly drawn out between the legs, its wings stay near folded, and its mane is dark shards. The giant owl is NOT wired: it rigs back up and face forward now, and its face is good, but the mesh is a relief of a picture taken from the front - a flat body with a hollow, plain back, crumpled wings - and the back is what the game's camera sees. It needs a new picture: gliding, seen from above and behind. The giant vulture is NOT wired: the rig is right now (head first, level, nothing torn), but the mesh's head is a pale lump with no eyes and a spike for a beak, and it is modelled landing with its talons down, so it stands on the ground where the old one hovers and stands 12% taller. It needs a new picture: gliding, legs tucked, head in profile.

## User sheets (RS-978)

Six monsters from the user's own reference sheets in `ref/`. Each image-to-3D input is one view cropped from a sheet, with no FLUX step and no image-to-image step: `sheetcrop.py` cuts the view and pads it on white.

**Tools**

- `sheetcrop.py`: one view per crop from a sheet.
- `endtrim.py` (Blender: `-- in.glb out.glb [end lo|hi|both] [keep .45] [core 0] [coreL .05]`): trims a thin spike past the rim at a long body's end and caps the hole. `core` also drops the points near the axis within `coreL` of the end. Pixal3D grew a peg out of the leech's hollow mouth, and this took it off (`hi .45 .5 .06`). It exports with no normals and no UVs, so points stay shared (a split export made srig take the foot for the head). It writes `<out>.txt`.
- `sidecut.py` (Blender: `-- in out [f 1.7] [ends .08] [upK .5] [passes 3] [top.txt|- topK 1.15] [nearK 0]`; plain Python: `--profile img/x_t.png out.txt`, because Blender's Python has no PIL): cuts what a side-view mesh grew on its hidden side. Every forest wyrm seed grew a stray leg or loop there. The mode that works is `nearK`:
  - the clean side is the side whose half-widths spread less;
  - the body's radius per slab comes from its height;
  - a far-side point goes when it lies more than `nearK` radii past the clean side's edge less one radius;
  - the ends are left alone;
  - then it keeps the largest piece and fills the holes.
  - The wyrm used `1.7 .12 .5 0 - 1.15 1.2`. The slab-median and top-width rules failed: the median was pulled toward the loop, and the mesh is narrower than the top view.
- `stexsheet.py <name> [--side img] [--top img] [--flipTop] [--topW 2] [--inset .04] [--blur] [--belly R,G,B --bellyW .7 --bellyP 1.5] [--endIn .012] [--keepHead 0 --keepBand .03]`, env `STEX_WHITE` (.86): paints the serpent hide texture `out/<name>_stex.png` (u from tail to head, v round the body) from the sheet's straight side and top views.
  - White texels are filled from the nearest good one.
  - `keepHead` blends srig's own bake back in at the head, where sampling a cylinder smears a face.
  - It keeps srig's bake as `out/<name>_stex_srig.png` and writes `out/<name>_stex_check.png`.
  - **srig rewrites the texture on every re-rig: run stexsheet.py again after any re-rig.**

**New options** (each is off unless set, and the released kits are untouched):

- `srig.py` `upVec [x,y,z]`: the back's direction, given directly. The leech's top view had to be told which side was up.
- `rig.py` `tailBack`: sets the tail's root back from the hips (the werewolf).
- Portrait `o.kitLitEye {hue, s, v, front, xw, y0, n, bones, rMax, rMin, grow, bulge, iris, iris2, slit, glow, halo, haloCol}`: lit eyes found on the kit's own face (`mobkLitEyes`).
  - The search takes the points within the hue, saturation and value gates and keeps them on the face: in front of `front` of the points, within `xw` of the middle and above `y0` of the height.
  - It places `n` (2) glowing eyes there, on the given bones (`[1, 2]` for the xorn's one eye in its chest).
  - The werewolf's first gates lit its fangs; `y0 .84`, `front .7` put the glow on its eyes.
- Portrait `o.oldFig`: the old figure, shown as a stand-in until the kit has loaded (`mobkStandPt`, the `m3dInstance` sizing hook), then swapped in place.
- `m3dSerpentKit` options:
  - `o.kitSmooth r`: drops the snake-scale normal map, with roughness `r` (the leech).
  - `o.kitMouth {r, z, y, band, rings, n, tl, tw, lip, tooth, throat}`: a round sucker mouth (lip, throat and rings of teeth leaning in), placed on the skinned rim points in head-bone space (`mobkSerpMouth`). Placing it from the raw kit frame missed the mouth.
  - `o.kitLift f`: raises (or with a negative value lowers) the kit by `f` of its girth. Lowering sets the leech on the floor; raising lifts the wyrm out of it.
  - `o.kitBreath`: `rig.necks` set to the kit's head, so `isoDrawBreath` breathes from its mouth.

**Kits**

| name | kit | views meshed | portraits | rig options | in the game |
|---|---|---|---|---|---|
| `u_werewolf` | `werewolf` | front (`u_werewolf_f`, seed 2) | werewolf (wolf form; the man form is unchanged) | `tail`, `tailBack .15`, `headOwn 1`, `backMirror 1`, `armDeg 8` | `WWF_S 1.16` by top; amber eyes `kitLitEye` |
| `u_mound` | `mound` | front (`u_mound_f`, 1) | shambling mound, bog beast | `headOwn 1`, `backMirror 1`, `crotchH .3` | `MND_S .73` by width (top +23%); green eyes |
| `u_xorn` | `xorn` | front (`u_xorn_f2`, 1, recropped without the stub between the legs that pinched the neck) | xorn | `armDeg 10`, `headOwn 1`, `backMirror 1` | `XRN_S .27` by top; one slit eye in the chest (`bones [1, 2]`) |
| `u_leech` | `leech` | top (`u_leech_t`, 1, `endtrim hi`) | giant leech | `tentacle`, `upVec [0,-1,0]`, `lineSmooth 30`, `window .08`, `rings 80`, `rigidHead .06`, `headEnd b` | `kitLen 1.1`, `kitFat .62`, `kitSmooth .32`, `kitLift -.4`, `kitMouth`; stexsheet `--belly 136,128,105` |
| `u_fwyrm` | `fwyrm` | side (`u_fwyrm_s`, 2, `sidecut`) | forest wyrm | `rigidHead .12`, `rigidBand .06`, `upZ`, `headEnd b`, `pcaEnds`, `axisRings` | `{w:.76}`, `kitLift .85`, `kitBreath`; stexsheet `STEX_WHITE=.7 --belly 124,121,87 --bellyW .6 --keepHead .1` |
| `u_plesio` | `plesio` (RS-979) | side (`u_plesio_s`, 1) | plesiosaurus | `body: flipper` (`fliprig.py`): `rig {faces 44000, denseHead 8}`, `flip {gain 1.2}`, `over.mouth` | on `m3dFlipKit` by length (-3%; top +30%, see Flippers); RS-978 left it on the old figure: qrig's leg finder finds no four legs in a flippered body (`find_legs_v` pairs fail; `legLoops` sees at most two loops at any height) |

- **Sizes.** A serpent's size is governed by the portrait's footprint `w`, not by `h`: `m3dInstance` takes `min(H/height, F/foot)` with `F = 1.1 * min(1.6, w)`. The forest wyrm was set with `{w:.76}` against the old wyvern figure: top +2%, length +6%. The leech keeps the old slug's length (+2%) and is thinner (width -41%), as the sheet shows.
- **Checks.** `t_rs978`; probes `t_zu978` (`ZK` kits, `ZS` main, head, compare, var, dead), `t_zu978game`, `t_zsz978` (sizes against `oldFig`) and `t_zeye978` (where the lit eyes landed).

## Flippers (RS-979)

**`fliprig.py <name> [--redump] [--plot]`** rigs a body with four flippers and no legs (`mobs.json` `body: "flipper"`; `mob.py rig` runs it with both flags). The plesiosaurus (`u_plesio`, the side view of the user's sheet, mesh `u_plesio_s_1.glb`) is the first.

**Why qrig could not.** qrig finds legs as closed loops in horizontal sections under the trunk and pairs them left and right. A flipper is a flat blade out to the side: a section through it is one long sliver joined to the trunk's own loop, at no height are there four loops, and the one-picture mesh is not symmetric (the far side's flippers come out thin and bent), so the pairs fail too. The neck is also modelled as an S rising from a trunk that is itself pitched 38 degrees up, which qrig's chain mode (a level spine) reads as a leg or a horn.

**What fliprig does** (the log names each stage; `--plot` writes `out/<name>_fr_*.png`):

1. *Read-out.* `flipdump.py` (Blender, started by `--redump`) joins the mesh, thins it to `rig.faces` with a dense head (`rig.denseHead`, the sphere of `out/<name>_head.json`, written by an earlier run: run twice the first time) and writes `out/<name>_raw.npz`.
2. *Frame.* The mirror plane is fitted on the thick points only (`planeR`, the radius from a voxel solid's distance transform): the plane whose reflection lands nearest the points again (Nelder-Mead on trimmed distances). Here it stands 10 degrees off the picture's plane.
3. *Straighten and mirror.* The middle of the thick body is pulled onto the plane (`coreR`, `straightSm`), then the mesh is cut on the plane and the picture's side (`keep`) is mirrored: both flanks, and all four flippers, are the good side.
4. *Centre line.* The solid's middle slice is a 2D picture of the body's silhouette; the cheapest path through it from tail tip to nose (cost by the distance to the edge, `linePow`), smoothed (`lineSmooth`). Tail, trunk and neck are told by the solid's radius along it (`trunkR`, `tailR`, `neckR`); the trunk is pitched level (`pitch` adds to it; `rig.pitch` keeps the angle for the sheet's pose).
5. *Flippers.* Thin points (`flipThin` of the trunk's radius; the radius walk stops where it leaves the solid, or a flipper's underside reads the trunk's thickness) off the plane, grown over the surface (`flipGrow`), split fore and hind; each gets a root ring, a tip (farthest over the surface) and a blade normal. Two bones a flipper: `fNa` from the root, `fNb` from `flipT` of the way, blended over `flipTBlend`; the root blends into the trunk over `rootBlend` inside and `rootBlendOut` outside, less on the underside (`flipUnder`, `underK`).
6. *Chains.* `neckBones` (10) and `tailBones` (8) stations along the line with hat weights (`blend`), the head rigid from `headAt` past the neck's thinnest ring; the weights of the mirrored side are the kept side's.
7. *Jaw.* `over.mouth` gives the lip line's corner and front in the levelled side view (`[[z, y], [z, y]]`, read off `out/<name>_fr_3head.png`); the head's triangles under it, back to `jawReach`, are cut loose along the line (`lipSnap`, `lipBand`: points on the line doubled) and hang on `jaw`, hinged at the corner.
8. *Paint.* The mesh's own vertex colours, levelled to the sheet view's dark and pale bands by one gain and offset a channel (`level`, `levelK`), then `gain` for the game's light.

Bones (29): `body`, `neck0`..`neck9`, `head`, `jaw`, `tail0`..`tail7`, `f0a`, `f0b` .. `f3a`, `f3b` (the game's leg order: front left, front right, hind left, hind right). The rig block: `{flip:1, L, W, mid, trunk, rT, neckJ, nose, jaw, mouth, tail, fl:[{r, m, t, n, w}], pitch}`.

**In the game: `m3dFlipKit`** (`m3dDragonKit` hands a kit whose rig has `flip` to it). It builds the old figure (`m3dDragon` without `mobk`) for its animation, size and hit boxes, and wears the kit on joints with the old names: `necks[0].J` (ten links, as the old sea serpent's), `tailJ` (eight), `legs[i].flip` (the group the old animation rows). Under each `flip` an `al` group lays the kit's flipper toward the old paddle's line (`FLK_KIT.align`, `old`, `size`) by a turn that cancels the old rest turn, so the old stroke's angles drive the new blade unchanged (`t_rs979` holds the two figures' `flip` rotations equal through a stroke); `tipG` (the outer bone) trails the stroke (`flex`, `lag`). The neck's rest bends are `FLK_KIT.neck`/`head` (`o.neckRest`, `o.headRest` override), the gape is `jawK` of the old one. The kit is sized by **length** (`FLK_KIT.len`, `o.kitLen`): the old figure is 1.24 long and 0.41 to its head; the kit at the same length carries its head at 0.54 (+30%), because the sheet's neck is thicker and its head far larger than the old one's. The first neck (the sheet's own S, top +62%) was laid forward to get there.

**Dead: `mobkFlipDead`** (`m3dDeathKind` gives a flipper kit `body`; the hook runs after the tumble). Rolled onto a flank (`mobkSeed(e) & 1` says which, the seed's next bits how far the neck curls), flippers folded (`fold` under, `foldUp` over), tail slack, and the neck let down: once, in the pose it will end in, each link keeps its line over the floor and is turned to bring the next joint down a smooth slope, on the floor by the neck's thickness after `dropN` links, and the head until its muzzle rests. Then every frame the lowest skin point sets it on the floor.

- **Numbers.** Mesh 299,894 faces; kit 47,772 triangles, 24,059 points (the head 8,666), 29 bones, `models/plesio.js` 375 KB. No torn edge (over 2.5 times its length) standing, rowing, winding up or striking; 56 dead (the folded flippers' roots).
- **Not done.** The sheet's swimming pose (trunk pitched up, flippers swept down and back) is the bind pose only: `rig.pitch` and zeroed joints give it back (`t_zv979`'s compare). The mouth is modelled a little open and stays so at rest. The sea's own Plesiosaur (`seaPlesioBuild`, RS-823) is a separate figure and is unchanged.
- **Checks.** `t_rs979`; probes `t_zv979` (`ZS` main, head, compare, var, dead, flip; `ZPRE` runs a line first, to try `FLK_KIT` values; `ZASIS` keeps the game's pose in the compare) and `t_zv979game`.

## Worm sheets (RS-980)

Four long-bodied monsters from the user's straight sheets (`ref/sheet_<k>_straight.jpg`: SIDE, TOP and FRONT views of the body laid straight), on the serpent kit (`srig.py`, `m3dSerpentKit`). Crops: `python sheetcrop.py ref/sheet_<k>_straight.jpg 40,100,1305,258 img/u_<k>_s.png --w 1536 --h 768` (side) and `40,295,1305,452` (top); the FRONT view (`45,495,270,690`) is only for the comparison. Two seeds per view (16 meshes). Side meshes of long bodies still grow a second tail or body on the hidden side, and top meshes sometimes come out as two bodies; pick by the view sheets (`out/view_u_<k>_<s|t>_<n>.jpg`).

**Kits**

| kit | mesh | srig options | hide (stexsheet.py) | portraits |
|---|---|---|---|---|
| `asp` | `u_asp_t_2` (top) | `upVec [0,-1,0]`, `lineSmooth 30`, `window .08`, `rings 80`, `rigidHead .07`, `rigidBand .04`, `neckS .89` | `--keepHead .018 --keepBand .01 --belly 170,150,105 --bellyW .55` | asp (`kitSmooth .5`, `kitLift .3`) |
| `sandworm` | `u_sandworm_s_2` (side) | `upZ`, `pcaEnds`, `axisRings`, `rigidHead .1`, `rigidBand .05`, `jawLine [[.975,.005],[1.1,-.035]]` | `--keepHead .1 --keepBand .03` | sandworm, greater sandworm (`kitTint #cfc6b6`, larger as before) |
| `purpleworm` | `u_purpleworm_t_2` (top) | `upVec [0,-1,0]`, `pcaEnds`, `axisRings`, `lineSmooth 30`, `window .08`, `rings 80`, `rigidHead .1`, `rigidBand .05`, `noJaw`, `neckS .91` | `STEX_WHITE=.58 --keepHead .035 --keepBand .02` | purple worm |
| `remorhaz` | `u_remorhaz_s_2` (side) | `upZ`, `pcaEnds`, `axisRings`, `rigidHead .08`, `rigidBand .04` | `STEX_WHITE=.62 --keepHead .06 --keepBand .02` | remorhaz, remorhaz elder (`kitTint #c4ced8`, larger as before) |

**New rig options** (`srig.py`, off unless set)

- `jawLine [[z0, y0], [z1, y1]]`: the gape's line given outright in kit units (neck at z 1), from the hinge forward. The sandworm's mouth is modelled wide open, and the default line (a share of the head's height) caught only the lobe tips. Pick it from a side plot of the head points.
- `noJaw`: no hinged jaw. The head is carried whole (the purple worm's round maw and four mandibles).
- `neckS` (already there): moving the neck forward shortens what rides rigid on the head bone. The asp's hooded head and the purple worm's head reached far past the old figure's.

**New portrait options** (`pack.py`'s CODE, off unless set; the released kits are byte-identical)

- `kitDeep`: a burrowing worm's hide runs on down its hole, `kitDeep` times the old line's length, straight down (`mobkWormDeep`). Only the fore-body shows, as thick as the old worm (`R0 0.105*thick`). The old figure's mound moves onto the kit (`rig.mound`).
- `kitJawRest`: the jaw's rest angle.
- `kitMouth.at [z, y]`, `ar`, `tilt`, `lipW`: a mouth set at a given spot in kit units (it was always on the mesh's last band of points), with its radius, turned down along a gape.
- `kitMouth.funnel` (`mobkMouthFunnel`): the sheets' maw. A fleshy funnel from a rolled lip to a black throat, shaded `lip` to `flesh` to `throat`, with rings of teeth along its wall pointing in. `fd` is its depth. `kitMouth.pulse` flexes it on the wind-up and the bite.
- `kitGlow [colour, k, lo, hi]`: the hide glows where its texture runs orange (red minus blue, from `lo` to `hi`), for the remorhaz's heat ridge. The `uStGlow` uniform is in every serpent hide's shader with k 0, so the others render as before.
- `kitEnd`: bones on only the old line's first share. It was tried for the asp and not used: the head then followed the reared neck upward.
- `kitHeadRamp`: the dead S's heights eased up into the head's over so many points. The big horned head, lifted only at its last two points, tore the remorhaz's neck.
- Colours: the game runs with `THREE.ColorManagement` off, so a hex colour on a plain material shows much lighter than it reads. Give the mouth's colours as linear hex: the sRGB colour you want, converted to linear.

**Death.** A worm (`rig.deep`) dies with `mobkWormDead` (`WORM_DEAD`):
- the part under the floor stays put;
- the emerged fore-body goes over the rim on a quarter ellipse, then along the floor in a seeded S, rolled by the seed;
- the heights are eased by max-smoothing, and the head end is levelled up to its highest point over a ramp, so the rigid head isn't pitched onto its back.

The asp and the remorhaz die as serpents (`mobkSerpDead`).

**Checks.** `t_rs980`; probes `t_zw980` (`ZK` kits, `ZS` main, head, compare, var, dead; `ZV` and `ZP` portrait lists; `ZDBG` stretch by bone), `t_zw980game` (`shots/zw_game.jpg`), `t_zdbg980` (a worm's dead line), `t_zdbg980b` (the mouth's live materials), `t_zdbg980c` (where a kit's box reaches past the old figure's). Shots: `zw_<kit>.jpg`, `zw_<kit>_head.jpg`, `zw_<kit>_compare.jpg`, `zw_variants.jpg` (with a strip of the meshes tried), `zw_dead.jpg`, `zw_game.jpg`.

**Not done / differs from the sheets.**
- The asp has no fangs. Its head is rounder and its hood narrower than the sheet's front view, and the hood is carried on the chain, not flared.
- The sandworm's three lobes are two: the lower lobe is the jaw and the upper two are one rigid piece.
- The purple worm's mesh has two flaps hanging under its head that the sheet doesn't show, and its four mandibles are rigid on the head, not working jaws.
- The remorhaz's legs ride the chain and don't step. Its feelers are short stubs, and its glow is the hide's own orange, not a separate strip.

## Undead (RS-982)

Realistic image-to-3D kits on the people's rig for the undead that still wore the old sculpted or painted figures. Pictures from FLUX.2 klein (4 candidates a kit), meshed by Pixal3D (`--remesh 768`), each looked at from six sides (`viewsheet.py`) before rigging. The game wiring is `rs982wire.py` (exact strings, counts asserted; `python rs982wire.py skel more` on the RS-981 html after `pack.py x_skel x_zombie x_ghoul x_wight` gives the released html byte for byte).

| entry | kit | picture (seed) | portraits | rig options | size |
|---|---|---|---|---|---|
| `x_skel` | `uskel` | 387337082117 | skeleton, risen skeleton, skeleton warrior/archer/mage/champion, skeletal warrior and knight | `headOwn 1`, `backMirror 1`, `project` off (the projection turned the bone brown) | `USK_S 1.48`, `USK_CAP 1.3` (`hCap`): its head pivot where the sculpted skeleton's was |
| `x_zombie` | `uzombie` | 25196160444 | zombie, bog zombie, drowned wretch, the rot king, zombie brute | `unlean 1` (new, below) | `UZM_S 1.04` by the head pivot |
| `x_ghoul` | `ughoul` | 663040495347 | ghoul, ghoul pack leader, ghast, ghast marauder | defaults | `UGH_S 0.9` by the head pivot |
| `x_wight` | `uwight` | 892052367901 | wight, revenant | `capeFix`, `armFar .06`, `project` off | `UWI_S 0.92` by the head pivot |

- **Skeletons.** `sk3Wanted` now also asks `udKitOn(m)`: an undead whose portrait names a kit (`o.kitSk`) leaves the sculpted skeleton once that kit is here (and asks for it meanwhile), so the sculpted skeleton is the stand-in and swaps in place. `m3dPortrait` gives a skeleton no portrait until then either (the roamers on the open land try the portrait before the sculpted figure). The sculpted skeleton's other uses (the player's, graves, decor, the bones left on death, the liches) are untouched. `udSkelKit` gives each rank its gear (sword and shield; sword alone for the skeletal warrior; bow; staff and a violet glow; the champion sword, shield and a gold aura, older bone), a pale ivory `mobTint`, and lit eyes in the rank's colour.
- **The others.** `m3dFromUndead` builds the old figure as before, keeps it as `o.oldFig` (the stand-in until the kit comes) and swaps in `udKitHum`'s kit portrait; ranks by `mobTint` (`mobTintAt(colour, L)`, L each kit's mean brightness). Karil and Ahrim keep their old figures (`noKit` on their copies of the revenant and lich acolyte portraits).
- **Lit eyes at given points** (`kitLitEye.at`, new in `mobkLitEyes`, pack.py and html): a list of eye centres in the kit's own frame; used where the sockets are dark and there is no lit paint to find (the skeleton, the wight). The ghoul's yellow eyes are found by hue as before.
- **`unlean`** (new in `rig.py`): Pixal3D stood the zombie slanted, feet behind and head forward in one straight line from the side; the depth is sheared by this share of the fitted slope of the slices' middles (5-85% of the height) before anything else, so it stands upright.
- **`shH`, `shX`** (new in `rig.py`): the shoulders set by hand (height and distance out, fractions of the height) - a robe's wide sleeves join the robe at the hands and the trace put the shoulders there. Used for the lich only.
- **Tried, not wired.** The lich (`x_lich`, seed 526197993259, crowned, purple robe): even with `shH .8`, `armFar .045`, `armR .04`, `hem 1` its wide sleeves tear from the hands into long webs walking and striking, and dead the robe stretches across the floor (thousands of stretched edges); it would also have had to stand twice its rigged height to match the sculpted liches. The liches stay on the sculpted skeleton; `models/ulich.js` is not shipped. The mummy (candidates 800641236740-743 had human faces and goggle eyes; the RS-958 mummy kit stays) and the wraith (candidates 759511655423-426 showed a human face, not a hood of darkness; the ghosts keep their translucent hooded figure) were not meshed.
- **Checks.** `t_rs982`; probes `t_zx982` (`ZS` before, main, head, compare, var, dead; `ZK` kits, `ZP` portraits, `ZV` the variants list, `ZOLD` the old figures) and `t_zx982game` (the kits by you in a dungeon room).

## Arachnids (RS-983)

The spiders, the scorpions and the crab, remade from image-to-3D meshes with a new rig kind. The old hand-built `m3dArachnid` figure stays as the stand-in and as the animation: the kit's joints are the old figure's own records, so walking, striking and dying need no new code.

| kit | entry | picture | mesh | bones | legs found | wears it |
|---|---|---|---|---|---|---|
| `scorpion` | `a_scorpion` | `a_scorp3_down_209317807769` (emperor scorpion from above, tail laid straight) | 26,179 points, 52,362 triangles, 386 KB | 38 | 4 a side + 2 pincers + tail | giant scorpion, giant desert scorpion (`kitDye`), the scorpion swarm's members |
| `spider` | `a_tarantula` | `a_wolf1_down_607008642313` (wolf spider from above) | 24,380 points, 49,668 triangles, 392 KB | 38 | 4 a side (the palps split off and left on the body) | giant spider, cave spider (same portrait), frost spider (`kitDye`, ice, blue eyes), spider broodmother |
| `crab` | `a_crab` | `a_crab2_down_720241732820` (brown crab from above) | 24,855 points, 49,790 triangles, 379 KB | 38 | 4 a side + 2 claws | giant crab |

All three are full image-to-3D kits (no hybrid, no procedural legs).

- **The rigger is `arachrig.py`, not `arig.py`.** `arig.py` is the RS-967 spider trial (never wired) and `irig.py` runs its steps for the kalphite, so it is left as it was. `mob.py rig <name>` goes to `arachrig.py` when the entry's `body` is `arachnid`; its options are the entry's `arach` block. Its docstring lists the steps (frame, straight, mirror, top map, limbs, pincers, tail, abdomen, paint).
- **The idea.** The picture is the creature from straight above with every limb flat and apart (`view: down`, recipes `scorpion`, `tarantula`, `crab` in mob.py). A limb is what is NARROW in the top view: the body is the wide part of the mask's distance map (`coreF`, grown back by `coreGrow`, plus a strip `axisX` half-widths about the middle line), the tail the strip behind `tailAt`, and what is left falls into pieces, one a limb. Per side the pincer first, then the four longest pieces front to back. Each leg gets three bones (knee and ankle at its two sharpest bends, or at `kneeF`/`ankleF` when `bendMin` says it runs straight), a pincer an arm, a hand and a moving finger, the tail six links.
- **Options added while fitting the three** (all in the entry's `arach` block):
  - `levelBody` (on), `levelR`, `pitch`: the body's own line laid level after the frame; the least axis tips when pincers are held up or legs hang. `pitch` adds degrees by hand: the crab's mesh has its legs fanned (front down, rear up) and needed `-10`; judge it in the game's side view, the rigger's own side plot is mirrored.
  - `split` (on), `splitMin` (0.8 body half-widths): limbs that touch at their roots come out as one piece; a piece with a second far end (farther than `splitMin` from the first end's way to the body) is cut into one part an end. The wolf spider's palps joined its front legs and needed `0.5`; `0.45` cut a bent hind leg in two.
  - `leave`: pieces (front first) left on the body by hand. Used for the first tarantula only.
  - `coreGrow`, `axisX`: with the default grown core the body ate the leg bases of the spider (hips far out along the legs); `coreGrow 0, axisX 1.02` for the spider, `coreGrow 1.05` for the crab (0 left a diamond and merged the legs).
  - `eyes`: `[x share of the half-width, back from the nose as a share of the length, size]`, dropped onto the hide from above; the game lights them (`ARK_KIT.eyes`, a portrait's `eyes`).
  - `level` / `levelMax` (1.6): the paint brought to the picture's dark and pale; off for the crab, whose mesh was already darker than the gain could keep without blowing the shell out to orange.
  - `tailRoot`: points ahead of the tail root's blend get no tail weight (they tore when the tail curled).
- **Count the limbs on the view sheet before rigging.** Pixal3D adds and drops limbs: the scorpion meshes came with five or three legs a side until `a_scorp3...769` (the recipe asks for SIX legs, three a side, and the mesh then has four); every tarantula mesh had five long limbs a side (the palps grown into legs); the first wolf spider had five with two overlapping. "Hairy" comes out as shredded cards and a gold hide: ask for short velvet fur. A crab needs "the eyes and the claws at the top of the picture" or it comes out facing down.
- **The game side, `m3dArachKit(o)`** (pack.py `CODE`, between `ARACH-KIT-BEGIN` and `ARACH-KIT-END`; taken first in `m3dArachnid` when `o.mobk` names a loaded kit whose rig has `arach`): the old figure is built once for its animation and size; root > body (the old animation's, old units) > `rig.fix` (the kit's scale). A leg is `hip > up|fe|me > al > [bone a] > kY > kn > [bone b] > aY > an > [bone c] > tip` in the old figure's convention (the old animation turns `hip` and the `up`/`fe`/`me` group); `al` holds the stance (`ARK_KIT.<kind>.femur`), and the knee is bent at build until the foot is on the floor; a leg too short for that drops its upper part a step at a time (`femurMore`). Pincers `g > gr > [arm] > el > [hand] > fh > f1 > un > [finger]` with the finger's hinge laid on the old claw's axis (`ax`: y the scorpion, x the crab) and turned so the old opening opens it. The tail's six joints carry the old sway over a curl of their own (`ARK_KIT.scorpion.tail`). Sized so the posed hide's length is the old figure's (`len`, a portrait's `kitSize`).
- **`ARK_KIT`** holds the per-kind numbers (stance `femur`, belly `clear`, `ankleK`, `kneeMax`, `femurMore`, `clawDrop`, the tail's curl, roughness, the eyes' size and colour) and `dead`.
- **Colour.** `kitDye` (+ `kitDyeK` `{g, lo, hi, keep}`) on a portrait dyes the hide through `mobkArachGeo`: the hide's light and dark are kept and flattened toward the dye (mobFur's dye hardly showed on the dark scorpion). The desert scorpion and the frost spider use it; the frost spider's ice spikes stand on the rig's abdomen (`rig.ab`).
- **Death** is the old figure's `bug` death unchanged (thrown onto its back); `mobkArachDead` (in `m3dRagdollStep`) folds the knees and ankles, sags the pincers and sets the body on the floor by its hide's lowest point. A swarm's dead members lie on their backs through `mobkArachLie` (`mobkSwarmLie`'s first branch; `mobkSwarmLow` rests them on the floor).
- **Sizes** (old | new): scorpion length 1.36 | 1.36, top 0.51 | 0.60 (+17%, the tail's arch), width 0.91 | 1.27 (the pincers held wide); spider length 0.81 | 0.81, top 0.35 | 0.37; crab span 1.25 | 1.28, length 0.70 | 0.72, top 0.26 | 0.49 (a real crab's deep shell and raised claws against the old flat disc on stilts).
- **Still wrong.** The scorpion's mouth parts hang low and carry pure white teeth from the mesh; its front legs are short. The spider's hair is cards: 160 stretched edges standing, more dead, and it is rough close up; its legs take small steps. The crab's fingers are one piece (the claw was meshed closed) and tear a little at the arm's root in the wind-up.
- **Wiring** is `rs983wire.py` (steps `scorpion`, `spider`, `crab`; exact strings, counts asserted). **Checks**: `t_rs983`; probes `t_za` (`ZS` main, head, compare, old, var, dead, walk; `ZK`, `ZP`, `ZV`) writing `shots/za_*.jpg`, `t_zagame` (the kits by you on the land and in a dungeon), `t_zadbg` (stance numbers). The old-figure tests `crab`, `spider`, `scorpion`, `hdbugs` now say they test the stand-in.
