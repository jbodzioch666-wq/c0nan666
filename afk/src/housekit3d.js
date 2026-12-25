/* ==========================================================================
 * DEPTHCRAWL AFK - housekit3d.js  (the hero's house: how a room is written, and the one hand all rooms are built by)
 * ==========================================================================
 * The house is a row of big rooms, shown one at a time (house3d.js: which is shown, the way through the doors, the pieces in and out). A room is a file
 * of its own, house_<id>3d.js, that calls AFKHouse.room once; nothing else has to be touched.
 *
 *   AFKHouse.room('hearth', {
 *     wing: 'timber' | 'stone',                          its walls, frame and light
 *     size: { x0, x1, zb, h },                           its side walls, back wall, ceiling, in metres. x to the right, y up, +z toward us, the floor at 0;
 *                                                        the frame is the trade places' own (work3d's STATION at the origin), so a town place's pieces fit as they are
 *     step(lv) -> 1 plain | 2 good | 3 fine,             how the room itself is finished at a level
 *     shell(lv) -> { floor, dado, win: [[x, y, w, h]], posts: [x], skip: [[x0, x1]], light(x, z) -> k, left, right, land },      its walls at a level (0: not built):
 *                                                        floor rough | boards | parquet | cotto | cottofine | flags | slabs | chequer, dado null | boards | panel | tile | tilefine
 *                                                        (left out: the wing's own at that step), windows (middle and size), posts, where no dado goes, how light it is where,
 *                                                        the neighbours' ids behind the doors (left out: D.ROOM_IDS' order; null: no door), land: where in the country its windows look
 *     level(r, lv, d) {},                                level by level (lv >= 1) what stands in it, each piece under a key: r, below. d: ui.placeData('house') {rooms,
 *                                                        cls, people, gear, pet, coat, finds, rich, work (the trade worked there), node, tier, kind}
 *     light(lv) -> { hemi, key, rim, torch, sun },       optional; else LIGHT[wing][step]
 *     view: { at: [x, y, z], from: [x, y, z], w, h, narrow: { at, from, w, h } },     what the camera looks at, from which way, and how much round it must be seen
 *                                                        (metres; narrow: on a phone). May be a function(lv)
 *     stand(lv, d) -> { x, z, yaw, via, seat, book, desk (the height of the table before the seat: reads at it), home | trade + at },              what the hero does there (house3d.js HOME: warm, carry, rub, pet, read ...)
 *     work: { <trade>: { at: [x, z], yaw, via, view, look, tall, reach, low } },      where tool and work meet for a trade worked for real in it; the hero stands by
 *                                                        work3d's own reckoning. view as above; without: round the hero (look: moved, tall: more above)
 *     aisle: z,                                          the way they walk along
 *     tick(P, d) {},                                     each frame it is shown
 *     middle: x,                                         where the dust sheets lie and the hero stands while it is not built (left out: 0)
 *     glimpse(B) {}                                      what is seen of it through the neighbour's door: 1.6 m wide, about x 0, its back at z 0, toward +z
 *   })
 *
 * r, the list of a room's pieces. A key that is new is built (with dust and a glint when a level was raised), one that is gone is taken out: a level only names
 * what it adds; a piece that gets better takes another key ('table' -> 'table:fine').
 *   r.make(key, fn(B))                                    built by joinery3d.js (B); fn may be a generator: yield after what is dear
 *   r.prop(key, name, x, y, z, ry, { scale, none(B) })    a file of props3d.js; none: what stands in for it while it is missing
 *   r.lamp(key, x, y, z, col, k, dist, flicker)  r.glow(key, x, y, z, size, col, opacity)  r.flame(key, x, y, z, size)  r.stick(key, x, y, z, h)  a lit candle
 *   r.bracket(key, x, y, k)  r.hanging(key, x, y, z, k)   a lantern on the back wall, one from a beam, with its light
 *   r.shade(key, x, z, w, d)                              the soft shade under a thing on the floor
 *   r.obj(key, fn({ T, K, P }) -> Object3D)               anything of one's own, in metres; userData.tick(t, dt) is called while the room is shown
 *   r.air(key, fn(K))                                     K.drift / K.motes of scenery3d.js, in UNITS (metres x U)
 *   r.creature, r.art, r.boards, r.plants, r.bench, r.piece, r.furn     as house3d.js lister() has them
 *
 * The kit, AFKHouse.kit: LIGHT, STEP names, mats(K) (all surfaces of the house: the names below and joinery3d.js's), land (the view outside: one evening, one
 * country, each window its own part of it), cloth(d) -> [the faction's cloth, its trim], banner, carved, plank, wall.
 * Surfaces (B's names) beyond joinery3d.js's: beam bark brick mortar cut (dressed stone) joint slate soot cotto tile tileg tilef copper brass gold coal.
 * Only small pictures are used (wood, plaster, cloth, leather), so a cold page has the house as soon as a trade's place.
 * ========================================================================== */
