/* ==========================================================================
 * DEPTHCRAWL AFK - foe_folk3d.js  (foes on two legs with two arms: how they come in, stand, strike and flinch; a kind for foe3d.js)
 * ==========================================================================
 * Every rig is measured once (legs, arms, soles, where the weapon lies in the hand) and driven by the same recorded clips, whose lengths are told in
 * leg and arm lengths: art/motion/walk.js and foe_run.js (gaits), fight_*.js (the heroes' own sword, mace, axe, dagger and staff blows), foe_spear.js, foe_claw.js.
 * The frame of it all is the FIGHT'S: +Z the way it goes or to the one it fights, +Y up, +X its left, turned to the scene each frame.
 *
 *   FEET    a foot on the ground is a place in the world: it cannot slide. While it walks a foot is lifted when its time is up and comes down where the body will be when it lands
 *           (the walk-in's way is this file's own, so that is known), at the last in the place it has in the guard. In the guard a foot that is off its place takes a small step.
 *   GUARD   the clip's own guard, bent by the STYLE; breath, weight from foot to foot, a foot set anew now and then, no two figures in time.
 *   BLOWS   the STYLE's takes in turn; the step as long as the way to the hero asks, the arm turned down or up to where the hero is.
 *   FLINCH  laid over whatever goes on, by the figure's weight.
 *
 * A new kit needs nothing: byWeapon() gives it a style by what it holds and by its size. To give it a character of its own add a line to KIT (or NAME, by the foe's name): any
 * fields of PLAIN, laid over byWeapon()'s. A new blow: a take in a clip (tools/afk-motion: blows.py with a weapon, folk.py with bare hands), its name in `blows`.
 * ========================================================================== */
