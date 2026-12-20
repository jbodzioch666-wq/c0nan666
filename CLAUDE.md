# Depthcrawl AFK

A new game built from Depthcrawl's assets, in `afk/`. Started 2026-12-20. The concept below was agreed with the
user on 2026-12-20 (single-player, 3D fights, core slice first, own class kits); the numbers are first tuning.

The game is original: its own names, rules, text and look. Ideas may come from the genre (idle / AFK RPGs, e.g.
the World of AFK notes the user brought up), but don't copy any existing game's names, content, art or text.

## Design

An idle RPG in the browser, single-player, no server. Pick a people and a class, choose a task (fight in a zone,
gather, craft), close the tab, come back to the results. Fights play out in a 3D scene with the Depthcrawl
models; panels around it show the hero, gear, trades, zones and a log. World of AFK publishes no formulas (only perk
modifiers), so every formula here is our own. Keep the rules deterministic (seeded RNG), so a fight, an hour online
and an offline catch-up are the same maths and can be tested headless.

### Scope

The full game (rules and data, v2, 2026-12-20): 8 classes, 8 peoples in 2 factions, 13 trades, 18 zones to level
100, 12 material tiers, 10 gear slots, drop tables, rare beasts, collectibles, potions and elixirs, enchants, offline
for all of it, save v2 with a v1 migration; the page shows all of it (2026-12-20). v3 (2026-12-20, rules and
page): zone questlines, talents, tempering (slot ranks), the house, loadouts; save v3 with a v2 migration. Not built yet: a simulated realm, achievements.

### Stats and formulas

Tuned 2026-12-20 by `afk/test/balance.js`; every number is in `CONST` / `GEAR` in `afk/src/data.js`.

