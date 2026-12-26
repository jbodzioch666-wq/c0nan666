/* ==========================================================================
 * DEPTHCRAWL AFK - octopus3d.js  (the octopus kin's own skin and arms; THREE, no rules)
 * ==========================================================================
 * One global: AFKOctopus. Every foe whose DC3D kit is 'octopus' (the giant octopus, the Kraken, the Thing Below, the drowned god's herald) wears one skinned mesh of
 * its own over DC3D's rig: sac, head, eyes, web and eight arms in one closed skin (art/octopus.js, made by tools/afk-octopus/). DC3D's shapes are switched off and its
 * figure stands in when the file does not come.
 *   want()               the shown zone has one of them: the file is fetched, its pictures and shader made ready while nobody waits for them
 *   is(h) -> bool        a DC3D handle of the kit; look(name) -> its line in LOOKS
 *   frame(dt, V)         once a frame, V { R, cam, scene, busy }: one step of making it ready
 *   state                0 nothing asked, 1 on its way, 2 ready, -1 no file
 *   wear(fig) / off(fig) puts the skin on a figure (its rig's arms, armSet and pose are replaced; foe_odd3d.js's `tentacle` moves them as before) / takes it off before DC3D frees the figure
 *   info(fig)            { look, tris, arms, bones } | null
 * The rig as foe_odd3d.js sees it: r.arms (eight, `a` the way out), r.octo.arm(...) the shape of one arm for a frame, r.armSet(r, A, P, Fr) lays the arm's 24 bones on
 * the 41 points; r.pose with nobody else moving it (portraits, AFKFoe.off) and dead: the arms go slack where they were.
 * A look: pal [dark, middle, pale] (null: the skin as painted), tone (how light it is as a whole), iris [r, g, b, how much of its gold is taken out], eye (its own light), scar, glow [colour, strength], rough, parts (barn, crest), sac [x, y, z] the sac's size, lean (radians, back).
 * ========================================================================== */
