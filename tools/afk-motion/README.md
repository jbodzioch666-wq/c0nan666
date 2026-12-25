# tools/afk-motion: recorded motion for Depthcrawl AFK

Turns a humanoid animation clip into `afk/art/motion/<name>.js`, which `afk/src/motion3d.js` plays on the game's rig
(work3d.js's `clipPose`). In use: woodcutting (`chop`, made by `retarget.py`), mining (`pick`), smithing (`hammer`), woodworking
(`saw`) and fishing (`rod`), made by `retake.py`. **For a new trade use `retake.py`: "A trade from a mocap take, step by step"
below.** `retarget.py` and the chop's own code in work3d.js are left as they are (the approved chop).

## The source clips

Quaternius, **Universal Animation Library** and **Universal Animation Library 2**, Standard (free) versions, **CC0 1.0**
(public domain; each zip's `License.txt` says so). Downloaded 2026-12-23 from the official itch.io pages
(quaternius.itch.io/universal-animation-library and /universal-animation-library-2, "No thanks, just take me to the
downloads"), unpacked to `C:\Users\c0nan\Tools\anim\quaternius\` (`dl/` the zips, `ual1/`, `ual2/` the GLBs and licence
files). They are not in the repo: only the small retargeted files are. No Mixamo, no non-commercial data.

`python -P glbinfo.py <file.glb>` lists a file's clips. `chop` is UAL2's `TreeChopping_Loop` (0.97 s, one-handed, feet
still).

## Making a clip

```
python -P tools/afk-motion/retarget.py tools/afk-motion/clips/chop.json     # writes afk/art/motion/chop.js (about 14 KB)
python -P tools/afk-motion/sticks.py <file.glb> <Clip> out.png              # the raw clip as stick figures, to see what it does
```

Python with numpy and Pillow; `-P` keeps the data's folder off the import path (the GLB is only read). No Blender.

How the retarget works (the header of `retarget.py` has the channel list):

- **Rest-pose alignment**: every turn is the bone's world rotation times the inverse of its bind pose, so an A pose, a T
  pose or bones along other axes make no difference. Pelvis, chest (the last spine bone) and head are kept as turns;
  arms and legs go by where their ends are.
- **Sizes taken out**: the pelvis's place and the ankles in leg lengths (the drop from the standing hip height, so a
  body's own leg length gives its hip height), the fists from their rest-pose shoulders in the chest's frame in arm
  lengths. motion3d.js multiplies by each body's own lengths.
- **Foot contacts**: an ankle that is low and still is planted; each planted span is locked to one spot, eased at its
  ends, lift and heel pitch kept only off the ground.
- **Time**: the recipe's `time` knots map game seconds around the impact to clip seconds after the impact (a monotone
  cubic), so the game's stroke (wind-up, strike, stick, pull out) can slow or stretch parts of a clip. The impact is found
  as the moment the striking fist stops.
- **Keys**: sampled at 120 a second, then reduced to the keys a cubic needs to stay within 4 mm.
- **A tool** (`tool` in the recipe; a clip made with a bare hand has no usable wrist): the haft swings in one plane set
  by `cut` (the way the bit comes in) and `haft` (the haft at the impact), wound back to `cock` degrees and let go late
  (`release`), lifted out of the plane at the top (`lift`); `low` / `top` move the fists for a two-handed tool; the head
  stays where it struck for `stick` seconds; the grip is drawn in until the second hand can reach (`reach`).
  `lean` scales the chest's bow.

## Another clip, another trade

1. Find the clip (`glbinfo.py`), look at it (`sticks.py`).
2. Copy `clips/chop.json`, set `clip`, the `time` knots and, for a tool, the `tool` block; `"mirror": true` flips left
   and right. Run `retarget.py`.
3. In `afk/src/work3d.js` give the trade `clip: '<name>'` in `TRADES`. Today `clipPose` assumes a strike trade with a
   two-handed tool in the right hand; a one-handed or left-hand trade needs its own lines there (the clip's `lh` and
   `le` channels are written but not used yet).
4. Look and measure: `node tools/afk-motion/shoot.js sheet`, `python -P tools/afk-motion/sheet.py sheet <frames> <out>`,
   `node tools/afk-motion/measure.js`. `shoot.js video` + `sheet.py video` make a side-by-side WebP.
   `shoot.js wind` shoots every body's wind-up from the game's camera (are the fists clear of the face?).

## At run time (work3d.js)

`clipPose` sets the hips, chest and head, works the legs out to the clip's planted feet, and gives the grip and the haft.
The right hand slides along the haft (`slide`, the clip's `sl` channel: up the haft at the top, down to the left hand
as it lands) and is kept at least `near` arm lengths from its shoulder; `arc` lets the head go in one even arc that is
still moving as it lands. The elbows come from `clipTable`: once per body and tool the stroke is posed at the clip's
keys, each elbow tried at 25 swings about the shoulder-to-fist line, and one smooth looped path is chosen (dynamic
programming on reach error, wrist roll and bend, and the change from key to key). `clipHand` reads that table each
frame and does one arm solution a hand. `clipGrip` can hold the haft trailing the right forearm (`LAG`); it is off,
because it bent the swing. `shoot.js strip warden,reaver` + `sheet.py strip` show twelve moments from -0.5 to +0.1 s.
`coil` turns the chest further about the spine while the tool is back. The arms are kept out of the body: work3d fits
the trunk and head once a body (`bodyFit`), the table costs an arm inside it and holds the hands further out where the far
arm has no way before the chest (`armIn`, `info().work.deep`; `measure.js --noclear` shows the table without it).
`shoot.js wind [--close]` shoots the wind-up on every body.
`measure.js --strokes=6` prints each fist's worst distance from the haft, the right wrist's worst turn in a frame, and
the worst roll and bend of each wrist.

Clips in the two Standard packs that could serve other motions: `Farm_Harvest`, `Farm_PlantSeed`, `Farm_Watering`
(herbalism), `Fixing_Kneeling` (kneeling crafts, skinning), `PickUp_Table`, `Interact`, `Chest_Open`, `Consume`,
`OverhandThrow` (a fishing cast's body), `Sword_Attack`, `Sword_Regular_A/B/C` and `_Combo`, `Sword_Heavy_Combo`,
`Sword_Dash`, `Sword_Block`, `Shield_OneShot`, `Shield_Dash`, `Idle_Shield_Loop`, `Melee_Hook`, `Punch_Jab`,
`Punch_Cross`, `Spell_Simple_*`, `Hit_Chest`, `Hit_Head`, `Hit_Knockback`, `Death01`, `Roll`. There is no mining,
hammering, sawing or fishing clip in the Standard packs (the paid Pro/Source versions list more).

## A trade from a mocap take, step by step

### The source: the Carnegie Mellon motion capture database

mocap.cs.cmu.edu. Its own words on use (home page, read 2026-12-23 in the Internet Archive's copy of 2025-01-07, because the site itself
did not answer that day: connections timed out, it did not refuse; there is no robots.txt in the Archive's copies either):

> This dataset of motions is free for all uses.

> This data is free for use in research projects. You may include this data in commercially-sold products, but you may not resell
> this data directly, even in converted form. If you publish results obtained using this data, we would appreciate it if you would
> send the citation to your published paper to jkh+mocap@cs.cmu.edu, and also would add this text to your acknowledgments section:
> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The same page says "Please don't crawl this database!": fetch single takes, never the lot. So: the motion may be in a game that is sold;
the motion files must never be sold or handed out as motion data of their own. The credit stands in `afk/art/motion/CREDITS.md`.

The files used are the BVH conversion by Bruce Hahne (cgspeed.com), from the mirror github.com/meshula/cmu-mocap; his READMEFIRST:
"CMU places no restrictions on the use of the original dataset, and I (Bruce) place no additional restrictions on the use of this
particular BVH conversion." (Another conversion, FBX by 4TU, is CC BY-NC: **not** usable.) 28 takes lie in
`C:\Users\c0nan\Tools\anim\cmu\bvh\`, the index and the readme in `meta\` beside it. They are not in the repo.

Traps: the BVH files claim 120 frames a second; subjects 62, 79 and 80 were recorded at **60** (CMU's subject pages; at 120 every blow
is twice too fast). Frame 0 is a T pose somebody added. The performers mime with empty hands, and a take's name says what they mimed.

### What there is for the other trades

`python -P tools/afk-motion/takes.py out.png <file.bvh> [--from= --to= --n=14]` draws a take: stick figures from the front and the side over
the fists' height, reach and speed. Seconds below are take seconds at 60 a second.

| Trade | Best take | Fit |
| --- | --- | --- |
| mining (done) | 80_71 "chopping wood", 8.6 - 15.9 s | overhead two-handed blows; a chop by name, the same swing |
| smithing (done) | 80_71, its quick blows, 2.0 - 7.0 s | two-handed in the take; real hammering (62_07, 62_08, 62_10) is nail tapping of 2 - 8 cm |
| woodworking (done) | 62_03 "sawing, hand saw", 8 - 19 s | over 20 true saw strokes |
| fishing (done) | 80_12 "fishing", 3.5 - 8.5 and 17.3 - 21 s | two casts with step and weight; also 79_34, 79_35 |
| tailoring (done) | 79_05, 80_04 "sewing" | very good |
| cooking (done) | 80_16 "mixing batter", 7.0 - 17.1 s | five bouts of three turns; bowl in the left arm there, so only the right hand and the body are used |
| alchemy (done) | 79_13, 1.9 - 8.1 s | four bouts of three turns: stirring for grinding, the lean over the bench is made |
| leatherworking (done) | 80_32, 79_09 slicing; 79_10, 80_02 | good to fair: a knife at a board |
| jewelcrafting (done) | 62_10 taps at 11 - 14, 19.5 - 22.6, 28 - 31 s; 62_07 | good: small hammer taps |
| herbalism | **done** (`reap`): 77_08 at 1.4 - 1.95 and 4.45 - 5.58 s, 77_07 at 1.4 - 2.24 and 2.28 - 2.85 s | deep crouches; 80_09 "planting" stoops with straight legs, 79_27 and 80_20 stand upright |
| skinning | tried and left on its keys: 139_06 at 3.95 - 5.72 and 10.3 - 10.95 s | a crouch turned from the work: no better than the kneel of the keys (commit 0f3aa85 has it). `Fixing_Kneeling` (UAL1) kneels but its body is dead still |
| enchanting | none found | keep the keys (or a UAL `Spell_Simple_*` body) |

### The steps

1. **Find the strokes.** Draw the take with `takes.py`, then a second or two at a time. Note each stroke's impact (the fist's lowest or
   furthest point where its speed breaks off) and the low points between strokes. Take several: three to eight, all of one kind.
2. **Write the recipe** `clips/<name>.json` (every field is explained at the top of `retake.py`; the four there are the patterns):
   a two-handed strike `pick.json`, a one-handed strike with something in the left hand `hammer.json`, a loop `saw.json`, a long action
   joined from parts of a take `rod.json`. `time` maps game seconds to take seconds from each stroke's impact, so all strokes get the
   same length; keep the last 0.2 s before the blow at its recorded speed.
3. `python -P tools/afk-motion/retake.py tools/afk-motion/clips/<name>.json` writes `afk/art/motion/<name>.js` and prints what each stroke does.
4. **Turn it on**: `clip: '<name>'` in the trade's row of `TRADES` in work3d.js. The trade's own keys must stay: their impact key (`at` or the
   loop's first) says where tool and work meet, `l` where the left hand is when it is not on the tool, and the whole motion is moved to
   it. So place(), the short heroes' chest, the house and the tool's art need nothing new.
5. **Look first**: `node tools/afk-motion/trade.js strip <trade> warden,pyro,reaver,lantern --out=DIR` and `python -P tools/afk-motion/sheet.py trade DIR out.png
   <trade> warden,pyro,reaver,lantern`; again with `--game` (the game's own camera), and close at the held poses (`--D=1 --ly=0.75 --t=-0.5,-0.4,-0.3`,
   two sides: `--yaw=0.9`, `--yaw=-0.6`). `trade.js video` + `sheet.py tvideo` lay old and new side by side.
6. **Then measure**: `node tools/afk-motion/trade.js measure <trade>`, all eight bodies. Aim for: fists off under 0.6 cm, ankles stray under 2 cm (heel lift
   counts), blows' spread under 0.6 cm (a cast's more), largest turn under 40 degrees a 1/60 s, elbow never under 20 degrees, arm in the body
   under 3 cm, `tool-head` (the handle's line to the head's middle) over 8 cm. The brackets say at which stroke and second.
7. Add the trade to `TASKS` of the test `trade-motion` and run it once.

### What went wrong, and the field that cures it

- **The hands or handle in the face.** The performer had no hat, no handle and his own proportions. `air` lifts the fists off their way (metres);
  when only some strokes pass too near, `by` draws all of them part of the way to one place beside the head (better than a bigger `air`).
- **An elbow that whips round in one frame**: the shoulder, elbow and fist are nearly in line, or `by` moved the fist to where the performer's elbow
  no longer fits. `elbow` {l | r: [share, direction from the chest]}; 0.35 took the pickaxe's worst hand turn from 60 to 32 degrees, 0.85 the
  rod's left arm from 83 to 15.
- **Arms locked straight**: work3d holds a fist within 0.85 of the arm's length (0.76 for the short); if it still happens the fist's way is too large: `grow` under 1.
- **The fist jumps after the blow**: a mimed blow does not stop where a real one does. `plant` holds the fist at the impact until it is taken up again; the
  body goes on as recorded.
- **A tool that passes before the face on its way**: `trade.js measure` says `beside the face`: how far (cm, across the game camera's line of sight) fists, forearms
  and tool stay from it; under 0 they cover it. The smith: `by` and `dir` lead fist and handle up at the shoulder's side, `elbow` with a side that changes
  through the stroke ([share, [[t, [x, y, z]] ...]]) keeps the arm out.
- **The handle's angle** is always made: nobody held one. `wrist` (degrees over the forearm), `cap` (never further back than), `out` (sideways) or, for a rod, `dir`.
  Under about 25 degrees the hand opens flat along the handle; 35 to 50 is a fist. A thin handle that must go nearer the forearm's line than that:
  `TOOLS.<name>` in work3d.js `lean` (radians: the handle slantwise in the fist) and `fist` (radians the fingertips close round it), as the smith's hammer has.
- **A stroke that is wrong** (a stumble, a jerk): drop it, there are more.
- **He looks past the work**: `look` turns the head further (the smith: 18 degrees down).
- **Mirroring**: look which hand works in the front row (red is the right) before `mirror`.
- **A tool that goes round in a vessel** (`ladle.json`, `pestle.json`): `stir` {r, share, fist, far, len, lift} in the recipe makes the way of the tool's
  *end* (metres, held within r) and the handle's lean from the recorded hand; the trade's row needs `stir: { key, at, pole }`: a key of its own for
  where vessel, tool and hands are, `at` the middle of the round in the vessel's own art, `pole` the holding arm's elbow. Check that the tool's points
  stay inside the vessel's art, not only the fists: the ladle's first middle had it 2.5 cm through the pan's side with every number good.
- **He stands too upright, or his knees lock**: `bow` (degrees the chest bends further, the arms carried with it), `drop` (metres the hips sink).
- Numbers alone have passed a hand off the haft and an arm through a chest before: look at each body at the top of the swing, close.

### How it plays (work3d.js: `takeKit`, `takeBody`, `takePose`, `takePole`, `takeNext`)

Every stroke begins and ends in one common pose and has the same impact, so they follow one another in any order (`takeNext`: in turn). The body is
moved over the ground once a body, tool and clip so that the recorded fist at the impact is at the keys' contact; what is left over from stroke to stroke
is eased out in the 0.3 s before the blow (a loop's fist runs along the tool's own line instead). Hips lean a little, feet planted, when an arm is
short. The elbows' swing comes from tables as the chop's do, one a stroke, 2 ms a frame (the first 4 ms); until the second is ready the first repeats
(`info().work.take` = [stroke playing, tables ready]). A stroke of over 50 keys gets a table of fewer keys first and its full one later; tables are kept for the session. `beat` is the seconds a stroke likes: an action gets as many as fit.
A trade may have `stock`: the piece of work on the bench (the timber under the saw, made in code), shown at the trade's own bench only.

The figure keeps its own time (`follow`): where the game's clock leaps it goes the same way through the stroke, up to four times as fast where the arms are
slow and at the recorded pace in the blow. `node tools/afk-motion/stall.js [trades] [classes] [--fresh] [--list]` makes frames of 100 to 400 ms at 48 moments of the
strokes and reads the arms after each (--fresh: tables arriving in the middle of strokes). `node tools/afk-motion/start.js [--cls= --trades= --again]` times a trade
picked to its first blow. What a clip does not say must not stay from the clip before it: test a new clip after another trade too, not only on a new hero.
`node tools/afk-motion/tables.js [trades] [classes]` makes the tables again and again: they must come out the same whenever they are begun.
The trade's `pole` (or `stir.pole`) is the free left hand's elbow, kept there; without one it is sought. Hips give a short arm up to 7 cm in a clip without `plant`, 3 cm with it.
Everything that moves a shoulder belongs in `takePose` (the legs that come up short let the hips down there): the table and the figure must stand alike, or the arm is stretched past what the table knows.
An arm's length is taken by its bones (`limbLen`), not from the bent wrist. A late frame that would pass the blow shows the blow.

## A class's blows in a fight (fight3d.js, 2026-12-25)

`afk/src/fight3d.js` lays a guard, blows, a bash, a block and a flinch over DC3D's pose; the Shieldwarden (`art/motion/fight_warden.js`, one file with
the takes `guard`, `cut`, `back`, `over`, `bash`), the Vowblade and the Lanternbearer have them. A class without a row in `ROWS` keeps DC3D's swing, as does one whose file is missing.

1. Look for a clip: `python -P swords.py` draws the raw clips of the Quaternius packs as figures with the blade.
2. Copy `clips/fight_warden.json` to `clips/fight_<cls>.json`. A take is a clip with its impact and time knots, or `made` from keys (the guard, the bash). The
   recipe's `len` (the weapon from the fist, metres) and `body` {leg, arm, blade: in the scene's units} are for another body or weapon. The fields are told at the head of `blows.py`: `feet` / `heel` the steps, `shield` and `lelbow` the left arm, `edges` which way the edge looks, `tip` pushes the blade's end aside, `elbow`, `lean`.
3. `python -P blows.py clips/fight_<cls>.json [--sheet DIR]` writes the file and tells the speed at the impact, the blade's least way to head, trunk and shield, and its greatest turn a frame.
4. A row in `ROWS`: `clip`, `yaw` (how far side-on he stands), `blows` (played in turn), `special` {the rules' name: take}, `shield` (how it sits on the forearm; left out: the left arm's thing stays as DC3D has it).
   For a new class also `fist: true` (the knuckles lead; without it the hand is turned half round, as the Shieldwarden's is), `near` (metres-in-scene his foes stand closer; true 0.2), `turn` (the weapon's art about its haft: a hammer's
   face forward), `block` (how much higher the shield comes up), `skirt` (a long skirt opens wider for deep steps). Then a line in `FIGHTERS` (browser.test.js) and `--only=fight-motion --cls=<cls>`.
5. Look and measure: `node fight.js strips|close|measure|video OUTDIR --cls= --tiers=2,5,8,11 [--haste=1.9 --foe=4]`, `python -P sheet.py fvideo OUTDIR OUT.webp` (before and after). `foe` is a zone foe's index.
   `fightmeasure.js` is what `measure` and the test `fight-motion` run in the page.

**A weapon in both hands, or a blade in each** (Bloodreaver, Cutpurse): the guard has `two` or `twin` in place of a sword arm, a take `path` / `go` / `edges` (the left blade `offpath`, `offgo`, `offedges`): `blades.py` draws the
weapon's way by hand over the recorded hips, chest and head; its head tells every field. A take of `"kind": "off"` is the left hand's own blow. In the page `afk/src/fight_hands3d.js` holds these arms: the right fist leads, the axe is
put through it and the left fist on the haft, both arms worked out together (`axeR`); the row's `kit`, `arm1`, `layer`, `offs`, `near` (how much nearer the foe stands, body heights) say what is asked for.
A left blow plays with the whole body when he is free, else on the left arm alone over the blow under way.
`close --at=-0.3,0,0.3` picks the moments; `measure` also tells `inside` (metres of the weapon under his own skin or cloth, the time, where along it) and `blades` (the two blades' least distance);
`node gap.js <cls> <zone:foe index>,...` how many cm each blow stays from the foe's skin: look at it after every change of the guard too (a new guard put 11 cm on the cleave's gap). `--high`: as if no foe were low, `--dry`: a caster out of mana.

**Low foes** (`afk/src/fight_low3d.js`): against a foe under about 1.24 m a blow is bent down when it begins (`plan`: knees, hips, chest, fist, weapon, the step, a turn to a narrow beast) by as much as this take on this body needs to
meet the foe's skin at the impact; nothing to set for a new clip or class. It changes only the take's channels, so with no low foe nothing is touched. `MOST` the furthest a blow may go down, `WAIT` the low guard. `fight.js ... --high=1` shows it without. `fight.js video ... --low=1` before and after.
Test: `browser.test.js --only=fight-motion --cls=reaver --tiers=2,5,8,11`; a class's takes and limits are its line in `FIGHTERS`.

- The impact is the clip's time 0: `AFKFight.strike` returns the seconds to it, scene3d.js hangs the hit number, the sound and the flinch on that. `free` is when the next blow may begin; one that comes earlier lands with the blow under way.
- Things hung from the left hand: keep the fist 0.5 to 1 arm's length from the shoulder all the way; nearer, the hand cannot take its turn and the arm flips. `measure` tells how near mace and legs come to a lantern (`maceLamp`, `legLamp`).
- **Casters** (Pyromancer, Hexbinder; `clips/fight_pyro.json`, `fight_hex.json`): a row's `casts` are played in turn by `AFKFight.cast`; it gives the seconds to the release, for which fx3d.js gathers the fire or the curse at the
  staff's ember or the wand's tip (`charge`; a set's `fit.weapon.ember`). `blows` is the strike without mana. `round`: the hand turns about a staff or a wand to where the wrist bends least; `clear`: a staff's ends stay over the floor.
  Every take there is `made` (the raw clip gives the body only). The recipe's `weapon` says how long the thing is, for the numbers of blows.py. `measure` tells more for them: `near` (a take's least way of the weapon to him, when,
  where along it), `floor`, `offGap`, `hang` and `jump` (the censer), `bend` and `roll` (the wrist); `--trace=1` the wrist through each take, `--dry=1` a hero out of mana. Strips `--from --to`, `close --from=t` other moments.
  An elbow swung out while the wand lies along the forearm makes the hand spin: turn the elbow in (`elbow` below 0) before the release. A staff's foot goes the other way from its head: look at it first.
- `far` / `go` (written by blows.py): the hero's step grows up to 1.45 times (the bash 1.2) to bring the blade to a foe further off.
- What went wrong: a wrist out of the arm's reach straightens the elbow and the arm flips (`wristIn`); an elbow kept as a point is singular when the arm passes it: keep it as a swivel angle; work3d.js sets the hips' z back
  each frame, so the feet slid until it left that to fight3d.js; the forearm may swing 0.45 rad in the shield's straps, or the shield tips with every move of the arm.

### An archer (fight_bow3d.js, bows.py; the Stalker, 2026-12-25)

A row with `bow: true` gives both arms, bow, string and arrow to `afk/src/fight_bow3d.js`. One line rules the shot, from the corner of the jaw (`ANCHOR`) to the foe: the arrow lies on it, the bow stands across it, the string hand is worked out from the
nock, the string is drawn to that hand, and the arrow that flies starts where the nocked one lay. The clip (`python -P bows.py clips/fight_stalker.json`) only says how far each stage is (channel `bw`: aim, hold, draw, quiver, pull, rock, slip) and carries
the recorded body: CMU 79_86, an archer without a bow.

- The loose is time 0; the next arrow is fetched in the recovery (`grab`, `nock`, `free`). `strike` measures the time since the last shot and first quickens the way to the quiver and back (up to 2.3 times), then the draw (up to 1.45).
- Look: `node fight.js strips|close OUTDIR --cls=stalker --takes=shot,step,snap,aimed --at=-0.3,-0.02,0.6`; `measure` adds `bow` {line: radians between arrow and foe, drawn, leap: the arrow's greatest turn a frame, gaps}.
- What went wrong: with the nock level with the grip the arrow pointed flat until full draw (it is nocked as high as it lies on the hand); an elbow pole close to the line shoulder - hand turned the arm round at the ear; the arrow, going straight from
  "out to her right" to "at the foe", turned about in one frame (her side is to the foe: it goes round before her). DC3D turns the bow upright at the draw: `bowPiv.userData.xbAim` overrides that.

## The two-legged foes (foe_folk3d.js, 2026-12-25)

No clip a mob: the heroes' `fight_*` clips, `walk`, and three of their own, laid on each foe's own limbs. `python -P folk.py clips/foe_run.json` (a jog's cycle), `clips/foe_claw.json` (bare hands, both arms recorded),
`python -P blows.py clips/foe_spear.json`. Which clip and blows a foe has: `KIT`, `NAME` and `byWeapon` in `afk/src/foe_folk3d.js`. Look and measure: `node foe.js strips|measure|video OUTDIR zone:foe`.

## The hero's walk (walk3d.js, 2026-12-25)

- `walkcycle.py clips/walk.json` makes `afk/art/motion/walk.js`: one cycle (32 keys, by its phase: 0 the left heel, 0.5 the right one) out of all whole cycles of a take, for a slow and a brisk take of one man (CMU 16_15, 16_21), in leg
  lengths and turns only. What each channel is: the head of `walkcycle.py`. Another gait: another pair of takes of one performer who walks straight at an even pace; look at it with `walk.js strip`.
- At run time the way is laid out in footprints first (`plan`), the last two side by side in the stance of the pose that follows. The planted foot is worked out from its print, so it cannot slide; the body goes over the prints through moments
  (knots) half way between the two feet. The clip gives all between: the swing, the pelvis, chest, head, arms. `STYLE` in walk3d.js: the small differences by class.
- places3d.js says where to (`heroStep`), scene3d.js calls `step`, `base`, `pose`, `undo`; in fight gear body3d.js calls `pose` (`fig.stride`) before it hangs the cloth. `AFKWalk.off = true` or `window.__afkOldWalk = true`: the old walk.
- `node walk.js strip|video|measure <class,...> [--armed] [--way=straight,corner,back,short,spin,up,sit,change,turnback] [--old] --out=DIR`: sheets of moments, frames of the old and the new walk, numbers (planted foot's slide, greatest turn
  of a joint in a frame, soles under and over the floor, how near the legs come, where he ends). `python sheet.py row out.png <columns> files...` joins pictures.
- What went wrong: hips taken from the idle stance were 3 cm too low, he crept (`tall`: up to the recorded height); a foot behind that the leg no longer reached pulled the hips down 10 cm in the last step (its heel comes up further now, `ex`);
  a way that doubles back on itself within a step kept him stepping on the spot for ever (`err` in `plan`); a turn at the end of a long stride made the prints lie too far apart (the stride is cut at 1.14 of its length).
- Mind the names on body3d's hand objects: `H.palm` is the palm's place there; the walk's own angle is `H.walkPalm` (under the same name it made the left arm NaN at every trade that lays a hand flat).
- Test `walk`; after a change here `work-home` too.
