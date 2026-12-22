# Depthcrawl AFK: weak spots to fix later

The user asked (2026-12-21) to keep every known weak spot here so they can be fixed. Add each one as it is
found (builders too: list what you saw in your report and here), with the date and where it shows; strike it
through or delete it when fixed, naming the commit.

**Fixing them (the user, 2026-12-21):** the user has said to fix them: the shared ones in Depthcrawl RS-985, the code and
screen ones in 68f8f64 (below, deleted from the list), the art ones (textures, meshes, new hoods and helms) next.
When they are fixed, each is fixed in both games: AFK and Depthcrawl. A flaw in shared code (DC3D, m3d.js, the
models) is fixed in depthcrawl.html as a release, then m3d.js is regenerated here; a flaw that shows in both games is
fixed in each; an AFK-only flaw is checked for in Depthcrawl too.

## Hero bodies and gear (body3d.js, afk/art/heroes)

- **Human base body (`base`)**: the cheek repaired by facefix.py is a touch paler than the rest of the face. (2026-12-21)
- **Tiefling Hexbinder (`hex`) and work body (`tfwork`)**: the hands are a lighter, more orange red than the face;
  tfwork keeps a small grey patch at the centre of the nape (texfix `--pale` took the rest). (2026-12-21)
- **Tiefling face (`hex`)**: the skin reads grainy and shiny on the forehead and cheeks close up (the red skin edit's
  photo noise and the flattened normals); the grimoire in idle reads as a pale box with red smears from the game's
  camera distance. (2026-12-21, review)
- **No hood for the Hexbinder**: a hood over the ram's horns was not tried (the horns curl over the ears); the set has
  no helm, so a worn head item does not show on the hex body. (2026-12-21)
- **Half-Orcs and Halflings remade (9d0b72c, 2026-12-21)**: the tusks, mouths, hair, skin, mantle, greataxe, confetti
  atlas, proportions and blades of the old list are gone. What is left of them, all small:
  - *The mantle* has painted strands and their relief, no strand geometry: its outline is smooth from close by, and a smooth band runs over
    the collar behind the neck (no picture sees it).
  - *Sides of the clothes* (between the front and the back picture: the vests' and sleeves' sides) are filled from their neighbours: a soft
    seam down the shoulder close up.
  - *No Bloodreaver helm, no Cutpurse hood* (a worn head item does not show on `reaver` and `purse`): a later round. In the death fall the
    greataxe drops with DC3D's weapon frame; the dirk is held point up, as DC3D holds its off-hand blade.
