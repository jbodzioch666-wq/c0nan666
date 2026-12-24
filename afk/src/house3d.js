/* ==========================================================================
 * DEPTHCRAWL AFK - house3d.js  (the hero's house as a 3D place of places3d.js)
 * ==========================================================================
 * A long house cut open toward the camera: 13 rooms side by side in D.ROOM_IDS' order, each W metres wide - the timber house (hearth ... still
 * room), the walled yard (herb garden, kennel) under the evening sky, the stone wing (library ... shrine). It shows the save (ui.placeData
 * 'house'): every room at its own level, the worn gear in the armoury, the companion and its coat in the kennel, the finds in the trophy hall,
 * coins in the vault.
 *
 * Three parts, each to be changed on its own:
 *   LIGHT, LOOK       the light and the air
 *   SHELL, shell()    walls, floors, windows, beams: SHELL says what each room is built of
 *   ROOMS             (houserooms3d.js) what stands in a room at each level: ROOMS[id](r, lv, d) lists its pieces by key every time the state changes; a key that is
 *                     new is built and put in, one that is gone is taken out (so a level only names what it adds or changes)
 * All in metres, a room's own frame: x -2.3 .. 2.3, the back wall at z = ZB, the open side toward +z; a room is a group scaled to the
 * figures' units (P.M).
 *   r.make(key, fn(B), o)                 built by joinery3d.js             r.prop(key, name, x, y, z, ry, o)    a piece of props3d.js (o.none(B): stands in for it)
 *   r.lamp(key, x, y, z, col, k, dist, fl)   r.flame(key, x, y, z, size)    r.candle(key, x, y, z)  a flame, its glow    r.shade(key, x, z, w, d)
 *   r.creature(key, what, o)              r.art(key, name, x, y, z, rx, ry, rz, o)   a gear piece of the hero's class (art/heroes)
 * ========================================================================== */
