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
for all of it, save v2 with a v1 migration. The page (ui.js, scene3d.js) still shows only the core slice (see
"UI follow-up" under Rules API). Stubs, not built yet: quests (zone `quests` ids only), talents, masterwork, house,
loadouts, a simulated realm, achievements.

### Stats and formulas

Tuned 2026-12-20 by `afk/test/balance.js`; every number is in `CONST` / `GEAR` in `afk/src/data.js`.

- Level 1..100. XP to the next level `round(24 L^2.33 + 100 + 0.5 max(0, L-20)^3)` (fitted with `balance.js
  --xpfit` to the hour targets). XP from a foe of level F `8 + 5F`, x3 elite, x6 rare; scaled down by the level gap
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
- Offline: up to 12 h. Fight: 10-minute samples on a copy, extrapolated over up to 20-minute stretches; a stretch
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

- Even foes: 100% won at every level, 1-11% HP lost; 12-15 s from level 10 up, 8.5-12 s at 2-10 (under the
  12 s floor because the gear is at the hero's own level; left, since hours to 10 are on target).
- Elites (zone top + 1): 100% won in 45-69 s (Pyromancer 44.7 s in the Delvings), 0-1.8 food or potions a fight (Lanternbearer and Vowblade heal
  themselves and need none; Hexbinder none past 50).
- Classes, kills an hour by band: 14.6% apart at 1-10, 7.7% at 10-20, 3.0-5.9% after.
- Peoples: 3.2% apart (vs Human on the same classes: Dragonborn +2.5%, Tiefling +2.1%, the rest within 0.7%;
  Dragon Breath was x1.2 and gave +12%).
- Hours online to level (target): 10 1.6 (1.5), 20 9.7 (12), 35 40.9 (40), 50 100 (90), 60 158 (150), 100 576 (600).
- Trade hours (best node, best tools): gathering 10 1.8, 20 7.4, 35 23, 50 46, 60 64, 100 152; crafting (smelting,
  materials on hand) 10 0.9, 20 4.1, 35 15, 50 34, 60 51, 100 158.

### Screen

Layout chosen by the user 2026-12-20 from an idle MMO they play (its structure, our own words, art and colours).
Full window, no page scroll; dark warm panels, thin dark-gold lines, amber accent, serif small-caps headings,
rarity colours Common grey, Fine green, Superior blue, Heroic purple, Mythic orange-gold.

- **Top bar**: title, hero name and "Level N People Class", Health / Mana (Pyromancer only) / XP bars with the
  text inside, coins, the offline cap badge, Save (save text, copy, download) and Menu.
- **Left nav** in groups: Gathering (Mining, Fishing), Crafting (Smithing, Cooking), Adventure (Combat, Hero),
  Town (Merchant, Records); icon, name, level, a thin XP line, "!" when a level opened something.
- **Centre**: the 3D scene as a banner (37% of the column) with the **task card** over its top-left (task name,
  "N done / slain", the action or foe-HP bar, Stop, queued chips with x); then the **First steps** guide card
  (k of N, title, line, reward, Show me, Hide); then the selected page (scrolls); then the **log dock** with tabs
  All, Combat, Loot, Trades, Your story (the saved `state.log` milestones).
  - Trade pages: header and level, description, notice of the next unlock, XP bar, tool line, a count choice, one
    row per node / recipe (icon, level, time, XP, inputs -> output with have-counts, Start / Queue).
  - Combat page: the hero's fight numbers (two rows, dotted), level-band pills (one per zone, built from ZONES),
    the band's zone header with its kind tag and a Roam button, then **foe cards** (DC3D portrait, name, level and
    health, difficulty word by level gap, XP, coins, every drop with its chance), Fight / Queue on each card;
    a card fixes the fight to that foe (`foeLvl`, elite card `elite:'only'`).
  - Hero (heroStats, perks, tools), Merchant (stacks, junk gear), Records (state.stats).
- **Right column**: icon tabs Bag (help line with total value, rarity legend, square tiles: gear then
  materials; a click opens a popover with stats, the worn compare and Equip / Sell / Salvage, or Use / Sell for
  materials), Equipment (the 7 slots in a body layout plus the tools, summed stats), Abilities (class and people
  perks, how often each fires, live counters in a fight).
