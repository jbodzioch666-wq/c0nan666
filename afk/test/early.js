#!/usr/bin/env node
/* Depthcrawl AFK - headless early game: how the first 20 hero levels play.
 *
 *   node afk/test/early.js [--only full|fight|trade|twice|quests|bounties|loops|odds] [--seeds 2] [--to 20] [--cls warden,hex] [--patient]
 *
 * Under a minute with everything. The players press only what the page has (tasks, the merchant, the market, orders, house, tempering, talents):
 *   full   every class: First steps, quests it can do, food when it runs low, gear it can make, trades in turn (first what a room, a
 *          tempering rank or an order still lacks; what it can not make it buys when it has the coins twice over), dailies, talents;
 *          about two thirds of the time in fights; with coins left over: lessons for its lowest trades, and the weakest bonus it wears reforged (--nosinks: neither).
 *          A quest is taken up as
 *          soon as it opens (the one before it is all it waits for), foes up to 3 levels above the hero; with --patient only from a level before its own
 *   fight  only fights, roaming the open land of its level; sells nothing, makes nothing
 *   trade  no fights at all: every trade in turn
 *   twice  10 minutes of the full player morning and evening, and away in between with a fight running
 *   odds   how often a hero in the gear the full player really wears wins against foes, elites and rare beasts above its level
 *   quests arithmetic, all bands: hours each quest takes against the hours until the next one's level
 *   bounties  a hero of level 25, 40, 60 and 90 in even Fine gear (warden, stalker, pyro) on bounties alone for 30 hours: how many, how long each kind took against
 *          what it says, tokens an hour, fights lost (the full player works on them from level 20 on when no quest can be done)
 *   loops  what a thing is worth against what went into it: gear sold, salvaged, orders filled from the market, bought and sold back
 * Hours are game hours at the screen (fights and trades together); targets: level 10 at 1.5 h and 20 at 12 h of fights.
 */
'use strict';
var path = require('path');
var D = require(path.join(__dirname, '../src/data.js')), A = require(path.join(__dirname, '../src/rules.js')), C = D.CONST;
var args = process.argv.slice(2);
function arg(k, d) { var i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; }
var ONLY = arg('only', ''), SEEDS = +arg('seeds', 2), TO = +arg('to', 20), CLS = arg('cls', D.CLASS_IDS.join(',')).split(',');
var EAGER = args.indexOf('--patient') < 0;
var T0 = Date.UTC(2026, 11, 24, 9), DT = 10;
function on(k) { return !ONLY || ONLY.split(',').indexOf(k) >= 0; }
function f(x, n) { return isFinite(x) ? x.toFixed(n == null ? 1 : n) : '-'; }
function pad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : NaN; }