(function () {
  'use strict';
  const J = window.AFKJoinery, CK = window.AFKCookery && window.AFKCookery.KITCHEN, WK = window.AFKWorkshops && window.AFKWorkshops.kit, D = window.AFK_DATA; if (!J || !CK || !WK) return;
  const PI = Math.PI, U = CK.U, { chip, like, half } = CK, { ramp, sm, bell, tex, hills } = WK, STEP = ['bare', 'plain', 'good', 'fine'], CANDLE = 0xffb060;
  const ROOMS = {}; let changed = null;

  // ---- the light: the last hour of the sun, warm from the windows and the fires; more of it with every finish
  const T0 = (k, h) => ({ hemi: [0xe4d0b4, 0x54381f, 0.44 * h], key: [0xffdcae, 0.66 * k], rim: [0xffb070, 1.0 * k], torch: 0.2, sun: 0.26 * k });
  const S0 = (k, h) => ({ hemi: [0xc8ccd8, 0x3c342c, 0.42 * h], key: [0xffdcb4, 0.56 * k], rim: [0xb4b8e0, 0.8 * k], torch: 0.18, sun: 0.26 * k });
  const LIGHT = { timber: [T0(0.42, 0.6), T0(0.72, 0.84), T0(0.95, 1), T0(1.06, 1.08)], stone: [S0(0.42, 0.6), S0(0.72, 0.84), S0(0.95, 1), S0(1.06, 1.08)] };

  // ---- the surfaces: one oak, one plaster, one stone for every room
  function* mats(K) {
    const names = ['oak', 'dark', 'pale', 'old', 'plaster', 'linen', 'red', 'green', 'blue', 'ochre', 'brown', 'violet', 'sacking', 'leather', 'hide', 'black', 'wine', 'moss', 'navy', 'clay', 'stoneware', 'glazed', 'paper', 'wax', 'bread', 'meat', 'fat', 'soil', 'earth', 'apple'];
    const M = yield* WK.surfaces(half(K), names, { oak: [0.74, 0.56, 0.4], dark: [0.36, 0.26, 0.19], old: [0.52, 0.43, 0.34], plaster: [0.86, 0.77, 0.62], linen: [0.8, 0.75, 0.65], blue: [0.1, 0.17, 0.35], green: [0.11, 0.23, 0.12], violet: [0.3, 0.14, 0.4], ochre: [0.72, 0.46, 0.13] });
    CK.stuffs(K, M); const T = K.T, L = (n, of, c, s, o) => like(M, T, n, of, c, s, o);
    L('boards', 'oak', [0.6, 0.45, 0.31]); L('ceil', 'beam', [0.3, 0.22, 0.16]); L('gold', 'steel', [0.86, 0.6, 0.24], null, { roughness: 0.36, envMapIntensity: 1.5 });
    L('stone', 'plaster', [0.4, 0.38, 0.35], [0.8, 0.8]); L('joint', 'plaster', [0.13, 0.12, 0.11], [0.8, 0.8]); L('flags', 'plaster', [0.33, 0.3, 0.27], [0.9, 0.9]); L('slate', 'plaster', [0.1, 0.11, 0.13], [0.9, 0.9], { roughness: 0.9 });
    yield; return M;
  }

  // ---- the land outside: fields and woods to the hills, a village by the river, the sun low; one picture, each window looks at its own part of it
  let LAND = null;
  function land(T) {
    if (LAND) return LAND;
    const t = tex(T, 1536, 256, (x, w, h) => {
      let g = x.createLinearGradient(0, 0, 0, h * 0.72); g.addColorStop(0, '#7f9cc0'); g.addColorStop(0.45, '#d8c6a6'); g.addColorStop(1, '#ffdf9c'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (const [cx, r] of [[430, 210], [1230, 190]]) { g = x.createRadialGradient(cx, h * 0.6, 4, cx, h * 0.6, r); g.addColorStop(0, 'rgba(255,248,214,0.95)'); g.addColorStop(0.2, 'rgba(255,226,150,0.6)'); g.addColorStop(1, 'rgba(255,200,110,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
      for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(255,' + (222 + i % 3 * 8) + ',190,0.16)'; x.beginPath(); x.ellipse((i * 131) % w, h * (0.1 + 0.3 * ((i * 37) % 10) / 10), 60 + (i * 29) % 70, 4 + i % 4 * 2, 0, 0, 7); x.fill(); }
      hills(x, w, h, [['#b0a898', 0.7, 0.16, 0.03], ['#93977a', 0.76, 0.12, 0.1]]);
      // the village: roofs and a tower, twice along the way
      for (const vx of [250, 1010]) { for (let i = 0; i < 9; i++) { const a = vx + i * 17 + (i % 3) * 5, b = h * (0.735 + 0.012 * (i % 3)), s = 9 + (i * 5) % 6; x.fillStyle = '#c9b088'; x.fillRect(a - s * 0.7, b, s * 1.4, 12); x.fillStyle = ['#8a5238', '#74503c', '#96603e'][i % 3]; x.beginPath(); x.moveTo(a - s, b + 1); x.lineTo(a, b - s * 0.8); x.lineTo(a + s, b + 1); x.fill(); } x.fillStyle = '#b8a07c'; x.fillRect(vx + 66, h * 0.62, 11, 32); x.fillStyle = '#6c4c3c'; x.beginPath(); x.moveTo(vx + 63, h * 0.62); x.lineTo(vx + 71.5, h * 0.53); x.lineTo(vx + 80, h * 0.62); x.fill(); }
      hills(x, w, h, [['#76854c', 0.83, 0.07, 0.35], ['#8f9450', 0.88, 0.04, 0.05]]);
      // woods and hedges: many small dabs a tree, dark below, the low sun on one side; drawn over the seam as well
      let q = 7; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, tree = (a, b, r) => { for (let k = 0; k < 46; k++) { const t = R() * 6.28, e = Math.sqrt(R()), px = a + Math.cos(t) * e * r, py = b - r * 0.95 + Math.sin(t) * e * r * 0.95, lt = 0.5 + 0.5 * (Math.cos(t) * e * 0.5 - Math.sin(t) * e * 0.8), n = R() * 0.3; x.fillStyle = 'rgb(' + ((52 + 74 * lt * (0.7 + n)) | 0) + ',' + ((62 + 58 * lt * (0.7 + n)) | 0) + ',' + ((34 + 18 * lt) | 0) + ')'; x.beginPath(); x.ellipse(px, py, r * (0.16 + 0.14 * R()), r * (0.12 + 0.1 * R()), 0, 0, 7); x.fill(); } };
      for (let i = 0; i < 26; i++) { const c = R() * w, b = h * (0.79 + 0.1 * R()), n = 2 + (R() * 7 | 0), r = 3.5 + (b / h - 0.79) * 60; for (let k = 0; k < n; k++) tree(c + (k - n / 2) * r * 1.25, b + R() * 2, r * (0.7 + 0.5 * R())); }
      hills(x, w, h, [['#5c7032', 0.96, 0.04, 0.3]]); for (let i = 0; i < 420; i++) { x.fillStyle = ['#d8c050', '#e8dcc0', '#b85a40', '#7c8c3c'][i % 4]; x.fillRect((i * 97) % w, h * (0.91 + 0.09 * ((i * 31) % 10) / 10), 2.4, 2.4); }
    });
    t.wrapS = T.RepeatWrapping; t.userData.keep = true; const m = new T.MeshBasicMaterial({ map: t, fog: false, color: 0xe2dcd2 }); m.userData.keep = true; return (LAND = m);
  }
  // a plane w x h of it, u0: where in the country it looks (0..1)
  function outside(T, w, h, u0) { const g = new T.PlaneGeometry(w, h), a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u0 + (a.getX(i) - 0.5) * w / 9, 0.02 + a.getY(i) * Math.min(0.96, h / 1.5)); const m = new T.Mesh(g, land(T)); m.name = 'house:land'; return m; }

  // ---- the faction's cloth
  const cloth = (d) => { const P = D.PEOPLES[d.people]; return P && P.faction === 'thorn' ? ['green', 'violet'] : ['blue', 'ochre']; };
  function banner(B, x, y, z, w, h, a, b) { B.curtain(x, y, z, w, h, a, { folds: 9, amp: 0.011, rod: 'dark' }); B.box(b, w, 0.045, 0.006, x, y - h + 0.03, z + 0.016); const s = Math.min(0.24, w * 0.45); B.box(b, s, s, 0.006, x, y - h * 0.4, z + 0.018, 0, 0, PI / 4); B.box(a, s * 0.6, s * 0.6, 0.007, x, y - h * 0.4, z + 0.021, 0, 0, PI / 4); }

  // ---- carpentry and masonry
  // a board of a floor, laid toward us from z0 to z1, in lengths so the light runs along it
  function plank(B, m, x, w, z0, z1, y, lk, zb, k) { for (let z = z0; z < z1 - 0.01;) { const l = Math.min(1.3, z1 - z), cz = z + l / 2, c = k * lk(x, cz) * ramp((cz - zb) / 1.2, 0.5); chip(B, m, w, l, x, y, cz, [c, c, c], { rx: -PI / 2, e: 0.004 }); z += l; } }
  function* floorOf(B, kind, C) {
    const { x0, x1, zb } = C, z1 = 3.6, lk = C.light; B.face(kind === 'flags' || kind === 'slabs' || kind === 'chequer' ? 'joint' : /^cotto/.test(kind) ? 'mortar' : 'beam', { to: '+y', a0: x0 - 0.3, a1: x1 + 0.3, b0: zb, b1: 6.5, at: -0.016, step: 1, ao: (x, y, z) => 0.5 * lk(x, z) }); let n = 0;
    if (/^cotto/.test(kind)) yield* CK.cotto(B, x0, x1, zb, z1, lk, kind === 'cottofine');
    else if (kind === 'rough' || kind === 'boards') {   // rough: wide and worn, gaps between; boards: planed and even
      const R = kind === 'rough'; for (let x = x0; x < x1;) { const w = R ? 0.24 + B.R() * 0.14 : 0.2, c = zb + 1.2 + B.R() * 3.4, k = R ? 0.7 + B.R() * 0.5 : 0.92 + B.R() * 0.24, m = R ? 'old' : 'boards', g = R ? 0.016 : 0.006; plank(B, m, x + w / 2, w - g, zb, c - 0.005, R ? (B.R() - 0.5) * 0.012 : 0, lk, zb, k); plank(B, m, x + w / 2, w - g, c + 0.005, z1, R ? (B.R() - 0.5) * 0.012 : 0, lk, zb, k * (0.9 + 0.2 * B.R())); x += w; if (++n % 9 === 0) yield; }
    } else if (kind === 'parquet') {   // squares of four boards, turned one against the next, a dark border along the walls
      const s = 0.62; for (let i = 0, x = x0; x < x1; x += s, i++) { for (let j = 0, z = zb; z < z1; z += s, j++) for (let q = 0; q < 4; q++) { const a = (q + 0.5) * s / 4, t = (i + j) % 2, cx = x + (t ? a : s / 2), cz = z + (t ? s / 2 : a), k = (0.86 + B.R() * 0.3) * lk(cx, cz) * ramp((cz - zb) / 1.2, 0.5), e = j === 0 || x === x0; chip(B, e ? 'dark' : t ? 'oak' : 'boards', s / 4 - 0.004, s - 0.004, cx, 0, cz, [k, k, k], { rx: -PI / 2, rz: t ? 0 : PI / 2, e: 0.003 }); } if (i % 4 === 3) yield; }
    } else {   // stone: uneven flags; dressed slabs; dark and light set cornerwise
      const f = kind === 'chequer' ? 0.5 : 0.62, q = kind === 'chequer', dz = q ? f * Math.SQRT1_2 : f; for (let i = 0, z = zb + dz / 2; z < z1; z += dz, i++) { for (let x = x0 - B.R() * (kind === 'flags' ? 0.4 : 0) + (q ? (i % 2) * dz : (i % 2) * f / 2); x < x1;) { const w = q ? f : kind === 'flags' ? 0.42 + B.R() * 0.5 : f, cx = q ? x : x + w / 2, k = (0.78 + B.R() * 0.36) * lk(cx, z) * ramp((z - zb) / 1.2, 0.5), u = B.R(); chip(B, q && i % 2 ? 'slate' : 'flags', w - 0.014, f - 0.014, cx, kind === 'flags' ? (B.R() - 0.5) * 0.012 : 0, z, [k, k * (0.97 + 0.04 * u), k * (0.94 + 0.08 * u)], { rx: -PI / 2, rz: q ? PI / 4 : 0, e: 0.01 }); x += q ? 2 * dz : w; } if (i % 3 === 2) yield; }
    }
  }
  const GREY = (B, k) => { const u = B.R(); k *= 0.8 + B.R() * 0.36; return [k, k * (0.97 + 0.05 * u), k * (0.92 + 0.1 * u)]; };
  // courses of stone from x0 to x1, y0 to y1, looking along +z at z; holes [[x0, x1, y0, y1]] left out
  function* wall(B, x0, x1, y0, y1, z, holes, ao, rough) {
    const h = (y1 - y0) / Math.round((y1 - y0) / (rough ? 0.22 : 0.28)); let n = 0; for (let y = y0 + h / 2; y < y1; y += h, n++) { let x = x0 - (rough ? B.R() * 0.3 : (n % 2) * 0.28); while (x < x1) { const w = rough ? 0.26 + B.R() * 0.34 : 0.56; let seg = [[Math.max(x0, x), Math.min(x1, x + w)]]; for (const q of holes) if (y > q[2] - h * 0.45 && y < q[3] + h * 0.45) seg = seg.flatMap(([a, b]) => [[a, Math.min(b, q[0])], [Math.max(a, q[1]), b]]); for (const [a, b] of seg) if (b - a > 0.04) chip(B, 'stone', b - a - 0.012, h - 0.012, (a + b) / 2, y, z + (rough ? B.R() * 0.03 : 0.012), GREY(B, ao((a + b) / 2, y)), { e: rough ? 0.02 : 0.01 }); x += w; } if (n % 4 === 3) yield; }
  }
  const lit = (C) => (x, y) => (0.4 + 0.6 * C.light(x, C.zb + 0.8)) * (1 - 0.34 * sm(C.h - 1.1, C.h, y)) * ramp(y / 0.5, 0.72);
  const holesOf = (C) => C.win.map(([x, y, w, h]) => [x - w / 2, x + w / 2, y - h / 2, y + h / 2]);
  function* backWall(B, C, step) {
    const { x0, x1, zb, h } = C, ao = lit(C), H = holesOf(C);
    if (C.wing === 'timber') { B.face('plaster', { to: '+z', a0: x0, a1: x1, b0: 0, b1: h, at: zb, holes: H, ao }); yield; if (step < 2) for (let x = x0; x < x1;) { const w = 0.3 + B.R() * 0.34; if (!C.skip.some(([a, b]) => x + w > a && x < b)) for (const j of [0, 1]) chip(B, 'stone', w - 0.014, 0.19, x + w / 2, 0.1 + j * 0.2, zb + 0.045 + B.R() * 0.02, GREY(B, ao(x, 0.3) * 0.9), { e: 0.018 }); x += w; } return; }
    B.face('joint', { to: '+z', a0: x0, a1: x1, b0: 0, b1: h, at: zb - 0.02, holes: H, ao: (x, y) => 0.6 * ao(x, y) }); yield* wall(B, x0, x1, 0, h, zb, H, ao, step < 2);
  }
  function* dadoOf(B, kind, C) {
    const { x0, x1, zb } = C, ao = lit(C), out = (x, w) => C.skip.some(([a, b]) => x + w > a && x < b); let n = 0;
    if (/^tile/.test(kind)) { B.face('mortar', { to: '+z', a0: x0, a1: x1, b0: 0, b1: 0.98, at: zb + 0.006, ao }); yield* CK.tiles(B, x0, x1, zb, C.skip, ao, kind === 'tilefine'); }
    else if (kind === 'boards') for (let x = x0; x < x1 - 0.02;) { const w = Math.min(x1 - x, 0.17 + B.R() * 0.07), k = (0.86 + B.R() * 0.28) * ao(x, 0.8); if (!out(x, w)) B.box('oak', w - 0.006, 0.97, 0.026, x + w / 2, 0.485, zb + 0.03, 0, 0, 0, { col: [k, k, k], ao: (px, py) => ramp((py + 0.5) / 0.4, 0.55) }); x += w; if (++n % 20 === 0) yield; }
    else if (kind === 'panel') for (let x = x0, w = 0.74; x < x1 - 0.1; x += w) { if (out(x, w)) continue; const k = 0.95 * ao(x + w / 2, 0.8), c = { col: [k, k, k] }, d = { col: [k * 0.8, k * 0.76, k * 0.72] }; B.box('dark', w, 0.97, 0.02, x + w / 2, 0.485, zb + 0.02, 0, 0, 0, c); B.box('oak', 0.09, 0.97, 0.034, x + 0.045, 0.485, zb + 0.04, 0, 0, 0, c); for (const [y, hh] of [[0.07, 0.14], [0.92, 0.1]]) B.box('oak', w - 0.09, hh, 0.034, x + w / 2 + 0.045, y, zb + 0.04, 0, 0, 0, c); B.box('oak', w - 0.24, 0.58, 0.022, x + w / 2 + 0.045, 0.5, zb + 0.036, 0, 0, 0, d); if (++n % 6 === 0) yield; }
    if (kind) { const fine = kind === 'panel' || kind === 'tilefine'; let a = x0; for (const [p, q] of C.skip.concat([[x1, x1]])) { if (p - a > 0.1) { B.box('oak', p - a, 0.07, 0.07, (a + p) / 2, 1.01, zb + 0.04); if (fine) { B.box('oak', p - a, 0.03, 0.1, (a + p) / 2, 1.055, zb + 0.05); B.box('gold', p - a, 0.012, 0.01, (a + p) / 2, 0.985, zb + 0.077); } } a = q; } }
  }
  // a post with its foot and cap turned, a band and a rose cut in it
  function carved(B, x, z, h, w) { const m = 'beam', f = w / 2; B.box(m, w, h, w * 0.8, x, h / 2, z); for (const [y, k] of [[0.06, 1.35], [0.15, 1.18], [h - 0.5, 1.18], [h - 0.42, 1.36]]) B.box('oak', w * k, 0.07, w * 0.8 * k, x, y, z, 0, 0, 0, { col: [0.6, 0.55, 0.5] }); for (const s of [-1, 1]) B.box('oak', 0.018, h - 1.1, 0.02, x + s * f * 0.55, h / 2 - 0.12, z + f * 0.8, 0, 0, 0, { col: [0.62, 0.56, 0.5] }); B.cyl('oak', w * 0.36, w * 0.36, 0.024, x, h * 0.62, z + f * 0.8 + 0.008, PI / 2, 0, 0, { col: [0.7, 0.62, 0.55] }); for (let i = 0; i < 6; i++) B.sph('oak', w * 0.105, x + Math.cos(i * 1.047) * w * 0.2, h * 0.62 + Math.sin(i * 1.047) * w * 0.2, z + f * 0.8 + 0.02, [1, 1, 0.5], { seg: 8, col: [0.8, 0.72, 0.62] }); B.sph('gold', w * 0.085, x, h * 0.62, z + f * 0.8 + 0.024, [1, 1, 0.6], { seg: 8 }); }
  function* frameOf(B, C, step) {
    const { x0, x1, zb, h, posts } = C, z = zb + 0.09, mid = posts.filter((x) => x > x0 + 0.4 && x < x1 - 0.4), L = x1 - x0, m = (x0 + x1) / 2, ends = [x0 + 0.1, x1 - 0.1];
    if (C.wing === 'timber') {
      for (const x of mid) if (step > 2) carved(B, x, z, h, 0.21); else B.box('beam', 0.2 + (step < 2 ? 0.03 * B.R() : 0), h, 0.16, x, h / 2, z, 0, 0, step < 2 ? (B.R() - 0.5) * 0.012 : 0); for (const x of ends) B.box('beam', 0.2, h, 0.16, x, h / 2, z);
      B.box('beam', L, 0.18, 0.16, m, h - 0.48, z);
    } else { for (let i = 0, n = Math.round(L / 0.7); i < n; i++) B.box('stone', L / n - 0.008, 0.16, 0.14, x0 + L * (i + 0.5) / n, h - 0.09, zb + 0.06); if (step > 1) for (const x of mid.concat(ends)) { for (let j = 0; j < 8; j++) B.box('stone', 0.3, (h - 0.5) / 8 - 0.006, 0.16, x, 0.2 + (h - 0.5) * (j + 0.5) / 8, z, 0, 0, 0, { col: GREY(B, 1) }); B.box('stone', 0.4, 0.2, 0.24, x, 0.1, z); B.box('stone', 0.4, 0.12, 0.26, x, h - 0.26, z); if (step > 2) { B.box('stone', 0.46, 0.06, 0.32, x, h - 0.17, z); B.box('gold', 0.31, 0.02, 0.01, x, h - 0.42, z + 0.085); } } }
    yield; for (const x of mid) { B.box('beam', 0.2, 0.22, 6.6, x, h - 0.26, zb + 3.3); if (C.wing === 'timber' || step > 2) B.box('beam', 0.11, 0.66, 0.11, x, h - 0.58, zb + 0.42, 0.8); if (step > 2) { B.box('oak', 0.23, 0.03, 6.4, x, h - 0.385, zb + 3.2, 0, 0, 0, { col: [0.6, 0.55, 0.5] }); } }
    for (let x = x0 + 0.4; x < x1; x += 0.72) if (!mid.some((q) => Math.abs(q - x) < 0.25)) B.box('beam', 0.09, 0.12, 6.4, x, h - 0.06, zb + 3.2);
    B.face('beam', { to: '-y', a0: x0, a1: x1, b0: zb, b1: 5, at: h, step: 1.5, ao: () => 0.5 });
  }
  // a window: plain a frame with one bar and its shutters thrown back; good glazed in small panes; fine tall, leaded, a carved head, the faction's cloth beside it
  function windowOf(B, C, [x, y, w, h], step, d) {
    const zb = C.zb, m = C.wing === 'stone' ? 'stone' : 'oak'; B.at(0, 0, zb + 4.2, 0, () => WK.windowFrame(B, x, y, w, h, m, step < 2 ? 2 : step < 3 ? 4 : 2, step === 2 ? 2 : 1));
    if (step < 2) { B.box('old', w, 0.05, 0.05, x, y, zb + 0.06); for (const s of [-1, 1]) B.at(x + s * (w / 2 + 0.13), 0, zb + 0.12, s * 0.16, () => { for (let i = 0; i < 4; i++) B.box('old', w / 8 - 0.008, h + 0.08, 0.026, s * (i + 0.5) * w / 8, y + (B.R() - 0.5) * 0.02, 0.04); for (const q of [-1, 1]) B.box('dark', w / 2 - 0.02, 0.07, 0.024, s * w / 4, y + q * h * 0.32, 0.064); B.box('iron', w / 2 - 0.05, 0.03, 0.008, s * w / 4, y - h * 0.32, 0.08); }); }
    if (step > 2) {
      const g = 0.17; for (const p of [-1, 1]) for (let i = -9; i < 10; i++) { const a = x + p * w / 4 + i * g, L = [[a, -1], [a, 1]]; for (const [q, s] of L) { let u0 = -h / 2, u1 = h / 2; const X = (v) => q + s * v * 0.62, l = x + (p < 0 ? -w / 2 : 0.03), r = x + (p < 0 ? -0.03 : w / 2), f = (e) => (e - q) / (s * 0.62), A = f(l), Z = f(r); u0 = Math.max(u0, Math.min(A, Z)); u1 = Math.min(u1, Math.max(A, Z)); if (u1 - u0 < 0.05) continue; const mx = X((u0 + u1) / 2), l2 = (u1 - u0) * Math.hypot(1, 0.62); B.box('iron', 0.009, l2, 0.012, mx, y + (u0 + u1) / 2, zb + 0.055, 0, 0, -s * Math.atan(0.62)); } }
      B.box(m, w + 0.44, 0.09, 0.24, x, y + h / 2 + 0.15, zb + 0.11); B.box('gold', w + 0.3, 0.014, 0.01, x, y + h / 2 + 0.09, zb + 0.165);
      const c = cloth(d); B.cyl('brass', 0.013, 0.013, w + 0.95, x, y + h / 2 + 0.09, zb + 0.3, 0, 0, PI / 2); for (const s of [-1, 1]) { B.sph('brass', 0.03, x + s * (w / 2 + 0.49), y + h / 2 + 0.09, zb + 0.3); B.curtain(x + s * (w / 2 + 0.27), y + h / 2 + 0.08, zb + 0.29, 0.36, h + 0.42, c[0], { tie: 0.62, folds: 34 }); B.box(c[1], 0.17, 0.04, 0.05, x + s * (w / 2 + 0.27), y - 0.2, zb + 0.32); }
    }
  }
  const lantern = (B, x, y, z, zb) => { B.cyl('iron', 0.012, 0.012, z - zb, x, y + 0.04, (z + zb) / 2, PI / 2); B.tube('iron', [[x, y - 0.2, zb + 0.13], [x, y - 0.06, zb + 0.2], [x, y + 0.03, z - 0.12]], 0.008, { n: 8 }); B.lantern(x, y, z); };
  // ---- a side wall with its doorway; behind it the next room, as far as one sees into it; to: its id, 'outside', or null (no door)
  const DOOR = 0.62, DW = 1.06, DH = 2.04;
  function* sideOf(B, C, s, to, step, d) {
    const { zb, h } = C, x = s < 0 ? C.x0 : C.x1, way = s < 0 ? '+x' : '-x', stone = C.wing === 'stone', a = zb + DOOR, b = a + DW, mz = (a + b) / 2, H = to ? [[a, b, 0, DH]] : [], k = 0.5 + 0.35 * C.light(x - s * 0.8, zb + 1.2), wm = stone ? 'stone' : 'plaster', ao = (px, y, z) => k * ramp(y / 0.5, 0.7) * (1 - 0.3 * sm(h - 1, h, y));
    B.face(wm, { to: way, a0: zb, a1: 5, b0: 0, b1: h, at: x, holes: H, ao });
    if (stone && step > 0) B.at(x, 0, 0, -s * PI / 2, () => { const f = (z) => s * z, L = s > 0 ? [zb, 1.6] : [-1.6, -zb]; for (const q of wall(B, L[0], L[1], 0, h, 0, to ? [[Math.min(f(a), f(b)), Math.max(f(a), f(b)), 0, DH]] : [], (px, y) => 1.15 * ao(0, y, 0), step < 2)); }); yield;
    const post = (z, w) => { if (stone) { for (let j = 0; j < 8; j++) B.box('stone', 0.2, 0.25, w + (j % 2) * 0.05, x - s * 0.02, 0.13 + j * 0.255, z, 0, 0, 0, { col: GREY(B, k * 1.3) }); } else B.box('beam', 0.18, DH + 0.1, w, x - s * 0.03, (DH + 0.1) / 2, z); };
    if (!stone) { B.box('beam', 0.16, 0.18, 9, x - s * 0.05, h - 0.48, zb + 4.5); for (const z of C.inward ? [b + 3.4] : [b + 1.7, b + 3.4]) B.box('beam', 0.16, h, 0.2, x - s * 0.05, h / 2, z); }
    if (step > 1 && !stone) { for (let z = zb + 0.16; z < 2; z += 0.21) if (!to || z < a - 0.18 || z > b + 0.18) B.box('oak', 0.03, 0.97, 0.2, x - s * 0.02, 0.485, z, 0, 0, 0, { col: [k * 1.2, k * 1.2, k * 1.2] }); for (const [p, q] of to ? [[zb, a - 0.1], [b + 0.1, 3]] : [[zb, 3]]) B.box('oak', 0.07, 0.07, q - p, x - s * 0.04, 1.01, (p + q) / 2); } yield;
    if (!to) return;
    for (const z of [a - 0.09, b + 0.09]) post(z, 0.17); B.box(stone ? 'stone' : 'beam', 0.22, 0.19, DW + 0.42, x - s * 0.04, DH + 0.1, mz); if (step > 2) { B.box('oak', 0.26, 0.05, DW + 0.52, x - s * 0.05, DH + 0.22, mz, 0, 0, 0, { col: [0.7, 0.64, 0.56] }); B.sph('gold', 0.035, x - s * 0.155, DH + 0.1, mz, [0.5, 1, 1]); for (const q of [-1, 1]) B.sph('gold', 0.02, x - s * 0.155, DH + 0.1, mz + q * 0.4, [0.5, 1, 1]); }
    B.box('cut', 0.5, 0.05, DW, x + s * 0.12, 0.005, mz, 0, 0, 0, { col: [k * 2, k * 2, k * 2] });
    // the door, folded back flat against this side's wall, toward us: boards on ledges, forged straps, a ring (`inward`: a yard's, opened into the house: its window is where the door would lie)
    B.at(C.inward ? x + s * 0.12 : x - s * 0.115, 0, C.inward ? b - 0.03 : b + 0.05, C.inward ? s * PI / 2 : 0, () => { const m = step < 2 ? 'old' : 'oak', n = 5; B.at(0, 0, 0, s * 0.03, () => { for (let i = 0; i < n; i++) B.box(m, 0.045, DH - 0.03, DW / n - 0.005, 0, DH / 2, (i + 0.5) * DW / n, 0, 0, 0, { col: [0.75, 0.72, 0.68] }); for (const y of [0.35, 1.65]) B.box('iron', 0.012, 0.05, DW * 0.82, -s * 0.03, y, DW * 0.43, 0, 0, 0, { col: [0.3, 0.28, 0.26] }); B.tor('iron', 0.05, 0.008, -s * 0.045, 1.02, DW * 0.86, 0, PI / 2); }); });
    if (step > 2) { const c = cloth(d); B.at(x - s * 0.16, 0, 0, -s * PI / 2, () => { B.curtain(-s * (a - 0.02), DH - 0.02, 0.02, 0.34, DH - 0.12, c[0], { tie: 0.6, folds: 30 }); }); }
    if (to === 'outside') { B.box('cut', 1.6, 0.14, 1.9, x + s * 1.0, -0.12, mz, 0, 0, 0, { col: [1.6, 1.5, 1.3] }); B.face('earth', { to: '+y', a0: Math.min(x, x + s * 6), a1: Math.max(x, x + s * 6), b0: zb - 4, b1: 3, at: -0.1, step: 2, ao: () => 3.4 }); for (let i = 0; i < 2; i++) B.box('beam', 0.14, 2.3, 0.14, x + s * 1.75, 1.05, a - 0.35 + i * 1.75); B.box('beam', 0.14, 0.14, 2.2, x + s * 1.75, 2.2, mz); B.barrel(x + s * 1.15, -0.1, a - 0.3, 0.2, 0.5, { open: 'dark' }); return; }
    // beyond: its floor, its back wall, the far end, a lantern on the wall and what the room shows of itself
    const N = ROOMS[to], st = (N && N.wing || (/library|vault|trophy|shrine|kennel/.test(to) ? 'stone' : 'timber')) === 'stone', X = [Math.min(x + s * 0.1, x + s * 3.4), Math.max(x + s * 0.1, x + s * 3.4)], zz = zb - 0.35, gl = (px, py) => 0.4 + 1.1 * bell(px, x + s * 0.7, 1.1) * bell(py, 1.5, 0.95);
    B.face(st ? 'stone' : 'plaster', { to: '+z', a0: X[0], a1: X[1], b0: 0, b1: h, at: zz, ao: gl, step: 0.2 }); B.face(st ? 'stone' : 'plaster', { to: way, a0: zz, a1: 2, b0: 0, b1: h, at: x + s * 3.4, ao: () => 0.5 }); B.face(st ? 'flags' : 'boards', { to: '+y', a0: X[0], a1: X[1], b0: zz, b1: 2, at: C.inward ? 0.02 : -0.004, step: 0.3, grain: 0, ao: (px, py, z) => 0.35 + 0.95 * bell(px, x + s * 0.7, 1.1) * bell(z, zz + 0.8, 1.2) }); B.face('beam', { to: '-y', a0: X[0], a1: X[1], b0: zz, b1: 2, at: h - 0.1, step: 1, ao: () => 0.35 });
    if (!st) { B.box('beam', 3.3, 0.16, 0.12, (X[0] + X[1]) / 2, h - 0.48, zz + 0.06); B.box('beam', 0.18, h, 0.14, x + s * 1.9, h / 2, zz + 0.06); } yield;
    lantern(B, x + s * 0.42, 2.0, zz + 0.34, zz); B.at(x + s * 0.92, 0, zz + 0.06, 0, () => { if (!seen(d, to)) { B.sheet(0, 0.4, 0.8, 0.95, 0.6, 0); B.box('old', 0.16, 1.9, 0.026, -0.55, 0.93, 0.12, -0.08, 0, 0.03); } else if (N && N.glimpse) N.glimpse(B); else glimpses(B, to); });
  }
  const seen = (d, to) => !D.ROOMS[to] || !!(d.open && d.rooms[to]);   // (the room behind the door is built)
  // what is seen of a room that says nothing itself
  function glimpses(B, id) {
    if (/larder/.test(id)) { B.rackcase(0, 0.05, 1.3, 1.9, 0.36, [0.12, 0.55, 0.98, 1.4], 'oak'); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) B.jar(-0.5 + i * 0.2, 0.13 + j * 0.43, 0.24, 0.06 + 0.015 * ((i + j) % 3), 0.17 + 0.03 * ((i * j) % 3), ['clay', 'stoneware', 'glazed'][(i + j) % 3], (i + j) % 2 ? 'cloth' : true); }
    else if (/library/.test(id)) { B.rackcase(0, 0.05, 1.3, 2.0, 0.34, [0.1, 0.55, 1.0, 1.45], 'dark'); for (let j = 0; j < 4; j++) B.books(-0.58, 0.12 + j * 0.45, 0.2, 1.16, 0.32, 0.2, 0.95); }
    else if (/forge/.test(id)) { B.box('brick', 1.2, 0.8, 0.6, 0, 0.4, 0.35); B.box('ember', 0.6, 0.04, 0.34, 0, 0.81, 0.38); B.box('stone', 0.9, 1.1, 0.5, 0, 1.9, 0.3); }
    else if (/garden|kennel/.test(id)) { for (let i = 0; i < 5; i++) B.herb(-0.6 + i * 0.3, 0, 0.3, 0.16, 0.5 + 0.2 * (i % 2), 22, [0.18, 0.28, 0.1]); B.barrel(0.5, 0, 0.7, 0.2, 0.5, { open: 'navy' }); }
    else { B.crate(0, 0, 0.36, 0.95, 0.5, 0.5, 0.04, 'dark'); for (const x of [-0.3, 0.3]) B.box('iron', 0.05, 0.52, 0.52, x, 0.25, 0.37); B.jar(-0.22, 0.51, 0.34, 0.07, 0.17, 'clay'); B.bookstack(0.2, 0.51, 0.34, 3, 0.8); }
  }

  // ---- the shell, piece by piece: a part whose finish does not change stays where it is
  function shell(r, C0, step, o, d) {
    const C = Object.assign({}, C0.size, { wing: C0.wing, win: [], posts: [], skip: [], light: () => 1 }, o), st = STEP[step], dk = o.dado === undefined ? (C.wing === 'timber' ? [null, null, 'boards', 'panel'][step] : null) : o.dado, fk = o.floor || (C.wing === 'timber' ? ['rough', 'rough', 'boards', 'parquet'] : ['flags', 'flags', 'slabs', 'chequer'])[step], wk = C.win.map((q) => q.join()).join('|'), S = { shell: true };
    r.make('shell:floor:' + fk, function* (B) { yield* floorOf(B, fk, C); }, S); r.make('shell:wall:' + (C.wing === 'timber' && step < 2 || C.wing === 'stone' ? st : 'good') + ':' + wk, function* (B) { yield* backWall(B, C, step); }, S);
    if (dk) r.make('shell:dado:' + dk, function* (B) { yield* dadoOf(B, dk, C); }, S); r.make('shell:frame:' + st, function* (B) { yield* frameOf(B, C, step); }, S);
    C.win.forEach((w, i) => { r.make('shell:window' + i + ':' + st + ':' + w.join(), (B) => windowOf(B, C, w, Math.max(1, step), d), S); r.obj('shell:land' + i + ':' + w.join(), ({ T }) => { const m = outside(T, w[2], w[3], (C.land || 0) + w[0] / 40); m.position.set(w[0], w[1], C.zb + 0.03); return m; }, S);
      if (step > 0) r.obj('shell:sun' + i + ':' + w.join(), ({ T }) => { const g = WK.sunbeam(T, w[0], w[1], w[2], w[3], [-0.72, -0.86, 1.35], 0xffcf8c, 0.34, 'house:sun'); g.position.z = C.zb + 4.2; return g; }, S); });
    [['left', -1], ['right', 1]].forEach(([n, s]) => { const to = C[n]; r.make('shell:' + n + ':' + st + ':' + (to || '') + (seen(d, to) ? '' : ':bare'), function* (B) { yield* sideOf(B, C, s, to, step, d); }, S); if (to === 'outside') r.obj('shell:land' + n, ({ T }) => { const m = outside(T, 7, 2.6, 0.1); m.position.set((s < 0 ? C.x0 : C.x1) + s * 2.6, 1.1, C.zb - 1.2); m.rotation.y = -s * 0.75; return m; }, S); });
  }

  window.AFKHouse = {
    ROOMS: ROOMS, room: function (id, def) { def.id = id; ROOMS[id] = def; if (changed) changed(id); }, onRoom: function (fn) { changed = fn; Object.keys(ROOMS).forEach(fn); },
    kit: { U, STEP, LIGHT, CANDLE, mats, land, outside, cloth, banner, carved, plank, wall, floorOf, sideOf, lantern, shell, GREY, bell, sm, ramp }
  };
})();