- Level 1..100. XP to the next level `round(28 L^2.33 + 100 + 4 max(0, L-20)^3)` (fitted with `balance.js
  --xpfit` to the hour targets for a hero using all the v3 systems; v2 was `24 L^2.33 + 100 + 0.5 (L-20)^3`).
  Trades have their own gentler curve (v3.1) `round(24.5 L^2.33 + 100 + 1.25 max(0, L-20)^3)` (`tradeXpToNext`,
  CONST txA/txP/txB/txC/txL/txQ, fitted with `balance.js --tradefit`; trade levels kept on load, XP within the level
  clamped to the new need). XP from a foe of level F `8 + 5F`, x3 elite, x6 rare; scaled down by the level gap
  `clamp(1 - 0.1(L - F - 2), 0.2, 1.2)` when L > F + 2; x `xpBonus` (+0.05% per trade level above 1, summed over
  all 13 trades: the brief's 0.2% gave +30% at 100 and broke the curve).
- Hero base: HP `50 + 14L`, power `3.4 + 1.6L`, scaled by class and people; mana for casters `40 + 6L`, +4% of max a
  second in a fight, full after each rest. Out of a fight HP and mana come back 2% a second.
- Class damage multiplier (hidden knob on all the hero's damage, set so kits are even): Shieldwarden 1.41,
  Cutpurse 1.00, Pyromancer 1.045, Stalker 0.69 (its beast does the rest), Lanternbearer 1.29, Vowblade 1.36,
  Bloodreaver 1.06, Hexbinder 0.955. Two-handers hit x1.30.
- Swing: weapon roll + power x interval / 2.5; interval / (1 + haste). Daggers 1.7 s, wands 2.0, swords and maces
  2.4, bows and warhammers 2.6, staves 2.8, greataxes 3.2.
- Hit `clamp(0.90 + 0.02(level gap) + accuracy - evasion, 0.50, 0.98)`; crit 5% + gear + perks, x1.6; block 30%;
  armour reduction `A / (A + 40 + 12 x attacker level)`, max 75%.
- Foe of level F: HP `60 + 12F + 1.2F^2`, damage `[2 + 1.5F, 4 + 2.2F] x 0.65 x interval / 2.5`, armour `5F`,
  interval by size (2.0 to 3.0 s). Elites (zone top + 1) x3.6 HP, x2 damage, x3 XP and coins. Rares x2.2 HP, x1.15
  damage, x6 XP, x8 coins.
- A zone task picks a foe at the hero's level clamped to the zone (20% one below, 20% one above), the elite 5% of
  the time from the zone's top level, a rare beast 0.5% of the time once the hero is within 4 levels of it (not
  when the task fixes a foe or a level). Task options: `foe` (index), `foeLvl`, `elite: auto|never|only`.
- Fight: walk-in 2.5 s; food below 35% HP (5 s apart), potions below 45% (12 s apart, before food); loot 0.8 s,
  rest 3 s (25% HP back), then food below 60%. Defeat: 15 s recovery, streak resets.
- Offline: up to 12 h (+2 h a Shrine level, up to 24 h). Fight: 10-minute samples on a copy, extrapolated over up to 20-minute stretches; a stretch
  also ends at a level-up (no XP granted at an old level's rate), at an elixir's end, and when food or potions
  would run out. Rare beasts and collectibles are rolled kill by kill with the save's RNG; gear drops too. Short
  stretches (< 10 min) are played out exactly; gathering and crafting always are. Live and offline agree within
  10% over 2 h for every class (tested; tests switch auto-equip off, gear luck otherwise swamps the 10%).

### Classes (look from DC3D.hero; `canPlay(cls, people)`)

- **Shieldwarden** (Fighter, sword + shield, plate): HP x1.20, takes 12% less; every 4th swing Shield Slam x1.8
  that staggers; blocks. All peoples.
- **Cutpurse** (Rogue, dagger + dirk, leather): +12% crit; Twin Knives (off-hand on its own 1.7 s rhythm, 40%);
  first strike crits; every 3rd hit bleeds. Not Dragonborn.
- **Pyromancer** (Wizard, staff + censer, cloth): HP x0.90; 8-mana casts; Kindling +6%/cast (5); every 5th cast
  Cinderfall x2.4; Mana Veil. All peoples.
- **Stalker** (Ranger, bow + quiver, leather): +10% haste, +6% evasion; 2 free shots; every 4th Aimed Shot x2,
  never misses; a **companion beast** (30% of the hero's swing, own rhythm): wolf 2.0 s, hawk 1.5 s (+accuracy),
  panther 1.8 s (+crit), bear 2.8 s (staggers). `setPet(state, fam)`. Not Gnome.
- **Lanternbearer** (Cleric, mace + holy relic, plate, caster): HP x1.15, takes 8% less; every 3rd swing Smite x1.6,
  never misses; Mending Light: below half health a quarter of the mana heals 20% of health (8 s apart). Not Tiefling.
- **Vowblade** (Paladin, warhammer + shield, plate): Vow of Mercy heals 8% of damage dealt; Aegis: once a fight,
  below 40% health, a ward soaks 25% of health; every 5th swing Judgement x2.2; blocks. Human, Dwarf, Halfling,
  Half-Orc, Dragonborn.
- **Bloodreaver** (Barbarian, greataxe two-handed, leather): HP x1.15; Blood Rage up to +50% damage as health
  falls; every 3rd swing Sundering Blow x1.5 and -30% foe armour for the fight. Not Gnome or Halfling.
- **Hexbinder** (Warlock, wand + grimoire, cloth, caster): HP x0.90; 6-mana casts lay a Withering Hex (25% more
  over 5 s, ticks a second apart); Soul Siphon heals 30% of hex damage; a **Bound Spirit** strikes every 3 s for
  35%, never misses. Not Dwarf or Halfling.

### Peoples and factions (look race from DC3D.hero)

- **The Hearthward Compact**: **Human** (+4% HP and power; merchants pay 10% more), **Dwarf** (+5% block; 8% second
  ore), **Gnome** (crits x1.8; crafting 8% faster), **Halfling** (+3% crit, food and potions heal 25% more; burns
  food half as often).
- **The Thornmarch Covenant**: **Half-Orc** (below 30% HP +15% power, rests back 40%; 8% second hide), **Wood Elf**
  (+5% evasion; 8% second herb or fibre), **Tiefling** (+4% damage; 10% second potion or elixir), **Dragonborn**
  (Dragon Breath after the first strike of a fight, 30% of a strike, never misses; 8% chance smithing and
  jewelcrafting keep their materials).

### Trades

- Gathering (tool): **Mining** (pickaxe; 5% gem), **Woodcutting** (axe), **Herbalism** (sickle; herbs and fibre),
  **Fishing** (harpoon, made by woodworking), **Skinning** (knife). Crafting: **Smithing** (bars, swords, daggers,
  maces, warhammers, greataxes, dirks, censers, relics, plate, picks, axes, sickles, knives), **Woodworking**
  (planks, bows, staves, wands, shields, harpoons), **Leatherworking** (leather, leather armour, quivers),
  **Tailoring** (cloth, cloth armour, grimoires), **Alchemy** (healing draughts, elixirs: need a zone good),
  **Cooking** (fish to food; herbed dishes heal x1.5), **Enchanting** (essences into a gear slot: `state.ench[slot]`,
  half a Fine affix of the tier, kept through gear changes), **Jewelcrafting** (rings, amulets).
- 12 tiers at levels 1, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90: ore Copper, Iron, Blacksteel, Moonsilver,
  Dragonglass, Stormsilver, Duskgold, Sunsteel, Voidiron, Starmetal, Aetherite, Worldheart (fish Minnow ... Heartfin;
  logs, herbs, fibre, hides, leathers, gems, essences each have their own names). 72 nodes, 672 recipes.
- Action 3 s (gather) or 4 s (craft), x0.9 per tool tier, +1% per trade level over the recipe's, +0.5% per hero
  level above 20. Trade XP: gather `0.2(8 + 5 x node lvl)`, craft `0.2(8 + 5 x recipe lvl)(1 + inputs)`.
- **Trade cap**: hero level + 15 below hero level 10, then + 30 (max 100). At the cap XP stops with a full bar.
- Food heals by tier (40 at 1 ... 360 at 20, rising after), potions 0.8x food; elixirs last 1 h (`hero.buffs`):
  Might +8% damage, Guard +15% armour, Swift +6% haste, +4% each tier above 1.

### Gear and loot

- 10 slots: weapon, offhand, head, chest, legs, hands, feet, ring1, ring2, neck. Three armour families: metal
  (plate), hide (leather), cloth; a class wears all, but its own family gets +10% armour and auto-equip scores the
  others x0.75. Rings fill ring1, then ring2, then replace the weaker.
- **Item level** 1..100 sets the numbers; the tier (the highest at or below the ilvl) sets the name and the level to
  wear. Up to ilvl 20 the core slice's values; after that weapon damage a second follows foe HP (23 at 20, 141 at
  50, 567 at 100) and armour the armour formula (380 a set at 20, 869 at 50, 1683 at 100). Drops take the foe's
  level; crafted gear takes the recipe's level. Rarities unchanged (Common to Mythic, +0/15/35/60/100%, 0-3 affixes).
- `foeDrops(zone, foe)` is the exact table (coins, goods, gear chance, rarity weights, slot shares, ilvl, essence,
  collectibles); `rollLoot` uses it. Normal foes 6% gear, elites 75% (Fine+), rares 100% (Superior+). Essences
  4% (elites 50%); salvage gives the family's material and essences by rarity.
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
every slot tempered to `clamp(floor((L - 24) / 4), 0, 20)`; every room at as many levels as `D.ROOM_REQ` allows;
floor(L / 5) collectibles for the Trophy Hall; all quest and questline XP counted at its level.

- Even foes: 100% won at every level, 0-10% HP lost; 12-15 s at 10-35, falling to 7-9 s at 90+ as the systems add
  up (bare: 12-15 s from level 10 up).
- Elites (zone top + 1): 100% won in 25-64 s (bare: 45-69 s), 0-1.7 food or potions a fight; Stalker slowest.
- What each system adds to kills an hour at 90-100 (quick run): talents +19% (the brief's +15-25%), tempering
  +19%, house +7%; together about +50% (bare 160-170 an hour, all 231-258).
- Classes, kills an hour by band (all systems): 14.6% apart at 1-10 (no talents yet), 4-6% at 10-50, 9-12% after.
  Talent values were evened for that: Pyromancer's Kindling node adds per stack (a higher cap did nothing in short
  fights), Lanternbearer's Smite nodes x0.5, Shieldwarden's Slam Drill and Stalker's Pack Hunter lowered, damage
  nodes 2.5% (Shieldwarden, Stalker), 3% (most), 3.5% (Pyromancer, Bloodreaver, Hexbinder); Kennel pet 6% -> 4%.
- Peoples: 3.2% apart (vs Human on the same classes: Dragonborn +2.7%, Tiefling +2.0%, the rest within 0.8%).
- Hours online to level with all systems (target): 10 1.6 (1.5), 20 9.5 (12), 35 39.1 (40), 50 97.2 (90), 60 153
  (150), 100 609 (600). Bare (v2 play on the v3 curve): 10 1.8, 20 11.3, 35 48.9, 50 133, 60 229, 100 1135.
- Trade hours on the trades' own curve (`balance.js --trades`; best node, best tools; all systems = tool tempering,
  trade talents, house rooms at the hero level a trade level needs, targets 150 / 160): gathering 10 1.9, 20 7.5,
  35 23.1, 50 46.1, 60 64.2, 100 149.4; crafting (smelting, materials on hand) 10 0.9, 20 4.0, 35 14.4, 50 32.5, 60
  49.1, 100 159.6. With no systems: gathering 100 in 176 h, crafting 187 h (v2: 152 / 158; v3 on the hero curve
  had been 277 / 304).

### Zone questlines (v3)

- `D.QUESTS` (72): 4 per zone, in order, each with our title, 1-2 lines of story set in the zone, 1-3 objectives:
  slay N of a zone foe (`slay:i:n`) or of any zone foe (`slay:*:n`, Barrow Downs 1), the zone elite (every 4th
  quest), gather N of the zone tier (ore, herb, skin, log, fish), make N (bars, food, healing draughts), hand over N
  (zone goods; consumed when the rest is done), reach a level (Ashdune 3: 45, Abyssal Gate 3: 97).
- A zone's first quest opens at its first level (both zones of a band at once); the next opens when one is done.
  Every open quest is tracked at once (`state.quests.active {id: [progress]}`); `focus` is only for the page.
  Progress only counts while a quest is open.
- Quest level Lq = zone min + (max - min) x 0/3, 1/3, 2/3, 3/3. Rewards: coins `30 (2 + 1.5 Lq)`, XP `0.15 x
  xpToNext(Lq)` (4th quest x1.5), an item of ilvl Lq in the class's gear (Fine, Fine, Superior, Heroic; the slot
  rotates by zone), a Mason's Mark from quests 2 and 4.
