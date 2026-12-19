/* ==========================================================================
 * DEPTHCRAWL IDLE - core.js  (game simulation; no DOM, no clock, no Math.random)
 * ==========================================================================
 * Classic script: sets globalThis.DCCore (and module.exports under Node).
 * Everything is deterministic: time enters only as `dt`, randomness comes from
 * a seeded PRNG whose state lives in the save.
 *
 * ---- LIFECYCLE -----------------------------------------------------------
 *   DCCore.VERSION                       save-format version (integer)
 *   DCCore.create(rosters, {seed})  -> state     new game
 *   DCCore.load(rosters, json)      -> state     json = string or object. Never
 *        throws. On garbage returns a fresh state with state.loadError = string
 *        (null when fine). Partial / old saves are repaired field by field.
 *   DCCore.save(state)              -> string    plain JSON (no events/errors)
 *   DCCore.tick(state, dt)                       advance dt seconds. Sub-steps
 *        at <=0.1s; a dt above 30s is fast-forwarded analytically (full rate,
 *        events suppressed, one {t:'catchup'} event carrying the summary).
 *   DCCore.applyOffline(state, seconds) -> summary   capped + efficiency-scaled
 *        fast-forward for the "while you were away" dialog:
 *        {requested, seconds, capped, cap, efficiency, gold, xp, kills, bosses,
 *         elites, deaths, levels, items, depthFrom, depthTo, depthGained, tradeXp,
 *         tradeLevels:{mining,fishing,woodcutting,foraging}, achievements:[id],
 *         mats:{ore,fish,logs,herbs}, potionsUsed:{potionId:n}}
 *        (gold/xp/kills = gained; levels = hero levels; depth* = maxDepth;
 *         tradeLevels = levels gained per trade; mats = materials gained (trade
 *         output at full rate like trade xp, elite/boss drops at the efficiency);
 *         potionsUsed = auto-drunk; elites may be fractional (averaged);
 *         no events are emitted)
 *   DCCore.drainEvents(state)       -> array     returns + clears state.events
 *   DCCore.format(n) -> '1.23K'     DCCore.formatTime(sec) -> '1h 02m'
 *
 *   rosters = {dungeon,beast,swamp,desert,tundra,sea,human,cultist,construct,
 *   undead}: arrays of 20 {lvl,nm,hd,xp,undead,abilities,...}. Only nm, lvl,
 *   hd, xp, undead, abilities are read; missing rosters/fields fall back to
 *   `dungeon`, then to a built-in table. Rosters are NOT stored in the state.
 *
 * ---- STATE (plain JSON; read freely, mutate only through actions) --------
 *   v, seed, rng, nextId, gold, shards, runes, depth, maxDepth (deepest
 *   unlocked this run), kills (at this depth), sCd (strike cooldown),
 *   hero{lvl,xp,hp,atkT,dead,stun}, mon{hp,max,boss,tl,atkT,n,spawn},
 *   training{id:lvl}, party{id:lvl}, pT[], gear{slot:item|null}, inv[item],
 *   auto{descend,equip,salvage}, trades{active,xp{id:xp}}, runeUp{id:lvl},
 *   ach{id:1}, stats{...}, run{time,stall}, events[] (not saved),
 *   mats{ore,fish,logs,herbs} (floats), potions{potionId:n}, buffs{potionId:{t,p}}
 *   (t = seconds left, 0 = off; p = strength), autoDrink{potionId:bool},
 *   gems{gemType:[chipped,cut,brilliant]}, reagents{chisel,punch}
 *   mon also has el:[eliteMod] (elite modifiers), sh/shm (shield), lc (1 = a split
 *   copy), cp/cph (split copies still to come and their health); tl = boss timer,
 *   or for an elite / copy the seconds before it slips away
 *   item = {id, s:itemSlot, n:name, q:0..4, il, up, a:[[affixId, roll]],
 *           g:[gemId] (socketed, gemId = type + tier e.g. 'ruby2'), x:0|1 (punched)}
 *
 * ---- ACTIONS  DCCore.actions.X(state, ...) -> boolean (false = refused) --
 *   strike()                      manual hit (2x hero damage, can crit; 0.2s
 *                                 cooldown, counted in game time via tick)
 *   buyTraining(id, count=1)      count = integer or 'max'
 *   levelParty(id, count=1)       level 0 -> 1 hires; needs previous member hired
 *   hire(id)                      = levelParty(id, 1) when not yet hired
 *   equip(itemId, [slot])         from inventory; rings: slot 'ring1'|'ring2'
 *                                 optional (default: empty, else weaker ring)
 *   unequip(slot)                 needs a free inventory cell
 *   salvage(itemId)               inventory item -> gold + shards
 *   salvageAll(maxQuality=4)      salvage every inventory item with q <= max
 *   equipBest()                   equip every inventory upgrade
 *   reforge(slot)                 +1 upgrade on the equipped item (costs shards)
 *   setTrade(id)                  switch the active trade
 *   setDepth(d)                   travel to any depth 1..maxDepth (resets the
 *                                 kill count; with autoDescend on the hero walks
 *                                 back down after each quota - turn it off to farm)
 *   descend()                     stairs down (needs depth<maxDepth)
 *   ascendStairs()                one depth up (towards the surface)
 *   toggleAuto(key, [value])      key = 'descend' | 'equip'
 *   setAutoSalvage(q)             0 = off, else auto-salvage drops with q < q
 *   buyRune(id, count=1)          permanent rune upgrade ('max' allowed)
 *   ascend()                      prestige (see view.prestige): needs depth 30
 *                                 cleared this run. Resets gold, shards, depth,
 *                                 training, party, gear, inventory, hero level;
 *                                 keeps trades, runes, rune upgrades,
 *                                 achievements, stats and the auto settings, and
 *                                 the Workshop: materials, potions (and running
 *                                 buffs), gems (socketed ones return to the
 *                                 stash) and reagents.
 *   craft(recipeId, count=1)      count = n | 'max'; recipes in DEFS.recipes:
 *                                 potion ids, gem ids ('ruby1' cuts a Chipped Ruby
 *                                 from ore; 'ruby2'/'ruby3' combine three of the
 *                                 tier below + logs), 'chisel', 'punch'
 *   drink(potionId)               refused while that kind is already active
 *   setAutoDrink(potionId, [on])  re-drink from stock whenever it runs out (also
 *                                 offline / catch-up); with stock it drinks at once
 *   socket(itemId, gemId)         equipped or pack item with a free socket
 *   unsocket(itemId, index)       costs BAL.unsocket[tier-1] shards; back to stash
 *   chisel(itemId, affixIndex)    uses a Chisel: that affix becomes a new random
 *                                 one (not a duplicate) with a new roll
 *   punch(itemId)                 uses a Socket Punch: +1 socket (once per item)
 *
 * ---- VIEWS  DCCore.view.X(state) : pure getters --------------------------
 *   monster  -> {depth, biome, index, nm, name, lvl, undead, alive, spawnIn,
 *                hp, maxHp, isBoss, bossTimeLeft, bossTime,
 *                isElite, isCopy, elite:[{id,name,desc}], shield, shieldMax,
 *                enraged, fleeIn, fleeTime,
 *                abilities:[{id,name,desc}]}     (biome = roster key actually
 *                used, index = roster entry 0..19; name = boss name, elite name
 *                ('Shielded orc'), 'lesser orc' for a split copy, or nm)
 *   hero     -> {level, xp, xpNext, hp, maxHp, dead, reviveIn, stunned,
 *                damage, attackSpeed, critChance, critMult, regenPerSec,
 *                armor, damageReduction, goldMult, xpMult, dropChance,
 *                allDamageMult, heroDps, partyDps, totalDps, strikeDamage,
 *                strikeReady, breakdown:[{id,name,dps,share}],
 *                resist:{poison,cold,heat,shadow}}  (0..1; every number here
 *                already includes the current region's hazard)
 *   progress -> {depth, maxDepth, kills, quota, canDescend, canGoUp,
 *                isBossDepth, bossPending, nextBossDepth, autoDescend,
 *                runTime, stall, biome:<biome(depth)>, hazard:<hazard()>}
 *                (quota is 1 while a boss is pending; stall = seconds since
 *                maxDepth last grew)
 *   biome(depthOrState) -> {key, name, desc, cycle, start, end, index, isBossDepth}
 *   hazard(state, [depth]) -> null (the Dungeon) | {id, name, res (null = cannot
 *                be resisted), resName, resistance, strength, effect, effectText,
 *                fullText, counter, cycle}  (strength = at 0 resistance, effect =
 *                with yours; texts are whole sentences)
 *   rates    -> {killTime, killsPerSec, goldPerSec, xpPerSec, goldPerKill,
 *                bossKillTime, bossWinnable, bossSafe, safe}  analytic estimate here
 *                (bossWinnable = beats the timer; bossSafe/safe = hero survives)
 *   training -> [{id,name,desc,level,maxLevel,maxed,cost,affordable,unlocked,
 *                 effect,nextEffect,effectText,nextText,nextMilestone,
 *                 dDps,dHp,dGold}]   (d* = relative gain of +1 level, e.g. 0.07)
 *   party    -> [{id,name,cls,desc,support,level,hired,unlocked,cost,
 *                 affordable,dps,nextDps,share,milestoneMult,nextMilestone,
 *                 supportText,dDps,dHp,dGold}]
 *   bulk(state, kind, id, count) -> {count, cost, affordable}
 *                 kind = 'training'|'party'|'rune'|'craft', count = n|'max'
 *                 (craft: cost = {material|shards|gemId: total})
 *   runes    -> {runes, earned, rows:[{id,name,desc,level,maxLevel,maxed,cost,
 *                 affordable,effectText,nextText}]}
 *   trades   -> {active, rows:[{id,name,desc,level,xp,xpIntoLevel,xpForLevel,
 *                 progress,bonus,bonusText,nextMilestone,active,xpPerSec,
 *                 mat,matName,matPerMin}]}   (matPerMin: produced while active)
 *   workshop -> {mats:[{id,name,trade,count,perMin}],
 *                potions:[{id,name,short,res,stock,active,timeLeft,duration,
 *                          strength,effectText,autoDrink}],
 *                gems:[{id,name,color,label,tiers:[{id,tier,name,count,value,text}]}],
 *                reagents:[{id,name,desc,count}],
 *                recipes:[{id,group:'potion'|'gem'|'reagent',name,desc,
 *                          cost:[{k,name,n,have,ok}],have,max,affordable}]}
 *   buffs    -> [{id,name,short,res,timeLeft,duration,strength,effectText,stock,autoDrink}]
 *   inventory-> {cap, count, shards, autoEquip, autoSalvage, items:[itemView]}
 *   gear     -> [{slot, slotName, item:itemView|null}]
 *     itemView = {id, slot (item slot), name, q, quality, color, il, up, maxUp,
 *                 equipped, stats:[{k,label,value,text,base,baseText}], salvage:{gold,shards},
 *                 affixes:[{index,k,label}], sockets, punched, canPunch,
 *                 gems:[{index,id,name,color,text,unsocketCost}],
 *                 (base/baseText = the stat before any reforge; equal to value when unforged)
 *                 reforgeCost (equipped only, null at max),
 *                 compare:{slot, dDps, dHp, dGold, dXp, dArmor, upgrade}}
 *                 (compare = relative change if equipped; inventory items only)
 *   prestige -> {available, requiredDepth, runesNow, runesNext, nextAt,
 *                runes, ascensions, startDepth, cleared}
 *   achievements -> [{id,name,desc,bonusText,done,progress}]
 *   stats    -> [{id,label,value,text}]
 *   settings -> {autoDescend, autoEquip, autoSalvage}
 *   offline  -> {cap, efficiency}
 *
 * ---- RULES THE UI SHOULD KNOW ---------------------------------------------
 *   - Kill `quota` (10) monsters at the deepest depth to unlock the next one.
 *     Every 5th depth is a boss (30s timer) until it has been beaten once;
 *     timer out -> pushed back one depth (auto-descend will retry after 10
 *     kills). Hero death -> back one depth, 5s revive, autoDescend turned OFF.
 *   - Party members must be hired in order. Might / Vitality / party levels
 *     double at 10, 25, 50 and x5 at 75, 100, 125, ...
 *   - 2+ equipped Set-quality items: +6% damage and health per Set piece.
 *   - Elites: from depth 6 a plain monster is an elite with chance 10% (+0.05%
 *     per depth, max 20%): one modifier (DEFS.eliteMods), two past depth 200.
 *     x3 health, x1.2 damage, x4 gold and xp, better drops, half the time a
 *     material of the region. Not slain in 45 s: it slips away (no kill).
 *     Splitting: two lesser copies (35% of its health) follow one after the
 *     other; each pays a quarter of a plain kill, drops nothing and does not
 *     count toward the quota (they stay behind if auto-descend leaves).
 *   - Hazards: every region but the Dungeon has one (DEFS.hazards), x1.5 more
 *     per 200-depth cycle (capped); resistance r scales it by (1 - r). Savage
 *     and Drilled Ranks cannot be resisted. Resistances: gear affixes (from the
 *     hazard's first depth), Diamonds, tonics.
 *   - Gems multiply on their own (a Ruby is x(1+v) all damage); sockets by
 *     quality DEFS.sockets (+1 punched). Equipping over a socketed item moves
 *     its gems into the new one's free sockets; salvage/Ascend stash them.
 *   - Potions last 600 s of game time, strength x(1 + 1% per Foraging level).
 *   - Materials: the active trade makes 0.8/min + 0.025/min per level (x Void
 *     trade speed); bosses drop 3 of the region's material + 1 other.
 *   - Big numbers are clamped at 1e300; nothing in the state is ever NaN/Inf.
 *     (view.rates().bossKillTime / killTime may be Infinity = "cannot kill".)
 *
 * ---- EVENTS  (state.events, bounded to 256; drain every frame) -----------
 *   {t:'spawn', nm, boss, depth}        {t:'hit', dmg, crit, src}  src='hero'|
 *   {t:'miss', src}                        'strike'|<party id>
 *   {t:'heroHurt', dmg, kind, hits}  kind='hit'|'spell'|'breath'
 *   {t:'kill', nm, boss, gold, xp, depth}
 *   {t:'bossStart', nm, depth, time}    {t:'bossFail', depth}
 *   {t:'bossKill', nm, depth}           {t:'depth', depth, from, biome}
 *   {t:'loot', item, auto}  auto = null|'equipped'|'salvaged'
 *   {t:'levelUp', level}                {t:'tradeLevel', trade, level}
 *   {t:'achievement', id, name}         {t:'death', depth}   {t:'revive'}
 *   {t:'ascend', runes, depth}          {t:'catchup', ...summary}
 *   spawn and kill also carry elite:[mod]|null and copy:bool; hit carries
 *   shield (the part the shield took; dmg includes it)
 *   {t:'split', nm, n}   {t:'flee', nm}   {t:'shieldBreak'}
 *   {t:'potion', id, name, auto}   {t:'buffEnd', id, name}   {t:'craft', id, name, n}
 *
 * ---- DEFS (static tables for the UI) -------------------------------------
 *   DEFS.training [{id,name,desc,max}]   DEFS.party [{id,name,cls,desc,support,
 *   baseCost,baseDps}]   DEFS.runes [{id,name,desc,max,color}]
 *   DEFS.trades [{id,name,desc,bonus}]   DEFS.achievements [{id,name,desc,
 *   bonusText}]   DEFS.qualities [{id,name,color,mult,affixes}]
 *   DEFS.slots [{id,name,item}]   DEFS.biomes [{key,name,desc}]
 *   DEFS.abilities {id:{name,desc}}   DEFS.affixes {id:{label}}
 *   DEFS.materials [{id,name,trade}]   DEFS.potions [{id,name,short,res,stat,
 *   base,cost,desc}]   DEFS.gems [{id,name,stat,vals,color,label}]
 *   DEFS.gemTiers   DEFS.reagents [{id,name,cost,desc}]   DEFS.recipes
 *   [{id,group,name,cost}]   DEFS.sockets [by quality]   DEFS.eliteMods
 *   {id:{name,desc}}   DEFS.hazards {biomeKey:{id,name,res,base,max}}
 *   DEFS.resTypes [{id,name}]
 *   DEFS.balance (the BAL constants)
 * ========================================================================== */
