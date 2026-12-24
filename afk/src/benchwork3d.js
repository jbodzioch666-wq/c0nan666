/* ==========================================================================
 * DEPTHCRAWL AFK - benchwork3d.js  (what lies on the benches: the tailor's cloth, the jeweller's ring, the leatherworker's hide)
 * ==========================================================================
 * One classic script, one global: AFKBenchWork. No rules, no lights, no files. The pieces belong to the trade's own place (scenery3d.js
 * afkLoom, afkJeweller, afkTannery): built, linked and freed with it, so none of them is ever anywhere else.
 *
 *   yield* AFKBenchWork.place(K, trade)       in a place's build (K: scenery3d's kit)
 *   yield* AFKBenchWork.bench(K, trade)       -> a set of its own to be put anywhere (the hero's house): { g, trade, ... }, g at the point of contact,
 *                                             turned as the hero stands; K: { T, surface, envTex }; AFKBenchWork.use(it) when it is worked at,
 *                                             AFKBenchWork.rest(it) each frame (no thread in the air), unuse(it) when it is put away
 *   AFKBenchWork.parts(T, trade)              -> [{ mat, g }]: the still geometry alone, by material
 *   AFKBenchWork.tick(o)                      each frame of a hero at such a bench (work3d's update, its last line): the tier's colour, the
 *                                             thread from needle to cloth, and how far this body's left hand is to be lifted to lie on the piece
 *                                             (the house's sewing table has a cloth of its own, houserooms3d.js: only the hand's lift there)
 *   AFKBenchWork.info()                       (tests) { trade, shown, tier, thread, lift, gap }
 *
 * Everything is in a frame of its own: the point where tool and work meet (work3d's STATION, a key's `p`) is x 0, z 0; +x the hero's left,
 * +z ahead of him, y the height over the ground; a unit is the world's (2.035 m). The benches are a good deal lower than that point (8, 14
 * and 10 cm): so the hide lies on a cutting block, the sewing over a folded stack of cloth, the ring on a mandrel in a wooden block.
 * ========================================================================== */
