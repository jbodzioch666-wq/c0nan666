/* ==========================================================================
 * DEPTHCRAWL AFK - walk3d.js  (how the hero walks in the 3D places: THREE and the DC3D rig, no rules)
 * ==========================================================================
 * One classic script, one global: AFKWalk. places3d.js says where to (the way from stand to stand), scene3d.js lets it pose the hero.
 *
 * The way is laid out in FOOTPRINTS first: which foot comes down where, turned how, the last two side by side in the stance of the pose that follows. A
 * planted foot is worked out from its print, so it cannot slide; it rolls over heel and toe on it. The body goes over the prints: it is half way
 * between the two feet whenever both are on the ground, with an even speed through those moments. All the rest - how a foot swings, the pelvis's
 * rise, sway and turn, chest, head, arms - is recorded: art/motion/walk.js (tools/afk-motion/walkcycle.py), one man walking slowly and briskly,
 * the two mixed by the pace. Short legs take more steps, in the time a leg of that length swings in.
 * A turn is made of steps too, the foot on the inner side first; a new goal in the middle of a walk counts from the step under way.
 * What is no walk - getting up from a chair, sitting down, going over to a bench's own stance - is a crossing (`cap`) from the pose as it was seen to
 * the new one, the feet set over one after the other.
 *
 *   AFKWalk.ready()            the clip is there (asked for when this is first called); false: the caller keeps its old walk. AFKWalk.off = true: the old one
 *   AFKWalk.STYLE              small differences by class: see there
 *   var w = AFKWalk.create({ T })
 *     w.go(fig, pts, goal, o)  a new way: pts [[x, z] ...] from where he is (w.from()), goal { x, z, yaw, y (what he stands on there), seat, sitZ }, o { m: the
 *                              pace, 0 slow .. 1 brisk (1.25 at most), roll: he comes in already walking, at pts[0], cls }
 *     w.from() -> { x, z }     where a new way begins (the end of the step under way)
 *     w.put(x, z, yaw, y, sitZ)   there at once, standing (sitZ: sitting, the floor before the seat so far off)
 *     w.step(dt) -> { x, y, z, yaw, state }     state: null (standing), 'out' (getting up), 'go', 'in' (taking up the pose that follows)
 *     w.base(fig)              after DC3D has posed the frame: how it stands (its feet), read once a body
 *     w.pose(fig, dt)          the pose, over whatever pose the frame has; w.undo(fig) before DC3D poses the next
 *     w.onStep = fn(foot, k)   a heel comes down (k: how hard, 0 .. 1)
 *     w.info()                 for tests
 * ========================================================================== */
