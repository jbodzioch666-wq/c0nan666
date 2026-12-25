/* ==========================================================================
 * DEPTHCRAWL AFK - fight3d.js  (how a hero stands and strikes in a fight; THREE and the DC3D rig, no rules)
 * ==========================================================================
 * One classic script, one global: AFKFight. Laid over DC3D's own pose of the frame, on the realistic bodies only: a guard with a breath in it,
 * blows out of recorded clips played in turn, a bash with the shield, the shield brought up to a blow, a flinch. A class without a row in ROWS, a body
 * that is not on yet and a clip file that is missing keep DC3D's own swing.
 *
 *   ROWS.<cls>   { clip: the file in art/motion (tools/afk-motion/blows.py makes it out of a recipe), yaw: how far to the figure's left the foe stands
 *                  (radians), near: foes stand 0.2 closer, or that much (scene3d foeX; melee), blows: [takes, in turn], special: { <the special's name>: take }, shield: how the shield sits on the forearm
 *                  { lean: its upright from the forearm's line (radians), along: its middle on the forearm (0 elbow .. 1 fist), up, off: metres },
 *                  fist: true: the knuckles lead with the weapon's edge, as a hand holds one (without it the hand is on the haft the other way round: the Shieldwarden's, approved so),
 *                  turn: how far the weapon's art is turned about its haft in a fight (radians; a hammer's face to the knuckles), block: how much more he raises the shield (1),
 *                  near may be a number: that much closer, skirt: 1: a long skirt opens wider over deep steps (body3d swingSkirt's `open`),
 *                  casts: [takes, in turn] for a caster, round: the weapon is a staff or a wand: the hand is turned about it to where the wrist bends least,
 *                  clear: both its ends are kept off the floor (the fist raised),
 *                  bow: an archer, bow and both arms are fight_bow3d.js's (`shield`, near left out), dodge: a miss against this hero is leant away from
 *                  } - another class: a row, a recipe, a clip. A row without `shield` leaves the left arm's thing where DC3D has it
 *   Hooks a row may carry (fight_hands3d.js: a weapon in both hands, a blade in each; absent: as told above): live(S, D) the life in the guard its own way, hurt(D, go, side) its own flinch,
 *                  kit(J, B) more of the rig kept and put back, layer(S, C, o) channels laid over the take's, arm0 / arm1(S, J, c, D, B, fo, api) -> error: the right / left arm its own way
 *   on(fig, cls, yes, low)  each frame, before the figure is posed: this figure fights (or not: it goes over to DC3D's pose and back in 0.25 s); low: a foe that is, or null (fight_low3d.js)
 *   undo(fig)               before DC3D poses the figure again: its own joints put back (this pose is laid over them, never piled up)
 *   strike(fig, special, dist: from the hero's middle to the foe's front, world units) -> seconds to the impact, or null (no row, nothing loaded: the caller plays DC3D's swing);  busy(fig) -> seconds left in which no new blow begins
 *   cast(fig, special)      the same for a spell: seconds to the moment it leaves the hand, or null (no `casts`: the caller plays DC3D's cast)
 *   react(fig, kind, at)    'block' | 'hurt', the blow landing in `at` seconds: the shield is on its way up before it; 'raise' the left hand's thing held up high, 'breath' chest and head thrust at the foe
 *   owns(fig, special)      the special is a blow of his own (its light lands with it)
 *   pose(fig, B, dt, api)   body3d.js, after DC3D and its stance: api { place(fo, B, arm, fist, handQ, pole), limb(B, arm) }
 *   hipZ(fig, rig)          the hips' z of DC3D's own pose (work3d.js)
 *   info(fig) -> { take, t, w, act, err: [right, left hand off its place, world units], wrist: how far the right one is [bent, turned] from the forearm, shield: its face's angle from the foe } | null
 *
 * The clip's channels are in the fight's frame (+Z to the foe) in leg and arm lengths (blows.py says which). The feet stand where the clip
 * plants them, the legs are worked out to them; the sword goes the clip's way whatever the arm does; the shield is strapped to the forearm: it goes with it,
 * and is only turned about it as a forearm turns. The clock: a figure keeps its own (S.lag): after a late frame it goes on faster for a while, never
 * further than 0.04 s or a third over the frames' own pace at once, so an arm does not leap.
 * ========================================================================== */
