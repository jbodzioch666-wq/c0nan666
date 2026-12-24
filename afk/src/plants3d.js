/* Depthcrawl AFK - plants3d.js (window.AFKPlants): the plants of herbalism, twelve herbs and twelve fibre plants, each its own (node ids herb1..12, fibre1..12).
 * No rules here. The place (earth, rock, wood, light, grass) is scenery3d.js REGIONS.afkHerbs; this file grows the stand of what is picked, the cut
 * stubble and the tied bundle in it, and the sheaf in the reaper's left fist. No lights.
 *
 * THE STAND (scene3d.js):
 *   AFKPlants.create({scene}) -> manager
 *     .set(key | null)            the plant wanted. Built out of sight a few ms a frame, shown in one frame when its picture and shader are on the card; null frees all
 *     .frame(dt, {R, cam, busy, shown})   each frame, also with no stand (it moves the wind and puts the sheaf away when nobody holds it)
 *     .info()                     {plant, want, shown, building, fallback, failed, ms, step, readyMs, tris, sheaf: {on, cut, rooted, gap, plant} | null}
 *   AFKPlants.pending()           the wanted plant is not ready yet (the region's build waits for it)
 * FOR ANY PLACE (the house's herb garden ...):
 *   AFKPlants.load(key) -> Promise<boolean>        its file and picture are there (false: no file)
 *   AFKPlants.bed(key, {w, d, h, tall, seed, thick, cut}) -> THREE.Group | null      call it once load() said true. A bed of that plant, w along x and d along z in METRES, its middle at the
 *                                 group's origin on the ground y 0, in the figures' units (1 = 2.035 m); h: the plants' height x (default 1), tall: no taller than so many
 *                                 metres, thick: how dense x (1), cut [x, z, r] (metres): cut short round there, where the sickle goes.
 *                                 Seen from +z. A few ms to make; one mesh, one material shared with everything of that plant.
 *                                 group.userData.free() when it goes (the picture is let go of with the last user). Do not dispose of its material or map.
 *   AFKPlants.bundle(key, seed) -> THREE.Group | null       a tied bundle of it lying along +x, 0.2 units or so long; the same rules
 *   the sheaf comes of itself wherever a hero reaps: work3d.js calls AFKPlants.hold(...) and AFKPlants.cut(tip, last) is told of each blow. Which plant: the context's `node`
 *                                 (a place without one: none, the hero only potters about).
 *   AFKPlants.chip(key) -> 0xRRGGBB   the flecks' colour
 * ART: afk/art/plants/<key>.js (window.AFKArt.plant_<key>; made by tools/afk-plants): leaf, one picture with everything of the plant; st the cells of its whole stalks
 * [u0, v tip, u1, v foot, width / height, the foot's place across]; low leaves at the foot; skin (stems, roots), cap, gill, top (mushroom, moss) flat cells; twine; chip.
 * No file: the shrubs of before stand in, told once in the console. */
