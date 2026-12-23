/* ==========================================================================
 * DEPTHCRAWL AFK - twist3d.js  (twist and half-way joints for the realistic bodies; THREE only, no rules, no DOM)
 * ==========================================================================
 * One classic script, one global: AFKTwist. body3d.js calls it when a body file is made into a geometry and when a body is bound.
 *
 * The bodies are skinned by linear blend to one bone a limb segment (sh, el, hand, hip, knee ...). Two things go wrong with that:
 *   - a roll about a limb's own axis happens all at one joint: the hand rolled round a haft wrings the wrist like a sweet wrapper, a
 *     rolled upper arm wrings the shoulder;
 *   - where two bones meet, a point half of each lies on the straight line between its two places: at a bend of 120 degrees the limb
 *     is half as thick there.
 * Here, from the body file as it is (the sixteen host bones and their weights; no new art):
 *   twist bones   the forearm's (el~tw1..3: a third, two thirds and all of the hand's roll about the forearm), the upper arm's
 *                 (sh~tw0, sh~tw1: none and half of the shoulder's roll about the upper arm - the roll arrives at the elbow, not at the
 *                 shoulder) and the thigh's (hip~tw0, hip~tw1). A segment's own weight is shared out among them by the point's place
 *                 along the bone.
 *   half-way bones  at the shoulder, elbow, wrist, hip and knee (sh~mid, el~mid, hand~mid, hip~mid, knee~mid): turned half as far as the
 *                 joint (the swing only; the roll is the twist bones'). A point shared by the two bones of a joint goes to the nearer
 *                 of them and the half-way bone instead: the same turn as before for every point, but the two bones blended are
 *                 half as far apart, so a bend of 120 degrees keeps 87% of the limb's width in place of 50%.
 * The roll is taken out by swing and twist about the bone's axis (for the shoulder from an arm held out sideways, so the one arm it
 * cannot tell - straight through the chest - is never reached), and what is taken out comes back to nothing as the roll nears 180
 * degrees, so nothing flips there.
 * The bones pose themselves whenever their world matrices are asked for (updateMatrixWorld / updateWorldMatrix), from the joints'
 * own rotations: whatever posed the figure (a DC3D clip, the ragdoll, work3d's or body3d's arms) and whoever reads the skin (the
 * renderer, the shadows, a hat's fit) sees them right, with no call each frame.
 *
 *   AFKTwist.OFF            bodies left as they were: { key: true }, or parts of one { key: { arm: true, leg: true, mid: true } }
 *   AFKTwist.ROLL           { sh, hip }: the upper arm's and the thigh's twist bones used (false: see below)
 *   AFKTwist.on(key) -> bool   this body gets them now (window.__afkNoTwist = true: none does - for comparing; body3d binds again)
 *   AFKTwist.weights(g, d, key, k)   after hands3d: both sets of weights kept in g.userData.twist { on, off, n0 }; the geometry left on `off`
 *   AFKTwist.use(g, on)     the geometry's weights: with (true) or without the new bones
 *   AFKTwist.attach(T, g, o) -> { bones } | null   the new bones, under the joints o.host[name], numbered after the n0 there were;
 *                           o { host, fo: the figure }. To be bound with the others where they stand.
 *   AFKTwist.NAMES          the twelve bones a side, in order
 * ========================================================================== */
