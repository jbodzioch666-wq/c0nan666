/* ==========================================================================
 * DEPTHCRAWL AFK - mine3d.js  (the mine: the place of mining)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afkMine, 'The Deep Gallery', made in the frame of
 * workshops3d.js (AFKWorkshops.kit). No rules. joinery3d.js is asked for when the place is BUILT.
 *
 *   AFKMine.set(tier | null)   which ore is worked (scene3d.js; null: another place is shown): only colours change and which of the ready pieces of ore
 *                              are drawn; nothing is made anew, no shader, no light
 *   AFKMine.chip(tier)         the colour of the ore's splinters under the pick
 *   AFKMine.hit(tip, k)        the pick lands: splinters of rock and ore, dust, sparks off the hard ores (ready from the start: no shader at the first blow)
 *   AFKMine.skin(y, z), facing()   where the face's skin is (scene units), which way it goes in (work3d.js: how deep the pick is)
 *   AFKMine.info()             (tests) { place, tier, ore, seam, kind }
 *   AFKMine.AT                 where the pick lands, in the scene's units (work3d.js's: every hero is stood so that his pick's point comes there; how high is his own)
 *
 * The gallery, in metres (a man is 1.75; the group is scaled U; x to the right, +z toward us): the wall at ZB, hewn, leaning in overhead. From it a rib of
 * rock that the miners have left comes forward, right of the hero: the working face, one closed skin (rib()), its ore in seams round it. AT lies on its
 * left flank; the skin there is an even slope from the lowest pick (a Gnome's, 0.35 m up) to the highest (0.61), and steps back over it, because the pick's
 * head swings through x 1.36, z 0.1 .. 0.75 up to 2.3 m: nothing may stand there. Right of the rib a side drift runs back into the dark, a track out of it.
 *
 * The ore: a picture of the seams (R the seam, G the stained rock beside it, B specks) laid on the rib, coloured by the tier in the rib's own shader;
 * lumps, blades, points and hearts of ore set along the seams, on the floor and in the cart: the tier shows some of them.
 * Crystals (crystal(), gemMat()): cut prisms with their edges, one shader for all of them: light swallowed the longer its way through, planes and veils seen inside
 * that move as the eye does, lines across or along; the tier only gives numbers (GEMS).
 * Lights: the four pooled ones (K.light), no more. What glows does it by its own material (AFKPost.shine).
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D; if (!SC) return;
  const U = 0.86 / 1.75, PI = Math.PI, ZB = -3.35, X0 = -11.5, X1 = 13.5, DX = [4.72, 6.6], DH = 1.98, AT = { x: 0.58, z: 0.14 };
  const clamp = (x) => Math.max(0, Math.min(1, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  const bell = (x, z, cx, cz, rx, rz) => Math.exp(-(Math.pow((x - cx) / rx, 2) + Math.pow((z - cz) / rz, 2)));

  // ---- the ores, after icons/ore*.webp. host: the rock they lie in; stain [colour, how much]; seam [colour, metal, rough, how much of it]; glow [colour, strength], glow2 its other colour;
  // ore: the lumps' [colour, metal, rough, own light]; kind: which pieces are shown; speck: grains in the rock [colour, how much, do they shine]; air: a tint of all the rock
  const ORES = [
    { host: '#7f8774', stain: ['#23925a', 0.85], seam: ['#b85a26', 0.7, 0.42, 0.75], ore: ['#b4501c', 0.7, 0.38], kind: ['lump'], chip: 0xd87840 },
    { host: '#8c5443', stain: ['#7c2614', 0.9], seam: ['#3a3c44', 0.75, 0.4, 0.6], ore: ['#5a5e68', 0.7, 0.4], kind: ['lump'], chip: 0x9a4a34 },
    { host: '#383b45', stain: ['#1c2029', 0.7], seam: ['#141c2e', 0.6, 0.2, 0.3], ore: ['#17233c', 0.5, 0.16, '#010510'], kind: ['blade'], chip: 0x3c5480 },
    { host: '#b4b8c0', stain: ['#c8d2e0', 0.4], seam: ['#b8cce8', 0.6, 0.25, 1], glow: ['#2f8cf0', 0.5], ore: ['#a4b0c4', 0.8, 0.24], kind: ['lump', 'few'], chip: 0xdce8fa },
    { host: '#352f36', stain: ['#120c10', 0.8], seam: ['#22060c', 0.1, 0.08, 0.3], ore: ['#40060f', 0.1, 0.07, '#120103'], kind: ['blade'], chip: 0x9c2032 },
    { host: '#4a5061', stain: ['#262b38', 0.6], seam: ['#a8a4e0', 0.6, 0.25, 0.9], glow: ['#6a50f0', 0.6], ore: ['#8488b0', 0.8, 0.24], kind: ['lump', 'few'], chip: 0xc4c0ff },
    { host: '#6a5494', stain: ['#38226c', 0.8], seam: ['#d0902c', 0.85, 0.28, 0.9], glow: ['#8a4a08', 0.35], glow2: ['#7a30e0', 0.5], ore: ['#b87a1e', 0.85, 0.28], kind: ['lump', 'few'], chip: 0xe0a840 },
    { host: '#d6cab0', stain: ['#e2cc92', 0.5], seam: ['#c88c20', 0.85, 0.25, 0.4], ore: ['#f2ac30', 0.8, 0.24, '#1a0c00'], kind: ['point'], chip: 0xffd060 },
    { host: '#37323f', stain: ['#17111e', 0.8], seam: ['#2a1048', 0.3, 0.16, 0.35], glow: ['#5a1cc0', 0.25], ore: ['#300f66', 0.2, 0.1, '#0c0224'], kind: ['point', 'orb'], chip: 0x9450ee },
    { host: '#364472', stain: ['#1c2750', 0.8], seam: ['#8ca0d0', 0.5, 0.25, 0.2], ore: ['#4c5c90', 0.6, 0.24, '#04081a'], kind: ['lump', 'few'], speck: ['#dce8ff', 1, 1.3], chip: 0xd8e6ff },
    { host: '#80868a', stain: ['#4a8c80', 0.45], seam: ['#6cc8b4', 0.1, 0.2, 0.2], ore: ['#58b8a0', 0.05, 0.12, '#04201a'], kind: ['blade', 'more'], chip: 0x94f0dc },
    { host: '#344038', stain: ['#123c24', 0.75], seam: ['#c87820', 0.3, 0.3, 0.8], glow: ['#e07010', 0.6], glow2: ['#18b050', 0.5], ore: ['#c86410', 0.1, 0.16, '#4a1602'], kind: ['orb'], chip: 0xffa840 }
  ];
  // the crystals by tier: thin [colour where the light's way through is short], deep [where it is long], glass [how fast it darkens, veils, planes inside, how much of its own light], metal, rough, lines [across, along], tarnish, env
  const GEMS = {
    3: { thin: '#0e2458', deep: '#020306', glass: [4.6, 0.03, 1.2, 0.03], metal: 0.3, rough: 0.17, lines: [0.04, 0.3], tarnish: 0.6, env: 0.6 },
    5: { thin: '#b8061c', deep: '#0c0003', glass: [3.4, 0.08, 1.5, 0.2], metal: 0, rough: 0.07, lines: [0.1, 0.0], tarnish: 0, env: 0.45 },
    8: { thin: '#f0a22a', deep: '#8a4a06', glass: [1.2, 0, 0.6, 0.02], metal: 0.95, rough: 0.25, lines: [0.05, 0.28], tarnish: 0.6, env: 1.5 },
    9: { thin: '#6010d4', deep: '#04010a', glass: [3.6, 0.06, 1.5, 0.2], metal: 0.05, rough: 0.1, lines: [0.06, 0.05], tarnish: 0, env: 0.45 },
    11: { thin: '#5fe0c0', deep: '#02332e', glass: [2.0, 0.5, 1.1, 0.16], metal: 0, rough: 0.12, lines: [0.25, 0.0], tarnish: 0, env: 0.5 },
    12: { thin: '#ff8408', deep: '#5a1400', glass: [1.8, 0.25, 1.2, 0.75], metal: 0, rough: 0.12, lines: [0.05, 0.0], tarnish: 0, env: 0.9 }
  };
  let TIER = 1, LIVE = null;
  function live() { if (!LIVE) return null; let r = LIVE.g; while (r.parent) r = r.parent; if (r.isScene) { LIVE.up = true; return LIVE; } if (LIVE.up) LIVE = null; return LIVE; }
  function dye(me) {
    const T = me.T, o = ORES[TIER - 1], C = (h) => new T.Color(h), u = me.u, host = C(o.host), g = o.glow || ['#000000', 0], g2 = o.glow2 || g;
    me.host.color.copy(host).multiplyScalar(2.5); me.near.color.copy(me.base).lerp(me.host.color, 0.4); me.air.color.copy(me.base).lerp(me.host.color, 0.2);
    const st = C(o.stain[0]); u.uStain.value.set(st.r, st.g, st.b, o.stain[1]); const s = C(o.seam[0]); u.uSeam.value.set(s.r, s.g, s.b, o.seam[1]); u.uRough.value = o.seam[2]; u.uMuch.value = o.seam[3]; u.uGlow2.value.copy(C(g2[0])).multiplyScalar(g2[1]);
    u.uGlow.value.copy(C(g[0])).multiplyScalar(g[1]); const p = C((o.speck || ['#000000'])[0]); u.uSpeck.value.set(p.r, p.g, p.b, o.speck ? o.speck[1] : 0); u.uStar.value = o.speck ? o.speck[2] : 0;
    me.ore.color.copy(C(o.ore[0])).multiplyScalar(2); me.ore.metalness = o.ore[1]; me.ore.roughness = o.ore[2]; me.ore.emissive.copy(C(o.ore[3] || '#000000')); me.glow = g[1];
    { const q = GEMS[TIER] || GEMS[3], w = me.gu; w.uThin.value.copy(C(q.thin)); w.uDeep.value.copy(C(q.deep)); w.uGlass.value.set(...q.glass); w.uLines.value.set(q.lines[0], q.lines[1], q.tarnish); me.gem.metalness = q.metal; me.gem.roughness = q.rough; me.gem.envMapIntensity = q.env; }
    { const c = me.bits; c.ore.color.copy(C('#' + o.chip.toString(16).padStart(6, '0'))).multiplyScalar(GEMS[TIER] && TIER !== 8 ? 0.4 : 0.5); c.ore.metalness = Math.min(0.75, o.ore[1]); c.ore.roughness = Math.max(0.2, o.ore[2]); c.ore.emissive.copy(C(g[0])).multiplyScalar(0.25 * g[1]).add(C(o.ore[3] || '#000000')); c.rock.color.copy(host).multiplyScalar(0.42); c.dust.copy(host).lerp(C('#8a7a68'), 0.5).multiplyScalar(0.5); c.spark = o.ore[1] >= 0.5 && !GEMS[TIER] || TIER === 8 || TIER === 3 ? 1 : 0; }
    for (const k in me.sets) me.sets[k].visible = o.kind.includes(k.split(':')[0]) && !(k.endsWith(':all') && o.kind.includes('few')) && !(k.endsWith(':more') && !o.kind.includes('more'));
    me.tier = TIER;
  }

  // ---- rock
  // broken into chunks along its joints: a cell's face is a plane of its own (metres in, metres out)
  function chunks(seed, size, amp) {
    const h = (x, y, z, k) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(k + seed, 974634777); n = Math.imul(n ^ (n >>> 13), 1103515245); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
    return (px, py, pz) => { const x = px / size, y = py / size, z = pz / size, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let f1 = 9, f2 = 9, a = 0, b = 0, c = 0, d0 = 0, d1 = 0, d2 = 0;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const u = X + i, v = Y + j, w = Z + k, e = x - u - 0.1 - 0.8 * h(u, v, w, 1), f = y - v - 0.1 - 0.8 * h(u, v, w, 2), g = z - w - 0.1 - 0.8 * h(u, v, w, 3), q = e * e + f * f + g * g; if (q < f1) { f2 = f1; f1 = q; a = u; b = v; c = w; d0 = e; d1 = f; d2 = g; } else if (q < f2) f2 = q; }
      const e = sm(0, 0.16, Math.sqrt(f2) - Math.sqrt(f1)); return amp * (((h(a, b, c, 4) - 0.5) * 1.1 + (h(a, b, c, 5) - 0.5) * 1.5 * d0 + (h(a, b, c, 6) - 0.5) * 1.5 * d1 + (h(a, b, c, 7) - 0.5) * 1.5 * d2) * e - 0.16 * (1 - e)); };
  }
  const wave = (x, y, z) => 0.5 * Math.sin(x * 1.1 + 1.7 * Math.sin(y * 0.9 + z * 0.4)) + 0.3 * Math.sin(y * 2.1 + x * 0.7 + 2) + 0.2 * Math.sin(z * 2.3 + x * 1.9);
  // a skin of nu x nv points: at(i, j) -> [x, y, z, shade, u, v]; hole(i, j): leave that square out. In slices.
  function* skin(T, nu, nv, at, hole, extra) {
    const n = (nu + 1) * (nv + 1), P = new Float32Array(n * 3), C = new Float32Array(n * 3), V = new Float32Array(n * 2), Q = extra ? new Float32Array(n * 2) : null, I = []; let t0 = performance.now();
    for (let j = 0, k = 0; j <= nv; j++) { for (let i = 0; i <= nu; i++, k++) { const q = at(i, j); P[k * 3] = q[0]; P[k * 3 + 1] = q[1]; P[k * 3 + 2] = q[2]; C[k * 3] = C[k * 3 + 1] = C[k * 3 + 2] = q[3]; V[k * 2] = q[4]; V[k * 2 + 1] = q[5]; if (Q) { Q[k * 2] = q[6]; Q[k * 2 + 1] = q[7]; } if (i && j && !(hole && hole(i, j))) { const w = nu + 1; I.push(k - w - 1, k - w, k - 1, k - w, k, k - 1); } } if (performance.now() - t0 > 12) { yield; t0 = performance.now(); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(V, 2)); if (Q) g.setAttribute('aQ', new T.BufferAttribute(Q, 2)); g.setIndex(I); yield; g.computeVertexNormals(); return g;
  }
  // broken faces: every triangle its own points, its normal half its own; the picture laid on from the side it faces most (r metres a repeat)
  function* crisp(T, g, r, k) {
    const I = g.index.array, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, Q = g.attributes.aQ && g.attributes.aQ.array, n = I.length, p = new Float32Array(n * 3), m = new Float32Array(n * 3), c = new Float32Array(n * 3), v = new Float32Array(n * 2), q = Q ? new Float32Array(n * 2) : null; let t0 = performance.now();
    for (let i = 0; i < n; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const sx = N[a] + N[b] + N[d], sy = N[a + 1] + N[b + 1] + N[d + 1], sz = N[a + 2] + N[b + 2] + N[d + 2], ax = Math.abs(sx), ay = Math.abs(sy) * 0.8, az = Math.abs(sz), side = ay > ax && ay > az ? 1 : ax > az ? 0 : 2;
      for (let h = 0; h < 3; h++) { const s = I[i + h] * 3, e = (i + h) * 3, w = (i + h) * 2; for (let o = 0; o < 3; o++) { p[e + o] = P[s + o]; c[e + o] = C[s + o]; } m[e] = N[s] * (1 - k) + x * k; m[e + 1] = N[s + 1] * (1 - k) + y * k; m[e + 2] = N[s + 2] * (1 - k) + z * k; v[w] = (side === 0 ? -P[s + 2] : P[s]) / r + side * 0.37; v[w + 1] = (side === 1 ? -P[s + 2] : P[s + 1]) / r; if (q) { q[w] = Q[I[i + h] * 2]; q[w + 1] = Q[I[i + h] * 2 + 1]; } }
      if ((i & 4095) < 3 && performance.now() - t0 > 12) { yield; t0 = performance.now(); }
    }
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(p, 3)); o.setAttribute('normal', new T.BufferAttribute(m, 3)); o.setAttribute('color', new T.BufferAttribute(c, 3)); o.setAttribute('uv', new T.BufferAttribute(v, 2)); if (q) o.setAttribute('aQ', new T.BufferAttribute(q, 2)); g.dispose(); return o;
  }
  // (how much of the lanterns' light a spot has)
  const lit = (x, z) => 0.3 + 0.62 * bell(x, z, 1.3, 0.2, 2.6, 2.4) + 0.4 * bell(x, z, 0.75, -2.8, 1.7, 1.5) + 0.42 * bell(x, z, 4.4, 0.4, 1.9, 1.8) + 0.3 * bell(x, z, 6.4, -5.2, 1.6, 2.6) + 0.25 * bell(x, z, -3.4, -2.4, 1.6, 1.6);

  // ---- the working face: a line round its foot (the wall, its left flank, AT, its front, the wall again), a ridge it closes to, higher toward the wall
  const FOOT = [[1.75, -3.5], [1.52, -2.4], [1.3, -1.3], [1.2, -0.45], [1.165, 0.12], [1.18, 0.42], [1.3, 0.78], [1.62, 1.04], [2.1, 1.12], [2.62, 1.0], [3.05, 0.72], [3.32, 0.25], [3.45, -0.5], [3.62, -1.5], [3.9, -2.5], [4.25, -3.5]];
  const RIDGE = [[2.2, -3.5], [2.0, -2.5], [1.82, -1.5], [1.72, -0.75], [1.68, -0.25], [1.7, 0.0], [1.78, 0.2], [1.96, 0.34], [2.24, 0.4], [2.52, 0.34], [2.78, 0.18], [2.94, -0.14], [3.02, -0.7], [3.1, -1.6], [3.2, -2.5], [3.35, -3.5]];
  const cr = (L, t) => { const n = L.length - 1, f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, p = (k) => L[Math.max(0, Math.min(n, k))]; return [0, 1].map((a) => { const A = p(i - 1)[a], B = p(i)[a], C = p(i + 1)[a], D = p(i + 2)[a]; return 0.5 * (2 * B + (C - A) * u + (2 * A - 5 * B + 4 * C - D) * u * u + (3 * B - A - 3 * C + D) * u * u * u); }); };
  const top = (z) => 3.05 + 0.6 * sm(-0.2, -2.2, z);
  const big = chunks(31, 0.62, 0.42), mid = chunks(32, 0.24, 0.13);
  // t 0..1 round the foot, y the height -> the skin's point
  function rib(t, y) {
    const f = cr(FOOT, t), r = cr(RIDGE, t), H = top(r[1]), at = bell(f[0], f[1], 1.18, 0.3, 0.5, 0.5), h = clamp(y / H);
    // the shelf the pick has made: even below it, leaning away from the lowest pick's point on (the head over the point has room), stepped back above
    const step = (0.2 * Math.max(0, Math.min(1.2, y) - 0.33) + 0.17 * sm(0.58, 0.9, y)) / Math.max(0.3, r[0] - f[0]), free = 0.1 * h + 0.2 * sm(0.5, 0.75, y + 0.25 * Math.sin(t * 19)) + 0.2 * sm(1.25, 1.42, y + 0.3 * Math.sin(t * 13 + 1)), k0 = mix(free, step, at), k = k0 + (1 - k0) * (0.3 * sm(0.8, H, y) + 0.7 * Math.pow(clamp((y - 0.8) / (H - 0.8)), 6));
    let x = mix(f[0], r[0], k), z = mix(f[1], r[1], k); const nx = f[0] - r[0], nz = f[1] - r[1], l = Math.hypot(nx, nz), w = 1 - 0.96 * bell(x, z, 1.2, 0.3, 0.36, 0.62) * sm(1.0, 0.7, y), v = 1 - k;
    let d = (big(x, y, z) + mid(x + 4, y, z) + 0.08 * wave(x * 2, y * 2, z * 2)) * w * (0.3 + 0.7 * v) + 0.1 * w * sm(0.35, 0, y); if (x < 1.7 && z > -0.1 && y > 0.62) d = Math.min(d, 0.02 + 0.5 * Math.max(0, x - 1.42)); if (x < 1.5 && z > -1 && z < 1) d = Math.min(d, 0.05);
    return [x + nx / l * d, y + 0.3 * d * k, z + nz / l * d];
  }
  // the skin by height and depth round AT, for the pick (work3d.js biteIn): scene units in, how far right it lies there out. A table, made once
  let SK = null; const SY = 0.05, SZ = 0.06, SN = 28;
  function skinX(y, z) {
    if (!SK) { SK = []; for (let j = 0; j <= 36; j++) { const L = []; for (let i = 0; i <= 44; i++) { const p = rib(0.17 + i * 0.0075, Math.max(0.01, j * SY)); L.push([p[2], p[0]]); } const row = []; for (let n = 0; n <= SN; n++) { const w = -0.75 + n * SZ; let i = 0; while (i < 43 && L[i + 1][0] < w) i++; const a = L[i], b = L[i + 1], u = clamp((w - a[0]) / ((b[0] - a[0]) || 1)); row.push(mix(a[1], b[1], u)); } SK.push(row); } }
    const a = Math.max(0, Math.min(35.999, y / U / SY)), b = Math.max(0, Math.min(SN - 0.001, (z / U + 0.75) / SZ)), j = Math.floor(a), i = Math.floor(b), u = a - j, v = b - i; return mix(mix(SK[j][i], SK[j][i + 1], v), mix(SK[j + 1][i], SK[j + 1][i + 1], v), u) * U;
  }
  // (the way into the rock where the picks land, over a hand's breadth)
  function facing() { const e = 0.05, y = 0.24, dy = (skinX(y + e, AT.z) - skinX(y - e, AT.z)) / (2 * e), dz = (skinX(y, AT.z + e) - skinX(y, AT.z - e)) / (2 * e), l = Math.hypot(1, dy, dz); return [1 / l, -dy / l, -dz / l]; }
  const RT = 9, TC = 4.55 / 15;   // (the foot's length about, for the picture; where along it AT lies)
  // the seams: [[t, y] ...], how thick
  const SEAMS = [
    [[0.2, 0.3], [0.27, 0.42], [TC, 0.5], [0.36, 0.7], [0.42, 0.8], [0.48, 1.1], [0.55, 1.2], [0.6, 1.55], [0.68, 1.7]], 1.1,
    [[0.42, 0.8], [0.47, 0.56], [0.53, 0.62], [0.58, 0.36]], 0.6, [[0.48, 1.1], [0.47, 1.5], [0.51, 1.8], [0.5, 2.3]], 0.55, [[0.55, 1.2], [0.61, 1.0], [0.66, 1.08]], 0.5
  ];
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const YT = 2.6;   // (the picture's height in metres)
  function* seams(T) {
    const W = 1536, H = 448, R = rnd(77), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.lineCap = x.lineJoin = 'round'; return x; }, a = mk(), b = mk(), px = W / RT;
    const jag = (P, k) => { for (let n = 0, e = k; n < 4; n++, e *= 0.52) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); Q.push([(p[0] + q[0]) / 2 + (R() - 0.5) * l * e, (p[1] + q[1]) / 2 + (R() - 0.5) * l * e], q); } P = Q; } return P; };
    const run = (x, P, w) => { for (let i = 1; i < P.length; i++) { x.lineWidth = Math.max(1, w * (0.45 + 1.1 * R())); x.beginPath(); x.moveTo(...P[i - 1]); x.lineTo(...P[i]); x.stroke(); } };
    for (let i = 0; i < SEAMS.length; i += 2) {
      const base = SEAMS[i].map((q) => [q[0] * W, H - q[1] / YT * H]), w = SEAMS[i + 1], main = jag(base, 0.55);
      b.strokeStyle = '#fff'; b.globalAlpha = 0.075; for (let k = 0; k < 16; k++) { const o = (R() - 0.5) * 10, e = (R() - 0.5) * 10; run(b, main.map((q) => [q[0] + o, q[1] + e]), (0.4 - k * 0.022) * w * px); }
      a.strokeStyle = '#fff'; a.globalAlpha = 1; run(a, main, 0.028 * w * px); a.globalAlpha = 0.95; run(a, jag(base, 0.8), 0.018 * w * px);
      for (let k = 0; k < 13; k++) { const p = main[(R() * main.length) | 0], g = R() * 6.28, l = (0.12 + 0.3 * R()) * px; a.globalAlpha = 0.6 + 0.4 * R(); run(a, jag([p, [p[0] + Math.cos(g) * l * 0.5, p[1] + Math.sin(g) * l * 0.4], [p[0] + Math.cos(g + 0.5) * l, p[1] + Math.sin(g + 0.5) * l * 0.8]], 0.7), 0.012 * px); } yield;
    }
    const A = a.getImageData(0, 0, W, H), B = b.getImageData(0, 0, W, H).data, d = A.data; for (let i = 0; i < d.length; i += 4) { const n = R(); d[i + 1] = B[i]; d[i + 2] = 0; if (n > 0.9985) d[i + 2] = 255 * (0.4 + 0.6 * R()); } a.putImageData(A, 0, 0);
    const t = new T.CanvasTexture(a.canvas); t.anisotropy = 8; return t;
  }
  function ribMat(T, m, map) {
    const u = { uSeams: { value: map }, uStain: { value: new T.Vector4() }, uSeam: { value: new T.Vector4() }, uGlow: { value: new T.Color(0, 0, 0) }, uSpeck: { value: new T.Vector4() }, uRough: { value: 0.4 }, uMuch: { value: 1 }, uGlow2: { value: new T.Color(0, 0, 0) }, uStar: { value: 0 }, uBeat: { value: 1 } };
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
      s.vertexShader = 'attribute vec2 aQ; varying vec2 vOre;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vOre = aQ;');
      s.fragmentShader = 'uniform sampler2D uSeams; uniform vec4 uStain, uSeam, uSpeck; uniform vec3 uGlow, uGlow2; uniform float uMuch, uRough, uStar, uBeat; varying vec2 vOre; float oSeam, oSpeck;\n' + s.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n  { vec3 q = texture2D(uSeams, vOre).rgb; float l = dot(diffuseColor.rgb, vec3(0.33))/max(0.02, dot(diffuse, vec3(0.33))); oSeam = smoothstep(0.35, 0.8, q.r)*uMuch; oSpeck = q.b*uSpeck.a; float st = smoothstep(0.1, 0.75, q.g*(0.15 + 2.6*l))*uStain.a;'
          + ' diffuseColor.rgb = mix(diffuseColor.rgb, uStain.rgb*(0.1 + 2.3*l), st*0.8); diffuseColor.rgb = mix(diffuseColor.rgb, uSeam.rgb*(0.55 + 1.3*l), oSeam); diffuseColor.rgb = mix(diffuseColor.rgb, uSpeck.rgb, oSpeck); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, uRough, oSeam);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, uSeam.a*0.75, oSeam);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += mix(uGlow, uGlow2, smoothstep(-0.25, 0.25, sin(vOre.x*61.0 + 2.0*sin(vOre.y*23.0))))*(oSeam*oSeam + 0.05*smoothstep(0.3, 0.9, texture2D(uSeams, vOre).g))*uBeat + uSpeck.rgb*oSpeck*uStar;'); };
    m.customProgramCacheKey = () => 'afkMineRib'; AFKPost.shine(m, 0.16); return u;
  }

  // ---- broken stone: a ball cut by planes; flat faces
  function stone(T, R, r, det, n) {
    const g = new T.IcosahedronGeometry(1, det), P = g.attributes.position, L = []; for (let i = 0; i < (n || 10); i++) { const a = R() * 6.28, c = R() * 2 - 1, s = Math.sqrt(1 - c * c); L.push([s * Math.cos(a), c, s * Math.sin(a), 0.52 + 0.3 * R()]); }
    const sx = 0.8 + 0.5 * R(), sy = 0.65 + 0.4 * R(); for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); for (const q of L) { const d = x * q[0] + y * q[1] + z * q[2] - q[3]; if (d > 0) { x -= q[0] * d; y -= q[1] * d; z -= q[2] * d; } } P.setXYZ(i, x * r * sx, y * r * sy, z * r); }
    g.deleteAttribute('normal'); g.computeVertexNormals(); return g;
  }
  // a crystal: a prism of n uneven sides, its point cut by as many planes as they grew (some wide, some hardly there), now and then broken off flat; its foot sunk.
  // -> flat triangles, each corner [x, y, z, metres to three of its face's edges, metres up from the root]
  function crystal(R, r, l, n, tip, flat) {
    const A = [], K = []; let a = R() * 6.28; for (let i = 0; i < n; i++) { A.push(a); a += 6.2832 / n * (i % 2 ? 0.8 : 1.2) * (0.86 + 0.28 * R()); } const s = 6.2832 / (a - A[0]), a0 = A[0], y0 = -0.3 * l, y1 = l * (1 - tip), e = [(R() - 0.5) * r * 0.9, l, (R() - 0.5) * r * 0.9];
    for (let i = 0; i < n; i++) { const b = a0 + (A[i] - a0) * s; K.push([Math.cos(b) * r, Math.sin(b) * r, y1 + (R() - 0.5) * 0.3 * l * tip]); }
    const at = (i, y, k) => [K[i][0] * k, y, K[i][1] * k], F = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = at(i, y0, 0.86), b = at(i, K[i][2], 1), c = at(j, K[j][2], 1), d = at(j, y0, 0.86); F.push([a, b, c, d]);
      if (flat) { const m = (p, q) => p.map((x, h) => mix(x, q[h], flat)), b2 = m(b, e), c2 = m(c, e); F.push([b, b2, c2, c]); } else F.push([b, e, c]); }
    if (flat) F.push(Array.from({ length: n }, (_, i) => { const p = at(n - 1 - i, K[n - 1 - i][2], 1); return p.map((x, h) => mix(x, e[h], flat)); }));
    const O = [], ed = (p, a, b) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], l = Math.hypot(...u) || 1; return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / l; };
    for (const f of F) for (let i = 1; i < f.length - 1; i++) for (const p of [f[0], f[i], f[i + 1]]) O.push([...p, ...(f.length === 3 ? [ed(p, f[0], f[1]), ed(p, f[1], f[2]), ed(p, f[2], f[0])] : f.length === 4 ? [ed(p, f[0], f[1]), ed(p, f[1], f[2]), ed(p, f[2], f[3])] : [1, 1, 1]), p[1]]);
    return O;
  }
  // the crystals' matter. aE: metres to the face's edges and up from the root; aG: [what it is thick, its own number, how dark at the root]
  // (noise read from a small picture, its layers side by side: worked out in the shader the crystals took 0.3 s to link)
  let NT = null;
  function noiseTex(T) { if (NT) return NT; const n = 128, a = new Uint8Array(n * n), d = new Uint8Array(n * n * 4), r = rnd(77); for (let i = 0; i < n * n; i++) a[i] = r() * 256; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = a[k / 4]; d[k + 1] = a[((y + 239) % n) * n + (x + 37) % n]; d[k + 3] = 255; } NT = new T.DataTexture(d, n, n); NT.wrapS = NT.wrapT = T.RepeatWrapping; NT.magFilter = NT.minFilter = T.LinearFilter; NT.userData = { keep: true }; NT.needsUpdate = true; return NT; }
  function gemMat(T, env) {
    const u = { uThin: { value: new T.Color() }, uDeep: { value: new T.Color() }, uGlass: { value: new T.Vector4() }, uLines: { value: new T.Vector3() }, uLive: { value: 1 }, uNoise: { value: noiseTex(T) } }, m = new T.MeshStandardMaterial({ envMap: env, roughness: 0.1 });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
      s.vertexShader = 'attribute vec4 aE; attribute vec3 aG; varying vec4 vE; varying vec3 vG, vO, vF, vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vE = aE; vG = aG; vO = position; vF = normal; vW = (modelMatrix*vec4(position, 1.0)).xyz;');
      s.fragmentShader = `uniform sampler2D uNoise; uniform vec3 uThin, uDeep, uLines; uniform vec4 uGlass; uniform float uLive; varying vec4 vE; varying vec3 vG, vO, vF, vW; vec3 gIn; float gRough;
        float gh(vec3 p) { p = fract(p*vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y)*p.z); }
        float gn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); vec2 t = textureLod(uNoise, (i.xy + vec2(37.0, 239.0)*i.z + f.xy + 0.5)/128.0, 0.0).rg; return mix(t.x, t.y, f.z); }
        // the planes inside: the far sides and old breaks, as pieces light and dark
        float gp(vec3 p, float k) { vec3 q = vec3(dot(p, vec3(0.62, 0.71, 0.33)), dot(p, vec3(-0.54, 0.38, 0.75)), dot(p, vec3(0.31, -0.66, 0.68))); return gh(floor(q + k)); }
        vec3 gd(float f, vec3 n) { vec3 a = dFdx(vO), b = dFdy(vO), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1); return (r1*dFdx(f) + r2*dFdy(f))/(abs(d) < 1e-12 ? 1e-12 : d); }
        ` + s.fragmentShader
        .replace('#include <map_fragment>', `
          vec3 gN = normalize(vF), gV = normalize(cameraPosition - vW); float gs = vG.x, ge = min(vE.x, min(vE.y, vE.z)), bw = max(0.0035 + 0.05*gs, 1.5*fwidth(vO.x) + 1.5*fwidth(vO.y)), k1 = vG.y*17.0;
          // (each edge a narrow bevel of its own; lines grown across or along the crystal, washed out where they are finer than the picture)
          vec3 b3 = vec3(1.0) - smoothstep(vec3(0.0), vec3(bw), vE.xyz), gB = gN - (gd(vE.x, gN)*b3.x + gd(vE.y, gN)*b3.y + gd(vE.z, gN)*b3.z)*0.42;
          float a1 = vE.w*(5.0/gs) + k1, a2 = (vE.x - vE.z)*(7.0/gs) + k1, w1 = fwidth(a1), w2 = fwidth(a2);
          float s1 = (gn(vec3(a1, k1, 1.0)) + 0.5*gn(vec3(a1*2.7, k1, 5.0)))*smoothstep(0.9, 0.2, w1), s2 = (gn(vec3(a2, k1, 2.0)) + 0.5*gn(vec3(a2*2.7, k1, 7.0)))*smoothstep(0.9, 0.2, w2);
          vec3 g1 = vec3(0.0); { vec3 t1 = gd(vE.w, gN), t2 = normalize(gd(vE.x - vE.z, gN) + 1e-5); g1 = t1*(s1 - 0.75)*uLines.x + t2*(s2 - 0.75)*uLines.y; }
          float gw = gn(vO*(1.1/gs) + k1); gB = normalize(gB + g1 + (vec3(gw, gn(vO*(1.3/gs) + 9.0), gn(vO*(0.9/gs) + 4.0)) - 0.5)*0.10);
          // the light's way through: long at the middle of a face and at the root, short at edges and point
          float fr = pow(1.0 - clamp(dot(gB, gV), 0.0, 1.0), 4.0), up = clamp(vE.w/(gs*5.0), 0.0, 1.0);
          vec3 gR = refract(-gV, gB, 0.62); float way = (0.25 + 0.75*smoothstep(0.0, gs*0.55, ge))*(1.25 - 0.75*up);
          float p1 = gp((vO + gR*gs*0.55)*(1.25/gs), k1), p2 = gp((vO + gR*gs*1.3)*(0.85/gs), k1 + 3.7), pl = (0.6*p1 + 0.4*p2 - 0.5)*uGlass.z;
          vec3 vq = (vO + gR*gs*0.4)*(1.5/gs) + k1; float vl = gn(vq + 1.3*gn(vq*1.7)); vl = pow(1.0 - abs(2.0*vl - 1.0), 5.0)*smoothstep(0.35, 0.7, gn(vq*0.6 + 11.0));
          float ab = exp(-uGlass.x*way*(1.0 - 0.9*pl)); vec3 gC = mix(uDeep, uThin, clamp(ab*1.25, 0.0, 1.0))*(1.0 + 0.7*pl); gC = mix(gC, mix(uThin, vec3(1.0), 0.35)*0.75, clamp(vl*uGlass.y, 0.0, 1.0)); gC *= 0.85 + 0.3*s1*uLines.x/0.3;
          float tn = smoothstep(0.42, 0.75, gn(vO*(0.8/gs) + k1 + 20.0) + 0.25*(s2 - 0.7))*uLines.z; gC = mix(gC, gC*vec3(0.42, 0.40, 0.44), tn);
          float rt = smoothstep(-0.6, 2.2, vE.w/gs); gC *= mix(vG.z, 1.0, rt);
          diffuseColor.rgb = gC*mix(0.42, 1.0, metalness); gRough = tn*0.3 + 0.12*vl*uGlass.y + 0.1*gw*(uLines.y + uLines.z) + 0.3*max(b3.x, max(b3.y, b3.z));
          // (what comes back out of it: more where a plane inside throws it back, a little warmer toward the point)
          gIn = mix(uDeep, uThin, clamp(ab*1.4 + 0.35*pl, 0.0, 1.0))*(0.35 + 0.9*max(0.0, pl) + 0.4*b3.x*b3.z)*uGlass.w*(1.0 - fr)*mix(vG.z, 1.0, rt)*uLive;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor + gRough, 0.05, 1.0);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize((viewMatrix*vec4(gB, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += gIn;'); };
    m.customProgramCacheKey = () => 'afkMineGem'; m.extensions = { derivatives: true }; AFKPost.shine(m, 0.1); return { m, u };
  }
  // crystals gathered into one mesh: add(corners, root's place, way, dy, turn, thick, dark at the root)
  function gems(T) {
    const P = [], N = [], E = [], G = [], up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), tw = new T.Quaternion(), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); let k = 0;
    return { get n() { return P.length; }, add(O, p, n, dy, turn, r, dark) { q.setFromUnitVectors(up, v.set(...n)).multiply(tw.setFromAxisAngle(up, turn)); k = (k + 0.381966) % 1;
      for (let i = 0; i < O.length; i += 3) { const T3 = [a, b, c]; for (let h = 0; h < 3; h++) { const o = O[i + h]; T3[h].set(o[0], o[1], o[2]).applyQuaternion(q); T3[h].x += p[0] + n[0] * dy; T3[h].y += p[1] + n[1] * dy; T3[h].z += p[2] + n[2] * dy; P.push(T3[h].x, T3[h].y, T3[h].z); E.push(o[3], o[4], o[5], o[6]); G.push(r, k, dark); }
        const f = b.clone().sub(a).cross(v.copy(c).sub(a)).normalize(); for (let h = 0; h < 3; h++) N.push(f.x, f.y, f.z); } },
      mesh(m) { const g = new T.BufferGeometry(), f = (n, A, w) => g.setAttribute(n, new T.Float32BufferAttribute(A, w)); f('position', P, 3); f('normal', N, 3); f('aE', E, 4); f('aG', G, 3); g.computeBoundingSphere(); return new T.Mesh(g, m); } };
  }
  // a cut stone (stone()) as corners for the gems: its middle light, no edges known
  const lump = (g, r) => { const P = g.attributes.position, O = []; for (let i = 0; i < P.count; i++) O.push([P.getX(i), P.getY(i), P.getZ(i), r, r, r, P.getY(i) + r * 1.5]); return O; };
  const at = (t, y) => { const e = 0.004, p = rib(t, y), a = rib(t + e, y), b = rib(t, y + 0.05), u = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], v = [b[0] - p[0], b[1] - p[1], b[2] - p[2]], n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1; return { p, n: n.map((x) => -x / l) }; };

  // the ore's pieces along the seams, on the floor, in the cart: name -> a group; the tier shows some of them (dye)
  function* ores(K, M, me, root, HEAP) {
    const T = K.T, R = rnd(91), J = window.AFKJoinery, S = {}, X = {}, get = (k) => S[k] || (S[k] = J.maker(T, K.S, M, 700)), gem = (k) => X[k] || (X[k] = gems(T)), up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), tw = new T.Quaternion();
    const put = (set, g, p, n, dy, m) => { v.set(...n); q.setFromUnitVectors(up, v); q.multiply(tw.setFromAxisAngle(up, R() * 6.28)); e.setFromQuaternion(q); const k = 0.78 + 0.4 * R(); get(set).geo(m || 'ore', g, p[0] + n[0] * dy, p[1] + n[1] * dy, p[2] + n[2] * dy, e.x, e.y, e.z, null, { col: [k, k, k], box: !!m }); };
    const grow = (set, p, n, r, l, tip, dy, dark) => gem(set).add(crystal(R, r, l, R() < 0.7 ? 6 : 5, tip, R() < 0.16 ? 0.35 + 0.3 * R() : 0), p, n, dy, R() * 6.28, r, dark);
    const busy = (p) => p[0] < 1.55 && p[2] > -0.7 && p[2] < 0.95;   // (the pick's way)
    const lean = (n, k) => { const a = [n[0] + (R() - 0.5) * k, n[1] + (R() - 0.35) * k, n[2] + (R() - 0.5) * k], l = Math.hypot(...a); return a.map((x) => x / l); };
    // (round a place on the skin, a way and so far along it)
    const side = (o) => { const s = v.set(-o.n[2], 0, o.n[0]).normalize().toArray(), t = [o.n[1] * s[2], o.n[2] * s[0] - o.n[0] * s[2], -o.n[1] * s[0]]; return Object.assign((a, d) => [0, 1, 2].map((i) => o.p[i] + (s[i] * Math.cos(a) + t[i] * Math.sin(a)) * d), { s, t }); };
    // a druse: one or two that had room, others crowding out from the same root, small ones round its foot, and the rock it came through broken up about it
    const druse = (set, more, o, l, thick, tip, n) => { l = Math.min(l, 0.31);
      const off = side(o), s = off.s, t = off.t, out = (a, k) => { const c = o.n.map((x, i) => x + (s[i] * Math.cos(a) + t[i] * Math.sin(a)) * k), m = Math.hypot(...c); return c.map((x) => x / m); };
      let a = R() * 6.28; grow(set, o.p, lean(o.n, 0.35), l * thick, l, tip, -l * 0.08, 0.35);
      for (let j = 1; j < n; j++) { a += 2.4 + 0.5 * (R() - 0.5); const k = 0.4 + 0.45 * R(), m = l * k; grow(j > 2 ? more : set, off(a, l * thick * (0.9 + 0.7 * R())), out(a, 0.35 + 0.65 * R()), m * thick * (1 + 0.5 * R()), m, tip, -m * 0.12, 0.3); }
      for (let j = 0; j < 8; j++) { const b = R() * 6.28, m = l * (0.12 + 0.24 * R() * R()); grow(j > 4 ? more : set, off(b, l * thick * (1.1 + 1.3 * R())), out(b, 0.7 * R()), m * thick * 1.4, m, tip, -m * 0.15, 0.35); }
      for (let j = 0; j < 4; j++) { const b = j * 1.6 + R(), m = l * (0.16 + 0.14 * R()); put(set, stone(T, R, m, 1, 9), off(b, l * thick * (1.5 + 1.1 * R())), o.n, -m * 0.45, 'host'); }
    };
    let c = 0; for (let i = 0; i < SEAMS.length; i += 2) {
      const L = SEAMS[i], w = SEAMS[i + 1], N = Math.round(L.length * (i ? 2.6 : 3.4));
      for (let k = 0; k < N; k++) {
        const f0 = (k + 0.2 + 0.6 * R()) / N * (L.length - 1), fc = Math.round(f0 * 0.9) / 0.9, f = Math.max(0, Math.min(L.length - 1.01, mix(f0, fc, 0.75))), a = Math.min(L.length - 2, Math.floor(f)), u = f - a, o = at(mix(L[a][0], L[a + 1][0], u) + (R() - 0.5) * 0.02, mix(L[a][1], L[a + 1][1], u) + (R() - 0.5) * 0.2), b = busy(o.p), z = (0.5 + R() * R() * 1.1) * w; c++;
        const r = b ? 0.028 + 0.016 * R() : 0.085 * z + 0.02; put('lump' + (c % 3 ? ':all' : ''), stone(T, R, r, 1, 8), o.p, o.n, b ? -0.012 : -r * 0.3);
        if (b) { for (let j = 0; j < 3; j++) { const p = [o.p[0], o.p[1] + (R() - 0.5) * 0.06, o.p[2] + (R() - 0.5) * 0.06], d = lean(o.n, 0.9); grow('blade', p, d, 0.008 + 0.006 * R(), 0.03 + 0.012 * R(), 0.4, -0.008, 0.4); grow('point', p, d, 0.012 + 0.008 * R(), 0.026 + 0.01 * R(), 0.6, -0.01, 0.4); } }
        else if (c % 3) { const l = 0.1 + 0.15 * z; druse('blade', 'blade:more', o, l * (1.0 + 0.55 * R()), 0.11 + 0.06 * R(), 0.26 + 0.2 * R(), 3 + (R() * 4 | 0)); druse('point', 'point', o, (0.05 + 0.06 * z) * (1.35 + 0.6 * R()), 0.29 + 0.1 * R(), 0.45 + 0.2 * R(), 2 + (R() * 3 | 0)); }
        if (c % 4 === 1 && !b) { const s = (0.04 + 0.05 * z) * 1.35; gem('orb').add(lump(stone(T, R, s, 2, 16), s), o.p, o.n, -s * 0.15, R() * 6.28, s, 0.7); for (let j = 0; j < 4; j++) { const b = j * 1.6 + R(), d = s * (1.0 + 0.2 * R()); put('orb', stone(T, R, s * (0.3 + 0.2 * R()), 1, 9), side(o)(b, d), o.n, -s * 0.3, 'host'); } }
        if (k % 6 === 5) yield;
      } yield;
    }
    // fresh broken ore at the foot, on the floor, heaped in the cart: crystals broken off lie about singly and in pieces of the druse
    let hn = 0; for (const [x, y, z, r] of HEAP.ore) { const n = lean([0, 1, 0], 1.4); put('lump:all', stone(T, R, r, 1, 8), [x, y, z], n, 0); if (r > 0.045) { put('lump', stone(T, R, r * 0.5, 1, 7), [x + r, y * 0.9, z + 0.04], n, 0);
      const o = { p: [x, y, z], n: lean([0, 1, 0.25], 0.9) }; put('blade', stone(T, R, r * 0.8, 1, 10), [x, y, z], n, -r * 0.25, 'host'); put('point', stone(T, R, r * 0.8, 1, 10), [x, y, z], n, -r * 0.25, 'host');
      for (let j = 0; j < 5; j++) { const d = lean(j < 3 ? o.n : [0, 0.5, 0.2], j < 3 ? 1.2 : 2), p = [x + (R() - 0.5) * r * (j < 3 ? 0.8 : 2.4), y + r * (j < 3 ? 0.35 : 0.1), z + (R() - 0.5) * r * (j < 3 ? 0.8 : 2.4)], m = r * (0.9 + 0.9 * R()); grow('blade', p, d, m * 0.2, m, 0.34, 0, 0.6); grow('point', p, d, m * 0.36, m * 0.85, 0.55, 0, 0.6); }
      gem('orb').add(lump(stone(T, R, r * 0.8, 1, 12), r * 0.8), [x, y, z], n, 0, R() * 6.28, r * 0.8, 0.7); } if (++hn % 6 === 0) yield; } yield;
    for (const k of new Set([...Object.keys(S), ...Object.keys(X)])) { const g = S[k] ? S[k].done() : new T.Group(); g.name = 'mine:ore:' + k; if (X[k]) g.add(X[k].mesh(M.gem.m)); g.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = !!K.q.shadows; } }); root.add(g); me.sets[k] = g; yield; }
  }

  // ---- what flies as the pick lands: splinters of the rock and of the ore, falling, bouncing once, lying a moment; dust; sparks. All of it there from the start, moved by the place's clock, gone with the place
  const BITS = 48, PUFF = 30;
  function bits(T, K) {
    const R = rnd(4), shard = (seed) => { const r = rnd(seed), g = stone(T, r, 1, 0, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.25, p.getY(i) * 0.5, p.getZ(i) * 0.75); g.computeVertexNormals(); return g; };
    const mk = (n, seed, o) => { const m = new T.InstancedMesh(shard(seed), new T.MeshStandardMaterial(Object.assign({ flatShading: true, envMap: K.envTex(), envMapIntensity: 0.45 }, o)), BITS), z = new T.Matrix4().makeScale(0, 0, 0), w = new T.Color(1, 1, 1); for (let i = 0; i < BITS; i++) { m.setMatrixAt(i, z); m.setColorAt(i, w); } m.name = 'mine:bits:' + n; m.frustumCulled = false; m.receiveShadow = !!K.q.shadows; m.instanceMatrix.setUsage(T.DynamicDrawUsage); return m; };
    const rock = mk('rock', 8, { roughness: 0.95 }), ore = mk('ore', 21, { roughness: 0.3 }), L = [];
    const P = new Float32Array(PUFF * 3), C = new Float32Array(PUFF * 4), Z = new Float32Array(PUFF * 2), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aC', new T.BufferAttribute(C, 4)); g.setAttribute('aS', new T.BufferAttribute(Z, 2));
    const pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 600 } },
      vertexShader: 'attribute vec4 aC; attribute vec2 aS; uniform float uH; varying vec4 vC; varying float vS; void main() { vC = aC; vS = aS.y; vec4 p = modelViewMatrix*vec4(position, 1.0); gl_Position = projectionMatrix*p; gl_PointSize = aC.a > 0.0 ? max(1.5, aS.x*uH*projectionMatrix[1][1]/-p.z) : 0.0; }',
      fragmentShader: 'varying vec4 vC; varying float vS; float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23)))*43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }\n'
        + 'void main() { vec2 q = gl_PointCoord*2.0 - 1.0; float r = length(q), a; if (vS < 0.0) a = smoothstep(1.0, 0.1, r); else { float w = n(q*1.6 + vS) + 0.5*n(q*3.7 + vS*2.0); a = smoothstep(1.0, 0.15, r)*smoothstep(0.35, 1.1, w); } a *= vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const puff = new T.Points(g, pm); puff.name = 'mine:bits:dust'; puff.frustumCulled = false; puff.renderOrder = 3; puff.onBeforeRender = (r) => { pm.uniforms.uH.value = r.getRenderTarget() ? r.getRenderTarget().height / 2 : r.domElement.height / 2; };
    const D = [], mt = new T.Matrix4(), q = new T.Quaternion(), dq = new T.Quaternion(), ax = new T.Vector3(), ps = new T.Vector3(), sc = new T.Vector3(), cl = new T.Color(), own = { ore: ore.material, rock: rock.material, dust: new T.Color(), spark: 0 }; let nr = 0, no = 0, np = 0;
    // (metres, from the point of the pick; out: away from the face)
    const throwOne = (m, i, p, s, v, up) => { L[(m === ore ? BITS : 0) + i] = { m, i, t: 0, p: p.slice(), v: [-(0.4 + v * R() * R() * 1.7), up * (0.1 + 0.9 * R()), (R() - 0.35) * 2.6], q: new T.Quaternion().setFromAxisAngle(ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), R() * 6), w: [R() - 0.5, R() - 0.5, R() - 0.5].map((x) => x * 34), s: [s * (0.7 + 0.8 * R()), s * (0.6 + 0.7 * R()), s * (0.6 + 0.6 * R())], life: 1.9 + 0.9 * R(), down: 0 }; const k = 0.65 + 0.6 * R(); m.setColorAt(i, cl.setRGB(k, k, k)); m.instanceColor.needsUpdate = true; };
    function hit(tip, k) {
      const p = [tip.x / U - 0.015, tip.y / U + 0.01, tip.z / U], j = () => [p[0], p[1] + (R() - 0.5) * 0.05, p[2] + (R() - 0.5) * 0.05];
      for (let i = Math.round(13 * k); i--; nr = (nr + 1) % BITS) throwOne(rock, nr, j(), R() < 0.3 ? 0.015 + 0.009 * R() : 0.007 + 0.007 * R(), 1.5, 2.1);
      for (let i = Math.round(8 * k); i--; no = (no + 1) % BITS) throwOne(ore, no, j(), R() < 0.35 ? 0.014 + 0.008 * R() : 0.007 + 0.006 * R(), 1.7, 2.3);
      for (let i = 7; i--; np = (np + 1) % PUFF) D[np] = { t: 0, p: j(), v: [-0.15 - 0.55 * R(), 0.05 + 0.4 * R(), (R() - 0.4) * 0.5], s: 0.05 + 0.05 * R(), life: 0.7 + 0.6 * R(), n: 1 + R() * 50, a: 0.34 };
      if (own.spark) for (let i = 5 + (R() * 4 | 0); i--; np = (np + 1) % PUFF) D[np] = { t: 0, p: j(), v: [-0.6 - 2.2 * R(), 0.2 + 1.9 * R(), (R() - 0.4) * 2.4], s: 0.005 + 0.004 * R(), life: 0.16 + 0.24 * R(), n: -1, a: 1 };
    }
    let any = false;
    function step(dt) {
      dt = Math.min(dt, 0.05); let live = false; if (!L.length && !D.length || !(dt > 0)) return;
      for (const b of L) { if (!b || b.t > b.life) continue; b.t += dt; live = true;
        if (b.down < 2) { b.v[1] -= 9.8 * dt; for (let a = 0; a < 3; a++) b.p[a] += b.v[a] * dt;
          const f = floorY(b.p[0], b.p[2]) + b.s[1] * 0.4; if (b.p[1] < f) { b.p[1] = f; if (++b.down < 2 && b.v[1] < -0.6) { b.v[1] *= -0.28; b.v[0] *= 0.5; b.v[2] *= 0.5; b.w = b.w.map((x) => x * 0.45); } else { b.down = 2; b.lay = 1; } }
          else if (b.v[0] > -0.05 || b.t > 0.05) { const sx = skinX(b.p[1] * U, b.p[2] * U) / U; if (b.p[0] > sx - 0.01 && b.p[2] > -0.7 && b.p[2] < 0.85) { b.p[0] = sx - 0.01; b.v[0] = -0.3 * Math.abs(b.v[0]) - 0.1; } }
          const w = Math.hypot(...b.w) || 1; b.q.premultiply(dq.setFromAxisAngle(ax.set(b.w[0] / w, b.w[1] / w, b.w[2] / w), w * dt)); }
        else if (b.lay > 0) { b.lay -= dt * 9; ax.set(0, 1, 0).applyQuaternion(b.q); dq.setFromUnitVectors(ax, ps.set(0, ax.y < 0 ? -1 : 1, 0)); q.identity().slerp(dq, Math.min(1, dt * 14)); b.q.premultiply(q); }   // (it topples onto its flat side)
        const k = b.t > b.life ? 0 : sm(b.life, b.life - 0.45, b.t); mt.compose(ps.set(...b.p), b.q, sc.set(b.s[0] * k, b.s[1] * k, b.s[2] * k)); b.m.setMatrixAt(b.i, mt); }
      D.forEach((b, i) => { if (!b || b.t > b.life) return; b.t += dt; live = true; const u = clamp(b.t / b.life), h = b.n < 0; if (h) b.v[1] -= 9.8 * dt; else for (let a = 0; a < 3; a++) b.v[a] *= Math.exp(-2.6 * dt); for (let a = 0; a < 3; a++) b.p[a] += b.v[a] * dt;
        P.set(b.p, i * 3); Z[i * 2] = b.s * (h ? 1 - 0.6 * u : 1 + 2.6 * Math.sqrt(u)) * U; Z[i * 2 + 1] = b.n; if (h) C.set([2.6, 1.5 - 0.8 * u, 0.6 - 0.45 * u, u >= 1 ? 0 : 1], i * 4); else C.set([own.dust.r, own.dust.g, own.dust.b, u >= 1 ? 0 : b.a * sm(0, 0.12, u) * (1 - u)], i * 4); });
      if (live || any) { rock.instanceMatrix.needsUpdate = ore.instanceMatrix.needsUpdate = true; for (const n in g.attributes) g.attributes[n].needsUpdate = true; } any = live;
    }
    return { own, hit, step, all: [rock, ore, puff], count: () => L.filter((b) => b && b.t <= b.life).length };
  }

  // ---- timber: a round prop with its rough hewn faces, wedged under a squared cap
  const post = (B, x, z, h, r, lx, lz) => { const W = window.AFKWorkshops.kit; W.taper(B, 'old', [[x + (lx || 0), 0, z + (lz || 0)], [x + (lx || 0) * 0.5 + 0.01, h * 0.5, z], [x, h, z]], (t) => r * (1.08 - 0.14 * t + 0.03 * Math.sin(t * 17 + x * 3)), 0.94, { n: 14, seg: 14, up: [0, 0, 1], ao: (a, y) => 0.62 + 0.38 * sm(0, 0.5, y) }); B.cyl('cut', r * 1.0, r * 1.0, 0.012, x, h + 0.004, z); };
  const wedge = (B, x, y, z, s) => { B.box('oak', 0.2, 0.035, 0.1, x + s * 0.05, y, z + 0.05, 0, 0.2 * s, s * 0.13); B.box('oak', 0.18, 0.03, 0.08, x - s * 0.06, y + 0.022, z + 0.06, 0, -0.1 * s, -s * 0.12); };
  const dog = (B, x, y, z, a) => B.tilt(x, y, z, 0, 0, a, () => { B.tube('iron', [[0, 0.09, -0.02], [0, 0.09, 0.022], [0, 0, 0.026], [0, -0.09, 0.022], [0, -0.09, -0.02]], 0.0085, { n: 14, seg: 6 }); });
  // a set against the wall: two props, a cap, planks behind them holding the rock
  function* timbers(B) {
    const z = ZB + 0.42, h = 2.08;
    for (const [x, r, l] of [[-7.6, 0.11, 0.05], [-5.1, 0.12, -0.04], [-2.5, 0.115, 0.06], [0.72, 0.125, -0.05], [9.7, 0.12, 0.05]]) { post(B, x, z, h, r, l, 0.05); wedge(B, x, h + 0.02, z, x < 0 ? 1 : -1); }
    B.box('dark', 4.0, 0.23, 0.24, -6.9, h + 0.165, z, 0, 0, 0.012); B.box('dark', 4.9, 0.24, 0.25, -1.55, h + 0.17, z + 0.01, 0, 0, -0.008); yield;
    for (const x of [-5.1, -2.5, 0.72]) { dog(B, x + 0.03, h + 0.06, z + 0.135, 0.5); B.box('dark', 0.13, 0.8, 0.12, x + (x > 0 ? -0.36 : 0.36), h - 0.27, z, 0, 0, x > 0 ? 0.8 : -0.8); }
    // lagging: split boards, one slipped, one broken short
    for (const [x0, x1, y, a, m] of [[-5.1, -2.5, 0.42, 0.01, 'old'], [-5.1, -2.5, 0.78, -0.02, 'oak'], [-5.1, -2.5, 1.16, 0.015, 'old'], [-5.1, -2.5, 1.5, -0.01, 'dark'], [-2.5, 0.72, 1.86, 0.012, 'old'], [-2.5, 0.72, 1.55, -0.014, 'dark'], [-2.5, -0.9, 1.2, 0.05, 'old'], [-7.6, -5.1, 1.7, 0, 'old'], [-7.6, -5.1, 1.2, 0.03, 'dark']]) B.box(m, x1 - x0 + 0.26, 0.2 + 0.07 * B.R(), 0.035, (x0 + x1) / 2, y, z - 0.15, 0.03, 0, a); yield;
    // the drift's mouth: heavier, its cap doubled; more sets going in
    for (let i = 0; i < 5; i++) { const zz = ZB + 0.38 - i * 1.55, dx = DRIFT(zz), w = 0.93, k = i ? 0.105 : 0.14, hh = DH - 0.12 - i * 0.03; for (const s of [-1, 1]) { post(B, DM + dx + s * w, zz, hh, k, s * 0.07, 0.02); if (!i) wedge(B, DM + dx + s * w, hh + 0.02, zz, -s); } B.box('dark', 2.35, i ? 0.19 : 0.25, i ? 0.19 : 0.26, DM + dx, hh + (i ? 0.1 : 0.165), zz, 0, 0, 0.012 * (i % 2 ? 1 : -1)); if (!i) { for (const s of [-1, 1]) dog(B, DM + dx + s * (w - 0.02), hh + 0.05, zz + 0.145, s * -0.5); B.box('dark', 2.7, 0.17, 0.2, DM + dx + 0.05, hh + 0.375, zz - 0.03, 0, 0, 0.015); } yield; }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const zz = ZB + 0.38 - (i + 0.5) * 1.55; B.box(j % 2 ? 'old' : 'dark', 0.03, 0.18, 1.6, DM + DRIFT(zz) + 1.05, 0.5 + j * 0.42, zz, 0, 0.12, 0); }
  }
  const DM = (DX[0] + DX[1]) / 2, DRIFT = (z) => 0.12 * (ZB - z) + 0.018 * Math.pow(Math.max(0, ZB - z), 2);

  // ---- the track: out of the drift, round a little to the left, its end by the working face
  const track = (s) => { const z = 0.55 - s, x = DM + (z > ZB ? 0.12 * (ZB - z) : DRIFT(z)); return [x, z]; };
  function* rails(B) {
    const G = 0.27, len = 10.4; for (let s = 0.1; s < len; s += 0.52) { const a = track(s - 0.05), b = track(s + 0.05), y = Math.atan2(b[0] - a[0], b[1] - a[1]), p = track(s); B.box(B.R() < 0.4 ? 'dark' : 'old', 0.92 + 0.08 * B.R(), 0.09, 0.15, p[0], 0.012, p[1], 0, y + PI + (B.R() - 0.5) * 0.08, (B.R() - 0.5) * 0.02, { ao: () => 0.55 + 0.45 * lit(p[0], p[1]) }); if (s < 6) for (const q of [-1, 1]) for (const o of [-1, 1]) B.box('iron', 0.03, 0.02, 0.03, p[0] + q * G + o * 0.033, 0.066, p[1] + 0.03); } yield;
    for (const q of [-1, 1]) { const P = [], H = []; for (let s = 0; s <= len; s += 0.4) { const a = track(s - 0.05), b = track(s + 0.05), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, p = track(s); P.push([p[0] + nx * q * G, 0.075, p[1] + nz * q * G]); H.push([p[0] + nx * q * G, 0.116, p[1] + nz * q * G]); } B.tube('iron', P, 0.021, { n: 60, seg: 4 }); B.tube('rail', H, 0.0165, { n: 60, seg: 7 }); }
    // the stop at its end
    const e = track(0); B.box('dark', 0.9, 0.17, 0.17, e[0], 0.3, e[1] + 0.05, 0, 0.12, 0); for (const s of [-1, 1]) { B.box('dark', 0.14, 0.4, 0.14, e[0] + s * 0.32, 0.2, e[1] + 0.12, 0.1, 0.12, 0); }
  }

  // ---- what the miners left standing
  const pick = (B, x, y, z, rx, ry, rz) => B.tilt(x, y, z, rx, ry, rz, () => { B.cyl('oak', 0.016, 0.02, 0.86, 0, 0.43, 0); B.tube('iron', [[-0.3, 0.77, 0], [-0.16, 0.84, 0], [0, 0.865, 0], [0.16, 0.84, 0], [0.3, 0.77, 0]], 0.02, { n: 16, seg: 6 }); B.box('iron', 0.09, 0.06, 0.055, 0, 0.86, 0); });
  const shovel = (B, x, y, z, rx, ry, rz) => B.tilt(x, y, z, rx, ry, rz, () => { B.cyl('oak', 0.015, 0.018, 0.95, 0, 0.78, 0); B.cyl('oak', 0.014, 0.014, 0.16, 0, 1.26, 0, 0, 0, PI / 2); const T = B.T, s = new T.Shape(); s.moveTo(-0.12, 0.33); s.quadraticCurveTo(-0.135, 0.1, 0, 0); s.quadraticCurveTo(0.135, 0.1, 0.12, 0.33); s.closePath(); B.geo('iron', new T.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }), 0, 0, 0, 0.12, 0, 0, null, { box: true }); B.cyl('iron', 0.024, 0.02, 0.16, 0, 0.38, 0); });
  const bucket = (B, x, y, z, r, h, f) => { B.barrel(x, y, z, r, h, { open: f || 'dark' }); B.tube('iron', [[x - r * 0.86, y + h * 0.9, z], [x - r * 0.7, y + h * 1.18, z + 0.05], [x, y + h * 1.35, z + 0.09], [x + r * 0.7, y + h * 1.18, z + 0.05], [x + r * 0.86, y + h * 0.9, z]], 0.007, { n: 18, seg: 6 }); };
  const coil = (B, x, y, z, r) => { for (let i = 0; i < 5; i++) B.tor('rope', r - (i % 2) * 0.02, 0.016, x + 0.006 * i, y + 0.017 + i * 0.026, z, PI / 2, 0, i * 0.8, null, { seg: 26 }); };
  function* things(B) {
    // a ladder against the wall, up to a hole
    B.tilt(-1.55, 0, ZB + 0.95, -0.2, 0.05, 0.02, () => { for (const s of [-1, 1]) B.cyl('old', 0.03, 0.036, 2.9, s * 0.2, 1.45, 0); for (let i = 0; i < 9; i++) B.cyl('oak', 0.017, 0.017, 0.46, 0, 0.26 + i * 0.3, 0.004, 0, 0, PI / 2 + (B.R() - 0.5) * 0.05); });
    pick(B, 0.2, 0.0, ZB + 0.98, -0.24, 0.3, -0.1); shovel(B, -0.32, 0.02, ZB + 0.92, -0.17, -0.2, 0.06); bucket(B, -0.72, 0, ZB + 1.2, 0.17, 0.3, 'soot'); yield;
    // crates, a keg, rope: by the wall, and right of the face with a lantern standing on them
    B.crate(-2.7, 0, -2.2, 0.62, 0.42, 0.46, 0.2, 'old'); B.crate(-2.62, 0.45, -2.22, 0.5, 0.34, 0.4, -0.15, 'oak'); B.barrel(-3.5, 0, -2.45, 0.27, 0.72); coil(B, -2.1, 0, -1.75, 0.2);
    B.crate(LX, 0, LZ, 0.52, 0.4, 0.4, 0.35, 'oak'); coil(B, LX + 0.02, 0.425, LZ - 0.02, 0.15); B.lantern(LX - 0.1, 0.425 + 0.31, LZ + 0.1); yield;
    // the windlass over a sump: two crutches, the roller, its crank, the rope going down
    B.at(-4.35, 0, -1.55, 0.15, () => { for (const s of [-1, 1]) { B.box('dark', 0.09, 1.02, 0.1, s * 0.52, 0.5, 0.12, -0.24); B.box('dark', 0.09, 1.02, 0.1, s * 0.52, 0.5, -0.12, 0.24); B.box('dark', 0.1, 0.09, 0.95, s * 0.52, 0.045, 0); } B.cyl('old', 0.085, 0.085, 1.14, 0, 0.98, 0, 0, 0, PI / 2); for (let i = 0; i < 9; i++) B.tor('rope', 0.095, 0.014, -0.16 + i * 0.029, 0.98, 0, 0, PI / 2, 0, null, { seg: 18 }); B.cyl('rope', 0.012, 0.012, 0.95, 0.09, 0.5, 0.1); B.tube('iron', [[0.57, 0.98, 0], [0.7, 0.98, 0], [0.72, 0.8, 0.06], [0.74, 0.68, 0.1], [0.92, 0.68, 0.1]], 0.013, { n: 16, seg: 7 }); for (const s of [-1, 1]) B.box('dark', 0.95, 0.12, 0.1, 0, 0.06, s * 0.36); B.box('soot', 0.9, 0.01, 0.62, 0, 0.012, 0, 0, 0, 0, { col: [0.02, 0.02, 0.02] }); }); yield;
    // lanterns on their hooks: on the prop behind him, by the windlass, down the drift
    for (const [x, y, z] of LAMPS) { B.tube('iron', [[x, y + 0.02, z - 0.27], [x, y + 0.09, z - 0.18], [x, y + 0.09, z - 0.02], [x, y + 0.01, z]], 0.008, { n: 14, seg: 6 }); B.lantern(x, y, z); }
  }
  const LX = 3.5, LZ = 0.98, LAMPS = [[0.72, 1.72, ZB + 0.82], [-2.5, 1.7, ZB + 0.82], [DM + 1.05, 1.5, ZB - 2.35]];

  // ---- the rock around: wall, vault, drift, floor
  const wallA = chunks(41, 0.85, 0.5), wallB = chunks(42, 0.3, 0.16), wallC = chunks(43, 0.12, 0.05);
  // s: how far up along it; it leans in overhead
  const bend = (s) => { const a = clamp((s - 1.95) / 1.5) * 1.25, l = Math.min(s, 1.95), q = Math.max(0, s - 1.95); return [l + q * Math.cos(a * 0.75), 0.05 * s + q * Math.sin(a * 0.75)]; };
  function* gallery(K, M, put) {
    const T = K.T, hi = K.q.density >= 1, st = hi ? 0.06 : 0.11, x0 = -5.2, x1 = 8.8, nu = Math.round((x1 - x0) / st), nv = Math.round(3.5 / st);
    const wall = (x, s) => { const [y, o] = bend(s), m = sm(0.0, 0.35, Math.min(Math.abs(x - DX[0]), Math.abs(x - DX[1]), 9)), d = (wallA(x, y, 1) + wallB(x, y, 2) + wallC(x, y, 3) + 0.14 * wave(x, y, 0)) * mix(0.3, 1, m), z = ZB + o + d + 0.16 * sm(0.5, 0, y);
      return [x, y, z, lit(x, z) * (0.5 + 0.5 * sm(-0.05, 0.6, y)) * (1 - 0.75 * sm(1.7, 3.1, y)) * (0.8 + 0.9 * clamp(d + 0.25)) * sm(-11, -5, x) * sm(13, 8, x), 0, 0]; };
    const hole = (x, y) => x > DX[0] && x < DX[1] && y < DH;
    put('wall', yield* crisp(T, yield* skin(T, nu, nv, (i, j) => wall(x0 + i * st, j * st - 0.1), (i, j) => hole(x0 + (i - 0.5) * st, (j - 0.5) * st)), 2.4, 0.45), M.air.m); yield;
    for (const [a, b] of [[X0, x0], [x1, X1]]) put('wall', yield* crisp(T, yield* skin(T, Math.round((b - a) / 0.2), 17, (i, j) => wall(a + i * (b - a) / Math.round((b - a) / 0.2), j * 0.2 - 0.1)), 2.4, 0.45), M.air.m); yield;
    // the drift: a hewn arch going in
    const na = 40, nz = 46, W = (DX[1] - DX[0]) / 2 + 0.06; put('drift', yield* skin(T, nz, na, (i, j) => { const z = ZB + 0.12 - i * 0.19, a = j / na, s = a * 5.6 - 2.8, w = Math.max(-1, Math.min(1, s / 0.95)), sd = Math.abs(s) > 0.95; let x = W * w, y = sd ? DH + 0.06 - (Math.abs(s) - 0.95) : DH + 0.06 + 0.12 * Math.cos(w * PI / 2); const d = i < 2 ? 0 : wallB(x + 9, y, z) * 1.4 + wallC(x, y, z) + 0.08 * wave(z, y, x); x -= Math.sign(w) * (sd ? d : 0); if (!sd) y -= d; const zl = -(z - LAMPS[2][2]); return [DM + DRIFT(z) + x, y, z, (0.1 + 1.0 * Math.exp(-zl * zl / 3.2) + 0.25 * sm(-6, -3.4, z)) * (0.6 + 0.4 * sm(0, 0.5, y)) * sm(-11.8, -8.5, z), z / 2.6, s / 2.6]; }), M.airin.m); yield;
    put('dark', new T.PlaneGeometry(4, 3).translate(DM + DRIFT(-11.9) + 0.4, 1, -11.9), new T.MeshBasicMaterial({ color: 0x020202, fog: false }));
    // the floor: trodden earth and rubble, higher along the walls, hollows where water stands
    const fx = [X0, X1], step = hi ? 0.13 : 0.2, fu = Math.round((fx[1] - fx[0]) / step), fv = Math.round(7.4 / step);
    put('floor', yield* skin(T, fu, fv, (i, j) => { const x = fx[0] + i * step, z = 3.6 - j * step, f = floorY(x, z); return [x, f, z, lit(x, z) * (0.55 + 0.45 * sm(ZB - 0.1, ZB + 1.3, z)) * (1 - 0.32 * WET(x, z)) * (1 - 0.35 * bell(x, z, 2.2, 0, 1.3, 1.4)) * sm(-10, -5, x) * sm(12, 8, x), (x * 0.94 + z * 0.34) / 1.55, (z * 0.94 - x * 0.34) / 1.55]; }), M.floor.m); yield;
    put('floor', yield* skin(T, 18, 60, (i, j) => { const z = ZB - j * 0.15 + 0.1, x = DM + DRIFT(z) - 1.35 + i * 0.15, zl = z - LAMPS[2][2]; return [x, z > ZB - 0.2 ? -0.02 : floorY(x, z), z, (0.12 + 0.9 * Math.exp(-zl * zl / 3.2) + 0.2 * sm(-6, -3.4, z)) * sm(-11.5, -8.5, z), (x * 0.94 + z * 0.34) / 1.55, (z * 0.94 - x * 0.34) / 1.55]; }), M.floor.m); yield;
  }
  const POOLS = [[-0.5, 1.15, 0.75, 0.32], [3.1, 1.75, 0.8, 0.3], [-1.9, -0.75, 0.8, 0.3], [2.0, 2.0, 0.5, 0.2]], WET = (x, z) => { let w = 0; for (const p of POOLS) w = Math.max(w, bell(x, z, p[0], p[1], p[2] * 1.3, p[3] * 1.4)); return w; };
  const floorY = (x, z) => { const calm = Math.max(bell(x, z, 0.25, -0.15, 1.0, 0.8), 0), n = 0.022 * Math.sin(x * 2.3 + 1.3 * Math.sin(z * 1.9)) + 0.014 * Math.sin(z * 5.1 + x * 3.7) + 0.012 * Math.sin(x * 9.1 + z * 2) * Math.sin(z * 7.7); return (n - 0.012) * (1 - calm) - 0.03 * WET(x, z) + 0.2 * Math.pow(sm(ZB + 0.9, ZB, z), 2) * (x > DX[0] - 0.2 && x < DX[1] + 0.2 ? 0 : 1); };
  // standing water, a finger deep: ragged at its edge, the wet earth round it darker
  function pools(T, env) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), d = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const u = i / 63.5 - 1, v = j / 63.5 - 1, a = Math.atan2(v, u), r = Math.hypot(u, v) * (1 + 0.14 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7) + 0.05 * Math.sin(a * 13 + 2)), k = (j * 128 + i) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; d.data[k + 3] = 150 * sm(0.98, 0.5, r); } x.putImageData(d, 0, 0);
    const P = [], N = [], V = [], I = []; POOLS.forEach((p, n) => { for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(p[0] + a * p[2], 0.004, p[1] + b * p[3]); N.push(0, 1, 0); V.push((a + 1) / 2, (b + 1) / 2); } I.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I);
    // (what is under it shows through; seen aslant it gives back the dark of the gallery and the lanterns, drawn out by the least ripple)
    const w = new T.MeshStandardMaterial({ color: 0x100c09, map: new T.CanvasTexture(c), roughness: 0.12, metalness: 0, envMap: env, envMapIntensity: 0.35, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), lamp = [LAMPS[0], LAMPS[1], [LX - 0.1, 0.735, LZ + 0.1]].map((l) => new T.Vector3(l[0] * U, (l[1] - 0.19) * U, l[2] * U));
    w.onBeforeCompile = (s) => { s.uniforms.uLamp = { value: lamp }; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vW = (modelMatrix*vec4(position, 1.0)).xyz;');
      s.fragmentShader = 'uniform vec3 uLamp[3]; varying vec3 vW;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 v = normalize(vW - cameraPosition), n = normalize(vec3(0.012*sin(vW.x*61.0 + 3.0*sin(vW.z*37.0)), 1.0, 0.035*sin(vW.z*83.0 + 2.0*sin(vW.x*29.0)))), r = reflect(v, n); float fr = 0.03 + 0.97*pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0), e = 0.0;
          for (int i = 0; i < 3; i++) { vec3 d = uLamp[i] - vW; float t = max(0.0, dot(d, r)), q = length(d - r*t); e += exp(-q*q*900.0)*2.4 + exp(-q*q*90.0)*0.2 + exp(-q*q*10.0)*0.008; } totalEmissiveRadiance += vec3(1.0, 0.62, 0.3)*e*fr; }`); };
    w.customProgramCacheKey = () => 'afkMineWater'; const m = new T.Mesh(g, w); m.renderOrder = 1; m.name = 'mine:water'; return m;
  }
  // broken rock: at the foot of the face and of the walls, gravel; host: of the ore's own rock
  function* rubble(B, HEAP) {
    const T = B.T, R = B.R, put = (m, x, y, z, r, det) => { const k = (0.75 + 0.5 * R()) * (0.35 + 0.75 * lit(x, z)); B.geo(m, stone(T, R, r, det, 10), x, y, z, R() * 6, R() * 6, R() * 6, null, { box: true, col: [k, k, k] }); };
    for (const [x, y, z, r] of HEAP.host) put('host', x, y, z, r, r > 0.12 ? 2 : 1); yield;
    for (let i = 0; i < 64; i++) { const x = -5.2 + R() * 14, r = 0.05 + 0.2 * R() * R(); if (x > DX[0] - 0.1 && x < DX[1] + 0.1) continue; put('air', x, 0.08 + r * 0.2, ZB + 0.35 + R() * 0.55, r, r > 0.12 ? 2 : 1); if (i % 24 === 23) yield; } yield;
    for (let i = 0; i < 170; i++) { const x = -3 + R() * 9, z = -2.6 + R() * 4.6; if (bell(x, z, 0.2, -0.2, 0.75, 0.6) > 0.25 || (x > 1.1 && x < 3.4 && z < 0.9)) continue; const r = 0.012 + 0.03 * R() * R(); put('air', x, floorY(x, z) + r * 0.3, z, r, 0); } yield;
  }
  // where the broken stuff lies: [x, y, z, r]; none in the pick's way (a short hero's comes down to 0.35 m)
  function heaps() {
    const R = rnd(55), host = [], ore = [], f = (t) => cr(FOOT, t); for (let i = 0; i < 74; i++) { const t = 0.2 + 0.72 * R(), p = f(t), c = cr(RIDGE, t), nx = p[0] - c[0], nz = p[1] - c[1], l = Math.hypot(nx, nz), o = 0.03 + 0.42 * R() * R(), r = (0.04 + 0.13 * R() * R()) * (t < 0.42 ? 0.55 : 1), x = p[0] + nx / l * o, z = p[1] + nz / l * o; if (x - r < 1.24 && z < 0.95 && z > -0.35) continue; (i % 4 === 1 ? ore : host).push([x, r * 0.3, z, i % 4 === 1 ? Math.max(0.035, r * 0.75) : r]); }
    return { host, ore };
  }

  SC.REGIONS.afkMine = {
    name: 'The Deep Gallery', look: { fog: 0x07080a, near: 4.5, far: 15 },
    build: function* (K) {
      const T = K.T, W = window.AFKWorkshops.kit, J = window.AFKJoinery, root = new T.Group(), HEAP = heaps(), cart = K.model('minecart'), cart0 = cart.next();
      const M = yield* W.surfaces(K, ['oak', 'dark', 'old', 'glass', 'wax', 'glow'], { oak: [0.56, 0.49, 0.41], dark: [0.29, 0.255, 0.22], old: [0.5, 0.485, 0.46] });
      const own = (n, m, s) => { m.name = n; M[n] = { m, s: s || [1.3, 1.3] }; return m; }, rock = yield* K.surface('hewn', { rep: [1, 1], vc: true, ns: 1.15 }); yield;
      const base = new T.Color(0.98, 0.93, 0.88); own('air', rock); own('airin', rock.clone()); M.airin.m.side = T.DoubleSide; own('near', rock.clone()); own('host', rock.clone()); own('floor', yield* K.surface('mineFloor@2', { rep: [1, 1], vc: true, ns: 0.9, tint: [0.66, 0.6, 0.55] })); yield;
      own('soot', rock.clone()).color.setRGB(0.1, 0.1, 0.1); own('cut', M.oak.m.clone(), [0.4, 0.4]).color.setRGB(0.9, 0.72, 0.52); own('rope', M.oak.m.clone(), [0.1, 0.2]).color.setRGB(1.0, 0.82, 0.55); const rl = M.steel.m.clone(); rl.color.setRGB(0.2, 0.19, 0.185); rl.roughness = 0.5; rl.envMapIntensity = 0.3; own('rail', rl, [0.25, 0.25]);
      const ore = own('ore', rock.clone(), [0.5, 0.5]); ore.normalScale.setScalar(0.4); ore.envMap = K.envTex(); ore.envMapIntensity = 0.9; AFKPost.shine(ore, 0.12);
      const GM = gemMat(T, K.envTex()), gem = own('gem', GM.m), BT = bits(T, K); { const e = gems(T); e.add(crystal(rnd(1), 0.1, 0.3, 6, 0.3, 0), [0, 0, 0], [0, 1, 0], 0, 0, 0.1, 1); const g = e.mesh(gem); g.castShadow = g.receiveShadow = !!K.q.shadows; yield* K.envReady(); const E = new T.Group(), V = K.view; E.add(g, BT.all[0], BT.all[2]); if (V.R && V.cam) V.R.compile(E, V.cam, V.scene); E.remove(BT.all[0], BT.all[2]); yield; }   // (their shaders asked for now: they link while the rest is built)
      const me = { T, g: root, base, air: M.air.m, near: M.near.m, host: M.host.m, ore, gem, gu: GM.u, bits: BT.own, hit: BT.hit, flying: BT.count, sets: {}, tier: 0 };
      root.name = 'mine:rock'; root.scale.setScalar(U);
      const put = (n, g, m) => { const q = new T.Mesh(g, m); q.name = 'mine:' + n; q.receiveShadow = !!K.q.shadows; root.add(q); return q; };
      yield* gallery(K, M, put);
      // the face
      const map = yield* seams(T); K.upload(map); yield; const face = M.host.m.clone(); me.u = ribMat(T, face, map); me.host2 = face;
      { const nu = K.q.density >= 1 ? 210 : 130, nv = K.q.density >= 1 ? 80 : 46; put('face', yield* crisp(T, yield* skin(T, nu, nv, (i, j) => { const t = i / nu, y = top(cr(RIDGE, t)[1]) * (1 - Math.pow(1 - j / nv, 1.35)), p = rib(t, y); return [p[0], j ? p[1] : -0.08, p[2], (0.42 + 0.7 * lit(p[0], p[2])) * (0.6 + 0.4 * sm(0, 0.35, y)) * (1 - 0.45 * sm(1.3, 2.8, y)), 0, 0, t, y / YT]; }, null, true), 1.5, 0.55), face).castShadow = !!K.q.shadows; } yield;
      yield* W.parts(K, M, 'mine', [['timber', timbers], ['track', rails], ['things', things], ['rubble', (B) => rubble(B, HEAP)]]);
      // the cart (Rustgut's own, from its picture), full of what is worked here
      let cd = cart0.done ? cart0.value : null; if (!cart0.done) for (;;) { const r = cart.next(); if (r.done) { cd = r.value; break; } yield r.value; }
      const CS = track(1.75), CA = track(1.7), CB = track(1.8), ry = Math.atan2(CB[0] - CA[0], CB[1] - CA[1]) + PI / 2, ck = 0.86, RR = rnd(12);
      if (cd) { const cm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.55, envMap: K.envTex(), envMapIntensity: 0.7 }), cg = K.modelGeo(cd).clone(), cc = cg.attributes.color = cg.attributes.color.clone(), v = new T.Color(), c = new T.Mesh(cg, cm);
        for (let i = 0; i < cc.count; i++) { v.fromBufferAttribute(cc, i); const a = Math.max(v.r, v.g, v.b), b = Math.min(v.r, v.g, v.b); if (a - b < 0.3 * a) cc.setXYZ(i, v.r * 0.3, v.g * 0.28, v.b * 0.26); }   // (its own pale stones, dark)
        c.name = 'mine:cart'; c.position.set(CS[0], 0.13, CS[1]); c.rotation.y = ry; c.scale.setScalar(ck / U); c.castShadow = c.receiveShadow = !!K.q.shadows; root.add(c); yield; }
      { const B = J.maker(T, K.S, M, 640); for (let i = 0; i < 64; i++) { const a = (RR() - 0.5) * 1.36, b = (RR() - 0.5) * 0.62, h = 1.04 + 0.24 * (1 - Math.pow(a / 0.75, 2)) * (1 - Math.pow(b / 0.4, 2)), x = CS[0] + a * Math.cos(ry) + b * Math.sin(ry), z = CS[1] - a * Math.sin(ry) + b * Math.cos(ry), r = 0.06 + 0.075 * RR(); if (i % 5 < 2) HEAP.ore.push([x, h + 0.05 + 0.06 * (1 - Math.pow(a / 0.75, 2)), z, r * 0.95]); else B.geo('host', stone(T, RR, r, 1, 10), x, h, z, RR() * 6, RR() * 6, 0, null, { box: true }); } const g = B.done(); g.name = 'mine:load'; g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = !!K.q.shadows; }); root.add(g); yield; }
      yield* ores(K, M, me, root, HEAP); BT.all.forEach((m) => root.add(m)); yield;
      root.add(pools(T, K.envTex())); root.add(W.shade(T, [[CS[0], CS[1], 0.95, 1.7], [LX, LZ, 0.7, 0.6], [-2.7, -2.2, 0.8, 0.65], [-3.5, -2.45, 0.7, 0.7], [-4.35, -1.55, 1.3, 1.0], [-0.72, ZB + 1.2, 0.45, 0.45], [0.72, ZB + 0.42, 0.5, 0.5]], 'mine:shade'));
      me.tier = 0; const was = dye; me.paint = () => { was(me); face.color.copy(me.host.color); }; me.paint(); LIVE = me; K.add(root, { receive: true }); root.traverse((m) => { if (m.isMesh && m.parent && /^mine:(ore|load)/.test(m.parent.name) && K.q.shadows) m.castShadow = true; }); yield;
      const G = [[LX - 0.1, 0.54, LZ + 0.12, 0.62, 0.5], ...LAMPS.map((l) => [l[0], l[1] - 0.19, l[2] + 0.03, 0.6, 0.5])].map((g) => [K.glowAt(g[0] * U, g[1] * U, g[2] * U, g[3], 0xffa850, g[4]), g[4]]);
      K.light((LX - 0.2) * U, 0.95 * U, (LZ + 0.75) * U, 0xffa85c, 2.0, 3.6, 0.05); K.light(LAMPS[0][0] * U, 1.6 * U, (LAMPS[0][2] + 0.45) * U, 0xffae64, 1.9, 3.8, 0.06); K.light(LAMPS[2][0] * U, 1.5 * U, (LAMPS[2][2] + 0.2) * U, 0xffa456, 1.7, 3.2, 0.06); K.light(1.0 * U, 2.0 * U, 2.0 * U, 0xffd2a0, 1.2, 3.0, 0); yield;
      // dust: hanging in the light, sifting down from the roof
      K.motes({ n: K.n(56), x0: -1.4, x1: 2.4, z0: -1.4, z1: 0.6, y0: 0.05, y1: 1.2, col: 0xe8c89c, size: 0.0065 });
      K.drift({ n: 14, box: [0.3, 0.0, -0.5, 1.8, 0.7, 0.4], vel: [-0.02, 0.012, 0.01], sway: [0.06, 0.02, 0.05], swayF: 0.3, size: 0.34, grow: 1.5, map: 'puff', col: 0x8a7a68, col2: 0x4a4038, alpha: 0.1, ef: [0.2, 0.4, 0.2] });
      K.drift({ n: 22, box: [1.5, 0.1, -1.1, 1.62, 1.35, -0.95], vel: [0.004, -0.16, 0], sway: [0.015, 0.0, 0.01], swayF: 0.8, size: 0.0075, col: 0xc8b090, col2: 0x8a7860, alpha: 0.5, ef: [0.05, 0.3, 0.1] }); yield;
      K.anim((t, dt) => { const l = live(); if (!l) return; BT.step(dt); l.gu.uLive.value = 0.94 + 0.06 * Math.sin(t * 0.9); if (l.tier !== TIER) l.paint(); l.u.uBeat.value = 0.92 + 0.12 * Math.sin(t * 1.1) + 0.05 * Math.sin(t * 2.9); G.forEach(([g, k], i) => { g.material.opacity = k * (0.94 + 0.06 * Math.sin(t * 6.1 + i * 2) * Math.sin(t * 2.3 + i)); }); });
    }
  };

  window.AFKMine = {
    AT, ORES, skin: skinX, facing,
    set: function (tier) { if (tier != null) TIER = Math.max(1, Math.min(12, tier | 0 || 1)); },
    chip: function (tier) { return ORES[Math.max(1, Math.min(12, tier | 0 || 1)) - 1].chip; },
    hit: function (tip, k) { const me = live(); if (me && me.up) me.hit(tip, k || 1); },
    info: function () { const me = live(), h = (c) => '#' + c.getHexString(); return { place: me && me.up ? 'mine' : null, tier: me ? me.tier : 0, ore: me ? h(me.ore.color) : null, host: me ? h(me.host.color) : null, bits: me ? me.flying() : 0, kind: me ? Object.keys(me.sets).filter((k) => me.sets[k].visible) : [] }; }
  };
})();
