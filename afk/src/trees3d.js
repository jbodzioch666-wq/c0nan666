/* Depthcrawl AFK - trees3d.js (window.AFKTrees): the grove of the wood the hero fells (woodcutting), one of twelve species by the task's tier.
 * No rules here. The place itself (earth, rock, light) is scenery3d.js REGIONS.afkGrove; this file grows what is of that wood: the tree at
 * the hero's side, young and old ones of its kind round it, a pile of felled logs and a stump with their cut faces, the leaves and chips on the earth.
 *
 *   AFKTrees.create({scene}) -> manager
 *     .set(tier | null)           the wood wanted (1..12). It is built out of sight, a few ms a frame, and takes the place of the shown one in one
 *                                 frame when its pictures and shaders are on the card; null frees everything
 *     .frame(dt, {R, cam, busy, shown})   each frame (scene3d); shown: the grove is the place in the scene
 *     .hit(tip)                   a blow has landed at tip [x, y, z]: the notch there is cut a little deeper
 *     .chip()                     the colour of the shown wood's chips (0xRRGGBB)
 *     .info()                     {tier, wood, shown, building, fallback, notch, ms, step, tris}
 *   AFKTrees.pending()            the wanted wood is not ready yet (the region's build waits for it)
 *   AFKTrees.SPEC[wood]           how each grows
 *
 * THE TRUNK AT THE AXE: the recorded chop lands its bit R0 (work3d TRADES.woodcutting.tree.r) from the tree's point, on the line DIR, 0.17 to 0.41
 * high by the hero's size. Every trunk is moved along that line until its bark there lies FACE (a finger past R0); its thickness, lobes and roots differ
 * round the other sides. The notch goes down to where the bit stops.
 * ART: afk/art/trees/<wood>.js (window.AFKArt.tree_<wood>; tools/afk-trees): col, nrm, mr (R height, G roughness) bark tiles; leaf, an atlas (its cells
 * in `cells`, the fallen leaves in `fall`); cut, the sawn face; h, a small height field for the trunk's own relief. Loaded when first asked for. No
 * file: the oak of before stands in, told once in the console. */