(function () {
  'use strict';
  var ROWS = {
    warden: { clip: 'fight_warden', yaw: 0.55, near: true, blows: ['cut', 'over', 'back'], special: { 'Shield Slam': 'bash' }, shield: { lean: -1.55, along: 0.55, up: -0.07, off: 0.045 } },
    vow: { clip: 'fight_vow', yaw: 0.6, near: 0.38, fist: true, turn: Math.PI / 2, block: 1.6, blows: ['swing', 'smash', 'back'], special: { 'Judgement': 'judge' }, shield: { lean: -1.55, along: 0.55, up: 0, off: 0.045 } },
    lantern: { clip: 'fight_lantern', yaw: 0.55, near: 0.36, fist: true, skirt: 1, blows: ['strike', 'back', 'sweep'], special: { 'Smite': 'smite' } },
    pyro: { clip: 'fight_pyro', yaw: 0.5, blows: ['swat'], casts: ['hurl', 'thrust'], special: { Cinderfall: 'cinder' }, round: true, clear: true },
    hex: { clip: 'fight_hex', yaw: 0.5, blows: ['jab'], casts: ['circle', 'claw'], special: {}, round: true },
    stalker: { clip: 'fight_stalker', yaw: 0.55, bow: true, dodge: true, blows: ['shot', 'step', 'snap'], special: { 'Aimed Shot': 'aimed' } }
  };
  var T = null, K = null, FADE = 0.16, IN = 0.25, GIVE = 0.45;
  function setup() {
    if (T) return true; if (!window.THREE) return false; T = window.THREE;
    var v = function () { return new T.Vector3(); }, q = function () { return new T.Quaternion(); };
    K = { fist: v(), y: v(), sh: v(), el: v(), d: v(), n: v(), u: v(), x: v(), b: v(), A: v(), H: v(), k: v(), P: v(), X: v(), Y: v(), Z: v(), L: v(), qo: q(), qy: q(), qf: q(), hq: q(), cq: q(), tq: q(), nq: q(), q1: q(), q2: q(), q3: q(), blade: q(), rel: q(), hand: q(), handL: q(), M: new T.Matrix4(), M2: new T.Matrix4(), e: new T.Euler(0, 0, 0, 'YXZ'), p: [0, 0, 0], p2: [0, 0, 0] };
    return true;
  }
  function row(cls) { return API.off ? null : ROWS[cls] || null; }
  function clipOf(R) {
    var C = R && window.AFKMotion ? window.AFKMotion.clip(R.clip) : null;
    if (C && !C.by) { C.by = {}; C.takes.forEach(function (t) { C.by[t.name] = t; }); }
    return C;
  }
  function on(fig, cls, yes, low) {
    var R = row(cls), S = fig.fight; if (!R || !window.AFKMotion) { if (S) S.on = false; return; }
    if (!S) { if (!yes) return; S = fig.fight = { R: R, w: 1, take: 'guard', t: 0, fade: 1, from: null, lag: 0, av: 1 / 60, rate: 1, life: 0, n: 0, act: 0, re: [], since: 9, out: null, k: 1 }; }
    if (S.R !== R) { S.take = 'guard'; S.t = 0; S.fade = 1; S.from = S.out = S.next = S.off = S.lw = null; }   // (another class's hero in his place)
    S.R = R; S.on = !!yes; S.foe = low && !R.bow ? low : null; clipOf(R);
  }
  function ready(fig) { var S = fig && fig.fight; return S && S.on && fig.afkBody && armed(fig.afkBody, S.R) && S.w > 0.5 ? clipOf(S.R) : null; }
  function armed(B, R) { return R.bow ? B.shown.bow && window.AFKFightBow : B.shown.weapon; }
  function cast(fig, special) { var S = fig && fig.fight; return S && S.R.casts && !S.R.bow ? strike(fig, special, 0, S.R.casts) : null; }
  // (how: a caster's `casts`, or for an archer aim(out) -> the foe's place now, world; false: none)
  function strike(fig, special, dist, how) {
    var C = ready(fig), S = fig && fig.fight; if (!C) return null;
    if (S.R.bow) { S.aim = how || null; return window.AFKFightBow.strike(S, C, special, begin); }
    var casts = Array.isArray(how) ? how : null;
    var name = S.R.special[special] || (casts ? casts[(S.c || 0) % casts.length] : S.R.blows[S.n % S.R.blows.length]), K1 = C.by[name]; if (!K1) return null;
    var left = busy(fig); if (left > 0) return Math.max(0.05, S.take !== 'guard' && S.t < 0 ? -S.t / S.rate : 0.05);   // (a blow is never cut off by the next: it lands with the one under way)
    if (!S.R.special[special]) { if (casts) S.c = (S.c || 0) + 1; else S.n++; }
    // (a hasted hero's blows come closer together: the whole of one is played that much faster, so its recovery is seen)
    var gap = S.since; S.rate = Math.max(1, Math.min(1.5, 1.35 / Math.max(0.5, gap))); S.since = 0;
    // (the step as long as the way to the foe asks, within what the legs give)
    var L = fig.afkBody.fk ? fig.afkBody.fk.len : 0.41; S.k = !dist || !K1.go ? 1 : Math.max(0.85, Math.min(K1.kind === 'bash' ? 1.2 : 1.45, (dist / L - K1.far + K1.go) / K1.go));
    aimLow(fig, S, C, K1, casts); begin(S, name, K1.first); return -K1.first / S.rate;
  }
  // (a low foe: how far down this blow goes, once for all of it)
  function aimLow(fig, S, C, K1, casts) { S.lw = null; if (S.foe && !casts && !S.R.casts && window.AFKFightLow && fig.afkBody.fk && fig.afkBody.fk.arm) window.AFKFightLow.plan(S, C, K1, fig.afkBody.fk, fig.afkBody); }
  function busy(fig) { var S = fig && fig.fight, C = S && clipOf(S.R), t = C && C.by[S.take]; return !t || t.kind === 'guard' || t.kind === 'off' || S.t >= t.free ? 0 : (t.free - S.t) / S.rate; }
  function begin(S, name, t) { S.from = S.out ? copy(S.out, S.from) : null; S.fade = S.from ? 0 : 1; S.take = name; S.t = t; }
  function owns(fig, special) { var S = fig && fig.fight; return !!(S && S.R.special[special] && ready(fig)); }
  function react(fig, kind, at) { var S = fig && fig.fight; if (!S || !S.on || kind === 'dodge' && !S.R.dodge) return; if (S.re.length > 3) S.re.shift(); S.re.push({ kind: kind, t: -Math.max(0, at || 0), t0: Math.max(-0.18, -Math.max(0, at || 0)), side: S.re.n = -(S.re.n || 1) }); }
  function copy(a, o) { o = o || {}; for (var k in a) { if (k === 'of') continue; var s = a[k], d = o[k] || (o[k] = new Float64Array(s.length)); for (var i = 0; i < s.length; i++) d[i] = s[i]; } return o; }
  function sm(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
  // two poses' channels between each other: places straight, turns the short way
  function between(a, b, u, o) {
    for (var k in b) {
      if (k === 'of') continue; var x = a[k], y = b[k], n = y.length, d = o[k] || (o[k] = new Float64Array(n)), s = 1, l = 0, i;
      if (n === 4) { for (i = 0; i < 4; i++) l += x[i] * y[i]; if (l < 0) s = -1; l = 0; }
      for (i = 0; i < n; i++) { d[i] = x[i] * s * (1 - u) + y[i] * u; l += d[i] * d[i]; }
      if (n === 4 || k === 're' || k === 'le' || k === 'sn') { l = Math.sqrt(l) || 1; for (i = 0; i < n; i++) d[i] /= l; }
    }
    return o;
  }
  // ---- the clock and the channels of this moment
  function advance(S, C, dt) {
    if (dt <= 0) return C.by[S.take];   // (a stopped clock: he stands still, what he is behind is made up later)
    S.av += (Math.min(0.1, dt) - S.av) * 0.1; S.lag = Math.min(1, S.lag + dt); var st = Math.min(S.lag, Math.max(0.04, S.av * 1.33)); S.lag -= st; S.st = st;
    S.life += st; S.since += st; S.w = Math.max(0, Math.min(1, S.w + (S.on ? st : -st) / IN)); S.fade = Math.min(1, S.fade + st * S.rate / FADE);
    var tk = C.by[S.take]; if (tk.kind !== 'guard') { var t0 = S.t; S.t += st * S.rate; if (S.R.bow && t0 < 0 && S.t >= 0 && !S.gone && S.wait < 0.1) { S.wait += st; S.t = -0.001; } if (S.after && S.t >= 0) { S.rate = S.after; S.after = 0; } if (S.next && S.t >= tk.free) { var nx = S.next; S.next = null; S.rate = nx.rate; begin(S, nx.name, C.by[nx.name].first); tk = C.by[nx.name]; } else if (S.t >= tk.last) { S.take = 'guard'; S.t = 0; tk = C.by.guard; } }
    var going = tk.kind !== 'guard' && S.t < tk.last - 0.3 ? 1 : 0; S.act += (going - S.act) * (1 - Math.exp(-st / 0.12));
    // (a lantern is lifted between two blows: not begun before the last one is through, given up for the next)
    S.calm = (S.calm == null ? 1 : S.calm) + ((tk.kind === 'guard' || S.t > 0.3 ? 1 : 0) - (S.calm == null ? 1 : S.calm)) * (1 - Math.exp(-st / 0.1));
    for (var i = S.re.length - 1; i >= 0; i--) { if (S.re[i].kind === 'raise' && S.re[i].t < 0.05 && S.calm < 0.7) continue; S.re[i].t += st; if (S.re[i].t > (LONG[S.re[i].kind] || 0.9)) S.re.splice(i, 1); }
    return tk;
  }
  function channels(S, C, dt, B) {
    var tk = S.tk = advance(S, C, dt), a = window.AFKMotion.sample(tk, tk.kind === 'guard' ? 0 : S.t, S.smp || (S.smp = {})), o = S.out || (S.out = {});
    if (tk.kind !== 'guard' && S.k !== 1) { var g = C.by.guard.ch; if (g) { a.hp[2] = g.hp[2] + (a.hp[2] - g.hp[2]) * S.k; a.fl[2] = g.fl[2] + (a.fl[2] - g.fl[2]) * S.k; a.fr[2] = g.fr[2] + (a.fr[2] - g.fr[2]) * S.k; } }
    if ((S.foe || S.low || S.lw) && window.AFKFightLow) window.AFKFightLow.lay(S, C, tk, a, B);   // (a low foe)
    if (S.fade < 1 && S.from) between(S.from, a, sm(S.fade), o); else copy(a, o);
    if (S.R.layer) S.R.layer(S, C, o);
    return o;
  }
  var LONG = { raise: 1.3, breath: 1.1 };   // (how long a move laid over the rest lasts, where it is longer than a flinch)
  // a breath, the weight going from foot to foot, the sword and the shield alive in it; less of it while he strikes
  var ADD = { hx: 0, hy: 0, hz: 0, cp: 0, cy: 0, cr: 0, np: 0, fx: 0, fy: 0, fz: 0, bp: 0, by: 0, lx: 0, ly: 0, lz: 0, sp: 0 };
  function living(S) {
    var t = S.life, k = 1 - 0.85 * S.act, br = Math.sin(t * 2.0), b2 = Math.sin(t * 2.0 - 0.8), sw = Math.sin(t * 0.83) + 0.35 * Math.sin(t * 1.71 + 1), D = ADD;
    D.hx = sw * 0.011 * k; D.hz = Math.sin(t * 0.61 + 0.7) * 0.012 * k; D.hy = (br * 0.004 - Math.abs(sw) * 0.004) * k;
    D.cp = b2 * 0.016 * k; D.cy = Math.sin(t * 0.83 - 0.5) * 0.022 * k; D.cr = sw * -0.01 * k; D.np = -b2 * 0.012 * k;
    D.fx = 0; D.fy = b2 * 0.01 * k; D.fz = Math.sin(t * 0.83 + 0.9) * 0.014 * k; D.bp = Math.sin(t * 1.27) * 0.035 * k; D.by = Math.sin(t * 0.71 + 2) * 0.04 * k;
    D.lx = 0; D.ly = b2 * 0.012 * k; D.lz = Math.sin(t * 0.61) * 0.01 * k; D.sp = 0;
    for (var i = 0; i < S.re.length; i++) {
      var R = S.re[i], u = R.t, q = 1 - 0.55 * S.act, go = u < 0 ? 0 : sm(u / 0.06) * Math.exp(-Math.max(0, u - 0.06) / 0.13), up;
      if (R.kind === 'raise') {
        up = sm(u / 0.3) * (1 - sm((u - 0.75) / 0.5)) * S.calm;
        D.lx -= 0.02 * up; D.ly += 0.72 * up; D.lz += 0.12 * up; D.cp -= 0.1 * up; D.np -= 0.12 * up; D.hy += 0.02 * up;
      } else if (R.kind === 'breath') {
        // (breath drawn in, the chest up and back; then maw and chest thrown at the foe, held while the fire lasts)
        up = sm((u + 0.3) / 0.24) * (1 - sm((u + 0.06) / 0.12)); go = sm((u + 0.06) / 0.14) * (1 - sm((u - 0.38) / 0.5));
        D.cp += 0.32 * go - 0.16 * up; D.np += -0.12 * go - 0.12 * up; D.hz += 0.09 * go - 0.03 * up; D.hy -= 0.03 * go; D.cy -= 0.1 * go; D.lx += 0.12 * go; D.lz -= 0.06 * go; D.fx -= 0.08 * go; D.fz -= 0.12 * go;
      } else if (R.kind === 'block') {
        // (up before the blow comes, taking it, a short give, down again)
        up = sm((u - R.t0) / Math.max(0.09, -R.t0 - 0.02)) * (1 - sm((u - 0.16) / 0.4)) * q * (1 + ((S.R.block || 1) - 1) * (1 - S.act)); go *= q;
        D.ly += 0.13 * up; D.lz += 0.1 * up - 0.24 * go; D.lx += 0.03 * up; D.sp += 0.12 * up - 0.16 * go; D.hy -= 0.03 * up + 0.035 * go; D.hz -= 0.055 * go; D.cp += 0.07 * up - 0.13 * go; D.cy += 0.05 * go; D.np += 0.05 * up; D.fz -= 0.05 * go; D.bp -= 0.12 * go;
      } else if (R.kind === 'dodge') {
        // (out of the blow's way before it comes: back on the rear foot, the chest leant off it, then up again)
        up = sm((u - R.t0) / Math.max(0.1, -R.t0)) * (1 - sm((u - 0.1) / 0.42)) * (1 - 0.7 * S.act); D.hz -= 0.17 * up; D.hy -= 0.075 * up; D.hx += 0.05 * R.side * up; D.cr += 0.24 * up; D.cy -= 0.1 * R.side * up; D.cp -= 0.06 * up; D.ly += 0.05 * up; D.lz -= 0.06 * up;
      } else if (S.R.hurt) S.R.hurt(D, go * q, R.side);
      else {
        go *= q; D.hz -= 0.085 * go; D.hy -= 0.035 * go; D.cp -= 0.27 * go; D.cy += 0.2 * R.side * go; D.cr += 0.06 * R.side * go; D.np += 0.2 * go; D.ly -= 0.04 * go; D.lz -= 0.07 * go; D.fy -= 0.05 * go; D.bp += 0.16 * go;
      }
    }
    if (S.R.live) S.R.live(S, D);
    return D;
  }
  // ---- the rig: DC3D's own joints kept and put back
  function kit(fig, B) {
    var E = B.e, J = B.fk; if (J) return J; var r = E.rig, O = fig.h.object3D;
    if (!r.arms || r.arms.length < 2 || !r.legs || r.legs.length < 2 || !r.legs[0].ankle || !r.legs[1].ankle || !r.hips || !r.torso || !r.head || !r.weapon && !r.bowPiv) return null;
    var by = function (s) { return r.arms[0].s === s ? r.arms[0] : r.arms[1]; }, Rr = by(-1), Ll = by(1), sg = r.shield && r.shield.isObject3D && B.shown.shield ? r.shield : null;
    J = { O: O, r: r, R: Rr, L: Ll, sg: sg, list: [r.hips, r.torso, r.head, Rr.sh, Rr.el, Rr.hand, Ll.sh, Ll.el, Ll.hand], pos: [r.hips], legs: r.legs, saved: false, hz0: 0 };
    r.legs.forEach(function (g) { J.list.push(g.hip, g.knee, g.ankle); }); if (sg) { J.list.push(sg); J.pos.push(sg); } if (r.bowPiv && B.shown.bow) J.list.push(r.bowPiv);
    if (fig.fight.R.kit) fig.fight.R.kit(J, B);
    J.q = J.list.map(function () { return new T.Quaternion(); }); J.p = J.pos.map(function () { return new T.Vector3(); }); J.hold = new T.Vector3();
    O.updateWorldMatrix(true, true); var ws = O.getWorldScale(new T.Vector3()).x, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    J.leg = r.legs.map(function (g) { g.hip.getWorldPosition(a); g.knee.getWorldPosition(b); g.ankle.getWorldPosition(c); return [a.distanceTo(b) / ws, b.distanceTo(c) / ws]; });
    J.len = J.leg[0][0] + J.leg[0][1]; J.hs = r.hips.parent.getWorldScale(new T.Vector3()).y / ws; J.hipY = (r.hipY || r.hips.position.y) * J.hs; J.ank = Math.max(0.006, r.afkAnkleY || 0);
    // (the shield's middle in its frame: the art hangs a little off the frame's origin)
    if (sg) sg.children.forEach(function (m) { if (/^afkGear:/.test(m.name)) { m.geometry.computeBoundingBox(); m.updateMatrix(); J.mid = m.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(m.matrix); } });
    return (B.fk = J);
  }
  function undo(fig) {
    var B = fig && fig.afkBody, J = B && B.fk; if (!J || !J.saved) return; J.saved = false;
    if (B.e.dying >= 0 || fig.h.e !== B.e) return;   // (a fall is DC3D's: it goes on from the pose he was struck in)
    var i; for (i = 0; i < J.list.length; i++) J.list[i].quaternion.copy(J.q[i]); for (i = 0; i < J.pos.length; i++) J.pos[i].position.copy(J.p[i]); if (B.e.holder) B.e.holder.position.copy(J.hold);
  }
  // where the hips stand by DC3D's own pose (work3d.js asks, whatever stands over it)
  function hipZ(fig, r) { var J = fig.afkBody && fig.afkBody.fk; return J && J.saved ? J.p[0].z : r.hips.position.z; }
  function rotY(v, s, c, o) { var x = v[0], z = v[2]; o[0] = x * c + z * s; o[1] = v[1]; o[2] = z * c - x * s; return o; }
  function basis(o, x, y, z) { return o.setFromRotationMatrix(K.M.makeBasis(x, y, z)); }
  function pose(fig, B, dt, api) {
    var S = fig.fight; if (!S || !setup()) return; var C = clipOf(S.R), st = fig.h.state; if (!C) return;
    if (B.e.dying >= 0 || st === 'death' || st === 'dead' || st === 'gone' || st === 'fade') { S.take = 'guard'; S.t = 0; S.next = null; S.re.length = 0; S.w = 0; S.out = null; S.from = null; S.fade = 1; return; }
    if (!armed(B, S.R)) return; var up = st === 'spawn'; if (up) S.w = 0;
    var c = channels(S, C, Math.max(0, dt || 0), B); if (S.w <= 0 || up) { if (S.R.turn) turnArt(B, 0); if (S.R.skirt && B.skirt) B.skirt.open = 0; if (!S.on && S.take === 'guard') fig.fight = null; return; }
    var J = kit(fig, B); if (!J) return; var i, w = sm(S.w), D = living(S), r = J.r, O = fig.h.object3D, fo = O, yaw = S.R.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw), hs = J.hs, L = J.len;
    if (!J.saved) { for (i = 0; i < J.list.length; i++) J.q[i].copy(J.list[i].quaternion); for (i = 0; i < J.pos.length; i++) J.p[i].copy(J.pos[i].position); J.hold.copy(B.e.holder.position); J.saved = true; }
    B.e.holder.position.set(0, J.hold.y, 0);   // (DC3D's own lunge: here the feet take the step)
    // hips, chest, head
    var hp = K.p; hp[0] = c.hp[0] * L + D.hx * L; hp[1] = 0; hp[2] = c.hp[2] * L + D.hz * L; rotY(hp, sy, cy, hp);
    r.hips.position.set(hp[0] / hs, (J.hipY + (c.hp[1] + D.hy) * L) / hs, hp[2] / hs);
    K.qy.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    K.hq.fromArray(c.hq).premultiply(K.qy); r.hips.quaternion.copy(K.hq);
    K.tq.fromArray(c.tq).multiply(K.q1.setFromEuler(K.e.set(D.cp, D.cy, D.cr))); r.torso.quaternion.copy(K.tq); K.cq.copy(K.hq).multiply(K.tq);
    K.nq.fromArray(c.nq).multiply(K.q1.setFromEuler(K.e.set(D.np, -D.cy * 0.8, -D.cr))); r.head.quaternion.copy(K.nq);
    fo.updateWorldMatrix(true, false); r.hips.parent.updateWorldMatrix(true, false); r.hips.updateMatrixWorld(true); fo.getWorldQuaternion(K.qo); K.qf.copy(K.qo).multiply(K.qy);
    legs(J, c, yaw, sy, cy, L, hs, O);
    // the sword arm: the fist where the clip has it from this body's own shoulder, the sword turned the clip's way
    var A = J.R, lm = api.limb(B, A), ws = J.R.sh.getWorldScale(K.X).x; J.arm = (lm.len + lm.fist.length()) * ws; J.lmR = lm;
    A.sh.getWorldPosition(K.sh); K.fist.set(c.rh[0] + D.fx, c.rh[1] + D.fy, c.rh[2] + D.fz); var l, m, e0 = 0, e1 = 0;
    if (S.R.bow) { lm = api.limb(B, J.L); J.armL = (lm.len + lm.fist.length()) * ws; m = window.AFKFightBow.arms(fig, S, J, c, D, api, B, K, Math.max(0, dt || 0)); if (m) { e0 = m[0]; e1 = m[1]; } blend(J, B, r, w); S.err0 = e0; S.err1 = e1; J.c = c; return; }
    if (S.R.arm0) e0 = S.R.arm0(S, J, c, D, B, fo, api); else {
    l = K.fist.length(); m = reach(l); K.fist.multiplyScalar(m / l * J.arm).applyQuaternion(K.cq).applyQuaternion(K.qo).add(K.sh);
    if (!J.rel) { A.hand.getWorldQuaternion(K.q1).invert(); r.weapon.getWorldQuaternion(K.q2); J.rel = K.q1.multiply(K.q2).invert().clone(); if (S.R.fist) J.rel.premultiply(K.q2.set(0, 1, 0, 0)); }
    if (S.R.turn) turnArt(B, S.R.turn * w); if (S.R.skirt && B.skirt) B.skirt.open = S.R.skirt * w;
    K.blade.fromArray(c.bq); if (D.bp || D.by) K.blade.multiply(K.q1.setFromEuler(K.e.set(D.bp, 0, D.by))); K.hand.copy(K.qf).multiply(K.blade).multiply(J.rel);
    K.b.fromArray(c.re).applyQuaternion(K.cq); K.p2[0] = K.b.x; K.p2[1] = K.b.y; K.p2[2] = K.b.z; if (S.R.clear) offFloor(J, B, A, lm, O); wristIn(K.fist, K.hand, lm, K.sh, ws); if (S.R.round) K.y.set(0, 1, 0).applyQuaternion(K.blade).applyQuaternion(K.qf);
    e0 = api.place(fo, B, A, K.fist, S.R.round ? handRound : handR, K.p2); }
    if (S.R.arm1) e1 = S.R.arm1(S, J, c, D, B, fo, api); else {
    // the shield arm
    A = J.L; A.sh.getWorldPosition(K.sh); K.fist.set(c.lh[0] + D.lx, c.lh[1] + D.ly, c.lh[2] + D.lz); l = K.fist.length(); m = l < 0.8 ? l : 0.8 + 0.15 * (1 - Math.exp(-(l - 0.8) / 0.15)); K.fist.multiplyScalar(m / l * J.arm).applyQuaternion(K.qf).add(K.sh);
    K.n.set(c.sn[0], c.sn[1] + D.sp, c.sn[2]).normalize().applyQuaternion(K.qf); rotY(c.le, sy, cy, K.p2); J.f = K.n; J.H = B.hands[1]; LJ = J;
    e1 = api.place(fo, B, A, K.fist, J.H ? handL : null, K.p2); }
    if (J.sg && S.R.shield) strap(J, S.R.shield, A, w);
    blend(J, B, r, w); S.err0 = e0; S.err1 = e1; J.c = c; var hq = J.R.hand.quaternion; S.wrist = [2 * Math.acos(Math.min(1, Math.hypot(hq.w, hq.y))), 2 * Math.atan2(hq.y, hq.w)]; if (S.wrist[1] > Math.PI) S.wrist[1] -= 2 * Math.PI; if (S.wrist[1] < -Math.PI) S.wrist[1] += 2 * Math.PI;
  }
  function blend(J, B, r, w) {
    var i; if (w < 1) { for (i = 0; i < J.list.length; i++) J.list[i].quaternion.copy(K.q1.copy(J.q[i]).slerp(J.list[i].quaternion, w)); for (i = 0; i < J.pos.length; i++) J.pos[i].position.lerpVectors(J.p[i], K.X.copy(J.pos[i].position), w); B.e.holder.position.lerpVectors(J.hold, K.X.copy(B.e.holder.position), w); r.hips.updateMatrixWorld(true); }
  }
  function turnArt(B, a) { var m = B.haftArt; if (m === undefined) { m = null; B.gear.forEach(function (g) { if (g.name === 'afkGear:' + B.shown.weapon) m = g; }); B.haftArt = m; } if (m) m.rotation.y = a; }
  // (no arm is stretched out straight: past 0.9 of its length the way gets shorter and shorter, 0.985 at the most)
  function reach(l) { return l < 0.88 ? Math.max(0.3, l) : 0.88 + 0.1 * (1 - Math.exp(-(l - 0.88) / 0.1)); }
  // the wrist no further from the shoulder than the arm is long with the elbow still bent: the hand's own length lies across the arm in a cut
  function wristIn(fist, hq, lm, sh, ws) {
    K.L.copy(lm.fist).multiplyScalar(ws).applyQuaternion(hq); K.X.copy(fist).sub(K.L).sub(sh); var d = K.X.length(), M = lm.len * ws, u = d / M; if (u <= 0.86) return;
    fist.addScaledVector(K.X, (0.86 + 0.115 * (1 - Math.exp(-(u - 0.86) / 0.115))) / u - 1);
  }
  function handR(e, q) { return q.copy(K.hand); }
  // a round handle: the hand turned about it until the forearm runs into it as straight as it can (less so where the two are nearly in line: no way round says much there)
  function handRound(e, q) {
    q.copy(K.hand); K.d.set(0, -1, 0).applyQuaternion(e); K.u.set(0, -1, 0).applyQuaternion(q); K.d.addScaledVector(K.y, -K.d.dot(K.y)); K.u.addScaledVector(K.y, -K.u.dot(K.y));
    var l = K.d.length() * K.u.length(); if (l < 1e-4) return q; var a = Math.atan2(K.x.crossVectors(K.u, K.d).dot(K.y), K.u.dot(K.d)); return q.premultiply(K.q3.setFromAxisAngle(K.y, a * sm(K.d.length() / 0.45)));
  }
  // a long staff's foot and head over the ground: the fist goes up by what is missing
  function offFloor(J, B, A, lm, O) {
    if (!J.ends) { var m = null; B.gear.forEach(function (g) { if (g.name === 'afkGear:' + B.shown.weapon) m = g; }); if (!m) return; m.geometry.computeBoundingBox(); m.updateWorldMatrix(true, false); var b = m.geometry.boundingBox, f = m.worldToLocal(A.hand.localToWorld(K.X.copy(lm.fist))).y, s = m.getWorldScale(K.Y).y; J.ends = [(f - b.min.y) * s, (b.max.y - f) * s]; }
    var y = K.X.set(0, 1, 0).applyQuaternion(K.blade).y, low = K.fist.y - Math.max(y * J.ends[0], -y * J.ends[1]) - O.getWorldPosition(K.X).y, e = 0.02, s1 = 0.012 - low; K.fist.y += s1 > e ? s1 : s1 < -e ? 0 : (s1 + e) * (s1 + e) / (4 * e);
  }
  // the hand on the strap: straight on from the forearm, the palm to the body, the back of the hand to the shield
  var LJ = null;
  function handL(e, q) {
    var H = LJ.H; K.d.set(0, -1, 0).applyQuaternion(e); K.u.copy(LJ.f).addScaledVector(K.d, -LJ.f.dot(K.d)).normalize().negate();
    basis(K.q1, K.x.crossVectors(K.d, K.u), K.d, K.u);
    if (!H.fj) { K.X.crossVectors(H.d, H.n); H.fj = basis(new T.Quaternion(), K.X, H.d, H.n).invert(); }
    return q.copy(K.q1).multiply(H.fj);
  }
  // the shield on its forearm: its face as asked, but always square to the arm it is strapped to
  function strap(J, F, A, w) {
    var sg = J.sg; A.el.getWorldPosition(K.el); K.A.copy(K.fist); K.d.copy(K.A).sub(K.el); var len = K.d.length(); K.d.multiplyScalar(1 / len); K.n.addScaledVector(K.d, -K.n.dot(K.d)).normalize();
    // (upright, as far as the straps give: the forearm may lie up to 0.45 more or less across it than in the guard)
    K.b.crossVectors(K.n, K.d); var a = Math.atan2(K.b.y, K.d.y) - F.lean; a -= 2 * Math.PI * Math.round(a / (2 * Math.PI)); a = F.lean + GIVE * Math.tanh(a / GIVE); K.u.copy(K.d).multiplyScalar(Math.cos(a)).addScaledVector(K.b, Math.sin(a));
    K.Y.copy(K.n).negate(); K.X.crossVectors(K.Y, K.u); basis(K.q1, K.X, K.Y, K.u); A.el.getWorldQuaternion(K.q2).invert(); sg.quaternion.copy(K.q2).multiply(K.q1);
    // (its middle from the fist, which never moves on it: what gives is the forearm's end behind it)
    var ws = sg.getWorldScale(K.L).x, mt = 0.86 / 1.75, back = -len * (1 - F.along); K.P.copy(K.A).addScaledVector(K.u, back * Math.cos(F.lean) + F.up * mt).addScaledVector(K.X, back * Math.sin(F.lean)).addScaledVector(K.n, F.off * mt);
    if (J.mid) K.P.addScaledVector(K.X, -J.mid.x * ws).addScaledVector(K.u, -J.mid.z * ws);
    (J.face || (J.face = new T.Vector3())).copy(K.n); A.el.worldToLocal(K.P); sg.position.copy(K.P); sg.updateMatrixWorld(true);
  }
  // the legs to the feet where they stand: the knee where two lengths meet, over the foot; the sole turned as the clip's foot is
  function legs(J, c, yaw, sy, cy, L, hs, O) {
    var q = c.hq, yh = 2 * Math.atan2(q[1], q[3]) + yaw, i, n, low;
    for (n = 0; n < 3; n++) {   // (a leg that comes up short lets the hips down)
      low = 0; for (i = 0; i < 2; i++) { var g = J.legs[i], f = g.s > 0 ? c.fl : c.fr, l1 = J.leg[i][0], l2 = J.leg[i][1]; K.p[0] = f[0] * L; K.p[1] = J.ank + Math.max(0, f[1]) * L; K.p[2] = f[2] * L; rotY(K.p, sy, cy, K.p); O.worldToLocal(g.hip.getWorldPosition(K.H)); K.A.fromArray(K.p).sub(K.H); low = Math.max(low, K.A.length() - (l1 + l2) * 0.992); }
      if (low < 0.0005) break; J.r.hips.position.y -= Math.min(0.08, low * 1.15) / hs; J.r.hips.updateMatrixWorld(true);
    }
    for (i = 0; i < 2; i++) {
      g = J.legs[i]; f = g.s > 0 ? c.fl : c.fr; l1 = J.leg[i][0]; l2 = J.leg[i][1]; var fy = f[3] + yaw, yk = fy * 0.75 + yh * 0.25;
      K.p[0] = f[0] * L; K.p[1] = J.ank + Math.max(0, f[1]) * L; K.p[2] = f[2] * L; rotY(K.p, sy, cy, K.p); O.worldToLocal(g.hip.getWorldPosition(K.H)); K.A.fromArray(K.p).sub(K.H);
      var d0 = K.A.length(), d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min((l1 + l2) * 0.9985, d0)); K.A.multiplyScalar(1 / (d0 || 1));
      K.P.set(Math.sin(yk), 0.15, Math.cos(yk)); K.P.addScaledVector(K.A, -K.P.dot(K.A)).normalize(); var ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
      K.Y.copy(K.A).multiplyScalar(-ca).addScaledVector(K.P, -sa); K.Z.copy(K.P).addScaledVector(K.Y, -K.P.dot(K.Y)).normalize(); K.X.crossVectors(K.Y, K.Z);
      g.hip.parent.getWorldQuaternion(K.q1).invert(); g.hip.quaternion.copy(K.q1.multiply(K.qo).multiply(basis(K.q2, K.X, K.Y, K.Z)));
      g.knee.rotation.set(Math.PI - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))), 0, 0); g.hip.updateMatrixWorld(true);
      g.ankle.parent.getWorldQuaternion(K.q1).invert(); g.ankle.quaternion.copy(K.q1.multiply(K.qo).multiply(K.q2.setFromEuler(K.e.set(f[4], fy, 0)))); g.ankle.updateMatrixWorld(true);
    }
  }
  function info(fig) {
    var S = fig && fig.fight, J = fig && fig.afkBody && fig.afkBody.fk; if (!S) return null;
    var f = null; if (J && J.face) { var a = fig.h.object3D.rotation.y + S.R.yaw; f = Math.acos(Math.max(-1, Math.min(1, J.face.x * Math.sin(a) + J.face.z * Math.cos(a)))); }
    return { near: S.R.near === true ? 0.2 : S.R.near || 0, bow: S.R.bow ? window.AFKFightBow && window.AFKFightBow.info(fig) : null, take: S.take, t: S.t, w: S.w, act: S.act, rate: S.rate, low: S.low || 0, down: S.lw ? S.lw.u : 0, err: [S.err0, S.err1], wrist: S.wrist, shield: f, arm: J && J.arm, feet: J && J.c && [J.c.fr, J.c.fl], leg: J && J.len, ready: !!ready(fig) };
  }
  var API = { kit: function () { setup(); return K; }, begin: begin, aimLow: aimLow, ready: ready, reach: reach, wristIn: wristIn, sm: sm, between: between,   // (for fight_hands3d.js)
    ROWS: ROWS, off: false, on: on, undo: undo, strike: strike, cast: cast, busy: busy, react: react, pose: pose, info: info, hipZ: hipZ, owns: owns };
  window.AFKFight = API;
})();
