/* ==========================================================================
 * DEPTHCRAWL AFK - house3d.js  (the hero's house as a 3D place of places3d.js: which room is shown, the way from room to room, pieces in and out)
 * ==========================================================================
 * Thirteen big rooms, one shown at a time, all built about the same origin: the trades' own (work3d.js STATION), so a town place's pieces and contact
 * points hold as they are. How a room is written, and all that they share: housekit3d.js (read its header first). A room that has no file of its own
 * yet is houserooms3d.js's content in the shared shell: old(), at the end.
 *
 * What it does with them
 *   P.focus   what is asked for (a room's id, or 'work:<trade>'); P.h.shown the room that is seen
 *   rooms     made off the frame, a few ms at a time: the one asked for first, then, while nothing else is to do, its neighbours (next, then before);
 *             any other is freed again. h.rooms[id] { g, on: { key: piece }, lv }
 *   the way   the room seen stays until the other is all there; then a step toward the door, the picture held over the banner while the rooms
 *             change under it (the new one drawn for the first time a few pieces a frame), and it fades while the camera comes to rest: go()
 *   a level   the new walls and floor are made out of sight and change places with the old at once, then the furniture comes piece by piece, with dust
 *             and a glint
 * Pieces are in metres in the room's frame; a room is a group scaled to the figures' units (U).
 * ========================================================================== */