// ---- a player ---------------------------------------------------------------------------------------------
function Player(cls, seed, kind) {
  var S = A.newGame({ cls: cls, seed: seed, now: T0, tz: 0 });
  var P = { S: S, kind: kind, t: 0, fightT: 0, tradeT: 0, at: { 1: 0 }, fightAt: { 1: 0 }, snap: {}, src: {}, spent: {}, defeats: {}, foodLvl: {}, stops: {}, bagSold: 0,
    orders: { seen: {}, cannot: 0, n: 0, filled: 0, hard: 0, hardCannot: 0 }, gapDo: {}, wait: 0, longest: { 10: 0, 20: 0 }, waitAt: 0, noFood: 0, turn: 0, plan: null, guideAt: [], quests: {}, away: [], bounty: [], none: 0, from20: 0, orderTok: 0, last: null };
  return P;
}
function earn(P, k, fn) { var c = P.S.coins, r = fn(), d = P.S.coins - c; if (d > 0) P.src[k] = (P.src[k] || 0) + d; if (d < 0) P.spent[k] = (P.spent[k] || 0) - d; return r; }
function scan(P, E) {
  var S = P.S, L = S.hero.lvl;
  E.forEach(function (e) {
    if (e.type === 'loot') { P.src.kills = (P.src.kills || 0) + e.coins; if (e.item && e.item.salvaged) P.bagSold++; }
    else if (e.type === 'guide') { P.src.guide = (P.src.guide || 0) + e.reward; P.guideAt.push(e.id + ' ' + f(P.t / 60, 0) + 'm'); }
    else if (e.type === 'questDone') { P.src.quests = (P.src.quests || 0) + e.coins; P.quests[e.id] = { lvl: L, t: P.t }; }
    else if (e.type === 'questlineDone') P.src.quests += e.coins;
    else if (e.type === 'bountyDone') P.bounty.push(e);
    else if (e.type === 'dailyDone') P.src.daily = (P.src.daily || 0) + e.coins;
    else if (e.type === 'heroDefeat') { P.defeats[L] = (P.defeats[L] || 0) + 1; var w = (e.foe.elite ? 'elite ' : e.foe.rare ? 'rare ' : '') + e.foe.name + ' ' + e.foe.lvl; P.stops[w] = (P.stops[w] || 0) + 1; }
    else if (e.type === 'eat') P.foodLvl[L] = (P.foodLvl[L] || 0) + 1;
    else if (e.type === 'levelUp') { P.at[e.level] = P.t / 3600; P.fightAt[e.level] = P.fightT / 3600; snap(P, e.level); }
  });
}
function snap(P, L) {
  var S = P.S, il = [], n = 0, tr = {};
  D.SLOTS.forEach(function (sl) { if (S.gear[sl]) il.push(S.gear[sl].ilvl); else if (!(sl === 'offhand' && !D.CLASSES[S.cls].offhand)) n++; });
  D.TRADE_IDS.forEach(function (t) { tr[t] = S.trades[t].lvl; });
  P.snap[L] = { ilvl: mean(il), empty: n, coins: S.coins, earned: S.stats.coins, food: A.foodCount ? A.foodCount(S) : foods(S), items: S.items.length, trades: tr,
    quests: Object.keys(S.quests.done).length, rooms: Object.keys(S.house).length, ranks: ranks(S.temper), tools: ranks(S.temperTools), tokens: S.bag.gtoken || 0 };
}
function ranks(o) { var n = 0; for (var k in o) n += o[k]; return n; }
function foods(S) { var n = 0; for (var k in D.FOODS) n += S.bag[k] || 0; return n; }
function run(P, sec) {
  var S = P.S, tk = S.tasks[0];
  // time at this level with no open quest the hero can do anything for (its level at most one over the hero's), and the longest such stretch
  var L = S.hero.lvl, can = !!questTask(S), bounty = !!bountyTask(P);
  for (var s = 0; s < sec; s += DT) {
    if (can) P.wait = 0; else { P.gapDo[L] = (P.gapDo[L] || 0) + DT; if (!P.wait) P.waitAt = 10 * Math.floor(L / 10); if ((P.wait += DT) > (P.longest[P.waitAt] || 0)) P.longest[P.waitAt] = P.wait; }
    if (L >= 20) { P.from20 += DT; if (!can && !bounty) P.none += DT; }
    P.t += DT; if (S.tasks[0]) { if (S.tasks[0].type === 'fight') { P.fightT += DT; if (!foods(S)) P.noFood += DT; } else P.tradeT += DT; }
    scan(P, A.step(S, DT));
    if (!S.tasks[0] || S.tasks[0] !== tk) break;
  }
}
function bestNode(S, kind) { var b = 1; D.TIERS.forEach(function (T) { if (S.trades[D.NODES[kind + T.t].trade].lvl >= T.lvl) b = T.t; }); return b; }
// make n of a recipe with all it needs, gathering and refining what is missing (null: a level or a drop is missing); one task at a time
function need(S, id, n, deep) {
  var R = D.RECIPES[id];
  if (!R || S.trades[R.trade].lvl < R.lvl || (deep || 0) > 3) return null;
  for (var k in R.ins) {
    var miss = R.ins[k] * n - (S.bag[k] || 0);
    if (miss <= 0) continue;
    if (D.NODES[k]) return S.trades[D.NODES[k].trade].lvl >= D.NODES[k].lvl ? { type: 'gather', node: k, count: miss } : null;
    if (D.RECIPES[k] && D.RECIPES[k].out === k) return need(S, k, miss, (deep || 0) + 1);
    return null;
  }
  return { type: 'craft', recipe: id, count: n };
}
function roam(S) { var Z = A.zoneForLevel(S.hero.lvl); return { type: 'fight', zone: Z.id }; }
function questTask(S) {
  var out = null, L = S.hero.lvl;
  A.questView(S).active.forEach(function (q) {
    if (out || q.lvl > L + (EAGER ? 9 : 1)) return;
    q.objectives.some(function (o) {
      if (o.done) return false;
      var Z = A.zoneById ? A.zoneById(q.zone) : D.ZONES.filter(function (z) { return z.id === q.zone; })[0];
      if (o.kind === 'slay') out = o.foe == null ? { type: 'fight', zone: Z.id, count: 5 } : Z.foes[o.foe].lvl <= L + (EAGER ? 3 : 1) ? { type: 'fight', zone: Z.id, foe: o.foe, count: o.need - o.have } : null;
      else if (o.kind === 'elite') out = L >= q.lvl - 1 ? { type: 'fight', zone: Z.id, elite: 'only', count: o.need - o.have } : null;
      else if (o.kind === 'gather') out = S.trades[D.NODES[o.key].trade].lvl >= D.NODES[o.key].lvl ? { type: 'gather', node: o.key, count: o.need - o.have } : trainFor(S, D.NODES[o.key]);
      else if (o.kind === 'craft') out = need(S, o.key, o.need - o.have) || trainFor(S, D.RECIPES[o.key]) || Object.keys(D.RECIPES[o.key].ins).reduce(function (a, k) { return a || D.NODES[k] && trainFor(S, D.NODES[k]) || null; }, null);
      else if (o.kind === 'deliver') out = D.MATS[o.key].goods ? { type: 'fight', zone: Z.id, count: 5 } : null;
      return !!out;
    });
  });
  return out;
}
// a bounty to work on: the one it was at, else the one nearest done (a stretch of 20 foes at a time: another may be done along the way)
function bountyTask(P) {
  if (!A.bountyView) return null;
  var l = A.bountyView(P.S).list, b = l.filter(function (x) { return x.id === P.last; })[0] || l.slice().sort(function (x, y) { return x.left - y.left; })[0];
  if (!b) return null;
  P.last = b.id;
  return Object.assign({ count: Math.min(20, b.kind === 'goods' ? 20 : b.need - b.have) }, b.task);
}
var GEARED = { warden: ['smithing', 'woodworking'], vow: ['smithing', 'woodworking'], lantern: ['smithing'], purse: ['leatherworking', 'smithing'], stalker: ['leatherworking', 'woodworking'],
  reaver: ['leatherworking', 'smithing'], pyro: ['tailoring', 'woodworking'], hex: ['tailoring', 'woodworking'] };