- A finished line: 4 x the last quest's coins, `0.30 x xpToNext(zone max)` XP, 2 Mason's Marks, a title
  (`state.titles`, one per zone: Bramble Warden, Delver, Fenwalker, Barrow-Breaker, Tidebreaker, Seam-Keeper,
  Dunerunner, Crownbreaker, Rimewalker, Chapel-Cleanser, Thornwarden, Tombwalker, Ridgeclimber, Vault-Warden,
  Reefrunner, Ashbane, Frostcrowned, Gatecloser; `setTitle` picks the shown one), and +1 talent point for the 9
  delve lines.
- Offline: gathering, crafting and short fight stretches count event by event; long fight stretches credit kills by
  the sample's share of each foe (x the stretch), elites and all kills; quests hand in after each stretch.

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

- From hero level 24 each of the 10 gear slots has a rank 0-20 that belongs to the slot (kept when the item
  changes): +2% of the slot item's numbers (weapon damage, armour, mana, power, health) and +2 health a rank. Rank
  r needs hero level `24 + 4 (r - 1)` and `D.temperCost(r)`: bars, planks, leather, cloth, essences (2 + r/2 each),
  gems and healing draughts (half that) of the rank level's tier, `10 r (2 + 1.5 L)` coins, and from rank 11
  Wyrdstone Shards (`ceil((r - 10) / 2)`, 30 for a slot from 11 to 20).
