/* Depthcrawl AFK - tools/afk-motion/fightmeasure.js: run in the page by fight.js and by the test fight-motion. SETUP() makes window.__F (the fight stepped
 * by hand, 60 steps a second, the rules hearing of every third), MEASURE([seconds, haste]) plays that long and gives the worst of everything and when. */
'use strict';
const SETUP = () => {
  __afk.timeScale = 0; const s = __afk.scene, W = window.__F = { n: 0 }, V = () => new THREE.Vector3(), cv = document.querySelector('canvas.scene3d');
  // one step of 1/60 s; the rules hear of it each third one; the foe never falls
  W.step = () => { const S = __afk.state; if (S.act && S.act.foe && !W.mortal) S.act.foe.hp = S.act.foe.maxHp = 1e6; S.hero.hp = Math.max(S.hero.hp, 60); if (W.n++ % 3 === 0) __afk.advance(0.05); s.camHold = null; s.frame(1 / 60); };
  W.gear = k => { let g = null; s.heroFig.h.object3D.traverse(o => { if (!g && o.isMesh && /^afkGear:/.test(o.name) && k.test(o.name)) g = o; }); return g; };
  W.tip = (at) => { if (AFKFight.ROWS[__afk.state.cls] && AFKFight.ROWS[__afk.state.cls].bow) { const A = s.heroFig.h.e.rig.arms; return (A[0].s < 0 ? A[0] : A[1]).hand.localToWorld(V().set(0, -0.04, 0)); } const m = W.gear(/sword|hammer|axe|mace|dagger|staff|wand/); m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox; return V().set((bb.min.x + bb.max.x) / 2, at == null ? bb.max.y : at, (bb.min.z + bb.max.z) / 2).applyMatrix4(m.updateWorldMatrix(true, false) || m.matrixWorld); };
  W.view = (yaw, D, ly, side) => { const f = s.heroFig, o = f.h.object3D, d = f.h.e.dcH; if (yaw == null) { s.camHold = null; s.frame(0); return; } const a = o.rotation.y + AFKFight.ROWS[__afk.state.cls].yaw; s.camHold = { cx: o.position.x + Math.sin(a) * (side || 0), cz: o.position.z + Math.cos(a) * (side || 0), ly: o.position.y + d * ly, D: D * d, yaw: a + yaw }; s.frame(0); };
  // the picture just drawn, a cut of it round the hero, with the tip's way
  W.shot = (w, h, crop, way) => { const c = document.createElement('canvas'), k = cv.width / innerWidth; c.width = w; c.height = h; const g = c.getContext('2d'); s.frame(0); let cx = 0.5, cy = 0.5, z = 1; if (crop) { const q = V().copy(s.heroFig.h.object3D.position); q.y += 0.55; q.x += crop[1]; q.project(s.camera); cx = q.x / 2 + 0.5; cy = 0.5 - q.y / 2; z = crop[0]; }
    const sh = cv.height * z, sw = sh * w / h, x0 = Math.max(0, Math.min(cv.width - sw, cx * cv.width - sw / 2)), y0 = Math.max(0, Math.min(cv.height - sh, cy * cv.height - sh / 2)); g.drawImage(cv, x0, y0, sw, sh, 0, 0, w, h);
    if (way && way.length > 1) { g.strokeStyle = '#ffe14a'; g.lineWidth = 1.6; g.beginPath(); way.forEach((v, i) => { const q = v.clone().project(s.camera), x = ((q.x / 2 + 0.5) * cv.width - x0) * w / sw, y = ((0.5 - q.y / 2) * cv.height - y0) * h / sh; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } return c; };
};

// whole fights in numbers; lengths in metres of a man of 1.75
const MEASURE = ([secs, haste]) => {
  const s = __afk.scene, W = __F, V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), f = s.heroFig, U = 1.75 / 0.86, r = f.h.e.rig, R = r.arms[0].s < 0 ? r.arms[0] : r.arms[1], L = R === r.arms[0] ? r.arms[1] : r.arms[0], B = f.afkBody;
  const o = { blows: {}, fistR: 0, fistL: 0, turn: {}, elbowMin: 9, elbowMax: -9, feet: 0, tipMax: 0, reach: {}, face: 0, faceAt: '', swordBody: 9, shieldHead: 9, ms: 0, busyLeft: 0, at: {} };
  const J = { shR: R.sh, elR: R.el, handR: R.hand, shL: L.sh, elL: L.el, handL: L.hand, waist: r.torso, hips: r.hips, head: r.head }, was = {}, foot = r.legs.map(() => ({ p: V(), d: 0, was: V(), still: 0 })), tmp = V(), tip0 = V(), st = {};
  const fist = (i, node) => { const H = B.hands[i]; if (!H || !H.hold) return null; const a = H.hold.c.clone(); H.bone.localToWorld ? 0 : 0; return a; };
  if (haste > 1) { const T = __afk.state.act.tm; W.haste = haste; }
  const heads = [], sw = W.gear(/sword|hammer|axe|mace|dagger/), sd = W.gear(/shield/), N = Math.round(secs * 60);
  // the shield as an outline in its own frame: how far a point is before or behind its plane, and whether it lies in it
  sd && sd.geometry.computeBoundingBox(); const bb = sd && sd.geometry.boundingBox; let wasTake = null, msS = 0;
  const p0 = AFKFight.pose; let ms = 0; AFKFight.pose = function (a, b, c, d) { const t = performance.now(); p0(a, b, c, d); ms += performance.now() - t; };
  const at0 = { R: null, L: null };
  // (an archer: what an arrow is asked for and when it goes, how far its way is off the foe as it goes, the string in the fingers, the arrow in the bow)
  const bow = AFKFight.ROWS[__afk.state.cls].bow ? (o.bow = { shots: 0, dueMin: 9, dueMax: 0, line: 0, fingers: 0, grip: 0, drawn: 9, armMax: 0, rate: 0, leap: 0, gaps: [] }) : null; let wasT = -9, wasN = null, lastShot = null; const st0 = AFKFight.strike;
  if (bow) AFKFight.strike = function () { const d = st0.apply(this, arguments); if (d != null) { bow.dueMin = Math.min(bow.dueMin, +d.toFixed(2)); bow.dueMax = Math.max(bow.dueMax, +d.toFixed(2)); } return d; };
  for (let i = 0; i < N; i++) {
    if (haste > 1 && i % 3 === 0 && __afk.state.act.tm.hero > 0) __afk.state.act.tm.hero -= 0.05 * (haste - 1);
    W.step(); const I = AFKFight.info(f); if (!I || I.w < 1) continue; f.h.object3D.updateMatrixWorld(true);
    if (I.take !== wasTake) { if (I.take !== 'guard') o.blows[I.take] = (o.blows[I.take] || 0) + 1; wasTake = I.take; }
    if (I.err[0] * U > o.fistR) o.at.fistR = I.take + ' ' + I.t.toFixed(2); o.fistR = Math.max(o.fistR, I.err[0] * U); o.fistL = Math.max(o.fistL, I.err[1] * U);
    for (const k in J) { const q = J[k].getWorldQuaternion(Qn()), l = J[k].quaternion; if (was[k]) { const a = l.angleTo(was[k]); if (a > (o.turn[k] || 0)) { o.turn[k] = +a.toFixed(3); o.at[k] = I.take + ' ' + I.t.toFixed(2); } } was[k] = l.clone(); }
    for (const [k, A] of [['R', R], ['L', L]]) { const e = -A.el.rotation.x, a = A.sh.getWorldPosition(V()), b = A.el.getWorldPosition(V()), h = A.hand.getWorldPosition(V()), g = Math.PI - a.clone().sub(b).angleTo(h.clone().sub(b)); if (g < o.elbowMin) { o.elbowMin = +g.toFixed(3); o.at.elMin = k + ' ' + I.take + ' ' + I.t.toFixed(2); } if (g > o.elbowMax) { o.elbowMax = +g.toFixed(3); o.at.elMax = k + ' ' + I.take + ' ' + I.t.toFixed(2); }
      // (the palm's middle in the held thing's own frame: it must stay where it is)
      const n = k === 'R' ? sw : sd; const Hd = B.hands[k === 'R' ? 0 : 1]; if (n) { const w = n.worldToLocal(Hd && Hd.hold ? A.hand.localToWorld(Hd.hold.c.clone()) : h.clone()); if (!at0[k]) at0[k] = w; const e2 = w.distanceTo(at0[k]) * n.getWorldScale(V()).x * U; if (e2 > (o['slip' + k] || 0)) { o['slip' + k] = +e2.toFixed(4); o.at['slip' + k] = I.take + ' ' + I.t.toFixed(2); } } }
    // (a foot the clip has on the ground: the ball of it stays where it is)
    r.legs.forEach((g, k) => { const F = foot[k], c = I.feet[g.s < 0 ? 0 : 1], up = c[1] - 0.156 * Math.sin(Math.max(0, c[4])); tmp.set(0, 0, 0.064).applyQuaternion(g.ankle.getWorldQuaternion(Qn())).add(g.ankle.getWorldPosition(V())); if (up < 0.0008 && !s.heroFig.fight.from0 && s.heroFig.fight.fade >= 1) { if (!F.on) { F.on = true; F.p.copy(tmp); } const d = Math.hypot(tmp.x - F.p.x, tmp.z - F.p.z) * U; if (d > o.feet) { o.feet = +d.toFixed(4); o.at.feet = 'leg ' + k + ' ' + I.take + ' ' + I.t.toFixed(2); } } else F.on = false; });
    if (bow) {
      const S = f.fight, I2 = I.bow, bw = B.bow.bw, us = bw.arc.getWorldScale(V()).x; bow.rate = Math.max(bow.rate, +S.rate.toFixed(2));
      if (wasT < 0 && I.t >= 0 && I.take !== 'guard') { bow.shots++; if (lastShot != null) bow.gaps.push(+((i - lastShot) / 60).toFixed(2)); lastShot = i; } wasT = I.take === 'guard' ? -9 : I.t;
      if (I2.on) { const N = bw.top.localToWorld(V().set(0, 0.5, 0)), N2 = bw.top.localToWorld(V().set(0, -0.5, 0)), h = R.hand.localToWorld(V().set(0, -0.04, 0)), g = Math.min(N.distanceTo(h), N2.distanceTo(h)) * U; if (g > bow.fingers) { bow.fingers = +g.toFixed(4); o.at.fingers = I.take + ' ' + I.t.toFixed(2); } }
      if (I2.on && I2.arrow && I.t > -0.06 && I.t < 0 && I.take !== 'guard') { if (I2.line > bow.line) { bow.line = +I2.line.toFixed(4); o.at.line = I.take + ' ' + I.t.toFixed(2); } bow.drawn = Math.min(bow.drawn, +(bw.rest.clone().sub(bw.arc.worldToLocal(I2.nock.clone())).length() * us * U).toFixed(3)); const a = L.sh.getWorldPosition(V()), b = L.el.getWorldPosition(V()), c = L.hand.getWorldPosition(V()); bow.armMax = Math.max(bow.armMax, +(Math.PI - b.clone().sub(a).angleTo(c.clone().sub(b))).toFixed(2)); }
      const Hd = B.hands[1], c = L.hand.localToWorld(Hd.hold.c.clone()), e2 = c.distanceTo(bw.arc.getWorldPosition(V())) * U; if (e2 > bow.grip) { bow.grip = +e2.toFixed(4); o.at.grip = I.take + ' ' + I.t.toFixed(2); }
      if (I2.arrow) { if (wasN) { const a = wasN.angleTo(I2.way); if (a > bow.leap) { bow.leap = +a.toFixed(2); o.at.leap = I.take + ' ' + I.t.toFixed(2); } } wasN = I2.way.clone(); } else wasN = null;
    }
    const tip = W.tip(), v = tip.distanceTo(tip0) * 60 * U; tip0.copy(tip); if (i && v > o.tipMax && v < 500) o.tipMax = +v.toFixed(1); if (I.take !== 'guard' && Math.abs(I.t) < 0.009) { const F = s.foeFig && s.foeFig.h.object3D.position; o.reach[I.take] = { speed: +v.toFixed(1), tipToFoeAxis: F ? +(Math.hypot(tip.x - F.x, tip.z - F.z) * U).toFixed(2) : null, high: +(tip.y * U).toFixed(2), foeX: F && +F.x.toFixed(2) }; }
    if (I.shield != null && I.shield > o.face) { o.face = +I.shield.toFixed(2); o.faceAt = I.take + ' ' + I.t.toFixed(2); }
    // the sword against trunk, head, shield: points down the blade
    const hd = r.head.getWorldPosition(V()), nk = r.neck ? r.neck.getWorldPosition(V()) : hd, hp = r.hips.getWorldPosition(V()); hd.y += 0.055; const seg = new THREE.Line3(hp, nk);
    if (!bow) for (let y = 0.12; y < 0.9; y += 0.08) { const q = W.tip(y), d = Math.min((seg.closestPointToPoint(q, true, V()).distanceTo(q)) * U - 0.17, hd.distanceTo(q) * U - 0.14); if (d < o.swordBody) { o.swordBody = +d.toFixed(3); o.at.swordBody = I.take + ' ' + I.t.toFixed(2) + ' y' + y.toFixed(2); }
}
    if (sd) { const a = W.tip(0.04), b = W.tip(), L = a.distanceTo(b), d = b.clone().sub(a).normalize(), rc = new THREE.Raycaster(a, d, 0, L), hit = rc.intersectObject(sd, false).length + new THREE.Raycaster(b, d.clone().negate(), 0, L).intersectObject(sd, false).length; if (hit) (o.through = o.through || []).push(I.take + ' ' + I.t.toFixed(2)); }
    if (sd) { const w = sd.worldToLocal(hd.clone()); if (w.x > bb.min.x && w.x < bb.max.x && w.y < bb.max.y) { const d3 = bb.min.z - w.z - 0.13; if (d3 < o.shieldHead) { o.shieldHead = +d3.toFixed(3); o.at.shieldHead = I.take + ' ' + I.t.toFixed(2); } } }
  }
  AFKFight.strike = st0; AFKFight.pose = p0; o.ms = +(ms / N).toFixed(3); o.fistR = +o.fistR.toFixed(4); o.fistL = +o.fistL.toFixed(4); return o;
};
module.exports = { SETUP, MEASURE };