// a piece the hero can make now that beats what is worn (a common one at least two levels over it)
function gearTask(S) {
  var K = D.CLASSES[S.cls], bases = [K.weapon, K.offhand].concat(D.ARMOUR_SLOTS.map(function (sl) { return D.FAMILIES[K.fam].bases[sl]; }), ['ring', 'amulet']), t, i;
  for (t = D.tierFor(S.hero.lvl); t >= 1; t--) for (i = 0; i < bases.length; i++) {
    if (!bases[i]) continue;
    var R = D.RECIPES[bases[i] + t], sl = D.BASES[bases[i]].slot, cur = sl === 'ring' ? (S.gear.ring1 && S.gear.ring2) : S.gear[sl];
    if (cur && cur.ilvl + 2 > R.lvl) continue;
    var q = need(S, bases[i] + t, 1); if (q) return q;
  }
  for (i = 0; i < D.TOOL_IDS.length; i++) for (t = D.tierFor(99); t > S.tools[D.TOOL_IDS[i]]; t--) { var q2 = need(S, D.TOOL_IDS[i] + t, 1); if (q2) return q2; }
  return null;
}
// a trade no more than 3 levels short of what is asked: work at it
function trainFor(S, X) { var l = S.trades[X.trade].lvl; return l < X.lvl && l + 3 >= X.lvl && X.lvl <= A.tradeCap(S) ? workAt(S, X.trade) : null; }
// what the hero would build next: the first levels of the rooms, then the slots' and tools' tempering, the lowest rank first
function wants(S) {
  var out = [];
  if (S.hero.lvl >= C.houseLvl) A.houseView(S).rooms.forEach(function (r) { if (r.next && r.next.req <= S.hero.lvl) out.push({ k: 'house', cost: r.next, rank: r.level, go: function () { return A.buildRoom(S, r.id); } }); });
  if (S.hero.lvl >= C.temperLvl) { var tv = A.temperView(S); tv.slots.concat(tv.tools).forEach(function (x) { if (x.next && x.next.lvl <= S.hero.lvl) out.push({ k: 'tempering', cost: x.next, rank: x.rank, go: function () { return A.temper(S, x.slot || x.tool); } }); }); }
  return out.sort(function (a, b) { return a.rank - b.rank; });
}
// make what the next wanted thing still lacks, or what an order asks for
function wantTask(S) {
  var w = wants(S), i, k, q;
  for (i = 0; i < w.length; i++) if (S.coins >= w[i].cost.coins) for (k in w[i].cost.ins) if ((S.bag[k] || 0) < w[i].cost.ins[k] && (q = need(S, k, w[i].cost.ins[k] - (S.bag[k] || 0)))) return q;
  var b = A.orderView(S).board;
  for (i = 0; i < b.length; i++) if (b[i].left > b[i].have && b[i].left <= 30 && (q = D.NODES[b[i].key] ? (S.trades[D.NODES[b[i].key].trade].lvl >= D.NODES[b[i].key].lvl ? { type: 'gather', node: b[i].key, count: b[i].left - b[i].have } : null) : need(S, b[i].key, b[i].left - b[i].have))) return q;
  return null;
}
// a turn of trades: gather a while, then work it all up; the lowest trade first
function workAt(S, t) {
  var q = null, tr = D.TRADES[t];
  if (tr.kind === 'gather') { var N = Object.keys(D.NODES).filter(function (k) { return D.NODES[k].trade === t && D.NODES[k].lvl <= S.trades[t].lvl; }); return { type: 'gather', node: N[N.length - 1], count: 60 }; }
  var Rs = Object.keys(D.RECIPES).filter(function (k) { var R = D.RECIPES[k]; return R.trade === t && !R.tool && R.lvl <= S.trades[t].lvl; }).sort(function (a, b) { return D.RECIPES[b].lvl - D.RECIPES[a].lvl; });
  for (var j = 0; j < Rs.length && !q; j++) q = need(S, Rs[j], D.RECIPES[Rs[j]].out ? 20 : 4);
  return q;
}
function tradeTask(S) {
  var ids = D.TRADE_IDS.filter(function (t) { return S.trades[t].lvl < A.tradeCap(S); }).sort(function (a, b) { return S.trades[a].lvl - S.trades[b].lvl || S.trades[a].xp - S.trades[b].xp; });
  for (var i = 0; i < ids.length; i++) { var q = workAt(S, ids[i]); if (q) return q; }
  return null;
}
function guideTask(S) {
  var g = A.guideView(S); if (g.done) return null;
  var c = g.goal.check;
  if (c.stat) return Object.assign(roam(S), { count: 1 });
  if (c.got) return { type: 'gather', node: c.got, count: g.need - g.have };
  if (c.made) return need(S, c.made, g.need - g.have);
  if (c.worn) return need(S, 'boots1', 1) || need(S, 'bar1', 5);
  return null;
}
// what is done between tasks: wear, learn, sell, orders, rooms
function chores(P) {
  var S = P.S, i;
  if (P.kind === 'fight') { scan(P, A.realmChecks ? A.realmChecks(S) : []); A.equipBest(S); A.talentAuto(S); return; }
  A.equipBest(S); A.talentAuto(S);
  A.orderView(S).board.forEach(function (o) {
    if (!P.orders.seen[o.id]) { P.orders.seen[o.id] = 1; var h = o.hard ? 'hard' : 'n', X = D.NODES[o.key.replace(/^gem/, 'ore')] || D.RECIPES[o.key]; P.orders[h]++; if (S.trades[X.trade].lvl < X.lvl) P.orders[o.hard ? 'hardCannot' : 'cannot']++; }
    if (o.have >= o.left && !(D.FOODS[o.key] && foods(S) < o.left + 15)) { var r = earn(P, 'orders', function () { return A.fillOrder(S, o.id); }); if (r.done) { P.orders.filled++; if (S.hero.lvl >= 20) P.orderTok += r.tokens; } }
  });
  if (S.items.length > 25) S.items.slice().sort(function (a, b) { return A.gearWorth(b) - A.gearWorth(a); }).forEach(function (it) { var g = A.marketListGear(S, it.id, Math.max(1, Math.round(A.gearWorth(it) * D.CONST.mkGearFair))); if (!g.ok) A.salvage(S, it.id); });
  wants(S).forEach(function (w) {
    var buy = {}, sum = w.cost.coins, ok = true, k;
    for (k in w.cost.ins) { var miss = w.cost.ins[k] - (S.bag[k] || 0); if (miss > 0) { var mq = A.marketQuote(S, k, miss); if (!mq || A.marketNeed(S, k) || mq.n < miss) ok = false; else { buy[k] = miss; sum += mq.cost; } } }
    if (!ok || S.coins < sum || Object.keys(buy).length && S.coins < 2 * sum) return;
    for (k in buy) earn(P, 'goods bought', function () { return A.marketBuy(S, k, buy[k]); });
    earn(P, w.k, w.go);
  });
  // goods over 30 go to the market, but not what the open quests of its level or the one after them will ask for
  var keep = {};
  A.questView(S).zones.forEach(function (z) { z.quests.forEach(function (q) { if (q.state !== 'done' && q.lvl <= S.hero.lvl + 5) q.objectives.forEach(function (o) { if (o.kind === 'deliver') keep[o.key] = Math.max(keep[o.key] || 0, o.need); }); }); });
  if (A.bountyView) A.bountyView(S).list.forEach(function (b) { if (b.kind === 'goods') keep[b.key] = (keep[b.key] || 0) + b.need; });   // (sold goods can't be handed over)
  for (var k in S.bag) if (D.MATS[k].goods && S.bag[k] > 30 + (keep[k] || 0)) earn(P, 'market', function () { return A.marketSell(S, k, S.bag[k] - 20 - (keep[k] || 0)); });
  A.marketView(S).offers.slice().reverse().forEach(function (o) {
    if (o.price > S.coins / 2 || !A.usable(S, o.item) || A.compareItem(S, o.item).d < 30) return;
    earn(P, 'gear bought', function () { return A.marketBuyGear(S, o.i); }); A.equipBest(S);
  });
  sinks(P);
}
// the coins no room, rank or piece asks for: a lesson for the lowest trade when it costs at most a third of them, then the worn bonus worth least drawn anew while a
// try costs at most a sixth (the better of the two is kept)
var SINKS = args.indexOf('--nosinks') < 0 && !!A.reforge;
function sinks(P) {
  var S = P.S, i, v;
  if (!SINKS) return;
  D.TRADE_IDS.slice().sort(function (a, b) { return S.trades[a].lvl - S.trades[b].lvl || S.trades[a].xp - S.trades[b].xp; }).forEach(function (t) {
    v = A.lessonView(S, t); if (v.can && v.cost * 3 <= S.coins) { earn(P, 'lessons', function () { return A.lesson(S, t); }); P.lessons = (P.lessons || 0) + 1; }
  });
  for (i = 0; i < 40; i++) {
    var best = null;
    D.SLOTS.forEach(function (sl) {
      if (!S.gear[sl]) return; v = A.reforgeView(S, S.gear[sl].id); if (!v.can || v.cost * 6 > S.coins) return;
      v.aff.forEach(function (a, j) { if (a.d < 25 && (!best || a.d < best.d)) best = { d: a.d, id: v.item.id, i: j }; });   // (a bonus worth 2.5% of the hero is a good one: left alone)
    });
    if (!best) return;
    earn(P, 'reforging', function () { return A.reforge(S, best.id, best.i); });
    A.reforgeAnswer(S, best.id, A.reforgeView(S, best.id).offer.d > 0); P.tries = (P.tries || 0) + 1;
  }
}
function play(P, until) {
  var S = P.S, guard = 0;
  while (P.t < until && S.hero.lvl < TO && guard++ < 20000) {
    A.syncClock(S, T0 + P.t * 1000, 0);
    chores(P);
    var q = null;
    if (P.kind === 'fight') q = Object.assign(roam(S), { count: 20 });
    else if (P.kind === 'trade') q = tradeTask(S);
    else {
      q = guideTask(S);
      if (!q && foods(S) < 12) q = need(S, 'food' + Math.min(bestNode(S, 'fish'), D.tierFor(S.trades.cooking.lvl)), 25);
      // the quests come first, but a long hunt waits while the trades are behind their third of the time (as roaming does)
      if (!q) { q = questTask(S) || bountyTask(P); if (q && q.type === 'fight' && P.t > 3600 && P.fightT >= 2 * P.tradeT) q = gearTask(S) || wantTask(S) || tradeTask(S) || q; }
      if (!q) q = gearTask(S);
      if (!q) q = P.fightT < 2 * P.tradeT ? Object.assign(roam(S), { count: 20 }) : wantTask(S) || tradeTask(S);
      if (!q) q = Object.assign(roam(S), { count: 20 });
    }
    if (!q) { P.stuck = P.t; break; }
    var r = A.setTask(S, q);
    if (!r.ok) { P.stops['task ' + (q.recipe || q.node || q.zone) + ' ' + r.why] = 1; A.setTask(S, roam(S)); }
    run(P, Math.min(900, Math.max(DT, until - P.t)));
  }
}

