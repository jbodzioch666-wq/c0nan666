/* ==========================================================================
 * DEPTHCRAWL AFK - house_workshop3d.js  (the hero's house: the workshop; housekit3d.js says how a room is written)
 * ==========================================================================
 * The joiner's shop and a corner of the tannery (workshops3d.js) under one roof, the hero's own: wood on the right, at the town's own point of contact,
 * leather on the left, at C. Both benches stand there at every level; the timber on the trestles is the room's own until work3d.js brings the one
 * that is sawn.
 *   1  a bare room and what the two trades need: trestles, an old bench, two saws, some boards, the cutting bench, a hide pegged to the wall
 *   2  a workshop: the joiner's bench under a glazed window, saws and chisels in their racks, planks in stick, the shaving horse, a hide laced in its frame, dyes
 *   3  the rich shop: the pole lathe, shields and bows in the making, the tan vat, hides on the rail, lasts and rolls of leather
 *   4  a master's shop: his tools in a brass-bound cabinet, painted shields, finished bows, a carved chest and a chair of his own make, the faction's cloth
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, A = window.AFKWorkshops, WS = A && A.WOODSHOP, TN = A && A.TANNERY; if (!H || !WS || !TN) return;
  const PI = Math.PI, KIT = H.kit, U = KIT.U, ZB = -4.2, W = WS.PIECES, L = TN.PIECES, YAW = WS.YAW, WX = 4.05;
  const C = [-3.75, -2.0], DX = C[0] - TN.AT[0], DZ = C[1] - TN.AT[1];   // (where the hide is cut; the bench's pieces are moved there from the tannery's)
  const V = [-1.25, -2.4], VX = V[0] - TN.VAT[0], VZ = V[1] - TN.VAT[1];
  const { bell } = A.kit, painted = WS.painted, light = (x, z) => Math.max(WS.light(x, z), 0.62 + 0.42 * bell(x, -3.2, 2.4) * bell(z, -2.6, 2.2));
  const steam = (K, x, y, z, w, h, n, a) => K.drift({ n, box: [(x - w) * U, y * U, (z - w) * U, (x + w) * U, (y + h) * U, (z + w) * U], vel: [0.012, 0.07, 0], sway: [0.05, 0.01, 0.04], swayF: 0.5, size: 0.17, grow: 1.6, map: 'puff', col: 0xf0e8d8, col2: 0xb0a898, alpha: a, ef: [0.1, 0.45, 0.1] });
  H.room('workshop', {
    wing: 'timber', size: { x0: -7.1, x1: 8.3, zb: ZB, h: 3.0 }, middle: 1.4,
    step: (lv) => [0, 1, 2, 2, 3][lv],
    shell: (lv) => ({ floor: ['rough', 'rough', 'boards', 'boards', 'parquet'][lv], dado: [null, null, 'boards', 'boards', 'panel'][lv], win: [lv < 2 ? [WX, 1.66, 1.1, 0.96] : lv < 4 ? [WX, 1.72, 1.6, 1.1] : [WX, 1.74, 1.9, 1.24]], posts: [-5.65, -2.62, -0.72, 2.75, 5.5], light: lv < 2 ? (x, z) => 0.8 * light(x, z) : light, land: 0.3 }),

    level(r, lv, d) {
      r.obj('stuffs', ({ P }) => { A.stuffs(P.mats).forEach((m) => P.h.keep.add(m)); A.home(P.mats, d.work, d.tier); return null; });
      const wood = d.work === 'woodworking';
      // ---- both benches, from the first day
      r.make('trestles', W.trestles); r.shade('trestles', 1.4, -0.1, 0.9, 0.9);
      if (!wood) r.make('beam', (B) => B.at(WS.TW[0], 0, WS.TW[1], YAW + PI / 2, () => { B.box('timber', 0.2, 0.17, 1.04, -0.071, 0.769, 0.336, 0, 0, 0, { col: [1, 1, 1] }); }));
      r.make('cutting', L.cutting, { x: DX, z: DZ }); r.bench('hide', 'leatherworking', C[0], C[1], YAW); r.shade('cutting', C[0] + 0.65, C[1] - 0.03, 1.8, 0.85);
      r.obj('dust:' + (lv > 1), ({ T, P }) => { const m = WS.sawdust(T, [[1.35, 0.05, 0.75, 0.42, 0.9], [1.7, -0.5, 0.95, 0.6, 0.6]].concat(lv > 1 ? [[3.7, -1.6, 0.9, 0.5, 0.4], [3.9, -2.95, 1.3, 0.45, 0]] : [])); m.userData.tick = () => { if (P.mats.timber) { m.material.color.copy(P.mats.timber.m.color).multiplyScalar(0.36); m.material.color.g *= 0.85; m.material.color.b *= 0.66; } }; return m; });
      r.make('curls', (B) => WS.heap(B, 1.75, -0.35, 0.8, 0.5, 34)); r.make('offcuts', W.offcuts);
      r.lamp('day', WX - 0.3, 1.85, ZB + 1.35, 0xffd4a0, [0, 1.0, 1.7, 1.8, 1.8][lv], 8.5, 0);
      r.bracket('lamp', -2.62, 2.02, ZB, [0, 1.6, 2.0, 2.1, 2.1][lv]);
      r.lamp('corner', -3.5, 2.0, -1.5, 0xffd09a, [0, 1.0, 1.3, 1.4, 1.5][lv], 4.6, 0);
      r.air('fine', (K) => { K.drift({ n: 16, box: [0.55, 0.05, -0.05, 0.85, 0.36, 0.2], vel: [0.02, -0.07, 0.01], sway: [0.02, 0.01, 0.02], swayF: 0.8, size: 0.006, col: 0xffe0a8, col2: 0xd8b070, alpha: 0.4, ef: [0.05, 0.3, 0.1] }); K.motes({ n: K.n(lv > 1 ? 54 : 26), x0: 0.6, x1: 2.6, z0: -1.9, z1: -0.5, y0: 0.05, y1: 1.0, col: 0xffe2a8, size: 0.0065 }); });

      if (lv === 1) {
        r.make('oldbench', (B) => { B.table(3.95, -3.6, 1.7, 0.62, 0.88, 'square', 'old'); WS.plane(B, 4.35, 0.88, -3.5, 0.25, 0.42); B.tilt(3.6, 0.92, -3.55, PI / 2, 0, 0.7, () => { B.cyl('oak', 0.013, 0.015, 0.26, 0, 0, 0); B.cyl('pale', 0.045, 0.045, 0.12, 0, 0.14, 0, 0, 0, PI / 2); }); B.jar(3.3, 0.88, -3.75, 0.07, 0.14, 'clay'); }); r.shade('bench1', 3.95, -3.6, 1.8, 0.75);
        r.make('twosaws', (B) => { B.box('old', 1.25, 0.09, 0.035, 1.55, 1.92, ZB + 0.04); WS.framesaw(B, 1.3, 1.68, ZB + 0.11, 0.62, 0.42, 0.03); WS.handsaw(B, 1.86, 1.78, ZB + 0.1, 0.46, -0.05); for (const [x, y] of [[1.08, 1.9], [1.52, 1.9], [1.82, 1.84]]) B.cyl('iron', 0.006, 0.006, 0.1, x, y, ZB + 0.1, PI / 2); });
        r.make('boards1', W.leaning, { x: 0.95 }); r.make('crate1', W.crate, { x: -0.05, z: 0.1 }); r.shade('crate1', 2.2, -3.5, 0.65, 0.55);
        r.make('logs1', (B) => B.logs(6.7, 0, -3.5, 1.1, 4, 0.09, 0.8)); r.shade('logs1', 6.7, -3.5, 1.2, 0.9); r.make('stool', (B) => { B.stool(2.9, -2.35, 0.46, 'old'); B.broom(0.35, ZB + 0.3, 0.2); }); r.shade('stool', 2.9, -2.35, 0.42, 0.42);
        r.make('hide1', (B) => { TN.hung(B, 'dyed', -1.55, 2.3, ZB + 0.12, 0.95, 1.5, 0.9); B.box('old', 1.1, 0.08, 0.035, -1.55, 2.24, ZB + 0.04); });
        r.make('knives1', (B) => { B.shelf(-3.4, 1.42, ZB + 0.01, 1.1, 0.22, 1, 0.3, 'old'); B.jar(-3.75, 1.436, ZB + 0.12, 0.06, 0.13, 'clay'); B.bolt(-3.3, 1.49, ZB + 0.13, 0.05, 0.36, 'dyed', 0, PI / 2); B.jar(-2.98, 1.436, ZB + 0.12, 0.05, 0.16, 'stoneware', true); });
        r.make('tub', (B) => { B.barrel(-1.35, 0, -3.35, 0.3, 0.56, { open: 'black', m: 'old' }); B.crate(-5.0, 0, -3.65, 0.8, 0.4, 0.5, 0.05, 'old'); B.sack(-4.35, 0, -3.8, 0.2, 0.5, { m: 'sacking' }); }); r.shade('tub', -1.35, -3.35, 0.7, 0.7); r.shade('crate2', -5.0, -3.65, 0.95, 0.65);
        return;
      }
      // ---- 2: a workshop
      r.bracket('lampR', 5.5, 2.04, ZB, 1.2);
      r.prop('bench', 'workbench', WX, 0, -3.55, 0, { scale: 1.16, none: (B) => B.table(0, 0, 1.7, 0.62, 0.88, 'square', 'oak') }); r.make('benchtop', W.benchTop); r.shade('bench', WX, -3.55, 2.2, 1.0);
      r.make('saws', W.saws); r.make('chisels', W.chisels); r.make('augers', W.augers, { x: -5.85, y: -0.16 });
      r.make('stack', (B) => W.stack(B, 1.05, -3.42)); r.shade('stack', 1.05, -3.42, 2.8, 1.25);
      r.make('horse', W.horse); r.shade('horse', 3.95, -1.75, 1.8, 0.7); r.make('curls2', (B) => { WS.heap(B, 3.6, -1.5, 0.7, 0.35, 44); WS.heap(B, 3.9, -2.95, 1.1, 0.35, 40); });
      r.make('crate', W.crate, { x: -2.75, z: 0.42 }); r.shade('crate', -0.5, -3.18, 0.65, 0.55); r.make('broom', (B) => B.broom(2.98, ZB + 0.34, 0.2));
      r.make('boards', W.leaning, { x: 9.05 }); r.shade('boards', 7.7, -3.85, 1.0, 0.5);
      r.make('stretcher', (B) => TN.stretcher(B, -1.72, -3.45, -0.1, 1.42, 1.72, 'dyed')); r.shade('stretcher', -1.72, -3.6, 1.7, 0.8);
      r.make('knives', L.knives, { x: -4.95 }); r.make('dyes', L.dyes, { x: -4.95 });
      r.prop('salt', 'salt_barrel', -5.05, 0, -3.5, 0.2, { scale: 0.92 }); r.shade('salt', -5.05, -3.5, 0.85, 0.75);
      r.make('plan', (B) => { B.box('pale', 0.62, 0.46, 0.012, 6.4, 1.62, ZB + 0.04); B.box('paper', 0.52, 0.37, 0.004, 6.4, 1.62, ZB + 0.05); for (const [x, y, w, h] of [[-0.12, 0, 0.004, 0.24], [0.1, 0.02, 0.004, 0.2], [0, 0.12, 0.3, 0.004], [0, -0.09, 0.26, 0.004]]) B.box('dark', w, h, 0.002, 6.4 + x, 1.62 + y, ZB + 0.054); B.tor('dark', 0.07, 0.0025, 6.42, 1.63, ZB + 0.054); for (const s of [-1, 1]) B.sph('iron', 0.008, 6.4 + s * 0.24, 1.79, ZB + 0.056); });
      if (lv === 2) { r.make('sack', L.bark, { x: -3.0, z: 0.05 }); r.make('logs', (B) => B.logs(6.45, 0, -3.5, 1.1, 4, 0.09, 0.8)); r.shade('logs', 6.45, -3.5, 1.2, 0.9); return; }
      // ---- 3: the rich shop
      r.make('lathe', W.lathe, { x: -0.4, z: 0.15 }); r.shade('lathe', 6.35, -2.6, 1.8, 0.8); r.make('curls3', (B) => WS.heap(B, 6.3, -2.25, 0.6, 0.3, 28));
      r.make('overhead', W.overhead);
      r.make('vat', (B) => { TN.vat(B, ...TN.VAT, false); L.dripping(B); }, { x: VX, z: VZ }); r.shade('vat', V[0], V[1], 1.6, 1.6);
      r.obj('liquor', ({ T, P }) => { const m = new T.Mesh(new T.CircleGeometry(TN.VAT[2] - 0.02, 40).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x24110a, roughness: 0.2, metalness: 0, envMap: P.mats.steel.m.envMap, envMapIntensity: 0.6 })); m.position.set(V[0], TN.VAT[3] - 0.13, V[1]); m.name = 'house:liquor'; return m; });
      r.air('steam', (K) => steam(K, V[0], 0.7, V[1], 0.35, 0.9, 12, 0.24));
      r.make('rail', L.rail2, { x: -2.15 }); r.make('rolls', L.rolls, { x: -12.2, z: 0.35 }); r.shade('rolls', -4.95, -3.3, 0.9, 1.0);
      r.make('lasts', L.lasts, { x: -1.55 }); r.shade('lasts', -6.35, -3.9, 1.3, 0.6);
      if (lv === 3) { r.make('shields', W.shields, { x: -0.72 }); r.make('staves', W.staves, { x: 0.02 }); return; }
      // ---- 4: a master's shop
      const [a, b] = KIT.cloth(d);
      r.make('painted', (B) => { painted(B, 6.42, 2.12, ZB + 0.08, 0.6, 0.6, 'round', a, b); painted(B, 7.25, 1.72, ZB + 0.08, 0.6, 0.78, 'heater', b, a); WS.shield(B, 7.0, 0.42, ZB + 0.36, 0.76, 0.76, 'round', -0.2, 0.5, true); });
      r.make('bows', (B) => { for (const [x, m, l, c] of [[7.78, 'timber', 1.5, 0.1], [7.98, 'dark', 1.6, 0.13]]) { B.tilt(x, 1.62, ZB + 0.1, 0, 0, PI / 2, () => { WS.taper(B, m, [[-l / 2, c * 0.8, 0], [-l * 0.4, c, 0], [-l * 0.2, c * 0.5, 0], [0, 0, 0], [l * 0.2, c * 0.5, 0], [l * 0.4, c, 0], [l / 2, c * 0.8, 0]], (t) => 0.007 + 0.013 * Math.pow(Math.sin(t * PI), 0.8), 0.9, { n: 40, seg: 9 }); B.cyl('leather', 0.022, 0.022, 0.13, 0, 0, 0, 0, 0, PI / 2); for (const s of [-1, 1]) { B.cyl('gold', 0.0125, 0.0125, 0.05, s * l * 0.4, c, 0, 0, 0, PI / 2); B.cyl('gold', 0.021, 0.021, 0.014, s * 0.075, 0.004, 0, 0, 0, PI / 2); } B.cyl('linen', 0.0022, 0.0022, l * 0.98, 0, c * 0.86, 0, 0, 0, PI / 2, { seg: 5 }); }); B.cyl('iron', 0.007, 0.007, 0.1, x - 0.02, 1.7, ZB + 0.06, PI / 2); } });
      r.make('cabinet', (B) => {   // (his saws and chisels hang in it: a brass-bound case, its two doors open)
        B.box('dark', 1.72, 0.9, 0.024, 1.75, 1.66, ZB + 0.03); for (const s of [-1, 1]) { B.box('oak', 0.05, 0.94, 0.17, 1.75 + s * 0.875, 1.66, ZB + 0.09); B.box('oak', 1.8, 0.05, 0.17, 1.75, 1.66 + s * 0.46, ZB + 0.09); B.box('gold', 1.7, 0.014, 0.008, 1.75, 1.66 + s * 0.46, ZB + 0.178);
          B.at(1.75 + s * 0.9, 0, ZB + 0.18, s * -0.95, () => { B.box('oak', 0.62, 0.92, 0.024, s * 0.31, 1.66, 0); B.box('dark', 0.46, 0.74, 0.008, s * 0.31, 1.66, 0.014); for (const y of [-1, 1]) B.box('gold', 0.5, 0.012, 0.01, s * 0.31, 1.66 + y * 0.385, 0.016); for (const x of [0.12, 0.31, 0.5]) { if (s > 0) WS.chisel(B, x, 1.78, 0.045, 0.2, 0.014); else { B.cyl('steel', 0.004, 0.004, 0.24, -x, 1.6, 0.04); B.lathe('oak', [[0, 0], [0.012, 0.01], [0.016, 0.05], [0.01, 0.1], [0, 0.105]], -x, 1.72, 0.04, 10); } } for (const y of [1.4, 1.92]) B.sph('gold', 0.012, s * 0.58, y, 0.02); }); } });
      r.make('chest', (B) => { const x = 2.72, z = -2.55; B.at(x, 0, z, -0.3, () => { B.crate(0, 0.05, 0, 0.92, 0.44, 0.48, 0, 'dark'); for (const s of [-1, 1]) { B.box('gold', 0.045, 0.47, 0.51, s * 0.3, 0.275, 0.001); for (const t of [-1, 1]) B.sph('oak', 0.05, s * 0.4, 0.035, t * 0.18, [1, 0.8, 1]); } B.box('oak', 0.42, 0.24, 0.02, 0, 0.27, 0.252); for (let i = 0; i < 6; i++) B.sph('oak', 0.035, Math.cos(i * 1.047) * 0.07, 0.27 + Math.sin(i * 1.047) * 0.07, 0.262, [1, 1, 0.4], { seg: 9 }); B.sph('gold', 0.026, 0, 0.27, 0.266, [1, 1, 0.5], { seg: 9 }); }); }); r.shade('chest', 2.72, -2.55, 1.0, 0.65);
      r.make('carpet', (B) => B.rug(5.35, -1.0, 2.0, 1.25, 0.04, a, 'brown', b)); r.make('chair', (B) => B.chair(5.55, -1.4, -0.5, { m: 'dark', w: 0.62, cushion: a, fur: 'sacking' })); r.shade('chair', 5.55, -1.4, 0.85, 0.85);
      r.make('banner', (B) => KIT.banner(B, -0.72, 2.46, ZB + 0.6, 0.66, 0.95, a, b));
      r.make('ring', (B) => { const x = 2.5, z = -1.7, y = 2.1; for (let i = 0; i < 3; i++) { const q = i * 2.094; B.cyl('iron', 0.006, 0.006, 0.62, x + Math.cos(q) * 0.2, y + 0.32, z + Math.sin(q) * 0.2, Math.sin(q) * -0.62, 0, Math.cos(q) * 0.62); } B.cyl('iron', 0.01, 0.01, 0.26, x, 2.76, z); B.tor('oak', 0.42, 0.035, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); B.tor('brass', 0.458, 0.008, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); for (let i = 0; i < 8; i++) { const q = i * PI / 4 + 0.2, cx = x + Math.cos(q) * 0.42, cz = z + Math.sin(q) * 0.42; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0.016, 0.04], [0, 0.04]], cx, y + 0.028, cz, 14); B.cyl('wax', 0.013, 0.014, 0.09, cx, y + 0.1, cz); B.lick(cx, y + 0.147, cz, 1); } });
      r.glow('ring', 2.5, 2.24, -1.7, 1.5, 0xffb868, 0.24); r.lamp('ring', 2.5, 1.85, -1.4, 0xffbe78, 2.1, 8, 0.03);
    },

    // the bench in the evening window and the trestles before it, the leather to the left of them
    view: (lv) => ({ at: [2.3, 1.24, -2.2], from: [2.0, 2.4, 6.4], w: 8.2, h: 2.9, narrow: { at: [1.75, 1.08, -1.6], from: [2.1, 2.2, 6.0], w: 3.6, h: 2.5 } }),
    stand: () => ({ trade: 'woodworking', at: [0.62 / U, 0.1 / U], yaw: YAW, via: [[0.55, -1.05]] }),
    aisle: -1.15,
    work: {
      woodworking: { at: [0.62 / U, 0.1 / U], yaw: YAW, via: [[0.55, -1.05]], view: { at: [1.9, 1.02, -0.9], from: [2.3, 1.95, 5.4], w: 4.7, h: 2.3, narrow: { at: [1.0, 0.98, -0.5], from: [1.5, 1.8, 5.0], w: 2.3, h: 2.3 } } },
      leatherworking: { at: C, yaw: YAW, via: [[-4.6, -1.3]], view: { at: [-2.6, 1.05, -2.5], from: [-2.5, 1.95, 3.7], w: 4.7, h: 2.3, narrow: { at: [-3.85, 0.98, -2.2], from: [-3.4, 1.8, 3.4], w: 2.3, h: 2.3 } } }
    },
    tick(P, d) { A.home(P.mats, d.work, d.tier); },
    glimpse(B) { B.box('dark', 1.2, 0.08, 0.04, 0, 1.93, 0.05); WS.framesaw(B, -0.28, 1.66, 0.11, 0.55, 0.4, 0.03); WS.handsaw(B, 0.12, 1.76, 0.1, 0.42, -0.05); B.table(0, 0.42, 1.4, 0.58, 0.88, 'square', 'oak'); WS.plane(B, 0.25, 0.88, 0.4, 0.2, 0.42); for (let i = 0; i < 4; i++) B.box(i % 2 ? 'oak' : 'pale', 0.18, 2.0 - i * 0.12, 0.03, -0.7 + i * 0.03, 1.0 - i * 0.06, 0.16 + i * 0.035, -0.08); }
  });
})();
