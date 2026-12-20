/* Depthcrawl Heroes - src/ai.js : the computer players (no DOM, no THREE).
   Battle AI: DH.ai.battleAction(b) -> one action for the active stack (B.aiAct calls it).
   Map AI:    DH.ai.playTurn(st) plays the current AI player's whole day (battles by quick combat), then the caller
              calls DH.rules.endTurn(st). DH.ai.turnSteps(st) is the same as a generator that yields after every
              hero move, so the UI can show the moves and fight a battle against a human itself (see README). */
(function (root) {
  'use strict';
  var DH = root.DH || (root.DH = {});
  if (typeof module === 'object' && module.exports && !DH.battle) require('./battle.js');
  if (DH.ai) { if (typeof module === 'object' && module.exports) module.exports = DH; return; }
  var D = DH.data, R = DH.rules, B = DH.battle;

  // =================================================================== battle AI
  function perCreatureValue(s) { return D.unitValue(s.unit); }
  // gold value of the creatures `dmg` damage would kill (fractions count)
  function killValue(t, dmg) {
    var hpTot = B.totalHp(t); if (hpTot <= 0) return 0;
    return Math.min(dmg, hpTot) / D.UNITS[t.unit].hp * perCreatureValue(t);
  }
  function stackValue(t) { return B.totalHp(t) / D.UNITS[t.unit].hp * perCreatureValue(t); }
  // a rough measure of how much harm a stack does in a turn (in gold value of our creatures it kills)
  function threat(b, t, foes) {
    var best = 0;
    foes.forEach(function (f) { best = Math.max(best, killValue(f, B.expectedDamage(b, t, f, { ranged: B.has(t, 'ranged') && !B.enemyAdjacent(b, t) }))); });
    return best;
  }
  function alive(b, side) { return b.stacks.filter(function (s) { return s.alive && s.side === side; }); }

  function chooseSpell(b, s) {
    var sd = b.sides[s.side], h = sd.hero;
    if (!h || sd.cast) return null;
    var foes = alive(b, 1 - s.side), friends = alive(b, s.side), best = null, bestScore = 0;
    function consider(score, action) { if (score > bestScore) { bestScore = score; best = action; } }
    h.spells.forEach(function (k) {
      var sp = D.SPELLS[k]; if (!sp || h.mana < sp.mana) return;
      var amt = B.spellAmount(sp, h);
      if (sp.kind === 'damage') foes.forEach(function (t) { consider(killValue(t, amt), { type: 'cast', spell: k, target: t.id }); });
      else if (sp.kind === 'area') {
        b.stacks.forEach(function (c) {
          if (!c.alive) return;
          var sc = 0;
          [c.hex].concat(B.neighbors(c.hex)).forEach(function (hx) { var o = B.stackAt(b, hx); if (o) sc += (o.side === s.side ? -1.5 : 1) * killValue(o, amt); });
          consider(sc, { type: 'cast', spell: k, target: c.hex });
        });
      } else if (sp.kind === 'heal') friends.forEach(function (t) {
        if (B.has(t, 'undead')) return;
        var lost = t.startCount * D.UNITS[t.unit].hp - B.totalHp(t);
        consider(Math.min(lost, amt) / D.UNITS[t.unit].hp * perCreatureValue(t), { type: 'cast', spell: k, target: t.id });
      });
      else if (sp.kind === 'buff') friends.forEach(function (t) {
        if (t.buffs.some(function (f) { return f.spell === k; })) return;
        if (sp.stat === 'spd' && B.has(t, 'ranged')) return;
        consider(stackValue(t) * 0.12, { type: 'cast', spell: k, target: t.id });
      });
      else if (sp.kind === 'debuff') foes.forEach(function (t) {
        if (B.has(t, 'undead') || B.has(t, 'ranged') || t.buffs.some(function (f) { return f.spell === k; })) return;
        consider(stackValue(t) * 0.12, { type: 'cast', spell: k, target: t.id });
      });
      else if (sp.kind === 'summon') consider(Math.round(amt) * D.unitValue(sp.unit) * 0.8, { type: 'cast', spell: k, target: null });
    });
    return bestScore > 40 ? best : null;
  }

  /* the AI's choice for the active stack: a hero spell first (once a round), then shoot / attack / move / wait */
  function battleAction(b) {
    var s = B.stack(b, b.active); if (!s) return { type: 'defend' };
    var sp = chooseSpell(b, s); if (sp) return sp;
    var foes = alive(b, 1 - s.side), friends = alive(b, s.side);
    if (!foes.length) return { type: 'defend' };
    var reach = B.reachMap(b, s.id);
    // shooters: shoot while free, step away when caught
    if (B.has(s, 'ranged')) {
      if (B.canShoot(b, s.id)) {
        var bt = null, bs = -1;
        foes.forEach(function (t) {
          var sc = killValue(t, B.expectedDamage(b, s, t, { ranged: true })) + 0.3 * threat(b, t, friends);
          if (sc > bs) { bs = sc; bt = t; }
        });
        return { type: 'shoot', target: bt.id };
      }
      var away = null, ad = -1;
      Object.keys(reach).forEach(function (k) {
        var hx = +k; if (hx === s.hex) return;
        var adj = B.neighbors(hx).some(function (n) { var o = B.stackAt(b, n); return o && o.side !== s.side && o !== s; });
        if (adj) return;
        var md = Math.min.apply(null, foes.map(function (t) { return B.dist(hx, t.hex); }));
        if (md > ad) { ad = md; away = hx; }
      });
      if (away != null) return { type: 'move', to: away };
    }
    // melee: the best target in reach, by value killed minus the expected retaliation
    var best = null, bestScore = -Infinity;
    foes.forEach(function (t) {
      var hx = B.attackHexes(b, s.id, t.id, { dist: reach }); if (!hx.length) return;
      var dmg = B.expectedDamage(b, s, t), kv = killValue(t, dmg), loss = 0;
      var left = Math.max(0, B.totalHp(t) - dmg / (B.has(s, 'doubleStrike') ? 2 : 1));
      if (left > 0 && t.retaliations > 0 && !B.has(s, 'noRetaliation')) {
        var ratio = left / B.totalHp(t);
        loss = killValue(s, B.expectedDamage(b, t, s) / (B.has(t, 'doubleStrike') ? 2 : 1) * ratio);
      }
      var sc = kv - 0.6 * loss + 0.25 * threat(b, t, friends) + (B.has(t, 'ranged') ? 0.2 * stackValue(t) : 0);
      // prefer an attack hex touching fewer other foes
      var from = hx[0], fewest = 99;
      hx.slice(0, 6).forEach(function (h) {
        var n = B.neighbors(h).filter(function (x) { var o = B.stackAt(b, x); return o && o.side !== s.side && o !== t; }).length;
        if (n < fewest) { fewest = n; from = h; }
      });
      if (sc > bestScore) { bestScore = sc; best = { type: 'attack', target: t.id, from: from }; }
    });
    if (best) return best;
    // nothing in reach: let the enemy come (once a round) if it still has to move, else advance on the best target
    var foesToAct = foes.some(function (t) { return !t.acted && !B.has(t, 'ranged'); });
    var weHaveShooters = friends.some(function (f) { return f !== s && B.has(f, 'ranged'); });
    var theyHaveShooters = foes.some(function (f) { return B.has(f, 'ranged'); });
    if (!s.waited && foesToAct && !theyHaveShooters) return { type: 'wait' };
    if (weHaveShooters && !theyHaveShooters && b.round < 8) return { type: 'defend' };   // let our shooters work
    var goal = null, gs = -Infinity;
    foes.forEach(function (t) { var sc = stackValue(t) / (B.dist(s.hex, t.hex) + 2) * (B.has(t, 'ranged') ? 1.5 : 1); if (sc > gs) { gs = sc; goal = t; } });
    // advance, but in the first two rounds not into a hex the enemy can strike first: stop just outside its reach
    // (a slower stack that would be reached anyway braces itself). Under fire, or from round 3, it closes in.
    var careful = !theyHaveShooters && b.round < 3;
    function struck(hx) { return foes.some(function (t) { return B.dist(t.hex, hx) <= B.speed(b, t) + 1; }); }
    var to = null, td = B.dist(s.hex, goal.hex);
    Object.keys(reach).forEach(function (k) {
      var hx = +k, d = B.dist(hx, goal.hex);
      if (careful && hx !== s.hex && struck(hx)) return;
      if (d < td || (d === td && to != null && reach[hx] < reach[to])) { td = d; to = hx; }
    });
    if (to == null || to === s.hex) return { type: 'defend' };
    return { type: 'move', to: to };
  }

  // =================================================================== adventure-map AI
  var BUILD_PLAN = ['dw2', 'dw3', 'hall2', 'dw4', 'mage1', 'market', 'dw5', 'hall3', 'dw6', 'dw7', 'walls', 'mage2', 'mage3'];
  function buildOrder(p) {
    var plan = BUILD_PLAN.slice();
    function moveUp(k, to) { var i = plan.indexOf(k); if (i > to) { plan.splice(i, 1); plan.splice(to, 0, k); } }
    if (p.ai.economy >= 0.7) moveUp('hall2', 1);
    if (p.ai.magic >= 0.7) moveUp('mage1', 3);
    return plan;
  }

  function aggressionNeed(st, p) {
    // how much stronger than the target the hero wants to be; it gets bolder as the weeks go by
    return Math.max(0.95, 1.55 - 0.6 * p.ai.aggression - st.day / 120);
  }

  function manageTown(st, t, p, ev) {
    if (!R.heroesOf(st, p.id).length && t.built.indexOf('tavern') >= 0 && !R.heroAt(st, t.x, t.y)) {
      var h0 = R.hireHero(st, t.id); if (h0.ok) ev.push.apply(ev, h0.events);
    }
    // build: the first affordable of the next few planned buildings; buy a missing resource if rich
    var df = R.diff(st), vsHuman = R.hasHuman(st);
    var plan = buildOrder(p).filter(function (k) { return t.built.indexOf(k) < 0; });
    if (vsHuman && df.aiBuildRest && st.day % df.aiBuildRest === 0) plan = [];   // an easy rival's day off
    for (var i = 0; i < Math.min(4, plan.length) && !t.builtToday; i++) {
      var c = R.canBuild(st, t.id, plan[i]);
      if (c.ok) { var r = R.build(st, t.id, plan[i]); if (r.ok) ev.push.apply(ev, r.events); break; }
      if (c.reason === 'not enough resources' && i === 0 && R.hasMarket(st, p.id)) {
        var cost = D.BUILDINGS[plan[i]].cost;
        ['wood', 'ore', 'crystal'].forEach(function (res) {
          var miss = (cost[res] || 0) - p.res[res];
          if (miss > 0 && p.res.gold - miss * D.MARKET.buy[res] > (cost.gold || 0) + 1000) R.trade(st, 'gold', res, miss * D.MARKET.buy[res]);
        });
        c = R.canBuild(st, t.id, plan[i]);
        if (c.ok) { var r2 = R.build(st, t.id, plan[i]); if (r2.ok) ev.push.apply(ev, r2.events); break; }
      }
    }
    // hire a hero when there are few
    var nh = R.heroesOf(st, p.id).length;
    var want = nh === 0 ? 1 : Math.min(vsHuman ? df.aiHeroes : 3, st.day > 21 ? 3 : st.day > 4 ? 2 : 1);
    if (nh < want && p.res.gold >= D.HERO_COST + (nh ? 3000 : 0) && t.built.indexOf('tavern') >= 0 && !R.heroAt(st, t.x, t.y)) {
      var hr = R.hireHero(st, t.id); if (hr.ok) ev.push.apply(ev, hr.events);
    }
    // recruit: highest tier first, keeping a reserve
    var reserve = Math.min(0.6, p.ai.reserve + (vsHuman ? df.aiReserve : 0)) * p.res.gold;
    R.recruitable(st, t.id).sort(function (a, b) { return b.tier - a.tier; }).forEach(function (row) {
      var u = D.UNITS[row.unit], n = row.max;
      if (u.cost.gold) n = Math.min(n, Math.floor((p.res.gold - reserve) / u.cost.gold));
      if (n > 0) R.recruit(st, t.id, row.unit, n);
    });
    // a visiting hero takes the garrison, but leaves enough behind to beat an enemy hero close enough to strike
    var h = R.heroAt(st, t.x, t.y);
    // ... and only the player's strongest hero musters the town's troops (from MUSTER_DAY on): the others scout,
    // flag and fetch with what they have, so the main army grows instead of three small ones
    var main = h && h.owner === p.id && !R.heroesOf(st, p.id).some(function (o) { return o !== h && R.armyStrength(o.army, o) > R.armyStrength(h.army, h); });
    if (h && h.owner === p.id && (main || st.day < MUSTER_DAY)) {
      var need = 1.3 * threatStrength(st, t, p.id), garStr = R.armyStrength(t.garrison, null);
      var order = [0, 1, 2, 3, 4, 5, 6].filter(function (i) { return t.garrison[i]; })
        .sort(function (a, b) { return t.garrison[b].count * D.unitValue(t.garrison[b].unit) - t.garrison[a].count * D.unitValue(t.garrison[a].unit); });
      order.forEach(function (s) {
        var g = t.garrison[s]; if (!g) return;
        var left = t.garrison.map(function (x, i) { return i === s ? null : x; });
        if (garStr >= need && R.armyStrength(left, null) < need) return;   // this stack holds the town
        var to = -1, k;
        for (k = 0; k < 7; k++) if (h.army[k] && h.army[k].unit === g.unit) { to = k; break; }
        if (to < 0) for (k = 0; k < 7; k++) if (!h.army[k]) { to = k; break; }
        if (to < 0) {
          // swap out the weakest stack of the hero if this one is worth more
          var weakest = -1, wv = Infinity;
          for (k = 0; k < 7; k++) { var v = h.army[k].count * D.unitValue(h.army[k].unit); if (v < wv) { wv = v; weakest = k; } }
          if (g.count * D.unitValue(g.unit) > wv) to = weakest; else return;
        }
        R.moveTroops(st, { town: t.id }, s, { hero: h.id }, to);
      });
    }
  }

  // the strength of the strongest enemy hero close enough to strike at the town (0 if none)
  function threatStrength(st, t, pid) {
    var m = 0;
    st.heroes.forEach(function (e) {
      if (e.owner !== pid && Math.max(Math.abs(e.x - t.x), Math.abs(e.y - t.y)) <= THREAT_RANGE) m = Math.max(m, R.armyStrength(e.army, e));
    });
    return m;
  }
  var THREAT_RANGE = 22;   // about a day and a half on roads
  var DRIVE_OFF = 8;       // an enemy hero this close to a town of ours may be attacked even in the peaceful weeks
  var CALM_DAYS = 28;      // after the peace the AI still asks for a bigger edge against players, fading over these days
  var MUSTER_DAY = 15;     // from this day only a player's strongest hero takes the troops waiting in its towns
  function enemyHeroes(st, pid) { return st.heroes.filter(function (h) { return h.owner !== pid; }); }
  function townDefenders(st, t) { return R.townDefenders(st, t); }
  // play the fight out on copies (three seeds that do not touch the game's RNG): { win, loss: fraction of our value lost }
  function simulate(st, h, def, key) {
    var myVal = Math.max(1, R.armyValue(h.army)), worst = { win: true, loss: 0 };
    for (var k = 0; k < 3; k++) {
      var b = B.create({ seed: (st.day * 7919 + h.id * 104729 + key * 31 + k * 977) | 0,
        attacker: { army: h.army, hero: h, ai: true }, defender: { army: def.army, hero: def.hero, ai: true } });
      var r = B.quick(b), lost = 0;
      r.sides[0].losses.forEach(function (l) { lost += l.count * D.unitValue(l.unit); });
      if (r.winner !== 0) return { win: false, loss: 1 };
      worst.loss = Math.max(worst.loss, lost / myVal);
    }
    return worst;
  }
  function townDefense(st, t) { var d = R.townDefenders(st, t); return R.armyStrength(d.army, d.hero); }

  // value and strength of what stands on a tile, for hero h
  function targetInfo(st, h, p, x, y) {
    var o = R.objAt(st, x, y), eh = R.heroAt(st, x, y);
    if (o && o.type === 'town') {
      if (o.owner === h.owner) return null;
      // a town is worth its buildings, the army that falls with it, and more when it is its owner's last
      var tdef = townDefenders(st, o), tv = 8000 + (o.owner == null ? 0 : 3000);
      o.built.forEach(function (k) { tv += (D.BUILDINGS[k].cost.gold || 0) * 0.5; });
      if (o.owner != null && R.towns(st, o.owner).length === 1) tv += 5000;
      return { value: tv + R.armyValue(tdef.army) * 0.4, str: R.armyStrength(tdef.army, tdef.hero), kind: 'town', def: tdef, owner: o.owner };
    }
    if (eh) { if (eh.owner === h.owner) return null; return { value: 2500 + R.armyValue(eh.army) * 0.7, str: R.armyStrength(eh.army, eh), kind: 'hero', def: { army: eh.army, hero: eh }, owner: eh.owner }; }
    if (!o) return null;
    var v = 0, str = 0;
    if (o.type === 'pile') v = o.amount * D.RES_VALUE[o.res];
    else if (o.type === 'chest') v = o.gold ? o.gold : o.xp * 1.2;
    else if (o.type === 'mine') { if (o.owner === h.owner) return null; v = D.MINES[o.res].daily * D.RES_VALUE[D.MINES[o.res].res] * 6 + (o.owner != null ? 1500 : 0); }
    var def = null;
    if (o.type === 'neutral') { v = R.armyValue(o.army) * 0.25; str = R.armyStrength(o.army, null); def = { army: o.army, hero: null }; }
    if (o.guard && R.armyStacks(o.guard).length) { str = R.armyStrength(o.guard, null); v += R.armyValue(o.guard) * 0.15; def = { army: o.guard, hero: null }; }
    return { value: v, str: str, kind: o.type, def: def };
  }

  function chooseTarget(st, h, p) {
    var ex = R.explore(st, h.id), w = st.map.w, myStr = R.armyStrength(h.army, h), need = aggressionNeed(st, p);
    var myVal = R.armyValue(h.army), foes = enemyHeroes(st, p.id);
    var best = null, bestScore = 0, bonus = {}, df = R.diff(st);
    // enemy heroes in the field threatening our towns: a much stronger hero goes after them, a weaker one goes home
    var homeThreat = {};
    R.towns(st, p.id).forEach(function (t) {
      var def = townDefense(st, t);
      foes.forEach(function (f) {
        if (Math.max(Math.abs(f.x - t.x), Math.abs(f.y - t.y)) > THREAT_RANGE) return;
        var ft = R.townOfHero(st, f); if (ft && ft.owner === f.owner) return;   // at home: no threat yet
        var fs = R.armyStrength(f.army, f); if (fs <= def) return;
        if (myStr > fs * 1.5 && Math.max(Math.abs(f.x - t.x), Math.abs(f.y - t.y)) <= DRIVE_OFF) bonus[f.y * w + f.x] = 12000; else homeThreat[t.id] = 12000;
      });
    });
    function consider(x, y, info) {
      var i = y * w + x, cost = ex.cost[i];
      if (!(cost < Infinity) || i === ex.start) return;
      var vsPlayer = info.kind === 'town' || info.kind === 'hero', early = 0, human = false;
      if (vsPlayer) {
        // the first weeks are for building up: no attacks on other players' towns, nor on their heroes unless one
        // has come close to a town of ours. After that the AI stays careful for a while longer (early).
        human = info.owner != null && st.players[info.owner].human;
        if (st.day <= (info.kind === 'town' ? df.townPeace : df.heroPeace) && !bonus[i]) return;
        if (info.kind === 'town' && st.day <= df.townPeace) return;
        early = Math.max(0, Math.min(1, (df.townPeace + CALM_DAYS - st.day) / CALM_DAYS));
        if (human && !bonus[i]) {
          if (myStr < info.str * df.edge) return;                                    // wants a clear edge
          if (p.raidDay != null && st.day - p.raidDay < df.raidGap) return;        // one raid at a time
        }
      }
      if (bonus[i]) info = { value: info.value + bonus[i], str: info.str, kind: info.kind, def: info.def, owner: info.owner };
      if (info.str > 0 && myStr < info.str * 0.7 * (need + early)) return;   // clearly too strong
      var days = cost <= h.mp ? 0 : 1 + Math.ceil((cost - h.mp) / h.mpMax);
      if (days > (vsPlayer ? 9 : 6)) return;
      var loss = info.str > 0 ? Math.min(1, Math.pow(info.str / Math.max(1, myStr), 2)) * myVal * 0.6 : 0;
      var sc = (info.value - loss) / Math.pow(days + 1, 1.3);
      // stay clear of stronger enemy heroes
      for (var k = 0; k < foes.length; k++) {
        var f = foes[k];
        if (f.x === x && f.y === y) continue;
        if (Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) <= 5 && R.armyStrength(f.army, f) > myStr * 0.9) { sc *= 0.25; break; }
      }
      if (sc > 0) cands.push({ x: x, y: y, i: i, kind: info.kind, score: sc, info: info, days: days, early: early, human: human });
    }
    var cands = [];
    st.objects.forEach(function (o) { var info = targetInfo(st, h, p, o.x, o.y); if (info) consider(o.x, o.y, info); });
    foes.forEach(function (f) { if (!R.objAt(st, f.x, f.y)) { var info = targetInfo(st, h, p, f.x, f.y); if (info) consider(f.x, f.y, info); } });
    // home: to defend a threatened town, or to pick up new troops
    R.towns(st, p.id).forEach(function (t) {
      if (t.x === h.x && t.y === h.y) return;
      var v = R.armyValue(t.garrison) * 0.8 + (homeThreat[t.id] || 0);
      if (R.heroAt(st, t.x, t.y)) return;
      if (v > 0) consider(t.x, t.y, { value: v, str: 0, kind: 'home' });
    });
    // the best candidate whose fight (if any) the simulation says we win at an acceptable cost
    cands.sort(function (a, b) { return b.score - a.score; });
    var sims = 0;
    for (var c = 0; c < cands.length && !best; c++) {
      var cd = cands[c];
      if (cd.info.str > 0 && cd.info.def) {
        if (sims++ >= 6) continue;
        var sim = simulate(st, h, cd.info.def, cd.i);
        var allow = Math.min(0.5, 0.25 + 0.3 * p.ai.aggression + (cd.kind === 'town' || cd.kind === 'hero' ? 0.15 - cd.early * 0.3 : 0));
        if (cd.human) allow *= df.loss;
        if (!sim.win || sim.loss > allow) continue;
        cd.score = (cd.info.value - sim.loss * myVal) / Math.pow(cd.days + 1, 1.3);
        if (cd.score <= 0) continue;
      }
      best = cd;
    }
    if (best) best.chain = R.chainTo(ex, best.i);
    return best;
  }

  function levelUps(st, h) {
    var w = D.FACTIONS[h.faction].levelWeights;
    while (h.levelUps.length) {
      var c = h.levelUps[0].choices;
      R.chooseLevel(st, h.id, w[R.STATS.indexOf(c[1])] > w[R.STATS.indexOf(c[0])] ? 1 : 0);
    }
  }

  function humanInvolved(st) {
    var pd = st.pending; if (!pd) return false;
    var t = pd.target != null ? R.hero(st, pd.target) : null, o = pd.obj != null ? R.obj(st, pd.obj) : null;
    if (t && st.players[t.owner].human) return true;
    if (o && o.type === 'town' && o.owner != null && st.players[o.owner].human) return true;
    return false;
  }

  /* DH.ai.turnSteps(st): a generator over the current AI player's turn. Each yield is
     { events, battle: bool } - battle:true means st.pending is a battle against a human: the caller may fight it
     (R.startBattle / R.resolveBattle) before calling next(); if st.pending is still set then, it is quick-resolved.
     It does not end the turn: call R.endTurn(st) after it is done. */
  function* turnSteps(st) {
    var p = st.players[st.current];
    if (!p || !p.alive || st.over) return;
    var ev = [];
    R.towns(st, p.id).forEach(function (t) { manageTown(st, t, p, ev); });
    yield { events: ev, battle: false };
    var done = {};
    for (var round = 0; round < 40 && !st.over; round++) {
      var hs = R.heroesOf(st, p.id).filter(function (h) { return !done[h.id]; });
      if (!hs.length) break;
      var h = hs[0];
      levelUps(st, h);
      var moved = false;
      for (var m = 0; m < 10 && !st.over && R.hero(st, h.id); m++) {
        var tgt = chooseTarget(st, h, p);
        if (!tgt || !tgt.chain || !tgt.chain.length) break;
        var before = h.mp, bx = h.x, by = h.y;
        var path = R.pathInfo(st, h, tgt.chain);
        var r = R.moveHero(st, h.id, tgt.x, tgt.y, path);
        var out = r.events.slice();
        if (st.pending) {
          var human = humanInvolved(st);
          if (human) p.raidDay = st.day;
          if (human) { yield { events: out, battle: true }; out = []; }
          if (st.pending) out = out.concat(R.quickBattle(st));
        }
        if (R.hero(st, h.id)) {
          levelUps(st, h);
          var town = R.townOfHero(st, h); if (town && town.owner === p.id) manageTown(st, town, p, out);
        }
        yield { events: out, battle: false };
        moved = true;
        if (!R.hero(st, h.id) || (h.mp === before && h.x === bx && h.y === by) || r.error) break;
        if (!r.battle && !r.arrived) break;   // ran out of movement on the way
      }
      done[h.id] = true;
    }
    var ev2 = [];
    R.towns(st, p.id).forEach(function (t) { manageTown(st, t, p, ev2); });
    yield { events: ev2, battle: false };
  }

  /* DH.ai.playTurn(st) -> events: plays the current AI player's whole turn (every battle by quick combat). The
     caller then calls R.endTurn(st). */
  function playTurn(st) {
    var all = [], it = turnSteps(st), n;
    while (!(n = it.next()).done) all.push.apply(all, n.value.events);
    return all;
  }

  DH.ai = { battleAction: battleAction, chooseSpell: chooseSpell, playTurn: playTurn, turnSteps: turnSteps,
    chooseTarget: chooseTarget, manageTown: manageTown, killValue: killValue };
  if (typeof module === 'object' && module.exports) module.exports = DH;
})(typeof window !== 'undefined' ? window : globalThis);
