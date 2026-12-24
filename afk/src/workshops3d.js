/* ==========================================================================
 * DEPTHCRAWL AFK - workshops3d.js  (two of the trades' places: the joiner's shop and the tannery's workroom)
 * ==========================================================================
 * One classic script; it adds two regions to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afkWoodshop ('The Joiner's Shop', woodworking) and
 * .afkTannery ('The Tannery', leatherworking), made the way smithy3d.js makes the smithy. No rules. joinery3d.js, props3d.js and benchwork3d.js are
 * asked for when a place is BUILT, so they may load after this file.
 *
 *   AFKWorkshops.tick(trade, tier, stock, house)   each frame of a hero at either trade (work3d.js): the wood stacked, leaning and in the clamps, the
 *                                                  shavings and the timber under the saw take the colour of the wood of that tier (as trees3d.js
 *                                                  fells it); the hides on the frame and the beam that of the tier's leather (benchwork3d.js COL)
 *   AFKWorkshops.kit                               the frame of such a build, for places in other files (sanctum3d.js)
 *   AFKWorkshops.WOODSHOP, .TANNERY                the pieces of both shops, each on its own, for the workshop of the hero's house (house_workshop3d.js);
 *                                                  .stuffs(M) their surfaces on top of the house's, .home(M, trade, tier) their colours
 *   AFKWorkshops.info()                            (tests) { shop, tier }: the shop that stands, the tier it is dyed for
 *
 * The rooms, in metres (a man is 1.75; the group is scaled U; x to the right, +z toward us; the back wall at ZB). The points of contact are work3d's
 * (STATION): the timber is sawn at x 1.26, z 0.2, the hide cut at x 1.10, z 0.61, the hero left of them. All else stands behind z -1.
 * Lights: the four pooled ones (K.light), no more. Props: as in smithy3d.js, but the place does not wait long for a file that has not come.
 * Surfaces: only small ones are asked for (wood, plaster, leather), so that a cold page has the place as soon as it had the clearing before.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D; if (!SC) return;
  const U = 0.86 / 1.75, PI = Math.PI, ZB = -4.2, X0 = -7.0, X1 = 9.4, H = 3.0;
  const clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (x, lo) => lo + (1 - lo) * clamp(x), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const bell = (x, m, w) => Math.exp(-Math.pow((x - m) / w, 2));
  function tex(T, w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

  // ---- the tier's colour: fresh wood (birch .. worldroot, the colour of trees3d.js's chips), and leather (benchwork3d.js)
  const WOOD = ['#e2cbb0', '#e0c49a', '#dc9a62', '#7a5a44', '#7e3230', '#d2cdc0', '#7a7f8c', '#e6b05c', '#a88a80', '#51647e', '#a9c4c2', '#8a4636'];
  let LIVE = null, LAST = { woodworking: 1, leatherworking: 1 }, STOCKED = 0;
  function dye(me, tier) {
    if (!me || me.tier === tier) return; me.tier = tier;
    if (me.trade === 'woodworking') me.mats.forEach(([m, k, w]) => { m.color.set(WOOD[tier - 1]).multiplyScalar(k); if (w) { m.color.g *= 0.8; m.color.b *= 0.58; } });
    else { const c = window.AFKBenchWork ? window.AFKBenchWork.COL.leatherworking[tier - 1] : '#985022'; me.mats.forEach(([m, k]) => m.color.set(c).multiplyScalar(k)); }
  }
  // (a place that has been taken down is let go of)
  function live() { if (!LIVE) return null; let r = LIVE.g; while (r.parent) r = r.parent; if (r.isScene) { LIVE.up = true; return LIVE; } if (LIVE.up) LIVE = null; return LIVE; }
  function tick(trade, tier, stock, house) {
    if (!LAST[trade]) return; tier = Math.max(1, Math.min(12, tier | 0 || 1)); LAST[trade] = tier; const me = live(); if (me && me.trade === trade) dye(me, tier);
    // (the timber under the saw: in the shop the wood worked, in the hero's house as it is made)
    const t = house ? 0 : tier; if (!stock || (stock.userData.wood || 0) === t && STOCKED === t) return; stock.userData.wood = STOCKED = t;
    stock.traverse((m) => { if (Array.isArray(m.material)) m.material.forEach((q) => { if (!t) return q.color.setRGB(1, 1, 1); const c = q.color.set(WOOD[t - 1]), l = (v, b) => Math.pow(Math.pow(v, 2.2) / b, 0.75); c.setRGB(l(c.r, 0.765), l(c.g, 0.606), l(c.b, 0.443)); }); });   // (birch: as drawn)
  }

  // ---- parts both shops use
  // a rod whose thickness runs as r(0..1) along its curve, flattened by f; a bow's limb, a pole, a half log
  function taper(B, m, pts, r, f, o) {
    const T = B.T, c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], p[2]))), n = o && o.n || pts.length * 5, s = o && o.seg || 9, fr = c.computeFrenetFrames(n, false), P = [], UV = [], I = [], L = c.getLength(), v = new T.Vector3(), up = new T.Vector3(...(o && o.up || [0, 0, 1])), a = new T.Vector3(), b = new T.Vector3();
    for (let i = 0; i <= n; i++) { const t = i / n, q = c.getPointAt(t), k = r(t); a.copy(up).addScaledVector(fr.tangents[i], -up.dot(fr.tangents[i])).normalize(); b.crossVectors(fr.tangents[i], a); for (let j = 0; j <= s; j++) { const g = j / s * PI * 2; v.copy(q).addScaledVector(a, Math.cos(g) * k * (f || 1)).addScaledVector(b, Math.sin(g) * k); P.push(v.x, v.y, v.z); UV.push(j / s * 6.28 * k, t * L); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const k = i * (s + 1) + j; I.push(k, k + 1, k + s + 1, k + 1, k + s + 2, k + s + 1); }
    const e = (i, d) => { const k = P.length / 3, w = i * (s + 1), q = c.getPointAt(i / n); P.push(q.x, q.y, q.z); UV.push(0, 0); for (let j = 0; j <= s; j++) { P.push(P[(w + j) * 3], P[(w + j) * 3 + 1], P[(w + j) * 3 + 2]); UV.push(0.02 * Math.cos(j), 0.02 * Math.sin(j)); } for (let j = 0; j < s; j++) d ? I.push(k, k + 1 + j, k + 2 + j) : I.push(k, k + 2 + j, k + 1 + j); };
    e(0, 0); e(n, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); B.geo(m, g, 0, 0, 0, 0, 0, 0, null, o);
  }
  // a floor's board or a wall's: a flat length of wood in the room's own frame, shaded along it; its grain is its own
  function plank(B, m, x0, x1, z0, z1, y, ao, k) { const T = B.T, g = new T.PlaneGeometry(x1 - x0, z1 - z0, 1, Math.max(1, Math.round((z1 - z0) / 0.4))).rotateX(-PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); B.geo(m, g, 0, 0, 0, 0, 0, 0, null, { box: true, grain: 2, ao, col: [k, k, k] }); }
  // soft shade where things stand on the floor, all in one mesh: [x, z, w, d]
  function shade(T, list, name) {
    const c = tex(T, 64, 64, (x) => { const d = x.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const e = (v) => sm(0, 0.36, 0.5 - Math.abs((v + 0.5) / 64 - 0.5)); d.data[(j * 64 + i) * 4 + 3] = 190 * e(i) * e(j); } x.putImageData(d, 0, 0); });
    const P = [], UV = [], I = []; list.forEach(([x, z, w, d], n) => { const k = n * 4; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(x + a * w * 0.62, 0.008 + n * 0.0004, z + b * d * 0.62); UV.push((a + 1) / 2, (b + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const me = new T.Mesh(g, new T.MeshBasicMaterial({ map: c, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); me.renderOrder = 1; me.name = name; return me;
  }
  // light falling in at a window (x, y: its middle, w x h) along d to the floor: a soft bright shape on the boards and a few sheets of lit dust in the air
  function sunbeam(T, x, y, w, h, d, col, k, name) {
    const g = new T.Group(), fall = (px, py) => { const t = py / -d[1]; return [px + d[0] * t, 0.012, ZB + 0.1 + d[2] * t]; }, quad = (p, uv, m) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv.flat(), 2)); q.setIndex([0, 1, 2, 0, 2, 3]); const me = new T.Mesh(q, m); me.renderOrder = 2; me.name = name; g.add(me); }, UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const mk = (map, a) => new T.MeshBasicMaterial({ map, color: new T.Color(col).multiplyScalar(a), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    const pool = tex(T, 128, 128, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128); c.filter = 'blur(4px)'; c.fillStyle = '#fff'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) c.fillRect(12 + i * 36, 14 + j * 52, 31, 46); });
    const air = tex(T, 64, 128, (c) => { const a = c.createImageData(64, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const u = i / 63, v = 1 - j / 127, e = 255 * sm(0, 0.3, u) * sm(1, 0.7, u) * sm(0, 0.35, v) * (0.25 + 0.75 * v); a.data.set([e, e, e, 255], (j * 64 + i) * 4); } c.putImageData(a, 0, 0); });
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2; quad([fall(l, t), fall(r, t), fall(r, b), fall(l, b)], UV, mk(pool, 0.5 * k)); const m = mk(air, 0.13 * k);
    for (let i = 0; i < 4; i++) { const yy = b + h * (i + 0.5) / 4, f = fall(l, yy), q = fall(r, yy); quad([f, q, [r, yy, ZB + 0.1], [l, yy, ZB + 0.1]], UV, m); }
    return g;
  }
  // the props: q { p: [name, x, y, z, turn, scale], file } goes in once its file is unpacked, its shaders linked and its pictures on the card; true when done with
  function enter(K, q) {
    const A = window.AFKPics, v = K.view; if (q.done) return true;
    if (q.file === undefined) return false; if (!q.file || !v.R || !v.cam) return (q.done = true);
    if (!q.g) {
      const p = q.p, g = q.g = q.file; g.position.set(p[1] * U, p[2] * U, p[3] * U); g.rotation.y = p[4]; g.scale.setScalar(p[5] * U); q.mats = []; q.tex = [];
      g.traverse((m) => { if (m.material && !q.mats.includes(m.material)) { q.mats.push(m.material); for (const k of ['map', 'normalMap', 'roughnessMap']) if (m.material[k]) q.tex.push(m.material[k]); } });
      try { v.R.compile(g, v.cam, v.scene); } catch (e) { /* when it is drawn */ } q.t0 = performance.now(); return false;
    }
    if (A && !(A.linked(v.R, q.mats) || performance.now() - q.t0 > 4000)) return false;
    if (A && !A.send(v.R, q.tex)) return false;
    K.add(q.g, { cast: true, scale: q.p[5] * U }); q.g.updateMatrixWorld(true); return (q.done = true);
  }
  // the frame of a shop's build: want(props), the surfaces, the parts, last the props that have come (a file the page did not have yet is waited for no longer than `ms`; it comes in by itself later)
  function calls(list) { const A = window.AFKProps, Q = []; if (A) for (const p of list) { const q = { p, file: undefined, had: A.state(p[0]) }; Q.push(q); A.load(p[0]).then((g) => { q.file = g; }, () => { q.file = null; }); } return Q; }
  function* settle(K, Q, t0, ms) {
    while (performance.now() - t0 < ms || Q.some((q) => q.had && !q.done)) { if (Q.map((q) => enter(K, q)).every(Boolean)) break; if (performance.now() - t0 > 6000) break; yield 'wait'; }
    if (!Q.every((q) => q.done)) K.anim(() => { const q = Q.find((q) => !q.done && q.file !== undefined); if (q) enter(K, q); });
  }
  function* surfaces(K, only, tint) {
    const J = window.AFKJoinery, M = yield* J.mats(K, only); for (const k in tint) M[k].m.color.setRGB(...tint[k]);
    // (straw and cord: the wood's own grain drawn small; joinery3d.js's is of the boards, a dear picture for a thing so thin)
    M.straw = { m: M.oak.m.clone(), s: [0.12, 0.6] }; M.straw.m.color.setRGB(1.25, 1.05, 0.66); M.straw.m.name = 'straw';
    // (iron and steel in the leather's fine grain: no picture of their own to be made)
    const base = yield* K.surface('houseLeather', { rep: [1, 1], vc: true, env: 0.9, ns: 0.35 }); base.map.dispose(); base.aoMap.dispose(); base.map = null; base.aoMap = null; base.metalnessMap = null; base.roughnessMap = null; base.metalness = 0.82;
    const met = (n, c, r, e) => { const m = base.clone(); m.color.setRGB(...c); m.roughness = r; m.envMapIntensity = e; m.name = n; M[n] = { m, s: [0.25, 0.25] }; }; met('iron', [0.16, 0.155, 0.155], 0.62, 0.9); met('steel', [0.26, 0.265, 0.28], 0.5, 0.8); return M;
  }
  function* parts(K, M, shop, L) { const J = window.AFKJoinery; let n = 0; for (const [name, fn, still] of L) { const B = J.maker(K.T, K.S, M, 610 + 7 * n++ + shop.length); yield* fn(B); yield; const g = B.done(); g.name = shop + ':' + name; g.scale.setScalar(U); K.add(g, { cast: !still }); yield; } }
  // a window in the back wall: frame, sill, glazing bars, the picture of the outside behind it
  function windowFrame(B, wx, wy, ww, wh, m, nx, ny) {
    for (const s of [-1, 1]) { B.box(m, 0.11, wh + 0.22, 0.17, wx + s * (ww / 2 + 0.055), wy, ZB + 0.07); B.box(m, ww + 0.22, 0.11, 0.17, wx, wy + s * (wh / 2 + 0.055), ZB + 0.075); }
    B.box(m, ww + 0.38, 0.05, 0.28, wx, wy - wh / 2 - 0.09, ZB + 0.13); for (let i = 1; i < nx; i++) B.box(m, i * 2 === nx ? 0.06 : 0.032, wh, 0.045, wx - ww / 2 + ww * i / nx, wy, ZB + 0.06); for (let i = 1; i < ny; i++) B.box(m, ww, 0.03, 0.04, wx, wy - wh / 2 + wh * i / ny, ZB + 0.06);
  }
  const view = (T, x, y, w, h, draw, name) => { const me = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex(T, 256, 176, draw), fog: false })); me.position.set(x, y, ZB + 0.03); me.name = name; return me; };
  const hills = (x, w, h, L) => { for (const [c, y0, k, f] of L) { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 2) x.lineTo(i, h * (y0 - k * (0.5 + 0.3 * Math.sin(i * 0.031 + y0 * 40) + 0.2 * Math.sin(i * 0.11 + y0 * 9) + f * Math.abs(Math.sin(i * 0.47 + Math.sin(i * 0.2)))))); x.lineTo(w, h); x.fill(); } };
  const bracketLamp = (B, x, y, z) => { B.cyl('iron', 0.012, 0.012, z - ZB, x, y + 0.04, (z + ZB) / 2, PI / 2); B.lantern(x, y, z); };

  // ================================================================== the joiner's shop
  // (how much of the window's light and of the lamp's reaches a spot)
  const lightW = (x, z) => 0.62 + 0.45 * bell(x, 3.2, 3.2) * bell(z, -2.4, 2.2) + 0.2 * bell(x, 0.6, 2.2) * bell(z, 0.2, 2.2) + 0.16 * bell(x, -2.6, 1.6) * bell(z, -3.4, 1.6);
  const WX = 4.05, WY = 1.72, WW = 1.9, WH = 1.02;
  function* woodShell(B) {
    const wao = (x, y) => (0.45 + 0.55 * lightW(x, ZB + 0.8)) * ramp(y / 0.8, 0.6) * (1 - 0.4 * sm(1.9, 3.0, y));
    B.face('plaster', { to: '+z', a0: X0, a1: X1, b0: 0.9, b1: H, at: ZB, ao: (x, y) => wao(x, y) * ramp((y - 0.9) / 0.25, 0.7) }); B.face('plaster', { to: '+x', a0: ZB, a1: 5, b0: 0, b1: H, at: X0, ao: () => 0.55 }); B.face('plaster', { to: '-x', a0: ZB, a1: 5, b0: 0, b1: H, at: X1, ao: () => 0.6 }); yield;
    // boarded to the height of a bench: upright boards under a rail
    for (let x = X0, i = 0; x < X1; i++) { const w = 0.17 + B.R() * 0.09, k = 0.8 + B.R() * 0.34; B.box('old', w - 0.006, 0.9, 0.03, x + w / 2, 0.45, ZB + 0.03 + B.R() * 0.005, 0, 0, 0, { col: [k, k, k], ao: (px, py) => wao(x, 0.9) * ramp((py + 0.45) / 0.35, 0.55) }); x += w; if (i % 24 === 23) yield; }
    B.box('oak', X1 - X0, 0.09, 0.07, (X0 + X1) / 2, 0.93, ZB + 0.05); yield;
    // the floor: long boards toward us, worn pale where he stands, darker along the walls
    B.face('dark', { to: '+y', a0: X0, a1: X1, b0: ZB, b1: 6.5, at: -0.012, step: 3, ao: () => 0.25 });
    const fao = (x, y, z) => lightW(x, z) * ramp((z - ZB) / 1.2, 0.5) * (1 + 0.16 * bell(x, 0.7, 1.3) * bell(z, 0.3, 0.9)) * (0.92 + 0.08 * Math.sin(x * 1.7 + Math.sin(z * 1.3) * 1.2));
    for (let x = X0, i = 0; x < X1; i++) { const w = 0.2 + 0.07 * B.R(), c = ZB + 1.6 + B.R() * 3.4; plank(B, 'floor', x + 0.003, x + w - 0.003, ZB, c - 0.003, 0, fao, 0.84 + B.R() * 0.3); plank(B, 'floor', x + 0.003, x + w - 0.003, c + 0.003, 6.5, 0, fao, 0.84 + B.R() * 0.3); x += w; if (i % 20 === 19) yield; }
    // the frame: posts, a rail over the window, braces, ties and joists
    for (const x of [X0 + 0.12, -4.05, -0.75, 2.75, 5.4, X1 - 0.12]) B.box('beam', 0.22, H, 0.2, x, H / 2, ZB + 0.11);
    B.box('beam', X1 - X0, 0.2, 0.18, (X0 + X1) / 2, 2.42, ZB + 0.1);
    for (const [x, s] of [[-4.05, 1], [-0.75, -1], [-0.75, 1], [2.75, -1], [5.4, 1], [X1 - 0.12, -1]]) B.box('beam', 0.12, 0.8, 0.11, x + s * 0.35, 2.1, ZB + 0.11, 0, 0, s * -0.8);
    for (const x of [-4.05, -0.75, 2.75, 5.4]) { B.box('beam', 0.2, 0.22, 6.6, x, 2.66, ZB + 3.3); B.box('beam', 0.11, 0.74, 0.11, x, 2.32, ZB + 0.44, 0.8); }
    B.face('beam', { to: '-y', a0: X0, a1: X1, b0: ZB, b1: 5, at: H, step: 1.5, ao: () => 0.5 }); yield;
    windowFrame(B, WX, WY, WW, WH, 'oak', 4, 3);
  }
  // wood put by: planks in stick to dry, boards leaning, more on brackets over his head, logs waiting to be split
  // (the pieces have names, WOODSHOP.PIECES and TANNERY.PIECES: the workshop of the hero's own house, house_workshop3d.js, is made of the same)
  function stack(B, x, z) {
    const n = 8, L = 2.55; B.at(x, 0, z, 0.05, () => {
      for (const x of [-1.05, 0, 1.05]) B.box('dark', 0.14, 0.12, 1.05, x, 0.06, 0);
      for (let j = 0; j < n; j++) { const y = 0.145 + j * 0.092; let z = -0.5; for (let i = 0; i < 4; i++) { const w = 0.2 + B.R() * 0.07, k = 0.84 + B.R() * 0.24; if (j < n - 1 || i !== 2) B.box('timber', L + (B.R() - 0.5) * 0.14, 0.046, w, (B.R() - 0.5) * 0.1, y, z + w / 2, 0, (B.R() - 0.5) * 0.012, 0, { col: [k, k, k], ao: () => 0.66 + 0.34 * j / n }); z += w + 0.012; } if (j < n - 1) for (const x of [-1.05, 0, 1.05]) B.box('oak', 0.04, 0.04, 1.04, x, y + 0.045, 0); }
    });
  }
  function leaning(B) {
    // boards leaning between the posts: long, short, two of the worked wood
    [[-1.02, 2.3, 0.23, 'oak'], [-1.24, 2.12, 0.2, 'timber'], [-1.45, 2.34, 0.25, 'timber'], [-1.66, 1.86, 0.18, 'pale'], [-1.3, 1.5, 0.26, 'timber']].forEach((q, i) => B.box(q[3], q[2], q[1], 0.034, q[0], q[1] / 2 * 0.985, ZB + 0.38 + (i === 4 ? 0.1 : i * 0.012), -0.13 - (i === 4 ? 0.04 : 0), 0, 0.02 * (i - 2)));
  }
  function overhead(B) {
    for (const x of [-0.35, 0.85, 2.05]) { B.box('dark', 0.05, 0.05, 0.5, x, 2.13, ZB + 0.3); B.box('dark', 0.045, 0.4, 0.045, x, 2.0, ZB + 0.22, -0.78); }
    for (let i = 0; i < 7; i++) B.box(['timber', 'oak', 'pale', 'timber', 'old', 'timber', 'oak'][i], 2.7 + B.R() * 0.3, 0.036, 0.15, 0.85 + (B.R() - 0.5) * 0.24, 2.175 + Math.floor(i / 3) * 0.038, ZB + 0.16 + (i % 3) * 0.155, 0, (B.R() - 0.5) * 0.03);
  }
  function* woodStore(B) { stack(B, -3.05, -3.3); yield; leaning(B); overhead(B); yield; B.logs(-4.95, 0, -3.45, 1.0, 5, 0.09, 0.8); }
  // ---- hand tools
  const handsaw = (B, x, y, z, l, rz) => B.tilt(x, y, z, 0, 0, rz, () => { const T = B.T, s = new T.Shape(), n = 26; s.moveTo(0, 0.055); s.lineTo(l, 0.02); s.lineTo(l, -0.03); for (let i = n; i > 0; i--) { s.lineTo(l * (i - 0.5) / n, -0.055 + 0.022 * i / n); s.lineTo(l * (i - 1) / n, -0.066 + 0.022 * i / n); } s.closePath(); B.geo('steel', new T.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: false }), 0, 0, 0, 0, 0, 0, null, { box: true });
    const h = new T.Shape(), o = new T.Path(); h.moveTo(0.03, 0.075); h.quadraticCurveTo(-0.05, 0.12, -0.12, 0.08); h.quadraticCurveTo(-0.09, 0.03, -0.12, -0.03); h.quadraticCurveTo(-0.13, -0.08, -0.08, -0.085); h.quadraticCurveTo(0.0, -0.07, 0.04, -0.03); h.closePath(); o.absellipse(-0.052, 0.012, 0.026, 0.046, 0, PI * 2, true, 0.3); h.holes.push(o); B.geo('oak', new T.ExtrudeGeometry(h, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 7 }), 0, 0, -0.008, 0, 0, 0, null, { box: true }); });
  const framesaw = (B, x, y, z, w, h, rz) => B.tilt(x, y, z, 0, 0, rz, () => { for (const s of [-1, 1]) { taper(B, 'oak', [[s * w / 2, -h / 2, 0], [s * w * 0.47, 0, 0], [s * w * 0.49, h * 0.3, 0], [s * w * 0.53, h / 2, 0]], (t) => 0.02 - 0.008 * Math.abs(t - 0.5), 0.8, { n: 10 }); B.cyl('oak', 0.013, 0.016, 0.1, s * (w / 2 + 0.06), -h / 2 + 0.03, 0, 0, 0, PI / 2); } B.box('oak', w * 0.94, 0.03, 0.02, 0, 0, 0); B.box('steel', w, 0.034, 0.0025, 0, -h / 2 + 0.03, 0); for (const k of [-1, 1]) B.tube('linen', [[-w * 0.52, h / 2 - 0.02, k * 0.008], [0, h / 2 - 0.035, -k * 0.004], [w * 0.52, h / 2 - 0.02, k * 0.008]], 0.004, { n: 8, seg: 5 }); B.box('oak', 0.016, h * 0.5, 0.012, 0.015, h * 0.27, 0.012); });
  const plane = (B, x, y, z, ry, l) => B.at(x, y, z, ry, () => { B.box('oak', l, 0.07, 0.066, 0, 0.035, 0, 0, 0, 0, { col: [0.95, 0.8, 0.66] }); B.box('pale', 0.012, 0.12, 0.04, 0.015, 0.09, 0, 0, 0, 0.5); B.box('steel', 0.004, 0.13, 0.046, 0.035, 0.095, 0, 0, 0, 0.5); taper(B, 'dark', [[-l * 0.32, 0.06, 0], [-l * 0.34, 0.11, 0], [-l * 0.3, 0.15, 0]], (t) => 0.016 - 0.004 * t, 0.8, { n: 6 }); B.sph('dark', 0.019, l * 0.38, 0.086, 0); });
  const chisel = (B, x, y, z, l, w) => { B.lathe('oak', [[0, 0], [0.009, 0], [0.011, 0.03], [0.015, 0.09], [0.013, 0.12], [0, 0.125]], x, y, z, 12); B.cyl('steel', 0.006, 0.006, 0.05, x, y - 0.02, z); B.box('steel', w, l, 0.004, x, y - 0.04 - l / 2, z); };
  const auger = (B, x, y, z, l) => { taper(B, 'oak', [[x - 0.13, y, z], [x, y + 0.004, z], [x + 0.13, y, z]], (t) => 0.012 + 0.006 * Math.sin(t * PI), 1, { n: 8 }); B.cyl('iron', 0.006, 0.006, l * 0.62, x, y - l * 0.31, z); const P = []; for (let i = 0; i <= 40; i++) P.push([x + 0.011 * Math.cos(i * 0.9), y - l * 0.6 - l * 0.4 * i / 40, z + 0.011 * Math.sin(i * 0.9)]); B.tube('steel', P, 0.0045, { n: 90, seg: 5 }); };
  const drawknife = (B, x, y, z, ry) => B.at(x, y, z, ry, () => { B.box('steel', 0.3, 0.004, 0.035, 0, 0, 0); for (const s of [-1, 1]) B.lathe('oak', [[0, 0], [0.011, 0.005], [0.016, 0.06], [0.01, 0.11], [0, 0.112]], s * 0.16, 0, 0.0, 10, PI / 2, 0, s * -0.12); });
  // a shield of bare planks, its boss on, no paint yet: half its height at a share of its half width
  const SHAPES = { round: (q) => [Math.sqrt(1 - q * q), -Math.sqrt(1 - q * q)], heater: (q) => [0.86 + 0.06 * q * q, -1.06 * Math.pow(1 - Math.pow(Math.abs(q), 1.9), 0.62)] };
  const shield = (B, x, y, z, w, h, kind, rx, rz, boss) => B.tilt(x, y, z, rx || 0, 0, rz || 0, () => { const T = B.T, n = 6, f = SHAPES[kind]; for (let i = 0; i < n; i++) { const a = -1 + 2 * i / n + 0.004, b = -1 + 2 * (i + 1) / n - 0.004, s = new T.Shape(), N = 7; for (let j = 0; j <= N; j++) { const q = a + (b - a) * j / N; s[j ? 'lineTo' : 'moveTo'](q * w / 2, f(q)[0] * h / 2); } for (let j = N; j >= 0; j--) { const q = a + (b - a) * j / N; s.lineTo(q * w / 2, f(q)[1] * h / 2); } s.closePath(); const k = 0.86 + B.R() * 0.24; B.geo(i % 3 === 1 ? 'pale' : 'timber', new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 1 }), 0, 0, 0, 0, 0, 0, null, { box: true, col: [k, k, k] }); }
    if (boss) { B.lathe('iron', [[0.11, 0], [0.108, 0.008], [0.075, 0.01], [0.062, 0.03], [0.035, 0.052], [0, 0.058]], 0, 0, 0.014, 26, PI / 2, 0, 0, { col: [1.5, 1.5, 1.5] }); for (let i = 0; i < 6; i++) B.sph('steel', 0.007, Math.cos(i * 1.047) * 0.092, Math.sin(i * 1.047) * 0.092, 0.024, null, { seg: 7 }); } else B.cyl('dark', 0.02, 0.02, 0.004, 0, 0, 0.016, PI / 2); });
  // a bow stave, unstrung: a slow curve, thick in the grip, thin at its tips
  const bow = (B, m, x, y, z, l, curve, rz) => B.tilt(x, y, z, 0, 0, rz || 0, () => taper(B, m, [[-l / 2, curve, 0], [-l * 0.34, curve * 0.52, 0], [-l * 0.12, curve * 0.06, 0], [0, 0, 0], [l * 0.12, curve * 0.06, 0], [l * 0.34, curve * 0.52, 0], [l / 2, curve, 0]], (t) => 0.0065 + 0.0125 * Math.pow(Math.sin(t * PI), 0.8), 0.9, { n: 34, seg: 8 }));
  function saws(B) {
    // on the wall left of the window: saws on their pegs, the chisels in a rack under them
    B.box('dark', 1.55, 0.08, 0.04, 1.75, 1.93, ZB + 0.05); framesaw(B, 1.42, 1.68, ZB + 0.11, 0.62, 0.42, 0.03); handsaw(B, 1.95, 1.8, ZB + 0.1, 0.5, -0.05); handsaw(B, 1.96, 1.61, ZB + 0.1, 0.42, -0.03); for (const [x, y] of [[1.2, 1.9], [1.64, 1.9], [1.9, 1.86], [1.91, 1.67]]) B.cyl('iron', 0.006, 0.006, 0.1, x, y, ZB + 0.1, PI / 2);
  }
  function chisels(B) {
    B.box('oak', 1.3, 0.05, 0.08, 1.75, 1.36, ZB + 0.08); for (let i = 0; i < 9; i++) chisel(B, 1.2 + i * 0.135, 1.385, ZB + 0.085, 0.14 + (i % 3) * 0.03, 0.01 + (i % 4) * 0.007);
  }
  function augers(B) {
    // right of the window: augers, a bow drawn on the tillering board to see how it bends
    B.box('dark', 0.95, 0.08, 0.04, 6.15, 2.05, ZB + 0.05); [5.82, 6.12, 6.44].forEach((x, i) => { B.cyl('iron', 0.006, 0.006, 0.1, x, 2.02, ZB + 0.1, PI / 2); auger(B, x, 2.0, ZB + 0.13, 0.5 + (i % 2) * 0.12); });
  }
  function benchTop(B) {
    // (his bench is the workbench's file; on it and by it: a jointer plane, a stave in the making, glue pot, mallet)
    plane(B, 4.72, 0.0 + 1.0, -3.62, 0.25, 0.5); B.jar(3.12, 1.0, -3.85, 0.07, 0.14, 'clay');
  }
  function shields(B) {
    // shields without paint: two hung, two leaning on the wall
    shield(B, 7.3, 1.75, ZB + 0.08, 0.72, 0.72, 'round', 0, 0.2, true); shield(B, 8.25, 1.6, ZB + 0.08, 0.6, 0.78, 'heater', 0, 0, false); shield(B, 7.75, 0.4, ZB + 0.32, 0.76, 0.76, 'round', -0.2, 0.5, false); shield(B, 8.5, 0.44, ZB + 0.36, 0.62, 0.82, 'heater', -0.2, 0.03, true);
  }
  function staves(B) {
    // staves and two finished bows standing in the corner by the post
    [[5.62, 0.05, 1.75, 'timber'], [5.7, 0.09, 1.82, 'pale'], [5.78, 0.02, 1.7, 'oak']].forEach((q, i) => bow(B, q[3], q[0] + 0.1, 0.9, ZB + 0.3 + i * 0.05, q[2], 0.05 + 0.05 * i, PI / 2 + 0.05 + q[1]));
  }
  function* woodTools(B) { saws(B); chisels(B); yield; augers(B); benchTop(B); yield; shields(B); staves(B); B.broom(0.55, ZB + 0.3, 0.2); yield; }
  // the shaving horse: its long seat, the sloping bridge, the swinging arm that clamps the stave; the drawknife left on it
  function horse(B) {
    B.at(3.95, 0, -1.75, 0.42, () => {
      taper(B, 'oak', [[-0.85, 0.5, 0], [0, 0.5, 0], [0.8, 0.5, 0]], (t) => 0.15 - 0.03 * t, 0.26, { up: [0, 1, 0], n: 8, seg: 14 }); for (const [x, z] of [[-0.7, -1], [-0.7, 1], [0.66, -1], [0.66, 1]]) taper(B, 'oak', [[x, 0.49, z * 0.07], [x + Math.sign(x) * 0.1, 0.01, z * 0.24]], (t) => 0.026 - 0.006 * Math.abs(t - 0.4), 1, { n: 4 });
      B.box('old', 0.78, 0.035, 0.17, 0.36, 0.685, 0, 0, 0, 0.24); B.box('oak', 0.05, 0.2, 0.13, 0.58, 0.62, 0); B.box('oak', 0.05, 0.86, 0.045, 0.12, 0.45, -0.12, 0, 0, 0.18); B.box('oak', 0.05, 0.86, 0.045, 0.12, 0.45, 0.12, 0, 0, 0.18); B.box('dark', 0.12, 0.09, 0.3, 0.04, 0.83, 0, 0, 0, 0.18); B.cyl('dark', 0.022, 0.022, 0.5, 0.21, 0.08, 0, PI / 2);
      B.tilt(0.1, 0.735, 0, 0, 0, 0.24, () => { taper(B, 'timber', [[-0.85, 0.012, 0], [0, 0, 0], [0.75, 0.015, 0]], (t) => 0.014 + 0.012 * Math.sin(t * PI), 0.8, { n: 14 }); }); drawknife(B, -0.45, 0.645, 0.02, 0.2);
    });
  }
  function lathe(B) {
    // the pole lathe: a chair's leg half turned between its points, the cord round it from the springy pole to the treadle
    B.at(6.75, 0, -2.75, -0.12, () => {
      for (const s of [-1, 1]) { B.box('oak', 0.1, 0.98, 0.12, s * 0.75, 0.49, 0); B.box('oak', 0.1, 0.08, 0.72, s * 0.75, 0.04, 0); B.box('oak', 0.07, 0.5, 0.06, s * 0.75, 0.3, 0.17, -0.6); B.box('oak', 0.07, 0.5, 0.06, s * 0.75, 0.3, -0.17, 0.6); B.box('oak', 1.7, 0.13, 0.05, 0, 0.92, s * 0.062); }
      for (const x of [-0.42, 0.42]) { B.box('dark', 0.1, 0.46, 0.09, x, 1.08, 0); B.box('dark', 0.05, 0.05, 0.26, x, 0.8, 0); B.cyl('steel', 0.002, 0.011, 0.07, x - Math.sign(x) * 0.08, 1.2, 0, 0, 0, Math.sign(x) * PI / 2); }
      B.lathe('timber', [[0, -0.32], [0.03, -0.32], [0.032, -0.28], [0.022, -0.262], [0.036, -0.24], [0.024, -0.2], [0.028, -0.1], [0.036, -0.02], [0.026, 0.02], [0.04, 0.04], [0.042, 0.1], [0.042, 0.32], [0, 0.32]], 0, 1.2, 0, 20, 0, 0, PI / 2);
      B.box('oak', 0.8, 0.03, 0.05, 0, 1.15, 0.11); for (const x of [-0.36, 0.36]) B.box('oak', 0.035, 0.24, 0.035, x, 1.05, 0.1); for (let i = 0; i < 3; i++) B.tor('straw', 0.046, 0.005, 0.14 + i * 0.012, 1.2, 0, 0, PI / 2); B.cyl('straw', 0.005, 0.005, 1.3, 0.14, 1.88, -0.045, 0, 0, 0, { seg: 5 }); B.cyl('straw', 0.005, 0.005, 1.1, 0.15, 0.64, 0.05, 0.02, 0, 0, { seg: 5 });
      B.box('oak', 0.09, 0.03, 0.95, 0.15, 0.08, 0.2, 0.09); taper(B, 'old', [[0.14, 2.52, -0.05], [-0.8, 2.6, -0.2], [-2.0, 2.62, -0.4]], (t) => 0.016 + 0.02 * t, 1, { n: 12 }); B.lathe('oak', [[0, 0], [0.012, 0.01], [0.018, 0.1], [0.012, 0.2], [0, 0.21]], 0.5, 1.0, 0.13, 10, 0, 0.3, PI / 2);
    });
  }
  function* woodHorse(B) { horse(B); yield; lathe(B); yield; }
  // the trestles under the timber (work3d.js `stock`: 0.336 of a unit over the ground, as in the house), shavings and offcuts round them
  const TW = [1.262, 0.204], YAW = PI / 2 - 0.42;
  function trestles(B) {
    B.at(TW[0], 0, TW[1], YAW + PI / 2, () => { for (const z of [0.13, 0.71]) { B.box('oak', 0.62, 0.08, 0.09, -0.07, 0.645, z); for (const s of [-1, 1]) { for (const t of [-1, 1]) B.box('oak', 0.05, 0.64, 0.05, -0.07 + s * 0.24, 0.312, z + t * 0.09, t * -0.2, 0, s * 0.16); B.box('oak', 0.03, 0.05, 0.22, -0.07 + s * 0.27, 0.22, z); } } });
  }
  // curls off the plane: a ribbon rolled up, thin and lit through
  const curl = (B, x, y, z, r) => { const T = B.T, P = [], UV = [], I = [], w = 0.016 + B.R() * 0.02, t = 0.7 + B.R() * 1.5, N = 15, st = 0.4 + B.R() * 2.4; for (let i = 0; i <= N; i++) { const a = i / N * t * PI * 2, q = r * (1 - 0.4 * i / N), h = i / N * w * st; for (const s of [0, 1]) { P.push(h + s * w - w, q * Math.cos(a), q * Math.sin(a)); UV.push(s * w, i * 0.02); } if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); const k = 0.85 + B.R() * 0.35; B.geo('curl', g, x, y + r * 0.9, z, 0, B.R() * 6, (B.R() - 0.5) * 0.5, null, { col: [k, k, k] }); };
  const heap = (B, x, z, w, d, n) => { for (let i = 0; i < n; i++) { const a = B.R() * 6.28, q = Math.sqrt(B.R()); curl(B, x + Math.cos(a) * q * w, 0.002 + (1 - q) * 0.035 * B.R(), z + Math.sin(a) * q * d, 0.012 + B.R() * B.R() * 0.034); } };
  function offcuts(B) {
    for (let i = 0; i < 9; i++) B.box(i % 3 ? 'timber' : 'pale', 0.1 + B.R() * 0.16, 0.035 + B.R() * 0.03, 0.06 + B.R() * 0.06, 2.45 + (B.R() - 0.5) * 0.7, 0.025, -0.55 + (B.R() - 0.5) * 0.5, 0, B.R() * 3, 0);
  }
  function crate(B) {
    // a crate of offcuts, a sawn block for a seat
    B.crate(2.25, 0, -3.6, 0.52, 0.4, 0.42, 0.12, 'oak', false); for (let i = 0; i < 9; i++) B.box(i % 2 ? 'timber' : 'oak', 0.035 + B.R() * 0.04, 0.42 + B.R() * 0.3, 0.03, 2.08 + (i % 5) * 0.08, 0.33, -3.68 + (i % 3) * 0.08, (B.R() - 0.5) * 0.4, B.R(), (B.R() - 0.5) * 0.4);
  }
  function* woodWork(B) {
    trestles(B); heap(B, 1.75, -0.35, 0.8, 0.5, 42); heap(B, 3.9, -3.0, 1.1, 0.35, 60); yield; heap(B, 3.6, -1.5, 0.7, 0.35, 52); heap(B, 6.7, -2.4, 0.6, 0.3, 30); heap(B, 0.0, -2.7, 2.2, 0.7, 14); yield;
    offcuts(B); crate(B); yield;
    bracketLamp(B, -0.75, 2.02, ZB + 0.62);
  }
  // sawdust on the boards: thick under the cut, thin round it
  function sawdust(T, list) {
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, c = tex(T, 128, 128, (x) => { const d = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const u = i / 64 - 1, v = j / 64 - 1, a = Math.atan2(v, u), r = Math.hypot(u, v) * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7)), e = sm(1, 0.1, r), n = rnd(), k = 205 + 50 * rnd(); d.data.set([k, k, k, 255 * clamp(e * 1.25 - n * 0.75 * (1 - e * 0.6))], (j * 128 + i) * 4); } x.putImageData(d, 0, 0); });
    const P = [], UV = [], I = [], N = []; list.forEach(([x, z, w, d, r], n) => { const k = n * 4, cs = Math.cos(r || 0), sn = Math.sin(r || 0); for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(x + a * w * cs + b * d * sn, 0.006 + n * 0.0003, z - a * w * sn + b * d * cs); N.push(0, 1, 0); UV.push((a + 1) / 2, (b + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const me = new T.Mesh(g, new T.MeshStandardMaterial({ map: c, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); me.name = 'woodshop:sawdust'; return me;
  }

  SC.REGIONS.afkWoodshop = {
    name: 'The Joiner\'s Shop', look: { fog: 0x2a1c10, near: 6, far: 34 },
    build: function* (K) {
      const T = K.T, t0 = performance.now(), Q = calls([['workbench', WX, 0, -3.55, 0, 1.16], ['rl_goods_wood', -4.9, 0, -2.3, 0.4, 1.0]]), root = new T.Group();
      const M = yield* surfaces(K, ['oak', 'dark', 'pale', 'old', 'plaster', 'linen', 'clay', 'glass', 'wax', 'glow'], { oak: [0.86, 0.68, 0.5], dark: [0.42, 0.31, 0.23], pale: [1.25, 1.05, 0.8], old: [0.62, 0.53, 0.43], plaster: [0.56, 0.5, 0.42] });
      const wood = (n, c, o) => { const m = M.oak.m.clone(); if (c) m.color.setRGB(...c); if (o) Object.assign(m, o); m.name = n; M[n] = { m, s: M.oak.s }; return m; }; wood('floor', [0.6, 0.43, 0.3]); M.floor.s = [0.38, 2.6]; M.floor.m.normalScale.set(0.5, 0.5); wood('beam', [0.5, 0.38, 0.28]);
      const me = { trade: 'woodworking', g: root, mats: [[wood('timber'), 1.5], [wood('curl', null, { side: T.DoubleSide }), 2.5]], tier: 0 };
      yield* parts(K, M, 'woodshop', [['shell', woodShell, true], ['store', woodStore], ['tools', woodTools], ['horse', woodHorse], ['work', woodWork]]);
      root.name = 'woodshop:light'; root.scale.setScalar(U);
      root.add(view(T, WX, WY, WW, WH, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#c8c4a8'); g.addColorStop(0.45, '#f6dfa8'); g.addColorStop(0.75, '#ffeec0'); g.addColorStop(1, '#d8a860'); x.fillStyle = g; x.fillRect(0, 0, w, h); hills(x, w, h, [['#c8a878', 0.78, 0.08, 0.05], ['#8f8a50', 0.9, 0.12, 0.2], ['#5a5c30', 1.0, 0.1, 0.35]]); }, 'woodshop:evening')); yield;
      root.add(sunbeam(T, WX, WY, WW, WH, [-0.62, -0.95, 1.5], 0xffc070, 0.5, 'woodshop:sun')); yield;
      root.add(shade(T, [[WX, -3.55, 2.2, 1.0], [-3.05, -3.3, 2.8, 1.25], [-1.35, -3.85, 1.0, 0.5], [3.95, -1.75, 1.7, 0.6], [6.75, -2.75, 1.8, 0.8], [2.25, -3.6, 0.6, 0.5], [1.35, -0.1, 0.9, 0.8], [7.9, -3.95, 1.5, 0.4], [-4.95, -3.45, 1.1, 0.9]], 'woodshop:shade'));
      const dust = sawdust(T, [[1.35, 0.05, 0.75, 0.42, 0.9], [1.7, -0.5, 0.95, 0.6, 0.6], [3.7, -1.6, 0.9, 0.5, 0.4], [3.9, -2.95, 1.3, 0.45, 0], [6.7, -2.5, 0.8, 0.45, 0]]); me.mats.push([dust.material, 0.55, true]); root.add(dust);
      dye(me, LAST.woodworking); LIVE = me; K.add(root, { receive: true }); yield;
      const g1 = K.glowAt(-0.75 * U, 1.83 * U, (ZB + 0.66) * U, 0.5, 0xffb060, 0.45); K.glowAt(WX * U, WY * U, (ZB + 0.2) * U, 1.4, 0xffc878, 0.12);
      K.light(WX * U, 1.75 * U, (ZB + 1.1) * U, 0xffc47c, 1.5, 4.2, 0); K.light(1.9 * U, 1.9 * U, -1.3 * U, 0xffd09a, 0.8, 2.6, 0); K.light(-0.75 * U, 1.8 * U, (ZB + 1.0) * U, 0xffb468, 1.0, 3.2, 0.05); K.light(7.0 * U, 1.9 * U, -2.6 * U, 0xffcc90, 0.8, 3.0, 0); yield;
      // dust: gold where the light falls in, a little of it everywhere; the finest sinking under the saw
      K.motes({ n: K.n(70), x0: 0.4, x1: 2.3, z0: -1.9, z1: -0.6, y0: 0.05, y1: 0.95, col: 0xffdf9c, size: 0.007 });
      K.drift({ n: 26, box: [0.55, 0.05, -0.05, 0.85, 0.36, 0.2], vel: [0.02, -0.07, 0.01], sway: [0.02, 0.01, 0.02], swayF: 0.8, size: 0.007, col: 0xffe0a8, col2: 0xd8b070, alpha: 0.5, ef: [0.05, 0.3, 0.1] }); yield;
      K.anim((t) => { live(); g1.material.opacity = 0.42 * (0.94 + 0.06 * Math.sin(t * 6.1) * Math.sin(t * 2.3)); });
      yield* settle(K, Q, t0, 400);
    }
  };

  // ================================================================== the tannery's workroom
  const lightL = (x, z) => 0.5 + 0.42 * bell(x, 0.9, 2.4) * bell(z, 0.2, 2.6) + 0.42 * bell(x, 4.9, 2.4) * bell(z, -3.2, 2.2) + 0.5 * bell(x, -1.55, 1.7) * bell(z, -2.9, 1.8);
  const LX = 5.0, LY = 1.86, LW = 1.0, LH = 0.74;
  function* hideShell(B) {
    const wao = (x, y) => (0.3 + 0.7 * lightL(x, ZB + 0.8)) * ramp(y / 0.7, 0.55) * (1 - 0.5 * sm(1.7, 3.0, y));
    B.face('plaster', { to: '+z', a0: X0, a1: X1, b0: 0, b1: H, at: ZB, ao: wao }); B.face('plaster', { to: '+x', a0: ZB, a1: 5, b0: 0, b1: H, at: X0, ao: () => 0.4 }); B.face('plaster', { to: '-x', a0: ZB, a1: 5, b0: 0, b1: H, at: X1, ao: () => 0.42 }); yield;
    // the footing: courses of squared stone, a slab over them
    for (let j = 0; j < 3; j++) for (let x = X0 - B.R() * 0.4; x < X1;) { const w = 0.34 + B.R() * 0.34, k = 0.72 + B.R() * 0.5, u = B.R() * 0.06; B.box('cut', w - 0.012, 0.248, 0.16, x + w / 2, 0.128 + j * 0.262, ZB + 0.05 + B.R() * 0.018, 0, 0, 0, { col: [k, k * (0.97 + u), k * (0.92 + u)], ao: () => wao(x, 0.3 + j * 0.25) }); x += w; } yield; B.box('dark', X1 - X0, 0.07, 0.2, (X0 + X1) / 2, 0.83, ZB + 0.07);
    // the floor: worn slabs, wet and dark round the vats
    B.face('cut', { to: '+y', a0: X0, a1: X1, b0: ZB, b1: 6.5, at: -0.012, step: 1, ao: (x, y, z) => 0.34 * lightL(x, z) });
    const wet = (x, z) => bell(x, 4.5, 1.6) * bell(z, -2.0, 1.0); let n = 0;
    for (let z = ZB; z < 3.4;) { const d = 0.46 + B.R() * 0.2; for (let x = X0 - B.R() * 0.6; x < X1;) { const w = 0.55 + B.R() * 0.5, cx = x + w / 2, cz = z + d / 2, k = (0.66 + B.R() * 0.6) * (1 - 0.5 * wet(cx, cz)) * (0.86 + 0.14 * Math.sin(cx * 1.3 + 2 * Math.sin(cz))) * ramp((cz - ZB) / 1.2, 0.6), u = B.R() * 0.08; if (cx > -7 && cx < 9.4) B.box('cut', w - 0.02, 0.05, d - 0.02, cx, -0.025 + (B.R() - 0.5) * 0.006, cz, (B.R() - 0.5) * 0.006, 0, (B.R() - 0.5) * 0.006, { col: [k, k * (0.94 + u), k * (0.86 + u)], ao: (px, py, pz) => lightL(cx + px, cz + pz) }); x += w; } z += d; if (++n % 3 === 0) yield; }
    // the timbers, low and dark; pegs and hooks along the middle beam
    for (const x of [X0 + 0.12, -3.9, 0.2 - 1.05, 3.62, 6.55, X1 - 0.12]) { B.box('dark', 0.24, H - 0.86, 0.2, x, 0.86 + (H - 0.86) / 2, ZB + 0.12); }
    B.box('dark', X1 - X0, 0.22, 0.2, (X0 + X1) / 2, 2.5, ZB + 0.12); for (const x of [-3.9, -0.85, 3.62, 6.55]) { B.box('dark', 0.22, 0.24, 6.6, x, 2.7, ZB + 3.3); B.box('dark', 0.12, 0.7, 0.12, x, 2.38, ZB + 0.46, 0.8); B.box('dark', 0.12, 0.7, 0.11, x + 0.32, 2.2, ZB + 0.12, 0, 0, -0.8); }
    B.face('dark', { to: '-y', a0: X0, a1: X1, b0: ZB, b1: 5, at: H, step: 1.5, ao: () => 0.35 }); yield;
    windowFrame(B, LX, LY, LW, LH, 'dark', 2, 2); B.box('old', 0.52, LH + 0.06, 0.03, LX + LW / 2 + 0.36, LY, ZB + 0.18, 0, -0.35, 0);
  }
  // a hide: its outline a beast's (four legs, neck, flanks), its back a darker stripe; w, h; f(x, y) -> how far it stands out
  function pelt(B, m, x, y, z, w, h, o) {
    o = o || {}; const T = B.T, nr = 9, na = 76, P = [], UV = [], C = [], I = [], ph = B.R() * 6, wave = o.f || ((a, b) => 0.012 * Math.sin(a * 9 + ph) * Math.cos(b * 7)), kk = o.k || 1;
    const out = (a) => { const leg = (c, q) => Math.pow(Math.max(0, Math.cos(a - c)), q); return 0.7 + 0.5 * (leg(0.98, 26) + leg(PI - 0.98, 26) + leg(-0.9, 26) + leg(PI + 0.9, 26)) + 0.3 * leg(PI / 2, 22) + 0.12 * leg(-PI / 2, 30) + 0.02 * Math.sin(a * 13 + ph) + 0.014 * Math.sin(a * 29 + ph * 2); };
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const a = j / na * PI * 2, r = i / nr, q = out(a) * Math.pow(r, 0.9), px = Math.cos(a) * q * w / 2, py = Math.sin(a) * q * h / 2; P.push(px, py, wave(px, py, r)); UV.push(px, py); const c = kk * (0.86 + 0.1 * Math.sin(px * 7 + ph) * Math.sin(py * 6)) * (1 - 0.24 * bell(px, 0, w * 0.07)) * (1 + 0.55 * sm(0.86, 1, r)) * (1 - 0.12 * sm(0.55, 0.85, r)); C.push(c, c, c); }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const k = i * (na + 1) + j; I.push(k, k + na + 1, k + 1, k + 1, k + na + 1, k + na + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); let i = 0; B.geo(m, g, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, null, { col: [1, 1, 1], ao: () => C[3 * i++] }); return (a) => { const q = out(a); return [Math.cos(a) * q * w / 2, Math.sin(a) * q * h / 2]; };
  }
  const pole = (B, a, b, r) => taper(B, 'bark', [a, [(a[0] + b[0]) / 2 + 0.012, (a[1] + b[1]) / 2 + 0.01, (a[2] + b[2]) / 2], b], (t) => r * (1 - 0.18 * t + 0.05 * Math.sin(t * 17)), 1, { n: 10, seg: 9 });
  // a frame of lashed poles with a hide laced into it all round
  function stretcher(B, x, z, ry, w, h, m) { B.at(x, 0, z, ry, () => B.tilt(0, 0, 0, -0.1, 0, 0, () => {
    const y0 = 0.16; for (const s of [-1, 1]) { pole(B, [s * w / 2, -0.0, 0], [s * w / 2, h + 0.3, 0], 0.04); pole(B, [-w / 2 - 0.16, y0 + (s + 1) / 2 * (h - 0.06), 0.045], [w / 2 + 0.16, y0 + (s + 1) / 2 * (h - 0.06), 0.045], 0.036); pole(B, [s * w / 2, h * 0.8, -0.02], [s * (w / 2 - 0.05), 0.1, -0.62], 0.028); for (const t of [0, 1]) for (let i = 0; i < 3; i++) B.tor('straw', 0.052, 0.006, s * w / 2, y0 + t * (h - 0.06) + (i - 1) * 0.012, 0.022, PI / 2 + 0.5 * (i - 1), 0, 0, null, { seg: 12, sc: [1, 1.5, 1] }); }
    const cy = y0 + (h - 0.06) / 2, at = pelt(B, m, 0, cy, 0.03, w * 0.93, h * 0.94); for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2 + 0.05, p = at(a), c = Math.cos(a), s = Math.sin(a), t = Math.min((w / 2) / Math.max(0.05, Math.abs(c)), (h / 2 - 0.03) / Math.max(0.05, Math.abs(s))), q = [c * t, s * t]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.5) B.tube('straw', [[p[0] * 0.97, cy + p[1] * 0.97, 0.034], [(p[0] + q[0]) / 2, cy + (p[1] + q[1]) / 2, 0.036], [q[0], cy + q[1], 0.04]], 0.0035, { n: 2, seg: 4, col: [0.75, 0.68, 0.55] }); }
  })); }
  // a hide hung over a rail by its middle or by its hind legs, in long soft folds
  const hung = (B, m, x, y, z, w, h, k) => { const p = B.R() * 6; pelt(B, m, x, y - h / 2, z, w, h, { rz: PI, k, f: (a, b, r) => 0.045 * Math.sin(a * 11 + p + b * 1.3) * sm(-h / 2, h / 2, b + 0.1) + 0.02 * Math.sin(a * 23 + p) * r }); for (const s of [-1, 1]) B.tor('iron', 0.02, 0.004, x + s * w * 0.3, y - h * 0.06, z + 0.01, 0, 0, 0.6, 4.4, { seg: 12 }); };
  function rail(B) {
    // the rail along the right: hides of the worked leather and others, drying
    B.cyl('iron', 0.012, 0.012, 2.1, 7.75, 2.34, ZB + 0.55, 0, 0, PI / 2); hung(B, 'dyed', 7.1, 2.34, ZB + 0.55, 0.86, 1.45, 1); hung(B, 'hide', 7.78, 2.34, ZB + 0.6, 0.78, 1.3, 0.9); hung(B, 'dyed', 8.45, 2.34, ZB + 0.55, 0.84, 1.5, 0.78);
  }
  function rail2(B) {
    hung(B, 'hide', -2.45, 2.42, ZB + 0.45, 0.85, 1.5, 0.8); hung(B, 'dyed', -3.2, 2.42, ZB + 0.5, 0.8, 1.4, 0.9); B.cyl('iron', 0.012, 0.012, 2.0, -2.8, 2.42, ZB + 0.47, 0, 0, PI / 2);
  }
  function fleshing(B) {
    // the fleshing beam: a half log on two legs, a raw hide over it, the two-handed knife laid across
    B.at(6.2, 0, -1.55, 0.4, () => {
      taper(B, 'old', [[-0.8, 0.1, 0], [0, 0.52, 0], [0.75, 0.92, 0]], () => 0.17, 0.8, { n: 10, seg: 18, up: [0, 1, 0] }); for (const s of [-1, 1]) pole(B, [0.55, 0.78, s * 0.08], [0.68, 0, s * 0.3], 0.034);
      const T = B.T, g = new T.PlaneGeometry(1.0, 1.25, 16, 36), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i) * (1 + 0.1 * Math.sin(u * 9) + 0.05 * Math.sin(u * 23)), r = 0.182, a = Math.min(PI / 2 * 1.05, Math.abs(v) / r), over = Math.max(0, Math.abs(v) - r * PI / 2 * 1.05), y = 0.62 + u * 0.55 + r * Math.cos(a) * 0.86 - over, z = Math.sign(v) * (r * Math.sin(a) + 0.02 + over * 0.12 + 0.02 * Math.sin(u * 14 + v) * sm(0, 0.2, over)); P.setXYZ(i, 0.12 + u * 0.92, Math.max(0.012, y), z); } g.computeVertexNormals(); B.geo('hide', g, 0, 0, 0, 0, 0, 0, null, { uvs: [1, 1.25], col: [1.05, 0.95, 0.85], ao: (x, y) => 0.62 + 0.45 * sm(0.1, 0.9, y) });
      B.tilt(0.2, 0.885, 0, 0, PI / 2, 0, () => { taper(B, 'steel', [[-0.24, -0.03, 0], [0, 0, 0], [0.24, -0.03, 0]], () => 0.02, 0.12, { n: 10, seg: 6, up: [0, 1, 0] }); for (const s of [-1, 1]) B.cyl('oak', 0.014, 0.016, 0.13, s * 0.3, -0.042, 0, 0, 0, PI / 2 - s * 0.15); });
    });
  }
  function* hides(B) { stretcher(B, 2.4, -3.3, -0.12, 1.42, 1.72, 'dyed'); yield; rail(B); yield; rail2(B); yield; fleshing(B); yield; }
  // a vat: staves and hoops, tan liquor in it or a lid on it
  function vat(B, x, z, r, h, lid) {
    const n = 22; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, k = 0.8 + B.R() * 0.34, w = 2 * PI * r / n * 1.0; B.tilt(x + Math.cos(a) * r, h / 2, z + Math.sin(a) * r, 0, -a + PI / 2, 0, () => B.box('vat', w, h + B.R() * 0.012, 0.045, 0, 0, 0, 0.05, 0, 0, { col: [k, k, k], ao: (px, py) => 0.62 + 0.38 * sm(-h / 2, 0, py) })); }
    for (const y of [0.14, 0.5, 0.86]) { const q = r + 0.03 - 0.05 * (y - 0.5) * h; B.lathe('iron', [[q, h * y - 0.022], [q + 0.006, h * y - 0.02], [q + 0.006, h * y + 0.02], [q, h * y + 0.022]], x, 0, z, 36, 0, 0, 0, { col: [1.4, 1.2, 1.05] }); }
    if (lid) { for (let i = 0; i < 6; i++) { const q = -1 + (i + 0.5) / 3, l = 2 * (r + 0.05) * Math.sqrt(1 - q * q * 0.94), k = 0.85 + B.R() * 0.3; B.box('old', l, 0.034, (r + 0.05) / 3 - 0.006, x, h + 0.02, z + q * (r + 0.05), 0, 0, 0, { col: [k, k, k] }); } for (const s of [-1, 1]) B.box('dark', 0.08, 0.035, r * 1.7, x + s * r * 0.45, h + 0.053, z); B.sph('cut', 0.13, x + 0.02, h + 0.12, z + 0.08, [1.25, 0.72, 1], { seg: 14, col: [1.3, 1.25, 1.15] }); }
  }
  const VAT = [3.95, -1.95, 0.66, 0.74];
  function dripping(B) {
    const [x, z, r, h] = VAT;
    // a hide hauled half out over the rim to drip, the paddle leaning in the liquor
    const T = B.T, g = new T.PlaneGeometry(0.62, 1.0, 18, 26), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = 0.5 - P.getY(i), e = 1 + 0.12 * Math.sin(v * 9), f = 0.022 * Math.sin(u * 26 + v * 3) * sm(0.3, 0.6, v), a = u * 0.9 / r, q = v < 0.26 ? r - 0.1 + v * 0.38 * 0.62 : v < 0.4 ? r - 0.04 + (v - 0.26) * 0.86 : r + 0.082 + f, y = v < 0.26 ? h - 0.14 + v * 0.72 : v < 0.4 ? h + 0.047 - 0.045 * Math.pow((v - 0.33) / 0.07, 2) * 0.3 : h + 0.035 - (v - 0.4) * 0.98 - 0.05 * Math.sin(u * 7 + 1); P.setXYZ(i, Math.sin(a * e) * q, y, Math.cos(a * e) * q); } g.computeVertexNormals(); B.geo('dyed', g, x, 0, z, 0, -0.35, 0, null, { uvs: [0.62, 1], col: [0.62, 0.6, 0.58], ao: (px, py) => 0.7 + 0.35 * sm(0.3, h, py) });
    taper(B, 'old', [[x + 0.1, 0.35, z + 0.05], [x + 0.42, 1.1, z - 0.32], [x + 0.62, 1.62, z - 0.56]], (t) => 0.022, 1, { n: 6 });
  }
  function brazier(B) {
    const T = B.T;
    // the brazier: an iron basket of coals on three legs, for the damp
    B.at(-1.55, 0, -2.85, 0.3, () => { B.lathe('iron', [[0, 0.5], [0.12, 0.5], [0.22, 0.56], [0.27, 0.68], [0.285, 0.69], [0.28, 0.7], [0.262, 0.7], [0.21, 0.58], [0.1, 0.52]], 0, 0, 0, 28); for (let i = 0; i < 3; i++) { const a = i * 2.094; B.tube('iron', [[Math.cos(a) * 0.2, 0.55, Math.sin(a) * 0.2], [Math.cos(a) * 0.19, 0.3, Math.sin(a) * 0.19], [Math.cos(a) * 0.27, 0.01, Math.sin(a) * 0.27]], 0.013, { n: 8 }); } B.tor('iron', 0.19, 0.009, 0, 0.26, 0, PI / 2); for (let i = 0; i < 70; i++) { const a = B.R() * 6.28, q = Math.sqrt(B.R()) * 0.22, k = 0.5 + 0.9 * B.R(); B.geo(i % 3 ? 'ember' : 'coal', new T.IcosahedronGeometry(0.022 + B.R() * 0.022, 0), Math.cos(a) * q, 0.665 + (1 - q / 0.24) * 0.06, Math.sin(a) * q, B.R() * 6, B.R() * 6, 0, null, { col: [k, k * 0.8, k * 0.6] }); } });
  }
  function* vats(B) { vat(B, ...VAT, false); vat(B, 5.45, -2.85, 0.58, 0.8, true); yield; dripping(B); yield; brazier(B); yield; }
  // a shoe's last: the wooden foot leather is drawn over
  const last = (B, x, y, z, ry) => B.at(x, y, z, ry, () => { taper(B, 'pale', [[-0.1, 0.055, 0], [-0.04, 0.05, 0], [0.05, 0.034, 0], [0.13, 0.022, 0]], (t) => 0.036 * Math.pow(Math.sin(PI * (0.14 + 0.8 * t)), 0.7), 0.95, { n: 12, seg: 12, up: [0, 1, 0] }); B.cyl('pale', 0.026, 0.033, 0.07, -0.072, 0.1, 0); });
  // straps and belts over pegs
  const strap = (B, m, x, y, z, l, w) => { for (const s of [-1, 1]) B.box(m, w, l * (s > 0 ? 1 : 0.86), 0.005, x + s * 0.004, y - l * (s > 0 ? 1 : 0.86) / 2, z + s * 0.014, s * 0.012, 0, s * 0.01); B.tor(m, 0.014, w * 0.0 + 0.004, x, y - 0.003, z, 0, PI / 2, 0, PI, { seg: 8 }); B.tor('brass2', 0.022, 0.0035, x + 0.004, y - l - 0.012, z + 0.014, 0, 0, 0, null, { seg: 14 }); };
  function cutting(B) {
    // the cutting bench: planked, on squared legs, its near end where the hide is cut (benchwork3d.js: the boards 0.3043 of a unit high)
    const h = (window.AFKBenchWork ? window.AFKBenchWork.TOP.leatherworking : 0.3043) / U, C = [0.54 / U, 0.3 / U]; B.at(C[0], 0, C[1], -0.25, () => {
      B.table(0.66, -0.2, 1.68, 0.62, h, 'square', 'oak');
      // on its far end: a roll of leather opened out, a pot of awls, a mallet, a coil of lace
      B.bolt(1.22, h + 0.05, -0.27, 0.05, 0.4, 'dyed', PI / 2, 0.15); B.jar(0.98, h, -0.38, 0.045, 0.11, 'clay'); for (let i = 0; i < 4; i++) B.tilt(0.98, h + 0.08, -0.38, 0.25 * Math.sin(i * 1.7), 0, 0.25 * Math.cos(i * 1.7), () => { B.cyl('steel', 0.002, 0.003, 0.05, 0, 0.0, 0); B.lathe('oak', [[0, 0.03], [0.008, 0.03], [0.013, 0.07], [0.009, 0.1], [0, 0.103]], 0, 0, 0, 10); });
      for (let i = 0; i < 4; i++) B.tor('leather', 0.05 + i * 0.004, 0.0045, 1.12, h + 0.006 + i * 0.006, 0.0, PI / 2, 0, i, null, { seg: 18 }); B.tilt(1.36, h + 0.035, 0.0, PI / 2, 0, 0.6, () => { B.cyl('oak', 0.012, 0.014, 0.24, 0, 0, 0); B.cyl('pale', 0.035, 0.035, 0.1, 0, 0.13, 0, 0, 0, PI / 2); });
    });
  }
  function knives(B) {
    // the wall by him: a rail with knives and awls, straps; under it pots of dye, their colours run down the sides
    B.box('dark', 1.35, 0.09, 0.045, 1.2, 1.98, ZB + 0.05); [0.68, 0.84, 1.0].forEach((x, i) => { B.lathe('oak', [[0, 0], [0.011, 0], [0.015, 0.06], [0.01, 0.1], [0, 0.102]], x, 1.86, ZB + 0.1, 10); if (i === 1) { const s = new B.T.Shape(); s.absarc(0, 0, 0.075, PI, PI * 2, false); s.quadraticCurveTo(0.02, -0.02, 0, 0.0); s.quadraticCurveTo(-0.02, -0.02, -0.075, 0); B.geo('steel', new B.T.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false, curveSegments: 14 }), x, 1.845, ZB + 0.1, 0, 0, 0, null, { box: true }); } else B.box('steel', 0.022, 0.17, 0.003, x, 1.77, ZB + 0.1); });
    [['leather', 1.2, 0.72], ['black', 1.29, 0.82], ['wine', 1.38, 0.66], ['leather', 1.47, 0.8], ['moss', 1.56, 0.7], ['dyed', 1.66, 0.78], ['black', 1.76, 0.62]].forEach((q) => strap(B, q[0], q[1], 1.95, ZB + 0.11, q[2], 0.034));
  }
  function dyes(B) {
    B.shelf(0.35 + 0.85, 1.02, ZB + 0.02, 1.5, 0.26, 1, 0.3, 'dark'); [[0.62, 0.075, 0.15, [0.176, 0.021, 0.013]], [0.84, 0.06, 0.12, [0.034, 0.05, 0.126]], [1.05, 0.08, 0.16, [0.231, 0.113, 0.017]], [1.28, 0.062, 0.13, [0.029, 0.071, 0.034]], [1.5, 0.075, 0.15, [0.084, 0.025, 0.084]]].forEach((q) => { const [x, r, h2, c] = q, z = ZB + 0.16; B.lathe('clay', [[0, 0], [r * 0.7, 0], [r, h2 * 0.4], [r * 0.92, h2 * 0.8], [r, h2], [r * 0.86, h2], [r * 0.8, h2 * 0.78], [0, h2 * 0.76]], x, 1.036, z, 20); B.lathe('potion', [[r * 0.82, h2 * 0.8], [0, h2 * 0.8]], x, 1.036, z, 18, 0, 0, 0, { col: c }); B.lathe('potion', [[r * 1.02, h2 * 0.42], [r * 0.95, h2 * 0.8], [r * 1.03, h2 * 1.004], [r * 0.85, h2 * 1.01]].map((p, i) => [p[0], p[1] + (i ? 0 : 0.03 * Math.sin(x * 9) * h2)]), x, 1.036, z, 20, 0, 0, 0, { col: c }); for (let i = 0; i < 4; i++) { const a = x * 7 + i * 1.3; B.sph('potion', 0.009, x + Math.sin(a) * r, 1.036 + h2 * (0.3 + 0.1 * Math.sin(i * 5)), z + Math.abs(Math.cos(a)) * r, [0.8, 3, 0.5], { seg: 7, col: c }); } });
    B.box('old', 0.03, 0.34, 0.012, 1.09, 1.2, ZB + 0.2, 0.2, 0, 0.3);
  }
  function lasts(B) {
    // the lasts and rolls of finished leather in their case
    B.rackcase(-5.0 + 0.2, ZB + 0.12, 1.2, 1.9, 0.42, [0.1, 0.55, 1.0, 1.45], 'dark'); for (let i = 0; i < 4; i++) last(B, -5.2 + i * 0.27, 1.465, ZB + 0.34, -PI / 2 + 0.2 * (i - 1.5));
    const rolls = (x, y, L) => L.forEach((m, i) => { B.bolt(x + (i % 4) * 0.135 + (i > 3 ? 0.067 : 0), y + 0.064 + (i > 3 ? 0.114 : 0), ZB + 0.38, 0.062, 0.46, m, PI / 2); }); rolls(-5.18, 0.115, ['leather', 'dyed', 'black', 'leather', 'wine', 'moss', 'dyed']); rolls(-5.18, 0.565, ['dyed', 'moss', 'leather', 'wine', 'black']); rolls(-5.18, 1.015, ['navy', 'leather', 'dyed', 'dyed']);
  }
  function rolls(B) {
    // rolls stacked on the floor under the drying rail, tied with cord; a sack of bark, a bucket
    [[7.0, 0.1, 'dyed'], [7.24, 0.1, 'leather'], [7.48, 0.1, 'dyed'], [7.12, 0.3, 'wine'], [7.36, 0.3, 'dyed']].forEach((q) => { B.bolt(q[0], q[1], -3.62, 0.1, 0.8, q[2], PI / 2, 0); for (const s of [-1, 1]) B.tor('straw', 0.102, 0.006, q[0], q[1], -3.62 + s * 0.24, 0, 0, 0, null, { seg: 18 }); });
  }
  function bark(B) {
    B.sack(3.62, 0, -3.82, 0.25, 0.58, { m: 'sacking' }); B.lathe('bark', [[0, 0.5], [0.13, 0.49], [0.15, 0.44]].reverse(), 3.62, 0.02, -3.82, 14);
  }
  function* benchTools(B) { cutting(B); yield; knives(B); yield; dyes(B); yield; lasts(B); yield; rolls(B); bark(B); bracketLamp(B, 3.62, 2.08, ZB + 0.55); yield; }

  SC.REGIONS.afkTannery = {
    name: 'The Tannery', look: { fog: 0x100c08, near: 5.5, far: 30 },
    build: function* (K) {
      const T = K.T, t0 = performance.now(), Q = calls([['tanning_frame', -5.9, 0, -2.9, 0.5, 1.0], ['salt_barrel', -0.35, 0, -3.62, 0.2, 0.95], ['rl_goods_hides', 8.45, 0, -3.3, -0.3, 1.1]]), root = new T.Group();
      const M = yield* surfaces(K, ['oak', 'dark', 'pale', 'old', 'plaster', 'leather', 'hide', 'black', 'wine', 'moss', 'navy', 'sacking', 'clay', 'glass', 'wax', 'glow', 'ember', 'potion'], { oak: [0.62, 0.48, 0.35], dark: [0.27, 0.215, 0.18], old: [0.44, 0.38, 0.32], pale: [0.95, 0.78, 0.58], plaster: [0.27, 0.235, 0.19], leather: [0.5, 0.29, 0.17], hide: [0.86, 0.68, 0.5], black: [0.14, 0.12, 0.11], wine: [0.4, 0.12, 0.1], moss: [0.24, 0.28, 0.15], navy: [0.13, 0.17, 0.27] });
      const like = (n, of, c, s, o) => { const m = M[of].m.clone(); m.color.setRGB(...c); if (o) Object.assign(m, o); m.name = n; M[n] = { m, s: s || M[of].s }; return m; };
      like('cut', 'plaster', [0.135, 0.13, 0.122], [0.8, 0.8]); like('vat', 'oak', [0.42, 0.29, 0.2]); like('bark', 'oak', [0.4, 0.31, 0.24]); like('brass2', 'steel', [0.6, 0.42, 0.2]); const dy = like('dyed', 'hide', [1, 1, 1], [0.32, 0.32], { side: T.DoubleSide }); M.coal = { m: new T.MeshStandardMaterial({ color: 0x0c0b0c, roughness: 0.7, vertexColors: true }), s: [1, 1] };
      const me = { trade: 'leatherworking', g: root, mats: [[dy, 1.05]], tier: 0 };
      yield* parts(K, M, 'tannery', [['shell', hideShell, true], ['hides', hides], ['vats', vats], ['tools', benchTools]]);
      if (window.AFKBenchWork) yield* window.AFKBenchWork.place(K, 'leatherworking');
      root.name = 'tannery:light'; root.scale.setScalar(U);
      root.add(view(T, LX, LY, LW, LH, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5f7078'); g.addColorStop(0.5, '#a8b09c'); g.addColorStop(0.8, '#d8c890'); g.addColorStop(1, '#a89060'); x.fillStyle = g; x.fillRect(0, 0, w, h); hills(x, w, h, [['#76806a', 0.8, 0.08, 0.1], ['#424a34', 0.95, 0.1, 0.35]]); }, 'tannery:evening'));
      root.add(sunbeam(T, LX, LY, LW, LH, [-0.5, -1.15, 1.25], 0xc8c090, 0.4, 'tannery:sun')); yield;
      root.add(shade(T, [[2.4, -3.5, 1.7, 0.8], [VAT[0], VAT[1], 1.6, 1.6], [5.45, -2.85, 1.45, 1.45], [6.2, -1.55, 1.5, 0.9], [-1.55, -2.85, 0.75, 0.75], [-0.35, -3.62, 0.85, 0.75], [1.75, 0.3, 1.8, 0.85], [7.25, -3.62, 0.9, 1.0], [-4.8, -3.9, 1.3, 0.6], [3.62, -3.82, 0.65, 0.6], [8.45, -3.3, 1.0, 0.9]], 'tannery:shade'));
      const [vx, vz, vr, vh] = VAT, liq = new T.Mesh(new T.CircleGeometry(vr - 0.02, 40).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x1c0c05, roughness: 0.2, metalness: 0, envMap: K.envTex(), envMapIntensity: 0.45 })); liq.position.set(vx, vh - 0.13, vz); liq.name = 'tannery:liquor'; root.add(liq);
      dye(me, LAST.leatherworking); LIVE = me; K.add(root, { receive: true }); yield;
      const g1 = K.glowAt(-1.55 * U, 0.76 * U, -2.7 * U, 0.75, 0xff6a24, 0.36), g2 = K.glowAt(3.62 * U, 1.88 * U, (ZB + 0.6) * U, 0.55, 0xffb060, 0.55);
      K.light(-1.4 * U, 1.45 * U, -2.15 * U, 0xff8a40, 1.7, 3.6, 0.12); K.light(3.62 * U, 1.85 * U, (ZB + 1.05) * U, 0xffb468, 1.9, 4.2, 0.05); K.light(1.5 * U, 1.9 * U, -1.2 * U, 0xffc890, 0.8, 2.8, 0.03); K.light(5.3 * U, 1.8 * U, -2.9 * U, 0xc8d0b0, 1.0, 3.4, 0); yield;
      // steam off the vat, sparks over the coals, dust under the window
      K.drift({ n: 16, box: [(vx - 0.4) * U, (vh - 0.05) * U, (vz - 0.35) * U, (vx + 0.4) * U, (vh + 0.95) * U, (vz + 0.35) * U], vel: [0.012, 0.075, 0], sway: [0.05, 0.01, 0.04], swayF: 0.5, size: 0.2, grow: 1.6, map: 'puff', col: 0xe8e0d0, col2: 0xa8a294, alpha: 0.34, ef: [0.1, 0.45, 0.1] });
      K.drift({ n: 8, box: [-1.65 * U, 0.72 * U, -2.95 * U, -1.45 * U, 1.35 * U, -2.75 * U], vel: [0.01, 0.2, 0], sway: [0.05, 0.02, 0.04], swayF: 1.4, size: 0.006, col: 0xff7a24, col2: 0xc02c04, k: 1.4, add: true, alpha: 1, tw: 8, twK: 0.5, ef: [0.12, 0.35, 0.12] });
      K.motes({ n: K.n(40), x0: 1.6, x1: 3.0, z0: -1.9, z1: -0.7, y0: 0.1, y1: 1.0, col: 0xe8dca8, size: 0.0065 }); yield;
      K.anim((t) => { live(); const f = 0.9 + 0.07 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1 + 1) * Math.sin(t * 3.3); M.ember.m.emissiveIntensity = 0.62 * f; g1.material.opacity = 0.36 * f; g2.material.opacity = 0.5 * (0.94 + 0.06 * Math.sin(t * 5.7)); });
      yield* settle(K, Q, t0, 700);
    }
  };

  // ================================================================== at home: the pieces for the workshop of the hero's own house (house_workshop3d.js)
  // the stuffs they are made of beyond the house's own (M: the house's surfaces), and their colours: of the wood and the leather last worked there
  function stuffs(M) {
    if (M.timber) return []; const L = (n, of, c, s, o) => { const m = M[of].m.clone(); m.color.setRGB(...c); if (o) Object.assign(m, o); m.name = n; M[n] = { m, s: s || M[of].s }; return m; }, T = window.THREE;
    return [L('timber', 'oak', [1.3, 1.1, 0.9]), L('curl', 'oak', [1.6, 1.4, 1.1], null, { side: T.DoubleSide }), L('dyed', 'hide', [0.6, 0.3, 0.15], [0.32, 0.32], { side: T.DoubleSide }), L('vat', 'oak', [0.42, 0.29, 0.2]), L('brass2', 'steel', [0.6, 0.42, 0.2])];
  }
  const AT_HOME = { woodworking: 2, leatherworking: 1 };
  function home(M, trade, tier) {
    if (AT_HOME[trade] && tier) AT_HOME[trade] = Math.max(1, Math.min(12, tier | 0)); if (!M.timber) return; const w = AT_HOME.woodworking, l = AT_HOME.leatherworking, u = M.timber.m.userData;
    if (u.wood !== w) { u.wood = w; M.timber.m.color.set(WOOD[w - 1]).multiplyScalar(1.45); M.curl.m.color.set(WOOD[w - 1]).multiplyScalar(2.2); }
    if (u.hide !== l) { u.hide = l; M.dyed.m.color.set(window.AFKBenchWork ? window.AFKBenchWork.COL.leatherworking[l - 1] : '#985022').multiplyScalar(1.05); }
  }

  // a finished shield: the planks under it, linen painted in two colours, an iron rim and boss
  function painted(B, x, y, z, w, h, kind, a, b) {
    shield(B, x, y, z, w, h, kind, 0, 0, kind === 'round'); const T = B.T, f = SHAPES[kind], out = (k, x0, x1) => { const s = new T.Shape(), n = 30; for (let i = 0; i <= n; i++) { const q = x0 + (x1 - x0) * i / n; s[i ? 'lineTo' : 'moveTo'](q * w / 2 * k, f(q)[0] * h / 2 * k); } for (let i = n; i >= 0; i--) { const q = x0 + (x1 - x0) * i / n; s.lineTo(q * w / 2 * k, f(q)[1] * h / 2 * k); } return s; };
    B.geo(a, new T.ShapeGeometry(out(0.94, -1, 0)), x, y, z + 0.0165, 0, 0, 0, null, { box: true }); B.geo(b, new T.ShapeGeometry(out(0.94, 0, 1)), x, y, z + 0.0165, 0, 0, 0, null, { box: true });
    const P = []; for (let i = 0; i <= 40; i++) { const q = -1 + i / 20; P.push([x + q * w / 2 * 0.97, y + f(q)[0] * h / 2 * 0.97, z + 0.014]); } for (let i = 40; i >= 0; i--) { const q = -1 + i / 20; P.push([x + q * w / 2 * 0.97, y + f(q)[1] * h / 2 * 0.97, z + 0.014]); } B.tube('iron', P, 0.011, { n: 150, seg: 6 }); if (kind !== 'round') { B.box('gold', 0.03, h * 0.5, 0.006, x, y + 0.04, z + 0.02); B.box('gold', w * 0.55, 0.03, 0.006, x, y + 0.13, z + 0.02); }
  }
  const WOODSHOP = { TW, YAW, light: lightW, sawdust, heap, shield, painted, SHAPES, bow, chisel, handsaw, framesaw, plane, auger, drawknife, taper, PIECES: { stack, leaning, overhead, saws, chisels, augers, benchTop, shields, staves, horse, lathe, trestles, offcuts, crate } };
  const TANNERY = { light: lightL, VAT, AT: [0.54 / U, 0.3 / U], stretcher, hung, last, vat, PIECES: { rail, rail2, fleshing, dripping, brazier, cutting, knives, dyes, lasts, rolls, bark } };

  window.AFKWorkshops = { tick: tick, WOOD: WOOD, WOODSHOP, TANNERY, stuffs, home, kit: { tex, sm, bell, clamp, ramp, taper, shade, sunbeam, calls, settle, surfaces, parts, windowFrame, view, hills, bracketLamp },   // (kit: for sanctum3d.js, cookery3d.js)
    info: function () { const me = live(); return { shop: me && me.up ? me.trade : null, tier: me ? me.tier : 0 }; } };
})();
