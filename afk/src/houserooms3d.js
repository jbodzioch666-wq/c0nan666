/* ==========================================================================
 * DEPTHCRAWL AFK - houserooms3d.js  (what stands in each room of the hero's house, level by level; house3d.js puts it there)
 * ==========================================================================
 * ROOMS[id](r, lv, d): lv the room's level (1 up), d ui.placeData('house'): { rooms, cls, people, gear, pet, coat, finds, rich }. Each call names
 * its pieces by key; keys that are new are built, keys that are gone are taken out. Metres in the room's own frame (x -2.3 .. 2.3, the back
 * wall at ZB, us toward +z). r: see house3d.js. B: joinery3d.js.
 * ========================================================================== */
(function () {
  'use strict';
  var W = 4.6, H = 2.72, ZB = -3.1, PI = Math.PI;
  var FIRE = 0xff8a3c, CANDLE = 0xffb060, DUSK = 0x8c9cc8, SUNSET = 0xffa870;
  var ROOMS = {};

  // ---- the trades worked for real in the hero's house: at: where tool and work meet, yaw: the way the hero faces (0: at us). The bench a trade
  // needs beyond what the room has (d.work: the trade being worked there) stands only while it is worked (house3d.js puts it
  // away and brings it back, it is made once). Their boards are as high as at the trade's own place (benchwork3d.js TOP, work3d.js `stock`).
  var WORK = {
    smithing:       { room: 'forge', at: [0.62, -1.75], yaw: 0, via: [[1.1, -0.8], [1.08, -2.3]], look: [0.5, 0], tall: 0.12 },
    jewelcrafting:  { room: 'forge', at: [1.5, -1.3], yaw: 0, via: [[1.0, -0.8], [1.0, -1.9]], look: [0.1, 0] },
    woodworking:    { room: 'workshop', at: [-0.95, -1.35], yaw: 0.6, via: [[-1.55, -0.8]], look: [0.15, 0] },
    leatherworking: { room: 'workshop', at: [0.45, -1.25], yaw: 0.17, via: [[0.05, -0.8], [0.05, -1.8]], look: [0.25, 0] },
    tailoring:      { room: 'loom', at: [1.0, -1.55], yaw: -0.17, via: [[0.55, -0.8], [0.55, -2.1]], look: [0.2, 0] },
    alchemy:        { room: 'still', at: [0.45, -1.95], yaw: 0, via: [[-0.5, -0.8], [-0.5, -2.3]], look: [0.1, 0] },
    cooking:        { room: 'hearth', at: [-0.3, -1.7], yaw: -1.2, via: [[0.6, -0.8]], look: [0, 0] },
    herbalism:      { room: 'garden', at: [-0.74, -2.2], yaw: -PI / 2 - 0.1, via: [[-0.1, -0.8]], look: [0.05, 0], reach: 0.3, low: true, late: { lv: 3, at: [-0.74, -1.24] } }   // (late: from the bed in front once there is one)
  };
  // a trade's bench: a table with its near right corner about (x, z) before the point of contact, square to the piece that lies on it
  function workBench(r, trade, x0, x1, z0, z1, ry, m) {
    var A = WORK[trade], h = (window.AFKBenchWork ? window.AFKBenchWork.TOP[trade] : 0.33) * 2.035;
    r.make('wb:' + trade, function (B) { B.at(A.at[0], 0, A.at[1], ry, function () { B.table((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, h, 'square', m); }); });
    r.bench('wp:' + trade, trade, A.at[0], A.at[1], A.yaw); r.shade('wb:' + trade, A.at[0] + (x0 + x1) / 2, A.at[1] + (z0 + z1) / 2, x1 - x0 + 0.15, z1 - z0 + 0.15); return h;
  }

  // the pieces of the house's own that several rooms use
  function hangLamp(r, key, x, z, k, y) { y = y || H - 0.42; r.make(key, function (B) { B.lantern(x, y, z, H - 0.17 - y); }, { swing: false }); r.glow(key + 'g', x, y - 0.17, z, 0.55, CANDLE, 0.5); r.lamp(key + 'l', x, y - 0.2, z + 0.12, CANDLE, (k || 1.5) * 1.35, 4.2, 0.08); }

  ROOMS.hearth = function (r, lv, d) {
    r.prop('hearth', 'hearth_stone', -0.55, 0, ZB, 0, { none: hearthStand }); r.shade('hearth', -0.55, -2.5, 2.4, 1.2);
    // the fire: logs across iron dogs, embers, three flames, its light on the room
    r.make('fire', function (B) { B.at(0, -0.055, 0.14, 0, function () { [-1, 1].forEach(function (s) { B.box('iron', 0.03, 0.03, 0.42, -0.55 + s * 0.24, 0.24, ZB + 0.42); B.cyl('iron', 0.014, 0.018, 0.34, -0.55 + s * 0.24, 0.3, ZB + 0.62); B.sph('iron', 0.028, -0.55 + s * 0.24, 0.48, ZB + 0.62); });
      for (var i = 0; i < 4 + (lv > 2 ? 2 : 0); i++) B.cyl('dark', 0.045, 0.05, 0.62, -0.55 + (i % 2) * 0.04, 0.29 + Math.floor(i / 2) * 0.075, ZB + 0.33 + (i % 2) * 0.12, 0, (i % 2 ? 1 : -1) * 0.12, PI / 2, { seg: 9, col: [0.35, 0.28, 0.24] });
      for (i = 0; i < 40; i++) B.sph('ember', 0.014 + B.R() * 0.02, -0.83 + B.R() * 0.56, 0.175 + B.R() * 0.03, ZB + 0.28 + B.R() * 0.28, [1.2, 0.7, 1], { seg: 6 }); }); });
    [[-0.68, 0.27, 2.0], [-0.52, 0.3, 2.5], [-0.38, 0.27, 1.8]].forEach(function (f, i) { r.flame('f' + i, f[0], f[1], ZB + 0.54 + (i % 2) * 0.06, f[2] * (0.85 + lv * 0.05)); });
    r.glow('fg', -0.55, 0.52, ZB + 0.7, 1.7, 0xff7a28, 0.5); r.lamp('fl', -0.5, 0.7, ZB + 1.3, FIRE, 2.7 + 0.25 * lv, 5.6, 0.16);
    r.make('basics', function (B) { B.stool(0.98, -2.15, 0.44, 'oak'); B.logs(-2.0, 0, -2.82, 0.42, 3 + (lv > 2 ? 2 : 0), 0.055, 0.38); B.jar(0.82, 0, -2.85, 0.13, 0.3, 'clay', 'cloth'); B.broom(1.0, -2.95, 0.1); B.bowl(0.98, 0.44, -2.15, 0.085, 0.06, 'oak', 'bread'); });
    r.shade('st', 0.98, -2.15, 0.4, 0.4);
    if (d.work === 'cooking') cookStand(r);
    if (lv >= 2) {
      r.prop('chair', 'arm_chair', -1.33, 0, -1.62, 0.95, { none: function (B) { B.chair(0, 0, 0, { m: 'dark', w: 0.6, cushion: 'wine', fur: 'sacking' }); } }); r.shade('chair', -1.33, -1.62, 0.8, 0.8);
      r.make('rug', function (B) { B.rug(-0.45, -1.35, 1.9, 1.05, 0.04, 'red', 'brown', 'ochre'); });
      r.make('mantel', function (B) { B.jar(-0.2, 1.31, ZB + 0.86, 0.055, 0.13, 'glazed'); B.bookstack(-1.02, 1.31, ZB + 0.86, 3, 0.62); B.bottle(-0.05, 1.31, ZB + 0.85, 0.032, 0.17, 'clay'); }, { y: 0 });
      r.stick('c1', 0.24, 1.31, ZB + 0.86, 0.12); r.stick('c2', -1.36, 1.31, ZB + 0.86, 0.09);
    }
    if (lv >= 3) {
      r.make('table', function (B) { B.table(1.35, -1.75, 1.25, 0.72, 0.76, 'turned', 'oak'); B.bench(1.35, -1.2, 1.1, 0, 'oak'); B.loaf(1.05, 0.76, -1.8, 0.11, 0.3); B.box('oak', 0.36, 0.02, 0.22, 1.07, 0.765, -1.8, 0, 0.2); B.mug(1.42, 0.76, -1.62, 0.04, 0.11); B.mug(1.78, 0.76, -1.85, 0.04, 0.11); B.plate(1.55, 0.76, -1.9, 0.12); B.cheese(1.55, 0.775, -1.9, 0.075, 0.06); B.jar(1.28, 0.76, -1.95, 0.075, 0.2, 'stoneware'); B.basket(1.76, 0.76, -1.62, 0.12, 0.08, 'apple'); });
      r.stick('ct', 1.33, 0.76, -1.75, 0.15); r.shade('table', 1.35, -1.7, 1.5, 1.2);
      r.make('pans', function (B) { B.box('dark', 0.9, 0.05, 0.04, 1.55 - 1.05 + 0.12, 2.12, ZB + 0.12); [0.34, 0.6, 0.86].forEach(function (x, i) { B.pan(x, 1.98 - i * 0.01, ZB + 0.11, 0.12 - i * 0.018); }); });
      r.make('curt', function (B) { B.curtain(1.12, 2.2, ZB + 0.13, 0.26, 1.35, 'red', { tie: 0.62, folds: 60 }); B.curtain(1.98, 2.2, ZB + 0.13, 0.26, 1.35, 'red', { tie: 0.62, folds: 60 }); B.cyl('iron', 0.012, 0.012, 1.3, 1.55, 2.21, ZB + 0.13, 0, 0, PI / 2); });
    }
    if (lv >= 4) {
      hangLamp(r, 'lan', 1.35, -1.7, 1.7);
      r.make('best', function (B) { B.shelf(-2.02 + 0.42 - 0.12, 1.62, ZB + 0.06, 0.55, 0.2, 2, 0.34, 'dark'); for (var i = 0; i < 3; i++) { B.plate(0, 0, 0, 0.001); B.lathe('steel', [[0, 0], [0.09, 0.004], [0.1, 0.012]], -1.9 + i * 0.19, 2.08, ZB + 0.12, 20, PI / 2 - 0.15); B.mug(-1.9 + i * 0.17, 1.64, ZB + 0.18, 0.035, 0.09); } });
      r.make('ledge', function (B) { [-0.78, -0.55, -0.34].forEach(function (x, i) { B.lathe('brass', [[0, 0], [0.06, 0.003], [0.075 + (i === 1 ? 0.02 : 0), 0.012]], x, 1.31 + 0.075 + (i === 1 ? 0.02 : 0), ZB + 0.8, 22, PI / 2 - 0.2); }); B.curtain(-1.95, 1.45, ZB + 0.14, 0.5, 0.75, 'green', { folds: 9, amp: 0.012, rod: 'brass' }); B.box('ochre', 0.24, 0.24, 0.006, -1.95, 1.1, ZB + 0.165, 0, 0, PI / 4); });
      r.make('hams', function (B) { B.ham(1.0, H - 0.17, -2.55, 0.8); B.ham(1.72, H - 0.17, -2.6, 0.7); B.onions(2.05, H - 0.2, -2.45, 9); B.bunch(1.36, H - 0.17, -2.62, 0.34, [0.42, 0.44, 0.26]); });
      r.make('silver', function (B) { B.bottle(1.62, 0.76, -1.98, 0.042, 0.27); B.plate(1.1, 0.76, -1.55, 0.12); B.rug(1.35, -0.42, 1.7, 0.7, -0.03, 'green', 'brown', 'linen'); });
    }
  };
  // the cook's fire: a forged stand drawn up before the hearth, a basket of coals in it, bars across for the pan
  function cookStand(r) {
    var A = WORK.cooking.at, x = A[0], z = A[1];
    r.make('cook', function (B) { B.at(x, 0, z, 0.35, function () {
      var i, a, q = 0.19;
      [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.tube('iron', [[s * 0.27, 0.012, t * 0.27], [s * 0.225, 0.3, t * 0.225], [s * 0.195, 0.75, t * 0.195], [s * 0.2, 1.02, t * 0.2], [s * 0.205, 1.165, t * 0.205]], 0.0125, { n: 18, seg: 8 }); B.sph('iron', 0.022, s * 0.272, 0.016, t * 0.272, [1.2, 0.6, 1.2], { seg: 10 }); }); });
      [0.34, 0.93, 1.09].forEach(function (y, k) { var w = k ? 0.4 : 0.45; [-1, 1].forEach(function (s) { B.box('iron', w, 0.022, 0.012, 0, y, s * (k ? q + 0.01 : 0.222)); B.box('iron', 0.012, 0.022, w, s * (k ? q + 0.01 : 0.222), y, 0); }); });
      for (i = 0; i < 6; i++) { a = -0.16 + i * 0.064; [-1, 1].forEach(function (s) { B.box('iron', 0.01, 0.17, 0.01, a, 1.01, s * (q + 0.008)); B.box('iron', 0.01, 0.17, 0.01, s * (q + 0.008), 1.01, a); }); B.box('iron', 0.014, 0.012, 0.38, a, 0.925, 0); }
      for (i = 0; i < 5; i++) B.box('iron', 0.42, 0.012, 0.016, 0, 1.17, -0.17 + i * 0.085); [-1, 1].forEach(function (s) { B.box('iron', 0.016, 0.014, 0.4, s * 0.2, 1.168, 0); });
      B.box('dark', 0.44, 0.024, 0.44, 0, 0.36, 0); B.logs(0, 0.372, 0, 0.36, 2, 0.034, 0.36);
      for (i = 0; i < 70; i++) B.sph(i % 3 ? 'ember' : 'black', 0.02 + B.R() * 0.02, (B.R() - 0.5) * 0.32, 0.955 + B.R() * 0.09, (B.R() - 0.5) * 0.32, [1.2, 0.85, 1], { seg: 6 });
    }); });
    r.shade('cook', x, z, 0.62, 0.62); r.flame('ck1', x - 0.06, 1.05, z + 0.03, 0.55); r.flame('ck2', x + 0.07, 1.05, z - 0.05, 0.45); r.glow('ckg', x, 1.08, z, 0.7, 0xff7a28, 0.45); r.lamp('ckl', x + 0.1, 1.25, z + 0.35, FIRE, 0.9, 2.2, 0.16);
  }
  // (the hearth until its own piece is there: a breast of field stones, an arched mouth, an oak mantel)
  function hearthStand(B) {
    var w = 1.95, d = 0.62, mw = 1.02, mh = 0.92, i;
    [-1, 1].forEach(function (s) { B.box('stone', (w - mw) / 2, 1.34, d, s * (w + mw) / 4, 0.67, d / 2); }); B.box('stone', mw + 0.02, 0.3, d, 0, 1.19, d / 2); B.box('soot', mw, 1.05, 0.03, 0, 0.55, 0.05); [-1, 1].forEach(function (s) { B.box('soot', 0.02, 1.05, d - 0.06, s * (mw / 2 - 0.005), 0.55, d / 2 - 0.02); });
    for (i = 0; i < 7; i++) { var a = (i - 3) * 0.2; B.box('stone', 0.17, 0.27, 0.1, Math.sin(a) * 0.86, mh + 0.05 + Math.cos(a) * 0.4 - 0.4 + 0.14, d + 0.01, 0, 0, -a * 0.8); }
    B.box('dark', w + 0.24, 0.12, d + 0.16, 0, 1.38 - 0.02, d / 2 + 0.05); B.box('stone', 1.5, H - 1.42, d * 0.78, 0, 1.42 + (H - 1.42) / 2, d * 0.39); B.box('stone', w + 0.3, 0.09, 0.5, 0, 0.045, d + 0.2); B.box('soot', mw, 0.1, d - 0.05, 0, 0.09, d / 2);
  }

  // ---- the larder: salt and smoke, more on the shelves every level
  ROOMS.larder = function (r, lv, d) {
    r.lamp('day', 1.35, 1.75, ZB + 0.7, DUSK, 0.7, 2.6, 0); hangLamp(r, 'lan', -0.35, -1.75, 1.9);
    r.prop('salt', 'salt_barrel', -1.2, 0, -1.95, 0.3, { none: function (B) { B.barrel(0, 0, 0, 0.3, 0.8, { open: 'paper' }); B.sph('paper', 0.24, 0, 0.75, 0, [1, 0.25, 1]); } }); r.shade('salt', -1.2, -1.95, 0.75, 0.75);
    r.make('wallshelf', function (B) { B.shelf(-1.3, 1.62, ZB + 0.07, 1.35, 0.26, 1, 0.3, 'dark'); [-1.82, -1.6, -1.38, -1.15, -0.92, -0.74].forEach(function (x, i) { if (i % 3 === 2) B.bottle(x, 1.636, ZB + 0.2, 0.045, 0.24, i % 2 ? 'glazed' : 'clay'); else B.jar(x, 1.636, ZB + 0.2, 0.075, 0.17 + (i % 2) * 0.05, i % 2 ? 'stoneware' : 'clay', 'cloth'); }); });
    r.make('crates', function (B) { B.crate(1.72, 0, -2.62, 0.62, 0.4, 0.46, -0.08, 'old', false); for (var i = 0; i < 18; i++) B.sph('apple', 0.042, 1.5 + (i % 6) * 0.085, 0.37 + (i % 2) * 0.03, -2.78 + Math.floor(i / 6) * 0.14, [1, 0.9, 1], { seg: 10, col: [0.8 + B.R() * 0.5, 0.7 + B.R() * 1.4, 0.8] }); B.sack(1.08, 0, -2.72, 0.19, 0.52); }); r.shade('crates', 1.5, -2.62, 1.2, 0.6);
    r.make('beam', function (B) { B.cyl('iron', 0.012, 0.012, 3.4, 0, H - 0.3, -2.1, 0, 0, PI / 2); [-1.5, -0.5, 0.5, 1.5].forEach(function (x) { B.cyl('iron', 0.006, 0.006, 0.14, x, H - 0.23, -2.1); }); B.onions(-1.15, H - 0.3, -2.1, 10); B.bunch(0.55, H - 0.3, -2.1, 0.32, [0.4, 0.42, 0.24]); B.ham(1.0, H - 0.3, -2.1, 0.85); });
    if (lv >= 2) {
      r.prop('shelves', 'larder_shelves', 0.0, 0, ZB + 0.06, 0, { none: larderShelves }); r.shade('shelves', 0, -2.85, 1.7, 0.6);
      r.make('beam2', function (B) { B.ham(-0.72, H - 0.3, -2.1, 0.95); B.sausages(1.28, H - 0.28, -2.1, 5); B.onions(-1.42, H - 0.3, -2.1, 8); });
      r.make('flour', function (B) { B.sack(-1.88, 0, -2.6, 0.23, 0.62, { m: 'linen' }); B.sack(-1.45, 0, -2.78, 0.2, 0.56); B.basket(-1.75, 0, -2.05, 0.21, 0.2, 'bread'); }); r.shade('flour', -1.7, -2.6, 1.0, 0.6);
    }
    if (lv >= 3) {
      r.make('ale', function (B) { B.cradle(1.5, -1.68, 1.05, 0.3); B.barrel(1.26, 0.13, -1.68, 0.225, 0.62, { lie: true, tap: true }); B.barrel(1.74, 0.13, -1.68, 0.225, 0.62, { lie: true, tap: true }); B.barrel(1.5, 0.51, -1.68, 0.225, 0.62, { lie: true, tap: true }); B.mug(1.12, 0, -1.15, 0.05, 0.13, 'steel'); }); r.shade('ale', 1.5, -1.65, 1.2, 0.9);
      r.make('cheeses', function (B) { B.shelf(-1.3, 1.98, ZB + 0.07, 1.35, 0.26, 1, 0.3, 'dark'); [-1.76, -1.44, -1.1, -0.8].forEach(function (x, i) { B.cheese(x, 1.996, ZB + 0.2, 0.11 - (i % 2) * 0.02, 0.09); if (i % 2) B.cheese(x, 2.086, ZB + 0.2, 0.08, 0.07); }); });
      r.make('beam3', function (B) { B.ham(0.18, H - 0.3, -2.1, 0.8); B.ham(-0.3, H - 0.3, -2.12, 0.7); B.bunch(1.72, H - 0.3, -2.1, 0.3, [0.46, 0.4, 0.22]); });
    }
    if (lv >= 4) {
      r.make('full', function (B) { B.table(-0.15, -1.5, 0.95, 0.5, 0.8, 'square', 'oak', 0.06); B.box('dark', 0.4, 0.025, 0.24, -0.32, 0.815, -1.5, 0, 0.2); B.ham(-0.32, 1.32, -1.5, 0.0001); B.loaf(0.07, 0.8, -1.6, 0.11, 0.5); B.loaf(0.2, 0.8, -1.4, 0.1, -0.3); B.cheese(-0.32, 0.828, -1.5, 0.12, 0.09); B.basket(-0.22, 0, -1.5, 0.19, 0.2, 'apple'); });
      r.stick('ct', -0.02, 0.8, -1.36, 0.12, 'dish'); r.shade('full', -0.15, -1.5, 1.1, 0.6);
      r.make('fish', function (B) { for (var i = 0; i < 6; i++) { var x = 0.62 + i * 0.1; B.cyl('straw', 0.002, 0.002, 0.1, x, H - 0.34, -1.5, 0, 0, 0, { seg: 4 }); B.sph('steel', 0.5, x, H - 0.55, -1.5, [0.045, 0.33, 0.09], { seg: 12, col: [0.55, 0.52, 0.45] }); B.geo('steel', new B.T.ConeGeometry(0.05, 0.08, 4), x, H - 0.73, -1.5, 0, 0, 0, [0.3, 1, 1], { col: [0.5, 0.46, 0.4] }); } B.cyl('iron', 0.012, 0.012, 1.4, 0.9, H - 0.3, -1.5, 0, 0, PI / 2); });
      r.make('copper', function (B) { B.pan(-0.02 - 0.6, 1.35, ZB + 0.12, 0.13); B.pan(-0.98, 1.36, ZB + 0.12, 0.11); B.bowl(-1.55, 0.02, -1.1, 0.0001, 0.0001); });
    }
  };
  function larderShelves(B) {
    B.rackcase(0, 0, 1.4, 1.95, 0.4, [0.12, 0.52, 0.92, 1.3, 1.64], 'oak'); var k = 0, W2 = 0.62;
    [[0.135, 0.3], [0.535, 0.28], [0.935, 0.26], [1.315, 0.22], [1.655, 0.2]].forEach(function (q, row) { for (var x = -W2 + 0.06; x < W2 - 0.03; k++) { var rr = 0.055 + B.R() * 0.03, m = ['stoneware', 'clay', 'glazed', 'stoneware'][k % 4]; if (k % 5 === 3) B.bottle(x + rr, q[0], 0.2, rr * 0.72, q[1] * 0.95, 'glazed'); else if (k % 7 === 5) B.cheese(x + rr, q[0], 0.2, rr * 1.2, 0.08); else B.jar(x + rr, q[0], 0.18 + B.R() * 0.05, rr, q[1] * (0.62 + B.R() * 0.24), m, k % 2 ? 'cloth' : true); x += rr * 2 + 0.03; } });
  }

  // ---- the armoury: what the hero wears in fights, on its stand and its pegs
  ROOMS.armoury = function (r, lv, d) {
    hangLamp(r, 'lan', 0.35, -1.7, 2.1); r.lamp('fill', -1.4, 1.7, -1.6, CANDLE, 0.9, 2.6, 0.05);
    var set = (window.AFKBody && window.AFKBody.gearSet({ cls: d.cls, gear: d.gear }, false)) || {}, g = d.gear || {}, fam = g.chest ? g.chest.fam : null, ct = g.chest ? g.chest.tier : 1;
    r.prop('stand', 'armour_stand', -1.15, 0, -2.45, 0.25, { scale: [0.7, 1, 1], none: function (B) { B.box('dark', 0.5, 0.05, 0.08, 0, 0.03, 0); B.box('dark', 0.08, 0.05, 0.5, 0, 0.055, 0); B.cyl('oak', 0.03, 0.035, 1.5, 0, 0.8, 0); B.box('oak', 0.46, 0.06, 0.05, 0, 1.34, 0); B.lathe('oak', [[0, 0], [0.035, 0], [0.07, 0.08], [0.068, 0.16], [0, 0.21]], 0, 1.5, 0, 16); } });
    r.shade('stand', -1.15, -2.45, 0.75, 0.65);
    if (fam) r.make('cuirass' + fam + ct, function (B) { cuirass(B, -1.15, 0, -2.45, 0.25, fam, ct); });
    if (g.head && set.helm) r.art('helm', set.helm, -1.15, 1.71, -2.44, 0, 0.25, 0, { fit: 0.36, tier: g.head.tier, cls: d.cls });
    // the weapon on two pegs, the off-hand under it
    if (g.weapon && set.weapon) { var staff = d.cls === 'pyro' || d.cls === 'reaver'; r.art('weapon', set.weapon, 0.62, 1.72, ZB + 0.13, 0, 0, PI / 2 - 0.0, { fit: { pyro: 1.55, reaver: 1.35, vow: 1.0, warden: 1.05, hex: 0.5, purse: 0.45, lantern: 0.7 }[d.cls] || 1, tier: g.weapon.tier, cls: d.cls }); r.make('pegs' + (staff ? 2 : 1), function (B) { B.box('dark', staff ? 1.5 : 1.15, 0.1, 0.035, 0.62, 1.66, ZB + 0.05); [-0.28, 0.28].forEach(function (x) { B.cyl('iron', 0.011, 0.011, 0.13, 0.62 + x, 1.67, ZB + 0.12, PI / 2 - 0.25); }); }); }
    if (g.weapon && set.bow) { r.art('weapon', set.bow, 0.62, 1.5, ZB + 0.14, 0, PI / 2, 0, { fit: 1.45, tier: g.weapon.tier, cls: d.cls }); if (set.quiver) r.art('quiver', set.quiver, 1.1, 1.35, ZB + 0.2, 0, 0, 0.1, { fit: 0.7, tier: g.offhand ? g.offhand.tier : 1, cls: d.cls }); r.make('pegs', function (B) { B.box('dark', 0.9, 0.1, 0.035, 0.75, 1.62, ZB + 0.05); [0.58, 0.68, 1.1].forEach(function (x) { B.cyl('iron', 0.011, 0.011, 0.13, x, 1.64, ZB + 0.12, PI / 2 - 0.25); }); }); }
    r.make('chest', function (B) { B.crate(1.75, 0, -2.6, 0.78, 0.42, 0.48, -0.1, 'dark'); [-0.25, 0.25].forEach(function (x) { B.box('iron', 0.05, 0.44, 0.5, 1.75 + x, 0.22, -2.6 - x * 0.1, 0, -0.1); }); B.jar(1.62, 0.44, -2.6, 0.05, 0.1, 'clay'); B.curtain(1.95, 0.46, -2.33, 0.34, 0.24, 'linen', { amp: 0.01 }); B.bench(0.62, -2.7, 1.0, 0, 'dark', 0.42); }); r.shade('chest', 1.75, -2.6, 0.95, 0.65); r.shade('bench', 0.62, -2.7, 1.15, 0.45);
    if (lv >= 2) {
      r.prop('rack', 'weapon_rack', -0.22, 0, ZB + 0.08, 0, { scale: 0.85, none: spearRack }); r.shade('rack', -0.22, -2.85, 1.3, 0.5);
      var off = set.shield ? [set.shield, 0.74] : set.offhand ? [set.offhand, 0.32] : set.book ? [set.book, 0.3] : set.censer ? [set.censer, 0.42] : null;
      if (g.offhand && off) { var bk = set.book || set.censer; r.art('off', off[0], bk ? 0.75 : 0.62, bk ? 0.45 : set.offhand ? 1.44 : 1.02, bk ? -2.7 : ZB + 0.1, 0, 0, set.offhand ? PI / 2 : 0, { fit: off[1], back: !!set.shield, foot: !!bk, tier: g.offhand.tier, cls: d.cls }); }
    }
    if (lv >= 3) {
      r.prop('wheel', 'whetstone_wheel', 1.45, 0, -1.7, -0.75, { none: function (B) { B.lathe('stoneware', [[0, -0.05], [0.3, -0.05], [0.31, 0], [0.3, 0.05], [0, 0.05]], 0, 0.66, 0, 34, PI / 2); [-1, 1].forEach(function (s) { B.box('oak', 0.06, 0.8, 0.06, 0.3, 0.4, s * 0.13, 0, 0, 0.18); B.box('oak', 0.06, 0.8, 0.06, -0.3, 0.4, s * 0.13, 0, 0, -0.18); B.box('oak', 0.75, 0.06, 0.05, 0, 0.64, s * 0.13); }); B.cyl('iron', 0.015, 0.015, 0.42, 0, 0.66, 0, PI / 2); B.box('iron', 0.02, 0.18, 0.02, 0, 0.59, 0.21); B.box('oak', 0.34, 0.13, 0.17, 0, 0.3, 0); } }); r.shade('wheel', 1.45, -1.7, 1.0, 0.75);
      r.make('oils', function (B) { B.shelf(1.62, 1.55, ZB + 0.07, 0.85, 0.2, 2, 0.34, 'dark'); [1.3, 1.45, 1.6].forEach(function (x, i) { B.bottle(x, 1.566, ZB + 0.18, 0.04, 0.17 + i * 0.02, i % 2 ? 'glazed' : 'clay'); }); B.bolt(1.85, 1.61, ZB + 0.18, 0.045, 0.24, 'linen', 0, PI / 2); B.bookstack(1.75, 1.906, ZB + 0.18, 2, 0.7); B.jar(1.42, 1.906, ZB + 0.18, 0.06, 0.13, 'stoneware', true); });
    }
    if (lv >= 4) {
      r.make('banners', function (B) { var c = facCols(d); banner(B, -1.72, 2.42, ZB + 0.12, 0.44, 1.1, c[0], c[1]); });
      r.make('steelwall', function (B) { for (var i = 0; i < 3; i++) blade(B, 0.3 + i * 0.32, 2.36, ZB + 0.1, 0.72, i); B.box('dark', 1.1, 0.07, 0.03, 0.62, 2.28, ZB + 0.05); });
      r.make('rug', function (B) { var c = facCols(d); B.rug(0, -1.25, 2.1, 0.95, 0, c[0], 'brown', c[1]); });
    }
    if (lv >= 5) {
      r.make('second', function (B) { cuirass(B, 0.62 + 0.0, 0.44, -2.72, 0.0, 'metal', 12, 0.62, true); B.box('dark', 0.05, 0.05, 0.05, 0.62, 0.45, -2.72); });
      r.stick('s1', 0.25, 0.42, -2.62, 0.16, 'stick', 'brass'); r.stick('s2', 0.98, 0.42, -2.62, 0.16, 'stick', 'brass');
      r.make('goldtrim', function (B) { [[-0.95, 0], [0.95, 0]].forEach(function (q) { B.box('brass', 0.012, 0.6, 0.012, 0.62 + q[0] * 0.62, 2.05, ZB + 0.075); }); B.tor('gold', 0.13, 0.014, -0.22, 2.12, ZB + 0.12); blade(B, -0.22, 2.42, ZB + 0.11, 0.62, 5, 0.75); blade(B, -0.22, 2.42, ZB + 0.12, 0.62, 5, -0.75); });
    }
  };
  function facCols(d) { var P = window.AFK_DATA.PEOPLES[d.people]; return P && P.faction === 'thorn' ? ['green', 'violet'] : ['blue', 'ochre']; }
  // a breastplate, a jerkin or a robe on the stand: a torso's shape in the family's stuff
  function cuirass(B, x, y, z, ry, fam, tier, s, bust) {
    var m = fam === 'metal' ? 'steel' : fam === 'cloth' ? ['brown', 'red', 'blue', 'violet'][tier % 4] : 'leather', T = [[0.45, 0.42, 0.4], [0.75, 0.76, 0.8], [0.4, 0.42, 0.46], [1.1, 1.12, 1.2], [0.4, 0.62, 0.5], [0.75, 0.9, 1.1], [0.9, 0.75, 0.45], [1.25, 1.02, 0.6], [0.45, 0.38, 0.55], [1.2, 1.28, 1.4], [0.55, 0.95, 0.95], [0.85, 0.35, 0.3]][Math.max(0, Math.min(11, tier - 1))];
    var c = fam === 'metal' ? T : [1.05, 1.0, 0.95], long = fam === 'cloth' ? 0.62 : 0;
    B.tilt(x, y + (bust ? -0.6 : 0), z, 0, ry, 0, function () {
      var pts = long ? [[0.29, 0.34], [0.27, 0.5], [0.23, 0.75], [0.185, 0.98]] : [[0.215, 0.82], [0.205, 0.88], [0.18, 0.98]];
      pts = pts.concat([[0.195, 1.08], [0.225, 1.2], [0.235, 1.3], [0.2, 1.4], [0.1, 1.455], [0.082, 1.49]]);
      var g = new B.T.LatheGeometry(pts.map(function (p) { return new B.T.Vector2(p[0], p[1]); }), 36), P = g.attributes.position;
      for (var i = 0; i < P.count; i++) { var X = P.getX(i), Y = P.getY(i), Z = P.getZ(i), k = Y > 1 && Z > 0 ? 1 + 0.12 * Math.exp(-Math.pow((Y - 1.22) / 0.12, 2)) : 1, f = fam !== 'metal' ? 1 + 0.03 * Math.sin(Math.atan2(Z, X) * 12) * Math.max(0, 1.1 - Y) * 2 : 1; P.setXYZ(i, X * f, Y, Z * 0.68 * k * f); } g.computeVertexNormals();
      B.geo(m, g, 0, 0, 0, 0, 0, 0, null, { uvs: [1.4, 0.8], col: c });
      if (fam === 'metal') { B.box('steel', 0.012, 0.44, 0.012, 0, 1.17, 0.168, 0.02, 0, 0, { col: c }); B.tor('brass', 0.088, 0.009, 0, 1.485, 0, PI / 2, 0, 0, null, { sc: [1, 0.72, 1] });
        [-1, 1].forEach(function (q) { for (var j = 0; j < 4; j++) B.sph('steel', 0.115 - j * 0.006, q * (0.215 + j * 0.022), 1.36 - j * 0.045, 0, [0.95, 0.62, 1.05], { seg: 18, rz: q * -0.4, col: c }); });
        for (i = 0; i < 3; i++) B.lathe('steel', [[0.222 + i * 0.012, 0.8 - i * 0.055], [0.208 + i * 0.012, 0.87 - i * 0.055]], 0, 0, 0, 30, 0, 0, 0, { sc: [1, 1, 0.72], col: c }); }
      else { [-1, 1].forEach(function (q) { B.tilt(q * 0.215, 1.37, 0, 0, 0, q * 0.22, function () { B.lathe(m, long ? [[0.105, -0.46], [0.075, -0.2], [0.082, 0], [0.05, 0.05], [0, 0.06]] : [[0.088, -0.13], [0.09, -0.04], [0.06, 0.04], [0, 0.055]], 0, 0, 0, 16, 0, 0, 0, { col: c }); }); });
        for (i = 0; i < 6; i++) B.box('dark', 0.05, 0.008, 0.006, 0, 1.02 + i * 0.06, 0.152 + (i > 1 ? 0.016 : 0), 0, 0, i % 2 ? 0.4 : -0.4); }
      B.lathe('leather', [[0.196, 0.945], [0.2, 0.95], [0.2, 0.99], [0.196, 0.995]], 0, 0, 0, 30, 0, 0, 0, { sc: [1, 1, 0.72] }); B.box('brass', 0.05, 0.05, 0.012, 0, 0.97, 0.146);
    }, s ? [s, s, s] : null);
  }
  function blade(B, x, y, z, l, k, rz) { B.tilt(x, y, z, 0, 0, rz || 0, function () { var w = 0.042 + (k % 2) * 0.012, sh = new B.T.Shape(); sh.moveTo(-w / 2, -0.17); sh.lineTo(-w / 2, -l + 0.08); sh.lineTo(0, -l); sh.lineTo(w / 2, -l + 0.08); sh.lineTo(w / 2, -0.17); sh.closePath(); var g = new B.T.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.008, bevelSegments: 1 }); B.geo('steel', g, 0, 0, 0, 0, 0, 0, null, { box: true, col: [1.1, 1.1, 1.15] }); B.box('iron', 0.19, 0.018, 0.022, 0, -0.165, 0.002); B.cyl('leather', 0.013, 0.014, 0.13, 0, -0.095, 0.002); B.sph('iron', 0.021, 0, -0.022, 0.002); }); }
  function banner(B, x, y, z, w, h, a, b) { B.curtain(x, y, z, w, h, a, { folds: 9, amp: 0.011, rod: 'dark' }); B.box(b, w, 0.045, 0.006, x, y - h + 0.03, z + 0.016); B.box(b, 0.2, 0.2, 0.006, x, y - h * 0.4, z + 0.018, 0, 0, PI / 4); B.box(a, 0.12, 0.12, 0.007, x, y - h * 0.4, z + 0.021, 0, 0, PI / 4); }
  function spearRack(B) { B.box('dark', 1.4, 0.08, 0.36, 0, 0.12, 0.2); B.box('dark', 1.4, 0.07, 0.05, 0, 1.15, 0.1); [-0.68, 0.68].forEach(function (x) { B.box('dark', 0.07, 1.25, 0.07, x, 0.62, 0.1); B.box('dark', 0.07, 0.08, 0.42, x, 0.04, 0.22); }); for (var i = 0; i < 6; i++) { var x = -0.5 + i * 0.2; B.cyl('oak', 0.013, 0.015, 1.75, x, 1.0, 0.18, -0.06, 0, 0); if (i % 3 === 1) { var sh = new B.T.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(0.17, 0.02, 0.15, 0.24); sh.quadraticCurveTo(0.06, 0.16, 0, 0.18); sh.closePath(); B.geo('steel', new B.T.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 }), x, 1.66, 0.12, 0, 0, 0, null, { box: true }); } B.lathe('steel', [[0.014, 0], [0.018, 0.05], [0.034, 0.1], [0.002, 0.26], [0, 0.26]], x, 1.86, 0.127, 8, 0, 0, 0, { sc: [1, 1, 0.4] }); } }

  // ---- the forge
  ROOMS.forge = function (r, lv, d) {
    r.make('hearthstone', forgeHearth); r.shade('fh', -0.95, -2.5, 1.7, 1.3);
    r.make('coals', function (B) { for (var i = 0; i < 40; i++) B.sph(i % 3 ? 'ember' : 'black', 0.024 + B.R() * 0.026, -1.3 + B.R() * 0.7, 0.885 + B.R() * 0.03, -2.75 + B.R() * 0.5, [1.2, 0.8, 1], { seg: 6 }); });
    r.flame('f1', -1.08, 0.9, -2.52, 1.5); r.flame('f2', -0.86, 0.9, -2.56, 1.2); r.glow('fg', -0.95, 1.05, -2.35, 1.5, 0xff6a20, 0.5); r.lamp('fl', -0.85, 1.25, -1.95, FIRE, 2.7 + lv * 0.2, 5.2, 0.18);
    r.make('anvil', function (B) { B.anvil(0.62, -1.75, 0, 1.18); B.box('ember', 0.035, 0.022, 0.24, 0.6, 0.885, -1.74); }); r.shade('anvil', 0.62, -1.75, 0.7, 0.6);
    r.make('quench', function (B) { B.barrel(-0.0 + 0.02, 0, -2.6, 0.27, 0.62, { open: 'navy' }); B.sack(2.0, 0, -1.75, 0.2, 0.45, { m: 'black' }); });
    if (d.work === 'jewelcrafting') { var jh = workBench(r, 'jewelcrafting', -0.4, 0.58, -0.17, 0.32, 0, 'dark'); r.stick('wjc', 1.94, jh, -1.38, 0.12, 'stick', 'brass'); r.lamp('wjl', 1.85, 1.2, -1.05, CANDLE, 1.0, 2.4, 0.08); } r.shade('quench', 0.02, -2.6, 0.7, 0.7);
    r.tool('tongs', 'tongs', -0.42, 1.25, -2.2, 0, 0, PI);
    r.lamp('win', 1.5, 1.8, ZB + 0.8, DUSK, 0.5, 2.4, 0);
    if (lv >= 2) {
      r.prop('bellows', 'forge_bellows', -1.6, 0, -1.4, -2.05, { scale: 0.82, none: function (B) { B.tilt(0, 0.8, 0, 0, 0, -0.12, function () { [-0.02, 0.22].forEach(function (y, i) { var sh = new B.T.Shape(); sh.moveTo(0.62, 0); sh.quadraticCurveTo(0.2, 0.34, -0.4, 0.28); sh.lineTo(-0.4, -0.28); sh.quadraticCurveTo(0.2, -0.34, 0.62, 0); B.geo('oak', new B.T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), 0, y, 0, -PI / 2, 0, 0, null, { box: true, grain: 0 }); }); for (var k = 0; k < 5; k++) B.sph('leather', 0.5, 0.05, 0.02 + k * 0.045, 0, [0.9 - k * 0.03, 0.05, 0.54], { seg: 20 }); B.cyl('iron', 0.02, 0.035, 0.35, 0.75, 0.1, 0, 0, 0, -PI / 2); }); [-0.35, 0.3].forEach(function (x) { [-0.2, 0.2].forEach(function (z) { B.box('oak', 0.06, 0.76, 0.06, x, 0.38, z); }); }); } }); r.shade('bellows', -1.6, -1.4, 0.95, 1.4);
      r.make('toolwall', function (B) { B.box('dark', 1.35, 0.09, 0.035, 0.5, 1.86, ZB + 0.06); for (var i = 0; i < 6; i++) B.cyl('iron', 0.007, 0.007, 0.08, -0.03 + i * 0.21, 1.86, ZB + 0.1, PI / 2); });
      [['smithhammer', -0.03, 1.8], ['tongs', 0.18, 1.78], ['jewelhammer', 0.39, 1.82], ['smithhammer', 0.6, 1.8], ['tongs', 0.81, 1.78], ['chisel', 1.02, 1.8]].forEach(function (q, i) { r.tool('tw' + i, q[0], q[1], q[2] - 0.22, ZB + 0.12, 0, PI / 2, q[0] === 'tongs' ? PI : 0); });
    }
    if (lv >= 3) {
      r.make('ingots', function (B) { B.table(1.74, -2.55, 0.95, 0.62, 0.82, 'square', 'dark'); B.ingots(1.48, 0.82, -2.6, 8, 'copper', 0.1); B.ingots(1.78, 0.82, -2.65, 6, 'steel', -0.1); B.ingots(2.05, 0.82, -2.6, 3, 'gold', 0.2); B.ingots(1.7, 0.0, -2.5, 9, 'iron', 0.0); }); r.shade('ingots', 1.74, -2.55, 1.1, 0.8);
      r.make('jewels', function (B) { B.box('leather', 0.26, 0.012, 0.18, 1.6, 0.826, -2.38); [[1.54, [0.5, 0.05, 0.06]], [1.6, [0.05, 0.3, 0.12]], [1.66, [0.06, 0.12, 0.5]]].forEach(function (q) { B.geo('potion', new B.T.OctahedronGeometry(0.016), q[0], 0.845, -2.38, 0.3, q[0] * 9, 0, [1, 0.8, 1], { col: q[1] }); }); }); r.stick('cj', 1.95, 0.82, -2.36, 0.12, 'dish');
    }
    if (lv >= 4) {
      hangLamp(r, 'lan', 1.55, -1.65, 1.6);
      r.make('hood', function (B) { B.lathe('copper', [[0.74, 0], [0.74, 0.04], [0.3, 0.52], [0.2, 0.62], [0.2, 1.2]], -0.95, 1.52, -2.55, 4, 0, PI / 4, 0, { sc: [1, 1, 0.72] }); B.box('brass', 1.08, 0.05, 0.8, -0.95, 1.53, -2.55); });
      r.make('work', function (B) { for (var i = 0; i < 4; i++) blade(B, 0.5 + i * 0.16, 2.42, ZB + 0.11, 0.5 + (i % 2) * 0.1, i); B.box('dark', 0.75, 0.05, 0.03, 0.74, 2.37, ZB + 0.06); B.lathe('steel', [[0.0, 0.1], [0.05, 0.09], [0.24, 0.02], [0.25, 0]], 1.74, 1.05, -2.85, 26, 1.25, 0, 0); B.sph('brass', 0.04, 1.74, 1.07, -2.74); });
      r.make('chain', function (B) { for (var i = 0; i < 16; i++) B.tor('iron', 0.022, 0.0055, 0.15, H - 0.2 - i * 0.05, -1.35, 0, i % 2 ? PI / 2 : 0, 0, null, { sc: [0.8, 1.35, 1], seg: 12 }); B.tor('iron', 0.045, 0.01, 0.15, H - 1.03, -1.35, 0, 0, 0.6, 4.4); });
    }
  };
  function forgeHearth(B) { var x = -0.95, z = -2.55; B.box('stone', 1.5, 0.78, 1.02, x, 0.39, z); B.box('stone', 1.6, 0.09, 1.1, x, 0.82, z); [-1, 1].forEach(function (s) { B.box('stone', 0.14, 0.16, 1.0, x + s * 0.7, 0.94, z); }); B.box('soot', 1.3, 0.02, 0.9, x, 0.872, z); B.box('stone', 1.5, H - 0.86, 0.22, x, 0.86 + (H - 0.86) / 2, ZB + 0.14); B.box('soot', 1.0, 0.7, 0.02, x, 1.24, ZB + 0.262); B.box('soot', 0.46, 0.4, 0.02, x, 0.36, z + 0.512); B.box('dark', 0.62, 0.09, 0.04, x, 0.6, z + 0.52); }

  // ---- the workshop
  ROOMS.workshop = function (r, lv, d) {
    r.lamp('day', 0.1, 1.8, ZB + 0.8, SUNSET, 1.2, 3.4, 0); hangLamp(r, 'lan', -0.75, -1.6, 1.8);
    r.prop('bench', 'workbench', 0.15, 0, -2.5, 0, { scale: 1.17, none: function (B) { B.table(0, 0, 1.9, 0.72, 0.88, 'square', 'oak'); B.box('oak', 0.3, 0.16, 0.1, -0.72, 0.8, 0.42); B.cyl('iron', 0.016, 0.016, 0.24, -0.72, 0.78, 0.5, PI / 2); B.cyl('oak', 0.012, 0.012, 0.26, -0.72, 0.78, 0.6, 0, 0, PI / 2); B.box('oak', 1.6, 0.03, 0.5, 0, 0.2, 0); } }); r.shade('bench', 0.15, -2.5, 2.1, 0.95);
    r.make('shavings', function (B) { for (var i = 0; i < 60; i++) { var x = -0.9 + B.R() * 2.1, z = -2.0 + B.R() * 0.6; B.tor('pale', 0.014 + B.R() * 0.014, 0.0035, x, 0.012, z, B.R() * 3, B.R() * 3, 0, 4.2, { seg: 9, sc: [1, 1, 3] }); } });
    r.make('cut', function (B) { B.box('pale', 1.5, 0.03, 0.24, -0.3, 0.9, -2.3); });
    // the beam being sawn, on two low trestles by the bench's end (the saw goes at its near end, house3d.js STAND: the beam as high and as deep as the trade's own, work3d.js `stock`)
    if (d.work === 'leatherworking') workBench(r, 'leatherworking', -0.105, 0.95, -0.17, 0.4, 0, 'oak');
    function trestle(B, x, z) { B.box('oak', 0.62, 0.08, 0.09, x, 0.645, z); [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.box('oak', 0.05, 0.64, 0.05, x + s * 0.24, 0.312, z + t * 0.09, t * -0.2, 0, s * 0.16); }); }); }
    if (d.work !== 'woodworking') { r.make('beam', function (B) {
      B.box('pale', 0.2, 0.17, 1.06, -1.18, 0.77, -2.3); B.box('soot', 0.202, 0.055, 0.006, -1.18, 0.829, -1.95);
      [-2.68, -2.12].forEach(function (z) { trestle(B, -1.18, z); });
    }); r.shade('beam', -1.18, -2.35, 0.8, 1.1); }
    // (sawn for real: the trestles drawn out onto the floor, the timber on them the sawyer's own, work3d.js; along his left hand from the cut)
    else { var Aw = WORK.woodworking; r.make('wsaw', function (B) { B.at(Aw.at[0], 0, Aw.at[1], Aw.yaw + PI / 2, function () { [0.13, 0.71].forEach(function (z) { trestle(B, -0.07, z); }); }); }); r.shade('wsaw', Aw.at[0] + 0.35, Aw.at[1] - 0.2, 1.1, 0.9); }
    r.make('planks', function (B) { for (var i = 0; i < 6; i++) B.box(i % 2 ? 'pale' : 'oak', 0.17, 2.2, 0.03, -2.0 + i * 0.075, 1.08, ZB + 0.32 + i * 0.012, -0.15, 0.2, 0.015 * (i - 2)); B.crate(1.75, 0, -2.6, 0.55, 0.38, 0.42, 0.1, 'pale', false); }); r.shade('planks', -1.8, -2.85, 0.8, 0.5);
    r.tool('saw', 'saw', -0.98, 1.62, ZB + 0.1, 0, PI / 2, 0); r.tool('axe', 'woodaxe', 1.0, 1.35, ZB + 0.1, 0, PI / 2, 0); r.tool('mal', 'mallet', 1.72, 0.0 + 0.44, -2.6, PI / 2, 0.4, 0);
    if (lv >= 2) {
      r.prop('frame', 'tanning_frame', 1.58, 0, -1.92, -0.7, { none: function (B) { [-1, 1].forEach(function (s) { B.box('oak', 0.07, 1.8, 0.07, s * 0.65, 0.9, 0); B.box('oak', 0.06, 0.06, 0.5, s * 0.65, 0.03, 0); B.box('oak', 1.4, 0.07, 0.06, 0, 0.92 + s * 0.78, 0); }); B.hide(0, 0.92, 0.01, 1.1, 1.35, 'hide'); for (var i = 0; i < 18; i++) { var a = i / 18 * 6.283; B.tube('straw', [[Math.cos(a) * 0.5, 0.92 + Math.sin(a) * 0.62, 0.01], [Math.cos(a) * 0.64, 0.92 + Math.sin(a) * 0.76, 0]], 0.004, { n: 2, seg: 4 }); } } }); r.shade('frame', 1.58, -1.92, 1.3, 0.6);
      r.make('toolrow', function (B) { B.box('dark', 0.55, 0.08, 0.03, -0.95, 1.84, ZB + 0.06); B.shelf(1.05, 1.98, ZB + 0.07, 0.7, 0.2, 1, 0.3, 'oak'); [0.82, 0.97, 1.13, 1.27].forEach(function (x, i) { if (i % 2) B.jar(x, 1.996, ZB + 0.17, 0.05, 0.12, 'clay'); else B.bottle(x, 1.996, ZB + 0.17, 0.035, 0.18, 'glazed'); }); });
      r.tool('ch', 'chisel', -1.12, 1.5, ZB + 0.09, 0, 0, PI); r.tool('hk', 'headknife', -0.78, 1.7, ZB + 0.09, 0, PI / 2, 0); r.tool('aw', 'awl', -0.72, 1.5, ZB + 0.09, 0, 0, PI);
    }
    if (lv >= 3) {
      if (d.work !== 'leatherworking') r.make('horse', function (B) { B.at(0.72, 0, -1.45, 0.1, function () { B.box('oak', 0.95, 0.09, 0.09, 0, 0.62, 0); [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.box('oak', 0.06, 0.66, 0.05, s * 0.36, 0.31, t * 0.14, t * -0.26, 0, s * 0.08); }); }); B.cyl('old', 0.07, 0.075, 1.25, 0.05, 0.735, 0, 0, 0.1, PI / 2, { seg: 12 }); }); }); if (d.work !== 'leatherworking') r.shade('horse', 0.72, -1.45, 1.2, 0.6);
      r.make('rolls', function (B) { [['leather', 0], ['hide', 1], ['wine', 2], ['black', 3], ['moss', 4]].forEach(function (q) { B.bolt(1.85 - (q[1] % 3) * 0.13 - (q[1] > 2 ? 0.06 : 0), 0.48 + (q[1] > 2 ? 0.11 : 0), -2.6, 0.06, 0.5, q[0], PI / 2); }); });
      r.make('hides', function (B) { B.cyl('iron', 0.01, 0.01, 1.6, 1.35, H - 0.32, -2.75, 0, 0, PI / 2); B.hide(0.95, H - 0.72, -2.74, 0.5, 0.75, 'hide'); B.hide(1.5, H - 0.7, -2.74, 0.52, 0.72, 'leather', 0.05); });
    }
    if (lv >= 4) {
      if (d.work !== 'leatherworking' && d.work !== 'woodworking') r.make('made', function (B) { B.chair(0.14, -0.98, 0.4, { m: 'pale', w: 0.5, h: 1.0 }); B.rug(0.2, -0.7, 1.5, 0.7, 0, 'brown', 'leather', 'ochre'); });
      r.make('timber', function (B) { B.shelf(-1.62, 1.9, ZB + 0.08, 0.95, 0.3, 2, 0.32, 'dark'); for (var i = 0; i < 9; i++) B.box(['pale', 'oak', 'dark'][i % 3], 0.9, 0.035, 0.12, -1.62 + (B.R() - 0.5) * 0.08, 1.935 + (i % 3) * 0.037 + (i > 5 ? 0.32 : 0), ZB + 0.16 + (i % 2) * 0.13, 0, (B.R() - 0.5) * 0.04); });
      r.make('bows', function (B) { [0.62, 0.76].forEach(function (x, i) { B.tube('dark', [[x, 1.2, ZB + 0.12], [x + 0.08, 1.45, ZB + 0.12], [x + 0.1, 1.75, ZB + 0.12], [x + 0.08, 2.05, ZB + 0.12], [x, 2.3, ZB + 0.12]], 0.013, { n: 20 }); B.box('linen', 0.002, 1.1, 0.002, x, 1.75, ZB + 0.12); }); }); r.stick('cb', 0.85, 0.96, -2.62, 0.12, 'dish', 'brass');
    }
  };

  // ---- the loom room
  ROOMS.loom = function (r, lv, d) {
    r.lamp('day', -0.55, 1.85, ZB + 0.8, SUNSET, 1.5, 3.6, 0); hangLamp(r, 'lan', 1.0, -1.7, 1.5);
    r.prop('loom', 'loom_big', -0.6, 0, -2.2, 0.12, { none: function (B) { [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.box('oak', 0.09, t < 0 ? 1.85 : 1.0, 0.09, s * 0.82, t < 0 ? 0.92 : 0.5, t * 0.5); }); B.box('oak', 0.08, 0.09, 1.1, s * 0.82, 0.95, 0); B.box('oak', 0.08, 0.09, 1.1, s * 0.82, 0.14, 0); }); B.box('oak', 1.74, 0.09, 0.09, 0, 1.8, -0.5); B.cyl('oak', 0.06, 0.06, 1.66, 0, 0.93, 0.5, 0, 0, PI / 2); B.cyl('oak', 0.07, 0.07, 1.66, 0, 0.95, -0.5, 0, 0, PI / 2); var g = new B.T.PlaneGeometry(1.35, 0.5); B.geo('blue', g, 0, 0.99, 0.24, -PI / 2, 0, 0, null, { uvs: [1.35, 0.5] }); for (var i = 0; i < 54; i++) B.box('linen', 0.004, 0.004, 0.55, -0.66 + i * 0.025, 0.995, -0.25); [0.05, -0.08].forEach(function (z) { B.box('oak', 1.5, 0.03, 0.025, 0, 1.32, z); B.box('oak', 1.5, 0.03, 0.025, 0, 0.8, z); for (var j = 0; j < 40; j++) B.box('linen', 0.003, 0.5, 0.003, -0.66 + j * 0.034, 1.06, z); }); B.box('oak', 0.05, 0.9, 0.04, -0.72, 1.4, 0.18); B.box('oak', 0.05, 0.9, 0.04, 0.72, 1.4, 0.18); B.box('oak', 1.5, 0.12, 0.05, 0, 1.02, 0.18); B.box('oak', 1.6, 0.07, 0.07, 0, 1.82, 0.18); } }); r.shade('loom', -0.6, -2.2, 2.1, 1.5);
    r.make('seat', function (B) { B.bench(-0.55, -1.28, 0.95, 0.12, 'oak', 0.5); B.bolt(1.0, 0.1, -2.75, 0.09, 0.7, 'linen', 0, PI / 2); });
    if (lv >= 2) {
      r.prop('yarn', 'yarn_basket', 2.0, 0, -0.98, 0, { none: function (B) { B.basket(0, 0, 0, 0.28, 0.26); ['red', 'blue', 'ochre', 'linen', 'green', 'violet', 'red'].forEach(function (m, i) { var a = i * 2.4, q = i ? 0.15 : 0; B.sph(m, 0.085, Math.cos(a) * q, 0.27 + (i ? 0 : 0.07), Math.sin(a) * q, null, { seg: 14 }); }); } }); r.shade('yarn', 2.0, -0.98, 0.65, 0.65);
      r.make('bolts', function (B) { B.rackcase(1.5, ZB + 0.06, 1.15, 1.9, 0.42, [0.1, 0.55, 1.0, 1.45], 'oak'); boltRow(B, 1.5, 0.115, ['linen', 'brown', 'linen', 'green']); boltRow(B, 1.5, 0.565, ['red', 'ochre', 'linen']); }); r.shade('bolts', 1.5, -2.85, 1.3, 0.6);
    }
    if (d.work === 'tailoring') {
      var th = workBench(r, 'tailoring', -0.158, 0.98, -0.17, 0.36, 0, 'oak'); r.stick('wtc', 1.72, th, -1.5, 0.12, 'stick'); r.tool('wsh', 'shears', 1.6, th + 0.015, -1.32, PI / 2, 0, 0.7);
    }
    if (lv >= 3) {
      if (d.work !== 'tailoring') { r.make('table', function (B) { B.table(1.35, -1.55, 1.3, 0.66, 0.8, 'square', 'oak'); var g = new B.T.PlaneGeometry(0.8, 0.5); B.geo('violet', g, 1.25, 0.803, -1.55, -PI / 2, 0, 0.15, null, { uvs: [0.8, 0.5] }); B.curtain(1.2, 0.8, -1.22, 0.7, 0.42, 'violet', { amp: 0.014 }); B.bolt(1.8, 0.86, -1.6, 0.06, 0.42, 'violet', PI / 2); }); r.shade('table', 1.35, -1.55, 1.5, 0.8); r.tool('shears', 'shears', 1.62, 0.815, -1.42, PI / 2, 0.0, 0.7); r.stick('ct', 1.72, 0.8, -1.8, 0.13, 'stick'); }
      r.make('bolts2', function (B) { boltRow(B, 1.5, 1.015, ['blue', 'violet', 'ochre', 'red']); boltRow(B, 1.5, 1.465, ['green', 'linen', 'blue']); });
      r.make('curt', function (B) { [-1.63, 0.53].forEach(function (x) { B.curtain(x, 2.42, ZB + 0.15, 0.34, 1.75, 'ochre', { tie: 0.6, folds: 50, amp: 0.026 }); }); B.cyl('dark', 0.016, 0.016, 2.7, -0.55, 2.43, ZB + 0.15, 0, 0, PI / 2); });
    }
    if (lv >= 4) {
      r.make('rug', function (B) { B.rug(-0.4, -0.75, 2.4, 0.95, 0.02, 'blue', 'violet', 'ochre'); });
      r.make('dress', function (B) { B.at(-1.8, 0, -1.55, 0.6, function () { B.cyl('dark', 0.02, 0.025, 0.7, 0, 0.35, 0); for (var i = 0; i < 3; i++) { var a = i * 2.09; B.box('dark', 0.26, 0.03, 0.04, Math.cos(a) * 0.12, 0.03, Math.sin(a) * 0.12, 0, -a, 0); } }); cuirass(B, -1.8, 0, -1.55, 0.6, 'cloth', 4); }); r.shade('dress', -1.8, -1.55, 0.6, 0.6);
      r.make('skeins', function (B) { B.cyl('dark', 0.012, 0.012, 1.7, -0.55, H - 0.28, -1.3, 0, 0, PI / 2); ['red', 'ochre', 'green', 'blue', 'violet', 'linen', 'red'].forEach(function (m, i) { var x = -1.2 + i * 0.22; for (var k = 0; k < 3; k++) B.tor(m, 0.05 + k * 0.01, 0.013, x, H - 0.4, -1.3 + k * 0.012, 0, 0.4, 0, null, { sc: [0.75, 2.1, 1], seg: 18 }); }); });
      r.make('table2', function (B) { B.shelf(1.5, 2.18, ZB + 0.07, 1.1, 0.26, 1, 0.3, 'oak'); boltRow(B, 1.5, 2.2, ['red', 'linen', 'green']); });
    }
  };
  function boltRow(B, x, y, ms) { ms.forEach(function (m, i) { var rr = 0.075 + (i % 2) * 0.012, n = ms.length; B.bolt(x - 0.42 + (i + 0.5) * 0.84 / n, y + rr, ZB + 0.28, rr, 0.36, m, PI / 2); if (i && n > 3) B.bolt(x - 0.42 + i * 0.84 / n, y + rr * 2.75, ZB + 0.28, rr * 0.9, 0.34, ms[(i + 1) % n], PI / 2); }); }

  // ---- the still room
  var BREW = [[0.5, 0.06, 0.05], [0.08, 0.34, 0.12], [0.08, 0.16, 0.46], [0.6, 0.36, 0.04], [0.32, 0.08, 0.4], [0.06, 0.4, 0.4], [0.55, 0.5, 0.35]];
  ROOMS.still = function (r, lv, d) {
    r.lamp('day', 0.75, 1.8, ZB + 0.7, DUSK, 0.6, 2.6, 0); hangLamp(r, 'lan', 0.15, -1.65, 1.7);
    r.prop('hs', 'herb_shelf', -1.35, 0, ZB + 0.06, 0, { none: function (B) { B.rackcase(0, 0, 1.3, 1.9, 0.36, [0.12, 0.6, 1.02, 1.42], 'dark'); [0.135, 0.615, 1.035, 1.435].forEach(function (y, row) { for (var i = 0; i < 6; i++) { var x = -0.5 + i * 0.2; if (row % 2) B.flask(x, y, 0.2, 0.06, 0.22, BREW[(i + row) % 7].map(function (c) { return c * 0.5 + 0.08; }), 'tall'); else B.jar(x, y, 0.19, 0.07, 0.2, ['stoneware', 'clay', 'glazed'][i % 3], i % 2 ? 'cloth' : true); } }); } }); r.shade('hs', -1.35, -2.85, 1.5, 0.55);
    r.make('table', function (B) { B.table(0.45, -1.95, 1.35, 0.66, 0.79, 'square', 'dark'); B.flask(0.05, 0.79, -2.05, 0.06, 0.16, BREW[1]); B.flask(0.22, 0.79, -2.12, 0.045, 0.2, BREW[3], 'tall'); B.bowl(0.78, 0.79, -2.02, 0.09, 0.06, 'clay', 'moss'); B.openbook(0.98, 0.795, -1.86, 0.9, -0.25); }); r.shade('table', 0.45, -1.95, 1.5, 0.8);
    r.stick('ct', 0.2, 0.79, -1.85, 0.1, 'dish');
    r.make('bunches', function (B) { B.cyl('dark', 0.014, 0.014, 2.0, -0.5, H - 0.27, -2.0, 0, 0, PI / 2); for (var i = 0; i < 4; i++) B.bunch(-1.2 + i * 0.4, H - 0.27, -2.0, 0.3 + (i % 2) * 0.06, [[0.34, 0.4, 0.2], [0.42, 0.38, 0.26], [0.36, 0.3, 0.42]][i % 3]); });
    if (lv >= 2) {
      r.prop('stl', 'copper_still', 1.5, 0, -2.35, -0.25, { none: function (B) { B.lathe('copper', [[0, 0.42], [0.2, 0.42], [0.3, 0.5], [0.33, 0.68], [0.28, 0.9], [0.13, 1.02], [0.1, 1.1], [0.15, 1.2], [0.14, 1.32], [0.05, 1.42], [0, 1.43]], -0.2, 0, 0, 30); B.tube('copper', [[-0.2, 1.4, 0], [-0.05, 1.52, 0], [0.18, 1.38, 0], [0.36, 1.0, 0], [0.4, 0.8, 0]], 0.028, { n: 30, seg: 10 }); B.barrel(0.4, 0, 0, 0.2, 0.8, { open: 'navy' }); B.box('stone', 0.6, 0.4, 0.6, -0.2, 0.2, 0); B.box('soot', 0.26, 0.24, 0.02, -0.2, 0.18, 0.3); } }); r.shade('stl', 1.5, -2.35, 1.4, 0.9);
      r.glow('sg', 1.27, 0.22, -2.0, 0.6, 0xff7a28, 0.5); r.lamp('sl', 1.2, 0.45, -1.75, FIRE, 1.0, 2.4, 0.2);
    }
    if (lv >= 3) {
      r.make('bunches2', function (B) { B.cyl('dark', 0.014, 0.014, 1.7, 0.85, H - 0.27, -1.6, 0, 0, PI / 2); for (var i = 0; i < 5; i++) B.bunch(0.2 + i * 0.32, H - 0.27, -1.6, 0.26 + (i % 2) * 0.08, [[0.42, 0.36, 0.2], [0.3, 0.38, 0.2], [0.44, 0.28, 0.3]][i % 3]); B.bunch(-1.5, H - 0.2, -2.05, 0.35, [0.3, 0.4, 0.2]); });
      r.make('glassware', function (B) { B.flask(-0.08, 0.79, -1.8, 0.075, 0.2, BREW[2]); B.flask(0.33, 0.79, -2.18, 0.05, 0.22, BREW[0], 'tall'); B.tor('iron', 0.05, 0.005, 0.62, 1.04, -2.12, PI / 2); [0, 2.09, 4.18].forEach(function (a) { B.cyl('iron', 0.004, 0.004, 0.2, 0.62 + Math.cos(a) * 0.055, 0.94, -2.12 + Math.sin(a) * 0.055, 0, 0, 0, { seg: 5 }); }); B.flask(0.62, 1.03, -2.12, 0.07, 0.19, BREW[5]); B.tube('glass', [[0.62, 1.21, -2.12], [0.7, 1.3, -2.12], [0.85, 1.22, -2.12], [0.9, 1.05, -2.1]], 0.009, { n: 18, col: [1, 1, 1] }); B.flask(0.9, 0.79, -2.1, 0.05, 0.17, BREW[5], 'tall'); });
      r.flame('burn', 0.62, 0.87, -2.12, 0.35); r.make('cask', function (B) { B.barrel(2.0, 0, -1.4, 0.2, 0.5); B.basket(2.0, 0.5, -1.4, 0.16, 0.12, 'moss'); });
    }
    if (lv >= 4) {
      r.make('potions', function (B) { B.shelf(-0.1, 1.45, ZB + 0.07, 0.8, 0.2, 2, 0.36, 'dark'); for (var i = 0; i < 9; i++) B.flask(-0.42 + (i % 5) * 0.16, 1.466 + (i > 4 ? 0.36 : 0), ZB + 0.18, 0.045, 0.17, BREW[i % 7].map(function (c) { return c * 1.3; }), i % 2 ? 'tall' : null); });
      r.make('cauldron', function (B) { B.lathe('iron', [[0, 0.08], [0.16, 0.1], [0.27, 0.22], [0.29, 0.36], [0.24, 0.47], [0.27, 0.5], [0.25, 0.51], [0.21, 0.47], [0.25, 0.36], [0, 0.35]], -1.45, 0, -1.5, 28); [0, 2.09, 4.18].forEach(function (a) { B.cyl('iron', 0.018, 0.012, 0.16, -1.45 + Math.cos(a) * 0.18, 0.08, -1.5 + Math.sin(a) * 0.18); }); B.lathe('potion', [[0.235, 0.42], [0, 0.425]], -1.45, 0, -1.5, 24, 0, 0, 0, { col: [0.06, 0.32, 0.2] }); }); r.shade('cauldron', -1.45, -1.5, 0.65, 0.65); r.glow('cg', -1.45, 0.52, -1.5, 0.6, 0x50e0a0, 0.28); r.lamp('cl', -1.45, 0.75, -1.3, 0x60e0a0, 0.55, 1.8, 0.1); r.tool('lad', 'ladle', -1.32, 0.42, -1.55, 0, 0, -0.5);
      r.make('rug', function (B) { B.rug(0.55, -0.7, 1.6, 0.7, -0.02, 'violet', 'brown', 'ochre'); });
    }
  };

  // ---- the yard: beds of herbs, one more a level
  var HERB = [[[0.2, 0.36, 0.12], null], [[0.26, 0.34, 0.24], [0.42, 0.26, 0.6]], [[0.16, 0.32, 0.1], [0.8, 0.7, 0.2]], [[0.3, 0.36, 0.2], [0.75, 0.75, 0.7]], [[0.32, 0.14, 0.18], null]];
  // (bare: only the frame and the earth; what is picked there is plants3d.js's)
  function bed(B, x, z, n, lv, bare) { B.at(x, 0, z, 0, function () { var w = 1.5, dp = 0.72, h = 0.32, i, gy = bare ? { col: [1.15, 1.35, 1.75] } : undefined; [-1, 1].forEach(function (s) { for (i = 0; i < 2; i++) { B.box('old', w, 0.15, 0.05, 0, 0.08 + i * 0.155, s * dp / 2, 0, 0, 0, gy); B.box('old', 0.05, 0.15, dp, s * w / 2, 0.08 + i * 0.155, 0, 0, 0, 0, gy); } [-1, 1].forEach(function (t) { B.box('old', 0.08, 0.4, 0.08, s * w / 2, 0.2, t * dp / 2, 0, 0, 0, gy); }); }); B.box('soil', w - 0.06, 0.04, dp - 0.06, 0, h - 0.05, 0); 
    if (bare) return;
    for (i = 0; i < 12; i++) { var H1 = HERB[(n + Math.floor(i / 4)) % 5], gx = -0.6 + (i % 6) * 0.24, gz = i < 6 ? -0.16 : 0.17; B.herb(gx + (B.R() - 0.5) * 0.06, h - 0.03, gz, 0.13, (0.2 + B.R() * 0.12) * (0.8 + lv * 0.12), 20, H1[0], H1[1]); } }); }
  ROOMS.garden = function (r, lv, d) {
    r.lamp('sky', 0, 2.2, -1.4, SUNSET, 1.5, 5, 0); hangPost(r, 'lp', 1.95, -1.05);
    var at = [[-1.27, -2.4], [1.0, -2.4], [-1.27, -1.27], [1.0, -1.27]];
    // (the bed the hero picks in: earth and frame, and in it what is picked, cut short where the sickle goes)
    var A = WORK.herbalism, wi = d.work === 'herbalism' && d.node && window.AFKPlants ? (lv >= A.late.lv ? 2 : 0) : -1, wa = lv >= A.late.lv ? A.late.at : A.at;
    if (wi >= 0) { r.make('wbed' + wi, function (B) { bed(B, at[wi][0], at[wi][1], wi, lv, true); }); r.shade('bed' + wi, at[wi][0], at[wi][1], 1.7, 0.9);
      r.plants('wp:' + d.node + ':' + wi, d.node, at[wi][0], 0.285, at[wi][1], { w: 1.44, d: 0.64, tall: 0.62, seed: 3, thick: 1.8, cut: [wa[0] - at[wi][0], wa[1] - at[wi][1], 0.27] }, function (B) { B.at(0, -0.285, 0, 0, function () { bed(B, 0, 0, wi, lv); }); }); }
    for (var i = 0; i < lv && i < 4; i++) if (i !== wi) (function (i) { r.prop('bed' + i, 'herb_bed', at[i][0], 0, at[i][1], 0, { scale: 0.86, none: function (B) { bed(B, 0, 0, i, lv); } }); r.shade('bed' + i, at[i][0], at[i][1], 1.7, 0.9); })(i);
    r.make('cans', function (B) { B.barrel(2.0, 0, -2.75, 0.24, 0.62, { open: 'navy', m: 'old' }); B.lathe('clay', [[0, 0], [0.08, 0], [0.11, 0.16], [0.12, 0.17], [0.1, 0.17], [0, 0.14]], -2.05, 0, -0.95, 18); B.herb(-2.05, 0.15, -0.95, 0.1, 0.22, 18, [0.24, 0.36, 0.16], [0.7, 0.3, 0.3]); });
    r.tool('sickle', 'sickle', 1.95, 0.64, -2.72, PI / 2, 0.3, 0);
    if (lv >= 2) { r.make('ivy', function (B) { for (var i = 0; i < 90; i++) { var x = -2.1 + B.R() * 2.0, y = 0.35 + B.R() * 1.4; if (B.R() > 0.35 + 0.6 * Math.abs(Math.sin(x * 2.2))) continue; B.herb(x, y, ZB + 0.03, 0.05, 0.1 + B.R() * 0.06, 7, [0.12, 0.25, 0.1]); } }); r.make('pots', function (B) { [[1.72, -0.98, 0.1], [-1.72, -0.8, 0.08]].forEach(function (q, i) { B.lathe('clay', [[0, 0], [q[2] * 0.8, 0], [q[2] * 1.1, 0.18], [q[2] * 1.25, 0.2], [0, 0.17]], q[0], 0, q[1], 18); B.herb(q[0], 0.17, q[1], 0.12, 0.28, 22, [0.2, 0.34, 0.14], i ? [0.8, 0.75, 0.3] : [0.5, 0.3, 0.7]); }); }); }
    if (lv >= 3) { r.make('hive', function (B) { B.box('old', 0.6, 0.05, 0.5, 1.85, 0.42, -2.1); [-1, 1].forEach(function (s) { [-1, 1].forEach(function (t) { B.box('old', 0.05, 0.42, 0.05, 1.85 + s * 0.24, 0.21, -2.1 + t * 0.18); }); }); for (var i = 0; i < 11; i++) { var t = i / 11, rr = 0.21 * Math.sqrt(Math.max(0.02, 1 - Math.pow(t, 2.4))); B.tor('straw', rr, 0.02, 1.85, 0.465 + i * 0.034, -2.1, PI / 2, 0, i, null, { seg: 22, col: [0.75, 0.62, 0.42] }); } B.sph('black', 0.03, 1.85, 0.5, -1.885, [1.3, 0.7, 0.4]); }); r.shade('hive', 1.85, -2.1, 0.7, 0.6); }
    if (lv >= 4) { r.make('pergola', function (B) { [-2.0, -0.25, 1.5].forEach(function (x) { B.box('old', 0.09, 2.2, 0.09, x, 1.1, -2.95); B.box('old', 0.09, 2.2, 0.09, x, 1.1, -1.85); B.box('old', 0.07, 0.09, 1.6, x, 2.22, -2.4); }); [-2.9, -2.4, -1.9].forEach(function (z) { B.box('old', 3.9, 0.07, 0.07, -0.25, 2.3, z); }); for (var i = 0; i < 150; i++) { var x = -2.15 + B.R() * 3.8, z = -3.0 + B.R() * 1.25; B.tilt(x, 2.33 - B.R() * 0.1, z, PI * (0.6 + B.R() * 0.8), 0, 0, function () { B.herb(0, 0, 0, 0.12, 0.14 + B.R() * 0.12, 8, [0.15, 0.29, 0.1], B.R() < 0.3 ? [0.62, 0.42, 0.7] : null); }); } for (i = 0; i < 9; i++) { var gx = -1.9 + i * 0.42, gz = -2.0 - (i % 3) * 0.35; for (var k = 0; k < 16; k++) B.sph('plain', 0.022, gx + (B.R() - 0.5) * 0.07 * (1 - k / 18), 2.2 - k * 0.013, gz + (B.R() - 0.5) * 0.07 * (1 - k / 18), null, { seg: 7, col: [0.16, 0.05, 0.2] }); } }); hangLamp(r, 'pl', -0.25, -1.9, 1.4, 1.95); }
  };
  function hangPost(r, key, x, z) { r.make(key, function (B) { B.box('old', 0.08, 1.95, 0.08, x, 0.97, z); B.box('old', 0.34, 0.06, 0.06, x - 0.14, 1.88, z); B.box('old', 0.05, 0.26, 0.05, x - 0.1, 1.77, z, 0, 0, 0.8); B.lantern(x - 0.27, 1.8, z); }); r.glow(key + 'g', x - 0.27, 1.63, z, 0.55, CANDLE, 0.55); r.lamp(key + 'l', x - 0.27, 1.55, z + 0.15, CANDLE, 1.5, 3.2, 0.1); }

  // ---- the kennel: the companion (in the coat it was given), or a hound for a hero who fights alone
  var PETS = { wolf: ['wolf', 0.78], hawk: ['hawk', 0.85], panther: ['panther', 0.8], bear: ['cave bear', 0.6] };
  ROOMS.kennel = function (r, lv, d) {
    r.lamp('sky', 0.2, 2.2, -1.4, SUNSET, 1.5, 5, 0); hangPost(r, 'lp', 1.98, -1.1);
    r.prop('hut', 'dog_kennel', 1.2, 0, -2.3, -0.2, { none: hut }); r.shade('hut', 1.2, -2.3, 1.3, 1.4);
    r.make('straw', function (B) { B.straw(1.05, 0, -1.45, 1.4, 0.8, 130); B.bowl(0.35, 0, -1.55, 0.11, 0.06, 'steel', 'meat'); B.bowl(0.12, 0, -1.72, 0.11, 0.06, 'steel', 'navy'); });
    var p = d.pet && PETS[d.pet], hawk = d.pet === 'hawk';
    if (hawk) { r.make('perch', function (B) { B.cyl('dark', 0.03, 0.035, 1.05, 0.86, 0.52, -1.25); B.box('leather', 0.5, 0.07, 0.07, 0.86, 1.06, -1.25); B.box('dark', 0.5, 0.05, 0.08, 0.86, 0.03, -1.25); B.box('dark', 0.08, 0.05, 0.5, 0.86, 0.05, -1.25); }); }
    r.creature('pet' + (d.pet || 'hound') + (d.coat || ''), p ? p[0] : 'wolf', { x: hawk ? 0.86 : 0.62, y: hawk ? 0.42 : 0, z: -1.2, yaw: -0.55, scale: p ? p[1] : 0.78, coat: d.coat }); r.shade('pet', hawk ? 0.86 : 0.62, -1.2, 0.6, 0.6);
    if (lv >= 2) r.make('run', function (B) { for (var i = 0; i < 5; i++) { B.cyl('old', 0.035, 0.04, 1.05, -2.05 + i * 0.52, 0.52, -2.75, 0, 0, 0, { seg: 9 }); } [0.35, 0.65, 0.92].forEach(function (y) { B.cyl('old', 0.022, 0.026, 2.3, -1.0, y, -2.71, 0, 0, PI / 2 + 0.01, { seg: 8 }); }); B.bale(-1.7, 0, -2.3, 0.85, 0.4, 0.45, 0.1); B.bale(-1.62, 0.4, -2.33, 0.8, 0.38, 0.44, -0.06); B.rope(-0.75, 0, -2.4, 0.13, 5); });
    if (lv >= 3) { r.make('dummy', function (B) { B.at(-1.05, 0, -1.5, 0.3, function () { B.box('old', 0.09, 1.55, 0.09, 0, 0.77, 0); B.box('old', 0.85, 0.07, 0.07, 0, 1.18, 0); B.box('old', 0.6, 0.07, 0.09, 0, 0.04, 0); B.box('old', 0.09, 0.07, 0.6, 0, 0.05, 0); B.sack(0, 0.72, 0, 0.2, 0.62, { m: 'sacking' }); B.sph('sacking', 0.13, 0, 1.5, 0, [1, 1.15, 1]); B.tor('straw', 0.21, 0.012, 0, 0.98, 0, PI / 2); }); }); r.shade('dummy', -1.05, -1.5, 0.7, 0.7); r.make('hurdle', function (B) { B.at(-0.2, 0, -2.25, 0.1, function () { [-1, 1].forEach(function (s) { B.box('old', 0.07, 0.62, 0.07, s * 0.42, 0.31, 0); B.box('old', 0.07, 0.05, 0.42, s * 0.42, 0.03, 0); }); B.cyl('red', 0.028, 0.028, 0.95, 0, 0.42, 0, 0, 0, PI / 2); B.cyl('linen', 0.028, 0.028, 0.95, 0, 0.58, 0, 0, 0, PI / 2); }); }); }
    if (lv >= 4) { r.make('best', function (B) { var c = facCols(d); banner(B, -1.15, 1.62, ZB + 0.1, 0.5, 0.95, c[0], c[1]); banner(B, 0.15, 1.62, ZB + 0.1, 0.5, 0.95, c[0], c[1]); B.table(1.95, -2.9 + 0.12, 0.5, 0.36, 0.6, 'square', 'old'); B.ham(1.92, 1.08, -2.75, 0.5); B.tor('leather', 0.075, 0.012, 2.0, 0.63, -2.7, PI / 2); B.sph('brass', 0.016, 2.0, 0.63, -2.62); }); r.creature('hound2', 'wolf', { x: -0.55, z: -1.95, yaw: 0.7, scale: 0.5 }); r.shade('hound2', -0.55, -1.95, 0.45, 0.45); }
  };
  function hut(B) { [-1, 1].forEach(function (s) { for (var i = 0; i < 4; i++) B.box('old', 0.03, 0.17, 1.05, s * 0.45, 0.12 + i * 0.178, 0); B.box('old', 0.62, 0.035, 1.3, s * 0.24, 0.98, 0.03, 0, 0, s * -0.72); }); for (var i = 0; i < 4; i++) { B.box('old', 0.9, 0.17, 0.03, 0, 0.12 + i * 0.178, -0.5); [-1, 1].forEach(function (s) { B.box('old', 0.2, 0.17, 0.03, s * 0.35, 0.12 + i * 0.178, 0.5); }); } B.box('old', 0.72, 0.2, 0.03, 0, 0.8, 0.5); B.box('old', 0.36, 0.18, 0.03, 0, 0.96, 0.5); B.box('soot', 0.5, 0.62, 0.02, 0, 0.38, 0.44); B.straw(0, 0.02, 0.42, 0.45, 0.2, 40); }

  // ---- the library: a case more at each odd level, the shelves filling
  ROOMS.library = function (r, lv, d) {
    r.lamp('day', 0.05, 1.9, ZB + 0.7, SUNSET, 1.1, 3.2, 0); hangLamp(r, 'lan', -0.9, -1.55, 1.9); if (lv > 2) hangLamp(r, 'lan2', 1.2, -1.55, 1.6);
    var cases = [[-1.42, 1], [1.42, 3]];
    cases.forEach(function (q, i) { if (lv < q[1]) return; r.prop('case' + i, 'bookcase_full', q[0], 0, ZB + 0.06, 0, { scale: 0.95, none: function (B) { bookcase(B, 0, 0, 1.4, 2.2, 1); } }); r.shade('case' + i, q[0], -2.85, 1.6, 0.6); });
    r.make('floorbooks', function (B) { B.bookstack(-0.52, 0, -2.75, 4); B.bookstack(-0.45, 0, -2.4, 2); B.stool(0.62, -2.7, 0.5, 'dark'); B.bookstack(0.62, 0.5, -2.7, 2, 0.9); });
    if (lv >= 2) { r.prop('desk', 'reading_desk', 0.05, 0, -1.95, 0, { none: function (B) { B.table(0, 0, 1.45, 0.72, 0.78, 'turned', 'dark'); B.box('paper', 0.62, 0.004, 0.42, -0.2, 0.785, 0.04, 0, 0.1); [[-0.4, 0.05], [-0.15, -0.05], [0, 0.1]].forEach(function (p) { B.tube('brown', [[p[0], 0.789, p[1]], [p[0] + 0.1, 0.789, p[1] + 0.06], [p[0] + 0.16, 0.789, p[1] - 0.04]], 0.0025, { n: 8, seg: 4 }); }); B.openbook(0.38, 0.785, 0.02, 1, -0.2); B.bookstack(0.58, 0.78, -0.2, 3, 0.9); B.lathe('black', [[0, 0], [0.03, 0], [0.03, 0.04], [0.012, 0.045], [0.012, 0.05]], 0.12, 0.78, -0.18, 14); B.candle(-0.55, 0.78, -0.18, 0.15, 'stick'); } }); r.shade('desk', 0.05, -1.95, 1.7, 0.9); r.lamp('dl', -0.35, 1.35, -1.7, CANDLE, 0.9, 2.2, 0.1); r.candle('dc', -0.353, 1.14, -1.97, 0.17); }
    if (lv >= 3) r.make('globe', function (B) { B.lathe('dark', [[0, 0], [0.16, 0], [0.17, 0.03], [0.05, 0.08], [0.03, 0.3], [0.05, 0.5], [0.03, 0.62], [0, 0.63]], 1.15, 0, -1.85, 22); B.sph('hide', 0.19, 1.15, 0.86, -1.85, null, { seg: 26 }); B.tor('brass', 0.215, 0.008, 1.15, 0.86, -1.85, 0, 0.4, 0); B.tor('brass', 0.225, 0.01, 1.15, 0.86, -1.85, PI / 2, 0, 0); [[0.3, 0.4], [1.2, -0.3], [2.2, 0.2], [2.9, -0.5]].forEach(function (a) { B.sph('moss', 0.194, 1.15, 0.86, -1.85, [0.999, 0.55, 0.6], { seg: 12, rx: a[1], ry: a[0] }); }); });
    if (lv >= 4) { r.prop('chair', 'arm_chair', -1.35, 0, -1.55, 0.85, { none: function (B) { B.chair(0, 0, 0, { m: 'dark', w: 0.6, cushion: 'navy' }); } }); r.shade('chair', -1.35, -1.55, 0.8, 0.8); r.make('rug', function (B) { B.rug(0, -1.2, 2.6, 1.15, 0, 'wine', 'navy', 'gold' === 1 ? 'ochre' : 'ochre'); }); r.make('ladder', function (B) { B.tilt(1.9, 0, -2.38, -0.2, 0, 0, function () { [-1, 1].forEach(function (s) { B.box('oak', 0.05, 2.3, 0.035, s * 0.2, 1.15, 0); }); for (var i = 0; i < 7; i++) B.box('oak', 0.38, 0.03, 0.06, 0, 0.28 + i * 0.3, 0); }); }); }
    if (lv >= 5) { r.make('over', function (B) { [-0.27 + 0.0].forEach(function () { B.shelf(0.05, 2.52 - 0.02, ZB + 0.08, 1.2, 0.24, 1, 0.3, 'dark'); B.scrolls(-0.35, 2.516, ZB + 0.2, 5, 0.22, 0.028); }); }); r.make('charts', function (B) { B.at(2.17, 0, -1.9, -PI / 2, function () { B.frame(0, 1.55, 0.06, 1.1, 0.8, 'dark', 'paper'); for (var i = 0; i < 6; i++) B.tube('brown', [[-0.4 + i * 0.12, 1.3 + B.R() * 0.4, 0.077], [-0.3 + i * 0.12, 1.45 + B.R() * 0.2, 0.077], [-0.25 + i * 0.13, 1.35 + B.R() * 0.4, 0.077]], 0.003, { n: 10, seg: 4 }); }); B.scrolls(-0.55, 0, -1.35, 0, 0.2, 0.03); B.lathe('brass', [[0, 0], [0.07, 0], [0.075, 0.012], [0.015, 0.03], [0.012, 0.2], [0, 0.2]], -0.12, 2.52, ZB + 0.2, 18); [0, 0.7, 1.4].forEach(function (a) { B.tor('brass', 0.075, 0.004, 0.25, 2.62, ZB + 0.2, a, a * 1.3, 0); }); }); r.stick('lc', 0.45, 2.516, ZB + 0.2, 0.1, 'dish'); r.make('bolster', function (B) { B.bookstack(-1.92, 0, -1.2, 5, 1.05); B.bookstack(1.45, 0, -1.35, 3); }); }
  };
  function bookcase(B, x, z, w, h, k) { var ys = [0.12, 0.54, 0.94, 1.32, 1.68]; B.rackcase(x, z, w, h, 0.36, ys, 'dark'); ys.forEach(function (y, i) { var hm = (i < 4 ? ys[i + 1] - y : h - y) - 0.05, sp = i % 3; B.books(x - w / 2 + 0.04, y + 0.016, z + 0.1, w * (sp ? 0.62 : 0.94), hm, 0.2, k); if (sp === 1) B.bookstack(x + w * 0.32, y + 0.016, z + 0.2, 3, 0.75); else if (sp === 2) { B.scrolls(x + w * 0.28, y + 0.016, z + 0.2, 6, 0.24, 0.03); } }); }

  // ---- the vault: the iron door, then more chests and more in them; the heaps follow the hero's coins
  ROOMS.vault = function (r, lv, d) {
    var rich = d.rich || 0; r.lamp('cold', 1.3, 1.8, -1.9, DUSK, 0.35, 3, 0); sconce(r, 'sc1', -1.75); sconce(r, 'sc2', 1.05);
    r.prop('door', 'vault_door', -0.35, 0, ZB + 0.04, 0, { none: function (B) { B.box('stone', 1.75, 2.35, 0.16, 0, 1.17, 0.08); B.box('iron', 1.2, 2.0, 0.1, 0, 1.02, 0.18); [0.35, 1.0, 1.7].forEach(function (y) { B.box('iron', 1.26, 0.12, 0.05, 0, y, 0.24); for (var i = 0; i < 6; i++) B.sph('iron', 0.022, -0.5 + i * 0.2, y, 0.265, [1, 1, 0.6], { seg: 8 }); }); B.tor('brass', 0.16, 0.018, 0, 1.0, 0.31); for (var i = 0; i < 4; i++) B.box('brass', 0.32, 0.022, 0.022, 0, 1.0, 0.31, 0, 0, i * PI / 4); B.cyl('brass', 0.04, 0.04, 0.1, 0, 1.0, 0.29, PI / 2); } }); r.shade('door', -0.35, -2.8, 1.8, 0.5);
    r.make('box0', function (B) { strongbox(B, 1.45, 0, -2.78, 0.05, 0, 0.01); }); r.shade('box0', 1.45, -2.78, 1.0, 0.75);
    r.make('table', function (B) { B.table(1.62, -1.55, 0.95, 0.5, 0.78, 'square', 'dark'); B.openbook(1.86, 0.785, -1.55, 0.95, 0.1); for (var i = 0; i < 4 + rich; i++) B.coinstack(1.2 + (i % 5) * 0.045, 0.78, -1.66 + Math.floor(i / 5) * 0.05 + (i % 2) * 0.012, 3 + ((i * 5) % 9)); B.lathe('brass', [[0, 0], [0.07, 0], [0.075, 0.012], [0.012, 0.03], [0.01, 0.26], [0, 0.27]], 1.42, 0.78, -1.62, 18); B.box('brass', 0.26, 0.008, 0.008, 1.42, 1.04, -1.62, 0, 0, 0.06); [-1, 1].forEach(function (s) { B.lathe('brass', [[0, 0], [0.03, 0.004], [0.045, 0.016]], 1.42 + s * 0.125, 0.92 + s * 0.008, -1.62, 16); }); }); r.stick('ct', 1.95, 0.78, -1.62, 0.13, 'stick'); r.shade('table', 1.62, -1.55, 1.1, 0.65);
    if (lv >= 2) { r.prop('ch1', 'coin_chest', -1.55, 0, -2.4, 0.35, { none: function (B) { strongbox(B, 0, 0, 0, 0, 1, 0.5); } }); r.shade('ch1', -1.55, -2.4, 1.0, 0.8); r.make('heap1' + rich, function (B) { B.coins(-1.35, 0, -1.75, 0.2 + rich * 0.03, 0.04 + rich * 0.015, 60 + rich * 25); }); }
    if (lv >= 3) { r.prop('ch2', 'coin_chest', 0.42, 0, -2.1, -0.2, { none: function (B) { strongbox(B, 0, 0, 0, 0, 1, 0.8); } }); r.shade('ch2', 0.42, -2.1, 1.0, 0.8); r.make('bars', function (B) { B.ingots(-1.9, 0, -1.6, 9, 'gold', 0.4); B.ingots(1.95, 0, -2.5, 9, 'steel', 0.05); B.sack(2.0, 0, -2.05, 0.16, 0.34); }); }
    if (lv >= 4) { r.make('heap2' + rich, function (B) { B.coins(-0.25, 0, -1.75, 0.34 + rich * 0.035, 0.12 + rich * 0.035, 150 + rich * 45); B.coins(-1.0, 0, -1.55, 0.2, 0.05, 60, 'copper'); }); r.make('shelfv', function (B) { B.shelf(1.3, 1.55, ZB + 0.05, 1.3, 0.28, 2, 0.4, 'dark'); [0.85, 1.12, 1.42, 1.7].forEach(function (x, i) { if (i % 2) B.lathe('gold', [[0, 0], [0.05, 0], [0.055, 0.01], [0.012, 0.03], [0.012, 0.1], [0.05, 0.14], [0.06, 0.2], [0.05, 0.2], [0, 0.13]], x, 1.566, ZB + 0.19, 20); else B.crate(x, 1.566, ZB + 0.19, 0.2, 0.13, 0.15, 0.1, 'dark'); }); B.bookstack(1.0, 1.966, ZB + 0.19, 3, 0.8); B.sack(1.4, 1.966, ZB + 0.19, 0.09, 0.19, { m: 'leather' }); B.sack(1.62, 1.966, ZB + 0.19, 0.08, 0.17, { m: 'leather' }); }); }
    if (lv >= 5) { r.make('heap3' + rich, function (B) { B.coins(-0.75, 0, -2.25, 0.5 + rich * 0.03, 0.22 + rich * 0.04, 260 + rich * 50); B.coins(0.45, 0, -1.5, 0.24, 0.08, 120); B.lathe('gold', [[0, 0], [0.07, 0], [0.075, 0.015], [0.016, 0.04], [0.016, 0.14], [0.07, 0.2], [0.085, 0.29], [0.075, 0.29], [0, 0.19]], -0.66, 0.15 + rich * 0.032, -2.08, 24, 0.5, 0, 0.6); B.tor('gold', 0.09, 0.012, -0.95, 0.26 + rich * 0.03, -2.05, 1.2, 0.3); for (var i = 0; i < 16; i++) B.geo('potion', new B.T.OctahedronGeometry(0.02 + B.R() * 0.012), -0.75 + (B.R() - 0.5) * 0.8, 0.12 + B.R() * 0.12, -2.05 + B.R() * 0.3, B.R() * 3, B.R() * 3, 0, null, { col: BREW[i % 7].map(function (c) { return c * 1.5; }) }); }); r.glow('gold', -0.7, 0.5, -1.95, 1.3, 0xffb040, 0.2); r.lamp('gl', -0.6, 1.0, -1.5, 0xffb850, 1.0, 2.4, 0.04); }
  };
  function sconce(r, key, x) { r.make(key, function (B) { B.box('iron', 0.09, 0.24, 0.02, x, 1.62, ZB + 0.06); B.tube('iron', [[x, 1.56, ZB + 0.07], [x, 1.54, ZB + 0.16], [x, 1.62, ZB + 0.2]], 0.01, { n: 10 }); B.lathe('iron', [[0, 0], [0.045, 0.01], [0.06, 0.05], [0.055, 0.05], [0, 0.03]], x, 1.62, ZB + 0.2, 16); B.lathe('wax', [[0.026, 0], [0.024, 0.12], [0, 0.12]], x, 1.64, ZB + 0.2, 12); }); r.candle(key, x, 1.765, ZB + 0.2, 0.3); r.lamp(key + 'l', x, 1.85, ZB + 0.5, CANDLE, 1.5, 3.2, 0.14); }
  function strongbox(B, x, y, z, ry, open, fill) { B.at(x, y, z, ry, function () { var w = 0.86, dp = 0.54, h = 0.42; B.crate(0, 0, 0, w, h, dp, 0, 'dark', false); [-0.33, 0, 0.33].forEach(function (q) { B.box('iron', 0.055, h + 0.01, dp + 0.03, q, h / 2, 0); }); B.box('iron', w + 0.02, 0.04, dp + 0.03, 0, 0.03, 0); var lid = function () { for (var i = 0; i < 5; i++) { var a = (i - 2) * 0.42; B.box('dark', w, 0.03, 0.135, 0, Math.cos(a) * 0.2 - 0.06, Math.sin(a) * 0.29 + dp / 2, a); } [-0.33, 0, 0.33].forEach(function (q) { for (var i = 0; i < 5; i++) { var a = (i - 2) * 0.42; B.box('iron', 0.055, 0.014, 0.14, q, Math.cos(a) * 0.2 - 0.04, Math.sin(a) * 0.29 + dp / 2, a); } }); }; B.tilt(0, h, -dp / 2, open ? -1.25 : 0, 0, 0, lid); if (!open) { B.box('brass', 0.1, 0.13, 0.025, 0, h - 0.04, dp / 2 + 0.03); } else if (fill) { B.box('gold', w - 0.06, 0.02, dp - 0.06, 0, h * (0.5 + 0.4 * fill), 0, 0, 0, 0, { col: [0.5, 0.48, 0.42] }); B.tilt(0, h * (0.5 + 0.4 * fill), 0, 0, 0, 0, function () { B.coins(0, 0, 0, 0.34, 0.06 + 0.06 * fill, 130); }, [1, 1, 0.62]); } }); }

  // ---- the trophy hall: a board for every trophy of the realm, what was found on it, an empty hook where not; the mounts as bronzes on the shelf
  ROOMS.trophy = function (r, lv, d) {
    var A = window.AFK_DATA, all = Object.keys(A.COLLECTIBLES), tro = all.filter(function (k) { return A.COLLECTIBLES[k].kind === 'trophy'; }), mnt = all.filter(function (k) { return A.COLLECTIBLES[k].kind === 'mount'; }), has = {}; d.finds.forEach(function (k) { has[k] = 1; });
    sconce(r, 'sc1', -2.08); sconce(r, 'sc2', 2.08); r.lamp('mid', 0, 2.1, -1.6, CANDLE, 1.4 + lv * 0.25, 4, 0.05);
    // the wall: rows of boards (12, 25, all 38), the found ones first in each zone's order
    var show = [0, 13, 26, 38][lv], cols = 13, sorted = tro.slice(); if (lv < 3) sorted.sort(function (a, b) { return (has[b] || 0) - (has[a] || 0); });
    for (var row = 0; row * cols < show; row++) (function (row) { var ks = sorted.slice(row * cols, Math.min(show, (row + 1) * cols)), n = ks.length;
      r.boards('boards' + row + ':' + n + ks.filter(function (k) { return has[k]; }).join(), 'trophy_board', ks.map(function (k, i) { return [(i - (n - 1) / 2) * 0.305, 2.2 - row * 0.42, ZB + 0.01, has[k] ? 1 : 0.62]; }), 0.19, function (B, q) { trophyBoard(B, q[0], q[1], q[2], q[3] === 1); });
      r.make('row' + row + ':' + n + ks.filter(function (k) { return has[k]; }).join(), function (B) { ks.forEach(function (k, i) { var x = (i - (n - 1) / 2) * 0.305, y = 2.2 - row * 0.42; if (has[k]) B.tilt(x, y, ZB + 0.085, 0, 0, 0, function () { trophyOf(B, k); }); }); }); })(row);
    r.make('ledge', function (B) { B.shelf(0, 0.94, ZB + 0.03, 4.0, 0.34, 1, 0.3, 'dark'); if (lv > 1) B.shelf(0, 0.5, ZB + 0.03, 4.0, 0.38, 1, 0.3, 'dark'); });
    var ms = mnt.filter(function (k) { return has[k]; }), cap = lv > 1 ? 18 : 9;
    for (var sh = 0; sh * 9 < cap; sh++) (function (sh) { var m9 = ms.slice(sh * 9, sh * 9 + 9); r.make('pl' + sh + m9.join(), function (B) { for (var i = 0; i < 9; i++) (function (k) { var x = -1.78 + i * 0.445, y = sh ? 0.516 : 0.956; B.box('dark', 0.26, 0.05, 0.17, x, y + 0.025, ZB + 0.2); B.box('brass', 0.1, 0.022, 0.004, x, y + 0.026, ZB + 0.287); if (k) B.tilt(x, y + 0.05, ZB + 0.2, 0, PI / 2 - 0.5, 0, function () { mountOf(B, k); }); })(m9[i]); }); })(sh);
    r.make('bench', function (B) { B.bench(-1.2, -1.75, 1.1, 0.1, 'dark'); }); r.shade('bench', -1.2, -1.75, 1.2, 0.45);
    if (lv >= 2) { r.make('rug', function (B) { var c = facCols(d); B.rug(0, -1.3, 3.0, 1.2, 0, c[0], 'brown', c[1]); }); r.make('table', function (B) { B.table(1.35, -1.75, 0.85, 0.5, 0.76, 'turned', 'dark'); B.openbook(1.25, 0.765, -1.72, 1, 0.1); B.bottle(1.62, 0.76, -1.85, 0.04, 0.26); B.mug(1.6, 0.76, -1.65, 0.035, 0.1); }); r.stick('ct', 1.0, 0.76, -1.85, 0.15); r.shade('table', 1.35, -1.75, 1.0, 0.65); }
    if (lv >= 3) { r.make('grand', function (B) { var c = facCols(d); [-1, 1].forEach(function (s) { B.at(s * 2.2, 0, -2.1, -s * PI / 2, function () { banner(B, 0, 2.45, 0.08, 0.7, 1.5, c[0], c[1]); }); }); B.box('gold', 4.1, 0.03, 0.03, 0, 2.45, ZB + 0.06); B.box('gold', 4.1, 0.03, 0.03, 0, 1.12, ZB + 0.06); }); hangLamp(r, 'h1', -1.15, -1.35, 1.5); hangLamp(r, 'h2', 1.15, -1.35, 1.5); }
  };
  function chandelier(r, x, z) { r.make('chand', function (B) { B.tor('iron', 0.42, 0.014, x, 2.18, z, PI / 2); B.tor('iron', 0.42, 0.014, x, 2.14, z, PI / 2); for (var i = 0; i < 3; i++) { var a = i * 2.094; B.tube('iron', [[x + Math.cos(a) * 0.42, 2.18, z + Math.sin(a) * 0.42], [x, H - 0.2, z]], 0.006, { n: 2, seg: 5 }); } for (i = 0; i < 6; i++) { var b = i * PI / 3; B.lick(x + Math.cos(b) * 0.42, B.candle(x + Math.cos(b) * 0.42, 2.19, z + Math.sin(b) * 0.42, 0.09, 'dish'), z + Math.sin(b) * 0.42, 1.2); } }); r.glow('chg', x, 2.26, z, 0.9, CANDLE, 0.2); r.lamp('chl', x, 2.05, z + 0.3, CANDLE, 2.0, 4.6, 0.08); }
  function trophyBoard(B, x, y, z, on) { var sh = new B.T.Shape(), w = 0.125, h = 0.17; sh.moveTo(-w, h * 0.86); sh.quadraticCurveTo(-w * 0.5, h * 0.9, 0, h); sh.quadraticCurveTo(w * 0.5, h * 0.9, w, h * 0.86); sh.lineTo(w, -h * 0.2); sh.quadraticCurveTo(w * 0.9, -h * 0.75, 0, -h); sh.quadraticCurveTo(-w * 0.9, -h * 0.75, -w, -h * 0.2); sh.closePath(); B.geo(on ? 'oak' : 'dark', new B.T.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 2 }), x, y, z, 0, 0, 0, null, { box: true }); if (on) B.box('brass', 0.08, 0.02, 0.004, x, y - 0.125, z + 0.024); else { B.cyl('iron', 0.004, 0.004, 0.035, x, y + 0.02, z + 0.035, PI / 2, 0, 0, { seg: 6 }); B.cyl('iron', 0.004, 0.004, 0.02, x, y + 0.028, z + 0.052, 0, 0, 0, { seg: 6 }); } }
  // what each trophy is, made small: teeth, horns, rings, crowns, masks, shells ... (in a box about 0.2 across, its middle at the hook)
  var IVORY = [1.25, 1.12, 0.85], TR = {
    tooth: function (B, n, s, c) { for (var i = 0; i < n; i++) { var x = (i - (n - 1) / 2) * 0.05, l = (s || 1) * (0.13 - 0.03 * Math.abs(i - (n - 1) / 2)), pts = []; for (var k = 0; k <= 6; k++) pts.push([x + 0.02 * Math.sin(k / 6 * 1.6), 0.06 - l * k / 6, 0.01 + 0.02 * Math.sin(k / 6 * 3)]); for (k = 0; k < 6; k++) { var a = pts[k], b = pts[k + 1], t = 1 - k / 6; B.cyl('wax', 0.017 * t * (s || 1) + 0.001, 0.017 * (t - 1 / 6) * (s || 1) + 0.0005, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + 0.001, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(-(b[2] - a[2]), a[1] - b[1]), 0, Math.atan2(b[0] - a[0], a[1] - b[1]), { seg: 9, col: c || IVORY }); } } },
    horn: function (B, s, c, two) { (two ? [-1, 1] : [1]).forEach(function (q) { for (var k = 0; k < 11; k++) { var t = k / 11, a = t * 1.9; B.cyl('wax', 0.027 * (1 - t) * s + 0.002, 0.027 * (1 - t + 0.09) * s + 0.002, 0.024 * s, q * ((two ? 0.03 : -0.05) + Math.sin(a) * 0.085 * s), -0.05 + (1 - Math.cos(a)) * 0.075 * s, 0.03 + t * 0.03, 0, 0, -q * (PI / 2 - a), { seg: 10, col: [c[0] * (1 - t * 0.4), c[1] * (1 - t * 0.4), c[2] * (1 - t * 0.4)] }); } }); },
    ring: function (B, m, s, gem) { B.tor(m, 0.055 * s, 0.013 * s, 0, 0, 0.025); if (gem) B.geo('potion', new B.T.OctahedronGeometry(0.022 * s), 0, 0.062 * s, 0.03, 0, 0.4, 0, null, { col: gem }); },
    crown: function (B, m, gem, broken) { B.lathe(m, [[0.072, -0.03], [0.075, -0.028], [0.077, 0.018], [0.072, 0.018]], 0, 0, 0.045, 26, 0.25); for (var i = 0; i < (broken ? 5 : 8); i++) { var a = i * PI / 4; B.geo(m, new B.T.ConeGeometry(0.018, 0.06, 5), Math.sin(a) * 0.074, 0.045, 0.045 + Math.cos(a) * 0.072, 0.25, 0, 0); if (gem && i % 2 === 0) B.sph('potion', 0.008, Math.sin(a) * 0.08, -0.005, 0.045 + Math.cos(a) * 0.08, null, { seg: 8, col: gem }); } },
    mask: function (B, m, ears) { B.sph(m, 0.5, 0, 0, 0.01, [0.14, 0.2, 0.1], { seg: 24 }); [-1, 1].forEach(function (s) { B.sph('black', 0.013, s * 0.028, 0.02, 0.055, [1.4, 0.7, 0.5], { seg: 10 }); if (ears) B.geo(m, new B.T.ConeGeometry(0.022, 0.09, 6), s * 0.045, 0.12, 0.02, 0, 0, -s * 0.15); }); B.box(m, 0.016, 0.06, 0.02, 0, -0.01, 0.06); B.box('black', 0.045, 0.006, 0.01, 0, -0.055, 0.052); if (!ears) B.box('blue', 0.13, 0.012, 0.012, 0, 0.065, 0.048); if (ears) B.sph(m, 0.5, 0, -0.03, 0.06, [0.06, 0.055, 0.12], { seg: 14 }); },
    orb: function (B, c, m, eye) { B.sph('potion', 0.055, 0, 0.005, 0.045, null, { seg: 24, col: c }); if (eye) { B.sph('potion', 0.026, 0, 0.005, 0.082, [1, 1, 0.6], { seg: 16, col: eye }); B.sph('black', 0.011, 0, 0.005, 0.098, [0.5, 1.5, 0.4], { seg: 10 }); } if (m) { B.tor(m, 0.06, 0.007, 0, 0.005, 0.045); B.tor(m, 0.06, 0.007, 0, 0.005, 0.045, 0, PI / 2, 0); } },
    plate: function (B, m, c, n) { for (var i = 0; i < (n || 1); i++) { var sh = new B.T.Shape(); sh.moveTo(0, 0.09); sh.quadraticCurveTo(0.08, 0.07, 0.07, -0.01); sh.quadraticCurveTo(0.05, -0.08, 0, -0.1); sh.quadraticCurveTo(-0.05, -0.08, -0.07, -0.01); sh.quadraticCurveTo(-0.08, 0.07, 0, 0.09); B.geo(m, new B.T.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.006, bevelSegments: 3 }), (i - ((n || 1) - 1) / 2) * 0.05, 0, 0.015 + i * 0.012, 0, 0, (i - ((n || 1) - 1) / 2) * -0.3, n > 1 ? 0.75 : 1, { box: true, col: c }); } B.box(m, 0.006, 0.17, 0.008, 0, 0, 0.034, 0, 0, 0, { col: [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6] }); },
    fin: function (B, c) { var sh = new B.T.Shape(); sh.moveTo(-0.08, -0.08); sh.quadraticCurveTo(-0.03, 0.06, 0.07, 0.11); sh.quadraticCurveTo(0.03, 0.0, 0.08, -0.08); sh.closePath(); B.geo('hide', new B.T.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 }), 0, 0, 0.015, 0, 0, 0, null, { box: true, col: c }); },
    cloth: function (B, m, h) { B.curtain(0, 0.09, 0.03, 0.17, h || 0.24, m, { folds: 55, amp: 0.012 }); B.tor('brass', 0.02, 0.004, 0, 0.1, 0.03); },
    pelt: function (B, c) { B.hide(0, -0.02, 0.025, 0.24, 0.3, 'hide', 0); for (var i = 0; i < 70; i++) B.box('straw', 0.005, 0.045, 0.004, (B.R() - 0.5) * 0.17, (B.R() - 0.5) * 0.2, 0.034, 0.3, 0, (B.R() - 0.5) * 0.7, { col: c }); },
    hat: function (B, m) { B.lathe(m, [[0.1, 0], [0.105, 0.012], [0.05, 0.004], [0.052, 0.045], [0.03, 0.065], [0, 0.066]], 0, -0.02, 0.06, 26, 0.9, 0, 0, { sc: [1.15, 1, 0.8] }); B.tor('gold', 0.05, 0.004, 0, -0.012, 0.072, 0.9 + PI / 2); B.box('linen', 0.01, 0.11, 0.03, 0.05, 0.05, 0.075, 0, 0, -0.7); },
    collar: function (B) { B.tor('leather', 0.068, 0.013, 0, 0, 0.03, 0.25); for (var i = 0; i < 12; i++) { var a = i * PI / 6; B.geo('steel', new B.T.ConeGeometry(0.007, 0.024, 6), Math.cos(a) * 0.084, Math.sin(a) * 0.084, 0.03, 0, 0, a - PI / 2); } B.cyl('brass', 0.016, 0.016, 0.004, 0, -0.095, 0.04, PI / 2); },
    bell: function (B, m) { B.lathe(m, [[0, 0.07], [0.02, 0.068], [0.032, 0.04], [0.038, -0.01], [0.06, -0.055], [0.056, -0.055], [0, -0.03]], 0, 0, 0.045, 24); B.sph('iron', 0.013, 0, -0.058, 0.045); B.tor(m, 0.014, 0.004, 0, 0.08, 0.045); },
    fool: function (B) { [-1, 0, 1].forEach(function (s, i) { var pts = [[0, -0.03, 0.04], [s * 0.05, 0.05, 0.045], [s * 0.1, 0.02 + (s ? 0 : 0.09), 0.05]]; B.tube(['red', 'ochre', 'green'][i], pts, 0.024, { n: 14, seg: 10 }); B.sph('brass', 0.013, pts[2][0], pts[2][1] - 0.012, 0.052); }); B.tor('ochre', 0.05, 0.014, 0, -0.04, 0.04, PI / 2); },
    heart: function (B, m, c) { B.sph(m, 0.5, 0, 0, 0.04, [0.11, 0.14, 0.09], { seg: 18, col: c }); [0.6, 2.0, 3.4, 4.9].forEach(function (a) { B.tube('dark', [[0, 0.06, 0.05], [Math.cos(a) * 0.05, 0.02, 0.05 + Math.sin(a) * 0.04], [Math.cos(a) * 0.03, -0.06, 0.045]], 0.005, { n: 10, seg: 5 }); }); if (m === 'ember') B.tor('iron', 0.058, 0.008, 0, 0, 0.04); },
    stone: function (B, c, g) { B.geo('stoneware', new B.T.DodecahedronGeometry(0.066, 1), 0, 0, 0.04, 0.2, 0.3, 0, [1, 1.25, 0.65], { box: true, col: c }); [[-0.02, 0.03, 0.3], [0.02, 0.0, -0.5], [0, -0.035, 0.1]].forEach(function (q) { B.box(g || 'black', 0.05, 0.006, 0.006, q[0], q[1], 0.087, 0, 0, q[2]); B.box(g || 'black', 0.006, 0.035, 0.006, q[0], q[1], 0.087, 0, 0, q[2]); }); },
    beak: function (B) { [1, -1].forEach(function (s) { for (var k = 0; k < 7; k++) { var t = k / 7; B.sph('black', 0.05 * (1 - t * 0.85), 0, s * (0.028 + 0.02 * t) - (s > 0 ? t * t * 0.05 : -t * 0.02), 0.03 + t * 0.09, [0.9, 0.55, 0.8], { seg: 12, col: [0.9, 0.75, 0.6] }); } }); },
    chain: function (B, n) { for (var i = 0; i < 11; i++) { var a = PI + i * PI / 10; B.sph('gold', 0.007, Math.cos(a) * 0.075, 0.05 + Math.sin(a) * 0.08, 0.03, null, { seg: 7 }); } for (i = 0; i < 3; i++) B.geo('wax', new B.T.ConeGeometry(0.011, 0.06, 8), (i - 1) * 0.038, -0.055 + Math.abs(i - 1) * 0.02, 0.032, PI, 0, 0, null, { col: IVORY }); },
    brand: function (B) { B.cyl('dark', 0.011, 0.013, 0.24, 0, -0.01, 0.035, 0, 0, 0.6); for (var i = 0; i < 8; i++) B.sph('ember', 0.014, 0.055 + B.R() * 0.025, 0.075 + B.R() * 0.03, 0.03 + B.R() * 0.015, null, { seg: 7 }); },
    vial: function (B) { B.box('gold', 0.09, 0.012, 0.05, 0, -0.07, 0.04); B.box('gold', 0.09, 0.012, 0.05, 0, 0.07, 0.04); [-1, 1].forEach(function (s) { B.cyl('gold', 0.005, 0.005, 0.14, s * 0.038, 0, 0.04); }); B.cyl('potion', 0.026, 0.026, 0.12, 0, 0, 0.04, 0, 0, 0, { col: [0.2, 0.9, 0.5] }); },
    shard: function (B, c) { [[0, 0.02, 0.18, 0.05], [-0.04, -0.01, 0.12, 0.35], [0.04, -0.02, 0.1, -0.4]].forEach(function (q) { B.geo('potion', new B.T.ConeGeometry(0.02, q[2], 5), q[0], q[1], 0.04, 0, 0, q[3], null, { col: c }); }); }
  };
  var IS = {
    bramblewood_trophy: ['plate', 'hide', [0.9, 0.7, 0.45], 3], bramblewood_rare1: ['collar'], delvings_trophy: ['ring', 'steel', 1.0, [0.1, 0.2, 0.55]], delvings_rare1: ['cloth', 'wine', 0.22], fen_trophy: ['chain'], fen_rare1: ['tooth', 1, 1.25], fen_rare2: ['crown', 'brass', [0.2, 0.4, 0.1]],
    barrows_trophy: ['mask', 'gold'], barrows_rare1: ['cloth', 'linen', 0.26], saltmarrow_trophy: ['hat', 'black'], saltmarrow_rare1: ['fin', [0.45, 0.55, 0.68]], rustgut_trophy: ['ring', 'brass', 0.8], rustgut_rare1: ['tooth', 3, 1.0, [0.75, 0.62, 0.48]], ashdune_trophy: ['tooth', 1, 1.4], ashdune_rare1: ['stone', [1.3, 1.05, 0.7]],
    crownkeep_trophy: ['crown', 'gold', [0.5, 0.04, 0.05]], crownkeep_rare1: ['fool'], rimefang_trophy: ['ring', 'gold', 1.15], rimefang_rare1: ['heart', 'ember', [1, 1, 1]], drownchapel_trophy: ['bell', 'brass'], drownchapel_rare1: ['orb', [0.55, 0.6, 0.4], null, [0.7, 0.5, 0.05]], thornwild_trophy: ['heart', 'oak', [0.8, 0.95, 0.5]], thornwild_rare1: ['pelt', [0.25, 0.2, 0.35]],
    necropolis_trophy: ['mask', 'black', true], necropolis_rare1: ['orb', [0.1, 0.4, 0.6], 'gold'], necropolis_rare2: ['tooth', 2, 1.1, [0.35, 0.28, 0.45]], wyrmspine_trophy: ['horn', 1.15, [0.75, 0.7, 0.55]], wyrmspine_rare1: ['plate', 'black', [1.1, 1.0, 1.2], 2], undervault_trophy: ['stone', [0.95, 1.0, 1.1], 'gold'], undervault_rare1: ['tooth', 1, 1.5, [1.0, 0.8, 0.9]],
    brinewrack_trophy: ['plate', 'glazed', [1.3, 1.5, 1.1], 1], brinewrack_rare1: ['beak'], cinderthrone_trophy: ['horn', 1.0, [0.4, 0.14, 0.1], true], cinderthrone_rare1: ['brand'], frostcrown_trophy: ['shard', [0.5, 0.75, 1.0]], frostcrown_rare1: ['pelt', [1.5, 1.5, 1.5]], abyss_trophy: ['bell', 'copper'], abyss_rare1: ['vial']
  };
  function trophyOf(B, k) { var q = IS[k] || ['ring', 'gold', 1]; TR[q[0]].apply(null, [B].concat(q.slice(1))); }
  // the mounts as little bronzes, about 0.2 high: a four-legged beast by its measures, or a swimmer
  var MT = { stag: { m: 'brass', horn: 'antler' }, elk: { m: 'steel', horn: 'antler', b: 1.15 }, pony: { m: 'brass', b: 0.9, mane: 1 }, horse: { m: 'steel', mane: 1, plate: 1 }, mule: { m: 'iron', ear: 1.6, mane: 0.5 }, hound: { m: 'iron', b: 0.72, neck: 0.55, leg: 0.8, tail: 1 }, strider: { m: 'brass', two: 1 }, camel: { m: 'wax', hump: 1, neck: 1.25 }, ram: { m: 'copper', horn: 'ram', b: 1.05, neck: 0.75, leg: 0.8 }, wyvern: { m: 'copper', two: 1, wing: 1, tail: 1.4 }, turtle: { shell: 1, m: 'glazed' }, ray: { ray: 1, m: 'navy' }, seahorse: { sea: 1, m: 'wax' }, nightmare: { m: 'black', mane: 1.4, fire: 1 } };
  var MIS = { bramblewood: 'stag', delvings: 'pony', fen: 'strider', barrows: 'hound', saltmarrow: 'turtle', rustgut: 'mule', ashdune: 'strider', crownkeep: 'horse', rimefang: 'elk', drownchapel: 'seahorse', thornwild: 'stag', necropolis: 'camel', wyrmspine: 'wyvern', undervault: 'ram', brinewrack: 'ray', cinderthrone: 'nightmare', frostcrown: 'wyvern', abyss: 'ray' };
  function mountOf(B, key) {
    var o = MT[MIS[key.replace(/_mount$/, '')]] || MT.horse, m = o.m, b = o.b || 1, i;
    if (o.shell) { B.sph(m, 0.5, 0, 0.045, 0, [0.15, 0.085, 0.19], { seg: 20 }); B.sph('brass', 0.5, 0, 0.055, 0.105, [0.045, 0.04, 0.07], { seg: 12 }); [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (q) { B.sph('brass', 0.5, q[0] * 0.08, 0.02, q[1] * 0.06, [0.075, 0.015, 0.045], { seg: 10, ry: q[0] * q[1] * 0.6 }); }); return; }
    if (o.ray) { B.cyl('brass', 0.004, 0.004, 0.08, 0, 0.04, 0); var g = new B.T.PlaneGeometry(0.24, 0.16, 16, 8), P = g.attributes.position; for (i = 0; i < P.count; i++) { var x = P.getX(i), y = P.getY(i); P.setXYZ(i, x, y * (1 - Math.abs(x) * 6.2) - Math.abs(x) * 0.2, 0.02 * Math.cos(x * 22) * (1 - Math.abs(y) * 5)); } g.computeVertexNormals(); B.geo('hide', g, 0, 0.1, 0, -PI / 2, 0, 0, null, { col: [0.3, 0.38, 0.55] }); B.sph('hide', 0.5, 0, 0.1, 0.01, [0.055, 0.035, 0.13], { seg: 14, col: [0.32, 0.4, 0.56] }); B.tube('hide', [[0, 0.1, -0.06], [0, 0.11, -0.12], [0.015, 0.13, -0.19]], 0.004, { n: 10, col: [0.3, 0.36, 0.5] }); return; }
    if (o.sea) { B.tube(m, [[0, 0.03, 0.03], [0, 0.015, -0.01], [0, 0.045, -0.03], [0, 0.1, 0.0], [0, 0.15, 0.005], [0, 0.185, 0.02]], 0.017, { n: 30, seg: 10 }); B.sph(m, 0.5, 0, 0.19, 0.045, [0.034, 0.036, 0.07], { seg: 12, rx: 0.5 }); for (i = 0; i < 6; i++) B.geo(m, new B.T.ConeGeometry(0.007, 0.024, 5), 0, 0.19 - i * 0.022, -0.005 - i * 0.003, -1.3, 0, 0); return; }
    var L = 0.085 * (o.leg || 1) * b, by = L + 0.028 * b, nk = o.neck || 1;
    B.sph(m, 0.5, 0, by, 0, [0.055 * b, 0.066 * b, 0.155 * b], { seg: 18 }); B.sph(m, 0.5, 0, by + 0.004, 0.05 * b, [0.054 * b, 0.075 * b, 0.07 * b], { seg: 14 }); B.sph(m, 0.5, 0, by + 0.003, -0.05 * b, [0.056 * b, 0.07 * b, 0.075 * b], { seg: 14 });
    var legs = o.two ? [[-1, 0], [1, 0]] : [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    legs.forEach(function (q, j) { var lz = q[1] * 0.056 * b, lift = j === 1 && !o.two ? 0.025 : 0; B.tube(m, [[q[0] * 0.018 * b, by, lz], [q[0] * 0.02 * b, by - L * 0.45 + lift, lz + (q[1] < 0 ? -0.012 : 0.006 + lift)], [q[0] * 0.02 * b, 0.006 + lift, lz + (o.two ? 0.01 : 0)]], 0.0078 * b, { n: 10, seg: 7 }); B.sph(m, 0.011 * b, q[0] * 0.02 * b, 0.005 + lift, lz + 0.004 + (o.two ? 0.012 : 0), [1, 0.6, 1.3], { seg: 8 }); });
    var hx = 0.075 * b + 0.045 * nk, hy = by + 0.075 * nk * b; B.tube(m, [[0, by + 0.012, 0.062 * b], [0, by + 0.045 * nk, 0.088 * b], [0, hy, hx]], 0.018 * b, { n: 12, seg: 9 }); B.sph(m, 0.5, 0, hy + 0.004, hx + 0.02 * b, [0.027 * b, 0.032 * b, 0.066 * b], { seg: 13, rx: 0.45 });
    [-1, 1].forEach(function (s) { B.geo(m, new B.T.ConeGeometry(0.0065, 0.024 * (o.ear || 1), 5), s * 0.011, hy + 0.024 * (o.ear || 1), hx - 0.002, -0.2, 0, -s * 0.25);
      if (o.horn === 'antler') { B.tube(m, [[s * 0.008, hy + 0.015, hx], [s * 0.035, hy + 0.045, hx - 0.012], [s * 0.04, hy + 0.09, hx - 0.004]], 0.0035, { n: 10, seg: 5 }); B.tube(m, [[s * 0.033, hy + 0.042, hx - 0.01], [s * 0.045, hy + 0.055, hx + 0.02]], 0.003, { n: 4, seg: 5 }); B.tube(m, [[s * 0.039, hy + 0.065, hx - 0.01], [s * 0.06, hy + 0.085, hx + 0.004]], 0.003, { n: 4, seg: 5 }); }
      if (o.horn === 'ram') B.tor(m, 0.02, 0.0065, s * 0.022, hy + 0.004, hx - 0.002, 0, PI / 2, 0, 5);
      if (o.wing) { var g2 = new B.T.PlaneGeometry(0.17, 0.12, 8, 5), Q = g2.attributes.position; for (var j2 = 0; j2 < Q.count; j2++) { var u = (Q.getX(j2) + 0.085) / 0.17, v = Q.getY(j2); Q.setXYZ(j2, s * (0.02 + u * 0.15), by + 0.03 + Math.sin(u * 2.2) * 0.075 + 0.006 * Math.abs(Math.sin(u * 9)), v * (1 - u * 0.65) - u * 0.03); } g2.computeVertexNormals(); B.geo('hide', g2, 0, 0, 0, 0, 0, 0, null, { col: m === 'copper' ? [0.5, 0.3, 0.22] : [1, 1, 1] }); } });
    if (o.mane) for (i = 0; i < 7; i++) B.sph(o.fire ? 'ember' : 'dark', 0.5, 0, by + 0.035 + i * 0.0105 * nk, 0.064 * b + i * 0.0068, [0.011, 0.026 * o.mane, 0.02], { seg: 8, rx: -0.6 });
    if (o.hump) B.sph(m, 0.5, 0, by + 0.035, -0.005, [0.042, 0.058, 0.06], { seg: 14 });
    if (o.plate) B.sph('gold', 0.5, 0, by + 0.012, 0, [0.062, 0.06, 0.09], { seg: 16 });
    B.tube(m, [[0, by + 0.018, -0.074 * b], [0, by + 0.01, -0.1 * b * (o.tail || 1)], [0, by - 0.045 + (o.tail || 0) * 0.04, -0.105 * b * (o.tail || 1)]], 0.006 * b, { n: 10, seg: 6 });
  }

  // ---- the shrine: from one lit niche to a chapel
  ROOMS.shrine = function (r, lv, d) {
    r.prop('niche', 'house_shrine', 0, 0, ZB + 0.05, 0, { none: function (B) { B.box('stone', 1.1, 0.85, 0.5, 0, 0.42, 0.25); B.box('stone', 1.25, 0.08, 0.6, 0, 0.88, 0.28); [-1, 1].forEach(function (s) { B.box('stone', 0.16, 1.0, 0.18, s * 0.5, 1.42, 0.1); }); B.box('stone', 1.25, 0.14, 0.26, 0, 1.98, 0.13); B.box('soot', 0.84, 1.0, 0.03, 0, 1.42, 0.03); B.lathe('gold', [[0, 0], [0.09, 0], [0.095, 0.02], [0.025, 0.05], [0.02, 0.3], [0.04, 0.34], [0.02, 0.38], [0, 0.4]], 0, 0.92, 0.2, 22); B.tor('gold', 0.17, 0.014, 0, 1.5, 0.2); for (var i = 0; i < 12; i++) { var a = i * PI / 6; B.box('gold', 0.014, 0.1, 0.012, Math.sin(a) * 0.24, 1.5 + Math.cos(a) * 0.24, 0.2, 0, 0, -a); } B.sph('gold', 0.05, 0, 1.5, 0.2, [1, 1, 0.5]); } }); r.shade('niche', 0, -2.75, 1.4, 0.8);
    [[-0.36, 1.1, 0.385], [0.3, 1.075, 0.44]].forEach(function (q, i) { r.candle('c' + i, q[0], q[1], ZB + 0.05 + q[2], 0.15); });   // (the piece's own candles)
    r.glow('halo', 0, 1.45, -2.72, 1.5, 0xffc070, 0.22 + lv * 0.02); r.lamp('l0', 0, 1.5, -2.1, CANDLE, 1.7 + lv * 0.18, 4, 0.1); r.lamp('l1', -1.4, 1.4, -1.9, CANDLE, 0.5 + lv * 0.12, 2.8, 0.08);
    r.make('kneeler', function (B) { B.box('dark', 0.8, 0.12, 0.32, 0, 0.1, -1.72); B.box('dark', 0.86, 0.05, 0.36, 0, 0.03, -1.72); B.sph(lv > 1 ? 'red' : 'sacking', 0.5, 0, 0.18, -1.72, [0.8, 0.09, 0.32], { seg: 20 }); }); r.shade('kneeler', 0, -1.72, 0.95, 0.45);
    if (lv >= 2) { r.make('runner', function (B) { B.rug(0, -0.95, 1.15, 1.2, 0, 'red', 'brown', 'ochre'); }); [-1, 1].forEach(function (s) { floorCandle(r, 'fc' + s, s * 0.95, -2.45, 1.15); }); }
    if (lv >= 3) { r.make('bank', function (B) { [-1, 1].forEach(function (s) { for (var k = 0; k < 3; k++) { B.box('dark', 0.85, 0.05, 0.13, s * 1.62, 0.55 + k * 0.17, -2.62 - k * 0.14); [-0.38, 0.38].forEach(function (x) { B.box('dark', 0.05, 0.55 + k * 0.17, 0.05, s * 1.62 + x, (0.55 + k * 0.17) / 2, -2.62 - k * 0.14); }); for (var i = 0; i < 5; i++) { var top = B.candle(s * 1.62 - 0.32 + i * 0.16, 0.575 + k * 0.17, -2.62 - k * 0.14, 0.05 + ((i * 7 + k * 3) % 5) * 0.014, 'dish'); B.lick(s * 1.62 - 0.32 + i * 0.16, top, -2.62 - k * 0.14, 1); } } }); }); [-1, 1].forEach(function (s) { for (var k = 0; k < 3; k++) r.glow('bk' + s + k, s * 1.62, 0.7 + k * 0.17, -2.6 - k * 0.14, 0.85, CANDLE, 0.3); }); r.shade('bankl', -1.62, -2.7, 1.0, 0.6); r.shade('bankr', 1.62, -2.7, 1.0, 0.6); r.lamp('l2', 1.5, 1.35, -1.9, CANDLE, 1.3, 2.8, 0.1); }
    if (lv >= 4) { r.make('hang', function (B) { var f = facCols(d); [-1, 1].forEach(function (s) { banner(B, s * 1.62, 2.45, ZB + 0.08, 0.62, 1.15, f[0], f[1]); }); for (var i = 0; i < 9; i++) B.tor('brass', 0.013, 0.003, -0.0, H - 0.2 - i * 0.03, -1.55, 0, i % 2 ? PI / 2 : 0, 0, null, { seg: 10 }); B.lathe('brass', [[0, 0], [0.06, 0.01], [0.09, 0.06], [0.085, 0.1], [0.03, 0.15], [0.012, 0.2], [0, 0.2]], 0, H - 0.66, -1.55, 22); }); r.glow('cen', 0, H - 0.57, -1.55, 0.4, 0xff9a40, 0.45); }
    if (lv >= 5) { r.make('window', function (B) { roseWindow(B, 0, 2.28, ZB + 0.04, 0.3); }); r.glow('rose', 0, 2.28, ZB + 0.2, 1.3, 0xa0b0ff, 0.06); r.lamp('rl', 0, 2.2, -2.4, 0xa8a0ff, 1.1, 2.8, 0); r.make('flowers', function (B) { [-0.62, 0.62].forEach(function (x, i) { B.jar(x, 0, -2.2, 0.1, 0.24, 'glazed'); B.herb(x, 0.22, -2.2, 0.16, 0.36, 26, [0.2, 0.32, 0.14], i ? [0.85, 0.82, 0.75] : [0.7, 0.2, 0.25]); }); }); }
    if (lv >= 6) { r.make('gilt', function (B) { [-1, 1].forEach(function (s) { B.lathe('gold', [[0.14, 0], [0.15, 0.02], [0.05, 0.08], [0.045, 1.6], [0.09, 1.68], [0.12, 1.7], [0, 1.72]], s * 0.72, 0, -2.6, 24); B.lathe('gold', [[0, 0], [0.05, 0.01], [0.13, 0.08], [0.15, 0.12], [0.14, 0.12], [0, 0.04]], s * 0.72, 1.7, -2.6, 24); }); }); [-1, 1].forEach(function (s) { r.flame('bf' + s, s * 0.72, 1.8, -2.6, 0.75); r.glow('bg' + s, s * 0.72, 1.92, -2.55, 0.9, 0xffa040, 0.45); }); chandelier(r, 0, -0.95); }
  };
  function floorCandle(r, key, x, z, h) { r.make(key, function (B) { B.lathe('brass', [[0, 0], [0.13, 0], [0.135, 0.02], [0.05, 0.05], [0.018, 0.12], [0.022, h * 0.5], [0.034, h * 0.52], [0.018, h * 0.56], [0.018, h * 0.92], [0.075, h * 0.98], [0.075, h], [0, h]], x, 0, z, 22); B.lathe('wax', [[0.036, 0], [0.034, 0.22], [0, 0.215]], x, h, z, 16); }); r.candle(key + 'f', x, h + 0.225, z, 0.24); }
  function roseWindow(B, x, y, z, R) { B.tor('stone', R, 0.045, x, y, z + 0.01, 0, 0, 0, null, { seg: 34 }); var C = [[0.3, 0.03, 0.04], [0.04, 0.08, 0.36], [0.36, 0.22, 0.03], [0.03, 0.2, 0.1]]; for (var i = 0; i < 12; i++) { var a0 = i * PI / 6; [[0.36, 0.95], [0.12, 0.34]].forEach(function (q, k) { var sh = new B.T.Shape(); sh.absarc(0, 0, R * q[1], a0 + 0.04, a0 + PI / 6 - 0.04, false); sh.absarc(0, 0, R * q[0], a0 + PI / 6 - 0.04 - k * 0.04, a0 + 0.04 + k * 0.04, true); sh.closePath(); B.geo('lit', new B.T.ShapeGeometry(sh, 6), x, y, z, 0, 0, 0, null, { col: C[(i + k * 2) % 4] }); }); B.box('iron', R * 1.9, 0.01, 0.012, x, y, z + 0.004, 0, 0, a0 / 1); } B.geo('lit', new B.T.CircleGeometry(R * 0.11, 16), x, y, z + 0.004, 0, 0, 0, null, { col: [0.8, 0.65, 0.25] }); }

  window.AFKHouseRooms = { ROOMS: ROOMS, WORK: WORK, W: W, H: H, ZB: ZB, FIRE: FIRE, CANDLE: CANDLE, DUSK: DUSK, SUNSET: SUNSET, IS: IS, MIS: MIS };
})();