(function () {
'use strict';

var VERSION = 2;

// ============================ SECTION: BALANCE ============================
var BAL = {
  quota: 10,            // kills to unlock the stairs
  bossEvery: 5, bossTime: 30, bossHp: 8, bossGold: 12, bossXp: 8, bossDmg: 1.2,
  spawnDelay: 0.35, reviveTime: 5, strikeMult: 2, strikeCd: 0.2,
  monHp: 8, hpEarly: 1.50, hpLate: 1.22, hpTau: 40, // monster HP: x1.50/depth at first, easing to x1.22
  gold: 2.5, goldGrowth: 1.08,        // gold per kill per depth
  xp: 3, xpGrowth: 1.15,              // xp per kill per depth
  monDmg: 1.5, dmgEarly: 1.30, dmgLate: 1.17, dmgTau: 30, monInterval: 1.5, // monster damage per swing
  xpNeed: 25, xpNeedGrowth: 1.22,     // hero level curve
  lvlBonus: 0.03,                     // +3% damage and HP per hero level
  heroDmg: 4, mightDmg: 1.5, heroHp: 60, vitHp: 12, leadership: 0.05,
  costGrowth: 1.07, lateMilestone: 5,                  // party / Might / Vitality
  dropChance: 0.04, invCap: 24, maxUp: 10, upBonus: 0.1,
  ascendDepth: 30,                    // must clear this depth to Ascend
  runeBase: 4, runeMul: 1, runeExp: 0.85,
  ash: 0.5, bone: 0.5, ironDepth: 5, ironHp: 0.5,
  offlineCap: 12 * 3600, voidCap: 2 * 3600, offlineEff: 0.5, voidEff: 0.05, voidTrade: 0.1,
  tradeXp: 1.5, tradeXpLvl: 0.05,
  // materials: the active trade's material per second = (matRate + matLvl * (level - 1)) x Void trade speed
  matRate: 0.8 / 60, matLvl: 0.025 / 60, bossMat: 3, bossMatOther: 1, eliteMat: 0.5,
  potionTime: 600, potionLvl: 0.01,     // buff seconds; strength x(1 + 1% per Foraging level above 1)
  unsocket: [2, 5, 12],                 // shards to take a gem out, by tier
  // elites: from depth eliteFrom, chance eliteChance rising eliteGrow per depth to eliteMax; 2 modifiers past depth 200
  eliteFrom: 6, eliteChance: 0.10, eliteGrow: 0.0005, eliteMax: 0.20, eliteHp: 3, eliteGold: 4, eliteXp: 4, eliteDmg: 1.2,
  eliteDrop: 0.15, eliteDropMul: 1.5, eliteFind: 0.5, eliteFlee: 45,
  shield: 0.3, eliteRegen: 0.025, vampire: 0.05, armour: 0.006, armourMin: 0.2, enrage: 1.5,
  splitN: 2, splitHp: 0.35, splitReward: 0.25,
  hazardCycle: 0.5,                     // hazards: x(1 + 0.5 per 200-depth cycle)
  maxRealDt: 30, step: 0.1, maxEvents: 256, big: 1e300
};

var BIOMES = [
  { key: 'dungeon',   name: 'The Dungeon',     desc: 'Rat-gnawed halls beneath the keep.' },
  { key: 'beast',     name: 'The Wildwood',    desc: 'Root-choked caverns full of teeth.' },
  { key: 'swamp',     name: 'The Mire',        desc: 'Black water and things that breathe it.' },
  { key: 'desert',    name: 'The Sunken Sands', desc: 'Tombs the dunes swallowed whole.' },
  { key: 'tundra',    name: 'The Frostdeep',   desc: 'Ice older than the mountain.' },
  { key: 'sea',       name: 'The Drowned Halls', desc: 'Flooded vaults where the tide never leaves.' },
  { key: 'human',     name: 'The Fallen Keep', desc: 'A garrison that forgot the war ended.' },
  { key: 'cultist',   name: 'The Temple Below', desc: 'Chanting, far down, getting closer.' },
  { key: 'construct', name: 'The Clockwork Mine', desc: 'Machines still digging for no one.' },
  { key: 'undead',    name: 'The Necropolis',  desc: 'The dead keep better order than the living.' }
];

// built-in roster (used when the art side supplies nothing usable)
var FALLBACK = [
  ['giant rat', 1, 10, 0, []], ['kobold', 1, 15, 0, ['packTactics']], ['goblin', 2, 25, 0, ['nimbleEscape']],
  ['skeleton', 2, 35, 1, ['vulnBludgeon']], ['orc', 3, 50, 0, ['aggressive']], ['gnoll', 4, 70, 0, ['rampage']],
  ['hobgoblin', 5, 95, 0, ['martialAdvantage']], ['ghoul', 6, 125, 1, ['paralyze', 'multiattack2']],
  ['bugbear', 7, 160, 0, ['surpriseAttack']], ['ogre', 9, 200, 0, []], ['wight', 10, 250, 1, ['multiattack2', 'drain']],
  ['wraith', 12, 310, 1, ['drain', 'incorporeal']], ['owlbear', 14, 380, 0, ['multiattack2']],
  ['troll', 16, 460, 0, ['regen', 'multiattack3']], ['manticore', 18, 550, 0, ['multiattack3']],
  ['wyvern', 21, 650, 0, ['multiattack2', 'poison']], ['hill giant', 24, 760, 0, []],
  ['hydra', 28, 900, 0, ['multiattack5']], ['lich', 32, 1100, 1, ['spellcast', 'paralyze', 'drain', 'multiattack3', 'legendary']],
  ['ancient dragon', 53, 1400, 0, ['multiattack3', 'breath', 'frightful', 'legendary']]
].map(function (r, i) { return { lvl: i + 1, nm: r[0], hd: r[1], xp: r[2], undead: !!r[3], abilities: r[4] }; });

var ABILITIES = {
  regen:            { name: 'Regeneration',     desc: 'Heals 3% of its health every second (1% for bosses).' },
  multiattack2:     { name: 'Multiattack x2',   desc: 'Two blows per swing (+40% damage).' },
  multiattack3:     { name: 'Multiattack x3',   desc: 'Three blows per swing (+80% damage).' },
  multiattack5:     { name: 'Multiattack x5',   desc: 'Five blows per swing (+160% damage).' },
  drain:            { name: 'Life Drain',       desc: 'Each swing heals it for 2% of its health.' },
  poison:           { name: 'Poison',           desc: 'Halves your regeneration while it lives.' },
  incorporeal:      { name: 'Incorporeal',      desc: '20% of all attacks pass straight through it.' },
  nimbleEscape:     { name: 'Nimble Escape',    desc: '10% of all attacks miss.' },
  breath:           { name: 'Breath Weapon',    desc: 'Every 5th swing is a breath for 2.5x damage that ignores armour.' },
  legendary:        { name: 'Legendary',        desc: 'Takes 20% less damage while above half health.' },
  frightful:        { name: 'Frightful Presence', desc: 'Your attack speed is reduced by 15%.' },
  paralyze:         { name: 'Paralysing Touch', desc: '15% chance per swing to stun you for a second.' },
  spellcast:        { name: 'Spellcaster',      desc: 'Every 4th swing is a spell for double damage that ignores armour.' },
  martialAdvantage: { name: 'Martial Advantage', desc: 'Hits 15% harder.' },
  aggressive:       { name: 'Aggressive',       desc: 'Hits 15% harder.' },
  rampage:          { name: 'Rampage',          desc: 'Hits 15% harder.' },
  packTactics:      { name: 'Pack Tactics',     desc: 'Hits 15% harder.' },
  surpriseAttack:   { name: 'Surprise Attack',  desc: 'Its first swing deals double damage.' },
  vulnFire:         { name: 'Vulnerable to Fire', desc: 'Wizard and Warlock deal +50% damage to it.' },
  vulnBludgeon:     { name: 'Brittle',          desc: 'Cleric and Paladin deal +50% damage to it.' }
};

var TRAINING = [
  { id: 'might',     name: 'Might',     desc: 'Raises the hero\'s own damage. Doubles at 10/25/50, x5 every 25 levels after.', base: 5,  r: BAL.costGrowth, max: 0 },
  { id: 'vitality',  name: 'Vitality',  desc: 'Raises maximum health. Same milestones as Might.', base: 8,  r: BAL.costGrowth, max: 0 },
  { id: 'swiftness', name: 'Swiftness', desc: '+3% attack speed per level.', base: 40, r: 1.3, max: 50 },
  { id: 'precision', name: 'Precision', desc: '+1% critical chance and +4% critical damage per level.', base: 60, r: 1.3, max: 45 },
  { id: 'fortune',   name: 'Fortune',   desc: '+3% gold from every kill per level.', base: 25, r: 1.15, max: 0 }
];

// The party: cls = Depthcrawl class name (for art). iv = seconds between hits.
var PARTY = [
  { id: 'fighter',   name: 'Brakka',  cls: 'Fighter',   baseCost: 80,   baseDps: 18,     iv: 1.0, desc: 'A steady shield-arm at the front.', support: 'Vanguard: the hero takes 15% less damage.' },
  { id: 'rogue',     name: 'Sly',     cls: 'Rogue',     baseCost: 250,  baseDps: 90,    iv: 0.6, desc: 'Quick knives, quicker fingers.', support: 'Pickpocket: +0.5% gold per level.' },
  { id: 'cleric',    name: 'Odwin',   cls: 'Cleric',    baseCost: 800,  baseDps: 200,   iv: 1.6, desc: 'Keeps the hero standing.', support: 'Mends the hero (0.5%+ of max health per second). Double damage to undead.' },
  { id: 'ranger',    name: 'Fenn',    cls: 'Ranger',    baseCost: 2500,  baseDps: 800,  iv: 0.9, desc: 'Never misses twice.', support: 'Hunter\'s Lore: +1% experience per level.' },
  { id: 'wizard',    name: 'Ilvane',  cls: 'Wizard',    baseCost: 8000,   baseDps: 1600,  iv: 2.0, desc: 'Slow, loud, decisive.', support: 'Arcane Focus: triple damage to bosses.' },
  { id: 'barbarian', name: 'Gruk',    cls: 'Barbarian', baseCost: 25e3,   baseDps: 8000,  iv: 1.3, desc: 'Finishes what the others start.', support: 'Rage: double damage to monsters below half health.' },
  { id: 'paladin',   name: 'Serah',   cls: 'Paladin',   baseCost: 100e3,   baseDps: 100e3,  iv: 1.5, desc: 'An oath in plate armour.', support: 'Aura: +2% hero max health per level. Double damage to undead.' },
  { id: 'warlock',   name: 'Mordrin', cls: 'Warlock',   baseCost: 400e3,  baseDps: 400e3,  iv: 1.8, desc: 'His patron asks for so little.', support: 'Hex: +10% all damage per milestone he reaches.' }
];

var RUNES = [
  { id: 'ash',  name: 'Ash',  color: '#9a9a96', max: 0,  base: 1, step: 0.5, desc: '+50% all damage per level.' },
  { id: 'bone', name: 'Bone', color: '#d9cba3', max: 0,  base: 1, step: 0.5, desc: '+50% gold per level.' },
  { id: 'iron', name: 'Iron', color: '#8fa3b8', max: 20, base: 2, step: 2, desc: 'Each run starts 5 depths deeper (with the gold of the floors skipped) and +50% max health per level.' },
  { id: 'void', name: 'Void', color: '#a689d1', max: 10, base: 3, step: 3, desc: '+2h offline time, +5% offline efficiency and +10% trade speed per level.' }
];

var TRADES = [
  { id: 'mining',      name: 'Mining',      per: 0.02,  bonus: 'damage',     desc: '+2% all damage per level; every 10th level multiplies the bonus by 1.1.' },
  { id: 'fishing',     name: 'Fishing',     per: 0.02,  bonus: 'health',     desc: '+2% max health per level (x1.1 every 10th level), and a little regeneration.' },
  { id: 'woodcutting', name: 'Woodcutting', per: 0.02,  bonus: 'gold',       desc: '+2% gold per level; every 10th level multiplies the bonus by 1.1.' },
  { id: 'foraging',    name: 'Foraging',    per: 0.015, bonus: 'experience', desc: '+1.5% experience per level (x1.1 every 10th level); half as much item find.' }
];
// RuneScape-style curve: TRADE_XP[L] = total xp needed to be level L (1..99)
var TRADE_XP = (function () {
  var t = [0, 0], pts = 0;
  for (var L = 1; L < 99; L++) { pts += Math.floor(L + 300 * Math.pow(2, L / 7)); t[L + 1] = Math.floor(pts / 4); }
  return t;
})();

var QUALITIES = [
  { id: 0, name: 'Normal', color: '#ffffff', mult: 1,   affixes: 0, w: 55 },
  { id: 1, name: 'Magic',  color: '#6aa9ff', mult: 1.5, affixes: 1, w: 28 },
  { id: 2, name: 'Rare',   color: '#ffd24a', mult: 2.2, affixes: 2, w: 12 },
  { id: 3, name: 'Set',    color: '#5fd07a', mult: 3.0, affixes: 2, w: 4 },
  { id: 4, name: 'Unique', color: '#d98a3a', mult: 4.5, affixes: 3, w: 1 }
];
var SLOTS = [
  { id: 'weapon', name: 'Weapon', item: 'weapon' }, { id: 'head', name: 'Head', item: 'head' },
  { id: 'chest', name: 'Chest', item: 'chest' }, { id: 'legs', name: 'Legs', item: 'legs' },
  { id: 'arms', name: 'Arms', item: 'arms' }, { id: 'necklace', name: 'Necklace', item: 'necklace' },
  { id: 'ring1', name: 'Ring', item: 'ring' }, { id: 'ring2', name: 'Ring', item: 'ring' }
];
// item slot -> main stats per il^0.75 (fractions; armor is flat, per il) + drop weight
var ITEM_SLOTS = {
  weapon:   { w: 2, main: { dmg: 0.08 } },
  head:     { w: 1, main: { hp: 0.06, armor: 1 } },
  chest:    { w: 1, main: { hp: 0.10, armor: 2 } },
  legs:     { w: 1, main: { hp: 0.06, armor: 1.5 } },
  arms:     { w: 1, main: { dmg: 0.04, armor: 1 } },
  necklace: { w: 1, main: { gold: 0.05, xp: 0.04 } },
  ring:     { w: 2, main: { dmg: 0.03, gold: 0.025 } }
};
var ITEM_SLOT_KEYS = Object.keys(ITEM_SLOTS);
// affix value = (base + il * itemLevel^0.75) * roll   (roll 0.5..1)
var AFFIXES = {
  dmg:     { label: 'all damage',      base: 0.05, il: 0.03,  pct: 1, suffix: 'of Slaying' },
  hp:      { label: 'max health',      base: 0.05, il: 0.05,  pct: 1, suffix: 'of the Bear' },
  gold:    { label: 'gold',            base: 0.05, il: 0.03,  pct: 1, suffix: 'of Greed' },
  xp:      { label: 'experience',      base: 0.05, il: 0.03,  pct: 1, suffix: 'of Insight' },
  crit:    { label: 'critical chance', base: 0.05, il: 0,     pct: 1, suffix: 'of Precision' },
  critDmg: { label: 'critical damage', base: 0.3,  il: 0.01,  pct: 1, suffix: 'of Ruin' },
  speed:   { label: 'attack speed',    base: 0.08, il: 0,     pct: 1, suffix: 'of Haste' },
  regen:   { label: 'health regen /s', base: 0.005, il: 0,    pct: 1, suffix: 'of Mending' },
  drop:    { label: 'item find',       base: 0.12, il: 0,     pct: 1, suffix: 'of Fortune' },
  // resistances: roll only on items of an item level at least `from` (the depth where that hazard first appears)
  resPoison: { label: 'poison resistance', base: 0.2, il: 0, pct: 1, suffix: 'of the Viper',     from: 41,  res: 'poison' },
  resHeat:   { label: 'heat resistance',   base: 0.2, il: 0, pct: 1, suffix: 'of the Salamander', from: 61, res: 'heat' },
  resCold:   { label: 'cold resistance',   base: 0.2, il: 0, pct: 1, suffix: 'of the Yeti',      from: 81,  res: 'cold' },
  resShadow: { label: 'shadow resistance', base: 0.2, il: 0, pct: 1, suffix: 'of the Dawn',      from: 141, res: 'shadow' }
};
var AFFIX_KEYS = Object.keys(AFFIXES);
function affixPool(il) { return AFFIX_KEYS.filter(function (k) { return !(AFFIXES[k].from > il); }); }
var STAT_LABEL = { dmg: 'all damage', hp: 'max health', gold: 'gold', xp: 'experience', armor: 'armour' };

// ---- materials, potions, gems, reagents (the Workshop) ----
var MATERIALS = [
  { id: 'ore', name: 'Ore', trade: 'mining' }, { id: 'fish', name: 'Fish', trade: 'fishing' },
  { id: 'logs', name: 'Logs', trade: 'woodcutting' }, { id: 'herbs', name: 'Herbs', trade: 'foraging' }
];
var MAT_KEYS = ['ore', 'fish', 'logs', 'herbs'];
var TRADE_MAT = { mining: 'ore', fishing: 'fish', woodcutting: 'logs', foraging: 'herbs' };
var REGION_MAT = { dungeon: 'ore', beast: 'logs', swamp: 'herbs', desert: 'ore', tundra: 'fish', sea: 'fish',
  human: 'logs', cultist: 'herbs', construct: 'ore', undead: 'herbs' };
var RES_TYPES = [{ id: 'poison', name: 'Poison' }, { id: 'cold', name: 'Cold' }, { id: 'heat', name: 'Heat' }, { id: 'shadow', name: 'Shadow' }];
var RES_KEYS = ['poison', 'cold', 'heat', 'shadow'];
// potions: one of each kind active at a time; strength = base x (1 + potionLvl x (Foraging level - 1)) when drunk
var POTIONS = [
  { id: 'might',     name: 'Potion of Might',   short: 'Might',     stat: 'dmg',  base: 0.20, cost: { herbs: 3, fish: 2, ore: 1 },  desc: 'all damage' },
  { id: 'vigour',    name: 'Potion of Vigour',  short: 'Vigour',    stat: 'hp',   base: 0.25, cost: { herbs: 3, fish: 3 },          desc: 'max health, +0.5% health regen /s' },
  { id: 'fortune',   name: 'Potion of Fortune', short: 'Fortune',   stat: 'gold', base: 0.30, cost: { herbs: 3, fish: 2, logs: 1 }, desc: 'gold' },
  { id: 'insight',   name: 'Potion of Insight', short: 'Insight',   stat: 'xp',   base: 0.30, cost: { herbs: 4, fish: 2 },          desc: 'experience' },
  { id: 'antivenom', name: 'Antivenom',         short: 'Antivenom', res: 'poison', base: 0.40, cost: { herbs: 3, fish: 2 },         desc: 'poison resistance' },
  { id: 'warming',   name: 'Warming Draught',   short: 'Warming',   res: 'cold',   base: 0.40, cost: { herbs: 2, fish: 2, logs: 2 }, desc: 'cold resistance' },
  { id: 'cooling',   name: 'Cooling Salve',     short: 'Cooling',   res: 'heat',   base: 0.40, cost: { herbs: 3, fish: 3 },         desc: 'heat resistance' },
  { id: 'blessed',   name: 'Blessed Water',     short: 'Blessed',   res: 'shadow', base: 0.40, cost: { herbs: 2, fish: 3, ore: 1 }, desc: 'shadow resistance' }
];
var POTION_KEYS = POTIONS.map(function (p) { return p.id; });
// gems: their bonus is a multiplier of its own (Ruby x(1 + v) all damage ...), Diamond adds to every resistance
var GEMS = [
  { id: 'ruby',     name: 'Ruby',     stat: 'dmg',    vals: [0.03, 0.07, 0.15], color: '#e0475a', label: 'all damage' },
  { id: 'emerald',  name: 'Emerald',  stat: 'hp',     vals: [0.04, 0.09, 0.20], color: '#4fc77a', label: 'max health' },
  { id: 'topaz',    name: 'Topaz',    stat: 'gold',   vals: [0.05, 0.12, 0.28], color: '#f0b43c', label: 'gold' },
  { id: 'sapphire', name: 'Sapphire', stat: 'xp',     vals: [0.05, 0.12, 0.28], color: '#4f8ff0', label: 'experience' },
  { id: 'diamond',  name: 'Diamond',  stat: 'resAll', vals: [0.06, 0.14, 0.30], color: '#dfeeff', label: 'all resistances' }
];
var GEM_KEYS = GEMS.map(function (g) { return g.id; });
var GEM_TIERS = ['Chipped', 'Cut', 'Brilliant'];
var SOCKETS = [0, 1, 1, 2, 2]; // by quality; a Socket Punch adds one more
var REAGENTS = [
  { id: 'chisel', name: 'Chisel',       cost: { logs: 4, ore: 4, shards: 10 }, desc: 'Rerolls one chosen affix of an item: a new random affix and roll for its item level.' },
  { id: 'punch',  name: 'Socket Punch', cost: { logs: 8, ore: 8, shards: 30 }, desc: 'Adds one socket to an item (one per item).' }
];
// every recipe: {id, group, name, desc, cost:{mat|shards: n, gem: gemId, gemN: n}}
var RECIPES = (function () {
  var out = [], i, t;
  for (i = 0; i < POTIONS.length; i++) out.push({ id: POTIONS[i].id, group: 'potion', kind: 'potion', name: POTIONS[i].name, cost: POTIONS[i].cost });
  for (i = 0; i < GEMS.length; i++) {
    var g = GEMS[i];
    out.push({ id: g.id + '1', group: 'gem', kind: 'gem', name: GEM_TIERS[0] + ' ' + g.name, cost: g.id === 'diamond' ? { ore: 8, logs: 2 } : { ore: 6 } });
    for (t = 2; t <= 3; t++) out.push({ id: g.id + t, group: 'gem', kind: 'gem', name: GEM_TIERS[t - 1] + ' ' + g.name, cost: { logs: t === 2 ? 2 : 5, gem: g.id + (t - 1), gemN: 3 } });
  }
  for (i = 0; i < REAGENTS.length; i++) out.push({ id: REAGENTS[i].id, group: 'reagent', kind: 'reagent', name: REAGENTS[i].name, cost: REAGENTS[i].cost });
  return out;
})();
function gemDef(gid) { if (typeof gid !== 'string' || gid.length < 2) return null; var d = byId(GEMS, gid.slice(0, -1)), t = Number(gid.slice(-1)); return d && t >= 1 && t <= 3 ? { def: d, tier: t } : null; }
function gemName(gid) { var g = gemDef(gid); return g ? GEM_TIERS[g.tier - 1] + ' ' + g.def.name : '?'; }

// ---- elites and hazards ----
var ELITE_MODS = {
  shielded:     { name: 'Shielded',     desc: 'A shield of 30% of its health must be broken first. Strike deals double damage to shields.' },
  regenerating: { name: 'Regenerating', desc: 'Heals 2.5% of its health every second.' },
  splitting:    { name: 'Splitting',    desc: 'On death it splits into two lesser copies (35% of its health each) that follow one after the other. They pay a quarter of a kill each and do not count toward the quota.' },
  enraged:      { name: 'Enraged',      desc: 'Below half health it deals 50% more damage and attacks 50% faster.' },
  vampiric:     { name: 'Vampiric',     desc: 'Every blow it lands heals it for 5% of its health.' },
  armoured:     { name: 'Armoured',     desc: 'Every hit deals 0.6% of its health less (a fifth always gets through): many small hits suffer, big blows and Strike shine.' }
};
var ELITE_KEYS = Object.keys(ELITE_MODS);
var ELITE_COMBOS = (function () { // every set of 1 and of 2 modifiers (estimate() averages over them)
  var one = [], two = [];
  for (var i = 0; i < ELITE_KEYS.length; i++) { one.push([ELITE_KEYS[i]]); for (var j = i + 1; j < ELITE_KEYS.length; j++) two.push([ELITE_KEYS[i], ELITE_KEYS[j]]); }
  return [one, two];
})();
// one standing hazard per region (not the Dungeon). x = base x (1 + 0.5 per cycle) x (1 - resistance), capped at `max`
var HAZARDS = {
  beast:     { id: 'savage',    name: 'Savage',        res: null,     base: 0.25,  max: 2,    text: function (x) { return 'Monsters attack ' + pct(x) + ' faster.'; } },
  swamp:     { id: 'miasma',    name: 'Miasma',        res: 'poison', base: 0.008, max: 0.05, text: function (x) { return 'You lose ' + pct(x) + ' of your max health every second.'; } },
  desert:    { id: 'scorching', name: 'Scorching',     res: 'heat',   base: 0.20,  max: 0.75, text: function (x) { return 'You and the party attack ' + pct(x) + ' slower.'; } },
  tundra:    { id: 'cold',      name: 'Bitter Cold',   res: 'cold',   base: 0.12,  max: 0.6,  text: function (x) { return 'You and the party attack ' + pct(x) + ' slower; your regeneration drops by ' + pct(Math.min(1, x * 4)) + '.'; } },
  sea:       { id: 'crushing',  name: 'Crushing Deep', res: 'cold',   base: 0.50,  max: 0.9,  text: function (x) { return 'Your armour counts for ' + pct(x) + ' less.'; } },
  human:     { id: 'drilled',   name: 'Drilled Ranks', res: null,     base: 0.30,  max: 0.75, text: function (x) { return 'The party deals ' + pct(x) + ' less damage (the hero is unaffected).'; } },
  cultist:   { id: 'curse',     name: 'Curse',         res: 'shadow', base: 0.50,  max: 0.9,  text: function (x) { return 'Your critical chance is cut by ' + pct(x) + ' and gold by ' + pct(x / 2) + '.'; } },
  construct: { id: 'furnace',   name: 'Furnace Heat',  res: 'heat',   base: 0.30,  max: 3,    text: function (x) { return 'You take ' + pct(x) + ' more damage.'; } },
  undead:    { id: 'undying',   name: 'Undying',       res: 'shadow', base: 0.015, max: 0.06, text: function (x) { return 'Monsters heal ' + pct(x) + ' of their health every second (bosses a third of that).'; } }
};
var RES_COUNTER = {
  poison: 'Poison resistance counters it: Antivenom, Diamonds and gear "of the Viper".',
  heat: 'Heat resistance counters it: Cooling Salve, Diamonds and gear "of the Salamander".',
  cold: 'Cold resistance counters it: Warming Draught, Diamonds and gear "of the Yeti".',
  shadow: 'Shadow resistance counters it: Blessed Water, Diamonds and gear "of the Dawn".'
};
var NO_COUNTER = {
  savage: 'It cannot be resisted: more health, armour and regeneration carry you through.',
  drilled: 'It cannot be resisted: the hero\'s own damage (Might, Strike) is untouched.'
};

var WEAPON_NAMES = ['Dagger', 'Club', 'Light Hammer', 'Mace', 'Quarterstaff', 'Sickle', 'Spear', 'Handaxe', 'Shortbow',
  'Shortsword', 'Scimitar', 'Warhammer', 'Longsword', 'Battleaxe', 'Morningstar', 'Rapier', 'War Pick', 'Flail',
  'Longbow', 'Halberd', 'Maul', 'Greataxe', 'Greatsword'];
var ARMOR_NAMES = [['Cloth', 0], ['Padded', 1], ['Leather', 1], ['Hide', 2], ['Studded Leather', 1], ['Chain Shirt', 2],
  ['Ring Mail', 3], ['Scale Mail', 2], ['Chain Mail', 3], ['Breastplate', 2], ['Splint', 3], ['Plate', 3]];
var ARMOR_NOUN = { // by weight class: cloth, light, medium, heavy
  head: ['Hood', 'Cap', 'Coif', 'Helm'], chest: ['Robe', 'Jerkin', 'Hauberk', 'Cuirass'],
  legs: ['Trousers', 'Leggings', 'Chausses', 'Greaves'], arms: ['Wraps', 'Bracers', 'Vambraces', 'Gauntlets']
};
var JEWEL_NAMES = ['Copper', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Mythril', 'Ancient'];
var TIER_PREFIX = ['', 'Fine ', 'Masterwork ', 'Runed ', 'Ancient ', 'Mythic ', 'Astral ', 'Void-forged '];
var RARE_PREFIX = ['Grim', 'Howling', 'Blighted', 'Gilded', 'Storm', 'Hollow', 'Ember', 'Dread', 'Pale', 'Thorned'];
var SET_NAMES = ['Ashen', 'Bonewrought', 'Ironbound', 'Voidtouched'];
var UNIQUE_NAMES = ['Kindled Edge', 'Warden\'s Oath', 'Gravecall', 'Last Lantern', 'The Long Dark', 'Stairbreaker',
  'Mourning Star', 'Deepfather\'s Gift', 'Ratking\'s Spite', 'Dragonsbane', 'Hollow Crown', 'Tidebinder'];
var BOSS_NAMES = ['Grimjaw', 'Skarn', 'Old Marrow', 'Vexa', 'Thurg', 'The Pale Warden', 'Mother Rot', 'Kazrith',
  'Ulmo the Deep', 'Brassmaw', 'Sister Null', 'Hrokk', 'The Unburied', 'Zeth', 'Ashmouth', 'Queen Sliver'];

var ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Blood',   desc: 'Kill your first monster.',        goal: 1,     stat: function (s) { return s.stats.kills; },      bonus: { dmg: 0.02 } },
  { id: 'blooded',     name: 'Blooded',       desc: 'Kill 100 monsters.',              goal: 100,   stat: function (s) { return s.stats.kills; },      bonus: { hp: 0.05 } },
  { id: 'slayer',      name: 'Slayer',        desc: 'Kill 1,000 monsters.',            goal: 1000,  stat: function (s) { return s.stats.kills; },      bonus: { dmg: 0.05 } },
  { id: 'butcher',     name: 'Butcher',       desc: 'Kill 10,000 monsters.',           goal: 10000, stat: function (s) { return s.stats.kills; },      bonus: { dmg: 0.10 } },
  { id: 'into_dark',   name: 'Into the Dark', desc: 'Reach depth 5.',                  goal: 5,     stat: function (s) { return s.stats.bestDepth; },  bonus: { gold: 0.05 } },
  { id: 'delver',      name: 'Delver',        desc: 'Reach depth 25.',                 goal: 25,    stat: function (s) { return s.stats.bestDepth; },  bonus: { dmg: 0.05 } },
  { id: 'deep',        name: 'Deep Places',   desc: 'Reach depth 50.',                 goal: 50,    stat: function (s) { return s.stats.bestDepth; },  bonus: { dmg: 0.10 } },
  { id: 'abyss',       name: 'The Abyss',     desc: 'Reach depth 100.',                goal: 100,   stat: function (s) { return s.stats.bestDepth; },  bonus: { dmg: 0.15 } },
  { id: 'bottomless',  name: 'Bottomless',    desc: 'Reach depth 200.',                goal: 200,   stat: function (s) { return s.stats.bestDepth; },  bonus: { dmg: 0.25 } },
  { id: 'boss_1',      name: 'Keep Breaker',  desc: 'Defeat a boss.',                  goal: 1,     stat: function (s) { return s.stats.bosses; },     bonus: { crit: 0.01 } },
  { id: 'boss_25',     name: 'Tower Breaker', desc: 'Defeat 25 bosses.',               goal: 25,    stat: function (s) { return s.stats.bosses; },     bonus: { dmg: 0.05 } },
  { id: 'level_10',    name: 'Seasoned',      desc: 'Reach hero level 10.',            goal: 10,    stat: function (s) { return s.stats.bestLevel; },  bonus: { hp: 0.05 } },
  { id: 'level_40',    name: 'Legend',        desc: 'Reach hero level 40.',            goal: 40,    stat: function (s) { return s.stats.bestLevel; },  bonus: { xp: 0.10 } },
  { id: 'rich',        name: 'Rich',          desc: 'Earn 10,000 gold in total.',      goal: 1e4,   stat: function (s) { return s.stats.gold; },       bonus: { gold: 0.05 } },
  { id: 'wealthy',     name: 'Wealthy',       desc: 'Earn a billion gold in total.',   goal: 1e9,   stat: function (s) { return s.stats.gold; },       bonus: { gold: 0.10 } },
  { id: 'fellowship',  name: 'Fellowship',    desc: 'Have 4 party members at once.',   goal: 4,     stat: function (s) { return partySize(s); },       bonus: { dmg: 0.05 } },
  { id: 'full_party',  name: 'Full Company',  desc: 'Hire the whole party.',           goal: PARTY.length, stat: function (s) { return partySize(s); }, bonus: { dmg: 0.10 } },
  { id: 'collector',   name: 'Collector',     desc: 'Find a Unique item.',             goal: 1,     stat: function (s) { return s.stats.uniques; },    bonus: { drop: 0.10 } },
  { id: 'dressed',     name: 'Dressed to Kill', desc: 'Fill all 8 gear slots.',        goal: 8,     stat: function (s) { var n = 0; for (var i = 0; i < SLOTS.length; i++) if (s.gear[SLOTS[i].id]) n++; return n; }, bonus: { hp: 0.05 } },
  { id: 'journeyman',  name: 'Journeyman',    desc: 'Reach level 25 in any trade.',    goal: 25,    stat: function (s) { return bestTrade(s); },       bonus: { xp: 0.05 } },
  { id: 'jack',        name: 'Jack of All Trades', desc: 'Reach level 10 in all four trades.', goal: 10, stat: function (s) { return worstTrade(s); }, bonus: { gold: 0.05 } },
  { id: 'striker',     name: 'Hands-On',      desc: 'Strike 250 times yourself.',      goal: 250,   stat: function (s) { return s.stats.strikes; },    bonus: { crit: 0.02 } },
  { id: 'ascended',    name: 'Ascended',      desc: 'Ascend for the first time.',      goal: 1,     stat: function (s) { return s.stats.ascensions; }, bonus: { dmg: 0.10 } },
  { id: 'ascended_5',  name: 'Wheel of Ash',  desc: 'Ascend 5 times.',                 goal: 5,     stat: function (s) { return s.stats.ascensions; }, bonus: { gold: 0.15 } },
  { id: 'elite_1',     name: 'Champion Slayer', desc: 'Slay an elite monster.',        goal: 1,     stat: function (s) { return s.stats.elites; },     bonus: { dmg: 0.03 } },
  { id: 'elite_100',   name: 'Elite Hunter',  desc: 'Slay 100 elite monsters.',        goal: 100,   stat: function (s) { return s.stats.elites; },     bonus: { gold: 0.05 } },
  { id: 'elite_1000',  name: 'Bane of Champions', desc: 'Slay 1,000 elite monsters.',  goal: 1000,  stat: function (s) { return s.stats.elites; },     bonus: { dmg: 0.10 } },
  { id: 'artisan',     name: 'Artisan',       desc: 'Craft 50 things in the Workshop.', goal: 50,   stat: function (s) { return s.stats.crafted; },    bonus: { xp: 0.05 } }
];
var ACH_LABEL = { dmg: 'all damage', hp: 'max health', gold: 'gold', xp: 'experience', crit: 'critical chance', drop: 'item find' };

var STAT_DEFS = [
  ['time', 'Time played', 't'], ['kills', 'Monsters slain'], ['bosses', 'Bosses defeated'], ['bossFails', 'Boss timers failed'],
  ['deaths', 'Deaths'], ['gold', 'Gold earned'], ['bestDepth', 'Deepest depth'], ['bestLevel', 'Highest hero level'],
  ['strikes', 'Manual strikes'], ['items', 'Items found'], ['uniques', 'Uniques found'], ['salvaged', 'Items salvaged'],
  ['reforges', 'Reforges'], ['ascensions', 'Ascensions'], ['runes', 'Runes earned'], ['fastest', 'Fastest ascension', 't'],
  ['offline', 'Time away', 't'], ['elites', 'Elites slain'], ['crafted', 'Things crafted'], ['potions', 'Potions drunk']
];

// ============================ SECTION: HELPERS ============================
function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
function fin(x) { return typeof x === 'number' && x === x && x !== Infinity && x !== -Infinity; }
function cap(x) { return x !== x ? 0 : (x > BAL.big ? BAL.big : x); }
function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

// mulberry32 on state.rng
function rnd(state) {
  var t = (state.rng = (state.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rint(state, n) { return Math.floor(rnd(state) * n); }

var SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function format(n) {
  if (typeof n !== 'number' || n !== n) return '0';
  if (n < 0) return '-' + format(-n);
  if (n === Infinity) return '\u221e';
  if (n < 1000) {
    if (n === Math.floor(n)) return String(n);
    return n < 10 ? String(Math.round(n * 100) / 100) : (n < 100 ? String(Math.round(n * 10) / 10) : String(Math.round(n)));
  }
  var e = Math.floor(Math.log10(n) / 3 + 1e-9);
  if (e < SUFFIX.length) {
    var v = n / Math.pow(10, e * 3);
    if (v >= 999.5) { v /= 1000; e++; if (e >= SUFFIX.length) return n.toExponential(2).replace('+', ''); }
    return (v < 10 ? v.toFixed(2) : (v < 100 ? v.toFixed(1) : v.toFixed(0))) + SUFFIX[e];
  }
  return n.toExponential(2).replace('+', '');
}
function formatTime(s) {
  if (!fin(s) || s < 0) s = 0;
  s = Math.floor(s);
  var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  function p(x) { return x < 10 ? '0' + x : '' + x; }
  if (d > 0) return d + 'd ' + p(h) + 'h';
  if (h > 0) return h + 'h ' + p(m) + 'm';
  if (m > 0) return m + 'm ' + p(ss) + 's';
  return ss + 's';
}
function pct(x) { var v = x * 100; return (Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + '%'; }

// ---- per-state context (rosters + derived-stat cache); never saved --------
var CTX = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
var lastRosters = null;
var quiet = 0; // >0 suppresses events (offline / catch-up)

function abilityFlags(ab) {
  var f = { regen: false, multi: 1, drain: false, poison: false, miss: 0, breath: false, legendary: false,
    frightful: false, paralyze: false, spell: false, fierce: 1, surprise: false, vulnFire: false, vulnBludgeon: false };
  for (var i = 0; i < ab.length; i++) {
    var a = ab[i];
    if (a === 'regen') f.regen = true;
    else if (a === 'multiattack2') f.multi = Math.max(f.multi, 2);
    else if (a === 'multiattack3') f.multi = Math.max(f.multi, 3);
    else if (a === 'multiattack5') f.multi = Math.max(f.multi, 5);
    else if (a === 'drain') f.drain = true;
    else if (a === 'poison') f.poison = true;
    else if (a === 'incorporeal') f.miss = 1 - (1 - f.miss) * 0.8;
    else if (a === 'nimbleEscape') f.miss = 1 - (1 - f.miss) * 0.9;
    else if (a === 'breath') f.breath = true;
    else if (a === 'legendary') f.legendary = true;
    else if (a === 'frightful') f.frightful = true;
    else if (a === 'paralyze') f.paralyze = true;
    else if (a === 'spellcast') f.spell = true;
    else if (a === 'martialAdvantage' || a === 'aggressive' || a === 'rampage' || a === 'packTactics') f.fierce *= 1.15;
    else if (a === 'surpriseAttack') f.surprise = true;
    else if (a === 'vulnFire') f.vulnFire = true;
    else if (a === 'vulnBludgeon') f.vulnBludgeon = true;
  }
  f.multiMul = 1 + 0.4 * (f.multi - 1);
  return f;
}
function normEntry(e, i, fb) {
  e = (e && typeof e === 'object') ? e : {};
  var ab = [];
  if (Array.isArray(e.abilities)) for (var k = 0; k < e.abilities.length; k++) if (typeof e.abilities[k] === 'string') ab.push(e.abilities[k]);
  var hd = fin(e.hd) && e.hd > 0 ? e.hd : fb.hd;
  var lvl = i + 1;
  return {
    lvl: lvl, nm: typeof e.nm === 'string' && e.nm ? e.nm : fb.nm, hd: hd,
    xp: fin(e.xp) && e.xp > 0 ? e.xp : fb.xp, undead: !!e.undead, abilities: ab, f: abilityFlags(ab),
    // toughness: beefy entries (high hit dice for their level) have more health
    tough: clamp(0.75 + 0.5 * hd / (lvl * 1.6), 0.8, 1.6)
  };
}
function normRosters(r) {
  var out = {}, src = (r && typeof r === 'object') ? r : {};
  function build(arr, fbArr) {
    var res = [];
    for (var i = 0; i < 20; i++) res.push(normEntry(Array.isArray(arr) ? arr[i] : null, i, fbArr[i]));
    return res;
  }
  out.dungeon = build(src.dungeon, FALLBACK);
  for (var b = 0; b < BIOMES.length; b++) {
    var k = BIOMES[b].key;
    if (k === 'dungeon') continue;
    out[k] = Array.isArray(src[k]) && src[k].length ? build(src[k], out.dungeon) : null; // null -> dungeon
  }
  return out;
}
function ctxOf(state) {
  var c = CTX.get(state);
  if (!c) { c = { rosters: lastRosters || (lastRosters = normRosters(null)), S: null }; CTX.set(state, c); }
  return c;
}
function attach(state, rosters) {
  var r = normRosters(rosters);
  lastRosters = r;
  CTX.set(state, { rosters: r, S: null });
}
function dirty(state) { ctxOf(state).S = null; }

function emit(state, ev) {
  if (quiet) return;
  var q = state.events;
  if (!Array.isArray(q)) q = state.events = [];
  q.push(ev);
  if (q.length > BAL.maxEvents) q.splice(0, q.length - BAL.maxEvents);
}
function drainEvents(state) {
  var q = state.events;
  state.events = [];
  return Array.isArray(q) ? q : [];
}

// ============================ SECTION: FORMULAS ===========================
// --- depth / monsters ---
function biomeAt(d) {
  var c = Math.floor((d - 1) / 20), b = BIOMES[c % BIOMES.length];
  return { key: b.key, name: b.name, desc: b.desc, cycle: Math.floor(c / BIOMES.length), start: c * 20 + 1, end: c * 20 + 20,
    index: (d - 1) % 20, isBossDepth: d % BAL.bossEvery === 0 };
}
function rosterKeyAt(state, d) {
  var k = BIOMES[Math.floor((d - 1) / 20) % BIOMES.length].key;
  return ctxOf(state).rosters[k] ? k : 'dungeon';
}
function monDef(state, d) { return ctxOf(state).rosters[rosterKeyAt(state, d)][(d - 1) % 20]; }
function isBossDepth(d) { return d % BAL.bossEvery === 0; }
function bossPending(state, d) { return isBossDepth(d) && d >= state.maxDepth; }
// difficulty curve: growth per depth starts at hpEarly and decays (time constant hpTau) to hpLate
function curve(d, early, late, tau) {
  var a = Math.log(late), b = Math.log(early) - a, x = d - 1;
  return Math.exp(a * x + b * tau * (1 - Math.exp(-x / tau)));
}
function monHp(e, d, boss) { return cap(Math.ceil(BAL.monHp * curve(d, BAL.hpEarly, BAL.hpLate, BAL.hpTau) * e.tough * (boss ? BAL.bossHp : 1))); }
function monDmg(d, boss) { return cap(BAL.monDmg * curve(d, BAL.dmgEarly, BAL.dmgLate, BAL.dmgTau) * (boss ? BAL.bossDmg : 1)); }
function goldBase(d) { return cap(BAL.gold * Math.pow(BAL.goldGrowth, d - 1)); }
function xpBase(e, d) { return cap(BAL.xp * Math.pow(BAL.xpGrowth, d - 1) * (0.9 + 0.2 * e.tough)); }
function xpNeed(L) { return cap(Math.ceil(BAL.xpNeed * Math.pow(BAL.xpNeedGrowth, L - 1))); }
function bossName(e, d) {
  var nm = e.nm.replace(/^the /i, '');
  return BOSS_NAMES[(Math.floor(d / BAL.bossEvery) * 7) % BOSS_NAMES.length] + ', ' + nm.charAt(0).toUpperCase() + nm.slice(1) + ' Lord';
}
function drAt(armor, d) { return Math.min(0.8, armor / (armor + 40 + 12 * d)); }
// --- elites / hazards ---
function eliteChance(d) { return d < BAL.eliteFrom ? 0 : Math.min(BAL.eliteMax, BAL.eliteChance + BAL.eliteGrow * (d - BAL.eliteFrom)); }
function eliteModCount(d) { return d > 200 ? 2 : 1; }
function regionKey(d) { return BIOMES[Math.floor((d - 1) / 20) % BIOMES.length].key; }
function hazardDef(d) { return HAZARDS[regionKey(d)] || null; }
// effective strength of the hazard at depth d for resistance r (0..1)
function hazardX(def, d, r) { return Math.min(def.max, def.base * (1 + BAL.hazardCycle * Math.floor((d - 1) / 200))) * (1 - clamp(r || 0, 0, 1)); }
function eliteName(mods, nm) { return mods.map(function (k) { return ELITE_MODS[k].name; }).join(' ') + ' ' + nm; }

// --- costs ---
// milestone multiplier: x2 at 10, 25, 50; x5 at 75, 100, 125, ...
function milestoneCount(l) { return (l >= 10 ? 1 : 0) + (l >= 25 ? 1 : 0) + (l >= 50 ? 1 : 0) + (l >= 75 ? Math.floor((l - 50) / 25) : 0); }
function milestoneMult(l) {
  var m = (l >= 10 ? 2 : 1) * (l >= 25 ? 2 : 1) * (l >= 50 ? 2 : 1);
  return l >= 75 ? cap(m * Math.pow(BAL.lateMilestone, Math.floor((l - 50) / 25))) : m;
}
function nextMilestone(l) { return l < 10 ? 10 : (l < 25 ? 25 : (l < 50 ? 50 : (Math.floor(l / 25) + 1) * 25)); }
function geoCost(base, r, lvl) { return cap(Math.ceil(base * Math.pow(r, lvl))); }
// how many levels `count` (n | 'max') buys from lvl with `funds`: {count, cost}
function bulk(costFn, lvl, max, count, funds) {
  var want = count === 'max' ? 1000 : Math.floor(Number(count));
  if (!(want >= 1)) return { count: 0, cost: 0, affordable: false };
  if (max > 0) want = Math.min(want, max - lvl);
  var n = 0, total = 0;
  while (n < want) {
    var c = costFn(lvl + n);
    if (count === 'max' && total + c > funds) break;
    total += c; n++;
  }
  if (n === 0) return { count: 0, cost: (max > 0 && lvl >= max) ? 0 : costFn(lvl), affordable: false };
  return { count: n, cost: total, affordable: total <= funds };
}
function trainingCost(def, lvl) { return geoCost(def.base, def.r, lvl); }
function partyCost(def, lvl) { return geoCost(def.baseCost, BAL.costGrowth, lvl); }
function runeCost(def, lvl) { return def.base + Math.floor(def.step * lvl); }

// --- trades ---
function tradeLevel(xp) { var L = 1; while (L < 99 && xp >= TRADE_XP[L + 1]) L++; return L; }
function tradeBonus(def, lvl) { return def.per * (lvl - 1) * Math.pow(1.1, Math.floor(lvl / 10)); }
function tradeRate(state, lvl) { return BAL.tradeXp * (1 + BAL.tradeXpLvl * (lvl - 1)) * (1 + BAL.voidTrade * state.runeUp.void); }
function matRate(state, lvl) { return (BAL.matRate + BAL.matLvl * (lvl - 1)) * (1 + BAL.voidTrade * state.runeUp.void); }
function bestTrade(s) { var b = 1; for (var i = 0; i < TRADES.length; i++) b = Math.max(b, tradeLevel(s.trades.xp[TRADES[i].id])); return b; }
function worstTrade(s) { var b = 99; for (var i = 0; i < TRADES.length; i++) b = Math.min(b, tradeLevel(s.trades.xp[TRADES[i].id])); return b; }
function partySize(s) { var n = 0; for (var i = 0; i < PARTY.length; i++) if (s.party[PARTY[i].id] > 0) n++; return n; }

// --- prestige ---
function runesFor(cleared) {
  if (cleared < BAL.ascendDepth) return 0;
  return Math.floor(BAL.runeBase + BAL.runeMul * Math.pow(cleared - BAL.ascendDepth, BAL.runeExp));
}
function startDepthFor(state) {
  return Math.max(1, Math.min(1 + BAL.ironDepth * state.runeUp.iron, state.stats.bestDepth - 10));
}
function startGoldFor(d) { // the kill gold of every skipped depth
  var g = 0;
  for (var i = 1; i < d; i++) g += BAL.quota * Math.ceil(goldBase(i));
  return cap(g);
}

// --- items ---
function ilScale(il) { return Math.pow(il, 0.75); } // gear grows sub-linearly with item level
function itemStats(it) { // -> {k: value}
  var def = ITEM_SLOTS[it.s], qm = QUALITIES[it.q].mult * (1 + BAL.upBonus * it.up), out = {}, k, sc = ilScale(it.il);
  for (k in def.main) out[k] = def.main[k] * (k === 'armor' ? it.il : sc) * qm;
  for (var i = 0; i < it.a.length; i++) {
    var a = AFFIXES[it.a[i][0]];
    out[it.a[i][0]] = (out[it.a[i][0]] || 0) + (a.base + a.il * sc) * it.a[i][1];
  }
  return out;
}
function salvageValue(it) {
  return { gold: Math.ceil(5 * goldBase(it.il) * (1 + it.q)), shards: (1 + it.q) * (1 + it.q) + Math.floor(it.il / 10) + it.up };
}
function reforgeCost(it) { return it.up >= BAL.maxUp ? null : Math.ceil(4 * Math.pow(1.5, it.up) * (1 + it.il / 25)); }
var NO_GEMS = [];
function gemsOf(it) { return Array.isArray(it.g) ? it.g : NO_GEMS; }
function socketsOf(it) { return SOCKETS[it.q] + (it.x ? 1 : 0); }
// `it` with the gems of `old` moved into its free sockets (what equipping it over `old` does); `it` itself is not changed
function withGemsFrom(it, old) {
  var og = gemsOf(old || {}), ig = gemsOf(it);
  if (!og.length || ig.length >= socketsOf(it)) return it;
  var c = {}; for (var k in it) c[k] = it[k];
  c.g = ig.concat(og.slice(0, socketsOf(it) - ig.length));
  return c;
}

// --- derived stats (the one place every multiplier is combined) ---
// o = optional overrides {gear, training, party} for what-if comparisons
function computeStats(state, o) {
  var gear = (o && o.gear) || state.gear, tr = (o && o.training) || state.training, pa = (o && o.party) || state.party;
  var L = state.hero.lvl, ru = state.runeUp, i, k, j;
  var g = { dmg: 0, hp: 0, gold: 0, xp: 0, crit: 0, critDmg: 0, speed: 0, regen: 0, drop: 0, armor: 0,
    resPoison: 0, resHeat: 0, resCold: 0, resShadow: 0 }, sets = 0;
  var gm = { dmg: 0, hp: 0, gold: 0, xp: 0, resAll: 0 }; // socketed gems
  for (i = 0; i < SLOTS.length; i++) {
    var it = gear[SLOTS[i].id];
    if (!it) continue;
    var st = itemStats(it);
    for (k in st) g[k] += st[k];
    if (it.q === 3) sets++;
    var gl = gemsOf(it);
    for (j = 0; j < gl.length; j++) { var gd = gemDef(gl[j]); if (gd) gm[gd.def.stat] += gd.def.vals[gd.tier - 1]; }
  }
  // potion buffs
  var bf = { dmg: 0, hp: 0, gold: 0, xp: 0, poison: 0, cold: 0, heat: 0, shadow: 0 }, bu = state.buffs;
  for (i = 0; i < POTIONS.length; i++) {
    var b = bu[POTIONS[i].id];
    if (b && b.t > 0) bf[POTIONS[i].stat || POTIONS[i].res] += b.p;
  }
  var ab = { dmg: 0, hp: 0, gold: 0, xp: 0, crit: 0, drop: 0 };
  for (i = 0; i < ACHIEVEMENTS.length; i++) {
    if (!state.ach[ACHIEVEMENTS[i].id]) continue;
    for (k in ACHIEVEMENTS[i].bonus) ab[k] += ACHIEVEMENTS[i].bonus[k];
  }
  var tb = {};
  for (i = 0; i < TRADES.length; i++) tb[TRADES[i].id] = tradeBonus(TRADES[i], tradeLevel(state.trades.xp[TRADES[i].id]));
  var setMul = sets >= 2 ? 1 + 0.06 * sets : 1; // Set bonus: +6% damage & health per Set piece (2+ worn)
  var lvlMul = 1 + BAL.lvlBonus * (L - 1);

  var S = {};
  // resistances (0..1) and the hazard of the region the hero stands in
  S.res = {
    poison: Math.min(1, g.resPoison + gm.resAll + bf.poison), cold: Math.min(1, g.resCold + gm.resAll + bf.cold),
    heat: Math.min(1, g.resHeat + gm.resAll + bf.heat), shadow: Math.min(1, g.resShadow + gm.resAll + bf.shadow)
  };
  var dep = state.depth, hd = hazardDef(dep), hx = hd ? hazardX(hd, dep, hd.res ? S.res[hd.res] : 0) : 0, hid = hd ? hd.id : '';
  S.depth = dep;
  S.hz = { id: hid, x: hx, monSpd: hid === 'savage' ? 1 + hx : 1, drain: hid === 'miasma' ? hx : 0, heal: hid === 'undying' ? hx : 0 };
  var slow = hid === 'scorching' || hid === 'cold' ? 1 - hx : 1; // attack speed, hero and party
  S.allDmg = cap((1 + g.dmg) * (1 + tb.mining) * (1 + ab.dmg) * (1 + BAL.ash * ru.ash) * lvlMul *
    (1 + 0.1 * milestoneCount(pa.warlock)) * setMul * (1 + gm.dmg) * (1 + bf.dmg));
  S.pSpd = slow;
  var pMul = slow * (hid === 'drilled' ? 1 - hx : 1);
  S.pd = []; S.partyDps = 0;
  var rawParty = 0;
  for (i = 0; i < PARTY.length; i++) {
    var lv = pa[PARTY[i].id];
    var d = lv > 0 ? cap(PARTY[i].baseDps * lv * milestoneMult(lv) * S.allDmg) : 0;
    rawParty += d;
    S.pd.push(cap(d * pMul)); S.partyDps += d * pMul;
  }
  S.partyDps = cap(S.partyDps);
  // hero: own Might damage plus "leadership" - 5% of the party's DPS rides on every blow (before any hazard: the hero's own)
  S.heroDmg = cap((BAL.heroDmg + BAL.mightDmg * tr.might * milestoneMult(tr.might)) * S.allDmg + BAL.leadership * cap(rawParty));
  S.aps = (1 + 0.03 * tr.swiftness) * (1 + Math.min(1, g.speed)) * slow;
  S.cc = Math.min(0.75, 0.05 + 0.01 * tr.precision + g.crit + ab.crit) * (hid === 'curse' ? 1 - hx : 1);
  S.cm = 2 + 0.04 * tr.precision + g.critDmg;
  S.heroDps = cap(S.heroDmg * S.aps * (1 + S.cc * (S.cm - 1)));
  S.totalDps = cap(S.heroDps + S.partyDps);
  S.maxHp = cap(Math.ceil((BAL.heroHp + BAL.vitHp * tr.vitality * milestoneMult(tr.vitality)) * lvlMul * (1 + g.hp) *
    (1 + tb.fishing) * (1 + ab.hp) * (1 + 0.02 * pa.paladin) * (1 + BAL.ironHp * ru.iron) * setMul * (1 + gm.hp) * (1 + bf.hp)));
  var fishLvl = tradeLevel(state.trades.xp.fishing);
  S.regen = (0.01 + g.regen + 0.0001 * (fishLvl - 1) + (pa.cleric > 0 ? Math.min(0.03, 0.005 + 0.0001 * pa.cleric) : 0) +
    (bf.hp > 0 ? 0.005 : 0)) * (hid === 'cold' ? Math.max(0, 1 - 4 * hx) : 1); // fraction of max hp / s
  S.armor = g.armor * (hid === 'crushing' ? 1 - hx : 1);
  S.taken = (pa.fighter > 0 ? 0.85 : 1) * (hid === 'furnace' ? 1 + hx : 1);
  S.gold = cap((1 + 0.03 * tr.fortune) * (1 + g.gold) * (1 + tb.woodcutting) * (1 + ab.gold) * (1 + BAL.bone * ru.bone) * (1 + 0.005 * pa.rogue) *
    (1 + gm.gold) * (1 + bf.gold) * (hid === 'curse' ? 1 - hx / 2 : 1));
  S.xp = cap((1 + g.xp) * (1 + tb.foraging) * (1 + ab.xp) * (1 + 0.01 * pa.ranger) * (1 + gm.xp) * (1 + bf.xp));
  S.mf = g.drop + 0.5 * tb.foraging + ab.drop; // item find: more drops, better quality
  S.drop = Math.min(0.5, BAL.dropChance * (1 + S.mf));
  S.sets = sets;
  S.gems = gm;
  return S;
}
// (the cache follows the depth too: the region's hazard is part of the numbers)
function stats(state) { var c = ctxOf(state); if (!c.S || c.S.depth !== state.depth) c.S = computeStats(state); return c.S; }
// what a build is "worth" - used to rank gear for auto-equip and upgrade flags
function merit(S, d) {
  return Math.log(S.totalDps) + 0.35 * Math.log(S.maxHp) + 0.5 * Math.log(S.gold) + 0.15 * Math.log(S.xp) -
    0.3 * Math.log(1 - drAt(S.armor, d)) + 0.05 * Math.log(1 + S.mf);
}

// damage multiplier of one source against the current monster
function srcMul(src, e, boss, hpFrac) {
  var m = 1, f = e.f;
  if (src === 'wizard') { if (boss) m *= 3; if (f.vulnFire) m *= 1.5; }
  else if (src === 'warlock') { if (f.vulnFire) m *= 1.5; }
  else if (src === 'cleric' || src === 'paladin') { if (e.undead) m *= 2; if (f.vulnBludgeon) m *= 1.5; }
  else if (src === 'barbarian') { if (hpFrac < 0.5) m *= 2; }
  if (f.legendary && hpFrac > 0.5) m *= 0.8;
  return m;
}

// analytic estimate of fighting at depth d (used by offline, catch-up, view.rates). Elites are averaged in: every
// number is per kill that counts toward the quota (gold/xp/cycle include the share of elites, their split copies and
// the ones that slip away); ttk is a plain monster's.
function eliteDropChance(S) { return Math.min(1, BAL.eliteDrop + BAL.eliteDropMul * S.drop); }
function estimate(state, d, S, boss) {
  var e = monDef(state, d), f = e.f, hz = S.hz, hp = monHp(e, d, boss), i;
  var fr = (f.frightful ? 0.85 : 1) * (f.paralyze ? 0.9 : 1), dm = (1 - f.miss) * (f.legendary ? 0.889 : 1);
  var rates = [S.aps * fr], hits = [S.aps > 0 ? S.heroDps / S.aps : 0];
  for (i = 0; i < PARTY.length; i++) {
    if (!S.pd[i]) continue;
    var id = PARTY[i].id, m = srcMul(id, e, boss, 0.5); // hpFrac .5: neither rage nor legendary
    if (id === 'barbarian') m *= 1.5;
    rates.push(S.pSpd / PARTY[i].iv); hits.push(S.pd[i] * PARTY[i].iv / S.pSpd * m);
  }
  function dpsVs(A) { // damage per second after a flat per-hit armour A
    var s = 0;
    for (var q = 0; q < rates.length; q++) s += rates[q] * (A > 0 ? Math.max(BAL.armourMin * hits[q], hits[q] - A) : hits[q]);
    return s * dm;
  }
  var dps = dpsVs(0), interval = BAL.monInterval / hz.monSpd, spawnT = 0.2 + BAL.spawnDelay;
  var dr = drAt(S.armor, d), fs = f.spell ? 0.25 : 0, fb = f.breath ? 0.2 : 0;
  var swing = monDmg(d, boss) * f.fierce * S.taken * ((1 - fs - fb) * (1 - dr) * f.multiMul + 2 * fs + 2.5 * fb);
  var regen = (S.regen * (f.poison ? 0.5 : 1) - hz.drain) * S.maxHp; // the hero's net health per second (can be < 0)
  var heal0 = (f.regen ? (boss ? 0.01 : 0.03) : 0) + (f.drain ? 0.02 / interval : 0) + hz.heal * (boss ? 1 / 3 : 1);
  function fight(mhp, mods) { // -> {ttk, rate (swings/s), sw (damage per swing)}
    var heal = heal0, A = 0, sh = 0, rate = 1 / interval, sw = swing;
    if (mods) {
      sw *= BAL.eliteDmg;
      for (var q = 0; q < mods.length; q++) {
        var k = mods[q];
        if (k === 'shielded') sh = BAL.shield * mhp;
        else if (k === 'regenerating') heal += BAL.eliteRegen;
        else if (k === 'armoured') A = BAL.armour * mhp;
        else if (k === 'enraged') { rate *= (1 + BAL.enrage) / 2; sw *= (1 + BAL.enrage * BAL.enrage) / (1 + BAL.enrage); } // half the fight enraged
      }
      if (mods.indexOf('vampiric') >= 0) heal += BAL.vampire * rate;
    }
    var dA = dpsVs(A), net = dA - heal * mhp;
    return { ttk: net > 0 && dA > 0 ? sh / dA + mhp / net : Infinity, rate: rate, sw: sw };
  }
  function taken(r, t) { return Math.max(0, t * r.rate - 0.5) * r.sw; }
  var n = fight(hp, null), gm = boss ? BAL.bossGold : 1, xm = boss ? BAL.bossXp : 1;
  var p = boss ? 0 : eliteChance(d), cycle = n.ttk + spawnT, tk = taken(n, n.ttk), rg = 1, rx = 1;
  var eCycle = 0, eTaken = 0, eKill = 0, copies = 0, drops = boss ? 1 : S.drop;
  if (p > 0 && n.ttk !== Infinity) {
    var combos = ELITE_COMBOS[eliteModCount(d) - 1], cp = fight(hp * BAL.eliteHp * BAL.splitHp, null);
    var cpT = Math.min(cp.ttk, BAL.eliteFlee), cpOk = cp.ttk <= BAL.eliteFlee, ec = 0, et = 0, eg = 0, ex = 0, fled = 0, nc = 0;
    for (i = 0; i < combos.length; i++) {
      var c = combos[i], r = fight(hp * BAL.eliteHp, c), t = Math.min(r.ttk, BAL.eliteFlee);
      var cyc = t + spawnT, tkn = taken(r, t);
      if (r.ttk <= BAL.eliteFlee) {
        eg += BAL.eliteGold; ex += BAL.eliteXp;
        if (c.indexOf('splitting') >= 0) {
          cyc += BAL.splitN * (cpT + spawnT); tkn += BAL.splitN * taken(cp, cpT);
          if (cpOk) { eg += BAL.splitN * BAL.splitReward; ex += BAL.splitN * BAL.splitReward; nc += BAL.splitN; }
        }
      } else fled++;
      ec += cyc; et += tkn;
    }
    var L = combos.length; ec /= L; et /= L; eg /= L; ex /= L; fled /= L; nc /= L;
    var q = 1 - p * fled; // share of monsters that count toward the quota (an elite that slips away does not)
    cycle = ((1 - p) * cycle + p * ec) / q; tk = ((1 - p) * tk + p * et) / q;
    rg = ((1 - p) + p * eg) / q; rx = ((1 - p) + p * ex) / q;
    eCycle = ec; eTaken = et; eKill = p * (1 - fled) / q; copies = p * nc / q;
    drops = ((1 - p) * S.drop + p * (1 - fled) * eliteDropChance(S)) / q;
  }
  var loss = tk - regen * cycle;                           // hp lost per counted kill
  var lossE = eCycle > 0 ? eTaken - regen * eCycle : -1;   // hp lost over one elite fight (with its copies)
  return {
    hp: hp, dps: dps, ttk: n.ttk, cycle: cycle,
    gold: cap(Math.ceil(goldBase(d) * gm) * S.gold * rg), xp: cap(xpBase(e, d) * xm * S.xp * rx),
    safe: n.ttk !== Infinity && (boss ? loss < S.maxHp * 0.9 : loss <= 0 && lossE < S.maxHp * 0.9),
    surviveKills: loss > 0 ? S.maxHp / loss : Infinity,
    winnable: n.ttk <= BAL.bossTime * 0.97,
    elite: p, eliteKills: eKill, copies: copies, drops: drops
  };
}

// ============================ SECTION: STATE ==============================
function zeroMap(list) { var o = {}; for (var i = 0; i < list.length; i++) o[list[i].id] = 0; return o; }
function freshStats() { var o = {}; for (var i = 0; i < STAT_DEFS.length; i++) o[STAT_DEFS[i][0]] = 0; o.bestDepth = 1; o.bestLevel = 1; return o; }
// el = elite modifiers, sh/shm = shield, lc = 1 for a split copy, cp = split copies still to come, cph = their health
function pendingMon() { return { hp: 0, max: 0, boss: false, tl: 0, atkT: 0, n: 0, spawn: BAL.spawnDelay, el: [], sh: 0, shm: 0, lc: 0, cp: 0, cph: 0 }; }
function freshBuffs() { var o = {}; for (var i = 0; i < POTIONS.length; i++) o[POTIONS[i].id] = { t: 0, p: 0 }; return o; }
function freshGems() { var o = {}; for (var i = 0; i < GEMS.length; i++) o[GEMS[i].id] = [0, 0, 0]; return o; }
function freshMats() { return { ore: 0, fish: 0, logs: 0, herbs: 0 }; }
function blank(seed) {
  seed = (fin(seed) ? Math.floor(seed) : 0x9E3779B9) >>> 0;
  var gear = {};
  for (var i = 0; i < SLOTS.length; i++) gear[SLOTS[i].id] = null;
  return {
    v: VERSION, seed: seed, rng: seed, nextId: 1,
    gold: 0, shards: 0, runes: 0, depth: 1, maxDepth: 1, kills: 0, sCd: 0,
    hero: { lvl: 1, xp: 0, hp: BAL.heroHp, atkT: 0, dead: 0, stun: 0 },
    mon: pendingMon(),
    training: zeroMap(TRAINING), party: zeroMap(PARTY), pT: PARTY.map(function () { return 0; }),
    gear: gear, inv: [],
    auto: { descend: true, equip: true, salvage: 0 },
    trades: { active: 'mining', xp: zeroMap(TRADES) },
    runeUp: zeroMap(RUNES), ach: {}, stats: freshStats(), run: { time: 0, stall: 0 },
    mats: freshMats(), potions: zeroMap(POTIONS), buffs: freshBuffs(), autoDrink: (function () { var o = {}; for (var i = 0; i < POTIONS.length; i++) o[POTIONS[i].id] = false; return o; })(),
    gems: freshGems(), reagents: zeroMap(REAGENTS),
    events: []
  };
}
function create(rosters, opts) {
  var s = blank(opts && opts.seed);
  attach(s, rosters);
  s.hero.hp = stats(s).maxHp;
  s.loadError = null;
  return s;
}
function save(state) {
  var out = {};
  for (var k in state) if (own(state, k) && k !== 'events' && k !== 'loadError') out[k] = state[k];
  out.ach = {}; // canonical key order, so save(load(x)) === x
  for (var i = 0; i < ACHIEVEMENTS.length; i++) if (state.ach[ACHIEVEMENTS[i].id]) out.ach[ACHIEVEMENTS[i].id] = 1;
  return JSON.stringify(out);
}

// --- load / validate ---
function num(x, def, lo, hi) { return fin(x) ? clamp(x, lo === undefined ? 0 : lo, hi === undefined ? BAL.big : hi) : def; }
function int(x, def, lo, hi) { return Math.floor(num(x, def, lo, hi)); }
function validItem(raw, state, used) {
  if (!raw || typeof raw !== 'object' || !own(ITEM_SLOTS, raw.s)) return null;
  // keep the saved id when it is a sane, unused one; otherwise hand out a fresh id
  var id = (fin(raw.id) && raw.id >= 1 && raw.id < 9e15 && raw.id === Math.floor(raw.id) && !used[raw.id]) ? raw.id : 0;
  if (!id) { while (used[state.nextId]) state.nextId++; id = state.nextId++; }
  used[id] = 1;
  if (id >= state.nextId) state.nextId = id + 1;
  var it = { id: id, s: raw.s, n: typeof raw.n === 'string' && raw.n ? raw.n.slice(0, 80) : 'Strange ' + raw.s,
    q: int(raw.q, 0, 0, 4), il: int(raw.il, 1, 1, 1e6), up: int(raw.up, 0, 0, BAL.maxUp), a: [], g: [], x: raw.x === 1 ? 1 : 0 };
  if (Array.isArray(raw.a)) {
    for (var i = 0; i < raw.a.length && it.a.length < 3; i++) {
      var a = raw.a[i];
      if (Array.isArray(a) && own(AFFIXES, a[0])) it.a.push([a[0], num(a[1], 0.5, 0, 1)]);
    }
  }
  if (Array.isArray(raw.g)) for (var j = 0; j < raw.g.length && it.g.length < socketsOf(it); j++) if (gemDef(raw.g[j])) it.g.push(raw.g[j]);
  return it;
}
function load(rosters, json) {
  var raw = json, err = null, s = blank(), i, id;
  try { if (typeof json === 'string') raw = JSON.parse(json); } catch (e) { raw = null; err = 'unreadable save (bad JSON)'; }
  if (!err && (!raw || typeof raw !== 'object' || Array.isArray(raw))) { raw = null; err = 'unreadable save (not an object)'; }
  if (raw && !fin(raw.v)) { raw = null; err = 'unreadable save (no version)'; }
  if (!raw) { s = create(rosters); s.loadError = err; return s; }
  try {
    // migrations: v1 -> v2 only added fields (the Workshop, elites, sockets): read below with defaults
    function obj(x) { return (x && typeof x === 'object' && !Array.isArray(x)) ? x : {}; }
    s.seed = int(raw.seed, s.seed, 0, 4294967295); s.rng = int(raw.rng, s.seed, 0, 4294967295);
    s.gold = num(raw.gold, 0); s.shards = int(raw.shards, 0); s.runes = int(raw.runes, 0);
    s.depth = int(raw.depth, 1, 1, 1e6); s.maxDepth = Math.max(s.depth, int(raw.maxDepth, 1, 1, 1e6));
    s.kills = int(raw.kills, 0, 0, 1e9); s.sCd = num(raw.sCd, 0, 0, 1);
    var h = obj(raw.hero);
    s.hero = { lvl: int(h.lvl, 1, 1, 1e5), xp: num(h.xp, 0), hp: num(h.hp, 1), atkT: num(h.atkT, 0, 0, 10),
      dead: num(h.dead, 0, 0, BAL.reviveTime), stun: num(h.stun, 0, 0, 5) };
    var t = obj(raw.training), p = obj(raw.party), ru = obj(raw.runeUp);
    for (i = 0; i < TRAINING.length; i++) { id = TRAINING[i].id; s.training[id] = int(t[id], 0, 0, TRAINING[i].max || 1e5); }
    for (i = 0; i < PARTY.length; i++) { id = PARTY[i].id; s.party[id] = int(p[id], 0, 0, 1e5); }
    for (i = 0; i < PARTY.length; i++) s.pT[i] = Array.isArray(raw.pT) ? num(raw.pT[i], 0, 0, 10) : 0;
    for (i = 0; i < RUNES.length; i++) { id = RUNES[i].id; s.runeUp[id] = int(ru[id], 0, 0, RUNES[i].max || 1e5); }
    var gr = obj(raw.gear), used = {};
    for (i = 0; i < SLOTS.length; i++) {
      var it = validItem(gr[SLOTS[i].id], s, used);
      s.gear[SLOTS[i].id] = (it && it.s === SLOTS[i].item) ? it : null;
    }
    if (Array.isArray(raw.inv)) for (i = 0; i < raw.inv.length && s.inv.length < BAL.invCap; i++) { var iv = validItem(raw.inv[i], s, used); if (iv) s.inv.push(iv); }
    var au = obj(raw.auto);
    s.auto = { descend: au.descend === undefined ? true : !!au.descend, equip: au.equip === undefined ? true : !!au.equip, salvage: int(au.salvage, 0, 0, 4) };
    var td = obj(raw.trades), tx = obj(td.xp);
    s.trades.active = byId(TRADES, td.active) ? td.active : 'mining';
    for (i = 0; i < TRADES.length; i++) s.trades.xp[TRADES[i].id] = num(tx[TRADES[i].id], 0);
    var ac = obj(raw.ach);
    for (i = 0; i < ACHIEVEMENTS.length; i++) if (ac[ACHIEVEMENTS[i].id]) s.ach[ACHIEVEMENTS[i].id] = 1;
    var sr = obj(raw.stats);
    for (i = 0; i < STAT_DEFS.length; i++) { id = STAT_DEFS[i][0]; s.stats[id] = num(sr[id], s.stats[id]); }
    s.stats.bestDepth = Math.max(s.stats.bestDepth, s.maxDepth); s.stats.bestLevel = Math.max(s.stats.bestLevel, s.hero.lvl);
    var rn = obj(raw.run);
    s.run = { time: num(rn.time, 0), stall: num(rn.stall, 0) };
    // v2: the Workshop (a v1 save has none of this: everything starts empty)
    var ma = obj(raw.mats), po = obj(raw.potions), bu = obj(raw.buffs), ad = obj(raw.autoDrink), ge = obj(raw.gems), rg = obj(raw.reagents);
    for (i = 0; i < MAT_KEYS.length; i++) s.mats[MAT_KEYS[i]] = num(ma[MAT_KEYS[i]], 0);
    for (i = 0; i < POTIONS.length; i++) {
      id = POTIONS[i].id; s.potions[id] = int(po[id], 0, 0, 1e9); s.autoDrink[id] = ad[id] === true;
      var bb = obj(bu[id]), bt = num(bb.t, 0, 0, BAL.potionTime);
      s.buffs[id] = bt > 0 ? { t: bt, p: num(bb.p, 0, 0, 10) } : { t: 0, p: 0 };
    }
    for (i = 0; i < GEMS.length; i++) { var ga = Array.isArray(ge[GEMS[i].id]) ? ge[GEMS[i].id] : []; s.gems[GEMS[i].id] = [int(ga[0], 0, 0, 1e9), int(ga[1], 0, 0, 1e9), int(ga[2], 0, 0, 1e9)]; }
    for (i = 0; i < REAGENTS.length; i++) s.reagents[REAGENTS[i].id] = int(rg[REAGENTS[i].id], 0, 0, 1e9);
    var m = obj(raw.mon);
    if (fin(m.hp) && fin(m.max) && m.max > 0 && m.hp > 0 && m.hp <= m.max) {
      var el = [];
      if (Array.isArray(m.el) && !m.boss) for (i = 0; i < m.el.length && el.length < 2; i++) if (own(ELITE_MODS, m.el[i]) && el.indexOf(m.el[i]) < 0) el.push(m.el[i]);
      var shm = el.indexOf('shielded') >= 0 ? num(m.shm, 0) : 0;
      s.mon = { hp: m.hp, max: m.max, boss: !!m.boss, tl: num(m.tl, 0, 0, Math.max(BAL.bossTime, BAL.eliteFlee)), atkT: num(m.atkT, 0, 0, 10), n: int(m.n, 0, 0, 1e9), spawn: 0,
        el: el, sh: num(m.sh, 0, 0, shm), shm: shm, lc: m.lc === 1 && !m.boss ? 1 : 0, cp: int(m.cp, 0, 0, BAL.splitN), cph: num(m.cph, 0) };
    } else {
      s.mon = pendingMon(); s.mon.spawn = num(m.spawn, BAL.spawnDelay, 0, BAL.spawnDelay);
      s.mon.cp = int(m.cp, 0, 0, BAL.splitN); s.mon.cph = num(m.cph, 0);
    }
    s.nextId = Math.max(s.nextId, int(raw.nextId, 1, 1, 9e15));
  } catch (e2) { s = create(rosters); s.loadError = 'unreadable save (' + (e2 && e2.message) + ')'; return s; }
  attach(s, rosters);
  s.hero.hp = Math.min(s.hero.hp, stats(s).maxHp);
  s.loadError = raw.v > VERSION ? 'save is from a newer version' : null;
  return s;
}

// ============================ SECTION: LOOT ===============================
function pickWeighted(state, weights) {
  var tot = 0, i;
  for (i = 0; i < weights.length; i++) tot += weights[i];
  var r = rnd(state) * tot;
  for (i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
  return weights.length - 1;
}
function itemName(state, s, q, il, affixes) {
  var tier = TIER_PREFIX[Math.min(TIER_PREFIX.length - 1, Math.floor((il - 1) / 50))], base;
  var pos = ((il - 1) % 50) / 50; // 0..1 through the base-name table per 50 item levels
  if (s === 'weapon') {
    base = WEAPON_NAMES[clamp(Math.floor(pos * WEAPON_NAMES.length) + rint(state, 3) - 1, 0, WEAPON_NAMES.length - 1)];
  } else if (s === 'necklace' || s === 'ring') {
    base = JEWEL_NAMES[clamp(Math.floor(pos * JEWEL_NAMES.length), 0, JEWEL_NAMES.length - 1)] + (s === 'ring' ? ' Ring' : ' Amulet');
  } else {
    var a = ARMOR_NAMES[clamp(Math.floor(pos * ARMOR_NAMES.length) + rint(state, 2), 0, ARMOR_NAMES.length - 1)];
    base = a[0] + ' ' + ARMOR_NOUN[s][a[1]];
  }
  base = tier + base;
  if (q === 1) return base + ' ' + AFFIXES[affixes[0][0]].suffix;
  if (q === 2) return RARE_PREFIX[rint(state, RARE_PREFIX.length)] + ' ' + base + ' ' + AFFIXES[affixes[0][0]].suffix;
  if (q === 3) return SET_NAMES[rint(state, SET_NAMES.length)] + ' ' + base;
  if (q === 4) return UNIQUE_NAMES[rint(state, UNIQUE_NAMES.length)] + ', ' + base;
  return base;
}
function genItem(state, depth, boss, mf) {
  var s = ITEM_SLOT_KEYS[pickWeighted(state, ITEM_SLOT_KEYS.map(function (k) { return ITEM_SLOTS[k].w; }))];
  var find = mf + (boss ? 1.5 : 0);
  var q = pickWeighted(state, QUALITIES.map(function (Q) { return Q.w * (Q.id >= 2 ? 1 + find : (Q.id === 1 ? 1 + find / 2 : 1)); }));
  var il = depth + (boss ? 2 : 0), aff = [], pool = affixPool(il);
  for (var i = 0; i < QUALITIES[q].affixes; i++) {
    var k = pool.splice(rint(state, pool.length), 1)[0];
    aff.push([k, Math.round((0.5 + 0.5 * rnd(state)) * 100) / 100]);
  }
  return { id: state.nextId++, s: s, n: itemName(state, s, q, il, aff), q: q, il: il, up: 0, a: aff, g: [], x: 0 };
}
// best gear slot for an item + the merit gain of equipping it there
function bestSlotFor(state, it) {
  var slots = it.s === 'ring' ? ['ring1', 'ring2'] : [it.s], cur = merit(stats(state), state.depth), best = null;
  for (var i = 0; i < slots.length; i++) {
    if (!state.gear[slots[i]]) { // an empty slot always wins
      var g0 = {}; for (var k0 in state.gear) g0[k0] = state.gear[k0];
      g0[slots[i]] = it;
      var S0 = computeStats(state, { gear: g0 });
      return { slot: slots[i], gain: merit(S0, state.depth) - cur, S: S0 };
    }
    var g = {}; for (var k in state.gear) g[k] = state.gear[k];
    g[slots[i]] = withGemsFrom(it, state.gear[slots[i]]); // (equipping carries the worn item's gems over)
    var S = computeStats(state, { gear: g }), gain = merit(S, state.depth) - cur;
    if (!best || gain > best.gain) best = { slot: slots[i], gain: gain, S: S };
  }
  return best;
}
function stashGems(state, it) { // an item's gems go back to the stash
  var gl = gemsOf(it);
  for (var i = 0; i < gl.length; i++) { var gd = gemDef(gl[i]); if (gd) state.gems[gd.def.id][gd.tier - 1]++; }
  if (gl.length) it.g = [];
}
function doSalvage(state, it) {
  stashGems(state, it);
  var v = salvageValue(it), g = cap(v.gold * stats(state).gold);
  state.gold = cap(state.gold + g); state.stats.gold = cap(state.stats.gold + g);
  state.shards += v.shards; state.stats.salvaged++;
}
function doEquip(state, it, slot) { // `it` must already be out of the inventory
  var old = state.gear[slot];
  if (old) { // the worn item's gems move into the new one's free sockets
    var og = gemsOf(old), room = socketsOf(it) - gemsOf(it).length;
    if (og.length && room > 0) { it.g = gemsOf(it).concat(og.slice(0, room)); old.g = og.slice(room); }
  }
  state.gear[slot] = it;
  dirty(state);
  if (old) { if (state.inv.length < BAL.invCap) state.inv.push(old); else doSalvage(state, old); }
}
function dropItem(state, depth, boss, find) {
  var S = stats(state), it = genItem(state, depth, boss, S.mf + (find || 0)), auto = null;
  state.stats.items++;
  if (it.q === 4) state.stats.uniques++;
  var b = state.auto.equip ? bestSlotFor(state, it) : null;
  if (b && b.gain > 1e-9) { doEquip(state, it, b.slot); auto = 'equipped'; }
  else if (it.q < state.auto.salvage || state.inv.length >= BAL.invCap) { doSalvage(state, it); auto = 'salvaged'; }
  else state.inv.push(it);
  emit(state, { t: 'loot', item: it, auto: auto });
  return it;
}

// ============================ SECTION: SIMULATION =========================
function gainXp(state, x) {
  var h = state.hero, guard = 0;
  h.xp = cap(h.xp + x);
  while (h.xp >= xpNeed(h.lvl) && guard++ < 500 && h.lvl < 99999) {
    h.xp -= xpNeed(h.lvl); h.lvl++;
    dirty(state);
    emit(state, { t: 'levelUp', level: h.lvl });
  }
  if (h.lvl > state.stats.bestLevel) state.stats.bestLevel = h.lvl;
}
function gainGold(state, g) { state.gold = cap(state.gold + g); state.stats.gold = cap(state.stats.gold + g); }
function gainMat(state, k, n, sum) {
  state.mats[k] = cap(state.mats[k] + n);
  if (sum) sum.mats[k] += n;
}
// trade xp and the trade's material, integrated level segment by level segment (live, catch-up and offline agree)
function gainTrade(state, dt, sum) {
  var id = state.trades.active, mk = TRADE_MAT[id], left = dt, guard = 0;
  while (left > 0 && guard++ < 200) {
    var xp = state.trades.xp[id], lvl = tradeLevel(xp), rate = tradeRate(state, lvl), mr = matRate(state, lvl);
    if (lvl >= 99) { state.trades.xp[id] = cap(xp + rate * left); gainMat(state, mk, mr * left, sum); if (sum) sum.tradeXp += rate * left; break; }
    var need = TRADE_XP[lvl + 1] - xp, t = need / rate;
    if (t > left) { state.trades.xp[id] = xp + rate * left; gainMat(state, mk, mr * left, sum); if (sum) sum.tradeXp += rate * left; break; }
    state.trades.xp[id] = TRADE_XP[lvl + 1]; left -= t; gainMat(state, mk, mr * t, sum);
    if (sum) { sum.tradeXp += need; sum.tradeLevels[id]++; }
    dirty(state);
    emit(state, { t: 'tradeLevel', trade: id, level: lvl + 1 });
  }
}
// --- potions ---
function potionStrength(state, def) { return def.base * (1 + BAL.potionLvl * (tradeLevel(state.trades.xp.foraging) - 1)); }
function drinkNow(state, def, auto, sum) {
  state.potions[def.id]--; state.stats.potions++;
  state.buffs[def.id] = { t: BAL.potionTime, p: potionStrength(state, def) };
  if (sum) sum.potionsUsed[def.id]++;
  dirty(state);
  emit(state, { t: 'potion', id: def.id, name: def.name, auto: !!auto });
}
// t seconds of the buffs' time pass; auto-drink re-drinks from stock as each runs out
function passBuffs(state, t, sum) {
  if (!(t > 0)) return;
  for (var i = 0; i < POTIONS.length; i++) {
    var def = POTIONS[i], id = def.id, b = state.buffs[id], left = t, guard = 0;
    while (left > 1e-12 && guard++ < 100000) {
      if (b.t > 0) {
        var use = Math.min(b.t, left); b.t -= use; left -= use;
        if (b.t <= 1e-9) {
          b.t = 0; b.p = 0; dirty(state);
          if (!(state.autoDrink[id] && state.potions[id] > 0)) emit(state, { t: 'buffEnd', id: id, name: def.name });
        }
      } else if (state.autoDrink[id] && state.potions[id] > 0) { drinkNow(state, def, true, sum); b = state.buffs[id]; }
      else break;
    }
  }
}
function setMaxDepth(state, d) {
  if (d > state.maxDepth) { state.maxDepth = d; state.run.stall = 0; }
  if (d > state.stats.bestDepth) state.stats.bestDepth = d;
}
function changeDepth(state, d) {
  var from = state.depth;
  state.depth = d; state.kills = 0; state.mon = pendingMon();
  dirty(state);
  emit(state, { t: 'depth', depth: d, from: from, biome: rosterKeyAt(state, d) });
}
function monName(state, e, d, m) {
  if (m.boss) return bossName(e, d);
  if (m.el.length) return eliteName(m.el, e.nm);
  return m.lc ? 'lesser ' + e.nm : e.nm;
}
function spawn(state) {
  var d = state.depth, e = monDef(state, d), boss = bossPending(state, d), m = state.mon, cp = m.cp, cph = m.cph, i;
  m.max = monHp(e, d, boss); m.hp = m.max; m.boss = boss; m.tl = boss ? BAL.bossTime : 0; m.atkT = 0; m.n = 0; m.spawn = 0;
  m.el = []; m.sh = 0; m.shm = 0; m.lc = 0; m.cp = 0; m.cph = 0;
  if (!boss && cp > 0 && cph > 0) { // the next lesser copy of a split elite
    m.lc = 1; m.cp = cp - 1; m.cph = cph; m.max = m.hp = cph; m.tl = BAL.eliteFlee;
  } else if (!boss && eliteChance(d) > 0 && rnd(state) < eliteChance(d)) {
    var pool = ELITE_KEYS.slice(), n = eliteModCount(d);
    for (i = 0; i < n; i++) m.el.push(pool.splice(rint(state, pool.length), 1)[0]);
    m.max = m.hp = cap(m.max * BAL.eliteHp); m.tl = BAL.eliteFlee;
    if (hasMod(state, 'shielded')) m.shm = m.sh = cap(BAL.shield * m.max);
  }
  emit(state, { t: 'spawn', nm: monName(state, e, d, m), boss: boss, depth: d, elite: m.el.length ? m.el.slice() : null, copy: !!m.lc });
  if (boss) emit(state, { t: 'bossStart', nm: bossName(e, d), depth: d, time: BAL.bossTime });
}
function onKill(state) {
  var d = state.depth, e = monDef(state, d), S = stats(state), m = state.mon, boss = m.boss, elite = m.el.length > 0, copy = !!m.lc;
  var rm = elite ? BAL.eliteGold : copy ? BAL.splitReward : 1, rx = elite ? BAL.eliteXp : copy ? BAL.splitReward : 1;
  var gold = cap(Math.ceil(goldBase(d) * (boss ? BAL.bossGold : 1)) * S.gold * rm), xp = cap(xpBase(e, d) * (boss ? BAL.bossXp : 1) * S.xp * rx);
  var nm = monName(state, e, d, m);
  state.stats.kills++;
  if (!copy) state.kills++;
  if (elite) state.stats.elites++;
  gainGold(state, gold);
  emit(state, { t: 'kill', nm: nm, boss: boss, gold: gold, xp: xp, depth: d, elite: elite ? m.el.slice() : null, copy: copy });
  if (boss) { state.stats.bosses++; state.kills = BAL.quota; emit(state, { t: 'bossKill', nm: bossName(e, d), depth: d }); }
  gainXp(state, xp);
  var rk = REGION_MAT[regionKey(d)];
  if (boss) {
    gainMat(state, rk, BAL.bossMat, null);
    var others = MAT_KEYS.filter(function (k) { return k !== rk; });
    gainMat(state, others[rint(state, others.length)], BAL.bossMatOther, null);
  } else if (elite && rnd(state) < BAL.eliteMat) gainMat(state, rk, 1, null);
  if (boss) dropItem(state, d, boss);
  else if (elite) { if (rnd(state) < eliteDropChance(S)) dropItem(state, d, false, BAL.eliteFind); }
  else if (!copy && rnd(state) < S.drop) dropItem(state, d, false);
  // a splitting elite leaves two lesser copies behind; a copy passes the rest on
  var cp = 0, cph = 0;
  if (elite && hasMod(state, 'splitting')) { cp = BAL.splitN; cph = cap(m.max * BAL.splitHp); emit(state, { t: 'split', nm: nm, n: cp }); }
  else if (copy && m.cp > 0) { cp = m.cp; cph = m.cph; }
  if (state.kills >= BAL.quota && d >= state.maxDepth) setMaxDepth(state, d + 1);
  if (state.auto.descend && state.kills >= BAL.quota && d < state.maxDepth) changeDepth(state, d + 1); // (copies stay behind)
  else { state.mon = pendingMon(); state.mon.cp = cp; state.mon.cph = cph; }
}
function damage(state, dmg, src, crit) {
  var m = state.mon, sh = 0;
  if (m.el.length) {
    if (hasMod(state, 'armoured')) dmg = Math.max(dmg * BAL.armourMin, dmg - BAL.armour * m.max);
    if (m.sh > 0) { // the shield takes the blow first; Strike hits it twice as hard
      var k = src === 'strike' ? 2 : 1, sd = dmg * k;
      if (sd <= m.sh) { m.sh -= sd; sh = sd; dmg = 0; } else { sh = m.sh; dmg -= m.sh / k; m.sh = 0; }
      if (m.sh <= 0) { m.sh = 0; emit(state, { t: 'shieldBreak' }); }
    }
  }
  m.hp -= dmg;
  emit(state, { t: 'hit', dmg: dmg + sh, crit: !!crit, src: src, shield: sh }); // dmg = all of it, shield = the part the shield took
  if (m.hp <= 0) { onKill(state); return true; }
  return false;
}
function alive(state) { var m = state.mon; return m.spawn <= 0 && m.hp > 0; }
function heroAttack(state, S, strike) {
  var m = state.mon, e = monDef(state, state.depth), src = strike ? 'strike' : 'hero';
  if (e.f.miss > 0 && rnd(state) < e.f.miss) { emit(state, { t: 'miss', src: src }); return false; }
  var crit = rnd(state) < S.cc;
  var dmg = S.heroDmg * (crit ? S.cm : 1) * (strike ? BAL.strikeMult : 1) * srcMul('hero', e, m.boss, m.hp / m.max);
  return damage(state, cap(dmg), src, crit);
}
function heroDie(state) {
  state.stats.deaths++;
  state.hero.hp = 0; state.hero.dead = BAL.reviveTime; state.hero.stun = 0;
  state.auto.descend = false;
  emit(state, { t: 'death', depth: state.depth });
  changeDepth(state, Math.max(1, state.depth - 1));
}
// every live check of "does the current monster carry elite modifier k" goes through here (one place to suppress one)
function hasMod(state, k) { var el = state.mon && state.mon.el; return !!el && el.length > 0 && el.indexOf(k) >= 0; }
function enragedNow(state) { var m = state.mon; return hasMod(state, 'enraged') && m.hp < m.max * 0.5; }
function monsterSwing(state, S) {
  var m = state.mon, d = state.depth, e = monDef(state, d), f = e.f, h = state.hero;
  m.n++;
  var raw = monDmg(d, m.boss) * f.fierce * (m.el.length ? BAL.eliteDmg : 1) * (enragedNow(state) ? BAL.enrage : 1), kind = 'hit';
  if (f.surprise && m.n === 1) raw *= 2;
  if (f.breath && m.n % 5 === 0) { raw *= 2.5; kind = 'breath'; }       // replaces the normal blows
  else if (f.spell && m.n % 4 === 0) { raw *= 2; kind = 'spell'; }
  else raw *= f.multiMul * (1 - drAt(S.armor, d));
  raw = cap(raw * S.taken);
  h.hp -= raw;
  emit(state, { t: 'heroHurt', dmg: raw, kind: kind, hits: kind === 'hit' ? f.multi : 1 });
  if (f.drain) m.hp = Math.min(m.max, m.hp + 0.02 * m.max);
  if (hasMod(state, 'vampiric')) m.hp = Math.min(m.max, m.hp + BAL.vampire * m.max);
  if (f.paralyze && rnd(state) < 0.15) h.stun = 1;
  if (h.hp <= 0) heroDie(state);
}
// the hero's health over h seconds: regeneration (halved by a poisoner) less the region's Miasma; false = the hero fell
function heroHeal(state, S, h, poison) {
  var hero = state.hero;
  hero.hp = Math.min(S.maxHp, hero.hp + (S.regen * (poison ? 0.5 : 1) - S.hz.drain) * S.maxHp * h);
  if (hero.hp <= 0) { heroDie(state); return false; }
  return true;
}
// one sub-step of real simulation (h <= BAL.step)
function step(state, h) {
  var hero = state.hero, S, i;
  gainTrade(state, h, null);
  passBuffs(state, h, null);
  if (state.sCd > 0) state.sCd = Math.max(0, state.sCd - h);
  state.stats.time += h; state.run.time += h; state.run.stall += h;
  S = stats(state);
  if (hero.dead > 0) {
    hero.dead -= h;
    if (hero.dead <= 0) { hero.dead = 0; hero.hp = S.maxHp; emit(state, { t: 'revive' }); }
    return;
  }
  var m = state.mon;
  if (m.spawn > 0) {
    if (!heroHeal(state, S, h, false)) return;
    m.spawn -= h;
    if (m.spawn <= 0) spawn(state);
    return;
  }
  var e = monDef(state, state.depth), f = e.f;
  if (!heroHeal(state, S, h, f.poison)) return;
  if (m.boss) {
    m.tl -= h;
    if (m.tl <= 0) { state.stats.bossFails++; emit(state, { t: 'bossFail', depth: state.depth }); changeDepth(state, Math.max(1, state.depth - 1)); return; }
  } else if (m.el.length || m.lc) { // an elite (or its copy) not slain in time slips away: no reward, no kill
    m.tl -= h;
    if (m.tl <= 0) { emit(state, { t: 'flee', nm: monName(state, e, state.depth, m) }); state.mon = pendingMon(); return; }
  }
  var heal = (f.regen ? (m.boss ? 0.01 : 0.03) : 0) + S.hz.heal * (m.boss ? 1 / 3 : 1) + (hasMod(state, 'regenerating') ? BAL.eliteRegen : 0);
  if (heal > 0) m.hp = Math.min(m.max, m.hp + m.max * heal * h);
  // hero
  if (hero.stun > 0) hero.stun = Math.max(0, hero.stun - h);
  else {
    hero.atkT += h * S.aps * (f.frightful ? 0.85 : 1);
    var guard = 0;
    while (hero.atkT >= 1 && guard++ < 8) {
      hero.atkT -= 1;
      if (heroAttack(state, S, false)) { hero.atkT = Math.min(hero.atkT, 1); return; }
      S = stats(state);
    }
    if (hero.atkT > 1) hero.atkT = 1;
  }
  // party
  for (i = 0; i < PARTY.length; i++) {
    if (!S.pd[i]) continue;
    state.pT[i] += h * S.pSpd / PARTY[i].iv;
    if (state.pT[i] < 1) continue;
    state.pT[i] -= 1; if (state.pT[i] > 1) state.pT[i] = 1;
    var id = PARTY[i].id;
    if (f.miss > 0 && rnd(state) < f.miss) { emit(state, { t: 'miss', src: id }); continue; }
    if (damage(state, cap(S.pd[i] * PARTY[i].iv / S.pSpd * srcMul(id, e, m.boss, m.hp / m.max)), id, false)) return;
  }
  // monster
  m.atkT += h * S.hz.monSpd * (enragedNow(state) ? BAL.enrage : 1);
  if (m.atkT >= BAL.monInterval) { m.atkT -= BAL.monInterval; monsterSwing(state, S); }
}

function checkAchievements(state) {
  for (var i = 0; i < ACHIEVEMENTS.length; i++) {
    var a = ACHIEVEMENTS[i];
    if (state.ach[a.id] || !(a.stat(state) >= a.goal)) continue;
    state.ach[a.id] = 1; dirty(state);
    emit(state, { t: 'achievement', id: a.id, name: a.name });
  }
}

// --- analytic fast-forward (offline + big-dt catch-up) ---------------------
// Walks depth by depth using estimate(); no purchases are made, so once the
// hero stalls the remaining time is spent farming in a handful of chunks.
function newSummary() {
  var tl = {}; for (var i = 0; i < TRADES.length; i++) tl[TRADES[i].id] = 0;
  return { requested: 0, seconds: 0, capped: false, cap: 0, efficiency: 1, gold: 0, xp: 0, kills: 0, bosses: 0, elites: 0, deaths: 0,
    levels: 0, items: 0, depthFrom: 0, depthTo: 0, depthGained: 0, tradeXp: 0, tradeLevels: tl, achievements: [],
    mats: freshMats(), potionsUsed: zeroMap(POTIONS) };
}
// n kills that count toward the quota at depth d, worth what estimate() `est` says (elites and copies averaged in)
function awardKills(state, d, n, boss, eff, sum, acc, est) {
  if (n <= 0) return;
  var gold = cap(est.gold * n * eff), xp = cap(est.xp * n * eff);
  gainGold(state, gold); gainXp(state, xp);
  var nk = n * (1 + est.copies), ne = n * est.eliteKills; // counted like kills; their rewards at the efficiency
  state.stats.kills += nk; sum.gold = cap(sum.gold + gold); sum.xp = cap(sum.xp + xp); sum.kills += nk;
  state.stats.elites += ne; sum.elites += ne;
  if (boss) { state.stats.bosses += n; sum.bosses += n; }
  var rk = REGION_MAT[regionKey(d)];
  if (boss) {
    gainMat(state, rk, BAL.bossMat * n * eff, sum);
    for (var i = 0; i < MAT_KEYS.length; i++) if (MAT_KEYS[i] !== rk) gainMat(state, MAT_KEYS[i], BAL.bossMatOther * n * eff / 3, sum);
  } else if (ne > 0) gainMat(state, rk, ne * BAL.eliteMat * eff, sum);
  acc.drops += boss ? n : n * est.drops * eff;
  while (acc.drops >= 1 && acc.made < 40) { acc.drops -= 1; acc.made++; dropItem(state, d, boss); sum.items++; }
  if (acc.made >= 40) acc.drops = 0;
}
function fastForward(state, secs, eff, sum) {
  var acc = { drops: 0, made: 0 }, left = secs, iter = 0, lvl0 = state.hero.lvl, farmChunk = Math.max(30, secs / 12), passed = 0;
  var blocked = 0, blockedLvl = 0; // boss depth we could not beat (and the hero level we tried at)
  quiet++;
  try {
    sum.depthFrom = state.maxDepth;
    gainTrade(state, secs, sum);
    state.stats.time += secs; state.run.time += secs; state.run.stall += secs;
    if (state.hero.dead > 0) { left -= state.hero.dead; state.hero.dead = 0; }
    while (left > 0 && iter++ < 3000) {
      // the potions' time passes with the fight's (auto-drink keeps them up while the stock lasts)
      if (secs - left > passed) { passBuffs(state, secs - left - passed, sum); passed = secs - left; }
      var S = stats(state), d = state.depth, t, n;
      if (bossPending(state, d)) {
        var eb = estimate(state, d, S, true);
        if (eb.winnable && eb.safe) {
          t = eb.ttk + BAL.spawnDelay + 0.2;
          if (t > left) break;
          left -= t;
          awardKills(state, d, 1, true, eff, sum, acc, eb);
          setMaxDepth(state, d + 1); state.kills = BAL.quota;
          if (state.auto.descend) { state.depth = d + 1; state.kills = 0; }
          continue;
        }
        // lost: the timer runs out (or the hero falls) and we are pushed back
        if (!eb.safe && eb.winnable) { state.stats.deaths++; sum.deaths++; state.auto.descend = false; left -= BAL.reviveTime; }
        else { state.stats.bossFails++; left -= BAL.bossTime; }
        blocked = d; blockedLvl = state.hero.lvl;
        state.depth = Math.max(1, d - 1); state.kills = 0;
        continue;
      }
      var e = estimate(state, d, S, false);
      if (e.ttk === Infinity) { // cannot even kill: go up, or wait it out at depth 1
        if (d > 1) { state.depth = d - 1; state.kills = 0; state.auto.descend = false; continue; }
        break;
      }
      var nextBlocked = (d + 1 === blocked && state.hero.lvl === blockedLvl);
      var canMove = state.auto.descend && !nextBlocked;
      if (!e.safe && d > 1 && (!canMove || e.surviveKills < BAL.quota + 2)) { // would die here: retreat, stop descending
        state.stats.deaths++; sum.deaths++; state.auto.descend = false;
        left -= BAL.reviveTime; state.depth = d - 1; state.kills = 0;
        continue;
      }
      if (canMove) {
        n = Math.max(0, BAL.quota - state.kills); t = n * e.cycle;
        if (t > left) { n = Math.floor(left / e.cycle); awardKills(state, d, n, false, eff, sum, acc, e); state.kills += n; left = 0; break; }
        left -= t;
        awardKills(state, d, n, false, eff, sum, acc, e);
        setMaxDepth(state, d + 1);
        state.depth = d + 1; state.kills = 0;
        continue;
      }
      // farming: a chunk of time here; if a boss blocks us, each lap also burns one failed attempt
      t = Math.min(left, farmChunk);
      var frac = nextBlocked ? (BAL.quota * e.cycle) / (BAL.quota * e.cycle + BAL.bossTime + 1) : 1;
      n = Math.floor(t * frac / e.cycle);
      awardKills(state, d, n, false, eff, sum, acc, e);
      state.kills = Math.min(BAL.quota, state.kills + n);
      if (state.kills >= BAL.quota) setMaxDepth(state, d + 1);
      left -= t;
    }
    if (iter >= 3000 && left > 0) { // runaway guard: bank the rest as farming here
      var S2 = stats(state), e2 = estimate(state, state.depth, S2, false);
      if (e2.ttk !== Infinity) awardKills(state, state.depth, Math.floor(left / e2.cycle), false, eff, sum, acc, e2);
    }
    if (secs > passed) passBuffs(state, secs - passed, sum);
    state.mon = pendingMon();
    state.hero.hp = stats(state).maxHp; state.hero.stun = 0; state.hero.atkT = 0;
    var before = {}, k;
    for (k in state.ach) before[k] = 1;
    checkAchievements(state);
    for (k in state.ach) if (!before[k]) sum.achievements.push(k);
  } finally { quiet--; }
  sum.levels = state.hero.lvl - lvl0;
  sum.depthTo = state.maxDepth; sum.depthGained = sum.depthTo - sum.depthFrom;
  return sum;
}

function tick(state, dt) {
  if (!fin(dt) || dt <= 0) return;
  dirty(state);
  if (dt > BAL.maxRealDt) {
    dt = Math.min(dt, 30 * 86400);
    var sum = newSummary();
    sum.requested = sum.seconds = dt;
    fastForward(state, dt, 1, sum);
    emit(state, Object.assign({ t: 'catchup' }, sum));
    return;
  }
  var left = dt;
  while (left > 1e-9) {
    var h = left < BAL.step ? left : BAL.step;
    step(state, h);
    left -= h;
  }
  checkAchievements(state);
}
function offlineInfo(state) {
  return { cap: BAL.offlineCap + BAL.voidCap * state.runeUp.void, efficiency: Math.min(1, BAL.offlineEff + BAL.voidEff * state.runeUp.void) };
}
function applyOffline(state, seconds) {
  var sum = newSummary(), info = offlineInfo(state);
  sum.cap = info.cap; sum.efficiency = info.efficiency;
  if (!fin(seconds) || seconds <= 0) return sum;
  sum.requested = seconds; sum.capped = seconds > info.cap; sum.seconds = Math.min(seconds, info.cap);
  dirty(state);
  fastForward(state, sum.seconds, info.efficiency, sum);
  state.stats.offline += sum.seconds;
  return sum;
}

// ============================ SECTION: ACTIONS ============================
function findInv(state, id) { for (var i = 0; i < state.inv.length; i++) if (state.inv[i].id === id) return i; return -1; }
function findItem(state, id) { // an equipped or pack item by id -> item | null
  for (var i = 0; i < SLOTS.length; i++) { var g = state.gear[SLOTS[i].id]; if (g && g.id === id) return g; }
  var ix = findInv(state, id);
  return ix >= 0 ? state.inv[ix] : null;
}
// how many of a recipe the stock allows (count = n | 'max') -> {count, cost:{k: total}, affordable}
function craftBulk(state, r, count) {
  var have = Infinity, k, c = r.cost;
  for (k in c) {
    if (k === 'gemN') continue;
    var need = k === 'gem' ? c.gemN : c[k], own0;
    if (k === 'gem') { var gd = gemDef(c.gem); own0 = state.gems[gd.def.id][gd.tier - 1]; }
    else own0 = k === 'shards' ? state.shards : state.mats[k];
    have = Math.min(have, Math.floor(own0 / need + 1e-9));
  }
  var n = count === 'max' ? Math.min(have, 1e6) : Math.floor(Number(count)), out = {};
  if (!(n >= 1)) n = 0;
  var shown = Math.max(1, n); // (the cost of one when none can be made)
  for (k in c) { if (k === 'gemN') continue; out[k === 'gem' ? c.gem : k] = (k === 'gem' ? c.gemN : c[k]) * shown; }
  return { count: n, cost: out, affordable: n >= 1 && n <= have };
}
function spend(state, c) { state.gold = Math.max(0, state.gold - c); }
function prestigeInfo(state) {
  var cleared = state.maxDepth - 1, now = runesFor(cleared), nextAt = Math.max(cleared + 1, BAL.ascendDepth), guard = 0;
  while (runesFor(nextAt) <= now && guard++ < 1000) nextAt++;
  return { available: cleared >= BAL.ascendDepth, requiredDepth: BAL.ascendDepth, cleared: cleared, runesNow: now,
    runesNext: runesFor(nextAt), nextAt: nextAt, runes: state.runes, ascensions: state.stats.ascensions, startDepth: startDepthFor(state) };
}

var actions = {
  strike: function (state) {
    if (state.hero.dead > 0 || state.sCd > 0 || !alive(state)) return false;
    state.sCd = BAL.strikeCd; state.stats.strikes++;
    heroAttack(state, stats(state), true);
    return true;
  },
  buyTraining: function (state, id, count) {
    var def = byId(TRAINING, id);
    if (!def) return false;
    var b = bulk(function (l) { return trainingCost(def, l); }, state.training[id], def.max, count === undefined ? 1 : count, state.gold);
    if (!b.count || !b.affordable) return false;
    spend(state, b.cost); state.training[id] += b.count; dirty(state);
    return true;
  },
  levelParty: function (state, id, count) {
    var ix = -1, i;
    for (i = 0; i < PARTY.length; i++) if (PARTY[i].id === id) ix = i;
    if (ix < 0) return false;
    if (ix > 0 && !(state.party[PARTY[ix - 1].id] > 0)) return false; // hire in order
    var def = PARTY[ix];
    var b = bulk(function (l) { return partyCost(def, l); }, state.party[id], 0, count === undefined ? 1 : count, state.gold);
    if (!b.count || !b.affordable) return false;
    spend(state, b.cost); state.party[id] += b.count; dirty(state);
    return true;
  },
  hire: function (state, id) {
    if (!own(state.party, id) || state.party[id] > 0) return false;
    return actions.levelParty(state, id, 1);
  },
  equip: function (state, itemId, slot) {
    var ix = findInv(state, itemId);
    if (ix < 0) return false;
    var it = state.inv[ix], target;
    if (it.s === 'ring') {
      if (slot !== undefined && slot !== 'ring1' && slot !== 'ring2') return false;
      target = slot || bestSlotFor(state, it).slot;
    } else {
      if (slot !== undefined && slot !== it.s) return false;
      target = it.s;
    }
    state.inv.splice(ix, 1);
    doEquip(state, it, target);
    return true;
  },
  unequip: function (state, slot) {
    if (!byId(SLOTS, slot) || !state.gear[slot] || state.inv.length >= BAL.invCap) return false;
    state.inv.push(state.gear[slot]); state.gear[slot] = null; dirty(state);
    var S = stats(state); if (state.hero.hp > S.maxHp) state.hero.hp = S.maxHp;
    return true;
  },
  salvage: function (state, itemId) {
    var ix = findInv(state, itemId);
    if (ix < 0) return false;
    doSalvage(state, state.inv.splice(ix, 1)[0]);
    return true;
  },
  salvageAll: function (state, maxQuality) {
    var mq = maxQuality === undefined ? 4 : Number(maxQuality), keep = [], n = 0;
    if (!(mq >= 0)) return false;
    for (var i = 0; i < state.inv.length; i++) {
      if (state.inv[i].q <= mq) { doSalvage(state, state.inv[i]); n++; } else keep.push(state.inv[i]);
    }
    state.inv = keep;
    return n > 0;
  },
  equipBest: function (state) {
    var any = false, again = true, guard = 0;
    while (again && guard++ < 50) {
      again = false;
      for (var i = 0; i < state.inv.length; i++) {
        var it = state.inv[i], b = bestSlotFor(state, it);
        if (b.gain > 1e-9) { state.inv.splice(i, 1); doEquip(state, it, b.slot); any = again = true; break; }
      }
    }
    return any;
  },
  reforge: function (state, slot) {
    var it = byId(SLOTS, slot) ? state.gear[slot] : null;
    if (!it) return false;
    var c = reforgeCost(it);
    if (c === null || state.shards < c) return false;
    state.shards -= c; it.up++; state.stats.reforges++; dirty(state);
    return true;
  },
  setTrade: function (state, id) {
    if (!byId(TRADES, id) || state.trades.active === id) return false;
    state.trades.active = id;
    return true;
  },
  setDepth: function (state, d) {
    d = Number(d);
    if (!fin(d) || d !== Math.floor(d) || d < 1 || d > state.maxDepth || d === state.depth || state.hero.dead > 0) return false;
    changeDepth(state, d);
    return true;
  },
  descend: function (state) { return actions.setDepth(state, state.depth + 1); },
  ascendStairs: function (state) { return actions.setDepth(state, state.depth - 1); },
  toggleAuto: function (state, key, value) {
    if (key !== 'descend' && key !== 'equip') return false;
    state.auto[key] = value === undefined ? !state.auto[key] : !!value;
    return true;
  },
  setAutoSalvage: function (state, q) {
    q = Number(q);
    if (!fin(q) || q !== Math.floor(q) || q < 0 || q > 4) return false;
    state.auto.salvage = q;
    return true;
  },
  buyRune: function (state, id, count) {
    var def = byId(RUNES, id);
    if (!def) return false;
    var b = bulk(function (l) { return runeCost(def, l); }, state.runeUp[id], def.max, count === undefined ? 1 : count, state.runes);
    if (!b.count || !b.affordable) return false;
    state.runes -= b.cost; state.runeUp[id] += b.count; dirty(state);
    return true;
  },
  ascend: function (state) {
    var p = prestigeInfo(state);
    if (!p.available || p.runesNow < 1) return false;
    var st = state.stats, i;
    st.ascensions++; st.runes += p.runesNow; state.runes += p.runesNow;
    if (!st.fastest || state.run.time < st.fastest) st.fastest = state.run.time;
    var from = state.maxDepth;
    for (i = 0; i < TRAINING.length; i++) state.training[TRAINING[i].id] = 0;
    for (i = 0; i < PARTY.length; i++) { state.party[PARTY[i].id] = 0; state.pT[i] = 0; }
    for (i = 0; i < SLOTS.length; i++) if (state.gear[SLOTS[i].id]) stashGems(state, state.gear[SLOTS[i].id]); // gems are kept
    for (i = 0; i < state.inv.length; i++) stashGems(state, state.inv[i]);
    for (i = 0; i < SLOTS.length; i++) state.gear[SLOTS[i].id] = null;
    state.inv = []; state.shards = 0;
    state.hero = { lvl: 1, xp: 0, hp: 1, atkT: 0, dead: 0, stun: 0 };
    var sd = startDepthFor(state);
    state.depth = sd; state.maxDepth = sd; state.kills = 0; state.gold = startGoldFor(sd);
    state.mon = pendingMon(); state.run = { time: 0, stall: 0 }; state.sCd = 0;
    dirty(state);
    state.hero.hp = stats(state).maxHp;
    emit(state, { t: 'ascend', runes: p.runesNow, depth: from });
    checkAchievements(state);
    return true;
  },
  // ---- the Workshop ----
  craft: function (state, id, count) {
    var r = byId(RECIPES, id);
    if (!r) return false;
    var b = craftBulk(state, r, count === undefined ? 1 : count);
    if (!b.affordable) return false;
    var n = b.count, c = r.cost, k;
    for (k in c) {
      if (k === 'gemN') continue;
      if (k === 'gem') { var gd = gemDef(c.gem); state.gems[gd.def.id][gd.tier - 1] -= c.gemN * n; }
      else if (k === 'shards') state.shards -= c[k] * n;
      else state.mats[k] = Math.max(0, state.mats[k] - c[k] * n);
    }
    if (r.kind === 'potion') state.potions[id] += n;
    else if (r.kind === 'gem') { var go = gemDef(id); state.gems[go.def.id][go.tier - 1] += n; }
    else state.reagents[id] += n;
    state.stats.crafted += n;
    emit(state, { t: 'craft', id: id, name: r.name, n: n });
    return true;
  },
  drink: function (state, id) {
    var def = byId(POTIONS, id);
    if (!def || !(state.potions[id] >= 1) || state.buffs[id].t > 0) return false;
    drinkNow(state, def, false, null);
    return true;
  },
  setAutoDrink: function (state, id, value) {
    if (!byId(POTIONS, id)) return false;
    state.autoDrink[id] = value === undefined ? !state.autoDrink[id] : !!value;
    return true;
  },
  socket: function (state, itemId, gemId) {
    var it = findItem(state, itemId), gd = gemDef(gemId);
    if (!it || !gd || !(state.gems[gd.def.id][gd.tier - 1] >= 1) || gemsOf(it).length >= socketsOf(it)) return false;
    state.gems[gd.def.id][gd.tier - 1]--;
    it.g = gemsOf(it).concat([gemId]);
    dirty(state);
    return true;
  },
  unsocket: function (state, itemId, index) {
    var it = findItem(state, itemId), gl = it ? gemsOf(it) : NO_GEMS;
    index = Number(index);
    if (!it || !(index >= 0 && index < gl.length && index === Math.floor(index))) return false;
    var gd = gemDef(gl[index]), c = BAL.unsocket[gd.tier - 1];
    if (state.shards < c) return false;
    state.shards -= c; state.gems[gd.def.id][gd.tier - 1]++;
    it.g = gl.slice(0, index).concat(gl.slice(index + 1));
    dirty(state);
    var S1 = stats(state); if (state.hero.hp > S1.maxHp) state.hero.hp = S1.maxHp;
    return true;
  },
  chisel: function (state, itemId, index) {
    var it = findItem(state, itemId);
    index = Number(index);
    if (!it || !(state.reagents.chisel >= 1) || !(index >= 0 && index < it.a.length && index === Math.floor(index))) return false;
    var others = it.a.filter(function (a, i) { return i !== index; }).map(function (a) { return a[0]; });
    var pool = affixPool(it.il).filter(function (k) { return others.indexOf(k) < 0; });
    state.reagents.chisel--;
    it.a[index] = [pool[rint(state, pool.length)], Math.round((0.5 + 0.5 * rnd(state)) * 100) / 100];
    dirty(state);
    var S = stats(state); if (state.hero.hp > S.maxHp) state.hero.hp = S.maxHp;
    return true;
  },
  punch: function (state, itemId) {
    var it = findItem(state, itemId);
    if (!it || it.x || !(state.reagents.punch >= 1)) return false;
    state.reagents.punch--; it.x = 1;
    if (!Array.isArray(it.g)) it.g = [];
    return true;
  }
};

// ============================ SECTION: VIEWS ==============================
function rel(a, b) { return b > 0 ? a / b - 1 : 0; }
function whatIf(state, S, o) {
  var N = computeStats(state, o);
  return { dDps: rel(N.totalDps, S.totalDps), dHp: rel(N.maxHp, S.maxHp), dGold: rel(N.gold, S.gold), S: N };
}
function plusOne(map, id) { var o = {}; for (var k in map) o[k] = map[k]; o[id]++; return o; }
function itemView(state, it, equipped) {
  var st = itemStats(it), base = it.up ? itemStats({ s: it.s, q: it.q, il: it.il, up: 0, a: it.a }) : st, rows = [], k;
  for (k in st) {
    var isArmor = k === 'armor', label = STAT_LABEL[k] || AFFIXES[k].label;
    var txt = function (v) { return isArmor ? '+' + format(Math.round(v)) + ' ' + label : '+' + pct(v) + ' ' + label; };
    rows.push({ k: k, label: label, value: st[k], text: txt(st[k]), base: base[k], baseText: txt(base[k]) });
  }
  var v = salvageValue(it), gl = gemsOf(it), out = {
    id: it.id, slot: it.s, name: it.n, q: it.q, quality: QUALITIES[it.q].name, color: QUALITIES[it.q].color, il: it.il,
    up: it.up, maxUp: BAL.maxUp, equipped: !!equipped, stats: rows,
    affixes: it.a.map(function (a, i) { return { index: i, k: a[0], label: AFFIXES[a[0]].label }; }),
    sockets: socketsOf(it), punched: !!it.x, canPunch: !it.x,
    gems: gl.map(function (gid, i) { var gd = gemDef(gid); return { index: i, id: gid, name: gemName(gid), color: gd.def.color,
      text: '+' + pct(gd.def.vals[gd.tier - 1]) + ' ' + gd.def.label, unsocketCost: BAL.unsocket[gd.tier - 1] }; }),
    salvage: { gold: cap(v.gold * stats(state).gold), shards: v.shards },
    reforgeCost: equipped ? reforgeCost(it) : null, compare: null
  };
  if (!equipped) {
    var S = stats(state), b = bestSlotFor(state, it);
    out.compare = { slot: b.slot, dDps: rel(b.S.totalDps, S.totalDps), dHp: rel(b.S.maxHp, S.maxHp), dGold: rel(b.S.gold, S.gold),
      dXp: rel(b.S.xp, S.xp), dArmor: b.S.armor - S.armor, upgrade: b.gain > 1e-9 };
  }
  return out;
}
var TRAIN_TEXT = {
  might:     function (S, l) { return format((BAL.heroDmg + BAL.mightDmg * l * milestoneMult(l))) + ' base damage'; },
  vitality:  function (S, l) { return format(BAL.heroHp + BAL.vitHp * l * milestoneMult(l)) + ' base health'; },
  swiftness: function (S, l) { return '+' + pct(0.03 * l) + ' attack speed'; },
  precision: function (S, l) { return '+' + pct(0.01 * l) + ' crit, +' + pct(0.04 * l) + ' crit damage'; },
  fortune:   function (S, l) { return '+' + pct(0.03 * l) + ' gold'; }
};
var TRAIN_VAL = {
  might: function (l) { return BAL.heroDmg + BAL.mightDmg * l * milestoneMult(l); },
  vitality: function (l) { return BAL.heroHp + BAL.vitHp * l * milestoneMult(l); },
  swiftness: function (l) { return 0.03 * l; }, precision: function (l) { return 0.01 * l; }, fortune: function (l) { return 0.03 * l; }
};
var PARTY_SUPPORT = {
  fighter:   function (l) { return l > 0 ? '-15% damage taken' : ''; },
  rogue:     function (l) { return '+' + pct(0.005 * l) + ' gold'; },
  cleric:    function (l) { return l > 0 ? 'heals ' + pct(Math.min(0.03, 0.005 + 0.0001 * l)) + ' health/s' : ''; },
  ranger:    function (l) { return '+' + pct(0.01 * l) + ' experience'; },
  wizard:    function () { return 'x3 vs bosses'; },
  barbarian: function () { return 'x2 below half health'; },
  paladin:   function (l) { return '+' + pct(0.02 * l) + ' hero health'; },
  warlock:   function (l) { return '+' + pct(0.1 * milestoneCount(l)) + ' all damage'; }
};
var RUNE_TEXT = {
  ash:  function (s, l) { return 'x' + format(1 + BAL.ash * l) + ' all damage'; },
  bone: function (s, l) { return 'x' + format(1 + BAL.bone * l) + ' gold'; },
  iron: function (s, l) { return 'start at depth ' + (1 + BAL.ironDepth * l) + ', +' + pct(BAL.ironHp * l) + ' health'; },
  void: function (s, l) { return formatTime(BAL.offlineCap + BAL.voidCap * l) + ' offline at ' + pct(Math.min(1, BAL.offlineEff + BAL.voidEff * l)) + ', +' + pct(BAL.voidTrade * l) + ' trade speed'; }
};
function hazardView(state, d) {
  var hd = hazardDef(d);
  if (!hd) return null;
  var S = stats(state), r = hd.res ? S.res[hd.res] : 0, full = hazardX(hd, d, 0), x = hazardX(hd, d, r);
  return { id: hd.id, name: hd.name, res: hd.res, resName: hd.res ? byId(RES_TYPES, hd.res).name : null, resistance: r,
    strength: full, effect: x, effectText: hd.text(x), fullText: hd.text(full), counter: hd.res ? RES_COUNTER[hd.res] : NO_COUNTER[hd.id],
    cycle: Math.floor((d - 1) / 200) };
}
function costList(state, cost, n) {
  var out = [];
  for (var k in cost) {
    if (k === 'gemN') continue;
    var need = (k === 'gem' ? cost.gemN : cost[k]) * (n || 1), have, name;
    if (k === 'gem') { var gd = gemDef(cost.gem); have = state.gems[gd.def.id][gd.tier - 1]; name = gemName(cost.gem); }
    else if (k === 'shards') { have = state.shards; name = 'shards'; }
    else { have = state.mats[k]; name = byId(MATERIALS, k).name.toLowerCase(); }
    out.push({ k: k === 'gem' ? cost.gem : k, name: name, n: need, have: have, ok: have >= need - 1e-9 });
  }
  return out;
}
function potionText(def, p) { return '+' + pct(p) + ' ' + def.desc; }
function recipeDesc(state, r) {
  if (r.kind === 'potion') { var pd = byId(POTIONS, r.id); return potionText(pd, potionStrength(state, pd)) + ' for ' + formatTime(BAL.potionTime) + '.'; }
  if (r.kind === 'gem') {
    var gd = gemDef(r.id), t = '+' + pct(gd.def.vals[gd.tier - 1]) + ' ' + gd.def.label + ' in a socket';
    return gd.tier > 1 ? 'Three ' + gemName(r.cost.gem) + 's made one: ' + t + '.' : t + '.';
  }
  return byId(REAGENTS, r.id).desc;
}
function recipeHave(state, r) {
  if (r.kind === 'potion') return state.potions[r.id];
  if (r.kind === 'gem') { var gd = gemDef(r.id); return state.gems[gd.def.id][gd.tier - 1]; }
  return state.reagents[r.id];
}
function bonusText(b) { var p = []; for (var k in b) p.push('+' + pct(b[k]) + ' ' + ACH_LABEL[k]); return p.join(', '); }

var view = {
  monster: function (state) {
    var d = state.depth, e = monDef(state, d), m = state.mon, live = alive(state);
    var boss = live ? m.boss : bossPending(state, d), el = live ? m.el : [];
    return {
      depth: d, biome: rosterKeyAt(state, d), index: (d - 1) % 20, nm: e.nm, name: live ? monName(state, e, d, m) : (boss ? bossName(e, d) : e.nm), lvl: e.lvl,
      undead: e.undead, alive: live, spawnIn: live ? 0 : Math.max(0, m.spawn) + Math.max(0, state.hero.dead),
      hp: live ? m.hp : 0, maxHp: live ? m.max : monHp(e, d, boss), isBoss: boss,
      bossTimeLeft: live && m.boss ? Math.max(0, m.tl) : 0, bossTime: BAL.bossTime,
      isElite: el.length > 0, isCopy: live && !!m.lc, elite: el.map(function (k) { return { id: k, name: ELITE_MODS[k].name, desc: ELITE_MODS[k].desc }; }),
      shield: live ? m.sh : 0, shieldMax: live ? m.shm : 0, enraged: live && enragedNow(state),
      fleeIn: live && (el.length || m.lc) ? Math.max(0, m.tl) : 0, fleeTime: BAL.eliteFlee,
      abilities: e.abilities.filter(function (a) { return own(ABILITIES, a); }).map(function (a) { return { id: a, name: ABILITIES[a].name, desc: ABILITIES[a].desc }; })
    };
  },
  hero: function (state) {
    var S = stats(state), h = state.hero, bd = [{ id: 'hero', name: 'Hero', dps: S.heroDps, share: S.totalDps > 0 ? S.heroDps / S.totalDps : 0 }];
    for (var i = 0; i < PARTY.length; i++) if (S.pd[i] > 0) bd.push({ id: PARTY[i].id, name: PARTY[i].name, dps: S.pd[i], share: S.pd[i] / S.totalDps });
    return {
      level: h.lvl, xp: h.xp, xpNext: xpNeed(h.lvl), hp: Math.max(0, Math.min(h.hp, S.maxHp)), maxHp: S.maxHp, dead: h.dead > 0, reviveIn: h.dead,
      stunned: h.stun > 0, damage: S.heroDmg, attackSpeed: S.aps, critChance: S.cc, critMult: S.cm, regenPerSec: S.regen * S.maxHp,
      armor: S.armor, damageReduction: 1 - (1 - drAt(S.armor, state.depth)) * S.taken, goldMult: S.gold, xpMult: S.xp, dropChance: S.drop,
      allDamageMult: S.allDmg, heroDps: S.heroDps, partyDps: S.partyDps, totalDps: S.totalDps,
      strikeDamage: S.heroDmg * BAL.strikeMult, strikeReady: state.sCd <= 0 && h.dead <= 0 && alive(state), breakdown: bd,
      resist: { poison: S.res.poison, cold: S.res.cold, heat: S.res.heat, shadow: S.res.shadow }
    };
  },
  progress: function (state) {
    var d = state.depth;
    return { depth: d, maxDepth: state.maxDepth, kills: Math.min(state.kills, BAL.quota), quota: bossPending(state, d) ? 1 : BAL.quota,
      canDescend: d < state.maxDepth && state.hero.dead <= 0, canGoUp: d > 1 && state.hero.dead <= 0, isBossDepth: isBossDepth(d),
      bossPending: bossPending(state, d), nextBossDepth: Math.ceil(Math.max(d, 1) / BAL.bossEvery) * BAL.bossEvery,
      autoDescend: state.auto.descend, runTime: state.run.time, stall: state.run.stall, biome: biomeAt(d), hazard: hazardView(state, d) };
  },
  biome: function (x) { return biomeAt(typeof x === 'number' ? Math.max(1, Math.floor(x)) : x.depth); },
  hazard: function (state, d) { return hazardView(state, d === undefined ? state.depth : Math.max(1, Math.floor(Number(d) || 1))); },
  rates: function (state) {
    var S = stats(state), d = state.depth, e = estimate(state, d, S, false), eb = estimate(state, d, S, true), ok = e.ttk !== Infinity;
    return { killTime: e.cycle, killsPerSec: ok ? 1 / e.cycle : 0, goldPerSec: ok ? e.gold / e.cycle : 0, xpPerSec: ok ? e.xp / e.cycle : 0,
      goldPerKill: e.gold, bossKillTime: eb.ttk, bossWinnable: eb.winnable, bossSafe: eb.safe, safe: e.safe };
  },
  training: function (state) {
    var S = stats(state);
    return TRAINING.map(function (def) {
      var l = state.training[def.id], maxed = def.max > 0 && l >= def.max, cost = maxed ? 0 : trainingCost(def, l);
      var w = maxed ? { dDps: 0, dHp: 0, dGold: 0 } : whatIf(state, S, { training: plusOne(state.training, def.id) });
      return { id: def.id, name: def.name, desc: def.desc, level: l, maxLevel: def.max, maxed: maxed, cost: cost,
        affordable: !maxed && state.gold >= cost, unlocked: true, effect: TRAIN_VAL[def.id](l), nextEffect: TRAIN_VAL[def.id](l + 1),
        effectText: TRAIN_TEXT[def.id](S, l), nextText: maxed ? '' : TRAIN_TEXT[def.id](S, l + 1),
        nextMilestone: (def.id === 'might' || def.id === 'vitality') ? nextMilestone(l) : (def.max || null),
        dDps: w.dDps, dHp: w.dHp, dGold: w.dGold };
    });
  },
  party: function (state) {
    var S = stats(state);
    return PARTY.map(function (def, i) {
      var l = state.party[def.id], cost = partyCost(def, l), unlocked = i === 0 || state.party[PARTY[i - 1].id] > 0;
      var w = whatIf(state, S, { party: plusOne(state.party, def.id) });
      return { id: def.id, name: def.name, cls: def.cls, desc: def.desc, support: def.support, level: l, hired: l > 0, unlocked: unlocked,
        cost: cost, affordable: unlocked && state.gold >= cost, dps: S.pd[i], nextDps: w.S.pd[i], share: S.totalDps > 0 ? S.pd[i] / S.totalDps : 0,
        milestoneMult: milestoneMult(l), nextMilestone: nextMilestone(l), supportText: PARTY_SUPPORT[def.id](l),
        dDps: w.dDps, dHp: w.dHp, dGold: w.dGold };
    });
  },
  bulk: function (state, kind, id, count) {
    var def, none = { count: 0, cost: 0, affordable: false };
    if (kind === 'training') { def = byId(TRAINING, id); return def ? bulk(function (l) { return trainingCost(def, l); }, state.training[id], def.max, count, state.gold) : none; }
    if (kind === 'party') { def = byId(PARTY, id); return def ? bulk(function (l) { return partyCost(def, l); }, state.party[id], 0, count, state.gold) : none; }
    if (kind === 'rune') { def = byId(RUNES, id); return def ? bulk(function (l) { return runeCost(def, l); }, state.runeUp[id], def.max, count, state.runes) : none; }
    if (kind === 'craft') { def = byId(RECIPES, id); if (!def) return none; var cb = craftBulk(state, def, count); return { count: cb.count, cost: cb.cost, affordable: cb.affordable }; }
    return none;
  },
  runes: function (state) {
    return { runes: state.runes, earned: state.stats.runes, rows: RUNES.map(function (def) {
      var l = state.runeUp[def.id], maxed = def.max > 0 && l >= def.max, cost = maxed ? 0 : runeCost(def, l);
      return { id: def.id, name: def.name, desc: def.desc, color: def.color, level: l, maxLevel: def.max, maxed: maxed, cost: cost,
        affordable: !maxed && state.runes >= cost, effectText: RUNE_TEXT[def.id](state, l), nextText: maxed ? '' : RUNE_TEXT[def.id](state, l + 1) };
    }) };
  },
  trades: function (state) {
    return { active: state.trades.active, rows: TRADES.map(function (def) {
      var xp = state.trades.xp[def.id], l = tradeLevel(xp), lo = TRADE_XP[l], hi = l >= 99 ? lo : TRADE_XP[l + 1], b = tradeBonus(def, l);
      return { id: def.id, name: def.name, desc: def.desc, level: l, xp: xp, xpIntoLevel: xp - lo, xpForLevel: hi - lo,
        progress: l >= 99 ? 1 : (xp - lo) / (hi - lo), bonus: b, bonusText: '+' + pct(b) + ' ' + def.bonus,
        nextMilestone: l >= 90 ? null : (Math.floor(l / 10) + 1) * 10, active: state.trades.active === def.id, xpPerSec: tradeRate(state, l),
        mat: TRADE_MAT[def.id], matName: byId(MATERIALS, TRADE_MAT[def.id]).name.toLowerCase(), matPerMin: matRate(state, l) * 60 };
    }) };
  },
  workshop: function (state) {
    var act = state.trades.active, al = tradeLevel(state.trades.xp[act]);
    return {
      mats: MATERIALS.map(function (m) { return { id: m.id, name: m.name, trade: m.trade, count: state.mats[m.id], perMin: m.trade === act ? matRate(state, al) * 60 : 0 }; }),
      potions: POTIONS.map(function (def) {
        var b = state.buffs[def.id], on = b.t > 0, p = on ? b.p : potionStrength(state, def);
        return { id: def.id, name: def.name, short: def.short, res: def.res || null, stock: state.potions[def.id], active: on, timeLeft: b.t, duration: BAL.potionTime,
          strength: p, effectText: potionText(def, p), autoDrink: state.autoDrink[def.id] };
      }),
      gems: GEMS.map(function (def) {
        return { id: def.id, name: def.name, color: def.color, label: def.label, tiers: [1, 2, 3].map(function (t) {
          return { id: def.id + t, tier: t, name: GEM_TIERS[t - 1] + ' ' + def.name, count: state.gems[def.id][t - 1], value: def.vals[t - 1], text: '+' + pct(def.vals[t - 1]) + ' ' + def.label }; }) };
      }),
      reagents: REAGENTS.map(function (r) { return { id: r.id, name: r.name, desc: r.desc, count: state.reagents[r.id] }; }),
      recipes: RECIPES.map(function (r) {
        var mx = craftBulk(state, r, 'max');
        return { id: r.id, group: r.group, name: r.name, desc: recipeDesc(state, r), cost: costList(state, r.cost, 1), have: recipeHave(state, r),
          max: mx.count, affordable: mx.count >= 1 };
      })
    };
  },
  buffs: function (state) {
    var out = [];
    for (var i = 0; i < POTIONS.length; i++) {
      var def = POTIONS[i], b = state.buffs[def.id];
      if (b.t > 0) out.push({ id: def.id, name: def.name, short: def.short, res: def.res || null, timeLeft: b.t, duration: BAL.potionTime, strength: b.p,
        effectText: potionText(def, b.p), stock: state.potions[def.id], autoDrink: state.autoDrink[def.id] });
    }
    return out;
  },
  inventory: function (state) {
    return { cap: BAL.invCap, count: state.inv.length, shards: state.shards, autoEquip: state.auto.equip, autoSalvage: state.auto.salvage,
      items: state.inv.map(function (it) { return itemView(state, it, false); }) };
  },
  gear: function (state) {
    return SLOTS.map(function (sl) { var it = state.gear[sl.id]; return { slot: sl.id, slotName: sl.name, item: it ? itemView(state, it, true) : null }; });
  },
  prestige: prestigeInfo,
  achievements: function (state) {
    return ACHIEVEMENTS.map(function (a) {
      var done = !!state.ach[a.id];
      return { id: a.id, name: a.name, desc: a.desc, bonusText: bonusText(a.bonus), done: done, progress: done ? 1 : clamp(a.stat(state) / a.goal, 0, 1) };
    });
  },
  stats: function (state) {
    return STAT_DEFS.map(function (d) {
      var v = state.stats[d[0]];
      // depths and levels read as plain integers (not '2.00K'); no ascension yet is a dash, not '0s'
      var text = d[2] === 't' ? (d[0] === 'fastest' && !(v > 0) ? '\u2014' : formatTime(v))
        : ((d[0] === 'bestDepth' || d[0] === 'bestLevel') && v < 1e6 ? String(Math.floor(v)) : format(Math.floor(v)));
      return { id: d[0], label: d[1], value: v, text: text };
    });
  },
  settings: function (state) { return { autoDescend: state.auto.descend, autoEquip: state.auto.equip, autoSalvage: state.auto.salvage }; },
  offline: offlineInfo
};

// ============================ SECTION: EXPORT =============================
var DEFS = {
  training: TRAINING.map(function (d) { return { id: d.id, name: d.name, desc: d.desc, max: d.max }; }),
  party: PARTY.map(function (d) { return { id: d.id, name: d.name, cls: d.cls, desc: d.desc, support: d.support, baseCost: d.baseCost, baseDps: d.baseDps }; }),
  runes: RUNES.map(function (d) { return { id: d.id, name: d.name, desc: d.desc, max: d.max, color: d.color }; }),
  trades: TRADES.map(function (d) { return { id: d.id, name: d.name, desc: d.desc, bonus: d.bonus }; }),
  achievements: ACHIEVEMENTS.map(function (a) { return { id: a.id, name: a.name, desc: a.desc, bonusText: bonusText(a.bonus) }; }),
  qualities: QUALITIES.map(function (q) { return { id: q.id, name: q.name, color: q.color, mult: q.mult, affixes: q.affixes }; }),
  slots: SLOTS, biomes: BIOMES, abilities: ABILITIES,
  materials: MATERIALS, resTypes: RES_TYPES, eliteMods: ELITE_MODS, sockets: SOCKETS,
  potions: POTIONS.map(function (p) { return { id: p.id, name: p.name, short: p.short, res: p.res || null, stat: p.stat || null, base: p.base, cost: p.cost, desc: p.desc }; }),
  gems: GEMS.map(function (g) { return { id: g.id, name: g.name, stat: g.stat, vals: g.vals, color: g.color, label: g.label }; }), gemTiers: GEM_TIERS,
  reagents: REAGENTS, recipes: RECIPES.map(function (r) { return { id: r.id, group: r.group, name: r.name, cost: r.cost }; }),
  hazards: (function () { var o = {}; for (var k in HAZARDS) o[k] = { id: HAZARDS[k].id, name: HAZARDS[k].name, res: HAZARDS[k].res, base: HAZARDS[k].base, max: HAZARDS[k].max }; return o; })(),
  affixes: (function () { var o = {}; for (var k in AFFIXES) o[k] = { label: AFFIXES[k].label }; return o; })(),
  balance: BAL
};

var DCCore = {
  VERSION: VERSION, DEFS: DEFS,
  create: create, load: load, save: save, tick: tick, applyOffline: applyOffline, drainEvents: drainEvents,
  actions: actions, view: view, format: format, formatTime: formatTime
};
if (typeof globalThis !== 'undefined') globalThis.DCCore = DCCore;
if (typeof module !== 'undefined' && module.exports) module.exports = DCCore;
})();