// ---- reports ------------------------------------------------------------------------------------------------
var LV = [2, 3, 5, 7, 10, 12, 15, 18, 20, 25, 30, 35, 40, 50, 60].filter(function (l) { return l <= TO; });
function table(ps, name) {
  console.log('\n== ' + name);
  console.log(pad('lv', 3) + pad('hours', 8) + pad('fights', 8) + pad('spread', 13) + pad('deaths', 8) + pad('eaten', 7) + pad('gear ilvl', 10) + pad('empty', 6) + pad('coins', 8) + pad('earned', 8) + pad('quests', 7) + pad('rooms', 6) + pad('ranks', 6) + pad('tools', 6) + pad('low..high trade', 17));
  LV.forEach(function (L) {
    var q = ps.filter(function (P) { return P.snap[L]; }); if (!q.length) return;
    function m(fn) { return mean(q.map(fn)); }
    var hs = q.map(function (P) { return P.at[L]; }), tr = [];
    q.forEach(function (P) { D.TRADE_IDS.forEach(function (t) { tr.push(P.snap[L].trades[t]); }); });
    function upto(o) { var n = 0; for (var k in o) if (+k < L) n += o[k]; return n; }
    console.log(pad(L, 3) + pad(f(m(function (P) { return P.at[L]; }), 2), 8) + pad(f(m(function (P) { return P.fightAt[L]; }), 2), 8) + pad(f(Math.min.apply(0, hs)) + '-' + f(Math.max.apply(0, hs)), 13) +
      pad(f(m(function (P) { return upto(P.defeats); })), 8) + pad(f(m(function (P) { return upto(P.foodLvl); }), 0), 7) + pad(f(m(function (P) { return P.snap[L].ilvl; })), 10) + pad(f(m(function (P) { return P.snap[L].empty; })), 6) +
      pad(f(m(function (P) { return P.snap[L].coins; }), 0), 8) + pad(f(m(function (P) { return P.snap[L].earned; }), 0), 8) + pad(f(m(function (P) { return P.snap[L].quests; })), 7) + pad(f(m(function (P) { return P.snap[L].rooms; })), 6) + pad(f(m(function (P) { return P.snap[L].ranks; })), 6) + pad(f(m(function (P) { return P.snap[L].tools; })), 6) + pad(Math.min.apply(0, tr) + '..' + Math.max.apply(0, tr), 17));
  });
  function sum(key) { var o = {}; ps.forEach(function (P) { for (var k in P[key]) o[k] = (o[k] || 0) + P[key][k] / ps.length; }); return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 12).map(function (k) { return k + ' ' + f(o[k], o[k] < 10 ? 1 : 0); }).join(', '); }
  console.log('coins from: ' + sum('src') + '\nspent on: ' + sum('spent') + '\nbeaten by / refused (a hero): ' + sum('stops'));
  console.log('fighting with no food: ' + f(mean(ps.map(function (P) { return 100 * P.noFood / Math.max(1, P.fightT); })), 0) + '% of the fight time; gear salvaged by a full bag: ' + f(mean(ps.map(function (P) { return P.bagSold; }))));
  if (ps[0].kind === 'full' && SINKS) console.log('lessons taken ' + f(mean(ps.map(function (P) { return P.lessons || 0; }))) + ', bonuses reforged ' + f(mean(ps.map(function (P) { return P.tries || 0; }))));
  if (ps[0].kind === 'full') console.log('orders: ' + share('n', 'cannot') + ', hard ones ' + share('hard', 'hardCannot') + ', ' + f(mean(ps.map(function (P) { return P.orders.filled; })), 0) + ' filled\nhours from level 10 with no quest to work on: ' + gaps('gapDo') + '; that is ' + f(mean(ps.map(function (P) { var s = 0; for (var L in P.gapDo) if (+L >= 10) s += P.gapDo[L]; return 100 * s / 3600 / (P.t / 3600 - P.at[10]); })), 0) + '% of them; the longest wait begun at ' +
    Object.keys(ps[0].longest).filter(function (b) { return +b >= 10 && +b < TO; }).map(function (b) { return b + '-' + (+b + 10) + ': ' + f(mean(ps.map(function (P) { return (P.longest[b] || 0) / 3600; }))) + ' h'; }).join(', '));
  if (ps[0].kind === 'full' && TO > 20) {
    var bs = [], h20 = 0, tk = 0, ot = 0, no = 0; ps.forEach(function (P) { bs = bs.concat(P.bounty); h20 += P.from20 / 3600; ot += P.orderTok; no += P.none / 3600; }); bs.forEach(function (e) { tk += e.tokens; });
    console.log('from level 20: ' + f(h20 / ps.length) + ' h, with neither a quest nor a bounty to work on ' + f(100 * no / h20) + '%; bounties done ' + f(bs.length / ps.length) + ', tokens an hour from bounties ' + f(tk / h20, 2) + ', from orders ' + f(ot / h20, 2) + '; chests ' + f(bs.filter(function (e) { return e.chest; }).length / ps.length));
  }
  function share(n, c) { var a = 0, b = 0; ps.forEach(function (P) { a += P.orders[n]; b += P.orders[c]; }); return f(a / ps.length, 0) + ' seen, ' + f(100 * (1 - b / a), 0) + '% in reach of the trade when first seen'; }
  function gaps(k) { var s = 0, by = {}; ps.forEach(function (P) { for (var L in P[k]) if (+L >= 10) { s += P[k][L]; by[L] = (by[L] || 0) + P[k][L]; } }); return f(s / 3600 / ps.length) + ' h (' + Object.keys(by).map(function (L) { return L + ': ' + f(by[L] / 3600 / ps.length); }).join(', ') + ')'; }
}
function ends(P) { var S = P.S; return D.TRADE_IDS.map(function (t) { return t + ' ' + S.trades[t].lvl; }).join(', '); }