- **Wyrdstone Shard** (`wyrd`): drops in zones from level 60 (normal foes 1%, elites 10%, rare beasts 60%; in
  `foeDrops` goods, so the combat page lists it).
- The 5 gathering tools have their own rank 0-10: +3% speed a rank; rank r needs hero level `24 + 8 (r - 1)`,
  bars, planks and gems of that tier and coins (`D.temperToolCost`).

### The house (v3)

- From hero level 10; 13 rooms (`D.ROOMS`), 3-6 levels each. Room level k needs hero level 10, 25, 45, 65, 85, 95
  (k = 1..6) and `D.roomCost(id, k)`: planks and bars (4 + 4k), the room's own goods (half that) of that tier,
  `20 k^2 (2 + 1.5 req)` coins, and Mason's Marks from level 3 (k - 2; 53 to finish the house, 72 from quests).
- Hearth (4: rests +10%, cooking +5% a level), Larder (4: food heals +8%), Armoury (5: armour +3%), Forge (4:
  smithing and jewelcrafting +5%), Workshop (4: woodworking and leatherworking +5%), Loom Room (4: tailoring +5%),
  Still Room (4: alchemy +5%), Herb Garden (4: +4% a second herb or fibre), Kennel (4: companion +4%; a hero who
  fights alone +1.5% damage), Library (5: hero XP +2%), Vault (5: +8 bag slots), Trophy Hall (3: +0.1% damage
  and health per collectible found, a level), Shrine (6: offline cap +2 h, up to 24 h).
- The rules honour them: `bagSize(state)` (40 + Vault) for drops and unequip, `offlineCap(state)` (12 h + Shrine)
  in `offline`.

### Loadouts (v3)

- Up to 5 named sets (`state.loadouts`): gear item ids per slot, the talent build and the companion. `applyLoadout`
  wears what is in the bag (ring slots swap; missing or unusable items are skipped and reported), sets the build
  (free; a build the hero can no longer afford is reported 'invalid' and left), sets the companion.
