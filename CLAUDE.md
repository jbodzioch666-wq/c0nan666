# Depthcrawl

A RuneScape-flavoured roguelike in one file, `depthcrawl.html`. It uses three.js 0.159.0 from a CDN, and everything else is inline. The other files are:

- `CHANGELOG.md`: player-facing patch notes, newest first.
- `IDEAS.md`: the backlog.
- `tools/build-itch.sh`: builds the itch.io zip into `dist/`, which is gitignored.
- `tools/itch-art/make.sh`: makes the itch.io page art (cover, banner, page background, embed background) from in-game scenes into `dist/itch-art/out`. About a minute on the GPU, in a window (`SOFT=1` for software rendering, far slower). The world is fixed by `ART_SEED`, but the scenes depend on the world, so check the shots.
- `tools/tests/`: Playwright browser tests. See `tools/tests/README.md`.
- `tools/sim/`: balance simulators that drive the game's own code in a browser (`node tools/sim/run.js combat gather produce economy gear world` on the GPU, `--soft` only where there is none; same harness and `THREE_JS` as the tests; `world` compares the sizes' land, towns, sites, walking distances, roamers and how crowded the sites are; `mobs` fights same-level monsters in plain, found and farmed loot-system gear, and `MOB_K='{...}'` tries other `MON_LOOT` curves; `loot` rolls the affix table; `raid` fights a castle raid's waves). The node process can linger after a sim prints `DONE`: send the output to a file and stop it once `DONE` shows. Run them before and after touching xp rates, drops, prices or world layout, and quote the numbers in the changelog.

## Model choice