var full = [];
if (on('full') || on('odds')) {
  CLS.forEach(function (c) { for (var s = 1; s <= SEEDS; s++) { var P = Player(c, s * 77, 'full'); play(P, Math.max(40, TO * TO / 15) * 3600); full.push(P); } });
  table(full, 'full player (' + full.length + ' heroes)');
  console.log(CLS.map(function (c) { var q = full.filter(function (P) { return P.S.cls === c; }); return c + ' L10 ' + f(mean(q.map(function (P) { return P.at[10]; }))) + ' L' + TO + ' ' + f(mean(q.map(function (P) { return P.at[TO]; }))) + ' deaths ' + f(mean(q.map(function (P) { return P.S.stats.defeats; })), 0); }).join(' | '));
  console.log('first steps (first hero): ' + full[0].guideAt.join(', ') + '\nquests done at level (first hero): ' + Object.keys(full[0].quests).map(function (id) { return id + ' ' + full[0].quests[id].lvl + '/' + D.QUESTS[id].lvl; }).join(', ') + '\ntrades (first hero): ' + ends(full[0]));
}
if (on('fight')) { var fp = CLS.map(function (c) { var P = Player(c, 5, 'fight'); play(P, 40 * 3600); return P; }); table(fp, 'only fights'); }
if (on('trade')) {
  var tp = ['warden', 'hex'].map(function (c) { var P = Player(c, 5, 'trade'); play(P, 12 * 3600); return P; });
  console.log('\n== only trades, 12 h: ' + tp.map(function (P) { return P.S.cls + ' (hero level ' + P.S.hero.lvl + ', ' + (P.stuck ? 'nothing left to do after ' + f(P.stuck / 3600) + ' h' : 'still at it') + ', coins ' + P.S.coins + '): ' + ends(P); }).join('\n   '));
}
if (on('twice')) {
  console.log('\n== twice a day 10 minutes, away between with a fight running (2 weeks at most)');
  CLS.forEach(function (c) {
    var P = Player(c, 9, 'full'), S = P.S, lost = 0, idle = 0, awayT = 0, line = [], days = {};
    for (var v = 0; v < 28 && S.hero.lvl < TO; v++) {
      play(P, P.t + 600); A.syncClock(S, T0 + P.t * 1000, 0);
      A.setTask(S, roam(S)); var fd = foods(S), left = 11.83 * 3600, sum = A.offline(S, left);
      P.t += left; awayT += left / 3600; idle += sum.idle / 3600;
      if (v < 6) line.push('L' + sum.lvlFrom + '>' + sum.lvlTo + ' food ' + fd + ' idle ' + f(sum.idle / 3600) + 'h' + (sum.stoppedBy ? ' (' + sum.stoppedBy + ')' : ''));
      [5, 10, 15, 20].forEach(function (L) { if (S.hero.lvl >= L && !days[L]) days[L] = f((v + 1) / 2); });
    }
    console.log(pad(c, 8) + '  idle ' + f(100 * idle / awayT, 0) + '% of the time away; days to 5/10/15/20: ' + [5, 10, 15, 20].map(function (L) { return days[L] || '-'; }).join('/') + '; ' + line.join('; '));
  });
}

