# Depthcrawl AFK

A new game built from Depthcrawl's assets, in `afk/`. Started 2026-12-20. The concept below was agreed with the
user on 2026-12-20 (single-player, 3D fights, core slice first, own class kits); the numbers are first tuning.

The game is original: its own names, rules, text and look. Ideas may come from the genre (idle / AFK RPGs, e.g.
the World of AFK notes the user brought up), but don't copy any existing game's names, content, art or text.

## Design

An idle RPG in the browser, single-player, no server. Pick one of eight heroes (a class, each of one fixed race), choose a task (fight in a zone,
gather, craft), close the tab, come back to the results. Fights play out in a 3D scene with the Depthcrawl
models; panels around it show the hero, gear, trades, zones and a log. World of AFK publishes no formulas (only perk
modifiers), so every formula here is our own. Keep the rules deterministic (seeded RNG), so a fight, an hour online
and an offline catch-up are the same maths and can be tested headless.

### Scope

The full game (rules and data, v2, 2026-12-20): 8 classes (each one hero of one race; no choice of race since 2026-12-22, so art only has to fit one body a class) in 2 factions, 13 trades, 18 zones to level
100, 12 material tiers, 10 gear slots, drop tables, rare beasts, collectibles, potions and elixirs, enchants, offline
for all of it, save v2 with a v1 migration; the page shows all of it (2026-12-20). v3 (2026-12-20, rules and
page): zone questlines, talents, tempering (slot ranks), the house, loadouts; save v3 with a v2 migration. v4 (2026-12-20,
rules and page): a simulated realm (rivals, feed, market, guild
orders, token exchange, war effort, leaderboards, realm-first titles), daily tasks, achievements, the record book, the
item guide; save v4 with a v3 migration. Save v5 (2026-12-22): the race follows from the class.

### Stats and formulas

Tuned 2026-12-20 by `afk/test/balance.js`; every number is in `CONST` / `GEAR` in `afk/src/data.js`.

- Level 1..100. XP to the next level `round(28 L^2.33 + 100 + 4 max(0, L-20)^3)` (fitted with `balance.js
  --xpfit` to the hour targets for a hero using all the v3 systems; v2 was `24 L^2.33 + 100 + 0.5 (L-20)^3`).
  Trades have their own gentler curve (v3.1) `round(24.5 L^2.33 + 100 + 1.25 max(0, L-20)^3)` (`tradeXpToNext`,
  CONST txA/txP/txB/txC/txL/txQ, fitted with `balance.js --tradefit`; trade levels kept on load, XP within the level
  clamped to the new need). XP from a foe of level F `8 + 5F`, x3 elite, x6 rare; scaled down by the level gap
  `clamp(1 - 0.1(L - F - 2), 0.2, 1.2)` when L > F + 2; x `xpBonus` (+0.05% per trade level above 1, summed over
  all 13 trades: the brief's 0.2% gave +30% at 100 and broke the curve).
- Hero base: HP `50 + 14L`, power `3.4 + 1.6L`, scaled by class; mana for casters `40 + 6L`, +4% of max a
  second in a fight, full after each rest. Out of a fight HP and mana come back 2% a second.
- Class damage multiplier (hidden knob on all the hero's damage, set so kits are even): Shieldwarden 1.41,
  Cutpurse 1.00, Pyromancer 1.045, Stalker 0.69 (its beast does the rest), Lanternbearer 1.29, Vowblade 1.36,
  Bloodreaver 1.09, Hexbinder 0.955. Two-handers hit x1.30.
- Swing: weapon roll + power x interval / 2.5; interval / (1 + haste). Daggers 1.7 s, wands 2.0, swords and maces
  2.4, bows and warhammers 2.6, staves 2.8, greataxes 3.2.
- Hit `clamp(0.90 + 0.02(level gap) + accuracy - evasion, 0.50, 0.98)`; crit 5% + gear + perks, x1.6; block 30%;
  armour reduction `A / (A + 40 + 12 x attacker level)`, max 75%.
- **Out of reach** (2026-12-26, a level 31 Shieldwarden wore down a level 96 foe on food and potions): from 10 levels above the hero (`outGap`) each level more gives the foe 8% more damage and divides the hero's by as much (`outmatched(L, F)`); the card says "Far beyond you".
- Foe of level F: HP `60 + 12F + 1.2F^2`, damage `[2 + 1.5F, 4 + 2.2F] x 0.65 x interval / 2.5`, armour `5F`,
  interval by size (2.0 to 3.0 s). Elites (zone top + 1) x3.6 HP, x2 damage, x3 XP and coins. Rares x2.2 HP, x1.15
  damage, x6 XP, x8 coins.
- A zone task picks a foe at the hero's level clamped to the zone (20% one below, 20% one above), the elite 5% of
  the time from the zone's top level, a rare beast 0.5% of the time once the hero is within 4 levels of it (not
  when the task fixes a foe or a level). Task options: `foe` (index), `foeLvl`, `elite: auto|never|only`.
- Fight: walk-in 2.5 s; food below 35% HP (5 s apart), potions below 45% (12 s apart, before food); loot 0.8 s,
  rest 3 s (25% HP back), then food below 60%. Defeat: 15 s recovery, streak resets.
- Offline: when the food runs out the hero fights on without it, as live (`sum.foodOut`, told in the summary); the task ends with 'food' only if nothing is won then. Up to 12 h, 4 h below hero level 10 (by the level at the start; CONST offlineEarly, offlineFull; the realm follows the whole absence); +2 h a Shrine level, up to 24 h. Fight: 10-minute samples on a copy, extrapolated over up to 20-minute stretches; a stretch
  also ends at a level-up (no XP granted at an old level's rate), at an elixir's end, and when food or potions
  would run out. Rare beasts and collectibles are rolled kill by kill with the save's RNG; gear drops too. Short
  stretches (< 10 min) are played out exactly; gathering and crafting always are. Live and offline agree within
  10% over 2 h for every class (tested; tests switch auto-equip off, gear luck otherwise swamps the 10%).

### Classes (one hero each: `D.CLASSES[cls].people` is the only source; faction by the race)

Race and faction are never chosen and the race is not shown on its own. Internally `people` stays (state, views, rivals, roster), always derived from
the class. What was the race's bonus is part of the kit (last in each line; the rule code reads `S.people` for some of it).

The Hearthward Compact:
- **Shieldwarden** (`warden`, Human; Fighter, sword + shield, plate): HP x1.20 x1.04, power +4%, takes 12% less; every 4th swing Shield Slam x1.8
  that staggers; blocks. Haggler: the market takes no fee from him.
- **Vowblade** (`vow`, Dwarf; Paladin, warhammer + shield, plate): Vow of Mercy heals 8% of damage dealt; Aegis: once a fight,
  below 40% health, a ward soaks 25% of health; every 5th swing Judgement x2.2; blocks, +5% block. Ore Sense: 8% second ore.
- **Pyromancer** (`pyro`, Gnome; Wizard, staff + censer, cloth): HP x0.90; 8-mana casts; Kindling +6%/cast (5); every 5th cast
  Cinderfall x2.4; Mana Veil. Clever Strikes: crits x1.8. Tinker: crafting 8% faster.
- **Cutpurse** (`purse`, Halfling; Rogue, dagger + dirk, leather): +15% crit; Twin Knives (off-hand on its own 1.7 s rhythm, 40%);
  first strike crits; every 3rd hit bleeds. Well Fed: food and potions heal 25% more. Hearth Cook: burns food half as often.

The Thornmarch Covenant:
- **Stalker** (`stalker`, Wood Elf; Ranger, bow + quiver, leather): +10% haste, +11% evasion; 2 free shots; every 4th Aimed Shot x2,
  never misses; a **companion beast** (30% of the hero's swing, own rhythm): wolf 2.0 s, hawk 1.5 s (+accuracy),
  panther 1.8 s (+crit), bear 2.8 s (staggers). `setPet(state, fam)`. Herb Lore: 8% second herb or fibre.
- **Bloodreaver** (`reaver`, Half-Orc; Barbarian, greataxe two-handed, leather): HP x1.15; Blood Rage up to +50% damage as health
  falls; every 3rd swing Sundering Blow x1.5 and -30% foe armour for the fight. Last Fury: below 30% HP +15% power. Hearty: rests back 40%.
  Butcher's Eye: 8% second hide.
- **Hexbinder** (`hex`, Tiefling; Warlock, wand + grimoire, cloth, caster): HP x0.90; 6-mana casts lay a Withering Hex (25% more
  over 5 s, ticks a second apart); Soul Siphon heals 30% of hex damage; a **Bound Spirit** strikes every 3 s for
  35%, never misses. Hellblood: +4% damage. Brewer: 10% second potion or elixir.
- **Lanternbearer** (`lantern`, Dragonborn; Cleric, mace + holy relic, plate, caster): HP x1.15, takes 8% less; every 3rd swing Smite x1.6,
  never misses; Mending Light: below half health a quarter of the mana heals 20% of health (8 s apart). Dragon Breath after the first strike of a
  fight (30% of a strike, never misses). Forgeheart: 8% chance smithing and jewelcrafting keep their materials.

### Trades

- Gathering (tool): **Mining** (pickaxe; 12% gem), **Woodcutting** (axe), **Herbalism** (sickle; herbs and fibre),
  **Fishing** (fishing rod, made by woodworking; id `harpoon` kept from v1), **Skinning** (knife). Crafting: **Smithing** (bars, swords, daggers,
  maces, warhammers, greataxes, dirks, censers, relics, plate, picks, axes, sickles, knives), **Woodworking**
  (planks, bows, staves, wands, shields, fishing rods), **Leatherworking** (leather, leather armour, quivers),
  **Tailoring** (cloth, cloth armour, grimoires), **Alchemy** (healing draughts, elixirs: need a zone good),
  **Cooking** (fish to food; herbed dishes heal x1.5), **Enchanting** (essences into a gear slot: `state.ench[slot]`,
  half a Fine affix of the tier, kept through gear changes), **Jewelcrafting** (rings, amulets).
- 12 tiers at levels 1, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90: ore Copper, Iron, Blacksteel, Moonsilver,
  Dragonglass, Stormsilver, Duskgold, Sunsteel, Voidiron, Starmetal, Aetherite, Worldheart (fish Minnow ... Heartfin;
  logs, herbs, fibre, hides, leathers, gems, essences each have their own names). 72 nodes, 672 recipes.
- Action 3 s (gather) or 4 s (craft), x0.9 per tool tier, +1% per trade level over the recipe's, +0.5% per hero
  level above 20. Trade XP: gather `0.2(8 + 5 x node lvl)`, craft `0.2(8 + 5 x recipe lvl)(1 + inputs)`.
- **Enchanting** (2026-12-24): its essences only come from fights, so an enchant pays `enchXp` 10 x the craft XP: about 50 essences an hour of fighting keep the trade near the hero's own level (rules test "enchanting
  keeps pace"). Before, level 100 took some 16000 hours of fighting. An essence is worth about a quarter of what it was (`v(1, 1.2)`), so fights pay no more coins; the Exchange's vial holds 20.
- **Hours to 100, all materials counted** (2026-12-24, no systems, best tools): the 5 gathering trades 188 each; smithing, woodworking, leatherworking, tailoring, alchemy 325; cooking 330 (`cookXp` 1.3; 425 before); jewelcrafting about 360
  with the smelting; enchanting about 600-800 of fighting, beside the 609 the hero needs to 100.
- **Jewelcrafting** (2026-12-24): gems 12% of the ore mined (was 5%), a ring or amulet pays `jewelXp` 2.5 x the craft XP; gems worth 0.6 of before.
- **Trade cap**: hero level + 15 below hero level 10, then + 30 (max 100). At the cap XP stops with a full bar.
- Food heals by tier (40 at 1 ... 360 at 20, rising after), potions 0.8x food; elixirs last 1 h (`hero.buffs`):
  Might +8% damage, Guard +15% armour, Swift +6% haste, +4% each tier above 1.

### Gear and loot

- 10 slots: weapon, offhand, head, chest, legs, hands, feet, ring1, ring2, neck. Three armour families: metal
  (plate), hide (leather), cloth; a class wears all, but its own family gets +10% armour. "Better" (auto-wear, Wear the best, the cards) is what
  the item does for this hero: `itemScore(it, S)` = 1000 ln(damage a second x toughness) with it worn, `compareItem` gives both shares (2026-12-24; it was the price). Rings fill ring1, then ring2, then replace the weaker.
- **Item level** 1..100 sets the numbers; the tier (the highest at or below the ilvl) sets the name and the level to
  wear. Up to ilvl 20 the core slice's values; after that weapon damage a second follows foe HP (23 at 20, 141 at
  50, 567 at 100) and armour the armour formula (380 a set at 20, 869 at 50, 1683 at 100). Drops take the foe's
  level; crafted gear takes the recipe's level. Rarities unchanged (Common to Mythic, +0/15/35/60/100%, 0-3 affixes).
- `foeDrops(zone, foe)` is the exact table (coins, goods, gear chance, rarity weights, slot shares, ilvl, essence,
  collectibles); `rollLoot` uses it. Normal foes 6% gear, elites 75% (Fine+), rares 100% (Superior+). Essences
  25% (elites 100%; 4% and 50% until 2026-12-24); salvage gives the family's material and essences by rarity.
- **Worth and salvage** (2026-12-24): `gearWorth(it)` = value of the item level x rarity x its units of material / 2.5 (`gearFair` = 3 x that, shown as Market value on every gear card and tooltip; gear offers 6 x); `salvageOf(it)` gives back less than went in (a piece of one bar: one raw ore,
  log, hide or fibre).
- **Collectibles** (`state.collection {key: {n, first}}`): each zone's trophy (elite 0.5%) and mount (any foe
  0.0002%, elite 0.002%, rare 2%), and each rare beast's trophy (25%).

### Zones (18, from DC3D rosters and extras; foe level = zone level)

| Levels | Open land | Delve |
| --- | --- | --- |
| 1-10 | Bramblewood (owlbear; Mother Ashpelt) | The Old Delvings (wight; The Grinning Coffer) |
| 10-20 | Sunken Fen (hydra; Greatjaw, The Rot King) | Barrow Downs (royal mummy; The Weeping Lady) |
| 20-35 | Saltmarrow Coast (pirate captain; Brinefang) | Rustgut Delve (duergar warlord; The Deepdigger) |
| 35-50 | Ashdune Waste (sandworm; The Riddling Sphinx) | Hollowcrown Keep (warlord; The Laughing Fool) |
| 50-60 | Rimefang Steppe (frost giant; The Burrowing Furnace) | The Drowned Chapel (cult high priest; The Thing Below) |
| 60-70 | Thornwild Deeps (elder treant; Flickerclaw) | The Sun-Drowned Necropolis (anubis warden; The Sleeping Colossus, The Coiled Dark) |
| 70-80 | Wyrmspine Heights (forest wyrm; The Black Sovereign) | The Undervault (stone giant; The Gullet) |
| 80-90 | Brinewrack Reach (dragon turtle; The Kraken of the Reach) | The Cinder Throne (greater demon; The Ashbound Giant) |
| 90-100 | The Frostcrown (the winter wraith; Whitemane) | The Abyssal Gate (the drowned god's herald; The Last Archlich) |

(elite; rare beasts.) 5-6 foes each, 2-3 goods each; the v1 zone ids are kept. The creature data is copied into
data.js (no m3d.js at runtime); a test checks every roster/extras name exists in DC3D.

### Balance (full `node afk/test/balance.js`, Fine gear of the hero's level, rings and amulet)

Since v3 the simulated hero uses all the systems (`--bare`: none; `--sys talents,temper,house,quests`: some): the
level's talent points plus one per delve questline passed, spent in the class's suggested order (`talentAuto`);
every slot tempered to the rank that opened 4 levels ago (`D.temperLvlFor`; from 44 on `floor((L - 24) / 4)`); every room at as many levels as `D.ROOM_REQ` allows;
floor(L / 5) collectibles for the Trophy Hall; all quest and questline XP counted at its level.

- Even foes: 100% won at every level, 0-10% HP lost; 12-15 s at 10-35, falling to 7-9 s at 90+ as the systems add
  up (bare: 12-15 s from level 10 up).
- Elites (zone top + 1): 100% won in 25-64 s (bare: 45-69 s), 0-1.7 food or potions a fight; Stalker slowest.
- What each system adds to kills an hour at 90-100 (quick run): talents +19% (the brief's +15-25%), tempering
  +19%, house +7%; together about +50% (bare 160-170 an hour, all 231-258).
- Classes, kills an hour by band (all systems, `--quick`, each class with its own race's bonuses): 13.5% apart at 1-10 (no talents yet), 5-6% at 10-60,
  8-10% after. Talent values were evened for that: Pyromancer's Kindling node adds per stack (a higher cap did nothing in short
  fights), Lanternbearer's Smite nodes x0.5, Shieldwarden's Slam Drill and Stalker's Pack Hunter lowered, damage
  nodes 2.5% (Shieldwarden, Stalker), 3% (most), 3.5% (Pyromancer, Bloodreaver, Hexbinder); Kennel pet 6% -> 4%.
- Hours online to level with all systems (target): 10 1.6 (1.5), 20 8.9 (12), 35 39.1 (40), 50 97.2 (90), 60 153
  (150), 100 609 (600). Bare (v2 play on the v3 curve): 10 1.8, 20 11.3, 35 48.9, 50 133, 60 229, 100 1135.
- Trade hours on the trades' own curve (`balance.js --trades`; best node, best tools; all systems = tool tempering,
  trade talents, house rooms at the hero level a trade level needs, targets 150 / 160): gathering 10 1.9, 20 7.5,
  35 23.1, 50 46.1, 60 64.2, 100 149.4; crafting (smelting, materials on hand) 10 0.9, 20 4.0, 35 14.4, 50 32.5, 60
  49.1, 100 159.6. With no systems: gathering 100 in 176 h, crafting 187 h (v2: 152 / 158; v3 on the hero curve
  had been 277 / 304).

### Zone questlines (v3)

- `D.QUESTS` (72): 4 per zone, in order, each with our title, 1-2 lines of story set in the zone, 1-3 objectives:
  slay N of a zone foe (`slay:i:n`) or of any zone foe (`slay:*:n`, Barrow Downs 1), the zone elite (every 4th
  quest; `elite:n`), gather N of the zone tier or a named one (ore, herb, skin, log, fish), make N (bars, food, healing draughts), hand over N
  (zone goods; consumed when the rest is done), reach a level (Ashdune 3: 45, Abyssal Gate 3: 97).
- A zone's first quest opens at its first level (both zones of a band at once); the next opens when one is done.
  Every open quest is tracked at once (`state.quests.active {id: [progress]}`); `focus` is only for the page.
  Progress only counts while a quest is open.
- **Sized by time** since 2026-12-24, from level 10 up: hunts of 120-160 foes at 10-20, 320-350 at 20-35, 300-400 above (never more), 3-15 elites, goods, and trade work of 3-25 minutes in the tiers evenly trained trades have by then
  (2 at 20-35, 3 at 35-50, 4 at 50-70, 5 at 70-90, 6 at 90-100); a craft objective comes with the gathering it needs. From 10 to 30 the test player is without a quest about 15% of the hours (95% before); above 35 most hours still are (bounties fill them).
- Quest level Lq: `QUEST_AT`, a share of the zone's range: first band 0, 1/3, 2/3, 1; open land 0, 0.3, 0.6, 0.9; delves 0, 0.2, 0.45, 0.8 (the two lines take turns). It is only told: a quest opens as soon as the one before is done.
  Saves keep progress by an objective's place in its list: add new ones at the end (`questUnlock` fills up shorter lists). The tracker's button and its one line on a phone stand for the objective the hero is at (`nextObj`). Rewards: coins `30 (2 + 1.5 Lq)`, XP `0.15 x
  xpToNext(Lq)` (4th quest x1.5), an item of ilvl Lq in the class's gear (first band Fine, Fine, Superior, Heroic, from 10 on Superior x3, Heroic; the slot
  rotates by zone), a Mason's Mark from quests 2 and 4.
- A finished line: 4 x the last quest's coins, `0.30 x xpToNext(zone max)` XP, 2 Mason's Marks, a title
  (`state.titles`, one per zone: Bramble Warden, Delver, Fenwalker, Barrow-Breaker, Tidebreaker, Seam-Keeper,
  Dunerunner, Crownbreaker, Rimewalker, Chapel-Cleanser, Thornwarden, Tombwalker, Ridgeclimber, Vault-Warden,
  Reefrunner, Ashbane, Frostcrowned, Gatecloser; `setTitle` picks the shown one), and +1 talent point for the 9
  delve lines.
- Offline: gathering, crafting and short fight stretches count event by event; long fight stretches credit kills by
  the sample's share of each foe (x the stretch), elites and all kills; quests hand in after each stretch.

### Bounties (2026-12-24)

- From hero level 20 (`D.BOUNTY`): always three, of three kinds, all counted at once, live and offline; paid and replaced on the spot, no expiry. Kinds: a marked foe, any foe of a zone, the zone's elite, a rare beast (1), zone goods
  (only those found from then on and still in the bag; what open quests ask for is left). In the hero's band or up to 3 levels over a zone's top; one can always be done by roaming; the next is found where the hero fights when it can be.
- Sizes by time (`D.bountyRate`, kills or elites an hour by level): short 1 h / 2 guild tokens, medium 2 h / 4, long 3.3 h / 6 (goods only; hunts stop at 400 kills); goods +1, a rare 3. No coins, no XP.
- Every 5th pays a chest: a Heroic piece of the hero's level (8% Mythic), from level 60 a Wyrdstone Shard.
- Swap: 5 minutes of `D.coinHour` x (1 + swaps that real day); an outgrown one is free. An untouched outgrown one is replaced by itself.
- Randomness hashed from the realm seed and a serial, never `state.rng`. About 1 token an hour in play (orders 1.5), 2-3.5 on bounties alone.
- Page: **Bounties** on the Quests page under "Open now": three cards (portrait, need / have, time in words, tokens, Fight / Roam, Track, Swap) and the chest counter; one line below level 20. The tracker shows one when no quest can be done, or the one
  tracked. The nav's "!" only for a chest.
- API: `bountyView(state)`, `bountySwap(state, id)` (why: unknown|coins|level), `setQuestFocus` also takes a bounty's id (one focus over quests and bounties). Events bountyOpen, bountyNew, bountyDone {id, kind, zone, text, tokens, chest, item, wyrd,
  done, secs}. The offline summary adds `bounties {done, tokens, chests, wyrd}`. State `bounty {list, serial, last, lvl, focus, swaps}` (absent below 20), `stats.bounties`. Achievements at 10, 50, 200 (title the Tireless Hunter).
- Test `bounty`; `node afk/test/early.js --only bounties` (12 s): 30 h of bounties alone at levels 25, 40, 60, 90.

### Talents (v3)

