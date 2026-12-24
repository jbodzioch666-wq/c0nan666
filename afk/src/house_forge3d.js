/* ==========================================================================
 * DEPTHCRAWL AFK - house_forge3d.js  (the hero's house: the forge; housekit3d.js says how a room is written)
 * ==========================================================================
 * The smithy of smithy3d.js at home, stone walls in the timber wing, the anvil where work3d.js has it; to the left of it, under a window of its own, the
 * jeweller's bench and furnace of finecraft3d.js. A level at a time:
 *   1  a sound bare forge of field stone: the fire, the anvil, a tub to quench in, two tongs and a hammer, hand bellows; a plain board and a fire pot for jewels
 *   2  the great bellows, all the tools on their rail, the grindstone, a joiner's bench with a vice; a jeweller's bench with drawers, the banded furnace
 *   3  dressed stone and slabs: finished arms in their rack and on the wall, bars, stock, the chain; the cabinet of stones, the oil lamp and its globe
 *   4  a master's forge: a copper hood, brass on the anvil and the tub, the arms over the rack, armour on its stand, a ring of candles, the necklaces, the strongbox
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, C = window.AFKSmithy, F = window.AFKFinecraft; if (!H || !C || !F) return;
  const PI = Math.PI, { U, ZB, FX, FZ, BED, FG } = C, Q = C.PIECES, JW = F.JEWELLER, JQ = JW.PIECES, KIT = H.kit, YAW = JW.YAW, CANDLE = KIT.CANDLE;
  const X0 = -6.4, X1 = 8.9, HH = 3.0, WIN = 7.35, JWIN = -3.55, AT = [0.72 / U, 0.16 / U];
  // the jeweller's corner: where tool and ring meet; what is moved with the bench, what stands along the wall (the furnace, the cabinet, the shelf)
  const JA = [-3.7, -1.35], dx = JA[0] - JW.AT[0], dz = JA[1] - JW.AT[1], dw = ZB - JW.ZB, TOP = JW.TOP, KX = -2.42, KZ = JW.KILN[1] + dw, CX = -5.2;
  const jp = (x, z) => { const p = JW.place(x, z); return [p[0] + dx, p[1] + dz]; };
  const own = (fn) => (B) => { F.stuffs(B.M, B.T); return fn(B); };   // (the stones, velvet and cherry wood the house has not)
  const near = (x, z) => 0.5 + 0.5 * KIT.bell(x, FX - 0.6, 3.0) * KIT.bell(z, -2.0, 2.6) + 0.25 * KIT.bell(x, WIN, 1.7) + 0.3 * KIT.bell(x, JWIN, 1.9) * KIT.bell(z, -2.2, 2.4);

  // ---- masonry: the bay round the fire of stone to the roof, the others to the height of a bench with a dressed ledge on it
  function* masonry(B, rough) {
    const ao = (x, y) => (rough ? 0.62 : 0.7) * (0.3 + 0.8 * near(x, ZB + 0.8)) * KIT.ramp((y + 0.1) / 0.6, 0.6) * (1 - 0.4 * KIT.sm(1.7, 3.0, y)) * (1 - 0.45 * KIT.bell(x, FX, 1.5) * KIT.sm(1.0, 2.2, y)), z = ZB + 0.03;
    B.face('joint', { to: '+z', a0: -1.75, a1: 4.75, b0: 0, b1: HH, at: z - 0.012, ao: (x, y) => 0.7 * ao(x, y) }); yield* KIT.wall(B, -1.75, 4.75, 0, HH, z, [], ao, rough);
    for (const [a, b] of [[X0, -1.75], [4.75, X1]]) { B.face('joint', { to: '+z', a0: a, a1: b, b0: 0, b1: 0.9, at: z - 0.006, ao: (x, y) => 0.7 * ao(x, y) }); yield* KIT.wall(B, a, b, 0, 0.9, z + 0.01, [], ao, rough); for (let x = a; x < b - 0.05; x += 0.62) { const w = Math.min(0.62, b - x), k = 1.5 * ao(x + w / 2, 0.9); B.box('cut', w - 0.008, 0.07, 0.13, x + w / 2, 0.935, ZB + 0.06, 0, 0, 0, { col: [k, k * 0.97, k * 0.93] }); } }
  }
  // the hearth's own stones: its front with the arch left out, its two sides
  function* hearth(B, rough) {
    Q.front(B, 'joint'); const { x0, ys, top, L, R } = FG, ao = (x, y) => (rough ? 0.62 : 0.74) * KIT.ramp((y + 0.05) / 0.35, 0.55), holes = []; for (let y = 0; y < 0.7; y += 0.1) { const c = Math.sqrt(Math.max(0, 0.29 - Math.pow(Math.max(0, y + 0.05 - ys), 2))); if (c > 0.1) holes.push([x0 - c, x0 + c, y, y + 0.05]); }
    yield* KIT.wall(B, L, R, 0, top, FZ, holes, ao, rough); const sd = (s) => B.at(s < 0 ? L : R, 0, 0, s * PI / 2, () => { for (const q of KIT.wall(B, s < 0 ? ZB : -FZ, s < 0 ? FZ : -ZB, 0, top, 0, [], ao, rough)); }); sd(-1); sd(1); yield;
    Q.arch(B); Q.slab(B); yield; Q.back(B); Q.beam(B);
  }
  // the smith's anvil of the town, stood on its stump where the hammer falls; fine: hoops of brass, its face polished
  function anvil(B, fine) {
    const T = B.T, k = 0.62 / U, w = 'oak', m = fine ? 'steel' : 'iron', o = { box: true, col: fine ? [0.8, 0.8, 0.84] : [1.5, 1.45, 1.42] };
    B.tilt(0.72 / U, 0, 0.18 / U, 0, -0.35, 0, () => {
      B.cyl(w, 0.17, 0.19, 0.42, 0, 0.21, 0, 0, 0, 0, { seg: 28, col: [0.8, 0.74, 0.68] }); for (const y of [0.08, 0.36]) B.tor(fine ? 'brass' : 'iron', 0.183 - (y > 0.2 ? 0.01 : 0), 0.009, 0, y, 0, PI / 2, 0, 0, null, { seg: 36 });
      const sh = new T.Shape(); sh.moveTo(-0.17, 0); sh.lineTo(0.15, 0); sh.lineTo(0.15, 0.035); sh.quadraticCurveTo(0.08, 0.05, 0.075, 0.12); sh.lineTo(0.17, 0.15); sh.lineTo(0.2, 0.25); sh.lineTo(0.12, 0.25); sh.lineTo(0.12, 0.27); sh.lineTo(-0.27, 0.27); sh.lineTo(-0.27, 0.2); sh.quadraticCurveTo(-0.16, 0.17, -0.1, 0.12); sh.quadraticCurveTo(-0.11, 0.05, -0.17, 0.035); sh.closePath();
      B.geo(m, new T.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.065), 0, 0.42, 0, 0, 0, 0, null, o); B.geo(m, new T.ConeGeometry(0.058, 0.22, 24), 0.31, 0.635, 0, 0, 0, -PI / 2, [1, 1, 0.85], o);
      B.box('steel', 0.36, 0.004, 0.125, -0.075, 0.703, 0, 0, 0, 0, { col: [1.05, 1.05, 1.1] });
      B.cyl(w, 0.012, 0.015, 0.32, 0.06, 0.72, 0.08, 0, 0.5, PI / 2, { seg: 14 }); B.box('steel', 0.05, 0.05, 0.11, -0.1, 0.728, 0, 0, 0.5, 0);
    }, [k, k, k]);
  }
  // a pair of hand bellows lying on the hearth, its nose to the fire
  function handBellows(B) {
    const T = B.T, sh = new T.Shape(); sh.moveTo(0.2, 0.018); sh.bezierCurveTo(0.1, 0.03, 0.06, 0.13, -0.06, 0.13); sh.bezierCurveTo(-0.16, 0.13, -0.18, 0.05, -0.2, 0.022); sh.lineTo(-0.34, 0.018); sh.lineTo(-0.34, -0.018); sh.lineTo(-0.2, -0.022); sh.bezierCurveTo(-0.18, -0.05, -0.16, -0.13, -0.06, -0.13); sh.bezierCurveTo(0.06, -0.13, 0.1, -0.03, 0.2, -0.018); sh.closePath();
    const bd = (y, rz) => B.geo('oak', new T.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 10 }).rotateX(-PI / 2), 0, y, 0, 0, 0, rz, null, { box: true });
    B.tilt(4.05, BED + 0.012, FZ - 0.22, 0, 0.5 + PI, 0, () => { bd(0, 0); bd(0.055, -0.14); for (let i = 0; i < 4; i++) B.lathe('leather', [[0.1 - i * 0.004, 0], [0.125 - i * 0.006, 0.012], [0.1 - i * 0.005, 0.024]], -0.06, 0.016 + i * 0.02, 0, 22, 0, 0, -0.035 * i); B.cyl('iron', 0.008, 0.016, 0.17, 0.27, 0.03, 0, 0, 0, -PI / 2, { seg: 12 }); for (let i = 0; i < 9; i++) B.sph('brass', 0.006, -0.06 + 0.11 * Math.cos(i * 0.7), 0.092 - 0.14 * 0.11 * Math.cos(i * 0.7) + 0.008, 0.11 * Math.sin(i * 0.7), null, { seg: 6 }); });
  }
  // a small fire pot of clay on three stones: the jeweller's first furnace
  function firePot(B) { B.at(KX, 0, KZ + 0.25, 0, () => { for (let i = 0; i < 3; i++) B.box('stone', 0.17, 0.13, 0.13, Math.cos(i * 2.1 + 0.5) * 0.17, 0.065, Math.sin(i * 2.1 + 0.5) * 0.17, 0, -i * 2.1, 0.04); B.lathe('clay', [[0, 0.13], [0.15, 0.13], [0.2, 0.2], [0.235, 0.36], [0.225, 0.44], [0.25, 0.46], [0.245, 0.48], [0.2, 0.47], [0.19, 0.36], [0, 0.35]], 0, 0, 0, 32, 0, 0, 0, { col: [0.62, 0.55, 0.5] }); B.lathe('soot', [[0, 0], [0.036, 0], [0.05, 0.03], [0.062, 0.09], [0.054, 0.09], [0.045, 0.035], [0, 0.02]], 0.02, 0.42, 0.02, 18, 0, 0, 0, { col: [2, 1.9, 1.9] }); for (let i = 0; i < 26; i++) { const a = B.R() * 6.28, q = 0.17 * Math.sqrt(B.R()); B.geo(i % 3 ? 'coal' : 'ember', new B.T.IcosahedronGeometry(0.022 + 0.014 * B.R(), 0), Math.cos(a) * q, 0.4 + 0.02 * B.R(), Math.sin(a) * q, B.R() * 6, B.R() * 6, 0); } }); }

  // a breastplate on its stand: keeled in front, a waist, a flared skirt of three lames, shoulder plates of four; edges rolled, brass rivets
  function cuirass(B) {
    const T = B.T, P = [[0.8, 0.215, 0.15], [0.86, 0.2, 0.14], [0.92, 0.186, 0.13], [0.975, 0.168, 0.118], [1.0, 0.163, 0.115], [1.06, 0.178, 0.132], [1.16, 0.205, 0.152], [1.26, 0.212, 0.15], [1.34, 0.198, 0.128], [1.4, 0.165, 0.105], [1.435, 0.115, 0.088]];
    const at = (y) => { let i = 1; while (i < P.length - 1 && P[i][0] < y) i++; const a = P[i - 1], b = P[i], u = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), e = u * u * (3 - 2 * u); return [a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]; };
    const pt = (a, y, o) => { const q = at(y), c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), 2.3) + Math.pow(Math.abs(s), 2.3), -1 / 2.3), keel = s > 0 ? 0.022 * Math.exp(-c * c * 40) * KIT.sm(0.98, 1.12, y) : 0; return [c * k * (q[0] + o), y, s * k * (q[1] + o) + keel]; };
    const skin = (y0, y1, o0, o1, nu, nv) => { const V = [], I = [], UV = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, p = pt(-i / nu * PI * 2, y0 + (y1 - y0) * v, o0 + (o1 - o0) * v); V.push(...p); UV.push(i / nu, v); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };
    const put = (g, m, k) => B.geo(m, g, 0, 0, 0, 0, 0, 0, null, { uvs: [1.2, 0.6], col: [k, k, k] }), roll = (y, o, m, r) => B.tube(m, Array.from({ length: 28 }, (q, i) => pt(i / 28 * PI * 2, y, o)), r, { n: 84, seg: 6, closed: true });
    B.tilt(0, 0, 0, 0, -0.35, 0, () => {
      put(skin(0.985, 1.435, 0, 0, 64, 26), 'steel', 0.95); for (let i = 0; i < 3; i++) put(skin(0.8 + i * 0.062, 0.885 + i * 0.062, 0.014, 0.001, 56, 4), 'steel', 0.82 + i * 0.05); roll(0.8, 0.016, 'brass', 0.006); roll(1.435, 0, 'brass', 0.007); B.tube('leather', Array.from({ length: 28 }, (q, i) => pt(i / 28 * PI * 2, 1.0, 0.006)), 0.012, { n: 84, seg: 6, closed: true });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const g = new T.SphereGeometry(0.1 - i * 0.005, 28, 12, 0, PI * 2, 0.0, 1.5), k = 0.95 - i * 0.05; B.tilt(s * (0.2 + i * 0.012), 1.32 - i * 0.042, 0, 0, 0, -s * (0.42 + i * 0.1), () => { B.geo('steel', g, 0, 0, 0, 0, 0, 0, [0.92, 0.85, 1.05], { col: [k, k, k] }); }); }
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = pt(PI / 2 + s * (0.5 + i * 0.16), 1.37 - i * 0.012, 0.004); B.sph('brass', 0.007, p[0], p[1], p[2], null, { seg: 7 }); }
    }, [1.22, 1, 1.2]);
  }

  const fires = (key) => (r, k) => r.obj(key, function* ({ T, P }) {
    const g = new T.Group(), bed = yield* C.coals(T), fl = C.flames(T), pit = C.ashPit(T); bed.position.set(FX, BED - 0.03, FZ - 0.76); fl.position.set(FX, BED + 0.06, FZ - 0.72); fl.scale.set(0.75 + 0.25 * k, k, 1); g.add(bed, fl, pit, C.lowCoals(T, bed), C.hotBar(T), C.water(T, P.mats.steel.m.envMap));
    g.userData.tick = (t) => { const f = C.breath(t); fl.material.uniforms.uT.value = t; bed.material.emissiveIntensity = 1.65 * f; pit.material.color.setScalar(0.9 * f); }; return g;
  });

  H.room('forge', {
    wing: 'timber', size: { x0: X0, x1: X1, zb: ZB, h: HH },
    middle: 2.4,
    step: (lv) => [0, 1, 2, 2, 3][lv],
    shell: (lv) => ({ floor: lv < 3 ? 'flags' : 'slabs', dado: null, win: lv < 2 ? [[WIN, 1.62, 0.95, 0.8], [JWIN, 1.66, 0.8, 0.76]] : lv < 4 ? [[WIN, 1.62, 1.15, 0.86], [JWIN, 1.66, 0.95, 0.9]] : [[WIN, 1.72, 1.25, 1.1], [JWIN, 1.74, 1.05, 1.1]],
      posts: [-1.75, 4.75], skip: [[X0, X1]], light: near }),
    walls(r, lv, d, step) { r.shell(step); r.make('shell:masonry:' + (lv < 3 ? 'rough' : 'dressed'), function* (B) { yield* masonry(B, lv < 3); }, { shell: true }); },

    level(r, lv, d) {
      const J = { x: dx, z: dz }, W = (x) => ({ x, z: dw }), b0 = jp(0.19, 0.28);
      // ---- the forge and all that smithing needs
      r.make('hearth:' + (lv < 3 ? 'rough' : 'dressed'), function* (B) { yield* hearth(B, lv < 3); }); r.make('hood:' + (lv > 3 ? 'copper' : 'plaster'), (B) => { Q.hood(B, lv > 3 ? 'copper' : 'plaster', lv > 3 ? [0.86, 0.94, 0.92] : [0.5, 0.48, 0.48]); if (lv > 3) { B.box('brass', 2.78, 0.05, 0.03, FX, 1.86, FZ + 0.015); for (let i = 0; i < 15; i++) B.sph('brass', 0.013, FX - 1.3 + i * 0.186, 1.86, FZ + 0.034, null, { seg: 8 }); } });
      const k = lv > 1 ? 1 : 0.72; fires('fire:' + k)(r, k); r.make('anvil:' + (lv > 3 ? 'fine' : 'plain'), (B) => anvil(B, lv > 3)); r.make('quench', Q.quench);
      r.lamp('fire', FX, 1.3, FZ + 0.5, 0xff8038, 3.4 * k, 10, 0.14); r.glow('fire' + k, FX, BED + 0.28, FZ - 0.3, 2.5 * k, 0xff6a20, 0.42); r.glow('ash', FX - 0.25, 0.16, FZ + 0.03, 1.0, 0xff5a18, 0.35);
      r.lamp('day', WIN - 0.2, 1.8, ZB + 1.4, 0xffd8a0, [0, 0.8, 1.3, 1.5, 1.7][lv], 8, 0); r.lamp('anvil', 1.75, 1.6, -0.9, 0xffa468, 0.9, 5, 0.08);
      r.air('sparks', C.sparks); r.shade('forge', FX, FZ - 0.5, 2.9, 1.9); r.shade('quench', 4.72, -2.42, 0.75, 0.75); r.shade('anvil', 1.47, 0.36, 0.62, 0.62);
      r.make('coal:' + (lv > 1), (B) => Q.coal(B, lv > 1 ? 230 : 110)); r.shade('coal', 1.28, -3.82, 1.3, 0.9); r.make('broom', (B) => B.broom(4.95, -3.75, -0.2));
      r.bracket('lamp', -1.75, 1.98, ZB, 1.5);
      // ---- the jeweller's corner: the block and the ring on it are benchwork3d.js's
      r.bench('ring', 'jewelcrafting', JA[0], JA[1], YAW); r.shade('jbench', b0[0], b0[1], 1.45, 1.25); r.lamp('jday', JWIN, 1.75, ZB + 1.2, 0xffd8a0, [0, 0.8, 1.2, 1.3, 1.5][lv], 6.5, 0);
      const L = jp(0.72, 0.2), kf = lv > 1 ? 0.75 : 0.5; r.lamp('jfire', KX, 1.0, KZ + 0.95, 0xff7c34, lv > 1 ? 1.5 : 0.8, 6, 0.14); r.glow('jfire' + (lv > 1), KX, lv > 1 ? 0.7 : 0.45, KZ + 0.42, 1.2 * kf / 0.75, 0xff6a20, 0.42);

      if (lv === 1) {
        r.make('handbellows', handBellows); r.make('peg', (B) => Q.rail(B, 4)); r.make('stores', (B) => { B.barrel(-1.15, 0, -3.8, 0.27, 0.72); B.sack(-0.45, 0, -3.75, 0.24, 0.58, { m: 'leather' }); B.crate(0.2, 0, -3.9, 0.6, 0.36, 0.42, 0.08, 'old'); }); r.shade('stores', -0.5, -3.8, 1.9, 0.65);
        r.make('table', (B) => { B.table(WIN, ZB + 0.55, 1.6, 0.68, 0.86, 'trestle', 'old'); C.hammer(B, WIN - 0.4, 0.89, ZB + 0.6, 0.34, 1, PI / 2, 1.2); B.ingots(WIN + 0.35, 0.86, ZB + 0.5, 5, 'copper', 0.2); for (let i = 0; i < 3; i++) B.cyl('iron', 0.01, 0.01, 0.62, WIN - 0.05 + i * 0.03, 0.872, ZB + 0.45 + i * 0.05, 0, 0.1 * i, PI / 2, { seg: 8 }); B.crate(WIN + 0.95, 0, -2.95, 0.5, 0.34, 0.4, -0.3, 'old'); }); r.shade('table', WIN, ZB + 0.55, 1.75, 0.8); r.shade('crate', WIN + 0.95, -2.95, 0.62, 0.55);
        // (a board on squared legs, a candle, a fire pot)
        r.make('jboard', (B) => B.at(JA[0], 0, JA[1], YAW, () => { B.table(0.19, 0.28, 1.2, 0.88, TOP, 'square', 'old'); B.jar(0.62, TOP, 0.5, 0.05, 0.13, 'clay'); B.bowl(0.42, TOP, 0.52, 0.075, 0.045, 'clay'); C.tongs(B, 0.2, TOP + 0.01, 0.5, 0.01, 0); })); r.stick('jcandle', L[0], TOP, L[1], 0.12, 'dish'); r.lamp('jl', L[0] + 0.05, TOP + 0.5, L[1] + 0.2, 0xffb868, 1.1, 5, 0.06);
        r.make('firepot', firePot); r.shade('firepot', KX, KZ + 0.25, 0.7, 0.7); r.make('jseat', (B) => { B.stool(-5.5, -1.9, 0.46, 'old'); B.crate(CX + 0.1, 0, ZB + 0.4, 0.9, 0.42, 0.46, 0, 'old'); B.jar(CX - 0.1, 0.43, ZB + 0.42, 0.08, 0.2, 'clay', 'cloth'); }); r.shade('jcrate', CX + 0.1, ZB + 0.4, 1.0, 0.6); r.shade('jstool', -5.5, -1.9, 0.42, 0.42); return;
      }
      // ---- 2: a smith's own shop
      r.prop('bellows', 'forge_bellows', 5.5, 0, -3.35, 0); r.shade('bellows', 5.45, -3.3, 2.0, 0.95); r.make('rail', (B) => Q.rail(B)); if (lv < 4) r.make('apron', Q.apron);
      r.prop('bench', 'workbench', WIN, 0, -3.8, 0, { scale: 1.12, none: (B) => B.table(0, 0, 1.7, 0.7, 0.9, 'square', 'oak') }); r.shade('bench', WIN, -3.8, 2.1, 1.0); r.make('vice', Q.vice);
      r.prop('grind', 'whetstone_wheel', -1.2, 0, -2.75, 0.55); r.shade('grind', -1.2, -2.75, 0.85, 0.9); r.make('stock', Q.stock);
      r.make('jdesk', own(JQ.bench), J); r.make('gallery', own(JQ.gallery), J); r.make('jrack', own(JQ.rack), J); r.make('jstool', (B) => B.stool(-5.45, -1.9, 0.5, 'dark')); r.shade('jstool', -5.45, -1.9, 0.45, 0.45);
      r.make('furnace', JQ.furnace, W(KX - JW.KILN[0])); r.make('crucibles', JQ.crucibles, W(KX - JW.KILN[0])); r.shade('furnace', KX, KZ, 1.05, 0.9); r.obj('jfire', ({ T }) => { const g = new T.Group(), f = JW.mouthFire(T); g.add(f, JW.melted(T)); g.position.set(KX - JW.KILN[0], 0, dw); g.userData.tick = (t) => f.material.color.setScalar(0.88 + 0.08 * Math.sin(t * 2.2) + 0.05 * Math.sin(t * 6.7 + 1)); return g; });
      r.air('motes', (K) => K.motes({ n: K.n(44), x0: -2.6, x1: 4, z0: -1.9, z1: 0.6, y0: 0.15, y1: 1.3, col: 0xffc890, size: 0.0065 }));
      if (lv === 2) {
        r.make('stores2', (B) => { B.barrel(-0.3, 0, -3.85, 0.27, 0.72); B.sack(0.3, 0, -3.85, 0.24, 0.58, { m: 'leather' }); B.crate(-1.05, 0, -3.95, 0.7, 0.42, 0.42, 0, 'oak'); B.ingots(-1.05, 0.44, -3.95, 6, 'iron', 0.1); }); r.shade('stores2', -0.4, -3.9, 1.9, 0.7); r.stick('jcandle', L[0], TOP, L[1], 0.13); r.lamp('jl', L[0] + 0.05, TOP + 0.55, L[1] + 0.2, 0xffb868, 1.4, 6, 0.05);
        r.make('jchest', (B) => { B.crate(CX, 0, ZB + 0.4, 1.1, 0.5, 0.5, 0, 'oak'); B.jar(CX - 0.3, 0.52, ZB + 0.42, 0.08, 0.2, 'stoneware', 'cloth'); B.jar(CX - 0.05, 0.52, ZB + 0.38, 0.06, 0.15, 'glazed'); B.bookstack(CX + 0.3, 0.52, ZB + 0.42, 2, 0.8); }); r.shade('jchest', CX, ZB + 0.4, 1.25, 0.65); return;
      }
      // ---- 3: a rich forge
      r.make('shoes', Q.shoes); r.make('chain', Q.chain); const bx = lv > 3 ? 7.35 : 6.3; r.prop('bars:' + bx, 'rl_goods_bars', bx, 0, -2.45, 0.5, { scale: 0.9 }); r.shade('bars' + bx, bx, -2.45, 0.62, 0.72); r.prop('rack', 'weapon_rack', -0.45, 0, ZB + 0.16, 0, { scale: 0.95 }); r.shade('rack', -0.45, -3.95, 1.8, 0.6);
      r.make('blades', Q.blades, { x: 3.72 });
      r.make('cabinet', own(JQ.cabinet), W(CX - JW.CAB[0])); r.shade('cabinet', CX, ZB + 0.34, 1.72, 0.7); r.make('trays', own(JQ.trays), J); r.make('wire', own(JQ.wire), J); r.make('jlamp', own((B) => { JQ.lamp(B); JQ.globe(B); }), J);
      r.obj('globe', ({ T, P }) => { const g = new T.Group(), q = JW.globeLight(T, P.mats.steel.m.envMap, JA); q.forEach((m) => g.add(m)); g.userData.tick = (t) => { const f = 0.92 + 0.05 * Math.sin(t * 6.3) * Math.sin(t * 2.3) + 0.03 * Math.sin(t * 11); q[1].material.color.setRGB(0.6 * f, 0.48 * f, 0.31 * f); q[2].material.opacity = f; }; return g; });
      r.flame('jl', L[0], TOP + 0.208, L[1], 0.25); r.glow('jl', L[0], TOP + 0.25, L[1], 1.0, CANDLE, 0.5); r.lamp('jl', L[0], TOP + 0.5, L[1] + 0.12, 0xffbc74, 2.1, 7, 0.05);
      const shelf = lv < 4 ? 1 : 0; if (shelf) r.make('jshelf', JQ.shelf, { x: JWIN - 4.4, y: -0.02, z: dw });
      // (where the stones catch the light)
      const t1 = jp(-0.12, 0.46), t2 = jp(0.24, 0.45), gl = [[t1[0], TOP + 0.05, t1[1], 0.05, 1], [t1[0] + 0.08, TOP + 0.05, t1[1] - 0.05, 0.045, 1], [t1[0] - 0.07, TOP + 0.05, t1[1] + 0.06, 0.045, 1], [t2[0], TOP + 0.05, t2[1], 0.04, 1], [CX - 0.25, 0.56, ZB + 0.66, 0.06, 1], [CX + 0.33, 0.75, ZB + 0.64, 0.05, 1]]; if (lv > 3) for (const s of [-1, 0, 1]) gl.push([CX + 0.03 + s * 0.433, 1.72, ZB + 0.2, 0.08, 1]);
      r.obj('glints:' + lv, ({ T }) => { const m = F.sparks(T, gl); m.userData.tick = (t) => { m.material.uniforms.uT.value = t; }; return m; });
      if (lv === 3) { r.make('jbox', own(JQ.onCabinet), W(CX - JW.CAB[0])); r.bracket('lamp2', 8.55, 2.0, ZB, 1.1); return; }
      // ---- 4: the master's forge
      const [a, b] = KIT.cloth(d);
      r.make('brassware', (B) => { for (const y of [0.1, 0.34, 0.6]) B.tor('brass', 0.3 * (0.82 + 0.18 * Math.sin(PI * (0.06 + 0.88 * y / 0.68))) + 0.004, 0.012, 4.72, y, -2.42, PI / 2, 0, 0, null, { seg: 36, sc: [1, 1, 1.6] }); for (const s of [-1, 1]) for (const y of [1.65, 1.83]) B.box('brass', 0.075, 0.02, 0.222, FX + s * 0.98, y, FZ - 0.05); for (let i = 0; i < 4; i++) B.box('slate', 0.86, 0.02, 0.86, FX - 1.32 + i * 0.88, 0.004, FZ + 0.48, 0, 0, 0, { col: [1.9, 1.85, 1.8] }); });
      r.make('arms', (B) => { const x = -0.45, y = 2.1, z = ZB + 0.13; for (const s of [-1, 1]) B.tilt(x + s * 0.47, y + 0.4, z, 0, 0, s * -0.86, () => C.blade(B, 0, 0, 0, 1.25, 0, 0.055)); }); r.make('shield', (B) => { const x = -0.45, y = 2.13, z = ZB + 0.13; KIT.banner(B, x, 2.62, ZB + 0.075, 1.0, 0.95, a, b); B.lathe(b, [[0, 0.07], [0.12, 0.062], [0.25, 0.03], [0.29, 0.012]].reverse(), x, y, z, 40, PI / 2); B.lathe('steel', [[0.275, 0.012], [0.285, 0.034], [0.315, 0.026], [0.32, 0.004], [0.3, 0]].reverse(), x, y, z, 40, PI / 2); B.lathe('brass', [[0, 0.12], [0.03, 0.115], [0.06, 0.09], [0.068, 0.066], [0.085, 0.06], [0.085, 0.052]].reverse(), x, y, z, 28, PI / 2); for (let i = 0; i < 4; i++) B.box('steel', 0.03, 0.2, 0.008, x + Math.sin(i * PI / 2 + PI / 4) * 0.175, y + Math.cos(i * PI / 2 + PI / 4) * 0.175, z + 0.055, 0, 0, -(i * PI / 2 + PI / 4)); for (let i = 0; i < 12; i++) B.sph('brass', 0.009, x + Math.cos(i * PI / 6) * 0.298, y + Math.sin(i * PI / 6) * 0.298, z + 0.034, null, { seg: 8 }); });
      r.prop('armour', 'armour_stand', 6.3, 0, -2.4, -0.35, { scale: [0.66, 1, 1] }); r.shade('armour', 6.3, -2.4, 0.8, 0.8); r.make('cuirass', cuirass, { x: 6.3, z: -2.4 }); r.art('helm', 'warden_helm', 6.3, 1.63, -2.4, 0, -0.35, 0, { fit: 0.37, tier: 2, cls: 'warden' });
      r.make('candles', (B) => { const x = 6.35, z = -1.7, y = 2.08; for (let i = 0; i < 3; i++) { const q = i * 2.094; B.cyl('iron', 0.006, 0.006, 0.62, x + Math.cos(q) * 0.2, y + 0.3, z + Math.sin(q) * 0.2, Math.sin(q) * -0.62, 0, Math.cos(q) * 0.62); } B.cyl('iron', 0.01, 0.01, 0.36, x, y + 0.72, z); B.tor('iron', 0.42, 0.024, x, y, z, PI / 2, 0, 0, null, { seg: 40 }); for (let i = 0; i < 4; i++) B.cyl('iron', 0.011, 0.011, 0.84, x, y, z, PI / 2, i * PI / 4 + 0.2, 0); B.sph('brass', 0.05, x, y - 0.02, z); for (let i = 0; i < 8; i++) { const q = i * PI / 4 + 0.2, u = x + Math.cos(q) * 0.42, v = z + Math.sin(q) * 0.42; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0.016, 0.04], [0, 0.04]], u, y + 0.018, v, 14); B.cyl('wax', 0.013, 0.014, 0.09, u, y + 0.093, v); B.lick(u, y + 0.14, v, 1); } });
      r.glow('candles', 6.35, 2.2, -1.7, 1.5, 0xffb868, 0.26); r.lamp('candles', 6.35, 1.85, -1.5, 0xffbe78, 1.9, 8, 0.03);
      r.make('gold', (B) => { B.ingots(7.95, 0.94, -3.72, 7, 'gold', 0.25); });
      // the jeweller's: the necklaces behind glass, the scales, the strongbox under the window, a carpet before the bench
      r.make('necklaces', own(JQ.necklaces), W(CX - JW.CAB[0])); r.prop('scales', 'rl_scales', CX - 0.35, JW.CAB[2], ZB + 0.34, 0.12, { scale: 0.74 }); r.make('jbooks', (B) => { B.bookstack(CX + 0.45, JW.CAB[2], ZB + 0.34, 3, 0.9); }); r.prop('strongbox', 'coin_chest', JWIN + 0.05, 0, ZB + 0.45, 0.08, { scale: 0.95 }); r.shade('strongbox', JWIN + 0.05, ZB + 0.45, 1.0, 0.75);
      r.make('carpet', (B) => B.rug(-4.35, -0.95, 2.2, 1.3, 0.03, a, 'brown', b));
    },

    // the fire a little right of the middle, the bench under its window, the jeweller's corner to the left; on a phone the anvil and the fire
    light: (lv) => { const q = KIT.LIGHT.timber[[0, 1, 2, 2, 3][lv]]; return Object.assign({}, q, { hemi: [0xd8ccc0, 0x4a3424, q.hemi[2] * 0.8], key: [0xffd4a4, q.key[1] * 0.82] }); },
    view: { at: [3.25, 1.1, -1.9], from: [2.5, 2.35, 6.0], w: 7.4, h: 3.45, narrow: { at: [2.35, 1.08, -2.0], from: [2.2, 2.05, 6.0], w: 3.6, h: 2.6 } },
    stand: () => ({ trade: 'smithing', at: AT, yaw: YAW, via: [[0.2, -0.45]] }),
    aisle: -0.32,
    work: {
      smithing: { at: AT, yaw: YAW, via: [[0.2, -0.45]], view: { at: [1.95, 1.05, -0.9], from: [2.0, 1.95, 5.4], w: 4.6, h: 2.3, narrow: { at: [1.45, 0.98, -0.5], from: [1.6, 1.8, 5.0], w: 2.4, h: 2.3 } } },
      jewelcrafting: { at: JA, yaw: YAW, via: [[-4.6, -0.6]], view: { at: [-3.0, 1.02, -2.2], from: [-3.0, 1.9, 4.2], w: 4.4, h: 2.2, narrow: { at: [-3.75, 0.98, -1.9], from: [-3.4, 1.75, 3.8], w: 2.3, h: 2.2 } } }
    },
    tick(P, d) { F.home(P.mats, d.tier); P.mats.ember.m.emissiveIntensity = 0.6 * C.breath(P.t); },
    glimpse(B) { B.box('stone', 1.25, 0.72, 0.62, 0.1, 0.36, 0.34); B.box('cut', 1.35, 0.1, 0.7, 0.1, 0.77, 0.34); B.box('ember', 0.6, 0.05, 0.36, 0.1, 0.84, 0.36); B.box('beam', 1.4, 0.16, 0.14, 0.1, 1.62, 0.62); B.box('plaster', 1.2, 1.1, 0.5, 0.1, 2.2, 0.28, 0, 0, 0, { col: [0.6, 0.56, 0.54] }); C.tongs(B, -0.62, 1.7, 0.1, 0.5, 0); C.hammer(B, -0.45, 1.7, 0.1, 0.34, 1); }
  });
})();
