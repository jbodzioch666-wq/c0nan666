# Depthcrawl Heroes: the rules API

The rule files are plain scripts with no DOM and no THREE. Load them in this order (`index.html`, after `m3d.js`):
`src/data.js`, `src/rules.js`, `src/battle.js`, `src/ai.js`, `src/mapgen.js`. Each one adds itself to `window.DH`:

| Namespace | File | What |
|---|---|---|
| `DH.data` (`D`) | data.js | static tables: resources, terrain, factions, units, buildings, spells, neutrals, hero names |
| `DH.util` | rules.js | the seeded RNG (`rand(o)`, `randInt(o, lo, hi)`, `pick`, `weighted`, `shuffle`) and `clone` |
| `DH.rules` (`R`) | rules.js | the game state and every adventure-map action |
| `DH.battle` (`B`) | battle.js | the hex battle engine |
| `DH.ai` (`AI`) | ai.js | the computer players (battles and the map) |
| `DH.mapgen` (`M`) | mapgen.js | the map generator (`R.newGame` calls it) |

Under Node `require('./src/ai.js')` (or any of them) returns the same `DH` with everything it needs loaded.

Every random draw goes through an integer `rng` field (the game state's, a battle's, the generator's), so the same
seed and the same actions always give the same game. The whole game state and a battle are plain JSON.

## Starting, saving, loading

```js
var st = DH.rules.newGame({ seed: 1234, size: 'M',            // 'S' 28x28, 'M' 36x36, 'L' 48x48
  difficulty: 'normal',                                      // 'easy' | 'normal' | 'hard' (D.DIFFICULTY_KEYS)
  players: [{ faction: 'kingdom', human: true, name: 'You' }, { faction: 'undead' }, { faction: 'wilds' }] });
localStorage.dh_save = R.serialize(st);                      // a JSON string
st = R.deserialize(localStorage.dh_save);                    // throws on something that is not a save
```

Difficulty is about the computer rivals only: `D.DIFFICULTY[key]` = `{ name, text (a line for the menu), aiStart,
aiIncome, townPeace, heroPeace, edge, loss, raidGap, aiHeroes, aiReserve, aiBuildRest, guardEase, guardEaseRange }`
(see the comment in data.js and the table in CLAUDE.md). `R.diff(st)` gives the game's row; a save from before
difficulty existed loads as Normal. `R.hasHuman(st)`: the purse and income multipliers only apply in a game with a
human in it.

Faction keys: `kingdom undead inferno horde wilds sands deep peaks` (`D.FACTION_KEYS`).

## State shape

```
st = {
  version: 1, seed, rng, size, difficulty, day (1-based; week = floor((day-1)/7)+1), current (player id whose turn it is),
  over: bool, winner: player id | null, pending: battle-in-waiting | null, nextId,
  map: { w, h, terrain: [key per tile, index y*w+x], road: [0|1 per tile] },
  players: [{ id, faction, human, name, color, res: {gold, wood, ore, crystal}, alive, daysNoTown, ai: personality,
              raidDay? (the day this rival last attacked a human) }],
  heroes: [hero], objects: [object], fallen: [names of dead heroes]
}
hero = { id, owner, name, faction, cls (DC3D.CLASSES key: DC3D.hero(cls)), x, y, mp, mpMax,
         atk, def, pow, kno, mana (max kno*10), xp, level, levelUps: [{level, choices:[stat, stat]}],
         army: [ {unit, count} | null ] x 7, spells: [spell keys] }
objects (all have id, type, x, y):
  town    { owner (player id | null), faction, name, built: [building keys], builtToday, avail: {unitKey: n},
            garrison: [7 slots] }
  mine    { res: 'gold'|'wood'|'ore'|'crystal', owner, guard: army | null }
  pile    { res, amount, guard: army | null }
  chest   { gold | xp, guard: army | null }
  neutral { army }
```

Terrain keys and costs: `D.TERRAIN` (`grass deadland lava rough forest sand rock snow swamp`, obstacles `water
mountain`). A faction's own terrain (`D.FACTIONS[f].terrain`) costs its heroes 100; a road step 70; a diagonal
step x1.41. Unit stats: `D.UNITS[key]` = `{ key, name, faction, tier, model, hp, atk, def, dmg:[min,max], spd,
growth, cost:{gold, ore|crystal|wood}, abilities:[...] }`; `D.FACTIONS[f].units` lists its 7 keys, weakest first.
The 3D figure is `DC3D.creature(D.UNITS[key].model)`. Ability texts: `D.ABILITIES`. Building names for a town:
`D.buildingName(faction, key)`; costs and requirements: `D.BUILDINGS[key]` (`{cost, needs, dwelling?, guild?,
income?}`).

## Player actions on the map

All take the state first, act for `st.current`, and return `{ ok, reason }` or events. None of them throw.

| Action | Call |
|---|---|
| Path preview | `R.findPath(st, heroId, x, y)` -> `{ steps: [{x, y, cost, total, today, day}], cost, today, days }` or null. `today` steps are walkable now (draw them green, the rest by day). |
| Move highlight | `R.reachableToday(st, heroId)` -> `[{x, y, cost}]` |
| Move | `R.moveHero(st, heroId, x, y)` -> `{ events, battle, arrived, error? }` (see below) |
| Build (1 a day) | `R.canBuild(st, townId, key)` -> `{ok, reason}`; `R.build(st, townId, key)` |
| Recruit | `R.recruitable(st, townId)` -> `[{unit, tier, avail, cost, max}]`; `R.recruit(st, townId, unitKey, count)` (into the garrison, or the visiting hero when the garrison is full) |
| Move troops | `R.moveTroops(st, from, fromSlot, to, toSlot, count?)`, `from`/`to` = `{hero: id}` or `{town: id}`; merges, or swaps whole stacks. A hero in a town, or two heroes next to each other. |
| Tavern | `R.hireHero(st, townId)` (needs a tavern, `D.HERO_COST` gold, an empty town square, fewer than `D.MAX_HEROES`) |
| Market | `R.tradeQuote(give, get, amount)`; `R.trade(st, give, get, amount)` (needs a market in any of your towns) |
| Level-up | `hero.levelUps[0].choices` -> `R.chooseLevel(st, heroId, 0 or 1)` (stats: `R.STAT_NAMES`) |
| End the turn | `R.endTurn(st)` -> events |
| Info | `R.income(st, pid)`, `R.towns(st, pid)`, `R.heroesOf(st, pid)`, `R.hero(st, id)`, `R.obj(st, id)`, `R.objAt(st, x, y)`, `R.heroAt(st, x, y)`, `R.armyStrength(army, hero)` (a threat estimate), `R.townGuard(town)`, `R.townDefenders(st, town)` -> `{army, hero}` (who fights if it is attacked), `R.guildLevel(town)`, `R.diff(st)` |

`moveHero` walks as far as today's movement points allow, one event `{type:'move', hero, path:[{x,y}...]}` for the
walk, then what happens on the last tile:

| Event | When |
|---|---|
| `{type:'pickup', hero, res, amount, obj}` or `{type:'pickup', hero, xp, obj}` | a pile or chest taken (`xp` also gives `{type:'xp'}` and maybe `{type:'levelUp', hero, level, choices}`) |
| `{type:'flag', hero, obj, res, owner}` | a mine flagged (it pays every day from then on) |
| `{type:'visit', hero, town, learned:[spells]}` | an own town entered (the mage guild teaches its spells and refills mana) |
| `{type:'meet', hero, other}` | an own hero reached (the walker stops next to it: open the exchange screen) |
| `{type:'capture', hero, town, from, owner}` | a town taken |
| `{type:'battle', hero, kind, x, y, obj, target}` | a fight: the hero stops next to it, `st.pending` is set and `result.battle` is that same object |

Your own unguarded mines can be walked over; every other object and hero ends a path.

### Fighting a battle from the map

```js
var r = R.moveHero(st, heroId, x, y);
if (r.battle) {
  var b = R.startBattle(st);          // DH.battle object, the walking hero is side 0 (left)
  // ...play it in 3D: B.act / B.aiAct until b.over (see below), or B.quick(b) for quick combat...
  var events = R.resolveBattle(st, b);  // survivors, xp, the loser's hero removed, town captured, loot taken
}
// or in one go: R.quickBattle(st)
```

`st.pending.kind` is `'neutral' | 'guard' | 'hero' | 'town'`. A town is defended by the visiting hero's stacks, then
the garrison's, then its townsfolk guard in the army places left free (`R.townGuard(town)`: two weeks of its tier 1
and one of tier 2, twice that behind walls; it costs nothing and is whole again at every attack). Map
events after a battle: `{type:'battleResult', winner, kind, hero, result}`, `{type:'heroDefeated', hero, owner,
name}`, `{type:'xp'}`, `{type:'levelUp'}`, plus the loot or capture events above. `b.map = {kind, terrain}` tells
the battle view which backdrop to build.

