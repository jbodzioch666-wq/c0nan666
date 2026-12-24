/* ==========================================================================
 * DEPTHCRAWL AFK - hands3d.js  (the fingers of the realistic bodies; THREE only, no rules, no DOM)
 * ==========================================================================
 * One classic script, one global: AFKHands. body3d.js uses it when a body file is made into a geometry and when a hand holds something.
 *
 * The bodies (body3d.js) are one skinned mesh with one hand bone a side, their fingers as the A-pose picture has them: open. Here each
 * hand's fingers are found from the mesh itself, whatever mesh it is (no vertex numbers, no numbers of one body):
 *   1. the hand's own connected surface past the wrist, and every point's distance from the wrist along the skin;
 *   2. the merge tree of that distance: walking from the furthest points back, every fingertip starts a piece and pieces join where two
 *      fingers meet - five long pieces are five fingers; the thumb is the one nearest the front that joins lowest;
 *   3. the middle line of each finger (the middles of its cross-sections), its knuckle, two joints and tip on that line, its thickness;
 *   4. the hand's frame: `a` across the palm toward the thumb (the way a handle runs through the fist), `d` toward the fingers, `n` out
 *      of the palm; the palm's surface.
 * Then three bones a finger (the thumb too) under the hand bone, and the hand bone's weight shared out among them, blended round every
 * joint and between fingers that are grown together. Fingers melted into one are
 * read as one (`mitt`: four alike side by side, bent as one); a hand it cannot read at all (a clenched lump, no thumb) is left as it is:
 * `ok: false` and `why`.
 *
 *   AFKHands.build(T, { pos, index, si, sw, joints, hosts, h }) -> { sides: [right, left], bones: [{ name, parent, at }] } ; si / sw are
 *                          rewritten in place (Uint8, 4 a vertex; new bones are numbered after the hosts). Metres of the body file.
 *   AFKHands.grip(M, sec, o) -> pose    the fingers closed round a thing: sec(y) -> the thing's cross-section (a convex outline, [[d, n] ...]
 *                          in the hand's frame, the thing's own middle its origin) at y along `a`; o { at: [d, n] fixed place, else the best
 *                          is sought against the palm; thumb: false (left out) }. pose { q: [quaternion a bone], c: the thing's middle (figure frame at the bind),
 *                          gap: how far each finger is from it (metres, the hand's size taken out), pen: how deep the worst one is in it }
 *   AFKHands.lay(M)         the empty hand laid on a flat thing against its palm: every finger down on it, the thumb beside them
 *   AFKHands.relax(M, k)    the empty hand: a little curled, the spread taken out; k how much of the curl (1 unless given)
 * ========================================================================== */