The user wants to know when a request deserves Fable 5.2 instead of the default Opus 5.5. At the start of any request, say so in one line if it does, before starting the work. Fable fits:
- hard bugs whose cause is unknown, especially ones that span distant systems (freezes, save loading, rendering);
- system rewrites, such as world generation, combat, save format or a renderer performance pass;
- balance passes across many skills, using `tools/sim`;
- rigging new body kinds for the creature models (`tools/mob3d`: the people's, quadruped, serpent, wing, flipper and arachnid riggers): the user asked for rigging on Fable (2026-12-15), so pass `model: "fable"` to a builder doing it;
- audits of many releases before a merge to `main`.
Ordinary feature releases and small edits stay on Opus. If you are already running as Fable on a request that doesn't need it, say that too.

## Branches

- Work **only** on `claude/depthcrawl-runescape`. Commit and push there, even if the session names a different branch.
- Leave `main`, `claude/depthcrawl-modern-graphics-qo0xgf` and pull request #1 alone.
- Update `main` only when the user asks. It is then a fast-forward to the runescape branch.

## Every change ships as a release

1. Make the change. Add or extend a test in `tools/tests/` that covers it.
2. Run the tests for the area you touched, plus `boot` (see Testing below).
3. Run the checks:
   - Syntax: pull the largest `<script>` block out to a temp file and run `node --check` on it.
   - ASCII: `LC_ALL=C grep -c -P '[^\x00-\x7F]' depthcrawl.html` must print 0. Use HTML entities (`&times;`, `&middot;`) instead of raw symbols. `CHANGELOG.md` may contain non-ASCII.
4. Bump `const GAME_VERSION = 'rs-NNN';` in `depthcrawl.html` by one.
5. Add a `## RS-NNN - Title` entry at the top of `CHANGELOG.md`. Write it for players: what changed and why, in short bold-led bullets.
6. Commit with a message starting `RS-NNN: ...`, then `git push -u origin claude/depthcrawl-runescape`.
7. Run `bash tools/build-itch.sh`. It writes `dist/depthcrawl-rs-NNN-itch.zip`.
8. Publish `depthcrawl.html` to the existing artifact https://claude.ai/artifact/HbAcDu7KguzBDBaXMuopFz with a short label. Always use that URL; never create a new artifact. The artifact declares the `downloads` capability (RS-152, for the export-save prompt); leave `capabilities` out when publishing so it stays.
9. Post the playable link https://claude.ai/artifact/HbAcDu7KguzBDBaXMuopFz in the reply, so the user can play on their phone without downloading anything. Don't attach the itch zip: copy it into `C:\Users\c0nan\OneDrive\Desktop\depthcrawl\`, delete the older builds there (zips and unzipped build folders, but leave other files), and give the zip's full path in the reply. Don't send `depthcrawl.html` as a download.
10. In the reply, always list what each new patch added: one short bullet per change, under its `RS-NNN` heading, for every release since the last reply.

## Editing the game

- The file is large: about 62k lines and 23 MB, and much of the code is dense one-line functions. Use Grep to find things, then read only nearby lines.
- For multi-spot changes, use a Python script that replaces exact strings and asserts each match count, so a missed match fails loudly.
- Sculpted models are cached in IndexedDB between sessions (RS-500, `M3D_SCULPT_VER` in `depthcrawl.html`). **Bump `M3D_SCULPT_VER` whenever any sculpted shape changes** (the SDF kit, `SK3_PARTS`, any `m3dSculpt` build), or players keep seeing the old shape.
- Never put a `//` comment in the middle of a one-line function. It comments out the rest of the line. Use `/* */` there.
- Saves must keep loading:
  - Default any new save field when it is missing.
  - World-generation changes don't need to keep existing worlds as they were: the player can make a new world and keep their character. Old saves must still load without errors, but they may regenerate on the new generator. Bump `OW_GEN_VER` when the generator changes.
- Some useful entry points:

  | Area | Functions |
  |---|---|
  | Screens | `setUi(name)` |
  | Rendering | `renderGame()`, `renderOverlay()` |
  | Saving and loading | `saveCurrentGame()`, `loadGame(id)` |
  | Logging | `logMsg(text, kind)`, `notify(text, kind, sfx)` |
  | Skills | `skGainXP` (all xp scaled by `XP_RATE`), `skLvl`, `rsLvl` |
  | Levels | Everything is a combat level, 3 to 126 (RS-240): `cbLvl()`, `floorCb(d)`, `lootLevel()`, `clampCb`. The 20 bestiary rows are archetypes (`e.cb`, `archOf(cb)`, `monScaleCb`); `cbT()`/`tierOfCb` give the old 1-20 tier as a smooth number for reward and price curves. `p.level` is only kept for old saves |

## Testing

```
cd tools/tests && npm install            # once per container: playwright + a local three.js
node tools/tests/run.js --headed --pos=-1608,228 grave boot   # named tests, on the GPU in a window on the user's left monitor
node tools/tests/run.js --soft grave boot                    # only where there is no GPU or display (a cloud container): software WebGL
```

- Test names come from the `ALL` list in `tools/tests/run.js`. Add new tests to that list and to the README table.
- Always run headed on the user's PC (`--pos` or `DC_TEST_POS` places the window). Use `--soft` only if headed can't launch, and say so.
- Run the tests for the area you touched, not the whole list. The full suite takes about an hour with `--soft` (far less headed): run it only for broad changes, in the background with a long timeout.
- Known flaky (seen between RS-973 and RS-983, December 2026): `wev`, `town`, `touch`, `wg` (the random world), `rs651`/`rs652` (where the nearest barrow lies), `deathall`, `deaths`, `ragdoll`, `restrig`, `quadrig`, `skroam`, `mhead`, `monshadow`, `pyramid`, `rs479`, `rs798`, `rs961`, `rs981`. Rerun once before digging in.
- Known failing on HEAD and not yet fixed (December 2026): `rs337`, `rs415`, `rs530`, `rs536`, `rs540`, `rs547`, `rs572`, `rs657`, `rs663`, `rs753`, `rs878`, `classgear`, `dgwarm`, `snakesize`. Don't take their failure as caused by your change; check it on the previous html if in doubt.
- If `npm install` can't fetch three.js, get it from the npm registry tarball (see `build-itch.sh`) and point `THREE_JS=/path/to/three.min.js` at it.
- A test file exports `async page => {}` and throws on failure. Export `module.exports.mobile = true` to run it on an emulated phone.
- In shell wait loops, never use `pgrep -f`. It matches its own command line and never exits.

## Design notes

- **Art direction (since 2026-12-09):** new and remade graphics (models, faces, costumes, buildings, landscapes) aim for a realistic, modern dark-fantasy look, not a painted or cartoon one. The Bakshi (1978) and Rankin/Bass (1977) cartoon style is dropped; older pieces made in it, such as the wood elves (RS-242, `woodElfLook`), stay until they are remade.
- **Kit monsters' hands** (RS-991): `MOBK_HANDS` holds the closed hands per kit and held thing, made by `bash tools/mob3d/hands/make.sh` (README there, 20 s). Run it again whenever a kit file with hands, a weapon's grip or a kit's scale changes: a hand made for another kit file is left open with a console warning. `rig.fists` may only hold names and Vector3s (instances deep-copy the rig); geometries are looked up in `MOBK_HD`. Goblin, ogre and hill giant right hands, the stone golem and the crossbow hands stay as packed. Test rs991; probes zkithands and zkithands2 (ZSHOT=dir).
- **Kit files:** `tools/mob3d/pack.py` writes the kit and its hash in `MOBK_LIST` only; the kits' code lives in depthcrawl.html. After a death knight re-rig: `cape.py`, `calfback.py`, `armstray.py`, `pack.py`, then the hands' `make.sh`. In life a kit cape's cloth is pushed straight back by the leg bars (`mobkCapeBack`), dead by the radial push of RS-990 (tests rs991legs, rs976).
- **Graphics quality bar:** creatures are made by image-to-3D from reference images (the user's own sheets first, else realistic FLUX renders), never hand-built from primitive blobs; the pipeline is `tools/mob3d` (see its README). Hand-built geometry is only for parts image-to-3D can't give, and then at the old RS-260 to RS-262 standard: smooth many-sided parts, chosen materials, vertex-colour gradients, sculpted shapes instead of plain cones. Render close-ups from several angles and poses, check faces, joins and stretched cloth, and iterate before releasing.
- The pace is about a tenth of RuneScape's (`XP_RATE = 0.3`). Gathering xp is weighted per skill by `GATHER_XP`.
- **Loot (RS-704):** a drop's `quality` is its rarity (0 plain, 1 magic, 2 rare, 3 set, 4 unique), not its metal. Magic and rare pieces roll prefixes and suffixes from `AFFIX_FAMS` (families with tiers by item level, T1 the best; `rollOneAffix`, `afDress`, `rollRarity` in `genItem`); a rolled bonus of a RuneScape kind (`acc`, `dmgB`, `ac`, `rngAcc`, `magAcc`, `magDmg`, `prayB`) feeds the numbers through `rsGearSum`/`afF`. A piece's built-in bonus is marked `imp` and doesn't colour it. Ancestral pieces (RS-709, `it.anc`, from level 90, `ancChance`) roll from their families' top tiers at item level 126, and a bonus may be greater (`a.g`, x1.5, `afGreater`). Uniques (RS-715) roll five bonuses from their own families (`UNIQUE_KIT`, Barrows weapons four from `BARROWS_KIT`; `uqRoll`, `uqReforge`, old ones once by `uqMigrate`, `it.uqV`) at the best tier for their level + 15, from 90 the top level; compare them with the `zuniq2` probe. Run `node tools/sim/run.js loot` after touching the table. On the ground (RS-705): `lootBeamFor` gives each drop a beam (height by rarity) and a name plate (`isoDrawLootLabels`, plates cached per beam); the loot filter's `rar` (rarities to salvage) and `keepT` (keep top rolls). A base's own bonus (RS-706) is `BASE_IMPL` by basis or family:slot, added by `afBaseImplicit` (marked `imp` and `bi`) at the end of each `rsMake*`; skilling suffixes are `sx_<skill>` kinds (class G: hats, gloves, boots), read by `skXpMult` and the gathering double haul. Essences (RS-707, `ESSENCES`, bag ids `es_*`) enchant at the smith (`enchChange`/`enchLaw`/`enchChaos`/`enchBlood`/`enchBreak`, `enchantHtml`); masterworking (`smithMasterwork`, `MW_MAX` 8) keeps the old reinforce fields `reinf`/`reinfBase`.
- Towns have separate NPCs for separate jobs: the Slayer master, the trader, the quest giver, the smith and the Peddler. Don't duplicate a feature across menus.
- Day and night run on a real-time clock, `G.player.clock` (RS-104): 20 minutes of day and 10 of night, paused on menus. Read the hour through `dayPhase()` and `clockNow()`. Weather runs on the clock too (RS-369, `weatherPlan()`): rain every 3 to 7 days, foggy mornings. Steps (`turnCount`) still drive events, shop stock and daily limits. In tests, set the hour with `p.clock`.
- World generation is versioned by `OW_GEN_VER` (33 now). Each generator's changes are in `CHANGELOG.md` and this file's git history; compare worlds with the `zworlds` probe. Rules that still hold:
  - New placement code must skip mountains, passes and `owAmidMtn(x,y)` tiles (generator 3, `owMtnClear()`); only dragon lairs go in a range.
  - Step to a neighbour tile through `owNb`/`owNbG`/`owOff`, never `x+1`/`y+1`: a Planet (`owIsPlanet()`) is a cube-sphere of six faces unfolded in a cross (`owCube()`, `cubeFace`), and steps cross its face edges.
  - In 3D-land code, read the world through `o3Tile`/`o3G`/`o3L`/`o3C` (the frame `O3F` is turned from the face you're on), never `G.ow.map[x][y]` with window coordinates.
  - Sea cliffs only on the open sea (`owOpenSea`); landmarks on clear, solid ground (`owLandmarkFoot`); `placeFeature`'s `strict` gives up instead of falling back.
- The game is isometric 3D only (RS-108 to RS-111). There is no first-person view and no flat overworld, town or dungeon view; `no3dNotice()` shows when 3D can't run. The world map (M) is still drawn flat. Tests may set `o3Pref`/`v3Pref = false` to skip the 3D land for speed; the game then draws the notice.
- Towns are laid out on a fixed design grid, then stretched (`townStretch`, RS-118): extra columns at `TOWN_SEAM_X` and rows at `TOWN_SEAM_Y`. Any town coordinate used after generation must go through `tX(x)` / `tY(y)`. The base grid is `TOWN_ROWS` (28) tall since RS-720: the crafts quarter's workshops stand along `TOWN_CRAFT_LANE` (y 24) south of the square, each building from the town size in its `minTier` (tannery and fletcher everywhere, the Glassblower & Potter and the Barber from a village, the Jeweller in a city); no building may straddle the stretch seam at x 13. Each trade has its own workshop and benches (`ROOM_LAYOUT`): keep new craft stations out of the Tailor's and the Smithy.
- Fast travel is through the waypoint world map, to attuned towns (for a fee), and the hearthstone (T, RS-197): bound at a waypoint stone, free, usable from the open land or a town, with a cooldown (`HEARTH_CD`). Keep it from replacing the paid waypoints.
- The camera turns in quarter steps everywhere (RS-140): `ISO.rot`, saved as `G.player.viewRot`. Read the angle with `viewYaw()` / `viewYawNow()` (eased), never `ISO_YAW` directly. Walking keys in towns and the overworld go through `viewRotDir()`. Rooms inside buildings stay at `viewRot()` 0.
- Touch support lives in the `TOUCH` object and `touchUiSync()`. New UI should work by tap: the × buttons have bigger hit areas under `body.touch`.
