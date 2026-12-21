# Depthcrawl AFK: weak spots to fix later

The user asked (2026-12-21) to keep every known weak spot here so they can be fixed later. Add each one as it is
found (builders too: list what you saw in your report and here), with the date and where it shows; strike it
through or delete it when fixed, naming the commit.

**Fixing them (the user, 2026-12-21):** not yet: they are collected for now and fixed later, when the user says.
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
- **Stalker death fall**: the bow stays standing upright beside the body (DC3D's bow pivot), not lying on the ground.
  Shared with Depthcrawl's bow: fix at the source if it is DC3D's. (2026-12-21)
- **Tiefling Hexbinder (`hex`) and work body (`tfwork`)**: the hands are a lighter, more orange red than the face;
  tfwork keeps a small grey patch at the centre of the nape (texfix `--pale` took the rest); the coat's hem is smooth
  under the skirt weights and does not swing. (2026-12-21)
- **Tiefling face (`hex`)**: the skin reads grainy and shiny on the forehead and cheeks close up (the red skin edit's
  photo noise and the flattened normals); the grimoire in idle reads as a pale box with red smears from the game's
  camera distance. (2026-12-21, review)
- **Hexbinder grimoire (`hex_grimoire`)**: the uvs are a patchwork (the remeshed block), so close up the cover shows
  small pale flecks along the seams and the iron corners read as pale gold; held by the fist on the cover's side, the
  fingers sit on the cover rather than round the spine. In a cast DC3D raises the arm to read: the shut book is held up
  as if read. (2026-12-21)
- **Hexbinder wand (`hex_wand`)**: the violet cord is still bright (a strong purple next to the dark wood); in the
  death fall it drops from the hand with DC3D's weapon frame (as other weapons do) while the book stays in the hand.
  (2026-12-21)
- **No hood for the Hexbinder**: a hood over the ram's horns was not tried (the horns curl over the ears); the set has
  no helm, so a worn head item does not show on the hex body. (2026-12-21)
- **Code tidy**: `AFKBody` still carries a debug field `B.quiverFit`. (2026-12-21)
- **New-game screen**: a probe's click on the class rows was once blocked by a canvas over them; check whether a
  portrait canvas can cover the rows. (2026-12-21)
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
- **Half-Orc work body**: the DC3D-shaped warden helm on orcwork (a Half-Orc Shieldwarden) shows the tusks through
  the visor gap. (2026-12-21)
- **Greataxe (`reaver_axe`)**: the head was darkened by hand (the bake made the iron pale); the haft has pale flecks
  from the bake; the back spike is a blunt block. The left hand sits 3-5 cm off the haft (DC3D's off-hand IK over
  the chop), the fingers not closed round it; in idle the haft stands upright in front of the face in a straight-on
  view. A Human / Wood Elf / Tiefling Bloodreaver at some moments of the walk-in holds the left hand out in front
  (DC3D's grip2 pose with their arm lengths). In the death fall the axe drops with DC3D's weapon frame. (2026-12-21)
- **Bloodreaver helm**: none (every FLUX picture closed over the face); a worn head item does not show on the
  reaver body. (2026-12-21)

## Shared with Depthcrawl (fix in depthcrawl.html, then regenerate m3d.js)

- **Forest wyrm after RS-984**: the neck's new twist raised the stretched-edge count at the head-joint bones under
  the antlers (test rs978 limits moved); close shots showed no tear but the antler joint was not checked up close. (2026-12-21)
- **Depthcrawl test `snakesize`** fails on HEAD (an older failure about tall creatures' sizing, not from RS-984). (2026-12-21)

## Not built yet (follow-ups already planned)

- Realistic bodies for the remaining classes: Halfling Cutpurse, Gnome Pyromancer, Dragonborn Lanternbearer, and each
  race's work body (the Tiefling Hexbinder and Tiefling work body done 2026-12-21; the Half-Orc Bloodreaver and Half-Orc
  work body done 2026-12-21). Until then those pairs use DC3D's figure.
- Realm pages have no 3D; the Exchange's mounts and wolf coats are kept but not shown in the scene.
- Most v2 icons are missing from `afk/icons/` (tiles fall back to initials).
- A 3D house; the quest tracker could list a second quest.

## Housekeeping

- The empty folder `C:\Users\c0nan\c0nan666-idle` (old Idle worktree) could not be removed: a program holds it open.
