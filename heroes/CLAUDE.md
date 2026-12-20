# Depthcrawl Heroes

A turn-based fantasy strategy game in the style of the classic hero-and-army genre (adventure map, towns, armies,
tactical hex battles), built from Depthcrawl's assets. The game is original: its own factions, names, rules and
look. Don't copy names, units, art or text from any existing game.

## Files

- `m3d.js`, `vendor/three.min.js` (three.js 0.159.0), `models/`: copied unchanged from `~/c0nan666-idle/idle/`
  (made by `tools/build-idle-3d.py` from depthcrawl.html rs-983). **Never edit them.** The API (`DC3D`) is
  documented in the comment block at the top of `m3d.js`: creatures, heroes, animations, portraits, scenery,
  lights, renderer.
- `index.html`: the page. Classic `<script>` tags in this order: `vendor/three.min.js`, `m3d.js`, `src/data.js`,
  `src/rules.js`, `src/battle.js`, `src/ai.js`, `src/mapgen.js`, then the UI and rendering files.
- `src/`: the game. Rule files (`data`, `rules`, `battle`, `ai`, `mapgen`) use no DOM and no THREE, and each one
  exports to `window.DH` in the browser and to `module.exports` under Node, so they can be tested headless.
- `test/`: Node tests for the rules (`node test/run.js`, `node test/sim.js` for the balance matrix) and a Playwright
  smoke test (`node test/browser.js`). `src/README.md` documents the rules API for the UI.
  Playwright and its browsers are already installed in `~/c0nan666/tools/tests/node_modules`: require it from
  there (`require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright')`) instead of installing it again.
- Serve over http for the browser (`npx http-server -p 8765 -c-1` or `python -m http.server 8765`). DC3D also loads
  from file:// by script injection.

## First version: skirmish

- One generated adventure map (about 36x36 tiles, a seed), with the human player against 1 to 3 AI rivals, each
  starting with a town and a hero.
- Resources: gold, wood, ore and crystal. Mines on the map pay daily once a hero flags them. Piles of resources
  and chests (gold or xp) can be picked up.
- Days and weeks: each hero has movement points per day (terrain costs differ: road < grass < forest/sand/snow <
  swamp). Each town makes income daily. Creatures grow weekly in built dwellings.
- Towns: a build list of 1 building a day. Dwellings for tiers 1 to 7 (each needs the one below it, and costs
  more), a market (trade resources at fixed bad rates), a mage guild (spells), walls (the defender gets a wall line
  in siege battles; this can come later), and a tavern (hire a second hero).
- Heroes: Attack, Defense, Power and Knowledge, which level up from xp with a choice of two stat boosts. An army of
  up to 7 creature stacks. Mana, and a spell book with a few spells (damage, heal, haste, slow, shield, summon).
- Neutral monster stacks guard mines and treasures. Walking into one starts a battle.
- Every town is also held by its townsfolk guard (two weeks of its tier 1, one of tier 2, twice that behind walls),
  so an empty town cannot be walked into for free. The guard fights beside the garrison and a visiting hero, in the
  army places they leave free (second pass: before, a single creature in the garrison sent the guard home). Until
  the siege wall line exists, this is what walls do.
- Victory: take every enemy town and defeat every enemy hero. A player with no town is out after 7 days, and one
  with no town and no hero at once. A player who still holds a town but has lost every hero is not stuck: at dawn a
  captain turns up in the town for free, with a hired hero's small army (second pass, to stop one lost battle from
  ending a game).
- Save and load in localStorage.

## Difficulty and the rivals' pace (second pass)

The first version's rivals rushed: games between them ended in weeks 2 to 7 and a human who stayed at home was
overrun on day 2 to 5. Now a game has a `difficulty` (`easy`, `normal`, `hard`; `st.difficulty`, saved; a save
without it loads as Normal; chosen on the New Skirmish screen and shown in the game menu). The table is
`D.DIFFICULTY` in data.js and `R.diff(st)` reads it. Everything in it is about the computer players:

