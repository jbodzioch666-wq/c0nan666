/* ==========================================================================
 * DEPTHCRAWL AFK - coast3d.js  (an open sea and the beach it runs up on: the place of Saltmarrow Coast)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afk_saltmarrow. No rules, no art file: everything is made here.
 *
 *   AFKCoast.sea(K, o), sky(K, o), spray(K, o), rocks(K, list, o), gulls(K, list)   parts for any place by the sea, inside its build (K: scenery3d's kit; the first three yield* AFKCoast.pictures(K) first).
 *                              o.glsl: the place's own shore in place of SHORE (the four functions and constants named there, and nothing else, know where the land is); o.sea: colours (SEA)
 *   AFKCoast.GLSL(shore)       the text all of them share: sky(dir), haze(), the breakers, the swash; its clock is one uniform (CLOCK), stopped with the scene's
 *   AFKCoast.CLOCK.add         (to look at a moment) seconds the sea is ahead of the scene's clock
 *   AFKCoast.flood             the sea come up over the fighting ground, here and at Brinewrack (scene3d.js decides when: SHALLOWS). k 0..1 how far it is in, wet 0..1 how wet it left the
 *                              ground, `to` where k is going; step(dt), snap(k), at(x, z) the surface's height there, body(i, ...) what stands in it: foam and rings round it
 *   AFKCoast.kit               its hand tools for boards, spars, ropes and noise, for other places' files
 *   AFKCoast.info()            (tests) { t, front: how far up the beach the water stands before the hero, crest: where the nearest breaker is }
 *
 * The scene's units (a man 0.86), +z toward us, the fight at y 0. `s` is the way out to sea from the mean waterline (negative: up the beach); the shore runs aslant, nearer on the left.
 * A wave (number k) has no memory: its crest's place, its height, where it breaks and how far its water runs up follow from k, x and the clock; so the sea's mesh, the
 * foam, the wet mark on the shingle and the spray agree without a word between them. Seven eighths of the picture lie under the horizon (scene3d's camera looks down at the
 * fight): a thing at depth z shows up to about 1 + 0.07 x its distance. The wreck lies right of the hero, its mast over his head; left the cliffs and the groyne.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D; if (!SC) return;
  const PI = Math.PI, CLOCK = { value: 0, add: 0 }, PER = 5.6;
  const clamp = (x) => Math.max(0, Math.min(1, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hs = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
  function vn(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const p = (k) => mix(mix(hs(X, Y, Z + k), hs(X + 1, Y, Z + k), a), mix(hs(X, Y + 1, Z + k), hs(X + 1, Y + 1, Z + k), a), b); return mix(p(0), p(1), c); }
  const fb = (x, y, z, o) => { let s = 0, a = 0.5; for (let i = 0; i < (o || 4); i++) { s += a * vn(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };

  // ------------------------------------------------------------------ the shore, for the page and for the card (the two must say the same)
  const edge = (x) => -2.66 - 0.17 * x + 0.15 * Math.sin(x * 0.9 + 1.1) + 0.06 * Math.sin(x * 2.3 + 0.4);
  const seaward = (x, z) => edge(x) - z - 0.8 * Math.exp(-Math.pow((x - 2.1) / 2.2, 2) - Math.pow((z + 4.4) / 0.8, 2));   // (a bank of shingle has gathered about the wreck)
  const bed = (s) => { const q = Math.max(0, s + 1.15); return -0.115 * q * q / (q + 0.6); };
  const ground = (x, z) => bed(seaward(x, z));
  const SHORE = `
    float edge(float x) { return -2.66 - 0.17*x + 0.15*sin(x*0.9 + 1.1) + 0.06*sin(x*2.3 + 0.4); }
    float seaward(vec2 p) { vec2 q = vec2((p.x - 2.1)/2.2, (p.y + 4.4)/0.8); return edge(p.x) - p.y - 0.8*exp(-dot(q, q)); }
    float bed(float s) { float q = max(0.0, s + 1.15); return -0.115*q*q/(q + 0.6); }
    const float TIDE = -0.1202;
  `;   // (TIDE: the bed at s 0.3)

  // ------------------------------------------------------------------ the flood: the sea runs up over the fighting ground and stays, knee-deep. FLOOD.at says in JS what flood() says to the card: change both
  // uFd: how far it is in (0: not at all), how wet it left the ground, its depth, its share of the way (1 coming, 0 going). uBd, uBe: what stands in it (x, z, how it stirs, how fast it goes; half its length and width at the waterline, its way)
  const V4 = () => new window.THREE.Vector4(), NB = 4, LEVEL = 0.18;
  const FLOOD = { k: 0, to: 0, wet: 0, run: 0, u: { uFd: { value: V4() }, uBd: { value: [] }, uBe: { value: [] } }, LEVEL, N: NB,
    snap(k) { this.k = this.to = k; this.wet = k; this.run = 0; this.put(); },
    step(dt) { const d = this.to - this.k; if (d > 0) this.k = Math.min(1, this.k + dt / 2.3 * (this.k > 0.55 ? 2 : 1)); else if (d < 0) this.k = Math.max(0, this.k - dt / (this.k > 0.6 ? 0.9 : 2.6)); this.run += ((d ? 1 : 0) - this.run) * (1 - Math.exp(-dt * 3)); this.wet = this.k > 0 ? Math.max(this.wet, Math.min(1, this.k * 3)) : Math.max(0, this.wet - dt / 26); for (const s of SP) s.z += dt; this.put(); },
    put() { if (this.drops) this.drops.visible = this.k > 0 && SP.some((s) => s.z < 1.4); this.u.uFd.value.set(this.k, this.wet, LEVEL, this.run); if (this.mesh) this.mesh.geometry.setDrawRange(0, this.k > 0 ? Infinity : this.dry); },
    at(x, z) { const k = this.k, t = CLOCK.value, d = mix(-2.7, 14, k) + 0.22 * Math.sin(x * 0.9 + 0.5) + 0.12 * Math.sin(x * 2.3 + 1) + 0.05 * Math.sin(x * 5.1 + 2) - z; if (k <= 0 || d <= 0) return 0;
      const c = (1 - Math.exp(-d / 0.8)) * sm(0, 0.5, k); return c * (LEVEL + 0.014 * Math.sin(t * 0.98) + 0.011 * Math.sin(z * 2.7 - t * 2.3 + 0.9 * Math.sin(x * 0.8)) + 0.007 * Math.sin(z * 5.3 + x * 2.1 - t * 3.4)); },
    body(i, x, z, a, b, yaw, stir, speed) { this.u.uBd.value[i].set(x, z, stir || 0, speed || 0); this.u.uBe.value[i].set(a, b, Math.cos(yaw || 0), Math.sin(yaw || 0)); },
    none(i) { this.u.uBd.value[i].set(0, 900, 0, 0); } };
  for (let i = 0; i < NB; i++) { FLOOD.u.uBd.value.push(V4()); FLOOD.u.uBe.value.push(V4().set(0.1, 0.1, 1, 0)); FLOOD.none(i); }
  const FLUID = `
    uniform vec4 uFd; float gLift;
    // x its height over the ground, y how far behind its front, z 0..1 how much of it is there
    vec3 flood(vec2 p) {
      float d = mix(-2.7, 14.0, uFd.x) + 0.22*sin(p.x*0.9 + 0.5) + 0.12*sin(p.x*2.3 + 1.0) + 0.05*sin(p.x*5.1 + 2.0) - p.y; if (uFd.x <= 0.0 || d <= 0.0) return vec3(0.0, d, 0.0);
      float c = (1.0 - exp(-d/0.8))*smoothstep(0.0, 0.5, uFd.x); return vec3(c*(uFd.z + 0.014*sin(uT*0.98) + 0.011*sin(p.y*2.7 - uT*2.3 + 0.9*sin(p.x*0.8)) + 0.007*sin(p.y*5.3 + p.x*2.1 - uT*3.4)), d, c);
    }
    // laid on a sea whose tide stands at tide where the shore's s is over 0; it is lost in the swell far out
    float raised(float y, float b, float s, float tide, vec2 p) { gLift = 0.0; if (uFd.x <= 0.0) return y; vec3 f = flood(p); if (f.y <= 0.0) return y; gLift = (f.x - f.z*tide*smoothstep(-0.2, 0.8, s))*smoothstep(-18.0, -5.0, p.y); return max(y, b) + gLift; }
  `;
  // the foam round what stands in it, its rings and its wake; q: the slope they give the water
  const STIR = `
    uniform vec4 uBd[${NB}], uBe[${NB}];
    float stir(vec2 p, vec3 W, float fine, float net, inout vec2 q, inout float way) {
      // way: how far the look goes through the water before it meets the bottom, or one of these: what is near under the surface is seen, what is deep is lost
      float cov = 0.0; for (int i = 0; i < ${NB}; i++) { vec2 v = p - uBd[i].xy; if (dot(v, v) > 12.0) continue; vec4 b = uBe[i]; vec2 r = vec2(v.x*b.z - v.y*b.w, v.x*b.w + v.y*b.z), e = r/b.xy; float k = max(length(e), 1e-3), d = (k - 1.0)*length(r)/k, st = uBd[i].z, sp = uBd[i].w, j = d + 0.05*(fine - 0.5);
        { vec2 g = vec2(W.x*b.z - W.z*b.w, W.x*b.w + W.z*b.z)/(b.xy*1.25), f = r/(b.xy*1.25); float A = dot(g, g), B = dot(f, g), D = B*B - A*(dot(f, f) - 1.0); if (D > 0.0) { float t = max(0.0, (-B - sqrt(D))/A); if (-B + sqrt(D) > 0.0) way = mix(way, min(way, t), smoothstep(0.0, 0.5, D/A)); } }
        cov = max(cov, smoothstep(0.05 + 0.26*st, 0.0, j)*(0.52 + 0.5*st)); cov = max(cov, smoothstep(0.35 + 0.5*st, 0.0, d)*(0.12 + 0.6*st));
        q += v/max(length(v), 0.02)*sin(d*30.0 - uT*7.5 + 2.0*net)*exp(-max(d, 0.0)*4.0)*smoothstep(-0.03, 0.05, d)*(0.10 + 0.34*st);
        // (its wake: two lines that part behind it, the water between them churned)
        if (sp > 0.02) { float bx = r.x + b.x*0.8, w = abs(r.y) - 0.30*bx - 0.03; cov = max(cov, sp*step(0.0, bx)*exp(-max(bx, 0.0)*0.75)*(0.95*exp(-w*w/(0.0018 + 0.003*max(bx, 0.0))) + 0.55*smoothstep(0.0, -0.08, w))); q.y += sign(r.y)*sp*0.30*exp(-w*w/0.012)*step(0.0, bx)*exp(-bx*0.6); } }
      return cov; }
  `;
  const SEA = { deep: [0.022, 0.044, 0.043], shallow: [0.10, 0.135, 0.115], glow: [0.10, 0.165, 0.135], foam: [0.60, 0.63, 0.62] };
  const GLSL = (shore) => `
    uniform float uT; uniform sampler2D uN;
    const float PER = ${PER.toFixed(2)};
    float sq(float x) { return x*x; } float dt(float x) { return clamp(x, 0.0, 1.0); }
    float h1(float n) { return fract(sin(n*12.9898 + 4.1)*43758.5453); }
    ${shore || SHORE}
    ${FLUID}
    // the sky: a lid of cloud drawn out toward the horizon, one gap in it with the light behind. soft 0..1: as a rough sea gives it back
    vec3 sky(vec3 d, float soft) {
      float y = max(d.y, 0.0), az = atan(d.x, -d.z);
      vec2 p = d.xz/(y + 0.045)*0.030; float lod = soft*5.0;
      float a = textureLod(uN, p + vec2(uT*0.0011, 0.0), lod).r, b = textureLod(uN, p*2.7 + vec2(uT*0.0019, 0.31), lod).r, n = a*0.68 + b*0.32;
      float dark = smoothstep(0.36, 0.66, n);
      vec3 c = mix(vec3(0.31, 0.342, 0.362), vec3(0.085, 0.104, 0.122), dark*smoothstep(0.004, 0.036, y));
      c = mix(c, vec3(0.20, 0.228, 0.25), smoothstep(0.10, 0.5, y)*0.7);
      // the gap: low, broad, its upper edge the torn edge of the cloud
      float gx = (az - 0.10)/0.34, gap = exp(-gx*gx)*smoothstep(0.006, 0.020, y)*(1.0 - smoothstep(0.030, 0.052, y + (n - 0.5)*0.13));
      c += vec3(0.72, 0.62, 0.46)*gap*(0.75 + 0.5*b) + vec3(0.13, 0.112, 0.085)*exp(-gx*gx*0.55)*exp(-y*16.0);
      return mix(c, vec3(0.255, 0.288, 0.308) + vec3(0.20, 0.17, 0.125)*exp(-gx*gx*0.6), exp(-y*90.0)*0.8);
    }
    vec3 haze(vec3 c, vec3 w, float k) { vec3 v = w - cameraPosition; float l = length(v), f = 1.0 - exp(-pow(l*k, 1.25)); vec3 d = v/l; d.y = max(d.y, 0.004); float gx = (atan(d.x, -d.z) - 0.10)/0.34; return mix(c, vec3(0.24, 0.272, 0.292) + vec3(0.18, 0.152, 0.112)*exp(-gx*gx*0.6), f); }

    // ---- the breakers. wave k comes to the waterline at its own time; tau: how long ago (less than 0: how long yet); its crest is at s = -C*tau
    const float C = 0.92;
    float tau(float k, float x) { float h = h1(k); return uT - k*PER - (h - 0.5)*1.5 - 0.85*sin(x*0.29 + h*6.3) - 0.34*sin(x*0.85 + h*17.0) - 0.07*sin(x*2.6 + h*29.0); }
    float size(float k) { return 0.68 + 0.42*h1(k + 0.37); }
    float breaks(float k, float x) { return 1.75 + 1.05*sin(x*0.62 + h1(k)*9.0) + 0.45*sin(x*1.7 + h1(k)*23.0); }
    // the water's height over the tide, out at s
    float swell(vec2 p, float s) {
      float k0 = floor(uT/PER), y = 0.0;
      for (int i = 0; i < 4; i++) {
        float k = k0 + float(i) - 0.0, sc = -C*tau(k, p.x), d = s - sc; if (sc < -1.2) continue;
        float up = smoothstep(11.0, 3.0, sc), down = smoothstep(2.4, 0.0, sc), st = smoothstep(4.6, 1.9, sc);
        float a = size(k)*0.31*up*(1.0 - 0.76*down)*smoothstep(-0.9, 0.1, sc)*(0.82 + 0.18*sin(p.x*0.7 + k*2.0));
        float f = d < 0.0 ? exp(-d*d/mix(0.55, 0.026, st)) : 1.0/(1.0 + sq(d/mix(0.8, 0.36, st)));
        y += a*f - a*0.16*exp(-sq((d + mix(0.9, 0.42, st))/0.4));
      }
      float o = smoothstep(3.0, 14.0, s);
      return y + o*(0.035*sin(p.y*1.15 + p.x*0.22 + uT*1.05) + 0.03*sin(p.y*0.62 - p.x*0.17 + uT*0.8 + 1.0) + 0.018*sin(p.y*2.1 + p.x*0.9 + uT*1.5));
    }
    // how far up the beach its water stands (s = -front), and x: is it on its way up (1) or running back (0)
    float reach(float k, float x) { return 0.42 + 0.44*h1(k + 0.71) + 0.13*sin(x*1.25 + h1(k)*30.0) + 0.07*sin(x*2.9 + h1(k)*50.0); }
    vec2 swash(float x) {
      float k0 = floor(uT/PER), f = -0.3, up = 0.0;
      for (int i = -1; i < 2; i++) { float k = k0 + float(i), t = tau(k, x) + 0.25; if (t < 0.0) continue; float r = reach(k, x) + 0.3, q = min(t/1.5, 1.0), g = -0.3 + r*(1.0 - (1.0 - q)*(1.0 - q))*(1.0 - smoothstep(1.5, 5.6, t)); if (g > f) { f = g; up = 1.0 - smoothstep(0.9, 2.3, t); } }
      return vec2(f, up);
    }
    // the surface: x its height, y the water over the bed
    vec2 water(vec2 p) {
      float s = seaward(p), b = bed(s), f = swash(p.x).x, e = s + f, y = TIDE + swell(p, s)*smoothstep(-0.35, 0.5, s), sheet = b + 0.034*sqrt(max(e, 0.0));
      y = max(mix(sheet, y, smoothstep(0.0, 0.7, e)), sheet - 0.0*b); if (uFd.x > 0.0) { y = raised(e < 0.0 ? b - 0.02 : y, b, s, TIDE, p); return vec2(y, max(0.0, y - b)); } gLift = 0.0; return vec2(e < 0.0 ? b - 0.02 : y, e < 0.0 ? 0.0 : y - b);
    }
  `;

  // ------------------------------------------------------------------ pictures, made once a page (the bytes are kept; each visit has textures of its own, freed with the place)
  const PIX = {};
  // noise that repeats: n x n, c cells across
  function grid(n, c, seed) { const R = rnd(seed), g = new Float32Array(c * c), o = new Float32Array(n * n), X = new Int32Array(n), W = new Float32Array(n); for (let i = 0; i < c * c; i++) g[i] = R(); for (let i = 0; i < n; i++) { const u = i * c / n, k = Math.floor(u), f = u - k; X[i] = k; W[i] = f * f * (3 - 2 * f); }
    for (let j = 0; j < n; j++) { const a = X[j] * c, b = ((X[j] + 1) % c) * c, v = W[j]; for (let i = 0; i < n; i++) { const p = X[i], q = (p + 1) % c, u = W[i]; o[j * n + i] = (g[a + p] * (1 - u) + g[a + q] * u) * (1 - v) + (g[b + p] * (1 - u) + g[b + q] * u) * v; } } return o; }
  function* fbm(n, c, oct, seed, fall) { const o = new Float32Array(n * n); let a = 1, t = 0; for (let k = 0; k < oct && c < n / 2; k++) { const g = grid(n, c, seed + k * 17); for (let i = 0; i < o.length; i++) o[i] += a * g[i]; t += a; a *= fall || 0.5; c *= 2; yield; } let lo = 9, hi = -9; for (let i = 0; i < o.length; i++) { o[i] /= t; if (o[i] < lo) lo = o[i]; if (o[i] > hi) hi = o[i]; } for (let i = 0; i < o.length; i++) o[i] = (o[i] - lo) / (hi - lo); yield; return o; }
  // foam as it lies on water: a net of threads round holes of every size
  function* lace(n, c, seed, wx, wy) {
    const R = rnd(seed), px = new Float32Array(c * c), py = new Float32Array(c * c), o = new Float32Array(n * n); for (let i = 0; i < c * c; i++) { px[i] = R(); py[i] = R(); } let t0 = performance.now();
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const q = j * n + i, u = (i / n + (wx[q] - 0.5) * 0.16) * c, v = (j / n + (wy[q] - 0.5) * 0.16) * c, X = Math.floor(u), Y = Math.floor(v); let a = 9, b = 9;
      for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const g = ((Y + y + c * 4) % c) * c + (X + x + c * 4) % c, dx = X + x + px[g] - u, dy = Y + y + py[g] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      o[q] = Math.sqrt(b) - Math.sqrt(a); } if (performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    return o;
  }
  function* noisePix() {
    if (PIX.noise) return PIX.noise; const n = 512, a = yield* fbm(n, 4, 7, 11, 0.55), b = yield* fbm(n, 16, 5, 91, 0.62), w = yield* fbm(n, 5, 4, 41), l1 = yield* lace(n, 11, 7, a, w), l2 = yield* lace(n, 27, 8, w, a), d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { const t1 = 1 - sm(0.0, 0.3, l1[i]), t2 = 1 - sm(0.0, 0.42, l2[i]); d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = clamp(0.62 * Math.max(t1, 0.8 * t2) + 0.38 * b[i] + 0.35 * (w[i] - 0.5)) * 255; d[i * 4 + 3] = w[i] * 255; } yield;
    return (PIX.noise = { n, d });
  }
  // the chop of the water: slopes of many small waves that run mostly one way (rg), and of finer ones crossing (ba)
  function* chopPix() {
    if (PIX.chop) return PIX.chop; const n = 256, d = new Uint8Array(n * n * 4), R = rnd(5), S = [[], []]; for (let k = 0; k < 2; k++) for (let i = 0; i < 15; i++) { const f = (k ? 7 : 2) + i * (k ? 1.6 : 0.75), a = PI / 2 + (R() - 0.5) * (k ? 3.0 : 1.7); S[k].push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f) || 1, R() * 6.28, 1 / (1 + i * 0.12)]); }
    let t0 = performance.now(); const TAU = 2 * PI / n; for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { let x = 0, y = 0; for (const w of S[k]) { const c = Math.cos((w[0] * i + w[1] * j) * TAU + w[2]) * w[3], l = 1 / Math.hypot(w[0], w[1]); x += w[0] * l * c; y += w[1] * l * c; } d[(j * n + i) * 4 + k * 2] = 127.5 + clamp(0.5 + x * 0.085) * 255 - 127.5; d[(j * n + i) * 4 + k * 2 + 1] = clamp(0.5 + y * 0.085) * 255; } if (performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    return (PIX.chop = { n, d });
  }
  // shingle: some twenty thousand rounded stones let fall on one another, 3.7 m a side. col (a: how high), nrm (rg the slope, b how open to the sky, a: what the stone is, for gloss)
  function* shinglePix() {
    if (PIX.shingle) return PIX.shingle; const n = 1024, H = new Float32Array(n * n).fill(-9), ID = new Uint16Array(n * n), R = rnd(23), L = []; let t0 = performance.now();
    const KIND = [[104, 104, 103], [86, 91, 97], [122, 116, 107], [68, 70, 74], [132, 120, 102], [112, 96, 84], [150, 147, 140], [92, 97, 92], [78, 72, 68], [176, 172, 164]], C = [];
    for (let i = 0; i < 21000; i++) { const u = R(), r = i < 260 ? 15 + 11 * R() : i < 2400 ? 8 + 7 * R() : 3.4 + 5 * u, a = R() * PI, k = 0.62 + 0.36 * R(), q = KIND[Math.min(9, Math.floor(R() * (R() < 0.75 ? 6 : 10)))], j = 0.72 + 0.5 * R(); C.push([q[0] * j, q[1] * j, q[2] * j, R(), R() * 6.28, 0.35 + 0.65 * R()]); L.push([R() * n, R() * n, r, r * k, Math.cos(a), Math.sin(a), R() * (i < 260 ? 5 : 9), R() * 6.28]); }
    for (let i = 0; i < L.length; i++) { const [cx, cy, a, b, ca, sa, h0, ph] = L[i], e = Math.ceil(a) + 1, top = b * 0.72, cp = Math.sin(ph), sp = Math.cos(ph);
      for (let y = Math.floor(cy) - e; y <= cy + e; y++) for (let x = Math.floor(cx) - e; x <= cx + e; x++) { const dx = x - cx, dy = y - cy, u = (dx * ca + dy * sa) / a, v = (dy * ca - dx * sa) / b, l = u * u + v * v; if (l > 1.25) continue; const p = ((y + n) % n) * n + (x + n) % n; if (H[p] >= h0 + top) continue; const k = l > 1e-6 ? 1 / l : 0, d = l * (1 + 0.16 * (2 * u * v * sp + (u * u - v * v) * cp) * k); if (d >= 1) continue; const h = h0 + top * Math.sqrt(1 - d); if (h > H[p]) { H[p] = h; ID[p] = i; } }
      if ((i & 63) === 0 && performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    for (let i = 0; i < H.length; i++) if (H[i] < 0) H[i] = 0; yield;
    // how deep a spot lies under what is round it
    const B = new Float32Array(n * n), T = new Float32Array(n * n), r = 7; for (let j = 0; j < n; j++) { let s = 0; const o = j * n; for (let i = -r; i <= r; i++) s += H[o + (i + n) % n]; for (let i = 0; i < n; i++) { T[o + i] = s; s += H[o + (i + r + 1) % n] - H[o + (i - r + n) % n]; } } yield;
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += T[((j + n) % n) * n + i]; for (let j = 0; j < n; j++) { B[j * n + i] = s / ((2 * r + 1) * (2 * r + 1)); s += T[((j + r + 1) % n) * n + i] - T[((j - r + n) % n) * n + i]; } if ((i & 127) === 127) yield; }
    const col = new Uint8Array(n * n * 4), nrm = new Uint8Array(n * n * 4), nz = PIX.noise ? PIX.noise.d : null; t0 = performance.now();
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const p = j * n + i, q = p * 4, c = C[ID[p]], h = H[p], dx = H[j * n + (i + 1) % n] - H[j * n + (i + n - 1) % n], dy = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i], l = Math.sqrt(dx * dx * 0.3 + dy * dy * 0.3 + 1), ao = clamp(0.92 + (h - B[p]) * 0.085);
      const g = nz ? nz[((j & 511) * 512 + (i & 511)) * 4 + 1] / 255 - 0.5 : 0; let k = 1 + g * 0.34; if (c[3] > 0.86) { const w = Math.abs(((i * Math.cos(c[4]) + j * Math.sin(c[4])) / 13 + c[4] * 9 + g) % 1 - 0.5); if (w < 0.08) k *= 1.5; } k *= 0.45 + 0.55 * ao;
      col[q] = Math.min(255, c[0] * k); col[q + 1] = Math.min(255, c[1] * k); col[q + 2] = Math.min(255, c[2] * k); col[q + 3] = clamp(h / 24) * 255; nrm[q] = clamp(0.5 - dx * 0.55 / l * 0.5) * 255; nrm[q + 1] = clamp(0.5 - dy * 0.55 / l * 0.5) * 255; nrm[q + 2] = ao * 255; nrm[q + 3] = c[5] * 255; } if (performance.now() - t0 > 3) { yield; t0 = performance.now(); } }
    return (PIX.shingle = { n, col, nrm });
  }
  const texOf = (T, d, n, srgb, an) => { const t = new T.DataTexture(d, n, n, T.RGBAFormat, T.UnsignedByteType); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = an || 1; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  // K.coast: the pictures of this visit (dry: a place without water, no chop)
  function* pictures(K, dry) { if (K.coast) return K.coast; const a = yield* noisePix(), b = dry ? null : yield* chopPix(), N = texOf(K.T, a.d, a.n), W = b && texOf(K.T, b.d, b.n, false, 4); K.upload(N); yield; if (W) { K.upload(W); yield; } K.anim((t) => { CLOCK.value = (t + CLOCK.add) % (PER * 640); }); return (K.coast = { noise: N, chop: W }); }
  const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

  // ------------------------------------------------------------------ the sky, its horizon the sea's
  function sky(K, o) {
    const T = K.T, m = new T.ShaderMaterial({ uniforms: { ...FLOOD.u, uT: CLOCK, uN: { value: K.coast.noise } }, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.0); gl_Position = p.xyww; }', fragmentShader: GLSL(o && o.glsl) + 'varying vec3 vD; void main() { gl_FragColor = vec4(sky(normalize(vD), 0.0), 1.0);' + END + '}' });
    const me = new T.Mesh(new T.SphereGeometry(60, 48, 24), m); me.renderOrder = -20; me.frustumCulled = false; me.name = 'coast:sky'; K.add(me, { receive: false }); return me;
  }

  // more rows of a sea's sheet, over the land toward us: the last of its triangles, drawn only while the flood is in (P: its points, I: its triangles, rows of nx + 1)
  function shoal(P, I, nx, z0, cx, w) {
    const Z = [z0]; for (let z = z0, d = 0.07; z < 8.5;) { if (z > 1.8) d *= 1.09; z += d; Z.push(z); } const n0 = P.length / 3, F = new Float32Array(P.length + Z.length * (nx + 1) * 3); F.set(P); FLOOD.dry = I.length;
    Z.forEach((z, j) => { for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, k = (n0 + j * (nx + 1) + i) * 3; F[k] = cx + w * u * (0.62 + 0.38 * u * u); F[k + 2] = z; if (j && i) { const a = n0 + j * (nx + 1) + i; I.push(a - 1, a, a - nx - 2, a, a - nx - 1, a - nx - 2); } } }); return F;
  }
  function flooded(K, me) { FLOOD.mesh = me; FLOOD.put(); splash(K, me.name.split(':')[0]); }

  // ------------------------------------------------------------------ water thrown up where something breaks the surface: a ragged crown of it, fine drops, a breath of mist. No memory either: SP[i] is where, how long ago, how hard
  const SP = [0, 1, 2].map(() => V4().set(0, 900, 9, 0)); FLOOD.splash = function (x, z, k) { const i = this.sp = ((this.sp || 0) + 1) % 3; SP[i].set(x, z, 0, k); };
  function splash(K, place) {
    const T = K.T, each = 260, n = each * 3, R = rnd(91), P = new Float32Array(n * 3), A = new Float32Array(n * 4); for (let i = 0; i < n; i++) { P[i * 3] = Math.floor(i / each); for (let k = 0; k < 4; k++) A[i * 4 + k] = R(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aR', new T.BufferAttribute(A, 4)); const px = { value: 600 };
    const m = new T.ShaderMaterial({ uniforms: { uN: { value: K.coast.noise }, uPx: px, uSp: { value: SP } }, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform vec4 uSp[3]; uniform float uPx; attribute vec4 aR; varying float vA; varying vec3 vQ; void main() { vec4 S = uSp[int(position.x + 0.5)]; float mist = step(0.86, aR.w), dur = (0.45 + 0.5*aR.y)*mix(1.0, 1.25, mist), t = S.z, u = t/dur, a = aR.x*6.2832, k = S.w; vec3 p = vec3(0.0, -50.0, 0.0); vA = 0.0;
          if (u < 1.0) { float o = 0.06 + 0.12*aR.z, up = (0.7 + 1.5*aR.z*aR.z)*mix(1.0, 0.45, mist)*k; p = vec3(S.x + cos(a)*(o + t*(0.22 + 0.42*aR.y))*k*1.5, ${LEVEL.toFixed(2)} + up*t - mix(2.6, 0.9, mist)*t*t, S.y + sin(a)*(o + t*(0.22 + 0.42*aR.y))*k*0.8); vA = smoothstep(0.0, 0.10, u)*(1.0 - u*u)*mix(0.80, 0.42, mist)*smoothstep(${(LEVEL - 0.05).toFixed(2)}, ${(LEVEL + 0.02).toFixed(2)}, p.y); }
          vQ = vec3(aR.xz*7.0, mist); vec4 v = viewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*v; gl_PointSize = clamp(mix((0.008 + 0.026*aR.y*aR.y*aR.y)*(1.0 + 0.5*u), 0.20 + 0.30*u, mist)*k*uPx/max(0.4, -v.z), 1.0, 140.0); }`,
      fragmentShader: 'uniform sampler2D uN; varying float vA; varying vec3 vQ; void main() { float r = length(gl_PointCoord - 0.5)*2.0, n = texture2D(uN, gl_PointCoord*mix(0.10, 0.20, vQ.z) + vQ.xy).g, a = vA*(1.0 - smoothstep(0.2, 1.0, r + 0.9*(0.5 - n))); if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.50, 0.545, 0.55)*(0.72 + 0.5*n), a);' + END + '}' });
    const me = new T.Points(g, m); me.frustumCulled = false; me.renderOrder = 4; me.name = place + ':spatter'; me.onBeforeRender = (r, s, c) => { const h = r.getRenderTarget() ? r.getRenderTarget().height : r.domElement.height; px.value = h / (2 * Math.tan((c.fov || 30) * PI / 360)); }; K.add(me, { receive: false }); me.visible = false; FLOOD.drops = me;
  }

  // ------------------------------------------------------------------ the sea: one sheet from the beach to the horizon, its rows close together where the waves break
  // o.near: the row nearest us (z), o.cx: the middle of what is seen; o.rocks: [[x, z, r] ...] what the water breaks on (at most 10)
  function sea(K, o) {
    o = o || {}; const T = K.T, c = Object.assign({}, SEA, o.sea), Z = [], nx = K.q.density >= 1 ? 210 : 140, z0 = o.near === undefined ? -1.05 : o.near; for (let z = z0, d = 0.045; z > -128;) { Z.push(z); if (z < -6.5) d *= z < -9.5 ? 1.09 : 1.03; z -= d; } Z.push(-128);
    const P = new Float32Array(Z.length * (nx + 1) * 3), I = []; Z.forEach((z, j) => { const w = 9 + Math.max(0, -z - 4) * 1.25; for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, k = (j * (nx + 1) + i) * 3; P[k] = (o.cx === undefined ? 0.8 : o.cx) + w * u * (0.62 + 0.38 * u * u); P[k + 1] = 0; P[k + 2] = z; if (j && i) { const a = j * (nx + 1) + i; I.push(a - 1, a - nx - 2, a, a, a - nx - 2, a - nx - 1); } } });
    const g = new T.BufferGeometry(), F = shoal(P, I, nx, z0, o.cx === undefined ? 0.8 : o.cx, 9); g.setAttribute('position', new T.BufferAttribute(F, 3)); g.setIndex(I); const V = (a) => ({ value: new T.Vector3(...a) }), rk = []; for (let i = 0; i < 10; i++) { const r = (o.rocks || [])[i]; rk.push(new T.Vector3(...(r || [0, 900, 0.1]))); }
    const m = new T.ShaderMaterial({ uniforms: { ...FLOOD.u, uT: CLOCK, uN: { value: K.coast.noise }, uC: { value: K.coast.chop }, uDeep: V(c.deep), uShal: V(c.shallow), uGlow: V(c.glow), uFoam: V(c.foam), uRk: { value: rk } }, transparent: true, depthWrite: true, fog: false, extensions: { derivatives: true },
      vertexShader: GLSL(o.glsl) + `varying vec3 vP; varying vec3 vS; varying float vH;
        void main() { vec2 p = position.xz; vec2 w = water(p); float lift = gLift, e = 0.05, a = water(p + vec2(e, 0.0)).x, b = water(p + vec2(0.0, e)).x;
          vec2 n = vec2(texture2DLod(uN, p*vec2(0.55, 0.8) + vec2(0.0, uT*0.05), 1.0).g, 0.0); vH = w.x - TIDE - lift; vS = vec3((w.x - a)/e, w.y, (w.x - b)/e);
          vP = vec3(p.x, w.x + (n.x - 0.5)*0.09*smoothstep(0.05, 0.2, vH), p.y); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }`.replace(/texture2DLod/g, 'textureLod'),
      fragmentShader: GLSL(o.glsl) + STIR + `uniform sampler2D uC; uniform vec3 uDeep, uShal, uGlow, uFoam, uRk[10]; varying vec3 vP, vS; varying float vH;
        void main() {
          vec2 p = vP.xz; float s = seaward(p), b = bed(s), l = length(vP - cameraPosition), far = smoothstep(6.0, 40.0, l); vec2 sw = s < 1.3 ? swash(p.x) : vec2(-0.3, 0.0); float e = s + sw.x + 0.05*(texture2D(uN, p*0.9).g - 0.5), fd = -1.0, fl = 0.0, dry = 1.0; if (uFd.x > 0.0) { vec3 f = flood(p); fd = f.y + 0.30*(texture2D(uN, p*0.7).g - 0.5); fl = f.z*smoothstep(0.0, 0.4, fd); dry = 1.0 - smoothstep(0.0, 0.5, fd); } if (e < 0.0 && fd < 0.0) discard;
          float th = max(vP.y - b, 0.0);
          // the slope: the wave's own, and the chop on it, running in
          vec4 c1 = texture2D(uC, p*vec2(0.30, 0.42) + vec2(0.006, 0.055)*uT), c2 = texture2D(uC, p*vec2(0.83, 1.07) + vec2(-0.03, 0.10)*uT), c3 = texture2D(uC, p*0.055 + vec2(0.004, 0.009)*uT); vec2 q = (c1.rg - 0.5)*0.75 + (c2.ba - 0.5)*0.5 + (c3.rg - 0.5)*0.55*smoothstep(4.0, 20.0, l); q *= smoothstep(0.0, 0.10, th)*(0.42 + 0.2*far); vec2 qs = vec2(0.0); vec3 W0 = (vP - cameraPosition)/l; float way = th/max(0.12, -W0.y), cs = fl > 0.0 && p.y > -3.5 ? stir(p, W0, texture2D(uN, p*2.6 + vec2(0.0, uT*0.13)).g, texture2D(uN, p*0.42).b, qs, way)*fl : 0.0; q += qs*fl;
          vec3 N = normalize(vec3(vS.x + q.x, 1.0, vS.z + q.y)), W = (vP - cameraPosition)/l;
          // the foam: on the breaking crest, behind it as a net that thins out, round what stands in the water, along the edge that runs up the beach
          vec2 fp = p + vec2(0.0, uT*0.10); float ln = texture2D(uN, fp*0.42).b, lf = texture2D(uN, fp*1.13 + 0.3).b, la = mix(ln, lf, 0.45), fine = texture2D(uN, p*2.6 + vec2(0.0, uT*0.13)).g, cov = 0.0, thick = 0.0, k0 = floor(uT/PER), gl = 0.0;
          if (s < 7.5) for (int i = -1; i < 3; i++) { float k = k0 + float(i), t = tau(k, p.x), sc = -C*t, d = s - sc + 0.10*(fine - 0.5) + 0.12*(ln - 0.5), sb = breaks(k, p.x), br = smoothstep(sb + 0.2, sb - 0.35, sc), was = smoothstep(sb + 0.4, sb - 0.3, s);
            float on = smoothstep(-0.19, -0.11, d)*step(sc, 9.0); float roll = br*on*exp(-max(d, 0.0)/mix(0.16, 0.42, smoothstep(sb, 0.0, sc)))*smoothstep(-1.1, 0.0, sc); thick = max(thick, roll);
            cov = max(cov, was*on*step(sc, sb + 0.2)*0.80*exp(-max(d, 0.0)/1.9)); cov = max(cov, roll*1.4);
            gl += (1.0 - br)*smoothstep(4.5, 2.4, sc)*exp(-sq((d + 0.03)/0.14));
            // (the lip: white first where it curls over)
            cov = max(cov, smoothstep(sb + 0.95, sb + 0.15, sc)*exp(-sq((d - 0.02)/0.05))*0.9); }
          if (fl > 0.0) { cov *= mix(1.0, 0.62, fl*smoothstep(0.5, -0.6, s)); gl *= 1.0 - fl; cov = max(cov, cs); float run = uFd.w; cov = max(cov, (0.25 + 0.85*run)*smoothstep(0.9, 0.0, fd)); cov = max(cov, run*0.62*exp(-max(fd, 0.0)/2.4)); cov = max(cov, 0.42*smoothstep(0.42, 0.72, texture2D(uN, p*0.11 + vec2(0.0, -uT*0.012)).r)*smoothstep(0.6, -0.4, s)); }
          float up = sw.y; if (dry > 0.0) { cov = max(cov, dry*(0.30 + 0.62*up)*smoothstep(0.42 + 0.35*up, 0.0, e)); cov = max(cov, dry*(0.25 + 0.75*up)*smoothstep(0.07, 0.015, e)*1.1);
          cov = max(cov, dry*0.42*smoothstep(0.9, -0.3, s)*(0.35 + 0.65*up)); }
          if (s < 3.5 || l > 20.0) for (int i = 0; i < 10; i++) { float d = length((p - uRk[i].xy)*vec2(1.0, 1.25)) - uRk[i].z, w = 0.06 + 0.05*l*0.12; cov = max(cov, smoothstep(w*5.0, 0.0, d)*(0.66 + 0.3*sin(uT*0.9 + p.x*1.3 + float(i)))); }
          // white horses far out
          float wh = texture2D(uN, p*vec2(0.021, 0.075) + vec2(0.0, uT*0.008)).g*0.6 + texture2D(uN, p*vec2(0.006, 0.013) + vec2(0.0, uT*0.002)).r*0.4; cov = max(cov, smoothstep(0.70, 0.80, wh)*smoothstep(4.0, 9.0, s)*0.95*(1.0 - 0.45*far));
          float foam = smoothstep(1.0 - cov, 1.0 - cov + 0.24, la + 0.10*(fine - 0.5))*smoothstep(0.02, 0.1, cov); foam = clamp(max(foam*mix(0.88, 1.0, thick), thick*1.25*(0.72 + 0.5*fine)), 0.0, 1.0);
          // light: the sky given back, the water's own green where the light comes through a thin wave
          float nv = dt(dot(N, -W)), fr = 0.02 + 0.98*pow(1.0 - nv, 5.0); fr *= mix(1.0, 0.62, far); vec3 R = reflect(W, N); R.y = abs(R.y) + 0.02 + 0.13*far; R = normalize(R); vec3 sk = sky(R, 0.35 + 0.3*far);
          float clear = exp(-way*mix(2.6, 4.6, fl)); vec3 body = mix(uDeep, uShal, clamp(exp(-th*3.2)*0.75 + 0.45*smoothstep(3.0, 0.2, s), 0.0, 1.0)); body = mix(body, vec3(0.062, 0.071, 0.058)*(0.75 + 0.5*c1.g), 0.85*fl*smoothstep(2.0, -0.5, s)); body += uGlow*(clamp(gl, 0.0, 1.0)*0.75*(0.6 + 0.8*c1.r) + 0.35*smoothstep(0.08, 0.26, vH))*(0.55 + 0.45*max(-W.y*3.0, 0.0));
          float li = 0.60 + 0.34*N.y + 0.30*(fine - 0.5) + 0.22*(la - 0.5) + 0.25*max(0.0, N.z)*0.5; li *= mix(1.0, 0.86 + 0.28*smoothstep(-0.02, 0.2, vH), thick); vec3 fc = uFoam*li;
          float a0 = 1.0 - (1.0 - fr)*clear; vec3 col = (sk*fr + body*(1.0 - fr)*(1.0 - clear))/max(a0, 0.001); float A = mix(a0, 1.0, foam); col = mix(col*a0, fc, foam)/max(A, 0.001);
          A *= smoothstep(0.0, 0.035, max(e, fd)); col = haze(col, vP, 0.0095); gl_FragColor = vec4(col, A);` + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 1; me.name = 'coast:sea'; flooded(K, me); K.add(me, { receive: false }); return me;
  }

  // ------------------------------------------------------------------ spray: thrown up where a wave breaks, blown back off its lip
  function spray(K, o) {
    o = o || {}; const T = K.T, n = K.n(o.n || 900), R = rnd(77), A = new Float32Array(n * 4), P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = -7 + 16 * R(); P[i * 3 + 1] = R(); P[i * 3 + 2] = i % 3; for (let k = 0; k < 4; k++) A[i * 4 + k] = R(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aR', new T.BufferAttribute(A, 4)); const px = { value: 600 };
    const m = new T.ShaderMaterial({ uniforms: { ...FLOOD.u, uT: CLOCK, uN: { value: K.coast.noise }, uPx: px }, transparent: true, depthWrite: false, fog: false,
      vertexShader: GLSL(o.glsl) + `attribute vec4 aR; uniform float uPx; varying float vA; void main() { float k = floor(uT/PER) + position.z, x = position.x, sb = breaks(k, x), t = (-C*tau(k, x));
          float born = sb + 0.25 - 1.9*aR.x, life = (born - t)/C/(0.5 + 0.6*aR.y); vA = 0.0; vec3 p = vec3(x, 0.0, -90.0);
          if (life > 0.0 && life < 1.0) { float a = life*(0.5 + 0.6*aR.y), z = edge(x) - born + 0.03; p = vec3(x + (aR.z - 0.4)*0.35*a, TIDE + 0.2 + (0.55 + 0.75*aR.w*aR.w)*a - 1.5*a*a, z + (0.5 - aR.z*0.6)*a); vA = (1.0 - life)*smoothstep(0.0, 0.12, life)*(0.35 + 0.65*aR.w); }
          vec4 v = viewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*v; gl_PointSize = clamp((0.010 + 0.05*aR.y*aR.y*(0.4 + life))*uPx/max(0.4, -v.z), 1.0, 40.0); vA *= mix(1.0, 0.35, smoothstep(0.2, 0.9, aR.y)); }`,
      fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5)*2.0, a = vA*(1.0 - smoothstep(0.25, 1.0, r)); if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.60, 0.63, 0.63), a);' + END + '}' });
    const me = new T.Points(g, m); me.frustumCulled = false; me.renderOrder = 2; me.name = 'coast:spray'; me.onBeforeRender = (r, s, c) => { const h = r.getRenderTarget() ? r.getRenderTarget().height : r.domElement.height; px.value = h / (2 * Math.tan((c.fov || 30) * PI / 360)); }; K.add(me, { receive: false }); return me;
  }

  // ------------------------------------------------------------------ geometry by hand
  function Geo() { const P = [], N = [], V = [], C = [], I = []; const g = { P, N, V, C, I,
    pt(p, n, u, c) { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); V.push(u[0], u[1]); C.push(c[0], c[1], c[2]); return P.length / 3 - 1; },
    mesh(T, m, name) { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); q.setAttribute('color', new T.Float32BufferAttribute(C, 3)); q.setIndex(I); if (g.smooth) q.computeVertexNormals(); const e = new T.Mesh(q, m); e.name = name; return e; } }; return g; }
  const add3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nor = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // a sawn board that follows a bent way: Q [{ p, n (through it), w (across it) } ...]; W wide, H thick; its ends split, its colour by the place (col(p) -> [r, g, b])
  function board(G, Q, W, H, R, col, whole) {
    const n = Q.length, u0 = R() * 7, v0 = R() * 7, BU = 0.17, BV = 0.95; let L = 0; const E = [0, 1].map(() => [whole ? 1 : 0.62 + 0.38 * R(), whole ? 0 : (R() - 0.5) * 0.24]);
    const S = Q.map((q, i) => { if (i) L += Math.hypot(...sub(q.p, Q[i - 1].p)); const e = i === 0 ? E[0] : i === n - 1 ? E[1] : [1, 0], c = add3(q.p, q.w, e[1] * W), w = W * e[0] / 2, h = H / 2; return { c, l: L / BV, k: [add3(add3(c, q.w, -w), q.n, h), add3(add3(c, q.w, w), q.n, h), add3(add3(c, q.w, w), q.n, -h), add3(add3(c, q.w, -w), q.n, -h)], n: q.n, w: q.w }; });
    // (its outer face in four columns, dark along the seams)
    { let was = -1; for (const s of S) { const c = col(s.c), ed = 0.36; let e = -1; for (const [t, k] of [[0, ed], [0.13, 1], [0.87, 1], [1, ed]]) { const p = add3(s.k[0], sub(s.k[1], s.k[0]), t), i = G.pt(p, s.n, [u0 + t * W / BU, v0 + s.l], c.map((x) => x * k)); if (e < 0) e = i; } if (was >= 0) for (let j = 0; j < 3; j++) G.I.push(was + j, was + j + 1, e + j + 1, was + j, e + j + 1, e + j); was = e; } }
    for (let f = 1; f < 4; f++) { const a = f, b = (f + 1) % 4, d = f % 2 ? H : W; let was = -1; for (const s of S) { const m = f === 0 ? s.n : f === 1 ? s.w : f === 2 ? s.n.map((x) => -x) : s.w.map((x) => -x), c = col(s.c), k = f === 2 ? 0.7 : 1, cc = c.map((x) => x * k), i = G.pt(s.k[a], m, [u0 + f * 0.3, v0 + s.l], cc); G.pt(s.k[b], m, [u0 + f * 0.3 + d / BU, v0 + s.l], cc); if (was >= 0) G.I.push(was, was + 1, i + 1, was, i + 1, i); was = i; } }
    for (const [s, d, rv] of [[S[0], sub(S[0].c, S[1].c), 1], [S[n - 1], sub(S[n - 1].c, S[n - 2].c), 0]]) { const m = nor(d), c = col(s.c).map((x) => x * 0.55), i = s.k.map((p, j) => G.pt(p, m, [u0 + (j % 3 ? 0.3 : 0), v0 + (j > 1 ? 0.1 : 0)], c))[0]; if (rv) G.I.push(i, i + 1, i + 2, i, i + 2, i + 3); else G.I.push(i, i + 2, i + 1, i, i + 3, i + 2); }
  }
  // (the winding of a board turned inside out is put right by its normals)
  function wind(G) { const { P, N, I } = G; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = cross(u, v); if (n[0] * N[a] + n[1] * N[a + 1] + n[2] * N[a + 2] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } return G; }
  const straight = (a, b, n, up, bend) => { const d = nor(sub(b, a)), w = nor(cross(d, up || [0, 1, 0.01])), m = nor(cross(w, d)), Q = []; for (let i = 0; i <= n; i++) { const t = i / n; Q.push({ p: add3(add3(a, sub(b, a), t), m, (bend || 0) * Math.sin(t * PI)), n: m, w }); } return Q; };
  // a spar, a rope, a branch: round, r(t) thick, rough by k
  function spar(G, pts, r, seg, col, k, uv) {
    let was = -1, L = 0, up = [0.13, 0.9, 0.4]; const u0 = hs(G.P.length, 3, 1) * 5; uv = uv || [0.17, 0.95];
    pts.forEach((p, i) => { const d = nor(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])), a = nor(cross(d, up)), b = nor(cross(a, d)), t = i / (pts.length - 1), rr = r(t); if (i) L += Math.hypot(...sub(p, pts[i - 1])); let f = -1;
      for (let j = 0; j <= seg; j++) { const g = j / seg * 2 * PI, q = rr * (1 + (k || 0) * (vn(p[0] * 9 + Math.cos(g) * 1.6, p[1] * 9 + Math.sin(g) * 1.6, p[2] * 9) - 0.5)), m = add3(add3([0, 0, 0], a, Math.cos(g)), b, Math.sin(g)), e = G.pt(add3(p, m, q), m, [u0 + j / seg * rr * 6.28 / uv[0], L / uv[1]], col(p)); if (f < 0) f = e; if (was >= 0 && j) G.I.push(was + j - 1, f + j - 1, f + j, was + j - 1, f + j, was + j); } was = f; });
    for (const [i, p, s] of [[0, pts[0], 1], [1, pts[pts.length - 1], 0]]) { const e = i ? was : G.P.length / 3 - (seg + 1) * pts.length, c = G.pt(p, nor(sub(p, pts[i ? pts.length - 2 : 1])), [u0, 0], col(p).map((x) => x * 0.7)); if (r(i) < 0.004) continue; for (let j = 0; j < seg; j++) G.I.push(c, e + j + (i ? 0 : 1), e + j + (i ? 1 : 0)); }
  }
  const rope = (a, b, sag, n) => { const P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push([mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)]); } return P; };
  // old timber's colour: silver grey where it dries, dark where it is wet, green and black with weed at the water
  const timber = (R, k) => { const j = (0.58 + 0.62 * R()) * (k || 1), g = R() * 0.14; return (p) => { const y = p[1] - ground(p[0], p[2]), n = fb(p[0] * 3.1, p[1] * 3.1, p[2] * 3.1, 3), wet = 1 - sm(0.12, 0.62, y + 0.5 * (n - 0.45)), weed = (1 - sm(0.02, 0.34, y + 0.35 * (n - 0.45))) * 0.85, b = j * mix(1.02, 0.5, wet) * (0.75 + 0.5 * n); return [mix(b * (1 + g), 0.16, weed), mix(b * 0.97, 0.2, weed), mix(b * (0.9 - g), 0.09, weed)]; }; };

  // years of salt: the surface's own brown washed out of it, the grain standing up
  function grey(m) { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { float g = dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15)); diffuseColor.rgb = mix(vec3(1.0, 0.97, 0.91)*pow(g*5.0, 1.25)*0.27, diffuseColor.rgb, 0.10); }'); }; m.customProgramCacheKey = () => 'afkCoastWood'; }

  // ------------------------------------------------------------------ the wreck: a coaster of some twelve metres on her bilge, her near side stove in
  const HULL = { L: 5.4, B: 1.12, D: 1.46, at: [3.05, -0.56, -5.2], yaw: 0.42, heel: -0.3 };
  function hullAt() {
    const cy = Math.cos(HULL.yaw), sy = Math.sin(HULL.yaw), ch = Math.cos(HULL.heel), sh = Math.sin(HULL.heel);
    const put = (X, Y, Z) => { const y = Y * ch - Z * sh, z = Y * sh + Z * ch; return [HULL.at[0] + X * cy + z * sy, HULL.at[1] + y, HULL.at[2] - X * sy + z * cy]; };
    // u -1 the bow (left) .. 1 the stern, v 0 the keel .. 1 the rail, side 1 toward us
    const at = (u, v, side, out) => { const f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u < 0 ? 2.1 : 3.2)), 0.7), b = HULL.B * f * Math.pow(v, 0.42 + 0.7 * Math.abs(u) * Math.abs(u)) * (u > 0 ? 1 - 0.12 * u : 1) + 0.03, y = HULL.D * (0.12 * Math.pow(Math.abs(u), 5) + Math.pow(v, 1.35) * (1 + (u < 0 ? 0.36 : 0.26) * u * u)); return put(HULL.L / 2 * (u - 0.09 * v * Math.max(0, -u) + 0.05 * v * Math.max(0, u)), y, side * (b + (out || 0))); };
    const frame = (u, v, side, out) => { const e = 0.01, p = at(u, v, side, out), a = sub(at(u + e, v, side), at(u - e, v, side)), b = sub(at(u, Math.min(1.06, v + e), side), at(u, Math.max(0.002, v - e), side)); let n = nor(cross(a, b)); const o = sub(at(u, v, side, 0.1), at(u, v, side, 0)); if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map((x) => -x); return { p, n, u: nor(a), v: nor(b) }; };
    return { put, at, frame };
  }
  // where the planks are gone (0 whole .. 1 gone)
  const stove = (u, v, side) => { const n = vn(u * 5 + side * 9, v * 4, 3) - 0.5; return side > 0 ? sm(0.6, 0.86, v + 0.42 * Math.exp(-Math.pow((u - 0.16) / 0.26, 2)) + 0.5 * n) : sm(0.62, 0.9, v + 0.18 * Math.sin(u * 5) + 0.6 * n); };
  function* wreck(K, M) {
    const T = K.T, R = rnd(31), H = hullAt(), G = Geo(), O = Geo();
    // keel, stem and sternpost
    { const Q = []; for (let i = 0; i <= 18; i++) { const u = -1 + i / 9, f = H.frame(u * 0.985, 0.004, 1); Q.push({ p: H.at(u, 0, 1, -0.03), n: [0, 1, 0], w: nor(cross(f.u, [0, 1, 0])) }); } board(G, Q, 0.13, 0.16, R, timber(R, 0.8), true); }
    for (const [u, top] of [[-1, 1.2], [1, 1.1]]) { const Q = []; for (let i = 0; i <= 10; i++) { const v = i / 10 * top, p = H.at(u, v, 1, -0.03), q = H.at(u, v + 0.04, 1, -0.03), d = nor(sub(q, p)), w = nor(sub(H.at(u, v, 1, 1), H.at(u, v, 1, 0))); Q.push({ p, n: nor(cross(d, w)), w }); } board(G, Q, 0.12, 0.2, R, timber(R, 0.85), true); }
    yield;
    // the ribs: both sides, most of them to the rail, some snapped
    for (let i = 0; i < 21; i++) for (const side of [-1, 1]) { const u = -0.9 + i * 0.09 + (R() - 0.5) * 0.012, top = side > 0 ? (i > 7 && i < 13 ? 0.62 + 0.5 * R() : 0.86 + 0.26 * R()) : 0.84 + 0.28 * R(), Q = [], lean = (R() - 0.5) * 0.05; for (let j = 0; j <= 12; j++) { const v = 0.02 + (top - 0.02) * j / 12, f = H.frame(u + lean * v * v, v, side, -0.05); Q.push({ p: f.p, n: f.n, w: f.u }); } board(G, Q, 0.072 + 0.02 * R(), 0.1, R, timber(R, 0.86)); if (i % 5 === 4) yield; }
    // the planks: strakes from the keel up, butted, sprung from the ribs where they end
    const NS = 13; for (const side of [1, -1]) for (let s = 0; s < NS; s++) { let u = -0.985; const v0 = (s + 0.5) / NS, a = Math.pow(v0, 0.86); while (u < 0.97) { const len = 0.32 + 0.4 * R(), e = Math.min(0.985, u + len), g = 0.006; let a0 = u + g; const step = 0.055;
        // (runs of it that are still there)
        const run = []; for (let x = u + g; x <= e - g + 1e-6; x += step) { const gone = stove(x, a, side) > 0.32 + 0.45 * R() * 0.6; if (!gone) run.push(x); if ((gone || x + step > e - g) && run.length) { if (run.length > 2) { const w = 1.13 * Math.hypot(...sub(H.at(run[0] * 0.5 + run[run.length - 1] * 0.5, Math.min(1, a + 0.5 / NS), side), H.at(run[0] * 0.5 + run[run.length - 1] * 0.5, Math.max(0.001, a - 0.5 / NS), side))) * 0.93, spr = gone ? 0.05 + 0.14 * R() * R() : 0, sag = (R() - 0.5) * 0.02, m = run.length;
              board(G, run.map((q, j) => { const f = H.frame(q, a, side, 0.012 + 0.018 * R() * 0.2 + spr * Math.pow(j / m, 3)); return { p: add3(f.p, f.v, sag * j / m), n: f.n, w: f.v }; }), w, 0.036, R, timber(R, side > 0 ? 1.08 : 0.92), !gone); } run.length = 0; } } u = e; a0 = 0; } if (s % 2) yield; }
    // the rail, what is left of the deck and its beams
    for (const side of [-1, 1]) for (const [a, b] of side > 0 ? [[-0.97, -0.42], [0.56, 0.98]] : [[-0.97, -0.2], [0.05, 0.98]]) { const Q = []; for (let i = 0; i <= 12; i++) { const f = H.frame(mix(a, b, i / 12), 0.99, side, 0); Q.push({ p: add3(f.p, f.v, 0.03), n: f.v, w: f.n }); } board(G, Q, 0.15, 0.05, R, timber(R, 1.1)); } yield;
    for (const u of [-0.72, -0.5, -0.26, 0.3, 0.52, 0.74]) { const c = R() < 0.35 ? 0.35 : -1, a = H.at(u, 0.78, 1, -0.05), b = H.at(u, 0.78, -1, -0.05), e = c > 0 ? add3(a, sub(b, a), 0.4) : a; board(G, straight(b, c > 0 ? add3(b, sub(a, b), 0.62) : e, 5, null, 0.05), 0.09, 0.1, R, timber(R, 0.8), c < 0); }
    for (let i = 0; i < 11; i++) { const z = -0.85 + i * 0.165; for (const [a, b] of [[-0.84, -0.3], [0.4, 0.86]]) { if (R() < 0.22) continue; const u1 = b - 0.25 * R(), Q = [], f = (u) => { const l = H.at(u, 0.8, 1, -0.06), r = H.at(u, 0.8, -1, -0.06); return add3(l, sub(r, l), (z + 1) / 2); }; if (Math.abs(z) > 0.92) continue; for (let j = 0; j <= 5; j++) { const u = mix(a, u1, j / 5), p = add3(f(u), H.frame(0, 0.9, 1).v, 0.05), w = nor(sub(H.at(u, 0.8, 1), H.at(u, 0.8, -1))), d = nor(sub(f(u + 0.02), f(u))); Q.push({ p, n: nor(cross(w, d)), w }); } board(G, Q, 0.135, 0.03, R, timber(R, 0.95)); } } yield;
    // loose planks and a beam in the shingle about her
    for (const [x, z, a, l, t, w] of [[-0.1, -3.55, 0.35, 1.15, 0.05, 0.15], [0.62, -3.42, -0.18, 0.8, 0.02, 0.13], [4.6, -3.85, 0.12, 1.5, 0.06, 0.15], [5.5, -3.7, -0.5, 0.9, 0.1, 0.13], [1.5, -3.62, 0.9, 0.85, 0.05, 0.12], [6.7, -4.0, 0.3, 1.2, 0.0, 0.14]]) { const y = ground(x, z), d = [Math.cos(a) * l / 2, t, Math.sin(a) * l / 2]; board(G, straight(add3([x, y + 0.03, z], d, -1), add3([x, y + 0.03 + t, z], d, 1), 6, null, 0.03), w, 0.035, R, timber(R, 1.05)); }
    // the mast, gone by the board over the bow, and a spar across it; the shrouds that still hold it
    const m0 = H.put(-0.1, 0.5, 0.1), m1 = [-1.45, 1.95, -4.75], along = (t) => add3(m0, sub(m1, m0), t), mc = timber(R, 0.95), SP = []; for (let i = 0; i <= 16; i++) { const t = i / 16, p = along(t); p[1] -= 0.05 * Math.sin(t * PI); SP.push(p); } spar(G, SP, (t) => mix(0.085, 0.05, t), 12, mc, 0.12);
    for (const t of [0.12, 0.3, 0.62]) spar(O, [along(t), along(t + 0.025)].map((p) => { p[1] -= 0.05 * Math.sin(t * PI); return p; }), () => mix(0.09, 0.056, t), 12, () => [0.22, 0.2, 0.17], 0, [0.05, 0.05]);   // (its hoops)
    const y0 = add3(along(0.7), [0.1, 0.66, 0.42], 1), y1 = add3(along(0.7), [-0.12, -0.86, -0.4], 1); spar(G, straight(y0, y1, 8, [0, 0, 1], 0.03).map((q) => q.p), (t) => 0.024 + 0.02 * Math.sin(t * PI), 9, mc, 0.1); yield;
    const hemp = () => [0.42, 0.37, 0.28], RP = (a, b, s, r) => spar(O, rope(a, b, s, 12), () => r || 0.0075, 5, hemp, 0, [0.03, 0.06]);
    const top = along(0.84); for (const [u, s] of [[0.32, 0.05], [0.46, 0.08], [0.6, 0.06]]) RP(top, H.at(u, 0.99, -1), s); for (const [u, s] of [[-0.62, 0.02], [-0.5, 0.05], [-0.38, 0.04]]) RP(top, H.at(u, 0.99, -1), s); RP(along(0.98), H.at(-1, 1.18, 1), 0.12); RP(y0, along(0.95), 0.02); RP(y1, [-0.75, ground(-0.75, -3.95) + 0.01, -3.95], 0.1);
    RP(H.at(-0.55, 0.98, 1), [0.55, ground(0.55, -3.3) + 0.01, -3.3], 0.12, 0.011); RP([0.55, ground(0.55, -3.3) + 0.012, -3.3], [-0.55, ground(-0.55, -2.95) + 0.012, -2.95], 0, 0.011);
    { let a = [0, 0, 0]; const u = [-0.62, -0.38], l = (e, t) => add3(top, sub(H.at(e, 0.99, -1), top), t); for (let i = 0; i < 9; i++) { const t = 0.2 + i * 0.085; if (i === 4) continue; a = l(u[0], t); const b = l(u[1], t); a[1] -= 0.06 * t * (1 - t) * 3; b[1] -= 0.12 * t * (1 - t) * 3; spar(O, [a, b], () => 0.0055, 4, hemp, 0, [0.03, 0.06]); } } yield;
    const a = wind(G).mesh(T, M.wood, 'coast:wreck'); K.add(a, { cast: true }); yield; const b = wind(O).mesh(T, M.rope, 'coast:rigging'); K.add(b, { cast: true }); yield;
    // the torn sail, hanging from the mast
    K.add(sail(K, along), { cast: false }); yield;
  }
  function sail(K, along) {
    const T = K.T, W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), R = rnd(8), d = x.createImageData(W, H), nz = PIX.noise.d;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i / W, v = j / H, n = nz[((j * 2 & 511) * 512 + (i & 511)) * 4] / 255, f = nz[((j * 3 & 511) * 512 + (i * 2 & 511)) * 4 + 1] / 255, l = nz[((j & 511) * 512 + (i & 511)) * 4 + 3] / 255, seam = Math.abs((u * 9) % 1 - 0.5) > 0.485 ? 0.8 : 1;
      const len = 0.42 + 0.4 * Math.sin(u * 2.7 + 0.2) + 0.55 * (vn(u * 9, 1, 2) - 0.5) + 0.35 * (vn(u * 34, 4, 2) - 0.5) + 0.12 * (f - 0.5), hole = l * 0.7 + n * 0.3 > 0.80 - 0.12 * v, on = v < len && !hole; const k = (0.62 + 0.26 * n + 0.14 * (f - 0.5)) * seam * (1 - 0.28 * sm(len - 0.2, len, v)); d.data.set([146 * k, 139 * k, 122 * k, on ? 255 : 0], (j * W + i) * 4); }
    x.putImageData(d, 0, 0); void R; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; K.upload(t);
    const nu = 40, nv = 16, P = [], V = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = along(0.27 + 0.66 * u); P.push(p[0] + 0.1 * v * Math.sin(u * 5), p[1] - 0.05 * Math.sin((0.27 + 0.66 * u) * PI) - 0.03 - v * 0.8, p[2] + 0.07 + 0.09 * v * Math.sin(u * 13 + v * 2)); V.push(u, 1 - v); if (i && j) { const a = j * (nu + 1) + i; I.push(a - nu - 2, a - 1, a, a - nu - 2, a, a - nu - 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new T.MeshStandardMaterial({ map: t, alphaTest: 0.5, alphaToCoverage: true, side: T.DoubleSide, roughness: 0.95, metalness: 0 });
    m.onBeforeCompile = (s) => { s.uniforms.uT = CLOCK; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float v = 1.0 - uv.y, g = 0.7 + 0.5*sin(uT*0.43) + 0.3*sin(uT*1.1 + uv.x*3.0); transformed += vec3(0.10*v*v*g, 0.05*v*v*g, 0.10*v*sin(uT*1.9 - v*3.2 + uv.x*7.0) + 0.035*v*sin(uT*4.3 - v*7.0 + uv.x*19.0)); }')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal.x += 0.55*cos(uT*1.9 - (1.0 - uv.y)*3.2 + uv.x*7.0)*(1.0 - uv.y);'); }; m.customProgramCacheKey = () => 'afkCoastSail';
    const me = new T.Mesh(g, m); me.name = 'coast:sail'; return me;
  }

  // ------------------------------------------------------------------ the groyne: posts in a row out into the water, eaten away at the tide, boards between the first of them
  const POSTS = []; for (let i = 0; i < 12; i++) { const t = i / 11; POSTS.push([mix(-2.75, -4.7, t) + 0.05 * Math.sin(i * 7), mix(-2.15, -8.2, t)]); }
  function* groyne(K, M) {
    const R = rnd(52), G = Geo(), T = K.T; let was = null; POSTS.forEach(([x, z], i) => { const y = ground(x, z), h = Math.max(0.46 - 0.012 * i, -0.02 - y) + 0.16 * R(), a = [(R() - 0.5) * 0.09, (R() - 0.5) * 0.09], P = []; for (let j = 0; j <= 9; j++) { const t = j / 9; P.push([x + a[0] * t, y - 0.1 + (h + 0.1) * t, z + a[1] * t]); } const c = timber(R, 0.8); spar(G, P, (t) => 0.062 * (1 - 0.34 * Math.exp(-Math.pow((t - 0.42) / 0.16, 2))) * (t > 0.94 ? 0.78 : 1), 11, (p) => c(p), 0.5);
      if (was && i < 5) for (let k = 0; k < 3; k++) { if (R() < 0.16) continue; const q = [x, y + 0.06 + 0.115 * k, z], b = [was[0], was[1] + 0.06 + 0.115 * k, was[2]]; board(G, straight(add3(b, [0.055, 0, 0], 1), add3(q, [0.055, (R() - 0.5) * 0.04, 0], 1), 4, [1, 0, 0]), 0.1, 0.03, R, timber(R, 0.75)); } was = [x, y, z]; }); yield;
    K.add(wind(G).mesh(T, M.wood, 'coast:groyne'), { cast: true }); yield;
    // weed hanging on them
    const L = []; for (const [x, z] of POSTS) for (let k = 0; k < 7; k++) { const a = R() * 6.28; L.push([x + Math.cos(a) * 0.066, ground(x, z) + 0.16 + 0.14 * R(), z + Math.sin(a) * 0.066, 0.12 + 0.12 * R()]); } K.hang({ kind: 'weed', pts: L, w: 0.12, col: [0.075, 0.05, 0.03], seed: 87 }); yield;
  }

  // ------------------------------------------------------------------ what the tide left: kelp in tangles along its highest line, driftwood, a net, shells
  function kelp(G, x, z, a, l, w, R, col) {
    const n = 14, bend = (R() - 0.5) * 3, ph = R() * 6; let was = -1, px = x, pz = z; for (let i = 0; i <= n; i++) { const t = i / n, g = a + bend * t + 0.5 * Math.sin(t * 5 + ph), ww = w * Math.sin(PI * Math.pow(0.06 + 0.92 * t, 0.7)) * (0.8 + 0.3 * Math.sin(t * 23 + ph)), nx = -Math.sin(g), nz = Math.cos(g), y = ground(px, pz) + 0.007 + 0.014 * Math.abs(Math.sin(t * 9 + ph)), r = 0.006 * Math.sin(t * 31 + ph);
      const k = 0.26 + 0.3 * vn(t * 7, ph, 1), c = col.map((q) => q * k), e = G.pt([px + nx * ww, y + 0.004 + r, pz + nz * ww], [0, 1, 0], [0, t * 3], c); G.pt([px, y + 0.008, pz], [0, 1, 0], [0.5, t * 3], c.map((q) => q * 0.8)); G.pt([px - nx * ww, y + 0.004 - r, pz - nz * ww], [0, 1, 0], [1, t * 3], c);
      if (was >= 0) G.I.push(was, was + 1, e + 1, was, e + 1, e, was + 1, was + 2, e + 2, was + 1, e + 2, e + 1); was = e; px += Math.cos(g) * l / n; pz += Math.sin(g) * l / n; }
  }
  function* wrack(K, M) {
    const T = K.T, R = rnd(63), G = Geo(); G.smooth = true; const D = [[0.105, 0.075, 0.022], [0.075, 0.05, 0.018], [0.13, 0.1, 0.035], [0.05, 0.045, 0.02], [0.085, 0.085, 0.03]];
    const line = (x) => edge(x) + 0.98 + 0.1 * Math.sin(x * 1.6 + 2) + 0.05 * Math.sin(x * 4.1), free = (x, z) => !(x > -1.4 && x < 3.0 && z > -1.45);
    for (let i = 0; i < K.n(430); i++) { const x = -7 + 16 * R(), h = Math.pow(vn(x * 1.35, 4, 1), 2) * 2.2; if (R() > h) continue; const z = line(x) + (R() - 0.5) * (0.1 + 0.28 * h); if (!free(x, z)) continue; kelp(G, x, z, R() * 6.28, 0.12 + 0.36 * R(), 0.008 + 0.014 * R(), R, D[(R() * 5) | 0]); if (i % 60 === 59) yield; }
    // (a few strands thrown further up, none under the fighters)
    for (let i = 0; i < 26; i++) { const x = -6 + 14 * R(), z = -1.9 + 5.2 * R(); if (x > -1.3 && x < 3.4 && z > -1.3 && z < 1.0) continue; kelp(G, x, z, R() * 6.28, 0.14 + 0.25 * R(), 0.007 + 0.009 * R(), R, D[(R() * 5) | 0]); } yield;
    for (const [x, z] of [[-2.05, -1.62], [3.35, -2.05], [0.35, -1.95], [4.9, -2.35]]) for (let k = 0; k < 24; k++) { const a = R() * 6.28, r = 0.2 * Math.sqrt(R()); kelp(G, x + Math.cos(a) * r * 1.6, z + Math.sin(a) * r * 0.7, R() * 6.28, 0.18 + 0.3 * R(), 0.01 + 0.014 * R(), R, D[(R() * 5) | 0]); } yield;
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); K.add(G.mesh(T, m, 'coast:kelp'), { cast: true }); yield;
    // driftwood, bleached: a trunk with the stubs of its roots, a branch, sticks
    const W = Geo(), pale = () => { const j = 1.15 + 0.35 * R(); return (p) => { const n = fb(p[0] * 6, p[1] * 6, p[2] * 6, 3), y = p[1] - ground(p[0], p[2]), k = j * (0.62 + 0.7 * n) * (0.6 + 0.4 * sm(0, 0.09, y)); return [k, k * 0.95, k * 0.86]; }; };
    const limb = (x, z, a, l, r0, r1, y0, y1, bend) => { const P = [], ph = R() * 6; for (let i = 0; i <= 12; i++) { const t = i / 12, g = a + bend * t, px = x + Math.cos(g) * l * t, pz = z + Math.sin(g) * l * t; P.push([px, ground(px, pz) + mix(y0, y1, t) + 0.03 * Math.sin(t * 7 + ph), pz]); } spar(W, P, (t) => mix(r0, r1, t), 10, pale(), 0.7); return P; };
    { const P = limb(4.35, -1.95, 0.12, 1.5, 0.085, 0.04, 0.05, 0.05, 0.25), q = P[0]; for (const [a, e, l] of [[2.6, 0.5, 0.26], [3.5, 0.9, 0.2], [4.2, 0.2, 0.24], [2.0, 0.05, 0.2]]) spar(W, [q, add3(q, [Math.cos(a) * l * 0.6, e * l * 0.7, Math.sin(a) * l * 0.6], 1), add3(q, [Math.cos(a + 0.3) * l, e * l, Math.sin(a + 0.3) * l], 1)], (t) => mix(0.045, 0.008, t), 8, pale(), 0.6); const s = P[7]; spar(W, [s, add3(s, [0.09, 0.16, 0.05], 1), add3(s, [0.24, 0.27, 0.02], 1)], (t) => mix(0.028, 0.006, t), 7, pale(), 0.5); }
    limb(-3.6, -1.15, -0.5, 0.75, 0.035, 0.012, 0.03, 0.04, 0.6); for (let i = 0; i < 15; i++) { const x = -5.5 + 13 * R(), z = line(x) + (R() - 0.35) * 0.4; if (free(x, z)) limb(x, z, R() * 6.28, 0.12 + 0.25 * R(), 0.012, 0.005, 0.012, 0.012, 0.5 * R()); } yield;
    K.add(wind(W).mesh(T, M.wood, 'coast:driftwood'), { cast: true }); yield;
    // a net over the end of the groyne's boards, its corks; a coil of rope
    const N = Geo(), hem = () => [0.3, 0.34, 0.3], X0 = -2.55, Z0 = -2.0, nt = (i, j) => { const u = i / 13, v = j / 8, x = X0 + 0.95 * u - 0.12 * Math.sin(v * 5), z = Z0 + 0.1 + 0.42 * v + 0.08 * Math.sin(u * 7 + v), hu = 0.05 * vn(u * 5, v * 4, 1); return [x + 0.04 * Math.sin(i * 1.7 + j), ground(x, z) + 0.008 + hu, z + 0.03 * Math.sin(j * 2.3 + i)]; };
    for (let j = 0; j <= 8; j++) spar(N, Array.from({ length: 14 }, (_, i) => nt(i, j)), () => 0.0032, 4, hem, 0, [0.03, 0.06]); for (let i = 0; i <= 13; i++) spar(N, Array.from({ length: 9 }, (_, j) => nt(i, j)), () => 0.0032, 4, hem, 0, [0.03, 0.06]);
    for (let i = 0; i <= 13; i += 2) { const p = nt(i, 0); spar(N, [add3(p, [-0.03, 0.018, 0], 1), add3(p, [-0.02, 0.018, 0], 1), add3(p, [0.02, 0.018, 0], 1), add3(p, [0.03, 0.018, 0], 1)], (t) => 0.012 + 0.012 * Math.sin(t * PI), 8, () => [0.4, 0.32, 0.22], 0.3); }
    { const P = [], cx = 3.95, cz = -2.55; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * 6.28 * 5.2, r = 0.1 + 0.035 * Math.sin(t * 9) + (t > 0.93 ? (t - 0.93) * 3 : 0); P.push([cx + Math.cos(a) * r, ground(cx, cz) + 0.012 + 0.055 * t * (t > 0.93 ? 1 - (t - 0.93) * 11 : 1), cz + Math.sin(a) * r * 0.9]); } spar(N, P, () => 0.0105, 6, () => [0.5, 0.44, 0.33], 0, [0.03, 0.06]); } yield;
    K.add(wind(N).mesh(T, M.rope, 'coast:net'), { cast: true }); yield;
    // shells: ribbed fans, some on their backs
    const Q = Geo(); Q.smooth = true; for (let i = 0; i < K.n(80); i++) { const x = -5 + 12 * R(), z = R() < 0.6 ? line(x) + (R() - 0.3) * 0.5 : -1.2 + 4 * R(); if (x > -1 && x < 2.8 && z > -1.2 && z < 0.9 && R() < 0.8) continue; const r = 0.011 + 0.016 * R(), a = R() * 6.28, y = ground(x, z) + 0.006, k = 0.75 + 0.4 * R(), c = R() < 0.3 ? [0.62 * k, 0.45 * k, 0.38 * k] : [0.8 * k, 0.77 * k, 0.7 * k], o = Q.pt([x, y + 0.002, z], [0, 1, 0], [0, 0], c.map((q) => q * 0.7)); for (let s = 1; s < 3; s++) for (let j = 0; j <= 14; j++) { const g = a + (j / 14 - 0.5) * 2.5, e = r * s / 2 * (1 + 0.05 * (j % 2)), h = Math.sin(s / 2 * 2.4) * 0.5 * r + (j % 2) * 0.0012; const w = Q.pt([x + Math.cos(g) * e, y + h, z + Math.sin(g) * e], [0, 1, 0], [0, 0], c.map((q) => q * (j % 2 ? 1.08 : 0.86))); if (j) { if (s === 1) Q.I.push(o, w, w - 1); else Q.I.push(w - 16, w - 15, w, w - 16, w, w - 1); } } }
    K.add(Q.mesh(T, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.DoubleSide }), 'coast:shells'), { cast: false }); yield;
  }

  // ------------------------------------------------------------------ the beach
  function* beach(K) {
    const T = K.T, S = yield* shinglePix(), A = texOf(T, S.col, S.n, true, 6), B = texOf(T, S.nrm, S.n, false, 4); K.upload(A); yield; K.upload(B); yield;
    const g = new T.PlaneGeometry(1, 1, 150, 110), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = 0.5 - P.getY(i), x = 0.8 + 26 * u * (0.45 + 0.55 * u * u), z = -9.5 + 33.5 * (v < 0.72 ? v * 0.42 / 0.72 : 0.42 + (v - 0.72) * 0.58 / 0.28); P.setXYZ(i, x, ground(x, z) + (z > 0.9 || z < -1.5 || x < -2.3 || x > 3.4 ? 0.02 * (fb(x * 0.9, 1, z * 0.9, 2) - 0.375) * Math.min(1, Math.max(0, z - 0.9, -1.5 - z, -2.3 - x, x - 3.4) * 2) : 0), z); } g.computeVertexNormals(); g.computeBoundingSphere(); yield;
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }); m.coastA = A; m.coastB = B;   // (named on the material: freed with it)
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, FLOOD.u, { uT: CLOCK, uN: { value: K.coast.noise }, uA: { value: A }, uB: { value: B } });
      s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vW = position;');
      s.fragmentShader = 'varying vec3 vW; uniform sampler2D uA, uB; vec3 gN; float gWet, gFilm, gAo, gSand;\n' + GLSL().replace('uniform float uT; uniform sampler2D uN;', 'uniform float uT; uniform sampler2D uN;') + s.fragmentShader
        .replace('#include <map_fragment>', `{
          vec2 p = vW.xz; float s0 = seaward(p), big = texture2D(uN, p*0.045 + 0.2).r, md = texture2D(uN, p*0.19).r, fi = texture2D(uN, p*1.7).g, gr = texture2D(uN, p*9.0).g;
          // two layings of the same stones, turned, one or the other by patches: it never shows that they repeat
          vec2 u1 = mat2(0.94, 0.34, -0.34, 0.94)*p/1.55, u2 = mat2(-0.42, 0.91, -0.91, -0.42)*p/1.9 + 0.37; float pick = smoothstep(0.44, 0.56, texture2D(uN, p*0.11 + 0.6).a + 0.25*(fi - 0.5));
          vec4 a = mix(texture2D(uA, u1), texture2D(uA, u2), pick), b1 = texture2D(uB, u1), b2 = texture2D(uB, u2); vec2 n1 = b1.rg*2.0 - 1.0, n2 = b2.rg*2.0 - 1.0; n1 = vec2(0.94*n1.x - 0.0 + 0.34*n1.y, -0.34*n1.x + 0.94*n1.y); n2 = vec2(-0.42*n2.x + 0.91*n2.y, -0.91*n2.x - 0.42*n2.y); vec2 n = mix(n1, n2, pick); float ao = mix(b1.b, b2.b, pick), gls = mix(b1.a, b2.a, pick);
          // the sand they lie in: over the small ones here, between the large ones there; a belt of it where the water runs, shingle over it
          float lv = 0.17 + 0.62*(md - 0.45) + 0.55*(big - 0.45) + 0.05*(fi - 0.5) + 0.12*smoothstep(-1.0, 0.1, s0) - 0.13*smoothstep(0.7, 2.2, p.y); gSand = smoothstep(-0.03, 0.05, lv - a.a);
          float rip = sin(s0*34.0 + 5.0*md + 3.0*sin(p.x*1.1)); vec3 sand = vec3(0.175, 0.152, 0.122)*(0.80 + 0.28*gr + 0.22*(fi - 0.5) + 0.05*rip); vec3 st = a.rgb*(0.54 + 0.3*md)*(0.72 + 0.56*gr);
          float shade = 1.0 - 0.45*gSand*smoothstep(0.10, 0.0, lv - a.a); vec3 c = mix(st, sand*shade, gSand); gAo = mix(mix(0.5, 1.0, ao), 1.0, gSand);
          // wet: what the last waves reached, drying; the damp of the ebb above it; pale and dry toward us
          float k0 = floor(uT/PER), up = -0.3, film = 0.0, line = 0.0; if (s0 > -1.5) for (int i = -4; i < 2; i++) { float k = k0 + float(i), t = tau(k, p.x) + 0.25; if (t < 0.0) continue; float r = reach(k, p.x), q = min(t/1.5, 1.0), f = -0.3 + (r + 0.3)*(1.0 - (1.0 - q)*(1.0 - q)); up = max(up, f - 0.012*max(0.0, t - 1.5)); float in0 = smoothstep(-0.02, 0.03, s0 + f + 0.03*(fi - 0.5)); film = max(film, in0*exp(-max(0.0, t - 3.0)/3.2)); line = max(line, exp(-sq((s0 + f - 0.012 + 0.05*(fi - 0.5))/0.014))*step(1.5, t)*exp(-(t - 1.5)/2.6)); }
          float reached = smoothstep(-0.03, 0.05, s0 + up + 0.05*(fi - 0.5)), damp = 1.0 - smoothstep(-0.3, 2.0, p.y + 1.5*(md - 0.45) + 1.2*(big - 0.45)); gWet = max(reached, 0.86*damp); gFilm = film;
          // (what the flood left: soaked, a film that drains into the shingle, longest where the sand lies bare)
          if (uFd.y > 0.0) { gWet = max(gWet, smoothstep(0.0, 0.35, uFd.y - 0.25*(md - 0.5) - 0.12*(fi - 0.5))); gFilm = film = max(film, smoothstep(0.55, 1.0, uFd.y + 0.25*(gSand - 0.6) + 0.2*(md - 0.5))*0.5); }
          c *= mix(vec3(1.12, 1.10, 1.06), vec3(0.25, 0.26, 0.27), gWet); float foam = line*smoothstep(0.45, 0.75, texture2D(uN, p*1.3).b + 0.25); c = mix(c, vec3(0.42, 0.44, 0.43), clamp(foam, 0.0, 0.85));
          c *= gAo; diffuseColor.rgb = c; float k = mix(0.85, 0.22, gSand)*(1.0 - 0.75*film); gN = normalize(vec3(n.x*k + 0.10*gSand*(gr - 0.5)*(1.0 - film), 1.0, n.y*k + 0.05*gSand*cos(s0*34.0 + 5.0*md)*(1.0 - film))); gls = gls;
          roughnessFactorC = mix(0.96, mix(0.84 - 0.22*gls, 0.8, gSand), gWet); }`)
        .replace('void main() {', 'float roughnessFactorC = 0.9;\nvoid main() {')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = roughnessFactorC;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  { vec3 up = inverseTransformDirection(normal, viewMatrix); normal = normalize((viewMatrix*vec4(normalize(gN + vec3(up.x, 0.0, up.z)), 0.0)).xyz); }')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (gFilm > 0.01 || gWet > 0.3) { vec3 W = normalize(vW - cameraPosition), g = normalize(mix(gN, vec3(0.0, 1.0, 0.0), 0.55 + 0.4*gFilm)); float fr = 0.025 + 0.975*pow(1.0 - dt(dot(g, -W)), 5.0); vec3 R = reflect(W, g); R.y = abs(R.y) + 0.05; totalEmissiveRadiance += sky(normalize(R), 0.7)*fr*gAo*(gWet*gWet*0.13 + 0.55*gFilm); }`); };
    m.customProgramCacheKey = () => 'afkCoastBeach'; const me = new T.Mesh(g, m); me.name = 'coast:beach'; K.add(me, { receive: true }); yield;
  }
  // stones that stand out of it: round, some half sunk; the larger ones out of the fighters' way
  function* stones(K) {
    const T = K.T, R = rnd(91), dark = new T.Color(), Q = new T.Quaternion(), E = new T.Euler(), X = new T.Matrix4(), V = new T.Vector3(), F = new T.Vector3(); const COL = [[0.34, 0.34, 0.335], [0.27, 0.29, 0.31], [0.42, 0.39, 0.35], [0.2, 0.21, 0.225], [0.45, 0.42, 0.36], [0.36, 0.31, 0.27], [0.56, 0.55, 0.52]];
    const m = new T.MeshStandardMaterial({ vertexColors: false, roughness: 0.62, metalness: 0 }); m.onBeforeCompile = (s) => { s.uniforms.uN = { value: K.coast.noise }; s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vO = position + vec3(instanceMatrix[3].x*3.0, 0.0, instanceMatrix[3].z*3.0);'); s.fragmentShader = 'varying vec3 vO; uniform sampler2D uN;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { float a = texture2D(uN, vO.xy*0.35 + vO.z*0.21).g, b = texture2D(uN, vO.zy*0.13 + vO.x*0.2).r; float s = texture2D(uN, vO.xz*0.9 + vO.y*0.4).g; diffuseColor.rgb *= (0.2 + 0.7*a + 0.5*b)*(0.45 + 0.9*s); }'); }; m.customProgramCacheKey = () => 'afkCoastStone';
    for (let kind = 0; kind < 3; kind++) {
      const g = new T.IcosahedronGeometry(1, 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).normalize(); const k = 0.74 + 0.55 * fb(V.x * 1.1 + kind * 7, V.y * 1.1, V.z * 1.1, 2) + 0.05 * vn(V.x * 5, V.y * 5 + kind, V.z * 5), e = 0.86; V.set(Math.sign(V.x) * Math.pow(Math.abs(V.x), e), Math.sign(V.y) * Math.pow(Math.abs(V.y), e), Math.sign(V.z) * Math.pow(Math.abs(V.z), e)).multiplyScalar(k); P.setXYZ(i, V.x, V.y, V.z); }
      // (welded, so that it is round)
      const N = new Float32Array(P.count * 3), H = new Map(); g.computeVertexNormals(); const n0 = g.attributes.normal, key = (i) => Math.round(P.getX(i) * 400) + ',' + Math.round(P.getY(i) * 400) + ',' + Math.round(P.getZ(i) * 400); for (let i = 0; i < P.count; i++) { const k = key(i), v = H.get(k) || [0, 0, 0]; v[0] += n0.getX(i); v[1] += n0.getY(i); v[2] += n0.getZ(i); H.set(k, v); } for (let i = 0; i < P.count; i++) N.set(nor(H.get(key(i))), i * 3); g.setAttribute('normal', new T.BufferAttribute(N, 3)); yield;
      const L = [], want = K.n(kind === 0 ? 150 : 420); for (let i = 0; i < want * 3 && L.length < want; i++) { const x = -8 + 18 * R(), z = R() < 0.7 ? -3.4 + 3.4 * R() : 0.4 + 3.4 * R(), lane = x > -1.7 && x < 3.3 && z > -1.25 && z < 1.25; let r = kind === 0 ? 0.03 + 0.07 * Math.pow(R(), 2.5) : 0.01 + 0.022 * R() * R(); if (R() > 0.25 + 1.3 * Math.pow(vn(x * 0.9, 8, z * 1.1), 2)) continue; if (lane) { if (kind === 0) continue; r = Math.min(r, 0.016); } if (kind === 0 && (z > 0.9 && x > -3.4 && x < 4.6 || Math.hypot(x - 0.2, z + 1.5) < 0.9)) continue; L.push([x, z, r]); }
      const I = new T.InstancedMesh(g, m, L.length); L.forEach(([x, z, r], i) => { E.set((R() - 0.5) * 0.5, R() * 6.28, (R() - 0.5) * 0.5); Q.setFromEuler(E); F.set(r * (0.85 + 0.4 * R()), r * (0.5 + 0.22 * R()), r * (0.75 + 0.3 * R())); X.compose(V.set(x, ground(x, z) + r * (0.12 + 0.2 * R()), z), Q, F); I.setMatrixAt(i, X); const c = COL[(R() * COL.length) | 0], wet = 1 - sm(-1.2, 1.3, z + 0.6 * (R() - 0.5)), k = (0.8 + 0.4 * R()) * mix(1.05, 0.46, wet); I.setColorAt(i, dark.setRGB(c[0] * k, c[1] * k, c[2] * k)); });
      I.name = 'coast:stones'; I.frustumCulled = false; K.add(I, { cast: kind === 0 }); yield;
    }
  }

  // ------------------------------------------------------------------ rock out at sea, in the haze. list: { stack: [x, z, r, h, seed] } or { cliff: [[x, z, h] ...], seed }; { far: Geo } a ready thing
  function* rocks(K, list, o) {
    const T = K.T, G = Geo(), base = [0.082, 0.088, 0.094], tone = (x, y, z, up, h) => { const st = vn(3, y * 5.5 + 0.35 * x * 0.4 + 0.6 * vn(x * 0.5, y, z * 0.5), 9), k = 0.72 + 0.7 * st * vn(x * 0.7, y * 1.5, z * 0.7) + 0.25 * vn(x * 2, y * 3, z * 2), white = sm(0.55, 0.9, up) * 0.55 * sm(0.5, 1.4, y); const wet = 1 - sm(-0.05, 0.45, y - 0.2 * vn(x, 0, z)); return [0, 1, 2].map((i) => mix(base[i] * k * mix(1, 0.4, wet), [0.24, 0.245, 0.22][i], h ? 0 : white)); };
    for (const q of list) {
      if (q.stack) { const [cx, cz, r, h, sd] = q.stack, na = 56, nh = 36, g0 = G.P.length / 3; for (let j = 0; j <= nh; j++) { const v = j / nh, y = -0.3 + (h + 0.3) * Math.min(1, v * 1.12), cap = v > 0.893 ? 1 - (v - 0.893) / 0.107 : 1; for (let i = 0; i <= na; i++) { const a = (i % na) / na * 2 * PI, ca = Math.cos(a), sa = Math.sin(a), col = 0.5 * fb(ca * 2.1 + sd, y * 0.45, sa * 2.1, 3) + 0.42 * Math.abs(vn(ca * 4 + sd, y * 0.8, sa * 4) - 0.5), lay = 0.14 * (vn(sd, y * 5.2 + ca * 0.4, 5) - 0.5), rr = r * (1.12 - 0.42 * y / h + 0.55 * (col - 0.3) + lay + 0.25 * Math.exp(-Math.max(0, y) * 5)) * (0.02 + 0.98 * Math.sqrt(Math.max(0, cap))); const x = cx + ca * rr + 0.12 * h * v * v * Math.sin(sd), z = cz + sa * rr, Y = y + (cap < 1 ? 0.2 * r * (1 - cap) * vn(ca * 2 + sd, 1, sa * 2) : 0) + 0.3 * r * v * (vn(ca * 1.5 + sd, 4, sa * 1.5) - 0.5); G.pt([x, Y, z], [0, 1, 0], [0, 0], tone(x, Y, z, 1 - cap)); if (i && j) { const w = g0 + j * (na + 1) + i; G.I.push(w - na - 2, w - 1, w, w - na - 2, w, w - na - 1); } } if (j % 12 === 11) yield; } }
      if (q.cliff) { const L = q.cliff, nu = 150, nv = 40, g0 = G.P.length / 3, at = (t) => { const f = t * (L.length - 1), i = Math.min(L.length - 2, Math.floor(f)), u = f - i; return [0, 1, 2].map((k) => mix(L[i][k], L[i + 1][k], u)); };
        for (let j = 0; j <= nv; j++) { for (let i = 0; i <= nu; i++) { const t = i / nu, [px, pz, h0] = at(t), a = at(Math.max(0, t - 0.01)), b = at(Math.min(1, t + 0.01)), d = nor([b[0] - a[0], 0, b[1] - a[1]]), n = [d[2], 0, -d[0]], h = h0 * (0.86 + 0.3 * fb(px * 0.25, q.seed, 1, 3)), v = j / nv, wall = Math.min(1, v / 0.82), y = -0.3 + (h + 0.3) * wall + (v > 0.82 ? (v - 0.82) * 2.2 : 0), bay = 2.6 * (fb(px * 0.22 + q.seed, y * 0.05, pz * 0.22, 4) - 0.47) + 1.1 * Math.abs(vn(px * 0.9, y * 0.18, 7) - 0.5), lay = 0.34 * (vn(q.seed, y * 3.1 + px * 0.13, 5) - 0.5), back = 0.30 * y + (v > 0.82 ? (v - 0.82) * 30 : 0) - 0.7 * Math.exp(-Math.max(0, y) * 2.2) - bay - lay; const x = px - n[0] * back, z = pz - n[2] * back, grass = sm(0.8, 0.86, v); const c = tone(x, y, z, 0, true); G.pt([x, y, z], [0, 1, 0], [0, 0], c.map((k, m) => mix(k, [0.062, 0.072, 0.036][m], grass))); if (i && j) { const w = g0 + j * (nu + 1) + i; G.I.push(w - nu - 2, w - 1, w, w - nu - 2, w, w - nu - 1); } } if (j % 8 === 7) yield; } }
      if (q.far) { const F = q.far, g0 = G.P.length / 3; for (const k of ['P', 'N', 'V', 'C']) for (const v of F[k]) G[k].push(v); for (const i of F.I) G.I.push(i + g0); }
    }
    G.smooth = true; const m = new T.ShaderMaterial({ uniforms: { uT: CLOCK, uN: { value: K.coast.noise } }, side: T.DoubleSide, vertexShader: 'attribute vec3 color; varying vec3 vP, vN, vC; void main() { vP = position; vN = normal; vC = color; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }',
      fragmentShader: GLSL(o && o.glsl) + `varying vec3 vP, vN, vC; float high(vec2 q) { return abs(texture2D(uN, q*vec2(0.055, 0.042)).r - 0.5)*2.2 + abs(texture2D(uN, q*vec2(0.21, 0.13) + 0.3).a - 0.5)*0.75 + abs(texture2D(uN, q*vec2(0.24, 0.17)).g - 0.5)*0.5 + texture2D(uN, vec2(q.x*0.012, q.y*0.19)).g*0.35; }
        void main() { vec3 n = normalize(vN); if (dot(n, cameraPosition - vP) < 0.0) n = -n; float a = texture2D(uN, vec2(vP.x + vP.z, vP.y*2.6)*0.16).g, b = texture2D(uN, vec2(vP.x*0.7 - vP.z, vP.y)*0.05).r, j = texture2D(uN, vec2((vP.x + vP.z)*0.42, vP.y*0.09)).b;
          vec3 tn = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-4, 0.0, 0.0)); vec2 q = vec2(dot(vP.xz, vec2(1.0, 0.8)), vP.y); float h0 = high(q), hu = high(q + vec2(0.07, 0.0)), hv = high(q + vec2(0.0, 0.07)); n = normalize(n - 0.42*((hu - h0)/0.07*tn + (hv - h0)/0.07*vec3(0.0, 1.0, 0.0))*(1.0 - 0.6*n.y));
          vec3 c = vC*(0.25 + 0.85*a + 0.75*b - 0.55*j); float l = 0.50 + 0.40*n.y + 0.85*max(0.0, dot(n, normalize(vec3(0.75, 0.35, 0.35)))); gl_FragColor = vec4(haze(c*l*1.25, vP, 0.0098), 1.0);` + END + '}' });
    const me = G.mesh(T, m, 'coast:rocks'); me.frustumCulled = false; K.add(me, { receive: false }); yield;
  }
  // a ship lost further out: her ribs, two masts, a yard
  function lostShip(x, z, k) {
    const G = Geo(), D = () => [0.05, 0.047, 0.043], P = (a, b, c) => [x + a * k, b * k, z + c * k], bar = (a, b, r) => spar(G, straight(a, b, 4, null, 0).map((q) => q.p), (t) => r * k * (1 - 0.4 * t), 6, D, 0);
    for (let i = 0; i < 12; i++) { const t = i / 11, X = -1.7 + 3.2 * t, h = 0.62 + 0.4 * Math.pow(Math.abs(t - 0.45) * 2, 2) + 0.12 * Math.sin(i * 5); bar(P(X, -0.4, -0.3), P(X - 0.1, h, -0.45), 0.045); if (i % 3) bar(P(X, -0.4, 0.3), P(X - 0.05, h * 0.72, 0.42), 0.045); }
    for (let j = 0; j < 4; j++) bar(P(-1.75, 0.02 + j * 0.13, 0.4), P(-0.3 + 0.25 * j * (j % 2 ? -1 : 1), -0.02 + j * 0.13, 0.42), 0.075); for (let j = 0; j < 4; j++) bar(P(0.5 + 0.2 * j, 0.0 + j * 0.13, 0.4), P(1.6, 0.1 + j * 0.13, 0.4), 0.075);
    bar(P(-1.6, 0.5, 0), P(-2.6, 0.95, 0), 0.05); bar(P(-0.7, -0.3, 0), P(-0.15, 2.7, 0.1), 0.06); bar(P(0.75, -0.3, 0), P(1.35, 2.0, 0), 0.06); bar(P(-0.95, 1.95, 0.05), P(0.55, 1.55, 0.1), 0.035); bar(P(-0.17, 2.55, 0.1), P(-1.7, 0.6, 0), 0.012); bar(P(-0.17, 2.55, 0.1), P(1.2, 1.7, 0), 0.012); return G;
  }

  // ------------------------------------------------------------------ gulls, far off. list: [[x, y, z, how wide they circle, wing] ...]
  function gulls(K, list) {
    const T = K.T, P = [], A = [], B = [], I = []; list.forEach((g, n) => { const o = P.length / 3; for (const [x, z, w] of [[0, -0.34, 0], [0, 0.3, 0], [0.5, -0.17, 1], [0.44, 0.1, 1], [1, 0.1, 2], [-0.5, -0.17, 1], [-0.44, 0.1, 1], [-1, 0.1, 2]]) { P.push(x * g[4], w, z * g[4]); A.push(g[0], g[1], g[2], g[3]); B.push(n * 1.7, 0.85 + 0.1 * (n % 4)); } for (const t of [[0, 1, 3], [0, 3, 2], [2, 3, 4], [0, 6, 1], [0, 5, 6], [5, 7, 6]]) I.push(...t.map((i) => i + o)); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new T.Float32BufferAttribute(A, 4)); g.setAttribute('aB', new T.Float32BufferAttribute(B, 2)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: { uT: CLOCK, uN: { value: K.coast.noise } }, side: T.DoubleSide, vertexShader: `uniform float uT; attribute vec4 aA; attribute vec2 aB; varying vec3 vP; varying float vK; void main() { float a = uT*0.32*aB.y + aB.x*2.1, glide = smoothstep(-0.2, 0.5, sin(uT*0.4 + aB.x*3.0)), f = sin(uT*8.5*aB.y + aB.x)*mix(1.0, 0.08, glide); vec3 p = position; float w = p.y, l = abs(p.x); p.y = w > 1.5 ? l*(0.45*f + 0.02) : w > 0.5 ? l*(0.55*f + 0.22) : 0.0; vec2 h = vec2(-sin(a), 0.45*cos(a)); h /= length(h); float bank = 0.35*cos(a);
      p.y += p.x*bank; vec3 q = vec3(h.x*-p.z + h.y*p.x, p.y, h.y*-p.z - h.x*p.x); vP = aA.xyz + vec3(cos(a)*aA.w, 0.12*sin(uT*0.7 + aB.x), 0.45*sin(a)*aA.w) + q; vK = w; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }`,
      fragmentShader: GLSL() + 'varying vec3 vP; varying float vK; void main() { gl_FragColor = vec4(haze(mix(vec3(0.62, 0.64, 0.65), vec3(0.07), smoothstep(1.55, 1.8, vK)), vP, 0.012), 1.0);' + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.name = 'coast:gulls'; K.add(me, { receive: false }); return me;
  }

  // ------------------------------------------------------------------ Saltmarrow Coast
  SC.REGIONS.afk_saltmarrow = {
    name: 'Saltmarrow Coast', look: { fog: 0x8f9a9e, near: 12, far: 240 },
    build: function* (K) {
      yield* pictures(K); sky(K); yield; yield* beach(K);
      const H = hullAt(), foot = []; for (const u of [-0.8, -0.45, -0.1, 0.25, 0.6]) { const p = H.at(u, 0.42, 1, 0); foot.push([p[0], p[2] - 0.18, 0.28]); }
      const ST = [[-4.4, -31, 1.15, 3.3, 3], [-1.7, -39, 0.85, 2.5, 8], [-6.6, -35, 1.9, 2.4, 14]];
      sea(K, { rocks: [...ST.map((s) => [s[0], s[1], s[2] * 1.2]), [-10.5, -46, 2.4], ...foot, [10.6, -25, 1.9]] }); yield; spray(K); yield;
      yield* rocks(K, [...ST.map((stack) => ({ stack })), { cliff: [[-14, -58, 1.6], [-9.6, -49, 1.9], [-10.6, -46.5, 2.6], [-15, -46, 3.3], [-21, -47, 4.1], [-28, -45, 4.7], [-38, -43, 5.4], [-60, -38, 6.5]], seed: 4 }, { far: lostShip(10.6, -25, 1.05) }]);
      gulls(K, [[-3.2, 1.75, -15, 2.2, 0.26], [-1.9, 1.5, -18, 3.1, 0.28], [1.2, 1.9, -17, 2.6, 0.28], [5.4, 1.72, -13, 2.0, 0.25], [7.8, 1.95, -19, 3.4, 0.3], [0.2, 1.42, -24, 3.0, 0.3], [-5.6, 2.1, -22, 2.4, 0.3]]); yield;
      const wood = yield* K.surface('wood@2', { rep: [1, 1], vc: true, ns: 1.35, metal: 0, tint: [0.86, 0.84, 0.82] }); grey(wood); const rp = wood.clone(); rp.color.setRGB(1.3, 1.25, 1.1); grey(rp); rp.normalScale.setScalar(0.5); const M = { wood, rope: rp }; yield;
      yield* wreck(K, M); yield* groyne(K, M); yield* wrack(K, M); yield* stones(K);
    },
    // its weather: haze coming in off the water, a little spray in the wind
    hazard: function* (K) {
      K.haze({ x0: -26, x1: 28, y0: -0.2, y1: 2.4, z: -9.5, col: 0xe2e8ea, col2: 0xa8b4b8, opacity: 0.17, vert: true, sc: [0.05, 0.16], v1: [-0.012, 0.0], v2: [-0.022, 0.004], warp: 0.4, edge: [0.1, 0.03, 0.7] }); yield;
      K.drift({ n: 90, box: [-7, 0.02, -4.6, 8.5, 1.6, -1.4], vel: [0.5, -0.03, 0.22], gust: 0.5, sway: [0.1, 0.08, 0.1], swayF: 0.7, size: 0.022, col: 0xf2f6f6, col2: 0xd8e0e2, alpha: 0.5, front: 0.2, ef: [0.1, 0.3, 0.12] });
    }
  };

  window.AFKCoast = {
    GLSL, SHORE, SEA, CLOCK, flood: FLOOD, FLUID, STIR, shoal, flooded, pictures, sky, sea, spray, rocks, gulls,
    kit: { PER, END, clamp, sm, mix, rnd, vn, fb, texOf, Geo, board, wind, straight, spar, rope, add3, sub, cross, nor },   // (making things by hand: brine3d.js)
    info: function () { const t = CLOCK.value, h1 = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); }, x = 0, k0 = Math.floor(t / PER), tau = (k) => { const h = h1(k); return t - k * PER - (h - 0.5) * 1.5 - 0.85 * Math.sin(x * 0.29 + h * 6.3) - 0.34 * Math.sin(x * 0.85 + h * 17) - 0.07 * Math.sin(x * 2.6 + h * 29); }; let front = -0.3, crest = 99;
      for (let k = k0 - 1; k < k0 + 4; k++) { const u = tau(k), sc = -0.92 * u; if (sc > 0 && sc < crest) crest = sc; const q = u + 0.25; if (q < 0) continue; const r = 0.72 + 0.44 * h1(k + 0.71) + 0.13 * Math.sin(h1(k) * 30) + 0.07 * Math.sin(h1(k) * 50), g = Math.min(q / 1.5, 1); front = Math.max(front, -0.3 + r * (1 - (1 - g) * (1 - g)) * (1 - sm(1.5, 5.6, q))); } return { t, front, crest }; }
  };
})();
