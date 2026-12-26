/* ==========================================================================
 * DEPTHCRAWL AFK - ridge3d.js  (a bare rock saddle high among the peaks: the place of Wyrmspine Heights)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afk_wyrmspine. No rules, no art file: everything is made here.
 * The noise, the clock and the hand tools are coast3d.js's (AFKCoast.pictures, CLOCK, kit).
 *
 *   AFKRidge.RIDGES            the crests behind the edge: way [[x, z, y] ...] from left to right, teeth, how steep, how far down (ridge() draws one as a sheet hung from its crest)
 *   AFKRidge.ground(x, z)      the saddle's height: 0 all over the fighting ground
 *   AFKRidge.info()            (tests) { t, falls: pebbles on their way now }
 *   AFKCoast.CLOCK.add         (to look at a moment) seconds the weather is ahead of the scene's clock
 *
 * The scene's units (a man 0.86), +z toward us. The saddle ends at edge(x), some 2.7 behind the hero's line; behind it nothing until the ridges, which stand in a valley full of cloud (its top about LEVEL).
 * The camera looks 11 degrees down with 15 to either side: what is behind the edge is seen from there up to 4 degrees over the horizon, and it cuts off everything beyond some 135 units: so the
 * mountains are small and near, and the haze does the rest (each ridge says how thick the air before it is).
 * One geology for all: the beds rise to the right (BED their normal); every tooth climbs along them and breaks off steeply. The sun stands left (SUN); the figures have the scene's own lights.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D, CO = window.AFKCoast; if (!SC || !CO) return;
  const { END, clamp, sm, mix, rnd, vn, fb, texOf, Geo, wind, spar, add3, sub, cross, nor } = CO.kit, CLOCK = CO.CLOCK, PI = Math.PI;
  const SUN = nor([-0.74, 0.50, 0.36]), BED = nor([-0.54, 0.57, 0.62]), LEVEL = -5.2, f3 = (v) => `vec3(${v.map((x) => x.toFixed(4)).join(', ')})`;
  const h1 = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); }, g2 = (x, w) => Math.exp(-(x / w) * (x / w));

  // coast3d.js's vn, number for number; it keeps the eight corners it read last (one reader a use: points one after another mostly lie in one cell)
  const hs = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
  const reader = () => { let X = NaN, Y = 0, Z = 0, h0 = 0, h1 = 0, h2 = 0, h3 = 0, h4 = 0, h5 = 0, h6 = 0, h7 = 0; return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); if (i !== X || j !== Y || k !== Z) { X = i; Y = j; Z = k; h0 = hs(i, j, k); h1 = hs(i + 1, j, k); h2 = hs(i, j + 1, k); h3 = hs(i + 1, j + 1, k); h4 = hs(i, j, k + 1); h5 = hs(i + 1, j, k + 1); h6 = hs(i, j + 1, k + 1); h7 = hs(i + 1, j + 1, k + 1); }
    let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const p = h0 + (h1 - h0) * a, q = h2 + (h3 - h2) * a, r = h4 + (h5 - h4) * a, s = h6 + (h7 - h6) * a, u = p + (q - p) * b, v = r + (s - r) * b; return u + (v - u) * c; }; };
  const reads = (o) => { const L = []; for (let i = 0; i < o; i++) L.push(reader()); return (x, y, z) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * L[i](x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; }; };

  // ------------------------------------------------------------------ the saddle
  const edge = (x) => -2.75 + 0.22 * Math.sin(x * 0.8 + 0.4) + 0.10 * Math.sin(x * 2.3 + 1.7) + 0.55 * g2(x - 2.4, 0.5) + 0.35 * g2(x + 1.7, 0.35) - 0.9 * sm(3.4, 4.6, x) * sm(7.2, 6.2, x) - 1.3 * sm(7.5, 11, x) - 1.0 * sm(-3, -6, x) + 0.09 * (vn(x * 5, 3, 7) - 0.5);
  const ground = (x, z) => { const s = edge(x) - z, off = Math.max(0, z - 5.2, -3.8 - x, x - 8.5, -1.7 - z); let y = 0; if (off > 0) y += Math.min(1, off * 0.8) * (0.30 * (fb(x * 0.55, 3, z * 0.55, 3) - 0.40) + 0.05 * (vn(x * 2.3, 5, z * 2.3) - 0.5)); if (s > 0) y -= 1.5 * s + 2.4 * s * s; return y; };
  // boulders thrown at whoever climbed, each in the scar it made: [x, z, how big, seed]
  const THROWN = [[3.35, -1.98, 0.30, 4], [-2.5, -1.75, 0.24, 9], [8.6, -2.3, 0.62, 15], [-5.6, -2.6, 0.55, 22], [6.9, 3.4, 0.42, 31]];
  const NEST = [5.35, 0.50, -3.45];

  const BASE = `
    uniform float uT; uniform sampler2D uN; const vec3 SUN = ${f3(SUN)}, BED = ${f3(BED)}; const float LEVEL = ${LEVEL.toFixed(2)};
    float sq(float x) { return x*x; } float dt(float x) { return clamp(x, 0.0, 1.0); } float h1(float n) { return fract(sin(n*12.9898 + 4.1)*43758.5453); }
    // thin high air: pale at the horizon, deep above it, whiter to the left where the sun stands; long torn streaks of ice cloud
    vec3 air(vec3 d) { float az = atan(d.x, -d.z), s = exp(-sq((az + 0.95)/0.75)); return vec3(0.375, 0.530, 0.700) + vec3(0.30, 0.21, 0.09)*s; }
    vec3 sky(vec3 d) { float y = max(d.y, 0.0), az = atan(d.x, -d.z); vec3 c = mix(air(d), vec3(0.105, 0.245, 0.500), 1.0 - exp(-y*21.0)); float a = texture2D(uN, vec2(az*0.30 + uT*0.0006, y*1.9 + az*0.10)).r, b = texture2D(uN, vec2(az*0.85 + uT*0.0011, y*7.0 - az*0.35)).a;
      return mix(c, vec3(0.86, 0.87, 0.88), 0.62*smoothstep(0.50, 0.80, a*0.65 + b*0.42)*smoothstep(0.004, 0.03, y)); }
    // k: how thick
    vec3 haze(vec3 c, vec3 w, float k) { vec3 v = w - cameraPosition; float l = length(v); return mix(c, air(v/l), 1.0 - exp(-pow(l*k, 1.35))); }
    // the shadows of clouds that go over the land, 0 light .. 1 shade
    float shade(vec2 p) { vec2 q = p*0.0085 + vec2(-0.0125, 0.0035)*uT; return smoothstep(0.50, 0.63, texture2D(uN, q).r*0.75 + texture2D(uN, q*3.1 + 0.2).a*0.25); }
    // the cloud that lies in the valley: its top
    float top(vec2 p, float lod) { vec2 q = p*0.0125 + vec2(-0.0024, 0.0008)*uT, r = mat2(0.8, 0.6, -0.6, 0.8)*p*0.037 + vec2(-0.0050, 0.0016)*uT; float a = textureLod(uN, q, lod).r, b = textureLod(uN, r, lod).a, c = textureLod(uN, p*0.105 + vec2(-0.010, 0.003)*uT, lod).g; return LEVEL + 5.2*(a - 0.5) + 2.1*(b - 0.5)*(0.5 + a) + 0.55*(c - 0.5); }
    vec3 light(vec3 n, float sh) { return vec3(2.65, 2.30, 1.78)*max(0.0, dot(n, SUN))*(1.0 - 0.80*sh) + vec3(0.27, 0.36, 0.50)*(0.60 + 0.40*n.y) + vec3(0.20, 0.17, 0.13)*max(0.0, 0.5 - n.y); }
  `;
  const U = (K, o) => Object.assign({ uT: CLOCK, uN: { value: K.coast.noise } }, o);
  const VERT = 'attribute vec3 color; varying vec3 vP, vN, vC; varying vec2 vU; void main() { vP = position; vN = normal; vC = color; vU = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }';

  // ------------------------------------------------------------------ two pictures, made once a page. rock: broken schist, its leaves across it, cracked; a crust of lichen (nrm.a). chips: what frost breaks off it. col (a how high), nrm (rg the slope, b how open)
  const PIX = {}; const SPAN = 1.9;
  const blur = function* (H, n, r) { const T = new Float32Array(n * n), B = new Float32Array(n * n), m = 1 / ((2 * r + 1) * (2 * r + 1)); for (let j = 0; j < n; j++) { let s = 0; const o = j * n; for (let i = -r; i <= r; i++) s += H[o + (i + n) % n]; for (let i = 0; i < n; i++) { T[o + i] = s; s += H[o + (i + r + 1) % n] - H[o + (i - r + n) % n]; } } yield; for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += T[((j + n) % n) * n + i]; for (let j = 0; j < n; j++) { B[j * n + i] = s * m; s += T[((j + r + 1) % n) * n + i] - T[((j - r + n) % n) * n + i]; } if ((i & 127) === 127) yield; } return B; };
  function* pack(H, A, L, n, sl) { const B = yield* blur(H, n, 7), q = n * n, col = new Uint8Array(q * 4), nrm = new Uint8Array(q * 4); let lo = 1e9, hi = -1e9, t0 = performance.now(); for (let i = 0; i < q; i++) { if (H[i] < lo) lo = H[i]; if (H[i] > hi) hi = H[i]; } const m = 255 / (hi - lo);
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const p = j * n + i, o = p * 4, dx = (H[j * n + (i + 1) % n] - H[j * n + (i + n - 1) % n]) * sl, dy = (H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i]) * sl, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), ao = clamp(0.86 + (H[p] - B[p]) * 0.055), k = 0.5 + 0.5 * ao; for (let c = 0; c < 3; c++) col[o + c] = Math.min(255, A[p * 3 + c] * k); col[o + 3] = (H[p] - lo) * m; nrm[o] = 127.5 - dx * l * 127; nrm[o + 1] = 127.5 - dy * l * 127; nrm[o + 2] = ao * 255; nrm[o + 3] = L ? clamp(L[p]) * 255 : 0; } if (performance.now() - t0 > 3) { yield; t0 = performance.now(); } } return { n, col, nrm }; }
  function* rockPix(K) {
    if (PIX.rock) return PIX.rock; const n = 1024, q = n * n, nz = K.coast.noise.image.data, H = new Float32Array(q), A = new Float32Array(q * 3), L = new Float32Array(q), R = rnd(83); let t0 = performance.now();
    const N = (x, y, c) => { const fx = Math.floor(x), fy = Math.floor(y), X = fx & 511, Y = fy & 511, a = x - fx, b = y - fy, X1 = (X + 1) & 511, Y1 = (Y + 1) & 511; return ((nz[(Y * 512 + X) * 4 + c] * (1 - a) + nz[(Y * 512 + X1) * 4 + c] * a) * (1 - b) + (nz[(Y1 * 512 + X) * 4 + c] * (1 - a) + nz[(Y1 * 512 + X1) * 4 + c] * a) * b) / 255; };
    // broken in blocks: the nearest of scattered points, longer along the leaves; each block lies a little higher or lower and tilted
    const cx = 6, cy = 19, m = cx * cy, px = new Float32Array(m), py = new Float32Array(m), pr = new Float32Array(m * 3); for (let i = 0; i < m; i++) { px[i] = R(); py[i] = R(); for (let k = 0; k < 3; k++) pr[i * 3 + k] = R(); }
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const p = j * n + i, big = N(i / 2, j / 2, 0), wv = N(i / 2 + 60, j / 2 + 20, 3), fin = N(i, j, 1), f2 = N(i * 2, j * 2 + 70, 1), u = i / n * cx + (wv - 0.5) * 0.45 + (fin - 0.5) * 0.10, v = j / n * cy + (big - 0.5) * 0.9 + (f2 - 0.5) * 0.10, X = Math.floor(u), Y = Math.floor(v); let a = 9, b = 9, id = 0, ax = 0, ay = 0;
      for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const g = ((Y + y + cy) % cy) * cx + (X + x + cx) % cx, dx = X + x + px[g] - u, dy = Y + y + py[g] - v, d = Math.max(Math.abs(dx) * 0.9 + Math.abs(dy) * 0.25, Math.abs(dy) * 1.05); if (d < a) { b = a; a = d; id = g; ax = dx; ay = dy; } else if (d < b) b = d; }
      const gap = b - a, crack = 1 - sm(0.0, 0.025 + 0.05 * fin, gap), leaf = N(i + big * 30, j * 3 + wv * 90 + pr[id * 3] * 300, 1), leaf2 = N(i, j * 8 + wv * 160 + pr[id * 3 + 1] * 300, 1);
      const h = 16 * big + 10 * pr[id * 3] + 13 * ax * (pr[id * 3 + 1] - 0.5) + 15 * ay * (pr[id * 3 + 2] - 0.35) + 8 * leaf + 3.5 * leaf2 + 4 * fin + 2.2 * f2 - 8 * crack; H[p] = h;
      const k = (0.80 + 0.20 * leaf + 0.14 * (leaf2 - 0.5) + 0.3 * (fin - 0.5)) * (0.84 + 0.3 * pr[id * 3 + 2]) * (1 - 0.34 * crack), rust = sm(0.55, 0.8, wv + 0.5 * (leaf - 0.5) + 0.25 * crack) * 0.42;
      A[p * 3] = mix(118, 134, rust) * k; A[p * 3 + 1] = mix(114, 97, rust) * k; A[p * 3 + 2] = mix(107, 66, rust) * k; } if (performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    // lichen: crusts that grew outward, thin in the middle, their rims scalloped
    for (let e = 0; e < 620; e++) { const x0 = R() * n, y0 = R() * n; if (N(x0 / 2 + 200, y0 / 2 + 90, 3) < 0.42 + 0.3 * R()) continue; const r = 4 + 25 * R() * R(), s = R() * 90, old = R(); for (let y = -r * 1.3 | 0; y <= r * 1.3; y++) for (let x = -r * 1.3 | 0; x <= r * 1.3; x++) { const X = ((x0 + x | 0) + n) % n, Y = ((y0 + y | 0) + n) % n, d = Math.hypot(x, y) / r + 0.55 * (N(X + s, Y, 1) - 0.5); if (d > 1) continue; const p = Y * n + X, v = (0.55 + 0.45 * sm(0.5, 0.95, d)) * (old > 0.6 ? mix(0.25, 1, sm(0.2, 0.7, d)) : 1) * (0.6 + 0.6 * N(X * 2, Y * 2, 1)); if (v > L[p]) { L[p] = v; H[p] += 1.2 * v; } } if ((e & 7) === 7 && performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    return (PIX.rock = yield* pack(H, A, L, n, 0.36));
  }
  function* chipPix() {
    if (PIX.chip) return PIX.chip; const n = 1024, q = n * n, H = new Float32Array(q), A = new Float32Array(q * 3), R = rnd(29), P = new Float64Array(24); let t0 = performance.now(); const KIND = [[112, 108, 101], [96, 94, 91], [124, 112, 94], [84, 80, 76], [136, 129, 117], [120, 97, 72]];
    for (let i = 0; i < q; i++) { const k = 0.7 + 0.5 * R(); H[i] = 1.6 * R(); A[i * 3] = 84 * k; A[i * 3 + 1] = 75 * k; A[i * 3 + 2] = 62 * k; } yield;
    for (let e = 0; e < 15000; e++) { const w = e / 15000, r = e < 120 ? 24 + 18 * R() : e < 900 ? 11 + 11 * R() : 3 + 7 * R() * R() + 1.5, x0 = R() * n, y0 = R() * n, a = R() * PI, ca = Math.cos(a), sa = Math.sin(a), nk = 4 + (R() * 3 | 0), hg = (e < 900 ? 2 + 5 * R() : 1 + 9 * R()), up = r * (0.26 + 0.22 * R()), tx = (R() - 0.5) * 0.42, ty = (R() - 0.5) * 0.42, fl = 0.55 + 0.45 * R(), c = KIND[(R() * 6) | 0], j = 0.72 + 0.5 * R(), tone = 0.8 + 0.4 * R(); let g = R() * 6.28; void w;
      for (let k = 0; k < nk; k++) { g += 6.283 / nk * (0.7 + 0.6 * R()); P[k * 4] = Math.cos(g); P[k * 4 + 1] = Math.sin(g); P[k * 4 + 2] = 1 / (0.62 + 0.38 * R()); P[k * 4 + 3] = 1.6 + 5 * R(); } const ex = Math.ceil(r * 1.45);
      for (let y = -ex; y <= ex; y++) for (let x = -ex; x <= ex; x++) { const p = (((y0 + y | 0) + n) % n) * n + ((x0 + x | 0) + n) % n, u = (x * ca + y * sa) / r, v = (y * ca - x * sa) / (r * fl), sl = (u * tx + v * ty) * r; if (hg + up + sl <= H[p]) continue; let lift = 1, f = -1; for (let k = 0; k < nk; k++) { const d = (P[k * 4] * u + P[k * 4 + 1] * v) * P[k * 4 + 2], b = (1 - d) * P[k * 4 + 3]; if (b < lift) { lift = b; f = k; if (b <= 0) break; } } if (lift <= 0) continue; const h = hg + up * lift + sl; if (h <= H[p]) continue; H[p] = h; const kk = j * (f < 0 ? 1 : 0.84 + 0.10 * (f % 3) * tone) * (0.92 + 0.16 * R()); A[p * 3] = c[0] * kk; A[p * 3 + 1] = c[1] * kk; A[p * 3 + 2] = c[2] * kk; }
      if ((e & 15) === 15 && performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    return (PIX.chip = yield* pack(H, A, null, n, 0.5));
  }
  // both are made beside the page, in a worker each, while the place is built (they were half of its work: a first opening took 5 s); where a page may have no workers (or one fails) here, in slices, as everything else.
  // so what they use stands in SELF, and nothing else of this file
  const SELF = () => `'use strict'; const PI = Math.PI, PIX = {}, clamp = ${clamp}, sm = ${sm}, mix = ${mix}, blur = ${blur}; ${rnd} ${pack} ${rockPix} ${chipPix}
    onmessage = (e) => { const it = e.data.what === 'rock' ? rockPix({ coast: { noise: { image: { data: e.data.noise } } } }) : chipPix(); let r; do r = it.next(); while (!r.done); r = r.value; postMessage(r, [r.col.buffer, r.nrm.buffer]); };`;
  function ahead(K) {
    const L = { rock: PIX.rock, chip: PIX.chip }, W = []; if (L.rock && L.chip) return () => false; let url = null, left = 0; const end = () => { for (const w of W) w.terminate(); W.length = 0; left = 0; if (url) URL.revokeObjectURL(url); url = null; };
    try { url = URL.createObjectURL(new Blob([SELF()], { type: 'text/javascript' })); for (const what of ['rock', 'chip']) if (!PIX[what]) { const w = new Worker(url); W.push(w); left++; w.onerror = (e) => { if (e.preventDefault) e.preventDefault(); end(); }; w.onmessage = (e) => { PIX[what] = e.data; w.terminate(); if (--left <= 0) end(); }; w.postMessage({ what, noise: what === 'rock' ? K.coast.noise.image.data : null }); } } catch (e) { end(); }
    let t0 = 0; return () => { if (left > 0 && !t0) t0 = performance.now(); if (left > 0 && performance.now() - t0 > 3000) end(); return left > 0; };   // is there still something to wait for?
  }

  // ------------------------------------------------------------------ sky, the cloud in the valley
  function sky(K) {
    const T = K.T, m = new T.ShaderMaterial({ uniforms: U(K), side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.0); gl_Position = p.xyww; }', fragmentShader: BASE + 'varying vec3 vD; void main() { gl_FragColor = vec4(sky(normalize(vD)), 1.0);' + END + '}' });
    const me = new T.Mesh(new T.SphereGeometry(60, 48, 24), m); me.renderOrder = 12;   // (drawn last, and the ridges near before far: what lies behind costs nothing)
    me.frustumCulled = false; me.name = 'ridge:sky'; K.add(me, { receive: false });
  }
  function cloud(K) {
    const T = K.T, nx = 150, Z = []; for (let z = -5, d = 0.5; z > -126; d *= 1.028) { Z.push(z); z -= d; } Z.push(-127); const P = new Float32Array(Z.length * (nx + 1) * 3), I = []; Z.forEach((z, j) => { const w = 14 - z * 1.3; for (let i = 0; i <= nx; i++) { const k = (j * (nx + 1) + i) * 3; P[k] = 2 + w * (i / nx * 2 - 1); P[k + 2] = z; if (j && i) { const a = j * (nx + 1) + i; I.push(a - 1, a - nx - 2, a, a, a - nx - 2, a - nx - 1); } } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: U(K), fog: false, vertexShader: BASE + 'varying vec3 vP; void main() { vP = vec3(position.x, top(position.xz, 1.0), position.z); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }',
      fragmentShader: BASE + `varying vec3 vP; void main() { float e = 0.35 + 0.008*max(0.0, -vP.z), h = top(vP.xz, 0.0), a = top(vP.xz + vec2(e, 0.0), 0.0), b = top(vP.xz + vec2(0.0, e), 0.0); vec3 n = normalize(vec3(h - a, e*0.72, h - b)); float l = dt(dot(n, SUN)*0.80 + 0.20), sh = shade(vP.xz), hi = smoothstep(-2.6, 2.4, h - LEVEL);
        vec3 c = mix(vec3(0.26, 0.37, 0.54), vec3(1.25, 1.15, 1.00), l*(0.40 + 0.60*hi)*(1.0 - 0.62*sh)); gl_FragColor = vec4(haze(c, vP, 0.0062), 1.0);` + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.name = 'ridge:cloud'; me.renderOrder = 4; K.add(me, { receive: false });
  }

  // ------------------------------------------------------------------ the ridges. each hangs from its crest toward us: teeth that climb with the beds and break off, ribs and gullies running down, scree at their feet
  const RIDGES = [
    // the last one, a pale wall of peaks; then nearer and nearer; `air` how thick the haze before it, `det` how fine its rock is drawn
    { name: 'last', way: [[-140, -106, 3.4], [-70, -118, 3.6], [-24, -121, 1.6], [8, -122, 2.2], [44, -120, 3.4], [80, -116, 3.0], [140, -104, 3.0]], tooth: 24, amp: 6.0, s1: 0.95, L: 15, snow: 1, air: 0.0088, det: 0.36, nu: 460, nv: 34, seed: 5 },
    { name: 'far', way: [[-120, -78, 3.0], [-66, -88, 2.0], [-34, -92, -1.4], [-6, -94, -3.6], [16, -92, -3.0], [48, -86, 0.6], [120, -70, 2.0]], tooth: 17, amp: 4.4, s1: 1.0, L: 14, snow: 0.8, air: 0.0086, det: 0.5, nu: 500, nv: 40, seed: 14 },
    // the backbone: from far left it comes toward us and out of the picture right, tooth behind tooth
    { name: 'spine', way: [[-30, -86, -6.4], [-12, -76, -4.4], [6, -66, -3.0], [22, -55, -1.8], [36, -44, -0.4], [50, -33, 1.0], [66, -24, 2.4]], tooth: 7.6, amp: 3.7, s1: 1.15, L: 10, snow: 0.35, air: 0.0088, det: 0.85, nu: 640, nv: 54, seed: 26 },
    { name: 'left', way: [[-70, -30, 4.6], [-46, -40, 1.8], [-32, -46, -1.6], [-22, -49, -4.0], [-13, -50, -7.6]], tooth: 8.5, amp: 3.2, s1: 1.15, L: 10, snow: 0.3, air: 0.0098, det: 0.9, nu: 460, nv: 60, seed: 37 },
    // near: a spur of the saddle's own ridge left; and the two rocks the trolls' bridge joins
    { name: 'spur', way: [[-34, -15, 2.2], [-20, -15.5, -0.2], [-12, -15.5, -1.3], [-7, -15, -2.2], [-4.4, -14.6, -5.5]], tooth: 4.6, amp: 1.5, s1: 1.4, L: 6, snow: 0, air: 0.0130, det: 1.9, nu: 380, nv: 56, seed: 41 },
    { name: 'this side', way: [[-1.3, -12.4, -6.5], [-0.3, -12.3, -1.9], [0.7, -12.2, -0.25], [1.7, -12.1, -0.35], [2.5, -12.1, -1.9], [3.3, -12.1, -6.5]], tooth: 1.9, amp: 0.55, s1: 2.6, L: 3.6, snow: 0, air: 0.0130, det: 2.6, nu: 150, nv: 60, seed: 43 },
    { name: 'that side', way: [[7.2, -12.8, -6.5], [8.1, -12.7, -1.7], [9.0, -12.5, -0.3], [12.4, -13.2, 0.0], [18, -14.6, 1.0], [30, -18, 3.0], [44, -20, 5]], tooth: 4.2, amp: 1.5, s1: 1.9, L: 5, snow: 0, air: 0.0130, det: 2.1, nu: 420, nv: 56, seed: 52 }];
  function crest(q) {
    const S = [0], W = q.way; for (let i = 1; i < W.length; i++) S.push(S[i - 1] + Math.hypot(W[i][0] - W[i - 1][0], W[i][1] - W[i - 1][1])); const len = S[S.length - 1];
    const at = (s, k) => { let i = 0; while (i < W.length - 2 && s > S[i + 1]) i++; const t = (s - S[i]) / (S[i + 1] - S[i]), a = W[Math.max(0, i - 1)][k], b = W[i][k], c = W[i + 1][k], d = W[Math.min(W.length - 1, i + 2)][k]; return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    const row = (s, sp, am, sd) => { let h = -1e9; const k0 = Math.floor(s / sp); for (let k = k0 - 2; k <= k0 + 3; k++) { const p = (k + 0.7 * h1(k * 1.7 + sd)) * sp, a = am * (0.12 + 0.88 * Math.pow(h1(k * 3.1 + sd + 0.5), 1.3)), d = s - p; h = Math.max(h, a + (d < 0 ? d * 0.44 * (0.7 + 0.7 * h1(k + sd)) : -d * (0.75 + 1.1 * h1(k * 2.3 + sd)))); } return Math.max(h, -0.5 * am); };
    const teeth = (s) => row(s, q.tooth, q.amp, q.seed) + row(s + 0.4 * q.tooth, q.tooth * 0.31, q.amp * 0.24, q.seed + 7) + row(s, q.tooth * 0.11, q.amp * 0.07, q.seed + 19) + q.amp * 0.22 * (vn(s * 3.4 / q.tooth, q.seed, 1) - 0.5) + q.amp * 0.10 * (vn(s * 13 / q.tooth, q.seed, 2) - 0.5);
    return { len, at, teeth };
  }
  function* ridge(K, q, tx) {
    const G = { P: [], C: [], I: [] }, C = crest(q), nu = Math.max(80, Math.round(q.nu * (0.45 + 0.55 * K.q.density))), nv = q.nv, f = 1 / q.tooth, A = q.amp, rid = (a) => 1 - Math.abs(2 * a - 1), side = [], n0 = reader(), n1 = reader(), n2 = reader(), n3 = reader(), n4 = reader(); let t0 = performance.now();
    for (let i = 0; i <= nu; i++) { const s = i / nu * C.len, x = C.at(s, 0), z = C.at(s, 1), e = 0.02 * C.len, dx = C.at(Math.min(C.len, s + e), 0) - C.at(Math.max(0, s - e), 0), dz = C.at(Math.min(C.len, s + e), 1) - C.at(Math.max(0, s - e), 1), l = Math.hypot(dx, dz), y0 = C.at(s, 2), t1 = C.teeth(s); side.push([x, z, -dz / l, dx / l, y0, t1, s]); }
    for (let j = 0; j <= nv; j++) { const t = q.L * Math.pow(j / nv, 1.12), T0 = 0.42 * q.L, fall = 0.62 * t + (q.s1 - 0.62) * T0 * (1 - Math.exp(-t / T0)), w = sm(0, 0.75 * q.L, t), g = Math.min(1, t / (0.22 * q.L)); for (let i = 0; i <= nu; i++) { const [x, z, nx, nz, y0, th, s] = side[i];
      const wob = (n0(s * f * 0.9, t * f * 1.3, q.seed) - 0.5) * 0.9, a = s * f * 1.5 + wob + t * f * 0.35, r1 = rid(n1(a, t * f * 0.42, q.seed + 3)), r2 = rid(n2(a * 2.7 + 0.6 * wob, t * f * 1.1, q.seed + 5)), r3 = rid(n3(a * 6.3, t * f * 3.1, q.seed + 8)), r4 = n4(a * 15, t * f * 9, q.seed + 9);
      const y = y0 + th * (1 - 0.6 * w) - fall + A * g * (0.80 * (r1 - 0.62) + 0.34 * (r2 - 0.6) + 0.13 * (r3 - 0.6)) + 0.05 * A * (r4 - 0.5), gul = clamp(1.25 - 0.85 * r1 - 0.55 * r2), out = 0.10 * A * (r2 - 0.5) * g;
      G.P.push(x + nx * (t + out), y, z + nz * (t + out)); G.C.push(gul, t / q.L, y - y0); if (i && j) { const k = j * (nu + 1) + i; G.I.push(k - nu - 2, k - 1, k, k - nu - 2, k, k - nu - 1); } } if (performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    const T = K.T, geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(G.P, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(G.P.length / 3 * 2), 2)); geo.setAttribute('color', new T.Float32BufferAttribute(G.C, 3)); geo.setIndex(G.I); yield; geo.computeVertexNormals(); yield;
    const m = new T.ShaderMaterial({ uniforms: U(K, { uA: { value: tx[0] }, uB: { value: tx[1] }, uQ: { value: new T.Vector4(q.det, q.air, q.snow, q.amp) } }), fog: false, side: T.DoubleSide, vertexShader: VERT, fragmentShader: BASE + TRI + `uniform vec4 uQ; varying vec3 vP, vN, vC; varying vec2 vU;
      // how the face stands out: beds, cracks across them, runnels down it
      float high(vec3 p, float w) { float b = dot(p, BED) + 0.35*(texture2D(uN, p.xy*0.11 + p.z*0.07).r - 0.5)/uQ.x*2.0, u = p.x*0.8 + p.z*0.6; return 0.36*texture2D(uN, vec2(b*0.13, u*0.06)).g + 0.16*texture2D(uN, vec2(b*0.55, u*0.17)).g + 0.50*(1.0 - abs(2.0*texture2D(uN, vec2(u*0.16 + 0.1*b, p.y*0.045)).r - 1.0)) + 0.26*(1.0 - abs(2.0*texture2D(uN, vec2(u*0.24 + 0.05*p.y, p.y*0.05)).g - 1.0)); }
      void main() { vec3 n = normalize(vN); if (n.y < 0.0) n = -n; vec3 p = vP*uQ.x, tn = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-4, 0.0, 0.0)), bt = cross(n, tn); float e = 0.05 + 0.0010*length(vP - cameraPosition)*uQ.x, h = high(p, 0.0), hu = high(p + tn*e, 0.0), hv = high(p + bt*e, 0.0);
        float steep = 1.0 - smoothstep(0.55, 0.82, n.y), foot = smoothstep(0.45, 0.95, vC.y + 0.5*(vC.x - 0.5)), scree = dt(foot*smoothstep(0.35, 0.75, vC.x + 0.25*foot)); vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; vec4 ra = tri(uA, p, w, 0.30), ra2 = tri(uA, p.yzx + 3.3, w.yzx, 0.093), rb = tri(uB, p, w, 0.30), rb2 = tri(uB, p.zxy + 1.7, w.zxy, 0.093); vec2 rs = (rb.rg + 1.2*rb2.rg)*2.0 - 2.2;
        vec3 m = normalize(n - 0.85*(1.0 - 0.75*scree)*((hu - h)*tn + (hv - h)*bt)/e*0.42 + (1.0 - 0.6*scree)*(rs.x*tn - rs.y*bt));
        float b = dot(p, BED) + 0.7*(texture2D(uN, p.xy*0.05 + p.z*0.03).r - 0.5), bn = texture2D(uN, vec2(b*0.12, 0.37 + 0.03*(p.x + p.z))).g, br = texture2D(uN, p.xz*0.07 + p.y*0.05).a, fi = texture2D(uN, vec2(p.x + p.z, p.y*1.6)*0.45).g;
        vec3 c = mix(vec3(0.135, 0.128, 0.122), vec3(0.245, 0.222, 0.190), smoothstep(0.32, 0.68, bn)); c = mix(c, vec3(0.215, 0.140, 0.090), 0.55*smoothstep(0.55, 0.75, br)*smoothstep(0.4, 0.7, bn + 0.4*(fi - 0.5))); c *= (0.70 + 0.50*fi)*(0.45 + 2.6*dot(mix(ra.rgb, ra2.rgb, 0.5), vec3(0.33)))*mix(0.6, 1.0, rb.b*rb2.b); c = mix(c, vec3(0.262, 0.245, 0.215)*(0.72 + 0.5*fi), scree*0.85);
        // thin yellow grass where it can hold on
        c = mix(c, vec3(0.245, 0.215, 0.095)*(0.6 + 0.7*fi), 0.60*smoothstep(0.60, 0.80, n.y + 0.4*(br - 0.5))*smoothstep(0.30, 0.65, br)*(1.0 - uQ.z)*(1.0 - 0.6*scree));
        // old snow, in the high gullies only
        float sn = uQ.z*smoothstep(0.60, 0.76, vC.x + 0.30*(fi - 0.5) + 0.12*smoothstep(-1.2, 0.6, vC.z/uQ.w) + 0.18*(br - 0.5))*smoothstep(-1.7, -0.7, vC.z/uQ.w)*smoothstep(0.02, 0.10, vC.y); m = normalize(mix(m, n, sn*0.7)); c = mix(c, vec3(0.80, 0.84, 0.90), sn);
        float ao = mix(1.0, 0.50, vC.x*(1.0 - sn)*(1.0 - 0.5*scree))*(0.72 + 0.42*h), sh = shade(vP.xz); vec3 col = c*light(m, sh)*ao;
        // its foot goes down into the cloud
        col = haze(col, vP, uQ.y); float lv = top(vP.xz, 1.0), nn = texture2D(uN, vP.xy*0.045 + vec2(-uT*0.004, vP.z*0.03)).g; float k = smoothstep(1.9, -0.5, vP.y - lv - 2.4*(nn - 0.5)); col = mix(col, haze(mix(vec3(0.42, 0.51, 0.62), vec3(0.90, 0.87, 0.81), (0.35 + 0.55*nn)*(1.0 - 0.5*sh)), vP, 0.0062), k);
        gl_FragColor = vec4(col, 1.0);` + END + '}' });
    const me = new T.Mesh(geo, m); me.frustumCulled = false; me.name = 'ridge:' + q.name.replace(' ', '-'); me.renderOrder = q.name === 'spur' || / side/.test(q.name) ? 3 : 9 - RIDGES.indexOf(q); K.add(me, { receive: false }); yield; return { P: G.P, nu, nv };
  }
  // cloud that comes over a low place in a crest and pours down this side until the air has eaten it: the ridge's own points, lifted off it
  function pour(K, M, u0, u1, lift, name, air) {
    const T = K.T, P = [], V = [], I = [], a = Math.round(u0 * M.nu), b = Math.round(u1 * M.nu), rows = Math.round(M.nv * 0.8), st = Math.max(1, Math.round((b - a) / 110)), nc = Math.floor((b - a) / st); let r = 0;
    for (let j = -5; j <= rows; j += j < 0 ? 1 : 2) { for (let c = 0; c <= nc; c++) { const k = (Math.max(0, j) * (M.nu + 1) + a + c * st) * 3, w = c / nc, v = j / rows, up = lift * (0.5 + 0.5 * vn(w * 9, v * 5, 3)); P.push(M.P[k], M.P[k + 1] + up + (j < 0 ? -0.10 * j * j * lift : 0), M.P[k + 2] + (j < 0 ? j * 0.8 * lift : 0.4 * lift)); V.push(w, v); if (r && c) { const q = r * (nc + 1) + c; I.push(q - nc - 2, q - 1, q, q - nc - 2, q, q - nc - 1); } } r++; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new T.ShaderMaterial({ uniforms: U(K, { uK: { value: air } }), transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, vertexShader: 'varying vec3 vP; varying vec2 vU; void main() { vP = position; vU = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }',
      fragmentShader: BASE + `uniform float uK; varying vec3 vP; varying vec2 vU; void main() { float a = texture2D(uN, vec2(vU.x*1.1, vU.y*0.42 - uT*0.011)).r, b = texture2D(uN, vec2(vU.x*3.4 + 0.3*a, vU.y*1.1 - uT*0.030)).g, c = texture2D(uN, vec2(vU.x*0.6 - uT*0.003, 0.3)).a, n = a*0.55 + b*0.45, reach = 0.35 + 0.55*c, side = smoothstep(0.0, 0.22, vU.x)*smoothstep(1.0, 0.78, vU.x), al = side*smoothstep(0.30, 0.62, n + 0.34*(1.0 - smoothstep(0.0, reach, max(vU.y, 0.0))) - 0.10)*(1.0 - smoothstep(reach*0.5, reach, vU.y))*smoothstep(-1.0, -0.15, vU.y*12.0/1.0 + 0.0 + 0.4);
        gl_FragColor = vec4(haze(mix(vec3(0.50, 0.59, 0.70), vec3(0.98, 0.94, 0.87), smoothstep(0.35, 0.7, n)), vP, uK), 0.93*al);` + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 1; me.name = 'ridge:' + name; K.add(me, { receive: false });
  }

  // ------------------------------------------------------------------ rock close by: a raw material of its own light (the sun's side as on the ridges), leaved with the beds
  const TRI = `uniform sampler2D uA, uB;
      // the rock's picture laid on from three sides; its leaves run with the beds on the upright faces
      vec4 tri(sampler2D s, vec3 p, vec3 w, float k) { vec2 r = vec2(0.80, 0.60); mat2 M = mat2(r.x, -r.y, r.y, r.x); return texture2D(s, M*p.zy*k)*w.x + texture2D(s, M*p.xz*k)*w.y + texture2D(s, M*p.xy*k)*w.z; }`;
  function rockMat(K, A, B) {
    return new K.T.ShaderMaterial({ uniforms: U(K, { uA: { value: A }, uB: { value: B } }), fog: false, side: K.T.DoubleSide,
      vertexShader: 'varying vec3 vP, vN, vC; attribute vec3 color; void main() { vec4 p = vec4(position, 1.0); vec3 n = normal; vC = color;\n#ifdef USE_INSTANCING\n p = instanceMatrix*p; n = mat3(instanceMatrix)*n;\n#endif\n vP = p.xyz; vN = normalize(n); gl_Position = projectionMatrix*viewMatrix*p; }',
      fragmentShader: BASE + TRI + `varying vec3 vP, vN, vC;
      // vC: how bright, how open to the sky, 1 for hewn stone (no lichen crust on fresh breaks: less than 0.5)
      void main() { vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; float k = 1.75/${SPAN.toFixed(1)}; vec4 a = tri(uA, vP, w, k), b = tri(uB, vP, w, k), a2 = tri(uA, vP.yzx*0.37 + 3.3, w.yzx, k); vec3 tn = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-4, 0.0, 0.0)), bt = cross(n, tn); vec2 s = b.rg*2.0 - 1.0;
        float md = texture2D(uN, vP.xz*0.21 + vP.y*0.17).a, lo = texture2D(uN, vec2(vP.x + vP.z, vP.y)*0.55).g, bed = texture2D(uN, vec2(dot(vP, BED)*1.35 + 0.10*(md - 0.5), 0.13)).g, bd2 = texture2D(uN, vec2(dot(vP, BED)*4.1, 0.6 + 0.05*vP.x)).g; vec3 m = normalize(n + 0.95*(s.x*tn - s.y*bt) + BED*0.30*(bd2 - 0.5));
        vec3 c = mix(a.rgb, a2.rgb, 0.35)*mix(0.80, 1.24, smoothstep(0.3, 0.7, bed))*(0.72 + 0.62*md)*vC.r; float ao = b.b*vC.g; c = mix(c, c*vec3(1.22, 0.86, 0.60), 0.62*step(0.9, vC.b)*smoothstep(0.60, 0.78, texture2D(uN, vec2((vP.x + vP.z)*0.45, vP.y*0.10)).g + 0.16*(bed - 0.5)));
        // lichen: grey green, and the yellow kind that likes the sun
        float li = b.a*smoothstep(0.50, 0.72, md + 0.20*n.y + 0.10*dot(n, SUN))*step(0.5, vC.b); c = mix(c, mix(vec3(0.27, 0.29, 0.215), vec3(0.36, 0.265, 0.075), smoothstep(0.62, 0.70, lo + 0.25*(texture2D(uN, vP.xz*0.35 + 0.5).a - 0.5))), li*0.72);
        c *= light(m, 0.55*shade(vP.xz + 40.0))*mix(0.30, 1.0, ao); gl_FragColor = vec4(haze(c, vP, 0.0118), 1.0);` + END + '}' });
  }
  // plates of rock that stand out of the ground as the beds lie: o { at [x, y, z], n, len, high, thick, gap, seed, top(a, i) -> 0..1 }. S along them, B up in them, N through them
  const SS = nor(cross([0, 1, 0], BED)), BB = cross(BED, SS).map((x) => x * (cross(BED, SS)[1] < 0 ? -1 : 1));
  function* plates(G, o) {
    const R = rnd(o.seed * 97 + 5), f3 = reads(3), n1 = reader(), n2 = reader(); for (let i = 0; i < o.n; i++) { const th = o.thick * (0.35 + 1.1 * R()), d = (i - (o.n - 1) / 2) * o.gap + (R() - 0.5) * o.gap * 0.8, len = o.len * (0.65 + 0.5 * R()), mv = (R() - 0.5) * o.len * 0.6, hi = o.high * (0.28 + 0.8 * Math.pow(R(), 0.8)), O = add3(add3(o.at, [BED[0], 0, BED[2]], d), SS, mv), sd = o.seed * 13 + i * 7.7, st = Math.max(0.045, o.len / 52), na = Math.max(10, Math.round(len / st)), nb = Math.max(6, Math.round((hi + 0.5) / st / 1.2)), br = 0.10 + 0.12 * R(), tone = 1.10 + 0.35 * R(), pk = R() - 0.5;
      // its upper edge: broken in steps, higher in the middle
      const top = (a) => { const q = a / br + 0.6 * vn(a * 3, sd, 1), k = Math.floor(q), e = h1(k + sd), e2 = h1(Math.floor(a / (br * 0.36)) + sd * 1.3), u = a / len * 2; return Math.max(-0.45, hi * (1 - Math.pow(Math.abs(u - pk) / (1 + Math.abs(pk)), 1.35)) * (0.66 + 0.42 * e) * (o.top ? o.top(u, i) : 1) + 0.06 * o.high * (e2 - 0.5) + (q - k - 0.5) * 0.10 * (h1(k * 2.7 + sd) - 0.4) - 0.12 * Math.pow(Math.abs(u), 6)); };
      const face = (a, b, s) => { const c = 5.2; return s * th / 2 * (1.25 - 0.98 * Math.pow(clamp((b + 0.15) / (hi + 0.15)), 1.25)) + 0.11 * Math.min(1, o.high) * (f3(a * 1.4, b * 1.4 + sd, s) - 0.45) + 0.040 * (Math.floor(n1(a * c + 0.4 * b, b * c, sd + s * 3) * 4) / 4 - 0.4) + 0.012 * (n2(a * 17, b * 17, sd) - 0.5); };
      const TP = []; for (let q = 0; q <= na; q++) TP.push(top((q / na - 0.5) * len));
      for (const s of [1, -1]) { const g0 = G.P.length / 3; for (let j = 0; j <= nb + 2; j++) for (let q = 0; q <= na; q++) { const a = (q / na - 0.5) * len, tp = TP[q], v = Math.min(1, j / nb), b = -0.5 + (tp + 0.5) * v, rim = j > nb ? (j === nb + 1 ? 0.55 : 0) : 1; const off = face(a, b, s) * rim * (j === nb ? 0.86 : 1) + -s * th * 0.42 * sm(0.22, 0.0, Math.min(q, na - q) / na), p = add3(add3(add3(O, SS, a), BB, b + (j > nb ? 0.012 : 0)), BED, off), y = p[1] - o.at[1]; G.pt(p, [0, 1, 0], [0, 0], [tone, 0.35 + 0.65 * sm(-0.05, 0.35 * o.high + 0.1, y), 1]); if (j && q) { const k = g0 + j * (na + 1) + q, L = [k - na - 2, k - 1, k, k - na - 1]; if (s > 0) G.I.push(L[0], L[2], L[1], L[0], L[3], L[2]); else G.I.push(L[0], L[1], L[2], L[0], L[2], L[3]); } } }
      yield; }
  }
  // a stone broken on all sides: a ball cut by planes. o { flat: the height its top is cut at (parts of r), open }
  function stone(G, c, r, seed, div, o) {
    o = o || {}; const R = rnd(seed * 71 + 3), f4 = reads(4), n1 = reader(), C = [], q = 8 + (R() * 4 | 0); for (let i = 0; i < q; i++) { const y = 1 - 2 * (i + 0.5) / q, a = i * 2.39996 + R() * 0.9, h = Math.sqrt(1 - y * y); C.push([...nor([Math.cos(a) * h + (R() - 0.5) * 0.5, y + (R() - 0.5) * 0.5, Math.sin(a) * h + (R() - 0.5) * 0.5]), 0.52 + 0.46 * R()]); } C.push([...BED, 0.55 + 0.2 * R()]); if (o.flat) C.push([0, 1, 0, o.flat]); const sq = [0.9 + 0.35 * R(), 0.62 + 0.3 * R(), 0.8 + 0.35 * R()], sm0 = [1, 1.02], nu = div * 2, tone = 1.10 + 0.35 * R(), g0 = G.P.length / 3; void sm0;
    for (let j = 0; j <= div; j++) for (let i = 0; i <= nu; i++) { const v = j / div * PI, u = (i % nu) / nu * 2 * PI, d = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; let m = 1.25; for (const k of C) { const e = d[0] * k[0] + d[1] * k[1] + d[2] * k[2]; if (e > 0.05) m = Math.min(m, k[3] / e); } m *= 1 + 0.07 * (f4(d[0] * 3.4 + seed, d[1] * 3.4, d[2] * 3.4) - 0.47) + (div > 20 ? 0.035 * (n1(d[0] * 9 + seed, d[1] * 9, d[2] * 9) - 0.5) : 0); const p = [c[0] + d[0] * m * r * sq[0], c[1] + d[1] * m * r * (o.flat ? 1 : sq[1]), c[2] + d[2] * m * r * sq[2]]; G.pt(p, [0, 1, 0], [0, 0], [tone, o.loose ? 1 : 0.45 + 0.55 * sm(-0.7, 0.5, d[1]), o.fresh ? 0 : 1]); if (i && j) { const k = g0 + j * (nu + 1) + i; G.I.push(k - nu - 2, k, k - 1, k - nu - 2, k - nu - 1, k); } }
  }

  // ------------------------------------------------------------------ the saddle's ground: beds cut off level, their edges running over it; frost-broken stones; thin soil where the grass is
  const BX = nor([BED[0], 0, BED[2]]);
  const turf = (x, z) => { let a = 0, m = 0.5, X = x * 0.62 + 9, Y = 2, Z = z * 0.62; for (let i = 0; i < 4; i++) { a += m * vn(X, Y, Z); X *= 2.03; Y *= 2.03; Z *= 2.03; m *= 0.5; if (a + 2 * m + 0.16 < 0.43) return 0; } const b = vn(x * 1.7, 4, z * 1.7), q = (x * BX[0] + z * BX[2]) * 1.15 + 0.8 * vn(x * 0.5, 7, z * 0.5), l = q - Math.floor(q); return sm(0.43, 0.60, a + 0.22 * (b - 0.5) + 0.10 * (0.5 - Math.abs(l - 0.3))) * sm(-0.05, 0.3, z - edge(x)) * (1 - 0.62 * sm(-0.9, 0.1, z) * sm(12, 9, Math.abs(x - 1))); };
  const scar = (x, z) => { let s = 0; for (const t of THROWN) { const d = Math.hypot(x - t[0], (z - t[1]) * 1.1) / t[2]; if (d > 3.5) continue; s = Math.max(s, sm(3.0, 1.1, d + 0.9 * (vn(x * 5, t[3], z * 5) - 0.5))); } return s; };
  function* saddle(K, tx) {
    const T = K.T, nx = 190, nz = 130, g = new T.PlaneGeometry(1, 1, nx, nz), P = g.attributes.position, C = new Float32Array(P.count * 3); let t0 = performance.now();
    for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = 0.5 - P.getY(i), x = 2 + 30 * u * (0.38 + 0.62 * u * u), e = edge(x), z = v < 0.16 ? mix(e - 1.5, e + 0.02, Math.pow(v / 0.16, 0.7)) : v < 0.62 ? mix(e + 0.02, -0.6, (v - 0.16) / 0.46) : -0.6 + 17 * Math.pow((v - 0.62) / 0.38, 1.6), d = z - e; P.setXYZ(i, x, ground(x, z) + (Math.abs(d) < 0.25 && d <= 0.02 ? 0.05 * (vn(x * 9, 1, z * 9) - 0.5) : 0), z); C[i * 3] = turf(x, z); C[i * 3 + 1] = scar(x, z); C[i * 3 + 2] = sm(0.02, -0.12, d); if ((i & 63) === 63 && performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    g.setAttribute('color', new T.BufferAttribute(C, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); yield;
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, fog: false }); Object.assign(m, { ridgeA: tx[0], ridgeB: tx[1], ridgeC: tx[2], ridgeD: tx[3] });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U(K, { uA: { value: tx[0] }, uB: { value: tx[1] }, uC: { value: tx[2] }, uD: { value: tx[3] } })); s.vertexShader = 'attribute vec3 color; varying vec3 vW, vNw, vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vNw = normal; vG = color;');
      s.fragmentShader = 'varying vec3 vW, vNw, vG;\n' + BASE + `uniform sampler2D uA, uB, uC, uD; vec3 gN; float gR, gSp;\n` + s.fragmentShader.replace('#include <map_fragment>', `{
        vec2 p = vW.xz; vec3 n = normalize(vNw); float big = texture2D(uN, p*0.043 + 0.4).r, md = texture2D(uN, p*0.16 + 0.1).a, fi = texture2D(uN, p*1.3).g, gr = texture2D(uN, p*6.1).g;
        const vec2 X = vec2(${BX[0].toFixed(4)}, ${BX[2].toFixed(4)}), S = vec2(${(-BX[2]).toFixed(4)}, ${BX[0].toFixed(4)}); vec2 q = vec2(dot(p, S), dot(p, X)); mat2 M = mat2(S.x, X.x, S.y, X.y);
        // the beds: each cut a little higher or lower than the next, a broken step between two, some soft and worn down
        float bw = q.y*1.55 + 0.75*(md - 0.5) + 0.10*(fi - 0.5) + 0.5*(big - 0.5), bi = floor(bw), bf = bw - bi, hb = h1(bi*1.31 + 3.0), hn = h1(bi*1.31 + 4.31), stp = (hn - hb)*exp(-sq(min(bf, 1.0 - bf)/0.05)), line = smoothstep(0.050, 0.0, min(bf, 1.0 - bf) + 0.05*(gr - 0.5))*smoothstep(0.30, 0.55, fi + 0.35*hb);
        // two layings of each picture, one or the other by patches
        float pick = smoothstep(0.45, 0.55, texture2D(uN, p*0.11 + 0.6).a + 0.3*(fi - 0.5)); vec2 u1 = q/${SPAN.toFixed(1)}, u2 = vec2(-q.x, -q.y)/${(SPAN * 1.31).toFixed(2)} + 0.37, v1 = p/1.75, v2 = mat2(-0.42, 0.91, -0.91, -0.42)*p/2.3 + 0.3;
        vec4 ra = mix(texture2D(uA, u1), texture2D(uA, u2), pick), rb1 = texture2D(uB, u1), rb2 = texture2D(uB, u2), ca = mix(texture2D(uC, v1), texture2D(uC, v2), pick), cb1 = texture2D(uD, v1), cb2 = texture2D(uD, v2);
        vec2 rs = mix(rb1.rg*2.0 - 1.0, 1.0 - rb2.rg*2.0, pick); rs = rs.x*S + rs.y*X; vec2 c2 = cb2.rg*2.0 - 1.0; c2 = vec2(-0.42*c2.x + 0.91*c2.y, -0.91*c2.x - 0.42*c2.y); vec2 cs = mix(cb1.rg*2.0 - 1.0, c2, pick); float rao = mix(rb1.b, rb2.b, pick), cao = mix(cb1.b, cb2.b, pick), li = mix(rb1.a, rb2.a, pick);
        vec3 rock = ra.rgb*(0.70 + 0.55*hb)*(0.72 + 0.55*md)*mix(1.0, 0.42, line); rock = mix(rock, rock*vec3(1.18, 0.92, 0.72), 0.45*smoothstep(0.60, 0.74, hb + 0.4*(md - 0.5))); rock = mix(rock, mix(vec3(0.24, 0.255, 0.19), vec3(0.36, 0.25, 0.06), smoothstep(0.56, 0.66, texture2D(uN, p*0.37 + 0.2).g)), 0.85*li*smoothstep(0.44, 0.62, md + 0.2*(big - 0.5)));
        vec3 chip = mix(ca.rgb, vec3(0.165, 0.150, 0.130)*(0.5 + 0.9*ca.a), 0.38)*(0.72 + 0.50*md), soil = mix(vec3(0.052, 0.040, 0.026), vec3(0.118, 0.092, 0.036), smoothstep(0.35, 0.70, texture2D(uN, p*vec2(5.0, 9.0)).g*0.6 + gr*0.4))*(0.5 + 1.0*gr);
        // where the stones lie: in what is worn down, along the steps, about the scars
        float sc = dt(max(smoothstep(0.42, 0.62, 0.55*(1.0 - hb) + 0.62*md + 0.30*(1.0 - ra.a) - 0.02), vG.g)), up = smoothstep(0.0, 0.22, sc*1.25 + 0.55*(ca.a - 0.5) - 0.48*ra.a - 0.02), tf = smoothstep(0.0, 0.34, vG.r*1.05 + 0.75*(fi - 0.5) + 0.35*(gr - 0.5) - 0.62*mix(ra.a, ca.a, up) + 0.02)*(1.0 - vG.g);
        up *= 1.0 - vG.b; tf *= 1.0 - vG.b; vec3 c = mix(rock, chip, up); vec2 k = mix(rs*0.95 + X*stp*1.1, cs*1.0, up); float ao = mix(rao, cao, up); c = mix(c, soil, tf*0.92); k *= 1.0 - 0.7*tf; ao = mix(ao, 1.0, tf*0.7);
        // the scars: rock crushed pale
        c = mix(c, vec3(0.235, 0.218, 0.190)*(0.50 + 0.8*gr)*(0.6 + 0.7*ca.a), 0.55*vG.g*smoothstep(0.25, 0.6, vG.g + 0.5*(fi - 0.5)));
        n = normalize(vec3(n.x + k.x, n.y, n.z + k.y)); float sun = dot(n, SUN), sh = shade(p + 40.0); c *= mix(0.42, 1.0, ao)*(0.62 + 0.80*dt(sun)*(1.0 - 0.5*sh)*1.15)*mix(vec3(1.0), vec3(1.08, 1.0, 0.90), dt(sun)); diffuseColor.rgb = c*0.88; gN = n; gR = 0.95; }`)
        .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN, 0.0)).xyz);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.5; material.specularF90 *= 0.4;').replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vW, 0.0118);\n#include <tonemapping_fragment>'); };
    m.customProgramCacheKey = () => 'afkRidgeSaddle'; const me = new T.Mesh(g, m); me.name = 'ridge:saddle'; K.add(me, { receive: true }); yield;
  }

  // ------------------------------------------------------------------ what stands and lies on it
  function* outcrops(K, m) {
    let G = Geo(); G.smooth = true; const lay = () => { const me = G.mesh(K.T, m, 'ridge:rocks'); me.frustumCulled = false; K.add(me, { cast: true, receive: false }); G = Geo(); G.smooth = true; };   // (in four pieces: one alone held the page 60 ms)
    // the saddle's ends, rising to the next teeth; low ones along the edge, none where the big ones stand and walk
    const L = [
      { at: [6.35, -0.15, -4.15], n: 6, len: 1.9, high: 1.75, thick: 0.26, gap: 0.27, seed: 3 }, { at: [4.35, -0.12, -3.55], n: 3, len: 0.9, high: 0.62, thick: 0.15, gap: 0.19, seed: 6 }, { at: [7.5, -0.1, -3.3], n: 3, len: 1.1, high: 0.6, thick: 0.2, gap: 0.24, seed: 8 },
      { at: [11.6, -0.3, -4.9], n: 6, len: 3.0, high: 2.7, thick: 0.40, gap: 0.42, seed: 12 }, { at: [15.4, -0.3, -4.0], n: 6, len: 3.6, high: 3.6, thick: 0.5, gap: 0.5, seed: 17 }, { at: [20.5, -0.4, -4.5], n: 6, len: 4.6, high: 5.0, thick: 0.7, gap: 0.65, seed: 19 },
      { at: [-4.9, -0.2, -4.0], n: 5, len: 1.9, high: 1.35, thick: 0.25, gap: 0.27, seed: 23 }, { at: [-8.2, -0.3, -4.6], n: 6, len: 3.0, high: 2.5, thick: 0.40, gap: 0.42, seed: 27 }, { at: [-12.5, -0.3, -4.6], n: 6, len: 3.8, high: 3.8, thick: 0.55, gap: 0.55, seed: 28 }, { at: [-18, -0.4, -4], n: 6, len: 4.8, high: 5.2, thick: 0.7, gap: 0.65, seed: 30 },
      { at: [-1.35, -0.12, -2.95], n: 2, len: 0.7, high: 0.30, thick: 0.12, gap: 0.16, seed: 33 }, { at: [0.95, -0.12, -2.85], n: 2, len: 0.6, high: 0.22, thick: 0.10, gap: 0.14, seed: 35 }, { at: [2.95, -0.12, -2.95], n: 3, len: 0.7, high: 0.34, thick: 0.13, gap: 0.17, seed: 39 }, { at: [-2.9, -0.12, -3.05], n: 3, len: 0.9, high: 0.5, thick: 0.16, gap: 0.2, seed: 44 }];
    for (let i = 0; i < L.length; i++) { yield* plates(G, L[i]); if (G.P.length > 60000) { lay(); yield; } }
    stone(G, [NEST[0], NEST[1] - 0.50, NEST[2]], 0.72, 14, 40, { flat: 0.62 }); yield; stone(G, [NEST[0] - 0.75, 0.02, NEST[2] + 0.35], 0.34, 5, 26); stone(G, [NEST[0] + 0.55, 0.02, NEST[2] + 0.62], 0.27, 7, 24); yield;
    for (const [x, z, r, s] of THROWN) { stone(G, [x, r * 0.36, z], r, s, 34, { fresh: s % 2 }); yield; }
    lay(); yield;
    // the scree: three stones, many times
    const T = K.T, R = rnd(57), one = [1, 2, 3].map((s) => { const g = Geo(); g.smooth = true; stone(g, [0, 0, 0], 1, 60 + s, 6, { loose: true, fresh: true }); return g.mesh(T, m, '').geometry; }), at = [[], [], []], M = new T.Matrix4(), E = new T.Euler(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), feet = [...L.map((o) => [o.at[0], o.at[2] + 0.35, o.len * 0.55]), ...THROWN.map((t) => [t[0], t[1], t[2] * 2.2])];
    for (let i = 0; i < K.n(1700); i++) { let x, z, r; if (R() < 0.72) { const f = feet[(R() * feet.length) | 0], a = R() * 6.28, d = f[2] * (0.35 + 0.9 * R()); x = f[0] + Math.cos(a) * d; z = f[1] + Math.sin(a) * d * 0.75; r = 0.018 + 0.075 * Math.pow(R(), 3.5) * (f[2] > 1.4 ? 2 : 1); } else { x = -9 + 24 * R(); z = -3 + 9 * R(); r = 0.012 + 0.03 * Math.pow(R(), 3); } if (z < edge(x) + 0.05 || x > -2.2 && x < 10 && z > -1.5 && z < 2.1) continue; E.set(R() * 6, R() * 6, R() * 6); at[i % 3].push(M.compose(V.set(x, ground(x, z) + r * 0.22, z), Q.setFromEuler(E), S.set(r, r * 0.7, r)).clone()); if (i % 200 === 199) yield; }
    at.forEach((l, i) => { const me = new T.InstancedMesh(one[i], m, l.length); l.forEach((e, k) => me.setMatrixAt(k, e)); me.frustumCulled = false; me.name = 'ridge:scree'; K.add(me, { cast: true, receive: false }); }); yield;
    // a few pebbles that come down the nest's rock now and then (they lie still under the ground between)
    const pb = new T.InstancedMesh(one[1], m, 7); pb.frustumCulled = false; pb.name = 'ridge:pebbles'; K.add(pb, { cast: false, receive: false });
    K.anim(() => { const t = CLOCK.value; for (let i = 0; i < 7; i++) { const p = fallen(t, i); E.set(p[3] * 9, p[3] * 5, i); M.compose(V.set(p[0], p[1], p[2]), Q.setFromEuler(E), S.setScalar(p[1] < -3 ? 0.0001 : 0.018 + 0.012 * h1(i * 3.3))); pb.setMatrixAt(i, M); } pb.instanceMatrix.needsUpdate = true; }); yield;
  }
  // where pebble i is: every 11 s a run of them (not always), each hopping down the rock's face from the plates to the ground
  function fallen(t, i) { const k = Math.floor(t / 11), u = t - k * 11 - 1 - 3 * h1(k + 0.2) - 0.22 * i * (0.5 + h1(k * 7 + i)); if (u < 0 || u > 2.6 || h1(k + 0.6) < 0.3) return [0, -9, 0, 0]; const b = h1(k * 3 + i), s = Math.min(1, u / 1.5), hop = Math.abs(Math.sin(u * (6.5 + 2 * b))) * 0.09 * (1 - 0.6 * s), y0 = 1.05 + 0.25 * b; return [6.25 + 0.5 * b - 0.3 * s + 0.16 * (h1(i + k) - 0.5), Math.max(0.012, y0 * (1 - s * s)) + (s < 1 ? hop : 0.05 * Math.exp(-(u - 1.5) * 5) * Math.abs(Math.sin(u * 14))), -3.62 + 0.95 * s + 0.35 * Math.min(1, Math.max(0, u - 1.5)) * b, u]; }

  // the wyvern's nest: broken branches woven in a ring, down and grass in it, a whole egg and two shells, the bones of what was brought up here
  function* nest(K) {
    const T = K.T, G = Geo(), R = rnd(71), [X, Y, Z] = NEST, wood = () => { const j = 0.7 + 0.6 * R(), g = R(); return (p) => { const k = j * (0.6 + 0.8 * fb(p[0] * 14, p[1] * 14, p[2] * 14, 2)); return [mix(0.17, 0.215, g) * k, mix(0.130, 0.195, g) * k, mix(0.085, 0.165, g) * k]; }; };
    for (let i = 0; i < 150; i++) { const a = R() * 6.28, lay = R(), r = 0.42 + 0.13 * (R() - 0.5) + 0.08 * lay, l = 0.30 + 0.42 * R(), w = 0.007 + 0.013 * R() * R(), out = (R() - 0.5) * 0.9, c = [X + Math.cos(a) * r, Y + 0.02 + 0.25 * lay, Z + Math.sin(a) * r * 0.9], d = nor([-Math.sin(a) + Math.cos(a) * out, (R() - 0.4) * 0.55, Math.cos(a) + Math.sin(a) * out]), P = []; for (let j = 0; j <= 5; j++) { const t = j / 5 - 0.5, p = add3(c, d, l * t), b = 0.16 * t * t; P.push([p[0] - Math.cos(a) * b + (R() - 0.5) * 0.02, p[1] + (R() - 0.5) * 0.02, p[2] - Math.sin(a) * b + (R() - 0.5) * 0.02]); } spar(G, P, (t) => w * (1.15 - 0.75 * t), 6, wood(), 0.4);
      if (R() < 0.5) { const e = P[3], dd = nor(add3(d, [R() - 0.5, R() * 0.8, R() - 0.5], 1.2)); spar(G, [e, add3(e, dd, 0.07), add3(e, dd, 0.15)], (t) => w * 0.55 * (1 - 0.7 * t), 5, wood(), 0.3); } if (i % 25 === 24) yield; }
    const bone = () => { const j = 0.8 + 0.4 * R(); return (p) => { const k = j * (0.55 + 0.75 * fb(p[0] * 20, p[1] * 20, p[2] * 20, 3)); return [0.52 * k, 0.475 * k, 0.375 * k]; }; };
    const long = (p, d, l, r) => { const c = bone(); spar(G, [0, 0.06, 0.12, 0.25, 0.5, 0.75, 0.88, 0.94, 1].map((t) => add3(p, d, l * t)), (t) => r * (1 + 1.1 * Math.pow(Math.abs(2 * t - 1), 7)), 8, c, 0.25); };
    const ribs = (x, z, a, n, h, k) => { const y = ground(x, z), c = bone(), d = [Math.cos(a), 0, Math.sin(a)], s = [-d[2], 0, d[0]], B = []; for (let i = 0; i <= 14; i++) B.push(add3([x, y + 0.03 + h * 0.10 * Math.sin(i / 14 * PI), z], d, (i / 14 - 0.5) * k)); spar(G, B, (t) => 0.022 * (1 + 0.35 * Math.cos(t * 88)) * (1 - 0.3 * t), 7, c, 0.3); for (let i = 0; i < n; i++) for (const q of [1, -1]) { if (R() < 0.18) continue; const e = add3([x, y + 0.03, z], d, ((i + 0.5) / n - 0.5) * k * 0.72), hh = h * (0.7 + 0.3 * Math.sin((i + 0.5) / n * PI)) * (R() < 0.3 ? 0.55 : 1), P = []; for (let j = 0; j <= 7; j++) { const t = j / 7 * 2.35; P.push(add3(add3(e, s, q * hh * 0.62 * Math.sin(t)), [0.12 * t * 0.2, 1, 0], hh * 0.5 * (1 - Math.cos(t)))); } spar(G, P.slice(0, hh < h * 0.6 ? 5 : 8), (t) => 0.0125 * (1 - 0.55 * t), 6, c, 0.2); } };
    ribs(6.55, -2.15, 0.35, 6, 0.40, 0.95); yield; for (let i = 0; i < 26; i++) { const near = i < 15, a = R() * 6.28, x = near ? 6.0 + 1.6 * (R() - 0.5) : i < 21 ? -3.4 + 1.2 * (R() - 0.5) : 4.2 + 1.2 * (R() - 0.5), z = near ? -2.35 + 0.7 * (R() - 0.5) : -2.35 + 0.5 * (R() - 0.5); long([x, ground(x, z) + 0.016, z], nor([Math.cos(a), 0.05 * R(), Math.sin(a)]), 0.12 + 0.2 * R(), 0.011 + 0.008 * R()); } for (let i = 0; i < 9; i++) { const a = R() * 6.28; long([X + 0.34 * Math.cos(a), Y + 0.24 + 0.05 * R(), Z + 0.32 * Math.sin(a)], nor([R() - 0.5, 0.45 * R(), R() - 0.2]), 0.16 + 0.16 * R(), 0.011 + 0.005 * R()); } yield;
    // the eggs: one whole; two hatched, their upper edge torn (a cup)
    const egg = (c, r, tilt, open, sd) => { const g0 = G.P.length / 3, nu = 30, nv = 22, ct = Math.cos(tilt), st = Math.sin(tilt); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i % nu) / nu * 2 * PI, cut = open ? open + 0.24 * (Math.abs(((u * 1.6 + sd) % 0.7) - 0.35) - 0.17) + 0.1 * Math.sin(u + sd) : PI, v = PI - (1 - j / nv) * 0 - j / nv * (open ? cut : PI), y = Math.cos(v), h = Math.sin(v) * (1 - 0.13 * y), p = [h * Math.cos(u) * r, y * r * 1.32, h * Math.sin(u) * r], q = [p[0] * ct - p[1] * st, p[0] * st + p[1] * ct, p[2]], sp = sm(0.52, 0.64, fb(p[0] / r * 3 + sd, p[1] / r * 3, p[2] / r * 3, 4)), k = 0.85 + 0.3 * vn(u * 6, j, sd); G.pt(add3(c, q, 1), nor([q[0], q[1], q[2]]), [0, 0], [mix(0.46, 0.18, sp) * k, mix(0.44, 0.17, sp) * k, mix(0.36, 0.13, sp) * k]); if (i && j) { const a = g0 + j * (nu + 1) + i; G.I.push(a - nu - 2, a - 1, a, a - nu - 2, a, a - nu - 1); } } };
    egg([X - 0.12, Y + 0.25, Z + 0.10], 0.118, 0.35, 0, 1); egg([X + 0.15, Y + 0.20, Z + 0.16], 0.112, -0.5, 1.85, 4); egg([X + 0.02, Y + 0.19, Z - 0.14], 0.112, 0.2, 1.5, 7); egg([4.62, ground(4.62, -2.5) + 0.045, -2.5], 0.105, 1.2, 1.35, 9); yield;
    const m = new T.ShaderMaterial({ uniforms: U(K), fog: false, side: T.DoubleSide, vertexShader: VERT, fragmentShader: BASE + 'varying vec3 vP, vN, vC; varying vec2 vU; void main() { vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float a = texture2D(uN, vU*vec2(0.5, 0.35)).g, b = texture2D(uN, (vP.xy + vP.z)*2.7).g; n = normalize(n + 0.35*vec3(a - 0.5, b - 0.5, a - b)); vec3 c = vC*(0.45 + 0.7*a + 0.4*b)*light(n, 0.55*shade(vP.xz + 40.0))*(gl_FrontFacing ? 1.0 : 0.45)*(' + `length((vP.xz - vec2(${X.toFixed(2)}, ${Z.toFixed(2)}))) < 0.7 ? smoothstep(${(Y - 0.12).toFixed(2)}, ${(Y + 0.30).toFixed(2)}, vP.y)*0.8 + 0.2 : 1.0` + '); gl_FragColor = vec4(haze(c, vP, 0.0118), 1.0);' + END + '}' });
    const me = wind(G).mesh(T, m, 'ridge:nest'); me.frustumCulled = false; K.add(me, { cast: true, receive: false }); yield;
  }

  // ------------------------------------------------------------------ the trolls' bridge, over the gap between two rocks: rough blocks without mortar, one arch whole, the other fallen
  function* bridge(K, m) {
    const G = Geo(), R = rnd(19), z0 = -12.05, DY = 0.12, W = 0.62;
    // a block: corners knocked about, edges broken
    const block = (c, u, h, l, t, d, j) => { const v = [-u[1], u[0]], q = 0.025, tone = (0.75 + 0.5 * R()) * (j || 1), k = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const s of [1, -1]) k.push([c[0] + u[0] * a * l / 2 + v[0] * b * h / 2 + (R() - 0.5) * q * 2, c[1] + u[1] * a * l / 2 + v[1] * b * h / 2 + (R() - 0.5) * q * 2, z0 + s * (d + (R() - 0.5) * 0.09)]); const f = (a, b, c2, d2, n) => { const i = [a, b, c2, d2].map((e) => G.pt(k[e], n, [0, 0], [tone * 1.25, 0.92, 0.6]))[0]; G.I.push(i, i + 1, i + 2, i, i + 2, i + 3); }; f(0, 2, 4, 6, [0, 0, 1]); f(1, 3, 5, 7, [0, 0, -1]); f(0, 2, 3, 1, [-v[0], -v[1], 0]); f(6, 4, 5, 7, [v[0], v[1], 0]); f(0, 6, 7, 1, [-u[0], -u[1], 0]); f(2, 4, 5, 3, [u[0], u[1], 0]); void t; };
    // the arches: [middle, half the span, how much of it stands (angles from the left, 0 .. PI)]
    const AR = [[3.65, 1.18, [[0, 0.62], [2.66, PI]]], [6.75, 1.32, [[0, PI]]]], SP = -1.55, base = (x) => AR.find((a) => Math.abs(x - a[0]) < a[1] + 0.02);
    for (const [cx, r, L] of AR) { const n = Math.round(PI * r / 0.20); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * PI; if (!L.some(([p, q]) => a >= p && a <= q)) continue; const u = [Math.sin(a), Math.cos(a)], rr = r + 0.14, c = [cx - Math.cos(a) * rr, SP + Math.sin(a) * rr]; block(c, u, 0.30 + 0.05 * R(), 0.195, 0, W, 1.1); } }
    // the courses over and beside them, up to the way; the piers go down out of sight
    for (let y = -8, row = 0; y < DY - 0.05; row++) { const h = 0.20 + 0.06 * h1(row + 0.3); for (let x = 1.2 + 0.2 * h1(row); x < 9.6;) { const l = 0.24 + 0.30 * R(), c = x + l / 2, cy = y + h / 2; x += l; const a = base(c), pier = !a; if (a) { const d = Math.hypot(c - a[0], cy - SP); if (cy < SP || d < a[1] + 0.30) continue; const ang = Math.atan2(cy - SP, -(c - a[0])), stand = a[2].some(([p, q]) => ang > p - 0.12 && ang < q + 0.06); if (!stand || a[2].length > 1 && R() < 0.25) continue; } else if (y < -3.4 && R() < 0) continue; if (pier && y > SP + 0.7 && Math.abs(c - 2.47) < 0.2 && R() < 0.3) continue; block([c, cy], [1, (R() - 0.5) * 0.03], h - 0.012, l - 0.012, 0, W * (pier && y < SP - 0.4 ? 1.06 : 0.97), 0.95); } y += h; if (row % 6 === 5) yield; }
    // the way over it, and what is left of its walls
    for (let x = 1.0; x < 11;) { const l = 0.34 + 0.24 * R(), c = x + l / 2, hole = c > 2.75 && c < 4.75 + 0.1 * R(); x += l; if (hole) continue; block([c, DY], [1, (R() - 0.5) * 0.04], 0.12, l - 0.015, 0, W + 0.10, 1.25); if (Math.abs(c - 3.7) > 1.15 && (c < 2.2 || c > 7.4) && R() > 0.25) { const h = R() < 0.25 ? 0.30 : 0.17; const w0 = z0; void w0; block([c, DY + 0.06 + h / 2], [1, (R() - 0.5) * 0.06], h, l * 0.86, 0, W + 0.08, 1.05); } } yield;
    // two standing stones at its end, a skull's worth of warning: the toll the trolls take
    for (const [x, h] of [[9.15, 0.8]]) block([x, DY + h / 2], [1, 0.05], h, 0.24, 0, 0.16, 1.1);
    const me = wind(G).mesh(K.T, m, 'ridge:bridge'); me.frustumCulled = false; K.add(me, { cast: false, receive: false }); yield;
  }

  // ------------------------------------------------------------------ wyverns, far off, circling where the air rises. list: [[x, y, z, how wide, wing] ...]
  function wyverns(K, list) {
    const T = K.T, P = [], A = [], B = [], I = []; // (a body with a long tail; each wing in two joints, its back edge scalloped)
    const V = [[0, -0.42, 0], [0.05, -0.10, 0], [-0.05, -0.10, 0], [0.035, 0.22, 0], [-0.035, 0.22, 0], [0, 0.85, 0], [0.09, 0.98, 0]], WG = [[0.04, -0.12, 0], [0.48, -0.30, 1], [1.0, 0.02, 2], [0.72, 0.10, 1.5], [0.50, 0.24, 1], [0.27, 0.17, 0.6], [0.035, 0.24, 0]];
    list.forEach((g, n) => { const put = (L, s) => { const o = P.length / 3; for (const [x, z, w] of L) { P.push(x * s * g[4], w, z * g[4]); A.push(g[0], g[1], g[2], g[3]); B.push(n * 1.7 + 0.4, 0.85 + 0.1 * (n % 4)); } return o; }; let o = put(V, 1); for (const t of [[0, 1, 2], [2, 1, 3], [2, 3, 4], [4, 3, 5], [3, 6, 5]]) I.push(...t.map((i) => i + o)); for (const s of [1, -1]) { o = put(WG, s); for (const t of [[0, 1, 5], [0, 5, 6], [1, 4, 5], [1, 3, 4], [1, 2, 3]]) I.push(...t.map((i) => i + o)); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new T.Float32BufferAttribute(A, 4)); g.setAttribute('aB', new T.Float32BufferAttribute(B, 2)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: U(K), side: T.DoubleSide, fog: false, vertexShader: BASE + `attribute vec4 aA; attribute vec2 aB; varying vec3 vP; void main() { float a = uT*0.20*aB.y + aB.x*2.1, glide = smoothstep(-0.35, 0.3, sin(uT*0.31 + aB.x*3.0)), f = sin(uT*4.2*aB.y + aB.x*5.0)*mix(1.0, 0.06, glide), f2 = sin(uT*4.2*aB.y + aB.x*5.0 - 0.9)*mix(1.0, 0.08, glide); vec3 p = position; float w = p.y, l = abs(p.x), S = aA.w; p.y = l*(0.42*f + 0.16) + max(0.0, w - 1.0)*0.5*l*(0.6*f2 - 0.25);
        vec2 h = normalize(vec2(-sin(a), 0.5*cos(a))); p.y += p.x*0.42; vec3 q = vec3(h.x*-p.z + h.y*p.x, p.y, h.y*-p.z - h.x*p.x); vP = aA.xyz + vec3(cos(a)*S, 0.10*S*sin(uT*0.23 + aB.x), 0.5*sin(a)*S) + q; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }`, fragmentShader: BASE + 'varying vec3 vP; void main() { gl_FragColor = vec4(haze(vec3(0.085, 0.082, 0.075), vP, 0.0105), 1.0);' + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.name = 'ridge:wyverns'; K.add(me, { receive: false });
  }

  // the thin yellow grass (DC3D's blades, that lean and sway in the wind): on the soil only, short and sparse where the fight goes
  function* grass(K) {
    const R = rnd(91), want = Math.round(21000 * K.q.grass), A = new Float32Array(want * 4), B = new Float32Array(want * 4); let n = 0, t0 = performance.now();
    for (let e = 0; n < want && e < want * 7; e++) { const x = -11 + 28 * R(), z = R() < 0.72 ? -3.6 + 4.2 * R() : 0.6 + 8 * R(); if (z < edge(x) + 0.05) continue; const lane = x > -2 && x < 7.5 && z > -1.3, t = turf(x, z); if (t < 0.3) continue; const r = R(), k = t * (0.12 + 0.88 * sm(0.42, 0.72, vn(x * 4.5, 8, z * 4.5))); if (r > k * (lane ? 0.35 : 1) || r > k * (1 - scar(x, z)) * (lane ? 0.35 : 1)) continue; const c = vn(x * 4.5, 8, z * 4.5);
      A.set([x, ground(x, z) - 0.004, z, R()], n * 4); B.set([lane ? 0.03 + 0.05 * R() : 0.06 + 0.15 * R() * (0.4 + 0.6 * c), 0.0022 + 0.0024 * R(), R() * 6.283, (0.4 + 0.5 * R()) * 0.75], n * 4); n++; if ((e & 31) === 0 && performance.now() - t0 > 3) { yield; t0 = performance.now(); } } yield;
    const m = K.S.grass(A.slice(0, n * 4), B.slice(0, n * 4), { tint: [3.6, 1.15, 1.2], sun: SUN, sunCol: [1, 0.9, 0.6] }); m.name = 'ridge:grass'; K.add(m, { cast: false, receive: true }); yield;
  }

  SC.REGIONS.afk_wyrmspine = {
    name: 'Wyrmspine Heights', look: { fog: 0x8fa3b2, near: 14, far: 240 },
    build: function* (K) {
      yield* CO.pictures(K, true); const more = ahead(K), tx = [1, 0, 1, 0].map((c) => { const t = texOf(K.T, null, 1, !!c, 8); t.version = 0; return t; });   // (empty until their pictures are there: the materials ask for them only when they are drawn)
     
      sky(K); yield; cloud(K); yield; const H = {}; for (const q of RIDGES) H[q.name] = yield* ridge(K, q, tx); pour(K, H.far, 0.42, 0.60, 1.0, 'pour', 0.0088); yield; pour(K, H.spine, 0.30, 0.47, 0.5, 'pour2', 0.0084); yield;
      const rock = rockMat(K, tx[0], tx[1]); yield* saddle(K, tx); yield* outcrops(K, rock); yield* nest(K); yield* bridge(K, rock);
      wyverns(K, [[9, 3.4, -44, 5.5, 0.75], [13, 2.4, -52, 4, 0.7], [-7, 3.7, -60, 6, 0.8], [26, 4.2, -66, 7, 0.9], [4.5, 1.6, -34, 3.2, 0.55]]); yield;
      yield* grass(K);
      while (more()) yield 'wait'; const S = yield* rockPix(K), C = yield* chipPix(); for (const [t, d, n] of [[tx[0], S.col, S.n], [tx[1], S.nrm, S.n], [tx[2], C.col, C.n], [tx[3], C.nrm, C.n]]) { t.image = { data: d, width: n, height: n }; t.needsUpdate = true; K.upload(t); yield; }
    },
    // its weather: dust the gusts lift from the saddle, a rag of cloud torn off below the edge
    hazard: function* (K) {
      K.drift({ n: 120, box: [-7, 0.02, -3.0, 11, 1.1, 2.0], vel: [1.1, 0.02, 0.15], gust: 1.3, sway: [0.1, 0.06, 0.1], swayF: 0.9, size: 0.016, col: 0xd8c8a4, col2: 0xa89878, alpha: 0.6, front: 0.35, ef: [0.1, 0.3, 0.12] }); yield;
      K.drift({ n: 26, box: [-8, 0.0, -2.6, 13, 0.5, -0.9], vel: [0.9, 0.03, 0.05], gust: 1.5, sway: [0.1, 0.03, 0.1], swayF: 0.6, size: 0.42, map: 'puff', col: 0xd9cbb0, col2: 0xb8a88c, alpha: 0.10, front: 0.3, ef: [0.15, 0.4, 0.2], life: 0.16 }); yield;
      K.haze({ x0: -30, x1: 34, y0: -4.5, y1: 0.4, z: -9, col: 0xf2f0ea, col2: 0xb4c4d2, opacity: 0.55, vert: true, sc: [0.05, 0.16], v1: [-0.022, 0.003], v2: [-0.035, 0.008], warp: 0.5, edge: [0.1, 0.05, 0.6], lo: 0.36, hi: 0.86 }); yield;
    }
  };

  window.AFKRidge = {
    RIDGES, NEST, THROWN, ground, edge,
    info: function () { const t = CLOCK.value; let n = 0; for (let i = 0; i < 7; i++) if (fallen(t, i)[1] > -3) n++; return { t, falls: n }; }
  };
})();