- Points: 1 at hero level 10 and every 5 levels after, 18 by level 95 (`levelTalentPoints`), plus 1 per delve
  questline (27 at most). Each class has 3 branches of 5 nodes (ranks 3, 3, 2, 2, 1: 33 ranks, so a full hero
  can't take everything); a node at depth d needs 2d points in its branch. A reset costs `20 (1 + L^1.5) x
  (1 + resets so far, max 4)` coins.
- Branches follow one pattern with each class's names and edges: offence (crit 1.5%/rank, damage 2.5-3.5%, a class
  edge, haste 2%, a capstone), defence (health 3%, armour 4%, a class edge, food/potion healing 10%, 4% less damage
  or a class capstone), crafts (the class's two trades 4% faster a rank, rests 10%, XP 2%, a capstone).
  Shieldwarden: Iron Tempo / Living Wall / Garrison Crafts (mining, smithing; Shield Slam every 3rd swing, Opening
  Bash). Cutpurse: Knife Work / Slippery / Street Trades (skinning, leatherworking; Twin Knives, Deep Cuts bleeds
  +50%, Ambush). Pyromancer: Wildfire / Ash Shield / Hearth Arts (herbalism, alchemy; Kindling +2% a stack a rank,
  Cinderfall every 4th cast, Thick Veil, Fire Economy -25% mana). Stalker: Deadeye / Wild Ways / Woodcraft
  (woodcutting, woodworking; Pack Hunter, Aimed Shot every 3rd, Third Arrow). Lanternbearer: Radiance / Sanctuary /
  Pilgrim's Ways (fishing, cooking; Smite +6%/+12%, Mending Grace, Deep Wick). Vowblade: Oathstrike / Mercy / Hall
  Crafts (mining, jewelcrafting; Judgement every 4th, Greater Mercy, Bright Aegis +40% ward). Bloodreaver: Carnage /
  Thick Skin / Wild Hunt (skinning, cooking; Deep Sunder, Red Mist rage +30%). Hexbinder: Malice / Pact / Occult
  Crafts (tailoring, enchanting; Lingering Hex, Spirit Fury +30% spirit, Deep Siphon, Thrift).
- `D.TALENT_FX` lists every effect key and its text; `talentFx(state)` sums them; heroStats, the fight, rests,
  XP and `actionTime` read them. `D.TALENTS[cls].build` is the suggested order (offence, defence, crafts).

### Tempering (v3, our slot upgrades)

- From hero level 12 (24 before 2026-12-24) each of the 10 gear slots has a rank 0-20 that belongs to the slot (kept when the item
  changes): +2% of the slot item's numbers (weapon damage, armour, mana, power, health) and +2 health a rank. Rank
  r needs hero level 12, 18, 25, 32, 38 for ranks 1-5 (`CONST.temperEarly`: level, tier of the goods 1, 2, 3, 5, 6, coins 1000 to 3700), from
  rank 6 on `24 + 4 (r - 1)`, and `D.temperCost(r)`: bars, planks, leather, cloth, essences (2 + r/2 each),
  gems and healing draughts (half that) of the rank level's tier, `10 r (2 + 1.5 L)` coins, and from rank 11
  Wyrdstone Shards (`ceil((r - 10) / 2)`, 30 for a slot from 11 to 20).
- **Wyrdstone Shard** (`wyrd`): drops in zones from level 60 (normal foes 1%, elites 10%, rare beasts 60%; in
  `foeDrops` goods, so the combat page lists it).
- The 5 gathering tools have their own rank 0-10: +3% speed a rank; ranks 1-3 need hero level 12, 24, 36 (`temperToolEarly`), rank r from 4 on `24 + 8 (r - 1)`,
  bars, planks and gems of that tier and coins (`D.temperToolCost`).

### Reforging and lessons (2026-12-24: uses for coins without end)

- `D.coinHour(L)` = 380 (2 + 1.5 L)(1 + 0.01 L): coins an hour of fights with all gear and zone goods sold (within a fifth of what was measured at 15-90); both prices hang on it.
- **Reforging**: one bonus of a worn or carried piece (Superior 1, Heroic 2, Mythic 3; Fine has none) is drawn anew as `makeItem` draws it (any kind its other bonuses do not have, the same range for its item level). The new one is an offer
  to take or leave, the coins are gone either way. Price: 0.125 h of `coinHour(item level)` x 0.75 / 1 / 1.3 by rarity x (1 + 0.5 a try before on this piece, at most 4). On the item: `rf` (tries), `offer {i, aff}`, absent = none. Worth, price and
  salvage do not change. A piece with an open offer is never junk, never in "all", never salvaged by a full bag (the bag holds one more), and asked about once more before Salvage or List; the offer lapses with the listing.
- **Lessons**: `D.MASTERS[trade]` teaches half an hour of the trade's own work at its level (`tradeXpHour`: best recipe or node, the level's best tool, the time for its goods counted) for 25 minutes of `coinHour(hero level)`; three a real day over
  all trades (`dayKey`), none at the trade cap. `state.lessons {day, n}`, absent = none. No 'tradeXp' event (that stands for work done), no quest, daily or stats progress.
- Page: **Reforge** in the item popover turns it into the reforging panel (`popAt.rf`, `reforgePop`, `flipPop`); a tile whose piece has an open offer shows "!". **Lessons** line on every trade page under the XP bar (`lessonLine`).
- API: `reforgeView(state, id) -> {item, slot, usable, tries, cost, can, why, top, aff, kinds, offer {i, old, now, d} | null}`, `reforge(state, id, i)` (why: no item|no bonuses|offer|coins|unknown), `reforgeAnswer(state, id, take)`, `reforgeCost(it)`,
  `lessonView(state, trade) -> {trade, master, xp, cost, left, day, resetsIn, can, why}`, `lesson(state, trade)` (why: unknown|cap|lessons|coins), `tradeXpHour(trade, lvl)`. Events: reforge, reforged, lesson. Test `coins`.

### The house (v3)

- From hero level 10; 13 rooms (`D.ROOMS`), 3-6 levels each. Room level k needs hero level 10, 25, 45, 65, 85, 95
  (k = 1..6) and `D.roomCost(id, k)`: planks and bars (4 + 4k), the room's own goods (half that) of that tier (level 1: tier 1),
  `20 k^2 (2 + 1.5 req)` coins, and Mason's Marks from level 3 (k - 2; 53 to finish the house, 72 from quests).
- Hearth (4: rests +10%, cooking +5% a level), Larder (4: food heals +8%), Armoury (5: armour +3%), Forge (4:
  smithing and jewelcrafting +5%), Workshop (4: woodworking and leatherworking +5%), Loom Room (4: tailoring +5%),
  Still Room (4: alchemy +5%), Herb Garden (4: +4% a second herb or fibre), Kennel (4: companion +4%; a hero who
  fights alone +1.5% damage), Library (5: hero XP +2%), Vault (5: +8 bag slots), Trophy Hall (3: +0.1% damage
  and health per collectible found, a level), Shrine (6: offline cap +2 h, up to 24 h).
- The rules honour them: `bagSize(state)` (40 + Vault) for drops and unequip, `offlineCap(state)` (12 h, 4 h below level 10, + Shrine)
  in `offline`.

### Loadouts (v3)

- Up to 5 named sets (`state.loadouts`): gear item ids per slot, the talent build and the companion. `applyLoadout`
  wears what is in the bag (ring slots swap; missing or unusable items are skipped and reported), sets the build
  (free; a build the hero can no longer afford is reported 'invalid' and left), sets the companion.
- Auto-switch per task type (`setAutoLoadout(state, fight|gather|craft, i)`): when a task of that type starts
  (live or offline) the set is put on. `state.curLoadout` is the worn set; a manual equip, unequip or talent change
  clears it; an automatic upgrade (auto-wear of a drop or quest reward) updates the worn set's slot.

### The realm (v4: a simulated world)

Single-player, so the user chose a simulated realm: 40 named NPC rivals stand in for other players. All numbers are
in `CONST` (realm block) and the tables next to them in data.js. Realm time `state.realm.t` runs with `step` and
`offline` (the realm follows the whole absence, not only the capped part, up to 14 days); the realm is processed
once a realm minute (`realmTick` 60 s). It never draws from `state.rng` (its randomness is hashed from the realm
seed), so fights and the balance table are unchanged; gear offers and crates swap in a hashed RNG for the call.
`state.realm.wall` / `tz` follow the real clock for daily tasks and "heroes active" (the page calls `syncClock`).

- **Rivals** (`D.RIVAL_*`): 40 from the seed, 5 of each class (drawn as 5 of each people, the class follows), their faction; names from our
  lists (given names by people + family names). Personalities: 14 casual (0.04-0.12 play hours per realm hour), 14
  steady (0.14-0.26), 9 fast (0.30-0.45), 3 "never logs off" (0.55-0.72), with skill 0.8-1.2, a head start of 0-16
  play hours and a weekly wave (+-30%). Level = the hero's hours-to-level table (`RIVAL_LVL_HOURS`, 60 at 153 h,
  100 at 609 h) at play hours x skill; 2-3 favoured trades (a gathering, a crafting, maybe one more) get 45/35/25%
  of the hours on `RIVAL_TRADE_HOURS` (x a trade skill 0.8-1.25), others 3% (6% for no-lifers), capped like the
  hero's; rare beasts 0.06 an hour past 4 h (x luck 0.6-1.5), collectibles 0.04 an hour, questlines as the level
  passes each zone. All closed-form (nothing about rivals is saved). After a week no-lifers are level 50-65,
  casuals below 25.
- **Feed** (`state.realm.feed`, last 80; `D.FEED` templates): General (rival levels at multiples of 5 and every one
  from 90, trade levels at 25/50/75/100, questlines, rare beasts, collectibles, realm firsts, small talk 8% of
  minutes), Trade (offers, requests and price talk at the market's real prices, 22% of minutes), Faction (war talk
  during a campaign, 12% of minutes; start and end notices), Your story (`state.log`). ~600 lines a realm day.
  "Heroes active": 320 x (0.25 + 0.75 x an hour curve peaking 20:00, lowest 05:00) x 1.1 at weekends +-8%, and
  the named rivals about. The player can't really post: `realmSay` logs "You say: ...".
- **Market**: every bag key but coins-like ones (`MARKET_EXCLUDE`: burnt, mark, gtoken, warbond). Mid price =
  merchant value x 1.5 x clamp(walk x demand x e^p, 0.5, 2): walk 1 +- 0.12 / 0.06 / 0.03 on 2-day / 8-hour /
  1-hour waves (stays within about 0.8-1.2); demand 0.92-1.3 by the share of rivals in the item's tier; p the
  player's own pressure (each sale / buy moves it 0.1 x n / depth, at most +-0.5, halving every 6 realm hours).
  **Only what the hero could get** (2026-12-26, the user: what we can't gather or make we can't buy): `marketNeed(S, key)` -> null or {trade | null, lvl, have}: the trade level that gathers or makes it (gems: Mining), for what only
  foes carry (essences, zone goods, shards) the hero level they are met at; buying at once and buy orders answer 'cannot make'; views carry `lock`. Selling, gear offers and the Exchange are free of it.
  Bid / ask +-6%. **Stock** (2026-12-24, the user: buying was unlimited): each item has a shelf (`mkStock`: raw 200, refined 80, food 60, other 30, elixirs 10, shards 2; `market.out`) that fills up again in a
  realm day; buying at once and buy orders both take from it, sales go back on it, buying at once gets dearer as it empties (up to x e^0.4; `marketQuote`). Depth 900 / value units a realm hour (5-400); fee 2% on what the player sells (standing lowers it
  to 1%). Instant sell / buy slip with size (x e^(-+0.05 n / depth)). Listings (48 h) sell at depth/60 x 0.5 a
  minute x 1.5 at the bid or below, x1 at the mid, 0 at 1.25 x mid; buy orders (coins held) fill the same way
  down to 0.85 x mid; 10 open at once; both fill offline. Gear: list an item (sells after 0.5-2 h at up to the fair
  price 3 x value, slower up to 1.5 x fair, never above); 6 gear offers of the hero's level (Fine+, one from the rare
  table) at 6 x value, new every 6 realm hours. **No merchant** (2026-12-25, the user): gear is salvaged or listed; a drop
  into a full bag is salvaged (`item.to` 'salvaged', `item.salvaged`); "merchant value" below is only the plain value.
- **Guild orders** (the Guild of Hands): a board of 4 (+1 at standing 3 and 6), refilled every 2 realm hours;
  each asks N of a bag kind (bars, planks, leather, cloth, food, dishes, draughts, ore, logs, herbs, fish, hides,
  gems, elixirs) of the tier the hero's own trade for it has reached, at most the hero's (2026-12-24; gems: Mining; a kind not even makeable at tier 1 is skipped)
  (35% one below, 20% "hard" one above x1.3 pay): Plain 10 / 8 h / 1.8 x value /
  2 tokens / 10 standing, Sizeable 20 / 16 h / 2.1 / 4 / 20, Grand 40 / 24 h / 2.5 / 7 / 35. Part deliveries count.
  Standing levels at 100, 250, 500, 900, 1500, 2500, 4000 (Known Face ... Honoured of the Guild): +5% coins, fee
  -0.5%, +1 order, +10% tokens, +1 exchange stock, +1 order, fee -0.5% and +5% coins.
- **Token exchange** (`D.EXCHANGE`, stock a realm week): elixirs of your tier 6 tokens (5 each), 5 draughts 4, 6
  gems 8, 20 essences 8, Wyrdstone Shard 30 tokens or 20 warbonds (2 each, level 50), Mason's Mark 35 (1),
  Packmaker's Strap +2 bag slots 60 (1/week, up to +20), Wayfarer's Hourglass +1 h away 80 (1/week, up to +4 h),
  Field Supply Crate 15 warbonds (3), titles Steady Hand 150 / the Provisioner 300 tokens / Banner-Sworn 120
  warbonds, companion looks Ash-Grey Coat 200 warbonds / Frost Plumage 250 tokens (once each).
- **War effort**: a campaign every 21 realm days, the first at day 2, 7 days long; 4 of 12 categories (bars, planks,
  leather, cloth, rations, draughts, hides, ore, gems, elixirs, herbs, timber). Each faction's goal per category =
  sum over its rivals of rate x 168 h x 60 units an hour x the unit value at their tier x 0.25; rivals bring goal x
  0.8-1.15 by the end (on a curve). Points = merchant value of what is sent. Progress = mean over categories of
  min(1.5, total / goal); the higher faction wins at the end (offline too). Warbonds: 2 per unit U (U = the value of
  10 bars of the hero's tier at the start); the personal track at 1, 3, 6, 10, 15, 22, 30, 40 U gives crates graded
  1,1,2,2,3,3,4,5 (Supply ... War Chest: coins, refined materials of the tier, chances of an elixir, a shard, gear);
  winners get 5 warbonds a tier reached, and at tier 8 the faction's mount (Lamplit Destrier / Thornback Strider,
  `state.realm.mounts`, not in the zone collection).
- **Leaderboards** (`D.BOARDS`): hero level, each of the 13 trades, rare beasts slain, collectibles, achievement
  points; the player among the 40 (top 10 and the player's rank).
- **Realm-first titles** (9, `D.REALM_FIRSTS`): Trailblazer of the Realm (level 60), Peerless (100), Earthwise (a
  gathering trade 100), Grand Artisan (a crafting trade 100), Hand of Every Trade (all 13 at 100), Keeper of Every
  Road (18 questlines), Bane of Legends (every rare beast), Curator of Wonders (40 collectibles), Flawless Steel
  (all slots tempered to 20). A rival's time is the earliest time any rival meets it (bisection, cached); for seeds
  tried: level 60 at 7-8 realm days, 100 at 31-34, a trade 100 at 17-25, all trades 137-160, the rest 32-70. Whoever
  is first holds it (the player is checked first each minute); then it is gone.
- **Daily tasks**: 3 a real day picked by the date and seed from 8 kinds (`lvl`: the hero level a kind is asked from) (slay 50 in your band's zones, 3 elites from level 8,
  gather 60, craft 30, a guild order, sell 20 on the market, earn 30 x (2 + 1.5 L) coins, a war turn-in while a
  campaign runs); each pays 20 x (2 + 1.5 L) coins and 2-3 guild tokens; all three: streak + 1 and that many tokens
  (up to 7); a missed day resets the streak. Progress made while away counts toward the day it is checked on.
- **Achievements** (166 in 11 categories, `D.ACHIEVEMENTS`, 4545 points, 31 with titles): combat 16, hero levels
  10, trades 65 (10/25/50/75/100 each; Master <Noun> titles), quests 7, collection 6, wealth 6, realm 19, house 5,
  talents 4, tempering 6, exploration 19 (a fight won in each zone, all 18). Checked from the state each realm
  minute (and after offline), so they are offline-safe; `state.ach {id: {t, wall}}`.
- **Record book** (`D.RECORDS`, `state.records`): biggest hit, fastest elite and rare kill, longest streak, most
  coins and kills in a realm hour (live play only), most coins held, biggest market sale, longest daily streak, most
  sent to one war effort; a timeline (300) of firsts (first kill, elite, rare, collectible, quest, line, order,
  sale, war won), every 10 levels, each trade's 25/50/75/100, realm firsts, titled achievements, with game and real
  time.
- **Item guide** (`itemGuide(key)`): for a bag key: drops (zone, foe, kind, chance), recipes, nodes (gems 12%),
  salvage, crates, the exchange, quest rewards; uses: recipes, tempering ranks, tool tempering, house room levels,
  guild orders, war categories, quest hand-ins, eat / drink. For a gear base (`sword` or `sword3`): recipes, the drop
  chance a kill (normal / elite / rare) with the tier's levels and zones, slot and classes.
- **Balance**: none of this feeds hero XP or fight numbers; `balance.js --quick` gives a byte-identical table
  (2026-12-20). Tokens buy convenience and small items (a few elixir hours a week, up to 4 shards a week, bag and
  away charms). The market pays 1.5 x merchant value.

### Screen

Layout chosen by the user 2026-12-20 from an idle MMO they play (its structure, our own words, art and colours).
Full window, no page scroll; dark warm panels, thin dark-gold lines, amber accent, serif small-caps headings,
rarity colours Common grey, Fine green, Superior blue, Heroic purple, Mythic orange-gold.

Every name, perk, zone, trade, slot and tier on screen comes from data.js; ui.js holds no content tables.

- **New game**: one step. Left the picked hero's big portrait (3D), the name and Begin, the kit (all perks); right the 8 heroes under their two factions
  (name and line; four each in `D.FACTIONS[f].classes` order) as rows that fill the height: portrait, class name, weapons, line. All of it on the screen at
  1600x900. Phone: portrait, then the rows (the picked one opens its perks), name and Begin always at the bottom.
- **Top bar**: title, hero name and "Level N Class · Faction", Health (and the Aegis ward) / Mana (casters;
  Kindling) / XP bars with the text inside, coins, guild tokens (click: Exchange) and warbonds, the offline cap badge,
  Save (save text, copy, download) and Menu.
- **XP an hour** (2026-12-24): the hero's bars (top, Hero page) while fighting and a trade's bar while it is worked end in "5,903 / h": measured from the running task's XP events of the last 10 minutes (ui.js `rate`,
  `perHour`), quest rewards left out; nothing when idle or capped. Test `xp-hour`.
- **Sound** (2026-12-23): a speaker button in the top bar (mute; on phone too) and in the Menu a Mute box and four sliders: Overall, Effects, Surroundings, Music. On at a moderate level by default.
- **Left nav** in groups: Gathering (Mining, Woodcutting, Herbalism, Fishing, Skinning), Crafting (Smithing,
  Woodworking, Leatherworking, Tailoring, Alchemy, Cooking, Enchanting, Jewelcrafting), Adventure (Combat, Quests,
  Talents, Hero), Realm (Realm, Market, Guild Orders, Exchange, War Effort, Daily Tasks, Achievements, Collection,
  Titles, Record Book, Item Guide, Leaderboards), Town (House): 30 pages. The group headers fold (click;
  a folded group keeps the open page's row and shows how many rows have a "!"). Each row: icon, name, level (red
  when at the trade cap; Quests done/72, Talents "N free", House levels/56 or "lvl 10"; realm rows: heroes active,
  market orders open, orders ready or on the board, tokens, war time left, daily done/3, achievement points, titles
  owned, your hero-level rank), a thin XP line, "!" when a level opened something, a band's zone opened, a first
  collectible came, a quest opened or finished, talent points are free, an order can be filled, a war effort is on
  and you sent nothing yet, or daily tasks are open.
- **Realm pages** (`realmui.js`): **Realm** (stat strip, the war banner, rivals online as chips, the 40 rivals in a
  table sortable by level / online / name). **Market** (fee, open orders; a searchable list by group with have, sell,
  buy and 24 h change; the chosen item: price, a 24 h line, the order book from `marketDepth`, recent trades with
  yours marked, Sell N / Buy N / Sell all with a live quote and fee, list for sale and a buy order with hints on where
  they fill; your orders with fill bars and Cancel; gear offers and listing gear from the bag (popover "Market")).
  **Guild Orders** (standing card with the next perk, order cards with have/need, part deliveries, ends in, "Where
  from?" to the guide; the standing table). **Exchange** (both currencies, cards with stock left and why-not, crates
  open in a modal). **War Effort** (both factions' bars, yours ringed, the 4 categories with both bars and what you
  sent, turn-in rows (Send 10 / Send all), your 8-tier track, the faction mount, past campaigns; between campaigns a
  countdown). **Daily Tasks** (3 cards with progress and rewards, streak, reset). **Achievements** (points, recently
  earned, 11 category tabs, rows with progress, points, title rewards, done date). **Titles** (owned chooser with
  where each came from; realm-first table with holder or "unclaimed"). **Record Book** (bests, the old Records
  stats, the timeline with dates). **Item Guide** (searchable list; detail with sources and uses linking to the zone
  on Combat, the trade page at the tier, quests, the market; "Guide" in every bag popover). **Leaderboards** (17
  board chips, top 10 and your row).
- **Hover tooltips** (2026-12-21): every item icon carries `data-tip` (set by ui.js's `ico` helpers: `k:<bag key>`,
  `i:<item id>` (the item kept by id in `tipItems`), `b:<base>:<tier>`, `t:<tool>:<tier>`, `c:<collectible>`); one card by the
  mouse (`#htip`) shows the popover's facts without buttons: gear stats, affixes, the worn compare; bag keys add the market
  (mid, sell now, buy now, 24 h) and where it comes from and what it is for (`itemGuide`); a gear base shows a Common one of
  its tier and its recipe; a tool its speed and maker; a collectible where it drops. Market rows, offers, orders and gear
  rows carry the tip on the whole row. A page redraw keeps the card when the same tip is under the mouse. Off on touch.
- **Top bar** also shows the chosen title under the hero name (hidden on phone); the offline badge reads
  `A.offlineCap` (the Shrine adds hours).
- **Quest tracker** (`#qTrack`, bottom-left of the scene; top-right and short on phone): the focused quest, else
  the open quest of the current fight zone, else the one nearest the hero's level; zone, title (click: Quests page
  at its band), objectives with have/need, a Go button for the next objective, x hides it until the next quest.
- **Toasts** stack at the bottom centre (4 at most); quest toasts are larger cards (Quest done with rewards, New
  quest, Questline complete with the title; several quests opening at once give one "N new quests" toast).
