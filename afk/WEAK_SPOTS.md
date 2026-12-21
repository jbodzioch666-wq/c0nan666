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

- **Dwarf Vowblade (`vow`)**: a dark patch on the crown of the head; faint specks on the helm (`vow_helm`). (2026-12-21)
- **Human base body (`base`)**: the cheek repaired by facefix.py is a touch paler than the rest of the face. (2026-12-21)
- **Wood Elf work body (`elfwork`)**: the face is softer than the Stalker's: the mouth slightly smeared, faint grey
  shading on the cheeks, a hard photo edge in side view; the vest's back reads as smeary paint close up. (2026-12-21)
- **Both Wood Elves (`stalker`, `elfwork`)**: faint facets on the cheeks close up. (2026-12-21)
- **Stalker quiver (`stalker_quiver`)**: the fletching looks like white paper strips close up (seen from behind). (2026-12-21)
- **Dwarf Bloodreaver's guard**: the off hand is 0.031 of the height (about 4 cm) off the greataxe's haft while he stands in the
  guard (the other five peoples 0 to 0.002); through the chop it is on it (0.001). (`reaver-chop` notes it, limit 0.04; 2026-12-21)
- **Dwarf and Half-Orc Bloodreaver, the end of the chop**: the off hand and the haft's butt are against the belt, a little into the
  belly (the fist 0.05 of the height behind the body's front, the butt 0.08, by `reaver-chop`'s measure; the other four 0 to 0.013):
  DC3D's blow ends with the fists 0.11-0.14 before the hip joints and these two bodies are deep there. (2026-12-21)
- **Tiefling Hexbinder (`hex`) and work body (`tfwork`)**: the hands are a lighter, more orange red than the face;
  tfwork keeps a small grey patch at the centre of the nape (texfix `--pale` took the rest). (2026-12-21)
- **Tiefling face (`hex`)**: the skin reads grainy and shiny on the forehead and cheeks close up (the red skin edit's
  photo noise and the flattened normals); the grimoire in idle reads as a pale box with red smears from the game's
  camera distance. (2026-12-21, review)
- **Hexbinder grimoire (`hex_grimoire`)**: the uvs are a patchwork (the remeshed block), so close up the cover shows
  small pale flecks along the seams and the iron corners read as pale gold. (2026-12-21)
- **Hexbinder wand (`hex_wand`)**: the violet cord is still bright (a strong purple next to the dark wood); in the
  death fall it drops from the hand with DC3D's weapon frame (as other weapons do) while the book stays in the hand.
  (2026-12-21)
- **No hood for the Hexbinder**: a hood over the ram's horns was not tried (the horns curl over the ears); the set has
  no helm, so a worn head item does not show on the hex body. (2026-12-21)
- **Half-Orc tusks (`reaver`, `orcwork`)**: TRELLIS made them long spikes; `tuskfix.py` pressed them back to short
  ivory nubs at the corners of the mouth. The reaver's still reach the chin line and read a little long close up;
  orcwork's mouth is a pressed-flat muzzle with pale lumpy bits (the tusks and lip melted together) and looks wrong
  side-on. A fresh FLUX picture with the mouth shut and the tusks smaller would be the real fix. (2026-12-21)
- **Half-Orc heads**: the topknot is jaggy (thin geometry); a dark smear along the side of the head by the ear; a
  pale patch on the crown of the reaver. (2026-12-21)
- **Bloodreaver fur mantle**: its back renders near-white in the key light (the texture is ~105 grey after
  `furfix.py`; it reads as pale snow-coloured fur from behind), and the fur is smooth lumps, not strands. (2026-12-21)
- **Half-Orc skin**: `skinfix.py` gave the arms and hands the face's grey-green, but the bake's tan still shows in
  creases; the skin reads more grey-olive than green in warm light. (2026-12-21)
- **Greataxe (`reaver_axe`)**: the head was darkened by hand (the bake made the iron pale); the haft has pale flecks
  from the bake; the back spike is a blunt block. In the death fall the axe drops with DC3D's weapon frame. (2026-12-21)
- **Bloodreaver helm**: none (every FLUX picture closed over the face); a worn head item does not show on the
  reaver body. (2026-12-21)
