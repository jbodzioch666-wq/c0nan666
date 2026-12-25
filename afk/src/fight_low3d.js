/* ==========================================================================
 * DEPTHCRAWL AFK - fight_low3d.js  (over fight3d.js: blows and guard against a low foe, a wolf or a crocodile; no rules)
 * ==========================================================================
 * AFKFightLow.lay(S, C, tk, a, J) changes the channels of this moment's take before they are blended with the one before: deeper knees, hips and chest bowed toward
 * the foe, the eyes on it, the fist lowered, the weapon pitched down with them. Told in the fight's frame, so whatever holds the weapon (one hand, both, a blade in each)
 * goes along. S.foe {top, at, x, z}: how high the foe stands where a blow meets it, how high a blow should come in (never under a crab's raised shell) and where the nearest of its skin is from the hero (world units; scene3d.js lowFoe, measured once a foe), null for one that
 * is not low: then nothing here touches a channel.
 * How much a blow is aimed down is worked out when it begins (`plan`): the take's own pose at the impact on this body, and the least bow (0 .. 1, `u`) that brings the weapon
 * down to the foe's upper body; a chop that is low enough by itself keeps its way. The step is then measured again. It stays as it is until the blow is over. */
(function () {
  'use strict';
  var F = window.AFKFight; if (!F) return; var sm = F.sm, M = 0.86 / 1.75, V = [0, 0, 0], X = [0, 0, 0], N = {}, SIN = Math.sin, COS = Math.cos;
  // the most a blow may ask: knees (leg lengths), hips, chest, the head's own way down, the weapon beyond the bow (radians), the fist (arm lengths)
  var TALL = 1.24, FULL = 0.85;   // (metres of a man: from this height up a foe is not low; from this down the guard is the low one)
  var MOST = { dip: 0.3, hip: 0.2, chest: 0.36, head: 0.34, aim: 0.5, drop: 0.2 };
  // the guard before a low foe (with a two-handed haft only the eyes: lower fists would lay its butt in the front thigh)
  var WAIT = { dip: 0.06, hip: 0.04, chest: 0.07, head: 0.14, aim: 0, drop: 0.02, turn: 0, back: 0 };
  // a foe's own skin as it stands: how high it is where a blow meets it (its first 0.7 m from the hero's side, along its middle: a crab's claws stand out beside), how far that side is from its middle
  function measure(O) {
    T = T || window.THREE; var v = new T.Vector3(), xs = [], ys = [], i, k, all = 0, ms = []; O.updateMatrixWorld(true);
    O.traverseVisible(function (m) { if (m.isMesh && m.geometry.attributes.position && m.layers.mask !== (1 << 31)) { ms.push(m); all += m.geometry.attributes.position.count; } });
    ms.forEach(function (m) { var n = m.geometry.attributes.position.count, s = Math.max(1, Math.floor(all / 1500)); for (i = Math.min(n - 1, s >> 1); i < n; i += s) { m.getVertexPosition(i, v); m.localToWorld(v); if (Math.abs(v.z - O.position.z) < 0.09) { xs.push(v.x); ys.push(v.y); } } });
    if (xs.length < 20) return null; var x0 = xs.slice().sort(function (a, b) { return a - b; })[Math.floor(xs.length * 0.015)], top = 0, n = 0, high = 0, low = 9;
    for (k = 0; k < 3; k++) { var k1, c = ys.filter(function (y, j) { return xs[j] >= x0 + k * 0.115 && xs[j] < x0 + (k + 1) * 0.115; }).sort(function (a, b) { return a - b; }); if (c.length > 3) { k1 = c[Math.floor(c.length * 0.95)]; top += k1; if (k < 2) low = Math.min(low, c[Math.floor(c.length * 0.15)]); n++; high = Math.max(high, k1); } }
    if (!n || high > TALL * M) return null; top /= n; return { top: top, at: Math.max(top * 0.7, low + (top - low) * 0.2), high: high, front: O.position.x - x0, x: 0, z: 0, deep: Math.min(1, Math.max(0.1, (TALL - high / M) / (TALL - FULL))) };
  }
  function mul(a, b, o) { var x = a[0], y = a[1], z = a[2], w = a[3], X1 = b[0], Y = b[1], Z = b[2], W = b[3]; o[0] = w * X1 + x * W + y * Z - z * Y; o[1] = w * Y - x * Z + y * W + z * X1; o[2] = w * Z + x * Y - y * X1 + z * W; o[3] = w * W - x * X1 - y * Y - z * Z; return o; }
  function rot(q, v, o) { var x = v[0], y = v[1], z = v[2], a = q[0], b = q[1], c = q[2], w = q[3], s = 2 * (b * z - c * y), t = 2 * (c * x - a * z), u = 2 * (a * y - b * x); o[0] = x + w * s + b * u - c * t; o[1] = y + w * t + c * s - a * u; o[2] = z + w * u + a * t - b * s; return o; }
  function inv(q, o) { o[0] = -q[0]; o[1] = -q[1]; o[2] = -q[2]; o[3] = q[3]; return o; }
  function rx(an, o) { o[0] = SIN(an / 2); o[1] = o[2] = 0; o[3] = COS(an / 2); return o; }
  function q4() { return [0, 0, 0, 1]; }
  var T = null, QA = null, VA = null, VB = null;
  var A = q4(), B = q4(), C0 = q4(), C1 = q4(), H0 = q4(), D = q4();

  // ---- this body: where its shoulders sit, how far its weapons reach (world units; once a body and weapon)
  function own(J) {
    if (J.low) return J.low; T = T || window.THREE; QA = QA || new T.Quaternion(); VA = VA || new T.Vector3(); VB = VB || new T.Vector3(); var r = J.r, v = new T.Vector3(), w = new T.Vector3(), o = J.low = {}; r.hips.updateWorldMatrix(true, true);
    var hs = r.hips.getWorldScale(w).x, ts = r.torso.getWorldScale(new T.Vector3()).x; r.hips.worldToLocal(r.torso.getWorldPosition(v)); o.t = [v.x * hs, v.y * hs, v.z * hs];
    [['r', J.R], ['l', J.L]].forEach(function (k) { r.torso.worldToLocal(k[1].sh.getWorldPosition(v)); o[k[0]] = [v.x * ts, v.y * ts, v.z * ts]; }); o.ws = J.R.sh.getWorldScale(w).x; o.y0 = r.hips.parent.getWorldPosition(v).y - J.O.getWorldPosition(w).y; o.os = J.O.getWorldScale(w).x; return o;
  }
  function reachOf(B0, A1, re, fist) {   // from the fist to the end of what it holds
    var m = null; B0.gear.forEach(function (g) { if (re.test(g.name)) m = g; }); if (!m) return 0; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); m.updateWorldMatrix(true, false);
    var v = new window.THREE.Vector3(), h = B0.haft; if (h) { var s = h.node.getWorldScale(v).x; return (h.m.position.y + m.geometry.boundingBox.max.y * h.m.scale.y - h.y) * s; }
    return (m.geometry.boundingBox.max.y - m.worldToLocal(A1.hand.localToWorld(v.copy(fist))).y) * m.getWorldScale(new window.THREE.Vector3()).y;
  }
  // a fist (from the hero's middle on the ground, the fight's frame) by the channels
  function fistAt(J, c, left, o) {
    var L = J.len * J.low.os, s = left ? J.low.l : J.low.r, f = left ? c.lh : c.rh, l = Math.hypot(f[0], f[1], f[2]) || 1, k = J.arm * (left || !J.haftOn ? F.reach(l) / l : 1); mul(c.hq, c.tq, D);
    rot(c.hq, J.low.t, V); o[0] = c.hp[0] * L + V[0]; o[1] = J.low.y0 + J.hipY * J.low.os + c.hp[1] * L + V[1]; o[2] = c.hp[2] * L + V[2]; X[0] = s[0] + f[0] * k; X[1] = s[1] + f[1] * k; X[2] = s[2] + f[2] * k; rot(D, X, V); o[0] += V[0]; o[1] += V[1]; o[2] += V[2];
    var rel = left ? J.relL : J.rel, lm = left ? J.lmL : J.lmR; if (J.haftOn || !rel || !lm) return o;
    // (the wrist kept within the arm's reach, as fight3d.js does)
    rot(D, s, V); var hx = c.hp[0] * L, q = left ? c.oq : c.bq; rot(c.hq, J.low.t, X); VB.set(hx + X[0] + V[0], J.low.y0 + J.hipY * J.low.os + c.hp[1] * L + X[1] + V[1], c.hp[2] * L + X[2] + V[2]);
    F.wristIn(VA.set(o[0], o[1], o[2]), QA.set(q[0], q[1], q[2], q[3]).multiply(rel), lm, VB, J.low.ws); o[0] = VA.x; o[1] = VA.y; o[2] = VA.z; return o;
  }
  function way(q, o) { V[0] = 0; V[1] = 1; V[2] = 0; return rot(q, V, o); }

  function ry(an, o) { o[0] = o[2] = 0; o[1] = SIN(an / 2); o[3] = COS(an / 2); return o; }
  // ---- the channels bowed by p
  function bow(S, c, p) {
    var tw = !!S.R.offs, l = p.hip + p.chest, i; mul(c.hq, c.tq, C0); c.hp[1] -= p.dip; c.hp[2] += p.dip * 0.2;
    H0[0] = c.hq[0]; H0[1] = c.hq[1]; H0[2] = c.hq[2]; H0[3] = c.hq[3]; mul(rx(p.hip, A), H0, B); for (i = 0; i < 4; i++) c.hq[i] = B[i];
    mul(rx(l, A), C0, C1); if (p.turn) { mul(ry(p.turn, A), C1, D); for (i = 0; i < 4; i++) C1[i] = D[i]; } mul(inv(B, D), C1, A); for (i = 0; i < 4; i++) c.tq[i] = A[i];
    mul(C0, c.nq, A); mul(rx(p.head, D), A, B); mul(inv(C1, D), B, A); for (i = 0; i < 4; i++) c.nq[i] = A[i];
    V[0] = 0; V[1] = -p.drop; V[2] = 0; inv(C1, D); rot(D, V, X); c.rh[0] += X[0]; c.rh[1] += X[1]; c.rh[2] += X[2]; if (tw) { c.lh[0] += X[0]; c.lh[1] += X[1]; c.lh[2] += X[2]; }
    pitch(c.bq, l + p.aim, p.turn); if (tw && c.oq) pitch(c.oq, l + p.aim, p.turn);
    if (!tw && c.lh) {   // (the left arm is told in the fight's frame: a shield goes down with the bow, out of a backhand's way; a thing that hangs from the hand is kept off the ground and out of the beast's face)
      if (S.R.shield) { var y = c.lh[1], z = c.lh[2], an = l * 0.9; c.lh[1] = y * COS(an) - z * SIN(an); c.lh[2] = z * COS(an) + y * SIN(an) - (p.back || 0) * 0.95; if (c.sn) { y = c.sn[1]; z = c.sn[2]; an = l * 0.5; c.sn[1] = y * COS(an) - z * SIN(an); c.sn[2] = z * COS(an) + y * SIN(an); } } else {
        var y1 = c.lh[1], z1 = c.lh[2], a1 = l * 0.6 + p.dip * 2; c.lh[1] = y1 * COS(a1) + z1 * SIN(a1); c.lh[2] = z1 * COS(a1) - y1 * SIN(a1);   // (the arm swung up and forward as it is: clear of the knee)
      }
      if (p.turn) { V[0] = c.lh[0]; V[1] = c.lh[1]; V[2] = c.lh[2]; rot(ry(p.turn, A), V, X); c.lh[0] = X[0]; c.lh[1] = X[1]; c.lh[2] = X[2]; if (c.oq) pitch(c.oq, 0, p.turn);
        if (c.sn) { V[0] = c.sn[0]; V[1] = c.sn[1]; V[2] = c.sn[2]; rot(A, V, X); c.sn[0] = X[0]; c.sn[1] = X[1]; c.sn[2] = X[2]; }   // (the shield's face goes round with the shoulders: a backhand comes from over it)
      }
    }
  }
  function pitch(q, an, turn) { D[0] = q[0]; D[1] = q[1]; D[2] = q[2]; D[3] = q[3]; mul(rx(an, A), D, B); if (turn) { D[0] = B[0]; D[1] = B[1]; D[2] = B[2]; D[3] = B[3]; mul(ry(turn, A), D, B); } q[0] = B[0]; q[1] = B[1]; q[2] = B[2]; q[3] = B[3]; }
  // the weapon's end over the ground: turned up about the fist by what is missing
  var P = [0, 0, 0], W = [0, 0, 0];
  function offGround(J, c, left, len, q) {
    if (!len) return; fistAt(J, c, left, P); way(q, W); var lo = 0.03, e = 0.03, y = P[1] + W[1] * len, m = lo - y, up = m > e ? m : m < -e ? 0 : (m + e) * (m + e) / (4 * e); if (!up) return;
    var a = Math.asin(Math.max(-1, Math.min(1, W[1]))), b = Math.asin(Math.max(-1, Math.min(0.9, W[1] + up / len))), h = Math.hypot(W[0], W[2]) || 1, s = SIN((b - a) / 2);
    D[0] = -W[2] / h * s; D[1] = 0; D[2] = W[0] / h * s; D[3] = COS((b - a) / 2); mul(D, q, A); q[0] = A[0]; q[1] = A[1]; q[2] = A[2]; q[3] = A[3];
  }
  // (u: down; r: forward - hips and chest further over the front foot, the weapon kept as level as it was; turn: the shoulders and the weapon turned to where the foe stands)
  function parts(u, r, turn, o) { o.dip = MOST.dip * u; o.hip = MOST.hip * Math.max(u, r); o.chest = MOST.chest * Math.max(u, r * 0.8); o.head = MOST.head * Math.min(1, u * 1.4); o.aim = MOST.aim * u * u - (o.hip + o.chest - (MOST.hip + MOST.chest) * u) * 0.8; o.drop = MOST.drop * u; o.turn = turn; return o; }

  function step(S, C, c, k) { var g = C.by.guard.ch; if (k !== 1) { c.hp[2] = g.hp[2] + (c.hp[2] - g.hp[2]) * k; } }
  // ---- how far down this blow is to go
  function plan(S, C, tk, J, B0) {
    var o = own(J), left = S.R.offs && S.R.offs.indexOf(tk.name) >= 0, A1 = left ? J.L : J.R, H = B0.hands[left ? 1 : 0], f = H && H.hold ? H.hold.c : null; J.haftOn = !!B0.haft;
    var len = f ? reachOf(B0, A1, left ? /dirk/ : /^afkGear:.*(sword|hammer|axe|mace|dagger|staff|wand)/, f) : 0.4, E = S.foe, L = J.len * o.os, k = S.k, go = 0, u = 0, r = 0, turn = 0, wx = 0, m = 0, x0 = 0, ts = 0, tc = 0, least = S.R.offs ? 0.55 : 0.85,   // (a short man with short blades: no nearer than they need, or his head is in the wolf's)
       i, j, lo, hi, y, zc, tz, q = N;
    // (where its skin is in the fight's frame)
    var an = J.O.rotation.y + S.R.yaw, ed = E.x * SIN(an) + E.z * COS(an), ex = E.x * COS(an) - E.z * SIN(an);
    var bash = tk.kind === 'bash', want = E.at, deep = 0.13 * M, g = C.by.guard.ch, s;
    var at = function (u1, t) {   // the height of the weapon where the foe's skin is, a hand's breadth in
      s = window.AFKMotion.sample(tk, t || 0, S.lsmp || (S.lsmp = {})); go = (s.hp[2] - g.hp[2]) * L; step(S, C, s, k); bow(S, s, parts(u1, r, turn, q));
      if (bash) { rot(s.hq, o.t, V); y = o.y0 + o.os * J.hipY + s.hp[1] * L + V[1]; mul(s.hq, s.tq, D); rot(D, o.l, V); y += V[1] + s.lh[1] * J.arm; tz = 9; return y; }
      var fs = fistAt(J, s, left, P), ln = len - (B0.haft && s.sl ? s.sl[0] * J.arm : 0), w; way(left ? s.oq : s.bq, W); tz = fs[2] + W[2] * ln; zc = Math.min(tz, ed + deep); w = Math.abs(W[2]) > 0.05 ? (zc - fs[2]) / W[2] : ln; w = Math.max(ln * 0.45, Math.min(ln, w)); wx = fs[0] + W[0] * w; return fs[1] + W[1] * w;
    };
    var low = function (u1) { return at(u1, Math.min(0.02, ts + 0.01)); };
    // (a backhand comes from over the shield: no turn, that would lay the weapon in it, and the shield is drawn in)
    s = window.AFKMotion.sample(tk, -0.12, S.lsmp || (S.lsmp = {})); way(s.bq, W); var over = S.R.shield && !bash && W[0] > 0.3;
    for (j = 0; j < 4; j++) {
      if (low(0) <= want) u = 0; else if (low(1) > want) u = 1; else for (lo = 0, hi = 1, i = 0; i < 8; i++) { u = (lo + hi) / 2; if (low(u) > want) lo = u; else hi = u; }
      tc = Math.max(-0.02, Math.min(0.02, ts)); y = at(u, tc); if (bash || !go || ed < 0.1) break; k = Math.max(least, Math.min(1.45, k + (ed + deep - tz) / go)); y = at(u, tc);
      if (ed + deep * 0.7 - tz > 0.004) r = Math.min(1, r + (ed + deep * 0.7 - tz) / 0.2);
      // (when the weapon crosses the foe's middle: that is the moment its height counts; a chop that comes down beside a narrow beast is turned to it, a sweep that crosses well before or after the impact by half)
      for (m = 9, ts = 0, i = -4; i < 5; i++) { at(u, i * 0.01); wx -= ex; if (i === 0) x0 = wx; if (i > -4 && wx * lo < 0) hi = 2; else if (i === -4) hi = 0; if (Math.abs(wx) < m) { m = Math.abs(wx); ts = i * 0.01; } lo = wx; }
      if (!over && (hi === 2 ? Math.abs(ts) > 0.025 : m > 0.02)) turn = Math.max(-0.3, Math.min(0.3, turn - Math.atan2(x0, zc) * (hi === 2 ? 0.5 : 1)));
    }
    if (bash) { u *= 0.7; r = 0; } else S.k = k; S.lw = { take: tk.name, u: u, r: r, y: y, want: want, tz: tz, len: len, p: parts(u, r, turn, {}) }; S.lw.p.back = over ? u : 0; if (left) S.lwl = len; else S.lwr = len;
  }

  var NOW = {}, KEYS = ['dip', 'hip', 'chest', 'head', 'aim', 'drop', 'turn', 'back'];
  function lay(S, C, tk, a, B0) {
    var J = B0 && B0.fk, to = S.foe && !S.R.casts ? S.foe.deep : 0, st = S.st || 0; S.low = S.low || 0;
    if (S.low !== to) { S.low += (to - S.low) * (1 - Math.exp(-st / 0.22)); if (Math.abs(S.low - to) < 0.002) S.low = to; }
    if (tk.kind === 'guard') { S.lw = null; }
    if (!S.low && !S.lw || !J || !J.arm) return; own(J); J.haftOn = !!B0.haft;
    var w = S.lw && S.lw.take === tk.name ? S.lw : null, t = S.t, i, k, e = 0, e2 = 0, e3 = 0, v;
    if (w) {   // (the knees first, then the bow, the arm and the weapon last; held through the foe; up again together, with a two-handed haft soon: its butt is hauled back past the front thigh)
      var q = Math.min(1, -tk.first / 0.45), out = 1 - sm((t - 0.1) / Math.max(0.25, (tk.last - 0.1) * (B0.haft ? 0.3 : 0.75))); e = sm((t / q + 0.36) / 0.32) * out; e2 = sm((t / q + 0.29) / 0.27) * out; e3 = sm((t / q + 0.24) / 0.23) * out;
    }
    for (i = 0; i < 8; i++) { k = KEYS[i]; v = B0.haft && k !== 'head' ? 0 : WAIT[k] * S.low; NOW[k] = w ? v + (w.p[k] - v) * (i === 0 ? e : i < 4 || i === 7 ? e2 : e3) : v; }
    bow(S, a, NOW); if (S.lwr) offGround(J, a, false, S.lwr - (B0.haft && a.sl ? a.sl[0] * J.arm : 0), a.bq); if (S.R.offs && S.lwl && a.oq) offGround(J, a, true, S.lwl, a.oq);
  }
  window.AFKFightLow = { measure: measure, fistAt: fistAt, plan: plan, lay: lay, MOST: MOST, WAIT: WAIT, off: false };
})();