(function () {
  'use strict';
  var M = 1 / 2.035, KEYS = []; ['herb', 'fibre'].forEach(function (k) { for (var i = 1; i <= 12; i++) KEYS.push(k + i); });
  /* How a plant grows. h metres; n stalks a clump; r how wide a clump (metres); lean; w its cards' width x; tr light through the leaves; tint; sway;
   * low: [leaves at the foot a clump, their height in metres]; gap: how far apart the clumps stand (metres); hold: the length in the hand (metres, h when absent);
   * nod how much its heads hang; kind: a habit of its own (root, shroom, moss, vine). */
  var SPEC = {
    herb1: { h: 0.62, n: 8, r: 0.17, lean: 0.25, tr: 0.55, gap: 0.3, hold: 0.5 },
    herb2: { kind: 'root', h: 0.34, n: 0, r: 0.13, lean: 0.4, tr: 0.35, low: [4, 0.42], gap: 0.36, hold: 0.42, nod: 0.5 },
    herb3: { h: 0.85, n: 9, r: 0.16, lean: 0.2, tr: 0.5, gap: 0.32, hold: 0.62 },
    herb4: { h: 0.62, n: 7, r: 0.17, lean: 0.22, tr: 0.45, gap: 0.31, hold: 0.55 },
    herb5: { h: 0.72, n: 6, r: 0.16, lean: 0.3, tr: 0.6, gap: 0.33, hold: 0.55 },
    herb6: { h: 0.75, n: 8, r: 0.17, lean: 0.22, tr: 0.5, gap: 0.32, hold: 0.6 },
    herb7: { kind: 'shroom', h: 0.34, n: 5, r: 0.13, lean: 0.25, tr: 0.1, gap: 0.33, hold: 0.36, sway: 0, held: 3 },
    herb8: { h: 0.85, n: 6, r: 0.17, lean: 0.2, tr: 0.4, gap: 0.33, hold: 0.62 },
    herb9: { h: 0.72, n: 5, r: 0.17, lean: 0.22, tr: 0.3, gap: 0.33, hold: 0.58, tint: [1.25, 1.2, 1.35] },
    herb10: { kind: 'moss', h: 0.2, n: 7, r: 0.2, lean: 0.4, tr: 0.35, gap: 0.33, hold: 0.36, sway: 0.2, held: 4, nod: 0.6 },
    herb11: { h: 0.7, n: 8, r: 0.17, lean: 0.24, tr: 0.55, gap: 0.31, hold: 0.58 },
    herb12: { kind: 'vine', h: 0.62, n: 4, r: 0.18, lean: 0.35, tr: 0.5, low: [0, 0.16], gap: 0.34, hold: 0.55, nod: 0.7 },
    fibre1: { h: 0.95, n: 11, r: 0.16, lean: 0.16, tr: 0.5, gap: 0.3, hold: 0.66, nod: 0.3 },
    fibre2: { h: 0.92, n: 7, r: 0.17, lean: 0.14, tr: 0.45, gap: 0.31, hold: 0.62 },
    fibre3: { h: 0.78, n: 6, r: 0.17, lean: 0.26, tr: 0.3, gap: 0.33, hold: 0.6 },
    fibre4: { h: 0.85, n: 6, r: 0.16, lean: 0.18, tr: 0.35, gap: 0.33, hold: 0.62 },
    fibre5: { h: 0.92, n: 10, r: 0.16, lean: 0.18, tr: 0.5, gap: 0.3, hold: 0.64, nod: 0.3 },
    fibre6: { h: 1.15, n: 8, r: 0.17, lean: 0.1, tr: 0.35, gap: 0.31, hold: 0.7 },
    fibre7: { h: 0.78, n: 6, r: 0.17, lean: 0.26, tr: 0.3, gap: 0.33, hold: 0.6 },
    fibre8: { h: 0.98, n: 6, r: 0.17, lean: 0.18, tr: 0.55, gap: 0.33, hold: 0.66, nod: 0.6 },
    fibre9: { h: 0.92, n: 6, r: 0.17, lean: 0.16, tr: 0.2, gap: 0.32, hold: 0.62, nod: 0.6, tint: [1.3, 1.25, 1.4] },
    fibre10: { h: 0.92, n: 11, r: 0.16, lean: 0.2, tr: 0.35, gap: 0.3, hold: 0.64, tint: [1.15, 1.15, 1.25] },
    fibre11: { h: 0.98, n: 6, r: 0.17, lean: 0.18, tr: 0.5, gap: 0.33, hold: 0.66, nod: 0.6 },
    fibre12: { h: 0.98, n: 6, r: 0.17, lean: 0.18, tr: 0.5, gap: 0.33, hold: 0.66, nod: 0.6 }
  };
  var KIT = window.AFKTrees && window.AFKTrees.kit, rng = KIT && KIT.rng, sm = KIT && KIT.sm, Bag = KIT && KIT.Bag, HERE = (document.currentScript && document.currentScript.src || '').replace(/src\/[^\/]*$/, '');
  var WIND = { value: 0 };

  // ---- the art: one picture and one material a plant, shared by the stand, beds, bundle and sheaf; let go of with its last user
  var PACK = {}, FILE = {}, told = false;
  function file(key) {
    if (FILE[key]) return FILE[key];
    return (FILE[key] = new Promise(function (res) {
      var A = window.AFKArt = window.AFKArt || {}, k = 'plant_' + key; if (A[k]) return res(A[k]);
      var s = document.createElement('script'); s.src = HERE + 'art/plants/' + key + '.js'; s.async = true;
      s.onload = function () { res(A[k] || null); }; s.onerror = function () { res(null); }; document.head.appendChild(s);
    }));
  }
  function take(key) {   // -> {A, S, mat, tex, ok 0 | 1 | -1, refs}
    var p = PACK[key]; if (p) { p.refs++; return p; }
    p = PACK[key] = { key: key, S: SPEC[key], A: null, ok: 0, refs: 1 };
    p.done = file(key).then(function (A) {
      var T = window.THREE; if (!A || !T || !KIT) { p.ok = -1; return false; }
      p.A = A; var im = new Image(), t = p.tex = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
      var tn = (p.S.tint || [1, 1, 1]).map(function (v) { return v * 0.72; }); p.mat = KIT.leafMat(T, { leaf: { tint: tn, tr: p.S.tr } }, { leaf: t }); p.mat.name = 'afkPlant'; p.mat.userData.U.uT = WIND;
      return new Promise(function (res) { im.onload = function () { t.needsUpdate = true; p.ok = 1; res(true); }; im.onerror = function () { p.ok = -1; res(false); }; im.src = A.leaf; });
    });
    return p;
  }
  function drop(p) { if (!p || --p.refs > 0) return; if (PACK[p.key] === p) delete PACK[p.key]; if (p.tex) p.tex.dispose(); if (p.mat) p.mat.dispose(); }

  // ---- what plants are made of (every point: Bag.v(x y z, normal, u v, shade, wind's phase, how far it sways))
  // a stalk's card along `sp` (points from the foot to the tip), its stem on that line, a little hollowed across; side: which way is across (a function of the row) or a fixed vector
  function card(B, sp, cell, wid, sd, nf, k, ph, sway) {
    var n = sp.length, b0 = B.p.length / 3, L = [0], i, j; for (j = 1; j < n; j++) L.push(L[j - 1] + Math.hypot(sp[j][0] - sp[j - 1][0], sp[j][1] - sp[j - 1][1], sp[j][2] - sp[j - 1][2]));
    var fx = cell[5] == null ? 0.5 : cell[5], cols = [0, fx, 1];
    for (j = 0; j < n; j++) { var t = L[j] / (L[n - 1] || 1), v = cell[3] + (cell[1] - cell[3]) * t;
      for (i = 0; i < 3; i++) { var a = (cols[i] - fx) * wid, bk = i === 1 ? 0 : -0.22 * Math.abs(a);
        var nx = nf[0] * 0.55 + sd[0] * (i - 1) * 0.45, ny = nf[1] * 0.4 + 0.62, nz = nf[2] * 0.55 + sd[2] * (i - 1) * 0.45, l = Math.hypot(nx, ny, nz);
        B.v(sp[j][0] + sd[0] * a + nf[0] * bk, sp[j][1] + sd[1] * a + nf[1] * bk, sp[j][2] + sd[2] * a + nf[2] * bk, nx / l, ny / l, nz / l, cell[0] + (cell[2] - cell[0]) * cols[i], v, k * (0.2 + 0.8 * sm(0.05, 0.9, t)), ph, sway * t * t, 0); }
      if (j) for (i = 0; i < 2; i++) { var o = b0 + (j - 1) * 3 + i; B.i.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } }
  }
  // a stalk growing at (x, z): height h, leaning by `ln` toward az, its face toward yaw (0: +z)
  function stalk(B, x, z, h, ln, az, yaw, cell, wk, k, ph, sway, bow) {
    var sp = [], n = 6, y0 = -0.01; for (var j = 0; j <= n; j++) { var t = j / n, q = ln * h * (0.45 * t + 0.55 * t * t) ; sp.push([x + Math.cos(az) * q, y0 + h * t * (1 - (bow || 0.12) * ln * t), z + Math.sin(az) * q]); }
    card(B, sp, cell, h * cell[4] * wk, [Math.cos(yaw), 0, -Math.sin(yaw)], [Math.sin(yaw), 0, Math.cos(yaw)], k, ph, sway);
  }
  // a round stem or root along pts [x, y, z, r], its skin a flat cell of the picture
  function tube(B, pts, ns, c, k, rep, sway, ph) {
    var px = 1, py = 0, pz = 0.2, base = B.p.length / 3, n = pts.length, dv = c[3] - c[1], du = c[2] - c[0];
    for (var j = 0; j < n; j++) {
      var a = pts[Math.max(0, j - 1)], b = pts[Math.min(n - 1, j + 1)], q = pts[j], tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      var d = px * tx + py * ty + pz * tz; px -= d * tx; py -= d * ty; pz -= d * tz; l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
      var bx = ty * pz - tz * py, by = tz * px - tx * pz, bz = tx * py - ty * px, vt = j / (n - 1) * (rep || 1); vt = Math.abs(((vt % 2) + 2) % 2 - 1);
      for (var s = 0; s <= ns; s++) { var w = s / ns * 6.28319, e = Math.cos(w), f = Math.sin(w), nx = px * e + bx * f, ny = py * e + by * f, nz = pz * e + bz * f;
        B.v(q[0] + nx * q[3], q[1] + ny * q[3], q[2] + nz * q[3], nx, ny, nz, c[0] + du * (0.04 + 0.92 * Math.abs(1 - 2 * s / ns)), c[1] + dv * (0.04 + 0.92 * vt), k * (0.72 + 0.28 * ny) * (0.55 + 0.45 * sm(0, 0.05, q[1])), ph || 0, (sway || 0) * j / n, 0);
        if (j && s) { var o = base + (j - 1) * (ns + 1) + s - 1; B.i.push(o, o + 1, o + ns + 1, o + 1, o + ns + 2, o + ns + 1); } }
    }
  }
  // a mushroom: foot at (x, z), height h, cap radius r, leaning
  function shroom(B, A, x, z, h, r, ln, az, R, k) {
    var ca = Math.cos(az), sa = Math.sin(az), pts = [], j, s, H = h * 0.8, tl = ln * 0.8;
    for (j = 0; j <= 6; j++) { var t = j / 6, q = ln * h * t * (1.4 - 0.4 * t); pts.push([x + ca * q, H * t - 0.008, z + sa * q, r * (0.36 - 0.15 * Math.sin(t * 2.6) + (t > 0.9 ? 0.03 : 0))]); }
    tube(B, pts, 9, A.skin, k, 1, 0, 0);
    // (the cap: a dome over a hollow, set square on the stem's end)
    var T = pts[6], ux = ca * tl, uy = 1, uz = sa * tl, l = Math.hypot(ux, uy, uz), e1, e2, NS = 18; ux /= l; uy /= l; uz /= l; e1 = [uy, -ux, 0]; l = Math.hypot(e1[0], e1[1]); e1[0] /= l; e1[1] /= l; e2 = [uy * e1[2] - uz * e1[1], uz * e1[0] - ux * e1[2], ux * e1[1] - uy * e1[0]];
    var dome = [[0, 0.62], [0.25, 0.6], [0.5, 0.52], [0.74, 0.37], [0.92, 0.17], [1, -0.02], [0.985, -0.09], [0.93, -0.1]], under = [[0.93, -0.1], [0.6, 0.02], [0.2, 0.06]], wv = R() * 6, sq = 0.85 + 0.3 * R();
    [[dome, A.cap, 1], [under, A.gill, -1]].forEach(function (Q) {
      var P = Q[0], c = Q[1], b0 = B.p.length / 3, n = P.length, mu = (c[0] + c[2]) / 2, mv = (c[1] + c[3]) / 2;
      for (j = 0; j < n; j++) for (s = 0; s <= NS; s++) {
        var w = s / NS * 6.28319, rr = P[j][0] * r * (1 + 0.05 * Math.sin(w * 3 + wv) * P[j][0]), y = P[j][1] * r * sq + 0.02 * r * Math.sin(w * 2 + wv) * P[j][0], cw = Math.cos(w), sw = Math.sin(w), a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)], sl = Math.atan2(-(b[1] - a[1]) * Q[2], (b[0] - a[0]) * Q[2]) , nr = Q[2] > 0 ? Math.max(0, Math.sin(sl)) : 0.1, nu = Q[2] > 0 ? Math.cos(sl) : -1;
        if (Q[2] > 0 && j > 5) { nr = 0.9; nu = -0.4; }
        l = Math.hypot(nr, nu); nr /= l; nu /= l; var gx = e1[0] * cw + e2[0] * sw, gy = e1[1] * cw + e2[1] * sw, gz = e1[2] * cw + e2[2] * sw, ur = 0.485 * Math.min(1, P[j][0]);
        B.v(T[0] + gx * rr + ux * y, T[1] + gy * rr + uy * y, T[2] + gz * rr + uz * y, gx * nr + ux * nu, gy * nr + uy * nu, gz * nr + uz * nu, mu + (c[2] - c[0]) * ur * cw, mv + (c[3] - c[1]) * ur * sw, k * (Q[2] > 0 ? 0.95 - 0.1 * P[j][0] : 0.6), 0, 0, 0);
        if (j && s) { var o = b0 + (j - 1) * (NS + 1) + s - 1; B.i.push(o, o + NS + 1, o + 1, o + 1, o + NS + 1, o + NS + 2); }
      }
    });
  }
  // a cushion of moss at (x, z): a low dome in the flat picture, its edge and top set with upright tufts
  function cushion(B, A, x, z, r, h, R, k) {
    var c = A.top, NS = 20, NR = 7, b0 = B.p.length / 3, ph = R() * 6, j, s, hy = function (u, w) { return h * Math.pow(Math.max(0, 1 - u * u), 0.55) * (1 + 0.12 * Math.sin(w * 3 + ph) * u + 0.08 * Math.sin(w * 5 + ph * 2) * u); };
    for (j = 0; j <= NR; j++) for (s = 0; s <= NS; s++) { var u = j / NR, w = s / NS * 6.28319, rr = r * u * (1 + 0.1 * Math.sin(w * 2 + ph) + 0.06 * Math.sin(w * 5 + ph)), y = hy(u, w) - 0.006, nr = u * 0.9, l = Math.hypot(nr, 0.6);
      B.v(x + Math.cos(w) * rr, y, z + Math.sin(w) * rr, Math.cos(w) * nr / l, 0.6 / l, Math.sin(w) * nr / l, c[0] + (c[2] - c[0]) * (0.5 + 0.47 * u * Math.cos(w)), c[1] + (c[3] - c[1]) * (0.5 + 0.47 * u * Math.sin(w)), k * (1.05 - 0.45 * u * u * u), 0, 0, 0);
      if (j && s) { var o = b0 + (j - 1) * (NS + 1) + s - 1; B.i.push(o, o + 1, o + NS + 1, o + 1, o + NS + 2, o + NS + 1); } }
    for (j = 0; j < 26; j++) { u = Math.sqrt((j + R()) / 26) * 0.97; w = j * 2.39996 + ph; var ht = h * (0.55 + 0.4 * R()) * (1 - 0.25 * u), cl = A.st[(R() * A.st.length) | 0], b1 = B.p.length / 3, base = hy(u, w) - ht * 0.45; stalk(B, x + Math.cos(w) * r * u, z + Math.sin(w) * r * u, ht, 0.9 * u, w, (R() - 0.5) * 1.6, cl, 1.0, k * 1.1, R() * 6, 0.01); for (var q = b1; q < B.p.length / 3; q++) B.p[q * 3 + 1] += base; }
  }
  // the clump of a plant round (x, z); sc its size
  function clump(B, p, x, z, sc, R, near) {
    var S = p.S, A = p.A, H = S.h * M * sc, r = S.r * M * sc, i, j, sw = (S.sway == null ? 1 : S.sway) * 0.16 * H / 0.4, k, a, d, yaw;
    var face = function () { return (R() - 0.5) * 1.9; };
    if (S.kind === 'moss') { cushion(B, A, x, z, r * (0.8 + 0.4 * R()), H * (0.75 + 0.35 * R()), R, 1); return; }
    if (S.kind === 'shroom') { for (i = 0; i < S.n; i++) { a = i * 2.39996 + R(); d = r * Math.sqrt((i + 0.4) / S.n); k = i ? 0.45 + 0.5 * R() : 1; shroom(B, A, x + Math.cos(a) * d, z + Math.sin(a) * d, H * k, H * k * (0.27 + 0.08 * R()), 0.12 + 0.3 * d / r * R(), a, R, 0.9 + 0.2 * R()); } return; }
    if (S.kind === 'root') {
      for (i = 0; i < 9; i++) { a = i * 0.7 + R() * 0.6; d = r * (0.9 + 0.8 * R()); var pts = [], up = H * (0.35 + 0.35 * R()), r0 = 0.013 * sc * (0.8 + 0.5 * R()), n = 9, wa = R() * 6; for (j = 0; j <= n; j++) { var t = j / n, w = a + 0.35 * Math.sin(t * 7 + wa) * t; pts.push([x + Math.cos(w) * d * (0.08 + t), H * 0.16 + up * Math.sin(t * 2.7) * (1 - t * 0.55) - H * 0.24 * t + 0.004 * Math.sin(t * 15 + wa), z + Math.sin(w) * d * (0.08 + t), r0 * (1.1 - 0.95 * t) + 0.0008]); }
        tube(B, pts, 6, A.skin, 1.1, 1, 0, 0);
        if (i % 2) { var m = pts[5], p2 = []; for (j = 0; j <= 5; j++) p2.push([m[0] + Math.cos(a + 0.9) * d * 0.4 * j / 5, m[1] + 0.012 * Math.sin(j) - 0.004 * j, m[2] + Math.sin(a + 0.9) * d * 0.4 * j / 5, pts[5][3] * (0.8 - 0.15 * j)]); tube(B, p2, 5, A.skin, 1.1, 1, 0, 0); } }
    }
    if (S.kind === 'vine') {
      // (shoots running over the ground and over one another, heart leaves along them)
      for (i = 0; i < 4; i++) { var vp = [], x0 = x + (R() - 0.5) * r, z0 = z + (R() - 0.5) * r, dr = R() * 6.28, vl = H * (1.2 + 0.7 * R()), n2 = 14, hh = H * (0.25 + 0.45 * R()), w2 = R() * 6; for (j = 0; j <= n2; j++) { t = j / n2; dr += (R() - 0.5) * 0.9; x0 += Math.cos(dr) * vl / n2; z0 += Math.sin(dr) * vl / n2; vp.push([x0 + 0.012 * Math.cos(j * 1.3 + w2), 0.012 + hh * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 0.012 * Math.sin(j * 1.3 + w2), z0, 0.0062 * sc * (1.1 - 0.6 * t)]); }
        tube(B, vp, 6, A.skin, 1, 3, 0, 0); tube(B, vp.map(function (q, m) { return [q[0] + 0.009 * Math.cos(m * 1.5), q[1] + 0.009 * Math.sin(m * 1.5), q[2] + 0.006, q[3] * 0.7]; }), 5, A.skin, 0.9, 3, 0, 0);
        for (j = 1; j < n2; j++) if (R() < 0.8 && A.low.length) { cell = A.low[(R() * A.low.length) | 0]; var lh = S.low[1] * M * sc * (0.75 + 0.6 * R()), q0 = vp[j]; a = R() * 6.28; b0 = B.p.length / 3; stalk(B, q0[0], q0[2], lh, 0.55, a, face(), cell, 1, 0.85 + 0.3 * R(), R() * 6, 0.03); for (var g = b0; g < B.p.length / 3; g++) B.p[g * 3 + 1] += q0[1] - lh * 0.15; } }
    }
    var cell, b0, lo = S.low;
    if (lo && A.low.length) for (i = 0; i < lo[0]; i++) { a = i * 2.4 + R(); d = r * 0.3 * R(); cell = A.low[(R() * A.low.length) | 0]; stalk(B, x + Math.cos(a) * d, z + Math.sin(a) * d, lo[1] * M * sc * (0.75 + 0.4 * R()), 0.35, a, face(), cell, 1, 0.85 + 0.25 * R(), R() * 6, sw * 0.5); }
    for (i = 0; i < S.n; i++) { a = i * 2.39996 + R() * 0.8; d = r * Math.sqrt((i + 0.3 + 0.4 * R()) / S.n); cell = A.st[(R() * A.st.length) | 0]; if (R() < 0.5) cell = [cell[2], cell[1], cell[0], cell[3], cell[4], 1 - cell[5]];
      stalk(B, x + Math.cos(a) * d, z + Math.sin(a) * d, H * (0.72 + 0.36 * R()), S.lean * (0.3 + d / r) * (0.6 + 0.8 * R()), a + (R() - 0.5), face(), cell, 1, 0.82 + 0.36 * R(), R() * 6, sw); }
  }
  // what the sickle leaves of a clump: the cut ends of its stems
  function stubs(B, p, x, z, R) {
    var S = p.S, sk = p.A.skin, n = S.kind === 'moss' ? 0 : S.kind === 'shroom' ? 3 : S.n || 4, r = S.r * M, tk = S.kind === 'shroom' ? 0.016 : S.kind === 'vine' ? 0.005 : S.kind === 'root' ? 0.006 : 0.0028; for (var i = 0; i < n; i++) { var a = i * 2.39996 + R(), d = r * Math.sqrt((i + 0.4) / n), h = 0.022 + 0.03 * R(), lx = (R() - 0.5) * 0.012, lz = (R() - 0.5) * 0.012, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; tube(B, [[X, -0.004, Z, tk * 1.15], [X + lx * 0.5, h * 0.5, Z + lz * 0.5, tk], [X + lx, h, Z + lz, tk], [X + lx, h + 0.0004, Z + lz, tk * 0.05]], 5, sk, 1.25, 0.4, 0, 0); }
  }
  // a tied bundle lying along +x, its middle (the twine) at the origin
  function bundleOf(B, p, R, ox, oz, yaw) {
    var S = p.S, A = p.A, H = (S.hold || S.h) * M * 1.15, n = S.kind === 'shroom' ? 6 : S.kind === 'root' ? 9 : 17, i, j, c = Math.cos(yaw), s = Math.sin(yaw), pt = function (x, y, z) { return [ox + x * c + z * s, y, oz - x * s + z * c]; }, rr = S.kind === 'shroom' ? 0.03 : 0.022;
    for (i = 0; i < n; i++) { var a = i * 2.39996, d = Math.sqrt((i + 0.5) / n), sy = rr * (1 + 0.9 * d * Math.sin(a)), sz = rr * d * Math.cos(a), L = H * (0.85 + 0.3 * R()), sp = [], fan = 1.6 + R(), cell = A.st[(R() * A.st.length) | 0];
      for (j = 0; j <= 7; j++) { var t = j / 7, x = (t - 0.3) * L, f = Math.abs(t - 0.3) * fan; sp.push(pt(x, Math.max(0.006 + 0.012 * d, sy * (1 + f * 0.6) + 0.01 - 0.02 * t), sz * (1 + 3 * f) + (t > 0.3 ? (R() - 0.5) * 0.004 : 0))); }
      var tl = (i / n - 0.4) * 1.3, sd = [s * Math.cos(tl), Math.sin(tl), c * Math.cos(tl)], nf = [-s * Math.sin(tl), Math.cos(tl), -c * Math.sin(tl)]; if (nf[1] < 0) nf = [-nf[0], -nf[1], -nf[2]]; card(B, sp, cell, L * cell[4], sd, nf, 1.15, 0, 0); }
    var ring = []; for (var q = 0; q < 3; q++) { ring = []; for (j = 0; j <= 14; j++) { a = j / 14 * 6.28319; ring.push(pt((q - 1) * 0.0065 + 0.001 * Math.sin(a * 2), rr * 1.1 + 0.004 + Math.sin(a) * rr * 1.32, Math.cos(a) * rr * 1.36).concat(0.0036)); } tube(B, ring, 5, A.twine, 1.3, 6, 0, 0); }
  }
  // (an InstancedMesh always, the sheaf too: one shader for all of it, linked before the first is seen)
  function meshOf(T, p, B, at, name) {
    var g = B.geo(T, 'aS'), m = new T.InstancedMesh(g, p.mat, at ? at.length : 1), X = new T.Matrix4(), Q = new T.Quaternion(), K = new T.Color(1, 1, 1), Y = new T.Vector3(0, 1, 0);
    m.setColorAt(0, K); if (at) at.forEach(function (a, i) { var c = 1 + 0.22 * Math.sin(a[0] * 91.7 + a[1] * 37.3); m.setColorAt(i, K.setRGB(c, c, c * 0.97)); m.setMatrixAt(i, X.compose(new T.Vector3(a[0], 0, a[1]), Q.setFromAxisAngle(Y, a[3]), new T.Vector3(a[2], a[2], a[2]))); }); else m.setMatrixAt(0, X.identity());
    m.castShadow = m.receiveShadow = true; m.name = 'afkPlant:' + name; m.frustumCulled = false; return m;
  }
  function group(p, B, name) {
    var T = window.THREE, m = meshOf(T, p, B, null, name), G = new T.Group(), gone = false; G.name = 'afkPlants:' + name + ':' + p.key; G.add(m); G.userData.plant = p.key; m.userData.keep = G.userData.keep = true;
    G.userData.free = function () { if (gone) return; gone = true; if (G.parent) G.parent.remove(G); m.geometry.dispose(); m.dispose(); drop(p); }; return G;
  }
  function bed(key, o) {
    var p = PACK[key]; if (!p || p.ok !== 1) return null; p.refs++; o = o || {};
    var S = p.S, ht = Math.min(o.h || 1, o.tall ? o.tall / S.h : 9), cu = o.cut, R = rng((o.seed || 5) * 7919 + KEYS.indexOf(key)), w = (o.w || 1) * M, d = (o.d || 0.5) * M, g = S.gap * M / Math.sqrt(o.thick || 1), nx = Math.max(1, Math.round(w / g)), nz = Math.max(1, Math.round(d / g)), B = new Bag(2), rad = S.r * M;
    for (var j = 0; j < nz; j++) for (var i = 0; i < nx; i++) { var x = nx > 1 ? -w / 2 + rad + (w - 2 * rad) * i / (nx - 1) : 0, z = nz > 1 ? -d / 2 + rad + (d - 2 * rad) * j / (nz - 1) : 0; x += (R() - 0.5) * g * 0.3; z += (R() - 0.5) * g * 0.3; if (cu && Math.hypot(x - cu[0] * M, z - cu[1] * M) < cu[2] * M) stubs(B, p, x, z, R); else clump(B, p, x, z, ht * (0.88 + 0.2 * R()), R); }
    return group(p, B, 'bed');
  }
  function bundle(key, seed) { var p = PACK[key]; if (!p || p.ok !== 1) return null; p.refs++; var B = new Bag(2); bundleOf(B, p, rng((seed || 3) * 131), 0, 0, 0); return group(p, B, 'bundle'); }
  function load(key) { if (!SPEC[key]) return Promise.resolve(false); var p = take(key); p.done.then(function () { setTimeout(function () { drop(p); }, 8000); }); return p.done; }   // (kept 8 s for the bed that is asked for next)

  // ---- the stand round the reaper
  var HERO = { x: 0, z: 0.25 }, CUT = { x: 0.33, z: 0.36, rx: 0.2, rz: 0.3 }, BUNDLE = [0.56, 0.66, 0.35], NOW = null;
  function spots(S, R) {
    var out = [], g = S.gap * M, x, z, cut = [];
    for (z = -1.75; z < 1.0; z += g) for (x = -2.6; x < 3.7; x += g) {
      var X = x + (R() - 0.5) * g * 0.75, Z = z + (R() - 0.5) * g * 0.75, dh = Math.hypot((X - HERO.x) / 0.3, (Z - HERO.z) / 0.42), dc = Math.hypot((X - CUT.x) / CUT.rx, (Z - CUT.z) / CUT.rz), edge = 0.18 * Math.sin(X * 3.1 + 1) + 0.12 * Math.sin(X * 7.3);
      if (dc < 1 && dh > 0.75) { cut.push([X, Z]); continue; }
      if (dh < 1.15 || Math.hypot(X - BUNDLE[0], (Z - BUNDLE[1]) * 1.4) < 0.24) continue;
      // (before the hero nothing that hides him; behind him lower and thinner)
      if (Z > 0.3 && X < 0.62 + (Z - 0.3) * 0.5) { if (X > 0.05 && X < 0.6 && Z < 0.62) cut.push([X, Z]); continue; }
      if (Z > 0.62 + edge * 0.6 || Z < -1.35 + edge) continue;
      // (gaps in the stand, where the wild grass shows)
      var no = Math.sin(X * 2.9 + 1.3) * Math.sin(Z * 4.1 + X * 0.9) + 0.6 * Math.sin(X * 6.7 - Z * 5.3); if (Math.hypot(X - 0.5, Z) > 0.55 && no < -0.42) continue;
      var s = 0.78 + 0.34 * R() + 0.1 * Math.max(-1, Math.min(1, no)); if (Z > 0.45) s *= 0.72; if (X < 0.3) { if (Z > -0.3 || R() < 0.25) continue; s *= 0.85; } if (X < -0.9 && R() < 0.35) continue; if (X > 2.4 && R() < 0.3) continue;
      out.push([X, Z, s, R() < 0.5 ? (R() - 0.5) * 0.7 : (R() - 0.5) * 0.3]);
    }
    for (var i = 0; i < 26; i++) { x = -5 + R() * 11; z = -1.8 - R() * 2; for (var j = 0; j < 3; j++) out.push([x + (R() - 0.5) * 0.4, z + (R() - 0.5) * 0.3, 0.85 + 0.35 * R(), (R() - 0.5) * 0.7]); }
    return { grow: out, cut: cut };
  }
  function create(o) {
    var T = window.THREE, scene = o.scene, want = null, cur = null, next = null, old = [];
    function* build(s) {
      while (s.p.ok === 0 && !(s.p.ok < 0)) { if (performance.now() - s.t0 > 15000) break; yield 'wait'; }
      if (s.p.ok !== 1) { yield* standIn(s); return; }
      var R = rng(400 + KEYS.indexOf(s.key)), P = spots(s.p.S, R), V = 4, i, B; yield;
      var add = function (B2, at, name) { if (!B2.i.length || at && !at.length) return; var m = meshOf(T, s.p, B2, at, name); s.root.add(m); s.geos.push(m.geometry); s.tris += B2.i.length / 3 * (at ? at.length : 1); };
      for (i = 0; i < V; i++) { B = new Bag(2); clump(B, s.p, 0, 0, 1, rng(900 + i * 17 + KEYS.indexOf(s.key))); yield; add(B, P.grow.filter(function (q, n) { return n % V === i; }), 'stand'); yield; }
      B = new Bag(2); P.cut.forEach(function (q) { stubs(B, s.p, q[0], q[1], R); }); yield;
      bundleOf(B, s.p, R, BUNDLE[0], BUNDLE[1], BUNDLE[2]); yield;
      // (some cut stalks lying about on the stubble)
      for (i = 0; i < 7; i++) { var c = s.p.A.st[(R() * s.p.A.st.length) | 0], L = s.p.S.h * M * (0.4 + 0.3 * R()), a = R() * 6.28, x = 0.28 + R() * 0.4, z = 0.3 + R() * 0.42, sp = []; for (var j = 0; j < 4; j++) sp.push([x + Math.cos(a) * L * j / 3, 0.006 + 0.004 * R(), z + Math.sin(a) * L * j / 3]); card(B, sp, c, L * c[4], [-Math.sin(a), 0, Math.cos(a)], [0, 1, 0], 1, 0, 0); }
      add(B, null, 'ground');
    }
    // no art: the shrubs of before (scenery3d.js's afkHerbs until 2026-12-24)
    function* standIn(s) {
      if (!told) { told = true; console.warn('plants: no art/plants/' + s.key + '.js: the plain shrubs stand in'); }
      s.fallback = true; var S3 = window.DC3D && window.DC3D.scenery; if (!S3) return;
      var g = S3.trees([[0.85, -0.05, 0.3, 71], [1.25, 0.35, 0.24, 72], [0.55, -0.5, 0.26, 73], [1.6, -0.3, 0.32, 74], [-0.6, -0.55, 0.22, 75], [1.05, 0.75, 0.18, 76]].map(function (q) { return { kind: 'oak', x: q[0], z: q[1], scale: q[2], seed: q[3] }; }), { tint: [0.95, 1.05, 0.7], bark: [0.7, 0.66, 0.58] });
      g.traverse(function (m) { if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (m.geometry) s.geos.push(m.geometry); } }); s.root.add(g); yield;
    }
    function free(s) { if (!s) return; if (s.root.parent) s.root.parent.remove(s.root); s.root.traverse(function (m) { if (m.isInstancedMesh && m.dispose) m.dispose(); }); s.geos.forEach(function (g) { g.dispose(); }); s.it = null; drop(s.p); }
    function set(key) {
      key = key && SPEC[key] && KIT ? key : null; if (key === want) return; want = key;
      if (next) { free(next); next = null; }
      if (!key) { free(cur); cur = null; return; }
      if (!cur || cur.key !== key) { next = { key: key, p: take(key), root: new T.Group(), geos: [], tris: 0, ms: 0, top: 0, t0: performance.now() }; next.root.name = 'afkPlants:' + key; next.it = build(next); }
    }
    function work(R, cam, busy) {
      var s = next; if (!s || busy && cur) return; var t0 = performance.now(), r, P = window.AFKPics;
      if (s.p.ok === 1 && !s.early) {   // (its shader and its picture while it grows)
        s.early = true; var B = new Bag(2); for (var i = 0; i < 3; i++) B.v(i, i % 2, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0); B.i.push(0, 1, 2); var g0 = new T.Group(), m = meshOf(T, s.p, B, null, 'early'); g0.add(m); try { R.compile(g0, cam, scene); } catch (e) { /* asked for again below */ } m.geometry.dispose(); m.dispose(); s.pics = [s.p.tex];
      } else if (s.pics && P && s.pics.length) P.send(R, s.pics);
      if (s.it) {
        try { do { var t1 = performance.now(); r = s.it.next(); s.top = Math.max(s.top, performance.now() - t1); } while (!r.done && r.value !== 'wait' && performance.now() - t0 < (cur ? 5 : 8)); if (r.done) s.it = null; } catch (e2) { console.warn('plants: ' + (e2 && e2.stack || e2)); s.it = null; s.failed = true; }
        s.ms += performance.now() - t0; return;
      }
      if (!s.asked) { s.asked = true; s.root.updateMatrixWorld(true); try { s.wait = Array.from(R.compile(s.root, cam, scene)); } catch (e3) { s.wait = []; } s.askT = performance.now(); return; }
      if (P && t0 - s.askT < 8000 && (!P.linked(R, s.wait) || s.pics && s.pics.length && !P.send(R, s.pics))) return;
      s.buildMs = Math.round(performance.now() - s.t0); if (cur) { scene.remove(cur.root); old.push(cur); } cur = s; next = null; scene.add(s.root); s.root.visible = false;
    }
    var Me = {
      set: set, get pending() { return !!next; },
      frame: function (dt, v) { WIND.value += dt; if (old.length) free(old.shift()); work(v.R, v.cam, v.busy && v.busy()); if (cur) cur.root.visible = !!v.shown; putAway(v); },
      info: function () { var s = cur || next; return s ? { plant: s.key, want: want, shown: !!(cur && cur.root.visible), building: !!next, fallback: !!s.fallback, failed: !!s.failed, ms: Math.round(s.ms), step: +s.top.toFixed(1), readyMs: s.buildMs || 0, tris: Math.round(s.tris), sheaf: sheafInfo() } : null; },
      dispose: function () { set(null); old.forEach(free); old.length = 0; freeSheaf(); if (NOW === Me) NOW = null; }
    };
    NOW = Me; return Me;
  }

  /* ---- the sheaf in the left fist. Stalks drawn anew each frame in the world, their stems through the middle of the fist along the line the closed fingers leave (body3d's
   * afkHands). Two stand rooted in the earth until the sickle comes; cut, they stay in the fist with their short ends below it. Each blow adds one; a full hand is laid down
   * but for the few it began with. */
  var SH = null, CAM = null, REN = null, SCN = null, NS = 7, NL = 4, NU = 7, NP = NL + NU + 1, UP = [0, 1, 0];
  function most(p) { return p.S && p.S.held || 6; } function least(p) { return Math.max(1, most(p) - 3); }   // (never an empty hand: what is laid down is what came over the least)
  function newSheaf(key) {
    var T = window.THREE, p = take(key), s = { key: key, p: p, cut: least(p), last: false, lay: null, tick: 0, seen: 0, stems: [], sway: [0, 0, 0], vel: [0, 0, 0] };
    var R = rng(61 + KEYS.indexOf(key)); for (var i = 0; i < NS; i++) s.stems.push({ a: i * 2.39996, r: 0.0055 * Math.sqrt((i + 0.3) / NS), sp: [(R() - 0.5), (R() - 0.5), (R() - 0.5)], len: 0.82 + 0.3 * R(), c: i, yaw: (R() - 0.5) * 0.9, on: 0, low: 0, flip: R() < 0.5 });
    return s;
  }
  function meshSheaf(s) {
    var T = window.THREE, g = new T.BufferGeometry(), nv = NS * NP * 3, I = [], A = function (n, k) { var a = new T.BufferAttribute(new Float32Array(nv * n), n); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a.array; };
    s.P = A(3, 'position'); s.N = A(3, 'normal'); s.V = A(2, 'uv'); s.C = A(3, 'color'); A(2, 'aS');
    for (var i = 0; i < NS; i++) for (var j = 1; j < NP; j++) for (var c = 0; c < 2; c++) { var o = (i * NP + j - 1) * 3 + c; I.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } g.setIndex(I);
    var m = s.mesh = new T.InstancedMesh(g, s.p.mat, 1); m.setMatrixAt(0, new T.Matrix4()); m.setColorAt(0, new T.Color(1, 1, 1)); m.name = 'afkSheaf'; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.visible = false;
  }
  function freeSheaf() { if (!SH) return; if (SH.mesh) { if (SH.mesh.parent) SH.mesh.parent.remove(SH.mesh); SH.mesh.geometry.dispose(); SH.mesh.dispose(); } drop(SH.p); SH = null; }
  // nobody reaped in this frame: the sheaf is not shown, after 3 s let go of
  function putAway(v) { CAM = v.cam; REN = v.R; if (!SH) return; if (SH.tick) { SH.tick = 0; SH.idle = 0; return; } if (SH.mesh) SH.mesh.visible = false; SH.cut = least(SH.p); SH.lay = null; SH.last = false; SH.stems.forEach(function (q) { q.on = 0; }); SH.idle = (SH.idle || 0) + 1; if (SH.idle > 180) freeSheaf(); }
  function cut(tip, last) { if (!SH) return; SH.tipAt = [tip.x, tip.z]; SH.cut = Math.min(most(SH.p), SH.cut + 1); SH.last = !!last && SH.cut === most(SH.p); }
  function sheafInfo() { return SH && SH.mesh ? { on: SH.mesh.visible, plant: SH.key, cut: SH.cut, rooted: SH.stems.filter(function (q) { return q.low > 0.5; }).length, stems: SH.stems.filter(function (q) { return q.on > 0.5; }).length, gap: +(SH.gap || 0).toFixed(4) } : null; }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function unit(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  /* o: {fig, K2 (work3d's: gL the left grip, r.afkHands), ctx, t the stroke's seconds round the cut (null: not in one), on, dt} */
  function hold(o) {
    var T = window.THREE, key = o.ctx && (o.ctx.node || (o.ctx.mode === 'work' && !o.ctx.house ? 'herb' + (o.ctx.tier || 1) : null)), home = o.ctx && o.ctx.mode !== 'work', K2 = o.K2, Hd = K2.r && K2.r.afkHands; if (!SPEC[key] || !KIT || !Hd || !Hd.has(1)) return;
    if (SH && SH.key !== key) freeSheaf(); if (!SH) SH = newSheaf(key); var s = SH; s.tick = 1; if (s.p.ok !== 1) return;
    if (!s.mesh) meshSheaf(s);
    if (!s.sent) { var L0 = [s.p.tex]; if (REN && window.AFKPics && !window.AFKPics.send(REN, L0)) return; if (REN && CAM && !s.asked) { s.asked = true; var g0 = new T.Group(); g0.add(s.mesh); var sc = o.fig.h.object3D; while (sc.parent) sc = sc.parent; try { s.wait = Array.from(REN.compile(g0, CAM, sc)); } catch (e) { s.wait = []; } g0.remove(s.mesh); return; } if (s.wait && window.AFKPics && !window.AFKPics.linked(REN, s.wait)) return; s.sent = true; }
    var top = o.fig.h.object3D; var hero = top; while (top.parent) top = top.parent; if (s.mesh.parent !== top) top.add(s.mesh); s.mesh.visible = !!o.on; if (!o.on) return;
    var dt = Math.min(0.05, o.dt || 0), S = s.p.S, A = s.p.A, V = s.v3 || (s.v3 = new T.Vector3()), c = K2.gL.getWorldPosition(V).toArray(), D = Hd.line(1, V).toArray(), rot = hero.rotation.y, F = [Math.sin(rot), 0, Math.cos(rot)], gy = hero.position.y + (home ? 0.14 : 0);   // (at home the earth of the bed)
   
    var sz = Math.pow(Math.min(1.1, (o.fig.h.rig && o.fig.h.rig.dcH || K2.r.dcH || 0.86) / 0.86), 0.6); if (D[1] < 0) D = [-D[0], -D[1], -D[2]];
    // the wind and the hand's own motion in their heads: a damped spring behind the fist
    if (s.was && dt > 0) for (var q = 0; q < 3; q++) { var v = Math.max(-1.5, Math.min(1.5, (c[q] - s.was[q]) / dt)); s.vel[q] += (-s.sway[q] * 90 - s.vel[q] * 9 - (v - (s.pv ? s.pv[q] : v)) / Math.max(dt, 0.004) * 0.35 * Math.min(1, dt * 60)) * dt; s.sway[q] = Math.max(-0.12, Math.min(0.12, s.sway[q] + s.vel[q] * dt)); (s.pv = s.pv || [0, 0, 0])[q] = v; }
    s.was = c.slice();
    var t = o.t; if (s.last && t != null && (t > 0.5 || t < -0.1)) { s.lay = { u: 0, k: least(s.p), n: s.cut, from: c }; s.cut = s.lay.k; s.last = false; }
    if (s.lay) { s.lay.u += dt / 0.42; if (s.lay.u >= 1) { for (q = s.lay.k; q < s.lay.n; q++) s.stems[q].on = 0; s.lay = null; } }
    var view = CAM ? unit([CAM.position.x - c[0], CAM.position.y - c[1], CAM.position.z - c[2]]) : [0, 0.2, 0.98], Hh = (S.hold || S.h) * M * sz, nod = S.nod || 0.15;
    var end = unit([UP[0] + F[0] * (0.5 + nod * 0.5) + D[0] * 0.35, 0.95 - nod * 0.45 + D[1] * 0.35, F[2] * (0.5 + nod * 0.5) + D[2] * 0.35]), foot = s.tipAt || [c[0] - D[0] * 0.06, c[2] - D[2] * 0.09], rooted = !s.lay && t != null && t < 0, gap = 0;
    // (the foot is where the sickle comes, but never far out: the stems lean, they are not pulled over)
    var fx = foot[0] - c[0], fz = foot[1] - c[2], fl = Math.hypot(fx, fz), fm = 0.1 * sz; if (fl > fm) { fx *= fm / fl; fz *= fm / fl; }
    for (var i = 0; i < NS; i++) {
      var st = s.stems[i], laid = s.lay && i >= s.lay.k && i < s.lay.n, isCut = i < s.cut, isRoot = !isCut && !laid && rooted && i < s.cut + 2, k = 1 - Math.exp(-dt / 0.06);
      st.on += ((isCut || isRoot || laid ? 1 : 0) - st.on) * k; st.low += ((isRoot ? 1 : 0) - st.low) * (isRoot ? k : 1 - Math.exp(-dt / 0.03));
      var cell = A.st[st.c % A.st.length], H = Hh * st.len * Math.max(0.0001, st.on), ca = Math.cos(st.a), sa = Math.sin(st.a), e1 = unit([D[2], 0, -D[0]]), e2 = [D[1] * e1[2] - D[2] * e1[1], D[2] * e1[0] - D[0] * e1[2], D[0] * e1[1] - D[1] * e1[0]];
      var C = [0, 1, 2].map(function (n) { return c[n] + (e1[n] * ca + e2[n] * sa) * st.r; }), d0 = D, d1 = unit([end[0] + st.sp[0] * 0.55, end[1] + st.sp[1] * 0.25, end[2] + st.sp[2] * 0.55]), Hu = H * 0.74, pts = [], j;
      // below the fist: to the earth while it stands, a hand's breadth of cut stem after
      var lb = 0.052 * sz * (0.8 + 0.5 * st.len) * st.on, B1 = [C[0] - D[0] * lb, C[1] - D[1] * lb - lb * 0.35, C[2] - D[2] * lb], G = [C[0] + fx + ca * 0.02, gy - 0.004, C[2] + fz + sa * 0.02], mid = [C[0] - D[0] * lb * 0.6, C[1] - D[1] * lb * 0.6 - 0.01, C[2] - D[2] * lb * 0.6];
      for (j = 0; j < NL; j++) { var u = 1 - j / NL, a1 = mix3(C, B1, u), b1 = [0, 1, 2].map(function (n) { return C[n] * (1 - u) * (1 - u) + 2 * u * (1 - u) * mid[n] + u * u * G[n]; }); pts.push(mix3(a1, b1, st.low)); }
      var x = C.slice(); pts.push(C); for (j = 1; j <= NU; j++) { u = j / NU; var d = unit(mix3(d0, d1, sm(0.02, 0.6, u))); x = [x[0] + d[0] * Hu / NU, x[1] + d[1] * Hu / NU, x[2] + d[2] * Hu / NU]; pts.push([x[0] + s.sway[0] * u * u, x[1] + s.sway[1] * u * u * 0.4 - nod * 0.05 * u * u * u, x[2] + s.sway[2] * u * u]); }
      if (laid) { var e = s.lay.u, w = e * e * (3 - 2 * e), hm = home, dx = hm ? F[0] * 0.1 : (BUNDLE[0] - s.lay.from[0]) * 0.55, dz = hm ? F[2] * 0.1 : (BUNDLE[1] - s.lay.from[2]) * 0.55; pts = pts.map(function (P, n) { var o2 = s.lay.from, rel = [P[0] - C[0], P[1] - C[1], P[2] - C[2]], fy = 0.012 + gy + i * 0.002; return [o2[0] + dx * w + rel[0] + F[0] * rel[1] * w * 0.7, Math.max(fy, (o2[1] + rel[1]) * (1 - w * w) + fy * w * w), o2[2] + dz * w + rel[2] * (1 - w * 0.3)]; }); }
      gap = Math.max(gap, laid ? 0 : Math.hypot(pts[NL][0] - c[0], pts[NL][1] - c[1], pts[NL][2] - c[2]));
      var Wd = Hh * st.len * cell[4] * st.on, cu = [0, cell[5], 1], cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), vw = unit([view[0] * cy + view[2] * sy, view[1], view[2] * cy - view[0] * sy]);
      for (j = 0; j < NP; j++) {
        var P0 = pts[Math.max(0, j - 1)], P1 = pts[Math.min(NP - 1, j + 1)], tg = [P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]], sd = unit([tg[1] * vw[2] - tg[2] * vw[1], tg[2] * vw[0] - tg[0] * vw[2], tg[0] * vw[1] - tg[1] * vw[0]]), vv = j < NL ? 0.26 * j / NL : 0.26 + 0.74 * (j - NL) / NU, nr = Math.abs(j - NL) < 1 ? 0.3 : j < NL ? 0.55 : Math.min(1, 0.3 + (j - NL) * 0.3), b = (i * NP + j) * 3;
        for (var m = 0; m < 3; m++) { var wd = (cu[m] - cell[5]) * Wd * nr, bk = -0.2 * Math.abs(wd), n3 = (b + m) * 3, n2 = (b + m) * 2, nn = unit([vw[0] * 0.5 + sd[0] * (m - 1) * 0.4, vw[1] * 0.4 + 0.6, vw[2] * 0.5 + sd[2] * (m - 1) * 0.4]);
          for (q = 0; q < 3; q++) { s.P[n3 + q] = pts[j][q] + sd[q] * wd + vw[q] * bk; s.N[n3 + q] = nn[q]; s.C[n3 + q] = 0.85 + 0.25 * vv; }
          // (across: only as much of the picture as the card is wide there)
          s.V[n2] = cell[0] + (cell[2] - cell[0]) * (cell[5] + (cu[m] - cell[5]) * (nr < 1 ? 0.45 + 0.55 * nr : 1)); s.V[n2 + 1] = cell[3] + (cell[1] - cell[3]) * vv; }
      }
    }
    s.gap = gap; var At = s.mesh.geometry.attributes; At.position.needsUpdate = At.normal.needsUpdate = At.uv.needsUpdate = At.color.needsUpdate = true;
  }

  window.AFKPlants = { create: create, KEYS: KEYS, SPEC: SPEC, load: load, bed: bed, bundle: bundle, hold: hold, cut: cut, pending: function () { return !!(NOW && NOW.pending); },
    chip: function (key) { var A = window.AFKArt && window.AFKArt['plant_' + key]; return A && A.chip || 0x9ad070; } };
})();