(function () {
  'use strict';
  // sway: how far the body goes from foot to foot, roll: how much pelvis and chest tip and turn, bob: up and down, arm: the arms' swing, wide: between the feet,
  // pace: added to the pace, len: the length of a step, bow: the chest forward (radians), hold: how much of the swing an arm with something in it keeps
  var STYLE = {
    warden:  { sway: 1.12, roll: 1.05, bob: 0.95, arm: 0.95, wide: 1.1, pace: -0.05, len: 0.98 },
    vow:     { sway: 1.25, roll: 1.1, bob: 0.95, arm: 0.9, wide: 1.2, pace: 0, len: 0.98 },
    reaver:  { sway: 1.25, roll: 1.2, bob: 1.05, arm: 1.15, wide: 1.2, pace: -0.05, len: 1.02, bow: 0.02 },
    lantern: { sway: 1.1, roll: 1.05, bob: 0.95, arm: 0.9, wide: 1.1, pace: -0.08, len: 0.98 },
    stalker: { sway: 0.85, roll: 1.05, bob: 0.9, arm: 0.9, wide: 0.85, pace: 0.03, len: 1.02 },
    purse:   { sway: 0.9, roll: 1, bob: 1.1, arm: 1.05, wide: 1, pace: 0.05, len: 1 },
    pyro:    { sway: 1, roll: 0.9, bob: 1, arm: 0.85, wide: 1, pace: -0.05, len: 0.95, bow: 0.03 },
    hex:     { sway: 0.95, roll: 0.95, bob: 0.95, arm: 0.85, wide: 0.95, pace: 0, len: 1 }
  };
  var PLAIN = { sway: 1, roll: 1, bob: 1, arm: 1, wide: 1, pace: 0, len: 1, bow: 0 };
  var UPM = 0.86 / 1.75, PI = Math.PI, LEG0 = 0.836;   // (LEG0: the recorded man's leg, metres)
  var HEEL = 0.66, TOES = 0.72;                        // (a boot is one stiff piece here, it does not bend at the ball: heel and toes lifted that share of the recorded angle)
  function clip() { var C = window.AFKMotion && window.AFKMotion.clip('walk'); return C && C.takes ? C : null; }
  function wrap(a) { return a - 2 * PI * Math.round(a / (2 * PI)); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }

  // ---- the way: straight pieces with their corners rounded off; at(s) -> the place and the direction after s
  function wayOf(pts, r) {
    var P = [pts[0]], out = [], i, j;
    for (i = 1; i < pts.length; i++) { var q = P[P.length - 1]; if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) > 0.04 || i === pts.length - 1) P.push(pts[i]); }
    out.push(P[0]);
    for (i = 1; i < P.length - 1; i++) {
      var A = P[i - 1], B = P[i], C = P[i + 1], la = Math.hypot(B[0] - A[0], B[1] - A[1]), lc = Math.hypot(C[0] - B[0], C[1] - B[1]), k = Math.min(r, la * 0.5, lc * 0.5);
      if (la < 1e-6 || lc < 1e-6) continue;
      var a = [B[0] + (A[0] - B[0]) / la * k, B[1] + (A[1] - B[1]) / la * k], c = [B[0] + (C[0] - B[0]) / lc * k, B[1] + (C[1] - B[1]) / lc * k];
      for (j = 0; j <= 8; j++) { var u = j / 8, v = 1 - u; out.push([v * v * a[0] + 2 * u * v * B[0] + u * u * c[0], v * v * a[1] + 2 * u * v * B[1] + u * u * c[1]]); }
    }
    out.push(P[P.length - 1]);
    var S = [0]; for (i = 1; i < out.length; i++) S.push(S[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    var L = S[S.length - 1];
    return { len: L, at: function (s) {
      s = clamp(s, 0, L); var n = 1; while (n < S.length - 1 && (S[n] < s || S[n] - S[n - 1] < 1e-6)) n++;
      if (S[n] - S[n - 1] < 1e-6 && n > 1) while (n > 1 && S[n] - S[n - 1] < 1e-6) n--;
      var d = S[n] - S[n - 1] || 1, u = (s - S[n - 1]) / d, p = out[n - 1], q = out[n]; return { x: lerp(p[0], q[0], u), z: lerp(p[1], q[1], u), yaw: Math.atan2(q[0] - p[0], q[1] - p[1]) };
    } };
  }

  function create(env) {
    var T = env.T, V = function () { return new T.Vector3(); }, Q = function () { return new T.Quaternion(); };
    var v1 = V(), v2 = V(), v3 = V(), HX = V(), vA = V(), vP = V(), vX = V(), vY = V(), vZ = V(), q1 = Q(), q2 = Q(), q3 = Q(), qO = Q(), qC = Q(), qN = Q(), M4 = new T.Matrix4(), EU = new T.Euler(0, 0, 0, 'YXZ');
    var W = { state: null, x: 0, y: 0, z: 0, yaw: 0, t: 0, F: [], N: [], S: null, cap: null, L: 0.4, st: [[-0.05, 0, -0.1], [0.05, 0, 0.1]], kit: null, onStep: null, n: 0 };   // F: footprints, N: the body's moments (knots)

    // ---------------------------------------------------------------- a body's own measures (figure units; i: 0 the right leg or arm as the rig lists them)
    function kitOf(fig) {
      var E = fig && fig.h && fig.h.e, r = E && E.rig, B = fig && fig.afkBody || null; if (!r || !r.hips || !r.legs || r.legs.length < 2 || !r.legs[0].ankle || !r.legs[1].ankle || !r.torso || !r.head || !r.arms) return null;
      var K = fig.afkWalkKit; if (K && K.r === r && K.B === B) return K;
      var O = fig.h.object3D; O.updateWorldMatrix(true, true); var ws = O.getWorldScale(V()).x, a = V(), b = V(), c = V();
      K = { r: r, B: B, O: O, leg: [], foot: [], st: null, saved: false, list: [r.hips, r.torso, r.head], ws: ws };
      r.arms.forEach(function (A) { K.list.push(A.sh, A.el, A.hand); }); K.nUp = K.list.length; r.legs.forEach(function (g) { K.list.push(g.hip, g.knee, g.ankle); });
      K.q = K.list.map(Q); K.p = V(); K.hold = V(); K.seen = K.list.map(Q);
      r.legs.forEach(function (g, i) {
        g.hip.getWorldPosition(a); g.knee.getWorldPosition(b); g.ankle.getWorldPosition(c); K.leg.push([a.distanceTo(b) / ws, b.distanceTo(c) / ws]);
        var L = K.leg[i][0] + K.leg[i][1], h = Math.max(0.006, r.afkAnkleY || 0.035 * ws), F = { h: h, heel: 0.14 * L, toe: 0.4 * L, bind: null };
        // (the boot itself: how far heel and toes reach on the ground, how high the ankle stands over it, how it was turned when the body was bound)
        if (B && B.mesh && B.bones) {
          var nm = 'afkBody:ankle' + (g.s > 0 ? '1' : '-1'), ix = -1; B.bones.forEach(function (o, j) { if (o.name === nm) ix = j; });
          var ga = B.mesh.geometry.attributes, sk = B.mesh.skeleton; if (ix >= 0 && ga.skinIndex) {
            M4.copy(sk.boneInverses[ix]).invert().premultiply(new T.Matrix4().copy(B.mesh.bindMatrix).invert()); var p = V(), q = Q(), s = V(); M4.decompose(p, q, s); F.bind = q; F.h = p.y;
            var z0 = [], y0 = [], n = ga.position.count; for (var j = 0; j < n; j++) { var w = 0; for (var m = 0; m < 4; m++) if (ga.skinIndex.getComponent(j, m) === ix) w += ga.skinWeight.getComponent(j, m); if (w > 0.5 && ga.position.getY(j) < F.h * 0.35) { z0.push(ga.position.getZ(j) - p.z); y0.push(ga.position.getY(j)); } }
            if (z0.length > 20) { z0.sort(function (x, y) { return x - y; }); y0.sort(function (x, y) { return x - y; }); F.h -= Math.max(0, y0[Math.floor(y0.length * 0.03)]); F.heel = Math.max(0.03 * L, -z0[Math.floor(z0.length * 0.01)] * 0.92); F.toe = Math.max(0.1 * L, z0[Math.floor(z0.length * 0.985)] * 0.93); }
          }
        }
        K.foot.push(F);
      });
      K.L = (K.leg[0][0] + K.leg[0][1] + K.leg[1][0] + K.leg[1][1]) / 2; O.worldToLocal(r.legs[0].hip.getWorldPosition(a)); O.worldToLocal(r.legs[1].hip.getWorldPosition(b)); K.half = Math.abs(a.x - b.x) / 2;
      return (fig.afkWalkKit = K);
    }
    function footYaw(K, g) { var F = K.foot[K.r.legs.indexOf(g)]; g.ankle.getWorldQuaternion(q1); if (F.bind) q1.multiply(q2.copy(F.bind).invert()); v3.set(0, 0, 1).applyQuaternion(q1); return Math.atan2(v3.x, v3.z); }
    // DC3D's own idle stands so (its feet from the figure's middle): where a walk ends
    function base(fig) {
      var K = kitOf(fig); if (!K) return; W.kit = K; W.L = K.L * K.ws; if (K.st || K.B === null && fig.bodyKey) { if (K.st) W.st = K.st; return; }
      K.O.updateWorldMatrix(true, true); K.st = [null, null];
      K.r.legs.forEach(function (g) { K.O.worldToLocal(g.ankle.getWorldPosition(v1)); K.st[g.s > 0 ? 1 : 0] = [v1.x, v1.z, wrap(footYaw(K, g) - W.yaw)]; }); W.st = K.st;
    }

    // ---------------------------------------------------------------- the footprints. side: 0 the right foot, 1 the left
    function stand(side, x, z, yaw) { var o = W.st[side], c = Math.cos(yaw), s = Math.sin(yaw); return [x + o[0] * c + o[1] * s, z + o[1] * c - o[0] * s]; }
    function print(side, x, z, y, yaw, a, out) { return { side: side, x: x, z: z, y: y || 0, yaw: yaw, fy: yaw + (out == null ? side ? 0.09 : -0.09 : out), a: a || 0 }; }   // (yaw: the way he goes there, fy: the foot's own, a little outward)
    // (not on the other foot: beside it at least this far off, unless well before or behind it)
    function clear(p, o, wide) {
      var ya = o.yaw + wrap(p.yaw - o.yaw) / 2, c = Math.cos(ya), s = Math.sin(ya), dx = p.x - o.x, dz = p.z - o.z, lat = (dx * c - dz * s) * (p.side ? 1 : -1), fw = dx * s + dz * c, w = wide * (1 - sm((Math.abs(fw) - 0.16 * W.L / 0.4) / (0.12 * W.L / 0.4)));
      if (lat < w) { var k = (w - lat) * (p.side ? 1 : -1); p.x += c * k; p.z -= s * k; }
    }
    function plan(pts, goal, o) {
      var L = W.L, Y = W.style, m = W.m, C = W.C, tk = C.takes, Ln = lerp(tk[0].step, tk[1].step, m) * L * Y.len, sg = Math.sqrt(L / UPM / LEG0), Tn = lerp(tk[0].step / tk[0].pace, tk[1].step / tk[1].pace, m) * sg;
      var way = wayOf(pts, 0.24), D = way.len, F = W.F, N = W.N, k = N.length - 1, n0 = N[k], half = W.half * 0.62 * Y.wide, off = lerp(tk[0].off, tk[1].off, clamp(m, 0, 1)), near = half * 1.7;
      W.Ln = Ln; W.Tn = Tn; W.off = off; W.k0 = (off - 0.5) / 2; W.goal = goal; W.way = way;
      var up = goal.y > 0, D1 = up ? Math.max(0, D - 0.23) : D;   // (something to step up on: he stops before it, then a foot after the other on it)
      var low = n0.y > 0.01 && !W.moving ? 0.23 : 0;           // (and down from it: the first steps reach past its edge)
      var a = 0, last = F[F.length - 1], prev = F[F.length - 2], e0 = wrap(way.at(Math.min(D, 0.12)).yaw - n0.yaw), side, i, yaw = n0.yaw, done = 0;
      if (D < 0.02) e0 = wrap(goal.yaw - n0.yaw);
      if (W.moving) { side = last.side ? 0 : 1; a = W.half ? Ln * 0.5 : 0; }
      else { side = Math.abs(e0) > 0.3 ? (e0 > 0 ? 1 : 0) : ((last.x - prev.x) * Math.sin(n0.yaw) + (last.z - prev.z) * Math.cos(n0.yaw) > 0.01 ? prev.side : (W.n++ & 1)); if (last.side === side) { F[F.length - 1] = prev; F[F.length - 2] = last; last = F[F.length - 1]; } }
      if (W.moving) a = Math.min(a, D1);
      yaw = last.yaw; var first = !W.moving;
      for (i = 0; i < 90 && done < 2; i++) {
        var rem = D1 - a, there = rem <= 0.015, s = side ? 1 : -1, tan = way.at(a + 0.02).yaw, want, p, len = 0, on = 0;
        if (there && (!up || done)) want = goal.yaw; else want = way.at(Math.min(D, a + Ln * 0.8)).yaw;
        var e = wrap(want - yaw), most = e * s > 0 ? 1.35 : 0.95; if (!there && !first) most *= 0.75; var dy = clamp(e, -most, most), ny = yaw + dy;
        if (!there) {
          var lead = Math.max(0, W.st[0][1], W.st[1][1]), cnt = Math.max(1, Math.ceil((rem + lead) / (Ln * 1.1))); len = Math.min(rem, (rem + lead) / cnt);   // (lead: in the stance he ends in one foot is before the middle)
           if (first) len = Math.min(rem, Math.max(low, Ln * 0.72));
          var err = Math.abs(wrap(way.at(a + len * 0.5).yaw - ny)); len *= err > 1.1 ? (Math.abs(e) < 0.2 ? 0.5 : 0) : Math.max(0.25, Math.cos(err));   // (he turns on the spot first; where the way doubles back within a step he goes on over the fold)
            if (rem - len < 0.02) len = rem;
          // (no further than a stride from the foot that stands: round a corner the prints lie further apart than the way is long)
          var a0 = a, y0 = ny, q; for (var tr = 0; tr < 7; tr++, len *= 0.75) {
          a = a0 + len; q = way.at(a); ny = y0; done = 0;
          // (nearly there: he turns to the work already while the last steps bring him to it)
          if (D - a < 0.02) { ny = yaw + clamp(wrap(goal.yaw - yaw), -most, most); if (Math.abs(wrap(ny - tan)) > 1.2) ny = tan + clamp(wrap(ny - tan), -1.2, 1.2); }
          if (len < Ln * 0.2 && err > 1.1) p = stand(side, q.x, q.z, ny); else p = [q.x + Math.cos(ny) * half * s, q.z - Math.sin(ny) * half * s];
          if (D - a < 0.02) { p = stand(side, goal.x, goal.z, ny); if (Math.abs(wrap(ny - goal.yaw)) < 0.02) { ny = yaw + wrap(goal.yaw - yaw); done = 1; } }
          if (Math.hypot(p[0] - last.x, p[1] - last.z) < 1.14 * Ln) break; }
        } else if (up && done !== -1 && done !== 1) {   // (both feet before the step, then up)
          if (!on && W.up0 !== W.plans) { W.up0 = W.plans; q = way.at(D1); ny = yaw; p = [q.x + Math.cos(ny) * half * s, q.z - Math.sin(ny) * half * s]; }
          else { done = -1; ny = yaw + clamp(wrap(goal.yaw - yaw), -most, most); p = stand(side, goal.x, goal.z, ny); on = 1; }
        } else {
          var fin = Math.abs(wrap(ny - goal.yaw)) < 0.02 || done > 0; if (fin) ny = yaw + wrap(goal.yaw - yaw); p = stand(side, goal.x, goal.z, ny); on = up ? 1 : 0;
          if (fin) done = done === 1 ? 2 : 1; else done = up ? -1 : 0;
        }
        p = print(side, p[0], p[1], on || (up && done > 0) ? goal.y : 0, ny, 0, there || D - a < 0.02 ? W.st[side][2] : null); if (done !== 2 && !(done === 1)) clear(p, last, near);
        var from = F[F.length - 2]; p.a = clamp(Math.hypot(p.x - from.x, p.z - from.z) / (2 * Ln), 0, 1.12); p.turn = Math.abs(wrap(p.yaw - from.yaw));
        F.push(p);
        // the body half way between the two, and how long this step takes
        var am = clamp(Math.hypot(p.x - last.x, p.z - last.z) / Ln, 0, 1), T_ = Tn * (0.86 + 0.14 * am) + 0.05 * sg * Math.min(1.6, p.turn) + (first ? 0.16 * sg : 0) + (Math.abs(p.y - from.y) > 0.02 ? 0.1 : 0);
        knot(p, last, done === 2 ? 0 : am, N[N.length - 1].t + T_, done === 2 ? goal : null); N[N.length - 1].first = first;
        prev = last; last = p; yaw = ny; side = side ? 0 : 1; first = false;
      }
      if (done < 2) { var g0 = N[N.length - 1]; g0.x = goal.x; g0.z = goal.z; g0.yaw += wrap(goal.yaw - g0.yaw); }
      tangents(k);
    }
    function knot(p, o, am, t, end) {
      var N = W.N, b = N[N.length - 1], yw = o.yaw + wrap(p.yaw - o.yaw) / 2, c = Math.cos(yw), s = Math.sin(yw), g = lerp(-(W.st[0][1] + W.st[1][1]) / 2, W.fwd, am);
      var q = { t: t, x: (p.x + o.x) / 2 + s * g, z: (p.z + o.z) / 2 + c * g, y: Math.min(p.y, o.y), yaw: b ? b.yaw + wrap(yw - b.yaw) : yw, am: am, sw: am, v: null };
      if (end) { q.x = end.x; q.z = end.z; q.yaw = b.yaw + wrap(end.yaw - b.yaw); q.y = end.y || 0; q.end = true; }
      if (b && !end) q.sw = Math.max(0.55, am);
      N.push(q); return q;
    }
    function tangents(k) {
      var N = W.N; for (var i = k; i < N.length; i++) {
        var q = N[i]; if (q.v) continue; var a = N[i - 1], b = N[i + 1]; if (!a || !b || q.end) { q.v = [0, 0, 0]; continue; }
        var h = q.t - a.t, g = b.t - q.t; q.v = ['x', 'z', 'yaw'].map(function (n) { return ((q[n] - a[n]) / h * g + (b[n] - q[n]) / g * h) / (h + g); });
      }
    }
    function bodyAt(t, o) {
      var N = W.N, i = 1; while (i < N.length - 1 && N[i].t <= t) i++; var a = N[i - 1], b = N[i]; if (!b) { o.x = a.x; o.z = a.z; o.yaw = a.yaw; o.y = a.y; o.i = 0; o.u = 1; o.am = o.sw = 0; return o; }
      var h = b.t - a.t, u = clamp((t - a.t) / h, 0, 1), u2 = u * u, u3 = u2 * u, c0 = 2 * u3 - 3 * u2 + 1, c1 = (u3 - 2 * u2 + u) * h, c2 = 3 * u2 - 2 * u3, c3 = (u3 - u2) * h;
      ['x', 'z', 'yaw'].forEach(function (n, j) { o[n] = c0 * a[n] + c1 * a.v[j] + c2 * b[n] + c3 * b.v[j]; }); o.y = lerp(a.y, b.y, sm((u - 0.35) / 0.6)); o.am = lerp(a.am, b.am, sm(u)); o.sw = lerp(a.sw, b.sw, sm(u)); o.i = i; o.u = u; return o;
    }

    // ---------------------------------------------------------------- the way begun, changed, ended
    function capture(fig, T_, how) {
      var K = kitOf(fig); if (!K || !fig.h.object3D.visible) { W.cap = null; return; }
      K.O.updateWorldMatrix(true, true); var C = { t: 0, T: T_, how: how, q: K.list.slice(0, K.nUp).map(function (o) { return o.quaternion.clone(); }), hip: K.O.worldToLocal(K.r.hips.getWorldPosition(V())), an: [null, null] };
      K.r.legs.forEach(function (g) { C.an[g.s > 0 ? 1 : 0] = { p: g.ankle.getWorldPosition(V()), q: g.ankle.getWorldQuaternion(Q()), y: footYaw(K, g) }; }); W.cap = C;
    }
    function put(x, z, yaw, y, sitZ) {
      W.state = null; W.x = x; W.z = z; W.y = y || 0; W.yaw = yaw || 0; W.cap = null; W.moving = false; W.F = []; W.N = []; W.fig = null; W.seat = sitZ ? { x: x, z: z } : null; W.front = sitZ ? { x: x + Math.sin(W.yaw) * sitZ, z: z + Math.cos(W.yaw) * sitZ } : null;
    }
    function from() { if (W.state === 'go' && !W.last) { var i = Math.min(W.now.i || 1, W.N.length - 1); return { x: W.N[i].x, z: W.N[i].z }; } if (W.state === 'out' || W.seat) return W.front || { x: W.x, z: W.z }; return { x: W.x, z: W.z }; }
    function go(fig, pts, goal, o) {
      var K = kitOf(fig), C = clip(); if (!K || !C) return false; o = o || {};
      W.C = C; W.kit = K; W.L = K.L * K.ws; W.half = K.half * K.ws; if (K.st) W.st = K.st; W.style = Object.assign({}, PLAIN, STYLE[o.cls] || {}); W.m = clamp((o.m == null ? 0.5 : o.m) + W.style.pace, 0, 1.25); W.plans = (W.plans || 0) + 1; W.goal = goal;
      K.O.updateWorldMatrix(true, false); K.r.hips.updateWorldMatrix(true, false);
      W.fwd = lerp(C.takes[0].mid, C.takes[1].mid, clamp(W.m, 0, 1)) * W.L;
      goal = Object.assign({}, goal); if (goal.seat) { goal.sx = goal.x; goal.sz = goal.z; goal.x += Math.sin(goal.yaw) * goal.sitZ; goal.z += Math.cos(goal.yaw) * goal.sitZ; pts = pts.slice(0, -1).concat([[goal.x, goal.z]]); }
      if (o.roll) {
        // (in from out of sight: in the middle of a step)
        var w0 = wayOf(pts, 0.24), d0 = w0.at(0.01), Ln = lerp(C.takes[0].step, C.takes[1].step, W.m) * W.L * W.style.len, v = Ln / (lerp(C.takes[0].step / C.takes[0].pace, C.takes[1].step / C.takes[1].pace, W.m) * Math.sqrt(W.L / UPM / LEG0)), h = W.half * 0.62 * W.style.wide, s = Math.sin(d0.yaw), c = Math.cos(d0.yaw);
        W.cap = null; W.t = 0; W.F = [print(0, d0.x - s * Ln / 2 - c * h, d0.z - c * Ln / 2 + s * h, 0, d0.yaw, 1), print(1, d0.x + s * Ln / 2 + c * h, d0.z + c * Ln / 2 - s * h, 0, d0.yaw, 1)];
        W.N = [{ t: 0, x: d0.x + s * W.fwd, z: d0.z + c * W.fwd, y: 0, yaw: d0.yaw, am: 1, sw: 1, v: [s * v, c * v, 0] }]; W.moving = true; W.state = 'go'; W.last = false; W.seat = null; plan(pts, goal, o);
      } else if (W.state === 'go' && !W.last && W.N.length > 1) {
        // (on the way: the step under way is finished, the new way counts from there)
        var i = Math.min(W.now.i || 1, W.N.length - 1), n = W.N[i]; W.N.length = i + 1; W.F.length = i + 2; W.moving = !n.end; if (n.end) n.am = 0; plan(pts, goal, o);
      } else if (W.seat && W.state !== 'out') {
        capture(fig, 0.8, 'rise'); W.state = 'out'; W.next = { pts: pts, goal: goal, o: o }; W.r0 = { x: W.x, z: W.z };
      } else if (W.state === 'out') { W.next = { pts: pts, goal: goal, o: o }; return true; }
      else { capture(fig, 0.42, 'go'); begin(pts, goal, o); }
      if (W.state === 'go') { W.now = bodyAt(W.t, W.now || {}); W.root(); }
      return true;
    }
    function begin(pts, goal, o) {
      // (from where the feet stand: a bench's own stance too)
      var F = [0, 1].map(function (s) { var A = W.cap && W.cap.how === 'go' && W.cap.an[s], p = A ? [A.p.x, A.p.z] : stand(s, W.x, W.z, W.yaw); return print(s, p[0], p[1], W.y, W.yaw, 0, A ? wrap(A.y - W.yaw) : W.st[s][2]); });
      W.t = 0; W.F = F; W.N = [{ t: 0, x: W.x, z: W.z, y: W.y, yaw: W.yaw, am: 0, sw: 0, v: [0, 0, 0] }]; W.moving = false; W.state = 'go'; W.last = false; W.seat = null; W.ao = null; W.heard = 0; plan(pts, goal, o); W.now = bodyAt(0, W.now || {});
    }
    W.root = function () { W.x = W.now.x; W.y = W.now.y; W.z = W.now.z; W.yaw = W.now.yaw; };
    function step(dt) {
      if (dt > 0) W.dt = dt;
      if (dt > 0 && W.state) {
        dt = Math.min(dt, 0.1);
        if (W.cap) W.cap.t += dt;
        if (W.state === 'out') {
          var u = W.cap ? W.cap.t / W.cap.T : 1, k = sm(u * 1.15), f = W.front; W.x = lerp(W.r0.x, f.x, k); W.z = lerp(W.r0.z, f.z, k);
          if (u >= 1) { var nx = W.next; W.x = f.x; W.z = f.z; W.cap = null; W.seat = null; begin(nx.pts, nx.goal, nx.o); W.root(); }
        } else if (W.state === 'go') {
          W.t += dt; W.now = bodyAt(W.t, W.now || {}); W.root(); var N = W.N, e = N[N.length - 1];
          W.last = W.t > e.t; if (W.t > e.t + 0.16) arrive();
        } else if (W.state === 'in') {
          if (W.seat) { u = W.cap ? sm(W.cap.t / W.cap.T) : 1; W.x = lerp(W.front.x, W.seat.x, u); W.z = lerp(W.front.z, W.seat.z, u); }
          if (!W.cap || W.cap.t >= W.cap.T) { W.cap = null; W.state = null; }
        }
      }
      return W;
    }
    function arrive() {
      var g = W.goal; W.x = g.x; W.z = g.z; W.y = g.y || 0; W.yaw = g.yaw; W.state = 'in'; W.last = false; W.moving = false;
      if (g.seat) { W.front = { x: g.x, z: g.z }; W.seat = { x: g.sx, z: g.sz }; }
      if (W.fig) capture(W.fig, g.seat ? 0.95 : g.slow ? 0.75 : 0.42, g.seat ? 'sit' : 'in'); else W.cap = null;
    }

    // ---------------------------------------------------------------- the pose
    var SA = {}, SB = {}, CH = {}, Z3 = [0, 0, 0];
    function channels(ph, m) { var AM = window.AFKMotion, C = W.C, a = AM.sample(C.takes[0], ph, SA), b = AM.sample(C.takes[1], ph, SB); m = clamp(m, 0, 1); for (var n in C.takes[0].ch) { var x = a[n], y = b[n], o = CH[n] || (CH[n] = new Float64Array(x.length)); for (var i = 0; i < x.length; i++) o[i] = x[i] + (y[i] - x[i]) * m; } return CH; }
    var AK = [{ p: V(), q: Q(), pit: 0, up: 0 }, { p: V(), q: Q(), pit: 0, up: 0 }];
    // the ankle over a print with the foot pitched: over the toes when the heel is up, over the heel when the toes are
    function over(P, F, pit, ws, out) { var z = pit > 0 ? -F.toe : F.heel, c = Math.cos(pit), s = Math.sin(pit), az = (z * c + F.h * s - z) * ws, y = (F.h * c - z * s) * ws; return out.set(P.x + Math.sin(P.fy) * az, P.y + y, P.z + Math.cos(P.fy) * az); }
    function pitch(p, aOut, aIn) { return p > 0 ? p * HEEL * aOut : p * TOES * aIn; }
    function feet(K, now) {
      var i = Math.min(now.i, W.N.length - 1), n = W.N[i], F = W.F, to = F[i + 1], st = F[i], fr = F[i - 1], u = now.u, off = W.off, k0 = W.k0, ph, ws = K.ws, m = W.m;
      if (n.first) ph = u < 0.32 ? lerp(0.3, off, u / 0.32) : lerp(off, 1 + k0, (u - 0.32) / 0.68); else ph = 0.5 + k0 + 0.5 * u;
      var tail = Math.max(0, W.t - W.N[W.N.length - 1].t); ph += tail * 1.1;
      var sw = to.side, c = channels(ph >= 1 ? ph - 1 : ph, m), P = sw ? 'pl' : 'pr';
      // (channels are told by the left foot's phase: the right foot's own is half a cycle on)
      var own = function (x, nm) { var t = sw ? x : x + 0.5; t -= Math.floor(t); return channels(t, m)[nm + (sw ? 'l' : 'r')]; };
      var aTo = Math.max(0.3 * Math.min(1, to.turn + to.a * 4), to.a), A = AK[sw], Ks = kLeg(K, sw), Ft = K.foot[Ks];
      if (ph < off) { A.pit = pitch(own(ph, 'p')[0], Math.min(1, aTo * (n.first ? 1 : 1)), fr.a) * (n.first ? sm(u / 0.12) : 1); over(fr, Ft, A.pit, ws, A.p); A.yaw = fr.fy; A.on = 1; A.up = 0; A.P = fr; A.F = Ft; }
      else if (ph >= 1) { A.pit = pitch(own(ph - 1, 'p')[0], 0, to.a) * (1 - sm(tail / 0.14)); over(to, Ft, A.pit, ws, A.p); A.yaw = to.fy; A.on = 1; A.up = 0; A.P = to; A.F = Ft; A.ex = 0; if (W.heard !== n.t) { W.heard = n.t; if (W.onStep) W.onStep(sw, to.a); } }
      else {
        var ex = (A.ex || 0), p0 = pitch(own(off, 'p')[0], Math.min(1, aTo), 0) + ex, p1 = pitch(own(0.9999, 'p')[0], 0, to.a), sl = own(ph, 's'), g = clamp(sl[0], 0, 1), up = sl[1], pr = own(ph, 'p')[0], r = (ph - off) / (1 - off);
        A.pit = pitch(pr, Math.min(1, aTo), to.a) + ex * (1 - sm(r * 2.2)); over(fr, Ft, p0, ws, v1); over(to, Ft, p1, ws, v2); if (to.a < 0.5) g = lerp(sm(r * 1.05), g, to.a * 2);
        var dy = to.y - fr.y, gy = dy > 0 ? sm(g * 1.7) : dy < 0 ? sm(g * 1.8 - 0.8) : g; A.p.lerpVectors(v1, v2, g); A.p.y = lerp(v1.y - fr.y, v2.y - to.y, g) + fr.y + dy * gy + up * W.L * Math.max(0.35, to.a) + 0.05 * W.L * Math.sin(PI * r) * (1 - Math.min(1, to.a)) + (dy ? 0.07 * W.L * Math.sin(PI * r) : 0);
        A.yaw = fr.fy + wrap(to.fy - fr.fy) * sm(r); A.on = 0; A.side = sw; var B = AK[1 - sw];
        // (the swinging foot passes beside the standing one, never through it)
        var q = { side: sw, x: A.p.x, z: A.p.z, yaw: A.yaw }, e = sm(Math.min(r, 1 - r) * 5); clear(q, st, W.half * 1.02); A.p.x = lerp(A.p.x, q.x, e); A.p.z = lerp(A.p.z, q.z, e);
        // (and clear of the ground, toes and heel)
        var gr = Math.max(0, dy > 0 ? 0 : 0) + fr.y + dy * gy, cs = Math.cos(A.pit), sn = Math.sin(A.pit), lo = Math.min(-Ft.h * cs - Ft.toe * sn, -Ft.h * cs + Ft.heel * sn) * ws, mi = gr + 0.012 * W.L * Math.sin(PI * r); A.p.y = Math.max(A.p.y, mi - lo);
      }
      // the standing foot: flat, then the heel comes up as the body goes on past it (as far as its next step will take it)
      var S = AK[1 - sw], nx = F[i + 2], ao = nx && W.N[i + 1] ? Math.min(1, Math.max(nx.a, 0.3 * Math.min(1, nx.turn + nx.a * 4))) : 0; W.ao = W.ao == null || W.aoN !== i && !W.N[i - 1] ? ao : W.ao + (ao - W.ao) * (1 - Math.exp(-(W.dt || 0) / 0.05)); if (W.aoN !== i) { W.ao = ao; W.aoN = i; }
      var ps = n.first ? Math.max(0.2, k0 + 0.5 * u) : k0 + 0.5 * u + tail; if (n.end) ps = Math.min(ps, 0.4); var t1 = sw ? ps + 0.5 : ps; t1 -= Math.floor(t1);
      var raw = channels(t1, m)[sw ? 'pr' : 'pl'][0]; S.pit = pitch(raw, W.ao, st.a) * (n.first ? sm(u / 0.2) : 1); over(st, K.foot[kLeg(K, 1 - sw)], S.pit, ws, S.p); S.yaw = st.fy; S.on = 1; S.up = 0; S.P = st; S.F = K.foot[kLeg(K, 1 - sw)];
      W.sole = { on: [AK[0].on, AK[1].on], pit: [AK[0].pit, AK[1].pit], ph: ph, sw: sw, i: i };
      AK.forEach(function (o, s2) { var Fb = K.foot[kLeg(K, s2)]; o.q.setFromEuler(EU.set(o.pit, o.yaw, 0)); if (Fb.bind) o.q.multiply(Fb.bind); });
      ph = sw ? ph : ph + 0.5; return ph - Math.floor(ph);   // (the cycle's phase, by the left foot)
    }
    function kLeg(K, side) { return (K.r.legs[0].s > 0 ? 1 : 0) === side ? 0 : 1; }
    // hip, knee and ankle to an ankle's place and turn (world); the knee over the foot
    function leg(K, i, p, q, yaw, bodyYaw, stretch) {
      var g = K.r.legs[i], l1 = K.leg[i][0] * K.ws, l2 = K.leg[i][1] * K.ws; g.hip.getWorldPosition(HX); vA.subVectors(p, HX); var d0 = vA.length() || 1, d = clamp(d0, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * stretch); vA.multiplyScalar(1 / d0);
      var yk = bodyYaw + wrap(yaw - bodyYaw) * 0.6; vP.set(Math.sin(yk), 0.12, Math.cos(yk)); vP.addScaledVector(vA, -vP.dot(vA)).normalize(); var ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
      vY.copy(vA).multiplyScalar(-ca).addScaledVector(vP, -sa); vZ.copy(vP).addScaledVector(vY, -vP.dot(vY)).normalize(); vX.crossVectors(vY, vZ); q2.setFromRotationMatrix(M4.makeBasis(vX, vY, vZ));
      g.hip.parent.getWorldQuaternion(q1).invert(); g.hip.quaternion.copy(q1.multiply(q2)); g.knee.rotation.set(PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)), 0, 0); g.hip.updateMatrixWorld(true);
      g.ankle.parent.getWorldQuaternion(q1).invert(); g.ankle.quaternion.copy(q1.multiply(q)); g.ankle.updateMatrixWorld(true);
    }
    function save(K) { for (var i = 0; i < K.list.length; i++) K.q[i].copy(K.list[i].quaternion); K.p.copy(K.r.hips.position); K.saved = true; }
    function undo(fig) { var K = fig && fig.afkWalkKit; if (K && K.B && K.B.skirt && K.B.skirt.hug != null) { K.B.skirt.open = 0; K.B.skirt.hug = null; } if (!K || !K.saved) return; K.saved = false; if (fig.h.e && fig.h.e.rig !== K.r) return; for (var i = 0; i < K.list.length; i++) K.list[i].quaternion.copy(K.q[i]); K.r.hips.position.copy(K.p); }
    var PO = { x: 0 };
    function pose(fig, dt, armed) {
      var K = kitOf(fig); W.fig = fig; if (!K || !W.state) { return; } W.kit = K;
      var r = K.r, O = K.O, i, g, now = W.now, w = 1, Y = W.style, ws = K.ws, L = W.L, cap = W.cap; save(K); O.updateWorldMatrix(true, true); O.getWorldQuaternion(qO);
      var stretch = 0.9985;
      if (W.state === 'go') {
        var ph = feet(K, now), c = channels(ph, W.m), am = now.am, sw = now.sw, ro = am * Y.roll, lead = 0;
        // (the head goes first into a turn)
        var a2 = bodyAt(W.t + 0.38, PO); lead = clamp(wrap(a2.yaw - now.yaw), -0.75, 0.75) * 0.75;
        var hp = c.hp, hr = c.hr, tr = c.tr, nr = c.nr, ar = [c.ar.slice(), c.al.slice()];
        // hips
        r.hips.parent.updateWorldMatrix(true, false); r.hips.getWorldPosition(v1); var cy = Math.cos(now.yaw), sy = Math.sin(now.yaw), x = hp[0] * sw * Y.sway * L * 0.9, z = hp[2] * am * L;
        v1.x += x * cy + z * sy; v1.z += z * cy - x * sy; r.legs[0].hip.getWorldPosition(vA); r.legs[1].hip.getWorldPosition(vP);
        // (he stands at ease with his knees a little bent: to walk he comes up to a man's full height, less what the recorded one is lower at each moment)
        var tall = W.y + (K.foot[0].h + K.foot[1].h) / 2 * ws + L * (1.012 + (hp[1] + (1 - Y.bob) * 0.03) * Y.bob) - (vA.y + vP.y) / 2; v1.y += tall * sw;
        var hB = Q().copy(r.hips.quaternion), tB = Q().copy(r.torso.quaternion); qC.copy(hB).multiply(tB);
        r.head.parent.getWorldQuaternion(q3); r.torso.getWorldQuaternion(q1).invert(); qN.copy(q1).multiply(q3); var headB = Q().copy(qC).multiply(qN).multiply(r.head.quaternion);
        r.hips.quaternion.premultiply(q1.setFromEuler(EU.set(hr[0] * ro, hr[1] * ro, hr[2] * ro * 0.85)));
        q2.setFromEuler(EU.set((tr[0] + Y.bow) * am, tr[1] * ro + lead * 0.25, tr[2] * ro)).multiply(qC); r.torso.quaternion.copy(q1.copy(r.hips.quaternion).invert().multiply(q2));
        q3.setFromEuler(EU.set(nr[0] * am * 0.6, nr[1] * am * 0.5 + lead, nr[2] * am * 0.6)).multiply(headB); r.head.quaternion.copy(q1.copy(q2).multiply(qN).invert().multiply(q3));
        r.hips.position.copy(r.hips.parent.worldToLocal(v2.copy(v1)));
        // arms
        r.arms.forEach(function (A) {
          var s = A.s > 0 ? 1 : 0, q = ar[s], sg = s ? 1 : -1;
          if (!armed) { A.sh.rotation.set(lerp(A.sh.rotation.x, -(q[0] * 1.15 * Y.arm) - 0.02, am), 0, lerp(A.sh.rotation.z, sg * (0.1 + 0.5 * q[1]), am)); A.el.rotation.x = lerp(A.el.rotation.x, -q[2] * 0.92, am); }
          else { var h = holds(fig, K, s); if (h) A.sh.quaternion.premultiply(q1.setFromAxisAngle(v3.set(1, 0, 0), -(q[0] + 0.05) * h * am * Y.arm)); }
        });
        r.hips.updateMatrixWorld(true);
        // a foot behind that the leg no longer reaches: its heel comes up further (not the hips down)
        for (i = 0; i < 2; i++) {
          g = r.legs[i]; var fo = AK[g.s > 0 ? 1 : 0]; if (!fo.on) continue; fo.ex = 0; g.hip.getWorldPosition(v1); var bh = ((v1.x - fo.p.x) * sy + (v1.z - fo.p.z) * cy) / L; if (bh < 0.1 && fo.pit <= 0.02) continue;
          var Rm = (K.leg[i][0] + K.leg[i][1]) * ws * 0.992, top = Math.max(0.5 * sm((fo.pit - 0.02) / 0.12), 0.6 * sm((bh - 0.1) / 0.15)); if (v1.distanceTo(fo.p) <= Rm) continue;
          var lo2 = 0, hi2 = top; for (var j = 0; j < 9; j++) { var md = (lo2 + hi2) / 2; if (v1.distanceTo(over(fo.P, fo.F, fo.pit + md, ws, v2)) > Rm) lo2 = md; else hi2 = md; }
          fo.ex = hi2; fo.pit += hi2; over(fo.P, fo.F, fo.pit, ws, fo.p); fo.q.setFromEuler(EU.set(fo.pit, fo.yaw, 0)); if (fo.F.bind) fo.q.multiply(fo.F.bind); W.sole.pit[g.s > 0 ? 1 : 0] = fo.pit;
        }
        // the legs: the hips down as far as the longer reach needs, softly; no knee is ever pressed straight
        stretch = lerp(0.9992, 0.9965, sm(sw * 2)); var low = 0, e2 = 0.004 * L / 0.4;
        for (i = 0; i < 2; i++) { g = r.legs[i]; var P = AK[g.s > 0 ? 1 : 0].p, R = (K.leg[i][0] + K.leg[i][1]) * ws * stretch; g.hip.getWorldPosition(v1); var h2 = (v1.x - P.x) * (v1.x - P.x) + (v1.z - P.z) * (v1.z - P.z), dn = v1.y - P.y - Math.sqrt(Math.max(1e-6, R * R - h2)); dn = e2 * Math.log(1 + Math.exp(clamp(dn / e2, -30, 30))); low += dn; }
        W.low = low; r.hips.getWorldPosition(v1); v1.y -= low; r.hips.position.copy(r.hips.parent.worldToLocal(v1)); r.hips.updateMatrixWorld(true);
        if (K.B && K.B.skirt) { var ck = clamp(W.t / 0.15, 0, 1) * clamp((W.N[W.N.length - 1].t + 0.16 - W.t) / 0.3, 0, 1); K.B.skirt.open = 0.95 * ck; K.B.skirt.hug = 0.6 * ck; }
      } else {
        for (i = 0; i < 2; i++) { g = r.legs[i]; var a = AK[g.s > 0 ? 1 : 0]; g.ankle.getWorldPosition(a.p); g.ankle.getWorldQuaternion(a.q); a.yaw = W.yaw; }
      }
      // the crossing from the pose as it was
      if (cap && cap.t < cap.T) {
        var u = cap.t / cap.T; w = sm(u);
        for (i = 0; i < K.nUp; i++) { q1.copy(K.list[i].quaternion); K.list[i].quaternion.copy(cap.q[i]).slerp(q1, w); }
        O.worldToLocal(r.hips.getWorldPosition(v1)); var sit = cap.how === 'sit' ? 1 : cap.how === 'rise' ? -1 : 0, wy = sit > 0 ? sm(u * 1.1 - 0.06) : sit < 0 ? sm(u * 1.15 - 0.15) : w;
        v2.lerpVectors(cap.hip, v1, w); v2.y = lerp(cap.hip.y, v1.y, wy); r.hips.position.copy(r.hips.parent.worldToLocal(O.localToWorld(v2)));
        // (down on a seat and up from it: the chest forward over the feet)
        if (sit) { var bow = 0.5 * Math.sin(PI * clamp(sit > 0 ? u * 1.1 : u * 1.15, 0, 1)); r.torso.quaternion.premultiply(q1.setFromAxisAngle(v3.set(1, 0, 0), bow)); r.head.quaternion.premultiply(q1.setFromAxisAngle(v3, -bow * 0.5)); }
        r.hips.updateMatrixWorld(true);
        for (i = 0; i < 2; i++) {
          var sd = r.legs[i].s > 0 ? 1 : 0, C = cap.an[sd], N = AK[sd];
          if (W.state === 'go') { q1.copy(N.q); N.q.copy(C.q).slerp(q1, w); v1.copy(N.p); N.p.y = lerp(C.p.y - (W.F[sd] ? 0 : 0), v1.y, w); if (v1.y > C.p.y) N.p.y = Math.max(N.p.y, v1.y * w + C.p.y * (1 - w)); }
          else {
            // (one foot after the other set to where the new pose has it)
            var uf = sit < 0 ? w : sm(clamp((u - (sd ? 0.42 : 0)) / 0.58, 0, 1)), ds = C.p.distanceTo(N.p), lift = ds > 0.006 ? Math.min(0.05 * L / 0.4, 0.35 * ds) * Math.sin(PI * uf) : 0; q1.copy(N.q); N.q.copy(C.q).slerp(q1, uf); v1.copy(N.p); N.p.lerpVectors(C.p, v1, uf); N.p.y += lift;
          }
        }
      } else if (W.state !== 'go') return;
      for (i = 0; i < 2; i++) { var t = AK[r.legs[i].s > 0 ? 1 : 0]; leg(K, i, t.p, t.q, t.yaw == null ? W.yaw : t.yaw, W.yaw, stretch); }
    }
    // how much of its swing an arm keeps with what it holds: the weapon down by the leg, the shield low, a staff, a lantern; a two-handed haft none
    function holds(fig, K, s) {
      var r = K.r, B = K.B, sh = B && B.shown || {}; if (r.twoHand) return 0; var bow = !!r.bowPiv, arm = bow ? 1 - s : s;
      if (arm === 0) return bow ? 0.75 : sh.weapon && /staff/.test(sh.weapon) ? 0.12 : 0.45;
      return bow ? 0.25 : sh.shield ? 0.22 : sh.book ? 0.2 : sh.censer ? 0.3 : 0.5;
    }
    function info() { return { state: W.state, t: +W.t.toFixed(3), end: W.N.length ? W.N[W.N.length - 1].t : 0, x: W.x, z: W.z, y: W.y, yaw: W.yaw, am: W.now ? W.now.am : 0, low: W.low || 0, Ln: W.Ln, Tn: W.Tn, m: W.m, sole: W.state === 'go' ? W.sole : null, prints: W.F.map(function (p) { return [p.side, +p.x.toFixed(4), +p.z.toFixed(4), +p.y.toFixed(3), +p.yaw.toFixed(3)]; }) }; }
    W.go = go; W.put = put; W.step = step; W.base = base; W.pose = pose; W.undo = undo; W.from = from; W.info = info; W.kitOf = kitOf;
    return W;
  }
  // how far a hanging hand is to be turned about its forearm so that its palm lies toward the thigh (each body's hands were modelled turned another way); null: no
  // hand that can be read. i: 0 right, 1 left
  function palm(fig, i) {
    var B = fig && fig.afkBody, H = B && B.hands && B.hands[i], s = i ? 1 : -1; if (!H || !H.n) return null; if (H.walkPalm == null) H.walkPalm = clamp(wrap(Math.atan2(-s * 0.93, -0.36) - Math.atan2(H.n.x, H.n.z)), -2.4, 2.4); return H.walkPalm;   // (H.palm is body3d's own: the palm's place)
  }
  window.AFKWalk = { create: create, palm: palm, STYLE: STYLE, off: false, ready: function () { return !window.AFKWalk.off && !window.__afkOldWalk && !!clip(); } };
})();
