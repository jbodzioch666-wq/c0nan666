/* ==========================================================================
 * DEPTHCRAWL AFK - fight_bow3d.js  (an archer's part of fight3d.js: bow, string, arrow and the two hands on them; THREE and the DC3D rig, no rules)
 * ==========================================================================
 * One classic script, one global: AFKFightBow; used by fight3d.js for a row with `bow: true` (the clip out of tools/afk-motion/bows.py says how far each
 * stage of a shot is, channel `bw`). Hips, chest, head and legs are fight3d.js's. ONE line rules an aimed shot: from the anchor (ANCHOR, at the corner of
 * the jaw, the head's frame) to the foe (S.aim, the scene's). The arrow lies on it, the bow stands across it as far out as the bow arm reaches, the nock
 * runs down it from the string's rest to the jaw, the string hand is at the nock, the string runs from the tips to that hand, and the arrow that flies
 * (loose) starts where the nocked one lay. Off the string the arrow goes the way the fingers point, out of the quiver and over the shoulder to the bow.
 *
 *   strike(S, C, special, api) -> seconds to the loose; a shot that is asked for before the last arrow is on the string: the way there goes faster
 *   arms(fig, S, J, c, D, api, B, K, dt)   the bow, both arms (world); -> [right, left hand off its place]
 *   strung(fig, B)      body3d.js, after the hands: string and arrow put where the hands now are;  clear(B)  DC3D's own string again
 *   loose(fig, p, d)    the nocked arrow's nock and way (world) as it was let go; false: none
 *   info(fig)           { arrow, on, draw, nock (world), way, aim, line: radians between arrow and foe } | null
 * DC3D turns the bow upright as it draws (M3D_UPS): its `xbAim` gives it our turn instead, and its `bowDraw` (the string) stands still meanwhile.
 * ========================================================================== */
