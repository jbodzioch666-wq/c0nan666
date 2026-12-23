/* ==========================================================================
 * DEPTHCRAWL AFK - finish3d.js  (what each material tier looks like on a hero's armour; THREE only, no rules, no scene)
 * ==========================================================================
 * One classic script, one global: AFKFinish. body3d.js asks it for every body and gear file that carries tex.mask (tools/afk-heroes/mask.py:
 * R plate metal, G trim metal, B dyed cloth); files without a mask keep their own colours and METAL_TINT.
 *
 *   AFKFinish.get(fam, tier, cls) -> a finish | null     the row of FAMILIES[fam] with the class's cloth (CLOTH) and its own changes (OVER) over it
 *   AFKFinish.apply(T, m, o)      m: a MeshStandardMaterial with its maps; o { fin, mask, glow (textures), lum [3], unit (metres a unit of its points) }:
 *                                 wires m's shader, sets m.userData.fin (the uniforms); returns the cache key's tail
 *   AFKFinish.edges(T, g, unit)   the geometry's worn edges and hollows (attribute aEdge, -1 hollow .. 1 sharp edge), from its own points
 *   AFKFinish.beat(m, t)          each frame: the glow's slow pulse on the figure's clock
 *
 * One shader for every finish (features are uniforms), so a new tier compiles nothing. The painted detail is kept: a texel's brightness over
 * the piece's mean (tex.lum) times the finish's colour. The patterns lie in the piece's own space as bound (its points before the bones move
 * them), three ways round, from two small tiling pictures made here once: they never swim and have no seam at the atlas's islands.
 * Metal needs something to mirror and the fight scenes have no environment map: the shader mirrors a plain sky-and-floor made of the scene's own
 * hemisphere light (no light added; the portraits have a studio room and use that).
 * ========================================================================== */
