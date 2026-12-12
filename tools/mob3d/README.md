# tools/mob3d: monsters by image-to-3D

Each monster is painted by FLUX in an A-pose, made solid by Pixal3D and rigged as **one skinned mesh** on the game's humanoid rig
(`skfKit`, the way Orcus, the mind flayer and the tiefling townsfolk are). The goblin (RS-956) was the first; the kobold, orc, hobgoblin,
bugbear, gnoll, ogre and troll (RS-957) followed.

| File | What it does |
|---|---|
| `mobs.json` | One entry per creature: the FLUX description, the kit name, rig options, joint overrides |
| `mob.py` | The driver: `gen`, `pick`, `to3d`, `rig`, `pack` |
| `rig.py` | Blender: finds the joints from the mesh, weights, swings the arms down, exports `out/<name>.json` and check renders |
| `pack.py` | Writes each kit to `models/<kit>.js` (repo root, beside the html) and the list of kits into `depthcrawl.html` between `MOBK-BEGIN` and `MOBK-END` (in place, CRLF kept, idempotent) |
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
- `pack.py --list` only rewrites the html's block and `MOBK_LIST` from what is in `models/`; `--drop=<kit>` deletes the file.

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

## Size

A 30k-face kit packs to about 0.28 MB (the JSON kits are 0.45 MB): triangles in Morton order, vertices by first use, high-water
index codes, 12-bit delta positions, planar attributes, one raw deflate. Since RS-959 the kits are side files (above), so their number
no longer counts against the html's 32 MiB; each is only fetched when a creature that wears it is about.
