/* ==========================================================================
 * DEPTHCRAWL AFK - houseyard3d.js  (the hero's house: what the garden and the kennel's yard are made of; housekit3d.js says how a room is written)
 * ==========================================================================
 * AFKHouse.yard: the open-air half of the kit. Everything green is cards cut from one picture (afk/art/house_green.js, tools/afk-house/green.py), with one
 * material that moves in the wind; grounds are small pictures drawn here once. Metres, a room's frame.
 *   Y.green(r, key, fn(G), o)      a piece of leaves: fn (may be a generator) grows it with G, below
 *     G.card(cell, x, y, z, dx, dy, dz, len, k, o)      one spray or stalk from its foot along d; o { roll, bend, sway, w, n [normal], c [red, blue] }
 *     G.stand(cells, x, z, h, n, rad, o)   G.bush(cells, x, y, z, rx, ry, rz, n, len, o)   G.hedge(x, z, w, d, h, o)   G.ivy(x0, x1, y0, y1, z, dens(x, y), o)
 *     G.cabbage(x, y, z, r)   G.crown(limbs, cells, len, n, o)
 *   Y.limbs(seed, x, z, h, o) -> a tree's boughs { wood, tips };  Y.wood(B, limbs)      its bark; the same limbs go to G.crown
 *   Y.espalier(B, x, z, w, h, seed, fruit) -> limbs                                     a fruit tree trained flat on a wall
 *   Y.ground(B)      B can use 'earthtrod', 'earthgravel', 'earthsward' (a generator: yield* it)
 *   Y.grass(r, key, n, spot(R) -> [x, z, height] | null)       blades of grass
 *   Y.country(r, o)                the land beyond the walls: fields, hedgerows, a village, trees near and far
 *   Y.brick(B, x0, x1, h, z, o)    a garden wall of brick looking +z, piers and coping; Y.pale a fence of split pales; Y.cross the wall to the next yard
 *   Y.house(B, C, s, step, to, d)  the house's own outside wall at a side: plinth, frame, lit window, door, eaves
 *   Y.paving(B, x0, x1, z0, z1, holes, light)   laid flags
 *   Y.stones(B, x0, x1, h, z, fine)     a wall of field stones;  Y.light(lv)       the yards' evening
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, CK = window.AFKCookery && window.AFKCookery.KITCHEN, WK = window.AFKWorkshops && window.AFKWorkshops.kit, TK = window.AFKTrees && window.AFKTrees.kit; if (!H || !CK || !WK || !TK) return;
  const PI = Math.PI, KIT = H.kit, U = KIT.U, { chip, brickwork } = CK, { sm, bell, ramp, tex } = WK, HERE = (document.currentScript && document.currentScript.src || '').replace(/src\/[^\/]*$/, '');

  // ---- the green: its file, picture and material (kept for the page's life)
  let ART = null, LEAF = null, FAR = null, CELL = null; const WIND = { value: 0 };
  function want() {
    return ART || (ART = new Promise((res) => { const A = window.AFKArt = window.AFKArt || {}, go = () => { const q = A.house_green; if (!q) return res(false); const T = window.THREE, im = new Image(), t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.userData.keep = true;
      im.onload = () => { t.needsUpdate = true; CELL = q.cells; const mk = (fog, tint) => { const m = TK.leafMat(T, { leaf: { tint, tr: 0.5 } }, { leaf: t }); m.name = 'house:green'; m.userData.keep = true; m.userData.U.uT = WIND; m.fog = fog; return m; }; LEAF = mk(true, [0.62, 0.6, 0.5]); FAR = mk(false, [0.72, 0.64, 0.5]); res(true); }; im.onerror = () => res(false); im.src = q.leaf; };
      if (A.house_green) return go(); const s = document.createElement('script'); s.src = HERE + 'art/house_green.js'; s.async = true; s.onload = go; s.onerror = () => { console.warn('house: no art/house_green.js: the garden stands bare'); go(); }; document.head.appendChild(s); }));
  }
  function* ready() { let st = 0; want().then((ok) => { st = ok ? 1 : -1; }); for (const t0 = performance.now(); !st && performance.now() - t0 < 6000;) yield 'wait'; return st > 0; }

  // ---- the trees of the land beyond: pictures of whole trees (art/house_far.js, tools/afk-house/far.js), hazier the further; one mesh, far ones first
  let FART = null, FMAT = null, FCELL = null;
  function wantFar() {
    return FART || (FART = new Promise((res) => { const A = window.AFKArt = window.AFKArt || {}, go = () => { const q = A.house_far; if (!q) return res(false); const T = window.THREE, im = new Image(), t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.userData.keep = true; FCELL = q.cells;
      FMAT = new T.ShaderMaterial({ uniforms: { map: { value: t }, haze: { value: new T.Color(0.74, 0.57, 0.5) } }, vertexShader: 'attribute vec2 aK; varying vec2 vU, vK; void main(){ vU = uv; vK = aK; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D map; uniform vec3 haze; varying vec2 vU, vK; void main(){ vec4 c = texture2D(map, vU); if (c.a < 0.02) discard; gl_FragColor = vec4(mix(c.rgb*vK.x, haze, vK.y), c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', transparent: true, depthWrite: false, fog: false }); FMAT.name = 'house:far'; FMAT.userData.keep = true; FMAT.map = t;
      im.onload = () => { t.needsUpdate = true; res(true); }; im.onerror = () => res(false); im.src = q.pic; };
      if (A.house_far) return go(); const s = document.createElement('script'); s.src = HERE + 'art/house_far.js'; s.async = true; s.onload = go; s.onerror = () => { console.warn('house: no art/house_far.js: no trees beyond the wall'); go(); }; document.head.appendChild(s); }));
  }
  // L: [cell, x, y, z, height, light, haze, turned]
  function* farTrees(T, L) {
    let st = 0; wantFar().then((ok) => { st = ok ? 1 : -1; }); for (const t0 = performance.now(); !st && performance.now() - t0 < 6000;) yield 'wait'; if (st < 1) return null;
    L.sort((a, b) => a[3] - b[3]); const p = [], uv = [], k = [], ix = []; L.forEach(([n, x, y, z, h, l, hz, f], i) => { const c = FCELL[n], w = h * c[4] / 2; for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { p.push(x + a * w, y + b * h, z); uv.push((a < 0) !== !!f ? c[0] : c[2], b ? c[3] : c[1]); k.push(l, hz); } ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new T.Float32BufferAttribute(k, 2)); g.setIndex(ix); const m = new T.Mesh(g, FMAT); m.name = 'house:far'; m.renderOrder = -4; return m;
  }

  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function grower(T, seed, light) {
    const R = TK.rng(seed), B = new TK.Bag(2), any = (L) => typeof L === 'string' ? L : L[(R() * L.length) | 0], G = { R, B, light: light || (() => 1) };
    G.card = (cell, x, y, z, dx, dy, dz, len, k, o) => {
      o = o || {}; const c = CELL[cell], seg = o.seg || 2, d = unit([dx, dy, dz]), a = unit(Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [d[2], 0, -d[0]]), b = crs(d, a), rl = o.roll == null ? (R() - 0.5) * 2.4 : o.roll, w = [0, 1, 2].map((i) => a[i] * Math.cos(rl) + b[i] * Math.sin(rl)), wd = len * c[4] * (o.w || 1) / 2, st = len / seg, b0 = B.p.length / 3, n = unit(o.n || [d[0] * 0.5, 0.75, d[2] * 0.5 + 0.35]), ph = R() * 6, sw = o.sway == null ? 0.25 : o.sway, C = o.c || [1, 1]; let [px, py, pz] = [x, y, z], [ex, ey, ez] = d;
      k *= G.light(x, z);
      for (let j = 0; j <= seg; j++) { const t = j / seg, v = c[3] + (c[1] - c[3]) * t; for (const s of [-1, 1]) B.v(px + w[0] * s * wd, py + w[1] * s * wd, pz + w[2] * s * wd, n[0], n[1], n[2], s < 0 ? c[0] : c[2], v, k * ((o.foot == null ? 0.6 : o.foot) + (1 - (o.foot == null ? 0.6 : o.foot)) * t), ph, sw * t * t * len, 0, C[0], C[1]); if (j) { const q = b0 + (j - 1) * 2; B.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } px += ex * st; py += ey * st; pz += ez * st; ey -= (o.bend || 0) * st; const l = Math.hypot(ex, ey, ez); ex /= l; ey /= l; ez /= l; }
    };
    G.stand = (cells, x, z, h, n, rad, o) => { o = o || {}; for (let i = 0; i < n; i++) { const a = R() * 6.283, q = rad * Math.sqrt(R()), l = o.lean == null ? 0.2 : o.lean, hh = h * (0.74 + 0.4 * R()), k = 0.8 + 0.35 * R(), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q * (o.flat || 1); if (o.miss && o.miss(px, pz)) continue; G.card(any(cells), px, o.y || 0, pz, Math.cos(a) * l * q / rad + (R() - 0.5) * 0.12, 1, Math.sin(a) * l * q / rad + (R() - 0.5) * 0.1, hh, k, Object.assign({ roll: PI / 2 + (R() - 0.5) * 1.7, foot: 0.34, n: [Math.cos(a) * 0.4, 0.75, 0.45 + Math.sin(a) * 0.3], sway: 0.3, bend: 0.25 * R() / Math.max(h, 0.3) }, o.o)); } };
    G.bush = (cells, x, y, z, rx, ry, rz, n, len, o) => { o = o || {}; for (let i = 0; i < n; i++) { const v = 2 * R() - (o.half ? 0.35 : 1), u = Math.max(-1, Math.min(1, v)), a = R() * 6.283, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), u, q * Math.sin(a)], s = 0.35 + 0.5 * R(), l = len * (0.75 + 0.5 * R()); G.card(any(cells), x + d[0] * rx * s, y + d[1] * ry * s, z + d[2] * rz * s, d[0] + (R() - 0.5) * 0.7, d[1] + 0.25 + (R() - 0.5) * 0.6, d[2] + (R() - 0.5) * 0.7, l, (0.5 + 0.5 * s + 0.22 * d[1]) * (0.85 + 0.3 * R()), Object.assign({ n: [d[0] * 0.8, d[1] * 0.6 + 0.5, d[2] * 0.8 + 0.15], bend: 0.5, foot: 0.7 }, o)); } };
    // a clipped hedge: small sprays standing out of its faces
    G.hedge = (x, z, w, d, h, o) => { o = Object.assign({ c: [0.8, 0.7], sway: 0.05, foot: 0.8 }, o); const L = o.len || 0.095, k0 = o.y || 0, face = (n, fn) => { for (let i = 0; i < n; i++) { const [px, py, pz, nx, ny, nz] = fn(); G.card(any(['bay2', 'bay']), px - nx * L * 0.55, k0 + py - ny * L * 0.55, pz - nz * L * 0.55, nx + (R() - 0.5) * 1.1, ny + 0.35 + (R() - 0.5) * 0.8, nz + (R() - 0.5) * 1.1, L * (0.8 + 0.4 * R()), (0.45 + 0.55 * sm(0, h, py)) * (0.8 + 0.35 * R()), Object.assign({ n: [nx * 0.9, ny * 0.8 + 0.35, nz * 0.9] }, o)); } }, den = (a) => Math.round(a * 260 * Math.pow(0.13 / L, 2)); face(den(w * d), () => [x + (R() - 0.5) * w, h, z + (R() - 0.5) * d, 0, 1, 0]); face(den(w * h), () => [x + (R() - 0.5) * w, R() * h, z + d / 2, 0, 0, 1]); for (const s of [-1, 1]) face(den(d * h), () => [x + s * w / 2, R() * h, z + (R() - 0.5) * d, s, 0, 0]); };
    G.ball = (x, y, z, r, o) => { const L = 0.09, n = Math.round(4 * PI * r * r * 480); for (let i = 0; i < n; i++) { const u = 2 * R() - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), u, q * Math.sin(a)]; G.card(any(['bay2', 'bay']), x + d[0] * (r - L * 0.5), y + d[1] * (r - L * 0.5), z + d[2] * (r - L * 0.5), d[0] + (R() - 0.5), d[1] + 0.3 + (R() - 0.5) * 0.8, d[2] + (R() - 0.5), L, (0.75 + 0.3 * u) * (0.8 + 0.35 * R()), Object.assign({ n: d, c: [0.8, 0.7], sway: 0.05, foot: 0.8 }, o)); } };
    G.ivy = (x0, x1, y0, y1, z, dens, o) => { o = o || {}; const n = Math.round((x1 - x0) * (y1 - y0) * (o.n || 90)); for (let i = 0; i < n; i++) { const px = x0 + R() * (x1 - x0), py = y0 + R() * (y1 - y0); if (R() > dens(px, py)) continue; const a = (R() - 0.5) * 2.6 + (R() < 0.6 ? PI : 0); G.card(any(o.cells || ['vine', 'birch']), px, py, z + 0.015 + 0.05 * R(), Math.sin(a), Math.cos(a), 0.18, (o.len || 0.2) * (0.7 + 0.6 * R()), (o.k || 1) * (0.5 + 0.55 * R()), { roll: (R() - 0.5) * 0.7, n: [(R() - 0.5) * 0.7, 0.45, 0.9], c: o.c || [0.62, 0.72], bend: 0.8, sway: 0.12, foot: 0.8 }); } };
    G.cabbage = (x, y, z, r) => { for (let ring = 0; ring < 4; ring++) { const n = [7, 6, 5, 4][ring], up = [0.35, 0.8, 1.7, 3.2][ring], l = r * [1.15, 1.05, 0.9, 0.8][ring]; for (let i = 0; i < n; i++) { const a = (i + ring * 0.4 + R() * 0.3) / n * 6.283, c = Math.cos(a), s = Math.sin(a), q = r * [0.16, 0.12, 0.07, 0.02][ring]; G.card('cabbage', x + c * q, y + ring * 0.012, z + s * q, c, up, s, l, (0.7 + 0.13 * ring) * (0.88 + 0.24 * R()), { roll: (R() - 0.5) * 0.3, bend: [2.4, 1, -2.5, -6][ring] * 0.16 / r, seg: 3, sway: 0.02, foot: 0.62, n: [c * 0.4, 0.9, s * 0.4 + 0.2], c: ring > 2 ? [1.1, 0.95] : null }); } } };
    G.crown = (L, cells, len, n, o) => { o = o || {}; const m = L.mid, rr = L.rad; for (const t of L.tips) for (let i = 0; i < n; i++) { const a = R() * 6.283, u = R() * 1.7 - 0.6, d = unit([Math.cos(a) + t[3], u, Math.sin(a) + t[4]]), e = unit([(t[0] - m[0]) / rr + d[0] * 0.4, (t[1] - m[1]) / rr + 0.45, (t[2] - m[2]) / rr + d[2] * 0.4]), dep = Math.min(1, Math.hypot(t[0] - m[0], t[1] - m[1], t[2] - m[2]) / rr); G.card(any(cells), t[0], t[1], t[2], d[0], d[1], d[2], len * (0.7 + 0.6 * R()), (0.42 + 0.35 * dep + 0.3 * Math.max(0, e[1])) * (0.82 + 0.36 * R()), Object.assign({ n: e, bend: 1.2 / Math.max(len, 0.2) * 0.4, foot: 0.75 }, o)); } };
    G.done = (far) => { const m = new T.Mesh(B.geo(T, 'aS'), far ? FAR : LEAF); m.name = 'house:green'; m.userData.tick = (t) => { WIND.value = t; }; return m; };
    return G;
  }
  function green(r, key, fn, o) { const s = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) >>> 0; r.obj(key, function* ({ T }) { if (!(yield* ready())) return null; const G = grower(T, s % 99991 + 3, o && o.light), it = fn(G); if (it && it.next) yield* it; yield; return G.done(o && o.far); }, Object.assign({ cast: !(o && o.far) }, o)); }

  // ---- wood
  // a tree: a trunk that forks o.fork times into boughs; tips [x, y, z, its way x, z]
  function limbs(seed, x, z, h, o) {
    o = Object.assign({ r: h * 0.035, trunk: 0.36, fork: 3, spread: 0.75, y: 0, lean: 0.06, kids: 3 }, o); const R = TK.rng(seed), wood = [], tips = [];
    const go = (p, d, l, r, lev) => { const pts = [p.concat(r)], n = lev ? 3 : 4; let q = p, e = d; for (let i = 1; i <= n; i++) { e = unit([e[0] + (R() - 0.5) * 0.3, e[1] + 0.05, e[2] + (R() - 0.5) * 0.3]); q = [q[0] + e[0] * l / n, q[1] + e[1] * l / n, q[2] + e[2] * l / n]; pts.push(q.concat(r * (1 - 0.3 * i / n))); if (lev === o.fork || lev && i > 1) tips.push([q[0], q[1], q[2], e[0], e[2]]); } wood.push(pts); if (lev >= o.fork) return; const K = lev ? 2 + (R() < 0.45 ? 1 : 0) : o.kids + 1, a0 = R() * 6; for (let k = 0; k < K; k++) { const a = a0 + (k + R() * 0.4) / K * 6.283, s = o.spread * (0.7 + 0.5 * R()); go(q, unit([e[0] * 0.6 + Math.cos(a) * s, e[1] * (0.75 - 0.2 * s) + 0.15, e[2] * 0.6 + Math.sin(a) * s]), l * (0.62 + 0.16 * R()), r * 0.62, lev + 1); } };
    go([x, o.y - 0.05, z], unit([(R() - 0.5) * o.lean * 2, 1, (R() - 0.5) * o.lean * 2]), h * o.trunk, o.r, 0); return finish({ wood, tips });
  }
  function finish(L) { const m = [0, 0, 0]; L.tips.forEach((t) => { for (let i = 0; i < 3; i++) m[i] += t[i] / L.tips.length; }); L.mid = m; L.rad = L.tips.reduce((a, t) => Math.max(a, Math.hypot(t[0] - m[0], t[1] - m[1], t[2] - m[2])), 0.1); return L; }
  function limbWood(B, L, m, c) { for (const P of L.wood) for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); B.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(d[0], d[2]), () => B.cyl(m || 'bark', b[3], a[3], l + a[3] * 0.5, 0, 0, 0, Math.acos(Math.max(-1, Math.min(1, d[1] / l))), 0, 0, { seg: a[3] > 0.05 ? 12 : 7, col: c })); } }
  function espalier(x, z, w, h, seed, arms) {
    const R = TK.rng(seed), W = [], tips = []; arms = arms || 3; W.push([0, 0.35, 0.7, 1].map((t) => [x + (R() - 0.5) * 0.03, h * 0.9 * t, z + 0.06, 0.04 - 0.018 * t]));
    for (let j = 0; j < arms; j++) for (const s of [-1, 1]) { const y = h * (0.3 + 0.62 * j / Math.max(1, arms - 1)), P = []; for (let i = 0; i <= 6; i++) { const t = i / 6, q = [x + s * w / 2 * t, y + 0.07 * t - 0.05 * bell(t, 0.1, 0.12) + (R() - 0.5) * 0.02, z + 0.06, 0.02 * (1 - 0.6 * t)]; P.push(q); if (i) for (let e = 0; e < 2; e++) tips.push([q[0] - s * R() * w / 12, q[1] + 0.02, q[2] + 0.01, (R() - 0.5) * 0.8, 0.5]); } W.push(P); }
    return finish({ wood: W, tips, wires: [x, z, w, h, arms] });
  }
  function trained(B, L, fruit) { const [x, z, w, h, n] = L.wires; limbWood(B, L); for (let j = 0; j < n; j++) B.cyl('iron', 0.003, 0.003, w + 0.2, x, h * (0.3 + 0.62 * j / Math.max(1, n - 1)) + 0.03, z + 0.05, 0, 0, PI / 2, { seg: 5 }); if (fruit) L.tips.forEach((t, i) => { if (i % 4 === 1) apple(B, t[0], t[1] - 0.07, t[2] + 0.07, 0.034 + 0.008 * B.R()); }); }
  const apple = (B, x, y, z, r) => { const g = B.R(); B.sph('apple', r, x, y, z, [1, 0.92, 1], { seg: 10, col: g < 0.35 ? [1.5, 2.2, 0.8] : [1.35, 0.9 + g * 0.5, 0.8] }); };

  // ---- grounds: small pictures drawn once, of dabs lit from one side
  let SOIL = null;
  function* ground(B) {
    const T = B.T, M = B.M; if (M.earthgravel) return;
    if (!SOIL) {
      SOIL = {}; const mk = (n, s, base, fn, rough) => { const t = tex(T, 512, 512, (x, w, h) => { let q = 11; const R = () => (q = (q * 16807) % 2147483647) / 2147483647; x.fillStyle = base; x.fillRect(0, 0, w, h); const put = (a, b, r, f) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (a + i * w > -r * 2 && a + i * w < w + r * 2 && b + j * h > -r * 2 && b + j * h < h + r * 2) f(a + i * w, b + j * h); }; fn(x, w, h, R, put); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.userData.keep = true; const m = new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.1, roughness: rough || 0.96, vertexColors: true }); m.name = n; m.userData.keep = true; SOIL[n] = { m, s }; };
      const patch = (x, put, R, n, cols, r0, r1, a) => { for (let i = 0; i < n; i++) put(R() * 512, R() * 512, r1, (() => { const r = r0 + R() * (r1 - r0), c = cols[(R() * cols.length) | 0], e = 0.5 + 0.5 * R(), t = R() * 3; return (px, py) => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.save(); x.translate(px, py); x.rotate(t); x.scale(1, e); x.translate(-px, -py); x.fillRect(px - r, py - r, 2 * r, 2 * r); x.restore(); }; })()); };
      const stone = (x, put, R, n, cols, r0, r1) => { for (let i = 0; i < n; i++) { const r = r0 + R() * R() * (r1 - r0), c = cols[(R() * cols.length) | 0], e = 0.6 + 0.35 * R(), t = R() * 3, f = 0.8 + 0.4 * R(); put(R() * 512, R() * 512, r1, (px, py) => { x.fillStyle = 'rgba(20,14,8,0.55)'; x.beginPath(); x.ellipse(px + r * 0.25, py + r * 0.35, r * 1.05, r * e * 1.05, t, 0, 7); x.fill(); x.fillStyle = `rgb(${c.map((v) => Math.min(255, v * f | 0))})`; x.beginPath(); x.ellipse(px, py, r, r * e, t, 0, 7); x.fill(); x.fillStyle = 'rgba(255,240,214,0.22)'; x.beginPath(); x.ellipse(px - r * 0.2, py - r * 0.25, r * 0.55, r * e * 0.5, t, 0, 7); x.fill(); }); } };
      mk('earthtrod', [2.2, 2.2], '#6d5640', (x, w, h, R, put) => { patch(x, put, R, 90, ['88,68,48', '130,106,78', '104,82,58', '70,54,38'], 30, 110, 0.4); stone(x, put, R, 260, [[122, 104, 82], [140, 124, 100], [96, 80, 62]], 1.5, 7); for (let i = 0; i < 160; i++) { const a = R() * 3, l = 5 + R() * 14; put(R() * w, R() * h, 20, (px, py) => { x.strokeStyle = 'rgba(190,164,104,0.5)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }); } }); yield;
      mk('earthgravel', [1.1, 1.1], '#43372a', (x, w, h, R, put) => { stone(x, put, R, 3400, [[126, 108, 84], [106, 92, 75], [146, 126, 98], [92, 78, 63], [122, 96, 70]], 3.5, 11); }); yield;
      mk('earthsward', [2.6, 2.6], '#4c5a28', (x, w, h, R, put) => { patch(x, put, R, 70, ['64,78,32', '96,98,44', '58,66,30', '110,104,52'], 40, 120, 0.42); for (let i = 0; i < 7000; i++) { const a = -1.57 + (R() - 0.5) * 1.6, l = 6 + R() * 10, c = [[86, 104, 42], [112, 122, 54], [66, 82, 32], [140, 134, 70]][(R() * 4) | 0]; put(R() * w, R() * h, 18, (px, py) => { x.strokeStyle = `rgba(${c},0.75)`; x.lineWidth = 1.3; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }); } }); yield;
    }
    Object.assign(M, SOIL);
  }
  function grass(r, key, n, spot, o) {
    o = o || {}; r.obj(key, (e) => { const K = e.K, R = K.rng(o.seed || 77), a = [], b = []; for (let i = 0; i < n; i++) { const q = spot(R); if (!q) continue; a.push(q[0] * U, 0, q[1] * U, R()); b.push((q[2] || 0.06) * U * (0.6 + 0.8 * R()), 0.0055 + R() * 0.005, R() * 6.283, 0.2 + R() * 0.35); } if (!a.length) return null; const g = new e.T.Group(); g.add(K.S.grass(new Float32Array(a), new Float32Array(b), { tint: o.tint || [0.8, 0.82, 0.5], sun: [-0.5, 0.3, -1], sunCol: [0.9, 0.68, 0.4] })); g.scale.setScalar(1 / U); return g; }, { shell: o.shell !== false, cast: false });
  }

  // ---- the land beyond: fields rising to the hills, hedges between them, a village and its church, trees near the wall of differing kinds
  function country(r, o) {
    o = o || {}; const S = { shell: true, cast: false }, z0 = r.C.zb - 0.2, sd = o.seed || 1, y = (x, z) => { const q = z0 - z; return -0.1 + 9 * sm(20, 130, q) + 2.4 * sm(30, 100, q) * Math.sin(x * 0.035 + sd) + 0.9 * sm(8, 40, q) * Math.sin(x * 0.09 + q * 0.05 + sd * 2); };
    r.obj('shell:fields', function* ({ T, P }) {
      const B = { T, M: P.mats }; yield* ground(B); const nx = 70, nz = 60, g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3), F = [[1.0, 0.95, 0.6], [1.5, 1.2, 0.62], [0.85, 0.95, 0.55], [1.7, 1.35, 0.72], [1.15, 1.05, 0.6], [0.95, 0.8, 0.55]];
      for (let i = 0; i < p.count; i++) { const tz = Math.floor(i / (nx + 1)) / nz, tx = (i % (nx + 1)) / nx - 0.5, q = 150 * Math.pow(1 - tz, 2.2), z = z0 - q, x = tx * (30 + q * 2.4), a = x * 0.96 + z * 0.28, b = z * 0.96 - x * 0.28, id = Math.floor(a / 17 + 40) * 7 + Math.floor(-b / 13 + sd) * 3, f = q < 9 ? [0.95, 0.95, 0.6] : F[((id % 6) + 6) % 6], hz = sm(40, 150, q); p.setXYZ(i, x, y(x, z), z); uv.setXY(i, x / 2.6, z / 2.6); for (let k = 0; k < 3; k++) c[i * 3 + k] = f[k] * (1 - 0.45 * hz) + [1.5, 1.35, 1.6][k] * 0.45 * hz; }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, SOIL.earthsward.m); m.name = 'house:fields'; return m;
    }, S);
    r.make('shell:village', (B) => { const R = TK.rng(5 + sd), vx = o.village == null ? 9 : o.village; const hut = (x, z, w, h, ry, t) => B.at(x, y(x, z), z, ry, () => { B.box('plaster', w, h, w * 0.7, 0, h / 2, 0, 0, 0, 0, { col: [1.1, 1.0, 0.85] }); for (const s of [-1, 1]) B.box('cotto', w * 1.1, 0.2, w * 0.55, 0, h + w * 0.17, s * w * 0.2, s * 0.8, 0, 0, { col: t }); for (const q of [-0.25, 0.22]) B.box('lit', w * 0.1, h * 0.22, 0.05, q * w, h * 0.55, w * 0.36, 0, 0, 0, { col: [1.0, 0.62, 0.26] }); B.box('stone', 0.5, 1.3, 0.5, w * 0.3, h + w * 0.4, 0); }); for (let i = 0; i < 9; i++) hut(vx + (i - 4) * 5.4 + R() * 2, z0 - 62 - R() * 16, 4.6 + R() * 2, 2.6 + R(), (R() - 0.5) * 0.9, [0.9 + R() * 0.35, 1.0, 1.05]); const cx = vx + 6, cz = z0 - 76, cy = y(cx, cz); B.box('stone', 3.4, 11, 3.4, cx, cy + 5.5, cz, 0, 0, 0, { col: [1.7, 1.55, 1.35] }); B.lathe('slate', [[0, 5.2], [2.5, 0], [0, 0]], cx, cy + 11, cz, 4, 0, PI / 4, 0, { col: [2, 1.9, 1.9] }); B.box('stone', 9, 4.6, 4.4, cx - 5.6, cy + 2.3, cz, 0, 0, 0, { col: [1.6, 1.5, 1.3] }); }, S);
    // hedges along the fields, single trees in them, woods on the hills; near the wall: o.near [[cell, x, z, height, turned]]
    r.obj('shell:trees', ({ T }) => {
      const R = TK.rng(41 + sd * 7), L = [], hz = (q) => 0.04 + 0.62 * sm(15, 125, q), put = (n, x, z, h, l, f) => L.push([n, x, y(x, z) - h * 0.02 - 0.05, z, h, l, hz(z0 - z), f == null ? R() < 0.5 : f]);
      for (let j = 0; j < 6; j++) { const q = 30 + j * 15, w = 26 + q * 1.15; for (let x = -w / 2 + R() * 4; x < w / 2;) { const h = 1.2 + 0.7 * R(), zz = z0 - q + 2.5 * Math.sin(x * 0.1 + j * 2); if (R() > 0.12) put('hedge', x, zz, h, 0.8 + 0.2 * R()); if (R() < 0.17) { const n = ['oak', 'ash', 'ash', 'yew', 'birch'][(R() * 5) | 0]; put(n, x + R(), zz - 0.3, (n === 'yew' ? 3 : 4.5) + 3 * R(), 0.85 + 0.2 * R()); } x += h * 3.1; } }
      for (let i = 0; i < 34; i++) { const s = i < 17 ? -1 : 1, x = s * (34 + 44 * R()) + 6, q = 84 + R() * 34; put(['oak', 'ash', 'yew', 'oak', 'fir'][(R() * 5) | 0], x, z0 - q, 7 + 4 * R(), 0.85); }
      for (let i = 0; i < 4; i++) put('fir', -26 + i * 3.1 + R(), z0 - 56 - R() * 6, 6 + 3 * R(), 0.9);
      for (const n of o.near || []) L.push([n[0], n[1], y(n[1], n[2]) - n[3] * 0.02, n[2], n[3], 1, hz(z0 - n[2]) + 0.03, n[4]]);
      return farTrees(T, L);
    }, S);
  }

  // ---- walls
  const COPE = (B) => { const k = 0.66 + B.R() * 0.35; return [k, k * 0.98, k * 0.94]; };
  function* brick(B, x0, x1, h, z, o) {   // piers: [x], holes [middle, half width, spring] with a turned arch
    o = o || {}; const W = x1 - x0, m = (x0 + x1) / 2, ao0 = o.light || ((x, y) => 0.9 * ramp(y / 0.4, 0.75)), ao = (x, y) => 0.66 * ao0(x, y), n = Math.ceil(W / 2.4), w = W / n, A = o.holes || [];
    for (let i = 0; i < n; i++) { const c = x0 + (i + 0.5) * w, a = A.filter((q) => q[0] > c - w / 2 && q[0] < c + w / 2).map((q) => [q[0] - c, q[1], q[2]]); B.at(c, 0, z, 0, () => brickwork(B, w, h, a, (px, y) => ao(c + px, y))); yield; }
    for (let x = x0; x < x1 - 0.05; x += 0.46) { const c = COPE(B); if (!A.some((q) => q[2] + q[1] > h && Math.abs(x + 0.23 - q[0]) < q[1])) { B.box('stone', 0.45, 0.075, 0.44, x + 0.23, h + 0.035, z - 0.13, 0, 0, 0, { col: c }); B.box('stone', 0.45, 0.05, 0.3, x + 0.23, h + 0.095, z - 0.13, 0, 0, 0, { col: c }); } }
    for (const x of o.piers || []) { B.at(x, 0, z + 0.11, 0, () => brickwork(B, 0.46, h + 0.18, null, (px, y) => 1.05 * ao(x, y))); for (const s of [-1, 1]) B.face('brick', { to: s < 0 ? '-x' : '+x', a0: z - 0.3, a1: z + 0.11, b0: 0, b1: h + 0.18, at: x + s * 0.23, ao: () => 0.7 }); B.box('stone', 0.6, 0.08, 0.6, x, h + 0.22, z - 0.12, 0, 0, 0, { col: COPE(B) }); if (o.balls) { B.lathe('stone', [[0, 0], [0.14, 0], [0.12, 0.05], [0.06, 0.08], [0.07, 0.1], [0.14, 0.17], [0.16, 0.25], [0.13, 0.34], [0, 0.4]], x, h + 0.26, z - 0.12, 20, 0, 0, 0, { col: [1.25, 1.2, 1.1] }); } }
  }
  function pale(B, x0, x1, h, z, gap) {   // split pales on two rails, posts between
    for (let x = x0; x <= x1; x += 1.7) if (!gap || x < gap[0] - 0.1 || x > gap[1] + 0.1) B.cyl('old', 0.055, 0.065, h + 0.18, x, (h + 0.18) / 2, z - 0.05, 0, 0, (B.R() - 0.5) * 0.05, { seg: 9 }); for (const y of [0.35, h - 0.25]) for (let x = x0; x < x1 - 0.1; x += 1.7) { const a = x, b = Math.min(x1, x + 1.7), seg = gap && a < gap[1] && b > gap[0] ? [[a, Math.max(a, gap[0])], [Math.min(b, gap[1]), b]] : [[a, b]]; for (const [p, q] of seg) if (q - p > 0.1) B.box('old', q - p, 0.07, 0.045, (p + q) / 2, y, z, 0, 0, (B.R() - 0.5) * 0.03); }
    for (let x = x0; x < x1; x += 0.105 + B.R() * 0.05) if (!gap || x < gap[0] || x > gap[1]) { const hh = h * (0.86 + 0.2 * B.R()), k = 0.7 + B.R() * 0.55; B.box('old', 0.075 + B.R() * 0.03, hh, 0.02, x, hh / 2, z + 0.035, (B.R() - 0.5) * 0.04, 0, (B.R() - 0.5) * 0.07, { col: [k, k, k] }); }
  }
  // a gate of planks, its hinge at x, opening to the right, w wide; open: its turn
  function gate(B, x, z, w, h, turn, m) { B.at(x, 0, z, turn || 0, () => { const n = Math.round(w / 0.14); for (let i = 0; i < n; i++) B.box(m || 'old', w / n - 0.007, h - 0.05, 0.03, (i + 0.5) * w / n, h / 2 + 0.03, 0); for (const y of [0.22, h - 0.22]) { B.box(m || 'old', w - 0.02, 0.1, 0.03, w / 2, y, 0.03); B.box('iron', w * 0.75, 0.035, 0.008, w * 0.38, y, 0.05, 0, 0, 0, { col: [0.35, 0.33, 0.3] }); } B.box(m || 'old', Math.hypot(w, h - 0.44) - 0.1, 0.09, 0.026, w / 2, h / 2, 0.03, 0, 0, Math.atan2(h - 0.44, w)); B.tor('iron', 0.045, 0.007, w * 0.86, h * 0.55, 0.05); }); }
  // the wall between the garden and the kennel, at side s of either: its gate stands open, the other yard behind it
  function* cross(B, C, s, kind, h, d, to) {
    const x = s < 0 ? C.x0 : C.x1, zb = C.zb, a = zb + 0.55, b = a + 1.05, f = (z) => s * z, seg = [[zb, a], [b, 2.6]];
    if (kind === 'pale') { B.at(x, 0, 0, -s * PI / 2, () => pale(B, Math.min(f(zb), f(2.6)), Math.max(f(zb), f(2.6)), h, 0, [Math.min(f(a), f(b)), Math.max(f(a), f(b))])); }
    else for (const [p, q] of seg) { const u0 = Math.min(f(p), f(q)), u1 = Math.max(f(p), f(q)); B.at(x, 0, 0, -s * PI / 2, () => { if (kind === 'brick') { for (const _ of brick(B, u0, u1, h, 0, { light: (px, y) => 0.75 * ramp(y / 0.4, 0.75) })); } else { B.face('joint', { to: '+z', a0: u0, a1: u1, b0: 0, b1: h, at: -0.02 }); for (const _ of KIT.wall(B, u0, u1, 0, h, 0, [], (px, y) => 0.85 * ramp(y / 0.4, 0.75), true)); for (let t = u0; t < u1 - 0.05; t += 0.42) B.box('stone', 0.41, 0.09, 0.44, t + 0.21, h + 0.04, -0.13, 0, 0, 0, { col: COPE(B) }); } }); yield; }
    for (const z of [a - 0.1, b + 0.1]) B.box(kind === 'pale' ? 'old' : 'stone', 0.3, h + 0.25, 0.22, x, (h + 0.25) / 2, z); gate(B, x - s * 0.18, b + 0.02, 1.0, h - 0.15, -PI / 2 + s * 0.12, 'old');
    B.box('stone', 0.5, 0.04, 1.05, x, 0.012, (a + b) / 2, 0, 0, 0, { col: [1.3, 1.25, 1.15] }); yield;
    // (what is seen through it)
    B.face('earthtrod', { to: '+y', a0: Math.min(x, x + s * 5), a1: Math.max(x, x + s * 5), b0: zb - 2, b1: 2.6, at: -0.02, step: 1, ao: () => 0.9 }); B.at(x + s * 1.0, 0, zb - 0.1, 0, () => { const N = H.ROOMS[to]; if (N && N.glimpse && (!d || d.open && d.rooms[to])) N.glimpse(B); }); if (kind === 'pale') pale(B, Math.min(x + s * 0.2, x + s * 5), Math.max(x + s * 0.2, x + s * 5), h, zb - 0.15, null); else { B.face('brick', { to: '+z', a0: Math.min(x, x + s * 5), a1: Math.max(x, x + s * 5), b0: 0, b1: h, at: zb - 0.15, ao: () => 0.7 }); for (let t = 0.2; t < 5; t += 0.5) B.box('stone', 0.49, 0.09, 0.4, x + s * t, h + 0.04, zb - 0.3, 0, 0, 0, { col: COPE(B) }); }
  }
  // ---- the house from outside: its side wall with plinth, frame, a window with light behind it, the door, the eaves
  function* house(B, C, s, step, to, d, o) {
    o = o || {}; const x = s < 0 ? C.x0 : C.x1, zb = C.zb, h = C.h, stone = o.wing === 'stone', q = -s, face = -s * PI / 2;
    yield* KIT.sideOf(B, Object.assign({}, C, { light: () => 0.9, inward: true, wing: stone ? 'stone' : 'timber' }), s, to, 1, d);
    // (in the wall's own frame: u along it, away from the far corner, +z out of it)
    const at = (fn) => B.at(x, 0, zb, face, fn), u = (v) => (s < 0 ? -v : v); at(() => {
      const out = [[0.4, 1.88]]; if (!stone) for (let j = 0; j < 3; j++) for (let v = 0; v < 7;) { const w = 0.28 + B.R() * 0.3; if (!out.some(([a, b]) => v + w > a && v < b)) chip(B, 'stone', w - 0.012, 0.17, u(v + w / 2), 0.09 + j * 0.18, 0.07 + B.R() * 0.02, KIT.GREY(B, 1.15), { e: 0.018 }); v += w; }
      const wv = o.win || 2.95, wy = 1.62, ww = 0.96, wh = 1.05, m = stone ? 'stone' : 'beam';
      B.box('lit', ww, wh, 0.02, u(wv), wy, 0.02, 0, 0, 0, { col: [0.95, 0.55, 0.22] }); for (const e of [-1, 1]) { B.box(m, 0.12, wh + 0.26, 0.13, u(wv + e * (ww / 2 + 0.06)), wy, 0.06); B.box(m, ww + 0.34, 0.12, 0.14, u(wv), wy + e * (wh / 2 + 0.06), 0.065); B.box('oak', 0.03, wh, 0.03, u(wv + e * ww / 6), wy, 0.05); B.box('oak', ww, 0.025, 0.03, u(wv), wy + e * wh / 6, 0.05); }
      if (step > 1) for (const e of [-1, 1]) { B.at(u(wv + e * (ww / 2 + 0.36)), 0, 0.075, 0, () => { for (let i = 0; i < 3; i++) B.box(step > 2 ? 'blue' : 'old', 0.145, wh + 0.12, 0.024, (i - 1) * 0.152, wy, 0); for (const e2 of [-1, 1]) B.box(step > 2 ? 'blue' : 'old', 0.42, 0.07, 0.02, 0, wy + e2 * 0.36, 0.022); }); }
      if (step > 1) { B.box('old', ww + 0.2, 0.17, 0.2, u(wv), wy - wh / 2 - 0.16, 0.19); B.box('soil', ww + 0.12, 0.02, 0.14, u(wv), wy - wh / 2 - 0.075, 0.19); }
      if (!stone) { for (const v of [0.09, 4.2]) B.box('beam', 0.2, h, 0.12, u(v), h / 2, 0.05); }
      // the eaves: a wall plate, rafters' feet, boards and the lowest tiles
      B.box('beam', 9, 0.16, 0.18, u(4.4), h - 0.06, 0.08); for (let i = 0; i < 15; i++) B.box('beam', 0.09, 0.12, 0.85, u(0.05 + i * 0.6), h + 0.03, 0.22, 0.42); B.box('old', 9.3, 0.025, 1.0, u(4.4), h + 0.12, 0.2, 0.42);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 46; i++) { const c = 0.8 + B.R() * 0.5; B.cyl(stone ? 'slate' : 'cotto', 0.105, 0.1, 0.34, u(-0.2 + i * 0.2), h + 0.0 + j * 0.115, 0.66 - j * 0.25, PI / 2 + 0.42, 0, 0, { seg: 8, col: [c, c, c] }); }
      if (step > 1) { B.tube('copper', [[u(-0.35), h - 0.1, 0.78], [u(8), h - 0.13, 0.78]], 0.04, { n: 2 }); B.tube('copper', [[u(-0.12), h - 0.12, 0.78], [u(-0.1), h - 0.4, 0.2], [u(-0.1), 1.3, 0.1], [u(-0.1), 0.72, 0.16]], 0.032, { n: 14 }); }
    }); yield;
    // a step before the door, a little roof over it, a lantern beside it
    const mz = zb + 1.15; B.box('stone', 0.75, 0.13, 1.35, x - s * 0.36, 0.0, mz, 0, 0, 0, { col: [1.4, 1.35, 1.25] });
    if (step > 1) { for (const z of [mz - 0.72, mz + 0.72]) { B.box('beam', 0.7, 0.09, 0.09, x - s * 0.38, 2.33, z); B.box('beam', 0.09, 0.62, 0.08, x - s * 0.28, 2.1, z, 0, 0, s * 0.8); } for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const c = 0.8 + B.R() * 0.5; B.cyl(stone ? 'slate' : 'cotto', 0.1, 0.095, 0.34, x - s * (0.78 - j * 0.24), 2.37 + j * 0.1, mz - 0.76 + i * 0.19, 0, 0, -s * (PI / 2 - 0.4), { seg: 8, col: [c, c, c] }); } B.box('old', 0.85, 0.022, 1.6, x - s * 0.44, 2.4, mz, 0, 0, -s * -0.4); }
  }
  function lamp(r, key, C, s, k) { const x = (s < 0 ? C.x0 : C.x1) - s * 0.42, z = C.zb + 2.05; r.make(key, (B) => { B.cyl('iron', 0.012, 0.012, 0.42, x + s * 0.2, 2.02, z, 0, 0, PI / 2); B.tube('iron', [[x + s * 0.38, 1.78, z], [x + s * 0.3, 1.92, z], [x + s * 0.08, 2.01, z]], 0.008, { n: 8 }); B.lantern(x, 1.98, z); }); r.glow(key + 'g', x, 1.81, z + 0.03, 0.55, KIT.CANDLE, 0.55); r.lamp(key + 'l', x - s * 0.2, 1.75, z + 0.25, KIT.CANDLE, k || 1.5, 5, 0.06); }
  function paving(B, x0, x1, z0, z1, lk, o) { o = o || {}; const n = Math.max(1, Math.round((z1 - z0) / 0.52)), dz = (z1 - z0) / n; B.face('soil', { to: '+y', a0: x0, a1: x1, b0: z0, b1: z1, at: 0.004, step: 1, ao: () => 1.0 }); for (let i = 0; i < n; i++) for (let x = x0; x < x1 - 0.02;) { let w = Math.min(x1 - x, 0.4 + B.R() * 0.42); if (x1 - x - w < 0.2) w = x1 - x; const cx = x + w / 2, z = z0 + (i + 0.5) * dz, k = (0.95 + B.R() * 0.45) * (lk ? lk(cx, z) : 1), u = B.R(); chip(B, 'flags', w - 0.018, dz - 0.018, cx, 0.022 + (B.R() - 0.5) * 0.006, z, [k, k * (0.96 + 0.05 * u), k * (0.9 + 0.1 * u)], { rx: -PI / 2, e: 0.012 }); x += w; } }

  const light = (lv) => ({ hemi: [0xc8b8c4, 0x54402c, [0.36, 0.46, 0.5, 0.52, 0.54][lv]], key: [0xffc88c, [0.5, 0.72, 0.8, 0.84, 0.88][lv]], rim: [0xffa45c, 1.25], torch: 0.14, sun: 0.4 });
  // a wall of field stones with its coping, laid straighter with a finish of 3
  function* stones(B, x0, x1, h, z, fine) { B.face('joint', { to: '+z', a0: x0, a1: x1, b0: 0, b1: h, at: z - 0.02 }); yield* KIT.wall(B, x0, x1, 0, h, z, [], (x, y) => 0.92 * ramp(y / 0.4, 0.72), !fine); for (let x = x0; x < x1 - 0.05; x += 0.44) { B.box('stone', 0.43, 0.09, 0.44, x + 0.22, h + 0.04 + (fine ? 0 : B.R() * 0.014), z - 0.13, 0, fine ? 0 : (B.R() - 0.5) * 0.05, 0, { col: COPE(B) }); if (fine) B.box('stone', 0.43, 0.05, 0.3, x + 0.22, h + 0.11, z - 0.13, 0, 0, 0, { col: COPE(B) }); } }

  H.yard = { want: () => { want(); wantFar(); }, light, stones, green, grass, limbs, wood: limbWood, espalier, trained, apple, ground, country, brick, pale, gate, cross, house, lamp, paving, COPE };
})();
