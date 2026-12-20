/* Depthcrawl Heroes - src/map3d.js : the 3D adventure map (window.DHMap3D).
   Built with three.js through DC3D (renderer, lights, scenery, creatures, heroes). One tile = one unit, tile (x, y)
   is centred on world (x + 0.5, 0, y + 0.5); y on the map grows toward +z.

   var view = DHMap3D.create(container, { onClick(x, y, ev), onHover(x, y, clientX, clientY), onDragStart() });
   view.load(st)                 build the terrain and every object for a game state (async: resolves when the land is up)
   view.sync(st)                 add/remove/update objects and heroes after the state changed (flags, captures, deaths)
   view.select(heroId)           the gold ring under a hero
   view.showReach(list) / view.showPath(path) / view.clearPath()
   view.moveHero(heroId, path, msPerStep) -> Promise   walks the figure tile by tile with its walk clip
   view.focus(x, y, instant) / view.rotate(+1|-1) / view.zoomBy(f) / view.screenOf(x, y) -> {x, y}
   view.drawMinimap(canvas) / view.minimapClick(canvas, ev) -> {x, y}
   view.setPaused(bool) / view.dispose()                                                                         */
(function (root) {
  'use strict';
  var T = null;

  // ---------------------------------------------------------------- terrain look
  // base colour (0..255) per terrain, and a height target for the ground mesh
  var TC = {
    grass: [64, 80, 40], forest: [44, 54, 30], deadland: [84, 78, 68], lava: [44, 33, 29], rough: [112, 92, 64],
    sand: [190, 162, 110], rock: [70, 64, 72], snow: [214, 222, 232], swamp: [54, 62, 40], water: [26, 42, 50], mountain: [98, 90, 80]
  };
  var TH = { water: -0.26, mountain: 0.32, rough: 0.03, snow: 0.02 };
  var TKEYS = Object.keys(TC);
  var TREE_K = 0.3;     // the shire's trees are built for a closer camera: about a tile and a half high here

  // ---------------------------------------------------------------- noise
  function hash2(x, y, s) { var h = (x * 374761393 + y * 668265263 + (s | 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h = h ^ (h >>> 16); return (h >>> 0) / 4294967296; }
  function vnoise(x, y, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y, s, oct) { var v = 0, a = 0.5, f = 1, n = 0; for (var i = 0; i < (oct || 3); i++) { v += a * vnoise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2.03; } return v / n; }
  // DC3D turns three's colour management off (as the game does): material colours are linear, so sRGB picks go through L()
  function L(c) { return new T.Color(c).convertSRGBToLinear(); }
  function LF(c) { return L(c).multiplyScalar(0.7); }      // cloth in the player's colour, a little deeper so the sun does not bleach it
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }

  // per-pixel detail of a terrain at tile coords (u, v): returns a brightness/colour tweak into out [r, g, b]
  function detail(t, u, v, out) {
    var c = TC[t], n = fbm(u * 1.3, v * 1.3, 3, 3), f = vnoise(u * 9, v * 9, 11), k = 0.82 + n * 0.36, r = c[0], g = c[1], b = c[2];
    switch (t) {
      case 'grass': { var dry = smooth(0.55, 0.75, fbm(u * 0.5, v * 0.5, 41, 2)); r = r + dry * 30; g = g + dry * 12; b = b + dry * 4; k *= 0.94 + f * 0.1; break; }
      case 'forest': { var nd = smooth(0.4, 0.7, fbm(u * 2, v * 2, 13, 2)); r += nd * 20; g += nd * 6; k *= 0.94 + f * 0.1; break; }
      case 'deadland': { var ash = smooth(0.45, 0.7, fbm(u * 0.8, v * 0.8, 7, 2)); r -= ash * 14; g -= ash * 12; b -= ash * 8; k *= 0.95 + f * 0.08; break; }
      case 'lava': { k *= 0.9 + f * 0.12; break; }
      case 'rough': { var dk = smooth(0.4, 0.65, fbm(u * 1.6, v * 1.6, 23, 2)); r -= dk * 18; g -= dk * 14; b -= dk * 8; break; }
      case 'sand': { k *= 0.97 + 0.05 * Math.sin(u * 6 + v * 2.3 + n * 6); break; }
      case 'rock': { var li = smooth(0.62, 0.8, fbm(u * 1.7, v * 1.7, 61, 2)); g += li * 14; r -= li * 4; k *= 0.95 + f * 0.08; break; }
      case 'snow': { k = 0.92 + n * 0.1; b += 6; break; }
      case 'swamp': { var pd = fbm(u * 1.1, v * 1.1, 71, 3); var wet = smooth(0.44, 0.38, pd); r = r * (1 - wet) + 30 * wet; g = g * (1 - wet) + 40 * wet; b = b * (1 - wet) + 38 * wet; break; }
      case 'water': { k = 0.8 + n * 0.3; break; }
      case 'mountain': { k *= 0.85 + f * 0.3; break; }
    }
    out[0] = r * k; out[1] = g * k; out[2] = b * k;
  }

  // ---------------------------------------------------------------- materials made once
  var MATS = null;
  function mats() {
    if (MATS) return MATS;
    var M = {};
    M.flagGeo = (function () { var g = new T.PlaneGeometry(0.26, 0.17, 8, 3); g.translate(0.13, 0, 0); return g; })();
    M.pole = new T.MeshPhongMaterial({ color: L(0x3a2a1a), shininess: 10 });
    M.gold = new T.MeshPhongMaterial({ color: L(0xb88420), specular: L(0x8a6a30), shininess: 50 });
    M.wood = new T.MeshLambertMaterial({ color: L(0x6b4a2a) });
    M.woodDark = new T.MeshLambertMaterial({ color: L(0x3e2a18) });
    M.roofDark = new T.MeshLambertMaterial({ color: L(0x3a2c22) });
    M.ore = new T.MeshPhongMaterial({ color: L(0x55524e), specular: L(0x998877), shininess: 30 });
    M.crystal = new T.MeshPhongMaterial({ color: L(0xc060e0), emissive: L(0x401058), specular: L(0xffffff), shininess: 120, transparent: true, opacity: 0.92 });
    M.dark = new T.MeshBasicMaterial({ color: L(0x080605) });
    M.ring = new T.MeshBasicMaterial({ color: L(0xf0cd78), transparent: true, opacity: 0.85, depthWrite: false });
    M.reach = new T.MeshBasicMaterial({ color: L(0xfff0c0), transparent: true, opacity: 0.07, depthWrite: false });
    M.hover = new T.MeshBasicMaterial({ color: L(0xfff0c0), transparent: true, opacity: 0.25, depthWrite: false });
    M.path = new T.MeshBasicMaterial({ color: L(0xffffff), transparent: true, opacity: 0.95, depthWrite: false });
    MATS = M; return M;
  }
  function stoneMat(f) {
    var S = {
      kingdom: [0xcfc4ae, 0x2f4a8a], undead: [0x6a6e66, 0x2a2a30], inferno: [0x3a3030, 0x5a1a12], horde: [0x7a6248, 0x4a3020],
      wilds: [0x6d6a58, 0x2f5a2a], sands: [0xd8b884, 0x9a6a30], deep: [0x5a5266, 0x3a2f56], peaks: [0xc4d2dc, 0x5a7890]
    }[f] || [0xaaaaaa, 0x444444];
    var key = 'stone:' + f;
    if (!MATS[key]) {
      var m; try { m = DC3D.scenery.material('dungeon', 'wall', { tag: 'dh-' + f }); m = m.clone(); } catch (e) { m = new T.MeshPhongMaterial(); }
      m.color = L(S[0]); MATS[key] = m;
      MATS['roof:' + f] = new T.MeshPhongMaterial({ color: L(S[1]), shininess: 18 });
    }
    return { stone: MATS[key], roof: MATS['roof:' + f] };
  }

  // ---------------------------------------------------------------- building pieces
  function mesh(geo, mat, x, y, z, cast) { var m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = cast !== false; m.receiveShadow = true; return m; }
  function rbox(w, h, d, r) { try { return DC3D.scenery.rbox(w, h, d, r == null ? Math.min(w, h, d) * 0.12 : r); } catch (e) { return new T.BoxGeometry(w, h, d); } }
  var GEO = {};
  function geo(k, make) { return GEO[k] || (GEO[k] = make()); }
  function tower(mats_, r, h, roofKind, roofH) {
    var g = new T.Group();
    g.add(mesh(geo('tw' + r + h, function () { return new T.CylinderGeometry(r, r * 1.08, h, 14); }), mats_.stone, 0, h / 2, 0));
    if (roofKind === 'cone') g.add(mesh(geo('cone' + r + roofH, function () { return new T.ConeGeometry(r * 1.35, roofH, 14); }), mats_.roof, 0, h + roofH / 2, 0));
    else if (roofKind === 'spike') {
      g.add(mesh(geo('ring' + r, function () { return new T.CylinderGeometry(r * 1.2, r * 1.2, 0.05, 14); }), mats_.stone, 0, h + 0.02, 0));
      for (var i = 0; i < 5; i++) { var a = i / 5 * Math.PI * 2; var s = mesh(geo('spk' + r, function () { return new T.ConeGeometry(r * 0.22, r * 1.6, 6); }), mats_.roof, Math.cos(a) * r, h + r * 0.8, Math.sin(a) * r); s.rotation.z = Math.cos(a) * 0.3; s.rotation.x = -Math.sin(a) * 0.3; g.add(s); }
    } else if (roofKind === 'dome') g.add(mesh(geo('dome' + r, function () { return new T.SphereGeometry(r * 1.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); }), mats_.roof, 0, h, 0));
    else {
      g.add(mesh(geo('ring' + r, function () { return new T.CylinderGeometry(r * 1.2, r * 1.2, 0.05, 14); }), mats_.stone, 0, h + 0.02, 0));
      for (var j = 0; j < 6; j++) { var b = j / 6 * Math.PI * 2; g.add(mesh(rbox(r * 0.4, r * 0.45, r * 0.4), mats_.stone, Math.cos(b) * r, h + 0.04 + r * 0.22, Math.sin(b) * r)); }
    }
    return g;
  }
  function wallSeg(mats_, len, h, th, wood) {
    var g = new T.Group();
    if (wood) {
      var n = Math.max(3, Math.round(len / 0.07));
      for (var i = 0; i < n; i++) { var x = -len / 2 + (i + 0.5) * len / n, hh = h * (0.9 + ((i * 7) % 3) * 0.06); g.add(mesh(geo('log' + hh.toFixed(3), function () { return new T.CylinderGeometry(0.032, 0.036, hh, 6); }), MATS.wood, x, hh / 2, 0)); var tip = mesh(geo('logt', function () { return new T.ConeGeometry(0.032, 0.06, 6); }), MATS.wood, x, hh + 0.03, 0); g.add(tip); }
      return g;
    }
    g.add(mesh(rbox(len, h, th), mats_.stone, 0, h / 2, 0));
    var m = Math.max(2, Math.floor(len / 0.09));
    for (var k = 0; k < m; k++) g.add(mesh(rbox(len / m * 0.55, 0.05, th * 1.05), mats_.stone, -len / 2 + (k + 0.5) * len / m, h + 0.025, 0));
    return g;
  }
  function flag(color) {
    var M = mats(), g = new T.Group();
    g.add(mesh(geo('pole', function () { return new T.CylinderGeometry(0.008, 0.01, 0.42, 5); }), M.pole, 0, 0.21, 0));
    var fg = M.flagGeo.clone(), fm = new T.MeshLambertMaterial({ color: LF(color), side: T.DoubleSide });
    var f = mesh(fg, fm, 0, 0.33, 0, true); g.add(f);
    g.userData.flag = { mesh: f, base: fg.attributes.position.array.slice(), phase: Math.random() * 6 };
    return g;
  }
  function setFlagColor(g, color) { g.traverse(function (o) { if (o.userData.flag) o.userData.flag.mesh.material.color.copy(LF(color)); }); }

  // a castle in the faction's style, gate toward +z, centred a little behind the town tile
  function makeTown(f, color) {
    var g = new T.Group(), M = mats(), sm = stoneMat(f);
    var style = {
      kingdom: { roof: 'cone', keepRoof: 'cone', wood: false, wallH: 0.26 }, undead: { roof: 'spike', keepRoof: 'spike', wood: false, wallH: 0.28 },
      inferno: { roof: 'spike', keepRoof: 'spike', wood: false, wallH: 0.24 }, horde: { roof: 'cone', keepRoof: 'crenel', wood: true, wallH: 0.26 },
      wilds: { roof: 'cone', keepRoof: 'cone', wood: true, wallH: 0.22 }, sands: { roof: 'dome', keepRoof: 'dome', wood: false, wallH: 0.24 },
      deep: { roof: 'crenel', keepRoof: 'crenel', wood: false, wallH: 0.3 }, peaks: { roof: 'cone', keepRoof: 'cone', wood: false, wallH: 0.26 }
    }[f] || { roof: 'cone', keepRoof: 'cone', wood: false, wallH: 0.26 };
    var S = 0.66, H = style.wallH, th = 0.08, cz = -0.32;
    var walls = new T.Group(); walls.position.z = cz; g.add(walls);
    // back and side walls, and the front wall in two halves around the gate
    var w1 = wallSeg(sm, S * 2, H, th, style.wood); w1.position.set(0, 0, -S); walls.add(w1);
    var w2 = wallSeg(sm, S * 2, H, th, style.wood); w2.position.set(-S, 0, 0); w2.rotation.y = Math.PI / 2; walls.add(w2);
    var w3 = wallSeg(sm, S * 2, H, th, style.wood); w3.position.set(S, 0, 0); w3.rotation.y = Math.PI / 2; walls.add(w3);
    var fl = wallSeg(sm, S - 0.16, H, th, style.wood); fl.position.set(-(S + 0.16) / 2, 0, S); walls.add(fl);
    var fr = wallSeg(sm, S - 0.16, H, th, style.wood); fr.position.set((S + 0.16) / 2, 0, S); walls.add(fr);
    // the gatehouse
    var gh = new T.Group(); gh.position.set(0, 0, S); walls.add(gh);
    gh.add(mesh(rbox(0.36, H + 0.12, 0.16), sm.stone, 0, (H + 0.12) / 2, 0));
    gh.add(mesh(geo('gate', function () { var s = new T.Shape(); s.moveTo(-0.075, 0); s.lineTo(0.075, 0); s.lineTo(0.075, 0.13); s.absarc(0, 0.13, 0.075, 0, Math.PI, false); s.lineTo(-0.075, 0); return new T.ShapeGeometry(s, 10); }), M.dark, 0, 0.001, 0.082, false));
    for (var gi = -1; gi <= 1; gi += 2) { var gt = tower(sm, 0.075, H + 0.2, style.roof, 0.16); gt.position.set(gi * 0.2, 0, 0.02); gh.add(gt); }
    // corner towers
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { var t = tower(sm, 0.1, H + 0.18, style.roof, 0.22); t.position.set(c[0] * S, 0, c[1] * S); walls.add(t); });
    // the keep and its high tower
    var keep = new T.Group(); keep.position.set(0, 0, -0.12); walls.add(keep);
    keep.add(mesh(rbox(0.5, 0.42, 0.42), sm.stone, 0, 0.21, 0));
    if (style.keepRoof === 'cone' || style.keepRoof === 'spike') {
      keep.add(mesh(geo('kroof', function () { var gg = new T.CylinderGeometry(0.02, 0.36, 0.26, 4, 1); gg.rotateY(Math.PI / 4); gg.scale(1.0, 1, 0.85); return gg; }), sm.roof, 0, 0.55, 0));
    } else if (style.keepRoof === 'dome') keep.add(mesh(geo('kdome', function () { return new T.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); }), sm.roof, 0, 0.42, 0));
    else for (var ci = 0; ci < 4; ci++) keep.add(mesh(rbox(0.1, 0.07, 0.42), sm.stone, -0.2 + ci * 0.133, 0.45, 0));
    var ht = tower(sm, 0.13, 0.95, style.keepRoof === 'crenel' ? 'crenel' : style.keepRoof, 0.34); ht.position.set(0.18, 0, -0.18); keep.add(ht);
    // banners in the owner's colour on the gate and the high tower
    var fl1 = flag(color); fl1.position.set(0.18, 0.95 + (style.keepRoof === 'crenel' ? 0.08 : 0.3), -0.18); keep.add(fl1);
    var fl2 = flag(color); fl2.position.set(-0.2, H + 0.2 + 0.14, 0.02); fl2.scale.setScalar(0.7); gh.add(fl2);
    var fl3 = flag(color); fl3.position.set(0.2, H + 0.2 + 0.14, 0.02); fl3.scale.setScalar(0.7); gh.add(fl3);
    // a few houses inside the walls
    for (var hi = 0; hi < 3; hi++) {
      var hx = [-0.38, -0.36, 0.38][hi], hz = [0.25, -0.38, 0.28][hi];
      var hs = new T.Group(); hs.position.set(hx, 0, hz); hs.rotation.y = hi * 0.7;
      hs.add(mesh(rbox(0.2, 0.14, 0.16), style.wood ? M.wood : sm.stone, 0, 0.07, 0));
      hs.add(mesh(geo('hroof', function () { var gg = new T.CylinderGeometry(0.01, 0.16, 0.12, 4, 1); gg.rotateY(Math.PI / 4); gg.scale(1.0, 1, 0.8); return gg; }), style.wood ? M.roofDark : sm.roof, 0, 0.2, 0));
      walls.add(hs);
    }
    // braziers at the gate
    try { [-1, 1].forEach(function (s) { var b = DC3D.scenery.furn('brazier'); b.scale.setScalar(0.2); b.position.set(s * 0.3, 0, S + 0.14); walls.add(b); if (b.userData.anim) g.userData.anims = (g.userData.anims || []).concat([b]); }); } catch (e) { }
    if (f === 'inferno') { var gl = new T.PointLight(0xff6a20, 0.8, 2.2, 2); gl.position.set(0, 0.5, cz); g.add(gl); }
    g.userData.flags = [fl1, fl2, fl3];
    g.scale.setScalar(1.35); g.position.z = -0.15;
    return g;
  }

  function makeMine(res) {
    var g = new T.Group(), M = mats();
    // a rocky knoll with the mine mouth, a timber frame and a heap of what it yields
    if (!MATS.mineRock) MATS.mineRock = DC3D.scenery.boulder(1, 3, { color: '#7a7268' }).material;
    var rock = new T.Mesh(MATS.rockShapes ? MATS.rockShapes[res.length % 4] : DC3D.scenery.rockGeo(3), MATS.mineRock);
    rock.scale.set(0.42, 0.3, 0.32); rock.position.set(0, 0.12, -0.18); rock.castShadow = rock.receiveShadow = true; g.add(rock);
    g.add(mesh(rbox(0.22, 0.2, 0.04), M.dark, 0, 0.1, 0.1, false));
    g.add(mesh(rbox(0.035, 0.24, 0.035), M.wood, -0.13, 0.12, 0.13)); g.add(mesh(rbox(0.035, 0.24, 0.035), M.wood, 0.13, 0.12, 0.13));
    g.add(mesh(rbox(0.32, 0.04, 0.05), M.wood, 0, 0.25, 0.13));
    var shed = new T.Group(); shed.position.set(0.3, 0, 0.12); shed.rotation.y = -0.4; g.add(shed);
    shed.add(mesh(rbox(0.2, 0.16, 0.18), M.wood, 0, 0.08, 0));
    shed.add(mesh(geo('hroof', function () { var gg = new T.CylinderGeometry(0.01, 0.16, 0.12, 4, 1); gg.rotateY(Math.PI / 4); gg.scale(1.0, 1, 0.8); return gg; }), M.roofDark, 0, 0.22, 0));
    var heap = makePile(res, 0.6); heap.position.set(-0.24, 0, 0.26); g.add(heap);
    try { [['barrel', 0.36, -0.05, 0.12], ['crate', -0.36, 0.0, 0.13], ['sacks', 0.12, 0.3, 0.12]].forEach(function (q, i) { var pr = DC3D.scenery.prop(q[0], 7 + i); var bb = new T.Box3().setFromObject(pr), sz = bb.getSize(new T.Vector3()); pr.scale.setScalar(q[3] / Math.max(sz.x, sz.y, sz.z, 0.01)); pr.position.set(q[1], 0, q[2]); pr.rotation.y = i * 1.3; g.add(pr); }); } catch (e) { }
    var fg = flag(0xb8b0a0); fg.position.set(0.16, 0.25, 0.13); g.add(fg); g.userData.flags = [fg];
    return g;
  }

  function makePile(res, k) {
    var g = new T.Group(), M = mats(), R = rng(res.length * 31 + 7), i;
    k = k || 1;
    if (res === 'gold') {
      for (i = 0; i < 9; i++) { var c = mesh(geo('coin', function () { return new T.CylinderGeometry(0.035, 0.035, 0.012, 12); }), M.gold, (R() - 0.5) * 0.14, 0.006 + Math.floor(i / 3) * 0.013, (R() - 0.5) * 0.14); c.rotation.set((R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4); g.add(c); }
      var sack = mesh(geo('sack', function () { var s = new T.SphereGeometry(0.07, 10, 8); s.scale(1, 1.15, 1); return s; }), new T.MeshLambertMaterial({ color: L(0x8a6a42) }), 0.08, 0.075, -0.06); g.add(sack);
      g.add(mesh(geo('coinpile', function () { return new T.ConeGeometry(0.09, 0.06, 12); }), M.gold, -0.05, 0.03, 0.04));
    } else if (res === 'wood') {
      for (i = 0; i < 6; i++) { var lg = mesh(geo('lg', function () { var gg = new T.CylinderGeometry(0.028, 0.03, 0.3, 8); gg.rotateZ(Math.PI / 2); return gg; }), M.wood, 0, 0.03 + Math.floor(i / 3) * 0.05, (i % 3 - 1) * 0.06 + (Math.floor(i / 3) ? 0.03 : 0)); lg.rotation.y = (R() - 0.5) * 0.2; g.add(lg); }
    } else if (res === 'ore') {
      for (i = 0; i < 5; i++) { var o = new T.Mesh(DC3D.scenery.rockGeo(i + 11), M.ore); var s = 0.05 + R() * 0.04; o.scale.set(s, s * 0.8, s); o.position.set((R() - 0.5) * 0.18, s * 0.6, (R() - 0.5) * 0.16); o.castShadow = true; g.add(o); }
    } else {
      for (i = 0; i < 5; i++) { var cg = geo('cry', function () { return DC3D.scenery.crystal(); }); var cm = mesh(cg, M.crystal, (R() - 0.5) * 0.14, 0, (R() - 0.5) * 0.14); cm.scale.setScalar(0.8 + R() * 0.8); cm.rotation.set((R() - 0.5) * 0.6, R() * 6, (R() - 0.5) * 0.6); g.add(cm); }
    }
    g.scale.setScalar(k * 1.7);
    return g;
  }
  var _glowTex = null;
  function glowTex() {
    if (_glowTex) return _glowTex;
    var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    _glowTex = new T.CanvasTexture(cv); return _glowTex;
  }
  function makeChest() {
    var g = new T.Group();
    /* hand-built (the scenery chest is ~40k triangles and its point light recompiled every material): a plank box, a rounded lid, iron bands, a gold glow */
    var M = mats(), c = new T.Group(); c.rotation.y = 0.5; g.add(c);
    c.add(mesh(rbox(0.28, 0.13, 0.18), M.wood, 0, 0.065, 0));
    c.add(mesh(geo('chestlid', function () { var gg = new T.CylinderGeometry(0.09, 0.09, 0.28, 14, 1, false, 0, Math.PI); gg.rotateZ(Math.PI / 2); gg.rotateX(-Math.PI / 2); gg.scale(1, 0.55, 1); return gg; }), M.wood, 0, 0.13, 0));
    if (!M.iron) M.iron = new T.MeshStandardMaterial({ color: L(0x3a3632), metalness: 0.7, roughness: 0.45 });
    [-0.1, 0.1].forEach(function (x) { c.add(mesh(rbox(0.025, 0.14, 0.19), M.iron, x, 0.07, 0)); var band = mesh(geo('chestband', function () { var gg = new T.TorusGeometry(0.095, 0.009, 4, 12, Math.PI); gg.rotateY(Math.PI / 2); gg.scale(1, 0.55, 1); return gg; }), M.iron, x, 0.13, 0); c.add(band); });
    c.add(mesh(rbox(0.04, 0.05, 0.02), M.gold, 0, 0.12, 0.095));
    var glow = new T.Mesh(geo('chestglow', function () { return new T.CircleGeometry(0.3, 20); }), new T.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending, map: glowTex() }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; g.add(glow);
    return g;
  }

  // ---------------------------------------------------------------- the view
  function create(container, opts) {
    T = root.THREE; opts = opts || {};
    if (!T || !root.DC3D || !DC3D.supported()) { container.innerHTML = '<div style="padding:40px;text-align:center;color:#c9a">3D is not available in this browser.</div>'; return null; }
    var renderer = DC3D.renderer({ antialias: true, shadows: true, alpha: false });
    renderer.setClearColor(0x0b0907, 1);
    container.appendChild(renderer.domElement);
    var scene = new T.Scene();
    scene.fog = new T.Fog(L(0x0b0907), 14, 30);
    var camera = new T.PerspectiveCamera(34, 1, 0.1, 200);
    var LT = DC3D.lights(scene, { shadow: true, shadowSize: 2048, shadowRadius: 9 });
    LT.hemi.intensity = 0.62; LT.key.intensity = 1.25; LT.rim.intensity = 0.45;
    scene.add(LT.key.target);
    var M = mats();

    var V = {
      st: null, renderer: renderer, scene: scene, camera: camera, w: 0, h: 0, paused: false,
      objs: {}, heroes: {}, sel: null, land: new T.Group(), dyn: new T.Group(),
      cam: { x: 0, z: 0, tx: 0, tz: 0, dist: 11, tdist: 11, yaw: Math.PI / 4, tyaw: Math.PI / 4, rot: 0, pitch: 0.92 },
      heights: null, hw: 0, sub: 4, anims: [], flags: [], waterTex: null, lavaMat: null, clock: 0
    };
    scene.add(V.land); scene.add(V.dyn);

    // ------------------------------------------------ sizing and the loop
    function resize() {
      var w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
      if (w === V.w && h === V.h) return;
      if (!V.w) { V.cam.tdist = V.cam.dist = w < h ? 17 : 11; }     /* a phone held upright sees less across: start further out */
      V.w = w; V.h = h;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    var last = performance.now(), raf = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (V.paused || !V.st) return;
      resize(); V.clock += dt;
      var c = V.cam, e = 1 - Math.pow(0.002, dt);
      c.x += (c.tx - c.x) * e; c.z += (c.tz - c.z) * e; c.dist += (c.tdist - c.dist) * e;
      var dy = c.tyaw - c.yaw; c.yaw += dy * e;
      placeCamera();
      DC3D.scenery.tick(V.clock);
      if (V.grass) V.grass.visible = c.dist < 7.5;   /* the blades read as specks from high up */
      // figures near the camera animate; far ones stay posed
      var R2 = Math.pow(c.dist * 1.6, 2);
      function upd(r) { if (!r.handle) return; var p = r.group.position; if ((p.x - c.x) * (p.x - c.x) + (p.z - c.z) * (p.z - c.z) < R2) r.handle.update(dt); }
      for (var k in V.objs) { var o = V.objs[k]; if (o.handle) upd(o); if (o.guardH) upd({ handle: o.guardH, group: o.group }); }
      for (var hk in V.heroes) upd(V.heroes[hk]);
      // flags, braziers, water, lava
      for (var i = 0; i < V.flags.length; i++) waveFlag(V.flags[i], V.clock);
      for (var j = 0; j < V.anims.length; j++) { var a = V.anims[j]; try { a.userData.anim(V.clock, j); } catch (er) { } }
      if (V.waterTex) { V.waterTex.offset.x = V.clock * 0.012; V.waterTex.offset.y = V.clock * 0.007; }
      if (V.lavaMat) V.lavaMat.emissiveIntensity = 0.85 + 0.25 * Math.sin(V.clock * 1.7);
      if (V.ring) { V.ring.rotation.z += dt * 0.6; V.ring.material.opacity = 0.6 + 0.3 * Math.sin(V.clock * 3); }
      if (V.walkers) V.walkers.forEach(function (fn) { fn(dt); });
      renderer.render(scene, camera);
    }
    function placeCamera() {
      var c = V.cam; c.pitch = 0.72 + clamp((c.dist - 4) / 26, 0, 1) * 0.36;
      var cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      var gy = groundY(c.x, c.z);
      camera.position.set(c.x + Math.sin(c.yaw) * cp * c.dist, gy + sp * c.dist, c.z + Math.cos(c.yaw) * cp * c.dist);
      camera.lookAt(c.x, gy, c.z); camera.updateMatrixWorld();
      scene.fog.near = c.dist * 1.25; scene.fog.far = c.dist * 2.9;
      // the sun's shadow box follows what the camera looks at
      var r = clamp(c.dist * 0.95, 6, 22), s = LT.key.shadow.camera;
      if (s.right !== r) { s.left = -r; s.right = r; s.top = r; s.bottom = -r; s.far = 60; s.updateProjectionMatrix(); }
      LT.key.position.set(c.x + 7, 12, c.z + 9); LT.key.target.position.set(c.x, 0, c.z);
      LT.rim.position.set(c.x - 4.5, 4.2, c.z - 6);
    }
    function waveFlag(fl, t) {
      var u = fl.userData.flag, pos = u.mesh.geometry.attributes.position, a = pos.array, b = u.base;
      for (var i = 0; i < a.length; i += 3) { var x = b[i]; a[i + 2] = b[i + 2] + Math.sin(t * 5 + x * 22 + u.phase) * 0.025 * (x / 0.26); }
      pos.needsUpdate = true;
    }
    raf = requestAnimationFrame(frame);
    addEventListener('resize', resize);

    // ------------------------------------------------ the ground
    function tileT(x, y) { var st = V.st; x = clamp(x, 0, st.map.w - 1); y = clamp(y, 0, st.map.h - 1); return st.map.terrain[y * st.map.w + x]; }
    function groundY(x, z) {
      var H = V.heights; if (!H) return 0;
      var s = V.sub, gx = clamp(x * s, 0, V.hw - 1.001), gz = clamp(z * s, 0, V.hw - 1.001), ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, W = V.hw;
      var a = H[iz * W + ix], b = H[iz * W + ix + 1], c = H[(iz + 1) * W + ix], d = H[(iz + 1) * W + ix + 1];
      return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
    }
    V.groundY = groundY;

    function buildGround(st) {
      var w = st.map.w, h = st.map.h, s = V.sub, W = w * s + 1, Hh = h * s + 1, seed = st.seed | 0;
      V.hw = W;
      // heights: per-tile targets blended between tile centres, plus a little noise
      var H = new Float32Array(W * Hh);
      for (var j = 0; j < Hh; j++) for (var i = 0; i < W; i++) {
        var u = i / s, v = j / s, uu = u - 0.5, vv = v - 0.5, ix = Math.floor(uu), iy = Math.floor(vv), fx = smooth(0, 1, uu - ix), fy = smooth(0, 1, vv - iy);
        var hh = function (x, y) { return TH[tileT(x, y)] || 0; };
        var base = hh(ix, iy) * (1 - fx) * (1 - fy) + hh(ix + 1, iy) * fx * (1 - fy) + hh(ix, iy + 1) * (1 - fx) * fy + hh(ix + 1, iy + 1) * fx * fy;
        var t = tileT(Math.floor(u - 1e-6), Math.floor(v - 1e-6));
        var amp = t === 'mountain' ? 0.25 : t === 'rough' ? 0.05 : t === 'water' ? 0.02 : 0.018;
        H[j * W + i] = base + (fbm(u * 0.9, v * 0.9, seed + 5, 3) - 0.5) * amp * 2;
      }
      V.heights = H;
      var g = new T.PlaneGeometry(w, h, w * s, h * s); g.rotateX(-Math.PI / 2); g.translate(w / 2, 0, h / 2);
      var pos = g.attributes.position;
      for (var k = 0; k < pos.count; k++) { var px = pos.getX(k), pz = pos.getZ(k); pos.setY(k, H[Math.round(pz * s) * W + Math.round(px * s)]); }
      g.computeVertexNormals();
      // the texture: per-pixel blends of the terrain details between tiles, roads painted on top
      var ppt = w > 40 ? 24 : 32, cw = w * ppt, chh = h * ppt;
      var cv = document.createElement('canvas'); cv.width = cw; cv.height = chh;
      var cx = cv.getContext('2d'), img = cx.createImageData(cw, chh), d = img.data;
      var ev = document.createElement('canvas'); ev.width = cw; ev.height = chh;
      var ex = ev.getContext('2d'), eimg = ex.createImageData(ev.width, ev.height), ed = eimg.data;
      var hasLava = st.map.terrain.indexOf('lava') >= 0;
      var col = [0, 0, 0], acc = [0, 0, 0];
      for (var py = 0; py < chh; py++) for (var px2 = 0; px2 < cw; px2++) {
        var U = px2 / ppt, Vv = py / ppt;
        var wx = U + (vnoise(U * 1.7, Vv * 1.7, seed) - 0.5) * 0.55, wy = Vv + (vnoise(U * 1.7, Vv * 1.7, seed + 9) - 0.5) * 0.55;
        var bx = wx - 0.5, by = wy - 0.5, tx = Math.floor(bx), ty = Math.floor(by);
        var fx2 = smooth(0.15, 0.85, bx - tx), fy2 = smooth(0.15, 0.85, by - ty);
        var t00 = tileT(tx, ty), t10 = tileT(tx + 1, ty), t01 = tileT(tx, ty + 1), t11 = tileT(tx + 1, ty + 1);
        var o = (py * cw + px2) * 4;
        if (t00 === t10 && t00 === t01 && t00 === t11) { detail(t00, U, Vv, col); d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; }
        else {
          acc[0] = acc[1] = acc[2] = 0;
          var ws = [(1 - fx2) * (1 - fy2), fx2 * (1 - fy2), (1 - fx2) * fy2, fx2 * fy2], ts = [t00, t10, t01, t11];
          for (var q = 0; q < 4; q++) { if (ws[q] < 0.001) continue; detail(ts[q], U, Vv, col); acc[0] += col[0] * ws[q]; acc[1] += col[1] * ws[q]; acc[2] += col[2] * ws[q]; }
          // a pale shore line where land meets water
          var wW = 0; for (q = 0; q < 4; q++) if (ts[q] === 'water') wW += ws[q];
          if (wW > 0.25 && wW < 0.75) { var sh = 1 - Math.abs(wW - 0.5) * 4; acc[0] += sh * 40; acc[1] += sh * 34; acc[2] += sh * 20; }
          d[o] = acc[0]; d[o + 1] = acc[1]; d[o + 2] = acc[2];
        }
        d[o + 3] = 255;
        // the lava's glowing cracks (half resolution)
        if (hasLava) {
          var lw = (t00 === 'lava' ? (1 - fx2) * (1 - fy2) : 0) + (t10 === 'lava' ? fx2 * (1 - fy2) : 0) + (t01 === 'lava' ? (1 - fx2) * fy2 : 0) + (t11 === 'lava' ? fx2 * fy2 : 0);
          var eo = o;
          if (lw > 0.3) {
            var rr = 1 - Math.abs(fbm(U * 0.9, Vv * 0.9, seed + 77, 2) * 2 - 1), rr2 = 1 - Math.abs(vnoise(U * 2.6, Vv * 2.6, seed + 78) * 2 - 1);
            var gl = (Math.pow(clamp((rr - 0.94) / 0.06, 0, 1), 1.4) + Math.pow(clamp((rr2 - 0.96) / 0.04, 0, 1), 2) * 0.3) * 0.85;
            gl *= smooth(0.3, 0.8, lw);
            ed[eo] = clamp(gl * 255, 0, 255); ed[eo + 1] = clamp(gl * 110, 0, 255); ed[eo + 2] = clamp(gl * 25, 0, 255);
            if (gl > 0.05) { d[o] = Math.max(d[o], 70 + gl * 120); d[o + 1] = Math.max(d[o + 1], 24 + gl * 40); }
          }
          ed[eo + 3] = 255;
        }
      }
      cx.putImageData(img, 0, 0);
      paintRoads(cx, st, ppt, seed);
      var tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); tex.generateMipmaps = true;
      var matOpts = { map: tex };
      if (hasLava) { ex.putImageData(eimg, 0, 0); var et = new T.CanvasTexture(ev); et.colorSpace = T.SRGBColorSpace; matOpts.emissiveMap = et; matOpts.emissive = new T.Color(1, 1, 1); }
      var gm = new T.MeshLambertMaterial(matOpts); if (hasLava) V.lavaMat = gm;
      // which tiles the hero reaches today: one texel a tile, blended softly by the ground's shader
      V.reachData = new Uint8Array(w * h * 4); V.reachTex = new T.DataTexture(V.reachData, w, h); V.reachTex.magFilter = T.LinearFilter; V.reachTex.minFilter = T.LinearFilter; V.reachTex.needsUpdate = true;
      var det = detailTex(); det.wrapS = det.wrapT = T.RepeatWrapping; det.anisotropy = tex.anisotropy;
      gm.onBeforeCompile = function (sh) {
        sh.uniforms.tDetail = { value: det }; sh.uniforms.uDetRep = { value: w * 1.5 }; sh.uniforms.tReach = { value: V.reachTex };
        sh.fragmentShader = 'uniform sampler2D tDetail; uniform sampler2D tReach; uniform float uDetRep;\n' + sh.fragmentShader.replace('#include <map_fragment>',
          '#include <map_fragment>\n  { vec3 dt = texture2D(tDetail, vMapUv * uDetRep).rgb; float dd = mix(dt.r, dt.g, 0.5); diffuseColor.rgb *= 0.62 + 0.76 * dd;\n' +
          '    float rc = texture2D(tReach, vMapUv).r; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.22 + vec3(0.018, 0.015, 0.005), rc); }');
      };
      var ground = new T.Mesh(g, gm); ground.receiveShadow = true; ground.name = 'ground';
      V.land.add(ground); V.ground = ground; V.groundTex = cv;
      // a dark skirt beyond the map's edge
      var sk = new T.Mesh(new T.PlaneGeometry(w + 80, h + 80), new T.MeshBasicMaterial({ color: L(0x0b0907) })); sk.rotation.x = -Math.PI / 2; sk.position.set(w / 2, -0.4, h / 2); V.land.add(sk);
      // water: a darker, glossy sheet with drifting ripples
      if (st.map.terrain.indexOf('water') >= 0) {
        var nt = waterNormals(); nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.repeat.set(w / 3, h / 3); V.waterTex = nt;
        var wm = new T.MeshPhongMaterial({ color: L(0x0c1c26), specular: L(0x6a8aa0), shininess: 70, transparent: true, opacity: 0.9, normalMap: nt, normalScale: new T.Vector2(0.35, 0.35), depthWrite: false });
        var water = new T.Mesh(new T.PlaneGeometry(w, h), wm); water.rotation.x = -Math.PI / 2; water.position.set(w / 2, -0.09, h / 2); water.receiveShadow = true; water.renderOrder = 1;
        V.land.add(water);
      }
    }
    function detailTex() {
      // a tileable grain: fine speckle, small stones and soft blotches (mean about 0.5)
      var n = 256, c = document.createElement('canvas'); c.width = c.height = n; var x = c.getContext('2d'), im = x.createImageData(n, n);
      function pn(u, v, P, s) { var ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        var m = function (a) { return ((a % P) + P) % P; }, a = hash2(m(ix), m(iy), s), b = hash2(m(ix + 1), m(iy), s), cc = hash2(m(ix), m(iy + 1), s), d = hash2(m(ix + 1), m(iy + 1), s);
        return a + (b - a) * fx + (cc - a) * fy + (a - b - cc + d) * fx * fy; }
      for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
        var u = i / n, v = j / n;
        var bl = pn(u * 8, v * 8, 8, 3) * 0.5 + pn(u * 16, v * 16, 16, 4) * 0.3 + pn(u * 32, v * 32, 32, 5) * 0.2;
        var st = pn(u * 24, v * 24, 24, 6), stone = st > 0.72 ? (st - 0.72) * 2.2 : 0;
        var sp = hash2(i, j, 7);
        var r = 0.5 + (bl - 0.5) * 0.7 + (sp - 0.5) * 0.18 + stone * 0.5, g = 0.5 + (bl - 0.5) * 0.5 + (pn(u * 64, v * 64, 64, 8) - 0.5) * 0.35;
        var o = (j * n + i) * 4; im.data[o] = clamp(r, 0, 1) * 255; im.data[o + 1] = clamp(g, 0, 1) * 255; im.data[o + 2] = 128; im.data[o + 3] = 255;
      }
      x.putImageData(im, 0, 0); return new T.CanvasTexture(c);
    }
    function waterNormals() {
      var n = 128, c = document.createElement('canvas'); c.width = c.height = n; var x = c.getContext('2d'), im = x.createImageData(n, n);
      var hf = function (i, j) { return fbm(i / 16, j / 16, 99, 3) * 0.7 + Math.sin((i + j) / n * Math.PI * 6) * 0.15; };
      for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
        var dx = hf((i + 1) % n, j) - hf((i + n - 1) % n, j), dy = hf(i, (j + 1) % n) - hf(i, (j + n - 1) % n), o = (j * n + i) * 4;
        im.data[o] = 128 + dx * 600; im.data[o + 1] = 128 + dy * 600; im.data[o + 2] = 255; im.data[o + 3] = 255;
      }
      x.putImageData(im, 0, 0); return new T.CanvasTexture(c);
    }
    function paintRoads(cx, st, ppt, seed) {
      var w = st.map.w, h = st.map.h, R = st.map.road, segs = [];
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        if (!R[y * w + x]) continue;
        [[1, 0], [0, 1], [1, 1], [-1, 1]].forEach(function (d) {
          var nx = x + d[0], ny = y + d[1]; if (nx < 0 || ny < 0 || nx >= w || ny >= h || !R[ny * w + nx]) return;
          // skip a diagonal where an orthogonal pair already joins the two
          if (d[0] && d[1] && (R[y * w + nx] || R[ny * w + x])) return;
          segs.push([x, y, nx, ny]);
        });
      }
      function path(width, color, jit) {
        cx.strokeStyle = color; cx.lineWidth = width * ppt; cx.lineCap = 'round'; cx.lineJoin = 'round';
        segs.forEach(function (s) {
          var ax = (s[0] + 0.5) * ppt, ay = (s[1] + 0.5) * ppt, bx = (s[2] + 0.5) * ppt, by = (s[3] + 0.5) * ppt;
          var mx = (ax + bx) / 2 + (hash2(s[0] + s[2], s[1] + s[3], seed) - 0.5) * jit * ppt, my = (ay + by) / 2 + (hash2(s[1] + s[3], s[0] + s[2], seed) - 0.5) * jit * ppt;
          cx.beginPath(); cx.moveTo(ax, ay); cx.quadraticCurveTo(mx, my, bx, by); cx.stroke();
        });
        for (var i = 0; i < w * h; i++) if (R[i]) { cx.fillStyle = color; cx.beginPath(); cx.arc((i % w + 0.5) * ppt, (Math.floor(i / w) + 0.5) * ppt, width * ppt / 2, 0, 7); cx.fill(); }
      }
      cx.globalAlpha = 0.55; path(0.46, '#3a2c1c', 0.25);
      cx.globalAlpha = 0.9; path(0.34, '#7d6446', 0.25);
      cx.globalAlpha = 0.5; path(0.2, '#9a8060', 0.25);
      // cobbles
      cx.globalAlpha = 0.35; cx.fillStyle = '#5a4630';
      for (var i = 0; i < w * h; i++) if (R[i]) for (var k = 0; k < 10; k++) { var px = (i % w + 0.5 + (hash2(i, k, 3) - 0.5) * 0.4) * ppt, py = (Math.floor(i / w) + 0.5 + (hash2(k, i, 4) - 0.5) * 0.4) * ppt; cx.fillRect(px, py, 2, 2); }
      cx.globalAlpha = 1;
    }

    // ------------------------------------------------ trees, grass, rocks, mountains
    function buildScenery(st) {
      var w = st.map.w, h = st.map.h, seed = st.seed | 0, R = rng(seed ^ 0x51ed), trees = [], dead = [], A = [], B = [];
      var busy = {}; st.objects.forEach(function (o) { for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (o.type === 'town' || (!dx && !dy)) busy[(o.x + dx) + ',' + (o.y + dy)] = 1; if (o.type === 'town') for (var dx2 = -1; dx2 <= 1; dx2++) busy[(o.x + dx2) + ',' + (o.y - 2)] = 1; });
      st.heroes.forEach(function (hh) { busy[hh.x + ',' + hh.y] = 1; });
      var rocks = [], crags = [];
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var t = st.map.terrain[y * w + x], road = st.map.road[y * w + x], free = !busy[x + ',' + y] && !road;
        var gy = function (px, pz) { return groundY(px, pz); };
        if (t === 'forest' && free) {
          var n = 3 + Math.floor(R() * 2.2);
          for (var i = 0; i < n; i++) { var px = x + 0.18 + R() * 0.64, pz = y + 0.18 + R() * 0.64; trees.push({ kind: R() < 0.25 ? 'pine' : 'oak', x: px, y: gy(px, pz) - 0.02, z: pz, scale: TREE_K * (0.8 + R() * 0.45), seed: (R() * 1e6) | 0 }); }
        } else if (free && ((t === 'grass' && R() < 0.06) || (t === 'snow' && R() < 0.1) || (t === 'swamp' && R() < 0.14) || (t === 'rough' && R() < 0.03))) {
          var px2 = x + 0.25 + R() * 0.5, pz2 = y + 0.25 + R() * 0.5;
          trees.push({ kind: t === 'snow' ? 'pine' : (R() < 0.3 ? 'pine' : 'oak'), x: px2, y: gy(px2, pz2) - 0.02, z: pz2, scale: TREE_K * (0.75 + R() * 0.4), seed: (R() * 1e6) | 0 });
        } else if (free && (t === 'deadland' || t === 'lava') && R() < 0.1) {
          var px3 = x + 0.25 + R() * 0.5, pz3 = y + 0.25 + R() * 0.5;
          dead.push({ kind: 'oak', x: px3, y: gy(px3, pz3) - 0.02, z: pz3, scale: TREE_K * (0.7 + R() * 0.35), seed: (R() * 1e6) | 0, leaves: false });
        }
        if (free && (t === 'rough' || t === 'rock' || t === 'snow' || t === 'deadland') && R() < (t === 'rough' ? 0.35 : 0.15)) {
          var bx = x + 0.15 + R() * 0.7, bz = y + 0.15 + R() * 0.7; rocks.push([bx, gy(bx, bz), bz, 0.06 + R() * 0.12, (R() * 1e6) | 0, t]);
        }
        if (t === 'mountain') crags.push([x, y]);
        // grass blades on grassland and the forest floor (not on roads)
        if ((t === 'grass' || t === 'forest' || t === 'swamp') && !road) {
          var nb = t === 'grass' ? 34 : 16;
          for (var b = 0; b < nb; b++) {
            var gx = x + R(), gz = y + R(); if (busy[x + ',' + y] && Math.abs(gx - x - 0.5) < 0.3 && Math.abs(gz - y - 0.5) < 0.3) continue;
            A.push(gx, groundY(gx, gz), gz, R()); B.push(0.08 + R() * 0.1, 0.007 + R() * 0.005, R() * 6.28, 0.2 + R() * 0.2);
          }
        }
      }
      try { if (trees.length) { var tg = DC3D.scenery.trees(trees, { tint: [0.95, 1.0, 0.82] }); V.land.add(tg); } } catch (e) { console.warn('trees', e); }
      try { if (dead.length) { var dg = DC3D.scenery.trees(dead, { bark: [0.32, 0.29, 0.26] }); V.land.add(dg); } } catch (e) { console.warn('dead trees', e); }
      try { if (A.length) { var gm = DC3D.scenery.grass(new Float32Array(A), new Float32Array(B), { tint: [1.4, 1.45, 1.1], sun: [0.45, 0.75, 0.5] }); V.land.add(gm); V.grass = gm; } } catch (e) { console.warn('grass', e); }
      // boulders: a few shared rock shapes, instanced
      // the land's boulders (o3RockMake, its rock picture): four shapes shared by every rock and crag, tinted per instance
      var bl = [0, 1, 2, 3].map(function (i) { return DC3D.scenery.boulder(1, i * 13 + 5, { color: '#ffffff' }); });
      var rockMat = bl[0].material, shapes = bl.map(function (b) { return b.geometry; });
      MATS.mtnRock = rockMat; MATS.rockShapes = shapes;
      function instanced(list, colorOf) {
        var groups = [[], [], [], []]; list.forEach(function (r, i) { groups[i % 4].push(r); });
        groups.forEach(function (gl, gi) {
          if (!gl.length) return;
          var im = new T.InstancedMesh(shapes[gi], rockMat, gl.length), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), p = new T.Vector3(), c = new T.Color();
          gl.forEach(function (r, k) { e.set(r.rx || 0, r.ry || 0, r.rz || 0); q.setFromEuler(e); sc.set(r.sx, r.sy, r.sz); p.set(r.x, r.y, r.z); m4.compose(p, q, sc); im.setMatrixAt(k, m4); c.copy(L(colorOf(r))); im.setColorAt(k, c); });
          im.castShadow = true; im.receiveShadow = true; V.land.add(im);
        });
      }
      var rl = rocks.map(function (r) { var R2 = rng(r[4]); return { x: r[0], y: r[1] + r[3] * 0.2, z: r[2], sx: r[3] * (0.9 + R2() * 0.4), sy: r[3] * (0.6 + R2() * 0.3), sz: r[3], ry: R2() * 6, t: r[5] }; });
      instanced(rl, function (r) { return r.t === 'snow' ? 0xd0d8e2 : r.t === 'rock' ? 0x6e6874 : r.t === 'deadland' ? 0x76706a : 0x8e8070; });
      // mountains: crags of big rocks over the raised ground, white-capped near snow
      var cl = [];
      crags.forEach(function (c) {
        var R3 = rng((c[0] * 73856093) ^ (c[1] * 19349663) ^ seed), near = function (k) { for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) if (tileT(c[0] + dx, c[1] + dy) === k) return true; return false; };
        var snowy = near('snow'), lava = near('lava'), sandy = near('sand'), under = near('rock');
        var col = snowy ? 0xc8d0da : lava ? 0x4a403c : sandy ? 0xa88e6a : under ? 0x5e5866 : 0x7e776c;
        // one big peak and a few shoulders, overlapping into the next tiles so a range reads as one mass
        var px0 = c[0] + 0.5 + (R3() - 0.5) * 0.3, pz0 = c[1] + 0.5 + (R3() - 0.5) * 0.3, s0 = 0.48 + R3() * 0.2, h0 = 0.55 + R3() * 0.55;
        cl.push({ x: px0, y: groundY(px0, pz0) + h0 * 0.25, z: pz0, sx: s0, sy: h0, sz: s0 * (0.85 + R3() * 0.3), ry: R3() * 6, rx: (R3() - 0.5) * 0.2, col: col });
        var n = 2 + Math.floor(R3() * 2);
        for (var i = 0; i < n; i++) {
          var px = c[0] + 0.1 + R3() * 0.8, pz = c[1] + 0.1 + R3() * 0.8, s = 0.24 + R3() * 0.2, hgt = s * (0.7 + R3() * 0.6);
          cl.push({ x: px, y: groundY(px, pz) + hgt * 0.2, z: pz, sx: s, sy: hgt, sz: s * (0.8 + R3() * 0.4), ry: R3() * 6, rx: (R3() - 0.5) * 0.3, col: col });
        }
        if (snowy || R3() < 0.25) cl.push({ x: px0, y: groundY(px0, pz0) + h0 * 0.25 + h0 * 0.62, z: pz0, sx: s0 * 0.42, sy: h0 * 0.28, sz: s0 * 0.4, ry: R3() * 6, col: snowy ? 0xf2f6fa : col });
      });
      instanced(cl, function (r) { return r.col; });
    }

    // ------------------------------------------------ objects and heroes
    function tilePos(x, y) { var px = x + 0.5, pz = y + 0.5; return new T.Vector3(px, groundY(px, pz), pz); }
    function playerColor(pid) { var p = pid != null && V.st.players[pid]; return p ? p.color : '#b8b0a0'; }
    function fitCreature(hd, maxH, maxR) {
      hd.ready.then(function () {
        if (!hd.height) return;
        var hgt = hd.height, want = hgt > 0.7 ? 0.7 + (hgt - 0.7) * 0.3 : hgt, k = Math.min(want / hgt, maxR / Math.max(0.05, hd.radius || 0.3));
        if (maxH) k = Math.min(k, maxH / hgt);
        hd.object3D.scale.setScalar(k);
      });
    }
    function creatureFor(army, scale) {
      var top = null; (army || []).forEach(function (s) { if (s && s.count > 0 && (!top || DH.data.UNITS[s.unit].tier > DH.data.UNITS[top.unit].tier)) top = s; });
      if (!top) return null;
      var hd = DC3D.creature(DH.data.UNITS[top.unit].model, { coarse: 1.9 }); if (!hd) return null;
      hd.play('idle'); fitCreature(hd, 1.15 * (scale || 1), 0.48 * (scale || 1)); hd.unitKey = top.unit;
      return hd;
    }
    function addObj(o) {
      var r = { id: o.id, type: o.type, group: new T.Group(), owner: o.owner };
      var p = tilePos(o.x, o.y); r.group.position.copy(p);
      if (o.type === 'town') { var tw = makeTown(o.faction, playerColor(o.owner)); r.group.add(tw); r.flags = tw.userData.flags; (tw.userData.anims || []).forEach(function (a) { V.anims.push(a); r.anims = (r.anims || []).concat([a]); }); }
      else if (o.type === 'mine') { var mn = makeMine(o.res); r.group.add(mn); r.flags = mn.userData.flags; setFlagColor(mn, playerColor(o.owner)); }
      else if (o.type === 'pile') r.group.add(makePile(o.res));
      else if (o.type === 'chest') r.group.add(makeChest());
      else if (o.type === 'neutral') {
        r.handle = creatureFor(o.army, 1);
        if (r.handle) { r.handle.object3D.rotation.y = hash2(o.x, o.y, 5) * 1.6 - 0.8 + Math.PI * 0.25; r.group.add(r.handle.object3D); }
        var bl = DC3D.blob(0.3); r.group.add(bl);
      }
      r.guarded = !!(o.guard && DH.rules.armyStacks(o.guard).length);
      if (r.guarded) {
        r.guardH = creatureFor(o.guard, 0.8);
        if (r.guardH) { r.guardH.object3D.position.set(o.type === 'mine' ? 0.34 : 0.28, 0, 0.3); r.guardH.object3D.rotation.y = 0.5; r.group.add(r.guardH.object3D); }
      }
      (r.flags || []).forEach(function (f) { V.flags.push(f); });
      r.group.userData.objId = o.id;
      V.dyn.add(r.group); V.objs[o.id] = r;
    }
    function dropObj(r) {
      (r.flags || []).forEach(function (f) { var i = V.flags.indexOf(f); if (i >= 0) V.flags.splice(i, 1); });
      (r.anims || []).forEach(function (a) { var i = V.anims.indexOf(a); if (i >= 0) V.anims.splice(i, 1); });
      if (r.handle) r.handle.dispose(); if (r.guardH) r.guardH.dispose();
      V.dyn.remove(r.group);
      delete V.objs[r.id];
    }
    function addHero(h) {
      var r = { id: h.id, group: new T.Group(), owner: h.owner };
      r.handle = DC3D.hero(h.cls, { coarse: 1.7 });
      if (r.handle) { r.handle.play('idle'); r.handle.object3D.scale.setScalar(0.82); r.group.add(r.handle.object3D); }
      var fl = flag(playerColor(h.owner)); fl.position.set(-0.13, 0.42, -0.1); fl.scale.setScalar(0.85); r.group.add(fl); r.flags = [fl]; V.flags.push(fl);
      r.group.add(DC3D.blob(0.26));
      placeHero(r, h);
      r.group.userData.heroId = h.id;
      V.dyn.add(r.group); V.heroes[h.id] = r;
    }
    function placeHero(r, h) {
      var p = tilePos(h.x, h.y), o = DH.rules.objAt(V.st, h.x, h.y);
      if (o && o.type === 'town') p.z += 0.42;            // in front of the gate
      r.group.position.copy(p);
    }
    function dropHero(r) {
      (r.flags || []).forEach(function (f) { var i = V.flags.indexOf(f); if (i >= 0) V.flags.splice(i, 1); });
      if (r.handle) r.handle.dispose(); V.dyn.remove(r.group); delete V.heroes[r.id];
      if (V.sel === r.id) V.select(null);
    }

    V.sync = function (st) {
      V.st = st || V.st; st = V.st;
      var seen = {};
      st.objects.forEach(function (o) {
        seen[o.id] = 1; var r = V.objs[o.id];
        var guarded = !!(o.guard && DH.rules.armyStacks(o.guard).length);
        if (r && r.guarded !== guarded) { dropObj(r); r = null; }
        if (!r) addObj(o);
        else if (r.owner !== o.owner) { r.owner = o.owner; (r.flags || []).forEach(function (f) { setFlagColor(f, playerColor(o.owner)); }); }
      });
      for (var k in V.objs) if (!seen[k]) dropObj(V.objs[k]);
      var hs = {};
      st.heroes.forEach(function (h) { hs[h.id] = 1; var r = V.heroes[h.id]; if (!r) addHero(h); else if (!r.walking) placeHero(r, h); });
      for (var hk in V.heroes) if (!hs[hk]) dropHero(V.heroes[hk]);
      if (V.sel != null && V.heroes[V.sel]) V.select(V.sel);
    };

    V.load = function (st) {
      V.st = st;
      // clear an earlier game
      for (var k in V.objs) dropObj(V.objs[k]); for (var hk in V.heroes) dropHero(V.heroes[hk]);
      while (V.land.children.length) { var c = V.land.children[0]; V.land.remove(c); try { DC3D.scenery.release(c); } catch (e) { } }
      V.anims = []; V.flags = []; V.waterTex = null; V.lavaMat = null; V.grass = null; V.mmBase = null;
      return new Promise(function (resolve) {
        setTimeout(function () {
          buildGround(st); buildScenery(st);
          V.sync(st);
          buildOverlays();
          resize();
          resolve();
        }, 30);
      });
    };

    // ------------------------------------------------ overlays: ring, reach, path, hover
    var reachMesh = null, pathMesh = null, endMark = null, hoverMesh = null;
    function buildOverlays() {
      if (!V.ring) {
        var rg = new T.RingGeometry(0.3, 0.36, 40); rg.rotateX(-Math.PI / 2);
        var dashes = new T.Group();
        V.ring = new T.Mesh(new T.RingGeometry(0.3, 0.355, 40, 1), M.ring.clone()); V.ring.rotation.x = -Math.PI / 2; V.ring.renderOrder = 3;
        V.ring.visible = false; scene.add(V.ring);
      }
      if (!hoverMesh) { var hg = new T.PlaneGeometry(0.98, 0.98); hg.rotateX(-Math.PI / 2); hoverMesh = new T.Mesh(hg, M.hover); hoverMesh.visible = false; hoverMesh.renderOrder = 2; scene.add(hoverMesh); }
    }
    V.select = function (heroId) {
      V.sel = heroId;
      var r = heroId != null && V.heroes[heroId];
      if (!V.ring) return;
      if (!r) { V.ring.visible = false; if (V.ring.parent !== scene) scene.add(V.ring); return; }
      r.group.add(V.ring); V.ring.position.set(0, 0.03, 0); V.ring.visible = true;
    };
    V.showReach = function (list) {
      var d = V.reachData; if (!d || !V.st) return;
      var w = V.st.map.w, h = V.st.map.h; d.fill(0);
      (list || []).forEach(function (t) { d[((h - 1 - t.y) * w + t.x) * 4] = 255; });
      if (list && V.sel != null && V.heroes[V.sel]) { var hh = DH.rules.hero(V.st, V.sel); if (hh && list.length) d[((h - 1 - hh.y) * w + hh.x) * 4] = 255; }
      V.reachTex.needsUpdate = true;
    };
    var arrowGeo = null;
    V.showPath = function (path) {
      V.clearPath();
      if (!path || !path.steps.length) return;
      if (!arrowGeo) { var s = new T.Shape(); s.moveTo(0, 0.13); s.lineTo(0.09, -0.02); s.lineTo(0.035, -0.02); s.lineTo(0.035, -0.11); s.lineTo(-0.035, -0.11); s.lineTo(-0.035, -0.02); s.lineTo(-0.09, -0.02); s.lineTo(0, 0.13); arrowGeo = new T.ShapeGeometry(s); arrowGeo.rotateX(-Math.PI / 2); }
      var steps = path.steps, n = steps.length - 1;
      if (n > 0) {
        pathMesh = new T.InstancedMesh(arrowGeo, M.path, n); pathMesh.renderOrder = 4;
        var m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), c = new T.Color(), prev = V.st && V.sel != null ? DH.rules.hero(V.st, V.sel) : null;
        var px = prev ? prev.x : steps[0].x, py = prev ? prev.y : steps[0].y;
        for (var i = 0; i < n; i++) {
          var s0 = steps[i], nx = steps[i + 1].x - s0.x, ny = steps[i + 1].y - s0.y;
          q.setFromAxisAngle(up, Math.atan2(-nx, -ny) + Math.PI);
          m4.compose(new T.Vector3(s0.x + 0.5, groundY(s0.x + 0.5, s0.y + 0.5) + 0.05, s0.y + 0.5), q, new T.Vector3(1, 1, 1));
          pathMesh.setMatrixAt(i, m4);
          c.copy(L(s0.today ? 0x7fdc5a : (s0.day % 2 ? 0xb0aca0 : 0x8a8478))); pathMesh.setColorAt(i, c);
        }
        scene.add(pathMesh);
      }
      var last = steps[steps.length - 1];
      endMark = new T.Group();
      var rg = new T.RingGeometry(0.16, 0.24, 24); rg.rotateX(-Math.PI / 2);
      endMark.add(new T.Mesh(rg, new T.MeshBasicMaterial({ color: last.today ? 0x7fdc5a : 0xc8c0b0, transparent: true, opacity: 0.9, depthWrite: false })));
      var label = path.days > 1 ? path.days + ' days' : (last.today ? Math.round(last.total) + ' moves' : 'tomorrow');
      var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; var cx = cv.getContext('2d');
      cx.font = '34px Georgia, serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillStyle = 'rgba(14,11,8,0.82)'; var tw = cx.measureText(label).width + 28; cx.fillRect(128 - tw / 2, 8, tw, 48);
      cx.strokeStyle = '#8a6a2a'; cx.lineWidth = 2; cx.strokeRect(128 - tw / 2, 8, tw, 48);
      cx.fillStyle = last.today ? '#a8f080' : '#e6dccb'; cx.fillText(label, 128, 33);
      var sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), depthTest: false, transparent: true }));
      sp.scale.set(1.0, 0.25, 1); sp.position.y = 0.75; sp.renderOrder = 10; endMark.add(sp);
      endMark.position.set(last.x + 0.5, groundY(last.x + 0.5, last.y + 0.5) + 0.05, last.y + 0.5); endMark.renderOrder = 4;
      scene.add(endMark);
    };
    V.clearPath = function () {
      if (pathMesh) { scene.remove(pathMesh); pathMesh.dispose(); pathMesh = null; }
      if (endMark) { scene.remove(endMark); endMark.traverse(function (o) { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.geometry) o.geometry.dispose(); }); endMark = null; }
    };
    V.hoverTile = function (x, y) {
      if (!hoverMesh) return;
      if (x == null) { hoverMesh.visible = false; return; }
      hoverMesh.visible = true; hoverMesh.position.set(x + 0.5, groundY(x + 0.5, y + 0.5) + 0.04, y + 0.5);
    };

    // ------------------------------------------------ walking
    V.walkers = [];
    V.moveHero = function (heroId, path, msPerStep) {
      var r = V.heroes[heroId]; if (!r || !path || !path.length) return Promise.resolve();
      msPerStep = msPerStep || 260;
      return new Promise(function (resolve) {
        r.walking = true; if (r.handle) r.handle.play('walk');
        var i = 0, t = 0, from = r.group.position.clone(), to = null;
        function next() {
          if (i >= path.length) { done(); return; }
          var s = path[i]; to = tilePos(s.x, s.y);
          var o = DH.rules.objAt(V.st, s.x, s.y); if (o && o.type === 'town' && i === path.length - 1) to.z += 0.42;
          if (r.handle) r.handle.object3D.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
          t = 0;
        }
        function step(dt) {
          t += dt * 1000 / msPerStep;
          var k = Math.min(1, t);
          r.group.position.lerpVectors(from, to, k);
          r.group.position.y = groundY(r.group.position.x, r.group.position.z);
          if (V.follow) { V.cam.tx = r.group.position.x; V.cam.tz = r.group.position.z; }
          if (k >= 1) { from = to.clone(); i++; next(); }
        }
        function done() {
          var j = V.walkers.indexOf(step); if (j >= 0) V.walkers.splice(j, 1);
          r.walking = false; if (r.handle) r.handle.play('idle'); resolve();
        }
        next(); V.walkers.push(step);
      });
    };
    V.follow = true;

    // ------------------------------------------------ camera
    V.focus = function (x, y, instant) {
      V.cam.tx = x + 0.5; V.cam.tz = y + 0.5;
      if (instant) { V.cam.x = V.cam.tx; V.cam.z = V.cam.tz; }
    };
    V.rotate = function (d) { V.cam.rot = (V.cam.rot + d + 4) % 4; V.cam.tyaw += d * Math.PI / 2; };
    V.zoomBy = function (f) { V.cam.tdist = clamp(V.cam.tdist * f, 4, 34); };
    V.screenOf = function (x, y, hgt) {
      var p = new T.Vector3(x + 0.5, groundY(x + 0.5, y + 0.5) + (hgt == null ? 0.9 : hgt), y + 0.5).project(camera);
      var rc = renderer.domElement.getBoundingClientRect();
      return { x: rc.left + (p.x + 1) / 2 * rc.width, y: rc.top + (1 - p.y) / 2 * rc.height };
    };
    var ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
    function groundAt(cx, cy) {
      var rc = renderer.domElement.getBoundingClientRect();
      ndc.set((cx - rc.left) / rc.width * 2 - 1, -(cy - rc.top) / rc.height * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      // one refinement step over raised ground
      var gy = groundY(hit.x, hit.z); if (Math.abs(gy) > 0.04) { plane.constant = -gy; ray.ray.intersectPlane(plane, hit); plane.constant = 0; }
      return hit.clone();
    }
    V.pickTile = function (cx, cy) {
      var p = groundAt(cx, cy); if (!p || !V.st) return null;
      var x = Math.floor(p.x), y = Math.floor(p.z);
      if (x < 0 || y < 0 || x >= V.st.map.w || y >= V.st.map.h) return null;
      return { x: x, y: y };
    };

    // ------------------------------------------------ input: tap, drag-pan, wheel and pinch zoom, hover
    var el = renderer.domElement, ptrs = {}, down = null, pinch = null, lastHover = 0;
    el.addEventListener('pointerdown', function (e) {
      el.setPointerCapture(e.pointerId); ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(ptrs);
      if (ids.length === 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: V.cam.tdist }; down = null; return; }
      down = { x: e.clientX, y: e.clientY, t: performance.now(), drag: false, g: groundAt(e.clientX, e.clientY), cam: { x: V.cam.tx, z: V.cam.tz } };
    });
    el.addEventListener('pointermove', function (e) {
      if (ptrs[e.pointerId]) ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch) { var ids = Object.keys(ptrs); if (ids.length >= 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y); V.cam.tdist = clamp(pinch.dist * pinch.d / Math.max(10, d), 4, 34); } return; }
      if (down) {
        if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { down.drag = true; V.follow = false; if (opts.onDragStart) opts.onDragStart(); }
        if (down.drag && down.g) {
          // keep the grabbed ground point under the finger
          var c = V.cam, ox = c.x, oz = c.z; c.x = c.tx; c.z = c.tz; placeCamera();
          var g2 = groundAt(e.clientX, e.clientY);
          if (g2) { c.tx += down.g.x - g2.x; c.tz += down.g.z - g2.z; c.tx = clamp(c.tx, 0, V.st.map.w); c.tz = clamp(c.tz, 0, V.st.map.h); }
          c.x = c.tx; c.z = c.tz;
        }
        return;
      }
      if (e.pointerType === 'mouse') {
        var now = performance.now(); if (now - lastHover < 40) return; lastHover = now;
        var t = V.pickTile(e.clientX, e.clientY);
        if (opts.onHover) opts.onHover(t ? t.x : null, t ? t.y : null, e.clientX, e.clientY);
      }
    });
    function up(e) {
      delete ptrs[e.pointerId];
      if (pinch) { if (Object.keys(ptrs).length < 2) pinch = null; return; }
      if (down && !down.drag && e.type === 'pointerup') {
        var t = V.pickTile(e.clientX, e.clientY);
        if (t && opts.onClick) opts.onClick(t.x, t.y, e);
      }
      down = null;
    }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', function () { if (opts.onHover) opts.onHover(null, null, 0, 0); });
    el.addEventListener('wheel', function (e) { e.preventDefault(); V.zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // ------------------------------------------------ minimap
    V.drawMinimap = function (cv) {
      var st = V.st; if (!st) return;
      var w = st.map.w, h = st.map.h, cx = cv.getContext('2d'), k = cv.width / w;
      if (!V.mmBase || V.mmBase.width !== cv.width) {
        var b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height;
        var bx = b.getContext('2d');
        if (V.groundTex) bx.drawImage(V.groundTex, 0, 0, b.width, b.height);
        for (var i = 0; i < w * h; i++) { var t = st.map.terrain[i]; if (t === 'mountain') { bx.fillStyle = 'rgba(40,34,28,0.55)'; bx.fillRect((i % w) * k, Math.floor(i / w) * k, k, k); } }
        V.mmBase = b;
      }
      cx.drawImage(V.mmBase, 0, 0);
      st.objects.forEach(function (o) {
        var col = o.type === 'town' || o.type === 'mine' ? playerColor(o.owner) : o.type === 'neutral' ? '#c03020' : '#f0d070';
        var s = o.type === 'town' ? 3 : o.type === 'mine' ? 2 : 1.2;
        cx.fillStyle = col; cx.fillRect((o.x + 0.5) * k - s * k / 2, (o.y + 0.5) * k - s * k / 2, s * k, s * k);
        if (o.type === 'town') { cx.strokeStyle = '#000'; cx.lineWidth = 1; cx.strokeRect((o.x + 0.5) * k - s * k / 2, (o.y + 0.5) * k - s * k / 2, s * k, s * k); }
      });
      st.heroes.forEach(function (hh) { cx.fillStyle = playerColor(hh.owner); cx.beginPath(); cx.arc((hh.x + 0.5) * k, (hh.y + 0.5) * k, k * 1.1, 0, 7); cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 1; cx.stroke(); });
      // the camera's view on the ground
      var rc = renderer.domElement.getBoundingClientRect(), pts = [[rc.left, rc.top + rc.height * 0.08], [rc.right, rc.top + rc.height * 0.08], [rc.right, rc.bottom], [rc.left, rc.bottom]].map(function (p) { return groundAt(p[0], p[1]); });
      if (pts.every(Boolean)) { cx.strokeStyle = 'rgba(255,240,200,0.9)'; cx.lineWidth = 1.2; cx.beginPath(); pts.forEach(function (p, i) { cx[i ? 'lineTo' : 'moveTo'](p.x * k, p.z * k); }); cx.closePath(); cx.stroke(); }
    };
    V.minimapTile = function (cv, e) {
      var rc = cv.getBoundingClientRect(), st = V.st;
      return { x: Math.floor((e.clientX - rc.left) / rc.width * st.map.w), y: Math.floor((e.clientY - rc.top) / rc.height * st.map.h) };
    };
    V.setPaused = function (p) { V.paused = !!p; if (!p) last = performance.now(); };
    V.dispose = function () { cancelAnimationFrame(raf); removeEventListener('resize', resize); renderer.dispose(); if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); };
    V.objRecord = function (id) { return V.objs[id]; };
    return V;
  }

  root.DHMap3D = { create: create };
})(window);
