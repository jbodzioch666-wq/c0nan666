# tools/afk-motion: recorded motion for Depthcrawl AFK

Turns a humanoid animation clip into `afk/art/motion/<name>.js`, which `afk/src/motion3d.js` plays on the game's rig
(work3d.js's `clipPose`). In use: woodcutting (`chop`).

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