### Days, weeks, the end

`R.endTurn(st)` returns `{type:'turnEnd', player}`, and after the last player `{type:'day', day, week, newWeek}`
(income paid, movement and mana restored, on day 8, 15 ... `newWeek` with creature growth), then
`{type:'turnStart', player, day}`. `{type:'eliminated', player}` and `{type:'gameOver', winner}` can come from
`endTurn`, `moveHero` or `resolveBattle`. A player is out when it has no town and no hero, or after 7 days without a
town (`player.daysNoTown`). A player with a town and no hero left gets a captain for free at the next dawn:
`{type:'hire', hero, town, free: true}` among the day's events. The last player standing wins (`st.over`,
`st.winner`).

## The AI's turn

```js
// simplest: the AI plays the whole day, battles by quick combat
var events = DH.ai.playTurn(st); R.endTurn(st);

// to show the moves and let the human fight when attacked:
var it = DH.ai.turnSteps(st), step;
while (!(step = it.next()).done) {
  play(step.value.events);                      // building, recruiting, moves, battle results
  if (step.value.battle) {                      // an AI hero attacks a human hero or town: st.pending is set
    var b = R.startBattle(st);                  // the human side has ai:false, the AI side ai:true
    /* ...the human fights it... */
    play(R.resolveBattle(st, b));               // if st.pending is still set at next(), it is quick-resolved
  }
}
R.endTurn(st);
```

