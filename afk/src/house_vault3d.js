/* ==========================================================================
 * DEPTHCRAWL AFK - house_vault3d.js  (the hero's house: the vault; housekit3d.js says how a room is written)
 * ==========================================================================
 * A strongroom under the house: no window, stone arches from pier to pier, lanterns. In the middle the iron door, on its right the table where the hero counts,
 * on its left what there is to count. How much gold lies about goes by the hero's coins (d.rich, 0 .. 6: their powers of ten) and by the level.
 *   1  the iron door shut, rough walls, the counting table with scales and ledger, a strongbox, a few coins, a lantern
 *   2  a coin chest and the first heap, the deeds in their pigeonholes, a second lantern, dressed slabs
 *   3  bars of silver and gold, a second chest, an iron grille with the strongboxes behind it
 *   4  gems and essences on lit shelves, gold plate, a greater heap
 *   5  the door stands open on the treasury behind it; a crown on the hoard, a ring of candles, a carpet, a chequered floor
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse; if (!H) return;
  const PI = Math.PI, KIT = H.kit, { GREY, bell } = KIT, ZB = -4.2, TOP = 3.8, X0 = -5.0, X1 = 7.1, P = [-2.0, 0.98, 3.92], DX = 2.45, TX = 5.35, TZ = -1.75, TH = 0.8, GX = 5.5;
  const SPRING = 2.36, RISE = 1.0, DEEP = 2.5, DW = 1.16, DH = 2.0;

  // ---- the vault itself: it springs from the back wall and curves over the room toward us, stone by stone; a rib of cut stone from every pier
  function* arches(B, fine) {
    const at = (t) => [SPRING + RISE * Math.sin(t), ZB + DEEP * (1 - Math.cos(t))], n = 12, run = (x, w, d, m, k0, off) => { for (let i = 0; i < n + 5; i++) { const t0 = Math.min(1, i / n) * PI / 2, t1 = Math.min(1, (i + 1) / n) * PI / 2, a = at(t0), b = at(t1); if (i >= n) { a[1] += (i - n) * 0.5; b[1] += (i - n + 1) * 0.5; } const dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz), ang = Math.atan2(dy, dz), k = k0 * (0.95 - 0.5 * Math.min(1, i / n)); B.box(m, w - 0.012, d, L - 0.012, x, (a[0] + b[0]) / 2 + Math.cos(ang) * (d / 2 - off), (a[1] + b[1]) / 2 - Math.sin(ang) * (d / 2 - off), -ang, 0, 0, { col: GREY(B, k) }); } };
    let q = 0; for (let x = X0; x < X1; x += 0.52) { run(x + 0.26, 0.52, 0.16, 'stone', light(x, -3) * 0.95, 0.0); if (++q % 5 === 0) yield; }
    for (const x of P) { run(x, 0.3, 0.2, 'cut', 1.5 * light(x, -3), 0.12); for (let i = 0; i < 7; i++) B.box('stone', 0.34, 0.27, 0.26, x, 0.33 + i * 0.28, ZB + 0.12, 0, 0, 0, { col: GREY(B, light(x, -3.6)) }); B.box('cut', 0.46, 0.09, 0.36, x, SPRING - 0.02, ZB + 0.16, 0, 0, 0, { col: GREY(B, 1.4 * light(x, -3.6)) }); B.box('cut', 0.39, 0.07, 0.3, x, SPRING - 0.1, ZB + 0.14, 0, 0, 0, { col: GREY(B, 1.2 * light(x, -3.6)) }); B.box('stone', 0.46, 0.2, 0.36, x, 0.1, ZB + 0.16, 0, 0, 0, { col: GREY(B, light(x, -3.6)) }); if (fine) B.box('gold', 0.465, 0.014, 0.365, x, SPRING - 0.065, ZB + 0.16); yield; }
  }

  // ---- gold: single coins, struck and bevelled, laid as they fell. list [[x, y, z, nx, nz (how the heap slopes there), silver]]
  const coinGeo = (T, seg) => new T.LatheGeometry([[1, -0.0029], [1, 0.0012], [0.9, 0.0029], [0.82, 0.0012], [0, 0.0012]].map((p) => new T.Vector2(p[0] ? p[0] * 0.023 : 0.0002, p[1])), seg || 10);
  function goldMat(T, P0, o) { const s = P0.mats.steel.m; return new T.MeshStandardMaterial(Object.assign({ color: 0xffffff, metalness: 1, roughness: 0.3, envMap: s.envMap, envMapIntensity: 1.55 }, o)); }
  function coinsOf(T, P0, list, R) {
    const g = coinGeo(T), im = new T.InstancedMesh(g, goldMat(T, P0), list.length), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1), c = new T.Color();
    list.forEach((p, i) => { const s = 0.9 + R() * 0.25; e.set(p[4] + (R() - 0.5) * (p[6] || 0), R() * 6.28, -p[3] + (R() - 0.5) * (p[6] || 0), 'XZY'); im.setMatrixAt(i, M.compose(v.set(p[0], p[1], p[2]), q.setFromEuler(e), one.set(s, 1, s))); const k = (0.55 + 0.5 * R()) * (p[7] || 1), w = R(); if (p[5]) c.setRGB(0.74 * k, 0.75 * k, 0.76 * k); else c.setRGB(0.95 * k, (0.6 + 0.09 * w) * k, (0.2 + 0.09 * w) * k); im.setColorAt(i, c); });
    im.computeBoundingSphere(); im.name = 'vault:coins'; return im;
  }
  // things of real gold and silver (the kit's gold is gilding: paler): fn(B) with the surfaces 'rich' and 'silver'
  function treasure(r, key, fn, o) { r.obj(key, ({ T, P: P0 }) => { const M = Object.create(P0.mats); M.rich = { m: goldMat(T, P0, { color: 0xf0a63a, vertexColors: true, roughness: 0.27, envMapIntensity: 1.2 }), s: [1, 1] }; M.bar = { m: goldMat(T, P0, { color: 0xa8661a, vertexColors: true, roughness: 0.62, envMapIntensity: 0.8 }), s: [1, 1] }; M.barsilver = { m: goldMat(T, P0, { color: 0x707378, vertexColors: true, roughness: 0.62, envMapIntensity: 0.8 }), s: [1, 1] }; M.silver = { m: goldMat(T, P0, { color: 0xb4b6ba, vertexColors: true, roughness: 0.3, envMapIntensity: 1.1 }), s: [1, 1] }; const B = window.AFKJoinery.maker(T, P0.S, M, key.length * 131 + 7); fn(B); return B.done(); }, o); }
  const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  // a heap: rx by rz wide, h high, its back against the wall when flat
  function heapH(q, a, h) { return h * Math.max(0, 1 - Math.pow(q, 1.6)) * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7)); }
  function heap(r, key, x, z, rx, rz, h, n, o) {
    o = o || {}; r.obj(key + ':' + [rx, rz, h, n].map((v) => +v.toFixed(2)).join(), ({ T, P: P0 }) => {
      const G = new T.Group(), R = rng(n * 31 + 7), pos = [], idx = [], S = 30, C = 9; for (let i = 0; i <= C; i++) for (let j = 0; j <= S; j++) { const q = i / C, a = j / S * 2 * PI; pos.push(Math.cos(a) * q * rx, (o.y || 0) + heapH(q, a, h) - 0.012, Math.sin(a) * q * rz); }
      for (let i = 0; i < C; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const base = new T.Mesh(g, goldMat(T, P0, { color: 0x241304, roughness: 0.8, envMapIntensity: 0.4 })); G.add(base);
      const L = []; for (let i = 0; i < n; i++) { const out = i < n * 0.09, q = out ? 1 + Math.pow(R(), 1.6) * 0.45 : Math.sqrt(R()), a = i % 4 ? R() * PI : R() * 6.28, H0 = out ? 0 : heapH(q, a, h), d = 0.03, sl = out ? 0 : (heapH(q + d, a, h) - heapH(Math.max(0, q - d), a, h)) / (2 * d), nx = -sl / rx * Math.cos(a), nz = -sl / rz * Math.sin(a), zz = Math.sin(a) * q * rz; if (o.back != null && z + zz < o.back) continue; L.push([Math.cos(a) * q * rx, (o.y || 0) + H0 + 0.004 + R() * 0.012, zz, Math.atan(nx), Math.atan(nz), R() < (o.silver == null ? 0.1 : o.silver), out ? 0.05 : 0.75]); }
      G.add(coinsOf(T, P0, L, R)); G.position.set(x, 0, z); return G; });
  }
  // straight piles of coins, on a table: [[x, z, how many, silver]]
  function piles(r, key, y, list, loose) { r.obj(key, ({ T, P: P0 }) => { const R = rng(91), L = []; for (const [x, z, n, s] of list) for (let i = 0; i < n; i++) L.push([x + (R() - 0.5) * 0.004, y + 0.003 + i * 0.0056, z + (R() - 0.5) * 0.004, 0, 0, s, 0.01, 1.15]); for (const [x, z, w, n] of loose || []) for (let i = 0; i < n; i++) L.push([x + (R() - 0.5) * w, y + 0.003 + (i % 3) * 0.003, z + (R() - 0.5) * w * 0.7, 0, 0, R() < 0.2, i % 3 ? 0.25 : 0.02, 1.1]); return coinsOf(T, P0, L, R); }); }

  // ---- iron and oak
  const rivets = (B, L, m, s) => { for (const p of L) B.sph(m || 'iron', s || 0.012, p[0], p[1], p[2], [1, 1, 0.55], { seg: 8 }); };
  // a strongbox: oak in iron bands, a lock plate, handles; lid: how far it is open (rad)
  function box(B, x, y, z, w, h, d, ry, lid, m) {
    B.at(x, y, z, ry || 0, () => {
      const bh = h * 0.68, lh = h - bh, wood = m || 'dark', band = (yy, hh, D, zc) => { for (const s of [-1, 0, 1]) { const X = s * w * 0.36; B.box('iron', 0.055, hh, 0.012, X, yy, zc + D / 2 + 0.005); rivets(B, [[X, yy - hh * 0.32, zc + D / 2 + 0.012], [X, yy + hh * 0.32, zc + D / 2 + 0.012]]); } for (const s of [-1, 1]) B.box('iron', 0.012, hh, 0.06, s * (w / 2 + 0.005), yy, zc + D * 0.3); };
      if (lid) { for (const s of [-1, 1]) { B.box(wood, 0.028, bh, d, s * (w / 2 - 0.014), bh / 2, 0); B.box(wood, w, bh, 0.028, 0, bh / 2, s * (d / 2 - 0.014)); } B.box('soot', w - 0.05, 0.02, d - 0.05, 0, bh * 0.35, 0); } else B.box(wood, w, bh, d, 0, bh / 2, 0);
      band(bh / 2, bh, d, 0); B.box('iron', w + 0.02, 0.03, d + 0.02, 0, 0.02, 0); for (const s of [-1, 1]) { B.box('iron', w + 0.016, 0.025, 0.014, 0, bh - 0.013, s * (d / 2 + 0.003)); B.tor('iron', 0.045, 0.008, s * (w / 2 + 0.024), bh * 0.62, 0, 0, PI / 2, 0, PI, { rz: PI }); }
      B.tilt(0, bh, -d / 2, -(lid || 0), 0, 0, () => { B.box(wood, w, lh * 0.7, d, 0, lh * 0.35, d / 2); B.box(wood, w - 0.05, lh * 0.3, d - 0.06, 0, lh * 0.82, d / 2); B.box('iron', w + 0.016, 0.022, d + 0.016, 0, 0.012, d / 2); for (const s of [-1, 0, 1]) { B.box('iron', 0.055, 0.01, d - 0.05, s * w * 0.36, lh * 0.975, d / 2); B.box('iron', 0.055, lh * 0.72, 0.012, s * w * 0.36, lh * 0.35, d + 0.005); } B.box('brass', 0.045, 0.1, 0.016, 0, 0.0, d + 0.02); });
      B.box('brass', 0.11, 0.13, 0.014, 0, bh * 0.62, d / 2 + 0.016); B.cyl('soot', 0.012, 0.012, 0.004, 0, bh * 0.62, d / 2 + 0.0245, PI / 2); B.box('soot', 0.009, 0.034, 0.003, 0, bh * 0.62 - 0.02, d / 2 + 0.0245);
    });
  }
  // a bar, cast: its top smaller than its foot
  let BAR = null; const bar = (T) => { if (BAR) return BAR; const g = new T.CylinderGeometry(0.048, 0.066, 0.055, 4, 1); g.rotateY(PI / 4); g.scale(1, 1, 2.5); BAR = g.toNonIndexed(); BAR.computeVertexNormals(); return BAR; };
  function bars(B, x, y, z, n, m, ry) { B.at(x, y, z, ry || 0, () => { let i = 0; for (let row = 0; i < n; row++) for (let k = 0; k < 3 && i < n; k++, i++) { const a = (k - 1) * 0.108, q = row % 2, j = (B.R() - 0.5) * 0.05, c = 0.85 + B.R() * 0.3; B.geo(m, bar(B.T), q ? j * 0.3 : a, 0.028 + row * 0.056, q ? a : j * 0.3, 0, (q ? PI / 2 : 0) + j, 0, null, { box: true, col: [c, c, c] }); B.box(m, 0.03, 0.002, 0.03, q ? 0 : a, 0.0565 + row * 0.056, q ? a : 0, 0, PI / 4, 0, { col: [0.45, 0.42, 0.4] }); } }); }

  // ---- the door: its frame of cut stone, and at level 5 the leaf swung open, with what is behind
  function leaf(B, open) {   // hinge at x 0, the leaf to +x, its outer face +z
    const w = DW, h = DH, t = 0.17; B.box('iron', w, h, t, w / 2, h / 2, 0, 0, 0, 0, { col: [0.5, 0.5, 0.53] }); B.box('steel', w - 0.1, h - 0.1, 0.02, w / 2, h / 2, -t / 2 - 0.008, 0, 0, 0, { col: [0.5, 0.5, 0.53] });
    for (const y of [0.12, 0.72, 1.32, h - 0.12]) { B.box('iron', w, 0.12, 0.03, w / 2, y, t / 2 + 0.012, 0, 0, 0, { col: [0.8, 0.8, 0.84] }); rivets(B, [0.1, 0.34, 0.58, 0.82, 1.06].map((x) => [x, y, t / 2 + 0.03]), 'steel', 0.017); } for (const x of [0.06, w - 0.06]) B.box('iron', 0.12, h, 0.028, x, h / 2, t / 2 + 0.01, 0, 0, 0, { col: [0.8, 0.8, 0.84] });
    B.tor('brass', 0.19, 0.018, w * 0.52, 1.03, t / 2 + 0.11, 0, 0, 0, null, { seg: 30 }); for (let i = 0; i < 4; i++) B.cyl('brass', 0.011, 0.011, 0.46, w * 0.52, 1.03, t / 2 + 0.11, 0, 0, i * PI / 4); for (let i = 0; i < 8; i++) B.sph('brass', 0.02, w * 0.52 + Math.cos(i * PI / 4) * 0.235, 1.03 + Math.sin(i * PI / 4) * 0.235, t / 2 + 0.11, null, { seg: 9 }); B.lathe('brass', [[0, 0.16], [0.05, 0.15], [0.055, 0.1], [0.03, 0.08], [0.03, 0], [0, 0]], w * 0.52, 1.03, t / 2, 20, PI / 2);
    for (let i = 0; i < 5; i++) B.cyl('steel', 0.026, 0.026, 0.16, w + 0.05, 0.25 + i * 0.375, 0, 0, 0, PI / 2); for (const y of [0.4, 1.6]) { B.cyl('iron', 0.05, 0.05, 0.3, -0.01, y, 0.03); B.box('steel', 0.5, 0.07, 0.02, 0.3, y, -t / 2 - 0.02, 0, 0, 0, { col: [0.8, 0.8, 0.84] }); } for (let i = 0; i < 3; i++) B.cyl('steel', 0.018, 0.018, w - 0.2, w / 2, 0.7 + i * 0.3, -t / 2 - 0.035, 0, 0, PI / 2);
    if (!open) return; const z = -t / 2 - 0.03; for (const y of [0.09, h - 0.09]) { B.box('iron', w, 0.16, 0.05, w / 2, y, z, 0, 0, 0, { col: [0.8, 0.8, 0.84] }); rivets(B, [0.1, 0.34, 0.58, 0.82, 1.06].map((x) => [x, y, z - 0.027]), 'steel', 0.016); } for (const x of [0.07, w - 0.07]) { B.box('iron', 0.14, h, 0.05, x, h / 2, z, 0, 0, 0, { col: [0.8, 0.8, 0.84] }); rivets(B, [0.4, 0.8, 1.2, 1.6].map((y) => [x, y, z - 0.027]), 'steel', 0.016); }
    B.tor('brass', 0.2, 0.024, w / 2, 1.0, z - 0.06, 0, 0, 0, null, { seg: 34 }); B.tor('steel', 0.27, 0.012, w / 2, 1.0, z - 0.012, 0, 0, 0, null, { seg: 34 }); for (let i = 0; i < 3; i++) B.cyl('brass', 0.013, 0.013, 0.4, w / 2, 1.0, z - 0.06, 0, 0, i * PI / 3); B.sph('brass', 0.045, w / 2, 1.0, z - 0.07, null, { seg: 16 }); for (const q of [0.25, 0.625, 1.0, 1.375, 1.75]) B.box('steel', 0.3, 0.05, 0.03, w - 0.24, q, z - 0.02, 0, 0, 0, { col: [0.9, 0.9, 0.95] });
  }
  function frame(B) { const w = DW / 2, z = ZB + 0.12; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) B.box('cut', i % 2 ? 0.26 : 0.34, 0.41, 0.3, DX + s * (w + (i % 2 ? 0.13 : 0.17)), 0.208 + i * 0.414, z, 0, 0, 0, { col: [1.35, 1.3, 1.22].map((v) => v * (0.92 + B.R() * 0.14)) }); for (let i = 0; i < 5; i++) B.box('cut', 0.37, 0.34, 0.34, DX + (i - 2) * 0.376, DH + 0.24, z + 0.02, 0, 0, 0, { col: [1.4, 1.35, 1.26].map((v) => v * (0.92 + B.R() * 0.14)) }); B.box('brass', 0.16, 0.16, 0.02, DX, DH + 0.24, z + 0.195, 0, 0, PI / 4, { col: [0.7, 0.62, 0.5] }); }
  function treasury(B, rich) {
    const a = DX - 1.15, b = DX + 1.15, zb = ZB - 1.6, z0 = ZB - 0.02; B.face('stone', { to: '+z', a0: a, a1: b, b0: 0, b1: 2.5, at: zb }); B.face('stone', { to: '+x', a0: zb, a1: z0, b0: 0, b1: 2.5, at: a }); B.face('stone', { to: '-x', a0: zb, a1: z0, b0: 0, b1: 2.5, at: b }); B.face('slate', { to: '+y', a0: a, a1: b, b0: zb, b1: z0 + 0.2, at: 0.004 }); B.face('stone', { to: '-y', a0: a, a1: b, b0: zb, b1: z0, at: 2.4, ao: () => 0.5 });
    for (const y of [0.62, 1.16, 1.7]) { B.box('dark', 2.2, 0.045, 0.42, DX, y, zb + 0.23); for (const s of [-1, 0, 1]) B.box('dark', 0.06, 0.54, 0.4, DX + s * 1.05, y - 0.27, zb + 0.22); }
    box(B, DX - 0.36, 1.185, zb + 0.25, 0.4, 0.3, 0.27);
  }
  function hoard(B, rich) { const zb = ZB - 1.6; bars(B, DX - 0.36, 0.645, zb + 0.25, 9 + rich, 'bar'); bars(B, DX + 0.1, 0.645, zb + 0.25, 9 + rich, 'bar', 0.05); bars(B, DX + 0.52, 0.645, zb + 0.25, 9, 'barsilver'); for (const [x, m] of [[0.03, 'rich'], [0.24, 'rich'], [0.45, 'silver']]) cup(B, DX + x, 1.183, zb + 0.28, m, 1.2); dish(B, DX - 0.3, 1.9, zb + 0.16, 0.18, 'rich'); dish(B, DX + 0.18, 1.88, zb + 0.16, 0.16, 'silver');
  }
  const cup = (B, x, y, z, m, s) => { s = s || 1; B.lathe(m, [[0, 0], [0.04, 0.002], [0.036, 0.01], [0.011, 0.028], [0.016, 0.05], [0.01, 0.07], [0.036, 0.095], [0.046, 0.16], [0.041, 0.16], [0.03, 0.105], [0, 0.09]].map((p) => [p[0] * s, p[1] * s]), x, y, z, 22); };
  const dish = (B, x, y, z, R, m) => B.lathe(m, [[0, 0], [R * 0.55, 0], [R * 0.62, 0.012], [R * 0.95, 0.02], [R, 0.028], [R * 0.96, 0.03], [R * 0.6, 0.02], [0, 0.012]], x, y, z, 32, 1.35);
  // ---- gems, cut: a table, a crown, a point
  const GEMS = [[0.55, 0.02, 0.05], [0.02, 0.3, 0.12], [0.04, 0.09, 0.6], [0.6, 0.28, 0.02], [0.3, 0.05, 0.5], [0.6, 0.72, 0.8]], ESS = [[0.95, 0.3, 0.06], [0.1, 0.6, 1.0], [0.3, 0.95, 0.35], [0.7, 0.25, 1.0], [1, 0.85, 0.45]];
  function gem(B, x, y, z, s, c, rx) { const g = new B.T.LatheGeometry([[0, -0.8], [1, 0], [0.98, 0.1], [0.62, 0.42], [0, 0.42]].map((p) => new B.T.Vector2(Math.max(0.001, p[0] * s), p[1] * s)), 8).toNonIndexed(); g.computeVertexNormals(); B.geo('potion', g, x, y, z, rx == null ? 0.9 : rx, B.R() * 3, 0.2, null, { col: c.map((v) => v * (0.8 + B.R() * 0.5)) }); }

  // a short hero counts standing on a chest (house3d.js puts it there), as high as his hands need (of a man's height: Halfling, Gnome, Dwarf)
  const SIZE = { halfling: 0.68, gnome: 0.62, dwarf: 0.79 }, lift = (d) => SIZE[d.people] ? Math.round((1 - SIZE[d.people]) * 86) / 100 : 0;

  const light = (x, z) => 0.36 + 0.44 * bell(x, DX, 1.9) * bell(z, -2.6, 2.4) + 0.42 * bell(x, TX, 2.0) * bell(z, -2.4, 2.4) + 0.32 * bell(x, 0.1, 1.6) * bell(z, -2.6, 2);
  H.room('vault', {
    wing: 'stone', size: { x0: X0, x1: X1, zb: ZB, h: TOP }, middle: 2.6,
    step: (lv) => [0, 1, 2, 2, 3, 3][lv],
    shell: (lv) => ({ floor: ['flags', 'flags', 'slabs', 'slabs', 'slabs', 'chequer'][lv], dado: null, win: [], posts: P, light }),
    walls(r, lv, d, step) {
      if (lv < 5) r.shell(step); else { r.shell(step, { win: [[DX, DH / 2, DW, DH]] }); for (const k of Object.keys(r.L)) if (/^shell:(window|land|sun)0/.test(k)) delete r.L[k]; r.make('shell:treasury', (B) => { frame(B); treasury(B, d.rich); }, { shell: true }); }
      if (lv) r.make('shell:arches' + (lv > 3), (B) => arches(B, lv > 3), { shell: true });
    },
    level(r, lv, d) {
      const g = Math.max(0, Math.min(6, d.rich | 0)), k = 0.25 + 0.75 * g / 6, [ca, cb] = KIT.cloth(d);
      // ---- the door
      if (lv < 5) { r.prop('door', 'vault_door', DX, 0, ZB + 0.04, 0, { none: (B) => { B.box('stone', 1.75, 2.35, 0.16, 0, 1.17, 0.08); B.at(-DW / 2, 0, 0.2, 0, () => leaf(B)); } }); r.shade('door', DX, ZB + 0.5, 2.0, 0.6); }
      else { r.make('dooropen', (B) => { B.at(DX - DW / 2 - 0.02, 0.01, ZB + 0.3, -PI + 0.42, () => leaf(B, true)); }); r.lamp('treasury', DX, 1.9, ZB - 0.55, 0xffb860, 1.1, 3.6, 0.04); r.glow('treasury', DX, 1.0, ZB - 0.9, 1.7, 0xffb050, 0.16); treasure(r, 'hoard:' + g, (B) => hoard(B, g)); heap(r, 'inner', DX + 0.1, ZB - 0.75, 0.75, 0.55, 0.16 + 0.34 * k, Math.round(500 + 800 * k), { silver: 0.04 }); }
      // ---- the counting table: scales, ledger, coins as many as there are
      r.make('table:' + (lv > 2), (B) => { B.table(TX, TZ, 2.25, 0.82, TH, lv > 2 ? 'turned' : 'square', lv > 2 ? 'dark' : 'old'); if (lv > 2) { B.box('green', 1.95, 0.006, 0.6, TX, TH + 0.002, TZ); for (const s of [-1, 1]) B.box('brass', 1.97, 0.008, 0.012, TX, TH + 0.003, TZ + s * 0.305); } }); r.shade('table', TX, TZ, 2.4, 1.0);
      r.prop('scales', 'rl_scales', TX - 0.78, TH + 0.004, TZ - 0.08, 0.15, { scale: 0.82, none: (B) => B.jar(0, 0, 0, 0.08, 0.2, 'brass') }); r.make('ledger', (B) => { B.openbook(TX + 0.52, TH + 0.006, TZ + 0.1, 1.1, -0.1); B.bottle(TX + 0.86, TH + 0.004, TZ - 0.1, 0.028, 0.08, 'glazed'); B.tube('linen', [[TX + 0.86, TH + 0.07, TZ - 0.1], [TX + 0.9, TH + 0.2, TZ - 0.12], [TX + 0.97, TH + 0.3, TZ - 0.13]], 0.005, { n: 8 }); B.bookstack(TX + 0.94, TH + 0.004, TZ + 0.2, 2, 0.75); });
      const n = [2, 4, 6, 8, 11, 14, 18][g], pl = []; for (let i = 0; i < n; i++) pl.push([TX - 0.36 + (i % 6) * 0.075 + (Math.floor(i / 6) % 2) * 0.03, TZ + 0.24 - Math.floor(i / 6) * 0.075, 4 + (i * 7) % (5 + g * 2), i % 5 === 3]); piles(r, 'piles:' + g, TH + 0.004, pl, [[TX + 0.18, TZ + 0.24, 0.24, 7 + g * 5]]);
      r.stick('tc', TX + 0.24, TH + 0.004, TZ - 0.26, 0.14); r.lamp('tc', TX + 0.1, TH + 0.95, TZ + 0.35, 0xffb668, 1.1, 4.5, 0.06);
      r.hanging('lan', 3.72, 2.42, -2.7, lv > 1 ? 1.9 : 1.6);
      // ---- 1: what every vault begins with
      const fx = lv > 4 ? 3.55 : 0.9, fz = lv > 4 ? -3.55 : -3.35; r.make('first' + (lv > 4 ? 'b' : ''), (B) => { box(B, fx, 0, fz, 0.82, 0.56, 0.5, 0.12, 1.85); }); r.shade('first', fx, fz, 1.0, 0.7); heap(r, 'firstgold', fx, fz + 0.02, 0.33, 0.17, 0.05 + 0.1 * k, Math.round(70 + 90 * k), { y: 0.24, silver: 0.3 });
      r.make('sacks', (B) => { B.barrel(6.72, 0, ZB + 0.42, 0.26, 0.7); B.sack(6.18, 0, ZB + 0.42, 0.2, 0.44, { m: 'sacking' }); }); r.shade('sacks', 6.45, ZB + 0.42, 1.1, 0.6);
      // (the left bay: stores until the grille comes; over the chests the keys, at last the banner)
      if (lv < 3) { r.make('bay:' + lv, (B) => { B.barrel(-4.35, 0, ZB + 0.45, 0.28, 0.74); B.barrel(-3.72, 0, ZB + 0.42, 0.25, 0.66, { m: 'old' }); B.crate(-2.85, 0, ZB + 0.46, 0.8, 0.52, 0.55, 0.05, 'old'); if (lv > 1) { box(B, -2.86, 0.53, ZB + 0.45, 0.62, 0.42, 0.4, -0.06); B.sack(-3.35, 0, ZB + 0.95, 0.2, 0.46, { m: 'sacking' }); } }); r.shade('bay', -3.6, ZB + 0.45, 2.4, 0.7); }
      r.make('keys', (B) => { const x = -0.95, y = 1.72, z = ZB + 0.05; B.box('dark', 0.95, 0.3, 0.035, x, y, z); B.box('oak', 1.0, 0.04, 0.05, x, y + 0.16, z); for (let i = 0; i < 6; i++) { const X = x - 0.38 + i * 0.152, m = i % 3 === 1 ? 'brass' : 'iron', l = 0.17 + 0.04 * (i % 2); B.cyl('iron', 0.006, 0.006, 0.05, X, y + 0.09, z + 0.03, PI / 2); B.tor(m, 0.03, 0.007, X, y + 0.06, z + 0.045); B.cyl(m, 0.0075, 0.0075, l, X, y + 0.03 - l / 2, z + 0.045); B.box(m, 0.036, 0.03, 0.007, X + 0.018, y + 0.05 - l, z + 0.045); } });
      if (lv === 5) r.make('banner:' + ca, (B) => KIT.banner(B, 0.1, 2.3, ZB + 0.03, 0.78, 1.05, ca, cb));
      if (lv === 1) { r.make('bare', (B) => { B.crate(-0.45, 0, -3.65, 0.7, 0.46, 0.5, -0.08, 'old'); B.crate(-0.4, 0.47, -3.67, 0.46, 0.34, 0.4, 0.15, 'old'); B.box('old', 1.9, 0.045, 0.3, GX, 1.45, ZB + 0.17); for (const s of [-0.7, 0.7]) B.box('old', 0.06, 0.24, 0.24, GX + s, 1.32, ZB + 0.14); B.jar(GX - 0.6, 1.47, ZB + 0.17, 0.08, 0.2, 'clay', 'cloth'); B.bookstack(GX - 0.1, 1.47, ZB + 0.17, 3, 0.8); B.scrolls(GX + 0.5, 1.47, ZB + 0.17, 5, 0.25, 0.026); }); r.shade('bare', -0.45, -3.65, 0.9, 0.6); r.hanging('lan2', -0.8, 2.4, -2.9, 0.9); return; }
      // ---- 2: chest, heap, deeds
      r.prop('chest', 'coin_chest', -0.25, 0, -3.05, 0.28, { scale: 1.12, none: (B) => box(B, 0, 0, 0, 0.8, 0.6, 0.55, 0, 1.2) }); r.shade('chest', -0.25, -3.05, 1.0, 1.0); r.hanging('lan2', -0.85, 2.4, -2.75, 1.7);
      const S = 0.45 + 0.55 * k * [0, 0, 0.6, 0.75, 0.9, 1][lv]; heap(r, 'heap', 0.32, -3.05, 0.72 * S + 0.1, 0.56 * S + 0.06, [0, 0, 0.22, 0.32, 0.42, 0.52][lv] * k + 0.05, Math.round((420 + lv * 260) * k + 120), { back: -3.95 }); r.shade('heap', 0.3, -3.05, 1.6, 1.2);
      r.make('deeds', (B) => { const w = 0.92, x = 6.42, y0 = 1.14, h = 0.8; B.box('dark', w, h, 0.03, x, y0 + h / 2, ZB + 0.03); for (let i = 0; i <= 5; i++) B.box('oak', 0.022, h, 0.26, x - w / 2 + i * w / 5, y0 + h / 2, ZB + 0.16); for (let j = 0; j <= 4; j++) B.box('oak', w + 0.02, 0.022, 0.26, x, y0 + j * h / 4, ZB + 0.16); B.box('oak', w + 0.1, 0.05, 0.32, x, y0 + h + 0.03, ZB + 0.18); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i * 3 + j * 5) % 7) { const q = 1 + (i + j) % 3; for (let a = 0; a < q; a++) { B.cyl('paper', 0.026, 0.026, 0.24, x - w / 2 + (i + 0.5) * w / 5 + (a - (q - 1) / 2) * 0.05, y0 + j * h / 4 + 0.04 + (a === 1 && q === 3 ? 0.04 : 0), ZB + 0.18, PI / 2, 0, 0, { seg: 12 }); } if ((i + j) % 2) B.sph('wine', 0.012, x - w / 2 + (i + 0.5) * w / 5, y0 + j * h / 4 + 0.05, ZB + 0.305, [1, 1, 0.5], { seg: 8 }); } });
      if (lv < 4) r.make('shelf2', (B) => { for (const y of [1.2, 1.68]) { B.box('oak', 1.5, 0.045, 0.32, 5.0, y, ZB + 0.18); for (const s of [-0.62, 0.62]) B.box('oak', 0.05, 0.2, 0.24, 5.0 + s, y - 0.12, ZB + 0.14); } box(B, 4.55, 1.223, ZB + 0.19, 0.38, 0.26, 0.25); box(B, 5.05, 1.223, ZB + 0.19, 0.34, 0.22, 0.24, 0.1); B.bookstack(5.52, 1.223, ZB + 0.19, 4, 0.9); B.books(4.4, 1.703, ZB + 0.05, 0.75, 0.26, 0.2); cup(B, 5.4, 1.703, ZB + 0.2, 'brass'); });
      r.make('purses' + (lv > 4), (B) => { for (const [x, z, s] of lv > 4 ? [[1.3, -2.95, 0.17], [1.52, -2.7, 0.13]] : [[1.42, -3.62, 0.17], [1.36, -3.2, 0.14]]) { B.sack(x, 0, z, s, s * 2.1, { m: 'leather' }); } }); r.shade('purses', 1.4, lv > 4 ? -2.85 : -3.45, 0.5, 0.8);
      // ---- 3: bars, the grille
      if (lv >= 3) {
        const nb = 9 + Math.round(12 * k); r.make('bars:' + nb, (B) => { B.box('old', 1.0, 0.06, 0.6, 4.55, 0.13, ZB + 0.52); for (const s of [-0.38, 0, 0.38]) B.box('old', 0.09, 0.1, 0.56, 4.55 + s, 0.05, ZB + 0.52); }); treasure(r, 'bullion:' + nb, (B) => { bars(B, 4.32, 0.16, ZB + 0.52, nb, 'bar'); bars(B, 4.78, 0.16, ZB + 0.52, Math.round(nb * 0.8), 'barsilver', 0.04); }); r.shade('bars', 4.55, ZB + 0.52, 1.2, 0.7);
        r.make('grille', (B) => { const a = X0 + 0.1, b = P[0] - 0.08, z = -2.95; for (let x = a; x <= b + 0.01; x += (b - a) / 22) B.cyl('iron', 0.013, 0.013, 2.3, x, 1.17, z, 0, 0, 0, { seg: 8 }); for (const y of [0.05, 0.85, 1.55, 2.3]) B.box('iron', b - a, 0.05, 0.026, (a + b) / 2, y, z); for (const x of [-3.0, -2.12]) B.box('iron', 0.055, 2.3, 0.045, x, 1.17, z); B.box('brass', 0.12, 0.17, 0.04, -2.94, 1.12, z + 0.03); B.box('soot', 0.012, 0.04, 0.004, -2.94, 1.1, z + 0.052); for (const y of [0.5, 1.8]) B.cyl('iron', 0.03, 0.03, 0.14, -2.1, y, z + 0.02); for (let i = 0; i < 22; i++) if (i % 2) B.lathe('iron', [[0, 0.11], [0.02, 0.02], [0.012, 0], [0, 0]], a + i * (b - a) / 22, 2.32, z, 8); for (let i = 1; i < 11; i++) B.cyl('iron', 0.013, 0.013, 2.3, b, 1.17, z - i * 0.112, 0, 0, 0, { seg: 8 }); for (const y of [0.05, 0.85, 1.55, 2.3]) B.box('iron', 0.026, 0.05, 1.2, b, y, z - 0.6); });
        r.make('boxes', (B) => { box(B, -2.7, 0, -3.65, 0.85, 0.56, 0.52, 0.05); box(B, -2.68, 0.57, -3.67, 0.62, 0.42, 0.42, -0.06); box(B, -3.65, 0, -3.7, 0.9, 0.6, 0.55, -0.04); box(B, -3.72, 0.61, -3.7, 0.7, 0.46, 0.45, 0.08); box(B, -4.5, 0, -3.65, 0.66, 0.5, 0.5, 0.1); box(B, -3.68, 1.08, -3.72, 0.44, 0.3, 0.32, -0.1); }); r.shade('boxes', -3.55, -3.65, 2.9, 0.9); r.lamp('cage', -3.0, 1.9, -2.5, 0xffb060, 0.9, 4.5, 0.05);
        r.prop('chest2', 'coin_chest', -1.35, 0, -3.35, 0.55, { scale: 1.0, none: (B) => box(B, 0, 0, 0, 0.8, 0.6, 0.55, 0, 1.2) }); r.shade('chest2', -1.35, -3.35, 0.95, 0.95);
      }
      // ---- 4: gems and essences on their shelves; gold plate
      if (lv >= 4) {
        r.make('gems', (B) => { const x = 5.0, w = 1.72; B.box('dark', w, 1.3, 0.03, x, 1.62, ZB + 0.035); for (const s of [-1, 1]) B.box('dark', 0.05, 1.34, 0.32, x + s * w / 2, 1.62, ZB + 0.18); B.box('oak', w + 0.16, 0.07, 0.4, x, 2.3, ZB + 0.21); B.box('gold', w + 0.17, 0.014, 0.01, x, 2.29, ZB + 0.415);
          for (const y of [0.97, 1.4, 1.83]) { B.box('oak', w, 0.035, 0.32, x, y, ZB + 0.18); B.box('gold', w, 0.01, 0.006, x, y, ZB + 0.343); }
          for (let t = 0; t < 4; t++) { const X = x - 0.63 + t * 0.42; B.tilt(X, 1.44, ZB + 0.2, 0.5, 0, 0, () => { B.box('dark', 0.38, 0.03, 0.26, 0, 0, 0); B.box(t % 2 ? 'navy' : 'wine', 0.35, 0.012, 0.23, 0, 0.016, 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) gem(B, -0.126 + i * 0.084, 0.04, -0.05 + j * 0.1, 0.034 + 0.006 * ((i + j) % 2), GEMS[(t + (j ? 4 : 0)) % 6].map((v) => v * 0.36), 0.35); }); }
          for (let i = 0; i < 9; i++) { const X = x - 0.72 + i * 0.18; B.flask(X, 1.848, ZB + 0.2, 0.05 + 0.012 * (i % 2), 0.23 + 0.05 * ((i * 2) % 3), ESS[i % 5].map((v) => v * 0.42), i % 3 === 1 ? 'tall' : undefined); }
          box(B, x - 0.52, 0.99, ZB + 0.19, 0.42, 0.28, 0.26); box(B, x + 0.55, 0.99, ZB + 0.19, 0.4, 0.26, 0.26, 0.05, 1.5); for (let i = 0; i < 16; i++) gem(B, x + 0.55 + (B.R() - 0.5) * 0.3, 1.12 + B.R() * 0.04, ZB + 0.2 + (B.R() - 0.5) * 0.14, 0.027, GEMS[i % 6]); }); treasure(r, 'cups', (B) => { cup(B, 4.9, 0.99, ZB + 0.2, 'rich', 1.1); cup(B, 5.08, 0.99, ZB + 0.2, 'rich', 1.1); });
        for (let i = 0; i < 3; i++) r.glow('ess' + i, 4.5 + i * 0.5, 1.95, ZB + 0.32, 0.6, [0xff8a40, 0x60b0ff, 0x80ff90][i], 0.28); r.lamp('gems', 5.0, 2.0, ZB + 1.0, 0xffd0a0, 0.9, 3, 0.02);
        const hh = [0, 0, 0, 0, 0.42, 0.52][lv] * k + 0.05; treasure(r, 'plate:' + hh.toFixed(2), (B) => { dish(B, -0.28, hh * 0.55 + 0.16, -3.5, 0.24, 'rich'); dish(B, 0.72, hh * 0.35 + 0.2, -3.42, 0.2, 'silver'); B.tilt(0.52, hh * 0.45 + 0.02, -2.85, 0.5, 0.4, -0.6, () => cup(B, 0, 0, 0, 'rich', 1.35)); B.tilt(0.02, hh * 0.42, -2.78, 1.2, 0, 0.7, () => cup(B, 0, 0, 0, 'rich', 1.25)); for (const [x, z, y, i] of [[0.2, -2.75, 0.42, 0], [0.4, -2.72, 0.3, 1], [0.12, -2.95, 0.7, 2], [0.62, -2.9, 0.35, 4], [0.33, -2.88, 0.62, 5]]) gem(B, x, hh * y + 0.03, z, 0.04, GEMS[i]); });
        if (lv === 4) return;
        // ---- 5: the hoard of a great house
        treasure(r, 'crown:' + hh.toFixed(2), (B) => { B.tilt(0.32, hh + 0.02, -3.03, 0.22, 0, -0.12, () => { B.lathe('rich', [[0.118, 0], [0.13, 0.002], [0.126, 0.02], [0.128, 0.055], [0.134, 0.06], [0.122, 0.064], [0.118, 0]], 0, 0, 0, 40); for (let i = 0; i < 8; i++) { const a = i * PI / 4, c = Math.cos(a), s = Math.sin(a), q = i % 2; for (let j = 0; j < 5; j++) B.sph('rich', 0.017 - j * 0.002, c * (0.128 + j * 0.003), 0.07 + j * (q ? 0.012 : 0.022), s * (0.128 + j * 0.003), null, { seg: 9 }); B.sph('rich', 0.015, c * 0.143, 0.075 + (q ? 0.058 : 0.105), s * 0.143, null, { seg: 10 }); gem(B, c * 0.13, 0.034, s * 0.13, 0.017, GEMS[q ? 2 : 0], 1.4); } for (let i = 0; i < 2; i++) B.tor('rich', 0.125, 0.009, 0, 0.05, 0, 0, i * PI / 2, 0, PI, { seg: 24 }); B.sph('rich', 0.024, 0, 0.19, 0); B.sph('wine', 0.108, 0, 0.055, 0, [1, 0.8, 1], { seg: 20 }); }); });
        r.make('carpet:' + ca, (B) => { B.rug(TX, TZ + 0.05, 3.1, 1.9, 0, ca, 'brown', cb); B.rug(DX, -2.55, 1.15, 2.2, 0, 'wine', 'brown', 'ochre'); });
        r.make('ring', (B) => { const x = 2.45, y = 2.52, z = -2.35, q = 0.46; for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; B.tube('iron', [[x + Math.cos(a) * q, y, z + Math.sin(a) * q], [x, y + 0.42, z]], 0.006, { n: 2, seg: 5 }); } B.tor('brass', q, 0.018, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); B.tor('brass', q, 0.01, x, y - 0.05, z, PI / 2, 0, 0, null, { seg: 40 }); for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; B.lathe('brass', [[0, 0], [0.04, 0.01], [0.045, 0.02], [0.016, 0.02], [0, 0.03]], X, y + 0.012, Z, 12); B.cyl('wax', 0.0125, 0.0135, 0.09, X, y + 0.075, Z, 0, 0, 0, { seg: 9 }); B.lick(X, y + 0.122, Z, 1.1); } }); r.glow('ring', 2.45, 2.62, -2.35, 1.4, 0xffb868, 0.22); r.lamp('ring', 2.3, 2.2, -1.9, 0xffbe78, 1.9, 7, 0.03);
        r.make('throne:' + ca, (B) => { B.chair(TX + 0.05, TZ - 1.25, 0, { m: 'dark', w: 0.62, h: 1.1, cushion: ca }); });
      }
      if (g > 2) r.air('glint', (K) => { const U = KIT.U; K.drift({ n: 10, box: [-0.4 * U, 0.1 * U, -3.3 * U, 0.95 * U, 0.6 * U, -2.6 * U], vel: [0, 0.004, 0], sway: [0, 0, 0], swayF: 0.1, size: 0.022, col: 0xfff0c0, col2: 0xffd070, add: true, alpha: 0.9, tw: 5, twK: 1, ef: [0.3, 0.2, 0.3] }); });
    },
    view: () => ({ at: [3.05, 1.42, -2.6], from: [2.55, 2.15, 6.0], w: 6.7, h: 3.1, narrow: { at: [4.05, 1.3, -2.7], from: [3.6, 2.0, 6.0], w: 3.8, h: 2.9 } }),
    stand: (lv, d) => ({ lift: lift(d), x: TX - 0.08, z: TZ - 0.57, yaw: 0, home: 'count', via: [[3.95, -0.6], [3.95, -2.35]] }),
    aisle: -0.5,
    glimpse(B) { box(B, -0.2, 0, 0.35, 0.8, 0.56, 0.5, 0.1); box(B, -0.18, 0.57, 0.33, 0.56, 0.4, 0.4, -0.1); B.box('oak', 1.3, 0.04, 0.3, 0, 1.5, 0.18); for (let i = 0; i < 4; i++) { bars(B, -0.42 + i * 0.3, 1.52, 0.18, 3, i % 2 ? 'steel' : 'gold'); } }
  });
})();