(function () {
  'use strict';
  var T = null, K2 = null, ANCHOR = [-0.05, -0.012, 0.055], REST = [0.02, 0.085, -0.05], REACH = 0.955, CANT = { stalker1: 0.17, def: 0.1 };   // (the bow's lean, its foot away from the chest: how much so the drawn string clears this body's)
  function setup() {
    if (T) return true; if (!window.THREE) return false; T = window.THREE; var v = function () { return new T.Vector3(); }, q = function () { return new T.Quaternion(); };
    K2 = { A: v(), t: v(), u: v(), up: v(), x: v(), y: v(), z: v(), G: v(), N: v(), P: v(), r: v(), n: v(), sL: v(), sR: v(), Q: v(), ax: v(), d: v(), a: v(), v: v(), w: v(), qa: q(), qf: q(), qb: q(), qr: q(), q1: q(), q2: q(), q3: q(), M: new T.Matrix4(), p: [0, 0, 0] };
    return true;
  }
  function sm(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
  function basis(o, x, y, z) { return o.setFromRotationMatrix(K2.M.makeBasis(x, y, z)); }
  // is the arrow on the string at this moment of the take, is it in the fingers
  function on(S, tk) { return tk.kind === 'guard' || S.t < 0 || S.t >= tk.nock; }
  function has(S, tk) { return tk.kind === 'guard' || S.t < 0 && !S.gone || S.t >= tk.grab; }
  // ---- when: a whole shot (draw, loose, the next arrow on the string) goes in the time the hero's swings leave, first by a quicker way to the quiver and back
  function strike(S, C, special, begin) {
    var name = S.R.special[special] || S.R.blows[S.n % S.R.blows.length], K1 = C.by[name], tk = C.by[S.take], lead, left, due, gap = S.since; if (!K1) return null;
    if (!S.R.special[special]) S.n++; S.since = 0; lead = -K1.first;
    if (S.next || tk.kind !== 'guard' && S.t < 0) return Math.max(0.05, tk.kind !== 'guard' && S.t < 0 ? -S.t / S.rate : 0.05);   // (two at once: one arrow)
    left = tk.kind === 'guard' ? 0 : Math.max(0, tk.free - S.t);
    var whole = lead + K1.free, q = Math.max(1, Math.min(2.1, whole / Math.max(0.5, gap - 0.05))), r1 = Math.min(1.45, 1 + (q - 1) * 0.6);
    due = left / 2.3 + lead / r1; if (left > 0) due = Math.max(due, Math.min(left / Math.max(1, S.rate) + lead / r1, 0.6));
    S.after = Math.max(1, Math.min(2.3, K1.free / Math.max(0.3, gap - 0.05 - lead / r1)));   // (after the loose)
    if (left > 0) { S.rate = left / Math.max(0.02, due - lead / r1); S.next = { name: name, rate: r1 }; } else { S.rate = r1; begin(S, name, K1.first); }
    S.gone = false; S.wait = 0; return due;
  }
  // ---- once a body: the bow's turn in DC3D's frames, the hands' own ways, the quiver's nocks and foot
  function kit(fig, B, J, api) {
    var X = J.bow; if (X) return X; var W = B.bow, bw = W.bw, H = B.hands, i; if (!H[0] || !H[1]) return null;
    X = J.bow = { W: W, piv: bw.piv, arc: bw.arc, hand: J.R.hand, hook: 0, lean: new T.Vector3(), aim: new T.Vector3(), last: { p: new T.Vector3(), d: new T.Vector3(), ok: false } };
    X.rel = new T.Quaternion(); for (var o = bw.arc; o && o !== bw.piv; o = o.parent) X.rel.premultiply(o.quaternion); X.rel.invert();   // (the pivot's turn from the arc's)
    var way = function (h, z) { var x = h.d.clone().normalize(), y = h.a.clone().addScaledVector(x, -h.a.dot(x)).normalize(); return basis(new T.Quaternion(), x, y, new T.Vector3().crossVectors(x, y)).invert(); };
    X.jl = way(H[1]); X.jr = way(H[0]); X.d = H[0].d.clone().normalize();
    api.limb(B, J.R).fist.set(0, -0.04, 0);   // (the string lies in the fingers there: body3d poseHands)
    B.gear.forEach(function (g) { if (g.name === 'afkQuiverTilt') X.qv = g; });
    if (X.qv) { var m = X.qv.children[0], P = m.geometry.attributes.position, y1 = -1e9, y0 = 1e9, s = new T.Vector3(), n = 0, v = new T.Vector3(); m.updateMatrix(); for (i = 0; i < P.count; i++) { var y = v.fromBufferAttribute(P, i).applyMatrix4(m.matrix).y; y1 = Math.max(y1, y); y0 = Math.min(y0, y); } for (i = 0; i < P.count; i++) if (v.fromBufferAttribute(P, i).applyMatrix4(m.matrix).y > y1 - (y1 - y0) * 0.05) { s.add(v); n++; } X.top = s.divideScalar(n || 1); X.foot = y0; }
    if (W.arrow) { var a = W.arrow.children[0]; a.geometry.computeBoundingBox(); X.ay = a.scale.y; }
    X.len = 0; return X;
  }
  // ---- the arms
  function arms(fig, S, J, c, D, api, B, K, dt) {
    if (!setup()) return null; var X = kit(fig, B, J, api); if (!X) return null; var tk = S.tk, b = c.bw, aim = sm(b[0]), hold = sm(b[1]), draw = b[2], R = J.R, L = J.L, r = J.r, W = X.W, fo = fig.h.object3D, us = X.arc.getWorldScale(K2.v).x, i;
    r.head.updateWorldMatrix(true, false); L.sh.getWorldPosition(K2.sL); R.sh.getWorldPosition(K2.sR); r.head.localToWorld(K2.A.fromArray(ANCHOR));
    // the foe, kept a while when another comes
    var got = S.aim && S.aim(K2.t); if (!got && !X.seen) K2.t.set(0, 0.75, 6).applyQuaternion(K.qf).add(K2.sL).setY(K2.sL.y - 0.25); if (got || !X.seen) { if (X.seen) X.aim.lerp(K2.t, 1 - Math.exp(-dt / 0.07)); else X.aim.copy(K2.t); X.seen = X.seen || got; }
    K2.u.copy(X.aim).sub(K2.A).normalize();
    // the bow's turn: free as the clip has it, aimed across the line, a little canted
    K2.up.set(CANT[B.key] || CANT.def, 1, 0).applyQuaternion(K.qf); K2.up.addScaledVector(K2.u, -K2.up.dot(K2.u)).normalize(); basis(K2.qa, K2.u, K2.up, K2.z.crossVectors(K2.u, K2.up));
    K2.qf.copy(K.qf).multiply(K2.q1.fromArray(c.bq)); K2.qb.copy(K2.qf).slerp(K2.qa, aim); if (b[5] || D.bp) K2.qb.multiply(K2.q1.setFromAxisAngle(K2.v.set(0, 0, 1), -b[5] + D.bp * 0.4 * (1 - aim)));
    // its grip: free from the shoulder; aimed: on the line, as far out as the arm reaches with the elbow still soft
    var al = J.armL, back = W.bw.rest.x * us;
    K2.G.set(c.lh[0] + D.lx, c.lh[1] + D.ly, c.lh[2] + D.lz).multiplyScalar(al).applyQuaternion(K.qf).add(K2.sL);
    K2.r.fromArray(REST).multiplyScalar(W.bw.R * us); K2.v.copy(K2.r).applyQuaternion(K2.qa); K2.w.copy(K2.A).sub(K2.v).sub(K2.sL);   // (|w + u s| = reach)
    var pb = K2.w.dot(K2.u), pc = K2.w.lengthSq() - Math.pow(REACH * al, 2), s = -pb + Math.sqrt(Math.max(0, pb * pb - pc)); X.s = s;
    K2.x.copy(K2.w).addScaledVector(K2.u, s).add(K2.sL); K2.G.lerp(K2.x, aim);
    // the nock: on the resting string as high as the arrow lies (it points along the line from the first inch of the draw on) .. the jaw; the string hand there, at the quiver, or on its own way
    K2.N.set(back, REST[1] * W.bw.R * us, 0).applyQuaternion(K2.qb).add(K2.G); K2.n.copy(K2.A).addScaledVector(K2.u, -b[6] * J.arm * draw); K2.N.lerp(K2.n, draw);
    K2.P.set(c.rh[0], c.rh[1], c.rh[2]).multiplyScalar(J.arm).applyQuaternion(K.cq).applyQuaternion(K.qo).add(K2.sR); K2.a.set(0, 1, 0);
    var qv = X.qv ? sm(b[3]) : 0; if (X.qv) { X.qv.updateWorldMatrix(true, false); X.qv.localToWorld(K2.Q.copy(X.top)); K2.ax.set(0, 1, 0).transformDirection(X.qv.matrixWorld); K2.Q.addScaledVector(K2.ax, b[4] * J.arm); K2.P.lerp(K2.Q, qv); }
    K2.P.lerp(K2.N, hold);
    // (from the ear to the quiver over the shoulder, not through the neck)
    if (qv > 0 && S.t < tk.grab) K2.P.addScaledVector(K2.v.set(-0.9, 1.15, 0.4).applyQuaternion(K.cq).applyQuaternion(K.qo), 1.0 * J.arm * qv * (1 - qv));
    // the bow arm: the fist round the grip, the bow's turn the hand's
    K2.y.fromArray(c.le).applyQuaternion(K.qy); K2.p[0] = K2.y.x; K2.p[1] = K2.y.y; K2.p[2] = K2.y.z; K2.q3.copy(K2.qb).multiply(X.jl); var e1 = api.place(fo, B, L, K2.G, handL, K2.p);
    X.piv.parent.getWorldQuaternion(K2.q1).invert(); K2.q2.copy(K2.qb).multiply(X.rel); X.world = (X.world || new T.Quaternion()).copy(K2.q2); X.piv.quaternion.copy(K2.q1.multiply(K2.q2));
    // the string arm: the fingers along the arrow at the string, down the arrow in the quiver, straight on from the forearm between them; the elbow behind the arrow at full draw
    K2.d.copy(W.bw.rest).multiplyScalar(0); K2.w.copy(K2.r).applyQuaternion(K2.qb).add(K2.G); K2.d.copy(K2.w).sub(K2.N).normalize(); K2.up.set(0, 1, 0).applyQuaternion(K2.qb); K2.up.addScaledVector(K2.d, -K2.up.dot(K2.d)).normalize();
    basis(K2.qr, K2.d, K2.up, K2.z.crossVectors(K2.d, K2.up)).multiply(X.jr); SH.hold = hold; SH.qv = qv; SH.X = X;
    K2.y.fromArray(c.re).applyQuaternion(K.cq); K2.v.copy(K2.A).addScaledVector(K2.u, -0.52 * J.arm).sub(K2.sR).applyQuaternion(K2.q1.copy(K.qo).invert()); K2.v.y += 0.05 * J.arm; K2.v.normalize(); K2.v.addScaledVector(K2.w.set(-1, 0, 0).applyQuaternion(K.qy), 0.12); K2.y.lerp(K2.v, Math.max(0, Math.min(1, draw)));
    // (from the loose to the quiver and out of it the elbow stands out to her right: behind the ear a line toward the string would turn it round the arm)
    if (tk.kind !== 'guard' && S.t > 0) { var side = sm(S.t / 0.14) * (1 - sm((S.t - tk.grab - 0.05) / 0.3)); K2.y.normalize().lerp(K2.v.set(-1, 0.15, -0.12).applyQuaternion(K.cq), side); }
    K2.p[0] = K2.y.x; K2.p[1] = K2.y.y; K2.p[2] = K2.y.z; var e0 = api.place(fo, B, R, K2.P, handR, K2.p);
    X.on = on(S, tk); X.has = has(S, tk); X.draw = X.on ? Math.max(0, draw) : 0; X.pose = true; X.qk = qv; return [e0, e1];
  }
  var SH = {};
  function handL(e, q) { return q.copy(K2.q3); }
  function handR(e, q) {
    q.copy(e); if (SH.qv > 0) { K2.x.copy(SH.X.d).applyQuaternion(e); K2.z.copy(K2.ax).negate(); K2.q1.setFromUnitVectors(K2.x, K2.z); K2.q1.slerp(K2.q2.set(0, 0, 0, 1), 1 - SH.qv * Math.min(1, 1.0 / Math.max(0.01, 2 * Math.acos(Math.min(1, Math.abs(K2.q1.w)))))); q.premultiply(K2.q1); }
    return q.slerp(K2.qr, SH.hold);
  }
  // ---- string and arrow, after the hands are where they are
  function strung(fig, B, dt) {
    var J = B.fk, X = J && J.bow, S = fig.fight; if (!X || !X.pose || !S || S.w <= 0) return; X.pose = false; B.bowOn = X; var bw = X.W.bw, u = X.piv.userData, w = sm(S.w);
    if (!X.was) X.was = { draw: u.bowDraw || null }; u.bowDraw = still; u.xbAim = [X.world.x, X.world.y, X.world.z, X.world.w, w]; u.drawK = X.draw * w; u.loosed = false;
    X.piv.updateWorldMatrix(true, true); X.hand.updateWorldMatrix(true, false); var arc = X.arc, us = arc.getWorldScale(K2.v).x;
    // the fingers: hooked on the string or the arrow, open when they have neither
    // (the string: from the tips to the fingers, or straight, trembling a moment after the shot)
    X.hand.localToWorld(K2.P.set(0, -0.04, 0)); K2.n.copy(K2.P); arc.worldToLocal(K2.n); K2.N.copy(bw.rest); var held = X.on && w > 0.995 && (S.tk.kind === 'guard' || X.draw >= 0);
    if (held && K2.n.x < bw.rest.x + 0.05) K2.N.copy(K2.n); else if (S.t > 0 && S.t < 0.3 && S.take !== 'guard') K2.N.x += 0.05 * Math.cos(S.t * 170) * Math.exp(-S.t / 0.06);
    half(bw.top, bw.tipT); half(bw.bot, bw.tipB); bw.str.visible = false;
    var ar = bw.arrow; ar.visible = X.has && w > 0.5; if (!ar.visible) return;
    // (its way: over the rest beside the grip while it is on the string; before that out of the quiver, round by her right and before her to the bow (her side is to the foe: straight there it would turn about at once))
    K2.w.fromArray(REST).multiplyScalar(bw.R); arc.localToWorld(K2.w).sub(K2.P).normalize(); K2.d.copy(K2.w); var tk = S.tk, k = X.on ? 1 : (S.t - tk.grab - 0.17) / (tk.nock - 0.05 - tk.grab - 0.17); k = X.on ? 1 : k < 0 ? 0 : k > 1 ? 1 : k;
    if (!X.on) { K2.v.copy(bw.rest); K2.v.y += REST[1] * bw.R; arc.localToWorld(K2.v); K2.w.fromArray(REST).multiplyScalar(bw.R); arc.localToWorld(K2.w).sub(K2.v).normalize(); K2.d.copy(K2.w); }   // (the string's rest, not the hand: it comes close by the arrow's rest)
    if (k < 1) { k = k * k * (3 - 2 * k); J.r.torso.getWorldQuaternion(K2.q1); K2.y.set(-1, 0.3, 0.12).applyQuaternion(K2.q1); if (X.qv) K2.z.copy(K2.ax).negate(); else K2.z.copy(K2.y); var g = 1 - k; K2.d.multiplyScalar(k * k * k).addScaledVector(K2.y, 3.4 * k * g * g).addScaledVector(K2.z, g * g * g).addScaledVector(K2.y.set(-0.25, 0.2, 1).applyQuaternion(K2.q1), 3.4 * k * k * g).normalize(); }
    X.last.p.copy(K2.P); X.last.d.copy(K2.d); X.last.ok = X.on;
    ar.position.copy(arc.worldToLocal(K2.v.copy(K2.P))); arc.getWorldQuaternion(K2.q1).invert(); ar.quaternion.setFromUnitVectors(K2.x.set(1, 0, 0), K2.d.clone().applyQuaternion(K2.q1)); ar.scale.set(1, 1, 1);
    // (inside the tube it is no longer than the tube is deep: what is over comes out as it is drawn)
    if (X.W.arrow) { var m = X.W.arrow.children[0], L = (m.geometry.boundingBox.max.y - m.geometry.boundingBox.min.y) * X.ay * us, f = 1; if (X.qk > 0.5 && X.qv) { X.qv.localToWorld(K2.v.set(X.top.x, X.foot, X.top.z)); f = Math.min(1, K2.v.distanceTo(K2.P) * 0.95 / L); } X.f = X.f == null || f < X.f ? f : Math.min(f, X.f + 0.05); m.scale.y = X.ay * X.f; X.len = L; }
  }
  function still() {}
  function half(h, tip) { if (!h) return; K2.y.copy(K2.N).sub(tip); var L = K2.y.length(); h.position.copy(tip).addScaledVector(K2.y, 0.5); h.quaternion.setFromUnitVectors(K2.x.set(0, 1, 0), K2.y.normalize()); h.scale.set(1, L, 1); h.visible = true; }
  function clear(B) {
    var X = B.bowOn; if (!X) return; B.bowOn = null; B.hookK = null; var u = X.piv.userData; u.xbAim = null; u.drawK = 0; if (X.was && X.was.draw) u.bowDraw = X.was.draw; else delete u.bowDraw; X.was = null;
    var bw = X.W.bw; bw.str.visible = true; bw.top.visible = bw.bot.visible = bw.arrow.visible = false; var a = X.W.arrow && X.W.arrow.children[0]; if (a) a.scale.y = X.ay;
  }
  // how far the fingers are hooked (body3d poseHands): on the string or the arrow
  function hook(fig, B, dt) { var X = B.fk && B.fk.bow, S = fig.fight; if (!X || !X.pose || !S) return null; var to = X.on || X.has ? 1 : 0; if (S.tk.kind !== 'guard' && S.t < S.tk.grab && S.t > S.tk.grab - 0.06) to = 1; X.hook += (to - X.hook) * (1 - Math.exp(-Math.max(0, dt || 0) / 0.03)); return X.hook * sm(S.w); }
  function loose(fig, p, d) { var X = fig && fig.afkBody && fig.afkBody.fk && fig.afkBody.fk.bow, S = fig && fig.fight; if (!X || !S || S.w < 0.5 || !X.last.ok) return 0; p.copy(X.last.p); d.copy(X.last.d); S.gone = true; if (S.t < 0 && S.t > -0.12) S.t = 0; return X.len; }
  function info(fig) { var X = fig && fig.afkBody && fig.afkBody.fk && fig.afkBody.fk.bow; if (!X) return null; var l = X.last; return { arrow: X.has, on: X.on, draw: X.draw, nock: l.p.clone(), way: l.d.clone(), aim: X.aim.clone(), line: l.d.angleTo(X.aim.clone().sub(l.p)), s: X.s }; }
  window.AFKFightBow = { strike: strike, arms: arms, strung: strung, clear: clear, hook: hook, loose: loose, info: info, ANCHOR: ANCHOR, REST: REST };
})();
