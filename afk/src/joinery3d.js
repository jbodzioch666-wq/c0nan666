/* ==========================================================================
 * DEPTHCRAWL AFK - joinery3d.js  (a workshop for the 3D places: furniture and small things built from timber, iron, clay and cloth)
 * ==========================================================================
 * One classic script, one global: AFKJoinery. Real carpentry, not models: sawn boards with eased edges, turned legs, hooped barrels, thrown
 * jars, wool and linen, in the house's own surfaces (scenery3d.js RECIPES). All in metres, y up, +z the front.
 *
 *   var M = yield* AFKJoinery.mats(K, only);    the materials, inside a place's build (K: scenery3d's kit); only: just these of SPEC (fewer pictures to make)
 *   var B = AFKJoinery.maker(T, S, M, seed);    a maker: every call adds parts, B.done() -> THREE.Group, one mesh a material
 *     B.box(mat, w, h, d, x, y, z, rx, ry, rz)          a board or block, centred at x, y, z; the grain along its longest way
 *     B.cyl(mat, rTop, rFoot, h, x, y, z, rx, ry, rz)    B.lathe(mat, [[r, y] ...], x, y, z, seg, rx, ry, rz)
 *     B.tube(mat, [[x, y, z] ...], r)                   B.geo(mat, geometry, x, y, z, rx, ry, rz, scale)
 *     B.at(x, y, z, ry, fn)                             fn() with everything it makes moved and turned
 *   and the things: table, bench, stool, chair, shelf, cupboard, crate, barrel, basket, sack, jar, bottle, bowl, plate, mug, candle, lantern,
 *   books, bookstack, scrolls, rug, curtain, sheet, rope, ham, sausages, pans, anvil, logs, straw, coins, ingots, bolt (of cloth), hide, frame ...
 * ========================================================================== */
