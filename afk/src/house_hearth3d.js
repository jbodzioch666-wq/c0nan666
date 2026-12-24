/* ==========================================================================
 * DEPTHCRAWL AFK - house_hearth3d.js  (the hero's house: the hearth, a big kitchen; housekit3d.js says how a room is written)
 * ==========================================================================
 * The kitchen of cookery3d.js at home: the same hearth, range, tables and pans, a level at a time.
 *   1  a sound bare room: rough boards, shutters, a small fire, the range, a trestle table and a bench, a bed of straw's worth of comfort
 *   2  clay tiles underfoot, boards along the wall, a glazed window; a chair and a rug by the fire, shelves of stores, the first pans
 *   3  the rich kitchen: glazed tiles, the copper, the dresser, hams and herbs from the beams, a laid table
 *   4  the great kitchen: a patterned floor, carved posts, a tall leaded window, a chandelier, the faction's cloth, a feast
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, C = window.AFKCookery && window.AFKCookery.KITCHEN; if (!H || !C) return;
  const PI = Math.PI, { U, ZB, HX, HZ, KX, TX, TZ, TH, RT, PAN_Y, YAW, RANGE } = C, Q = C.PIECES, KIT = H.kit;
  const rc = C.local(RANGE, 0.03, 0.345), fp = C.local(RANGE, 0.04, 0), b1 = C.local(RANGE, -0.13, 0.59);   // (the range's middle, its fire, the fish's board)
  const puff = (K, x, y, z, w, h, n, a) => K.drift({ n, box: [(x - w) * U, y * U, (z - w) * U, (x + w) * U, (y + h) * U, (z + w) * U], vel: [0.01, 0.1, 0], sway: [0.05, 0.01, 0.04], swayF: 0.7, size: 0.1, grow: 1.8, map: 'puff', col: 0xf4ece0, col2: 0xb8b0a4, alpha: a, ef: [0.1, 0.4, 0.1] });
  let live = null;

  H.room('hearth', {
    wing: 'timber', size: { x0: -5.5, x1: 7.5, zb: ZB, h: C.H },
    middle: 3.2,
    step: (lv) => [0, 1, 2, 2, 3][lv],
    shell: (lv) => ({ floor: ['rough', 'rough', 'cotto', 'cotto', 'cottofine'][lv], dado: [null, null, 'boards', 'tile', 'tilefine'][lv], win: [lv < 2 ? [KX, 1.62, 1.1, 0.96] : lv < 4 ? [KX, 1.62, 1.5, 1.1] : [KX, 1.72, 1.9, 1.42]],
      posts: [-3.05, 0.02, 4.32], skip: [[HX - 1.1, HX + 0.9]], light: lv < 2 ? (x, z) => 0.78 * C.lightK(x, z) : C.lightK }),

    level(r, lv, d) {
      // ---- the fire and the range: what cooking needs is here from the first day
      r.prop('hearth', 'hearth_stone', HX, 0, HZ, 0); r.make('fire', Q.fire); r.make('pot', Q.pot); r.make('range', Q.range); r.make('cooking', Q.cooking); r.make('wood', Q.wood);
      const big = lv > 1 ? 1 : 0.74;
      r.obj('flames:' + big, ({ T }) => { const f = C.flames(T, [[HX - 0.16, 0.17, HZ + 0.4, 0.44 * big, 0.52 * big], [HX + 0.16, 0.17, HZ + 0.46, 0.4 * big, 0.46 * big], [HX, 0.2, HZ + 0.34, 0.56 * big, 0.6 * big], [fp[0] - 0.06, RT + 0.05, fp[1] + 0.05, 0.22, 0.26], [fp[0] + 0.07, RT + 0.05, fp[1] - 0.03, 0.24, 0.28], [fp[0], RT + 0.04, fp[1] + 0.1, 0.2, 0.18]], 'hearth:flames'); f.userData.tick = (t) => { f.material.uniforms.uT.value = t; }; return f; });
      r.glow('fire', HX, 0.42, HZ + 0.75, 2.3 * big, 0xff7a28, 0.42); r.glow('coals', fp[0], RT + 0.12, fp[1] + 0.2, 0.85, 0xff7a28, 0.34);
      r.lamp('fire', HX, 0.75, HZ + 1.45, 0xff8a40, 2.6 * big, 8.5, 0.13); r.lamp('coals', fp[0] + 0.12, RT + 0.55, fp[1] + 0.42, 0xff9448, 0.28, 3, 0.13);
      r.lamp('day', KX - 0.3, 1.8, ZB + 1.4, 0xffd8a0, [0, 0.9, 1.25, 1.3, 1.35][lv], 8.5, 0);
      r.air('air', (K) => { puff(K, fp[0], PAN_Y + 0.05, fp[1] - 0.05, 0.12, 0.6, 9, 0.2); puff(K, HX + 0.02, 0.72, HZ + 0.6, 0.12, 0.3, 6, 0.24); K.drift({ n: 12, box: [(HX - 0.3) * U, 0.3 * U, (HZ + 0.3) * U, (HX + 0.3) * U, U, (HZ + 0.6) * U], vel: [0.01, 0.26, 0], sway: [0.06, 0.02, 0.04], swayF: 1.5, size: 0.006, col: 0xff7a24, col2: 0xc02c04, k: 1.4, add: true, alpha: 1, tw: 8, twK: 0.5, ef: [0.12, 0.35, 0.12] }); });
      // the tier's own fish on the boards
      const table = lv > 2; r.obj('fish:' + table, ({ T }) => { const g = new T.Group(), L = [[b1[0], RT + 0.023, b1[1], YAW - PI / 2 + 0.1, 0.46, 0.23]]; if (table) L.push([TX - 0.2, TH + 0.023, TZ + 0.17, 0.12, 0.56, 0.32]); live = C.fish(T, g, L); window.AFKCookery.home(live, d.tier, d.kind); return g; });
      r.shade('hearth', HX, -3.3, 2.3, 1.9); r.shade('range', rc[0], rc[1], 1.5, 1.35); r.shade('wood', HX - 1.42, HZ + 0.68, 0.65, 0.6);
      r.make('broom', Q.broom);
      r.make('stores', (B) => { B.sack(-0.42, 0, -3.72, 0.25, 0.66, { m: 'linen' }); if (lv < 2) { B.barrel(-1.35, 0, -3.62, 0.27, 0.72); B.sack(-2.0, 0, -3.6, 0.27, 0.66, { m: 'sacking' }); } }, { y: 0 }); r.shade('sacks', -0.42, -3.72, 0.6, 0.6);

      if (lv === 1) {
        r.bracket('lamp', 0.02, 2.02, ZB, 1.5);
        r.make('trestle', (B) => { B.table(TX, TZ, 1.8, 0.78, TH, 'trestle', 'old'); B.bench(TX - 0.1, TZ + 0.72, 1.4, 0.04, 'old', 0.44); C.loaf(B, TX - 0.5, TH, TZ - 0.1, 0.105, 0.2, 0.25); B.bowl(TX + 0.05, TH, TZ + 0.05, 0.11, 0.075, 'oak'); B.jar(TX + 0.45, TH, TZ - 0.12, 0.08, 0.22, 'clay'); B.mug(TX + 0.24, TH, TZ + 0.18, 0.042, 0.1, 'oak'); });
        r.shade('table', TX, TZ, 1.9, 1.0); r.shade('bench', TX - 0.1, TZ + 0.72, 1.4, 0.4);
        r.make('peg', (B) => { B.box('old', 1.1, 0.09, 0.035, 0.95, 1.9, ZB + 0.05); C.hungPan(B, 0.65, 1.95, ZB + 0.08, 0.15, 'iron'); B.bunch(1.2, 1.9, ZB + 0.12, 0.34, [0.26, 0.32, 0.16]); B.onions(1.42, 1.9, ZB + 0.12, 7); });
        r.make('crate', (B) => { B.crate(0.75, 0, ZB + 0.42, 0.72, 0.42, 0.46, 0.06, 'old'); B.jar(0.6, 0.43, ZB + 0.42, 0.09, 0.22, 'clay', 'cloth'); B.stool(3.95, -2.75, 0.44, 'old'); B.crate(6.75, 0, ZB + 0.45, 0.8, 0.5, 0.5, -0.05, 'old'); B.barrel(5.95, 0, ZB + 0.42, 0.22, 0.58, { open: 'navy', m: 'old' }); }); r.shade('crate', 0.75, ZB + 0.42, 0.85, 0.6); r.shade('crate2', 6.75, ZB + 0.45, 0.95, 0.7); r.shade('stool', 3.95, -2.75, 0.45, 0.45);
        return;
      }
      // ---- 2: the room is a home
      r.bracket('lamp', 0.02, 2.02, ZB, 1.3); if (lv < 4) r.bracket('lamp2', 6.85, 2.0, ZB, 1.1);
      r.prop('shelves', 'larder_shelves', -1.45, 0, ZB + 0.1, 0, { scale: 1.05 }); r.shade('shelves', -1.45, -3.9, 1.5, 0.7);
      r.prop('chair', 'arm_chair', 3.98, 0, -2.3, -0.75, { none: (B) => B.chair(0, 0, 0, { m: 'dark', w: 0.6, cushion: 'wine', fur: 'sacking' }) }); r.shade('chair', 3.98, -2.3, 0.85, 0.85);
      if (lv < 4) r.make('rug', (B) => B.rug(3.0, -1.75, 2.0, 1.1, 0.05, 'red', 'brown', 'ochre')); r.make('irons', Q.irons); r.make('kettle', Q.kettle); r.make('rail', Q.rail);
      r.make('sink', Q.sink); r.shade('sink', KX, -3.9, 1.4, 0.7); r.make('dough', Q.dough); r.shade('dough', 0.86, ZB + 0.38, 1.5, 0.75); r.make('casks', (B) => Q.casks(B, false), { x: 0.3 }); r.shade('casks', -3.42, -3.55, 1.2, 0.95);
      r.prop('salt', 'salt_barrel', -0.95, 0, -3.05, 0.4, { scale: 0.72 }); r.shade('salt', -0.95, -3.05, 0.65, 0.6);
      r.make('table', Q.table); r.shade('table', TX, TZ, 2.2, 1.1); r.shade('bench', TX - 0.1, TZ + 0.78, 1.5, 0.4); r.make('bread', Q.bread); r.make('hangLeft', Q.hangLeft);
      r.air('motes', (K) => K.motes({ n: K.n(46), x0: 1.2, x1: 3.2, z0: -1.9, z1: -0.4, y0: 0.1, y1: 1.05, col: 0xffecc0, size: 0.006 }));
      if (lv === 2) { r.make('pans2', (B) => Q.pans(B, [0.16, 0.13, 0.11], 'iron')); r.make('mantel2', (B) => { B.jar(HX - 0.45, 1.31, HZ + 0.84, 0.06, 0.15, 'glazed'); B.bookstack(HX + 0.42, 1.31, HZ + 0.84, 3, 0.62); B.bottle(HX - 0.2, 1.31, HZ + 0.84, 0.034, 0.19, 'clay'); }); r.stick('mc', HX + 0.12, 1.31, HZ + 0.84, 0.11); r.make('chest', (B) => { B.crate(6.8, 0, ZB + 0.38, 0.95, 0.52, 0.5, 0, 'oak'); B.bowl(6.6, 0.53, ZB + 0.4, 0.12, 0.09, 'clay'); B.jar(7.05, 0.53, ZB + 0.42, 0.085, 0.24, 'stoneware', 'cloth'); }); r.shade('chest', 6.8, ZB + 0.38, 1.1, 0.7); return; }
      // ---- 3: the rich kitchen
      r.make('pans', (B) => Q.pans(B)); r.make('crocks', Q.crocks); r.make('mantel', Q.mantel); r.make('greens', Q.greens); r.make('fruit', Q.fruit); if (lv < 4) r.make('hangRight', Q.hangRight); r.make('dresser', Q.dresser, { x: -12.35 }); r.shade('dresser', -4.6, -3.9, 1.6, 0.7);
      r.make('stool', Q.stool); r.shade('stool', 6.95, -1.6, 0.45, 0.45); r.make('meal', (B) => { B.sack(-2.25, 0, -3.35, 0.27, 0.7, { m: 'sacking' }); B.sack(-2.62, 0, -3.72, 0.25, 0.62, { m: 'linen' }); }); r.shade('meal', -2.45, -3.55, 1.1, 0.75);
      const [a, b] = KIT.cloth(d); if (lv === 3) { r.make('hanging', (B) => KIT.banner(B, HX - 0.02, 2.42, ZB + 0.98, 0.62, 0.78, a, b)); return; }
      // ---- 4: the great kitchen
      r.make('banner', (B) => { KIT.banner(B, HX - 0.02, 2.52, ZB + 0.98, 1.15, 0.98, a, b); });
      r.make('chandelier', (B) => { const x = 4.7, z = -1.85, y = 2.02; for (let i = 0; i < 3; i++) { const q = i * 2.094; B.cyl('iron', 0.006, 0.006, 0.62, x + Math.cos(q) * 0.2, y + 0.32, z + Math.sin(q) * 0.2, Math.sin(q) * -0.62, 0, Math.cos(q) * 0.62); } B.cyl('iron', 0.01, 0.01, 0.3, x, 2.72, z); B.tor('brass', 0.42, 0.022, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); B.sph('brass', 0.05, x, y - 0.03, z); for (let i = 0; i < 4; i++) B.cyl('brass', 0.01, 0.01, 0.84, x, y, z, PI / 2, i * PI / 4 + 0.2, 0); for (let i = 0; i < 8; i++) { const q = i * PI / 4 + 0.2; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0.016, 0.04], [0, 0.04]], x + Math.cos(q) * 0.42, y + 0.015, z + Math.sin(q) * 0.42, 14); B.cyl('wax', 0.013, 0.014, 0.09, x + Math.cos(q) * 0.42, y + 0.09, z + Math.sin(q) * 0.42); B.lick(x + Math.cos(q) * 0.42, y + 0.137, z + Math.sin(q) * 0.42, 1); } });
      r.glow('chand', 4.7, 2.14, -1.85, 1.5, 0xffb868, 0.26); r.lamp('chand', 4.7, 1.8, -1.6, 0xffbe78, 2.2, 8, 0.03);
      r.make('carpet', (B) => { B.rug(3.0, -1.72, 2.5, 1.35, 0.03, a, 'brown', b); B.rug(5.25, -1.55, 2.9, 1.9, 0, 'wine', 'brown', 'ochre'); });
      r.make('cloth', (B) => { B.box('linen', 0.62, 0.006, 0.96, TX + 0.02, TH + 0.003, TZ); B.box('linen', 0.62, 0.2, 0.006, TX + 0.02, TH - 0.1, TZ + 0.478); B.box(a, 0.62, 0.03, 0.008, TX + 0.02, TH - 0.18, TZ + 0.48); });
      r.make('feast', (B) => { const y = TH; for (const [x, z] of [[TX + 0.86, TZ + 0.24], [TX - 0.5, TZ + 0.3]]) { B.lathe('brass', [[0, 0], [0.1, 0.003], [0.13, 0.016], [0.128, 0.02], [0, 0.008]], x, y, z, 28); B.lathe('brass', [[0, 0], [0.035, 0.002], [0.012, 0.02], [0.012, 0.06], [0.036, 0.085], [0.04, 0.13], [0.036, 0.13], [0, 0.09]], x + 0.2, y, z - 0.03, 20); } });
      r.stick('t1', TX + 0.1, TH, TZ - 0.28, 0.16); r.stick('t2', TX + 0.92, TH, TZ - 0.24, 0.16);
      r.make('brass', (B) => { for (const [x, q] of [[HX - 0.72, 0.13], [HX + 0.72, 0.13]]) B.lathe('brass', [[0, 0], [q * 0.65, 0.004], [q * 0.8, 0.02], [q, 0.028], [q, 0.034], [0, 0.012]], x, 1.33 + q, HZ + 0.72, 32, PI / 2 - 0.16); for (const [x, m] of [[-5.1, 'brass'], [-4.8, 'copper'], [-4.45, 'brass'], [-4.1, 'copper']]) B.lathe(m, [[0, 0], [0.09, 0], [0.12, 0.06], [0.1, 0.15], [0.05, 0.19], [0.06, 0.22], [0, 0.2]], x, 2.07, ZB + 0.28, 24); });
      r.make('settle', (B) => { B.chair(1.75, -2.35, 0.75, { m: 'dark', w: 0.62, cushion: a }); }); r.shade('settle', 1.75, -2.35, 0.85, 0.85);
    },

    // the evening sits in the window, the fire on the other side: seen whole on a wide screen, the hearth and the chair on a phone
    view: (lv) => ({ at: [4.05, 1.36, -2.5], from: [2.4, 2.4, 6.0], w: 6.4, h: 3.1, narrow: { at: [2.6, 1.12, -2.6], from: [2.95, 2.2, 6.0], w: 3.7, h: 2.5 } }),
    stand: (lv) => lv < 2 ? { x: 2.2, z: -2.55, yaw: 2.75, home: 'warm', via: [[2.2, -1.3]] } : { x: 3.98, z: -2.3, yaw: -0.75, seat: 0.545, via: [[3.3, -1.5]] },
    aisle: -1.05,
    work: { cooking: { at: [0.78 / U, 0.12 / U], yaw: YAW, via: [[0.6, -0.6]], view: { at: [1.75, 1.02, -0.9], from: [2.3, 1.95, 5.4], w: 4.6, h: 2.3, narrow: { at: [1.05, 0.98, -0.5], from: [1.5, 1.8, 5.0], w: 2.4, h: 2.3 } } } },
    tick(P, d) { window.AFKCookery.home(live, d.tier, d.kind); const t = P.t; P.mats.ember.m.emissiveIntensity = 0.6 * (0.9 + 0.07 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1 + 1) * Math.sin(t * 3.3)); },
    glimpse(B) { B.shelf(0, 1.35, 0.03, 1.2, 0.22, 2, 0.34, 'dark'); for (let i = 0; i < 5; i++) { B.jar(-0.45 + i * 0.22, 1.37, 0.15, 0.06, 0.16, ['clay', 'glazed', 'stoneware'][i % 3], i % 2 ? 'cloth' : true); C.hungPan(B, -0.42 + i * 0.2, 1.34, 0.12, 0.085 + 0.012 * (i % 3)); } B.table(0, 0.4, 1.3, 0.55, 0.84, 'square', 'oak'); B.loaf(-0.3, 0.84, 0.4, 0.11, 0.2); B.bowl(0.2, 0.84, 0.4, 0.13, 0.09, 'clay'); }
  });
})();