(function () {
  'use strict';
  var WOODS = ['birch', 'ash', 'yew', 'ironbark', 'bloodwood', 'ghostwood', 'stormoak', 'sunwood', 'duskwillow', 'starpine', 'aetherwood', 'worldroot'];
  var TREE = { x: 1.05, z: -0.15, r: 0.16 }, DL = Math.hypot(0.039, 0.155), DIR = { x: 0.039 / DL, z: 0.155 / DL }, PHI0 = Math.atan2(DIR.z, DIR.x), FACE = 0.168, CUT = 0.0135;
  /* How a wood grows. r, h: the trunk's radius at the axe and the tree's height; tp taper (1 a cone, small: a column); lobes [n, depth, turns a unit];
   * flare [how much wider at the ground, how high, roots]; wob how crooked. rep [round, up a unit] of the bark picture; relief of its height field.
   * bough: n, y0 (the first, main tree), el (radians over the level where it leaves), len, droop (how it bends down, a unit), gn how gnarled, r;
   * sub: side twigs a bough. leaf: n cards a twig, s [length of a spray] (as wide as its picture), hang (0 along the twig .. 1 straight down), flat (a fir's bough: lies level),
   * tr light through it, tint. low: the main tree's boughs that reach into the picture: [azimuth from +x toward the camera, height, length, rise]. */
  var SPEC = {
    birch: { r: 0.125, h: 4.4, tp: 0.8, lobes: [3, 0.02, 0.1], flare: [0.35, 0.09, 5], wob: 0.05, rep: [1, 1.05], relief: 0.003, nk: 0.8,
      bough: { n: 22, y0: 1.25, el: 0.75, len: 1.0, droop: 1.5, gn: 0.05, r: 0.02 }, sub: 6, leaf: { n: 3, s: [0.36, 0.27], hang: 0.85, tr: 0.75, tint: [1, 1, 0.95] },
      low: [[-0.25, 1.05, 0.85, 0.5], [0.35, 1.2, 0.8, 0.5], [-0.95, 1.05, 0.8, 0.6], [-1.75, 1.15, 0.8, 0.6]] },
    ash: { r: 0.165, h: 4.6, tp: 0.7, lobes: [4, 0.03, 0], flare: [0.5, 0.1, 6], wob: 0.03, rep: [1, 0.95], relief: 0.011, nk: 0.8,
      bough: { n: 18, y0: 1.3, el: 0.85, len: 1.0, droop: 0.9, gn: 0.06, r: 0.03 }, sub: 5, leaf: { n: 3, s: [0.44, 0.42], hang: 0.55, tr: 0.6, tint: [1, 1, 1] },
      low: [[-0.2, 1.05, 0.8, 0.35], [0.4, 1.2, 0.75, 0.3], [-0.9, 1.0, 0.8, 0.4], [-1.7, 1.15, 0.8, 0.5]] },
    yew: { r: 0.205, h: 3.2, tp: 0.6, lobes: [5, 0.13, 0.35], flare: [0.6, 0.12, 5], wob: 0.09, rep: [1, 0.8], relief: 0.008, nk: 1, limb: 0.55,
      bough: { n: 26, y0: 1.1, el: 0.35, len: 1.05, droop: 0.7, gn: 0.14, r: 0.04 }, sub: 7, leaf: { n: 3, s: [0.36, 0.33], hang: 0.35, tr: 0.25, tint: [0.95, 1, 0.95] },
      low: [[-0.15, 0.85, 0.85, 0.2], [0.4, 1.05, 0.8, 0.15], [-0.8, 0.8, 0.85, 0.25], [-1.6, 1.0, 0.85, 0.3], [-2.4, 1.2, 0.8, 0.4]] },
    ironbark: { r: 0.215, h: 5.4, tp: 0.45, lobes: [3, 0.03, 0], flare: [0.35, 0.1, 5], wob: 0.02, rep: [1, 0.75], relief: 0.02, nk: 0.85,
      bough: { n: 14, y0: 1.45, el: 0.8, len: 1.0, droop: 1.3, gn: 0.08, r: 0.034 }, sub: 4, leaf: { n: 2, s: [0.42, 0.34], hang: 0.9, tr: 0.45, tint: [1, 1, 1] },
      low: [[-0.25, 1.15, 0.9, 0.35], [0.35, 1.3, 0.75, 0.3], [-1.0, 1.15, 0.85, 0.4]] },
    bloodwood: { r: 0.17, h: 4, tp: 0.65, lobes: [4, 0.06, 0.18], flare: [0.6, 0.11, 6], wob: 0.06, rep: [1, 0.9], relief: 0.012, nk: 1,
      bough: { n: 22, y0: 1.25, el: 0.6, len: 1.0, droop: 1.0, gn: 0.1, r: 0.032 }, sub: 6, leaf: { n: 3, s: [0.36, 0.3], hang: 0.7, tr: 0.7, tint: [1.15, 1, 1] },
      low: [[-0.2, 1.0, 0.8, 0.35], [0.4, 1.15, 0.75, 0.3], [-0.9, 1.0, 0.85, 0.4], [-1.7, 1.15, 0.8, 0.45]] },
    ghostwood: { r: 0.145, h: 3.6, tp: 0.75, lobes: [5, 0.07, 0.25], flare: [0.7, 0.13, 5], wob: 0.12, rep: [1, 0.8], relief: 0.006, nk: 1,
      bough: { n: 17, y0: 1.2, el: 0.7, len: 0.9, droop: 0.15, gn: 0.24, r: 0.032 }, sub: 5, leaf: { n: 1, s: [0.36, 0.36], hang: 0.2, tr: 0.2, tint: [1, 1, 1] },
      low: [[-0.2, 0.75, 0.75, 0.55], [0.35, 1.0, 0.65, 0.4], [-0.8, 0.7, 0.75, 0.5], [-1.6, 0.95, 0.75, 0.6]] },
    stormoak: { r: 0.235, h: 3.8, tp: 0.55, lobes: [4, 0.06, 0.08], flare: [0.65, 0.13, 7], wob: 0.05, rep: [1, 0.7], relief: 0.016, nk: 0.8, scar: 1,
      bough: { n: 20, y0: 1.15, el: 0.4, len: 1.15, droop: 0.35, gn: 0.2, r: 0.055 }, sub: 6, leaf: { n: 3, s: [0.36, 0.33], hang: 0.45, tr: 0.45, tint: [1, 1, 1.05] },
      low: [[-0.2, 0.9, 0.95, 0.25], [0.4, 1.15, 0.85, 0.2], [-0.85, 0.9, 0.95, 0.3], [-1.7, 1.05, 0.9, 0.35]] },
    sunwood: { r: 0.155, h: 4.2, tp: 0.7, lobes: [4, 0.04, 0.1], flare: [0.45, 0.1, 6], wob: 0.04, rep: [1, 0.85], relief: 0.006, nk: 0.9,
      bough: { n: 22, y0: 1.25, el: 0.7, len: 0.95, droop: 0.9, gn: 0.07, r: 0.028 }, sub: 6, leaf: { n: 3, s: [0.36, 0.3], hang: 0.7, tr: 0.9, tint: [1.1, 1.02, 0.9] },
      low: [[-0.2, 1.0, 0.8, 0.4], [0.4, 1.15, 0.75, 0.35], [-0.9, 1.0, 0.8, 0.45], [-1.7, 1.15, 0.8, 0.5]] },
    duskwillow: { r: 0.185, h: 3.4, tp: 0.6, lobes: [5, 0.07, 0.15], flare: [0.55, 0.12, 6], wob: 0.07, rep: [1, 0.8], relief: 0.01, nk: 1,
      bough: { n: 24, y0: 1.3, el: 0.75, len: 0.95, droop: 1.5, gn: 0.08, r: 0.036 }, sub: 5, leaf: { n: 3, s: [0.95, 0.24], hang: 1, tr: 0.6, tint: [1, 1, 1] },
      low: [[-0.2, 1.25, 0.8, 0.55], [0.3, 1.4, 0.75, 0.5], [-0.8, 1.2, 0.85, 0.55], [-1.5, 1.3, 0.8, 0.6]] },
    starpine: { r: 0.16, h: 5.2, tp: 1, lobes: [3, 0.015, 0], flare: [0.4, 0.09, 6], wob: 0.01, rep: [1, 0.9], relief: 0.008, nk: 1,
      bough: { n: 42, y0: 0.95, el: 0.12, len: 1.05, droop: 0.45, gn: 0.03, r: 0.018, cone: 1 }, sub: 8, leaf: { n: 2, s: [0.38, 0.34], hang: 0.18, flat: 1, tr: 0.2, tint: [1, 1, 1.05] },
      low: [[-0.15, 0.85, 0.9, 0.1], [0.42, 1.05, 0.8, 0.05], [-0.7, 0.75, 0.9, 0.1], [-1.3, 0.95, 0.9, 0.1], [-2.0, 0.85, 0.85, 0.1]] },
    aetherwood: { r: 0.15, h: 4.2, tp: 0.7, lobes: [5, 0.09, 0.3], flare: [0.8, 0.15, 5], wob: 0.09, rep: [1, 0.75], relief: 0.004, nk: 0.7, shine: 1,
      bough: { n: 20, y0: 1.2, el: 0.8, len: 0.95, droop: 0.9, gn: 0.1, r: 0.026 }, sub: 5, leaf: { n: 2, s: [0.38, 0.32], hang: 0.75, tr: 0.9, tint: [1, 1.03, 1.03] },
      low: [[-0.2, 1.0, 0.85, 0.5], [0.4, 1.15, 0.75, 0.45], [-0.9, 0.95, 0.85, 0.5], [-1.7, 1.15, 0.8, 0.55]] },
    worldroot: { r: 0.27, h: 3.6, tp: 0.45, lobes: [6, 0.17, 0.42], flare: [0.75, 0.2, 6], wob: 0.06, rep: [1, 0.62], relief: 0.013, nk: 1, limb: 0.65, glow: [1.5, 0.62, 0.1],
      bough: { n: 24, y0: 1.2, el: 0.5, len: 1.15, droop: 0.6, gn: 0.2, r: 0.06 }, sub: 6, leaf: { n: 3, s: [0.4, 0.34], hang: 0.6, tr: 0.5, tint: [1, 1, 1] },
      low: [[-0.2, 0.95, 0.95, 0.3], [0.42, 1.15, 0.85, 0.25], [-0.85, 0.95, 0.95, 0.35], [-1.7, 1.1, 0.9, 0.4]] }
  };

  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var sm = function (a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  var wrapA = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };
  function bytes(s) { var b = atob(s), n = b.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u; }
  // the height field at (u, v), tiling, 0..1
  function heightOf(H, n) { return function (u, v) { if (!H) return 0.5; var x = (u - Math.floor(u)) * n, y = (v - Math.floor(v)) * n, i = x | 0, j = y | 0, fx = x - i, fy = y - j, i1 = (i + 1) % n, j1 = (j + 1) % n; i %= n; j %= n;
    return ((H[j * n + i] * (1 - fx) + H[j * n + i1] * fx) * (1 - fy) + (H[j1 * n + i] * (1 - fx) + H[j1 * n + i1] * fx) * fy) / 255; }; }

  // ---- what a tree's points are gathered in
  function Bag(extra) { this.p = []; this.n = []; this.uv = []; this.c = []; this.x = []; this.i = []; this.xs = extra; }
  Bag.prototype.v = function (px, py, pz, nx, ny, nz, u, v, k, x0, x1, x2, kr, kb) { var n = this.p.length / 3; this.p.push(px, py, pz); this.n.push(nx, ny, nz); this.uv.push(u, v); this.c.push(k * (kr || 1), k, k * (kb || 1)); this.x.push(x0, x1); if (this.xs === 3) this.x.push(x2); return n; };
  Bag.prototype.geo = function (T, name) {
    var g = new T.BufferGeometry(), F = function (a, n) { return new T.BufferAttribute(new Float32Array(a), n); };
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute(name, F(this.x, this.xs));
    var N = this.p.length / 3; g.setIndex(new T.BufferAttribute(N > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  };

  // a limb: a tube along pts [[x, y, z, r] ...], ns sides, its bark picture as large as the trunk's
  function limb(B, pts, ns, rep, dark) {
    var px = 1, py = 0, pz = 0, v = 0, base = B.p.length / 3, ur = Math.max(1, Math.round(rep[0] * pts[0][3] / 0.16));
    for (var k = 0; k < pts.length; k++) {
      var a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], q = pts[k], tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      if (!k) { if (Math.abs(ty) < 0.9) { px = tz; py = 0; pz = -tx; } } else v += Math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1], q[2] - pts[k - 1][2]) * rep[1] * 1.6;
      var d = px * tx + py * ty + pz * tz; px -= d * tx; py -= d * ty; pz -= d * tz; l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
      var bx = ty * pz - tz * py, by = tz * px - tx * pz, bz = tx * py - ty * px;
      for (var s = 0; s <= ns; s++) { var w = s / ns * 6.28319, c = Math.cos(w), e = Math.sin(w), nx = px * c + bx * e, ny = py * c + by * e, nz = pz * c + bz * e;
        B.v(q[0] + nx * q[3], q[1] + ny * q[3], q[2] + nz * q[3], nx, ny, nz, s / ns * ur, v, (0.82 + 0.18 * ny) * (dark || 1), 0, 0, 0); }
      if (k) for (s = 0; s < ns; s++) { var o = base + (k - 1) * (ns + 1) + s; B.i.push(o, o + 1, o + ns + 1, o + 1, o + ns + 2, o + ns + 1); }
    }
  }
  // a spray: a card of `seg` pieces hung at p along d (bending down), w across; nrm out of the crown's middle. cell: [u0, v0 (its twig), u1, v1 (its end)]
  function spray(L, p, d, w, len, wid, cell, nrm, k, ph, bend, seg, kr, kb) {
    var x = p[0], y = p[1], z = p[2], dx = d[0], dy = d[1], dz = d[2], b0 = L.p.length / 3, st = len / seg;
    for (var j = 0; j <= seg; j++) {
      var t = j / seg, v = cell[1] + (cell[3] - cell[1]) * t, sw = t * len;
      for (var s = -1; s < 2; s += 2) L.v(x + w[0] * s * wid / 2, y + w[1] * s * wid / 2, z + w[2] * s * wid / 2, nrm[0], nrm[1], nrm[2], s < 0 ? cell[0] : cell[2], v, k * (0.86 + 0.14 * t), ph, sw, 0, kr, kb);
      if (j) { var o = b0 + (j - 1) * 2; L.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      x += dx * st; y += dy * st; z += dz * st; dy -= bend * st; var l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    }
  }

  // the trunk's radius toward phi (from +x to +z) at height y, without its bark's relief. T0: {S, r, H, main, seed}
  function trunkR(T0, phi, y) {
    var S = T0.S, r = T0.r, H = T0.H, u = Math.max(0, Math.min(1, y / H)), k = Math.pow(1 - u * 0.985, S.tp) / Math.pow(1 - 0.3 / H * 0.985, S.tp), lo = S.lobes, fl = S.flare, a = phi + lo[2] * 6.28319 * y + T0.ph;
    var lb = Math.abs(Math.cos(a * lo[0] / 2 + 0.7 * Math.sin(a * 2 + y * 2.1 + T0.ph))) - 0.62, ft = Math.exp(-Math.max(0, y) / fl[1]) * fl[0], rt = Math.pow(0.5 + 0.5 * Math.cos(phi * fl[2] + T0.ph * 3 + 0.8 * Math.sin(phi * 2 + T0.ph)), 1.5), near = 1;
    // (the side the axe comes to: no lobe, no root stands in its way)
    if (T0.main) { var dp = Math.abs(wrapA(phi - PHI0)); near = sm(0.35, 1.0, dp) + (1 - sm(0.35, 1.0, dp)) * Math.max(sm(0.62, 1.1, y), 0); }
    return r * k * (1 + lo[1] * lb * near * 1.6 + ft * (0.3 + 0.9 * rt) * (0.35 + 0.65 * near));
  }
  function axisAt(T0, y) { var w = T0.S.wob * T0.H / 4, s = sm(0.45, 1.8, y), p = T0.ph; return [w * s * (Math.sin(y * 1.7 + p) + 0.4 * Math.sin(y * 3.9 + p * 2)), w * s * (Math.cos(y * 1.4 + p * 1.7) - 0.6 + 0.4 * Math.sin(y * 3.3 + p))]; }

  // a trunk's skin as a grid: ys the heights of its rows, nc columns. Returns what the notch needs of it
  function* trunk(B, T0, ys, nc, hf) {
    var S = T0.S, base = B.p.length / 3, rows = ys.length, cols = nc + 1, R = new Float32Array(rows * cols), i, j;
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var phi = i / nc * 6.28319, y = ys[j], r = trunkR(T0, phi, y), dp = T0.main ? Math.abs(wrapA(phi - PHI0)) : 9, sf = dp < 0.7 && y < 0.6 ? 0.45 : 1;
      r += (hf(i / nc * S.rep[0], y * S.rep[1]) - 0.55) * S.relief * 1.5 * sf * Math.min(1, r / 0.1);
      if (T0.scar) { var sp = wrapA(phi - (0.42 + 0.35 * Math.sin(y * 1.3 + 0.4) + 0.05 * Math.sin(y * 17))), sw = 0.13 + 0.05 * Math.sin(y * 5 + 1) + 0.035 * Math.sin(y * 23); if (Math.abs(sp) < sw && y > 0.1) r -= 0.03 * (1 - Math.pow(Math.abs(sp) / sw, 3)); }
      R[j * cols + i] = r; if (i === nc && T0.main && j % 24 === 23) yield;
    }
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      phi = i / nc * 6.28319; y = ys[j]; r = R[j * cols + i]; var q = axisAt(T0, y), cs = Math.cos(phi), sn = Math.sin(phi), cu = 0, cv = 0, cw = 0;
      if (T0.scar) { sp = wrapA(phi - (0.42 + 0.35 * Math.sin(y * 1.3 + 0.4) + 0.05 * Math.sin(y * 17))); sw = 0.13 + 0.05 * Math.sin(y * 5 + 1) + 0.035 * Math.sin(y * 23); if (y > 0.1) cw = 1 - sm(sw * 0.62, sw * 0.95, Math.abs(sp)); cu = 0.5 + sp * 0.8; cv = 0.3 + 0.4 * Math.abs(((y * 0.8) % 2 + 2) % 2 - 1); }
      var ao = (0.45 + 0.55 * sm(-0.02, 0.22, y)) * (0.75 + 0.25 * Math.min(1, r / (trunkR(T0, phi + 0.25, y) * 0.5 + trunkR(T0, phi - 0.25, y) * 0.5)));
      if (T0.scar && cw < 0.5 && Math.abs(sp) < sw * 1.5 && y > 0.1) ao *= 0.4 + 0.6 * sm(sw * 0.8, sw * 1.5, Math.abs(sp));
      B.v(T0.x + q[0] + cs * r, y, T0.z + q[1] + sn * r, cs, 0, sn, i / nc * S.rep[0], y * S.rep[1], ao, cu, cv, cw);
      if (j && i) { var o = base + (j - 1) * cols + i - 1; B.i.push(o, o + cols, o + 1, o + 1, o + cols, o + cols + 1); }
      if (i === nc && T0.main && j % 16 === 15) yield;
    }
    var G = { base: base, rows: rows, cols: cols, ys: ys, R: R, T0: T0 }; gridNormals(G, B.p, B.n, 0, rows); return G;
  }
  function gridNormals(G, P, N, j0, j1) {
    var c = G.cols, b = G.base;
    for (var j = j0; j < j1; j++) for (var i = 0; i < c; i++) {
      var il = b + j * c + (i ? i - 1 : c - 2), ir = b + j * c + (i < c - 1 ? i + 1 : 1), jd = b + Math.max(0, j - 1) * c + i, ju = b + Math.min(G.rows - 1, j + 1) * c + i, k = (b + j * c + i) * 3; il *= 3; ir *= 3; jd *= 3; ju *= 3;
      var ax = P[ir] - P[il], ay = P[ir + 1] - P[il + 1], az = P[ir + 2] - P[il + 2], bx = P[ju] - P[jd], by = P[ju + 1] - P[jd + 1], bz = P[ju + 2] - P[jd + 2], nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax, l = Math.hypot(nx, ny, nz) || 1;
      N[k] = nx / l; N[k + 1] = ny / l; N[k + 2] = nz / l;
    }
  }
  function rowsOf(H, main) { var a = [-0.06], y = -0.06; while (y < H) { y += main ? (y < 0.12 ? 0.012 : y < 0.47 ? 0.0052 : y < 1.7 ? 0.014 : 0.09) : y < 0.2 ? 0.05 : 0.16; a.push(Math.min(H, y)); } return a; }

  /* A whole tree into B (bark) and L (leaves). o: {x, z, r, H, main, seed, nc columns, card (how many cards: 1 all), y0 (the first bough), boughs}. */
  function* grow(S, A, B, L, o, hf) {
    var R = rng(o.seed), T0 = { S: S, x: o.x, z: o.z, r: o.r, H: o.H, main: o.main, ph: (o.seed * 1.37) % 6.28, scar: o.main && S.scar }, G = yield* trunk(B, T0, rowsOf(o.H, o.main), o.nc, hf); yield;
    var K = S.bough, lf = S.leaf, z = o.H / S.h, cells = A.cells, list = [], i, j;
    // the boughs: turned by the golden angle up the trunk, longest low in the crown
    var n = Math.round(K.n * (o.boughs || 1)), y0 = o.y0 == null ? K.y0 * z : o.y0;
    if (o.main) S.low.forEach(function (q) { list.push({ az: q[0], y: q[1], len: q[2], el: q[3], low: 1 }); });
    for (i = 0; i < n; i++) {
      var u = (i + 0.5) / n, y = y0 + (o.H * 0.97 - y0) * u, az = i * 2.39996 + o.seed, len = K.len * z * (K.cone ? 1.05 - 0.95 * u : (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.8)))) * (0.8 + 0.4 * R());
      // (none of the felled tree's own hangs into the hero's side or before the camera: those start above the picture)
      if (o.main && y < 2.1) { var sd = Math.sin(az), cd = Math.cos(az); if (cd < 0.25 && sd > -0.75 || sd > 0.45) y = 2.1 + R() * (o.H - 2.2); }
      list.push({ az: az, y: y, len: len, el: K.el * (K.cone ? 1 + u * 1.6 : 0.75 + 0.5 * R()) });
    }
    for (i = 0; i < list.length; i++) {
      var b = list[i], ax = axisAt(T0, b.y), r0 = Math.min(trunkR(T0, b.az, b.y) * 0.62, K.r * (0.55 + 0.6 * b.len / K.len) * (o.main ? 1 : 0.9)), ca = Math.cos(b.az), sa = Math.sin(b.az), seg = o.main ? 9 : 5, st = b.len / seg;
      var dx = ca * Math.cos(b.el), dy = Math.sin(b.el), dz = sa * Math.cos(b.el), rt = trunkR(T0, b.az, b.y) * 0.75, x = T0.x + ax[0] + ca * rt, y1 = b.y, z1 = T0.z + ax[1] + sa * rt, pts = [[x, y1, z1, r0 * 1.5]], dirs = [[dx, dy, dz]];
      for (j = 1; j <= seg; j++) {
        dx += (R() - 0.5) * K.gn * 2.2; dz += (R() - 0.5) * K.gn * 2.2; dy += (R() - 0.5) * K.gn * 2.2 - K.droop * st * (0.5 + j / seg) / z; var l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
        x += dx * st; y1 += dy * st; z1 += dz * st; pts.push([x, y1, z1, r0 * (1 - 0.82 * j / seg)]); dirs.push([dx, dy, dz]);
      }
      limb(B, pts, o.main ? 7 : 4, S.rep, S.limb || 0.92);
      var mid = [T0.x + ax[0], b.y + 0.1, T0.z + ax[1]], ns = Math.max(2, Math.round(S.sub * (o.main ? 1 : 0.75))), cards = o.card || 1;
      for (var s = 0; s <= ns; s++) {
        // a side twig (the last: the bough's own end)
        var t = s === ns ? 1 : 0.24 + 0.72 * (s + R() * 0.6) / ns, f = t * seg, j0 = Math.min(seg - 1, f | 0), ff = f - j0, p0 = pts[j0], p1 = pts[j0 + 1], P = [p0[0] + (p1[0] - p0[0]) * ff, p0[1] + (p1[1] - p0[1]) * ff, p0[2] + (p1[2] - p0[2]) * ff], D = dirs[j0 + 1], side = s % 2 ? 1 : -1;
        var hx = -D[2], hz = D[0], hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl; var tl = s === ns ? 0.02 : b.len * (0.42 - 0.2 * t) * (0.7 + 0.6 * R()), e = [D[0] * 0.65 + hx * side * 0.8, D[1] * 0.6 + (lf.flat ? -0.06 : (R() - 0.35) * 0.6), D[2] * 0.65 + hz * side * 0.8], el = Math.hypot(e[0], e[1], e[2]); e = [e[0] / el, e[1] / el, e[2] / el];
        var Q = P, tw = [[P[0], P[1], P[2], p1[3] * 0.62 + 0.0012]], m = o.main ? 4 : 2;
        if (s < ns) { for (j = 1; j <= m; j++) { e[1] -= K.droop * 0.9 * tl / m / z; if (K.gn > 0.12) { e[0] += (R() - 0.5) * K.gn * 2; e[1] += (R() - 0.5) * K.gn * 2; e[2] += (R() - 0.5) * K.gn * 2; } el = Math.hypot(e[0], e[1], e[2]); e = [e[0] / el, e[1] / el, e[2] / el]; Q = [Q[0] + e[0] * tl / m, Q[1] + e[1] * tl / m, Q[2] + e[2] * tl / m]; tw.push([Q[0], Q[1], Q[2], (p1[3] * 0.62) * (1 - j / m * 0.85) + 0.0012]); } limb(B, tw, o.main ? 5 : 3, S.rep, S.limb || 0.9); }
        // its sprays, from a third of the way out to the tip
        var nc = lf.n * cards, nn = Math.floor(nc + R());
        for (var c = 0; c < nn; c++) {
          var g = nn > 1 ? 0.3 + 0.7 * c / (nn - 1) : 1, gj = g * (tw.length - 1), g0 = Math.min(tw.length - 2, gj | 0), O = tw.length > 1 ? [tw[g0][0] + (tw[g0 + 1][0] - tw[g0][0]) * (gj - g0), tw[g0][1] + (tw[g0 + 1][1] - tw[g0][1]) * (gj - g0), tw[g0][2] + (tw[g0 + 1][2] - tw[g0][2]) * (gj - g0)] : P;
          var ya = R() * 6.28319, hg = lf.hang, d = [e[0] * (1 - hg) + Math.cos(ya) * 0.28 * (1 - hg * 0.6), e[1] * (1 - hg) - hg, e[2] * (1 - hg) + Math.sin(ya) * 0.28 * (1 - hg * 0.6)], dl = Math.hypot(d[0], d[1], d[2]); d = [d[0] / dl, d[1] / dl, d[2] / dl];
          var w; if (lf.flat) { w = [-d[2], (R() - 0.5) * 0.5, d[0]]; } else { var yb = R() * 6.28319; w = [Math.cos(yb), (R() - 0.5) * 0.4, Math.sin(yb)]; }
          var dt = w[0] * d[0] + w[1] * d[1] + w[2] * d[2]; w = [w[0] - dt * d[0], w[1] - dt * d[1], w[2] - dt * d[2]]; var wl = Math.hypot(w[0], w[1], w[2]) || 1; w = [w[0] / wl, w[1] / wl, w[2] / wl];
          var sc = (0.75 + 0.5 * R()) * (o.leafS || 1), nx = O[0] - mid[0], ny = O[1] - mid[1], nz = O[2] - mid[2], nl = Math.hypot(nx, ny, nz) || 1; nx = nx / nl * 0.8 + (R() - 0.5) * 0.5; ny = ny / nl * 0.5 + 0.6 + (R() - 0.5) * 0.4; nz = nz / nl * 0.8 + (R() - 0.5) * 0.5; nl = Math.hypot(nx, ny, nz);
          var cl = cells[(R() * cells.length) | 0], ln = lf.s[0] * sc; if (o.main && lf.s[0] > 0.6 && O[0] < T0.x + 0.25 && O[2] > T0.z - 0.25) ln = Math.min(ln, Math.max(0.2, O[1] - 1.5));   // (no frond hangs into the swing)
          var kk = (0.62 + 0.38 * sm(0.15, 0.75, Math.hypot(O[0] - mid[0], O[2] - mid[2]))) * (0.85 + 0.3 * R()), hue = (R() - 0.5) * 0.16;
          spray(L, O, d, w, ln, ln * cl[4] * 1.05, cl, [nx / nl, ny / nl, nz / nl], kk, R() * 6.28, lf.flat ? 0.6 : 1.1 * (1 - hg), lf.s[0] > 0.6 ? 4 : 2, 1 + hue, 1 - hue);
        }
      }
      if (i % (o.main ? 3 : 8) === 2) yield;
    }
    // the crown's leader
    if (!o.main) { var tp = axisAt(T0, o.H); for (i = 0; i < 4; i++) { ya = i * 1.6; spray(L, [T0.x + tp[0], o.H - 0.02, T0.z + tp[1]], [Math.cos(ya) * 0.6, 0.55, Math.sin(ya) * 0.6], [-Math.sin(ya), 0, Math.cos(ya)], lf.s[0] * 0.7, lf.s[0] * 0.7 * cells[i % cells.length][4], cells[i % cells.length], [0, 1, 0], 1, ya, 2, 2); } }
    return G;
  }

  // a felled trunk from a to b, its two sawn ends (the cut's picture as wide as the wood)
  function felled(B, S, a, b, r, hf, seed, nc) {
    var T0 = { S: { r: r, tp: 0.12, lobes: S.lobes, flare: [0, 1, 1], rep: S.rep }, r: r, H: 9, ph: seed }, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
    var ux = dz, uy = 0, uz = -dx, l = Math.hypot(ux, uz); if (l < 0.01) { ux = 1; uz = 0; l = 1; } ux /= l; uz /= l; var vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux, rows = Math.max(3, Math.round(L / 0.03)), base = B.p.length / 3, E = [], i, j;
    var up = dy > 0.7, G = { base: base, rows: rows + 1, cols: nc + 1 };
    for (j = 0; j <= rows; j++) { var t = j / rows, y = t * L; for (i = 0; i <= nc; i++) {
      var phi = i / nc * 6.28319, rr = trunkR(T0, phi, y + seed) + (hf(i / nc * S.rep[0], y * S.rep[1] + seed) - 0.55) * S.relief * 1.5; if (up) rr *= 1 + S.flare[0] * 1.1 * Math.exp(-y / 0.07) * (0.4 + 0.8 * Math.pow(0.5 + 0.5 * Math.cos(phi * S.flare[2] + seed), 1.5)); if (j === 0 || j === rows) rr *= 0.985;
      var c = Math.cos(phi) * rr, s = Math.sin(phi) * rr, X = a[0] + dx * y + ux * c + vx * s, Y = a[1] + dy * y + uy * c + vy * s, Z = a[2] + dz * y + uz * c + vz * s, ao = up ? 0.5 + 0.5 * sm(0, 0.12, Y) : 0.55 + 0.45 * sm(-0.02, r * 1.3, Y);
      B.v(X, Y, Z, 0, 1, 0, i / nc * S.rep[0], y * S.rep[1] + seed, ao, 0, 0, 0); if (j === 0) E.push([X, Y, Z]); if (j === rows) E.push([X, Y, Z]);
      if (j && i) { var o = base + (j - 1) * (nc + 1) + i - 1; B.i.push(o, o + 1, o + nc + 1, o + 1, o + nc + 2, o + nc + 1); } } }
    gridNormals(G, B.p, B.n, 0, rows + 1); for (i = base * 3; i < B.n.length; i++) B.n[i] = -B.n[i];
    [[0, -1, a], [1, 1, b]].forEach(function (q) { if (up && !q[0]) return; var m = B.v(q[2][0], q[2][1], q[2][2], dx * q[1], dy * q[1], dz * q[1], 0.5, 0.5, 1, 0.5, 0.5, 1), k0 = B.p.length / 3;
      for (var i2 = 0; i2 <= nc; i2++) { var e = E[q[0] * (nc + 1) + i2], w = i2 / nc * 6.28319; B.v(e[0], e[1], e[2], dx * q[1], dy * q[1], dz * q[1], 0.5, 0.5, 1, 0.5 + 0.485 * Math.cos(w), 0.5 + 0.485 * Math.sin(w), 1); if (i2) { if (q[1] > 0) B.i.push(m, k0 + i2 - 1, k0 + i2); else B.i.push(m, k0 + i2, k0 + i2 - 1); } } });
  }
  // a chip of fresh wood on the earth: a thin wedge
  function chipAt(B, x, z, s, a, R) {
    var ca = Math.cos(a) * s, sa = Math.sin(a) * s, h = s * (0.25 + 0.3 * R()), b = B.p.length / 3, q = [[-1, -0.5, 0.1], [1, -0.4, 0.02], [0.9, 0.5, 0.35 + R()], [-0.8, 0.45, 0.9]], cu = 0.3 + 0.4 * R(), cv = 0.3 + 0.4 * R(), i;
    for (i = 0; i < 4; i++) { var X = x + q[i][0] * ca - q[i][1] * sa, Z = z + q[i][0] * sa + q[i][1] * ca; B.v(X, 0.004 + q[i][2] * h, Z, (R() - 0.5) * 0.7, 0.8, 0.2 + (R() - 0.5) * 0.5, 0.5, 0.5, 0.95, cu + q[i][0] * 0.05, cv + q[i][1] * 0.05, 1); }
    for (i = 0; i < 4; i++) { X = x + q[i][0] * ca - q[i][1] * sa; Z = z + q[i][0] * sa + q[i][1] * ca; B.v(X, -0.005, Z, q[i][0] * 0.5, 0.1, q[i][1], 0.5, 0.5, 0.55, cu, cv, 1); }
    B.i.push(b, b + 2, b + 1, b, b + 3, b + 2); for (i = 0; i < 4; i++) { var n = (i + 1) % 4; B.i.push(b + i, b + n, b + 4 + i, b + n, b + 4 + n, b + 4 + i); }
  }

  // ---- the two materials
  function barkMat(T, S, tx) {
    var m = new T.MeshStandardMaterial({ map: tx.col, normalMap: tx.nrm, roughnessMap: tx.mr, roughness: 1, metalness: 0, vertexColors: true }); m.normalScale.set(S.nk, S.nk); m.name = 'afkBark';
    var U = { tCut: { value: tx.cut }, uGlow: { value: new T.Vector3().fromArray(S.glow || [0, 0, 0]) }, uT: { value: 0 }, uShine: { value: S.shine || 0 } }; m.userData.U = U;
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec3 aC; varying vec3 vC; varying vec3 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vBP = position;');
      sh.fragmentShader = 'varying vec3 vC; varying vec3 vBP; uniform sampler2D tCut; uniform vec3 uGlow; uniform float uT, uShine; float afkCut, afkH;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n afkH = texture2D(roughnessMap, vRoughnessMapUv).r; afkCut = smoothstep(0.3, 0.7, vC.z);\n diffuseColor.rgb *= 0.74 * mix(0.62, 1.12, smoothstep(0.1, 0.75, afkH)); diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tCut, vC.xy).rgb * 0.8, afkCut);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, afkCut * 0.9));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.8, afkCut);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float g = smoothstep(0.05, 0.13, afkH) * (1.0 - smoothstep(0.13, 0.24, afkH)) * (1.0 - afkCut) * smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(vBP.y * 5.1 + vBP.x * 9.0 + sin(vBP.z * 11.0))) * (0.72 + 0.28 * sin(uT * 0.9 + vBP.y * 4.0 + vBP.x * 7.0)) * (1.0 - 0.6 * smoothstep(0.9, 1.8, vBP.y)); totalEmissiveRadiance += uGlow * g * 0.55;'
          + ' float fr = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5); totalEmissiveRadiance += uShine * (1.0 - afkCut) * (vec3(0.16, 0.34, 0.34) * fr + diffuseColor.rgb * 0.05); }');
    };
    m.customProgramCacheKey = function () { return 'afkBark1'; };
    return S.glow ? AFKPost.shine(m, 0.5) : m;
  }
  function leafMat(T, S, tx) {
    var t = S.leaf.tint, m = new T.MeshLambertMaterial({ map: tx.leaf, color: new T.Color(t[0], t[1], t[2]).multiplyScalar(0.52), alphaTest: 0.42, side: T.DoubleSide, vertexColors: true }); m.name = 'afkLeaf';
    // (the edges of the leaves are cut by the picture's samples (MSAA), not by whole pixels; the canvas behind keeps its own alpha; the greater of the two, not their sum: over 1 is light to post3d.js, and pale leaves glowed)
    m.alphaToCoverage = true; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.ZeroFactor; m.blendSrcAlpha = T.OneFactor; m.blendDstAlpha = T.OneFactor; m.blendEquationAlpha = T.MaxEquation;
    var U = { uT: { value: 0 }, uTr: { value: S.leaf.tr } }; m.userData.U = U;
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec2 aS; uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 ip = vec3(0.0);\n#ifdef USE_INSTANCING\n ip = instanceMatrix[3].xyz;\n#endif\n'
        + ' float a = uT * 1.05 + ip.x * 1.7 + ip.z * 2.3 + position.x * 1.3 + position.y * 0.8, b = uT * 2.3 + aS.x; transformed += aS.y * vec3(0.045 * sin(a) + 0.03 * sin(b), 0.012 * sin(b * 1.3), 0.03 * cos(a * 0.8) + 0.025 * cos(b * 1.1)); }');
      sh.fragmentShader = 'uniform float uTr;\n' + sh.fragmentShader
        .replace('#include <alphatest_fragment>', ' { vec2 q = vMapUv * vec2(textureSize(map, 0)); float lod = max(0.0, 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); float a = diffuseColor.a * (1.0 + 0.24 * min(lod, 4.0)); a = (a - alphaTest) / max(fwidth(a), 0.0001) + 0.5; if (a <= 0.02) discard; diffuseColor.a = min(a, 1.0); }')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n for (int i = 0; i < NUM_DIR_LIGHTS; i++) reflectedLight.directDiffuse += uTr * (0.25 + 0.75 * max(0.0, -dot(normal, directionalLights[i].direction))) * directionalLights[i].color * diffuseColor.rgb * vec3(1.05, 1.0, 0.8) * 0.16;\n#endif');
    };
    m.customProgramCacheKey = function () { return 'afkLeaf1'; }; return m;
  }

  // ---- the art's files
  var ST = {}, told = false, NOW = null, HERE = (document.currentScript && document.currentScript.src || '').replace(/src\/[^\/]*$/, '');
  function art(w) {
    var A = window.AFKArt = window.AFKArt || {}, k = 'tree_' + w; if (A[k]) return A[k];
    if (!ST[w]) { ST[w] = 'loading'; var s = document.createElement('script'); s.src = HERE + 'art/trees/' + w + '.js'; s.async = true; s.onload = function () { ST[w] = window.AFKArt[k] ? 'ok' : 'bad'; }; s.onerror = function () { ST[w] = 'bad'; }; document.head.appendChild(s); }
    return ST[w] === 'bad' ? false : null;
  }
  function pictures(T, A) {
    var out = {}, P = [];
    ['col', 'nrm', 'mr', 'leaf', 'cut'].forEach(function (k) {
      var im = new Image(), t = new T.Texture(im); if (k === 'col' || k === 'leaf' || k === 'cut') t.colorSpace = T.SRGBColorSpace; if (k !== 'leaf' && k !== 'cut') t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; out[k] = t; t.userData.ok = 0;
      im.onload = function () { t.userData.ok = 1; t.needsUpdate = true; }; im.onerror = function () { t.userData.ok = -1; }; im.src = A[k]; P.push(t);
    });
    out.list = P; return out;
  }

  // the grove round the felled tree: [x, z, scale, turn] of the young ones (their crowns are in the picture) and of the old (their trunks are)
  var YOUNG = [[2.35, -1.75, 0.95, 0.4], [3.5, -2.5, 1.15, 2.1], [-0.95, -2.7, 1.05, 3.6], [-2.3, -2.3, 0.9, 5.0], [1.55, -3.3, 1.2, 1.3], [-3.7, -3.0, 1.2, 0.9], [4.9, -2.0, 1.0, 4.2], [6.4, -2.9, 1.25, 2.9], [-5.3, -2.4, 1.1, 2.2], [-7.6, -2.8, 1.3, 1.1], [8.6, -2.7, 1.2, 0.2]];
  var OLD = [[-3.0, -4.4, 1.35, 1.0], [4.7, -4.5, 1.5, 2.2], [0.75, -4.7, 1.25, 4.0], [2.75, -4.3, 0.95, 5.2], [-1.35, -4.5, 0.9, 3.0], [-6.2, -3.9, 1.3, 0.3], [8.0, -4.0, 1.4, 1.6], [11.5, -3.5, 1.4, 3.3], [-10.0, -3.6, 1.3, 2.7], [6.2, -4.4, 0.95, 3.7]];

  function create(o) {
    var T = window.THREE, D3 = window.DC3D, scene = o.scene, want = null, cur = null, next = null, old = [], clock = 0, tip = null;

    function* build(s) {
      var w = WOODS[s.tier - 1], S = SPEC[w], A, t0 = performance.now();
      while ((A = art(w)) === null && performance.now() - t0 < 15000) yield 'wait';
      if (!A) { yield* standIn(s, w); return; }
      s.tx = pictures(T, A); s.bark = barkMat(T, S, s.tx); s.leaf = leafMat(T, S, s.tx); s.mats = [s.bark, s.leaf]; s.chip = A.chip;
      var hn = A.hn || 128, hf = heightOf(A.h ? bytes(A.h) : null, hn); yield;
      var mesh = function (B, L, at, name) {
        [[B, s.bark, 'aC', 'bark'], [L, s.leaf, 'aS', 'leaf']].forEach(function (q) { if (!q[0] || !q[0].i.length) return;
          var g = q[0].geo(T, q[2]), m = new T.InstancedMesh(g, q[1], at.length), M = new T.Matrix4(), Q = new T.Quaternion(), U = new T.Vector3(0, 1, 0); s.geos.push(g); s.tris += q[0].i.length / 3 * at.length;
          at.forEach(function (a, i) { m.setMatrixAt(i, M.compose(new T.Vector3(a[0], 0, a[1]), Q.setFromAxisAngle(U, a[3]), new T.Vector3(a[2], a[2], a[2]))); });
          m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.name = 'afkTree:' + name + ':' + q[3]; s.root.add(m); if (name === 'main' && q[3] === 'bark') s.trunkMesh = m; });
      };
      // the tree at the hero's side
      var B = new Bag(3), L = new Bag(2), off = FACE - S.r, C = { x: TREE.x + DIR.x * off, z: TREE.z + DIR.z * off };
      s.G = yield* grow(S, A, B, L, { x: C.x, z: C.z, r: S.r, H: S.h, main: true, seed: 11 + s.tier, nc: 168 }, hf); yield;
      mesh(B, L, [[0, 0, 1, 0]], 'main'); yield;
      // the felled logs, the stump, what lies on the earth
      B = new Bag(3); L = new Bag(2); var R = rng(77 + s.tier), i, lr = Math.min(0.15, Math.max(0.095, S.r * 0.62));
      var ld = [-0.74, 0, 0.67], lay = function (x, y, z, len, sd, rr) { felled(B, S, [x - ld[0] * len, y, z - ld[2] * len], [x, y, z], rr, hf, sd, 40); };
      lay(1.62, lr * 0.93, 0.12, 0.95, 1.3, lr); yield; lay(1.62 + 0.67 * lr * 2.05, lr * 0.9, 0.12 + 0.74 * lr * 2.05 - 0.06, 1.0, 2.6, lr * 0.96); yield; lay(1.64 + 0.67 * lr * 1.02, lr * 2.6, 0.1 + 0.74 * lr * 1.02 - 0.05, 0.9, 4.1, lr * 0.88); yield;
      felled(B, S, [-0.42, -0.04, -0.62], [-0.41, 0.15, -0.62], Math.max(0.12, S.r * 0.95), hf, 5.2, 48);
      for (i = 0; i < 46; i++) { var ca = PHI0 + (R() - 0.5) * 2.6, cr = 0.24 + R() * R() * 0.5; chipAt(B, TREE.x + Math.cos(ca) * cr, TREE.z + Math.sin(ca) * cr, 0.008 + R() * 0.014, R() * 6.28, R); }
      yield;
      var F = A.fall;
      // (each leaf by itself, a little curled; thickest under the felled tree, some all over the clearing)
      for (i = 0; i < 620; i++) {
        var fx, fz; if (i < 330) { ca = R() * 6.28; cr = 0.22 + 1.6 * R(); fx = TREE.x + 0.15 + Math.cos(ca) * cr; fz = TREE.z + Math.sin(ca) * cr * 0.8; } else { fx = -4 + R() * 9.5; fz = -3.6 + R() * 5; }
        var cl = F[(R() * F.length) | 0], fa = R() * 6.28, fs = (S.fs || 0.055) * (0.7 + 0.6 * R()) * (cl[4] > 1 ? 1 / cl[4] : 1) / 2, fw = fs * cl[4], k = 0.45 + 0.4 * R(), b0 = L.p.length / 3, cc = Math.cos(fa), ss = Math.sin(fa), up = fs * (0.1 + 0.5 * R());
        for (var q = 0; q < 6; q++) { var lx = (q % 2 ? 1 : -1) * fw, lz = ((q >> 1) - 1) * fs; L.v(fx + lx * cc - lz * ss, 0.004 + ((q >> 1) === 1 ? 0 : up * (q > 3 ? 1 : 0.6)) + i * 0.000006, fz + lx * ss + lz * cc, 0, 1, 0, q % 2 ? cl[2] : cl[0], cl[1] + (cl[3] - cl[1]) * (q >> 1) / 2, k, 0, 0, 0); }
        L.i.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3, b0 + 2, b0 + 4, b0 + 3, b0 + 3, b0 + 4, b0 + 5);
      }
      mesh(B, L, [[0, 0, 1, 0]], 'ground'); yield;
      // the young and the old
      B = new Bag(3); L = new Bag(2); yield* grow(S, A, B, L, { x: 0, z: 0, r: S.r * 0.36, H: 2.15, seed: 31 + s.tier, nc: 12, card: 0.8, y0: S.leaf.s[0] > 0.6 ? 0.75 : 0.42, boughs: 0.95, leafS: 0.88 }, hf); yield; mesh(B, L, YOUNG, 'young'); yield;
      B = new Bag(3); L = new Bag(2); yield* grow(S, A, B, L, { x: 0, z: 0, r: S.r * 1.5, H: S.h, seed: 53 + s.tier, nc: 28, card: 0.5, y0: 1.0, boughs: 0.7 }, hf); yield; mesh(B, L, OLD, 'old'); yield;
    }
    // no art: the oak of before (scenery3d.js's afkGrove until 2026-12-23)
    function* standIn(s, w) {
      if (!told) { told = true; console.warn('trees: no art/trees/' + w + '.js: the plain oak stands in'); }
      s.fallback = true; s.chip = 0xc8a070; var ST3 = D3 && D3.scenery; if (!ST3) return;
      var put = function (g, x, y, z) { g.position.set(x, y, z); g.traverse(function (m) { if (m.isMesh || m.isInstancedMesh) { m.castShadow = m.receiveShadow = true; if (m.geometry) s.geos.push(m.geometry); (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (q) { s.mats.push(q); }); } }); s.root.add(g); };
      s.keepMats = true;
      put(ST3.trees([{ kind: 'oak', x: TREE.x, z: TREE.z, scale: 1.05, seed: 61 }], { tint: [0.8, 0.88, 0.72], bark: [0.86, 0.8, 0.72] }), 0, 0, 0); yield;
      var log = ST3.trees([{ kind: 'pine', x: 0, z: 0, scale: 0.55, seed: 62, leaves: false }], { bark: [0.8, 0.74, 0.66] }); log.rotation.z = Math.PI / 2; log.rotation.y = 0.25; put(log, -0.35, 0.09, -0.75); yield;
      put(ST3.trees([{ kind: 'oak', x: 4.9, z: -4.6, scale: 3.1, seed: 32 }, { kind: 'oak', x: -3, z: -4.4, scale: 2.9, seed: 31 }, { kind: 'oak', x: 0.9, z: -5, scale: 2.4, seed: 37 }], { tint: [0.3, 0.4, 0.3], bark: [0.5, 0.47, 0.43] }), 0, 0, 0); yield;
    }

    function free(s) {
      if (!s) return; if (s.root.parent) s.root.parent.remove(s.root);
      s.root.traverse(function (m) { if (m.isInstancedMesh && m.dispose) m.dispose(); }); s.geos.forEach(function (g) { g.dispose(); }); if (!s.keepMats) s.mats.forEach(function (m) { m.dispose(); });
      if (s.tx) s.tx.list.forEach(function (t) { t.dispose(); if (t.image) { t.image.onload = t.image.onerror = null; } }); s.it = null;
    }
    function start(tier) {
      var s = { tier: tier, root: new T.Group(), geos: [], mats: [], tris: 0, ms: 0, top: 0, t0: performance.now(), notch: null, ready: false }; s.root.name = 'afkTrees:' + WOODS[tier - 1]; s.it = build(s); return s;
    }
    function set(tier) {
      tier = tier ? Math.max(1, Math.min(WOODS.length, tier | 0)) : null; if (tier === want) return; want = tier; tip = null;
      if (next) { free(next); next = null; }
      if (!tier) { free(cur); cur = null; return; }
      if (!cur || cur.tier !== tier) next = start(tier);
    }
    // while it grows: its shaders are asked for with a stand-in triangle, its pictures sent as they are decoded
    function early(s, R, cam) {
      if (!s.pics) {
        s.pics = s.tx.list.slice(); s.sent = []; var g0 = new T.Group();
        [[s.bark, 'aC', 3], [s.leaf, 'aS', 2]].forEach(function (q) { var B = new Bag(q[2]); for (var i = 0; i < 3; i++) B.v(i, i % 2, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0); B.i.push(0, 1, 2); var g = B.geo(T, q[1]), m = new T.InstancedMesh(g, q[0], 1); m.castShadow = m.receiveShadow = true; s.geos.push(g); g0.add(m); });
        try { R.compile(g0, cam, scene); } catch (e) { /* asked for again when it has grown */ } g0.children.forEach(function (m) { m.dispose(); }); return;
      }
      if (!window.AFKPics) return;
      s.pics = s.pics.filter(function (t) { if (t.userData.ok !== 1) return true; s.sent.push(t); return false; }); if (s.sent.length) window.AFKPics.send(R, s.sent);
    }
    // a few ms of the building, then its shaders and pictures, then it is shown
    function work(R, cam, busy) {
      var s = next; if (!s || busy && cur) return;   // (the first wood of a place: the place waits for it)
      var t0 = performance.now(), r;
      if (s.it) {
        try { do { var t1 = performance.now(); r = s.it.next(); s.top = Math.max(s.top, performance.now() - t1); } while (!r.done && r.value !== 'wait' && performance.now() - t0 < (cur ? 5 : 8)); if (r.done) s.it = null; } catch (e) { console.warn('trees: ' + (e && e.stack || e)); s.it = null; s.failed = true; }
        s.ms += performance.now() - t0; if (s.tx && s.it) early(s, R, cam); return;
      }
      if (!s.asked) { s.asked = true; s.root.updateMatrixWorld(true); try { s.wait = Array.from(R.compile(s.root, cam, scene)); } catch (e2) { s.wait = []; } s.askT = performance.now(); if (!s.pics) s.pics = s.tx ? s.tx.list.slice() : []; return; }
      if (s.tx) { if (s.tx.list.some(function (t) { return !t.userData.ok; }) && t0 - s.askT < 8000) return; }
      var P = window.AFKPics, late = t0 - s.askT > 8000; if (P && !late) { if (!P.linked(R, s.wait) || !P.send(R, (s.sent || []).concat(s.pics))) return; }
      s.ready = true; s.buildMs = Math.round(performance.now() - s.t0); if (cur) { scene.remove(cur.root); old.push(cur); } cur = s; next = null; scene.add(s.root); s.root.visible = false;
    }
    function frame(dt, v) {
      clock += dt; if (old.length) free(old.shift());   // (freed the frame after)
      work(v.R, v.cam, v.busy && v.busy());
      if (cur) { cur.root.visible = !!v.shown; cur.mats.forEach(function (m) { if (m.userData.U) m.userData.U.uT.value = clock; }); if (cur.cutT != null && v.shown) easeNotch(dt); }
    }
    // the notch: a wedge down to where the bit stops, as high as this hero's blows spread, a little deeper with every one
    function hit(p) {
      if (!cur || !cur.G || !p) return; tip = p; var n = cur.notch;
      if (!n || Math.abs(n.y - p[1]) > 0.06) n = cur.notch = { y: p[1], lo: p[1], hi: p[1], k: 0, to: 0 };
      var lo = Math.min(n.lo, p[1]), hi = Math.max(n.hi, p[1]); if (n.to < 1 || lo < n.lo - 0.001 || hi > n.hi + 0.001) { n.lo = lo; n.hi = hi; n.to = Math.min(1, n.to + 0.25); cur.cutT = 0; }
    }
    function easeNotch(dt) { var n = cur.notch; n.k = Math.min(n.to, n.k + dt * 5); carve(cur, n); if (n.k >= n.to) cur.cutT = null; }
    function carve(s, n) {
      var G = s.G, g = s.trunkMesh.geometry, P = g.attributes.position, N = g.attributes.normal, X = g.attributes.aC, C = G.T0, hh = 0.012 + 0.02 * n.k, r0 = C.r, bt = r0 + 0.004 - (CUT + 0.004) * n.k, j0 = 1e9, j1 = 0;
      for (var j = 0; j < G.rows; j++) {
        var y = G.ys[j]; if (y < 0.08 || y > 0.55) continue; j0 = Math.min(j0, j); j1 = Math.max(j1, j);
        for (var i = 0; i < G.cols; i++) {
          var phi = i / (G.cols - 1) * 6.28319, dp = wrapA(phi - PHI0); if (Math.abs(dp) > 1) continue;
          var yw = y - 0.004 * Math.sin(dp * 9), a = yw > n.hi ? (yw - n.hi) / (hh * 1.5) : yw < n.lo ? (n.lo - yw) / hh : 0, r = G.R[j * G.cols + i], k = (G.base + j * G.cols + i) * 3, b = a < 1 ? (bt + (r0 + 0.02 - bt) * a + 0.0016 * Math.sin(dp * 41 + y * 300) * (1 - a)) / Math.cos(dp) : 9, q = Math.min(r, b);
          P.array[k] = C.x + Math.cos(phi) * q; P.array[k + 2] = C.z + Math.sin(phi) * q; X.array[k] = 0.5 + dp * r * 1.6; X.array[k + 1] = 0.36 + (y - n.y) * 2; X.array[k + 2] = sm(0.0004, 0.003, r - q);
        }
      }
      if (j1 > j0) gridNormals(G, P.array, N.array, j0, j1 + 1); P.needsUpdate = N.needsUpdate = X.needsUpdate = true;
    }
    var M = {
      set: set, frame: frame, hit: hit,
      chip: function () { return cur && cur.chip || 0xc8a070; },
      get pending() { return !!next; }, get root() { return cur && cur.root; },
      info: function () { var s = cur || next; return s ? { tier: s.tier, wood: WOODS[s.tier - 1], want: want, shown: !!(cur && cur.root.visible), building: !!next, fallback: !!s.fallback, failed: !!s.failed, notch: s.notch && { y: +s.notch.y.toFixed(3), k: +s.notch.k.toFixed(2) }, ms: Math.round(s.ms), step: +s.top.toFixed(1), readyMs: s.buildMs || 0, tris: s.tris } : null; },
      dispose: function () { set(null); old.forEach(free); old.length = 0; if (NOW === M) NOW = null; }
    };
    NOW = M; return M;
  }
  window.AFKTrees = { kit: { rng: rng, sm: sm, Bag: Bag, leafMat: leafMat }, create: create,   // (kit: plants3d.js grows from the same parts)
    SPEC: SPEC, WOODS: WOODS, FACE: FACE, DIR: DIR, pending: function () { return !!(NOW && NOW.pending); } };
})();