| | Easy | Normal | Hard |
|---|---|---|---|
| Rivals' starting purse (in a game with a human) | x0.6 | x1 | x1.3 |
| Rivals' daily gold (in a game with a human) | x0.75 | x1 | x1.2 |
| No attack on another player's town through day (`townPeace`) | 42 | 21 | 14 |
| No attack on another player's hero in the field through day (`heroPeace`) | 28 | 10 | 5 |
| Strength it wants over a human's army before it attacks (`edge`) | x2 | x1.15 | x1 |
| Losses it accepts in an attack on a human (`loss`, x its usual limit) | x0.3 | x0.6 | x1.2 |
| Days between its attacks on the human (`raidGap`) | 14 | 4 | 0 |
| Heroes it keeps, gold it holds back, building rest days | 2, +25%, every 3rd day | 3, 0, none | 4, 0, none |
| Neutral guards within 10 tiles of the human's start (`guardEase`) | x0.6 | x1 | x1 |

- The peace holds between rivals too (a game with no human plays on Normal), so everyone builds, flags mines and
  fights neutrals first. The one exception: an enemy hero in the field that is stronger than a town's defence and
  within 8 tiles of it may be driven off by a hero half again as strong. After the peace the AI stays more careful
  about players for another four weeks (`CALM_DAYS` in ai.js).
- From day 15 (`MUSTER_DAY` in ai.js) only a rival's strongest hero takes the troops waiting in its towns; its
  other heroes scout, flag and fetch with what they have. One real army instead of three small ones made rival
  games last 6 to 12 weeks (16 of 16 seeds) where splitting the troops gave many 5-week games.
- The AI values a town by its buildings, the army that would fall with it and whether it is its owner's last, so it
  still goes after a well-defended town late in a game (the first version's fixed value stopped that once armies
  grew).
- Measure the pace with `node test/pace.js` (a "passive human" who only builds and recruits in the home town with
  the hero inside; the day the town first falls, by map size and difficulty) and `node test/pace.js 12 --aivai` (the
  length of 4-player games between rivals on M). Targets: Easy not before week 6 and mostly never in 12 weeks,
  Normal not before week 4 with a median around weeks 6 to 8, Hard not before week 3; rival-only games mostly 6 to
  14 weeks. Run it after touching the AI or the difficulty table.

## Factions (8)

Each faction has 7 tiers, weakest to strongest, built from the Depthcrawl creatures. Use DC3D roster entries and
names that resolve to a kit where possible (check with `DC3D.info(name).kit`). Each faction also has its own
terrain, its own town look, and one hero class from `DC3D.CLASSES` for its heroes.

| Faction | Terrain | Tiers 1 to 7 |
|---|---|---|
| Kingdom | grass | soldier, duelist, knight, hawk, warlord, king, stone golem |
| Undead | dead land | skeleton, zombie, ghoul, wight, mummy, vampyre, death knight |
| Inferno | lava | imp, mephit, cultist, succubus, vrock, demon, balor |
| Horde | rough land | goblin, hobgoblin, orc, gnoll, ogre, troll, hill giant |
| Wilds | forest | wolf, boar, dryad, panther, owlbear, treant, manticore |
| Sands | sand | jackal, scorpion, ushabti, sand golem, anubis, sandworm, apep |
| Deep | underground rock | kobold, duergar, lizardfolk, umber hulk, xorn, purple worm, dragon |
| Peaks | snow | yeti, ice golem, frost giant, wyvern, fire giant, hydra, wyrm |

The table lists the creature each tier is built from. Units have their own display names (Militia, Cinder
Mephit, Gnoll Archer ...) in `src/data.js`, and their `model` is the DC3D name that wears the kit: the bare names
soldier, stone golem, mephit, cultist, demon, boar, scorpion, anubis, duergar, dragon and wyrm do not resolve, so
the units use man-at-arms, animated statue, dust mephit, cult zealot, abyssal demon, giant boar, giant scorpion,
anubis warden, duergar warrior, black dragon and great wyrm (each wears that kit; a test checks all 56).