AI personalities live in `D.FACTIONS[f].ai` (`aggression`, `reserve`, `magic`, `economy`); a copy is in
`player.ai`. How early and how readily a rival goes for another player comes from the difficulty row: no attacks on
towns through day `townPeace` or on heroes in the field through `heroPeace` (between rivals too), and against a
human an `edge` in strength, a `loss` limit and a `raidGap` between attacks. From day 15 only a rival's strongest
hero collects the troops waiting in its towns. In battle the AI holds a stack back in rounds 1 and 2 rather than
step into reach of an enemy that would strike it first (unless the enemy has shooters).

## Battles

Grid: 15 x 11 hexes in "odd-r" offset coordinates (odd rows shifted half a hex right). A hex is its index
`i = r * 15 + c`; `B.hexCR(i)` -> `{c, r}`, `B.idx(c, r)`, `B.neighbors(i)`, `B.dist(a, b)`. The attacker (side 0)
starts in column 0 facing +c, the defender in column 14. To place a hex in 3D:
`x = c + (r & 1) * 0.5`, `z = r * 0.866`.

```js
var b = B.create({ attacker: {army, hero, owner, ai, name}, defender: {...}, seed, obstacles: true | false | [hexes] });
play(b.startEvents);                 // {type:'round'}, {type:'turn'} for the first stack
while (!b.over) {
  var s = B.stack(b, b.active);
  var events = b.sides[s.side].ai ? B.aiAct(b) : B.act(b, chosenAction);
  play(events);
}
var result = B.result(b);            // also in the final {type:'end'} event
```

Battle state: `b.stacks[] = { id, side, unit, count, startCount, hp (of the top creature), hex, slot (army slot,
-1 for summons), summoned, alive, retaliations, waited, acted, defending, buffs: [{spell, stat, amount, rounds}] }`,
`b.sides[] = { name, owner, hero: {name, atk, def, pow, kno, mana, spells} | null, ai, cast, morale }`,
`b.obstacles` (hexes), `b.round`, `b.active` (stack id), `b.over`, `b.winner` (0 | 1).

What the active stack can do: `B.actions(b)` -> `{ unit, move: [hexes], attack: {targetId: [fromHexes]}, shoot:
[targetIds], wait: bool, defend: true, spells: [keys the hero can afford this round] }`. Also `B.reachable(b, id)`,
`B.path(b, id, hex)`, `B.attackHexes(b, id, targetId)`, `B.canShoot(b, id)`, `B.canTarget(b, side, spell, target)`,
`B.expectedDamage(b, attacker, defender, {ranged})` (for a damage preview).