(function () {
  'use strict';
  var M = 1 / 2.035, YAW = Math.PI / 2 - 0.42, SKEW = -0.17;   // (a metre in units; the hero's heading at a bench (scene3d's FACE); the long tables' turn against it)
  var AT = { tailoring: [0.6, 0.1], jewelcrafting: [0.72, 0.08], leatherworking: [0.54, 0.3] };
  var TOP = { tailoring: 0.3365, jewelcrafting: 0.3258, leatherworking: 0.3043 };   // the boards
  // the materials' colours, tier by tier (cloth: flax ... heartsilk; leather: thin ... wyrm; metal as scene3d's METAL_COL, a ring's polish)
  var COL = {
    tailoring: ['#b5a37e', '#7d8a5c', '#c4b9a0', '#8f9aa6', '#a9b4c6', '#5a6b80', '#6b5470', '#c39a48', '#4a4058', '#93a2b8', '#4f8a88', '#94342e'],
    leatherworking: ['#b05a2a', '#985022', '#7c3c1a', '#8c5630', '#5f6640', '#5c6470', '#5a4258', '#a07a3c', '#4a4058', '#8c8474', '#3f6a66', '#8a3426'],
    jewelcrafting: ['#c97a4a', '#a7abb0', '#5c5e66', '#d8dee6', '#4f8a78', '#9fb2ca', '#c79a4a', '#e2b04a', '#6a5a86', '#e4ebf4', '#6fbcbc', '#c8483a']
  };
  function rng(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function sm(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function mix(a, b, u) { return a + (b - a) * u; }

  // ---- geometry
  function make(T, P, U, C, I) {
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }
  // a sheet with a thickness: f(i / nu, j / nv) -> [x, y, z, shade, u, v] its upper side; its under side `th` below along the normal; round: closed in v
  function sheet(T, nu, nv, f, th, o) {
    o = o || {}; var P = [], U = [], C = [], I = [], W = nv + 1, n = (nu + 1) * W, i, j, k, q;
    for (i = 0; i <= nu; i++) for (j = 0; j <= nv; j++) { q = f(i / nu, j / nv); P.push(q[0], q[1], q[2]); U.push(q[4], q[5]); C.push(q[3], q[3], q[3]); }
    for (i = 0; i < nu; i++) for (j = 0; j < nv; j++) { k = i * W + j; if (o.flip) I.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); else I.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    var g = make(T, P, U, C, I); g.computeVertexNormals(); var N = g.attributes.normal;
    if (o.round) for (i = 0; i <= nu; i++) { var a = i * W, b = a + nv, m = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); }
    // the under side, and the cut edge between the two with corners of its own (lit as an edge, `edge` times as bright)
    var P2 = P.slice(), U2 = U.slice(), C2 = C.slice(), N2 = Array.from(N.array), I2 = I.slice();
    for (k = 0; k < n; k++) { P2.push(P[k * 3] - N.getX(k) * th, P[k * 3 + 1] - N.getY(k) * th, P[k * 3 + 2] - N.getZ(k) * th); U2.push(U[k * 2], U[k * 2 + 1]); C2.push(C[k * 3] * 0.6, C[k * 3] * 0.6, C[k * 3] * 0.6); N2.push(-N.getX(k), -N.getY(k), -N.getZ(k)); }
    for (k = 0; k < I.length; k += 3) I2.push(n + I[k], n + I[k + 2], n + I[k + 1]);
    var rim = [], e = o.edge || 1; if (o.round) { for (j = 0; j <= nv; j++) rim.push(nu * W + j); } else { for (j = 0; j <= nv; j++) rim.push(j); for (i = 1; i <= nu; i++) rim.push(i * W + nv); for (j = nv - 1; j >= 0; j--) rim.push(nu * W + j); for (i = nu - 1; i >= 0; i--) rim.push(i * W); }
    for (k = 0; k + 1 < rim.length; k++) {
      var A = rim[k], B = rim[k + 1], s = P2.length / 3, ax = P[B * 3] - P[A * 3], ay = P[B * 3 + 1] - P[A * 3 + 1], az = P[B * 3 + 2] - P[A * 3 + 2], nx = ay * N.getZ(A) - az * N.getY(A), ny = az * N.getX(A) - ax * N.getZ(A), nz = ax * N.getY(A) - ay * N.getX(A), l = Math.hypot(nx, ny, nz) || 1, sg = o.round || o.flip ? -1 : 1;
      [A, B, A + n, B + n].forEach(function (v) { P2.push(P2[v * 3], P2[v * 3 + 1], P2[v * 3 + 2]); U2.push(U2[v * 2] + (v >= n ? 0.02 : 0), U2[v * 2 + 1]); var c = C[(v % n) * 3] * e; C2.push(c, c, c); N2.push(sg * nx / l, sg * ny / l, sg * nz / l); });
      I2.push(s, s + 1, s + 2, s + 1, s + 3, s + 2, s, s + 2, s + 1, s + 1, s + 2, s + 3);
    }
    var G = make(T, P2, U2, C2, I2); G.setAttribute('normal', new T.Float32BufferAttribute(N2, 3)); g.dispose(); return G;
  }
  // several geometries as one (all with position, normal, uv, index; a shade each)
  function join(T, L) {
    var P = [], N = [], U = [], C = [], I = [];
    L.forEach(function (q) { var g = q.g, s = P.length / 3, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, i, k = q.k || [1, 1, 1], ix = g.index;
      for (i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u.getX(i) * (q.u || 1), u.getY(i) * (q.v || 1)); var a = c ? c.getX(i) : 1, y = q.ao ? q.ao(p.getX(i), p.getY(i), p.getZ(i)) : 1; C.push(k[0] * a * y, k[1] * a * y, k[2] * a * y); }
      if (ix) for (i = 0; i < ix.count; i++) I.push(s + ix.getX(i)); else for (i = 0; i < p.count; i++) I.push(s + i); g.dispose(); });
    var G = make(T, P, U, C, I); G.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return G;
  }
  // a block with eased edges: its uv in metres by the face, the grain along x
  function block(T, x0, x1, y0, y1, z0, z1, e, rot, tile) {
    var sh = new T.Shape(), X = (x1 - x0) / 2 - e, Z = (z1 - z0) / 2 - e, r = Math.min(X, Z, e * 1.6); sh.moveTo(-X + r, -Z); sh.lineTo(X - r, -Z); sh.quadraticCurveTo(X, -Z, X, -Z + r); sh.lineTo(X, Z - r); sh.quadraticCurveTo(X, Z, X - r, Z); sh.lineTo(-X + r, Z); sh.quadraticCurveTo(-X, Z, -X, Z - r); sh.lineTo(-X, -Z + r); sh.quadraticCurveTo(-X, -Z, -X + r, -Z);
    var g = new T.ExtrudeGeometry(sh, { depth: y1 - y0 - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 3, curveSegments: 4 }); g.rotateX(-Math.PI / 2); g.translate(0, y0 + e, 0); g.computeVertexNormals();
    var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (var i = 0; i < p.count; i++) { var ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), a = ay > ax && ay > az ? p.getZ(i) : p.getY(i), b = ax > ay && ax > az ? p.getZ(i) : p.getX(i); u.setXY(i, a / M / tile[0], b / M / tile[1]); }
    g.rotateY(rot || 0); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); return g;
  }

  // ---- the tailor: a length of cloth over a folded stack, its hem on the near rise of it, the end hanging over the table's edge
  // (the way of the cloth from the table on his left over the stack to the edge on his right: x, y)
  var WAY = [[0.215, 0.3385], [0.19, 0.3385], [0.168, 0.343], [0.158, 0.37], [0.15, 0.396], [0.135, 0.4025], [0.09, 0.403], [0.045, 0.403], [0.012, 0.4035], [-0.001, 0.402], [-0.013, 0.392], [-0.022, 0.372], [-0.03, 0.35], [-0.041, 0.3405], [-0.058, 0.3388], [-0.0745, 0.3385], [-0.0815, 0.334], [-0.084, 0.322], [-0.085, 0.3], [-0.0865, 0.27], [-0.0875, 0.235]];
  var WAYS = null;
  function ways() {   // (evenly spaced along its length)
    if (WAYS) return WAYS; var out = [], N = 14, i, k, cr = function (a, b, c, d, t) { return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
    for (i = 0; i < WAY.length - 1; i++) for (k = 0; k < N; k++) { var a = WAY[Math.max(0, i - 1)], b = WAY[i], c = WAY[i + 1], d = WAY[Math.min(WAY.length - 1, i + 2)]; out.push([cr(a[0], b[0], c[0], d[0], k / N), cr(a[1], b[1], c[1], d[1], k / N), 0]); }
    out.push(WAY[WAY.length - 1].concat(0)); for (i = 1; i < out.length; i++) out[i][2] = out[i - 1][2] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]); return (WAYS = out);
  }
  var AL = {};   // (a row's place, kept: a sheet asks for it at every point of the row)
  function along(s) { if (AL.s === s) return AL.q; AL.s = s; return (AL.q = along1(s)); }
  function along1(s) { var W = ways(), L = W[W.length - 1][2], d = s * L, i = 1; while (i < W.length - 1 && W[i][2] < d) i++; var a = W[i - 1], b = W[i], u = (d - a[2]) / Math.max(1e-6, b[2] - a[2]); return [mix(a[0], b[0], u), mix(a[1], b[1], u), d]; }
  var ZC = 0.012, ZW = 0.077;   // (the cloth's middle and half its width)
  function clothAt(s, v) {
    var q = along(s), x = q[0], y = q[1], z0 = (v * 2 - 1), e = Math.abs(z0), low = sm(0.4, 0.34, y), hang = sm(0.337, 0.3, y) * (x < 0 ? 1 : 0), left = x > 0.14 ? sm(0.4, 0.345, y) : 0;
    var z = ZC + ZW * z0 * (1 + 0.1 * low + 0.05 * Math.sin(q[2] * 21)) + 0.004 * Math.sin(q[2] * 34 + 1) * low;
    // soft folds: they begin at the stack's shoulder and deepen on the way down; small creases on the top, none where the needle works
    var ph = z0 * 7.6 + 0.6 * Math.sin(z0 * 3.1 + 0.7), w = 0.62 * Math.sin(ph) + 0.38 * Math.sin(ph * 1.83 + 1.3), quiet = 1 - Math.exp(-(x * x + z * z) / 0.0006);
    var mid = sm(0.336, 0.36, y) * sm(0.402, 0.38, y), dx = 0, dy = 0;
    if (x < 0) { dx = -(0.0098 * hang + 0.0062 * mid) * (w + 0.75); dy = 0.0056 * low * (1 - hang) * (w + 1) * sm(-0.079, -0.062, x); } else { dx = (0.004 * mid * (w + 0.9)); dy = 0.0055 * left * Math.max(0, w + 0.5); }
    dy += 0.0011 * quiet * (1 - low) * (Math.sin(x * 95 + z * 60) + Math.sin(z * 120 - x * 40 + 2)) * 0.5 * sm(0, 0.03, Math.abs(x - 0.0));
    if (x < 0 && hang) dy -= 0.012 * z0 * hang + 0.004 * Math.sin(ph) * hang;   // (it does not hang even)
    x += dx + (x < -0.03 ? -SKEW * z * sm(-0.03, -0.07, x) : 0); y = Math.max(y + dy, hang ? -1 : TOP.tailoring + 0.0016);
    // (the hem: turned over along the edge the needle goes through)
    var shade = 1 - 0.22 * low * sm(0.1, -0.9, w) - 0.18 * mid - 0.08 * sm(0.9, 1, e);
    return [x, y, z, shade, q[2] / M / 0.11, z / M / 0.11];
  }
  // (the pile's near corner pressed in: the sewing fist of a big hero comes down there)
  function press(x, z) { return 0.027 * sm(-0.004, -0.04, z) * (1 - sm(0.02, 0.11, x)) * sm(-0.075, -0.04, x); }
  function pressed(g) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) { p.setY(i, p.getY(i) + pinch(p.getX(i), p.getZ(i)) * sm(0.3988, 0.4015, p.getY(i))); p.setX(i, p.getX(i) + press(p.getX(i), p.getZ(i))); } return g; }
  // (the hem lifted a little where the needle goes in)
  function pinch(x, z) { return 0.0046 * Math.exp(-(x * x + z * z) / 0.00016); }
  function tailorTop(x, z) { var x0 = x; for (var i = 0; i < 6; i++) x0 = x - press(x0, z); return pileTop(x0, z) + pinch(x0, z); }
  function pileTop(x, z) { if (x < -0.07 || x > 0.215) return TOP.tailoring; if (Math.abs(z - ZC) > ZW + 0.012) return x > 0.0 && x < 0.15 && z > -0.075 && z < 0.105 ? 0.399 : TOP.tailoring; var W = ways(), y = TOP.tailoring; for (var i = 1; i < W.length; i++) if (W[i][0] <= x && W[i - 1][0] >= x) { y = W[i][1]; break; } return y; }
  function* tailor(T) {
    var L = [], R = rng(77), stack = [], stack2 = [], i, y = TOP.tailoring, n = 13, h = 0.0619 / n;
    L.push({ mat: 'cloth', g: sheet(T, 150, 74, clothAt, 0.0016, { edge: 0.95 }) }); yield;
    // the hem: a doubled strip along the stack's shoulder, stitched down
    var hem = function (u, v) { var z = ZC + ZW * (v * 2 - 1) * 0.985, x = mix(0.0105, -0.0035, u), b = pileTop(x, 0) + 0.0011 + 0.0009 * Math.sin(Math.PI * u) + 0.0004 * Math.sin(z * 170); return [x + 0.0007 * Math.sin(z * 90), b, z, 1 - 0.25 * Math.pow(Math.abs(u * 2 - 1), 6), u * 0.13, z / M / 0.11]; };
    L.push({ mat: 'cloth', g: sheet(T, 8, 70, hem, 0.0016, { edge: 0.9, flip: false }) });
    // the stitches done so far (ahead of the needle's place), each a short thread with its two ends in the cloth
    yield; var st = []; for (i = 0; i < 13; i++) { var zz = 0.0035 + i * 0.0052, x0 = 0.0015, g = new T.CapsuleGeometry(0.0006, 0.0026, 2, 6); g.rotateX(Math.PI / 2); g.rotateY(0.35 + (R() - 0.5) * 0.25); g.translate(x0 + (R() - 0.5) * 0.0008, pileTop(x0, 0) + 0.0023, zz); st.push({ g: g }); }
    L.push({ mat: 'stitch', g: join(T, st) }); yield;
    // the stack: lengths of cloth folded flat, one on the other, none quite square
    for (i = 0; i < n; i++) {
      var t = i / (n - 1), a = 0.0 - 0.017 * (1 - t) + (R() - 0.5) * 0.004, b = 0.146 + (R() - 0.5) * 0.007, z0 = -0.074 + (R() - 0.5) * 0.007 + 0.012 * t, z1 = 0.106 + (R() - 0.5) * 0.009, k = 0.86 + R() * 0.24, S = Math.floor(i / 3) % 2 ? stack2 : stack;
      var g2 = block(T, a, b, y, y + h * 0.985, z0, z1, h * 0.46, 0, [0.11, 0.11]); S.push({ g: g2, k: [k, k, k], ao: function (px, py, pz) { return 0.62 + 0.38 * sm(TOP.tailoring - 0.005, TOP.tailoring + 0.03, py); } }); y += h; if (i % 5 === 4) yield;
    }
    L.push({ mat: 'under', g: join(T, stack) }, { mat: 'under2', g: join(T, stack2) }); yield; L.forEach(function (q) { pressed(q.g); }); return L;
  }

  // ---- the leatherworker: a hide on a cutting block, cut along a line
  var BLK = { x0: -0.05, x1: 0.2, z0: -0.075, z1: 0.125, top: 0.3412 }, HC = [0.066, 0.028];
  function inBlock(x, z) { var cx = (BLK.x0 + BLK.x1) / 2, cz = (BLK.z0 + BLK.z1) / 2, dx = x - cx, dz = z - cz, c = Math.cos(SKEW), s = Math.sin(SKEW), u = dx * c - dz * s, v = dx * s + dz * c; return [u, v, (BLK.x1 - BLK.x0) / 2, (BLK.z1 - BLK.z0) / 2]; }
  function hideTop(x, z) { var q = inBlock(x, z), d = Math.max(Math.abs(q[0]) - q[2], Math.abs(q[1]) - q[3]); return mix(BLK.top, TOP.leatherworking, sm(-0.003, 0.026, d)) + 0.0026; }
  function outline(a) {   // (a hide's outline: a body, four stumps of legs, a neck; trimmed here and there)
    var r = 1 + 0.10 * Math.cos(2 * a) + 0.13 * Math.pow(Math.max(0, Math.cos(4 * (a - 0.72))), 3) + 0.1 * Math.pow(Math.max(0, Math.cos(a - 1.55)), 14) - 0.05 * Math.cos(3 * a + 1) + 0.016 * Math.sin(11 * a + 1) + 0.012 * Math.sin(23 * a) + 0.008 * Math.sin(37 * a + 2); return r;
  }
  function cutLine(z) { return 0.3 / 0.95 * z; }
  function hideAt(u, v) {
    var a = v * Math.PI * 2, r = outline(a) * Math.pow(u, 0.9), x = HC[0] + Math.cos(a) * r * 0.126, z = HC[1] + Math.sin(a) * r * 0.112, over = 0, c0 = Math.cos(SKEW), s0 = Math.sin(SKEW), q = inBlock(x, z), ed = -q[2] - 0.001 - q[0], y;
    if (ed > 0) {   // past the block's edge on his right, which is nearly the table's too: over it and down
      var R0 = 0.0065, arc = R0 * Math.PI / 2, w = 0.0022 * Math.sin(q[1] * 95 + 1) * sm(0, 0.03, ed), fx = ed < arc ? R0 * Math.sin(ed / R0) : R0 + (ed - arc) * 0.16, fy = ed < arc ? R0 * (1 - Math.cos(ed / R0)) : R0 + (ed - arc) * 0.98;
      var nu2 = -q[2] - 0.001 - fx - w - 0.004 * sm(0.03, 0.07, ed), cx = (BLK.x0 + BLK.x1) / 2, cz = (BLK.z0 + BLK.z1) / 2; x = cx + nu2 * c0 + q[1] * s0; z = cz - nu2 * s0 + q[1] * c0; y = hideTop(cx - q[2] * c0 + q[1] * s0, cz + q[2] * s0 + q[1] * c0) - fy; over = 1;
    } else y = hideTop(x, z) + 0.0016 * sm(0.55, 1, u) * (0.5 + 0.5 * Math.sin(a * 5 + 1)) * (1 - Math.exp(-((x * x) + z * z) / 0.0012)) + 0.004 * sm(0.93, 1, u) * Math.max(0, Math.sin(a * 3 + 0.4)) * sm(0.05, 0.1, Math.hypot(x, z));
    // the cut: open where the knife has been, the two sides a little apart, the lips raised
    var cz2 = z, cl = Math.abs(x - cutLine(z)), cut = over ? 0 : sm(-0.075, -0.06, cz2) * sm(0.012, -0.004, cz2);
    y += cut * 0.0007 * Math.exp(-Math.pow((cl - 0.0022) / 0.0015, 2));
    var sh = (0.9 + 0.1 * Math.sin(x * 60 + 2 + 2 * Math.sin(z * 38)) * Math.sin(z * 47 + 1.5 * Math.sin(x * 52))) * (1 - 0.3 * sm(0.7, 1, u)) * (1 + 0.14 * Math.sin(x * 23 + z * 31)) * (1 + 0.05 * Math.sin(x * 210 + 3 * Math.sin(z * 130)));
    return [x, y, z, sh, (x - (over ? (BLK.top - y) : 0)) / M / 0.15, z / M / 0.15];
  }
  function strip(T, pts, wd, shade) {   // (a flat ribbon on the hide: the open cut, the scribed line)
    var P = [], U = [], C = [], I = [], N = []; pts.forEach(function (p, i) { var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, w = wd(i / (pts.length - 1)) / 2; [-1, 1].forEach(function (s) { var x = p[0] + s * dz / l * w, z = p[1] - s * dx / l * w; P.push(x, hideTop(x, z) + 0.0009, z); N.push(0, 1, 0); U.push(x / M / 0.26, z / M / 0.26); C.push(shade[0], shade[1], shade[2]); }); if (i) { var k = i * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1, k - 2, k, k - 1, k, k + 1, k - 1); } });
    var g = make(T, P, U, C, I); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return g;
  }
  function* tanner(T) {
    var a = [], b = [], i, z; for (i = 0; i <= 30; i++) { z = -0.074 + i / 30 * 0.082; a.push([cutLine(z), z]); } for (i = 0; i <= 30; i++) { z = 0.006 + i / 30 * 0.1; b.push([cutLine(z) + 0.02 * Math.pow(Math.max(0, z - 0.03) / 0.08, 2), z]); }
    var hide = sheet(T, 46, 180, hideAt, 0.0026, { round: true, edge: 1.35, flip: true }); yield;
    return [{ mat: 'hide', g: hide },
      { mat: 'mark', g: join(T, [{ g: strip(T, a, function (u) { return 0.0038 * sm(0, 0.12, u) * sm(1.05, 0.75, u) + 0.0005; }, [0.03, 0.017, 0.01]) }, { g: strip(T, b, function () { return 0.0016; }, [0.34, 0.25, 0.16]) }]) },
      { mat: 'wood', g: join(T, [{ g: block(T, BLK.x0, BLK.x1, TOP.leatherworking, BLK.top, BLK.z0, BLK.z1, 0.0028, SKEW, [0.42, 1.7]), ao: function (x, y) { return 0.6 + 0.4 * sm(TOP.leatherworking - 0.004, TOP.leatherworking + 0.02, y); } }]) }];
  }

  // ---- the jeweller: a ring on a steel mandrel that lies in the notch of a wooden block
  var MD = { y: 0.3657, x0: -0.075, x1: 0.118, r0: 0.0044, r1: 0.0088 }, JB = { x0: -0.036, x1: 0.112, z0: -0.031, z1: 0.034, top: 0.3622 }, RW = 0.0092;
  function mr(x) { return mix(MD.r0, MD.r1, (x - MD.x0) / (MD.x1 - MD.x0)); }
  function jewelTop(x, z) { var y = TOP.jewelcrafting; if (x > JB.x0 && x < JB.x1 && z > JB.z0 && z < JB.z1) y = JB.top; if (x > MD.x0 && x < 0.165) { var r = x > MD.x1 ? 0.0105 : mr(x); if (Math.abs(z) < r) y = Math.max(y, MD.y + Math.sqrt(r * r - z * z)); } return y; }
  function* jeweller(T) {
    // the block: a profile with a V notch along its top, drawn out along x, its edges eased; a leather mat under it
    var h = JB.top - TOP.jewelcrafting - 0.0018, W = (JB.z1 - JB.z0) / 2, e = 0.0022, s = new T.Shape(), nw = 0.0098, nd = 0.0122, y0 = 0;
    s.moveTo(-W - 0.004 + e, y0); s.lineTo(W + 0.004 - e, y0); s.quadraticCurveTo(W + 0.004, y0, W + 0.004, y0 + e); s.lineTo(W, h - e); s.quadraticCurveTo(W, h, W - e, h); s.lineTo(nw - 0.0015, h); s.lineTo(0, h - nd); s.lineTo(-nw - 0.0015, h); s.lineTo(-W + e, h); s.quadraticCurveTo(-W, h, -W, h - e); s.lineTo(-W - 0.004, y0 + e); s.quadraticCurveTo(-W - 0.004, y0, -W - 0.004 + e, y0);
    var b = new T.ExtrudeGeometry(s, { depth: JB.x1 - JB.x0 - 0.003, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0013, bevelOffset: -0.0013, bevelSegments: 2, curveSegments: 4 }); b.rotateY(Math.PI / 2); b.translate(JB.x0 + 0.0015, TOP.jewelcrafting + 0.0018, 0.0015);
    var p = b.attributes.position, n = b.attributes.normal, u = b.attributes.uv, i; for (i = 0; i < p.count; i++) { var end = Math.abs(n.getX(i)) > 0.6; u.setXY(i, (end ? p.getZ(i) : Math.abs(n.getY(i)) > 0.6 ? p.getZ(i) : p.getY(i)) / M / 0.42, (end ? p.getY(i) * 3 : p.getX(i)) / M / 1.7); }
    // (steps filed into the steel every size, a turned handle of wood at its thick end)
    var st = [], seg = 96; for (i = 0; i <= seg; i++) { var x = mix(MD.x0, MD.x1, i / seg), k = (x - MD.x0) / 0.016 % 1, nick = k < 0.07 ? 0.00035 : 0; st.push(new T.Vector2(i === 0 ? 0 : i === 1 ? mr(x) * 0.8 : mr(x) - nick, x)); }
    var lie = function (g) { g.rotateZ(-Math.PI / 2); g.translate(0, MD.y, 0); return g; }, steel = lie(new T.LatheGeometry(st, 40));
    var hp = [[0.0088, 0.114], [0.0098, 0.1165], [0.0092, 0.119], [0.0074, 0.123], [0.0082, 0.132], [0.0104, 0.147], [0.0098, 0.158], [0.006, 0.1645], [0, 0.166]].map(function (q) { return new T.Vector2(q[0], q[1]); }), hd = lie(new T.LatheGeometry(new T.SplineCurve(hp).getPoints(40), 28));
    // the ring: a band with a rounded face, wide enough to be seen
    var ri = mr(0) + 0.0001, ro = 0.0092, pr = [], q; for (i = 0; i <= 14; i++) { q = i / 14 * Math.PI; pr.push(new T.Vector2(ri + (ro - ri) * (0.55 + 0.45 * Math.sin(q)), -RW / 2 * Math.cos(q))); } pr.push(new T.Vector2(ri, RW / 2), new T.Vector2(ri, -RW / 2), pr[0].clone());
    var ring = [{ g: lie(new T.LatheGeometry(pr, 72)) }];
    // (two finished ones lie on the mat)
    [[-0.052, 0.04, 0.3], [-0.036, 0.052, 1.1]].forEach(function (c) { var t = new T.TorusGeometry(0.0062, 0.0013, 12, 48); t.rotateX(Math.PI / 2 - 0.02); t.rotateY(c[2]); t.translate(c[0], TOP.jewelcrafting + 0.0018 + 0.0014, c[1]); ring.push({ g: t }); });
    var mat = sheet(T, 20, 80, function (u2, v) { var a = v * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), k2 = u2 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(sn), 5), 0.2), x2 = 0.036 + c * k2 * 0.118, z2 = 0.012 + sn * k2 * 0.066 * (1 + 0.02 * Math.sin(a * 6)); return [x2, TOP.jewelcrafting + 0.0018 + 0.0007 * sm(0.9, 1, u2) * (1 + Math.sin(a * 4 + 1)), z2, 0.92 - 0.2 * sm(0.85, 1, u2), x2 / M / 0.26, z2 / M / 0.26]; }, 0.0016, { round: true, edge: 1.1, flip: true });
    yield; var foot = function (x3, y3) { return 0.55 + 0.45 * sm(TOP.jewelcrafting, TOP.jewelcrafting + 0.018, y3); };
    return [{ mat: 'wood', g: join(T, [{ g: b, ao: foot }]) }, { mat: 'handle', g: join(T, [{ g: hd, u: 0.13, v: 0.1 }]) }, { mat: 'steel', g: join(T, [{ g: steel, u: 0.3, v: 0.6 }]) }, { mat: 'ring', g: join(T, ring) }, { mat: 'mat', g: mat }];
  }

  var MAKE = { tailoring: tailor, leatherworking: tanner, jewelcrafting: jeweller }, HEIGHT = { tailoring: tailorTop, leatherworking: function (x, z) { return hideTop(x, z) + 0.0004; }, jewelcrafting: jewelTop };

  // ---- in a trade's place
  var LIVE = null, ST = { trade: null, tier: 0, thread: false, lift: 0, gap: 0 };
  function* bench(K, trade) {
    var T = K.T, S = {}, g = new T.Group(), L = yield* MAKE[trade](T); yield;
    if (trade === 'tailoring') {
      S.cloth = yield* K.surface('houseCloth', { vc: true, ns: 0.9 }); S.cloth.side = T.DoubleSide; S.under = S.cloth.clone(); S.under2 = S.cloth.clone(); S.stitch = new T.MeshStandardMaterial({ color: 0xe9dfc6, roughness: 0.8, vertexColors: true });
      S.under.color.set('#8d7a5c').multiplyScalar(1.35); S.under2.color.set('#5b6470').multiplyScalar(1.35);
    } else {
      S.wood = yield* K.surface('wood', { vc: true, ns: 0.8, metal: 0, tint: trade === 'jewelcrafting' ? [0.86, 0.68, 0.5] : [0.98, 0.84, 0.68] });
      if (trade === 'jewelcrafting') { S.handle = S.wood.clone(); S.handle.color.setRGB(0.5, 0.26, 0.15); S.handle.roughness = 0.6; S.steel = yield* K.surface('iron', { vc: true, env: 1.5, metal: 0.95, ns: 0.25, tint: [1.55, 1.58, 1.64] }); S.steel.roughness = 0.72; S.ring = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 1, vertexColors: true, envMap: K.envTex(), envMapIntensity: 1.9 }); S.mat = yield* K.surface('houseLeather', { vc: true, tint: [0.42, 0.24, 0.15] }); S.mat.roughness = 1.5; S.mat.envMapIntensity = 0.3; }
      else { S.hide = yield* K.surface('houseLeather', { vc: true, ns: 0.32 }); S.hide.roughness = 1.5; S.hide.envMapIntensity = 0.3; S.hide.side = T.DoubleSide; S.mark = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); }
    }
    yield; g.name = 'work:bench:' + trade; L.forEach(function (p) { var m = new T.Mesh(p.g, S[p.mat]); m.name = 'bench:' + p.mat; g.add(m); });
    var me = { trade: trade, g: g, S: S, tier: 0, n: 0, thread: null };
    if (trade === 'tailoring') { var th = me.thread = threadMesh(T, S.stitch); th.visible = false; g.add(th); }
    dye(me, 1); me.id = ++MADE; return me;
  }
  var MADE = 0;
  function rest(me) { if (me.n > 0) me.n--; else if (me.thread) me.thread.visible = false; }   // (nobody sewing: no thread in the air)
  function use(me) { LIVE = me; }
  function unuse(me) { if (LIVE === me) LIVE = null; }   // (another may have been taken up already)
  function* place(K, trade) {
    var me = yield* bench(K, trade);
    K.add(me.g, { at: [AT[trade][0], 0, AT[trade][1]], rot: YAW, cast: true }); if (me.thread) me.thread.castShadow = false;
    use(me); K.anim(function () { rest(me); });
    yield;
  }
  // the place that is up, if it is one of these; let go of as soon as the scenery has taken it down
  function live() { if (!LIVE) return null; var r = LIVE.g; while (r.parent) r = r.parent; if (r.isScene) { LIVE.up = true; return LIVE; } if (LIVE.up) LIVE = null; return null; }
  function dye(me, tier) {
    tier = Math.max(1, Math.min(12, tier | 0 || 1)); if (me.tier === tier) return; me.tier = tier; var c = COL[me.trade][tier - 1], S = me.S;
    if (S.cloth) S.cloth.color.set(c).multiplyScalar(0.95); if (S.hide) S.hide.color.set(c).multiplyScalar(0.95); if (S.ring) S.ring.color.set(c);
  }

  // ---- the thread: from the needle's eye to the last stitch; its length is the longest pull seen, what is over hangs and lies on the cloth
  var TN = 22, TS = 5, TR = 0.00062;
  function threadMesh(T, mat) {   // (the stitches' own material: linked and on the card before the first stitch)
    var P = new Float32Array((TN + 1) * TS * 3), I = [], g = new T.BufferGeometry(), i, j; for (i = 0; i < TN; i++) for (j = 0; j < TS; j++) { var a = i * TS + j, b = i * TS + (j + 1) % TS; I.push(a, a + TS, b, b, a + TS, b + TS); }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(P.length).fill(1), 3)); g.setIndex(I); var m = new T.Mesh(g, mat); m.name = 'bench:thread'; m.frustumCulled = false; return m;
  }
  function layThread(me, e) {
    var th = me.thread, P = th.geometry.attributes.position, N = th.geometry.attributes.normal, a = [0.001, tailorTop(0.001, 0) + 0.0022, 0.001], d = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]), i, j, Q = [];
    me.long = Math.max(me.long || 0.12, Math.min(0.32, d * 1.02)); var sag = Math.min(0.036, Math.sqrt(Math.max(0, 0.375 * me.long * (me.long - d)))), side = Math.min(0.012, sag * 0.4);
    for (i = 0; i <= TN; i++) { var u = i / TN, k = 4 * u * (1 - u), x = mix(a[0], e[0], u) + side * k * 0.4, z = mix(a[2], e[2], u) + side * k, y = mix(a[1], e[1], u) - sag * k; Q.push([x, Math.max(y, tailorTop(x, z) + (i ? 0.0016 : 0.001)), z]); }
    for (i = 0; i <= TN; i++) {
      var p = Q[Math.max(0, i - 1)], q = Q[Math.min(TN, i + 1)], tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      var ux = Math.abs(ty) > 0.9 ? 1 : 0, uy = ux ? 0 : 1, bx = uy * tz, by = -ux * tz, bz = ux * ty - uy * tx, bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl; var cx = ty * bz - tz * by, cy = tz * bx - tx * bz, cz = tx * by - ty * bx;
      for (j = 0; j < TS; j++) { var an = j / TS * Math.PI * 2, c = Math.cos(an), s = Math.sin(an), nx = bx * c + cx * s, ny = by * c + cy * s, nz = bz * c + cz * s, o = i * TS + j; P.setXYZ(o, Q[i][0] + nx * TR, Q[i][1] + ny * TR, Q[i][2] + nz * TR); N.setXYZ(o, nx, ny, nz); }
    }
    P.needsUpdate = N.needsUpdate = true; th.visible = true;
  }

  // ---- the left hand on the piece: its skin measured against the piece's own height a few times a body and bench, then the hand's place
  // lifted (K2.lay) and tipped (K2.layDir, the palm's way) until heel and fingers are both down on it; work3d reads them where it sets the
  // hand down. The jeweller's closes on the mandrel's handle instead (K2.layAt: its middle, the way to the thumb, its thickness)
  var V = null, HOUSE = 0.806 * M, LH = /hand1(:|$)/, FING = /hand1:(index|middle|ring|little)/;
  function gapOf(T, O, sk, trade, c, house) {
    var B = sk.skeleton.bones, g = sk.geometry, own = g.userData.afkLeft, i; V = V || new T.Vector3();
    if (!own) { var is = B.map(function (b) { return FING.test(b.name) ? 2 : LH.test(b.name) ? 1 : 0; }), a = g.attributes.skinIndex, w = g.attributes.skinWeight; own = []; for (i = 0; i < a.count; i++) if (is[a.getX(i)] && w.getX(i) > 0.5) own.push([i, is[a.getX(i)] === 2 ]); g.userData.afkLeft = own; }
    var H = house ? function () { return HOUSE; } : HEIGHT[trade], P = [[], []], st = Math.max(1, Math.floor(own.length / 900)); if (!own.length) return null; sk.updateMatrixWorld(true);
    for (i = 0; i < own.length; i += st) { sk.getVertexPosition(own[i][0], V); V.applyMatrix4(sk.matrixWorld); O.worldToLocal(V); P[own[i][1] ? 1 : 0].push([V.y + c[3] - H(V.x - c[0], V.z - c[2]), V.x, V.z]); }
    // (the lowest few points of the heel and of the fingers: how high, and where)
    var R = P.map(function (L) { L.sort(function (p, q) { return p[0] - q[0]; }); var k = Math.floor(L.length * 0.02), e = Math.max(k + 1, Math.floor(L.length * 0.12)), x = 0, z = 0; if (!L.length) return null; for (i = 0; i < e; i++) { x += L[i][1] / e; z += L[i][2] / e; } return { d: L[k][0], x: x, z: z }; });
    var low = Math.min(R[0] ? R[0].d : 9, R[1] ? R[1].d : 9), tip = null; if (R[0] && R[1]) { var dx = R[1].x - R[0].x, dz = R[1].z - R[0].z, l = Math.hypot(dx, dz) || 1; if (l > 0.02) tip = { a: Math.atan2(R[1].d - R[0].d, l), x: dx / l, z: dz / l }; }
    return { low: low, tip: tip };
  }
  // o: { T, O (the figure's root), K2, trade, tier, body, skin, on (the clip plays, its elbows are known), c [x, y, z, lift]: the contact in the
  //      figure's frame and the height that frame stands at, house, dt, needle [x, y, z] world: the needle's eye }
  function tick(o) {
    var K2 = o.K2, up = live(), me = up && up.trade === o.trade ? up : null, here = HEIGHT[o.trade] && (me || o.house), key = here ? o.trade + ':' + o.body + ':' + (o.house ? 'h' : '') + (me ? me.id : '') : '';
    if (K2.layKey !== key) { K2.layKey = key; K2.layTo = 0; K2.layN = 0; K2.layW = 0; K2.layA = 0; K2.layDir = K2.layAt = null; if (me && me.trade === 'jewelcrafting') { var p = me.g.localToWorld(new o.T.Vector3(0.143, MD.y, 0)), d2 = new o.T.Vector3(-1, 0, 0).transformDirection(me.g.matrixWorld); K2.layAt = [p.x, p.y, p.z, d2.x, d2.y, d2.z, 0.0195]; } }
    if (here && !K2.layAt && o.on && K2.layN < 7 && Math.abs((K2.lay || 0) - K2.layTo) < 1e-4 && (K2.layW += o.dt) > 0.1) {
      var G = o.skin ? gapOf(o.T, o.O, o.skin, o.trade, o.c, o.house) : null; K2.layW = 0; K2.layN++;
      if (G) {
        ST.gap = G.low; K2.layTo = Math.max(-0.02, Math.min(0.08, K2.layTo - G.low - 0.0006));
        if (G.tip && K2.layN < 6) { K2.layA = Math.max(-0.5, Math.min(0.7, K2.layA + 0.8 * G.tip.a)); var s = Math.sin(K2.layA); (K2.layDir = K2.layDir || new o.T.Vector3()).set(-G.tip.x * s, 0, -G.tip.z * s).transformDirection(o.O.matrixWorld).multiplyScalar(Math.abs(s)).setY(-Math.cos(K2.layA)); }
      }
    }
    var d = (K2.layTo || 0) - (K2.lay || 0), m = 0.25 * o.dt; K2.lay = (K2.lay || 0) + Math.max(-m, Math.min(m, d));
    ST.lift = K2.lay; ST.trade = me ? me.trade : null; if (!me) return; me.n = 3; dye(me, o.tier); ST.tier = me.tier;
    if (me.thread) { if (o.needle && o.on) { var e = me.g.worldToLocal(new o.T.Vector3().fromArray(o.needle)); layThread(me, [e.x, e.y, e.z]); } else me.thread.visible = false; ST.thread = me.thread.visible; }
  }
  function info() { var on = !!live(); return { trade: on ? LIVE.trade : null, shown: on && LIVE.g.visible, tier: on ? LIVE.tier : 0, thread: !!(on && LIVE.thread && LIVE.thread.visible), lift: ST.lift, gap: ST.gap }; }
  window.AFKBenchWork = { place: place, bench: bench, use: use, unuse: unuse, rest: rest, TOP: TOP, live: live, parts: function (T, trade) { var it = MAKE[trade](T), q; do q = it.next(); while (!q.done); return q.value; }, tick: tick, info: info, height: function (t, x, z) { return HEIGHT[t](x, z); }, COL: COL };
})();