(function () {
  'use strict';
  var T = null, K = null, G = 4.8;   // (gravity in the scene's units: 1 is 2.03 m)
  // lengths in leg (L) or arm (A) lengths, angles in radians
  var PLAIN = {
    clip: 'foe_claw', blows: ['rake', 'hook', 'rakel', 'cross'],
    mass: 0.35,        // 0 a sprite .. 1 a giant: how slow a blow gathers and is taken back, how little a hit moves it
    speed: 1.2,        // the quickest it comes in, against sqrt(g x leg): 1 is where a walk turns into a run
    pace: 1,           // the time of a step
    run: 1,            // how much of its quick way in is a run (the rest a walk)
    crouch: 0.03, lean: 0.05, // how low the hips are carried and how far the chest leans, beside the clip's
    low: 0, bow: 0,    // the same in the walk only
    wide: 1, lift: 1,  // how far apart the feet, how high they are lifted
    stand: 0, long: 1, // a broad body on short legs: the feet never nearer to the middle than this share of where its model has them; how much of the guard's step fore and aft, bent knees and turned-out feet it takes
    boots: 0,          // the model's legs hang on its hips in part, as if they were its coat: below this share of the hips' height that part goes to thigh, shin and foot (its coat must end higher)
    flap: 0,           // a loincloth hanging low between the legs, which stays with the hips: its half width against the ankles' distance from the middle
    swing: 1, sway: 1, // the arms' swing and the body's sway in the walk
    drag: 0,           // one leg lame: 0 .. 1
    rh: [0, 0, 0], lh: null,  // the right fist moved in the guard, the free left fist's place (from its shoulder, chest's frame)
    out: 0,            // both elbows and fists further out (a broad body)
    alive: 1, fidget: 3.6,    // breath and sway; seconds between two small steps
    step: 1,           // the blow's own step
    head: 0,           // the head sunk forward
    twitch: 0,         // jerks of the head
    loll: 0,           // the head hangs to one side, and rolls with the steps
    hold: null         // a one-handed weapon in the guard: the fist's place [x, y, z] and the weapon's way [x, y, z] (null: the clip's own)
  };
  var SHIELD = { clip: 'fight_warden', blows: ['cut', 'over', 'back'] };
  var KIT = {
    kobold: { mass: 0.1, speed: 1.4, pace: 0.85, low: 0.08, bow: 0.12, lift: 1.25, wide: 1.1, fidget: 1.7, alive: 1.5, twitch: 1 },
    goblin: { mass: 0.12, speed: 1.35, pace: 0.9, low: 0.1, bow: 0.16, crouch: 0.08, lean: 0.12, fidget: 1.9, alive: 1.4, twitch: 0.7 },
    gnoll: { mass: 0.4, low: 0.05, bow: 0.15, lean: 0.12, sway: 1.3 },
    hobgoblin: { mass: 0.35 }, soldier: { mass: 0.32 }, knight: { mass: 0.42, alive: 0.8 },
    duelist: { mass: 0.22, crouch: 0.05, fidget: 2.0, alive: 1.3, lh: [0.45, -0.42, -0.2] },
    bandit: { mass: 0.22, crouch: 0.07, low: 0.05, fidget: 2.4 }, pirate: { mass: 0.32, sway: 1.5, wide: 1.15 }, piratecaptain: { mass: 0.36, sway: 1.3, wide: 1.1, lh: [0.45, -0.5, -0.1] },
    duergar: { mass: 0.45, wide: 1.15, stand: 0.85, long: 0.3, crouch: 0, boots: 0.86 }, warlord: { mass: 0.6 }, deathknight: { mass: 0.55, alive: 0.7 },
    uwight: { mass: 0.4, sway: 1.4, drag: 0.25, lean: 0.05, head: 0.15, alive: 0.8, pace: 1.05, fidget: 5 },
    mummy: { mass: 0.5, long: 0.55, crouch: -0.32, low: -0.05, speed: 0.72, pace: 0.68, sway: 2, drag: 0.85, run: 0.15, lift: 0.4, wide: 0.75, lean: 0.03, swing: 0.25, rh: [0.02, 0.1, 0.12], lh: [0.06, -0.3, 0.62], blows: ['grab', 'rake', 'grab', 'rakel'], alive: 0.8, fidget: 6, head: 0.12, loll: 1 },
    uzombie: { mass: 0.45, sway: 2, drag: 0.8, run: 0.4, lift: 0.6, lean: 0.2, swing: 0.4, rh: [0, 0.18, 0.15], lh: [0.05, -0.2, 0.62], blows: ['grab', 'rake', 'rakel'], fidget: 5, head: 0.2 },
    thrall: { mass: 0.35, sway: 1.7, drag: 0.4, lean: 0.18, blows: ['rake', 'grab', 'rakel'], twitch: 0.8, head: 0.12 },
    cultist: { mass: 0.25, run: 0.45, swing: 0.5, sway: 0.6, lift: 0.7, alive: 0.9 }, cultpriest: { mass: 0.3, run: 0.3, swing: 0.4, sway: 0.5, lift: 0.6, alive: 0.9 },
    dryad: { mass: 0.2, run: 0.6, swing: 0.6, sway: 1.1, lift: 0.9 }, hag: { mass: 0.25, low: 0.05, bow: 0.12, lean: 0.2, sway: 1.4, twitch: 0.6, blows: ['rake', 'rakel', 'grab'] },
    jester: { mass: 0.12, lift: 1.5, sway: 1.6, fidget: 1.4, alive: 1.6, twitch: 0.8, blows: ['cross', 'rakel', 'hook', 'crossl'] },
    bugbear: { mass: 0.6, sway: 1.4, out: 0.1, lean: 0.08 }, ogre: { mass: 0.8, sway: 1.5, wide: 1.2, out: 0.2, run: 0.6, stand: 0.85, long: 0.45, crouch: 0, boots: 0.7, flap: 0.55 }, hillgiant: { mass: 0.95, sway: 1.4, wide: 1.2, out: 0.18, run: 0.45, stand: 0.7, long: 0.7, boots: 0.6 }, stonegiant: { mass: 1, wide: 1.15, run: 0.4, out: 0.08 }, firegiant: { mass: 0.95, run: 0.45, out: 0.08 }, frostgiant: { mass: 0.95, run: 0.45, out: 0.05, stand: 0.75, long: 0.65, boots: 0.55 },
    troll: { mass: 0.7, sway: 1.5, wide: 1.1, out: 0.15, bow: 0.12, run: 0.7, blows: ['rake', 'slam', 'rakel', 'hook'] }, yeti: { mass: 0.8, sway: 1.5, out: 0.15, run: 0.6, blows: ['slam', 'rake', 'rakel'] },
    treant: { mass: 1, sway: 0.9, run: 0.25, pace: 1.1, swing: 0.7, out: 0.1, alive: 0.6, fidget: 7, crouch: 0, blows: ['slam', 'hook', 'rakel'] }, mound: { mass: 0.8, sway: 1.8, run: 0.3, wide: 1.2, out: 0.15, lift: 0.6, blows: ['slam', 'rake', 'rakel'] },
    vinehorror: { mass: 0.5, sway: 1.5, run: 0.5, lean: 0.12, alive: 1.4 },
    stonegolem: { mass: 0.9, run: 0.3, swing: 0.8, out: 0.08, alive: 0.25, fidget: 9, sway: 0.8, blows: ['slam', 'cross', 'crossl'] }, sandgolem: { mass: 0.85, run: 0.35, out: 0.1, alive: 0.5, fidget: 7, blows: ['slam', 'hook', 'crossl'] },
    icegolem: { mass: 0.95, run: 0.3, out: 0.1, alive: 0.25, fidget: 9, blows: ['slam', 'cross', 'crossl'] }, irongolem: { mass: 0.95, run: 0.3, alive: 0.25, fidget: 9 }, ushabti: { mass: 0.6, run: 0.6, alive: 0.4, fidget: 8 }, anubis: { mass: 0.5, alive: 0.8 },
    umberhulk: { mass: 0.75, sway: 1.5, out: 0.15, run: 0.6, blows: ['rake', 'slam', 'rakel'] }, xorn: { mass: 0.6, sway: 1.5, wide: 1.2, blows: ['rake', 'rakel', 'slam'] }, dagannoth: { mass: 0.55, sway: 1.6, blows: ['rake', 'grab', 'rakel'] },
    demon: { mass: 0.5, low: 0.04, bow: 0.1, lean: 0.12, blows: ['rake', 'rakel', 'hook', 'slam'] }, greaterdemon: { mass: 0.65, sway: 1.3, out: 0.06, blows: ['rake', 'rakel', 'slam'], boots: 0.75, flap: 0.3 }, vrock: { mass: 0.4, bow: 0.12, lean: 0.12, twitch: 0.8, blows: ['rake', 'rakel', 'grab'] },
    succubus: { mass: 0.18, run: 0.6, sway: 1.5, lift: 0.9, alive: 1.2, blows: ['rake', 'rakel', 'crossl'] }, balor: { mass: 0.95, sway: 1.2, run: 0.5, out: 0.05 }, imp: { mass: 0.05, alive: 1.6, twitch: 0.8, blows: ['rake', 'rakel', 'grab'] }, sahuagin: { mass: 0.35, bow: 0.1, lean: 0.1, lift: 1.3 }
  };
  var NAME = { 'deep cultist': { clip: 'fight_purse', blows: ['stab', 'slash', 'rip'], step: 0.5 }, 'fanged initiate': { clip: 'fight_purse', blows: ['slash', 'stab', 'rip'], step: 0.5 } };
  function byWeapon(r, h) {
    var w = r.wk, o = {};
    if (r.shield) o = SHIELD;
    else if (w === 'xbow' || w === 'bow') o = { clip: 'fight_warden', blows: [], shoots: true };
    else if (r.grip2 && r.swing === 'thrust2') o = { clip: 'foe_spear', blows: ['lunge', 'hew', 'gut'] };
    else if (r.grip2) o = { clip: 'fight_reaver', blows: r.swing === 'cleave2' ? ['cleave', 'sweep', 'chop'] : ['chop', 'cleave', 'sweep'] };
    else if (w === 'staff') o = { clip: 'fight_pyro', blows: ['swat', 'thrust'] };
    else if (w === 'mace' || w === 'club' || w === 'hammer' || w === 'axe') o = { clip: 'fight_vow', blows: ['swing', 'smash', 'back'] };
    else if (w === 'dagger') o = { clip: 'fight_purse', blows: ['stab', 'slash', 'rip'], step: 0.5 };
    else if (w && r.weapon) o = { clip: 'fight_warden', blows: ['cut', 'back', 'over'] };
    o = Object.assign({}, o); var L = h.height || 0.8; o.mass = Math.max(0.08, Math.min(1, 0.3 + (L - 0.8) * 0.5)); o.run = Math.max(0.4, Math.min(1, 1.4 - L * 0.5)); return o;
  }
  function styleOf(fig) {
    var h = fig.h, r = h.e.rig, nm = String(h.name || '').toLowerCase(), k = h.kit, W = byWeapon(r, h), S = Object.assign({}, PLAIN, W, KIT[k] || {});
    if (W.clip) { S.clip = W.clip; S.blows = W.blows; }   // (a weapon's blows, whatever the kit does with bare hands)
    if (r.weapon && !r.grip2 && !r.shield && !S.hold && !S.shoots) S.hold = r.wk === 'staff' ? null : S.mass > 0.55 ? [-0.12, -0.5, 0.42, -0.1, 0.82, 0.5] : [-0.1, -0.42, 0.5, -0.05, 0.72, 0.7];
    return Object.assign(S, NAME[nm] || {});
  }

  function setup() {
    if (K) return; T = window.THREE; var V = function () { return new T.Vector3(); }, Q = function () { return new T.Quaternion(); };
    K = { a: V(), b: V(), c: V(), d: V(), e: V(), f: V(), g: V(), h: V(), x: V(), y: V(), z: V(), sh: V(), wr: V(), pole: V(), n: V(), fist: V(), dir: V(), edge: V(), tip: V(), wayR: V(), poleR: V(), shR: V(), want: Q(), qR: Q(), q1: Q(), q2: Q(), q3: Q(), q4: Q(), qp: Q(), qO: Q(), qF: Q(), hq: Q(), tq: Q(), nq: Q(), cq: Q(), cw: Q(), hand: Q(), el: Q(), sw: Q(), m: new T.Matrix4(), m2: new T.Matrix4(), e1: new T.Euler(0, 0, 0, 'YXZ'), X: new T.Vector3(1, 0, 0), Y: new T.Vector3(0, 1, 0), Z: new T.Vector3(0, 0, 1) };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  // ---------------------------------------------------------------- a rig's measures
  function is(r, fig) { var e = fig.h.e; return !e.anim && !e.beast && !e.sk && !!(r.hips && r.torso && r.head && r.legs && r.legs.length === 2 && r.legs[0].knee && r.legs[0].ankle && r.legs[1].ankle && r.arms && r.arms.length === 2 && r.arms[0].hand && r.arms[1].hand); }
  function joints(r, fig) { var l = [r.hips, r.torso, r.head]; if (r.neck) l.push(r.neck); r.arms.forEach(function (A) { l.push(A.sh, A.el, A.hand); }); r.legs.forEach(function (g) { l.push(g.hip, g.knee, g.ankle); }); if (fig.h.e.holder) l.push(fig.h.e.holder); return l; }
  // the hips' share of the skin of a leg given to the leg's own bones, once a model (all of its kind share it)
  function boots(O, r, top, flap) {
    O.traverse(function (m) {
      var g = m.geometry; if (!m.isSkinnedMesh || g.userData.afkBoots) return; var own = function (j) { for (var i = 0; i < m.skeleton.bones.length; i++) { var q = m.skeleton.bones[i]; if (q === j || q.parent === j) return i; } return -1; }, at = function (i) { return K.m.copy(m.skeleton.boneInverses[i]).invert().elements; };
      var H = own(r.hips), L = r.legs.map(function (l) { return [own(l.hip), own(l.knee), own(l.ankle)]; }); if (H < 0 || L.some(function (l) { return l[0] < 0 || l[1] < 0 || l[2] < 0; })) return; g.userData.afkBoots = true;
      var hy = at(H)[13], P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, J = L.map(function (l) { return [at(l[0])[12], at(l[1])[13], at(l[2])[13], at(l[2])[12]]; }), hi = hy * top, lo = hi - 0.12 * hy;
      for (var i = 0; i < P.count; i++) {
        var y = P.getY(i); if (y > hi) continue; var x = P.getX(i), w = {}, h = 0, k, n, q; for (k = 0; k < 4; k++) { n = I.getComponent(i, k); q = W.getComponent(i, k); if (n === H) h += q; else if (q > 0) w[n] = (w[n] || 0) + q; } if (h < 0.004) continue;
        var s = (x > 0) === (J[0][0] > 0) ? 0 : 1, j = J[s], give = h * (1 - sm((y - lo) / (hi - lo))) * (flap ? sm((Math.abs(x) / Math.abs(j[3]) / flap - 0.6) / 0.6) : 1), foot = 1 - sm((y - j[2] + 0.02 * hy) / (0.12 * hy)), thigh = sm((y - j[1]) / (0.24 * hy) + 0.5), l = L[s]; w[H] = h - give; w[l[0]] = (w[l[0]] || 0) + give * thigh; w[l[1]] = (w[l[1]] || 0) + give * (1 - thigh) * (1 - foot); w[l[2]] = (w[l[2]] || 0) + give * (1 - thigh) * foot;
        var a = Object.keys(w).sort(function (u, v) { return w[v] - w[u]; }).slice(0, 4), t = a.reduce(function (u, v) { return u + w[v]; }, 0); for (k = 0; k < 4; k++) { I.setComponent(i, k, a[k] == null ? 0 : +a[k]); W.setComponent(i, k, a[k] == null ? 0 : w[a[k]] / t); }
      }
      I.needsUpdate = W.needsUpdate = true;
    });
  }
  function begin(S) {
    setup(); var r = S.rig, h = S.h, O = h.object3D, M = S.my = { sty: styleOf(S.fig), r: r, foot: [], arm: [], life: Math.random() * 60, take: null, t: 0, n: Math.floor(Math.random() * 3), re: [], side: 1, act: 0, m: 0, ph: 0, v: 0, on: 0, go: null, fly: h.lift > 0.05, look: 0, lookTo: 0, next: 1 + Math.random() * 3, tw: 0, back: 0, smp: {}, out: null, yaw: 0, err: 0, ms: 0 };
    var list = joints(r, S.fig), kept = list.map(function (o) { return [o, o.quaternion.clone(), o.position.clone()]; });
    list.forEach(function (o) { o.quaternion.set(0, 0, 0, 1); }); r.hips.position.set(0, r.hipY || 0.47, 0); if (h.e.holder) h.e.holder.position.set(0, h.e.holder.position.y, 0);
    O.updateMatrixWorld(true); var a = new T.Vector3(), b = new T.Vector3(), ground = O.getWorldPosition(new T.Vector3()).y;
    M.ws = r.hips.getWorldScale(new T.Vector3()).x; M.hipY = r.hips.getWorldPosition(a).y - ground; M.hipP = r.hips.parent;
    [0, 1].forEach(function (side) {   // (0 the right, 1 the left)
      var g = r.legs[0].s > 0 === (side === 1) ? r.legs[0] : r.legs[1], E = g.hip.worldToLocal(g.knee.getWorldPosition(new T.Vector3())), F = g.knee.worldToLocal(g.ankle.getWorldPosition(new T.Vector3())); g.ankle.getWorldPosition(a);
      M.foot.push({ ax: Math.abs(O.worldToLocal(b.copy(a)).x) * O.scale.x, g: g, E: E, F: F, len: (E.length() + F.length()) * M.ws, h: Math.max(0.004, a.y - ground), hx: g.hip.getWorldPosition(b).distanceTo(r.hips.getWorldPosition(new T.Vector3())), x: 0, z: 0, yaw: 0, air: false, t: 0, T: 1, fx: 0, fz: 0, fy: 0, tx: 0, tz: 0, ty: 0, since: 0, hold: 0.3, jx: 0, jz: 0, pit: 0, set: false, high: 1, last: false });
      var A = r.arms[0].s > 0 === (side === 1) ? r.arms[0] : r.arms[1], G0 = r.fists && r.fists.at && typeof r.fists.at.x === 'number' ? new T.Vector3(r.fists.at.x, r.fists.at.y, r.fists.at.z) : new T.Vector3(0, -0.04, 0);
      if (side && r.g2c) G0 = new T.Vector3(r.g2c.x, r.g2c.y, r.g2c.z);
      E = A.sh.worldToLocal(A.el.getWorldPosition(new T.Vector3())); F = A.el.worldToLocal(A.hand.getWorldPosition(new T.Vector3())); var FF = A.el.worldToLocal(A.hand.localToWorld(G0.clone())); M.arm.push({ A: A, E: E, F: F, FF: FF, grip: G0, len: (E.length() + FF.length()) * M.ws, p0: A.sh.position.clone(), fast: 0 });
    });
    M.L = (M.foot[0].len + M.foot[1].len) / 2; M.A = (M.arm[0].len + M.arm[1].len) / 2; M.half = Math.abs(M.foot[0].g.hip.getWorldPosition(a).sub(M.foot[1].g.hip.getWorldPosition(b)).length()) / 2;
    // the sole: how far the skin goes before and behind the ankle, by what lies lowest
    var in1 = new T.Matrix4().copy(O.matrixWorld).invert(), pts = []; O.traverse(function (m) { if (!m.isMesh || !m.visible || !m.geometry || !m.geometry.attributes.position) return; for (var q = m; q; q = q.parent) if (!q.visible) return; var p = m.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 1500)); for (var i = 0; i < p.count; i += st) { m.getVertexPosition(i, a); a.applyMatrix4(m.matrixWorld).applyMatrix4(in1); if (a.y < 0.13 * M.L / 1) pts.push([a.x, a.y, a.z]); } });
    M.foot.forEach(function (F, i) { F.g.ankle.getWorldPosition(b).applyMatrix4(in1); var t = 0, k = 0, n = 0, lo = 9; pts.forEach(function (p) { if (Math.abs(p[0] - b.x) > 0.4 * M.L || (p[0] - (i ? -1 : 1) * 0) * (i ? 1 : -1) < 0) return; n++; lo = Math.min(lo, p[1]); t = Math.max(t, p[2] - b.z); k = Math.max(k, b.z - p[2]); }); F.toe = n > 8 ? clamp(t, 0.12 * M.L, 0.9 * M.L) * 0.86 : 0.35 * M.L; F.heel = n > 8 ? clamp(k, 0.04 * M.L, 0.5 * M.L) * 0.85 : 0.13 * M.L; if (n > 8 && b.y - lo > 0.01 * M.L) F.h = b.y - lo; });
    M.arm[1].A.sh.getWorldPosition(a); M.arm[0].A.sh.getWorldPosition(b); M.shX = a.distanceTo(b) / 2; M.shUp = a.y - r.hips.getWorldPosition(b).y;
    if (M.sty.boots) boots(O, r, M.sty.boots, M.sty.flap);
    weapon(M, r); kept.forEach(function (k) { k[0].quaternion.copy(k[1]); k[0].position.copy(k[2]); }); O.updateMatrixWorld(true);
    M.walkC = window.AFKMotion.clip('walk'); window.AFKMotion.clip('foe_run'); if (M.sty.clip) window.AFKMotion.clip(M.sty.clip);
  }
  // how the weapon lies in the right hand: its way from butt to head in the hand's frame, how far both ends are from the grip
  function weapon(M, r) {
    M.w = null; if (!r.weapon) return; var A = M.arm[0], hand = A.A.hand, q = r.weapon; while (q && q !== hand) q = q.parent; if (!q) return;
    var inv = new T.Matrix4().copy(hand.matrixWorld).invert(), P = [], v = new T.Vector3(), g = A.grip, d;
    if (r.g2tip && r.g2butt && r.grip2) { d = r.g2tip.clone().sub(r.g2butt).normalize(); M.w = { d: d, up: v.copy(r.g2tip).sub(g).dot(d) * M.ws, down: -v.copy(r.g2butt).sub(g).dot(d) * M.ws }; }
    else {
      r.weapon.traverse(function (m) { if (!m.isMesh || !m.visible || !m.geometry || !m.geometry.attributes.position) return; var p = m.geometry.attributes.position, st = Math.max(1, Math.floor(p.count / 400)); for (var i = 0; i < p.count; i += st) P.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv).clone()); }); if (P.length < 6) return;
      var far = P[0]; P.forEach(function (p) { if (p.distanceToSquared(g) > far.distanceToSquared(g)) far = p; }); d = r.fists && r.fists.way ? r.fists.way.clone() : far.clone().sub(g).normalize();   // (`way`: told by foeskin3d.js, where the staff's foot is the farther end)
      // (the middle of all that lies out there: an axe's head stands to one side of its haft)
      ['x', 'y', 'z'].forEach(function (k) { if (Math.abs(d[k]) > 0.94 && !(r.fists && r.fists.way)) { var s = d[k] < 0 ? -1 : 1; d.set(0, 0, 0); d[k] = s; } }); var hi = 0, lo = 0; P.forEach(function (p) { var s = v.copy(p).sub(g).dot(d); hi = Math.max(hi, s); lo = Math.min(lo, s); }); M.w = { d: d, up: hi * M.ws, down: -lo * M.ws };
    }
    // (its turn in the hand: +Y the blade, -X the leading edge, where the hand itself points)
    var y = M.w.d, x = new T.Vector3(0, 1, 0); x.addScaledVector(y, -x.dot(y)); if (x.lengthSq() < 0.05) x.set(0, 0, 1).addScaledVector(y, -y.z); x.normalize(); M.w.rel = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y))).invert(); M.w.x = x;
    M.w.two = !!(r.grip2 && r.g2); if (M.w.two) { M.w.g2 = new T.Vector3().copy(r.g2); M.w.line = r.g2h ? new T.Vector3(r.g2h.x, r.g2h.y, r.g2h.z).normalize() : null; }
  }

  // ---------------------------------------------------------------- the way in
  function gait(M, v) {   // the time of a step and how much of a run it is, at v units a second
    var Y = M.sty, f = v / Math.sqrt(G * M.L), run = sm((f - 0.62) / 0.36) * Y.run; M.run = run; M.off = lerp(M.offW || 0.6, 0.3, run); M.T = Math.min(lerp(0.5, 0.42, run) * Y.pace * Math.sqrt(M.L / 0.41) * (0.9 + 0.25 * Y.mass), 1.12 * M.L / Math.max(0.05, v)); return M.T;
  }
  function way(S, u, dur) {
    var M = S.my; if (!M) return null;
    if (!M.go || u < M.go.u) {
      // (from just outside the picture, but no faster than such legs carry such a body; a giant is seen coming)
      var H = S.h.height || 0.8, rad = Math.min(1, S.h.radius || 0.25), D = 1.72 + rad * 1.1 + 0.12 + Math.max(0, H - 0.95) * 1.35 + Math.max(0, H - 1.6) * 1.6, e = Math.min(0.5, 0.22 * dur), most = M.sty.speed * Math.sqrt(G * M.L) * (dur - e / 2) * (M.fly ? 1.5 : 1), f = Math.max(1.6, Math.min(D, most));
      M.go = { D: f, v: f / (dur - e / 2), e: e, dur: dur, u: u, t: u * dur, a: 0 }; M.foot.forEach(function (F) { F.set = false; F.last = false; F.fresh = false; }); M.ph = Math.random();
    }
    var g = M.go; g.u = u; g.t = u * dur; g.a = left(g, g.t); return g.a;
  }
  function left(g, t) { var b = g.dur - t; return b <= 0 ? 0 : b >= g.e ? g.v * (b - g.e / 2) : g.v * b * b / (2 * g.e); }

  // ---------------------------------------------------------------- the feet. M.fr: [x, z of the root, sin, cos of the fight's yaw, that yaw] in the world
  function put(M, F, x, z, yaw) { F.x = x; F.z = z; F.yaw = yaw; F.air = false; F.since = 0; F.set = true; F.pit = 0; }
  function place(M, i, C, o) {   // where a foot stands in the guard, in the world, the body at its place (o: how much further back that body is now)
    var F = M.foot[i], g = C.by.guard.ch, c = g ? g[i ? 'fl' : 'fr'] : null, fr = M.fr, L = M.L, w = M.sty.wide, x = (c ? c[0] * w : (i ? 0.16 : -0.16)) * L + F.jx, z = (c ? c[2] : i ? 0.2 : -0.2) * L * M.sty.long + F.jz, q = M.square || 0, x1 = x * Math.cos(q) + z * Math.sin(q); z = z * Math.cos(q) - x * Math.sin(q) + (o || 0); x = x1; if (M.sty.stand) x = i ? Math.max(x, M.sty.stand * F.ax) : Math.min(x, -M.sty.stand * F.ax); K.a.set(fr[0] + x * fr[3] + z * fr[2], 0, fr[1] + z * fr[3] - x * fr[2]); return ((c ? c[3] : 0) + q * 0.7) * (M.sty.long < 1 ? 0.5 : 1) + fr[4];
  }
  function lift(F, x, z, yaw, T0, high) { F.fx = F.x; F.fz = F.z; F.fy = F.yaw; F.tx = x; F.tz = z; F.ty = F.yaw + wrap(yaw - F.yaw); F.t = 0; F.T = T0; F.air = true; F.high = high; }
  function feet(S, M, C, dt) {
    var i, F, L = M.L, Y = M.sty, fr = M.fr, going = S.walking, g = M.go, out = Math.max(Y.wide * 0.55 * M.half, Y.stand * 0.75 * (M.foot[0].ax + M.foot[1].ax) / 2);
    if (going) {
      var steady = !g || S.leaving, v = steady ? S.speed : g.v; gait(M, Math.max(0.3 * L, v)); var T2 = 2 * M.T; M.ph += dt / T2;
      for (i = 0; i < 2; i++) {
        F = M.foot[i]; var s = i ? 1 : -1, own = M.ph + (i ? 0 : 0.5); own -= Math.floor(own); var hz = (M.off / 2) * T2 * v;
        if (!F.set) {   // (in the middle of a stride when it is first seen)
          var bk = own < M.off ? (0.5 - own / M.off) * 2 * hz : -hz; put(M, F, fr[0] + s * out * fr[3] + bk * fr[2], fr[1] + bk * fr[3] - s * out * fr[2], fr[4] + s * 0.08); F.since = Math.min(own, M.off) * T2;
          if (own >= M.off) { lift(F, F.x, F.z, F.yaw, (1 - M.off) * T2, 1); F.t = (own - M.off) * T2; aim(M, F, i, C, g, steady, v, hz, out); }
        } else if (!F.air && !F.last && own >= M.off && own < M.off + 0.4) {
          lift(F, F.x, F.z, F.yaw, (1 - own) * T2, (Y.drag && !i ? 1 - 0.75 * Y.drag : 1) * Y.lift * (1.05 - 0.5 * Y.mass)); aim(M, F, i, C, g, steady, v, hz, out);
        } else if (F.air && steady) aim(M, F, i, C, g, steady, v, hz, out);
      }
    } else if (!M.busy) {
      // the guard: a foot off its place goes there, one at a time
      var worst = -1, bad = 0.05 * L; M.next -= dt;
      for (i = 0; i < 2; i++) { F = M.foot[i]; F.last = false; var yw = place(M, i, C, 0); if (!F.set) put(M, F, K.a.x, K.a.z, yw); if (F.air) { worst = -2; F.tx = K.a.x; F.tz = K.a.z; } else if (worst !== -2) { var d = Math.hypot(F.x - K.a.x, F.z - K.a.z) + Math.abs(wrap(F.yaw - yw)) * 0.12 * L; if (d > bad) { bad = d; worst = i; } } }
      if (worst >= 0) { F = M.foot[worst]; yw = place(M, worst, C, 0); lift(F, K.a.x, K.a.z, yw, (0.2 + 0.14 * Y.mass + 0.12 * Math.min(1, bad / L)) * Math.sqrt(L / 0.35), 0.35 + Math.min(0.5, bad / L)); }
      else if (worst === -1 && M.next <= 0) { M.next = Y.fidget * (0.6 + 0.8 * Math.random()); F = M.foot[M.n++ & 1]; var ja = Math.random() * 6.283, jr = L * (0.07 + 0.05 * Math.random()); F.jx = Math.cos(ja) * jr * 0.6; F.jz = Math.sin(ja) * jr; }
    }
    for (i = 0; i < 2; i++) { F = M.foot[i]; if (F.air) { F.t += dt; if (F.t >= F.T) { put(M, F, F.tx, F.tz, F.ty); if (S.foot && going) S.foot(); } } else F.since += dt; }
  }
  // where a foot in the air comes down: before the body by half the way it goes over that foot; at the end of the way in its place in the guard
  function aim(M, F, i, C, g, steady, v, hz, out) {
    var fr = M.fr, s = i ? 1 : -1, z, rest = F.T - F.t;
    if (steady) z = v * rest + hz; else { var l1 = left(g, g.t + rest), v1 = (l1 - left(g, g.t + rest + 0.02)) / 0.02; z = g.a - l1 + hz * v1 / g.v; }
    if (!steady) { var yw = place(M, i, C, g.a), fz = (K.a.x - fr[0]) * fr[2] + (K.a.z - fr[1]) * fr[3]; if (z >= fz - 0.12 * M.L) { F.tx = K.a.x; F.tz = K.a.z; F.ty = F.yaw + wrap(yw - F.yaw); F.last = true; return; } }
    F.tx = fr[0] + s * out * fr[3] + z * fr[2]; F.tz = fr[1] + z * fr[3] - s * out * fr[2]; F.ty = F.yaw + wrap(fr[4] + s * 0.08 - F.yaw);
  }

  // ---------------------------------------------------------------- a moment's channels
  var W0 = {}, W1 = {}, P0 = {}, P1 = {}, GC = {};
  function ready(M) {
    var AM = window.AFKMotion, C = AM.clip(M.sty.clip), w = AM.clip('walk'), j = AM.clip('foe_run'); if (!C || !w || !j) return null;
    if (!C.by) { C.by = {}; C.takes.forEach(function (t) { C.by[t.name] = t; }); }
    M.W = w.takes[1]; M.J = j.takes[0]; M.offW = M.W.off; return C;
  }
  function euler(o, p, y, r) { return o.setFromEuler(K.e1.set(p, y, r)); }
  function react(S, kind, at, k) { var M = S.my; if (!M) return; if (M.re.length > 3) M.re.shift(); M.side = -M.side; M.re.push({ kind: kind, t: -Math.max(0, at || 0), k: k == null ? 0.4 : k, side: M.side }); }
  function strike(S, dist) {
    var M = S.my, Y = M && M.sty; if (!M || !M.on || !Y.blows.length || Y.shoots) return null; var C = ready(M); if (!C) return null;
    var k = C.by[Y.blows[M.n0 = ((M.n0 == null ? Math.floor(Math.random() * 3) : M.n0) + 1) % Y.blows.length]]; if (!k) return null;
    // (light ones quick, heavy ones gather longer and take the weapon back slowly)
    var hit = lerp(0.36, 0.56, sm(Y.mass)); M.take = k; M.t = k.first; M.r0 = -k.first / hit; M.r1 = lerp(1.15, 0.78, sm(Y.mass)); M.fade = 0; M.busy = true; M.hitT = hit;
    var free = k.free / M.r1; M.r1 = Math.max(M.r1, k.last / 1.35);
    // the height: the hero is as tall as a man, a giant strikes down at him
    var go = (k.go || 0.3) * M.L, a = window.AFKMotion.sample(k, 0, P1), c = K.cq.fromArray(a.hq).multiply(K.q1.fromArray(a.tq)), f = K.a.fromArray(!a.bq && k.left ? a.lh : a.rh).applyQuaternion(c).multiplyScalar(M.A), y0 = M.shY || M.hipY * 1.75, sy = y0 + (a.hp[1] || 0) * M.L; if (a.bq && M.w) f.add(K.b.set(0, 1, 0).applyQuaternion(K.q1.fromArray(a.bq)).multiplyScalar(M.w.up * 0.75));
    // the step: as much as weapon and arm do not reach. (forward of the hips' middle: the shoulder, the arm, the weapon's head)
    var side = !a.bq && k.left ? 1 : -1, far = f.z + K.c.set(side * M.shX, M.shUp, 0).applyQuaternion(c).z + C.by.guard.ch.hp[2] * M.L, dz = (a.hp[2] - k.ch.hp[2]) * M.L; M.stepK = clamp(((dist || 1) - (a.bq && M.w ? 0.1 : 0.17) - far) / Math.max(0.05 * M.L, dz), 0.35, 9) * (M.sty.step < 1 ? 1 : M.sty.step);
    // (a lunge no longer than legs stand well in; what is missing beyond that it goes in for, both feet, and out again: M.adv)
    var most = M.fly ? 1 : 1.4; M.adv = 0; if (M.stepK > most) { M.adv = Math.min((M.fly ? 4.5 : 1.25) * M.L, (M.stepK - most) * Math.max(0.05 * M.L, dz)); M.stepK = most; }
    if (M.fly) M.adv = clamp((dist || 1) - 0.17 - far - 0.6 * dz, 0, 0.9);
    var hz = Math.max(0.15, (dist || 1) - 0.1 - go * M.stepK - M.adv), ty = clamp(sy + f.y, 0.28, 0.66), now = Math.atan2(f.y, Math.max(0.05, f.z)), then = Math.atan2(ty - sy, Math.max(hz, f.z * 0.8)); M.dip = clamp(now - then, -0.35, 1.0); M.n++;
    return hit;
  }
  function busy(S) { var M = S.my; if (!M || !M.take) return 0; var k = M.take; return M.t < 0 ? -M.t / M.r0 + k.free / M.r1 : Math.max(0, (k.free - M.t) / M.r1); }

  // ---------------------------------------------------------------- two bones to a point (world). way: from the joint to the point, pole: the side of the knee or elbow, sg: +1 a knee, -1 an elbow
  function solve(j, mid, E, F, ws, dir, pole, sg, qP, qOut) {
    var d = dir.length() / ws, e2 = E.lengthSq(), f2 = F.lengthSq(), a = 2 * (E.y * F.y + E.z * F.z), b = 2 * (E.z * F.y - E.y * F.z), c = e2 + f2 + 2 * E.x * F.x, R = Math.hypot(a, b) || 1e-9, del = Math.atan2(b, a), most = Math.sqrt(Math.max(0, c + R)) * 0.997, D = Math.min(d, most), co = clamp((D * D - c) / R, -0.97, 1), ph = del + sg * Math.acos(co);
    var cs = Math.cos(ph), sn = Math.sin(ph), v = K.x.set(E.x + F.x, E.y + F.y * cs - F.z * sn, E.z + F.y * sn + F.z * cs).normalize(), u = K.y.copy(E).addScaledVector(v, -E.dot(v)); if (u.lengthSq() < 1e-10) u.set(0, 0, -sg).addScaledVector(v, sg * v.z); u.normalize(); K.m.makeBasis(v, u, K.z.crossVectors(v, u));
    v = K.x.copy(dir).normalize(); u = K.y.copy(pole).addScaledVector(v, -pole.dot(v)); if (u.lengthSq() < 1e-8) u.set(v.y, -v.x, 0.01); u.normalize(); K.m2.makeBasis(v, u, K.z.crossVectors(v, u)); K.m2.multiply(K.m.transpose()); qOut.setFromRotationMatrix(K.m2);
    j.quaternion.copy(K.q4.copy(qP).invert()).multiply(qOut); mid.quaternion.setFromAxisAngle(K.X, ph); qOut.multiply(mid.quaternion); return d - D;
  }
  // the hand turned as asked, no further from the forearm than a wrist goes; half of its roll is the forearm's
  function wrist(mid, hand, el, want, bend, A) {
    var q = K.q1.copy(el).invert().multiply(want), tw = 2 * Math.atan2(q.y, q.w); tw = wrap(tw); K.q2.set(0, Math.sin(tw / 2), 0, Math.cos(tw / 2)); q.multiply(K.q3.copy(K.q2).invert());
    if (A.tw != null) { while (tw - A.tw > Math.PI) tw -= 2 * Math.PI; while (tw - A.tw < -Math.PI) tw += 2 * Math.PI; if (Math.abs(tw) > 4.4) tw = wrap(tw); } A.tn = tw;   // (it goes on the way it went: no leap from one side to the other)
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); var an = 2 * Math.acos(Math.min(1, q.w)); if (an > bend) q.slerp(K.q3.identity(), 1 - bend / an);
    // (q: the swing, then the roll about the forearm: half of it before the elbow's own offset, the rest at the wrist)
    q.multiply(K.q3.setFromAxisAngle(K.Y, tw)); want.copy(el).multiply(q); var ro = clamp(tw * 0.45, -1.3, 1.3); if (A.ro != null) { var st = 0.02 + 14 * A.dt; ro = clamp(ro, A.ro - st, A.ro + st); } A.rn = ro; mid.quaternion.multiply(K.q3.setFromAxisAngle(K.Y, ro)); hand.quaternion.copy(K.q3.setFromAxisAngle(K.Y, -ro)).multiply(q); return an;
  }

  // ---------------------------------------------------------------- the pose
  function pose(S, dt) {
    var M = S.my; if (!M) return; var C = ready(M), i; if (!C) { M.on = 0; return; }
    var t0 = performance.now(), Y = M.sty, r = S.rig, h = S.h, O = h.object3D, AM = window.AFKMotion, L = M.L; dt = M.dt = Math.min(0.1, Math.max(0, dt || 0));
    M.on = Math.min(1, (M.on || (S.walking ? 0.99 : 0.001)) + dt / 0.25); M.life += dt; S.leaving = S.walking && S.fig.leaving; if (!S.walking) M.go = null; M.square = S.fig.v ? 0.35 : 0;
    var want = S.fig.v && !S.leaving ? -Math.PI / 2 : S.leaving || !S.walking ? Math.PI / 2 : Math.atan2(S.dirX, S.dirZ), op = O.position, fy = wrap(want - O.rotation.y); M.fr = M.fr || [0, 0, 0, 0, 0]; M.fr[0] = op.x; M.fr[1] = op.z; M.fr[2] = Math.sin(want); M.fr[3] = Math.cos(want); M.fr[4] = want;
    // ---- the blow's clock
    var tk = null, w = 0, act = 0; if (M.take) { tk = M.take; M.t += dt * (M.t < 0 ? M.r0 : M.r1); if (M.t >= tk.last) { M.take = tk = null; M.busy = false; } else { w = sm((M.t - tk.first) / Math.max(0.16, -0.42 * tk.first)) * (1 - sm((M.t - tk.last + 0.3) / 0.3)); act = 1; } }
    M.act += (act - M.act) * (1 - Math.exp(-dt / 0.12));
    if (M.fly) { M.run = 0; M.T = 0.6; M.ph += dt * 0.5; } else feet(S, M, C, dt);
    // ---- the walk's part: how much of a pace it goes at now
    var g = M.go, sp = S.walking ? g && !S.leaving ? Math.min(1, (g.dur - g.t) / g.e) : Math.min(1, S.speed / (0.5 * L)) : 0; M.m += (sp - M.m) * (1 - Math.exp(-dt / (sp > M.m ? 0.03 : 0.09))); if (M.m < 0.001) M.m = 0; var m = M.m;
    var gd = AM.sample(C.by.guard, 0, GC), p = tk ? AM.sample(tk, M.t, P0) : gd, g0 = tk ? tk.ch : null, lif = M.life, k = (1 - 0.8 * M.act) * Y.alive * (1 - 0.6 * m), q, j;
    var br = Math.sin(lif * (2.3 - 0.9 * Y.mass)), b2 = Math.sin(lif * (2.3 - 0.9 * Y.mass) - 0.8), sw = Math.sin(lif * (1.0 - 0.3 * Y.mass)) + 0.35 * Math.sin(lif * 1.71 + 1);
    // hips over the guard's feet
    var hx = gd.hp[0] * L + sw * 0.022 * L * k, hy = (gd.hp[1] * Y.long - Y.crouch) * L * (1 - 0.8 * m) + (br * 0.006 - Math.abs(sw) * 0.006) * L * k, hz = gd.hp[2] * L + Math.sin(lif * 0.61 + 0.7) * 0.02 * L * k, sk = tk ? M.stepK : 1;
    if (tk) { hx += (p.hp[0] - g0.hp[0]) * L; hy += (p.hp[1] - g0.hp[1]) * L; hz += (p.hp[2] - g0.hp[2]) * L * (p.hp[2] > g0.hp[2] ? sk : 1); }
    K.hq.fromArray(gd.hq); K.tq.fromArray(gd.tq); K.nq.fromArray(gd.nq); if (w > 0) { K.hq.slerp(K.q1.fromArray(p.hq), w); K.tq.slerp(K.q1.fromArray(p.tq), w); K.nq.slerp(K.q1.fromArray(p.nq), w); }
    var cp = Y.lean + b2 * 0.022 * k, cy = Math.sin(lif * 0.83 - 0.5) * 0.03 * k, cr = -sw * 0.014 * k, np = Y.head * 0.6 - Y.lean * 0.7 - b2 * 0.015 * k, ny = 0, nr = 0, rz = 0, ry = 0, lz = 0, ly = b2 * 0.014 * k, fx = 0, bk = 0;
    // (now and then it looks elsewhere for a moment, a nervous one jerks)
    if (dt > 0) { M.tw -= dt; if (M.tw <= 0) { M.tw = Y.twitch ? (0.5 + 1.6 * Math.random()) / Y.twitch : 2 + 4 * Math.random(); M.lookTo = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * (Y.twitch ? 0.6 : 0.4); } M.look += (M.lookTo * (1 - M.act) * (1 - m) - M.look) * (1 - Math.exp(-dt / (Y.twitch ? 0.05 : 0.2))); } ny += M.look; nr += M.look * 0.25 * Y.twitch + Y.loll * (0.2 + 0.05 * Math.sin(lif * 0.43) + 0.16 * m * Math.sin(M.ph * 6.283 + 0.9)) * (1 - 0.5 * M.act);
    if (m > 0) {
      var ph = M.ph - Math.floor(M.ph), a = AM.sample(M.W, ph, W0), b = AM.sample(M.J, ph, W1), ru = M.run, X = function (n, c) { return a[n][c] + (b[n][c] - a[n][c]) * ru; }, sy = Y.sway, lame = Y.drag * Math.sin(ph * 6.283 + 0.6);
      K.q1.identity(); K.hq.slerp(euler(K.q2, X('hr', 0) + Y.bow * 0.3, X('hr', 1), X('hr', 2) * sy), m * 0.85); K.cq.copy(K.hq).invert().multiply(euler(K.q2, X('tr', 0) + Y.bow, X('tr', 1), X('tr', 2) * sy + lame * 0.14)); K.tq.slerp(K.cq, m * 0.85);
      hx += X('hp', 0) * L * sy * m; hy += (X('hp', 1) - Y.low - 0.03 - Y.drag * 0.05 * (1 + Math.sin(ph * 6.283))) * L * m; hz += (X('hp', 2) + 0.03) * L * m; np -= (Y.bow * 0.8 + 0.05) * m; nr -= lame * 0.1 * m;
      var am = 0.8 * Y.swing * m; M.swR = -(X('ar', 0) + lerp(0.05, 0.36, ru)) * am; M.swL = -(X('al', 0) + lerp(0.05, 0.36, ru)) * am;
    } else M.swR = M.swL = 0;
    // ---- what it takes
    for (i = M.re.length - 1; i >= 0; i--) {
      var R = M.re[i]; R.t += dt; if (R.t > 1.1) { M.re.splice(i, 1); continue; } var mis = R.kind === 'miss', big = R.kind === 'crit' || R.kind === 'stagger', u = R.t, f;
      if (mis) { f = sm((u + 0.16) / 0.16) * (1 - sm((u - 0.08) / 0.45)) * (1 - 0.7 * M.act) * (1 - 0.75 * Y.mass); hz -= 0.12 * L * f; hy -= 0.07 * L * f; cp -= 0.12 * f; cr += 0.22 * R.side * f; continue; }
      if (u <= 0) continue; f = sm(u / 0.055) * Math.exp(-Math.max(0, u - 0.055) / (big ? 0.24 : 0.15)) * (0.55 + 0.75 * R.k) * (big ? 1.7 : 1) * (1.15 - 0.85 * Y.mass) * (1 - 0.45 * M.act) * (R.kind === 'block' ? 0.45 : 1);
      hz -= 0.13 * L * f; hy -= 0.06 * L * f; hx += 0.03 * R.side * L * f; cp -= 0.3 * f; cy += 0.3 * R.side * f; cr += 0.12 * R.side * f; np += 0.32 * f; ny -= 0.2 * R.side * f; rz -= 0.1 * f; ry -= 0.06 * f; lz -= 0.12 * f; ly += 0.05 * f; bk += 0.2 * f;
    }
    // the blow turned to the hero's height
    var dip = 0; if (tk) { dip = M.dip * sm((M.t + 0.2) / 0.2) * (1 - sm((M.t - 0.12) / 0.45)); cp += dip * 0.38; np -= dip * 0.2; hy -= Math.abs(dip) * 0.1 * L; }
    // ---- the chest open to the picture: a foe that stood as the heroes do would show it his back. Turned that way in the guard, and never far from it in a blow (M.open: what the arms take back)
    M.open = 0; if (S.fig.v && !S.leaving) { K.cq.copy(K.hq).multiply(K.tq); K.a.set(0, 0, 1).applyQuaternion(K.cq); var yc = Math.atan2(K.a.x, K.a.z), to = yc + lerp(0.55, 0.42, w) * (yc < 0.25 ? 1 : 0.5), lo = lerp(0.5, 0.05, w), hi = 0.95; if (to < lo) to = lo - 0.18 * (1 - Math.exp(-(lo - to) / 0.18)); if (to > hi) to = hi + 0.15 * (1 - Math.exp(-(to - hi) / 0.15)); to -= yc; M.open = to; K.hq.premultiply(K.q1.setFromAxisAngle(K.Y, to)); ny -= to * 0.0; }
    // ---- laid on the rig: hips
    K.qF.setFromAxisAngle(K.Y, fy); O.updateWorldMatrix(true, false); O.getWorldQuaternion(K.qO); K.qF.premultiply(K.qO);   // the fight's frame in the world
    var hold = h.e.holder, s = M.fr[2], c = M.fr[3], ho = hold ? hold.position.y : 0; if (hold) hold.position.set(0, ho, 0);
    if (M.fly) { hold && (hold.position.y = ho); fly(S, M, dt, m, tk); hy = r.hips.position.y * M.ws - M.hipY + (tk ? 0 : 0) + M.bobY; hz = hz * 0.6 + M.flyZ; cp += 0.28 * m * Math.min(1, S.speed); }
    if (tk && M.adv) { hz += M.adv * going(M, 0, 0); }
    M.hipP.updateWorldMatrix(true, false); var fixed = M.fly ? 1e9 : legsReach(M, dt, hx, hy, hz, s, c, op, tk, p, g0, sk);
    K.a.set(op.x + hx * c + hz * s, op.y + (M.fly ? ho : 0) + Math.min(M.hipY + hy, fixed), op.z + hz * c - hx * s); M.hipP.worldToLocal(K.a); r.hips.position.copy(K.a);
    K.cw.copy(K.qF).multiply(K.hq); r.hips.quaternion.copy(M.hipP.getWorldQuaternion(K.q1).invert()).multiply(K.cw);
    euler(K.q1, cp, cy, cr); r.torso.quaternion.copy(K.tq).multiply(K.q1); euler(K.q1, np, ny - cy * 0.7, nr - cr); K.nq.multiply(K.q1); if (M.open) { K.cq.copy(K.hq).multiply(K.tq); K.nq.premultiply(K.q2.copy(K.cq).invert().multiply(K.q1.setFromAxisAngle(K.Y, -M.open * 0.8)).multiply(K.cq)); }
    if (r.neck) { r.neck.quaternion.identity().slerp(K.nq, 0.45); r.head.quaternion.copy(K.q1.copy(r.neck.quaternion).invert()).multiply(K.nq); } else r.head.quaternion.copy(K.nq);
    // legs
    r.hips.updateWorldMatrix(false, false); r.hips.getWorldQuaternion(K.qp); if (!M.fly) for (i = 0; i < 2; i++) leg(M, i, s, c, r);
    else for (i = 0; i < 2; i++) {   // (they hang and trail, one a little higher than the other)
      q = M.foot[i].g; j = Math.sin(lif * 1.5 + i * 1.9) * 0.09; q.hip.quaternion.setFromEuler(K.e1.set((i ? 0.02 : -0.3) + 0.3 * m + j - 0.25 * w * (i ? -1 : 1), 0, i ? 0.05 : -0.05)); q.knee.quaternion.setFromAxisAngle(K.X, (i ? 0.45 : 0.8) + 0.25 * m + j * 0.8); q.ankle.quaternion.setFromAxisAngle(K.X, 0.45); }
    // arms
    r.torso.updateWorldMatrix(false, false); r.torso.getWorldQuaternion(K.cw); K.cq.copy(K.qF).invert().multiply(K.cw); q = EX; q[0] = rz; q[1] = ry; q[2] = lz; q[3] = ly; q[4] = bk; q[5] = sw; q[6] = b2; q[7] = k; arms(S, M, C, gd, p, tk, w, m, dip, q);
    // ---- DC3D's own pose eased into it
    if (M.on < 1) { w = sm(M.on); for (i = 0; i < S.kept.length; i++) { q = S.kept[i]; q.o.quaternion.copy(K.q1.copy(q.q).slerp(q.o.quaternion, w)); q.o.position.lerpVectors(q.p, K.a.copy(q.o.position), w); } }
    M.ms += (performance.now() - t0 - M.ms) * 0.05;
  }
  // killed in the middle of a step: it falls where it is
  function drop(S) { var M = S.my, r = S.rig, o = S.h.object3D; if (!M || !M.take || !r || !r.hips) return; r.hips.updateWorldMatrix(true, false); var x = K.a.setFromMatrixPosition(r.hips.matrixWorld); o.position.x += x.x - o.position.x; o.position.z += x.z - o.position.z; }
  // ghosts and winged ones: no steps; they hang in the air, lean into their way, drift forward with a blow and back
  function fly(S, M, dt, m, tk) { var l = M.life; M.bobY = (Math.sin(l * 1.5) * 0.05 + Math.sin(l * 2.7 + 1) * 0.02) * M.L * (1 - 0.6 * m); M.flyZ = Math.sin(l * 0.7) * 0.05 * M.L; }
  // the way in and out again of a blow (0..1). d: how much later than the hips; n: the lift
  function going(M, d, n) {
    var t = M.t, k = M.take, a = 0.26 * M.r0, u = clamp((t + a + 0.02 - d * M.r0) / a, 0, 1), b0 = 0.14 + (n ? 0.1 - d * 1.6 : 0), v = clamp((t - b0) / Math.max(0.2, (k.free - 0.14) * 0.78), 0, 1);
    return n ? Math.sin(Math.PI * u) + Math.sin(Math.PI * v) : sm(u) * (1 - sm(v));
  }
  // a foot now: its place, its pitch (M.foot[i].now: x, y, z of the ankle, yaw, pitch); then how high the hips may stand for legs that long
  function legsReach(M, dt, hx, hy, hz, s, c, op, tk, p, g0, sk) {
    var top = 1e9, L = M.L, i;
    for (i = 0; i < 2; i++) {
      var F = M.foot[i], n = F.now || (F.now = [0, 0, 0, 0, 0]), x = F.x, z = F.z, y = 0, yaw = F.yaw, pit = 0, e, a, b, ph, nm = i ? 'l' : 'r', at = 0.5 * !i;
      if (F.air) {
        var u = clamp(F.t / F.T, 0, 1); a = channel(M.W, M.offW + u * (1 - M.offW), nm, W0, at); var g1 = a[0], h1 = a[1], p1 = a[2]; a = channel(M.J, M.J.off + u * (1 - M.J.off), nm, W0, at); var ru = M.m > 0 ? M.run : 0; e = lerp(g1, a[0], ru); if (M.m < 0.05) e = sm(u); b = lerp(h1, a[1], ru) * F.high * lerp(1, 0.75, ru); pit = lerp(p1, a[2], ru) * 0.7 * Math.min(1, F.high); if (F.last || M.m < 0.4) pit *= Math.max(M.m, 0.3) * (1 - sm((u - 0.5) / 0.5));
        x = lerp(F.fx, F.tx, e); z = lerp(F.fz, F.tz, e); y = b * L + 0.02 * L * Math.sin(Math.PI * u); yaw = lerp(F.fy, F.ty, sm(u)); if (e > 0.98 && u < 0.9) y = Math.max(y, 0);
      } else if (M.m > 0.02 && !F.last) { u = clamp(F.since / (2 * M.T * M.off), 0, 1); a = channel(M.W, u * M.offW, nm, W0, at); p1 = a[2]; a = channel(M.J, u * M.J.off, nm, W0, at); pit = lerp(p1, a[2], M.run) * M.m * 0.8; F.pit = pit; }
      else if (F.pit) { F.pit *= 0.86; if (Math.abs(F.pit) < 0.01) F.pit = 0; pit = F.pit; }
      if (tk) { a = p['f' + nm]; b = g0['f' + nm]; var dx = (a[0] - b[0]) * L, dz = (a[2] - b[2]) * L * sk; x += dx * c + dz * s; z += dz * c - dx * s; y += (a[1] - b[1]) * L; yaw += a[3] - b[3]; pit += a[4]; if (M.adv) { e = i ? -0.03 : 0.04; b = M.adv * going(M, e, 0); x += b * s; z += b * c; y += 0.09 * Math.min(L, M.adv) * going(M, e, 1); } }
      if (F.eased == null || !F.fresh) F.eased = pit; else F.eased += (pit - F.eased) * (1 - Math.exp(-dt / 0.03)); F.fresh = true; pit = F.eased;
      // (over the ball of the foot when the heel is up, over the heel when the toes are)
      var pz = pit > 0 ? -F.toe : F.heel, cp = Math.cos(pit), sp = Math.sin(pit), az = pz * cp + F.h * sp - pz, ay = F.h * cp - pz * sp; n[0] = x + Math.sin(yaw) * az; n[1] = op.y + y + ay; n[2] = z + Math.cos(yaw) * az; n[3] = yaw; n[4] = pit;
      var sg = i ? 1 : -1, jx = op.x + (hx + sg * M.half) * c + hz * s, jz = op.z + hz * c - (hx + sg * M.half) * s, dd = Math.hypot(n[0] - jx, n[2] - jz), le = F.len * 0.972, up = n[1] + Math.sqrt(Math.max(0.09 * le * le, le * le - dd * dd)) + (M.hipY - F.h - F.len); if (!F.air || F.t / F.T > 0.6) top = Math.min(top, up);
    }
    // (eased: the hips never drop or rise at once)
    var wantTop = Math.min(0, top - (op.y + M.hipY + hy)); M.sink = M.sink == null ? wantTop : M.sink + (wantTop - M.sink) * (1 - Math.exp(-dt / (wantTop < M.sink ? 0.03 : 0.07))); return op.y + M.hipY + hy + M.sink;
  }
  var CO = [0, 0, 0], EX = [0, 0, 0, 0, 0, 0, 0, 0];
  function channel(take, ph, nm, buf, at) { ph += at; ph -= Math.floor(ph); var a = window.AFKMotion.sample(take, ph, buf); CO[0] = a['s' + nm][0]; CO[1] = a['s' + nm][1]; CO[2] = a['p' + nm][0]; return CO; }
  function leg(M, i, s, c, r) {
    var F = M.foot[i], g = F.g, n = F.now, P = g.hip.parent; K.sh.copy(g.hip.position).applyMatrix4(r.hips === P ? P.matrixWorld : (P.updateWorldMatrix(true, false), P.matrixWorld)); K.dir.set(n[0], n[1], n[2]).sub(K.sh);
    // the knee goes where the foot points, a little outward
    var ky = lerp(n[3], M.fr[4], 0.35) + (i ? 0.1 : -0.1) * M.sty.wide; K.pole.set(Math.sin(ky), 0.12, Math.cos(ky)); elbow(F, K.dir, M.dt); P.getWorldQuaternion(K.qp); F.err = solve(g.hip, g.knee, F.E, F.F, M.ws, K.dir, K.pole, 1, K.qp, K.el);
    K.q1.setFromEuler(K.e1.set(n[4], n[3], 0)); g.ankle.quaternion.copy(K.el.invert()).multiply(K.q1);
  }

  // ---------------------------------------------------------------- the arms
  // the weapon turned about its own length to where forearm and wrist are least wrung: from where it was, no quicker than a hand turns
  function ease(A, W, dt) {
    var best = 1e9, a0 = A.roll || 0, to = a0, n, lim = A.roll == null ? 3.1 : 0.03 + dt * 16; K.q4.copy(K.el).invert().multiply(K.want);
    for (n = -4; n <= 4; n++) { var a = a0 + lim * n / 4, q = K.q1.copy(K.q4).multiply(K.q3.setFromAxisAngle(W.d, a)), tw = wrap(2 * Math.atan2(q.y, q.w)), be = 2 * Math.acos(Math.min(1, Math.sqrt(q.w * q.w + q.y * q.y))), co = be * be + 0.4 * tw * tw; if (co < best) { best = co; to = a; } }
    A.roll = to;
  }
  // the elbow's side, no quicker round the arm than an arm goes: where fist and elbow's side pass each other the elbow would leap across. A.side: as it was, in the chest's frame
  function elbow(A, way, dt) {
    var d = K.x.copy(way).normalize(), p = K.pole, o = A.side || (A.side = new T.Vector3()), n = K.n, a; p.addScaledVector(d, -p.dot(d)); if (p.lengthSq() < 1e-8) p.set(0, -1, 0).addScaledVector(d, d.y); p.normalize();
    if (A.sided) { n.copy(o).applyQuaternion(K.cw); n.addScaledVector(d, -n.dot(d)); if (n.lengthSq() > 1e-4) { n.normalize(); a = Math.atan2(K.y.crossVectors(n, p).dot(d), n.dot(p)); var m = 0.02 + dt * 13; if (Math.abs(a) > m) p.copy(n).applyQuaternion(K.q4.setFromAxisAngle(d, a > 0 ? m : -m)); } }
    A.sided = true; o.copy(p).applyQuaternion(K.q4.copy(K.cw).invert()); return p;
  }
  function turnX(v, a) { var y = v.y, z = v.z, c = Math.cos(a), s = Math.sin(a); v.y = y * c - z * s; v.z = y * s + z * c; return v; }
  function arms(S, M, C, gd, p, tk, w, m, dip, D) {
    var Y = M.sty, r = S.rig, bare = !!C.bare, A = M.arm[0], B = M.arm[1], i, k, W = M.w, ws = M.ws, cw = K.cw;
    if (Y.shoots) return;   // (a crossbow is held and shot as DC3D has it, on this body)
    // the right fist, from its shoulder in the chest's frame (arm lengths)
    var H = W && Y.hold, f = K.fist.fromArray(H ? Y.hold : gd.rh); f.x += Y.rh[0] - Y.out; f.y += Y.rh[1]; f.z += Y.rh[2]; if (w > 0) f.lerp(K.a.fromArray(p.rh), w); f.x -= Y.out * 0.4 * w; f.y += D[1] + D[6] * 0.014 * D[7]; f.z += D[0] + D[5] * 0.012 * D[7];
    turnX(f, M.swR * (W ? W.two ? 0.18 : 0.4 : 1) + dip * 0.55);
    A.A.sh.position.copy(A.p0); K.sh.copy(A.p0).applyMatrix4(A.A.sh.parent.matrixWorld); M.shY = K.sh.y - S.h.object3D.position.y;
    var l = f.length(), l2 = l < 0.86 ? Math.max(0.28, l) : 0.86 + 0.125 * (1 - Math.exp(-(l - 0.86) / 0.125)); f.multiplyScalar(l2 / l * M.arm[0].len); var ob = -M.open * (0.35 + 0.5 * w); K.q3.setFromAxisAngle(K.Y, ob); f.applyQuaternion(K.q3).applyQuaternion(cw);
    K.pole.fromArray(gd.re); if (w > 0) K.pole.lerp(K.a.fromArray(p.re), w); K.pole.applyQuaternion(K.q3).applyQuaternion(cw); A.A.sh.parent.getWorldQuaternion(K.qp); elbow(A, f, M.dt);
    if (W && p.bq) {
      // the weapon's way in the fight's frame; the hand turned with it
      if (H) K.d.fromArray(H, 3).normalize(); else K.d.copy(K.Y).applyQuaternion(K.q1.fromArray(gd.bq)); if (w > 0) K.d.lerp(K.a.copy(K.Y).applyQuaternion(K.q1.fromArray(p.bq)), w).normalize(); if (!M.held) { K.hand.setFromUnitVectors(K.Y, K.d); K.hand.premultiply(K.qF); }
       if (dip || M.swR || D[4]) { K.q1.setFromAxisAngle(K.X, dip * 0.9 + M.swR * (W.two ? 0.15 : 0.3) - D[4]); K.d.applyQuaternion(K.q1); } K.d.applyQuaternion(K.qF);
      // (the hand as it was, brought round by the shortest way: its turn about the weapon's length is ease()'s)
      if (M.held) { K.hand.copy(M.held); K.a.copy(K.Y).applyQuaternion(K.hand); K.hand.premultiply(K.q1.setFromUnitVectors(K.a, K.d)); }
      // (its head and its butt over the floor)
      var y = K.a.set(0, 1, 0).applyQuaternion(K.hand).y, fl = S.h.object3D.position.y + 0.03, at = K.sh.y + f.y, low = at + y * W.up; if (y < 0 && low < fl) { var wy = clamp((fl - at) / W.up, -1, 0), an = Math.asin(clamp(-y, 0, 1)) - Math.asin(-wy); K.b.set(0, 1, 0).applyQuaternion(K.hand); K.c.crossVectors(K.b, K.Y); if (K.c.lengthSq() > 1e-6) K.hand.premultiply(K.q1.setFromAxisAngle(K.c.normalize(), an)); } else if (y > 0 && at - y * W.down < fl) f.y += Math.min(0.25 * M.A, fl - at + y * W.down);
      K.hand.multiply(W.rel); K.tip.copy(K.sh).add(f);
      A.roll = M.held ? 0 : null; K.want.copy(K.hand); A.dt = B.dt = M.dt; K.wayR.copy(f); K.poleR.copy(K.pole); K.qR.copy(K.qp); K.shR.copy(K.sh);
      for (k = 0; k < 4; k++) {   // (moved until the head is over the floor and the left hand has the haft)
        K.sh.copy(K.shR); K.hand.copy(K.want).multiply(K.q3.setFromAxisAngle(W.d, A.roll || 0)); K.qp.copy(K.qR); K.pole.copy(K.poleR);
        for (i = 0; i < 2; i++) { K.g.copy(A.grip).multiplyScalar(ws).applyQuaternion(K.hand); K.dir.copy(K.wayR).sub(K.g); solve(A.A.sh, A.A.el, A.E, A.F, ws, K.dir, K.pole, -1, K.qp, K.el); if (k + i === 0) ease(A, W, M.dt); K.hand.copy(K.want).multiply(K.q3.setFromAxisAngle(W.d, A.roll)); M.bent = wrist(A.A.el, A.A.hand, K.el, K.hand, W.two ? 1.25 : 1.15, A); }
        A.tw = A.tn; A.A.hand.updateWorldMatrix(true, false); y = 0; for (i = 0; i < 2; i++) y = Math.max(y, fl - K.a.copy(W.d).multiplyScalar((i ? -W.down : W.up) / ws).add(A.grip).applyMatrix4(A.A.hand.matrixWorld).y); if (y > 0) K.wayR.y += y;
        if (!W.two) { if (y <= 0) break; continue; }
        B.A.sh.position.copy(B.p0); off(M, r, W, A, B, B.A.sh.parent); if (M.miss < 0.01 && y <= 0.005) break; if (M.miss > 0) K.wayR.addScaledVector(K.b.copy(K.sh).sub(K.tip).normalize(), M.miss * ws * 1.05);
      }
      (M.held || (M.held = new T.Quaternion())).copy(K.want).multiply(K.q3.setFromAxisAngle(W.d, A.roll)).multiply(K.q3.copy(W.rel).invert()); B.tw = B.tn; A.ro = A.rn; B.ro = B.rn;
    } else { solve(A.A.sh, A.A.el, A.E, A.FF, ws, f, K.pole, -1, K.qp, K.el); A.A.hand.quaternion.setFromAxisAngle(K.X, -0.12 - 0.25 * w); }
    // the left arm
    if (W && W.two) return;
    B.A.sh.position.copy(B.p0); var LP = B.A.sh.parent;
    if (r.shield) {
      // the shield stays before the body whatever way the chest turns: DC3D's own bend of the arm, turned back toward the foe
      K.q1.copy(K.cq).invert(); K.q2.identity().slerp(K.q1, 0.62); B.A.sh.quaternion.premultiply(K.q2); euler(K.q1, -0.16 * D[4] * 5 - 0.1 * w, 0, 0); B.A.sh.quaternion.premultiply(K.q1); return;
    }
    if (bare) { K.fist.fromArray(gd.lh); if (Y.lh) K.fist.fromArray(Y.lh); else { K.fist.x += Y.out - Y.rh[0]; K.fist.y += Y.rh[1]; K.fist.z += Y.rh[2]; } if (w > 0) K.fist.lerp(K.a.fromArray(p.lh), w); K.fist.x += Y.out * 0.4 * w; K.pole.fromArray(gd.le); if (w > 0) K.pole.lerp(K.a.fromArray(p.le), w); }
    else { K.fist.fromArray(Y.lh || [0.3, -0.62, 0.3]); K.fist.x += Y.out; if (w > 0) { K.fist.x += 0.1 * w; K.fist.z -= 0.2 * w; K.fist.y += 0.12 * w; } K.pole.set(0.8, -0.2, -0.6); }
    f = K.fist; f.y += D[3] + D[6] * 0.014 * D[7]; f.z += D[2] - D[5] * 0.012 * D[7]; turnX(f, M.swL + (bare ? dip * 0.55 : 0)); l = f.length(); l2 = l < 0.86 ? Math.max(0.28, l) : 0.86 + 0.125 * (1 - Math.exp(-(l - 0.86) / 0.125));
    f.multiplyScalar(l2 / l * B.len).applyQuaternion(cw); K.pole.applyQuaternion(cw); elbow(B, f, M.dt); LP.getWorldQuaternion(K.qp); solve(B.A.sh, B.A.el, B.E, B.FF, ws, f, K.pole, -1, K.qp, K.el); B.A.hand.quaternion.setFromAxisAngle(K.X, -0.12 - 0.25 * w);
  }
  // the left hand on the haft, where DC3D has its place on it; a shoulder that is too far comes on a little, as DC3D lets it
  function off(M, r, W, A, B, LP) {
    A.A.hand.updateWorldMatrix(true, false); K.tip.copy(W.g2).applyMatrix4(A.A.hand.matrixWorld); K.d.copy(W.d).transformDirection(A.A.hand.matrixWorld);
    var t = LP.worldToLocal(K.a.copy(K.tip)).sub(B.p0), d = t.length(), most = (B.E.length() + B.FF.length()) * 0.97; if (d > most) B.A.sh.position.addScaledVector(t, Math.min(0.11, d - most) / d);
    K.sh.copy(B.A.sh.position).applyMatrix4(LP.matrixWorld); LP.getWorldQuaternion(K.qp); K.pole.set(0.75, -0.65, -0.2).applyQuaternion(K.cw); K.hand.identity(); var has = false, ws = M.ws;
    for (var i = 0; i < 3; i++) {
      if (has) K.g.copy(B.grip).multiplyScalar(ws).applyQuaternion(K.hand); else K.g.set(0, 0, 0); K.dir.copy(K.tip).sub(K.sh).sub(K.g); M.miss = solve(B.A.sh, B.A.el, B.E, has ? B.F : B.FF, ws, K.dir, K.pole, -1, K.qp, K.el); if (!W.line) { B.A.hand.quaternion.identity(); return; }
      K.n.copy(W.line).applyQuaternion(K.el); K.c.copy(K.d); if (!W.sign) W.sign = K.n.dot(K.c) < 0 ? -1 : 1; if (W.sign < 0) K.c.negate(); K.hand.copy(K.q1.setFromUnitVectors(K.n, K.c)).multiply(K.el); wrist(B.A.el, B.A.hand, K.el, K.hand, 1.25, B); has = true;
    }
  }

  function info(S) { var M = S.my; if (!M) return {}; return { style: S.h.kit, clip: M.sty.clip, on: M.on, take: M.take ? M.take.name : null, t: M.t, step: M.stepK, dip: M.dip, L: M.L, A: M.A, T: M.T, run: M.run, legErr: M.foot.map(function (F) { return F.err || 0; }), miss: M.miss || 0, bent: M.bent || 0, w: M.w ? [M.w.up, M.w.down] : null, ms: M.ms, re: M.re.length }; }
  window.AFKFoe.add('folk', { is: is, feet: function (S) { return !S.my.fly; }, joints: joints, begin: begin, pose: pose, way: way, strike: strike, busy: busy, react: react, drop: drop, info: info, STYLE: { PLAIN: PLAIN, KIT: KIT, NAME: NAME } });
})();