- Auto-switch per task type (`setAutoLoadout(state, fight|gather|craft, i)`): when a task of that type starts
  (live or offline) the set is put on. `state.curLoadout` is the worn set; a manual equip, unequip or talent change
  clears it; an automatic upgrade (auto-wear of a drop or quest reward) updates the worn set's slot.

### Screen

Layout chosen by the user 2026-12-20 from an idle MMO they play (its structure, our own words, art and colours).
Full window, no page scroll; dark warm panels, thin dark-gold lines, amber accent, serif small-caps headings,
rarity colours Common grey, Fine green, Superior blue, Heroic purple, Mythic orange-gold.

Every name, perk, zone, trade, slot and tier on screen comes from data.js; ui.js holds no content tables.

- **New game**: the hero's portrait (3D, in the chosen look) with name, summary of the pair's perks and Begin; the
  8 classes as rows (small 3D picture, name, weapons, line; the chosen row opens its perks); the 8 peoples as rows
  under their two factions (faction name and line); a people that can't be the class (`canPlay`) is greyed and
  disabled with the reason ("Gnomes are never Vowblades"); picking a class the people can't be moves the people
  to the first of the same faction who can.
- **Top bar**: title, hero name and "Level N People Class · Faction", Health (and the Aegis ward) / Mana (casters;
  Kindling) / XP bars with the text inside, coins, the offline cap badge, Save (save text, copy, download) and Menu.
- **Left nav** in groups: Gathering (Mining, Woodcutting, Herbalism, Fishing, Skinning), Crafting (Smithing,
  Woodworking, Leatherworking, Tailoring, Alchemy, Cooking, Enchanting, Jewelcrafting), Adventure (Combat, Quests,
  Talents, Hero, Collection), Town (House, Merchant, Records): 21 pages; icon, name, level (red when at the trade
  cap; Quests done/72, Talents "N free", House levels/56 or "lvl 10"), a thin XP line, "!" when a level opened
  something, a band's zone opened, a first collectible came, a quest opened or finished, or talent points are free.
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
  - Hero: numbers, faction card, class kit and people perks side by side, the Stalker's companion chooser (four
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
  - Merchant (stacks grouped by kind, junk gear), Records (state.stats with quests, every trade's level).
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
  auto-switch selects for fighting, gathering, crafting), Abilities (all 8 class kits and 8 peoples: how often each fires,
  live counters in a fight: next special, kindling, hex left, ward, Aegis used, sundered, rage, companion).