Unit stats grow by tier (HP, attack, defense, damage range, speed, weekly growth, cost, and from tier 5 a crystal,
ore or wood cost). Each unit has at most 2 abilities from a small shared set: ranged, flying (also leaping or
burrowing: it ignores blocking), no retaliation, double strike, regeneration, life drain (half the damage dealt),
breath (hits the hex behind too), plus the undead trait, which does not count toward the 2 (immune to morale, to life
drain and to Mend/Mire). Large (2 hexes) is not in yet. Every faction's tiers 4-5 hold a flier or a shooter, which
keeps the rock-paper-scissors between shooters and the rest in check. Factions should feel different (Undead are slow but drain life, Wilds are fast, Sands are
tough, Inferno hits hard but is fragile, and so on), and be roughly balanced: check this with a battle sim.

## Battles

- A hex grid about 15x11. The attacker's army is on the left and the defender's on the right. The hero stands
  beside the field and can cast one spell a round.
- Initiative by speed. A stack moves up to its speed in hexes (fliers ignore blocking) and attacks a neighbour,
  or shoots if it is ranged and not in contact. A defender strikes back once a round. Damage = count x roll x
  attack/defense factor (the genre's usual +5% per point of attack over defense, -2.5% per point of defense over
  attack, with caps), and the top creature of a stack takes the leftover.
- Wait and Defend actions. Auto-battle and Quick-combat (resolve without the 3D view) for AI vs AI and for the
  player if they choose.
- Luck (1 strike in 10 does double damage) and morale (+1 for a one-faction army, -1 for three factions or for the
  living beside undead; each point is a 10% chance a turn to act again, or to falter). They keep battles between
  equal armies from being decided in advance.
- Balance: `node test/sim.js 300` fights every faction against every other at equal gold value in three tier bands
  (1-3, 4-5, 6-7); the target is every pairing within 38-62% in each band and overall. `D.COST_TUNE` and
  `D.HP_TUNE` (faction x band) and `D.UNIT_TUNE` (per unit, cost and hp) in data.js hold the tuned multipliers:
  after changing a unit, an ability or the battle AI run `node test/sim.js 300 --tune 14`, paste the three tables
  it prints, and check with a second sample (`--seed 5`). A pairing's result moves about 3 points between samples
  of 300, so judge an outlier on `node test/sim.js 1200`. `--edge` prints how steep battles are.
- What the second pass found and changed, so nobody undoes it by accident:
  - Tuning cost and hp alone could not bring the pairings in: a faction with no answer to shooters had to be made
    so cheap that it stomped the other shooterless faction. So the causes were fixed in the units, then tuned.
    Undead tiers 1-3: the ghoul leaps (flying, speed +2) and reaches shooters; the zombie is slower in return.
    Peaks tiers 4-5: the fire giant was too slow to ever strike (speed +1) and the wyvern bites and stings
    (doubleStrike). Wilds tiers 4-5 won on speed alone: the owlbear is a step slower, like the Horde's ogre.
    Undead tiers 6-7 could not catch Wilds: the death knight is a step faster.
  - Waiting: the last stack to wait acts first at the end of the round (it was the first), so the faster army
    has the last word instead of being struck first for having waited.
  - The battle AI does not walk a stack into reach of an enemy that would strike it first during rounds 1 and 2
    (unless the enemy has shooters): before, the faster side lost to its own eagerness.
  - Battles are steep by the square law, not by luck: a 10% bigger army wins about 3 in 4 mirror matches, and
    changing luck, morale or the damage swing moved that by a point or two, so they were left alone.
  - Prices under 100 gold round to 1 instead of 5 (`round5`), so tier 1 and 2 can be tuned at all.
- Rendered in 3D with DC3D creatures: one figure per stack, its count on a plate, the real animations (walk
  between hexes, attack with `hitTime`, hurt, death that stays lying, cast for spells), projectiles for ranged
  units (`DC3D.projectile`), a scenery backdrop by terrain (trees, boulders, props).

## Look

The art direction follows Depthcrawl: realistic, modern dark fantasy, not cartoon. Use the game's own pieces
(DC3D creatures, heroes, scenery, lights, the renderer's settings). The UI is dark with gold accents. It must work
on a phone by tap as well as with a mouse.
