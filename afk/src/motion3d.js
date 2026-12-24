/* ==========================================================================
 * DEPTHCRAWL AFK - motion3d.js  (recorded motion for the people's rig: clips made by tools/afk-motion; no THREE, no rules, no DOM but the loader)
 * ==========================================================================
 * One classic script, one global: AFKMotion. work3d.js asks it for the pose of a moment; the rig itself is work3d's.
 *
 * A clip is afk/art/motion/<name>.js: (window.AFKMotionData = window.AFKMotionData || {})[name] = { first, last (seconds around the
 * impact at 0), t: [key times], n: {channel: width}, ch: {channel: flat numbers}, leg, arm, and for a tool: a (roll axis), strike,
 * top, stick, two }. Loaded by script injection on demand (file:// works); a missing file is fine: clip() stays null and the
 * caller keeps its own keys. The channels are free of any skeleton's sizes (retarget.py says how): lengths of the lower body in
 * leg lengths, of the arms in arm lengths, turns from the rest pose in the figure's frame (+Y up, +Z ahead, +X its left).
 *
 *   AFKMotion.clip(name, onReady) -> the clip or null (asked for; onReady(name) when it has come)
 *   AFKMotion.sample(clip, t, out) -> out   every channel at t: a cubic through the keys (tangents by differences, as retarget.py
 *                                           measured its error), quaternions made unit
 *   AFKMotion.body(clip, t, M, vr, life, out) -> out   the pose for one body. M: { leg, arm (world units: hip joint to ankle, shoulder
 *                             to fist), hipY (the standing hips' height), ankY }. vr: this stroke's small differences (vary), life: the
 *                             clock for breath between strokes. out: hip [x, y, z], hq, tq, nq (quaternions [x, y, z, w]), cq = hq * tq,
 *                             foot [l, r] { x, y, z, yaw, pitch }, rh / lh the fists from their shoulders (figure frame, world units),
 *                             re / le the elbows' side (figure frame), tv the haft and tf the striking face, rest 0..1 (between strokes)
 *   A clip with `takes` (retake.py, v: 2): several strokes of one recorded take; sample / body take one of clip.takes. kind 'strike' or 'loop'
 *                             (0 .. last, the impact at 0), beat (the seconds a stroke likes to have), plant, fish: see retake.py. body adds bd (a rod's bend)
 *   AFKMotion.vary(clip, stroke) -> vr    small differences from stroke to stroke, the same for the same stroke number
 *   AFKMotion.off = true (or window.__afkOldChop, or ?oldchop in the address): the callers keep to their own keys
 * ========================================================================== */
