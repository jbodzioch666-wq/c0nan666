/* ==========================================================================
 * DEPTHCRAWL AFK - realm3d.js  (the realm pages' 3D places: the market, the guild hall, the war camp, the hall of the realm)
 * ==========================================================================
 * Four places for places3d.js (AFKPlaces.add); scene3d shows them while a realm page is open. All that changes comes from the save, as plain
 * JSON by realmui.js's placeData(id, S); nothing here reads the rules or makes up a name or a number.
 *
 *   market    a covered market at dusk: six stalls, one for each kind of goods the market trades (STALLS); the chosen item's stall is lit and
 *             its slate shows the item and its price; up to three of the rivals who are online shop there. Data { item, shoppers }
 *   guild     the hall of the Guild of Hands: the order board with a sheet pinned for each open order (a seal when the bag can fill it), a heap of
 *             what each of the first orders asks for, three daily candles (lit when the task is done), the counter with the scales and the
 *             token chest. Data { orders, daily, tokens, visitors }
 *   warcamp   the hero's faction's camp on a cold morning: four heaps, one for each category of the campaign, as large as the faction's share of
 *             the goal; both factions' banners as high as their progress; the faction's mount when it was earned; low fires and no heaps
 *             between campaigns. Data { faction, active, name, cats, progress, mounts, mate }
 *   hall      the great hall: three plinths with the top three of the shown board, nine shields for the realm firsts, a lectern with the record
 *             book, the wall of finds. Data { board, top, firsts, finds, found, of }
 *
 * Units: P.M a metre (0.4914). The pieces are afk/art/props/rl_<name>.js (image-to-3D, tools/afk-realm/) and a few of the house's.
 * ========================================================================== */
