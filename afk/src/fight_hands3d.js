/* ==========================================================================
 * DEPTHCRAWL AFK - fight_hands3d.js  (over fight3d.js: a weapon in both hands, a blade in each hand; no rules)
 * ==========================================================================
 * The Bloodreaver's greataxe: the right fist goes the clip's way and slides on the haft (channel `sl`: how far it is above the left), the axe lies as the
 * clip has it whatever the hand's roll, the left fist closes on the haft above its butt and slides up it where the arm would come up short.
 * The Cutpurse's dirk: its own channels (`lh` its fist, `oq` its turn) and its own blows, AFKFight.off2(fig, dist) -> seconds to the impact | null: with
 * nothing else under way the whole of him strikes (S.take is the dirk's take), during a blow of the dagger only the left arm does (S.off, `layer`).
 * Clips: tools/afk-motion/clips/fight_reaver.json, fight_purse.json (blades.py tells the rows). */
(function () {
  'use strict';
  var F = window.AFKFight; if (!F) return; var T = null, K = null, Z = null, R = F.ROWS;
  function setup() { if (T) return; T = window.THREE; K = F.kit(); var v = function () { return new T.Vector3(); }, q = function () { return new T.Quaternion(); }; Z = { W: q(), way: v(), at: v(), p: v(), h: v(), q: q(), hq: q(), v: v(), u: v(), q1: q(), q2: q(), q3: q(), one: q(), d: v() }; }
  function pole(c, k) { Z.p.fromArray(c[k]).applyQuaternion(K.cq); K.p2[0] = Z.p.x; K.p2[1] = Z.p.y; K.p2[2] = Z.p.z; return K.p2; }
  function hold(B, i, api, A) { var H = B.hands[i]; return H && H.hold ? H.hold.c : api.limb(B, A).fist; }

  // the hand round a handle that runs along `way`: rolled about the forearm to it (at most 1.8), bent the rest (at most 1.15). The roll goes on from the last
  // frame's (M.a, at most RATE a second further), so a hand never flips over where the handle passes the far side
  var RATE = 17, PI2 = Math.PI * 2;
  function aim(M, la, way, st) {
    var a0 = M.a; return function (e, q) {
      Z.v.copy(way).applyQuaternion(Z.q1.copy(e).invert()); var t = Math.atan2(Z.v.x, Z.v.z) - Math.atan2(la.x, la.z), f = F.sm((Math.hypot(Z.v.x, Z.v.z) - 0.3) / 0.45); t -= PI2 * Math.round((t - (a0 || 0)) / PI2); M.t = t;   // (nearly along the forearm: which way round says little)
      t = Math.max(-1.8, Math.min(1.8, t)); if (a0 != null) { t = a0 + (t - a0) * f; t = Math.max(a0 - RATE * st, Math.min(a0 + RATE * st, t)); } else t *= f; M.a = t;
      Z.q2.set(0, Math.sin(t / 2), 0, Math.cos(t / 2)); Z.q3.setFromUnitVectors(Z.u.copy(la).applyQuaternion(Z.q2), Z.v); var an = 2 * Math.acos(Math.min(1, Math.abs(Z.q3.w))); if (an > 1.15) Z.q3.slerp(Z.one, 1 - 1.15 / an);
      return q.copy(e).multiply(Z.q3).multiply(Z.q2);
    };
  }
  // how much nearer the shoulder a fist must come for the elbow to stay bent, from the arm as it was just put (its wrist's way and what it fell short)
  function short(A, lm, ws, err) { var M = lm.len * ws, u = (A.hand.getWorldPosition(Z.d).sub(K.sh).length() + err) / M; return u <= 0.86 ? 0 : (u - 0.86 - 0.115 * (1 - Math.exp(-(u - 0.86) / 0.115))) * M; }

  // ---- the greataxe
  function keep2(J, B) {
    setup(); var h = B.haft; if (!h) return; var n = h.node; J.list.push(n); J.pos.push(n);
    // (the haft's way in each hand: the left's the same way up as the right's)
    J.hR = new T.Vector3(0, 1, 0).applyQuaternion(n.getWorldQuaternion(Z.q)); J.R.hand.getWorldQuaternion(Z.q).invert(); J.hR.applyQuaternion(Z.q); var m = J.hR.clone(); m.x = -m.x;
    J.hL = B.hands[1] ? B.hands[1].a.clone().multiplyScalar(B.hands[1].a.dot(m) < 0 ? -1 : 1) : m;
  }
  function axeR(S, J, c, D, B, fo, api) {
    if (!B.haft) return 0; setup(); var A = J.R, h = B.haft, n = h.node, l, m;
    Z.W.fromArray(c.bq); if (D.bp || D.by) Z.W.multiply(K.q1.setFromEuler(K.e.set(D.bp, 0, D.by))); Z.W.premultiply(K.qf); Z.way.set(0, 1, 0).applyQuaternion(Z.W);
    A.sh.getWorldPosition(K.sh); K.fist.set(c.rh[0] + D.fx, c.rh[1] + D.fy, c.rh[2] + D.fz); l = K.fist.length(); K.fist.multiplyScalar(J.arm).applyQuaternion(K.cq).applyQuaternion(K.qo).add(K.sh);
    var turn = aim(S.mR || (S.mR = {}), J.hR, Z.way, S.st), p = pole(c, 're').slice(), AL = J.L, lL = api.limb(B, AL), tL = aim(S.mL || (S.mL = {}), J.hL, Z.way, S.st), pL = pole(c, 'le').slice(), e, i, hh = hold(B, 0, api, A); J.sl = c.sl[0] * J.arm;
    var put = function () { A.sh.getWorldPosition(K.sh); e = api.place(fo, B, A, K.fist, turn, p); m = short(A, api.limb(B, A), A.sh.getWorldScale(K.X).x, e); if (m > 1e-5) e = api.place(fo, B, A, K.fist.addScaledVector(Z.d.copy(K.fist).sub(K.sh).normalize(), -m), turn, p); A.hand.localToWorld(Z.h.copy(hh)); };
    // (the butt further off than the left arm reaches: the whole axe that much nearer)
    for (put(), i = 0; i < 3; i++) { AL.sh.getWorldPosition(K.sh); K.L.copy(Z.h).addScaledVector(Z.way, -J.sl); J.e1 = api.place(fo, B, AL, K.L, tL, pL); m = short(AL, lL, AL.sh.getWorldScale(K.X).x, J.e1); if (m < 0.001 || i === 2) break; K.fist.addScaledVector(Z.d.copy(K.L).sub(K.sh).normalize(), -m); put(); }
    // the axe through the fist, its edge the clip's way
    var ws = n.getWorldScale(K.X).x; Z.p.set(h.x, h.y + J.sl / ws, h.z).multiplyScalar(ws).applyQuaternion(Z.W); Z.at.copy(Z.h).sub(Z.p);
    n.quaternion.copy(n.parent.getWorldQuaternion(K.q1).invert()).multiply(Z.W); n.position.copy(n.parent.worldToLocal(Z.at)); n.updateMatrixWorld(true); return e;
  }
  function axeL(S, J) { return J.e1 || 0; }   // (put with the right: they hold one thing)
  if (R.reaver === undefined) R.reaver = { clip: 'fight_reaver', yaw: 0.55, near: true, blows: ['cleave', 'sweep', 'chop'], special: { 'Sundering Blow': 'split' }, kit: keep2, arm0: axeR, arm1: axeL,
    // (restless: deep breaths through the shoulders, the weight never still, the axe's head weaving before him)
    live: function (S, D) { var t = S.life, k = 1 - 0.9 * S.act, b = Math.sin(t * 2.7), b2 = Math.sin(t * 2.7 - 0.7); D.hx *= 1.7; D.hy += (b * 0.007 - 0.004) * k; D.cp += b2 * 0.022 * k; D.cy += Math.sin(t * 1.13) * 0.03 * k; D.fy += b2 * 0.014 * k; D.bp += Math.sin(t * 1.9) * 0.05 * k; D.by += Math.sin(t * 1.35 + 1) * 0.06 * k; },
    // (he hardly gives: a jolt, and he leans into it)
    hurt: function (D, go, side) { D.hz -= 0.02 * go; D.hy -= 0.045 * go; D.cp += 0.13 * go; D.cy += 0.11 * side * go; D.cr += 0.05 * side * go; D.np -= 0.12 * go; D.fy -= 0.03 * go; D.bp += 0.07 * go; } };

  // ---- the dirk
  function keepO(J, B) { setup(); J.offW = J.r.offWpn || null; }
  function dirk(S, J, c, D, B, fo, api) {
    setup(); var A = J.L, lm = J.lmL = api.limb(B, A), ws = A.sh.getWorldScale(K.X).x, l; A.sh.getWorldPosition(K.sh);
    if (!J.relL) { if (J.offW) { A.hand.getWorldQuaternion(K.q1).invert(); J.offW.getWorldQuaternion(K.q2); J.relL = K.q1.multiply(K.q2).invert().clone(); } else J.relL = new T.Quaternion(); }
    K.fist.set(c.lh[0] - D.fx, c.lh[1] + D.fy + D.ly * 0.4, c.lh[2] - D.fz + D.lz * 0.5); l = K.fist.length(); K.fist.multiplyScalar(F.reach(l) / l * J.arm).applyQuaternion(K.cq).applyQuaternion(K.qo).add(K.sh);
    Z.W.fromArray(c.oq); if (D.bp || D.by) Z.W.multiply(K.q1.setFromEuler(K.e.set(-D.bp * 0.7, 0, D.by))); Z.hq.copy(K.qf).multiply(Z.W).multiply(J.relL); F.wristIn(K.fist, Z.hq, lm, K.sh, ws);
    return api.place(fo, B, A, K.fist, function (e, q) { return q.copy(Z.hq); }, pole(c, 'le'));
  }
  function layer(S, C, o) {
    var L = S.off; if (!L) return; var tk = C.by[L.take]; if (S.take === L.take) { L.t = S.t; L.w = 1; return; }
    L.t += S.st * L.rate; if (L.t >= tk.last) { S.off = null; return; } L.w = Math.min(1, L.w + S.st / 0.1);
    var a = window.AFKMotion.sample(tk, L.t, S.osmp || (S.osmp = {})), w = F.sm(L.w) * F.sm((tk.last - L.t) / 0.22), P = S.opart || (S.opart = {}), Q = S.onow || (S.onow = {}); ['lh', 'le', 'oq'].forEach(function (k) { P[k] = a[k]; Q[k] = o[k]; }); F.between(Q, P, w, Q);
  }
  F.off2 = function (fig, dist) {
    var C = F.ready(fig), S = fig && fig.fight, L; if (!C || !S.R.offs) return null; L = S.off;
    if (L && L.t < C.by[L.take].free) return Math.max(0.05, -L.t / L.rate);
    var name = S.R.offs[(S.on2 = (S.on2 || 0) + 1) % S.R.offs.length], K1 = C.by[name], main = F.busy(fig) > 0; S.off = { take: name, t: K1.first, w: main ? 0 : 1, rate: 1 };
    if (!main) { var Lg = fig.afkBody.fk ? fig.afkBody.fk.len : 0.41; S.rate = 1; S.k = !dist || !K1.go ? 1 : Math.max(0.85, Math.min(1.45, (dist / Lg - K1.far + K1.go) / K1.go)); F.aimLow(fig, S, C, K1); F.begin(S, name, K1.first); }
    return -K1.first;
  };
  if (R.purse === undefined) R.purse = { clip: 'fight_purse', yaw: 0.55, near: 0.4, blows: ['stab', 'slash', 'rip'], offs: ['jab', 'hook'], special: { 'Opening Strike': 'dash' }, kit: keepO, arm1: dirk, layer: layer,
    // (never still: light on the balls of his feet, the two blades circling a little apart from one another)
    live: function (S, D) { var t = S.life, k = 1 - 0.9 * S.act, b = Math.sin(t * 6.2), b2 = Math.sin(t * 6.2 - 0.9); D.hy += (b * 0.017 - 0.006) * k; D.hx += Math.sin(t * 3.1) * 0.018 * k; D.hz += Math.sin(t * 1.9 + 0.6) * 0.022 * k; D.cp += b2 * 0.014 * k; D.cy += Math.sin(t * 1.55) * 0.05 * k; D.np -= b2 * 0.012 * k; D.fy += b2 * 0.02 * k; D.fz += Math.sin(t * 1.55 + 0.5) * 0.03 * k; D.bp += Math.sin(t * 2.3) * 0.09 * k; D.by += Math.sin(t * 1.7 + 1) * 0.1 * k; D.ly += Math.sin(t * 3.1 + 1.2) * 0.03 * k; D.lz += Math.sin(t * 1.55 + 2.4) * 0.03 * k; },
    // (he goes with it: ducked, a sway off the line, the blades drawn in)
    hurt: function (D, go, side) { D.hz -= 0.13 * go; D.hy -= 0.07 * go; D.hx += 0.05 * side * go; D.cp += 0.1 * go; D.cy += 0.26 * side * go; D.cr += 0.12 * side * go; D.np -= 0.06 * go; D.fz -= 0.07 * go; D.lz -= 0.07 * go; D.fy += 0.04 * go; } };
})();