(function (root) {
  'use strict';
  var OFF = {};
  // the roll taken out of the upper arm and the thigh: off. Tried on every body: it did not show at the shoulder, and the upper arm's rings
  // of skin lost up to a fifth of their area where sleeve points near the trunk kept the roll and their neighbours did not (the forearm's
  // twist, which is what cures the wrist, is always on). The bones are made either way.
  var ROLL = { sh: false, hip: false };
  var NAMES = ['sh~tw0', 'sh~tw1', 'sh~mid', 'el~mid', 'el~tw1', 'el~tw2', 'el~tw3', 'hand~mid', 'hip~tw0', 'hip~tw1', 'hip~mid', 'knee~mid'], NB = NAMES.length;
  var UA0 = 0, UA1 = 1, SHM = 2, ELM = 3, FA1 = 4, FA2 = 5, FA3 = 6, WRM = 7, TH0 = 8, TH1 = 9, HPM = 10, KNM = 11;
  function parts(key) { var o = OFF[key]; if (o === true) return null; o = o || {}; return { arm: !o.arm, leg: !o.leg, mid: !o.mid, shmid: !o.shmid, shtw: !o.shtw, hipmid: !o.hipmid }; }
  function on(key) { return !root.__afkNoTwist && !!parts(key); }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  // ---------------------------------------------------------------- the weights
  // two bones of a joint and the half-way bone between them
  // (k: how much of it, 0..1 - far from the joint the old blend is kept: a point of the back a hand's width from the shoulder, half the
  // arm's, kept its distance from the joint on the half-way bone and the back blew up like a balloon as the arms came forward)
  function pair(m, a, b, mid, k) {
    var wa = m[a] || 0, wb = m[b] || 0; if (wa <= 0 || wb <= 0 || k <= 0) return;
    var S = wa + wb, u = wb / S, na = u < 0.5 ? S * (1 - 2 * u) : 0, nb = u < 0.5 ? 0 : S * (2 * u - 1);
    m[a] = wa + (na - wa) * k; m[b] = wb + (nb - wb) * k; m[mid] = (m[mid] || 0) + (S - na - nb) * k;
    if (m[a] <= 0) delete m[a]; if (m[b] <= 0) delete m[b];
  }
  // a segment's weight shared among the bones that carry f = lv[i][0] of the roll
  // (k: how much of it - a point far from the bone, on the back or the chest, stays with the segment: turned about the arm's axis from
  // a hand's width away it swelled the shoulder blades)
  function split(m, base, f, lv, k) {
    var w = (m[base] || 0) * k; if (w <= 0) return;
    m[base] -= w; if (m[base] <= 1e-6) delete m[base];
    var i = 0; while (i < lv.length - 2 && f > lv[i + 1][0]) i++;
    var u = clamp((f - lv[i][0]) / (lv[i + 1][0] - lv[i][0]));
    if (u < 1) m[lv[i][1]] = (m[lv[i][1]] || 0) + w * (1 - u);
    if (u > 0) m[lv[i + 1][1]] = (m[lv[i + 1][1]] || 0) + w * u;
  }
  function weights(g, d, key, k) {
    var P = parts(key); if (!P || !g.attributes.skinIndex) return null;
    var H = d.hosts, J = d.joints, sia = g.attributes.skinIndex.array, swa = g.attributes.skinWeight.array, pos = g.attributes.position.array, n = pos.length / 3;
    var n0 = H.length + (g.userData.hands ? g.userData.hands.bones.length : 0);
    if (n0 + 2 * NB > 255 || !(sia instanceof Uint8Array) || !(swa instanceof Uint8Array)) return null;
    var si = new Uint8Array(sia), sw = new Uint8Array(swa), iT = H.indexOf('torsoIn'), iHips = H.indexOf('hips'), limb = new Uint8Array(256), sides = [];
    [-1, 1].forEach(function (s, q) {
      var c = s < 0 ? 'R' : 'L', b = n0 + q * NB, S = { b: b, sh: H.indexOf('sh' + s), el: H.indexOf('el' + s), hand: H.indexOf('hand' + s), hip: H.indexOf('hip' + s), knee: H.indexOf('knee' + s), ankle: H.indexOf('ankle' + s), fing: {},
        S: J['sh' + c], E: J['el' + c], W: J['wr' + c], Hp: J['hip' + c], Kn: J['knee' + c] };
      S.arm = P.arm && S.sh >= 0 && S.el >= 0 && S.hand >= 0 && S.S && S.E && S.W; S.leg = P.leg && S.hip >= 0 && S.knee >= 0 && S.Hp && S.Kn;
      if (S.arm) { limb[S.sh] = limb[S.el] = 1; S.ua = [[0, b + UA0], [0.5, b + UA1], [1, S.sh]]; S.fa = [[0, S.el], [1 / 3, b + FA1], [2 / 3, b + FA2], [1, b + FA3]]; }
      if (S.leg) { limb[S.hip] = 1; S.th = [[0, b + TH0], [0.5, b + TH1], [1, S.hip]]; }
      if (g.userData.hands) g.userData.hands.bones.forEach(function (fb, fi) { if (fb.name.indexOf('hand' + s + ':') === 0) S.fing[H.length + fi] = 1; });
      sides.push(S);
    });
    var along = function (i, A, B) { var x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2]; return ((pos[i * 3] / k - A[0]) * x + (pos[i * 3 + 1] / k - A[1]) * y + (pos[i * 3 + 2] / k - A[2]) * z) / (x * x + y * y + z * z); };
    // how near a joint a point is: 1 within r0 metres of it, 0 from r1 (a body of 1.75 m)
    var hs = (d.h || 1.75) / 1.75, near = function (i, A, r0, r1) { var x = pos[i * 3] / k - A[0], y = pos[i * 3 + 1] / k - A[1], z = pos[i * 3 + 2] / k - A[2], u = clamp((Math.sqrt(x * x + y * y + z * z) / hs - r0) / (r1 - r0)); return 1 - u * u * (3 - 2 * u); };
    // how near a bone (the stretch A..B) a point is: 1 within r0 metres, 0 from r1
    var nearSeg = function (i, A, B, r0, r1) {
      var bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], x = pos[i * 3] / k - A[0], y = pos[i * 3 + 1] / k - A[1], z = pos[i * 3 + 2] / k - A[2], t = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz));
      x -= bx * t; y -= by * t; z -= bz * t; var u = clamp((Math.sqrt(x * x + y * y + z * z) / hs - r0) / (r1 - r0)); return 1 - u * u * (3 - 2 * u);
    };
    var changed = 0;
    for (var i = 0; i < n; i++) {
      var o = i * 4, any = false, tot = 0, j;
      for (j = 0; j < 4; j++) if (sw[o + j]) { tot += sw[o + j]; if (limb[si[o + j]]) any = true; }
      if (!any || !tot) continue;
      var m = {}; for (j = 0; j < 4; j++) if (sw[o + j]) m[si[o + j]] = (m[si[o + j]] || 0) + sw[o + j] / tot;
      for (var q = 0; q < 2; q++) {
        var S = sides[q], own;
        // (own: 1 for a point that is all this limb's - a sleeve, however wide; less as the trunk has a share of it)
        if (S.arm) {
          own = 0; for (j = 0; j < 4; j++) { var bj = si[o + j]; if (sw[o + j] && (bj === S.sh || bj === S.el || bj === S.hand || S.fing[bj])) own += sw[o + j] / tot; } own = clamp(1 - (1 - own) / 0.15);
          if (P.mid) { if (iT >= 0 && P.shmid) pair(m, iT, S.sh, S.b + SHM, near(i, S.S, 0.055, 0.12)); pair(m, S.sh, S.el, S.b + ELM, near(i, S.E, 0.1, 0.18)); pair(m, S.el, S.hand, S.b + WRM, near(i, S.W, 0.08, 0.14)); }
          if (m[S.sh] && P.shtw && ROLL.sh) split(m, S.sh, clamp((along(i, S.S, S.E) - 0.1) / 0.7), S.ua, Math.max(own, nearSeg(i, S.S, S.E, 0.075, 0.125)));
          if (m[S.el]) split(m, S.el, clamp((along(i, S.E, S.W) - 0.12) / 0.8), S.fa, Math.max(own, nearSeg(i, S.E, S.W, 0.09, 0.15)));
        }
        if (S.leg) {
          own = 0; for (j = 0; j < 4; j++) { var bl = si[o + j]; if (sw[o + j] && (bl === S.hip || bl === S.knee || bl === S.ankle)) own += sw[o + j] / tot; } own = clamp(1 - (1 - own) / 0.15);
          if (P.mid) { if (iHips >= 0 && P.hipmid) pair(m, iHips, S.hip, S.b + HPM, near(i, S.Hp, 0.08, 0.16)); pair(m, S.hip, S.knee, S.b + KNM, near(i, S.Kn, 0.12, 0.22)); }
          if (m[S.hip] && ROLL.hip) split(m, S.hip, clamp((along(i, S.Hp, S.Kn) - 0.1) / 0.6), S.th, Math.max(own, nearSeg(i, S.Hp, S.Kn, 0.11, 0.17)));
        }
      }
      // the four strongest, to 255 in all
      var e = []; for (var b in m) if (m[b] > 0.004) e.push([+b, m[b]]);
      e.sort(function (x, y) { return y[1] - x[1]; }); if (e.length > 4) e.length = 4;
      var t2 = 0; for (j = 0; j < e.length; j++) t2 += e[j][1];
      var left = 255;
      for (j = 3; j >= 0; j--) { var w = e[j] ? Math.round(e[j][1] / t2 * 255) : 0; if (j === 0) w = left; else { w = Math.min(w, left); left -= w; } si[o + j] = e[j] ? e[j][0] : e[0][0]; sw[o + j] = w; }
      changed++;
    }
    g.userData.twist = { on: { si: si, sw: sw }, off: { si: new Uint8Array(sia), sw: new Uint8Array(swa) }, n0: n0, state: false, changed: changed, parts: P };
    return g.userData.twist;
  }
  function use(g, want) {
    var tw = g.userData.twist; if (!tw || tw.state === !!want) return;
    var s = want ? tw.on : tw.off;
    g.attributes.skinIndex.array.set(s.si); g.attributes.skinWeight.array.set(s.sw);
    g.attributes.skinIndex.needsUpdate = true; g.attributes.skinWeight.needsUpdate = true; tw.state = !!want;
  }

  // ---------------------------------------------------------------- the bones
  var PI = Math.PI, Q1, Q2, Q3, QT, VA, VB, VC, M1;
  // the roll's angle, followed on from the last one (no flip at 180 degrees; past 200 it is taken the short way again)
  // how much of a roll is taken out: all of it up to `lim`, no more up to `hold`, then less and less, none at 180 degrees. So nothing
  // flips where the roll passes 180 (the angle jumps from one half turn to the other there, the bones do not move), and no pose depends
  // on the one before. Beyond `lim` the rest of the roll stays at the joint, as it was without these bones: a ragdoll's leg rolled half
  // round would thin the thigh instead (two bones 36 degrees apart keep the limb's width; 90 apart they do not).
  function shape(st, a, lim, hold) { st.a = a; var m = Math.abs(a), v = m <= lim ? m : m <= hold ? lim : lim * (PI - m) / (PI - hold); return a < 0 ? -v : v; }
  // the roll of q about the unit axis ax (swing after twist): its angle, -180..180
  function rollOf(q, ax) { var p = q.x * ax.x + q.y * ax.y + q.z * ax.z, a = 2 * Math.atan2(p, q.w); return a > PI ? a - 2 * PI : a <= -PI ? a + 2 * PI : a; }
  function attach(T, g, o) {
    var tw = g.userData.twist; if (!tw) return null;
    if (!Q1) { Q1 = new T.Quaternion(); Q2 = new T.Quaternion(); Q3 = new T.Quaternion(); QT = new T.Quaternion(); VA = new T.Vector3(); VB = new T.Vector3(); VC = new T.Vector3(); M1 = new T.Matrix4(); }
    var fo = o.fo, host = o.host, bones = [], proto = T.Bone.prototype, rolls = {};
    var drive = function (b, fn) {
      b.afkSolve = fn;
      b.updateMatrixWorld = function (force) { fn(b); proto.updateMatrixWorld.call(this, force); };
      b.updateWorldMatrix = function (p, c) { fn(b); proto.updateWorldMatrix.call(this, p, c); };
    };
    var inOf = function (node, child) { child.getWorldPosition(VA); return node.worldToLocal(VA).clone(); };
    fo.updateMatrixWorld(true);
    [-1, 1].forEach(function (s) {
      var mk = function (i, parent, fn) { var b = new T.Bone(); b.name = 'afkBody:' + NAMES[i].replace('~', s + '~'); if (parent) { parent.add(b); if (fn) drive(b, fn); } bones.push(b); return b; };
      var sh = host['sh' + s], el = host['el' + s], hand = host['hand' + s], hip = host['hip' + s], knee = host['knee' + s];
      // a ball joint (shoulder, hip): the roll about the bone's axis `ax` (the joint's frame), measured from the pose qRef
      var ball = function (j, to, i0, i1, im, ref) {
        var ax = inOf(j, to).normalize(), q0 = j.quaternion.clone(), qRef = q0.clone(), st = { a: null };
        if (ref) {   // (the arm held out sideways, a little down: `ref` in the figure's frame)
          var bd = ax.clone().applyQuaternion(q0), rd = ref.clone().transformDirection(fo.matrixWorld).transformDirection(M1.copy(j.parent.matrixWorld).invert());
          qRef.setFromUnitVectors(bd, rd).multiply(q0);
        }
        var qi = qRef.clone().invert(), roll = function () { return shape(st, rollOf(Q1.copy(qi).multiply(j.quaternion), ax), PI * 0.4, PI * 0.72); };
        var a0 = roll(), qU0 = j.quaternion.clone().multiply(Q2.setFromAxisAngle(ax, -a0)).clone();
        mk(i0, j, function (b) { b.quaternion.setFromAxisAngle(ax, -roll()); });
        mk(i1, j, function (b) { b.quaternion.setFromAxisAngle(ax, -0.5 * roll()); });
        rolls[NAMES[i0].slice(0, -4) + s] = st;
        mk(im, j.parent, function (b) { var a = roll(); b.position.copy(j.position); b.scale.copy(j.scale); b.quaternion.copy(j.quaternion).multiply(Q2.setFromAxisAngle(ax, -a)); b.quaternion.slerpQuaternions(qU0, Q3.copy(b.quaternion), 0.5); });
      };
      // a hinge (elbow, knee): half-way from the pose it was bound in
      var hinge = function (j, im) { var q0 = j.quaternion.clone(); mk(im, j.parent, function (b) { b.position.copy(j.position); b.scale.copy(j.scale); b.quaternion.slerpQuaternions(q0, j.quaternion, 0.5); }); };
      if (sh && el && hand) {
        ball(sh, el, UA0, UA1, SHM, new T.Vector3((inOf(fo, sh).x < 0 ? -1 : 1) * Math.cos(0.35), -Math.sin(0.35), 0));
        hinge(el, ELM);
        // the forearm: the hand's turn in the elbow's frame since the bind, D = swing x roll about the forearm
        var chain = [], nd = hand; while (nd && nd !== el) { chain.unshift(nd); nd = nd.parent; }
        var rel = function (q, p) { q.identity(); if (p) p.set(0, 0, 0); for (var i = 0; i < chain.length; i++) { if (p) p.add(VC.copy(chain[i].position).applyQuaternion(q)); q.multiply(chain[i].quaternion); } return q; };
        var W0 = new T.Vector3(), R0i = rel(new T.Quaternion(), W0).clone().invert(), fax = W0.clone().normalize(), fst = { a: null }, W = new T.Vector3();
        var D = function (p) { return rel(Q1, p).multiply(R0i); }, froll = function (p) { return shape(fst, rollOf(D(p), fax), PI * 0.64, PI * 0.75); };   // (115 degrees at most: 38 between bones)
        rolls['el' + s] = fst;
        mk(FA1, el, function (b) { b.quaternion.setFromAxisAngle(fax, froll() / 3); });
        mk(FA2, el, function (b) { b.quaternion.setFromAxisAngle(fax, froll() * 2 / 3); });
        mk(FA3, el, function (b) { b.quaternion.setFromAxisAngle(fax, froll()); });
        // (the wrist: all of the roll, half of the swing, about the wrist where it is now)
        mk(WRM, el, function (b) { var a = froll(W); QT.setFromAxisAngle(fax, a); b.quaternion.slerpQuaternions(QT, Q1, 0.5); b.position.copy(W).sub(VB.copy(W0).applyQuaternion(b.quaternion)); });
      } else for (var i = 0; i < 8; i++) mk(i, sh || host.hips || fo);
      if (hip && knee) { ball(hip, knee, TH0, TH1, HPM, null); hinge(knee, KNM); }
      else for (i = 8; i < NB; i++) mk(i, hip || host.hips || fo);
    });
    bones.forEach(function (b) { if (b.afkSolve) b.afkSolve(b); b.updateMatrixWorld(true); });
    // (rolls: the roll of each shoulder, forearm (el) and thigh (hip) as last posed, radians - for tests and tools)
    return { bones: bones, n0: tw.n0, sets: tw, rolls: function () { var r = {}; for (var k in rolls) r[k] = rolls[k].a; return r; } };
  }

  root.AFKTwist = { OFF: OFF, ROLL: ROLL, NAMES: NAMES, on: on, weights: weights, use: use, attach: attach };
})(typeof window !== 'undefined' ? window : this);