(function () {
  'use strict';
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // name -> [surface, tile in metres [u, v], tint, more]
  var SPEC = {
    oak: ['wood', [0.55, 2.3], [1.02, 0.78, 0.56]], dark: ['wood', [0.55, 2.3], [0.56, 0.4, 0.29]], pale: ['wood', [0.55, 2.3], [1.42, 1.2, 0.94]], old: ['wood', [0.55, 2.3], [0.8, 0.72, 0.62]],
    boards: ['houseBoards', [1.6, 3.2], [1.08, 1.0, 0.92]], ceil: ['houseBoards', [1.6, 3.2], [0.7, 0.62, 0.54]], plaster: ['housePlaster', [1.9, 1.9], [1, 0.97, 0.92]], stone: ['houseStone', [2.1, 1.5], [1.0, 0.95, 0.88]], flags: ['houseFlags', [2.0, 2.0], [1.05, 1.0, 0.94]],
    iron: ['iron', [0.5, 0.5], [0.55, 0.54, 0.55], { env: 1.0, metal: 0.85 }], steel: ['iron', [0.5, 0.5], [1.5, 1.52, 1.56], { env: 1.5, metal: 0.95 }], brass: ['brass', [0.5, 0.5], [1, 0.95, 0.85], { env: 1.3 }], copper: ['brass', [0.5, 0.5], [1.05, 0.66, 0.5], { env: 1.3 }], gold: ['brass', [0.5, 0.5], [1.35, 1.2, 0.85], { env: 1.7 }],
    linen: ['houseCloth', [0.055, 0.055], [0.92, 0.86, 0.74]], earth: ['houseLeather', [1.7, 1.7], [0.065, 0.075, 0.045], { rough: 1.7, ns: 0.4 }], red: ['houseCloth', [0.055, 0.055], [0.46, 0.13, 0.1]], green: ['houseCloth', [0.055, 0.055], [0.2, 0.28, 0.17]], blue: ['houseCloth', [0.055, 0.055], [0.17, 0.24, 0.36]], ochre: ['houseCloth', [0.055, 0.055], [0.66, 0.45, 0.19]], brown: ['houseCloth', [0.055, 0.055], [0.34, 0.24, 0.17]],
    violet: ['houseCloth', [0.055, 0.055], [0.27, 0.19, 0.34]], sacking: ['houseCloth', [0.16, 0.16], [0.66, 0.52, 0.34]], leather: ['houseLeather', [0.3, 0.3], [0.5, 0.31, 0.19]], hide: ['houseLeather', [0.4, 0.4], [0.86, 0.6, 0.4]], black: ['houseLeather', [0.3, 0.3], [0.2, 0.17, 0.15]], wine: ['houseLeather', [0.3, 0.3], [0.45, 0.14, 0.12]], moss: ['houseLeather', [0.3, 0.3], [0.24, 0.3, 0.17]], navy: ['houseLeather', [0.3, 0.3], [0.16, 0.22, 0.34]],
    clay: ['housePlaster', [0.6, 0.6], [0.76, 0.46, 0.3], { ns: 0.5 }], stoneware: ['housePlaster', [0.6, 0.6], [0.6, 0.6, 0.58], { ns: 0.4 }], glazed: ['housePlaster', [0.6, 0.6], [0.34, 0.42, 0.36], { ns: 0.3, rough: 0.25 }], paper: ['housePlaster', [0.8, 0.8], [1.12, 1.05, 0.88], { ns: 0.3 }], wax: ['housePlaster', [0.9, 0.9], [1.15, 1.08, 0.9], { ns: 0.2, rough: 0.55 }],
    bread: ['houseLeather', [0.2, 0.2], [1.1, 0.72, 0.36]], meat: ['houseLeather', [0.3, 0.3], [0.62, 0.27, 0.18]], fat: ['houseLeather', [0.3, 0.3], [1.25, 1.02, 0.75]], straw: ['houseBoards', [0.12, 0.6], [1.9, 1.75, 1.2]], soil: ['houseLeather', [0.22, 0.22], [0.27, 0.2, 0.14]], soot: ['houseStone', [2.1, 1.5], [0.16, 0.14, 0.13]], apple: ['houseLeather', [0.5, 0.5], [0.62, 0.2, 0.12]]
  };
  var CACHE = null;
  function* mats(K, only) {
    var T = K.T, M = {}, base = {}; CACHE = M;
    for (var n in SPEC) {
      if (only && only.indexOf(n) < 0) continue;
      var s = SPEC[n], o = s[3] || {}, bk = s[0] + (o.env ? 'e' : '');
      // (the pictures of a surface are shared by all its materials: only the first of a kind makes and uploads them)
      if (!base[bk]) { base[bk] = yield* K.surface(s[0], { rep: [1, 1], vc: true, env: o.env || 0, metal: 1 }); yield; }
      var m = base[bk].clone(); m.color.setRGB(s[2][0], s[2][1], s[2][2]); if (o.metal) m.metalness = o.metal; if (o.env) m.envMapIntensity = o.env; if (o.rough) m.roughness = o.rough; if (o.ns) m.normalScale.set(o.ns, o.ns);
      if (/^(linen|sheet|red|green|blue|ochre|brown|violet|sacking|hide)$/.test(n)) m.side = T.DoubleSide;
      m.name = n; M[n] = { m: m, s: s[1] };
    }
    var P = function (name, mat) { mat.name = name; M[name] = { m: mat, s: [1, 1] }; };
    P('glass', new T.MeshStandardMaterial({ color: 0x9fb8b0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.2, envMap: K.envTex(), envMapIntensity: 1.0, depthWrite: false, vertexColors: true }));
    P('potion', new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, vertexColors: true, envMap: K.envTex(), envMapIntensity: 0.8 }));
    P('glow', AFKPost.shine(new T.MeshStandardMaterial({ color: 0x3a1a08, emissive: 0xffa040, emissiveIntensity: 1.7, vertexColors: true }), 0.25));
    P('ember', AFKPost.shine(new T.MeshStandardMaterial({ color: 0x1a0a06, emissive: 0xff3c08, emissiveIntensity: 0.95, roughness: 1, vertexColors: true }), 0.45));
    P('sheet', new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, side: T.DoubleSide, vertexColors: true }));
    P('glowroom', new T.MeshBasicMaterial({ color: 0xff7e30, vertexColors: true }));
    P('plain', new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: true }));
    P('lit', AFKPost.shine(new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: T.DoubleSide, fog: false }), 0.25));
    P('leaf', new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: T.DoubleSide, vertexColors: true }));
    yield; return M;
  }

  function maker(T, S, M, seed) {
    var R = rng(seed || 1), bins = {}, X = new T.Matrix4(), ST = [], E = new T.Euler(), Q = new T.Quaternion(), V = new T.Vector3(), ONE = new T.Vector3(1, 1, 1), N3 = new T.Matrix3(), B;
    // a geometry into its material's bin: uv worked out in metres (kind 'box': by the face; 'keep': its own, times uvs), a shade of its own
    function put(mat, g, m4, kind, o) {
      var Mm = M[mat] || M.plain, s = Mm.s, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
      var fix = o && o.fix, ou = fix ? 0 : R() * 7, ov = fix ? 0 : R() * 7, j = fix ? 1 : o && o.col ? 1 : 0.84 + R() * 0.24, c = o && o.col || [j, j, j], W = X.clone().multiply(m4), i; N3.getNormalMatrix(W);
      var gr = o && o.grain != null ? o.grain : 1;
      for (i = 0; i < n; i++) {
        var px = P.getX(i), py = P.getY(i), pz = P.getZ(i), ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
        if (kind === 'box') {
          var L = fix ? V.set(px, py, pz).applyMatrix4(W).toArray() : [px, py, pz], f = ax > ay && ax > az ? 0 : ay > az ? 1 : 2, a = (f + 1) % 3, b = (f + 2) % 3; if (a === gr) { var t = a; a = b; b = t; } else if (b !== gr && a > b) { var t2 = a; a = b; b = t2; }
          uv[i * 2] = L[a] / s[0] + ou; uv[i * 2 + 1] = L[b] / s[1] + ov;
        } else { uv[i * 2] = (U ? U.getX(i) : 0) * (o && o.uvs ? o.uvs[0] : 1) / s[0] + ou; uv[i * 2 + 1] = (U ? U.getY(i) : 0) * (o && o.uvs ? o.uvs[1] : 1) / s[1] + ov; }
        V.set(px, py, pz).applyMatrix4(W); pos[i * 3] = V.x; pos[i * 3 + 1] = V.y; pos[i * 3 + 2] = V.z;
        V.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(N3).normalize(); nor[i * 3] = V.x; nor[i * 3 + 1] = V.y; nor[i * 3 + 2] = V.z;
        var k = o && o.ao ? o.ao(px, py, pz) : 1; col[i * 3] = c[0] * k; col[i * 3 + 1] = c[1] * k; col[i * 3 + 2] = c[2] * k;
      }
      var idx = g.index ? Array.prototype.slice.call(g.index.array) : null; if (!idx) { idx = []; for (i = 0; i < n; i++) idx.push(i); }
      (bins[mat] || (bins[mat] = [])).push({ p: pos, n: nor, u: uv, c: col, i: idx });
    }
    function mtx(x, y, z, rx, ry, rz, sc) { E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E); return new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), Q, sc == null ? ONE : typeof sc === 'number' ? new T.Vector3(sc, sc, sc) : new T.Vector3(sc[0], sc[1], sc[2])); }
    // a sawn board: a box with its arrises eased (a chamfer), cheap: 44 triangles
    function board(w, h, d, e) {
      var x = w / 2, y = h / 2, z = d / 2, pos = [], nor = [], idx = [];
      function quad(a, b, c, d2, n) { var i = pos.length / 3; [a, b, c, d2].forEach(function (p) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); }); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
      function tri(a, b, c, n) { var i = pos.length / 3; [a, b, c].forEach(function (p) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); }); idx.push(i, i + 1, i + 2); }
      var S3 = [x, y, z], ax, s1, s2, s3;
      for (ax = 0; ax < 3; ax++) for (s1 = -1; s1 <= 1; s1 += 2) {
        var a = (ax + 1) % 3, b = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = s1;
        var c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { var p = [0, 0, 0]; p[ax] = s1 * S3[ax]; p[a] = q[0] * (S3[a] - e); p[b] = q[1] * (S3[b] - e); return p; }); if (s1 < 0) c.reverse(); quad(c[0], c[1], c[2], c[3], n);
      }
      var h2 = Math.SQRT1_2;
      for (ax = 0; ax < 3; ax++) for (s1 = -1; s1 <= 1; s1 += 2) for (s2 = -1; s2 <= 1; s2 += 2) {
        var a1 = (ax + 1) % 3, b1 = (ax + 2) % 3, n1 = [0, 0, 0]; n1[a1] = s1 * h2; n1[b1] = s2 * h2; var L = S3[ax] - e;
        var P = function (l, k) { var p = [0, 0, 0]; p[ax] = l; p[a1] = s1 * (S3[a1] - (k ? e : 0)); p[b1] = s2 * (S3[b1] - (k ? 0 : e)); return p; };
        var q1 = [P(-L, 0), P(L, 0), P(L, 1), P(-L, 1)]; if (s1 * s2 > 0) q1.reverse(); quad(q1[0], q1[1], q1[2], q1[3], n1);
      }
      for (s1 = -1; s1 <= 1; s1 += 2) for (s2 = -1; s2 <= 1; s2 += 2) for (s3 = -1; s3 <= 1; s3 += 2) { var t3 = [[s1 * x, s2 * (y - e), s3 * (z - e)], [s1 * (x - e), s2 * y, s3 * (z - e)], [s1 * (x - e), s2 * (y - e), s3 * z]], n3 = 0.577; if (s1 * s2 * s3 < 0) t3.reverse(); tri(t3[0], t3[1], t3[2], [s1 * n3, s2 * n3, s3 * n3]); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
    }
    B = {
      T: T, R: R, M: M,
      at: function (x, y, z, ry, fn) { ST.push(X); X = X.clone().multiply(mtx(x, y, z, 0, ry || 0, 0)); fn(); X = ST.pop(); },
      tilt: function (x, y, z, rx, ry, rz, fn, sc) { ST.push(X); X = X.clone().multiply(mtx(x, y, z, rx, ry, rz, sc)); fn(); X = ST.pop(); },
      geo: function (mat, g, x, y, z, rx, ry, rz, sc, o) { put(mat, g, mtx(x, y, z, rx, ry, rz, sc), o && o.box ? 'box' : 'keep', o); },
      box: function (mat, w, h, d, x, y, z, rx, ry, rz, o) { var mn = Math.min(w, h, d), g = board(w, h, d, Math.min(0.012, mn * 0.18)); o = o || {}; if (o.grain == null) o.grain = w >= h && w >= d ? 0 : h >= d ? 1 : 2; put(mat, g, mtx(x, y, z, rx, ry, rz), 'box', o); },
      cyl: function (mat, r0, r1, h, x, y, z, rx, ry, rz, o) { var g = new T.CylinderGeometry(r0, r1, h, o && o.seg || 18, 1); o = Object.assign({ uvs: [Math.PI * 2 * Math.max(r0, r1), h] }, o || {}); put(mat, g, mtx(x, y, z, rx, ry, rz), 'keep', o); },
      lathe: function (mat, pts, x, y, z, seg, rx, ry, rz, o) { var L = 0, mr = 0; pts.forEach(function (p, i) { if (i) L += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); mr = Math.max(mr, p[0]); });
        var g = new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(Math.max(0.0004, p[0]), p[1]); }), seg || 24); put(mat, g, mtx(x, y, z, rx, ry, rz, o && o.sc), 'keep', Object.assign({ uvs: [Math.PI * 2 * mr, L] }, o || {})); },
      sph: function (mat, r, x, y, z, sc, o) { put(mat, new T.SphereGeometry(r, o && o.seg || 16, o && o.seg ? Math.ceil(o.seg * 0.7) : 11), mtx(x, y, z, o && o.rx, o && o.ry, o && o.rz, sc), 'keep', Object.assign({ uvs: [Math.PI * 2 * r, Math.PI * r] }, o || {})); },
      tor: function (mat, r, t, x, y, z, rx, ry, rz, arc, o) { put(mat, new T.TorusGeometry(r, t, 7, o && o.seg || 26, arc || Math.PI * 2), mtx(x, y, z, rx, ry, rz, o && o.sc), 'keep', Object.assign({ uvs: [(arc || 6.28) * r, 6.28 * t] }, o || {})); },
      tube: function (mat, pts, r, o) { var c = new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), !!(o && o.closed)), n = o && o.n || pts.length * 5; put(mat, new T.TubeGeometry(c, n, r, o && o.seg || 7, !!(o && o.closed)), new T.Matrix4(), 'keep', Object.assign({ uvs: [c.getLength(), 6.28 * r] }, o || {})); },
      done: function () {
        var G = new T.Group();
        for (var k in bins) {
          var L = bins[k], nv = 0, ni = 0; L.forEach(function (q) { nv += q.p.length / 3; ni += q.i.length; });
          var p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), u = new Float32Array(nv * 2), c = new Float32Array(nv * 3), ix = new Uint32Array(ni), v0 = 0, i0 = 0;
          L.forEach(function (q) { p.set(q.p, v0 * 3); n.set(q.n, v0 * 3); u.set(q.u, v0 * 2); c.set(q.c, v0 * 3); for (var i = 0; i < q.i.length; i++) ix[i0 + i] = q.i[i] + v0; v0 += q.p.length / 3; i0 += q.i.length; });
          var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('uv', new T.BufferAttribute(u, 2)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeBoundingSphere();
          var me = new T.Mesh(g, (M[k] || M.plain).m); me.name = 'joinery:' + k; G.add(me);
        }
        bins = {}; return G;
      }
    };
    for (var t in THINGS) (function (f) { B[t] = function () { return f.apply(null, [B].concat(Array.prototype.slice.call(arguments))); }; })(THINGS[t]);
    return B;
  }

  // ------------------------------------------------------------------ the things (B first; then where: x, y, z and what they need)
  var PI = Math.PI;
  function turned(B, m, r, h, x, z, y0) { B.lathe(m, [[0, 0], [r * 0.8, 0], [r * 0.9, h * 0.04], [r * 1.15, h * 0.12], [r * 0.7, h * 0.2], [r * 0.85, h * 0.45], [r * 1.0, h * 0.62], [r * 0.66, h * 0.72], [r * 1.2, h * 0.8], [r * 1.2, h], [0, h]], x, y0 || 0, z, 12); }
  var THINGS = {
    // a table: a planked top on turned or squared legs with a stretcher; style 'turned' | 'square' | 'trestle'
    table: function (B, x, z, w, d, h, style, m, ry) { m = m || 'oak'; B.at(x, 0, z, ry || 0, function () {
      var n = Math.max(2, Math.round(d / 0.2)), i, pw = d / n; for (i = 0; i < n; i++) B.box(m, w + (B.R() - 0.5) * 0.01, 0.042, pw - 0.004, 0, h - 0.021 + (B.R() - 0.5) * 0.002, -d / 2 + pw * (i + 0.5));
      var lx = w / 2 - 0.1, lz = d / 2 - 0.08;
      if (style === 'trestle') [-1, 1].forEach(function (s) { B.box(m, 0.07, 0.05, d * 0.86, s * lx, h - 0.067, 0); B.box(m, 0.08, 0.06, d * 0.8, s * lx, 0.03, 0); B.box(m, 0.075, h - 0.12, 0.15, s * lx, h / 2, 0); B.box(m, 0.05, h * 0.5, 0.05, s * lx, h * 0.62, d * 0.17, 0.62); B.box(m, 0.05, h * 0.5, 0.05, s * lx, h * 0.62, -d * 0.17, -0.62); });
      else [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { if (style === 'turned') { turned(B, m, 0.034, h - 0.042, s * lx, t * lz); } else B.box(m, 0.07, h - 0.042, 0.07, s * lx, (h - 0.042) / 2, t * lz); }); B.box(m, 0.03, 0.1, d - 0.2, s * lx, h - 0.1, 0); if (style !== 'turned') B.box(m, 0.04, 0.05, d - 0.2, s * lx, 0.14, 0); });
      if (style === 'trestle') B.box(m, w - 0.14, 0.07, 0.035, 0, h * 0.36, 0); else { [-1, 1].forEach(function (t) { B.box(m, w - 0.2, 0.1, 0.028, 0, h - 0.1, t * lz); }); if (style !== 'turned') B.box(m, w - 0.2, 0.05, 0.04, 0, 0.14, 0); }
    }); },
    bench: function (B, x, z, w, ry, m, h) { m = m || 'oak'; h = h || 0.45; B.at(x, 0, z, ry || 0, function () { B.box(m, w, 0.05, 0.3, 0, h - 0.025, 0); [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.box(m, 0.05, h, 0.05, s * (w / 2 - 0.14), h / 2 - 0.02, t * 0.1, t * -0.14, 0, s * 0.12); }); }); B.box(m, w - 0.32, 0.045, 0.03, 0, 0.17, 0); }); },
    stool: function (B, x, z, h, m) { m = m || 'oak'; h = h || 0.45; B.lathe(m, [[0, h - 0.04], [0.15, h - 0.04], [0.165, h - 0.028], [0.165, h - 0.008], [0.15, h], [0, h - 0.004]], x, 0, z, 22); for (var i = 0; i < 3; i++) { var a = i * 2.094 + 0.4; B.cyl(m, 0.017, 0.022, h - 0.02, x + Math.cos(a) * 0.115, h / 2 - 0.02, z + Math.sin(a) * 0.115, Math.sin(a) * 0.17, 0, -Math.cos(a) * 0.17); } },
    // a high-backed settle or chair with a cushion and a wool throw
    chair: function (B, x, z, ry, o) { o = o || {}; var m = o.m || 'dark', w = o.w || 0.56; B.at(x, 0, z, ry || 0, function () {
      [-1, 1].forEach(function (s) { B.box(m, 0.055, o.h || 1.12, 0.055, s * w / 2, (o.h || 1.12) / 2, -0.24, -0.06); turned(B, m, 0.03, 0.62, s * w / 2, 0.24); B.box(m, 0.075, 0.035, 0.6, s * w / 2, 0.635, 0.02); B.box(m, 0.03, 0.05, 0.46, s * w / 2, 0.16, 0); });
      B.box(m, w, 0.04, 0.52, 0, 0.42, 0); B.box(m, w, 0.08, 0.03, 0, 0.37, 0.23); for (var i = 0; i < 5; i++) B.box(m, w / 5 - 0.012, 0.52, 0.02, -w / 2 + w / 5 * (i + 0.5), 0.73, -0.245, -0.06);
      B.box(m, w + 0.02, 0.11, 0.035, 0, 1.04, -0.265, -0.06);
      if (o.cushion) { B.sph(o.cushion, 0.5, 0, 0.475, 0.0, [w * 0.94, 0.11, 0.48], { seg: 22 }); B.sph(o.cushion, 0.5, 0, 0.72, -0.18, [w * 0.86, 0.44, 0.13], { seg: 22, rx: -0.12 }); }
      if (o.fur) B.sph(o.fur, 0.5, 0, 0.78, -0.21, [w * 1.06, 0.66, 0.1], { seg: 20, rx: -0.08 });
    }); },
    // boards on brackets against the wall (z: the wall); n shelves h apart from y up
    shelf: function (B, x, y, z, w, d, n, h, m) { m = m || 'oak'; for (var i = 0; i < n; i++) { B.box(m, w, 0.032, d, x, y + i * h, z + d / 2); [-1, 1].forEach(function (s) { B.box(m, 0.035, 0.16, 0.03, x + s * (w / 2 - 0.12), y + i * h - 0.095, z + 0.016); B.box(m, 0.03, 0.03, d * 1.05, x + s * (w / 2 - 0.12), y + i * h - 0.09, z + d * 0.4, -0.72); }); } },
    // an open case: sides, back, shelves (ys: their heights)
    rackcase: function (B, x, z, w, h, d, ys, m, ry) { m = m || 'oak'; B.at(x, 0, z, ry || 0, function () { [-1, 1].forEach(function (s) { B.box(m, 0.045, h, d, s * w / 2, h / 2, d / 2); }); for (var i = 0, n = Math.round(w / 0.2); i < n; i++) B.box(m, w / n - 0.003, h - 0.04, 0.016, -w / 2 + w / n * (i + 0.5), h / 2, 0.01); ys.forEach(function (y) { B.box(m, w - 0.04, 0.03, d - 0.02, 0, y, d / 2 + 0.005); }); B.box(m, w + 0.12, 0.05, d + 0.07, 0, h + 0.02, d / 2 + 0.01); B.box(m, w + 0.06, 0.09, d + 0.03, 0, 0.045, d / 2 + 0.005); }); },
    crate: function (B, x, y, z, w, h, d, ry, m, lid) { m = m || 'pale'; B.at(x, y, z, ry || 0, function () { var n = Math.max(2, Math.round(h / 0.13)), i; for (i = 0; i < n; i++) { var yy = h / n * (i + 0.5), bh = h / n - 0.008; [-1, 1].forEach(function (s) { B.box(m, w, bh, 0.018, 0, yy, s * (d / 2 - 0.009)); B.box(m, 0.018, bh, d - 0.036, s * (w / 2 - 0.009), yy, 0); }); }
      [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.box(m, 0.045, h, 0.022, s * (w / 2 - 0.03), h / 2, t * (d / 2 + 0.01)); }); }); B.box(m, w - 0.03, 0.02, d - 0.03, 0, 0.02, 0); if (lid !== false) for (i = 0; i < 3; i++) B.box(m, w, 0.02, d / 3 - 0.006, 0, h + 0.01, -d / 2 + d / 3 * (i + 0.5)); }); },
    barrel: function (B, x, y, z, r, h, o) { o = o || {}; var lie = o.lie; B.tilt(x, y + (lie ? r : 0), z, lie ? PI / 2 : 0, o.ry || 0, 0, function () { var y0 = lie ? -h / 2 : 0, f = function (t) { return r * (0.82 + 0.18 * Math.sin(PI * (0.06 + 0.88 * t))); }, pts = [], i; for (i = 0; i <= 10; i++) pts.push([f(i / 10), y0 + h * i / 10]);
      var N = 16; for (i = 0; i < N; i++) { var g = new B.T.LatheGeometry(pts.map(function (p) { return new B.T.Vector2(p[0], p[1]); }), 2, i / N * PI * 2 + 0.008, PI * 2 / N - 0.016); B.geo(o.m || 'oak', g, 0, 0, 0, 0, 0, 0, null, { uvs: [r * PI * 2 / N, h] }); }
      B.lathe('dark', [[0, y0 + 0.03], [f(0) * 0.985, y0 + 0.03]], 0, 0, 0, 20); B.lathe(o.open || 'oak', [[f(1) * 0.985, y0 + h - 0.035], [0, y0 + h - 0.035]], 0, 0, 0, 20); B.lathe('dark', [[f(1) * 0.93, y0 + h - 0.04], [f(1) * 0.93, y0 + h]], 0, 0, 0, 20);
      [0.07, 0.24, 0.76, 0.93].forEach(function (t) { B.lathe('iron', [[f(t - 0.03) + 0.003, y0 + h * t - 0.018], [f(t) + 0.0055, y0 + h * t - 0.017], [f(t) + 0.0055, y0 + h * t + 0.017], [f(t + 0.03) + 0.003, y0 + h * t + 0.018]], 0, 0, 0, 24); });
      if (o.tap) { B.cyl('brass', 0.012, 0.014, 0.1, 0, y0 + h + 0.03, o.lie ? r * 0.55 : 0, 0, 0, 0); B.cyl('brass', 0.016, 0.016, 0.05, 0, y0 + h + 0.07, o.lie ? r * 0.55 + 0.02 : 0, PI / 2); }
    }); },
    cradle: function (B, x, z, w, r) { [-1, 1].forEach(function (s) { B.box('dark', w, 0.08, 0.09, x, 0.1, z + s * 0.2); B.box('dark', 0.09, 0.14, 0.09, x - w / 2 + 0.06, 0.07, z + s * 0.2); B.box('dark', 0.09, 0.14, 0.09, x + w / 2 - 0.06, 0.07, z + s * 0.2); }); },
    basket: function (B, x, y, z, r, h, fill) { var i; for (i = 0; i < Math.round(h / 0.022); i++) { var t = i / (h / 0.022), rr = r * (0.76 + 0.24 * Math.sin(t * 1.5)); B.tor('straw', rr, 0.0125, x, y + 0.012 + i * 0.022, z, PI / 2, 0, i * 0.7, null, { seg: 20, col: i % 2 ? [0.5, 0.42, 0.32] : [0.6, 0.5, 0.37] }); } B.tor('straw', r * 1.0, 0.018, x, y + h, z, PI / 2, 0, 0, null, { seg: 22, col: [0.45, 0.36, 0.27] }); B.lathe('straw', [[0, y + 0.02], [r * 0.76, y + 0.02]], x, 0, z, 16, 0, 0, 0, { col: [0.3, 0.25, 0.2] });
      if (fill) for (i = 0; i < 16; i++) { var a = i * 2.4, q = Math.sqrt(i / 16) * r * 0.78; B.sph(fill, 0.042, x + Math.cos(a) * q, y + h * 0.86 + (1 - q / r) * 0.05, z + Math.sin(a) * q, [1, 0.92, 1], { seg: 10, col: fill === 'apple' ? [0.8 + B.R() * 0.5, 0.7 + B.R() * 1.4, 0.8] : null }); } },
    sack: function (B, x, y, z, r, h, o) { o = o || {}; var ph = B.R() * 6, g = new B.T.LatheGeometry([[0, 0], [0.7, 0.0], [0.95, 0.07], [1.03, 0.25], [1.0, 0.48], [0.86, 0.68], [0.5, 0.83], [0.24, 0.88], [0.2, 0.9], [0.34, 0.97], [0.4, 1.03], [0.2, 1.0], [0, 0.96]].map(function (p) { return new B.T.Vector2(p[0] * r, p[1] * h); }), 30), P = g.attributes.position, i;
      for (i = 0; i < P.count; i++) { var X = P.getX(i), Y = P.getY(i), Z = P.getZ(i), a = Math.atan2(Z, X), t = Y / h, k = 1 + 0.07 * Math.sin(a * 2 + ph) + 0.05 * Math.sin(a * 5 + ph * 2 + t * 5) + (t > 0.6 ? 0.1 * Math.sin(a * 9) : 0.02 * Math.sin(a * 13 + t * 9)); P.setXYZ(i, X * k, Y * (1 - 0.05 * Math.sin(a + ph)), Z * k); } g.computeVertexNormals();
      B.geo(o.m || 'sacking', g, x, y, z, 0, ph, 0, null, { uvs: [PI * 2 * r, h * 1.3] }); B.tor('straw', r * 0.22, 0.01, x, y + h * 0.89, z, PI / 2, 0, 0, null, { col: [0.4, 0.33, 0.25] }); },
    jar: function (B, x, y, z, r, h, m, lid) { B.lathe(m || 'stoneware', [[0, 0], [r * 0.72, 0], [r * 0.8, h * 0.04], [r, h * 0.35], [r * 0.96, h * 0.62], [r * 0.66, h * 0.86], [r * 0.64, h * 0.92], [r * 0.76, h * 0.97], [r * 0.74, h], [r * 0.6, h * 0.98], [r * 0.58, h * 0.88]], x, y, z, 20); if (lid === 'cloth') { B.lathe('linen', [[r * 0.98, h * 0.84], [r * 0.82, h * 0.93], [r * 0.78, h * 1.03], [0, h * 1.05]], x, y, z, 16); B.tor('straw', r * 0.8, 0.005, x, y + h * 0.92, z, PI / 2, 0, 0, null, { col: [0.4, 0.3, 0.2] }); } else if (lid) B.lathe(m === 'glass' ? 'oak' : m || 'stoneware', [[r * 0.8, h], [r * 0.78, h * 1.05], [r * 0.18, h * 1.1], [r * 0.2, h * 1.18], [0, h * 1.2]], x, y, z, 16); else B.lathe('dark', [[r * 0.62, h * 0.9], [0, h * 0.9]], x, y, z, 12); },
    // a glass vessel with something in it (col: [r, g, b])
    flask: function (B, x, y, z, r, h, col, kind) { var f = kind === 'tall' ? [[0, 0], [r * 0.9, 0], [r, h * 0.05], [r, h * 0.6], [r * 0.4, h * 0.76], [r * 0.36, h * 0.95], [r * 0.5, h]] : [[0, 0], [r * 0.6, 0], [r * 0.95, h * 0.14], [r, h * 0.28], [r * 0.8, h * 0.48], [r * 0.3, h * 0.66], [r * 0.28, h * 0.93], [r * 0.42, h]]; var top = kind === 'tall' ? 0.5 : 0.4, l = f.filter(function (p) { return p[1] <= h * top; }).map(function (p) { return [p[0] * 0.92, p[1] + 0.003]; }); l.push([l[l.length - 1][0] * 0.94, h * top], [0, h * top]); if (col) B.lathe('potion', l, x, y, z, 16, 0, 0, 0, { col: col }); B.lathe('glass', f, x, y, z, 18, 0, 0, 0, { col: [1, 1, 1] }); B.cyl('oak', r * 0.3, r * 0.26, h * 0.1, x, y + h * 0.99, z); },
    bottle: function (B, x, y, z, r, h, m) { B.lathe(m || 'glazed', [[0, 0], [r, 0], [r * 1.02, h * 0.06], [r, h * 0.52], [r * 0.72, h * 0.66], [r * 0.32, h * 0.76], [r * 0.3, h * 0.94], [r * 0.4, h * 0.96], [r * 0.38, h], [0, h]], x, y, z, 16); },
    bowl: function (B, x, y, z, r, h, m, fill) { B.lathe(m || 'oak', [[0, 0], [r * 0.45, 0], [r * 0.5, h * 0.08], [r * 0.86, h * 0.5], [r, h], [r * 0.93, h], [r * 0.78, h * 0.5], [r * 0.4, h * 0.16], [0, h * 0.14]], x, y, z, 24); if (fill) B.lathe(fill, [[r * 0.86, h * 0.74], [r * 0.5, h * 0.84], [0, h * 0.88]], x, y, z, 18); },
    plate: function (B, x, y, z, r, m) { B.lathe(m || 'steel', [[0, 0.004], [r * 0.6, 0.004], [r * 0.7, 0.012], [r, 0.018], [r, 0.022], [r * 0.7, 0.017], [r * 0.6, 0.009], [0, 0.009]], x, y, z, 24); },
    mug: function (B, x, y, z, r, h, m) { m = m || 'steel'; B.lathe(m, [[0, 0], [r, 0], [r * 1.04, h * 0.08], [r * 0.9, h * 0.5], [r * 0.95, h], [r * 0.86, h], [r * 0.8, h * 0.12], [0, h * 0.1]], x, y, z, 18); B.tor(m, h * 0.3, r * 0.13, x + r * 0.98, y + h * 0.52, z, 0, 0, -PI / 2, PI, { seg: 12 }); },
    loaf: function (B, x, y, z, r, ry) { B.sph('bread', r, x, y + r * 0.42, z, [1.5, 0.62, 0.85], { ry: ry || 0, seg: 18 }); },
    cheese: function (B, x, y, z, r, h) { B.lathe('bread', [[0, 0], [r * 0.96, 0], [r, h * 0.12], [r, h * 0.88], [r * 0.96, h], [0, h]], x, y, z, 26, 0, 0, 0, { col: [1.15, 1.25, 1.2] }); },
    // a candle on a holder; the caller lights it (P.flame at the point given back)
    candle: function (B, x, y, z, h, holder, m) { var y0 = y; if (holder === 'stick') { B.lathe(m || 'brass', [[0, 0], [0.055, 0], [0.058, 0.01], [0.03, 0.022], [0.012, 0.04], [0.014, 0.09], [0.024, 0.1], [0.012, 0.115], [0.013, 0.17], [0.034, 0.18], [0.034, 0.188], [0, 0.186]], x, y, z, 18); y0 = y + 0.182; } else { B.lathe(m || 'iron', [[0, 0], [0.052, 0], [0.062, 0.014], [0.057, 0.014], [0.048, 0.005], [0, 0.005]], x, y, z, 18); y0 = y + 0.005; }
      B.lathe('wax', [[0.017, 0], [0.0165, h * 0.7], [0.0155, h], [0.009, h * 1.005], [0, h * 0.985]], x, y0, z, 12); for (var i = 0; i < 3; i++) { var a = B.R() * 6; B.cyl('wax', 0.0035, 0.005, h * 0.4, x + Math.cos(a) * 0.0165, y0 + h * 0.74, z + Math.sin(a) * 0.0165, 0, 0, 0, { seg: 6 }); } B.cyl('black', 0.0014, 0.0014, 0.014, x, y0 + h + 0.005, z, 0, 0, 0, { seg: 5 }); return y0 + h + 0.006; },
    // a small still flame (rows of candles: one drawing for all of them)
    lick: function (B, x, y, z, s) { B.lathe('lit', [[0, 0], [0.006, 0.004], [0.0085, 0.013], [0.006, 0.026], [0, 0.044]].map(function (p) { return [p[0] * s, p[1] * s]; }), x, y, z, 8, 0, 0, 0, { col: [1.5, 1.0, 0.42] }); },
    // an iron lantern hanging by its ring at y (the top); its light is at y - 0.21
    lantern: function (B, x, y, z, drop) { var h = 0.24, r = 0.075, i; if (drop) B.cyl('iron', 0.004, 0.004, drop, x, y + drop / 2 + 0.02, z, 0, 0, 0, { seg: 6 }); B.tor('iron', 0.024, 0.0045, x, y, z); B.lathe('iron', [[0.008, -0.02], [0.02, -0.035], [r * 1.25, -0.085], [r * 1.25, -0.095], [0, -0.09]], x, y, z, 6); B.lathe('iron', [[0, -h - 0.06], [r * 1.15, -h - 0.06], [r * 1.2, -h - 0.05], [r * 1.15, -h - 0.035], [0, -h - 0.035]], x, y, z, 6);
      for (i = 0; i < 6; i++) { var a = i * PI / 3 + PI / 6; B.cyl('iron', 0.0045, 0.0045, h - 0.05, x + Math.sin(a) * r * 1.08, y - h / 2 - 0.045, z + Math.cos(a) * r * 1.08, 0, 0, 0, { seg: 5 }); } B.cyl('glass', r, r, h - 0.06, x, y - h / 2 - 0.045, z, 0, 0, 0, { seg: 6, col: [1.6, 1.2, 0.7] }); B.cyl('wax', 0.016, 0.018, 0.09, x, y - h + 0.01, z, 0, 0, 0, { seg: 10 }); B.sph('glow', 0.013, x, y - h + 0.075, z, [0.8, 1.8, 0.8], { seg: 8 }); },
    // a row of books on a shelf from x along w (their backs toward +z), some leaning; k: how full 0..1
    books: function (B, x, y, z, w, hmax, d, k) { var a = x, end = x + w * (k == null ? 1 : k), C = ['leather', 'wine', 'moss', 'navy', 'black', 'leather', 'hide', 'leather', 'brown']; while (a < end - 0.02) { var t = 0.022 + B.R() * 0.036, h = hmax * (0.68 + B.R() * 0.3), dd = d * (0.8 + B.R() * 0.18), m = C[(B.R() * C.length) | 0], ln = B.R() < 0.07 && a > x + 0.1 ? -0.17 : 0; if (a + t > end) break; if (ln) a += 0.035;
        B.box(m, t, h, dd, a + t / 2, y + h / 2, z + dd / 2, 0, 0, ln); B.box('paper', t * 0.74, h * 0.985, dd * 0.9, a + t / 2 + (ln ? 0.001 : 0), y + h / 2 + 0.0035, z + dd * 0.44, 0, 0, ln); if (!ln) { [0.2, 0.5, 0.8].forEach(function (q) { B.box(m, t * 1.04, 0.008, 0.008, a + t / 2, y + h * q, z + dd + 0.001); }); if (B.R() < 0.45) B.box('gold', t * 0.62, h * 0.12, 0.002, a + t / 2, y + h * 0.65, z + dd + 0.0012); } a += t + 0.002; } },
    bookstack: function (B, x, y, z, n, s) { s = s || 1; var C = ['leather', 'wine', 'moss', 'navy', 'black'], yy = y; for (var i = 0; i < n; i++) { var t = (0.03 + B.R() * 0.025) * s, w = (0.2 + B.R() * 0.06) * s, d = (0.27 + B.R() * 0.05) * s, a = (B.R() - 0.5) * 0.7, m = C[(B.R() * 5) | 0]; B.box(m, w, t * 0.16, d, x, yy + t * 0.08, z, 0, a, 0); B.box(m, w, t * 0.16, d, x, yy + t * 0.92, z, 0, a, 0); B.at(x, yy, z, a, function () { B.box('paper', w * 0.94, t * 0.7, d * 0.95, w * 0.015, t * 0.5, 0); B.box(m, w * 0.03, t, d, -w * 0.485, t * 0.5, 0); }); yy += t; } return yy; },
    // an open book lying at x, y, z
    openbook: function (B, x, y, z, s, ry, rx) { B.tilt(x, y, z, rx || 0, ry || 0, 0, function () { [-1, 1].forEach(function (q) { B.box('leather', 0.17 * s, 0.006, 0.25 * s, q * 0.085 * s, 0.004, 0); var g = new B.T.PlaneGeometry(0.16 * s, 0.235 * s, 10, 1); g.rotateX(-PI / 2); var P = g.attributes.position; for (var i = 0; i < P.count; i++) { var t = (P.getX(i) * q / s + 0.08) / 0.16; P.setY(i, s * (0.012 + 0.02 * Math.sin(Math.min(1, (1 - t) * 1.15 + 0.03) * PI) * (1 - t) * 1.6 + 0.004)); } g.computeVertexNormals(); B.geo('paper', g, q * 0.081 * s, 0, 0, 0, 0, 0, null, { uvs: [0.16, 0.23] }); for (var l = 0; l < 9; l++) B.box('black', (0.09 + B.R() * 0.035) * s, 0.0006, 0.0035 * s, q * 0.088 * s, 0.0185 * s + 0.003 + 0.004 * s, (-0.09 + l * 0.0215) * s); }); }); },
    scrolls: function (B, x, y, z, n, l, r) { for (var i = 0; i < n; i++) { var c = i % 3, rr = Math.floor(i / 3); B.cyl('paper', r, r, l, x + (c - 1 + (rr % 2) * 0.5) * r * 2.05, y + r + rr * r * 1.75, z, PI / 2, 0, B.R(), { seg: 12 }); } },
    // a wool rug: a field, a border, a stripe, tassels; lies on the floor
    rug: function (B, x, z, w, d, ry, field, border, line) { B.at(x, 0, z, ry || 0, function () { var lay = function (m, ww, dd, y) { var g = new B.T.PlaneGeometry(ww, dd, 14, 8); g.rotateX(-PI / 2); var P = g.attributes.position; for (var i = 0; i < P.count; i++) P.setY(i, 0.0025 * Math.sin(P.getX(i) * 5 + P.getZ(i) * 3)); g.computeVertexNormals(); B.geo(m, g, 0, y, 0, 0, 0, 0, null, { uvs: [ww, dd] }); };
      B.box(border, w, 0.012, d, 0, 0.008, 0); lay(border, w, d, 0.0168); lay(line, w - 0.16, d - 0.16, 0.0195); lay(border, w - 0.2, d - 0.2, 0.0222); lay(field, w - 0.36, d - 0.36, 0.025); lay(line, (w - 0.36) * 0.42, (d - 0.36) * 0.42, 0.028); lay(border, (w - 0.36) * 0.36, (d - 0.36) * 0.34, 0.031);
      for (var i = 0, n = Math.round(d / 0.035); i < n; i++) [-1, 1].forEach(function (s) { B.box('linen', 0.07, 0.004, 0.008, s * (w / 2 + 0.03), 0.006, -d / 2 + 0.017 + i * 0.035, 0, (B.R() - 0.5) * 0.5, 0); }); }); },
    // cloth hanging from (x, y, z) w wide and h down, in soft folds; tie: gathered in at that share of its height
    curtain: function (B, x, y, z, w, h, m, o) { o = o || {}; var nx = Math.max(16, Math.round(w * 60)), ny = 14, g = new B.T.PlaneGeometry(w, h, nx, ny), P = g.attributes.position, ph = B.R() * 6, f = o.folds || w * 22; for (var i = 0; i < P.count; i++) { var X = P.getX(i), t = 0.5 - P.getY(i) / h, a = (0.35 + 0.65 * Math.min(1, t * 2)) * (o.amp || 0.022), k = o.tie ? 1 - 0.5 * Math.exp(-Math.pow((t - o.tie) / 0.16, 2)) : 1; P.setXYZ(i, X * k + (o.pull || 0) * t, P.getY(i), a * (Math.sin(X * f + ph) + 0.35 * Math.sin(X * f * 0.43 + ph * 2 + t * 2))); } g.computeVertexNormals(); B.geo(m, g, x, y - h / 2, z, 0, o.ry || 0, 0, null, { uvs: [w * 1.3, h] }); if (o.rod) { B.cyl(o.rod, 0.012, 0.012, w + 0.16, x, y + 0.01, z, 0, 0, PI / 2); [-1, 1].forEach(function (s) { B.sph(o.rod, 0.022, x + s * (w / 2 + 0.09), y + 0.01, z); }); } },
    // a dust sheet over something w x h x d (its shape shows in the drape), its hem on the floor
    sheet: function (B, x, z, w, h, d, ry, top) {
      var nr = 40, na = 96, pos = [], uv = [], idx = [], ph = B.R() * 6, i, j, e = 0.05;
      for (j = 0; j <= nr; j++) { var t = j / nr; for (i = 0; i <= na; i++) {
        var a = i / na * PI * 2, c = Math.cos(a), s = Math.sin(a), sq = Math.pow(Math.pow(Math.abs(c), 6) + Math.pow(Math.abs(s), 6), -1 / 6), dr = Math.max(0, (t - 0.4) / 0.6), rr = Math.min(1, t / 0.4), k = dr * dr * (3 - 2 * dr), cn = Math.pow(Math.abs(Math.sin(a * 2)), 4);
        // (the hem swings out in folds, most at the corners where the cloth is to spare; over the edge it bends round, it does not break)
        var fold = k * (0.05 * Math.sin(a * 10 + ph) + 0.035 * Math.sin(a * 17 + ph * 2 + dr) + 0.02 * Math.sin(a * 27 + ph) + 0.13 * cn), q = rr * (1 - e * (1 - Math.min(1, dr * 6))) + e * 0.6 * Math.min(1, dr * 6) + k * 0.07 + fold;
        var hh = top ? top(c * sq * rr, s * sq * rr) : 1, sag = 0.02 * rr * Math.sin(a * 2 + ph) + 0.012 * Math.sin(a * 3 + rr * 4 + ph), y = h * hh * (1 - 0.03 * Math.pow(rr, 8) - (dr > 0 ? 1 - Math.pow(1 - dr, 1.08) : 0) * 0.965) + sag * h * (1 - dr);
        pos.push(c * sq * w / 2 * q, Math.max(0.004 + 0.012 * (1 + Math.sin(a * 17 + ph * 2)) * 0.5, y), s * sq * d / 2 * q); uv.push(c * q, s * q); } }
      for (j = 0; j < nr; j++) for (i = 0; i < na; i++) { var p = j * (na + 1) + i, r = p + na + 1; idx.push(p, p + 1, r, p + 1, r + 1, r); }
      var g = new B.T.BufferGeometry(); g.setAttribute('position', new B.T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new B.T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      B.geo('sheet', g, x, 0, z, 0, ry || 0, 0, null, { col: [0.33, 0.305, 0.255], ao: function (px, py) { return 0.6 + 0.4 * Math.min(1, py / (h * 0.5)); } });
    },
    rope: function (B, x, y, z, r, n) { for (var i = 0; i < n; i++) B.tor('straw', r * (1 + 0.05 * Math.sin(i * 2)), 0.013, x + 0.008 * Math.sin(i * 1.7), y + 0.013 + i * 0.021, z, PI / 2, 0, i, null, { seg: 24, col: [0.62, 0.55, 0.42] }); },
    ham: function (B, x, y, z, s) { B.cyl('straw', 0.004, 0.004, 0.14 * s, x, y - 0.07 * s, z, 0, 0, 0, { seg: 5 }); B.lathe('meat', [[0, 0], [0.018, 0.0], [0.024, -0.07], [0.05, -0.13], [0.095, -0.24], [0.1, -0.33], [0.07, -0.4], [0, -0.42]].map(function (p) { return [p[0] * s, p[1] * s]; }).reverse(), x, y - 0.13 * s, z, 18, 0, B.R() * 6, 0, { sc: [1, 1, 0.72] }); },
    sausages: function (B, x, y, z, n) { for (var i = 0; i < n; i++) { B.tor('meat', 0.055, 0.017, x + i * 0.05, y - 0.07 - (i % 2) * 0.02, z, 0, 0.5, PI, PI, { seg: 14, sc: [0.7, 1.6, 1] }); } },
    onions: function (B, x, y, z, n) { for (var i = 0; i < n; i++) B.sph('bread', 0.033, x + Math.sin(i * 2.4) * 0.032, y - 0.05 - i * 0.036, z + Math.cos(i * 2.4) * 0.028, [1, 0.9, 1], { seg: 10, col: [1.05, 0.95, 0.85] }); B.cyl('straw', 0.007, 0.007, 0.1, x, y - 0.03, z, 0, 0, 0, { seg: 5 }); },
    pan: function (B, x, y, z, r, m) { B.lathe(m || 'copper', [[0, 0], [r * 0.92, 0], [r, 0.012], [r * 1.02, r * 0.34], [r * 0.98, r * 0.34], [r * 0.95, 0.018], [0, 0.008]], x, y - r, z, 26, PI / 2); B.box('iron', 0.018, r * 1.5, 0.006, x, y + r * 0.62, z + r * 0.3); B.tor('iron', 0.014, 0.003, x, y + r * 1.4, z + r * 0.3); },
    // a smith's anvil on a banded stump
    anvil: function (B, x, z, ry, s) { s = s || 1; B.tilt(x, 0, z, 0, ry || 0, 0, function () { B.lathe('dark', [[0, 0], [0.23, 0], [0.225, 0.06], [0.205, 0.42], [0.2, 0.46], [0, 0.46]], 0, 0, 0, 26); [0.09, 0.38].forEach(function (y) { B.lathe('iron', [[0.226 - y * 0.05, y - 0.02], [0.231 - y * 0.05, y - 0.02], [0.23 - y * 0.05, y + 0.02], [0.225 - y * 0.05, y + 0.02]], 0, 0, 0, 26); });
      var sh = new B.T.Shape(); sh.moveTo(-0.17, 0); sh.lineTo(0.15, 0); sh.lineTo(0.15, 0.035); sh.quadraticCurveTo(0.08, 0.05, 0.075, 0.12); sh.lineTo(0.17, 0.15); sh.lineTo(0.2, 0.25); sh.lineTo(0.12, 0.25); sh.lineTo(0.12, 0.27); sh.lineTo(-0.27, 0.27); sh.lineTo(-0.27, 0.2); sh.quadraticCurveTo(-0.16, 0.17, -0.1, 0.12); sh.quadraticCurveTo(-0.11, 0.05, -0.17, 0.035); sh.closePath();
      var g = new B.T.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -0.06); B.geo('iron', g, 0, 0.47, 0, 0, 0, 0, null, { box: true, col: [1.2, 1.2, 1.25] }); B.lathe('iron', [[0, 0.24], [0.018, 0.2], [0.045, 0.07], [0.056, 0]].reverse(), 0.19, 0.47 + 0.21, 0, 18, 0, 0, -PI / 2, { sc: [1, 1, 0.85], col: [1.2, 1.2, 1.25] }); }, [s, s, s]); },
    logs: function (B, x, y, z, w, rows, r, l) { r = r || 0.06; l = l || 0.42; var n = Math.floor(w / (r * 2)); for (var j = 0; j < rows; j++) for (var i = 0; i < n - (j % 2); i++) { var rr = r * (0.8 + B.R() * 0.22), cx = x - w / 2 + r + i * r * 2 + (j % 2) * r, cy = y + r + j * r * 1.72, cz = z + (B.R() - 0.5) * 0.05; B.cyl('old', rr, rr, l, cx, cy, cz, PI / 2, 0, B.R(), { seg: 11, col: [0.62 + B.R() * 0.2, 0.55, 0.48] }); B.cyl('pale', rr * 0.9, rr * 0.9, 0.004, cx, cy, cz + l / 2 + 0.002, PI / 2, 0, 0, { seg: 11 }); } },
    straw: function (B, x, y, z, w, d, n) { for (var i = 0; i < n; i++) { var a = B.R() * PI, l = 0.12 + B.R() * 0.2; B.box('straw', l, 0.0035, 0.006, x + (B.R() - 0.5) * w, y + 0.006 + B.R() * 0.03, z + (B.R() - 0.5) * d, (B.R() - 0.5) * 0.4, a, (B.R() - 0.5) * 0.3, { col: [0.8 + B.R() * 0.4, 0.75 + B.R() * 0.35, 0.6] }); } },
    bale: function (B, x, y, z, w, h, d, ry) { B.at(x, y, z, ry || 0, function () { B.box('straw', w, h, d, 0, h / 2, 0, 0, 0, 0, { grain: 0 }); B.straw(0, h, 0, w, d, 40); [-0.25, 0.25].forEach(function (q) { B.box('sacking', 0.014, h + 0.008, d + 0.008, q * w, h / 2, 0); }); for (var i = 0; i < 40; i++) B.box('straw', 0.14, 0.004, 0.006, (B.R() - 0.5) * w, B.R() * h, d / 2 + 0.004, 0, (B.R() - 0.5) * 0.5, (B.R() - 0.5) * 0.9); }); },
    // coins: a heap r wide and h high over scattered ones; stacks: straight piles
    coins: function (B, x, y, z, r, h, n, m) { var g = new B.T.CylinderGeometry(0.0195, 0.0195, 0.004, 10); if (h > 0.02) B.lathe(m || 'gold', [[0, h * 0.96], [r * 0.3, h * 0.82], [r * 0.62, h * 0.46], [r * 0.9, h * 0.1], [r, 0]].reverse(), x, y, z, 26, 0, 0, 0, { col: [0.26, 0.23, 0.16] }); if (h > 0.02) n = Math.round(n * 2.6); for (var i = 0; i < n; i++) { var q = Math.pow(B.R(), 0.66) * 1.12, a = B.R() * 6.28, hh = q < 1 ? h * Math.max(0, 1 - Math.pow(q, 1.25)) : 0; B.geo(m || 'gold', g, x + Math.cos(a) * q * r, y + hh + 0.003, z + Math.sin(a) * q * r, (B.R() - 0.5) * (h > 0.02 ? 0.8 : 0.05), 0, (B.R() - 0.5) * (h > 0.02 ? 0.8 : 0.05), null, { uvs: [0.05, 0.05] }); } },
    coinstack: function (B, x, y, z, n, m) { for (var i = 0; i < n; i++) B.cyl(m || 'gold', 0.0145, 0.0145, 0.0034, x + (B.R() - 0.5) * 0.003, y + 0.002 + i * 0.0036, z + (B.R() - 0.5) * 0.003, 0, 0, 0, { seg: 14 }); },
    ingots: function (B, x, y, z, n, m, ry) { B.at(x, y, z, ry || 0, function () { var i = 0, row = 0, per = 3; while (i < n) { for (var k = 0; k < per && i < n; k++, i++) { var g = new B.T.CylinderGeometry(0.036, 0.05, 0.045, 4, 1); g.rotateY(PI / 4); g.scale(1, 1, 2.6); var f = g.toNonIndexed(); f.computeVertexNormals(); if (row % 2) B.geo(m, f, 0, 0.023 + row * 0.047, (k - (per - 1) / 2) * 0.085, 0, PI / 2, 0, null, { box: true }); else B.geo(m, f, (k - (per - 1) / 2) * 0.085, 0.023 + row * 0.047, 0, 0, 0, 0, null, { box: true }); } row++; } }); },
    // a bolt of cloth lying or standing
    bolt: function (B, x, y, z, r, l, m, rx, rz) { B.tilt(x, y, z, rx || 0, 0, rz || 0, function () { B.cyl(m, r, r, l, 0, 0, 0, 0, 0, 0, { seg: 20 }); B.cyl('oak', r * 0.25, r * 0.25, l + 0.05, 0, 0, 0, 0, 0, 0, { seg: 10 }); B.tor(m, r * 0.7, r * 0.05, 0, l / 2, 0, PI / 2); }); },
    // a tanned hide hung flat (its outline ragged), w x h, facing +z
    hide: function (B, x, y, z, w, h, m, rz) { var sh = new B.T.Shape(), n = 40, ph = B.R() * 6; for (var i = 0; i < n; i++) { var a = i / n * PI * 2, c = Math.cos(a), s = Math.sin(a), k = 0.8 + 0.2 * Math.pow(Math.abs(Math.sin(a * 2)), 1.4) * 1.3 + 0.03 * Math.sin(a * 9 + ph); if (i) sh.lineTo(c * k * w / 2, s * k * h / 2); else sh.moveTo(c * k * w / 2, s * k * h / 2); } sh.closePath(); var g = new B.T.ShapeGeometry(sh), P = g.attributes.position; for (i = 0; i < P.count; i++) P.setZ(i, 0.012 * Math.sin(P.getX(i) * 9 + ph) * Math.cos(P.getY(i) * 7)); g.computeVertexNormals(); B.geo(m || 'hide', g, x, y, z, 0, 0, rz || 0, null, { uvs: [1, 1] }); },
    // a picture frame or a board with something on it
    frame: function (B, x, y, z, w, h, m, inside) { var t = 0.05; [-1, 1].forEach(function (s) { B.box(m || 'dark', w, t, 0.03, x, y + s * (h / 2 - t / 2), z + 0.015); B.box(m || 'dark', t, h - 2 * t, 0.03, x + s * (w / 2 - t / 2), y, z + 0.015); }); B.box(inside || 'paper', w - t, h - t, 0.01, x, y, z + 0.008); },
    broom: function (B, x, z, ry) { B.tilt(x, 0, z, -0.16, ry || 0, 0.05, function () { B.cyl('oak', 0.013, 0.014, 1.2, 0, 0.82, 0); for (var i = 0; i < 26; i++) { var a = i * 2.4, q = Math.sqrt(i / 26) * 0.05; B.cyl('straw', 0.004, 0.003, 0.32, Math.cos(a) * q, 0.17, Math.sin(a) * q, -Math.sin(a) * q * 3, 0, Math.cos(a) * q * -3, { seg: 4, col: [0.65, 0.55, 0.4] }); } B.tor('sacking', 0.03, 0.007, 0, 0.29, 0, PI / 2); }); },
    // green things: a leafy clump (herb), h high; col the leaf's tint
    herb: function (B, x, y, z, r, h, n, col, flower) { for (var i = 0; i < n; i++) { var a = i * 2.399 + B.R(), lean = 0.15 + 0.75 * Math.sqrt(i / n), l = h * (1.05 - 0.45 * lean) * (0.8 + B.R() * 0.4), w = 0.012 + B.R() * 0.014, g = new B.T.PlaneGeometry(w, l, 2, 4), P = g.attributes.position; for (var k = 0; k < P.count; k++) { var t = P.getY(k) / l + 0.5; P.setXYZ(k, P.getX(k) * Math.sin(Math.min(1, t + 0.12) * PI) * 1.6, t * l * (1 - 0.25 * lean * t), Math.abs(P.getX(k)) * 0.5 + t * t * l * lean * 0.7); } g.computeVertexNormals(); var c = [col[0] * (0.7 + B.R() * 0.6), col[1] * (0.75 + B.R() * 0.45), col[2] * (0.7 + B.R() * 0.5)]; B.geo('leaf', g, x + Math.cos(a) * r * lean * 0.35, y, z + Math.sin(a) * r * lean * 0.35, 0, PI / 2 - a, 0, null, { col: c, ao: function (px, py) { return 0.45 + 0.55 * Math.min(1, py / (h * 0.5)); } }); if (flower && i % 4 === 0) B.sph('plain', 0.011, x + Math.cos(a) * (r * lean * 0.35 + l * lean * 0.6), y + l * (1 - 0.2 * lean), z + Math.sin(a) * (r * lean * 0.35 + l * lean * 0.6), [1, 0.7, 1], { seg: 7, col: flower }); } },
    // a bunch of dried herbs hanging head down from y
    bunch: function (B, x, y, z, l, col) { B.cyl('straw', 0.0025, 0.0025, 0.1, x, y - 0.05, z, 0, 0, 0, { seg: 4 }); B.tor('straw', 0.012, 0.004, x, y - 0.1, z, PI / 2); B.tilt(x, y - 0.09, z, PI, 0, 0, function () { B.herb(0, 0, 0, l * 0.55, l, 22, col); }); }
  };

  // a flat face (a wall, a floor, a ceiling) in the maker's own frame, its texture running on from piece to piece, shaded by ao(x, y, z), with
  // openings left out: f { to: '+z'|'+x'|'-x'|'+y'|'-y', a0, a1, b0, b1 (its two ways: x or z, then y or z), at, holes [[a0, a1, b0, b1]], step, ao }
  THINGS.face = function (B, mat, f) {
    var holes = f.holes || [], A = [f.a0, f.a1], C = [f.b0, f.b1], T = B.T;
    holes.forEach(function (h) { A.push(h[0], h[1]); C.push(h[2], h[3]); });
    var cut = function (l, lo, hi) { return l.filter(function (v) { return v >= lo - 1e-6 && v <= hi + 1e-6; }).sort(function (a, b) { return a - b; }).filter(function (v, i, q) { return !i || v - q[i - 1] > 1e-4; }); };
    A = cut(A, f.a0, f.a1); C = cut(C, f.b0, f.b1);
    var pos = [], nor = [], idx = [], N = { '+z': [0, 0, 1], '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0] }[f.to], st = f.step || 0.3;
    var P = function (a, b) { return f.to === '+z' ? [a, b, f.at] : f.to[1] === 'x' ? [f.at, b, a] : [a, f.at, b]; }, flip = f.to === '+x' || f.to === '+y';
    for (var i = 0; i < A.length - 1; i++) for (var j = 0; j < C.length - 1; j++) {
      var am = (A[i] + A[i + 1]) / 2, bm = (C[j] + C[j + 1]) / 2; if (holes.some(function (h) { return am > h[0] && am < h[1] && bm > h[2] && bm < h[3]; })) continue;
      var na = Math.max(1, Math.ceil((A[i + 1] - A[i]) / st)), nb = Math.max(1, Math.ceil((C[j + 1] - C[j]) / st)), v0 = pos.length / 3;
      for (var q = 0; q <= nb; q++) for (var p = 0; p <= na; p++) { var X = P(A[i] + (A[i + 1] - A[i]) * p / na, C[j] + (C[j + 1] - C[j]) * q / nb); pos.push(X[0], X[1], X[2]); nor.push(N[0], N[1], N[2]); }
      for (q = 0; q < nb; q++) for (p = 0; p < na; p++) { var a = v0 + q * (na + 1) + p, b = a + 1, c = a + na + 1, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    B.geo(mat, g, 0, 0, 0, 0, 0, 0, null, { box: true, fix: true, ao: f.ao, grain: f.grain == null ? 1 : f.grain });
  };

  window.AFKJoinery = { mats: mats, maker: maker, SPEC: SPEC, THINGS: THINGS, rng: rng };
})();
