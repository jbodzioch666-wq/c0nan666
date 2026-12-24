/* ==========================================================================
 * DEPTHCRAWL AFK - sanctum3d.js  (the enchanter's chamber: the place of enchanting)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afkShrine, 'The Enchanter's Chamber', a round
 * room in an old tower. Made the way of workshops3d.js, whose frame of a build (AFKWorkshops.kit) it uses. No rules. joinery3d.js and props3d.js
 * are asked for when the place is BUILT.
 *
 *   AFKSanctum.set(tier | null, slot)   which essence is worked, on what (scene3d.js; null: another place is shown). The cut lines, the vials, the
 *                                       motes and the stone in the hand take the essence's colour, its own mark in the floor's ring of twelve
 *                                       burns brightest; the piece on the plinth is a blade, a shield, a helm, bracers or an amulet by the slot
 *   AFKSanctum.hit(tip)                 the enchantment takes (scene3d's impact): light runs out through the lines, a glimmer round the stone
 *                                       held up (tip: where that is) and over the piece
 *   AFKSanctum.hold(group)              the runestone in the hand (work3d.js): its glow
 *   AFKSanctum.info()                   (tests) { place, tier, piece, col }
 *   AFKSanctum.CHAMBER, .home(me, tier, slot)   its pieces and stuffs for the tower of the hero's own house (house_library3d.js): the wall with an arch in it
 *                                       (E below), the figure, stone, plinth, cases, candles one by one; home: each frame it is seen, what is worked there -> its light
 *
 * The room, in metres (a man is 1.75; the group is scaled U; x to the right, +z toward us): an ellipse round C0, its wall nearest at the back.
 * The stone is held up at x 1.26, z -0.12 (work3d's STATION), the hero left of it; the plinth is under and right of his hands (PL), the floor's
 * ring lies round it, the standing stone behind. On a phone the wall is seen from x -2.4 to 3.8, and under the cards up to about 1.4 m.
 * Lights: the four pooled ones (K.light), no more. All that shines does it by its own material; a tier only changes colours, never a shader.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D; if (!SC) return;
  const U = 0.86 / 1.75, PI = Math.PI, C0 = [1.2, 0.9], RA = 6.6, RB = 5.2, H = 3.3, PL = [2.0, -0.32], TOP = 0.84, RING = 1.62, ST = [2.45, -2.05];
  const clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (x, lo) => lo + (1 - lo) * clamp(x), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const bell = (x, z, cx, cz, rx, rz) => Math.exp(-(Math.pow((x - cx) / rx, 2) + Math.pow((z - cz) / rz, 2)));
  function tex(T, w, h, fn, data) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (!data) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

  // ---- the tier's essence (faint, dim, glimmering ... heart: the colours of icons/ess*.webp), how strong its light is
  const ESS = [['#9aa1b0', 0.62], ['#4a86c0', 0.75], ['#54cc3c', 0.8], ['#f0d23c', 0.8], ['#ff7a1a', 0.9], ['#2a9eff', 0.95], ['#a850c8', 0.85], ['#ffae1e', 0.92], ['#7a26f2', 1.1], ['#dce8ff', 0.95], ['#16cc98', 0.95], ['#f4160e', 1.0]];
  const PIECE = { weapon: 'blade', offhand: 'shield', head: 'helm', chest: 'bracers', legs: 'bracers', hands: 'bracers', feet: 'bracers', ring1: 'jewel', ring2: 'jewel', neck: 'jewel' };
  let TIER = 1, SLOT = 'weapon', LIVE = null, HIT = 99, held = null;
  function live() { if (!LIVE) return null; let r = LIVE.g; while (r.parent) r = r.parent; if (r.isScene) { LIVE.up = true; return LIVE; } if (LIVE.up) LIVE = null; return LIVE; }
  function dye(me) {
    const T = me.T, [hex, k] = ESS[TIER - 1], c = new T.Color(hex), s = c.clone().convertLinearToSRGB();   // (the lines' own shader writes to the screen as it is)
    me.u.uC.value.copy(s).multiplyScalar(k); me.u.uTier.value = TIER - 1; me.vial.color.copy(c).multiplyScalar(0.55); me.vial.emissive.copy(c).multiplyScalar(0.5 * k);
    me.motes.forEach((m) => { m.uniforms.uCol.value.copy(c).multiplyScalar(1.5 * k); m.uniforms.uCol2.value.copy(c).multiplyScalar(0.7 * k); });
    me.tint = c.clone().lerp(new T.Color(1, 1, 1), 0.25); if (me.lamp) me.lamp.L.color.copy(me.tint);
    for (const n in me.pieces) me.pieces[n].visible = n === (PIECE[SLOT] || 'blade'); me.tier = TIER; me.piece = PIECE[SLOT] || 'blade';
  }

  // ---- the marks: twelve signs of our own, one an essence, in a box -1..1 (strokes; a stroke of three numbers is a ring)
  const MARK = [
    [[0, -1, 0, 1], [0, 0.35, 0.6, 0.75], [-0.5, -1, 0.5, -1]], [[-0.45, -1, -0.45, 1], [-0.45, 1, 0.5, 0.3, -0.45, -0.1]], [[0, 1, 0, -0.2], [0, -0.62, 0.36], [-0.55, 0.9, 0, 0.3, 0.55, 0.9]],
    [[-0.6, -1, 0, -0.35, 0.6, -1], [-0.6, -0.35, 0, 0.3, 0.6, -0.35], [0, 0.3, 0, 1]], [[0, -1, 0, 1], [-0.6, 0.4, 0, -0.1, 0.6, 0.4], [-0.35, -1, 0.35, -1]], [[-0.3, 1, 0.4, 0.25, -0.35, -0.2, 0.3, -1], [0.62, 0.95, 0.1]],
    [[0.45, 1, -0.45, 0.35, -0.45, -0.35, 0.45, -1], [0.3, 0, 0.17]], [[0, 0, 0.45], [0, 0.65, 0, 1], [0, -0.65, 0, -1], [0.65, 0, 0.95, 0], [-0.65, 0, -0.95, 0]], [[-0.55, 1, 0.55, 1, 0, 0, -0.55, -1, 0.55, -1], [0, 0.56, 0.1]],
    [[0, -1, 0, 1], [-0.6, -0.55, 0.6, 0.55], [-0.6, 0.55, 0.6, -0.55], [0, 0, 0.26]], [[-0.5, -1, -0.5, 0.5, 0, 1, 0.5, 0.5, 0.5, -1], [-0.5, -0.2, 0.5, -0.2]], [[0, -1, -0.6, 0.1, -0.3, 0.75, 0, 0.35, 0.3, 0.75, 0.6, 0.1, 0, -1], [0, -0.12, 0.13]]
  ];
  // strokes [pts | ring] drawn as light in stone: red the light spilt round it, green the cut's bright middle, blue the cut itself
  function cuts(x, list, w) {
    x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
    const go = () => { for (const s of list) { x.beginPath(); if (s.r) x.arc(s.x, s.y, s.r, 0, 7); else s.p.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); } };
    for (const [k, c] of [[9, 'rgb(12,0,0)'], [6.5, 'rgb(18,0,0)'], [4.6, 'rgb(26,0,0)'], [3.1, 'rgb(38,0,0)'], [2, 'rgb(60,0,0)'], [1.25, 'rgb(0,0,200)'], [0.95, 'rgb(0,90,55)'], [0.55, 'rgb(0,165,0)']]) { x.lineWidth = w * k; x.strokeStyle = c; go(); }
  }
  const markAt = (i, x, y, s, a) => { const c = Math.cos(a || 0), n = Math.sin(a || 0), f = (u, v) => [x + (u * c - v * n) * s, y + (u * n + v * c) * s]; return MARK[i].map((q) => { if (q.length === 3) { const p = f(q[0], -q[1]); return { x: p[0], y: p[1], r: q[2] * s }; } const P = []; for (let j = 0; j < q.length; j += 2) P.push(f(q[j], -q[j + 1])); return { p: P }; }); };
  // the floor's figure, in metres from the plinth's middle (z down the page): rings, the twelve marks, the paths of six wandering stars
  function figure() {
    const L = [{ x: 0, y: 0, r: 1.52 }, { x: 0, y: 0, r: 1.17 }, { x: 0, y: 0, r: 1.12 }]; for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; L.push({ x: Math.cos(a) * 0.56, y: Math.sin(a) * 0.56, r: 0.56 }); }
    for (let i = 0; i < 12; i++) { const a = i * PI / 6, e = a + PI / 12; L.push({ p: [[Math.cos(e) * 1.17, Math.sin(e) * 1.17], [Math.cos(e) * 1.52, Math.sin(e) * 1.52]] }); L.push(...markAt(i, Math.cos(a) * 1.345, Math.sin(a) * 1.345, 0.11, a - PI / 2)); }
    return L;
  }
  // all cut lines are one shader: a slow breath, the run of light that starts when the work takes (aW: how far along its way a point is)
  function cutMat(T, u, map, k, sect) {
    return new T.ShaderMaterial({ uniforms: Object.assign({}, u, { uMap: { value: map }, uK: { value: k }, uSect: { value: sect ? 1 : 0 } }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      vertexShader: 'attribute float aW; varying vec2 vQ; varying float vW; void main(){ vQ = uv; vW = aW; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D uMap; uniform vec3 uC; uniform float uT, uHit, uK, uSect, uTier; varying vec2 vQ; varying float vW; void main(){ vec3 m = texture2D(uMap, vQ).rgb; float f = (vW - uHit*1.5)/0.2, run = exp(-f*f)*exp(-uHit*0.9), aft = step(vW, uHit*1.5)*exp(-(uHit - vW/1.5)*2.2);'
        + ' float k = 0.4 + 0.06*sin(uT*0.9 - vW*4.0) + 0.75*run + 0.6*aft; if (uSect > 0.5) { vec2 q = vQ - 0.5; float r = length(q)*3.3, s = mod(floor(atan(-q.y, q.x)/0.5235988 + 0.5), 12.0); k += step(abs(s - uTier), 0.1)*step(1.19, r)*step(r, 1.5)*(0.75 + 0.1*sin(uT*1.7)); }'
        + ' gl_FragColor = vec4(uC*uK*k*(m.r*0.75 + m.g*1.15), m.b*0.62); }' });
  }
  // cards that face us: candle flames (kind 0) and the glimmers over the piece when the work takes (kind 1, in the essence's colour): [x, y, z, size, kind]
  function sparks(T, u, list) {
    const P = [], A = [], I = []; list.forEach((q, n) => { const k = n * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(q[0], q[1], q[2]); A.push(x, y, q[3], (q[4] || 0) + 2 * (n % 97)); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(A, 4)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute vec4 aS; uniform float uT, uHit; varying vec2 vQ; varying float vK, vL; void main(){ float kind = mod(aS.w, 2.0), ph = aS.w*1.37; vK = kind; vQ = aS.xy; vec4 mv = modelViewMatrix*vec4(position, 1.0); float s = length(modelViewMatrix[0].xyz)*aS.z;'
        + ' if (kind < 0.5) { float f = 0.9 + 0.1*sin(uT*8.0 + ph)*sin(uT*4.3 + ph*2.0); vL = f; mv.xy += vec2(aS.x*0.42 + (aS.y + 1.0)*(aS.y + 1.0)*0.035*sin(uT*2.7 + ph), (aS.y + 1.0)*f)*s; } else { float t = uHit - 0.12 - 0.7*fract(ph*0.618); vL = t < 0.0 ? 0.0 : sin(3.1416*min(1.0, t*2.4)); mv.xy += aS.xy*s*(0.45 + 0.55*vL); mv.z += 0.05*length(modelViewMatrix[0].xyz); } gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uC; varying vec2 vQ; varying float vK, vL; void main(){ if (vK < 0.5) { float y = vQ.y*0.5 + 0.5, w = 0.95*sin(3.1416*pow(y, 0.62))*(1.0 - 0.35*y); float d = abs(vQ.x)/max(w, 0.01), a = smoothstep(1.0, 0.25, d)*smoothstep(0.0, 0.08, y); vec3 c = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.86, 0.55), smoothstep(0.9, 0.2, d)); c = mix(vec3(0.25, 0.3, 0.8), c, smoothstep(0.02, 0.25, y)); gl_FragColor = vec4(c*a*1.2*vL, 1.0); }'
        + ' else { vec2 q = abs(vQ); float r = length(vQ), s = exp(-r*r*22.0) + 0.6*(exp(-q.x*q.x*700.0)*max(0.0, 1.0 - q.y*1.05) + exp(-q.y*q.y*700.0)*max(0.0, 1.0 - q.x*1.05)); gl_FragColor = vec4((uC*0.7 + 0.3)*s*vL*0.85, 1.0); } }' });
    const me = new T.Mesh(g, m); me.renderOrder = 5; me.frustumCulled = false; me.name = 'sanctum:flames'; return me;
  }

  // ---- the round wall: a spot on it (phi 0: the back), turned to face the room, `off` in from it
  const wall = (phi, off) => { const s = Math.sin(phi), c = Math.cos(phi), nx = -s / RA, nz = c / RB, l = Math.hypot(nx, nz); return { x: C0[0] + RA * s + nx / l * (off || 0), z: C0[1] - RB * c + nz / l * (off || 0), ry: Math.atan2(nx, nz), n: [nx / l, nz / l] }; };
  const phiX = (x) => Math.asin((x - C0[0]) / RA), WIN = { x: 4.35, w: 0.72, y0: 0.98, y1: 2.72 };
  const by = (B, x, off, fn) => { const p = wall(phiX(x), off); B.at(p.x, 0, p.z, p.ry, fn); };
  // (how much of the candles' and of the window's light a spot has)
  const nearT = (x, z) => 0.5 + 0.34 * bell(x, z, 1.7, -0.6, 2.4, 2.2) + 0.3 * bell(x, z, -0.7, -3.3, 1.9, 1.7) + 0.26 * bell(x, z, 3.6, -3.0, 1.8, 2.0) + 0.24 * bell(x, z, 6.0, -2.2, 1.5, 1.6);

  // (E, the house's: { near(x, z): how light it is where, arch: { x, w, h }: a way through the wall, cols: [x], sky: false: no vault })
  function* shell(B, E) {
    E = E || {}; const near = E.near || nearT, A = E.arch, ap = A && phiX(A.x), gap = (p, w) => { const q = wall(ap), a = Math.sign(p.x - q.x) * Math.hypot(p.x - q.x, p.z - q.z), far = Math.abs(a) + w / 2, nr = Math.max(Math.abs(a) - w / 2, A.w / 2); return [far - nr, Math.sign(a) * (far + nr) / 2]; };
    const T = B.T, span = 1.95, big = (r, y0, y1, m, k, step) => { const n = 60, P = [], UV = [], I = [], q = (y1 - y0) / step | 0; for (let j = 0; j <= q; j++) for (let i = 0; i <= n; i++) { const p = wall(-span + 2 * span * i / n, -r), y = y0 + (y1 - y0) * j / q; P.push(p.x, y, p.z); UV.push(i * 0.4, y); if (i && j && !(A && y - step < A.h && gap(wall(-span + 2 * span * (i - 0.5) / n, -r), 0.3)[0] < 0.29)) { const a = j * (n + 1) + i; I.push(a - n - 2, a - n - 1, a - 1, a - n - 1, a, a - 1); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); B.geo(m, g, 0, 0, 0, 0, 0, 0, null, { fix: true, col: [k, k, k] }); };
    big(0.05, 0, H, 'cut', 0.35, A ? 0.2 : 0.8);   // (the mortar, behind the stones)
    // squared stones in courses, each cut a little otherwise; none where the window is
    const dphi = (phi) => 1 / Math.hypot(RA * Math.cos(phi), RB * Math.sin(phi)); let n = 0;
    for (let j = 0, y = 0; y < H; j++) { const h = 0.27 + 0.07 * B.R(); for (let phi = -span - 0.05 * B.R(); phi < span;) { let w = 0.36 + 0.38 * B.R(), m = phi + w * dphi(phi) / 2, p = wall(m); const d = w * dphi(phi), k = 0.76 + 0.42 * B.R(), u = 0.05 * B.R(), ly = near(p.x + p.n[0], p.z + p.n[1]) * ramp((y + 0.3) / 0.9, 0.62) * (1 - 0.42 * sm(1.7, 3.2, y)); phi += d; if (p.z > 3) continue;
        if (y + h > WIN.y0 - 0.1 && y < 2.95) { const a = (p.x - WIN.x) / Math.cos(p.ry), far = Math.abs(a) + w / 2, nr = Math.max(Math.abs(a) - w / 2, 0.5); if (far - nr < 0.06) continue; if (far - nr < w) { w = far - nr; p = wall(phiX(WIN.x) + Math.sign(a) * (far + nr) / 2 * dphi(phiX(WIN.x))); } }
        if (A && y < A.h - 0.05) { const q = gap(p, w); if (q[0] < 0.06) continue; if (q[0] < w - 0.001) { w = q[0]; p = wall(ap + q[1] * dphi(ap + q[1] * dphi(ap) / 2)); } }
        B.box('cut', w - 0.012, h - 0.012, 0.16, p.x, y + h / 2, p.z, (B.R() - 0.5) * 0.012, p.ry, 0, { col: [k * ly, k * ly * (0.98 + u), k * ly * (0.95 + u * 1.6)] }); } y += h; if (++n % 2) yield; }
    // a moulded footing, slender half columns, their ribs running up to the vault
    for (let i = 0; i < 44; i++) { const a = -span + 2 * span * i / 44, b = a + 2 * span / 44, p = wall((a + b) / 2, 0.06), q = wall(a), r = wall(b), l = Math.hypot(q.x - r.x, q.z - r.z), k = 0.8 * near(p.x, p.z); if (A && gap(p, l)[0] < l * 0.6) continue; B.box('cut', l + 0.02, 0.2, 0.2, p.x, 0.1, p.z, 0, p.ry, 0, { col: [k, k, k] }); } yield;
    for (const x of E.cols || [-4.45, -2.0, 1.05, 3.55, 5.75, 7.5]) { const p = wall(phiX(x), 0.1), k = 0.92 * near(p.x, p.z), o = { col: [k, k, k * 0.98], ao: (a, y) => 1 - 0.35 * sm(1.6, 3.2, y) }; B.lathe('cut', [[0.17, 0], [0.17, 0.2], [0.15, 0.24], [0.155, 0.27], [0.12, 0.32], [0.115, 2.2], [0.14, 2.23], [0.12, 2.27], [0.16, 2.42], [0.2, 2.5], [0.2, 2.6], [0, 2.6]], p.x, 0, p.z, 16, 0, 0, 0, o);
      const f = (t) => { const a = t * PI / 2, r = Math.cos(a); return [C0[0] + (p.x - C0[0]) * r, 2.58 + 2.3 * Math.sin(a), C0[1] + (p.z - C0[1]) * r]; }; B.tube('cut', [0, 0.12, 0.26, 0.42, 0.6, 0.8, 1].map(f), 0.11, { n: 22, seg: 8, col: [k * 0.6, k * 0.6, k * 0.62] }); } yield;
    const dome = new T.SphereGeometry(1, 36, 8, 0, PI * 2, 0, PI / 2); const dg = A ? 0.5 : 0.1, dk = A ? 0.12 : 1; dome.scale(-RA - dg, 2.5, RB + dg); B.geo('cut', dome, C0[0], 2.7, C0[1], 0, 0, 0, null, { uvs: [9, 5], fix: true, col: [0.3 * dk, 0.3 * dk, (A ? 0.28 : 0.33) * dk] }); yield;
    // the window: tall and narrow, a round head in one dressed frame, leaded in lozenges, a deep sill
    by(B, WIN.x, 0, () => { const w = WIN.w / 2, s = new T.Shape(), o = new T.Path(); s.moveTo(-0.66, WIN.y0 - 0.16); s.lineTo(0.66, WIN.y0 - 0.16); s.lineTo(0.66, 3.05); s.lineTo(-0.66, 3.05); s.closePath(); o.moveTo(-w, WIN.y0); o.lineTo(-w, WIN.y1 - w); o.absarc(0, WIN.y1 - w, w, PI, 0, true); o.lineTo(w, WIN.y0); o.closePath(); s.holes.push(o);
      B.geo('cut', new T.ExtrudeGeometry(s, { depth: 0.27, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.015, bevelSegments: 3, curveSegments: 16 }), 0, 0, -0.06, 0, 0, 0, null, { box: true, col: [0.86, 0.87, 0.92], ao: (x, y) => 1 - 0.25 * sm(2.2, 3, y) }); B.box('cut', 1.2, 0.08, 0.4, 0, WIN.y0 - 0.12, 0.15, 0, 0, 0, { col: [0.92, 0.93, 0.98] });
      const L = WIN.y1 - WIN.y0; for (const q of [-1, 1]) for (let i = -2; i < 9; i++) { const y0 = WIN.y0 + i * 0.27, P = []; for (let t = 0; t <= 1.001; t += 0.05) { const x = -w + 2 * w * t, y = y0 + 1.15 * (q > 0 ? t : 1 - t) * WIN.w; const top = WIN.y1 - w + Math.sqrt(Math.max(0, w * w - x * x)); if (y > WIN.y0 && y < top) P.push([x, y, 0.0]); } if (P.length > 1) B.tube('iron', [P[0], P[P.length - 1]], 0.0075, { n: 1, seg: 5 }); } for (const t of [0.34, 0.68]) B.box('iron', WIN.w, 0.022, 0.022, 0, WIN.y0 + L * t, 0.01); });
  }
  // the paving: slabs in rings round the figure's own disc, a dark joint between
  function* paving(B, E) {
    const near = E && E.near || nearT, T = B.T, put = (r0, r1, a0, a1, m, k, u) => { const an = B.R() * 6.28, cu = Math.cos(an), su = Math.sin(an), g = 0.007, e = 0.012, rm = (r0 + r1) / 2, V = [[r0 + g, -0.012], [r0 + g + e, 0], [r1 - g - e, 0], [r1 - g, -0.012]], n = Math.max(1, Math.ceil((a1 - a0) * rm / 0.22)), A = [[a0 + g / rm, -0.012]]; for (let i = 0; i <= n; i++) A.push([a0 + (g + e) / rm + (a1 - a0 - 2 * (g + e) / rm) * i / n, 0]); A.push([a1 - g / rm, -0.012]);
      const P = [], UV = [], I = [], W = A.length; V.forEach((v, j) => A.forEach((a, i) => { const x = PL[0] + Math.cos(a[0]) * v[0], z = PL[1] + Math.sin(a[0]) * v[0]; P.push(x, Math.min(v[1], a[1]), z); UV.push(x * cu + z * su, z * cu - x * su); if (i && j) { const q = j * W + i; I.push(q - W - 1, q - W, q - 1, q - W, q, q - 1); } })); const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); G.setIndex(I); G.computeVertexNormals();
      B.geo(m, G, 0, 0, 0, 0, 0, 0, null, { col: [k, k * (0.97 + u), k * (0.93 + u * 1.5)], ao: (x, y, z) => near(x, z) * 1.06 }); };
    B.face('cut', { to: '+y', a0: -6, a1: 8.4, b0: -4.8, b1: 3.6, at: -0.014, step: 2, ao: () => 0.12 });
    let n = 0; for (let r = RING, j = 0; r < 7.6; j++) { const w = j ? 0.44 + 0.12 * B.R() : 0.24, c = 2 * PI * (r + w / 2), m = Math.max(8, Math.round(c / (j ? 0.72 : 0.42))), o = B.R() * 6; for (let i = 0; i < m; i++) { const a = o + i / m * 2 * PI, b = o + (i + 1) / m * 2 * PI, q = (a + b) / 2, x = PL[0] + Math.cos(q) * (r + w / 2), z = PL[1] + Math.sin(q) * (r + w / 2); if (z > 3.3 || Math.pow((x - C0[0]) / (RA + 0.4), 2) + Math.pow((z - C0[1]) / (RB + 0.4), 2) > 1) continue; put(r, r + w, a, b, j ? 'flag' : 'slate', (j ? 0.74 : 1.0) + (j ? 0.46 : 0.2) * B.R(), 0.05 * B.R()); if (++n % 30 === 0) yield; } r += w; }
    const g = new T.RingGeometry(0.001, RING - 0.004, 72, 10).rotateX(-PI / 2); B.geo('slate', g, PL[0], 0, PL[1], 0, 0, 0, null, { uvs: [3.2, 3.2], fix: true, col: [0.92, 0.94, 1], ao: (x, y, z) => near(x + PL[0], z + PL[1]) * (1 + 0.1 * Math.sin(x * 5 + Math.sin(z * 4) * 2)) }); yield;
    // brass let into the disc under the cuts
    const P = [], UV = [], I = [], quad = (a, b, c, d) => { const k = P.length / 3; for (const q of [a, b, c, d]) { P.push(q[0], 0.0015, q[1]); UV.push(q[0], q[1]); } I.push(k, k + 2, k + 1, k, k + 3, k + 2); }, hw = 0.0115;
    figure().forEach((s) => { const Q = s.p || Array.from({ length: Math.max(12, Math.ceil(s.r * 60)) + 1 }, (_, i, N = Math.max(12, Math.ceil(s.r * 60))) => [s.x + Math.cos(i / N * 2 * PI) * s.r, s.y + Math.sin(i / N * 2 * PI) * s.r]); for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], b = Q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l * hw, (b[1] - a[1]) / l * hw], e = s.p ? 1 : 0.05; quad([a[0] - t[0] * e - t[1], a[1] - t[1] * e + t[0]], [a[0] - t[0] * e + t[1], a[1] - t[1] * e - t[0]], [b[0] + t[0] * e + t[1], b[1] + t[1] * e - t[0]], [b[0] + t[0] * e - t[1], b[1] + t[1] * e + t[0]]); } });
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); G.setIndex(I); G.computeVertexNormals(); B.geo('inlay', G, PL[0], 0, PL[1], 0, 0, 0, null, { fix: true, col: [1, 1, 1] });
  }

  // ---- the standing stone: a grey slab from a hill, its near face dressed flat for the marks
  const face = (y) => 0.17 - 0.028 * sm(0.2, 2.2, y), STONE_H = 2.2, half = (y) => (0.55 - 0.13 * Math.pow(y / STONE_H, 1.6)) * (1 - 0.62 * Math.pow(sm(1.6, 2.2, y), 2));
  function* stones(B) {
    const T = B.T, nu = 72, nv = 46, P = [], UV = [], I = [], no = (x, y, z) => Math.sin(x * 5 + y * 3.1 + 2 * Math.sin(y * 2.3 + z * 4)) * 0.6 + Math.sin(y * 6.1 + 2 * Math.sin(x * 4 + z * 5)) * 0.4;
    for (let j = 0; j <= nv + 4; j++) for (let i = 0; i <= nu; i++) { const cap = Math.max(0, j - nv) / 4, y = STONE_H * Math.pow(Math.min(1, j / nv), 0.9), a = i / nu * 2 * PI, c = Math.cos(a), s = Math.sin(a), q = Math.pow(Math.pow(Math.abs(c), 7) + Math.pow(Math.abs(s), 7), -1 / 7), w = Math.max(0.01, half(y)), d = face(y), fr = sm(0.5, 0.92, s * q) * sm(1, 0.82, Math.abs(c * q)), k = no(c * q, y, s * q) * (1 - fr); const lean = 0.03 * Math.sin(y * 1.4); { const sh = Math.sqrt(1 - cap * cap) * (cap === 1 ? 0 : 1), px = c * q * w * (1 + 0.05 * k) * sh; P.push(px + lean, y + 0.05 * Math.sin(cap * PI / 2) + sm(1.5, 2.2, y) * (0.16 * px + 0.035 * Math.sin(px * 17)), s * q * d * (1 + 0.12 * k) * (1 - 0.35 * sm(1.9, 2.2, y)) * sh); } UV.push(a * 0.3, y + cap * 0.2); if (i && j) { const m = j * (nu + 1) + i; I.push(m - nu - 2, m - 1, m - nu - 1, m - nu - 1, m - 1, m); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); B.geo('rock', g, ST[0], 0, ST[1], 0, 0, 0, null, { box: true, col: [1, 1, 1], ao: (x, y) => ramp(y / 0.5, 0.6) }); yield;
    // packing stones round its foot; the plinth under the hands: foot, body, table
    for (let i = 0; i < 13; i++) { const a = i / 13 * 2 * PI + B.R() * 0.3, r = 0.075 + 0.06 * B.R(), k = 0.7 + 0.4 * B.R(); B.geo('rock', new T.IcosahedronGeometry(r, 1), ST[0] + Math.cos(a) * 0.62, r * 0.35, ST[1] + Math.sin(a) * 0.29, B.R() * 6, B.R() * 6, 0, [1.25, 0.8, 1], { uvs: [0.5, 0.5], col: [k, k, k] }); }
    B.at(PL[0], 0, PL[1], -0.1, () => { const o = { col: [1.04, 1.02, 0.99] }; B.box('cut', 1.0, 0.11, 0.7, 0, 0.055, 0, 0, 0, 0, o); B.box('cut', 0.88, 0.05, 0.6, 0, 0.13, 0, 0, 0, 0, o); B.box('cut', 0.78, 0.56, 0.5, 0, 0.42, 0, 0, 0, 0, { col: o.col, ao: (x, y) => ramp((y + 0.28) / 0.3, 0.75) }); B.box('cut', 0.86, 0.045, 0.58, 0, 0.7, 0, 0, 0, 0, o); B.box('cut', 0.98, 0.11, 0.68, 0, TOP - 0.055, 0, 0, 0, 0, { col: [1.12, 1.1, 1.06] }); });
  }

  // ---- candles, their wax run down: gives each flame's place to F
  function candle(B, F, x, y, z, r, h) {
    const T = B.T, n = 18, g = new T.CylinderGeometry(r, r * 1.08, h, n, 7, true), P = g.attributes.position, ph = B.R() * 6; for (let i = 0; i < P.count; i++) { const t = 0.5 + P.getY(i) / h, a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.16 * Math.pow(Math.max(0, Math.sin(a * 3 + ph)), 3) * sm(1.02, 0.7, t) + 0.1 * Math.pow(Math.max(0, Math.sin(a * 5 + ph * 2)), 4) * sm(0.95, 0.5, t); P.setXYZ(i, P.getX(i) * k, P.getY(i) + (t > 0.98 ? 0.007 * Math.sin(a * 2 + ph) : 0), P.getZ(i) * k); } g.computeVertexNormals();
    const o = { uvs: [0.2, h], ao: (a, b) => 0.7 + 0.55 * sm(-0.1, 0.5, b / h) }; B.geo('wax', g, x, y + h / 2, z, 0, 0, 0, null, o); B.lathe('wax', [[r * 1.03, h - 0.001], [r * 0.8, h - 0.006], [0, h - 0.009]], x, y, z, 14, 0, 0, 0, { col: [1.3, 1.1, 0.8] }); B.lathe('wax', [[r * 1.75, 0.0], [r * 1.6, 0.006], [r * 1.05, 0.014]], x, y, z, 16); B.cyl('black', 0.0014, 0.0016, 0.018, x, y + h + 0.002, z, 0.15, 0, 0, { seg: 5 }); F.push([x, y + h + 0.008, z, 0.026 + r * 0.16, 0]);
  }
  // an iron stand on three feet: a ring of cups, one taller in the middle
  function stand(B, F, x, z, h, n) {
    B.cyl('iron', 0.012, 0.014, h - 0.1, x, h / 2 + 0.05, z); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); B.tube('iron', [[x, 0.32, z], [x + c * 0.09, 0.2, z + s * 0.09], [x + c * 0.2, 0.012, z + s * 0.2], [x + c * 0.25, 0.012, z + s * 0.25]], 0.01, { n: 12 }); } B.sph('iron', 0.026, x, h * 0.55, z, [1, 0.7, 1]); B.tor('iron', 0.2, 0.009, x, h - 0.06, z, PI / 2);
    for (let i = 0; i <= n; i++) { const m = i === n, a = i / n * 2 * PI + 0.3, cx = m ? x : x + Math.cos(a) * 0.2, cz = m ? z : z + Math.sin(a) * 0.2, y = m ? h + 0.05 : h - 0.05; if (!m) B.tube('iron', [[x, h - 0.16, z], [(x + cx) / 2, h - 0.12, (z + cz) / 2], [cx, h - 0.06, cz]], 0.006, { n: 6, seg: 5 }); B.lathe('iron', [[0, 0], [0.03, 0.002], [0.045, 0.014], [0.042, 0.016], [0.028, 0.006], [0, 0.006]], cx, y, cz, 14); candle(B, F, cx, y + 0.005, cz, 0.0165, 0.08 + 0.09 * B.R() + (m ? 0.04 : 0)); }
  }
  // a stoppered vial of essence, its light its own; kinds: round, tall, flat shoulders
  function vial(B, x, y, z, r, h, kind, m) {
    const f = kind === 0 ? [[0, 0], [0.62, 0], [0.96, 0.14], [1, 0.3], [0.78, 0.5], [0.32, 0.64], [0.28, 0.9], [0.4, 0.94], [0.38, 1]] : kind === 1 ? [[0, 0], [0.88, 0], [0.96, 0.04], [0.96, 0.62], [0.42, 0.76], [0.36, 0.92], [0.5, 0.95], [0.48, 1]] : [[0, 0], [0.9, 0], [1, 0.06], [1, 0.42], [0.9, 0.52], [0.36, 0.58], [0.3, 0.9], [0.44, 0.94], [0.42, 1]], p = f.map((q) => [q[0] * r, q[1] * h]), top = 0.44 * h, L = p.filter((q) => q[1] < top).map((q) => [q[0] * 0.9, q[1] + 0.004]); L.push([L[L.length - 1][0] * 0.98, top], [0, top]);
    B.lathe(m, L, x, y, z, 14, 0, 0, 0, { col: [1, 1, 1], ao: (a, b) => 0.5 + 0.8 * b / top }); B.lathe('glass', p, x, y, z, 16, 0, 0, 0, { col: [1, 1, 1] }); B.lathe('brass', [[0.42 * r, 0.93 * h], [0.46 * r, 0.97 * h], [0.42 * r, 1.02 * h]], x, y, z, 12); B.lathe('leather', [[0.34 * r, h * 0.98], [0.38 * r, h * 1.08], [0, h * 1.1]], x, y, z, 10);
  }

  // ---- along the wall: books, scrolls, vials; under a chart of the sky
  const scroll = (B, x, y, z, r, l) => { B.cyl('paper', r, r, l, x, y, z, PI / 2, 0, B.R() * 3, { seg: 12 }); B.cyl('dark', r * 0.35, r * 0.35, l + 0.03, x, y, z, PI / 2, 0, 0, { seg: 8 }); if (B.R() < 0.5) B.tor('wine', r * 1.02, 0.004, x, y, z + l * 0.2, 0, 0, 0, null, { seg: 12 }); };
  const SHELVES = {
    // two tall cases
    *tall(B) {
      for (const [x, w] of [[-4.0, 1.0], [-2.95, 1.05]]) { by(B, x, 0.06, () => { B.rackcase(0, 0, w, 2.36, 0.36, [0.1, 0.55, 0.97, 1.37, 1.75, 2.08], 'oak'); }); yield; const Y = [0.115, 0.565, 0.985, 1.385, 1.765]; for (let j = 0; j < 5; j++) { by(B, x, 0.06, () => { const h = (j < 4 ? Y[j + 1] - Y[j] : 0.31) - 0.05; if (x < -3.5 && j === 1) { for (let i = 0; i < 9; i++) scroll(B, -0.34 + (i % 5) * 0.15 + (i > 4 ? 0.075 : 0), Y[j] + 0.045 + (i > 4 ? 0.077 : 0), 0.19, 0.042, 0.28); } else B.books(-w / 2 + 0.04, Y[j], 0.05, w - 0.08, Math.min(h, 0.34), 0.25, 0.62 + 0.36 * B.R()); }); yield; } }
    },
    // the low case behind him, the essences in a rack upon it
    *low(B) {
      by(B, -0.55, 0.07, () => { B.rackcase(0, 0, 2.2, 0.9, 0.42, [0.1, 0.49], 'oak'); B.box('oak', 0.03, 0.8, 0.38, -0.37, 0.46, 0.2); B.box('oak', 0.03, 0.8, 0.38, 0.37, 0.46, 0.2); B.books(-1.05, 0.115, 0.05, 0.64, 0.33, 0.27, 0.95); B.books(0.42, 0.115, 0.05, 0.64, 0.33, 0.27, 0.8); }); yield;
    by(B, -0.55, 0.07, () => { B.books(-1.05, 0.505, 0.05, 0.64, 0.32, 0.27, 0.75); B.books(-0.32, 0.505, 0.05, 0.64, 0.32, 0.26, 0.9); for (let i = 0; i < 7; i++) scroll(B, -0.24 + (i % 4) * 0.155 + (i > 3 ? 0.078 : 0), 0.165 + (i > 3 ? 0.082 : 0), 0.2, 0.046, 0.33); for (let i = 0; i < 5; i++) scroll(B, 0.52 + (i % 3) * 0.16 + (i > 2 ? 0.08 : 0), 0.555 + (i > 2 ? 0.085 : 0), 0.2, 0.048, 0.33); }); yield;
    by(B, -0.55, 0.07, () => { const y = 0.945; for (const r of [0, 1]) { B.box('dark', 1.5, 0.02, 0.13, -0.2, y + 0.01 + r * 0.13, 0.27 - r * 0.15); if (r) B.box('dark', 1.5, 0.13, 0.02, -0.2, y + 0.065, 0.19); for (let i = 0; i < 9; i++) { const k = (i * 5 + r * 2) % 3, big = (i + r) % 4 === 1; vial(B, -0.86 + i * 0.165 + (r ? 0.04 : 0), y + 0.02 + r * 0.13, 0.27 - r * 0.15, big ? 0.052 : 0.04, big ? 0.2 : 0.16, k, i % 4 === 2 ? 'ess2' : 'ess'); } } B.bookstack(0.86, 0.945, 0.2, 3, 0.85); }); yield;
    },
    // the rods of the chart (its picture: heart), an astrolabe on its nail beside it
    *rods(B) {
      by(B, -0.75, 0.1, () => { for (const y of [1.44, 2.28]) { B.cyl('dark', 0.016, 0.016, 1.56, 0, y, 0.015, 0, 0, PI / 2); for (const s of [-1, 1]) B.sph('brass', 0.022, s * 0.79, y, 0.015, null, { seg: 10 }); } B.tube('leather', [[-0.6, 2.28, 0.015], [0, 2.46, -0.01], [0.6, 2.28, 0.015]], 0.005, { n: 8, seg: 5 }); });
    },
    *astrolabe(B) {
      by(B, 1.62, 0.09, () => { const y = 1.7; B.cyl('iron', 0.006, 0.006, 0.08, 0, y + 0.29, 0.02, PI / 2); B.tor('brass', 0.03, 0.005, 0, y + 0.25, 0.03); B.lathe('brass', [[0, 0], [0.2, 0], [0.21, 0.008], [0.205, 0.02], [0.18, 0.02], [0.176, 0.012], [0, 0.012]], 0, y, 0.0, 40, PI / 2, 0, 0, { col: [0.2, 0.18, 0.15] }); B.tor('brass', 0.115, 0.005, 0.012, y + 0.03, 0.022); B.tor('brass', 0.07, 0.004, -0.02, y - 0.045, 0.022); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 0.115 + 0.03 * (i % 2); B.lathe('gold', [[0.009, 0], [0, 0.034]], 0.012 + Math.sin(a) * r, y + 0.03 + Math.cos(a) * r * 0.8, 0.022, 6, 0, 0, i * 1.7); } B.box('gold', 0.36, 0.016, 0.005, 0, y, 0.03, 0, 0, 0.7); B.sph('gold', 0.013, 0, y, 0.034, null, { seg: 10 }); for (let i = 0; i < 24; i++) B.box('dark', 0.003, i % 2 ? 0.012 : 0.02, 0.002, Math.sin(i * PI / 12) * 0.192, y + Math.cos(i * PI / 12) * 0.192, 0.021, 0, 0, -i * PI / 12); }); yield;
    },
    // books that found no shelf
    *stacks(B) {
      B.bookstack(-1.95, 0, -2.75, 5, 1.05); B.bookstack(-1.62, 0, -3.0, 3, 0.95); B.bookstack(5.35, 0, -2.95, 6, 1.0); B.openbook(5.35, 0.29, -2.95, 0.95, 0.4);
    }
  };
  function* shelves(B) { yield* SHELVES.tall(B); yield* SHELVES.low(B); yield* SHELVES.rods(B); yield* SHELVES.astrolabe(B); yield* SHELVES.stacks(B); }
  function* lights(B, F) { stand(B, F, 0.72, -2.35, 1.22, 5); yield; stand(B, F, 5.05, -1.9, 1.3, 5); yield; yield* small(B, F); }
  // (on the plinth, about the stone, on the low case)
  function* small(B, F) {
    for (const q of [[0.4, -0.23, 0.021, 0.15], [0.33, -0.27, 0.017, 0.09], [-0.42, 0.25, 0.018, 0.045]]) { const c = Math.cos(-0.1), s = Math.sin(-0.1); candle(B, F, PL[0] + q[0] * c + q[1] * s, TOP, PL[1] - q[0] * s + q[1] * c, q[2], q[3]); }
    for (const q of [[0.62, 0.42, 0.034, 0.2], [0.76, 0.3, 0.028, 0.13], [0.72, 0.52, 0.024, 0.08], [-0.6, 0.4, 0.032, 0.15], [-0.72, 0.3, 0.026, 0.24], [-0.74, 0.47, 0.022, 0.07]]) candle(B, F, ST[0] + q[0], 0, ST[1] + q[1], q[2], q[3]); yield;
    const p = wall(phiX(-0.55), 0.3); candle(B, F, p.x + 0.72, 0.945, p.z + 0.02, 0.024, 0.13); candle(B, F, p.x - 1.0, 0.945, p.z + 0.03, 0.026, 0.17);
  }

  // ---- the brass heavens on their table by the window: what stands still, and the arms that turn (each a group of its own)
  const OR = [3.72, -2.62], OY = 0.76, PLN = [[0.13, 0.017, 'gold', 0.55, 0.3], [0.21, 0.024, 'copper', 0.34, 2.1], [0.3, 0.03, 'blue1', 0.21, 4.0], [0.4, 0.024, 'wine1', 0.13, 5.4], [0.52, 0.044, 'pale1', 0.07, 1.2]];
  function* orrery(B) {
    const [x, z] = OR; B.lathe('oak', [[0, OY - 0.045], [0.44, OY - 0.045], [0.47, OY - 0.03], [0.47, OY - 0.008], [0.45, OY], [0, OY]], x, 0, z, 40); B.lathe('oak', [[0, 0.1], [0.06, 0.1], [0.075, 0.16], [0.05, 0.24], [0.085, 0.36], [0.06, 0.5], [0.045, 0.56], [0.08, 0.64], [0.2, 0.71], [0, 0.72]], x, 0, z, 20); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4, c = Math.cos(a), s = Math.sin(a); B.tube('oak', [[x + c * 0.04, 0.2, z + s * 0.04], [x + c * 0.16, 0.14, z + s * 0.16], [x + c * 0.3, 0.03, z + s * 0.3], [x + c * 0.36, 0.026, z + s * 0.36]], 0.026, { n: 14, seg: 9 }); } yield;
    B.lathe('brass', [[0, 0], [0.16, 0], [0.17, 0.012], [0.13, 0.026], [0.05, 0.04], [0.022, 0.07], [0.03, 0.1], [0.016, 0.13], [0.014, 0.36], [0.024, 0.38], [0.012, 0.4], [0, 0.4]], x, OY, z, 28); B.sph('gold', 0.058, x, OY + 0.45, z, null, { seg: 24, col: [1.2, 1.15, 1] });
    // (the standing ring of the year, on four posts)
    B.lathe('brass', [[0.575, 0.2], [0.6, 0.2], [0.602, 0.206], [0.6, 0.212], [0.575, 0.212], [0.573, 0.206], [0.575, 0.2]], x, OY, z, 72); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6, c = Math.cos(a), s = Math.sin(a); B.tube('brass', [[x + c * 0.1, OY + 0.02, z + s * 0.1], [x + c * 0.34, OY + 0.05, z + s * 0.34], [x + c * 0.588, OY + 0.2, z + s * 0.588]], 0.008, { n: 14 }); } for (let i = 0; i < 36; i++) { const a = i * PI / 18; B.box('dark', 0.003, 0.003, i % 3 ? 0.01 : 0.02, x + Math.sin(a) * 0.588, OY + 0.2125, z + Math.cos(a) * 0.588, 0, a, 0); }
  }
  function arm(B, i) { const [r, s, m] = PLN[i], y = OY + 0.3 - i * 0.032; B.cyl('brass', 0.021 - i * 0.0005, 0.021, 0.022, 0, y, 0, 0, 0, 0, { seg: 14 }); B.cyl('brass', 0.0045, 0.006, r, r / 2, y, 0, 0, 0, -PI / 2, { seg: 8 }); B.cyl('brass', 0.004, 0.004, OY + 0.45 - y, r, (OY + 0.45 + y) / 2, 0, 0, 0, 0, { seg: 8 }); B.sph(m, s, r, OY + 0.45, 0, null, { seg: 18, col: [1, 1, 1] }); if (i === 4) B.tor('brass', 0.07, 0.005, r, OY + 0.45, 0, PI / 2 - 0.35, 0, 0, null, { sc: [1, 1, 0.4] }); if (i === 2) { B.tor('brass', 0.052, 0.0022, r, OY + 0.45, 0, PI / 2 + 0.2); B.sph('steel', 0.008, r + 0.05, OY + 0.455, 0.01, null, { seg: 9 }); } B.sph('brass', 0.016, -0.05 - 0.012 * i, y, 0, [1.4, 0.7, 0.8], { seg: 10 }); }

  // ---- what lies on the plinth, in its own frame (y 0: the table, +z toward us)
  const PIECES = {
    // an arming sword in two forks of dark wood, its flat turned up to us
    blade: (B) => {
      const T = B.T; for (const x of [-0.24, 0.25]) { B.box('dark', 0.05, 0.03, 0.22, x, 0.015, 0); B.box('dark', 0.032, 0.17, 0.035, x, 0.1, -0.05, -0.12); B.box('dark', 0.032, 0.09, 0.03, x, 0.06, 0.055, 0.12); B.box('dark', 0.032, 0.03, 0.15, x, 0.085, 0.0, 0.62); }
      B.tilt(-0.02, 0.128, 0.005, -0.92, 0, 0, () => {
        const P = [], I = [], UV = [], S = [[-0.3, 1], [-0.1, 0.96], [0.12, 0.9], [0.32, 0.8], [0.42, 0.66], [0.47, 0.42], [0.505, 0.02]], w = 0.029, sec = (k, t) => [[-w * k, 0], [-w * k * 0.62, 0.0036], [-w * k * 0.2, t ? 0.0022 : 0.0044], [w * k * 0.2, t ? 0.0022 : 0.0044], [w * k * 0.62, 0.0036], [w * k, 0], [w * k * 0.62, -0.0036], [-w * k * 0.62, -0.0036]];
        S.forEach((s, j) => sec(s[1], s[0] < 0.2).forEach((q) => { P.push(s[0], q[0], q[1] * Math.min(1, s[1] * 1.6)); UV.push(s[0], q[0]); })); for (let j = 1; j < S.length; j++) for (let i = 0; i < 8; i++) { const a = (j - 1) * 8 + i, b = (j - 1) * 8 + (i + 1) % 8; I.push(a, a + 8, b, b, a + 8, b + 8); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); B.geo('blade', f, 0, 0, 0, 0, 0, 0, null, { col: [1, 1, 1] });
        B.tube('brass', [[-0.292, -0.1, 0], [-0.306, -0.05, 0], [-0.308, 0, 0], [-0.306, 0.05, 0], [-0.292, 0.1, 0]], 0.0095, { n: 18, seg: 10 }); for (const s of [-1, 1]) B.sph('brass', 0.0135, -0.29, s * 0.103, 0, null, { seg: 12 }); B.box('brass', 0.03, 0.05, 0.024, -0.306, 0, 0);
        B.cyl('black', 0.0125, 0.0145, 0.12, -0.375, 0, 0, 0, 0, PI / 2, { seg: 14 }); for (let i = 0; i < 13; i++) B.tor('leather', 0.0135 + 0.0005 * Math.sin(i), 0.0022, -0.322 - i * 0.0088, 0, 0, 0, PI / 2 + 0.12, 0, null, { seg: 12 }); B.lathe('brass', [[0, -0.013], [0.016, -0.013], [0.026, -0.006], [0.027, 0], [0.026, 0.006], [0.016, 0.013], [0, 0.013]], -0.458, 0, 0, 24, PI / 2);
      });
    },
    shield: (B) => { B.box('dark', 0.34, 0.03, 0.2, 0, 0.015, -0.03); B.box('dark', 0.05, 0.34, 0.03, 0, 0.18, -0.13, -0.2); B.box('dark', 0.34, 0.035, 0.03, 0, 0.045, 0.07); B.tilt(0, 0.285, 0.0, -0.24, 0, 0, () => { const p = [[0, 0.05], [0.1, 0.045], [0.18, 0.028], [0.232, 0.004]]; B.lathe('navy', p.slice().reverse(), 0, 0, 0, 44, PI / 2, 0, 0, { col: [1.3, 1.3, 1.3] }); B.lathe('dark', p.map((q) => [q[0], q[1] - 0.012]), 0, 0, 0, 40, PI / 2); B.tor('steel', 0.236, 0.0095, 0, 0, 0.0, 0, 0, 0, null, { seg: 56 }); B.lathe('steel', [[0.075, 0.044], [0.072, 0.052], [0.05, 0.056], [0.042, 0.075], [0.022, 0.09], [0, 0.094]], 0, 0, 0, 28, PI / 2); for (let i = 0; i < 12; i++) { const a = i * PI / 6; B.sph('brass', 0.0065, Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0.018, null, { seg: 8 }); if (i % 2) B.sph('steel', 0.005, Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0.054, null, { seg: 7 }); } for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; B.box('steel', 0.1, 0.02, 0.004, Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.041, 0, 0, a); } }); },
    // a riveted helm on a turned block
    helm: (B) => { B.lathe('dark', [[0, 0], [0.09, 0], [0.095, 0.015], [0.04, 0.03], [0.034, 0.1], [0.075, 0.13], [0.082, 0.2], [0, 0.22]], 0, 0, 0, 22); B.tilt(0, 0.13, 0, 0.04, 0.35, 0, () => { const sc = [1, 1, 1.16], p = [[0.108, 0], [0.114, 0.05], [0.112, 0.1], [0.094, 0.155], [0.056, 0.2], [0.02, 0.222], [0, 0.226]]; B.lathe('plate', p, 0, 0, 0, 36, 0, 0, 0, { sc, col: [1.1, 1.1, 1.12] }); B.lathe('black', p.map((q) => [q[0] * 0.94, q[1] * 0.96]).reverse(), 0, 0, 0, 24, 0, 0, 0, { sc }); B.lathe('brass', [[0.111, -0.004], [0.117, 0.0], [0.119, 0.034], [0.114, 0.038]], 0, 0, 0, 36, 0, 0, 0, { sc });
      for (let k = 0; k < 4; k++) { const a = k * PI / 4, P = []; for (let i = 0; i < 12; i++) { const s = i < 6 ? 1 : -1, e = p[i < 6 ? i : 11 - i], r = s * (e[0] + 0.001); P.push([Math.cos(a) * r, e[1] + 0.001, Math.sin(a) * r * 1.16]); } B.tube('brass', P, 0.0055, { n: 30, seg: 6 }); } for (let i = 0; i < 16; i++) { const a = i * PI / 8; B.sph('steel', 0.0045, Math.cos(a) * 0.119, 0.017, Math.sin(a) * 0.119 * 1.16, null, { seg: 7 }); } B.box('brass', 0.024, 0.11, 0.008, 0, -0.035, 0.138, 0.06); B.lathe('gold', [[0.012, 0], [0.007, 0.012], [0.012, 0.024], [0, 0.04]], 0, 0.224, 0, 12); }); },
    // a pair of bracers standing on a folded cloth of leather
    bracers: (B) => { B.box('wine', 0.42, 0.012, 0.24, 0, 0.006, 0); for (const s of [-1, 1]) B.at(s * 0.1, 0.012, s * 0.02, s * 0.3 + (s > 0 ? 0.2 : -0.1), () => { const T = B.T, n = 24, P = [], UV = [], I = [], R = [[0.052, 0], [0.048, 0.02], [0.045, 0.08], [0.052, 0.17], [0.062, 0.235], [0.068, 0.25]]; R.forEach((r, j) => { for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * 2 * PI * 0.8; P.push(Math.sin(a) * r[0], r[1] * (1 + 0.1 * Math.cos(a) * (j > 3 ? 1 : 0)), Math.cos(a) * r[0] * 0.88 + 0.012 * Math.max(0, Math.cos(a * 1.4)) * (j > 0 && j < 5 ? 1 : 0)); UV.push(a * 0.05, r[1]); if (i && j) { const k = j * (n + 1) + i; I.push(k - n - 2, k - n - 1, k - 1, k - n - 1, k, k - 1); } } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); B.geo('plate', g, 0, 0, 0, 0, 0, 0, null, { col: [1, 1, 1] });
      B.lathe('leather', R.map((r) => [r[0] * 0.93, r[1] * 0.99]), 0, 0, 0, 22, 0, 0, 0, { sc: [1, 1, 0.9] }); for (const [j, q] of [[0, 1.02], [5, 1.0]]) { const E = []; for (let i = 0; i <= 20; i++) { const a = (i / 20 - 0.5) * 2 * PI * 0.8; E.push([Math.sin(a) * R[j][0] * q, R[j][1] * (1 + 0.1 * Math.cos(a) * (j > 3 ? 1 : 0)), Math.cos(a) * R[j][0] * q * 0.88]); } B.tube('brass', E, 0.005, { n: 40, seg: 7 }); } for (const y of [0.07, 0.17]) B.tor('black', 0.054, 0.005, 0, y, 0, PI / 2, 0, 0, null, { sc: [1, 0.9, 2] }); for (let i = 0; i < 5; i++) B.sph('brass', 0.005, 0, 0.04 + i * 0.043, 0.058 + 0.0015 * i * i, null, { seg: 8 }); }); },
    // an amulet on its stand, a ring on a cushion before it
    jewel: (B) => { B.lathe('dark', [[0, 0], [0.1, 0], [0.105, 0.016], [0.03, 0.03], [0.014, 0.06], [0.013, 0.31], [0.022, 0.325], [0, 0.34]], -0.05, 0, -0.06, 22); B.tube('dark', [[-0.18, 0.3, -0.06], [-0.12, 0.318, -0.06], [-0.05, 0.322, -0.06], [0.02, 0.318, -0.06], [0.08, 0.3, -0.06]], 0.011, { n: 18 }); const C = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 2 - 1; C.push([-0.05 + t * 0.075, 0.33 - 0.2 * (1 - Math.pow(Math.abs(t), 1.8)), -0.046 + 0.014 * (1 - t * t)]); } for (let i = 0; i < 46; i++) { const u = i / 45 * 24, k = Math.min(23, Math.floor(u)), a = C[k], b = C[k + 1], f = u - k; B.tor('gold', 0.0055, 0.0017, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, 0, i % 2 ? 1.2 : 0, Math.atan2(b[1] - a[1], b[0] - a[0]), null, { seg: 8, sc: [1.5, 1, 1] }); }
      B.lathe('gold', [[0, 0], [0.036, 0], [0.04, 0.005], [0.036, 0.01], [0.028, 0.008], [0, 0.007]], -0.05, 0.092, -0.034, 30, PI / 2); B.sph('ess', 0.022, -0.05, 0.092, -0.024, [1, 1, 0.5], { seg: 18, col: [1.4, 1.4, 1.4] }); for (let i = 0; i < 12; i++) { const a = i * PI / 6; B.lathe('gold', [[0.006, 0], [0, 0.022]], -0.05 + Math.sin(a) * 0.038, 0.092 + Math.cos(a) * 0.038, -0.03, 6, 0, 0, -a); }
      B.sph('wine', 0.5, 0.17, 0.028, 0.06, [0.17, 0.062, 0.15], { seg: 20 }); B.tilt(0.17, 0.075, 0.062, 0.1, 0.5, 0, () => { B.tor('gold', 0.021, 0.0042, 0, 0, 0, 0, 0, 0, null, { seg: 28 }); B.lathe('gold', [[0.006, 0], [0.012, 0.01], [0.01, 0.012], [0, 0.008]], 0, 0.021, 0, 12); B.sph('ess', 0.0105, 0, 0.034, 0, [1, 0.7, 1], { seg: 12, col: [1.5, 1.5, 1.5] }); }); }
  };
  const GLIM = { blade: () => { const L = []; for (let i = 0; i < 9; i++) L.push([-0.26 + i * 0.09, 0.128 + ((i * 7) % 5 - 2) * 0.007, 0.03, 0.045 + 0.02 * (i % 3)]); return L; }, shield: () => [[-0.16, 0.36, 0.05], [0.12, 0.42, 0.03], [0.02, 0.3, 0.1], [0.18, 0.24, 0.06], [-0.1, 0.16, 0.09]], helm: () => [[-0.06, 0.32, 0.08], [0.06, 0.28, 0.1], [0.0, 0.37, 0.02], [0.1, 0.17, 0.08], [-0.1, 0.17, 0.1]], bracers: () => [[-0.1, 0.24, 0.06], [-0.08, 0.12, 0.08], [0.1, 0.25, 0.08], [0.13, 0.1, 0.1], [0.08, 0.17, 0.1]], jewel: () => [[-0.05, 0.095, 0], [0.17, 0.11, 0.08], [-0.1, 0.2, 0], [0.0, 0.22, 0], [-0.04, 0.13, 0.02]] };

  // ---- the pictures: the marks on the stone and the plinth, the night outside, the chart of the sky
  function stoneCuts(x, w, h) {   // (0.84 m by 1.72, the foot of the page 0.28 over the floor)
    const m = w / 0.84, L = [], ln = (y, a, b) => L.push({ p: [[a * m, h - y * m], [b * m, h - y * m]] }), X = 0.42, Y = 1.33; for (const r of [0.235, 0.2, 0.07]) L.push({ x: X * m, y: h - Y * m, r: r * m });
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; L.push({ p: [[(X + Math.sin(a) * 0.07) * m, h - (Y + Math.cos(a) * 0.07) * m], [(X + Math.sin(a) * (i % 2 ? 0.13 : 0.2)) * m, h - (Y + Math.cos(a) * (i % 2 ? 0.13 : 0.2)) * m]] }); if (i % 2) L.push({ x: (X + Math.sin(a) * 0.155) * m, y: h - (Y + Math.cos(a) * 0.155) * m, r: 0.018 * m }); }
    const R = [[7, 2, 10, 4], [0, 5, 11, 8], [3, 9, 1, 6], [2, 11, 7, 5]]; ln(1.02, 0.12, 0.72); R.forEach((r, j) => { r.forEach((k, i) => L.push(...markAt(k, (0.18 + i * 0.16) * m, h - (0.91 - j * 0.22) * m, 0.066 * m))); if (j < 3) ln(0.8 - j * 0.22, 0.12, 0.72); }); L.push({ p: [[0.12 * m, h - 1.02 * m], [0.12 * m, h - 0.1 * m]] }, { p: [[0.72 * m, h - 1.02 * m], [0.72 * m, h - 0.1 * m]] }); cuts(x, L, 0.0105 * m);
  }
  function plinthCuts(x, w, h) { const m = w / 0.74, L = [], y = h / 2; [4, 7, 0, 10, 5, 2].forEach((k, i) => L.push(...markAt(k, (0.095 + i * 0.11) * m, y, 0.058 * m))); for (const s of [-1, 1]) L.push({ p: [[0.03 * m, y + s * 0.105 * m], [0.71 * m, y + s * 0.105 * m]] }); cuts(x, L, 0.0095 * m); }
  function night(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2c52'); g.addColorStop(0.5, '#4a6da0'); g.addColorStop(0.8, '#9db8d4'); g.addColorStop(1, '#6d86a8'); x.fillStyle = g; x.fillRect(0, 0, w, h); let s = 9; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(235,242,255,' + (0.25 + 0.6 * R()) + ')'; x.beginPath(); x.arc(R() * w, R() * h * 0.6, 0.4 + R() * 0.8, 0, 7); x.fill(); } const mx = w * 0.6, my = h * 0.3; for (let r = 46; r > 13; r -= 3) { x.fillStyle = 'rgba(220,232,255,0.055)'; x.beginPath(); x.arc(mx, my, r, 0, 7); x.fill(); } x.fillStyle = '#f2f5ff'; x.beginPath(); x.arc(mx, my, 12, 0, 7); x.fill();
    for (const [c, y0, k] of [['#5c7596', 0.86, 0.05], ['#34496a', 0.93, 0.06]]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 2) x.lineTo(i, h * (y0 - k * Math.sin(i * 0.05 + y0 * 30) - k * 0.4 * Math.sin(i * 0.17))); x.lineTo(w, h); x.fill(); }
  }
  function chart(x, w, h) {
    x.fillStyle = '#c9b48a'; x.fillRect(0, 0, w, h); let s = 31; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) { x.fillStyle = 'rgba(' + (i % 2 ? '120,90,50' : '235,220,180') + ',0.05)'; x.beginPath(); x.arc(R() * w, R() * h, 4 + R() * 30, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(58,40,24,0.85)'; const ring = (cx, cy, r, l) => { x.lineWidth = l; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); }; for (const c of [w * 0.27, w * 0.73]) { const y = h * 0.5, r = h * 0.4; x.fillStyle = '#26395a'; x.beginPath(); x.arc(c, y, r, 0, 7); x.fill(); ring(c, y, r, 3); ring(c, y, r + 7, 1.5); x.strokeStyle = 'rgba(226,206,150,0.55)'; for (const k of [0.33, 0.66]) ring(c, y, r * k, 1); for (let i = 0; i < 12; i++) { const a = i * PI / 6; x.beginPath(); x.moveTo(c, y); x.lineTo(c + Math.cos(a) * r, y + Math.sin(a) * r); x.stroke(); }
      for (let i = 0; i < 7; i++) { let a = R() * 6.28, q = r * (0.2 + 0.65 * R()), px = c + Math.cos(a) * q, py = y + Math.sin(a) * q; for (let j = 0; j < 5; j++) { x.fillStyle = '#f4e8c0'; x.beginPath(); x.arc(px, py, 1.4 + R() * 2, 0, 7); x.fill(); const nx = px + (R() - 0.5) * 46, ny = py + (R() - 0.5) * 46; if (Math.hypot(nx - c, ny - y) > r * 0.94) break; x.strokeStyle = 'rgba(244,232,192,0.8)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; } } x.strokeStyle = 'rgba(58,40,24,0.85)'; }
    x.lineWidth = 2; x.strokeRect(8, 8, w - 16, h - 16);
  }
  // moonlight through the window: its shape on the floor, a few sheets of lit air
  function moonbeam(T, col, amt) {
    const g = new T.Group(), p = wall(phiX(WIN.x), 0.1), d = [-0.72, -0.95, 1.12], t = [Math.cos(p.ry), -Math.sin(p.ry)], w = WIN.w / 2, at = (u, y) => [p.x + t[0] * u, y, p.z + t[1] * u], fall = (u, y) => { const q = at(u, y), k = y / -d[1]; return [q[0] + d[0] * k, 0.013, q[2] + d[2] * k]; };
    const add = (P, m) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3)); q.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); const me = new T.Mesh(q, m); me.renderOrder = 2; me.name = 'sanctum:moon'; g.add(me); }, mk = (map, k) => AFKPost.beam(new T.MeshBasicMaterial({ map, color: new T.Color(col || 0x8fb4e8).multiplyScalar(k * (amt || 1)), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    const pool = tex(T, 96, 192, (x, W, Hh) => { const a = x.createImageData(W, Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const u = i / W * 2 - 1, v = 1 - j / Hh, r = v > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.8) / 0.2, 2))) : 1, e = sm(1.0, 0.8, Math.abs(u) / Math.max(0.05, r)) * sm(0, 0.04, v) * sm(1, 0.97, v), l = (q) => sm(0.02, 0.09, Math.abs(((q % 1) + 1) % 1 - 0.5)), k = 255 * e * (0.45 + 0.55 * l(v * 4.6 + u * 0.75) * l(v * 4.6 - u * 0.75)); a.data.set([k, k, k, 255], (j * W + i) * 4); } x.putImageData(a, 0, 0); });
    const air = tex(T, 32, 64, (x, W, Hh) => { const a = x.createImageData(W, Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const u = i / (W - 1), v = 1 - j / (Hh - 1), e = 255 * sm(0, 0.35, u) * sm(1, 0.65, u) * sm(0, 0.4, v) * (0.3 + 0.7 * v); a.data.set([e, e, e, 255], (j * W + i) * 4); } x.putImageData(a, 0, 0); });
    add([fall(-w, WIN.y0), fall(w, WIN.y0), fall(w, WIN.y1), fall(-w, WIN.y1)], mk(pool, 0.13)); const m = mk(air, 0.028); for (let i = 0; i < 5; i++) { const y = WIN.y0 + (WIN.y1 - WIN.y0) * (i + 0.5) / 5; add([fall(-w, y), fall(w, y), at(w, y), at(-w, y)], m); } return g;
  }

  // the chamber's own stuffs, made of the few surfaces a place has (tone: other colours by name, the house's)
  function stuffs(K, M, tone) {
    const T = K.T, C = tone || {}, like = (n, of, c, s, o) => { c = C[n] || c; const m = M[of].m.clone(); m.color.setRGB(...c); if (o) Object.assign(m, o); m.name = n; M[n] = { m, s: s || M[of].s }; return m; };
    like('cut', 'plaster', [0.135, 0.148, 0.178], [0.8, 0.8]); like('flag', 'plaster', [0.13, 0.14, 0.165], [0.95, 0.95]).normalScale.set(0.45, 0.45); like('slate', 'plaster', [0.075, 0.086, 0.112], [1.1, 1.1], { roughness: 0.72 }).normalScale.set(0.45, 0.45); like('rock', 'plaster', [0.115, 0.128, 0.15], [0.7, 0.7]).normalScale.set(1.3, 1.3); like('brown', 'leather', [0.28, 0.18, 0.12]); like('hide', 'leather', [0.6, 0.45, 0.3]);
    like('brass', 'steel', [0.5, 0.33, 0.13], null, { roughness: 0.42, envMapIntensity: 0.85 }); like('gold', 'steel', [0.7, 0.45, 0.16], null, { roughness: 0.34, envMapIntensity: 1.0 }); like('copper', 'steel', [0.6, 0.27, 0.14], null, { roughness: 0.4, envMapIntensity: 1.1 }); like('inlay', 'steel', [0.4, 0.28, 0.13], null, { roughness: 0.55, envMapIntensity: 0.7 }); like('blade', 'steel', [0.62, 0.64, 0.68], null, { roughness: 0.3, envMapIntensity: 1.5 }).normalScale.set(0.06, 0.06); like('plate', 'steel', [0.4, 0.41, 0.44], null, { roughness: 0.42, envMapIntensity: 1.1, side: T.DoubleSide }).normalScale.set(0.12, 0.12);
    for (const [n, c] of [['blue1', [0.08, 0.16, 0.34]], ['wine1', [0.42, 0.1, 0.05]], ['pale1', [0.6, 0.5, 0.34]]]) M[n] = { m: new T.MeshStandardMaterial({ color: new T.Color(...c), roughness: 0.3, vertexColors: true, envMap: K.envTex(), envMapIntensity: 0.8 }), s: [1, 1] };
    const vm = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, roughness: 0.15, vertexColors: true, envMap: K.envTex(), envMapIntensity: 0.6 }); vm.name = 'essence'; AFKPost.shine(vm, 0.5); M.ess = { m: vm, s: [1, 1] }; const POTS = [[0.05, 0.12, 0.2], [0.24, 0.09, 0.03]]; M.ess2 = { m: new T.MeshStandardMaterial({ color: new T.Color(...POTS[0]), emissive: 0x05080c, roughness: 0.15, vertexColors: true, envMap: K.envTex(), envMapIntensity: 0.6 }), s: [1, 1] };
    return M;
  }

  // what shines and what changes: the pieces of gear (one shown), the cut lines (each point knows how far the light has to run to it), the glimmers in the hand
  function* heart(K, M, root) {
    const T = K.T, J = window.AFKJoinery, vm = M.ess.m;
    root.name = 'sanctum:light'; root.scale.setScalar(U);
    const u = { uT: { value: 0 }, uHit: { value: 99 }, uC: { value: new T.Color(1, 1, 1) }, uTier: { value: 0 } }, me = { T, g: root, u, vial: vm, motes: [], pieces: {}, tier: 0,
      step: (t, dt) => { HIT += dt || 0; u.uT.value = t; u.uHit.value = HIT; vm.emissiveIntensity = 0.92 + 0.08 * Math.sin(t * 1.1) + 0.35 * Math.exp(-HIT * 1.6); } };
    const pg = new T.Group(); pg.position.set(PL[0], TOP + 0.002, PL[1]); pg.rotation.y = -0.1; root.add(pg); let n = 0; for (const k in PIECES) { const B = J.maker(T, K.S, M, 900 + n++); PIECES[k](B); const g = me.pieces[k] = B.done(); g.name = 'sanctum:' + k; g.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = !!K.q.shadows; }); pg.add(g); const s = sparks(T, u, GLIM[k]().map((q) => [q[0], q[1], q[2], q[3] || 0.055, 1])); g.add(s); yield; }
    // the cuts: the floor's figure, the stone, the plinth (each point knows how far the light has to run to it)
    const lay = (geo, map, k, sect, aw, name) => { const P = geo.attributes.position, A = new Float32Array(P.count); for (let i = 0; i < P.count; i++) A[i] = aw(P.getX(i), P.getY(i), P.getZ(i)); geo.setAttribute('aW', new T.BufferAttribute(A, 1)); const m = new T.Mesh(geo, cutMat(T, u, map, k, sect)); m.renderOrder = 2; m.name = 'sanctum:' + name; root.add(m); K.upload(map); return m; };
    const f1 = tex(T, 1024, 1024, (x, w) => { const m = w / 3.3, L = figure().map((s) => s.p ? { p: s.p.map((q) => [w / 2 + q[0] * m, w / 2 + q[1] * m]) } : { x: w / 2 + s.x * m, y: w / 2 + s.y * m, r: s.r * m }); x.fillStyle = '#000'; x.fillRect(0, 0, w, w); cuts(x, L, 0.0115 * m); }, true); yield; const fg = new T.PlaneGeometry(3.3, 3.3, 24, 24).rotateX(-PI / 2); lay(fg, f1, 0.85, true, (x, y, z) => Math.hypot(x, z) / 1.65, 'ring').position.set(PL[0], 0.003, PL[1]); yield;
    const f2 = tex(T, 512, 1048, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); stoneCuts(x, w, h); }, true); yield; const sg = new T.PlaneGeometry(0.84, 1.72, 6, 40), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) + 1.14; sp.setXYZ(i, sp.getX(i) + 0.03 * Math.sin(y * 1.4), y, face(y) + 0.004); } lay(sg, f2, 1.0, false, (x, y) => y / 2.2, 'marks').position.set(ST[0], 0, ST[1]); yield;
    const f3 = tex(T, 512, 180, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); plinthCuts(x, w, h); }, true), pm = lay(new T.PlaneGeometry(0.74, 0.26, 12, 1), f3, 1.0, false, (x) => Math.abs(x) * 0.8, 'band'); pm.position.set(PL[0] + Math.sin(-0.1) * 0.2525, 0.42, PL[1] + Math.cos(-0.1) * 0.2525); pm.rotation.y = -0.1; yield;
    me.hand = sparks(T, u, [[0, 0.02, 0.03, 0.07, 1], [-0.07, 0.07, 0.03, 0.045, 1], [0.08, 0.05, 0.02, 0.05, 1], [0.03, 0.13, 0, 0.04, 1], [-0.03, -0.06, 0.05, 0.035, 1], [0.11, -0.03, 0.03, 0.035, 1]]);
    return me;
  }
  // the arms of the brass heavens, each a group that turns: spin(arms, t)
  const armsOf = (K, M, root) => PLN.map((q, i) => { const T = K.T, B = window.AFKJoinery.maker(T, K.S, M, 950 + i); arm(B, i); const g = B.done(); g.position.set(OR[0], 0, OR[1]); g.rotation.y = q[4]; g.name = 'sanctum:arm'; g.traverse((m) => { if (m.isMesh) m.castShadow = !!K.q.shadows; }); root.add(g); return g; });
  const spin = (arms, t) => arms.forEach((g, i) => { g.rotation.y = PLN[i][4] + t * PLN[i][3]; g.updateMatrixWorld(true); });
  function chartOf(T) { const cw = wall(phiX(-0.75), 0.115), cm = new T.Mesh(new T.PlaneGeometry(1.45, 0.8), new T.MeshStandardMaterial({ map: tex(T, 512, 282, chart), color: 0x8a8078, roughness: 0.95 })); cm.position.set(cw.x, 1.86, cw.z); cm.rotation.y = cw.ry; cm.name = 'sanctum:chart'; cm.receiveShadow = true; return cm; }

  SC.REGIONS.afkShrine = {
    name: 'The Enchanter\'s Chamber', look: { fog: 0x0e1018, near: 5.5, far: 26 },
    build: function* (K) {
      const T = K.T, t0 = performance.now(), W = window.AFKWorkshops.kit, J = window.AFKJoinery, q = wall(phiX(6.35), 0.95), Q = W.calls([['reading_desk', q.x, 0, q.z, q.ry, 1.0], ['bookcase_full', wall(phiX(5.62), 0.06).x + 0.62, 0, wall(phiX(6.2), 0.06).z, wall(phiX(6.2)).ry, 1.0], ['rl_lectern', -1.55, 0, -1.95, 0.75, 1.0]]), root = new T.Group(), F = [];
      const M = yield* W.surfaces(K, ['oak', 'dark', 'plaster', 'leather', 'black', 'wine', 'moss', 'navy', 'paper', 'wax', 'glass'], { oak: [0.5, 0.35, 0.24], dark: [0.27, 0.19, 0.14], leather: [0.42, 0.25, 0.15], black: [0.13, 0.115, 0.11], wine: [0.4, 0.11, 0.1], moss: [0.2, 0.26, 0.14], navy: [0.12, 0.17, 0.3], paper: [0.9, 0.8, 0.62], wax: [1.05, 0.93, 0.72] });
      stuffs(K, M);
      yield* W.parts(K, M, 'sanctum', [['shell', shell, true], ['paving', paving, true], ['stones', stones], ['shelves', shelves], ['candles', (B) => lights(B, F)], ['orrery', orrery]]);
      const me = yield* heart(K, M, root), u = me.u, vm = me.vial, arms = armsOf(K, M, root); yield;
      // the night behind the glass, the chart over the essences, moonlight, soft shade
      const wn = wall(phiX(WIN.x), -0.035), nm = new T.Mesh(new T.PlaneGeometry(1.0, 2.0), new T.MeshBasicMaterial({ map: tex(T, 128, 256, night), fog: false })); nm.position.set(wn.x, 1.85, wn.z); nm.rotation.y = wn.ry; nm.name = 'sanctum:night'; root.add(nm);
      root.add(chartOf(T)); yield;
      root.add(moonbeam(T)); root.add(W.shade(T, [[PL[0], PL[1], 1.12, 0.84], [ST[0], ST[1], 1.35, 0.72], [0.72, -2.35, 0.5, 0.5], [5.05, -1.9, 0.5, 0.5], [OR[0], OR[1], 1.0, 1.0], [-0.55, wall(phiX(-0.55), 0.3).z, 2.4, 0.7], [-1.95, -2.75, 0.45, 0.45], [-1.62, -3.0, 0.4, 0.4], [5.35, -2.95, 0.45, 0.45], [-1.55, -1.95, 0.7, 0.7], [q.x, q.z, 1.7, 1.1]], 'sanctum:shade'));
      root.add(sparks(T, u, F)); root.add(me.hand); K.add(root, { receive: true }); yield;
      const G = [[0.72, 1.36, -2.3, 1.0, 0.3], [5.05, 1.44, -1.85, 1.0, 0.3], [ST[0] + 0.68, 0.22, ST[1] + 0.45, 0.55, 0.26], [ST[0] - 0.68, 0.24, ST[1] + 0.45, 0.55, 0.26]].map((g) => [K.glowAt(g[0] * U, g[1] * U, g[2] * U, g[3], 0xff9a48, g[4]), g[4]]); K.glowAt(wn.x * U, 1.95 * U, (wn.z + 0.3) * U, 1.3, 0x86aef0, 0.16);
      K.light(0.72 * U, 1.5 * U, -2.0 * U, 0xffa85c, 2.1, 4.2, 0.06); K.light(4.85 * U, 1.55 * U, -1.6 * U, 0xffa85c, 1.8, 3.8, 0.06); K.light((wn.x - 0.5) * U, 1.75 * U, (wn.z + 1.0) * U, 0x6f9cf0, 1.0, 3.4, 0); me.lamp = K.light(PL[0] * U, 1.25 * U, (PL[1] - 0.45) * U, 0xffffff, 0.5, 2.6, 0); yield;
      // the essence loose in the air: slow specks rising in the ring, a few round the piece; dust in the moonlight
      me.motes.push(K.drift({ n: 30, box: [(PL[0] - 1.5) * U, 0.02, (PL[1] - 1.4) * U, (PL[0] + 1.5) * U, 1.02, (PL[1] + 0.9) * U], vel: [0.004, 0.036, 0.002], sway: [0.05, 0.012, 0.05], swayF: 0.5, size: 0.0085, col: 0xffffff, k: 1, add: true, alpha: 0.95, front: 0.8, tw: 2.2, twK: 0.6, ef: [0.12, 0.25, 0.12] }));
      me.motes.push(K.drift({ n: 9, box: [(PL[0] - 0.4) * U, TOP * U, (PL[1] - 0.2) * U, (PL[0] + 0.4) * U, 1.5 * U, (PL[1] + 0.2) * U], vel: [0.002, 0.05, 0], sway: [0.03, 0.01, 0.03], swayF: 0.8, size: 0.007, col: 0xffffff, k: 1, add: true, alpha: 1, front: 1, tw: 3, twK: 0.5, ef: [0.15, 0.3, 0.15] })); me.motes = me.motes.filter(Boolean);
      K.motes({ n: K.n(34), x0: 1.2, x1: 2.0, z0: -1.9, z1: -0.7, y0: 0.1, y1: 1.1, col: 0xa8c4f0, size: 0.006 }); yield;
      dye(me); LIVE = me;
      K.anim((t, dt) => {
        if (LIVE && LIVE.house) LIVE = me; if (!live()) return; if (me.tier !== TIER || me.piece !== (PIECE[SLOT] || 'blade')) dye(me); me.step(t, dt); if (me.lamp) me.lamp.base = 0.5 + 0.8 * Math.exp(-HIT * 2.4) * sm(0, 0.12, HIT);
        spin(arms, t); G.forEach(([g, k], i) => { g.material.opacity = k * (0.93 + 0.05 * Math.sin(t * 6.3 + i * 2) * Math.sin(t * 2.7 + i)); });
      });
      yield* W.settle(K, Q, t0, 500);
    }
  };

  window.AFKSanctum = {
    set: function (tier, slot) { if (tier == null) { held = null; return; } TIER = Math.max(1, Math.min(12, tier | 0 || 1)); if (slot) SLOT = slot; HIT = 99; },
    hit: function (tip) { HIT = 0; const me = live(); if (me && tip) { me.hand.position.set(tip.x, tip.y, tip.z).divideScalar(U); if (me.house) me.hand.position.x -= me.off; me.hand.updateMatrixWorld(true); } },
    // (the runestone's glow is a material of the tool's own)
    hold: function (g) { const k = TIER; if (!g || g === held && g.userData.ess === k) return; held = g; g.userData.ess = k; g.traverse((m) => { const q = m.material; if (q && q.emissive && (q.emissive.r || q.emissive.g || q.emissive.b)) q.emissive.set(ESS[k - 1][0]).multiplyScalar(0.9); }); },
    // at home: me (heart's) is what is seen; -> { col, k }: the ring's light
    home: function (me, tier, slot, t, dt) {
      if (!me) return null; LIVE = me; me.house = true; if (tier) TIER = Math.max(1, Math.min(12, tier | 0)); if (slot) SLOT = slot; if (me.tier !== TIER || me.piece !== (PIECE[SLOT] || 'blade')) dye(me); me.step(t, dt); return { col: me.tint.getHex(), k: 0.5 + 0.8 * Math.exp(-HIT * 2.4) * sm(0, 0.12, HIT) };
    },
    CHAMBER: { U, C0, PL, ST, OR, TOP, WIN, H, wall, phiX, by, tex, sm, bell, shell, paving, stones, SHELVES, small, stand, candle, orrery, armsOf, spin, stuffs, heart, chartOf, moonbeam, sparks, scroll, stoneCuts, chart },
    info: function () { const me = live(); return { place: me && me.up ? me.house ? 'house' : 'sanctum' : null, tier: me ? me.tier : 0, piece: me ? me.piece : null, col: me ? '#' + me.vial.color.getHexString() : null }; }
  };
})();
