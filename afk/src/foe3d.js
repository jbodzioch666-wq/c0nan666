/* ==========================================================================
 * DEPTHCRAWL AFK - foe3d.js  (how the foes and the companion move; THREE and the DC3D rigs, no rules)
 * ==========================================================================
 * One classic script, one global: AFKFoe. Laid over DC3D's own pose of the frame, as fight3d.js is for the heroes: a gait whose feet stand where they
 * were set down, a guard that is alive, blows in turn, a flinch when a blow lands. This file holds what all kinds share; a kind of body is a file of its own
 * (foe_folk3d.js two legs and two arms, foe_beast3d.js four legs and dragons, foe_odd3d.js serpents, bugs, tentacles, fish ...). A figure no kind takes, and
 * a kind's hook that is left out or gives null, keep DC3D's own motion.
 *
 *   add(name, def)     a kind; the first whose is(rig, fig) is true takes the figure. def:
 *     is(rig, fig)                 fig.h the DC3D handle (h.kit, h.name, h.height, h.weapon, h.lift, h.e.rig), fig.v the rules' foe (null for the companion)
 *     joints(rig, fig) -> [Object3D]   every joint the kind turns or moves: the core puts them back as DC3D left them before DC3D poses again (nothing piles up)
 *     begin(S)                     once, the figure standing in DC3D's pose: lengths measured, S.my = whatever the kind keeps
 *     pose(S, dt)                  each frame after DC3D's pose, before the core notes where the root is. Joints may be turned; the root (fig.h.object3D) is the scene's
 *     way(S, u, dur) -> units      the walk-in: how far from its place the figure still is at u 0..1 of the walk-in's dur seconds (null: the scene's own 3.4 units, eased)
 *     strike(S, dist) -> seconds   begins the next blow, the time to its impact (null: DC3D's strike); dist: from its middle to the hero
 *     busy(S) -> seconds           in which no new blow begins
 *     react(S, kind, at, k)        the hero's blow lands in `at` seconds: kind 'hit' | 'crit' | 'miss' | 'block' | 'stagger', k 0..1 how hard (of its health)
 *     feet(S) -> bool             optional: true, it tells every foot it sets down (S.foot): its steps are heard from that, not at an even pace
 *     drop(S)               optional: it dies. Called before the joints go back, so a blow that carries the figure off its place can move the figure there
 *   S  { fig, h, rig, def, my, t: seconds alive, on, walking, gone: units it has moved along its way since the start, speed: units a second (smoothed), dirX, dirZ: its way (world),
 *        w: 0..1 how much of this motion is on, foot: called by the kind when a foot comes down (sound.js) }
 *   the scene calls    on(fig, walking) and undo(fig) before h.update, pose(fig, dt) after it; way, strike, react; drop(fig) before a death (DC3D's fall begins in DC3D's own joints)
 *   a death: DC3D makes its fall from its own standing pose; what was seen last (every joint, and a weapon that flies out of the hand) is laid over the fall's first
 *   FALL seconds and fades out of it, so nothing jumps (fig.fall)
 *   info(fig) -> { kind, w, walking, speed, ...def.info(S) } | null        AFKFoe.off = true: everything as DC3D has it
 *
 * Never play DC3D clips from a kind. A blow's impact is when it is seen to land: the scene hangs the number, the sound and the hero's flinch on it.
 * ========================================================================== */
