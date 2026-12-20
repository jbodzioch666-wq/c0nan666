/* Depthcrawl Heroes - src/battle.js : the tactical hex battle engine (no DOM, no THREE).

   GRID  W x H = 15 x 11 hexes, "odd-r" offset coordinates: column c 0..14, row r 0..10, odd rows are shifted half a
         hex to the right. A hex is passed around as its index i = r * 15 + c (B.hexCR(i) -> {c, r}). The attacker
         (side 0) deploys in column 0 and faces +c, the defender (side 1) in column 14.
   FLOW  var b = B.create({...});   b.startEvents = the events up to the first turn; b.active = the stack to act.
         Then repeatedly: var events = B.act(b, action)   (or B.aiAct(b) for an AI-controlled side), and play the
         events back in order. Every action ends with a {type:'turn'} event for the next stack, or {type:'end'}.
         B.quick(b) plays the whole battle with the AI on both sides and returns B.result(b).
   All state is plain JSON (b.rng is the battle's own seeded RNG state), so a battle can be saved mid-way.
   See src/README.md for the event types and their fields. */
(function (root) {
  'use strict';
  var DH = root.DH || (root.DH = {});
  if (typeof module === 'object' && module.exports && !DH.util) require('./rules.js');
  if (DH.battle) { if (typeof module === 'object' && module.exports) module.exports = DH; return; }
  var D = DH.data, U = DH.util;

  var W = 15, H = 11, MAX_ROUNDS = 50, LONG_RANGE = 10;

  // ------------------------------------------------------------------ hex geometry (odd-r offset)
  function idx(c, r) { return (c < 0 || r < 0 || c >= W || r >= H) ? -1 : r * W + c; }
  function hexCR(i) { return { c: i % W, r: (i / W) | 0 }; }
  function cube(i) { var c = i % W, r = (i / W) | 0, x = c - ((r - (r & 1)) >> 1); return [x, -x - r, r]; }
  function fromCube(x, z) { var r = z, c = x + ((r - (r & 1)) >> 1); return idx(c, r); }
  function dist(a, b) {
    var p = cube(a), q = cube(b);
    return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]));
  }
  var NB_EVEN = [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  var NB_ODD = [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]];
  function neighbors(i) {
    var c = i % W, r = (i / W) | 0, d = (r & 1) ? NB_ODD : NB_EVEN, out = [];
    for (var k = 0; k < 6; k++) { var j = idx(c + d[k][0], r + d[k][1]); if (j >= 0) out.push(j); }
    return out;
  }
  // the hex beyond `target` seen from `from` (for breath), or -1
  function behind(from, target) {
    var p = cube(from), q = cube(target);
    var r = 2 * q[2] - p[2]; if (r < 0 || r >= H) return -1;
    return fromCube(2 * q[0] - p[0], r);
  }

  // ------------------------------------------------------------------ helpers
  function unitOf(s) { return D.UNITS[s.unit]; }
  function has(s, ab) { return unitOf(s).abilities.indexOf(ab) >= 0; }
  function stackById(b, id) { for (var i = 0; i < b.stacks.length; i++) if (b.stacks[i].id === id) return b.stacks[i]; return null; }
  function stackAt(b, hex) {
    for (var i = 0; i < b.stacks.length; i++) { var s = b.stacks[i]; if (s.alive && s.hex === hex) return s; }
    return null;
  }
  function buffSum(s, stat) { var v = 0; for (var i = 0; i < s.buffs.length; i++) if (s.buffs[i].stat === stat) v += s.buffs[i].amount; return v; }
  function hero(b, side) { return b.sides[side].hero; }
  function speed(b, s) { return Math.max(1, unitOf(s).spd + buffSum(s, 'spd')); }
  function attackOf(b, s) { var h = hero(b, s.side); return unitOf(s).atk + (h ? h.atk : 0) + buffSum(s, 'atk'); }
  function defenseOf(b, s) {
    var h = hero(b, s.side), d = unitOf(s).def + (h ? h.def : 0) + buffSum(s, 'def');
    if (s.defending) d += Math.max(1, Math.ceil(d * 0.25));
    return d;
  }
  function totalHp(s) { return s.alive ? (s.count - 1) * unitOf(s).hp + s.hp : 0; }
  function enemyAdjacent(b, s) {
    var nb = neighbors(s.hex);
    for (var i = 0; i < nb.length; i++) { var o = stackAt(b, nb[i]); if (o && o.side !== s.side) return true; }
    return false;
  }
  function blocked(b, hex) { return b.obstacles.indexOf(hex) >= 0 || !!stackAt(b, hex); }

  // the genre's attack/defense factor: +5% per point of attack over defense (max +300%), -2.5% per point of
  // defense over attack (max -70%)
  function damageFactor(atk, def) {
    if (atk >= def) return Math.min(4, 1 + 0.05 * (atk - def));
    return Math.max(0.3, 1 - 0.025 * (def - atk));
  }

  // ------------------------------------------------------------------ creation
  function rowsFor(n) { var out = []; for (var i = 0; i < n; i++) out.push(Math.round((i + 0.5) * H / n - 0.5)); return out; }

  function heroCopy(h) {
    if (!h) return null;
    return { name: h.name || 'Hero', cls: h.cls || null, atk: h.atk || 0, def: h.def || 0, pow: h.pow || 0,
      kno: h.kno || 0, mana: h.mana || 0, spells: (h.spells || []).slice(), id: h.id != null ? h.id : null };
  }

  /* B.create(opts) -> battle
     opts = { attacker: side, defender: side, seed: number, obstacles: true (random, default) | false | [hex...] }
     side = { army: [{unit, count} | null, ... up to 7 slots], hero: {name, atk, def, pow, kno, mana, spells:[keys]}
              | null, owner: player id | null, ai: bool (controlled by B.aiAct), name } */
  function create(opts) {
    var b = { w: W, h: H, seed: opts.seed >>> 0, rng: (opts.seed | 0) ^ 0x5bd1e995, round: 0, sides: [], stacks: [],
      obstacles: [], queue: [], waitQ: [], active: null, over: false, winner: null, nextId: 1, startEvents: [],
      maxRounds: opts.maxRounds || MAX_ROUNDS };
    [opts.attacker, opts.defender].forEach(function (sd, side) {
      sd = sd || { army: [] };
      b.sides.push({ name: sd.name || (side ? 'Defender' : 'Attacker'), owner: sd.owner != null ? sd.owner : null,
        hero: heroCopy(sd.hero), ai: !!sd.ai, cast: false });
      var slots = [];
      (sd.army || []).forEach(function (st, slot) { if (st && st.count > 0 && D.UNITS[st.unit]) slots.push(slot); });
      var rows = rowsFor(slots.length), col = side ? W - 1 : 0;
      slots.forEach(function (slot, k) {
        var st = sd.army[slot], u = D.UNITS[st.unit];
        b.stacks.push({ id: b.nextId++, side: side, unit: st.unit, count: st.count, startCount: st.count, hp: u.hp,
          hex: idx(col, rows[k]), slot: slot, summoned: false, alive: true, retaliations: 1, waited: false,
          acted: false, defending: false, buffs: [] });
      });
    });
    if (Array.isArray(opts.obstacles)) b.obstacles = opts.obstacles.slice();
    else if (opts.obstacles !== false) {
      var n = U.randInt(b, 2, 6), tries = 0;
      while (b.obstacles.length < n && tries++ < 100) {
        var h = idx(U.randInt(b, 3, W - 4), U.randInt(b, 0, H - 1));
        if (b.obstacles.indexOf(h) < 0) b.obstacles.push(h);
      }
    }
    b.sides.forEach(function (sd, side) { sd.startValue = sideValue(b, side); sd.morale = sideMorale(b, side); });
    checkEnd(b, b.startEvents);
    if (!b.over) nextTurn(b, b.startEvents);
    return b;
  }

  // morale of a side's living stacks: +1 when the whole army is of one faction, -1 with three or more factions,
  // -1 more when the living march beside undead. Undead stacks always have 0 (immune).
  function sideMorale(b, side) {
    var facs = {}, nf = 0, und = false, liv = false;
    b.stacks.forEach(function (s) {
      if (s.side !== side) return;
      var f = unitOf(s).faction || 'none'; if (!facs[f]) { facs[f] = 1; nf++; }
      if (has(s, 'undead')) und = true; else liv = true;
    });
    var m = nf <= 1 ? 1 : nf >= 3 ? -1 : 0;
    if (und && liv) m -= 1;
    return m;
  }
  function moraleOf(b, s) { return has(s, 'undead') || s.summoned ? 0 : (b.sides[s.side].morale || 0); }
  var MORALE_CHANCE = 0.1, LUCK_CHANCE = 1 / 10, DRAIN_RATE = 0.5;

  function sideValue(b, side) {
    var v = 0;
    b.stacks.forEach(function (s) {
      if (s.alive && s.side === side) v += D.unitPower(s.unit) * totalHp(s) / unitOf(s).hp;
    });
    return v;
  }

  // ------------------------------------------------------------------ turn order
  function startRound(b, ev) {
    b.round++;
    b.stacks.forEach(function (s) {
      if (!s.alive) return;
      s.retaliations = 1; s.waited = false; s.acted = false; s.rallied = false;
      if (b.round > 1) s.buffs = s.buffs.filter(function (f) { return --f.rounds > 0; });
    });
    b.sides.forEach(function (sd) { sd.cast = false; });
    var alive = b.stacks.filter(function (s) { return s.alive; });
    alive.sort(function (p, q) { return speed(b, q) - speed(b, p) || p.side - q.side || p.id - q.id; });
    b.queue = alive.map(function (s) { return s.id; });
    b.waitQ = [];
    ev.push({ type: 'round', round: b.round });
  }

  function nextTurn(b, ev) {
    for (var guard = 0; guard < 4; guard++) {  // a faltering stack does not use up the guard
      var id = null;
      while (b.queue.length) { var q = stackById(b, b.queue.shift()); if (q && q.alive && !q.acted) { id = q.id; break; } }
      if (id == null) while (b.waitQ.length) { var w = stackById(b, b.waitQ.shift()); if (w && w.alive && !w.acted) { id = w.id; break; } }
      if (id != null) {
        var s = stackById(b, id);
        s.defending = false;
        var mo = moraleOf(b, s);
        if (mo < 0 && U.rand(b) < MORALE_CHANCE * -mo) {
          s.acted = true; ev.push({ type: 'morale', unit: id, good: false });
          guard--; continue;
        }
        b.active = id;
        ev.push({ type: 'turn', unit: id, round: b.round, side: s.side });
        if (has(s, 'regen') && s.hp < unitOf(s).hp) {
          var amt = unitOf(s).hp - s.hp; s.hp = unitOf(s).hp;
          ev.push({ type: 'heal', unit: id, amount: amt, revived: 0, count: s.count, hp: s.hp, source: 'regen' });
        }
        return;
      }
      if (b.round >= b.maxRounds) { finish(b, ev, sideValue(b, 0) > sideValue(b, 1) ? 0 : 1, 'rounds'); return; }
      startRound(b, ev);
    }
  }

  function checkEnd(b, ev) {
    if (b.over) return true;
    var a = b.stacks.some(function (s) { return s.alive && s.side === 0; });
    var d = b.stacks.some(function (s) { return s.alive && s.side === 1; });
    if (a && d) return false;
    finish(b, ev, a ? 0 : 1, 'destroyed');
    return true;
  }

  function finish(b, ev, winner, why) {
    b.over = true; b.winner = winner; b.active = null; b.endReason = why;
    ev.push({ type: 'end', winner: winner, reason: why, result: result(b) });
  }

  // ------------------------------------------------------------------ damage
  function applyDamage(b, s, dmg, ev, source, extra) {
    var before = totalHp(s), left = Math.max(0, before - dmg), hp = unitOf(s).hp, oldCount = s.count;
    if (left <= 0) { s.count = 0; s.hp = 0; s.alive = false; }
    else { s.count = Math.ceil(left / hp); s.hp = left - (s.count - 1) * hp; }
    var e = { type: 'damage', unit: s.id, dmg: dmg, killed: oldCount - s.count, count: s.count, hp: s.hp, source: source };
    if (extra) for (var k in extra) e[k] = extra[k];
    ev.push(e);
    if (!s.alive) ev.push({ type: 'death', unit: s.id });
    return Math.min(dmg, before);
  }

  function heal(b, s, amount, revive, ev, source) {
    if (!s.alive || amount <= 0) return 0;
    var hp = unitOf(s).hp, cur = totalHp(s), cap = revive ? s.startCount * hp : s.count * hp;
    var nw = Math.min(cap, cur + Math.floor(amount));
    if (nw <= cur) return 0;
    var oldCount = s.count;
    s.count = Math.ceil(nw / hp); s.hp = nw - (s.count - 1) * hp;
    ev.push({ type: 'heal', unit: s.id, amount: nw - cur, revived: s.count - oldCount, count: s.count, hp: s.hp, source: source });
    return nw - cur;
  }

  // raw damage of one strike (count x roll x factor x penalty); avg:true gives the expected value instead of a roll
  function rollDamage(b, att, def, opts) {
    var u = unitOf(att), roll = opts.avg ? (u.dmg[0] + u.dmg[1]) / 2 : U.randInt(b, u.dmg[0], u.dmg[1]);
    var f = damageFactor(attackOf(b, att), defenseOf(b, def));
    var dmg = att.count * roll * f * (opts.half ? 0.5 : 1);
    return opts.avg ? dmg : Math.max(1, Math.floor(dmg));
  }

  // one strike from att on def: damage, breath, life drain
  function strike(b, att, def, ev, opts) {
    var dmg = rollDamage(b, att, def, opts), extra = null;
    if (U.rand(b) < LUCK_CHANCE) { dmg *= 2; extra = { lucky: true }; }
    if (opts.half) (extra = extra || {}).half = true;
    var dealt = applyDamage(b, def, dmg, ev, att.id, extra);
    var drainable = has(def, 'undead') ? 0 : dealt;
    if (opts.melee && has(att, 'breath')) {
      var bh = behind(att.hex, def.hex), o = bh >= 0 ? stackAt(b, bh) : null;
      if (o && o !== att) applyDamage(b, o, rollDamage(b, att, o, opts), ev, att.id, { breath: true });
    }
    if (has(att, 'lifeDrain') && att.alive && drainable > 0) heal(b, att, drainable * DRAIN_RATE, true, ev, 'lifeDrain');
    return dealt;
  }

  function melee(b, att, def, ev, isRet) {
    var strikes = (!isRet && has(att, 'doubleStrike')) ? 2 : 1;
    var half = has(att, 'ranged');   // shooters fight at half strength in melee
    for (var k = 1; k <= strikes; k++) {
      if (!att.alive || !def.alive) break;
      ev.push({ type: isRet ? 'retaliate' : 'attack', unit: att.id, target: def.id, strike: k, from: att.hex, to: def.hex });
      strike(b, att, def, ev, { melee: true, half: half });
      if (!isRet && k === 1 && def.alive && att.alive && def.retaliations > 0 && !has(att, 'noRetaliation')) {
        def.retaliations--;
        melee(b, def, att, ev, true);
      }
    }
  }

  function shoot(b, att, def, ev) {
    var strikes = has(att, 'doubleStrike') ? 2 : 1, far = dist(att.hex, def.hex) > LONG_RANGE;
    for (var k = 1; k <= strikes; k++) {
      if (!att.alive || !def.alive) break;
      ev.push({ type: 'shoot', unit: att.id, target: def.id, strike: k, from: att.hex, to: def.hex, penalty: far });
      strike(b, att, def, ev, { melee: false, half: far });
    }
  }

  // ------------------------------------------------------------------ movement
  // {hex: distance} of every hex the stack can end its move on (its own hex included at 0), and prev links
  function reach(b, s) {
    var spd = speed(b, s), out = {}, prev = {};
    out[s.hex] = 0;
    if (has(s, 'flying')) {
      for (var i = 0; i < W * H; i++) {
        if (i === s.hex || blocked(b, i)) continue;
        var d = dist(s.hex, i); if (d <= spd) { out[i] = d; prev[i] = s.hex; }
      }
      return { dist: out, prev: prev, fly: true };
    }
    var frontier = [s.hex];
    for (var step = 1; step <= spd && frontier.length; step++) {
      var nf = [];
      for (var f = 0; f < frontier.length; f++) {
        var nb = neighbors(frontier[f]);
        for (var k = 0; k < nb.length; k++) {
          var n = nb[k];
          if (out[n] !== undefined || blocked(b, n)) continue;
          out[n] = step; prev[n] = frontier[f]; nf.push(n);
        }
      }
      frontier = nf;
    }
    return { dist: out, prev: prev, fly: false };
  }
  function pathTo(r, from, to) {
    if (r.fly) return to === from ? [from] : [from, to];
    var p = [to]; while (p[0] !== from) p.unshift(r.prev[p[0]]);
    return p;
  }
  function moveStack(b, s, to, ev) {
    if (to === s.hex) return;
    var r = reach(b, s);
    if (r.dist[to] === undefined) throw new Error('hex ' + to + ' is out of reach');
    var path = pathTo(r, s.hex, to);
    s.hex = to;
    ev.push({ type: 'move', unit: s.id, path: path, fly: r.fly });
  }

  // ------------------------------------------------------------------ queries for the UI and the AI
  function reachable(b, id) {
    var s = stackById(b, id); if (!s || !s.alive) return [];
    var r = reach(b, s); return Object.keys(r.dist).map(Number).filter(function (h) { return h !== s.hex; });
  }
  function reachMap(b, id) { var s = stackById(b, id); return s && s.alive ? reach(b, s).dist : {}; }
  function path(b, id, to) { var s = stackById(b, id), r = reach(b, s); return r.dist[to] === undefined ? null : pathTo(r, s.hex, to); }
  function canShoot(b, id) { var s = stackById(b, id); return !!s && s.alive && has(s, 'ranged') && !enemyAdjacent(b, s); }
  // hexes the stack can attack `targetId` from, nearest first (its own hex first if already adjacent)
  function attackHexes(b, id, targetId, r) {
    var s = stackById(b, id), t = stackById(b, targetId);
    if (!s || !t || !t.alive || t.side === s.side) return [];
    r = r || reach(b, s); var out = [];
    neighbors(t.hex).forEach(function (n) { if (r.dist[n] !== undefined) out.push(n); });
    out.sort(function (p, q) { return r.dist[p] - r.dist[q]; });
    return out;
  }
  /* every legal action of the active stack:
     { unit, move:[hex], attack:{targetId:[fromHex]}, shoot:[targetId], wait:bool, defend:true, spells:[keys] } */
  function actions(b) {
    var s = stackById(b, b.active); if (!s || b.over) return null;
    var r = reach(b, s);
    var out = { unit: s.id, move: Object.keys(r.dist).map(Number).filter(function (h) { return h !== s.hex; }),
      attack: {}, shoot: [], wait: !s.waited, defend: true, spells: [] };
    var shooter = canShoot(b, s.id);
    b.stacks.forEach(function (t) {
      if (!t.alive || t.side === s.side) return;
      var hx = attackHexes(b, s.id, t.id, r); if (hx.length) out.attack[t.id] = hx;
      if (shooter) out.shoot.push(t.id);
    });
    var sd = b.sides[s.side];
    if (sd.hero && !sd.cast) out.spells = sd.hero.spells.filter(function (k) { return D.SPELLS[k] && sd.hero.mana >= D.SPELLS[k].mana; });
    return out;
  }
  // expected damage (average roll) of att hitting def; opts.ranged: as a shot (else as a melee strike)
  function expectedDamage(b, att, def, opts) {
    opts = opts || {};
    var half = opts.ranged ? dist(opts.fromHex != null ? opts.fromHex : att.hex, def.hex) > LONG_RANGE : has(att, 'ranged');
    var d = rollDamage(b, att, def, { avg: true, half: half });
    return d * (has(att, 'doubleStrike') ? 2 : 1);
  }

  // ------------------------------------------------------------------ spells
  function spellAmount(sp, h) { return (sp.base || 0) + (sp.perPower || 0) * h.pow; }
  function canTarget(b, side, key, target) {
    var sp = D.SPELLS[key]; if (!sp) return false;
    if (sp.target === 'none') return true;
    if (sp.target === 'hex') return typeof target === 'number' && target >= 0 && target < W * H;
    var t = stackById(b, target); if (!t || !t.alive) return false;
    if (sp.target === 'enemy' && t.side === side) return false;
    if (sp.target === 'ally' && t.side !== side) return false;
    if ((key === 'heal' || key === 'slow') && has(t, 'undead')) return false;
    return true;
  }
  function cast(b, s, key, target, ev) {
    var sd = b.sides[s.side], h = sd.hero, sp = D.SPELLS[key];
    if (!h) throw new Error('no hero on this side');
    if (sd.cast) throw new Error('the hero has already cast a spell this round');
    if (!sp || h.spells.indexOf(key) < 0) throw new Error('unknown spell ' + key);
    if (h.mana < sp.mana) throw new Error('not enough mana');
    if (!canTarget(b, s.side, key, target)) throw new Error('bad target for ' + key);
    h.mana -= sp.mana; sd.cast = true;
    var amt = spellAmount(sp, h), rounds = Math.max(2, h.pow);
    ev.push({ type: 'spell', side: s.side, spell: key, target: target == null ? null : target, amount: amt });
    if (sp.kind === 'damage') applyDamage(b, stackById(b, target), amt, ev, 'spell', { spell: key });
    else if (sp.kind === 'area') {
      [target].concat(neighbors(target)).forEach(function (hx) {
        var o = stackAt(b, hx); if (o) applyDamage(b, o, amt, ev, 'spell', { spell: key });
      });
    } else if (sp.kind === 'heal') heal(b, stackById(b, target), amt, true, ev, 'spell');
    else if (sp.kind === 'buff' || sp.kind === 'debuff') {
      var t = stackById(b, target);
      t.buffs = t.buffs.filter(function (f) { return f.spell !== key; });
      t.buffs.push({ spell: key, stat: sp.stat, amount: sp.amount, rounds: rounds });
      ev.push({ type: 'buff', unit: t.id, spell: key, stat: sp.stat, amount: sp.amount, rounds: rounds });
    } else if (sp.kind === 'summon') {
      var col = s.side ? W - 2 : 1, best = -1, bd = 1e9, mid = idx(col, (H / 2) | 0);
      for (var i = 0; i < W * H; i++) if (!blocked(b, i)) { var d = dist(i, mid); if (d < bd) { bd = d; best = i; } }
      if (best >= 0) {
        var cnt = Math.max(1, Math.round(amt)), u = D.UNITS[sp.unit];
        var ns = { id: b.nextId++, side: s.side, unit: sp.unit, count: cnt, startCount: cnt, hp: u.hp, hex: best, slot: -1,
          summoned: true, alive: true, retaliations: 1, waited: false, acted: true, defending: false, buffs: [] };
        b.stacks.push(ns);
        ev.push({ type: 'summon', unit: ns.id, side: s.side, unitKey: sp.unit, count: cnt, hex: best });
      }
    }
    checkEnd(b, ev);
  }

  // ------------------------------------------------------------------ actions
  /* B.act(b, action) -> events. action (for the active stack b.active):
       {type:'move', to:hex}  {type:'attack', target:stackId, from?:hex}  {type:'shoot', target:stackId}
       {type:'wait'}  {type:'defend'}  {type:'cast', spell:key, target: stackId | hex | null}
     'cast' is the hero's action (once a round, on any turn of that side's stacks) and does not end the turn.
     Throws an Error for an illegal action (check B.actions(b) first). */
  function act(b, a) {
    if (b.over) throw new Error('the battle is over');
    var s = stackById(b, b.active), ev = [];
    if (!s) throw new Error('no active stack');
    switch (a.type) {
      case 'cast':
        cast(b, s, a.spell, a.target, ev);
        if (!b.over && !s.alive) endTurn(b, s, ev);
        return ev;
      case 'move':
        moveStack(b, s, a.to, ev); break;
      case 'attack': {
        var t = stackById(b, a.target);
        if (!t || !t.alive || t.side === s.side) throw new Error('bad attack target');
        var from = a.from;
        if (from == null) {
          if (dist(s.hex, t.hex) === 1) from = s.hex;
          else { var hx = attackHexes(b, s.id, t.id); if (!hx.length) throw new Error('target out of reach'); from = hx[0]; }
        }
        if (dist(from, t.hex) !== 1) throw new Error('attack hex is not next to the target');
        moveStack(b, s, from, ev);
        melee(b, s, t, ev, false);
        break;
      }
      case 'shoot': {
        var tt = stackById(b, a.target);
        if (!canShoot(b, s.id)) throw new Error('this stack cannot shoot now');
        if (!tt || !tt.alive || tt.side === s.side) throw new Error('bad shoot target');
        shoot(b, s, tt, ev);
        break;
      }
      case 'wait':
        if (s.waited) throw new Error('already waited this round');
        s.waited = true; b.waitQ.unshift(s.id);   /* the last to wait acts first: the fastest stack has the last word */
        ev.push({ type: 'wait', unit: s.id });
        if (!checkEnd(b, ev)) nextTurn(b, ev);
        return ev;
      case 'defend':
        ev.push({ type: 'defend', unit: s.id });
        s.acted = true; s.defending = true;
        if (!checkEnd(b, ev)) nextTurn(b, ev);
        return ev;
      default: throw new Error('unknown action ' + a.type);
    }
    endTurn(b, s, ev);
    return ev;
  }
  function endTurn(b, s, ev) {
    s.acted = true;
    if (checkEnd(b, ev)) return;
    if (s.alive && !s.rallied && moraleOf(b, s) > 0 && U.rand(b) < MORALE_CHANCE * moraleOf(b, s)) {
      s.rallied = true; s.defending = false;
      ev.push({ type: 'morale', unit: s.id, good: true });
      ev.push({ type: 'turn', unit: s.id, round: b.round, side: s.side, extra: true });
      return;
    }
    nextTurn(b, ev);
  }

  /* B.aiAct(b) -> events: the AI plays the active stack's turn (and maybe its hero's spell first) */
  function aiAct(b) {
    if (!DH.ai && typeof module === 'object' && module.exports) require('./ai.js');
    var ev = [], start = b.active;
    for (var i = 0; i < 3 && !b.over && b.active === start; i++) {
      var a = DH.ai.battleAction(b);
      try { ev = ev.concat(act(b, a)); }
      catch (e) { ev = ev.concat(act(b, { type: 'defend' })); }
    }
    if (!b.over && b.active === start) ev = ev.concat(act(b, { type: 'defend' }));
    return ev;
  }

  /* B.quick(b, {events:true}?) -> result: plays the battle out with the AI on both sides */
  function quick(b, opts) {
    var guard = 0, log = opts && opts.events ? [] : null;
    if (log) log.push.apply(log, b.startEvents);
    while (!b.over && guard++ < 5000) { var e = aiAct(b); if (log) log.push.apply(log, e); }
    if (!b.over) finish(b, log || [], sideValue(b, 0) > sideValue(b, 1) ? 0 : 1, 'stalled');
    var r = result(b); if (log) r.events = log;
    return r;
  }

  /* B.result(b) -> { winner, rounds, reason, sides: [{ survivors:[{slot, unit, count}], losses:[{unit, count}],
       mana, xp }] }  xp = the hp of the enemy creatures this side killed (summons excluded) */
  function result(b) {
    var out = { winner: b.winner, rounds: b.round, reason: b.endReason || null, sides: [] };
    for (var side = 0; side < 2; side++) {
      var sv = [], ls = [], xp = 0;
      b.stacks.forEach(function (s) {
        if (s.summoned) return;
        if (s.side === side) {
          if (s.alive) sv.push({ slot: s.slot, unit: s.unit, count: s.count });
          if (s.startCount - s.count > 0) ls.push({ unit: s.unit, count: s.startCount - s.count });
        } else xp += (s.startCount - s.count) * unitOf(s).hp;
      });
      var h = b.sides[side].hero;
      out.sides.push({ survivors: sv, losses: ls, xp: xp, mana: h ? h.mana : 0 });
    }
    return out;
  }

  DH.battle = {
    W: W, H: H, LONG_RANGE: LONG_RANGE, MAX_ROUNDS: MAX_ROUNDS,
    idx: idx, hexCR: hexCR, dist: dist, neighbors: neighbors, behind: behind,
    create: create, act: act, aiAct: aiAct, quick: quick, result: result,
    actions: actions, reachable: reachable, reachMap: reachMap, path: path, canShoot: canShoot, attackHexes: attackHexes,
    stack: stackById, stackAt: stackAt, totalHp: totalHp, speed: speed, attackOf: attackOf, defenseOf: defenseOf,
    damageFactor: damageFactor, expectedDamage: expectedDamage, sideValue: sideValue, canTarget: canTarget,
    enemyAdjacent: enemyAdjacent, has: has, spellAmount: spellAmount, blocked: blocked
  };
  if (typeof module === 'object' && module.exports) module.exports = DH;
})(typeof window !== 'undefined' ? window : globalThis);
