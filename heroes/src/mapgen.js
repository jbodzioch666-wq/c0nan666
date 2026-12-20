/* Depthcrawl Heroes - src/mapgen.js : the seeded adventure-map generator (no DOM, no THREE).
   DH.mapgen.generate({seed, size:'S'|'M'|'L', factions:[key, ...]}) -> { map, objects, starts, nextId }
     map     = { w, h, terrain: [key per tile, row-major y * w + x], road: [0|1 per tile] }
     objects = towns, mines, piles, chests and neutral stacks (see src/README.md for their fields)
     starts  = [{ x, y, town: townId, faction }] in player order
   Layout: a terrain zone around each start (that faction's terrain) plus a few neutral zones, blobs of mountains
   and water as obstacles, roads from every town to the middle (carved through obstacles, so every town reaches
   every other), mines near each start and in the middle, piles, chests and neutral stacks that grow stronger
   toward the middle. The same seed always gives the same map. */
(function (root) {
  'use strict';
  var DH = root.DH || (root.DH = {});
  if (typeof module === 'object' && module.exports && !DH.util) require('./rules.js');
  if (DH.mapgen) { if (typeof module === 'object' && module.exports) module.exports = DH; return; }
  var D = DH.data, U = DH.util;

  var SIZES = { S: 28, M: 36, L: 48 };
  var NEUTRAL_TERRAIN = ['grass', 'rough', 'swamp', 'forest', 'sand', 'snow', 'deadland', 'lava', 'rock'];
  var DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  function cheb(ax, ay, bx, by) { return Math.max(Math.abs(ax - bx), Math.abs(ay - by)); }

  function generate(opts) {
    var g = { rng: ((opts.seed >>> 0) ^ 0x9E3779B9) | 0 };
    var size = SIZES[opts.size] || SIZES.M, w = size, h = size, n = w * h;
    var factions = opts.factions && opts.factions.length ? opts.factions : ['kingdom', 'undead'];
    var np = factions.length, cx = (w - 1) / 2, cy = (h - 1) / 2;
    var nextId = 1;

    // ---------------------------------------------------------------- starts around a circle
    var a0 = U.rand(g) * Math.PI * 2, rad = w * 0.36, starts = [];
    for (var i = 0; i < np; i++) {
      var a = a0 + i * Math.PI * 2 / np;
      var sx = Math.round(cx + Math.cos(a) * rad + U.randInt(g, -1, 1));
      var sy = Math.round(cy + Math.sin(a) * rad + U.randInt(g, -1, 1));
      starts.push({ x: Math.max(3, Math.min(w - 4, sx)), y: Math.max(3, Math.min(h - 4, sy)), faction: factions[i] });
    }

    // ---------------------------------------------------------------- terrain zones (warped Voronoi)
    var seeds = starts.map(function (s) { return { x: s.x, y: s.y, t: D.FACTIONS[s.faction].terrain, k: 0.8 }; });
    for (var tries = 0, extra = 0; extra < np + 3 && tries < 200; tries++) {
      var ex = U.randInt(g, 0, w - 1), ey = U.randInt(g, 0, h - 1);
      if (starts.some(function (s) { return cheb(s.x, s.y, ex, ey) < 6; })) continue;
      seeds.push({ x: ex, y: ey, t: U.pick(g, NEUTRAL_TERRAIN), k: 1 }); extra++;
    }
    // coarse value noise to warp the zone borders
    var nc = 6, grid = [];
    for (i = 0; i < (nc + 1) * (nc + 1); i++) grid.push(U.rand(g));
    function noise(x, y) {
      var fx = x / w * nc, fy = y / h * nc, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      var v = function (a, b) { return grid[Math.min(nc, b) * (nc + 1) + Math.min(nc, a)]; };
      var top = v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx, bot = v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx;
      return top * (1 - ty) + bot * ty;
    }
    var terrain = new Array(n), base = new Array(n), zone = new Array(n);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var best = 0, bd = Infinity, nz = (noise(x, y) - 0.5) * 6;
      seeds.forEach(function (s, k) {
        var d = Math.sqrt((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y)) * s.k + nz * (k % 2 ? 1 : -1);
        if (d < bd) { bd = d; best = k; }
      });
      base[y * w + x] = terrain[y * w + x] = seeds[best].t; zone[y * w + x] = best;
    }

    // ---------------------------------------------------------------- obstacles: blobs of mountains and water
    function nearStart(x, y, r) { return starts.some(function (s) { return cheb(s.x, s.y, x, y) <= r; }); }
    var blobs = Math.round(n / 75);
    for (i = 0; i < blobs; i++) {
      var bx = U.randInt(g, 0, w - 1), by = U.randInt(g, 0, h - 1), kind = U.rand(g) < 0.6 ? 'mountain' : 'water';
      var len = U.randInt(g, 5, 14);
      for (var s = 0; s < len; s++) {
        if (bx >= 0 && by >= 0 && bx < w && by < h && !nearStart(bx, by, 3) && cheb(bx, by, cx, cy) > 1) terrain[by * w + bx] = kind;
        var d8 = U.pick(g, DIRS8); bx += d8[0]; by += d8[1];
      }
    }
    // a ragged mountain rim
    for (x = 0; x < w; x++) for (y = 0; y < h; y++) {
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && U.rand(g) < 0.55) terrain[y * w + x] = 'mountain';
    }
    function pass(x, y) { return x >= 0 && y >= 0 && x < w && y < h && D.TERRAIN[terrain[y * w + x]].pass; }

    // ---------------------------------------------------------------- roads: every town to the middle
    var road = new Array(n).fill(0);
    var mid = { x: Math.round(cx), y: Math.round(cy) };
    terrain[mid.y * w + mid.x] = base[mid.y * w + mid.x];
    function carveRoad(ax, ay, bx2, by2) {
      // A* where obstacles may be crossed at a high price (and are then carved away)
      var gcost = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), open = [ay * w + ax];
      gcost[ay * w + ax] = 0;
      var goal = by2 * w + bx2, closed = new Uint8Array(n);
      while (open.length) {
        var bi = 0, bf = Infinity;
        for (var q = 0; q < open.length; q++) {
          var o = open[q], f = gcost[o] + cheb(o % w, (o / w) | 0, bx2, by2);
          if (f < bf) { bf = f; bi = q; }
        }
        var cur = open.splice(bi, 1)[0]; if (closed[cur]) continue; closed[cur] = 1;
        if (cur === goal) break;
        var x0 = cur % w, y0 = (cur / w) | 0;
        for (var k = 0; k < 8; k++) {
          var nx = x0 + DIRS8[k][0], ny = y0 + DIRS8[k][1];
          if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
          var ni = ny * w + nx; if (closed[ni]) continue;
          var c = road[ni] ? 0.6 : pass(nx, ny) ? 1 : 30;
          if (k >= 4) c *= 1.4;
          if (gcost[cur] + c < gcost[ni]) { gcost[ni] = gcost[cur] + c; prev[ni] = cur; open.push(ni); }
        }
      }
      for (var t = goal; t >= 0; t = prev[t]) {
        if (!D.TERRAIN[terrain[t]].pass) terrain[t] = base[t];
        road[t] = 1;
        if (t === ay * w + ax) break;
      }
    }
    // clear the ground around each start
    starts.forEach(function (s) {
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var x2 = s.x + dx, y2 = s.y + dy; if (x2 < 0 || y2 < 0 || x2 >= w || y2 >= h) continue;
        var t2 = y2 * w + x2; if (!D.TERRAIN[terrain[t2]].pass) terrain[t2] = base[t2];
      }
      terrain[s.y * w + s.x] = D.FACTIONS[s.faction].terrain;
    });
    starts.forEach(function (s) { carveRoad(s.x, s.y, mid.x, mid.y); });

    // ---------------------------------------------------------------- objects
    var objects = [], occupied = {};
    function put(o) { o.id = nextId++; objects.push(o); occupied[o.y * w + o.x] = o; return o; }
    var townNames = {};
    starts.forEach(function (s) {
      var f = D.FACTIONS[s.faction], used = townNames[s.faction] = townNames[s.faction] || [];
      var nm = f.townNames.filter(function (q) { return used.indexOf(q) < 0; })[0] || f.townNames[0] + ' ' + (used.length + 1);
      used.push(nm);
      var t = put({ type: 'town', x: s.x, y: s.y, owner: null, faction: s.faction, name: nm, built: [], builtToday: false,
        avail: {}, garrison: [null, null, null, null, null, null, null] });
      s.town = t.id;
    });
    var maxD = Math.max(1, cheb(starts[0].x, starts[0].y, mid.x, mid.y));
    function dangerAt(x, y) {
      var dmin = Math.min.apply(null, starts.map(function (s) { return cheb(s.x, s.y, x, y); }));
      var f = dmin / maxD;   // 0 at a start, ~1 in the middle
      return Math.max(0, Math.min(5, Math.floor(f * 4.2 + (cheb(x, y, mid.x, mid.y) <= 3 ? 1 : 0))));
    }
    function free(x, y) {
      if (!pass(x, y) || road[y * w + x] || occupied[y * w + x]) return false;
      for (var k = 0; k < objects.length; k++) { var o = objects[k]; if (o.type === 'town' && cheb(o.x, o.y, x, y) <= 1) return false; }
      return true;
    }
    // a free tile at Chebyshev distance lo..hi from (x, y), or null
    function spot(x, y, lo, hi) {
      var c = [];
      for (var dy = -hi; dy <= hi; dy++) for (var dx = -hi; dx <= hi; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)); if (d < lo || d > hi) continue;
        if (free(x + dx, y + dy)) c.push([x + dx, y + dy]);
      }
      return c.length ? U.pick(g, c) : null;
    }
    function neutralArmy(level) {
      var L = D.NEUTRAL_LEVELS[Math.max(0, Math.min(D.NEUTRAL_LEVELS.length - 1, level))];
      var tier = U.pick(g, L.tiers), fac = U.pick(g, D.FACTION_KEYS), unit = D.FACTION_UNITS[fac][tier - 1];
      var value = U.randInt(g, L.value[0], L.value[1]), total = Math.max(1, Math.round(value / D.unitValue(unit)));
      var stacks = Math.min(total, U.randInt(g, 1, 3)), army = [null, null, null, null, null, null, null];
      for (var k = 0; k < stacks; k++) army[k * 2] = { unit: unit, count: Math.floor(total / stacks) + (k < total % stacks ? 1 : 0) };
      return army;
    }
    function mine(res, x, y, guardLevel) {
      return put({ type: 'mine', x: x, y: y, res: res, owner: null, guard: guardLevel >= 0 ? neutralArmy(guardLevel) : null });
    }
    starts.forEach(function (s) {
      var p;
      if ((p = spot(s.x, s.y, 3, 5))) mine('wood', p[0], p[1], -1);
      if ((p = spot(s.x, s.y, 3, 5))) mine('ore', p[0], p[1], -1);
      if ((p = spot(s.x, s.y, 6, 9))) mine('gold', p[0], p[1], 0);
      if ((p = spot(s.x, s.y, 6, 9))) mine('crystal', p[0], p[1], 1);
    });
    ['gold', 'crystal', U.pick(g, ['wood', 'ore']), 'gold'].slice(0, np >= 3 ? 4 : 3).forEach(function (res) {
      var p = spot(mid.x, mid.y, 1, 4); if (p) mine(res, p[0], p[1], 3);
    });
    function farFromStarts(x, y, r) { return !nearStart(x, y, r); }
    function randomFree(minStart) {
      for (var t = 0; t < 200; t++) {
        var x2 = U.randInt(g, 1, w - 2), y2 = U.randInt(g, 1, h - 2);
        if (free(x2, y2) && farFromStarts(x2, y2, minStart)) return [x2, y2];
      }
      return null;
    }
    var piles = Math.round(n / 45), chests = Math.round(n / 110), neutrals = Math.round(n / 65);
    for (i = 0; i < piles; i++) {
      var pp = randomFree(2); if (!pp) break;
      var tr = U.weighted(g, D.TREASURE.piles), amt = tr.min + tr.step * U.randInt(g, 0, Math.floor((tr.max - tr.min) / tr.step));
      var lvl = dangerAt(pp[0], pp[1]);
      put({ type: 'pile', x: pp[0], y: pp[1], res: tr.res, amount: amt, guard: lvl >= 2 && U.rand(g) < 0.4 ? neutralArmy(lvl - 2) : null });
    }
    for (i = 0; i < chests; i++) {
      var cp = randomFree(4); if (!cp) break;
      var ct = U.weighted(g, D.TREASURE.chests), lv = dangerAt(cp[0], cp[1]), o = { type: 'chest', x: cp[0], y: cp[1] };
      if (ct.gold) o.gold = 100 * U.randInt(g, ct.gold[0] / 100, ct.gold[1] / 100); else o.xp = 100 * U.randInt(g, ct.xp[0] / 100, ct.xp[1] / 100);
      o.guard = lv >= 1 ? neutralArmy(lv - 1) : null;
      put(o);
    }
    for (i = 0; i < neutrals; i++) {
      var np2 = randomFree(5); if (!np2) break;
      put({ type: 'neutral', x: np2[0], y: np2[1], army: neutralArmy(dangerAt(np2[0], np2[1])) });
    }

    // ---------------------------------------------------------------- reachability: every town and object
    // flood from the first town; objects (other than towns) can be cleared, so they do not block the flood
    function flood(sx, sy) {
      var seen = new Uint8Array(n), q = [sy * w + sx]; seen[q[0]] = 1;
      while (q.length) {
        var cur = q.pop(), x0 = cur % w, y0 = (cur / w) | 0;
        var oc = occupied[cur];
        if (oc && oc.type === 'town' && cur !== q0) continue;
        for (var k = 0; k < 8; k++) {
          var nx = x0 + DIRS8[k][0], ny = y0 + DIRS8[k][1];
          if (!pass(nx, ny)) continue;
          var ni = ny * w + nx; if (seen[ni]) continue;
          seen[ni] = 1; q.push(ni);
        }
      }
      return seen;
    }
    var q0 = starts[0].y * w + starts[0].x;
    var seen = flood(starts[0].x, starts[0].y);
    starts.forEach(function (s) { if (!seen[s.y * w + s.x]) carveRoad(starts[0].x, starts[0].y, s.x, s.y); });
    seen = flood(starts[0].x, starts[0].y);
    objects = objects.filter(function (o) { return seen[o.y * w + o.x]; });

    return { map: { w: w, h: h, terrain: terrain, road: road }, objects: objects, starts: starts, nextId: nextId };
  }

  // tiles reachable from (x, y) walking over passable ground; towns other than the start stop the walk
  // (used by the tests: every town must reach every other)
  function reachableFrom(map, objects, x, y) {
    var w = map.w, n = w * map.h, seen = new Uint8Array(n), start = y * w + x, q = [start], towns = {};
    objects.forEach(function (o) { if (o.type === 'town') towns[o.y * w + o.x] = 1; });
    seen[start] = 1;
    while (q.length) {
      var cur = q.pop(), x0 = cur % w, y0 = (cur / w) | 0;
      if (towns[cur] && cur !== start) continue;
      for (var k = 0; k < 8; k++) {
        var nx = x0 + DIRS8[k][0], ny = y0 + DIRS8[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= map.h) continue;
        var ni = ny * w + nx; if (seen[ni] || !D.TERRAIN[map.terrain[ni]].pass) continue;
        seen[ni] = 1; q.push(ni);
      }
    }
    return seen;
  }

  DH.mapgen = { SIZES: SIZES, generate: generate, reachableFrom: reachableFrom };
  if (typeof module === 'object' && module.exports) module.exports = DH;
})(typeof window !== 'undefined' ? window : globalThis);
