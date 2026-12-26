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
- `hdet/heads.sh` and `run.sh` were written from steps run by hand; only `bash -n` was run on them.
- *reaver_helm*: the fur band has a step before each ear, where the brow roll of the first cap ended; its strands are paint and relief, the outline is smooth.
- *purse_helm*: stands a finger off the cheeks (a stiff cap, not soft leather); its lower edge is cut straight, without a seam.
- *pyro_helm*: a soft point on top; the opening hangs a little lower on the hero's right; the cheeks end in a slightly uneven line at the opening.
- *hex_helm*: the veil is laid on the head once, it does not swing; its corners stand off the Tiefling's hair.
- *All four*: rigid; in the death fall they lie with the head.
- *lantern_helm*: the crest is a blunt knob with a ridge, not a comb; the band has a few worn dark nicks beside the sun (the model's); on the Dragonborn two or three crest spines just under the neck guard
  look pressed flat (seen from behind). Rigid; in the death fall it lies with the head.
- *The lantern body's plate at tinted tiers*: pale blue patches on the right shoulder and the breast keep their own colour (its metal map; seen at tiers 1, 7 and 12, not made by this piece).
- *Lanternbearer's collar*: what one sees beside the neck is now a plain brown inside; the collar itself is still crumpled.
- *dbwork's collar corner*: not touched (a repair would have re-encoded the body's texture).
- Tiefling: a faint edge at the sides of the throat under the jaw (hex); hair tips over tfwork's collar behind and a faint red stain on its upper edge; the wool torn at the edge behind hex's neck; small notches in the horns.
- Dwarf: his hair comes out from under a helm as straight strands for a few centimetres; a narrow gap behind dwork's ear, between neck and hair, from the side.
- Human: the shirt collar's edge a little ragged; forehead lines of the picture cut off square in close-up. A reddish patch in the hair behind the ear.
- Wood Elf: hair still solid locks without the sheet's loose hairs, a shade darker than drawn; two dark ends of the side hair from behind; a tiny speck past her left brow; the ears' inside a little blotched.
- `stalker`: tooling and hem vines softer than drawn; a soft blurred stripe down flank and thigh where no picture sees squarely, with a few green spots on belt and pouch.
- `elfwork`: a few skin-coloured flecks low in the shirt's V.
- `stalker_bow`: the string lighter than drawn. The strap has no buckle.
- `stalker_cloak`: hangs to the top of the boots; a hem corner can still fold over in a quick turn.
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
- **The Hexbinder's hand on his wand** (before 2026-12-23): the fingers close 72-83 degrees round it (`hands-fight` asks for 80), and the open hand in the death fall is curled a little more than the others (1.96, most 1.9). Hard to see.
- **The Gnome's pick**: one quick turn of the wrist in the wind-up (48 degrees at 60 frames a second, 83 at 240).
- **The hero works before the place is there**: right after the page loads the first trade's place takes about 7 s to appear; the hero is at work after 3-4 s, on bare ground (a smith without an anvil). Was so before the recorded motion too.
- **The recorded trades (mining, smithing, woodworking, fishing; 2026-12-23, branch `afk-work`)**: what is not right yet.
  - Enchanting (no take for it) and skinning (below) still play hand-made keys.
  - Herbalism (`reap`): the performer was feeling about on the ground with empty hands, so the sickle's way is made and the left hand's way is keys.
    The left fist is turned only seven tenths of the way to an upright stem (all the way the arm came out straight): the sheaf (`plants3d.js`) leaves it aslant and bends upright above it.
    The sickle's blade passes a hand's breadth before the stems, not through them (the clip was left as it was).
  - The plants of herbalism (`plants3d.js`, 2026-12-24): stalks are pictures on bent cards (roots, vine, mushrooms and moss are solid): from very near, or lying in the bundle, they are flat. The Duskcap in the hand is
    such a card, a little bluer than those in the field. Bitterroot shows its roots only from near: in the banner it is mostly its leaves. Silkweed's pods are too small to tell apart in the banner. The flecks are the
    game's small squares, in the plant's colour. In the herb garden at home the bed that is picked has a browner frame than its neighbours, and nothing but the picked plant.
  - An arm near full stretch with its wrist folded has two answers (elbow bent, or arm straight): body3d's solver can go from one to the other in a frame. The strokes keep clear of it; a new clip can meet it.
  - Skinning still plays its hand-made kneel: a recorded crouch was tried and was no better (no free take kneels with a living body). Each ground
    has its own animal since 2026-12-24 (quarry3d.js), laid so that its skin is at the blade as it lands, within about 1.5 cm for all heroes. Left: the left
    hand hovers near the hide more than it rests on it; on low beasts the feet of the big heroes shift up to 4 cm; the Human's knife hand shows its palm; the
    animals lie as if asleep (belly down, legs folded: TRELLIS stands an animal up when its picture shows it on its side); the wyrm's hide is coarse from close by
    (7000 triangles for 5 m), a little of the Gnome is behind it when the camera has drifted far to the right; the ground's square litter is the old floor picture.
  - The performers mimed with empty hands: every tool's angle is made. Mining and smithing both come from one take of "chopping wood"; the
    smith's blows were two-handed there, his left arm with the tongs is the old keys'. The saw plays at half its recorded pace with the stroke
    twice as long (the real one was 10 to 15 cm); in fishing the way of the fists is drawn 40 to 80% beside the head and the reeling is the old keys'.
  - The saw's blade is held at about 27 degrees to the timber's top and the fist does not sink as it cuts; the kerf never gets deeper, the timber is never
    cut through (nor the beam on its trestles in the house's workshop).
  - Leatherworking: the Dwarf's and Halfling's knife wrist snaps in the first 6 ms after the cut (38 and 23 degrees in a 1/60 s; looked at 240 frames a second up to 80).
  - Smithing: the right arm's way and the hammer's angle are made (body, head, feet and timing recorded); the Gnome's and Halfling's hammer passes only 5 to 7 cm beside the face; the Wood Elf's thumb stands up a little
    just before the blow; at the blow the fist comes down almost to the anvil's face; the Tiefling's left thumb (tongs) stretches at its root.
  - A stroke's elbow table is made while the first stroke plays: for the first seconds of a trade new to a hero that one stroke repeats. Before that he stands idle, the tool in his hand, for 0.2 to 0.5 s.
  - Taking up a trade has single frames of 30 to 90 ms: the apron laid on the body (about 60 ms) and each hand's grip (about 15 ms), once a body; fishing has one of 35 to 40 ms each time it is taken up.
  - The wrists turn up to 51 degrees in a 1/60 s in the pickaxe's blow (real-time play, the Human); not seen as a jump in the stills or animations.
  - The Tiefling's left arm brushes 2.5 cm into the fitted trunk at the pickaxe's wind-up (under the vest).
- Skinning: the first stroke right after a switch of place can fall short of the hide (12.9 cm once, the Stalker at the drake): she is still easing into the kneel.
- **The recorded stirring (cooking, alchemy; 2026-12-23, branch `afk-w-stir`)**: what is not right yet.
  - Cooking: the left hand is held over the range's fire, in the heat.
  - Both takes stir quickly (about 0.3 s a turn) and are played at half the pace or less; the performers' bodies hardly moved, so their motion is drawn
    2.5 to 3 times as large. The handles' angles, both left arms and the bend over the mortar are made.
  - A short hero holds the mortar 2 cm above the bench. The house's still room and hearth were not looked at with these clips.
- **The kitchen and the still room (2026-12-24, `cookery3d.js`)**: what is not right yet.
  - The fish of the tiers are made in code (shape, colours, fins): right from the game's distance, plain seen close.
  - The food in the pan is mostly hidden by the ladle and the pan's own rim; what is dished up does not change with the stirring.
- **The recorded chop (woodcutting, 2026-12-23, branch `afk-motion`)**: what is not right yet.
  - The clip (Quaternius UAL2 `TreeChopping_Loop`) is a one-handed hatchet chop with feet that never move: the pelvis, chest, head and
    stance are the clip's; the haft's swing, the fists' height where it strikes and where it is wound back, and both hands on the haft
    are made by the recipe (`tools/afk-motion/clips/chop.json`), not recorded. No step, no heel lift, no weight going from foot to foot
    beyond the clip's own few centimetres of the hips.
  - Round three (2026-12-23), the look first: the wind-up beside the right shoulder with the haft back over it, one arc round to
    the bark, the fists low at the blow (recipe `low`, `top`, `arc`, `slide` 0.35), the right hand a third of an arm up the haft at
    the top and down at the left hand as it lands, a long haft clear to the head on all eight bodies. The haft is no longer held
    trailing the forearm (`LAG` in `clipGrip`, now off: held, it steadied the wrist but tipped the haft up at the blow and drew the
    hands in to the chest).
  - The hand's one-frame turn-over (the haft passing the line of the right forearm; body3d's `aimHand` takes that angle afresh each
    frame) is cured for the chop by playing the forearm's roll back from the stroke's table (`tab.rl` in `clipTable`: followed from
    the blow on the nearest branch, held near the forearm's line, within 1.7 rad, smoothed and looped; `put`'s ninth argument, only
    with `fix`). `chop-motion` passes at 0.0123 units and 50 degrees a frame on all eight bodies (one real-time run: fists at most
    0.0064, right hand 4 to 19 degrees a frame, the Human 46 once, most likely the frame the table is made in). Fixed step: fists
    0.2 to 0.4 cm, right wrist 16 to 30 degrees a frame; the Half-Orc's left fist is 2.56 cm from the haft's line at one moment
    (the Gnome 1.43), and the Gnome's right elbow moves 43 degrees in the frame of the blow.
  - The elbow and roll table is made in the frame of the first chop, 63 to 154 ms once per body and tool (not spread over frames).
  - **The left arm through the chest in the wind-up** (round three's look, held half of each stroke): the hands now wind up before
    the right shoulder with the chest turned further right (recipe `top`, `coil`), the elbow table costs an arm in the body, and
    where the left arm still has no way before the chest the hands are held further out from the spine (`tab.th[2]`, `clipGrip`'s
    push). The check: `bodyFit` (the trunk as eight ellipses up the spine from the body's own bound skin, the head from its box)
    and `armIn` (four points down each upper arm from a third of the way and four down each forearm, with the arm's thickness),
    `info().work.deep`, `measure.js` ("arm in body"; `--noclear` is the table without it). Before: left arm 13 to 24 cm inside on
    every body. Now, fixed step: 1.3 to 2.2 cm on seven bodies and 4.6 cm on the Dwarf, always 0.12 to 0.17 s before the blow
    (the arm crossing the chest as the hands come over). **`chop-motion` fails on it** (limit 1.5 cm, one real-time run: Human
    1.7, Half-Orc 2.1, Dwarf 3.9, Gnome 2.4, Halfling 2.0, Tiefling 1.8, Dragonborn 1.8; the Wood Elf 1.2 passes), and on the
    Half-Orc and Dragonborn an elbow goes straight for a moment and the Half-Orc's right hand turned 73 degrees in a frame.
    The trunk is an ellipse fit, not the skin itself, and the vest and shirt are not in it.
  - **Finished for the game (2026-12-23, last round)**: the elbow and roll table is made a few milliseconds a frame (a generator,
    about 70 to 130 ms in all, slices of 4 to 6 ms on this PC, once 20 and 25 ms in a loaded test run; until it is done, about half
    a second, the figure stays in DC3D's own pose and then eases into the stroke over 0.3 s (`K2.tk`: going straight from body3d's
    own search to the table turned the forearm 123 degrees in a frame, which the `twist` test caught); its key has the body in it (`K2.bodyN`), so a hero in another shape or with another
    tool gets its own. The head is held where the stroke lands from 0.035 s before the blow (eased: the Half-Orc's right hand
    leapt 63 to 73 degrees in the frame of the blow), and no arm is drawn out straight (the grip at most 0.8 of the arm from its
    shoulder outside the blow). Clearance in the test: 2.5 cm (about 2 cm is left as the far arm crosses the chest in the strike,
    accepted). **Known fault, the Dwarf**: his far arm reads up to 4.6 cm inside the fitted trunk 0.13 s before the blow (the test
    allows him 5 cm); from six sides it is before the vest and cannot be seen.
  - **The clock's leaps (2026-12-23)**: the game ends an action on its last stroke and work3d sets its clock to the blow (`cycle`),
    or back to the ready stance; a figure that was not there yet leapt (56 to 83 degrees of the hand in a normal frame, Wood Elf
    and Half-Orc). For a clip, before the blow, the shown time now catches up (2.5 times the pace, or what brings it there in
    0.12 s, forward or back; `K2.pt`, `K2.lead` in `update`), and the chips wait for the bit (`K2.due`; none while the figure
    waits for its table). A stroke's small differences are counted from rest to rest (`K2.vn`): the action's stroke number
    changes at the blow and the hand leapt 8 to 19 degrees there. Left: in the first seconds after a new hero the scene has
    frames of 60 to 240 ms and the stroke moves that far in one (the test judges the turn as a rate, by `info().work.dt`).
    Not the chop's: work3d fires the impact twice about 11 ms apart when its own clock reaches the action's end a frame before
    the game says so (17 of 53 blows on the old keys, 11 of 44 on the clip, 45 s of the Wood Elf): chips and sound may double.
  - The swing is level, round the body (a felling stroke): from the side the last 0.05 s shows the haft level and shortening, not
    coming down. Only woodcutting was filmed; of the other trades only the named tests were run (work-poses, work-small, work-tools, hands-work).
  - A fast action squeezes the whole stroke (as the old keys were): at the quickest tools it is frantic.
  - Old and new stand the hero in different places (each by its own impact), so switching `AFKMotion.off` moves him a step.
- **Forearm in a line with the tool** (orc at the chop's end in woodcutting, a Halfling skinning): for some frames of the stroke the wrist does not bend far enough and
  the handle lies aslant in the fist (up to about 60-100 degrees off for a few frames; most of the stroke 0).
- **Waist at the table's edge**: a Halfling's or Gnome's apron still touches the table top a little.
- **The bare left hand on the bench** lies on slightly curled fingers, 1-3 cm over the board; there is no cloth, plank or hide under it. The needle is hard to see in the fist.
- **Leather apron**: flat facets at its hips; its side corners stand off the hip a little from behind.
- *Finishes by tier (finish3d.js)*: without a `tex.glow` picture all trim glows with Worldheart, the sword's guard and pommel too. Aetherite and Sunsteel are close at the size of the fight banner: warm
  white steel with gold; the scrollwork only reads close up. The finish costs about 0.45 ms a frame more than the plain steel (hero alone, banner size).
- *Shieldwarden's looks*: Guardian - the shoulder turrets are stubs, the cloth behind the knees has ragged edges in a long stride, gold blotchy on some shoulder edges, the helm's breathing holes
  uneven. Champion - a cloth-like weave on the skirt plates close up, a pale squiggle on one greave, a dark hole in the breast's flame. Recruit - the right back strap breaks off at the shoulder blade, the quilting
  is faint, red specks on the bracers. Flat steel and blades seen square on look nearly black in a fight (they mirror the dark ground).
- *Gear pictures* (tools/afk-icons, 2026-12-23): armour is cut out of the body, so edges at neck, wrist and upper arm are ragged in places (Vowblade 15-30, Bloodreaver bracers' tops). The Cutpurse of tiers 1-3 wears nothing
  on his hands: those pictures are his tier 4-6 gloves in the lower tier's finish, a little pink at the fingertips. The Stalker's gloves of tiers 1-3 are only small green cuffs, several classes' gloves only bracers or
  sleeves, as they are worn. Trousers, boots and gloves the finish does not colour look alike from tier to tier within a shape (Hexbinder and Pyromancer boots, Stalker boots from 40). The long open coats of 70-90 (Cutpurse,
  Hexbinder) show a dark lining where the legs were. The legs' picture has the coat's or belt's lower half, which the chest's shows too.
  The Stalker's bows of tiers 10-12 look nearly the same; thin weapons are faint at 48 px (Pyromancer staffs of tiers 4-6, greataxe hafts of tiers 10-12).
- *Looks by tier, the other seven classes* (2026-12-23; the present bodies, tiers 4-6 once their new shapes are in): the masks lie on old textures, whose baked shadows, holes and colour patches stay in every
  finish. The Vowblade: brass borders on the front of his skirt and on the shoulder ragged, small cloth-blue flecks on the upper arm's steel, brass blotches on the hammer's face; his cuirass back is half steel, half
- Vowblade, new shapes (2026-12-23): vow4_helm has a few torn flakes between the crown's rays at the sides and back, close up; vow3_helm jagged hair ends over the neck guard; vow3_shield's rim knotwork rough; the gold on vow4's front skirt strips ragged close up;
  the lower halves of the vow3 and vow4 shields go dark in fight light; vow1_hammer shows a round eye hole. vow3, vow4 and some pieces a little over the size aim.
- Pyromancer, new shapes (2026-12-23): pyro3 and pyro4: the mantle's texture stretches at the left shoulder blade with the arms raised, a small grey patch on the back of a boot; pyro3: small dark notches on the shoulder plates' lower edge, a strip of sleeve
  stretches at the armpit in a cast; pyro4: a thin line of the collar's rim shows through the hood's back, one or two orange flecks on the back plate; pyro1: the apron straps' edges on the back uneven.
- Lanternbearer, new shapes (2026-12-23): lantern1: a brown strip on the back under the mail, the tunic opens a little at the armpit in a cast, blotchy hand skin close up, its pierced lantern hardly glows; lantern3: the breast collar's gold rim slightly jagged;
  lantern4: the breast sun's ray tips stand 2-3 cm off the plate, a faint leaf-shaped stain at the back hem, a hard edge under the belt's gold band, square gold patches on the hip plates, the backs of the hands smooth in places; the sun mace is seen edge-on from the front.
  `lantern.sh` alone does not remake lantern4 (cuff weights and wrist landmarks were done by hand).
- Cutpurse, new shapes (2026-12-23): purse1: ragged pouch edges close up, a lighter brown strip between breeches and socks; purse3: the knives on the chest strap read as a dark tangle close up with small torn spots, the breast's tooling smeared beside the
  front seam; purse4: patches of outer leather in the tails' lining (seen from low in front), a sliver of the back collar under the coif; all three: finger ends angular in extreme close-up. His making needs his own versions of six shared scripts (CLAUDE.md).
- Bloodreaver, new shapes (2026-12-23): ~~the left armpit looks torn in the wind-up~~ (cured 2026-12-23, `looks/armpit.py`; left: faint long streaks in the skin under the raised arm, close up; reaver4: for one moment the shoulder's fur swings round to the
  front of the raised arm, a few small tan specks; the tier 4-6 body has a grey smear on the upper arm, as approved and not touched).
  Also: faint upright streaks on the front of the neck; reaver1: a small flap behind the left shoulder strap, dark wedges at the nape under the cap, a small grey tip by the fist from the side; reaver3: the fur on the back flatter than on the shoulder, the
  collar's inside dark with a hard edge, a brown patch under the shoulder fur, pale patches on the bracers, hem plates and buckle muddy brown at tiers 7 and 8; reaver4: the axe's bear reads like an ape, glossy bracers, small black gaps between the skirt's scales.
- Hexbinder dead: a corner of the coat's hem can dip up to 5% of his height under the ground (hex, 25 falls: worst 0.05); the body itself lies on it.
- Hexbinder, new shapes (2026-12-23): ~~after the death fall the robes are hollow and hex4's skirt fans~~ (cured 2026-12-23, body3d `fallNet`; left: a few dark scraps of lining on hex's and hex4's legs, a small pointed corner of hex4's coat in some falls, the coat bulky for a second in the fall); hex3: with the arm fully raised the sleeve's edge at the armpit is ragged and a small dark tear shows on the back of the
  upper arm, no moon on a bit of the hem at the right hip, a thin violet fringe on some plate edges at tier 8; hex1: the neckline at the cowl slightly jagged; hex4: a corner of the lining sticks forward at the front hem from the side, the lining at the back slit
  patchy, the back half of the circlet is leather, not bone. A loose curl of hair off the jaw (in the present head too).
- Stalker, new shapes (2026-12-23): stalker4's bow: both limbs carry nearly the same bark, a very white ring at the grip at tier 11; its cloak covers part of the lowered hood's gold leaves, the skirt's inner side ragged beside the thigh from low in front, a scrap of boot colour on the back of the skirt in some
  steps, a reddish spot beside the brooch's gem at tier 12, mottled upper hip leaves; stalker3: the leafed bow a little shaggy close up; stalker1: ragged edge between skin and wrist wrap close up, a tongue of leather behind the left boot top when the knee bends, a
  pale patch on the belt at the left hip.
  cloth, as painted. The Stalker: a few green patches on shoulder, collar and belt pouch; the acorn at her throat keeps its own colour. The Hexbinder's belt stays as painted.
- *Tier 4 is worn as painted* (`AS_MADE`), so beside tiers 3 and 5 its trim is brighter (the war cap's steel, the bow's brass) and its boots redder.
- *Leathers*: Heavy and Void, and Dusk and Wyrm, are close at the size of the fight banner; Sunscale is still the loudest of them. Scales lie one way at a time: at a shoulder's side their rows break in a narrow seam.
- *Heartsilk's thread* runs along the hem the mask finds: on the Pyromancer's torn hood it breaks into short pieces. *Damask* on Sunsilk and Aetherweave hardly shows at the banner's size (meant to be faint).
- *A change of tier*: DC3D still builds its own hidden figure for the new gear in one go (100-300 ms the first time).

## Joints (twist3d.js trial, 2026-12-23; measured with tools/afk-heroes/twistcheck.js)

- **Woodcutting, the left hand's roll on the haft is not decided**: over three strokes in a row the left hand's roll about its forearm at
  the wind-up was 133, 133 and 25 degrees, and after the blow -55 and -118 (the right hand: 20 to 80 every stroke). A fist on a round haft
  may roll freely and the arm solver takes another roll each stroke; the wrist is wrung by up to 130 degrees. The twist bones spread the
  roll along the forearm (the wrist ring keeps 0.87 of its area in place of 0.44 to 0.72) but the forearm's skin still turns round. It is
  the motion's to fix (work3d.js / body3d's putHand: keep the off hand's roll near its rest).
- **Woodcutting wind-up**: both fists pass before the face, the rolled sleeve covers the mouth from the front (base and orcwork).
- **Shoulders**: raised or forward arms still dent the vest's shoulder seam and the armpit. The half-way bone only takes points within
  12 cm of the joint (further out it blew the back up); the bodies' shoulder weights reach over the whole upper back, so a real cure is
  better weights there (register.py / stage3) or a collar-bone joint, not more bones at run time.
  (2026-12-23: `looks/armpit.py` is that cure for one body: the chest's side taken off the arm and the triangles between them painted as skin. Done for reaver1, 3, 4. hex3's ragged spot is another thing: its shoulder plates fold when the arm is fully raised.)
- ~~**The dead floated**~~ (cured 2026-12-23): every class lay 1 to 25 hundredths of its height over the ground (the Lanternbearer most): DC3D lifts a corpse by its own hidden figure's robe, cape and tail and by loose boxes round held gear. body3d `rest` lays
  our own skin on the ground. Left: skirts of the Pyromancer, Lanternbearer, Vowblade, Cutpurse's long coat and the Bloodreaver's war kilt still stand round the dead legs stiffly and are open at the hem from low down (only bodies with a `skirt` mask fall as cloth:
  run `looks/skirtcloth.py` for them); the Stalker's waist has no in-between bones (her strap and cloak are laid on the plain ones).
- **Triangles between arm and trunk**: the image-to-3D meshes are grown together under the arm and between the thighs; those triangles
  stretch 3 to 7 times their length whatever the skinning (upper arm, thigh and hip rows of twistcheck's edge column).
- **Rigid armour bends**: pauldrons, vambraces and greaves are skinned like cloth; an elbow or knee guard bends with the joint.
- **A rolled upper arm or thigh** still wrings the shoulder or hip: their twist bones are made but not used (`AFKTwist.ROLL`): with them the
  upper arm's rings lost up to a fifth of their area (sleeve points that share the trunk kept the roll, their neighbours did not) and the
  shoulder blades swelled. A hand rolled more than 115 degrees: the rest stays at the wrist.
- Each new bind of a body left one skeleton texture on the GPU (after every death or change of look): fixed here (freeOwn).

## 3D places (house, 2026-12-22)

- House: the hero's way is a list of points by hand (a room's `stand` `via`): new furniture must keep clear of it. Trophies are small at 1600x900.
- House: lamps throw no shadows (point lights are unshadowed everywhere in AFK).
- **The big rooms (2026-12-24, housekit3d.js, house_hearth3d.js)**, what is not right yet:
  - From room to room it is a held picture that is wiped away from the side (0.57 s), not a walk through the door; where both heroes stand near the wipe's edge they are seen together, faint, for a frame or two.
  - Garden and kennel (houseyard3d.js): the trees beyond the wall are flat pictures (art/house_far.js) and stand still in the wind; the paler animals' ground (the run) is one tone of green. `FAR` and `far` there are no longer used.
  - The kennel's hound is the wolf's model at a hound's size (its young one too), standing still under the hand; a Halfling's or Gnome's hand lies behind its neck, mostly out of sight. The hawk's wings are always spread.
  - The still room and the larder (`house_still3d.js`, `house_larder3d.js`): levels 1 to 3 of each share a stone floor that changes little; the larder's great casks are cut by the banner's left edge at level 4, and its fish, cheeses and wine are the same whatever the hero has in the bag; on a phone the distilling tower, the cauldron and the wine wall are out of the picture; the globes of the tower show flat colour, no bubbles.
  - The travel chest the short heroes stand on at the range is as big and black as ever.
  - The worst frame when the House page is opened again is 36-41 ms (24-29 in the old house); the opening itself is shorter (0.2 s, was 0.35).
- First opening of the house: what is left are single steps in files that were not touched: DC3D's hidden
  figure (m3d.js `dcTemplate1`: one part file unpacked and built in one go, 30-60 ms), the reading of a body's hands (hands3d `build`, 35-50 ms a body, once), the page's own redraw in the first frame (25 ms).
- Props: `loom_big`'s pattern is soft blotches; `forge_bellows` reads as a barrel; `copper_still` lost its hammer marks, its flask is opaque; `herb_bed`'s plants are photographs on crossed cards (close up they show);
  a pale patch on `dog_kennel`'s roof; two `bookcase_full` side by side are the same.
- Test `work-small` takes 2.5 minutes in one block: split it by race as hero-body was.

- New-game screen: the Bloodreaver stands right of the middle in the big picture (the raised axe widens the frame).
- Tool pictures: the pickaxes of tiers 1, 2, 3 and 5 have an axe-like blade at one end (a mattock); the first-round axes and sickles of 8 and 10 are plainer than their new neighbours 7 and 9;
  rods 6, 7, 9, 11 and 12 show a second short line at the middle ring; the Heartstone in the Worldheart ring is an oval, not a heart.
- `afk/icons/class_*.webp` show the old heroes (hooded or armoured Humans); nothing asks for them now, the hero lists use `people_<id>` (right race; the Gnome there is an old woman, in the game a bearded man).
- One race a class (2026-12-22): the fit code and numbers for a set on another race's body (body3d `on`, `small`, `max`, some of `HEADW`) are no longer reached; left in.
- Realm places: rivals of one class share one body and one set of work clothes, so at most one of a class is about in the market and the guild hall; the hero's own class never is.
- Hall's showpieces (showcase3d.js, 2026-12-24): 25 of the 38 trophies have 3400 to 5600 triangles and their colours from the front only: smeared on the sides, which the slow sway hardly shows (thirteen
  have pictures of their own that go round since 2026-12-25: `tools/afk-hall/5_fine.py`, the way for the rest, about 0.45 MB a piece). Some mounts keep small tears from their first bronze (the ram's gears). On a phone the Back button and the arrows lie over the neighbouring pieces, never the middle one.
- Those thirteen (2026-12-25): the pelt's markings are painted on from the front, so the undersides of its paws and border are plain; its short fur is relief only, no hairs.
  Whitemane's Mane is heavy modelled locks, not hair (TRELLIS runs out of memory on loose hair), its frost and rings are paint that hardly shows; the Deepdigger Claw has six claws, its fur is relief; the brass pin of the Jarl-Giant's Torc stands in the ring's opening;
  the knuckle's signs are grooves in the light only (painted, with the relief of a groove), flat from the side. Stepping to one of the ten of `grand2.js` takes 0.1 to 0.2 s longer than before.
- Hall's showpieces: the picture on a claimed realm first's shield is flat paint with simple shapes; every questline's title has the same emblem on its banner (quill and scroll), one a zone would be better.
- The Warlord's Brass Beard-Ring: its braids are modelled twists, not hair; the tufts at their ends are ragged.
- The Captain's Tricorn: the feather is a thick plume from the side.
- The house's trophy hall still has its own coarser pieces (`trophies.js`, fourteen made in code) but for the thirteen fine ones, which it takes from the great hall's `grand.js` (2.7 MB) and `grand2.js` (4.6 MB), each loaded there once one of its fine pieces is found; those have all 38 better and could replace them.
- Hall: a hero on a plinth is also at the lectern: two of them if both came into one view, which no spot shows.
- A Hexbinder at rest without a grimoire holds the empty hand a little out before him (his portrait too), as if a book lay in it.
- War camp: the mounts are standing models without motion.
- Phone (390 wide): the camp's four heaps do not fit in the first view (the arrows go to each); names of the heaps only show at the heap.
- Realm places: gems share the ore crate's model, fish the food basket, essences and elixirs the bottle crate, fibre the cloth. The camp's far hills are flat.
- A Bloodreaver's greataxe rests on the shoulder beside the head in peaceful places too (its set has no other rest that keeps both hands on it).
- First opening of the realm's places (2026-12-23): worst frames 51-148 ms in the market, 60-73 guild hall, 67-92 war camp, 60-71 great hall (114-296, 125-128, 212-217, 238-452 before); everyone stands in the market after
  1.6-2.5 s (2.7-4.7). Left: the same two steps for every new race and body; the war camp's first drawn frame (67-92 ms, nearly all of it on the card).
- The first seconds after a new hero is made stutter (a frame of up to 0.28 s): the new-game screen's portraits still waiting are drawn on. Seen 2026-12-23, not looked into.
- `goods_herbs` is 1.2 MB (the limit set for a piece was 1 MB).

## Saved for later: Depthcrawl (its code and models, shared with AFK)

The user, 2026-12-22: no more work on Depthcrawl for now, only AFK. What can only be cured in depthcrawl.html or its models is written here and waits until the user says so.

- **RS-991 is not on the playable link yet**: the artifact (HbAcDu7KguzBDBaXMuopFz) still has RS-990. The branch, the changelog and the itch zip are at RS-991. Missing: publishing `depthcrawl.html` and `models/deathknight.js` from
  `C:\Users\c0nan\c0nan666-rs985` (this session may not attach files from there without `/add-dir`).
- **Depthcrawl tests that fail without being on its known list** (2026-12-21): `rs438` and `rs964` fail on RS-985 and RS-987 alike;
  `deaths`, `rs710` and `rs984` fail now and then under `--jobs=2` and pass alone; the kit tests (rs962 to rs983) need `models/*.js`
  as LF in the working tree (a fresh checkout gives CRLF).

- **Kit monsters' skin stretched in death** (both games, 2026-12-22; longest edge growth over 8 falls, share of the height; Depthcrawl's probe `t_zstretch`, cure as the death knight's `tools/mob3d/armstray.py`):
  uwight 0.19 (hem), soldier 0.17 (right hand to thigh), vrock 0.15 (arm to wing), treant 0.13, yeti, piratecaptain, firegiant, greaterdemon 0.12, king, mummy, dagannoth 0.11. Worst to see: uwight, king, greaterdemon.
- **Waist twisted in death** (both games, 2026-12-22): in about a quarter of the death knight's falls the trunk ends turned more than 120 degrees at the waist, which pinches it thin: DC3D's shared ragdoll, so
  likely every people-shaped monster.
- **Kit monsters' closed hands** (both games, RS-991): the goblin's, ogre's and hill giant's weapon hand, the stone golem's hands and the duergar scout's crossbow hands are as before (closing made them worse);
  the off hand sits crooked on the shaft in parts of the greatsword and greataxe blows and the fists overlap on short hilts; a finger of the duergar looks ropey round the shaft; the king's thumb is thin; coarse finger
  tips on the wight, warlord and iron golem; a scrap of the soldier's cloth stretches at the wrist in the thrust.
- **Death knight** (both games): a sliver of heel shows through just above the cape's hem in a few steps; a small dark notch at the left hip plate's lower rear corner.
- Fixed in Depthcrawl RS-991 (38e9512), m3d.js and models/deathknight.js regenerated here 2026-12-22: hands closed round what they hold; the death knight's hollow shins, the hip plates drawn out in death, its cape
  through the back foot.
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
- The quest tracker could list a second quest.

## Sound (2026-12-23)

- Nobody has listened to it while it was made: clips were chosen by what their pages say, by spectrogram and by an audio-text model (CLAP). A listening pass should come first; how loud a sound plays is `GAIN` in `sound.js`.
- Doubtful clips (weak match or an odd picture): `bow_draw`, `wear_cloth`, `t_awl`, `t_file`, `t_splash`, `step_water`, `f_insect_a` (a real ant, magnified), `f_owl_h`, `f_woman_a`, `level` (two bowls, one cleaned by its author),
  `cast_hex` (whispers played backwards), `f_iron_a` (a groaning gate), `b_hall` (wind round a cabin, only its lows), `f_dragon_d.0` and `f_demon_a.5` (their pages call them a dragon's breath and a velociraptor: voices, how made is not said), `f_man_d.1` (close to the microphone, saturated).
- No real CC0 or public domain recording was found of: a wolf's or bear's fight as such (dog, bison and pig growls stand in), a panther (house cats slowed down and two lions), a dragon (alligators, a hot spring called Dragon's Mouth and
  slowed growls), a hawk's fight cry (eagle and osprey), sea monsters (a humpback, frogs, the spring), giants and demons (men's voices slowed), a jester's laugh good enough (he sounds as the other men), a hammer drawing sparks on armour for the Sundering Blow
  (the shield slam deeper, with steel), a spoon in a pot (cooking only sizzles).
- One man's voice does most human foes and seven heroes, pitched; the Stalker has one woman's gasp at a few pitches and shouts nothing.
- Women foes (hag, dryad, succubus) share a screech and that gasp.
- The surroundings loop every 10 to 34 s; two or three at once of different length hide it, a very attentive ear may hear a bird come round.
- The house has one bed for all rooms (the yard and the forge too), rain or thunder of the scenery's weather is not tied to the picture.
- A sound asked for while its file is still coming is left out: the first foe of a new family may be mute for a blow.
- Music (2026-12-24): nobody has listened to it either. Chosen by the pages, pictures of the sound, loudness, key and tempo estimates and CLAP; the user should hear the three pieces and may veto (reserves: `tools/afk-sound/README.md`).
- Music: one piece a mood (1:25 to 2:26), so it comes round every 2 to 4 minutes; no own piece for rare beasts and elites; town and wilds are both a guitar alone (no lute, harp, gamba or recorder recording that is certainly CC0 was found);
  mono; the delve's piece is the first part of a longer one and ends where that part does.

## Recorded motion at the benches (2026-12-23)

- The work on the benches (`benchwork3d.js`) stands still: no stitch is added, the ring does not change, the cut does not grow; the cloth does not give under the hand.
- The ring is a big one (3.7 cm) so that it can be read; from the game's camera it is still a few pixels. The cut in the hide shows only close. At each tap the square pale flecks of the blow cover the ring for a moment (they are bone-coloured, not metal).
- Tailoring: the needle is too small to be seen from the game's camera; the Gnome's waist touches the table's edge; the Dwarf's forearm goes up to 3.2 cm into his clothes (limit of the test 3.5).
- The Tiefling's left hand is read as half closed: two of its fingers stay about 2 cm over the cloth and the hide. Thumbs stay 1-3 cm up on most.
- Leatherworking: the round knife is held upright and cuts with its lower edge; on the short heroes it looks a little stiff.
- Tailoring: in one of the five stitches the Human's elbow comes up to his shoulder's height (1.3 cm over it) as the thread is pulled; all others stay below.
- An action cut short in the middle of a stitch takes the arm back to the start in 0.6 s (`back` in work3d's TRADES): quick, but no leap.

## The joiner's shop and the tannery (workshops3d.js, 2026-12-24)

- Nobody but the hero works there, and nothing in them moves but dust, steam, coals and lamplight: the pole lathe stands still, the lamps do not swing.
- The hide on the small frame at the far left (the file tanning_frame), the salt barrel and the goods keep their files' own colours at every tier; the hides made in code are dyed.
- On a phone only the middle of each room is seen: the joiner's bench, window and boards, not the lathe and the shields; the tanner's frame, shelf and coals, half of the vat, not the fleshing beam.
- The back walls are clean and even; the joiner's bare floor on the left is empty from close by.
- On a cold page the joiner's shop is there about 0.2 s later than the clearing it replaces (1.4 against 1.15 s, mean of 8), and its workbench and the goods (files of their own) come in up to 2 s after the room.

## The mine (mine3d.js, 2026-12-26)

- The crystals only look like glass: nothing behind them shows through, and a big one seen from very near has a plain face where the light falls straight on it. The lumps of the other ores are cut in code.
- The splinters lie on the floor for about two seconds and are gone: no heap grows under the face.
- The face does not change as it is worked: no hole grows, no lump falls. The cart is always full.
- For a short hero the camera stands nearer: the cart is half out of the picture. On a phone the drift, the cart and most of the track are never seen.
- The puddles mirror the lanterns only, not what stands round them; on a phone they are little more than wet ground.

## Saltmarrow Coast (coast3d.js, 2026-12-26)

- The breakers are one sheet: they stand up and turn white, no lip curls over and falls. Their crests are rather straight.
- The first opening after loading takes about 3 s (the shingle's picture is worked out in small steps; before 1.2 s), later ones 0.3 s.
- A frame costs up to a tenth more than the swamp did (measured with other work on the card, so roughly).
- The cliffs' rock looks a little brushed close up; they and the stacks are only made to be seen from the beach. The wreck's ribs are straight at their tops and end in clean cuts, its planks step down at their ends.
- The sail's torn edge is a little jagged without smoothing. Kelp are flat ribbons.
- The water does not splash round the feet of the wreck or the groyne: only a ring of foam. The mount stands before the bow.

## Brinewrack Reach (brine3d.js, 2026-12-26)

- The tide pools give back the sky, not the hero, the foe or the wreck. No splash where feet step in them.
- The white water is one sheet: no lip curls over and falls. The bursts of spray are soft sprites and look a little like cotton close up; seen side by side their puffs are alike.
- The reef's teeth are drawn up out of a sheet: no overhangs, and what runs down them after a wave looks like stripes for a moment.
- The hulls' planks are the material's: flat but for the wales, ribs and lids. The lying hull hides behind a big foe, and its poop is cut off by the banner's upper edge while the camera is near. The stern's windows are painted.
- The rock on the reef's top repeats every 3 units (two layings, turned): on a turtle's wide picture the barnacles run together to pale patches.
- Lightning lights only the cloud, haze and wet ground, not the figures; there is no thunder (no new sounds). The rain does not wet the figures.
- The first opening takes about 1.5 s (the rock's picture is worked out in small steps).

## Ashdune Waste (dune3d.js, 2026-12-26)

- The paving under the fight is drawn in the sand's shader: from the side its slabs have no real thickness, their edges only a painted shade. Only the stones beside the road and between the dunes are solid.
- No footprints, and no sand thrown up by steps or blows; the sandworm's ring of clods is the model's own and does not take the sand's ripples.
- The dunes' own shadows are worked out once for the land from 13 left to 21 right and 29 back; the dunes further off have only their lit and unlit sides.
- In a gust the streamers lie over the fighters' feet and shadows for some seconds and take contrast from the ground.
- The jackal is small and pale: of the foes it stands out least. On a phone the crests, the worm's ribs and the awning are mostly behind the cards.
- The bandits' awning is cut off by the banner's upper edge; its cloth and the rags swing by formula and do not touch the poles or the sand.
- The well's bucket swings with the wind but casts no moving rope into the shaft; the shaft is a black disc.

## Wyrmspine Heights (ridge3d.js, 2026-12-26)

- The first opening takes about 2 s; where a page may not start workers (the hosted phone page may) nearly 4, as the pictures of rock and chips are then worked out in small steps.
- On a phone the forest wyrm's head goes past the picture's left edge (it did in the old place too: scene3d's camera, not the place).
- The ridges are sheets hung from their crests: no overhangs, and the furthest peaks are smooth. The left ends of the big plates look a little like cut boards in the wide picture of a dragon.
- The sea of cloud drifts and heaves but does not break up; cloud shadows go over rock and cloud, not over grass or figures.
- The boulders' cracks are one picture laid from three sides: the same crack can be found twice on the biggest. One boulder by the bridge stands on a narrow foot.
- Grass blades are DC3D's: single stiff blades near the camera. Wyverns in the sky are a few triangles, the nest's shells plain.
- While the camera is near, the nest is cut off by the banner's right edge; on a phone nest and bridge show only with the bigger foes.
- Nobody's steps move the scree; pebbles fall without a sound (no new sounds).

## The sea over the fighting ground (coast3d.js `flood`, scene3d.js `SHALLOWS`, 2026-12-26)

- The smallest heroes (Gnome, Halfling) stand in it to the hips or the belt. The Stalker's wolf is lifted so that head and back are out: it swims without paddling.
- Hems, capes and cloaks go into the water as they hang: they neither float nor get wet. Steps sound as on dry ground (no new sounds).
- A beaten hero lies under the water for a second or two until it has run off.
- The giant shark's snout rises to a man's head and over the Gnome's in its leap. A blade aimed at its sunk snout can stop up to 30 cm short (the Bloodreaver's cleave, 32 cm; most blows 0-9 cm).
- Fire and smoke are cut off straight at the water's surface; the blood is square dots (DC3D's).
- A dead shark drifts toward the camera with DC3D's fall. The plesiosaurus floats on its back with its neck under water.
- Older, seen here: on both shores the sea is drawn over the Bound Spirit where it stands before it (dry ground; put right only while the sea is in).

## The enchanter's chamber (sanctum3d.js, 2026-12-24)

- The stone is held up over the ring, beside the plinth, not over the piece that is enchanted (the motion and its place are as they were); the Gnome does not reach the plinth's top.
- On a phone the standing stone's wheel, the chart and the window's upper half lie behind the cards.
- The pieces on the plinth (blade, shield, helm, bracers, amulet and ring) are simple ones made in code, the same at every tier and for every class; chest, legs and feet all show the bracers.
- The faint first essence is grey and white by its icon: its lines look like chalk between two works.
- The lectern, the desk and the tall bookcase are files of their own and come in after the room on a cold page.
- The bed of sound keeps its faint crickets from outside the window (`night`).

## The library, the tower and the shrine at home (house_library3d.js, house_shrine3d.js, 2026-12-24)

- From the House page to the tower and back the picture fades over (they are one room, 30 m apart): nobody walks through the arch, and the hero is out of sight for up to a second while the other half is built.
- Seen from the library the tower is a small copy with the standing stone and candles only: no hero, no plinth; its marks are pale blue whatever essence was last used, until the tower has been seen.
- It is always the same late afternoon at home, so the enchanter works by sun and candles there, by moonlight in town.
- The upper half of the shrine's side wall is bare at levels 1 to 4; its candle banks and candle stands stand before the windows from level 5.
- On a phone the library's wall of books is mostly out of the picture (the desk, the fire and the arch are in it); the shrine's rose is whole, its benches are cut.

## The smithy (smithy3d.js, 2026-12-23)

- Nobody but the hero works there: the bellows, the grindstone and the chain stand still, the bar in the fire is always the same one.
- What the hammer strikes on the anvil is work3d's cold dark bar, not a glowing one, and the blow's flecks are square from close by (both as before).
- The field stone of the back wall is the house's (large rounded stones with even joints); on a phone, where little else is seen, it looks a little tidy.
- On a phone the hood and all that is right of the forge lie behind the quest card or outside the picture; the fire and the ash hole are seen.
- Colours given in code are taken as they are (colour management is off in the game): a grey of 0.4 comes out light. Look before trusting a number.
- Going to and fro between smithing and mining leaves one geometry a round on the card; it did before the smithy too, not searched for.

## The forge and the loom room at home (house_forge3d.js, house_loom3d.js, 2026-12-24)

- Forge: the copper hood of level 4 reads as dull red metal, hardly any gleam. On a phone neither the armour on its stand nor the jeweller's corner is seen from the anvil.
- Forge: while a ring is made the open door to the armoury takes the left third of the picture (the task card lies over its upper half).
- Loom room: the loom stands still; on a wide screen the clothes rail and half of the loom lie behind the cards, the fitting corner of level 4 is outside the picture on the right.

## The tailor's shop and the jeweller's workshop (finecraft3d.js, 2026-12-24)

- Nobody but the hero works there: the loom, the scales and the furnace's crucibles stand still; what lives is the candles, the fire, the dust and the stones' glints.
- On a cold start the pieces made from files (basket, crate and chair; scales, chest and iron door) come in up to a second after the room; the room itself may stand about half a second later than the old yard did (wood and plaster are painted first). On a switch it is quicker than the yard.
- On a phone the upper half of the walls lies behind the cards: of the tailor's window the sill and the seat, of the jeweller's necklaces nothing is seen.
- The clothes on the rail are simple shapes, their sleeves stiff; it shows only from close by. The velvet is the house's cloth, dyed dark: its weave shows close.
- The bench's glass globe does not bend what is behind it, and its spot of light does not fall on the ring or the hands.
- The stool stands behind the hero: he sews and sets stones standing (his motions are as they were).

## The trees of woodcutting (2026-12-23)

- The banner shows trunks up to about two metres and the low boughs of the trees behind: a whole crown is never seen, so height and outline (the tall ironbark, the cone of the starpine) tell little; bark, wood and leaves do.
- The grass, the rocks and the hanging vines of the clearing are the same for every wood (the vines are green beside ghostwood too).
- The chips in the air are the scene's square flecks in the wood's colour, no splinters; the chips on the earth are real wedges.
- The notch is as deep as the bit goes in and stays so: the tree is never felled, a new action does not close it.
- Worldroot: the roots are lobes of the trunk with a bark picture of roots over them; close to, some of them are flat. Its glow is faint by daylight.
- Without its file a wood is the plain oak of before (told once in the console), whatever the tier.
## Work at home (house3d.js, houserooms3d.js WORK, 2026-12-23)

- When the next task is another trade with a room, the picture goes there as through a door; the hero is at the work after 3.6-4.1 s, no sooner than on foot before (3.3-3.6 s); why it takes so long was not searched for.
- From a cold page the cook is seen after about 1.9 s (3.4 s before 2026-12-24).
- The benches of jewelcrafting and tailoring are there only while that trade is worked.
- The leatherworker's bench, the cook's stand and the sawn timber on its trestles are there only while that trade is worked; the leatherworker's takes the place of the saddle horse and the half-made chair.
- On a phone the task card cuts the longer rooms short ("in your worksh...").
- About once a session Chrome's console says "glGetProgramiv: Program object expected"; it does so without the house too, nothing is seen of it, not searched for.

## The workshop and the armoury of the house (house_workshop3d.js, house_armoury3d.js, 2026-12-24)
- The armoury's figure: skin is found by its colour, so the Dwarf's beard stands there carved in wood; a scarf or a strap of skin's colour at the neck may turn to wood too.
- The Stalker's cloak and hood are not on the figure (they are cloth worked out on a living body), and the head slot's switch (helm hidden) is not followed.
- Boots, gloves and trousers are always the chest's look, as on the hero: an empty slot is not seen on the figure.
- A Gnome's, Halfling's or Dwarf's figure stands on a block to be looked in the eye; the hero looks up at it with folded hands instead of rubbing it.
- The Pyromancer's censer lies on the bench with its chains standing up.
- The timber on the workshop's trestles is of the wood last sawn there since the page was loaded, birch or the like after a reload; nothing of it is saved.
## The big house: trophy hall and vault (house_trophy3d.js, house_vault3d.js, 2026-12-24)
- Trophies made from pictures have about 1000 triangles and a front view of 176 points a side for colour: good at the banner's size, coarse from close by, smeared on their sides.
- Fourteen of the 38 trophies are still simple shapes made in code (`HANDMADE`: horns, teeth, rings, the veil).
- The camel's ribs and the ram's gears among the bronzes are a little torn.
- The lower row of bronzes on the right stands partly behind the long table's candles and jug; on the desktop the task card and the quest card cover much of the left wall.
- On a phone only the right half of either room is seen: of the hall one bank of trophies and part of the fire, of the vault neither the grille nor the chests.
- In the vault the coins the hero counts do not move; the door does not swing, it stands open from level 5.
- The gilding of the kit (`gold`) is pale in strong light.
- Four pieces of the old small house are used by no room any more (art/props dog_kennel, herb_bed, herb_box, loom_big; 2.7 MB): the phone link leaves them out (`UNUSED` in tools/afk-phone/build.py), here they could be deleted.
- On a page a few seconds old going to the hall drops frames of 0.3 s: the fight's figures and the hero's body are still being made then (the same with no finds); on a settled page the worst was 17 ms.

## Glow and soft shadows (post3d.js, 2026-12-24)

- Not tried on a real phone: how much it costs there is unknown (the Menu can switch it off).
- Tier 12 glow: the Stalker's cloak hem has one bright patch of leaves behind; the orange lining of the Pyromancer's hood glows a little as a whole.
- No glow of their own yet: the candles in the skulls of DC3D's bone heaps, a gem's or a jewel's inner light, dim castle windows (left out on purpose: not lamps or too small).
- Drawn flames (additive) differ by a few pixels from one draw of the very same moment to the next; cause not looked for (the test `gear-glow` leaves them out).
- In the forest and on snow the change is hardly seen. The soft shadow is worked out at half size: fine grass gets a little of it all over.
- The three.js skills of majidmanzarpour/threejs-game-skills (MIT) have recipes worth trying: smoke that fades where it meets the ground, flowing noise for spells.

## The first 20 levels (measured with afk/test/early.js, 2026-12-24)

- Coins still pile up, less than before reforging and lessons: a hero who does everything and uses both (early.js, 8 classes, one seed) holds 10,300 at level 10, 23,600 at 20, 79,000 at 30 (13,400, 57,000 and 164,000 without them). What is left at 30
  is kept by choice: the test player stops reforging once a bonus is worth 2.5% of the hero.
- Fights to level 20 take 7.5 h in early.js (9.2 before; 11.3 h with the trades, target 12): the Fen and Barrows quests now pay before 20. `balance.js`: 8.9 h (9.4 before). Levels 45 and up are as before.
- Half the hard guild orders (45%) are past the trade when they appear, as meant; a hero whose trades are at 1 gets only tier 1.
- In the summary of an absence "(4 rare)" is drawn as a small box on a line of its own (it takes the style of the rare beast cards).
- One night away (4 h count) still takes a level 2 hero to 11-13; the second one, with the full 12 h, to 23-24: level 20 still comes on the first day of playing twice a day.
- Quests (2026-12-24, early.js with the player as it is now: quests come first, a third of the time trades): no quest to work on for 8-9% of the hours from 10 to 30 (94-96% before), longest wait 1.4 h at 10-20, 3.5-5.1 h for one
  begun before 30 (it runs on past 30). From 30 to 35 more than half the hours are without one (29-35% from 10 to 35): both lines are done by 33-34. A hero who takes each quest only from a level before its own (`--patient`)
  has none to work on for 39-43% of the hours from 10 to 30, longest wait 6-9 h.
- Above 30 the zone quests fill only a part of a band (24% of the hours at 35-50 down to 9% at 90-100, `early.js --only quests`); bounties fill the rest from level 20 on (2026-12-24): never an hour with neither, measured to
  level 38 in play and on standing levels 25, 40, 60 and 90. They are hunts in numbers, not stories.
- Bounties: a rare beast is luck. The card says 0.8-0.9 h, for a hero with all the systems; without tempering it is 1.0-1.2 h on average (measured), and one can take three times that. It pays by the average, 3 tokens.
- Bounties: elites take 1.2-1.4 times what the card says in Fine gear without tempering, the Stalker longest.
- Bounties: only goods come in the long size (3-4 h); foes stop at 400, about 2 h.
- Bounties: goods sold, crafted or turned in elsewhere take a goods bounty back; only the card's small line says to keep them.
- Bounties: a hero whose next one is mostly found where it fights now meets the same few zones for long; a swap or another hunt changes it.
- early.js with bounties (3 classes, one seed): level 35 at 45.4 h, 43.6 before (the heroes lie 43.2 to 48.6 apart, so partly luck); 20 and 30 as before.
- A quest opens as soon as the one before it is done, whatever the hero's level: its level is only told. A hero who takes them up early has the band's quests done early.
- "Reach level 97" (The Prophets' Lie) holds the last quest of the Gate back for about 50 h after its hunt.
- Food hardly matters before level 20: 6 meals eaten by the full player, 8 by one who only fights (63% of the time with no food at all).
- The elites are a wall, then nothing: owlbear 13% won at level 4, 100% at 5 in good gear; a hero who only roams with few pieces of gear loses to it 3-4 times at 9-12.
- A hero who only fights fills the 40 slots: about 100 pieces are sold by themselves by level 20.
- Crafting one-bar gear and salvaging it still gives about 0.75 essence a bar, a faster way to essences than fights.
- Crafted armour of tier 1 sells for 2.5 times its material, the amulet 2.8 (tier 3: 1.5-1.65).
- On the desktop at 1600x900 an idle hero's head can be behind the "No task" card, and between scene and log only the top 300 pixels of a page are seen.
- On a phone First steps takes 100 pixels of every page; the Hero page's numbers break over two lines ("2.40 / s").

## Reforging and lessons (2026-12-24)

- The prices follow a formula fitted to fights only (`CONST.coinHour`), at most a fifth off what was measured at 10-99; market and orders come on top, so a rich trader finds both cheap.
- Lessons were measured only to hero level 31 (early.js), reforging beyond that only by its price.
- A lesson at trade level 1 is worth twelve times what level 2 needs: a new trade goes to about level 5 at once (half an hour of its work does the same).
- Jewelcrafting's lesson is about a quarter low (the ore that comes with the gems is counted as time and not as bars).
- Below hero level 10 the lesson's price comes from a formula somewhat above what was measured (level 10: 7,100 against 6,000 coins an hour).
- What a bonus does for the hero is told against a foe of the hero's own level: Accuracy past the highest hit chance shows "hardly helps you now" though it counts against higher foes.
- A bag that is full takes one piece more when a worn piece with an open reforging offer is replaced by a better drop (it is never sold unasked).
- On a phone the toasts of the trades (level, achievement) can cover the lesson line for a few seconds.

## Mounts by the hero (mount3d.js, 2026-12-24)

- Picking a mount takes the banner from the realm's hall back to the hero; a hero at an indoor trade just then shows it only at the next fight or outdoor trade.
- In the Drowned Chapel, whose place lies under water, a mount stands on the floor like the hero.
- Against a very big foe (sea troll, frost giant) the mount's head is behind the foe; at skinning in the reeds its legs are in them. On a phone the antlers go under the cards at skinning.
- A mount stands: it looks about, crops, dozes, breathes, moves ears and tail; it never takes a step or lifts a hoof. The Destrier's hooves are one piece with its legs.
- The stag lowers its head only part of the way (further down its throat shows torn skin); its muzzle does not reach the grass.
- The stag keeps the elk kit's low head detail (small dark eyes); in strong light single points of its mane glitter.
- The Snow Elk and the Thorn Stag have the same body and pose as the Bramble Stag (one kit), the Barded Warhorse and the Cinder Nightmare that of the Destrier: only coat, tack and what grows or burns on them differ.
- The Tide Turtle is a dragon turtle: it stands on clawed legs with a crocodile's head, not on flippers as in its icon. The Barrow Hound has the jackal's bushy tail and uneven ears. Both striders stand on four legs, their icons on two.
- The Ridge Wyvern's saddle sits between the wing roots and is mostly hidden by the wings; its girth and the Frost Wyrmling's end under the saddle flap without a buckle.
- The Dune Strider is the Thornback with its thorns and horns drawn in: low bumps are left on the neck and the brow.
- The nightmare's flames give no light on the ground round it (no new lights); on sand and snow in full light they look paler.
- The eight of `mount3d_more.js`: none walks. The pony and the mule lower their heads only half way, the camel and the ram less.
- Clockwork Ram: at the nape, between the horns, the skin is a little crumpled (a clump the image-to-3D made there was pressed flat); its barrel shows single flat faces in strong light.
- Bone Camel: neck, shoulders and thighs are fuller than bare bones; its saddle is one piece with it. Its head was made looking aside and turned: it still looks a little to its left.
- Pony and mule: a small dark hollow under the root of the tail; the noseband sinks into the hair here and there. The mule's lantern hangs just under the breast strap without a ring.
- Rays: they carry no saddle; the lightning lies thick on the hind edge of the wings, and on snow in a caster's fire the violet cracks look red. Beside a hero with a long weapon the tail is behind the hero.
- Pale Seahorse: the pool is drawn, not reflecting; it lies on snow and on the sea floor as on earth.

## Blows in a fight (fight3d.js, 2026-12-25)

- The Shieldwarden's right hand sits on the hilt turned half round (the wrist leads, not the knuckles: DC3D's weapon frame has the fingers the other way than the clips); left as approved. Newer rows have `fist: true`, which puts it right.
- *Vowblade*: his short legs lunge at the longest step nearly always; against man-sized foes the hammer ends up to 13 cm short of them at the backhand and the smash (over the ground 0-13 cm). The hem of his coat shows a small tear at the thigh in the deepest lunge.
- *Lanternbearer*: the skirt's side shows small torn flaps and holes when a leg goes far forward (the models' own folds; `skirt: 1` opens it wider so the legs stay under it), and at tiers 10-12 its front is open over the leading thigh in the guard. The lantern is 4 to 8 cm clear of the mace at the end of the first blow.
- *Dragon Breath* comes 0.4 s after the first blow has landed; with much haste the next blow begins inside it.
- *Stalker*: reaching to the bow with a new arrow her string arm gets nearly straight for a moment (13 degrees of bend, tier 2).
- Bloodreaver: as the overhead chop is hauled back the haft's butt goes into the front thigh, at tiers 1-3 up to 23 cm for about 0.1 s (`fight-motion --tiers=2` fails on it, limit 20; the default tiers 5 and 11 pass);
  elsewhere up to 13 cm of it lie under loincloth, kilt or fur. His guard does not change with Blood Rage.
- Bloodreaver tiers 1-3: a pale patch on the upper back shows when he bows (the body's own art, seen more now).
- Cutpurse: when the hook comes over a main-hand blow the two blades' middle lines pass within 1-4 cm of each other; in the dash's wind-up the dagger lies up to 14 cm in the coat (tiers 10-12).
- Cutpurse: some blows stop short of the skin: Opening Strike 11 cm at a bog hag, 10 cm at a bandit. In the dash his head is close beside a low foe's.
- Low foes (fight_low3d.js, foes under about 1.24 m): the blows reach a wolf or a spider (0-9 cm, the Shieldwarden's backhand the furthest). Still short: at the giant crocodile the Shieldwarden's overhand blow (20 cm) and bash (18), the
  Bloodreaver's cleave (16); at the giant crab up to 31 cm (its body lies back between the claws, further than the longest step). The bash is only lowered 70% of the way; Smite and Judgement stay stooped for about 0.3 s after the blow.
- A left blow of the Cutpurse that comes over a right one is not aimed down by itself. The Pyromancer's and the Hexbinder's blows without mana are not lowered and stop 35 to 60 cm short of a wolf: casters' foes stand further off.
- No blow is aimed up at a very big foe. The Stalker's arrows go to 0.55 of a foe's height: over the coiled constrictor snake (aim 127 cm, skin 117) and the octopus (111, 99), whose given height counts what stands up.
- Once in many long measured fights (Vowblade, tier 8, against the wolf) the sword arm turned twice as far as usual in one frame of the backhand; it did not come back in four minutes more of the same. Once in about 25 his hammer touched the raised shield's rim for two
  frames of the backhand's wind-up (tier 11).
- With much haste (blows closer than about 1 s) a blow that comes while one is under way has no swing of its own; it lands with that one.
- The Pyromancer and the Hexbinder have their own guard and casts too (2026-12-25). The thrust's staff foot passes 1-2 cm inside the round the robe is taken for (beside the right hip; not seen in it at tiers 5, 8 and 11). The Pyromancer's
  wrist is bent up to 80 degrees for a moment in the thrust, his forearm turned far over in the hurl's wind-up. The Mana Veil, Kindling and the Bound Spirit are as before.
- After a stalled frame he catches up at about 1.3 times the speed, so that one hit number comes before the blade.
- In the follow-through of the overhand blow the shield turns up to about 50 degrees off the foe.
- In the first 0.1 s of the backhand the blade passes 6-8 cm from the breastplate; a much bulkier chest would touch it.
- *Stalker*: the bow's lower limb and the string lie up to 2 cm in the skirt's panels as the bow comes down; on tier 11 the string goes through the long coat's hem for a moment (the panels do not give way to the bow).
- *Stalker*: in the opening shots and with much haste the new arrow swings round very fast (up to 0.7 rad a frame), and two shots less than about 0.6 s apart are one arrow.
- *Stalker*: the nocked arrow touches the bow arm's bracer on tier 8 as the draw begins (wide bracers, 3-5 cm along the skin). The arrows left in the quiver do not get fewer.
- *Stalker*: she holds the string with her whole hand's hook, not with three fingers and a tucked thumb; the string is a straight line from tip to fingers.
- The block raises the shield by about a hand's breadth whatever the foe's height; it does not turn to where the blow comes from.
- Not captured in a close-up on every shape: the block (it seldom falls in the tool's window); seen in stills on two.

## The walk in the 3D places (walk3d.js, 2026-12-25)

- A boot is one stiff piece (no toe joint), so heel and toes are lifted less than the recorded man's (66% and 72%); at the push-off the tip of the boot carries him. As the heel comes down the skin at it hangs 1 to 1.5 cm over the floor
  (its points are half the shin's); the Tiefling's boots up to 2.5 cm.
- A planted foot still shifts by up to 1 to 1.7 cm in a step, most in the first step out of a stance.
- The knees do not come nearer than about 5 degrees to straight, and in the turning steps of a tight corner they stay more bent than a man's.
- The Dwarf's and the Tiefling's soles stand 1.6 cm in the floor in the idle stance (DC3D's own legs), not while they walk.
- He walks a way made of points (`via`, the aisle) and does not look for a way round things by himself: a new stand behind furniture needs its `via`. In the herb garden, the kennel yard and the larder he brushes a plant, straw and a sack at his way's edge.
- A crossing of a room takes a fifth to a quarter longer than the old glide, the workshop 29% (4.5 s for 3.5: he starts and stops); getting up from a seat adds 0.8 s.
- Going up on the chest a short hero turns while one foot is already on it: for half a second he stands with his legs wide apart, one on the lid and one on the floor.
- In fight gear the arm with the weapon or shield swings very little and the off hand of a two-hander not at all; the greataxe is carried upright before the shoulder, as in his stance at ease.
- The Lanternbearer's skirt stands out in front more than cloth would at a full step (its panels keep clear of the knee); the lit panel's hem moves as one piece.
- The Human's back of the hand has the palm's reddish colour (painted from one picture); seen now that the hands hang with the palm to the thigh.
- Footsteps: nobody has listened to them. Kitchen tiles, flags and chequer sound alike (`step_stone`), yards have the dirt step although parts are paved, a rug sounds like its floor. The bystanders never walk.

## Mobs' own motion (foe3d.js, 2026-12-25)

- The imp's wings are heard at an even pace, not with its own wingbeat (sound.js `gait`); no snake or worm is heard to slither.
- Odd ones (foe_odd3d.js): one hind leg of the crab misses its print by up to 7 cm for a moment as it turns to face the hero.
- The scorpion's sting reaches along its back, not past its head (the tail is no longer). The remorhaz have no leg bones: they only ripple. The lich glides with little arm motion.
- The forest wyrm no longer uses its breath. A snake finishes rising up to 0.6 s after it has come in, so a very early blow meets it still on the way up.
- Entrances: the sacred crocodile, Apep, the iron golem and the kraken still start with a nose or a hand at the picture's right edge.
- The death knight's left hand is up to 6 cm off the haft, the tomb colossus's 3 cm; some wrists turn fast in a blow. The golems' left-hand punch ends 0.6-1.0 units before the hero's middle.
- The kobold's tail or spear end dips into the floor for a moment as it comes in; xorn and vine horror jerk their short legs; stone golem and treant still slide a little.
- Beasts and dragons (foe_beast3d.js): the models have no jaw or ear bones, so a bite keeps the mouth as it is. Grey unpainted folds show in deep bends (mole, elk's neck, wyvern's hip); small holes in the models (jackal and wolf between the forelegs, white dragon behind the thigh).
- The tails of wyvern, dragon turtle and crocodile dip 8-10 cm into the ground.
- The first fight after loading still has one frame of 0.7-0.9 s (the same with the old motion).

## The octopus kin (octopus3d.js, 2026-12-26)
- The Kraken's first lash after it arrives can end 0.9 short of the hero (test `octopus`: 2 of 7 runs on 2026-12-26, "brinewrack lash ends 0.888"); the next one lands. Not explained: 144 blows measured one after another, blows started into one another and four more runs of the test showed none. A guess: `trail`'s speed limit in octopus3d.js.

- The end of a blow is very quick: the arm's tip goes up to 2.4 m in one frame as it unrolls (before the last tuning 1.4 m, landing further from the hero).
- The Drowned God's herald is small and its arms are near their full length at the hero: its sweeps and lashes end 12-15 cm from his middle, the others' mostly under 10.
- An arm's end goes through the hero or the ground's grass a little when it wraps round him: nothing keeps it out of his body.
- All four share one form and one painted skin; what differs is colour, scars, lights, barnacles, crest and the sac's size.
- The web stays a stiff sheet when an arm is lifted; the two brow papillae read as small horns close up.
- On a phone the ends of the arms on the far right are outside the picture.

## The mummies (foeskin3d.js, 2026-12-26)

- Side views of the shoulders and the head still show soft patches of another linen tone: no picture saw them squarely.
- The holes in the priest's mantle and the hem of his stole are ragged triangles close up; behind the king's red cloth a strip of the thigh is open (never seen from the game's camera).
- The king's red cloth swings on two bones as one sheet: in a long step it stands out before the knee, stiff.
- The three share one build and one walk; the ends of linen are flat ribbons without folds. The ember shows from the front and the near side only.
- They start their walk a little inside the right edge of the picture (as before): from further out such a shuffle would not arrive in time.