- **Halfling Cutpurse body (`purse`)**: the uv atlas came out as confetti (many tiny islands), so the trousers, boots and
  cloak are softer than other bodies'; the back of the hair was grey-green with a pale crown (`hairfix.py` made it brown,
  it still reads a little olive under the forest light, and it is lumpy curls, not strands). (2026-12-21)
- **Halfling work body (`hlwork`)**: a pale patch on the right shoulder (the bake's backdrop; `bgfix` took most of it).
  The face is a decent adult face, but the head is large for the body: in a wide shot both Halflings can read a little
  child-like. (2026-12-21)
- **Cutpurse blades**: the dagger's tier tint is weak (the bake left little steel: metal share 0.31); the dirk is held
  as DC3D holds its off-hand blade (point up and slightly back, not a reverse grip); no hood (TRELLIS was run on a hood
  picture, hb7_hood_7502, but the cloak's own hood already lies on the shoulders and the pictures had neck capes: not used, a worn head item does not show on the purse body). (2026-12-21)
- **Gnome hair (`pyro`, `gnwork`)**: the white hair reads as smooth bright lumps from behind (a plaster-white cap with a few
  streaks, not strands); `hairfix.py` took its cold blue-white cast, not the shape. (2026-12-21)
- **Gnome work body (`gnwork`)**: the back of the waistcoat reads blocky and blotched close up (the bake's own colours
  behind, where the photo did not reach). (2026-12-21)
- **Gnome Pyromancer body (`pyro`)**: `UVSMOOTH=8` gave the robe big uv islands, but a band of tiny islands is left along
  two edges of the atlas (the ragged hem and the fringe): those bits are soft; the charred hem is smooth geometry with the
  fringe painted on. (2026-12-21)
- **Pyromancer staff (`pyro_staff`)**: the iron claws came out pale grey (the bake's gain), not blackened iron. (2026-12-21)
- **Pyromancer censer (`pyro_censer`)**: the chain is a single lumpy rod (TRELLIS), its uvs confetti; the brass counts
  as metal, so the tier tint colours it (copper tier: reddish brass). (2026-12-21)
- **No hood for the Pyromancer**: none was made; a worn head item does not show on the pyro body. (2026-12-21)

- **Dragonborn: the crest is lumpy from behind** (lantern, dbwork): TRELLIS made the bony spines as rounded knobs on the
  back of the head and neck; seen from behind it reads as warts more than a crest. scalefix only fixed its colour. (2026-12-21)

- **Work benches on short heroes**: at the high tables (alchemy, tailoring) a Gnome's or a Halfling's face is half behind the
  table top and what stands on it; only the brazier has a step. The leather apron's neck loop stands up behind a
  kneeling short hero's head. (2026-12-21)
- **The Dragonborn's brim hat**: the crest is under the crown, but the snout's tip just touches the brim's edge from below
  when the head is bowed. (2026-12-21)
- **The Halfling's dirk in the death fall** dips up to 1 cm into the floor on some falls (it stays rigid in the hand; nothing
  rests it as the censer is). (2026-12-21)

## Shared with Depthcrawl (fix in depthcrawl.html, then regenerate m3d.js)

- **Kit monsters' off hand leaves the grip at the top of a two-handed wind-up** (open, both games, 2026-12-21): the orc's is up to
  0.076 of its height off the shaft, the frost giant's 0.066, the lizardfolk chieftain's 0.03 (`t_zchop2`'s gap; the hero looks stay
  under 0.03 but the Dwarf's greatsword, 0.036). As before RS-986.
- **The two-handed spear thrust ends in the floor** (open, both games, 2026-12-21): `thrust2` points down; a Dwarf's spearhead is
  0.016 of the height under the floor at the end of the thrust (`t_zchop2` tipLow). Not touched in RS-986.
- **Depthcrawl tests that fail without being on its known list** (2026-12-21): `rs438` and `rs964` fail on RS-985 and RS-987 alike;
  `deaths`, `rs710` and `rs984` fail now and then under `--jobs=2` and pass alone; the kit tests (rs962 to rs983) need `models/*.js`
  as LF in the working tree (a fresh checkout gives CRLF).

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