(function () {
  'use strict';
  var N = 41, PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, D2R = PI / 180, HERO = 0.14;
  var LOOKS = {
    giant: { pal: null, tone: 0.72, iris: [1.05, 0.95, 0.8, 0], eye: 0.10, scar: 0, glow: null, rough: 0, sac: [1, 1, 1], lean: 0 },
    kraken: { pal: ['#030308', '#1a182b', '#57546c'], iris: [1.15, 1.2, 1.1, 0.8], eye: 0.5, tone: 0.72, scar: 1, glow: null, rough: 0.05, parts: ['barn'], sac: [1.10, 1.02, 1.16], lean: 0.10 },
    horror: { pal: ['#030105', '#1d0a27', '#573a60'], iris: [0.85, 1.25, 0.55, 0.2], eye: 0.6, tone: 0.62, scar: 0.25, glow: ['#4dffa0', 0.8], rough: -0.06, sac: [0.94, 1.12, 0.96], lean: -0.12 },
    herald: { pal: ['#010406', '#07252c', '#4a6e6c'], iris: [1.25, 1.10, 0.55, 0], eye: 0.7, tone: 0.8, scar: 0, glow: ['#54e0d0', 0.55], rough: -0.03, parts: ['crest'], sac: [0.92, 1.16, 0.96], lean: -0.10 }
  };
  function look(name) { return /kraken/i.test(name) ? 'kraken' : /herald/i.test(name) ? 'herald' : /thing|horror/i.test(name) ? 'horror' : 'giant'; }
  function is(h) { var r = h && h.e && h.e.rig; return !!(r && r.tentacled && r.head && r.arms && r.arms.length && r.arms[0].kb && h.kit === 'octopus'); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function hash(i, k) { var x = sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }
  function knot(T, u) { var x = clamp(u, 0, 1) * (T.length - 1), i = min(T.length - 2, Math.floor(x)); x -= i; return lerp(T[i], T[i + 1], x * x * (3 - 2 * x)); }

  // ============================================================ the file
  var A = { st: 0, d: null, geo: {}, tex: null, it: null, want: false, t0: 0, warm: null, pics: null, wait: null, ms: 0, top: 0 };
  function b64(s, C) { var u; if (Uint8Array.fromBase64) u = Uint8Array.fromBase64(s); else { var b = atob(s), n = b.length; u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = b.charCodeAt(i); } return C === Uint8Array ? u : new C(u.buffer, u.byteOffset, u.byteLength / C.BYTES_PER_ELEMENT); }
  function want() {
    if (A.st) return; A.st = 1; A.t0 = performance.now(); var s = document.createElement('script'); s.src = 'art/octopus.js';
    s.onload = function () { s.remove(); A.d = window.AFKArt && window.AFKArt.octopus; if (!A.d) { A.st = -1; return; } A.it = make(); };
    s.onerror = function () { s.remove(); A.st = -1; console.warn('octopus: no art/octopus.js, DC3D\'s own figure stands in'); };
    document.head.appendChild(s);
  }
  function* make() {
    var T = window.THREE, d = A.d, q = b64(d.p, Uint16Array), pos = new Float32Array(q.length), b = d.box, i, k; for (i = 0; i < q.length; i++) { k = i % 3; pos[i] = b[k] + (b[k + 3] - b[k]) * q[i] / 65535; } yield;
    A.at = { position: new T.BufferAttribute(pos, 3), normal: new T.BufferAttribute(b64(d.n, Int8Array), 3, true), uv: new T.BufferAttribute(b64(d.uv, Uint16Array), 2, true), aK: new T.BufferAttribute(b64(d.k, Uint8Array), 3, true), skinIndex: new T.BufferAttribute(b64(d.si, Uint8Array), 4), skinWeight: new T.BufferAttribute(b64(d.sw, Uint8Array), 4, true) }; yield;
    A.ix = b64(d.i, Uint16Array); yield; A.tex = {}; var left = 0;
    for (k in d.tex) { var im = new Image(), t = A.tex[k] = new T.Texture(im); t.anisotropy = 8; t.colorSpace = k === 'col' ? T.SRGBColorSpace : T.NoColorSpace; left++; im.onload = (function (t) { return function () { t.needsUpdate = true; left--; }; })(t); im.onerror = function () { left = -99; }; im.src = d.tex[k]; }
    while (left > 0) yield 'wait'; if (left < 0) throw new Error('its pictures do not decode'); d.p = d.n = d.uv = d.k = d.si = d.sw = d.i = null; d.tex = null;
  }
  function geometry(L) {
    var T = window.THREE, d = A.d, key = (L.parts || []).join('+'), g = A.geo[key]; if (g) return g;
    var R = [[0, d.main]].concat((L.parts || []).map(function (p) { return d.parts[p]; })), n = 0, o = 0; R.forEach(function (r) { n += r[1]; }); var ix = new Uint16Array(n); R.forEach(function (r) { ix.set(A.ix.subarray(r[0], r[0] + r[1]), o); o += r[1]; });
    g = A.geo[key] = new T.BufferGeometry(); for (var k in A.at) g.setAttribute(k, A.at[k]); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1.2); g.boundingBox = new T.Box3(new T.Vector3(-1, -0.2, -1), new T.Vector3(1, 0.5, 1)); g.userData.keep = true; return g;
  }
  // ============================================================ its skin
  function material(L) {
    var T = window.THREE, m = new T.MeshStandardMaterial({ map: A.tex.col, normalMap: A.tex.nrm, roughness: 1, metalness: 0, name: 'afkOctopus' }), c = function (h) { return new T.Color(h); }, P = L.pal || ['#000', '#000', '#000'], G = L.glow;
    m.normalScale.set(0.85, 0.85); m.emissive.setScalar(0);
    var U = m.userData.u = { oMR: { value: A.tex.mr }, oDark: { value: c(P[0]) }, oMid: { value: c(P[1]) }, oPale: { value: c(P[2]) }, oPal: { value: L.pal ? 1 : 0 }, oIris: { value: new T.Vector4().fromArray(L.iris) }, oS: { value: new T.Vector4(L.scar, L.rough, L.eye, G ? G[1] : 0) }, oGlow: { value: c(G ? G[0] : '#000') }, oT: { value: 0 }, oTone: { value: L.tone || 1 } };
    m.onBeforeCompile = function (sh) {
      for (var k in U) sh.uniforms[k] = U[k];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aK; varying vec3 vK; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vK = aK; vO = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vO; uniform sampler2D oMR; uniform vec3 oDark, oMid, oPale, oGlow; uniform vec4 oS, oIris; uniform float oPal, oT, oTone; vec3 oM; float oE;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n' +
          ' oM = texture2D(oMR, vMapUv).rgb; oE = step(0.9, vK.z); { vec3 c0 = diffuseColor.rgb; float l = dot(c0, vec3(0.32, 0.52, 0.16)), s = sqrt(l);\n' +
          '  vec3 r = mix(oDark, oMid, smoothstep(0.08, 0.44, s)); r = mix(r, oPale, smoothstep(0.55, 0.95, s)); r *= 0.72 + 0.56 * smoothstep(0.1, 0.8, s); r = mix(r, c0 * dot(oMid, vec3(0.33)) * 3.0, 0.10);\n' +
          '  vec3 sk = mix(c0, r, oPal); sk = mix(sk, mix(oPale, vec3(0.62, 0.55, 0.56), 0.35) * 0.9, oPal * oS.x * oM.r * 0.62);\n' +
          '  sk *= oTone; diffuseColor.rgb = mix(sk, mix(c0, vec3(l * 1.5), oIris.w) * oIris.xyz, oE); }')
        // (where two sides meet a normal can come out as nothing: one such point is a black square in the glow)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (!(dot(normal, normal) > 0.2)) normal = normalize(vViewPosition);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(oM.g + (1.0 - oE) * oS.y, 0.05, 0.95);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= 0.06 + 2.2 * diffuseColor.rgb;   \n { float pu = 0.75 + 0.25 * sin(oT * 1.3 + vO.x * 9.0 + vO.z * 7.0); totalEmissiveRadiance += oGlow * oS.w * oM.b * pu * (1.0 - oE) + oE * oS.z * diffuseColor.rgb; }')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float ao = vK.x; reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= 0.35 + 0.65 * ao; reflectedLight.directSpecular *= ao * ao * (1.0 + 0.8 * oE);\n' +
          // (thin skin lets a little warm light through; what is wet mirrors the sky: the scene has no environment, so the hemisphere light stands for it)
          '#if NUM_HEMI_LIGHTS > 0\n  vec3 vv = normalize(vViewPosition), rr = reflect(-vv, normal); float up = dot(rr, hemisphereLights[0].direction) * 0.5 + 0.5, fr = 0.03 + 0.5 * pow(1.0 - saturate(dot(normal, vv)), 4.0), wet = pow(1.0 - roughnessFactor, 2.0);\n' +
          '  vec3 sky = mix(hemisphereLights[0].groundColor * 0.4, hemisphereLights[0].skyColor, smoothstep(0.42, 0.75, up)); reflectedLight.indirectSpecular += sky * fr * wet * ao * (1.0 + 1.6 * oE) * 0.9;\n' +
          '  float tr = vK.y * (1.0 - oE); reflectedLight.indirectDiffuse += tr * tr * diffuseColor.rgb * mix(vec3(1.25, 0.42, 0.28), vec3(1.0), oPal * 0.7) * hemisphereLights[0].skyColor * 0.20;\n#endif\n }');
    };
    m.customProgramCacheKey = function () { return 'afkOctopus1'; };
    if (G && window.AFKPost && window.AFKPost.shine) window.AFKPost.shine(m, 0.35);
    return m;
  }

  // ============================================================ on a figure
  function wid(u) { u = clamp(u, 0, 1); return 0.0375 * Math.pow(1 - u, 1.05) * (1 + 0.10 * Math.exp(-u * 14)) + 0.0011; }
  function wear(fig) {
    if (A.st !== 2 || !is(fig.h) || fig.octo) return !!fig.octo;
    var T = window.THREE, d = A.d, h = fig.h, E = h.e, r = E.rig, key = look(h.name), L = LOOKS[key], root = E.root, i, j, bones = [], inv = [], M = new T.Matrix4(), v = new T.Vector3();
    var O = { key: key, L: L, hid: [], was: { arms: r.arms, armSet: r.armSet, pose: r.pose }, arms: [], root: root, rig: r, E: E, t: 0, sw: { x: 0, z: 0, vx: 0, vz: 0, px: null } };
    root.traverse(function (o) { if (o.isMesh && o.visible) { o.visible = false; O.hid.push(o); } });
    var bone = function (par, nm) { var b = new T.Bone(); b.name = 'afkOcto:' + nm; par.add(b); bones.push(b); return b; };
    var hb = bone(r.head, 'head'), pr = hb, at = [0, 0]; inv.push(new T.Matrix4());
    O.sac = d.sac.map(function (p, k) { var b = bone(pr, 'sac' + k); b.position.set(0, p[0] - at[0], p[1] - at[1]); b.userData.y = b.position.y; at = p; pr = b; inv.push(new T.Matrix4().makeTranslation(0, -p[0], -p[1])); return b; });
    for (i = 0; i < 8; i++) {
      var a = (i + 0.5) * PI / 4, D = { a: a, base: new T.Vector3(sin(a) * d.r0, 0.07, cos(a) * d.r0), ph: i * 1.37, front: cos(a) > 0.55, i: i, kb: [], P: [], Q: null }; if (D.a > PI) D.a -= 2 * PI;
      for (j = 0; j < N; j++) D.P.push(new T.Vector3());
      for (j = 0; j < d.nb; j++) { var g = new T.Bone(), s = d.r0 + d.bu[j] * d.len; g.name = 'afkOcto:arm' + i + '_' + j; root.add(g); D.kb.push(g); bones.push(g); M.makeBasis(new T.Vector3(cos(a), 0, -sin(a)), new T.Vector3(0, 1, 0), new T.Vector3(sin(a), 0, cos(a))); M.setPosition(sin(a) * s, d.cy, cos(a) * s); inv.push(M.clone().invert()); }
      O.arms.push(D);
    }
    var m = O.mat = material(L), me = O.mesh = new T.SkinnedMesh(geometry(L), m); me.name = 'afkOctopus:' + key; me.castShadow = me.receiveShadow = true; me.frustumCulled = false; root.add(me); me.bind(new T.Skeleton(bones, inv), new T.Matrix4()); O.bones = bones;
    if (E.mats && E.mats.push) { E.mats.push(m); O.mats = E.mats; }
    r.arms = O.arms; r.armSet = set; r.octo = { arm: function () { return arm.apply(O, arguments); }, len: d.len, O: O }; r.pose = function (rr, t, mv, w, s, hu) { idle(O, t, mv, w, s, hu); };
    fig.octo = O; for (i = 0; i < 3; i++) idle(O, 1, 0, 0, 0, 0); return true;
  }
  function off(fig) {
    var O = fig && fig.octo; if (!O) return; fig.octo = null; var r = O.rig; r.arms = O.was.arms; r.armSet = O.was.armSet; r.pose = O.was.pose; r.octo = null; if (O.mats) { var i = O.mats.indexOf(O.mat); if (i >= 0) O.mats.splice(i, 1); }
    if (O.mesh.parent) O.mesh.parent.remove(O.mesh); O.bones.forEach(function (b) { if (b.parent && !b.parent.isBone) b.parent.remove(b); }); O.mesh.skeleton.dispose(); O.mat.dispose(); O.hid.forEach(function (o) { o.visible = true; });
  }
  // the arm's bones laid on its line (evenly spaced points)
  var bT, bM, bP, bN, bB;
  function set(r, A_, P, F) {
    var T = window.THREE, bu = A.d.bu; if (!bM) { bM = new T.Matrix4(); bT = new T.Vector3(); bN = new T.Vector3(); bB = new T.Vector3(); }
    for (var j = 0; j < A_.kb.length; j++) { var x = bu[j] * (N - 1), i = min(N - 2, Math.floor(x)), f = x - i, b = A_.kb[j]; b.position.lerpVectors(P[i], P[i + 1], f); bT.lerpVectors(F.T[i], F.T[i + 1], f).normalize(); bB.lerpVectors(F.B[i], F.B[i + 1], f); bB.addScaledVector(bT, -bB.dot(bT)).normalize(); bN.crossVectors(bB, bT); bM.makeBasis(bN, bB, bT); b.quaternion.setFromRotationMatrix(bM); }
    for (j = 0; j < N; j++) A_.P[j].copy(P[j]);
  }
  // the sac: it breathes, hangs after the head's way (a slack bag on a spring) and sags in death
  function sac(O, t, dt, dead) {
    var W = O.sw, H = O.rig.head, L = O.L, x, z, ax, az, k = 60, q = 7; O.mat.userData.u.oT.value = t; H.updateWorldMatrix(true, false); var e = H.matrixWorld.elements; x = e[12]; z = e[14];
    if (dt > 0 && W.px != null) { var vx = clamp((x - W.px) / dt, -4, 4), vz = clamp((z - W.pz) / dt, -4, 4), c = cos(O.ry || 0), s = sin(O.ry || 0); ax = clamp((vx - W.ox) / dt, -14, 14); az = clamp((vz - W.oz) / dt, -14, 14); W.ox = vx; W.oz = vz; var fx = c * ax - s * az, fz = s * ax + c * az, n = Math.ceil(dt / 0.012), h = dt / n; for (; n > 0; n--) { W.vx += (-fx * 1.3 - k * W.x - q * W.vx) * h; W.vz += (-fz * 1.3 - k * W.z - q * W.vz) * h; W.x = clamp(W.x + W.vx * h, -0.35, 0.35); W.z = clamp(W.z + W.vz * h, -0.35, 0.35); } }
    else if (W.px == null) { W.ox = W.oz = 0; } if (dt > 0 || W.px == null) { W.px = x; W.pz = z; }
    var br = sin(t * 1.7) * (1 - dead), b2 = sin(t * 1.7 - 0.9) * (1 - dead), S = O.sac;
    S[0].rotation.set(0.45 * W.z - L.lean - 0.30 * dead, 0, -0.45 * W.x); S[1].rotation.set(0.45 * W.z - 0.25 * dead, 0, -0.45 * W.x); S[2].rotation.set(0.3 * W.z - 0.2 * dead, 0, -0.3 * W.x);
    S[0].scale.set(L.sac[0] * (1 + 0.012 * br), L.sac[1], L.sac[2]); S[1].scale.set(1 + 0.035 * br + 0.10 * dead, 1 + 0.02 * br - 0.22 * dead, 1 + 0.03 * br); S[2].scale.set(1 + 0.02 * b2, 1 + 0.02 * b2, 1 + 0.02 * b2);
  }

  // ============================================================ an arm's shape in a frame (41 points evenly along it, in the figure's frame)
  // resting: from the crown to the place it holds, then along the ground in slow bends with its end rolled up, everything after the hold trailing behind what it hangs on;
  // in a blow: gathered up in a coil, then unrolled from the root to the end, so that at the impact (foe_odd3d.js, b.hit) it lies on the hero with its end folding round
  var UP = { lash: [58, 80, 108, 160, 250, 400], slam: [66, 84, 104, 140, 220, 340], sweep: [34, 40, 30, 22, 16, 10], both: [60, 84, 114, 164, 256, 400] }, HIT = { lash: 0.52, slam: 0.30, sweep: 0.44, both: 0.50 }, FOLD = { lash: -2.8, slam: -1.2, sweep: -0.5, both: -2.4 }, WRAP = { lash: 0.5, slam: 1.9, sweep: 2.3, both: 1.0 }, SLACK = { lash: 1.2, slam: 1.12, sweep: 1.1, both: 1.2 };
  var V1, V3, TMP = null;
  function arm(m, l, D, hx, hy, hz, cx, cz, lift, w, b, g, s, t, f) {
    var T = window.THREE, P = m.P, LA = A.d.len, st = LA / (N - 1), i, u, q, v, x, y, z, O = this, dt = m.pd || 1 / 60; if (!V1) { V1 = new T.Vector3(); V3 = new T.Vector3(); }
    var x0 = D.base.x + hx, y0 = hy - 0.07, z0 = D.base.z + hz, n = D.i, dx = cx - x0, dz = cz - z0, d = Math.hypot(dx, dz) || 1e-4, h1 = hash(n, 1), h2 = hash(n, 2), h3 = hash(n, 3); O.ry = m.S ? m.S.h.object3D.rotation.y : 0;
    if (d > 0.42) { cx = x0 + dx * 0.42 / d; cz = z0 + dz * 0.42 / d; dx = cx - x0; dz = cz - z0; d = 0.42; }
    var yc = wid(0.32) * 0.95 + lift * 0.09, ch = Math.hypot(d, y0 - yc), Sh = clamp(ch * 1.07, 0.16, 0.44), nc = Math.floor(Sh / st), hh = Math.sqrt(max(0, 3 * ch * (Sh - ch) / 8)), ya = Math.atan2(dx, dz);
    for (i = 0; i <= nc; i++) { u = i * st / Sh; P[i].set(x0 + dx * u, lerp(y0, yc, u * (1.5 - 0.5 * u)) + 4 * hh * u * (1 - u) * 0.55 + lift * 0.05 * sin(PI * u), z0 + dz * u); }
    var cu = l.cu = l.cu === undefined ? l.curl : l.cu + (l.curl - l.cu) * (1 - Math.exp(-dt * 1.2)), off_ = D.a - (m.aim || 0); off_ -= 2 * PI * Math.round(off_ / (2 * PI)); var fr = 1 - sm((abs(off_) - 0.5) / 0.7), away = off_ < 0 ? -1 : 1, Lt = LA - Sh, sg; if (fr > 0.5) cu = lerp(cu, away, 0.95);
    x = cx; y = yc; z = cz; u = ya - D.a; u -= 2 * PI * Math.round(u / (2 * PI)); ya = D.a + 0.9 * Math.tanh(u / 0.9) + fr * away * 0.25;
    for (i = nc + 1; i < N; i++) {
      u = (i * st - Sh) / Lt; sg = i === nc + 1 ? u * Lt : st; var k = cu * (fr * 2.6 * Math.exp(-u * u * 9) + (2.6 + 1.6 * h1) * sin(6.0 * u + h2 * 6.28 - t * (0.35 + 0.2 * h3)) * (1 - 0.7 * fr) + (10 + 9 * h3 + 1.6 * sin(t * 0.6 + n * 1.7)) * u * u * u); ya += k * sg / Lt * (1 - 0.5 * lift);
      var rs = max(0, sin(t * 0.55 + n * 2.3)) * (0.5 + 0.5 * h2), el = rs * (0.75 * sm((u - 0.45) / 0.3) - 1.15 * sm((u - 0.7) / 0.25)) + 0.10 * sin(t * 1.0 - u * 7 + n) * u + lift * (0.6 - 1.3 * u); x += sin(ya) * cos(el) * sg; z += cos(ya) * cos(el) * sg; y = max(wid(i * st / LA) * 0.95, y + sin(el) * sg - 0.0016 * (1 - lift)); P[i].set(x, y, z);
    }
    if (w > 0.001 && b) {
      var B = b.row, sc = m.sc || 1, k1 = sm(w * 1.35), aim = m.aim || 0, many = B.arms > 2, sw = B.swing ? b.side * B.swing * (b.t < b.hit * 0.6 ? 1 : 1 - clamp((b.t - b.hit * 0.6) / (b.hit * 0.4), 0, 1.5)) : 0, ss = b.t < b.hit * 0.6 ? 0 : clamp((b.t - b.hit * 0.6) / (b.hit * 0.4), 0, 1), rec = b.t > b.hit;
      // where it lands: the hero's near side, a little apart for each arm of a blow with several
      var far = max(0.2, (m.dist - HERO) / sc), lat = clamp(off_, -1.2, 1.2) * (many ? 0.16 : 0.05), tx = sin(aim) * far + cos(aim) * lat, tz = cos(aim) * far - sin(aim) * lat, ty = HIT[B.n] / sc; dx = tx - x0; dz = tz - z0; d = Math.hypot(dx, dz); ch = Math.hypot(d, ty - y0);
      var con = clamp(ch * SLACK[B.n], 0.25, max(ch * 1.02, min(LA * 0.9, ch + 0.2))), wd = (B.swing ? b.side : off_ < 0 ? 1 : -1) * WRAP[B.n], cv = Math.sqrt(max(0, 6 * (1 - ch / con))), e0 = Math.atan2(ty - y0, d), yw = Math.atan2(dx, dz), wr = yw - D.a; wr -= 2 * PI * Math.round(wr / (2 * PI)); var U = UP[B.n], fo = FOLD[B.n], ex = 0, ey = 0, ez = 0; x = x0; y = y0; z = z0; if (!TMP) { TMP = []; for (i = 0; i < N; i++) TMP.push(new T.Vector3()); }
      for (i = 0; i < N; i++) {
        if (i) { var sa = (i - 0.5) * st; u = sa / LA; q = rec ? 1 : sm(ss * 2.1 - u * 1.1); var to = sa < con ? e0 + cv * (1 - 2 * sa / con) : e0 - cv + fo * sm((sa - con) / max(0.12, LA - con)) , an = lerp(knot(U, u) * D2R, to, q) * lerp(0.35, 1, sm(u / 0.24)) + 0.07 * sin(t * 3 - u * 5 + n) * (1 - q * 0.5), w1 = D.a + wr * sm(u * 3.2 + 0.15) + sw * (0.35 + 0.65 * u) + (sa > con ? wd * q * sm((sa - con) / max(0.15, LA - con)) : 0); x += cos(an) * sin(w1) * st; z += cos(an) * cos(w1) * st; y += sin(an) * st; }
        TMP[i].set(x, y, z);
      }
      if (ss > 0) { i = min(N - 1, Math.round(con / st)); v = TMP[i]; q = sm(ss) * (B.swing ? clamp((ss - 0.5) * 2, 0, 1) : 1); ex = (tx - v.x) * q; ey = (ty - v.y) * q; ez = (tz - v.z) * q; var mx = 0.3 / max(0.3, Math.hypot(ex, ey, ez)); ex *= mx; ey *= mx; ez *= mx; for (var j = 1; j < N; j++) { u = min(1, j / i); TMP[j].x += ex * u; TMP[j].y += ey * u; TMP[j].z += ez * u; } }
      for (i = 0; i < N; i++) { v = TMP[i]; v.y = max(v.y, wid(i * st / LA) * 0.95); P[i].lerp(v, k1); }
    }
    for (var it = 0; it < 2; it++) for (i = 1; i < N - 1; i++) { v = P[i]; v.x = 0.5 * v.x + 0.25 * (P[i - 1].x + P[i + 1].x); v.y = 0.5 * v.y + 0.25 * (P[i - 1].y + P[i + 1].y); v.z = 0.5 * v.z + 0.25 * (P[i - 1].z + P[i + 1].z); }
    trail(O, m, D, P, dt, m.fresh || !m.S, w, w > 0.001 && b ? s : 0); even(P, st); for (i = 0; i < N; i++) { q = wid(i * st / LA) * 0.95; if (P[i].y < q) P[i].y = q; } frames(P, m.Fr);
  }
  // the end hangs behind: each point follows where it should be, the later the further out, and never faster than an arm can be thrown (kept in the world, so it also drags when the body moves on)
  function trail(O, m, D, P, dt, fresh, w, s) {
    var W = O.root.matrixWorld, i, u, v; if (!D.Q) { D.Q = P.map(function (p) { return p.clone(); }); fresh = true; } if (!m.S) return;
    if (!O.inv) O.inv = new window.THREE.Matrix4(); O.root.updateWorldMatrix(true, false); O.inv.copy(W).invert();
    for (i = 0; i < N; i++) { u = i / (N - 1); V1.copy(P[i]).applyMatrix4(W); v = D.Q[i]; if (fresh || v.distanceToSquared(V1) > 1.5) v.copy(V1); else { var rate = lerp(160, lerp(9, lerp(45, 260, s * s), w), sm((u - 0.18) / 0.75)), go = 1 - Math.exp(-dt * rate), far = v.distanceTo(V1) * go, most = lerp(7, 60, sm(w * 3)) * dt; v.lerp(V1, far > most ? go * most / far : go); } P[i].copy(v).applyMatrix4(O.inv); }
  }
  // (every piece keeps its way and gets its length: measured on the points as they were, or a piece too short would send the next one back over it)
  function even(P, st) { var ax = P[0].x, ay = P[0].y, az = P[0].z; for (var i = 1; i < N; i++) { var p = P[i], x = p.x - ax, y = p.y - ay, z = p.z - az, k = st / (Math.sqrt(x * x + y * y + z * z) || 1e-6), q = P[i - 1]; ax = p.x; ay = p.y; az = p.z; p.set(q.x + x * k, q.y + y * k, q.z + z * k); } }
  function frames(P, F) {
    var Tg = F.T, Nn = F.N, Bn = F.B, i, v; V3.set(0, 1, 0);
    for (i = 0; i < N; i++) { v = Tg[i].subVectors(P[min(N - 1, i + 1)], P[max(0, i - 1)]).normalize(); Bn[i].copy(V3).addScaledVector(v, -V3.dot(v)); if (Bn[i].lengthSq() < 1e-6) Bn[i].set(0, 0, -1).addScaledVector(v, v.z); Bn[i].normalize(); Nn[i].crossVectors(Bn[i], v).normalize(); V3.copy(Bn[i]); }
  }

  // ============================================================ nobody else moves it: standing for a picture, or dead
  function stub(O) { if (O.m) return O.m; var T = window.THREE, m = O.m = { P: [], Fr: { T: [], N: [], B: [] }, aim: 0, pd: 1 / 60, fresh: true }; for (var i = 0; i < N; i++) { m.P.push(new T.Vector3()); m.Fr.T.push(new T.Vector3()); m.Fr.N.push(new T.Vector3()); m.Fr.B.push(new T.Vector3()); } return m; }
  function idle(O, t, mv, w, s, hu) {
    var m = stub(O), r = O.rig, H = r.head, dying = O.E.dying >= 0, dt = O.lt == null ? 0 : clamp(t - O.lt, 0, 0.05); O.lt = t;
    if (dying) { slack(O, m, t); return; }
    H.position.set(0, 0.14 + 0.008 * sin(t * 1.4), 0); H.rotation.set(-0.25 * hu - 0.1 * w + 0.15 * s, 0, 0); H.scale.set(1, 1, 1);
    O.arms.forEach(function (D) { D.l = D.l || { curl: D.i % 2 ? 1 : -1 }; var q = 0.085 + 0.27 * (0.9 + 0.25 * hash(D.i, 5)); arm.call(O, m, D.l, D, 0, H.position.y, 0, sin(D.a) * q, cos(D.a) * q, max(0, sin(t * 3 + D.ph)) * mv * 0.5, 0, null, 0, 0, t, 0); set(r, D, m.P, m.Fr); });
    sac(O, t, dt, 0);
  }
  // dead: what is up in the air comes down where it is, every bend of an arm is kept, and the body sinks between them
  function slack(O, m, t) {
    var r = O.rig, H = r.head, d = O.E.dying, q = min(1, d / 0.8), e = q * q * (3 - 2 * q), st = A.d.len / (N - 1), i;
    if (!O.dead) { O.dead = { y: H.position.y, x: H.position.x, z: H.position.z, rx: H.rotation.x, ry: H.rotation.y, at: t }; O.arms.forEach(function (D) { D.d = []; for (var i = 1; i < N; i++) { V1.subVectors(D.P[i], D.P[i - 1]); D.d.push([Math.atan2(V1.x, V1.z), Math.atan2(V1.y, Math.hypot(V1.x, V1.z)), D.P[i].y]); } D.o = [D.P[0].x - H.position.x, D.P[0].y - H.position.y, D.P[0].z - H.position.z]; }); }
    var K = O.dead; H.position.set(K.x, lerp(K.y, 0.098, e), K.z); H.rotation.x = lerp(K.rx, -0.12, e); H.rotation.y = K.ry; H.scale.set(1, 1, 1);
    O.arms.forEach(function (D) {
      var x = H.position.x + D.o[0], y = max(0.03, H.position.y + D.o[1]), z = H.position.z + D.o[2]; m.P[0].set(x, y, z);
      for (i = 1; i < N; i++) { var k = D.d[i - 1], u = i / (N - 1), f = sm((d - 0.18 * u) / 0.55), fl = wid(u) * 0.85, el = k[1] * (1 - f) - 0.55 * f * sm((y - fl) / 0.04), a = k[0] - 0.12 * f * sin(D.i * 2.1) * u; x += sin(a) * cos(el) * st; z += cos(a) * cos(el) * st; y = max(fl, y + sin(el) * st); m.P[i].set(x, y, z); }
      even(m.P, st); frames(m.P, m.Fr); set(r, D, m.P, m.Fr);
    });
    sac(O, K.at, 0, e);
  }

  // ============================================================ made ready, a step a frame
  function frame(dt, V) {
    if (A.st !== 1 || !A.it && !A.warm || V.busy && V.busy() && performance.now() - A.t0 < 6000) return; var t0 = performance.now(), r;
    try {
      if (A.it) { do { r = A.it.next(); } while (!r.done && r.value !== 'wait' && performance.now() - t0 < 4); if (!r.done) { note(t0); return; } A.it = null;
        // (its shader, on a skinned mesh of one bone: the program is the same for all four)
        var T = window.THREE, b = new T.Bone(), me = new T.SkinnedMesh(geometry(LOOKS.giant), material(LOOKS.giant)); me.castShadow = me.receiveShadow = true; me.add(b); me.bind(new T.Skeleton([b])); A.warm = me; A.pics = [A.tex.col, A.tex.nrm, A.tex.mr]; note(t0); return; }
      if (!A.wait) { A.wait = Array.from(V.R.compile(A.warm, V.cam, V.scene)); A.wt = t0; note(t0); return; }
      if (window.AFKPics && t0 - A.wt < 8000) { var p = window.AFKPics.send(V.R, A.pics), q = window.AFKPics.linked(V.R, A.wait); note(t0); if (!p || !q) return; }
      A.warm.skeleton.dispose(); A.warm = null; A.wait = null; A.st = 2; A.readyMs = Math.round(performance.now() - A.t0);   // (its material is kept: with it gone the program would be let go too)
    } catch (e) { console.warn('octopus: ' + (e && e.stack || e)); A.st = -1; A.it = A.warm = null; }
  }
  function note(t0) { var d = performance.now() - t0; A.ms += d; A.top = max(A.top, d); }
  // the points as they stand (in the world), a box round them: for a picture
  function box(fig) { var T = window.THREE, me = fig.octo.mesh, n = A.at.position.count, v = new T.Vector3(), b = new T.Box3(); me.skeleton.update(); for (var i = 0; i < n; i += 7) { me.getVertexPosition(i, v); b.expandByPoint(me.localToWorld(v)); } return b; }
  function info(fig) { var O = fig && fig.octo; return O ? { look: O.key, tris: O.mesh.geometry.index.count / 3, arms: O.arms.length, bones: O.bones.length } : null; }
  // the last strokes of a frame, after everything has posed it
  function after(fig, dt) { var O = fig && fig.octo; if (!O || O.E.dying >= 0) return; if (fig.moves && fig.moves.on && fig.moves.def) sac(O, (O.t += dt), dt, 0); }
  window.AFKOctopus = { LOOKS: LOOKS, look: look, is: is, want: want, frame: frame, dim: function (fig, k) { fig.octo.mat.userData.u.oTone.value *= k; },   // (dim: a studio's light is stronger than a zone's)
     box: box, pictures: function () { return [A.tex.col, A.tex.nrm, A.tex.mr]; }, wear: wear, off: off, after: after, info: info, get state() { return A.st; }, stats: function () { return { state: A.st, readyMs: A.readyMs || 0, ms: Math.round(A.ms), step: +A.top.toFixed(1) }; } };
})();