- Half-Orc: the fur mantle covers the Bloodreaver's nape, so most of the braids lie on the fur and only their ends show from behind; his hair is solid locks, without the sheet's loose hairs.
- Half-Orc: from behind, dark hair-coloured patches on the shaved skull just under the hairline; a small dark point under the lower lip in exact profile; the ear's notch is a painted line, not a cut.
- Half-Orc work body: grey-green blotches on the shirt collar's sides (from round 1), a ragged dark edge where the collar meets the neck.
- Wood Elf: hairis solid locks, darker than the sheet's and without its loose hairs; leaves are soft-edged, the acorns small and dark. A torn speck past her left brow; her right cheek's marking fainter than the left's.
- Wood Elf: small dark ends where the side hair stops, seen from behind; the ears' inside a little blotched.
- `elfwork`: a ragged edge where the shirt's collar meets the neck, and a thin line down the throat.
- `stalker`: the leather's tooling and the hem's vines softer than drawn; grey-blue tint on the sides (no picture sees them squarely).
- `stalker_bow`: the brass plates and tips are dark bronze, not the sheet's bright gold; its string is drawn lighter than the sheet's. `stalker_quiver`: no carrying strap (it would hang free in the air).
- `stalker_cloak`: the inside goes nearly black in shadow, and a hem corner can fold over in a quick turn; shorter than the sheet's (mid-calf), open wide so both arms are free.
- Dwarf Stalker, hood up: a tuft of his long hair shows over the mantle behind the hood. Tiefling: the raised hood covers the horns whole. Dragonborn: spines can prick through the raised hood's side.
- Shieldwarden's helm on a Wood Elf: the eye slit shows brow and cheek rather than the eyes from some angles; hair stands out under its back edge.
- `stalker_bow` in the death fall: now and then (1 of 25 falls) it comes to rest standing on its narrow edge, 30 cm high, not flat (DC3D's box for a dropped thing). (2026-12-22)
- Wood Elf Stalker (review): from the side the quiver stands about a hand's breadth off the back over the cloak; the whole armour is darker and greyer than the sheet's warm leather.
- Dwarf (`vow`, `dwork`): the long hair from behind is flat straight streaks with a seam across the crown, a dent on dwork (being remade).
- Human: `base` (brown hair, beard) and `warden` (nearly bald) are two men; one man, the brown-haired one, is being made.
- Depthcrawl (shared): the plain arrow's fletching is two white squares close up (AFK's Stalker has its own arrow now).
- **Gnomes and Dragonborn remade (art round 2, 2026-12-21)**: the plaster hair, the blotched waistcoat, the confetti atlas, the pale claws and
  ferrule, the lumpy chain, the tinted brass, the warts and the grey patches of the old list are gone. What is left of them, all small:
  - *Gnome hair*: strands from every side, but combed close and dense: from the game's distance the back reads as one smooth silver cap, and the
    dark forest's rim light turns it a little green-grey. The nape's tips are a thick rolled edge, not loose hairs.
  - *Gnome beard and cheeks*: the jaw's underside keeps a few pale flecks where the front picture ends; the brows and the folds beside the nose are painted
    dark, so under the forest's light the face looks harsher than its picture; one small grey-blue smudge on the right of the neck.
  - *Pyromancer collar*: a small grey patch at the back of the collar's right corner; the sleeves' and the mantle's sides have soft black smears on the
    red (no picture sees them).
  - *Shaded sides of the clothes* (gnwork, dbwork: trousers and shirt sleeves from the side): darker patches where the front and the back picture meet.
  - *Dragonborn crest*: three rows of spines, not one line; the face is broader than the old one and its mouth line reads as a slight smile; the head's
    scales are olive brown next to the red-brown hands and forearms.
  - *Lanternbearer*: the steel collar behind the neck is crumpled, with two gaps beside the neck one can look through from close behind; a few small tears at the skirt's left hem (TRELLIS); the hip lantern is soft.
  - *dbwork's collar*: a ragged corner at the back right and a small brown smudge in its middle.
  - *lantern_mace*: seven standing blades, but on a round core (TRELLIS and FLUX both fill the middle): heavier than a real flanged mace.
  - *lantern_relic*: the pendulum tips it as one piece with its handle; the hand does not close on the grip (every body's open hands).
- **No hood for the Pyromancer**: none was made; a worn head item does not show on the pyro body: a later round. (2026-12-21)
- **Hands of the bodies made before art round 3** (`base`, `tfwork`: no thumb to be found, clenched lumps): left as their mesh has them, the handle put
  through the fist; `warden` and `hlwork`'s left hand are read as one mitt (fingers bent together; the thumb stands off thick or thin handles). Only a new mesh
  helps. In the new gnwork the ring and little finger are grown together (art).
- **Thick handles**: the Vowblade's hammer (about 6 cm through) and the staff are more than the short hands go round: the fingers lie on the side of them.
- **Forearm in a line with the tool** (orc at the chop's end in woodcutting, a Halfling skinning): for some frames of the stroke the wrist does not bend far enough and
  the handle lies aslant in the fist (up to about 60-100 degrees off for a few frames; most of the stroke 0).
- **Waist at the table's edge**: a Halfling's or Gnome's apron still touches the table top a little.
- **The bare left hand on the bench** lies on slightly curled fingers, 1-3 cm over the board; there is no cloth, plank or hide under it. The needle is hard to see in the fist.
- **Mending Light's words** (screen): the spell's name and "Mending Light +53" float over the hero at once, one over the other. (2026-12-22)
- **Leather apron**: flat facets at its hips; its side corners stand off the hip a little from behind.

## Shared with Depthcrawl (fix in depthcrawl.html, then regenerate m3d.js)

- **Depthcrawl tests that fail without being on its known list** (2026-12-21): `rs438` and `rs964` fail on RS-985 and RS-987 alike;
  `deaths`, `rs710` and `rs984` fail now and then under `--jobs=2` and pass alone; the kit tests (rs962 to rs983) need `models/*.js`
  as LF in the working tree (a fresh checkout gives CRLF).

- **The death knight kit** (both games, 2026-12-22): the shins are sculpted open at the back: once the cloth cape lies away from them a
  hollow or thin strips show from behind (a cure needs the kit remade with closed legs); in the walk the back foot shows through the cape; its forearm turns 0.629 rad in 1%
  of the cleave (rs989's limit 0.63: no margin).
- **Kit monsters' open fingers** (both games, 2026-12-22): the hands lie on the shaft or hilt without closing.
- Fixed in Depthcrawl RS-988 (c09fa1e), RS-989 (a0bf28f) and RS-990 (9c50bba), m3d.js regenerated here 2026-12-22: the off hand on the grip through every two-handed
  wind-up, the spear thrust level at the foe, a burning shader flame on braziers and candles, greatsword fists before the body, wind-ups with the face clear, the death
  knight's cape as cloth.
- Fixed in Depthcrawl RS-986 (404e4fb) and RS-987 (1b62b04), m3d.js regenerated here the same day: **the two-handed chop went
  through the body** (`chop2`, and the greatsword's `cleave2`, ended with the weapon arm straight down at the hip and the
  follow-through carried both fists and the shaft through the pelvis: up to 0.2-0.3 of the height behind the body's front on dwarves,
  orcs and giants, now 0 on every hero look and kit monster measured; here body3d's `stance` also left the guard's turn on the weapon
  shoulder through the blow, fixed with it); **a bow dropped after a shot lay on an invisible box** (the hidden drawn string and
  arrow were counted in the box: `m3dRbSeen` counts what is drawn; the Stalker's bow rests 1.7 cm over the floor, it was up to 9);
  and a bow dropped in the middle of a draw kept its string drawn and the arrow on it (20 cm up here): the string is let go.

- Fixed in Depthcrawl RS-985 (84c3f58), all three below: the wyrm's tears were on the back spines behind the head, not
  at the antlers (stretched edges 184 / 464 / 316 standing / wind-up / strike, now 20 / 2 / 0; rs978's limits back);
  `snakesize` was a stale test (the ogre has stood 1.07 since RS-957, the test wanted 1.2); the tail lies on the floor.
- ~~**Forest wyrm after RS-984**~~: the neck's new twist raised the stretched-edge count at the head-joint bones under
  the antlers (test rs978 limits moved); close shots showed no tear but the antler joint was not checked up close. (2026-12-21)
- ~~**Depthcrawl test `snakesize`**~~ fails on HEAD (an older failure about tall creatures' sizing, not from RS-984). (2026-12-21)
- ~~**DC3D's Dragonborn tail props a fallen body up**~~ (2026-12-21): DC3D builds the Dragonborn with a tail outside the death
  ragdoll's chain; after the fall the chain's joints lie on the floor but the whole figure is lifted about 0.6 m (torso at
  0.74-0.82 m against a Human's 0.12-0.19 m; `m3dLiftNeed` raises a ragdoll by its lowest drawn mesh), so the corpse floats.
  It happens with DC3D's own figure (`AFKBody.pick` swapped out) as with the lantern and dbwork bodies (DC3D's hidden meshes
  still count: they are on layer 31, not invisible). A fix belongs in depthcrawl.html (the tail into the ragdoll, or left out
  of the lift); not worked round here.

## Screen

(Nothing open.)

## Not built yet (follow-ups already planned)

- Realistic bodies: all eight classes and all eight races are done (the Dragonborn Lanternbearer and the Dragonborn work
  body 2026-12-21, the last). DC3D's figure is now only the fallback when `AFKBody.pick` gives nothing.
- Realm pages have no 3D; the Exchange's mounts and wolf coats are kept but not shown in the scene.
- Most v2 icons are missing from `afk/icons/` (tiles fall back to initials).
- A 3D house; the quest tracker could list a second quest.

## Housekeeping

- The empty folder `C:\Users\c0nan\c0nan666-idle` (old Idle worktree) could not be removed: a program holds it open.