// ---- quests: the work in every line against the hours of its band --------------------------------------------------------
if (on('quests')) {
  console.log('\n== quests by arithmetic: 190 foes an hour (210 from level 35, 230 from 70), 60 elites; goods by their drop chances, what the hunts before left counted; two thirds of the hours fights');
  var HL = D.RIVAL_LVL_HOURS;
  var hourAt = function (L) { for (var i = 1; i < HL.length; i++) if (L <= HL[i][0]) { var a = HL[i - 1], b = HL[i]; return 1.5 * (a[1] + (b[1] - a[1]) * (L - a[0]) / (b[0] - a[0])); } return 1.5 * HL[HL.length - 1][1]; };
  D.BANDS.forEach(function (B) {
    var zs = D.ZONES.filter(function (Z) { return Z.min === B[0]; }), rows = [], S = A.newGame({ cls: 'warden', seed: 1, now: T0 });
    zs.forEach(function (Z) {
      var bag = {}, kph = Z.min >= 70 ? 230 : Z.min >= 35 ? 210 : 190;
      function hunt(def, n) { var g = {}; (def ? [def] : Z.foes).forEach(function (d, i, l) { A.foeDrops(Z, d).goods.forEach(function (x) { g[x.key] = (g[x.key] || 0) + x.chance / l.length; }); }); for (var k in g) bag[k] = (bag[k] || 0) + g[k] * n; return g; }
      Z.quests.forEach(function (id) {
        var Q = D.QUESTS[id], fh = 0, th = 0, kills = 0;
        Q.obj.forEach(function (o) {
          if (o.kind === 'slay') { hunt(o.foe == null ? null : Z.foes[o.foe], o.n); kills += o.n; fh += o.n / kph; }
          else if (o.kind === 'elite') { hunt(Z.elite, o.n); fh += o.n / 60; }
          else if (o.kind === 'gather' || o.kind === 'craft') { var X = o.kind === 'gather' ? D.NODES[o.key] : D.RECIPES[o.key]; S.trades[X.trade].lvl = X.lvl; th += o.n * A.actionTime(S, X.trade, X.lvl) / 3600; }
        });
        Q.obj.forEach(function (o) { if (o.kind !== 'deliver') return; var miss = o.n - (bag[o.key] || 0); if (miss > 0) { var n = miss / hunt(null, 0)[o.key]; hunt(null, n); kills += n; fh += n / kph; } bag[o.key] -= o.n; });
        rows.push({ id: id, lvl: Q.lvl, h: Math.max(1.5 * fh, 3 * th), kills: kills, tm: th * 60 });
      });
    });
    rows.sort(function (a, b) { return a.lvl - b.lvl; });
    // one after the other, none before its level: the hours with nothing open
    var t = hourAt(B[0]), end = hourAt(B[1]), wait = 0, longest = 0, work = 0, t0 = t;
    rows.concat([{ lvl: B[1], h: 0 }]).forEach(function (r) { var at = hourAt(r.lvl); if (at > t) { wait += at - t; longest = Math.max(longest, at - t); t = at; } t += r.h; work += r.h; });
    console.log(pad(B[0] + '-' + B[1], 7) + pad(f(end - t0, 0) + ' h', 7) + ', quests ' + f(work) + ' h (' + f(100 * work / (end - t0), 0) + '%); each at its level: longest wait ' + f(longest) + ' h, ' + f(100 * wait / (end - t0), 0) + '% with none');
    rows.forEach(function (r, i) { var nx = rows[i + 1] ? rows[i + 1].lvl : B[1]; console.log(pad(r.id, 20) + pad('level ' + r.lvl, 10) + pad(f(r.kills, 0) + ' foes', 10) + pad(f(r.tm, 0) + ' min trades', 15) + pad(f(r.h) + ' h', 8) + ', next at level ' + pad(nx, 3) + ' in ' + f(hourAt(nx) - hourAt(r.lvl)) + ' h'); });
  });
}

