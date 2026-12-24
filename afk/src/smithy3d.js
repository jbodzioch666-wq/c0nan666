/* ==========================================================================
 * DEPTHCRAWL AFK - smithy3d.js  (the smithing trade's place: a working blacksmith's shop)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afkSmithy, 'The Smithy'. No rules.
 * One global: AFKSmithy: what stands in it, piece by piece (PIECES: fn(B), some of them generators), its fire and small tools, for the hero's own
 * forge (house_forge3d.js). The town's shop is made of the same pieces, in one row: a piece must not take more or fewer of B.R()'s numbers than before.
 * joinery3d.js (boards, irons, the house's surfaces) and props3d.js (the bellows, the grindstone, the bench, the spears' rack, the bars) are asked for when
 * the place is BUILT, so they may load after this file.
 *
 * The room, in metres (a man is 1.75; the group is scaled U; x to the right, +z toward us; the anvil is at x 1.47, z 0.33, the hero left of it):
 *   back wall at ZB, x X0 .. X1; the great forge at FX against it, the fire right of the anvil so that it is seen past the cards on a phone too;
 *   right of it the bellows, the tools on their rail, the bench under the evening window; left the grindstone, the spears, the coal.
 * The anvil is the kit's own, where work3d.js's STATION has it: the hero's motion and the sparks go by it. All that stands is behind z -1.7.
 *
 * Lights: the four pooled ones (K.light), no more. What glows (coals, flames, the window, the bar in the fire) glows by its own material.
 * Props: a file that is there when the shell is ready goes in with it; one that comes later goes in when its shaders and pictures are ready
 * (enter()); one that never comes is left out. Their geometry and material are props3d.js's (userData.keep): scenery3d.js takes them out of the
 * place before it frees it (userData.prop).
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D; if (!SC) return;
  const U = 0.86 / 1.75, PI = Math.PI, ZB = -4.3, X0 = -7.0, X1 = 8.9, H = 3.0, FX = 3.2, FZ = -2.95, BED = 0.84;
  const MATS = ['oak', 'dark', 'old', 'plaster', 'stone', 'soot', 'flags', 'iron', 'steel', 'leather', 'black'];
  // name, x, y, z, turn, scale
  const PROPS = [
    ['forge_bellows', 5.5, 0, -3.35, 0, 1.0], ['workbench', 7.35, 0, -3.8, 0, 1.12], ['whetstone_wheel', -2.75, 0, -2.9, 0.6, 1.0],
    ['weapon_rack', -4.75, 0, ZB + 0.1, 0, 0.95], ['rl_goods_bars', 6.3, 0, -2.55, 0.5, 0.9]
  ];
  // the house's surfaces in a working shop's colours: years of smoke on them
  const TINT = { dark: [0.27, 0.25, 0.24], oak: [0.6, 0.5, 0.4], stone: [0.5, 0.5, 0.52], flags: [0.31, 0.32, 0.35], plaster: [0.58, 0.55, 0.51], leather: [0.42, 0.3, 0.2] };
  const clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (x, lo) => lo + (1 - lo) * clamp(x), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  function tex(T, w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

  // (how much of the fire's light and of the lamps' reaches a spot: the shop is bright round the hearth and falls off into smoke and shadow)
  const near = (x, z) => 0.4 + 0.8 * Math.exp(-(Math.pow((x - FX + 0.6) / 3.0, 2) + Math.pow((z + 2.0) / 2.6, 2))) + 0.22 * Math.exp(-(Math.pow((x + 2.0) / 1.5, 2) + Math.pow((z + 3.4) / 1.6, 2))) + 0.2 * Math.exp(-Math.pow((x - 7.3) / 1.6, 2));

  // ---- the shell: walls of field stone, timber framing with plaster in the side bays, a stone floor, the roof's timbers
  function* shell(B) {
    const wao = (x, y) => (0.25 + 0.75 * near(x, ZB + 0.6)) * ramp((y + 0.1) / 0.7, 0.5) * (1 - 0.42 * sm(1.7, 3.0, y)) * (1 - 0.5 * Math.exp(-Math.pow((x - FX) / 1.7, 2)) * sm(1.0, 2.2, y));
    B.face('stone', { to: '+z', a0: -1.75, a1: 4.75, b0: 0, b1: H, at: ZB, ao: wao }); yield;
    for (const [a, b] of [[X0, -1.75], [4.75, X1]]) { B.face('stone', { to: '+z', a0: a, a1: b, b0: 0, b1: 0.86, at: ZB + 0.06, ao: wao }); B.face('stone', { to: '+y', a0: a, a1: b, b0: ZB - 0.1, b1: ZB + 0.06, at: 0.86, ao: () => 0.8 }); B.face('plaster', { to: '+z', a0: a, a1: b, b0: 0.86, b1: H, at: ZB, ao: (x, y) => 0.62 * wao(x, y) * ramp((y - 0.86) / 0.3, 0.6) }); }
    B.face('stone', { to: '+x', a0: ZB, a1: 5, b0: 0, b1: H, at: X0, ao: (x, y) => 0.7 * ramp(y / 0.7, 0.5) }); B.face('stone', { to: '-x', a0: ZB, a1: 5, b0: 0, b1: H, at: X1, ao: (x, y) => 0.7 * ramp(y / 0.7, 0.5) }); yield;
    // the floor: worn flags, dark with soot and scale round the fire
    B.face('flags', { to: '+y', a0: X0, a1: X1, b0: ZB, b1: 6.5, at: 0, step: 0.25, ao: (x, y, z) => near(x, z) * ramp((z - ZB) / 1.3, 0.4) * (1 - 0.4 * Math.exp(-(Math.pow((x - FX) / 1.9, 2) + Math.pow((z + 2.5) / 1.1, 2)))) * (1 - 0.22 * Math.exp(-(Math.pow((x - 1.4) / 1.0, 2) + Math.pow((z - 0.3) / 0.7, 2)))) * (0.84 + 0.16 * Math.sin(x * 1.3 + Math.sin(z * 1.1) * 1.4) * Math.sin(z * 0.9 + x * 0.35)) }); yield;
    // the frame
    for (const x of [X0 + 0.12, -4.3 + 0.52, -1.75, 4.75, X1 - 0.12]) { B.box('dark', 0.24, H, 0.22, x, H / 2, ZB + 0.12); B.box('stone', 0.36, 0.2, 0.34, x, 0.1, ZB + 0.16); }
    B.box('dark', X1 - X0, 0.22, 0.2, (X0 + X1) / 2, 2.32, ZB + 0.11);
    for (const [x, s] of [[-1.75, -1], [4.75, 1], [X1 - 0.12, -1], [-3.78, -1], [-3.78, 1]]) B.box('dark', 0.13, 0.85, 0.12, x + s * 0.36, 1.98, ZB + 0.12, 0, 0, s * -0.8);
    for (const x of [-3.78, -1.75, 4.75]) { B.box('dark', 0.22, 0.24, 6.6, x, 2.56, ZB + 3.3); B.box('dark', 0.12, 0.8, 0.12, x, 2.2, ZB + 0.5, 0.8); }
    B.box('dark', X1 - X0, 0.2, 0.2, (X0 + X1) / 2, 2.78, -2.2); yield;
    B.face('dark', { to: '-y', a0: X0, a1: X1, b0: ZB, b1: 5, at: H, ao: () => 0.35 });
  }

  // ---- the forge: a stone hearth at a smith's height, its ash hole glowing under an arch, a plastered hood on an oak beam and iron posts
  // (FG: its measures: width, depth, the middle of its depth; the arch's middle, half width and spring; the top of the masonry, left, right)
  const FG = { w: 2.5, d: FZ - ZB, zc: (FZ + ZB) / 2, x0: FX - 0.25, r0: 0.36, ys: 0.13, top: BED - 0.1, L: FX - 1.25, R: FX + 1.25 };
  const PIECES = {};
  // its front in one piece with the arch cut through, its sides (m: of what)
  PIECES.front = (B, m) => {
    const T = B.T, { x0, r0, ys, top, L, R } = FG, fix = { box: true, fix: true }; m = m || 'stone';
    const sh = new T.Shape(), arc = new T.Path(); sh.moveTo(L, 0); sh.lineTo(R, 0); sh.lineTo(R, top); sh.lineTo(L, top); sh.closePath(); arc.moveTo(x0 - r0, 0.001); arc.lineTo(x0 - r0, ys); arc.absarc(x0, ys, r0, PI, 0, true); arc.lineTo(x0 + r0, 0.001); arc.closePath(); sh.holes.push(arc);
    B.geo(m, new T.ShapeGeometry(sh, 14).translate(0, 0, FZ), 0, 0, 0, 0, 0, 0, null, fix); B.face(m, { to: '-x', a0: ZB, a1: FZ, b0: 0, b1: top, at: L }); B.face(m, { to: '+x', a0: ZB, a1: FZ, b0: 0, b1: top, at: R });
  };
  // the sooty hole behind it, the ring of dressed stones round it
  PIECES.arch = (B) => {
    const T = B.T, { x0, r0, ys } = FG;
    B.face('soot', { to: '+x', a0: FZ - 0.8, a1: FZ, b0: 0, b1: 0.5, at: x0 - r0 }); B.face('soot', { to: '-x', a0: FZ - 0.8, a1: FZ, b0: 0, b1: 0.5, at: x0 + r0 }); B.face('soot', { to: '-y', a0: x0 - r0, a1: x0 + r0, b0: FZ - 0.8, b1: FZ, at: ys + r0 }); B.face('soot', { to: '+z', a0: x0 - r0, a1: x0 + r0, b0: 0, b1: 0.5, at: FZ - 0.8 });
    for (let i = 0; i < 9; i++) { const g0 = PI * i / 9 + 0.012, g1 = PI * (i + 1) / 9 - 0.012, r1 = 0.55 + (i === 4 ? 0.05 : 0), k = 0.85 + B.R() * 0.4, q = new T.Shape(); q.moveTo(Math.cos(g0) * r0, Math.sin(g0) * r0); q.lineTo(Math.cos(g0) * r1, Math.sin(g0) * r1); q.lineTo(Math.cos(g1) * r1, Math.sin(g1) * r1); q.lineTo(Math.cos(g1) * r0, Math.sin(g1) * r0); q.closePath();
      B.geo('cut', new T.ExtrudeGeometry(q, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelOffset: -0.006, bevelSegments: 2 }), x0, ys, FZ - 0.09, 0, 0, 0, null, { box: true, col: [k, k * 0.99, k * 0.98] }); }
    for (const s of [-1, 1]) B.box('cut', 0.19, ys, 0.14, x0 + s * (r0 + 0.095), ys / 2, FZ - 0.02);
  };
  // the dressed slab round the fire, its kerb
  PIECES.slab = (B) => {
    const { w, d, zc } = FG;
    for (let i = 0; i < 4; i++) { const k = 0.9 + B.R() * 0.3, sw = (w + 0.16) / 4; B.box('cut', sw - 0.006, 0.1, 0.42, FX - w / 2 - 0.08 + sw * (i + 0.5), BED - 0.05, FZ - 0.13, 0, 0, 0, { col: [k, k, k] }); } for (const s of [-1, 1]) B.box('cut', 0.6, 0.098, d, FX + s * (w / 2 - 0.22), BED - 0.051, zc); B.box('soot', w - 0.9, 0.06, d, FX, BED - 0.08, zc);
    for (const s of [-1, 1]) B.box('cut', 0.14, 0.13, 0.95, FX + s * 0.8, BED + 0.06, ZB + 0.55); for (let i = 0; i < 3; i++) B.box('cut', 0.494, 0.08, 0.13, FX + (i - 1) * 0.5, BED + 0.035, FZ - 0.26);
  };
  PIECES.back = (B) => {
    const { w } = FG;
    B.box('soot', w, 0.95, 0.12, FX, BED + 0.47, ZB + 0.08, 0, 0, 0, { col: [0.3, 0.27, 0.26] }); for (const s of [-1, 1]) B.box('stone', 0.2, 0.86, 0.62, FX + s * (w / 2 - 0.1), BED + 0.43, ZB + 0.31, 0, 0, 0, { ao: () => 0.6 });
  };
  // the beam, its iron straps, the posts under its ends
  PIECES.beam = (B) => {
    const { w, d, zc } = FG;
    B.box('dark', w + 0.24, 0.22, 0.2, FX, 1.74, FZ - 0.06);
    for (const s of [-1, 1]) { B.box('dark', 0.18, 0.2, d, FX + s * (w / 2 - 0.02), 1.74, zc); B.cyl('iron', 0.026, 0.026, 0.8, FX + s * (w / 2 - 0.06), BED + 0.4, FZ - 0.08); B.cyl('iron', 0.05, 0.06, 0.04, FX + s * (w / 2 - 0.06), BED + 0.02, FZ - 0.08); B.cyl('iron', 0.06, 0.04, 0.05, FX + s * (w / 2 - 0.06), 1.61, FZ - 0.08); B.box('iron', 0.06, 0.24, 0.215, FX + s * 0.98, 1.74, FZ - 0.055); }
  };
  PIECES.shoes = (B) => { for (const x of [-0.5, 0, 0.5]) B.tor('iron', 0.062, 0.013, FX + x, 1.735, FZ + 0.052, 0, 0, -PI / 2 + 0.5 + x * 0.1, 5.2, { sc: [1, 1.18, 0.55], seg: 20, col: [1.5, 1.4, 1.35] }); };
  // the hood narrows to the flue; black with smoke over the fire (m, col: of what, how light)
  PIECES.hood = (B, m, col) => {
    const T = B.T, { w, d, zc } = FG;
    const y0 = 1.85, y1 = 2.9, P = [[w / 2, FZ - 0.02], [w * 0.24, ZB + 0.62]], pos = [], nor = [], idx = [];
    const quad = (a, b, c, e) => { const u = new T.Vector3().subVectors(b, a), v = new T.Vector3().subVectors(e, a), n = u.cross(v).normalize(), N = 8, k = pos.length / 3; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const p = a.clone().lerp(b, i / N).lerp(e.clone().lerp(c, i / N), j / N); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = k + j * (N + 1) + i; idx.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } };
    const V = (x, y, z) => new T.Vector3(FX + x, y, z), a = P[0], b = P[1];
    quad(V(-a[0], y0, a[1]), V(a[0], y0, a[1]), V(b[0], y1, b[1]), V(-b[0], y1, b[1])); quad(V(-a[0], y0, ZB), V(-a[0], y0, a[1]), V(-b[0], y1, b[1]), V(-b[0], y1, ZB)); quad(V(a[0], y0, a[1]), V(a[0], y0, ZB), V(b[0], y1, ZB), V(b[0], y1, b[1]));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    B.geo(m || 'plaster', g, 0, 0, 0, 0, 0, 0, null, { box: true, fix: true, col: col || [0.72, 0.68, 0.7], ao: (x, y) => 0.7 * ramp((y - y0) / 0.75 + 0.35 * Math.sin(x * 5.1) * Math.sin(x * 2.3 + 1), 0.22) });
    B.box('soot', w - 0.1, 0.02, d - 0.1, FX, 1.84, zc);
  };
  function* forge(B) { const Q = PIECES; Q.front(B); Q.arch(B); Q.slab(B); yield; Q.back(B); Q.beam(B); Q.shoes(B); Q.hood(B); yield; }

  // ---- hand tools and small things
  const tongs = (B, x, y, z, l, rz) => B.tilt(x, y, z, 0, 0, rz || 0, () => { for (const s of [-1, 1]) B.tube('iron', [[s * 0.028, 0, 0], [s * 0.03, -l * 0.35, 0], [s * 0.012, -l * 0.7, s * 0.006], [-s * 0.026, -l * 0.8, s * 0.006], [-s * 0.024, -l * 0.9, 0], [-s * 0.006, -l, 0]], 0.0075, { col: [1.3, 1.25, 1.25] }); B.cyl('iron', 0.014, 0.014, 0.034, 0, -l * 0.72, 0, PI / 2); });
  const hammer = (B, x, y, z, l, k, rx, rz) => B.tilt(x, y, z, rx || 0, 0, rz || 0, () => { B.cyl('oak', 0.013, 0.016, l, 0, -l / 2, 0); B.box('steel', 0.15 * k, 0.055 * k, 0.055 * k, 0, -0.03, 0); B.cyl('steel', 0.034 * k, 0.034 * k, 0.03, 0.08 * k, -0.03, 0, 0, 0, PI / 2); });
  const blade = (B, x, y, z, l, rz, w) => B.tilt(x, y, z, 0, 0, rz || 0, () => { const T = B.T, sh = new T.Shape(); w = w || 0.046; sh.moveTo(-w / 2, -0.17); sh.lineTo(-w * 0.42, -l + 0.1); sh.lineTo(0, -l); sh.lineTo(w * 0.42, -l + 0.1); sh.lineTo(w / 2, -0.17); sh.closePath(); B.geo('steel', new T.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.009, bevelSegments: 1 }), 0, 0, 0, 0, 0, 0, null, { box: true, col: [1.1, 1.1, 1.15] }); B.box('iron', 0.2, 0.02, 0.024, 0, -0.165, 0.002); B.cyl('leather', 0.013, 0.015, 0.13, 0, -0.095, 0.002); B.sph('iron', 0.022, 0, -0.022, 0.002); });
  // the rail of tools between the hood and the window (n: the first so many of them)
  PIECES.rail = (B, n) => {
    B.box('dark', 1.25, 0.1, 0.04, 5.55, 2.1, ZB + 0.05);
    [[5.03, 't', 0.6], [5.2, 't', 0.5], [5.36, 't', 0.56], [5.54, 'h', 0.34, 0.9], [5.74, 'h', 0.38, 1.15], [5.97, 'h', 0.44, 1.4]].slice(0, n || 6).forEach((q) => { B.cyl('iron', 0.007, 0.007, 0.1, q[0], 2.09, ZB + 0.11, PI / 2); if (q[1] === 't') tongs(B, q[0], 2.1, ZB + 0.14, q[2], 0.03); else hammer(B, q[0], 2.12, ZB + 0.14, q[2], q[3]); });
  };
  // the quenching barrel by the forge's corner, full; tongs over its rim
  PIECES.quench = (B) => { B.barrel(4.72, 0, -2.42, 0.3, 0.68, { open: 'soot' }); tongs(B, 4.6, 1.0, -2.34, 0.6, 0.3); };
  // coal heaped against the wall behind the anvil
  PIECES.coal = (B, n) => { for (let i = 0; i < (n || 230); i++) { const a = B.R() * PI * 2, q = Math.sqrt(B.R()), r = 0.022 + B.R() * 0.04, k = 0.5 + B.R() * 1.4, g = new B.T.IcosahedronGeometry(r, 0); B.geo('coal', g, 1.28 + Math.cos(a) * q * 0.55, 0.02 + (1 - q) * 0.36 * (0.7 + 0.3 * B.R()), -3.82 + Math.sin(a) * q * 0.42, B.R() * 6, B.R() * 6, 0, [1, 0.8, 1.15], { col: [k, k, k] }); } };
  // the bench's own: a leg vice, a blade being finished, a hammer
  PIECES.vice = (B) => {
    B.box('iron', 0.07, 0.2, 0.09, 6.62, 1.12, -3.38); B.box('iron', 0.13, 0.07, 0.07, 6.62, 1.2, -3.42); B.cyl('iron', 0.012, 0.012, 0.26, 6.62, 1.1, -3.26, 0, 0, PI / 2);
    B.tilt(7.2, 1.075, -3.62, PI / 2, 0, 1.35, () => blade(B, 0, 0, 0, 0.92, 0)); hammer(B, 8.0, 1.09, -3.6, 0.34, 1, PI / 2, 0.7);
  };
  // spare stock leaning in the corner; barrels and a sack of charcoal; blades hung to wait for their grips
  PIECES.stock = (B) => { for (let i = 0; i < 6; i++) B.cyl('iron', 0.013, 0.013, 1.9 - i * 0.1, 8.45 - i * 0.07, 0.92 - i * 0.05, ZB + 0.33 + (i % 2) * 0.05, -0.12, 0, 0.05 + i * 0.015, { seg: 7, col: [1.2, 1.1, 1.05] }); };
  PIECES.stores = (B) => { B.barrel(-1.32, 0, -3.8, 0.27, 0.72); B.sack(-1.95, 0, -3.72, 0.24, 0.58, { m: 'leather' }); B.sack(-3.55, 0, -3.8, 0.25, 0.6, { m: 'black' }); };
  PIECES.blades = (B) => { B.box('dark', 1.35, 0.09, 0.04, -2.8, 2.02, ZB + 0.05); for (let i = 0; i < 4; i++) blade(B, -3.28 + i * 0.32, 2.04, ZB + 0.12, 0.78 + (i % 2) * 0.12, 0, 0.044 + (i % 3) * 0.008); };
  // a leather apron on its peg by the window
  PIECES.apron = (B) => { B.cyl('iron', 0.01, 0.01, 0.12, 6.4, 2.06, ZB + 0.06, PI / 2); B.tor('leather', 0.1, 0.008, 6.4, 1.96, ZB + 0.08, 0, 0, 0, null, { sc: [0.7, 1.1, 1] }); { const T = B.T, q = new T.Shape(); q.moveTo(-0.11, 0); q.quadraticCurveTo(0, -0.035, 0.11, 0); q.quadraticCurveTo(0.13, -0.26, 0.24, -0.34); q.lineTo(0.255, -0.92); q.quadraticCurveTo(0, -0.97, -0.25, -0.9); q.lineTo(-0.235, -0.34); q.quadraticCurveTo(-0.13, -0.26, -0.11, 0); B.geo('leather', new T.ExtrudeGeometry(q, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 10 }), 6.4, 1.87, ZB + 0.07, 0.02, 0, 0, null, { box: true, col: [0.5, 0.42, 0.36], ao: (x, y) => 0.75 + 0.25 * Math.sin(x * 31 + y * 2) }); B.box('leather', 0.44, 0.025, 0.02, 6.4, 1.5, ZB + 0.09, 0, 0, 0, { col: [0.25, 0.2, 0.17] }); } };
  // chain and hook from the roof beam
  PIECES.chain = (B) => { for (let i = 0; i < 15; i++) B.tor('iron', 0.022, 0.0055, 4.35, 2.68 - i * 0.05, -2.2, 0, i % 2 ? PI / 2 : 0, 0, null, { sc: [0.8, 1.35, 1], seg: 12 }); B.tor('iron', 0.05, 0.011, 4.35, 1.9, -2.2, 0, 0, 0.6, 4.4); };
  function* things(B) {
    const Q = PIECES; Q.rail(B); Q.quench(B); Q.coal(B); yield; Q.vice(B); Q.stock(B); Q.stores(B); Q.blades(B); Q.apron(B); Q.chain(B);
    // a lantern on the left post's bracket
    B.cyl('iron', 0.012, 0.012, 0.42, -1.75, 2.02, ZB + 0.42, PI / 2); B.lantern(-1.75, 1.98, ZB + 0.6); yield;
    // the window: oak frame, sill, glazing bars
    const wx = 7.35, wy = 1.62, ww = 1.15, wh = 0.86; for (const s of [-1, 1]) { B.box('dark', 0.1, wh + 0.2, 0.16, wx + s * (ww / 2 + 0.05), wy, ZB + 0.07); B.box('dark', ww + 0.2, 0.1, 0.16, wx, wy + s * (wh / 2 + 0.05), ZB + 0.07); }
    B.box('oak', ww + 0.36, 0.05, 0.26, wx, wy - wh / 2 - 0.08, ZB + 0.12); for (const x of [-0.19, 0.19]) B.box('dark', 0.032, wh, 0.045, wx + x, wy, ZB + 0.06); for (const y of [-0.14, 0.15]) B.box('dark', ww, 0.028, 0.04, wx, wy + y, ZB + 0.06);
  }

  // ---- what burns
  // the bed of coals: lumps in relief, the fire in the cracks between them, hottest in the middle
  function* coals(T) {
    const N = 192, M = 112, R = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); }, GX = 19, GY = 11, h = new Float32Array(N * M), em = new Uint8Array(N * M * 4), co = new Uint8Array(N * M * 4);
    for (let j = 0; j < M; j++) { if (j % 28 === 27) yield; for (let i = 0; i < N; i++) {
      const u = i / (N - 1), v = j / (M - 1), x = u * GX, y = v * GY; let f1 = 9, f2 = 9, id = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const cx = Math.floor(x) + a, cy = Math.floor(y) + b, k = cx * 57 + cy * 131, q = Math.hypot(cx + 0.15 + 0.7 * R(k) - x, cy + 0.15 + 0.7 * R(k + 9) - y); if (q < f1) { f2 = f1; f1 = q; id = k; } else if (q < f2) f2 = q; }
      const e = f2 - f1, r = Math.hypot((u - 0.5) * 2.1, (v - 0.55) * 2.0), hot = 1 - sm(0.3, 1.02, r), k = j * N + i, lump = sm(0, 0.5, e), r2 = R(id + 31), g = hot * (0.22 + 0.55 * r2 * hot + 1.1 * (1 - sm(0.02, 0.32, e)));
      h[k] = (0.09 * (1 - sm(0.25, 1.05, r)) + 0.035 * lump * (0.6 + 0.8 * r2)) * (1 - sm(0.9, 1.15, Math.max(Math.abs(u - 0.5) * 2, Math.abs(v - 0.5) * 2) * 1.1));
      em[k * 4] = 255 * clamp(g * 1.7); em[k * 4 + 1] = 255 * clamp(g * g * 0.62); em[k * 4 + 2] = 255 * clamp(g * g * g * 0.14); em[k * 4 + 3] = 255; const c = 26 + 34 * r2 * lump + 60 * sm(0.75, 1, r2) * lump * hot; co[k * 4] = c; co[k * 4 + 1] = c * 0.96; co[k * 4 + 2] = c * 0.94; co[k * 4 + 3] = 255;
    } } yield;
    const mk = (d) => { const t = new T.DataTexture(d, N, M, T.RGBAFormat); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
    const g = new T.PlaneGeometry(1.5, 0.92, N / 2 - 1, M / 2 - 1); g.rotateX(-PI / 2); const P = g.attributes.position, UV = g.attributes.uv; for (let i = 0; i < P.count; i++) P.setY(i, h[Math.round((UV.getY(i)) * (M - 1)) * N + Math.round(UV.getX(i) * (N - 1))]); g.computeVertexNormals();
    const m = new T.MeshStandardMaterial({ map: mk(co), emissive: 0xffffff, emissiveMap: mk(em), emissiveIntensity: 1.5, roughness: 0.95 }), me = new T.Mesh(g, AFKPost.shine(m, 0.2)); me.name = 'smithy:coals'; return me;
  }
  // low flames: upright cards, the fire worked out in the shader
  function flames(T) {
    const g = new T.BufferGeometry(), P = [], A = [], I = [], L = [[-0.3, 0.04, 0.42, 0.34], [-0.08, -0.08, 0.5, 0.5], [0.16, 0.05, 0.46, 0.4], [0.36, -0.05, 0.36, 0.28], [0.02, 0.16, 0.5, 0.26]];
    L.forEach((f, n) => { const k = n * 4; for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { P.push(f[0] + x * f[2], y * f[3], f[1]); A.push(x + 0.5, y, n * 3.7); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aF', new T.Float32BufferAttribute(A, 3)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      vertexShader: 'attribute vec3 aF; varying vec3 vF; void main(){ vF = aF; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT; varying vec3 vF; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }'
        + ' void main(){ float y = vF.y, t = uT*1.5 + vF.z; vec2 q = vec2(vF.x*3.2 + vF.z, y*2.4 - t*1.6); float a = n(q)*0.6 + n(q*2.3 + 5.0)*0.28 + n(q*4.9)*0.12; float x = (vF.x - 0.5)*2.0 + (n(vec2(vF.z, y*1.7 - t)) - 0.5)*0.9*y;'
        + ' float b = (1.0 - x*x*(1.0 + 3.0*y))*(1.0 - y); float f = smoothstep(0.28, 0.95, b*0.95 + a*0.72 - 0.22 - y*0.25)*smoothstep(0.0, 0.1, y + 0.03); vec3 c = mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.62, 0.2), smoothstep(0.25, 0.95, f)); gl_FragColor = vec4(c*f*0.85, 1.0); }' });
    const me = new T.Mesh(g, m); me.name = 'smithy:flames'; me.renderOrder = 3; return me;
  }
  // water in the barrel; the bar in the fire, white-hot at its end; the glow in the ash hole
  function water(T, env) { const m = new T.Mesh(new T.CircleGeometry(0.255, 28).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x0a0f12, roughness: 0.08, metalness: 0.2, envMap: env, envMapIntensity: 1.6 })); m.position.set(4.72, 0.652, -2.42); return m; }
  function hotBar(T) {
    const hot = AFKPost.shine(new T.MeshBasicMaterial({ vertexColors: true, fog: false }), 0.35), bg = new T.BoxGeometry(0.62, 0.028, 0.034, 20, 1, 1), bp = bg.attributes.position, bc = new Float32Array(bp.count * 3);
    for (let i = 0; i < bp.count; i++) { const u = clamp(0.5 - bp.getX(i) / 0.62), e = sm(0.15, 0.95, u); bc[i * 3] = 0.06 + 1.0 * sm(0.05, 0.6, u); bc[i * 3 + 1] = 0.045 + 0.62 * e * e; bc[i * 3 + 2] = 0.04 + 0.22 * e * e * e; } bg.setAttribute('color', new T.BufferAttribute(bc, 3));
    const bar = new T.Mesh(bg, hot); bar.position.set(FX + 0.34, BED + 0.13, FZ - 0.5); bar.rotation.set(0, -0.75, 0.1); return bar;
  }
  function ashPit(T) {
    const ash = tex(T, 64, 64, (x) => { const g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, '#d04008'); g.addColorStop(0.3, '#6a1804'); g.addColorStop(0.75, '#160603'); g.addColorStop(1, '#070302'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    const pit = new T.Mesh(new T.PlaneGeometry(0.72, 0.5), new T.MeshBasicMaterial({ map: ash, fog: false })); pit.position.set(FX - 0.25, 0.25, FZ - 0.62); return pit;
  }
  function lowCoals(T, bed) { const low = new T.Mesh(bed.geometry, bed.material); low.scale.set(0.5, 0.9, 0.72); low.position.set(FX - 0.25, 0.012, FZ - 0.36); low.name = 'smithy:ash'; return low; }
  // how the fire breathes; sparks off it, a little smoke drawn up into the hood
  const breath = (t) => 0.9 + 0.07 * Math.sin(t * 2.1) + 0.05 * Math.sin(t * 7.3 + 1) * Math.sin(t * 3.1);
  function sparks(K) {
    const fx = FX * U, fz = (FZ - 0.72) * U, y0 = BED * U;
    K.drift({ n: 26, box: [fx - 0.3, y0, fz - 0.15, fx + 0.3, y0 + 0.62, fz + 0.24], vel: [0.02, 0.34, 0.02], sway: [0.07, 0.03, 0.05], swayF: 1.6, size: 0.007, col: 0xff6a1c, col2: 0xd02c04, k: 1.5, add: true, alpha: 1, tw: 9, twK: 0.5, ef: [0.12, 0.35, 0.12], lean: 0.12 });
    K.drift({ n: 9, box: [fx - 0.22, y0 + 0.12, fz - 0.1, fx + 0.22, y0 + 0.62, fz + 0.1], vel: [0, 0.16, 0], sway: [0.05, 0, 0.04], swayF: 0.6, size: 0.16, grow: 1.4, map: 'puff', col: 0x5a463a, col2: 0x2a221c, alpha: 0.26, ef: [0, 0.4, 0] });
  }
  // the evening through the window: a last light over dark hills, the glass a little uneven
  function dusk(T) {
    const t = tex(T, 256, 192, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#34466e'); g.addColorStop(0.45, '#7a86a8'); g.addColorStop(0.7, '#d8a47c'); g.addColorStop(0.78, '#e8b27c'); g.addColorStop(1, '#8a5a48'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (const [c, y0, k] of [['#4c4a5e', 0.76, 0.05], ['#26262f', 0.86, 0.08]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 2) x.lineTo(i, h * (y0 - k * (0.5 + 0.3 * Math.sin(i * 0.03 + y0 * 40) + 0.2 * Math.sin(i * 0.11 + y0 * 9) + (k > 0.06 ? 0.12 * Math.abs(Math.sin(i * 0.55)) : 0)))); x.lineTo(w, h); x.fill(); }
      for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,240,220,' + 0.03 * Math.abs(Math.sin(i * 7)) + ')'; x.fillRect((i * 53) % w, 0, 10, h); } });
    const me = new T.Mesh(new T.PlaneGeometry(1.15, 0.86), new T.MeshBasicMaterial({ map: t, color: 0xa8a8b4, fog: false })); me.position.set(7.35, 1.62, ZB + 0.03); me.name = 'smithy:dusk'; return me;
  }
  // soft shade where things stand on the floor, all in one mesh: [x, z, w, d]
  function shade(T, list) {
    const c = tex(T, 64, 64, (x) => { const d = x.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const e = (v) => sm(0, 0.36, 0.5 - Math.abs((v + 0.5) / 64 - 0.5)); d.data[(j * 64 + i) * 4 + 3] = 200 * e(i) * e(j); } x.putImageData(d, 0, 0); });
    const P = [], UV = [], I = []; list.forEach(([x, z, w, d], n) => { const k = n * 4; for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(x + a * w * 0.62, 0.008 + n * 0.0004, z + b * d * 0.62); UV.push((a + 1) / 2, (b + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const me = new T.Mesh(g, new T.MeshBasicMaterial({ map: c, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); me.renderOrder = 1; me.name = 'smithy:shade'; return me;
  }

  // ---- the props: q { o, s } goes in once its file is unpacked, its shaders linked and its pictures on the card; true when done with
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

  SC.REGIONS.afkSmithy = {
    name: 'The Smithy',
    look: { fog: 0x140d09, near: 5, far: 30 },
    build: function* (K) {
      const T = K.T, J = window.AFKJoinery, A = window.AFKProps, Q = [], t0 = performance.now(), root = new T.Group();
      if (A) for (const p of PROPS) { const q = { p, file: undefined }; Q.push(q); A.load(p[0]).then((g) => { q.file = g; }, () => { q.file = null; }); }
      const M = yield* J.mats(K, MATS); for (const k in TINT) M[k].m.color.setRGB(...TINT[k]); M.stone.m.normalScale.set(1.2, 1.2);
      // (dressed stone: the plaster's fine grain in grey; coal)
      M.cut = { m: M.plaster.m.clone(), s: [0.8, 0.8] }; M.cut.m.color.setRGB(0.17, 0.165, 0.165); M.coal = { m: new T.MeshStandardMaterial({ color: new T.Color(0.013, 0.013, 0.016), roughness: 0.42, vertexColors: true }), s: [1, 1] };
      const part = function* (name, seed, fn) { const B = J.maker(T, K.S, M, seed); yield* fn(B); yield; const g = B.done(); g.name = 'smithy:' + name; g.scale.setScalar(U); K.add(g, { cast: name !== 'shell' }); yield; };
      yield* part('shell', 501, shell); yield* part('forge', 502, forge); yield* part('things', 503, things);
      // the anvil (work3d.js's STATION.smithing)
      const wood = yield* K.surface('wood', { rep: [1 / 0.42, 1 / 1.7], vc: true, ns: 0.7, metal: 0, tint: [0.78, 0.74, 0.7] }), iron = yield* K.surface('iron', { rep: [2.2, 2.2], vc: true, env: 1.2, metal: 0.85 });
      K.anvil(0.72, 0.18, { rot: -0.35, wood, iron, scale: 0.62 }); yield;
      // the fire
      root.name = 'smithy:fire'; root.scale.setScalar(U); const bed = yield* coals(T); bed.position.set(FX, BED - 0.03, FZ - 0.76); root.add(bed); yield;
      const fl = flames(T); fl.position.set(FX, BED + 0.06, FZ - 0.72); root.add(fl); root.add(dusk(T)); root.add(shade(T, [[FX, FZ - 0.5, 2.9, 1.9], [5.45, -3.3, 2.0, 0.95], [7.35, -3.8, 2.1, 1.0], [-2.75, -2.9, 0.85, 0.9], [-4.75, -4.0, 1.8, 0.6], [4.72, -2.42, 0.75, 0.75], [6.3, -2.55, 0.62, 0.72], [-1.32, -3.8, 0.7, 0.7], [-1.95, -3.72, 0.6, 0.6], [-3.55, -3.8, 0.6, 0.6], [1.28, -3.82, 1.3, 0.9], [1.47, 0.36, 0.62, 0.62]])); yield;
      const pit = ashPit(T); root.add(water(T, K.envTex()), hotBar(T), pit, lowCoals(T, bed));
      K.add(root, { receive: true }); yield;
      const g1 = K.glowAt(FX * U, (BED + 0.28) * U, (FZ - 0.3) * U, 1.25, 0xff6a20, 0.42), g2 = K.glowAt((FX - 0.25) * U, 0.16 * U, (FZ + 0.03) * U, 0.5, 0xff5a18, 0.35), g3 = K.glowAt(-1.75 * U, 1.79 * U, (ZB + 0.66) * U, 0.5, 0xffb060, 0.5);
      K.light(FX * U, 1.3 * U, (FZ + 0.42) * U, 0xff7a30, 4.2, 5.5, 0.14); K.light(1.75 * U, 1.35 * U, -1.5 * U, 0xff9a5c, 0.35, 2.2, 0.1);
      K.light(-1.75 * U, 1.75 * U, (ZB + 0.95) * U, 0xffb060, 1.0, 3.6, 0.05); K.light(7.2 * U, 1.7 * U, (ZB + 0.9) * U, 0x90a8e0, 1.1, 3.4, 0); yield;
      // sparks off the fire, a little smoke drawn up into the hood, dust in the light
      sparks(K);
      K.motes({ n: K.n(44), x0: -2.6, x1: 4, z0: -1.9, z1: 0.8, y0: 0.15, y1: 1.3, col: 0xffc890, size: 0.007 }); yield;
      K.anim((t) => { const f = breath(t); fl.material.uniforms.uT.value = t; bed.material.emissiveIntensity = 1.65 * f; g1.material.opacity = 0.42 * f; g2.material.opacity = 0.35 * f; pit.material.color.setScalar(0.9 * f); });
      // the props whose files are here go in now; the others when they come (a file that never comes is left out)
      while (performance.now() - t0 < 2500 || Q.some((q) => q.file && !q.done)) { if (Q.map((q) => enter(K, q)).every(Boolean)) break; if (performance.now() - t0 > 9000) break; yield 'wait'; }
      if (!Q.every((q) => q.done)) K.anim(() => { const q = Q.find((q) => !q.done && q.file !== undefined); if (q) enter(K, q); });
    }
  };

  window.AFKSmithy = { U, ZB, FX, FZ, BED, FG, PIECES, tongs, hammer, blade, coals, flames, water, hotBar, ashPit, lowCoals, breath, sparks };
})();