(function () {
  'use strict';
  var KINDS = [], V = null, FALL = 0.36;
  function add(name, def) { def.name = name; KINDS.push(def); }
  function kindOf(fig) { var r = fig.h.e && fig.h.e.rig; if (!r) return null; for (var i = 0; i < KINDS.length; i++) { var d = KINDS[i]; try { if (d.is(r, fig)) return d; } catch (e) { console.error(e); } } return null; }
  function state(fig) { var S = fig && fig.moves; return S && !API.off && S.def && S.on ? S : null; }
  function on(fig, walking) {
    if (!fig || !fig.ready || !fig.h || !fig.h.e || !window.THREE) return;
    V = V || new window.THREE.Vector3();
    var S = fig.moves, rig = fig.h.e.rig;
    if (!S || S.rig !== rig) {   // (a kit that came in later, or a fresh copy: another rig)
      S = fig.moves = { fig: fig, h: fig.h, rig: rig, def: kindOf(fig), my: null, t: 0, on: false, walking: false, gone: 0, speed: 0, dirX: -1, dirZ: 0, w: 0, kept: null, begun: false, x: null, z: null,
        foot: function () { if (API.onfoot) API.onfoot(fig); } };
    }
    if (S.def && !S.begun) { S.begun = true; try { fig.h.object3D.updateMatrixWorld(true); if (S.def.begin) S.def.begin(S); } catch (e) { console.error('AFKFoe ' + S.def.name + '.begin', e); S.def = null; } }
    S.walking = !!walking; S.on = !!S.def && !fig.dying && !fig.dead && !/death|dead|gone|spawn/.test(fig.h.state);
  }
  // --- the first moments of a death
  // before DC3D's fall is made: every part of the figure as it was last seen, and where it was in the world
  function fallFrom(S) {
    var o = S.h.object3D, e = S.h.e, W = new Map(), main = null; o.updateMatrixWorld(true);
    o.traverse(function (x) { W.set(x, { par: x.parent, m: x.matrixWorld.clone(), p: x.position.clone(), q: x.quaternion.clone() }); });
    S.kept.some(function (k) { for (var a = k.o.parent; a; a = a.parent) if (a === e.root) { main = k.o; return true; } return false; });
    return { W: W, main: main, t: 0, list: null, laid: false };
  }
  // the first frame of the fall: every part DC3D has put elsewhere, and how far it is from there. A body that tumbles as one piece (e.rd) turns about its root: there the root takes the
  // whole of the way (its parents none), or a body in the middle of a lunge, well before its pivot, is swung about like a hammer
  function fallList(F, e, top) {
    var T = window.THREE, L = [], M = new T.Matrix4(), sc = new T.Vector3(), want = new Map(), a; top.updateMatrixWorld(true); want.set(top, top.matrixWorld);
    if (e.rd && F.main && F.W.has(F.main) && F.W.has(e.root)) {
      for (a = e.root.parent; a && a !== top; a = a.parent) want.set(a, a.matrixWorld);
      want.set(e.root, F.W.get(F.main).m.clone().multiply(M.copy(F.main.matrixWorld).invert().multiply(e.root.matrixWorld)));
    }
    top.traverse(function (x) {
      var w = F.W.get(x), a = x.parent, p, q; if (!w || x === top) return;
      if (!want.has(x) && !want.has(a) && w.par === a) { p = w.p; q = w.q; }
      else { p = new T.Vector3(); q = new T.Quaternion(); var g = want.get(a) || (F.W.get(a) || { m: a.matrixWorld }).m; M.copy(g).invert().multiply(want.get(x) || w.m).decompose(p, q, sc); }
      if (!isFinite(p.x + p.y + p.z + q.x + q.w) || p.distanceToSquared(x.position) < 1e-10 && Math.abs(q.dot(x.quaternion)) > 0.9999999) return;
      L.push({ o: x, dp: p.clone().sub(x.position), dq: q.clone().multiply(x.quaternion.clone().invert()).normalize(), p: new T.Vector3(), q: new T.Quaternion() });
    });
    return L;
  }
  function fallUndo(F) { if (!F.laid) return; F.laid = false; for (var i = 0; i < F.list.length; i++) { var k = F.list[i]; k.o.position.copy(k.p); k.o.quaternion.copy(k.q); } }
  function fallPose(fig, F, dt) {
    if (!F.list) { F.list = fallList(F, fig.h.e, fig.h.object3D); F.W = null; }
    F.t += dt; var u = F.t / FALL; if (u >= 1 || fig.h.state === 'gone') { fig.fall = null; return; }
    var w = 1 - u * u * (3 - 2 * u), Q = F.Q || (F.Q = new window.THREE.Quaternion());
    for (var i = 0; i < F.list.length; i++) { var k = F.list[i]; k.p.copy(k.o.position); k.q.copy(k.o.quaternion); k.o.position.addScaledVector(k.dp, w); k.o.quaternion.premultiply(Q.identity().slerp(k.dq, w)); }
    F.laid = true;
  }
  function undo(fig) {
    if (fig && fig.fall) fallUndo(fig.fall);
    var S = fig && fig.moves; if (!S || !S.kept) return;
    for (var i = 0; i < S.kept.length; i++) { var k = S.kept[i]; k.o.position.copy(k.p); k.o.quaternion.copy(k.q); }
    S.laid = false;
  }
  function keep(S) {
    if (!S.kept) S.kept = (S.def.joints ? S.def.joints(S.rig, S.fig) : []).filter(Boolean).map(function (o) { return { o: o, p: o.position.clone(), q: o.quaternion.clone() }; });
    else for (var i = 0; i < S.kept.length; i++) { var k = S.kept[i]; k.p.copy(k.o.position); k.q.copy(k.o.quaternion); }
    S.laid = true;
  }
  // a blow that lands: a short warm tint, not DC3D's white-out (it sets these each frame, so they are only turned down here)
  function flash(fig) { var L = fig.h.e && fig.h.e.mats; if (!L || fig.h.state !== 'hurt' && !(fig.h.flash > 0)) return; for (var i = 0; i < L.length; i++) { var c = L[i].emissive; if (c && c.r > 0) c.setRGB(c.r * 0.3, c.g * 0.16, c.b * 0.12); } }
  function pose(fig, dt) {
    if (!API.off && fig && fig.ready && fig.h) flash(fig);
    if (fig && fig.fall) { try { fallPose(fig, fig.fall, dt); } catch (e) { console.error('AFKFoe fall', e); fig.fall = null; } return; }
    var S = state(fig); if (!S || !S.def.pose) return;
    try {
      keep(S);
      var o = fig.h.object3D.position;
      if (S.x != null && dt > 0) { var dx = o.x - S.x, dz = o.z - S.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 0.5) { S.gone += d; S.speed += (d / dt - S.speed) * Math.min(1, dt * 14); if (d > 1e-5) { S.dirX = dx / d; S.dirZ = dz / d; } } }
      S.x = o.x; S.z = o.z; S.t += dt; S.w = Math.min(1, S.w + dt / 0.2);
      S.def.pose(S, dt);
    } catch (e) { if (!S.told) { S.told = true; console.error('AFKFoe ' + S.def.name, e); } undo(fig); S.def = null; }
  }
  function call(name) { return function (fig) { var S = state(fig); if (!S || !S.begun || !S.def[name]) return null; var a = [S]; for (var i = 1; i < arguments.length; i++) a.push(arguments[i]); try { var r = S.def[name].apply(S.def, a); return r === undefined ? null : r; } catch (e) { console.error('AFKFoe ' + S.def.name + '.' + name, e); return null; } }; }
  var API = window.AFKFoe = {
    off: false, onfoot: null,   // (onfoot(fig): the scene's, a foot has come down)
    feet: function (fig) { var S = state(fig); return !!(S && S.begun && S.def.feet && S.def.feet(S)); }, kinds: KINDS, add: add, on: on, undo: undo, pose: pose,
    way: function (fig, u, dur) { var S = fig && fig.moves; if (API.off || !S || !S.def || !S.begun || !S.def.way) return null; try { var r = S.def.way(S, u, dur); return r == null ? null : r; } catch (e) { console.error(e); return null; } },
    strike: call('strike'), react: call('react'), busy: function (fig) { var S = state(fig); return S && S.def.busy ? S.def.busy(S) || 0 : 0; },
    drop: function (fig) { var S = state(fig), F = null; if (S && S.begun && S.laid) try { F = fallFrom(S); } catch (e) { console.error(e); } if (S && S.begun && S.laid && S.def.drop) try { S.def.drop(S); } catch (e) { console.error(e); } undo(fig); if (fig && fig.moves) { fig.moves.on = false; fig.moves.kept = null; fig.moves.rig = null; } if (fig) fig.fall = F; },
    info: function (fig) { var S = state(fig); if (!S) return null; var o = { kind: S.def.name, w: S.w, walking: S.walking, speed: S.speed, gone: S.gone }; if (S.def.info && S.begun) { var x = S.def.info(S); for (var k in x) o[k] = x[k]; } return o; }
  };
})();