// ---- bounties: 30 hours of nothing else, levels standing still ------------------------------------------------------------
if (on('bounties')) {
  console.log('\n== bounties alone, 30 h of fights at a standing level in Fine gear of that level: done, tokens an hour, chests, lost fights; hours of its own kind of hunt each took on average / what the card says');
  [25, 40, 60, 90].forEach(function (L) {
    ['warden', 'stalker', 'pyro'].forEach(function (c) {
      var P = Player(c, 7 * L + 3, 'full'), S = P.S, K = D.CLASSES[c], t = D.tierFor(L), by = {}, kills = {}, tok = 0, ch = 0, n = 0;
      S.hero.lvl = L; S.hero.xp = -1e12; S.settings.autoEquip = false;
      D.SLOTS.forEach(function (x) { var b = x === 'weapon' || x === 'offhand' ? K[x] : x === 'neck' ? 'amulet' : x.slice(0, 4) === 'ring' ? 'ring' : D.FAMILIES[K.fam].bases[x]; if (b) S.gear[x] = A.makeItem(S, b, t, 1, L); });
      S.talents.bonus = 0; A.talentAuto(S); S.bag['food' + t] = 1e5; S.bag['pot' + t] = 1e5;
      A.step(S, 0.1);
      for (var h = 0; h < 30 * 3600; ) {
        var V = A.bountyView(S), b = V.list.filter(function (x) { return x.id === P.last; })[0] || V.list.slice().sort(function (x, y) { return x.left - y.left; })[0], left = b.left;
        P.last = b.id; A.setTask(S, b.task); if (S.items.length > 20) S.items.length = 0;
        for (var s = 0; s < 1200; s += 30) {
          var E = A.step(S, 30), end = false; h += 30;
          E.forEach(function (e) { if (e.type !== 'bountyDone') return; n++; tok += e.tokens; if (e.chest) ch++; if (e.id === b.id) end = true; });
          kills[b.id] = kills[b.id] || { k: b.kind, h: 0, w: left }; kills[b.id].h += 30 / 3600;
          if (end) { var o = by[b.kind] = by[b.kind] || [0, 0, 0]; o[0]++; o[1] += kills[b.id].h; o[2] += kills[b.id].w; break; }
        }
      }
      console.log(pad(L, 3) + pad(c, 9) + ': ' + n + ' done, ' + f(tok * 3600 / h, 2) + ' tokens an hour, ' + ch + ' chests, ' + S.stats.defeats + ' of ' + S.stats.kills + ' fights lost (' + f(S.stats.kills * 3600 / h, 0) + ' an hour); ' +
        Object.keys(by).map(function (k) { return k + ' ' + by[k][0] + ' x ' + f(by[k][1] / by[k][0]) + ' / ' + f(by[k][2] / by[k][0]); }).join(', '));
    });
  });
}

