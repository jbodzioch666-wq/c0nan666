# The kit monsters' hands (RS-991)

The image-to-3D kits (`models/<kit>.js`) come with half-open hands. What each hand holds is closed here, once, outside the game; the game only gets where the skin's points end up (`MOBK_HANDS` in depthcrawl.html, read by `mobkHands`, worn by `mobkFists`).

`bash tools/mob3d/hands/make.sh [kits...]` does it all: `geo.json` (the held things in the hand's frame, from the game itself: `t_zkithands` with `ZGEO`), `bake.js` (every hand solved: `hands.json`), `pack.js` (`table.txt`), `table.py` (into depthcrawl.html). Its own files go to `work/` (not in git).

**Run it again when a kit file is made anew** (or its weapon, grip or scale changes). Each entry carries a hash of the points it moves; a kit file it was not made for keeps its hands as packed, with a warning in the console, and `t_rs991` fails.

- `labels.js`: which of the found finger tips are the thumb and the fingers, read off a sheet by eye. A new kit needs a line here (`hand.js` finds the tips). A kit without a line is left as it is (the stone golem: its hands are lumps).
- `prep.js` `OVR`: what was set by hand for a kit and side (0 right, 1 left): `g` how far out along the fingers the handle lies (in palm widths), `mitt` the fingers bent as one (hands whose fingers have grown together), `fl` finger length, `bn` how the points are dealt out to the fingers, `drop` a finger left out.
- `bake.js` `LEAVE`: right hands the kit file holds better than the bake does (goblin, ogre, hill giant).
- `open.json`: the hands as they were before `rig.py` curled them, which is what is bent here. For a new or remade kit: run `rig.py` with the kit's `rig.curl` set to 0 in a copy of `tools/mob3d` (Blender), then `node open_make.js <that copy's out folder> <kit>`.
- `turn` (`grip.js`): the forearm rolled and the wrist bent so that the handle runs across the palm; `seat` / `along`: where it lies; `solve.js`: the fingers and the thumb.
- `hands3d.js` is a copy of Depthcrawl AFK's `afk/src/hands3d.js` (its vector helpers and hand frame).
- Look at the result: `node look.js <name> <regex over "kit|side|weapon">` (sheets in `work/`), and in the game `ZSHOT=<dir>` with `t_zkithands` (every armed figure, both hands from three sides) and `t_zkithands2` (a blow, moment by moment).
