/* ==========================================================================
 * DEPTHCRAWL AFK - house_loom3d.js  (the hero's house: the loom room; housekit3d.js says how a room is written)
 * ==========================================================================
 * The tailor's shop of finecraft3d.js at home, in the timber wing: its pieces, the cutting table where work3d.js has it, the cloth in the tier that is
 * worked. A level at a time:
 *   1  bare boards, the loom with its cloth, a trestle to cut on, shears, a crate of yarn, a few rolls, two pegs
 *   2  a planed floor and dado: a proper table with thread and pins, candles, the first two rows of the cloth case, the rail of clothes, the yarn basket, a rug
 *   3  the big window with its seat and curtains, both cases full, hat boxes, skeins, a coat growing on its form, the armchair, a knotted carpet
 *   4  a master's room: panels and parquet, a robe on a second form, the fitting corner with its glass, a hanging over the loom, a ring of candles, the finer carpet
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, F = window.AFKFinecraft; if (!H || !F) return;
  const PI = Math.PI, C = F.TAILOR, Q = C.PIECES, ZB = C.ZB, KIT = H.kit, CANDLE = KIT.CANDLE, AT = C.AT, TOP = C.TOP, YAW = C.YAW, TURN = YAW + 0.17;
  const X0 = -6.7, X1 = 9.4, W = C.WIN, LOOM = [-2.95, -2.95, 0.42];
  const own = (fn) => (B) => { F.stuffs(B.M, B.T); return fn(B); }, on = (fn) => own((B) => B.at(AT[0], 0, AT[1], TURN, () => fn(B, TOP)));
  const near = (x, z) => 0.66 + 0.4 * KIT.bell(x, 2.2, 3.2) * KIT.bell(z, -1.9, 2.6) + 0.2 * KIT.bell(x, LOOM[0], 2.0) * KIT.bell(z, LOOM[1], 1.8) + 0.12 * KIT.bell(x, 7.2, 1.8);
  const wins = (lv) => [lv < 2 ? [W.x, 1.62, 1.3, 1.0] : lv < 3 ? [W.x, 1.58, 1.7, 1.24] : [W.x, W.y, W.w, W.h]];
  // the bench built under the big window, panelled
  function sill(B) {
    const y0 = W.y - W.h / 2, w = W.w + 0.5, n = 4; B.box('oak', w, 0.05, 0.52, W.x, y0 - 0.12, ZB + 0.26); B.box('dark', w - 0.1, y0 - 0.17, 0.03, W.x, (y0 - 0.17) / 2, ZB + 0.42);
    for (let i = 0; i <= n; i++) B.box('oak', 0.1, y0 - 0.16, 0.045, W.x - w / 2 + 0.1 + (w - 0.2) * i / n, (y0 - 0.16) / 2, ZB + 0.44); for (const y of [0.07, y0 - 0.21]) B.box('oak', w - 0.1, 0.12, 0.042, W.x, y, ZB + 0.438); for (const s of [-1, 1]) B.box('oak', 0.04, y0 - 0.16, 0.44, W.x + s * (w / 2 - 0.04), (y0 - 0.16) / 2, ZB + 0.22);
  }
  // rolls of cloth stood against the wall
  const rolls = (B, x, z, L) => L.forEach((m, i) => { const l = 1.1 - 0.13 * ((i * 2) % 3), r = 0.062 + 0.008 * (i % 2); C.roll && B.tilt(x + i * 0.17, l / 2 + 0.012, z + 0.03 * (i % 2), -0.13, 0, 0.05 * (i % 3 - 1), () => { B.cyl(m, r, r, l, 0, 0, 0, 0, 0, 0, { seg: 20 }); B.cyl('pale', 0.012, 0.012, l + 0.05, 0, 0, 0, 0, 0, 0, { seg: 8 }); for (let k = 1; k < 4; k++) B.tor(m, r * k / 4, r * 0.09, 0, l / 2, 0, PI / 2, 0, k, null, { seg: 16, col: [0.7, 0.7, 0.7] }); }); });
  // a ring of candles on a rod from the beam
  function ring(B, x, y, z, top) {
    for (let i = 0; i < 3; i++) { const q = i * 2.094; B.cyl('brass', 0.006, 0.006, 0.62, x + Math.cos(q) * 0.2, y + 0.3, z + Math.sin(q) * 0.2, Math.sin(q) * -0.62, 0, Math.cos(q) * 0.62); } B.cyl('brass', 0.009, 0.009, top - y - 0.52, x, (top + y + 0.52) / 2, z); B.tor('brass', 0.42, 0.02, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); B.sph('brass', 0.05, x, y - 0.02, z);
    for (let i = 0; i < 4; i++) B.cyl('brass', 0.009, 0.009, 0.84, x, y, z, PI / 2, i * PI / 4 + 0.2, 0); for (let i = 0; i < 8; i++) { const q = i * PI / 4 + 0.2, u = x + Math.cos(q) * 0.42, v = z + Math.sin(q) * 0.42; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0.016, 0.04], [0, 0.04]], u, y + 0.018, v, 14); B.cyl('wax', 0.013, 0.014, 0.09, u, y + 0.093, v); B.lick(u, y + 0.14, v, 1); }
  }
  const rug = (w, d, cols, seed, x, z, ry) => ({ T }) => { const g = new T.Group(), c = F.carpet(T, w, d, cols, seed); c.scale.setScalar(1); c.position.set(x, 0.004, z); c.rotation.y = ry; g.add(c); return g; };

  H.room('loom', {
    wing: 'timber', size: { x0: X0, x1: X1, zb: ZB, h: 3.0 },
    middle: 1.0,
    step: (lv) => [0, 1, 2, 2, 3][lv],
    shell: (lv) => ({ win: wins(lv), posts: [-1.72, 1.2, 4.3], skip: lv > 2 ? [[W.x - 1.42, W.x + 1.42]] : [], light: near }),

    level(r, lv, d) {
      const p = C.place, tb = p(0.55, 0.36), c1 = p(0.72, -0.06), c2 = p(1.17, 0.32), [a, b] = KIT.cloth(d);
      // ---- the loom, the table, what tailoring needs (the cloth in the hero's hands is benchwork3d.js's)
      r.make('loom', own(Q.loom)); r.shade('loom', LOOM[0], LOOM[1], 1.8, 1.5); r.shade('loomseat', -2.53, -2.02, 1.25, 0.5);
      r.bench('cloth', 'tailoring', AT[0], AT[1], YAW); r.make('shears', on((B) => { B.at(0, 0, 0, 0, () => C.shears(B, 0.02, TOP + 0.004, 0.62, 1.95, 1.05)); B.box('linen', 0.034, 0.008, 0.02, 0.1, TOP + 0.004, 0.5, 0, 0.5, 0, { col: [1.3, 1.3, 1.3] }); })); r.shade('table', tb[0], tb[1], 1.75, 1.5);
      r.lamp('day', W.x - 0.4, 1.7, ZB + 1.5, 0xffdca4, [0, 1.7, 2.1, 2.7, 2.9][lv], 9, 0); r.lamp('loom', -2.4, 1.85, -1.7, 0xffc88c, [0, 0.8, 1.1, 1.3, 1.4][lv], 6, 0);
      if (lv === 1) {
        r.make('trestle', on((B, h) => { B.table(0.55, 0.36, 1.42, 1.06, h, 'trestle', 'old'); C.folded(B, 0.95, h, -0.12, 0.42, 0.3, 0.09, 3, ['linen', 'tier', 'brown']); C.spool(B, 0.6, h, 0.72, 'linen', 1.3); C.spool(B, 0.68, h, 0.66, 'brown', 1.3); })); r.stick('c1', c2[0], TOP, c2[1], 0.12, 'dish'); r.lamp('table', c2[0], TOP + 0.6, c2[1] + 0.2, 0xffb868, 1.0, 5, 0.05);
        r.make('rolls', own((B) => rolls(B, -0.7, ZB + 0.24, ['linen', 'brown', 'tier', 'linen']))); r.shade('rolls1', -0.45, ZB + 0.24, 0.95, 0.4);
        r.make('crate', (B) => { B.crate(0.5, 0, ZB + 0.42, 0.66, 0.4, 0.46, 0.06, 'old'); for (let i = 0; i < 7; i++) B.sph(['linen', 'brown', 'ochre'][i % 3], 0.085, 0.3 + (i % 4) * 0.135, 0.4 + 0.03 * (i % 2), ZB + 0.34 + (i > 3 ? 0.15 : 0), null, { seg: 14 }); B.stool(4.3, -2.7, 0.44, 'old'); B.crate(5.6, 0, ZB + 0.45, 0.85, 0.5, 0.5, -0.05, 'old'); C.folded(B, 5.6, 0.52, ZB + 0.26, 0.5, 0.34, 0.14, 4, ['linen', 'brown']); }); r.shade('crate', 0.5, ZB + 0.42, 0.8, 0.6); r.shade('stool1', 4.3, -2.7, 0.45, 0.45); r.shade('crate2', 5.6, ZB + 0.45, 1.0, 0.65);
        r.make('pegs', (B) => { B.box('old', 1.5, 0.1, 0.035, 5.75, 1.93, ZB + 0.05); for (let i = 0; i < 4; i++) B.cyl('dark', 0.013, 0.016, 0.12, 5.2 + i * 0.37, 1.93, ZB + 0.11, PI / 2 - 0.2); C.hung(B, 5.38, 1.98, ZB + 0.2, 'brown', 0.85, 0.17); C.hung(B, 6.12, 1.98, ZB + 0.2, 'linen', 0.75, 0.17); });
        r.bracket('lamp', 4.3, 2.0, ZB, 1.2); r.make('broom', (B) => B.broom(7.4, ZB + 0.3, 0.2)); return;
      }
      // ---- 2: a tailor's own room
      r.make('table', on((B) => { B.at(0, 0, 0, 0, () => { B.table(0.55, 0.36, 1.42, 1.06, TOP, 'square', 'oak'); B.box('oak', 1.4, 0.03, 1.04, 0.55, TOP - 0.0175, 0.36, 0, 0, 0, { col: [0.75, 0.75, 0.75] }); }); }));
      r.make('threads', own(Q.threads)); r.make('pins', own(Q.pins)); r.stick('c1', c1[0], TOP, c1[1], 0.13); r.stick('c2', c2[0], TOP, c2[1], 0.11); r.lamp('table', (c1[0] + c2[0]) / 2, TOP + 0.6, (c1[1] + c2[1]) / 2 + 0.15, 0xffb868, 1.4, 6, 0.05);
      r.make('lowCase:' + (lv > 2 ? 4 : 2), own((B) => { Q.lowCase(B, lv > 2 ? 4 : 2); if (lv < 3) C.folded(B, -0.9, 0.9, ZB + 0.16, 0.5, 0.34, 0.16, 4, ['blue', 'linen', 'tier']); })); r.shade('lowCase', -0.27, ZB + 0.34, 2.6, 0.7);
      r.make('rail:' + (lv > 2 ? 7 : 4), (B) => Q.rail(B, lv > 2 ? 7 : 4)); r.shade('rail', -4.95, -2.9, 1.9, 0.6); r.prop('yarn', 'yarn_basket', 2.35, 0, -2.3, 0.4, { scale: 0.95, none: (B) => B.basket(0, 0, 0, 0.24, 0.3) }); r.shade('yarn', 2.35, -2.3, 0.62, 0.62);
      r.make('stool', Q.stool); r.shade('stool', -0.72, -1.3, 0.45, 0.45); r.air('motes', (K) => K.motes({ n: K.n(40), x0: 0.6, x1: 2.6, z0: -1.8, z1: -0.2, y0: 0.15, y1: 1.2, col: 0xffecc0, size: 0.006 }));
      if (lv < 4) r.bracket('lamp', 4.3, 2.0, ZB, 1.1);
      if (lv === 2) {
        r.make('curtains2', (B) => { const w = wins(2)[0]; B.cyl('iron', 0.013, 0.013, w[2] + 0.7, w[0], 2.4, ZB + 0.24, 0, 0, PI / 2); for (const s of [-1, 1]) B.curtain(w[0] + s * (w[2] / 2 + 0.06), 2.39, ZB + 0.24, 0.36, 1.45, 'linen', { tie: 0.62, folds: 34, amp: 0.026 }); });
        r.make('chest', own((B) => { B.crate(5.5, 0, ZB + 0.4, 1.1, 0.52, 0.5, 0, 'oak'); C.folded(B, 5.25, 0.54, ZB + 0.24, 0.44, 0.32, 0.17, 4, ['green', 'linen', 'red']); C.folded(B, 5.76, 0.54, ZB + 0.24, 0.4, 0.32, 0.12, 3, ['ochre', 'brown']); rolls(B, 6.5, ZB + 0.24, ['green', 'tier', 'red']); })); r.shade('chest', 5.5, ZB + 0.4, 1.25, 0.65); r.shade('rolls', 6.67, ZB + 0.24, 0.8, 0.4);
        r.make('form2', (B) => B.at(C.FORM[0] + 0.55, 0, C.FORM[1] - 0.35, C.FORM[2], () => C.form(B))); r.shade('form2', C.FORM[0] + 0.55, C.FORM[1] - 0.35, 0.7, 0.7); r.make('rug', (B) => B.rug(1.15, -0.45, 2.5, 1.4, 0.05, 'red', 'brown', 'ochre')); return;
      }
      // ---- 3: the rich shop
      r.make('sill', sill); r.make('seat', own(Q.seat)); r.shade('sill', W.x, ZB + 0.32, 2.9, 0.8); if (lv < 4) r.make('curtains', Q.curtains); r.make('hatBoxes', Q.hatBoxes); r.make('pattern', own(Q.pattern)); r.make('lengths', own(Q.lengths));
      r.make('tallCase', own(Q.tallCase)); r.shade('tallCase', 5.45, ZB + 0.34, 1.9, 0.7); r.make('skeins', own(Q.skeins)); r.make('coat', own(Q.coat)); r.shade('coat', C.FORM[0], C.FORM[1], 0.8, 0.8);
      r.prop('goods', 'rl_goods_cloth', 4.35, 0, -3.15, -0.35, { scale: 0.95 }); r.shade('goods', 4.35, -3.15, 1.0, 1.0); r.glow('window', W.x - 0.4, W.y + 0.05, ZB + 0.3, 2.1, 0xffdc9c, 0.12);
      if (lv === 3) { r.prop('chair', 'arm_chair', 7.0, 0, -2.9, -0.5, {}); r.shade('chair', 7.0, -2.9, 0.85, 0.85); r.obj('carpet', rug(3.7, 2.15, ['#5a1a1a', '#26334a', '#b59a68', '#1c1a22'], 611, 1.15, -0.35, 0.05)); return; }
      // ---- 4: the master tailor's
      const thorn = a === 'green';
      r.obj('carpet:fine', rug(4.6, 2.5, thorn ? ['#173a24', '#3a2348', '#c0a268', '#15181a'] : ['#1c2f5a', '#6a1a1e', '#c8a868', '#14161e'], 613, 1.15, -0.4, 0.03));
      r.make('robe', own((B) => B.at(C.ROBE[0], 0, C.ROBE[1], C.ROBE[2], () => { C.form(B); C.garment(B, a, { hem: 0.1, flare: 0.16, folds: 7, deep: 0.03, gap: 0.05, lapel: 0.35, trim: 'ochre', belt: 'black', collar: 'ochre', sleeves: [-1, 1], cuff: 'ochre', wide: 0.6 }); }))); r.shade('robe', C.ROBE[0], C.ROBE[1], 0.9, 0.9);
      r.make('drape', (B) => { B.curtain(7.85, 2.42, ZB + 0.2, 1.9, 2.38, a, { folds: 40, amp: 0.04, rod: 'brass' }); B.box('gold', 1.9, 0.02, 0.012, 7.85, 0.12, ZB + 0.25); }); r.make('fitting', Q.fitting); r.obj('glass', ({ T }) => { const g = new T.Group(), m = C.glass(T); m.position.set(8.0, 1.0, -3.2); m.rotation.order = 'YXZ'; m.rotation.set(-0.07, -0.55, 0); m.translateZ(0.012); g.add(m); return g; }); r.shade('step', 6.7, -1.75, 1.05, 1.05); r.shade('glass', 8.0, -3.2, 0.85, 0.4);
      r.make('hanging', (B) => KIT.banner(B, -2.95, 2.46, ZB + 0.16, 1.5, 1.2, a, b)); r.make('ring', (B) => ring(B, 0.0, 2.1, -2.0, 2.94)); r.glow('ring', 0.0, 2.22, -2.0, 1.5, 0xffb868, 0.26); r.lamp('ring', 0.1, 1.85, -1.7, 0xffbe78, 2.0, 8, 0.03);
      r.make('brass', (B) => { for (const [x, w, y] of [[-0.27, 2.5, 1.62], [5.45, 1.75, 1.78]]) { B.box('oak', w + 0.12, 0.05, 0.52, x, y, ZB + 0.36); B.box('gold', w + 0.06, 0.014, 0.01, x, y - 0.035, ZB + 0.625); } B.lathe('brass', [[0, 0], [0.09, 0], [0.12, 0.06], [0.1, 0.15], [0.05, 0.19], [0.06, 0.22], [0, 0.2]], 5.0, 1.805, ZB + 0.34, 24); B.bookstack(5.9, 1.805, ZB + 0.34, 3, 0.9); });
    },

    view: { at: [1.75, 1.14, -1.9], from: [1.9, 2.35, 6.0], w: 7.8, h: 3.4, narrow: { at: [2.1, 1.1, -1.9], from: [2.0, 2.05, 6.0], w: 3.6, h: 2.6 } },
    stand: () => ({ trade: 'tailoring', at: AT, yaw: YAW, via: [[0.2, -0.3]] }),
    aisle: -0.3,
    work: { tailoring: { at: AT, yaw: YAW, via: [[0.2, -0.3]], view: { at: [1.75, 1.05, -0.9], from: [2.0, 1.95, 5.4], w: 4.6, h: 2.3, narrow: { at: [1.25, 0.98, -0.5], from: [1.5, 1.8, 5.0], w: 2.4, h: 2.3 } } } },
    tick(P, d) { F.home(P.mats, d.tier); },
    glimpse(B) { B.rackcase(-0.1, 0.05, 1.3, 1.9, 0.4, [0.1, 0.55, 1.0, 1.45], 'oak'); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) C.folded(B, -0.5 + i * 0.4, 0.13 + j * 0.45, 0.1, 0.34, 0.3, 0.2 + 0.04 * ((i + j) % 2), 4, [['red', 'ochre'], ['blue', 'linen'], ['green', 'brown'], ['violet', 'linen']][(i + j) % 4]); }
  });
})();
