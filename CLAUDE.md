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

### Core slice (first playable)

4 classes, 3 peoples, combat, 2 gathering and 2 crafting trades, 4 zones (levels 1-20), gear, offline progress,
a save in localStorage. Later: more classes, peoples and trades, zones to level 100, slot honing, a house,
NPC market, pets, achievements.

### Stats and formulas

Tuned 2026-12-20 by `afk/test/balance.js`; every number is in `CONST` / `GEAR` in `afk/src/data.js`.

- Level L 1..20 (cap 100 later). XP to the next level: `round(31 * L^2.33) + 185` (first tuning `80 * L^1.9`
  gave 2 min at lv 1 and 1.5 h at 19). XP from a foe of level F: `8 + 5F`, x3 elite; scaled by level gap
  `clamp(1 - 0.1*(L - F - 2), 0.2, 1.2)` when L > F + 2.
- Hero base: HP `50 + 14L`, power `3.4 + 1.6L` (was 3 + 1.4L), both scaled by the class and people perks below;
  armour, crit, haste, accuracy and evasion from gear. Mana for casters `40 + 6L`, +4% of max a second in a
  fight, full after each rest. Out of a fight (idle, gathering, crafting) HP and mana come back 2% a second.
- Class damage multiplier (a hidden tuning knob, on all the hero's damage): Shieldwarden x1.37, Stalker x0.81,
  Cutpurse and Pyromancer x1. The kits' perks are worth very different amounts (twin knives + bleed + crit vs
  one slam in four), so without it the Shieldwarden killed 50% slower than the Stalker.
- Swing: weapon damage roll `[min, max]` + power x weapon interval / 2.5. Interval = weapon interval / (1 + haste).
  Daggers 1.7 s, swords and maces 2.4 s, two-handers 3.2 s, bows 2.6 s, staves (casts) 2.8 s.
- Hit chance `clamp(0.90 + 0.02*(attacker level - defender level) + accuracy - evasion, 0.50, 0.98)`.
- Crit chance 5% + gear + perks, crit does x1.6. Block (shields) stops 30% of a hit.
- Armour reduction `A / (A + 40 + 12 * attacker level)`, at most 75%.
- Foe of level F (from its roster entry): HP `60 + 12F + 1.2F^2` (was 35 + 16F: the zone's last foe took twice
  as long as its first), damage `[2 + 1.5F, 4 + 2.2F] x 0.65 x interval / 2.5` (same damage a second for fast
  and slow kinds), armour `5F`, interval by size: sizeK <= 0.95 2.0 s, 1 2.4 s, 1.3 2.6 s, 1.75 2.8 s, larger
  3.0 s. Elites x2.8 HP, x1.3 damage, x3 XP, x3 coins, gear 75% of the time at Fine or better.
- A zone task picks a foe at the hero's level clamped to the zone (20% one below, 20% one above); the elite
  comes out 5% of the time once the hero is at the zone's top level or one below (or always / never, by task).
- Fight: the foe walks in for 2.5 s, hero swings 0.4 s after, the foe at 60% of its interval. In a fight the
  hero eats the best food below 35% HP (5 s apart; it delays the next swing 1 s). After a kill: 0.8 s loot, then
  a 3 s rest (back 25% of HP), then food while below 60%. Defeat: 15 s recovery to full, no loss, streak resets.