(function (root) {
  'use strict';
  var ST = {}, WAIT = {};
  function off() { return !!(API.off || root.__afkOldChop || (root.location && /[?&]oldchop\b/.test(root.location.search || ''))); }
  function clip(name, onReady) {
    var D = root.AFKMotionData;
    if (D && D[name]) { if (!D[name]._ok) (D[name].takes ? prepTakes : prep)(D[name]); return D[name]; }
    if (ST[name] === 'none' || !root.document) return null;
    if (onReady) (WAIT[name] = WAIT[name] || []).push(onReady);
    if (!ST[name]) {
      ST[name] = 'wait';
      var s = root.document.createElement('script'); s.src = 'art/motion/' + name + '.js';
      var done = function (ok) { ST[name] = ok && root.AFKMotionData && root.AFKMotionData[name] ? 'ok' : 'none'; var l = WAIT[name] || []; WAIT[name] = []; l.forEach(function (f) { try { f(name); } catch (e) {} }); };
      s.onload = function () { done(true); }; s.onerror = function () { done(false); };
      root.document.head.appendChild(s);
    }
    return null;
  }
  // a clip of several strokes (retake.py, v: 2): each stroke a clip of its own (C.takes[i]: what they share copied in), any may follow any
  function prepTakes(C) {
    C.takes.forEach(function (K, i) { for (var k in C) if (k !== 'takes' && !(k in K)) K[k] = C[k]; K.i = i; prep(K); });
    C._ok = true;
  }
  // the keys' tangents, once
  function prep(C) {
    var t = C.t, K = t.length, n, c;
    C.m = {};
    for (n in C.ch) {
      var w = C.n[n], y = C.ch[n], m = new Float32Array(K * w);
      for (var k = 0; k < K; k++) {
        var a = k > 0 ? k - 1 : 0, b = k < K - 1 ? k + 1 : K - 1, d = t[b] - t[a];
        for (c = 0; c < w; c++) m[k * w + c] = (y[b * w + c] - y[a * w + c]) / d;
      }
      C.m[n] = m;
    }
    C._ok = true; C._i = 0;
  }
  function sample(C, t, out) {
    var T = C.t, K = T.length, i = C._i;
    t = t < T[0] ? T[0] : t > T[K - 1] ? T[K - 1] : t;
    if (i > K - 2 || T[i] > t) i = 0;
    while (i < K - 2 && T[i + 1] <= t) i++;
    C._i = i;
    var h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    var a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c = -2 * u3 + 3 * u2, d = (u3 - u2) * h;
    out = out || {};
    if (out.of !== C) { for (var x in out) if (!C.ch[x]) delete out[x]; out.of = C; }   // (what another clip said and this one does not: the pot's round stayed for the fishing after it, the rod held behind the back)
    for (var n in C.ch) {
      var w = C.n[n], y = C.ch[n], m = C.m[n], o = out[n] || (out[n] = new Float64Array(w)), p = i * w, q = p + w;
      for (var k = 0; k < w; k++) o[k] = a * y[p + k] + b * m[p + k] + c * y[q + k] + d * m[q + k];
      if (w === 4 || n === 'tv' || n === 're' || n === 'le') { var l = 0; for (k = 0; k < w; k++) l += o[k] * o[k]; l = Math.sqrt(l) || 1; for (k = 0; k < w; k++) o[k] /= l; }
    }
    return out;
  }
  // ---- small quaternion and vector kit ([x, y, z, w])
  function qmul(a, b, o) { var ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; }
  function qrot(q, v, o) { var x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3]; var tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx; return o; }
  function qaxis(x, y, z, an, o) { var s = Math.sin(an / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(an / 2); return o; }
  function sstep(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  // this stroke's own way: how far the chest winds back, how high the bit lands, how long the axe waits at the top, how the head tips
  function vary(C, stroke) {
    var s = (stroke | 0) + 1;
    return { wind: (hash(s) - 0.5) * 0.14, dy: (hash(s * 3.7) - 0.5) * 0.05, hold: (hash(s * 5.3) - 0.5) * 0.05, nod: (hash(s * 7.9) - 0.5) * 0.08, lean: (hash(s * 11.3) - 0.5) * 0.04 };
  }
  var SM = {}, Q1 = [0, 0, 0, 1], Q2 = [0, 0, 0, 1], V1 = [0, 0, 0];
  function body(C, t, M, vr, life, out) {
    out = out || {}; vr = vr || {}; life = life || 0;
    // (the wait at the top a little longer or shorter: time held back there)
    var top = C.top != null ? C.top : C.first, stk = C.strike != null ? C.strike : 0;
    var wTop = t < stk ? sstep((t - C.first) / (top - C.first)) : t < 0 ? 1 - sstep((t - stk) / (0 - stk) * 1.6) : 0;   // 1 where the tool is back
    var rest = Math.max(1 - sstep((t - C.first) / 0.25), sstep((t - (C.last - 0.22)) / 0.22));                          // 1 between strokes
    var ts = t + (vr.hold || 0) * (t > top && t < 0 ? Math.sin(Math.PI * (t - top) / (0 - top)) : 0);
    var S = sample(C, ts, SM), L = M.leg, i;
    var br = Math.sin(life * 1.9), br2 = Math.sin(life * 1.9 - 0.9);                                                      // a breath, the shoulders after the belly
    if (C.v === 2) rest = 0;   // (its strokes meet in the recorded pose between two blows: nothing eased, no pause made)
    out.rest = rest; out.wTop = wTop; out.bd = S.bd ? S.bd[0] : 0;
    out.hip = out.hip || [0, 0, 0];
    out.hip[0] = S.hp[0] * L; out.hip[1] = M.hipY + S.hp[1] * L + br * 0.0025 * rest; out.hip[2] = S.hp[2] * L;
    out.hq = out.hq || [0, 0, 0, 1]; out.tq = out.tq || [0, 0, 0, 1]; out.nq = out.nq || [0, 0, 0, 1]; out.cq = out.cq || [0, 0, 0, 1];
    for (i = 0; i < 4; i++) { out.hq[i] = S.hq[i]; out.nq[i] = S.nq[i]; }
    // the chest: the clip's, wound back a little more or less this time, lifted by the breath
    qaxis(0, 1, 0, -(vr.wind || 0) * wTop, Q1); qmul(Q1, S.tq, Q2);
    qaxis(1, 0, 0, (vr.lean || 0) * wTop - br2 * 0.014 * rest, Q1); qmul(Q2, Q1, out.tq);
    qmul(out.hq, out.tq, out.cq);
    qaxis(1, 0, 0, (vr.nod || 0) * (1 - rest) + br2 * 0.008 * rest, Q1); qmul(S.nq, Q1, out.nq);
    out.foot = out.foot || [{}, {}];
    [S.fl, S.fr].forEach(function (f, k) { var o = out.foot[k]; o.x = f[0] * L; o.y = M.ankY + Math.max(0, f[1]) * L; o.z = f[2] * L; o.yaw = f[3]; o.pitch = f[4]; });
    out.rh = qrot(out.cq, [S.rh[0] * M.arm, S.rh[1] * M.arm, S.rh[2] * M.arm], out.rh || [0, 0, 0]);
    out.lh = qrot(out.cq, [S.lh[0] * M.arm, S.lh[1] * M.arm, S.lh[2] * M.arm], out.lh || [0, 0, 0]);
    out.re = qrot(out.cq, S.re, out.re || [0, 0, 0]); out.le = qrot(out.cq, S.le, out.le || [0, 0, 0]);
    if (S.tv) {
      // (between strokes the head of the tool sinks and comes up with the breath: the grip easing)
      var v = S.tv, a = C.a, dip = 0.05 * Math.sin(life * 1.3 + 1) * rest;
      qaxis(a[0], a[1], a[2], dip, Q1); out.tv = qrot(Q1, v, out.tv || [0, 0, 0]);
      v = out.tv; out.tf = out.tf || [0, 0, 0];
      out.tf[0] = v[1] * a[2] - v[2] * a[1]; out.tf[1] = v[2] * a[0] - v[0] * a[2]; out.tf[2] = v[0] * a[1] - v[1] * a[0];
      var fl = Math.hypot(out.tf[0], out.tf[1], out.tf[2]) || 1; out.tf[0] /= fl; out.tf[1] /= fl; out.tf[2] /= fl;   // (the haft may leave the swing's plane at the top)
    }
    // (1 while the tool swings free; 0 from just before the blow until it is out of the wood: what holds the hands to this body's own reach
    // lets go there little by little, so that nothing leaps as the head is pinned where it struck)
    out.free = t < 0 ? 1 - sstep((t + 0.035) / 0.035) : sstep((t - (C.stick || 0) - 0.02) / 0.14);
    out.tp = S.tp || null;   // (a stirred pot: where the tool's working end is in it, metres from the middle of its way; null for every other clip)
    out.sl = S.sl ? S.sl[0] * M.arm : 0;   // (how far up the haft from the tool's own grip this hand is)
    // in the wood: 1 from the impact until the tool is wrenched out
    out.stuck = C.stick != null && t >= 0 ? (t <= C.stick ? 1 : 1 - sstep((t - C.stick) / 0.1)) : 0;
    out.dy = (vr.dy || 0) * (t < 0 ? sstep((t - top) / (0 - top)) : 1 - sstep((t - C.stick) / 0.25));
    return out;
  }
  var API = { clip: clip, sample: sample, body: body, vary: vary, off: false, isOff: off, state: ST, qmul: qmul, qrot: qrot };
  root.AFKMotion = API;
})(typeof window !== 'undefined' ? window : this);
