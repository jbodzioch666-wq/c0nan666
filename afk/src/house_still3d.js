/* ==========================================================================
 * DEPTHCRAWL AFK - house_still3d.js  (the hero's house: the still room, a stone undercroft; housekit3d.js says how a room is written)
 * ==========================================================================
 * The alchemist's still room of cookery3d.js at home: the same bench, still, furnace, jars and arches in the house's own stone, a level at a time.
 *   1  a sound bare vault: rough flags, shutters, a brazier with a pot, the bench with the mortar, the herb shelf, a few crocks and bunches
 *   2  the copper still over its fire, dressed slabs, a glazed window, shelves of labelled jars, glassware on the bench, the drying rail
 *   3  the rich room: the brick furnace and its retort, great bottles in wicker, the reading desk, casks of spirit, a carpet
 *   4  a master's: the distilling tower of glass and brass, the cauldron, shelves of finished draughts, books, a chequered floor, tall leaded panes, brass
 * What is in the glasses is what is brewed, its herbs the tier's (AFKCookery.home), as at the place in town.
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, C = window.AFKCookery && window.AFKCookery.STILL, CK = window.AFKCookery && window.AFKCookery.KITCHEN; if (!H || !C) return;
  const PI = Math.PI, { BZ, FZ, SPR, RISE, AX, AZ, BENCH, BENCH_Y, vessel, ROUND, CONE } = C, { U, YAW } = CK, Q = C.PIECES, KIT = H.kit, HT = 3.0, X0 = -6.1, X1 = 6.95;
  const BAYS = [[X0, -3.95], [-3.55, 0.12], [0.52, 4.12], [4.52, X1]], PIERS = [-3.75, 0.32, 4.32], WX = 5.72, SX = 3.12, SZ = -3.3, TX = -5.1, TZ = -3.55, LEAD = 0xffc078;
  const { bell, sm } = KIT, w = (x, z) => CK.local(BENCH, x, z), light = (x, z) => 0.62 + 0.36 * bell(x, 1.6, 2.4) * bell(z, -0.6, 2.4) + 0.3 * bell(x, AX, 1.5) * bell(z, -2.7, 1.6) + 0.34 * bell(x, WX - 0.6, 2.0) * bell(z, -2.4, 2.0);
  // the still room's glass, liquids and leaves under names of their own among the house's surfaces; W(B): a maker that knows them
  const OWN = ['ink', 'glass', 'j1', 'j2', 'j3', 'j4', 'j5', 'main', 'herbliq', 'herbleaf'], NAME = {}; OWN.forEach((n) => { NAME[n] = 'still:' + n; });
  const W = (B) => { const q = Object.create(B); for (const f of ['geo', 'box', 'cyl', 'lathe', 'sph', 'tor', 'tube']) q[f] = (m, ...a) => B[f](NAME[m] || m, ...a); return q; }, it = (k) => (B) => Q[k](W(B)), own = (fn) => (B) => fn(W(B));
  let live = null, brew = { tier: 1, kind: 'pot' };
  function stuffs({ T, K, P }) {
    if (!P.stillDyes) { const M = { leaf: P.mats.leaf }; P.stillDyes = C.glasses(K, M).map(([m, of, k, e]) => [m, of, k * (of === 'herb' ? 0.7 : 0.84), e * 0.8]); for (const n of OWN) { const m = M[n].m; m.name = 'still:' + n; P.mats['still:' + n] = M[n]; if (P.h) P.h.keep.add(m); } }
    live = C.brew(T, P.stillDyes); dye(P.now); return null;
  }
  function dye(d) { if (d && d.work === 'alchemy') brew = { tier: d.tier, kind: d.kind }; window.AFKCookery.home(live, brew.tier, brew.kind); }

  // ---- its own shell: the kit's floor, walls, window and doors, and before the back wall piers and round arches that bear a ceiling of oak
  function* undercroft(B, step) {
    const g = (b, k) => KIT.GREY(b, k * (step < 2 ? 0.94 : 1.02)); yield* C.vault(B, { bays: BAYS, a0: X0, a1: X1, c0: X0, c1: X1 - 0.2, h: HT, light, grey: g, stone: 'stone', back: 'stone' });
    for (const x of PIERS) {
      B.box('stone', 0.34, 0.2, 0.44, x, HT - 0.42, FZ + 0.2, 0, 0, 0, { col: g(B, 1) }); B.box('stone', 0.28, 0.16, 0.26, x, HT - 0.58, FZ + 0.12, 0, 0, 0, { col: g(B, 0.9) }); B.box('beam', 0.24, 0.26, 7, x, HT - 0.2, FZ + 3.4); if (step > 2) B.box('oak', 0.27, 0.03, 6.8, x, HT - 0.34, FZ + 3.4, 0, 0, 0, { col: [0.6, 0.55, 0.5] });
      if (step > 1) { B.box('stone', 0.58, 0.05, 0.68, x, SPR + 0.05, FZ - 0.24, 0, 0, 0, { col: g(B, 1.15) }); B.box('stone', 0.46, 0.05, 0.56, x, 0.145, FZ - 0.24, 0, 0, 0, { col: g(B, 1) }); }
      if (step > 2) { B.box('gold', 0.535, 0.022, 0.01, x, SPR - 0.02, FZ + 0.075); B.box('gold', 0.41, 0.014, 0.01, x, SPR - 0.13, FZ + 0.005); B.cyl('stone', 0.13, 0.13, 0.05, x, 1.95, FZ + 0.04, PI / 2, 0, 0, { seg: 26 }); B.tor('gold', 0.105, 0.008, x, 1.95, FZ + 0.068); for (let i = 0; i < 6; i++) B.sph('stone', 0.034, x + Math.cos(i * 1.047) * 0.058, 1.95 + Math.sin(i * 1.047) * 0.058, FZ + 0.07, [1, 1, 0.5], { seg: 9 }); B.sph('gold', 0.026, x, 1.95, FZ + 0.075, [1, 1, 0.6], { seg: 9 }); }
    }
    if (step > 2) for (const [a, b] of BAYS) { const x = (a + b) / 2, y = SPR + RISE + 0.13; B.box('stone', 0.2, 0.34, 0.1, x, y, FZ + 0.05, 0, 0, 0, { col: g(B, 1.2) }); B.sph('gold', 0.045, x, y, FZ + 0.1, [1, 1, 0.5], { seg: 12 }); } yield;
    for (let x = X0 + 0.35; x < X1; x += 0.62) if (!PIERS.some((q) => Math.abs(q - x) < 0.22)) B.box('beam', 0.1, 0.13, 7, x, HT - 0.06, FZ + 3.4); B.face('beam', { to: '-y', a0: X0, a1: X1, b0: BZ, b1: 5, at: HT, step: 1.5, ao: () => 0.5 });
  }
  const lamp = (r, key, x, y, k) => { r.make(key, (B) => { const z = FZ + 0.36; B.box('iron', 0.05, 0.16, 0.02, x, y + 0.02, FZ + 0.01); B.cyl('iron', 0.012, 0.012, 0.38, x, y + 0.04, FZ + 0.18, PI / 2); B.lantern(x, y, z); }); r.glow(key + 'g', x, y - 0.17, FZ + 0.4, 0.6, LEAD, 0.5); r.lamp(key + 'l', x, y - 0.1, FZ + 0.95, LEAD, k, 7.5, 0.05); };
  const flames = (r, key, L) => r.obj(key, ({ T }) => { const f = CK.flames(T, L, 'still:' + key); f.userData.tick = (t) => { f.material.uniforms.uT.value = t; }; return f; });
  const puff = (K, x, y, z, s, h, n, a, c) => K.drift({ n, box: [(x - s) * U, y * U, (z - s) * U, (x + s) * U, (y + h) * U, (z + s) * U], vel: [0.008, 0.06, 0], sway: [0.04, 0.01, 0.03], swayF: 0.6, size: 0.08, grow: 1.8, map: 'puff', col: c || 0xf0ece4, col2: 0xa8a49c, alpha: a, ef: [0.1, 0.4, 0.1] });
  const bench = (B, fn) => B.at(BENCH[0], 0, BENCH[1], YAW, fn);
  const band = (B, r, y, x, z, h) => B.lathe('brass', [[r, y - h], [r + 0.012, y - h * 0.7], [r + 0.012, y + h * 0.7], [r, y + h]], x, 0, z, 34);

  // the distilling tower: a brick foot with its fire, a copper boiler, three globes of glass between brass rings, a worm of copper into its tub
  function* tower(B0) {
    const B = W(B0), x = TX, z = TZ, R = 0.4; B.cyl('cut', R + 0.12, R + 0.14, 0.09, x, 0.045, z, 0, 0, 0, { seg: 30 }); B.cyl('mortar', R - 0.03, R - 0.03, 0.62, x, 0.4, z, 0, 0, 0, { seg: 28 });
    for (let j = 0; j < 9; j++) for (let i = 0, n = 15; i < n; i++) { const a = (i + (j % 2) * 0.5) / n * PI * 2, y = 0.125 + j * 0.0625, c = Math.sin(a), q = Math.cos(a); if (y > 0.18 && y < 0.5 && Math.abs(Math.atan2(c, q)) < 0.36) continue; B.box('brick', 2 * PI * R / n - 0.012, 0.055, 0.07, x + c * (R - 0.03), y, z + q * (R - 0.03), 0, a, 0, { col: CK.BRICK(B).map((v) => v * (0.75 + 0.3 * y)) }); }
    B.box('soot', 0.28, 0.33, 0.02, x, 0.33, z + R - 0.2); for (const s of [-1, 1]) B.box('iron', 0.028, 0.35, 0.05, x + s * 0.145, 0.33, z + R - 0.02); for (const y of [0.165, 0.5]) B.box('iron', 0.315, 0.03, 0.055, x, y, z + R - 0.02); CK.coals(B, x, 0.17, z + R - 0.09, 0.11, 0.07, 46, 0.8); yield;
    B.lathe('cut', [[0, 0.69], [R + 0.05, 0.69], [R + 0.06, 0.71], [R + 0.05, 0.74], [0, 0.74]], x, 0, z, 34);
    B.lathe('copper', [[0, 0.74], [0.27, 0.74], [0.33, 0.8], [0.35, 0.9], [0.33, 1.0], [0.24, 1.08], [0.13, 1.12], [0.1, 1.16], [0.1, 1.2], [0, 1.2]], x, 0, z, 40); band(B, 0.345, 0.88, x, z, 0.02); for (let i = 0; i < 20; i++) B.sph('brass', 0.009, x + Math.cos(i * 0.314) * 0.262, 1.063, z + Math.sin(i * 0.314) * 0.262, null, { seg: 6 });
    let y = 1.2; for (const [r, m, f] of [[0.17, 'main', 0.5], [0.14, 'herbliq', 0.46], [0.11, 'j1', 0.42]]) { B.lathe('brass', [[0.06, 0], [0.095, 0], [0.1, 0.015], [0.08, 0.03], [0.06, 0.04]], x, y, z, 28); vessel(B, ROUND(r, 0.055, 0.03), x, y + 0.02, z, m, f); y += 0.02 + r * 1.93 + 0.02; }
    B.lathe('brass', [[0, 0], [0.07, 0], [0.08, 0.014], [0.05, 0.04], [0.02, 0.07], [0.014, 0.12], [0, 0.13]], x, y, z, 26); yield;
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; B.cyl('brass', 0.009, 0.009, y - 0.7, x + Math.cos(a) * 0.25, 0.73 + (y - 0.7) / 2, z + Math.sin(a) * 0.25, 0, 0, 0, { seg: 9 }); B.sph('brass', 0.02, x + Math.cos(a) * 0.25, y + 0.05, z + Math.sin(a) * 0.25, null, { seg: 10 }); } for (const q of [1.58, 1.92]) B.tor('brass', 0.25, 0.008, x, q, z, PI / 2, 0, 0, null, { seg: 40 });
    // the worm: over the top and down in coils into a tub of cold water, its end over a bottle
    const cx = x + 0.86, L = [[x + 0.02, y + 0.05, z], [x + 0.24, y + 0.13, z + 0.04], [x + 0.55, y - 0.06, z + 0.08], [cx - 0.15, 1.5, z + 0.1]]; for (let i = 0; i <= 34; i++) { const a = PI + i * 0.66; L.push([cx + Math.cos(a) * 0.17, 1.36 - i * 0.021, z + 0.1 + Math.sin(a) * 0.17]); } B.tube('copper', L, 0.017, { n: 190, seg: 9 }); yield;
    B.barrel(cx, 0, z + 0.1, 0.29, 0.74, { open: 'navy' }); B.cyl('copper', 0.014, 0.014, 0.26, cx + 0.16, 0.3, z + 0.42, PI / 2 + 0.35, 0.2, 0); vessel(B, ROUND(0.085, 0.024, 0.07), cx + 0.2, 0, z + 0.6, 'main', 0.45);
  }
  function cauldron(B) {
    B.lathe('iron', [[0, 0.12], [0.18, 0.14], [0.31, 0.26], [0.34, 0.42], [0.29, 0.56], [0.32, 0.6], [0.31, 0.625], [0.27, 0.6], [0.25, 0.56], [0.3, 0.42], [0, 0.4]], CX, 0, CZ, 36); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; B.cyl('iron', 0.024, 0.016, 0.2, CX + Math.cos(a) * 0.2, 0.1, CZ + Math.sin(a) * 0.2, 0, 0, 0, { seg: 10 }); } for (const s of [-1, 1]) B.tor('iron', 0.05, 0.009, CX + s * 0.33, 0.53, CZ, 0, 0, 0, null, { seg: 18 }); band(B, 0.335, 0.4, CX, CZ, 0.016);
    B.lathe('potion', [[0.265, 0.545], [0.2, 0.55], [0, 0.551]], CX, 0, CZ, 30, 0, 0, 0, { col: [0.05, 0.24, 0.14] }); for (let i = 0; i < 7; i++) B.sph('potion', 0.012 + 0.008 * (i % 3), CX + Math.cos(i * 2.4) * 0.06 * Math.sqrt(i), 0.552, CZ + Math.sin(i * 2.4) * 0.06 * Math.sqrt(i), [1, 0.6, 1], { seg: 9, col: [0.1, 0.42, 0.26] }); B.tilt(CX + 0.12, 0.66, CZ + 0.02, 0.2, 0, -0.42, () => { B.cyl('oak', 0.012, 0.014, 0.72, 0, 0.12, 0); });
  }
  const CX = -2.35, CZ = -2.45;
  // finished draughts in rows on two shelves with a rail, each glass its own colour
  const BREW = [[0.5, 0.04, 0.03], [0.06, 0.28, 0.1], [0.06, 0.12, 0.42], [0.6, 0.3, 0.03], [0.28, 0.06, 0.36], [0.05, 0.34, 0.34], [0.5, 0.42, 0.24]];
  function draughts(B0) {
    const B = W(B0), z = BZ + 0.05, x0 = -1.72; for (const y of [1.3, 1.65, 2.0]) { const l = y > 1.9 ? 0.42 : 0.5, x = x0 + (y > 1.9 ? 0.04 : 0); B.box('dark', l, 0.03, 0.2, x, y, z + 0.1); B.cyl('brass', 0.005, 0.005, l, x, y + 0.055, z + 0.195, 0, 0, PI / 2, { seg: 7 }); for (let i = 0, n = y > 1.9 ? 3 : 4; i < n; i++) { const px = x + (i - (n - 1) / 2) * 0.115, k = (i * 3 + Math.round(y * 9)) % 7; B.flask(px, y + 0.016, z + 0.1, 0.042, 0.17 + 0.02 * (i % 2), BREW[k], i % 2 ? 'tall' : null); } }
  }
  // an alchemist's chart: circles, the seven signs and a plant drawn in ink on a hung sheet
  function chart(B0) {
    const B = W(B0), x = -0.62, y = 1.62, z = BZ + 0.06, a = 0.72, h = 0.86; B.box('paper', a, h, 0.006, x, y, z, 0, 0, 0, { col: [0.62, 0.53, 0.38] }); for (const s of [-1, 1]) B.cyl('dark', 0.018, 0.018, a + 0.1, x, y + s * h / 2, z + 0.004, 0, 0, PI / 2); B.tube('straw', [[x - 0.3, y + h / 2, z], [x, y + h / 2 + 0.14, z], [x + 0.3, y + h / 2, z]], 0.004, { n: 12 });
    for (const q of [0.27, 0.25, 0.14]) B.tor('ink', q, 0.0022, x, y + 0.08, z + 0.004, 0, 0, 0, null, { seg: 48 }); for (let i = 0; i < 7; i++) { const t = i * 0.8976 + 0.4, px = x + Math.cos(t) * 0.195, py = y + 0.08 + Math.sin(t) * 0.195; B.tor('ink', 0.026, 0.0022, px, py, z + 0.004, 0, 0, 0, i % 2 ? 4.2 : null, { seg: 18 }); B.box('ink', 0.004, 0.03, 0.001, px, py - 0.03, z + 0.004); if (i % 3) B.box('ink', 0.022, 0.004, 0.001, px, py - 0.032, z + 0.004); } for (let i = 0; i < 3; i++) B.box('ink', 0.24, 0.004, 0.001, x, y + 0.08, z + 0.004, 0, 0, i * PI / 3);
    B.box('ink', 0.004, 0.14, 0.001, x, y - 0.31, z + 0.004); for (let i = 0; i < 6; i++) B.sph('ink', 0.02, x + (i % 2 ? 1 : -1) * 0.026, y - 0.34 + Math.floor(i / 2) * 0.04, z + 0.003, [1, 0.45, 0.05], { seg: 10, rz: (i % 2 ? 1 : -1) * 0.6 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) B.box('ink', 0.13 + 0.04 * ((i * 7) % 3) / 3, 0.0035, 0.001, x + s * 0.21, y - 0.27 - i * 0.026, z + 0.004);
  }
  function chandelier(B) {
    const x = 1.9, z = -1.9, y = 2.3; for (let i = 0; i < 3; i++) { const q = i * 2.094; B.cyl('iron', 0.006, 0.006, 0.5, x + Math.cos(q) * 0.2, y + 0.24, z + Math.sin(q) * 0.2, Math.sin(q) * -0.72, 0, Math.cos(q) * 0.72); } B.cyl('iron', 0.01, 0.01, 0.4, x, 2.72, z); B.tor('brass', 0.4, 0.02, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); for (let i = 0; i < 4; i++) B.cyl('brass', 0.009, 0.009, 0.8, x, y, z, PI / 2, i * PI / 4 + 0.2, 0);
    for (let i = 0; i < 8; i++) { const q = i * PI / 4 + 0.2, a = x + Math.cos(q) * 0.4, b = z + Math.sin(q) * 0.4; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0.016, 0.04], [0, 0.04]], a, y + 0.015, b, 14); B.cyl('wax', 0.013, 0.014, 0.09, a, y + 0.09, b); B.lick(a, y + 0.137, b, 1); }
  }

  H.room('still', {
    wing: 'stone', size: { x0: X0, x1: X1, zb: BZ, h: HT },
    middle: 1.6,
    step: (lv) => [0, 1, 2, 2, 3][lv],
    shell: (lv) => ({ floor: ['flags', 'flags', 'slabs', 'slabs', 'chequer'][lv], win: [lv < 2 ? [WX, 1.55, 0.86, 0.9] : lv < 4 ? [WX, 1.55, 1.05, 1.0] : [WX, 1.52, 1.16, 1.2]], posts: PIERS, light: lv < 2 ? (x, z) => 0.8 * light(x, z) : light }),
    walls(r, lv, d, step) {
      r.obj('shell:stuffs', stuffs, { shell: true }); r.shell(step); for (const k in r.L) if (/^shell:frame/.test(k)) delete r.L[k];
      r.make('shell:vault:' + Math.max(1, step), function* (B) { yield* undercroft(B, step); }, { shell: true });
    },
    // (deep in the ground: the stone cooler than upstairs, the fires warmer for it)
    light: (lv) => { const k = [0.42, 0.7, 0.88, 0.9, 0.94][lv], h = [0.6, 0.86, 1, 1, 1.04][lv]; return { hemi: [0xc0ccdf, 0x3a3634, 0.42 * h], key: [0xf6e2ca, 0.54 * k], rim: [0xa8b8e0, 0.8 * k], torch: 0.18, sun: 0.24 * k }; },
    level(r, lv, d) {
      const bc = w(0.04, 0.62), lp = w(0.06, 0.56), cd = w(0.33, 1.28);
      // ---- what alchemy needs is here from the first day: the bench, a fire, herbs, a shelf
      r.make('bench', it('table')); r.shade('bench', bc[0], bc[1], 1.7, 1.2); r.make('herbs', it('herbs')); r.make('book', it('book')); r.make('candle', it('candle')); r.glow('candle', cd[0], BENCH_Y + 0.34, cd[1], 0.5, LEAD, 0.42);
      r.prop('herbshelf', 'herb_shelf', -2.5, 0, BZ + 0.06, 0); r.shade('herbshelf', -2.5, -4.15, 1.3, 0.7); r.make('broom', (B) => B.broom(0.36, FZ + 0.16, 0.1));
      lamp(r, 'lamp', 0.32, 1.98, lv < 2 ? 1.7 : 1.1); r.lamp('day', WX - 0.5, 1.7, BZ + 1.5, 0xffe2c0, [0, 0.9, 1.3, 1.3, 1.4][lv], 8.5, 0);
      r.air('motes', (K) => K.motes({ n: K.n(34), x0: 1.6, x1: 3.2, z0: -1.9, z1: -0.6, y0: 0.1, y1: 1.05, col: 0xffe4b8, size: 0.006 }));
      const F = [[cd[0], BENCH_Y + 0.302, cd[1], 0.028, 0.075]];
      if (lv === 1) {
        r.make('one', own((B) => bench(B, () => { vessel(B, ROUND(0.085, 0.026, 0.09), 0.06, BENCH_Y + 0.012, 0.6, 'main', 0.42); B.tor('straw', 0.05, 0.012, 0.06, BENCH_Y + 0.012, 0.6, PI / 2); B.jar(0.02, BENCH_Y, 0.92, 0.06, 0.13, 'clay', 'cloth'); B.bottle(0.24, BENCH_Y, 1.0, 0.038, 0.2, 'clay'); })));
        r.make('brazier', (B) => { B.lathe('iron', [[0, 0.36], [0.16, 0.38], [0.25, 0.46], [0.27, 0.52], [0.25, 0.52], [0.15, 0.42], [0, 0.4]], AX, 0, AZ, 30); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; B.tube('iron', [[AX + Math.cos(a) * 0.25, 0.5, AZ + Math.sin(a) * 0.25], [AX + Math.cos(a) * 0.2, 0.3, AZ + Math.sin(a) * 0.2], [AX + Math.cos(a) * 0.29, 0.005, AZ + Math.sin(a) * 0.29]], 0.013, { n: 12 }); } CK.coals(B, AX, 0.42, AZ, 0.18, 0.18, 110, 0.7); for (let i = -1; i < 2; i++) B.cyl('iron', 0.007, 0.007, 0.54, AX, 0.545, AZ + i * 0.09, 0, 0, PI / 2, { seg: 7 }); B.lathe('copper', [[0, 0], [0.12, 0], [0.145, 0.03], [0.14, 0.13], [0.15, 0.14], [0.135, 0.14], [0.13, 0.03], [0, 0.02]], AX, 0.552, AZ, 30); B.tor('iron', 0.14, 0.006, AX, 0.68, AZ, 0, 0.3, 0, PI, { seg: 20 }); });
        flames(r, 'flames1', F.concat([[AX - 0.08, 0.42, AZ + 0.12, 0.2, 0.22], [AX + 0.09, 0.42, AZ + 0.14, 0.18, 0.2]])); r.glow('fire', AX, 0.5, AZ + 0.2, 1.1, 0xff7228, 0.4); r.lamp('fire', AX + 0.1, 0.85, AZ + 0.8, 0xff8a44, 1.1, 6, 0.13); r.shade('fire', AX, AZ, 0.8, 0.8);
        r.make('shelf1', (B) => { B.shelf(1.75, 1.3, BZ + 0.03, 1.5, 0.24, 1, 0.3, 'old'); [[1.12, 'stoneware', 0.08, 0.2, 'cloth'], [1.34, 'clay', 0.065, 0.15, 'cloth'], [1.56, 'glazed', 0.07, 0.19, true], [1.98, 'clay', 0.075, 0.17, true], [2.24, 'stoneware', 0.06, 0.14, 'cloth']].forEach((q) => B.jar(q[0], 1.316, BZ + 0.16, q[2], q[3], q[1], q[4])); });
        r.make('line', own((B) => { B.tube('straw', [[0.62, 2.12, -3.95], [1.6, 2.04, -3.93], [2.8, 2.05, -3.93], [4.02, 2.12, -3.95]], 0.006, { n: 24 }); [['herbleaf', [0.75, 0.75, 0.75]], ['leaf', [0.2, 0.17, 0.07]], ['herbleaf', [0.75, 0.75, 0.75]]].forEach((q, i) => C.dried(B, q[0], 1.3 + i * 0.52, 2.08, -3.93, 0.36, q[1])); }));
        r.make('floor1', (B) => { B.sack(3.35, 0, -3.75, 0.25, 0.62, { m: 'sacking' }); B.crate(2.65, 0, -3.85, 0.62, 0.36, 0.42, 0.06, 'old'); B.jar(2.62, 0.38, -3.85, 0.1, 0.24, 'stoneware', 'cloth'); B.logs(-5.1, 0, -4.05, 1.1, 4, 0.065, 0.5); B.stool(4.95, -2.95, 0.46, 'old'); B.barrel(6.35, 0, -3.85, 0.27, 0.72, { open: 'navy', m: 'old' }); B.crate(5.3, 0, -3.95, 0.7, 0.4, 0.46, -0.06, 'old'); }); r.shade('logs', -5.1, -4.0, 1.3, 0.7); r.shade('sack', 3.0, -3.8, 1.2, 0.65); r.shade('stool', 4.95, -2.95, 0.42, 0.42); r.shade('barrel', 6.35, -3.85, 0.7, 0.65); r.shade('crate', 5.3, -3.95, 0.85, 0.6);
        r.air('steam1', (K) => puff(K, AX, 0.72, AZ, 0.07, 0.5, 6, 0.2)); return;
      }
      // ---- 2: the copper still, jars, glass
      r.prop('still', 'copper_still', SX, 0, SZ, -0.1, { scale: 1.05, none: (B) => { B.lathe('copper', [[0, 0.42], [0.2, 0.42], [0.34, 0.55], [0.37, 0.75], [0.3, 0.98], [0.13, 1.1], [0.1, 1.2], [0.15, 1.3], [0, 1.45]], 0, 0, 0, 32); B.box('stone', 0.7, 0.42, 0.7, 0, 0.21, 0); } }); r.shade('still', SX, SZ, 1.6, 1.4); r.glow('still', SX - 0.18, 0.24, SZ + 0.5, 0.8, 0xff7a28, 0.4);
      lamp(r, 'lamp2', 4.32, 1.98, 0.9); r.make('jars', it('jars')); r.make('dried', it('dried')); r.make('alembic', it('alembic')); r.make('vials', it('vials')); r.make('crocks', it('crocks')); r.shade('crocks', -0.25, -3.78, 0.75, 0.5); r.make('charcoal', it('charcoal')); r.shade('charcoal', -1.75, -3.0, 0.42, 0.42);
      F.push([lp[0], BENCH_Y + 0.07, lp[1], 0.045, 0.09]);
      if (lv === 2) {
        r.make('hob', (B) => { const y = 0.52; B.at(AX, 0, AZ - 0.2, 0, () => { B.at(0, 0, 0.36, 0, () => CK.brickwork(B, 0.9, y - 0.06, [[0, 0.17, 0.2]])); for (const s of [-1, 1]) B.at(s * 0.45, 0, 0, s * PI / 2, () => CK.brickwork(B, 0.72, y - 0.06)); B.box('soot', 0.36, 0.38, 0.02, 0, 0.19, 0.12); B.box('cut', 0.98, 0.07, 0.8, 0, y - 0.03, 0, 0, 0, 0, { col: [1.1, 1.08, 1.04] }); CK.coals(B, 0, 0.02, 0.25, 0.13, 0.08, 50, 0.75); B.lathe('copper', [[0, 0], [0.14, 0], [0.17, 0.04], [0.16, 0.16], [0.172, 0.17], [0.155, 0.17], [0.15, 0.04], [0, 0.03]], -0.16, y, 0.05, 32); B.tor('iron', 0.16, 0.006, -0.16, y + 0.16, 0.05, 0, 0.3, 0, PI, { seg: 20 }); B.jar(0.26, y, 0.05, 0.085, 0.2, 'stoneware', 'cloth'); }); });
        F.push([AX - 0.04, 0.03, AZ + 0.1, 0.18, 0.24], [AX + 0.06, 0.03, AZ + 0.12, 0.16, 0.2]); r.glow('fire2', AX, 0.2, AZ + 0.3, 0.8, 0xff7228, 0.4); r.lamp('fire2', AX + 0.1, 0.6, AZ + 0.9, 0xff8a44, 0.8, 5, 0.13); r.shade('hob', AX, AZ - 0.2, 1.1, 1.0);
        r.make('under', (B) => { B.table(WX, BZ + 0.75, 1.3, 0.55, 0.78, 'square', 'oak'); B.stool(WX - 0.55, -2.95, 0.46, 'oak'); B.bookstack(WX + 0.4, 0.78, BZ + 0.72, 3, 0.8); B.openbook(WX - 0.1, 0.785, BZ + 0.8, 0.95, 0.1); B.bottle(WX - 0.5, 0.78, BZ + 0.7, 0.035, 0.18, 'glazed'); B.barrel(-4.6, 0, -3.75, 0.28, 0.76); B.sack(-5.25, 0, -3.8, 0.25, 0.62); }); r.shade('under', WX, BZ + 0.75, 1.45, 0.75); r.shade('stool2', WX - 0.55, -2.95, 0.42, 0.42); r.shade('store', -4.9, -3.78, 1.3, 0.7);
        flames(r, 'flames2', F); r.air('steam2', (K) => { puff(K, AX - 0.16, 0.7, AZ - 0.1, 0.07, 0.5, 6, 0.2); puff(K, SX + 0.58, 0.9, -3.0, 0.08, 0.6, 7, 0.22); }); return;
      }
      // ---- 3: the rich still room
      r.make('furnace', it('furnace')); r.shade('furnace', AX, AZ, 1.05, 1.05); r.shade('drip', AX + 0.5, AZ + 0.08, 0.4, 0.4); r.make('demijohns', it('demijohns')); r.shade('demijohns', 1.35, -3.68, 1.2, 0.7); r.make('scales', it('scales'));
      F.push([AX - 0.03, 0.33, AZ + 0.26, 0.2, 0.26], [AX + 0.05, 0.33, AZ + 0.28, 0.16, 0.2]); r.glow('fire3', AX, 0.48, AZ + 0.42, 1.2, 0xff7228, 0.42); r.lamp('fire3', AX + 0.1, 0.75, AZ + 0.85, 0xff7c34, 1.0, 6, 0.13);
      r.prop('desk', 'reading_desk', 5.95, 0, -3.2, -0.2, { scale: 0.95 }); r.shade('desk', 5.95, -3.2, 1.6, 1.0); r.make('deskstool', (B) => { B.stool(4.85, -2.6, 0.5, 'dark'); }); r.shade('deskstool', 4.85, -2.6, 0.45, 0.45); r.prop('potions', 'rl_goods_potions', 4.42, 0, -3.35, -0.2, { scale: 0.85 }); r.shade('potions', 4.42, -3.35, 0.75, 0.55);
      r.air('steam3', (K) => { puff(K, AX + 0.5, 1.02, AZ + 0.08, 0.05, 0.5, 6, 0.22); puff(K, SX + 0.58, 0.9, -3.0, 0.08, 0.6, 7, 0.22); });
      const [a, b] = KIT.cloth(d);
      if (lv === 3) {
        r.make('casks', it('casks')); r.shade('casks', -4.95, -3.85, 1.2, 0.95); r.make('bottles', it('bottles')); r.shade('bottles', -4.15, -3.35, 0.6, 0.5); r.make('rug', (B) => B.rug(3.4, -1.65, 2.2, 1.15, -0.03, 'violet', 'brown', 'ochre')); flames(r, 'flames3', F); return;
      }
      // ---- 4: a master's
      r.make('tower', tower); r.shade('tower', TX, TZ, 1.2, 1.2); r.shade('worm', TX + 0.86, TZ + 0.12, 0.8, 0.8); F.push([TX - 0.03, 0.19, TZ + 0.32, 0.22, 0.28], [TX + 0.06, 0.19, TZ + 0.34, 0.18, 0.22]); r.glow('fire4', TX, 0.36, TZ + 0.5, 1.1, 0xff7228, 0.42); r.glow('globes', TX, 1.5, TZ, 1.2, 0xffd8a0, 0.14);
      r.make('cauldron', cauldron); r.shade('cauldron', CX, CZ, 0.85, 0.85); r.glow('brew', CX, 0.66, CZ, 0.9, 0x50e0a0, 0.26); r.lamp('brew', CX, 0.95, CZ + 0.15, 0x60e0a0, 0.45, 3.4, 0.08); r.make('draughts', draughts); r.make('chart', chart);
      r.make('chandelier', chandelier); r.glow('chandelier', 1.9, 2.42, -1.9, 1.3, 0xffb868, 0.2); r.lamp('chandelier', 1.9, 2.0, -1.6, 0xffbe78, 1.3, 8, 0.03);
      r.make('carpet', (B) => { B.rug(3.6, -1.6, 2.7, 1.4, -0.03, a, 'brown', b); B.rug(-1.0, -1.75, 2.0, 1.05, 0.03, 'violet', 'brown', 'ochre'); }); r.make('banners', (B) => { for (const x of [PIERS[0], PIERS[2]]) KIT.banner(B, x, SPR - 0.14, FZ + 0.05, 0.33, 0.84, a, b); });
      r.make('spines', (B) => { B.bookstack(6.6, 0, -2.35, 5, 1.0); B.bookstack(5.0, 0, -3.95, 4, 1.05); }); r.air('green', (K) => puff(K, CX, 0.6, CZ, 0.14, 0.7, 8, 0.2, 0xa8f0c8)); flames(r, 'flames4', F);
    },

    // the bench with the hero at it before the fires; on a phone the hero and the still
    view: { at: [1.85, 1.24, -2.5], from: [1.65, 2.35, 6.2], w: 7, h: 3.25, narrow: { at: [1.55, 1.02, -1.2], from: [1.9, 2.0, 6.2], w: 3.4, h: 2.4 } },
    stand: () => ({ trade: 'alchemy', at: BENCH, yaw: YAW, via: [[0.4, -1.0]] }),
    aisle: -1.35,
    work: { alchemy: { at: BENCH, yaw: YAW, via: [[0.4, -1.0]], view: { at: [1.75, 1.04, -0.9], from: [2.1, 1.95, 5.4], w: 4.6, h: 2.3, narrow: { at: [1.2, 0.98, -0.5], from: [1.5, 1.8, 5.0], w: 2.4, h: 2.3 } } } },
    tick(P, d) { dye(d); const t = P.t; P.mats.ember.m.emissiveIntensity = 0.6 * (0.9 + 0.07 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1 + 1) * Math.sin(t * 3.3)); },
    glimpse(B) { B.shelf(0, 1.0, 0.03, 1.2, 0.22, 3, 0.36, 'dark'); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const x = -0.46 + i * 0.185, y = 1.02 + j * 0.36; if ((i + j) % 3 === 1) B.jar(x, y, 0.14, 0.06, 0.17, ['clay', 'glazed', 'stoneware'][i % 3], 'cloth'); else B.flask(x, y, 0.14, 0.05, 0.18, BREW[(i + j * 2) % 7], i % 2 ? 'tall' : null); } B.table(0, 0.42, 1.2, 0.5, 0.8, 'square', 'oak'); B.lathe('copper', [[0, 0], [0.12, 0], [0.16, 0.06], [0.14, 0.2], [0.05, 0.28], [0.05, 0.34], [0, 0.36]], 0.1, 0.8, 0.42, 26); }
  });
})();
