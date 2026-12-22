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

- **Half-Orcs and Halflings remade (9d0b72c, 2026-12-21)**: the tusks, mouths, hair, skin, mantle, greataxe, confetti
  atlas, proportions and blades of the old list are gone. What is left of them, all small:
  - *The mantle* has painted strands and their relief, no strand geometry: its outline is smooth from close by, and a smooth band runs over
    the collar behind the neck (no picture sees it).
  - *Sides of the clothes* (between the front and the back picture: the vests' and sleeves' sides) are filled from their neighbours: a soft
    seam down the shoulder close up.
- Half-Orc: the fur mantle covers the Bloodreaver's nape, so most of the braids lie on the fur and only their ends show from behind; his hair is solid locks, without the sheet's loose hairs.
- Half-Orc: from behind, dark hair-coloured patches on the shaved skull just under the hairline; a small dark point under the lower lip in exact profile; the ear's notch is a painted line, not a cut.
- Half-Orc work body: grey-green blotches on the shirt collar's sides (from round 1), a ragged dark edge where the collar meets the neck.
- Shieldwarden's helm on a Wood Elf: the eye slit shows brow and cheek rather than the eyes from some angles; hair stands out under its back edge.
- Shieldwarden's body (`warden`): two dark holes behind the pauldrons, on both sides of the back collar (the cape covers part of them), and a small nick in the red cloth under the collar.
- Dwarf (`vow`, `dwork`): a step at the crown where his own smooth front hair meets the long hair behind (from the side); pale linen patches on dwork's braids by the collar; under a helm the hair comes out as straight
  strands for a few centimetres; one lock pokes through the Vowblade's helm over the ear.
- Tiefling: a fine dark crack on the neck under the ear, dark specks on tfwork's collar behind, small dark notches in the horns, the wool behind hex's neck torn at the edge.
- Human: a pale dent in the beard by each mouth corner; the shirt collar's edge a little ragged; his nose tip square in hard light from above.
- `hdet/heads.sh` and `run.sh` were written from steps run by hand; only `bash -n` was run on them.
- *reaver_helm*: the fur band has a step before each ear, where the brow roll of the first cap ended; its strands are paint and relief, the outline is smooth.
- *purse_helm*: stands a finger off the cheeks (a stiff cap, not soft leather); its lower edge is cut straight, without a seam.
- *pyro_helm*: a soft point on top; the opening hangs a little lower on the hero's right; the cheeks end in a slightly uneven line at the opening.
- *hex_helm*: the veil is laid on the head once, it does not swing; on wide-eared heads (Gnome, Half-Orc) it widens over the ears; its corners stand off the Tiefling's and the Wood Elf's hair.
- *Dwarf under the coif or the hood*: two torn flaps of the vest (dwork's own, else under his hair) stand up beside the hem.
- *All four*: rigid; in the death fall they lie with the head.
- **No helm for the Lanternbearer** (`lantern`): the only class whose worn head piece does not show (being made, 2026-12-22).
- *Lanternbearer's collar*: what one sees beside the neck is now a plain brown inside; the collar itself is still crumpled.
- *dbwork's collar corner*: not touched (a repair would have re-encoded the body's texture).
- Wood Elf: hair still solid locks without the sheet's loose hairs, a shade darker than drawn; two dark ends of the side hair from behind; a tiny speck past her left brow; the ears' inside a little blotched.
- `stalker`: tooling and hem vines softer than drawn; a soft blurred stripe down flank and thigh where no picture sees squarely, with a few green spots on belt and pouch.
- `elfwork`: a few skin-coloured flecks low in the shirt's V.
- `stalker_bow`: the string lighter than drawn. The strap has no buckle.
- `stalker_cloak`: hangs to the top of the boots; a hem corner can still fold over in a quick turn. A thin line of the Dwarf's hair may show between hood and mantle.
- `stalker_bow` in the death fall: now and then (1 of 25 falls) it comes to rest standing on its narrow edge, 30 cm high, not flat (DC3D's box for a dropped thing). (2026-12-22)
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
  - *Lanternbearer*: the steel collar behind the neck is crumpled; a few small tears at the skirt's left hem (TRELLIS); the hip lantern is soft.
  - *dbwork's collar*: a ragged corner at the back right and a small brown smudge in its middle.
  - *lantern_mace*: seven standing blades, but on a round core (TRELLIS and FLUX both fill the middle): heavier than a real flanged mace.
  - *lantern_relic*: the pendulum tips it as one piece with its handle; the hand does not close on the grip (every body's open hands).
- `hlwork`'s left hand is read as one mitt (fingers bent together). In gnwork the ring and little finger are grown together (art).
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