- Offline: up to 12 h, in 20 min chunks: simulate 10 min of the fight task on a copy of the save (its seed),
  grant `rate x 20 min` (kills, XP, coins, goods, food; level-ups at the chunk end), roll the gear drops with
  the save's RNG. If the food would run out, the fight task stops there (reason `food`) and the queue goes on.
  A fight stretch shorter than the 10 min sample (a short absence, the tail of a long one) is played out exactly
  (a few seconds' sample held no kill and ended the task as too strong). Gathering and crafting are simulated
  exactly (cheap); crafting stops when materials run out. A foe that was
  mid-fight when the tab closed is dropped. Live and offline agree within 10% over 2 h (tested).
- Balance targets: a hero in gear of the zone's tier beats an even-level foe 90%+ of the time in 12-25 s; an
  elite takes 45-90 s and needs food; a level takes about 5 min at 1, 45 min at 10, 2 h at 19 (about 20 h online
  to 20); all four classes within 15% of each other in kills per hour.
  Result (Fine zone-tier gear): even foes 100% won in 12-23 s (zone start ~13 s, zone end ~21 s), 9-35% HP lost;
  elites 63-85 s, 1-6 food each; a level takes 5 min at 1, 49 at 10, 128 at 19, **16.6 h** to 20 (a smooth curve
  through 5/45/120 min cannot sum to 20 h, since XP an hour only steps up at zone changes; the anchors won);
  classes 2.3% apart in kills per hour (~150), peoples within 3%.

### Classes (hero look from DC3D.hero)

- **Shieldwarden** (Fighter): HP x1.20, takes 12% less damage; every 4th swing is a Shield Slam for x1.8 that
  delays the foe's next swing by 0.6 s; can use shields.
- **Cutpurse** (Rogue): +12% crit; Twin Knives: the off-hand strikes on its own 1.7 s rhythm for 40%; the
  first strike of each fight always crits; every 3rd hit bleeds for 30% of weapon damage over 4 s.
- **Pyromancer** (Wizard): HP x0.90; casts cost 8 mana (with none, the staff hits for half); Kindling: each
  cast adds +6% fire damage, up to 5 stacks, for the fight; every 5th cast is Cinderfall for x2.4; Mana Veil:
  above half mana, 20% of each hit taken comes off mana.
- **Stalker** (Ranger): +10% haste; gets 2 free shots while the foe closes in; every 4th shot is an Aimed Shot
  for x2.0 that cannot miss; +6% evasion.

### Peoples (look race from DC3D.hero)

- **Human**: +4% HP and +4% power; merchants pay 10% more.
- **Dwarf**: +5% block chance (even without a shield: 5% base); Ore Sense, 8% chance of a second ore.
- **Half-Orc**: below 30% HP, +15% power; Hearty, rests back 40% of HP between fights instead of 25%.

### Trades

- Gathering: **Mining**, **Fishing**. Crafting: **Smithing** (ore to bars to weapons, armour and pickaxes),
  **Cooking** (fish to food, food heals in fights). Trade level curve as combat; an action takes 3 s (mining,
  fishing) or 4 s (crafting), x0.9 per tool tier, +1% speed per trade level over the recipe's.
- Tools: a pickaxe (mining) and a harpoon (fishing), both smithed, tier 1 to start; a smithed tool is put to use
  at once (tool tier = best made). Crafting has no tools.
- Trade XP: gathering `0.2 x (8 + 5 x node level)` an action; crafting `0.12 x (8 + 5 x recipe level) x
  (1 + inputs)`. Recipe levels: bars and tools at the tier level, weapons and off-hands +1, armour +2 (cap 20).
  Bars take 2 ore; sword/shield 3 bars, dagger/staff/bow/censer 2, dirk/quiver 1; helm 2, hauberk 4, greaves 3,
  gauntlets and boots 1. Smithed gear is Common, Fine 25% (+3%/level over), Superior 4% (+1%/level).
  Cooking burns 30% (-3%/level over) into Burnt Fish (half XP). Food heals 40/90/160/250/360 by tier.
- Five material tiers, levels 1, 5, 10, 15, 20: ore Copper, Iron, Blacksteel, Moonsilver, Dragonglass;
  fish Minnow, Trout, Pike, Eel, Deepfin.

### Gear and loot

- 7 slots: weapon, off-hand, head, chest, legs, hands, feet. Item level = tier; rarity Common, Fine (+15%),
  Superior (+35%, 1 affix), Heroic (+60%, 2 affixes), Mythic (+100%, 3 affixes). Affixes: power, HP, armour,
  crit, haste, accuracy, evasion, block.
- Foes drop coins (`1+F`..`3+2F`), their zone's goods (half the time; elites 2) and gear of their zone's tier
  (6%; elites 75%, rarer). Gear drops are for the hero's class 75% of the time. Sell to the merchant or salvage
  (bars of the item's tier: 1/1/2/3/4 by rarity). A full bag (40) sells the new item.
- Per class: Shieldwarden sword (2.4 s) + shield (armour, 15% block); Cutpurse dagger (1.7 s) + off-hand dirk
  (its roll drives Twin Knives); Pyromancer staff (2.8 s) + censer (mana, power); Stalker bow (2.6 s) + quiver
  (power, 2% accuracy). Staves and bows are smithed with metal fittings like everything else. Two-handers and
  maces are not in the core slice. Weapon damage a second by tier 1.84/5.06/9.66/15.5/23; armour of a full
  set by tier 24/70/150/255/380 (the shield adds 30% on top). Item level needed = tier level.
- Auto-equip (on by default) wears a drop that sells for more than the worn piece (tier and rarity).
- New hero: Common copper weapon of the class, 10 Grilled Minnow, tier-1 pickaxe and harpoon.
- Perk details the design left open: Twin Knives and bleed count main-hand hits; bleed is 30% of that hit's
  dealt damage over 4 ticks a second apart (a new bleed adds what is left); Stalker free shots count toward
  the Aimed Shot rhythm; the Shield Slam delay applies on a hit; spells use the same hit and armour rules.

### Zones (one Depthcrawl roster each; foe level = roster lvl)

1. **Bramblewood** (lv 1-5, roster beast 1-5; elite owlbear)
2. **The Old Delvings** (lv 6-10, dungeon 6-10; elite wight)
3. **Sunken Fen** (lv 11-15, swamp 11-15; elite roster swamp 16)
4. **Barrow Downs** (lv 16-20, undead 16-20; elite the **royal mummy** from DC3D.EXTRAS, level 21, mummy kit)

Foes: Bramblewood wolf, giant spider, brown bear, dire wolf, giant boar; Old Delvings gnoll, hobgoblin, ghoul,
bugbear, ogre; Sunken Fen bog hag, shambling mound, black dragon, giant crocodile, vine horror; Barrow Downs
vampire spawn, dread wraith, lich acolyte, lich, archlich (the last four have no kit: model `figure`).
Elites: owlbear (beast 6), wight (dungeon 11), hydra (swamp 16), royal mummy. Goods: hide/fang,
trinket/tallow, resin/scale, grave silver/bone dust.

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

`afk/src/data.js` (window.AFK_DATA: CONST, ZONES, CLASSES, PEOPLES, BASES, RECIPES, NODES, MATS, ...) and
`afk/src/rules.js` (window.AFK). State is plain JSON; time enters only as `dt`; RNG (mulberry32) is `state.rng`.

- `newGame({name, people: human|dwarf|orc, cls: warden|purse|pyro|stalker, seed})`, `step(state, dt) -> events`,
  `view(state)` (phase, phaseLeft, task, queue, foe {name, roster, extras, kit, sizeK, lvl, elite, hp, maxHp,
  zone}, hero {lvl, xp, xpNext, hp, maxHp, mana, maxMana}, kindle, streak, action, coins, food),
  `heroStats(state)`, `offline(state, seconds) -> summary` (xp, lvlFrom/To, kills, elites, defeats, coins,
  goods, items, food, gathered, crafted, used, tradeXp, tradeLevels, ended, stoppedBy, idle, capped),
  `serialize(state)` / `deserialize(str)` (throws on a bad save).
- Tasks (current + 3 queued): `setTask`, `queueTask`, `cancelTask(i)`, `clearTasks`; task = `{type:'fight', zone,
  foeLvl?, elite?: auto|never|only, count?}` | `{type:'gather', node:'ore1'..'fish5', count?}` |
  `{type:'craft', recipe, count?}`; no count = until stopped. They return `{ok, why}`.
- Guide: `guideView(state)` -> {step, total, done, hidden, goal (a D.GUIDE entry), have, need}, `guideHide(state, hide)`,
  `guideCount(state, check)` -> [have, need]. Goals are checked at the end of `step()` and of `offline()` (summary
  `guide: [{id, title, reward}]`, the coins counted in its `coins`); state `guide {step, hidden}`, counters
  `stats.got {bagKey: n}` (gathered) and `stats.made {recipeId: n}` (crafted, not burnt). Old saves get step 0.
- Gear: `equip(id)`, `unequip(slot)`, `equipBest`, `sellItem(id)`, `sellMat(key, n)`, `salvage(id)`, `usable`,
  `itemStats`, `itemValue`. Phases: idle, approach, fight, loot, rest, recover, gather, craft.
- Events `{t (game clock s), type, who: hero|foe, ...}`: taskStart/taskEnd {task, reason: done|materials|level|
  food|defeats}; spawn {foe}; approach {dur}; engage; swing {hand: main|off|shot, special, free, weak}; cast
  {special, kindle, mana}; special {name: Shield Slam|Opening Strike|Cinderfall|Aimed Shot|Bleed}; hit / crit /
  miss / block {amount, target, hand, special, foeHp|heroHp, veil}; stagger {dur}; bleed {amount}; eat {food,
  amount}; foeDeath {foe, fightTime}; xp; levelUp {level}; loot {coins, goods, item, elite}; rest {dur};
  heroDefeat; recover {dur}; gatherStart/craftStart {dur}; gather {out, n, bonus}; craft {out, item, burnt};
  tradeXp; tradeLevel; guide {id, title, reward, step}. `state.log` keeps the last 100 notable lines.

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