- **Phone** (<= 820 px): compact top bar, the scene on top, a bottom tab bar Tasks (page chips + page), Bag, Log.
- Fights in the scene: hero on the left, the foe walks in from the right; strikes, hits, deaths and loot timed to
  the rules' events. On return, an offline summary.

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
- `afk/src/icons.js` + `afk/icons/` (made separately): `window.AFK_ICONS = { key: url, gear(base, tier) }`, keys = the
  data.js bag keys plus nav_*, tab_*, guide, coins. Optional: without it (or when an image fails) ui.js draws a
  tinted tile with the item's initials, and the browser test ignores the missing file's load error.
- `afk/src/`: the game. Keep rule/simulation files free of DOM and THREE, exporting to `window` in the browser and
  to `module.exports` under Node, so they can be tested headless.
  - `data.js`, `rules.js`: the rules (see Rules API).
  - `scenery3d.js` (DCScenery3D) and `fx3d.js` (DCFx3D): copied from Depthcrawl Idle's `idle/` (same author). The
    zones use its regions beast (Bramblewood), dungeon (Old Delvings), swamp (Sunken Fen), undead (Barrow Downs);
    mining the construct mine, fishing the swamp's bank; AFK's own `afkSmithy` (anvil) and `afkCamp` (brazier) are
    added before its hazards. fx3d unchanged: fireball, rage, backstab, warcry, smite and heal are used.
  - `scene3d.js` (AFKScene): the 3D view, no rules. Hero (DC3D.hero, class look + people race, gear tiers from worn
    items: `heroLook`) left at (0, 0, 0.25), foe (DC3D.creature, roster entry; elites boss:true and a gold ring) at
    foeX by its size, walking in on 'approach'. Blows are timed to the events (swing/cast -> clip, the hit number at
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
- Debug hook `window.__afk`: `state`, `view()`, `scene` (`info()`: figures, region, event counts, fps), `ui`,
  `timeScale` (get/set), `advance(s)`, `save()`, `load()`, `newGame(o)`, `awayFor(s)` (moves lastSeen back, reloads),
  `lastOffline`. `game.foePortrait(zone, def)` draws a foe card's picture with `DC3D.portrait` (the roster entry).
- Browser test: `node afk/test/browser.test.js` opens headed Chromium on the GPU on the left monitor (plus the flags
  that stop a covered window being throttled to 1 fps: without them a window under others crawls and tests time out).
  Covers the new-game screen, every class to a kill, each zone mid-fight with a crit, an elite, nav pages and "!"
  marks, the four trades from their pages with the task card, queue chips and Stop, the combat page's foe cards, the
  guide (first kill pays, Show me, Hide), log tabs, the bag popover (equip, sell, use), equipment and abilities,
  hero / merchant / records, save/reload and the Save button, a 2 h offline summary, fps, 1920x1080 and phone
  390x844 (tasks, bag, log); screenshots go to `--shots` (default `%TEMP%/afk-shots`).

## Rules API

`afk/src/data.js` (window.AFK_DATA: CONST, GEAR, TIERS, ZONES, BANDS, CLASSES, PEOPLES, FACTIONS, PETS, SPIRIT,
TRADES, TOOLS, BASES, FAMILIES, SLOTS, RECIPES, NODES, MATS, FOODS, POTIONS, ELIXIRS, ENCHANTS, COLLECTIBLES, GUIDE,
V1, and helpers tierFor(ilvl), gearAt(key, ilvl), affixScale(id, ilvl), enchValue(slot, tier), bandGoods(t)) and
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
- Formulas: `xpToNext(L)`, `foeXp(F, elite, rare)`, `foeStats(foe, elite, rare)`, `xpBonus(state)`,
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
- **UI follow-up** (ui.js and scene3d.js were not changed with v2): ui.js's CLASS_TEXT / PEOPLE_TEXT / ZONE_TEXT /
  ZONE_KIND and SLOT_NAME know only the v1 ids (the new-game screen breaks on the new classes, so every browser
  test fails at start); the smithing page reads `D.RECIPES[K.offhand + tier]` (null for the Bloodreaver; the shield
  and staff moved to woodworking); scene3d's ZONE_REGION, ORE[tier-1] (tiers past 5), CLASS_LOOK and RACE cover
  only v1. The class/people/zone text now lives in data.js (`name`, `role`, `line`, `perks`) for the UI to read.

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