(function () {
  'use strict';
  if (!window.AFKPlaces) return;
  var D = window.AFK_DATA, PL = window.AFKPlaces, M = PL.UPM;
  var SERIF = 'Georgia, "Times New Roman", serif';

  // the state is laid out a piece a frame, not in the frame that brings it: a place's sync is a generator (yield after anything that draws a
  // picture or stands up a figure), stepped here for a few ms a frame; newer state waits until the last is laid out
  function add(id, def) {
    var syn = def.sync, upd = def.update;
    def.sync = function (P, d) { P.rlNext = d; if (!P.rlLaying) { P.rlLaying = true; P.pend++; } };
    def.update = function (P, dt) {
      var t0 = performance.now();
      P.rlN = (P.rlN || 0) + 1;   // (never in the frame that also draws the page)
      while (P.rlLaying && P.rlN > 1 && !P.busy() && performance.now() - t0 < 3) {
        if (!P.rlJob) { if (!P.rlNext) { P.rlLaying = false; P.pend--; break; } var d = P.rlNext; P.rlNext = null; P.rlJob = syn(P, d, P.rlWas || null); P.rlWas = d; }
        try { var st = P.rlJob.next(); if (st.done) P.rlJob = null; else if (st.value === 'wait') break; } catch (e) { P.rlJob = null; console.warn('place ' + id + ': ' + (e && e.stack || e)); }
      }
      // (what stands further off along the place than the view reaches is left out altogether)
      if (P.cam) for (var i = 0, L = P.group.children, w = def.reach || 9; i < L.length; i++) if (L[i].isGroup) L[i].visible = Math.abs(L[i].position.x - P.cam.tx) < w;
      upd(P, dt);
    };
    PL.add(id, def);
  }

  // ------------------------------------------------------------------ small things all four use
  function rng(s) { return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; }   // (read back for its grain: kept off the card)
  function texOf(T, c, srgb) { var t = new T.CanvasTexture(c); if (srgb !== false) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  function css(c, k) { k = k == null ? 1 : k; return 'rgb(' + Math.round(clamp(c[0] * k, 0, 255)) + ',' + Math.round(clamp(c[1] * k, 0, 255)) + ',' + Math.round(clamp(c[2] * k, 0, 255)) + ')'; }
  // fine grain over a painted picture: threads (cloth), or specks (paper, plaster)
  function grain(x, w, h, k, cloth, seed) {
    var im = x.getImageData(0, 0, w, h), d = im.data, R = rng(seed || 7);
    for (var j = 0; j < h; j++) { var row = (R() - 0.5) * k; for (var i = 0; i < w; i++) { var q = (j * w + i) * 4, n = (R() - 0.5) * k * 1.4 + (cloth ? row + ((i + j) & 1 ? k * 0.35 : -k * 0.35) + Math.sin(i * 0.9) * k * 0.3 : 0); d[q] = clamp(d[q] + n, 0, 255); d[q + 1] = clamp(d[q + 1] + n, 0, 255); d[q + 2] = clamp(d[q + 2] + n, 0, 255); } }
    x.putImageData(im, 0, 0);
  }
  function blotches(x, w, h, n, a, seed, dark) {
    var R = rng(seed || 3); for (var i = 0; i < n; i++) { var cx = R() * w, cy = R() * h, r = (0.06 + R() * 0.22) * w, g = x.createRadialGradient(cx, cy, 0, cx, cy, r), c = dark || (R() < 0.5 ? '0,0,0' : '255,244,220'); g.addColorStop(0, 'rgba(' + c + ',' + a * R() + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  }
  // words set to fit a width, shrinking to a least size, then cut
  function fitText(x, s, w, size, least, font) { for (var z = size; z >= least; z--) { x.font = (font || '') + z + 'px ' + SERIF; if (x.measureText(s).width <= w) return s; } while (s.length > 3 && x.measureText(s + '\u2026').width > w) s = s.slice(0, -1); return s + '\u2026'; }
  function lines(x, s, w, most) { var out = [], cur = ''; s.split(' ').forEach(function (q) { var t = cur ? cur + ' ' + q : q; if (cur && x.measureText(t).width > w) { out.push(cur); cur = q; } else cur = t; }); if (cur) out.push(cur); if (out.length > most) { out.length = most; out[most - 1] += '\u2026'; } return out; }

  // under a roof the overhead light throws no shadow anyone sees from walls, beams and the big furniture (those have a soft one drawn under them):
  // left out of the shadow pass, a fifth of a frame; people and small things still throw theirs
  function indoors(K) { ['beam', 'block'].forEach(function (k) { var f = K[k]; K[k] = function () { var m = f.apply(K, arguments); m.castShadow = false; return m; }; }); }

  // the still parts of a group as one mesh a material (a lantern is forty little pieces: forty draws a frame otherwise)
  function fuse(T, g) {
    g.updateMatrixWorld(true); var inv = new T.Matrix4().copy(g.matrixWorld).invert(), bins = {}, m4 = new T.Matrix4();
    g.traverse(function (m) { if (m.isMesh && !Array.isArray(m.material)) (bins[m.material.uuid] || (bins[m.material.uuid] = [])).push(m); });
    for (var k in bins) {
      var L = bins[k]; if (L.length < 2) continue; var pos = [], nor = [], uv = [];
      L.forEach(function (m) { m4.multiplyMatrices(inv, m.matrixWorld); var q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); q.applyMatrix4(m4); var a = q.attributes, i; for (i = 0; i < a.position.array.length; i++) { pos.push(a.position.array[i]); nor.push(a.normal.array[i]); } for (i = 0; i < a.position.count * 2; i++) uv.push(a.uv ? a.uv.array[i] : 0); q.dispose(); m.parent.remove(m); });
      var o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.add(new T.Mesh(o, L[0].material));
    }
    return g;
  }

  // the signs the realm paints on its cloth and shields: strokes in a box -1 .. 1 (y down)
  var SIGN = {
    // the Compact's lit lamp; the Covenant's thorn branch; the Guild's open hand
    hearth: function (x) { x.beginPath(); x.arc(0, -0.72, 0.16, 0, 7); x.stroke(); x.beginPath(); x.moveTo(-0.42, -0.5); x.lineTo(0.42, -0.5); x.lineTo(0.3, -0.34); x.lineTo(-0.3, -0.34); x.closePath(); x.fill(); x.strokeRect(-0.36, -0.3, 0.72, 0.86); x.fillRect(-0.48, 0.6, 0.96, 0.17);
      x.beginPath(); x.moveTo(0, -0.2); x.bezierCurveTo(0.28, 0.1, 0.24, 0.42, 0, 0.44); x.bezierCurveTo(-0.24, 0.42, -0.28, 0.1, 0, -0.2); x.fill(); },
    thorn: function (x) { x.beginPath(); x.moveTo(-0.1, 0.9); x.bezierCurveTo(-0.5, 0.3, 0.5, 0, 0, -0.9); x.stroke(); [[-0.16, 0.55, -1], [0.02, 0.22, 1], [0.13, -0.08, -1], [0.17, -0.36, 1], [0.1, -0.62, -1]].forEach(function (t) { x.beginPath(); x.moveTo(t[0], t[1] + 0.12); x.lineTo(t[0] + t[2] * 0.5, t[1] - 0.16); x.lineTo(t[0], t[1] - 0.1); x.closePath(); x.fill(); }); },
    hand: function (x) { x.lineCap = 'round'; x.beginPath(); x.moveTo(-0.34, 0.1); x.lineTo(0.34, 0.1); x.lineTo(0.26, 0.72); x.quadraticCurveTo(0, 0.9, -0.24, 0.72); x.closePath(); x.fill(); var w = x.lineWidth; x.lineWidth = 0.17; [[-0.27, 0.1, -0.36, -0.55], [-0.08, 0.06, -0.12, -0.8], [0.1, 0.06, 0.12, -0.78], [0.27, 0.1, 0.34, -0.52], [0.28, 0.5, 0.64, 0.02]].forEach(function (f) { x.beginPath(); x.moveTo(f[0], f[1]); x.lineTo(f[2], f[3]); x.stroke(); }); x.lineWidth = w; },
    // the nine realm firsts
    rf_lvl60: function (x) { x.beginPath(); x.moveTo(-0.7, 0.7); x.lineTo(-0.1, -0.3); x.lineTo(0.15, 0.05); x.lineTo(0.35, -0.2); x.lineTo(0.8, 0.7); x.closePath(); x.fill(); x.beginPath(); x.moveTo(-0.1, -0.3); x.lineTo(-0.1, -0.9); x.stroke(); x.beginPath(); x.moveTo(-0.1, -0.9); x.lineTo(0.42, -0.72); x.lineTo(-0.1, -0.54); x.fill(); },
    rf_lvl100: function (x) { x.beginPath(); x.moveTo(-0.7, 0.45); x.lineTo(-0.8, -0.4); x.lineTo(-0.36, 0); x.lineTo(0, -0.66); x.lineTo(0.36, 0); x.lineTo(0.8, -0.4); x.lineTo(0.7, 0.45); x.closePath(); x.fill(); x.fillRect(-0.7, 0.52, 1.4, 0.16); },
    rf_gather100: function (x) { x.beginPath(); x.moveTo(-0.5, 0.8); x.lineTo(0.42, -0.42); x.stroke(); x.beginPath(); x.moveTo(-0.34, -0.72); x.quadraticCurveTo(0.42, -0.86, 0.8, 0.24); x.quadraticCurveTo(0.42, -0.42, -0.34, -0.72); x.fill(); },
    rf_craft100: function (x) { x.fillRect(-0.62, -0.74, 1.1, 0.46); x.beginPath(); x.moveTo(-0.06, -0.3); x.lineTo(-0.06, 0.82); x.stroke(); },
    rf_trades: function (x) { SIGN.hand(x); },
    rf_quests: function (x) { for (var i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2); x.beginPath(); x.moveTo(0, -0.88); x.lineTo(0.18, 0); x.lineTo(-0.18, 0); x.closePath(); x.fill(); x.restore(); } x.beginPath(); x.arc(0, 0, 0.5, 0, 7); x.stroke(); },
    rf_rares: function (x) { [-0.44, 0, 0.44].forEach(function (a) { x.beginPath(); x.moveTo(a - 0.18, -0.75); x.quadraticCurveTo(a + 0.24, 0, a - 0.06, 0.82); x.quadraticCurveTo(a + 0.02, 0, a - 0.18, -0.75); x.fill(); }); },
    rf_collect: function (x) { x.beginPath(); x.moveTo(-0.42, -0.55); x.lineTo(0.42, -0.55); x.lineTo(0.76, -0.1); x.lineTo(0, 0.8); x.lineTo(-0.76, -0.1); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(-0.76, -0.1); x.lineTo(0.76, -0.1); x.moveTo(-0.24, -0.1); x.lineTo(0, 0.8); x.lineTo(0.24, -0.1); x.stroke(); },
    rf_temper: function (x) { x.beginPath(); x.moveTo(0, -0.95); x.lineTo(0.13, -0.7); x.lineTo(0.13, 0.3); x.lineTo(-0.13, 0.3); x.lineTo(-0.13, -0.7); x.closePath(); x.fill(); x.fillRect(-0.48, 0.32, 0.96, 0.13); x.fillRect(-0.07, 0.45, 0.14, 0.34); x.beginPath(); x.arc(0, 0.86, 0.1, 0, 7); x.fill(); }
  };
  function sign(x, id, cx, cy, r, col, w) { x.save(); x.translate(cx, cy); x.scale(r, r); x.fillStyle = x.strokeStyle = col; x.lineWidth = w || 0.11; x.lineJoin = 'round'; (SIGN[id] || SIGN.hand)(x); x.restore(); }
  var FAC = { hearth: { field: [34, 50, 82], edge: [176, 138, 66], sign: [214, 178, 100] }, thorn: { field: [44, 66, 42], edge: [120, 44, 34], sign: [206, 196, 160] } };
  var GUILD = { field: [92, 40, 30], edge: [178, 138, 64], sign: [222, 190, 120] };

  // a hung cloth with its sign, moving in the draught: a pole, the cloth (w x h units) and its two finials; P.add's holder -> { h, cloth }
  function banner(P, id, C, o) {
    var T = P.T, c = canvas(256, 512), x = c.getContext('2d'), w = o.w || 0.42, h = o.h || 0.95;
    x.fillStyle = css(C.field); x.fillRect(0, 0, 256, 512); blotches(x, 256, 512, 26, 0.16, hash(id));
    x.strokeStyle = css(C.edge); x.lineWidth = 9; x.strokeRect(15, -12, 226, 484); x.lineWidth = 2; x.strokeRect(27, -12, 202, 472);
    sign(x, id, 128, 200, 82, css(C.sign), 0.1); grain(x, 256, 512, 16, true, 5);
    var g = new T.PlaneGeometry(w, h, 8, 18), p = g.attributes.position, b = new Float32Array(p.array), mat = new T.MeshStandardMaterial({ map: texOf(T, c), roughness: 0.95, metalness: 0, side: T.DoubleSide });
    // (the lower edge cut in two points)
    for (var i = 0; i < p.count; i++) { var v = (b[i * 3 + 1] + h / 2) / h, u = Math.abs(b[i * 3]) / (w / 2); if (v < 0.12) b[i * 3 + 1] += (0.12 - v) / 0.12 * (1 - u) * 0.11 * h; }
    var cloth = new T.Mesh(g, mat), rod = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, w + 0.1, 10).rotateZ(Math.PI / 2), wood(P)), grp = new T.Group();
    cloth.position.y = -h / 2 - 0.008; grp.add(cloth, rod);
    [-1, 1].forEach(function (s) { var f = new T.Mesh(new T.SphereGeometry(0.02, 12, 8), brass(P)); f.position.x = s * (w / 2 + 0.05); grp.add(f); });
    var ph = hash(id + o.x) % 9, k = o.wind == null ? 0.018 : o.wind, H = P.add(grp, { x: o.x, y: o.y, z: o.z, rot: o.rot, into: o.into });
    var at = -1; P.anims.push(function (t) { if (!H.visible || t - at < 0.031 || P.cam && Math.abs(P.cam.tx - o.x) > 3.6) return; at = t; for (var i = 0; i < p.count; i++) { var d = 0.5 - b[i * 3 + 1] / h; p.array[i * 3] = b[i * 3]; p.array[i * 3 + 1] = b[i * 3 + 1]; p.array[i * 3 + 2] = Math.max(-0.025, d * k * (Math.sin(t * 1.5 - d * 5 + b[i * 3] * 6 + ph) + 0.5 * Math.sin(t * 2.7 - d * 8 + ph)) + d * d * k * 0.8 * Math.sin(t * 0.5 + ph)); } p.needsUpdate = true; g.computeVertexNormals(); });
    return H;
  }
  function wood(P) {
    if (P.rlWood) return P.rlWood; var c = canvas(256, 256), x = c.getContext('2d'), R = rng(12); x.fillStyle = '#35241a'; x.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 150; i++) { var y = R() * 256, a = R() * 6; x.strokeStyle = R() < 0.6 ? 'rgba(14,8,4,' + (0.1 + R() * 0.3) + ')' : 'rgba(110,78,50,' + R() * 0.2 + ')'; x.lineWidth = 0.6 + R() * 2; x.beginPath(); for (var u = 0; u <= 256; u += 16) x.lineTo(u, y + Math.sin(u * 0.0245 + a) * 2.5); x.stroke(); }
    grain(x, 256, 256, 12, false, 5); return (P.rlWood = new P.T.MeshStandardMaterial({ map: texOf(P.T, c), roughness: 0.8 }));
  }
  function brass(P) { return P.rlBrass || (P.rlBrass = new P.T.MeshStandardMaterial({ color: 0x8a6a30, roughness: 0.42, metalness: 0.6 })); }
  function iron(P) { return P.rlIron || (P.rlIron = new P.T.MeshStandardMaterial({ color: 0x26262a, roughness: 0.55, metalness: 0.5 })); }

  // a painted card: a flat piece w x h with its own picture
  function card(P, w, h, px, draw, o) {
    var T = P.T, c = canvas(px, Math.round(px * h / w)), x = c.getContext('2d'); draw(x, c.width, c.height);
    var m = new T.MeshStandardMaterial({ map: texOf(T, c), roughness: o && o.rough || 0.9, metalness: o && o.metal || 0, side: o && o.back ? T.DoubleSide : T.FrontSide, transparent: !!(o && o.cut), alphaTest: o && o.cut ? 0.5 : 0 });
    if (o && o.cut) m.transparent = false;
    var g = new T.PlaneGeometry(w, h, 6, 6);
    if (o && o.curl) { var p = g.attributes.position; for (var i = 0; i < p.count; i++) { var u = p.getX(i) / w, v = p.getY(i) / h; p.setZ(i, o.curl * (Math.pow(Math.max(0, -v - 0.1), 2) * 1.6 + Math.pow(Math.abs(u), 3) * 0.7 * (0.5 - v))); } g.computeVertexNormals(); }
    return new T.Mesh(g, m);
  }
  // a candle of wax with its flame; lit is a function
  function candle(P, x, y, z, r, h, into, lit) {
    var T = P.T, pts = [[0, 0], [r * 1.05, 0], [r, h * 0.1], [r * 0.97, h * 0.9], [r * 0.86, h], [r * 0.5, h * 0.985], [0, h * 0.96]].map(function (q) { return new T.Vector2(q[0], q[1]); });
    var wax = P.rlWax || (P.rlWax = new T.MeshStandardMaterial({ color: 0xd8c9a0, roughness: 0.6, emissive: 0x3a2408, emissiveIntensity: 0.4 }));
    var g = new T.Group(), b = new T.Mesh(new T.LatheGeometry(pts, 20), wax), w = new T.Mesh(new T.CylinderGeometry(r * 0.05, r * 0.05, r * 0.5, 6), iron(P)); w.position.y = h + r * 0.1; g.add(b, w);
    var H = P.add(g, { x: x, y: y, z: z, into: into }), f = P.flame(0, h + r * 0.15, 0, r * 5.5, H), gl = P.glow(0, h + r * 1.1, 0, r * 13, 0xffb050, 0.5, H);
    H.userData.light = function (on) { f.visible = gl.visible = on; }; H.userData.light(lit !== false); return H;
  }
  // an iron lantern with amber panes hung from (x, y, z): a chain, the cage, its glow and its lamp
  function lantern(P, x, y, z, len, k, into) {
    var T = P.T, g = new T.Group(), I = iron(P), pane = P.rlPane || (P.rlPane = AFKPost.shine(new T.MeshStandardMaterial({ color: 0x8a5a20, emissive: 0xff9a3a, emissiveIntensity: 1.7, roughness: 0.4 }), 0.14));
    var add = function (geo, m, y0, x0, z0) { var q = new T.Mesh(geo, m); q.position.set(x0 || 0, y0, z0 || 0); g.add(q); return q; };
    for (var i = 0; i * 0.022 < len; i++) { var l = add(new T.TorusGeometry(0.0095, 0.0026, 5, 10), I, -i * 0.022); l.scale.y = 1.45; if (i & 1) l.rotation.y = Math.PI / 2; }
    var y0 = -len;
    add(new T.ConeGeometry(0.075, 0.055, 6), I, y0 - 0.03); add(new T.CylinderGeometry(0.056, 0.05, 0.115, 6), pane, y0 - 0.115); add(new T.CylinderGeometry(0.066, 0.07, 0.016, 6), I, y0 - 0.062); add(new T.CylinderGeometry(0.06, 0.05, 0.022, 6), I, y0 - 0.182);
    for (var a = 0; a < 6; a++) { var an = (a + 0.5) / 6 * Math.PI * 2; add(new T.CylinderGeometry(0.0045, 0.0045, 0.12, 5), I, y0 - 0.115, Math.sin(an) * 0.058, Math.cos(an) * 0.058); }
    var H = P.add(fuse(T, g), { x: x, y: y, z: z, cast: false, into: into }), ph = x * 2.1 + z; P.glow(0, y0 - 0.115, 0.06, 0.5, 0xffa850, 0.5, H);
    P.anims.push(function (t) { H.rotation.z = Math.sin(t * 0.9 + ph) * 0.02; H.rotation.x = Math.sin(t * 0.7 + ph * 1.7) * 0.014; });
    H.userData.lamp = P.lamp(x, y + y0 - 0.14, z + 0.05, 0xffa24e, k || 1.5, 3.2, 0.06);
    return H;
  }
  // dressed stone made at load (kept for the page's life): courses of blocks with fine joints and tooled faces, or slabs; its colour, a normal map
  // worked out from its height and a roughness map. o { rows, cols (blocks a tile), col, vary, joint, rough, polish, size (units a tile) }
  var STONES = {};
  function* stone(K, key, o) {
    var T = K.T, N = 1024, S = STONES[key];
    if (!S) {
      var R = rng(hash(key)), H = new Float32Array(N * N), C = new Uint8Array(N * N * 4), Q = new Uint8Array(N * N * 4), G = new Uint8Array(N * N * 4), i, j, t0 = performance.now();
      var L = function (n) { var a = new Float32Array(n * n); for (var k = 0; k < a.length; k++) a[k] = R(); return function (u, v) { var x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); var x0 = xi % n, x1 = (x0 + 1) % n, y0 = yi % n, y1 = (y0 + 1) % n; return (a[y0 * n + x0] * (1 - fx) + a[y0 * n + x1] * fx) * (1 - fy) + (a[y1 * n + x0] * (1 - fx) + a[y1 * n + x1] * fx) * fy; }; };
      var n1 = L(8), n2 = L(23), n3 = L(67), n4 = L(190), n5 = L(420), rows = [], tone = [];
      for (j = 0; j < o.rows; j++) { var cuts = [], off = (j % 2) * 0.5 + (R() - 0.5) * 0.2, c = []; for (i = 0; i < o.cols; i++) { cuts.push((i + off + (R() - 0.5) * 0.24) / o.cols); c.push([R(), R(), R()]); } rows.push(cuts); tone.push(c); }
      var jw = o.joint / o.size;   // (a joint's half width, in tiles)
      for (j = 0; j < N; j++) {
        var v = j / N, rj = Math.min(o.rows - 1, Math.floor(v * o.rows)), fv = v * o.rows - rj, dv = Math.min(fv, 1 - fv) / o.rows, cu = rows[rj];
        for (i = 0; i < N; i++) {
          var u = i / N, d = 1, b = 0, bd = 9; for (var k = 0; k < cu.length; k++) { var e = u - cu[k]; e -= Math.floor(e); if (e < bd) { bd = e; b = k; } var e2 = Math.min(e, 1 - e); if (e2 < d) d = e2; }
          var wob = (n3(u, v) - 0.5) * 0.004, m = Math.min(d, dv) + wob, edge = clamp((m - jw) / (jw * 2.4), 0, 1), q = j * N + i, tn = tone[rj][b];
          var a1 = n1(u, v), a2 = n2(u, v), a3 = n3(u, v), a4 = n4(u, v), a5 = n5(u, v), pit = a4 > 0.8 ? (a4 - 0.8) * 2.2 : 0;
          if (o.earth) {
            // (trodden earth: ruts and lumps, wet hollows darker and smooth, straw-coloured grass worn into it)
            var hh = a1 * 0.9 + a2 * 0.75 + a3 * 0.45 + a4 * 0.22 + a5 * 0.12, wet = clamp((0.95 - a1 * 0.9 - a2 * 0.75) * 3, 0, 1), gs = clamp((a1 * 0.6 + a3 * 0.7 - 0.72) * 3, 0, 1) * clamp(a5 * 1.8 - 0.35, 0, 1), lt = (0.62 + a3 * 0.3 + a4 * 0.24 + (a5 - 0.5) * 0.24) * (1 - 0.42 * wet);
            H[q] = hh * (1 - 0.5 * wet) * 1.15; for (k = 0; k < 3; k++) C[q * 4 + k] = clamp((o.col[k] * (1 - gs) + o.grass[k] * gs) * lt, 0, 255); C[q * 4 + 3] = 255;
            Q[q * 4] = 255; Q[q * 4 + 1] = clamp((o.rough - 0.45 * wet) * 255, 0, 255); Q[q * 4 + 3] = 255; continue;
          }
          H[q] = edge * (1 + (tn[2] - 0.5) * 0.35 * (1 - o.polish)) + ((a3 - 0.5) * 0.25 + (a4 - 0.5) * 0.18 + (a5 - 0.5) * 0.12 - pit * 0.5) * edge * (1 - o.polish);
          var l = (0.86 + (tn[0] - 0.5) * o.vary + (a1 - 0.5) * 0.18 + (a2 - 0.5) * 0.14 + (a3 - 0.5) * 0.09 + (a5 - 0.5) * 0.1 - pit * 0.35) * (o.dark + (1 - o.dark) * edge), w = (tn[1] - 0.5) * 0.05 + (a2 - 0.5) * 0.06;
          C[q * 4] = clamp(o.col[0] * l * (1 + w), 0, 255); C[q * 4 + 1] = clamp(o.col[1] * l, 0, 255); C[q * 4 + 2] = clamp(o.col[2] * l * (1 - w), 0, 255); C[q * 4 + 3] = 255;
          Q[q * 4] = 255; Q[q * 4 + 1] = clamp((o.rough + (a2 - 0.5) * 0.18 + (1 - edge) * 0.3) * 255, 0, 255); Q[q * 4 + 2] = 0; Q[q * 4 + 3] = 255;
        }
        if (performance.now() - t0 > 7) { yield; t0 = performance.now(); }
      }
      for (j = 0; j < N; j++) { for (i = 0; i < N; i++) { var gx = (H[j * N + (i + 1) % N] - H[j * N + (i + N - 1) % N]) * 1.5, gy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * 1.5, il = 1 / Math.sqrt(gx * gx + gy * gy + 1), z = (j * N + i) * 4; G[z] = (-gx * il * 0.5 + 0.5) * 255; G[z + 1] = (-gy * il * 0.5 + 0.5) * 255; G[z + 2] = (il * 0.5 + 0.5) * 255; G[z + 3] = 255; } if (performance.now() - t0 > 7) { yield; t0 = performance.now(); } }
      S = STONES[key] = { C: C, G: G, Q: Q };
    }
    var tex = function (a, srgb) { var t = new T.DataTexture(a, N, N, T.RGBAFormat); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / o.size, 1 / o.size); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; K.upload(t); return t; };
    var A = tex(S.C, true); yield; var B = tex(S.G); yield; var E = tex(S.Q); yield;
    return new T.MeshStandardMaterial({ map: A, normalMap: B, normalScale: new T.Vector2(0.9, 0.9), roughnessMap: E, roughness: 1, metalness: 0, vertexColors: true });
  }
  var MUD = { rows: 1, cols: 1, col: [84, 65, 50], grass: [98, 96, 60], earth: true, vary: 0, joint: 0.0001, rough: 0.95, polish: 0, size: 2.6 };
  var LIME = { dark: 0.62, rows: 5, cols: 3, col: [158, 150, 137], vary: 0.17, joint: 0.0045, rough: 0.86, polish: 0, size: 1.5 }, SLAB = { dark: 0.5, rows: 3, cols: 3, col: [112, 105, 97], vary: 0.24, joint: 0.004, rough: 0.42, polish: 0.75, size: 1.8 }, SMOOTH = { dark: 0.8, rows: 1, cols: 1, col: [176, 168, 153], vary: 0, joint: 0.0001, rough: 0.7, polish: 0.35, size: 1.1 }, FOOT = { dark: 0.4, rows: 7, cols: 4, col: [128, 118, 106], vary: 0.34, joint: 0.006, rough: 0.9, polish: 0, size: 1.4 };

  // tools hung on a rail of oak: work3d's own art (afk/art/<name>.js, painted by its corners), each as long as it says, its head up
  function toolRail(P, x, y, z, list) {
    var T = P.T, S = P.S.rbox, n = list.length, w = n * 0.135 + 0.08, g = new T.Group(), rail = new T.Mesh(S(w, 0.055, 0.028, 0.006).clone(), wood(P)); g.add(rail);
    list.forEach(function (t, i) { var p = new T.Mesh(new T.CylinderGeometry(0.0055, 0.0055, 0.05, 8).rotateX(Math.PI / 2), iron(P)); p.position.set((i - (n - 1) / 2) * 0.135, -0.004, 0.03); g.add(p); });
    var H = P.add(fuse(T, g), { x: x, y: y, z: z, cast: false });
    list.forEach(function (t, i) {
      art(t[0], function (d) {
        if (!d || P.dead) return; var b = function (s, A) { var q = atob(s), u = new Uint8Array(q.length); for (var k = 0; k < q.length; k++) u[k] = q.charCodeAt(k); return new A(u.buffer); };
        var p = b(d.p, Uint16Array), nn = b(d.n, Int8Array), cc = b(d.c, Uint8Array), B = d.box, pos = new Float32Array(p.length), nor = new Float32Array(p.length), col = new Float32Array(p.length), k, h = B[4] - B[1], s = t[1] / h;
        for (k = 0; k < p.length; k++) { var a = k % 3; pos[k] = (B[a] + (B[a + 3] - B[a]) * p[k] / 65535 - (a === 1 ? B[4] : (B[a] + B[a + 3]) / 2)) * s; nor[k] = nn[k] / 127; col[k] = Math.pow(cc[k] / 255, 2.2); }
        var g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.BufferAttribute(pos, 3)); g2.setAttribute('normal', new T.BufferAttribute(nor, 3)); g2.setAttribute('color', new T.BufferAttribute(col, 3)); g2.setIndex(new T.BufferAttribute(b(d.i, d.i32 ? Uint32Array : Uint16Array), 1));
        // (laid flat to the wall: its thin way toward the room)
        var m = new T.Mesh(g2, P.rlTool || (P.rlTool = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15 }))), wx = (B[3] - B[0]), wz = (B[5] - B[2]); if (wz > wx) m.rotation.y = Math.PI / 2;
        P.add(m, { into: H, x: (i - (n - 1) / 2) * 0.135, y: 0.012, z: 0.02 + Math.min(wx, wz) * s / 2, cast: false });
      });
    });
    return H;
  }
  function art(name, fn) { var A = window.AFKArt || {}; if (A[name]) { fn(A[name]); return; } var s = document.createElement('script'); s.src = 'art/' + name + '.js'; s.onload = function () { fn((window.AFKArt || {})[name]); }; s.onerror = function () { fn(null); }; document.head.appendChild(s); }

  // lime plaster, as a tiled picture with its own unevenness
  function plaster(K, col, seed) {
    var T = K.T, c = canvas(512, 512), x = c.getContext('2d'); x.fillStyle = css(col); x.fillRect(0, 0, 512, 512); blotches(x, 512, 512, 60, 0.1, seed || 4); blotches(x, 512, 512, 16, 0.12, (seed || 4) + 9, '70,52,34');
    x.strokeStyle = 'rgba(40,30,20,0.16)'; var R = rng(seed || 4); for (var i = 0; i < 9; i++) { x.lineWidth = 0.6 + R(); x.beginPath(); var px = R() * 512, py = R() * 512; x.moveTo(px, py); for (var j = 0; j < 7; j++) { px += (R() - 0.5) * 40; py += R() * 26; x.lineTo(px, py); } x.stroke(); }
    grain(x, 512, 512, 13, false, 3); var t = texOf(T, c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(0.6, 0.6); K.upload(t);
    return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.6, roughness: 0.95, vertexColors: true });
  }
  // a rival (or the hero) as a figure: their class's gear at the tier of their level; key: who stands there now
  function gearOf(o) {
    var C = D.CLASSES[o.cls], t = D.tierFor(o.lvl || 1), F = D.FAMILIES[C.fam].bases, g = { weapon: { tier: t, rar: 1, base: C.weapon } };
    if (C.offhand) g.offhand = { tier: t, rar: 1, base: C.offhand };
    ['head', 'chest', 'legs', 'hands', 'feet'].forEach(function (s) { g[s] = { tier: t, rar: 1, base: F[s], fam: C.fam }; });
    return g;
  }
  function* people(P, list, spots, work, sub) {
    var F = P.rlFolk || (P.rlFolk = {}), want = {};
    while (!P.group.visible) yield 'wait';   // (the shell first)
    list.slice(0, spots.length).forEach(function (o, i) { want[i] = o; });
    for (var i = 0; i < spots.length; i++) {
      var o = want[i], k = o ? [o.name, o.people, o.cls, D.tierFor(o.lvl || 1)].join('|') : '', q = F[i];
      if (q && q.k !== k) { q.H.remove(); q.l.remove(); P.take(q.s); delete F[i]; q = null; }
      if (o && !q) {
        var s = spots[i], H = P.figure({ cls: o.cls, people: o.people, gear: o.gear || gearOf(o), work: work }, { x: s.x, y: s.y || 0, z: s.z, yaw: s.yaw, hz: 30, ease: true }); if (!H) continue;
        F[i] = { k: k, H: H, at: s, o: o, l: P.label(o.name, { x: s.x, y: 1, z: s.z }, s.cls || ''), s: P.add(new P.T.Group(), { x: s.x, y: s.y || 0, z: s.z, contact: [0.3, 0.26] }) };
        // (the next one is called in when this one stands there: one figure's making at a time)
        for (var t0 = performance.now(); H.wait && performance.now() - t0 < 5000;) yield 'wait';
      }
      if (F[i]) F[i].o = o;
    }
    P.rlFolkText = sub;
  }
  // the names stay over their heads (the figure's own height, known when it stands there)
  function folkFrame(P) {
    var F = P.rlFolk; if (!F) return;
    for (var i in F) { var q = F[i], h = q.H.f.h.height || 0.86, on = q.H.ready && !q.H.wait; if (on && !q.quiet) { q.quiet = true; q.H.f.h.object3D.traverse(function (m) { m.castShadow = false; }); }   // (the soft shadow under them does)
      q.l.at(q.at.x, (q.at.y || 0) + h + 0.07, q.at.z); q.l.el.style.opacity = on ? 1 : 0; if (P.rlFolkText) q.l.set(P.rlFolkText(q.o)); }
  }
  function heroSpot(x, z, yaw) { return { x: x, z: z, yaw: yaw }; }

  // the prop a kind of goods is shown by, and its size there
  var GOODS = { bar: 'rl_goods_bars', ore: 'rl_goods_ore', gem: 'rl_goods_ore', essence: 'rl_goods_potions', log: 'rl_goods_wood', plank: 'rl_goods_wood', leather: 'rl_goods_hides', skin: 'rl_goods_hides', cloth: 'rl_goods_cloth', fibre: 'rl_goods_cloth',
    food: 'rl_goods_food', dish: 'rl_goods_food', fish: 'rl_goods_food', herb: 'rl_goods_herbs', pot: 'rl_goods_potions', potion: 'rl_goods_potions', might: 'rl_goods_potions', guard: 'rl_goods_potions', swift: 'rl_goods_potions', elixir: 'rl_goods_potions' };

  // ================================================================== the market
  // the stalls, left to right: the page's groups each one sells (ui.js BAG_GROUPS), the goods on its counter and before it, its awning's dye
  // (goods: [piece, x, height, z from the stall's middle, turn, size]: its own kind in quantity - a full counter, the shelf under it, a heap before it)
  var STALLS = [
    { id: 'food', kinds: ['use', 'fish'], dye: 0xa8463c, goods: [['rl_goods_food', -0.3, 0.521, 0.04, 0.12, 0.95], ['rl_goods_potions', 0.04, 0.521, 0.04, -0.1, 0.95], ['rl_goods_food', 0.33, 0.521, 0.04, 1.8, 0.9], ['rl_goods_food', -0.24, 0.132, 0.06, 0.05, 0.95], ['rl_goods_food', 0.22, 0.132, 0.06, -0.1, 0.95], ['rl_goods_food', -0.43, 0, 0.6, 0.1, 1.15], ['rl_goods_food', 0.03, 0, 0.62, -0.15, 1.15], ['rl_goods_food', -0.2, 0.282, 0.6, 0.3, 1.0924999999999998]] },
    { id: 'plant', kinds: ['plant'], dye: 0x5a8a5a, goods: [['rl_goods_herbs', -0.3, 0.521, 0.04, 0.1, 0.92], ['rl_goods_herbs', 0.03, 0.521, 0.04, 1.7, 0.9], ['rl_goods_cloth', 0.34, 0.521, 0.04, 0.1, 0.82], ['rl_goods_cloth', -0.24, 0.132, 0.06, 0.05, 0.9], ['yarn_basket', 0.24, 0.132, 0.08, 0, 0.9], ['rl_goods_herbs', -0.42, 0, 0.6, 0.2, 1.2], ['yarn_basket', -0.06, 0, 0.68, 0, 0.95], ['rl_goods_herbs', -0.1, 0, 1.02, 1.3, 0.9]] },
    { id: 'metal', kinds: ['metal'], dye: 0x4a68a4, goods: [['rl_goods_bars', -0.33, 0.521, 0.04, 1.6, 1.25], ['rl_goods_ore', 0.02, 0.521, 0.04, 0.1, 0.98], ['rl_goods_bars', 0.35, 0.521, 0.04, 1.4, 1.25], ['rl_goods_ore', -0.24, 0.132, 0.06, 0.05, 0.95], ['rl_goods_ore', 0.22, 0.132, 0.06, -0.1, 0.95], ['rl_goods_ore', -0.43, 0, 0.6, 0.2, 1.2], ['rl_goods_bars', -0.05, 0, 0.62, 1.5, 1.4], ['rl_goods_bars', -0.05, 0.29, 0.62, 1.7, 1.25]] },
    { id: 'wood', kinds: ['wood'], dye: 0xc08c30, goods: [['rl_goods_wood', -0.23, 0.521, 0.04, 0.05, 1.02], ['rl_goods_wood', 0.25, 0.521, 0.04, -0.06, 1.02], ['rl_goods_wood', -0.24, 0.132, 0.06, 0.05, 0.95], ['rl_goods_wood', 0.22, 0.132, 0.06, -0.1, 0.95], ['rl_goods_wood', -0.45, 0, 0.6, 0.1, 1.25], ['rl_goods_wood', 0.05, 0, 0.62, -0.15, 1.25], ['rl_goods_wood', -0.2, 0.306, 0.6, 0.3, 1.1875], ['rl_goods_wood', 0.42, 0, 0.72, 0.5, 0.9]] },
    { id: 'hide', kinds: ['hide'], dye: 0x8a5a34, goods: [['rl_goods_hides', -0.31, 0.521, 0.04, 0.12, 0.98], ['rl_goods_hides', 0.01, 0.521, 0.04, -0.1, 0.98], ['rl_goods_hides', 0.32, 0.521, 0.04, 0.2, 0.98], ['rl_goods_hides', -0.24, 0.132, 0.06, 0.05, 1.05], ['rl_goods_hides', 0.22, 0.132, 0.06, -0.1, 1.05], ['rl_goods_hides', -0.46, 0, 0.6, 0.1, 1.3], ['rl_goods_hides', 0.06, 0, 0.62, -0.15, 1.3], ['rl_goods_hides', -0.2, 0.364, 0.6, 0.3, 1.2349999999999999], ['tanning_frame', 0.92, 0, -0.42, -0.35, 1, [0.6, 0.22]]] },
    { id: 'goods', kinds: ['gem', 'goods', 'merchant'], dye: 0x74588e, goods: [['coin_chest', -0.3, 0.521, 0.02, 0.2, 0.72], ['rl_scales', 0.03, 0.521, 0.02, -0.1, 0.98], ['rl_goods_potions', 0.34, 0.521, 0.04, 0.1, 0.8], ['rl_goods_ore', -0.24, 0.132, 0.06, 0.05, 0.9], ['rl_goods_potions', 0.22, 0.132, 0.06, 0, 0.95], ['coin_chest', -0.36, 0, 0.62, 0.35, 1.05, [0.5, 0.36]], ['rl_goods_potions', 0.1, 0, 0.66, -0.2, 1.1]] }
  ];
  var SX = 1.95, SZ = -1.42, mkSpots = { street: { cam: { x: 0.5, y: 1.0, z: 3.4, tx: 0.5, ty: 0.68, tz: -1 }, fit: [4.2, 1.7], stand: heroSpot(0.05, -0.28, 0.5) } };
  var MKNAME = { street: 'The whole street', food: 'Food and draughts', plant: 'Herbs and cloth', metal: 'Ore and bars', wood: 'Wood', hide: 'Hides and leather', goods: 'Gems and goods' };
  function stallX(i) { return (i - 2.5) * SX; }
  STALLS.forEach(function (s, i) { var x = stallX(i); mkSpots[s.id] = { cam: { x: x + 0.25, y: 0.98, z: 2.6, tx: x + 0.05, ty: 0.62, tz: SZ }, fit: [1.9, 1.42], stand: heroSpot(x + 0.72, -0.62, -Math.PI / 2 - 0.3) }; });
  add('market', {
    name: 'the market', ease: true, first: 'street', spots: mkSpots, order: ['street'].concat(STALLS.map(function (s) { return s.id; })),
    label: function (s) { return MKNAME[s]; }, stand: heroSpot(0, -0.3, 0), aisle: -0.2, drift: 0.045,
    look: { fog: 0x1a1a2a, near: 3.5, far: 17 },
    light: { hemi: [0xa8b0d8, 0x241a14, 0.5], key: [0xffc890, 0.55], rim: [0x8098e0, 1.0], torch: 0.12, sun: 0.3 },
    build: function* (K, P) {
      var T = K.T, i, x, R = K.rng(17); indoors(K);
      var cob = K.mat('street', 'floor', { vc: true, tint: [0.62, 0.58, 0.56] }); yield;
      var wd = yield* K.surface('wood', { rep: [1 / 0.42, 1 / 1.7], vc: true, ns: 0.7, metal: 0, tint: [0.62, 0.55, 0.48] });
      var stn = yield* stone(K, 'foot', FOOT);
      var pl = [plaster(K, [150, 134, 110], 4)]; yield; pl.push(plaster(K, [128, 104, 84], 21)); yield;
      K.sky({ top: 0x141a34, horizon: 0x7a4a48 }); yield; K.skyline({ kind: 'hills', col: 0x1e1c2c, seed: 23, r: 46, h: 7, layer: 1 }); yield;
      K.ground({ mat: cob, x0: -14, x1: 15, z0: -9, z1: 6, step: 0.4, uv: { s: 0.8, r: 0.06 }, vary: 0.35, seed: 31, ao: function (x, z) { return z < -0.9 ? 0.72 : 1; } }); yield;
      K.decals({ kind: 'stain', n: 34, x0: -7, x1: 8, z0: -2, z1: 1.6, s: [0.5, 1.4], seed: 12 }); K.decals({ kind: 'litter', n: 40, x0: -7, x1: 8, z0: -2.2, z1: 1.4, s: [0.2, 0.5], seed: 14 }); yield;
      // the market hall: two rows of oak posts on stone feet, braces up to the plates, tie beams, rafters and the boards over them
      var ZB = -2.45, ZF = 0.95, HB = 1.62;
      for (i = -4; i <= 4; i++) {
        x = i * SX;
        [ZB].forEach(function (z) {
          K.block(stn, x - 0.12, 0, z - 0.12, x + 0.12, 0.17, z + 0.12, function () { return 0.75; }); K.beam(wd, x - 0.065, 0.17, z - 0.065, x + 0.065, HB, z + 0.065);
          [-1, 1].forEach(function (s) { var g = K.S.rbox(0.05, 0.5, 0.05, 0.01).clone(); var m = new T.Mesh(g, wd); m.rotation.z = s * 0.78; K.add(m, { at: [x + s * 0.2, HB - 0.2, z], merge: true, cast: true }); });
        });
        K.beam(wd, x - 0.055, HB + 0.12, ZB - 0.3, x + 0.055, HB + 0.25, ZF + 0.4, function () { return 0.6; });
        yield;
      }
      K.beam(wd, -4.6 * SX, HB, ZB - 0.07, 4.6 * SX, HB + 0.12, ZB + 0.07, function () { return 0.7; });
      K.beam(wd, -4.6 * SX, HB + 0.25, -0.86, 4.6 * SX, HB + 0.36, -0.74, function () { return 0.55; }); yield;
      for (x = -4.5 * SX; x < 4.5 * SX; x += 0.39) K.beam(wd, x - 0.028, HB + 0.36, ZB - 0.5, x + 0.028, HB + 0.44, ZF + 0.6, function () { return 0.45; });
      K.roof({ mat: wd, x0: -4.6 * SX, x1: 4.6 * SX, z0: ZB - 0.6, z1: ZF + 0.7, step: 0.6, uv: 1.4, y: function () { return HB + 0.445; }, ao: function () { return 0.34; } }); yield;
      // the houses across the lane behind: a stone foot, timber and plaster over it, lit windows, steep roofs
      var lit = AFKPost.shine(new T.MeshBasicMaterial({ color: 0xffb45a }), 0.1), dim = new T.MeshBasicMaterial({ color: 0x1c1a22 }), roof = K.mat('graveyard', 'tombRoof', { vc: true, tint: [0.34, 0.3, 0.32] }), hx = -14.5, n = 0; yield;
      while (hx < 14) {
        var w = 2.2 + R() * 1.1, h1 = 1.15, h2 = 2.35 + R() * 0.5, z = -4.4 - R() * 0.5, m = pl[n % 2], sh = function () { return 0.62; };
        K.block(stn, hx, 0, z - 1.6, hx + w, 0.42, z + 0.03, sh); K.block(m, hx, 0.42, z - 1.6, hx + w, h2, z, function (a, y) { return 0.5 + 0.12 * Math.min(1, y); });
        for (var k = 0; k <= 3; k++) K.beam(wd, hx + (w - 0.09) * k / 3, 0.42, z, hx + (w - 0.09) * k / 3 + 0.09, h2, z + 0.045, sh);
        [0.42, h1, h2 - 0.09].forEach(function (y) { K.beam(wd, hx, y, z + 0.005, hx + w, y + 0.09, z + 0.055, sh); }); yield;
        for (k = 0; k < 3; k++) [0.62, 1.42].forEach(function (y, fl) {
          var cx = hx + w * (k + 0.5) / 3, on = R() < 0.55; if (fl === 0 && k === n % 3) { K.beam(wd, cx - 0.2, 0, z + 0.02, cx + 0.2, 0.98, z + 0.06, function () { return 0.4; }); return; }
          K.add(new T.Mesh(new T.PlaneGeometry(0.3, 0.38), on ? lit : dim), { at: [cx, y + 0.19, z + 0.012], receive: false });
          [[-0.17, 0, 0.03, 0.42], [0.17, 0, 0.03, 0.42], [0, 0, 0.014, 0.4]].forEach(function (b) { K.beam(wd, cx + b[0] - b[2] / 2, y - 0.01, z + 0.01, cx + b[0] + b[2] / 2, y + 0.39, z + 0.03, sh); });
          [[0, 0.03], [0.19, 0.014], [0.385, 0.03]].forEach(function (b) { K.beam(wd, cx - 0.185, y + b[0] - 0.012, z + 0.011, cx + 0.185, y + b[0] - 0.012 + b[1], z + 0.032, sh); });
          if (on) K.glowAt(cx, y + 0.2, z + 0.07, 1.0, 0xff9a40, 0.26, true);
        });
        // the gable's roof slopes
        [-1, 1].forEach(function (s) { var L = w * 0.62, g = K.S.rbox(L, 0.07, 1.95, 0.015).clone(); g.computeBoundingBox(); var U = g.attributes.uv, q = g.attributes.position; for (var v = 0; v < U.count; v++) U.setXY(v, q.getX(v) * 1.5, q.getZ(v) * 1.5); var me = new T.Mesh(g, roof); me.rotation.z = -s * 0.86; K.add(me, { at: [hx + w / 2 + s * w * 0.21, h2 + w * 0.23, z - 0.75], merge: true, cast: false }); });
        { var gs = new T.Shape(); gs.moveTo(0, 0); gs.lineTo(w, 0); gs.lineTo(w / 2, w * 0.56); gs.closePath(); var gg = new T.ShapeGeometry(gs); K.add(new T.Mesh(gg, m), { at: [hx, h2 - 0.01, z - 0.02], merge: true }); }
        hx += w + (R() < 0.3 ? 0.5 : 0.04); n++; yield;
      }
      // what stands about between the stalls
      for (var p of [['salt_barrel', -3.95, -2.0, 0, 1.1], ['salt_barrel', -0.05, -1.95, 1, 1.1]]) P.prop(p[0], { x: p[1], z: p[2], rot: p[3], scale: p[4], cast: false, contact: [0.34 * p[4], 0.32 * p[4]] });
      K.prop('sacks', 2.0, -2.0, { rot: 0.5, seed: 5, scale: 0.8 }); yield;
      K.motes({ n: 90, x0: -5, x1: 6, z0: -3, z1: 1, y0: 0.4, y1: 1.7, col: 0xffc070, size: 0.012 });
      // the stalls, their goods and their lanterns
      var stall = function (s, i) {
        var x = stallX(i), st = P.prop('rl_stall', { x: x, z: SZ, cast: false, contact: [1.15, 0.5], prep: function (o) { dye(P, o, s.dye); } }); st.userData.stall = s.id;
        s.goods.forEach(function (g) { P.prop(g[0], { x: x + g[1], y: g[2], z: SZ + g[3], rot: g[4], scale: g[5], cast: false, contact: g[2] ? null : g[6] || [0.36 * g[5], 0.32 * g[5]] }); });
        var L = lantern(P, x - 0.02, HB + 0.26, -0.8, 0.2, 1.25); (P.rlLamps || (P.rlLamps = {}))[s.id] = L.userData.lamp;
      };
      for (i = 0; i < STALLS.length; i++) { stall(STALLS[i], i); yield; }
    },
    sync: function* (P, d, was) {
      yield* people(P, d.shoppers, [{ x: stallX(1) + 0.35, z: -0.68, yaw: -Math.PI / 2 - 0.45 }, { x: stallX(3) - 0.5, z: -0.62, yaw: Math.PI / 2 + 0.4 }, { x: stallX(4) + 0.3, z: -0.4, yaw: -1.25 }], true, null);
      // the slate by the chosen item's stall: its name and what it costs now
      var s = d.item ? STALLS.filter(function (q) { return q.kinds.indexOf(d.item.group) >= 0; })[0] : null, k = d.item ? JSON.stringify(d.item) : '';
      if (P.rlSlateK === k) return; P.rlSlateK = k; if (P.rlSlate) P.take(P.rlSlate); P.rlSlate = null; if (!s) return;
      var it = d.item, T = P.T, g = new T.Group(), c = card(P, 0.4, 0.29, 512, function (x, w, h) {
        x.fillStyle = '#20241f'; x.fillRect(0, 0, w, h); blotches(x, w, h, 24, 0.1, 6, '190,200,190'); x.fillStyle = '#e8e4d4'; x.textAlign = 'center'; x.globalAlpha = 0.93;
        x.fillText(fitText(x, it.name, w - 50, 58, 26), w / 2, h * 0.3); x.fillText(fitText(x, it.price, w - 90, 104, 40, 'bold '), w / 2, h * 0.67); x.font = '34px ' + SERIF; x.fillStyle = it.change > 0 ? '#a8d890' : it.change < 0 ? '#e8a088' : '#c8c4b4'; x.fillText(it.word, w / 2, h * 0.9); x.globalAlpha = 1; grain(x, w, h, 22, false, 8);
      });
      c.position.z = 0.012; g.add(c); var fr = P.S.rbox; [[0, 0.155, 0.44, 0.026], [0, -0.155, 0.44, 0.026], [0.21, 0, 0.026, 0.3], [-0.21, 0, 0.026, 0.3]].forEach(function (b) { var m = new T.Mesh(fr(b[2], b[3], 0.03, 0.005).clone(), wood(P)); m.position.set(b[0], b[1], 0.004); g.add(m); });
      var bk = new T.Mesh(new T.BoxGeometry(0.42, 0.3, 0.012), wood(P)); bk.position.z = -0.002; g.add(bk);
      // (hung on two rings from the arm of a post beside the stall)
      var G = new T.Group(); g.position.y = 0.62; G.add(g); [[-0.27, 0.45, 0.034, 0.9, 0.034], [-0.03, 0.87, 0.56, 0.032, 0.032]].forEach(function (b) { var m = new T.Mesh(fr(b[2], b[3], b[4], 0.006).clone(), wood(P)); m.position.set(b[0], b[1], -0.01); G.add(m); });
      [-0.15, 0.15].forEach(function (x) { for (var i = 0; i < 4; i++) { var m = new T.Mesh(new T.TorusGeometry(0.011, 0.003, 6, 12), iron(P)); m.position.set(x, 0.795 + i * 0.018, -0.01); m.rotation.y = i & 1 ? Math.PI / 2 : 0; G.add(m); } });
      P.rlSlate = P.add(fuse(T, G), { x: stallX(STALLS.indexOf(s)) - 0.8, z: SZ + 0.3, rot: 0.12, contact: [0.14, 0.14] });
    },
    update: function (P, dt) {
      folkFrame(P); var f = P.focus, L = P.rlLamps || {};
      for (var k in L) { var want = f === 'street' ? 1.25 : k === f ? 2.7 : 0.55; L[k].k += (want - L[k].k) * (1 - Math.exp(-dt * 3)); }
    },
    info: function (P) { return { shoppers: Object.keys(P.rlFolk || {}).map(function (i) { return P.rlFolk[i].o.name; }), slate: P.data && P.data.item ? P.data.item.name : null, lit: P.focus }; }
  });
  // an awning in another dye: the piece's own cloth (its light, coloured upper part) under a tint, the timber left alone
  function dye(P, o, col) {
    var T = P.T, c = new T.Color(col);
    o.traverse(function (m) {
      if (!m.isMesh) return; var mt = m.material.clone(); mt.userData = {}; m.material = mt; m.userData.afkDyed = true;
      mt.onBeforeCompile = function (s) { s.uniforms.uDye = { value: c }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUpY = position.y;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDye; varying float vUpY;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float w = smoothstep(1.55, 1.62, vUpY), l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); float red = smoothstep(0.1, 0.3, (diffuseColor.r - diffuseColor.g) / max(diffuseColor.r, 0.05)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uDye * (0.06 + l), red) * 0.82, w); }'); };
      mt.customProgramCacheKey = function () { return 'rlDye'; };
    });
  }

  // ================================================================== the guild hall
  var BX = 0, BZ = -1.72, GZ = -2.0;
  add('guild', {
    name: 'the Guild of Hands', ease: true, first: 'board', stand: heroSpot(0.82, -0.85, -Math.PI / 2 - 0.35), aisle: -0.35, drift: 0.04,
    look: { fog: 0x140e0a, near: 3.5, far: 13 },
    light: { hemi: [0xe8d4b8, 0x2a1a10, 0.42], key: [0xffd8a4, 0.6], rim: [0xffb070, 0.45], torch: 0.18, sun: 0.35 },
    spots: {
      board: { cam: { x: 0.12, y: 0.92, z: 2.2, tx: 0.08, ty: 0.78, tz: -1.5 }, fit: [1.95, 1.42] },
      counter: { cam: { x: 2.55, y: 0.95, z: 2.2, tx: 2.62, ty: 0.55, tz: -1.3 }, fit: [2.0, 1.2], stand: heroSpot(1.92, -0.72, Math.PI / 2 + 0.3) },
      daily: { cam: { x: -2.4, y: 0.92, z: 1.8, tx: -2.55, ty: 0.58, tz: -1.7 }, fit: [1.75, 1.08], stand: heroSpot(-1.78, -0.92, -Math.PI / 2 - 0.35) }
    },
    build: function* (K, P) {
      var T = K.T, x, i, H = 1.95; indoors(K);
      var wd = yield* K.surface('wood', { rep: [1 / 0.42, 1 / 1.7], vc: true, ns: 0.7, metal: 0, tint: [0.66, 0.56, 0.46] });
      var bd = yield* K.surface('wood', { rep: [1 / 0.3, 1 / 1.7], vc: true, ns: 0.8, metal: 0, tint: [0.5, 0.42, 0.35] });
      var st = yield* stone(K, 'foot', FOOT);
      var pl = plaster(K, [126, 104, 78], 14); yield;
      // the floor's broad boards, the wall: a stone foot, plaster between oak posts, a rail; beams and boards over it all
      for (x = -6; x < 7; x += 0.27) K.beam(bd, x, -0.05, GZ, x + 0.266, 0, 5, function () { return 0.86 + 0.14 * Math.sin(x * 37); }); yield;
      K.wall({ mat: pl, x0: -6, x1: 7, z: GZ, h: H, ao: function (u, y) { return 0.55 + 0.45 * Math.min(1, (H - y) / 0.7); } });
      K.block(st, -6, 0, GZ, 7, 0.36, GZ + 0.07, function (a, y) { return 0.55 + y; }); K.beam(wd, -6, 0.36, GZ, 7, 0.44, GZ + 0.1, function () { return 0.85; }); yield;
      // panelling up to the sills, a rail over the windows, a brace in every bay
      for (x = -6; x < 7; x += 0.172) K.beam(bd, x, 0.43, GZ, x + 0.166, 0.72, GZ + 0.025 + (Math.sin(x * 91) > 0 ? 0.004 : 0), function () { return 0.78 + 0.2 * Math.sin(x * 57); });
      K.beam(wd, -6, 0.72, GZ, 7, 0.765, GZ + 0.06, function () { return 0.95; }); K.beam(wd, -6, 1.56, GZ, 7, 1.63, GZ + 0.06, function () { return 0.75; }); yield;
      for (x = -5.6; x < 7; x += 1.42) { K.beam(wd, x - 0.07, 0.44, GZ, x + 0.07, H, GZ + 0.09, function () { return 0.8; });
        [-1, 1].forEach(function (s) { var m = new T.Mesh(K.S.rbox(0.06, 0.52, 0.06, 0.01).clone(), wd); m.rotation.z = s * 0.8; K.add(m, { at: [x + s * 0.2, H - 0.27, GZ + 0.06], merge: true, cast: true }); });
        K.beam(wd, x - 0.08, H - 0.02, GZ, x + 0.08, H + 0.14, 4, function () { return 0.7; }); yield; }
      K.beam(wd, -6, H - 0.12, GZ, 7, H, GZ + 0.12, function () { return 0.7; });
      K.roof({ mat: bd, x0: -6, x1: 7, z0: GZ, z1: 4, step: 0.7, uv: 1.8, y: function () { return H + 0.14; }, ao: function () { return 0.42; } }); yield;
      // a window of small panes, blue dusk behind it
      [1.45, -1.42].forEach(function (wx) {
        var gl = canvas(128, 160), q = gl.getContext('2d'), g = q.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#26325a'); g.addColorStop(1, '#6a6078'); q.fillStyle = g; q.fillRect(0, 0, 128, 160); q.strokeStyle = '#17120e'; q.lineWidth = 3.5; for (var a = -160; a < 300; a += 27) { q.beginPath(); q.moveTo(a, 0); q.lineTo(a + 110, 160); q.moveTo(a + 110, 0); q.lineTo(a, 160); q.stroke(); }
        K.add(new T.Mesh(new T.PlaneGeometry(0.46, 0.6), new T.MeshBasicMaterial({ map: texOf(T, gl) })), { at: [wx, 1.12, GZ + 0.012], receive: false });
        [[-0.26, 0.8, -0.22, 1.44], [0.22, 0.8, 0.26, 1.44], [-0.3, 0.76, 0.3, 0.82], [-0.28, 1.42, 0.28, 1.47]].forEach(function (b) { K.beam(wd, wx + b[0], b[1], GZ, wx + b[2], b[3], GZ + 0.07, function () { return 0.9; }); });
      }); yield;
      K.motes({ n: 70, x0: -4, x1: 5, z0: -1.8, z1: 1, y0: 0.3, y1: 1.7, col: 0xffd090, size: 0.011 });
      // the hearth at the far left, the table of the daily candles beside it
      // (the fire burns in the hearth's opening, and only when the hearth is there)
      P.prop('hearth_stone', { cast: false, x: -3.95, z: GZ + 0.08, contact: [1.2, 0.4], onReady: function () { P.flame(-4.0, 0.1, GZ + 0.33, 1.1); P.flame(-3.88, 0.1, GZ + 0.36, 0.85); P.glow(-3.95, 0.28, GZ + 0.5, 1.2, 0xff8a30, 0.45); P.lamp(-3.8, 0.4, GZ + 0.75, 0xff8a3c, 2.2, 3.4, 0.2); } });
      P.prop('arm_chair', { cast: false, x: -3.12, z: -1.3, rot: -0.7, contact: true }); P.prop('rl_goods_food', { x: -1.72, z: GZ + 0.4, rot: 0.3, scale: 0.8, contact: [0.34, 0.34] });
      P.furn('ltable', { x: -2.5, z: GZ + 0.42, tint: [0.62, 0.56, 0.5], contact: [0.85, 0.4] }); yield;
      // the tools of the trades on their boards, a desk, the wool and the herbs
      toolRail(P, -2.06, 1.24, GZ + 0.05, [['pickaxe', 0.42], ['woodaxe', 0.4], ['smithhammer', 0.27], ['tongs', 0.3], ['saw', 0.36], ['shears', 0.2]]); yield;
      toolRail(P, 3.62, 1.3, GZ + 0.05, [['sickle', 0.24], ['mallet', 0.22], ['headknife', 0.17], ['ladle', 0.24], ['fryingpan', 0.26], ['skinknife', 0.17]]); yield;
      P.prop('reading_desk', { x: 4.75, z: -1.45, rot: -0.5, cast: false, contact: true }); P.prop('yarn_basket', { x: -1.32, z: -1.62, contact: true }); P.prop('herb_shelf', { x: 4.3, z: GZ + 0.1, cast: false, contact: true });
      P.prop('rl_orderboard', { cast: false, x: BX, z: BZ, contact: [1.35, 0.3], onReady: function () { P.rlBoard = true; } }); yield;
      P.prop('rl_counter', { cast: false, x: 2.7, z: -1.12, contact: [1.4, 0.45] }); yield;
      P.prop('rl_scales', { x: 3.02, y: CTOP, z: -1.14, rot: -0.15 }); yield; P.prop('coin_chest', { x: 2.52, y: CTOP, z: -1.17, rot: 0.2, scale: 0.6, none: function (h) { P.piece('lchest', { into: h, scale: 1.1 }); } }); yield;
      P.prop('bookcase_full', { cast: false, x: 2.35, z: GZ + 0.1, contact: true }); yield; P.prop('larder_shelves', { cast: false, x: 3.3, z: GZ + 0.1, contact: true }); yield;
      candle(P, 2.18, CTOP, -1.05, 0.02, 0.1); yield; P.lamp(2.35, CTOP + 0.32, -0.75, 0xffb060, 1.0, 2.6, 0.08); yield;
      banner(P, 'hand', GUILD, { x: 1.98 - 0.02, y: 1.86, z: GZ + 0.13, w: 0.34, h: 0.8, wind: 0.007 }); yield; banner(P, 'hand', GUILD, { x: -0.98, y: 1.86, z: GZ + 0.13, w: 0.34, h: 0.8, wind: 0.007 }); yield;
      lantern(P, -0.62, H - 0.02, -0.72, 0.16, 1.35); yield; lantern(P, 0.78, H - 0.02, -0.72, 0.16, 1.35); yield; lantern(P, 3.1, H - 0.02, -0.5, 0.2, 1.1);
    },
    sync: function* (P, d, was) {
      // the board: a sheet an open order, in the order's own place (a sheet comes with a glint, one that is filled goes)
      var S = P.rlSheets || (P.rlSheets = {}), used = {}, T = P.T;
      d.orders.forEach(function (o) { used[o.id] = 1; });
      for (var id in S) if (!used[id]) { P.take(S[id].h); delete S[id]; delete P.def.spots['o' + id]; }
      var taken = {}; for (id in S) taken[S[id].slot] = 1;
      for (var o of d.orders) {
        var k = JSON.stringify(o), q = S[o.id]; if (q && q.k === k) continue;
        var slot = q ? q.slot : 0; if (!q) while (taken[slot]) slot++; if (slot > 5) continue; taken[slot] = 1; if (q) P.take(q.h);
        var c = card(P, SHW, SHH, 384, function (x, w, h) { sheet(x, w, h, o); }, { curl: 0.05, rough: 0.95 }), g = new T.Group(), nail = new T.Mesh(new T.SphereGeometry(0.008, 10, 8), iron(P)); nail.position.set(0, SHH / 2 - 0.016, 0.006); g.add(c, nail);
        var col = slot % 3, row = slot / 3 | 0;
        S[o.id] = { k: k, slot: slot, ready: o.ready, h: P.add(g, { x: BX + (col - 1) * (SHW + 0.026), y: PANY - (row - 0.5) * (SHH + 0.015), z: BZ + PANZ, glint: !!was && !q }) };
        // (a card on the page looks at its own sheet: ui's focus 'o' + id)
        var sx = BX + (col - 1) * (SHW + 0.026), sy = PANY - (row - 0.5) * (SHH + 0.015); P.def.spots['o' + o.id] = { cam: { x: sx + 0.06, y: sy + 0.05, z: -0.4, tx: sx, ty: sy, tz: BZ }, fit: [0.6, 0.46], stand: P.def.stand };
        S[o.id].h.rotation.z = ((hash(o.id) % 100) / 100 - 0.5) * 0.07; yield;
      }
      // what the first four orders ask for, by the board
      var G = P.rlGoods || (P.rlGoods = {}), at = [[1.0, -1.2, 0.3], [-0.98, -1.18, -0.3], [1.42, -1.5, -0.2], [-1.42, -1.42, 0.35]];
      for (var i = 0; i < 4; i++) { o = d.orders[i]; var nm = o ? GOODS[o.kind] : null; q = G[i]; if (q && q.nm !== nm) { P.take(q.h); delete G[i]; q = null; } if (nm && !q) G[i] = { nm: nm, h: P.prop(nm, { x: at[i][0], z: at[i][1], rot: at[i][2], scale: 0.85, cast: false, contact: [0.4, 0.34], glint: !!was }) }; }
      // the day's three candles, lit when the task is done
      var C = P.rlCand || (P.rlCand = []);
      var cand = function (t, i) {
        var x = -2.5 + (i - 1) * 0.24, z = GZ + 0.4, c = C[i];
        if (!c) { var dish = new T.Mesh(new T.CylinderGeometry(0.052, 0.04, 0.012, 20), brass(P)); P.add(dish, { x: x, y: 0.421, z: z }); c = C[i] = { h: candle(P, x, 0.427, z, 0.028, 0.17 - i * 0.025, null, false), lamp: P.lamp(x, 0.72, z + 0.16, 0xffb058, 0.75, 1.9, 0.1), on: null };  }
        if (c.on !== t.done) { if (c.on === false && t.done) P.burst(x, 0.62, z, 0xffd080, 20, 0.35); c.on = t.done; c.h.userData.light(t.done); c.lamp.on = t.done; }
        if (c.t !== t.text) { c.t = t.text; if (c.l) P.take(c.l); c.l = P.add(card(P, 0.2, 0.125, 320, function (x, w, h) { x.fillStyle = '#cdbb94'; x.fillRect(0, 0, w, h); blotches(x, w, h, 14, 0.14, i + 3); x.fillStyle = '#2a1c10'; x.textAlign = 'center'; x.font = '31px ' + SERIF; var L = lines(x, t.text, w - 30, 4); L.forEach(function (s, j) { x.fillText(s, w / 2, h / 2 + 11 + (j - (L.length - 1) / 2) * 36); }); grain(x, w, h, 12, false, 2); }), { x: x * 1.0, y: 0.35, z: GZ + 0.635, cast: false }); }
      };
      for (i = 0; i < d.daily.length; i++) { cand(d.daily[i], i); yield; }
      yield* people(P, d.visitors, [{ x: -0.7, z: -0.8, yaw: Math.PI / 2 + 0.55 }, { x: 3.3, z: -0.55, yaw: -Math.PI / 2 - 0.55 }], true, null);
      var lt = d.tokens; if (P.rlTok == null || P.rlTok.t !== lt) { if (P.rlTok) P.rlTok.l.remove(); P.rlTok = { t: lt, l: P.label(d.tokensText, { x: 2.52, y: CTOP + 0.31, z: -1.1 }, 'sub') }; }
    },
    update: function (P) { folkFrame(P); if (P.rlTok) P.rlTok.l.el.style.opacity = P.focus === 'counter' ? 1 : 0; },
    info: function (P) { var S = P.rlSheets || {}; return { sheets: Object.keys(S).length, ready: Object.keys(S).filter(function (k) { return S[k].ready; }).length, candles: (P.rlCand || []).filter(function (c) { return c.on; }).length, goods: Object.keys(P.rlGoods || {}).length, visitors: Object.keys(P.rlFolk || {}).map(function (i) { return P.rlFolk[i].o.name; }) }; }
  });
  var CTOP = 0.497, SHW = 0.292, SHH = 0.352, PANY = 0.795, PANZ = 0.032;
  function sheet(x, w, h, o) {
    x.fillStyle = '#d8c8a0'; x.fillRect(0, 0, w, h); blotches(x, w, h, 26, 0.16, hash(o.id)); x.strokeStyle = 'rgba(70,44,20,0.55)'; x.lineWidth = 3; x.strokeRect(14, 14, w - 28, h - 28);
    x.fillStyle = '#5a2a18'; x.textAlign = 'center'; x.font = 'italic 32px ' + SERIF; x.fillText(o.diff, w / 2, 62);
    x.fillStyle = '#24160c'; x.font = 'bold 47px ' + SERIF; var L = lines(x, o.name, w - 50, 2); L.forEach(function (s, i) { x.fillText(fitText(x, s, w - 44, 47, 28, 'bold '), w / 2, 126 + i * 50); });
    var y = 126 + L.length * 50 + 24; x.font = '64px ' + SERIF; x.fillText(o.filled + ' / ' + o.n, w / 2, y + 34);
    x.fillStyle = 'rgba(70,44,20,0.28)'; x.fillRect(50, y + 62, w - 100, 13); x.fillStyle = '#6a3a1c'; x.fillRect(50, y + 62, (w - 100) * clamp(o.filled / o.n, 0, 1), 13);
    x.fillStyle = '#3a2412'; x.font = '29px ' + SERIF; var px = o.ready ? w * 0.38 : w / 2; x.fillText(o.pay, px, y + 118); x.fillText(o.pay2, px, y + 152);   // (room for the seal)
    grain(x, w, h, 12, false, 6);
    if (o.ready) { x.save(); x.translate(w - 66, h - 60); x.fillStyle = '#6e1512'; x.beginPath(); for (var a = 0; a < 24; a++) { var r = 47 + (a % 3) * 3; x.lineTo(Math.cos(a / 24 * 6.283) * r, Math.sin(a / 24 * 6.283) * r); } x.fill(); x.fillStyle = '#8e2420'; x.beginPath(); x.arc(-3, -4, 35, 0, 7); x.fill(); sign(x, 'hand', -2, -2, 26, '#4c0c0a', 0.12); x.restore(); }
  }

  // ================================================================== the war camp
  var HX = [0.92, 1.78, 2.64, 3.5], HZ = -1.35, warSpots = {
    camp: { cam: { x: 1.36, y: 1.12, z: 3.4, tx: 1.38, ty: 0.7, tz: -1.4 }, fit: [5.3, 1.8] }, mount: { cam: { x: -2.2, y: 0.9, z: 2.0, tx: -2.25, ty: 0.62, tz: -1.3 }, fit: [2.4, 1.4], stand: heroSpot(-1.3, -0.75, -Math.PI / 2 - 0.4) } };
  HX.forEach(function (x, i) { warSpots['heap' + i] = { cam: { x: x + 0.12, y: 0.95, z: 1.6, tx: x, ty: 0.32, tz: HZ }, fit: [1.5, 1.3], stand: heroSpot(x - 0.42, -1.88, 0.75) }; });
  add('warcamp', {
    name: 'the war camp', ease: true, first: 'camp', order: ['camp', 'heap0', 'heap1', 'heap2', 'heap3', 'mount'],
    label: function (s, d) { var m = /^heap(\d)/.exec(s), c = m && d && d.cats[+m[1]]; return c ? c.name + ' ' + c.pct + '%' : s === 'mount' ? 'The tether' : m ? 'No heap now' : 'The whole camp'; }, stand: heroSpot(0.2, -0.85, -Math.PI / 2 - 0.3), aisle: -0.3, drift: 0.045, spots: warSpots,
    look: { fog: 0x9aa5b0, near: 3.2, far: 17 },
    light: { hemi: [0xdce8f8, 0x4a4234, 0.85], key: [0xfff0dc, 1.05], rim: [0xc4d8f4, 0.95], torch: 0.1, sun: 0.8 },
    build: function* (K, P) {
      var T = K.T, x, R = K.rng(41), j;
      var mud = yield* stone(K, 'mud', MUD);
      K.sky({ top: 0x6d86a6, horizon: 0xc8ccd0 }); yield; K.skyline({ kind: 'hills', col: 0x77828e, seed: 33, r: 48, h: 9, layer: 2 }); yield; K.skyline({ kind: 'trees', col: 0x56605e, seed: 34, r: 40, h: 5.5, layer: 1 }); yield;
      K.ground({ mat: mud, x0: -26, x1: 28, z0: -22, z1: 8, step: 0.5, uv: { s: 1, r: 0.3 }, vary: 0.3, seed: 43, height: function (x, z) { return z < -4 ? (Math.sin(x * 0.7) + Math.cos(z * 0.9 + x * 0.3)) * 0.05 * Math.min(1, (-4 - z) / 2) : 0; } }); yield;
      K.grass({ x0: -9, x1: 11, z0: -7, z1: 0.9, n: Math.round(13000 * K.q.grass), h: [0.04, 0.12], tint: [1.25, 0.86, 0.7], sun: [0.3, 1, 0.4], sunCol: [0.9, 0.9, 0.8], dens: function (x, z) { return z < -3.6 ? 0.8 : z > -2.3 ? 0.05 : 0.3; } }); yield;
      K.decals({ kind: 'stain', n: 46, x0: -5, x1: 7, z0: -3, z1: 1.4, s: [0.6, 1.7], seed: 45 }); K.decals({ kind: 'litter', n: 30, x0: -5, x1: 7, z0: -3, z1: 1.2, s: [0.25, 0.6], seed: 46 }); yield;
      K.add(K.trees([[-8.2, -8.6, 0.62, 21], [-4.4, -9.6, 0.7, 25], [-0.9, -11, 0.66, 24], [2.9, -10.2, 0.72, 31], [6.4, -9, 0.64, 26], [9.6, -9.8, 0.7, 27]].map(function (t) { return { kind: 'oak', x: t[0], z: t[1], scale: t[2], seed: t[3] }; }), { tint: [1.05, 1.0, 0.72], bark: [0.78, 0.72, 0.66] }), { cast: false }); yield;
      K.mist({ y: 0.9, x0: -20, x1: 22, z0: -13, z1: -6.5, col: '200,208,216', opacity: 0.5, layers: 2 });
      K.mist({ y: 0.12, x0: -16, x1: 18, z0: -12, z1: -2.4, col: '214,222,230', opacity: 0.34, layers: 2 }); yield;
      for (j = 0; j < 11; j++) { P.prop('rl_palisade', { x: -9.4 + j * 1.86, z: -4.1 - 0.02 * Math.pow(j - 5.5, 2), rot: (j - 5.5) * -0.025 }); if (j % 2) yield; }
      P.prop('rl_tent', { x: -0.75, z: -3.0, rot: 0.12, contact: [1.7, 1.4] }); P.prop('rl_tent', { x: -3.9, z: -2.75, rot: 0.5, contact: [1.7, 1.4], scale: 0.92 }); P.prop('rl_tent', { x: 5.55, z: -2.7, rot: -0.5, contact: [1.7, 1.4], scale: 0.95 }); P.prop('rl_tent', { x: 1.75, z: -3.3, rot: -0.05, contact: [1.7, 1.4], scale: 0.86 });
      P.prop('rl_maptable', { x: -0.32, z: -1.22, rot: 0.1, contact: [0.85, 0.55] });
      P.prop('weapon_rack', { x: -1.68, z: -2.05, rot: 0.25, contact: true }); P.prop('armour_stand', { x: 4.3, z: -2.1, rot: -0.4, contact: true }); P.prop('salt_barrel', { x: 0.62, z: -2.25, contact: true }); K.prop('sacks', -1.35, -1.55, { rot: 1, seed: 8, scale: 0.7 }); yield;
      // the fires: bright in a campaign, low between two
      P.rlFires = [[0.3, -1.85], [4.2, -1.3], [-1.6, -0.95]].map(function (q, i) { var h = P.furn('brazier', { x: q[0], z: q[1], scale: 0.86, tint: [0.7, 0.66, 0.62], contact: [0.24, 0.24] }), f = P.flame(0, 0.42, 0, 1.0, h), g = P.glow(0, 0.5, 0.05, 0.75, 0xff9a40, 0.5, h); return { f: f, g: g, l: P.lamp(q[0], 0.62, q[1] + 0.12, 0xff9040, 1.5, 2.8, 0.22), h: h }; });
      // the poles both factions' colours go up on
      P.rlPoles = {};
    },
    sync: function* (P, d, was) {
      var T = P.T, mine = d.faction, foe = mine === 'hearth' ? 'thorn' : 'hearth';
      if (!P.rlUp) {
        P.rlUp = {};
        var pole = function (q) {
          var g = new T.Group(), p = new T.Mesh(new T.CylinderGeometry(0.018, 0.026, 2.02, 12), wood(P)); p.position.y = 1.01; var k = new T.Mesh(new T.ConeGeometry(0.03, 0.11, 10), brass(P)); k.position.y = 2.07; g.add(p, k); P.add(g, { x: q[1], z: q[2], contact: [0.12, 0.12] });
          P.rlUp[q[0]] = { h: banner(P, q[0], FAC[q[0]], { x: q[1], y: 1, z: q[2] + 0.058, w: q[3], h: q[4], wind: 0.05 }), y: null, bh: q[4], l: P.label('', { x: q[1], y: 2.2, z: q[2] }, 'sub') };
        };
        wood(P); yield; pole([mine, 1.34, -2.05, 0.5, 1.05]); yield; pole([foe, 2.2, -2.05, 0.42, 0.88]); yield;
      }
      // (as high as the faction's progress: bare at nothing, the top at the goal; past the goal it stays there)
      P.rlWant = {}; [mine, foe].forEach(function (f) { var u = P.rlUp[f], pr = d.active ? d.progress[f] : 0; P.rlWant[f] = u.bh + 0.06 + clamp(pr, 0, 1) * (1.93 - u.bh - 0.06); if (u.y == null) u.y = P.rlWant[f]; u.l.set(d.words[f]); });
      // the heaps: pieces of the category's goods, as many as the faction has of the goal (six at the goal, up to nine past it)
      var B = P.rlHeaps || (P.rlHeaps = []);
      for (var i = 0; i < 4; i++) {
        var c = d.active ? d.cats[i] : null, q = B[i]; if (q && (!c || q.id !== c.id)) { q.list.forEach(P.take); q.l.remove(); P.take(q.mat); B[i] = q = null; }
        if (!c) continue;
        if (!q) { var mt = new T.Mesh(P.S.rbox(0.8, 0.035, 0.6, 0.01).clone(), wood(P)); q = B[i] = { id: c.id, list: [], mat: P.add(mt, { x: HX[i], y: 0.017, z: HZ, contact: [0.84, 0.64] }), l: P.label('', { x: HX[i], y: i % 2 ? -0.19 : -0.03, z: HZ + 0.44 }, 'sub') }; }
        q.l.set(c.name + ' ' + c.pct + '%'); var n = c.pct <= 0 ? 0 : clamp(Math.ceil(c.pct / 100 * 6), 1, 9), nm = GOODS[c.kind];
        while (q.list.length > n) P.take(q.list.pop());
        while (q.list.length < n) { var a = PILE[q.list.length], z = STACK[nm] || 0.3; q.list.push(P.prop(nm, { x: HX[i] + a[0], y: 0.035 + a[2] * z * 0.8, z: HZ + a[1], rot: a[3], scale: 0.8, glint: !!was })); } yield;
      }
      // the faction's mount, tethered, once a campaign was won for it
      var own = d.mounts.indexOf(mine) >= 0; if (own && !P.rlMount) { P.rlMount = P.prop(mine === 'hearth' ? 'rl_destrier' : 'rl_strider', { x: -2.35, z: -1.45, rot: mine === 'hearth' ? -0.75 : -0.75, contact: [1.1, 0.45], glint: !!was }); if (mine === 'hearth') { [[0.47, 0.14], [0.47, 0.6], [-0.47, 0.14], [-0.47, 0.6]].forEach(function (g) { P.glow(g[0] * M, 1.0 * M, g[1] * M, 0.3, 0xffa440, 0.55, P.rlMount); }); P.lamp(-2.2, 0.5, -1.05, 0xffa850, 0.8, 1.8, 0.05); }   // (its four lanterns are lit)
        P.rlMountL = P.label(d.mountName, { x: -2.35, y: mine === 'hearth' ? 1.24 : 1.3, z: -1.4 });
        var post = new T.Group(), a1 = new T.Mesh(P.S.rbox(0.06, 0.56, 0.06, 0.012).clone(), wood(P)); a1.position.y = 0.28; post.add(a1); var a2 = a1.clone(); a2.position.x = 0.62; post.add(a2); var a3 = new T.Mesh(P.S.rbox(0.8, 0.05, 0.05, 0.012).clone(), wood(P)); a3.position.set(0.31, 0.47, 0); post.add(a3); P.add(fuse(T, post), { x: -3.35, z: -1.0, rot: 0.5, contact: [0.8, 0.12] }); }
      (P.rlFires || []).forEach(function (f) { f.l.k = f.l.base * (d.active ? 1 : 0.35); f.f.visible = d.active; f.g.material.opacity = d.active ? 0.5 : 0.24; });
      yield* people(P, d.mate ? [d.mate] : [], [{ x: -0.92, z: -0.95, yaw: Math.PI / 2 + 0.35 }], false, null);
    },
    update: function (P, dt) {
      folkFrame(P); var U = P.rlWant ? P.rlUp : {}; for (var f in U) { var u = U[f]; if (u.y == null) continue; u.y += (P.rlWant[f] - u.y) * (1 - Math.exp(-dt * 1.6)); u.h.position.y = u.y; u.l.el.style.opacity = P.focus === 'camp' ? 1 : 0; }
      (P.rlHeaps || []).forEach(function (q, i) { if (q) q.l.el.style.opacity = P.focus === 'camp' && window.innerWidth > 820 || P.focus === 'heap' + i ? 1 : 0; });   // (a phone has no room for four at once)
      if (P.rlMountL) P.rlMountL.el.style.opacity = P.focus === 'mount' ? 1 : 0; if (P.focus !== 'camp' && P.rlFolk && P.rlFolk[0]) P.rlFolk[0].l.el.style.opacity = 0;   // (named in the whole camp only)
    },
    info: function (P) { var U = P.rlUp || {}, b = {}; for (var f in U) b[f] = +U[f].h.position.y.toFixed(2); return { heaps: (P.rlHeaps || []).map(function (q) { return q ? { id: q.id, n: q.list.length } : null; }), banners: b, want: P.rlWant || null, mount: !!P.rlMount, mate: P.rlFolk && P.rlFolk[0] ? P.rlFolk[0].o.name : null }; }
  });
  // where the pieces of a heap go [x, z, layer, turn], and how high a layer is for each kind of goods
  var PILE = [[-0.2, 0.08, 0, 0.1], [0.2, 0.1, 0, -0.12], [0, -0.16, 0, 0.05], [-0.1, 0.04, 1, -0.2], [0.17, 0.0, 1, 0.25], [0.02, 0.02, 2, 0.1], [-0.34, -0.2, 0, 0.3], [0.35, -0.2, 0, -0.3], [-0.24, -0.12, 1, 0.1]];
  var STACK = { rl_goods_bars: 0.215, rl_goods_ore: 0.285, rl_goods_wood: 0.245, rl_goods_hides: 0.285, rl_goods_cloth: 0.285, rl_goods_food: 0.26, rl_goods_herbs: 0.27, rl_goods_potions: 0.25 };

  // ================================================================== the hall of the realm
  var PX = [0, -1.02, 1.02], PH = [0.58, 0.36, 0.24], PZ = -1.15, FX = 4.7, TX = -7.4, LX = -3.75, WZ = -2.3;
  add('hall', {
    name: 'the hall of the realm', ease: true, reach: 6.6, first: 'plinths', stand: heroSpot(1.85, -0.45, -Math.PI / 2 - 0.35), aisle: 0, drift: 0.04,
    look: { fog: 0x181a22, near: 4.5, far: 18 },
    light: { hemi: [0xc0ccea, 0x2a241e, 0.4], key: [0xffe8c8, 0.7], rim: [0xa8c0f0, 1.0], torch: 0.1, sun: 0.5 },
    spots: {
      plinths: { cam: { x: 0.1, y: 0.95, z: 3.2, tx: 0.05, ty: 0.86, tz: -1.1 }, fit: [3.0, 1.95] },
      firsts: { cam: { x: FX + 0.1, y: 1.0, z: 2.0, tx: FX, ty: 0.98, tz: WZ }, fit: [2.5, 1.5], stand: heroSpot(FX + 1.18, -1.15, -Math.PI / 2 - 0.5) },
      lectern: { cam: { x: LX + 0.35, y: 1.05, z: 1.4, tx: LX + 0.05, ty: 0.6, tz: -1.2 }, fit: [1.7, 1.25], stand: heroSpot(LX + 0.55, -1.0, -Math.PI / 2 - 0.25) },
      finds: { cam: { x: TX + 0.1, y: 1.0, z: 2.0, tx: TX, ty: 0.97, tz: WZ }, fit: [3.0, 1.6], stand: heroSpot(TX + 1.5, -1.0, -Math.PI / 2 - 0.45) }
    },
    build: function* (K, P) {
      var T = K.T, x, i, H = 4.6; indoors(K);
      var wall = yield* stone(K, 'lime', LIME), trim = yield* stone(K, 'smooth', SMOOTH), flo = yield* stone(K, 'slab', SLAB);
      K.sky({ top: 0x7088b8, horizon: 0xc8d4e8 });
      K.ground({ mat: flo, x0: -16, x1: 14, z0: WZ, z1: 7, step: 0.5, uv: { s: 1 }, vary: 0.2, seed: 51, ao: function (x, z) { return 0.55 + 0.45 * Math.min(1, (z - WZ) / 0.9); } }); yield;
      var AO = function (u, y) { return 0.62 + 0.38 * Math.min(1, y / 0.6); };
      // the back wall: plain stone where shields and finds hang, tall windows between (their glass bright with the day)
      var glass = canvas(192, 512), q = glass.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#e6eefc'); gr.addColorStop(1, '#a8bcd8'); q.fillStyle = gr; q.fillRect(0, 0, 192, 512); blotches(q, 192, 512, 40, 0.13, 8); q.strokeStyle = '#2a2c32'; q.lineWidth = 3.4;
      for (var a = -520; a < 220; a += 32) { q.beginPath(); q.moveTo(a, 0); q.lineTo(a + 512 * 0.6, 512); q.moveTo(a + 512 * 0.6, 0); q.lineTo(a, 512); q.stroke(); } q.lineWidth = 9; q.beginPath(); q.moveTo(96, 0); q.lineTo(96, 512); q.stroke();
      var gm = new T.MeshBasicMaterial({ map: texOf(T, glass), fog: false }); K.upload(gm.map); yield;
      var bc = canvas(64, 256), bx = bc.getContext('2d'), bi = bx.createImageData(64, 256); for (i = 0; i < 64 * 256; i++) { var bu = Math.abs((i % 64) / 31.5 - 1), bv = (i >> 6) / 255; bi.data[i * 4] = bi.data[i * 4 + 1] = bi.data[i * 4 + 2] = 255; bi.data[i * 4 + 3] = 255 * Math.pow(1 - bu, 1.3) * Math.min(1, bv * 6) * Math.pow(1 - bv, 1.2); } bx.putImageData(bi, 0, 0);
      var beamM = new T.MeshBasicMaterial({ map: texOf(T, bc), color: 0xc8d8f8, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false, fog: false });
      var WIN = [-10.6, -5.0, -2.5, -0.98, 0.98, 2.7, 7.0, 9.0];
      var cuts = [-16]; WIN.forEach(function (w) { cuts.push(w - 0.45, w + 0.45); }); cuts.push(14);
      K.wall({ mat: wall, x0: -16, x1: 14, z: WZ, h: 1.05, ao: AO });
      for (i = 0; i < cuts.length - 1; i += 2) K.wall({ mat: wall, x0: cuts[i], x1: cuts[i + 1], z: WZ, y0: 1.05, h: H - 1.05, ao: function (u, y) { return AO(0, y + 1.05); } }); yield;
      for (i = 0; i < WIN.length; i++) {
        K.archWall({ mat: wall, x0: WIN[i] - 0.45, x1: WIN[i] + 0.45, z: WZ, y0: 1.05, h: H - 1.05, cx: WIN[i], w: 0.52, ah: 2.1, depth: 0.3, open: true, inAo: function (u) { return 0.75 + 0.25 * (1 - u); }, ao: function (u, y) { return AO(0, y + 1.05); }, side: trim });
        K.add(new T.Mesh(new T.PlaneGeometry(0.6, 2.2), gm), { at: [WIN[i], 2.12, WZ - 0.2], receive: false });
        K.block(trim, WIN[i] - 0.36, 0.98, WZ, WIN[i] + 0.36, 1.05, WZ + 0.09, function () { return 1; }); yield;
        if (Math.abs(WIN[i]) < 1 || WIN[i] === -5) { var sh = new T.Mesh(new T.PlaneGeometry(0.5, 2.7), beamM); sh.rotation.z = 0.16; sh.renderOrder = 3; K.add(sh, { at: [WIN[i] + 0.2, 1.4, WZ + 0.7], receive: false }); }   // (one sheet of light a window: crossed ones cost a tenth of a frame)
      }
      K.block(trim, -16, 0, WZ, 14, 0.12, WZ + 0.07, function () { return 0.85; }); K.block(trim, -16, 0.12, WZ, 14, 0.17, WZ + 0.045, function () { return 0.9; }); yield;
      // columns along it, and the ribs that spring from them
      [-13, -9.35, -5.75, -3.25, -1.75, 1.75, 3.35, 6.1, 8, 10].forEach(function (cx, k) { if (cx === -3.25 || cx === -5.75) return; pillar(K, trim, cx, WZ + 0.22, H, 0.135); }); yield;
      K.roof({ mat: trim, x0: -16, x1: 14, z0: WZ, z1: 7, step: 0.6, uv: 0.5, y: function () { return H; }, ao: function () { return 0.4; } }); yield;
      // the long carpet up to the plinths, its edge woven
      var cp = canvas(256, 512), cx2 = cp.getContext('2d'); cx2.fillStyle = '#4a1816'; cx2.fillRect(0, 0, 256, 512); blotches(cx2, 256, 512, 30, 0.14, 11); cx2.strokeStyle = '#8a6a34'; cx2.lineWidth = 9; cx2.beginPath(); cx2.moveTo(20, 0); cx2.lineTo(20, 512); cx2.moveTo(236, 0); cx2.lineTo(236, 512); cx2.stroke(); cx2.lineWidth = 2.5; cx2.beginPath(); cx2.moveTo(34, 0); cx2.lineTo(34, 512); cx2.moveTo(222, 0); cx2.lineTo(222, 512); cx2.stroke(); grain(cx2, 256, 512, 20, true, 4);
      var ct = texOf(T, cp); ct.wrapT = T.RepeatWrapping; ct.repeat.y = 4; K.upload(ct); var cm = new T.MeshStandardMaterial({ map: ct, roughness: 1 });
      K.add(new T.Mesh(new T.PlaneGeometry(1.15, 7).rotateX(-Math.PI / 2), cm), { at: [0, 0.012, 2.95] }); yield;
      // the three plinths: a stepped foot, a die with a sunk panel, a moulded cap
      PX.forEach(function (x, i) {
        var h = PH[i], w = 0.27, B = function (a, y0, y1, k) { K.add(new T.Mesh(rb(K, a * 2, y1 - y0, a * 2), trim), { at: [x, (y0 + y1) / 2, PZ], cast: true, merge: true }); };
        B(w + 0.075, 0, 0.05); B(w + 0.04, 0.05, 0.09); B(w, 0.09, h - 0.07); B(w + 0.025, h - 0.07, h - 0.045); B(w + 0.055, h - 0.045, h);
        P.contact(x, PZ, 0.72, 0.72, 1);
      }); yield;
      K.motes({ n: 110, x0: -9, x1: 7, z0: -2.1, z1: 1, y0: 0.4, y1: 3, col: 0xe8eeff, size: 0.011 });
      // the lectern with its candles, the hangings of both factions
      P.prop('rl_lectern', { x: LX, z: -1.25, rot: 0.25, contact: [0.4, 0.4] });
      [[-0.42, -1.5], [0.36, -1.6]].forEach(function (c, i) { var st = new T.Group(), p = new T.Mesh(new T.LatheGeometry([[0.1, 0], [0.09, 0.02], [0.03, 0.05], [0.014, 0.1], [0.014, 0.36], [0.028, 0.38], [0.014, 0.4], [0.014, 0.66], [0.05, 0.7], [0.052, 0.712], [0, 0.712]].map(function (v) { return new T.Vector2(v[0], v[1]); }), 22), iron(P)); st.add(p); P.add(st, { x: LX + c[0], z: c[1], contact: [0.2, 0.2] }); candle(P, LX + c[0], 0.712, c[1], 0.027, 0.15); P.lamp(LX + c[0], 1.02, c[1] + 0.15, 0xffb468, 0.9, 2.2, 0.08); });
      banner(P, 'hearth', FAC.hearth, { x: 0, y: 2.05, z: WZ + 0.05, w: 0.62, h: 1.25, wind: 0.01 }); yield; banner(P, 'thorn', FAC.thorn, { x: LX - 0.05, y: 1.95, z: WZ + 0.05, w: 0.55, h: 1.1, wind: 0.01 });
      P.lamp(0.2, 2.0, 0.35, 0xfff0d8, 2.4, 4.2, 0); P.lamp(FX, 1.7, -1.2, 0xffe0b0, 1.9, 3.2, 0); P.lamp(TX, 1.7, -1.2, 0xffe0b0, 1.5, 3.4, 0);
    },
    sync: function* (P, d, was) {
      var T = P.T, i;
      // (the hero stands on a plinth when among the three, not beside it as well)
      P.def.spots.plinths.stand = d.top.some(function (o) { return o.you; }) ? null : undefined;
      yield* people(P, d.top, [0, 1, 2].map(function (i) { return { x: PX[i], y: PH[i], z: PZ, yaw: [0.12, 0.42, -0.3][i], cls: 'sub' }; }), false, null);
      // each plinth's brass plate: the place, the name, the value on the shown board
      var N = P.rlPlates || (P.rlPlates = []); for (i = 0; i < 3; i++) { var o = d.top[i], k = o ? o.rank + o.name + o.value + d.board : ''; if (N[i] && N[i].k === k) continue; if (N[i]) P.take(N[i].h); N[i] = null; if (o) N[i] = { k: k, h: P.add(plate(P, 0.42, 0.13, ['' + o.rank + '  ' + o.name, d.boardName + ': ' + o.value]), { x: PX[i], y: PH[i] / 2 + 0.012, z: PZ + 0.274, cast: false }) }; yield; }
      // the realm firsts: a shield each, bare wood until someone holds it, then in the holder's colours with its sign
      var S = P.rlShields || (P.rlShields = []);
      var shield = function (f, i) {
        var k = f.holder + '|' + f.faction + '|' + f.you, q = S[i], row = i < 5 ? 0 : 1, x = FX + (row ? (i - 6.5) : (i - 2)) * 0.46, y = row ? 0.62 : 1.24; if (q && q.k === k) return;
        if (q) { P.take(q.p); if (q.sig) P.take(q.sig); }
        q = S[i] = { k: k, id: f.id, on: !!f.holder, h: q ? q.h : P.prop('rl_shield', { x: x, y: y - 0.02, z: WZ + 0.015, scale: 0.92, onReady: function (o) { S[i].art = o; bare(P, S[i]); if (S[i].on) paint(P, S[i], f); } }), art: q ? q.art : null };
        if (q.art) bare(P, q); if (q.art && q.on) paint(P, q, f);
        q.p = P.add(plate(P, 0.42, 0.1, [f.name, f.holder ? f.holder : 'unclaimed'], !f.holder), { x: x, y: y - 0.085, z: WZ + 0.022, cast: false });
        if (was && q.on) { P.burst(x, y + 0.2, WZ + 0.2, 0xffd890, 40, 0.7); }
      };
      for (i = 0; i < d.firsts.length; i++) { shield(d.firsts[i], i); yield; }
      // the wall of finds: the newest trophies as painted pictures of the beasts they came from; empty frames for the rest
      var W = P.rlFinds || (P.rlFinds = []);
      for (i = 0; i < 10; i++) {
        var F = d.finds[i] || null, k2 = F ? F.key : '', w = W[i], x2 = TX + (i % 5 - 2) * 0.6, y2 = i < 5 ? 1.25 : 0.65; if (w && w.k === k2) continue; if (w) P.take(w.h);
        W[i] = w = { k: k2, h: null }; frame(P, w, F, x2, y2); yield;
      }
      if (!P.rlCount) P.rlCount = P.label('', { x: TX, y: 1.6, z: WZ + 0.05 }); P.rlCount.set(d.foundText);
    },
    update: function (P) {
      folkFrame(P); if (P.rlCount) P.rlCount.el.style.opacity = P.focus === 'finds' ? 1 : 0; var F = P.rlFolk || {}; for (var i in F) { F[i].H.show = Math.abs(P.cam ? P.cam.tx : 0) < 4.4; if (P.focus !== 'plinths') F[i].l.el.style.opacity = 0; }   // (out of sight at the far walls: not drawn)
      // (the pictures one at a time, only while the wall is looked at: each is a beast's own kit)
      if (P.focus === 'finds' && !P.rlBusy) { var w = (P.rlFinds || []).filter(function (q) { return q.want; })[0]; if (w) { P.rlBusy = true; var W = w.want; w.want = null; Promise.resolve(P.D3.portrait(W.entry, [240, 260], { background: null })).then(function (c) { P.rlBusy = false; if (P.dead || !c || w.h.userData.taken) return; W.done(c); }, function () { P.rlBusy = false; }); } }
    },
    info: function (P) { var F = P.rlFolk || {}; return { top: Object.keys(F).map(function (i) { return { name: F[i].o.name, cls: F[i].o.cls, people: F[i].o.people, body: F[i].H.f.bodyKey || 'dc3d', ready: F[i].H.ready }; }), shields: (P.rlShields || []).filter(function (s) { return s.on; }).length, finds: (P.rlFinds || []).filter(function (w) { return w.k; }).length, pictures: (P.rlFinds || []).filter(function (w) { return w.drawn; }).length }; }
  });
  function rb(K, w, h, d) { var g = K.S.rbox(w, h, d, 0.012).clone(), U = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal; for (var i = 0; i < U.count; i++) U.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i)); return g; }
  // a fluted column on a moulded foot, a moulded capital under the roof
  function pillar(K, mat, x, z, h, r) {
    var T = K.T, y0 = 0.24, y1 = h - 0.2, g = new T.CylinderGeometry(r * 0.94, r, y1 - y0, 96, 14, true), p = g.attributes.position, U = g.attributes.uv, i;
    for (i = 0; i < p.count; i++) { var a = Math.atan2(p.getZ(i), p.getX(i)), v = (p.getY(i) + (y1 - y0) / 2) / (y1 - y0), e = Math.min(1, Math.min(v, 1 - v) * 22), k = 1 - 0.075 * e * Math.pow(Math.abs(Math.sin(a * 8)), 0.7); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); U.setXY(i, a / 6.283 * 1.1, v * (y1 - y0)); }
    g.computeVertexNormals(); var sh = function (geo, y) { var q = geo.attributes.position, c = new Float32Array(q.count * 3); for (var i = 0; i < q.count; i++) { var v = 0.55 + 0.45 * Math.min(1, (q.getY(i) + y) / 0.7); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; } geo.setAttribute('color', new T.BufferAttribute(c, 3)); return geo; };
    K.add(new T.Mesh(sh(g, (y0 + y1) / 2), mat), { at: [x, (y0 + y1) / 2, z], cast: true, merge: true });
    var ring = function (L, y) { var q = new T.LatheGeometry(L.map(function (v) { return new T.Vector2(v[0] * r, v[1]); }), 48); K.add(new T.Mesh(sh(q, y), mat), { at: [x, y, z], cast: true, merge: true }); };
    ring([[1.42, 0], [1.46, 0.02], [1.46, 0.045], [1.38, 0.065], [1.2, 0.075], [1.16, 0.095], [1.26, 0.115], [1.28, 0.135], [1.2, 0.15], [1.04, 0.158], [0.98, 0.17]], 0.09);
    ring([[0.92, 0], [1.05, 0.012], [1.05, 0.03], [0.97, 0.045], [1.08, 0.09], [1.32, 0.13], [1.4, 0.15], [1.4, 0.17]], y1 - 0.01);
    [[0, 0.09, 1.52], [h - 0.045, h, 1.5]].forEach(function (b) { var w = r * b[2] * 2; K.add(new T.Mesh(sh(rb(K, w, b[1] - b[0], w), b[0]), mat), { at: [x, (b[0] + b[1]) / 2, z], cast: true, merge: true }); });
  }
  // an engraved brass plate of two lines
  function plate(P, w, h, t, dull) {
    var g = new P.T.Group(), c = card(P, w, h, 640, function (x, W, H) {
      var gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, dull ? '#4c463c' : '#8a6c38'); gr.addColorStop(0.5, dull ? '#5a5346' : '#a98848'); gr.addColorStop(1, dull ? '#443e34' : '#7a5e2e'); x.fillStyle = gr; x.fillRect(0, 0, W, H); blotches(x, W, H, 20, 0.12, 5); x.strokeStyle = 'rgba(20,12,4,0.6)'; x.lineWidth = 5; x.strokeRect(9, 9, W - 18, H - 18);
      x.textAlign = 'center'; x.fillStyle = dull ? '#1c1812' : '#1e1204'; x.fillText(fitText(x, t[0], W - 50, Math.round(H * 0.36), 22, 'bold '), W / 2, H * 0.46); x.fillText(fitText(x, t[1], W - 60, Math.round(H * 0.28), 20), W / 2, H * 0.82);
    }, { rough: 0.5, metal: 0.35 });
    c.position.z = 0.006; g.add(c); return g;
  }
  // a shield nobody holds: dark bare wood; a claimed one's own pale ground under its paint
  function bare(P, q) {
    q.art.traverse(function (m) { if (!m.isMesh) return; var o = m.userData.rlMat || (m.userData.rlMat = m.material); if (q.on) { m.material = o; return; } if (!P.rlBare) { P.rlBare = o.clone(); P.rlBare.color.setRGB(0.085, 0.052, 0.032); P.rlBare.roughness = 1; } m.material = P.rlBare; });
  }
  // the holder's colours and the title's sign painted on a shield's own face: its shape again, the paint laid straight on from the front
  function paint(P, q, f) {
    var T = P.T, C = FAC[f.faction] || GUILD, src = null; q.art.traverse(function (m) { if (m.isMesh && !src) src = m; }); if (!src) return; if (q.sig) P.take(q.sig);
    var g0 = src.geometry, g = P.rlShieldGeo; if (!g) { g = P.rlShieldGeo = new T.BufferGeometry(); g.setAttribute('position', g0.attributes.position.clone()); g.setAttribute('normal', g0.attributes.normal.clone()); g0.computeBoundingBox(); var b = g0.boundingBox, uv = new Float32Array(g0.attributes.position.count * 2), p = g0.attributes.position; for (var i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - b.min.x) / (b.max.x - b.min.x); uv[i * 2 + 1] = (p.getY(i) - b.min.y) / (b.max.y - b.min.y); } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); var ix = g0.index.array, n = g0.attributes.normal, keep = []; for (i = 0; i < ix.length; i += 3) if (n.getZ(ix[i]) > 0.35 && n.getZ(ix[i + 1]) > 0.35 && n.getZ(ix[i + 2]) > 0.35) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(keep); }
    var c = canvas(320, 400), x = c.getContext('2d'), sh = function (k) { x.beginPath(); var W = 160 * k, t = 200 - 178 * k; x.moveTo(160 - W, t); x.lineTo(160 + W, t); x.bezierCurveTo(160 + W, 200 + 60 * k, 160 + W * 0.75, 200 + 130 * k, 160, 200 + 190 * k); x.bezierCurveTo(160 - W * 0.75, 200 + 130 * k, 160 - W, 200 + 60 * k, 160 - W, t); x.closePath(); };
    x.save(); sh(0.85); x.clip(); x.fillStyle = css(C.field, 1.7); x.fillRect(0, 0, 320, 400); x.fillStyle = css(C.edge); x.fillRect(0, 0, 320, 78); blotches(x, 320, 400, 26, 0.16, hash(f.id)); x.lineWidth = 14; x.strokeStyle = css(C.edge); sh(0.83); x.stroke(); sign(x, f.id, 160, 200, 78, css(C.sign, 1.2), 0.12); x.restore();
    // (chips and scratches down to the wood)
    x.globalCompositeOperation = 'destination-out'; var R = rng(hash(f.id)); for (i = 0; i < 26; i++) { x.globalAlpha = 0.35 + R() * 0.5; x.beginPath(); x.ellipse(R() * 320, R() * 400, 1 + R() * 9, 0.6 + R() * 1.6, R() * 3, 0, 7); x.fill(); }
    var m = new T.Mesh(g, new T.MeshStandardMaterial({ map: texOf(T, c), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })), w = new T.Group(); w.add(m); w.scale.setScalar(M);
    q.sig = P.add(w, { into: q.h });
  }
  function entryOf(P, F) { var L = F.roster && P.D3.ROSTERS && P.D3.ROSTERS[F.roster] || []; for (var i = 0; i < L.length; i++) if (L[i].nm === F.nm) return L[i]; return F.nm; }
  // a carved frame with the painted picture of the beast a trophy was taken from (or bare canvas: not found yet)
  function frame(P, w, F, x, y) {
    var T = P.T, g = new T.Group(), W = 0.36, H = 0.39, cv = canvas(256, 278), c = cv.getContext('2d'), tx = texOf(T, cv);
    var back = function () { var gr = c.createRadialGradient(128, 120, 20, 128, 140, 210); gr.addColorStop(0, F ? '#7a6a4c' : '#2c2822'); gr.addColorStop(1, F ? '#2a2016' : '#17140f'); c.fillStyle = gr; c.fillRect(0, 0, 256, 278); blotches(c, 256, 278, 20, 0.12, 9); };
    back(); grain(c, 256, 278, 12, true, 4);
    var pic = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: tx, roughness: 0.7 })); pic.position.z = 0.014; g.add(pic);
    var fm = F ? brass(P) : wood(P), fr = P.S.rbox; [[0, H / 2 + 0.018, W + 0.08, 0.044], [0, -H / 2 - 0.018, W + 0.08, 0.044], [W / 2 + 0.018, 0, 0.044, H], [-W / 2 - 0.018, 0, 0.044, H]].forEach(function (b) { [[b[2], b[3], 0.03, 0.012], [Math.max(0.018, b[2] - 0.022), Math.max(0.018, b[3] - 0.022), 0.044, 0.018]].forEach(function (d) { var m = new T.Mesh(fr(d[0], d[1], d[2], 0.006).clone(), fm); m.position.set(b[0], b[1], d[3]); g.add(m); }); });
    var pl = plate(P, 0.34, 0.075, F ? [F.name, F.zone] : ['not found yet', ''], !F); pl.position.set(0, -H / 2 - 0.082, 0.01); g.add(pl);
    w.h = P.add(fuse(T, g), { x: x, y: y, z: WZ + 0.006 });
    if (F && F.nm) w.want = { entry: entryOf(P, F), done: function (img) { back(); var k = Math.max(256 / img.width, 278 / img.height) * 1.35; c.drawImage(img, 128 - img.width * k / 2, 146 - img.height * k * 0.44, img.width * k, img.height * k); c.fillStyle = 'rgba(60,40,16,0.16)'; c.fillRect(0, 0, 256, 278); grain(c, 256, 278, 14, true, 4); tx.needsUpdate = true; w.drawn = true; } };
  }
})();
