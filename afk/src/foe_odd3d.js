/* ==========================================================================
 * DEPTHCRAWL AFK - foe_odd3d.js  (kinds of body for foe3d.js: whatever is neither a man nor a beast on four legs; THREE and the DC3D rigs, no rules)
 * ==========================================================================
 *   crawler   spiders, scorpions, crabs (DC3D's arachnid kits, eight legs), beetles (six): every foot stands in its print, worked out by IK from the body
 *   serpent   snakes (their whole length lies on the track the head laid, then on the coil), the remorhaz (no coil), worms in a hole (`deep`)
 *   tentacle  the octopus kits: each arm sucks fast to its place on the ground and pulls the body past it; the arms lash
 *   fish      sharks: a wave down the spine
 *   hopper    the mimic; bird the owl; orb the eye with stalks; lich the robed skeleton
 *
 * What all share (`base`, `tick`): lengths in units of the scene, `aim` the way to the hero in the figure's own frame, a blow's two curves - g the gather (0..1, then let
 * go), s the strike (0, at 1 when it lands, back to 0) - and a flinch f. The numbers of a sort are in the tables:
 *   CRAWL[sort], SERP[kit] ...  blows: [{ n: name, hit: seconds to the impact, dur: whole length, f(m, g, s, b, o) }] in turn. f writes into o (o.adv units toward the
 *   hero, up, side, yaw, pit (nose down), rol) and into the parts of its own kind; b { side: +-1 (changes sides each time), t, k: how far it has to reach }.
 * A new blow: a line there. A new sort: a line in the table by its kit's name (nothing found: the plain line of its kind).
 * DC3D's own pose is asked for with our two curves in place of its wind-up and strike (`own`): jaws, lids, wing cases, stalks and feathers come from it.
 * ========================================================================== */
