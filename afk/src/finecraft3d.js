/* ==========================================================================
 * DEPTHCRAWL AFK - finecraft3d.js  (the tailor's shop and the jeweller's workshop: the places of tailoring and jewelcrafting)
 * ==========================================================================
 * One classic script; it adds two regions to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afkLoom, 'The Tailor's Shop', and afkJeweller,
 * 'The Jeweller's Workshop'. Made the way of smithy3d.js. joinery3d.js, props3d.js and benchwork3d.js are asked for when a place is BUILT.
 * One small global: AFKFinecraft.set(tier): the tier that is worked (scene3d.js says it; null: another place is shown): some of the bolts and the coat on the form are of that
 * tier's cloth, the cut stones of that tier's gem. AFKFinecraft.info() (tests).
 * AFKFinecraft.TAILOR, JEWELLER: what stands in the two shops, piece by piece (PIECES: fn(B), joinery3d.js's maker), their materials and lights, for the
 * hero's own house (house_loom3d.js, house_forge3d.js); stuffs(M, T) adds those the house has not, home(M, tier) dyes them. The shops are made of the
 * same pieces, in one row: a piece must not take more or fewer of B.R()'s numbers than before.
 *
 * The rooms, in metres (a man is 1.75; the group is scaled U; x to the right, +z toward us). The hero stands about x 0.4, the work lies at
 * AT (work3d.js's STATION over U), where benchwork3d.js puts the cloth or the ring. The benches have a frame of their own (bench()): the point of
 * contact at 0, 0; +x the hero's left (away from us), +z ahead of him (to the right in the picture).
 * On a phone the wall is seen from x -2.4 to 3.8 and, under the cards, up to about 1.4 m: what tells the shop stands there.
 *
 * Lights: the four pooled ones (K.light) in each, no more; what shines (window, flames, furnace, stones) does it by its own material.
 * Props (props3d.js) go in as in the smithy: with the shell when their file is there, else when it comes; one that never comes is left out.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D; if (!SC) return;
  const U = 0.86 / 1.75, PI = Math.PI, YAW = PI / 2 - 0.42;
  const AT = { tailoring: [0.6 / U, 0.1 / U], jewelcrafting: [0.72 / U, 0.08 / U] }, TOP = { tailoring: 0.3365 / U, jewelcrafting: 0.3258 / U };
  const clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (x, lo) => lo + (1 - lo) * clamp(x), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, u) => a + (b - a) * u;
  const bell = (x, z, cx, cz, rx, rz) => Math.exp(-(Math.pow((x - cx) / rx, 2) + Math.pow((z - cz) / rz, 2)));
  function tex(T, w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

  // ---- what the two shops share
  // the gems, tier by tier (agate ... heartstone)
  const GEM = [[0.62, 0.3, 0.12], [0.6, 0.12, 0.06], [0.5, 0.02, 0.05], [0.66, 0.74, 0.88], [0.05, 0.34, 0.16], [0.24, 0.46, 0.7], [0.1, 0.12, 0.62], [0.95, 0.6, 0.08], [0.2, 0.06, 0.34], [0.85, 0.92, 1.0], [0.3, 0.78, 0.76], [0.9, 0.06, 0.1]];
  let TIER = 1, LIVE = null;
  function dye() {
    if (!LIVE) return; const M = LIVE.M, t = TIER - 1;
    paint(M, t); LIVE.tier = TIER;
  }
  function paint(M, t) {
    if (M.tier && window.AFKBenchWork) { const c = window.AFKBenchWork.COL.tailoring[t]; M.tier.m.color.set(c).multiplyScalar(0.95); M.tier2.m.color.set(c).multiplyScalar(0.7); }
    if (M.gem) { M.gem.m.color.setRGB(...GEM[t]); M.gem.m.emissive.setRGB(...GEM[t].map((v) => v * 0.3)); }
  }
  // a skin over a grid: f(u, v) -> [x, y, z], u round (closed) or across, v along
  function skin(T, nu, nv, f, closed) {
    const P = [], UV = [], I = [], W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); P.push(p[0], p[1], p[2]); UV.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; I.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    if (closed) { const N = g.attributes.normal, v = new T.Vector3(); for (let j = 0; j <= nv; j++) { const a = j * W, b = a + nu; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } } return g;
  }
  const bench = (B, trade, fn) => B.at(AT[trade][0], 0, AT[trade][1], YAW + (trade === 'tailoring' ? 0.17 : 0), fn);
  const place = (trade, x, z) => { const a = YAW + (trade === 'tailoring' ? 0.17 : 0), c = Math.cos(a), s = Math.sin(a); return [AT[trade][0] + x * c + z * s, AT[trade][1] - x * s + z * c]; };
  // soft shade where things stand on the floor, all in one mesh: [x, z, w, d, turn]
  function shade(T, list) {
    const c = tex(T, 64, 64, (x) => { const d = x.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const e = (v) => sm(0, 0.36, 0.5 - Math.abs((v + 0.5) / 64 - 0.5)); d.data[(j * 64 + i) * 4 + 3] = 190 * e(i) * e(j); } x.putImageData(d, 0, 0); });
    const P = [], UV = [], I = []; list.forEach(([x, z, w, d, r], n) => { const k = n * 4, co = Math.cos(r || 0), s = Math.sin(r || 0); for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const X = a * w * 0.62, Z = b * d * 0.62; P.push(x + X * co + Z * s, 0.008 + n * 0.0004, z - X * s + Z * co); UV.push((a + 1) / 2, (b + 1) / 2); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    const me = new T.Mesh(g, new T.MeshBasicMaterial({ map: c, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); me.renderOrder = 1; return me;
  }
  // a knotted carpet w x d: a medallion on a field of small flowers, two borders, worn; c: field, ground of the border, light, dark
  function carpet(T, w, d, c, seed) {
    const R = window.AFKJoinery.rng(seed), W = 768, H = Math.round(W * d / w), t = tex(T, W, H, (x) => {
      const fr = (m, col) => { x.fillStyle = col; x.fillRect(m, m, W - 2 * m, H - 2 * m); }, dia = (cx, cy, a, b, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 24; i++) { const n = i / 24 * PI * 2, k = i % 2 ? 0.88 : 1, u = Math.cos(n), v = Math.sin(n), q = 1 / (Math.abs(u) + Math.abs(v)); x.lineTo(cx + u * q * a * k, cy + v * q * b * k); } x.fill(); };
      const flower = (cx, cy, r, a, b) => { x.fillStyle = a; for (let i = 0; i < 6; i++) { const n = i * PI / 3; x.beginPath(); x.ellipse(cx + Math.cos(n) * r * 0.6, cy + Math.sin(n) * r * 0.6, r * 0.42, r * 0.24, n, 0, 7); x.fill(); } x.fillStyle = b; x.beginPath(); x.arc(cx, cy, r * 0.28, 0, 7); x.fill(); };
      fr(0, c[3]); fr(9, c[2]); fr(13, c[1]); fr(66, c[2]); fr(70, c[3]); fr(84, c[2]); fr(87, c[0]);
      const along = (m, st, f) => { const nx = Math.round((W - 2 * m) / st), ny = Math.round((H - 2 * m) / st); for (let i = 0; i <= nx; i++) for (const y of [m, H - m]) f(m + (W - 2 * m) * i / nx, y, i); for (let j = 1; j < ny; j++) for (const q of [m, W - m]) f(q, m + (H - 2 * m) * j / ny, j); };
      along(39, 41, (a, b, i) => { if (i % 2) dia(a, b, 14, 14, c[2]); else flower(a, b, 17, c[0], c[2]); if (i % 2) dia(a, b, 8, 8, c[0]); }); along(77, 13, (a, b) => { x.fillStyle = c[2]; x.fillRect(a - 2, b - 2, 4, 4); });
      for (let i = 0; i < 17; i++) for (let j = 0; j < 9; j++) { const a = 120 + i * (W - 240) / 16, b = 118 + j * (H - 236) / 8; if ((i + j) % 2) flower(a, b, 11, c[1], c[2]); else { x.fillStyle = c[3]; x.fillRect(a - 1.5, b - 8, 3, 16); x.fillRect(a - 8, b - 1.5, 16, 3); } }
      const X = W / 2, Y = H / 2; [[0.31, c[2]], [0.3, c[3]], [0.285, c[1]], [0.2, c[2]], [0.19, c[0]], [0.12, c[2]], [0.11, c[3]]].forEach((q) => dia(X, Y, W * q[0], H * q[0] * 1.12, q[1])); for (let i = 0; i < 12; i++) { const n = i * PI / 6; flower(X + Math.cos(n) * W * 0.125, Y + Math.sin(n) * H * 0.14, 13, i % 2 ? c[2] : c[0], c[3]); } flower(X, Y, 30, c[2], c[0]);
      for (const [a, b] of [[88, 88], [W - 88, 88], [88, H - 88], [W - 88, H - 88]]) { x.save(); x.beginPath(); x.rect(87, 87, W - 174, H - 174); x.clip(); dia(a, b, W * 0.13, H * 0.2, c[2]); dia(a, b, W * 0.12, H * 0.185, c[1]); dia(a, b, W * 0.06, H * 0.09, c[2]); x.restore(); }
      // (the knots, row by row; the pile trodden and faded in places)
      const I = x.getImageData(0, 0, W, H), D = I.data; for (let j = 0; j < H; j++) { const row = 0.93 + 0.09 * R(); for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, e = row * (0.82 + 0.26 * R()) * (j % 3 ? 1.04 : 0.86) * (0.95 + 0.09 * Math.sin(i * 0.013 + 2 * Math.sin(j * 0.017)) * Math.sin(j * 0.021 + 1)); D[k] *= e; D[k + 1] *= e; D[k + 2] *= e; } } x.putImageData(I, 0, 0);
    });
    t.anisotropy = 8; const g = new T.Group(), pile = new T.Mesh(new T.PlaneGeometry(w, d, 10, 6).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: t, roughness: 1 })); pile.position.y = 0.006; pile.name = 'carpet'; g.add(pile);
    const P = [], N = [], J = []; for (let i = 0, n = Math.round(d / 0.022); i < n; i++) for (const s of [-1, 1]) { const z = -d / 2 + (i + 0.5) * d / n, l = 0.055 + R() * 0.02, o = (R() - 0.5) * 0.03, k = P.length / 3; P.push(s * w / 2, 0.005, z - 0.004, s * w / 2, 0.005, z + 0.004, s * (w / 2 + l), 0.005, z + o + 0.003, s * (w / 2 + l), 0.005, z + o - 0.003); for (let q = 0; q < 4; q++) N.push(0, 1, 0); if (s > 0) J.push(k, k + 1, k + 2, k, k + 2, k + 3); else J.push(k, k + 2, k + 1, k, k + 3, k + 2); }
    const f = new T.BufferGeometry(); f.setAttribute('position', new T.Float32BufferAttribute(P, 3)); f.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); f.setIndex(J); g.add(new T.Mesh(f, new T.MeshStandardMaterial({ color: new T.Color(0.42, 0.36, 0.26), roughness: 1 }))); g.scale.setScalar(U); return g;
  }
  // cards that always face us, each with a size and a time of its own: the candles' flames (kind 0) and the stones' glints (kind 1), in one drawing
  function sparks(T, list) {
    const P = [], A = [], I = []; list.forEach((q, n) => { const k = n * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(q[0], q[1], q[2]); A.push(x, y, q[3], (q[4] || 0) + 2 * (n % 97)); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(A, 4)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute vec4 aS; uniform float uT; varying vec2 vQ; varying float vK, vL; void main(){ float kind = mod(aS.w, 2.0), ph = aS.w*1.37; vK = kind; vQ = aS.xy; vec4 mv = modelViewMatrix*vec4(position, 1.0); float s = length(modelViewMatrix[0].xyz)*aS.z;'
        + ' if (kind < 0.5) { float f = 0.9 + 0.1*sin(uT*9.0 + ph) * sin(uT*4.3 + ph*2.0); vL = f; mv.xy += vec2(aS.x*0.42 + (aS.y + 1.0)*(aS.y + 1.0)*0.04*sin(uT*3.1 + ph), (aS.y + 1.0)*f)*s; } else { float w = max(0.0, sin(uT*0.9 + ph)); vL = w*w*w*w*w*w; mv.xy += aS.xy*s*(0.5 + 0.5*vL); mv.z += 0.02*length(modelViewMatrix[0].xyz); } gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec2 vQ; varying float vK, vL; void main(){ if (vK < 0.5) { float y = vQ.y*0.5 + 0.5, w = 0.95*sin(3.1416*pow(y, 0.62))*(1.0 - 0.35*y); float d = abs(vQ.x)/max(w, 0.01), a = smoothstep(1.0, 0.25, d)*smoothstep(0.0, 0.08, y); vec3 c = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.86, 0.55), smoothstep(0.9, 0.2, d)); c = mix(vec3(0.25, 0.3, 0.8), c, smoothstep(0.02, 0.25, y)); gl_FragColor = vec4(c*a*1.25*vL, 1.0); }'
        + ' else { vec2 q = abs(vQ); float r = length(vQ), s = exp(-r*r*26.0) + 0.75*(exp(-q.x*q.x*900.0)*max(0.0, 1.0 - q.y*1.05) + exp(-q.y*q.y*900.0)*max(0.0, 1.0 - q.x*1.05)); gl_FragColor = vec4(vec3(1.0, 0.95, 0.86)*s*vL, 1.0); } }' });
    const me = new T.Mesh(g, m); me.renderOrder = 4; me.frustumCulled = false; return me;
  }
  // ---- the props: q { p, file } goes in once its file is unpacked, its shaders linked and its pictures on the card; true when done with (as in smithy3d.js)
  function enter(K, q) {
    const A = window.AFKPics, v = K.view; if (q.done) return true;
    if (q.file === undefined) return false; if (!q.file || !v.R || !v.cam) return (q.done = true);
    if (!q.g) {
      const p = q.p, g = q.g = q.file; g.position.set(p[1] * U, p[2] * U, p[3] * U); g.rotation.y = p[4]; g.scale.setScalar(p[5] * U); q.mats = []; q.tex = [];
      g.traverse((m) => { if (m.material && !q.mats.includes(m.material)) { q.mats.push(m.material); for (const k of ['map', 'normalMap', 'roughnessMap']) if (m.material[k]) q.tex.push(m.material[k]); } });
      try { v.R.compile(g, v.cam, v.scene); } catch (e) { /* when it is drawn */ } q.t0 = performance.now(); return false;
    }
    if (A && !(A.linked(v.R, q.mats) || performance.now() - q.t0 > 4000)) return false;
    if (A && !A.send(v.R, q.tex)) return false;
    K.add(q.g, { cast: true, scale: q.p[5] * U }); q.g.updateMatrixWorld(true); return (q.done = true);
  }
  function order(list) { const A = window.AFKProps, Q = []; if (A) for (const p of list) { const q = { p, file: undefined }; Q.push(q); A.load(p[0]).then((g) => { q.file = g; }, () => { q.file = null; }); } return Q; }
  function* bring(K, Q) {
    const t1 = performance.now();
    while (Q.some((q) => q.file && !q.done)) {   // (what has not come yet - a cold start - comes in by itself: the shop is not kept from view for a chair)
      if (Q.map((q) => enter(K, q)).every(Boolean)) break; if (performance.now() - t1 > 400) break; yield 'wait'; }
    if (!Q.every((q) => q.done)) K.anim(() => { const q = Q.find((q) => !q.done && q.file !== undefined); if (q) enter(K, q); });
  }
  function builder(K, M, name) { const J = window.AFKJoinery; return function* (part, seed, fn, o) { const B = J.maker(K.T, K.S, M, seed); yield* fn(B); yield; const g = B.done(); g.name = name + ':' + part; g.scale.setScalar(U); K.add(g, { cast: part !== 'shell', receive: !(o && o.dull) }); yield; }; }
  // a floor of real boards laid toward us, each of its own shade, a dark gap between
  function floor(B, x0, x1, z0, z1, w, near) {
    B.face('floor', { to: '+y', a0: x0, a1: x1, b0: z0, b1: z1, at: -0.02, ao: () => 0.12 });
    for (let x = x0 + w / 2; x < x1 + w / 2; x += w) { let z = z0 - B.R() * 1.6; while (z < z1) { const l = 1.7 + B.R() * 1.5, a = Math.max(z, z0), b = Math.min(z + l, z1); z += l; if (b - a < 0.05) continue; const k = 0.84 + 0.26 * B.R(), c = (a + b) / 2, X = x; B.box('floor', w - 0.006, 0.04, b - a - 0.006, x, -0.02, c, 0, 0, 0, { col: [k, k * (0.97 + 0.04 * B.R()), k * 0.97], grain: 2, ao: (q, y, v) => near(X, c + v) }); } }
  }
  // metals of one picture: brass, copper and gold are the iron's, dyed (its picture is grey), so that a cold start has less to paint (the jeweller's)
  function metals(M) { const f = (n, c, e, r) => { const m = M.iron.m.clone(); m.color.setRGB(...c); m.envMapIntensity = e; m.roughness = r; m.metalness = 0.9; M[n] = { m, s: M.iron.s }; }; f('brass', [1.7, 1.2, 0.55], 1.6, 0.8); f('copper', [1.7, 0.85, 0.5], 1.5, 0.8); f('gold', [2.2, 1.55, 0.6], 2.0, 0.65); }
  // a window's timber: frame, sill, glazing bars; the opening w x h about x, y on the wall zb
  function frame(B, m, x, y, zb, w, h, nx, ny, bar) {
    for (const s of [-1, 1]) { B.box(m, 0.12, h + 0.24, 0.18, x + s * (w / 2 + 0.06), y, zb + 0.07); B.box(m, w + 0.24, 0.12, 0.18, x, y + s * (h / 2 + 0.06), zb + 0.07); }
    for (let i = 1; i < nx; i++) B.box(bar || m, 0.034, h, 0.05, x - w / 2 + w * i / nx, y, zb + 0.06); for (let i = 1; i < ny; i++) B.box(bar || m, w, 0.03, 0.045, x, y - h / 2 + h * i / ny, zb + 0.06);
  }
  // wainscot: rails, stiles and raised fields from x0 to x1, h high, on the wall zb
  function wainscot(B, m, x0, x1, zb, h, n, k, ao) {
    const c = [k, k, k], w = (x1 - x0) / n; B.face(m, { to: '+z', a0: x0, a1: x1, b0: 0, b1: h, at: zb + 0.02, ao: (x, y) => 0.55 * k * (ao ? ao(x) : 1) });
    for (let i = 0; i <= n; i++) { const x = x0 + w * i, q = k * (ao ? ao(x) : 1); B.box(m, 0.11, h, 0.045, x, h / 2, zb + 0.035, 0, 0, 0, { col: [q, q, q] }); }
    for (let i = 0; i < n; i++) { const x = x0 + w * (i + 0.5), q = k * (ao ? ao(x) : 1) * (0.92 + 0.16 * B.R()), e = [q, q, q]; B.box(m, w - 0.23, h - 0.44, 0.03, x, h / 2 + 0.03, zb + 0.033, 0, 0, 0, { col: e, grain: 1 }); for (const y of [0.09, h - 0.06]) B.box(m, w - 0.11, y < 0.2 ? 0.18 : 0.12, 0.042, x, y, zb + 0.034, 0, 0, 0, { col: e }); }
    B.box(m, x1 - x0, 0.045, 0.1, (x0 + x1) / 2, h + 0.02, zb + 0.05, 0, 0, 0, { col: c });
  }

  // ==================================================================== the tailor's shop
  const TZ = -3.95, TX0 = -6.6, TX1 = 9.4, TH = 3.0, WIN = { x: 2.75, y: 1.5, w: 2.3, h: 1.62 };
  const FORM = [3.3, -1.95, -0.5], ROBE = [5.15, -2.35, -0.55];
  const T_MATS = ['oak', 'dark', 'pale', 'plaster', 'linen', 'red', 'green', 'blue', 'ochre', 'brown', 'violet', 'paper', 'wax', 'black'];
  const T_PROPS = [['yarn_basket', 2.35, 0, -2.3, 0.4, 0.95], ['rl_goods_cloth', 4.35, 0, -3.15, -0.35, 0.95], ['arm_chair', 7.0, 0, -2.9, -0.5, 1.0]];
  const tNear = (x, z) => 0.62 + 0.42 * bell(x, z, 2.2, -1.9, 3.0, 2.4) + 0.12 * bell(x, z, -2.4, -2.8, 1.8, 1.6);

  function* tShell(B) {
    const wao = (x, y) => tNear(x, TZ + 0.8) * ramp((y + 0.2) / 0.7, 0.62) * (1 - 0.3 * sm(2.0, 3.0, y)) * 0.9, W = WIN;
    B.face('plaster', { to: '+z', a0: TX0, a1: TX1, b0: 0, b1: TH, at: TZ, holes: [[W.x - W.w / 2, W.x + W.w / 2, W.y - W.h / 2, W.y + W.h / 2]], ao: wao }); yield;
    B.face('plaster', { to: '+x', a0: TZ, a1: 5, b0: 0, b1: TH, at: TX0, ao: () => 0.6 }); B.face('plaster', { to: '-x', a0: TZ, a1: 5, b0: 0, b1: TH, at: TX1, ao: () => 0.6 });
    floor(B, TX0, TX1, TZ, 5.6, 0.21, (x, z) => tNear(x, z) * ramp((z - TZ) / 1.0, 0.55) * 1.05); yield;
    // the honey-coloured frame: posts, a rail under the ceiling, braces; a skirting board
    for (const x of [TX0 + 0.12, -4.0, -1.72, 1.2, 4.3, 6.55, TX1 - 0.12]) B.box('oak', 0.2, TH, 0.16, x, TH / 2, TZ + 0.07);
    B.box('oak', TX1 - TX0, 0.2, 0.18, (TX0 + TX1) / 2, 2.62, TZ + 0.08); B.box('oak', TX1 - TX0, 0.17, 0.05, (TX0 + TX1) / 2, 0.085, TZ + 0.03);
    for (const [x, s] of [[-4.0, -1], [-1.72, -1], [4.3, 1], [6.55, -1], [6.55, 1]]) B.box('oak', 0.12, 0.8, 0.12, x + s * 0.34, 2.28, TZ + 0.08, 0, 0, s * -0.8);
    for (const x of [-1.72, 1.2, 4.3]) B.box('oak', 0.2, 0.22, 6.6, x, 2.84, TZ + 3.3); B.face('oak', { to: '-y', a0: TX0, a1: TX1, b0: TZ, b1: 5, at: TH, ao: () => 0.5 }); yield;
    // the big window and the seat built under it
    frame(B, 'oak', W.x, W.y, TZ, W.w, W.h, 4, 3); const y0 = W.y - W.h / 2;
    B.box('oak', W.w + 0.5, 0.05, 0.5, W.x, y0 - 0.12, TZ + 0.25); wainscot(B, 'oak', W.x - W.w / 2 - 0.2, W.x + W.w / 2 + 0.2, TZ + 0.42, y0 - 0.17, 4, 0.92);
  }

  // cloth lying folded: n folds h high in all, their round backs to the front (z)
  function folded(B, x, y, z, w, d, h, n, ms) { const t = h / n; for (let i = 0; i < n; i++) { const m = ms[i % ms.length], e = (B.R() - 0.5) * 0.018, ww = w * (0.94 + 0.06 * B.R()), k = 0.86 + B.R() * 0.24, o = { col: [k, k, k] }; B.box(m, ww, t * 0.9, d - t / 2, x + e, y + t * (i + 0.5), z + d / 2 - t / 4, 0, 0, 0, o); B.cyl(m, t * 0.46, t * 0.46, ww * 0.996, x + e, y + t * (i + 0.5), z + d - t / 2, 0, 0, PI / 2, { seg: 12, col: o.col }); } }
  // a roll of cloth end on: its turns seen
  function roll(B, x, y, z, r, l, m) { const k = 0.9 + B.R() * 0.2; B.cyl(m, r, r, l, x, y, z, PI / 2, 0, 0, { seg: 20, col: [k, k, k] }); for (let i = 1; i < 5; i++) B.tor(m, r * i / 5, r * 0.075, x, y, z + l / 2, 0, 0, i, null, { seg: 18, col: [k * 0.72, k * 0.72, k * 0.72] }); B.cyl('pale', r * 0.13, r * 0.13, l + 0.05, x, y, z, PI / 2, 0, 0, { seg: 8 }); }
  // a case of pigeonholes, each with something of cloth in it: rows of [height, [what ...]]
  function clothCase(B, x, w, rows, d) {
    const z = TZ + 0.12, n = rows[0][1].length, H = rows.reduce((a, r) => a + r[0], 0) + 0.1; B.rackcase(x, z, w, H, d, rows.reduce((a, r) => { a.push(a[a.length - 1] + r[0]); return a; }, [0.1]).slice(0, -1), 'oak');
    const cw = (w - 0.06) / n; for (let i = 1; i < n; i++) B.box('oak', 0.026, H - 0.1, d - 0.03, x - w / 2 + 0.03 + cw * i, H / 2 + 0.03, z + d / 2);
    let y = 0.117; rows.forEach(([h, L]) => { L.forEach((q, i) => { const cx = x - w / 2 + 0.03 + cw * (i + 0.5); if (!q) return; if (q[0] === 'f') folded(B, cx, y, z + 0.03, cw * 0.84, d - 0.05 - B.R() * 0.03, h * q[1], q[2], q[3]); else { const r = Math.min(cw * 0.235, h * 0.225); q[1].forEach((m, j) => roll(B, cx + (j < 2 ? (j ? 1 : -1) * r * 1.02 : 0), y + r + (j > 1 ? r * 1.75 : 0), z + d / 2 + 0.01 + (B.R() - 0.5) * 0.03, r, d * 0.95, m)); } }); y += h; });
  }

  // ---- a tailor's form and what hangs on it. The body: [y, half width, half depth, forward]
  const BODY = [[0.84, 0.165, 0.112, 0], [0.92, 0.183, 0.124, 0], [1.0, 0.178, 0.12, 0], [1.1, 0.146, 0.104, 0.002], [1.2, 0.153, 0.11, 0.008], [1.3, 0.178, 0.125, 0.014], [1.38, 0.192, 0.12, 0.008], [1.435, 0.19, 0.098, -0.004], [1.475, 0.148, 0.08, -0.012], [1.505, 0.084, 0.066, -0.012], [1.53, 0.058, 0.057, -0.008], [1.585, 0.053, 0.053, -0.004]];
  function body(y) { let i = 1; while (i < BODY.length - 1 && BODY[i][0] < y) i++; const a = BODY[i - 1], b = BODY[i], u = clamp((y - a[0]) / (b[0] - a[0])), e = u * u * (3 - 2 * u), q = u * 0.45 + e * 0.55; return [mix(a[1], b[1], q), mix(a[2], b[2], q), mix(a[3], b[3], q)]; }
  const round = (a, w, d) => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), 2.35) + Math.pow(Math.abs(s), 2.35), -1 / 2.35); return [c * k * w, s * k * d]; };
  function form(B) {
    const T = B.T; B.geo('linen', skin(T, 40, 30, (u, v) => { const y = mix(0.84, 1.585, v), q = body(y), p = round(-u * PI * 2, q[0], q[1]); return [p[0], y, p[1] + q[2]]; }, true), 0, 0, 0, 0, 0, 0, null, { uvs: [1.05, 0.75], col: [0.92, 0.9, 0.86] });
    B.lathe('dark', [[0, 1.65], [0.012, 1.645], [0.02, 1.625], [0.01, 1.605], [0.045, 1.6], [0.056, 1.59], [0.056, 1.58]].reverse(), 0, 0, -0.004, 22); B.lathe('dark', [[0, 0.84], [0.05, 0.835], [0.03, 0.8], [0.02, 0.74], [0.028, 0.7], [0.019, 0.62], [0.019, 0.34], [0.03, 0.3], [0.036, 0.24], [0.024, 0.2], [0, 0.19]].reverse(), 0, 0, 0, 18);
    for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + 0.5, c = Math.cos(a), s = Math.sin(a); B.tube('dark', [[c * 0.02, 0.27, s * 0.02], [c * 0.1, 0.24, s * 0.1], [c * 0.2, 0.1, s * 0.2], [c * 0.27, 0.022, s * 0.27]], 0.017, { n: 14, seg: 8 }); B.sph('dark', 0.024, c * 0.275, 0.022, s * 0.275, [1, 0.8, 1], { seg: 10 }); }
  }
  // a coat or robe: from the neck to the hem, open in front by gap(v) (radians each side), folds growing toward the hem
  function garment(B, m, o) {
    const T = B.T, y1 = o.top || 1.51, n = o.folds || 9, F = (a, y, off) => {
      const w = o.waist || 1.1, yb = Math.max(y, w - 0.02), q = body(Math.min(yb, y1)), dn = clamp((w - y) / (w - o.hem)), fl = dn * o.flare, r = off + 0.008 + (y < 1.0 ? 0.02 * sm(1.02, 0.86, y) : 0), p = round(a, q[0] + r + fl, q[1] + r + fl * 0.92);
      const f = dn * (o.deep || 0.022) * (Math.sin(a * n + 1.1 * Math.sin(a * 2 + 0.7)) + 0.4 * Math.sin(a * (n * 1.7) + 2)), l = Math.hypot(p[0], p[1]), e = y > 0.8 ? body(Math.max(0.84, y)) : null, m = e ? round(a, e[0] + 0.011 + off, e[1] + 0.011 + off + e[2] * (dn > 0 ? 1 : 0)) : null, k = Math.max(l + f, m ? Math.hypot(m[0], m[1]) : 0) / l; return [p[0] * k, y + 0.012 * dn * Math.sin(a * 3 + 1), p[1] * k + q[2] * (1 - dn)];
    };
    const gap = (v) => (o.gap || 0) * (0.2 + 0.8 * sm(0.3, 1, v)) + (v < 0.16 ? (o.lapel || 0) * (1 - v / 0.16) : 0), ang = (u, v) => { const g = gap(v); return PI / 2 - g - u * (PI * 2 - 2 * g); };
    B.geo(m, skin(T, 88, 44, (u, v) => F(ang(u, v), mix(y1, o.hem, v), 0), !o.gap), 0, 0, 0, 0, 0, 0, null, { uvs: [1.5, 1.2], col: [1, 1, 1], ao: (x, y, z) => 0.72 + 0.28 * sm(0.0, 0.05, Math.hypot(x, z) - 0.11) });
    const band = (mm, u0, u1, v0, v1, off, nu, nv) => B.geo(mm, skin(T, nu, nv, (u, v) => { const vv = mix(v0, v1, v); return F(ang(mix(u0, u1, u), vv), mix(y1, o.hem, vv), off); }), 0, 0, 0, 0, 0, 0, null, { uvs: [Math.abs(u1 - u0) * 1.5, (v1 - v0) * 1.2] });
    if (o.trim) { band(o.trim, 0, 0.028, 0.0, 1, 0.0045, 2, 44); band(o.trim, 0.972, 1, 0.0, 1, 0.0045, 2, 44); band(o.trim, 0, 1, 0.955, 1, 0.0045, 88, 2); }
    if (o.belt) { band(o.belt, 0, 1, (y1 - 1.13) / (y1 - o.hem), (y1 - 1.085) / (y1 - o.hem), 0.01, 60, 2); B.box('brass', 0.05, 0.052, 0.012, 0, 1.107, body(1.1)[1] + 0.028); }
    if (o.collar) B.geo(o.collar, skin(T, 40, 6, (u, v) => { const a = PI / 2 - 0.5 - u * (PI * 2 - 1.0), h = v * 0.075, r = 0.078 + v * 0.02; return [Math.cos(a) * r, 1.495 + h, Math.sin(a) * r * 0.95 - 0.012]; }), 0, 0, 0, 0, 0, 0, null, { uvs: [0.5, 0.08] });
    // sleeves: hanging from the shoulder's point, a little bent
    (o.sleeves || []).forEach((s) => B.geo(m, skin(T, 22, 22, (u, v) => { const a = -u * PI * 2 * 1, wd = o.wide || 0, r0 = mix(0.072, 0.052 + wd * 0.06, v) * (1 + 0.07 * Math.sin(v * 34 + a * 2) * (1 - v * 0.4)), y = 1.44 - v * 0.56, x = s * (0.178 + 0.075 * Math.sin(v * 1.9)), z = -0.004 + 0.05 * v * v; return [x + Math.cos(a) * r0 * (0.85 + 0.15 * v), y + Math.cos(a) * s * 0.055 * (1 - v), z + Math.sin(a) * r0 * 1.12]; }, true), 0, 0, 0, 0, 0, 0, null, { uvs: [0.4, 0.6] }));
    if (o.cuff) (o.sleeves || []).forEach((s) => B.geo(o.cuff, skin(T, 22, 3, (u, v) => { const a = -u * PI * 2, t = 0.86 + v * 0.15, r = 0.06 + (o.wide || 0) * 0.062; return [s * (0.178 + 0.075 * Math.sin(t * 1.9)) + Math.cos(a) * r, 1.44 - t * 0.56, -0.004 + 0.05 * t * t + Math.sin(a) * r * 1.12]; }, true), 0, 0, 0, 0, 0, 0, null, { uvs: [0.4, 0.09] }));
    // the tacking: long white stitches where it is not sewn yet
    if (o.tack) { for (let i = 0; i < 16; i++) { const y = 1.36 - i * 0.05; if (y < o.hem + 0.06) break; const v = (y1 - y) / (y1 - o.hem); for (const u of [0.045, 0.955]) { const p = F(ang(u, v), y, 0.007); B.box('linen', 0.0045, 0.026, 0.0045, p[0], p[1], p[2], 0, 0, 0, { col: [1.25, 1.25, 1.25] }); } } for (let i = 0; i < 9; i++) { const a = -PI * 0.42 + i * 0.32; B.box('linen', 0.022, 0.0045, 0.0045, 0.196 + 0.012, 1.36 + Math.sin(a) * 0.058, Math.cos(a) * 0.058, 0, a, 0, { col: [1.25, 1.25, 1.25] }); } }
  }
  // clothes on hangers along a rail: [x, colour, length]
  function hung(B, x, y, z, m, l, w) { const T = B.T; B.tube('iron', [[x, y - 0.06, z], [x, y - 0.01, z], [x, y + 0.02, z + 0.012], [x, y + 0.028, z]], 0.004, { n: 8, seg: 5 }); B.tube('oak', [[x, y - 0.13, z - w], [x, y - 0.075, z - w * 0.4], [x, y - 0.06, z], [x, y - 0.075, z + w * 0.4], [x, y - 0.13, z + w]], 0.012, { n: 14, seg: 6 });
    const ph = B.R() * 6; B.geo(m, skin(T, 36, 16, (u, v) => { const a = -u * PI * 2, c = Math.cos(a), s = Math.sin(a), sh = clamp(v / 0.13), d = (0.028 + 0.022 * v) * (0.4 + 0.6 * sh), ww = w * (0.32 + 0.72 * Math.sqrt(sh)) * (1 + 0.1 * v); return [x + c * d * (1 + 0.5 * v * Math.sin(s * 11 + ph)) + 0.016 * v * Math.sin(s * 7 + ph), y - 0.065 - l * v - 0.03 * (1 - sh) * 0 , z + s * ww]; }, true), 0, 0, 0, 0, 0, 0, null, { uvs: [w * 4, l] });
    for (const q of [-1, 1]) B.geo(m, skin(T, 12, 8, (u, v) => { const a = -u * PI * 2; return [x + Math.cos(a) * 0.036, y - 0.14 - v * Math.min(0.55, l * 0.75), z + q * (w * 0.98 + 0.035 + 0.035 * v) + Math.sin(a) * 0.042]; }, true), 0, 0, 0, 0, 0, 0, null, { uvs: [0.25, 0.5] }); }
  // a stuffed cushion, square, its corners drawn out
  const pillow = (B, m, x, y, z, w, d, rx, rz) => B.geo(m, skin(B.T, 36, 14, (u, v) => { const a = -u * PI * 2, c = Math.cos(a), q = Math.sin(a), t = v * PI, e = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(q), 5), 0.2), f = Math.sin(t), g = Math.pow(f, 0.55) * (1 + 0.06 * (e - 1)); return [c * e * g * w / 2, q * e * g * w / 2, Math.cos(t) * d / 2 * (1 - 0.25 * Math.pow(f, 6))]; }, true), x, y, z, rx, 0, rz, null, { uvs: [1.2, 0.5] });
  const spool = (B, x, y, z, m, s) => { s = s || 1; B.lathe('pale', [[0, 0], [0.02 * s, 0], [0.02 * s, 0.006 * s], [0.009 * s, 0.01 * s], [0.009 * s, 0.05 * s], [0.02 * s, 0.054 * s], [0.02 * s, 0.06 * s], [0, 0.06 * s]], x, y, z, 12); B.lathe(m, [[0.009 * s, 0.009 * s], [0.0175 * s, 0.013 * s], [0.0185 * s, 0.03 * s], [0.0175 * s, 0.047 * s], [0.009 * s, 0.051 * s]], x, y, z, 14); };
  function shears(B, x, y, z, ry, s) { B.tilt(x, y, z, 0, ry, 0, () => { const T = B.T; for (const q of [-1, 1]) B.tilt(0, 0.004 * (q + 1), 0, 0, q * 0.17, 0, () => { const sh = new T.Shape(); sh.moveTo(0, -0.012); sh.lineTo(0.17, -0.003 * q); sh.lineTo(0.165, 0.004); sh.lineTo(0, 0.013); sh.lineTo(-0.03, 0.008); sh.lineTo(-0.03, -0.008); sh.closePath(); const g = new T.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.001, bevelSegments: 1 }); g.rotateX(-PI / 2); B.geo('steel', g, 0, 0, 0, 0, 0, 0, null, { box: true }); B.tube('black', [[-0.028, 0.002, 0], [-0.06, 0.002, q * -0.006], [-0.085, 0.002, q * -0.004]], 0.006, { n: 8, seg: 7 }); B.tor('black', 0.026, 0.0062, -0.108, 0.002, q * -0.008, PI / 2, 0, 0, null, { sc: [1.25, 0.8, 1], seg: 22 }); }); B.cyl('brass', 0.006, 0.006, 0.014, 0, 0.007, 0); }, s ? [s, s, s] : null); }

  // the loom: four posts, the warp from the beam behind over the breast beam to the cloth beam, heddles, the beater, treadles; the tier's cloth on it
  function loom(B) {
    const w = 1.5, m = 'oak', X = w / 2; for (const s of [-1, 1]) { B.box(m, 0.085, 1.78, 0.11, s * X, 0.89, -0.5); B.box(m, 0.085, 1.0, 0.11, s * X, 0.5, 0.52); B.box(m, 0.075, 0.12, 1.14, s * X, 0.86, 0.01); B.box(m, 0.075, 0.12, 1.14, s * X, 0.2, 0.01); B.box(m, 0.075, 0.1, 0.8, s * X, 1.74, -0.2); B.box(m, 0.07, 0.07, 0.2, s * X, 0.035, 0.52); B.box(m, 0.05, 0.98, 0.075, s * (X - 0.1), 1.24, 0.2, -0.05); }
    B.box(m, w + 0.1, 0.12, 0.1, 0, 1.76, -0.5); B.box(m, w + 0.1, 0.12, 0.09, 0, 1.74, 0.17); B.box(m, w, 0.1, 0.07, 0, 0.2, -0.5); B.cyl(m, 0.055, 0.055, w + 0.16, 0, 0.98, 0.54, 0, 0, PI / 2); B.cyl(m, 0.045, 0.045, w + 0.24, 0, 0.55, 0.52, 0, 0, PI / 2); B.cyl('linen', 0.1, 0.1, w - 0.26, 0, 0.92, -0.56, 0, 0, PI / 2, { seg: 22 }); B.cyl(m, 0.04, 0.04, w + 0.2, 0, 0.92, -0.56, 0, 0, PI / 2);
    B.cyl('tier', 0.092, 0.092, w - 0.28, 0, 0.55, 0.52, 0, 0, PI / 2, { seg: 22 }); for (let i = 0; i < 5; i++) B.cyl(m, 0.012, 0.012, 0.24, X + 0.13, 0.55, 0.52, i * PI / 5, 0, 0, { seg: 6 });
    // (the woven cloth: from the beater over the breast beam and down to its roll, with a border and stripes)
    const way = (v) => v < 0.55 ? [1.035 + 0.003 * v, mix(0.26, 0.54, v / 0.55)] : v < 0.7 ? [1.036 - 0.056 * (1 - Math.cos((v - 0.55) / 0.15 * PI / 2)), 0.54 + 0.057 * Math.sin((v - 0.55) / 0.15 * PI / 2)] : [mix(0.98, 0.6, (v - 0.7) / 0.3), mix(0.597, 0.606, (v - 0.7) / 0.3)];
    const web = (mm, x0, x1, off, v0, v1) => B.geo(mm, skin(B.T, 6, 30, (u, v) => { const q = way(mix(v0, v1, v)); return [mix(x0, x1, u), q[0] + off, q[1] + off]; }), 0, 0, 0, 0, 0, 0, null, { uvs: [Math.abs(x1 - x0), 0.75 * (v1 - v0)] }); web('tier', -X + 0.15, X - 0.15, 0, 0, 1); for (const q of [[-0.56, 0.035], [-0.5, 0.012], [0.525, 0.035], [0.488, 0.012]]) web('tier2', q[0], q[0] + q[1], 0.0015, 0, 1); for (const v of [0.16, 0.2, 0.76, 0.84, 0.88]) web('tier2', -X + 0.15, X - 0.15, 0.0022, v, v + 0.018);
    for (let i = 0; i < 64; i++) { const x = -X + 0.16 + (w - 0.32) * i / 63, up = i % 2 ? 0.05 : -0.05; B.tube('linen', [[x, 1.0, -0.55], [x, 1.03 + up, -0.12], [x, 1.036, 0.27]], 0.0021, { n: 3, seg: 4 }); }
    for (const z of [-0.07, -0.17]) { const q = z < -0.1 ? 0.05 : -0.05; for (const y of [1.36, 0.74]) B.box(m, w - 0.24, 0.035, 0.022, 0, y + q, z); for (let i = 0; i < 48; i++) B.box('linen', 0.0028, 0.6, 0.0028, -X + 0.18 + (w - 0.36) * i / 47, 1.05 + q, z); for (const s of [-1, 1]) B.cyl('linen', 0.004, 0.004, 0.38 - q, s * 0.45, 1.55 + q / 2, z, 0, 0, 0, { seg: 5 }); }
    B.box(m, w - 0.12, 0.075, 0.05, 0, 0.99, 0.245, -0.05); B.box(m, w - 0.12, 0.06, 0.05, 0, 1.2, 0.235, -0.05); for (let i = 0; i < 56; i++) B.box('pale', 0.003, 0.15, 0.012, -X + 0.17 + (w - 0.34) * i / 55, 1.1, 0.24, -0.05); B.lathe('dark', [[0, -0.15], [0.008, -0.14], [0.022, -0.06], [0.024, 0], [0.022, 0.06], [0.008, 0.14], [0, 0.15]], 0.18, 1.058, 0.4, 14, 0, 0, PI / 2 + 0.1, { sc: [0.7, 1, 1.2] });
    for (const x of [-0.18, 0.02, 0.22]) B.box(m, 0.075, 0.03, 0.8, x, 0.13, 0.02, 0.1);
    B.bench(0, 1.02, 1.1, 0, m, 0.5);
  }

  const TP = {};
  TP.loom = (B) => B.at(-2.95, 0, -2.95, 0.42, () => loom(B));
  // the case of cloth behind the hero, the tall one by the fitting corner (rows: the lowest so many)
  TP.lowCase = (B, rows) => clothCase(B, -0.27, 2.5, [[0.42, [['r', ['brown', 'green', 'linen']], ['f', 0.72, 4, ['linen']], ['r', ['tier', 'tier2', 'tier']], ['f', 0.66, 4, ['blue', 'blue', 'violet']]]], [0.36, [['f', 0.7, 4, ['tier', 'tier2']], ['r', ['red', 'ochre']], ['f', 0.74, 4, ['green', 'green', 'brown']], ['r', ['linen', 'violet']]]], [0.36, [['r', ['blue', 'linen']], ['f', 0.68, 4, ['ochre', 'ochre', 'red']], ['f', 0.6, 3, ['linen', 'tier']], ['f', 0.72, 4, ['red']]]], [0.36, [['f', 0.7, 4, ['violet', 'blue']], ['r', ['green', 'tier']], ['r', ['ochre', 'brown']], ['f', 0.62, 3, ['linen', 'brown']]]]].slice(0, rows || 4), 0.44);
  TP.tallCase = (B, rows) => clothCase(B, 5.45, 1.75, [[0.44, [['r', ['linen', 'linen', 'brown']], ['f', 0.7, 4, ['red', 'red', 'violet']], ['r', ['tier2', 'green', 'tier']]]], [0.4, [['f', 0.74, 4, ['ochre', 'linen']], ['r', ['blue', 'violet']], ['f', 0.7, 4, ['tier', 'tier', 'tier2']]]], [0.4, [['r', ['red', 'red']], ['f', 0.66, 4, ['blue', 'green']], ['r', ['linen', 'ochre']]]], [0.4, [['f', 0.6, 3, ['brown', 'linen']], ['f', 0.7, 4, ['green']], ['r', ['violet', 'tier']]]]].slice(0, rows || 4), 0.44);
  // on top of the low case: hat boxes
  TP.hatBoxes = (B) => { for (const [x, r, h, m] of [[-1.1, 0.19, 0.2, 'red'], [-0.62, 0.16, 0.16, 'ochre'], [-1.08, 0.15, 0.14, 'blue']]) { const y = x === -1.08 ? 1.905 : 1.7; B.lathe(m, [[0, 0], [r, 0], [r, h * 0.7], [r * 1.05, h * 0.7], [r * 1.05, h], [r * 1.02, h * 1.02], [0, h * 1.04]], x, y, TZ + 0.34, 26); } };
  // the window: linen curtains gathered to the sides on an iron rod; cushions on the seat, a coat length thrown over its end
  TP.curtains = (B, m) => { const W = WIN; for (const s of [-1, 1]) B.curtain(W.x + s * (W.w / 2 + 0.02), 2.44, TZ + 0.24, 0.42, 1.72, m || 'linen', { tie: 0.62, folds: 44, amp: 0.03 }); B.cyl('iron', 0.014, 0.014, W.w + 0.7, W.x, 2.45, TZ + 0.24, 0, 0, PI / 2); for (const s of [-1, 1]) { B.sph('iron', 0.03, W.x + s * (W.w / 2 + 0.36), 2.45, TZ + 0.24); B.tor('red', 0.1, 0.016, W.x + s * (W.w / 2 + 0.02), 1.37, TZ + 0.24, PI / 2, 0, 0, null, { sc: [1.15, 0.55, 1] }); } };
  TP.seat = (B) => { const W = WIN, y0 = W.y - W.h / 2;
    B.box('red', W.w + 0.2, 0.075, 0.42, W.x, y0 - 0.06, TZ + 0.26, 0, 0, 0, { col: [0.95, 0.95, 0.95] }); for (const s of [-1, 1]) B.cyl('red', 0.038, 0.038, W.w + 0.2, W.x, y0 - 0.06, TZ + 0.26 + s * 0.21, 0, 0, PI / 2, { seg: 12 }); pillow(B, 'ochre', W.x + 0.9, y0 + 0.17, TZ + 0.2, 0.38, 0.17, -0.3, 0.1); pillow(B, 'blue', W.x - 0.86, y0 + 0.16, TZ + 0.21, 0.36, 0.16, -0.35, -0.12); folded(B, W.x + 0.25, y0 - 0.02, TZ + 0.1, 0.4, 0.3, 0.13, 3, ['tier', 'linen', 'tier2']); };
  // the rail of finished clothes on the left (n: so many of them)
  TP.rail = (B, n) => {
    B.cyl('oak', 0.018, 0.018, 1.75, -4.95, 1.72, -2.9, 0, 0, PI / 2); for (const s of [-1, 1]) { B.box('oak', 0.05, 1.75, 0.05, -4.95 + s * 0.88, 0.875, -2.9); B.box('oak', 0.06, 0.05, 0.6, -4.95 + s * 0.88, 0.03, -2.9); }
    [['violet', 1.1], ['brown', 0.8], ['green', 1.0], ['linen', 0.75], ['red', 1.15], ['blue', 0.85], ['ochre', 0.8]].slice(0, n || 7).forEach((q, i) => hung(B, -5.65 + i * 0.235, 1.72, -2.9, q[0], q[1], 0.2)); };
  // skeins of dyed yarn on a rod between the posts over the window's right
  TP.skeins = (B) => {
    B.cyl('dark', 0.013, 0.013, 1.9, 5.42, 2.36, TZ + 0.62, 0, 0, PI / 2); ['red', 'ochre', 'green', 'tier', 'blue', 'violet', 'linen', 'brown'].forEach((m, i) => { const x = 4.66 + i * 0.215, z = TZ + 0.62; for (let k = 0; k < 9; k++) { const a = k * 2.4, w = 0.008 + 0.046 * ((k * 3) % 7) / 6; B.tube(m, [[x - w * 0.5, 2.37, z], [x - w, 2.2, z + Math.sin(a) * 0.02], [x - w * 0.95, 1.98, z + Math.sin(a) * 0.026], [x, 1.9 - 0.012 * (k % 3), z + Math.sin(a) * 0.02], [x + w * 0.95, 1.98, z + Math.cos(a) * 0.026], [x + w, 2.2, z + Math.cos(a) * 0.02], [x + w * 0.5, 2.37, z]], 0.0125, { n: 22, seg: 6, closed: true }); } B.tor(m, 0.038, 0.012, x, 2.27, z, PI / 2, 0, 0, null, { sc: [1.2, 0.8, 1.6] }); }); };
  // the fitting corner: a tall glass in a frame, a round step to stand on, a curtain on a rail
  TP.fitting = (B) => {
    B.tilt(8.0, 0, -3.2, -0.07, -0.55, 0, () => { B.box('dark', 0.07, 1.85, 0.05, -0.36, 0.98, 0); B.box('dark', 0.07, 1.85, 0.05, 0.36, 0.98, 0); B.box('dark', 0.79, 0.09, 0.05, 0, 1.9, 0); B.box('dark', 0.79, 0.08, 0.05, 0, 0.12, 0); B.box('dark', 0.66, 1.76, 0.015, 0, 1.0, -0.02); }); B.lathe('oak', [[0, 0], [0.46, 0], [0.47, 0.03], [0.44, 0.05], [0.44, 0.13], [0.47, 0.145], [0.465, 0.165], [0.44, 0.17]], 6.7, 0, -1.75, 40); B.geo('green', new B.T.CylinderGeometry(0.45, 0.45, 0.012, 40), 6.7, 0.166, -1.75, 0, 0, 0, null, { box: true });
  };
  TP.corner = (B) => B.curtain(8.85, 2.4, -3.0, 0.9, 2.36, 'green', { folds: 26, amp: 0.045, rod: 'brass' });
  function* tThings(B) { const Q = TP; Q.loom(B); yield; Q.lowCase(B); yield; Q.tallCase(B); yield; Q.hatBoxes(B); Q.curtains(B); Q.seat(B); yield; Q.rail(B); yield; Q.skeins(B); Q.fitting(B); Q.corner(B); }
  // the half-made coat of the tier's cloth: one sleeve in, one still to come, tacked down the front; a measuring tape round the neck
  TP.coat = (B) => B.at(FORM[0], 0, FORM[1], FORM[2], () => { form(B); garment(B, 'tier', { hem: 0.5, flare: 0.1, folds: 8, gap: 0.2, lapel: 0.5, trim: 'tier2', collar: 'tier2', sleeves: [-1], cuff: 'tier2', tack: true }); for (const s of [-1, 1]) B.tube('ochre', [[s * 0.066, 1.53, -0.05], [s * 0.082, 1.53, 0.02], [s * 0.074, 1.49, 0.09], [s * 0.072, 1.38, 0.146], [s * 0.074, 1.25, 0.146], [s * 0.07, 1.12 - s * 0.05, 0.137]], 0.0085, { n: 26, seg: 6 }); });
  TP.robe = (B) => B.at(ROBE[0], 0, ROBE[1], ROBE[2], () => { form(B); garment(B, 'red', { hem: 0.1, flare: 0.16, folds: 7, deep: 0.03, gap: 0.05, lapel: 0.35, trim: 'ochre', belt: 'black', collar: 'ochre', sleeves: [-1, 1], cuff: 'ochre', wide: 0.6 }); });
  function* tForms(B) { TP.coat(B); yield; TP.robe(B); yield; }
  const onTable = (fn) => (B) => bench(B, 'tailoring', () => fn(B, TOP.tailoring));
  // the cutting table: wide enough to lay a coat out on
  TP.table = onTable((B, h) => {
      B.table(0.55, 0.36, 1.42, 1.06, h, 'square', 'oak'); B.box('oak', 1.4, 0.03, 1.04, 0.55, h - 0.0175, 0.36, 0, 0, 0, { col: [0.75, 0.75, 0.75] }); });
  TP.pattern = onTable((B, h) => {
      // the pattern: a sheet of paper with a sleeve and a back drawn on it, the cloth it is for under it, the shears, chalk
      B.box('tier', 0.56, 0.008, 0.4, 0.33, h + 0.004, 0.6, 0, 0.04, 0); B.box('paper', 0.42, 0.0022, 0.3, 0.32, h + 0.0092, 0.6, 0, -0.05, 0); for (const L of [[[0.15, 0.5], [0.151, 0.501], [0.151, 0.69], [0.153, 0.691], [0.25, 0.7], [0.251, 0.699], [0.262, 0.655], [0.31, 0.63], [0.34, 0.632], [0.342, 0.63], [0.342, 0.52], [0.34, 0.518], [0.27, 0.51], [0.21, 0.525], [0.152, 0.5], [0.15, 0.5]], [[0.37, 0.52], [0.371, 0.519], [0.47, 0.505], [0.471, 0.507], [0.48, 0.67], [0.478, 0.672], [0.43, 0.695], [0.385, 0.68], [0.383, 0.678], [0.37, 0.52]], [[0.2, 0.55], [0.2, 0.67]], [[0.425, 0.53], [0.43, 0.67]]]) B.tube('black', L.map((p) => [p[0], h + 0.0108, p[1]]), 0.0011, { n: 90, seg: 4 }); });
  TP.shears = onTable((B, h) => { shears(B, 0.02, h + 0.004, 0.62, 1.95, 1.05); B.box('linen', 0.034, 0.008, 0.02, 0.1, h + 0.004, 0.5, 0, 0.5, 0, { col: [1.3, 1.3, 1.3] }); B.box('blue', 0.03, 0.008, 0.02, 0.06, h + 0.004, 0.475, 0, -0.3, 0); });
  // a stand of thread on pegs, a pin cushion, folded lengths waiting at the far end, two candles
  TP.threads = onTable((B, h) => {
      for (let r = 0; r < 3; r++) { B.box('dark', 0.07, 0.028 + r * 0.035, 0.44, 0.86 + r * 0.07, h + 0.014 + r * 0.0175, 0.62); ['red', 'ochre', 'green', 'blue', 'tier', 'violet', 'linen', 'brown'].forEach((m, i) => spool(B, 0.86 + r * 0.07, h + 0.028 + r * 0.035, 0.44 + i * 0.052, ['red', 'ochre', 'green', 'blue', 'tier', 'violet', 'linen', 'brown'][(i * 3 + r * 2) % 8], 1.05)); } });
  TP.pins = onTable((B, h) => {
      B.sph('red', 0.05, 0.66, h + 0.028, 0.74, [1, 0.62, 1], { seg: 18 }); for (let i = 0; i < 12; i++) { const a = i * 2.4, q = Math.sqrt(i / 12) * 0.032; B.cyl('steel', 0.0008, 0.0008, 0.03, 0.66 + Math.cos(a) * q, h + 0.066, 0.74 + Math.sin(a) * q, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3, { seg: 4 }); B.sph(['linen', 'ochre', 'blue'][i % 3], 0.0034, 0.66 + Math.cos(a) * q * 1.14, h + 0.081, 0.74 + Math.sin(a) * q * 1.14, null, { seg: 6 }); } });
  TP.lengths = onTable((B, h) => {
      folded(B, 0.95, h, -0.12, 0.42, 0.3, 0.16, 5, ['linen', 'tier', 'violet', 'tier2', 'ochre']); });
  TP.candles = onTable((B, h) => { B.candle(0.72, h, -0.06, 0.13, 'stick'); B.candle(1.17, h, 0.32, 0.11, 'stick'); });
  // a stool beside it, folded cloth on it
  TP.stool = (B) => { B.stool(-0.72, -1.3, 0.46, 'oak'); folded(B, -0.72, 0.46, -1.42, 0.26, 0.24, 0.07, 2, ['green', 'linen']); };
  function* tBench(B) { const Q = TP; Q.table(B); Q.pattern(B); Q.shears(B); Q.threads(B); Q.pins(B); Q.lengths(B); Q.candles(B); yield; Q.stool(B); yield; }
  // the evening over the roofs: a low sun, warm; the glass a little uneven
  function town(T) {
    const t = tex(T, 512, 360, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fb0cc'); g.addColorStop(0.35, '#d9d3bd'); g.addColorStop(0.6, '#ffe2a6'); g.addColorStop(0.72, '#ffd488'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const s = x.createRadialGradient(w * 0.3, h * 0.55, 4, w * 0.3, h * 0.55, w * 0.42); s.addColorStop(0, 'rgba(255,250,225,1)'); s.addColorStop(0.12, 'rgba(255,238,190,0.85)'); s.addColorStop(1, 'rgba(255,220,150,0)'); x.fillStyle = s; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const y = h * (0.12 + 0.045 * i), a = x.createLinearGradient(0, y - 8, 0, y + 8); a.addColorStop(0, 'rgba(255,240,215,0)'); a.addColorStop(0.5, 'rgba(255,244,225,0.28)'); a.addColorStop(1, 'rgba(255,240,215,0)'); x.fillStyle = a; x.fillRect((i * 137) % w - 60, y - 8, 190, 16); }
      const hill = (c, y0, k, q) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 4) x.lineTo(i, h * (y0 - k * (0.5 + 0.35 * Math.sin(i * 0.011 + q) + 0.15 * Math.sin(i * 0.037 + q * 3)))); x.lineTo(w, h); x.fill(); }; hill('#c9b48c', 0.74, 0.1, 1); hill('#a08a68', 0.8, 0.08, 4);
      const roof = (cx, y, ww, hh, a, b) => { x.fillStyle = b; x.fillRect(cx - ww * 0.42, y, ww * 0.84, h); x.fillStyle = a; x.beginPath(); x.moveTo(cx - ww / 2, y + 3); x.lineTo(cx - ww * 0.3, y - hh); x.lineTo(cx + ww * 0.3, y - hh); x.lineTo(cx + ww / 2, y + 3); x.fill(); x.fillStyle = 'rgba(255,214,140,0.85)'; for (let i = 0; i < 2; i++) x.fillRect(cx - ww * 0.22 + i * ww * 0.3, y + 16, ww * 0.1, 13); x.fillStyle = a; x.fillRect(cx + ww * 0.12, y - hh - 16, 9, 20); };
      [[40, 0.82, 120, 34, '#7a4a38', '#b09a78'], [150, 0.86, 110, 30, '#6a4436', '#a08a6c'], [262, 0.83, 130, 38, '#814e3a', '#b8a180'], [380, 0.87, 120, 30, '#6c4638', '#a89272'], [478, 0.83, 110, 36, '#784a3a', '#b09876']].forEach((q) => roof(q[0], h * q[1], q[2], q[3], q[4], q[5]));
      for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,255,240,' + 0.035 * Math.abs(Math.sin(i * 7)) + ')'; x.fillRect((i * 89) % w, 0, 12, h); } });
    const me = new T.Mesh(new T.PlaneGeometry(WIN.w, WIN.h), new T.MeshBasicMaterial({ map: t, fog: false })); me.position.set(WIN.x, WIN.y, TZ + 0.02); return me;
  }
  // the sun through the panes: their pattern on the boards, and two thin sheets of light from the window down to it
  function sunlight(T) {
    const c = tex(T, 256, 128, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.filter = 'blur(3px)'; x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) x.fillRect(12 + i * 59, 8 + j * 38.5, 53, 33.5); });
    const L = -1.35, z0 = TZ + 1.0, z1 = TZ + 3.35, xa = WIN.x - WIN.w / 2, xb = WIN.x + WIN.w / 2, g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([xa + L * 1.75, 0.02, z1, xb + L * 1.75, 0.02, z1, xb + L * 0.5, 0.02, z0, xa + L * 0.5, 0.02, z0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }, a = new T.Mesh(g, AFKPost.beam(new T.MeshBasicMaterial(Object.assign({ map: c, color: 0x4a3218 }, add)))); a.renderOrder = 2;
    const s = tex(T, 128, 64, (x, w, h) => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = i / w * 4 % 1, v = j / h, k = sm(0, 0.14, u) * sm(1, 0.86, u) * sm(0, 0.5, v) * (1 - 0.25 * v) * 255, q = (j * w + i) * 4; d.data[q] = d.data[q + 1] = d.data[q + 2] = k; d.data[q + 3] = 255; } x.putImageData(d, 0, 0); });
    const P = [], UV = [], I = []; [0.25, 0.6, 0.92].forEach((f, n) => { const y = mix(WIN.y - WIN.h / 2, WIN.y + WIN.h / 2, f), l = mix(0.5, 1.75, f), z = mix(z0, z1, f), k = n * 4; P.push(xa + L * l, 0.03, z, xb + L * l, 0.03, z, xb, y, TZ + 0.1, xa, y, TZ + 0.1); UV.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const h = new T.BufferGeometry(); h.setAttribute('position', new T.Float32BufferAttribute(P, 3)); h.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); h.setIndex(I); const b = new T.Mesh(h, AFKPost.beam(new T.MeshBasicMaterial(Object.assign({ map: s, color: 0x140e07, side: T.DoubleSide }, add)))); b.renderOrder = 3; return [a, b];
  }
  function glass(T) {   // (what the fitting glass shows: the room behind us, dim and out of focus)
    const t = tex(T, 64, 160, (x, w, h) => { const g = x.createLinearGradient(0, 0, w * 0.5, h); g.addColorStop(0, '#8e806a'); g.addColorStop(0.45, '#c8b48e'); g.addColorStop(0.62, '#7c6a52'); g.addColorStop(1, '#54402c'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.filter = 'blur(5px)'; x.fillStyle = 'rgba(255,238,200,0.75)'; x.fillRect(8, 26, 20, 46); x.fillStyle = 'rgba(70,46,30,0.6)'; x.fillRect(38, 36, 16, 78); });
    return new T.Mesh(new T.PlaneGeometry(0.66, 1.72), new T.MeshBasicMaterial({ map: t }));
  }

  SC.REGIONS.afkLoom = {
    name: 'The Tailor\'s Shop',
    look: { fog: 0x2a2016, near: 6, far: 34 },
    build: function* (K) {
      const T = K.T, Q = order(T_PROPS), root = new T.Group();
      const M = yield* window.AFKJoinery.mats(K, T_MATS); const C = { oak: [0.74, 0.54, 0.37], plaster: [0.84, 0.79, 0.7], linen: [0.74, 0.69, 0.59], red: [0.3, 0.045, 0.045], green: [0.09, 0.17, 0.1], blue: [0.07, 0.12, 0.22], ochre: [0.52, 0.32, 0.1], brown: [0.23, 0.15, 0.1], violet: [0.17, 0.09, 0.21] }; for (const k in C) M[k].m.color.setRGB(...C[k]);
      M.floor = { m: M.oak.m.clone(), s: M.oak.s }; M.floor.m.color.setRGB(0.56, 0.4, 0.29); M.floor.m.roughness = 1.5; const met = (n, c, r) => { M[n] = { m: new T.MeshStandardMaterial({ color: new T.Color(...c), roughness: r, metalness: 0.85, envMap: K.envTex(), envMapIntensity: 1.5, vertexColors: true }), s: [1, 1] }; }; met('iron', [0.26, 0.25, 0.25], 0.5); met('steel', [0.72, 0.73, 0.75], 0.3); met('brass', [0.86, 0.62, 0.28], 0.3);   // (small things here: plain metal, no picture to paint)
      for (const k of ['linen', 'red', 'green', 'blue', 'ochre', 'brown', 'violet']) M[k] = { m: M[k].m, s: [0.11, 0.11] };   // (the weave as on the bench)
      M.tier = { m: M.linen.m.clone(), s: M.linen.s }; M.tier2 = { m: M.linen.m.clone(), s: M.linen.s }; LIVE = { M, root, name: 'tailor' }; dye();
      const part = builder(K, M, 'tailor'); yield* part('shell', 601, tShell); yield* part('things', 602, tThings); yield* part('forms', 603, tForms); yield* part('bench', 604, tBench);
      if (window.AFKBenchWork) yield* window.AFKBenchWork.place(K, 'tailoring');
      const rug = carpet(T, 3.7, 2.15, ['#5a1a1a', '#26334a', '#b59a68', '#1c1a22'], 611); yield; K.upload(rug.children[0].material.map); K.add(rug, { at: [1.15 * U, 0, -0.35 * U], rot: 0.05 }); yield;
      root.name = 'tailor:light'; root.scale.setScalar(U); root.add(town(T)); yield; sunlight(T).forEach((m) => root.add(m));
      const gl = glass(T); gl.position.set(8.0, 1.0, -3.2); gl.rotation.order = 'YXZ'; gl.rotation.set(-0.07, -0.55, 0); gl.translateZ(0.012); root.add(gl);
      const p = (x, z) => place('tailoring', x, z), a = YAW + 0.17, c1 = p(0.72, -0.06), c2 = p(1.17, 0.32), tb = p(0.55, 0.36), h = TOP.tailoring;
      root.add(shade(T, [[tb[0], tb[1], 1.45, 1.1, a], [-0.27, TZ + 0.34, 2.6, 0.7], [5.45, TZ + 0.34, 1.9, 0.7], [WIN.x, TZ + 0.3, 2.9, 0.75], [FORM[0], FORM[1], 0.75, 0.75], [ROBE[0], ROBE[1], 0.85, 0.85], [-2.95, -2.95, 1.75, 1.35, 0.42], [-2.53, -2.02, 1.2, 0.4, 0.42], [2.35, -2.3, 0.62, 0.62], [4.35, -3.15, 1.0, 1.0], [7.0, -2.9, 0.85, 0.85, -0.5], [6.7, -1.75, 1.05, 1.05], [-4.95, -2.9, 1.8, 0.6], [-0.72, -1.3, 0.45, 0.45]])); yield;
      const cd = [[c1[0], h + 0.182 + 0.13, c1[1]], [c2[0], h + 0.182 + 0.11, c2[1]]], fl = sparks(T, cd.map((q) => [q[0], q[1], q[2], 0.021, 0])); root.add(fl); K.add(root, { receive: false }); yield;
      const gs = cd.map((q) => K.glowAt(q[0] * U, (q[1] + 0.02) * U, q[2] * U, 0.26, 0xffb060, 0.42)); K.glowAt((WIN.x - 0.4) * U, (WIN.y + 0.05) * U, (TZ + 0.3) * U, 2.1, 0xffdc9c, 0.12);
      K.light((WIN.x - 0.3) * U, 1.75 * U, (TZ + 1.15) * U, 0xffdca4, 2.6, 5.2, 0); K.light(cd[0][0] * U, (cd[0][1] + 0.22) * U, (cd[0][2] + 0.1) * U, 0xffb468, 0.55, 1.9, 0.07);
      K.light(-2.3 * U, 1.9 * U, (TZ + 1.7) * U, 0xffc890, 1.1, 3.6, 0); K.light(5.9 * U, 1.9 * U, (TZ + 1.9) * U, 0xffd8a8, 1.1, 3.8, 0); yield;
      K.motes({ n: K.n(60), x0: -0.6, x1: 2.2, z0: -1.7, z1: 0.2, y0: 0.1, y1: 1.1, col: 0xffe2ac, size: 0.006 }); yield;
      K.anim((t) => { fl.material.uniforms.uT.value = t; const f = 0.4 + 0.04 * Math.sin(t * 7.1) * Math.sin(t * 2.7); gs[0].material.opacity = f; gs[1].material.opacity = 0.8 - f; });
      yield* bring(K, Q);
    }
  };

  // ==================================================================== the jeweller's workshop
  const JZ = -3.3, JX0 = -5.2, JX1 = 7.7, JH = 2.7, KILN = [2.75, -2.62], JW = { x: 4.35, y: 1.62, w: 0.78, h: 0.74 }, CAB = [-0.75, 1.62, 0.96], CTR = [-3.0, -2.55, 0.12, 0.94];
  const J_MATS = ['dark', 'oak', 'plaster', 'iron', 'steel', 'linen', 'red', 'paper', 'wax', 'black', 'leather', 'clay', 'glazed'];
  const J_PROPS = [['rl_scales', -1.12, CAB[2], JZ + 0.34, 0.12, 0.74], ['coin_chest', 4.35, 0, -2.55, -0.35, 0.95], ['vault_door', 6.0, 0, JZ + 0.04, 0, 0.95]];
  const jNear = (x, z) => 0.34 + 0.75 * bell(x, z, 1.7, -0.4, 1.9, 1.7) + 0.5 * bell(x, z, KILN[0], KILN[1] + 0.8, 1.2, 1.1) + 0.32 * bell(x, z, -2.6, -2.2, 1.5, 1.2) + 0.2 * bell(x, z, 5.0, -2.4, 1.6, 1.2);
  const onCounter = (x, z) => [CTR[0] + x * Math.cos(CTR[2]) + z * Math.sin(CTR[2]), CTR[3], CTR[1] - x * Math.sin(CTR[2]) + z * Math.cos(CTR[2])];
  // a cut stone, r its half width: 'round' (a brilliant), 'step' (an oblong with cut corners), 'drop'; flat facets
  function stone(T, kind) {
    let g; if (kind === 'step') { g = new T.LatheGeometry([[0, -0.62], [0.55, -0.28], [1, 0], [0.98, 0.07], [0.66, 0.3], [0, 0.3]].map((p) => new T.Vector2(p[0], p[1])), 8, PI / 8); g.scale(0.78, 0.9, 1.1); }
    else { g = new T.LatheGeometry([[0, -0.82], [0.62, -0.3], [1, 0], [0.99, 0.05], [0.78, 0.26], [0.55, 0.36], [0, 0.36]].map((p) => new T.Vector2(p[0], p[1])), kind === 'drop' ? 10 : 9); if (kind === 'drop') { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getZ(i) < 0) P.setXYZ(i, P.getX(i) * (1 + P.getZ(i) * 0.75), P.getY(i), P.getZ(i) * 1.75); } }
    const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
  }
  const GL = [];   // (where the stones catch the light: worked out as they are set)
  function gemAt(B, m, kind, x, y, z, r, rx, ry, rz) { const k = 0.8 + B.R() * 0.45; B.geo(m, stone(B.T, kind), x, y, z, rx || 0, ry == null ? B.R() * 6 : ry, rz || 0, r, { col: [k, k, k] }); }
  const HUE = [[0.55, 0.03, 0.05], [0.04, 0.12, 0.55], [0.03, 0.42, 0.17], [0.85, 0.6, 0.12], [0.8, 0.86, 0.95], [0.34, 0.08, 0.45]];   // (g0 .. g5: ruby, sapphire, emerald, topaz, diamond, amethyst)

  function gems(M, T, env) {
    const jewel = (c) => ({ m: new T.MeshStandardMaterial({ color: new T.Color(...c), emissive: new T.Color(...c.map((v) => v * 0.3)), roughness: 0.06, metalness: 0.25, envMap: env, envMapIntensity: 2.6, vertexColors: true }), s: [1, 1] }); M.gem = jewel(GEM[0]); HUE.forEach((c, i) => { M['g' + i] = jewel(c); });
  }
  // the globe's skin of glass; the gathered light (a picture); the fire in the furnace's mouth, melted gold in the crucible
  function globe(T, env) { const m = new T.Mesh(new T.SphereGeometry(0.098, 36, 24), new T.MeshStandardMaterial({ color: 0xbfd4d8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.26, envMap: env, envMapIntensity: 2.4, depthWrite: false })); m.renderOrder = 3; return m; }
  const spotLight = (T) => tex(T, 96, 96, (x, w) => { const g = x.createRadialGradient(48, 48, 2, 48, 48, 47); g.addColorStop(0, '#ffe9b8'); g.addColorStop(0.22, '#e09a4c'); g.addColorStop(0.5, '#5a3414'); g.addColorStop(0.72, '#24140a'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, w); x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgba(255,200,120,0.25)'; for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(48 + 6 * Math.sin(i * 2), 48 + 5 * Math.cos(i * 3), 20 + i * 5, 13 + i * 5, i, 0, 7); x.stroke(); } });
  // [the globe, the bright spot on the bench, the light in the globe] of a bench whose contact is at `at`
  function globeLight(T, env, at) {
    const h = TOP.jewelcrafting, on = (x, z) => { const p = place('jewelcrafting', x, z); return [p[0] + at[0] - AT.jewelcrafting[0], p[1] + at[1] - AT.jewelcrafting[1]]; }, G = on(0.55, 0.19), pp = on(0.2, 0.22), gy = h + 0.232;
    const ball = globe(T, env), spot = spotLight(T); ball.position.set(G[0], gy, G[1]);
    const add = (o) => new T.MeshBasicMaterial(Object.assign({ map: spot, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }, o)), pool = new T.Mesh(new T.PlaneGeometry(0.62, 0.42).rotateX(-PI / 2), add({ color: 0x9a7a50 })); pool.position.set(pp[0], h + 0.004, pp[1]); pool.rotation.y = YAW; pool.renderOrder = 2;
    const core = new T.Sprite(new T.SpriteMaterial({ map: spot, color: 0xffd9a0, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); core.position.set(G[0], gy, G[1]); core.scale.setScalar(0.17); return [ball, pool, core];
  }
  function mouthFire(T) { const [kx, kz] = KILN, hot = tex(T, 64, 64, (x) => { const g = x.createRadialGradient(32, 40, 2, 32, 36, 34); g.addColorStop(0, '#fff0b8'); g.addColorStop(0.3, '#ffb040'); g.addColorStop(0.62, '#e04c0c'); g.addColorStop(1, '#3a0c04'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), fire = new T.Mesh(new T.PlaneGeometry(0.44, 0.4), AFKPost.shine(new T.MeshBasicMaterial({ map: hot, fog: false }), 0.2)); fire.position.set(kx, 0.69, kz + 0.2); return fire; }
  function melted(T) { const m = new T.Mesh(new T.CircleGeometry(0.052, 24).rotateX(-PI / 2), AFKPost.shine(new T.MeshBasicMaterial({ color: 0xffb845, fog: false }), 0.3)); m.position.set(KILN[0] + 0.33, 0.565, KILN[1] + 0.28); return m; }

  // a face of old brickwork toward us: every brick its own colour, a little in or out; the mortar behind
  function bricks(B, x0, x1, y0, y1, z, ao, far) {
    B.face('cut', { to: '+z', a0: x0, a1: x1, b0: y0, b1: y1, at: z, ao: (x, y) => 0.55 * ao(x, y) }); const h = 0.078, l = 0.235; let n = 0;
    for (let y = y0 + h / 2; y < y1; y += h, n++) for (let x = x0 - (n % 2) * l / 2; x < x1; x += l) { const a = Math.max(x, x0) + 0.005, b = Math.min(x + l, x1) - 0.005; if (b - a < 0.03) continue; const q = ao((a + b) / 2, y), t = B.R(), k = q * (0.62 + 0.5 * B.R()); B.box('clay', b - a, h - 0.012, 0.05, (a + b) / 2, y, z + (B.R() - 0.5) * 0.012, 0, 0, 0, { col: t < 0.14 ? [0.22 * k, 0.2 * k, 0.21 * k] : [0.42 * k, 0.29 * k, 0.26 * k] }); }
  }
  function* jShell(B) {
    const wao = (x, y) => jNear(x, JZ + 0.7) * ramp((y + 0.2) / 0.8, 0.6) * (1 - 0.45 * sm(1.6, 2.7, y)), W = JW;
    B.face('wall', { to: '+z', a0: JX0, a1: JX1, b0: 1.1, b1: JH, at: JZ, holes: [[W.x - W.w / 2, W.x + W.w / 2, W.y - W.h / 2, W.y + W.h / 2]], ao: wao }); yield;
    // the panelling, its rail; a cornice and posts; brick-lined stone behind the furnace
    wainscot(B, 'dark', JX0, 1.95, JZ, 1.24, 9, 1.0, (x) => 0.55 + 0.75 * jNear(x, JZ + 0.7)); wainscot(B, 'dark', 3.55, JX1, JZ, 1.24, 5, 1.0, (x) => 0.55 + 0.75 * jNear(x, JZ + 0.7)); yield;
    bricks(B, 1.95, 3.55, 0, 2.36, JZ + 0.05, (x, y) => 1.15 * ramp(1 - Math.abs(x - KILN[0]) / 1.5, 0.4) * (1 - 0.6 * sm(1.1, 2.4, y)));
    for (const x of [JX0 + 0.1, 1.95, 3.55, JX1 - 0.1]) B.box('dark', 0.2, JH, 0.2, x, JH / 2, JZ + 0.09); B.box('dark', JX1 - JX0, 0.2, 0.2, (JX0 + JX1) / 2, 2.36, JZ + 0.1); B.box('dark', JX1 - JX0, 0.06, 0.26, (JX0 + JX1) / 2, 2.23, JZ + 0.13);
    for (const x of [-1.9, 1.95, 3.55]) B.box('dark', 0.2, 0.2, 6, x, 2.52, JZ + 3); B.face('dark', { to: '-y', a0: JX0, a1: JX1, b0: JZ, b1: 5, at: JH, ao: () => 0.35 });
    for (const [to, x] of [['+x', JX0], ['-x', JX1]]) { B.face('wall', { to: to, a0: JZ, a1: 5, b0: 1.24, b1: JH, at: x, ao: () => 0.4 }); B.at(x, 0, (JZ + 5) / 2, to === '+x' ? PI / 2 : -PI / 2, () => wainscot(B, 'dark', -(5 - JZ) / 2, (5 - JZ) / 2, 0, 1.24, 9, 0.5)); }
    floor(B, JX0, JX1, JZ, 5.6, 0.19, (x, z) => jNear(x, z) * ramp((z - JZ) / 0.9, 0.5)); yield;
    // the barred window in its deep reveal
    frame(B, 'dark', W.x, W.y, JZ, W.w, W.h, 1, 2); for (let i = 0; i < 5; i++) { const x = W.x - W.w / 2 + W.w * (i + 0.5) / 5; B.cyl('iron', 0.013, 0.013, W.h + 0.1, x, W.y, JZ + 0.13, 0, 0, 0, { seg: 8 }); } for (const y of [-0.2, 0.2]) B.box('iron', W.w + 0.12, 0.035, 0.012, W.x, W.y + y, JZ + 0.145); B.box('dark', W.w + 0.4, 0.05, 0.24, W.x, W.y - W.h / 2 - 0.14, JZ + 0.13);
  }
  // a stand of dark velvet, a neck and shoulders, with a necklace on it: metal m, stones of g, its pendant
  function bust(B, x, y, z, ry, s, m, g, big) {
    B.tilt(x, y, z, 0, ry, 0, () => {
      const T = B.T, W = [[0, 0.125, 0.052], [0.05, 0.132, 0.056], [0.13, 0.13, 0.052], [0.185, 0.1, 0.045], [0.215, 0.05, 0.04], [0.25, 0.04, 0.038], [0.32, 0.038, 0.036], [0.326, 0.02, 0.02], [0.327, 0.001, 0.001]], at = (y) => { let i = 1; while (i < W.length - 1 && W[i][0] < y) i++; const a = W[i - 1], b = W[i], u = clamp((y - a[0]) / (b[0] - a[0])); return [mix(a[1], b[1], u), mix(a[2], b[2], u)]; };
      B.geo('velvet', skin(T, 30, 30, (u, v) => { const yy = v > 0.9 ? 0.32 + (v - 0.9) * 0.07 : v / 0.9 * 0.32, q = at(yy), p = round(-u * PI * 2, q[0], q[1]); return [p[0], yy, p[1]]; }, true), 0, 0, 0, 0, 0, 0, null, { uvs: [0.6, 0.35], col: [1, 1, 1] }); B.box('dark', 0.3, 0.02, 0.14, 0, -0.01, 0);
      // the chain lies round the neck and down the front in a curve; stones hang along it
      const N = 26, L = []; for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, yy = 0.235 - 0.15 * (1 - Math.pow(Math.abs(u), 2.2)) , xx = 0.074 * Math.sin(u * PI * 0.5), q = at(yy), zz = q[1] * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(xx) / q[0], 2.35)), 1 / 2.35); L.push([xx, yy, zz + 0.0045]); }
      B.tube(m, L, 0.0032, { n: 60, seg: 6 }); for (let i = 3; i <= N - 3; i += big ? 2 : 4) { const p = L[i], c = Math.abs(i / N - 0.5), r = (big ? 0.0125 : 0.009) * (1 - c); if (Math.abs(i - N / 2) < 1.5) continue; B.lathe(m, [[0, 0], [r * 1.25, 0], [r * 1.3, r * 0.5], [r * 0.9, r * 0.6]], p[0], p[1] - r * 1.4, p[2] - 0.002, 12, PI / 2 - 0.12); gemAt(B, g, 'round', p[0], p[1] - r * 1.4, p[2] + r * 0.62, r, PI / 2 - 0.12, 0, 0); }
      const p = L[N / 2], r = big ? 0.022 : 0.017; B.lathe(m, [[0, 0], [r * 1.22, 0], [r * 1.25, r * 0.4], [r * 0.95, r * 0.5]], p[0], p[1] - r * 1.7, p[2] + 0.001, 18, PI / 2 - 0.1); gemAt(B, g, big ? 'step' : 'round', p[0], p[1] - r * 1.7, p[2] + r * 0.62, r, PI / 2 - 0.1, 0, 0);
    }, [s, s, s]); const co = Math.cos(ry), si = Math.sin(ry); GL.push([x + 0.07 * si * s, y + 0.05 * s, z + 0.09 * co * s, 0.075]);
  }
  // a shallow velvet tray: rings standing in their rows (kind 'rings'), or loose stones in cells (kind 'stones')
  function tray(B, x, y, z, ry, w, d, kind, nx, nz, m, gs, rx) {
    B.tilt(x, y, z, rx || 0, ry, 0, () => {
      B.box('velvet', w, 0.014, d, 0, 0.009, 0); for (const s of [-1, 1]) { B.box('dark', w + 0.03, 0.026, 0.014, 0, 0.013, s * (d / 2 + 0.007)); B.box('dark', 0.014, 0.026, d, s * (w / 2 + 0.007), 0.013, 0); }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const cx = -w / 2 + w * (i + 0.5) / nx, cz = -d / 2 + d * (j + 0.5) / nz, g = gs[(i * 3 + j * 5) % gs.length];
        if (kind === 'rings') { if (!i) B.cyl('velvet', 0.007, 0.007, w * 0.98, 0, 0.017, cz, 0, 0, PI / 2, { seg: 8, col: [1.4, 1.4, 1.4] }); B.tor(m, 0.0115, 0.0021, cx, 0.024, cz, 0, 0, 0, null, { seg: 24 }); gemAt(B, g, 'round', cx, 0.0385, cz, 0.0066, 0, 0, 0); }
        else { gemAt(B, g, ['round', 'step', 'round', 'drop'][(i + j * 2) % 4], cx, 0.0235, cz, Math.min(w / nx, d / nz) * 0.29); if ((i * 5 + j * 3) % 4 === 0) { const c = Math.cos(ry), s = Math.sin(ry), e = Math.cos(rx || 0), f = Math.sin(rx || 0), Y = 0.03 * e - cz * f, Z = cz * e + 0.03 * f; GL.push([x + cx * c + Z * s, y + Y, z - cx * s + Z * c, 0.045]); } } }
    });
  }
  function plier(B, x, y, z, l, rz) { B.tilt(x, y, z, 0, 0, rz || 0, () => { for (const s of [-1, 1]) { B.tube('steel', [[s * 0.004, l * 0.3, 0], [s * 0.005, l * 0.12, 0], [-s * 0.004, 0, 0], [-s * 0.014, -l * 0.18, 0]], 0.0038, { n: 10, seg: 6 }); B.tube(s > 0 ? 'red' : 'red', [[-s * 0.014, -l * 0.17, 0], [-s * 0.021, -l * 0.42, 0], [-s * 0.015, -l * 0.7, 0]], 0.0052, { n: 10, seg: 7 }); } B.cyl('steel', 0.009, 0.009, 0.009, 0, 0, 0, PI / 2, 0, 0, { seg: 14 }); }); }
  const graver = (B, x, y, z, l, rx) => B.tilt(x, y, z, rx || 0, 0, 0, () => { B.lathe('oak', [[0, 0], [0.011, 0.003], [0.013, 0.012], [0.008, 0.028], [0.006, 0.045], [0.005, 0.05], [0, 0.05]], 0, 0, 0, 12); B.cyl('steel', 0.0012, 0.0024, l, 0, -l / 2, 0, 0, 0, 0, { seg: 6 }); });

  const JP = {};
  // the cabinet of little drawers behind him: some stand open, stones in them
  JP.cabinet = (B) => {
    const [cx, cw, ch] = CAB, z = JZ + 0.1, d = 0.44, nx = 8, ny = 5; B.box('dark', cw, ch - 0.13, d, cx, (ch - 0.05) / 2 + 0.04, z + d / 2); B.box('dark', cw + 0.08, 0.05, d + 0.07, cx, ch - 0.025, z + d / 2 + 0.01); B.box('dark', cw + 0.06, 0.1, d + 0.04, cx, 0.05, z + d / 2 + 0.01);
    const dw = (cw - 0.08) / nx, dh = (ch - 0.24) / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = cx - cw / 2 + 0.04 + dw * (i + 0.5), y = 0.14 + dh * (j + 0.5), out = [[2, 3, 0.16], [5, 4, 0.1], [6, 2, 0.05]].find((q) => q[0] === i && q[1] === j), o = out ? out[2] : 0, k = 0.95 + B.R() * 0.4, c = [k, k, k];
      B.box('oak', dw - 0.014, dh - 0.014, 0.022, x, y, z + d + 0.008 + o, 0, 0, 0, { col: c, grain: 0 }); B.box('oak', dw - 0.05, dh - 0.05, 0.008, x, y, z + d + 0.021 + o, 0, 0, 0, { col: [k * 0.8, k * 0.8, k * 0.8], grain: 0 }); B.sph('brass', 0.0115, x, y - 0.004, z + d + 0.037 + o, null, { seg: 10 }); B.box('paper', dw * 0.36, 0.022, 0.002, x, y + dh * 0.26, z + d + 0.0265 + o);
      if (o) { for (const s of [-1, 1]) B.box('oak', 0.01, dh - 0.05, o, x + s * (dw / 2 - 0.014), y - 0.01, z + d + o / 2); B.box('velvet', dw - 0.04, dh - 0.07, o, x, y - 0.012, z + d + o / 2); for (let q = 0; q < 7; q++) gemAt(B, ['gem', 'g0', 'g1', 'gem'][q % 4], 'round', x + (q % 3 - 1) * 0.045, y + dh / 2 - 0.037, z + d + o * (0.25 + 0.3 * Math.floor(q / 3)), 0.013); GL.push([x + 0.03, y + dh / 2 - 0.02, z + d + o * 0.6, 0.07]); } }
  };
  JP.onCabinet = (B) => { const ch = CAB[2], z = JZ + 0.1; B.box('red', 0.26, 0.035, 0.2, -0.52, ch + 0.02, z + 0.24, 0, 0.1, 0); B.box('dark', 0.24, 0.13, 0.18, -0.52, ch + 0.1, z + 0.24, 0, 0.1, 0); B.box('brass', 0.05, 0.04, 0.01, -0.51, ch + 0.11, z + 0.334, 0, 0.1, 0); B.bookstack(-0.2, ch, z + 0.24, 3, 0.9); };
  // the case on the wall over it: velvet, three necklaces behind glass
  JP.necklaces = (B) => {
    const vx = -0.72, vy = 1.86, vw = 1.3, vh = 0.6; B.box('velvet', vw, vh, 0.02, vx, vy, JZ + 0.05); for (const s of [-1, 1]) { B.box('dark', 0.06, vh + 0.1, 0.17, vx + s * vw / 2, vy, JZ + 0.1); B.box('dark', vw + 0.1, 0.06, 0.17, vx, vy + s * vh / 2, JZ + 0.1); B.box('brass', 0.014, vh - 0.04, 0.012, vx + s * vw / 6, vy, JZ + 0.18); }
    [['gold', 'g1'], ['steel', 'gem'], ['gold', 'g2']].forEach((q, i) => bust(B, vx + (i - 1) * vw / 3, vy - vh / 2 + 0.05, JZ + 0.12, 0, 1.2, q[0], q[1], i === 1)); B.box('glass', vw - 0.06, vh - 0.06, 0.004, vx, vy, JZ + 0.182, 0, 0, 0, { col: [0.6, 0.7, 0.8] }); };
  // the counter: panelled in cherry wood, brass at its foot
  JP.counter = (B) => {
    B.at(CTR[0], 0, CTR[1], CTR[2], () => { const w = 2.3, d = 0.62, h = CTR[3]; B.box('cherry', w - 0.06, h - 0.1, d - 0.08, 0, h / 2, -0.03); B.at(0, 0.08, 0, 0, () => wainscot(B, 'cherry', -w / 2 + 0.02, w / 2 - 0.02, d / 2 - 0.08, h - 0.17, 4, 1.15)); for (const q of [-1, 1]) B.at(q * (w / 2 - 0.05), 0.08, 0, q * PI / 2, () => wainscot(B, 'cherry', -d / 2 + 0.03, d / 2 - 0.03, 0, h - 0.17, 1, 0.8)); B.box('cherry', w + 0.12, 0.045, d + 0.14, 0, h - 0.022, 0, 0, 0, 0, { col: [1.35, 1.3, 1.25] }); B.box('cherry', w + 0.05, 0.1, d + 0.06, 0, 0.05, 0); B.box('brass', w + 0.055, 0.014, 0.01, 0, 0.1, d / 2 + 0.032); }); };
  JP.wares = (B) => {
    // on it: busts with necklaces, trays of rings, a glass dome over the best piece, a cloth and a lamp
    const top = onCounter(0, 0)[1] + 0.001, on = (x, z) => { const p = onCounter(x, z); return [p[0], p[2]]; };
    [[-0.72, -0.05, 'gold', 'g0', 1.15, 0.1], [0.05, -0.08, 'steel', 'gem', 1.4, 0.12], [0.62, -0.06, 'gold', 'g2', 1.15, 0.3]].forEach((q) => { const p = on(q[0], q[1]); bust(B, p[0], top + 0.02, p[1], q[5], q[4], q[2], q[3], true); });
    [[-0.34, 0.16], [0.36, 0.17], [0.88, 0.16]].forEach((q, i) => { const p = on(q[0], q[1]); tray(B, p[0], top + 0.035, p[1], CTR[2], 0.3, 0.19, i === 1 ? 'stones' : 'rings', i === 1 ? 5 : 7, 3, i ? 'gold' : 'steel', i === 1 ? ['gem', 'gem', 'g1', 'g3'] : ['g0', 'gem', 'g1', 'g4'], 0.32); }); };
  // the little furnace: a banded pot of fire clay on a stone foot, its mouth alight, a pipe up the wall
  JP.furnace = (B) => {
    const [kx, kz] = KILN; B.at(kx, 0, kz, 0, () => bricks(B, -0.43, 0.43, 0, 0.42, 0.34, () => 0.95)); for (const q of [-1, 1]) B.at(kx, 0, kz, q * PI / 2, () => bricks(B, -0.36, 0.36, 0, 0.42, 0.41, () => 0.7)); B.box('cut', 0.94, 0.07, 0.8, kx, 0.455, kz);
    { const T = B.T, pts = [[0.3, 0], [0.33, 0.05], [0.335, 0.3], [0.31, 0.46], [0.24, 0.6], [0.13, 0.68], [0.115, 0.74]], c = new T.SplineCurve(pts.map((p) => new T.Vector2(p[0], p[1]))).getPoints(26), a0 = 0.4, g = new T.LatheGeometry(c, 60), P = g.attributes.position, I = g.index.array, keep = [];
      for (let i = 0; i < I.length; i += 3) { let x = 0, y = 0, zz = 0; for (let k = 0; k < 3; k++) { x += P.getX(I[i + k]) / 3; y += P.getY(I[i + k]) / 3; zz += P.getZ(I[i + k]) / 3; } const u = x / 0.135, v = (y - 0.2) / 0.13; if (zz > 0 && u * u * (v > 0 ? 1 : 0.8) + Math.max(0, v) * v < 1 && v > -0.85) continue; keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep);
      B.geo('clay', g, kx, 0.49, kz, 0, 0, 0, null, { uvs: [2.0, 0.9], col: [0.4, 0.36, 0.35], ao: (x, y, z2) => (0.55 + 0.45 * sm(0, 0.12, y)) * (1 - 0.55 * Math.exp(-(x * x / 0.03 + Math.pow(y - 0.4, 2) / 0.012)) * (z2 > 0 ? 1 : 0)) });
      for (let i = 0; i < 9; i++) { const a = PI * (i + 0.5) / 9 , r = 0.158; B.tilt(kx + Math.cos(a) * r, 0.69 + Math.sin(a) * r * 0.98, kz + Math.sqrt(Math.max(0, 0.33 * 0.33 - Math.pow(Math.cos(a) * r, 2))) + 0.004, 0, Math.cos(a) * 0.45, a - PI / 2, () => B.box('clay', 0.052, 0.045, 0.05, 0, 0, 0, 0, 0, 0, { col: [0.42 + 0.22 * B.R(), 0.36, 0.33] })); }
      for (const y of [0.05, 0.42]) { const r = y < 0.1 ? 0.338 : 0.326; B.lathe('iron', [[r, y - 0.018], [r + 0.006, y - 0.018], [r + 0.005, y + 0.018], [r - 0.004, y + 0.018]], kx, 0.49, kz, 40); } B.box('clay', 0.34, 0.04, 0.16, kx, 0.51, kz + 0.33, 0, 0, 0, { col: [0.45, 0.42, 0.4] });
      B.tube('iron', [...Array(15)].map((_, i) => { const a = PI * i / 14, x = Math.cos(a) * 0.15, y = i === 0 || i === 14 ? 0.53 : 0.68 + Math.sin(a) * 0.155; return [kx + x, y, kz + Math.sqrt(0.335 * 0.335 - x * x) - 0.2 * Math.max(0, y - 0.79) + 0.006]; }), 0.021, { n: 60, seg: 8, col: [0.8, 0.7, 0.66] }); }
    B.cyl('iron', 0.085, 0.1, 1.6, kx, 2.02, kz - 0.04, 0, 0, 0, { seg: 22, col: [0.7, 0.66, 0.66] }); for (const y of [1.3, 1.9]) B.tor('iron', 0.096, 0.009, kx, y, kz - 0.04, PI / 2); };
  JP.crucibles = (B) => { const [kx, kz] = KILN;
    const pot = [[0, 0], [0.036, 0], [0.05, 0.03], [0.062, 0.09], [0.054, 0.09], [0.045, 0.035], [0, 0.02]]; B.lathe('soot', pot, kx + 0.33, 0.49, kz + 0.28, 20, 0, 0, 0, { col: [2.2, 2, 2] }); B.lathe('soot', pot, kx - 0.34, 0.49, kz + 0.24, 20, 0, 0, 0, { col: [2, 1.9, 1.9] }); B.ingots(kx - 0.86, 0, kz + 0.1, 5, 'gold', 0.3); B.sack(kx - 0.72, 0, kz - 0.32, 0.17, 0.42, { m: 'black' }); };
  // under the barred window: a shelf with bottles of acid and pumice, a candle
  JP.shelf = (B) => {
    B.shelf(4.4, 1.02, JZ + 0.07, 1.3, 0.24, 1, 0.3, 'dark'); [[3.95, 0.045, 0.17], [4.08, 0.035, 0.22], [4.2, 0.04, 0.15], [4.86, 0.05, 0.13]].forEach((q, i) => B.bottle(q[0], 1.036, JZ + 0.2, q[1], q[2], i % 2 ? 'glazed' : 'black')); B.jar(4.72, 1.036, JZ + 0.2, 0.06, 0.13, 'clay', 'cloth'); B.candle(4.42, 1.036, JZ + 0.2, 0.1, 'dish', 'brass');
  };
  function* jThings(B) { const Q = JP; Q.cabinet(B); yield; Q.onCabinet(B); Q.necklaces(B); yield; Q.counter(B); yield; Q.wares(B); yield; Q.furnace(B); yield; Q.crucibles(B); Q.shelf(B); }
  const onBench = (fn) => (B) => bench(B, 'jewelcrafting', () => fn(B, TOP.jewelcrafting));
  JP.bench = onBench((B, h) => {
      // the heavy bench: thick boards on two chests of drawers, a leather apron slung before him to catch the filings
      for (let i = 0; i < 5; i++) { const k = 1.15 + 0.2 * B.R(); B.box('dark', 1.22, 0.05, 0.1835, 0.19, h - 0.025, -0.08 + i * 0.18, 0, 0, 0, { col: [k, k, k] }); }; B.box('dark', 1.2, 0.03, 0.88, 0.19, h - 0.0175, 0.28, 0, 0, 0, { col: [0.8, 0.8, 0.8] }); B.box('brass', 1.225, 0.008, 0.008, 0.19, h - 0.012, 0.728);
      for (const x of [-0.27, 0.62]) { B.box('dark', 0.3, h - 0.06, 0.78, x, (h - 0.05) / 2, 0.31); for (let j = 0; j < 3; j++) { const y = 0.13 + j * 0.18, s = x < 0 ? -1 : 1; for (const q of [-1, 1]) { B.box('oak', 0.018, 0.155, 0.34, x + s * 0.153, y, 0.31 + q * 0.185, 0, 0, 0, { col: [0.9, 0.85, 0.8] }); B.sph('brass', 0.013, x + s * 0.175, y, 0.31 + q * 0.185, null, { seg: 10 }); } B.box('oak', 0.25, 0.155, 0.018, x, y, 0.703, 0, 0, 0, { col: [0.9, 0.85, 0.8] }); B.sph('brass', 0.013, x, y, 0.722, null, { seg: 10 }); } }
      B.geo('leather', skin(B.T, 16, 10, (u, v) => [mix(-0.1, 0.45, u), h - 0.06 - 0.17 * Math.sin(v * PI * 0.94) * (0.6 + 0.4 * Math.sin(u * PI)), mix(-0.15, 0.1, v)]), 0, 0, 0, 0, 0, 0, null, { uvs: [0.5, 0.5] });
  });
  // the gallery at the back of the bench: a low case of drawers, pliers and gravers in the rack along it
  JP.gallery = onBench((B, gy) => {
      const gz = 0.62; B.box('dark', 0.86, 0.15, 0.13, 0.3, gy + 0.075, gz); B.box('dark', 0.9, 0.016, 0.16, 0.3, gy + 0.158, gz); for (let i = 0; i < 7; i++) { const x = -0.07 + i * 0.123; for (const s of [-1, 1]) { B.box('oak', 0.11, 0.11, 0.012, x, gy + 0.077, gz + s * 0.068, 0, 0, 0, { col: [1 + 0.3 * B.R(), 0.95, 0.9], grain: 0 }); B.sph('brass', 0.008, x, gy + 0.077, gz + s * 0.081, null, { seg: 8 }); } }
  });
  JP.rack = onBench((B, gy) => {
      const gz = 0.62; B.box('dark', 0.5, 0.012, 0.05, 0.44, gy + 0.26, gz); for (const s of [-1, 1]) B.box('dark', 0.02, 0.1, 0.05, 0.44 + s * 0.24, gy + 0.21, gz); [0.23, 0.3, 0.37].forEach((x, i) => plier(B, x, gy + 0.275, gz, 0.13 + i * 0.012, 0)); for (let i = 0; i < 7; i++) graver(B, 0.44 + i * 0.03, gy + 0.262, gz, 0.07, 0);
  });
  // stones on velvet, a tray of rings; gold wire, the loupe, loose stones
  JP.trays = onBench((B, gy) => {
      tray(B, -0.12, gy + 0.03, 0.46, 0, 0.26, 0.19, 'stones', 4, 3, 'gold', ['gem', 'gem', 'gem', 'g4'], 0); tray(B, 0.24, gy + 0.006, 0.45, 0.05, 0.25, 0.17, 'rings', 6, 3, 'gold', ['gem', 'gem', 'g4'], 0);
  });
  JP.wire = onBench((B, gy) => {
      for (let i = 0; i < 3; i++) B.tor('gold', 0.034 + i * 0.003, 0.0016, 0.53, gy + 0.004 + i * 0.004, 0.42, PI / 2, 0, 0, null, { seg: 30 }); B.tor('brass', 0.024, 0.004, 0.44, gy + 0.005, 0.27, PI / 2); B.tube('brass', [[0.46, gy + 0.005, 0.285], [0.53, gy + 0.005, 0.32]], 0.004, { n: 4 }); for (let i = 0; i < 5; i++) gemAt(B, 'gem', i % 2 ? 'step' : 'round', 0.44 + (i % 3) * 0.028, gy + 0.009, 0.14 + (i > 2 ? 0.03 : 0), 0.009);
  });
  // the lamp: a brass oil lamp, and before it the globe of water that throws its light on the work
  JP.lamp = onBench((B, gy) => {
      B.lathe('brass', [[0, 0], [0.062, 0], [0.065, 0.012], [0.03, 0.026], [0.012, 0.05], [0.014, 0.11], [0.026, 0.125], [0.05, 0.14], [0.058, 0.165], [0.05, 0.19], [0.02, 0.2], [0.013, 0.205], [0.013, 0.215], [0, 0.215]], 0.72, gy, 0.2, 26);
  });
  JP.globe = onBench((B, gy) => {
      B.lathe('brass', [[0, 0], [0.06, 0], [0.062, 0.01], [0.022, 0.022], [0.01, 0.045], [0.011, 0.1], [0.03, 0.118], [0.05, 0.142], [0.046, 0.142], [0.02, 0.122], [0, 0.12]], 0.55, gy, 0.19, 24); B.cyl('brass', 0.016, 0.014, 0.03, 0.55, gy + 0.334, 0.19);
  });
  JP.stool = (B) => B.stool(0.0, -0.95, 0.5, 'dark');
  function* jBench(B) { const Q = JP; Q.bench(B); Q.gallery(B); Q.rack(B); Q.trays(B); Q.wire(B); Q.lamp(B); Q.globe(B); yield; Q.stool(B); yield; }
  function night(T) {
    const t = tex(T, 128, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1c2c56'); g.addColorStop(0.55, '#4a5e8e'); g.addColorStop(0.8, '#9a7c86'); g.addColorStop(1, '#3a3044'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#141626'; x.beginPath(); x.moveTo(0, h); [[0, 0.8], [18, 0.8], [30, 0.66], [42, 0.8], [66, 0.82], [66, 0.62], [74, 0.52], [82, 0.62], [82, 0.84], [108, 0.76], [128, 0.8]].forEach((p) => x.lineTo(p[0], p[1] * h)); x.lineTo(w, h); x.fill(); x.fillStyle = '#ffc870'; x.fillRect(72, 90, 4, 6); x.fillRect(100, 108, 4, 5); x.fillStyle = 'rgba(255,255,240,0.8)'; for (let i = 0; i < 16; i++) x.fillRect((i * 47) % 128, (i * 29) % 52, 1, 1); });
    const me = new T.Mesh(new T.PlaneGeometry(JW.w, JW.h), new T.MeshBasicMaterial({ map: t, fog: false })); me.position.set(JW.x, JW.y, JZ + 0.02); return me;
  }

  SC.REGIONS.afkJeweller = {
    name: 'The Jeweller\'s Workshop',
    look: { fog: 0x0e0908, near: 5, far: 26 },
    build: function* (K) {
      const T = K.T, Q = order(J_PROPS), root = new T.Group(); GL.length = 0;
      const M = yield* window.AFKJoinery.mats(K, J_MATS); const C = { dark: [0.3, 0.18, 0.13], oak: [0.5, 0.32, 0.21], plaster: [0.4, 0.36, 0.33], red: [0.24, 0.035, 0.04] }; for (const k in C) M[k].m.color.setRGB(...C[k]);
      M.floor = { m: M.oak.m.clone(), s: M.oak.s }; M.floor.m.color.setRGB(0.3, 0.19, 0.14); M.floor.m.roughness = 1.5; metals(M); M.cherry = { m: M.dark.m.clone(), s: M.dark.s }; M.cherry.m.color.setRGB(0.42, 0.19, 0.12); M.soot = { m: M.plaster.m.clone(), s: [0.6, 0.6] }; M.soot.m.color.setRGB(0.13, 0.11, 0.1); M.wall = { m: M.plaster.m.clone(), s: M.plaster.s }; M.wall.m.color.setRGB(0.085, 0.17, 0.145); M.cut = { m: M.plaster.m.clone(), s: [0.8, 0.8] }; M.cut.m.color.setRGB(0.26, 0.24, 0.23); M.paper.m.color.setRGB(0.5, 0.42, 0.3); M.velvet = { m: M.linen.m.clone(), s: M.linen.s }; M.velvet.m.color.setRGB(0.1, 0.03, 0.06); M.ochre = { m: M.linen.m.clone(), s: M.linen.s }; M.ochre.m.color.setRGB(0.4, 0.26, 0.09);
      gems(M, T, K.envTex());
      LIVE = { M, root, name: 'jeweller' }; dye();
      const part = builder(K, M, 'jeweller'); yield* part('shell', 701, jShell); yield* part('things', 702, jThings); const g1 = GL.length; yield* part('bench', 703, jBench);
      for (let i = g1; i < GL.length; i++) { const p = place('jewelcrafting', GL[i][0], GL[i][2]); GL[i] = [p[0], GL[i][1], p[1], GL[i][3]]; }
      if (window.AFKBenchWork) yield* window.AFKBenchWork.place(K, 'jewelcrafting');
      const rug = carpet(T, 3.0, 1.8, ['#43121a', '#1d1a1c', '#8f7040', '#120e12'], 711); yield; K.upload(rug.children[0].material.map); K.add(rug, { at: [1.05 * U, 0, -0.1 * U], rot: -0.04 }); yield;
      root.name = 'jeweller:light'; root.scale.setScalar(U); root.add(night(T)); yield;
      const h = TOP.jewelcrafting, L = place('jewelcrafting', 0.72, 0.2), tb = place('jewelcrafting', 0.19, 0.28), kx = KILN[0], kz = KILN[1];
      // the globe: a skin of glass, water in it that gathers the lamp's light, its bright spot on the bench by the ring
      const [ball, pool, core] = globeLight(T, K.envTex(), AT.jewelcrafting); root.add(ball, pool, core);
      // the fire in the furnace's mouth, melted gold in the crucible
      const fire = mouthFire(T); root.add(fire, melted(T));
      root.add(shade(T, [[tb[0], tb[1], 1.25, 0.95, YAW], [CAB[0], JZ + 0.34, CAB[1] + 0.1, 0.7], [CTR[0], CTR[1], 2.35, 0.95, CTR[2]], [kx, kz, 1.05, 0.9], [4.35, -2.55, 0.85, 1.0, -0.35], [kx - 0.86, kz + 0.1, 0.4, 0.4], [kx - 0.72, kz - 0.32, 0.45, 0.45], [0.0, -0.95, 0.45, 0.45]])); yield;
      const cn = [[4.42, 1.036 + 0.111, JZ + 0.2]], q = onCounter(-1.0, -0.05);
      const st = window.AFKJoinery.maker(T, K.S, M, 704); cn.push([q[0], st.candle(q[0], q[1], q[2], 0.16, 'stick', 'brass'), q[2]]); const sg = st.done(); sg.name = 'jeweller:candle'; root.add(sg);
      const fl = sparks(T, cn.map((c) => [c[0], c[1], c[2], 0.021, 0]).concat([[L[0], h + 0.212, L[1], 0.03, 0]], GL.map((g) => [g[0], g[1], g[2], g[3], 1]))); fl.name = 'jeweller:glints'; root.add(fl); K.add(root, { receive: false }); yield;
      const a1 = K.glowAt(L[0] * U, (h + 0.25) * U, L[1] * U, 0.5, 0xffb060, 0.5), a2 = K.glowAt(kx * U, 0.7 * U, (kz + 0.38) * U, 0.62, 0xff6a20, 0.45), a3 = cn.map((c) => K.glowAt(c[0] * U, (c[1] + 0.02) * U, c[2] * U, 0.28, 0xffb060, 0.42));
      K.light(L[0] * U, (h + 0.5) * U, (L[1] + 0.12) * U, 0xffbc74, 2.0, 3.4, 0.05); K.light(kx * U, 0.95 * U, (kz + 0.85) * U, 0xff7c34, 1.7, 3.0, 0.14); K.light(-2.5 * U, 1.75 * U, (JZ + 1.35) * U, 0xffb468, 1.5, 3.3, 0.05); K.light(5.2 * U, 1.5 * U, (JZ + 1.6) * U, 0xa8b4e0, 0.75, 3.0, 0); yield;
      K.motes({ n: K.n(30), x0: 0.2, x1: 1.8, z0: -0.9, z1: 0.3, y0: 0.2, y1: 0.95, col: 0xffc888, size: 0.005 });
      K.drift({ n: 8, box: [(kx - 0.08) * U, 0.6 * U, (kz + 0.3) * U, (kx + 0.08) * U, 1.15 * U, (kz + 0.45) * U], vel: [0, 0.1, 0.01], sway: [0.03, 0, 0.02], swayF: 1.6, size: 0.005, col: 0xff8a30, col2: 0xd02c04, k: 1.4, add: true, alpha: 1, tw: 8, twK: 0.5, ef: [0.1, 0.4, 0.1] }); yield;
      K.anim((t) => { fl.material.uniforms.uT.value = t; const f = 0.92 + 0.05 * Math.sin(t * 6.3) * Math.sin(t * 2.3) + 0.03 * Math.sin(t * 11), e = 0.88 + 0.08 * Math.sin(t * 2.2) + 0.05 * Math.sin(t * 6.7 + 1); a1.material.opacity = 0.5 * f; pool.material.color.setRGB(0.6 * f, 0.48 * f, 0.31 * f); core.material.opacity = f; a2.material.opacity = 0.45 * e; fire.material.color.setScalar(e); a3[0].material.opacity = 0.42 * f; a3[1].material.opacity = 0.42 * e; });
      yield* bring(K, Q);
    }
  };

  // ---- at home: the materials the house's own have not (kept: a piece that is taken out must not free them), dyed by the tier that is worked
  function stuffs(M, T) {
    GL.length = 0; if (M.tier) return M; const env = M.steel.m.envMap, like = (n, of, c) => { M[n] = { m: M[of].m.clone(), s: M[of].s }; M[n].m.name = n; if (c) M[n].m.color.setRGB(...c); };
    like('tier', 'linen'); like('tier2', 'linen'); like('velvet', 'linen', [0.1, 0.03, 0.06]); like('cherry', 'dark', [0.42, 0.19, 0.12]); gems(M, T, env);
    for (const k of ['tier', 'tier2', 'velvet', 'cherry', 'gem', 'g0', 'g1', 'g2', 'g3', 'g4', 'g5']) M[k].m.userData.keep = true; paint(M, 0); M.tier.m.userData.dyed = 1; return M;
  }
  function home(M, tier) { const t = Math.max(1, Math.min(12, tier | 0 || 1)); if (!M || !M.tier || M.tier.m.userData.dyed === t) return; paint(M, t - 1); M.tier.m.userData.dyed = t; }

  window.AFKFinecraft = {
    TAILOR: { U, ZB: TZ, H: TH, WIN, FORM, ROBE, AT: AT.tailoring, TOP: TOP.tailoring, YAW, PIECES: TP, place: (x, z) => place('tailoring', x, z), folded, roll, clothCase, form, garment, hung, spool, pillow, shears, glass, near: tNear },
    JEWELLER: { U, ZB: JZ, KILN, CAB, AT: AT.jewelcrafting, TOP: TOP.jewelcrafting, YAW, PIECES: JP, place: (x, z) => place('jewelcrafting', x, z), bust, tray, gemAt, plier, graver, globeLight, mouthFire, melted },
    carpet, sparks, stuffs, home,
    set: function (tier) { if (!tier) { LIVE = null; return; } TIER = Math.max(1, Math.min(12, tier | 0)); dye(); },
    info: function () { return { tier: TIER, shop: LIVE ? LIVE.name : null, dyed: LIVE ? LIVE.tier : 0, cloth: LIVE && LIVE.M.tier ? LIVE.M.tier.m.color.getHexString() : null, gem: LIVE && LIVE.M.gem ? LIVE.M.gem.m.color.getHexString() : null }; }
  };
})();