- **Centre**: the 3D scene as a banner (37% of the column) with the **task card** over its top-left (task name,
  "N done / slain", the action or foe-HP bar, Stop, queued chips with x); then the **First steps** guide card
  (k of N, title, line, reward, Show me, Hide); then the selected page (scrolls); then the **log dock** with tabs
  All, Combat, Loot, Trades, Your story (the saved `state.log` milestones).
  - Trade pages ("TRADE · LEVEL N"): description, the trade cap notice ("Mining can reach level 16 at your hero
    level; reach hero level 10 to raise it to 40", red "Capped." when there), XP bar (full and "Capped at level N"
    at the cap), tool line (tool and tier, speed, who makes better) or the craft speed line, the next unlock, 12
    tier pills (named by the trade's material, level under; the page opens at the best tier the trade can do), a
    count choice, then rows per node / recipe (icon, level, time, XP, "can make N", inputs with have-counts ->
    output, Start / Queue), crafts grouped (Materials, Tools, Weapons and off-hands, Armour, Jewellery, Food,
    Healing draughts, Elixirs); the hero's own class gear and armour family are marked. Enchanting: pick one of
    the 10 slots (its current enchant shown), then that slot's enchant of each tier. Mining notes the gem chance.
  - Combat page: the hero's fight numbers (health, weapon, power, speed, armour, damage/s, best food and potion
    with counts, critical, block, working elixirs with time left), 9 level-band pills, the band's two zones as tabs
    (kind tag from `Z.tag`, Open land / Delve), the zone header with Roam (elites now and then | no elites) and its
    line, then **foe cards** from `foeDrops` (DC3D portrait, name, level range and health, difficulty word, XP,
    coins, swing time, every drop with its exact chance down to 0.0002%: goods, essence, each gear rarity,
    collectibles), Fight / Queue fix the hunt to that foe (`foe` index; elite card `elite:'only'`, gold); a
    **rare beast** card per rare (purple-silver frame, title and kind, "Rare: appears now and then while you
    roam", its trophy) with "Roam to find it" (rares only come while roaming).
  - Hero: numbers, faction card with its four classes, the kit in one card, the Stalker's companion chooser (four
    beast cards with portraits, `setPet`) or the Hexbinder's Bound Spirit, working elixirs, slot enchants, tools.
  - Collection: counts (collected, trophies, mounts, rare beasts slain); per band, each zone's elite trophy, rare
    trophies and mount (found: name, count, when; not found: a dark silhouette and where it comes from with its
    chance); a list of every rare beast with its portrait (greyed until slain) and kill count.
  - Quests: counts (done, lines, titles, Mason's Marks), "Open now" chips, 9 band pills (dot: a quest open there,
    tick: all lines done), then the band's two zones as cards: the line name and its whole-line reward (title,
    coins, XP, marks, +1 talent point for delves), then the 4 quests in order: done ones collapsed (click shows),
    locked ones greyed with "Opens at level N" / "Opens when the quest before it is done", open ones with story,
    objectives (text, have/need bar, a button that sets the task: Fight foe index / Roam / elite only / the node's
    verb / the recipe's verb, disabled with the level or materials missing), reward line (coins, XP, rarity and
    slot with ilvl, Mason's Mark) and Track (`setQuestFocus`; a done focused quest passes the focus on).
  - Talents: free points big, spent / total, from levels and from delve lines, the next point's level; Auto
    (`talentAuto`), Reset with its cost (asks once); a chip row of every talent effect now; three branch columns
    with 5 node tiles each (name, rank pips, effect now / next or the description, Learn or the lock reason).
  - House: counts (rooms, levels, bag slots, time away), the house's total effects as chips, 13 room cards (name,
    pips, text, effect now and at the next level, hero level needed, cost with have-counts, Build / Raise or the
    reason).
  - Hero adds a title chooser (`setTitle`), a talents line, tool tempering ranks.
  - Trade pages: the tool line shows its tempering rank (+N) and a Temper line (next rank, cost with have-counts or
    the hero level it opens at); talent and house speed-ups for the trade.
  - Market is one page (no merchant, no quick sell since 2026-12-25): goods, your orders, gear offers and all the bag's gear to list. A material's bag card has Market, no Sell; burnt food is worth nothing anywhere. Records (state.stats with quests, every trade's level).
- **Right column**: icon tabs Bag (help line with total value, rarity legend, gear tiles (rings: Wear left / right),
  materials in groups with group chips: Food and drink, Ore and bars, Wood, Herbs and cloth, Fish, Hides and
  leather, Gems and essences, Goods, Junk; a click opens a popover with stats and the worn compare and Equip / Sell
  / Salvage, or for food, potions and elixirs Eat / Drink (`useItem`), plus the trade page that uses it), Equipment
  (the 10 slots in a body layout: ring, head, neck / weapon, chest, off-hand / hands, legs, ring / feet; slot
  enchants in violet and tempering ranks (+N, blue) on the tiles; the 5 tools (click: their temper panel); a
  Tempering section: chips for the 10 slots, a card for the chosen slot or tool with rank pips, now, next rank,
  hero level needed, cost with have-counts (Wyrdstone Shards past rank 10), Temper; summed stats), Loadouts (save
  current with a name, per set: Apply, Save here, Rename, Delete (asks once), the pieces as icons (dashed when
  gone), pieces / missing / talent points / auto use; the last apply's report with missing pieces; three
  auto-switch selects for fighting, gathering, crafting), Abilities (the 8 class kits: how often each fires,
  live counters in a fight: next special, kindling, hex left, ward, Aegis used, sundered, rage, companion).
- **Salvage junk / Salvage all gear** (2026-12-24, 2026-12-25): in the Bag over the gear. Every piece in the bag but those of a saved loadout (`inSet`: never junk either); never materials, food or
  worn gear. The first click asks (count, coins, how many are better than what is worn); only the pieces there at that click go, a drop in between stays. Test `bulk-gear`.
- **The head slot's switch** (2026-12-22, the user): a small button under the head slot. A class whose set has a hood (the Stalker) shows "Hood up" / "Hood down", usable with the
  slot empty too, down until the hero chooses; a class with a helm shows "Hide headgear" / "Show headgear" while a head piece is worn; a class with neither has no button. Looks
  only: `state.settings.headgear` (true | false, absent = the default), one per hero, saved, exported and switched with the character; no rule reads it. `AFKBody.headgear(cls)` ->
  'hood' | 'helm' | null, `AFKBody.headOn(cls, v)`; new helms get the button by being in a set. Portraits take `{headgear}` too; the new-game screen shows the hood down.
- **The house in 3D** (2026-12-22): while the House page is open the banner shows the hero's own house, for as long as the page is open (no 15 s
  limit; the hero's work goes on unseen; "Viewing your house" with a button "Back to <task>" ends it until the page is opened again). It opens at the
  hearth. A room's card under the mouse for 0.22 s, a click on it, the arrows at the banner's top right or the left / right keys take the picture to that
  room (`ui.placeSpot('house', id)`, `ui.placeStep(+-1)`); the card in view is outlined (`.room.seen`). Build / Raise turns the camera there and the new
  pieces come in one after another with dust and a warm glint. Below hero level 10: boards across the front, dust sheets, "Opens at hero level 10".
- **The realm in 3D** (2026-12-22): the realm pages show a place in the banner, as the House page does: Market the market street, Guild Orders, Daily Tasks and
  Exchange the guild hall, War Effort the war camp, Realm, Leaderboards, Achievements, Titles, Collection, Record Book and Item Guide the great hall. Each follows the save (Files: `realm3d.js`).
- **Log** (v4): tabs All, General, Trade, Faction (the realm's channels, read from `realmFeed` so they are full after a
  reload; rival names bold), Combat, Loot, Trades, Your story; on phone a select. A "N heroes active" pill (click:
  the rivals online) and a say box (`realmSay`, the line shows in General). Market, order, war, daily, achievement
  and realm-first events have lines (and toasts: achievements batched, realm firsts yours and rivals', war start /
  tier / end, daily done, standing). The offline summary has a realm block (wars ended and begun, market sales and
  buys, orders, titles claimed by rivals, your firsts, achievements, daily tasks, rival milestones).
- **Log**: every v2 event has a line (drinks, elixirs and their end, Mending / Mercy heals, the ward, sunder, hex
  ticks, the companion's strikes, rare beast appears and falls, collectibles, enchants, bonus gathers); combat
  lines to Combat, loot and collectibles to Loot, trade lines to Trades, the saved milestones (rare finds too) to
  Your story. v3: "New quest", "Quest step done" (only when an objective finishes), "Quest done", "Questline
  complete", loadout changes (to Your story too).
- **Phone** (<= 820 px): compact top bar (name over level and class, no faction; no Save button: the Menu has the save box), the scene on top, a bottom tab bar Tasks (page chips for all 30 pages,
  scrolling, + page), Bag, Log.
  The camera sets the figures in what the cards along the top leave free, and floating lines rise below them (2026-12-24, scene3d `phone`, `info().headY`); the quest card is two lines (title, next goal with its button).
- Fights in the scene: hero on the left, the foe walks in from the right, the Stalker's beast or the Hexbinder's
  Bound Spirit (a pale glowing specter) between them a step back; strikes, hits, deaths and loot timed to the
  rules' events; a rare beast comes with a purple ring and banner. On return, an offline summary.

### First steps guide

`D.GUIDE`, 8 ordered goals with a coin reward each (10-75, 220 in all): win a fight, mine 10 copper ore, smelt 5
bars, wear a second piece, catch 10 minnow, grill 5, reach level 4, slay an elite or wear a Fine item.

## Branch and worktree

- This worktree is `C:\Users\c0nan\c0nan666-afk` on branch **`claude/depthcrawl-afk`** of
  github.com/jbodzioch666-wq/c0nan666. Work, commit and push only here. It was branched from
  `claude/depthcrawl-runescape` at a43407d, so `depthcrawl.html` and `tools/` are the main game's at that point.
- This file replaces the main game's CLAUDE.md on this branch. For the main game's rules read
  `git show origin/claude/depthcrawl-runescape:CLAUDE.md`. Leave the main game's files on this branch alone unless
  the user asks.
- Never work in `C:\Users\c0nan\c0nan666` (the main game's checkout). Reading it, or other branches with `git show`, is
  fine. Depthcrawl Idle was retired 2026-12-21 (AFK replaces it): its branch `claude/jolly-euler-pyeobq` is deleted.
- **Depthcrawl is on hold** (the user, 2026-12-22): work only on AFK. No changes to depthcrawl.html, its models or releases until the user says so. A flaw that can only be cured there goes in `afk/WEAK_SPOTS.md`,
  "Saved for later: Depthcrawl"; still no workaround for it in AFK's own code. The next rule holds again once Depthcrawl is taken up.
- **Fix shared bugs at the source** (the user, 2026-12-21): a bug that comes from the code AFK shares with Depthcrawl
  (DC3D / `m3d.js`, the models) is fixed in `depthcrawl.html` on `claude/depthcrawl-runescape` as a release (its own
  CLAUDE.md: test, version, changelog, itch zip, artifact; work in a separate worktree, never in `~/c0nan666`), then
  `m3d.js` / `models/` are regenerated here with `tools/afk-m3d/`. No workaround in AFK's own code for it.
- Leave `main`, `claude/depthcrawl-modern-graphics-qo0xgf` and pull request #1 alone. No force pushes.
- End commit messages with the attribution lines the session gives.

## Files

- `afk/m3d.js`, `afk/vendor/three.min.js` (three.js 0.159.0), `afk/models/`: made from depthcrawl.html (rs-991)
  by `tools/afk-m3d/build-idle-3d.py` (with its shim `idle-3d-shim.js`; moved here from the retired Idle branch; m3d.js from rs-991 since 2026-12-22, models/ unchanged from rs-983 but deathknight.js (rs-991); the kits are copied from the source worktree's `models/`, which a fresh checkout gives CRLF: turn them to LF there first or every kit shows as changed; the run empties `afk/models/` first: put the three Idle scenery files back with `git checkout -- afk/models/camp-menhir.js afk/models/camp-portal.js afk/models/scenery-minecart.js` and drop parts files it adds that were not there, MFL and ORC on 2026-12-21). **Never
  edit them**; to follow a newer depthcrawl.html run `python tools/afk-m3d/build-idle-3d.py <depthcrawl.html> --parts all
  --kits used` (output `afk/` by default; check the diff). The `DC3D` API (creatures, heroes,
  animations, portraits, scenery, lights, renderer) is documented in the comment block at the top of `m3d.js`.
  `models/` also holds the Idle game's image-to-3D scenery (minecart, camp portal, menhir).
- `afk/index.html`: the page. Classic `<script>` tags, no bundler, in the order index.html gives: `vendor/three.min.js`, `m3d.js`, `src/data.js`, `src/rules.js`, ... the places and the hero ...,
  `src/housekit3d.js`, `src/houseyard3d.js`, the 13 `src/house_<room>3d.js`, `src/house3d.js`, ... `src/ui.js`, `src/main.js`.
  Works from file://.
- `afk/src/icons.js` + `afk/icons/` (made separately): `window.AFK_ICONS = { get(key), gear(base, tier, cls), tool(tool,
  tier) }`. ui.js asks for: every data.js bag key (ore/bar/log/plank/herb/fibre/cloth/fish/skin/leather/gem/ess/
  food/dish/pot/might/guard/swift 1..12, burnt, the 38 goods), `<base><tier>` through gear() and `<tool><tier>`
  through tool() (tiers 1..12), the collectible ids (`<zone>_trophy`, `<zone>_mount`, `<zone>_rareN`), `nav_<page>`
  for the 21 pages (v3 added `nav_quests`, `nav_talents`, `nav_house`), `tab_bag|equipment|loadouts|abilities`
  (`tab_loadouts` new), the bag keys `mark` and `wyrd`, `people_<id>`, `pet_<fam>` (fallback when no portrait), coins;
  `ui.iconKeys()` lists what a session asked for. Optional: without an icon (or when an image fails) ui.js draws a
  tinted tile with the item's initials.
  - **Worn gear** (2026-12-23): `g_<class>_<slot><tier>.webp`, 660 pictures photographed from the 3D pieces the heroes wear, one for every tier. `gear(base, tier, cls)`: `cls` is the class looking (ui.js: the
    hero being played, on every page). Armour is that class's own when the family is its own, else the Shieldwarden's (metal), the Stalker's (hide), the Pyromancer's (cloth); a weapon or off-hand is its own class's, a
    shield the Vowblade's for a Vowblade, else the Shieldwarden's. Rings, amulets and the five tools have a painted picture for every tier (2026-12-24): `tools/afk-icons/paint.py` (prompts, picks, pack, sheets; README there).
  - `tools/afk-icons/`: `node tools/afk-icons/shoot.js [--class --slot --tier --dry --notes --sheet=DIR --big]` takes them again (all: about 2 minutes); do it when a look, its finish or its art changes, and look at the
    sheets. `page.js` the studio (dresses a hero as in the game, cuts the armour out of the body, own lights, the game's materials), `parts.js` where each body is cut: a new body needs its line there. Test `icons-gear`.
- `afk/src/`: the game. Keep rule/simulation files free of DOM and THREE, exporting to `window` in the browser and
  to `module.exports` under Node, so they can be tested headless.
  - `data.js`, `rules.js`: the rules (see Rules API), v3 and v4 (realm) systems included.
  - `scenery3d.js` (DCScenery3D) and `fx3d.js` (DCFx3D): copied from Depthcrawl Idle's `idle/` (same author), with
    AFK's additions marked "(Depthcrawl AFK)": a region may carry `tint` / `leaf` (multiplied into its materials,
    ground, bark, leaves and grass); the trades' places `afkSmithy`, `afkGrove`, `afkHerbs`, `afkHunt`,
    `afkWoodshop`, `afkTannery`, `afkLoom`, `afkJeweller` (DC3D.scenery furniture, props,
    trees, anvils, the forge; no blobs); and `afk_<zone>` places for the six zones that share a region (a base
    region's build in the zone's tint and air, the base's weather). Zone -> place (scene3d `ZONE_REGION`):
    Bramblewood beast, Old Delvings dungeon, Sunken Fen swamp, Barrow Downs undead, Rustgut construct, Ashdune
    `afk_ashdune` (a place of its own: dune3d.js), Hollowcrown Keep human, Rimefang tundra, Drowned Chapel sea, Abyssal Gate cultist; Saltmarrow Coast
    `afk_saltmarrow`, a place of its own (coast3d.js); Thornwild (dark beast), Necropolis (dark desert), Wyrmspine (a place of its own: ridge3d.js), Undervault (cold
    construct), Brinewrack (a place of its own: brine3d.js), Cinder Throne (red dungeon), Frostcrown (bright ice tundra) their
    afk_<zone>. Trade -> place (`WORK_REGION`): mining afkMine (mine3d.js), woodcutting afkGrove, herbalism
    afkHerbs, fishing swamp, skinning afkHunt + the tier's quarry lying dead (a DC3D beast), smithing afkSmithy,
    woodworking afkWoodshop, leatherworking afkTannery, tailoring afkLoom, alchemy afkStill, cooking afkKitchen,
    enchanting afkShrine, jewelcrafting afkJeweller. fx3d unchanged: fireball, rage, backstab, warcry, smite, heal,
    curse (hex, enchanting), shield (Aegis) are used.
  - `scene3d.js` (AFKScene): the 3D view, no rules. Hero (DC3D.hero: `CLASS_LOOK` warden Fighter, purse Rogue,
    pyro Wizard, stalker Ranger, lantern Cleric (a holy book for the shield), vow Paladin, reaver Barbarian, hex
    Warlock; `RACE` from the people; pieces in the worn item's armour family with DC3D's detail step climbing with our tier (`TIER_DETAIL`:
    metal 1..6, hide 2..6 (studs from T1), cloth 1..4) in our own muted colours (`METAL_COL`, `HIDE_COL`,
    `CLOTH_COL` by class: ember for Pyromancer, violet for Hexbinder); empty armour slots show tier-1 pieces of the
    class's own family where the base look has one, empty head / hands / off-hand show nothing; `heroLook`. Fixed
    2026-12-20: the old map put tier 1 on DC3D's bare step 0 (a plain brown box of a leather body) and cloth on
    'Splitbark' beige, and jumped about in DC3D's own bright colours) left at (0, 0, 0.25), foe (DC3D.creature, roster entry;
    elites boss:true and a gold ring, rares a purple ring and banner) at foeX by its size, walking in on 'approach';
    the companion (`setCompanion(view.pet)`: wolf from the beast roster, hawk, panther, cave bear from the extras,
    the Bound Spirit as the undead roster's specter made see-through) at (0.34, 0, -0.62) in fights, striking on
    swing {hand: pet|spirit}. The ores' colours for tools (`ORE`). Blows are timed to the events (swing/cast -> clip, the hit number at
    the clip's hitTime or the fireball's hitAt), DOM floating text, banners, DC3D.bursts. Camera from +z, 11 degrees
    down, slow side drift, distance fitted so both figures sit inside the view's safe area. Heals name themselves in green over the hero, one line with the amount (2026-12-21): the food or draught, Mending Light, Vow of Mercy and Soul Siphon (those two at most every 4 s), Rest (the rest event carries `amount`); floating lines stay inside the view. A foe that has arrived goes back to its idle loop (a kit still loading at the walk-in's end stayed on 'walk'); the serpents' neck roll after a strike was fixed at the source (Depthcrawl RS-984, m3d.js regenerated). `sync(view)` repairs the
    foe when events were missed (a slow frame). A `preview` context (main.js: a trade or the Combat page picked in the
    menu) shows that place with the hero idle (a trade in work clothes, a zone in their gear): no foe, corpses or work motion from the real task.
  - **Armour is for fights** (the user, 2026-12-26): in every 3D place and at a trade only looked at the hero wears plain work clothes, nothing in hand (scene3d `atHome()`); gear in the zones, on the plinths of the great hall and in portraits.
  - `hands3d.js` (AFKHands, used by body3d): the fingers of the realistic bodies, found in each body's own mesh when it is loaded (no
    vertex numbers, no numbers of one body: a remade mesh needs nothing done; read on 2026-12-21 also on the half-done meshes of art rounds 2 and 3). Six readings are
    tried (from the wrist landmark, 3 and 6 cm up the arm; five fingers, else one mitt) and the plainest kept. `build`: the hand's connected surface past the wrist
    landmark, every point's distance from the wrist along the skin, and the merge tree of that distance (each fingertip starts a piece,
    pieces join where two fingers meet: five long pieces are five fingers; the thumb the front one that joins lowest); the middle line,
    knuckle, two joints, tip and thickness of each; the hand's frame `a` (across the palm toward the thumb, the way a handle runs), `d`
    (toward the fingers), `n` (out of the palm) and the palm's surface. Then 15 bones a hand under the body's hand bone (named
    `afkBody:hand-1:index1` ...) and the hand bone's weight dealt out to them, blended round each joint and between grown-together fingers.
    A hand whose fingers are melted together is read as one ("mitt": four alike side by side, bent as one); one that cannot be read at all
    (no thumb: a clenched lump) stays as its mesh has it, the handle put through the middle of its fist (the landmark).
    `grip(M, sec, o)`: the fingers closed on a thing given by its cross-section at each finger: three joint angles a finger searched so that
    every piece lies on the outline and none in it, where the thing sits against the palm, then the thumb round the other side, over
    the thing or over the fingers. `relax`: the empty hand, a little curled, the A-pose's spread taken out. About 20 ms a grip, worked out once
    a body and piece (`H.M.memo`). `AFKHands.build` is plain JS: it runs in Node on a body file.
  - `twist3d.js` (AFKTwist, used by body3d; trial 2026-12-23, branch afk-twist): twist and half-way joints for every realistic body, made when a
    body file is loaded from its sixteen host bones and their weights (no art re-made; a new body in the same format gets them). Twelve bones
    a side, appended after the hosts and the fingers (`afkBody:sh-1~tw0` ...; `B.bones` stays hosts + fingers, `B.twist.bones` these, the skeleton
    has all): forearm `el~tw1..3` (a third, two thirds, all of the hand's roll about the forearm), upper arm `sh~tw0/1` and thigh `hip~tw0/1`
    (none and half of the joint's roll; made but **not used**: `AFKTwist.ROLL` { sh, hip } false - nothing showed at the shoulder and the upper arm's rings of skin lost up to a fifth of their area), and half-way bones `sh~mid`, `el~mid`,
    `hand~mid`, `hip~mid`, `knee~mid` (half the joint's swing). `weights`: a point shared by the two bones of a joint goes to the nearer one
    and the half-way bone (the same turn, the blended bones half as far apart: a bend keeps its width), only near the joint (`near`: the back
    blew up like a balloon when points a hand's width from the shoulder kept their distance from it); a segment's weight is dealt along the
    bone to its twist bones, for points of the trunk only close to the bone (`nearSeg`, `own`). Four influences a point, the strongest kept.
    The roll: swing and twist about the bone (the shoulder's measured from an arm held out sideways), shaped by `shape` - all of it up to a
    limit (72 degrees at a shoulder or hip, 115 on a forearm), none at 180, so nothing flips and no pose depends on the one before. The
    bones pose themselves in `updateMatrixWorld` / `updateWorldMatrix` from the joints' own rotations: no call each frame, right for the
    renderer, shadows, the ragdoll and whoever reads the skin (about 0.007 ms a figure a walk of its tree, 13 walks a frame).
    Switches: `AFKTwist.OFF[key] = true` or `{ arm, leg, mid, shmid, shtw, hipmid: true }` (before the body's file is first used), and
    `window.__afkNoTwist = true` (every body bound again with its file's own weights: body3d's `sig`). Both sets of weights stay in
    `geometry.userData.twist` / `B.twist.sets` { on, off, state }. `tools/afk-heroes/twistcheck.js` measures a body before and after in the
    same poses (rings of skin round each bone, edge stretch; `--shots` close-up sheets, `--extra` a fight: rest, blow, walk, death;
    `--off=base:shmid+shtw` to try parts). Test `twist`. Not solved by it: see WEAK_SPOTS.md ("Joints").
  - In `body3d.js`: `handOf` (a figure's hand), `cutter` / `gripOn` (a held piece's own cross-sections, only along its handle: up to where it
    swells into a guard or a head), `holdRod` (weapon, off-hand blade: the hand's bone turned so the handle runs along the palm, the art moved against the
    palm), `poseHands` (each frame, 0.07 s toward what is held or to ease; a weapon let go in the death fall opens the hand; the bow
    hand turned on its wrist to the upright bow; the drawing hand hooked on the string; the forearm bone takes half of the hand's turn). The shield hand
    is closed on a strap, a censer's ring in the fist, the book against the palm with its lower edge in the crook of the fingers.
    `solveArm` / `place`: two bones and a hand to a point in plain math. For work3d: `r.afkHands` {tool, rod, free, put, flat, line, done},
    `r.afkFist(i)` (the middle of what fist i holds, in the hand joint's frame), `r.afkApron`, `r.afkHeadPts`.
    `info().heroGear.hands` [right, left] {read 'five' | 'one' (a mitt), holds, gap (m a finger), pen, off (radians between the handle and the palm's line, at work)}, null for an unread hand.
  - **Work3d with hands**: after its own search each arm is worked out again (`putHand`): the hand turned until the tool's handle runs through the
    fist (forearm rolled up to 1.7, wrist bent up to 1.15), the elbow swung to where the wrist bends least, followed a little a frame. `TOOLS`: `hold` (a
    handle off the art's line: the saw's), `slim` (the pickaxe's, axe's, hammer's, rod's and tongs' handles drawn thinner: the art's were up to 11 cm through),
    `thumb: -1` (pestle, ladle: held thumb up), `free` (the needle lies as the fist does). `TRADES` `lh`: a bare left hand `flat` on the piece or `rod` round stems.
  - **Steps**: a short hero (Halfling, Gnome, Dwarf) stands on the chest at every bench trade now (`step`: smithing, woodworking, leatherworking,
    tailoring, alchemy, cooking, jewelcrafting), `(1 - size) x` the work's height (cooking 0.22 more, woodworking 0.12: `up`) high; its tool's working end further out by what the tool is
    too long for it. Replaces: "at a `step` trade (cooking ...) it stands ... `(1 - size) x 0.62`".
  - **Benches**: the stations of woodworking, leatherworking, tailoring and alchemy stand 7-8 cm nearer the edge, so the hero is before the table and not in it.
  - **Apron** (`wearApron`, `layApron`): laid on the body's own front as bound and skinned to it (the bib with the chest, the skirt with hips and thighs), the neck
    strap bent over the shoulders and round the neck; kept a body and apron.
  - **Brimmed hat**: pushed back on a head whose muzzle reaches past 16 cm until the snout is clear of the brim (`BRIM`, `info().work.clothes.tilt`).
  - **The chop** (`clearBelly`): the weapon arm reached out until both fists and the haft's butt are before the body's own front (measured on its points,
    carried by their bones). `guard`: the haft's way first, then the edge as far round as the wrist allows.
  - **Off-hand blade in the fall** (`layFlat`): turned up about the fist where it would dip into the floor.
  - **Winding** (`faceOut`): an art piece whose triangles are wound against its normals is turned round when loaded (the warden's cape: from behind it was lit as if
    from inside - the black patches - and from the front its rim light made the red pink).
  - **Portraits**: `POSE.rest` has a third arm, `shield`: the shield upright at the shoulder's side under the chin; the weapon's point before the feet.
  - **Looks by material tier** (2026-12-22 the Shieldwarden, 2026-12-23 all classes):
    - **Shapes**: `BODIES.<cls>.shapes` in body3d.js, a list {from (first tier), key (body), set {pieces, fit}, stray?, headw?}. Warden: `warden1` tiers 1-3 (no cape), `warden` 4-6, `warden3` 7-9, `warden4` 10-12.
      Body and cape go by the chest's tier, helm, weapon and shield by their own items' (`gearSet` puts the set together, only what is worn is loaded). Tables by body key (STRAY, HEADW, SKIRTS) hold for all
      shapes of a class (`perBody`), a shape may bring its own. `show`: the best-known look's tier, worn in the new-game pictures (`AFKBody.showTier`, main.js). A class without written-out `shapes` gets four from its one set: `<cls>1`, `<cls>` (tiers 4-6), `<cls>3`, `<cls>4`,
      pieces `<cls>N_<piece>`, with the set's fit; a new file's own numbers go into `NEWFIT` {body key: {set, fit, stray, headw, skirt}}. The quiver and its strap go by the off-hand item, cloak and hood by the chest.
      A missing file: the class's nearest shape that has the piece, told in one console line a session. A file nobody wears for 20 s gives back its textures and points on the card (`sweep`; `info().heroArt`).
    - **A new look comes whole**: scene3d keeps the old hero in place until the new one's body, gear, shaders and textures are ready (`dressed`, at most 6 s).
    - **Finishes**: `finish3d.js` (AFKFinish): `METAL`, a row a tier (plate, trim, wear, grime, hammer marks, damascus, engraving, sheen, specks, glow; fields explained at the table), `CLOTH` the class's dye by tier,
      `OVER` a class's own changes. `hot` in `OVER` (Vowblade, Pyromancer, Cutpurse, Stalker, Hexbinder at 12): trim, cracks, hem, painted embers and leaf veins glow; the Hexbinder's in violet. Families `metal`, `hide` (leathers), `cloth` (`HUE`: the Pyromancer's and Hexbinder's main colours by tier), `wood` (bow, arrow, staff, wand); a file's family is `famOf(file, cls)`: a piece
      by its name's last word, else the class's armour. Rows of the last three also have pebbles, scales, weave, nap, damask, wood grain, a dyed hem. Used by every file that has `tex.mask` (R the main stuff, G trim metal, B second cloth, dye or fur; `tex.lum` their mean brightness; made by
      `tools/afk-heroes/mask.py`; the seven classes' second shapes: `masks7.sh`, which also is the example for new files; skin, hair, trousers and boots of other stuff stay black), optional `tex.glow` (grey) for Worldheart, else cracks and all trim glow. One shader for all tiers; no light added: metal mirrors a sky and floor made of the scene's hemisphere light.
      - **Tier 4 is the approved look**: `AS_MADE` {class: 4}: `get` gives null and the files are worn as painted, without a finish (all but the Shieldwarden). A new shape for tiers 4-6 is to be right as painted at tier 4.
      - **Trim on hide, cloth and wood is forged iron** (`forged`): dark, rough, 16% of the tier's own metal, bright only on real edges; never chrome or gold.
      - **Leather**: natural or dyed colours, darker in the creases (`aEdge.x`), rubbed brown at the edges; boots and bracers darker and browner (`aEdge.y`, the points forearm, shin and foot carry: body3d `limbs`).
      - **Patterns** (damask, tooling) are tone on tone and lie near hems, cuffs and borders: the mask's alpha (1 open cloth .. 0.25 at the edge; mask.py `--hem 0.05`), nearly gone on open cloth or without that channel.
        They lie one way at a time (a narrow blend). Heartsilk glows only in a thin thread along the hem.
      - mask.py also takes drawn outlines (`--poly KIND:front|back|both|front1|back1;x,y;...[:WHAT]`, ..1: the outermost layer only) and fading borders (`--soft m`).
    - `node afk/test/looks.js [--class --tiers --view --close --mix --no --light --pose=JSON --art=DIR --out]`: a sheet of the tiers side by side. Test `looks`.
    - All four shapes have their art (2026-12-23): Recruit `warden1` (a quilted crimson coat, kettle hat, round plank shield), Soldier `warden`, Guardian `warden3` (great helm with a battlement, the raised tower and
      flame), Champion `warden4` (gold flames, `tex.glow`). One head on all of them. The class's `set.pose` holds for every shape; `fit` is each shape's own.
    - The Vowblade's (2026-12-23): Squire `vow1` (quilted pale blue coat, iron cap with a nose bar, plank shield with a white star), `vow` 4-6, Oathkeeper `vow3` (steel and rune-cut brass, a raised star, square hammer, anvil and star
      shield), High Vow `vow4` (rayed pauldrons, plate strips, crowned helm, star hammer, fluted star shield; `tex.glow`). One head (`looks/keephead.py`). Fits in `NEWFIT`; his shield arm stands out to the side between blows (`pose.idle.o`).
      How: `tools/afk-heroes/looks/` `pictures_vow.sh`, `p_vow<n>.sh`, `body.sh` (keep), `pics_vow.sh`, `gear_vow.sh`, and the Vowblade's sections of `gear_prompts.md`.
    - The Pyromancer's (2026-12-23): `pyro1` (faded brick wool, scorched apron), `pyro` 4-6, `pyro3` (wine robe, charcoal over-robe with flame embroidery, leather mantle), `pyro4` (black velvet with glowing cracks, petal collar; `tex.glow`), each with hood, staff
      and censer. The staff leans out from the face between blows (`pose.idle.w`). How: `looks/pyro.sh`, `clothmap.py`, `gear_pyro.sh`, `clothgear.py`; `stillback.py` keeps a mantle's back closed when the arms go up.
    - The Lanternbearer's (2026-12-23): `lantern1` (mail cape and crossed straps over a cream tunic and quilted coat, knobbed mace, pierced lantern), `lantern` 4-6, `lantern3` (fluted plate, sunburst, tassets, cream skirt with gold borders),
      `lantern4` (a great sun with an amber stone, rayed pauldrons, crowned helm, sun mace; `tex.glow`). How: `looks/lantern.sh`, `gear_lantern.sh`, `flame.py`, `shortray.py`; lantern4's cuffs were mended by hand (its rig is in
      `~/Tools/comfy-gen/afk-looks2/lantern/body/b/lantern4_rig_s3.json`).
    - The Cutpurse's (2026-12-23): `purse1` (patched tan vest, red scarf, knee socks), `purse` 4-6, `purse3` (tooled long jerkin, black shoulder cape, knife strap), `purse4` (long tailed coat with chevrons, layered shoulders, plum lining), each with
      coif, dagger and dirk. The long coat's piping is gold: `pipe` in `OVER` (finish3d.js) in place of forged iron. The dagger stands beside his face (`pose.idle.w`). How: `p_purse<n>.sh`, `gear_purse.sh`, `calm.py`, `coathang.py`; his versions of the
      shared scripts (body.sh, finish.py, headoff.py, keephead.py, matmap.py, strayarm.py) differ from those kept here: `git show 52a5a58:tools/afk-heroes/looks/<file>`.
    - The Bloodreaver's (2026-12-23): `reaver1` (raw hide vest, rope belt, wrapped forearms, woodsman's axe), `reaver` 4-6, `reaver3` (grey wolf fur over one shoulder, leather cuirass, war kilt with a fur hem), `reaver4` (black fur, scale leather, bear
      plaque, a ram's skull on the shoulder, bear cap with ram's horns, double axe), each with cap and axe. The user's own head on all of them. The furs of 3 and 4 keep their own colour at every tier. How: `reaver.sh`, `gear_reaver.sh`; `looks/blow.js`
      shows any class's blow in stills.
    - The Hexbinder's (2026-12-23): `hex1` (patched wool coat, cowl, rope belt with bones), `hex` 4-6, `hex3` (belted velvet robe with moon borders, leather shoulder plates), `hex4` (long open black velvet coat, silver borders, rib collar, crystals;
      `tex.glow`), each with circlet, wand and grimoire. His dyes (`HUE.hex`) stay between violet and black at every tier, as the approved design. How: `hex.sh`, `plates.py`, `shoulderball.py` (cloth in a shoulder joint under plates).
    - **Armpits and the dead** (2026-12-23): `looks/armpit.py` (+ `armpit_<key>.json`) takes the chest's side off the arm bones and paints the triangles between arm and trunk as skin (reaver1, 3, 4). `looks/skirtcloth.py` (+ `skirt_<key>.json`) writes two
      optional fields into a body file: `skirt` (a byte a point: cloth of the coat) and `fall` (closed inner legs, drawn only when dead). With them body3d hangs the coat on a net while the hero is down (`fallNet`, `fallCloth`); standing nothing changes.
      Every body while down: `waist` (three bones between hips and chest), `rest` (its own skin's lowest point on the ground, not DC3D's hidden figure's), `capeFlat` (a cape laid on the ground); all put back by `fallEnd`. After remaking a body run both scripts again.
      Look: `looks/moments.js` (any moment of any clip, from any side; `--src`, `--art` for before and after). Test `death-rest`; `reaver-chop` runs all four shapes.
    - The Stalker's (2026-12-23): `stalker1` (laced deerskin vest over linen, green shoulder cape, cloak to the knee), `stalker` 4-6 (the user's own design: never change it), `stalker3` (leather leaves with gold veins), `stalker4` (moulded cuirass, leaf
      skirt, short antlers on the shoulders, brooch with a green stone, leaf-hemmed cloak), each with bow, arrow, quiver, strap, cloak and both hoods. Her head, hair and hands on all. Gold edges from 40 up: `pipe` in `OVER`. How: `gear_prompts.md`.
    - How they were made: `tools/afk-heroes/looks/` (`pictures.sh`, `body.sh` the bodies; `pics.sh`, `gear.sh` the gear; `sheet.js`, `worn.js` to look), picks and traps in `gear_prompts.md`; work folder
      `~/Tools/comfy-gen/afk-warden-grand`. hands3d follows a hand 0.28 m along the skin: a longer finger's end shows as a spike in a fist (`shorttip.py`). Cloth hanging behind the knees sticks to the shins by
      heat weights (`hang.py`). TRELLIS makes an emblem a lump: take it out of the picture, raise it from the picture in the maps (`plain.py`, `emblem.py`).
  - `body3d.js` (AFKBody, used by scene3d; pilot 2026-12-20, gear and portraits 2026-12-20): realistic hero bodies in place of
    DC3D's figure. One table says who wears what: `AFKBody.BODIES`
    {cls: {cls, people, key, bare, set {helm, cape, weapon, shield, bow, quiver, fit, pose}}}, read by `AFKBody.pick(spec, work)`, `AFKBody.gearSet(spec,
    work)` and `AFKBody.design(cls)` (scene3d's `bodyFor` is pick). **The rule** (2026-12-22, one race a class): in a fight the class's own body with its set;
    with no chest worn its `bare` body (its race's work clothes) with the set; at work the `bare` body with no set. No other pair exists, so new gear is
    fitted to its own class's two bodies only (the fit numbers for other races, `on`, `small`, `max`, are left from before). A set may carry `fit` {weapon {len, grip, rot}, shield {h}, helm {w}, bow {len,
    brace, flex}, quiver {h, gap}} over `AFKBody.FIT` and `pose` {idle, rest} (below). Six bodies: `base` (a Human in linen shirt, leather vest, trousers, boots), `warden` (a Human
    Shieldwarden in plate over a dark red surcoat; set `warden_helm`, `warden_cape`, `warden_sword`, `warden_shield`),
    `dwork` (a Dwarf in work clothes, the Vowblade's face) and `vow` (a Dwarf Vowblade in steel plate with brass trim over
    a pale blue tabard; set `vow_helm` (an open sallet with a brass brow band), `vow_hammer` (a square-headed warhammer),
    `vow_shield` (a round pale blue shield with a brass rim and the Vowblades' emblem, a gold star over an anvil); no
    cape; fit weapon len 0.7, the head slimmed by a `shape`, and an idle pose: the fist at the hip, the hammer tipped forward and out, its head under the
    chin), `stalker` and `elfwork` (the Wood Elf Stalker and her work clothes, the user's own design: see "The Wood Elf Stalker" below), `hex` (a Tiefling Hexbinder
    in a knee-length dark violet wool coat over a charcoal tunic, belts with pouches and bone charms, deep red-mauve skin,
    small ram's horns curled close round the head over the ears; set `hex_wand` (a blackthorn wand wrapped in violet cord,
    a violet crystal in a bone claw; fit weapon len 0.46) and `hex_grimoire` (a thick oxblood leather grimoire with iron
    corners, clasp and sigil); no helm (a hood over the horns was not tried: they curl over the ears); its `bare` is tfwork)
    and `tfwork` (the same Tiefling in a linen shirt, a laced brown leather vest, wool trousers and boots; 2026-12-21),
    `reaver` (a Half-Orc Bloodreaver: olive to grey-brown skin and **the user's own head** (afk-user-heads/halforc_sheet.jpg and halforc_back.png, 2026-12-22): a heavy brow, amber eyes, a scar on the left cheek, stubble, two upward tusks, pointed ears, dark brown hair over shaved sides in a tied bun with three braids (one
    head mesh (20000 tris) on both bodies; the braids lie on the shirt's collar or the mantle and ride the chest there. Don't redesign it. Both files about 43000 tris), a charcoal wolf-fur mantle with a dark lining over both
    shoulders, a laced dark brown leather jerkin with a cross strap, bracers, a kilt of leather strips over dark trousers,
    fur-topped boots; set `reaver_axe` (a two-handed greataxe: a black forged bearded head with a bright ground edge and a back spike, an ash haft with leather wraps, 1.4 m, fit weapon `two`); no
    helm (every one made closed over the face), no off-hand; its `bare` is orcwork) and `orcwork` (the same Half-Orc in a
    linen shirt with rolled sleeves, a laced dark brown leather vest, wool trousers and boots; 2026-12-21),
    `purse` (a Halfling Cutpurse, 1.19 m: a grown man with a man's proportions (about six and a half heads), short chestnut curls, greying stubble, a dark charcoal
    leather jerkin with iron buckles, a grey wool hooded cloak with the hood down, a belt of pouches and sheaths, fingerless
    gloves, dark trousers and soft boots; set `purse_dagger` (a long dagger, 0.4 m, in the right fist) and `purse_dirk` (a
    short dirk, 0.3 m, in the left: the set's `offhand`, held in DC3D's `offWpn` frame, DC3D's off-hand blade to layer 31);
    no helm (a hood was not used: the cloak's hood already lies on the shoulders); its `bare` is hlwork) and `hlwork` (the
    same Halfling in a linen shirt with rolled sleeves, a brown wool waistcoat, wool trousers and boots; 2026-12-21),
    `pyro` (a Gnome Pyromancer, 1.085 m: a slight grown man in his fifties, white hair combed back to the nape, a short white beard,
    a long straight nose, large ears; a long ember-red wool robe with a charred hem torn to tatters under an open charcoal over-robe, a
    short mantle, a belt with pouches and vials, leather bracers, soft boots; set `pyro_staff` (a gnarled blackened oak staff
    with a black iron ferrule and an iron cage of four claws round a charred ember, its cracks glowing (`fit.weapon.glow`), 1.3 m, in
    DC3D's weapon frame, fit grip 0.1: its foot near the ground) and `pyro_censer` (a pierced brass censer on three link chains from the
    off hand, 0.28 m: the set's `censer`); no hood; its `bare` is gnwork) and `gnwork` (the same Gnome in a linen shirt with
    rolled sleeves, a brown wool waistcoat, grey-brown trousers and boots; 2026-12-21),
    `lantern` (a Dragonborn Lanternbearer, 1.89 m (DC3D's dragonborn dcH 0.9288 against a man's 0.86 at 1.75 m): a reptile
    head with a blunt snout, a ridged brow and a crest of short bony spines from the brow over the skull and down the neck (no tall
    horns), bronze-brown scales, scaled hands, no tail; a steel breastplate with a gold sun
    emblem, pauldrons, mail sleeves, a cream linen skirt, a small brass lantern at the belt, plate greaves; set `lantern_mace` (a flanged
    steel mace, seven standing blades, a leather grip, 0.62 m, fit grip 0.03) and `lantern_relic` (a hand lantern of blackened iron with a
    brass foot, hung by its tall carrying handle from the off hand, 0.44 m: the set's `censer`, its amber panes glowing: `fit.censer.glow`); no helm
    (every helm drawn had a lizard head inside it); its `bare` is dbwork) and `dbwork` (the same Dragonborn in a linen shirt,
    a laced dark leather vest, grey wool trousers and boots; 2026-12-21);
    (`info().heroBody` the key or 'dc3d', `info().heroGear` {helm, cape, weapon, shield, offhand, bow, quiver, book, censer,
    capeAngles}). DC3D's figure stands in only when a body
    file fails to load. The tests reach that path by swapping
    `window.AFKBody.pick` for `() => null` in the page (scene3d's `bodyFor` and `portrait` read it on each call) and
    putting it back. **A glowing piece** (`material(..., {glow})`, a censer's `fit.censer.glow` [r, g, b], `glowLo` /
    `glowHi`): an emissive on the art's bright texels (by brightness, smoothstep lo..hi), flickering on the figure's clock
    (x 0.75..1.05); no light (a new point light would change every program's light count and rebuild the shaders). A censer
    whose fist is nearer the floor than its chain is long (a body lying after the death fall) rests along the floor, tipped
    the way it swung, not under it (DC3D lifts a fallen body by its lowest drawn mesh). **Hats on a body** (work3d
    `wearArt`): body3d leaves the body's own head box on the rig (`r.afkHeadBox`, the points the head bone carries, in the
    head joint's frame) and work3d seats its hats on it, not on DC3D's hidden head mesh (smaller and lower than a crested
    head: the miner's cap sat over the Dragonborn's eyes); a hat is seated again when a body comes on or goes. **Height** (2026-12-21): a body file carries `h` (its height in metres; 1.75 when absent: every body before
    the Halfling was made at 1.75 and scaled to the rig); the body and its joints scale by `dcH / h`, a set's gear by `dcH /
    setH(set)` (the height of the body the set was designed on), so a set keeps its size against its own body: the warden's
    sword on a Halfling is a Halfling's sword, the Cutpurse's dagger on a Human a man's (such pairs are gone since 2026-12-22). The pipeline takes the height from
    `spec/<key>.json` `height` (run1.sh -> stage1.py, stage2's HEADZ default, pack.py `--height`); a Halfling is 1.19 m
    (DC3D's halfling dcH 0.585 against a man's 0.86 at 1.75 m), a Gnome 1.085 m (dcH 0.5332). The photo fit (fit.py) keeps
    every big piece of the photo's mask, not only the largest (a white beard on the pale backdrop cut the Gnome's head off);
    a head-only fit can shrink a white-haired head: `HEADFIT=0`. `UVSMOOTH=n` (stage2) unwraps on a copy smoothed n times; `UVCHART=n` (with it)
    lays the atlas out in big pieces instead of smart_project's confetti: every face to the nearest of 14 directions, pieces under n
    faces joined to a neighbour, a piece that lies over itself (an arm beside a skirt) cut in two. `SILMASK=1` (stage2, only without
    register.py) adds the model's own silhouette to the photo's mask (pale cloth the backdrop flood took). `panefix.py` (gear, after gear.py,
    before packgear): a lantern's near-white panes made warm amber, brightest in the middle, and not steel.
    **Small heroes at work** (work3d, 2026-12-21): a figure under 0.9 of a man's height (`sizeOf`: Halfling, Gnome, Dwarf)
    has the keys drawn in by its size (feet, hips' drop, the hands' places across the ground; heights by size x 0.92 away
    from the work, kept at the work's own height within 0.3 of the contact) and stands nearer (`place(..., size)`); at a
    `step` trade (cooking: the brazier's pot is at a man's chest) it stands on DC3D's flat-lidded travel chest (`prop('lchest')`)
    `(1 - size) x 0.62` high (`place` returns `lift`; `info().step`). **Reach** (every hero): the hips are carried over the planted
    feet until both shoulders are within an arm's length of their hands' places (12 rounds of each in turn, at most 0.17 across,
    0.12 down), an arm the search sticks short with is worked out outright (`exact`), a two-handed tool's off hand slides up the
    handle; the soles stand on the ground (`r.afkAnkleY`, the ankle joint's height from body3d); a short hero's tools are
    smaller (`ts`, about half of its size's difference). Worst error of any trade and race about 0.01 (one hand of fishing 0.025). 
    Tall heroes at work: the Dragonborn (1.08 of a man) needs no step of its own: the keys as made reach every tool's work
    (IK error 0 but tailoring 5 cm). **Two hands** (a set's `fit.weapon.two`: true for the chop, or a DC3D blow name): DC3D's Barbarian
    look carries a one-handed battleaxe (its weapon table has no greataxe), so `attach` sets the rig's `twoHand`, `grip2`
    and `swing` ('chop2') while the set's weapon is worn and clears DC3D's cached off-hand grip (`g2`, `g2arm`, measured
    again from the art); `drop` puts DC3D's flags back (the work body holds no axe). The left hand sits on the haft below
    the right (about 3-5 cm off DC3D's grip point through the chop).
    **The chop and the dropped bow** (2026-12-21, Depthcrawl RS-986 / RS-987, m3d.js regenerated): DC3D's `chop2` (and the greatsword's
    `cleave2`) ended with the weapon arm straight down at the hip and the follow-through carried the fists and the haft through the
    pelvis; both blows now end before the body (the hit moment unchanged). A dropped thing's box counts only what is drawn
    (`m3dRbSeen`: the hidden drawn string and arrow kept a bow up to 9 cm up) and a bow lets its string go as it is dropped (dropped
    in the middle of a draw the Stalker's bow lay 20 cm up, on its drawn string and arrow); it rests 1.7 cm over the floor now
    (DC3D's box is never thinner than 0.054 of the height). Two things of body3d's own came out with it: `stance` left its last turn
    on a joint DC3D poses only in part (DC3D's swings write the weapon shoulder's x and z, never its y), so the guard's y turn
    stayed through the whole blow and the chop came down beside the hip with the left hand up to 6% off the haft: a turn DC3D left
    alone now goes back to DC3D's own each frame (every set with a `pose.idle` swung a little off before); and the greataxe is held
    at its butt (`fit.weapon` grip -0.18, two 0.18: the left fist 5 cm from the end, the fists 18 cm apart; it was held 41 cm up
    the haft, and the butt went into the belly at the end of the chop).
    **Code fixes of 2026-12-21** (body3d; where they differ from the older notes below, these hold): **sizes** `FIT.<kind>.small` is a
    short body's own fit (`SMALL_H` 1.3 m: helm narrower with the head drawn smaller inside, shield 0.64), `max` a held piece's longest
    in real metres (`clampLen`: dagger 0.44, dirk 0.34, staff 1.78 with its `foot` kept by the ground, censer 0.33, lantern 0.46),
    `shape` [[art y, width factor, new y]] redraws a piece's profile (the axe's and staff's hafts thinner, the mace's and hammer's
    heads smaller). **Nothing pokes through a helm or hat** (`tuckHead`; work3d calls `r.afkTuck(hat)`): the head's points are drawn in under
    the shell, read as its least distance by direction from its middle (`closed`: visor slits too; `snout`: the share of a muzzle past an
    open helm's brim) on the body's own copy of the points. **Arms** (`place` / `twoBone` / `limb`): two bones to a point with an
    elbow pole and a wrist limit; `pose.idle.hold` {at, dir, edge} is a two-handed guard (`GUARD2`: the haft over the right
    shoulder's side, the face clear), `offHand` closes the left fist on the art's own haft in every clip but the fall
    (`fit.weapon.two`: metres below the right), `pose.cast.book` presents the shut grimoire before the chest. DC3D's own pieces a
    set replaces are `visible = false` too (`unseen`: a dropped weapon falls in the box of what is visible). **`unstray`**: weight the
    hanging hands lent to things at the belt goes back to the hips (the Lanternbearer's hip lantern drew out to a spike in a cast).
    **Skirts** (`skirt`, `SKIRTS`: hex, pyro, lantern): the cloth the hips carry is given to four panels (front, back, sides) hung at the
    waist, damped pendulums that open outward with the thigh behind them and the hips' motion; no thigh weight in the hem.
    **The lantern's light**: `driver.lamp(fig, out)` -> scene3d's `afkLamp`, one point light always in the scene (made before the scenery
    and effects compile), dark while no lantern is held; `info().lamp`. **The fireball** starts at the staff's ember stone
    (`fit.weapon.ember`, `driver.ember(fig, out)`, fx3d's `opts.src`).
    **The book** (`holdBook`, a set's `book`): the art in a group on the left hand (not DC3D's tome frame, which DC3D moves
    between reading and carrying every frame), its middle at `FIT.book.pos` from the fist, turned by `FIT.book.rot`, 0.27 m
    tall; DC3D's tome (`rig.tome`, open or shut) to layer 31. The Hexbinder's set: pos [-0.012, -0.02, 0.095], rot y 90
    degrees (the spine in the fist, the fore edge forward) and an idle pose with the
    book arm let down a little out at the side (o.sh [0.5, 0, -0.55], el 0.6: negative z is outward for the left arm
    here); in a cast it is presented before the chest. The wand sits in DC3D's weapon frame (the Warlock's staff, held one-handed
    with a tome) and falls with it in the death fall; the book stays in the hand. (`KEEP` and work3d now name DC3D's
    `tome`: the old `tomeG` named nothing, so a Hexbinder or Lanternbearer on a body lost DC3D's tome.)
    **The censer** (`holdCenser`, a set's `censer`, 2026-12-21): the art (its ring at the origin, hanging down) in a pivot
    group at the left fist, a weight on a chain worked out in the world every frame (`swingCenser`: gravity,
    `FIT.censer` d damping, `lean` 0.48 rad the furthest from hanging down, never faster than 5 rad/s, pushed clear of the forearm; its
    outline of 60 points kept out of the floor in a fall); DC3D's tome to
    layer 31 and let go of (`rig.tome` set null while the body is on, so DC3D's off arm hangs instead of holding a book up to
    read; `drop` gives it back; the death fall starts from the pose as it is: Depthcrawl RS-985 took the fling out of DC3D's ragdoll (its hip limit pushed a folded leg through the floor over and over), so the `deathArm` work-round of 2026-12-21 is gone: 40 falls of the Dragonborn Lanternbearer without it, the torso never above 0.55 m). Since RS-985 DC3D also lays a Dragonborn's or Tiefling's tail on the floor in the fall (the corpse no longer floats on it: torso at 0.19-0.32 m at rest) and a dropped bow or staff lies flat. DC3D's sprites and points (the fire staff's glow) go to layer 31 with its meshes. A set's `pose.rest.frame: 'body'` frames the portrait on the body alone (the pyro: the 1.3 m staff is
    cut by the edge, the figure keeps its size); its rest leaves the staff arm as DC3D's idle holds it (upright). **The bow** (`holdBow`): the art is laid in DC3D's bow arc
    (`rig.bowPiv` in the left hand; DC3D's limb mesh to layer 31), straightened, its grip on the arc's origin, 1.45 m, the
    tips found (the top and bottom 2% of its points) and `r._bw` rebuilt from them (DC3D's `m3dBowString` reads tipT /
    tipB / rest each frame, so its string and arrow follow the art); every frame `bowFlex` bends the limbs as a parabola,
    brace 0.11 of the length deepened by `flex` x the draw (`piv.userData.drawK`) and moves the tips and the rest string to
    match. **The quiver** (`wearQuiver`): a child of `rig.quiver` (a torso child: it rides the death fall), 0.78 m, turned
    to face back, laid against the back by a tilt group: the body's back measured in a low band (hip) and a high one
    (shoulder blade) in the quiver's frame (the 6th percentile depth: a braid hanging there is left out), the tube's axis
    its own radius + 1 cm off both. **Stance** (`stance`, `POSE`): a set's `pose.idle` adds turns to the weapon arm in
    idle, walk and hurt (blended in over 0.15 s; shoulder and hand turns in the figure's frame: x > 0 pitches forward and
    down, z > 0 rolls outward, mirrored for the left; `el` straightens the elbow); `rest` is used by the portraits (the
    weapon hand down by the leg, `POSE.rest`, a set's own `pose.rest`: the Stalker lets both arms down). A guard puts each
    joint back first when DC3D did not re-pose it (a stopped clock), so turns never pile up. Debug: `window.__afkPose`.
    Files
    `afk/art/heroes/<key>.js` (`window.AFKArt.hero_<key>`, loaded by script injection, a missing file = DC3D figure):
    30000 tris, quantised positions / normals / tangents / UVs, 4 bones a vertex, colour 2048 and normal 1024 maps as
    WebP data URIs (file:// can't upload image files to WebGL), the warden also a metal map (G roughness, B metal); 2.1 MB
    and 2.5 MB (vow 2.9 MB, dwork 2.4 MB, stalker 2.3 MB, elfwork 2.1 MB; no metal map for leather). Binding (the skfKit way): the rig is first fitted to the body (rig.hipY, leg and shoulder sockets, neck
    and head, thigh / shin / upper arm / forearm lengths in DC3D's offset groups; work3d's `hipY0` follows), its joints
    turned into the body's A-pose, then 16 THREE.Bones are added as children of the DC3D joints the file names (hips,
    torsoIn, neck, head, per side hip, knee, ankle, sh, el, hand) and the SkinnedMesh bound there; so every DC3D clip,
    the death ragdoll and work3d's IK drive it. DC3D's own meshes stay (the ragdoll measures them, work3d seats hats on
    the head mesh) on layer 31, which nothing draws; weapon, shield and off-hand pieces stay drawn unless the set has its
    own. Re-attached (gear too) when DC3D stands up a fresh copy after a death. The hurt flash on these bodies is a short
    warm tint (colour x (1 + 0.3 f^2, 1 - 0.1 f^2, 1 - 0.2 f^2), a faint emissive; f DC3D's flash), not DC3D's white-out. A file without a finish mask has its steel tinted by tier (`METAL_TINT`,
    `METAL_ROUGH`, by the metal map's B): the plate by the chest's tier, the helm by the head's, sword and shield by
    theirs (`scene3d bodyOptOf`: tiers, helm = a head piece worn, cape = DC3D's look has one).
    **Gear art** (`afk/art/heroes/<name>.js`, `window.AFKArt.gear_<name>`, metres, +Y up, +Z the hero's front; colour,
    normal and metal maps as WebP data URIs; fit numbers in `AFKBody.FIT`): the helm is a child of the head joint, centred
    on the head's own points (the vertices the head bone carries) at the bind, 1.32 x the head's width, its top 2 cm over
    the crown, and the head bone scaled 0.9 inside it (no ear or nose through the steel); the sword sits in DC3D's weapon
    frame (blade +Y, guard on X) with its grip moved to the body's fist (`J.handR` in that frame, less `FIT.weapon.grip`),
    1.02 m; the shield in DC3D's shield frame (art +Z out = the frame's -Y, art +Y = the frame's +Z), 0.78 m tall, its back
    on DC3D's shield's back; DC3D's weapon and shield meshes go to layer 31. The cape is a SkinnedMesh of its own: the art's
    outer back sheet (gear.py `shell`) scaled to 1.7 x the shoulders and down to 0.36 m off the ground, hung 3.5 cm behind
    the neck joint, pushed back band by band (2 cm) at the bind until it clears the body's back by 1.8 cm (a push carried down:
    it falls straight from the shoulder blades and seat); three bones, a yoke fixed to torsoIn (top 8-24% blends off it)
    and two pendulums (the upper 45%, the lower 55% from there) swung toward the felt gravity (gravity less 0.6 x the
    collar's acceleration, smoothed over 0.1 s and held to 12 m/s2; the aim kept within -0.3..1.2 rad) as damped springs
    (k 70, d 9), held behind the legs (the least angle that clears the leg points 15 cm or more below its pivot by 7.5 cm:
    hip, thigh, knee, shin, ankle for the upper half, knee to ankle for the lower), within -0.02..1.25 rad (upper) and
    -0.15..0.9 (lower), sideways +-0.3, and lifted while its hem is under the floor (the death fall). It swings only while
    the scene's clock runs (a test that freezes time and steps the clip by hand sees it stand still).
    **Portraits**: `AFKScene.portrait({cls, people, gear}, [w, h])` draws the class's realistic body (when `pick` gives one)
    offscreen with its own renderer, lights and a small studio environment for the steel: idle, the cape settled (90
    steps), in the rest stance, the full figure framed from its points (x 1.12), turned so the face is clear: yaws -0.5, 0.5,
    -0.3, 0.3, 0 are tried until less than 4% of the face's screen box (a 24 x 24 grid) is behind held gear nearer the
    camera (`prFace` / `prCover`; the helm left out), else the best; the canvas carries `afkFace` {yaw, cover} and the big
    picture `data-face`; null otherwise.
    `game.portrait` (main.js) tries it first, then `DC3D.portrait`; the canvas carries `afkBody`. The new-game rows
    and big picture show each class's hero; both mark `data-body` on their box.
    **Head texture clean-up** (`tools/afk-heroes/texfix.py outdir name`, after stage 3, before pack.py; re-runnable, keeps
    `_col_orig.png`, `_nrm_orig.png`, `_rig_orig.json`): rasterises the head and neck triangles into the texture to get
    each texel's 3D point, then: grey or blue texels of the face (above the jaw) take the nearby skin's hue at their own
    brightness; the stretched photo on the head's sides (ears, cheek to ear) blends, by how far the surface turns from the
    front, into a 3D blur long in depth with a fine noise; dark blotches on the nape and collar behind are filled from
    around; hair on the back and top gets fine strands (a grid noise drawn out along y); texels within 6 mm of a uv seam take
    a fine 3D blur; the face's normal map is flattened 70% (the photo carries its own shading: the baked eye and nose hollows
    drew dark smears); the face's vertex normals are smoothed (1 cm, `--nrad`). `--pale` (the Tieflings) also fills cold
    pale blotches (the photo's grey backdrop baked in where the hair meets the neck) on the nape and the hairline behind,
    from `--palelo` (m from the neck joint) up. `bgfix.py outdir name [--zmax]` (after texfix, before pack.py; keeps
    `_col_bg.png`): texels below zmax the colour of the photo's backdrop (between the legs, where the projection reached
    past the figure's edge) are filled from round them. `--photo` (the elves, whose face island came
    out a clean photo): no skin-tone fixes (they grey-patched it), the face's middle (7 cm either side, chin to brow, the
    front half) flattened fully in the normal map, the bake's margins round it too (filtering pulled their bumps in as bright
    lines on the cheeks), and its vertex normals smoothed whatever way they face (`--nrad 0.03` for the elves).
    **Gear pipeline** (`tools/afk-heroes/gear.py` in Blender via `rungear.sh raw.glb outdir name 'json params'`, then
    `packgear.py outdir name "description"`): the glb into the game frame (`rot`, `len` along `sizeAxis`, `origin` centre |
    top | grip (`gripf`) | base), small islands dropped, `shell` (a cape: only faces whose normal z < shell, the biggest
    sheet), colours brightened, the bake source decimated to 1.5M faces, the raw uvs, split normals and sharp edges dropped
    (they stall the collapse), `remesh` (voxel size: a watertight copy first, for solid pieces: sword, helm; `solid`
    thickens thin sheets first: the shield's face), or `sheet` [nx, nz] (a cape: a grid cast onto the model from behind, its
    wrap round the sides held to 4 cm forward, the sides smoothed), decimated in steps (a planar dissolve when the collapse
    stalls), smart-uv, colour / normal baked from the high copy (`project`: the FLUX picture itself laid over the faces
    turned to the camera, `projBack` for a picture of the back; the model's own colours of a thin face are a blur of both
    sides), metal by colour (`metalSat`). `packgear.py` options: `--rot "Y,-90"` (a piece TRELLIS turned), `--paint` (pale
    paint ringed by coloured paint is not steel: the shield's emblem), `--fill` (bake misses filled), `--median 3`. A mesh
    TRELLIS turned inside out (signed volume < 0) is reversed before the remesh (`flip`); a piece whose remesh still comes
    out holed (the hammer: confetti uvs, missing faces) takes `solid` (0.006) before the voxels. `capecloth.py` rebuilds a
    cape sheet (straight sides, an even hem, soft folds, its own wool maps); `facefix.py` mirrors one cheek onto a blotched
    other; `huefix.py` repaints cold (tabard-blue) patches on the head and beard from the warm colours round them; (the first Half-Orc's furfix, skinfix and tuskfix are gone with that body: see the three-picture way below). Prompts,
    picks and the parameters used: `tools/afk-heroes/gear_prompts.md`.
    **Three pictures** (2026-12-21, the way for every new or remade body; so far `reaver`, `orcwork`, `purse`, `hlwork`, `pyro`, `gnwork`, `lantern`, `dbwork`): FLUX edits show the
    same figure from behind and its head in profile; `matte.py` cuts them out (BiRefNet in ComfyUI); `register.py` bends the TRELLIS model to
    its front picture (the picture's perspective had stayed in it: big boots, a squat head) and lays each picture on it by a smooth field of
    small shifts (silhouette, the model's colours, landmarks in the spec: `face`, `profile`); `photobake.py` paints the texture from all of
    them after stage 3 (the unseen from the nearest seen; hair, fur and weave as fine relief in the normal map; `--tone 0.6`: the studio's
    light brought down for the game's), `texfix.py --normals` then only softens the face's normals. `headswap.py` puts one body's head on
    another of the same person; `gearpaint.py` paints a flat gear piece from its picture with its metal map by height boxes. Tusks are painted on
    the picture and raised 6 mm by stage2 (`<name>_tusk.png`), never given to TRELLIS (it makes spikes). `orc_hl/run.sh` remakes the four;
    details and traps in `gear_prompts.md`. A hero holds the greataxe by `GUARD2` (body3d.js), the fists before the belly: the first point
    asked too far to the right and a body could end with the axe beside it, the off hand short of the haft.
    **A head of its own** (2026-12-21: both Gnomes share one, both Dragonborn one): TRELLIS makes a head from a three-quarter picture of the
    head alone at ten times the detail a full figure gives it (single strands, scales, true spines behind). `bust.py` fits it to the body's
    own head, clears that and joins it (`part` 1 in `<name>_C.npz`); stage2 gives it its own share of the triangles (`BUSTF`), photobake.py
    its own colours (spec `bust`: `pictures` 0 only its own, the Dragonborn; 1 the front and profile pictures over it, its own where they
    do not reach, the Gnomes; `zp` / `cheek` the neck's tone, `hair`). photobake's `own` fills unseen cloth from like-coloured cloth, `metal` writes the metal
    map by place (linen is never steel). stage3 weights the body without the bust (its neck inside the
    clothes hid the spine: a vest's back went to the arm bones). body3d `HEADW`: how much of a head's points is skull (a helm on the Dragonborn fits
    inside its jaw spines), and its hats: higher, further back and tipped back off the snout (`r.afkHatTip`, read by work3d `wearArt`). **Metal map R** (body3d `material`): 1 takes the tier's tint, 0 is metal of its own colour (brass: the
    censer, the lantern's foot, the sun; gear.py `brass`). `gn_db/run.sh`, `gn_db/gear.sh` remake these four and their gear (work folder
    `~/Tools/comfy-gen/afk-gn-db`).
    **A head from the user's own views** (`tools/afk-heroes/orc_head/`, `run.sh`, work files `~/Tools/comfy-gen/afk-orc-head`): two TRELLIS heads (three-quarter view:
    face, ears, front hair; back view: bun, braids, nape) are bent onto the pictures by landmarks (`warp.py`, `warpb.py`), made one closed skin on a 3 px grid
    (`merge.py`, `unify.py`) and painted straight from the four pictures (`headpaint.py`, `paint.py`; `headtex.py` does the same again texel by texel on the body).
    The studio's soft light is halved out of the skin (`gain` in paint.py: broad light and dark only, creases and pores stay), the normal map and vertex normals of the
    face calmed. bust.py joins it as before; stage2 `BUSTLO=<npz>` takes the ready low head instead of decimating the bust.
    body3d `HEADW` has two more fields: [5] how much lower a helm sits than the points' top (a bun is pressed under it), [6] [below the top, before the back] (m): what
    hangs behind there (braids) is pressed to the nape under a helm (`tuckHead` o.tail).
    **Art round 3 (2026-12-22)**: `stalker`, `elfwork`, `hex`, `tfwork`, `vow`, `dwork`, `warden`, `base`, `stalker_quiver` and `hex_grimoire` remade by the three-picture way with
    `tools/afk-heroes/hdet/` (`run.sh` the bodies, `heads.sh` the heads made apart): the two bodies of a race are painted from one sharpened head picture (the same person); the profile and both sides of
    the whole body are FLUX paintings over renders of the finished low model (`headview.py`), so ears, strands and sleeves lie where the model has them; a texel only takes a picture's colour that suits
    what the model itself says is there (photobake spec `kinds`: skin, hair, linen, steel by colour and place); hidden inner layers go before the decimation (`hollow.py`); overlapping faces in the
    atlas are put apart (`UVSPLIT=1`). The quiver is worn at 0.7 m (`FIT.quiver.h`, was 0.78).
    **The Tiefling's head is the user's own design** (four views, 2026-12-22; one head on `hex` and `tfwork`): clear red skin, freckles, two tall ridged horns, ringed ears, yellow eyes, black hair half tied.
    Two TRELLIS heads (three-quarter view: face, ears, horns; back view: bun, hair) joined (`headgraft.py`), filled into one closed skin (`solid.py`), the face evened (`faceshape.py`: both sides alike, lids
    and nose bridge smooth, cheeks filled, the profile's line kept), painted from the four pictures by landmarks (`headpaint.py`; `light`: the studio's light and shade out of the skin; `fine`: the face front
    in points 0.3 mm apart), `headmarks.py`: the face's normals from the even surface, `free` and the irises. A body file may carry `free` (1: points a helm, hat or hood neither measures nor tucks: his horns come
    out through all of them; 2: tucked in above the rim but not measured: the Dwarf's long hair, which falls out from under it) and `tex.eyes` (added as a faint glow, no light).
    **The Dwarf's hair** (`vow`, `dwork`): his face, beard and braids are his body's own, the long wavy hair behind a TRELLIS model from a picture from behind (`hairback.py`), hung on head and chest by height
    (stage3 spec `bust.hang`). `base` has open hands: hands3d reads five fingers on every hand of all ten bodies of this round.
    stage3: points Blender's heat weights miss take theirs from a closed copy of the figure.
    `hdet/gearfix.py` mends a packed gear file's broken normal map: gear.py's bake leaves 30-60% of a piece's normals on their side (black and white specks on steel) when the piece was not remeshed
    cleanly; check new gear with it.
    **Headwear** (2026-12-22; every class has a head piece; the "no helm" / "no hood" notes above are older):
    - `reaver`: set adds `reaver_helm` (an open war cap: eight ribbed iron plates in a low point, a narrow band of charcoal wolf fur round the rim; ears and tusks free, the Half-Orc's bun under it).
    - `purse`: set adds `purse_helm` (a close coif of dark stitched leather to the nape and the jaw, open at the throat; the cloak's hood stays on the shoulders).
    - `pyro`: set adds `pyro_helm` (a close hood of ember red wool, its edges burnt black; the Tiefling's horns come out of its opening).
    - `hex`: set adds `hex_helm` (a slim circlet of blackened iron on the brow, under the Tiefling's horns, with small bone points and a violet crystal in a bone claw; a short violet wool
      veil lying on the back hair).
    - **Headwear on every head** (2026-12-22). `fit.helm.seat` {at, room, rim [half inner width, inner front, inner back, height]} is for a piece worn on the skull itself (war cap, circlet): `wearHelm`
      cuts the head at the rim's height (`at` under the points' top), leaves out ears and `free` points, and makes the rim as wide and as deep as that, plus `room`; so one set of numbers does every
      race. By body only `on` {hex, tfwork: at (lower, under the horns); dbwork: at, back (how far before the back of a snouted head it reaches), keep}. The coif and the hood are fitted by width (`w`, HEADW) as
      the other helms, with `on` for gnwork, tfwork, dbwork and base.
      Other numbers: `sy`, `sz` (height and depth over the width's scale), `dz` (forward), `tip`, `gap` (how far inside its shell the head is kept), `keep` (what stands further out than this - ears, a
      crest, a hair knot through a circlet - is left out, not drawn in), `drape` (the art's height under which it is cloth: `drape()` lays it on this very head's hair, neck and collar),
      `hem` (tuckHead: a thick mane, `free` 2, comes out under the hem: the hair just over the hem is slid down to make the slope out to it; drawn straight it lay in flat strips).
      Cloth, leather, fur, bone and crystal have a metal map of 0 and take no tier tint; the cap's iron and the circlet's do.
    - `lantern.js` has a lining (`headwear/1_lining.py`): the breastplate's front faces behind the collar laid a second time turned round, so one no longer looks through.
    - Tools: `tools/afk-heroes/headwear/`: `1_lining.py`; `2_headwear.sh <workdir>` remakes the four; `3_maps.py` a baked piece's colours (metal by place, `iron`, `fur` strands, `scorch` hem, `even`
      cloth, `gem`, `paint`) and normals. gear.py: `cut` (an expression of x y z and the normal: what goes), `move` ([[x', y', z'] ...]: the points redrawn before the remesh: ear flaps drawn up into a rim).
      Work folder `~/Tools/comfy-gen/afk-headwear` (m/, r/, to3d_up.py; `old_round4/`: the first war cap with ear flaps and the first circlet, with their body3d.js and commands).
    - `hero-body-reaver|purse|pyro|hex` tests: each piece by name and nothing of the head through it (`helmOf(keep, face)`).
    - `lantern`: set adds `lantern_helm` (an open helm of dark steel with a low ridged crown, a brass band with rivets and a brass sun at the brow, like the breastplate's, hinge bosses at the temples and a short
      neck guard; snout, beard, tusks and ears free). Every class has a head piece now.
    - Headwear on every head, `lantern_helm` is seated (`fit.helm.seat`) like the war cap and the circlet; by body only the Dragonborn's `on` {lantern, dbwork: at, back}. `lip`: a neck guard that flares
      out: how far in of its edge the Dwarf's hair (free 2) is led, or the straight way to it cut through the hollow of the steel.
    - `3_maps.py` `brass` [least colour, least brightness]: warm metal of its own colour, R 0 in the metal map: no tier tint. `2_headwear.sh <workdir> lantern` makes the piece.
    - `helmOf(0, face)`: what is lower than the piece's own rim on that side is not counted (a cap's ears, the nape beside a neck guard); used for the war cap, coif, hood and this helm.
    - `hero-body-lantern`: the helm by name and nothing of the head through it.
    **The Wood Elf Stalker**:
    - `stalker` (the user's own design, drawn from their sheets: a Wood Elf woman, freckled fair skin, green eyes, gold-green leaf markings, a crown braid with oak leaves and acorns, two
      thick braids over the shoulders, long hair with two thin leafed braids down the back; a tooled brown leather cuirass with crossed straps, layered pauldrons, a green undertunic with a leaf
      brooch, bracers, belts with a pouch, green tunic panels with a vine hem, brown trousers, tall greaved boots) and `elfwork` (the same head on the linen shirt, laced green leather vest,
      wool trousers, tall boots). Set: `stalker_bow` (a carved recurve with engraved brass leaf plates and tips), `stalker_arrow`, `stalker_quiver`, `stalker_cloak` with `stalker_hood_up` / `stalker_hood_down`.
    - **A recurve bow** (`FIT.bow`): `brace: 0, draw` (the art is drawn strung: only the draw bends it, `draw` of its length), `nock` 0.9 (the string is tied below the tips, on the limbs'
      back edge), `string` (its own colour, half as thick as DC3D's), `arrow` (metres). **The set's arrow** (`set.arrow`, `nockArrow`): in DC3D's `bowArrow` group in place of its plain one
      (layer 31), its length kept (`straightArrow`: DC3D stretches its own with the string); `driver.arrow(fig)` gives scene3d's `fireArrow` the same one to fly.
    - **The cloak** (`wearCloak`, `swingCloak`; a set's `cloak`, `hoodUp`, `hoodDown`; `FIT.cloak`): worn in every fight, never at work. Mantle and hood are laid over the
      body's own shoulders at the bind and take the body's weights under them (arms only past the shoulder's side); what stands through (pauldrons) is drawn in under them on the
      figure's own copy of the points. The cloth (art `w` 0..245; 255 = leather) hangs on a net of 15 x 9 points: gravity, lengths, the body's points as balls, the floor, the quiver
      (`pinUnder`), a soft pull back to how it hung; opened to 1.75 rad from the front so both arms are free of it, moved off the back height by height (`clearBack`). `info().heroGear` `cloak`, `hood`.
    - **Long hair** (a body file's `hair`, a byte a point: 0 none, else how far over the clothes it lies): laid over a lowered hood (`layHair`), kept inside a raised one. `dwork` / `vow` get theirs by the head's weights (`LONG`).
    - `strap: 'stalker_strap'` (`strapOn`; the art file holds only the leather, `tile` metres a repeat, `w` its width): the quiver's strap over the right shoulder, across the chest and round the left flank, its ends inside
      the tube. Each edge lies as a taut band does: the convex hull of the body and the cloak cut from shoulder to flank (72 steps), so it bridges hollows but never hangs; skinned to the body under it, the cloth
      under it held down. `info().heroGear.strap`.
    - The quiver over a cloak: laid against the cloth, never into the back under it (2.6 cm off the body's outermost points); `pinUnder` draws the cloth to its near side and `swingCloak` keeps every fold on the body's side of the tube.
    - The cloak: `FIT.cloak.long` 1.09 (below the mantle), its lower rows hang from the top row whatever way the body leans; `inside(material)`: never darker than 0.6 of its own colour.
    - Raised hoods: long hair without a mask (the Dwarf) pressed to the neck; a crested head (`HEADW[4] < 0`) gets a hood 12% wider and its side spines pressed in (`tuckHead` `o.side`).
    - `clothfix.py` (after finish.py, before facefin.py): texels no picture saw squarely keep TRELLIS's bluish grey: they take the hue of the clean leather or cloth nearest; then a gain each for browns, greens and hair
      toward the sheet's measured colours (`am.py` in the work folder: medians by height band, bluish share). `place.py` `hem`: cut edges drawn smooth (a collar cut by colour). `facefin.py` `stamp`: what is drawn on the skin in
      one picture laid on as a ratio to the skin round it (her right cheek's marking). `gearfin.py` `gold`, `even`, `wool`. `strap.py`: a stitched band cut from a picture into a repeating texture.
    - **Painted before it is made small** (`tools/afk-heroes/stalker_new/`, the way for a body whose design is given as pictures): 1. `retone.py`: a picture FLUX sharpened gets the given picture's own colours back.
      2. TRELLIS on the figure with her hair shorn (a FLUX edit): the clothes whole under it. 3. `paintglb.py`: every point of the raw model painted from the front, side (mirrored) and back pictures.
      4. The head from two models, one of the three-quarter picture, one of the picture from behind: `elfhead.py` (hdet/headpaint.py with scale and place from the landmarks), `headparts.py` (sorts skin, hair, leaves;
      makes the front of the face anew as one fine sheet in the front picture's own colours: no torn lashes), `headjoin.py`. 5. `place.py` (head on body, hair over the clothes, what is never seen cut), `low.py` (Blender: decimated
      piece by piece - skin, hair, leaves, clothes each its own share), `stage3.py`, `finish.py` (hair weights and mask, arm weights that strayed to the breast and the pouch, the clothes painted again texel by texel from the
      pictures, relief, tone), `pack.py`. Gear: `paintglb.py`, `gear.py`, `gearfin.py`, `packgear.py`; the cloak `cloakart.py`. Work folder `~/Tools/comfy-gen/afk-stalker-new`.

    - **The face** (`facefin.py`, after finish.py; the coordinator's four checks): the skin painted again texel by texel from the user's front, three-quarter and side pictures, each picture's own soft light first
      brought even (`--shade` 0.68, its drift of hue `--hue` 0.45, highlights held down), brows, eyes and lips only from the front; the vertex normals smoothed over 11 mm and the normal map at 12%.
      Check: `hc.js` / `hsh.py` / `meas.py` in the work folder (flat, neutral and forest light at the pictures' own crops). Flat colour, picture against game: forehead r/g 1.16 / 1.20, cheeks 1.31 and 1.21 /
      1.31 and 1.28; eye to chin over eye spacing 1.65 / 1.59.
    - body3d `HEADW.elfwork`: long ears are not skull, helms sit 1.6 cm lower over the crown braid.
    `tools/afk-heroes/` (A-pose references by FLUX.2 klein edit, TRELLIS.2 at 400k faces, then): `stage1.py` (Blender:
    clean, 1.75 m, centred), `fit.py` (system python: the reference photo fitted to the mesh's front silhouette, then the
    head on its own above the chin, `HEADFIT` 0.26 m, blended in by stage2 under the chin: the elves' heads sat 1.5 cm low),
    `stage2.py` (Blender: the photo projected onto the front (backdrop by a flood from the photo's edge; the face's
    hollows allowed; the face's middle takes the photo whatever the ray found; the head's sides from the nearest projected
    colours), per-channel colour match elsewhere, decimate
    to 30k, unwrap with the head enlarged and the face one front-projected island (its creases tilted up or down too), bake colour / normal / metal with no
    metal on the head), `landmarks.py` + `spec/<key>.json` (joints by hand on a grid image), `stage3.py` (Blender:
    armature by DC3D joint names, heat weights, the surcoat / skirt rule 0.82 hips + 0.18 thigh kept off the hands,
    smoothing, rig.json), `pack.py` (the JS file); `run1/2/3.sh` and `view.sh` wrap them.
  - `fight3d.js` (AFKFight, 2026-12-25): a class's own guard, blows in turn, special, block and flinch, from recorded motion, laid over DC3D's pose in fights only. `ROWS.<cls>` {clip, yaw, blows, special, shield}; no row or no clip file = DC3D's swing.
    `strike()` returns the seconds to the impact; scene3d hangs the hit number, sound and flinch on it, and a foe stands 0.2 nearer to such a hero (`foeX`). Clips `art/motion/fight_<cls>.js`.
    Another class's blows: `tools/afk-motion/README.md`, "A class's blows in a fight" (`blows.py` recipe, `fight.js strips|close|measure|video`). Test `fight-motion` [--tiers=2,5,8,11].
    - Row fields for a new class: `fist: true` (the knuckles lead; the Shieldwarden's hand is turned half round, approved so), `turn` (the weapon's art about its haft: a hammer's face forward), `block` (shield raise x), `near` (true 0.2, or a
      number: how much closer foes stand), `skirt: 1` (a long skirt opens wider over deep steps). `react` also takes `raise` (the lantern lifted, Mending Light) and `breath`; `owns(fig, special)`: its light lands with the blow.
    - Vowblade swing, smash, back, `judge`; Lanternbearer strike, back, sweep, `smite`, Dragon Breath 0.42 s after the first blow lands. Recipes `tools/afk-motion/clips/fight_<cls>.json` take `len` / `weapon` and `body`. Keep the left fist
      0.5 to 1 arm's length from the shoulder, or the arm flips.
    - Casters (Pyromancer hurl, thrust, `cinder`, swat; Hexbinder circle, claw, jab): `casts` are played in turn by `AFKFight.cast(fig, special)` -> seconds to the release (null: DC3D's cast); fx3d.js gathers the fire or the curse for so
      long at the staff's ember or the wand's tip (`fit.weapon.ember`; opts `charge`, `size`, `pull`). `blows` is the strike without mana. `round`: the hand turns about the handle to where the wrist bends least; `clear`: a staff's ends
      stay over the floor.
    - `fight_bow3d.js` (AFKFightBow; a row with `bow: true`: the Stalker): bow, string, arrow and both arms. One line from the corner of the jaw (`ANCHOR`) to the foe rules the shot; the string hand is worked out from the nock, the arrow
      that flies starts where the nocked one lay (`loose`). Clip by `tools/afk-motion/bows.py` (CMU 79_86; shot, step, snap, `aimed`); its channel `bw` says how far each stage is. `CANT` leans the bow so the string clears a chest: look at
      it for a new body. `dodge: true`: she leans off a foe's miss. `hero-body-stalker` switches her own motion off (`AFKFight.off`) to check DC3D's clip.
    - `fight_hands3d.js`: the rows and arms of the Bloodreaver (`fight_reaver`; an axe in both hands, `axeR`) and the Cutpurse (`fight_purse`; a blade in each, `dirk`; `offs` the left hand's blows, over a main blow on the left arm alone).
      The ways of their weapons are drawn by `tools/afk-motion/blades.py`. A row may bring its own `kit`, `layer`, `arm0` / `arm1`, `live`, `hurt` (header of fight3d.js). All eight classes have a row now.
    - `fight_low3d.js` (AFKFightLow, 2026-12-25): against a foe under about 1.24 m (scene3d `lowFoe`, its skin measured once) a melee blow is bent down when it begins (`plan`: knees, hips, chest, fist, weapon, step, a turn to a narrow
      beast), by what this take on this body needs; nothing to set for a new clip or class. With no low foe no channel is touched: keep it so. `MOST` the furthest down, `WAIT` the low guard. Casters and the Stalker are left out. Look:
      `fight.js strips ... --high=1` (without it), `video ... --low=1` (before and after), `gap.js <cls> <zone:foe> [--high] [--dry]`. `fight-motion` checks that a melee class reaches the wolf (12 cm) and nothing is lowered before a man.
    - After a change of a guard or a blow run `node tools/afk-motion/gap.js <cls> bramblewood:0,fen:1,ashdune:1` (cm to the foe's skin). `reaver-chop` and the chop in `hero-body-reaver` check DC3D's fallback chop (`AFKFight.off`).
    - Test: `fight-motion --cls=...` (default warden; 25-50 s a class); a new class needs its line in `FIGHTERS` or `FIGHT_CASTERS`. `tools/afk-motion/gap.js <cls> <zone:foe>,...`: how near a blow comes to the foe. `hands-fight --cls=hex` fails
      on the wand's grip and the open hand in the fall: known, in WEAK_SPOTS.
  - `foe3d.js` (AFKFoe, 2026-12-25): the frame for the mobs' own motion (gait, stance, blows, flinch), laid over DC3D's pose as fight3d.js is for the heroes; the interface is in its header. A kind (`add(name, {is, joints, begin, pose, way,
    strike, react, drop, ...})`) in one of three files; an unknown body, an error or `AFKFoe.off` = DC3D's motion. A kind whose blow carries the figure off its place needs `drop(S)`. A death starts from what was last seen: `fig.fall` lays it over
    DC3D's fall and fades out in `FALL` 0.36 s (`foe.js death` measures and pictures it). Steps are heard as feet land: a kind with
    feet gives `feet(S)` and calls `S.foot()` at each landing (scene3d `onfoot`; sound.js `gait` only says how they sound, and the pace of wings). Test `mob-steps`.
    What is big enters from outside the picture because the camera starts near and draws back with its steps (scene3d `frameOf`, `camUpdate`); no need for a longer or faster walk-in. Test `mob-enter`. A hit is a faint warm tint, never white.
    - `foe_folk3d.js`: two legs, and the Bound Spirit. The heroes' `fight_*` and `walk` clips with `foe_run`, `foe_claw`, `foe_spear` (`tools/afk-motion/folk.py`) on each rig's own lengths. A style is a line in `KIT` or `NAME` (fields at
      `PLAIN`), `byWeapon` picks the blows. A new blow: a take in `clips/foe_claw.json` or `foe_spear.json`, then its name in a `blows` list. Don't raise the step's 1.4 (splits) nor drop `ease` / `elbow` (wrists flip).
      A shin or boot that smears when the knee bends: the model's skin hangs on its hips there (duergar, ogre, frost and hill giant, greater demon); `boots` (with `flap` for a loincloth) gives it to the leg. `stand`, `long`: a broad body on short
      legs stands wide, with little bend.
    - `foe_beast3d.js`: four legs, dragons, the Stalker's companions; no recordings, the gait follows from speed and leg length. A species is a line in `KIND`, a blow a table in `BLOWS` (explained at its top). Feet that twinkle or slip: the stride is cut by the legs' reach (`B.cut`): `low`, `under`, `crawl`. Grey patches in a blow are
      the model's unpainted folds: `bend` below 1. A new big beast: raise `way` until it starts outside the picture.
    - `foe_odd3d.js`: `crawler`, `serpent`, `tentacle`, `fish`, `hopper`, `bird`, `orb`, `lich`; rows `CRAWL`, `SERP`, `TENT`. Snakes: blend headings, never positions, between lying and raised.
    - Look and measure: `node tools/afk-motion/foe.js strips|measure|video OUT zone:foe[,...] [--off=1]` (`e` elite, `r`, `r1` rare); `slidPerMetre` under 0.08 for feet, meaningless for snakes and swimmers. Tests `mob-folk`, `mob-beast`,
      `mob-odd` (20-25 s each).
  - `octopus3d.js` (AFKOctopus, 2026-12-26): the giant octopus, the Kraken, the Thing Below and the drowned god's herald (DC3D kit 'octopus') in one skinned mesh of our own over DC3D's rig, eight arms twice as long as DC3D's
    (foe_odd3d.js `tentacle` still steps and strikes, `r.octo.arm` gives an arm its shape). A look is a line in `LOOKS` (colours by brightness, eyes, scars, lights, parts, the sac's size); a zone that gets one needs its line in scene3d
    `OCTO_ZONE`, a name in `OCTO_NAME` (foe cards: `AFKScene.foePortrait`). Art `art/octopus.js`, made from numbers by `tools/afk-octopus/make.py` (README). No file: DC3D's figure. Test `octopus`.
  - `foeskin3d.js` (AFKFoeSkin, 2026-12-26): a body of our own on DC3D's joints in place of a kit's skin; so far the kit 'mummy': mummy `plain`, royal mummy `royal`, mummy priest `priest`, all in `art/foes/mummy.js` (3.9 MB, loaded
    in their zones). The joints are moved to the body's own places, foe_folk3d.js moves them as before. Ember in the sockets (mr map's R), torn linen and long cloths on swinging bones (`rag`), the dead laid on the ground by their own skin
    (`settle`). No file, or `AFKFoeSkin.off`: DC3D's figure. Another kit: a line in `KIN` and a file of the same form. Foe cards by the octopus's path (scene3d `pictureSkin`). Made by `tools/afk-mummy/` (README). Test `mummy`.
  - `post3d.js` (AFKPost, 2026-12-24): the glow round flames, sparks and spells, soft shadow where things meet, slightly darker edges. scene3d.js draws its frame through `PO.render`; Menu "Glow and soft shadows"
    (localStorage `depthcrawl-afk-picture`, on by default). The scene is drawn into a target three.js takes for the screen (`isXRRenderTarget`): same programs, same colours. Additive light glows (its alpha adds up
    over 1 in the target): a new sunbeam or coloured patch of light needs `AFKPost.beam(material)`, or the wall under it glows. A solid thing that shines by itself glows through `AFKPost.shine(material, k, own?)`
    (2026-12-24; k 0.1-0.6, big bright faces the low end; `own` the GLSL of its light, default its emissive): call it last, after the material's own `onBeforeCompile`, and again on a clone. `AFKPost.lights(object)` does it
    for a ready DC3D piece. Custom blending must not add up alpha (`blendEquationAlpha = MaxEquation`). Test `gear-glow`. The pmndrs `postprocessing` library was tried and dropped (pale walls glowed, 300 KB). Test `picture`.
  - `motion3d.js` (AFKMotion, used by work3d; loaded before it): recorded motion for the people's rig. A clip is
    `afk/art/motion/<name>.js` (`AFKMotionData[name]`, made offline by `tools/afk-motion/retarget.py` from a CC0 clip and a
    recipe; its README says how to add one): keys around the impact at 0, channels free of any skeleton's sizes (pelvis and
    feet in leg lengths, fists from their shoulders in arm lengths, turns from the rest pose). `clip(name)` (script
    injection, null until it has come), `sample`, `body(clip, t, M, vr, life)` (the pose for a body of those lengths, this
    stroke's small differences `vary(clip, stroke)`, a breath and an easing grip between strokes). A trade with `clip` in
    work3d's `TRADES` (woodcutting: `chop`, Quaternius UAL2 `TreeChopping_Loop`) is posed by it (`clipPose`): hips, chest
    and head set, the legs worked out to the clip's planted feet (soles turned flat), the right fist's path and the haft
    from the clip, the right hand sliding up the haft in the wind-up and back down to the left in the strike (the clip's `sl`, `clipGrip`), then `clipHand` (the haft held trailing the right forearm, `LAG` in `clipGrip`, is off: it bent the swing): each elbow's swing about the shoulder-to-fist line is read from a table made once per body and tool (`clipTable`: the stroke sampled at the clip's keys, one smooth looped path chosen by dynamic programming, a generator worked about 4 ms a frame, kept for the session by body, clip and tool (`KEPT`, `tabsOf`); until it is done the figure stays in DC3D's pose and then eases in over 0.3 s, `K2.tk`, and `info().work.table` is true only after that; when the game's clock leaps - a hang, an action cut short - the figure keeps its own time, `K2.pt`, and follows (`follow`) as fast as its arms may turn there, `tab.sp`; late for a whole blow it waits for the next; the chips wait for the bit; and a stroke's small differences are counted rest to rest, `K2.vn`; it also costs an arm inside the trunk, `bodyFit`/`armIn`, `info().work.deep`, and holds the hands further out where the far arm has no way before the chest, `tab.th[2]`), and body3d's `put(..., fix, roll)` takes the elbow as given (a number: the share of the hand's turn) and the forearm's roll from the same table (`tab.rl`, one unbroken looped path: `aimHand`'s own angle leaps where the haft passes the forearm's line; without `fix` body3d runs its old code); corrections: the head of the tool held where it struck while it is in the
    wood (this body's own impact point, which `place()` stands the hero by), the grip drawn in where the second hand could
    not reach, the hips lowered where a leg is short. `AFKMotion.off = true`, `window.__afkOldChop` or `?oldchop` bring the
    trade's old keys back to compare. `info().work.clip`. Test `chop-motion`; `tools/afk-motion/` (`shoot.js`, `sheet.py`,
    `measure.js`: stills, a side-by-side animation and one stroke in numbers, old against new).
    - **Mining, smithing, woodworking, fishing** (2026-12-23) play recorded strokes too: clips `pick`, `hammer`, `saw`, `rod` (v 2: several strokes each, played in turn), made by `tools/afk-motion/retake.py` from
      Carnegie Mellon mocap takes (free, also in a sold game; never sell the motion as data; credit in `afk/art/motion/CREDITS.md`). The trade's own keys stay and say where tool and work meet. A timber lies under the saw
      (`stock` in `TRADES`; not in the house). How to do the other eight, and which take each could use: `tools/afk-motion/README.md`. Look and measure: `tools/afk-motion/trade.js`. Test `trade-motion`.
  - **All but two trades play recorded motion** (2026-12-23): also cooking `ladle`, alchemy `pestle`, tailoring `sew`, jewelcrafting `tap`, leatherworking `slice`, herbalism `reap`. Skinning keeps its kneel (every recorded crouch tried looked worse; its
    beast is turned and moved to the knife before it is shown: `hideAt`), enchanting its keys. A row's `clipAt`, `stir`, `back`, `contact`, `ctrack`, `pole` go with its clip. After a stalled frame the figure follows the clock at a limited speed. Tools: `stall.js`, `start.js`, `tables.js` in `tools/afk-motion`.
  - `walk3d.js` (AFKWalk, 2026-12-25; used by places3d and scene3d): the hero's walk in the 3D places. The way is laid out in footprints (`plan`), planted feet are worked out from them, the rest is recorded
    (`art/motion/walk.js`, CMU 16_15 and 16_21, made by `tools/afk-motion/walkcycle.py`). `STYLE`: small differences by class. `AFKWalk.off` or `window.__afkOldWalk`: the old walk, also when the clip is missing. A place's `floor`
    ('wood' | 'stone' | 'dirt' | fn(P)) is what the steps sound like. A new stand behind furniture needs its `via`. Look and measure: `tools/afk-motion/walk.js strip|video|measure`. body3d's `H.palm` is the palm's place: don't reuse the name.
  - `trees3d.js` (AFKTrees): woodcutting's grove is of the wood that is cut (2026-12-24): 12 species grown from numbers (`SPEC`), their bark, cut wood and leaves in `afk/art/trees/<wood>.js`
    (one loaded at a time), a notch where the axe lands, chips of its colour. Made by `tools/afk-trees/` (README, also for other plants). Test `trees`.
  - `plants3d.js` (AFKPlants): what herbalism picks (2026-12-24): 12 herbs, 12 fibre plants after their icons (`afk/art/plants/<node>.js`), in the field, as a sheaf in the left fist (`hold`), as a bed for any place (`bed`;
    house3d `r.plants`, the Herb Garden's bed he works at). Contexts carry `node`. Made by `tools/afk-plants/` (README). Test `plants`.
  - `quarry3d.js` (AFKQuarry): skinning's 12 lands (`LANDS`, regions `afkHunt1..12`) and animals (`BEASTS`, `afk/art/quarry/skin<t>.js`, one loaded at a time), after the nodes' names and hides (2026-12-24).
    `tools/afk-quarry/pack.py` lays an animal so its skin is at the knife's point (`TIP`). For new ones use a picture of it belly down, legs folded (README). Test `quarry` [--cls=pyro,reaver].
  - `smithy3d.js`: the place `afkSmithy`, a blacksmith's shop of its own (2026-12-24; the anvil stands where work3d has it). `AFKJoinery.mats(K, only)` makes just the surfaces asked for.
  - `finecraft3d.js` (AFKFinecraft): the places `afkLoom`, a tailor's shop, and `afkJeweller`, a jeweller's workshop (2026-12-24; no longer in scenery3d.js). `set(tier | null)`: the tier's cloth and stones.
    Props that are not there on a cold start come in later.
  - `workshops3d.js` (AFKWorkshops): the places `afkWoodshop`, the joiner's shop, and `afkTannery` (2026-12-24); wood, shavings and hides take the tier's colour (`tick`, called by work3d, not in the house). In a trade's
    place ask only for cheap surfaces (wood, housePlaster, houseLeather): houseBoards, houseFlags, houseStone cost about 0.4 s each on a cold page. Test of all shops: `trade-pages`.
  - `mine3d.js` (AFKMine): the place `afkMine`, a mine gallery (2026-12-26; mining no longer borrows Rustgut's). The working face is one skin (`rib`) with the pick's landing point `AT` on its left flank; the pick swings
    through x 0.3-0.67 (scene units) up to 1.3 high there: put nothing in that way. `ORES`, a row a tier: rock, stain, seams, glow, which pieces of ore show (`kind`). `set(tier | null)` changes colours and visible pieces only;
    `chip(tier)` the splinters' colour, `hit(tip, k)` the splinters, dust and sparks of a blow (made with the place). The crystals: `crystal()`, `gemMat()` (one shader, a row a tier in `GEMS`). `skin(y, z)`, `facing()`: the face as work3d
    reads it: a trade's `bite` {hold, out, deep} keeps the head of its tool at most `deep` in it from the impact until it is clear (mining only; the face leans back over the landing point for short heroes: keep that). Code only, no art file (the cart is Rustgut's model). Test `mine`.
  - `coast3d.js` (AFKCoast): the place `afk_saltmarrow`, a shingle beach with a wreck (2026-12-26). Sea, sky, spray, rocks and gulls are functions for any place by the sea (header): the shore is four small functions, in GLSL (`SHORE`,
    or a place's own `o.glsl`) and the same in JS (`edge`, `seaward`, `bed`): change both. Waves have no memory (height, foam, wet mark and spray all follow from the clock). The camera sees only about 4 degrees over the horizon: what is to
    show stays under 1 + 0.07 x its distance. A region may bring its own weather (`hazard`, scenery3d.js). `AFKCoast.CLOCK.add` to look at a moment of a wave. Code only, no art file. Test `coast`.
  - `brine3d.js` (AFKBrine): the place `afk_brinewrack`, a reef top in a storm sea with the treasure fleet's wrecks (2026-12-26). Clock, noise and hand tools are coast3d.js's (`AFKCoast.kit`), sea and sky its own. `phase(p)` says which wave is
    at a place and how far on; `edge`, `bed` and the phase (`lead`) are written in GLSL (`BASE`) and in JS: change both. The top is flat at y 0 where fights are, the water never comes nearer than `HIGH`. `lit()` makes a standard material from a
    few lines of GLSL, hazed like the sea. Ships are lines in `HULLS` (`near`: which side faces us), planks and torn ends the material's; a value handed over per point must be rounded before it is hashed. Lightning: `flash`, one slow glow in the
    cloud, never two within 8 s. Code only, no art file. Test `brine`.
  - `dune3d.js` (AFKDune): the place `afk_ashdune`, grey dunes over a buried road (2026-12-26). Noise, clock and hand tools are coast3d.js's. Dunes are lines in `DUNES` (`near`: finer mesh), a height along the crest and down the wind, so crests stay
    sharp; the first one's slip face lies in its own shade on purpose: the tone pale foes stand out from. Everything stands on `ground(x, z)`; what is added needs its line in `DRIFT` (sand against it); y stays 0 for x -2.3..6, z -1.25..1.5.
    `lit()` is the place's own light in GLSL (sun, sky, light thrown back) with the scene's shadows and point lights; the dunes' shadows are a picture worked out from the land (`shadeMap`). The low sun is `SUN` here and `from` in scene3d's
    `LIGHT` row (a field any place may use): change both. Road, slabs and ripples are drawn in the sand's shader (`slab`; `level`: how high the sand lies). Gusts `gust(t)`, no memory. Code only, no art file. Test `dune`.
  - `ridge3d.js` (AFKRidge): the place `afk_wyrmspine`, a bare rock saddle over a valley full of cloud (2026-12-26); clock, noise and hand tools from `AFKCoast.kit`. The saddle is `ground` / `edge` (y 0 where fights are; x -1.5 to 12 at z -0.9
    to 1.2 stays clear for what walks in). Mountains are lines in `RIDGES`: a sheet hung from a saw-toothed crest (`air` the haze before it, `det` how fine its rock), small and within 125 units, because the camera sees no further than 140 and
    4 degrees over the horizon. Near ones are drawn first (`renderOrder`), the sky last: keep that, or all the hidden rock is shaded too. All rock lies by `BED` and shares two pictures (`rockPix`, `chipPix`), made in a worker each while the place is built (`ahead`; no workers: here, in
    slices): what they call must stand in `SELF`. First opening about 2 s. `reader()` is `vn` that remembers its cell: one a use; relief on a ridge comes
    from those, never from round noise (it looked like popcorn). Pebbles: `fallen(t, i)`. Code only, no art file. Test `ridge`.
  - **Swimmers over dry ground** (2026-12-26): while a foe of scene3d's `SHALLOWS` (by zone and kit: Brinefang; the giant shark and plesiosaurus of Brinewrack) is there, the sea comes in over the fighting ground, 0.18 deep, and runs off when
    another comes. `AFKCoast.flood`: `k` 0..1 how far in, `to` where it goes, `snap`, `at(x, z)` the water's height (the same in GLSL: `FLUID`; change both), `body(i, ...)` what stands in it (foam, wake, seen dim under the surface), `splash`. One
    uniform set for both seas; nothing is drawn of it at `k` 0. scene3d: `flood` (follows from the foe that is there), `wade` (how deep it lies, `fig.breach` its rise in a blow), `stirs`. A new swimmer: a line in `SHALLOWS`; another sea needs
    `shoal`, `flooded`, `FLUID` and `STIR` in its water. What is see-through and stands in the water needs renderOrder 3 while it is in. Test `shallows` (110 s).
  - `sanctum3d.js` (AFKSanctum): the place `afkShrine`, the enchanter's chamber (2026-12-24). `set(tier | null, slot)`: the essence's colour in the cut lines, vials, motes and runestone (colour values only) and the piece on the
    plinth by the recipe's slot (contexts carry `slot`); `hit(tip)`: light runs out through the lines at the impact. `AFKWorkshops.kit` is the frame for a place in a file of its own. Cheap stone: dyed clones of the `plaster` surface.
  - `cookery3d.js` (AFKCookery): the places `afkKitchen`, a cook's kitchen, and `afkStill`, an alchemist's still room (2026-12-24; `afkCamp` is gone). Contexts of both carry `kind` (food, dish; pot, might, guard, swift);
    `set(trade | null, tier, kind)` colours what is worked, `hold` fills the pan or mortar (not in the house). Only here (and on a phone everywhere) the camera counts a short hero's chest (scene3d `cookery()`).
  - scenery3d.js: `K.surface('wood@2')` makes a surface at half size, a quarter of the work.
  - `benchwork3d.js` (AFKBenchWork): the work on three benches, part of the trades' places, in the colours of the recipe's tier: the tailor's cloth and thread, the ring on its mandrel, the hide. The left hand lies on it (`AFKHands.lay`, body3d's `lay`).
  - `work3d.js` (AFKWork, used by scene3d): the hero at work. Per trade (`TRADES`) a motion of keyed poses on the DC3D
    rig (hips, torso, head, legs by IK to planted feet, arms by IK to the tool's grip and an off-hand target; damped
    least squares with joint limits and seeded retries), timed to the rules' gatherStart / craftStart (`cycle(dur)`;
    strike trades land 1-2 blows a cycle, loops stroke n times), blended in and out over 0.12 s; the impact hook gives
    scene3d the tool tip for bursts. The hero stands so the tool meets the place (`STATION`, the ore face, the tree,
    the carcass). Tools in hand (`TOOLS`): the hero's own gathering tool (`state.tools` tier and tempering tint the
    metal) or the craft's tool (tier of the best smithing the hero can do); art from `afk/art/<name>.js`
    (`window.AFKArt[name] = {box, p, n, c, i, grip, len}`, loaded on demand by script injection, a missing file is
    fine: a DC3D weapon of that shape stands in). The art (2026-12-20): 24 image-to-3D pieces (FLUX.2 klein ->
    TRELLIS.2 -> Blender, 3000 tris, vertex colours; scripts in `tools/afk-art/`): every tool but the loupe (came out
    as a cylinder, dropped), apron_smith, apron_cloth, hat_brim, cap_miner (no hood: it failed). A tool may set
    `artLen` / `artGrip` to rescale the art and move the grip. Fishing (2026-12-20, was a harpoon): a 2.2 m rod
    (`afk/art/fishrod.js`: the image-to-3D butt with cord grip and winder reel, the cane shaft, wraps and guides added
    by `tools/afk-art/fishrod.py`; its own copy of the positions bent toward the line each frame, `bd` in the keys; its
    wood tinted by the rod's tier, `woodMat`: Birch pale ... Sunwood gold, Starpine blue),
    cast from the bank (`FISH_STAND`, out of the water's mist and the reeds) to the float's spot (`STATION.fishing`):
    rod back, flick, the float flies and lands with a splash (hook `splash`), bobs and twitches, dips at the bite, the
    strike upward is the impact (at the float), the left hand winds the reel and the float comes back. The line is a
    thin tube (a GL line is lost on the water), the float a lathe; `info().work.fish` {phase hang|fly|wait|reel,
    float, water, at}, `info().work.t` the track time. Rod icons: `harpoon1..12.webp`, in the tier's wood. Hats sit on the top of the head joint's
    own mesh box, square to the head. Work clothes (`CLOTHES`): the look rebuilt with a trade's jerkin or
    robe, trousers, gloves and an art hat / apron; the class weapon, shield, helmet, cape and quiver are put away,
    a worn chest of a fitting family is kept. `info()` (in `scene.info().work`): pose, key, blend, impacts, tip, IK
    error, tool {name, key, tier, temper, art}, clothes.
  - `afk/src/places3d.js` (AFKPlaces): 3D places that are neither fight nor trade. The API is in its header. A place is `AFKPlaces.add(id, {...})`: its still
    shell is a region of scenery3d.js (`place:<id>`, built in slices, shaders compiled before it is shown), what changes goes through `P` (pieces wait for their
    shaders and pictures and are drawn for the first time four a frame). Lamps: any number of `P.lamp`; the four pooled scenery lights go to those nearest
    what the camera looks at, so the light count never changes. The camera keeps a spot's `fit` inside the part of the banner no card covers (`ui.freeRect`, by
    the camera's view offset). scene3d: `setPlace` / `leavePlace`, `homeLook` (the race's work body, nothing in hand), `homePose` ('ease': arms hanging; 'sit':
    on a seat of a given height, the feet on the floor or a footstool; 'walk': the legs worked out so the standing foot stays where it is), `placeBody`. A place's `shadow` narrows the
    shadow camera (house 3.0); `still: true` keeps what it froze (`matrixWorldAutoUpdate` false) from being worked out each frame. A stand may carry `via` (points from the aisle), `seat`, `foot`, `book`, `trade`, `lift`; `P.workAt(trade, point, yaw)`, `P.heroSize()`, `P.hero`, `P.part` (a big shell part drawn from the first frames on, one a frame). ui.js: `PLACE_OF` (a realm page brings `pages[p].place(S)`), `ui.placeData(id)` (plain JSON of the save),
    `placeNav` (arrows). main.js asks for the data three times a second and at once after `ui.placeDirty`.
  - **The house is 13 big rooms, one shown at a time** (2026-12-24, the user: "use the bigger rooms for everything, just make them look like they are in the house"; the row of 4.6 m rooms and `houserooms3d.js`
    are gone). A level changes floor, walls, windows and furniture. A trade without its room built keeps its place in town.
    - `house3d.js`: which room is shown and the way between them. Neighbours are made ahead while the House page is open, others freed. A change: the camera starts at the click, waits for the room (at most 4 s), then a
      soft side wipe (`p.fade` in places3d.js), about 0.6 s. For a `work:` spot the hero is put at the bench, at home they come in by the door. `HOME`: the small motions (warm, carry, rub, pet, hawk, read, count,
      muse, pray), kept in AFKWork.MOTIONS as `home_<name>`. `held`, `bake`. `AFKHouse.list(id, d)` the pieces of a room by key; `info().place.extra` {here, shown, made, ways}.
    - `housekit3d.js` (AFKHouse): the shared shell (timber or stone wing x three finishes) and, in its header, **how a room is written**: `AFKHouse.room(id, {wing, size, step, shell, level, light, view, stand, work, aisle,
      tick, glimpse})`. A room may replace walls: in `walls` call `r.shell(step)`, delete `shell:...` keys from `r.L`, add its own with `{shell: true}`. A piece that changes or moves between levels needs a new key
      (lamps, glows and shades too).
    - **Trades worked at home**: in the room whose `work` names it (hearth cooking; forge smithing, jewelcrafting; workshop woodworking, leatherworking; loom tailoring; still alchemy; garden herbalism; library
      enchanting): main.js `atHome()`, spots `work:<trade>`, the real task's motion, tool and timing. A place's data carries `slot` for enchanting. Test `work-home`.
    - **Town and house share their pieces**: `AFKCookery.KITCHEN` / `.STILL`, `AFKWorkshops.WOODSHOP` / `.TANNERY`, `AFKSmithy`, `AFKFinecraft.TAILOR` / `.JEWELLER`, `AFKSanctum.CHAMBER`, each with `PIECES` (`fn(B)`), `stuffs(...)` (its
      surfaces) and `home(...)` (the worked tier's colours at home). A piece must keep how many of `B.R()`'s numbers it takes, or the town place changes.
    - `house_hearth3d.js` kitchen; `house_larder3d.js` limewashed walls, a cold shelf; `house_armoury3d.js`: `figure()` makes the worn armour from the class's body file on a wooden figure (a new class needs a line in `SIZE`,
      `SKIN`, `HOLD`); `house_forge3d.js` (jewelcrafting in the left corner, `JA`); `house_workshop3d.js`; `house_loom3d.js`; `house_still3d.js` a stone undercroft; `house_library3d.js`: the library and, `TX` 30 m along in
      the same room, the enchanter's tower; `house_shrine3d.js` (its `tick` dims the light).
    - `houseyard3d.js` (`AFKHouse.yard`): what the yards are made of (`yard: true` and its own `walls()`): leaves `art/house_green.js` (`tools/afk-house/green.py`), trees beyond the wall `art/house_far.js`
      (`tools/afk-house/far.js`, then `far.py`). `house_garden3d.js`: herbalism's bed is `BED[0]`. `house_kennel3d.js`: `HOME` an animal's home, `PET` its size and where the hand lies on it.
    - A stand with `seat` and `desk` (the table top's height) sits at a table, hands at the book on it (scene3d `atDesk`; short heroes get a cushion and a footstool). Library: at the desk to level 3, from 4 on in the arm chair by the fire (the user,
      2026-12-25). Two floors or walls at the same height flicker: the floor beyond a yard's door lies at 0.02, the yard's ground at -0.004.
    - `house_trophy3d.js` (AFKHall): `PLACE` which collectible hangs where, `MADE` / `IS` the trophies made in code (`HANDMADE` always; the rest stand in for a missing file); an unfound one is an empty hook, an empty
      plinth. `art/hall/bronzes.js` (18 mounts; the metal's colour is `PATINA`) and `trophies.js` (22), loaded once something is found, made by `tools/afk-bronze/`.
    - `house_vault3d.js`: heaps, stacks and bars by `d.rich`, the treasury behind the open door from level 5.
    - Speed on a quiet PC (warden, level 95, 1600x900): opening the house 1.1 s, a room to the next 0.58 s with no frame over 35 ms, raising a room at worst 167 ms (forge), a trade at home 0.05-0.9 s.
  - `afk/src/joinery3d.js` (AFKJoinery): furniture and small things made in code from boards, turned legs, staves, jars, cloth, in PBR surfaces; one mesh a
    material a piece. `AFKJoinery.mats(K)` in a build, then `maker(T, S, M, seed)`. Usable by any place.
  - scenery3d.js (additions marked): RECIPES houseBoards, housePlaster, houseStone, houseFlags, houseCloth, houseLeather; the manager's `pool`.
  - **Coats of the Exchange** (`pet_ashwolf`, `pet_frosthawk`): shown on the companion in fights and in the kennel (scene3d `COAT`, `coat()`; main.js `coatOf`).
  - work3d.js: `place(trade, station, rot, size, at)`: `at` {x, z} a station of one's own; a trade without a tool is allowed.
  - `afk/src/props3d.js` (AFKProps, no rules, no scene): the furniture of the 3D places. `load(name) -> Promise<Object3D | null>` (a Group
    `prop:<name>` with one mesh; copies share geometry and material; resolves when the maps are decoded, null when there is no file),
    `make(name)` the same at once if loaded, `want([names])`, `info(name) -> {w, h, d, wall, room} | null` (known before loading, from the SIZE block that
    packprop.py writes; a file outside it, the realm's `rl_`, once it is loaded), `names()`, `state(name)`. Metres, +Y up, +Z the front, origin the middle of the
    foot; a wall piece's back is flat at z = 0. Place them in a group scaled 0.86 / 1.75. Geometry, material and maps carry `userData.keep`: never dispose of them.
  - `afk/art/props/<name>.js`: `window.AFKArt.prop_<name>`, the hero gear's format (body3d `piece`) plus `room` and `wall`. Maps: colour up to 2048, normal 1024, mr 512
    (G roughness, B metal, R 1 for iron and steel, 0 for brass, copper and gold; nothing here is tinted). Metalness 0.62 as the heroes' gear.
  - `tools/afk-props/`: `pieces.py` (every piece: size, foot, room, prompt), `params.json` (pick, gear.py and packprop.py numbers), `1_pictures.py`, `2_models.sh`,
    `3_bake.sh` (gear.py, then `packprop.py`; `PACK=1` packs again without Blender), `sheet.js` (each piece beside its picture in the game's lights, a man of 1.75 m
    for size; `--line=a,b,c` a line-up). Pictures, raw models and bakes: `~/Tools/comfy-gen/afk-props` (p, m, g).
  - `afk/src/realm3d.js`: the realm pages' 3D places (places3d.js), driven by plain JSON from realmui.js (`RX.placeOf(page)` -> place and spot,
    `RX.placeData(id, S)` -> its state); no rules, no names or numbers of its own.
    - **market** (Market): a covered street at dusk, six stalls (`STALLS`: which of the bag's groups each one sells, its goods, its awning's dye); the picked item or group moves the camera to its
      stall, brings up its lantern and the others down; a slate beside it shows the item, its price now and its change in 24 h; up to three rivals who are online shop there in work clothes (never two of one class).
    - **guild** (Guild Orders `board`, Daily Tasks `daily`, Exchange `counter`): a sheet an open order (name, filled / wanted, pay; a wax seal when the bag can fill it; its own place on the board until it is
      gone), a heap of what each of the first four orders asks for, a candle a daily task (lit when done, the task on a card under it), the counter with scales and token chest (tokens over it).
    - **warcamp** (War Effort): the hero's faction's camp; four heaps, one a category of the campaign (`ceil(6 x share of the goal)`, 1 to 9 pieces), both factions' banners as high as their progress, the
      faction's strongest rival about at the map table, the faction's mount at the tether once earned; no campaign: no heaps, banners down, fires low. A category's card on the page moves the camera to its heap.
    - **hall**: Realm, Leaderboards `plinths` (the shown board's top three in their own class with gear of their level's tier; the hero in the worn gear, and then not beside the plinths; close together on low steps, the figures fill the banner, names as "2. Maren", no plates; 2026-12-24); Record Book, Item Guide `lectern`;
      Collection `finds`, Titles `firsts`, Achievements `medals`: one big showpiece at a time on a turning pillar (`showcase3d.js`; 2026-12-24, the user could not read the old wall of small things).
    - Stone, earth and plaster are made at load (`stone()`, kept for the page's life); cloths, sheets, plates and signs are drawn on canvases. Lights through `P.lamp` only.
  - `afk/src/showcase3d.js` (AFKShow, 2026-12-24): the pillar of the hall's three showpiece pages. `create`, `set(d)` (`{kind: finds|firsts|medals, at, i, n, win[5]}` from realmui.js `RX.show`), `frame(dt)`, `info()` {at, shown, piece,
    ready, bare, sides}. The shown piece and two either side are made in slices, the rest freed. No words in it: the caption is page text (ui.js `.showcap`, words from `RX.caption`; Leaderboards and Realm have one too). `data-show="<id>"`
    on a row or tile brings its piece up (`RX.showUp`); arrows, keys and a swipe go through `ui.placeStep`. On the Collection page the beasts' portraits are drawn one at a time, never while a piece turns (`restful` in ui.js).
  - `afk/art/hall/grand.js` (18 bronzes, 38 trophies) and `medals.js` (11 emblems), loaded when a page needs them; made by `tools/afk-hall/` (`1_pictures.py` FLUX, `../afk-bronze/2_models.sh` TRELLIS, `3_pack.py` with `2_low.py` in
    Blender, `4_medals.py` presses an emblem's model into a relief; choices in `picks.json`). TRELLIS runs out of video memory on long fur: ask for a short smooth coat. Work folder `~/Tools/comfy-gen/afk-hall`. A new collectible needs a
    piece in `picks.json`, a new achievement category a medal. Fine pieces (2026-12-25: fifteen trophies, `AFKShow.FINE`) have their own colour and normal pictures all round, some metal or a glow: `5_fine.py`, README there; the house's trophy hall
    shows them too (`AFKShow.fine`). Twelve of them lie in `grand2.js` (`TWO` in showcase3d.js), loaded when one of them is shown. Their icons are photographs of the pieces: `6_icons.py`.
  - `afk/art/props/rl_<name>.js`: the realm's own pieces, made by `tools/afk-realm/` (1_pictures.py FLUX prompts and seeds, TRELLIS.2 with `--up 1024 --remesh 1024 --faces 800000 --seed 42`, 3_bake.sh: gear.py, then
    pack.py, which runs the house props' packer with this folder's table `pieces.py`; sheet.js: each piece beside its picture). Work folder `~/Tools/comfy-gen/afk-realm`.
  - `P.figure(..., {hz})`: a bystander moved at most so many times a second (the cloak and hair are the cost: 0.5-1 ms a frame for three).
  - A figure is shown when its body is on and its shaders are linked (`dressed`), at the latest after 6 s.
  - Realm places lay their state out over several frames (`add` in realm3d.js: a place's sync is a generator); `info().ready` waits for it.
  - **First openings without a stall** (2026-12-23): long work is cut up and shares one budget a frame, `busy()` (scene3d: more than 12 ms spent, or the frame came late; places get it as `P.busy`).
    - `AFKPics` (end of props3d.js): `send` decodes a picture off the thread (createImageBitmap) and uploads about 4 ms a frame; `linked` asks for a program's uniforms before the frame that first draws it. Send new pictures through it (`env.send`).
    - body3d's `attach` and `wearCloak` are generators: `fig.slice` steps them 4 ms a frame (`fig.making`), otherwise they run through. A body in the making is not shown and its clip stands still.
    - A change to a prop's material goes in `P.prop`'s `prep` (before its shader is asked for), not `onReady`. A generator place that draws a picture yields after it.
    - `underLook` (scene3d): DC3D's figure under a realistic body has no clothes or hair. props3d unpacks one file a task. The furnishings' wood is painted while the page loads.
  - A place's `ease: true` (all four realm places): the hero and the bodies there stand in the portraits' stance (`bodyOpt.rest`: weapon by the leg, shield low), bodies in work clothes with their arms down (scene3d `homePose` 'ease').
  - Names (`places3d.js` `labels`): whole inside the banner, moved clear of the task card, quest tracker, arrows, note and one another; one whose own point lies behind a card is not shown. `.plabel` has a dark outline.
  - Order cards carry `data-act="osheet"`: hover looks at the sheet (`st8.ordHover`), a click holds it (`st8.ordPin`); the place adds a spot `o<id>` a sheet.
  - A place's figure on a realistic body gets DC3D's figure without armour under it (`placeBody`): 20-40 ms to make instead of 100 and more. Figures are called in one at a time, after the shell; their pictures go to the card one a frame.
  - `sound.js` (AFKSound, 2026-12-23; no rules, no THREE): every sound of the game. **Real recordings only** (the user: "real sounds", no digital beeps): no oscillator, no noise made in code, no synth files.
    `play(name, {pan, gain, rate, delay, peak})`, `ambience(ctx)` (main.js gives the shown place), `foe(v)` -> {fam, mat, gait, rate}, `set({on, master, fx, amb})`, `info()`, `skip(ms)`; the scene's calls
    `swing, bow, cast, foeSwing, hit, foeDeath, step, special, heal, work, fishCast, fishLand`. Hooked in scene3d.js where a thing is seen (`later(blowAt(...))`, work3d's `hooks.impact` / `splash` / `cast`), not where
    the rules' event comes; a whoosh is laid so that its loudest moment is just before the blow (`peak`). Coins and gear put on: main.js `game.act` compares before and after.
    - Nothing exists before the first click or key (no AudioContext, no file). Hidden tab: suspended. A slow frame, an absence, `__afk.advance`: `skip`. At most 16 voices, 6 new ones in 0.1 s, a least gap a sound
      (`GAP`; also catches the impact hook firing twice), never the same take twice running, pitch +-6%, level -22%.
    - Tables: `GAIN` (how loud each sound plays: the clips are all evened to one loudness), `FOES` (name -> voice family, body, gait; elites and rares deeper), `ZONE` / `TRADE` / `PLACE` (a place's beds, several at once,
      each played twice, left and right, from different points of its loop). A new foe, zone, trade or place needs its line: test `sound` asks for it.
    - **Music** (2026-12-24): one recorded piece a mood, played by people, CC0 or public domain (`m_town`, `m_wilds`, `m_delve`; `MUSIC` in sound.js: delve zones, 8 s before it changes, 4 s crossfade, 40-120 s of silence after a piece). It
      follows `ambience()`; times are the audio clock's, so mute and a hidden tab pause it. `build.py <src> --groups=m_town` rewrites single files; other pieces found are in its README. A new delve needs its id in `MUSIC.delves`. Test `music` (45 s).
    - Buses: effects and surroundings into one compressor, then the master. Settings in localStorage `depthcrawl-afk-sound`, a browser's, not a hero's.
  - `afk/art/sound/<group>.js` (`window.AFKArt.sound_<group>`, base64 MP3, 11 MB in all, loaded when needed: `fight`, `hero`, `magic`, `ui`, `f_<foe family>`, `t_<trade>`, `b_<bed>`), `CREDITS.md` (every source,
    author, page, licence: CC0 or public domain only). Made by `tools/afk-sound/` (`sounds.json` the cuts, `build.py`, README.md how to add a sound); sources in `~/Tools/comfy-gen/afk-sound/src`.
  - `ui.js` (AFKUI): the screen in Design "Screen": top bar, nav, task card, guide, pages, log dock, bag column,
    popover, new-game screen (the 8 heroes by faction, portrait, kit), offline summary, Save and Menu modals.
    Each region redraws only when its signature changes; the bars and the task card update every frame.
    `ui.page(name)`, `ui.invTab(name)`, `ui.logTab(name)`, `ui.mobile(name)`, `ui.say(text)`, `ui.st` (the UI's own
    choices). `afk.css`.
  - `mount3d.js` (AFKMount, 2026-12-24): the mount that stands by the hero in all 18 zones and at woodcutting, herbalism, fishing, skinning (`SPOTS`: a place without a line shows none). A mount is a line in `MOUNTS`: a DC3D creature
    (`dc`, `coat`, `tack`, `soft`) or a still prop given bones in code (`still`, `bones`, `weigh`, `glow`); its button on the Collection page comes with the line. Straps and cloth are laid on the skin by rays (`Skin`, `strap`, `cloth`,
    `saddle`). Tack `afk/art/props/mt_<name>.js`, made by `tools/afk-mounts/` (README). `state.settings.mount`: a mount's key, 'none', or absent (the latest earned one that is built); a look only. Twelve
    mounts are in the file; others register from their own with `AFKMount.add(key, line)` and the tools in `AFKMount.kit`. The fields of a line are explained at the top (`coat` / `shade` colours, `smooth` / `shape` / `seam` the
    model's form, `tack`, `live`, `hover`, `off`); two mounts may share a model. Tests `mount`, `mount-all` (every line; `--only=mount` runs both).
  - `mount3d_more.js` (2026-12-24): eight mounts with models of their own (`AFKMount.add`): Tunnel Pony and Ore Mule (one model, two coats), Bone Camel, Clockwork Ram, Fen Strider, Pale Seahorse, Storm Ray and Abyssal Ray
    (one model, two coats). Bones and weights are made in code from where a point lies (`bones`, `weigh`), motion in `live`, tack in `tack`. Art `art/props/mt_land.js`, `mt_vault.js`, `mt_wing.js`, several models a file
    (`AFKProps.from(file, [names])`), made by `tools/afk-mounts/beasts/` (README). Test `mount-more`.
  - `realmui.js` (AFKRealmUI): the v4 realm pages, made by ui.js with its helpers (`AFKRealmUI.create(H)`): `pages`
    {sig, render} per page, `navLevel`, `click` (data-act names mk*, ofill, xbuy, wsend, achcat, lbtab, guideof,
    g*), `input` (typed values kept in `st8.inp` across re-renders; the search boxes filter as you type), `events`
    (toasts and nav marks), `crateModal`. Icon keys beyond bag keys: `nav_<page>`, `tab_general|trade|faction|all`,
    `gtoken`, `warbond`, `crate1..5`, `war_hearth|war_thorn`, `pet_ashwolf|frosthawk`, `x_strap`, `x_hourglass`,
    `title_realm`, `ach_<category>`, `standing`, `faction_<id>`.
  - `main.js`: the loop and saves (see Page).
- `afk/test/`: Node tests for the rules and Playwright browser tests. `node afk/test/rules.test.js` (node:test,
  no npm deps); `node afk/test/early.js [--only full|fight|trade|twice|loops|odds --seeds 2 --to 20 --cls]` (35 s; `--nosinks` no reforging or lessons, `--patient` quests only near their own level, `--only quests` quest work against each band's hours) plays the first 20 levels headless (hours, deaths, coins, quests and the waits between them, rooms, tempering, orders in reach, craft and salvage loops): run it after a change to early rewards or prices; `node afk/test/balance.js [--quick] [--set key=value,...]` prints the balance table;
  `node afk/test/browser.test.js [--only=name,...] [--shots=DIR]` (see Page).

## Page

- Loop (`main.js`): requestAnimationFrame; real dt clamped to 0.25 s, times the time scale, into `AFK.step`; events to
  the scene and the log. A frame of 0.25 - 2 s still steps through the scene; longer is stepped silently; more than
  30 s (a tab back from hidden, or on load from `lastSeen`) runs `AFK.offline` and shows the summary (from 60 s).
  Nothing renders while the tab is hidden.
- **Characters** (2026-12-21, the Menu): up to 8 heroes in one browser. The one being played keeps its save under
  `depthcrawl-afk` as before; the others wait under `depthcrawl-afk-char:<id>` with their own lastSeen (taking one up
  again reloads the page and runs its time away, so an idle hero carries on with its last task, capped as usual). Roster
  `depthcrawl-afk-chars` = `{cur, list [{id, name, cls, people, lvl, seen}], back}` (a save from before joins it on the
  first save). `game.characters / switchTo(id) / createNew() / cancelNew() / deleteChar(id) / reset()` (reset deletes the
  hero being played and takes up the next). Menu: a Characters list (Play, Delete twice), Create new character; the
  new-game screen has Back to my heroes when there are others. Test `characters`.
- Save: localStorage `depthcrawl-afk` = JSON `{v, lastSeen (ms), save: AFK.serialize(state)}`, every 10 s, on
  visibilitychange hidden, pagehide and beforeunload. The realm clock: on load `syncClock(lastSeen)` first, so the
  offline catch-up runs the realm on from where the save left it (and progress made away counts toward the day it
  was checked on), then `syncClock(Date.now())` after the catch-up and at every save. `game.act` runs
  `realmChecks` after each action (achievements and firsts at once). Menu: auto-wear toggle, export/import save text, reset.
- Debug hook `window.__afk`: `state`, `view()`, `scene` (`info()`: figures, region, station, companion, event
  counts, fps), `ui`, `timeScale` (get/set), `advance(s)`, `save()`, `load()`, `newGame(o)`, `awayFor(s)` (moves
  lastSeen back, reloads), `lastOffline`, `setLevel(n)`, `grantGear(tier, rar)` (every slot in the class's own
  weapons and family, rings, amulet, food). `game.foePortrait(zone, def)` draws a foe card's (or a pet's) picture
  with `DC3D.portrait`; `game.portrait(o, size)` the new-game hero (the realistic body through `AFKScene.portrait` when there is one, else DC3D); `game.use(key)` eats / drinks from the bag.
- Browser test: `node afk/test/browser.test.js` opens headed Chromium on the GPU on the left monitor (plus the flags
  that stop a covered window being throttled to 1 fps: without them a window under others crawls and tests time out).
  Covers the new-game screen (8 heroes in two factions, all on the screen, phone), each of the 8 classes
  to a first won fight (companion figures for Stalker and Hexbinder), one zone of each
  band mid-fight with a different class, a tour of the other nine zones' places, an elite, a rare beast (callout,
  task card, log), all 21 nav pages and "!" marks, mining / cooking with the task card, queue chips and Stop, all
  13 trade pages starting a task in their place, the combat page (cards, bands, zone tabs, rare card, roam), the
  guide, log tabs with the v2 events, the bag (rings, groups, popover equip / sell / use), equipment with 10 slots
  and enchants, potion and elixir use, the Hexbinder's abilities, the pet chooser, the collection, hero / merchant
  / records, save/reload, a v1 save and a v4 save of old pairs loading in the page (body, top bar, log line, roster), a 2 h offline summary, fps, 1920x1080 and phone 390x844
  (tasks, alchemy, collection, quests, talents, house, bag, equipment, log). v3 tests: quests (page, focus and
  tracker, the Go button's fight, a quest finishing in a fight with toast and log lines, gather / craft objective
  buttons, a whole line giving a title chosen on the Hero page and shown in the top bar, the nav "!"), talents
  (Shieldwarden and Hexbinder: learn, lock reason, Auto, Reset), tempering (a slot twice, the tool from the mining
  page, the shard's popover, shards on a level-60 foe card), the house (Vault twice: bag 56; Shrine: 14 h badge),
  loadouts (save, rename, apply, auto-switch on a gather task, the missing report, delete), the trade XP bars on
  `tradeXpToNext`, quests in the offline summary, and a hero-look sheet (8 classes at tiers 1, 6, 12). v4 tests
  (`realm-*`, a level-22 hero 2.2 realm days in with the clock stopped): the realm page and rival sort, market
  (sell, buy, list, buy order, cancel, search keeps focus), an order delivered, exchange buy and a crate modal, a war
  turn-in, leaderboard tabs, the title chooser and no "null" on the Hero page, daily progress and done toast, an
  achievement toast and tabs, the record book, the item guide from the bag popover to a source page and its search,
  log General / Trade, the say box and the online list, a 2-day offline summary's realm block, phone market /
  achievements / war / exchange / orders / guide and the log select. Work tests: all 13 trades' poses (tool in hand,
  fight gear away, work clothes, the tool reaching its work; the fight look back after), the hero's own tool tier and
  tempering, a kept hide chest, a Stalker at the anvil, fps at work vs fighting, and the menu's place preview (the
  mine while fighting, another zone on the Combat page with no foe, the fight back after). `hero-body`: a Human
  Shieldwarden wears the warden body in a fight (a hand-weighted vertex stays on the rig's hand through a swing, DC3D's
  meshes on layer 31, fps noted), its set (helm, cape, sword, shield by name; DC3D's weapon and shield on layer 31; the cape
  swinging in an attack) and the base body mining; a Human Shieldwarden with no chest wears the base body with the warden's set;
  a Dwarf Vowblade wears the vow body (its helm, hammer and shield by name, DC3D's on layer 31, the hammer's art at the fist,
  the hit flash) and the dwork body mining with no set; DC3D's figure with `AFKBody.pick` swapped out (no body, no gear, nothing on layer 31); a Wood Elf Stalker wears the stalker body with the bow's art in the left hand (the attack
  clip draws it and the limbs bend), the quiver on the torso through a death fall, the companion beside her, and elfwork
  mining with no set;
  a Tiefling Hexbinder wears the hex body with the wand under the right hand and the grimoire under the left (DC3D's staff
  and tome on layer 31), the cast clip moves the wand, the Bound Spirit shows, the death fall keeps the wand on DC3D's
  weapon frame above the floor and the book in the hand; tfwork mining with no set; a Half-Orc Bloodreaver wears the reaver body with the axe by name in the fist (DC3D's
  battleaxe on layer 31), two-handed (twoHand, chop2, the left fist on the art's haft in idle, walk and chop, the haft clear of the face), the chop moves the axe with both
  hands on it, the hurt tint, the axe on DC3D's weapon frame and near the body through the death fall, orcwork mining with no
  set and DC3D's two-hand flags back; a Halfling
  Cutpurse wears the purse body at its rig height (dcH 0.585) with the dagger and dirk by name in the fists (DC3D's blades on
  layer 31), the attack clip moving both and keeping them at the fists, the hurt tint, both blades sane through the death
  fall, hlwork mining with no set; a Gnome Pyromancer wears the
  pyro body at its rig height (dcH 0.533) with the staff and censer by name (DC3D's staff, its glow sprite and its tome on
  layer 31, the tome let go of), the staff at the fist and the censer hanging below its pivot, the cast clip moving the
  staff, the fight's fireball born at the ember stone, the censer hanging within 0.55 rad of down and never jumping in a cast, never under the floor in three falls, the hurt tint, staff and censer sane
  through the death fall, gnwork mining with no set; a Dragonborn Lanternbearer wears the lantern body at its rig height (dcH 0.929) with the mace and lantern by name
  (DC3D's mace and tome on layer 31, the tome let go of), the mace at the fist, the lantern hanging below its pivot with its
  flame glowing, the attack and cast clips moving the mace and keeping it at the fist, the fight's own Smite and Mending
  Light, the hurt tint, the death fall, dbwork mining with no set; `-portraits`: the new-game rows and big pictures of
  all 8 heroes on their own bodies (`data-body` = the class), the face clear of held gear (`data-face` < 0.05); the greataxe's left-fist check is 0.03 through the whole chop (no allowance behind the hip), and the Stalker's dropped bow comes to rest with its lowest point within 2 cm of the floor. `reaver-chop`: the left fist on the haft through the clip (0.03), the fists and the haft's butt before the body's skin from the blow on, the fist before the hips and the axe's head out before the figure when the blow lands. `work-small`: a Halfling (hlwork) and a Gnome (gnwork) at all 13 trades, every tool reaching
  its work and the travel chest (`step`) only at cooking, and a Dragonborn: both hands within 0.03 through the whole motion, the crest drawn in under its hats.
  `tips`: hover tooltips on a bag material, an equipment slot, a tool, a market row, a gear
  offer, a smithing recipe and a collectible, each starting with the item's name. Screenshots go to `--shots`
  (default `%TEMP%/afk-shots`).
  A missing `models/parts/*_PARTS.js` is noted, not failed. The Gnome (GNM), Tiefling (TFH, TFB, TFL, TFHF, TFX_0-3)
  and Dragonborn (DBN) files were added 2026-12-20 from `build-idle-3d.py depthcrawl.html --parts all --kits none`
  (the Idle branch's tool run on this branch's rs-983 depthcrawl.html; its m3d.js came out byte-identical to ours).

## Rules API

`afk/src/data.js` (window.AFK_DATA: CONST, GEAR, TIERS, ZONES, BANDS, CLASSES, PEOPLES (id, name, race, faction, cls: internal), FACTIONS ({name, line, classes}), PETS, SPIRIT,
TRADES, TOOLS, BASES, FAMILIES, SLOTS, RECIPES, NODES, MATS, FOODS, POTIONS, ELIXIRS, ENCHANTS, COLLECTIBLES, GUIDE,
V1, v3: QUESTS, QUESTLINES, TITLES, TALENTS, TALENT_NODES, TALENT_FX, ROOMS, ROOM_IDS, ROOM_REQ; v4: RIVAL_NAMES,
RIVAL_FAMILIES, RIVAL_KINDS, RIVAL_KIND_IDS, RIVAL_LVL_HOURS, RIVAL_TRADE_HOURS, RIVAL_SHARES, REALM_FIRSTS, REALM_FIRST_IDS,
MARKET_EXCLUDE, ORDER_KINDS, ORDER_DIFF, STANDING, EXCHANGE, UNLOCKS, WAR_CATS, WAR_CAT_IDS, WAR_NAMES, WAR_TRACK, CRATES,
REALM_MOUNTS, DAILY, FEED, TRADE_NOUNS, BOARDS, ACH_CATS, ACHIEVEMENTS, ACH, RECORDS; and helpers tierFor(ilvl),
gearAt(key, ilvl), affixScale(id, ilvl), enchValue(slot, tier), bandGoods(t), temperCost(r), temperToolCost(tool, r),
temperLvlFor(r), temperToolLvlFor(r), roomCost(id, k)) and
`afk/src/rules.js` (window.AFK). State is plain JSON; time enters only as `dt`; RNG (mulberry32) is `state.rng`.

- `newGame({name, cls, seed, pet})` (a `people` passed in is ignored), `step(state, dt) -> events`, `view(state)` (phase, phaseLeft, task, queue, foe {name, roster, extras,
  kit, sizeK, lvl, elite, rare, title, hp, maxHp, zone}, hero {lvl, xp, xpNext, hp, maxHp, mana, maxMana}, faction,
  kindle, ward, curse, pet, buffs, potions, streak, action, coins, food), `heroStats(state)` (also critMult, healMul,
  pet), `offline(state, seconds) -> summary` (as before plus rares, potions {key: n}, collected [key]),
  `serialize` / `deserialize(str)` (v1 saves migrate; throws on a bad save or an unknown class; the people always follows from the class).
- Tasks (current + 3 queued): `setTask`, `queueTask`, `cancelTask(i)`, `clearTasks`; `{type:'fight', zone, foe?
  (index), foeLvl?, elite?: auto|never|only, count?}` | `{type:'gather', node: ore|log|herb|fibre|fish|skin 1..12,
  count?}` | `{type:'craft', recipe, count?}`. They return `{ok, why}`.
- Formulas: `xpToNext(L)` (the hero), `tradeXpToNext(L)` (trades, v3.1), `foeXp(F, elite, rare)`, `foeStats(foe, elite, rare)`, `xpBonus(state)`,
  `tradeCap(state)`, `actionTime(state, trade, lvl)`, `foeDrops(zone|id, foe) -> {kind, coins, goods [{key,
  chance}], gear {chance, ilvl, rarity [5], slots {slot: share}}, ess {key, chance}, collectibles [{key, chance}]}`.
- Gear: `equip(state, id, slot?)` (rings pick ring1/ring2), `unequip(state, slot | 'ring')`, `equipBest`,
  `salvage(id) -> {bars, key, ess, essKey}`, `usable`, `itemStats(it, fam?)`,
  `itemScore(it, state?)`, `itemValue`, `makeItem(state, base, tier, rar, ilvl?)`, `rollGear(state, zone, kind,
  ilvl)`. Items: `{id, base, slot, tier, ilvl, fam, rar, name, aff}`.
- Other: `useItem(state, key)` (food, potion or elixir; why: none|full health|level|stronger active|cannot use), `setPet(state, fam)`
  (Stalker only), guide as before (`guideView`, `guideHide`, `guideCount`).
- State v2 adds: `faction`, `pet {fam, tamed}` (Stalker) or null, `hero.buffs {might|guard|swift: {key, v,
  until}}`, `gear.ring1/ring2/neck`, 13 `trades`, 5 `tools` (pick, axe, sickle, harpoon (the fishing rod), knife), `ench {slot: {tier,
  stat}}`, `collection {key: {n, first}}`, `stats.rares/rareKills/potions/collected`, `migratedFrom`.
- Migration v1 -> v2 (`migrate`): items get ilvl (= tier level, same stats) and fam; the new slots, trades, tools,
  buffs, ench, collection, stats are filled; hero XP is trimmed to below the new level's need; a Stalker gets the
  wolf; v1 ids (zones, nodes ore1-5/fish1-5, recipes, bases, peoples, classes) all still exist.
- Events add: swing {hand: main|off|shot|pet|spirit|breath}; special {name: ... |Smite|Judgement|Sundering
  Blow|Withering Hex|Dragon Breath}; cast {hex}; dot {name, amount, heal}; heal {source: Mending Light|Vow of
  Mercy, amount}; buff {kind, key, v, until}; ward {amount}; hit {ward} (soaked); sunder; drink {pot, amount}; buffEnd {kind}; collect {key,
  first}; loot {rare, ess, goodsList, collect}; craft {kept, n}; gather {gem}. `state.log` keeps the last 100 lines.
- **v3 API** (all return `{ok, why}` where they act):
  - Quests: `questView(state) -> {zones [{zone, name, line, title, titleName, done, reward, quests [{id, n, title,
    text, lvl, state: locked|active|done, focus, unlockAt, objectives [{kind, text, have, need, done, foe, key}],
    reward {coins, xp, item {slot, rar, ilvl, tier}, mark}}]}], active [quest], available [first quests of zones not
    reached], done [id], titles [id], title, focus}`, `questReward(id)`, `lineReward(zone)`, `setQuestFocus(state,
    id|null)`, `setTitle(state, id|null)` (why: not open | not earned), `questTick(state, events)`.
  - Talents: `talentView(state) -> {points, spent, free, fromLevels, fromQuests, nextAt, resetCost, resets, effects,
    branches [{id, name, spent, nodes [{id, name, text, key, v, depth, rank, ranks, need, can, why}]}]}`,
    `learnTalent(state, id)` (why: unknown|class|max|points|locked), `resetTalents(state)` (why: nothing|coins),
    `talentAuto(state)`, `respecCost`, `talentPoints`, `levelTalentPoints(L)`, `talentFx`, `validBuild(state, ranks)`.
  - Tempering: `temperView(state) -> {unlocked, lvl, slots [{slot, rank, max, pct, hp, item, next {rank, lvl, tier,
    coins, ins}, can, why, wyrd}], tools [{tool, name, rank, max, speed, next, can, why}]}`, `temper(state,
    slot|tool)` (why: unknown|max|level|coins|materials); aliases `honeView`, `hone`.
  - House: `houseView(state) -> {unlocked, lvl, effects, bagSize, offlineCap, rooms [{id, name, text, level, max, fx,
    perLevel, next {level, req, tier, coins, ins}, can, why}]}`, `buildRoom(state, id)` (why: unknown|max|level|
    coins|materials), `houseFx`, `bagSize`, `offlineCap`, `heroXpMul`.
  - Loadouts: `saveLoadout(state, name, i?)` (why: full), `applyLoadout(state, i) -> {ok, i, name, equipped
    [slot], missing [{slot, id, why}], talents true|'invalid'|null, pet}`, `deleteLoadout(state, i)`,
    `setAutoLoadout(state, kind, i|null)`, `loadoutView(state) -> {max, current, auto, list [{i, name, slots,
    missing, talents, pet, worn}]}`.
  - heroStats adds `foodMul`, `tal` (talent effects), `house` (house effects). New bag keys: `wyrd` (Wyrdstone
    Shard), `mark` (Mason's Mark), both kind 'goods'.
  - Events add: questOpen {id, zone, title}, questProgress {id, zone, progress}, questDone {id, zone, title, coins,
    xp, item, mark}, questlineDone {zone, name, title, titleName, coins, xp, marks, talent}, loadout {i, name, auto,
    kind, equipped, missing}. The offline summary adds `quests [{id, title, zone, coins, xp}]`, `questlines [{zone,
    name, titleName}]`.
  - State v3 adds `quests {active, done, lines, focus}`, `titles`, `title`, `talents {ranks, resets, bonus}`,
    `temper {slot: rank}`, `temperTools {tool: rank}`, `house {room: level}`, `loadouts`, `autoLoadout {fight,
    gather, craft}`, `curLoadout`, `stats.quests/questlines`. Migration v2 -> v3 adds them empty (no points
    spent; the level's points are free to spend), opens each reached zone's first quest, `migratedFrom: 2`.
- **v4 API** (the realm; actions return `{ok, why}`):
  - Clock and realm: `syncClock(state, nowMs, tzMin)` (the page should call it on load, after offline and every save;
    tzMin = `new Date().getTimezoneOffset()`), `realmView(state) -> {t, day, active, feedN, rivals, war, orders, gtoken,
    warbond, firsts, standing}`, `realmFeed(state, 'all'|'general'|'trade'|'faction'|'story', n?) -> [{t, ch, msg, who,
    kind}]`, `realmSay(state, text)` (why: empty), `heroesActive(state) -> {count, hour, named [name]}`, `rivalsView(state)
    -> [{id, name, people, cls, faction, kind, kindName, lvl, fav [{trade, lvl}], rares, coll, lines, ach, online}]`,
    `realmChecks(state) -> events` (realm firsts, achievements, milestones now; call after an action for instant
    feedback), `realmAdvance(state, dt, events, offline)` (used by step / offline).
  - Market: `marketView(state) -> {fee, open, max, listings, buys, gear, offers [{i, item, price}], offersIn, hist,
    items [{key, name, kind, tier, price, bid, ask, change (24 h), have, vendor}]}`, `marketView(state, key) -> {key, name,
    price, bid, ask, depth, fee, vendor, have, book {asks, bids [{price, n}] x5}, recent [{t, side, n, price, you?}],
    history [{t, price}] (24 h), listings, buys}`, `marketPrice(state, key, t?)`, `marketSell(state, key, n?)` (why:
    unknown|none) `-> {n, coins, price, fee}`, `marketBuy(state, key, n)` (why: unknown|none|coins) `-> {n, cost, price}`,
    `marketList(state, key, n, price)` (why: unknown|none|price|full), `marketOrder(state, key, n, price)` (why: ...|coins),
    `marketCancel(state, id)`, `marketListGear(state, itemId, price) -> {id, fair, sellAt}` (why: no item|price|full),
    `marketBuyGear(state, i)` (why: unknown|coins|bag full), `marketFee`, `marketKeys`, `marketDepth`.
  - Guild orders: `orderView(state) -> {board [{id, key, name, n, filled, have, left, tier, diff, hard, coins, tokens,
    standing, ends}], slots, nextRefresh, standing {pts, level, name, next, perks}, tokens}`, `fillOrder(state, id, n?)
    -> {given, done, coins, tokens, standing, events}` (why: unknown|none), `standingLevel(pts)`.
  - Exchange: `exchangeView(state) -> {week, resetsIn, gtoken, warbond, items [{id, name, text, cur, cost, stock, left, once,
    lvl, give {key, n}, title, unlock, can, why}]}`, `exchangeBuy(state, id)` (why: unknown|level|owned|sold out|max|
    tokens|warbonds) `-> {got, bag, offlineCap, title, unlock, crate}`, `openCrate(state, grade, seed)`.
  - War: `warView(state) -> {active, faction, next, nextIn, history, bestTier, mounts, mount, warbonds, name, start, end,
    left, cats [{id, name, kinds, goal {f}, total {f}, pct {f}, mine}], progress {f}, leading, you {points, tier, bonds, U,
    next, track [{tier, need, crate, crateName, got}]}, wanted [bag keys]}`, `warTurnIn(state, key, n?) -> {n, points, cat,
    bonds, crates, tier, events}` (why: no campaign|not wanted|none).
  - `leaderboard(state, board) -> {board, name, top [{rank, name, people, cls, faction, value, you}] x10, you {rank, value},
    total}` (boards `D.BOARDS`); `titlesView(state) -> {firsts [{id, name, text, title, holder {who, name, t}, you, open,
    meets}], titles, title}`; `dailyView(state) -> {day, streak, best, allDone, resetsIn, streakBonus, tasks [{id, text,
    have, need, done, coins, tokens}]}`, `dayKey`; `achView(state) -> {points, total, done, of, cats [{id, name, done, of,
    points, list [{id, name, text, pts, title, titleName, done, when, wall, have, need}]}]}`, `achPoints`, `achHave`;
    `recordView(state) -> {records [{id, name, unit, lower, live, best {v, t, wall, what?}}], timeline [{t, wall, kind,
    text}] (newest first), firsts}`; `itemGuide(key) -> {key, name, kind, tier, value, text, from {drops, recipes, nodes,
    salvage, exchange, crates, quests, market, gear}, uses {recipes, temper, tools, house, orders, war, quests, use,
    exchange}}` (null for an unknown key).
  - Events add: feed {ch, msg, who, kind}, marketSale {id, key, n, coins, left}, marketBought {id, key, n, left},
    marketGearSold {id, item, coins}, marketExpired {id, key|item, n, refund?}, orderNew / orderExpired {id, key, n},
    orderDone {id, key, n, coins, tokens, standing}, standing {level, name}, warStart {name, cats, end}, warTier {tier,
    crate}, warEnd {name, won, faction, tier, mount}, realmFirst {id, name, title, who, you}, dailyDone {id, text, coins,
    tokens}, dailyAll {streak, tokens}, achievement {id, name, pts, title, titleName}, milestone {id, text}. The offline
    summary adds `realm {seconds, feed, milestones, marketSold {key: n}, marketCoins, bought {key: n}, gearSold, gearCoins,
    expired, ordersNew, ordersExpired, war [{name, won, faction, tier, mount}], warStarted [name], firsts [{id, name,
    title, who, you}], achievements [{id, name, pts}], daily [{id, text}], dailyAll, standing}` and `realmEvents`.
  - State v4 adds `realm {seed, t, tick, wall, tz, feed, feedN, market {p, pt, listings, buys, gear, offers, offersAt,
    hist, nextId}, orders {board, serial, standing}, exch {week, bought}, owned, bagPlus, offlineH, unlocks, mounts, war
    {cur, last, history, bestTier}, firsts, daily {day, tasks, streak, best, allPaid}, hour}`, `ach`, `records {best,
    timeline, marks}`, stats `ordersFilled, marketSold, marketBought, exchangeBought, warTurnIns, warPoints, warWins,
    dailyDone, zoneKills {zone: n}`; bag keys `gtoken` (Guild Token), `warbond` (Warbond), kind goods, value 0.
    `bagSize` adds `realm.bagPlus`, `offlineCap` adds `realm.offlineH` hours. Realm-first, exchange and achievement
    titles are in `D.TITLES` with `zone: null, realm: true, from: first|exchange|achievement` and go into
    `state.titles` (the Hero page's chooser shows where each came from).
  - Migration v3 -> v4 (`migrate`): `addV4` starts the realm at realm time = the save's game clock (rivals as old as
    the hero; tick there, no history replayed), fills a board of orders, the day's tasks, gear offers; new stats 0,
    no achievements, records or tokens (achievements already earned unlock at the first realm minute). Nothing old
    changes. `migratedFrom: 3`.
  - Migration v4 -> v5: `people` and `faction` become the class's; everything else is kept (gear, trades, realm, mounts, war points, tier and warbonds: what
    was sent counts for the new faction). HP and mana are held to the new most; when the race really changed the log says so once. Any older save or
    save text with any pair loads the same way; main.js `roster()` puts the waiting heroes' entries right. `migratedFrom: 4`.
- **UI follow-up**: the realm pages got their 3D places 2026-12-22; the Exchange's mounts and wolf coats are kept (`realm.owned`); the coats show in fights and in the kennel (2026-12-22).
- **Later**: the quest tracker could also list a second quest.
- Icons are complete (2026-12-22): every bag key, gear base, tool and collectible, and all a session asks for on the 31 pages (`ui.iconKeys()`), has a picture. Worn gear, rings, amulets and tools have one a tier;
  only the elixirs share (6-7, 8-9, 10-12: `lookOf`).

Code and patterns to borrow (read only): Depthcrawl Heroes in `~/depthcrawl-heroes`. (Depthcrawl Idle, which AFK's
scenery3d.js and fx3d.js came from, is retired and its branch deleted.)

## Working rules (the user's standing preferences)

- Plan in the main session; hand bigger changes to `builder` subagents with a full brief, run independent work in
  parallel with a model suited to each job (agents with `isolation: "worktree"` start on a wrong base: tell them
  to `git fetch origin && git reset --hard origin/claude/depthcrawl-afk` first, give them disjoint files, and
  cherry-pick their commits here), and review each result (diff, tests, screenshots) before calling it done.
- Looks: modern and realistic, no cartoon style; reuse the good Depthcrawl models; new models by image-to-3D
  (ComfyUI + FLUX + TRELLIS in `~/Tools`), never primitive blobs. Stop ComfyUI right after use.
- Don't limit looks or physics for phone speed.
- Show screenshots to the user by opening (Reading) them.
- Weak spots: every known one is listed in `afk/WEAK_SPOTS.md`; add what you find. Fix them only when the user says (AFK only while Depthcrawl is on hold).
- Line endings: files are LF in git; in the working tree most are LF now too (core.autocrlf is on, so a fresh checkout gives CRLF): keep whatever a file has. Edit with the Edit tool or Python that keeps
  line endings; never `sed -i` in Git Bash. Check `git diff --stat` before committing.

## Phone link

- The user's private page of the game (2026-12-23): <https://claude.ai/artifact/RL4sVVGaPvaCRtea1tbQP2>, artifact slug `c504d843-0c80-4e3e-bd4a-c4c05a880079`. Always the same slug; saves live in the phone's browser.
- **An artifact version holds at most 256 MB** (268.4 million bytes) **and 512 files**: build.py packs everything in `art/`, `models/` and the icons without loss (needs `node`; dense.js, `unpack.js` in the page), joins the town's
  shops (`src/townpack.js`) and the house (`src/housepack.js`) and the foes' scripts (`src/foepack.js`; `JOIN`: a change in any of those files means sending its pack), leaves out what no code asks for (`UNUSED`), prints the size a folder and fails over the limits.
  Always send files from <outdir>, not from `afk/`.
- build.py joins `art/motion/` into `fights.js` and `trades.js` (motion3d.js in the copy asks for those).
- **The link is bigger than the build says** (2026-12-26: build 242 MB, link about 263 of 268.4 million bytes): files sent before 2026-12-24 lie there in an older, looser format (`~`; `unpack.js` reads both).
  Before a release add `list_files`' sizes; when it would not fit, send some of the old ones again from <outdir>. Sent anew so far: `art/props`, `models/parts`, `src`, `art/quarry`, `art/trees` and 14 of `art/heroes`;
  left: the other heroes (15 MB to gain), `models` (4), sound (1.6). 509 of 512 files are used (2026-12-26, with the mummies: link 266.2 million bytes).
- `build.py <outdir> --sent ~/Tools/afk-phone/manifest.json`: `batches.json` beside <outdir> lists only what changed since the last release, and what to remove; copy the new `manifest.json` there after each release.
- `node tools/afk-phone/check.js <outdir>` (15 s) before sending. `time.js <old> <new> [--phone]` compares loading; `time.js <outdir> --serve` with `browser.test.js --url=...` tests the copy (`icons-gear` and `props` fail there by design).
- `python tools/afk-phone/build.py <outdir>` makes the hosted copy (icons in three script packs, no Download button). Only `index.html`, `src/iconpack*.js` and `src/iconshim.js` differ from `afk/`; publish just the files that
  changed (publish_files keeps the rest; at most 64 MB and 256 files a call; new icons: all packs again).

## Testing

- Run only the tests that touch the change (`--only=name,...`), once on the final files; no full runs unless the user asks (the user, 2026-12-22).
- **Gear for fights never runs trade tests** (the user, 2026-12-23): `hands-fight` [--cls=lantern,purse --tiers=2,8,11], not `hands-work`, `gear-small` or `work-*`.
- `hands` is two tests: `hands-fight`: every class's hold in a fight (8), through a blow and let go in the death fall; `hands-work`: the 13 trades of a Half-Orc, Halfling, Dragonborn and Gnome: the posed
  finger skin's ends against the held thing (off its middle line, how far round it from the knuckle, how deep in it), the empty hand at ease; an unread hand is
  told in the notes. `work-small`: a step at the seven bench trades. `reaver-chop`: fists under 0.01 and haft under 0.02 behind the body's front. `hero-body`: weapon in the fist is now measured from the closed fist's middle to the handle's own line, 0.03 (was wrist to art origin, 0.12).
- the Stalker's nocked arrow is the set's own and keeps its length through the draw; the cloak in a fight with the hood down, up by the switch, up with the head slot empty, kept through a reload, down again; none at
  work; the warden's helm hidden and shown by the switch, no switch with the slot empty.
- `hero-body` is nine parts (`hero-body-warden, -vow, -stalker, -hex, -reaver, -purse, -pyro, -lantern, -portraits`; `--only=hero-body` runs all), each on its own page state: run them at the same time in processes of their own,
  four at a time (all nine with class-stalker and gear-small: about 80 s). A check that waits a fixed time for something that fades must stop the clock (`tintOf`).
- `house3d`: closed below 10; open at the hearth with the hero in work clothes and empty hands; arrows, key, hover, click; Build brings pieces; every level of every
  room names something new; finds, worn gear, the hound; back to the fight with nothing left in the scene and the same light count.
- `sound` (about 45 s; the tests' browser is started muted, the player runs the same): nothing before a gesture; whooshes, blows and deaths of a melee, a bow and a caster class against the picture's time; one sound a
  blow of the pick; every foe, trade and place has its files, all decode, none clips; mute, sliders, reload; an absence and a hidden tab silent; the button on a phone.
- `walk` (20-40 s): foot slide, joint leaps, soles, legs, arrival and steps heard for four bodies; the old walk as fallback. After a change to walk3d.js run `work-home` too.
- Test `props`: every file loads, its box is what info() says, it stands on the ground (a wall piece's back at z = 0), copies share geometry and material, at most 16000 triangles.
- `realm3d-market`, `realm3d-guild`, `realm3d-warcamp`, `realm3d-hall`: each place on its pages, its state followed (another item; an order ready and delivered, a daily done; goods sent, the campaign won; another board, a
  realm first, two finds), and back to the fight with nothing left in the scene, as many lights as before, a frame no slower than 1 / 0.8 of the Bramblewood fight's (measured without the screen's rhythm).
- `realm3d-hall` also: an unclaimed shield and the hero claiming it, the newest find, a step by arrow and key (under 1.5 s, no frame over 120 ms), one not found, the last earned medal, a category tab; `capRead` checks the caption's size
  and that it is whole and under no card. `phone` checks every entry's words and a swipe.
- Playwright and its browsers are in `~/c0nan666/tools/tests/node_modules`: require it from there
  (`require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright')`), don't reinstall.
- Run browser tests headed on the GPU, on the user's left monitor: Chromium args
  `['--ignore-gpu-blocklist', '--window-position=-1608,228']`. Software rendering only where there is no GPU.
- `python3` is not on PATH on this PC (use `python` or `py`). `gh` is not installed.
- The page works from file:// (DC3D loads its model files by script injection); serve over http if needed.
