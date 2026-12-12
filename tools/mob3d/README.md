# tools/mob3d: monsters by image-to-3D

Each monster is painted by FLUX in an A-pose, made solid by Pixal3D and rigged as **one skinned mesh** on the game's humanoid rig
(`skfKit`, the way Orcus, the mind flayer and the tiefling townsfolk are). The goblin (RS-956) was the first.

| File | What it does |
|---|---|
| `mobs.json` | One entry per creature: the FLUX description, the kit name, rig options, joint overrides |
| `mob.py` | The driver: `gen`, `pick`, `to3d`, `rig`, `pack` |
| `rig.py` | Blender: finds the joints from the mesh, weights, swings the arms down, exports `out/<name>.json` and check renders |
| `pack.py` | Writes the kits into `depthcrawl.html` between `MOBK-BEGIN` and `MOBK-END` (in place, CRLF kept, idempotent) |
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
6. Pack it into the game and point its portrait at it (`MONSTER_PORTRAITS` in depthcrawl.html):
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
  smoothed over the surface but never across arm-to-trunk or leg-to-leg edges, and triangles bridging those are cut; crumbs dropped;
- **skin class** (for recolouring): the forearms' chromaticity, cleaned by neighbour majority, dark creases filled (eyes and teeth kept);
- **arms swung down** to hang `armDeg` out from the body with these same weights (the game's poses swing them from hanging);
- **colour from the picture** (`project`): Pixal3D's own vertex paint comes out brown (its texture decoder loses greens; the glb has
  plain byte vertex colours, no texture - not a colour-space problem), so the FLUX picture is projected onto the front of the mesh:
  fitted by the foreground silhouette's box, then scale, aspect and shift by overlap (IoU, ~0.83 for the goblin), then a coarse
  optical flow per 64 px block (Pixal3D's brightness against the picture's), then the head moved and scaled so the yellow eyes land on
  the picture's. Front-facing, unhidden vertices take the picture's colour; the rest are filled from their coloured neighbours across
  the surface, blending toward their colour group's mean the further round the back they lie; Pixal3D's own fine brightness is kept
  as detail (wrinkles). `out/<name>_proj.png` shows the fit (green coloured from the picture, red filled). `"project": false` in the
  rig options turns it off;
- **right hand closed** (`curl`, default 2.6 rad, knuckles at `knuckle` 0.42 of the hand): the fingers turned toward the palm in a
  spiral; the fist's middle goes into the rig as `grip`, and the game puts the weapon there. `"curl": 0` leaves it open.

In the game (hooks written by `pack.py`): a kit figure's weapon sits at `rig.grip`, its shield is strapped nearer the wrist and its
left hand folds at the wrist behind a raised shield (`r.mobk` in `m3dPoseHumanoid`).

Overrides in `mobs.json` `over`: any of `sh el wr tip hip knee ank toe` (right side, mirrored) or `neck crown pelvis waist`,
as a height (number), `[x, y, z]`, or `{ "x": ... }`, in the imported model's units (z up, -y front).

## Size

A 30k-face kit packs to about 0.28 MB (the JSON kits are 0.45 MB): triangles in Morton order, vertices by first use, high-water
index codes, 12-bit delta positions, planar attributes, one raw deflate. The html must stay under 32 MiB, so ~25 more kits fit at
this size; drop `faces` to 20000 for small creatures if room runs short.