// ---- odds: a hero in the gear full players wear at a level ----------------------------------------------------
if (on('odds')) {
  console.log('\n== fights won by a hero in a Common set as good as the full player\'s, tier 1-3 food (all classes, 6 fights each)');
  var tests = [['q: boar 7', 'bramblewood', { foe: 4 }], ['q: gnoll 5', 'delvings', { foe: 2 }], ['owlbear 11', 'bramblewood', { elite: 'only' }], ['wight 11', 'delvings', { elite: 'only' }], ['fen snake 10', 'fen', { foe: 0 }], ['croc 16', 'fen', { foe: 3 }], ['hydra 21', 'fen', { elite: 'only' }], ['rare 9', 'bramblewood', { rare: 1 }], ['rare 19', 'fen', { rare: 1 }]];
  console.log(pad('lv', 3) + tests.map(function (t) { return pad(t[0], 13); }).join(''));
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 17, 19, 20].forEach(function (L) {
    var sn = full.map(function (P) { return P.snap[L]; }).filter(Boolean), il = L === 1 ? 1 : Math.max(1, Math.round(mean(sn.map(function (s) { return s.ilvl; })))), em = L === 1 ? 9 : Math.round(mean(sn.map(function (s) { return s.empty; })));
    console.log(pad(L, 3) + tests.map(function (t) {
      var w = 0, n = 0;
      CLS.forEach(function (c, ci) {
        var S = A.newGame({ cls: c, seed: 31 * L + ci, now: T0 }), K = D.CLASSES[c]; S.hero.lvl = L; S.settings.autoEquip = false; S.hero.xp = -1e12;
        var sl = ['weapon', 'chest', 'legs', 'offhand', 'head', 'feet', 'hands', 'ring1', 'neck', 'ring2'].slice(0, 10 - em);
        sl.forEach(function (x) { var b = x === 'weapon' || x === 'offhand' ? K[x] : x === 'neck' ? 'amulet' : x.slice(0, 4) === 'ring' ? 'ring' : D.FAMILIES[K.fam].bases[x]; if (b) S.gear[x] = A.makeItem(S, b, D.tierFor(il), 0, il); });
        S.bag['food' + D.tierFor(L)] = 500;
        var Z = D.ZONES.filter(function (z) { return z.id === t[1]; })[0], keep = C.rareChance;
        if (t[2].rare) { if (L < Z.rares[0].lvl - C.rareFrom) return; C.rareChance = 1; }
        A.setTask(S, Object.assign({ type: 'fight', zone: Z.id }, t[2].rare ? {} : t[2]));
        for (var g = 0, k = 0; k < 6 && g < 4000; g++) A.step(S, 5).forEach(function (e) { if (k >= 6) return; if (e.type === 'foeDeath') { w++; n++; k++; } else if (e.type === 'heroDefeat') { n++; k++; } });
        C.rareChance = keep;
      });
      return pad(n ? Math.round(100 * w / n) + '%' : '-', 13);
    }).join('') + '   (gear ' + il + ', ' + em + ' empty)');
  });
}

// ---- loops: what comes out against what went in, in merchant coins ------------------------------------------------
if (on('loops')) {
  var S0 = A.newGame({ cls: 'pyro', seed: 3, now: T0 }), over = 5;
  var w = [0, Math.min(0.5, 0.25 + 0.03 * over), Math.min(0.15, 0.04 + 0.01 * over), Math.min(0.05, 0.005 * over)]; w[0] = 1 - w[1] - w[2] - w[3];
  console.log('\n== a piece crafted ' + over + ' trade levels over its recipe: merchant price over its materials\' (x), and units of material back by salvage for each put in');
  console.log(pad('', 10) + [1, 2, 3, 4, 5, 7, 9, 12].map(function (t) { return pad('tier ' + t, 13); }).join(''));
  Object.keys(D.BASES).forEach(function (b) {
    console.log(pad(b, 10) + [1, 2, 3, 4, 5, 7, 9, 12].map(function (t) {
      var R = D.RECIPES[b + t], ins = 0, n = 0, out = 0, back = 0; for (var k in R.ins) { ins += R.ins[k] * D.MATS[k].value; n += R.ins[k]; }
      w.forEach(function (p, r) { var it = A.makeItem(S0, b, t, r, R.lvl); out += p * A.itemValue(S0, it); S0.items.push(it); var s = A.salvage(S0, it.id); back += p * s.bars * (/^(ore|log|fibre|skin)/.test(s.key) ? 0.5 : 1); });
      return pad(f(out / ins, 2) + ' / ' + f(back / n, 2), 13);
    }).join(''));
  });
  console.log('\n== an order filled with goods bought at once on the market: pay less cost, in % of the cost (tier 1, 2, 3)');
  D.ORDER_DIFF.forEach(function (Df) {
    console.log(pad(Df.id, 10) + ['bar', 'food', 'pot', 'ore', 'gem', 'might'].map(function (k) {
      var K = D.ORDER_KINDS.filter(function (x) { return x.kind === k; })[0], n = Math.max(1, Math.round(Df.n * K.n));
      return pad(k + ' ' + [1, 2, 3].map(function (t) { var q = A.marketQuote(S0, k + t, n); return q.n < n ? '-' : Math.round(100 * (n * D.MATS[k + t].value * Df.pay / q.cost - 1)) + '%'; }).join(' '), 22);
    }).join(''));
  });
}
