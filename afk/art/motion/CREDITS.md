# Recorded motion: sources and licences

- `chop.js`: made by `tools/afk-motion/retarget.py` from **TreeChopping_Loop** in the **Universal Animation Library 2
  (Standard)** by **Quaternius** (quaternius.itch.io/universal-animation-library-2, the free Standard pack).
  Licence: **CC0 1.0 Universal** (public domain dedication; the pack's own `License.txt`). No attribution is required;
  it is given here and in the file's header all the same. Only the pelvis, chest, head and stance come from the clip;
  the swing of the axe and both arms are made by the recipe (`tools/afk-motion/clips/chop.json`) and the game's own IK.
- `pick.js` (mining), `hammer.js` (smithing), `saw.js` (woodworking), `rod.js` (fishing), `ladle.js` (cooking), `pestle.js` (alchemy), `reap.js` (herbalism): made by `tools/afk-motion/retake.py` from takes
  80_71, 80_71, 62_03, 80_12, 80_16, 79_13, and 77_07 with 77_08 of the **Carnegie Mellon University Motion Capture Database** (mocap.cs.cmu.edu), in the BVH
  conversion by Bruce Hahne. CMU's terms: "This dataset of motions is free for all uses."; "You may include this data in commercially-sold
  products, but you may not resell this data directly, even in converted form." So these files belong to the game and are not to be
  sold or offered as motion data. The text CMU asks for: *The data used in this project was obtained from mocap.cs.cmu.edu. The database
  was created with funding from NSF EIA-0196217.*
  Recorded: hips, chest, head, feet, the hands' paths, the side of the elbows. Made: the angle of the tool (the performers had empty
  hands), the smith's left arm with the tongs, the hand on the timber, the reeling hand, the rod's bend, the cook's hand on the pan, the hand on the mortar, the forward bend over it, and the small corrections in
  the recipes (`tools/afk-motion/clips/`).
- `sew.js` (tailoring), `tap.js` (jewelcrafting), `slice.js` (leatherworking): made by `tools/afk-motion/retake.py` from takes 80_04, 62_10
  and 80_32 of the same **CMU** database, on the same terms.
  Recorded: hips, chest, head, feet, the right hand's path, the side of the elbows. Made: the angle of needle, hammer and knife, the left hand
  on the bench, how far the trunk bends to our low benches (`bow`), the hands' place over the bench (`air`), the size of taps and cuts (`grow`).

- `fight_warden.js` (the Shieldwarden's guard and blows): made by `tools/afk-motion/blows.py` from **Sword_Attack** (Universal Animation Library), **Sword_Regular_Combo**, **Idle_Shield_Loop** and **Shield_Dash** (Universal Animation
  Library 2), the free Standard packs by **Quaternius**, licence **CC0 1.0** (the packs' own `License.txt`). Recorded: hips, chest, head and the sword arm of the three sword blows. Made or much changed by the recipe
  (`tools/afk-motion/clips/fight_warden.json`): the guard, the Shield Slam, the steps, the shield arm, the timing. The block and the flinch are made in `fight3d.js`.
- `fight_vow.js` (the Vowblade) and `fight_lantern.js` (the Lanternbearer): the same way and from the same two packs (Quaternius, **CC0 1.0**): **Sword_Regular_Combo**, **Sword_Heavy_Combo**, **Idle_Shield_Loop**, and for the Vowblade
  **Sword_Attack**; recipes `clips/fight_vow.json`, `clips/fight_lantern.json`. The left arm, steps and timing are made, as are the lantern's lift and the breath (`fight3d.js`).

- `fight_stalker.js` (the Stalker's guard and shots): made by `tools/afk-motion/bows.py` from take 79_86 ("shooting bow and arrow") of the **CMU** database, on the same terms as the CMU takes above. Recorded: hips, chest, head, the string arm's way
  between quiver and bow, the side of that elbow. Made (`tools/afk-motion/clips/fight_stalker.json`, `fight_bow3d.js`): the guard, the bow arm, the steps, the timing, and all that hangs on bow and string (the performer had none). Flinch and lean: `fight3d.js`.
- `fight_reaver.js` (the Bloodreaver's) and `fight_purse.js` (the Cutpurse's): the same way, from the same two **Quaternius** packs, **CC0 1.0**. Bloodreaver: **Sword_Attack**, **Sword_Heavy_Combo**, **Sword_Regular_Combo**,
  **Idle_Shield_Loop**; Cutpurse: **Sword_Dash**, **Sword_Regular_Combo**, **Punch_Jab**, **Punch_Cross**, **Melee_Hook**, **Idle_Shield_Loop**. Recorded: hips, chest and head. Made (`tools/afk-motion/blades.py` and the
  recipes in `tools/afk-motion/clips/`): the way of the axe and of both blades, the arms, the steps, the timing.

- `walk.js` (the hero's walk in the 3D places): made by `tools/afk-motion/walkcycle.py` from takes 16_15 (walk) and 16_21 (walk) of the **CMU** database, one man, slowly and briskly, on the same terms as the CMU takes above. Recorded:
  pelvis, chest, head, arms, the feet's pitch and swing, all averaged over the whole cycles of a take. Made (`afk/src/walk3d.js`): where the feet come down, starting, turning, stopping, sitting down, the mix by the pace.

- `foe_run.js` (the two-legged foes' jog): made by `tools/afk-motion/folk.py` from take 16_36 of the **CMU** database, on the same terms as the CMU takes above. `foe_claw.js` (blows with bare hands) and `foe_spear.js` (spear and
  staff): made by `folk.py` and `blows.py` from the two **Quaternius** packs, **CC0 1.0**; clips and frames in the recipes `tools/afk-motion/clips/foe_*.json`. Made: the guards, the steps, the timing, the spear's way. The foes also
  use the heroes' `walk.js` and `fight_*.js`, laid on their own limbs by `afk/src/foe_folk3d.js`.

The source packs are not in this repository (see `tools/afk-motion/README.md` for where they are kept and how a clip is made).