(function () {
  'use strict';
  // A finish (colours as seen on the piece's mean brightness):
  //   plate [colour, roughness, metalness], trim [colour, roughness], cloth colour (else the class's CLOTH)
  //   det: how much of the painted light and dark stays (1 all, 0 none)
  //   edge [colour, amount]: bared metal on edges and scratches;  grime [colour, amount, how much of it on the open plate]: rust, verdigris, soot in the hollows
  //   mott: broad uneven tone;  ham: hammer marks;  dam: damascus lines;  eng [colour, amount, 0 fine lines .. 1 rich scrollwork]
  //   sheen [colour, amount]: the colour of its glancing light;  spk: specks of light;  refl: how strongly it mirrors
  //   glow [colour, amount, cracks]: tex.glow where the file has one, else cracks in the plate, the hollows and the trim
  var METAL = [
    /* 1 Copper      */ { plate: ['#703a24', 0.48, 0.86], trim: ['#5e3822', 0.55], det: 0.75, edge: ['#b8764c', 0.5], grime: ['#4a7560', 0.9, 0.5], mott: 0.5, ham: 1, refl: 0.75 },
    /* 2 Iron        */ { plate: ['#6a6b6b', 0.62, 0.6], trim: ['#45423e', 0.65], det: 0.85, edge: ['#a9abac', 0.45], grime: ['#5a2f19', 0.9, 0.55], mott: 0.5, ham: 0.35, refl: 0.6 },
    /* 3 Blacksteel  */ { plate: ['#1d1f23', 0.38, 0.85], trim: ['#55575b', 0.4], det: 0.6, edge: ['#c4c9d0', 1.0], grime: ['#0b0c0d', 0.5, 0.2], mott: 0.35, refl: 1.4 },
    /* 4 Moonsilver  */ { plate: ['#939eaf', 0.3, 0.94], trim: ['#7c89a2', 0.3], det: 0.8, edge: ['#f4f8ff', 0.4], grime: ['#2e333d', 0.6, 0.05], mott: 0.15, sheen: ['#a8c4f4', 0.25], refl: 0.95 },
    /* 5 Dragonglass */ { plate: ['#0a1c16', 0.13, 0.6], trim: ['#48685a', 0.24], det: 0.4, edge: ['#3d7a62', 0.4], grime: ['#030c08', 0.5, 0.1], mott: 0.4, sheen: ['#2f9c74', 0.45], refl: 2.2 },
    /* 6 Stormsilver */ { plate: ['#4e5b6c', 0.32, 0.9], trim: ['#a3b0c2', 0.3], det: 0.6, edge: ['#c4d4e8', 0.4], grime: ['#1c232e', 0.6, 0.05], mott: 0.12, dam: 1, sheen: ['#7c98c0', 0.25], refl: 1.0 },
    /* 7 Duskgold    */ { plate: ['#6e5128', 0.38, 0.88], trim: ['#2a1f18', 0.42], det: 0.75, edge: ['#c4a262', 0.5], grime: ['#22160a', 0.85, 0.4], mott: 0.5, eng: ['#2a1a09', 0.45, 0], refl: 1.0 },
    /* 8 Sunsteel    */ { plate: ['#968c7a', 0.2, 0.95], trim: ['#cf8c1e', 0.24], det: 0.7, edge: ['#fff2d4', 0.35], grime: ['#3d3122', 0.55, 0], mott: 0.1, eng: ['#7a5a28', 0.35, 0], sheen: ['#ffb650', 0.45], refl: 1.1 },
    /* 9 Voidiron    */ { plate: ['#1a1522', 0.32, 0.82], trim: ['#b2b5c6', 0.28], det: 0.55, edge: ['#6f6288', 0.6], grime: ['#0a0710', 0.5, 0.15], mott: 0.4, eng: ['#6a5a94', 0.35, 0], sheen: ['#6a48a8', 0.4], refl: 1.35 },
    /* 10 Starmetal  */ { plate: ['#15243a', 0.22, 0.88], trim: ['#cc9128', 0.24], det: 0.55, edge: ['#6884a8', 0.4], grime: ['#070f1a', 0.5, 0], mott: 0.25, sheen: ['#3c6cb0', 0.35], spk: 1, refl: 1.4 },
    /* 11 Aetherite  */ { plate: ['#b9b3a8', 0.27, 0.78], trim: ['#d2992f', 0.24], det: 0.65, edge: ['#ffffff', 0.25], grime: ['#6f685c', 0.6, 0], mott: 0.08, eng: ['#5f574c', 0.9, 1], sheen: ['#ffe8bc', 0.3], refl: 0.8 },
    /* 12 Worldheart */ { plate: ['#1a1615', 0.44, 0.8], trim: ['#4e2a18', 0.45], det: 0.6, edge: ['#746056', 0.55], grime: ['#080606', 0.6, 0.3], mott: 0.5, glow: ['#ff4a0c', 1.0, 1], refl: 1.2 }
  ];
  // (leather and wool finishes come with their classes: the same fields, 12 rows each)
  var FAMILIES = { metal: METAL, hide: null, cloth: null };
  // the class's own dye by tier: the Shieldwarden's reds, from faded brick to deep crimson, near black with Voidiron and Worldheart
  var CLOTH = {
    warden: ['#6e3a2e', '#5a2c28', '#48191c', '#50141b', '#38111a', '#461421', '#4a1812', '#620f15', '#1c1019', '#4e0e1c', '#5a0d15', '#180d0e']
  };
  // a class's own changes to a tier's finish: { cls: { tier: { field: value } } }
  var OVER = {};
  var DEF_LUM = [0.22, 0.3, 0.03];

  function get(fam, tier, cls) {
    var F = FAMILIES[fam || 'metal']; if (!F) return null;
    var i = Math.max(0, Math.min(11, (tier || 1) - 1)), f = {}, k, a = F[i], b = OVER[cls] && OVER[cls][i + 1];
    if (CLOTH[cls]) f.cloth = CLOTH[cls][i];
    for (k in a) f[k] = a[k]; for (k in b) f[k] = b[k]; f.tier = i + 1;
    return f;
  }

  // ---------------------------------------------------------------- the two tiling pictures
  function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // value noise that tiles: n cells across
  function lattice(n, seed) { var r = rng(seed), a = new Float32Array(n * n); for (var i = 0; i < a.length; i++) a[i] = r(); return function (x, y) { x *= n; y *= n; var xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var g = function (p, q) { return a[((q % n + n) % n) * n + (p % n + n) % n]; }; return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v; }; }
  // cells that tile: the distances to the two nearest points
  function cells(n, seed, jit) { var r = rng(seed), P = []; for (var i = 0; i < n * n; i++) P.push([0.5 + (r() - 0.5) * jit, 0.5 + (r() - 0.5) * jit, r()]); return function (x, y) { x *= n; y *= n; var xi = Math.floor(x), yi = Math.floor(y), a = 9, b = 9, id = 0; for (var q = -1; q < 2; q++) for (var p = -1; p < 2; p++) { var c = P[((yi + q) % n + n) % n * n + ((xi + p) % n + n) % n], dx = xi + p + c[0] - x, dy = yi + q + c[1] - y, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; id = c[2]; } else if (d < b) b = d; } return [a, b, id]; }; }
  var PAT = null;
  function patterns(T) {
    if (PAT) return PAT;
    var N = 512, A = new Uint8Array(N * N * 4), M = 256, C = new Uint8Array(M * M * 4), x, y, i;
    var dents = cells(14, 11, 0.8), n4 = lattice(4, 3), n9 = lattice(9, 5), n23 = lattice(23, 7), n60 = lattice(60, 8), crack = cells(5, 21, 0.95), crack2 = cells(11, 23, 0.95);
    var S = scroll(N);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var u = x / N, v = y / N; i = (y * N + x) * 4;
      // R: hammer marks, shallow overlapping bowls; G: folded steel, lines drawn out and curled round; B: scrollwork; A: cracks, wide and hair ones
      var d = dents(u, v); var rim = Math.exp(-(d[1] - d[0]) * 7); A[i] = 255 * Math.min(1, d[0] * d[0] * 1.5 * (1 - 0.4 * rim) + d[2] * 0.12 * (1 - rim));
      var w = n4(u, v) * 1.6 + n9(u, v) * 0.55 + n23(u, v) * 0.12, l = 0.5 + 0.5 * Math.sin((w * 5 + v * 9) * 2 * Math.PI); A[i + 1] = 255 * Math.pow(l, 1.6);
      A[i + 2] = S[y * N + x];
      var ux = u + (n9(u, v) - 0.5) * 0.09, vx = v + (n9(v, u) - 0.5) * 0.09, c = crack(ux, vx), c2 = crack2(ux, vx), gate = n4(v, u);
      A[i + 3] = 255 * Math.max(Math.max(0, 1 - (c[1] - c[0]) / (0.05 + 0.09 * n9(u, v))), Math.max(0, 1 - (c2[1] - c2[0]) / 0.07) * 0.6 * Math.max(0, Math.min(1, (gate - 0.45) * 5)));
    }
    var R = rng(99), star = new Float32Array(M * M), scr = new Float32Array(M * M), q, t;
    for (i = 0; i < 70; i++) { q = Math.floor(R() * M * M); star[q] = 0.35 + 0.65 * R() * R(); }
    for (i = 0; i < 90; i++) { var sx = R() * M, sy = R() * M, an = (R() - 0.5) * 1.1 + (R() < 0.3 ? 1.4 : 0), ln = 12 + R() * 50, k = 0.4 + 0.6 * R(); for (t = 0; t < ln; t++) { q = ((Math.round(sy + Math.sin(an) * t) % M + M) % M) * M + (Math.round(sx + Math.cos(an) * t) % M + M) % M; scr[q] = Math.max(scr[q], k * Math.sin(Math.PI * t / ln)); } }
    for (y = 0; y < M; y++) for (x = 0; x < M; x++) {
      u = x / M; v = y / M; i = (y * M + x) * 4;
      // R: broad blotches; G: scratches; B: specks; A: fine grain
      C[i] = 255 * (n4(u, v) * 0.45 + n9(u, v) * 0.3 + n23(u, v) * 0.17 + n60(u, v) * 0.08); C[i + 1] = 255 * scr[y * M + x]; C[i + 2] = 255 * star[y * M + x]; C[i + 3] = 255 * (n60(u, v) * 0.5 + R() * 0.5);
    }
    var mk = function (D, n) { var t2 = new T.DataTexture(D, n, n, T.RGBAFormat); t2.wrapS = t2.wrapT = T.RepeatWrapping; t2.magFilter = T.LinearFilter; t2.minFilter = T.LinearMipmapLinearFilter; t2.generateMipmaps = true; t2.anisotropy = 4; t2.needsUpdate = true; return t2; };
    var bl = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat); bl.needsUpdate = true;
    return (PAT = { a: mk(A, N), b: mk(C, M), black: bl });
  }
  // scrollwork: vines that curl into spirals with leaves on them, drawn so the picture tiles
  function scroll(N) {
    var c = document.createElement('canvas'); c.width = c.height = N; var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
    var K = N / 4;
    function leaf(px, py, a, s) { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(s * 0.45, -s * 0.42, s, 0); x.quadraticCurveTo(s * 0.45, s * 0.2, 0, 0); x.fill(); x.restore(); }
    function curl(cx, cy, r, a0, dir) {   // a spiral from its rim in to its eye, leaves along its outer side
      x.lineWidth = K * 0.075; x.beginPath(); for (var i = 0; i <= 60; i++) { var t = i / 60, a = a0 + dir * t * 4.3 * Math.PI / 1.6, q = r * (1 - t * 0.86); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.stroke();
      x.beginPath(); x.arc(cx + 0, cy + 0, r * 0.13, 0, 7); x.fill();
      for (i = 0; i < 5; i++) { t = 0.04 + i * 0.1; a = a0 + dir * t * 4.3 * Math.PI / 1.6; q = r * (1 - t * 0.86); leaf(cx + Math.cos(a) * q, cy + Math.sin(a) * q, a + dir * 0.7, r * (0.5 - i * 0.05)); }
    }
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
      x.save(); x.translate(ox * N, oy * N);
      for (var j = 0; j < 2; j++) for (var i = 0; i < 2; i++) {
        var X = (i * 2 + 1 + (j ? 1 : 0)) * K, Y = (j * 2 + 1) * K, s = (i + j) % 2 ? 1 : -1;
        curl(X, Y, K * 0.72, s > 0 ? Math.PI : 0, s);
        x.lineWidth = K * 0.075; x.beginPath(); x.moveTo(X - s * K * 0.72, Y); x.bezierCurveTo(X - s * K * 0.8, Y + K * 0.9, X + s * K * 0.2, Y + K * 0.75, X + s * K * 0.28, Y + K * 1.28); x.stroke();   // (its stem to the next row)
        leaf(X + s * K * 0.95, Y - K * 0.35, s > 0 ? -0.9 : Math.PI + 0.9, K * 0.42); leaf(X + s * K * 0.95, Y - K * 0.35, s > 0 ? 0.8 : Math.PI - 0.8, K * 0.36);
      }
      x.restore();
    }
    var d = x.getImageData(0, 0, N, N).data, o = new Uint8Array(N * N); for (i = 0; i < o.length; i++) o[i] = d[i * 4]; return o;
  }

  // ---------------------------------------------------------------- worn edges and hollows
  // at every point: how its neighbours' normals part (an edge, > 0) or close (a hollow, < 0), over the way to them; points on the same spot count as one
  function edges(T, g, unit) {
    var p = g.attributes.position.array, na = g.attributes.normal, ix = g.index.array, n = p.length / 3, id = new Int32Array(n), M = new Map(), m = 0, i, j, k, s;
    var P = [], q = unit / 0.0004;   // (0.4 mm)
    for (i = 0; i < n; i++) { k = Math.round((p[i * 3] * q) + 8192) + ',' + Math.round((p[i * 3 + 1] * q) + 8192) + ',' + Math.round((p[i * 3 + 2] * q) + 8192); j = M.get(k); if (j === undefined) { M.set(k, j = m++); P.push(p[i * 3] * unit, p[i * 3 + 1] * unit, p[i * 3 + 2] * unit); } id[i] = j; }
    var Nn = new Float32Array(m * 3), E = new Float32Array(m), W = new Float32Array(m);
    for (i = 0; i < n; i++) { j = id[i] * 3; Nn[j] += na.getX(i); Nn[j + 1] += na.getY(i); Nn[j + 2] += na.getZ(i); }
    for (i = 0; i < m; i++) { s = Math.hypot(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]) || 1; Nn[i * 3] /= s; Nn[i * 3 + 1] /= s; Nn[i * 3 + 2] /= s; }
    var edge = function (a, b) { if (a === b) return; a *= 3; b *= 3; var dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = dx * dx + dy * dy + dz * dz; if (l < 1e-10) return; var c = ((Nn[b] - Nn[a]) * dx + (Nn[b + 1] - Nn[a + 1]) * dy + (Nn[b + 2] - Nn[a + 2]) * dz) / Math.sqrt(l); l = Math.sqrt(l); E[a / 3] += c; E[b / 3] += c; W[a / 3] += l; W[b / 3] += l; };   // (its turn over the way there: 1 / the radius)
    for (i = 0; i < ix.length; i += 3) { edge(id[ix[i]], id[ix[i + 1]]); edge(id[ix[i + 1]], id[ix[i + 2]]); edge(id[ix[i + 2]], id[ix[i]]); }
    for (i = 0; i < m; i++) E[i] = W[i] ? E[i] / W[i] : 0;
    // (once with its neighbours: the bakes' single bumps go, an edge stays)
    var F = new Float32Array(m), G = new Float32Array(m); for (i = 0; i < ix.length; i += 3) for (j = 0; j < 3; j++) { var a = id[ix[i + j]], b = id[ix[i + (j + 1) % 3]]; F[a] += E[b]; F[b] += E[a]; G[a]++; G[b]++; }
    var o = new Int8Array(n); for (i = 0; i < n; i++) { j = id[i]; var o1 = (E[j] * 0.5 + (G[j] ? F[j] / G[j] : 0) * 0.5); q = o1 < 0 ? -1 : 1; o[i] = 127 * q * Math.max(0, Math.min(1, (Math.abs(o1) - 24) / 90)); }   // (a limb's or a breastplate's own roundness, 24 a metre, is no edge)
    g.setAttribute('aEdge', new T.BufferAttribute(o, 1, true));
  }

  // ---------------------------------------------------------------- the shader
  var VERT = 'attribute float aEdge;\nuniform float uFinU;\nvarying vec3 vFinP;\nvarying vec3 vFinN;\nvarying float vFinE;\n';
  var HEAD = [
    'uniform sampler2D uFinMask, uFinGlow, uFinA, uFinB;',
    'uniform vec3 uFinLum, uFinPlate, uFinTrim, uFinCloth, uFinEdge, uFinGrime, uFinEngC, uFinSheen, uFinHot;',
    'uniform vec4 uFinS1, uFinS2, uFinS3, uFinS4;',   // S1: plate roughness, metalness, trim roughness, detail; S2: edge, grime, grime on the open plate, mottling; S3: hammer, damascus, engraving, scrollwork; S4: sheen, specks, mirror, glow
    'uniform vec3 uFinG;',                             // cracks, a glow picture there (0 / 1), the pulse
    'varying vec3 vFinP;', 'varying vec3 vFinN;', 'varying float vFinE;',
    'vec4 finTri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }',
    'float finH(vec3 p, vec3 w) { vec4 a = finTri(uFinA, p * mix(3.6, 5.2, uFinS3.w), w); return a.r * uFinS3.x * 0.0022 - a.b * uFinS3.z * uFinS3.w * 0.0007; }',
    ''].join('\n');
  // after the colour map
  var COLOUR = [
    '  vec3 fM = texture2D(uFinMask, vMapUv).rgb, fW = pow(abs(normalize(vFinN)), vec3(5.0)); fW /= fW.x + fW.y + fW.z;',
    '  float fAll = min(1.0, fM.r + fM.g + fM.b), fMet = min(1.0, fM.r + fM.g), fHot = 0.0, fGr = 0.0, fEd = 0.0, fStar = 0.0, fScr = 0.0;',
    '  vec3 fPat = vFinP;',
    '  {',
    '    float fL = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));',
    '    vec4 fA = finTri(uFinA, fPat * mix(3.6, 5.2, uFinS3.w), fW), fB = finTri(uFinB, fPat * 1.7, fW), fC = finTri(uFinB, fPat.yzx * 6.1 + 0.37, fW.yzx);',
    '    float fN = fB.r * 0.6 + fC.r * 0.4;',
    '    vec3 fr = pow(clamp(vec3(fL) / uFinLum, 0.12, 4.0), vec3(uFinS1.w, uFinS1.w * 0.8, 0.75));',
    '    vec3 pl = uFinPlate * fr.x * (1.0 + (fN - 0.5) * 2.4 * uFinS2.w), tr = uFinTrim * min(fr.y, 1.9), cl = uFinCloth * min(fr.z, 2.6) * (0.92 + 0.16 * fC.r);',
    '    pl *= 1.0 - uFinS3.x * 0.30 * (0.45 - fA.r);',                                                 // (the bowls of the hammer hold a little shade)
    '    pl *= mix(1.0, 0.52 + 1.25 * fA.g, uFinS3.y);',                                                // folded steel
    '    fScr = fC.g * smoothstep(0.42, 0.62, fB.r) * (1.0 - uFinS3.w);',
    // fine lines: the vine's stems alone, thin and faint; rich: all of it, its ground a little darker
    '    float fE = fA.b * uFinS3.z * mix(0.75 * smoothstep(0.35, 0.6, fB.r), 1.0, uFinS3.w);',
    '    pl = mix(pl, uFinEngC * min(fr.x, 1.4), fE);',
    '    fGr = uFinS2.y * max(smoothstep(0.02, 0.45, -vFinE + (fN - 0.5) * 0.55), uFinS2.z * smoothstep(0.52, 0.66, fN));',
    '    pl = mix(pl, uFinGrime * (0.7 + 0.6 * fC.r), fGr); tr = mix(tr, uFinGrime, fGr * 0.5);',
    '    fEd = uFinS2.x * clamp(smoothstep(0.16, 0.5, vFinE + (fN - 0.5) * 0.3) + fScr * 0.4, 0.0, 1.0) * (1.0 - fGr);',
    '    pl = mix(pl, uFinEdge * (0.75 + 0.25 * fr.x), fEd); tr = mix(tr, min(uFinTrim * 1.7, vec3(1.0)), fEd * 0.5);',
    '    fStar = uFinS4.y * fM.r * smoothstep(0.10, 0.5, max(finTri(uFinB, fPat * 5.0, fW).b, fC.b));',
    '    fHot = uFinS4.w * mix(max(fM.r * uFinG.x * smoothstep(0.12, 0.75, fA.a) * smoothstep(0.42, 0.6, fB.r + max(0.0, -vFinE) * 0.4), fM.g * 0.85 * smoothstep(0.45, 1.3, fr.y)), texture2D(uFinGlow, vMapUv).r, uFinG.y);',
    '    diffuseColor.rgb = (sampledDiffuseColor.rgb * (1.0 - fAll) + pl * fM.r + tr * fM.g + cl * fM.b) * diffuse;',
    '  }', ''].join('\n');
  var ROUGH = [
    '  { float fr1 = clamp(uFinS1.x * (0.72 + 0.56 * texelRoughness.g) + fGr * 0.3 - fEd * 0.08, 0.08, 1.0), fr2 = clamp(uFinS1.z * (0.72 + 0.5 * texelRoughness.g) + fGr * 0.2, 0.08, 1.0);',
    '    roughnessFactor = roughnessFactor * (1.0 - fAll) + fr1 * fM.r + fr2 * fM.g + 0.86 * fM.b; }', ''].join('\n');
  var METALN = '  metalnessFactor = metalnessFactor * (1.0 - fAll) + (uFinS1.y * fM.r + 0.8 * fM.g) * (1.0 - 0.75 * fGr) * (1.0 - fHot * 0.6);\n';
  // the patterns' relief (as three's bump map does it, from the height at this point and one pixel over)
  var RELIEF = [
    '  if (uFinS3.x + uFinS3.z * uFinS3.w > 0.0) {',
    '    vec3 px = dFdx(fPat), py = dFdy(fPat); float h0 = finH(fPat, fW); vec2 dh = vec2(finH(fPat + px, fW) - h0, finH(fPat + py, fW) - h0) * fM.r;',
    '    vec3 sx = normalize(dFdx(vViewPosition)) * length(px), sy = normalize(dFdy(vViewPosition)) * length(py), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);',
    '    vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(max(abs(det), 1e-9) * normal + gr);',
    '  }', ''].join('\n');
  var EMIT = [
    '  totalEmissiveRadiance += mix(uFinHot, vec3(1.0, 0.42, 0.08), smoothstep(0.6, 1.0, fHot) * 0.55) * fHot * fHot * 1.7 * uFinG.z + vec3(0.75, 0.86, 1.0) * fStar * 0.55;', ''].join('\n');
  var MIRROR = [
    '  {',
    '    vec3 fV = normalize(vViewPosition), fUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), fRv = reflect(-fV, normal);',
    '    float fFr = pow(1.0 - min(abs(dot(fV, normal)), 1.0), 4.0), fRo = material.roughness;',
    '    vec3 fF = material.specularColor + (max(vec3(1.0 - fRo), material.specularColor) - material.specularColor) * fFr;',
    '    vec3 fSh = uFinSheen * uFinS4.x * (0.10 + 0.9 * fFr);',
    '    #if ! defined( USE_ENVMAP ) && NUM_HEMI_LIGHTS > 0',
    '      float fu = dot(fRv, fUp), fs = fRv.x, w = 0.05 + fRo * 0.5;',                                 // (a pale sky over a dark floor, a bright band at the horizon's height and a window to the left)
    '      float fk = mix(0.10, 0.95, smoothstep(-0.25 - w, 0.25 + w, fu)) + (1.0 - fRo) * (1.5 * smoothstep(0.55, 0.0, abs(fu - 0.42) / (0.35 + w)) + 1.3 * smoothstep(0.30 + w, 0.0, abs(fs + 0.55)) * smoothstep(-0.2, 0.3, fu));',
    '      vec3 fS = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-0.3, 0.3, fu)) + 0.10;',
    '      reflectedLight.indirectSpecular += fMet * uFinS4.z * fS * fk * (fF * 1.15 + fSh * 0.5);',
    '    #else',
    '      reflectedLight.indirectSpecular += fMet * fSh * 0.35;',
    '    #endif',
    '    if (dot(fV, normal) < 0.0) reflectedLight.indirectSpecular *= 0.3;',   // (a baked normal that looks away from the eye at a plate's rim: no white flecks there)
    '  }', ''].join('\n');
  function put(fs, chunk, add) { var t = '#include <' + chunk + '>'; if (fs.indexOf(t) < 0) console.warn('AFKFinish: no ' + chunk); return fs.replace(t, t + '\n' + add); }
  function wire(sh, U) {
    for (var k in U) sh.uniforms[k] = U[k];
    sh.vertexShader = VERT + put(sh.vertexShader, 'begin_vertex', '  vFinP = position * uFinU; vFinN = normal; vFinE = aEdge;');
    var fs = sh.fragmentShader;
    fs = put(fs, 'map_fragment', COLOUR); fs = put(fs, 'roughnessmap_fragment', ROUGH); fs = put(fs, 'metalnessmap_fragment', METALN); fs = put(fs, 'normal_fragment_maps', RELIEF);
    fs = put(fs, 'emissivemap_fragment', EMIT); fs = put(fs, 'lights_fragment_end', MIRROR);
    sh.fragmentShader = HEAD + fs;
  }
  function apply(T, m, o) {
    var f = o.fin, P = patterns(T), L = (o.lum || DEF_LUM).map(function (v, i) { return v > 0.002 ? v : DEF_LUM[i]; });
    // (DC3D switches three's colour management off: the table's colours are as seen, the shader's are linear)
    var c = function (h) { var q = new T.Color(h || '#000000'); if (T.ColorManagement && T.ColorManagement.enabled === false) q.convertSRGBToLinear(); return { value: q }; }, v4 = function (a, b, d, e) { return { value: new T.Vector4(a || 0, b || 0, d || 0, e || 0) }; };
    var e = f.edge || [], g = f.grime || [], n = f.eng || [], s = f.sheen || [], w = f.glow || [];
    var U = {
      uFinMask: { value: o.mask }, uFinGlow: { value: o.glow || P.black }, uFinA: { value: P.a }, uFinB: { value: P.b }, uFinU: { value: o.unit || 1 },
      uFinLum: { value: new T.Vector3(L[0], L[1], L[2]) }, uFinPlate: c(f.plate[0]), uFinTrim: c(f.trim[0]), uFinCloth: c(f.cloth || '#6a1a24'), uFinEdge: c(e[0]), uFinGrime: c(g[0]), uFinEngC: c(n[0]), uFinSheen: c(s[0]), uFinHot: c(w[0]),
      uFinS1: v4(f.plate[1], f.plate[2], f.trim[1], f.det == null ? 0.7 : f.det), uFinS2: v4(e[1], g[1], g[2], f.mott), uFinS3: v4(f.ham, f.dam, n[1], n[2]), uFinS4: v4(s[1], f.spk, f.refl == null ? 1 : f.refl, w[1]),
      uFinG: { value: new T.Vector3(w[2] || 0, o.glow ? 1 : 0, 1) }
    };
    m.userData.fin = U; m.userData.finTier = f.tier; m.userData.texs = [o.mask].concat(o.glow ? [o.glow] : []);
    return function (sh) { wire(sh, U); };
  }
  function beat(m, t) { var U = m.userData.fin; if (U && U.uFinS4.value.w > 0) U.uFinG.value.z = 0.78 + 0.22 * Math.sin(t * 1.5) + 0.05 * Math.sin(t * 5.3 + 1.1); }

  window.AFKFinish = { get: get, apply: apply, edges: edges, beat: beat, FAMILIES: FAMILIES, CLOTH: CLOTH, OVER: OVER };
})();
