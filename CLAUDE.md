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

- Level L 1..20 (cap 100 later). XP to the next level: `round(80 * L^1.9)`. XP from a foe of level F:
  `8 + 5F`, x3 elite; scaled by level gap `clamp(1 - 0.1*(L - F - 2), 0.2, 1.2)` when L > F + 2.
- Hero base: HP `50 + 14L`, power `3 + 1.4L`, both scaled by the class and people perks below; armour, crit,
  haste, accuracy and evasion from gear. Mana for casters `40 + 6L`, +4% of max a second in a fight.
- Swing: weapon damage roll `[min, max]` + power x weapon interval / 2.5. Interval = weapon interval / (1 + haste).
  Daggers 1.7 s, swords and maces 2.4 s, two-handers 3.2 s, bows 2.6 s, staves (casts) 2.8 s.
- Hit chance `clamp(0.90 + 0.02*(attacker level - defender level) + accuracy - evasion, 0.50, 0.98)`.
- Crit chance 5% + gear + perks, crit does x1.6. Block (shields) stops 30% of a hit.
- Armour reduction `A / (A + 40 + 12 * attacker level)`, at most 75%.
- Foe of level F (from its roster entry): HP `35 + 16F + 1.2F^2`, damage `[2 + 1.5F, 4 + 2.2F]`, armour `5F`,
  interval 2.0-3.0 s by kind (vermin fast, giants slow). Elites x2.8 HP, x1.3 damage, x3 XP, better loot.
- Between fights the hero rests: back 25% of HP over 3 s, then eats food when below 60%. Defeat: 15 s
  recovery, no loss, the fight streak resets.
- Offline: up to 12 h. Work out a rate (kills, XP, drops, food eaten per hour) by simulating a sample of fights
  with the save's seed, then grant `rate x time`; drops rolled from a seeded RNG. A run that would starve stops
  when the food runs out.
- Balance targets (tune the constants above by headless simulation, record changes here): a hero in gear of
  the zone's tier beats an even-level foe 90%+ of the time in 12-25 s; an elite takes 45-90 s and needs food;
  a level takes about 5 min at 1, 45 min at 10, 2 h at 19 (about 20 h online to 20); all four classes within
  15% of each other in kills per hour.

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
- Five material tiers, levels 1, 5, 10, 15, 20: ore Copper, Iron, Blacksteel, Moonsilver, Dragonglass;
  fish Minnow, Trout, Pike, Eel, Deepfin.

### Gear and loot

- 7 slots: weapon, off-hand, head, chest, legs, hands, feet. Item level = tier; rarity Common, Fine (+15%),
  Superior (+35%, 1 affix), Heroic (+60%, 2 affixes), Mythic (+100%, 3 affixes). Affixes: power, HP, armour,
  crit, haste, accuracy, evasion, block.
- Foes drop coins, their kind's goods and sometimes gear of their zone's tier; elites drop more and rarer.
  Sell to the merchant or salvage into bars.

### Zones (one Depthcrawl roster each; foe level = roster lvl)

1. **Bramblewood** (lv 1-5, roster beast 1-5; elite owlbear)
2. **The Old Delvings** (lv 6-10, dungeon 6-10; elite wight)
3. **Sunken Fen** (lv 11-15, swamp 11-15; elite roster swamp 16)
4. **Barrow Downs** (lv 16-20, undead 16-20; elite a named boss from DC3D.EXTRAS)

### Screen

A 3D arena per zone (ground, lights, a few props) with the hero on the left and the foe walking in from the
right; strikes, hits, deaths and loot timed to the rules' fight events. Panels: hero and stats, gear, trades,
zones, task queue, log. On return, an offline summary.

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
- `afk/index.html`: the page. Classic `<script>` tags, no bundler: `vendor/three.min.js`, `m3d.js`, then `src/`.
- `afk/src/`: the game. Keep rule/simulation files free of DOM and THREE, exporting to `window` in the browser and
  to `module.exports` under Node, so they can be tested headless.
- `afk/test/`: Node tests for the rules and Playwright browser tests.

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