Actions for `B.act(b, action)` (it throws an Error for an illegal one):

| Action | |
|---|---|
| `{type:'move', to: hex}` | |
| `{type:'attack', target: stackId, from?: hex}` | walks to `from` (default: the nearest free hex next to the target) and strikes |
| `{type:'shoot', target: stackId}` | ranged stacks with no enemy next to them |
| `{type:'wait'}` | acts again at the end of the round (once a round) |
| `{type:'defend'}` | +25% defense until its next turn |
| `{type:'cast', spell, target: stackId \| hex \| null}` | the hero's spell (once a round, during any of its side's turns); does not end the turn |

### Battle events (in order; play them back one after another)

| Event | Fields |
|---|---|
| `round` | `round` |
| `turn` | `unit, round, side, extra?` (`extra`: a second action from high morale) |
| `move` | `unit, path: [hexes from start to end], fly` (a flier's path is just `[from, to]`) |
| `attack` | `unit, target, strike (1 or 2), from, to` (melee strike; play the attack anim, damage lands at `hitTime`) |
| `retaliate` | `unit, target, strike, from, to` (the target strikes back) |
| `shoot` | `unit, target, strike, from, to, penalty` (fire `DC3D.projectile`; `penalty`: half damage at long range) |
| `damage` | `unit, dmg, killed, count (left), hp (top creature), source (stack id or 'spell'), lucky?, half?, breath?, spell?` |
| `death` | `unit` (the stack is gone: death anim, the body stays) |
| `heal` | `unit, amount, revived, count, hp, source ('regen' \| 'lifeDrain' \| 'spell')` |
| `morale` | `unit, good` (good: it acts again; bad: it falters and loses its turn) |
| `wait`, `defend` | `unit` |
| `spell` | `side, spell, target (stack id, hex or null), amount` (play the hero's cast anim) |
| `buff` | `unit, spell, stat, amount, rounds` |
| `summon` | `unit (new stack id), side, unitKey, count, hex` (add a figure) |
| `end` | `winner, reason ('destroyed' \| 'rounds' \| 'stalled'), result` |

`B.result(b)` = `{ winner, rounds, reason, sides: [{ survivors: [{slot, unit, count}], losses: [{unit, count}], xp,
mana }] }`.

Rules in short: initiative by speed each round (ties: attacker first); stacks that wait act at the end of the round
in reverse order (the last to wait acts first, so the fastest stack has the last word); a stack moves up to its speed (fliers ignore
blocking); a defender strikes back once a round; damage = count x roll x (attack vs defense: +5% a point over, -2.5%
a point under, between x0.3 and x4) x (0.5 for shooters in contact or beyond 10 hexes); the top creature takes the
leftover. Abilities: `ranged flying noRetaliation doubleStrike regen lifeDrain (half the damage) breath undead`.
Luck: 1 in 10 strikes does double damage. Morale: +1 for a one-faction army, -1 for three factions or living with
undead; each point is a 10% chance a turn to act again (or to falter); undead are immune. A battle that reaches
round 50 goes to the side with more strength left.

## Map generator

`M.generate({seed, size, factions})` -> `{ map, objects, starts: [{x, y, town, faction}], nextId }`; `R.newGame`
uses it. `M.reachableFrom(map, objects, x, y)` floods the walkable tiles (towns stop it).

## Tests and tools

- `node test/run.js` - the rule tests (`quick` skips the balance sim, the pace sim and the AI games); exit code 1 on
  failure.
- `node test/sim.js [battles] [--seed N]` - the balance matrix, with the worst pairing of each band;
  `node test/sim.js 300 --tune 12` re-tunes `D.COST_TUNE` / `D.HP_TUNE` (per faction and band) and `D.UNIT_TUNE`
  (per unit: `[cost, hp]` multipliers) - paste the printed tables into data.js; `node test/sim.js 300 --edge` shows
  how steep battles are (the win rate of a 10% and a 20% bigger army).
- `node test/pace.js [seeds] [--sizes S,M,L] [--diff easy,normal,hard]` - the pace table: the day a passive human's
  town first falls; `node test/pace.js 12 --aivai` - the length of 4-player games between rivals.
