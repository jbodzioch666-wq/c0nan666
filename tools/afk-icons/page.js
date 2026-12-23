/* Depthcrawl AFK - the icon studio: runs in the game's page (shoot.js puts it there). window.IconStudio.
 *   make(cls, tier, slot) -> Promise<{ c128, big, note }>: one gear picture: the class's own piece at that tier (or its part of the body mesh, cut out), with
 *   the game's materials and finishes (body3d.js, finish3d.js), in this file's own light, on the icons' dark brown ground.
 * Armour is one mesh with the hero. It is cut out here on the points of the mesh as the art file has it (arms a little out): each cut is a smooth number a
 * point (a height, the way along an arm, a bone's weight, "is skin"), and the triangles are cut where it is 0, so the edges are clean. PARTS has the places,
 * by body file. The cloth's inside is drawn dark. */
(function () {
  'use strict';
  var T = window.THREE, S = 1024, FOV = 16;
  var ARMOUR = { chest: 1, legs: 1, hands: 1, feet: 1 };

  // ---------------------------------------------------------------- where each body is cut
  // Heights are shares of the body's height (the file's `h`), 0 the ground. Along an arm: 0 the shoulder, 1 the elbow, 2 the wrist, over 2 the hand.
  //   chest [foot, neck, arm]: the garment's lower end (0: the whole hanging garment, its legs left out), nothing over `neck`, the sleeves up to `arm`
  //   legs [foot, top]; feet: up to there; hands [from, to]
  var PARTS = window.AFK_ICON_PARTS || {};

  // what is skin (r g b 0..255 of the colour map): only asked for near the neck, on arms and thighs
  function hsv(r, g, b) { var M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, M ? d / M : 0, M / 255]; }
  var SKIN = {
    pale: function (h, s, v) { return (h < 34 || h > 350) && s > 0.16 && s < 0.62 && v > 0.42; },
    paleArm: function (h, s, v) { return (h < 34 || h > 335) && s > 0.16 && s < 0.66 && v > 0.36; },
    beard: function (h, s, v) { return (h < 35 || h > 345) && s > 0.1 && v > 0.12; },   // (the Dwarf's neck: his red beard and braids too)
    fairArm: function (h, s, v) { return (h < 34 || h > 335) && s > 0.08 && s < 0.52 && v > 0.5; },
    orc: function (h, s, v) { return h > 33 && h < 75 && s > 0.17 && v > 0.22; },
    red: function (h, s, v) { return (h < 18 || h > 352) && s > 0.42 && v > 0.25; },
    scale: function (h, s, v) { return h > 8 && h < 48 && s > 0.2 && v > 0.12; }
  };
  var SKIN_OF = { warden: ['pale', 'paleArm'], vow: ['beard', 'fairArm'], purse: ['pale', 'paleArm'], pyro: ['pale', 'paleArm'], stalker: ['pale', 'paleArm'], reaver: ['orc', 'orc'], hex: ['red', 'red'], lantern: ['scale', 'scale'] };   // at the neck, on the limbs

  // ---------------------------------------------------------------- the studio
  var R = null, sc, cam, BODY, hold, env, key, L;
  function setup() {
    if (R) return;
    var cv = document.createElement('canvas');
    R = window.DC3D.renderer({ canvas: cv, antialias: true, alpha: true, shadows: true, pixelRatio: 1, preserveDrawingBuffer: true }); R.setSize(S, S, false); R.setClearColor(0, 0);
    sc = new T.Scene(); cam = new T.PerspectiveCamera(FOV, 1, 0.05, 60); hold = new T.Group(); sc.add(hold); BODY = window.AFKBody.create({ T: T });
    var dir = function (c, i, x, y, z) { var l = new T.DirectionalLight(c, i); l.position.set(x, y, z).multiplyScalar(4); l.userData.i = i; sc.add(l); sc.add(l.target); return l; };
    L = { hemi: new T.HemisphereLight(0xfff0dc, 0x3a2c20, 0.95), key: dir(0xffe9cf, 2.3, -0.55, 0.75, 0.9), fill: dir(0xe4e4ea, 0.8, 0.9, 0.1, 0.8), rimR: dir(0xffc98a, 2.0, 0.95, 0.45, -0.75), rimL: dir(0xffd9ae, 1.5, -0.95, 0.35, -0.7) };
    sc.add(L.hemi); key = L.key; key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.001; key.shadow.radius = 5;
    // (a room to mirror, for pieces worn as painted: they have no sky of their own as finish3d.js gives the finished ones)
    var room = new T.Scene(), g = new T.SphereGeometry(5, 32, 16), cols = [], pa = g.attributes.position;
    for (var i = 0; i < pa.count; i++) { var y = pa.getY(i) / 5, x = pa.getX(i) / 5, c = new T.Color().setRGB(0.16, 0.12, 0.09).lerp(new T.Color(1, 0.96, 0.9), Math.max(0, Math.min(1, y * 0.7 + 0.4))); c.multiplyScalar(1 + Math.max(0, -x) * 0.8); cols.push(c.r, c.g, c.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); room.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    var pm = new T.PMREMGenerator(R); env = pm.fromScene(room, 0.04).texture; pm.dispose();
  }

  // ---------------------------------------------------------------- a class dressed at a tier (kept: the next slots take it)
  var now = null;
  async function dress(cls, tier, key0) {
    setup(); var id = cls + tier + (key0 || ''); if (now && now.id === id) return now;
    if (now) { BODY.detach(now.f); sc.remove(now.h.object3D); try { now.h.dispose(); } catch (e) { /* ignore */ } now = null; }
    var D = window.AFK_DATA, K = D.CLASSES[cls], F = D.FAMILIES[K.fam].bases, g = {};
    ['chest', 'legs', 'hands', 'feet', 'head'].forEach(function (s) { g[s] = { tier: tier, fam: K.fam, base: F[s] }; });
    g.weapon = { tier: tier, base: K.weapon }; if (K.offhand) g.offhand = { tier: tier, base: K.offhand };
    var spec = { cls: cls, people: K.people, gear: g, headgear: true }, look = window.AFKScene.heroLook(spec), h = window.DC3D.hero(look, {}), f = { h: h, ready: false, dead: false, kind: 'hero' };
    sc.add(h.object3D); await h.ready; f.ready = true; h.play('idle'); h.update(0.016);
    var kb = key0 || window.AFKBody.pick(spec, false); BODY.set(f, kb, window.AFKScene.bodyOpt(spec, look, false)); await BODY.ready(f);
    h.object3D.visible = false;
    if (!f.afkBody || f.afkBody.key !== kb) throw new Error(cls + ' ' + tier + ': no body ' + kb);
    var set = window.AFKBody.gearSet(spec, false); now = { id: id, cls: cls, tier: tier, key: kb, f: f, h: h, B: f.afkBody, set: set }; return now;
  }

  // a material of the game's with the far side of its cloth drawn dark
  function inside(m, dark) {
    var o = m.clone(), was = m.onBeforeCompile, wk = m.customProgramCacheKey; o.side = T.DoubleSide; o.shadowSide = T.DoubleSide;
    if (!m.userData.fin) { o.envMap = env; o.envMapIntensity = 0.55; }
    o.onBeforeCompile = function (sh, r) { was.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '  if (!gl_FrontFacing) outgoingLight *= ' + dark.toFixed(3) + ';\n#include <opaque_fragment>'); };
    o.customProgramCacheKey = function () { return wk.call(m) + '|in' + dark; }; return o;
  }

  // ---------------------------------------------------------------- cutting
  var RAW = {}, CUT = {};
  function b64(s, A) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); }
  // the body's points with the numbers the cuts go by: [x y z | n3 | tan4 | uv2 | edge4 | arm weight, forearm weight, way along the arm, leg weight, head weight, hair, skin], metres / h
  var NV = 23, iA = 16, iF = 17, iU = 18, iL = 19, iH = 20, iR = 21, iS = 22;
  async function raw(C) {
    if (RAW[C.key]) return RAW[C.key];
    var d = window.AFKArt['hero_' + C.key], g = C.B.headSkin.g, h = d.h || 1.75, H = d.hosts, J = d.joints, n = g.attributes.position.count, k = 1 / (C.B.e.dcH || 0.86);
    var im = new Image(); im.src = d.tex.col; await im.decode(); var N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; var x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, N, N);
    // (the finish's mask knows what is metal, leather and cloth: that is never skin)
    var mk = null; if (d.tex.mask) { var mi = new Image(); mi.src = d.tex.mask; await mi.decode(); var c2 = document.createElement('canvas'); c2.width = c2.height = N; var x2 = c2.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); x2.drawImage(mi, 0, 0, N, N); mk = x2.getImageData(0, 0, N, N).data; }
    var px = x.getImageData(0, 0, N, N).data, is = SKIN_OF[C.cls].map(function (n) { return SKIN[n]; }), sk = [0, 1, 2].map(function () { return new Uint8Array(N * N); }), q; for (var i = 0; i < N * N; i++) { q = hsv(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); var got = mk && mk[i * 4] + mk[i * 4 + 1] + mk[i * 4 + 2] > 90; for (var e0 = 0; e0 < 2; e0++) sk[e0][i] = is[e0](q[0], q[1], q[2]) && !got ? 1 : 0; sk[2][i] = got ? 0 : 1; }   // (the last: what the mask does not know: trousers under an open coat)
    // (the share of skin round a texel: a soft number, so its edge is a line)
    var skin = function (u, v, kind) { var X = Math.round(u * N), Y = Math.round((1 - v) * N), s = 0, c = 0; for (var a = -3; a <= 3; a++) for (var b = -3; b <= 3; b++) { var X1 = X + a, Y1 = Y + b; if (X1 < 0 || Y1 < 0 || X1 >= N || Y1 >= N) continue; c++; s += sk[kind][Y1 * N + X1]; } return c ? s / c : 0; };
    var si = b64(d.si, Uint8Array), sw = b64(d.sw, Uint8Array), grp = H.map(function (s) { return /^(sh)/.test(s) ? 1 : /^(el|hand)/.test(s) ? 2 : /^(hip-|hip1|knee|ankle)/.test(s) ? 3 : s === 'head' ? 4 : 0; });
    var hair = d.hair ? b64(d.hair, Uint8Array) : null, free = d.free ? b64(d.free, Uint8Array) : null, P = g.attributes.position, V = new Float32Array(n * NV), v3 = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
    var arm = ['R', 'L'].map(function (s) { return ['sh', 'el', 'wr', 'hand'].map(function (j) { return new T.Vector3().fromArray(J[j + s]).multiplyScalar(1 / h); }); });
    var at = function (name, i, c) { var A = g.attributes[name]; return A ? A.getComponent(i, c) : 0; }, c;
    for (i = 0; i < n; i++) {
      var o = i * NV, w = [0, 0, 0, 0, 0]; for (c = 0; c < 4; c++) w[grp[si[i * 4 + c]]] += sw[i * 4 + c] / 255;
      v3.fromBufferAttribute(P, i).multiplyScalar(k); V[o] = v3.x; V[o + 1] = v3.y; V[o + 2] = v3.z;
      for (c = 0; c < 3; c++) V[o + 3 + c] = at('normal', i, c); for (c = 0; c < 4; c++) { V[o + 6 + c] = at('tangent', i, c); V[o + 12 + c] = at('aEdge', i, c); } V[o + 10] = at('uv', i, 0); V[o + 11] = at('uv', i, 1);
      var Q = arm[v3.x < 0 ? 0 : 1], best = 1e9, U = 0; for (c = 0; c < 2; c++) { a.copy(Q[c]); b.copy(Q[c + 1]).sub(a); var t = v3.clone().sub(a).dot(b) / b.lengthSq(), t1 = Math.max(c ? 0 : -9, Math.min(c ? 9 : 1, t)), ds = a.clone().addScaledVector(b, t1).distanceTo(v3); if (ds < best) { best = ds; U = c + t1; } }
      V[o + iA] = w[1] + w[2]; V[o + iF] = w[2]; V[o + iU] = U; V[o + iL] = w[3]; V[o + iH] = w[4]; V[o + iR] = hair ? Math.min(1, hair[i]) : free && free[i] ? 1 : 0; V[o + iS] = -1;
    }
    return (RAW[C.key] = { V: V, ix: g.index.array, skin: skin, arm: arm });
  }
  // soup: [[a, b, c] of point arrays]; kept where fn(point) > 0
  function clip(tris, fn) {
    var out = [];
    for (var i = 0; i < tris.length; i++) {
      var t = tris[i], f = [fn(t[0]), fn(t[1]), fn(t[2])]; if (f[0] > 0 && f[1] > 0 && f[2] > 0) { out.push(t); continue; } if (f[0] <= 0 && f[1] <= 0 && f[2] <= 0) continue;
      var p = []; for (var j = 0; j < 3; j++) { var a = t[j], b = t[(j + 1) % 3], fa = f[j], fb = f[(j + 1) % 3]; if (fa > 0) p.push(a); if ((fa > 0) !== (fb > 0)) { var s = fa / (fa - fb), m = new Float32Array(NV); for (var c = 0; c < NV; c++) m[c] = a[c] + (b[c] - a[c]) * s; p.push(m); } }
      for (j = 2; j < p.length; j++) out.push([p[0], p[j - 1], p[j]]);
    }
    return out;
  }
  function split(tris, max) {   // (smaller triangles where the skin's edge is looked for)
    var out = [], st = tris.slice(), mid = function (a, b) { var m = new Float32Array(NV); for (var c = 0; c < NV; c++) m[c] = (a[c] + b[c]) / 2; return m; }, len = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    while (st.length) { var t = st.pop(), l = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])], j = l[0] >= l[1] && l[0] >= l[2] ? 0 : l[1] >= l[2] ? 1 : 2; if (l[j] <= max) { out.push(t); continue; } var a = t[j], b = t[(j + 1) % 3], c = t[(j + 2) % 3], m = mid(a, b); st.push([a, m, c], [m, b, c]); }
    return out;
  }
  // loose scraps (a piece smaller than `share` of the largest) go
  function whole(tris, share) {
    var id = new Map(), par = [], find = function (i) { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, k = function (p) { var s = Math.round(p[0] * 3000) + ',' + Math.round(p[1] * 3000) + ',' + Math.round(p[2] * 3000), i = id.get(s); if (i === undefined) { id.set(s, i = par.length); par.push(i); } return i; };
    var own = tris.map(function (t) { var a = find(k(t[0])), b = find(k(t[1])), c = find(k(t[2])); par[b] = a; par[find(c)] = find(a); return a; }), area = {}, top = 0;
    tris.forEach(function (t, i) { var r = own[i] = find(own[i]), ux = t[1][0] - t[0][0], uy = t[1][1] - t[0][1], uz = t[1][2] - t[0][2], vx = t[2][0] - t[0][0], vy = t[2][1] - t[0][1], vz = t[2][2] - t[0][2]; area[r] = (area[r] || 0) + Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); top = Math.max(top, area[r]); });
    return tris.filter(function (t, i) { return area[own[i]] >= top * share; });
  }
  function smax(a, b) { return a > b ? a : b; }
  async function cut(C, slot) {
    var id = C.key + slot; if (CUT[id]) return CUT[id];
    var W = await raw(C), p = PARTS[C.key], V = W.V, ix = W.ix, tris = [], i, V1 = function (i) { return V.subarray(i * NV, i * NV + NV); };
    if (!p) throw new Error('PARTS has no ' + C.key);
    for (i = 0; i < ix.length; i += 3) tris.push([V1(ix[i]), V1(ix[i + 1]), V1(ix[i + 2])]);
    var on = function (fn) { tris = clip(tris, fn); }, q = p[slot], sk = p.skin == null ? 0.5 : p.skin;
    // skin near `where` (a point -> true) goes
    var bare = function (kind, where) {
      var a = [], b = []; tris.forEach(function (t) { (where(t[0]) || where(t[1]) || where(t[2]) ? a : b).push(t); });
      a = split(a, 0.006); var seen = new Set(); a.forEach(function (t) { t.forEach(function (v) { if (!seen.has(v)) { seen.add(v); v[iS] = where(v) ? W.skin(v[10], v[11], kind) : 0; } }); });
      tris = clip(a, function (v) { return sk - v[iS]; }).concat(b);
    };
    if (slot === 'chest') {
      on(function (v) { return q[1] - v[1]; });
      on(function (v) { return smax(0.45 - v[iA], q[2] - v[iU]); }); on(function (v) { return smax(0.4 - v[iF], q[2] - v[iU]); });
      on(function (v) { return 0.35 - v[iH]; }); on(function (v) { return 0.5 - v[iR]; });
      on(function (v) { return smax(0.5 - v[iL], v[1] - (q[3] || 0.46)); }); on(function (v) { return v[1] - (q[0] || 0.05); });
      bare(0, function (v) { return v[1] > (p.vee || 0.74) && Math.abs(v[0]) < (p.wide || 0.075) && v[iA] <= 0.3; }); if (!p.sleeves) bare(1, function (v) { return v[iA] > 0.3 && v[iU] > 0.15; });
      if (p.coat) bare(2, function (v) { return v[1] < p.coat ; });
    } else if (slot === 'legs') {
      on(function (v) { return v[1] - q[0]; }); on(function (v) { return q[1] - v[1]; }); on(function (v) { return 0.4 - v[iF]; }); on(function (v) { return 0.5 - v[iR]; });
      if (p.skirt) on(function (v) { return smax(0.5 - v[iL], v[1] - 0.46); });
      if (p.thigh) bare(1, function (v) { return v[1] < p.thigh[1] && v[1] > p.thigh[0]; });
    } else if (slot === 'feet') { on(function (v) { return q - v[1]; }); on(function (v) { return smax(v[iL] - 0.5, 0.1 - v[1]); }); if (p.thigh) bare(1, function (v) { return v[1] > 0.1; }); }
    else { on(function (v) { return v[iA] - 0.5; }); on(function (v) { return v[iU] - q[0]; }); on(function (v) { return q[1] - v[iU]; }); bare(1, function (v) { return v[iU] > (p.wrist || 1.75) || v[iU] < (p.cuff || 0); }); }
    var groups = slot === 'feet' || slot === 'hands' ? [tris.filter(function (t) { return t[0][0] < 0; }), tris.filter(function (t) { return t[0][0] >= 0; })] : [tris];
    var gs = groups.map(function (tr) {
      tr = whole(tr, p.scrap == null ? (slot === 'legs' ? 0.02 : slot === 'chest' ? 0.04 : 0.3) : p.scrap); var n = tr.length * 3, g = new T.BufferGeometry(), A = { position: [0, 3], normal: [3, 3], tangent: [6, 4], uv: [10, 2], aEdge: [12, 4] };
      for (var nm in A) { var s = A[nm][1], o = new Float32Array(n * s), j = 0; for (var i = 0; i < tr.length; i++) for (var e = 0; e < 3; e++) for (var c = 0; c < s; c++) o[j++] = tr[i][e][A[nm][0] + c]; if (nm === 'position') { var kf = C.B.e.dcH || 0.86; for (j = 0; j < o.length; j++) o[j] *= kf; } g.setAttribute(nm, new T.BufferAttribute(o, s)); }
      g.computeBoundingBox(); g.computeBoundingSphere(); return g;
    });
    return (CUT[id] = { gs: gs, arm: W.arm, k: C.B.e.dcH || 0.86 });
  }

  // ---------------------------------------------------------------- the subject of a picture
  // how each piece lies before the camera: turned about its own upright (yaw), toward the camera (pitch), in the picture's plane (roll: < 0 its head to the right)
  var VIEW = { chest: { yaw: 0.38, pitch: 0.2 }, legs: { yaw: 0.42, pitch: 0.22 }, feet: { yaw: 0.62, pitch: 0.24 }, hands: { yaw: 0, pitch: 0.2 }, head: { yaw: 0.55, pitch: 0.1 },
    sword: { yaw: 0.35, roll: -0.78 }, dagger: { yaw: 0.35, roll: -0.78 }, dirk: { yaw: 0.35, roll: 0.78 }, hammer: { yaw: 0.6, roll: -0.7 }, mace: { yaw: 0.4, roll: -0.7 }, staff: { yaw: 0.4, roll: -0.75 }, wand: { yaw: 0.4, roll: -0.75 }, greataxe: { yaw: 0.35, roll: -0.7 },
    bow: { yaw: 0.3, roll: -0.6, fill: 0.94 }, circlet: { yaw: 0.45, pitch: 0.5 }, quiver: { yaw: 0.3, roll: -0.6 }, shield: { yaw: 0.42, pitch: 0.05 }, censer: { yaw: 0.3, pitch: 0.12 }, relic: { yaw: 0.5, pitch: 0.08 }, grimoire: { yaw: 0.5, pitch: 0.12, roll: -0.12 } };
  function own(C, name) { return C.B.gear.find(function (m) { return m.name === 'afkGear:' + name; }); }
  async function subject(C, slot) {
    var G = new T.Group(), K = window.AFK_DATA.CLASSES[C.cls], what = slot, m, mats = [];
    var put = function (g, mt, dark) { var q = new T.Mesh(g, inside(mt, dark)); q.castShadow = q.receiveShadow = true; mats.push(q.material); G.add(q); return q; };
    if (ARMOUR[slot]) {
      var q = await cut(C, slot), mt = C.B.mesh.material;
      q.gs.forEach(function (g, i) {
        m = put(g, mt, 0.16); var b = g.boundingBox, s = i ? 1 : -1;
        if (slot === 'feet') { var gap = 0.012 * q.k; m.position.x = i ? gap - b.min.x : -gap - b.max.x; if (i) m.position.z = -0.03 * q.k; }
        if (slot === 'hands') {   // (each stood on its wrist, its outer side to the front)
          var A = q.arm[i], d = A[2].clone().sub(A[1]).normalize(), o = A[1].clone().add(A[2]).multiplyScalar(0.5 * q.k), fr = new T.Matrix4(), z = new T.Vector3(s, 0.35, 0).addScaledVector(d, -(s * d.x + 0.35 * d.y)).normalize(), y = d.clone().negate(), xx = new T.Vector3().crossVectors(y, z);
          fr.makeBasis(xx, y, z).transpose(); var tw = (PARTS[C.key].turn || 0.5) * s; m.geometry = g.clone().applyMatrix4(new T.Matrix4().makeRotationY(tw).multiply(fr).multiply(new T.Matrix4().makeTranslation(-o.x, -o.y, -o.z)));
          m.geometry.computeBoundingBox(); b = m.geometry.boundingBox; m.position.x = i ? 0.004 * q.k - b.min.x : -0.004 * q.k - b.max.x;
        }
      });
      var bk = slot === 'chest' && PARTS[C.key].back; if (bk) {   // (an open coat whose far side was never modelled behind the legs: dark there)
        var pl = new T.Mesh(new T.PlaneGeometry(bk[0] * 2 * q.k, (bk[2] - bk[1]) * q.k), new T.MeshBasicMaterial({ color: new T.Color(0.012, 0.009, 0.012), side: T.DoubleSide })); pl.position.set(0, (bk[1] + bk[2]) / 2 * q.k, bk[3] * q.k); mats.push(pl.material); G.add(pl);
      }
    } else if (slot === 'head') { m = own(C, C.set.helm || C.set.hoodUp); put(m.geometry, m.material, 0.16); if (C.cls === 'hex') what = 'circlet'; }
    else if (slot === 'weapon' && C.set.bow) {
      what = 'bow'; var arc = C.B.bow.bw.arc, ar = C.B.bow.bw.arrow, inv; arc.updateWorldMatrix(true, true); inv = arc.matrixWorld.clone().invert();
      arc.traverse(function (o) { if (!o.isMesh || !o.visible || o.layers.mask !== 1) return; for (var p = o; p && p !== arc; p = p.parent) if (p === ar || !p.visible) return; var c = put(o.geometry, o.material, 1); c.matrixAutoUpdate = false; c.matrix.copy(inv).multiply(o.matrixWorld); });
    } else {
      what = slot === 'weapon' ? K.weapon : K.offhand; m = own(C, C.set[slot === 'weapon' ? 'weapon' : { shield: 'shield', dirk: 'offhand', censer: 'censer', relic: 'censer', quiver: 'quiver', grimoire: 'book' }[what]]); put(m.geometry, m.material, 0.4);
    }
    return { G: G, what: what, mats: mats };
  }

  // ---------------------------------------------------------------- the picture
  function lum(px) { var a = [], i; for (i = 0; i < px.length; i += 16) if (px[i + 3] > 200) a.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]); a.sort(function (p, q) { return p - q; }); return a.length ? [a[a.length >> 1], a[Math.floor(a.length * 0.85)]] : [0, 0]; }
  async function make(cls, tier, slot) {
    var stand = (PARTS.STAND || {})[window.AFKBody.shapeAt(cls, tier).key + ':' + slot], C = await dress(cls, tier, stand), s = await subject(C, slot), v = Object.assign({}, VIEW[s.what], (PARTS[C.key] || {})['view_' + slot] || {}), G = s.G, piv = new T.Group();
    G.rotation.y = v.yaw || 0; var P1 = new T.Group(); P1.add(G); P1.rotation.x = v.pitch || 0; piv.add(P1); piv.rotation.z = v.roll || 0; hold.add(piv); hold.updateMatrixWorld(true);
    // its points, and the camera so that they fill the frame
    var pts = [], p = new T.Vector3(), bx = new T.Box3(); G.traverse(function (m) { if (!m.isMesh) return; var a = m.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 20000)); for (var i = 0; i < a.count; i += st) { p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); pts.push(p.x, p.y, p.z); bx.expandByPoint(p); } });
    if (bx.isEmpty()) { hold.remove(piv); throw new Error('nothing left of it (parts.js)'); }
    var c = bx.getCenter(new T.Vector3()), r = bx.getSize(new T.Vector3()).length() / 2; hold.position.copy(c).negate(); hold.updateMatrixWorld(true);
    cam.clearViewOffset(); cam.position.set(0, 0, r / Math.sin(FOV / 2 * Math.PI / 180)); cam.near = cam.position.z - r * 1.2; cam.far = cam.position.z + r * 1.2; cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    var x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (var i = 0; i < pts.length; i += 3) { p.set(pts[i] - c.x, pts[i + 1] - c.y, pts[i + 2] - c.z).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    var fill = v.fill || 0.88, w = Math.max(x1 - x0, y1 - y0) / fill, Z = 2 / w;
    cam.setViewOffset(S * Z, S * Z, ((x0 + x1) / 2 + 1) / 2 * S * Z - S / 2, (1 - (y0 + y1) / 2) / 2 * S * Z - S / 2, S, S);
    [L.key, L.fill, L.rimR, L.rimL].forEach(function (l) { l.position.normalize().multiplyScalar(r * 4); }); var sh = key.shadow.camera; sh.left = sh.bottom = -r; sh.right = sh.top = r; sh.near = r * 2; sh.far = r * 6; sh.updateProjectionMatrix(); key.shadow.normalBias = r * 0.006;
    // lit so that dark stuff reads: the light goes up (never the material) until its brighter part does
    var cv = document.createElement('canvas'); cv.width = cv.height = S; var x = cv.getContext('2d', { willReadFrequently: true }), k = 1, l0 = null, set = function (q) { R.toneMappingExposure = base * q; }, base = make.base || (make.base = R.toneMappingExposure);
    for (var n = 0; n < 3; n++) { set(k); R.render(sc, cam); x.clearRect(0, 0, S, S); x.drawImage(R.domElement, 0, 0); var e = lum(x.getImageData(0, 0, S, S).data); if (!l0) l0 = e; var want = e[1] > 205 ? 205 / e[1] : Math.min(210 / e[1], Math.max(1, 105 / Math.max(8, e[1]), Math.min(1.8, 46 / Math.max(8, e[0])))); if (Math.abs(want - 1) < 0.04) break; k = Math.max(0.6, Math.min(3, k * Math.pow(want, 1.15))); }
    // the ground of the other icons, a warm breath of light round the thing, the thing
    var big = document.createElement('canvas'); big.width = big.height = 512; var y = big.getContext('2d'), gr = y.createRadialGradient(256, 256, 40, 256, 256, 360); gr.addColorStop(0, '#1d150f'); gr.addColorStop(0.55, '#130e0a'); gr.addColorStop(1, '#070504'); y.fillStyle = gr; y.fillRect(0, 0, 512, 512);
    var hl = document.createElement('canvas'); hl.width = hl.height = 512; var hx = hl.getContext('2d'); hx.drawImage(cv, 0, 0, 512, 512); hx.globalCompositeOperation = 'source-in'; hx.fillStyle = '#c98a45'; hx.fillRect(0, 0, 512, 512);
    y.globalAlpha = 0.34; y.filter = 'blur(16px)'; y.drawImage(hl, 0, 0); y.filter = 'blur(4px)'; y.globalAlpha = 0.3; y.drawImage(hl, 0, 0); y.filter = 'none'; y.globalAlpha = 1; y.imageSmoothingQuality = 'high'; y.drawImage(cv, 0, 0, 512, 512);
    var h = document.createElement('canvas'); h.width = h.height = 256; h.getContext('2d').drawImage(big, 0, 0, 256, 256); var o = document.createElement('canvas'); o.width = o.height = 128; o.getContext('2d').drawImage(h, 0, 0, 128, 128);
    hold.remove(piv); hold.position.set(0, 0, 0); s.mats.forEach(function (m) { m.dispose(); });
    return { webp: o.toDataURL('image/webp', 0.86), big: big.toDataURL('image/jpeg', 0.9), note: 'lum ' + l0.map(Math.round) + ' x' + k.toFixed(2) };
  }
  window.IconStudio = { make: make, PARTS: PARTS, VIEW: VIEW, reset: function () { CUT = {}; } };
})();