(function () {
  'use strict';
  var F = window.AFKFoe; if (!F) return;
  var PI = Math.PI, TAU = PI * 2, D2R = PI / 180, HERO_Z = 0.25, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function wrap(a) { return a - TAU * Math.round(a / TAU); }
  function frac(x) { return x - Math.floor(x); }
  function go(x, to, dt, rate) { return x + (to - x) * (1 - Math.exp(-dt * rate)); }
  var T, V1, V2, V3, Q1, Q2, E1, M1;
  function tools() { if (T) return; T = window.THREE; V1 = new T.Vector3(); V2 = new T.Vector3(); V3 = new T.Vector3(); Q1 = new T.Quaternion(); Q2 = new T.Quaternion(); E1 = new T.Euler(0, 0, 0, 'YXZ'); M1 = new T.Matrix4(); }

  // ============================================================ what all share
  function base(S, blows) {
    tools();
    var h = S.h, E = h.e, m = S.my = { S: S, E: E, r: S.rig, H: h.height, R: h.radius, blows: blows, side: Math.random() < 0.5 ? 1 : -1, ph: Math.random() * 50, t: 0, g: 0, s: 0, f: 0, fs: 1,
      blow: null, hurt: [{ q: 0, t: 9, s: 1 }, { q: 0, t: 9, s: 1 }], hn: 0, left: 0, u: 1, wt: 99, wk: 0, W: 2.5, mv: 0, aim: 0, dist: 1.2, o: { adv: 0, up: 0, side: 0, yaw: 0, pit: 0, rol: 0 } };
    m.heavy = clamp((h.height + h.radius - 0.6) / 2.6, 0, 1);
    own(S, m);
    return m;
  }
  function live(S) { return !F.off && S.on && !!S.def && !(S.h.e && S.h.e.dying >= 0); }
  // DC3D's pose with our curves for its wind-up and strike (0 of its own hurt: the flinch is ours)
  function own(S, m) {
    var E = m.E, a = E.anim; if (!a) return; E.anim = function (r, t, mv, w, s, hu, e) { if (!live(S)) return a(r, t, mv, w, s, hu, e); return a(r, t, m.mv, m.g * (m.kw || 0), m.s * (m.ks || 0), 0, e); };
    m.neutral = function () { a(m.r, 0.7, 0, 0, 0, 0, E); };
  }
  function scaleOf(m) { m.E.root.updateWorldMatrix(true, false); return m.sc = V1.setFromMatrixScale(m.E.root.matrixWorld).x; }
  function rotY(m) { return m.S.h.object3D.rotation.y; }
  function heroYaw(m, d) { return wrap(Math.atan2(-Math.sqrt(max(0.05, d * d - HERO_Z * HERO_Z)), HERO_Z) - rotY(m)); }
  function wayYaw(m) { var S = m.S; return S.fig.walk || !S.walking ? wrap(-PI / 2 - rotY(m)) : wrap(Math.atan2(S.dirX, S.dirZ) - rotY(m)); }
  function outside(m) { return min(3.7, 1.8 + 1.35 * min(1.1, m.R) + max(0, m.H - 1) * 1.1) + min(2, max(0, m.H - 2) * 7); }   // (from there the foe is outside a 16:9 picture)
  // the walk-in: an even pace, then slower; c: the share of the time at the even pace
  function prof(u, c) { u = clamp(u, 0, 1); var v = 2 / (1 + c); return u < c ? v * u : 1 - v * (1 - u) * (1 - u) / (2 * (1 - c)); }
  function way(m, u, dur) { if (u < m.u - 0.3 || m.u >= 1 && u < 0.7) m.fresh = true; m.u = u; m.wt = u * dur; m.dur = dur; m.left = m.W * (1 - prof(u, m.pc || 0.62)); return m.left; }
  // the blows in a mixed order, each once before any comes again, never the same twice running
  function deal(m, n) {
    if (!m.bag) { m.bag = []; m.last = -1; } if (!m.bag.length) for (var i = 0; i < n; i++) m.bag.push(i);
    var k = Math.floor(Math.random() * m.bag.length); if (m.bag[k] === m.last && m.bag.length > 1) k = (k + 1) % m.bag.length; return m.last = m.bag.splice(k, 1)[0];
  }
  function begin(S, dist, tune) {
    var m = S.my, L = m.blows, i = deal(m, L.length), B = L[i];
    m.side = -m.side; m.dist = dist; m.aim = heroYaw(m, dist);
    var b = { row: B, t: 0, side: B.side || m.side, k: 1 }; b.hit = clamp((B.hit || 0.36) + 0.17 * m.heavy, 0.3, 0.55); b.dur = b.hit + (B.dur || 0.55) + 0.25 * m.heavy; if (tune) tune(m, b); m.blow = b;
    return b.hit;
  }
  function react(S, kind, at, k) {
    var m = S.my; if (kind === 'miss') return true;
    var h = m.hurt[m.hn = 1 - m.hn], a = (0.4 + 0.6 * clamp(k, 0, 1)) * (kind === 'crit' ? 1.35 : kind === 'stagger' ? 1.6 : kind === 'block' ? 0.4 : 1) * (1 - 0.6 * m.heavy) * (S.walking ? 0.3 : 1);
    h.q = min(1.8, a * 1.35); h.t = -max(0, at || 0); h.s = Math.random() < 0.5 ? -1 : 1; return true;
  }
  function tick(S, m, dt) {
    var b = m.blow, i, o = m.o; m.t += dt; if (!S.walking) { m.left = go(m.left, 0, dt, 12); if (m.wt < 99) m.wt += dt; m.u = 1; }
    m.wk = clamp(m.wk + (S.walking ? dt : -dt) / 0.3, 0, 1); if (!m.fixT) { m.fixT = 1; scaleOf(m); }
    m.g = m.s = 0; o.adv = o.up = o.side = o.yaw = o.pit = o.rol = 0;
    if (b) {
      b.t += dt; if (b.t > b.dur || S.walking) { b = m.blow = null; }
      else { var tg = b.hit * 0.6, u = (b.t - tg) / (b.hit - tg); m.g = b.t < tg ? sm(b.t / tg) : 1 - sm(u * 1.05); m.s = b.t < tg ? 0 : b.t < b.hit ? Math.pow(u, 1.9) : 1 - sm((b.t - b.hit - 0.07) / (b.dur - b.hit - 0.07)); }
    }
    m.f = 0; for (i = 0; i < 2; i++) { var h = m.hurt[i]; h.t += dt; if (h.t > 0 && h.t < 0.85 && h.q) { var q = h.q * (h.t < 0.06 ? sm(h.t / 0.06) : Math.exp(-(h.t - 0.06) * 4.5)) * (1 - sm((h.t - 0.5) / 0.35)); if (q > m.f) { m.f = q; m.fs = h.s; } } }
    // (what DC3D does to the whole figure at a hurt, a step back of up to 25 cm at once, a giant too)
    m.E.holder.position.x = m.E.holder.position.z = 0;
  }
  function busy(S) { var b = S.my.blow; return b ? max(0, b.dur - b.t - 0.1) : 0; }
  // it dies: DC3D's fall starts where a lunge had carried it, not back where it stood (m.sx, m.sz: how far it is off its place, in the figure's frame)
  function drop(S) { var m = S.my, p = S.h.object3D.position, y = rotY(m), c = cos(y), s = sin(y), x = m.sx || 0, z = m.sz || 0; p.x += c * x + s * z; p.z += -s * x + c * z; }
  // the whole figure moved and turned as one about a point `py` over the floor (DC3D's root node: what floats or hops)
  function whole(m, py) {
    var o = m.o, R = m.E.root, y = o.yaw, a = m.aim; E1.set(o.pit, y, o.rol); R.quaternion.setFromEuler(E1);
    m.sx = sin(a) * o.adv + cos(a) * o.side; m.sz = cos(a) * o.adv - sin(a) * o.side; V1.set(0, py, 0).applyQuaternion(R.quaternion); R.position.set(m.sx - V1.x, py + o.up - V1.y, m.sz - V1.z);
  }
  function info(S) { var m = S.my; return { blow: m.blow ? m.blow.row.n : null, t: m.blow ? m.blow.t : 0, g: m.g, s: m.s, f: m.f, left: m.left, feet: m.legs ? m.legs.map(function (l) { return [l.x, l.z, l.u, l.w]; }) : undefined }; }

  // ============================================================ crawlers
  // reach / len: a step's length (of the legs' spread), duty: the share of a step a foot is down, lift: how high it is raised (of the spread), low: the body lower while it walks, turn: how far it turns along its way (1: all of it;
  // the crab walks sideways), head: how far its mouth or claws are before its middle (of its radius), far: the longest lunge (of its radius)
  var CRAWL = {
    spider: { len: 0.85, duty: 0.6, lift: 0.2, low: 0.05, turn: 0.9, head: 0.62, far: 1.1, blows: [
      // reared up on the hind legs, then down on him with the fangs
      { n: 'fang', hit: 0.36, dur: 0.6, f: function (m, g, s, b, o) { o.adv = -0.13 * m.R * g + b.reach * s; o.up = m.R * (0.2 * g + 0.04 * s); o.pit = -0.5 * g + 0.2 * s; paws(m, g, s, 0.95, 1.05, 0.5); m.abd = 0.25 * g; } },
      // both front legs stab, one after the other
      { n: 'stab', hit: 0.32, dur: 0.66, f: function (m, g, s, b, o) { var s2 = stab(b, 0.17), i = b.side > 0 ? 1 : 0; o.adv = -0.06 * m.R * g + b.reach * 0.85 * max(s, s2); o.up = m.R * 0.1 * g; o.pit = -0.3 * g - 0.12 * max(s, s2); o.yaw = b.side * 0.16 * (s2 - s);
        leg(m, i, max(g, s), lerp(0.85, 1.35, s), lerp(1.0, 0.45, s), 0.3); leg(m, 1 - i, max(g, max(s, s2)), lerp(0.75, 1.35, s2), lerp(1.05, 0.45, s2), 0.3); } },
      // crouched, then a leap with all its feet off the ground
      { n: 'pounce', hit: 0.4, dur: 0.62, f: function (m, g, s, b, o) { var air = b.t > b.hit * 0.6 && b.t < b.hit ? sin(PI * (b.t - b.hit * 0.6) / (b.hit * 0.4)) : 0; o.adv = -0.16 * m.R * g + b.reach * 1.1 * s; o.up = m.R * (-0.12 * g + 0.42 * air); o.pit = 0.12 * g - 0.4 * air + 0.15 * s; m.fly = air; paws(m, 0.8 * air, s * (1 - air) * 0.6, 0.9, 0.7, 0.5); } }] },
    scorpion: { len: 0.7, duty: 0.62, lift: 0.14, low: 0.03, turn: 0.9, head: 0.85, far: 0.62, blows: [
      { n: 'sting', hit: 0.4, dur: 0.62, f: function (m, g, s, b, o) { o.adv = -0.06 * m.R * g + b.reach * s; o.up = m.R * (0.03 * g - 0.02 * s); o.pit = 0.05 * g + 0.2 * s; m.tail = [g, s, 0]; m.claw(b.side > 0 ? 1 : 0, 0.5 * max(g, s), 0.6, 0); m.claw(b.side > 0 ? 0 : 1, 0.5 * max(g, s), 0.6, 0); } },
      { n: 'claw', hit: 0.34, dur: 0.6, f: function (m, g, s, b, o) { var i = b.side > 0 ? 1 : 0; o.adv = -0.05 * m.R * g + b.reach * s; o.yaw = b.side * (0.22 * g - 0.3 * s); m.claw(i, s, 1 - pinch(b), g); m.claw(1 - i, -0.2 * s, 0.4, 0.3 * g); m.tail = [0.4 * g, 0, 0.25 * b.side * s]; } },
      { n: 'grab', hit: 0.36, dur: 0.7, f: function (m, g, s, b, o) { o.adv = b.reach * s - 0.05 * m.R * g; o.pit = -0.06 * g; var p = 1 - pinch(b); m.claw(0, s, p, g); m.claw(1, s, p, g); m.tail = [0.7 * max(g, s), 0, 0]; } }] },
    crab: { len: 0.32, duty: 0.55, lift: 0.14, low: 0.03, tuck: 0.12, turn: 0, across: 0.95, head: 0.62, far: 0.8, blows: [
      { n: 'jab', hit: 0.32, dur: 0.55, f: function (m, g, s, b, o) { var i = b.side > 0 ? 1 : 0; o.adv = -0.05 * m.R * g + b.reach * s; o.yaw = b.side * (0.25 * g - 0.38 * s); m.claw(i, s, 1 - pinch(b), g); m.claw(1 - i, -0.1 * s, 0.3, 0.2 * g); } },
      { n: 'crush', hit: 0.44, dur: 0.62, f: function (m, g, s, b, o) { o.adv = -0.05 * m.R * g + b.reach * s; o.up = m.R * (0.1 * g - 0.04 * s); o.pit = -0.26 * g + 0.14 * s; m.claw(0, 0.7 * s, 1 - s, g, 1); m.claw(1, 0.7 * s, 1 - s, g, 1); } },
      { n: 'sweep', hit: 0.36, dur: 0.6, f: function (m, g, s, b, o) { var i = b.side > 0 ? 1 : 0; o.adv = b.reach * 0.9 * s; o.side = b.side * m.R * (0.12 * g - 0.1 * s); o.yaw = b.side * (0.5 * g - 0.5 * s); o.rol = b.side * 0.06 * g; m.claw(i, 0.8 * s, 0.8 - 0.8 * pinch(b), 0.6 * g); m.claw(1 - i, 0.3 * s, 0.5, 0); } }] },
    beetle: { len: 0.8, duty: 0.58, lift: 0.14, low: 0, turn: 0.95, head: 0.85, far: 3.4, blows: [
      { n: 'ram', hit: 0.34, dur: 0.6, f: function (m, g, s, b, o) { o.adv = -0.22 * m.R * g + b.reach * 1.05 * s; o.pit = 0.12 * g - 0.16 * s; o.up = m.R * (-0.05 * g + 0.05 * s); } },
      { n: 'bite', hit: 0.32, dur: 0.6, f: function (m, g, s, b, o) { o.adv = -0.1 * m.R * g + b.reach * s; o.up = m.R * 0.12 * g; o.pit = -0.28 * g + 0.1 * s; o.yaw = b.side * 0.3 * (s > 0 && b.t > b.hit ? sin((b.t - b.hit) * 22) * s : 0); o.rol = o.yaw * 0.5; } },
      { n: 'heave', hit: 0.38, dur: 0.62, f: function (m, g, s, b, o) { o.adv = b.reach * 0.95 * s; o.pit = 0.2 * g - 0.36 * s; o.up = m.R * (-0.04 * g + 0.3 * s); paws(m, 0, 0.8 * s, 1, 0.9, 0.6); } }] }
  };
  function stab(b, late) { var t = b.t - late, tg = b.hit * 0.6; return t < tg ? 0 : t < b.hit ? Math.pow((t - tg) / (b.hit - tg), 1.9) : 1 - sm((t - b.hit - 0.05) / (b.dur - late - b.hit - 0.05)); }
  function pinch(b) { return b.t < b.hit * 0.85 ? 0 : b.t < b.hit + 0.04 ? sm((b.t - b.hit * 0.85) / (b.hit * 0.15 + 0.04)) : 1 - sm((b.t - b.hit - 0.3) / 0.3); }
  // a leg held in the air: w how much, fwd and up from the body's middle in the legs' spread, wide from the middle line
  function leg(m, i, w, fwd, up, wide) { var l = m.legs[i]; if (!l) return; l.w = clamp(w, 0, 1); l.af = fwd; l.ah = up; l.as = wide; }
  // the two front pairs reared (g) and brought down before it (s)
  function paws(m, g, s, fwd, up, wide) { for (var i = 0; i < 4; i++) leg(m, i, max(g, s * 0.8), lerp(fwd, fwd + 0.25, s) - (i > 1 ? 0.3 : 0), lerp(up, 0.1, s) - (i > 1 ? 0.25 : 0), wide + (i > 1 ? 0.35 : 0)); }

  function crawlSort(r) { return r.mobkArach ? CRAWL[r.arKind] ? r.arKind : 'spider' : 'beetle'; }
  // where a leg really ends: the lowest point of the skin its last joint carries, as the figure stands (the model's own mark for it can be some way off: the foot then turned about a point beside it and slid)
  function ends(obj, legs) {
    var out = legs.map(function () { return null; }); obj.traverse(function (o) {
      if (!o.isSkinnedMesh || !o.skeleton) return; o.skeleton.update();
      var own = o.skeleton.bones.map(function (q) { for (; q && q !== obj; q = q.parent) for (var i = 0; i < legs.length; i++) if (legs[i].kn === q) return i; return -1; }), I = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight, n = I.count, i, k, w, at;
      for (i = 0; i < n; i++) { at = -1; w = 0; for (k = 0; k < 4; k++) { var g = W.getComponent(i, k), t = own[I.getComponent(i, k)]; if (g > 0 && t >= 0 && (at < 0 || at === t)) { at = t; w += g; } } if (w < 0.9) continue; o.getVertexPosition(i, V1); o.localToWorld(V1); if (!out[at] || V1.y < out[at].y) out[at] = V1.clone(); }
    }); return out;
  }
  F.add('crawler', {
    feet: function () { return true; },
    is: function (r) { return !!(r.body && r.legs && r.legs.length >= 6 && r.legs[0].kn && (r.mobkArach || r.beetle)); },
    joints: function (r, fig) {
      var L = [fig.h.e.holder, r.body, r.ab]; r.legs.forEach(function (l) { L.push(l.hip, l.up || l.fe || l.me, l.kn); });
      (r.claws || []).forEach(function (c) { L.push(c.g, c.gr, c.f1, c.f2); }); (r.tail || []).forEach(function (j) { L.push(j); }); (r.mand || []).forEach(function (q) { L.push(q.g); }); (r.ant || []).forEach(function (q) { L.push(q.g); }); return L;
    },
    begin: function (S) {
      var K = CRAWL[crawlSort(S.rig)], m = base(S, K.blows), r = S.rig, obj = S.h.object3D; m.K = K; m.kw = m.ks = r.beetle ? 1 : 0;
      m.neutral(); obj.updateMatrixWorld(true); scaleOf(m); m.fixT = 1; m.W = outside(m); m.pc = 0.68 - 0.1 * m.heavy;
      m.hub = r.legs[0].hip.parent; m.bp = r.body.position.clone(); m.inv = new T.Matrix4(); m.bh = r.body.getWorldPosition(new T.Vector3()).y;
      var E = ends(obj, r.legs), P = new T.Matrix4().copy(m.hub.matrixWorld).invert(), oi = new T.Matrix4().copy(obj.matrixWorld).invert(), n = r.legs.length; m.spread = 0;
      m.legs = r.legs.map(function (L, i) {
        var a = L.hip, b = L.up || L.fe || L.me, c = L.kn, tip = new T.Vector3(), q = new T.Quaternion();
        if (L.tipG) L.tipG.getWorldPosition(tip); else { var lo = 1e9; c.traverse(function (x) { x.getWorldPosition(V1); if (V1.y < lo) { lo = V1.y; tip.copy(V1); } }); }
        if (E[i] && E[i].distanceTo(tip) < 0.3 * m.R + 0.1) tip.copy(E[i]);
        var rel = function (x, par) { x.parent.getWorldQuaternion(Q1); par.getWorldQuaternion(q).invert(); return new T.Quaternion().copy(q).multiply(Q1); }, hm = tip.clone().applyMatrix4(oi), hipO = a.getWorldPosition(new T.Vector3()).applyMatrix4(oi);
        var l = { i: i, a: a, b: b, c: c, s: L.s, q1: a.quaternion.clone(), q2: b.quaternion.clone(), q3: c.quaternion.clone(), p1: a.position.clone(), p12: a.worldToLocal(b.getWorldPosition(new T.Vector3())), r12: rel(b, a),
          p23: b.worldToLocal(c.getWorldPosition(new T.Vector3())), r23: rel(c, b), tip: c.worldToLocal(tip.clone()), d: [0, 0, 0], hx: hm.x, hz: hm.z, hy: E[i] ? 0 : max(0, hm.y), x: 0, z: 0, u: -1, fx: 0, fz: 0, w: 0, af: 1, ah: 1, as: 0.3, wx: 0,
          ph: ((i >> 1) + (i & 1)) % 2 * 0.5 + (i >> 1) * 0.045 + (i & 1) * 0.02, grp: ((i >> 1) + (i & 1)) % 2, fz2: 0, fx2: 0 };
        l.y0 = hm.y; l.mark = E[i] ? 1 : 0; l.len = l.p12.length() + l.p23.length() + l.tip.length(); l.out = Math.hypot(hm.x - hipO.x, hm.z - hipO.z); m.spread += Math.hypot(hm.x, hm.z) / n; return l;
      });
      m.sink = 0; m.legs.forEach(function (l) { if (l.mark) m.sink += max(0, l.y0) / n; });   // (feet the model holds over the ground are set on it, the body comes down with them)
      m.stride = K.len * m.spread; m.fresh = true; m.dx = m.dz = m.tx = m.tz = 0; m.nd = 1 + Math.random() * 2; m.nf = 0.6 + Math.random() * 2; m.wave = -1; m.wl = 0; m.yw = 0; m.k1 = [0, 0, 0]; m.tail = [0, 0, 0];
      m.r.claws && (m.cl = [{}, {}]); m.claw = function (i, out, open, back, over) { var c = m.cl && m.cl[i]; if (c) { c.out = out; c.open = open; c.back = back || 0; c.over = over || 0; } };
    },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { b.reach = clamp(d - 0.2 - m.K.head * m.R, 0.05, m.K.far * m.R + 0.1); }); },
    busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) {
      var m = S.my, K = m.K, o = m.o, r = m.r, obj = S.h.object3D, i, l, b, t = m.t + m.ph, R = m.R, sp = m.spread;
      tick(S, m, dt); b = m.blow; m.fly = 0; m.abd = 0; m.tail[0] = m.tail[1] = m.tail[2] = 0; for (i = 0; i < m.legs.length; i++) { m.legs[i].w0 = m.legs[i].w; m.legs[i].w = 0; } if (m.cl) { m.claw(0, 0, -1, 0); m.claw(1, 0, -1, 0); }
      var idle = (1 - m.wk) * (1 - max(m.g, m.s));
      if (b) b.row.f(m, m.g, m.s, b, o); else if (m.f < 0.05 && idle > 0.9) fidget(m, dt);
      if (!b && m.wave >= 0) { m.wt2 += dt; var wv = sin(PI * clamp(m.wt2 / m.wl, 0, 1)); if (m.wt2 > m.wl) m.wave = -1; else leg(m, m.wave, sm(wv * 1.6), 0.95 + 0.12 * sin(t * 9), 0.55 + 0.12 * sin(t * 7), 0.42); }
      // where the body is: the lunge toward the hero, a small shifting about, the flinch away from him
      var f = m.f, lean = 0.3 * R * (1 - 0.5 * m.heavy), aim = m.aim, wy = wayYaw(m), walkT = 1; if (S.fig.walk) walkT = 1 - (K.across ? sm((m.u - 0.45) / 0.5) : sm((m.u - 0.7) / 0.27));
      var tw = S.walking ? K.across ? (PI / 2 + wy) * K.across * walkT : wy * K.turn * walkT : 0; m.yw = m.fresh ? tw : go(m.yw, tw, dt, 9);
      m.dx = go(m.dx, m.tx * idle, dt, 3); m.dz = go(m.dz, m.tz * idle, dt, 3);
      var adv = o.adv - lean * f, br = sin(t * 1.9), ox = sin(aim) * adv + cos(aim) * (o.side + 0.1 * R * f * m.fs) + m.dx + 0.018 * R * sin(t * 1.1) * idle, oz = cos(aim) * adv - sin(aim) * (o.side + 0.1 * R * f * m.fs) + m.dz + 0.018 * R * cos(t * 0.83) * idle; m.sx = ox; m.sz = oz;
      var ph = (S.fig.walk ? m.W - m.left : S.gone) / m.stride, stp = m.wk * min(1, S.speed / 0.4), yaw = m.yw + o.yaw + aim * 0.8 * max(m.g, m.s) + idle * 0.13 * sin(t * 0.6) + 0.16 * f * m.fs;
      var oy = o.up - m.sink - 0.1 * m.bh * f - K.low * sp * m.wk + 0.012 * sp * br * idle + 0.02 * sp * sin(ph * 2 * TAU) * stp;
      E1.set(o.pit - 0.2 * f * (1 - 0.6 * m.heavy) + 0.02 * sin(ph * 2 * TAU + 1) * stp + 0.012 * br * idle, yaw, o.rol + 0.12 * f * m.fs * (1 - 0.6 * m.heavy) + 0.03 * sin(ph * TAU) * stp);
      r.body.quaternion.setFromEuler(E1); r.body.position.set(m.bp.x + ox / m.sc, m.bp.y + oy / m.sc, m.bp.z + oz / m.sc);
      // the feet: in their prints while they are down, over to the next in the swing
      var cy = cos(yaw), sy = sin(yaw), ry = rotY(m), cr = cos(ry), sr = sin(ry), X = obj.position.x, Z = obj.position.z, G = K.duty * m.stride * 0.5, dirX = S.fig.walk ? -1 : S.dirX, dirZ = S.fig.walk ? 0 : S.dirZ, left = S.fig.walk ? m.left : 9, fast = max(m.g, m.s) > 0.02 || m.f > 0.15, grp = -1, n = m.legs.length;
      for (i = 0; i < n; i++) if (m.legs[i].u >= 0) grp = m.legs[i].grp;
      var walking = S.walking && (left > 0.02 || !S.fig.walk);
      for (i = 0; i < n; i++) {
        l = m.legs[i]; var in1 = 1 - (K.tuck || 0) * m.wk, qx = l.hx * in1 + (idle ? l.fx2 : 0), qz = l.hz * in1 + (idle ? l.fz2 : 0), ax = cy * qx + sy * qz + ox, az = -sy * qx + cy * qz + oz, hx = X + cr * ax + sr * az, hz = Z - sr * ax + cr * az, lift = 0, px, pz, c, lead;
        var far = Math.hypot(l.x - hx, l.z - hz);
        if (walking) {
          c = frac(ph + l.ph); if (m.fresh || far > sp * 1.6) { lead = G - min(c, K.duty) * m.stride; l.x = hx + dirX * lead; l.z = hz + dirZ * lead; l.u = -1; if (c > K.duty) { l.fx = hx - dirX * G; l.fz = hz - dirZ * G; l.u = 0; } }
          if (c < K.duty) { if (l.u >= 0) { l.u = -1; S.foot(); } px = l.x; pz = l.z; }
          else { if (l.u < 0) { l.fx = l.x; l.fz = l.z; } l.u = max(0, (c - K.duty) / (1 - K.duty)); lead = min(left, (1 - c) * m.stride + G); l.x = hx + dirX * lead; l.z = hz + dirZ * lead; }
        } else {
          if (l.u < 0 && l.w0 > 0.35 && l.w <= 0.35) { l.u = 0.55; l.fx = l.ex; l.fz = l.ez; }   // (out of the air: down to its place)
          if (l.u < 0 && l.w < 0.3 && far > sp * (fast ? 0.16 : 0.09) && (grp < 0 || grp === l.grp || far > sp * 0.55)) { l.u = 0; l.fx = l.x; l.fz = l.z; grp = l.grp; }
          if (l.u >= 0) { l.u += dt / (fast ? 0.1 + 0.07 * m.heavy : 0.17 + 0.1 * m.heavy); l.x = hx; l.z = hz; if (l.u >= 1) { l.u = -1; if (!fast) S.foot(); } }
        }
        px = l.x; pz = l.z; if (l.u >= 0) { var e = sm(l.u); px = lerp(l.fx, l.x, e); pz = lerp(l.fz, l.z, e); lift = sin(PI * Math.pow(l.u, 0.8)) * K.lift * sp * (fast ? 0.7 : 1); }
        V1.set(px, l.hy + lift, pz);
        if (l.w > 0 || m.fly > 0) {
          var w = l.w, bx = X + cr * ox + sr * oz, bz = Z - sr * ox + cr * oz, ty = ry + yaw, fx = sin(ty), fz = cos(ty), sd = l.s * l.as * sp, fd = l.af * sp;
          if (w > 0) { V2.set(bx + fx * fd + fz * sd, l.ah * sp, bz + fz * fd - fx * sd); V1.lerp(V2, sm(w)); }
          if (m.fly > 0) { V2.set(hx + dirX * 0, l.hy + o.up * 0.9, hz); V1.lerp(V2, m.fly * (1 - w)); l.x = hx; l.z = hz; l.u = -1; }
        }
        l.ex = V1.x; l.ez = V1.z; l.wx = V1.x; l.wy = V1.y; l.wz = V1.z;
      }
      m.fresh = false;
      m.hub.updateWorldMatrix(true, false); m.inv.copy(m.hub.matrixWorld).invert();
      for (i = 0; i < n; i++) { l = m.legs[i]; V3.set(l.wx, l.wy, l.wz).applyMatrix4(m.inv); solve(l, V3, dt); }
      parts(m, t, idle, ph, stp);
    }
  });
  // now and then a foot set anew, a front leg lifted and felt about with, the body moved a little to a side
  function fidget(m, dt) {
    if ((m.nd -= dt) < 0) { m.nd = 1.2 + Math.random() * 2.2; var a = Math.random() * TAU, q = (m.r.arKind === 'crab' ? 0.3 : 0.24) * m.R * Math.random(); m.tx = cos(a) * q * (m.r.arKind === 'crab' ? 1.5 : 1); m.tz = sin(a) * q * 0.6; }
    if ((m.nf -= dt) < 0) { m.nf = 0.4 + Math.random() * 1.1; var l = m.legs[Math.floor(Math.random() * m.legs.length)]; l.fx2 = (Math.random() - 0.5) * 0.2 * m.spread; l.fz2 = (Math.random() - 0.5) * 0.24 * m.spread; if (m.wave < 0 && m.r.arKind !== 'crab' && Math.random() < 0.4) { m.wave = Math.random() < 0.5 ? 0 : 1; m.wt2 = 0; m.wl = 0.7 + Math.random() * 0.6; } }
  }
  function add(o, x, y, z) { E1.set(x, y, z); o.quaternion.multiply(Q1.setFromEuler(E1)); }
  function parts(m, t, idle, ph, stp) {
    var r = m.r, i, c, f = m.f;
    if (r.ab) { add(r.ab, m.abd + 0.09 * sin(t * 1.9) + 0.03 * sin(ph * 2 * TAU) * stp - 0.2 * f, 0.09 * sin(t * 0.7) + 0.05 * sin(ph * TAU) * stp, 0); var p = 1 + 0.012 * sin(t * 1.9 + 0.6); r.ab.scale.set(p, p, 1); }
    if (r.tail && r.arKind === 'scorpion') { var g = m.tail[0], s = m.tail[1], n = r.tail.length;
      for (i = 0; i < n; i++) { var up = i / (n - 1), sway = 0.08 * sin(t * 1.25 - i * 0.5) * (0.4 + idle) + 0.03 * sin(ph * TAU - i * 0.4) * stp;
        add(r.tail[i], STING_G[i] * g + STING_S[i] * s + 0.06 * sin(t * 0.9 - i * 0.6) - 0.1 * f * (1 - up), (m.tail[2] * 0.3 + sway) * (i < 3 ? 1 : 0.3), 0); } }
    if (m.cl) for (i = 0; i < 2; i++) { var W = r.claws[i], q = m.cl[i], crab = !!W.pinch, open = q.open >= 0 ? q.open : 0.35 + 0.35 * max(0, sin(t * 1.3 + i * 2.1)) * max(0.2, sin(t * 0.37 + i)), out = q.out, back = q.back, o2 = q.over;
      if (crab) { add(W.g, -0.75 * back * (o2 ? 1.25 : 0.6) + out * (o2 ? 0.45 : 0.18) + 0.06 * sin(t * 1.1 + i * 1.7) * idle - 0.25 * f, -W.s * (0.45 * out - 0.3 * back), 0); add(W.f2, 0, W.s * (0.55 * out - 0.3 * back), 0); W.f1.rotation.x = -0.6 * open; }
      else { add(W.g, -0.35 * back - 0.12 * out + 0.05 * sin(t * 1.1 + i * 1.7) * idle - 0.25 * f, W.s * (0.32 * back - 0.3 * out), 0); add(W.f2, 0, W.s * (0.5 * out - 0.35 * back), 0); W.f1.rotation.y = W.s * 0.6 * open; } }
    if (r.mand) for (i = 0; i < r.mand.length; i++) add(r.mand[i].g, 0, r.mand[i].s * (0.08 * max(0, sin(t * 3.1)) * idle), 0);
    if (r.ant) for (i = 0; i < r.ant.length; i++) { c = r.ant[i]; add(c.g, 0.16 * sin(t * 3.3 + i * 1.9) * (0.3 + idle) - 0.35 * f, c.s * 0.14 * sin(t * 2.1 + i * 2.7), 0); }
  }
  var STING_G = [-0.28, -0.12, 0.06, 0.1, 0.12, 0.1], STING_S = [1.15, 0.6, -0.15, -0.5, -0.6, -0.4];

  // a leg of three hinges (hip about the upright, thigh and shin in the leg's plane) brought to a point in the hub's frame: damped least squares from where it was
  var A = null, B, C, p2, p3, tp, a1, a2, a3, er, YA, ZA;
  function solve(l, to) {
    if (!A) { A = new T.Quaternion(); B = new T.Quaternion(); C = new T.Quaternion(); p2 = new T.Vector3(); p3 = new T.Vector3(); tp = new T.Vector3(); a1 = new T.Vector3(); a2 = new T.Vector3(); a3 = new T.Vector3(); er = new T.Vector3(); YA = new T.Vector3(0, 1, 0); ZA = new T.Vector3(0, 0, 1); }
    V2.subVectors(to, l.p1); var L = V2.length(), most = l.len * 0.985; if (L > most) to.copy(l.p1).addScaledVector(V2, most / L);
    var d = l.d, lam = l.len * l.len * 0.0025, it; d[0] *= 0.8; d[1] *= 0.8; d[2] *= 0.8;   // (each time from nearer its own stance: the knee stays up)
    for (it = 0; it < 24; it++) {
      A.copy(l.q1).multiply(Q1.setFromAxisAngle(YA, d[0])); p2.copy(l.p12).applyQuaternion(A).add(l.p1);
      B.copy(A).multiply(l.r12).multiply(l.q2); a2.copy(ZA).applyQuaternion(B); B.multiply(Q1.setFromAxisAngle(ZA, d[1])); p3.copy(l.p23).applyQuaternion(B).add(p2);
      C.copy(B).multiply(l.r23).multiply(l.q3); a3.copy(ZA).applyQuaternion(C); C.multiply(Q1.setFromAxisAngle(ZA, d[2])); tp.copy(l.tip).applyQuaternion(C).add(p3);
      er.subVectors(to, tp); if (er.lengthSq() < l.len * l.len * 4e-6) break;
      a1.copy(YA).applyQuaternion(l.q1); V2.subVectors(tp, l.p1); a1.cross(V2); V2.subVectors(tp, p2); a2.cross(V2); V2.subVectors(tp, p3); a3.cross(V2);
      // (J Jt + lam) x = er, then d += Jt x
      var m00 = a1.x * a1.x + a2.x * a2.x + a3.x * a3.x + lam, m01 = a1.x * a1.y + a2.x * a2.y + a3.x * a3.y, m02 = a1.x * a1.z + a2.x * a2.z + a3.x * a3.z, m11 = a1.y * a1.y + a2.y * a2.y + a3.y * a3.y + lam, m12 = a1.y * a1.z + a2.y * a2.z + a3.y * a3.z, m22 = a1.z * a1.z + a2.z * a2.z + a3.z * a3.z + lam;
      var c00 = m11 * m22 - m12 * m12, c01 = m02 * m12 - m01 * m22, c02 = m01 * m12 - m02 * m11, det = m00 * c00 + m01 * c01 + m02 * c02; if (!(abs(det) > 1e-18)) break;
      var x = (c00 * er.x + c01 * er.y + c02 * er.z) / det, y = (c01 * er.x + (m00 * m22 - m02 * m02) * er.y + (m01 * m02 - m00 * m12) * er.z) / det, z = (c02 * er.x + (m01 * m02 - m00 * m12) * er.y + (m00 * m11 - m01 * m01) * er.z) / det;
      d[0] = clamp(d[0] + clamp(a1.x * x + a1.y * y + a1.z * z, -0.5, 0.5), -1.35, 1.35); d[1] = clamp(d[1] + clamp(a2.x * x + a2.y * y + a2.z * z, -0.5, 0.5), -1.3, 1.3); d[2] = clamp(d[2] + clamp(a3.x * x + a3.y * y + a3.z * z, -0.5, 0.5), -1.5, 1.5);
    }
    l.a.quaternion.copy(l.q1).multiply(Q1.setFromAxisAngle(YA, d[0])); l.b.quaternion.copy(l.q2).multiply(Q1.setFromAxisAngle(ZA, d[1])); l.c.quaternion.copy(l.q3).multiply(Q1.setFromAxisAngle(ZA, d[2]));
  }

  // ============================================================ serpents
  // The body is a line of 63 points in the figure's own frame (DC3D lays the hide on it). What lies on the ground lies on the track: a table of the way from its last place backward (coil, then the S of the crawl), read from the neck's
  // place on it, so the whole length passes over the same ground. The fore-body is a chain of even length given by its angles: a* degrees up from the way it looks, at six places from its foot to the head.
  // fore: its share of the length, turns / r0 / r1 the coil (of DC3D's units: a snake is about 1.4 long), wav, wl the crawl's S (radians, length)
  var SNAKE = { fore: 0.36, turns: 1, r0: 0.105, r1: 0.19, wav: 0.72, wl: 0.46, low: [0, 10, 14, 10, 4, 0], idle: [0, 72, 108, 84, 22, -8], gather: [0, 78, 138, 128, 30, 0], hurt: [0, 6, 14, 26, 30, 24], blows: [
    { n: 'bite', hit: 0.36, dur: 0.62, to: [0, 46, 40, 22, 6, -10] },
    { n: 'snap', hit: 0.34, dur: 0.62, to: [0, 52, 38, 18, 2, -6], from: 0.85, past: 0.4 },
    { n: 'high', hit: 0.4, dur: 0.64, to: [0, 66, 52, 12, -22, -38], g2: [0, 84, 122, 104, 40, 14] }] };
  var SERP = {
    snake: SNAKE,
    asp: with_(SNAKE, { fore: 0.4, idle: [0, 74, 104, 82, 34, 6] }),
    fwyrm: with_(SNAKE, { blows: [{ n: 'bite', hit: 0.36, dur: 0.66, to: [0, 46, 40, 14, -8, -14] }, { n: 'snap', hit: 0.36, dur: 0.66, to: [0, 50, 36, 10, -6, -8], from: 0.7, past: 0.4 }, { n: 'high', hit: 0.4, dur: 0.66, to: [0, 62, 50, 14, -16, -14], g2: [0, 76, 116, 96, 36, 12] }], jaw: 0.7, turns: 0, wav: 1.05, drop: 0.075, thick: 0.15, fore: 0.42, idle: [0, 58, 84, 62, 14, -6], gather: [0, 66, 108, 92, 24, 0], wl: 0.75 }),
    remorhaz: { fore: 0.36, turns: 0, r0: 0.2, r1: 0.2, wav: 0.42, wl: 0.5, ripple: 0.006, low: [0, 14, 20, 12, 2, -4], idle: [0, 34, 52, 40, 12, -8], gather: [0, 52, 88, 78, 26, 0], hurt: [0, 8, 14, 20, 20, 10], blows: [
      { n: 'bite', hit: 0.34, dur: 0.6, to: [0, 18, 20, 10, 0, -8] }, { n: 'crash', hit: 0.42, dur: 0.66, to: [0, 34, 24, -4, -24, -34], g2: [0, 70, 98, 88, 44, 12] }, { n: 'snap', hit: 0.33, dur: 0.6, to: [0, 20, 18, 6, 0, -4], from: 0.8, past: 0.35 }] },
    worm: { fore: 1, deep: 1, low: [84, 48, 6, -38, -66, -78], idle: [90, 96, 84, 58, 22, 2], gather: [90, 108, 112, 88, 48, 16], hurt: [0, 4, 10, 16, 18, 12], blows: [
      { n: 'lunge', hit: 0.4, dur: 0.75, to: [90, 62, 34, 6, -14, -24] }, { n: 'swallow', hit: 0.46, dur: 0.8, to: [90, 80, 52, 6, -40, -62], g2: [90, 98, 92, 82, 66, 48] }, { n: 'swing', hit: 0.42, dur: 0.75, to: [90, 66, 38, 14, 0, -10], from: 1.1, past: 0.6 }] }
  };
  function with_(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  function serpSort(r) { return SERP[r.mobkSerp] || (r.deep || r.kind === 'worm' ? SERP.worm : r.kind === 'centipede' ? SERP.remorhaz : r.kind === 'snake' ? SERP.snake : null); }
  function knot(a, s) { var f = clamp(s, 0, 1) * 5, i = min(4, Math.floor(f)), u = f - i, p0 = a[max(0, i - 1)], p1 = a[i], p22 = a[i + 1], p33 = a[min(5, i + 2)]; return 0.5 * (2 * p1 + (p22 - p0) * u + (2 * p0 - 5 * p1 + 4 * p22 - p33) * u * u + (3 * p1 - p0 - 3 * p22 + p33) * u * u * u); }
  var NP = 63, NG = 37, DS = 0.012;
  F.add('serpent', {
    is: function (r) { return !!(r.serpent && r.mobkSerp && r.spine && r.sb && serpSort(r)); },
    joints: function (r, fig) { return [fig.h.e.holder, r.mound]; },
    begin: function (S) {
      var r = S.rig, K = serpSort(r), m = base(S, K.blows), i; m.K = K; m.kw = m.ks = K.jaw || 1; scaleOf(m); m.fixT = 1; m.W = outside(m) + (m.sc > 3 ? 0.2 : 0); m.pc = 0.6; m.rear = 1; m.th = [0, 0, 0, 0, 0, 0]; m.to = [0, 0, 0, 0, 0, 0];
      m.P = []; for (i = 0; i < NP; i++) m.P.push(new T.Vector3());
      var sp = r.spine, cr = r.crawl, p = sp(0.7, 0, 0, 0), al = 0; for (i = 1; i < p.length; i++) al += p[i].distanceTo(p[i - 1]);
      m.L = K.deep ? al : Math.max(0.3, al); m.y0 = K.deep ? 0 : p[Math.floor(p.length * (cr ? 0.35 : 0.2))].y; m.deep = r.deep || 0; m.foot = K.deep ? p[0].clone() : null; if (r.mound) m.mz = r.mound.position.clone();
      if (K.deep) r.spine = function (t, mv, w, s) { if (live(S)) return line(S, m); r.deep = m.deep; return sp(t, mv, w, s); };
      else { track(m); r.crawl = function (rr, t, mv, w, s, e) { return live(S) ? line(S, m) : cr ? cr(rr, t, mv, w, s, e) : sp(t, mv, w, s); }; }
    },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { reachFor(m, b, d); }); },
    busy: busy, drop: drop, react: react, info: function (S) { var o = info(S), h = S.rig.head; if (h) { h.updateWorldMatrix(true, false); var e = h.matrixWorld.elements; o.head = [e[12], e[13], e[14]]; var l = Math.hypot(e[4], e[5], e[6]); o.headUp = e[5] / l; } return o; },
    pose: function (S, dt) {
      var m = S.my; tick(S, m, dt); m.dt = dt; if (S.walking && !S.fig.walk) m.away = min(1, (m.away || 0) + dt / 0.6); else m.away = 0;
      m.idle = (1 - m.wk) * (1 - max(m.g, m.s)); m.aim = go(m.aim, heroYaw(m, max(0.3, S.h.object3D.position.x)), dt, m.blow ? 0 : 6);
      if (m.K.deep && m.r.mound) { var q = 1 + 0.05 * m.wk * sin(m.t * 17) + 0.04 * m.s; m.r.mound.scale.set(q, 1 + 0.12 * m.wk * sin(m.t * 13) + 0.1 * m.s, q); m.r.mound.rotation.y = 0.06 * m.wk * sin(m.t * 9); }
    }
  });
  // the track, from the neck's last place backward, points DS apart: round the coil and out along the way it came
  function track(m) {
    var K = m.K, a0 = wrap(-PI / 2 - rotY(m)), n = 700, x = 0, z = K.turns ? 0.0 : 0.12, turn = 0, all = K.turns * TAU, i, y, b = 0; m.a0 = a0; m.X = new Float32Array(n); m.Z = new Float32Array(n); m.Y = new Float32Array(n); m.nT = n; m.Lc = 0;
    if (K.turns) { x -= cos(a0) * K.r0 * 0.5; z += sin(a0) * K.r0 * 0.5; }
    for (i = 0; i < n; i++) {
      if (turn < all) { y = a0 + all - turn; m.Lc = i * DS; turn += DS / lerp(K.r0, K.r1, turn / all); } else { b = i * DS - m.Lc; y = a0 + K.wav * sin(b / K.wl * TAU) * (K.turns ? sm(b / 0.25) : 1); }
      m.X[i] = x; m.Z[i] = z; m.Y[i] = y; x -= sin(y) * DS; z -= cos(y) * DS;
    }
    if (K.turns) { var cx = 0, cz = 0, nc = Math.floor(m.Lc / DS) + 1; for (i = 0; i < nc; i++) { cx += m.X[i] / nc; cz += m.Z[i] / nc; } for (i = 0; i < n; i++) { m.X[i] -= cx; m.Z[i] -= cz; } }   // (the coil's middle where the figure stands)
    m.B0 = m.Lc + m.W / m.sc / (1 - 0.2 * K.wav); m.tr = 1 - Math.sqrt(0.15 * m.Lc / m.B0 * 0.75);   // (when, of the whole way, the neck has a seventh of the coil left)
  }
  // the track b behind the neck's last place (b < 0: on round the coil)
  function onTrack(m, b, v) {
    if (b < 0) { var k = m.K.turns ? 1 / m.K.r0 : 0, y = m.Y[0]; if (!k) { v.x = m.X[0] + sin(m.Y[0]) * -b; v.z = m.Z[0] + cos(m.Y[0]) * -b; v.w = m.Y[0]; return v; } var a = -b * k; v.x = m.X[0] + (cos(y) - cos(y + a)) / k; v.z = m.Z[0] + (sin(y + a) - sin(y)) / k; v.w = y + a; return v; }
    var f = min(m.nT - 1.001, b / DS), i = Math.floor(f), u = f - i, over = max(0, b - (m.nT - 1) * DS); v.x = lerp(m.X[i], m.X[i + 1], u); v.z = lerp(m.Z[i], m.Z[i + 1], u); v.w = lerp(m.Y[i], m.Y[i + 1], u); if (over) { v.x -= sin(v.w) * over; v.z -= cos(v.w) * over; } return v;
  }
  var GP = { x: 0, z: 0, w: 0 };
  // how far a strike has to be opened for the head to end just before the hero
  function reachFor(m, b, d) {
    var K = m.K, to = b.row.to, need = max(0.05, (d - 0.08) / m.sc), Lf = m.L * K.fore, i, lo = 0.3, hi = 1.15, it, k, out; b.feed = b.push = 0;
    var ext = function (k) { var x = 0, s; for (i = 0; i < 24; i++) { s = (i + 0.5) / 24; x += cos((knot(K.idle, s) * (1 - k) + knot(to, s) * k) * D2R); } return x / 24 * Lf + (m.foot ? m.foot.z : m.K.turns ? 0 : 0.12); };
    out = ext(hi); if (out < need) { k = hi; if (K.turns || K.deep) b.feed = clamp((need - out) / Lf, 0, 0.28); else b.push = min(need - out, m.L * 0.5); } else { for (it = 0; it < 12; it++) { k = (lo + hi) / 2; if (ext(k) < need) lo = k; else hi = k; } }
    b.k = k; b.aimAt = m.aim;
  }
  function line(S, m) {
    var K = m.K, P = m.P, b = m.blow, g = m.g, s = m.s, t = m.t + m.ph, f = m.f, i, j, th = m.th, u, q, v, idle = m.idle === undefined ? 1 : m.idle, sc = m.sc;
    var T0 = (m.dur || 2.3) + (K.turns ? 0.3 : 0.45), back = 0, rear = 1; if (m.wt < T0 + 0.6 && m.wt < 99) { back = (1 - prof(m.wt / T0, 0.5)) * (m.B0 || 0); rear = K.turns ? sm((m.wt - T0 * m.tr) / 0.85) : sm((m.wt / (m.dur || 2.3) - 0.6) / 0.42); } if (S.walking && !S.fig.walk) rear = m.rear = go(m.rear, 0, m.dt || 0.016, 5); else m.rear = rear;
    var grow = 1, a;
    var to = b ? b.row.to : K.idle, G = b && b.row.g2 || K.gather, k = b ? b.k : 1;
    for (j = 0; j < 6; j++) { u = j / 5; th[j] = K.idle[j] + g * (G[j] - K.idle[j]) + s * k * (to[j] - K.idle[j]) + f * K.hurt[j] * (0.5 + 0.5 * (1 - m.heavy)) + (6 * sin(t * 0.9 - j * 0.7) + 2.5 * sin(t * 1.7 + j)) * u * (0.35 + 0.65 * idle);
      if (rear < 1) th[j] = K.low[j] + (th[j] - K.low[j]) * rear; }
    var side = b ? b.side * ((b.row.from || 0) * g - (b.row.past || 0) * s * (b.t > b.hit ? sm((b.t - b.hit) / 0.16) : 0)) : 0;
    if (b && b.row.from && s > 0 && b.t < b.hit) side += b.side * b.row.from * (1 - s) * (1 - g) * 0.6;
    if (b && b.feed) grow = 1 + b.feed * s;
    var Lf = m.L * K.fore * grow, Lg = m.L - Lf, n0 = K.deep ? 0 : NG, n1 = K.deep ? 41 : NP - NG, e0, x, y, z, st, tl = wayYaw(m), lf = m.left / sc, tx = sin(tl) * lf, tz = cos(tl) * lf;
    if (K.deep) {   // the worm in its hole: along the way its back breaks the ground and goes under again, then it bursts up
      var pop = rear < 1 ? sin(PI * rear) * 0.12 : 0, sink = (1 - rear) * (0.13 + 0.1 * sin(t * 4.2)), out = 1 + pop + (b ? 0.16 * s + b.feed * 0.6 * s : 0) - 0.05 * g; Lf = m.L * out; m.r.deep = max(0.2, m.deep - (out - 1) * m.L); x = m.foot.x; y = m.foot.y - sink * m.L; z = m.foot.z; e0 = rear < 1 ? lerp(tl, m.aim, rear) : m.aim * 0.6; n1 = 41; if (P.length > 41) P.length = 41;
    } else {
      back += 0.02 * m.L * sin(t * 0.55) * idle + 0.02 * f - (b ? b.push * s - 0.03 * m.L * g : 0);   // (what does not lie in a coil comes forward with its whole length)
      if (m.away) { u = sm(m.away) * max(0, 3.1 - S.gone) / sc; tx = sin(m.a0) * u; tz = cos(m.a0) * u; back = sm(m.away) * m.Lc + u / (1 - 0.2 * K.wav); }   // (going off: out of its coil and along a track of its own again)
      for (i = 0; i < NG; i++) { v = onTrack(m, back + Lg * (1 - i / NG), GP); q = 0; if (K.ripple) q = K.ripple * (0.4 + m.wk) * (1 + sin(i * 0.9 - t * (4 + 9 * m.wk))); else q = 0.0022 * (1 + sin(t * 1.25 - i * 0.35)) * idle; P[i].set(v.x + tx, m.y0 + q - (K.drop || 0) * sm((1 - i / NG) * 1.6), v.z + tz); }
      v = onTrack(m, back, GP); x = v.x; z = v.z; y = m.y0; e0 = v.w;
    }
    var aim = m.aim + side + 0.1 * f * m.fs; st = Lf / (n1 - 1);
    if (K.turns) aim += TAU * K.turns;   // (it only rises when the coil is most of the way round, so the neck goes on with that turn; back against it the head would have to roll right over)
    for (i = 0; i < n1; i++) {
      u = i / (n1 - 1); if (i) { q = (i - 0.5) / (n1 - 1); a = knot(th, q) * D2R; var w = lerp(e0, aim, sm(q * (K.turns ? 2.6 : 1.7))) + (0.22 * sin(t * 0.85 - q * 2.4) + 0.07 * sin(t * 1.9 - q * 3)) * q * (0.25 + 0.75 * idle) + 0.25 * f * m.fs * q; if (rear < 1 && !K.deep) w = lerp(onTrack(m, back - Lf * q, GP).w, w, rear); x += cos(a) * sin(w) * st; z += cos(a) * cos(w) * st; y += sin(a) * st; }
      v = P[n0 + i]; v.set(x, y, z);
      if (!K.deep) { q = m.y0 + (K.thick || 0.035) * u; a = y - q; v.y = q + 0.5 * (a + Math.sqrt(a * a + (K.thick ? 0.0009 : 0.00002) * sm(u * 3))); v.x += tx; v.z += tz; }
    }
    return P;
  }

  // ============================================================ tentacles
  // an arm: from the mantle in an arc down to where it holds the ground, the rest lying outward from there, its end curled
  var TENT = { len: 0.62, duty: 0.62, home: 0.56, hold: 0.62, blows: [
    { n: 'lash', hit: 0.38, dur: 0.6, arms: 1, up: [75, 110, 150, 200, 260, 330], to: [38, 26, 8, -6, -16, -30], lean: 0.3 },
    { n: 'slam', hit: 0.46, dur: 0.66, arms: 4, up: [80, 96, 108, 128, 170, 230], to: [44, 24, -4, -22, -20, -8], lean: 0.45, lift: 0.05 },
    { n: 'sweep', hit: 0.38, dur: 0.62, arms: 1, up: [40, 40, 34, 26, 20, 20], to: [30, 22, 6, -6, -12, -14], swing: 1.5, lean: 0.25 },
    { n: 'both', hit: 0.4, dur: 0.62, arms: 2, up: [72, 104, 140, 188, 250, 320], to: [40, 28, 8, -8, -16, -26], lean: 0.35 }] };
  F.add('tentacle', {
    feet: function () { return true; },
    is: function (r) { return !!(r.tentacled && r.arms && r.arms.length && r.armSet && r.head && r.pose && r.arms[0].kb); },
    joints: function (r, fig) { return [fig.h.e.holder]; },
    begin: function (S) {
      var r = S.rig, m = base(S, TENT.blows), i, n = r.arms.length, orig = r.pose; m.K = TENT; scaleOf(m); m.fixT = 1; m.W = outside(m); m.L = r.armL || 0.48; m.stride = TENT.len * m.L * m.sc; m.fresh = true;
      m.legs = r.arms.map(function (A, i) { var a = wrap(A.a); return { i: i, A: A, a: a, s: a < 0 ? -1 : 1, x: 0, z: 0, u: -1, fx: 0, fz: 0, w: 0, ph: (i % 2) * 0.5 + 0.12 * (i >> 1) * 0.5, curl: (i % 2 ? 1 : -1), h: 0, jit: 0, near: abs(a) }; });
      m.front = m.legs.slice().sort(function (a, b) { return a.near - b.near; }); m.P = []; m.Fr = { T: [], N: [], B: [] }; for (i = 0; i < 41; i++) { m.P.push(new T.Vector3()); m.Fr.T.push(new T.Vector3()); m.Fr.N.push(new T.Vector3()); m.Fr.B.push(new T.Vector3()); }
      m.nf = 1; m.hx = m.hz = 0; m.pd = 1 / 60;
      r.pose = function (rr, t, mv, w, s, hu) { if (live(S)) arms(S, m); else orig(rr, t, mv, w, s, hu); };
    },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { var B = b.row, i, k = 0; b.reach = clamp(d - 0.2 - m.L * m.sc * 0.95, 0, 0.45 * m.R); m.legs.forEach(function (l) { l.in = 0; }); for (i = 0; i < m.front.length && k < B.arms; i++) { var l = m.front[i]; if (B.arms > 1 || l.s === b.side) { l.in = 1; k++; } } b.k = clamp((d - 0.12) / (m.L * m.sc), 0.7, 1.15); }); },
    busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) { var m = S.my; m.pd = dt; tick(S, m, dt); m.dtl = (m.dtl || 0) + dt; }
  });
  function arms(S, m) {
    var r = m.r, K = m.K, t = m.t + m.ph, b = m.blow, g = m.g, s = m.s, f = m.f, sc = m.sc, dt = m.dtl || 0, i, j, l, o = S.h.object3D, ry = rotY(m), cr = cos(ry), sr = sin(ry), idle = (1 - m.wk) * (1 - max(g, s)), L = m.L; m.dtl = 0;
    var ph = (S.fig.walk ? m.W - m.left : S.gone) / m.stride, stp = m.wk * min(1, S.speed / 0.5), left = S.fig.walk ? m.left : 9, dirX = S.fig.walk ? -1 : S.dirX, dirZ = S.fig.walk ? 0 : S.dirZ, wy = wayYaw(m), aim = m.aim;
    var adv = b ? (b.reach * s - 0.1 * m.R * g) : 0, lean = b ? b.row.lean || 0.3 : 0; adv = adv / sc - 0.05 * f; var hx = sin(aim) * adv + 0.012 * sin(t * 0.7) * idle + sin(wy) * 0.02 * stp * sin(ph * TAU * 2), hz = cos(aim) * adv + 0.01 * cos(t * 0.9) * idle + cos(wy) * 0.02 * stp * sin(ph * TAU * 2);
    var hy = 0.14 + 0.01 * sin(t * 1.4) + (b ? (b.row.lift || 0.03) * g - 0.012 * s : 0) - 0.02 * f + 0.014 * cos(ph * TAU * 2) * stp, p = sin(t * 2.1) * 0.022, H = r.head; H.position.set(hx, hy, hz);
    H.rotation.set(-lean * 0.5 * g + lean * 0.7 * s - 0.28 * f + 0.1 * stp + 0.03 * sin(t * 0.8), aim * 0.6 * max(g, s) + wy * 0.6 * m.wk * (S.fig.walk ? 1 - sm((m.u - 0.7) / 0.3) : S.walking ? 1 : 0) + 0.08 * sin(t * 0.43) * idle, 0.04 * sin(ph * TAU) * stp + 0.14 * f * m.fs + 0.025 * sin(t * 0.6)); H.scale.set(1 + p, 1 - p * 0.8, 1 + p * 0.6);
    if (idle > 0.9 && (m.nf -= dt) < 0) { m.nf = 0.5 + Math.random() * 1.3; l = m.legs[Math.floor(Math.random() * m.legs.length)]; l.jit = (Math.random() - 0.5) * 0.5; l.far = 0.85 + Math.random() * 0.35; if (Math.random() < 0.5) l.curl = -l.curl; l.go = true; }
    var G = K.duty * m.stride * 0.5, walking = S.walking && (left > 0.02 || !S.fig.walk), X = o.position.x, Z = o.position.z, swinging = 0; for (i = 0; i < m.legs.length; i++) if (m.legs[i].u >= 0) swinging++;
    for (i = 0; i < m.legs.length; i++) {
      l = m.legs[i]; var A = l.A, w = b && l.in ? max(g, s) : 0, a = l.a + (idle > 0 ? l.jit : 0), rh = (0.085 + K.home * L * (l.far || 1)), lx = sin(a) * rh + hx * 0.7, lz = cos(a) * rh + hz * 0.7, wx = X + (cr * lx + sr * lz) * sc, wz = Z + (-sr * lx + cr * lz) * sc, lift = 0, c, lead, px, pz, far = Math.hypot(l.x - wx, l.z - wz);
      if (walking) {
        c = frac(ph + l.ph); if (m.fresh || far > m.stride * 1.5) { lead = G - min(c, K.duty) * m.stride; l.x = wx + dirX * lead; l.z = wz + dirZ * lead; l.u = -1; if (c > K.duty) { l.fx = wx - dirX * G; l.fz = wz - dirZ * G; l.u = 0; } }
        if (c < K.duty) { if (l.u >= 0) S.foot(); l.u = -1; } else { if (l.u < 0) { l.fx = l.x; l.fz = l.z; } l.u = max(0, (c - K.duty) / (1 - K.duty)); lead = min(left, (1 - c) * m.stride + G); l.x = wx + dirX * lead; l.z = wz + dirZ * lead; }
      } else {
        if (m.fresh) { l.x = wx; l.z = wz; l.u = -1; }
        if (l.u < 0 && (l.go || far > 0.2 * L * sc) && (swinging < 3 || far > 0.5 * L * sc)) { l.u = 0; l.go = false; l.fx = l.x; l.fz = l.z; swinging++; }
        if (l.u >= 0) { l.u += dt / (max(g, s) > 0 ? 0.24 : 0.55 + 0.3 * m.heavy); l.x = wx; l.z = wz; if (l.u >= 1) l.u = -1; }
      }
      px = l.x; pz = l.z; if (l.u >= 0) { var e = sm(l.u); px = lerp(l.fx, l.x, e); pz = lerp(l.fz, l.z, e); lift = sin(PI * l.u); }
      var dx = (px - X) / sc, dz = (pz - Z) / sc; lx = cr * dx - sr * dz; lz = sr * dx + cr * dz;   // (the place it holds, in the figure's frame)
      (r.octo ? r.octo.arm : arm)(m, l, A, hx, hy, hz, lx, lz, lift, w, b, g, s, t, f);   // (octopus3d.js: arms of its own, twice as long)
      r.armSet(r, A, m.P, m.Fr);
    }
    m.fresh = false;
  }
  function arm(m, l, A, hx, hy, hz, cx, cz, lift, w, b, g, s, t, f) {
    var P = m.P, n = P.length, L = m.L, K = m.K, r = m.r, i, v, x0 = A.base.x + hx, y0 = hy - 0.07, z0 = A.base.z + hz, yc = r.rad(K.hold)[1] * 0.7 + 0.004 + lift * 0.1, dx = cx - x0, dz = cz - z0, d = Math.hypot(dx, dz) || 1e-4, Lc = L * K.hold, most = Lc * 1.12;
    if (d > most) { cx = x0 + dx * most / d; cz = z0 + dz * most / d; dx = cx - x0; dz = cz - z0; d = most; }
    var chord = Math.hypot(d, y0 - yc), h = Math.sqrt(max(0, 3 * chord * (Lc - chord) / 8)), nc = Math.round((n - 1) * K.hold), ya = Math.atan2(dx, dz), st = L / (n - 1), x, y, z, u, q;
    for (i = 0; i <= nc; i++) { u = i / nc; q = 4 * h * u * (1 - u); P[i].set(x0 + dx * u, lerp(y0, yc, u) + q * 0.92 + 0.004 * sin(t * 1.9 - u * 5 + l.i), z0 + dz * u); }
    x = cx; y = yc; z = cz; var cu = l.cu = l.cu === undefined ? l.curl : go(l.cu, l.curl, m.pd, 1.6), w0 = 0.7 * sin(t * 0.7 + l.i * 1.7), tl = n - 1 - nc;
    for (i = nc + 1; i < n; i++) { u = (i - nc) / tl; ya += cu * (0.05 + 0.2 * u * u) * (0.9 + 0.35 * w0) * (1 - 0.6 * lift); var el = (0.15 + 0.35 * max(0, sin(t * 1.1 + l.i * 2.3))) * u * u + lift * (0.9 - 1.1 * u); x += sin(ya) * cos(el) * st; z += cos(ya) * cos(el) * st; y += sin(el) * st; P[i].set(x, y, z); }
    if (w > 0.001) {   // in the air: the angles of the blow, the arm unrolling from its root to its end
      var B = b.row, k = sm(w * 1.35), a0 = l.a * (B.arms > 2 ? 0.55 : 0.3), aim = m.aim, sw = B.swing ? b.side * B.swing * (b.t < b.hit * 0.6 ? 1 : 1 - 1.5 * clamp((b.t - b.hit * 0.6) / (b.hit * 0.4), 0, 1.6) * 0.67) : 0, ss = b.t < b.hit * 0.6 ? 0 : clamp((b.t - b.hit * 0.6) / (b.hit * 0.4), 0, 1), rec = b.t > b.hit ? 1 : 0, sl = L / (n - 1) * (1 + (b.k - 1) * s); x = x0; y = y0; z = z0;
      for (i = 0; i < n; i++) {
        if (i) { u = (i - 0.5) / (n - 1); q = rec ? 1 : sm(ss * 2.1 - u * 1.1); var an = (lerp(knot(B.up, u), knot(B.to, u), q) + 5 * sin(t * 3 - u * 5 + l.i)) * D2R, w1 = lerp(l.a, aim + a0 * (1 - 0.5 * q) + sw * (0.5 + 0.5 * u), sm(u * 3 + 0.2)); x += cos(an) * sin(w1) * sl; z += cos(an) * cos(w1) * sl; y += sin(an) * sl; }
        V1.set(x, y, z); P[i].lerp(V1, k);
      }
    }
    for (i = 1; i < n - 1; i++) { v = P[i]; v.x = 0.5 * v.x + 0.25 * (P[i - 1].x + P[i + 1].x); v.y = 0.5 * v.y + 0.25 * (P[i - 1].y + P[i + 1].y); v.z = 0.5 * v.z + 0.25 * (P[i - 1].z + P[i + 1].z); }
    for (i = 0; i < n; i++) { q = r.rad(i / (n - 1))[1] * 0.75; if (P[i].y < q) P[i].y = q; }
    // its frames: the back of the arm carried along it
    var Tg = m.Fr.T, Nn = m.Fr.N, Bn = m.Fr.B; V3.set(0, 1, 0);
    for (i = 0; i < n; i++) { v = Tg[i].subVectors(P[min(n - 1, i + 1)], P[max(0, i - 1)]).normalize(); Bn[i].copy(V3).addScaledVector(v, -V3.dot(v)); if (Bn[i].lengthSq() < 1e-6) Bn[i].set(0, 0, -1).addScaledVector(v, v.z); Bn[i].normalize(); Nn[i].crossVectors(Bn[i], v).normalize(); V3.copy(Bn[i]); }
  }

  // ============================================================ fish
  var FISH = [
    { n: 'bite', hit: 0.38, dur: 0.75, f: function (m, g, s, b, o) { o.adv = -0.2 * m.R * g + b.reach * s; o.yaw = b.side * 0.3 * g; o.rol = -b.side * 0.55 * s; o.pit = -0.12 * g - 0.08 * s; m.bend = b.side * 0.34 * g; m.jaw = 0.35 * g + 1.0 * s * (b.t < b.hit * 0.93 ? 1 : 1 - sm((b.t - b.hit * 0.93) / 0.07)); if (b.t > b.hit) { var q = sm((b.dur - b.t) / 0.3); o.yaw += 0.22 * sin((b.t - b.hit) * 26) * q; } } },
    { n: 'rise', hit: 0.42, dur: 0.7, f: function (m, g, s, b, o) { o.adv = -0.14 * m.R * g + b.reach * s; o.up = -0.12 * m.H * g + 0.1 * m.H * s; o.pit = 0.25 * g - 0.42 * s; m.bend = b.side * 0.2 * g; m.jaw = 0.2 * g + 1.1 * s * (b.t < b.hit * 0.93 ? 1 : 1 - sm((b.t - b.hit * 0.93) / 0.07)); } },
    { n: 'tail', hit: 0.44, dur: 0.75, f: function (m, g, s, b, o) { o.adv = b.reach * 0.95 * max(s, 0.5 * g); o.yaw = b.side * (0.5 * g + 2.1 * s); o.rol = b.side * 0.25 * s; m.bend = b.side * (-0.35 * g + 0.42 * s); m.jaw = 0.1 * g; } }];
  F.add('fish', {
    is: function (r) { return !!(r.fish && r.sp && r.sp.length > 3 && r.body); },
    joints: function (r, fig) { return [fig.h.e.holder, r.body, r.jaw].concat(r.sp); },
    begin: function (S) { var m = base(S, FISH); m.W = outside(m); m.pc = 0.5; m.neutral(); m.bp = m.r.body.position.clone(); m.sw = 0; m.yw = 0; },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { b.reach = clamp(d - 0.2 - 0.5 * m.R, 0.05, 0.85 * m.R); }); }, busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) {
      var m = S.my, r = m.r, o = m.o, t = m.t + m.ph, i, n = r.sp.length; m.bend = 0; m.jaw = 0; tick(S, m, dt); if (m.blow) m.blow.row.f(m, m.g, m.s, m.blow, o); var f = m.f, idle = (1 - m.wk) * (1 - max(m.g, m.s)), v = min(1, S.speed / 1.2) * m.wk, a = m.aim, wy = wayYaw(m);
      m.sw += dt * (3.2 + 6.5 * v + 9 * m.s) * (1 - 0.35 * m.heavy); m.yw = go(m.yw, S.walking ? wy * 0.8 * (S.fig.walk ? 1 - sm((m.u - 0.7) / 0.3) : 1) : 0, dt, 6);
      var amp = 0.55 + 0.65 * v, adv = o.adv - 0.2 * m.R * f * (1 - 0.4 * m.heavy) + 0.05 * m.R * sin(t * 0.5) * idle, side = o.side + 0.07 * m.R * sin(t * 0.37 + 1) * idle;
      E1.set(o.pit - 0.12 * f - (m.blow && m.blow.row.n === 'rise' ? 0 : 0.3) * (S.fig.breach || 0) + 0.05 * sin(t * 0.61) * idle, m.yw + o.yaw + a * 0.8 * max(m.g, m.s) + (0.12 * sin(t * 0.37)) * idle - 0.05 * sin(m.sw + 0.6) * amp + 0.25 * f * m.fs, o.rol + 0.1 * sin(t * 0.37 + 0.9) * idle + 0.3 * f * m.fs - m.yw * 0.2); r.body.quaternion.setFromEuler(E1);
      m.sx = sin(a) * adv + cos(a) * side; m.sz = cos(a) * adv - sin(a) * side; r.body.position.set(m.bp.x + m.sx / m.sc, m.bp.y + (o.up + 0.03 * m.H * sin(t * 0.9)) / m.sc, m.bp.z + m.sz / m.sc);
      for (i = 0; i < n; i++) { var u = i / (n - 1); r.sp[i].rotation.set(0, i ? WAVE[min(6, i)] * amp * sin(m.sw - i * 0.75) + m.bend * (0.4 + u) * 0.8 - 0.2 * f * m.fs * u : 0.06 * amp * sin(m.sw + 1.1) - m.bend * 0.6, 0); }
      r.jaw.rotation.x = 0.5 * clamp(m.jaw + 0.08 * max(0, sin(t * 1.3)) + 0.25 * f, 0, 1.15);
    }
  });
  var WAVE = [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.26];

  // ============================================================ the mimic
  var HOP = [
    { n: 'chomp', hit: 0.4, dur: 0.6, f: function (m, g, s, b, o) { var air = arc(b); o.adv = -0.1 * m.R * g + b.reach * s; o.up = 0.16 * m.H * air - 0.03 * m.H * g; o.pit = -0.24 * g + 0.2 * s; m.shut = s; } },
    { n: 'slam', hit: 0.46, dur: 0.62, f: function (m, g, s, b, o) { var air = arc(b); o.adv = b.reach * s; o.up = 0.34 * m.H * air - 0.04 * m.H * g; o.pit = 0.12 * g - 0.4 * air + 0.24 * s; m.shut = s; } },
    { n: 'worry', hit: 0.36, dur: 0.72, f: function (m, g, s, b, o) { o.adv = -0.06 * m.R * g + b.reach * s; o.yaw = b.side * 0.25 * g + (b.t > b.hit ? 0.2 * s * sin((b.t - b.hit) * 24) : 0); o.pit = -0.12 * g + 0.14 * s; o.up = 0.07 * m.H * arc(b); o.rol = -b.side * 0.12 * g; m.shut = s; } }];
  function arc(b) { return b.t > b.hit * 0.6 && b.t < b.hit ? sin(PI * (b.t - b.hit * 0.6) / (b.hit * 0.4)) : 0; }
  F.add('hopper', {
    feet: function () { return true; },
    is: function (r) { return !!(r.mimic && r.mobkMimic && r.body && r.lid); },
    joints: function (r, fig) { return [fig.h.e.holder, fig.h.e.root, r.body, r.lid].concat(r.legs.map(function (l) { return l.hip; })); },
    begin: function (S) { var m = base(S, HOP); m.kw = m.ks = 1; m.W = outside(m); m.pc = 0.8; m.lx = 0; m.hop = 0; },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { b.reach = clamp(d - 0.12 - 0.6 * m.R, 0.05, 1.6 * m.R); }); }, busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) {
      var m = S.my, r = m.r, o = m.o, t = m.t + m.ph, i; tick(S, m, dt); if (m.blow) m.blow.row.f(m, m.g, m.s, m.blow, o); var f = m.f, idle = (1 - m.wk) * (1 - max(m.g, m.s)), wy = wayYaw(m);
      // hop after hop: on the ground it stands where it came down, the way is made in the air
      var walk = S.fig.walk ? m.W - m.left : S.gone, D = m.W / Math.max(3, Math.round(m.W / (0.95 * m.H))), n = Math.floor(walk / D), u = walk / D - n, dn = 0.42, fly = u < dn ? 0 : (u - dn) / (1 - dn), air = sin(PI * fly) * m.wk, q = S.walking ? ((n + sm(fly)) * D - walk) : 0, sq = u < dn ? sin(PI * u / dn) * m.wk : 0;
      if (S.walking && n !== m.hop) { m.hop = n; S.foot(); }
      var a = m.aim; m.aim = S.walking ? wy : m.aim; o.adv += q; o.up += 0.17 * m.H * air - 0.05 * m.H * sq; o.pit += (S.walking ? -0.2 * cos(PI * fly) * (fly > 0 ? 1 : 0) * m.wk + 0.1 * sq : 0) - 0.2 * f; o.rol += (n % 2 ? 1 : -1) * 0.09 * m.wk * air + 0.13 * f * m.fs + 0.025 * sin(t * 0.9) * idle; o.adv -= 0.2 * m.R * f;
      o.yaw += (S.walking ? wy * 0.8 * (S.fig.walk ? 1 - sm((m.u - 0.75) / 0.25) : 1) : 0) + a * 0.8 * max(m.g, m.s) + 0.09 * sin(t * 0.5) * idle; o.up += abs(sin(o.pit)) * m.R * 0.75 + abs(sin(o.rol)) * m.R * 0.5; whole(m, 0); m.aim = a; if (m.E.root.position.y < 0) m.E.root.position.y = 0;
      add(r.lid, (-0.07 * sin(t * 1.7) - 0.05 * sin(t * 3.9)) * idle - 0.16 * air - 0.2 * f, 0, 0); r.body.position.y -= 0.02 * m.H * sq / m.sc;
      for (i = 0; i < r.legs.length; i++) add(r.legs[i].hip, 0.5 * air * (i % 2 ? 1 : -0.6) - 0.3 * arcOf(m) + 0.05 * sin(t * 2 + i * 2) * idle, 0, 0);
    }
  });
  function arcOf(m) { return m.blow ? arc(m.blow) : 0; }

  // ============================================================ the owl
  var BIRD = [
    { n: 'talons', hit: 0.42, dur: 0.75, f: function (m, g, s, b, o) { o.adv = -0.16 * g + b.reach * s; o.up = 0.24 * g - 0.12 * s; o.pit = 0.15 * g - 0.75 * s; m.claws = max(0.2 * g, s); m.span = g - 0.5 * s; } },
    { n: 'peck', hit: 0.36, dur: 0.62, f: function (m, g, s, b, o) { o.adv = -0.1 * g + b.reach * s; o.up = 0.12 * g - 0.04 * s; o.pit = -0.3 * g + 0.3 * s; o.yaw = b.side * 0.2 * g; m.neck = -0.4 * g + 0.5 * s; m.span = 0.6 * g; } },
    { n: 'buffet', hit: 0.4, dur: 0.65, f: function (m, g, s, b, o) { o.adv = b.reach * 0.9 * s - 0.08 * g; o.up = 0.16 * g; o.rol = b.side * (0.35 * g - 0.6 * s); o.yaw = b.side * (0.3 * g - 0.6 * s); m.span = g - s; } }];
  F.add('bird', {
    is: function (r) { return !!(r.bird && r.wings && r.wings.length === 2 && r.body && r.neck); },
    joints: function (r, fig) { return [fig.h.e.holder, fig.h.e.root, r.body, r.neck, r.head, r.tail].concat(r.legs, r.wings.map(function (w) { return w.sh; }), r.wings.map(function (w) { return w.hand; })); },
    begin: function (S) { var m = base(S, BIRD); m.W = outside(m); m.pc = 0.5; m.pz = 0.32 * scaleOf(m); m.kw = 0; m.ks = 0; },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { b.reach = clamp(d - 0.42, 0.05, 0.8); }); }, busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) {
      var m = S.my, r = m.r, o = m.o, t = m.t + m.ph, i; m.claws = m.neck = m.span = 0; tick(S, m, dt); if (m.blow) m.blow.row.f(m, m.g, m.s, m.blow, o); var f = m.f, idle = (1 - m.wk) * (1 - max(m.g, m.s)), wy = wayYaw(m), down = S.fig.walk ? sm((m.u - 0.55) / 0.3) * (1 - sm((m.u - 0.9) / 0.1)) : 0;
      if (S.walking) { o.up += 0.5 * (S.fig.walk ? 1 - prof(m.u, 0.4) : 0.4) + 0.03 * sin(t * 2.2); o.pit += 0.16 * m.wk * (1 - down) - 0.55 * down; o.yaw += wy * 0.85 * (S.fig.walk ? 1 - sm((m.u - 0.7) / 0.3) : 1); o.rol += 0.12 * sin(m.u * 9); m.claws = max(m.claws, 0.6 * down); }
      o.adv += (0.05 * sin(t * 0.8)) * idle - 0.22 * f; o.side += 0.09 * sin(t * 0.55) * idle; o.up += 0.05 * sin(t * 1.15) * idle - 0.06 * f; o.rol += -0.1 * cos(t * 0.55) * idle + 0.3 * f * m.fs; o.pit += -0.35 * f; o.yaw += m.aim * 0.8 * max(m.g, m.s) + 0.08 * sin(t * 0.4) * idle; whole(m, m.pz);
      for (i = 0; i < 2; i++) { var W = r.wings[i]; add(W.sh, 0, 0, W.s * (0.45 * m.span + 0.3 * f)); add(r.legs[i], -1.5 * m.claws + 0.08 * sin(t * 1.3 + i * 2) * idle, 0, 0); }
      add(r.neck, m.neck + 0.2 * f, 0, 0); add(r.head, -o.pit * 0.6, 0.35 * sin(t * 0.31) * max(0, sin(t * 0.9)) * idle, 0.18 * sin(t * 0.47) * idle); add(r.tail, 0.3 * m.span - 0.35 * m.claws, 0, 0);
    }
  });

  // ============================================================ the eye with its stalks
  var ORB = [
    { n: 'glare', hit: 0.42, dur: 0.6, f: function (m, g, s, b, o) { o.adv = -0.14 * g + b.reach * 0.55 * s; o.up = 0.06 * g; o.pit = -0.3 * g + 0.2 * s; } },
    { n: 'maw', hit: 0.38, dur: 0.62, f: function (m, g, s, b, o) { o.adv = -0.16 * g + b.reach * s; o.up = 0.09 * g - 0.03 * s; o.pit = 0.2 * g - 0.38 * s; o.rol = b.side * 0.2 * g; } },
    { n: 'stalks', hit: 0.36, dur: 0.6, f: function (m, g, s, b, o) { o.adv = -0.08 * g + b.reach * 0.75 * s; o.pit = -0.42 * g + 0.7 * s; o.yaw = b.side * (0.3 * g - 0.2 * s); } }];
  F.add('orb', {
    is: function (r) { return !!(r.tentacled && r.orb && r.stalks); },
    joints: function (r, fig) { return [fig.h.e.holder, fig.h.e.root]; },
    begin: function (S) { var m = base(S, ORB); m.W = outside(m); m.pc = 0.5; m.kw = 1; m.ks = 1; m.pz = 0.45 * scaleOf(m); m.lp = 0; },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { b.reach = clamp(d - 0.36, 0.05, 0.65); }); }, busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) {
      var m = S.my, o = m.o, t = m.t + m.ph; tick(S, m, dt); if (m.blow) m.blow.row.f(m, m.g, m.s, m.blow, o); var f = m.f, idle = (1 - m.wk) * (1 - max(m.g, m.s)), wy = wayYaw(m); m.lp = go(m.lp, S.walking ? 0.2 * min(1, S.speed) : 0, dt, 4);
      o.pit += m.lp - 0.3 * f + 0.05 * sin(t * 0.9) * idle; o.up += 0.05 * sin(t * 1.25) + 0.03 * sin(t * 2.1) * m.wk; o.side += 0.08 * sin(t * 0.6) * (idle + m.wk); o.adv += 0.05 * sin(t * 0.43) * idle - 0.2 * f; o.rol += -0.12 * cos(t * 0.6) * (idle + m.wk) + 0.25 * f * m.fs; o.yaw += (S.walking ? wy * 0.8 * (S.fig.walk ? 1 - sm((m.u - 0.7) / 0.3) : 1) : 0) + m.aim * 0.8 * max(m.g, m.s) + 0.12 * sin(t * 0.5) * idle; whole(m, m.pz);
    }
  });

  // ============================================================ the lich: he does not walk, he comes
  var LICH = [
    { n: 'thrust', hit: 0.44, dur: 0.7, f: function (m, g, s, b, o) { o.adv = -0.12 * g + b.reach * s; o.pit = -0.08 * g + 0.12 * s; m.arm = [-0.5 * g - 0.9 * s, 0.25 * g, 0, -0.5 * g + 0.5 * s]; m.twist = -0.4 * g + 0.35 * s; m.hand = 0.3 * g; } },
    { n: 'curse', hit: 0.5, dur: 0.7, f: function (m, g, s, b, o) { o.up = 0.07 * g; o.pit = -0.1 * g + 0.08 * s; o.adv = b.reach * 0.5 * s; m.arm = [-1.5 * g - 0.5 * s, 0, -0.3 * g, 0.2 * g]; m.twist = 0.1 * g; m.hand = -1.2 * g - 1.0 * s; m.look = -0.25 * g + 0.2 * s; } }];
  F.add('lich', {
    is: function (r, fig) { return !!(fig.h.e.sk && r.pelvis && r.R && r.L && /lich/.test(fig.h.name || '')); },
    joints: function (r, fig) { return [fig.h.e.holder, r.root, r.pelvis, r.spine, r.chest, r.neck, r.head, r.R.sh, r.R.el, r.R.hand, r.L.sh, r.L.el, r.L.hand, r.RL.hip, r.RL.kn, r.RL.ft, r.LL.hip, r.LL.kn, r.LL.ft]; },
    begin: function (S) { var m = base(S, LICH); m.W = outside(m); m.pc = 0.5; m.arm = [0, 0, 0, 0]; m.rp = m.r.root.position.clone(); m.rs = V1.setFromMatrixScale(m.r.root.parent.matrixWorld).x || 1; m.lp = 0; m.q0 = m.r.root.quaternion.clone(); },
    way: function (S, u, dur) { return way(S.my, u, dur); },
    strike: function (S, d) { return begin(S, d, function (m, b) { b.reach = clamp(d - 0.6, 0.05, 0.75); }); }, busy: busy, drop: drop, react: react, info: info,
    pose: function (S, dt) {
      var m = S.my, r = m.r, o = m.o, t = m.t + m.ph, k; m.arm[0] = m.arm[1] = m.arm[2] = m.arm[3] = 0; m.twist = m.hand = m.look = 0; tick(S, m, dt); if (m.blow) m.blow.row.f(m, m.g, m.s, m.blow, o); var f = m.f, idle = (1 - m.wk) * (1 - max(m.g, m.s)), wy = wayYaw(m), a = m.aim; m.lp = go(m.lp, S.walking ? min(1, S.speed / 1.2) : 0, dt, 5);
      var up = 0.055 + 0.02 * sin(t * 1.1) + o.up + 0.04 * m.lp, adv = o.adv - 0.14 * f + 0.03 * sin(t * 0.5) * idle; E1.set(o.pit + 0.16 * m.lp - 0.16 * f, (S.walking ? wy * 0.8 * (S.fig.walk ? 1 - sm((m.u - 0.7) / 0.3) : 1) : 0) + a * 0.7 * max(m.g, m.s) + 0.06 * sin(t * 0.4), 0.03 * sin(t * 0.7) + 0.1 * f * m.fs); r.root.quaternion.multiply(Q1.setFromEuler(E1));
      m.sx = sin(a) * adv; m.sz = cos(a) * adv; r.root.position.x += (sin(a) * adv + 0.04 * sin(t * 0.6) * idle) / m.rs; r.root.position.z += cos(a) * adv / m.rs; r.root.position.y += up / m.rs;
      add(r.chest, -0.03 * sin(t * 1.5) - 0.15 * f, m.twist + 0.05 * sin(t * 0.6) * idle, 0); add(r.head, m.look + 0.05 * sin(t * 0.8) - 0.2 * f, 0.2 * sin(t * 0.35) * idle, 0.06 * sin(t * 0.55) * idle);
      add(r.R.sh, m.arm[0] + 0.05 * sin(t * 1.2) * idle, m.arm[1], m.arm[2]); add(r.R.el, m.arm[3], 0, 0); add(r.L.sh, m.hand + 0.12 * sin(t * 0.9) * idle, 0, 0); add(r.L.el, 0.1 * sin(t * 0.9 + 1) * idle, 0, 0);
      // the feet hang under the robe and trail
      k = r.RL; k.hip.rotation.set(0.12 + 0.25 * m.lp + 0.03 * sin(t * 1.1), 0, 0.03); k.kn.rotation.set(0.25 + 0.2 * m.lp, 0, 0); k.ft.rotation.set(0.6, 0, 0); k = r.LL; k.hip.rotation.set(0.05 + 0.2 * m.lp + 0.03 * sin(t * 1.1 + 1), 0, -0.03); k.kn.rotation.set(0.32 + 0.2 * m.lp, 0, 0); k.ft.rotation.set(0.6, 0, 0);
    }
  });
})();