(function (root) {
  'use strict';
  var NF = 5;   // thumb, index, middle, ring, little
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b, k) { k = k == null ? 1 : k; return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function unit(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function lerp(a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function median(a) { a = a.slice().sort(function (p, q) { return p - q; }); return a.length ? a[a.length >> 1] : 0; }
  // a turn about a unit axis
  function rot(v, k, t) { var c = Math.cos(t), s = Math.sin(t), x = cross(k, v), q = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * q, v[1] * c + x[1] * s + k[1] * q, v[2] * c + x[2] * s + k[2] * q]; }

  // ---------------------------------------------------------------- one hand read from the mesh
  function read(o, side, mitt, from) {   // (from: how far up the arm from the wrist landmark the walk begins - some landmarks lie past the thumb's root)
    var s = side < 0 ? 'R' : 'L', J = o.joints, W = J['wr' + s], F = J['hand' + s], k = (o.h || 1.75) / 1.75, hi = o.hosts.indexOf('hand' + side);
    var fail = function (why) { return { ok: false, side: side, why: why }; };
    if (!W || !F || hi < 0) return fail('no landmarks');
    var ax = unit(sub(F, W)), V = o.V, n = V.length, i, j, t; from = (from || 0) * k;
    // the hand's surface: triangles past the wrist and near it, in one piece
    var inR = new Uint8Array(n), al = new Float32Array(n);
    for (i = 0; i < n; i++) { var D0 = sub(V[i], W); al[i] = dot(D0, ax); inR[i] = al[i] > -0.012 * k - from && len(D0) < 0.27 * k ? 1 : 0; }
    var adj = new Array(n), tris = [], ix = o.tri;
    var link = function (a, b) { (adj[a] = adj[a] || []); if (adj[a].indexOf(b) < 0) adj[a].push(b); };
    for (t = 0; t < ix.length; t += 3) {
      var a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (!inR[a] || !inR[b] || !inR[c]) continue;
      tris.push(a, b, c); link(a, b); link(b, a); link(b, c); link(c, b); link(c, a); link(a, c);
    }
    var comp = new Int32Array(n).fill(-1), best = -1, bw = 0, nc = 0;
    for (i = 0; i < n; i++) {
      if (!adj[i] || comp[i] >= 0) continue;
      var st = [i], q = 0; comp[i] = nc;
      while (st.length) { var v = st.pop(); if (o.hw[side < 0 ? 0 : 1][v] > 0.5) q++; adj[v].forEach(function (u) { if (comp[u] < 0) { comp[u] = nc; st.push(u); } }); }
      if (q > bw) { bw = q; best = nc; } nc++;
    }
    if (best < 0 || bw < 60) return fail('no hand surface');
    // the distance from the wrist along the skin
    var D = new Float64Array(n).fill(1e9), heap = [], push = function (d, v) { heap.push([d, v]); var x = heap.length - 1; while (x > 0) { var p = (x - 1) >> 1; if (heap[p][0] <= heap[x][0]) break; var h0 = heap[p]; heap[p] = heap[x]; heap[x] = h0; x = p; } };
    var pop = function () { var r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; var x = 0; for (;;) { var m = 2 * x + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++; if (heap[x][0] <= heap[m][0]) break; var h0 = heap[m]; heap[m] = heap[x]; heap[x] = h0; x = m; } } return r; };
    var mine = []; for (i = 0; i < n; i++) if (comp[i] === best) { mine.push(i); if (al[i] < 0.012 * k - from) { D[i] = 0; push(0, i); } }
    if (!heap.length) return fail('no wrist');
    while (heap.length) { var e = pop(); if (e[0] > D[e[1]]) continue; adj[e[1]].forEach(function (u) { var nd = e[0] + len(sub(V[u], V[e[1]])); if (nd < D[u] - 1e-9) { D[u] = nd; push(nd, u); } }); }
    if (from) mine.forEach(function (v) { if (D[v] < 1e8) D[v] -= from; });   // (counted from the landmark all the same)
    // the merge tree: tips and where their fingers join
    var ord = mine.filter(function (v) { return D[v] < 1e8; }).sort(function (p, q) { return D[q] - D[p]; }), par = new Int32Array(n).fill(-1), top = {}, bars = [];
    var find = function (x) { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    ord.forEach(function (v) {
      var rs = []; adj[v].forEach(function (u) { if (par[u] >= 0) { var r = find(u); if (rs.indexOf(r) < 0) rs.push(r); } });
      if (!rs.length) { par[v] = v; top[v] = v; return; }
      rs.sort(function (p, q) { return D[top[q]] - D[top[p]]; }); par[v] = rs[0];
      for (var i = 1; i < rs.length; i++) { bars.push({ tip: top[rs[i]], g: D[top[rs[i]]], w: D[v] }); par[rs[i]] = rs[0]; }
    });
    if (!ord.length) return fail('no hand surface');
    bars.push({ tip: ord[0], g: D[ord[0]], w: 0, root: true });
    bars.forEach(function (b) { b.p = V[b.tip]; b.len = b.g - b.w; }); bars.sort(function (p, q) { return q.len - p.len; });
    var G = bars[0].g; if (G < 0.07 * k) return fail('too small');
    // the thumb: a long piece near the front (the hands hang with the thumb forward) that joins low and ends short of the others
    var strong = bars.filter(function (b) { return b.len > 0.03 * G + 0.002 * k; }), th = null, ts = -1e9;
    // (more than five long pieces: a spur of skin near the wrist is none)
    var big = strong.filter(function (b) { return b.len > 0.1 * G; }); if (big.length > 5) { big.sort(function (p, q) { return p.g - q.g; }); bars = bars.filter(function (b) { return b !== big[0]; }); strong = strong.filter(function (b) { return b !== big[0]; }); }
    strong.forEach(function (b) { if (b.root || b.g > 0.93 * G || b.len < 0.1 * G) return; var sc = (b.p[2] - W[2]) / G - 0.7 * b.w / G; if (sc > ts) { ts = sc; th = b; } });
    if (!th) return fail('no thumb');
    // the four fingers: the longest pieces, their tips apart across the hand (across: square to the hand's line and to the way the fingers curl)
    var rest = bars.filter(function (b) { return b !== th && b.g > 0.4 * G && b.len > 0.001 * G && (b.len > 0.03 * G || b.g > 0.8 * G); }), pick = [], e1 = null;
    var tipsAxis = function (L) {   // the main way the tips lie apart, square to the hand's line, toward the thumb
      var m = [0, 0, 0], i, cc = [0, 0, 0, 0, 0, 0]; L.forEach(function (b) { m = add(m, b.p, 1 / L.length); });
      L.forEach(function (b) { var q = sub(b.p, m); q = add(q, ax, -dot(q, ax)); cc[0] += q[0] * q[0]; cc[1] += q[0] * q[1]; cc[2] += q[0] * q[2]; cc[3] += q[1] * q[1]; cc[4] += q[1] * q[2]; cc[5] += q[2] * q[2]; });
      var x = [0.2, 0.05, 1]; for (i = 0; i < 40; i++) x = unit([cc[0] * x[0] + cc[1] * x[1] + cc[2] * x[2], cc[1] * x[0] + cc[3] * x[1] + cc[4] * x[2], cc[2] * x[0] + cc[4] * x[1] + cc[5] * x[2]]);
      x = unit(add(x, ax, -dot(x, ax))); return dot(x, sub(th.p, m)) < 0 ? x.map(function (q) { return -q; }) : x;
    };
    if (mitt) { pick = []; e1 = unit(add([0, 0, 1], ax, -ax[2])); for (i = 0; i < 4; i++) pick.push({ tip: ord[0], g: G, w: 0.98 * G, len: 0.02 * G, p: V[ord[0]] }); }
    var sureTips = mitt ? pick : rest.filter(function (b) { return b.len > 0.05 * G; }); if (sureTips.length < 2) return fail('the fingers are one lump');
    if (!mitt) e1 = tipsAxis(sureTips.slice(0, 4));
    if (!mitt) rest.forEach(function (b) { if (pick.length >= 4) return; if (pick.every(function (q) { return len(sub(q.p, b.p)) > 0.075 * G; })) pick.push(b); });
    // (one short: two fingers grown together to their ends - the furthest skin that lies a finger's breadth from the tips there are)
    if (pick.length === 3) {
      var ns = ord.filter(function (v) { return D[v] > 0.7 * G && pick.every(function (q) { return len(sub(q.p, V[v])) > 0.095 * G; }) && len(sub(th.p, V[v])) > 0.12 * G; });
      if (ns.length) pick.push({ tip: ns[0], g: D[ns[0]], w: D[ns[0]] - 0.004 * G, p: V[ns[0]], len: 0.004 * G, made: true });
    }
    if (pick.length < 4) return fail(pick.length + ' fingers of 4');
    pick.sort(function (p, q) { return dot(q.p, e1) - dot(p.p, e1); });   // index first
    if (!mitt && pick.filter(function (b) { return b.len > 0.05 * G; }).length < 2) return fail('the fingers are one lump');
    // each finger's own skin above its join
    var lab = new Int8Array(n).fill(-1);
    var flood = function (b, id, lo) { var st = [b.tip]; lab[b.tip] = id; while (st.length) { var v = st.pop(); adj[v].forEach(function (u) { if (lab[u] === -1 && D[u] > lo) { lab[u] = id; st.push(u); } }); } };
    flood(th, 0, th.w + 0.003 * k); if (!mitt) pick.forEach(function (b, i) { if (!b.root) flood(b, i + 1, b.w + 0.003 * k); });
    // (the longest piece has no join of its own: its skin above the highest join of the picked ones beside it)
    pick.forEach(function (b, i) { if (!b.root || mitt) return; var hiJ = 0; pick.forEach(function (c) { if (c !== b) hiJ = Math.max(hiJ, c.w); }); b.w = Math.min(hiJ, b.g * 0.94); flood(b, i + 1, b.w + 0.003 * k); });
    // the knuckles' distances: the middle finger's length from where the free fingers join, else from the hand's own size
    var mid = pick[1].g > pick[2].g ? pick[1] : pick[2], webs = pick.filter(function (b) { return b.len > 0.14 * G; }).map(function (b) { return b.w; }), Lm;
    Lm = mitt ? 0.52 * G : webs.length >= 2 ? clamp(1.32 * (mid.g - median(webs)), 0.44 * mid.g, 0.56 * mid.g) : 0.5 * mid.g;
    var m0 = mid.g - Lm, mk = [m0, m0, m0 - 0.02 * G, m0 - 0.05 * G].map(function (m, i) { return Math.min(m, pick[i].g - (i === 3 ? 0.55 : 0.68) * Lm); });
    // the middle lines: the middles of the cross-sections from the tip down to the knuckle; below its own join a finger's part of the
    // section is what lies nearest its line across the hand
    var seg = function (lv, id, y0, hw, e) {   // the middle of the skin's crossing at distance lv
      var S = [0, 0, 0], w = 0;
      for (var t = 0; t < tris.length; t += 3) {
        var P = [], a = [tris[t], tris[t + 1], tris[t + 2]]; if (comp[a[0]] !== best) continue;
        for (var q = 0; q < 3; q++) { var u = a[q], v = a[(q + 1) % 3]; if ((D[u] > lv) === (D[v] > lv)) continue; P.push(lerp(V[u], V[v], (lv - D[u]) / (D[v] - D[u]))); }
        if (P.length < 2) continue;
        var tv = D[a[0]] > D[a[1]] ? (D[a[0]] > D[a[2]] ? a[0] : a[2]) : (D[a[1]] > D[a[2]] ? a[1] : a[2]);
        if (id >= 0 ? lab[tv] !== id : lab[tv] === 0) continue;
        var m = lerp(P[0], P[1], 0.5); if (id < 0 && Math.abs(dot(m, e) - y0) > hw) continue;
        var l = len(sub(P[0], P[1])); S = add(S, m, l); w += l;
      }
      return w > 0.004 * k ? S.map(function (x) { return x / w; }) : null;
    };
    var line = function (b, id, lo) {
      var L = [b.p], y = dot(b.p, e1), step = 0.004 * k, sp = 0;
      pick.forEach(function (q) { sp = Math.max(sp, Math.abs(dot(q.p, e1) - dot(pick[1].p, e1))); }); sp = clamp(sp / 2 / 1.9, 0.004 * k, 0.012 * k);
      for (var g = b.g - 0.005 * k; g > lo; g -= step) {
        if (mitt) { var mm = seg(g, -1, 0, 1e9, e1); if (mm) { if (L.length === 1 && L[0] === b.p) L = [add(mm, unit(sub(b.p, mm)), 0.3 * len(sub(b.p, mm)))]; L.push(mm); } continue; }
        var own = g > b.w + 0.004 * k, m = seg(g, own ? id : -1, y, sp, e1);
        if (!m) continue;
        if (!own) m = add(m, e1, y - dot(m, e1));   // (kept on its own line across the hand: the half-section's middle wanders)
        else y = dot(m, e1);
        L.push(m);
      }
      return L;
    };
    // smoothed and cut to the length wanted
    var tidy = function (L) { for (var r = 0; r < 3; r++) L = L.map(function (p, i) { return i && i < L.length - 1 ? lerp(p, lerp(L[i - 1], L[i + 1], 0.5), 0.5) : p; }); return L; };
    var at = function (L, s) { for (var i = 1; i < L.length; i++) { var d = len(sub(L[i], L[i - 1])); if (s <= d) return lerp(L[i - 1], L[i], s / (d || 1)); s -= d; } var a = L[L.length - 1], b = L[Math.max(0, L.length - 3)]; return add(a, unit(sub(a, b)), s); };
    var total = function (L) { var s = 0; for (var i = 1; i < L.length; i++) s += len(sub(L[i], L[i - 1])); return s; };
    var fin = [], F0 = null;
    for (i = 0; i < 4; i++) {
      var Lf = tidy(line(pick[i], i + 1, mk[i])), T0 = total(Lf); if (Lf.length < 4 || T0 < 0.1 * G) return fail('a finger too short');
      fin.push({ L: Lf, len: T0 });
    }
    // the thumb's line: its own skin, and on into the ball of the thumb toward the wrist
    var Lt = tidy(line(th, 0, th.w + 0.002 * k)), tl = total(Lt); if (Lt.length < 3 || tl < 0.015 * k) return fail('the thumb too short');
    // the frame
    var kn = fin.map(function (f) { return at(f.L, f.len); });
    // (fingers grown together tell little of where their knuckles are: those set evenly across the hand)
    var thick = clamp(0.06 * G, 0, 1), KA = unit(add(unit(add(sub(kn[0], kn[3]), sub(kn[1], kn[2]), 0.5)), [0, 0, 1], 0.3)), kc = lerp(lerp(kn[0], kn[3], 0.5), lerp(kn[1], kn[2], 0.5), 0.5), gapK = clamp(dot(sub(kn[0], kn[3]), KA) / 3, 1.6 * thick, 3 * thick);
    // (one lump of fingers: four alike side by side, all bent as one)
    if (mitt) { KA = e1; kn = kn.map(function (p, i) { var sh = KA.map(function (x) { return x * 1.75 * thick * (1.5 - i); }); fin[i].L = fin[i].L.map(function (q) { return add(q, sh); }); fin[i].shift = [0, 0, 0]; return add(p, sh); }); }
    else kn.forEach(function (p, i) {
      var fused = pick[i].len < 0.1 * G, want = gapK * (1.5 - i), y = dot(sub(p, kc), KA), lim = fused ? 0 : 1.2 * thick, dy = clamp(y, want - lim, want + lim) - y;
      if (fused) { var q = [0, 0, 0], w = 0; kn.forEach(function (r, j) { if (j !== i && pick[j].len >= 0.1 * G) { q = add(q, r); w++; } }); if (w > 1) { q = q.map(function (x) { return x / w; }); var off = sub(q, p); off = add(off, KA, -dot(off, KA)); p = kn[i] = add(p, off, 0.6); } }
      kn[i] = add(p, KA, dy); fin[i].shift = sub(kn[i], at(fin[i].L, fin[i].len));
    });
    var KC = [0, 0, 0]; kn.forEach(function (p) { KC = add(KC, p, 0.25); });
    var aK = unit(add(unit(add(sub(kn[0], kn[3]), sub(kn[1], kn[2]), 0.5)), [0, 0, 1], 0.3)), dK = unit(add(unit(sub(KC, W)), ax, 0.8)); dK = unit(add(dK, aK, -dot(dK, aK)));
    var nK = cross(aK, dK), bend = 0; fin.forEach(function (f, i) { bend += dot(sub(f.L[0], kn[i]), nK); }); bend += dot(sub(th.p, KC), nK) * 0.5;
    if (bend < 0) nK = nK.map(function (x) { return -x; });
    // (`a` turned square to the way the fingers themselves go, their mean from knuckle to middle)
    var fr = { a: aK, d: dK, n: nK, o: KC };
    // the joints: knuckle, 47% and 74% of the way, tip (the tip's middle: a finger's half thickness inside its end)
    fin.forEach(function (f, i) {
      var d = [], v, r;
      f.j = [kn[i], add(at(f.L, f.len * 0.53), f.shift, pick[i].len < 0.1 * G ? 0.55 : 0.2), add(at(f.L, f.len * 0.26), f.shift, pick[i].len < 0.1 * G ? 0.15 : 0), null, f.L[0]];
      ord.forEach(function (v) { if (lab[v] === i + 1) { var q = near(V[v], f.j[1], f.j[2]); if (q.u > 0 && q.u < 1) d.push(q.d); } });
      if (d.length < 5) ord.forEach(function (v) { if (lab[v] === i + 1) { var q = near(V[v], f.j[2], f.j[4]); if (q.u > 0 && q.u < 0.6) d.push(q.d); } });
      f.t = clamp(d.length ? median(d) : 0.05 * G, 0.032 * G, 0.075 * G); f.j[3] = lerp(f.j[4], f.j[2], Math.min(0.5, f.t / Math.max(1e-4, len(sub(f.j[4], f.j[2])))));
    });
    var tm = median(fin.map(function (f) { return f.t; })); fin.forEach(function (f) { f.t = clamp(f.t, tm * 0.8, tm * 1.2); });
    var Lth = clamp(tl * 1.35, 0.2 * G, 0.36 * G), dt = []; ord.forEach(function (v) { if (lab[v] === 0) { var q = near(V[v], at(Lt, tl * 0.75), at(Lt, tl * 0.2)); if (q.u > 0 && q.u < 1) dt.push(q.d); } });
    var tt = clamp(dt.length ? median(dt) : tm * 1.15, tm * 0.95, tm * 1.5), base = add(add(W, dK, 0.09 * G), aK, 0.07 * G), t1 = at(Lt, Math.min(tl * 0.96, Lth)); if (Lth > tl * 0.96) t1 = add(t1, unit(sub(base, t1)), Math.min(Lth - tl * 0.96, 0.5 * len(sub(base, t1))));
    var thumb = { L: Lt, len: Lth, t: tt, j: [lerp(base, t1, 0.25), t1, at(Lt, tl * 0.46), null, Lt[0]] }; thumb.j[3] = lerp(thumb.j[4], thumb.j[2], Math.min(0.5, tt / Math.max(1e-4, len(sub(thumb.j[4], thumb.j[2])))));
    // the palm's surface: the skin's furthest out along n, between the wrist and the knuckles, away from the thumb's ball
    var ny = [], kd = dot(sub(KC, W), dK), yk = kn.map(function (p) { return dot(sub(p, KC), aK); });
    ord.forEach(function (v) { if (lab[v] >= 0) return; var q = sub(V[v], KC), d = dot(q, dK), y = dot(q, aK); if (d > -0.42 * kd && d < 0.02 * k && y < yk[1] + 0.3 * tm && y > yk[3] - tm) ny.push(dot(q, nK)); });
    ny.sort(function (p, q) { return p - q; }); if (ny.length < 8) return fail('no palm');
    var palm = ny[Math.floor(ny.length * 0.86)];
    fr.palm = clamp(palm, tm * 0.7, tm * 2.4);
    var M = { ok: true, mitt: !!mitt, side: side, k: k, G: G, W: W, frame: fr, f: [thumb].concat(fin), tips: [th].concat(pick).map(function (b) { return [b.g, b.w]; }) };
    M.rest = restOf(M);
    // a reading no hand has (a glove's edge or a fold taken for a finger): left alone
    var odd = null; M.rest.forEach(function (r, i) { if (!r) return; if (Math.abs(r.sp) > 0.75) odd = 'spread'; r.an.forEach(function (a, q) { var b = a - (q ? r.an[q - 1] : 0); if (b < [-0.45, -0.9, -1.3][q] || b > 1.75) odd = 'a joint bent the wrong way'; }); });
    var a0 = M.rest.slice(1).map(function (r) { return r.an[0]; }); if (Math.max.apply(null, a0) - Math.min.apply(null, a0) > 1.1) odd = 'the fingers point every way';
    var tw = sub(th.p, KC); tw = unit(add(tw, dK, -dot(tw, dK))); if (aK[2] < 0.15 || dot(aK, add(tw, nK, -0.5 * dot(tw, nK))) < 0.15) odd = 'the knuckles do not lie across'; if (odd) return fail(odd);
    // (how plainly the fingers stand apart, less their spread: build takes the best of its readings)
    M.score = 0; [th].concat(pick).forEach(function (b) { M.score += Math.min(0.35, (b.g - Math.max(0, b.w)) / G); }); M.rest.forEach(function (r) { if (r) M.score -= 0.25 * Math.abs(r.sp); });
    M.near = near; M.lab = lab; M.D = D; M.mk = mk; M.th = th; M.pick = pick; M.ord = ord;
    return M;
  }
  function near(p, a, b) { var ab = sub(b, a), u = dot(sub(p, a), ab) / (dot(ab, ab) || 1e-9), c = clamp(u, 0, 1); return { u: u, d: len(sub(p, add(a, ab, c))) }; }

  // the fingers as the mesh has them, in the hand's frame: the spread `sp` (a turn about `axs` that squares a finger to `a`), its joints with
  // the spread taken out (P: [d, n] from the knuckles' middle) and the angle of each piece from `d` toward `n`
  function restOf(M) {
    var fr = M.frame;
    M.sg = dot(cross(fr.a, fr.d), fr.n) < 0 ? -1 : 1;
    return M.f.map(function (f, i) {
      if (!i) return null;
      var v = sub(f.j[3], f.j[0]), y = dot(v, fr.a), u = unit(add(v, fr.a, -y)), sp = Math.atan2(y, len(add(v, fr.a, -y))), axs = unit(cross(u, fr.a));
      var P = f.j.map(function (p) { var q = add(f.j[0], rot(sub(p, f.j[0]), axs, -sp)); q = sub(q, fr.o); return [dot(q, fr.d), dot(q, fr.n)]; }), an = [], l = [];
      for (var s = 0; s < 3; s++) { var a = P[s], b = P[s + 1]; an.push(Math.atan2(b[1] - a[1], b[0] - a[0])); l.push(Math.hypot(b[1] - a[1], b[0] - a[0])); }
      return { sp: sp, axs: axs, an: an, l: l, P: P, y: dot(sub(f.j[0], fr.o), fr.a) };
    });
  }

  // ---------------------------------------------------------------- the weights
  function weigh(o, M, first) {
    var k = M.k, fr = M.frame, hi = o.hosts.indexOf('hand' + M.side), n = o.V.length, B = new Array(n), tm = M.f[2].t;
    // along a finger: how far each of its three bones has taken over at a point (0 the palm; 1, 2, 3 its bones)
    var chain = function (f, p) {
      // (the nearest of the finger's own pieces, then the place along it from the knuckle; each joint blended over a finger's thickness)
      var J = f.j, bu = 0, bd = 1e9, s = 0, acc = 0;
      for (var i = 0; i < 3; i++) { var a = J[i], b = i === 2 ? J[4] : J[i + 1], q = near(p, a, b), L = len(sub(b, a)); if (q.d < bd) { bd = q.d; s = acc + (i === 0 && q.u < 0 ? q.u : i === 2 && q.u > 1 ? q.u : clamp(q.u, 0, 1)) * L; } acc += L; }
      var l1 = len(sub(J[1], J[0])), l2 = l1 + len(sub(J[2], J[1])), w = f.t * 0.95;
      var x1 = smooth((s + w * 0.9) / (2 * w * 0.9)), x2 = smooth((s - l1 + w * 0.75) / (1.5 * w)), x3 = smooth((s - l2 + w * 0.65) / (1.3 * w));
      return { d: bd, s: s, w: [1 - x1, x1 * (1 - x2), x1 * x2 * (1 - x3), x1 * x2 * x3] };
    };
    // (o.wide: a thumb thicker than its line's measure, whose join with the palm was found far up it: its own shaft below the join stayed with
    // the palm and drew out to shards when the thumb closed)
    var T0 = M.f[0];
    M.ord.forEach(function (v) {
      var p = o.V[v], g = M.D[v], lb = M.lab[v], ws = {}, put = function (b, w) { if (w > 0.004) ws[b] = (ws[b] || 0) + w; };
      if (lb === 0) { var c0 = chain(M.f[0], p); c0.w.forEach(function (w, q) { put(q ? first + q - 1 : hi, w); }); B[v] = ws; return; }
      // the ball of the thumb goes with its first bone, less and less toward the palm
      var qb = near(p, T0.j[0], T0.j[1]), wt = smooth(1.35 - qb.d / (T0.t * 1.9)) * smooth((qb.u + 0.1) / 0.75) * (lb > 0 ? 0 : 1);
      if (qb.u > 0.8) wt *= 1 - 0.35 * smooth((qb.u - 1) / 0.5);
      var cs = [], mn = 1e9, i;
      for (i = 1; i < NF; i++) { cs[i] = chain(M.f[i], p); if (cs[i].s > -M.f[i].t && cs[i].d < mn) mn = cs[i].d; }
      // (the thumb's own shaft below its join, where a web of skin ties it to the palm)
      var cT = chain(T0, p), dT = cT.d / T0.t, dF = mn / tm, sT = lb > 0 || cT.s < 0.35 * len(sub(T0.j[1], T0.j[0])) ? 0 : smooth(1.45 - dT) * smooth((dF - dT) / 0.9 + 0.5) * (g > M.th.w - 0.16 * M.G ? 1 : 0);
      if (o.wide && lb < 0) sT = Math.max(sT, smooth(3 - dT) * smooth((dF - dT) / 0.9 + 0.5) * smooth((g - M.th.w + 0.24 * M.G) / (0.14 * M.G)));
      var tot = 0, mu = [0, 0, 0, 0, 0], own = lb > 0 && g > M.pick[lb - 1].w + 0.008 * k;
      for (i = 1; i < NF; i++) { mu[i] = own ? (i === lb ? 1 : 0) : Math.max(0, 1 - (cs[i].d - mn) / (tm * 0.7)); tot += mu[i]; }
      // (skin of the palm close to a curled fingertip is the palm's: by its distance from the wrist it is short of the knuckles)
      var low = g < M.mk[3] - tm * 1.2 || !tot;
      for (i = 1; i < NF && !low; i++) {
        if (!mu[i]) continue; var c1 = cs[i], w = c1.w.slice(), m = mu[i] / tot;
        // (not its own skin: no further along the finger than its distance from the wrist allows)
        if (lb <= 0) { var top = M.mk[i - 1] + c1.s, off = smooth((Math.abs(g - top) - tm * 2) / (tm * 2)); w = [w[0] + (1 - w[0]) * off, w[1] * (1 - off), w[2] * (1 - off), w[3] * (1 - off)]; }
        w.forEach(function (x, q) { put(q ? first + 3 * i + q - 1 : hi, x * m); });
      }
      if (low) put(hi, 1);
      if (sT > 0) { Object.keys(ws).forEach(function (b) { ws[b] *= 1 - sT; }); cT.w.forEach(function (w, q) { put(q ? first + q - 1 : hi, w * sT); }); wt *= 1 - sT; }
      if (wt > 0) { Object.keys(ws).forEach(function (b) { ws[b] *= 1 - wt; }); put(first, wt); }
      B[v] = ws;
    });
    return B;
  }

  function build(T, o) {
    // points at one place (the uv seams) as one
    var P = o.pos, n = P.length / 3, map = {}, W = new Int32Array(n), V = [], i, j;
    for (i = 0; i < n; i++) { var key = P[i * 3].toFixed(5) + ',' + P[i * 3 + 1].toFixed(5) + ',' + P[i * 3 + 2].toFixed(5), q = map[key]; if (q === undefined) { q = map[key] = V.length; V.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); } W[i] = q; }
    var tri = []; for (i = 0; i < o.index.length; i += 3) { var a = W[o.index[i]], b = W[o.index[i + 1]], c = W[o.index[i + 2]]; if (a !== b && b !== c && a !== c) tri.push(a, b, c); }
    var hidx = [o.hosts.indexOf('hand-1'), o.hosts.indexOf('hand1')], hw = [new Float32Array(V.length), new Float32Array(V.length)];
    for (i = 0; i < n; i++) for (j = 0; j < 4; j++) for (var s = 0; s < 2; s++) if (o.si[i * 4 + j] === hidx[s]) hw[s][W[i]] = Math.max(hw[s][W[i]], o.sw[i * 4 + j] / 255);
    o.V = V; o.tri = tri; o.hw = hw;
    var bones = [], sides = [-1, 1].map(function (sd) {
      var M; try {
        [false, true].some(function (mitt) {
          [0, 0.03, 0.06].forEach(function (from) { var R = read(o, sd, mitt, from); if (o.debug) console.log(sd, mitt, from, R.ok, R.why || '', (R.score || 0).toFixed(3)); if (R.ok && (!M || !M.ok || R.score > M.score + (mitt ? 9 : 0.03))) { if (M) R.why = M.why; M = R; } else if (!M) M = R; });
          return M.ok;
        });
      } catch (e) { M = { ok: false, side: sd, why: 'error ' + (e && e.message) }; }
      if (!M.ok) return M;
      var first = o.hosts.length + bones.length, B = weigh(o, M, first), hi = o.hosts.indexOf('hand' + sd);
      M.f.forEach(function (f, i) { for (var q = 0; q < 3; q++) bones.push({ name: 'hand' + sd + ':' + ['thumb', 'index', 'middle', 'ring', 'little'][i] + (q + 1), parent: q ? first + 3 * i + q - 1 : hi, at: f.j[q] }); });
      M.first = first;
      // the hand bone's share of each point (all of it past the knuckles: the arm has no say in a finger) dealt out
      for (var v = 0; v < n; v++) {
        var ws = B[W[v]]; if (!ws) continue;
        var ent = [], hs = 0, fingers = 0, b;
        for (b in ws) if (+b !== hi) fingers += ws[b];
        for (var j = 0; j < 4; j++) if (o.si[v * 4 + j] === hi) hs += o.sw[v * 4 + j] / 255;
        var tk = Math.max(hs, Math.min(1, fingers * 1.5));
        for (j = 0; j < 4; j++) if (o.si[v * 4 + j] !== hi && o.sw[v * 4 + j]) ent.push([o.si[v * 4 + j], o.sw[v * 4 + j] / 255 * (hs < 1 ? (1 - tk) / (1 - hs) : 0)]);
        for (b in ws) ent.push([+b, ws[b] * tk]);
        ent.sort(function (p, q) { return q[1] - p[1]; }); ent = ent.slice(0, 4); var tot = 0; ent.forEach(function (e) { tot += e[1]; }); if (!(tot > 0)) continue;
        var left = 255; for (j = 3; j >= 0; j--) { var e2 = ent[j], w = e2 ? Math.round(e2[1] / tot * 255) : 0; if (j === 0) w = left; else { w = Math.min(w, left); left -= w; } o.si[v * 4 + j] = e2 ? e2[0] : hi; o.sw[v * 4 + j] = w; }
      }
      ['lab', 'D', 'ord', 'near', 'pick', 'th', 'mk'].forEach(function (q) { if (!o.debug) delete M[q]; });
      return M;
    });
    return { sides: sides, bones: bones };
  }

  // ---------------------------------------------------------------- the poses
  // quaternions as [x, y, z, w]
  function qAx(k, t) { var s = Math.sin(t / 2); return [k[0] * s, k[1] * s, k[2] * s, Math.cos(t / 2)]; }
  function qMul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
  function qInv(a) { return [-a[0], -a[1], -a[2], a[3]]; }
  function qRot(q, v) { var t = cross(q, v).map(function (x) { return 2 * x; }); return add(add(v, t, q[3]), cross(q, t)); }
  // the finger's three turns that set its pieces at the angles T (from `d` toward `n`), `sp` of the spread left in
  function fingerQ(M, i, T, sp) {
    var r = M.rest[i], a = M.frame.a, S = qAx(r.axs, -r.sp * (1 - (sp || 0))), A = T.map(function (t, s) { return qMul(qAx(a, M.sg * (t - r.an[s])), S); });
    return [A[0], qMul(qInv(A[0]), A[1]), qMul(qInv(A[1]), A[2])];
  }
  // a finger's middle line at those angles, 2D
  function chain2(r, T) { var P = [r.P[0]]; for (var s = 0; s < 3; s++) P.push([P[s][0] + Math.cos(T[s]) * r.l[s], P[s][1] + Math.sin(T[s]) * r.l[s]]); return P; }
  // how far a point is outside a convex outline (less than 0: inside)
  function sdf(H, x, y) {
    var n = H.length, inn = -1e9, out = 1e9, i, any = false;
    if (n === 1) return Math.hypot(x - H[0][0], y - H[0][1]);
    for (i = 0; i < n; i++) {
      var a = H[i], b = H[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey) || 1e-9, px = x - a[0], py = y - a[1], s = (px * ey - py * ex) / L, u = clamp((px * ex + py * ey) / (L * L), 0, 1);
      inn = Math.max(inn, s); if (s > 0) any = true; out = Math.min(out, Math.hypot(px - ex * u, py - ey * u));
    }
    return any || n < 3 ? out : inn;
  }
  // the convex outline round points (counter-clockwise)
  function hull(P) {
    P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); if (P.length < 3) return P;
    var half = function (Q) { var h = []; Q.forEach(function (p) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); }); h.pop(); return h; };
    return half(P).concat(half(P.slice().reverse()));
  }
  // an outline of no more than n corners (those that show least left out)
  function thin(H, n) { H = H.slice(); while (H.length > n) { var b = 0, bA = 1e9; for (var i = 0; i < H.length; i++) { var p = H[(i + H.length - 1) % H.length], q = H[i], r = H[(i + 1) % H.length], A = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); if (A < bA) { bA = A; b = i; } } H.splice(b, 1); } return H; }
  var RAD = [1, 0.96, 0.92, 0.88];
  // the angles that lay one finger on the outline H (its middle at c): nothing in it, each piece as near as it comes, the fingertip off the palm
  function close(M, i, H, c, rough, like) {   // (like: how far round the others go: the fingers of a hand go together)
    var r = M.rest[i], t = M.f[i].t, tm = M.f[2].t, pl = M.frame.palm, X = [[0, 0.45], [0, 0.75], [0, 1], [1, 0.5], [1, 1], [2, 0.5], [2, 1]];
    var cost = function (a, b, e) {
      var P = chain2(r, [a, a + b, a + b + e]), E = 0, g1 = 1e9, g2 = 1e9, g3 = 1e9;
      for (var q = 0; q < 7; q++) {
        var s = X[q][0], u = X[q][1], x = P[s][0] + (P[s + 1][0] - P[s][0]) * u, y = P[s][1] + (P[s + 1][1] - P[s][1]) * u, rr = t * (RAD[s] + (RAD[s + 1] - RAD[s]) * u), g = (sdf(H, x - c[0], y - c[1]) - rr) / tm;
        if (g < 0) E += 60 * g * g; if (s === 0) g1 = Math.min(g1, g); else if (s === 1) g2 = Math.min(g2, g); else g3 = Math.min(g3, g);
        if (s && x < 0.3 * r.l[0]) { var pg = (y - pl - rr * 0.8) / tm; if (pg < 0) E += 40 * pg * pg; }
      }
      // (the pads against it, not the nails: the thing's middle on the inner side of the two end pieces)
      for (q = 1; q < 3; q++) { var th = q === 1 ? a + b : a + b + e, mx = (P[q][0] + P[q + 1][0]) / 2, my = (P[q][1] + P[q + 1][1]) / 2, vx = c[0] - mx, vy = c[1] - my, si = (-vx * Math.sin(th) + vy * Math.cos(th)) / (Math.hypot(vx, vy) + 1e-6); if (si < 0.2) E += 1.5 * (0.2 - si) * (0.2 - si); }
      g1 = Math.max(0, g1); g2 = Math.max(0, g2); g3 = Math.max(0, g3);
      return E + 0.25 * g1 * g1 + g2 * g2 + 1.3 * g3 * g3 + 0.05 * (e - 0.55 * b) * (e - 0.55 * b) + 0.02 * a * a + (like == null ? 0 : 0.6 * (a + b + e - like) * (a + b + e - like)) + (a + b + e > 3.9 ? 2 * Math.pow(a + b + e - 3.9, 2) : 0);
    };
    var lo = [-0.2, 0.05, 0.02], hi = [1.6, 1.85, 1.2], bst = null, bE = 1e9, a, b, e;
    for (a = 0; a <= 6; a++) for (b = 0; b <= 6; b++) for (e = 0; e <= 2; e++) { var x = [lo[0] + (hi[0] - lo[0]) * a / 6, lo[1] + (hi[1] - lo[1]) * b / 6, lo[2] + (hi[2] - lo[2]) * e / 2], E = cost(x[0], x[1], x[2]); if (E < bE) { bE = E; bst = x; } }
    for (var h = 0.16; h > (rough ? 0.03 : 0.004); h *= 0.6) for (var it = 0, mv = true; it < 3 && mv; it++) for (var q = 0, mv = false; q < 3; q++) for (var sg = -1; sg < 2; sg += 2) { var y = bst.slice(); y[q] = clamp(y[q] + sg * h, lo[q], hi[q]); var E2 = cost(y[0], y[1], y[2]); if (E2 < bE) { bE = E2; bst = y; mv = true; } }
    if (rough) return { E: bE };
    var T = [bst[0], bst[0] + bst[1], bst[0] + bst[1] + bst[2]], P = chain2(r, T), gap = 1e9, pen = 0;
    for (q = 0; q < 7; q++) { var s = X[q][0], u = X[q][1], g = sdf(H, P[s][0] + (P[s + 1][0] - P[s][0]) * u - c[0], P[s][1] + (P[s + 1][1] - P[s][1]) * u - c[1]) - t * (RAD[s] + (RAD[s + 1] - RAD[s]) * u); pen = Math.max(pen, -g); if (s) gap = Math.min(gap, g); }
    return { E: bE, T: T, P: P, gap: gap, pen: pen };
  }
  // the thumb round the other side: over the thing, or over the fingers that lie on it
  function closeThumb(M, sec, c, F) {
    var fr = M.frame, f = M.f[0], tm = M.f[2].t, J = f.j, caps = [], j0 = J[0];
    var loc = function (p) { var q = sub(p, fr.o); return [dot(q, fr.d), dot(q, fr.n), dot(q, fr.a)]; };
    F.forEach(function (o, i) { for (var s = 0; s < 3; s++) caps.push([[o.P[s][0], o.P[s][1], M.rest[i + 1].y], [o.P[s + 1][0], o.P[s + 1][1], M.rest[i + 1].y], M.f[i + 1].t * (RAD[s] + RAD[s + 1]) / 2]); });
    var dir = unit(sub(J[3], J[0])), fx = unit(add(fr.a, dir, -dot(fr.a, dir))), ys = M.rest[1].y;   // (the thumb's own bend: about the line across the palm, toward the fingers)
    var pose = function (x) {
      var q0 = qMul(qMul(qAx(fr.a, x[0]), qAx(fr.d, x[1])), qAx(fr.n, x[2])), q1 = qMul(q0, qAx(fx, x[3])), q2 = qMul(q1, qAx(fx, x[4]));
      var p1 = add(j0, qRot(q0, sub(J[1], j0))), p2 = add(p1, qRot(q1, sub(J[2], J[1]))), p3 = add(p2, qRot(q2, sub(J[3], J[2])));
      return { q: [q0, qMul(qInv(q0), q1), qMul(qInv(q1), q2)], p: [j0, p1, p2, p3] };
    };
    var info = function (x) {
      var P = pose(x), L = P.p.map(loc), pen = 0, tip = 1e9, on = 1e9;
      for (var q = 0; q < 6; q++) {
        var s = q < 3 ? 1 : 2, u = [0.35, 0.7, 1, 0.4, 0.7, 1][q], p = lerp(L[s], L[s + 1], u), rr = f.t * (s === 1 ? 0.95 : 0.88), g = sdf(sec(p[2]), p[0] - c[0], p[1] - c[1]) - rr;
        on = Math.min(on, g); for (var k = 0; k < caps.length; k++) g = Math.min(g, near(p, caps[k][0], caps[k][1]).d - caps[k][2] - rr * 0.92);
        var pg = p[1] - fr.palm - rr * 0.7; if (p[0] < 0.2 * M.G * 0 && p[2] < ys) g = Math.min(g, pg);
        if (g < 0) pen += g * g; if (s === 2) tip = Math.min(tip, g);
      }
      return { P: P, L: L, pen: pen / tm / tm, tip: tip, on: on };
    };
    var cost = function (x) {
      var I = info(x), y = I.L[3][2] - (ys - 1.0 * tm), g = Math.max(0, I.tip) / tm;
      return 60 * I.pen + 1.5 * g * g + 0.12 * y * y / tm / tm + 0.25 * (x[0] * x[0] + x[1] * x[1] + x[2] * x[2]) + 0.06 * (x[3] * x[3] + x[4] * x[4]) + 0.05 * Math.pow(x[4] - x[3], 2);
    };
    // (the bend's sense: the one that takes the tip toward the fingers' side, -n)
    var t0 = add(J[1], qRot(qAx(fx, 0.3), sub(J[3], J[1]))), sn = dot(sub(t0, J[3]), fr.n) < 0 ? 1 : -1, lim = [[-0.75, 0.75], [-0.75, 0.75], [-0.75, 0.75], sn > 0 ? [-0.3, 0.9] : [-0.9, 0.3], sn > 0 ? [-0.25, 1.15] : [-1.15, 0.25]];
    var best = null, bE = 1e9;
    [[0, 0, 0, 0.2 * sn, 0.3 * sn], [0.3, 0.2, 0, 0.2 * sn, 0.5 * sn], [-0.3, -0.2, 0, 0.2 * sn, 0.5 * sn], [0, 0, -0.4, 0.3 * sn, 0.4 * sn]].forEach(function (x) {
      var E = cost(x);
      for (var h = 0.3; h > 0.02; h *= 0.55) for (var it = 0, mv = true; it < 4 && mv; it++) for (var q = 0, mv = false; q < 5; q++) for (var sg = -1; sg < 2; sg += 2) { var y = x.slice(); y[q] = clamp(y[q] + sg * h, lim[q][0], lim[q][1]); var E2 = cost(y); if (E2 < E - 1e-5) { E = E2; x = y; mv = true; } }
      if (E < bE) { bE = E; best = x; }
    });
    var I = info(best); return { q: I.P.q, tip: I.tip, pen: Math.sqrt(I.pen) * tm, L: I.L };
  }
  // where along the fingers' roots a thing lies best (cn: how far off the palm)
  function across(M, sec, H0, cn) {
    var tm = M.f[2].t, bE = 1e9, d0 = 1e9, d1 = -1e9, c; H0.forEach(function (p) { d0 = Math.min(d0, p[0]); d1 = Math.max(d1, p[0]); }); var w = (d1 - d0) / 2;
    for (var q = 0; q <= 8; q++) { var cc = [-w - 0.6 * tm + (w + 0.6 * tm + 0.45 * M.rest[2].l[0]) * q / 8, cn], E = close(M, 2, sec(M.rest[2].y), cc, true).E + close(M, 4, sec(M.rest[4].y), cc, true).E + 0.02 * Math.pow(cc[0] / tm, 2); if (E < bE) { bE = E; c = cc; } }
    return c;
  }
  // (o.fist: a thin handle held in a closed fist, not in a hook of the fingers: moved toward the heel of the hand until the fingertips have
  // turned about that far round it, radians, to where the thumb comes round it too, on the palm's side and with little wringing.
  // fister() -> a step to be called until it says true, one place of ten a call (about 5 ms: grip does them all at once, body3d one a frame); its c the place)
  function fister(M, sec, o, c) {
    var k = -1, tE = 1e9, c0, tm = M.f[2].t, step = function () {
      if (k < 0) { if (!c) { var cn = 1e9; for (var i = 1; i < 5; i++) sec(M.rest[i].y).forEach(function (p) { cn = Math.min(cn, p[1]); }); c = across(M, sec, sec((M.rest[1].y + M.rest[4].y) / 2), M.frame.palm - cn + (o.off || 0)); } c0 = c[0]; k = 0; step.c = c; return false; }
      if (k > 9) return true;
      var cc = [c0 - 0.004 * k * M.k, c[1]], F0 = [1, 2, 3, 4].map(function (i) { return close(M, i, sec(M.rest[i].y), cc); }), t0 = closeThumb(M, sec, cc, F0);
      var E = 6 * Math.max(0, o.fist - F0.reduce(function (a, f) { return a + f.T[2] / 4; }, 0)) + 0.05 * k + 3 * Math.max(0, t0.tip) / tm + 2 * Math.max(0, 0.5 * tm - t0.L[3][1]) / tm;
      E += t0.q.reduce(function (a, q) { return a + Math.acos(Math.min(1, Math.abs(q[3]))); }, 0); if (E < tE) { tE = E; step.c = cc; }
      return ++k > 9;
    };
    return step;
  }
  function grip(M, sec, o) {
    if (!M.ok) return null;
    o = o || {};
    var fr = M.frame, tm = M.f[2].t, ym = (M.rest[1].y + M.rest[4].y) / 2, H0 = sec(ym), c = o.at, i, cn = 1e9;
    // (the thing laid against the palm: its outline's own reach toward it, at each finger)
    for (i = 1; i < 5; i++) sec(M.rest[i].y).forEach(function (p) { cn = Math.min(cn, p[1]); }); cn = fr.palm - cn + (o.off || 0);
    if (!c) c = o.fister ? o.fister.c : across(M, sec, H0, cn);
    if (o.fist && !o.fister) { var fs = fister(M, sec, o, c); while (!fs()) ; c = fs.c; }
    var F = [1, 2, 3, 4].map(function (i) { return close(M, i, sec(M.rest[i].y), c); }), Q = [];
    // (a finger that found itself another way round - folded up before a wide bowl the others lie along - done again with them in mind)
    var all = F.map(function (f) { return f.T[2]; }).sort(function (p, q) { return p - q; }), midT = (all[1] + all[2]) / 2;
    if (!M.mitt) F = F.map(function (f, i) { return Math.abs(f.T[2] - midT) > 0.7 ? close(M, i + 1, sec(M.rest[i + 1].y), c, false, midT) : f; });
    if (M.mitt) { var op = F.reduce(function (a, b) { return b.T[2] < a.T[2] ? b : a; }); F = F.map(function () { return op; }); }
    var th = o.thumb === false ? null : closeThumb(M, sec, c, F);
    if (th) Q = Q.concat(th.q); else Q.push([0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]);
    F.forEach(function (f, i) { Q = Q.concat(fingerQ(M, i + 1, f.T, 0)); });
    return { q: Q, at: c, c: add(add(add(fr.o, fr.d, c[0]), fr.n, c[1]), fr.a, ym), y: ym, gap: F.map(function (f) { return f.gap; }).concat(th ? [th.tip] : []), pen: Math.max.apply(null, F.map(function (f) { return f.pen; })), penT: th ? th.pen : 0, T: F.map(function (f) { return f.T; }) };
  }
  var EASE = [null, [0.22, 0.42, 0.25], [0.28, 0.48, 0.28], [0.34, 0.52, 0.3], [0.4, 0.52, 0.3]];
  function relax(M, k) {
    if (!M.ok) return null;
    var Q = [[0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]]; k = k == null ? 1 : k;
    for (var i = 1; i < 5; i++) { var r = M.rest[i].an, T = [], acc = 0; for (var s = 0; s < 3; s++) { var b = clamp(r[s] - (s ? r[s - 1] : 0), 0.05, 0.75); acc += (b * 0.4 + EASE[i][s] * 0.6) * k; T.push(acc); } Q = Q.concat(fingerQ(M, i, T, 0.3)); }
    return { q: Q, T: null };
  }

  // the hand laid flat: the plane touches the palm; each finger's pieces come down to it (a little arched), the thumb's end too
  function lay(M) {
    if (!M.ok) return null;
    var fr = M.frame, tm = M.f[2].t, h = fr.palm, Q = [], F = [], i;
    var hunt = function (x, lim, cost) { var E = cost(x); for (var st = 0.3; st > 0.006; st *= 0.6) for (var it = 0, mv = true; it < 5 && mv; it++) for (var q = 0, mv = false; q < x.length; q++) for (var sg = -1; sg < 2; sg += 2) { var y = x.slice(); y[q] = clamp(y[q] + sg * st, lim[q][0], lim[q][1]); var E2 = cost(y); if (E2 < E - 1e-6) { E = E2; x = y; mv = true; } } return x; };
    for (i = 1; i < 5; i++) {
      var r = M.rest[i], t = M.f[i].t, x = hunt([0.1, 0.1, 0.05], [[-0.5, 1.1], [-0.5, 0.7], [-0.4, 0.4]], function (x) {
        var P = chain2(r, [x[0], x[0] + x[1], x[0] + x[1] + x[2]]), E = 0; for (var s = 1; s < 4; s++) { var g = (h - P[s][1] - t * RAD[s]) / tm; E += g < 0 ? 40 * g * g : [0, 0.25, 0.6, 1.6][s] * g * g; }
        return E + 0.12 * (x[1] - 0.16) * (x[1] - 0.16) + 0.12 * (x[2] - 0.08) * (x[2] - 0.08) + 0.03 * x[0] * x[0];
      }); F.push([x[0], x[0] + x[1], x[0] + x[1] + x[2]]);
    }
    if (M.mitt) { var op = F.reduce(function (a, b) { return b[2] < a[2] ? b : a; }); F = F.map(function () { return op; }); }
    var f = M.f[0], J = f.j, dir = unit(sub(J[3], J[0])), fx = unit(add(fr.a, dir, -dot(fr.a, dir)));
    var pose = function (x) { var q0 = qMul(qAx(fr.a, x[0]), qAx(fr.d, x[1])), q1 = qMul(q0, qAx(fx, x[2])), q2 = qMul(q1, qAx(fx, x[3])), p1 = add(J[0], qRot(q0, sub(J[1], J[0]))), p2 = add(p1, qRot(q1, sub(J[2], J[1]))), p3 = add(p2, qRot(q2, sub(J[3], J[2]))); return { q: [q0, qMul(qInv(q0), q1), qMul(qInv(q1), q2)], p: [p1, p2, p3] }; };
    var y = hunt([0, 0, 0, 0], [[-0.9, 0.9], [-0.9, 0.9], [-0.35, 0.35], [-0.35, 0.35]], function (x) {
      var P = pose(x).p, E = 0; for (var s = 0; s < 3; s++) { var g = (h - dot(sub(P[s], fr.o), fr.n) - f.t * RAD[s + 1]) / tm; E += g < 0 ? 40 * g * g : [0.05, 0.2, 1][s] * g * g; } return E + 0.3 * (x[0] * x[0] + x[1] * x[1]) + 0.4 * (x[2] * x[2] + x[3] * x[3]);
    });
    Q = pose(y).q; F.forEach(function (T, i) { Q = Q.concat(fingerQ(M, i + 1, T, 0.45)); });
    return { q: Q, T: null };
  }

  root.AFKHands = { build: build, grip: grip, fister: fister, lay: lay, relax: relax, hull: hull, thin: thin, sdf: sdf };
  root.AFKHands._ = { sub: sub, add: add, dot: dot, cross: cross, len: len, unit: unit, lerp: lerp, clamp: clamp, smooth: smooth, rot: rot, near: near, qRot: qRot, qMul: qMul, qInv: qInv, qAx: qAx };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).AFKHands;