(function () {
  'use strict';
  if (!window.AFKPlaces || !window.AFKJoinery || !window.AFKHouseRooms) return;
  var D = window.AFK_DATA, J = window.AFKJoinery, IDS = D.ROOM_IDS, U = window.AFKPlaces.UPM, PI = Math.PI;
  var HR = window.AFKHouseRooms, W = HR.W, H = HR.H, ZB = HR.ZB, ZF = 0.95;      // a room's width, its ceiling, the back wall (houserooms3d.js), the floor's cut edge
  var X = {}; IDS.forEach(function (id, i) { X[id] = i * W; });

  // ------------------------------------------------------------------ the light and the air
  var LOOK = { fog: 0x2a2630, near: 7, far: 60 };
  var LIGHT = { hemi: [0xb8b4c4, 0x4a3524, 0.34], key: [0xffdcb4, 0.3], rim: [0x8fa4d8, 0.3], torch: 0.16, sun: 0.3 };
  var CANDLE = HR.CANDLE, DUSK = HR.DUSK;
  // the trades worked for real at home (WORK: houserooms3d.js), a spot of the place each, 'work:<trade>': the room it lies in, the hero at that
  // trade's station with the motion and tool of the running task (scene3d.js, main.js atHome), the camera as near as at a trade's own place
  var WORK = HR.WORK, WORKROOM = {}; for (var wt in WORK) WORKROOM[wt] = WORK[wt].room;
  function roomOf(focus) { var w = /^work:(.*)$/.exec(focus || ''); return w && WORKROOM[w[1]] || (X[focus] != null ? focus : 'hearth'); }

  // ------------------------------------------------------------------ the shell
  // wall / floor: joinery surfaces; win: [middle, width, foot, top] of the back wall's window; yard: open to the sky
  var SHELL = {
    hearth:   { wall: 'plaster', floor: 'boards', win: [1.55, 0.8, 1.0, 2.1] },
    larder:   { wall: 'plaster', floor: 'flags', win: [1.35, 0.6, 1.35, 2.05] },
    armoury:  { wall: 'plaster', floor: 'boards', win: null },
    forge:    { wall: 'stone', floor: 'flags', win: [1.5, 0.7, 1.2, 2.1] },
    workshop: { wall: 'plaster', floor: 'boards', win: [0.1, 1.1, 1.05, 2.15] },
    loom:     { wall: 'plaster', floor: 'boards', win: [-0.55, 1.9, 0.85, 2.25] },
    still:    { wall: 'plaster', floor: 'flags', win: [0.75, 0.7, 1.2, 2.1] },
    garden:   { yard: true }, kennel: { yard: true },
    library:  { wall: 'stone', floor: 'boards', win: [0.05, 0.8, 0.95, 2.45], arch: true },
    vault:    { wall: 'stone', floor: 'flags', win: null },
    trophy:   { wall: 'stone', floor: 'boards', win: null },
    shrine:   { wall: 'stone', floor: 'flags', win: null }
  };

  function room0(id) { return X[id]; }
  function* shell(K, P) {
    var T = K.T, S = K.S, M = P.mats;
    // (worked in: the room and its neighbours are the shell that is waited for, the rest is built from update() while the hero is at it)
    var hx = X[roomOf(P.focus)], near = P.focus !== roomOf(P.focus) ? function (x, w) { return Math.abs(x - hx) < W * (w || 1.1); } : function () { return true; };
    K.sky({ top: 0x2c3a62, horizon: 0xe09a6c, moon: [-0.5, 0.32, -1], moonCol: 0xfff0dc }); yield;
    K.skyline({ kind: 'hills', col: 0x59506c, seed: 13, r: 46, h: 5.5, layer: 2 }); K.skyline({ kind: 'trees', col: 0x35333f, seed: 9, r: 40, h: 3.8, layer: 0 }); yield;
    var put = function (B, cast, x) { var g = B.done(); g.scale.setScalar(U); K.add(g, { cast: cast !== false }); if (P.late) g.updateMatrixWorld(true); g.children.forEach(function (m) { if (/plaster|boards|ceil|flags|earth|soil|glowroom|green/.test(m.name)) m.castShadow = false; }); return P.part(g, (x || 0) * U); };
    // the ground outside, seen through the windows and over the yard's wall
    var B = J.maker(T, S, M, 5); B.face('earth', { to: '+y', a0: -110, a1: 170, b0: -130, b1: ZB - 0.3, at: -0.05, step: 5, ao: function () { return 0.9; } }); [[-110, -W / 2], [X.shrine + W / 2, 170]].forEach(function (q) { B.face('earth', { to: '+y', a0: q[0], a1: q[1], b0: ZB - 0.3, b1: 8, at: -0.05, step: 4 }); }); put(B, false); yield;
    var far = [], room = function* (i) {
      var id = IDS[i], C = SHELL[id], B = J.maker(T, S, M, 100 + i); B.at(X[id], 0, 0, 0, function () { indoors(B, C, i, id); }); yield; put(B, true, X[id]); yield;
      if (C.win) { glass(K, P, id, C); yield; }
    };
    var yd = function* () { var B = J.maker(T, S, M, 300); yard(B); yield; put(B, true, X.garden + W / 2); yield; };
    var fr = function* () { var B = J.maker(T, S, M, 400); front(B); yield; put(B, true, -4); yield; };
    for (var i = 0; i < IDS.length; i++) if (!SHELL[IDS[i]].yard) { if (near(X[IDS[i]])) yield* room(i); else far.push(room.bind(null, i)); }
    if (near(X.garden + W / 2, 1.7)) yield* yd(); else far.push(yd);
    if (near(-3, 1.2)) yield* fr(); else far.push(fr);
    P.lamp(-2.67 * U, 1.7 * U, -0.8 * U, CANDLE, 1.7, 3.4 * U, 0.1); P.lamp(-3.4 * U, 1.0 * U, -0.95 * U, 0xff9c50, 1.2, 2.6 * U, 0.06); K.glowAt(-2.67 * U, 1.73 * U, -0.95 * U, 0.3, CANDLE, 0.6); K.glowAt(-3.35 * U, 1.0 * U, -1.2 * U, 0.9, 0xff9040, 0.28);
    if (!far.length || SHELL[roomOf(P.focus)].yard) { yield* yardGreen(K); yield; } else far.push(function () { return yardGreen({ T: T, S: S, rng: K.rng, trees: K.trees, add: function (o3, o) { K.add(o3, o); o3.updateMatrixWorld(true); return P.part(o3, (X.garden + W / 2) * U); } }); });
    if (far.length) P.later = (function* () { P.late = true; for (var i = 0; i < far.length; i++) yield* far[i](); })();
  }
  // a room: floor, back wall with its window, ceiling and beams, the wall on its left side (and its right one at a wing's end)
  function indoors(B, C, i, id) {
    var x0 = -W / 2, x1 = W / 2, w = C.win, stone = C.wall === 'stone';
    var ao = function (x, y, z) { var c = Math.min(x - x0, x1 - x), k = 0.62 + 0.38 * Math.min(1, c / 0.55); return k * (0.68 + 0.32 * Math.min(1, y / 0.5)) * (0.6 + 0.4 * Math.min(1, (H - y) / 0.6)); };
    B.face(C.floor, { to: '+y', a0: x0, a1: x1, b0: ZB, b1: ZF, at: 0, step: 0.25, grain: 2, ao: function (x, y, z) { return (0.55 + 0.45 * Math.min(1, (z - ZB) / 0.7)) * (0.7 + 0.3 * Math.min(1, Math.min(x - x0, x1 - x) / 0.4)); } });
    B.box('dark', W, 0.16, 0.05, 0, -0.082, ZF + 0.02);
    B.face(C.wall, { to: '+z', a0: x0, a1: x1, b0: 0, b1: H, at: ZB, holes: w ? [[w[0] - w[1] / 2, w[0] + w[1] / 2, w[2], w[3]]] : [], step: 0.22, ao: ao });
    B.face('ceil', { to: '-y', a0: x0, a1: x1, b0: ZB, b1: 0.75, at: H, step: 0.3, grain: 0, ao: function (x, y, z) { return 0.75 * (0.6 + 0.4 * Math.min(1, (z - ZB) / 0.8)); } });
    // the joists front to back, a cross beam on posts at the cut
    for (var k = 0; k < 4; k++) B.box('dark', 0.13, 0.17, 0.75 - ZB, x0 + W * (k + 0.5) / 4, H - 0.085, (0.75 + ZB) / 2);
    B.box('dark', W + 0.02, 0.24, 0.2, 0, H - 0.2, -1.12);
    if (!stone) {
      // the timber frame in the back wall: posts, a rail, a plinth of stone, braces
      [x0 + 0.08, x1 - 0.08].forEach(function (x) { B.box('dark', 0.17, H, 0.12, x, H / 2, ZB + 0.04); });
      var mid = w ? null : 0; if (w) [w[0] - w[1] / 2 - 0.08, w[0] + w[1] / 2 + 0.08].forEach(function (x) { if (Math.abs(x) < W / 2 - 0.25) B.box('dark', 0.13, H, 0.1, x, H / 2, ZB + 0.03); });
      if (mid === 0) B.box('dark', 0.15, H, 0.1, 0, H / 2, ZB + 0.03);
      B.box('dark', W, 0.16, 0.12, 0, H - 0.08, ZB + 0.04); B.box('dark', W, 0.1, 0.09, 0, 0.86, ZB + 0.025);
      B.face('stone', { to: '+z', a0: x0, a1: x1, b0: 0, b1: 0.4, at: ZB + 0.05, step: 0.2, ao: ao }); B.box('stone', W, 0.05, 0.07, 0, 0.4, ZB + 0.035);
    } else { for (k = 0; k < 9; k++) B.box('stone', W / 9 - 0.01, 0.16, 0.1, x0 + W * (k + 0.5) / 9, H - 0.09, ZB + 0.04); B.box('stone', W, 0.12, 0.06, 0, 0.06, ZB + 0.03); }
    // the window's reveal, sill and lintel
    if (w) {
      var a = w[0] - w[1] / 2, b = w[0] + w[1] / 2, dp = 0.3, m = stone ? 'stone' : 'plaster', dk = function () { return 0.8; };
      B.face(m, { to: '+x', a0: ZB - dp, a1: ZB, b0: w[2], b1: w[3], at: a, ao: dk }); B.face(m, { to: '-x', a0: ZB - dp, a1: ZB, b0: w[2], b1: w[3], at: b, ao: dk });
      B.box('oak', w[1] + 0.16, 0.05, dp + 0.12, w[0], w[2] - 0.02, ZB - dp / 2 + 0.05); B.box(stone ? 'stone' : 'dark', w[1] + 0.3, 0.16, dp + 0.06, w[0], w[3] + 0.08, ZB - dp / 2 + 0.03);
      if (stone) [a - 0.08, b + 0.08].forEach(function (x) { for (var q = 0, n = Math.round((w[3] - w[2]) / 0.27); q < n; q++) B.box('stone', 0.17 + (q % 2) * 0.07, 0.255, 0.08, x, w[2] + (w[3] - w[2]) * (q + 0.5) / n, ZB + 0.02); });
      // the casement: a frame, mullions, leaded panes
      var zf = ZB - dp + 0.06, n = Math.max(1, Math.round(w[1] / 0.5)); B.box('dark', w[1], 0.05, 0.06, w[0], w[2] + 0.025, zf); B.box('dark', w[1], 0.05, 0.06, w[0], w[3] - 0.025, zf);
      for (k = 0; k <= n; k++) B.box('dark', 0.05, w[3] - w[2], 0.06, a + w[1] * k / n + (k ? k === n ? -0.025 : 0 : 0.025), (w[2] + w[3]) / 2, zf);
      var py = Math.round((w[3] - w[2]) / 0.2); for (k = 1; k < py; k++) B.box('iron', w[1], 0.008, 0.01, w[0], w[2] + (w[3] - w[2]) * k / py, zf); for (k = 0; k < n; k++) [1, 2].forEach(function (q) { B.box('iron', 0.008, w[3] - w[2], 0.01, a + w[1] * (k + q / 3) / n, (w[2] + w[3]) / 2, zf); });
    }
    // the wall between this room and the one before it: the doorway is its front half
    var prev = i && !SHELL[IDS[i - 1]].yard, next = i < IDS.length - 1 && !SHELL[IDS[i + 1]].yard; side(B, x0, C.wall, prev ? SHELL[IDS[i - 1]].wall : C.wall, prev);
    if (!next) side(B, x1, C.wall, C.wall, false);
  }
  var DOOR = -1.12;   // where the walls between the rooms stop (the way through is in front of it)
  function side(B, x, right, left, inner) {
    var t = 0.13, z1 = DOOR, ao = function (px, y, z) { return (0.6 + 0.4 * Math.min(1, (z - ZB) / 0.6)) * (0.7 + 0.3 * Math.min(1, y / 0.5)) * (0.65 + 0.35 * Math.min(1, (H - y) / 0.6)); };
    B.face(right, { to: '+x', a0: ZB, a1: z1, b0: 0, b1: H, at: x + t / 2, step: 0.25, ao: ao }); B.face(left, { to: '-x', a0: ZB, a1: z1, b0: 0, b1: H, at: x - t / 2, step: 0.25, ao: ao });
    B.box('dark', 0.2, H, 0.2, x, H / 2, z1 + 0.05);
    B.box('dark', 0.16, 0.2, 0.75 - z1, x, H - 0.1, (0.75 + z1) / 2); if (inner) { B.box('dark', 0.11, 0.6, 0.11, x, H - 0.42, z1 + 0.36, 0.78); }
    if (right !== 'stone') { B.box('dark', 0.17, 0.12, z1 - ZB, x, 0.86, (z1 + ZB) / 2); B.box('dark', 0.16, 0.13, z1 - ZB, x, 0.07, (z1 + ZB) / 2); }
    if (!inner) { B.face(left, { to: '-x', a0: z1, a1: 0.6, b0: 2.1, b1: H, at: x - t / 2, ao: ao }); B.face(right, { to: '+x', a0: z1, a1: 0.6, b0: 2.1, b1: H, at: x + t / 2, ao: ao }); B.box('dark', 0.18, 0.14, 1.8, x, 2.12, -0.24); }
  }
  // the house's front at its gable end, where the page opens: an entry of timber and plaster with a shingled roof, the door ajar and lit, a lantern by
  // it, a window with a light in it, a flagged path to the road, a picket fence, a bench and a tub of flowers
  function front(B) {
    var x0 = -5.7, x1 = -2.36, z = -1.35, h = 2.35, dx = -3.35, dw = 0.92, dh = 1.98, wx = -4.75, i, k, ao = function (x, y) { return (0.6 + 0.4 * Math.min(1, y / 0.5)) * (0.65 + 0.35 * Math.min(1, (h + 0.1 - y) / 0.5)); };
    B.face('plaster', { to: '+z', a0: x0, a1: x1, b0: 0, b1: h, at: z, holes: [[dx - dw / 2, dx + dw / 2, 0, dh], [wx - 0.36, wx + 0.36, 1.0, 1.8]], step: 0.22, ao: ao });
    B.face('stone', { to: '+z', a0: x0, a1: dx - dw / 2, b0: 0, b1: 0.5, at: z + 0.05, ao: ao }); B.face('stone', { to: '+z', a0: dx + dw / 2, a1: x1, b0: 0, b1: 0.5, at: z + 0.05, ao: ao }); [[(x0 + dx - dw / 2) / 2, dx - dw / 2 - x0], [(x1 + dx + dw / 2) / 2, x1 - dx - dw / 2]].forEach(function (q) { B.box('stone', q[1], 0.05, 0.08, q[0], 0.5, z + 0.035); });
    B.face('plaster', { to: '-x', a0: -4.6, a1: z, b0: 0, b1: h, at: x0, ao: function (x, y) { return 0.7 * ao(0, y); } });
    [x0 + 0.08, dx - dw / 2 - 0.09, dx + dw / 2 + 0.09, x1 - 0.06].forEach(function (x) { B.box('dark', 0.16, h, 0.12, x, h / 2, z + 0.05); }); B.box('dark', x1 - x0, 0.16, 0.13, (x0 + x1) / 2, h - 0.08, z + 0.05); B.box('dark', dw + 0.3, 0.16, 0.15, dx, dh + 0.08, z + 0.05); B.box('dark', 1.35, 0.1, 0.09, -4.75, 0.93, z + 0.045); B.box('dark', 0.1, 1.3, 0.09, -5.35, 1.55, z + 0.03, 0, 0, 0.5);
    // the door, open a third: warm light in the gap behind it
    B.face('glowroom', { to: '+z', a0: dx - dw / 2, a1: dx + dw / 2, b0: 0, b1: dh, at: z - 0.35, step: 0.1, ao: function (x, y) { return 0.1 + 0.55 * Math.exp(-(Math.pow((y - 1.15) / 0.62, 2) + Math.pow((x - dx - 0.1) / 0.5, 2))); } }); [-1, 1].forEach(function (s) { B.box('oak', 0.03, dh, 0.36, dx + s * dw / 2, dh / 2, z - 0.17); });
    B.at(dx - dw / 2 + 0.02, 0, z + 0.02, -0.95, function () { for (i = 0; i < 5; i++) B.box('oak', 0.17, dh - 0.05, 0.05, 0.09 + i * 0.176, dh / 2, 0); [0.35, 1.6].forEach(function (y) { B.box('iron', 0.72, 0.06, 0.014, 0.38, y, 0.032); B.box('iron', 0.72, 0.06, 0.014, 0.38, y, -0.032); }); B.tor('iron', 0.05, 0.01, 0.78, 1.0, 0.045); });
    B.box('stone', 1.35, 0.13, 0.5, dx, 0.06, z + 0.28);
    // the window with its shutters, a candle in it
    B.box('glowroom', 0.72, 0.8, 0.02, wx, 1.4, z - 0.16, 0, 0, 0, { col: [0.5, 0.36, 0.22] }); [-0.36, 0, 0.36].forEach(function (q) { B.box('dark', 0.045, 0.86, 0.06, wx + q, 1.4, z); }); [1.0, 1.4, 1.8].forEach(function (y) { B.box('dark', 0.78, y === 1.4 ? 0.025 : 0.05, 0.06, wx, y, z); }); [-1, 1].forEach(function (s) { for (i = 0; i < 3; i++) B.box('green', 0.115, 0.84, 0.025, wx + s * (0.46 + i * 0.12), 1.4, z + 0.05 + i * 0.012, 0, s * -0.12); }); B.box('oak', 0.95, 0.05, 0.2, wx, 0.98, z + 0.09); for (i = 0; i < 5; i++) B.herb(wx - 0.32 + i * 0.16, 1.0, z + 0.12, 0.08, 0.16, 10, [0.2, 0.3, 0.12], [[0.7, 0.2, 0.2], [0.8, 0.7, 0.3], [0.7, 0.65, 0.75]][i % 3]);
    // the roof: courses of shingles over the entry, a barge board
    var L = x1 - x0 + 0.5, n = 9; for (k = 0; k < n; k++) { var u = k / n, yy = h - 0.12 + u * 1.25, zz = z + 0.42 - u * 1.5; for (i = 0; i < Math.round(L / 0.2); i++) B.box('old', 0.192, 0.026, 0.3, x0 - 0.22 + (i + (k % 2 ? 0.5 : 0) + 0.5) * 0.2, yy + B.R() * 0.012, zz, 0.69, (B.R() - 0.5) * 0.03, 0); }
    B.box('dark', L, 0.13, 0.04, x0 - 0.22 + L / 2, h - 0.17, z + 0.53); B.box('dark', 0.05, 0.15, 2.0, x0 - 0.24, h + 0.5, z - 0.32, 0.69, 0, 0);
    // by the door: a bench, a tub of flowers, a barrel, the milk can; the lantern on its bracket
    B.bench(-4.72, z + 0.42, 1.05, 0, 'old', 0.44); B.barrel(-2.68, 0, z + 0.42, 0.2, 0.52, { open: 'navy', m: 'old' }); B.lathe('clay', [[0, 0], [0.12, 0], [0.17, 0.24], [0.185, 0.27], [0, 0.23]], -4.0, 0, z + 0.42, 18); B.herb(-4.0, 0.24, z + 0.42, 0.2, 0.36, 30, [0.2, 0.32, 0.14], [0.75, 0.3, 0.35]);
    B.box('iron', 0.025, 0.025, 0.3, dx + 0.68, 1.95, z + 0.24); B.tube('iron', [[dx + 0.68, 1.72, z + 0.1], [dx + 0.68, 1.82, z + 0.2], [dx + 0.68, 1.94, z + 0.3]], 0.009, { n: 8 }); B.lantern(dx + 0.68, 1.9, z + 0.36);
    // the path of flags to us, a picket fence with its gate open
    for (i = 0; i < 26; i++) { var pz = z + 0.75 + Math.floor(i / 2) * 0.33, px = dx + (i % 2 ? 0.24 : -0.24) + (B.R() - 0.5) * 0.1 - (pz + 1) * 0.12; B.geo('flags', new B.T.CylinderGeometry(0.2 + B.R() * 0.05, 0.22 + B.R() * 0.05, 0.05, 7), px, -0.03 + B.R() * 0.012, pz, 0, B.R() * 3, 0, [1.15, 1, 0.75], { box: true }); }
    for (i = 0; i < 17; i++) { var fx = -9.2 + i * 0.3; if (fx > -4.4) break; B.box('old', 0.075, 0.72, 0.022, fx, 0.34, 0.15, 0, 0, (B.R() - 0.5) * 0.05); B.geo('old', new B.T.ConeGeometry(0.053, 0.09, 4), fx, 0.74, 0.15, 0, PI / 4, 0, [1, 1, 0.3], { box: true }); if (i % 5 === 0) B.box('old', 0.09, 0.9, 0.09, fx, 0.4, 0.1); } [0.2, 0.52].forEach(function (y) { B.box('old', 4.8, 0.06, 0.03, -6.85, y, 0.12); });
  }
  // the glass and what comes through it: the last of the sun on the sill and the floor
  function glass(K, P, id, C) {
    var T = K.T, w = C.win, x = X[id] + w[0], y = (w[2] + w[3]) / 2;
    var m = new T.MeshBasicMaterial({ color: 0xd8a884, transparent: true, opacity: 0.13, depthWrite: false, fog: false }); K.add(new T.Mesh(new T.PlaneGeometry(w[1] * U, (w[3] - w[2]) * U), m), { at: [x * U, y * U, (ZB - 0.25) * U], receive: false }).updateMatrixWorld(true);
  }
  // the yard between the wings: a wall of field stones, a flagged path along the front, the wings' gables
  function yard(B) {
    var a = X.garden - W / 2 + 0.07, b = X.kennel + W / 2 - 0.07, hh = 1.75, i, x;
    B.face('stone', { to: '+z', a0: a, a1: b, b0: 0, b1: hh, at: ZB, step: 0.3, ao: function (px, y) { return 0.6 + 0.4 * Math.min(1, y / 0.6); } });
    for (x = a; x < b - 0.05; x += 0.42) B.box('stone', 0.41, 0.09, 0.42, x + 0.21, hh + 0.04 + B.R() * 0.012, ZB - 0.12, 0, (B.R() - 0.5) * 0.04, 0);
    B.face('flags', { to: '+y', a0: a - 0.14, a1: b + 0.14, b0: -1.12, b1: ZF, at: -0.003, step: 0.4, grain: 2, ao: function (px, y, z) { return 0.72 + 0.28 * Math.min(1, (px - a) / 0.6); } });
    B.face('soil', { to: '+y', a0: a, a1: b, b0: ZB, b1: -0.82, at: 0.001, step: 0.4, ao: function (px, y, z) { return 0.8 + 0.5 * Math.min(1, (z - ZB) / 0.8); } });
    B.box('stone', b - a + 0.28, 0.16, 0.05, (a + b) / 2, -0.082, ZF + 0.02);
    // the wings' walls beside it, the eaves over them
    [[a - 0.07, 1], [b + 0.07, -1]].forEach(function (q) { for (i = 0; i < 6; i++) B.box('dark', 0.5, 0.05, 0.62, q[0] + q[1] * 0.12, H + 0.05 + i * 0.001, ZB + 0.3 + i * 0.63, 0, 0, q[1] * -0.32); B.box('dark', 0.1, 0.12, 3.9, q[0] + q[1] * 0.3, H - 0.04, ZB + 1.9); });
    // a low hurdle between garden and kennel
    var mx = (a + b) / 2; for (i = 0; i < 5; i++) B.cyl('old', 0.025, 0.03, 0.95, mx, 0.47, ZB + 0.25 + i * 0.5, 0, 0, 0, { seg: 8 }); for (i = 0; i < 6; i++) B.box('old', 0.022, 0.07, 2.2, mx + (i % 2 ? 0.02 : -0.02), 0.16 + i * 0.13, ZB + 1.25);
  }
  function* yardGreen(K) {
    var T = K.T, R = K.rng(77), n = 5200, A = new Float32Array(n * 4), Bb = new Float32Array(n * 4), k = 0, a = X.garden - W / 2 + 0.1, b = X.kennel + W / 2 - 0.1;
    while (k < n) { var x = a + R() * (b - a), z = ZB + 0.05 + R() * 2.25, kn = x > X.garden + W / 2; if (kn && R() < 0.45) continue; A.set([x * U, 0, z * U, R()], k * 4); Bb.set([0.025 + R() * (z < ZB + 0.3 ? 0.11 : 0.04), 0.006 + R() * 0.005, R() * 6.283, 0.2 + R() * 0.3], k * 4); k++; }
    // the meadow by the gable, a fence along it
    var n2 = 5000, A2 = new Float32Array(n2 * 4), B2 = new Float32Array(n2 * 4); for (k = 0; k < n2; k++) { var gx = R() < 0.7 ? -2.45 - Math.pow(R(), 1.1) * 7 : X.shrine + 2.45 + Math.pow(R(), 1.3) * 6, gz = 1.2 - R() * 8.5; if (gx > -5.7 && gx < -2 && gz < -1.3) gz = -1.2 + R() * 2.4; if (Math.abs(gx + 3.35 + (gz + 1) * 0.12) < 0.42 && gz > -1.3) gx -= 1.2; A2.set([gx * U, -0.025, gz * U, R()], k * 4); B2.set([0.02 + R() * R() * 0.08, 0.005 + R() * 0.005, R() * 6.283, 0.3 + R() * 0.4], k * 4); }
    K.add(K.S.grass(A2, B2, { tint: [0.5, 0.52, 0.36], sun: [-0.5, 0.3, -1], sunCol: [0.9, 0.6, 0.4] }), { receive: true });
    K.add(K.S.grass(A, Bb, { tint: [0.62, 0.66, 0.5], sun: [-0.5, 0.3, -1], sunCol: [0.9, 0.6, 0.4] }), { receive: true }); yield 'wait';
    // (their crowns within the picture: young oaks and thorns behind the walls, taller ones further off)
    var t = [[X.garden - 1.5, -5.0, 0.42, 21], [X.garden + 2.5, -5.2, 0.4, 25], [X.kennel + 1.5, -5.3, 0.43, 24], [X.kennel + 3.0, -7.4, 0.62, 31], [X.loom - 1.6, -6.2, 0.55, 26], [X.hearth + 2.6, -6.4, 0.5, 27], [X.workshop + 0.9, -7, 0.55, 28], [-3.0, -7.5, 0.6, 29], [-6.9, -3.6, 0.5, 32], [X.shrine + 4.0, -5.2, 0.55, 30], [X.shrine + 2.9, -7.4, 0.6, 33]].map(function (q) { return { kind: 'oak', x: q[0] * U, z: q[1] * U, scale: q[2], seed: q[3] }; });
    for (var q0 = 0; q0 < t.length; q0 += 4) { K.add(K.trees(t.slice(q0, q0 + 4), { tint: [1.0, 0.92, 0.62], bark: [0.62, 0.52, 0.46] }), { cast: false }); yield 'wait'; }   // (all in one: 50 ms)
  }

  // ------------------------------------------------------------------ the rooms
  var ROOMS = HR.ROOMS;   // (houserooms3d.js)
  // not built: bare boards, a dust sheet over what is there, a crate, a broom; hardly any light
  function bare(r, id, d) {
    var C = SHELL[id], s = IDS.indexOf(id);
    r.lamp('dim', C.win ? C.win[0] : 0.4, 1.7, ZB + 0.9, DUSK, 0.55, 3.2, 0);
    if (C.yard) {
      r.make('weeds', function (B) { for (var i = 0; i < 16; i++) B.herb(-1.9 + B.R() * 3.8, 0, ZB + 0.3 + B.R() * 1.9, 0.12, 0.2 + B.R() * 0.3, 12, [0.2, 0.24, 0.12]); });
      r.make('pile', function (B) { B.crate(1.35, 0, -2.4, 0.62, 0.42, 0.5, 0.35, 'old'); B.logs(-1.2, 0, -2.55, 0.9, 2, 0.055, 0.7); for (var i = 0; i < 5; i++) B.box('old', 0.14, 1.7, 0.025, 0.2 + i * 0.16, 0.8, ZB + 0.24, -0.2, 0, 0.03 * (i - 2)); }); r.shade('pile', 1.35, -2.4, 0.75, 0.6); return;
    }
    if (!d.open && id === 'hearth') r.make('closed', function (B) { [[1.95, 0.07], [1.25, -0.05], [0.42, 0.1]].forEach(function (q, i) { B.box('old', 4.7, 0.19, 0.035, 0.0, q[0], 0.1 + i * 0.01, 0, 0, q[1]); [-2.2, 2.2].forEach(function (x) { B.sph('iron', 0.014, x, q[0] + x * q[1], 0.13, [1, 1, 0.5], { seg: 8 }); }); }); });
    var up = function (v, a, b, lo) { var t = Math.max(0, Math.min(1, (v - a) / (b - a))); return lo + (1 - lo) * t * t * (3 - 2 * t); };   // (a rise under the cloth)
    var A = function (x, z, ry) { r.prop('sheetA', 'dust_sheet_a', x, 0, z, ry, { none: function (B) { B.sheet(0, 0, 1.9, 0.86, 0.85, 0, function (q) { return up(-q, 0.0, 0.5, 0.78); }); } }); };
    var Bb = function (x, z, ry) { r.prop('sheetB', 'dust_sheet_b', x, 0, z, ry, { none: function (B) { B.sheet(0, 0, 0.8, 1.05, 0.7, 0, function (q, w) { return up(-w, -0.1, 0.5, 0.58); }); } }); };
    var Cc = function (x, z, ry) { r.prop('sheetC', 'dust_sheet_c', x, 0, z, ry, { none: function (B) { B.sheet(0, 0, 1.0, 1.6, 0.6, 0); } }); };
    if (s % 3 === 0) { A(-0.45, -2.25, 0.05); Bb(0.95, -1.8, -0.45); } else if (s % 3 === 1) { Cc(-0.95, -2.5, 0.06); Bb(0.55, -2.0, 0.35); } else { Cc(-1.05, -2.5, -0.05); A(0.6, -2.0, -0.12); }
    r.make('stuff', function (B) { B.crate(1.86, 0, -2.75, 0.55, 0.42, 0.45, 0.2, 'old'); B.crate(1.84, 0.45, -2.77, 0.4, 0.3, 0.36, -0.25, 'old', false); for (var i = 0; i < 4; i++) B.box('old', 0.15, 2.1, 0.026, -1.95 + i * 0.13, 1.02, ZB + 0.27 + i * 0.012, -0.16, 0, 0.02 * (i - 1)); B.broom(1.25, -2.92, 0.2); });
    r.piece('web', 'cobweb', 2.05, 1.9, ZB + 0.12, 0, { scale: 0.8, seed: 2 });
    r.shade('a', 0, -2.1, 2.6, 1.3); r.shade('b', 1.86, -2.75, 0.7, 0.6);
    if (C.win) r.make('nailed', function (B) { var w = C.win; for (var i = 0; i < 3; i++) B.box('old', w[1] + 0.3, 0.17, 0.03, w[0], w[2] + (w[3] - w[2]) * (0.2 + i * 0.3), ZB + 0.12, 0, 0, (i - 1) * 0.06 + 0.02); });
  }

  // ------------------------------------------------------------------ putting pieces in and out
  // the hero gear files as things on a wall or a stand (the body files' format: quantised metres, pictures as data URIs)
  var ART = {};
  function b64(s, Type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); }
  function artData(name) {   // ('*' name: a tool of the trades, art/<name>.js, in vertex colours)
    if (ART[name]) return ART[name];
    return (ART[name] = new Promise(function (res) {
      var tl = name[0] === '*', k = tl ? name.slice(1) : 'gear_' + name; if (window.AFKArt && window.AFKArt[k]) return res(window.AFKArt[k]);
      var s = document.createElement('script'); s.src = tl ? 'art/' + k + '.js' : 'art/heroes/' + name + '.js'; s.async = true; s.onload = function () { res(window.AFKArt && window.AFKArt[k] || null); }; s.onerror = function () { res(null); }; document.head.appendChild(s);
    }));
  }
  function artMesh(T, d, env, o, name) {   // (o { tier, cls }: a piece with a finish mask in its tier's own metal, finish3d.js)
    if (!d.tex) {
      var p0 = b64(d.p, Uint16Array), c0 = b64(d.c, Uint8Array), n0 = p0.length / 3, P0 = new Float32Array(n0 * 3), C0 = new Float32Array(n0 * 3); for (var q = 0; q < n0 * 3; q++) { P0[q] = d.box[q % 3] + (d.box[q % 3 + 3] - d.box[q % 3]) * p0[q] / 65535; C0[q] = Math.pow(c0[q] / 255, 2.0); }
      var g0 = new T.BufferGeometry(); g0.setAttribute('position', new T.BufferAttribute(P0, 3)); g0.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true)); g0.setAttribute('color', new T.BufferAttribute(C0, 3)); g0.setIndex(new T.BufferAttribute(b64(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
      return Promise.resolve(new T.Mesh(g0, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, envMap: env, envMapIntensity: 0.7 })));
    }
    var pic = function (w, srgb) { if (!d.tex[w]) return Promise.resolve(null); return new Promise(function (res) { var im = new Image(); im.onload = function () { var t = new T.Texture(im); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; res(t); }; im.onerror = function () { res(null); }; im.src = d.tex[w]; }); };
    var fin = d.tex.mask && o && o.tier && window.AFKFinish ? window.AFKFinish.get(window.AFKFinish.famOf(name, o.cls), o.tier, o.cls) : null;
    return Promise.all([pic('col', true), pic('nrm'), pic('mr'), fin ? pic('mask') : null, fin ? pic('glow') : null]).then(function (t) {
      var p = b64(d.p, Uint16Array), b = d.box, n = p.length / 3, pos = new Float32Array(n * 3); for (var i = 0; i < n; i++) for (var a = 0; a < 3; a++) pos[i * 3 + a] = b[a] + (b[a + 3] - b[a]) * p[i * 3 + a] / 65535;
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(b64(d.n, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true)); g.setIndex(new T.BufferAttribute(b64(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
      var m = new T.MeshStandardMaterial({ map: t[0], normalMap: t[1], roughness: 0.8, metalness: 0, side: T.DoubleSide }); if (t[2]) { m.roughnessMap = m.metalnessMap = t[2]; m.metalness = 0.75; m.roughness = 0.9; m.envMap = env; m.envMapIntensity = 1.1; }
      if (fin && t[3]) { m.onBeforeCompile = window.AFKFinish.apply(T, m, { fin: fin, mask: t[3], glow: t[4], lum: d.tex.lum, box: d.box }); m.customProgramCacheKey = function () { return 'afkart-fin'; }; }
      return new T.Mesh(g, m);
    });
  }

  // one room's list, by key
  function lister() {
    var L = {}, r = { L: L };
    function add(key, sort, a, o) { L[key] = { k: sort, a: a, o: o || {} }; }
    r.make = function (key, fn, o) { add(key, 'make', [fn], o); }; r.prop = function (key, name, x, y, z, ry, o) { add(key, 'prop', [name, x, y, z, ry], o); }; r.piece = function (key, kind, x, y, z, ry, o) { add(key, 'piece', [kind, x, y, z, ry], o); };
    r.furn = function (key, kind, x, y, z, ry, o) { add(key, 'furn', [kind, x, y, z, ry], o); }; r.lamp = function (key, x, y, z, col, k, dist, fl) { add(key + ':lamp:' + k, 'lamp', [x, y, z, col, k, dist, fl]); };
    r.glow = function (key, x, y, z, s, col, op) { add(key + ':glow', 'glow', [x, y, z, s, col, op]); }; r.flame = function (key, x, y, z, s) { add(key + ':flame:' + s.toFixed(2), 'flame', [x, y, z, s]); }; r.shade = function (key, x, z, w, d) { add(key + ':shade', 'shade', [x, z, w, d]); };
    r.tool = function (key, name, x, y, z, rx, ry, rz, o) { add(key + ':' + name, 'art', ['*' + name, x, y, z, rx, ry, rz], o); };
    // many of one prop at [x, y (its middle), z, shade], drawn as one: half its height; one(B, q) draws a single one while the file is missing
    r.boards = function (key, name, list, half, one) { add(key, 'boards', [name, list, half, one]); };
    // a bed of what herbalism picks (plants3d.js): o as AFKPlants.bed takes it; none(B): what stands there while its file is missing
    r.plants = function (key, node, x, y, z, o, none) { add(key, 'plants', [node, x, y, z, none], o); };
    r.bench = function (key, trade, x, z, yaw) { add(key, 'bench', [trade, x, z, yaw]); };
    r.creature = function (key, what, o) { add(key, 'creature', [what], o); }; r.art = function (key, name, x, y, z, rx, ry, rz, o) { add(key + ':' + name + (o && o.tier ? '|' + o.tier : ''), 'art', [name, x, y, z, rx, ry, rz], o); };
    // a lit candle: a flame at (x, y, z) and its glow; stick / dish: with its holder and wax, h high
    r.candle = function (key, x, y, z, s) { r.flame(key, x, y - 0.004, z, (s || 0.17) * 1.6); r.glow(key, x, y + 0.025, z, 0.3, CANDLE, 0.75); };
    r.stick = function (key, x, y, z, h, holder, m) { r.make(key, function (B) { B.candle(x, y, z, h, holder || 'stick', m); }); r.candle(key + 'f', x, y + (holder === 'dish' ? 0.005 : 0.182) + h + 0.006, z); };
    r.box = null; return r;
  }

  function start(P) {
    P.group.updateMatrixWorld(true); P.group.matrixAutoUpdate = false;
    P.h = { rooms: {}, q: [], gens: [], busy: false, first: true };
    IDS.forEach(function (id) { var g = new P.T.Group(); g.name = 'room:' + id; g.scale.setScalar(U); g.position.x = X[id] * U; P.group.add(g); g.updateMatrixWorld(true); g.matrixAutoUpdate = false; P.h.rooms[id] = { id: id, g: g, on: {}, kept: {}, lv: -1 }; });
  }
  function listOf(id, d) { var r = lister(), lv = d.rooms[id] || 0; if (lv > 0 && ROOMS[id]) ROOMS[id](r, lv, d); else bare(r, id, d); return r.L; }
  // what changed: pieces out at once, new ones into the queue (the looked-at room's first), with dust and a glint when a level was built
  function apply(P, d) {
    var h = P.h;
    IDS.forEach(function (id) {
      var Rm = h.rooms[id], lv = d.rooms[id] || 0, L = listOf(id, d), built = Rm.lv >= 0 && lv !== Rm.lv && !(d.rooms[id] === 0) && roomOf(P.focus) === id;
      var pre = (Rm.lv > 0) !== (lv > 0) ? 'swap' : ''; if (Rm.lv < 0) pre = '';
      // (only another trade worked there: its bench and what makes room for it are put away and brought out again, not made anew)
      if (lv !== Rm.lv) { for (k in Rm.kept) out(P, Rm.kept[k]); Rm.kept = {}; }
      for (var k in Rm.on) if (!L[k] || pre) { unbake(Rm); if (lv === Rm.lv && !Rm.on[k].wait && !Rm.on[k].fig && !Rm.on[k].plant) { Rm.kept[k] = Rm.on[k]; stow(Rm.on[k], true); } else out(P, Rm.on[k]); delete Rm.on[k]; }
      for (k in L) if (!Rm.on[k] && Rm.kept[k]) { unbake(Rm); Rm.on[k] = Rm.kept[k]; delete Rm.kept[k]; stow(Rm.on[k], false); }
      for (k in L) if (!Rm.on[k]) { unbake(Rm); Rm.on[k] = { wait: true }; h.q.push({ id: id, key: k, e: L[k], glint: built, on: Rm.on[k] }); }
      Rm.lv = lv;
    });
    // (what is still waiting to be made and still wanted stays in the queue)
    h.q = h.q.filter(function (j) { return h.rooms[j.id].on[j.key] === j.on; });
  }
  function out(P, on) { on.gone = true; if (on.plant && on.plant.userData.free) on.plant.userData.free(); if (on.o) P.take(on.o); if (on.lamp) on.lamp.on = false; if (on.fig) on.fig.remove(); }
  function stow(on, away) { on.away = away; if (on.o) on.o.visible = !away; if (on.lamp) on.lamp.on = !away; if (on.bench && BW) BW[away ? 'unuse' : 'use'](on.bench); }
  var BW = window.AFKBenchWork;
  // the bench's kit: the surfaces are the house's own (joinery3d.js), a copy of the material each
  function kitOf(P) {
    var OF = { houseCloth: 'linen', houseLeather: 'leather', wood: 'oak', iron: 'steel' };
    return { T: P.T, envTex: function () { return P.mats.steel.m.envMap; }, surface: function* (name, o) { var m = P.mats[OF[name]].m.clone(); m.color.setRGB(1, 1, 1); if (o.tint) m.color.setRGB(o.tint[0], o.tint[1], o.tint[2]); m.roughness = 1; m.metalness = o.metal == null ? 1 : o.metal; m.normalScale.set(o.ns || 1, o.ns || 1); m.side = P.T.FrontSide; if (o.env) m.envMapIntensity = o.env; m.name = 'bench'; return m; } };
  }
  function pieceIn(on) { return !on.wait && (!on.holds || !!on.o && on.o.children.some(function (c) { return c.visible; })); }
  // the looked-at room is all there: the rest of the house is only begun then (the hero's work is seen as soon as can be)
  function hereIn(P) { var Rm = P.h && P.h.rooms[roomOf(P.focus)]; if (!Rm || Rm.lv < 0) return false; for (var k in Rm.on) if (!pieceIn(Rm.on[k])) return false; return true; }
  function build(P, j) {
    var Rm = P.h.rooms[j.id], on = Rm.on[j.key], e = j.e, a = e.a, o = e.o, T = P.T, g = Rm.g; if (!on || !on.wait) return; on.wait = false; on.holds = /^(make|prop|piece|furn|art|boards|bench|plants)$/.test(e.k);
    var made = function (fn) { var s = 7; for (var i = 0; i < j.key.length; i++) s = (s * 31 + j.key.charCodeAt(i)) | 0; var B = J.maker(T, P.S, P.mats, s + IDS.indexOf(j.id) * 977); fn(B); return B.done(); };
    if (e.k === 'make') on.o = P.add(made(a[0]), { into: g, glint: j.glint, x: o.x, y: o.y, z: o.z });
    else if (e.k === 'prop') on.o = P.prop(a[0], { into: g, x: a[1], y: a[2], z: a[3], rot: a[4], scale: Array.isArray(o.scale) ? o.scale.map(function (v) { return v / U; }) : (o.scale || 1) / U, glint: j.glint, none: o.none ? function (hold) { hold.scale.setScalar(typeof o.scale === 'number' ? o.scale : 1); var q = P.add(made(o.none), { into: hold, glint: j.glint }); return q; } : null });
    else if (e.k === 'piece' || e.k === 'furn') on.o = P[e.k](a[0], { into: g, x: a[1], y: a[2], z: a[3], rot: a[4], scale: (o.scale || 1) * (e.k === 'furn' ? 2 : 1 / U), seed: o.seed, tint: o.tint, glint: j.glint });
    else if (e.k === 'lamp') on.lamp = P.lamp((X[j.id] + a[0]) * U, a[1] * U, a[2] * U, a[3], a[4], a[5] * U, a[6]);
    else if (e.k === 'glow') on.o = P.glow(a[0], a[1], a[2], a[3], a[4], a[5], g);
    else if (e.k === 'flame') { on.o = P.flame(a[0], a[1], a[2], a[3], g); on.o.userData.flame = true; }
    else if (e.k === 'shade') { on.o = P.contact(a[0], a[1], a[2], a[3], 1, g); on.o.position.y = 0.006; }
    else if (e.k === 'art') { on.o = new T.Group(); on.o.position.set(a[1], a[2], a[3]); on.o.rotation.set(a[4] || 0, a[5] || 0, a[6] || 0); g.add(on.o); P.pend++;
      artData(a[0]).then(function (d) { return d ? artMesh(T, d, P.mats.steel.m.envMap, o, a[0]) : null; }).then(function (m) { P.pend--; if (!m || P.dead || on.gone) return; if (o.fit) { var bb = new T.Box3().setFromObject(m), s = bb.getSize(new T.Vector3()); var c = bb.getCenter(new T.Vector3()), k = o.fit / Math.max(s.x, s.y, s.z); m.position.set(-c.x * k, (o.foot ? -bb.min.y : -c.y) * k, (o.back ? -bb.min.z : -c.z) * k); m.scale.setScalar(k); } P.add(m, { into: on.o, glint: j.glint }); }, function () { P.pend--; }); }
    else if (e.k === 'boards') { on.o = new T.Group(); g.add(on.o); P.pend++; var stand = function () { P.add(made(function (B) { a[1].forEach(function (q) { a[3](B, q); }); }), { into: on.o, glint: j.glint }); };
      (window.AFKProps ? window.AFKProps.load(a[0]) : Promise.resolve(null)).then(function (m) { P.pend--; if (P.dead || on.gone) return; var src = null; if (m) m.traverse(function (x) { if (x.isMesh && !src) src = x; }); if (!src) { stand(); return; }
        var im = new T.InstancedMesh(src.geometry, src.material, a[1].length), mx = new T.Matrix4(), cl = new T.Color(); a[1].forEach(function (q, i) { im.setMatrixAt(i, mx.makeTranslation(q[0], q[1] - a[2], q[2])); im.setColorAt(i, cl.setRGB(q[3], q[3], q[3])); }); im.computeBoundingSphere(); P.add(im, { into: on.o, shared: true, glint: j.glint });
      }, function () { P.pend--; if (!P.dead && !on.gone) stand(); }); }
    else if (e.k === 'bench') { on.o = new T.Group(); on.o.position.set(a[1], 0, a[2]); on.o.rotation.y = a[3]; on.o.scale.setScalar(1 / U); g.add(on.o); if (!BW) return; P.pend++;
      P.h.gens.push({ it: BW.bench(kitOf(P), a[0]), done: function (me) { P.pend--; on.bench = me; P.add(me.g, { into: on.o, glint: j.glint, prep: function () { if (me.thread) me.thread.castShadow = false; } }); if (!on.gone && !on.away) BW.use(me); P.anims.push(function () { BW.rest(me); }); } }); }
    else if (e.k === 'plants') { on.o = new T.Group(); on.o.position.set(a[1], a[2], a[3]); on.o.scale.setScalar(1 / U); g.add(on.o); on.plant = on.o; P.pend++; var PT = window.AFKPlants;
      PT.load(a[0]).then(function (ok) { P.pend--; if (P.dead || on.gone) return; var q = ok ? PT.bed(a[0], o) : null; if (q) { on.plant = q; P.add(q, { into: on.o, shared: true }); } else { var h0 = P.add(made(a[4]), { into: on.o }); h0.scale.setScalar(U); } }); }
    else if (e.k === 'creature') { var f = P.creature(a[0], { x: (X[j.id] + o.x) * U, z: o.z * U, yaw: o.yaw || 0, y: (o.y || 0) * U, scale: o.scale || 1, clip: o.clip, coat: o.coat }); if (f) { on.fig = f; Rm.seen = null; if (o.tune) o.tune(f, P); } }
  }

  // A room that has stood unchanged a while is drawn as one mesh a material (its pieces are kept, unseen): a third of the drawing calls, in the
  // picture and in the shadows. One material of one room a frame; a change in the room brings the pieces back.
  function unbake(Rm) {
    Rm.still = 0; if (Rm.fixed) { Rm.fixed.forEach(function (o) { o.matrixWorldAutoUpdate = true; }); Rm.fixed = null; } if (!Rm.bake) return; Rm.bake.made.forEach(function (m) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }); Rm.bake.hid.forEach(function (m) { m.visible = true; }); Rm.bake = null;
  }
  function bake(P, dt) {
    var h = P.h, T = P.T, fx = X[roomOf(P.focus)], near = IDS.slice().sort(function (a, b) { return Math.abs(X[a] - fx) - Math.abs(X[b] - fx); });
    near.forEach(function (id) { h.rooms[id].still = (h.rooms[id].still || 0) + dt; });
    for (var i = 0; i < near.length; i++) { var Rm = h.rooms[near[i]]; if (Rm.still < 2.2 || (Rm.bake && !Rm.bake.bins.length)) continue;
      if (!Rm.bake) { var bins = {}; Rm.g.updateMatrixWorld(true); Rm.g.children.forEach(function (o) { if (o.visible) o.traverse(function (m) { if (m.isMesh && m.visible && /^joinery:/.test(m.name)) { var k = m.material.uuid; (bins[k] || (bins[k] = [])).push(m); } }); }); Rm.bake = { made: [], hid: [], bins: Object.keys(bins).map(function (k) { return bins[k]; }).filter(function (l) { return l.length > 1; }) };
        // (what never moves is not worked out again each frame: all but the flames and glows, which hang straight in the room's group)
        Rm.fixed = Rm.g.children.filter(function (o) { return !o.isSprite && !o.userData.flame; }); Rm.fixed.forEach(function (o) { o.updateMatrixWorld(true); o.matrixWorldAutoUpdate = false; }); return; }
      Rm.g.updateMatrixWorld(true);
      var L = Rm.bake.bins.shift(), inv = new T.Matrix4().copy(Rm.g.matrixWorld).invert(), M = new T.Matrix4(), N = new T.Matrix3(), V = new T.Vector3(), nv = 0, ni = 0;
      L.forEach(function (m) { nv += m.geometry.attributes.position.count; ni += m.geometry.index.count; });
      var p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), u = new Float32Array(nv * 2), c = new Float32Array(nv * 3), ix = new Uint32Array(ni), v0 = 0, i0 = 0;
      L.forEach(function (m) { var a = m.geometry.attributes, cnt = a.position.count, id = m.geometry.index.array, j; M.multiplyMatrices(inv, m.matrixWorld); N.getNormalMatrix(M);
        for (j = 0; j < cnt; j++) { V.fromBufferAttribute(a.position, j).applyMatrix4(M); p[(v0 + j) * 3] = V.x; p[(v0 + j) * 3 + 1] = V.y; p[(v0 + j) * 3 + 2] = V.z; V.fromBufferAttribute(a.normal, j).applyMatrix3(N).normalize(); n[(v0 + j) * 3] = V.x; n[(v0 + j) * 3 + 1] = V.y; n[(v0 + j) * 3 + 2] = V.z; }
        u.set(a.uv.array, v0 * 2); c.set(a.color.array, v0 * 3); for (j = 0; j < id.length; j++) ix[i0 + j] = id[j] + v0; v0 += cnt; i0 += id.length; });
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('uv', new T.BufferAttribute(u, 2)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeBoundingSphere();
      var o = new T.Mesh(g, L[0].material); o.name = 'house:baked'; o.castShadow = L[0].castShadow; o.receiveShadow = true; Rm.g.add(o); o.updateMatrixWorld(true); o.matrixWorldAutoUpdate = false; Rm.bake.made.push(o); L.forEach(function (m) { m.visible = false; Rm.bake.hid.push(m); }); return;
    }
  }

  // ------------------------------------------------------------------ the place
  // where the hero stands in each room (metres), and which way they look (0: at us)
  // What the hero does in each room, by its level: { x, z, yaw (metres, the room's frame), via (points from the aisle to there, so no one walks
  // through a table), and one of: seat (sits: the seat's height; book), trade (a motion of work3d.js) with at (the station it is done at: the place is
  // worked out from it), or a small motion of HOME }. Behind a bench they face us; none stands before what the room is about.
  // HOME: motions in work3d's own terms (as TRADES there: keys in the hero's frame, units; no tool)
  var FEET = [0.085, 0.03, -0.085, -0.04], KNEEL = [0.1, 0.2, -0.09, -0.24], DOWN = [0.2, -0.6, 0.6];
  var HOME = {
    warm:  { n: 1, base: { f: FEET, ln: 0.12, hx: 0.2 }, keys: { A: { g: [-0.1, 0.5, 0.25], l: [0.1, 0.5, 0.25] }, B: { g: [-0.075, 0.525, 0.28], l: [0.075, 0.485, 0.27] } }, track: [[0, 'A'], [0.5, 'B'], [1, 'A']] },
    carry: { n: 1, base: { f: FEET, ln: 0.02, hx: 0.28 }, keys: { A: { g: [-0.092, 0.46, 0.19], l: [0.092, 0.46, 0.19] }, B: { g: [-0.092, 0.464, 0.19], l: [0.092, 0.464, 0.19], hx: 0.12, tw: 0.04 } }, track: [[0, 'A'], [0.5, 'A'], [0.62, 'B'], [0.88, 'B'], [1, 'A']] },
    rub:   { n: 2, base: { f: FEET, ln: 0.1, hx: 0.12, g: [-0.1, 0.64, 0.24] }, keys: { A: { l: [0.03, 0.6, 0.235] }, B: { l: [0.06, 0.57, 0.23] }, C: { l: [0.03, 0.53, 0.225] }, D: { l: [0.0, 0.57, 0.23] } }, track: [[0, 'A'], [0.25, 'B'], [0.5, 'C'], [0.75, 'D'], [1, 'A']] },
    pet:   { n: 1, base: { d: 0.2, ln: 0.32, hx: 0.12, f: KNEEL, l: [0.1, 0.27, 0.2] }, keys: { A: { g: [-0.03, 0.262, 0.27] }, B: { g: [-0.02, 0.25, 0.35] } }, track: [[0, 'A'], [0.35, 'B'], [0.6, 'B'], [1, 'A']] },
    petup: { n: 1, base: { f: FEET, ln: 0.2, hx: 0.25, l: [0.12, 0.43, 0.02] }, keys: { A: { g: [-0.04, 0.46, 0.24] }, B: { g: [-0.03, 0.45, 0.31] } }, track: [[0, 'A'], [0.4, 'B'], [0.6, 'B'], [1, 'A']] },
    hawk:  { n: 1, base: { f: FEET, hx: -0.05, l: [0.12, 0.43, 0.02] }, keys: { A: { g: [-0.06, 0.62, 0.26] }, B: { g: [-0.04, 0.64, 0.29] } }, track: [[0, 'A'], [0.5, 'B'], [1, 'A']] },
    read:  { n: 1, base: { f: FEET, hx: 0.36 }, keys: { A: { g: [-0.055, 0.555, 0.175], l: [0.055, 0.555, 0.175] }, B: { g: [-0.055, 0.56, 0.175], l: [0.055, 0.56, 0.175], hx: 0.42 } }, track: [[0, 'A'], [0.5, 'B'], [1, 'A']] },
    count: { n: 1, base: { f: FEET, ln: 0.34, hx: 0.3 }, keys: { A: { g: [-0.12, 0.425, 0.27], l: [0.1, 0.415, 0.26] }, B: { g: [-0.05, 0.47, 0.29], l: [0.1, 0.415, 0.26] }, C: { g: [0.02, 0.425, 0.3], l: [0.1, 0.415, 0.26] } }, track: [[0, 'A'], [0.15, 'A'], [0.35, 'B'], [0.5, 'C'], [0.65, 'C'], [0.82, 'B'], [1, 'A']] },
    muse:  { n: 1, base: { f: FEET, hx: -0.2 }, keys: { A: { g: [-0.005, 0.7, 0.07], l: [-0.045, 0.52, 0.1] }, B: { g: [-0.005, 0.705, 0.07], l: [-0.045, 0.523, 0.1], hx: -0.12, tw: 0.08 } }, track: [[0, 'A'], [0.4, 'A'], [0.55, 'B'], [0.85, 'B'], [1, 'A']] },
    pray:  { n: 1, base: { d: 0.2, ln: 0.1, hx: 0.4, f: KNEEL }, keys: { A: { g: [-0.022, 0.4, 0.15], l: [0.022, 0.4, 0.15] }, B: { g: [-0.022, 0.405, 0.15], l: [0.022, 0.405, 0.15], ln: 0.13 } }, track: [[0, 'A'], [0.5, 'B'], [1, 'A']] },
plan:  { n: 1, base: { f: FEET, hx: 0.04 }, keys: { A: { g: [-0.005, 0.7, 0.07], l: [-0.045, 0.52, 0.1], tw: -0.1 }, B: { g: [-0.005, 0.704, 0.07], l: [-0.045, 0.523, 0.1], tw: 0.18, hx: -0.04 } }, track: [[0, 'A'], [0.35, 'A'], [0.5, 'B'], [0.85, 'B'], [1, 'A']] }
  };
  if (window.AFKWork) for (var hm in HOME) { HOME[hm].kind = 'loop'; HOME[hm].at = null; HOME[hm].tool = null; window.AFKWork.MOTIONS['home_' + hm] = HOME[hm]; }
  var STOOL = { gnome: 0.22, halfling: 0.18, dwarf: 0.1 };   // (the footstool a short hero rests the feet on, metres)
  var STAND = {
    hearth: function (lv) { return lv >= 2 ? { x: -1.33, z: -1.62, yaw: 0.95, seat: 0.545, via: [[-0.75, -1.1]] } : { x: 0.38, z: -1.75, yaw: -2.35, home: 'warm', via: [[0.45, -0.9]] }; },
    larder: function () { return { x: 0.68, z: -1.4, yaw: -0.35, home: 'carry', via: [[0.68, -0.75]] }; },
    armoury: function () { return { x: -1.74, z: -2.48, yaw: 1.35, home: 'rub', via: [[-1.8, -0.7], [-1.8, -1.9]] }; },
    forge: function () { return { trade: 'smithing', at: [0.62, -1.75], yaw: 0, via: [[1.1, -0.8], [1.08, -2.3]] }; },
    workshop: function () { return { trade: 'woodworking', at: [-1.25, -1.95], yaw: PI / 2, via: [[-1.75, -0.8]] }; },
    loom: function (lv) { return lv >= 3 ? { trade: 'tailoring', at: [1.3, -1.6], yaw: 0, via: [[0.5, -0.8], [0.52, -2.1]] } : { x: -0.55, z: -1.3, yaw: PI + 0.12, seat: 0.5, via: [[-0.55, -0.85]] }; },
    still: function () { return { trade: 'alchemy', at: [0.45, -1.95], yaw: 0, via: [[-0.5, -0.8], [-0.5, -2.3]] }; },
    garden: function () { return { x: -0.24, z: -1.8, yaw: -PI / 2 - 0.5, trade: 'herbalism', via: [[-0.2, -0.8]] }; },
    kennel: function (lv, d) { return { x: 0.02, z: -1.28, yaw: 1.42, home: d.pet === 'hawk' ? 'hawk' : d.pet === 'bear' ? 'petup' : 'pet', via: [[-0.1, -0.7]] }; },
    library: function (lv) { return lv >= 4 ? { x: -1.35, z: -1.55, yaw: 0.85, seat: 0.545, book: true, via: [[-0.8, -1.0]] } : { x: -1.3, z: -1.55, yaw: 0.5, home: 'read', book: true, via: [[-1.3, -0.8]] }; },
    vault: function () { return { x: 1.62, z: -2.12, yaw: 0, home: 'count', via: [[1.0, -0.8], [1.02, -2.05]] }; },
    trophy: function () { return { x: -1.72, z: -1.15, yaw: 2.35, home: 'muse', via: [[-1.72, -0.7]] }; },
    shrine: function () { return { x: -0.72, z: -1.6, yaw: 2.75, home: 'pray', via: [[-0.72, -0.8]] }; }
  };
  function standOf(P, id, lv, d) {
    var s = lv && d.open ? STAND[id](lv, d) : { x: -1.55, z: -0.85, yaw: 0.9, home: 'plan' }, sm = STOOL[d.people] || 0, x = s.x, z = s.z, yaw = s.yaw, o = { clip: s.seat ? 'sit' : 'ease', trade: s.trade || (s.home ? 'home_' + s.home : null), tier: 6, book: !!s.book };
    if (s.at && P) { var w = P.workAt(s.trade, { x: s.at[0] * U, z: s.at[1] * U }, yaw); if (w) { x = w.x / U; z = w.z / U; o.lift = w.lift || 0; } else { x = s.at[0]; z = s.at[1] - 0.65; } }
    if (s.seat) { var b = sm ? 0.05 + sm * 0.4 : 0; x -= Math.sin(yaw) * b; z -= Math.cos(yaw) * b; o.seat = s.seat * U; o.foot = sm * U; o.stool = sm; }   // (short thighs sit further back, the feet on a stool)
    if (x == null) { x = 0; z = -1; }
    o.x = (X[id] + x) * U; o.z = z * U; o.yaw = yaw; o.via = (s.via || []).map(function (q) { return [(X[id] + q[0]) * U, q[1] * U]; }); return o;
  }
  var spots = {};
  IDS.forEach(function (id) { var x = X[id] * U; spots[id] = { cam: { x: x + 0.12, y: 0.92, z: 2.6, tx: x, ty: 0.56, tz: -0.75 }, fit: [4.5 * U, 2.62 * U], stand: standOf(null, id, 0, {}) }; });

  // the trades' own spots: the stand worked out for this hero's size, the camera round the hero and the work
  function workSpot(P, trade) {
    var A = WORK[trade], lt = A.late; if (lt && P && P.now.rooms[A.room] >= lt.lv) A = Object.assign({}, A, { at: lt.at }); var x0 = X[A.room], sz = P ? P.heroSize() : 1, s1 = Math.min(1, sz), w = P && !A.reach ? P.workAt(trade, { x: A.at[0] * U, z: A.at[1] * U }, A.yaw) : null, k = (A.reach || 0.35) * s1;
    var hx = w ? w.x / U : A.at[0] - Math.sin(A.yaw) * k / U, hz = w ? w.z / U : A.at[1] - Math.cos(A.yaw) * k / U, lift = w ? w.lift || 0 : 0;
    var top = Math.max(0.66, lift + 0.86 * sz * (A.low ? 0.72 : 1)) + (A.tall || 0), h = top * 1.22 + 0.08, tx = (x0 + (hx + A.at[0]) / 2 + A.look[0]) * U, ty = top * 0.5 + A.look[1], tz = (hz + A.at[1]) / 2 * U;
    return { room: A.room, point: { x: (x0 + A.at[0]) * U, y: A.low ? 0.5 : 0.68, z: A.at[1] * U }, cam: { x: tx + 0.3, y: ty + 0.58, z: tz + 2.95, tx: tx, ty: ty, tz: tz }, fit: [1.9, h],
      stand: { x: (x0 + hx) * U, z: hz * U, yaw: A.yaw, trade: trade, brisk: 1.6, lift: lift, via: A.via.map(function (q) { return [(x0 + q[0]) * U, q[1] * U]; }) } };
  }
  for (wt in WORK) spots['work:' + wt] = workSpot(null, wt);

  // what the hero has in their hands or under their feet: a basket, an open book, a footstool - there while they are at it
  function held(P) {
    var H = P.hero, T = P.T; if (!P.hold) { P.hold = {}; [['book', function (B) { B.openbook(0, 0, 0, 0.85, 0); }], ['basket', function (B) { B.basket(0, -0.1, 0, 0.17, 0.16, 'apple'); }], ['stool', function (B) { B.box('dark', 0.46, 0.05, 0.32, 0, 0.975, 0); [-1, 1].forEach(function (s) { B.box('dark', 0.04, 0.95, 0.26, s * 0.18, 0.475, 0); }); }]].forEach(function (q) { var B = J.maker(T, P.S, P.mats, 7); q[1](B); var g = P.add(B.done(), {}); g.visible = false; g.scale.setScalar(U); P.hold[q[0]] = g; }); }
    var sit = H && H.clip === 'sit', c = H ? Math.cos(H.rot) : 1, s = H ? Math.sin(H.rot) : 0, k = P.sz || 1, put = function (g, on, y, z, rx) { g.visible = !!on; if (on) { g.position.set(H.x + s * z, H.y + (H.lift || 0) + y, H.z + c * z); g.rotation.set(0, 0, 0); g.rotation.order = 'YXZ'; g.rotation.y = H.rot; g.rotation.x = rx || 0; } };
    put(P.hold.book, H && H.book && (sit || H.trade), sit ? (H.seat + 0.135 * k) : 0.55 * k * (k < 0.9 ? 0.92 : 1), sit ? 0.225 * k : 0.2 * k, sit ? 0.5 : 0.75); P.hold.book.scale.setScalar(U * (0.4 + 0.6 * k));
    put(P.hold.basket, H && H.trade === 'home_carry', 0.45 * k * (k < 0.9 ? 0.92 : 1), 0.2 * k, 0); P.hold.basket.scale.setScalar(U * (0.4 + 0.6 * k));
    put(P.hold.stool, sit && H.foot > 0.01, 0, 0.21 * Math.max(0.62, k), 0); if (sit && H.foot > 0.01) P.hold.stool.scale.set(U, H.foot, U);
  }
  window.AFKPlaces.add('house', {
    name: 'your house', first: 'hearth', order: IDS, workRoom: WORKROOM, spots: spots, home: true, stand: spots.hearth.stand, aisle: -0.35 * U, drift: 0.03, shadow: 3.0, still: true, look: LOOK, light: LIGHT,
    label: function (id, d) { return d && !d.open ? D.ROOMS[id].name + ' \u00b7 opens at level ' + d.openAt : D.ROOMS[id].name + ' ' + (d ? d.rooms[id] || 0 : 0) + ' / ' + D.ROOMS[id].max; },
    build: function* (K, P) { P.mats = yield* J.mats(K); P.pend++; P.h0 = true; yield* shell(K, P); },
    sync: function (P, d) { P.next = d; if (!d.open && !P.shut) P.shut = P.label('Opens at hero level ' + d.openAt, { x: 0, y: 1.5 * U, z: 0.1 * U }, 'big'); if (d.open && P.shut) { P.shut.remove(); P.shut = null; } },
    update: function (P, dt) {
      // (the shown room's furniture is asked for while the shell's surfaces are still being made)
      if (!P.mats) { if (P.next && !P.asked && window.AFKProps) { P.asked = true; var La = listOf(roomOf(P.focus), P.next), nm = []; for (var ka in La) if (La[ka].k === 'prop') nm.push(La[ka].a[0]); window.AFKProps.want(nm); } return; }
      if (!P.h) start(P);
      if (P.next) { apply(P, P.next); P.now = P.next; P.next = null; P.sz = null; }
      // (where they stand depends on their size: asked again when the hero's figure is there)
      if (P.now && P.sz !== P.heroSize()) { P.sz = P.heroSize(); IDS.forEach(function (id) { spots[id].stand = standOf(P, id, P.now.rooms[id] || 0, P.now); }); for (var tr in WORK) spots['work:' + tr] = workSpot(P, tr); }
      held(P);
      var h = P.h, q = h.q, t0 = performance.now(), here = roomOf(P.focus), fx = X[here], work = P.focus !== here;
      if (h.gens.length && !P.busy()) { var ge = h.gens[0]; try { for (var gr; performance.now() - t0 < 5;) { gr = ge.it.next(); if (gr.done) { h.gens.shift(); ge.done(gr.value); break; } } } catch (e) { h.gens.shift(); P.pend--; console.warn('house bench: ' + (e && e.stack || e)); } }
      // (the rest of the shell, a step a frame, once the worked room is all there)
      else if (P.later && !P.busy() && (h.hereIn || !work || P.t > 8)) { try { var tl = performance.now(); if (P.later.next().done) P.later = null; (h.lateMs || (h.lateMs = [])).push(Math.round(performance.now() - tl)); } catch (e) { P.later = null; console.warn('house shell: ' + (e && e.stack || e)); } }
      // (a level just built: its pieces come one after another, once the camera is there to see them)
      var near = P.cam && Math.abs(P.cam.tx - spots[P.focus].cam.tx) < 0.25; h.gap = (h.gap || 0) - dt;
      if (q.length && q.every(function (j) { return j.glint; })) { if (near && h.gap <= 0) { h.gap = h.step = Math.min(0.14, Math.max(0.02, h.gap < -0.5 || !h.step ? 1.6 / q.length : h.step)); try { build(P, q.shift()); } catch (e) { console.warn('house: ' + (e && e.stack || e)); } } }
      else if (q.length) { q.sort(function (a, b) { return Math.abs(X[a.id] - fx) - Math.abs(X[b.id] - fx); }); while (q.length && !P.busy() && performance.now() - t0 < 6) { var wait = work && P.t < 8 && !h.hereIn; if (wait) h.hereIn = hereIn(P); var n = q.findIndex(function (j2) { return !j2.glint && (!wait || j2.id === here); }); if (n < 0) break; var j = q.splice(n, 1)[0]; try { build(P, j); } catch (e) { console.warn('house ' + j.id + ' ' + j.key + ': ' + (e && e.stack || e)); } } }
      if (q.length) q.forEach(function (j) { h.rooms[j.id].still = 0; }); else if (!P.wait.length && !P.show.length && !(P.glints > 0)) bake(P, dt);
      if (P.h0 && !q.length) { P.h0 = false; P.pend--; }
      // rooms out of sight are not walked through
      if (P.cam) IDS.forEach(function (id) { var Rm = h.rooms[id], v = Math.abs(X[id] * U - P.cam.tx) < W * U * (work ? 1.35 : 1.9); if (Rm.g.visible === v && Rm.seen === v) return; Rm.g.visible = Rm.seen = v; Rm.g.matrixWorldAutoUpdate = v; if (v) Rm.g.updateMatrixWorld(true); for (var k in Rm.on) if (Rm.on[k].fig) Rm.on[k].fig.show = v; });
    },
    info: function (P) { var o = {}; if (P.h) IDS.forEach(function (id) { o[id] = { lv: P.h.rooms[id].lv, n: Object.keys(P.h.rooms[id].on).length }; }); return { rooms: o, queue: P.h ? P.h.q.length : -1, room: roomOf(P.focus), here: hereIn(P) }; }
  });
})();