(function () {
  'use strict';
  if (!window.AFKPlaces || !window.AFKJoinery || !window.AFKHouseRooms || !window.AFKHouse) return;
  var D = window.AFK_DATA, J = window.AFKJoinery, IDS = D.ROOM_IDS, U = window.AFKPlaces.UPM, PI = Math.PI, HR = window.AFKHouseRooms, HS = window.AFKHouse, KIT = HS.kit, CANDLE = KIT.CANDLE;
  var LOOK = { fog: 0x2a2026, near: 40, far: 220 }, YARD = { garden: 1, kennel: 1 };
  var DEF = {}, WORK = {}, WORKROOM = {}, spots = {};
  function roomOf(focus) { var w = /^work:(.*)$/.exec(focus || ''); return w && WORKROOM[w[1]] || (DEF[focus] ? focus : 'hearth'); }
  function maxOf(id) { return D.ROOMS[id].max; }

  // ------------------------------------------------------------------ what stands in a room
  function lister(C) {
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
    
    // anything of one's own: fn({ T, K, P }) -> Object3D (or a generator that returns it); a room's drifting things: fn(K) of scenery3d.js
    r.obj = function (key, fn, o) { add(key, 'obj', [fn], o); }; r.air = function (key, fn, o) { add(key, 'air', [fn], o); };
    // a lantern on its iron arm on the back wall, one hung from a beam (y: its ring), both with their light
    r.bracket = function (key, x, y, k) { var zb = C.zb, z = zb + 0.36; r.make(key, function (B) { KIT.lantern(B, x, y, z, zb); }); r.glow(key + 'g', x, y - 0.17, z + 0.04, 0.55, CANDLE, 0.5); r.lamp(key + 'l', x, y - 0.1, z + 0.5, CANDLE, k || 2, 7, 0.05); };
    r.hanging = function (key, x, y, z, k) { r.make(key, function (B) { B.lantern(x, y, z, C.h - 0.3 - y); }); r.glow(key + 'g', x, y - 0.17, z, 0.55, CANDLE, 0.5); r.lamp(key + 'l', x, y - 0.25, z + 0.12, CANDLE, k || 2, 7, 0.06); };
    r.C = C; return r;
  }


  // the room's own shell, then its things (or, not built yet, dust sheets and boards)
  function listOf(id, d) {
    var F = DEF[id], lv = d.open ? d.rooms[id] || 0 : 0, i = IDS.indexOf(id), step = lv ? F.step(lv) : 0, sh = Object.assign({ left: i ? IDS[i - 1] : 'outside', right: IDS[i + 1] || null }, F.shell ? F.shell(lv) : {}), C = Object.assign({ win: [] }, F.size, { yard: F.yard }, sh), r = lister(C);
    r.shell = function (st, o) { KIT.shell(r, F, st, Object.assign({}, sh, o), d); };
    if (F.walls) F.walls(r, lv, d, step); else r.shell(step);
    if (lv) F.level(r, lv, d); else { var q = lister(C), k; bare(q, id, d); for (k in q.L) { var e = q.L[k], ox = /^(closed|nailed|dim)/.test(k) ? 0 : F.middle || 0; if (e.k === 'make') e.o = Object.assign({}, e.o, { x: (e.o.x || 0) + ox }); else if (e.k === 'shade') e.a[0] += ox; else if (e.k !== 'lamp') e.a[1] += ox; r.L['bare-' + k] = e; } }
    return r.L;
  }
  // not built: bare boards, a dust sheet over what is there, a crate, a broom; hardly any light
  function bare(r, id, d) {
    var C = r.C, s = IDS.indexOf(id), ZB = C.zb, w0 = C.win && C.win[0];
    r.lamp('dim', w0 ? w0[0] : 0.4, 1.7, ZB + 1.4, 0xffd0a0, 1.3, 6, 0);
    if (C.yard) {
      r.make('weeds', function (B) { for (var i = 0; i < 16; i++) B.herb(-1.9 + B.R() * 3.8, 0, ZB + 0.3 + B.R() * 1.9, 0.12, 0.2 + B.R() * 0.3, 12, [0.2, 0.24, 0.12]); });
      r.make('pile', function (B) { B.crate(1.35, 0, -2.4, 0.62, 0.42, 0.5, 0.35, 'old'); B.logs(-1.2, 0, -2.55, 0.9, 2, 0.055, 0.7); for (var i = 0; i < 5; i++) B.box('old', 0.14, 1.7, 0.025, 0.2 + i * 0.16, 0.8, ZB + 0.24, -0.2, 0, 0.03 * (i - 2)); }); r.shade('pile', 1.35, -2.4, 0.75, 0.6); return;
    }
    if (!d.open && id === 'hearth') r.make('closed', function (B) { [[2.15, 0.05], [1.3, -0.04], [0.42, 0.06]].forEach(function (q, i) { B.box('old', 13, 0.2, 0.035, 1.5, q[0], 0.1 + i * 0.01, 0, 0, q[1]); [-1.6, 1.4, 4.6, 6.8].forEach(function (x) { B.sph('iron', 0.014, x, q[0] + (x - 1.5) * q[1], 0.13, [1, 1, 0.5], { seg: 8 }); }); }); });
    var up = function (v, a, b, lo) { var t = Math.max(0, Math.min(1, (v - a) / (b - a))); return lo + (1 - lo) * t * t * (3 - 2 * t); };   // (a rise under the cloth)
    var A = function (x, z, ry) { r.prop('sheetA', 'dust_sheet_a', x, 0, z, ry, { none: function (B) { B.sheet(0, 0, 1.9, 0.86, 0.85, 0, function (q) { return up(-q, 0.0, 0.5, 0.78); }); } }); };
    var Bb = function (x, z, ry) { r.prop('sheetB', 'dust_sheet_b', x, 0, z, ry, { none: function (B) { B.sheet(0, 0, 0.8, 1.05, 0.7, 0, function (q, w) { return up(-w, -0.1, 0.5, 0.58); }); } }); };
    var Cc = function (x, z, ry) { r.prop('sheetC', 'dust_sheet_c', x, 0, z, ry, { none: function (B) { B.sheet(0, 0, 1.0, 1.6, 0.6, 0); } }); };
    if (s % 3 === 0) { A(-0.45, -2.25, 0.05); Bb(0.95, -1.8, -0.45); } else if (s % 3 === 1) { Cc(-0.95, -2.5, 0.06); Bb(0.55, -2.0, 0.35); } else { Cc(-1.05, -2.5, -0.05); A(0.6, -2.0, -0.12); }
    r.make('stuff', function (B) { B.crate(1.86, 0, -2.75, 0.55, 0.42, 0.45, 0.2, 'old'); B.crate(1.84, 0.45, -2.77, 0.4, 0.3, 0.36, -0.25, 'old', false); for (var i = 0; i < 4; i++) B.box('old', 0.15, 2.1, 0.026, -1.95 + i * 0.13, 1.02, ZB + 0.27 + i * 0.012, -0.16, 0, 0.02 * (i - 1)); B.broom(1.25, -2.92, 0.2); });
    r.piece('web', 'cobweb', 2.05, 1.9, ZB + 0.12, 0, { scale: 0.8, seed: 2 });
    r.shade('a', 0, -2.1, 2.6, 1.3); r.shade('b', 1.86, -2.75, 0.7, 0.6);
    if (w0) r.make('nailed', function (B) { for (var i = 0; i < 3; i++) B.box('old', w0[2] + 0.3, 0.17, 0.03, w0[0], w0[1] + w0[3] * (i * 0.32 - 0.3), ZB + 0.2, 0, 0, (i - 1) * 0.06 + 0.02); });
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
      if (fin && t[3]) { m.onBeforeCompile = window.AFKFinish.apply(T, m, { fin: fin, mask: t[3], glow: t[4], lum: d.tex.lum, box: d.box }); m.customProgramCacheKey = function () { return 'afkart-fin'; }; m.addEventListener('dispose', function () { t[3].dispose(); if (t[4]) t[4].dispose(); }); }
      return new T.Mesh(g, m);
    });
  }


  function start(P) {
    P.group.updateMatrixWorld(true); P.group.matrixAutoUpdate = false;
    // (what is every room's: not freed with one of them)
    var keep = new Set(); for (var k in P.mats) keep.add(P.mats[k].m); [1, 2].forEach(function () { P.S.flame(1).traverse(function (m) { if (m.material) (keep.has(m.material) ? P.fl = true : keep.add(m.material)); }); });
    if (HS.yard && (YARD[roomOf(P.focus)] || P.now && P.now.open)) HS.yard.want();
    P.h = { rooms: {}, q: [], gens: [], shown: null, go: null, keep: keep, count: {}, ways: [] };
  }
  function lightOf(id, d) { var F = DEF[id], lv = d.open ? d.rooms[id] || 0 : 0, key = id + lv; if (!lightOf[key]) lightOf[key] = F.light ? F.light(lv) : null; return lightOf[key] || KIT.LIGHT[F.wing][lv ? F.step(lv) : 0]; }
  function room(P, id) {
    var h = P.h; if (h.rooms[id]) return h.rooms[id];
    var g = new P.T.Group(); g.name = 'room:' + id; g.scale.setScalar(U); g.visible = false; P.group.add(g); g.updateMatrixWorld(true); g.matrixAutoUpdate = false; g.matrixWorldAutoUpdate = false;
    var Rm = h.rooms[id] = { id: id, g: g, on: {}, kept: {}, old: [], lv: -1 }; apply(P, Rm, P.now); return Rm;
  }
  // what changed: with a level raised before one's eyes the old things go when the new shell stands (turn), the new ones come after it one by one
  function apply(P, Rm, d) {
    var h = P.h, id = Rm.id, lv = d.open ? d.rooms[id] || 0 : 0, L = listOf(id, d), grown = Rm.lv >= 0 && lv !== Rm.lv, seen = grown && h.shown === id && !h.go, k;
    if (grown) { for (k in Rm.kept) out(P, Rm.kept[k]); Rm.kept = {}; }
    for (k in Rm.on) if (!L[k]) {
      unbake(Rm); var on = Rm.on[k]; delete Rm.on[k];
      // (only another trade worked there: its bench and what makes room for it are put away and brought out again, not made anew)
      if (!grown && !on.wait && !on.fig && !on.plant) { Rm.kept[k] = on; stow(on, true); } else if (seen && !on.wait) Rm.old.push(on); else out(P, on);
    }
    for (k in L) if (!Rm.on[k] && Rm.kept[k]) { unbake(Rm); Rm.on[k] = Rm.kept[k]; delete Rm.kept[k]; stow(Rm.on[k], false); }
    for (k in L) if (!Rm.on[k]) { unbake(Rm); var sh = !!L[k].o.shell; Rm.on[k] = { wait: true, shell: sh, hid: seen && sh, anims: [] }; h.q.push({ id: id, key: k, e: L[k], glint: seen && lv > 0 && !sh, on: Rm.on[k] }); }
    if (seen) Rm.turn = true; Rm.lv = lv;
    h.q = h.q.filter(function (j) { var R2 = h.rooms[j.id]; return R2 && R2.on[j.key] === j.on; });
  }
  // the new walls are all made: they change places with the old
  function turned(P, Rm) {
    for (var k in Rm.on) if (Rm.on[k].shell && !pieceIn(Rm.on[k])) return;
    for (k in Rm.on) if (Rm.on[k].hid) { Rm.on[k].hid = false; if (Rm.on[k].o) { Rm.on[k].o.visible = true; } }
    Rm.old.forEach(function (on) { out(P, on); }); Rm.old = []; Rm.turn = false; P.light = lightOf(Rm.id, P.now);
  }
  function out(P, on) {
    on.gone = true; if (on.plant && on.plant.userData.free) on.plant.userData.free(); if (on.o) P.free(on.o, P.h.keep); if (on.fig) on.fig.remove(); if (on.bench && BW) BW.unuse(on.bench);
    if (on.lamp) { var i = P.lamps.indexOf(on.lamp); on.lamp.on = false; if (i >= 0) P.lamps.splice(i, 1); }
  }
  function stow(on, away) { on.away = away; if (on.o) on.o.visible = !away; if (away && on.lamp) on.lamp.on = false; if (on.bench && BW) BW[away ? 'unuse' : 'use'](on.bench); }
  function drop(P, id) { var h = P.h, Rm = h.rooms[id]; unbake(Rm); [Rm.on, Rm.kept].forEach(function (L) { for (var k in L) out(P, L[k]); }); Rm.old.forEach(function (on) { out(P, on); }); if (Rm.g.parent) Rm.g.parent.remove(Rm.g); delete h.rooms[id]; h.q = h.q.filter(function (j) { return j.id !== id; }); h.gens = h.gens.filter(function (q) { if (q.on.gone) { if (!q.free) P.pend--; return false; } return true; }); }
  var BW = window.AFKBenchWork;
  // the bench's kit: the surfaces are the house's own (joinery3d.js), a copy of the material each
  function kitOf(P) {
    var OF = { houseCloth: 'linen', houseLeather: 'leather', wood: 'oak', iron: 'steel' };
    return { T: P.T, envTex: function () { return P.mats.steel.m.envMap; }, surface: function* (name, o) { var m = P.mats[OF[name]].m.clone(); m.color.setRGB(1, 1, 1); if (o.tint) m.color.setRGB(o.tint[0], o.tint[1], o.tint[2]); m.roughness = 1; m.metalness = o.metal == null ? 1 : o.metal; m.normalScale.set(o.ns || 1, o.ns || 1); m.side = P.T.FrontSide; if (o.env) m.envMapIntensity = o.env; m.name = 'bench'; return m; } };
  }
  function pieceIn(on) { return !on.wait && (!on.holds || !!on.o && on.o.children.some(function (c) { return c.visible; })); }

  // a room is made: every piece built and its shaders and pictures ready (its first drawing comes after); there: and drawn
  function made(P, id, drawn) { var Rm = P.h.rooms[id]; if (!Rm || Rm.lv < 0 || P.h.q.some(function (j) { return j.id === id; })) return false; for (var k in Rm.on) { var on = Rm.on[k]; if (!pieceIn(on) && (drawn || !ready(on))) return false; } return true; }
  function ready(on) { return !on.wait && !on.making && on.o && on.o.children.length > 0; }
  function hereIn(P) { var h = P.h, id = roomOf(P.focus); return !!h && h.shown === id && !h.go && made(P, id, true); }
  function maker(P, j) { var s = 7; for (var i = 0; i < j.key.length; i++) s = (s * 31 + j.key.charCodeAt(i)) | 0; return J.maker(P.T, P.S, P.mats, s + IDS.indexOf(j.id) * 977); }
  // (what bears the walls' light throws no shadow of its own)
  var FLAT = /plaster|boards|ceil|flags|earth|soil|glowroom|green|mortar|joint|cotto|tile|slate/;
  function build(P, j) {
    var Rm = P.h.rooms[j.id], on = j.on, e = j.e, a = e.a, o = e.o, T = P.T, g = Rm.g, n0 = P.anims.length; if (!Rm || Rm.on[j.key] !== on || !on.wait) return; on.wait = false; on.holds = /^(make|prop|piece|furn|art|boards|bench|plants|obj|air)$/.test(e.k);
    var made = function (fn) { var B = maker(P, j), it = fn(B); if (it && it.next) while (!it.next().done); return B.done(); };
    var slow = function (it, end) { on.making = true; P.pend++; P.h.gens.push({ on: on, it: it, done: function (v) { P.pend--; on.making = false; if (!on.gone) { end(v); if (on.hid && on.o) on.o.visible = false; if (on.away) stow(on, true); } } }); };
    if (e.k === 'make') {
      var B = maker(P, j), it = a[0](B), end = function () { var q = B.done(); if (e.o.shell) q.traverse(function (m) { if (FLAT.test(m.name)) m.castShadow = false; }); on.o = P.add(q, { into: g, glint: j.glint, x: o.x, y: o.y, z: o.z, prep: e.o.shell ? function (q3) { q3.traverse(function (m) { if (FLAT.test(m.name)) m.castShadow = false; }); } : null }); };
      if (it && it.next) slow(it, end); else end();
    }
    else if (e.k === 'obj' || e.k === 'air') {
      var put = function (v) { if (!v) { on.holds = false; return; } if (v.userData.tick) on.anims.push(v.userData.tick); on.o = P.add(v, { into: g, glint: j.glint, cast: o.cast }); if (e.k === 'air') on.o.scale.setScalar(1 / U); }, v;
      if (e.k === 'air') { v = new T.Group(); P.K.into(v, function () { a[0](P.K); }); put(v); } else { v = a[0]({ T: T, K: P.K, P: P }); if (v && v.next) slow(v, put); else put(v); }
    }
    else if (e.k === 'prop') on.o = P.prop(a[0], { into: g, x: a[1], y: a[2], z: a[3], rot: a[4], scale: Array.isArray(o.scale) ? o.scale.map(function (v) { return v / U; }) : (o.scale || 1) / U, glint: j.glint, none: o.none ? function (hold) { hold.scale.setScalar(typeof o.scale === 'number' ? o.scale : 1); var q = P.add(made(o.none), { into: hold, glint: j.glint }); return q; } : null });
    else if (e.k === 'piece' || e.k === 'furn') on.o = P[e.k](a[0], { into: g, x: a[1], y: a[2], z: a[3], rot: a[4], scale: (o.scale || 1) * (e.k === 'furn' ? 2 : 1 / U), seed: o.seed, tint: o.tint, glint: j.glint });
    else if (e.k === 'lamp') on.lamp = P.lamp(a[0] * U, a[1] * U, a[2] * U, a[3], a[4], a[5] * U, a[6]);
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
      P.h.gens.push({ on: on, it: BW.bench(kitOf(P), a[0]), done: function (me) { P.pend--; on.bench = me; P.add(me.g, { into: on.o, glint: j.glint, prep: function () { if (me.thread) me.thread.castShadow = false; } }); if (!on.gone && !on.away) BW.use(me); on.anims.push(function () { BW.rest(me); }); } }); }
    else if (e.k === 'plants') { on.o = new T.Group(); on.o.position.set(a[1], a[2], a[3]); on.o.scale.setScalar(1 / U); g.add(on.o); on.plant = on.o; P.pend++; var PT = window.AFKPlants;
      PT.load(a[0]).then(function (ok) { P.pend--; if (P.dead || on.gone) return; var q = ok ? PT.bed(a[0], o) : null; if (q) { on.plant = q; P.add(q, { into: on.o, shared: true }); } else { var h0 = P.add(made(a[4]), { into: on.o }); h0.scale.setScalar(U); } }); }
    else if (e.k === 'creature') { var f = P.creature(a[0], { x: o.x * U, z: o.z * U, yaw: o.yaw || 0, y: (o.y || 0) * U, scale: o.scale || 1, clip: o.clip, coat: o.coat }); if (f) { on.fig = f; f.show = P.h.shown === j.id; if (o.tune) o.tune(f, P); } }

    if (on.hid && on.o) on.o.visible = false; if (on.lamp) on.lamp.on = false;
    on.anims = on.anims.concat(P.anims.splice(n0));
  }

  // A room that has stood unchanged a while is drawn as one mesh a material (its pieces are kept, unseen): a third of the drawing calls, in the
  // picture and in the shadows. One material a frame; a change in the room brings the pieces back. (Big pieces, a floor, stay as they are.)
  function unbake(Rm) {
    Rm.still = 0; if (Rm.fixed) { Rm.fixed.forEach(function (o) { o.matrixWorldAutoUpdate = true; }); Rm.fixed = null; } if (!Rm.bake) return; Rm.bake.made.forEach(function (m) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }); Rm.bake.hid.forEach(function (m) { m.visible = true; }); Rm.bake = null;
  }
  function bake(P, Rm, dt) {
      var T = P.T; Rm.still = (Rm.still || 0) + dt; if (Rm.still < 2.2 || Rm.bake && !Rm.bake.bins.length) return;
      if (!Rm.bake) { var bins = {}; Rm.g.updateMatrixWorld(true); Rm.g.children.forEach(function (o) { if (o.visible) o.traverse(function (m) { if (m.isMesh && m.visible && /^joinery:/.test(m.name) && m.geometry.index && m.geometry.attributes.position.count < 9000) { var k = m.material.uuid + m.castShadow; (bins[k] || (bins[k] = [])).push(m); } }); }); Rm.bake = { made: [], hid: [], bins: Object.keys(bins).map(function (k) { return bins[k]; }).filter(function (l) { return l.length > 1; }) };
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

  // ------------------------------------------------------------------ the way from room to room
  function see(P, id) {
    var h = P.h; for (var k in h.rooms) { var Rm = h.rooms[k], v = k === id; Rm.g.visible = v; Rm.g.matrixWorldAutoUpdate = v; if (v) Rm.g.updateMatrixWorld(true); [Rm.on, Rm.kept].forEach(function (L) { for (var q in L) { if (L[q].fig) L[q].fig.show = v; } }); }
    h.shown = id; P.spot = roomOf(P.focus) === id ? P.focus : id; P.light = lightOf(id, P.now); P.aisle = (DEF[id].aisle == null ? -1.1 : DEF[id].aisle) * U; if (P.sky) P.sky.visible = !!DEF[id].yard; stand(P, id);
  }
  function go(P, dt) {
    var h = P.h, id = roomOf(P.focus), G = h.go, now = performance.now();
    if (!h.shown) { room(P, id); see(P, id); return; }
    if (h.shown === id && G && G.st === 'out') { G = h.go = null; }   // (thought better of it)
    if (h.shown === id && !G) { if (P.push) P.push = Math.abs(P.push) < 0.004 ? 0 : P.push * Math.exp(-dt * 14); P.spot = P.focus; h.asked = 0; return; }   // (P.spot: what is seen; a new focus moves neither hero nor camera until the rooms change)
    if (!G || G.st === 'fade' && G.to !== id && h.shown !== id) {
      // (until the other is all there the one before stays; no longer than one waits at a door)
      // (the camera sets out at once all the same and leans at the door till it opens)
      room(P, id); G = h.go = { to: id, from: h.shown, dir: IDS.indexOf(id) > IDS.indexOf(h.shown) ? 1 : -1, st: 'out', t: 0, t0: now, worst: 0, p0: P.push || 0 }; h.waited = 0; h.asked = now;
    }
    G.t += dt; G.n = (G.n || 0) + 1; if (G.last) G.worst = Math.max(G.worst, now - G.last); G.last = now;
    if (G.st === 'out') {
      if (G.to !== id) { room(P, id); G.to = id; G.dir = IDS.indexOf(id) > IDS.indexOf(h.shown) ? 1 : -1; G.p0 = P.push; G.t = 0; h.asked = now; }
      var a = Math.min(1, G.t / 0.18), w = Math.max(0, G.t - 0.18); P.push = G.p0 * (1 - a) + G.dir * (0.42 * a * a + 0.3 * (1 - Math.exp(-w * 1.1)));
      if (a >= 1 && (made(P, id) || now - h.asked >= 4000)) { h.waited = Math.max(0, now - h.asked - 180); h.asked = 0; G.st = 'snap'; P.snap(function () { change(P, G); }); } }
    else if (G.st === 'under') {
      for (var n = 0; G.list.length && (n < 60000);) { var o = G.list.shift(); o.visible = true; o.traverse(function (m) { if (m.geometry && m.geometry.attributes.position) n += m.geometry.attributes.position.count; }); }
      if (!G.list.length && ++G.rest > 2) { G.st = 'fade'; G.t = 0; }
    } else if (G.st === 'fade') { var b = Math.min(1, G.t / 0.38), c = 1 - b; P.push = -G.dir * 0.55 * c * c * c; P.fade(b >= 1 ? 0 : c * c * (3 - 2 * c), 1 + 0.05 * (1 - c * c), G.dir); if (b >= 1) { P.push = 0; h.ways.push({ from: G.from, to: G.to, ms: Math.round(now - G.t0), waited: Math.round(h.waited), worst: Math.round(G.worst) }); if (h.ways.length > 20) h.ways.shift(); h.go = null; } }
  }
  function change(P, G) {
    var h = P.h, Rm = room(P, G.to), C = Object.assign({}, DEF[G.to].size); see(P, G.to); G.st = 'under'; G.t = 0; G.rest = 0;
    G.list = Rm.drawn ? [] : Rm.g.children.filter(function (o) { return o.visible; }); G.list.forEach(function (o) { o.visible = false; }); Rm.drawn = true;
    // (at home the hero comes in by the door; to work they are at the bench already)
    P.push = -G.dir * 0.55; P.cut(/^work:/.test(P.focus) ? null : [(G.dir > 0 ? C.x0 : C.x1) * U, P.aisle]);
  }

  // ------------------------------------------------------------------ the hero at home
  // What the hero does in a room, by its level: { x, z, yaw (metres, the room's frame), via (points from the aisle to there, so no one walks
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
    var F = DEF[id], s = lv && d.open ? F.stand(lv, d) : { x: (F.middle || 0) - 1.55, z: -0.85, yaw: 0.9, home: 'plan' }, sm = STOOL[d.people] || 0, x = s.x, z = s.z, yaw = s.yaw, o = { clip: s.seat ? 'sit' : 'ease', trade: s.trade || (s.home ? 'home_' + s.home : null), tier: 6, book: !!s.book };
    if (s.at && P) { var w = P.workAt(s.trade, { x: s.at[0] * U, z: s.at[1] * U }, yaw); if (w) { x = w.x / U; z = w.z / U; o.lift = w.lift || 0; } else { x = s.at[0]; z = s.at[1] - 0.65; } }
    if (s.seat) { var b = sm ? 0.05 + sm * 0.4 : 0; x -= Math.sin(yaw) * b; z -= Math.cos(yaw) * b; o.seat = s.seat * U; o.foot = sm * U; o.stool = sm; }   // (short thighs sit further back, the feet on a stool)
    if (s.lift) o.lift = s.lift * U;   // (what the room stands a short hero on; the vault)
    if (x == null) { x = 0; z = -1; }
    o.x = x * U; o.z = z * U; o.yaw = yaw; o.via = (s.via || []).map(function (q) { return [q[0] * U, q[1] * U]; }); return o;
  }
  var cam = function (v) { return { cam: { x: v.from[0] * U, y: v.from[1] * U, z: v.from[2] * U, tx: v.at[0] * U, ty: v.at[1] * U, tz: v.at[2] * U }, fit: [v.w * U, v.h * U] }; };
  function viewOf(v, lv) { v = typeof v === 'function' ? v(lv) : v; var s = cam(v); if (v.narrow) s.narrow = cam(v.narrow); return s; }
  // the trades' own spots: the stand worked out for this hero's size, the camera round the hero and the work (or the room's own view of it)
  function workSpot(P, trade) {
    var A = WORK[trade], lv = P && P.now.rooms[A.room] || 0, lt = A.late; if (lt && lv >= lt.lv) A = Object.assign({}, A, { at: lt.at }); var sz = P ? P.heroSize() : 1, s1 = Math.min(1, sz), w = P && !A.reach ? P.workAt(trade, { x: A.at[0] * U, z: A.at[1] * U }, A.yaw) : null, k = (A.reach || 0.35) * s1, look = A.look || [0, 0];
    var hx = w ? w.x / U : A.at[0] - Math.sin(A.yaw) * k / U, hz = w ? w.z / U : A.at[1] - Math.cos(A.yaw) * k / U, lift = w ? w.lift || 0 : 0;
    var top = Math.max(0.66, lift + 0.86 * sz * (A.low ? 0.72 : 1)) + (A.tall || 0), h = top * 1.22 + 0.08, tx = ((hx + A.at[0]) / 2 + look[0]) * U, ty = top * 0.5 + look[1], tz = (hz + A.at[1]) / 2 * U;
    var s = A.view ? viewOf(A.view, lv) : { cam: { x: tx + 0.3, y: ty + 0.58, z: tz + 2.95, tx: tx, ty: ty, tz: tz }, fit: [1.9, h] }; s.room = A.room; s.point = { x: A.at[0] * U, y: A.low ? 0.5 : 0.68, z: A.at[1] * U };
    s.stand = { x: hx * U, z: hz * U, yaw: A.yaw, trade: trade, brisk: 1.6, lift: lift, via: (A.via || []).map(function (q) { return [q[0] * U, q[1] * U]; }) }; return s;
  }
  function stand(P, id) {
    var lv = P.now.open ? P.now.rooms[id] || 0 : 0, s = viewOf(DEF[id].view, lv); s.stand = standOf(P, id, lv, P.now); spots[id] = s; for (var tr in WORK) if (WORK[tr].room === id) spots['work:' + tr] = workSpot(P, tr);
  }
  function add(id, F) {
    DEF[id] = F; for (var t in WORKROOM) if (WORKROOM[t] === id) { delete WORKROOM[t]; delete WORK[t]; delete spots['work:' + t]; }
    for (t in F.work) { WORK[t] = Object.assign({ room: id }, F.work[t]); WORKROOM[t] = id; spots['work:' + t] = workSpot(null, t); }
    spots[id] = viewOf(F.view, 1); spots[id].stand = standOf(null, id, 0, {});
  }

  // what the hero has in their hands or under their feet: a basket, an open book, a footstool - there while they are at it
  function held(P) {
    var H = P.hero, T = P.T; if (!P.hold) { P.hold = {}; [['book', function (B) { B.openbook(0, 0, 0, 0.85, 0); }], ['basket', function (B) { B.basket(0, -0.1, 0, 0.17, 0.16, 'apple'); }], ['stool', function (B) { B.box('dark', 0.46, 0.05, 0.32, 0, 0.975, 0); [-1, 1].forEach(function (s) { B.box('dark', 0.04, 0.95, 0.26, s * 0.18, 0.475, 0); }); }]].forEach(function (q) { var B = J.maker(T, P.S, P.mats, 7); q[1](B); var g = P.add(B.done(), {}); g.visible = false; g.scale.setScalar(U); P.hold[q[0]] = g; }); }
    var sit = H && H.clip === 'sit', c = H ? Math.cos(H.rot) : 1, s = H ? Math.sin(H.rot) : 0, k = P.sz || 1, put = function (g, on, y, z, rx) { g.visible = !!on; if (on) { g.position.set(H.x + s * z, H.y + (H.lift || 0) + y, H.z + c * z); g.rotation.set(0, 0, 0); g.rotation.order = 'YXZ'; g.rotation.y = H.rot; g.rotation.x = rx || 0; } };
    put(P.hold.book, H && H.book && (sit || H.trade), sit ? (H.seat + 0.135 * k) : 0.55 * k * (k < 0.9 ? 0.92 : 1), sit ? 0.225 * k : 0.2 * k, sit ? 0.5 : 0.75); P.hold.book.scale.setScalar(U * (0.4 + 0.6 * k));
    put(P.hold.basket, H && H.trade === 'home_carry', 0.45 * k * (k < 0.9 ? 0.92 : 1), 0.2 * k, 0); P.hold.basket.scale.setScalar(U * (0.4 + 0.6 * k));
    put(P.hold.stool, sit && H.foot > 0.01, 0, 0.21 * Math.max(0.62, k), 0); if (sit && H.foot > 0.01) P.hold.stool.scale.set(U, H.foot, U);
  }
  // ------------------------------------------------------------------ rooms not written yet: houserooms3d.js in the shared shell
  // win: [middle, width, foot, top]
  var OLD = {
    larder: { win: [1.35, 0.6, 1.35, 2.05], floor: 'flags' }, armoury: {}, forge: { win: [1.5, 0.7, 1.2, 2.1], floor: 'flags' }, workshop: { win: [0.1, 1.1, 1.05, 2.15] }, loom: { win: [-0.55, 1.9, 0.85, 2.25] },
    still: { win: [0.75, 0.7, 1.2, 2.1], floor: 'flags' }, garden: { yard: true }, kennel: { yard: true }, library: { wing: 'stone', win: [0.05, 0.8, 0.95, 2.45], floor: 'boards' }, vault: { wing: 'stone' }, trophy: { wing: 'stone', floor: 'boards' }, shrine: { wing: 'stone' }, hearth: { win: [1.55, 0.8, 1.0, 2.1] }
  };
  function old(id) {
    var Q = OLD[id], w = Q.win, X = 3.3, V = { at: [0, 1.15, -1.55], from: [0.25, 1.88, 5.35], w: 4.5, h: 2.62 }, work = {}; for (var t in HR.WORK) if (HR.WORK[t].room === id) work[t] = HR.WORK[t];
    return { id: id, old: true, wing: Q.wing || 'timber', yard: Q.yard, size: { x0: -X, x1: X, zb: HR.ZB, h: HR.H }, step: function (lv) { return lv < 2 ? 1 : lv < maxOf(id) ? 2 : 3; }, level: HR.ROOMS[id], view: V, stand: STAND[id], work: work, aisle: -0.7,
      shell: function () { var o = { win: w ? [[w[0], (w[2] + w[3]) / 2, w[1], w[3] - w[2]]] : [], posts: [-2.35, 2.35], light: function (x, z) { return 0.62 + 0.4 * KIT.bell(x, w ? w[0] : 0, 1.8) * KIT.bell(z, -1.6, 1.6); } }; if (Q.floor) o.floor = Q.floor; return o; },
      light: Q.yard ? function () { return { hemi: [0xc4bccc, 0x5a4630, 0.62], key: [0xffd8a4, 0.75], rim: [0xffb880, 0.6], torch: 0.16, sun: 0.4 }; } : null, walls: Q.yard ? yard.bind(null, id) : null };
  }
  // the yard between the wings, under the evening sky: its wall of field stones, flags and soil, on one side the house's own wall with the way in
  function yard(id, r, lv, d) {
    var C = r.C, zb = C.zb, L = id === 'garden', a = L ? C.x0 : -9, b = L ? 9 : C.x1, S = { shell: true }, hh = 1.75;
    r.make('shell:ground', function (B) {
      B.face('earth', { to: '+y', a0: -60, a1: 60, b0: -70, b1: 7, at: -0.05, step: 5, ao: function () { return 1.6; } }); B.face('flags', { to: '+y', a0: a, a1: b, b0: -1.12, b1: 4, at: -0.003, step: 0.4, grain: 2, ao: function () { return 1.5; } }); B.face('soil', { to: '+y', a0: a, a1: b, b0: zb, b1: -0.82, at: 0.001, step: 0.4, ao: function (x, y, z) { return 0.8 + 0.5 * Math.min(1, (z - zb) / 0.8); } });
      for (var i = 0; i < 5; i++) B.cyl('old', 0.025, 0.03, 0.95, L ? 2.6 : -2.6, 0.47, zb + 0.25 + i * 0.5, 0, 0, 0, { seg: 8 }); for (i = 0; i < 6; i++) B.box('old', 0.022, 0.07, 2.2, (L ? 2.6 : -2.6) + (i % 2 ? 0.02 : -0.02), 0.16 + i * 0.13, zb + 1.25);
    }, S);
    r.make('shell:wall', function* (B) { B.face('joint', { to: '+z', a0: a, a1: b, b0: 0, b1: hh, at: zb - 0.02 }); yield* KIT.wall(B, a, b, 0, hh, zb, [], function (x, y) { return 0.8 + 0.35 * Math.min(1, y / 0.6); }, true); for (var x = a; x < b - 0.05; x += 0.42) B.box('stone', 0.41, 0.09, 0.42, x + 0.21, hh + 0.04 + B.R() * 0.012, zb - 0.12, 0, (B.R() - 0.5) * 0.04, 0); }, S);
    r.make('shell:side', function* (B) { var s = L ? -1 : 1, x = L ? C.x0 : C.x1; yield* KIT.sideOf(B, Object.assign({}, C, { light: function () { return 1.2; }, wing: L ? 'timber' : 'stone' }), s, L ? 'still' : 'library', 2, d); for (var i = 0; i < 9; i++) B.box('dark', 0.62, 0.05, 0.62, x - s * 0.1, C.h + 0.03 + (i % 2) * 0.012, zb + 0.3 + i * 0.63, 0, 0, s * 0.32); }, S);
    r.obj('shell:grass', function (e) { var K = e.K, R = K.rng(77), n = 4200, A = new Float32Array(n * 4), Bb = new Float32Array(n * 4), k; for (k = 0; k < n; k++) { var x = a + 0.1 + R() * (b - a - 0.2), z = zb + 0.05 + R() * 2.25; A.set([x * U, 0, z * U, R()], k * 4); Bb.set([0.025 + R() * (z < zb + 0.3 ? 0.11 : 0.04), 0.006 + R() * 0.005, R() * 6.283, 0.2 + R() * 0.3], k * 4); } var g = new e.T.Group(); g.add(K.S.grass(A, Bb, { tint: [0.78, 0.8, 0.5], sun: [-0.5, 0.3, -1], sunCol: [0.9, 0.66, 0.4] })); g.scale.setScalar(1 / U); return g; }, { shell: true, cast: false });
    r.obj('shell:trees', function (e) { var g = new e.T.Group(); g.scale.setScalar(1 / U); g.add(e.K.trees((L ? [[-0.8, -5.2, 0.42, 21], [2.6, -5.6, 0.45, 25], [4.8, -7.2, 0.6, 31]] : [[-3.4, -5.6, 0.45, 24], [-0.6, -5.3, 0.42, 25], [1.6, -7.2, 0.58, 31]]).map(function (q) { return { kind: 'oak', x: q[0] * U, z: q[1] * U, scale: q[2], seed: q[3] }; }), { tint: [1.0, 0.92, 0.62], bark: [0.62, 0.52, 0.46] })); return g; }, { shell: true, cast: false });
  }
  HS.list = listOf; HS.rooms = DEF;
  IDS.forEach(function (id) { add(id, old(id)); }); HS.onRoom(function (id) { if (DEF[id]) add(id, HS.ROOMS[id]); });

  // ------------------------------------------------------------------ the place
  window.AFKPlaces.add('house', {
    name: 'your house', first: 'hearth', order: IDS, workRoom: WORKROOM, spots: spots, home: true, stand: spots.hearth.stand, aisle: -1.1 * U, drift: 0.03, shadow: 6, still: true, hazard: 0.4, look: LOOK, light: KIT.LIGHT.timber[2],
    label: function (id, d) { return d && !d.open ? D.ROOMS[id].name + ' \u00b7 opens at level ' + d.openAt : D.ROOMS[id].name + ' ' + (d ? d.rooms[id] || 0 : 0) + ' / ' + D.ROOMS[id].max; },
    build: function* (K, P) {
      P.K = K; P.mats = yield* KIT.mats(K); P.pend++; P.h0 = true;
      // (the sky of the yard; the rooms have the land in their windows)
      P.sky = new K.T.Group(); P.sky.name = 'house:sky'; P.sky.visible = false; K.add(P.sky, {}); K.into(P.sky, function () { K.sky({ top: 0x8a8cac, horizon: 0xffcc92, moon: [0.03, 0.115, -1], moonCol: 0xffdca8 }); K.skyline({ kind: 'hills', col: 0x8c8878, seed: 13, r: 46, h: 5.5, layer: 2 }); K.skyline({ kind: 'trees', col: 0x5c6440, seed: 9, r: 40, h: 3.8, layer: 0 }); }); yield;
      // (shown when the room that is asked for is made)
      for (var t0 = performance.now(); performance.now() - t0 < 6000 && !(P.h && P.h.shown && made(P, P.h.shown));) yield 'wait';
    },
    sync: function (P, d) { P.next = d; if (!d.open && !P.shut) P.shut = P.label('Opens at hero level ' + d.openAt, { x: 3.9 * U, y: 1.72 * U, z: 0.1 * U }, 'big'); if (d.open && P.shut) { P.shut.remove(); P.shut = null; } },
    update: function (P, dt) {
      // (the shown room's furniture is asked for while the surfaces are still being made)
      if (!P.mats) { if (P.next && !P.asked && window.AFKProps) { P.asked = true; var La = listOf(roomOf(P.focus), P.next), nm = []; for (var ka in La) if (La[ka].k === 'prop') nm.push(La[ka].a[0]); window.AFKProps.want(nm); } return; }
      if (!P.h) start(P);
      var h = P.h, k;
      if (P.next) { P.now = P.next; P.next = null; P.sz = null; IDS.forEach(function (id) { h.count[id] = Object.keys(listOf(id, P.now)).length; }); for (k in h.rooms) apply(P, h.rooms[k], P.now); }
      if (!P.now) return;
      // (where they stand depends on their size: asked again when the hero's figure is there)
      if (P.sz !== P.heroSize()) { P.sz = P.heroSize(); IDS.forEach(function (id) { stand(P, id); }); }
      held(P); go(P, dt);
      var want = roomOf(P.focus), work = P.focus !== want, cold = !P.group.visible, t0 = performance.now(), max = cold ? 26 : 5, i = IDS.indexOf(want), Rs = h.rooms[h.shown], ok = made(P, want);
      if (Rs && Rs.turn) turned(P, Rs);
      for (k in h.rooms) { var Rk = h.rooms[k], on = k === h.shown, kk; for (kk in Rk.on) { var p = Rk.on[kk]; if (p.lamp) p.lamp.on = on; if (on) for (var n = 0; n < p.anims.length; n++) p.anims[n](P.t, dt); } if (on && DEF[k].tick) DEF[k].tick(P, P.now, Rk); }
      // rooms: neighbours are made when there is nothing else to do; those further off are freed, one a frame
      if (ok && !h.go && !cold) {
        var near = work ? [] : [IDS[i + 1], IDS[i - 1]].filter(Boolean), idle = !h.q.length && !h.gens.length && !P.wait.length && !(P.glints > 0) && P.t > 1; for (k in h.rooms) if (k !== want && k !== h.shown && near.indexOf(k) < 0) { drop(P, k); break; }
        if (idle && !P.busy()) for (n = 0; n < near.length; n++) if (!h.rooms[near[n]]) { room(P, near[n]); break; }
      }
      // what is to be built, a few ms a frame: what was begun, then the room asked for before the others
      while (h.gens.length && (cold || !P.busy()) && performance.now() - t0 < max) { var ge = h.gens[0]; if (ge.on.gone) { h.gens.shift(); P.pend--; continue; } try { var gr = ge.it.next(); if (gr.done) { h.gens.shift(); ge.done(gr.value); } } catch (e) { h.gens.shift(); P.pend--; ge.on.making = false; console.warn('house: ' + (e && e.stack || e)); } }
      // (a level just built: its pieces come one after another, once the walls stand and the camera is there to see them)
      var nr = P.near; h.gap = (h.gap || 0) - dt; if (h.q.length && !h.gens.length) h.q.sort(function (a, b) { return (b.id === want) - (a.id === want) || (b.e.o.shell ? 1 : 0) - (a.e.o.shell ? 1 : 0); });
      while (h.q.length && !h.gens.length && (cold || !P.busy()) && performance.now() - t0 < max) {
        var at = h.q.findIndex(function (j2) { return !j2.glint; }), j; if (at < 0) { if (Rs && Rs.turn || h.gap > 0 || !nr && h.gap > -1.5) break; h.gap = h.step = Math.min(0.14, Math.max(0.02, h.gap < -0.5 || !h.step ? 1.8 / h.q.length : h.step)); at = 0; }
        j = h.q.splice(at, 1)[0]; try { build(P, j); } catch (e) { console.warn('house ' + j.id + ' ' + j.key + ': ' + (e && e.stack || e)); } if (j.glint) break;
      }
      if (Rs && !h.go && !Rs.turn && !h.q.length && !h.gens.length && !P.wait.length && !P.show.length && !(P.glints > 0) && hereIn(P)) bake(P, Rs, dt);
      if (P.h0 && made(P, want)) { P.h0 = false; P.pend--; }
    },
    info: function (P) { var o = {}, h = P.h; IDS.forEach(function (id) { o[id] = { lv: h && P.now ? P.now.open ? P.now.rooms[id] || 0 : 0 : -1, n: h ? h.rooms[id] ? Object.keys(h.rooms[id].on).length : h.count[id] || 0 : 0 }; }); return { rooms: o, queue: h ? h.q.length + h.gens.length : -1, room: roomOf(P.focus), shown: h && h.shown, way: !!(h && h.go), ways: h ? h.ways : [], made: h ? Object.keys(h.rooms) : [], here: hereIn(P) }; }
  });
})();
