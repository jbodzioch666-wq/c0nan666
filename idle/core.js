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
 *         mats:{ore,fish,logs,herbs}, potionsUsed:{potionId:n}, camp:[{id, level}]}
 *        (gold/xp/kills = gained; levels = hero levels; depth* = maxDepth;
 *         tradeLevels = levels gained per trade; mats = materials gained (trade
 *         output at full rate like trade xp, elite/boss drops at the efficiency);
 *         potionsUsed = auto-drunk; elites may be fractional (averaged);
 *         camp = camp buildings whose construction finished, with the level reached;
 *         no events are emitted. The catch-up summary has the same fields)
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
 *   -- v3: companion skills ("abilities" to the player), talents, formation --
 *   Code says "skills" (SKILLS, state.cd ...); players read "ability". PARTY order
 *   everywhere: 0 fighter, 1 rogue, 2 cleric, 3 ranger, 4 wizard, 5 barbarian,
 *   6 paladin, 7 warlock. Skill ids: cry, backstab, hallow, volley, fireball,
 *   rage, aegis, hex (see DEFS.skills).
 *   cd[8]        seconds until each companion's skill is ready (0 = ready; a ready
 *                skill waits for a live foe). 0..120
 *   aura{cry,mark,hallow,warm,chill,rage,hex,dmark,ham,frostSlow,open,fan,ground,aegis}
 *                seconds left on each party-side effect (0 = off), 0..60. They run on
 *                across kills (Hex hangs over the battlefield: the next foe is hexed).
 *                warm = Kindling, chill = Chill (Frost Nova), dmark = Death Mark,
 *                ham = Hamstring, frostSlow = Frost Nova slow, open = Opening (Strike
 *                crit window after a Backstab), fan = Fan the Flames window, ground =
 *                Consecrate, aegis = the Aegis ward's duration
 *   ext{cry,rage,hex}  seconds already added by Strikes to the current cast, 0..60; ext also
 *                holds the live timers of a few talents (fl, flT, tw, twP, rn, pz, ig, si, trap, rb,
 *                rp, cs: see SECTION: SKILLS (live-play hooks)), 0..60
 *   ward         Aegis / Warding / Mana Shield absorb left (hp), 0..maxHp
 *   wardBlk      1 = the next breath/spell swing is blocked whole (Oathbound: every one, boss)
 *   bash         1 = Shield Bash still available during this Aegis
 *   carry        damage waiting for the next foe (Scatter, Chain Lightning, Poisoned Blade, Doom), >= 0
 *   saveT{last,rise}  seconds until Last Stand / Resurrection can fire again, 0..300
 *   tal{companionId:[t10,t25,t50,t75,t100]}  0 none, 1..3 chosen, 11..13 auto-chosen
 *                (choice = value % 10; the first change of an auto pick is free).
 *                A pick works only once its tier's level (10/25/50/75/100) is
 *                reached this run; picks are kept through Ascend.
 *   form{companionId:0|1}  0 front, 1 back; always four and four (hired or not).
 *                Default front: fighter, rogue, barbarian, paladin.
 *   auto.talents boolean (default true): an unpicked tier is given its
 *                recommended choice (stored 11..13) the moment it is reached
 *   mon.st       seconds the monster is stunned (skips swings), 0..5
 *   pT[i]        may now be -1..10 (a stagger costs a front-liner its next blow)
 *   All of these are live (stage A2): skills cast in step(), auras run, wards soak.
 *
 *   -- v4: the Camp --
 *   camp{lv:{buildingId:0..10}, job:null|{id, t, T}}
 *                lv = level of each building (ids: forge, tavern, library, shrine,
 *                storehouse, apothecary, watchtower - DEFS.camp order); job = the one
 *                construction under way: id = the building, t = seconds left (0..T),
 *                T = total seconds of that level. The job builds level lv[id] + 1.
 *                Kept through Ascend (job included). A v3 save loads with every level 0
 *                and no job; on load levels are clamped to 0..10 and a job whose
 *                building is unknown or already at 10 is dropped (T is recomputed from
 *                the level, t clamped to 0..T).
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
 *                                 stash) and reagents, and the Camp (levels and a
 *                                 running job). Tavern 3 / 6 / 9: the first 2 / 4 / 6
 *                                 companions (PARTY order) start hired at level 1.
 *   craft(recipeId, count=1)      count = n | 'max'; recipes in DEFS.recipes:
 *                                 potion ids, gem ids ('ruby1' cuts a Chipped Ruby
 *                                 from ore; 'ruby2'/'ruby3' combine three of the
 *                                 tier below + logs), 'chisel', 'punch'.
 *                                 Apothecary 5+: each potion brewed has a 25% chance
 *                                 (seeded PRNG, one roll per potion) to make a second
 *   drink(potionId)               refused while that kind is already active
 *   setAutoDrink(potionId, [on])  re-drink from stock whenever it runs out (also
 *                                 offline / catch-up); with stock it drinks at once
 *   socket(itemId, gemId)         equipped or pack item with a free socket
 *   unsocket(itemId, index)       costs BAL.unsocket[tier-1] shards; back to stash
 *   chisel(itemId, affixIndex)    uses a Chisel: that affix becomes a new random
 *                                 one (not a duplicate) with a new roll
 *   punch(itemId)                 uses a Socket Punch: +1 socket (once per item)
 *   pickTalent(id, tier, choice)  tier 0..4 (Lv 10/25/50/75/100), choice 1..(2 or 3).
 *                                 Free when the tier is not reached this run (a
 *                                 plan), unchosen, or auto-chosen; otherwise costs
 *                                 view.talents(id).respecCost gold (refused if
 *                                 short). Choosing the current pick again: an auto
 *                                 pick becomes a manual one (free, true); a manual
 *                                 one is refused (false). Emits {t:'talent'}.
 *   setFormation(frontIds)        exactly 4 distinct party ids go to the front, the
 *                                 rest to the back (free, instant)
 *   swapRow(idA, idB)             two companions in different rows trade places
 *   toggleAuto('talents', [v])    turning it on auto-picks every reached, unpicked tier
 *   (all of these call dirty(): S.guard, S.sk and the perks follow at once)
 *   -- v4: the Camp --
 *   build(buildingId)             starts building the next level: pays both materials
 *                                 at once (view.camp row.cost). Refused (false) while a
 *                                 job runs (one at a time), at level 10, when short of
 *                                 a material, or for an unknown id. Emits campStart.
 *                                 The job runs on game time (tick, catch-up, offline);
 *                                 when it ends the level rises (campDone) and its bonus
 *                                 applies at once
 *   cancelBuild()                 stops the job and refunds its materials in full
 *                                 (false when nothing is being built). Emits campCancel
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
 *                 kind = 'training'|'party'|'rune'|'craft'|'camp', count = n|'max'
 *                 (craft: cost = {material|shards|gemId: total}; camp: count is
 *                 ignored, always the next level: {count: 1 (0 at level 10), cost:
 *                 {material: n}, affordable} - affordable ignores a running job)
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
 *   settings -> {autoDescend, autoEquip, autoSalvage, autoTalents}
 *   offline  -> {cap, efficiency}
 *
 *   -- v3 additions (skills / talents / formation) --
 *   party rows += {skill: skillView, talents:[{tier,level,reached,pick,auto,name}],
 *                 talentPending, row:'front'|'back', slot, guard, perkText}
 *     skillView = {id, name, desc, fx, owner, cd, cdLeft, ready, active, activeLeft,
 *                  dur, pow, B, n, mul, vsElite, vsBoss, passive, text, strike,
 *                  hooks:[string], flags:{name:value}}
 *       cd = resolved cooldown (after milestones, talents, perk); cdLeft = state.cd;
 *       ready = hired, not passive, cdLeft 0; active/activeLeft = its aura running;
 *       dur = effect seconds; pow = utility strength (cry/mark/hex: damage share,
 *       hallow: heal share of max hp, aegis: absorb share of max hp, rage: attack
 *       speed multiplier); B = burst in seconds of the owner's own DPS, landed in
 *       n hits, times mul (and vsElite / vsBoss); passive = 0, or the always-on
 *       strength share of a "no cast" form; text = the current numbers in words;
 *       strike = the Strike interaction; hooks = elite/hazard/boss answers
 *     talents[t].pick = choice 1..3 or 0, auto = auto-chosen, name = picked choice
 *       or null; talentPending = a reached tier is still unchosen (auto off)
 *     guard = this companion's share of guard now (hired front-liners only)
 *     perkText = 'Front: Hold the Line - ...' (the perk of the row it stands in)
 *   talents(state, id) -> {id, name, level, respecCost, gold, auto, tiers:[{tier, level,
 *                 reached, pick, auto, free, cost, affordable, choices:[{n, key, name,
 *                 desc, rec, changes, fx}]}]}   (null for an unknown id; cost = what
 *                 changing this tier costs now, 0 when free; changes = "changes the
 *                 ability"; fx = its own effect kind or null)
 *   formation -> {front:[id x4], back:[id x4], guard, guardCap, rows:[{id, name, row:
 *                 'front'|'back', slot, hired, guard, perkText, front:{name,desc},
 *                 back:{name,desc}}]}   (guard = the nominal front-row share)
 *   auras     -> [{id, src, name, left, dur, kind:'buff'|'debuff'}]  running effects
 *                 (the herobar tray and the mob plate)
 *   hero     += {guard, guardCap, ward, wardMax, strikeBonus:{mult, crit, why:[string]},
 *                effDps}   (guard = share of every monster swing the front row takes,
 *                already inside damageReduction; strikeBonus = what the next Strike gains
 *                now; effDps = DPS with the skills' averages, see SKILLS: THE AVERAGED MODEL)
 *   monster  += {suppressed:[eliteModId], marks:[auraId]}  (Hex suppression; debuff
 *                auras on the foe: mark, hex, dmark, ham, frostSlow, ground, and hallow
 *                as "no healing")
 *   rates     += {skillShare}  share of the kill DPS the skills add (0..1; 0 when off);
 *                every rate already holds the skills' averages
 *
 *   -- v4: the Camp --
 *   camp     -> {busy, built, total, standing, count, rows:[row x7]}
 *                busy = null | {id, name, level (the level being built), left (s),
 *                total (s), progress 0..1}; built = sum of all levels, total = 70;
 *                standing = buildings at level 1+, count = 7
 *     row = {id, name, desc, level, maxLevel (10), maxed, tier (0..3, campTier(level)),
 *            building (this row is the job), timeLeft (s, 0 unless building),
 *            buildTime (s, of the next level; 0 when maxed),
 *            cost:[{k, name, n, have, ok}] (the next level, primary material first,
 *            like workshop recipe costs; [] when maxed), affordable (both ok, not maxed),
 *            canBuild (affordable and no job running), whyNot (null when canBuild, else
 *            'Fully built' | 'Builders are busy' | 'Not enough <material>'),
 *            effectText (now, 'Not built yet.' at 0), nextText (at level + 1; '' maxed),
 *            perks:[{level, text, reached}]}
 *   DCCore.campTier(level) -> 0 (level 0) | 1 (1-3) | 2 (4-7) | 3 (8-10)
 *   Numbers the camp changes, already included where they are shown: itemView
 *   reforgeCost and maxUp (Forge), party cost and bulk('party') (Tavern), talents
 *   respecCost / tier cost (Tavern and Library), hero xpMult and rates (Library),
 *   prestige runesNow / runesNext / nextAt (Shrine), trades matPerMin, workshop
 *   mats perMin, offline cap and the Void rune text (Storehouse), workshop potions
 *   duration, buffs duration and the potion recipe text (Apothecary), monster
 *   fleeTime and rates (Watchtower)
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
 *     material of the region. Not slain in 45 s (+3 s per Watchtower level): it
 *     slips away (no kill).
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
 *   - Potions last 600 s of game time (+8% per Apothecary level), strength x(1 + 1%
 *     per Foraging level).
 *   - Materials: the active trade makes 0.8/min + 0.025/min per level (x Void
 *     trade speed, x(1 + 5% per Storehouse level)); bosses drop 3 of the region's
 *     material + 1 other.
 *   - Formation: the hero stands front and centre; the eight companions are four
 *     front, four back (slot = index among its row in PARTY order). Hired
 *     front-liners guard: each takes a fixed share of every monster swing off the
 *     hero (DEFS.formation.guard; total capped at 25%). Each companion has a front
 *     and a back perk that changes its ability. Companions are never hit.
 *   - Talents: five tiers per companion at Lv 10/25/50/75/100 (2/2/3/2/2 choices).
 *     Auto-pick (default on) takes the recommended one when a tier is reached.
 *     Changing a picked, reached, manual tier costs 5 levels' worth of gold.
 *   - The Camp: seven buildings (DEFS.camp), levels 0..10, one construction at a
 *     time, kept through Ascend. Level L costs round(5 L^2) of the primary material
 *     and floor(half that) of the secondary (5+2, 20+10, 45+22, 80+40, 125+62,
 *     180+90, 245+122, 320+160, 405+202, 500+250) and takes round(30 x 1.98^(L-1))
 *     seconds (30 s, 59 s, 1m58, 3m53, 7m41, 15m13, 30m08, 59m39, 1h58, 3h54) of game
 *     time; it runs offline at full rate (the offline cap applies; efficiency does
 *     not). A job that ends inside a catch-up / offline span gives its bonus for the
 *     rest of that span (from the next step of the fast-forward's walk; the
 *     Storehouse's trade output from the exact second). Per level (BAL.camp): Forge -5% reforge shards (+1 max reforge at 5 and
 *     10); Tavern -3% companion costs (2/4/6 hired after Ascend at 3/6/9); Library +4%
 *     hero xp, -6% talent change cost (free at 10); Shrine +3% runes on Ascend
 *     (before rounding down); Storehouse +5% trade materials (not drops), +30 min
 *     offline cap; Apothecary +8% potion duration (second potion 25% at 5); Watchtower
 *     elites (and split copies) wait +3 s before slipping away, elites pay +4% gold
 *     and xp (copies unchanged), elite chance cap +5 points at 10.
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
 *   {t:'potion', id, name, auto}   {t:'buffEnd', id, name}   {t:'craft', id, name, n, extra}
 *        (craft: n = how many were made, extra = how many of those the Apothecary added)
 *   -- v4 (the Camp; none of these fire in catch-up / offline - see summary.camp) --
 *   {t:'campStart', id, name, level, time}   a construction began (level = the level
 *        being built, time = its seconds)
 *   {t:'campDone', id, name, level}   it finished; the building is now at `level`
 *   {t:'campCancel', id}   cancelBuild() (materials refunded)
 *   -- v3 (skills / talents / formation) --
 *   {t:'talentReady', id, tier, pending}   a tier's level was reached this run
 *        (pending = still unchosen, i.e. auto-pick is off and nothing was planned)
 *   {t:'talent', id, tier, pick, auto, cost}   a talent was chosen (pick = choice
 *        1..3; auto = by auto-pick; cost = gold paid, 0 when free)
 *   (live play, stage A2:)
 *   {t:'cast', src, skill, fx, target:'mon'|'hero'|'party'|'self', dur, dmg?, heal?, ward?, note?}
 *        src = party id, skill = skill id, fx = effect kind (DEFS.skills[].fx or a
 *        talent's fx); note = 'shatter' | 'suppress:<mod>' | 'block' | 'cowed' |
 *        'free' (Challenge / Oathbound / Last Stand) | null; extra casts of a talent carry
 *        their own fx and note: 'smite' (fx smite: Smite, Smite the Dead), 'retribution'
 *        (fx smite), 'siphon' (fx drain), 'doom', 'twin' (Twin Spell's repeat), 'fan' (Fan
 *        the Flames). suppress:<mod> lists both with Unmake: 'suppress:shielded,armoured'
 *   {t:'hit', dmg, crit, src, skill?, n?}   skill set on ability damage (bursts,
 *        arrows, burns, carry); n = arrows / bolts folded into one event
 *   {t:'heroHurt', dmg, kind, hits, guard?:{id, dmg}, absorbed?}   guard = the
 *        front-liner shown taking part of the blow and how much it took off;
 *        absorbed = hp the ward soaked (dmg is what got through)
 *   {t:'stagger', ids:[partyId]}   a breath/spell caught the front row
 *   {t:'block', src:'paladin', dmg}   Aegis ate a breath/spell whole
 *   {t:'lastStand'}   {t:'rise', in}   (Fighter T100 Last Stand; Cleric T100 Resurrection: the
 *        hero is down for `in` (1) s where he fell, then the usual {t:'revive'}; no {t:'death'})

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
 *   DEFS.skills {skillId:{id, name, desc, fx, owner, target, aura, cd, dur, pow,
 *     B, n, strike, hooks:[string]}}   (base numbers, before milestones / talents)
 *   DEFS.skillOrder [skillId x8] (PARTY order)
 *   DEFS.talents {companionId:[[choice, ...] x5]}   choice = {n (1..3), key, name,
 *     desc, rec (recommended = the auto pick), changes ("changes the ability"),
 *     fx (null or its own effect kind), mods:{...}}   (2/2/3/2/2 choices)
 *   DEFS.talentLevels [10,25,50,75,100]
 *   DEFS.formation {home:{id:0|1}, guard:{id:share}, guardCap, perks:{id:{front:{name,
 *     desc}, back:{name,desc}}}}
 *   DEFS.auras {auraId:{src, name, kind}}
 *   DEFS.camp [{id, name, desc, max (10), mats:[primary, secondary], perks:[{level,
 *     text}]}]   (v4; ids forge, tavern, library, shrine, storehouse, apothecary,
 *     watchtower; achievements camp_1, camp_all, camp_max)
 *   DEFS.balance (the BAL constants; BAL.camp = the camp's knobs)
 *
 * ---- SKILLS: HOW THE PIECES FIT (for the builders of stages A2 / B / C) ---
 *   Talent and perk mods (TALENTS[..].mods, ROWS[..].front/back.mods) use generic
 *   keys, resolved once by resolveSkills():
 *     cd (+s), cdMul, dur (+s), durMul, pow (+x), powMul, burst (+s of DPS),
 *     burstMul, B (sets the burst seconds), n (sets the hit count), vsElite,
 *     vsBoss (multipliers), passive (no cast; always on at that share)
 *   Every other key is a named flag, copied into S.sk[i].flags with its value
 *   (e.g. shieldWall:0.25, commander:2, sniper:1). Picks apply in tier order (a
 *   later B / n wins), then the row perk. Only picked AND reached tiers count
 *   (with auto.talents on, a reached but unpicked tier counts as its recommended
 *   choice - in the live state auto-pick has already stored it; this makes the
 *   what-if numbers of a level-up onto a tier match what the player will get).
 *   Resolution:  cd  = max(1, (base + sum cd) * max(cdFloor, 1 - cdMs*ms) * prod cdMul)
 *                dur = (base + min(durCap, durMs*ms) + sum dur) * prod durMul
 *                pow = (min(powCap, base + powMs*ms) + sum pow) * prod powMul
 *                B   = (B set or base) + sum burst;  mul = prod burstMul
 *   (ms = milestoneCount(level): 1 at 10, 2 at 25, 3 at 50, +1 per 25 from 75)
 *   With BAL.skills = 0 nothing resolves (no talents, perks or guard; S.skOn false).
 *
 *   computeStats() adds to S:
 *     S.sk[8]   {id, owner, i, hired, on, lvl, ms, row (0 front, 1 back), cd, dur,
 *                pow, B, n, mul, vsElite, vsBoss, passive, flags:{}, picks:[key]}
 *               (computed for unhired companions too, for the views; on = hired
 *               and BAL.skills > 0)
 *     S.skOn    BAL.skills > 0
 *     S.guard   share of every monster swing the hired front-liners take, capped at
 *               S.guardCap (BAL.guardCap; +0.10 with Shieldbrothers, which also adds
 *               +0.02 per hired front-liner). Folded in: S.taken = S.vanguard *
 *               S.furnace * (1 - S.guard), so live play and estimate() both see it.
 *     S.vanguard  the Fighter's Vanguard factor in S.taken (0.85 hired, else 1)
 *     S.furnace   the Furnace Heat factor in S.taken (1 + x, else 1)
 *     S.slow    the Scorching / Bitter Cold attack-speed factor inside S.aps and
 *               S.pSpd (1 - x, else 1)
 *     S.drill   the Drilled Ranks party-damage factor inside S.pd (1 - x, else 1)
 *     S.cc0     crit chance before Curse (S.cc = S.cc0 * (1 - x) in the Temple)
 *     S.gold0   gold multiplier before Curse (S.gold = S.gold0 * (1 - x/2))
 *     S.regen0  regeneration before Bitter Cold's cut (S.regen = S.regen0 * cut)
 *               (auras restore these at hit / kill time: S is cached per depth and
 *               never holds aura effects)
 *     S.effDps  closed-form DPS with the skill averages (vs a plain monster with no
 *               abilities, no overkill); merit() and whatIf().dDps read it, so "best
 *               buy" values Fighter and utility levels. = S.totalDps with skills off.
 *
 *   Hooks (each one function, each owned by one stage):
 *    stage A2 (live play; done - its rules are written above its section):

 *     talentPassives(state, pa, sk)  -> {hex, pickpocket, lore, aura, mendCap,
 *                       vanguard, pd[8]}  the support numbers computeStats() uses
 *                       (Patron's Gift, Fence, Lore, Devotion x2, Iron Discipline /
 *                       Hold the Line, Titan's Grip); returns PASSIVE_BASE now
 *     skillsTick(state, S, h)   every live sub-step (hero alive, also in spawn gaps),
 *                       before the fight: count down cd / aura / ext / saveT / mon.st
 *     skillsStep(state, S, h)   after the party attacks (a live foe): cast ready skills
 *     auraMul(state, src) -> 1  damage multiplier of a hero / strike / party blow
 *     partySpd(state, S, i) -> 1  companion i's attack-speed multiplier (Berserk ...)
 *     monHealMul(state) -> 1    multiplier on every monster heal (regen, Life Drain,
 *                               Regenerating, Vampiric, Undying)
 *     monSpdMul(state) -> 1     the monster's swing-timer speed (Mark, Hamstring,
 *                               Frost Nova; 0 while mon.st > 0)
 *     skillsOnSwing(state, S, sw)  sw = {raw, kind, hits, guard:null, absorbed:0}
 *                               before a swing lands: ward / block / stagger /
 *                               weakness / taunt; may lower sw.raw; guard/absorbed
 *                               go into the heroHurt event when set
 *     skillsRegen(state, S, poison) -> net regen share of max hp per second
 *                               (holds today's formula; Hallowed Ground / Purify)
 *     skillsOnSpawn(state)      end of spawn() (carry, Challenge, Oathbound)
 *     skillsOnKill(state, S, r) r = {gold, xp, boss, elite, copy} before they are
 *                               paid (Warlord, Cutpurse, Soul Harvest)
 *     skillsOnDeath(state) -> false   the hero's hp hit 0; true = saved (Last
 *                               Stand / Resurrection) and heroDie() does nothing
 *     suppressedMods(state) -> []   elite modifiers the Hex holds; hasMod() and
 *                               view.monster().suppressed read it
 *     strikeBonus(state) -> {mult, crit, why}   view.hero().strikeBonus
 *    stage B (analytic; done - see SKILLS: THE AVERAGED MODEL below):
 *     skillAverages(state, S, d, boss, elite) -> {M, rates[], hits[], heal, swingRate,
 *                       swingDmg, regen, gold, xp, rec}  (rec = the full record skRec()
 *                       builds; SKILL_AVG_NONE with rec null when nothing casts)
 *     skillEffDps(state, S) -> S.effDps   end of computeStats()
 *     estimate(state, d, S, boss, probe)  probe = an elite modifier array: returns that
 *                       one fight {ttk, rate, sw, P, dps, taken} (tests, the sim)
 *     fastForward() runs saveT down and plays Resurrection (below)
 *     DCCore._analytic  internal: {estimate, skillAverages, stats, mexp, monHp, monDmg,
 *                       monDef} for the tests and the sim; not an API for the UI
 *    shared: skillsReset(state, keepSaveT)  clears cd/aura/ext/ward/wardBlk/bash/
 *                       carry/mon.st, and saveT unless keepSaveT (Ascend; the end
 *                       of fastForward keeps saveT)
 *
 * ---- SKILLS: THE AVERAGED MODEL (stage B; estimate(), skRec(), skBase()) ---
 *   estimate() (offline, catch-up dt > 30 s, view.rates) folds the skills in as
 *   averages per kind of fight (plain / elite / boss: skRec(), kind 0/1/2). With
 *   BAL.skills = 0 every path is bit-exact to the pre-skills model.
 *   Periods and uptimes:  P_i = cd_i / (1 + 2/P_0 [Commander] + 2/P_4 [Time Warp])
 *     (Infinity for a passive form, Rampage, or an unhired companion);
 *     u = min(1, dur / P); a passive form: u = 1 at pow x passive.
 *   Damage:  hero x (1+cry u)(1+mark u)(1+hex u [x Soulfire vs elite/boss])
 *     (1+Death Mark 3/P_1) x lifted slow x Curse crit lift; each companion x the
 *     same auras, the cry's Drilled Ranks lift ((1-u) dr + u (1+cry)) / dr, owner
 *     extras (Archmage x4/3 vs bosses, Holy Avenger, Rage: x((1-uR)(1+R)/2 + uR sp R)
 *     with R = 2 or Juggernaut 2.5, Rampage v = min(1, 6/ttk)), Deadeye, Thousand
 *     Cuts (x1.4, pierce). Bursts: rate 1/P, dmg = B x pd x mul x srcMul x vsBoss|
 *     vsElite x auras; overkill: E[min(B, hp left)] = mexp(B, X) = B - B^2/(2X) (B < X)
 *     for the share 1 - g of casts that meet a foe already hit, g = spawnT/(ttk +
 *     spawnT) meet a fresh one (min(B, X)); Scatter / Chain / Poison / Doom carry
 *     (no cap); Assassinate waits half a cycle and hits below 35%; ticking damage
 *     (Rain without Scatter, Ignite, Consecrate, Siphon) x ttk/cycle (spawn gaps).
 *     Armour per hit (n hits), Backstab ignores Armoured / Legendary.
 *   Shields: tSh = shield / dps; a Fireball shatters it at a random moment of its
 *     cooldown: (1 - g) mexp(tSh, P_4). Hex suppression of one modifier: s1 =
 *     u_hex min(1, sup / mods) (sup = 1, Unmake 2; 0 for Pact / No Suppress).
 *   Monster: heal x (1 - u_hallow) (Sanctuary 0); swings x (1 - 0.2 u_mark)(1 - Ham
 *     3/P_1)(1 - Frost 6/P_4)(1 - stun/P) - Trapper 1/P_3; damage x (1 - weakness
 *     u_hex)(1 - Taunt uR)(1 - Shield Wall u_cry cast)(1 - Aura of Protection)(Thick
 *     Skin)(1 - Divine Shield 2/P_6); breath / spell stagger the front row (blocked or
 *     not); Aegis soaks min(W maxHp, normal swings over its dur) per P_6 and blocks one
 *     special; Oathbound blocks every special in a boss fight.
 *   Hero: regen + Hallowed Ground pow/P_2 + Sanctuary + its lifts (Poison, Miasma,
 *     Purify) x u_hallow + Second Wind / Lay on Hands / Beacon / Siphon per cast;
 *     wards (Warding, Mana Shield) per cast. Last Stand: only the safety checks count
 *     on it (one save per 60 s). Gold x (1 + Warlord cry u) x Curse lift + Cutpurse
 *     0.2 of a plain kill's gold per Backstab; xp x (1 + Soul Harvest u_hex).
 *   Resurrection (fastForward): an unsafe stretch with the rise ready costs 1 s and
 *     no depth (counts in stats.deaths as live); he goes on until a second fall would
 *     come (2 x the time to die), riseAt = then + 300 s; a boss fight whose loss <
 *     1.9 maxHp is won the same way. saveT.last / rise run down by the seconds passed.
 *   What live play must keep for these to hold: casts after the party's blows; timers
 *     (cd, auras, ext ticks) run across kills and in spawn gaps; a tick with no foe is
 *     lost (carry for Poison / Doom / Scatter / Chain); passive forms always on; Pact
 *     never suppresses. Checked by the live-vs-analytic tests in core.test.js (kill
 *     rate 12%, skills differential 7%, each elite fight 15%, safety); the model is not
 *     meant for fights of a blow or two or for heroes one swing kills (the base model's
 *     own limits). Pacing: monster hp x(1 + skillHp min(1, (d-1)/skillHpTau)).
 * ========================================================================== */
(function () {
'use strict';

var VERSION = 4;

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
  // companion skills ("abilities"), talents and formation
  skills: 1,                            // 0 = the whole system off (no guard, perks, talents or casts): tests, calibration
  // monster hp x(1 + skillHp * min(1, (d - 1) / skillHpTau)) while skills are on: the pacing offset, fitted with the
  // sim bot on seeds 1..6 (8 h) against --skills=0 after the live skills (A2) landed; re-check after balance changes
  skillHp: 1, skillHpTau: 60,
  cdMs: 0.04, cdFloor: 0.6,             // cooldown x max(cdFloor, 1 - cdMs per milestone)
  guardCap: 0.25,                       // the front row's total guard (Shieldbrothers: +0.10)
  momentum: 0.05,                       // seconds cut from every remaining cooldown per Strike (stage A2)
  respec: 5,                            // changing a talent costs respec x the companion's next level
  // the Camp (v4): seven buildings, levels 0..10, built one at a time with trade materials; kept through Ascend
  camp: {
    cost: 5, costExp: 2, second: 0.5,       // level L: primary material round(cost x L^costExp), secondary floor(primary x second)
    time: 30, timeGrowth: 1.98,             // level L takes round(time x timeGrowth^(L-1)) seconds of game time (30 s .. ~3.9 h)
    forge: 0.05, forgeUp: [5, 10],          // reforge shard cost -5% per level; +1 maximum reforge level at each of these levels
    tavern: 0.03, tavernHire: [3, 6, 9], tavernHires: [2, 4, 6], // companion costs -3% per level; hired at Lv 1 after an Ascend
    library: 0.04, libraryRespec: 0.06,     // +4% hero xp, -6% talent respec cost per level; respec free at level 10
    shrine: 0.03,                           // +3% runes earned on Ascend per level (before rounding down)
    store: 0.05, storeCap: 1800,            // +5% trade material output and +30 min offline time per level
    apoth: 0.08, apothPerk: 5, apothDouble: 0.25, // potion duration +8% per level; from level 5 a potion craft may make two
    watch: 3, watchReward: 0.04, watchCap: 0.05   // elites wait +3 s and pay +4% gold and xp per level; level 10: cap +5 points
  },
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
// (Might / Vigour and Ruby / Emerald halved in stage B: the Workshop reached depth 100 ~30% sooner; now ~10%)
var POTIONS = [
  { id: 'might',     name: 'Potion of Might',   short: 'Might',     stat: 'dmg',  base: 0.10, cost: { herbs: 3, fish: 2, ore: 1 },  desc: 'all damage' },
  { id: 'vigour',    name: 'Potion of Vigour',  short: 'Vigour',    stat: 'hp',   base: 0.12, cost: { herbs: 3, fish: 3 },          desc: 'max health, +0.5% health regen /s' },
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
  { id: 'ruby',     name: 'Ruby',     stat: 'dmg',    vals: [0.015, 0.035, 0.075], color: '#e0475a', label: 'all damage' },
  { id: 'emerald',  name: 'Emerald',  stat: 'hp',     vals: [0.02, 0.045, 0.10], color: '#4fc77a', label: 'max health' },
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

// ---- the Camp (v4) ----
var CAMP_MAX = 10;
var CAMP = [
  { id: 'forge',      name: 'Forge',      mats: ['ore', 'logs'],   desc: 'An anvil under a lean-to and a bellows-fed hearth. Reforging costs fewer shards.' },
  { id: 'tavern',     name: 'Tavern',     mats: ['fish', 'herbs'], desc: 'Warm stew and a long table. Companions ask for less gold, and old friends follow you after an Ascend.' },
  { id: 'library',    name: 'Library',    mats: ['logs', 'herbs'], desc: 'Shelves of field notes. The hero learns faster and talents are cheaper to rethink.' },
  { id: 'shrine',     name: 'Shrine',     mats: ['herbs', 'ore'],  desc: 'A standing stone ringed with candles. More runes on every Ascend.' },
  { id: 'storehouse', name: 'Storehouse', mats: ['logs', 'ore'],   desc: 'Racks, barrels and a stout door. Trades yield more, and the camp keeps working longer while you are away.' },
  { id: 'apothecary', name: 'Apothecary', mats: ['herbs', 'fish'], desc: 'Drying racks and a copper still. Potions last longer.' },
  { id: 'watchtower', name: 'Watchtower', mats: ['logs', 'fish'],  desc: 'A lookout over the stairs. Elites are spotted early: they linger longer and pay more.' }
];
// the perks of a building (milestone levels) from the BAL.camp numbers: [{level, text}]
function campPerks(id) {
  var C = BAL.camp, i, out = [];
  if (id === 'forge') for (i = 0; i < C.forgeUp.length; i++) out.push({ level: C.forgeUp[i], text: 'Items can be reforged to +' + (BAL.maxUp + i + 1) + '.' });
  else if (id === 'tavern') for (i = 0; i < C.tavernHire.length; i++) out.push({ level: C.tavernHire[i], text: 'After an Ascend the first ' + C.tavernHires[i] + ' companions come along, hired at level 1.' });
  else if (id === 'library') out.push({ level: CAMP_MAX, text: 'Changing a talent is free.' });
  else if (id === 'apothecary') out.push({ level: C.apothPerk, text: 'Brewing a potion has a ' + Math.round(C.apothDouble * 100) + '% chance to make a second one.' });
  else if (id === 'watchtower') out.push({ level: CAMP_MAX, text: 'The elite chance cap rises by ' + Math.round(C.watchCap * 100) + ' points (' + Math.round(BAL.eliteMax * 100) + '% -> ' + Math.round((BAL.eliteMax + C.watchCap) * 100) + '%).' });
  return out;
}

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

// ---- companion skills ("abilities" to the player), talents and formation ----
// one skill per companion, in PARTY order. cd / dur in seconds. pow = utility strength (grows powMs per milestone,
// capped at powCap); durMs / durCap = extra seconds per milestone (capped). B = burst in seconds of the owner's own
// DPS, landed in n hits. aura = the state.aura key that shows it running. Stage A1 only resolves these numbers;
// casting comes in stage A2.
var SKILLS = [
  { id: 'cry', owner: 'fighter', name: 'Battle Cry', fx: 'warcry', target: 'party', aura: 'cry', cd: 20, dur: 6, pow: 0.15, powMs: 0.03, powCap: 0.45, B: 0, n: 0,
    desc: 'For 6 s the hero and the party deal 15% more damage (+3% per milestone, up to +45%).',
    strike: 'Strikes deal +50% during the cry, and each one extends it by 0.25 s (up to 3 s a cast).',
    hooks: ['Drilled Ranks is suspended while it lasts.'] },
  { id: 'backstab', owner: 'rogue', name: 'Backstab', fx: 'backstab', target: 'mon', aura: null, cd: 8, dur: 0, pow: 0, B: 3, n: 1,
    desc: 'One blow worth 3 s of Sly\'s damage. It always lands as a critical hit.',
    strike: 'Opening: a Strike within 1.5 s after a Backstab always crits.',
    hooks: ['Ignores Armoured and Legendary.'] },
  { id: 'hallow', owner: 'cleric', name: 'Hallowed Ground', fx: 'heal', target: 'hero', aura: 'hallow', cd: 15, dur: 6, pow: 0.12, powMs: 0.01, powCap: 0.25, B: 0, n: 0,
    desc: 'Heals 12% of max health (+1% per milestone, up to 25%). For 6 s no monster heals, Miasma is suspended and Poison no longer halves regeneration.',
    strike: 'Each Strike during it heals the hero 1% of max health.',
    hooks: ['Stops Regeneration, Life Drain, Regenerating, Vampiric and Undying.', 'Counters Miasma.'] },
  { id: 'volley', owner: 'ranger', name: 'Volley', fx: 'volley', target: 'mon', aura: 'mark', cd: 12, dur: 4, pow: 0.10, powMs: 0.02, powCap: 0.20, B: 2.4, n: 6,
    desc: 'Six arrows, each worth 0.4 s of Fenn\'s damage; they never miss. Then Mark for 4 s: the foe takes 10% more damage from everything (+2% per milestone, up to 20%) and swings 20% slower.',
    strike: 'Called Shot: Strikes deal +25% to a marked foe.',
    hooks: ['Mark slows Savage and Enraged swings.', 'Arrows ignore Incorporeal and Nimble Escape.'] },
  { id: 'fireball', owner: 'wizard', name: 'Fireball', fx: 'fireball', target: 'mon', aura: 'warm', cd: 14, dur: 5, pow: 0, B: 4, n: 1,
    desc: 'A blast worth 4 s of Ilvane\'s damage (Arcane Focus still triples it against bosses). Then Kindling for 5 s: the hero and the party ignore Bitter Cold.',
    strike: 'Fan the Flames: the first Strike within 1 s of impact adds 25% of the fireball again.',
    hooks: ['Shatters a Shielded foe\'s shield before it burns.', 'Answers Bitter Cold.'] },
  { id: 'rage', owner: 'barbarian', name: 'Berserk', fx: 'rage', target: 'self', aura: 'rage', cd: 30, dur: 6, durMs: 0.5, durCap: 3, pow: 2, B: 0, n: 0,
    desc: 'For 6 s (+0.5 s per milestone, up to +3 s) Gruk attacks twice as fast and his Rage works at any health. An Enraged foe is cowed while it lasts.',
    strike: 'Each Strike extends it by 0.2 s (up to 3 s a cast).',
    hooks: ['Answers Enraged.', 'In the front row he taunts: the hero takes half damage during Berserk.'] },
  { id: 'aegis', owner: 'paladin', name: 'Aegis', fx: 'shield', target: 'hero', aura: 'aegis', cd: 30, dur: 10, pow: 0.20, powMs: 0.02, powCap: 0.40, B: 0, n: 0,
    desc: 'A ward for 10 s that soaks up to 20% of max health (+2% per milestone, up to 40%) and blocks the first breath or spell whole, however large.',
    strike: 'Shield Bash: the first Strike while the ward holds deals +100% and pushes the foe\'s next swing back 0.5 s.',
    hooks: ['Blocks a boss\'s breath or spell.', 'Soaks Furnace Heat and Crushing Deep.'] },
  { id: 'hex', owner: 'warlock', name: 'Hex of Ruin', fx: 'curse', target: 'mon', aura: 'hex', cd: 20, dur: 8, pow: 0.12, powMs: 0.02, powCap: 0.30, B: 0, n: 0,
    desc: 'For 8 s monsters take 12% more damage from everything and deal 12% less (+2% per milestone on both, up to 30%). It suppresses one elite modifier.',
    strike: 'Each Strike extends it by 0.2 s (up to 2 s a cast).',
    hooks: ['Suppresses the first elite modifier.', 'Suspends the Curse.'] }
];
var TIER_LV = [10, 25, 50, 75, 100];
var TIER_N = [2, 2, 3, 2, 2];
// talents: TALENTS[companionId][tier] = [choice, ...]; choice = [key, name, desc, mods, changes, fx]. The first
// choice of every tier is the recommended one (the auto pick). mods: generic keys (see the header) or named flags.
var TALENT_ROWS = {
  fighter: [
    [['rallying', 'Rallying Cry', 'The cry lasts 3 s longer.', { dur: 3 }],
     ['shieldWall', 'Shield Wall', 'During the cry the hero takes 25% less damage.', { shieldWall: 0.25 }]],
    [['commander', 'Commander', 'Each cry cuts every other ability\'s remaining cooldown by 2 s.', { commander: 2 }],
     ['ironDiscipline', 'Iron Discipline', 'Vanguard: the hero takes 25% less damage instead of 15%.', { ironDiscipline: 0.25 }]],
    [['warlord', 'Warlord', 'The cry\'s damage bonus also applies to gold.', { warlord: 1 }],
     ['drillmaster', 'Drillmaster', 'No cast: the cry is always on at 60% strength.', { passive: 0.6 }, true],
     ['challenge', 'Challenge', 'A boss or elite appearing sets off the cry for free (the cooldown is untouched).', { challenge: 1 }, true]],
    [['shieldbrothers', 'Shieldbrothers', 'Every hired front-liner guards 2% more; the guard cap rises from 25% to 35%.', { shieldbrothers: 0.02 }],
     ['secondWind', 'Second Wind', 'Each cry heals the hero 8% of max health.', { secondWind: 0.08 }]],
    [['lastStand', 'Last Stand', 'Once every 60 s, a killing blow leaves the hero at 1 health and sets off the cry.', { lastStand: 60 }],
     ['legion', 'Legion', 'Cooldown 35% shorter.', { cdMul: 0.65 }]]
  ],
  rogue: [
    [['quickHands', 'Quick Hands', 'Cooldown 2 s shorter.', { cd: -2 }],
     ['cutpurse', 'Cutpurse', 'Each Backstab pockets 20% of a kill\'s gold.', { cutpurse: 0.2 }]],
    [['poisonBlade', 'Poisoned Blade', 'Adds poison worth 1.5 s of damage over 3 s; it ignores armour and carries on to the next foe.', { poison: 1.5 }],
     ['hamstring', 'Hamstring', 'The foe swings 30% slower for 3 s.', { hamstring: 0.3 }]],
    [['flurry', 'Flurry', 'Becomes three stabs of 1.4 s of damage each, 0.3 s apart.', { B: 4.2, n: 3, flurry: 0.3 }, true],
     ['assassinate', 'Assassinate', 'Held until the foe is below 35% health, then deals 2.5 times as much.', { burstMul: 2.5, assassinate: 0.35 }, true],
     ['shadowstep', 'Shadowstep', 'A Backstab that kills refunds 60% of its cooldown.', { shadowstep: 0.6 }]],
    [['fence', 'Fence', 'Pickpocket: +1% gold per level instead of +0.5%.', { fence: 0.01 }],
     ['vitalStrike', 'Vital Strike', 'Backstab deals 1.6 times as much to bosses and elites.', { vsBoss: 1.6, vsElite: 1.6 }]],
    [['deathMark', 'Death Mark', 'After a Backstab the foe takes 15% more damage from everything for 3 s.', { deathMark: 0.15 }],
     ['thousandCuts', 'Thousand Cuts', 'Sly\'s normal blows ignore Armoured, and he attacks 40% faster.', { thousandCuts: 0.4 }]]
  ],
  cleric: [
    [['lingering', 'Lingering Light', 'Hallowed Ground lasts 3 s longer.', { dur: 3 }],
     ['greaterHeal', 'Greater Heal', 'Heals 10% more of max health.', { pow: 0.10 }]],
    [['purify', 'Purify', 'Also suspends the Curse and Bitter Cold\'s cut to regeneration.', { purify: 1 }],
     ['smiteDead', 'Smite the Dead', 'Each cast smites undead foes for 6 s of Odwin\'s damage.', { smite: 6 }, false, 'smite']],
    [['consecrate', 'Consecrate', 'The ground burns for 1 s of Odwin\'s damage every second (double against undead).', { consecrate: 1 }],
     ['prayer', 'Prayer of Mending', 'Held until the hero is below 60% health, a monster heals, or Miasma is in the air.', { prayer: 0.6 }, true],
     ['sanctuary', 'Sanctuary', 'No cast: monsters never heal, and the mending is 1% stronger.', { passive: 1, sanctuary: 0.01 }, true]],
    [['devotion', 'Devotion', 'Mending can reach 5% of max health per second instead of 3%.', { devotion: 0.05 }],
     ['warding', 'Warding', 'Each cast also wards the hero for 10% of max health.', { warding: 0.10 }]],
    [['resurrection', 'Resurrection', 'Once every 5 minutes a fallen hero rises after 1 s where he fell (no depth lost, auto-descend stays on).', { resurrection: 300 }],
     ['divineFavor', 'Divine Favor', 'Cooldown 40% shorter.', { cdMul: 0.6 }]]
  ],
  ranger: [
    [['barbed', 'Barbed Arrows', 'Mark +5%.', { pow: 0.05 }],
     ['moreArrows', 'More Arrows', 'Ten arrows (4 s of damage in all).', { B: 4, n: 10 }]],
    [['patience', 'Hunter\'s Patience', 'Mark lasts 3 s longer.', { dur: 3 }],
     ['scatter', 'Scatter', 'Arrows past the kill carry on into the next foe.', { scatter: 1 }]],
    [['rain', 'Rain of Arrows', 'A 6 s barrage, two arrows a second at 0.4 s of damage each (4.8 s in all); Mark covers the barrage +2 s; cooldown 16 s.', { cd: 4, B: 4.8, n: 12, dur: 4, rain: 6 }, true],
     ['sniper', 'Sniper', 'One arrow for 7 s of damage that ignores Armoured and goes past shields.', { B: 7, n: 1, sniper: 1 }, true],
     ['trapper', 'Trapper', 'The foe skips its next swing.', { trapper: 1 }]],
    [['lore', 'Lore', 'Hunter\'s Lore: +2% experience per level instead of +1%.', { lore: 0.02 }],
     ['packHunter', 'Pack Hunter', 'Called Shot: +75% Strike damage to a marked foe instead of +25%.', { packHunter: 0.75 }]],
    [['fusillade', 'Fusillade', 'Cooldown 40% shorter.', { cdMul: 0.6 }],
     ['deadeye', 'Deadeye', 'Fenn\'s normal shots deal 50% more to a marked foe.', { deadeye: 0.5 }]]
  ],
  wizard: [
    [['ignite', 'Ignite', 'Burns for 1.5 s more of damage over 3 s.', { ignite: 1.5 }],
     ['quickcast', 'Quickcast', 'Cooldown 3 s shorter.', { cd: -3 }]],
    [['arcanePower', 'Arcane Power', 'Fireball deals 1.5 times as much to elites.', { vsElite: 1.5 }],
     ['manaShield', 'Mana Shield', 'Each cast wards the hero for 8% of max health.', { manaShield: 0.08 }]],
    [['meteor', 'Meteor', 'Cooldown x1.8, damage x2.4, and it stuns for 1.5 s.', { cdMul: 1.8, burstMul: 2.4, stun: 1.5 }],
     ['chain', 'Chain Lightning', 'Three bolts of 1.6 s of damage; bolts past a kill jump to the next foe. No Kindling.', { B: 4.8, n: 3, chain: 1, noKindling: 1 }, true, 'lightning'],
     ['frostNova', 'Frost Nova', '3 s of damage; the foe swings 40% slower for 6 s. Kindling becomes Chill: ignore Scorching and Furnace Heat for 6 s.', { B: 3, frostSlow: 0.4, chill: 6 }, true, 'frost']],
    [['archmage', 'Archmage', 'Arcane Focus: four times the damage to bosses instead of three.', { archmage: 4 }],
     ['mastery', 'Elemental Mastery', 'Cooldown 30% shorter.', { cdMul: 0.7 }]],
    [['twinSpell', 'Twin Spell', 'Each cast repeats 1 s later at 60%.', { twin: 0.6 }],
     ['timeWarp', 'Time Warp', 'Each cast cuts every other ability\'s remaining cooldown by 2 s.', { timeWarp: 2 }]]
  ],
  barbarian: [
    [['bloodlust', 'Bloodlust', 'Berserk lasts 2 s longer.', { dur: 2 }],
     ['thickSkin', 'Thick Skin', 'In the front row, Gruk guards 15% more during Berserk (the guard cap rises as much).', { thickSkin: 0.15 }]],
    [['executioner', 'Executioner', 'A foe (not a boss) below 8% health dies to Gruk\'s next blow.', { executioner: 0.08 }],
     ['unstoppable', 'Unstoppable', 'During Berserk the hero cannot be stunned and ignores the Scorching and Bitter Cold slow.', { unstoppable: 1 }]],
    [['bloodrage', 'Bloodrage', 'Three times as fast during Berserk instead of twice.', { pow: 1 }],
     ['rampage', 'Rampage', 'No cooldown: Berserk for 3 s each time a foe drops below half health.', { rampage: 3 }, true],
     ['earthshaker', 'Earthshaker', 'Berserk opens with a slam worth 4 s of damage that stuns for 1 s.', { B: 4, n: 1, stun: 1 }, true]],
    [['juggernaut', 'Juggernaut', 'Rage: x2.5 damage instead of x2.', { juggernaut: 2.5 }],
     ['warpath', 'Warpath', 'Berserk lasts 50% longer against bosses and elites.', { warpath: 1.5 }]],
    [['endlessRage', 'Endless Rage', 'Cooldown 40% shorter.', { cdMul: 0.6 }],
     ['titansGrip', 'Titan\'s Grip', 'Gruk deals 50% more damage at all times.', { titansGrip: 1.5 }]]
  ],
  paladin: [
    [['sacredShield', 'Sacred Shield', 'The ward lasts 15 s and soaks 10% more of max health.', { dur: 5, pow: 0.10 }],
     ['retribution', 'Retribution', 'When the ward breaks or fades it bursts for 4 s of Serah\'s damage.', { retribution: 4 }, false, 'smite']],
    [['smite', 'Smite', 'Each cast also smites for 3 s of Serah\'s damage (double against undead).', { smite: 3 }, false, 'smite'],
     ['layOnHands', 'Lay on Hands', 'Each cast heals 20% of max health.', { layOnHands: 0.2 }]],
    [['oathbound', 'Oathbound', 'A boss appearing sets off Aegis for free; against bosses it blocks every breath and spell.', { oathbound: 1 }],
     ['auraProt', 'Aura of Protection', 'No cast: the hero always takes 15% less damage.', { passive: 1, auraProt: 0.15 }, true],
     ['divineShield', 'Divine Shield', 'The hero is immune for the first 2 s of each Aegis.', { divineShield: 2 }, true]],
    [['devotion', 'Devotion', 'Aura: +3% hero max health per level instead of +2%.', { devotion: 0.03 }],
     ['holyAvenger', 'Holy Avenger', 'Serah deals 50% more to undead and in the Temple Below.', { holyAvenger: 1.5 }]],
    [['guardianAngel', 'Guardian Angel', 'The ward soaks twice as much.', { powMul: 2 }],
     ['crusade', 'Crusade', 'Cooldown 40% shorter.', { cdMul: 0.6 }]]
  ],
  warlock: [
    [['malediction', 'Malediction', '+5% on both sides of the Hex.', { pow: 0.05 }],
     ['lingeringHex', 'Lingering Hex', 'The Hex lasts 4 s longer.', { dur: 4 }]],
    [['unmake', 'Unmake', 'Suppresses two elite modifiers.', { unmake: 2 }],
     ['soulHarvest', 'Soul Harvest', 'Kills under the Hex give 20% more experience.', { soulHarvest: 0.2 }]],
    [['siphon', 'Siphon', 'Drains 3 s of Mordrin\'s damage over the Hex in three ticks, each healing 2% of max health.', { siphon: 3 }, false, 'drain'],
     ['doom', 'Doom', 'The Hex ends in a blast of 6 s of damage on the current or the next foe.', { doom: 6 }, true],
     ['pact', 'Pact', 'No cast: the Hex is always on at half strength, without suppressing modifiers.', { passive: 0.5, noSuppress: 1 }, true]],
    [['patron', 'Patron\'s Gift', 'Hex passive: +15% all damage per milestone instead of +10%.', { patron: 0.15 }],
     ['weakness', 'Weakness', 'Monsters deal 25% less under the Hex instead of 12%.', { weakness: 0.25 }]],
    [['eternal', 'Eternal Torment', 'Cooldown 40% shorter.', { cdMul: 0.6 }],
     ['soulfire', 'Soulfire', 'The Hex\'s damage bonus is doubled against bosses and elites.', { soulfire: 2 }]]
  ]
};
var TALENTS = (function () {
  var out = {};
  for (var id in TALENT_ROWS) out[id] = TALENT_ROWS[id].map(function (tier) {
    return tier.map(function (c, i) { return { n: i + 1, key: c[0], name: c[1], desc: c[2], mods: c[3], rec: i === 0, changes: !!c[4], fx: c[5] || null }; });
  });
  return out;
})();
// formation: home row (0 front, 1 back), guard share in the front row, and the perk each row gives (mods as talents)
var ROWS = {
  fighter:   { home: 0, guard: 0.10, front: { name: 'Hold the Line', desc: 'Vanguard: the hero takes 20% less damage instead of 15%.', mods: { holdTheLine: 0.20 } },
                                     back: { name: 'Orders', desc: 'Battle Cry cooldown 20% shorter.', mods: { cdMul: 0.8 } } },
  rogue:     { home: 0, guard: 0.03, front: { name: 'Flanking', desc: 'Backstab deals 25% more.', mods: { burstMul: 1.25 } },
                                     back: { name: 'Shadows', desc: 'Backstab cooldown 1.5 s shorter.', mods: { cd: -1.5 } } },
  cleric:    { home: 1, guard: 0.04, front: { name: 'Battle-priest', desc: 'Hallowed Ground lasts 2 s longer.', mods: { dur: 2 } },
                                     back: { name: 'Sanctum', desc: 'Hallowed Ground heals 50% more.', mods: { powMul: 1.5 } } },
  ranger:    { home: 1, guard: 0.02, front: { name: 'Point Blank', desc: 'Volley deals 40% more.', mods: { burstMul: 1.4 } },
                                     back: { name: 'Overwatch', desc: 'Mark lasts 2 s longer.', mods: { dur: 2 } } },
  wizard:    { home: 1, guard: 0.01, front: { name: 'Battlemage', desc: 'Fireball cooldown 20% shorter.', mods: { cdMul: 0.8 } },
                                     back: { name: 'Focus', desc: 'Fireball deals 20% more.', mods: { burstMul: 1.2 } } },
  barbarian: { home: 0, guard: 0.06, front: { name: 'Taunt', desc: 'During Berserk the hero takes half damage.', mods: { taunt: 0.5 } },
                                     back: { name: 'Gathering Fury', desc: 'Berserk lasts 2 s longer.', mods: { dur: 2 } } },
  paladin:   { home: 0, guard: 0.08, front: { name: 'Bulwark', desc: 'The Aegis ward soaks 50% more.', mods: { powMul: 1.5 } },
                                     back: { name: 'Beacon', desc: 'Aegis heals 10% of max health when cast.', mods: { beacon: 0.10 } } },
  warlock:   { home: 1, guard: 0.01, front: { name: 'Blood Pact', desc: '+5% on both sides of the Hex.', mods: { pow: 0.05 } },
                                     back: { name: 'Distance', desc: 'The Hex lasts 3 s longer.', mods: { dur: 3 } } }
};
var SB_CAP = 0.10; // Shieldbrothers raises the guard cap by this much
// party-side effect timers (state.aura): who causes them, what the player reads, buff (on us) or debuff (on the foe)
var AURAS = {
  cry: { src: 'fighter', name: 'Battle Cry', kind: 'buff' }, mark: { src: 'ranger', name: 'Marked', kind: 'debuff' },
  hallow: { src: 'cleric', name: 'Hallowed Ground', kind: 'buff' }, warm: { src: 'wizard', name: 'Kindling', kind: 'buff' },
  chill: { src: 'wizard', name: 'Chill', kind: 'buff' }, rage: { src: 'barbarian', name: 'Berserk', kind: 'buff' },
  hex: { src: 'warlock', name: 'Hexed', kind: 'debuff' }, dmark: { src: 'rogue', name: 'Death Mark', kind: 'debuff' },
  ham: { src: 'rogue', name: 'Hamstrung', kind: 'debuff' }, frostSlow: { src: 'wizard', name: 'Frozen', kind: 'debuff' },
  open: { src: 'rogue', name: 'Opening', kind: 'buff' }, fan: { src: 'wizard', name: 'Fan the Flames', kind: 'buff' },
  ground: { src: 'cleric', name: 'Consecrated', kind: 'debuff' }, aegis: { src: 'paladin', name: 'Aegis', kind: 'buff' }
};
var AURA_KEYS = Object.keys(AURAS);
var MON_MARKS = ['mark', 'hex', 'dmark', 'ham', 'frostSlow', 'ground', 'hallow']; // shown on the mob plate
var EXT_KEYS = ['cry', 'rage', 'hex', 'fl', 'flT', 'tw', 'twP', 'rn', 'pz', 'ig', 'si', 'trap', 'rb', 'rp', 'cs']; // (stage A2 timers after the first three)
var GENERIC_ADD = { cd: 1, dur: 1, pow: 1, burst: 1 };
var GENERIC_MUL = { cdMul: 'cd', durMul: 'dur', powMul: 'pow', burstMul: 'burst', vsElite: 'vsElite', vsBoss: 'vsBoss' };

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
  { id: 'artisan',     name: 'Artisan',       desc: 'Craft 50 things in the Workshop.', goal: 50,   stat: function (s) { return s.stats.crafted; },    bonus: { xp: 0.05 } },
  { id: 'camp_1',      name: 'Pitched Camp',  desc: 'Build your first camp building.',  goal: 1,    stat: function (s) { return campStanding(s); },    bonus: { gold: 0.03 } },
  { id: 'camp_all',    name: 'Township',      desc: 'Build every camp building.',       goal: CAMP.length, stat: function (s) { return campStanding(s); }, bonus: { xp: 0.05 } },
  { id: 'camp_max',    name: 'Master Builder', desc: 'Raise a camp building to level 10.', goal: CAMP_MAX, stat: function (s) { return campTop(s); }, bonus: { dmg: 0.05 } }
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
function monHp(e, d, boss) { return cap(Math.ceil(BAL.monHp * curve(d, BAL.hpEarly, BAL.hpLate, BAL.hpTau) * e.tough * (boss ? BAL.bossHp : 1) *
  (BAL.skills > 0 ? 1 + BAL.skillHp * Math.min(1, (d - 1) / BAL.skillHpTau) : 1))); } // (the skills' pacing offset)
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
function eliteChance(d, capUp) { return d < BAL.eliteFrom ? 0 : Math.min(BAL.eliteMax + (capUp || 0), BAL.eliteChance + BAL.eliteGrow * (d - BAL.eliteFrom)); }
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
// mul = the Tavern's discount (campFx().party); 1 or left out = the plain price
function partyCost(def, lvl, mul) { return mul === undefined || mul === 1 ? geoCost(def.baseCost, BAL.costGrowth, lvl) : cap(Math.ceil(def.baseCost * Math.pow(BAL.costGrowth, lvl) * mul)); }
function runeCost(def, lvl) { return def.base + Math.floor(def.step * lvl); }

// --- trades ---
function tradeLevel(xp) { var L = 1; while (L < 99 && xp >= TRADE_XP[L + 1]) L++; return L; }
function tradeBonus(def, lvl) { return def.per * (lvl - 1) * Math.pow(1.1, Math.floor(lvl / 10)); }
function tradeRate(state, lvl) { return BAL.tradeXp * (1 + BAL.tradeXpLvl * (lvl - 1)) * (1 + BAL.voidTrade * state.runeUp.void); }
// sl = Storehouse level (left out: the current one)
function matRate(state, lvl, sl) { return (BAL.matRate + BAL.matLvl * (lvl - 1)) * (1 + BAL.voidTrade * state.runeUp.void) * campMatMul(sl === undefined ? state.camp.lv.storehouse : sl); }
function bestTrade(s) { var b = 1; for (var i = 0; i < TRADES.length; i++) b = Math.max(b, tradeLevel(s.trades.xp[TRADES[i].id])); return b; }
function worstTrade(s) { var b = 99; for (var i = 0; i < TRADES.length; i++) b = Math.min(b, tradeLevel(s.trades.xp[TRADES[i].id])); return b; }
function partySize(s) { var n = 0; for (var i = 0; i < PARTY.length; i++) if (s.party[PARTY[i].id] > 0) n++; return n; }

// --- the Camp (v4) ---
// cost of building level L (1..10) of a building: {primaryMat: n, secondaryMat: n} (key order = def.mats)
function campCost(def, L) {
  var C = BAL.camp, a = Math.round(C.cost * Math.pow(L, C.costExp)), o = {};
  o[def.mats[0]] = a; o[def.mats[1]] = Math.max(1, Math.floor(a * C.second));
  return o;
}
function campTime(L) { return Math.round(BAL.camp.time * Math.pow(BAL.camp.timeGrowth, L - 1)); }
// visual tier of a building level: 0 unbuilt, 1 at 1-3, 2 at 4-7, 3 at 8-10
function campTier(l) { l = Number(l) || 0; return l <= 0 ? 0 : l <= 3 ? 1 : l <= 7 ? 2 : 3; }
function campStanding(s) { var n = 0; for (var i = 0; i < CAMP.length; i++) if (s.camp.lv[CAMP[i].id] > 0) n++; return n; }
function campTop(s) { var n = 0; for (var i = 0; i < CAMP.length; i++) n = Math.max(n, s.camp.lv[CAMP[i].id]); return n; }
function campMatMul(sl) { return 1 + BAL.camp.store * sl; }
function campReached(list, l) { var n = 0; for (var i = 0; i < list.length; i++) if (l >= list[i]) n = i + 1; return n; }
// THE resolver: every number the camp changes, from the building levels. computeStats() caches it as S.cx; the
// places without an S (actions, a few views, offline info) call it directly - the same numbers either way.
//   reforge  x reforge shard cost          maxUp   maximum reforge level
//   party    x companion level cost        hires   companions hired at Lv 1 after an Ascend
//   xp       x hero experience             respec  x talent respec cost (0 = free)
//   runes    x runes earned on Ascend      mat     x trade material output     offCap  + offline cap seconds
//   potion   x potion duration             double  chance a potion craft makes a second one
//   flee     seconds an elite (or a copy) waits before it slips away
//   eliteRew x elite gold and xp           eliteCap + elite chance cap
function campFx(state) {
  var lv = state.camp.lv, C = BAL.camp, lb = lv.library, th = campReached(C.tavernHire, lv.tavern);
  return {
    reforge: 1 - C.forge * lv.forge, maxUp: BAL.maxUp + campReached(C.forgeUp, lv.forge),
    party: 1 - C.tavern * lv.tavern, hires: th ? C.tavernHires[th - 1] : 0,
    xp: 1 + C.library * lb, respec: lb >= CAMP_MAX ? 0 : 1 - C.libraryRespec * lb,
    runes: 1 + C.shrine * lv.shrine,
    mat: campMatMul(lv.storehouse), offCap: C.storeCap * lv.storehouse,
    potion: 1 + C.apoth * lv.apothecary, double: lv.apothecary >= C.apothPerk ? C.apothDouble : 0,
    flee: BAL.eliteFlee + C.watch * lv.watchtower, eliteRew: 1 + C.watchReward * lv.watchtower, eliteCap: lv.watchtower >= CAMP_MAX ? C.watchCap : 0
  };
}
function potionTime(state) { return BAL.potionTime * campFx(state).potion; }

// --- prestige ---
function runesFor(cleared, mul) { // mul = the Shrine's (campFx().runes), applied before rounding down
  if (cleared < BAL.ascendDepth) return 0;
  var r = BAL.runeBase + BAL.runeMul * Math.pow(cleared - BAL.ascendDepth, BAL.runeExp);
  return Math.floor(mul === undefined ? r : r * mul);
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
// fx = campFx(state) (the Forge: cheaper, and a higher maximum); left out = no camp
function reforgeCost(it, fx) {
  if (it.up >= (fx ? fx.maxUp : BAL.maxUp)) return null;
  var c = 4 * Math.pow(1.5, it.up) * (1 + it.il / 25);
  return fx && fx.reforge !== 1 ? Math.max(1, Math.ceil(c * fx.reforge)) : Math.ceil(c);
}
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

// ============================ SECTION: SKILLS (resolution; stage A1) =======
var NO_TAL = [0, 0, 0, 0, 0];
function talOf(state, id) { var t = state.tal && state.tal[id]; return Array.isArray(t) ? t : NO_TAL; }
// row of a companion: 0 front, 1 back
function rowOf(state, id) { var f = state.form; return f && f[id] === 1 ? 1 : 0; }
function defaultForm() { var o = {}; for (var i = 0; i < PARTY.length; i++) o[PARTY[i].id] = ROWS[PARTY[i].id].home; return o; }
// slot of a companion = its index among the members of its row, in PARTY order
function slotOf(state, id) {
  var r = rowOf(state, id), n = 0;
  for (var i = 0; i < PARTY.length; i++) { if (PARTY[i].id === id) return n; if (rowOf(state, PARTY[i].id) === r) n++; }
  return 0;
}
function partyIndex(id) { for (var i = 0; i < PARTY.length; i++) if (PARTY[i].id === id) return i; return -1; }
// the talent choice active at tier t for a companion of level lv (picked AND reached), or null
// (with auto-pick on, a reached but unpicked tier counts as its recommended choice: what a what-if level-up will get)
function activeTalent(state, id, t, lv) {
  var c = talOf(state, id)[t] % 10;
  if (c === 0 && state.auto && state.auto.talents) c = 1;
  return c > 0 && lv >= TIER_LV[t] && TALENTS[id][t][c - 1] ? TALENTS[id][t][c - 1] : null;
}
// every companion's skill after milestones, talents (picked and reached) and its row perk -> {sk:[8], guard, cap}
// pa = party levels (the what-if override or state.party)
function resolveSkills(state, pa) {
  var on = BAL.skills > 0, sk = [], i, t, k, q;
  for (i = 0; i < SKILLS.length; i++) {
    var sd = SKILLS[i], id = sd.owner, lv = pa[id] || 0, ms = milestoneCount(lv), row = rowOf(state, id);
    var add = { cd: 0, dur: 0, pow: 0, burst: 0 }, mul = { cd: 1, dur: 1, pow: 1, burst: 1, vsElite: 1, vsBoss: 1 };
    var B = sd.B, n = sd.n, passive = 0, flags = {}, picks = [], mods = [];
    if (on) {
      for (t = 0; t < TIER_LV.length; t++) { var ch = activeTalent(state, id, t, lv); if (ch) { mods.push(ch.mods); picks.push(ch.key); } }
      mods.push(ROWS[id][row ? 'back' : 'front'].mods);
    }
    for (q = 0; q < mods.length; q++) {
      for (k in mods[q]) {
        var v = mods[q][k];
        if (GENERIC_ADD[k]) add[k] += v;
        else if (GENERIC_MUL[k]) mul[GENERIC_MUL[k]] *= v;
        else if (k === 'B') B = v;
        else if (k === 'n') n = v;
        else if (k === 'passive') passive = Math.max(passive, v);
        else flags[k] = v;
      }
    }
    var pow0 = sd.powCap ? Math.min(sd.powCap, sd.pow + (sd.powMs || 0) * ms) : sd.pow;
    sk.push({
      id: sd.id, owner: id, i: i, hired: lv > 0, on: on && lv > 0, lvl: lv, ms: ms, row: row,
      cd: Math.max(1, (sd.cd + add.cd) * Math.max(BAL.cdFloor, 1 - BAL.cdMs * ms) * mul.cd),
      dur: Math.max(0, (sd.dur + Math.min(sd.durCap || 0, (sd.durMs || 0) * ms) + add.dur) * mul.dur),
      pow: (pow0 + add.pow) * mul.pow, B: Math.max(0, B + add.burst), n: n, mul: mul.burst,
      vsElite: mul.vsElite, vsBoss: mul.vsBoss, passive: passive, flags: flags, picks: picks
    });
  }
  // guard: hired front-liners take a fixed share of every monster swing off the hero (static: live and analytic agree)
  var g = 0, nf = 0, capG = BAL.guardCap;
  if (on) {
    for (i = 0; i < PARTY.length; i++) { id = PARTY[i].id; if (pa[id] > 0 && rowOf(state, id) === 0) { g += ROWS[id].guard; nf++; } }
    var sb = sk[0].flags.shieldbrothers;
    if (sb) { g += sb * nf; capG += SB_CAP; }
  }
  return { sk: sk, guard: Math.min(capG, g), cap: capG };
}
// the guard one companion adds right now (0 unless hired and in the front row)
function guardShare(state, S, id) {
  if (!S.skOn || !(state.party[id] > 0) || rowOf(state, id) !== 0) return 0;
  var sb = S.sk[0].flags.shieldbrothers;
  return ROWS[id].guard + (sb || 0);
}
// auto-pick: every reached, unpicked tier of companion `id` gets its recommended choice (when auto.talents is on);
// `from` = the level before (tiers reached above it announce themselves with talentReady)
function talentCheck(state, id, from) {
  var lv = state.party[id] || 0, tl = state.tal[id], any = false;
  for (var t = 0; t < TIER_LV.length; t++) {
    if (lv < TIER_LV[t]) break;
    var fresh = from < TIER_LV[t];
    if (tl[t] === 0 && state.auto.talents) {
      tl[t] = 11; any = true;
      if (fresh) emit(state, { t: 'talentReady', id: id, tier: t, pending: false });
      emit(state, { t: 'talent', id: id, tier: t, pick: 1, auto: true, cost: 0 });
    } else if (fresh) emit(state, { t: 'talentReady', id: id, tier: t, pending: tl[t] === 0 });
  }
  if (any) dirty(state);
}
function respecCost(state, def) { var fx = campFx(state); return fx.respec === 1 ? cap(BAL.respec * partyCost(def, state.party[def.id], fx.party)) : cap(Math.ceil(BAL.respec * partyCost(def, state.party[def.id], fx.party) * fx.respec)); }
// what changing tier t of companion `def` costs now (0 = free: not reached this run, unchosen, or auto-chosen)
function talentCost(state, def, t) {
  var cur = talOf(state, def.id)[t];
  return (state.party[def.id] || 0) < TIER_LV[t] || cur === 0 || cur > 10 ? 0 : respecCost(state, def);
}
// clears every skill timer (Ascend; the end of a fast-forward keeps saveT): talents, formation, auto.talents are kept
function skillsReset(state, keepSaveT) {
  var i;
  state.cd = PARTY.map(function () { return 0; });
  state.aura = {}; for (i = 0; i < AURA_KEYS.length; i++) state.aura[AURA_KEYS[i]] = 0;
  state.ext = {}; for (i = 0; i < EXT_KEYS.length; i++) state.ext[EXT_KEYS[i]] = 0;
  state.ward = 0; state.wardBlk = 0; state.bash = 0; state.carry = 0;
  if (!keepSaveT || !state.saveT) state.saveT = { last: 0, rise: 0 };
  if (state.mon) state.mon.st = 0;
}

// ============================ SECTION: SKILLS (live-play hooks; stage A2) ==
// Casting, auras, wards, stuns, Strike windows, Last Stand and Resurrection. Nothing here calls rnd(), and every hook
// is an exact no-op while BAL.skills = 0 (S.skOn false) and while no timer runs (the RNG stream is untouched).
// Live rules (what stage B averages):
//  - a skill casts when its cd is 0, the hero lives and a foe is alive (spawned, hp > 0), in PARTY order, after the
//    party's blows; a cast that kills ends the casting for that step (the rest wait for the next foe). Its cd is set
//    to the resolved S.sk[i].cd. cd, auras and timers count down while the hero lives (spawn gaps included), frozen
//    while he is dead. Held forms (Assassinate, Prayer of Mending) wait at cd 0 for their condition.
//  - auras are party-side timers (they run on across kills and depth changes). A passive form (Drillmaster, Pact,
//    Sanctuary, Aura of Protection) counts as its aura always running for every hook (Drilled Ranks / Curse
//    suspended) at pow x passive for the numbers; Pact never suppresses a modifier.
//  - a burst = Bs x S.pd[i] x mul x srcMul (Backstab: no Legendary cut) x owner extras (Archmage x4/3 vs bosses,
//    Holy Avenger, Berserk's Rage at any health, Juggernaut) x vsBoss | vsElite x auraMul(party) x (1 / S.slow while
//    Kindling / Chill lifts the region's slow). Hits land through damage(): armour per hit (n hits folded into one
//    event), shields first. Overkill is wasted, except Scatter / Chain Lightning (state.carry, dealt to the next foe
//    on spawn); Poisoned Blade ticks and Doom with no foe alive also go to carry.
//  - every damage source (hero, Strike, party, bursts) x auraMul: (1 + cry) (1 + mark) (1 + hex, x Soulfire vs bosses
//    and elites) (1 + Death Mark); party blows under the cry also lose Drilled Ranks (/ S.drill).
//  - monster swings: x (1 - (hex pow + Weakness extra)) x Taunt x Thick Skin x Shield Wall x Aura of Protection,
//    Furnace lifted by Chill; then a breath / spell staggers every hired front-liner (pT - 1, floor -1, blocked or
//    not), Aegis blocks it whole (wardBlk; Oathbound: every one in a boss fight, always), Divine Shield, then the ward
//    soaks the rest.
// ext keys besides the Strike extensions (cry, rage, hex), all 0..60: fl / flT Flurry stabs left / next stab in,
// tw / twP Twin Spell repeat in / pending, rn Rain of Arrows seconds left, pz Poisoned Blade left, ig Ignite left,
// si Siphon ticks left, trap 1 = the foe skips its next swing, rb 1 = Retribution pending, rp 1 = Rampage spent on
// this foe, cs = the party index carry is credited to
// the support numbers computeStats() uses (static talent effects: Patron's Gift hex, Fence pickpocket, Lore,
// Paladin Devotion aura, Cleric Devotion mendCap, Iron Discipline / Hold the Line vanguard, Titan's Grip pd[5])
var ONES8 = [1, 1, 1, 1, 1, 1, 1, 1];
var PASSIVE_BASE = { hex: 0.1, pickpocket: 0.005, lore: 0.01, aura: 0.02, mendCap: 0.03, vanguard: 0.85, pd: ONES8 };
function talentPassives(state, pa, sk) {
  if (!(BAL.skills > 0)) return PASSIVE_BASE;
  var f0 = sk[0].flags, f5 = sk[5].flags, v = PASSIVE_BASE.vanguard;
  if (f0.holdTheLine) v = Math.min(v, 1 - f0.holdTheLine);
  if (f0.ironDiscipline) v = Math.min(v, 1 - f0.ironDiscipline);
  var o = { hex: sk[7].flags.patron || PASSIVE_BASE.hex, pickpocket: sk[1].flags.fence || PASSIVE_BASE.pickpocket,
    lore: sk[3].flags.lore || PASSIVE_BASE.lore, aura: sk[6].flags.devotion || PASSIVE_BASE.aura,
    mendCap: sk[2].flags.devotion || PASSIVE_BASE.mendCap, vanguard: v, pd: ONES8 };
  if (f5.titansGrip) { o.pd = ONES8.slice(); o.pd[5] = f5.titansGrip; }
  return o;
}
var HELD = -1;     // castSkill(): a held form waits (Assassinate, Prayer of Mending)
var lastOver = 0;  // overkill of the last killing damage() call
// strength of the cry / hex right now (0 = off): a cast aura at full pow, a passive form at pow x passive
function cryPow(state, S) { var k = S.sk[0]; return !k.on ? 0 : state.aura.cry > 0 ? k.pow : k.passive > 0 ? k.pow * k.passive : 0; }
function hexPow(state, S) { var k = S.sk[7]; return !k.on ? 0 : state.aura.hex > 0 ? k.pow : k.passive > 0 ? k.pow * k.passive : 0; }
// the Curse is suspended by the Hex (cast or Pact) and by Hallowed Ground with Purify
function curseOff(state, S) { return S.hz.id === 'curse' && (hexPow(state, S) > 0 || (state.aura.hallow > 0 && S.sk[2].on && !!S.sk[2].flags.purify)); }
// Kindling lifts Bitter Cold's slow, Chill lifts Scorching's (hero and party)
function slowLifted(state, S) { var a = state.aura, id = S.hz.id; return S.slow < 1 && S.slow > 0 && ((id === 'cold' && a.warm > 0) || (id === 'scorching' && a.chill > 0)); }
function unstoppable(state, S) { var k = S.sk[5]; return k.on && !!k.flags.unstoppable && state.aura.rage > 0; }
// the hero's attack-speed multiplier (the region's slow lifted; Unstoppable during Berserk)
function heroSpd(state, S) {
  if (!S.skOn || !(S.slow < 1 && S.slow > 0)) return 1;
  return slowLifted(state, S) || unstoppable(state, S) ? 1 / S.slow : 1;
}
// every live sub-step while the hero lives (also in spawn gaps and on kill steps), before the fight: tick cd, aura,
// ext, saveT and mon.st down; the once-a-second ticks (Poisoned Blade, Ignite, Consecrate, Rain of Arrows), Siphon
// (thirds of the Hex), Doom (the Hex's end), the Aegis fading. Returns true when one of them killed the foe.
function secTicks(prev, now) { return prev > 0 ? Math.ceil(prev - 1e-9) - Math.ceil(now - 1e-9) : 0; }
// a timer h seconds later (float dust below 1e-9 counts as run out)
function down(x, h) { x -= h; return x > 1e-9 ? x : 0; }
function skillsTick(state, S, h) {
  if (!S.skOn) return false;
  var cd = state.cd, a = state.aura, x = state.ext, st = state.saveT, i, k, t, p, kill = false;
  for (i = 0; i < cd.length; i++) if (cd[i] > 0) cd[i] = down(cd[i], h);
  if (st.last > 0) st.last = down(st.last, h);
  if (st.rise > 0) st.rise = down(st.rise, h);
  if (state.mon.st > 0) state.mon.st = down(state.mon.st, h);
  if (state.ward > S.maxHp) state.ward = S.maxHp;
  if (x.flT > 0) x.flT = down(x.flT, h);
  if (x.tw > 0) { x.tw = down(x.tw, h); if (x.tw <= 0) x.twP = 1; }
  if (x.pz > 0) { p = x.pz; x.pz = down(p, h); k = S.sk[1]; for (t = secTicks(p, x.pz); t > 0; t--) kill = tickDmg(state, S, 1, (k.flags.poison || 0) / 3, 'backstab', 1, true) || kill; }
  if (x.ig > 0) { p = x.ig; x.ig = down(p, h); k = S.sk[4]; for (t = secTicks(p, x.ig); t > 0; t--) kill = tickDmg(state, S, 4, (k.flags.ignite || 0) / 3, 'fireball', 0, false) || kill; }
  if (x.rn > 0) { p = x.rn; x.rn = down(p, h); k = S.sk[3]; for (t = secTicks(p, x.rn); t > 0; t--) kill = tickDmg(state, S, 3, 2 * k.B / Math.max(1, k.n), 'volley', k.flags.scatter ? 2 : 0, false, 2) || kill; }
  if (a.ground > 0) { p = a.ground; a.ground = down(p, h); k = S.sk[2]; for (t = secTicks(p, a.ground); t > 0; t--) kill = tickDmg(state, S, 2, k.flags.consecrate || 0, 'hallow', 0, false) || kill; }
  var hexWas = a.hex, aegisWas = a.aegis;
  for (i = 0; i < AURA_KEYS.length; i++) { var q = AURA_KEYS[i]; if (q !== 'ground' && a[q] > 0) a[q] = down(a[q], h); }
  if (aegisWas > 0 && a.aegis <= 0) { // the Aegis fades: what is left of the ward goes (Retribution if it never broke)
    if (state.ward > 0 && S.sk[6].on && S.sk[6].flags.retribution) x.rb = 1;
    state.ward = 0; state.wardBlk = 0; state.bash = 0;
  }
  if (x.si > 0) { // Siphon: three ticks over the Hex, at 2/3, 1/3 and its end
    k = S.sk[7];
    while (x.si > 0 && a.hex <= k.dur * (x.si - 1) / 3) {

      x.si--;
      if (!k.on || !k.flags.siphon) continue;
      emitCast(state, 7, 'drain', 'mon', 0, { heal: healHero(state, S, 0.02), note: 'siphon' });
      kill = tickDmg(state, S, 7, k.flags.siphon / 3, 'hex', 0, false) || kill;
    }
  }
  if (hexWas > 0 && a.hex <= 0) { k = S.sk[7]; if (k.on && k.flags.doom) { emitCast(state, 7, 'curse', 'mon', 0, { note: 'doom' }); kill = tickDmg(state, S, 7, k.flags.doom, 'hex', 1, false) || kill; } }
  return kill;
}
// one ticking / delayed piece of skill damage worth Bs seconds of companion i's DPS. c = 0: lost with no foe alive;
// 1: goes to carry with no foe alive; 2: also its overkill goes to carry. pierce = ignores armour; n = hits folded in
function tickDmg(state, S, i, Bs, skill, c, pierce, n) {
  if (!(Bs > 0) || !S.sk[i].on) return false;
  var d = burstDmg(state, S, i, monDef(state, state.depth), Bs, false);
  if (!alive(state)) { if (c > 0) { state.carry = cap(state.carry + d); state.ext.cs = i; } return false; }
  var kill = skHit(state, i, d, skill, { pierce: !!pierce, n: n || 1 });
  if (kill && c === 2) carryOver(state, i);
  return kill;
}
// a burst worth Bs seconds of companion i's DPS against the current foe (see the rules above); legend = Backstab
// (no Legendary cut)
function burstDmg(state, S, i, e, Bs, legend) {
  var k = S.sk[i], m = state.mon, hf = m.max > 0 ? m.hp / m.max : 1, id = PARTY[i].id;
  var x = srcMul(id, e, m.boss, hf);
  if (legend && e.f.legendary && hf > 0.5) x /= 0.8;
  var d = Bs * S.pd[i] * k.mul * x * ownerMul(state, S, i, e) * auraMulS(state, S, id) * (m.boss ? k.vsBoss : m.el.length ? k.vsElite : 1);
  if (slowLifted(state, S)) d /= S.slow;
  return cap(d);
}
function skHit(state, i, d, skill, o) { o = o || {}; o.skill = skill; return damage(state, d, PARTY[i].id, !!o.crit, o); }
function carryOver(state, i) { if (lastOver > 0) { state.carry = cap(state.carry + lastOver); state.ext.cs = i; } }
function healHero(state, S, share) { var h = state.hero, b = h.hp; h.hp = Math.min(S.maxHp, h.hp + share * S.maxHp); return Math.max(0, h.hp - b); }
function addWard(state, S, share) { var b = state.ward; state.ward = Math.min(S.maxHp, state.ward + share * S.maxHp); return state.ward - b; }
function cutOthers(state, i, s) { for (var j = 0; j < state.cd.length; j++) if (j !== i && state.cd[j] > 0) state.cd[j] = Math.max(0, state.cd[j] - s); }
// {t:'cast'} (zero / missing optional numbers are left out)
function emitCast(state, i, fx, target, dur, x) {
  var ev = { t: 'cast', src: PARTY[i].id, skill: SKILLS[i].id, fx: fx, target: target, dur: dur || 0, note: null };
  if (x) for (var k in x) if (k === 'note' ? x[k] : x[k] > 0) ev[k] = x[k];
  emit(state, ev);
}
function foeHeals(state, S, e) { return !!(e.f.regen || e.f.drain || S.hz.heal > 0 || hasMod(state, 'regenerating') || hasMod(state, 'vampiric')); }
// companion i casts its skill now. how: null = from its cooldown, 'free' (Challenge, Oathbound, Last Stand: the
// cooldown is untouched), 'rampage'. -> HELD (waits), 0, or 1 (a burst killed the foe)
function castSkill(state, S, i, e, how) {
  var k = S.sk[i], f = k.flags, m = state.mon, a = state.aura, x = state.ext, fx = SKILLS[i].fx, d = 0, w = 0, kill = false;
  var tough = m.boss || m.el.length > 0, free = how === 'free';
  switch (i) {
    case 0: // Battle Cry
      if (!free) state.cd[0] = k.cd;
      a.cry = k.dur; x.cry = 0;
      emitCast(state, 0, fx, 'party', k.dur, { heal: f.secondWind ? healHero(state, S, f.secondWind) : 0, note: free ? 'free' : null });
      if (f.commander) cutOthers(state, 0, f.commander);
      return 0;
    case 1: { // Backstab (Flurry: the first of n stabs; Assassinate: held)
      if (f.assassinate && !(m.hp < m.max * f.assassinate)) return HELD;
      state.cd[1] = k.cd;
      var n = f.flurry ? Math.max(1, k.n) : 1;
      d = burstDmg(state, S, 1, e, k.B / n, true);
      emitCast(state, 1, fx, 'mon', 0, { dmg: d });
      if (f.cutpurse) gainGold(state, cap(Math.ceil(goldBase(state.depth) * (m.boss ? BAL.bossGold : 1)) * S.gold * f.cutpurse));
      kill = skHit(state, 1, d, 'backstab', { crit: true, pierce: true });
      a.open = 1.5;
      if (f.deathMark) a.dmark = 3;
      if (f.hamstring) a.ham = 3;
      if (f.poison) x.pz = 3;
      if (n > 1) { x.fl = n - 1; x.flT = f.flurry; }
      if (kill && f.shadowstep) state.cd[1] = k.cd * (1 - f.shadowstep);
      return kill ? 1 : 0;
    }
    case 2: // Hallowed Ground (Prayer of Mending: held)
      if (f.prayer && !(state.hero.hp < S.maxHp * f.prayer || S.hz.drain > 0 || foeHeals(state, S, e))) return HELD;
      state.cd[2] = k.cd;
      a.hallow = k.dur;
      if (f.consecrate) a.ground = k.dur;
      w = f.warding ? addWard(state, S, f.warding) : 0;
      emitCast(state, 2, fx, 'hero', k.dur, { heal: healHero(state, S, k.pow), ward: w });
      if (f.smite && e.undead) {
        d = burstDmg(state, S, 2, e, f.smite, false);
        emitCast(state, 2, 'smite', 'mon', 0, { dmg: d, note: 'smite' });
        kill = skHit(state, 2, d, 'hallow');
      }
      return kill ? 1 : 0;
    case 3: // Volley (Rain of Arrows: a barrage over f.rain seconds, see skillsTick)
      state.cd[3] = k.cd;
      if (f.rain) { x.rn = f.rain; a.mark = k.dur; emitCast(state, 3, fx, 'mon', f.rain, { dmg: burstDmg(state, S, 3, e, k.B, false) }); if (f.trapper) x.trap = 1; return 0; }
      d = burstDmg(state, S, 3, e, k.B, false);
      emitCast(state, 3, fx, 'mon', k.dur, { dmg: d });
      kill = skHit(state, 3, d, 'volley', { n: k.n, pierce: !!f.sniper, noShield: !!f.sniper });
      if (kill && f.scatter) carryOver(state, 3);
      a.mark = k.dur;
      if (f.trapper) x.trap = 1;
      return kill ? 1 : 0;
    case 4: { // Fireball (Meteor, Chain Lightning, Frost Nova)
      state.cd[4] = k.cd;
      var note = null;
      if (m.sh > 0) { m.sh = 0; note = 'shatter'; emit(state, { t: 'shieldBreak' }); }
      d = burstDmg(state, S, 4, e, k.B, false);
      w = f.manaShield ? addWard(state, S, f.manaShield) : 0;
      emitCast(state, 4, f.chain ? 'lightning' : f.frostSlow ? 'frost' : fx, 'mon', f.noKindling ? 0 : (f.chill || k.dur), { dmg: d, ward: w, note: note });
      kill = skHit(state, 4, d, 'fireball', { n: k.n });
      if (kill && f.chain) carryOver(state, 4);
      if (!f.noKindling) { if (f.chill) a.chill = f.chill; else a.warm = k.dur; }
      if (f.frostSlow) a.frostSlow = 6;
      if (f.ignite) x.ig = 3;
      if (f.stun && !kill) m.st = Math.min(5, Math.max(m.st, f.stun));
      if (f.twin) { x.tw = 1; x.twP = 0; }
      if (f.timeWarp) cutOthers(state, 4, f.timeWarp);
      a.fan = 1;
      return kill ? 1 : 0;
    }
    case 5: { // Berserk (Earthshaker: opens with a slam; Rampage: 3 s each time a foe drops below half health)
      if (how !== 'rampage') state.cd[5] = k.cd;
      var rd = (how === 'rampage' ? f.rampage : k.dur) * (f.warpath && tough ? f.warpath : 1);
      a.rage = Math.max(a.rage, rd); x.rage = 0;
      d = k.B > 0 ? burstDmg(state, S, 5, e, k.B, false) : 0;
      emitCast(state, 5, fx, 'self', rd, { dmg: d, note: m.el.indexOf('enraged') >= 0 ? 'cowed' : null });
      if (d > 0) { kill = skHit(state, 5, d, 'rage', { n: k.n }); if (!kill && f.stun) m.st = Math.min(5, Math.max(m.st, f.stun)); }
      return kill ? 1 : 0;
    }
    case 6: { // Aegis
      if (!free) state.cd[6] = k.cd;
      state.ward = Math.min(S.maxHp, Math.max(state.ward, k.pow * S.maxHp));
      a.aegis = k.dur; state.wardBlk = 1; state.bash = 1;
      var hh = (f.layOnHands ? healHero(state, S, f.layOnHands) : 0) + (f.beacon ? healHero(state, S, f.beacon) : 0);
      emitCast(state, 6, fx, 'hero', k.dur, { ward: state.ward, heal: hh, note: free ? 'free' : null });
      if (f.smite) {
        d = burstDmg(state, S, 6, e, f.smite, false);
        emitCast(state, 6, 'smite', 'mon', 0, { dmg: d, note: 'smite' });
        kill = skHit(state, 6, d, 'aegis');
      }
      return kill ? 1 : 0;
    }
    case 7: // Hex of Ruin
      if (!free) state.cd[7] = k.cd;
      a.hex = k.dur; x.hex = 0;
      if (f.siphon) x.si = 3;
      emitCast(state, 7, fx, 'mon', k.dur, { note: !f.noSuppress && m.el.length ? 'suppress:' + m.el.slice(0, f.unmake || 1).join(',') : null });
      return 0;
  }
  return 0;
}
// after the party attacks, with a live foe: follow-ups (Flurry stabs, Twin Spell, Retribution), Rampage, then every
// ready skill in PARTY order
function skillsStep(state, S, h) {
  if (!S.skOn) return;
  var e = monDef(state, state.depth), x = state.ext, i, k, d;
  if (x.fl > 0 && x.flT <= 0) {
    k = S.sk[1]; x.fl--; x.flT = x.fl > 0 ? (k.flags.flurry || 0.3) : 0;
    if (k.on && skHit(state, 1, burstDmg(state, S, 1, e, k.B / Math.max(1, k.n), true), 'backstab', { crit: true, pierce: true })) return;
  }
  if (x.twP > 0) {
    x.twP = 0; k = S.sk[4];
    if (k.on && k.flags.twin) {
      d = cap(burstDmg(state, S, 4, e, k.B, false) * k.flags.twin);
      emitCast(state, 4, k.flags.chain ? 'lightning' : k.flags.frostSlow ? 'frost' : SKILLS[4].fx, 'mon', 0, { dmg: d, note: 'twin' });
      if (skHit(state, 4, d, 'fireball', { n: k.n })) { if (k.flags.chain) carryOver(state, 4); return; }
    }
  }
  if (x.rb > 0) {
    x.rb = 0; k = S.sk[6];
    if (k.on && k.flags.retribution) {
      d = burstDmg(state, S, 6, e, k.flags.retribution, false);
      emitCast(state, 6, 'smite', 'mon', 0, { dmg: d, note: 'retribution' });
      if (skHit(state, 6, d, 'aegis')) return;
    }
  }
  var m = state.mon;
  for (i = 0; i < S.sk.length; i++) {
    k = S.sk[i];
    if (!k.on || k.passive > 0) continue;
    if (i === 5 && k.flags.rampage) {
      if (!(x.rp > 0) && m.hp < m.max * 0.5) { x.rp = 1; if (castSkill(state, S, 5, e, 'rampage') > 0) return; }
      continue;
    }
    if (state.cd[i] > 0) continue;
    if (castSkill(state, S, i, e, null) > 0 || !alive(state)) return;
  }
}
// damage multiplier from party-side auras for one blow by src ('hero' | 'strike' | party id)
function auraMulS(state, S, src) {
  if (!S.skOn) return 1;
  var a = state.aura, M = 1, c = cryPow(state, S), x;
  if (c > 0) { M *= 1 + c; if (src !== 'hero' && src !== 'strike' && S.drill < 1 && S.drill > 0) M /= S.drill; }
  if (a.mark > 0 && S.sk[3].on) M *= 1 + S.sk[3].pow;
  if ((x = hexPow(state, S)) > 0) { var sf = S.sk[7].flags.soulfire, m = state.mon; M *= 1 + x * (sf && (m.boss || m.el.length) ? sf : 1); }
  if (a.dmark > 0 && S.sk[1].on) M *= 1 + (S.sk[1].flags.deathMark || 0);
  return M;
}
function auraMul(state, src) { return auraMulS(state, stats(state), src); }
// attack-speed multiplier of companion i (Berserk, Thousand Cuts, the region's slow lifted)
function partySpd(state, S, i) {
  if (!S.skOn) return 1;
  var x = 1, k = S.sk[i];
  if (i === 5) { if (k.on && state.aura.rage > 0) x *= k.pow; }
  else if (i === 1 && k.on && k.flags.thousandCuts) x *= 1 + k.flags.thousandCuts;
  if (slowLifted(state, S)) x /= S.slow;
  return x;
}
// the owner's own extras on every blow and burst: Archmage (vs bosses), Berserk (Rage at any health), Juggernaut,
// Holy Avenger (undead, the Temple Below)
function ownerMul(state, S, i, e) {
  var k = S.sk[i], f = k.flags, m = state.mon, x = 1;
  if (!k.on) return 1;
  if (i === 4) { if (f.archmage && m.boss) x *= f.archmage / 3; }
  else if (i === 5) {
    var hf = m.max > 0 ? m.hp / m.max : 1, br = state.aura.rage > 0;
    if (br && hf >= 0.5) x *= 2;
    if (f.juggernaut && (br || hf < 0.5)) x *= f.juggernaut / 2;
  } else if (i === 6) { if (f.holyAvenger && (e.undead || regionKey(state.depth) === 'cultist')) x *= f.holyAvenger; }
  return x;
}
// a normal party blow's skill multiplier (owner extras, Deadeye) and its damage() options (Thousand Cuts, Executioner)
function partyHitMul(state, S, i, e) {
  if (!S.skOn) return 1;
  var x = ownerMul(state, S, i, e), k = S.sk[i];
  if (i === 3 && k.on && k.flags.deadeye && state.aura.mark > 0) x *= 1 + k.flags.deadeye;
  return x;
}
function partyHitOpt(state, S, i) {
  if (!S.skOn) return null;
  var k = S.sk[i], m = state.mon;
  if (!k.on) return null;
  if (i === 1 && k.flags.thousandCuts) return { pierce: true };
  if (i === 5 && k.flags.executioner && !m.boss && m.hp < m.max * k.flags.executioner) return { exec: true };
  return null;
}
// multiplier on every monster heal (regen, Life Drain, Regenerating, Vampiric, Undying): 0 under Hallowed Ground and
// with Sanctuary
function monHealMul(state) {
  var a = state.aura, k;
  if (!(a.hallow > 0)) { k = stats(state).sk[2]; return k.on && k.flags.sanctuary ? 0 : 1; }
  return stats(state).sk[2].on ? 0 : 1;
}
// the monster's swing-timer speed (Mark -20%, Hamstring, Frost Nova slow it; 0 while stunned, mon.st > 0)
function monSpdMul(state) {
  var m = state.mon, a = state.aura;
  if (m.st > 0) return 0;
  if (!(a.mark > 0 || a.ham > 0 || a.frostSlow > 0)) return 1;
  var S = stats(state), x = 1;
  if (a.mark > 0 && S.sk[3].on) x *= 0.8;
  if (a.ham > 0 && S.sk[1].on) x *= 1 - (S.sk[1].flags.hamstring || 0);
  if (a.frostSlow > 0 && S.sk[4].on) x *= 1 - (S.sk[4].flags.frostSlow || 0);
  return x;
}
// Trapper: the swing that comes due is skipped (true = skipped)
function skillsSkipSwing(state) { if (state.ext && state.ext.trap > 0) { state.ext.trap = 0; return true; } return false; }
// before a monster swing lands: sw = {raw, kind, hits, guard:null, absorbed:0}; may lower sw.raw (ward, block,
// weakness, taunt) and set sw.guard = {id, dmg} / sw.absorbed; stagger the front row on breath / spell
function skillsOnSwing(state, S, sw) {
  if (!S.skOn) return;
  var a = state.aura, m = state.mon, raw = sw.raw, g0 = raw, x = 1, i, k, id, special = sw.kind === 'breath' || sw.kind === 'spell';
  if (a.chill > 0 && S.furnace > 1 && S.sk[4].on) x /= S.furnace;
  k = S.sk[7];
  if (hexPow(state, S) > 0) x *= 1 - Math.min(0.9, (k.pow + (k.flags.weakness ? k.flags.weakness - SKILLS[7].pow : 0)) * (a.hex > 0 ? 1 : k.passive));
  k = S.sk[5];
  if (k.on && a.rage > 0 && k.row === 0) {
    if (k.flags.taunt) x *= 1 - k.flags.taunt;
    if (k.flags.thickSkin && S.guard < 1) x *= Math.max(0, 1 - S.guard - k.flags.thickSkin) / (1 - S.guard);
  }
  k = S.sk[0]; if (k.on && k.flags.shieldWall && a.cry > 0) x *= 1 - k.flags.shieldWall;
  k = S.sk[6]; if (k.on && k.flags.auraProt) x *= 1 - k.flags.auraProt;
  raw = cap(raw * x);
  if (S.guard > 0 && S.guard < 1) { // the front-liner shown taking its part of the blow: the biggest guard
    var best = null, bg = 0;
    for (i = 0; i < PARTY.length; i++) { id = PARTY[i].id; if (state.party[id] > 0 && rowOf(state, id) === 0 && ROWS[id].guard > bg) { bg = ROWS[id].guard; best = id; } }
    if (best) sw.guard = { id: best, dmg: cap(g0 / (1 - S.guard) * S.guard) };
  }
  if (special) { // the line is caught: every hired front-liner loses its next blow
    var ids = [];
    for (i = 0; i < PARTY.length; i++) { id = PARTY[i].id; if (state.party[id] > 0 && rowOf(state, id) === 0) { state.pT[i] = Math.max(-1, state.pT[i] - 1); ids.push(id); } }
    if (ids.length) emit(state, { t: 'stagger', ids: ids });
  }
  k = S.sk[6];
  if (k.on && raw > 0) {
    var oath = !!k.flags.oathbound && m.boss;
    if (special && ((state.wardBlk && a.aegis > 0) || oath)) {
      emit(state, { t: 'block', src: 'paladin', dmg: raw });
      sw.absorbed += raw; raw = 0;
      if (!oath) state.wardBlk = 0;
    } else if (k.flags.divineShield && a.aegis > 0 && a.aegis > k.dur - k.flags.divineShield) { sw.absorbed += raw; raw = 0; }
  }
  if (state.ward > 0 && raw > 0) {
    var wv = Math.min(state.ward, raw);
    state.ward -= wv; raw -= wv; sw.absorbed += wv;
    if (state.ward <= 0) { state.ward = 0; if (a.aegis > 0 && k.on && k.flags.retribution) state.ext.rb = 1; }
  }
  sw.raw = raw;
}
// the hero's net regeneration (share of max hp per second): Hallowed Ground lifts Miasma and Poison's halving (with
// Purify also Bitter Cold's cut); Sanctuary mends a little more
function skillsRegen(state, S, poison) {
  if (!S.skOn) return S.regen * (poison ? 0.5 : 1) - S.hz.drain;
  var k = S.sk[2], hal = k.on && state.aura.hallow > 0, r = hal && k.flags.purify ? S.regen0 : S.regen;
  if (k.on && k.flags.sanctuary) r += k.flags.sanctuary;
  return r * (poison && !hal ? 0.5 : 1) - (hal ? 0 : S.hz.drain);
}
// at the end of spawn(): Challenge, Oathbound, then the carried damage lands
function skillsOnSpawn(state) {
  var S = stats(state);
  if (!S.skOn) return;
  var m = state.mon, x = state.ext, e = monDef(state, state.depth), k;
  x.rp = 0;
  k = S.sk[0]; if (k.on && k.flags.challenge && (m.boss || m.el.length)) castSkill(state, S, 0, e, 'free');
  k = S.sk[6]; if (k.on && k.flags.oathbound && !(k.passive > 0) && m.boss) castSkill(state, S, 6, e, 'free');
  if (state.carry > 0 && alive(state)) {
    var c = state.carry, i = x.cs >= 0 && x.cs < PARTY.length ? Math.floor(x.cs) : 0;
    state.carry = 0;
    if (damage(state, cap(c), PARTY[i].id, false, { skill: SKILLS[i].id }) && lastOver > 0) { state.carry = cap(lastOver); x.cs = i; }
  }
}
// on a kill before the rewards are paid: r = {gold, xp, boss, elite, copy}; Curse lifted, Warlord, Soul Harvest
function skillsOnKill(state, S, r) {
  if (!S.skOn) return;
  if (curseOff(state, S) && S.gold > 0) r.gold = cap(r.gold * S.gold0 / S.gold);
  var c = cryPow(state, S), f7 = S.sk[7].flags;
  if (c > 0 && S.sk[0].flags.warlord) r.gold = cap(r.gold * (1 + c));
  if (f7.soulHarvest && hexPow(state, S) > 0) r.xp = cap(r.xp * (1 + f7.soulHarvest));
}
// the hero's hp reached 0: true when a skill saves him. Last Stand: 1 hp and a free cry (once per its seconds);
// Resurrection: down for 1 s where he fell, then he rises at full health (counts as a death; no depth lost)
function skillsOnDeath(state) {
  var S = stats(state), h = state.hero, k;
  if (!S.skOn) return false;
  k = S.sk[0];
  if (k.on && k.flags.lastStand && !(state.saveT.last > 0)) {
    state.saveT.last = k.flags.lastStand; h.hp = 1;
    emit(state, { t: 'lastStand' });
    castSkill(state, S, 0, monDef(state, state.depth), 'free');
    return true;
  }
  k = S.sk[2];
  if (k.on && k.flags.resurrection && !(state.saveT.rise > 0)) {
    state.saveT.rise = k.flags.resurrection; state.stats.deaths++;
    h.hp = 0; h.dead = 1; h.stun = 0;
    emit(state, { t: 'rise', in: 1 });
    return true;
  }
  return false;
}
// the elite modifiers the Hex suppresses right now (hasMod() ignores them): the first (Unmake: two) of the foe's
var NO_MODS = [];
function suppressedMods(state) {
  var m = state.mon;
  if (!m || !m.el || !m.el.length || !(state.aura && state.aura.hex > 0)) return NO_MODS;
  var k = stats(state).sk[7];
  return k.on && !k.flags.noSuppress ? m.el.slice(0, k.flags.unmake || 1) : NO_MODS;
}
// what the next Strike gains from running skills (view.hero().strikeBonus)
function strikeBonusS(state, S) {
  var o = { mult: 1, crit: false, why: [] }, a = state.aura, k;
  if (!S.skOn) return o;
  if (a.cry > 0 && S.sk[0].on) { o.mult *= 1.5; o.why.push('Battle Cry: +50%'); }
  k = S.sk[3]; if (a.mark > 0 && k.on) { var cs = k.flags.packHunter || 0.25; o.mult *= 1 + cs; o.why.push('Called Shot: +' + pct(cs)); }
  if (state.bash && a.aegis > 0 && S.sk[6].on) { o.mult *= 2; o.why.push('Shield Bash: +100%'); }
  if (a.open > 0 && S.sk[1].on) { o.crit = true; o.why.push('Opening: a sure critical hit'); }
  if (a.fan > 0 && S.sk[4].on) o.why.push('Fan the Flames: +25% of the fireball');
  return o;
}
function strikeBonus(state) { return strikeBonusS(state, stats(state)); }
// after a Strike: Momentum, the cry / Berserk / Hex extensions, Hallowed Ground's heal, Shield Bash's push, Fan the
// Flames (its damage lands as a fireball hit)
function skillsOnStrike(state, S) {
  if (!S.skOn) return;
  var a = state.aura, x = state.ext, i, k, add;
  for (i = 0; i < state.cd.length; i++) if (state.cd[i] > 0 && S.sk[i].on) state.cd[i] = Math.max(0, state.cd[i] - BAL.momentum);
  if (a.cry > 0 && x.cry < 3) { add = Math.min(0.25, 3 - x.cry); a.cry = Math.min(60, a.cry + add); x.cry += add; }
  if (a.rage > 0 && x.rage < 3) { add = Math.min(0.2, 3 - x.rage); a.rage = Math.min(60, a.rage + add); x.rage += add; }
  if (a.hex > 0 && x.hex < 2) { add = Math.min(0.2, 2 - x.hex); a.hex = Math.min(60, a.hex + add); x.hex += add; }
  if (a.hallow > 0 && S.sk[2].on) healHero(state, S, 0.01);
  if (state.bash && a.aegis > 0) { state.bash = 0; if (alive(state)) state.mon.atkT = Math.max(0, state.mon.atkT - 0.5); }
  if (a.fan > 0) {
    a.fan = 0; k = S.sk[4];
    if (k.on && alive(state)) {
      var d = cap(burstDmg(state, S, 4, monDef(state, state.depth), k.B, false) * 0.25);
      emitCast(state, 4, SKILLS[4].fx, 'mon', 0, { dmg: d, note: 'fan' });
      skHit(state, 4, d, 'fireball');
    }
  }
}

// ============================ SECTION: SKILLS (analytic model; stage B) ====
// The averaged model of the companions' skills, read by estimate() (offline, catch-up, view.rates) and by
// computeStats() (S.effDps, so "best buy" values Fighter / utility levels). See the header (SKILLS: THE AVERAGED
// MODEL) for the formulas and for what live play must match. Neutral (skills off, nobody hired): null record.
var SKILL_AVG_NONE = { M: 1, rates: [], hits: [], heal: 1, swingRate: 1, swingDmg: 1, regen: 0, gold: 1, xp: 1, rec: null };
var NO_FLAGS = {}, NO_BURSTS = [];
var NEUTRAL_MON = { f: abilityFlags([]), undead: false };
// expected damage of a burst B landing at a random moment of a fight against X health (overkill wasted); the same
// form gives the expected time a shield of T0 seconds lasts when a Fireball comes at a random moment of its cooldown
function mexp(B, X) { return !(X > 0) || !(B > 0) ? 0 : (B >= X ? X / 2 : B - B * B / (2 * X)); }
function skU(dur, P) { return P > 0 && P < Infinity && dur > 0 ? Math.min(1, dur / P) : 0; }
// the monster-independent part (cached on S): periods P[i] (cooldown after Commander / Time Warp; Infinity for a
// "no cast" form, Rampage or an unhired companion), uptimes and strengths. null when nothing casts.
function skBase(state, S) {
  if (S._skb !== undefined) return S._skb;
  var kb = null, sk = S.sk, i, any = false;
  if (S.skOn) for (i = 0; i < sk.length; i++) if (sk[i].on) any = true;
  if (any) {
    var P = [], F = [], pa = [];
    for (i = 0; i < sk.length; i++) {
      var s = sk[i];
      F.push(s.on ? s.flags : NO_FLAGS); pa.push(s.on && s.passive > 0 ? s.passive : 0);
      P.push(s.on && !(s.passive > 0) && !(i === 5 && s.flags.rampage) ? s.cd : Infinity);
    }
    // Commander (each cry) and Time Warp (each cast) cut every other skill's remaining cooldown by 2 s
    var c0 = P[0] < Infinity && F[0].commander ? F[0].commander / P[0] : 0, c4 = P[4] < Infinity && F[4].timeWarp ? F[4].timeWarp / P[4] : 0;
    for (i = 0; i < P.length; i++) if (P[i] < Infinity) P[i] = P[i] / (1 + (i !== 0 ? c0 : 0) + (i !== 4 ? c4 : 0));
    kb = { P: P, F: F, pas: pa, sk: sk };
    kb.ucC = skU(sk[0].dur, P[0]);                   // the cast cry (Shield Wall needs it; Drillmaster has none)
    kb.uc = pa[0] ? 1 : kb.ucC; kb.pc = sk[0].on ? sk[0].pow * (pa[0] || 1) : 0;       // Battle Cry
    kb.um = skU(sk[3].dur, P[3]); kb.pm = sk[3].on ? sk[3].pow : 0;                                  // Mark
    kb.uh = pa[7] ? 1 : skU(sk[7].dur, P[7]); kb.ph = sk[7].on ? sk[7].pow * (pa[7] || 1) : 0;       // Hex
    kb.weak = sk[7].on ? Math.min(0.9, (sk[7].pow + (F[7].weakness ? F[7].weakness - SKILLS[7].pow : 0)) * (pa[7] || 1)) : 0;
    kb.sup = sk[7].on && !pa[7] && !F[7].noSuppress ? (F[7].unmake || 1) : 0;                       // (Pact never suppresses)
    kb.uH = skU(sk[2].dur, P[2]);                    // Hallowed Ground cast (Sanctuary: no cast, no aura; it only stops heals)
    kb.uR = skU(sk[5].dur, P[5]); kb.sp = sk[5].on ? sk[5].pow : 2; kb.R = F[5].juggernaut || 2;      // Berserk
    kb.uW = F[4].chill || F[4].noKindling ? 0 : skU(sk[4].dur, P[4]);                                 // Kindling
    kb.uC = F[4].chill ? skU(F[4].chill, P[4]) : 0;                                                   // Chill
    kb.uF = F[4].frostSlow ? skU(6, P[4]) : 0;                                                        // Frost Nova slow
    kb.udm = F[1].deathMark ? skU(3, P[1]) : 0; kb.uham = F[1].hamstring ? skU(3, P[1]) : 0;         // Death Mark, Hamstring
    kb.stun = (F[4].stun && P[4] < Infinity ? F[4].stun / P[4] : 0) + (F[5].stun && P[5] < Infinity ? F[5].stun / P[5] : 0);
    kb.trap = F[3].trapper && P[3] < Infinity ? 1 / P[3] : 0;
  }
  S._skb = kb; return kb;
}
// one burst source: dmg = damage per cast (all multipliers in), n hits (armour applies per hit), rate casts / s,
// cap 1 = overkill wasted (mexp), 0 = carries on / spread over time, 2 = Assassinate (held below 35%);
// pierce = ignores Armoured, noLeg = ignores Legendary, past = goes past a shield, shatter = the Wizard's cast
function skBurst(list, dmg, n, P, cap, pierce, noLeg, past, shatter) {
  if (dmg > 0 && P > 0 && P < Infinity) list.push({ dmg: cap1(dmg), n: Math.max(1, n || 1), rate: 1 / P, cap: cap, pierce: !!pierce, noLeg: !!noLeg, past: !!past, shatter: !!shatter });
}
function cap1(x) { return x !== x ? 0 : Math.min(BAL.big, x); }
// the averaged record for one kind of fight at depth d against monster e: kind 0 plain, 1 elite, 2 boss; hp = its
// health; ttk = a guess of the fight's length (Challenge, Warpath, Rampage, Assassinate). null when nothing casts.
function skRec(state, S, e, d, kind, hp, ttk) {
  var kb = skBase(state, S);
  if (!kb) return null;
  var sk = kb.sk, P = kb.P, F = kb.F, f = e.f, hz = S.hz, boss = kind === 2, i;
  if (!(ttk > 0) || ttk === Infinity) ttk = 10;
  var cyc = ttk + 0.2 + BAL.spawnDelay, r = {};
  // uptimes that depend on the fight: Challenge (a free cry when an elite / boss appears), Warpath, Rampage
  var uc = kb.uc, ucC = kb.ucC, uR = kb.uR, barb, R = kb.R, sp = kb.sp;
  if (kind > 0 && F[0].challenge && !kb.pas[0]) uc = ucC = Math.max(uc, Math.min(1, sk[0].dur / ttk));
  if (kind > 0 && F[5].warpath) uR = skU(sk[5].dur * F[5].warpath, P[5]);
  if (F[5].rampage && sk[5].on) { // Berserk for 3 s each time a foe drops below half health (Rage is on there anyway)
    var v = Math.min(1, 2 * F[5].rampage / ttk);
    uR = 0.5 * v; barb = 0.5 + 0.5 * R * (1 - v + v * sp);
  } else barb = (1 - uR) * (1 + R) / 2 + uR * sp * R; // Rage at half the fight (x1 / xR), Berserk: xsp speed, xR always
  var ph = kb.ph * (kind > 0 && F[7].soulfire ? F[7].soulfire : 1);
  var Mm = (1 + kb.pm * kb.um) * (1 + ph * kb.uh) * (1 + (F[1].deathMark || 0) * kb.udm);
  // Drilled Ranks is suspended during the cry (the party's x(1 - x) lifts), Kindling / Chill lift the slow
  var dr = S.drill, cry = dr < 1 ? ((1 - uc) * dr + uc * (1 + kb.pc)) / dr : 1 + kb.pc * uc;
  var sl = S.slow, lift = hz.id === 'cold' ? kb.uW : (hz.id === 'scorching' ? kb.uC : 0);
  var spdP = sl < 1 && sl > 0 ? 1 - lift + lift / sl : 1;
  var liftH = F[5].unstoppable && sl < 1 ? 1 - (1 - lift) * (1 - uR) : lift;
  var spdH = sl < 1 && sl > 0 ? 1 - liftH + liftH / sl : 1;
  // the Curse's crit and gold cut is suspended under the Hex (and under Hallowed Ground with Purify)
  var critF = 1, goldF = 1;
  if (hz.id === 'curse' && hz.x > 0) {
    var a = (1 - kb.uh) * (1 - (F[2].purify ? kb.uH : 0));
    critF = (1 + S.cc0 * (1 - hz.x * a) * (S.cm - 1)) / (1 + S.cc * (S.cm - 1));
    goldF = (1 - hz.x / 2 * a) / (1 - hz.x / 2);
  }
  var para = f.paralyze && F[5].unstoppable ? (0.9 + 0.1 * uR) / 0.9 : 1;
  r.M = (1 + kb.pc * uc) * Mm;
  r.fH = (1 + kb.pc * uc) * Mm * spdH * critF * para;
  var core = Mm * cry * spdP, holy = F[6].holyAvenger && (e.undead || regionKey(d) === 'cultist') ? F[6].holyAvenger : 1;
  r.core = []; r.fP = [];
  for (i = 0; i < 8; i++) r.core.push(core * (i === 6 ? holy : 1) * (i === 4 && boss && F[4].archmage ? F[4].archmage / 3 : 1));
  for (i = 0; i < 8; i++) r.fP.push(r.core[i]);
  if (F[3].deadeye) r.fP[3] *= 1 + F[3].deadeye * kb.um;          // Deadeye: normal shots vs a marked foe
  if (F[1].thousandCuts) r.fP[1] *= 1 + F[1].thousandCuts;        // Thousand Cuts: +40% attack speed (and pierce)
  r.pierce1 = !!F[1].thousandCuts; r.barb = barb;
  r.front = []; for (i = 0; i < 8; i++) r.front.push(sk[i].hired && sk[i].row === 0); // staggered by breath / spell
  // bursts (seconds of the owner's DPS x its source multiplier x the vs-boss / vs-elite multiplier x the auras)
  var bu = [];
  // ticking damage (its timer runs on across kills and hits whichever foe is up) is lost in the spawn gaps
  var tkL = ttk / cyc;
  function D(i) { var s = sk[i], m = srcMul(s.owner, e, boss, 0.5) * (i === 5 ? R : 1); return S.pd[i] * r.core[i] * m * (kind === 2 ? s.vsBoss : kind === 1 ? s.vsElite : 1); }
  var Pr = P[1];
  if (sk[1].on && sk[1].B > 0 && Pr < Infinity) { // Backstab: ignores Armoured and Legendary
    var bd = sk[1].B * sk[1].mul * D(1);
    if (F[1].shadowstep) Pr *= 1 - F[1].shadowstep * Math.min(1, bd / Math.max(1e-300, hp));
    if (F[1].assassinate) { Pr += cyc / 2; skBurst(bu, bd, sk[1].n, Pr, 2, 1, 1, 0, 0); }
    else skBurst(bu, bd, sk[1].n, Pr, 1, 1, 1, 0, 0);
    if (F[1].poison) skBurst(bu, F[1].poison * D(1), 1, Pr, 0, 1, 1, 0, 0); // poison carries on, ignores armour
  }
  if (sk[3].on && sk[3].B > 0) skBurst(bu, sk[3].B * sk[3].mul * D(3) * (F[3].rain && !F[3].scatter ? tkL : 1), sk[3].n, P[3],
    F[3].scatter || F[3].rain ? 0 : 1, F[3].sniper, 0, F[3].sniper, 0);
  if (sk[4].on && sk[4].B > 0) {
    var fd = sk[4].B * sk[4].mul * D(4);
    skBurst(bu, fd, sk[4].n, P[4], F[4].chain ? 0 : 1, 0, 0, 0, 1);
    if (F[4].twin) skBurst(bu, F[4].twin * fd, sk[4].n, P[4], F[4].chain ? 0 : 1, 0, 0, 0, 0);
    if (F[4].ignite) skBurst(bu, F[4].ignite * sk[4].mul * D(4) * tkL, 1, P[4], 0, 0, 0, 0, 0);
  }
  if (sk[5].on && sk[5].B > 0) skBurst(bu, sk[5].B * sk[5].mul * D(5), sk[5].n, P[5], 1, 0, 0, 0, 0); // Earthshaker
  if (sk[2].on) {
    if (F[2].smite && e.undead) skBurst(bu, F[2].smite * D(2), 1, P[2], 1, 0, 0, 0, 0);         // Smite the Dead
    if (F[2].consecrate && kb.uH > 0) skBurst(bu, F[2].consecrate * D(2) * tkL, 1, 1 / kb.uH, 0, 0, 0, 0, 0); // per second while it burns (not in the gaps)
  }
  if (sk[6].on) {
    if (F[6].smite) skBurst(bu, F[6].smite * D(6), 1, P[6], 1, 0, 0, 0, 0);
    if (F[6].retribution) skBurst(bu, F[6].retribution * D(6), 1, P[6], 1, 0, 0, 0, 0);
  }
  if (sk[7].on) {
    if (F[7].siphon) skBurst(bu, F[7].siphon * D(7) * tkL, 3, P[7], 0, 0, 0, 0, 0);
    if (F[7].doom) skBurst(bu, F[7].doom * D(7), 1, P[7], 0, 0, 0, 0, 0);
  }
  r.bu = bu;
  // the monster's side
  r.heal = F[2].sanctuary ? 0 : 1 - kb.uH;                              // Hallowed Ground: no monster heals (Sanctuary: never)
  r.sr = (1 - 0.2 * kb.um) * (1 - (F[1].hamstring || 0) * kb.uham) * (1 - (F[4].frostSlow || 0) * kb.uF) * Math.max(0, 1 - kb.stun);
  r.trap = kb.trap;
  var front5 = sk[5].row === 0;                                          // Taunt and Thick Skin: Berserk in the front row
  r.sd = (1 - kb.weak * kb.uh) * (1 - (front5 ? F[5].taunt || 0 : 0) * uR) * (1 - (F[0].shieldWall || 0) * ucC) * (1 - (F[6].auraProt || 0)) *
    (F[5].thickSkin && sk[5].row === 0 && S.guard < 1 ? 1 - F[5].thickSkin * uR / (1 - S.guard) : 1) *
    (F[6].divineShield && P[6] < Infinity ? 1 - Math.min(1, F[6].divineShield / P[6]) : 1);
  // the hero's side: heals (share of max hp / s) and wards
  var rg = (sk[2].on && P[2] < Infinity ? sk[2].pow / P[2] : 0) + (F[2].sanctuary || 0);
  if (f.poison) rg += S.regen * 0.5 * kb.uH;                            // Poison no longer halves regeneration
  rg += hz.drain * kb.uH;                                               // Miasma suspended
  if (F[2].purify && hz.id === 'cold') rg += (S.regen0 - S.regen) * kb.uH; // (under the ground regen0 in full)
  rg += (F[0].secondWind && P[0] < Infinity ? F[0].secondWind / P[0] : 0) +
    (P[6] < Infinity ? ((F[6].layOnHands || 0) + (F[6].beacon || 0)) / P[6] : 0) + (F[7].siphon && P[7] < Infinity ? 0.06 / P[7] : 0);
  r.regen = rg;
  r.aegW = sk[6].on && P[6] < Infinity ? sk[6].pow : 0; r.aegP = P[6]; r.aegDur = sk[6].dur;
  r.wardO = (F[4].manaShield && P[4] < Infinity ? F[4].manaShield / P[4] : 0) + (F[2].warding && P[2] < Infinity ? F[2].warding / P[2] : 0);
  r.oath = boss && F[6].oathbound ? sk[6].pow : 0; r.blockAll = boss && !!F[6].oathbound;
  // economy, elites, safety
  r.gold = (1 + (F[0].warlord ? kb.pc * uc : 0)) * goldF;
  r.cut = F[1].cutpurse && Pr < Infinity ? F[1].cutpurse / Pr : 0;      // share of a plain kill's gold per second (no Warlord)
  r.xp = 1 + (F[7].soulHarvest || 0) * kb.uh;
  r.uh = kb.uh; r.sup = kb.sup; r.uR = uR; r.shatter = sk[4].on && P[4] < Infinity ? P[4] : 0;
  r.lastStand = F[0].lastStand || 0;
  return r;
}
// the hook: the averaged numbers for one kind of fight (elite = modifier array or null; only "is an elite" matters,
// the Hex's suppression is applied per modifier combination inside estimate())
function skillAverages(state, S, d, boss, elite) {
  var e = monDef(state, d), hp = monHp(e, d, boss) * (elite ? BAL.eliteHp : 1);
  var rc = skRec(state, S, e, d, boss ? 2 : (elite ? 1 : 0), hp, S.totalDps > 0 ? hp / S.totalDps : Infinity);
  if (!rc) return SKILL_AVG_NONE;
  return { M: rc.M, rates: rc.bu.map(function (b) { return b.rate; }), hits: rc.bu.map(function (b) { return b.dmg; }), heal: rc.heal,
    swingRate: rc.sr, swingDmg: rc.sd, regen: rc.regen, gold: rc.gold, xp: rc.xp, rec: rc };
}
// closed-form DPS with the skill averages against a plain monster without abilities, no overkill: S.effDps
function skillEffDps(state, S) {
  if (!S.skOn) return S.totalDps;
  var rc = skRec(state, S, NEUTRAL_MON, S.depth, 0, Infinity, 10);
  if (!rc) return S.totalDps;
  var s = S.heroDps * rc.fH, i;
  for (i = 0; i < PARTY.length; i++) if (S.pd[i] > 0) s += S.pd[i] * rc.fP[i] * (i === 5 ? rc.barb / 1.5 : 1);
  for (i = 0; i < rc.bu.length; i++) s += rc.bu[i].rate * rc.bu[i].dmg;
  return cap(s);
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
  // skills, talents and formation (resolved first: the static talent passives feed the support numbers below)
  var RS = resolveSkills(state, pa), tp = talentPassives(state, pa, RS.sk);
  S.sk = RS.sk; S.skOn = BAL.skills > 0; S.guard = RS.guard; S.guardCap = RS.cap;
  S.slow = slow; S.drill = hid === 'drilled' ? 1 - hx : 1;
  S.allDmg = cap((1 + g.dmg) * (1 + tb.mining) * (1 + ab.dmg) * (1 + BAL.ash * ru.ash) * lvlMul *
    (1 + tp.hex * milestoneCount(pa.warlock)) * setMul * (1 + gm.dmg) * (1 + bf.dmg));
  S.pSpd = slow;
  var pMul = slow * S.drill;
  S.pd = []; S.partyDps = 0;
  var rawParty = 0;
  for (i = 0; i < PARTY.length; i++) {
    var lv = pa[PARTY[i].id];
    var d = lv > 0 ? cap(PARTY[i].baseDps * lv * milestoneMult(lv) * S.allDmg * tp.pd[i]) : 0;
    rawParty += d;
    S.pd.push(cap(d * pMul)); S.partyDps += d * pMul;
  }
  S.partyDps = cap(S.partyDps);
  // hero: own Might damage plus "leadership" - 5% of the party's DPS rides on every blow (before any hazard: the hero's own)
  S.heroDmg = cap((BAL.heroDmg + BAL.mightDmg * tr.might * milestoneMult(tr.might)) * S.allDmg + BAL.leadership * cap(rawParty));
  S.aps = (1 + 0.03 * tr.swiftness) * (1 + Math.min(1, g.speed)) * slow;
  S.cc0 = Math.min(0.75, 0.05 + 0.01 * tr.precision + g.crit + ab.crit);
  S.cc = S.cc0 * (hid === 'curse' ? 1 - hx : 1);
  S.cm = 2 + 0.04 * tr.precision + g.critDmg;
  S.heroDps = cap(S.heroDmg * S.aps * (1 + S.cc * (S.cm - 1)));
  S.totalDps = cap(S.heroDps + S.partyDps);
  S.maxHp = cap(Math.ceil((BAL.heroHp + BAL.vitHp * tr.vitality * milestoneMult(tr.vitality)) * lvlMul * (1 + g.hp) *
    (1 + tb.fishing) * (1 + ab.hp) * (1 + tp.aura * pa.paladin) * (1 + BAL.ironHp * ru.iron) * setMul * (1 + gm.hp) * (1 + bf.hp)));
  var fishLvl = tradeLevel(state.trades.xp.fishing);
  S.regen0 = 0.01 + g.regen + 0.0001 * (fishLvl - 1) + (pa.cleric > 0 ? Math.min(tp.mendCap, 0.005 + 0.0001 * pa.cleric) : 0) +
    (bf.hp > 0 ? 0.005 : 0);
  S.regen = S.regen0 * (hid === 'cold' ? Math.max(0, 1 - 4 * hx) : 1); // fraction of max hp / s
  S.armor = g.armor * (hid === 'crushing' ? 1 - hx : 1);
  S.vanguard = pa.fighter > 0 ? tp.vanguard : 1; S.furnace = hid === 'furnace' ? 1 + hx : 1;
  S.taken = S.vanguard * S.furnace * (1 - S.guard); // guard: the front row takes its share of every swing
  S.gold0 = cap((1 + 0.03 * tr.fortune) * (1 + g.gold) * (1 + tb.woodcutting) * (1 + ab.gold) * (1 + BAL.bone * ru.bone) * (1 + tp.pickpocket * pa.rogue) *
    (1 + gm.gold) * (1 + bf.gold));
  S.gold = cap(S.gold0 * (hid === 'curse' ? 1 - hx / 2 : 1));
  S.cx = campFx(state); // the camp's numbers (v4)
  S.xp = cap((1 + g.xp) * (1 + tb.foraging) * (1 + ab.xp) * (1 + tp.lore * pa.ranger) * (1 + gm.xp) * (1 + bf.xp) * S.cx.xp);
  S.mf = g.drop + 0.5 * tb.foraging + ab.drop; // item find: more drops, better quality
  S.drop = Math.min(0.5, BAL.dropChance * (1 + S.mf));
  S.sets = sets;
  S.gems = gm;
  S.effDps = skillEffDps(state, S); // stage A1: = S.totalDps (stage B adds the skill averages)
  return S;
}
// (the cache follows the depth too: the region's hazard is part of the numbers)
function stats(state) { var c = ctxOf(state); if (!c.S || c.S.depth !== state.depth) c.S = computeStats(state); return c.S; }
// what a build is "worth" - used to rank gear for auto-equip and upgrade flags
function merit(S, d) {
  return Math.log(S.effDps) + 0.35 * Math.log(S.maxHp) + 0.5 * Math.log(S.gold) + 0.15 * Math.log(S.xp) -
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
// probe (tests only): an elite modifier array -> that elite fight alone {ttk, rate, sw, P, dps}
function estimate(state, d, S, boss, probe) {
  var e = monDef(state, d), f = e.f, hz = S.hz, hp = monHp(e, d, boss), i;
  var fr = (f.frightful ? 0.85 : 1) * (f.paralyze ? 0.9 : 1), dm = (1 - f.miss) * (f.legendary ? 0.889 : 1), leg = f.legendary ? 0.889 : 1;
  // the plain sources (hero, party): rates and hits; skills scale them per kind of fight (see srcOf)
  var rt = [S.aps * fr], ht = [S.aps > 0 ? S.heroDps / S.aps : 0], who = [-1];
  for (i = 0; i < PARTY.length; i++) {
    if (!S.pd[i]) continue;
    rt.push(S.pSpd / PARTY[i].iv); ht.push(S.pd[i] * PARTY[i].iv / S.pSpd); who.push(i);
  }
  var interval = BAL.monInterval / hz.monSpd, spawnT = 0.2 + BAL.spawnDelay;
  var dr = drAt(S.armor, d), fs = f.spell ? 0.25 : 0, fb = f.breath ? 0.2 : 0;
  var sw0 = monDmg(d, boss) * f.fierce * S.taken, swing = sw0 * ((1 - fs - fb) * (1 - dr) * f.multiMul + 2 * fs + 2.5 * fb);
  var swN = sw0 * (1 - fs - fb) * (1 - dr) * f.multiMul, swS = sw0 * (2 * fs + 2.5 * fb); // normal / special (breath, spell) parts
  var heal0 = (f.regen ? (boss ? 0.01 : 0.03) : 0) + (f.drain ? 0.02 / interval : 0) + hz.heal * (boss ? 1 / 3 : 1);
  // the sources of one kind of fight: rc = the skill record (null = no skills)
  function srcOf(rc) {
    var o = { rc: rc, rt: rt, ht: [], pc: [], iv: [], bu: rc ? rc.bu : NO_BURSTS };
    for (var q = 0; q < rt.length; q++) {
      var k = who[q], h = ht[q];
      if (k >= 0) {
        var m = srcMul(PARTY[k].id, e, boss, 0.5); // hpFrac .5: neither rage nor legendary
        if (k === 5) m *= rc ? rc.barb : 1.5;
        h = h * m;
        if (rc) h *= rc.fP[k];
      } else if (rc) h *= rc.fH;
      o.ht.push(h); o.pc.push(rc && k === 1 && rc.pierce1 ? 1 : 0); o.iv.push(rc && k >= 0 && rc.front[k] ? PARTY[k].iv : 0);
    }
    return o;
  }
  // damage per second after a flat per-hit armour A; stg = special swings / s (each costs a front-liner a blow);
  // X = the monster's health (burst overkill), g = share of casts that meet a fresh monster (waited through the
  // spawn gap); past = 1 leaves out the damage that goes past a shield; noB = 1 leaves the bursts out
  function dpsVs(K, A, stg, X, g, past, noB) {
    var s = 0, q, h;
    for (q = 0; q < K.rt.length; q++) {
      h = K.ht[q];
      s += K.rt[q] * (stg > 0 && K.iv[q] ? 1 - Math.min(0.5, stg * K.iv[q]) : 1) * (A > 0 && !K.pc[q] ? Math.max(BAL.armourMin * h, h - A) : h);
    }
    s *= dm;
    if (noB) return s;
    for (q = 0; q < K.bu.length; q++) {
      var b = K.bu[q];
      if (past && b.past) continue;
      h = A > 0 && !b.pierce ? b.n * Math.max(BAL.armourMin * b.dmg / b.n, b.dmg / b.n - A) : b.dmg;
      if (!b.noLeg) h *= leg;
      if (b.cap === 1) h = g * Math.min(h, X) + (1 - g) * mexp(h, X);
      else if (b.cap === 2) h = 0.5 * Math.min(h, 0.35 * X) + 0.5 * mexp(h, 0.35 * X);
      s += b.rate * h;
    }
    return s;
  }
  // one fight -> {ttk, rate (swings/s), sw (damage per swing), P (damage the wards prevent per second), dps}
  function fight(mhp, mods, K) {
    var rc = K.rc, rate = 1 / interval, sw = swing, heal = heal0, A = 0, sh = 0, q, k, em = 1, w;
    // share of the time one given modifier of this elite is suppressed by the Hex (el[0]; Unmake: two)
    var s1 = rc && mods && mods.length ? rc.uh * Math.min(1, rc.sup / mods.length) : 0;
    if (rc) { rate = Math.max(0, rate * rc.sr - rc.trap); heal = ((f.regen ? (boss ? 0.01 : 0.03) : 0) + (f.drain ? 0.02 * rate : 0) + hz.heal * (boss ? 1 / 3 : 1)) * rc.heal; }
    if (mods) {
      em = BAL.eliteDmg; if (!rc) sw *= BAL.eliteDmg;
      for (q = 0; q < mods.length; q++) {
        k = mods[q];
        if (k === 'shielded') sh = BAL.shield * mhp * (1 - s1);
        else if (k === 'regenerating') heal += BAL.eliteRegen * (1 - s1) * (rc ? rc.heal : 1);
        else if (k === 'armoured') A = BAL.armour * mhp;
        else if (k === 'enraged') { // half the fight enraged (unless the Hex suppresses it or Berserk cows it)
          w = rc ? (1 - s1) * (1 - rc.uR) : 1;
          if (w === 1) { rate *= (1 + BAL.enrage) / 2; em *= (1 + BAL.enrage * BAL.enrage) / (1 + BAL.enrage); if (!rc) sw *= (1 + BAL.enrage * BAL.enrage) / (1 + BAL.enrage); }
          else { rate *= 1 + ((1 + BAL.enrage) / 2 - 1) * w; em *= 1 + ((1 + BAL.enrage * BAL.enrage) / (1 + BAL.enrage) - 1) * w; }
        }
      }
      if (mods.indexOf('vampiric') >= 0) heal += BAL.vampire * rate * (1 - s1) * (rc ? rc.heal : 1);
    }
    var P = 0, stg = 0;
    if (rc) {
      var sN = swN * em * rc.sd, sS = (rc.blockAll ? 0 : swS) * em * rc.sd, spec = rc.blockAll ? 0 : rate * (fs + fb);
      stg = rate * (fs + fb); // a breath / spell staggers the front row blocked or not
      sw = sN + sS;
      if (rc.aegW > 0) { // Aegis: soaks up to W of the normal blows in its window and blocks the first breath / spell whole
        P += Math.min(rc.aegW * S.maxHp, sN * rate * rc.aegDur) / rc.aegP;
        if (spec > 0) { var pb = Math.min(1, rc.aegDur * spec); P += pb * sS / (fs + fb) / rc.aegP; spec = Math.max(0, spec - pb / rc.aegP); }
      }
      P += rc.wardO * S.maxHp;
      if (rc.oath > 0) P += Math.min(rc.oath * S.maxHp, sN * rate * rc.aegDur) / Math.max(1, K.tg);
      P = Math.min(P, sw * rate);
    }
    var dA, dSh, net, ttk, g = 0;
    if (!rc) { dA = dpsVs(K, A, 0, mhp, 0, 0, 0); dSh = dA; }
    else {
      // first guess of the fight's length (no bursts) -> the share of casts that wait for a fresh monster
      var d0 = dpsVs(K, A, stg, mhp, 0, 0, 1), t0 = d0 - heal * mhp > 0 ? mhp / (d0 - heal * mhp) : Infinity;
      g = t0 < Infinity ? spawnT / (t0 + spawnT) : 0;
      dA = dpsVs(K, A, stg, mhp, g, 0, 0); dSh = sh > 0 ? dpsVs(K, A, stg, mhp, g, 1, 0) : dA;
      if (A > 0 && s1 > 0) { // an Armoured foe whose armour the Hex holds part of the time
        dA = (1 - s1) * dA + s1 * dpsVs(K, 0, stg, mhp, g, 0, 0);
        if (sh > 0) dSh = (1 - s1) * dSh + s1 * dpsVs(K, 0, stg, mhp, g, 1, 0);
      }
    }
    net = dA - heal * mhp;
    var tSh = sh > 0 && dSh > 0 ? sh / dSh : (sh > 0 ? Infinity : 0);
    if (rc && rc.shatter && sh > 0) tSh = (1 - g) * mexp(tSh, rc.shatter); // a Fireball shatters the shield
    ttk = net > 0 && dA > 0 ? tSh + mhp / net : Infinity;
    return { ttk: ttk, rate: rate, sw: sw, P: P, dps: dA };
  }
  function taken(r, t) { var a = Math.max(0, t * r.rate - 0.5) * r.sw; return r.P > 0 && a < Infinity ? Math.max(0, a - r.P * t) : a; }
  // the skill records: plain (also split copies), elite, boss; guesses of the fight's length from the plain DPS
  var K0 = srcOf(null), dps0 = dpsVs(K0, 0, 0, hp, 0, 0, 1), tg = dps0 > 0 ? hp / dps0 : Infinity;
  var rcP = S.skOn ? skRec(state, S, e, d, boss ? 2 : 0, hp, tg) : null;
  var KP = rcP ? srcOf(rcP) : K0; KP.tg = tg;
  var n = fight(hp, null, KP), gm = boss ? BAL.bossGold : 1, xm = boss ? BAL.bossXp : 1;
  var p = boss ? 0 : eliteChance(d, S.cx.eliteCap), flee = S.cx.flee, cycle = n.ttk + spawnT, tk = taken(n, n.ttk), rg = 1, rx = 1;
  var eCycle = 0, eTaken = 0, eKill = 0, copies = 0, drops = boss ? 1 : S.drop;
  if ((p > 0 || probe) && n.ttk !== Infinity) {
    var rcE = rcP ? skRec(state, S, e, d, 1, hp * BAL.eliteHp, n.ttk * BAL.eliteHp) : null;
    var KE = rcE ? srcOf(rcE) : K0; KE.tg = n.ttk * BAL.eliteHp;
    if (probe) { var pr = fight(hp * BAL.eliteHp, probe, KE); pr.taken = taken(pr, Math.min(pr.ttk, flee)); return pr; }
    var combos = ELITE_COMBOS[eliteModCount(d) - 1], cp = fight(hp * BAL.eliteHp * BAL.splitHp, null, KP);
    var cpT = Math.min(cp.ttk, flee), cpOk = cp.ttk <= flee, ec = 0, et = 0, eg = 0, ex = 0, fled = 0, nc = 0;
    for (i = 0; i < combos.length; i++) {
      var c = combos[i], r = fight(hp * BAL.eliteHp, c, KE), t = Math.min(r.ttk, flee);
      var cyc = t + spawnT, tkn = taken(r, t);
      if (r.ttk <= flee) {
        eg += BAL.eliteGold * S.cx.eliteRew; ex += BAL.eliteXp * S.cx.eliteRew;
        if (c.indexOf('splitting') >= 0) { // no split when it dies hexed (the Hex holding Splitting)
          var sf = rcE ? 1 - rcE.uh * Math.min(1, rcE.sup / c.length) : 1;
          cyc += sf * BAL.splitN * (cpT + spawnT); tkn += sf * BAL.splitN * taken(cp, cpT);
          if (cpOk) { eg += sf * BAL.splitN * BAL.splitReward; ex += sf * BAL.splitN * BAL.splitReward; nc += sf * BAL.splitN; }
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
  var regen = (S.regen * (f.poison ? 0.5 : 1) - hz.drain + (rcP ? rcP.regen : 0)) * S.maxHp; // the hero's net health per second (can be < 0)
  var loss = tk - regen * cycle;                           // hp lost per counted kill
  var lossE = eCycle > 0 ? eTaken - regen * eCycle : -1;   // hp lost over one elite fight (with its copies)
  // Last Stand (once per 60 s a killing blow leaves 1 hp): only the safety checks count on it
  var ls = rcP && rcP.lastStand ? S.maxHp : 0;
  var lossS = ls ? (boss ? loss - ls : loss - ls * cycle / rcP.lastStand) : loss, lossES = ls ? lossE - ls : lossE;
  var sa = rcP ? rcP.gold + rcP.cut * cycle / rg : 1, sx = rcP ? rcP.xp : 1; // (Cutpurse: a plain kill's gold, no Warlord)
  return {
    hp: hp, dps: n.dps, ttk: n.ttk, cycle: cycle,
    gold: cap(Math.ceil(goldBase(d) * gm) * S.gold * rg * sa), xp: cap(xpBase(e, d) * xm * S.xp * rx * sx),
    safe: n.ttk !== Infinity && (boss ? lossS < S.maxHp * 0.9 : lossS <= 0 && lossES < S.maxHp * 0.9),
    surviveKills: lossS > 0 ? S.maxHp / lossS : Infinity,
    winnable: n.ttk <= BAL.bossTime * 0.97,
    elite: p, eliteKills: eKill, copies: copies, drops: drops,
    loss: loss === loss ? loss : Infinity, taken: tk === tk ? tk : Infinity, dps0: dps0, skillShare: rcP && n.dps > 0 ? Math.max(0, 1 - dps0 / n.dps) : 0
  };
}

// ============================ SECTION: STATE ==============================
function zeroMap(list) { var o = {}; for (var i = 0; i < list.length; i++) o[list[i].id] = 0; return o; }
function freshStats() { var o = {}; for (var i = 0; i < STAT_DEFS.length; i++) o[STAT_DEFS[i][0]] = 0; o.bestDepth = 1; o.bestLevel = 1; return o; }
// el = elite modifiers, sh/shm = shield, lc = 1 for a split copy, cp = split copies still to come, cph = their health
// st = seconds stunned (skills; stage A2)
function pendingMon() { return { hp: 0, max: 0, boss: false, tl: 0, atkT: 0, n: 0, spawn: BAL.spawnDelay, el: [], sh: 0, shm: 0, lc: 0, cp: 0, cph: 0, st: 0 }; }
function freshTal() { var o = {}; for (var i = 0; i < PARTY.length; i++) o[PARTY[i].id] = [0, 0, 0, 0, 0]; return o; }
function freshBuffs() { var o = {}; for (var i = 0; i < POTIONS.length; i++) o[POTIONS[i].id] = { t: 0, p: 0 }; return o; }
function freshGems() { var o = {}; for (var i = 0; i < GEMS.length; i++) o[GEMS[i].id] = [0, 0, 0]; return o; }
function freshMats() { return { ore: 0, fish: 0, logs: 0, herbs: 0 }; }
function blank(seed) {
  seed = (fin(seed) ? Math.floor(seed) : 0x9E3779B9) >>> 0;
  var gear = {};
  for (var i = 0; i < SLOTS.length; i++) gear[SLOTS[i].id] = null;
  var s = {
    v: VERSION, seed: seed, rng: seed, nextId: 1,
    gold: 0, shards: 0, runes: 0, depth: 1, maxDepth: 1, kills: 0, sCd: 0,
    hero: { lvl: 1, xp: 0, hp: BAL.heroHp, atkT: 0, dead: 0, stun: 0 },
    mon: pendingMon(),
    training: zeroMap(TRAINING), party: zeroMap(PARTY), pT: PARTY.map(function () { return 0; }),
    gear: gear, inv: [],
    auto: { descend: true, equip: true, salvage: 0, talents: true },
    trades: { active: 'mining', xp: zeroMap(TRADES) },
    runeUp: zeroMap(RUNES), ach: {}, stats: freshStats(), run: { time: 0, stall: 0 },
    mats: freshMats(), potions: zeroMap(POTIONS), buffs: freshBuffs(), autoDrink: (function () { var o = {}; for (var i = 0; i < POTIONS.length; i++) o[POTIONS[i].id] = false; return o; })(),
    gems: freshGems(), reagents: zeroMap(REAGENTS),
    // v3: skills, talents, formation (skillsReset() fills the timers below)
    cd: null, aura: null, ext: null, ward: 0, wardBlk: 0, bash: 0, carry: 0, saveT: null,
    tal: freshTal(), form: defaultForm(),
    // v4: the Camp
    camp: { lv: zeroMap(CAMP), job: null },
    events: []
  };
  skillsReset(s);
  return s;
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
    q: int(raw.q, 0, 0, 4), il: int(raw.il, 1, 1, 1e6), up: int(raw.up, 0, 0, campFx(state).maxUp), a: [], g: [], x: raw.x === 1 ? 1 : 0 };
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
    // migrations: v1 -> v2 -> v3 -> v4 only added fields (the Workshop, elites, sockets; skills, talents, formation;
    // the Camp): read below with defaults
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
    for (i = 0; i < PARTY.length; i++) s.pT[i] = Array.isArray(raw.pT) ? num(raw.pT[i], 0, -1, 10) : 0;
    for (i = 0; i < RUNES.length; i++) { id = RUNES[i].id; s.runeUp[id] = int(ru[id], 0, 0, RUNES[i].max || 1e5); }
    // v4: the Camp (a v3 save has none: every building at 0, no job). Read first: the reforge cap, potion
    // duration and elite timer below are clamped by its numbers
    var rcm = obj(raw.camp), rlv = obj(rcm.lv), rjb = rcm.job;
    for (i = 0; i < CAMP.length; i++) { id = CAMP[i].id; s.camp.lv[id] = int(rlv[id], 0, 0, CAMP_MAX); }
    if (rjb && typeof rjb === 'object' && own(s.camp.lv, rjb.id) && s.camp.lv[rjb.id] < CAMP_MAX) {
      var jT = campTime(s.camp.lv[rjb.id] + 1);
      s.camp.job = { id: rjb.id, t: num(rjb.t, jT, 0, jT), T: jT };
    }
    var cfx = campFx(s);
    var gr = obj(raw.gear), used = {};
    for (i = 0; i < SLOTS.length; i++) {
      var it = validItem(gr[SLOTS[i].id], s, used);
      s.gear[SLOTS[i].id] = (it && it.s === SLOTS[i].item) ? it : null;
    }
    if (Array.isArray(raw.inv)) for (i = 0; i < raw.inv.length && s.inv.length < BAL.invCap; i++) { var iv = validItem(raw.inv[i], s, used); if (iv) s.inv.push(iv); }
    var au = obj(raw.auto);
    s.auto = { descend: au.descend === undefined ? true : !!au.descend, equip: au.equip === undefined ? true : !!au.equip, salvage: int(au.salvage, 0, 0, 4),
      talents: au.talents === undefined ? true : !!au.talents };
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
      var bb = obj(bu[id]), bt = num(bb.t, 0, 0, BAL.potionTime * cfx.potion);
      s.buffs[id] = bt > 0 ? { t: bt, p: num(bb.p, 0, 0, 10) } : { t: 0, p: 0 };
    }
    for (i = 0; i < GEMS.length; i++) { var ga = Array.isArray(ge[GEMS[i].id]) ? ge[GEMS[i].id] : []; s.gems[GEMS[i].id] = [int(ga[0], 0, 0, 1e9), int(ga[1], 0, 0, 1e9), int(ga[2], 0, 0, 1e9)]; }
    for (i = 0; i < REAGENTS.length; i++) s.reagents[REAGENTS[i].id] = int(rg[REAGENTS[i].id], 0, 0, 1e9);
    // v3: skills, talents, formation (a v2 save has none: timers at 0, no picks, the default formation)
    for (i = 0; i < PARTY.length; i++) s.cd[i] = Array.isArray(raw.cd) ? num(raw.cd[i], 0, 0, 120) : 0;
    var rau = obj(raw.aura), rex = obj(raw.ext), rst = obj(raw.saveT), rta = obj(raw.tal), rfo = obj(raw.form);
    for (i = 0; i < AURA_KEYS.length; i++) s.aura[AURA_KEYS[i]] = num(rau[AURA_KEYS[i]], 0, 0, 60);
    for (i = 0; i < EXT_KEYS.length; i++) s.ext[EXT_KEYS[i]] = num(rex[EXT_KEYS[i]], 0, 0, 60);
    s.ward = num(raw.ward, 0); s.wardBlk = raw.wardBlk === 1 ? 1 : 0; s.bash = raw.bash === 1 ? 1 : 0; s.carry = num(raw.carry, 0);
    s.saveT = { last: num(rst.last, 0, 0, 300), rise: num(rst.rise, 0, 0, 300) };
    for (i = 0; i < PARTY.length; i++) {
      id = PARTY[i].id;
      var ta = Array.isArray(rta[id]) ? rta[id] : NO_TAL;
      for (var ti = 0; ti < TIER_LV.length; ti++) {
        var tv = ta[ti], tc = tv % 10; // 0 none, 1..n chosen, 11..10+n auto-chosen
        s.tal[id][ti] = fin(tv) && tv === Math.floor(tv) && (tv === 0 || ((tv < 10 || tv > 10) && tv < 14 && tc >= 1 && tc <= TIER_N[ti])) ? tv : 0;
      }
    }
    var nFront = 0, formOk = true;
    for (i = 0; i < PARTY.length; i++) { var fv = rfo[PARTY[i].id]; if (fv !== 0 && fv !== 1) formOk = false; else if (fv === 0) nFront++; }
    if (formOk && nFront === 4) for (i = 0; i < PARTY.length; i++) s.form[PARTY[i].id] = rfo[PARTY[i].id];
    var m = obj(raw.mon);
    if (fin(m.hp) && fin(m.max) && m.max > 0 && m.hp > 0 && m.hp <= m.max) {
      var el = [];
      if (Array.isArray(m.el) && !m.boss) for (i = 0; i < m.el.length && el.length < 2; i++) if (own(ELITE_MODS, m.el[i]) && el.indexOf(m.el[i]) < 0) el.push(m.el[i]);
      var shm = el.indexOf('shielded') >= 0 ? num(m.shm, 0) : 0;
      s.mon = { hp: m.hp, max: m.max, boss: !!m.boss, tl: num(m.tl, 0, 0, Math.max(BAL.bossTime, cfx.flee)), atkT: num(m.atkT, 0, 0, 10), n: int(m.n, 0, 0, 1e9), spawn: 0,
        el: el, sh: num(m.sh, 0, 0, shm), shm: shm, lc: m.lc === 1 && !m.boss ? 1 : 0, cp: int(m.cp, 0, 0, BAL.splitN), cph: num(m.cph, 0),
        st: num(m.st, 0, 0, 5) };
    } else {
      s.mon = pendingMon(); s.mon.spawn = num(m.spawn, BAL.spawnDelay, 0, BAL.spawnDelay);
      s.mon.cp = int(m.cp, 0, 0, BAL.splitN); s.mon.cph = num(m.cph, 0);
    }
    s.nextId = Math.max(s.nextId, int(raw.nextId, 1, 1, 9e15));
  } catch (e2) { s = create(rosters); s.loadError = 'unreadable save (' + (e2 && e2.message) + ')'; return s; }
  attach(s, rosters);
  s.hero.hp = Math.min(s.hero.hp, stats(s).maxHp);
  s.ward = Math.min(s.ward, stats(s).maxHp);
  // auto-pick any tier a save reached without a pick (a v2 save, or levels bought before v3), silently
  quiet++;
  try { for (i = 0; i < PARTY.length; i++) talentCheck(s, PARTY[i].id, Infinity); } finally { quiet--; }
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
// (sl = the Storehouse level to use; left out: the current one)
function gainTrade(state, dt, sum, sl) {
  var id = state.trades.active, mk = TRADE_MAT[id], left = dt, guard = 0;
  while (left > 0 && guard++ < 200) {
    var xp = state.trades.xp[id], lvl = tradeLevel(xp), rate = tradeRate(state, lvl), mr = matRate(state, lvl, sl);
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
  state.buffs[def.id] = { t: potionTime(state), p: potionStrength(state, def) };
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
// --- the Camp: the construction timer runs on game time (live, catch-up and offline alike, at full rate) ---
function campPass(state, t, sum) {
  var j = state.camp.job;
  if (!j || !(t > 0)) return;
  j.t -= t;
  if (j.t > 1e-9) return;
  var def = byId(CAMP, j.id), lv = state.camp.lv[j.id] = Math.min(CAMP_MAX, state.camp.lv[j.id] + 1);
  state.camp.job = null;
  dirty(state); // every bonus is in S.cx
  if (sum) sum.camp.push({ id: def.id, level: lv });
  emit(state, { t: 'campDone', id: def.id, name: def.name, level: lv });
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
  var d = state.depth, e = monDef(state, d), boss = bossPending(state, d), m = state.mon, cp = m.cp, cph = m.cph, i, cx = stats(state).cx;
  m.max = monHp(e, d, boss); m.hp = m.max; m.boss = boss; m.tl = boss ? BAL.bossTime : 0; m.atkT = 0; m.n = 0; m.spawn = 0;
  m.el = []; m.sh = 0; m.shm = 0; m.lc = 0; m.cp = 0; m.cph = 0;
  if (!boss && cp > 0 && cph > 0) { // the next lesser copy of a split elite
    m.lc = 1; m.cp = cp - 1; m.cph = cph; m.max = m.hp = cph; m.tl = cx.flee;
  } else if (!boss && eliteChance(d, cx.eliteCap) > 0 && rnd(state) < eliteChance(d, cx.eliteCap)) {
    var pool = ELITE_KEYS.slice(), n = eliteModCount(d);
    for (i = 0; i < n; i++) m.el.push(pool.splice(rint(state, pool.length), 1)[0]);
    m.max = m.hp = cap(m.max * BAL.eliteHp); m.tl = cx.flee;
    if (m.el.indexOf('shielded') >= 0) m.shm = m.sh = cap(BAL.shield * m.max); // (even under a Hex: the shield comes back when it ends)
  }
  emit(state, { t: 'spawn', nm: monName(state, e, d, m), boss: boss, depth: d, elite: m.el.length ? m.el.slice() : null, copy: !!m.lc });
  if (boss) emit(state, { t: 'bossStart', nm: bossName(e, d), depth: d, time: BAL.bossTime });
  skillsOnSpawn(state); // (stage A2)
}
function onKill(state) {
  var d = state.depth, e = monDef(state, d), S = stats(state), m = state.mon, boss = m.boss, elite = m.el.length > 0, copy = !!m.lc;
  var rm = elite ? BAL.eliteGold * S.cx.eliteRew : copy ? BAL.splitReward : 1, rx = elite ? BAL.eliteXp * S.cx.eliteRew : copy ? BAL.splitReward : 1;
  var gold = cap(Math.ceil(goldBase(d) * (boss ? BAL.bossGold : 1)) * S.gold * rm), xp = cap(xpBase(e, d) * (boss ? BAL.bossXp : 1) * S.xp * rx);
  var rw = { gold: gold, xp: xp, boss: boss, elite: elite, copy: copy };
  skillsOnKill(state, S, rw); gold = rw.gold; xp = rw.xp; // (stage A2: Warlord, Cutpurse, Soul Harvest)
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
// o (skills, optional): {skill, n (hits folded into this one: armour bites each), pierce (no armour), noShield (past
// the shield), exec (Executioner: whatever is left dies)}
function damage(state, dmg, src, crit, o) {
  var m = state.mon, sh = 0;
  if (o && o.exec) dmg = Math.max(dmg, m.hp);
  else if (m.el.length) {
    if (!(o && o.pierce) && hasMod(state, 'armoured')) { var nh = o && o.n > 1 ? o.n : 1, a1 = dmg / nh; dmg = nh * Math.max(a1 * BAL.armourMin, a1 - BAL.armour * m.max); }
    if (m.sh > 0 && !(o && o.noShield) && hasMod(state, 'shielded')) { // the shield takes the blow first; Strike hits it twice as hard
      var k = src === 'strike' ? 2 : 1, sd = dmg * k;
      if (sd <= m.sh) { m.sh -= sd; sh = sd; dmg = 0; } else { sh = m.sh; dmg -= m.sh / k; m.sh = 0; }
      if (m.sh <= 0) { m.sh = 0; emit(state, { t: 'shieldBreak' }); }
    }
  }
  m.hp -= dmg;
  var ev = { t: 'hit', dmg: dmg + sh, crit: !!crit, src: src, shield: sh }; // dmg = all of it, shield = the part the shield took
  if (o && o.skill) { ev.skill = o.skill; if (o.n > 1) ev.n = o.n; }
  emit(state, ev);
  if (m.hp <= 0) { lastOver = -m.hp; onKill(state); return true; }
  lastOver = 0;
  return false;
}
function alive(state) { var m = state.mon; return m.spawn <= 0 && m.hp > 0; }
function heroAttack(state, S, strike) {
  var m = state.mon, e = monDef(state, state.depth), src = strike ? 'strike' : 'hero';
  if (e.f.miss > 0 && rnd(state) < e.f.miss) { emit(state, { t: 'miss', src: src }); return false; }
  var crit = rnd(state) < (S.skOn && curseOff(state, S) ? S.cc0 : S.cc), sb = strike && S.skOn ? strikeBonusS(state, S) : null;
  if (sb && sb.crit) crit = true; // Opening
  var dmg = S.heroDmg * (crit ? S.cm : 1) * (strike ? BAL.strikeMult : 1) * srcMul('hero', e, m.boss, m.hp / m.max) * auraMulS(state, S, src) * (sb ? sb.mult : 1);
  return damage(state, cap(dmg), src, crit);
}
function heroDie(state) {
  if (skillsOnDeath(state)) return; // (stage A2: Last Stand, Resurrection)
  state.stats.deaths++;
  state.hero.hp = 0; state.hero.dead = BAL.reviveTime; state.hero.stun = 0;
  state.auto.descend = false;
  emit(state, { t: 'death', depth: state.depth });
  changeDepth(state, Math.max(1, state.depth - 1));
}
// every live check of "does the current monster carry elite modifier k" goes through here (one place to suppress one)
// (a modifier the Hex suppresses - suppressedMods(), stage A2 - counts as absent)
function hasMod(state, k) { var el = state.mon && state.mon.el; return !!el && el.length > 0 && el.indexOf(k) >= 0 && suppressedMods(state).indexOf(k) < 0; }
// (Berserk cows an enraged foe while it lasts)
function enragedNow(state) { var m = state.mon; return hasMod(state, 'enraged') && m.hp < m.max * 0.5 && !(state.aura.rage > 0 && stats(state).sk[5].on); }
function monsterSwing(state, S) {
  var m = state.mon, d = state.depth, e = monDef(state, d), f = e.f, h = state.hero;
  m.n++;
  var raw = monDmg(d, m.boss) * f.fierce * (m.el.length ? BAL.eliteDmg : 1) * (enragedNow(state) ? BAL.enrage : 1), kind = 'hit';
  if (f.surprise && m.n === 1) raw *= 2;
  if (f.breath && m.n % 5 === 0) { raw *= 2.5; kind = 'breath'; }       // replaces the normal blows
  else if (f.spell && m.n % 4 === 0) { raw *= 2; kind = 'spell'; }
  else raw *= f.multiMul * (1 - drAt(S.armor, d));
  raw = cap(raw * S.taken); // (S.taken includes the front row's guard)
  var sw = { raw: raw, kind: kind, hits: kind === 'hit' ? f.multi : 1, guard: null, absorbed: 0 };
  skillsOnSwing(state, S, sw); raw = sw.raw; // (stage A2: ward, block, stagger, weakness, taunt)
  h.hp -= raw;
  var ev = { t: 'heroHurt', dmg: raw, kind: kind, hits: sw.hits };
  if (sw.guard) ev.guard = sw.guard;
  if (sw.absorbed > 0) ev.absorbed = sw.absorbed;
  emit(state, ev);
  var hm = monHealMul(state);
  if (f.drain) m.hp = Math.min(m.max, m.hp + 0.02 * m.max * hm);
  if (hasMod(state, 'vampiric')) m.hp = Math.min(m.max, m.hp + BAL.vampire * m.max * hm);
  if (f.paralyze && rnd(state) < 0.15 && !(S.skOn && unstoppable(state, S))) h.stun = 1;
  if (h.hp <= 0) heroDie(state);
}
// the hero's health over h seconds: regeneration (halved by a poisoner) less the region's Miasma; false = the hero fell
function heroHeal(state, S, h, poison) {
  var hero = state.hero;
  hero.hp = Math.min(S.maxHp, hero.hp + skillsRegen(state, S, poison) * S.maxHp * h);
  if (hero.hp <= 0) { heroDie(state); return false; }
  return true;
}
// one sub-step of real simulation (h <= BAL.step)
function step(state, h) {
  var hero = state.hero, S, i;
  gainTrade(state, h, null);
  passBuffs(state, h, null);
  if (state.camp.job) campPass(state, h, null);
  if (state.sCd > 0) state.sCd = Math.max(0, state.sCd - h);
  state.stats.time += h; state.run.time += h; state.run.stall += h;
  S = stats(state);
  if (hero.dead > 0) {
    hero.dead -= h;
    if (hero.dead <= 0) { hero.dead = 0; hero.hp = S.maxHp; emit(state, { t: 'revive' }); }
    return;
  }
  if (skillsTick(state, S, h)) S = stats(state); // cooldowns and auras run while the hero lives, also between monsters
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
  var heal = ((f.regen ? (m.boss ? 0.01 : 0.03) : 0) + S.hz.heal * (m.boss ? 1 / 3 : 1) + (hasMod(state, 'regenerating') ? BAL.eliteRegen : 0)) * monHealMul(state);
  if (heal > 0) m.hp = Math.min(m.max, m.hp + m.max * heal * h);
  // hero
  if (hero.stun > 0) hero.stun = Math.max(0, hero.stun - h);
  else {
    hero.atkT += h * S.aps * (f.frightful ? 0.85 : 1) * heroSpd(state, S);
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
    state.pT[i] += h * S.pSpd / PARTY[i].iv * partySpd(state, S, i);
    if (state.pT[i] < 1) continue;
    state.pT[i] -= 1; if (state.pT[i] > 1) state.pT[i] = 1;
    var id = PARTY[i].id;
    if (f.miss > 0 && rnd(state) < f.miss) { emit(state, { t: 'miss', src: id }); continue; }
    if (damage(state, cap(S.pd[i] * PARTY[i].iv / S.pSpd * srcMul(id, e, m.boss, m.hp / m.max) * auraMulS(state, S, id) * partyHitMul(state, S, i, e)), id, false, partyHitOpt(state, S, i))) return;
  }
  // skills: cast what is ready
  skillsStep(state, S, h);
  if (!alive(state)) return;
  // monster
  m.atkT += h * S.hz.monSpd * (enragedNow(state) ? BAL.enrage : 1) * monSpdMul(state);
  if (m.atkT >= BAL.monInterval) { m.atkT -= BAL.monInterval; if (!skillsSkipSwing(state)) monsterSwing(state, S); }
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
    mats: freshMats(), potionsUsed: zeroMap(POTIONS), camp: [] };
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
  // Resurrection (Cleric T100): a fall costs 1 s where it happens (no depth lost, auto-descend stays on), once per
  // riseCd seconds; riseAt = the time into this fast-forward when it is ready again (state.saveT.rise counts down).
  // As in live play it counts in stats.deaths (not in the summary's deaths, which are the falls that cost a depth)
  var st0 = state.saveT || { last: 0, rise: 0 }, riseAt = st0.rise || 0, lastAt = st0.last || 0;
  function riseCd() { var s = stats(state); return s.skOn && s.sk[2].on ? s.sk[2].flags.resurrection || 0 : 0; }
  quiet++;
  try {
    sum.depthFrom = state.maxDepth;
    // trade output: a Storehouse finishing inside the span yields more from that moment on (exact)
    var cj = state.camp.job;
    if (cj && cj.id === 'storehouse' && cj.t < secs) { var sl = state.camp.lv.storehouse; gainTrade(state, cj.t, sum, sl); gainTrade(state, secs - cj.t, sum, sl + 1); }
    else gainTrade(state, secs, sum);
    state.stats.time += secs; state.run.time += secs; state.run.stall += secs;
    if (state.hero.dead > 0) { left -= state.hero.dead; state.hero.dead = 0; }
    while (left > 0 && iter++ < 3000) {
      // the potions' time passes with the fight's (auto-drink keeps them up while the stock lasts)
      // so does the construction timer: a finished building's bonus counts from the next step of this walk on
      if (secs - left > passed) { passBuffs(state, secs - left - passed, sum); campPass(state, secs - left - passed, sum); passed = secs - left; }
      var S = stats(state), d = state.depth, t, n;
      if (bossPending(state, d)) {
        var eb = estimate(state, d, S, true), rcd = riseCd();
        // a fall in the fight with Resurrection ready: he rises and fights on (beaten if a second fall would not come)
        var risen = !eb.safe && eb.winnable && rcd > 0 && secs - left >= riseAt && eb.loss < S.maxHp * 1.9;
        if (eb.winnable && (eb.safe || risen)) {
          t = eb.ttk + BAL.spawnDelay + 0.2 + (risen ? 1 : 0);
          if (t > left) break;
          if (risen) { riseAt = secs - left + t + rcd; state.stats.deaths++; }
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
      var unsafe = !e.safe && d > 1 && (!canMove || e.surviveKills < BAL.quota + 2), rise = 0, rcd2 = unsafe ? riseCd() : 0;
      if (unsafe && rcd2 > 0 && secs - left >= riseAt) {
        // Resurrection ready: the first fall here is undone (1 s); he goes on until a second fall would come
        var ttd = e.surviveKills * e.cycle;
        if (!canMove || Math.max(0, BAL.quota - state.kills) * e.cycle <= 2 * ttd) { rise = 2 * ttd; riseAt = secs - left + ttd + rcd2; left -= 1; unsafe = false; state.stats.deaths++; }
      }
      if (unsafe) { // would die here: retreat, stop descending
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
      t = Math.min(left, farmChunk, rise > 0 ? Math.max(1, rise) : Infinity, state.camp.job ? Math.max(1, state.camp.job.t) : Infinity);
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
    if (secs > passed) { passBuffs(state, secs - passed, sum); campPass(state, secs - passed, sum); }
    state.mon = pendingMon();
    skillsReset(state, true); // the fight is averaged: no cooldown, aura, ward or carry survives it
    state.saveT = { last: Math.max(0, lastAt - secs), rise: clamp(riseAt - secs, 0, 300) }; // their time ran on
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
  return { cap: BAL.offlineCap + BAL.voidCap * state.runeUp.void + campFx(state).offCap, efficiency: Math.min(1, BAL.offlineEff + BAL.voidEff * state.runeUp.void) };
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
  var rm = campFx(state).runes, cleared = state.maxDepth - 1, now = runesFor(cleared, rm), nextAt = Math.max(cleared + 1, BAL.ascendDepth), guard = 0;
  while (runesFor(nextAt, rm) <= now && guard++ < 1000) nextAt++;
  return { available: cleared >= BAL.ascendDepth, requiredDepth: BAL.ascendDepth, cleared: cleared, runesNow: now,
    runesNext: runesFor(nextAt, rm), nextAt: nextAt, runes: state.runes, ascensions: state.stats.ascensions, startDepth: startDepthFor(state) };
}

var actions = {
  strike: function (state) {
    if (state.hero.dead > 0 || state.sCd > 0 || !alive(state)) return false;
    state.sCd = BAL.strikeCd; state.stats.strikes++;
    var S = stats(state);
    heroAttack(state, S, true);
    skillsOnStrike(state, S); // Momentum, extensions, Shield Bash, Fan the Flames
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
    var pm = campFx(state).party, b = bulk(function (l) { return partyCost(def, l, pm); }, state.party[id], 0, count === undefined ? 1 : count, state.gold);
    if (!b.count || !b.affordable) return false;
    var from = state.party[id];
    spend(state, b.cost); state.party[id] += b.count; dirty(state);
    if (from === 0) state.cd[ix] = 0; // a fresh hire opens with its ability ready
    talentCheck(state, id, from);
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
    var c = reforgeCost(it, campFx(state));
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
    if (key !== 'descend' && key !== 'equip' && key !== 'talents') return false;
    state.auto[key] = value === undefined ? !state.auto[key] : !!value;
    if (key === 'talents' && state.auto.talents) for (var i = 0; i < PARTY.length; i++) talentCheck(state, PARTY[i].id, Infinity);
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
    skillsReset(state); // talents (picks), formation and auto.talents are kept; they work again as levels return
    // the Tavern's regulars come along: the first n companions, hired at level 1 (the camp itself is kept whole)
    var hires = campFx(state).hires;
    for (i = 0; i < hires && i < PARTY.length; i++) state.party[PARTY[i].id] = 1;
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
    var extra = 0, dbl = r.kind === 'potion' ? campFx(state).double : 0;
    if (dbl > 0) for (var q = 0; q < n; q++) if (rnd(state) < dbl) extra++; // the Apothecary (seeded, one roll per potion)
    if (r.kind === 'potion') state.potions[id] += n + extra;
    else if (r.kind === 'gem') { var go = gemDef(id); state.gems[go.def.id][go.tier - 1] += n; }
    else state.reagents[id] += n;
    state.stats.crafted += n;
    emit(state, { t: 'craft', id: id, name: r.name, n: n + extra, extra: extra });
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
  },
  // ---- the Camp ----
  build: function (state, id) {
    var def = byId(CAMP, id), c = state.camp;
    if (!def || c.job || c.lv[id] >= CAMP_MAX) return false;
    var L = c.lv[id] + 1, cost = campCost(def, L), k;
    for (k in cost) if (!(state.mats[k] >= cost[k] - 1e-9)) return false;
    for (k in cost) state.mats[k] = Math.max(0, state.mats[k] - cost[k]);
    var T = campTime(L);
    c.job = { id: id, t: T, T: T };
    emit(state, { t: 'campStart', id: id, name: def.name, level: L, time: T });
    return true;
  },
  cancelBuild: function (state) {
    var c = state.camp, j = c.job;
    if (!j) return false;
    var cost = campCost(byId(CAMP, j.id), c.lv[j.id] + 1);
    for (var k in cost) state.mats[k] = cap(state.mats[k] + cost[k]); // a full refund
    c.job = null;
    emit(state, { t: 'campCancel', id: j.id });
    return true;
  },
  // ---- talents and formation ----
  pickTalent: function (state, id, tier, choice) {
    var def = byId(PARTY, id);
    tier = Number(tier); choice = Number(choice);
    if (!def || !(tier >= 0 && tier < TIER_LV.length && tier === Math.floor(tier))) return false;
    if (!(choice >= 1 && choice <= TIER_N[tier] && choice === Math.floor(choice))) return false;
    var tl = state.tal[id], cur = tl[tier];
    if (cur % 10 === choice) { // the same choice again: an auto pick becomes a manual one, a manual one is a no-op
      if (cur < 10) return false;
      tl[tier] = choice;
      emit(state, { t: 'talent', id: id, tier: tier, pick: choice, auto: false, cost: 0 });
      return true;
    }
    var cost = talentCost(state, def, tier);
    if (cost > state.gold) return false;
    spend(state, cost);
    tl[tier] = choice;
    dirty(state);
    emit(state, { t: 'talent', id: id, tier: tier, pick: choice, auto: false, cost: cost });
    return true;
  },
  setFormation: function (state, frontIds) {
    if (!Array.isArray(frontIds) || frontIds.length !== 4) return false;
    var seen = {}, i;
    for (i = 0; i < 4; i++) { var fid = frontIds[i]; if (typeof fid !== 'string' || !byId(PARTY, fid) || seen[fid]) return false; seen[fid] = 1; }
    for (i = 0; i < PARTY.length; i++) state.form[PARTY[i].id] = seen[PARTY[i].id] ? 0 : 1;
    dirty(state);
    return true;
  },
  swapRow: function (state, idA, idB) {
    if (!byId(PARTY, idA) || !byId(PARTY, idB) || rowOf(state, idA) === rowOf(state, idB)) return false;
    var ra = rowOf(state, idA);
    state.form[idA] = rowOf(state, idB); state.form[idB] = ra;
    dirty(state);
    return true;
  }
};

// ============================ SECTION: VIEWS ==============================
function rel(a, b) { return b > 0 ? a / b - 1 : 0; }
function whatIf(state, S, o) {
  var N = computeStats(state, o);
  return { dDps: rel(N.effDps, S.effDps), dHp: rel(N.maxHp, S.maxHp), dGold: rel(N.gold, S.gold), S: N };
}
function plusOne(map, id) { var o = {}; for (var k in map) o[k] = map[k]; o[id]++; return o; }
function itemView(state, it, equipped) {
  var st = itemStats(it), base = it.up ? itemStats({ s: it.s, q: it.q, il: it.il, up: 0, a: it.a }) : st, rows = [], k;
  for (k in st) {
    var isArmor = k === 'armor', label = STAT_LABEL[k] || AFFIXES[k].label;
    var txt = function (v) { return isArmor ? '+' + format(Math.round(v)) + ' ' + label : '+' + pct(v) + ' ' + label; };
    rows.push({ k: k, label: label, value: st[k], text: txt(st[k]), base: base[k], baseText: txt(base[k]) });
  }
  var v = salvageValue(it), gl = gemsOf(it), fx = campFx(state), out = {
    id: it.id, slot: it.s, name: it.n, q: it.q, quality: QUALITIES[it.q].name, color: QUALITIES[it.q].color, il: it.il,
    up: it.up, maxUp: fx.maxUp, equipped: !!equipped, stats: rows,
    affixes: it.a.map(function (a, i) { return { index: i, k: a[0], label: AFFIXES[a[0]].label }; }),
    sockets: socketsOf(it), punched: !!it.x, canPunch: !it.x,
    gems: gl.map(function (gid, i) { var gd = gemDef(gid); return { index: i, id: gid, name: gemName(gid), color: gd.def.color,
      text: '+' + pct(gd.def.vals[gd.tier - 1]) + ' ' + gd.def.label, unsocketCost: BAL.unsocket[gd.tier - 1] }; }),
    salvage: { gold: cap(v.gold * stats(state).gold), shards: v.shards },
    reforgeCost: equipped ? reforgeCost(it, fx) : null, compare: null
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
  void: function (s, l) { return formatTime(BAL.offlineCap + BAL.voidCap * l + campFx(s).offCap) + ' offline at ' + pct(Math.min(1, BAL.offlineEff + BAL.voidEff * l)) + ', +' + pct(BAL.voidTrade * l) + ' trade speed'; }
};
// the Camp: what a building does at level l, in words (campFx() of a camp with only that building at l)
function campText(id, l) {
  if (!(l > 0)) return 'Not built yet.';
  var lv = zeroMap(CAMP); lv[id] = l;
  var f = campFx({ camp: { lv: lv } });
  switch (id) {
    case 'forge': return '-' + pct(1 - f.reforge) + ' reforge cost' + (f.maxUp > BAL.maxUp ? ', reforge to +' + f.maxUp : '') + '.';
    case 'tavern': return '-' + pct(1 - f.party) + ' companion costs' + (f.hires ? '; the first ' + f.hires + ' come along after an Ascend' : '') + '.';
    case 'library': return '+' + pct(f.xp - 1) + ' hero experience, ' + (f.respec === 0 ? 'free talent changes' : '-' + pct(1 - f.respec) + ' talent change cost') + '.';
    case 'shrine': return '+' + pct(f.runes - 1) + ' runes on Ascend.';
    case 'storehouse': return '+' + pct(f.mat - 1) + ' trade materials, +' + formatTime(f.offCap) + ' offline time.';
    case 'apothecary': return '+' + pct(f.potion - 1) + ' potion duration' + (f.double > 0 ? ', ' + pct(f.double) + ' chance of a second potion' : '') + '.';
    case 'watchtower': return 'Elites stay ' + secs(f.flee - BAL.eliteFlee).replace(' s', 's') + ' longer, +' + pct(f.eliteRew - 1) + ' elite gold and xp' +
      (f.eliteCap > 0 ? ', elite chance cap +' + Math.round(f.eliteCap * 100) + ' points' : '') + '.';
  }
  return '';
}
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
  if (r.kind === 'potion') {
    var pd = byId(POTIONS, r.id), dbl = campFx(state).double;
    return potionText(pd, potionStrength(state, pd)) + ' for ' + formatTime(potionTime(state)) + '.' + (dbl > 0 ? ' ' + pct(dbl) + ' chance of a second one (Apothecary).' : '');
  }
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
// ---- skills / talents / formation views ----
function secs(x) { return (Math.round(x * 10) / 10) + ' s'; }
// the current numbers of a resolved skill, in words
function skillText(sk) {
  var f = sk.flags, every = sk.passive > 0 ? 'Always on: ' : 'Every ' + secs(sk.cd) + ': ';
  var burst = function (what) { return (sk.n > 1 ? sk.n + ' ' + what + ' worth ' : 'a blow worth ') + secs(sk.B * sk.mul) + ' of damage'; };
  switch (sk.id) {
    case 'cry': return every + '+' + pct(sk.pow * (sk.passive || 1)) + ' damage' + (sk.passive ? '' : ' for ' + secs(sk.dur)) + '.';
    case 'backstab': return every + burst('stabs') + ', always a critical hit.';
    case 'hallow': return every + (f.sanctuary ? 'monsters never heal.' : 'heals ' + pct(sk.pow) + ' of max health; no monster heals for ' + secs(sk.dur) + '.');
    case 'volley': return every + burst('arrows') + ', then Mark +' + pct(sk.pow) + ' for ' + secs(sk.dur) + '.';
    case 'fireball': return every + burst('bolts') + (f.noKindling ? '.' : ', then ' + (f.chill ? 'Chill' : 'Kindling') + ' for ' + secs(f.chill || sk.dur) + '.');
    case 'rage': return (f.rampage ? 'Each time a foe drops below half health: ' : every) + 'x' + format(sk.pow) + ' attack speed for ' + secs(f.rampage || sk.dur) + '.';
    case 'aegis': return every + (f.auraProt ? 'the hero takes ' + pct(f.auraProt) + ' less damage.' : 'a ward of ' + pct(sk.pow) + ' of max health for ' + secs(sk.dur) + '.');
    case 'hex': return every + '+' + pct(sk.pow * (sk.passive || 1)) + ' damage taken, -' + pct(sk.pow * (sk.passive || 1)) + ' damage dealt' + (sk.passive ? '' : ' for ' + secs(sk.dur)) + '.';
  }
  return '';
}
function skillView(state, S, i) {
  var sk = S.sk[i], sd = SKILLS[i], left = state.cd[i] || 0, al = sd.aura ? state.aura[sd.aura] || 0 : 0, fx = sd.fx;
  if (sd.id === 'fireball' && sk.flags.chill) al = state.aura.chill || 0;
  for (var t = 0; t < TIER_LV.length; t++) { var ch = activeTalent(state, sd.owner, t, sk.lvl); if (ch && ch.fx) fx = ch.fx; }
  var fl = {}; for (var k in sk.flags) fl[k] = sk.flags[k];
  return { id: sd.id, name: sd.name, desc: sd.desc, fx: fx, owner: sd.owner, cd: sk.cd, cdLeft: left,
    ready: sk.on && !(sk.passive > 0) && left <= 0, active: sk.on && (sk.passive > 0 || al > 0), activeLeft: al,
    dur: sk.dur, pow: sk.pow, B: sk.B, n: sk.n, mul: sk.mul, vsElite: sk.vsElite, vsBoss: sk.vsBoss, passive: sk.passive,
    text: skillText(sk), strike: sd.strike, hooks: sd.hooks.slice(), flags: fl };
}
function talentTiers(state, id) {
  var lv = state.party[id] || 0, tl = talOf(state, id);
  return TIER_LV.map(function (L, t) {
    var c = tl[t] % 10;
    return { tier: t, level: L, reached: lv >= L, pick: c, auto: tl[t] > 10, name: c > 0 ? TALENTS[id][t][c - 1].name : null };
  });
}
function perkText(id, row) { var p = ROWS[id][row ? 'back' : 'front']; return (row ? 'Back: ' : 'Front: ') + p.name + ' - ' + p.desc; }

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
      fleeIn: live && (el.length || m.lc) ? Math.max(0, m.tl) : 0, fleeTime: stats(state).cx.flee,
      abilities: e.abilities.filter(function (a) { return own(ABILITIES, a); }).map(function (a) { return { id: a, name: ABILITIES[a].name, desc: ABILITIES[a].desc }; }),
      suppressed: live ? suppressedMods(state).filter(function (k) { return el.indexOf(k) >= 0; }) : [],
      marks: MON_MARKS.filter(function (k) { return state.aura[k] > 0; })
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
      resist: { poison: S.res.poison, cold: S.res.cold, heat: S.res.heat, shadow: S.res.shadow },
      guard: S.guard, guardCap: S.guardCap, ward: Math.max(0, state.ward || 0),
      wardMax: S.sk[6].on && !(S.sk[6].passive > 0) ? Math.max(state.ward || 0, S.sk[6].pow * S.maxHp) : Math.max(0, state.ward || 0),
      strikeBonus: strikeBonus(state), effDps: S.effDps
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
      goldPerKill: e.gold, bossKillTime: eb.ttk, bossWinnable: eb.winnable, bossSafe: eb.safe, safe: e.safe, skillShare: e.skillShare };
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
      var l = state.party[def.id], cost = partyCost(def, l, S.cx.party), unlocked = i === 0 || state.party[PARTY[i - 1].id] > 0;
      var w = whatIf(state, S, { party: plusOne(state.party, def.id) }), tt = talentTiers(state, def.id), row = rowOf(state, def.id);
      return { id: def.id, name: def.name, cls: def.cls, desc: def.desc, support: def.support, level: l, hired: l > 0, unlocked: unlocked,
        cost: cost, affordable: unlocked && state.gold >= cost, dps: S.pd[i], nextDps: w.S.pd[i], share: S.totalDps > 0 ? S.pd[i] / S.totalDps : 0,
        milestoneMult: milestoneMult(l), nextMilestone: nextMilestone(l), supportText: PARTY_SUPPORT[def.id](l),
        dDps: w.dDps, dHp: w.dHp, dGold: w.dGold,
        skill: skillView(state, S, i), talents: tt, talentPending: tt.some(function (x) { return x.reached && x.pick === 0; }),
        row: row ? 'back' : 'front', slot: slotOf(state, def.id), guard: guardShare(state, S, def.id), perkText: perkText(def.id, row) };
    });
  },
  talents: function (state, id) {
    var def = byId(PARTY, id);
    if (!def) return null;
    var tt = talentTiers(state, id), rc = respecCost(state, def);
    return { id: id, name: def.name, level: state.party[id], respecCost: rc, gold: state.gold, auto: state.auto.talents,
      tiers: tt.map(function (x) {
        var c = talentCost(state, def, x.tier);
        x.free = c === 0; x.cost = c; x.affordable = c <= state.gold;
        x.choices = TALENTS[id][x.tier].map(function (ch) { return { n: ch.n, key: ch.key, name: ch.name, desc: ch.desc, rec: ch.rec, changes: ch.changes, fx: ch.fx }; });
        return x;
      }) };
  },
  formation: function (state) {
    var S = stats(state), front = [], back = [];
    for (var i = 0; i < PARTY.length; i++) (rowOf(state, PARTY[i].id) ? back : front).push(PARTY[i].id);
    return { front: front, back: back, guard: S.guard, guardCap: S.guardCap,
      rows: PARTY.map(function (def) {
        var r = rowOf(state, def.id), P = ROWS[def.id];
        return { id: def.id, name: def.name, row: r ? 'back' : 'front', slot: slotOf(state, def.id), hired: state.party[def.id] > 0, guard: P.guard,
          perkText: perkText(def.id, r), front: { name: P.front.name, desc: P.front.desc }, back: { name: P.back.name, desc: P.back.desc } };
      }) };
  },
  auras: function (state) {
    var S = stats(state), out = [];
    for (var i = 0; i < AURA_KEYS.length; i++) {
      var k = AURA_KEYS[i], left = state.aura[k] || 0;
      if (!(left > 0)) continue;
      var a = AURAS[k], ix = partyIndex(a.src), sk = S.sk[ix];
      // the effect's full length: the owner's resolved duration (the few fixed-length ones by their flag / table)
      var dur = k === 'dmark' || k === 'ham' ? 3 : k === 'open' ? 1.5 : k === 'fan' ? 1 : k === 'chill' ? (sk.flags.chill || 6) :
        k === 'frostSlow' ? 6 : sk.dur;
      out.push({ id: k, src: a.src, name: a.name, left: left, dur: Math.max(dur, left), kind: a.kind });
    }
    return out;
  },
  bulk: function (state, kind, id, count) {
    var def, none = { count: 0, cost: 0, affordable: false };
    if (kind === 'training') { def = byId(TRAINING, id); return def ? bulk(function (l) { return trainingCost(def, l); }, state.training[id], def.max, count, state.gold) : none; }
    if (kind === 'party') { def = byId(PARTY, id); if (!def) return none; var pm = campFx(state).party; return bulk(function (l) { return partyCost(def, l, pm); }, state.party[id], 0, count, state.gold); }
    if (kind === 'camp') { def = byId(CAMP, id); if (!def) return none; var cl = state.camp.lv[id], cc = cl < CAMP_MAX ? campCost(def, cl + 1) : {}, cok = cl < CAMP_MAX;
      for (var ck in cc) if (!(state.mats[ck] >= cc[ck] - 1e-9)) cok = false;
      return { count: cl < CAMP_MAX ? 1 : 0, cost: cc, affordable: cok }; }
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
    var act = state.trades.active, al = tradeLevel(state.trades.xp[act]), ptime = potionTime(state);
    return {
      mats: MATERIALS.map(function (m) { return { id: m.id, name: m.name, trade: m.trade, count: state.mats[m.id], perMin: m.trade === act ? matRate(state, al) * 60 : 0 }; }),
      potions: POTIONS.map(function (def) {
        var b = state.buffs[def.id], on = b.t > 0, p = on ? b.p : potionStrength(state, def);
        return { id: def.id, name: def.name, short: def.short, res: def.res || null, stock: state.potions[def.id], active: on, timeLeft: b.t, duration: Math.max(ptime, b.t),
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
      if (b.t > 0) out.push({ id: def.id, name: def.name, short: def.short, res: def.res || null, timeLeft: b.t, duration: Math.max(potionTime(state), b.t), strength: b.p,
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
  settings: function (state) { return { autoDescend: state.auto.descend, autoEquip: state.auto.equip, autoSalvage: state.auto.salvage, autoTalents: state.auto.talents }; },
  offline: offlineInfo,
  camp: function (state) {
    var c = state.camp, j = c.job, built = 0, total = 0, standing = 0;
    var rows = CAMP.map(function (def) {
      var l = c.lv[def.id], maxed = l >= CAMP_MAX, me = !!j && j.id === def.id;
      var cost = maxed ? [] : costList(state, campCost(def, l + 1), 1), aff = !maxed && cost.every(function (x) { return x.ok; });
      var miss = null; for (var i = 0; i < cost.length; i++) if (!cost[i].ok) { miss = cost[i]; break; }
      built += l; total += CAMP_MAX; if (l > 0) standing++;
      return { id: def.id, name: def.name, desc: def.desc, level: l, maxLevel: CAMP_MAX, maxed: maxed, tier: campTier(l),
        building: me, timeLeft: me ? Math.max(0, j.t) : 0, buildTime: maxed ? 0 : campTime(l + 1),
        cost: cost, affordable: aff, canBuild: aff && !j,
        whyNot: maxed ? 'Fully built' : j ? 'Builders are busy' : miss ? 'Not enough ' + miss.name : null,
        effectText: campText(def.id, l), nextText: maxed ? '' : campText(def.id, l + 1),
        perks: campPerks(def.id).map(function (p) { return { level: p.level, text: p.text, reached: l >= p.level }; }) };
    });
    var busy = null;
    if (j) { var bd = byId(CAMP, j.id); busy = { id: j.id, name: bd.name, level: c.lv[j.id] + 1, left: Math.max(0, j.t), total: j.T, progress: j.T > 0 ? clamp(1 - j.t / j.T, 0, 1) : 1 }; }
    return { busy: busy, built: built, total: total, standing: standing, count: CAMP.length, rows: rows };
  }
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
  skills: (function () { var o = {}; for (var i = 0; i < SKILLS.length; i++) { var d = SKILLS[i];
    o[d.id] = { id: d.id, name: d.name, desc: d.desc, fx: d.fx, owner: d.owner, target: d.target, aura: d.aura, cd: d.cd, dur: d.dur, pow: d.pow,
      B: d.B, n: d.n, strike: d.strike, hooks: d.hooks }; } return o; })(),
  skillOrder: SKILLS.map(function (d) { return d.id; }),
  talents: TALENTS, talentLevels: TIER_LV,
  formation: (function () { var o = { home: {}, guard: {}, guardCap: BAL.guardCap, perks: {} };
    for (var id in ROWS) { o.home[id] = ROWS[id].home; o.guard[id] = ROWS[id].guard;
      o.perks[id] = { front: { name: ROWS[id].front.name, desc: ROWS[id].front.desc }, back: { name: ROWS[id].back.name, desc: ROWS[id].back.desc } }; }
    return o; })(),
  auras: AURAS,
  camp: CAMP.map(function (b) { return { id: b.id, name: b.name, desc: b.desc, max: CAMP_MAX, mats: b.mats.slice(), perks: campPerks(b.id) }; }),
  balance: BAL
};

var DCCore = {
  VERSION: VERSION, DEFS: DEFS,
  create: create, load: load, save: save, tick: tick, applyOffline: applyOffline, drainEvents: drainEvents,
  actions: actions, view: view, format: format, formatTime: formatTime, campTier: campTier,
  // internal, for the tests and the bot only (not a stable API): the analytic model's pieces
  _analytic: { estimate: estimate, skillAverages: skillAverages, stats: stats, mexp: mexp, monHp: monHp, monDmg: monDmg, monDef: monDef }
};
if (typeof globalThis !== 'undefined') globalThis.DCCore = DCCore;
if (typeof module !== 'undefined' && module.exports) module.exports = DCCore;
})();
