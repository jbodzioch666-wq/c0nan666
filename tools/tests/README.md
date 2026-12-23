# Depthcrawl tests

These tests open `depthcrawl.html` in Chromium through Playwright and play through each system. Each `t_<name>.js` exports `async (page) => {}` and throws if something is wrong. The runner also fails a test if the page logs any error.

## Setup (once)

```
cd tools/tests
npm install
npx playwright install chromium
```

## Running

```
node tools/tests/run.js              # every test
node tools/tests/run.js town eco     # just these
node tools/tests/run.js --headed     # in a visible window: the GPU draws the 3D, fastest on a desktop
node tools/tests/run.js --soft       # software WebGL, for machines with no GPU (slow)
node tools/tests/run.js --timeout=40 # minutes allowed per test (default 20)
```

Screenshots go to `tools/tests/shots/`.

| test | covers |
|---|---|
| boot | the page loads and a character starts |
| rs671 | at a cube Planet's corner the land is framed on the face you're on at once (not kept on the face you came from, with the void between the arms drawn as sea): every tile round you picks, a click over the seam walks you onto the next face |
| rs672 | the Crypt Stair: a graveyard is a churchyard round a crypt; stepped onto from behind, you walk round its railings to the gate (never through them), the carving wakes, the barred gates swing in, you go down the stair into the graveyard and the gates shut behind you; no stone drawn black for want of its colours. Shot `shots/rs672.png` |
| rs674 | the dragon's lair: a crag with a cave mouth and the dragon asleep across his hoard; you walk round the crag to the mouth (its way round from behind and both sides checked to keep off it), he wakes, comes out over the gold and rears, roars once and breathes fire, the camera comes down before the mouth and shakes, he draws back into the dark and you go on in and down; asleep again behind you. Shot `shots/rs674.png` (the fire) |
| rs679 | the Folding Stair: the Great Pyramid's shape again with a jackal of Anubis on a shrine either side of its foot; you walk round it to its foot (the way round from behind and both sides checked to keep off it, the shrines and the obelisks), the capstone chimes once, the seven casing stones of the strip up its face fold down one after another into a stair (one grind, sand as each lands, no shake) through the land's cut (`g.stairCut`, `O3_PYR_PIT`), the glyph rows light from the top down with their torches, and you walk down it your own size into the pyramid; shut again after. Shot `rs679.png` |
| rs683 | half as many wandering groups: a medium world keeps about 25 (`OW_ENCOUNTER_TARGET`, was 50), a fresh world starts with no more; an old save's 50 thin out one a step, always the farthest from you, down to the target and stay there; the Wilderness keeps its extra 40% |
| rs685 | a woman's hips taper into her thighs (no ledge where the legs come out, measured at the thighs' tops in the hips' frame), her briefs cut high at the leg, a jerkin's skirt and a breastplate's lames following her hips in; a man's figure as before |
| rs686 | no clusters of sites: generator 22 keeps a site's spacing before its liked terrain and halves the graveyards - on two medium and two planet worlds no site within 4 tiles of another, no more than three within 8 of one, 4 graveyards on a medium world and none bunched; a generator 21 world keeps its eight |
| rs687 | the Drowned Temple, since RS-688 the Rotunda: generator 24 puts every other sunken temple at sea (open water 3.5 tiles round, a shore within six, out of reach without a boat; a generator 23 world keeps every one at sea, a generator 22 world on the land); the well in the seabed (floor under -2.1, the lip just under the waves), the dome above the waves and the columns under them, a boat beside it lying out past the well, the far sea open over it, fish and light; sailing onto it: one toll, the sea parts (one rush, the wall, the water down), out of the boat which waits at the mooring stone, down the stair to the floor, the doors swinging open as you come (one grind), no shake or zoom, your own size, into the temple, the sea whole again |
| rs688 | Temples to Your Size, the Guardians' Gate: every other sunken temple on the land with open land two tiles round it, nothing gathered or growing under it; the door 1.3 high (you are 0.95), facing open land, no stair cut; on each tile round it you stand clear of it; from behind you walk round it to the front and stop before its steps; one toll, the guardians' eyes kindle, the doors swing in (one grind, a light within, no water), no shake or zoom, your own size, into the temple, the doors shut again |
| rs689 | Taps at the Gate (phone): beside a Guardians' Gate, where you're nudged clear of it (over 0.75 from the tile's middle), figLag counts from the nudged spot, so a tap walks you off; a tap on the gate's door, a guardian or its crown takes you in (its tap box is its own size), and a tap on the Rotunda's dome from your boat |
| rs690 | Back in the Boat: in to a drowned temple from your boat (it waits at the mooring) and back out: the boat under you again, you in it, outside the well, and it sails off with you (it stayed at the mooring and you floated beside it). Shot shots/rs690.png |
| rs691 | Lobsters and Shoals: a lobster on the fire is a lobster (sculpted, shared between rigs, dark raw and scarlet done; a trout and a shrimp still the fish); its bag icons raw blue and cooked red; every fishing spot has three circling fish and one leaper (batched, their shader built, on screen at the spot; one leaper alone out of the water at the top of its leap, hidden between). Shot shots/rs691.png. Probe zlobster renders the lobster raw and cooked from three sides, the icons, and a fishing spot RS-692: no ripple rings round a spot. |
| rs693 | Import Without a Picker: where IMPORT's picker never opens the paste box opens after a moment (not when a picker takes the focus or a file comes); a save file dropped on the title screen or the paste box imports; a click still opens a picker |
| rs694 | The Dwarf Gate set into its mountain (RS-695: every mine about you has its cliff, and two mines five tiles apart both do, the land between them whole): the land itself rises behind the gate (no crag of its own), the ground before it as it was; the doorway open, the face beside it solid; no holes or doubled land in the finer patch, its edge on the land round it; the walk level; the open tiles round it not buried; nothing grown in the cliff |
| rs696 | Fishing, animated: the first cast (rod back over the shoulder, the float flown out from the tip and landed on the water), waiting with the float out, a miss that strikes at nothing (the float yanked up), a catch (the bite pulls the float under with a splash, the strike lifts the rod, the fish comes out on the line, swung in to the tip, into the bag) and the cast out again; a catch is marked by the real loop; nothing left when you stop. Shot `rs696.png` |
| rs704 | Loot with prefixes and suffixes in tiers: the rarity shares at cap 3; a magic piece's one or two bonuses and its name from them; a rare's three to six, its own name over its base; every tier opened by the drop's level, the top tier at 126; a rolled attack, defence or ranged bonus feeds the real to-hit and armour (and the arrows and loot filter); the tooltip's tier tags and Alt ranges; plain rune gear white, magic blue, rare yellow, worth more; an old save recoloured, a ring's recoil built in; sets drop again; an awakening weapon's roll; a boss drop rare at the least |
| rs705 | Loot on the ground: a beam for each drop, taller the rarer, a rare's sparks; each drop's name on a plate in its rarity's colour, a top roll tagged T1; one chime a kill for its best drop (none off a kill); a salvaged drop's name and gold without a beam; the loot filter's rarity row and top-roll guard, an old filter's defaults |
| rs706 | A base's own bonus and the skilling suffixes: every weapon, bow, staff and most armour has one built-in bonus (a dagger crits on 19, a platebody's damage reduction, a wizard hat's magic find), plain and its price unchanged, shown above the rolls; old pieces get theirs once; thirteen skilling suffixes only on hats, gloves, boots, capes and jewellery, their xp and double-haul text, the xp they add |
| rs707 | Essences and the smith's anvil: the four essences as resources, their drop shares, old Scrolls of Reforging turned to Change; Change within a tier, Law a tier up (capped by the piece's level), Chaos (a rare keeps its name), Blood plain to magic to rare up to six; a Unique untouched; breaking down; masterworking to +8 with Law at +4 and +8, starred bonuses, an old reinforced piece; the smith's screen |
| rs708 | A blow carried by a spell or an arrow shows when it lands: the foe's life bar, the target plate and the log keep still till the shot lands, then show the hit; a foe the bolt kills keeps its plate till then |
| rs709 | The Ancestral tier: from level 90 a magic or rare drop may be Ancestral (item level 126, top-tier bonuses, some greater - half again their tier); the anvil keeps a greater bonus greater, the loot filter keeps one, its ground label says Ancestral |
| rs710 | A blow is felt as the weapon connects: a melee swing starts at once, but the foe's life bar, the target plate, the log and the hit sound wait for the blade (and a killed foe's plate); a monster's blow at you - your life, the log and the sound - waits for its swing |
| rs711 | What you make rolls bonuses: Fine one, Exceptional two, at the level its bar and your skill give it, in a crafted colour; Inspired (once Masterwork) one more at the best tier; Superior pieces Ancestral; the anvil keeps a made piece's name and count, no breaking down; old crafted pieces get their bonuses once |
| rs712 | The anvil screen: a bench opens it on Forge, the smith's button on Work a piece; real drags put a piece on the anvil and Law on a bonus, a tapped Chaos then the anvil rerolls, Smash takes two taps, Masterwork raises a piece; each bonus shows its Change and Law outcomes and the piece what it could roll; Escape back to the smith |
| rs713 | The anvil says why an essence won't work: a tap with no piece, a plain piece, an all-T1 piece, six bonuses, a relic, none left; holding Law, a T1 bonus says why under it and Law stays held; a real drag's label over a bonus it can't raise and one it can; Masterwork and Smash dimmed, a tap says why |
| rs714 | The compare tooltip lists prayer and says what its verdict left out: a magic ring with HP on Kill against the Ring of Saint Aurel is a downgrade to a fighter, who is told magic doesn't help and HP on Kill isn't weighed; to a mage the magic counts |
| rs715 | Uniques roll five bonuses of their own families at the best tier their level opens (level + 15, from 90 the top), on the best base for their level; Barrows weapons four; an old Unique is reforged once with its masterwork growth; a level-126 Unique weapon well above a middling rare |
| rs716 | Unique rings and amulets: the same jewel and the same stats every time (only those their kit leans to, to the level's budget), five bonuses and no random jewel's own; one reforged in RS-715 keeps its bonuses and takes its jewel; a Unique weapon from then is left as it is |
| rs717 | The guild hall: six guild masters where the banners stood (turned away till you qualify, then their training), and the Cooks' Guild range by the west wall (waved off below Cooking 32, then you cook on it); shots rs717_hall.png, rs717_range.png |
| rs718 | Food cooking on the Cooks' Guild range: the corner card, the hearth's skillet on the hotplate in place of the idle pan with the fish in it going from raw to done, the idle pan back after; shots rs718_cook.png, rs718_cook2.png |
| rs719 | A lobster is boiled: at the guild range it goes into the stewpot (bubbling, steam off it, the range's own pan staying), over a hearth or campfire grill into an iron pot; still raw to scarlet; a fish still fries in the skillet; shots rs719_boil.png, rs719_boil2.png, rs719_hearth.png |
| rs720 | The crafts quarter: a hamlet's tannery and fletcher, a city's every workshop, each door and room with its own benches and keeper, the loom robes only, leather and staves on their own benches, each keeper's own wares, leather stitched at the new bench; shots rs720_quarter.png, rs720_tannery.png, rs720_fletcher.png, rs720_jeweller.png |
| rs721 | A click on the game view outside a menu (a shop, the bag, a bench) closes it and goes no further; a click inside stays; the title screen stays; the glassblower has no menu, a word in the log |
| rs721m | The same on a phone: a tap outside the shop closes it, and you stay put |
| rs723 | The furnace screen: every bar listed, a tap picks one, smelting pours it, a drag onto the furnace smelts one, a bar you can't make says why |
| rs724 | The spinning wheel and the loom work screens: a tap picks, the wheel spins linen, a drag makes a bowstring, the loom weaves a hat, Ahrim's asks for its book |
| rs725 | The anvil's Forge from bars tab: bar chips pick the metal, pieces as cards, all daggers from twelve bars with the hammer going, a platebody short of bars says why, nails, no silver (RS-728) |
| rs726 | The tanning rack and leatherworking bench work screens: two leathers tanned for gold, dragon leather asks for the hide, leather boots stitched |
| rs727 | The fletching bench and the staff-carver's lathe work screens: arrows into the quiver, a shortbow carved and strung, a plain staff turned, the fire staff's orb shown; enchanting arrows folds below |
| rs728 | The gem-cutting table and jeweller's bench work screens: two sapphires cut, a silver ring cast at the bench (silver jewellery moved off the anvil, first row), the anvil and furnace no longer offer silver forging |
| rs729 | The potter's wheel and kiln work screens: two pots thrown (all counts two), glass melted, a vial blown, a torch lit, charging a fire orb asks for runes |
| rs730 | the brewing cauldron and the dye vat get the work screen: brew potions (a vial for a stronger one), antipoison and a dye; the dye works still opens |
| rs731 | the dye works says what each worn piece is (gauntlets, boots, trousers) beside its name and icon, for named pieces that don't say it |
| rs732 | a tome's emblem takes its trim dye (its glow is the emblem's own colour, not a fixed gold) |
| rs733 | (generator 25) every dragon's lair deep in a big range, its pass reaching open ground, the nearest standing high with its path climbing to it |
| rs734 | Stooped to forage in a robe and cape, the robe's top no longer comes out through the cape: robe and cape hang after the work's pose (shots rs734_forage, rs734_side) |
| rs735 | The Boatyard: planks sawn at the saw pit, rope and sailcloth at the ropewalk, a rowboat built on the slipway stage by stage through the work queue (the boat growing in 3D), then a sloop at Construction 20 with its fee; no boat for sale at the Peddler |
| rs736 | A house of rooms: a cottage bought (parlour with the front door and a bedroom, its bed built first), built bigger to a house and a workshop built on its plot, the house built bigger to an estate for its gold and planks, every room and piece of furniture built and within reach from the door, a back wall fading when it hides you, an old one-room house rebuilt as rooms with its furniture kept |
| rs737 | the garden: four beds (the paths don't overlap), starter seeds, sow, water, grow on the clock, harvest; seeds from foraging under Seeds in the bag; the beds' crops in 3D at each stage (shots rs737_garden, rs737_beds) |
| rs738 | the farmyard: hen house, byre and trough; flax in the trough, chicks and calves bought (and no more than the room), growing while fed and stalling when it's empty, a hen and a cow butchered, roast chicken and cooked beef, the animals wander the yard and make way; the sculpted cow (shots rs738_yard, rs738_close, rs738_cow) |
| rs741 | five melee monsters in a line close in on every side of you in an open room (corners too, none stacked); in a one-wide corridor they still come one at a time |
| rs742 | no spell casts (but the alchemy) without a wizard's staff in hand, and one does with a staff; no minion rises in plate (the Raise button says to wear a robe), one does in a cloth robe |
| rs743 | a town's arena fight is in its colosseum (an oval of sand, walled, two gate tiles the only way out, the monsters on the sand), the stands' crowd built (over 200) and roaring at a kill; beaten, you're dragged out alive beside the arena master; out through the gate you yield; a won wave puts you beside the master; shots rs743_arena, _crowd, _town |
| rs744 | the arena's wave is won only once the last beast has fallen (not the instant its life runs out); the choice is made on the sand; the next wave comes on in the same arena from the far side; the winnings walk you out to the arena master; a death: you fall (shot rs744_fallen), the world greys, "Oh dear, you are dead!" and Release before the death screen; beaten in the arena, Release drags you out |
| rs745 | the carpentry bench stands in the Boatyard (6,6): walking into it opens it, flatpacks for Construction xp and gold; the house's Workshop has none, and an old house's built one is dropped; shots rs745_yard, rs745_bench |
| rs746 | estate property kept through a reload and listed by every agent, a moved town's record rehomed, the Release box high on the screen |
| rs747 | the guild store and quest point rewards of the loot system: essences, a strongbox of rare gear, rares for your level, an Ancestral Quest Point Cape |
| rs748 | monsters for the loot system's gear: life, damage, aim and xp by tier (most in the middle levels), applied once, in real fights |
| rs749 | the liches are the sculpted skeleton in robes, sleeves, hood or crown, a skull staff and green eyes, each rank its own (shot rs749_lich) |
| rs750 | a house costs 50,000 gold; the agent asks it, "Buy a house" is a tier-3 Heartlands diary task |
| rs751 | a cape lies flat under a 2h sword, staff, bow or shield slung on the back: gear tilted out onto it, cloth held under it, standing and walking (shot rs751_hero) |
| rs752 | a tiefling's tail stays inside a robe (tucked, small swish); a willow's dome is closed underneath, its shadow whole (no crescent) |
| rs753 | a tail comes out through a robe and hangs clear of it (tiefling and dragonborn), full swish, caps for the cape |
| rs754 | a plain dungeon matches its land: desert barrow sandstone under sand inside and out, dry (no water or roots); grassland as before |
| rs755 | a plain dungeon's floors draw their monster families from its land (desert ringed: desert folk); grassland the old mix |
| rs756 | the Lost City: generator 26 grows a jungle round each land temple, which is now siteKind city - its names, theme and folk; the jungle's plants |
| rs757 | the Lost City's surface: generateCityLevel (jungle ring, stepped pyramid with the way down at its foot, ruined houses, paving and grass), theme cityOut lit by the hour, fpdCityJungle; halls below; an RS-756 cached floor 1 made afresh |
| rs758 | the Lost City's entrance (o3LostCityGate: temple-pyramid, sun, serpents, shrine, vines) and generator 27's owJungleRoom - every Lost City in its jungle |
| rs759 | the pen menus stay open (buy one or a pen-full, butcher one or all); butchering shown: led up, cleaver, two chops, blood and feathers, toppled, a pool, gone; walking off cuts it short |
| rs760 | the Lost City's pyramid centred on its way down; a flight down ends in a stone-framed doorway under the wall, walked into and out of sight |
| rs761 | garden beds' hover plates: the crop, its stage, time to ready, watered or not; empty or ready to pick |
| rs762 | a tail over a robe under a cape: out through the robe, down under the cape, out below its hem - never through the cape, never inside the robe over a stride |
| rs763 | the doorway at the head of a flight down is a real opening: rays through it reach the passage's stone, not wall, ground or plinth |
| rs764 | every flight down's doorway open in a graveyard and its catacombs (t_zstairall: every site and dungeon theme) |
| rs765 | regeneration only on Ancestral pieces: no plain magic or rare drop, Blood's pool or Chaos gives it; uniques' kits keep it |
| rs766 | generator 28: pyramids in open desert, mines beside mountains on every size, a lair on a broad summit |
| rs767 | a site's way out: indoors a flight up into the daylight, walked up; outdoors an open doorway, walked through; a fallen master's too |
| monspell | monster casters cast your spells (strike to surge by level, an element each) at your 8 tiles, the bolt seen and named |
| rs768 | the season turning during a background land build: no crash, the land rebuilt in the new season |
| rs769 | RS-769: the river at night - no surf rings down a river, the flow's streaks wide enough not to shimmer, the shallows and foam dark at night (read from the drawn pixels) |
| rs770 | RS-770: the loot filter takes a Fire Cape (plain, not a set piece; an old one mended on load); a cape in the filter's tier by the level it's found from |
| rs771 | RS-771: a wizard out of runes walks up and bashes with the staff (melee, Attack xp), told once, not a red 'no runes' every swing; casts again with runes |
| rs772 | RS-772: bent over (cave herbs, burying bones, below ground and on the open land) the back stays under the cape - the player's cape and robe hang after the last bend |
| rs773 | RS-773: a tier-6 cape's emblem in its dye - the thread's glow takes the emblem's colour (black stays black; undyed glows gold) |
| rs774 | RS-774: a fallen master's way out is a portal again (dungeon and graveyard), walked into, still a portal after a reload; the site's own way out stays stairs |
| rs775 | Mining: the pick swung overhead in both hands onto the rock's near shoulder (rsMinePose), a step in to the rock or vein, chips, dust and sparks (mineRig), audMineHit, the old tick quiet, the remade pick (pickHeadGeo); below ground too |
| rs776 | A chicken on the fire is a drumstick of its own (cookRigMake's 'chicken'), pink raw and roasted golden, on the grill and in the skillet; beef still a steak |
| rs777 | The hearth in your house doesn't fade while you stand by it: the see-through check skips what's inside a hidden group (v3Shown), and the cooking rig's pot bubbles start tiny |
| rs778 | Five dishes from the farmyard's chicken and beef (SK_DISHES): their levels, cooking, icons (FOOD_BOWL_COL, FOOD_DISH_COL), the pan's broth per dish (COOK_BROTH), and what raw chicken and beef cook into (resUses) |
| `rs779` | The Shire: a halfling town has real grass blades, a dirt lane to every door, a hedgerow and homes; the spring field bends and crushes under a body and recovers; the see-through rays skip its meshes; the field rests in rooms and other towns; a save on a new home's spot loads clear |
| `rs780` | Hobbit feet and the shire's boatyard: a halfling is barefoot even in boots, on a sculpted foot with five toes, nails and hair; other races keep their boots; in every town size the boatyard stands on the pond away from the gate, its door walkable, with the jetty and boats; other races' boatyards stay put |
| `rs781` | The pick swings after a real walk to a rock underground; a flight lifts a figure with its steps; far shire grass thins evenly; the boatyard stands clear in every race's town with every door reached |
| `rs782` | The boatyard at the east end of town in each size, race and with or without a harbour; a shire's pond before its door |
| `rs783` | One sign to a building: each race's and size's shops have one banner each and no board as well |
| `rs784` | A shire's doors: a whole ring of stones round each and flagstones under it, in each town size; other races' towns none |
| `rs786` | A raid in a shire: the merged trees and land stay out of the see-through rays, the tick is cheap, a house in the way still fades |
| `rs790` | The shire's grass and trees in other towns on green land: built, off cobbles and buildings, tinted by the land, sand and snow unchanged, a raid still runs |
| `rs791` | an altar's menu: bind 1, 5, 10, 25, 100 or all essence, only amounts you have, plain and combination runes |
| `rs792` | Open chimney flues, no market stall, every door and paved spot joined to the road out, the far ground kept under a siege's field |
| `rs793` | A river's banks wander past the tile edges, the middle of a river tile stays water and a land tile's stays dry |
| `rs794` | A splash lifts the water and spreads, the land stays still, the bed and the mirror passes run by water and not inland, and with no post target nothing breaks |
| `rs795` | the roots, crystals and lava are gone from the dungeons: no floor of any kind of site has them, a saved floor loses them, only a brazier gets a flame |
| `rs796m` | the same on a phone: a tap on a stat row shows its tip |
| `rs796` | R goes round melee, archer, magic; a staff swings on melee and out of spells; the bow shoots a foe beside you and uses an arrow; a Bonuses tab, sources add up to the game's own numbers, every row of every tab has a tip (ZI_SAVE: also on a player's save) |
| `rs797` | armour type follows the body armour you see: a robe with metal's rules is magic on the sheet and in the triangle; plate, hide and none as before (ZI_SAVE: also on a player's save) |
| `rs798` | snakes crawl and die with their whole body: live tube, head stays on, stays on the floor, no heap, hood folds and flares | |
| `rs799` | the magic clipper: magic planks, the build and its cost, free steps and storms, the yard and sea models | |
| `rs800` | all five ships at sea are the slipway's ships: deck, guns, rigging, the water kept out, yard still builds in stages | |
| `rs801p` | sailing over a Planet seam: she keeps her way and heading |
| `rs801` | sailing: momentum, wind, sails up and down, the turning circle, coasts and landing, a tapped course, the panel | |
| `rs802` | sea fights: hull, broadsides with reload and real shot, pirates that close and fire, holes, plank repairs, a sunk pirate's crate, washing ashore, the map's edge | |
| `rs803` | a bow on a coast or the map's edge comes round on one key press or a tap; straight at a coast still stops; holding on still lands | |
| `rs804` | at the helm, with real keys: steering by her own left and right, three steps of sail, a key repeat is no press; right mouse fires towards the pointer within the arc; no options window at sea, still on land | |
| `rs805` | the harpoon: rope, misses, a fish on the line, a pirate held | |
| `rs806` | whaling: she swims, tows, snaps, tires; oil, bone, harpoon | |
| `rs807` | sea monsters: shark, serpent, Kraken; slams, dodging, loot | |
| `rs808` | the rod never lands the harpoon's fish, shoal or open water | |
| `rs809` | ships off the lakes; frozen lakes, old saves, fords | |
| `rs810` | the crew: hire, reload and repair, losses, hands on deck, shots rs810_deck, rs810_guns | |
| `rs811` | boarding: when she can be boarded, her deck, your crew, the prize, breaking off, shots rs811_deck, rs811_deck2, rs811_along | |
| `rs812` | tension band, harpoon big fish only, shot at the slipway and 8 a bar, tooltips, xp shown equals xp paid, herb pose | |
| `rs813` | every Serpentskin Shroud has magic, new and old; rolled magic kept; other uniques untouched | |
| `rs814` | Fishing tooltips list rod or harpoon; a legendary spot has no shark; waves stand through a water rebuild | |
| `rs815` | picking a herb: walks up from the next tile; a robe kneels on both knees, nothing at the hip; all back when it stops | |
| `rs817` | the held herb and its petal burst take the picked plant's colour, land and cave, glow included | |
| `rs818` | wading a river stands you on the bed, arms out, foam and rings; bank, ice and off the river unchanged | |
| `rs819` | a quiver has no cape, the slung bow is higher, ammo above your Ranged level can't be loaded or fired | |
| `rs820` | Sea monsters wander until roused, hits scale with level, the Kraken's lead and grip, the serpent's dive, venom and body hits | |
| `rs821` | Opposite walking keys cancel without an error; a harpooned serpent still spits and strikes | |
| `rs822` | The harpoon flies past pirates and monsters and doesn't open boarding; the reel and line bar float by the boat, away from the whale | |
| `rs823` | Nothing roams the water, a hunter at sea is a fin; the Plesiosaur wanders, rams, snaps, breaches and pays | |
| `rs824` | `rs824` | RS-824: ships are planked in world units, cabins and forecastles stay inside the hull, you and your crew stand at ship scale at sea and full size ashore | |
| `rs825` | `rs825` | RS-825: a rowboat is rowed with no mast, sail or wind; a boarding is fought on the ships' own planks and hull shape, and a mast's rig thins when it stands in the way | |
| `rs826` | `rs826` | choosing a built boat at the slipway: the 2D and 3D slipway, old saves, building from the best, each hull's damage, crew ashore, sailing the choice | |
| `rs827` | `rs827` | the sea's danger goes by your best boat: foes, a rowboat attacked, patched and sunk, her panel without guns | |
| `rs828` | `rs828` | deep water: each sea tile's distance from land, the 3D sea's depth map, shots of the shore, the edge, the deep and the map | |
| `rs829` | `rs829` | the reel panel holds one spot on the screen while the boat sails and turns and the whale runs | |
| `rs830` | `rs830` | a cube planet's sea temples stand clear of its corners, whose small seas stay open | |
| `rs831` | `rs831` | a green town's grass field runs on the card: wind moves it, a CPU fallback, a raid never reads the town's target | |
| `rs832` | `rs832` | Ships at sea are baked: meshes per ship bounded, every gun an instance that follows its barrel's recoil and runs back out, crew posts still at the guns, sails still on their masts, no geometry left behind by rebuilds | |
| `rs833` | `rs833` | A room's flags, plaster and boards paint in thin slices on the walk to its door: slices short, no long frame, all made in time | |
| `rs834` | `rs834` | Flat see-through double-sided sheets and depth-only lids draw once; a closed see-through shape keeps both passes; the ship's lid stops redoing its program | |
| `rs835` | `rs835` | Walking fully zoomed out: at most 4 land builds in 40 tiles, build steps short, the build times itself, kept rocks equal fresh ones and aren't shared, the land rebuilt sliced equals the first | |
| `rs836` | `rs836` | A walk's rebuild keeps sites still in the window, the land matches a whole rebuild, a changed world remakes them, nothing grows over laps; a new creature stays hidden until its shaders link | |
| `rs837` | `rs837` | A doorway's arch is of its own floor's wall stone on floor after floor, with its shading, and its boxes' faces at the walls' scale | |
| `rs838` | `rs838` | Each dungeon theme's door is its own (a graveyard's an iron gate), a plain dungeon keeps the oak, a few draws each, open ones swing, a real catacomb floor hangs the gate | |
| `rs839` | `rs839` | Castles are built from rooms: the first floor's gate, baileys and keep door, the keep's halls, the throne room with treasury and bedchamber on top; every floor joined, one way on, no two alike; the master before his throne; an old kept floor made afresh | |
| `rs840` | `rs840` | the king, his guard and champion, his call for guards and his charge | |
| `rs841` | `rs841` | the throne room: dais, runner, round pillars with banners, windows and shafts that follow the hour; castle rooms kept with the floor and in the save | |
| `rs842` | `rs842` | castle folk: servants who flee and pay, prisoners freed for gold and the floor's plan, the jester's healing joke; kept in the save | |
| `rs843` | `rs843` | castle secrets and spoils: a hidden room per floor (the king's hoard on top), the draught, claiming the throne, the town's rents | |
| `rs844` | `rs844` | a claimed castle stays put and yours: floors kept, no king or garrison back, wardens, steward, calm servants | |
| `rs845` | `rs845` | one castle in each province on every size, clear of its seat and locked in place; a beaten one rises in its own province; the claim goes to the province's seat | |
| `rs846` | `rs846` | six realms of near even land on every size, each with a town and its castle on its seat; the realms the same after a rebuild; the Territories layer on and off; the castle stays when its king falls; the claim makes every town of the realm hail you, and any pays the rents | |
| `rs847` | `rs847` | word of a raid, the steward's hire and gate, three waves at the gate with a warden striking, the spoils; the garrison holding alone, the raid resolved on the tick, the castle falling (floors gone, no rents) and stormed back | |
| `rs848` | `rs848` | the raid's ring and tooltip on the map, the raid's level (the castle's, or yours less four), a warden's thrust turned to its foe, and no "the the" | |
| `rs849` | `rs849` | the realm count by size (4, 6, 8, 11) with a castle slot and a town each; the map's Realms button and panel, yours first with its garrison and raid; your realm gold on the map | |
| `rs850` | `rs850` | a king's war on a neighbour's town (the map, its tooltip, the gate and the Realms panel), the town falling to him (borders moved, names kept, the chart redrawn, kept through a save), and a war broken | |
| `rs851` | `rs851` | the skeleton's left hand turned palm down, round its grip; a king's siege of your own town walked through from the gate; a planet's borders timed after a conquest | |
| `rs852` | `rs852` | the arms picker at your first throne (Escape bears it), the map in the field's colour, the Realms panel row, banners on your castle on the land and at your town's gate, kept through a save | |
| `rs853` | `rs853` | castle works (barracks, walls, treasury) and taxes from the steward; your wardens' march taken on the roll, held against you and stormed yourself; a truce kept, tribute demanded and paid, a refusal that brings the king on you; kept through a save | |
| `rs854` | `rs854` | a warden in the way steps aside; you sit on your own throne and rise when you step away; the steward stays open after each purchase | |
| `rs855` | `rs855` | on a later visit to your castle a click on the throne from across the hall seats you; the hall's and the poles' banners are your arms | |
| `rs856` | `rs856` | a route sailed to a stop inland lands and walks on to it; a path cleared at sea is taken up again; the route button's stop holds | |
| `rs857` | `rs857` | the temple's panes are stained glass lit by the hour, with no violet sheet over them; fishing from the boat, a click on the water stops the fishing and sails you off | |
| `rs858` | `rs858` | inside the buildings: no solid cabinet blocks, books and jars on open shelves, a ledger on the counter, framed windows, shaped pews, turned parts | |
| `rs859` | `rs859` | a castle you hold: its tooltip (arms, realm, rents waiting, tax, garrison, works, next raid), the gold ring and shield on the map, your realm's towns; a real hover on the zoomed map | |
| `rs860` | `rs860` | the gate towers (hipped roof, no cone; boards and braces), a house's turned timbers, framed windows and board shutters, the cask and crate | |
| `rs861` | `rs861` | the street lamp (turned post, scrolled arm, caged lantern), a city's walls (corbels, 32-sided towers), the ragged pines | |
| `rs862` | `rs862` | the stations' parts are turned and round, the anvil, forge and carpenter's bench rebuilt, the wood grain is laid along each piece | |
| `rs863` | `rs863` | no tabard under a gown, a cloak cut to a gown's skirt, townsfolk at a steady pace with cloaks that trail a little, not out like a flag | |
| `rs864` | `rs864` | the tailor's wheel, loom, open dye vat and bolts on a table; wall plates proud of the wall; darker elven timber; no grass through a trunk | |
| `rs865` | `rs865` | every bough's joint closed by a knuckle, no ring of gap at a bend | |
| `rs866` | `rs866` | a crossbow upgrades at the anvil, and the ranged slot shows on the upgrade and enchanting lists | |
| `rs867` | `rs867` | Rework with bars on the anvil's Work a piece tab, the Forge tab's upgrade list open | |
| `rs868` | `rs868` | The dungeon's furniture remade: every chest from one builder, casks, braced crates, sculpted rubble, skulls and bones, brazier, altar, idol, racks, sacks, signs, banners and headstones; no plain boxes or thin cylinders, a few draws each, a gallery shot | |
| `rs869` | `rs869` | Dropped items in their shapes, finer cobwebs with spiders, ragged moss and puddles; no old shapes left, a few draws each, item and deco shots | |
| `rs870` | `rs870` | Chests in five looks picked by tile, the same look shut and opened, strongbox and raid chests fixed; shut and open shots | |
| `rs871` | The castle remade (no plain boxes or cones, merged stone), built to your size (RS-872: no shrinking at the gate, its footprint kept clear), its drawbridge lowering, portcullis rising and walk-in over the bridge; shots |
| `rs873` | The werewolf walks as a man until you come within five steps in sight (or hurt it), then changes with a howl into the werewolf and grows into it; the bestiary shows the wolf; RS-874: its coat of fur shells (instanced, shader kept in each copy, light enough), a hit and a death; RS-875: palms down; shots |
| `rs876` | An auto-walk keeps off the water: a click, the route planner and the plain route go round a lake by land with a boat in hand; to an island they still sail |
| `rs877` | A werewolf falls as a ragdoll (a chain of its own joints, posed from its rig): down on the floor, nothing through it, not flung away; and no ferries on a new world (generator 33) or an old one |
| `rs878` | The dragons remade: every coloured dragon, the ancients and the three-headed king are the new drake, the wyvern and forest wyrm the new wyvern, the great wyrm a mythic beast; each on the jointed rig (necks, tail, legs, wings), skinned, standing on its feet, no joint astray as it walks, rears, bites and breathes, lighter than the old dragons; a black dragon killed in a dungeon falls as a chain, wings folded, not flung away; the hydra, sea serpent and turtle unchanged |
| `rs879` | The hydra (and the hydra of the tides), the dragon turtle and the plesiosaurus remade on the jointed dragon rig: five fanned necks with heads apart, a shell, four flippers; no joint astray in any pose, resting on the ground, and each dies as a ragdoll in a dungeon without being flung or sinking. Shots: `shots/rs879-*.jpg` |
| `rs880` | The open land without the clipping: no tree, rock or bush within reach of a walking lane (tile middle to tile middle, eight ways), nothing over a barrow by a wood, no gathering spot on the tiles round a barrow or a dragon's crag, you stop beside a gathering tree clear of its trunk, and the leaves between the camera and you thin away. Shots: `shots/rs880-barrow.jpg`, `rs880-wood.jpg`, `rs880-view.jpg` |
| `rs881` | The wild land's trees, bushes, rocks, cacti and reeds remade (`o3WildParts`): every kind smooth and vertex-coloured with no stray point and within its triangle budget, the willow's strands and the reeds two-sided, winter's snow plain white, the land's instanced trees drawn with their vertex colours, and the gathering trees in the same heaped crowns. Shot: `shots/rs881-land.jpg` |
| `rs882` | The broadleaf crowns made of leaves: oak, birch, willow, bush and jungle giant wear crowns of cut-out leaf cards over a dark core (`vgLeafyCrown`, `o3LeafTex`), lit as one round crown (normals outward, not turned round on a card's back: `o3LeafCards`); the land's instanced trees and the gathering trees draw them, the gathering trees on shorter trunks with boughs. Shot: `shots/rs882-land.jpg` |
| `rs883` | Trees grown, not balls on sticks (`vgGrowTree`): every broadleaf and gathering tree a trunk forking into limbs and branches with a clump of leaf cards at each end - no solid ball inside (only the willow's strands use the texture's solid corner), the limbs reaching into the leaves and across the crown, winter's snow plain caps among the leaves, gathering trees forking lower (`O3_FORK`), the yew keeping its tiers. Shot: `shots/rs883-land.jpg` |
| `rs884` | Conifers grown (`vgGrowConifer`): the pine, the snowy fir, the cypress and the gathering yew are whorls of branches round a trunk carrying crossed sprays of needles (`o3NeedleTex`, `leafy:'needle'`), denser and longer low, a spire on top - no cone left; their limbs end inside the needles; winter's snow lies along each branch, plain white and facing up; the land draws them with the needle texture. Shot: `shots/rs884-land.jpg` |
| `rs885` | The open land's towns remade for every people (`o3TownBuild`): every race and size builds without error or stray point, its fixed parts merged by material (`dgkMerge`); timbered houses with beams and lit windows (panes kept apart for the night), the dwarves' craggy shaded hill, grown trees with leaf cards. Shot: `shots/rs885-town.jpg` |
| `rs886` | Weathered stone: the open land's rough stones (`o3RockGeo`: barrow slabs, kerbs and capstones, the lair's boulders, the mines' rocks) are blown-round cubes cut along their beds, indexed, seams welded, textured (`o3RockTex`), not flat-shaded; the Necromancer's Tower built (steps, buttresses, lit pointed windows, porch, bone horns and claw round the orb, merged); the hoard heaped coins (`o3CoinTex`). Shots: `shots/rs886-tower.jpg`, `shots/rs886-rocks.jpg` |
| `rs887` | The dungeon minimap with a seen map kept from a floor of another size (smaller or larger) draws instead of throwing: `fpSeenFit` fits it to the floor, keeping what was seen |
| `rs888` | Aiming a crossbow you stand bladed about 29 degrees to the mark (torso and hips, `m3dPoseXbow`), not 57 - your back and cape were to the camera and the crossbow read as sticking out of your back; still shouldered and on the mark. Shot: `shots/rs888-aim.jpg` |
| `rs889` | The open land's gathering spots remade (`o3BuildNodeChunk`): mining rocks as three weathered boulders (`G3.nrock`, `o3RockTex`) with ore set into their tops (crystals `o3CrystalGeo`, lumps `G3.nugget`, kept out of overlapping boulders); clay, sand and dig heaps as lumpy textured mounds (`o3MoundGeo`, `o3SoilTex`); rune altars as leaning standing stones; dig sites with a trowel, trench, pegs and cord; herbs as plants (`o3HerbGeos`, `O3_HERB_FORM`). No flat-shaded stone or earth. Shot: `shots/rs889-nodes.jpg` |
| `rs890` | Hovering a town on the world map shows its size - village, town or city, with its people - and the combat levels of the land round it (`owTownTipRows`, `TOWN_SIZE_NM`): every town's rows, then a real hover on the open map |
| `rs891` | The open land's wild flowers are plants (`o3WildFlowerGeo`): a stalk with two leaves and a five-petalled head (white petals tinted per instance, a gold eye by vertex colour), two instanced meshes sharing each flower's matrix; no ball flowers left. Shot: `shots/rs891-flowers.jpg` |
| `rs892` | The house garden's beds grow the open land's herbs (`v3GardenSync` with `gardenHerbGeo`/`gardenMoundGeo`): leaves, rosette, stem in bud, flower by stage; daisies, lilies, five petals; flax stalks; ghostcap mushrooms; bloodmoss cushions. No old garden balls. Shots: `shots/rs892-kinds.jpg`, `rs892-kinds2.jpg`, `rs892-stages.jpg` |
| `rs893` | Camp tents are ridge tents (`o3TentKit`, `o3Tent`, `o3TentAt`, `o3CanvasTex`, `o3GridGeo`): sagging canvas darker at the hem, closed back, flaps tied back on a dark inside, poles and guy ropes; a camp's tents face its fire; no four-sided cones. Shots: `shots/rs893-camp.jpg`, `rs893-tent.jpg` |
| `rs894` | | `rs894` | The dragon lair's mouth is a vertex-coloured rock relief with a rolled lip (no bevelled slab), nine lathed stalactites (no cones), the opening clear and the face round it; shot `rs894-lair.jpg` | |
| `rs895` | | `rs895` | Camps' fire pits (sooty stone ring, ash, charred barked logs, glowing coals) and swallowtailed banners on a crossbar; no low-sided poles or flat cards; your own fire uses the pit, the spit on forked sticks; shots `rs895-camp.jpg`, `rs895-pit.jpg` | |
| `rs896` | | `rs896` | The Dwarf Gate's ore cart is a plank tub bound in iron on a frame, axles and four lathed flanged wheels (no four-sided tub); its lantern hangs from a braced arm (cap, panes, bars, base; no iron box); shots `rs896-cart.jpg`, `rs896-lamp.jpg` | |
| `rs897` | | `rs897` | The Dwarf Gate's leaves are bronze relief faces (studded frame, lattice, lozenge, arrowhead hinges, patina), a rune band on each, a ring on a boss; no stone strips; still swing open; built once (`O3_GATELEAF`); shots `rs897-gate.jpg`, `rs897-open.jpg` | |
| `rs898` | | `rs898` | A halfling town on the land: five hobbit holes dug into turf hills (fine grid, earth on the cut bank), planked doors with knobs in rings of stones, framed barred windows, stone chimneys, no half-balls or low-sided stakes; shots `rs898-shire.jpg`, `rs898-door.jpg` | |
| `rs899` | | `rs899` | The town's forge lean-to: round braced posts, plate, rafters and shingled roof over the RS-862 forge and anvil, a plank trough, tools on the wall; no six-sided posts, cones or plain boxes; light at the mouth, sparks off the coals; shot `rs899-forge.png` | |
| `rs900` | | `rs900` | | `rs900` | The quest scenes on the open land: built from smooth parts merged into kept meshes, no flat shading but the crystal, fine part counts, cheap to set down again; your grave the headstone, a quest camp the fire pit and banner. Shot: `shots/rs900-scenes.jpg` | |
| `rs901` | | `rs901` | | `rs901` | The land's places of interest (o3PoiModel) from smooth parts merged into kept meshes: no flat shading or low-sided posts, fine part counts, cheap to set down again, moving parts their own groups, the window's rebuild keeps the kept parts. Shot: `shots/rs901-pois.jpg` | |
| `rs902` | | `rs902` | | `rs902` | Excavating a hotspot swings the pick into the soil (o3DigAim + rsMinePose, earth chips); a waterfall's rock smooth with a rock face and uvs, sculpted boulders, finer water. Shots: `shots/rs902-dig.png`, `rs902-fall.png` | |
| `rs903` | Digging for treasure (cache, map X, dungeon loose earth) plays two spadefuls with a spade before the find; earth thrown up |
| `rs904` | Furnisher NPC and stock; the house edit mode: take, place snapped/free, turn, raise, stack on a table, hang on a wall, pick up, store; solid tiles; saved; 27 smooth pieces (contact sheet) |
| `rs905` | The house's working pieces (bed, benches, altar, portal, garden beds, farm pens) picked up and set down a tile at a time in their own room, quarter turns, bed foot follows; Esc back; saved; old houses unchanged |
| `rs906` | furnishing plans (dropped, in caskets, bought from Wenna), the workshop's carpenter's workbench, pieces made by Construction, six plan-only pieces and four boss trophies |
| `rs907` | the plot on the open land: bought near a town, the house seen from outside by its size, in and out by its front door, the yard decorated to the land's scale, the portal and map |
| `rs908` | garden furnishings: hedge, pond, bench, birdbath, sundial, scarecrow, barrow; the well and rose arch from plans; Wenna's two a day; wildlife kept out of the yard |
| `rs909` | the four houses to their plans: bought and moved for the difference, gardens 2/4/6/8 beds, paddock and pasture, two floors and the stair, every spot reachable, an old house carried over; shots rs909-<size>-<floor>.jpg |
| `rs910` | Working pieces placed freely, stored and set out on either floor; rugs as pieces, eleven designs at Wenna's |
| `rs911` | Decorate's Build list; grades upgraded in place (beds, range, blast furnace, steel anvil, altars, big coop and byre) and what they do |
| `rs912` | Beehives with honey and wax, the Estate's orchard of apple trees, a sheepfold with sheep sheared for wool, spun at the house's spinning wheel |
| `rs913` | trophy cases (oak, glass, gallery: 4/8/16) built and set down indoors, trophies put in and taken out, mounted by kind and weight; the plot grows with the house (hedge, garden, pasture, byre and fold, the Estate's orchard), as far as the land allows |
| `rs914` | doorway lintels capped, cased and fading with their walls; doors of five woods made at the bench, hung in doorways and swinging open; the house keeps your race's look |
| `rs915` | a wall piece hangs over a working piece (the bed), a small one sits on top of it; never on the floor under it |
| `rs916` | the walls meet every doorway's edge, both sides, every house size and floor |
| `rs917` | no quest spot or cairn by the plot; the house stair as joinery (treads, runner, balusters, handrail, newels) and the upstairs well's balustrade |
| `rs918` | landmarks remade: tower, tree and spire build sound, fit their hit boxes, sheet from three sides by day and night |
| `rs919` | towns' landmarks remade: nine kinds build sound, fit the lot, built once and reused; a town with its landmark |
| `rs920` | plot grounds show the house garden's real crops by stage and your own animals; they update out on the land |
| `rs921` | plot turned so its gate faces its town (P.q); old plots turned on load; gate, fence, door and walk-in right all four ways |
| `rs922` | hearthstone binds to the house by sleeping in your own bed and brings you home; asleep on the mattress under a blanket of the bed's colour; the house's stairs walked up and down |
| `rs923` | the plot's animals are the farmyard's own figures, sized to the yard and posed; sheep in the fold, hens by their house; sculpted bales, plank trough, smooth hedge |
| `rs924` | the farmyard's pens remade (v3Pen: hen house, byre, trough, fold, hay) at both grades; you sleep in your nightclothes |
| `rs926` | House working pieces remade (apple trees, sapling, hive box, water butt, compost) and the Estate orchard's crowns; sheet + orchard shots |
| `rs927` | Ships' art pass: sailcloth texture, no sail shadow speckle, rudders, wales, anchors, mast tops, ratlines, planked castle tops; still few draws baked; shots rs927-a..e |
| `rs928` | Plot animals wander their own ground (hens, fold, pasture), turn and graze, avoid the pens and each other, drawn where they are under the frozen landmarks; yard over five simulated minutes |
| `rs929` | The King Black Dragon from Blender: pieces decode whole, three heads with their own eyes, necks, tail, jaws and wings move, the middle head highest and the one that breathes |
| `rs930` | The wood elf from Blender: townsfolk built whole on their joints, standing on the ground, green irises facing out; one with a longbow that draws and a quiver; a robe stays a robe, a warden keeps the spear; the player's figure is unchanged |
| `rs931` | the player's own wood elf in the Blender figure: bare, leaf clothes, every gear family, hair, beards, scars, paint, sliders; the leaf-clothes choice; old looks load |
| `rs932` | the dwarf modelled in Blender: the player's in every look and armour, and a dwarf town's; dwarf clothes, hood up or down or put away |
| `rs933` | the tiefling modelled in Blender: the player's in every look, horn and armour, and a tiefling town's; the coat worn or put away |
| `rs934` | the human modelled in Blender: the player's in every look, hair style and armour, and a human town's; the tunic worn or put away; a ponytail's soft fringe stays on the head |
| `rs935` | the high elf modelled in Blender: the player's in every look, hair style and armour, and a high elf town's; the robe worn or put away |
| `rs936` | the half-elf modelled in Blender: the player's in every look, hair style and armour, and a half-elf town's; the jerkin and hood worn or put away |
| `rs937` | the half-orc modelled in Blender: the player's in every look, tusk, hair style and armour, and a half-orc town's; the hide and fur worn or put away |
| `rs938` | the halfling modelled in Blender: the player's in every look, hair style and armour, and a halfling town's; bare hairy feet; the waistcoat and breeches worn or put away |
| `rs939` | the gnome modelled in Blender: the player's in every look, nose, beard and armour, and a gnome town's; one tall hat, plain feet; the belted tunic worn or put away |
| `rs940` | the dragonborn modelled in Blender after the King Black Dragon: the player's in every look and armour, and a dragon town's; scaled skin, the Blender tail, each crest (back horns, frill, brow spikes) its own piece; the war-tunic worn or put away |
| `rs941` | the dragonborn wears the old sculpted drake head on the RS-940 body: the long snout out in front for the player, with a helm and in a dragon town; each crest choice changes it |
| `rs942` | the dragonborn's head and coat remade in Blender after painted dragonborn: the Blender head with each crest its own piece, eyes glowing in the chosen colour, a helm hides the crest, the coat's pieces in |
| `rs943` | helmets fit the dragonborn's snout: a great helm or a mask covers the whole snout with a metal guard instead of squashing it; helms and the crown sit on the bigger skull, for the player and townsfolk |
| `rs944` | a dragonborn in a great helm wears a mail neck guard over the long neck; not under an open helm or bare-headed |
| `rs945` | every piece of dragonborn headgear is fitted to the skull (DBN.fitHead): a shape inside the skull is pushed out, one clear of it left alone; every helm, hood, hat and crown builds |
| `rs946` | Orcus (MONSTER_PORTRAITS.orcus) is built from his own Blender pieces (ORC_PARTS): head, horns, beard, body, goat legs and hooves, tail, mirrored bat wings, the Wand of Orcus held in one fist, glowing eyes and runes |
| `rs947` | Hell: the volcano asks you down the Hellmouth (not at every step on its slopes); Hell is its own site (slot MAX_SITE_SLOT + 2), six circles from about level 95 with its own roster; Orcus at the bottom (level 126, his figure, raises the dead) drops the Wand of Orcus (a Unique staff never found elsewhere, held in one hand as his wand); Hell stays where it was |
| `rs948` | Orcus remade by image-to-3D and rigged: one skinned body (`ORC_PARTS.skin`) on seventeen bones at the rig's joints, moved to his own (`ORC_RIG`); turning his head moves his face and not his hooves; eyes and the Wand of Orcus still his |
| `rs949` | The mind flayer: a rare family of deep plain dungeons (`MON_FAMILIES.illithid`); one skinned image-to-3D body (`MFL` on `skfKit`) bound in the standing pose, tentacles on bones of their own that lash out in a strike; its mind blast hurts, stuns on a failed save and recharges; its tentacles drain prayer and heal it; half of the spells that land slide off its mind |
| `rs950` | Tiefling townsfolk are four image-to-3D bodies (TFX): one skinned mesh each, painted in the person's skin and hair, a swaying tail, no tearing when they walk |
| `rs951` | The tiefling's head, ears and horns are the image-to-3D ones: skin colours, face sliders, a woman's head, helms hide the horns, four horn styles |
| `rs953` | The tiefling player's limbs, hands, feet and coat are the image-to-3D pieces: every piece present and reaching its joint, soles on the ground, skin and coat take their colours, armour still replaces them |
| `rs954` | A tiefling woman's own head and bare limbs, the bare torso and pelvis and the tail are image-to-3D pieces: present, fitted to the rig, the tail bent along its curve and built once |
| `rs955` | A bare tiefling's body is one skin on the torso, upper arms and forearms (no rigid arm pieces; to the elbows under gloves; none under a coat or armour), the arms lift with the shoulders, and the head's old neck is cut off |
| `rs956` | The goblin and its tiers wear the image-to-3D goblin (tools/mob3d, `mobKit('goblin')`): one skinned mesh of 17 bones, feet on the ground, green skin from the portrait, the weapon (and shield) in hand, no NaN or torn points through walk and attack poses, the tiers sharing the shape and the golden goblin tinted |
| `rs957` | Seven more image-to-3D kits (`mobKit`): kobold (with its own swaying tail, `rig.tail`), orc, hobgoblin, bugbear, gnoll, ogre and troll, worn by every portrait of their families: one skinned mesh of 17 bones, feet on the ground, the weapon in hand, a shield hand folded, no NaN or torn points through walk and attack poses, heads where the old models' stood, the trolls of other lands in their own hides |
| `rs958` | Ten more image-to-3D kits, batch 3 (`mobKit`): hill, fire, frost and stone giants, yeti, lizardfolk (its own swaying tail, `rig.tfxTail`), duergar, zombie and mummy, worn by every portrait of their families (the undead through `m3dFromUndead`): one skinned mesh of 17 bones, feet on the ground, no torn points, the weapon in hand (the yeti and zombie bare-handed), the head where the old model's stood; the giants over the ogre at game size; moss giant, sand giant and yeti recoloured; skeletons stay on SK3, the ghoul and wight on their old models |
| `rs959` | The kits load on demand from `models/<kit>.js` (`mobkLoad`, `mobkReady`): the html holds none of their data (under 23.5 MB); a goblin built before its kit is a stand-in, waiting; when the kit comes that same live copy is rebuilt in place as the kit figure and the stand-in's template let go; a kit with no file settles as failed and keeps its stand-in; a dungeon floor asks for its creatures' kits as it is made, and they are drawn as kits; every kit in `MOBK_LIST` has its file |
| `rs960` | Fourteen image-to-3D human kits, batch 4 (`mobKit`, `HKIT`): bandit, pirate, pirate captain, soldier, knight, duelist, warlord, king, servant, maid, prisoner, jester, cultist and cult priest, worn by the 47 castle, road, sea and cult foes: one skinned mesh of 17 bones, feet on the ground, no torn points, each portrait's own weapon in hand and shield on the arm, the head where the old figure's stood; the families recoloured by `mobDye` (the royal guard red, the cult robes, the usurper's purple) with the face left alone, no `mobSkin`; humans a head over the goblin and no taller than an orc |
| `rs961` | Fourteen image-to-3D monster kits, batch 5 (`mobKit`, `MKIT`): stone, iron, ice and sand golems, ushabti, sahuagin, hag, dryad, mephit, imp, succubus, balor, vrock and anubis warden, on every portrait of their families (and the castellan's blade and king's champion on the knight kit): one skinned body, no NaN or torn points through the poses, feet on the ground, own weapon in hand, the old figure's height (head, or top for the golems and ushabti); the winged kits' own wings (bones 17 to 20, `m3dPoseMkWings`) fold at rest and spread to strike, a flyer's stay spread, no generic wings; imp, succubus and mephit tails; face textures only on the human-like faces (ushabti, hag, dryad); kin colours (sandstone colossus, icy mephit, gilded treasure imp, bluer merfolk, brown mine golem, red castellan); the warlock's familiars on their kits; aberrant thrall, vine horror and umber hulk on the old model |
| `rs962` | Four-legged beasts by image-to-3D (`m3dBeastKit`, tools/mob3d `qrig.py`): the wolf, bear, boar, panther, rat and lion kits load as one skinned hide on the beast rig (24 bones, the old figure's joint names); a wolf built before its kit is the old figure and is rebuilt in place; every wired BST portrait stands at its old height within 10% with its paws on the ground, holds together through walk, run, wind-up and strike, and lies dead on its side on the floor; the people's kits in `models/` are unchanged from HEAD |
| `rs964` | Batch 7 of the image-to-3D monsters (`m3dBeastKit`, tools/mob3d `qrig.py`): the jackal, manticore (wing bones of its own, 28 bones), giant elk and displacer beast load as one skinned hide each; every wired portrait stands at its old height (winged ones by the body) within 10%, paws down, head along the body, hide whole through walk, run, wind-up, strike and death (three seeds, on its side, on the floor), coats close to the pictures; winged kits spread their wings in the wind-up; a manticore built before its kit is the old figure, rebuilt in place; no dragon portrait wears a kit; earlier kits unchanged |
| `rs965` | The dragons by image-to-3D (`m3dDragonKit`, tools/mob3d `qrig.py` chain mode): one kit, `models/dragon.js`, a single skinned hide on 39 bones (a neck of five links, head and jaw, four legs, eight tail bones, three bones a wing) worn by the eleven four-legged dragons; the wyverns, forest wyrm, great wyrm, dragon turtle, plesiosaurus and King Black Dragon stay on the old figure. A dragon built before its kit is the old figure, rebuilt in place; each wired portrait at least as long as its old figure with spread wings as wide and its height within 10%; spread wings 1.6x folded; jaw opens on bite and breath; neck and tail bend with the old animation; the breath from the mouth; the hide holds together posed and dead; dead on its side on the floor over three seeds; scales, belly and membranes by region for five colours; the scales' finish, not fur; earlier kits unchanged |
| `rs966` | The serpents by image-to-3D (`m3dSerpentKit`, tools/mob3d `srig.py`): `models/python.js` (giant constrictor snake) and `models/cobra.js` (poison wyrm with a hood, the asp tinted), one skinned hide on a chain of 40 bones and a jaw, put on the old figure's spine line each frame, coloured by a texture unrolled from its picture. Checks: the kits one ASCII line, earlier kits unchanged; one hide on 16+ bones; as long as the old spine; the same sideways slither wave; belly on the floor at rest and mid slither; the jaw opens on the strike; the hide holds through slither, rear, wind-up and strike; dead on the floor in a loose curve, rolled belly up, over three seeds; scales the picture's colour, drawn with the texture; the stand-in is the old figure, swapped in place; the lair's dragon is the kit |
| `rs967` | Batch 10 by image-to-3D: `models/owlbear.js` (an owl's head on a bear, the beast kit), `models/mole.js` (the giant mole, built low and sized by its old figure's length, `o.kitLow`), `models/treant.js` (a two-legged kit like the people's, `m3dTreantKit`; the elder treant and the verdant horror by dye) and `models/hawk.js` (a bird kit by tools/mob3d `brig.py`, `m3dBirdKit`, ten bones on the old bird's joints). Each one ASCII line, one skinned hide on its rig, the old size within 10% (height, the mole's length, a bird's span), on the ground, the head forward and up, holding together through walk, wind-up, strike and flight, dead the same way on the floor over three seeds; the owlbear's own paint without purple or green, the hawk's colours by region close to its picture; a hawk's wings beat; a hawk built before its kit is the old figure, swapped in place; the giant owl and the giant vulture stay on the old figure; the earlier kits unchanged |
| `rs968` | Batch 11 by image-to-3D: `models/croc.js` (one low hide by `qrig.py`'s chain mode with `groundFit` and `mouthCut`, on the giant crocodile, the sacred crocodile with its gold collar and the ammit with its mane, `m3dCrocKit`), `models/frog.js` and `models/toad.js` (each one hide by `tools/mob3d/frig.py` on the old frog's body, jaw, throat sac, hind legs and arms, `m3dFrogKit`, `mobkFrogDead`): one skinned hide each, the old length within 10%, head forward and level, on the ground, the jaws open on the wind-up and the bite, held together through walk, wind-up and strike, dead the same way on the floor over three seeds, colours near the picture's by region; a frog built before its kit is the old figure and swaps in place; the hydra, wyvern and octopus stay on the old figure; the earlier kits unchanged |
| `rs969` | Batch 12 by image-to-3D: `models/shark.js` (one hide by `fishrig.py` on seven spine bones and a jaw cut along the lips, laid over the old shark's swim by `m3dFishKit`, on the reef, hunter and giant shark) and the upright `umberhulk`, `thrall` and `vinehorror` kits on the people's rig (the swamp horror the vine horror's kin): each one skinned hide, its old size within 10% (a shark by length, an upright by height at the portrait's own size), head forward and level, on the ground (a shark at the old one's swimming height), a shark's jaw open on the bite, whole through walk, wind-up and strike, dead the same way over three seeds, the shark's colours by region; a shark built early is the old figure, swapped in place; the wyvern, forest wyrm, hydra, quipper swarm, King Black Dragon and great wyrm stay old; the earlier kits unchanged |
| `rs970` | Batch 13 by image-to-3D: `models/demon.js` (the lesser demon, the abyssal demon tinted violet), `models/greaterdemon.js` (winged; the black demon tinted coal black), `models/vampyre.js` (the vampire spawn too) and `models/dagannoth.js` on the people's rig; the hydra's `models/hydra.js` body (qrig chain mode, `headless`) with five copies of `models/hydraneck.js` (srig, `rigidHead`) on chains copied from the old necks (`m3dHydraKit`): each one skinned hide (the hydra six), its old height within 10%, head forward and level, feet down, the hydra's jaws open on the bite, no tearing through walk, wind-up and strike, dead on the floor over three seeds, the hydra's colours by region, a lesser demon swapped in place when its kit comes, the greater demon's wings wider spread than folded; the xorn, dragon turtle, plesiosaurus and werewolf on the old figure (the hydra of the tides and the mimic went onto kits in RS-971); the earlier kits unchanged but the greater demon's RS-971 `back:1` |
| `rs971` | Batch 14 by image-to-3D: `models/deathknight.js` on the people's rig (the death knight, the Barrows brothers Dharok, Guthan, Verac and Torag and the necromancer's raised knight; it keeps its greatsword), `models/mimic.js` on its own rig (`mrig.py`: chest, lid, four legs; `m3dMimicKit`), the hydra of the tides on the hydra kit with its necks' hide dyed to the sea (`kitDye`), and the greater demon drawn with dark insides (`back:1`): each kit file one ASCII line; one skinned hide (the hydra six) at its old size within 10% (each by its top; the mimic's legs squashed and thickened in the rig); the death knight's head over its chest, the mimic's lid over its chest, feet down; the mimic gapes on the wind-up and claps shut on the bite, the hydra's jaws open; no tearing through walk, wind-up and strike; dead on the floor over three seeds (the mimic upright on its base with its lid fallen back, `mobkMimicDead`); the mimic's chest close to its picture's colour; a mimic built before its kit is the old figure, swapped in place when it comes; the worms, leech, asp, eel, remorhaz, shambling mound and bog beast, werewolf, xorn, dragon turtle and plesiosaurus on the old figure; the earlier kits unchanged but the greater demon's `back:1` |
| `rs972` | Batch 15 by image-to-3D: `models/dturtle.js` on a wingless branch of the dragon kit (`qrig.py` chain mode, the shell rigid on the body bone by `shell`, `legMatch`; `kitNeckStraight`, `kitNeckRoot`, `DRK_KIT.deadT`), `models/hyena.js` on the beast kit for the giant hyena pack's three hyenas (a whole-body picture texture, `bodyTex`; laid on their sides as the swarm dies, `mobkSwarmLie`), `models/kalphite.js` on an insect rig of its own (`irig.py`: carapace, head, three bones a leg; `m3dBugKit`) for the kalphite, the kalphite queen and the workers and soldiers. Each kit one ASCII line; one skinned hide a creature at its old size within 10% (the turtle by its length, the others by their top), the head ahead of the body, feet on the ground, jaws open on the bite (the kalphite's head lunges down), the hide holding together through walk, wind-up and strike, dead the same way on the floor over three seeds, each region's colour checked; a kalphite before its kit is the old scorpion, swapped in place; the owl, vulture, scarabs, rust monster, King Black Dragon and great wyrm stay on the old figure; the earlier kits unchanged |
| `rs973` | Batch 16 by image-to-3D: the octopus family on `models/octopus.js` (one body hide, `tools/mob3d/trig.py`: a whole octopus with its arms cut off under the mantle, its own paint ranked onto the picture's colours, one bone) and `models/tentacle.js` (one arm hide, `srig.py` tentacle mode, 40 bones) laid on each of the old figure's arm lines (`m3dTentKit`, `mobkTentArm`, the old pose's `r.armSet`): the giant octopus in the picture's colours, the kraken, tentacled horror, chosen of the deep and the drowned god's herald by `kitDye`/`kitEyes`; `models/eel.js` on the serpent kit for the giant eel. Each kit one ASCII line; a giant octopus before its kits is the old figure with its tube arms, swapped in place when both come; each octopus one body and one arm hide per old arm at its old top within 10%, on the ground, every arm rooted inside the body and at least as thick as the old arm; the hides holding together through walk, wind-up and strike; dead the same way on the floor over three seeds; the body's and the eel's colours checked by region; the aberration, avatar of the depths, roper, great wyrm, plesiosaurus, xorn, shambling mound and giant leech stay on the old figure; the earlier kits unchanged |
| `rs974` | A polish pass on the image-to-3D beasts and the crocodile: the eight `qrig.py` beasts (lion, wolf, bear, rat, panther, boar, jackal, elk) re-rigged with `denseHead` 8 and `headOwn` (the head in the mesh's own paint, matched to the picture's head): each head 1000 points or more, its colour within 0.05 a channel of the picture's (`cref.head`), a dark nose at the muzzle tip for the lion, wolf, bear, jackal and elk; the fur variants (dire and winter wolf, hellhound, polar and dire bear, tomb jackal) still recolour the head pale or dark; the crocodile's mouth cut (`jawRobust`, `lipSnapQ`) opens clean: the wind-up stretches at most 0.2% of its triangles (was 253 of 36000), the shut mouth under 0.06 H; every kit the pass did not touch unchanged |
| `rs975` | The second polish pass on the image-to-3D kits: the lion's mane darker than its face with the face as RS-974's (qrig `headOwnFace`, `headOwnRuff`, `maneTone`); the hellhound's and the giant rat's lit eyes on their painted eyes (`mobkDarkEyes`); the deaths of the crocodile (a slight roll, the jaw slack), the constrictor, poison wyrm and apep (rolled part-way, the S by the seed, the head flat), the giant frog and toad (onto a flank) the same for the same kill, on the floor, no higher and no more stretched than stated; the thrall with no lump over its shoulders; every kit but the lion, rat and bear as it was |
| `rs976` | The third polish pass on the image-to-3D kits: the duelist and castle servant on new pictures and meshes with their face textures (standing heights kept within 3%), the jester and cultist heads in the mesh's own paint, the dyed cultists' robes dyed evenly (`warmL`), the death knight's cape (bone 15, `cape.py`) laid on the floor when it dies (`mobkCapeFlat`), a dead demon's upright wing pressed down (`mobkWingFlat`), dead hyenas on the floor (`mobkSwarmLow`), the mimic's lid cut on a straight line (`lidSnap`), the umber hulk's glossy hide (`gloss`), the octopus's cut rim on its line (`rimSnap`); the other kits unchanged |
| `rs977` | Four hard rigging cases: the wyvern on the wyvern kit (the forest wyrm was on it until RS-978) (wings by `tools/mob3d/wingrig.py` that follow the old figure's wing turn through sway, walk, wind-up, strike and flight; dead on a flank by seed), the great wyrm (both wings cut from the mane, the body drawn out), and the giant owl's and giant vulture's kits on trial portraits (`brig.py` headBy, upBy, pitch, headPitch, wingLow, `MOBK_BIRD.deadBy`; their own portraits stay the old figure). Each kit skinned on its rig; old size within 10% (a dragon's length, a bird's span); stretched edges under a limit in nine poses; head forward and back up; death on the floor over three seeds and the same again; colour by region; the stand-in swaps in place; earlier kits unchanged |
| `rs978` | Six monsters from the user's reference sheets: the werewolf, shambling mound (and bog beast) and xorn on the people's rig with lit eyes (`o.kitLitEye`; the xorn's one eye in its chest) over their old figures as stand-ins (`o.oldFig`); the giant leech on the serpent kit (no jaw, a round mouth of teeth `o.kitMouth`, smooth skin, its hide from the sheet's side and top views); the forest wyrm on its own serpent kit (rigid head, lifted onto the floor, breathing from its head); the plesiosaurus left on the old figure. Checks each kit skinned, the old size within 10% by the measure each was set by, on the floor, stretch through walk, wind-up and strike, death on the floor over three seeds and the same again, colour by region against the picture, the stand-in swap, and the earlier kits unchanged |
| `rs979` | The plesiosaurus from the user's sheet on a flipper kit (`tools/mob3d/fliprig.py`, `m3dFlipKit`): skinned on 29 bones (the old neck's ten links and tail's eight, a cut jaw, four flippers of two bones); the old length within 10% and span within 20%; on the floor; each flipper's group turns exactly as the old figure's through a stroke, the tips rise and fall, nothing torn in the stroke, wind-up, strike or death; the head forward and upright; dead on a flank by the seed over three seeds, the same again for the same seed (`mobkFlipDead`); the back and belly the sheet's colours; the stand-in is the old figure and swaps in place; the earlier kits unchanged |
| `rs980` | Four long-bodied monsters from the user's worm sheets on the serpent kit: the asp (hood on the head bone, cut jaw), the sandworm and greater sandworm (lower lobe a cut jaw on a given lip line, `jawLine`; risen from the old mound with the hide running on down the hole, `kitDeep`; a funnel of teeth in the gape, `kitMouth.funnel`), the purple worm (rigid head and mandibles, `noJaw`; the sheet's round toothed maw), the remorhaz and remorhaz elder (legs on the chain, cut jaw, the heat ridge glowing from the hide's orange, `kitGlow`). Skinned; the old size within 10% (the asp and remorhaz by length, the worms by height), the larger of each pair larger; on the floor (a worm: out of its hole, nothing under the floor away from it); stretch limits standing, walking, wind-up and strike; the worms' maw at the front, the asp's and remorhaz's jaws open to strike; dead on the floor over three seeds and the same again (a worm topples out of its hole, `mobkWormDead`); hide colours against srig's picture colours; only the remorhaz glows; the stand-in is the old figure and swaps in place; the earlier kits unchanged |
| `rs981` | Creatures' cards show their 3D figure: the boss card draws the boss's current figure (not the 2D routine), whole and filling its box, first as the stand-in while its kit loads and again when it comes, and from the cache when opened again; a serpent, a dragon, an upright humanoid and a small creature too; the target frame and the Last Foe panel draw the 3D figure. Spent arrows and bolts are models: stuck in a kit crocodile, wolf and bandit and an old-figure spider they go in at the skin, are thin against the creature, follow it walking and dead, six at most; on the floor they lie in their tile at a shallow angle or flat, and walking over them picks them up |
| `rs982` | The undead remake: the skeleton ranks, zombies, ghouls and ghasts, wights and revenants wear realistic kits on the people's rig (the skeleton is the sculpted one until its kit comes, then swaps; the wight its old figure, rebuilt in place); each at the old size within 10% by the head pivot, on the floor, its weapon in a hand (sword and shield, bow, staff, axe), lit eyes, not torn walking or striking, dead on the floor the same for the same seed, coloured like its picture; the liches stay sculpted, Karil and Ahrim keep their old figures, the friendly skeletons and zombies wear the kits; earlier kits unchanged |
| `rs983` | The arachnid remake: the scorpions (giant, desert, the swarm's members), the spiders (giant, cave, frost with its ice and blue eyes, the broodmother) and the giant crab wear image-to-3D kits rigged by `arachrig.py` on the old figure's own joints (`m3dArachKit`): each kit skinned with eight legs, its pincers and tail; the old size within 10%; the joints turn exactly as the old figure's through a stride, a wind-up and a strike; the hide on the floor and every foot stepping; tear counts; dead on its back on the floor over three seeds; lit eyes; the picture's colours; the variants' identities; the stand-in rebuilt in place; the earlier kits unchanged |
| `rs984` | A snake's strike is not a crawl, and its head is level: in a real dungeon, each snake on the crawl (python, cobra, asp, apep, forest wyrm) has its head the right way up at rest (the head bone's up within 45 degrees of the world's; it was 60 off); through three strikes the holder lunges (`e.lungeX`/`e.lungeZ`), the coil's tail end stays where it lay and no trail is laid (`e.crawlS`); after them and after a blow's knock-back the head is level (it was on its side or its back with the belly out, for good); it still crawls (a walk away lays its trail), turns back with its head level (`m3dSpineLevel`) and strikes again as well; the old figure lays no trail on a strike either. The twist moved three limits: `rs975`'s dead apep (counted against the standing pose), `rs978`'s forest wyrm and `rs980`'s asp (stretched edges). Shots `shots/rs984_<kit>.png`. Probe `zstrike` (`ZS_NM` the monster, `ZS_N` strikes, `ZS_WALK=1` crawls away first, `ZS_D` the views' distance, `ZS_HEAD=1` aims them at the head): the fore-body's roll before, during and after strikes, the game's view and three close views of its own (`shots/zstrike_<kit>_0a..1c.jpg`) |
| `rs985` | Bodies fall and stay down: over 16 deaths each (`RS985_N` for more) of a human, a dragonborn and a tiefling, with a bow, with a staff, struck hard, and in a one-tile lane - no joint ever rises above 1.3 of the figure's height (it was up to 9.4), none is left inside a wall, no thigh rests more than 0.3 rad past the hip's limit; a dragonborn's and a tiefling's tail lies on the floor (its tip under 0.08, the waist no higher than a human's - the corpse stood half its height up, propped on the tail); a dropped bow or staff comes to rest lying flat (none upright, its top under 0.12), within reach of the body. Shots `rs985_*` |
| `rs986` | Both Hands: the two-handed chop (great axe, halberd) and the greatsword's cleave end before the body - through the blow and its follow-through no fist and no point of the shaft lies behind the body's front (the skin the hips, trunk and legs carry, in each joint's frame; `t_zchop2.run`) on eight races, two heavy builds and five kit monsters, the head of the weapon out before the figure when the blow lands, the off hand on its grip; the spear's thrust and the quarterstaff's sweep the same. A bow dropped after a shot: its drawn string and arrow (hidden by their groups) are not in its box (`m3dRbSeen`), it lies within 0.012 of the figure's height of the floor; a thing that is itself switched off is still measured. Shots `rs986_*.png`. Probe `zchop2` (`ZSHOT`, `ZROWS`, `ZOUT`) measures and shoots every case |
| `rs987` | Loose String: an archer (Wood Elf, Dwarf, Dragonborn) struck down with the bow drawn and the arrow on the string - the dropped bow's string is let go (the rest string shows, the drawn halves and the arrow are off), it falls in a box as thin as a bow never drawn, comes to rest and lies within 0.012 of its height of the floor; a bow dropped after a whole shot and one never drawn lie as in RS-986. `RS987_SOFT=1` lists every failure, `RS987_N` the falls per case |
| `rs988` | Steady Hands: the off hand stays on its grip through the whole of every two-handed blow (15 hero cases, 31 kit monsters: gap 0.01 or less, it was up to 0.211 on the iron golem), no arm turning faster than the blow itself, the blow landing where it did in RS-987, the turned-in arm no nearer the head; the two-handed spear thrust never near the floor (lowest point over 0.3 of the height, it was -0.016), landing between belly and throat and further out; `m3dDeathPrep`'s box leaves out an archer's hidden string and arrow, and a figure with nothing drawn still falls; the flame (`dgkFlame`): two additive MeshBasicMaterial shells whose clone keeps the shader, one program, orange and not pale, soft at the outline, moving by itself, blue when recoloured cold, a brazier of four flames and no light. Shots `rs988_*.png`. `RS988_SOFT=1` lists every failure |
| `rs989` | Clear of the Body: the kit monsters' two-handed blows after RS-988. In the greatsword cleave the fists, hilt and blade stay before the body's own front (13 figures: 0, it was up to 0.092 of the height on the usurper king), the off hand on the grip, no joint turning more than 0.63 rad in 1% of the clip; in the axe chop's wind-up the fist stays clear of the head (goblin warlord 0.165, it was 0.067) and the forearms clear of the face (0.1 or more from the head's middle, it was down to 0.022); all 59 two-handed blows of the zchop2 probe land where they did in RS-988. The dead cape is in `rs976` (24 falls a figure since RS-989) |
| `rs990` | A Real Cape: a kit monster's greatsword wind-up keeps the forearms 0.12 of its height or more from the middle of its head (13 figures; it was 0.028 to 0.095), the fists 0.24 or more, the off hand on the hilt, fists and blade before the body, no upper arm or forearm turning more than 0.63 rad in 1% of the clip; the death knight's cape is a cloth of 70 crossings that hangs as sculpted when it stands (within 0.02 of the height) and moves in a walk. The dead cape is in `rs976` (24 falls a figure, 15 s each: hem and cloth lying on the floor or the body, nothing under the floor, not inside the body, asleep); where the blows land is in `rs989`. |
| `rs991` | Closed Hands: every armed kit's hands round what they hold - fingers round the handle and skin in it, the off hand on the shaft through the blow, the bow's string drawn, only the hands' own points moved, the hands left as packed (goblin, ogre, hill giant, stone golem, crossbow), the hands open at a drop, nothing on the unarmed and the heroes, load time. Probes: `zkithands` (contact sheet, ZSHOT=dir ZPER=7, ZGEO writes the hands' geometry), `zkithands2` (sheets of the blows, ZSHOT ZONLY) |
| `rs991legs` | the death knight's lower legs: no open edge and no inside of a face seen from 24 sides at three heights, standing and walking, the cape hidden; and with the cape, the legs stay before it, standing and over two strides; lying dead (12 falls), no edge of its hide drawn out by more than 0.13 of its height (`t_zstretch.js`, a probe, measures this for any people's-rig kit) |
| `rs789` | A shire's door stones and flags are dark: their average vertex colour stays low |
| `rs788` | The open land has its older grass again: no blade chunks, RS-785's code gone |
| `rs787` | A battle at a town: the card before and after, the banner's words, the trees told where you stand, no shader built by a fade, new creatures warmed off the frame |
| zloot | probe: the drops at a few levels - rarity shares, names with their bonuses and tiers, a rare's tooltip text (ZL levels, ZN drops a level) |
| zloottip | probe: a rare's, a magic piece's and a Ring of Recoil's tooltip, plain and with Alt held, as shots/zloottip0-3.png |
| rs703 | A spell leaves the staff as it comes forward: a real cast at a foe three tiles off, sampled every frame - the bolt waits about half a second, leaves from the staff's head as it leans ahead, its sound with it; the foe flinches (and a miss splashes) only as it lands; the cast lasts about a second; a foe it kills stands till the bolt lands, and the staff isn't put away mid-cast |
| rs702 | Casting with a staff flows: the cast eases out of your guard and back into it with no jump, its moves smooth all through, the staff upright overhead as it's raised and pointing ahead at the thrust - two-handed and one-handed with a tome. Shot: shots/rs702.png |
| rs701 | What's in the off hand while you chop: a tome is put away while your hands are on the axe and is back in the left hand when you stop; a shield stays slung on your back through the swing |
| rs697 | Felling a tree: you walk up to the trunk (an axe's reach from it; RS-698: the tree well over your head, its crown up above the cut; RS-699: side-on, the tree on your left, the axe back over your right shoulder and swung round from your right, both fists on the haft all through - the right up toward the head, the left at the butt; RS-700: the arms out long, nearly straight at the blow), the tree stands on its own while you chop (out of its chunk); wound up, the axe is over your shoulder and the body turned away; at the blow its head is at the trunk at waist height, the body turned into it; the left hand stays on the haft; real blows throw chips (which lie on the ground), shake leaves down, jolt the tree and cut a notch that deepens with the logs taken; stopping walks you back and puts the tree back in its chunk; the last log fells this tree, a stump left. Shot `rs697.png` |
| zsea | probe: the Drowned Temple from the four camera turns (shots/zsea-r<n>.png) and twelve frames of its walk-in (shots/zsea-walk.png) |
| rs670 | a tap whose lift was lost (the page stalled) doesn't swallow every later tap as a pinch; a hidden page lets every finger go; a click-walk over a Planet's seam reaches the far side (its steps kept over the frame switch, a diagonal step over the edge allowed) |
| rs669 | dye a cape inside a building and step out: the town's figure (parked while you were inside) is dressed again; a town's plate on the land says what it is as big as its name |
| rs668 | the Dwarf Gate: every mine at a mountain's foot (generator 21), the gate looking out from it; stepping on, the runes wake, the stone leaves swing in, you go on into the mine and they shut behind you |
| rs667 | no white ring round the boat: sailing on open water, the boat carries no patch of foam under its hull |
| rs666 | after leaving a barrow you can walk again: the figure stands 1.05 out at the door, and a step no longer waits for it to reach the tile's middle |
| rs665 | no risk window when you step onto a dungeon: every kind of site takes you straight in at the standard risk |
| rs664 | no sheer turf beside the barrow's door: the bank comes forward beside the door past the lintel, nowhere steeper than about 65 degrees, the doorway and stair clear (every barrow near the start) |
| rs663 | the barrow's door dug into its mound: one sheet of turf up behind the lintel to its top, a bank either side down to the ground past the facade, none over the doorway or stair (every barrow near the start) |
| rs661 | the barrow's mound runs out into the land: wider than tall by far, its edge sunk under the ground, its skirt washed toward the land's colour (every barrow near the start) |
| rs660 | the last town hitches: a town's point lights padded to a floor of ten from the start, so a room with more lights than the town (the tavern's nine) keys the same programs and its first entry builds none; the robe's shaping yields to the next sculpt try when the budget is spent |
| rs659 | a Planet's loose ends: the chart's trees and peaks drawn upright on the globe's turned faces (a bare chart, a turned glyph layer per face), the landmarks and pins turned too, a stipple instead of hatching on a cube planet, roamers scaled to the land on every size, generator 20's neighbour loops over face edges |
| rs658 | the room-entry and first-floor hitches: the town's palette made once per race and theme and cloned per build, the hearth's grill made in idle time, the post passes compiled against the targets they draw to and the occlusion's depth stand-ins so the first frame below ground links nothing, the people slice tracking the shortest frame |
| rs657 | the town's hitches: a cloak's forty settling steps spread over frames when a cloaked figure comes near (stepped by hand they still settle at once); the shadow passes' programs linked in the prelink with the scene's, so a room's first torch shadow links none; newcomers made mid-play unseen until their programs are linked |
| rs654 | a Planet's turned faces audited: framed off the front face, the plants keep off the gathering trees and the landmarks' feet, the winter ice lies on the frozen water, the far land is laid in the frame you're in, a treasure map's mark stands at its tile; a medium world as it was |
| rs652 | a barrow's sunken stair: the land is cut open in front of its door (no ground in it, a finer patch round it), no water or plants in it, and the walk goes down the steps to the door and into the dark |
| rs651 | a dungeon on the land is a barrow you walk into: you stop clear of its door, Enter walks you up the forecourt, eyes look out of the dark, you go in and down as the dark takes the screen, then floor 1 |
| rs650 | the bar at the top names the rarer lands painted over the ground (haunted forest, jungle, volcanic land, snowy highlands, crystal wasteland) on a medium world and a Planet; plain grass is still grassland |
| rs649 | a landmark first seen from far off (hidden past a Planet's horizon) is drawn where it stands once you come near, its click box with it, and a click on it reaches it |
| rs647 | on a Planet everything goes where the curve puts the land: the sprites bend with it, a town's name sits where the curve has drawn the town, a click on a dungeon a little way off reaches it, a landmark past the horizon is hidden and one near is seen, and the animals of the old frame are freed when it changes |
| rs646 | nothing builds up on the graphics card over a session: rounds into the same dungeon (three floors, its monsters killed) and out leave the dungeon renderer with as many textures and shapes in the last round as in the second, the templates kept at their cap, and a released model's bones' texture freed |
| rs645 | the fps meter's diagnosis on a phone: with no GPU timer it reads each frame's own time (and says so), starts from a double tap, has a dungeon's steps (its torches' shadows, the figures, the cloth, the post-processing, the ambient occlusion, half the resolution) and puts everything back when it stops |
| rs644 | more of a Planet's world in its place on the turned faces: a bridge stands on its own tiles in the 3D land (no plank out at sea), a town is built by its tile in the world (its people and size), a ferry's pier runs out over the water; on the globe's chart a name drawn by two faces' charts turns the same in both, so its halves meet over the seam |
| rs643 | the 3D land's ground in its own colours on every face of a Planet: framed on each face, the ground at every frame tile is its stored tile's (o3Ground read it through the frame a second time); stood in a tundra and a desert off the front face, the land laid in their colours; the map's places the same whichever face you're on; a medium world as it was |
| rs642 | a cube Planet's globe chart without seams: every face that shows has its own chart (every point of the globe on the screen under its own face's), the tiles past a seam the grid doesn't join copy the land across (no inked coast there, its fog the land's), no name out in the void, a line across the void lifted, writing kept on its face, a click across the seam read on that face's chart, turning smooth; generator 19 makes a forest or a desert over a seam one place, generator 18 keeps its places; a generator 14 planet keeps its one chart |
| rs641 | the globe turns any way, as far as you like: dragged down it rolls over the north pole and on down the far side, upside down; a drag across then still moves the land the way you drag; a flick carries on; swung round to a place it comes north up; close in and rolled over, the chart redrawn with its writing upright; a generator 14 planet rolls over its pole too |
| rs640 | a Planet's spacing set to the other sizes': roamers in proportion to its land (one to some 237 tiles, up to 150), generator 18 trimming its dungeons, graveyards and mines to a site per 160+ tiles of land, the same after a save and load; a generator 17 planet keeps its sites and the medium world its 50 roamers |
| rs639 | the names, badges and level tags on the globe's chart stand upright on the polar faces: each turned back about its own place by the angle the face's grid lies at on the screen |
| rs638 | the game's own searches go over a Planet's face edges: a route from the north face onto L found by both planners, its steps landing on the stop, walked to the end; the minimap shows the land past the edge |
| rs637 | generator 17: no narrow seas on a Planet's face edges, small seas only at the eight cube corners, land over the edges with the ground matching across them about as often as inside a face; a generator 16 planet unchanged |
| rs636 | the hand-written shaders on the open land bend with a planet's curve: fishing ripples, bubbles and glows (and rain, fireflies, spell sparks) no longer hang in the air from afar |
| rs635 | no glowing ring on the ground round a gathering spot on the open land; the spots still there to click |
| rs634 | walking works on every face of a Planet: the arrow keys and a click on the ground move you on faces other than the middle one, the figure measured where it is drawn |
| rs633 | generator 16: land, rivers and roads run over four of the seven unjoined cube edges (the seas there gone), seas left only on the back face's three edges and the middle face's corners, nothing left in the void, a walk on foot over the north face's edge continuous with land drawn past it |
| rs632 | the 3D land's frame on a cube-sphere: the lookups exact both ways, the north face's frame that face, sailing over its edge continuous, the frame changing a few tiles in with the camera turned so a key walks the same way, sites clicked at their world place; flat worlds untouched |
| rs631 | a Planet's 3D land bends away round you: the curve in three's shared vertex chunk, one uniform shared by every material, on only for a planet's open land and cleared after; clicks find the bent ground; other sizes flat |
| rs630 | generator 15: a Planet is a cube-sphere of six 124-tile faces: every tile to the sphere and back, a step over each of the 12 edges lands beside it, tiles near one size, land over the joined edges, the preview a world map; a generator 14 Planet unchanged |
| rs629 | a Planet is round: sailing west off the edge comes in at the east and back, sight revealed across the seam, the 3D land rebuilt on the far side; other sizes still stop at the edge |
| rs628 | on a Planet world the map is the globe at every zoom, the chart laid over it: opens turned to you, a town found and a pin dropped by clicking the globe, turns where the map is moved, zooms from the whole world to the chart's nearest, smooth to drag; other sizes keep the flat chart |
| rs625 | the Planet size (generator 14): plates, about a third land, ranges where plates push, deserts in the dry belts, tundra poleward, sea down the seam and at the poles; world code W, saves and loads; zoomed right out the map is a globe you drag to turn and zoom back into the chart; other sizes unchanged |
| rs624 | the first kill has no long frame: hitsplat digits stamped from a sheet drawn at start-up (text only for non-digits), the Last Foe portrait an image drawn once per foe |
| rs623 | provinces: every town the seat of a named province with a ruler and a foe, far land and townless islands wild marches, all land shared out; entering names it; borders on the world map and preview |
| rs622 | world generator 13: sea cliffs high to their lip with deep water below, never by a road, pier, site or river, never lone, dark on the preview; none in a generator 12 world |
| rs621 | world generator 12: roads on lower ground than generator 11, island ferries landing nearer their towns, signposts where roads meet |
| rs620 | the HUD fonts (the hitsplat's 800 weight, which the page never loaded) fetched and drawn while the game starts |
| rs619 | the world preview in clear colours (grass lighter than forest, bright rivers, pale ranges) and no Wilderness: no band, no level, an ordinary death with a grave where it lay, its achievement now The Far Reaches |
| rs618 | world generator 11: ranges in chains, wind-borne moisture, more rivers running together, green banks, no specks, towns on fair-sized land; the same seed remakes the same world; a generator 10 world comes out exactly as before |
| rs616 | on a phone the roads are painted into the ground as on a computer (no old strips), the rest of the painted ground off (runs on an emulated phone) |
| rs615 | a raised house (stilts in a marsh town, a hill terrace) has a stair up to its door; you climb it walking in and come down it walking out |
| rs614 | the land build's end no longer walks the road mask's bytes (the merge under 40ms), and the mask is painted a few stretches a slice, the same as in one go |
| rs613 | the Serpentskin Shroud a robe of snake's skin: scales and diamonds on its skirt and chest alike, glossier, green-edged unless dyed; other robes keep their weave |
| rs612 | a unique named as a robe (the Serpentskin Shroud) is drawn and named as one, still a Defence piece; an old one is put right on load; other uniques keep their look |
| rs611 | a raised minion crawls up out of the ground: sunk and hunched at first, earth thrown up, its ring hidden, then standing ringed on the floor |
| rs610 | raised minions on the coarser dungeon grid (a ghost under 110,000 triangles, a skeleton under 260,000 with at most 24 shadow casters), a ghost's shroud front-sided, a dungeon creature's template the coarse one |
| rs609 | into a dungeon's portal: walked up to the gate, it flares, drawn in shrinking and turning, then the road at full size; a robe's top carries none of the hem's runes |
| rs608 | a robe in at the waist as the body under it, its cloth over the shoulders' tops to the neckline with no bodice showing, the figure in the world in the same weave, and a monster's death with no boneTransform warnings |
| rs606 | the robe over the shoulders to the neck in one cloth with the shoulders and sleeves, its weave laid as theirs, its top in to the neck; RS-607: the weave blended three ways, kept under the rim light |
| rs605 | a dungeon ready in seconds again (not the half-minute shader wait), and the canvas cleared as a new place is built |
| rs604 | a robe in one piece, its cloth up over the chest to the shoulders; no automatic resolution drop |
| rs603 | making "all" counts it: the cooking card says 0 / 7, and what's queued after by its number |
| rs602 | floor after floor, nothing left behind on the graphics card (shapes and pictures hold level) |
| rs601 | a real fight below ground: bodies lie a few seconds and go (no turn of the land needed), never more than a dozen at once |
| rs600 | walking a dungeon only the two torches nearest you redraw their shadows, you cast from them alone (the shadow pass split), the catacombs' skulls and bones cast none |
| rs599 | the tavern's stairs walked up and down before the other floor, off the far end onto the landing; the willow's canopy throws its whole shadow |
| rs598 | below ground you face a foe on the diagonal and a vein at an angle; a gathering spot's disc glows at its rim only |
| rs597 | solid shadows under the trees again: no leaf masked for a dapple |
| rs596 | no road on a mountain or over water, none worn up a steep bank; trees' shadows dappled, leaves drawn whole; rain dims the sun and fills the sky |
| rs595 | the wind slowed (the plants' lean wave, how fast they follow a gust, the gusts' pace) and the dungeon torches' soft waver |
| rs594 | sat at the campfire in a robe and a cape: no cloth worked a frame, the cape still hung; up again, cloth again |
| rs593 | no god rays on the open land: no shafts of light through the woods at any hour |
| rs592 | the walks between scenes: a door swings open before you go in, the town gate opens as you come near and you walk out through it, the stairs walked down into the dark before the next floor |
| rs591 | roads traced into smooth curves and painted into the ground (verge, bed, ruts, lane strip, old paving), no grass on the bed, no tile-square dirt, stones by the road, the road texture built fast, the old strip on low graphics |
| rs590 | a robe's cord low on the waist in the robe's trim colour, tied with a bound knot and two tasselled ends |
| rs589 | the book shut at your side in the barber's chair |
| rs588 | a seated robe folded once and kept (no refolds a frame), up again the seat forgotten; the hearth's grill out on the hearth stone |
| rs587 | the treasure room's door at the room's face, the wandering merchant in a boat on open water, a roamer clicked to chase and fight, a grill over the hearth fire, lighting a campfire compiles nothing |
| rs586 | a hearth fire with logs, embers and shader flames in an open firebox; the sage hat's moon and stars in the trim dye; the robe's cord at the middle of the waist; the shut tome held in the palm |
| rs585 | the dye works: a tome's emblem and clasp as its trim, on both covers; every dyeable unique has a trim that shows; worn gear only; the book shut; the staff up in the palm |
| rs584 | lakes are fresh water: lake spots with river fish, no sea spots or platforms, no surf or gulls; the sea keeps its own; the bar names the land after the time |
| rs583 | the finish textures made at boot in workers, to the byte the generator's, kept in the cache for the next session; the first town's people sculpted over frames after the town shows, with their plates and clicks |
| rs582 | a town's scene parked while you're in a building and put straight back on the way out; back from the land the same houses, new people; a siege staged in town leaves the scene alone; a forced rebuild still rebuilds |
| rs581 | no screen-edge flashes unless asked for; the settings page in five tabs, picture sliders live as you drag and kept, the render resolution |
| rs580 | instanced meshes culled by a sphere round all their instances: a town's palisade is drawn from every side of the town |
| rs579 | the atlas tiles are read from their own row: a spider rendered close up shows its fur, against the same spider flat |
| rs578 | one material for a figure: the finish textures in one atlas, each vertex carrying its tile, roughness, metalness and skin flag; a figure one skinned mesh plus its eyes, a prop one mesh, a townsperson in nine draws or fewer |
| rs577 | lighter land: still things stop recomputing their matrices (unfrozen when they move), plants drawn only within sight (none in view missing), cloth stepped at most sixty times a second |
| rs576 | steadier town frames: no shadows from tiny parts (figures, town), the town sun shadow round what is in view, background work in idle time in short slices, room boards painted ahead a few rows a step (same picture) |
| rs575 | lighter frames: animals and beasts off screen leave the frame (hidden, matrices skipped) and come back up to date in view; your figure sculpted lighter out in the world on every machine (see rs563) |
| rs574 | three.js r159 drawing as r149 did: colour management off, old light units, custom shaders on the new chunk names, instanced/skinned meshes culled by their own geometry, shaders started at once (three compile + isReady) |
| rs572 | a floor loads without long freezes: the parallel link returns at once and draws the same pixels, creatures sculpted a slice a frame behind the card, the chart painted a few ms a step (same picture) |
| rs571 | shaders load faster: a point shadow takes 5 samples round one cubeToUV (was 9 cubeToUVs), every program started at once and linked off the frame (KHR_parallel_shader_compile), no sun below ground |
| rs570 | the skeleton sculpted a few ms a tick with the cache cold (no long stall); hill towns terrace only their buildings, not trees; no woodcutting trees against a town; roads stop at its edge; its pad level with the ground round it |
| rs569 | a sunken temple is laid out as the plain dungeons are: whole rooms and one-tile passages, no loose columns, doorways, all reachable; the sanctum keeps its drowned idol and pools |
| rs568 | the catacombs under a graveyard are laid out as the plain dungeons are: whole burial chambers and one-tile passages, no pillars, doorways, all reachable, still niche-walled with bones and candles |
| rs566 | waterfalls come down the mountains in steps - pools on rock ledges, curtains over the lips - into the river; the water never climbs or sinks into the ground |
| rs565 | Rivers run downstream: each river tile knows its flow (walked back from the sea), and the ripples stream that way |
| rs564 | A tap on a phone leaves no hover box (the made-up mouse move no longer sets the hover spot) |
| rs563 | The phone tier draws less: 3D pixel density capped at 1.75, your own figure sculpted on a coarser grid |
| rs561 | Living details below ground: cobwebs that tremble, chains that swing, rats that scatter, water dripping from the ceiling |
| rs560 | Rooms dressed by purpose: guard rooms, shrines, flooded halls, collapsed passages, stores, root-hung rooms; the solid decos block and never cut a way off |
| rs559 | Stone materials: cracks, worn patches, moss in damp joints, specular maps from the height, wet floors in the catacombs, temples and swamps |
| rs558 | Bloom tuned per site: each underground grade has its own threshold and glow width |
| rs557 | Dungeon ambient occlusion: a half-size depth prepass, twelve-tap occlusion, blurred and multiplied in before the bloom; high setting only |
| rs556 | Dungeon fog and dust: floor mist in caves and crypts, dust that burns in torchlight, a haze of light round each torch |
| rs555 | Butterflies over the flower fields by day and fireflies by night, each one instanced mesh flown on the card |
| rs554 | Painterly grade: golden fields, blue-green woods, a sickly swamp; a painted haze on the distant land; light shafts in a foggy morning |
| rs553 | Plants lean downwind by the gust, waves roll across the grass in the wind's direction, fallen leaves blow downwind |
| rs552 | Water: sun glints, the banks reflected along shores, lily pads on calm water above the waves, reeds at the edge of lakes and rivers |
| rs551 | Cloud shadows drift with the wind (faster in a storm), denser in rain, and fall on the water, roads, leaves and grass as well as the ground |
| rs550 | Painted ground: wandering tile borders, dry and damp washes, sand on beaches and dunes, roads as worn tracks; off on low and phone; GPU cost measured |
| rs549 | Jerkins, hauberks and tunics drape over a heavy body, a woman's hauberk clears her thighs, a tunic skirt in its top's cloth; cloaks hang outside what the body wears |
| rs548 | The robe in one piece: its cloth from the hem up to under the bust over the bodice, no seam at the hips, the cord at the natural waist, turning with the torso |
| rs547 | Robes fall over the hips (no bulge below the belt), meet the bodice front and back, no pinched waist, pot belly in the cloth's shade; rope dreadlocks; mohawk crest |
| rs546 | Nothing worn but what you wear (underclothes in the world, no shirt or trouser pickers); the robe one garment - skirt in the bodice's cloth, a cord, a drape over a heavy body |
| rs544 | Arms and sides across builds: mail sleeves on a hauberk, a jerkin skirt wide enough for heavy hips, arms hanging clear of a heavy body |
| rs543 | Every hairstyle as cards: plaited braids, rope dreadlocks, coiled curls, a standing mohawk crest, a topknot with a wound bun; soft nape fringe |
| rs542 | The creator shows you in linen underclothes cut from the body (briefs from the hips alone, RS-545; a band round a woman's breasts, bent with a stoop), bare feet; dressed again out of it |
| rs541 | Plate fitted to the limbs at every build: poleyn and couter cup the joints (no balls), greave follows the calf, vambrace as thick as the forearm |
| rs540 | Hair moves: hairW weights along the cards, a sway that trails the head on a spring and settles, each figure its own, compiled on the GPU |
| rs539 | Hair finished: scalp under the cards on the hairline, long hair parted and over the ears, swept and ponytail combed back, hair from under helmets, shine kept in the world |
| rs538 | Armour fits the build: belts round the body, robe waists and skirts as wide as the body, tabards laid on chest and belly |
| rs537 | Hair as cards in combed rows (alpha-cut strand clumps, soft second pass, Kajiya-Kay shine); beards too |
| rs536 | Beasts and dragons die on their side, legs out of their bodies, hips square (no rump in the air) |
| rs534 | An empty off hand rests open (closes on shield, tome, blade, bow, two-hand grip); shod feet wear a made boot |
| rs533 | Hair, brows and beards in a streaked hair finish with sheen; more, finer locks drawn to points; beasts keep fur |
| rs532 | Eye sliders: size and spacing, sockets, lids and eyeballs moving together; defaults unchanged |
| rs531 | Muscle shows: chest, traps, delts, lats, arms, thighs and calves swell from soft to hard; sleeves fit; default unchanged |
| rs530 | No flat cards on the face: square jaw sculpted, scars and paint laid on the skin, moustaches of strands |
| rs529 | Face sliders (jaw, chin, cheeks, brow, nose, nose width, mouth, lips, age) in the creator and at the barber's; defaults keep the old face |
| rs528 | Skin shading: a warm subsurface shader for skin, and a flush in the cheeks, nose, ears and lips of flesh faces |
| rs527 | The appearance preview frames every race head to foot (hats and boots included); zoom still finds the face |
| rs526 | The creation screen's race is a picker (arrows, gift, skills, dots); the starting stats row is gone |
| rs525 | Body sliders in the creator and at the barber's (free): presets, random build, reset; the preview sculpts the new figure over frames |
| rs524 | Bodies sculpted to a build (weight, muscle, shoulders, chest, waist, hips, neck, head, legs, arms, height, posture); garments fit every build; old looks default |
| rs523 | A staff with a shield is held in one hand, the shield up on the other arm (it was held like a book) |
| rs522 | Robes as heavy wool (Gandalf in Bakshi's film), finer each tier, Ahrim's billowing; the hem stirs in the wind outdoors, more in a storm |
| rs521 | A far tile change works out the regions, far ground and land normals a little a frame - same results, worst frame at 4x well under 350ms |
| rs520 | A creature kind never seen is built in slices: sculpts splatted and meshed a layer at a time, the build run as a survey, not every frame |
| rs519 | Duergar scouts shoot crossbows (bolts at the loose); old Archers given the kit's quiver once |
| rs518 | Tome icons per tier with your device; the hotbar ranged button shows your own bow or crossbow |
| rs517 | Weapons, staves, bows, crossbows, thrown and jewellery icons drawn per kind and tier, all distinct |
| rs516 | Robe skirts as cloth near you: trail when walking, flare on turns, settle, legs inside; far folk posed |
| rs514 | A worn piece tapped on the figure is described at the bottom, with a take-off button |
| rs513 | Paper doll icons drawn per family and tier (helms, bodies, robes, legs, gloves, boots, capes, shields), dye and emblem shown |
| rs511 | Trousers finer each tier (cuffs, seam runes, gold, green), their trim dyeable |
| rs510 | Every robe takes a trim dye; a plain robe gains a trim band in the dye |
| rs509 | The robe one piece to the ankles over any legs; robe bottoms are trousers; old saves' pieces renamed |
| rs508 | Casts-left worked out once per change of bag, staff or turn, still following the bag at once |
| rs507 | Bending tubes (tails, tentacles, serpents) take normals from the cross-section; bounds every 20th bend |
| rs506 | A tile changing far off rebuilds the land in slices, not in one 1.5s frame at a phone's pace |
| rs505 | A long open-land walk at a phone's pace: land rebuilds start early and speed up, no loading warm-up mid-walk |
| rs504 | skP defaults once per player (the HUD asks every frame); villager cloaks at four solver passes |
| rs503 | Mid-play shader warms sip frames without the card; the freeze sweep skips unchanged land; cache writes in sips |
| rs502 | Deeper floors reuse the first floor's shaders: warm-once materials and a padded, steady light count |
| rs501 | The placed land frozen out of the per-frame matrix walk, its matrices still exact; animated pieces and beasts live |
| rs500 | Sculpts cached in IndexedDB: a warm session rebuilds figures byte-identical with no sculpting at all |
| rs499 | Dungeon and town entry compile their shaders in slices under the loading card instead of one page-freezing call |
| rs498 | The cloth maths gone fast with the same folds: fast normals match three.js, cape bounds measured once |
| rs497 | Zoom on the dye works and barber figure: wheel, pinch and +/- buttons, panned by dragging while zoomed |
| rs495 | A trim dye on the whole cape perimeter and embroidery, a robe's hem runes, a tabard's device and a hat's glow |
| rs494 | You at 540 x 659 (RS-496) on the left of the dye works, redressed as you dye, stacked on a phone |
| rs493 | Gear trims (body bands, helm bands, coif stitching, hat band, cape hem, shield rim) dyed on their own |
| rs492 | A cape emblem chosen and dyed on its own at the dye works, on any cape, shown at once |
| rs491 | The Archer kit's leather quiver on the back (and monster archers'), and a put-away bow across the back |
| rs490 | A crossbow with its own model, shouldered and aimed at the foe, loosed with a kick, then spanned and reloaded |
| rs489 | A bow drawn at an archer's pace with the arrow leaving at the loose, the drawing elbow up and back |
| rs488 | The bow in the left hand, the arrow on its thumb, the bow arm raised at the foe (yours at a monster, an archer at you) |
| rs487 | A bow drawn to the cheek with a bent string and a nocked arrow, the bow arm on the mark, then loosed |
| rs486 | The sun moves in small steps, so the land's shadows hold still between them, yet still swing over the day |
| rs485 | Towns on the land are built in their race's style and sized by village, town or city, with a plate saying so |
| rs483 | The title screen's import is the page's own any-file picker; save files and save-code text files both import |
| rs482 | A save copied as a text code and pasted back brings the adventurer back; a pasted save file works too |
| rs481 | The lantern casts no shadows and torch shadows are only redrawn while something moves |
| rs479 | A grade for each dungeon kind, darker fill, strike effects by material, a beat's pause, the camera easing in for fights |
| rs478 | Leather coifs finer each tier - seam, studs, feather, scales, clasp, spines |
| rs477 | The back gesture closes the open menu or opens pause, and never leaves the game |
| rs476 | Magic staves finer each grade - orb and prongs, gold claws and spiral, horned crown and circling stones |
| rs475 | Cloth hats finer each tier, hem runes shine at the top, tome covers inlaid with your emblem |
| rs473 | The vampire skull emblem unlocks at Defence 60 and is painted on shields and capes |
| rs472 | Capes are finer each tier - hem, emblem, gold edging, fur collar, embroidery, glow; a fire cape is molten |
| rs471 | A dye paints the shield emblem on every metal shield; washing it out restores the tier's colour |
| rs470 | Shield emblems chosen at the dye works, each metal learned (worn or forged) teaching another |
| rs469 | Tower shields in every metal: more defence, worse aim, forged from four bars or found, tall in the hand |
| rs468 | A stooped wood elf's face looks ahead like a human's, not up |
| rs467 | A shield is strapped to the forearm and, raised, covers the body face out and point down |
| rs466 | Metal full helms are closed great helms and kiteshields metal kites, each tier finer than the last |
| rs465 | Two-handed weapons keep the left hand on the grip through guard and blow, each with its own blow; wizard staves stay one-handed |
| rs464 | Every recipe row has a bench; bolts, darts, knives and special ammo are made at the fletching bench |
| rs463 | No resource tooltip reads undefined, sends you to the alchemist for runes or quotes an old-tier level; the skill guides match the game |
| rs462 | No D&D ability scores: none on the sheet or in the save, none rolled on gear, old score bonuses folded into gear bonuses |
| rs461 | Only you and folk near you wear simulated cloth; distant folk swing their cloaks the cheap way and still move |
| rs460 | Dyeing the Visage of the Sage recolours the hat at once; washing it out brings back its indigo |
| rs459 | A cloak stays calm through snap turns, lunges and fast runs, stays out of the body, and drapes over dragon and tiefling tails |
| rs458 | A cloak is cloth: pinned at the neck and shoulders, it hangs, trails behind as you walk, settles, and stays out of the body and legs |
| rs456 | A unique armour piece's material follows its name or strongest stat; the Visage of the Sage is a wizard's hat with its own look, old ones fixed on load |
| rs455 | No orb-from-glass recipe; the unpowered orb comes from a silver bar |
| rs454 | The D&D ability score improvements and feats are gone; an old save with feats loads and plays without them |
| rs453 | Gear arrows judge base stats only; bonuses in their own box with a weapon's kills and awakening |
| rs452 | Dungeon stairs and ways out are solid to monsters, and nothing lies in them |
| rs451 | A giant crab is well over a tile across; giant rats and plain crabs stay small |
| rs450 | A skeleton archer's arrows fly from it to its foe |
| rs449 | Fishing a cave pool shows the line from rod tip to float; a tome shuts whenever the weapon is put away |
| rs448 | Any part of a shopkeeper's counter opens the shop when clicked |
| rs444 | (RS-446: the round step back, no band under the rose's points; RS-447: no gaps between them) The compass rose is a stone step of bevelled two-tone points under the waypoint, which stands a step higher on it |
| rs443 | The town's cobbles are a fine 1024px layer in irregular courses over the paved tiles, made once and reused; the compass rose over it |
| rs442 | A trinket's icon is a claw charm, not a pendant like an amulet |
| rs441 | A timber house's braces never cross its windows; its shutters swing open either way, none square out from the wall |
| rs440 | The XP tracker shows while you cook or work a batch, clear of the cooking card |
| rs439 | Every craft takes 1.3s a piece (twice as long); at your campfire you sit further back, the marshmallow held out over the flames |
| rs438 | A dead boar lies on its side, legs out, mouth shut, head in line; its jaw meets its snout |
| rs437 | Someone on the road turns up a few leagues off and waits to be met; a skeleton with its note lies where you can see it, to be searched |
| rs436 | A story quest's place in the wilds is drawn as a scene (the Goblin King's hall and nine others), not just a ! |
| rs435 | The loot filter salvages Gilded armour by tier and bonus; real rare, set and locked pieces stay kept |
| rs434 | Ambushes while camping or gathering are real roamers that come for you - seen first, closing in as you move or work, stopping your work, fighting when they reach you, losing your trail if outrun |
| rs433 | A treasure map's X and a clue scroll's spot are marked on the world map, the minimap and the ground; reading there digs up the casket or moves the trail on |
| rs432 | Frogs and birds slump belly down where they die (no tipping onto a side, no legs through the floor); a beast's legs stay outside its body as it falls |
| rs431 | Every armour tier (plate, hide, robes) keeps the lower tier's finery and adds more; a robe's trim band and runes ride on the skirt; the mantle shows |
| rs430 | A rune robe's hem runes are a gold layer on the skirt that moves with it, not loose glowing blocks |
| rs428 | Mining and woodcutting swing the tool again (weapon put away); a room has sconces on the back and west walls and on posts in its low east and front walls (RS-429) |
| rs427 | A fallen body's thighs stay within about 20 degrees back to 120 forward of the spine; altars solid, none in a pyramid; no chest or altar blocks a way through or stands by the stairs |
| rs426 | The bounty board at the tavern's right-hand wall with the Captain to its right; a minion hurrying two squares (straight or on the slant) walks through both, without jumping |
| rs424 | At night every town lamp keeps glowing as you walk away (a pool under it, a glow at its head, dimmer where a real light has it); a light handed on fades up; no obelisks round the waypoint, none of it by day |
| rs423 | A shut tome is only the shut book (the open book's merged pages no longer show inside it), and open only the open one |
| rs422 | (RS-425: the waypoint in line with the Peddler's path, no one on its steps) Food on the fire while you cook (a grill over the campfire, a skillet on the hearth, browning as the bar fills; the cook panel a corner card meanwhile); the waypoint in the middle of the square, with benches and a lamp at each corner, everything still reachable; your weapon put away out of a fight (hip or back, the shield on the back) and drawn to fight |
| rs420 | Minions go round walls to the foe and archers shoot only what they can see; you pick the minion and the bones; monsters (and you) step and strike on the diagonal, round no corner; the XP tracker's auto/manual switch; RS-421: idle minions follow you round walls |
| siege | breaking a siege, fought at the real town: the field before its barred gate (three waves, the watch beside you), then its own streets and buildings with the gate swung open, the warlord in the square; a raid in the real streets |
| rs416 | The watch's torch flame is sconce-sized; doorway arches spring higher in the floor's own pillar stone, the doors as tall; women's clothes lie flat across the front below the belt |
| rs415 | Her hips no wider set than his and her tunic closer at the waist; an Egyptian pyramid; the rat king bigger and crowned; stone archways over every dungeon door, the treasure room's door studded and no taller than the walls; sconces on the gate towers; capes over the shoulders |
| walkleak | A minute's walk over the land leaves almost nothing behind on the graphics card (animals, wandering groups, corpses, old land's foam, glows and depth maps); the water reads the depth of the land showing |
| deathall | Every creature dies its own way and ends on the floor: octopuses slump, sharks, frogs and treants tumble, swarms scatter; nothing floats over the floor; thighs swing back no more than about 20 degrees |
| xptstay | The XP tracker holds still while you gain xp, in its own place and where you've dragged it |
| rs411 | The XP tracker's bar wraps round at a level-up; explored doorways stay drawn out of sight; a recipe's logs count plain logs only (building costs any kind); the fight minimap hides behind menus; the world map pans by the pixel |
| dgshadow | In a dungeon the lantern over your shoulder throws your shadow on the floor, redrawn every frame as you walk |
| nosnap | Rapid key presses never get you ahead of your figure (no jump to catch up), in the dungeon, on the land and in town; the dusk light fades without a jump |
| dgminiwalk | A click on a seen spot of the dungeon minimap walks you there; an unseen spot does nothing; the floor under it isn't clicked |
| dgrooms | Plain dungeons: rectangular rooms, corridors a tile wide, arches and oak doors that block sight and open on a push |
| dgkeep | Every dungeon you haven't cleared keeps its floors through saving and loading - not just the three most recent |
| savelock | A character can be locked on the title screen so it can't be deleted; the lock outlasts saving |
| grottoexit | Out of a grotto, cave or ruin (won, fled or turned away) you stand on the next tile, not inside its model |
| walkstutter | A long walk: the new land compiles a few shaders a frame before the swap, the woods build in slices, animals in reach are kept |
| nativeres | RS-403: every view at the screen's own resolution; one scaler steps down only under 60 fps |
| owdraws | RS-401: the open land's draws - batched gathering-spot effects, merged land, creature culling and shadow distance |
| deadcode | RS-400: the skeleton studio renderer and the raycaster frame buffer are gone; skeletons still built |
| hudthrottle | RS-399: the game loop rebuilds the HTML HUD ten times a second; actions still rebuild at once |
| gpurain | RS-398: dungeon dust and the land and town rain move in vertex shaders, no per-frame upload |
| dgfx | RS-397: particles, loot beams, vein glows, hover glow and arrows/spell bolts as scene objects, not 2D |
| dgcanvas | RS-396: the dungeon view on its own canvas (no per-frame copy); vignette and hurt/heal edges in the post shader |
| shadowwalk | RS-395: on the open land the shadow map is redrawn every frame while you walk, and snapped to its texels |
| dminimap | RS-394: the dungeon minimap turns with the camera, shows N, and has the turn buttons |
| dsconce | RS-393: dungeon wall torches are 3D iron sconces; their light is on the GPU, no CPU light map |
| sconces | rooms are lit by torches in wall sconces, not ceiling lanterns; daylight by day, torchlight at night |
| tavgames | RS-391: the tavern's games played for real: dice poker, twenty-one, the wheel and darts at a standard board |
| winlight | RS-390: window light follows the hour: rose at dawn, warm white by day, orange at dusk, none at night, in the shafts, the glass and the room's tint |
| bedsleep | RS-389: renting a bed lays you in it, fades the night out, wakes you just after dawn with daylight in the windows, and gets you up |
| rs386 | RS-386: stools pulled in to tables; bank ammo coloured and quiver rows with tooltips; seated robes drape round the seat; posts stop short of the wall top; you stand at the edge of a town's tile |
| hbsweep | RS-385: gathering no longer rebuilds the hotbar every frame (the sweep carries its start time); the gather bar only writes what changed |
| rs382 | RS-382/383: the hooded figure sits in the tavern's dim corner, back to the walls, behind a table; a game saved in a town loads in that town |
| fieldwon | RS-382: a won overworld fight stays open until you walk off its edge (ambushes too); a field with no way out gets a portal |
| hoverpick | RS-381: mouse moves are only noted and picked once a frame; the land is picked by its heightfield, creatures by a sphere; the tooltip follows once a frame |
| townmerge | RS-380: town props merge by make with baked vertex colours, window panes merge into their buildings, puddles are one instanced mesh, the glass keeps its palette material |
| skinall | RS-379: every creature template is skinned into a few meshes once, one skeleton per figure, culled by one sphere; props baked whole; spiders too; a copy binds to its own joints |
| restrig | RS-378: dragons, hydras and crocodiles as chains of joints, serpents as a rope, birds tumbling out of the air |
| quadrig | RS-377: the four-legged beasts: a bending chest with the forelegs and neck, wrists and hocks, the trot, the chain-of-joints death |
| humanrig | RS-376: the two-legged figure: waist pivot, split torso, ankles, the walk cycle, the chain-of-joints death |
| rs375 | RS-375: menus under the top bar; boss-beaten card framed; small folk taller; the open treasure door stays drawn when you stand in it |
| rs374 | RS-374: no white flash on the dead; bank side by side with the quiver; one row of bag tabs; citizen names on pointing; no boss menu; the treasure door swings open |
| menupanel | RS-373: menus are centred framed panels sized to their content; title, character making, death and equipment keep the whole screen |
| deaths | RS-371: beasts roll on their side, folk fall with limp limbs and drop their gear, skeletons fall apart, oozes puddle, ghosts dissolve; harder blows throw harder |
| lootfammo | RS-370: the loot filter's ammo tag (arrows, bolts, thrown weapons) |
| townwalk | RS-369: townsfolk walk errands all over town, go into the tavern in the evening, home at night |
| templerunes | RS-369: the basic runes are sold at the temple, not the alchemist |
| ammostack | RS-369: arrows and bolts stack in the quiver (never loose in the pack), darts onto the ones in hand; the bag's Quiver tab |
| dgsolid | RS-369: solid refuse never cuts a way off; chests are solid, bump-to-open, lid animates; no pyramid braziers |
| roamterrain | RS-369: wandering groups keep to land or water, by where they first turned up |
| townpuddle | RS-369: town puddles shrink and dry after the rain |
| weatherclock | RS-369: weather on the real-time clock: rain every 3-7 days for a few hours, foggy mornings |
| travelmap | RS-368: the waypoint and house portal maps zoom, pan and pick; the portal shows its places on the map |
| ragdoll | RS-367: bugs die as rigid-body ragdolls (on their backs, legs curled, never in a wall); every corpse stays above the floor and fades |
| landreach | RS-366: the built land is 96 tiles a side and rebuilt by the camera's reach, so its edge never shows zoomed out |
| phonetier | RS-365: the phone tier as a setting on a computer, switched on and off live |
| lootfilter | RS-362/364: the loot filter menu - tiers and gear bonuses to salvage; no junk tag |
| snakesize | RS-361: serpents sized by footprint - a snake about a tile, a giant two, a mythic three |
| spire | RS-360: the Black Spire landmark: sealed before the quest, the gate and knight's floor on it, eight floors of the dead after |
| spiregate | RS-359: arriving at a quest site takes the quest's dialog, not the dungeon prompt (the Black Spire's knight's floor) |
| cull | in towns, whole things the camera can't see are skipped; dungeon lights' shadows refresh on their own clocks; a desktop dungeon never drops below render scale 0.7 |
| diag | double-clicking the fps meter switches sprites, grass, lamps, soft shadows, shadows, multisampling, people and the ground off in turn and reads the card time each saves; each is undone after |
| profile | the fps meter shows where a frame's time goes (3d, hud, loop, gpu), measured only while it is on |
| jointmerge | townsfolk are one skinned mesh per make of part, colour in the vertices, still walking and striking through their bones; your figure is untouched |
| gpupref | the town and land renderers ask for the high-performance GPU, and the fps meter names the card drawing the view |
| nodering | gathering-spot chunks reach as far as the camera sees, never past the built land; a walk keeps the chunks round you; a window move keeps the chunks still inside it |
| landfar | a coarse far ground of the whole world sits under the built land; a window move builds the new land over several frames while the old shows, then swaps in |
| townperf | a town's still parts bake into one mesh per material per building or tree, the townsfolk are sculpted coarse, far folk cast no shadow, fades still work; draw and triangle counts stay under their caps |
| lich4 | The Waking Lich IV points at a graveyard (never a tower), its relic on floor 6, and the graveyard is made six floors deep; an old save aimed at a tower is moved |
| mobanim | every bestiary creature has a 3D model that moves when it walks, when it winds up or strikes, and topples when it dies (serpents slither, oozes heave, floaters lean, crocodiles lunge) |
| viewwarm | the open land and a town compile their shaders at build (whole scene plus stand-ins for animals, spot kinds, camps, markers, see-through buildings), so a walk, a turn and nightfall compile nothing new |
| dgwarm | a floor's props and monsters are compiled with it at load, so no shader builds mid-walk (the dungeon hitch) |
| rs342 | dragon lair masters are level 126 and big; god staves, capes and relics are Unique and never sold by the loot filter or junk sellers |
| bigbosses | mythic beasts and world bosses are level 126 and sized by what they are, bigger than the run of their kind |
| heads | many-headed creatures (hydras, King Black Dragon) keep their necks and heads apart through the whole animation |
| godspells | the god spells have their own labelled rows in the Spells tab, and a god staff names its spell |
| rs337 | the carpentry bench saws logs your Construction level can work; resources A to Z; story quests follow a site that moves when its master falls |
| cutclick | a click on floor seen through a wall the cutaway has dissolved goes to that floor, not the wall |
| gates | every town gate is bigger, with two oak doors standing open and the race's banner on each side |
| rs335 | the hooded figure can be clicked; trees and rocks can be searched for on the world map |
| rs334 | arrow types by name with icons in the bag, world map bars at the top, a draggable fps meter on the right, race banners on city gates |
| sqreturn | a fight, boss, puzzle or choice after a "go to" keeps its quest marker when left unfinished, and is offered again on coming back |
| perfwild | gathering spots are baked into one mesh per material, and the land's deer, rabbits and boar are sculpted coarse |
| dummy | the archery butts are training dummies: walk in for melee, click from range for bow or magic; tallied by style against chosen armour, nothing spent |
| dgquest | a quest in the dungeon you're in shows under the top bar; the quest bar has its own Quests, Journal and Tasks tabs |
| questtabs | the side window's quests tab has Active, Journal (story quests, click for the log) and Tasks (Slayer, contracts, bounties) tabs |
| bladewalk | the swinging blade is a trap: cocked and still until you step under it, then it drops and sweeps; paths go round it when they can |
| qbtip | hovering a quick-bar slot shows what it holds; protection prayers wear a shield round their mark |
| dgminimap | the minimap in dungeons and roadside fights turns with the camera, like the overworld's |
| starlily | starlily patches show by day (closed, not pickable) on the map and land, and open at night |
| mimic | the mimic has its own chest model with a toothy lid, tongue and six legs; the lid gapes and snaps |
| hooded | The Thieves' Guild quests come from a hooded figure in the tavern's corner, not the tavernkeeper |
| bagmats | Herbs, forage, ores and materials show in the side window's bag and under the All tab |
| dglight | Light carries half as far in dungeons (lantern, torches, fog, glows, narrower shafts); a blade swings in real time |
| qbpick | Clicking an empty quick-bar slot opens the bag in the side window showing only what can go on the bar; tapping one fills the slot |
| thrall | A resurrected thrall stands beside you as a 3D ghost, skeleton or zombie and swings at the foe it strikes |
| waitbtn | On a phone the d-pad's middle hourglass waits a turn in dungeons and fights (dimmed on the land) |
| sidebooks | G and N open the side window's Spellbook and Prayer tabs (rune pouch, books, bones there; the old menus are gone); arrows are enchanted at the fletching bench |
| compactbtn | On a phone the hotbar has a button for Y (compact mode on and off), still there in compact mode |
| dragfirm | A dragged window follows the pointer exactly and stays where it's dropped (no easing, no tug back) |
| townmap | The world map opened in a town fills the window like outside, hides the town minimap, and has its hotbar slot |
| boardink | The bounty board's parchment cards use dark ink for rewards, difficulty and level (contrast at least 4.5:1) |
| mapsearch | The world map's search box finds discovered places by name or kind, rings and lists them, and hides undiscovered ones; a wandering merchant is a merchant from first sight |
| clicksure | A click always works in a fight (the monsters' answer is hurried, held HUD buttons are not redrawn); no water inside the boat |
| shore | RS-105 to 117, RS-311: water stays on the water; a sea or lake shore is a beach that slopes into the water, land corners out in the sea are rounded off, the middle of every land tile stays dry, river banks stay low; waterfalls flow |
| sitrobe | RS-310: a robe bottom on a seated figure folds onto the lap over the thighs, falls from the knees, stays above the ground, and takes its own shape again on standing - on six race and sex combinations |
| campseat | RS-309/310: at your campfire, with a tent or just the fire, you sit on a stool facing the flames, beyond the fire from the camera and beside the tent, the staff and book put down and a marshmallow on a stick over the fire; walking off gets you up |
| praymix | RS-306/307: which prayers go together - a ranged or magic prayer clashes only with attack and strength prayers and with each other; in the curses a Leech switches off the Saps and Turmoil both; the two books never mix |
| beltline | RS-305: a robe top is a bodice ending flat at the belt line and the robe bottom's waist rises to meet it with the same oval, under the sash, on every race and both sexes; a one-piece robe and a robe top over plate legs too |
| qbars | RS-304: two quick bars up by default (1-9 and shift + 1-9), each across or down, either switched off in Settings; the prayer page's stars put prayers on them |
| bagtabs | RS-298: I opens the stats beside the equipment, centred; the bag under the figure in tabs (all, gear, food, scrolls, resources, junk) with the old inventory's search, sort, buttons and details; P is the stats alone |
| drape | RS-297: a cloak drapes over a wood elf's and half-orc's hump instead of through it; a shield sits against the knuckles; a tome rests on the left palm, pages tipped up; the land is named under the clock bar |
| stairclick | RS-297: a click anywhere on a drawn staircase (treads, risers, sides) picks the stairs from every camera turn, and walking there takes them |
| offhand | RS-295: an off-hand blade in the left fist (held ready, drawn back with the main hand), a tome held to read, shields unchanged; hair under a helmet stays inside it |
| mhead | RS-294: sculpted monster heads (golem, fish-man, mind flayer, umber hulk with moving mandibles, gnoll and jackal with a hinged jaw, bugbear, yeti, kobold, lizardfolk); dragonborn helmets sit on the skull, the cowl opens for the snout, the crest stays under a helmet |
| skirt | RS-288: a woman's tunic skirt and robe bottom stay outside the garment's hips at every height and angle, in every build, over plate, cloth or no legs |
| cloak | RS-282: a cloak hanging from both shoulders in folds, clear of the pauldrons, with cord and brooches, swaying with the stride; kite shields (curved, rimmed, riveted, a cross) point down for emblem bearers and metal kiteshields; round shields stay round |
| helm | RS-281: sculpted helmets - kettle hat, great helm (visor slits, breathing holes), spangenhelm skull cap (nasal, cheek plates; horned, winged, crested), wizard's hat, hood; the hooded head wears the hood |
| face | RS-280: eyes in sculpted sockets under lids, eyeballs with iris and pupil, brows, nostrils; hair and beards grown as strands merged into one mesh over a scalp dome |
| wear | RS-279: sculpted garments over the body (tunic, jerkin, hauberk, breastplate and fauld, robe), matching sleeves and hose, a neck in the neckline, a belt round the body, sculpted pauldrons, a hanging tabard |
| beetle | RS-278: giant scarab, tomb scarab, scarab swarm and rust monster rebuilt as high-detail beetles (shell opens over wings, mandibles, feelers, six legs, propeller tail); the hyena pack and town dogs on the sculpted wolf |
| quad | RS-277: bears, owlbear, boars, elk, great cats, rats rebuilt on one sculpted builder: on their feet, jaws that bite, antlers/tusks/mane/tentacles/wings; wild animals and the town cat build |
| lowtier | RS-276: sharks, quippers, birds (and the town hen), treants, five-headed hydras, xorn, dust devil and manticore rebuilt in high detail; they move when they attack and stand on the floor |
| frog | RS-271: frogs, toads, crocodiles rebuilt (tongue, warts, teeth, crested tail, ammit's mane, sacred collar); RS-272: the shambling mound a shaggy swamp shambler with a trunk; the wisp a tall flame |
| ooze | RS-270: oozes rebuilt: a smooth heaving jelly with bones inside, three jellyfish, a whirling water column, a vine-hung shambling mound, a wisp; they move when they attack and each figure moves its own surface |
| tentacle | RS-269: tentacled monsters rebuilt: sculpted mantle/eye-orb/roper, every arm a smooth tapering tube that writhes and lashes on the attack; right arm counts, the herald's crown |
| serpent | RS-268: serpents rebuilt: one smooth body bent along a moving spine (snake, cobra hood, worm maw, finned eel, leech, remorhaz); it moves as it strikes; each figure bends its own body |
| breath | RS-267: a dragon's breath shows: it rears back, a cone of its element pours from its jaws onto you, and its jaws gape |
| dragon | RS-266: dragons rebuilt in high detail: sculpted body, horned head with a toothed jaw that bites, clawed legs, membrane wings; wyvern on two legs, turtle shell, plesiosaurus flippers, three-headed King Black Dragon |
| women | RS-265: women look like women: feminine head sculpt (narrower jaw, fuller lips), lashes, no square jaw, slimmer arms; about two in five townsfolk are beardless women |
| torso | RS-264: torsos sculpted finer; a woman's bust sculpted into the torso (stands out, no stuck-on balls), narrower waist, wider hips; picking Feminine clears the beard |
| wolf | RS-263: the wolf rebuilt in high detail: sculpted body, ruff, black nose, ears, a jaw that opens on its fangs to bite, four legs on their paws, a jointed bushy tail; jackals, hellhounds and werewolves share it, a town dog doesn't |
| hdbugs | RS-262: the spider and scorpion in high detail like the crab: glossy shells, smooth round parts of 20+ sides, the spider still furry, two sculpted finger blades on each scorpion pincer |
| crab | RS-258/259: the crab rebuilt after the Sally Lightfoot: a colourful glossy shell wider than long, eyes on stalks, two matching red claws, four pairs of legs on the ground; scorpion and spider still build |
| spider | RS-257: the spider rebuilt: head-and-chest and a raised abdomen, eight arched legs on the ground, it animates; frost and cave spiders too; scorpion and crab still build |
| scorpion | RS-256: the scorpion rebuilt: plated back, eight arched legs on the ground, two pincers, a five-segment tail curling over the back to a sting; it animates; spider and crab still build |
| human | RS-255: the human after the Men of Gondor and Rohan: squarer jaw, long hair and full beard, a belted tunic with an embroidered hem under a fur-collared red cloak; armour takes over; townsfolk wear tunics too |
| halfelf | RS-254: the half-elf as a Strider-like ranger: elf-touched face and stubble, a leather jerkin over linen sleeves, dark trousers in the chosen colour, a green cloak with the hood down; armour takes over; townsfolk match |
| tiefling | RS-253: the tiefling after Bakshi's dark cloaked figures: narrow angular face, pointed chin and ears, eyes glowing in their own colour, a long dark trimmed coat under a high-collared mantle; armour takes over; townsfolk match |
| gnome | RS-252: the gnome: a tall felt hat curling back with goggles on the brim, bushy brows, rosy cheeks, round belly on short legs, a tinker's apron; a helm and armour take over; townsfolk match |
| halfling | RS-251: the halfling after the cartoon hobbits: round belly, curls, rosy round face, button nose, big hairy bare feet, a buttoned waistcoat over shirt sleeves with knee breeches; armour takes over; townsfolk match |
| halforc | RS-250: the half-orc after Bakshi: broad hunched shoulders and long arms, heavy brow, flat nose, underbite and tusks, swept-back ears, amber eyes, dark rags; orcish townsfolk match |
| dwarf | RS-246: the dwarf after Bakshi: broad barrel chest and shoulders on short legs, big nose, heavy brow, a great beard to the belt with gold-bound braids (not when clean-shaven); dwarven townsfolk match |
| highelf | RS-245: the high elf after Bakshi (circlet, almond eyes, long gold-hemmed robe and mantle out of armour); ticks on the figure slots hide a worn piece on your figure while it still counts |
| woodelf | RS-242: elves split into high elves (magic) and wood elves (bows); the wood elf is tall, gaunt and stooped on long thin limbs, with a leaf cap, leaf tunic and bare long toes; an old elf save loads as a wood elf |
| cblvl | RS-240: the 1-20 power tier is gone - monsters are scaled to exact combat levels, floors and bands are in combat levels, gear drops from the level it needs |
| gearcmp | upgrade/downgrade is judged against the style you fight with: plate is a different style to a mage in robes, better robes are an upgrade; and the other way round for a fighter |
| solid | landmarks are solid: no walking through the tower, the great tree or the volcano, and no site, point of interest, road, gathering spot or wandering group inside them; each can still be reached |
| lookout | the tower is a lookout: climb it from its foot, the camera stands high on the gallery with a wide, turning view, the land in sight goes on your map, a key climbs down |
| volcano | the volcano is part of the land: a tall cone with a sunken crater, lava runs down its flanks; the stand-in cone only shows from afar |
| intdoor | inside a building the way out is a real door, shut in its frame: round in a halfling shire, plank elsewhere, in oak, golden oak or cherry matching the street side; none where there is no street door |
| skroam | a wandering group led by a skeleton walks the overworld as the sculpted skeleton (it had no model) |
| hobbit | a halfling shire is hobbit holes: every building a turfed hill shaped round its round hinged door and windows, and the overworld town is little hills round a party tree |
| racetowns | every race has a town (a shuffled deck per world); the new towns have their landmark (kitchens, workshop, brazier, ember altar, minstrels), once a day, and townsfolk of their race at its height |
| races | every race has its own figure (heights, orc face, dragonborn head, tail and claws, tiefling tail, halfling feet, gnome nose) and reworked trait: skill xp, accuracy, crits, damage taken, haggling, Relentless Endurance |
| foebeat | in a 3D fight the monster's counterattack lands a beat (~1.1s) after your blow, you can't act until it has, and with deferral off it's instant |
| nofs | the game never goes fullscreen on its own (first click, game start or resume); only the corner button asks for it |
| skeye | a dressed skeleton's eyes glow its class colour in the flat fallback drawing too, matching the 3D kits |
| pyramid | pyramids in the desert: placed in a new world, their own floors, theme and tomb-dweller roster with 3D models, the risen pharaoh or a god of the old lore as the boss, the land model and the bestiary |
| rs211 | dragon heads look ahead, a skeletal warrior is bare bones and a sword, and the player's staff stands as it does in the barber's chair |
| maptown | the world map opens in a town (no walking while it's up), and its ! marks - quest objectives and wandering threats - show a tooltip |
| bestboss | the bestiary's bosses tab: every boss can be picked, turns in the model viewer and shows its lore, style and drops |
| wpfit | the waypoint window fits the screen with no scroll bar on a phone, the map shrinking to the room left |
| held | staves and bows stay upright with the arm low and tip back on an overhead wind-up, a staff's orbs circle its head, the shield sits past the fingertips, and leaving a dungeon puts you beside its entrance |
| grip | the left hand is a mirrored right hand, and every weapon, staff, bow and tool handle sits inside the curled fingers |
| dgpersist | a site's floors are kept with the save (dying, stairs and reloads bring back the same floor), the gravestone stands where you fell below ground and is reclaimed there, and the fallen master opens a portal out instead of ending the run |
| iso | isometric 3D everywhere: no key or saved setting switches to a flat view |
| bvzoom | the bestiary model zooms (wheel, pinch, buttons), picking a creature keeps the list's scroll, weapon wrists turned and one-handed axes flipped |
| crafttier | each crafted quality step (Fine, Exceptional, higher level) and each reinforce step gives better stats, even on small numbers |
| townanim | the town's dogs, cats and chickens are animated, not frozen |
| classgear | monsters look like their trade: each goblin, orc and kobold rank has its own figure and gear, and every skeleton is the sculpted model dressed for its class |
| potstack | potions stack in one bag slot with a count; drinking or selling takes one; counts add up stacks; old saves merge on load |
| nosockets | the old socket runes and runewords are gone: old saves' runes are cashed in, sockets come off gear, rune quests become potion quests |
| hearth | the hearthstone: bind it at a waypoint stone, T takes you back from the open land or a town, not a dungeon; it cools down and is saved |
| altarspace | runecrafting altars stand only on their own ground and keep their distance from each other |
| charsheet | the character sheet: two pages side by side over the game (no dark backdrop), stats with tabs, the figure with the whole bag under it; gear moves by drag and drop |
| bal2 | the RS-194 balance pass: combat xp per damage, trimmed coins, the smith's falling prices, gathering and production xp rates, bones, slayer and runecrafting |
| xpt | tick skills in the skills menu to choose what the XP window shows |
| rooms | building interiors: floorboards and flagstones with depth, panelled walls, rugs, daylight through the windows |
| door | walking through a door: swings open, camera leans in, room appears, eases out; and back out with the door shutting |
| roads | nothing spawns on a road except the towns, and nothing spawns on top of anything else (RS-131) |
| chardel | deleting a character on the title screen: tap once to arm, tap again to delete, no browser pop-up |
| routebtn | the route and gravestone buttons over the hot bar: plan a route, set off, stop; walk back to your grave |
| graves | one gravestone per death (up to ten), the nearest is the one you head for, picking one up leaves the rest |
| crash | on a phone: a saved character loads after a reload, half-size room textures, errors shown on screen |
| wmapm | the world map on a phone: clear of other panels, one row of tools, no legend by default; tap a grave to walk to it or forget it |
| viewrot | the towns and overworld turn like dungeons (Z/X, minimap rim buttons); keys and minimap turn with the view; rooms keep the usual view |
| los | ranged attacks need a clear line of fire: no squeezing past a wall corner, and the same answer from either end |
| export | exporting a save: the claude.ai save prompt when the page runs there, a plain download elsewhere |
| daylight | town light follows the clock: the sun crosses the sky, the moon lights the night, no jumps between dawn, day, dusk and night, lamps fade up, softer desert sun |
| nodetip | a resource node tooltip updates its "left" count live as you gather |
| campfire | on your campfire with resources in reach, E lists every option (cooking first) and cooking works |
| monshadow | creatures have no round blob and cast real torch shadows; the fps meter sits centred under the clock bar |
| models | renamed creatures (the highwayman, a mythic beast) keep their 3D model; a mythic beast stands at its lair on the map |
| rush | a melee monster rushes you from well off and finds its way round walls, and a dashing one stops beside you |
| dwalk | walking a dungeon: even diagonal strides, the camera leads ahead, pillars dissolve in the cutaway, and on a phone you stand mid-view |
| anim | strides follow the ground covered at any speed, ease in and out, creatures look where they walk, and a monster swings on a miss too, swings follow through, the legs keep the old steady pace, and hits cause no reaction |
| beasts | the world's giant and the mythic beasts are 3D creatures on the map that walk tile to tile; mythic beasts roam round their lairs and keep their spot in the save; landmark edge markers bunched together don't freeze the game |
| robe | a robe top is a tunic with no skirt of its own, a robe bottom is a long skirt (not trousers), its icon is a skirt, and the skirt moves with the legs so they don't poke through |
| townlights | at night every town lamp can light up - gate and watchtower torches and street lamps - as the town's few real lights go to the lamps nearest you |
| xpdrop | the xp numbers from any skill rise over your head on the overworld, in town and in a dungeon |
| essvein | mines have seams of rune essence: mined at Mining 1 for rune essence and xp, shown as rock split on pale crystal |
| qroll | the quest window rolls up to its title bar and back down when tapped, stays put when dragged, and stays rolled after a reload |
| lairtop | a dragon's lair sits on its mountain's summit, with the pass to it climbing as a path from the foot of the range |
| peddlertools | the gathering tools are sold by the Peddler, not the blacksmith; a staff's orbs hide while you hold a tool |
| mythmap | a mythic beast is found when you come near it: a map icon (world map and minimap), a tooltip on the map and its 3D figure, and on touch a first tap shows the tooltip |
| rich | rich spots (gold vein, ancient oak, legendary fishing spot) never turn up on a road, a site or a point of interest |
| altar | a runecrafting altar asks before binding your essence (Bind / Cancel), and the xp it shows is the xp you get |
| encmodel | a wandering group shows as its strongest member's 3D figure with the crossed swords over its head, and walking into it you fight that group |
| necro3d | raised minions are 3D figures (the sculpted skeleton, or their own model) ringed in green; the Raise box drags without raising; the skill guide lists each minion's level |
| interior | building interiors: a real doorway, the floor stops at the walls, cabinets clear of windows, wall furniture against walls, stairs up to a door, no overlapping rugs |
| seats | seats and beds: two-tile beds that sleep you till dawn, person-sized chairs and stools, the player and tavern regulars sit on them, a lid-free stairwell, the trapdoor in the shop corner |
| cavetip | hovering (or tapping, on a phone) an ore vein in a mine shows its tooltip: level, xp, how much is left |
| portalwall | in every kind of site the portal and the stairs back onto a wall and never block a passage |
| newworld | the load screen takes a character to a new world: a new save keeps the character, the old save stays untouched |
| touch | on an emulated phone: real taps, a long press, a pinch and a drag drive the game, and the touch UI keeps up |
| bal | the RS-100 balance: monsters bite harder, the lair boss has fixed strength, the world-boss giant is a real fight |
| gen | RS-102 world generation: mountain ranges, an open start, nothing out of reach, old saves untouched |
| grave | the gravestone card in the tracker: dismissed (the grave stays), F6 brings it back, a new death shows it again |
| clock | RS-104: day and night on a real-time clock, 20 minutes of day and 10 of night; steps don't move the sun |
| tasks | the town's task board: a task is taken, worked and handed in for its reward |
| soak | a long fight at combat level 70: nothing leaks or stalls over many turns |
| pace | RS-119: a fight you can see - one attack per beat however fast you click; a bow or spell stops walking in range |
| fpdres | RS-107: the dungeon view's resolution steps between a few fixed sizes and doesn't see-saw |
| map | the world map: its geography, drawn in good time, and what it marks |
| wev | the open land's events: set up, ticking, and played through (random world - rerun once if it fails) |
| wg | the world generator: the land as made, checked over (random world - rerun once if it fails) |
| sail | an archipelago: islands to find, a boat to sail between them |
| big | the house and Construction, and the other large systems played through end to end |
| town | a town played through: its buildings, people and services (random world - rerun once if it fails) |
| folk | RS-117: townsfolk step out of your way and walk in real time whether or not you move |
| eco | the economy: shop stock, prices and selling, with the 3D off |
| gfx | the graphics settings: each level draws, and switching between them holds up |
| quest | quests: given, tracked, worked and finished |
| audio | the music and sound: the title track, then the right music and sounds as you play |
| lootstyle | RS-169: drops lean to the way you fight - a mage finds staves and robes, an archer bows and hide |
| foodbar | cooked dishes show in the bag; every food in the side panel has its own picture and name; U shows what it eats next |
| noscrolls | the old spell scrolls are gone: never stocked or dropped, and old saves cash them in for gold |
| utilspell | utility spells are apart from combat spells, with their own pick and an auto-utility toggle that opens fights with them |
| crafthave | every crafting screen colours ingredients (green have, red short) and shows how many you can make |

## Probes (not in `ALL`)

`persist.js` runs a probe in two separate browser launches that share one kept profile, to see what the browser keeps on disk between days (`node tools/tests/persist.js zdgload <profileDir>`).

`t_z*.js` files are hand-run probes for screenshots and measurements. They are not part of the suite and don't assert. Run them by name, e.g. `node tools/tests/run.js --headed zow`. Shots go to `tools/tests/shots/`.

| probe | what it does |
|---|---|
| zdg | a site of a named kind on a fixed seed (`ZDG='[["name","kind",depth,dist],...]'`); `ZDG_GPU=1` prints GPU ms |
| zdgroom | the dungeon camera over a room of a named purpose |
| zow | the open land at named kinds of place, hours and weather (`ZOW='[["name","kind",clockFrac,"weather",dist],...]'`); `ZOW_GPU=1` prints GPU ms |
| zfall | the waterfalls on the fixed seed, the camera on each from the turn that faces it, the player hidden (`ZFALL='[[x,y,rot],...]'`, `ZDIST`, `ZNOROCK=1` hides the rock) |
| zsiege | a siege at the spawn town (or, with `ZCITY=1`, a stone-walled city): the field before its gate, then its streets and square; `ZRAID=1` starts a raid |
| zdgwalk | walks every room of a dungeon floor with a save (`ZSAVE`, `ZDEPTH`) at the real frame rate: frame-time spread, the slow frames, the shaders the warm-up links and how long each took, the scene's lights, and a CPU profile of the slow frames |
| zherb | picks the last of a cave herb patch on a dungeon floor (with `ZSAVE`, a real save): every frame, gather tick and save timed around it |
| zdgload | how long a dungeon floor takes to come up from a fresh page (with `ZSAVE`): load to the end of the shader warm-up, the longest frames, the programs built; `ZNOPRE=1` turns off the parallel link to compare |
| zlink | how long one standard material takes to link against a set of lights (point lights, how many shadowed, the shadow filter) |
| zdgcache | t_zdgload twice in one browser, the page reloaded between: what the browser's own shader cache saves a second visit |
| zenterroom | stepping into a building the real way (standing near its door first, then in): the frames over 16ms with what ran in them, the sculpt's inner steps timed, the benches by kind, and the driver link stalls by program - with whether the program was prelinked and whether its link was already complete (a stall after a complete link is the driver finalising a program on first use, once a session) |
| zfloors | going down floor by floor from a fresh character: each floor's wall time, longest main-thread task and fresh programs, with the CPU profile's long runs and their top functions (`ZFLOORS` floors below the first). Found RS-656's per-floor freeze |
| ztavern2 | the tavern's lights round the hooded figure's corner: every main lamp with its distance from the corner, the candles, the layout near it (for t_rs382) |
| zland | the open land from a fresh page with a save (`ZSAVE`): load to the end of its warm-up, the longest frames |
| zpre | whether gfxPrelink returns at once: its call timed against the wait for the driver, on fresh heavy materials |
| zviews | the open land and a town drawn through the players' warm-up path (sliced, parallel link): screenshots |
| zparity | the same views on the fixed seed (land at three spots, the spawn town, a dungeon) as shots/zpar_<view>_<ZTAG>.png, to compare two builds |
| zperf | frame cost while walking the land, a town and a dungeon with a save (`ZSAVE`, `ZVIEWS`, `ZSECS`): frame spread, CPU and GPU ms, a CPU profile's top functions; `THREE_JS=` the unminified build for readable names |
| zbear | a creature (`ZMON`) killed eight times: how far its body tips each time |
| zleak | t_walkleak, listing each geometry left behind with where it was made |
| zscene | what the land's scene holds (`ZSAVE`): objects, meshes, matrix updates, culling, by group |
| zcost | the land's frame (`ZSAVE`): draw calls and triangles, and the CPU cost of each big group (hidden in turn) |
| zmat | the land's matrix walk (`ZSAVE`): per frame, and each top-level group's share |
| zhero | your figure close up in a town, sculpted on a given grid (`ZPC`): a shot and its triangle count |
| zdraws | draw calls and triangles of a view's frame (`ZSAVE`, `ZVIEW`), with and without the shadow pass; shadow casters by size; figures' meshes and why their parts aren't merged |
| zsk3 | in a dungeon from a fresh start: when the skeleton's background sculpt finishes and a skeleton gets its model |
| ztris | the land's heaviest meshes by triangles (`ZSAVE`; `ZNOVC=1` without the plant culling) |
| zparts | the unmerged parts of a few creator figures: which rig key refers to each, whether posing moves it, what it is |
| zparts2 | the same for the spawn town's own people, with their skinned meshes' material makes |
| zleft | in the spawn town: every figure, its draws, and each part not in the atlas mesh with the reason |
| zmons | a few creatures stood round you on a dungeon floor, for a close look (`ZMONS='[...]'`) |
| zrd | a beast's ragdoll after the merge (`ZMON`): what the body measure sees, its lowest point after the fall, with `ZFREEZE=1` after its joints were left still |
| zlp | the look preview's figure build timed piece by piece: the atlas draws, the sculpt tries, the skinning, the instance, each render |
| zinst | what an instance of your figure costs, piece by piece: the template, the clone, the boxes, the material copies |
| ztri | the skinning merge profiled by what it calls, and the dye works' figure timed |
| zspider | one creature close up in its own renderer (`ZMON`, `ZTAG` names the shot) |
| zspid2 | what a creature's parts carry into the atlas mesh: tiles, uv ranges, the atlas pixels |
| zinout | into a building and back out (`ZREAL=1` with the sliced warm-up on): shots inside, just out and later, and the frame times |
| ztex | every textured material in town before a building visit and after: maps gone, empty or flat, and any disposed |
| zfence | a town's instanced meshes from four corners and the middle: whether the culling draws the ones in view |
| zset | the settings page on one tab (`ZTAB`, default picture) |
| zrepeat | the same thing three times over with the real warm-up on - into a shop and out, out of town and back, down a floor and up: worst frames, and what was made again (programs, textures, geometries, builds, templates, materials re-warmed) |
| zpark | why a town come back to from the land isn't put back from the parked scene: which part of its key differs |
| zpark2 | each scene build on re-entering a town: what called it, whether the map and the grid key changed, who reset the map reference, sieges staged |
| zpark3 | after a shop round trip: the town's materials the warm-up hasn't seen, whether the loading card showed, whose geometry got disposed |
| zfirst | the first arrival profiled: every v3/o3/m3d/gfx function's inclusive time and calls for the first town build and the first step onto the land (`ZLAND=1`) |
| zarrive | the first arrival at a town with the real warm-up on: the build's parts, the worst frames and what ran in them, the shaders compiled mid-frame, when the townsfolk appear (`ZWAIT=1` waits for the finish workers first) |
| zstaff | the mage's staff in the fist from three sides, and the tome shut, close up (`ZTAG`; `ZDX`/`ZDY` try a grip; `ZNOSKIN=1` measures the fist's hole in the hand's frame) |
| zuniq | every unique item: whether it takes a dye and whether it has a trim |
| zhearth | the tavern's hearth close up at night, from the front and the side (`ZTAG`) |
| zhold | a robed figure's shut tome in the left hand from three sides, and the waist cord from the front (`ZTAG`) |
| zcamp | the open land's frame with no camp, a campfire and a fire with a tent: frame times, draw calls, point lights and programs |
| ztavern | a tavern at night: frame and CPU times with the hearth fire, the cook rigs and the people each taken out, the heaviest meshes, a CPU profile |
| zsit | what changes a seated robe's fold from frame to frame, and who calls the normals |
| zcord | a robe's cord height, where its cloth starts and its top, on a woman and a man |
| zroad | the roads on the open land: far, close and by a town's gate |
| zdoor | walking into a building: the door's hinge, frames part way through |
| zcamp2 | the open land's frame by the game's own timers, camping in a robe and cape: no camp, fire, tent, each piece off, the cloth calls a frame |
| ztree | a tree's shadow at midday close in: as it is, leaves hidden, the sun's shadow off, in rain |
| zroadbad | road points that land on a mountain or the water, and where in their chain they sit |
| zsavewalk | a save (ZSAVE) walked where it stands: frame times, the 3D and GPU timers, draws, triangles, programs, slow frames, the heaviest meshes, a CPU profile |
| zfloorgrow | what piles up on a dungeon floor (fresh, after its monsters die, after leaving and coming back); ZSAVE for a save |
| zfloorplay | a minute of real fighting on one floor, every ten seconds the frame and what could pile up, then leaving and coming back |
| zfloorleak | ten trips between two floors: geometries and textures after each, what was drawn and never freed |
| zrobe | a fine robe close in on a woman and a man, front, three-quarter and side |
| zenter | into a dungeon, another, and a roadside fight: how long each takes to draw, the sculpting and warm-up frames, what holds it up |
| zuv | how the robe's pieces lay their weave: bodice, skirt and sleeve vertices, position against uv |
| zwaist | a woman's body under a robe: the bodice's, pelvis's and cloth's breadth and depth by height (ZW sets the waist slider) |
| zdeath | what a monster's death costs a frame, with a CPU profile over five deaths |
| zworld | the player's robed figure in the world: which scene draws it and with what materials |
| ztavout | into the tavern and out again by walking, in a robe or from a save (ZT, ZH, ZSAVE), with any error on the way |
| zminion | what raised minions cost a frame (ZK kind, ZN count): frame and GPU times, draw calls, triangles, and each figure's parts, with a shot |
| zsk3 | the sculpted skeleton's and a ghost's parts by triangles |
| zrise | a raised minion's rise frame by frame: its age, height and lean as drawn |
| zdelve | a cave, a grotto and a ruin delve with the real warm-up on: the entry frames, then a steady stretch |
| zroadms | what the land's road mask costs: tracing the roads, painting the mask |
| zwalkprof | RS-505's walk at a phone's pace with a CPU profile and the land swap timed |
| zsaves | every save in ZSAVES loaded and played a moment: any error, where it stands, what it kept |
| zstilts | a marsh town on stilts (ZH=hill for a hill town): the tavern's stair, and you on it walking in (ZMS ms after the step) |
| zworlds | a dozen worlds side by side (ZN, ZSEEDS): maps, difficulty bands and numbers - writes Downloads/Depthcrawl world maps.html and shots/zworlds.png |
| zvolcroad | where the road builder finds the volcano, against where the finished world has it |
| zstill | RS-565's world: river tiles the flow left still, with the ground round each |
| zroadms | heads with each hairstyle from four sides, and under helmets |
| zplate | plate armour on builds from slight to heavy |
| zunder | the creator's undressed figures by race and sex |
| zphone | a save (`ZSAVE=path`) on an emulated phone with the CPU slowed 4x: frame times and a CPU profile |
| zphone2 | a save (`ZSAVE=path`) on an emulated phone: draw calls, triangles, shadow casters, GPU ms |
| zkill | the frames after several kills: interval and frameLoop CPU per frame, plus a GPU trace of the longest events (`ZOFF=art/foe/hud/splat` switches a part off) |
| zkill2 | the 2D canvas draw kinds seen for the first time after a kill |
| zplanet | Planet worlds (`ZSEEDS=a,b`): generation time, terrain shares, temperature and moisture spread on land, each preview as shots/zplanet-<seed>.png |
| zplanet2 | what the tiles are at given points of a planet (`ZSEED`, `ZPTS=x:y,...`) |
| zglobe | a Planet world's globe from several turns and facing the seam (`ZSEEN=1` reveals the map): shots/zglobe-<n>.png and frame times |
| zglobe2 | RS-628's globe map at the zoom it opens on, zoomed in, nearest, the whole world and up north (`ZSEEN=1` reveals the map): shots/zglobe2-<name>.png and frame times |
| zcurve | a Planet's 3D land zoomed right out, with the curve (shots/zcurve-on.png) and without (zcurve-off.png) |
| zframe | RS-632's frame: the 3D land on the north face and sailing west over its edge, with the frame, the camera's turns and the player's place at each step |
| zmove | does walking work: real arrow keys and a click on the 3D ground, on a medium world and a Planet |
| zmove2 | where a step fails on a Planet: each stage of a move by hand |
| zmove3 | a click on the 3D ground walks you there, on a Planet, on three faces |
| zfirstdg | a fresh character's first dungeon straight from the world preview (no land or town first): every frame over 25ms from the step in, with the m3d/fpd/gfx calls in it and M3D_COARSE at each m3dInstance |
| zroomcompile | what a room's prelink costs (`ZSAVE`, `ZROOM`): the programs its entry makes, each with its material and object, the lights in the town and the room, and r.compile's time on the room's scene once its programs exist |
| zroomlights | the point lights of each room against the town's ceiling (`ZSAVE`): a room with more than the ceiling keyed every program afresh before RS-660 |
| zpole | a cube Planet's globe looking at one face (`ZFACE`, its thickest woods or `ZAT=x,y`) at a few zooms (`ZZOOM`), with each face chart's draw time and its glyph layer's share; `ZCLIP=1` saves the middle at full size: shots/zpole-&lt;face&gt;-&lt;zoom&gt;.png |
| zseam | a cube Planet's globe looking straight at its face edges (`ZSEAM=tl,fr,bl,tb,dr,c`, `ZZOOM=0,2.2,5`; `ZCHART=1` saves the chart laid over it, `ZCLIP=1` the middle at full size): shots/zseam-<edge>-<zoom>.png and where the seam lies on the screen |
| zbiome | the land's colours in each view: stood in the middle of a desert, a tundra, a grassland and a forest (`ZTIER`, `ZKINDS=desert,tundra`), the 3D land with its minimap (shots/zbiome-<kind>.png), the globe's chart close in (zbiome-<kind>-map.png) and the globe right out (zbiome-globe.png) |
| zsession | does anything build up over a session: `ZROUNDS` rounds into the same dungeon (three floors) and out - the scenes' objects, the renderers' geometries, textures and programs, the templates kept, the heap and the frame times after each (`ZTIER`) |
| zleak2 | what's taken out of a 3D scene and never disposed of, by kind and by the code that took it out |
| zleak3 | the textures made and kept, by where in the game they were made (and copied) |
| zleak4 | geometries and textures a renderer uploaded that nothing uses any more (`ZTEX=1` textures only, `ZTIER`) |
| zlandmark | a Planet's landmarks in the 3D land, stood some way off each (`ZDIST`, `ZKIND`, `ZTIER`): where it is in the world and the frame, whether it shows, with a shot each |
| zstuck | loads a save (`ZSAVE`) and reports what blocks a click-walk: the flags, the figure's lag, a walk to each neighbour |
| zsiteiso | a walk-in site (`ZK` mine/graveyard/lair/pyramid/dungeon, `ZOPEN` seconds looked at, `ZD` the sheet camera's distance) in its place on the land at the four turns, and alone on a green from eight angles, shut and open |
| zlair | the dragon's lair (RS-674): the game beside one (`zlair-land`), the lair alone from four sides asleep and awake (`zlair-iso`), twelve frames of its walk-in as the game draws it (`zlair-walk`), and how long a lair takes to build (`build` with the dragon's template made afresh, `again` from it); `ZPOSE=1` adds the dragon close up at eight moments of the walk-in (`zlair-pose`) |
| zpyr | the Folding Stair (RS-679, was the Sun-Slab Tomb of RS-675): the game beside a pyramid (`zpyr-land`), the pyramid alone from four sides shut and opened (`zpyr-iso`), twelve frames of its walk-in as the game draws it (`zpyr-walk`) and its build time; `ZPOSE=1` adds close views of the stair at eight moments (`zpyr-pose`) |
| ztemple | the Drowned Shrine (RS-677): the game beside a sunken temple (`ztemple-land`), the shrine alone from four sides shut and opened (`ztemple-iso`), twelve frames of its walk-in as the game draws it (`ztemple-walk`) and its build time; `ZPOSE=1` adds close views of the stair (RS-681) at eight moments (`ztemple-pose`) |
| zseamwalk | walks eight steps over many of a Planet's face seams by the key path and click-walks on, reporting any step or click that fails (`ZN`) |
| zseam2 | click-walks over a Planet's seams on the water: sailing in summer, the winter ice, a boat in winter (`ZSAVE`, `ZN`); reports crossings that stop short or freeze |
| zcorner | a Planet's cube corners (the last narrow seas): a route and a sail over each (`ZSAVE`); reports a freeze with the state then |
| zlut | a Planet's frame lookups on every face: unmapped tiles, clashes, round trips |
| zhudscan | every tile of a world as the place you stand: does the top bar, the area, the place or the province throw (`ZSAVE`) |