- **Log**: every v2 event has a line (drinks, elixirs and their end, Mending / Mercy heals, the ward, sunder, hex
  ticks, the companion's strikes, rare beast appears and falls, collectibles, enchants, bonus gathers); combat
  lines to Combat, loot and collectibles to Loot, trade lines to Trades, the saved milestones (rare finds too) to
  Your story. v3: "New quest", "Quest step done" (only when an objective finishes), "Quest done", "Questline
  complete", loadout changes (to Your story too).
- **Phone** (<= 820 px): compact top bar, the scene on top, a bottom tab bar Tasks (page chips for all 18 pages,
  scrolling, + page; 21 pages), Bag, Log.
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
- Never work in `C:\Users\c0nan\c0nan666` (the main game's checkout) or `C:\Users\c0nan\c0nan666-idle` (Depthcrawl
  Idle, branch `claude/jolly-euler-pyeobq`). Reading them, or other branches with `git show`, is fine.
- Leave `main`, `claude/depthcrawl-modern-graphics-qo0xgf` and pull request #1 alone. No force pushes.
- End commit messages with the attribution lines the session gives.

## Files

- `afk/m3d.js`, `afk/vendor/three.min.js` (three.js 0.159.0), `afk/models/`: copied unchanged from Depthcrawl
  Idle's `idle/` (made by `tools/build-idle-3d.py` on the Idle branch from depthcrawl.html rs-983). **Never edit
  them**; to follow a newer depthcrawl.html, re-run that tool and copy again. The `DC3D` API (creatures, heroes,
  animations, portraits, scenery, lights, renderer) is documented in the comment block at the top of `m3d.js`.
  `models/` also holds the Idle game's image-to-3D scenery (minecart, camp portal, menhir).
- `afk/index.html`: the page. Classic `<script>` tags, no bundler: `vendor/three.min.js`, `m3d.js`, `src/data.js`,
  `src/rules.js`, `src/scenery3d.js`, `src/fx3d.js`, `src/scene3d.js`, `src/icons.js`, `src/ui.js`, `src/main.js`.
  Works from file://.
- `afk/src/icons.js` + `afk/icons/` (made separately): `window.AFK_ICONS = { get(key), gear(base, tier), tool(tool,
  tier) }`. ui.js asks for: every data.js bag key (ore/bar/log/plank/herb/fibre/cloth/fish/skin/leather/gem/ess/
  food/dish/pot/might/guard/swift 1..12, burnt, the 38 goods), `<base><tier>` through gear() and `<tool><tier>`
  through tool() (tiers 1..12), the collectible ids (`<zone>_trophy`, `<zone>_mount`, `<zone>_rareN`), `nav_<page>`
  for the 21 pages (v3 added `nav_quests`, `nav_talents`, `nav_house`), `tab_bag|equipment|loadouts|abilities`
  (`tab_loadouts` new), the bag keys `mark` and `wyrd`, `people_<id>`, `pet_<fam>` (fallback when no portrait), coins;
  `ui.iconKeys()` lists what a session asked for. Optional: without an icon (or when an image fails) ui.js draws a
  tinted tile with the item's initials.
- `afk/src/`: the game. Keep rule/simulation files free of DOM and THREE, exporting to `window` in the browser and
  to `module.exports` under Node, so they can be tested headless.
  - `data.js`, `rules.js`: the rules (see Rules API), v3 systems included.
  - `scenery3d.js` (DCScenery3D) and `fx3d.js` (DCFx3D): copied from Depthcrawl Idle's `idle/` (same author), with
    AFK's additions marked "(Depthcrawl AFK)": a region may carry `tint` / `leaf` (multiplied into its materials,
    ground, bark, leaves and grass); the trades' places `afkSmithy`, `afkCamp`, `afkGrove`, `afkHerbs`, `afkHunt`,
    `afkWoodshop`, `afkTannery`, `afkLoom`, `afkStill`, `afkShrine`, `afkJeweller` (DC3D.scenery furniture, props,
    trees, anvils, the forge; no blobs); and `afk_<zone>` places for the eight zones that share a region (a base
    region's build in the zone's tint and air, the base's weather). Zone -> place (scene3d `ZONE_REGION`):
    Bramblewood beast, Old Delvings dungeon, Sunken Fen swamp, Barrow Downs undead, Rustgut construct, Ashdune
    desert, Hollowcrown Keep human, Rimefang tundra, Drowned Chapel sea, Abyssal Gate cultist; Saltmarrow (sandy
    swamp), Thornwild (dark beast), Necropolis (dark desert), Wyrmspine (grey rock tundra), Undervault (cold
    construct), Brinewrack (stormy sea), Cinder Throne (red dungeon), Frostcrown (bright ice tundra) their
    afk_<zone>. Trade -> place (`WORK_REGION`): mining construct + ore rock, woodcutting afkGrove, herbalism
    afkHerbs, fishing swamp, skinning afkHunt + the tier's quarry lying dead (a DC3D beast), smithing afkSmithy,
    woodworking afkWoodshop, leatherworking afkTannery, tailoring afkLoom, alchemy afkStill, cooking afkCamp,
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
    swing {hand: pet|spirit}. Ore crystals of all 12 tiers (`ORE`). Blows are timed to the events (swing/cast -> clip, the hit number at
    the clip's hitTime or the fireball's hitAt), DOM floating text, banners, DC3D.bursts. Camera from +z, 11 degrees
    down, slow side drift, distance fitted so both figures sit inside the view's safe area. `sync(view)` repairs the
    foe when events were missed (a slow frame).
  - `ui.js` (AFKUI): the screen in Design "Screen": top bar, nav, task card, guide, pages, log dock, bag column,
    popover, new-game screen (people and class lists, portrait, perk summary), offline summary, Save and Menu modals.
    Each region redraws only when its signature changes; the bars and the task card update every frame.
    `ui.page(name)`, `ui.invTab(name)`, `ui.logTab(name)`, `ui.mobile(name)`, `ui.st` (the UI's own choices). `afk.css`.
  - `main.js`: the loop and saves (see Page).
- `afk/test/`: Node tests for the rules and Playwright browser tests. `node afk/test/rules.test.js` (node:test,
  no npm deps); `node afk/test/balance.js [--quick] [--set key=value,...]` prints the balance table;
  `node afk/test/browser.test.js [--only=name,...] [--shots=DIR]` (see Page).

## Page

- Loop (`main.js`): requestAnimationFrame; real dt clamped to 0.25 s, times the time scale, into `AFK.step`; events to
  the scene and the log. A frame of 0.25 - 2 s still steps through the scene; longer is stepped silently; more than
  30 s (a tab back from hidden, or on load from `lastSeen`) runs `AFK.offline` and shows the summary (from 60 s).
  Nothing renders while the tab is hidden.
- Save: localStorage `depthcrawl-afk` = JSON `{v, lastSeen (ms), save: AFK.serialize(state)}`, every 10 s, on
  visibilitychange hidden, pagehide and beforeunload. Menu: auto-wear toggle, export/import save text, reset.
- Debug hook `window.__afk`: `state`, `view()`, `scene` (`info()`: figures, region, station, companion, event
  counts, fps), `ui`, `timeScale` (get/set), `advance(s)`, `save()`, `load()`, `newGame(o)`, `awayFor(s)` (moves
  lastSeen back, reloads), `lastOffline`, `setLevel(n)`, `grantGear(tier, rar)` (every slot in the class's own
  weapons and family, rings, amulet, food). `game.foePortrait(zone, def)` draws a foe card's (or a pet's) picture
  with `DC3D.portrait`; `game.portrait(o, size)` the new-game hero; `game.use(key)` eats / drinks from the bag.
- Browser test: `node afk/test/browser.test.js` opens headed Chromium on the GPU on the left monitor (plus the flags
  that stop a covered window being throttled to 1 fps: without them a window under others crawls and tests time out).
  Covers the new-game screen (class rows with pictures, faction groups), a disallowed pair, each of the 8 classes
  (each with another people) to a first won fight (companion figures for Stalker and Hexbinder), one zone of each
  band mid-fight with a different class, a tour of the other nine zones' places, an elite, a rare beast (callout,
  task card, log), all 21 nav pages and "!" marks, mining / cooking with the task card, queue chips and Stop, all
  13 trade pages starting a task in their place, the combat page (cards, bands, zone tabs, rare card, roam), the
  guide, log tabs with the v2 events, the bag (rings, groups, popover equip / sell / use), equipment with 10 slots
  and enchants, potion and elixir use, the Hexbinder's abilities, the pet chooser, the collection, hero / merchant
  / records, save/reload, a v1 save loading in the page, a 2 h offline summary, fps, 1920x1080 and phone 390x844
  (tasks, alchemy, collection, quests, talents, house, bag, equipment, log). v3 tests: quests (page, focus and
  tracker, the Go button's fight, a quest finishing in a fight with toast and log lines, gather / craft objective
  buttons, a whole line giving a title chosen on the Hero page and shown in the top bar, the nav "!"), talents
  (Shieldwarden and Hexbinder: learn, lock reason, Auto, Reset), tempering (a slot twice, the tool from the mining
  page, the shard's popover, shards on a level-60 foe card), the house (Vault twice: bag 56; Shrine: 14 h badge),
  loadouts (save, rename, apply, auto-switch on a gather task, the missing report, delete), the trade XP bars on
  `tradeXpToNext`, quests in the offline summary, and a hero-look sheet (8 classes at tiers 1, 6, 12); screenshots go to `--shots` (default `%TEMP%/afk-shots`).
  A missing `models/parts/*_PARTS.js` is noted, not failed. The Gnome (GNM), Tiefling (TFH, TFB, TFL, TFHF, TFX_0-3)
  and Dragonborn (DBN) files were added 2026-12-20 from `build-idle-3d.py depthcrawl.html --parts all --kits none`
  (the Idle branch's tool run on this branch's rs-983 depthcrawl.html; its m3d.js came out byte-identical to ours).

## Rules API

`afk/src/data.js` (window.AFK_DATA: CONST, GEAR, TIERS, ZONES, BANDS, CLASSES, PEOPLES, FACTIONS, PETS, SPIRIT,
TRADES, TOOLS, BASES, FAMILIES, SLOTS, RECIPES, NODES, MATS, FOODS, POTIONS, ELIXIRS, ENCHANTS, COLLECTIBLES, GUIDE,
V1, v3: QUESTS, QUESTLINES, TITLES, TALENTS, TALENT_NODES, TALENT_FX, ROOMS, ROOM_IDS, ROOM_REQ; and helpers tierFor(ilvl),
gearAt(key, ilvl), affixScale(id, ilvl), enchValue(slot, tier), bandGoods(t), temperCost(r), temperToolCost(tool, r),
temperLvlFor(r), temperToolLvlFor(r), roomCost(id, k)) and
`afk/src/rules.js` (window.AFK). State is plain JSON; time enters only as `dt`; RNG (mulberry32) is `state.rng`.

- `newGame({name, people, cls, seed})` (an illegal pair falls back to the class's first people), `canPlay(cls,
  people)`, `step(state, dt) -> events`, `view(state)` (phase, phaseLeft, task, queue, foe {name, roster, extras,
  kit, sizeK, lvl, elite, rare, title, hp, maxHp, zone}, hero {lvl, xp, xpNext, hp, maxHp, mana, maxMana}, faction,
  kindle, ward, curse, pet, buffs, potions, streak, action, coins, food), `heroStats(state)` (also critMult, healMul,
  pet), `offline(state, seconds) -> summary` (as before plus rares, potions {key: n}, collected [key]),
  `serialize` / `deserialize(str)` (v1 saves migrate; throws on a bad save or an unknown class/people).
- Tasks (current + 3 queued): `setTask`, `queueTask`, `cancelTask(i)`, `clearTasks`; `{type:'fight', zone, foe?
  (index), foeLvl?, elite?: auto|never|only, count?}` | `{type:'gather', node: ore|log|herb|fibre|fish|skin 1..12,
  count?}` | `{type:'craft', recipe, count?}`. They return `{ok, why}`.
- Formulas: `xpToNext(L)` (the hero), `tradeXpToNext(L)` (trades, v3.1), `foeXp(F, elite, rare)`, `foeStats(foe, elite, rare)`, `xpBonus(state)`,
  `tradeCap(state)`, `actionTime(state, trade, lvl)`, `foeDrops(zone|id, foe) -> {kind, coins, goods [{key,
  chance}], gear {chance, ilvl, rarity [5], slots {slot: share}}, ess {key, chance}, collectibles [{key, chance}]}`.
- Gear: `equip(state, id, slot?)` (rings pick ring1/ring2), `unequip(state, slot | 'ring')`, `equipBest`,
  `sellItem`, `sellMat`, `salvage(id) -> {bars, key, ess, essKey}`, `usable`, `itemStats(it, fam?)`,
  `itemScore(it, state?)`, `itemValue`, `makeItem(state, base, tier, rar, ilvl?)`, `rollGear(state, zone, kind,
  ilvl)`. Items: `{id, base, slot, tier, ilvl, fam, rar, name, aff}`.
- Other: `useItem(state, key)` (food, potion or elixir; why: none|full health|level|stronger active|cannot use), `setPet(state, fam)`
  (Stalker only), guide as before (`guideView`, `guideHide`, `guideCount`).
- State v2 adds: `faction`, `pet {fam, tamed}` (Stalker) or null, `hero.buffs {might|guard|swift: {key, v,
  until}}`, `gear.ring1/ring2/neck`, 13 `trades`, 5 `tools` (pick, axe, sickle, harpoon, knife), `ench {slot: {tier,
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
- **Later**: a 3D house (an art job); the quest tracker could also list a second quest.
- **Assets follow-up**: most v2 icons are still missing from `afk/icons/` (the screen falls back to initials).

Code and patterns to borrow (read only): Depthcrawl Idle's `idle/` on `claude/jolly-euler-pyeobq` (deterministic
core.js with live and analytic forms, scene3d.js, fx3d.js, scenery3d.js, camp3d.js, ui.js, browser tests) and
Depthcrawl Heroes in `~/depthcrawl-heroes`.

## Working rules (the user's standing preferences)

- Plan in the main session; hand bigger changes to `builder` subagents with a full brief, run independent work in
  parallel with a model suited to each job (agents with `isolation: "worktree"` start on a wrong base: tell them
  to `git fetch origin && git reset --hard origin/claude/depthcrawl-afk` first, give them disjoint files, and
  cherry-pick their commits here), and review each result (diff, tests, screenshots) before calling it done.
- Looks: modern and realistic, no cartoon style; reuse the good Depthcrawl models; new models by image-to-3D
  (ComfyUI + FLUX + TRELLIS in `~/Tools`), never primitive blobs. Stop ComfyUI right after use.
- Don't limit looks or physics for phone speed.
- Show screenshots to the user by opening (Reading) them.
- Line endings: files are CRLF in the working tree and LF in git. Edit with the Edit tool or Python that keeps
  line endings; never `sed -i` in Git Bash. Check `git diff --stat` before committing.

## Testing

- Playwright and its browsers are in `~/c0nan666/tools/tests/node_modules`: require it from there
  (`require(process.env.USERPROFILE + '/c0nan666/tools/tests/node_modules/playwright')`), don't reinstall.
- Run browser tests headed on the GPU, on the user's left monitor: Chromium args
  `['--ignore-gpu-blocklist', '--window-position=-1608,228']`. Software rendering only where there is no GPU.
- `python3` is not on PATH on this PC (use `python` or `py`). `gh` is not installed.
- The page works from file:// (DC3D loads its model files by script injection); serve over http if needed.
