/* ==========================================================================
 * DEPTHCRAWL AFK - house_library3d.js  (the hero's house: the library, and the enchanter's tower that opens off it; housekit3d.js says how a room is written)
 * ==========================================================================
 * The library, a level at a time; through the arch on its right one sees into the tower.
 *   1  a bare stone room with a fire: one old plank case half full, books on the floor, a small table and a candle under a shuttered window
 *   2  slabs underfoot, a carved case and a second beside it, the great desk under a glazed window, a rug
 *   3  a wall of books from end to end, boards to walk on, the globe, a map over the fire, a tall candle stand
 *   4  the arm chair by the fire (the hero sits and reads), parquet, a leaded window with the faction's cloth, the ladder, a second map
 *   5  a gallery over the cases with more books behind its rail, a taller window, a chandelier, the telescope
 * The tower is enchanting at home (work:enchanting): the chamber of sanctum3d.js in the house's stone, TX metres along in the same room, so nothing of one is in
 * the other's picture. Its things come with the library's levels: 2 the desk and a stand of candles, 3 the chart and the astrolabe, 4 a tall case, 5 the brass heavens.
 * Only what is asked for is built (WANT); the library stays in the picture until the tower is all there, then one fades into the other (turn), and the other way.
 * ========================================================================== */
(function () {
  'use strict';
  const H = window.AFKHouse, C = window.AFKCookery && window.AFKCookery.KITCHEN, S = window.AFKSanctum && window.AFKSanctum.CHAMBER; if (!H || !C || !S) return;
  const PI = Math.PI, KIT = H.kit, { U, sm, bell } = KIT, ZB = -4.2, HT = 3.7, CANDLE = KIT.CANDLE, WARM = 0xffa85c;
  const HX = 3.0, HZ = ZB + 0.05, HK = 0.8, AX = 5.45, AW = 1.5, AH = 2.34, SX = 1.0, WX = 0.5, TX = 30, A = { x: -3.2, w: 1.5, h: 2.34 };
  // the desk before the window, the chair behind it: the hero reads there, facing us (the way in is on the books' side: nothing may stand about x -0.85)
  const DZ = ZB + 1.45, SEAT = { x: 0.3, z: DZ - 0.7, h: 0.47 };
  function deskChair(B) {
    const { x, z, h } = SEAT, m = 'dark', c = z - 0.05; B.box(m, 0.46, 0.04, 0.44, x, h - 0.045, c); B.box('wine', 0.42, 0.035, 0.4, x, h - 0.012, c);
    for (const s of [-1, 1]) { B.box(m, 0.045, h - 0.06, 0.045, x + s * 0.2, (h - 0.06) / 2, c + 0.19); B.box(m, 0.045, 1.02, 0.045, x + s * 0.2, 0.51, c - 0.2); B.sph('brass', 0.022, x + s * 0.2, 1.035, c - 0.2); B.box(m, 0.03, 0.035, 0.36, x + s * 0.2, 0.17, c); }
    B.box(m, 0.38, 0.035, 0.03, x, 0.24, c + 0.19); for (const [y, t] of [[0.96, 0.09], [0.62, 0.05]]) B.box(m, 0.38, t, 0.028, x, y, c - 0.2); for (let i = -1; i < 2; i++) B.box(m, 0.05, 0.3, 0.018, x + i * 0.1, 0.78, c - 0.2);
  }
  const win = (lv) => lv < 2 ? [WX, 1.67, 0.9, 1.0] : lv < 4 ? [WX, 1.86, 1.15, 1.4] : lv < 5 ? [WX, 1.95, 1.3, 1.7] : [WX, 2.12, 1.5, 2.1];
  const light = (lv) => (x, z) => (lv < 2 ? 0.52 : 0.62) + 0.42 * bell(x, HX, 2.0) * bell(z, -2.4, 1.8) + 0.34 * bell(x, WX - 0.6, 1.5) * bell(z, -2.6, 1.6) + (lv > 2 ? 0.2 : 0) * bell(x, -2.8, 2.2) + 0.16 * bell(x, AX, 1.2);

  // ------------------------------------------------------------------ small things
  const YS = [0.1, 0.56, 1.0, 1.42, 1.8];
  function* bookcase(B, x, w, h, m, ys, odd) {   // (odd: which shelves hold something else than books)
    B.rackcase(x, ZB + 0.06, w, h, 0.36, ys, m); yield;
    for (let j = 0; j < ys.length; j++) { const y = ys[j] + 0.017, top = (j < ys.length - 1 ? ys[j + 1] : h) - y - 0.05, o = odd[j]; if (o === 'scrolls') { for (let i = 0; i < 11; i++) S.scroll(B, x - w / 2 + 0.14 + (i % 6) * (w - 0.28) / 6 + (i > 5 ? 0.09 : 0), y + 0.044 + (i > 5 ? 0.076 : 0), ZB + 0.24, 0.042, 0.28); } else if (o === 'part') { B.books(x - w / 2 + 0.04, y, ZB + 0.1, w * 0.55, Math.min(0.33, top), 0.24, 1); B.bookstack(x + w * 0.26, y, ZB + 0.24, 3, 0.85); } else B.books(x - w / 2 + 0.04, y, ZB + 0.1, w - 0.08, Math.min(0.34, top), 0.24, o || 0.98); yield; }
  }
  // a map on old skin: a coast, hills, woods, a river, the wind's rose
  function map(x, w, h, seed) {
    let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = '#c8b083'; x.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { x.fillStyle = 'rgba(' + (i % 2 ? '110,78,40' : '238,222,180') + ',0.05)'; x.beginPath(); x.arc(R() * w, R() * h, 4 + R() * 34, 0, 7); x.fill(); }
    const f = (a) => 1 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2) + 0.05 * Math.sin(a * 17) + 0.025 * Math.sin(a * 41 + 1), cx = w * 0.46, cy = h * 0.52, P = (a, k) => [cx + Math.cos(a) * w * 0.34 * f(a) * k, cy + Math.sin(a) * h * 0.34 * f(a) * k], ring = (k) => { x.beginPath(); for (let i = 0; i <= 200; i++) { const p = P(i / 200 * 2 * PI, k); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } };
    for (const [k, a] of [[1.12, 0.1], [1.08, 0.16], [1.04, 0.24]]) { ring(k); x.strokeStyle = 'rgba(52,84,96,' + a * 2 + ')'; x.lineWidth = 2; x.stroke(); } ring(1); x.fillStyle = 'rgba(214,190,134,0.9)'; x.fill(); x.strokeStyle = '#3e2a18'; x.lineWidth = 2.4; x.stroke();
    x.lineWidth = 1.4; for (let i = 0; i < 34; i++) { const a = 3.6 + R() * 1.5, p = P(a, 0.25 + R() * 0.55), z = 7 + R() * 7; x.strokeStyle = '#4a3420'; x.beginPath(); x.moveTo(p[0] - z, p[1] + z * 0.7); x.lineTo(p[0], p[1] - z * 0.6); x.lineTo(p[0] + z, p[1] + z * 0.7); x.stroke(); x.beginPath(); x.moveTo(p[0], p[1] - z * 0.6); x.lineTo(p[0] + z * 0.2, p[1] + z * 0.5); x.stroke(); }
    for (let i = 0; i < 90; i++) { const p = P(0.2 + R() * 1.7, 0.2 + R() * 0.62); x.fillStyle = 'rgba(74,84,40,0.75)'; x.beginPath(); x.arc(p[0], p[1], 3 + R() * 2, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(50,82,98,0.9)'; x.lineWidth = 2.6; x.beginPath(); let q = [cx - w * 0.1, cy - h * 0.12]; x.moveTo(q[0], q[1]); for (let i = 0; i < 9; i++) { q = [q[0] + w * 0.035, q[1] + h * (0.02 + 0.035 * Math.sin(i * 1.7))]; x.lineTo(q[0], q[1]); } x.stroke();
    for (let i = 0; i < 9; i++) { const p = P(R() * 6.28, 0.3 + R() * 0.55); x.fillStyle = '#7a2418'; x.fillRect(p[0] - 3, p[1] - 3, 6, 6); x.strokeStyle = '#3e2a18'; x.lineWidth = 1; for (let k = 0; k < 2; k++) { x.beginPath(); x.moveTo(p[0] + 7, p[1] + k * 5 - 3); x.lineTo(p[0] + 26 + 14 * R(), p[1] + k * 5 - 3); x.stroke(); } }
    const rx = w * 0.88, ry = h * 0.2, r = h * 0.12; for (let i = 0; i < 16; i++) { const a = i * PI / 8, l = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.7 : r * 0.4; x.fillStyle = i % 4 ? '#6a4a2c' : '#7a2418'; x.beginPath(); x.moveTo(rx + Math.cos(a) * l, ry + Math.sin(a) * l); x.lineTo(rx + Math.cos(a + 0.35) * r * 0.16, ry + Math.sin(a + 0.35) * r * 0.16); x.lineTo(rx + Math.cos(a - 0.35) * r * 0.16, ry + Math.sin(a - 0.35) * r * 0.16); x.fill(); }
    x.strokeStyle = '#5a3a20'; x.lineWidth = 2; x.strokeRect(9, 9, w - 18, h - 18); x.lineWidth = 1; x.strokeRect(14, 14, w - 28, h - 28);
  }
  const picture = (T, w, h, fn, x, y, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: S.tex(T, 640, Math.round(640 * h / w), fn), color: 0xb8aea0, roughness: 0.95 })); m.position.set(x, y, z); m.rotation.y = ry || 0; m.name = 'library:map'; return m; };
  // the world on a ball: seas the green of old varnish, lands of a warm brown
  function world(x, w, h) {
    x.fillStyle = '#5d7566'; x.fillRect(0, 0, w, h); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; x.strokeStyle = 'rgba(40,36,22,0.35)'; x.lineWidth = 1; for (let i = 0; i <= 12; i++) { x.beginPath(); x.moveTo(i * w / 12, 0); x.lineTo(i * w / 12, h); x.stroke(); if (i < 7) { x.beginPath(); x.moveTo(0, i * h / 6); x.lineTo(w, i * h / 6); x.stroke(); } }
    for (let k = 0; k < 9; k++) { const cx = R() * w, cy = h * (0.2 + 0.6 * R()), r = 24 + R() * 48, a0 = R() * 6; for (const d of [-w, 0, w]) { x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 2 * PI, q = r * (1 + 0.3 * Math.sin(a * 2 + a0) + 0.18 * Math.sin(a * 5 + a0 * 3) + 0.08 * Math.sin(a * 11 + k)); x.lineTo(cx + d + Math.cos(a) * q * 1.2, cy + Math.sin(a) * q * 0.8); } x.closePath(); x.fillStyle = ['#b08c54', '#a47e4c', '#b99a62'][k % 3]; x.fill(); x.strokeStyle = '#3a2814'; x.lineWidth = 1.6; x.stroke(); } }
    for (let i = 0; i < 200; i++) { x.fillStyle = 'rgba(60,40,16,0.05)'; x.beginPath(); x.arc(R() * w, R() * h, 4 + R() * 22, 0, 7); x.fill(); }
  }
  const PICS = {
    globe(B, x, z) {
      const y = 0.86; B.tor('oak', 0.31, 0.022, x, y, z, PI / 2, 0, 0, null, { seg: 44, sc: [1, 1, 1.3] }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6, c = Math.cos(a), s = Math.sin(a); B.lathe('oak', [[0.018, 0], [0.026, 0.05], [0.016, 0.1], [0.024, 0.3], [0.014, 0.42], [0.022, 0.62], [0.018, y - 0.02]], x + c * 0.29, 0, z + s * 0.29, 12); B.cyl('oak', 0.012, 0.012, 0.29, x + c * 0.145, 0.2, z + s * 0.145, 0, -a, PI / 2, { seg: 8 }); }
      B.sph('oak', 0.04, x, 0.2, z); B.lathe('brass', [[0.03, 0], [0.02, 0.03], [0.012, 0.35], [0.012, y - 0.52]], x, 0.23, z, 12); B.tilt(x, y, z, 0, 0.5, 0.4, () => { B.tor('brass', 0.272, 0.009, 0, 0, 0, 0, 0, 0, null, { seg: 48, sc: [1, 1, 0.7] }); for (const q of [-1, 1]) B.cyl('brass', 0.007, 0.007, 0.05, 0, q * 0.27, 0); });
    },
    ladder(B, x, h, z) { B.tilt(x, 0, z, -0.17, 0, 0, () => { for (const s of [-1, 1]) B.box('oak', 0.036, h, 0.06, s * 0.21, h / 2, 0); for (let y = 0.3; y < h - 0.1; y += 0.3) B.box('oak', 0.4, 0.028, 0.075, 0, y, 0.004); for (const s of [-1, 1]) B.tor('brass', 0.034, 0.008, s * 0.21, h - 0.02, -0.03, 0, PI / 2); }); },
    // a tube of brass on three legs of oak, turned to the window
    telescope(B, x, z) { const y = 1.18; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4, c = Math.cos(a), s = Math.sin(a); B.tube('oak', [[x + c * 0.03, y - 0.06, z + s * 0.03], [x + c * 0.36, 0.0, z + s * 0.36]], 0.017, { n: 2, seg: 8 }); } B.lathe('brass', [[0, 0], [0.05, 0], [0.05, 0.05], [0.02, 0.07], [0, 0.07]], x, y - 0.08, z, 18); B.tilt(x, y + 0.03, z, -1.05, 0.5, 0, () => { B.lathe('leather', [[0.045, -0.16], [0.047, 0.36]], 0, 0, 0, 24); B.lathe('brass', [[0.0, 0.6], [0.05, 0.6], [0.056, 0.58], [0.056, 0.52], [0.046, 0.5], [0.046, 0.34], [0.052, 0.33], [0.052, 0.36]].reverse(), 0, 0, 0, 24); B.lathe('brass', [[0, -0.42], [0.024, -0.42], [0.028, -0.4], [0.02, -0.38], [0.02, -0.3], [0.032, -0.29], [0.034, -0.16], [0.05, -0.15], [0.05, -0.12], [0.046, -0.1]], 0, 0, 0, 22); }); },
    armillary(B, x, y, z, k) { B.lathe('brass', [[0, 0], [0.07 * k, 0], [0.075 * k, 0.012], [0.015 * k, 0.03], [0.012 * k, 0.1 * k], [0, 0.1 * k]], x, y, z, 20); const c = y + 0.2 * k; for (const [a, b] of [[0, 0.3], [0.4, 1.4], [PI / 2 - 0.4, 0]]) B.tor('brass', 0.1 * k, 0.004, x, c, z, a, b, 0, null, { seg: 34 }); B.sph('gold', 0.02 * k, x, c, z); B.cyl('brass', 0.0025, 0.0025, 0.24 * k, x, c, z, 0, 0, 0.4, { seg: 6 }); },
    chandelier(B, r, x, y, z, R, n) { for (let i = 0; i < 3; i++) { const q = i * 2.094; B.tube('iron', [[x + Math.cos(q) * R * 0.98, y, z + Math.sin(q) * R * 0.98], [x, y + 0.62, z]], 0.007, { n: 1, seg: 6 }); } B.cyl('iron', 0.01, 0.01, HT - y - 0.6, x, (HT + y + 0.6) / 2, z); B.tor('brass', R, 0.02, x, y, z, PI / 2, 0, 0, null, { seg: 48 }); for (let i = 0; i < 4; i++) B.cyl('brass', 0.009, 0.009, 2 * R, x, y, z, PI / 2, i * PI / 4, 0); B.sph('brass', 0.05, x, y - 0.03, z); for (let i = 0; i < n; i++) { const q = i / n * 2 * PI, a = x + Math.cos(q) * R, b = z + Math.sin(q) * R; B.lathe('brass', [[0, 0], [0.045, 0.012], [0.05, 0.02], [0.016, 0.02], [0, 0.03]], a, y + 0.015, b, 14); B.cyl('wax', 0.013, 0.014, 0.1, a, y + 0.09, b); B.lick(a, y + 0.142, b, 1); } }
  };

  // ------------------------------------------------------------------ the way between the two, either side of it
  const round = (T, w, h, out, top) => { const s = new T.Shape(), o = new T.Path(), a = w / 2; s.moveTo(-a - out, 0); s.lineTo(-a - out, top); s.lineTo(a + out, top); s.lineTo(a + out, 0); s.lineTo(a, 0); s.lineTo(a, h - a); s.absarc(0, h - a, a, 0, PI, false); s.lineTo(-a, 0); s.closePath(); return s; };
  // dressed stones about it, standing a little proud, a keystone; gilt: a thin line of gold round the opening
  function archway(B, w, h, m, gilt, back) {
    const T = B.T, a = w / 2, y0 = h - a; B.geo(m, new T.ExtrudeGeometry(round(T, w, h, 0.45, h + 0.42), { depth: 0.28 + back, bevelEnabled: false, curveSegments: 20 }), 0, 0, -0.28, 0, 0, 0, null, { box: true, col: back < 0 ? [0.42, 0.42, 0.42] : [0.72, 0.72, 0.72] }); B.geo(m, new T.ExtrudeGeometry(round(T, w, h, 0.1, h + 0.1), { depth: 0.3, bevelEnabled: false, curveSegments: 20 }), 0, 0, -0.24, 0, 0, 0, null, { box: true, col: [0.8, 0.8, 0.8] });
    for (const s of [-1, 1]) for (let j = 0; j < 6; j++) { const q = y0 / 6, ww = 0.24 + (j % 2) * 0.07; B.box(m, ww, q - 0.008, 0.34, s * (a + ww / 2 - 0.02), (j + 0.5) * q, -0.09, 0, 0, 0, { col: KIT.GREY(B, 1.05) }); }
    const n = 11; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * PI, key = i === 5, r = a + 0.12 + (key ? 0.03 : 0); B.box(m, PI * (a + 0.12) / n - 0.008, 0.27 + (key ? 0.08 : 0), key ? 0.4 : 0.34, Math.cos(t) * r, y0 + Math.sin(t) * r, -0.09, 0, 0, t - PI / 2, { col: KIT.GREY(B, 1.05) }); }
    B.box(m, w + 0.1, 0.05, 0.5, 0, 0.0, -0.1, 0, 0, 0, { col: [1, 0.98, 0.95] }); if (gilt) { const P = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * PI; P.push([Math.cos(t) * (a + 0.02), y0 + Math.sin(t) * (a + 0.02), 0.085]); } B.tube('gold', P, 0.012, { n: 60, seg: 6 }); }
  }
  // from the library: a piece of the round room, its standing stone, candles before it
  function towerSeen(B) {
    const T = B.T, k = 1, c = -2.2, r = 2.5; B.face('flags', { to: '+y', a0: -2.6, a1: 2.6, b0: -4.8, b1: -0.05, at: -0.01, step: 0.4, ao: (x, y, z) => 0.3 + 0.7 * bell(x, 0, 1.0) * bell(z, -1.9, 1.0) });
    for (let j = 0; j < 12; j++) for (let i = -7; i <= 7; i++) { const a = (i + (j % 2) * 0.5) * 0.2, y = (j + 0.5) * 0.28, l = 0.24 + 0.8 * bell(a, 0.1, 0.5) * bell(y, 1.2, 1.0); B.box('stone', r * 0.2 - 0.014, 0.266, 0.12, Math.sin(a) * r, y, c - Math.cos(a) * r, 0, -a, 0, { col: KIT.GREY(B, l) }); }
    const s = new T.Shape(); [[-0.5, 0], [-0.47, 0.9], [-0.42, 1.6], [-0.3, 2.0], [-0.02, 2.14], [0.26, 2.02], [0.4, 1.55], [0.46, 0.8], [0.52, 0]].forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); B.geo('slate', new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3 }), 0.1, 0, -3.5, 0, -0.06, 0.02, null, { box: true, col: [2.2, 2.2, 2.3] });
    for (const [x, z, h] of [[-0.62, -2.9, 0.3], [-0.5, -2.75, 0.18], [0.72, -2.95, 0.24], [0.62, -2.72, 0.12]]) { B.lathe('wax', [[0.045, 0], [0.03, 0.02], [0.028, h], [0, h]], x, 0, z, 14); B.lick(x, h, z, 1.4); } B.bookstack(-0.95, 0, -2.5, 5, 1.1);
  }
  // from the tower: the library, its shelves in lamplight
  function librarySeen(B, lv) {   // (a list of small jobs, each done on its own)
    const J = [], zb = -3.4, gl = (x, y) => 0.45 + 1.0 * bell(x, -0.6, 1.6) * bell(y, 1.5, 1.2); J.push(() => { B.face(lv > 3 ? 'boards' : 'flags', { to: '+y', a0: -4.4, a1: 3.4, b0: zb, b1: -0.1, at: -0.006, step: 0.4, grain: 0, ao: (x, y, z) => 0.4 + 0.9 * bell(x, -0.6, 1.7) * bell(z, -2.0, 1.4) }); B.face('plaster', { to: '+z', a0: -4.4, a1: 3.4, b0: 0, b1: 3.3, at: zb, step: 0.3, ao: (x, y) => 0.6 * gl(x, y) }); B.face('plaster', { to: '+x', a0: zb, a1: 0, b0: 0, b1: 3.3, at: -4.4, ao: () => 0.35 }); });
    for (const k of [2, 3]) { const x = -3.2 + k * 1.36, it = bookcase(B, 0, 1.3, 2.3, lv < 3 ? 'oak' : 'dark', YS, k === 1 ? { 2: 'scrolls' } : k === 2 ? { 1: 'part' } : {}); for (let n = 0; n < 11; n++) J.push(() => B.at(x, 0, zb + 0.04 - ZB - 0.06, 0, () => it.next())); }
    J.push(() => { B.rug(-0.7, zb + 1.7, 2.4, 1.3, 0.1, 'red', 'brown', 'ochre'); KIT.lantern(B, 0.15, 2.52, zb + 0.72, zb); B.table(-1.5, zb + 1.25, 0.9, 0.55, 0.76, 'turned', 'dark'); B.bookstack(-1.7, 0.76, zb + 1.2, 4, 0.9); B.openbook(-1.32, 0.77, zb + 1.28, 0.9, 0.2); }); return J;
  }

  // ------------------------------------------------------------------ the tower
  // the house's stone in place of the town's cold one
  const TONE = { cut: [0.27, 0.252, 0.232], flag: [0.2, 0.186, 0.17], slate: [0.115, 0.118, 0.135], rock: [0.16, 0.162, 0.168], inlay: [0.5, 0.35, 0.16], brass: [0.66, 0.45, 0.18], gold: [0.86, 0.6, 0.24], copper: [0.6, 0.27, 0.14] };
  const near = (x, z) => 0.34 + 0.34 * bell(x, 1.7, 2.4) * bell(z, -0.6, 2.2) + 0.32 * bell(x, -0.9, 2.2) * bell(z, -3.2, 1.8) + 0.24 * bell(x, 3.8, 1.9) * bell(z, -3.0, 2.0) + 0.2 * bell(x, 6.0, 1.5) * bell(z, -2.2, 1.6);
  const LIGHT = { hemi: [0xa0a4c0, 0x2c2420, 0.27], key: [0xffd0a4, 0.32], rim: [0xa0ace8, 0.85], torch: 0.14, sun: 0.2 };
  const st = { P: null, g: null, tower: false, lib: false, held: null, go: null, sets: [], me: null, arms: null };
  const alive = () => { let r = st.g; while (r && r.parent) r = r.parent; return !!(r && r.isScene); };
  function stuffs(P, K) { if (P.sanctum) return P.sanctum; const M = S.stuffs(K, Object.assign({}, P.mats), TONE); for (const k in M) if (P.mats[k] !== M[k]) P.h.keep.add(M[k].m); return (P.sanctum = M); }
  // (a part of the tower in a group of its own inside the one the frame shows and hides: st.sets are seen only while the tower is)
  const set = (T, P) => { const v = new T.Group(), g = new T.Group(); v.position.x = TX; v.add(g); g.userData.P = P; g.visible = !!st.held && st.held !== 'library'; st.sets.push(g); return [v, g]; };
  const maker = (P, K, seed) => window.AFKJoinery.maker(K.T, K.S, stuffs(P, K), seed);
  const done = (B, g, name) => { const q = B.done(); q.traverse((m) => { if (m.isMesh) m.name = 'tower:' + name; }); g.add(q); };
  // what a level brings: fn*(B, F, g, K) with candles' flames gathered in F
  function part(r, key, seed, fn, o) { r.obj(key, function* ({ T, K, P }) { const [v, g] = set(T, P), B = maker(P, K, seed), F = []; const tick = yield* fn(B, F, g, K, P); yield; done(B, g, key.replace(/^tower:?/, '') || 'things'); if (F.length && st.me) g.add(S.sparks(T, st.me.u, F)); if (tick) v.userData.tick = tick; return v; }, o); }
  function tower(r, lv, d) {
    part(r, 'tower:walls:' + (lv > 3 ? 2 : 1), 611, function* (B) { yield* S.shell(B, { near, arch: A, cols: [-4.75, -1.62, 1.05, 3.55, 5.75, 7.5] }); yield* S.paving(B, { near }); S.by(B, A.x, 0, () => archway(B, A.w, A.h, 'cut', lv > 3, -0.06)); yield; for (const f of librarySeen(B, lv)) { S.by(B, A.x, 0, f); yield; } }, { cast: false });
    part(r, 'tower', 625, function* (B, F, g, K, P) {
      const T = K.T, root = new T.Group(), me = yield* S.heart(K, stuffs(P, K), root); me.off = TX; me.P = P; root.scale.setScalar(1); g.add(root); root.add(me.hand); st.me = me; root.traverse((m) => { if (m.isMesh && /^joinery/.test(m.name)) m.name = 'tower:piece'; }); yield;
      yield* S.stones(B); yield; yield* S.SHELVES.low(B); S.stand(B, F, 0.72, -2.35, 1.22, 5); yield; yield* S.small(B, F); B.bookstack(-1.95, 0, -2.9, 4, 1.05);
      S.by(B, -1.2, 0, () => KIT.lantern(B, 0, 2.3, 0.4, 0));
      const wn = S.wall(S.phiX(S.WIN.x), -0.035), nm = KIT.outside(T, 1.0, 2.0, 0.3); nm.position.set(wn.x, 1.85, wn.z); nm.rotation.y = wn.ry; g.add(nm); g.add(S.moonbeam(T, 0xffb060, 1.7)); yield;
      // (the essence loose in the air)
      const m = new T.Group(); m.scale.setScalar(1 / U); g.add(m); K.into(m, () => { const p = S.PL, o = { swayF: 0.5, col: 0xffffff, k: 1, add: true, tw: 2.2, twK: 0.6 }; me.motes = [K.drift(Object.assign({ n: 30, box: [(p[0] - 1.5) * U, 0.02, (p[1] - 1.4) * U, (p[0] + 1.5) * U, 1.02, (p[1] + 0.9) * U], vel: [0.004, 0.036, 0.002], sway: [0.05, 0.012, 0.05], size: 0.0085, alpha: 0.95, front: 0.8, ef: [0.12, 0.25, 0.12] }, o)),
        K.drift(Object.assign({ n: 9, box: [(p[0] - 0.4) * U, S.TOP * U, (p[1] - 0.2) * U, (p[0] + 0.4) * U, 1.5 * U, (p[1] + 0.2) * U], vel: [0.002, 0.05, 0], sway: [0.03, 0.01, 0.03], size: 0.007, alpha: 1, front: 1, ef: [0.15, 0.3, 0.15] }, o))].filter(Boolean); K.motes({ n: K.n(34), x0: 1.2, x1: 2.0, z0: -1.9, z1: -0.7, y0: 0.1, y1: 1.1, col: 0xffd8a0, size: 0.006 }); });
    });
    r.prop('tower:lectern', 'rl_lectern', TX - 1.35, 0, -1.8, 0.75);
    const X = (x) => TX + x, lw = S.wall(S.phiX(-1.2), 0.4), wn = S.wall(S.phiX(S.WIN.x), 0.3), aw = S.wall(S.phiX(A.x), -1.6);
    for (const q of [[S.PL[0], S.PL[1], 1.05, 0.75], [S.ST[0], S.ST[1], 1.25, 0.66], [0.72, -2.35, 0.45, 0.45], [-0.55, -3.9, 2.3, 0.7], [-1.35, -1.8, 0.65, 0.65]]) r.shade('tower:s' + q[0], X(q[0]), q[1], q[2], q[3]);
    [[0.72, 1.36, -2.3, 2.0, 0.3], [S.ST[0] + 0.68, 0.22, S.ST[1] + 0.45, 1.1, 0.26], [S.ST[0] - 0.68, 0.24, S.ST[1] + 0.45, 1.1, 0.26], [lw.x, 2.13, lw.z + 0.05, 0.6, 0.55], [aw.x, 2.1, aw.z, 1.6, 0.3], [wn.x, 1.95, wn.z, 2.4, 0.14]].forEach((g, i) => r.glow('tower:g' + i, X(g[0]), g[1], g[2], g[3], i > 4 ? 0xffd090 : 0xff9a48, g[4]));
    r.lamp('tower:stand', X(0.5), 1.7, -1.95, WARM, 2.3, 9, 0.06); r.lamp('tower:ring', X(S.PL[0]), 1.25, S.PL[1] - 0.45, 0xffffff, 0.5, 5.4, 0); r.lamp('tower:arch', X(aw.x - 0.2), 2.0, aw.z, 0xffb060, 2.0, 7, 0.05);
    if (lv < 2) { r.lamp('tower:day', X(wn.x - 0.5), 1.75, wn.z + 0.8, 0xffcf90, 1.5, 7, 0); return; }
    part(r, 'tower:2', 639, function* (B, F) { S.stand(B, F, 5.05, -1.9, 1.3, 5); yield; yield* S.SHELVES.stacks(B); }); r.lamp('tower:stand2', X(4.85), 1.6, -1.6, WARM, 1.9, 8, 0.06); r.glow('tower:g7', X(5.05), 1.44, -1.85, 2.0, 0xff9a48, 0.3); r.shade('tower:s7', X(5.05), -1.9, 0.45, 0.45);
    const q = S.wall(S.phiX(6.35), 0.95); r.prop('tower:desk', 'reading_desk', X(q.x), 0, q.z, q.ry); r.shade('tower:s8', X(q.x), q.z, 1.55, 0.9);
    if (lv < 3) return;
    part(r, 'tower:3', 653, function* (B, F, g, K) { yield* S.SHELVES.rods(B); yield* S.SHELVES.astrolabe(B); g.add(S.chartOf(K.T)); });
    if (lv < 4) return;
    const c = S.wall(S.phiX(6.2), 0.06); r.prop('tower:case', 'bookcase_full', X(S.wall(S.phiX(5.62), 0.06).x + 0.62), 0, c.z, c.ry);
    if (lv < 5) return;
    const [ca, cb] = KIT.cloth(d); part(r, 'tower:5', 667, function* (B, F, g, K, P) { yield* S.orrery(B); S.by(B, 5.22, 0.17, () => KIT.banner(B, 0, 2.5, 0.02, 0.6, 1.3, ca, cb)); const M = stuffs(P, K), arms = S.armsOf(K, M, g); arms.forEach((a) => a.traverse((m) => { if (m.isMesh) m.name = 'tower:arm'; })); return (t) => { if (g.visible) S.spin(arms, t); }; }); r.shade('tower:s9', X(S.OR[0]), S.OR[1], 0.95, 0.95);
  }

  // ------------------------------------------------------------------ from one to the other
  // what is there: every piece of it made (its last ones may still wait for a first drawing)
  function there(P, Rm, tw) { let n = 0; for (const k in Rm.on) if (/^tower/.test(k) === tw) { n++; const on = Rm.on[k]; if (on.wait || on.making || on.holds && !(on.o && on.o.children.length)) return false; } return n > (tw ? 5 : 3); }
  function turn(P, d, Rm) {
    if (st.P !== P || st.g !== Rm.g) { if (st.me && st.me.P !== P) st.me = null; st.P = P; st.g = Rm.g; st.held = null; st.go = null; }
    const isT = (f) => f === 'work:enchanting', G = st.go;
    if (P.h.go || !st.held) { st.held = P.spot; st.go = null; }
    else if (G) {
      if (G.st === 'list') { let n = 0; while (G.list.length && n < 60000) { const m = G.list.shift(); m.visible = true; n += m.geometry && m.geometry.attributes.position ? m.geometry.attributes.position.count : 0; } if (!G.list.length && ++G.rest > 2) G.st = 'fade'; }
      else if (G.st === 'fade') { G.t += G.dt = Math.min(0.05, P.t - G.at); const b = Math.min(1, G.t / 0.42), c = 1 - b; P.fade(b >= 1 ? 0 : c * c * (3 - 2 * c), 1 + 0.04 * (1 - c * c), G.dir); if (b >= 1) st.go = null; } G.at = P.t;
    } else if (P.spot !== st.held) {
      const want = P.spot, tw = isT(want);
      if (isT(st.held) !== tw) { st.t0 = st.t0 || performance.now(); if (there(P, Rm, tw) || performance.now() - st.t0 > 8000) { st.t0 = 0; const N = st.go = { st: 'snap', dir: tw ? 1 : -1, t: 0, at: P.t, rest: 0, list: [] };
        P.snap(() => { st.held = want; P.spot = want; P.cut(null); N.st = 'list'; if (tw && !Rm.towerDrawn) { Rm.towerDrawn = true; st.sets.forEach((g) => g.traverse((m) => { if (m.isMesh && m.visible) { m.visible = false; N.list.push(m); } })); } st.sets.forEach((g) => { g.visible = tw; }); }); } }
      else st.held = want;
    } else st.t0 = 0;
    P.spot = st.held; const tw = isT(st.held), base = KIT.LIGHT.stone[lib.step(Rm.lv) || 0]; P.light = tw ? LIGHT : base; st.sets = st.sets.filter((g) => g.userData.P === P); st.sets.forEach((g) => { g.visible = tw; });
    if (tw && st.me) { const l = window.AFKSanctum.home(st.me, d.tier, d.slot, P.t, P.t - (st.at || P.t)), o = Rm.on['tower:ring:lamp:0.5']; if (l && o && o.lamp) { o.lamp.col = l.col; o.lamp.k = l.k; } } st.at = P.t;
  }

  // ------------------------------------------------------------------ the library
  const lib = {
    wing: 'stone', size: { x0: -5.2, x1: 7.0, zb: ZB, h: HT }, middle: 1.4, aisle: -1.0,
    step: (lv) => [0, 1, 2, 2, 3, 3][lv],
    shell: (lv) => ({ floor: ['flags', 'flags', 'slabs', 'boards', 'parquet', 'parquet'][lv], win: [win(lv)], posts: [-0.62, 4.16], light: light(lv) }),
    // the frame's shell; the back wall has the way into the tower as well
    walls(r, lv, d, step) {
      const twr = lv > 0 && d.work === 'enchanting'; if (!alive()) { st.tower = st.lib = false; } if (twr) st.tower = true; else st.lib = true; if (!st.lib) return;
      r.shell(step); for (const k in r.L) if (/^shell:wall/.test(k)) delete r.L[k]; const W = r.C, S1 = { shell: true };
      r.make('shell:wall:' + (step < 2 ? 1 : 2) + (lv > 3 ? 'gilt' : '') + (lv ? '' : 'shut') + ':' + W.win[0].join(), function* (B) {
        const { x0, x1 } = W, ao = (x, y) => (0.4 + 0.6 * W.light(x, ZB + 0.8)) * (1 - 0.34 * sm(HT - 1.1, HT, y)) * KIT.ramp(y / 0.5, 0.72), q = W.win[0], Q = [[q[0] - q[2] / 2, q[0] + q[2] / 2, q[1] - q[3] / 2, q[1] + q[3] / 2], [AX - AW / 2 - 0.06, AX + AW / 2 + 0.06, 0, AH + 0.06]];
        B.face('joint', { to: '+z', a0: x0, a1: x1, b0: 0, b1: HT, at: ZB - 0.02, holes: Q, ao: (x, y) => 0.6 * ao(x, y) }); yield* KIT.wall(B, x0, x1, 0, HT, ZB, Q, ao, step < 2);
        B.at(AX, 0, ZB, 0, () => { archway(B, AW, AH, 'stone', lv > 3, 0.035); if (lv) B.at(SX, 0, 0, 0, () => towerSeen(B)); else { B.box('soot', 2, 2.6, 0.02, 0, 1.3, -0.3); for (let i = 0; i < 4; i++) B.box('old', AW + 0.5, 0.19, 0.03, 0, 0.35 + i * 0.52, 0.12, 0, 0, (i % 2 ? 1 : -1) * 0.04); } });
      }, S1);
      if (lv) r.obj('shell:marks', ({ T }) => { const t = S.tex(T, 256, 524, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); S.stoneCuts(x, w, h); const D = x.getImageData(0, 0, w, h), a = D.data; for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = Math.min(255, a[i] * 0.75 + a[i + 1] * 1.3); x.globalCompositeOperation = 'source-over'; x.putImageData(D, 0, 0); }), m = new T.Mesh(new T.PlaneGeometry(0.72, 1.48), new T.MeshBasicMaterial({ map: t, color: 0x24405e, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(AX + SX + 0.09, 1.12, ZB - 3.22); m.rotation.y = -0.06; m.name = 'library:marks'; const g = new T.Group(); g.add(m); g.userData.tick = (q) => { m.material.color.setHex(st.me && st.me.tint ? st.me.tint.getHex() : 0x7fb0f0).multiplyScalar(0.36 + 0.06 * Math.sin(q * 0.9)); }; return g; }, S1);
    },
    level(r, lv, d) {
      if (st.tower) tower(r, lv, d); if (!st.lib) return;
      // ---- the fire, the lamp at the arch
      const big = lv > 1 ? 0.82 : 0.68, fz = HZ + 0.42 * HK;
      r.prop('hearth', 'hearth_stone', HX, 0, HZ, 0, { scale: HK }); r.shade('hearth', HX, HZ + 0.55, 1.9, 1.3);
      r.make('fire', (B) => { for (const s of [-1, 1]) { B.box('iron', 0.026, 0.026, 0.42, HX + s * 0.22, 0.17, fz); B.cyl('iron', 0.011, 0.015, 0.28, HX + s * 0.22, 0.2, fz + 0.2); B.sph('brass', 0.024, HX + s * 0.22, 0.36, fz + 0.2); } for (const [y, z, a, l] of [[0.22, -0.06, 0.1, 0.6], [0.215, 0.07, -0.08, 0.56], [0.29, 0, 0.3, 0.5]]) B.cyl('bark', 0.043, 0.047, l, HX, y, fz + z, PI / 2, a, PI / 2, { seg: 9 }); C.coals(B, HX, 0.08, fz, 0.32, 0.18, 80, 0.72); });
      r.obj('flames:' + big, ({ T }) => { const f = C.flames(T, [[HX - 0.13, 0.13, fz, 0.42 * big, 0.5 * big], [HX + 0.13, 0.13, fz + 0.05, 0.38 * big, 0.44 * big], [HX, 0.16, fz - 0.06, 0.54 * big, 0.58 * big]], 'library:flames'); f.userData.tick = (t) => { f.material.uniforms.uT.value = t; }; return f; });
      r.glow('fire', HX, 0.36, fz + 0.35, 2.0 * big, 0xff7a28, 0.42); r.lamp('fire', HX, 0.7, fz + 1.1, 0xff8a40, 3.1 * big, 8, 0.13); r.lamp('day', WX - 0.2, 1.9, ZB + 1.3, 0xffd8a0, [0, 1.1, 1.5, 1.6, 1.7, 1.9][lv], 8, 0);
      r.glow('tower', AX + SX, 1.1, ZB - 2.7, 2.6, 0x86b0ff, 0.2); r.glow('towerc', AX + SX, 0.25, ZB - 2.7, 1.5, 0xff9a48, 0.35);
      if (lv < 5) r.bracket('lamp', -0.62, 2.15, ZB + (lv > 1 ? 0.1 : 0), lv < 3 ? 1.9 : 1.5);
      if (lv === 1) {
        r.make('case1', function* (B) { yield* bookcase(B, -2.2, 1.3, 1.9, 'old', [0.1, 0.6, 1.08, 1.5], { 0: 0.5, 1: 'part', 2: 0.8, 3: 0.35 }); }); r.shade('case1', -2.2, ZB + 0.3, 1.45, 0.6);
        r.make('table1', (B) => { B.table(SEAT.x, DZ, 1.1, 0.62, 0.76, 'trestle', 'old'); B.bookstack(SEAT.x - 0.4, 0.76, DZ + 0.06, 3, 0.9); B.lathe('black', [[0, 0], [0.03, 0], [0.032, 0.03], [0.012, 0.045], [0.014, 0.055], [0, 0.05]], SEAT.x + 0.32, 0.76, DZ + 0.02, 16); B.tube('linen', [[SEAT.x + 0.32, 0.8, DZ + 0.02], [SEAT.x + 0.36, 0.9, DZ], [SEAT.x + 0.43, 0.99, DZ - 0.02]], 0.004, { n: 8, seg: 5 }); B.stool(SEAT.x, SEAT.z - 0.04, SEAT.h, 'old'); }); r.stick('c1', SEAT.x + 0.44, 0.76, DZ + 0.12, 0.13, 'dish'); r.shade('table1', SEAT.x, DZ, 1.2, 0.75); r.shade('stool1', SEAT.x, SEAT.z - 0.04, 0.42, 0.42);
        r.make('floor1', (B) => { B.bookstack(-1.2, 0, ZB + 0.5, 7, 1.1); B.bookstack(-0.86, 0, ZB + 0.62, 4, 1.05); B.bookstack(-3.35, 0, ZB + 0.6, 5, 1.1); B.crate(-3.95, 0, ZB + 0.5, 0.75, 0.42, 0.5, 0.1, 'old', false); for (let i = 0; i < 7; i++) B.tilt(-4.15 + (i % 4) * 0.13, 0.42, ZB + 0.42 + (i > 3 ? 0.15 : 0), 0.25 * B.R(), 0, 0.3 * (B.R() - 0.5), () => { B.cyl('paper', 0.034, 0.034, 0.5, 0, 0, 0); }); B.basket(4.28, 0, ZB + 0.55, 0.23, 0.24); for (let i = 0; i < 6; i++) B.cyl('bark', 0.04, 0.045, 0.42, 4.2 + (i % 3) * 0.09, 0.3, ZB + 0.5 + (i > 2 ? 0.11 : 0), 0.3, 0, 0.2 * (B.R() - 0.5), { seg: 8 }); }); r.shade('f1', -1.1, ZB + 0.55, 0.8, 0.5); r.shade('f2', -3.8, ZB + 0.52, 1.2, 0.6); r.shade('f3', 4.28, ZB + 0.55, 0.55, 0.55);
        return;
      }
      // ---- 2: a room to work in
      r.prop('desk', 'reading_desk', SEAT.x - 0.1, 0, DZ, PI, { none: (B) => { B.table(0, 0, 1.45, 0.72, 0.78, 'turned', 'dark'); B.openbook(0.38, 0.785, 0.02, 1, -0.2); B.bookstack(0.58, 0.78, -0.2, 3, 0.9); B.candle(-0.4, 0.78, -0.02, 0.15, 'stick'); } }); r.shade('desk', SEAT.x - 0.1, DZ, 1.6, 0.95); r.candle('dc', SEAT.x + 0.303, 1.14, DZ + 0.02, 0.17); r.make('deskchair', deskChair); r.shade('deskchair', SEAT.x, SEAT.z - 0.06, 0.6, 0.55);
      r.make('mantel', (B) => { const y = 1.31 * HK, z = HZ + 0.84 * HK; B.bookstack(HX + 0.38, y, z, 3, 0.62); B.jar(HX - 0.12, y, z, 0.05, 0.14, 'glazed'); if (lv < 4) B.bottle(HX + 0.08, y, z, 0.03, 0.17, 'clay'); }); r.stick('mc1', HX - 0.62, 1.31 * HK, HZ + 0.84 * HK, 0.1); r.stick('mc2', HX + 0.66, 1.31 * HK, HZ + 0.84 * HK, 0.13);
      r.make('logs', (B) => { B.basket(HX - 1.12, 0, HZ + 0.5, 0.22, 0.24); for (let i = 0; i < 6; i++) B.cyl('bark', 0.036, 0.04, 0.4, HX - 1.2 + (i % 3) * 0.085, 0.28, HZ + 0.45 + (i > 2 ? 0.1 : 0), 0.3, 0, 0.25 * (B.R() - 0.5), { seg: 8 }); B.tilt(HX + 0.98, 0, HZ + 0.62, -0.16, 0, 0.05, () => { for (const x of [-0.045, 0.045]) { B.cyl('iron', 0.006, 0.007, 0.72, x, 0.38, 0); B.sph('brass', 0.016, x, 0.75, 0); } }); }); r.shade('logs', HX - 1.12, HZ + 0.5, 0.5, 0.5);
      r.air('motes', (K) => K.motes({ n: K.n(40), x0: -0.6, x1: 1.6, z0: -1.9, z1: -0.5, y0: 0.1, y1: 1.1, col: 0xffecc0, size: 0.006 }));
      if (lv === 2) {
        r.prop('case2', 'bookcase_full', -1.66, 0, ZB + 0.06, 0, { none: (B) => B.rackcase(0, 0, 1.34, 2.19, 0.4, YS, 'dark') }); r.shade('case2', -1.66, ZB + 0.3, 1.5, 0.65); r.make('case2b', function* (B) { yield* bookcase(B, -3.1, 1.3, 2.1, 'oak', YS, { 1: 'scrolls', 3: 'part', 4: 0.5 }); }); r.shade('case2b', -3.1, ZB + 0.3, 1.45, 0.6);
        r.make('rug2', (B) => B.rug(HX - 0.55, -2.0, 2.0, 1.15, 0.05, 'red', 'brown', 'ochre')); r.make('floor2', (B) => { B.bookstack(-4.1, 0, ZB + 0.5, 6, 1.1); B.bookstack(4.3, 0, ZB + 0.5, 5, 1.1); B.stool(-1.4, ZB + 1.15, 0.45, 'dark'); B.bookstack(-1.4, 0.45, ZB + 1.15, 2, 0.8); }); r.shade('f4', 4.3, ZB + 0.5, 0.5, 0.5); r.shade('f5', -1.4, ZB + 1.15, 0.42, 0.42); return;
      }
      // ---- 3: the wall of books
      const CX = [-4.18, -2.83, -1.48], ODD = [{ 1: 'part', 3: 'scrolls' }, { 2: 'scrolls' }, { 0: 'part', 4: 'part' }]; CX.forEach((x, i) => { r.make('case' + i + ':run', function* (B) { yield* bookcase(B, x, 1.33, 2.24, 'dark', YS, ODD[i]); }); });
      r.make('cornice', (B) => { B.box('dark', 4.14, 0.1, 0.46, -2.83, 2.28, ZB + 0.25); B.box('oak', 4.22, 0.045, 0.52, -2.83, 2.35, ZB + 0.27); for (const x of [-4.855, -3.505, -2.155, -0.805]) { B.box('oak', 0.07, 2.2, 0.03, x, 1.1, ZB + 0.435); B.box('oak', 0.12, 0.09, 0.05, x, 2.2, ZB + 0.44); B.box('oak', 0.12, 0.12, 0.05, x, 0.06, ZB + 0.44); if (lv > 3) B.sph('gold', 0.022, x, 2.2, ZB + 0.47, [1, 1, 0.5]); } }); r.shade('cases', -2.83, ZB + 0.35, 4.3, 0.7);
      r.make('globe', (B) => PICS.globe(B, 4.2, ZB + 0.72)); r.obj('ball', ({ T }) => { const m = new T.Mesh(new T.SphereGeometry(0.25, 40, 26), new T.MeshStandardMaterial({ map: S.tex(T, 512, 256, world), roughness: 0.5 })), g = new T.Group(); m.name = 'library:globe'; g.position.set(4.2, 0.86, ZB + 0.72); g.rotation.set(0, 0.5, 0.4); g.rotation.order = 'XYZ'; g.add(m); g.userData.tick = (t) => { m.rotation.y = t * 0.03; m.updateMatrixWorld(true); }; const v = new T.Group(); v.add(g); v.userData.tick = g.userData.tick; return v; }); r.shade('globe', 4.2, ZB + 0.72, 0.7, 0.7);
      r.make('stand3', (B) => { const F = []; S.stand(B, F, 1.42, ZB + 0.55, 1.35, 5); F.forEach((f) => B.lick(f[0], f[1] - 0.004, f[2], 1.1)); }); r.glow('stand3', 1.42, 1.5, ZB + 0.6, 1.5, CANDLE, 0.28); r.shade('stand3', 1.42, ZB + 0.55, 0.5, 0.5);
      if (lv < 5) { r.make('mapframe', (B) => B.frame(HX, 2.42, ZB + 0.12, 1.24, 0.84, 'dark')); r.obj('map', ({ T }) => { const g = new T.Group(); g.add(picture(T, 1.16, 0.76, (x, w, h) => map(x, w, h, 5), HX, 2.42, ZB + 0.14)); return g; }); }
      r.make('scrolljar', (B) => { B.jar(1.08, 0, ZB + 0.42, 0.15, 0.4, 'stoneware'); for (let i = 0; i < 6; i++) B.tilt(1.08 + 0.05 * Math.cos(i * 1.1), 0.18, ZB + 0.42 + 0.05 * Math.sin(i * 1.1), 0.13 * Math.sin(i * 1.1), 0, -0.13 * Math.cos(i * 1.1), () => { B.cyl('paper', 0.028, 0.028, 0.62, 0, 0.3, 0, 0, 0, 0, { seg: 12 }); B.sph('dark', 0.018, 0, 0.62, 0, null, { seg: 8 }); }); }); r.shade('scrolljar', 1.08, ZB + 0.42, 0.4, 0.4);
      const [a, b] = KIT.cloth(d);
      if (lv === 3) { r.make('rug3', (B) => B.rug(HX - 0.6, -2.0, 2.2, 1.25, 0.05, 'red', 'brown', 'ochre')); r.make('stool3', (B) => { B.chair(4.35, -1.9, -0.8, { m: 'dark', w: 0.54, cushion: 'wine' }); }); r.shade('stool3', 4.35, -1.9, 0.7, 0.7); return; }
      // ---- 4: the chair by the fire
      r.prop('chair', 'arm_chair', 1.98, 0, -2.3, 0.75, { none: (B) => B.chair(0, 0, 0, { m: 'dark', w: 0.6, cushion: 'navy' }) }); r.shade('chair', 1.98, -2.3, 0.85, 0.85); r.make('rug4', (B) => { B.rug(HX - 0.35, -1.85, 3.0, 1.75, 0.02, a, 'brown', b); B.rug(-2.75, -2.35, 2.6, 1.3, -0.02, 'red', 'brown', 'ochre'); });
      r.make('side4', (B) => { B.lathe('oak', [[0, 0], [0.15, 0], [0.16, 0.02], [0.05, 0.06], [0.03, 0.2], [0.045, 0.32], [0.025, 0.44], [0.06, 0.53], [0.21, 0.545], [0.22, 0.56], [0.215, 0.575], [0, 0.575]], 1.35, 0, -1.95, 28); B.bookstack(1.31, 0.575, -1.98, 3, 0.75); B.mug(1.47, 0.575, -1.86, 0.035, 0.09, 'steel'); }); r.stick('sc4', 1.28, 0.575 + 0.105, -1.98, 0.07, 'dish'); r.shade('side4', 1.35, -1.95, 0.42, 0.42);
      if (lv < 5) r.make('ladder', (B) => PICS.ladder(B, -2.2, 2.55, ZB + 0.86)); r.make('rail', (B) => { B.cyl('brass', 0.013, 0.013, 4.1, -2.83, 2.1, ZB + 0.52, 0, 0, PI / 2); for (const x of [-4.8, -3.5, -2.15, -0.86]) B.box('brass', 0.03, 0.03, 0.09, x, 2.1, ZB + 0.48); });
      r.make('arm4', (B) => PICS.armillary(B, HX + 0.08, 1.31 * HK, HZ + 0.84 * HK, 0.95)); r.make('lect4', (B) => { B.bookstack(4.62, 0, -2.3, 4, 1.1); });
      if (lv === 4) { r.make('map2frame', (B) => B.at(-0.0, 0, 0, 0, () => B.frame(-2.83, 2.86, ZB + 0.1, 1.5, 0.82, 'dark'))); r.obj('map2', ({ T }) => { const g = new T.Group(); g.add(picture(T, 1.42, 0.74, S.chart, -2.83, 2.86, ZB + 0.12)); return g; }); return; }
      // ---- 5: the gallery
      const GY = 2.42, GD = 0.98; r.make('gallery', function* (B) {
        const x0 = -5.1, x1 = -0.74, w = x1 - x0, m = (x0 + x1) / 2; B.box('oak', w, 0.05, GD, m, GY, ZB + GD / 2); B.box('dark', w, 0.16, 0.07, m, GY - 0.09, ZB + GD - 0.05); B.box('gold', w, 0.016, 0.01, m, GY - 0.03, ZB + GD - 0.01); for (const x of [-4.855, -3.505, -2.155, -0.805]) { B.tube('dark', [[x, 1.86, ZB + 0.45], [x, 2.02, ZB + 0.5], [x, 2.2, ZB + 0.66], [x, 2.34, ZB + 0.92]], 0.032, { n: 12 }); B.sph('gold', 0.03, x, 1.86, ZB + 0.47); } yield;
        for (let x = x0 + 0.1, i = 0; x < x1; x += 0.145, i++) { if (x > -1.62 && x < -1.12) continue; B.lathe('oak', [[0.024, 0], [0.024, 0.06], [0.012, 0.1], [0.026, 0.24], [0.012, 0.42], [0.02, 0.5], [0.013, 0.56], [0.022, 0.62], [0.022, 0.7]], x, GY + 0.025, ZB + GD - 0.06, 9); if (i % 10 === 9) yield; } for (const [a0, a1] of [[x0, -1.62], [-1.12, x1]]) { B.box('dark', a1 - a0, 0.055, 0.085, (a0 + a1) / 2, GY + 0.75, ZB + GD - 0.06); } for (const x of [-3.55, -1.62, -1.12, x1]) { B.box('dark', 0.08, 0.86, 0.08, x, GY + 0.45, ZB + GD - 0.06); B.sph('gold', 0.045, x, GY + 0.92, ZB + GD - 0.06); } yield;
        for (let k = 0; k < 3; k++) { const x = -4.18 + k * 1.35; B.rackcase(x, ZB + 0.05, 1.33, 1.2, 0.3, [0.06, 0.45, 0.82].map((q) => q), 'dark'); } });
      r.make('gallerybooks', function* (B) { for (let k = 0; k < 3; k++) B.at(-4.18 + k * 1.35, GY + 0.02, ZB + 0.09, 0, () => { for (const y of [0.0, 0.39, 0.76]) B.books(-0.62, y + 0.06, 0, 1.24, 0.3, 0.2, 0.9 + 0.1 * B.R()); }), yield; }); r.make('ladder5', (B) => PICS.ladder(B, -1.37, 3.05, ZB + 1.5));
      r.make('chandelier', (B) => PICS.chandelier(B, r, 1.0, 2.86, -2.1, 0.46, 10)); r.glow('chand', 1.0, 2.98, -2.1, 1.6, 0xffb868, 0.24); r.lamp('chand', 1.0, 2.6, -1.8, 0xffbe78, 2.2, 8, 0.03);
      r.make('banner5', (B) => KIT.banner(B, HX, 3.2, ZB + 0.12, 1.0, 1.1, a, b)); r.make('scope', (B) => PICS.telescope(B, 1.42, ZB + 1.22)); r.shade('scope', 1.42, ZB + 1.22, 0.75, 0.75); r.stick('gl', -3.0, GY + 0.025, ZB + 0.62, 0.12, 'dish'); r.lamp('gal', -2.6, 2.95, ZB + 1.5, CANDLE, 1.3, 5, 0.06);
    },
    view: (lv) => ({ at: [1.05, lv < 5 ? 1.42 : 1.62, -2.6], from: [1.0, 2.5, 6.0], w: 7.4, h: lv < 5 ? 3.05 : 3.4, narrow: { at: [2.0, 1.12, -2.6], from: [1.7, 2.2, 6.0], w: 3.4, h: 2.5 } }),
    stand: (lv) => lv > 3 ? { x: 1.98, z: -2.3, yaw: 0.75, seat: 0.545, book: true, via: [[2.6, -1.4]] } : { x: SEAT.x, z: SEAT.z, yaw: 0, seat: SEAT.h, desk: lv > 1 ? 0.785 : 0.765, book: true, via: [[-0.86, -1.5], [-0.84, -3.44]] },   // (at the desk, from level 4 on in the arm chair by the fire: the user)
    work: { enchanting: { at: [TX + 0.62 / U, -0.06 / U], yaw: PI / 2 - 0.42, via: [[TX - 0.4, 0.1]], view: { at: [TX + 1.9, 1.1, -0.9], from: [TX + 2.2, 2.2, 5.6], w: 5.8, h: 2.74, narrow: { at: [TX + 1.45, 1.05, -0.5], from: [TX + 2.1, 1.95, 5.2], w: 2.7, h: 2.35 } } } },
    tick(P, d, Rm) { turn(P, d, Rm); P.mats.ember.m.emissiveIntensity = 0.6 * (0.9 + 0.07 * Math.sin(P.t * 2.3) + 0.05 * Math.sin(P.t * 7.1 + 1) * Math.sin(P.t * 3.3)); },
    glimpse(B) { B.rackcase(-0.1, 0.03, 1.4, 2.2, 0.34, YS, 'dark'); for (let j = 0; j < 5; j++) B.books(-0.76, YS[j] + 0.02, 0.1, 1.32, 0.32, 0.22, j === 2 ? 0.6 : 0.98); B.bookstack(0.35, YS[2] + 0.02, 0.2, 3, 0.8); B.bookstack(-0.5, 0, 0.75, 5, 1.05); }
  };
  H.room('library', lib);
})();
