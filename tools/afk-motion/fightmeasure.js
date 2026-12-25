/* Depthcrawl AFK - tools/afk-motion/fightmeasure.js: run in the page by fight.js and by the test fight-motion. SETUP() makes window.__F (the fight stepped
 * by hand, 60 steps a second, the rules hearing of every third), MEASURE([seconds, haste]) plays that long and gives the worst of everything and when. */
'use strict';
const SETUP = () => {
  __afk.timeScale = 0; const s = __afk.scene, W = window.__F = { n: 0 }, V = () => new THREE.Vector3(), cv = document.querySelector('canvas.scene3d');
  // one step of 1/60 s; the rules hear of it each third one; the foe never falls
  W.step = () => { const S = __afk.state; if (S.act && S.act.foe && !W.mortal) S.act.foe.hp = S.act.foe.maxHp = 1e6; S.hero.hp = Math.max(S.hero.hp, 60); if (W.dry) S.hero.mana = 0; else if (S.hero.mana < 40) S.hero.mana = 60; if (W.n++ % 3 === 0) __afk.advance(0.05); s.camHold = null; s.frame(1 / 60); };
  W.gear = k => { let g = null; s.heroFig.h.object3D.traverse(o => { if (!g && o.isMesh && /^afkGear:/.test(o.name) && k.test(o.name)) g = o; }); return g; };
  W.tip = (at, off) => { if (AFKFight.ROWS[__afk.state.cls] && AFKFight.ROWS[__afk.state.cls].bow) { const A = s.heroFig.h.e.rig.arms; return (A[0].s < 0 ? A[0] : A[1]).hand.localToWorld(V().set(0, -0.04, 0)); } const m = W.gear(off || W.off ? /dirk/ : /sword|hammer|axe|mace|dagger|staff|wand/);   // (W.off: the left hand's blade)
    m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox; return V().set((bb.min.x + bb.max.x) / 2, at == null ? bb.max.y : at, (bb.min.z + bb.max.z) / 2).applyMatrix4(m.updateWorldMatrix(true, false) || m.matrixWorld); };
  W.view = (yaw, D, ly, side) => { const f = s.heroFig, o = f.h.object3D, d = f.h.e.dcH; if (yaw == null) { s.camHold = null; s.frame(0); return; } const a = o.rotation.y + AFKFight.ROWS[__afk.state.cls].yaw, hp = f.h.e.rig.hips.getWorldPosition(V()); if (!W.follow) hp.copy(o.position); s.camHold = { cx: hp.x + Math.sin(a) * (side || 0), cz: hp.z + Math.cos(a) * (side || 0), ly: o.position.y + d * ly, D: D * d, yaw: a + yaw }; s.frame(0); };
  // a held piece against the body's own skin (forearms and hands left out), as the skin stands now: the longest way of it inside, metres of a man, over lines down its length
  W.inside = (m) => {
    const B = s.heroFig.afkBody, k = B.mesh, g0 = k.geometry, n = g0.attributes.position.count; if (W.inFor !== k) {
      W.inFor = k; const si = g0.attributes.skinIndex, sw = g0.attributes.skinWeight, arm = k.skeleton.bones.map(b => /afkBody:(el|hand)/.test(b.name)), off = new Uint8Array(n); for (let i = 0; i < n; i++) { let w = 0; for (let j = 0; j < 4; j++) if (arm[si.getComponent(i, j)]) w += sw.getComponent(i, j); if (w > 0.3) off[i] = 1; }
      const ix = [], I = g0.index; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (!off[a] && !off[b] && !off[c]) ix.push(a, b, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(ix); W.skin = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); }
    if (W.skinAt !== W.n) { W.skinAt = W.n; const p = W.skin.geometry.attributes.position, v = V(); k.skeleton.update(); for (let i = 0; i < n; i++) { k.getVertexPosition(i, v); k.localToWorld(v); p.setXYZ(i, v.x, v.y, v.z); } W.skin.geometry.computeBoundingSphere(); W.skin.geometry.computeBoundingBox(); }
    m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, H = b.max.y - b.min.y; m.updateWorldMatrix(true, false); let most = 0, at = 0;
    for (const [x, y0, y1] of [[cx, b.min.y + 0.01, b.max.y], [b.min.x + 0.02, b.max.y - H * 0.22, b.max.y - H * 0.04], [b.max.x - 0.02, b.max.y - H * 0.22, b.max.y - H * 0.04]]) { const a = m.localToWorld(V().set(x, y0, cz)), c = m.localToWorld(V().set(x, y1, cz)), L = a.distanceTo(c), h = new THREE.Raycaster(a, c.clone().sub(a).normalize(), 0, L).intersectObject(W.skin, false); if (h.length) { const d = (h.length > 1 ? h[h.length - 1].distance - h[0].distance : 0.01) * 1.75 / 0.86; if (d > most) { most = d; at = h[0].distance / L; } } }
    return [most, at];
  };
  // the picture just drawn, a cut of it round the hero, with the tip's way
  W.shot = (w, h, crop, way) => { const c = document.createElement('canvas'), k = cv.width / innerWidth; c.width = w; c.height = h; const g = c.getContext('2d'); s.frame(0); let cx = 0.5, cy = 0.5, z = 1; if (crop) { const q = V().copy(s.heroFig.h.object3D.position); q.y += crop[2] || 0.55; q.x += crop[1]; q.project(s.camera); cx = q.x / 2 + 0.5; cy = 0.5 - q.y / 2; z = crop[0]; }
    const sh = cv.height * z, sw = sh * w / h, x0 = Math.max(0, Math.min(cv.width - sw, cx * cv.width - sw / 2)), y0 = Math.max(0, Math.min(cv.height - sh, cy * cv.height - sh / 2)); g.drawImage(cv, x0, y0, sw, sh, 0, 0, w, h);
    if (way && way.length > 1) { g.strokeStyle = '#ffe14a'; g.lineWidth = 1.6; g.beginPath(); way.forEach((v, i) => { const q = v.clone().project(s.camera), x = ((q.x / 2 + 0.5) * cv.width - x0) * w / sw, y = ((0.5 - q.y / 2) * cv.height - y0) * h / sh; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } return c; };
};

// whole fights in numbers; lengths in metres of a man of 1.75
const MEASURE = ([secs, haste, trace]) => {
  const s = __afk.scene, W = __F, V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), f = s.heroFig, U = 1.75 / 0.86, r = f.h.e.rig, R = r.arms[0].s < 0 ? r.arms[0] : r.arms[1], L = R === r.arms[0] ? r.arms[1] : r.arms[0], B = f.afkBody;
  const o = { blows: {}, fistR: 0, fistL: 0, turn: {}, elbowMin: 9, elbowMax: -9, feet: 0, tipMax: 0, reach: {}, face: 0, faceAt: '', swordBody: 9, shieldHead: 9, ms: 0, busyLeft: 0, at: {} }; if (trace) o.trace = {};
  const J = { shR: R.sh, elR: R.el, handR: R.hand, shL: L.sh, elL: L.el, handL: L.hand, waist: r.torso, hips: r.hips, head: r.head }, was = {}, foot = r.legs.map(() => ({ p: V(), d: 0, was: V(), still: 0 })), tmp = V(), tip0 = V(), st = {};
  const fist = (i, node) => { const H = B.hands[i]; if (!H || !H.hold) return null; const a = H.hold.c.clone(); H.bone.localToWorld ? 0 : 0; return a; };
  if (haste > 1) { const T = __afk.state.act.tm; W.haste = haste; }
  const heads = [], sw = W.gear(/sword|hammer|axe|mace|dagger/), sd = W.gear(/shield/), st2 = W.gear(/staff|wand/), of = W.gear(/censer|grimoire/), N = Math.round(secs * 60);
  // the shield as an outline in its own frame: how far a point is before or behind its plane, and whether it lies in it
  sd && sd.geometry.computeBoundingBox(); const bb = sd && sd.geometry.boundingBox; let wasTake = null, msS = 0;
  const p0 = AFKFight.pose; let ms = 0; AFKFight.pose = function (a, b, c, d) { const t = performance.now(); p0(a, b, c, d); ms += performance.now() - t; };
  const at0 = { R: null, L: null }; let cl = null; if (of) of.geometry.computeBoundingBox();
  // (an archer: what an arrow is asked for and when it goes, how far its way is off the foe as it goes, the string in the fingers, the arrow in the bow)
  const bow = AFKFight.ROWS[__afk.state.cls].bow ? (o.bow = { shots: 0, dueMin: 9, dueMax: 0, line: 0, fingers: 0, grip: 0, drawn: 9, armMax: 0, rate: 0, leap: 0, gaps: [] }) : null; let wasT = -9, wasN = null, lastShot = null; const st0 = AFKFight.strike;
  if (bow) AFKFight.strike = function () { const S = f.fight, two = S && (S.next || S.take !== 'guard' && S.t < 0), d = st0.apply(this, arguments); if (two) bow.shared = (bow.shared || 0) + 1; else if (d != null) {   // (asked for while another is on the string: they share that arrow)
      bow.dueMin = Math.min(bow.dueMin, +d.toFixed(2)); bow.dueMax = Math.max(bow.dueMax, +d.toFixed(2)); } return d; };
  for (let i = 0; i < N; i++) {
    if (haste > 1 && i % 3 === 0 && __afk.state.act.tm.hero > 0) __afk.state.act.tm.hero -= 0.05 * (haste - 1);
    W.step(); const I = AFKFight.info(f); if (!I || I.w < 1) continue; f.h.object3D.updateMatrixWorld(true);
    if (I.take !== wasTake) { if (I.take !== 'guard') o.blows[I.take] = (o.blows[I.take] || 0) + 1; wasTake = I.take; }
    if (I.err[0] * U > o.fistR) o.at.fistR = I.take + ' ' + I.t.toFixed(2); o.fistR = Math.max(o.fistR, I.err[0] * U); if (I.err[1] * U > o.fistL) { o.fistL = I.err[1] * U; o.at.fistL = I.take + ' ' + I.t.toFixed(2) + ' ' + __afk.scene.heroFig.fight.re.map(x => x.kind + ' ' + x.t.toFixed(2)); }
    if (I.wrist) ['bend', 'roll'].forEach((k, j) => { const v = I.wrist ? Math.abs(I.wrist[j]) : 0; if (v > (o[k] || 0)) { o[k] = +v.toFixed(2); o.at[k] = I.take + ' ' + I.t.toFixed(2); } if (o.trace && k === 'roll' && W.n % 3 === 0 && I.take !== 'guard') (o.trace[I.take] = o.trace[I.take] || []).push(I.t.toFixed(2) + ':' + I.wrist.map(a => a.toFixed(1)).join('/') + (was.handR ? '~' + J.handR.quaternion.angleTo(was.handR).toFixed(2) : '')); const q = (o.wrists = o.wrists || {})[I.take] = o.wrists[I.take] || [0, 0]; q[j] = Math.max(q[j], +v.toFixed(2)); });
    for (const k in J) { const q = J[k].getWorldQuaternion(Qn()), l = J[k].quaternion; if (was[k]) { const a = l.angleTo(was[k]); if (a > (o.turn[k] || 0)) { o.turn[k] = +a.toFixed(3); o.at[k] = I.take + ' ' + I.t.toFixed(2); } } was[k] = l.clone(); }
    for (const [k, A] of [['R', R], ['L', L]]) { const e = -A.el.rotation.x, a = A.sh.getWorldPosition(V()), b = A.el.getWorldPosition(V()), h = A.hand.getWorldPosition(V()), g = Math.PI - a.clone().sub(b).angleTo(h.clone().sub(b)); if (g < o.elbowMin) { o.elbowMin = +g.toFixed(3); o.at.elMin = k + ' ' + I.take + ' ' + I.t.toFixed(2); } if (g > o.elbowMax) { o.elbowMax = +g.toFixed(3); o.at.elMax = k + ' ' + I.take + ' ' + I.t.toFixed(2); }
      // (the palm's middle in the held thing's own frame: it must stay where it is)
      const n = k === 'R' ? sw || st2 : sd; const Hd = B.hands[k === 'R' ? 0 : 1]; if (n) { const w = n.worldToLocal(Hd && Hd.hold ? A.hand.localToWorld(Hd.hold.c.clone()) : h.clone()); if (!at0[k]) at0[k] = w; const e2 = w.distanceTo(at0[k]) * n.getWorldScale(V()).x * U; if (e2 > (o['slip' + k] || 0)) { o['slip' + k] = +e2.toFixed(4); o.at['slip' + k] = I.take + ' ' + I.t.toFixed(2); } } }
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
    const tip = W.tip(), v = tip.distanceTo(tip0) * 60 * U; tip0.copy(tip); if (i && v > o.tipMax && v < 500) o.tipMax = +v.toFixed(1); if (I.take !== 'guard' && Math.abs(I.t) < 0.009) { const F = s.foeFig && s.foeFig.h.object3D.position, own = f.fight && f.fight.R.offs && f.fight.R.offs.includes(I.take), tip = own ? W.tip(null, true) : W.tip(); o.reach[I.take] = { speed: +v.toFixed(1), tipToFoeAxis: F ? +(Math.hypot(tip.x - F.x, tip.z - F.z) * U).toFixed(2) : null, high: +(tip.y * U).toFixed(2), foeX: F && +F.x.toFixed(2), wrist: I.wrist && I.wrist.map(a => +a.toFixed(2)) }; }
    if (I.shield != null && I.shield > o.face) { o.face = +I.shield.toFixed(2); o.faceAt = I.take + ' ' + I.t.toFixed(2); }
    // the sword against trunk, head, shield: points down the blade
    const hd = r.head.getWorldPosition(V()), nk = r.neck ? r.neck.getWorldPosition(V()) : hd, hp = r.hips.getWorldPosition(V()); hd.y += 0.055; const seg = new THREE.Line3(hp, nk);
    if (!bow) for (let y = 0.12; y < (sw ? Math.min(0.9, sw.geometry.boundingBox.max.y + 0.04) : 0.9); y += 0.08) { const q = W.tip(y), d = Math.min((seg.closestPointToPoint(q, true, V()).distanceTo(q)) * U - 0.17, hd.distanceTo(q) * U - 0.14); if (d < o.swordBody) { o.swordBody = +d.toFixed(3); o.at.swordBody = I.take + ' ' + I.t.toFixed(2) + ' y' + y.toFixed(2); }
}
    // a thing hung from the left hand (a lantern): the weapon and the legs' bones from its middle line, less its own half width
    const cs = B.censer; if (cs && cs.p) { const G = cs.g, ln = cs.len, at = (u) => cs.p.clone().add(V().set(0, -1, 0).applyQuaternion(G.getWorldQuaternion(Qn())).multiplyScalar(ln * u)), cl = [0.45, 0.6, 0.75, 0.9].map(at), rd = 0.055;
      const best = (P, n) => { for (const c of cl) for (const p of P) { const d = c.distanceTo(p) * U - rd; if (d < (o[n] == null ? 9 : o[n])) { o[n] = +d.toFixed(3); o.at[n] = I.take + ' ' + I.t.toFixed(2); } } };
      best([0.08, 0.2, 0.32, 0.44].map((y) => W.tip(y)).concat([W.tip()]), 'maceLamp'); r.legs.forEach((g) => { const a = g.hip.getWorldPosition(V()), b = g.knee.getWorldPosition(V()), c = g.ankle.getWorldPosition(V()); best([0.4, 0.7, 1].map((t) => a.clone().lerp(b, t)).concat([0.3, 0.6].map((t) => b.clone().lerp(c, t))), 'legLamp'); }); }
    // (a staff's or a wand's whole length but the fist's, against the trunk and the head of a body of this size, and against what hangs from or lies in the other hand)
    if (st2) { const m = st2.geometry.boundingBox, k = f.h.e.dcH / 0.86; for (let j = 0; j <= 24; j++) { const y = m.min.y + (m.max.y - m.min.y) * j / 24, q = W.tip(y); if (Math.abs(y - 0.1) > 0.13 * (m.max.y > 0.6 ? 1.6 : 1)) { const d = Math.min(seg.closestPointToPoint(q, true, V()).distanceTo(q) * U - 0.15 * k, hd.distanceTo(q) * U - 0.13 * k); const n2 = (o.near = o.near || {}); if (n2[I.take] == null || d < n2[I.take][0]) n2[I.take] = [+d.toFixed(3), +I.t.toFixed(2), +y.toFixed(2)]; if (o.staffBody == null || d < o.staffBody) { o.staffBody = +d.toFixed(3); o.at.staffBody = I.take + ' ' + I.t.toFixed(2) + ' y' + y.toFixed(2); } }
      if (q.y * U < (o.floor == null ? 9 : o.floor)) { o.floor = +(q.y * U).toFixed(3); o.at.floor = I.take + ' ' + I.t.toFixed(2); }
      if (of) { const l = of.worldToLocal(q.clone()), b = of.geometry.boundingBox, d = b.distanceToPoint(l) * of.getWorldScale(V()).x * U; if (o.offGap == null || d < o.offGap) { o.offGap = +d.toFixed(3); o.at.offGap = I.take + ' ' + I.t.toFixed(2); } } } }
    if (of) { const c = of.localToWorld(of.geometry.boundingBox.getCenter(V())), p = of.parent.getWorldPosition(V()), a = c.clone().sub(p).normalize(); if (/censer/.test(of.name)) { const an = Math.acos(Math.min(1, -a.y)); if (an > (o.hang || 0)) { o.hang = +an.toFixed(2); o.at.hang = I.take + ' ' + I.t.toFixed(2); } if (cl) { const j = a.angleTo(cl); if (j > (o.jump || 0)) { o.jump = +j.toFixed(3); o.at.jump = I.take + ' ' + I.t.toFixed(2); } } cl = a; } const d = seg.closestPointToPoint(c, true, V()).distanceTo(c) * U; if (o.offBody == null || d < o.offBody) { o.offBody = +d.toFixed(3); o.at.offBody = I.take + ' ' + I.t.toFixed(2); } }
    if (AFKFight.ROWS[__afk.state.cls].kit && i % 4 === 0) for (const k of [/dagger|axe/, /dirk/]) { const g = W.gear(k); if (!g) continue; const [d, y] = W.inside(g), key = (k.test('dirk') ? 'dirk ' : '') + I.take; o.inside = o.inside || {}; if (d > (o.inside[key] || [0])[0]) o.inside[key] = [+d.toFixed(3), +I.t.toFixed(2), +y.toFixed(2)]; }
    // (the two blades against one another: the nearest their middle lines come)
    if (i % 2 === 0 && W.gear(/dirk/)) { const a = W.tip(0), b = W.tip(), c = W.tip(0, true), d = W.tip(null, true); let m = 9; for (let u = 0; u <= 1.001; u += 0.1) { const q = a.clone().lerp(b, u); m = Math.min(m, new THREE.Line3(c, d).closestPointToPoint(q, true, V()).distanceTo(q) * U); } if (m < (o.blades == null ? 9 : o.blades)) { o.blades = +m.toFixed(3); o.at.blades = I.take + ' ' + I.t.toFixed(2) + (f.fight.off ? ' off ' + f.fight.off.take + ' ' + f.fight.off.t.toFixed(2) : ''); } }
    if (sd) { const a = W.tip(0.04), b = W.tip(), L = a.distanceTo(b), d = b.clone().sub(a).normalize(), rc = new THREE.Raycaster(a, d, 0, L), hit = rc.intersectObject(sd, false).length + new THREE.Raycaster(b, d.clone().negate(), 0, L).intersectObject(sd, false).length; if (hit) (o.through = o.through || []).push(I.take + ' ' + I.t.toFixed(2)); }
    if (sd) { const w = sd.worldToLocal(hd.clone()); if (w.x > bb.min.x && w.x < bb.max.x && w.y < bb.max.y) { const d3 = bb.min.z - w.z - 0.13; if (d3 < o.shieldHead) { o.shieldHead = +d3.toFixed(3); o.at.shieldHead = I.take + ' ' + I.t.toFixed(2); } } }
  }
  AFKFight.strike = st0; AFKFight.pose = p0; o.ms = +(ms / N).toFixed(3); o.fistR = +o.fistR.toFixed(4); o.fistL = +o.fistL.toFixed(4); return o;
};
// a caster without mana: the take he strikes with and the weapon's least way to him; then what DC3D plays with fight3d.js off
const DRY = () => {
  const W = __F, f = __afk.scene.heroFig, o = { blow: null, body: 9, old: null }, r = f.h.e.rig, U = 1.75 / 0.86, k = f.h.e.dcH / 0.86, st = W.gear(/staff|wand/); let n = 0; st.geometry.computeBoundingBox(); const m = st.geometry.boundingBox; W.dry = true;
  while (n++ < 700) { W.step(); const I = AFKFight.info(f), dry = /swat|jab/.test(I.take); if (dry) { o.blow = I.take; const hd = r.head.getWorldPosition(new THREE.Vector3()), seg = new THREE.Line3(r.hips.getWorldPosition(new THREE.Vector3()), r.neck ? r.neck.getWorldPosition(new THREE.Vector3()) : hd.clone()); hd.y += 0.055;
    for (let j = 0; j <= 24; j++) { const y = m.min.y + (m.max.y - m.min.y) * j / 24, q = W.tip(y); if (Math.abs(y - 0.1) > 0.13 * (m.max.y > 0.6 ? 1.6 : 1)) o.body = Math.min(o.body, seg.closestPointToPoint(q, true, new THREE.Vector3()).distanceTo(q) * U - 0.15 * k, hd.distanceTo(q) * U - 0.13 * k); } } else if (o.blow) break; }
  o.body = +o.body.toFixed(3); W.dry = false; AFKFight.off = true; for (n = 0; n < 60; n++) W.step(); for (n = 0; n < 600 && f.h.state !== 'cast'; n++) W.step(); o.old = f.h.state; AFKFight.off = false; return o;
};
// how near each blow's weapon (the shield in a bash) comes to the foe's skin round its impact, metres of a man; and the most the hero was lowered
const GAP = ([secs]) => {
  const s = __afk.scene, W = window.__F, U = 1.75 / 0.86, V = () => new THREE.Vector3(), offs = AFKFight.ROWS[__afk.state.cls].offs || [], o = { gap: {}, low: 0, down: 0 }, v = V();
  for (let n = 0; n < secs * 60; n++) {
    W.step(); const i = AFKFight.info(s.heroFig), k = i.take; o.low = Math.max(o.low, i.low); o.down = Math.max(o.down, i.down); if (!s.foeFig || k === 'guard' || Math.abs(i.t) > 0.05) continue;
    const pts = []; if (k === 'bash') { const g = W.gear(/shield/); g.geometry.computeBoundingBox(); const b = g.geometry.boundingBox; for (const y of [0, 0.5, 1]) pts.push(g.localToWorld(V().set((b.min.x + b.max.x) / 2, b.min.y + y * (b.max.y - b.min.y), b.max.z))); } else { const f = offs.includes(k), a = W.tip(null, f), b = W.tip(0, f); for (let u = 0; u <= 1; u += 0.1) pts.push(a.clone().lerp(b, u)); }
    let d = 9; const f = s.foeFig.h.object3D; f.updateMatrixWorld(true); f.traverseVisible((m) => { if (!m.isMesh || !m.geometry.attributes.position || m.layers.mask === (1 << 31)) return; const c = m.geometry.attributes.position.count, st = Math.max(1, Math.floor(c / 700)); for (let j = 0; j < c; j += st) { m.getVertexPosition(j, v); m.localToWorld(v); for (const p of pts) d = Math.min(d, p.distanceTo(v)); } });
    o.gap[k] = +Math.min(o.gap[k] == null ? 9 : o.gap[k], d * U).toFixed(3);
  }
  return o;
};
module.exports = { GAP, SETUP, MEASURE, DRY };
