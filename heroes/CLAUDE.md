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
- A town with no garrison and no hero is still held by its townsfolk guard (two weeks of its tier 1, one of tier 2,
  twice that behind walls), so an empty town cannot be walked into for free. Until the siege wall line exists, this
  is what walls do.
- Victory: take every enemy town and defeat every enemy hero. A player with no town is out after 7 days.
- Save and load in localStorage.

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
- Balance: `node test/sim.js` fights every faction against every other at equal gold value; `D.COST_TUNE` and
  `D.HP_TUNE` in data.js hold the tuned multipliers (re-tune with `--tune` after changing units).
- Rendered in 3D with DC3D creatures: one figure per stack, its count on a plate, the real animations (walk
  between hexes, attack with `hitTime`, hurt, death that stays lying, cast for spells), projectiles for ranged
  units (`DC3D.projectile`), a scenery backdrop by terrain (trees, boulders, props).

## Look

The art direction follows Depthcrawl: realistic, modern dark fantasy, not cartoon. Use the game's own pieces
(DC3D creatures, heroes, scenery, lights, the renderer's settings). The UI is dark with gold accents. It must work
on a phone by tap as well as with a mouse.
