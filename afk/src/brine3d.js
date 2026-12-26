/* ==========================================================================
 * DEPTHCRAWL AFK - brine3d.js  (a reef far out in a storm sea: the place of Brinewrack Reach)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afk_brinewrack. No rules, no art file: everything is made here.
 * Pictures, clock and hand tools are coast3d.js's (AFKCoast.pictures, CLOCK, kit); sea, sky, rock and wreck are its own.
 *
 *   AFKBrine.HULLS             where the ships lie (hull() draws any part of one, bow or stern)
 *   AFKBrine.info()            (tests) { t, front: z the water on the reef has come to before the hero, high: how far it ever comes, flash 0..1 }
 *   AFKBrine.ground(x, z)      the reef's height: 0 all over the fighting ground
 *   AFKCoast.CLOCK.add         (to look at a moment) seconds the sea is ahead of the scene's clock
 *
 * The scene's units (a man 0.86), +z toward us. The reef's top is at y 0 and ends at edge(x), some 2.4 behind the hero's line; its water stands at TIDE. Waves come toward us, one each PER:
 * `phase(p)` says which wave is at a place and how far on, from the clock alone (no memory), so the sea's mesh, its foam, the water on the reef and the bursts of spray agree. Out at OUT they break on the outer
 * reef and run on as white water. The picture reaches only some 4 degrees over the horizon: a thing at depth z shows up to about 1 + 0.07 x its distance.
 * edge, bed, lead and warp are written twice, for the card and for the page: change both.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D, CO = window.AFKCoast; if (!SC || !CO) return;
  const { END, clamp, sm, mix, rnd, vn, fb, texOf, Geo, board, wind, straight, spar, rope, add3, sub, cross, nor } = CO.kit, CLOCK = CO.CLOCK, FLOOD = CO.flood, PI = Math.PI;
  const PER = 6.4, OUT = -9, TIDE = -0.17, HIGH = -1.42, FL = { value: null };
  const g2 = (x, w) => Math.exp(-(x / w) * (x / w));

  // ------------------------------------------------------------------ the reef and the waves, for the page and for the card (the two must say the same)
  const edge = (x) => -2.5 + 0.2 * Math.sin(x * 0.7 + 0.6) + 0.14 * Math.sin(x * 1.9 + 2) + 0.06 * Math.sin(x * 4.3 + 1) + 0.05 * Math.sin(x * 9.1) + 0.42 * g2(x + 2.7, 0.3) + 0.4 * g2(x - 4.7, 0.36) + 0.5 * sm(6, 12, Math.abs(x - 1));
  const bed = (s) => -0.62 * sm(0, 0.8, s) - 0.35 * sm(0.8, 6, s);
  const ground = (x, z) => bed(edge(x) - z);
  const lead = (x, z) => (z < OUT ? (OUT - z) / 2.7 : (OUT - z) / 1.6) + 0.9 * Math.sin(x * 0.17 + 0.6) + 0.4 * Math.sin(x * 0.43 + z * 0.15 + 2) + 0.12 * Math.sin(x * 1.3 + z * 0.5);
  const BASE = `
    uniform float uT; uniform sampler2D uN; uniform vec3 uFl;
    const float PER = ${PER.toFixed(2)}, TIDE = ${TIDE.toFixed(3)}, OUT = ${OUT.toFixed(2)};
    float sq(float x) { return x*x; } float dt(float x) { return clamp(x, 0.0, 1.0); } float h1(float n) { return fract(sin(n*12.9898 + 4.1)*43758.5453); }
    float edge(float x) { return -2.5 + 0.2*sin(x*0.7 + 0.6) + 0.14*sin(x*1.9 + 2.0) + 0.06*sin(x*4.3 + 1.0) + 0.05*sin(x*9.1) + 0.42*exp(-sq((x + 2.7)/0.3)) + 0.4*exp(-sq((x - 4.7)/0.36)) + 0.5*smoothstep(6.0, 12.0, abs(x - 1.0)); }
    float bed(float s) { return -0.62*smoothstep(0.0, 0.8, s) - 0.35*smoothstep(0.8, 6.0, s); }
    float phase(vec2 p) { return (uT + (p.y < OUT ? (OUT - p.y)/2.7 : (OUT - p.y)/1.6) + 0.9*sin(p.x*0.17 + 0.6) + 0.4*sin(p.x*0.43 + p.y*0.15 + 2.0) + 0.12*sin(p.x*1.3 + p.y*0.5))/PER; }
    ${CO.FLUID}
    // the sky: torn cloud, low and fast, a cold slit of light under it, rain let down from it; a flash (uFl: how bright, where, how high) lights the cloud from within
    vec3 sky(vec3 d, float soft) {
      float y = max(d.y, 0.0), az = atan(d.x, -d.z), lod = soft*5.0; vec2 p = d.xz/(y + 0.07)*0.034 + vec2(uT*0.0052, uT*0.0016);
      float a = textureLod(uN, p, lod).r, b = textureLod(uN, p*2.3 + vec2(uT*0.004, 0.3), lod).a, n = a*0.62 + b*0.38, dark = smoothstep(0.34, 0.62, n);
      vec3 c = mix(vec3(0.185, 0.222, 0.25), vec3(0.030, 0.040, 0.052), dark*smoothstep(0.0, 0.03, y)); c = mix(c, vec3(0.10, 0.122, 0.142), smoothstep(0.12, 0.5, y)*0.6);
      float gx = (az - 0.42)/0.55, slit = exp(-gx*gx)*(1.0 - smoothstep(0.012, 0.045, y + (n - 0.5)*0.09)); c += vec3(0.17, 0.215, 0.225)*slit;
      // rain hanging from it, drawn aslant by the wind
      float sh = textureLod(uN, vec2(az*0.55 + y*1.1 + uT*0.0016, 0.13), 1.5).r; sh = smoothstep(0.46, 0.72, sh)*(1.0 - smoothstep(0.05, 0.12, y)); c = mix(c, vec3(0.075, 0.093, 0.107), sh*0.75);
      float fx = (az - uFl.y)/0.30, fy = (y - uFl.z)/0.09; c += vec3(0.60, 0.68, 0.86)*uFl.x*exp(-fx*fx - fy*fy)*(0.25 + 1.25*(1.0 - dark))*(0.5 + b);
      return c;
    }
    vec3 air(vec3 d) { float gx = (atan(d.x, -d.z) - 0.42)/0.55; return vec3(0.118, 0.145, 0.162) + vec3(0.11, 0.14, 0.145)*exp(-gx*gx) + vec3(0.035, 0.040, 0.052)*uFl.x*exp(-sq((atan(d.x, -d.z) - uFl.y)/0.4)); }
    vec3 haze(vec3 c, vec3 w, float k) { vec3 v = w - cameraPosition; float l = length(v); return mix(c, air(v/l), 1.0 - exp(-pow(l*k, 1.3))); }
  `;
  const SEA = `
    float env(float k, float x) { float h = h1(k); return 0.62 + 0.26*sin(x*0.17 + h*31.0) + 0.16*sin(x*0.41 + h*57.0) + 0.24*(h1(k + 0.4) - 0.5); }
    // the water's height over the tide; w: x which wave, y seconds since its crest went by (less than 0: to come)
    float swell(vec2 p, out vec2 w) {
      float ph = phase(p), k = floor(ph + 0.5), f = ph - k, t = f*PER, a = (sqrt(4.0*f*f + 0.0035) - 0.0592)/0.9426; w = vec2(k, t);
      float far = smoothstep(OUT + 1.2, OUT - 1.0, p.y), hi = 1.45 + 0.75*smoothstep(-14.0, -34.0, p.y), e = env(k, p.x + 0.12*p.y);
      float roll = pow(max(0.0, 1.0 - a), t < 0.0 ? 1.95 : 1.5)*hi*e - 0.34*hi*0.62;
      float bore = (0.30*smoothstep(-3.5, OUT, p.y) + 0.075)*(t < 0.0 ? exp(-sq(t/0.13)) : 1.0/(1.0 + sq(t/0.55)))*(0.6 + 0.6*e);
      float side = 0.085*sin(p.x*0.95 - p.y*0.62 + uT*1.25) + 0.05*sin(p.x*1.7 + p.y*1.35 + uT*1.9 + 1.0) + 0.03*sin(p.x*3.1 - p.y*2.2 + uT*2.7);
      return mix(bore + 0.10*side, roll + side*1.5, far);
    }
    // how far over the edge the water has come (s = -front), and whether it is on its way in (1) or draining (0)
    vec2 swash(float x) {
      float z = edge(x), ph = phase(vec2(x, z)), f = -0.3, up = 0.0, room = max(0.2, ${HIGH.toFixed(2)} - z);
      for (int i = 0; i < 2; i++) { float k = floor(ph) - float(i), t = (ph - k)*PER, h = h1(k + 0.7), r = room*clamp(0.32 + 0.5*h + 0.13*sin(x*1.45 + h*30.0) + 0.08*sin(x*3.7 + h*50.0), 0.0, 1.0) + 0.3, q = min(t/1.3, 1.0), g = -0.3 + r*(1.0 - (1.0 - q)*(1.0 - q))*(1.0 - smoothstep(1.5, 6.0, t)); if (g > f) { f = g; up = 1.0 - smoothstep(0.8, 2.4, t); } }
      return vec2(f, up);
    }
    // x its height, y the water over the rock, zw the wave
    vec4 water(vec2 p) {
      vec2 w; float s = edge(p.x) - p.y, b = bed(s), e = s + swash(p.x).x, y = TIDE + swell(p, w), sheet = b + 0.03*sqrt(max(e, 0.0));
      y = max(mix(sheet, y, smoothstep(0.0, 0.8, e)), sheet); if (uFd.x > 0.0) { y = raised(e < 0.0 ? b - 0.03 : y, b, s, TIDE, p); return vec4(y, max(0.0, y - b), w); } gLift = 0.0; return vec4(e < 0.0 ? b - 0.03 : y, e < 0.0 ? 0.0 : y - b, w);
    }
  `;
  const U = (K, o) => Object.assign({ uT: CLOCK, uN: { value: K.coast.noise }, uFl: FL }, FLOOD.u, o);

  // ------------------------------------------------------------------ the picture of the reef's rock, made once a page: eaten limestone gone black, crusts, barnacles and limpets, old coral. col (a: how high), nrm (rg the slope, b how open, a the gloss)
  let PIX = null; const SPAN = 3.0;
  function* rockPix(K) {
    if (PIX) return PIX; const n = 1024, q = n * n, nz = K.coast.noise.image.data, H = new Float32Array(q), A = new Float32Array(q * 3), R = rnd(61); let t0 = performance.now(); const slow = () => performance.now() - t0 > 3;
    // (the noise, 512 a side, read between its points)
    const N = (x, y, c) => { x = ((x % 512) + 512) % 512; y = ((y % 512) + 512) % 512; const X = x | 0, Y = y | 0, a = x - X, b = y - Y, X1 = (X + 1) & 511, Y1 = (Y + 1) & 511; return ((nz[(Y * 512 + X) * 4 + c] * (1 - a) + nz[(Y * 512 + X1) * 4 + c] * a) * (1 - b) + (nz[(Y1 * 512 + X) * 4 + c] * (1 - a) + nz[(Y1 * 512 + X1) * 4 + c] * a) * b) / 255; };
    // pits eaten into it: the nearest and next of scattered points
    const c = 46, px = new Float32Array(c * c), py = new Float32Array(c * c), pr = new Float32Array(c * c); for (let i = 0; i < c * c; i++) { px[i] = R(); py[i] = R(); pr[i] = R(); }
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const p = j * n + i, big = N(i / 2, j / 2, 0), mid = N(i / 2 + 90, j / 2, 3), fin = N(i, j, 1), f2 = N(i * 2, j * 2 + 70, 1), u = (i / n) * c + (fin - 0.5) * 0.9, v = (j / n) * c + (f2 - 0.5) * 0.9, X = Math.floor(u), Y = Math.floor(v); let a = 9, b = 9, id = 0;
      for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const g = ((Y + y + c) % c) * c + (X + x + c) % c, dx = X + x + px[g] - u, dy = Y + y + py[g] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; id = g; } else if (d < b) b = d; }
      const pit = pr[id] * sm(0.62, 0.05, Math.sqrt(a)), rim = Math.sqrt(b) - Math.sqrt(a), ridge = 1 - Math.abs(big - 0.5) * 2, crack = 1 - sm(0.0, 0.02, Math.abs(N(i / 2 + 200, j / 2 + 33, 0) - 0.47));
      // old coral in patches: a maze of ridges
      const cm = 0.85 * sm(0.63, 0.74, N(i / 2 + 300, j / 2 + 140, 3)), maze = 0.5 + 0.5 * Math.sin((N(i / 2 + 40, j / 2 + 300, 1) * 9 + N(i / 2, j / 2, 1) * 7) * 6.28 * 1.15);
      let h = 30 * big + 16 * mid + 11 * ridge + 7 * fin + 3 * f2 - 26 * pit * (0.4 + 0.6 * mid) + 5 * sm(0, 0.25, rim) - 16 * crack; h = mix(h, 38 + 14 * big + 4 * maze + 1.5 * f2, cm); H[p] = h;
      // black rock, browner where it stands up; crusts of dull pink and of olive; the coral bleached to a dirty bone
      const k = 0.6 + 0.8 * fin * f2 * 2, w1 = sm(0.62, 0.74, N(i / 2 + 411, j / 2 + 57, 0) + 0.3 * (fin - 0.5)) * 0.55, w2 = sm(0.54, 0.7, N(i / 2 + 130, j / 2 + 401, 3) + 0.25 * (f2 - 0.5)) * 0.55, l = (0.72 + 0.4 * maze) * k; let r = 44 * k, g = 45 * k, d = 46 * k;
      r = mix(r, 76 * k, w1); g = mix(g, 58 * k, w1); d = mix(d, 61 * k, w1); r = mix(r, 54 * k, w2); g = mix(g, 52 * k, w2); d = mix(d, 34 * k, w2); r = mix(r, 80 * l, cm); g = mix(g, 76 * l, cm); d = mix(d, 65 * l, cm); A[p * 3] = r; A[p * 3 + 1] = g; A[p * 3 + 2] = d; } if (slow()) { yield; t0 = performance.now(); } }
    // barnacles in crowds, limpets here and there: little cones, the barnacles open at the top
    const dab = (cx, cy, r, t, col, lim) => { const e = Math.ceil(r) + 1, X = Math.round(cx), Y = Math.round(cy), h0 = H[((Y + n) % n) * n + (X + n) % n]; for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) { const d = Math.hypot(x, y) / r; if (d > 1) continue; const p = ((Y + y + n) % n) * n + (X + x + n) % n, a = Math.atan2(y, x), rib = 0.86 + 0.14 * Math.cos(a * (lim ? 13 : 6) + cx), top = lim ? 1 - d * d * 0.9 : d < 0.34 ? 0.35 : 1.18 - d * 0.9; H[p] = Math.max(H[p] * 0.4 + h0 * 0.6, h0 - 2) + t * top * rib; const k = (lim ? 0.62 + 0.4 * (1 - d) : d < 0.34 ? 0.24 : 0.7 + 0.42 * (1 - d)) * rib; A[p * 3] = col[0] * k; A[p * 3 + 1] = col[1] * k; A[p * 3 + 2] = col[2] * k; } };
    for (let i = 0; i < 24000; i++) { const x = R() * n, y = R() * n, m = N(x / 2 + 77, y / 2 + 211, 3); if (R() > 0.02 + 1.5 * Math.pow(sm(0.5, 0.78, m), 1.6)) continue; const j = 0.7 + 0.5 * R(); dab(x, y, 1.9 + 2.6 * R() * R(), 5 + 3 * R(), [150 * j, 146 * j, 134 * j], false); if ((i & 31) === 0 && slow()) { yield; t0 = performance.now(); } }
    for (let i = 0; i < 260; i++) { const j = 0.6 + 0.6 * R(); dab(R() * n, R() * n, 4 + 5 * R(), 8 + 4 * R(), [108 * j, 98 * j, 80 * j], true); } yield;
    const T = new Float32Array(q), B = new Float32Array(q), r = 8, m = 1 / ((2 * r + 1) * (2 * r + 1)); for (let j = 0; j < n; j++) { let s = 0; const o = j * n; for (let i = -r; i <= r; i++) s += H[o + (i + n) % n]; for (let i = 0; i < n; i++) { T[o + i] = s; s += H[o + (i + r + 1) % n] - H[o + (i - r + n) % n]; } } yield;
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += T[((j + n) % n) * n + i]; for (let j = 0; j < n; j++) { B[j * n + i] = s * m; s += T[((j + r + 1) % n) * n + i] - T[((j - r + n) % n) * n + i]; } if ((i & 127) === 127) yield; }
    const col = new Uint8Array(q * 4), nrm = new Uint8Array(q * 4); t0 = performance.now();
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const p = j * n + i, o = p * 4, dx = H[j * n + (i + 1) % n] - H[j * n + (i + n - 1) % n], dy = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i], l = Math.sqrt(dx * dx * 0.12 + dy * dy * 0.12 + 1), ao = clamp(0.88 + (H[p] - B[p]) * 0.05), k = 0.4 + 0.6 * ao; col[o] = Math.min(255, A[p * 3] * k); col[o + 1] = Math.min(255, A[p * 3 + 1] * k); col[o + 2] = Math.min(255, A[p * 3 + 2] * k); col[o + 3] = clamp(H[p] / 84) * 255; nrm[o] = clamp(0.5 - dx * 0.35 / l * 0.5) * 255; nrm[o + 1] = clamp(0.5 - dy * 0.35 / l * 0.5) * 255; nrm[o + 2] = ao * 255; nrm[o + 3] = clamp(0.35 + 0.5 * N(i, j + 99, 1)) * 255; } if (slow()) { yield; t0 = performance.now(); } }
    return (PIX = { n, col, nrm });
  }

  // a standard material whose colour, slope and gloss a piece of text works out (c, gN in the world, rough), hazed like the sea. it may add light given back by the wet (glow)
  function lit(K, o) {
    const m = new K.T.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.8, metalness: 0, fog: false }, o.mat)); if (o.keep) Object.assign(m, o.keep);
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U(K, o.u)); s.vertexShader = 'varying vec3 vW, vNw; varying vec2 vU; ' + (o.vhead || '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vW = (modelMatrix*vec4(position, 1.0)).xyz; vNw = normalize(mat3(modelMatrix)*normal); vU = uv; ' + (o.vert || ''));
      s.fragmentShader = 'varying vec3 vW, vNw; varying vec2 vU;\n' + BASE + (o.head || '') + '\nvec3 gN, gGlow; float gR, gSpec = 1.0;\n' + s.fragmentShader
        .replace('#include <map_fragment>', '{ vec3 c = diffuseColor.rgb, n = normalize(vNw), glow = vec3(0.0); float rough = 0.8; if (!gl_FrontFacing) n = -n;\n' + o.frag + '\n diffuseColor.rgb = c; gN = normalize(n); gR = rough; gGlow = glow; }')
        .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN, 0.0)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.specularColor *= gSpec; material.specularF90 *= gSpec;')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vW, 0.0125);\n#include <tonemapping_fragment>'); };
    m.customProgramCacheKey = () => 'afkBrine' + o.key; return m;
  }

  // ------------------------------------------------------------------ the sky and the sea
  function sky(K) {
    const T = K.T, m = new T.ShaderMaterial({ uniforms: U(K), side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.0); gl_Position = p.xyww; }', fragmentShader: BASE + 'varying vec3 vD; void main() { gl_FragColor = vec4(sky(normalize(vD), 0.0), 1.0);' + END + '}' });
    const me = new T.Mesh(new T.SphereGeometry(60, 48, 24), m); me.renderOrder = -20; me.frustumCulled = false; me.name = 'brine:sky'; K.add(me, { receive: false });
  }
  function sea(K, foot) {
    const T = K.T, Z = [], nx = K.q.density >= 1 ? 200 : 130; for (let z = -1.3, d = 0.05; z > -128;) { Z.push(z); if (z < -4) d = Math.min(0.13, d * 1.05); if (z < -13) d = (-z - 13) * 0.034 + 0.13; z -= d; } Z.push(-128);
    const P = new Float32Array(Z.length * (nx + 1) * 3), I = []; Z.forEach((z, j) => { const w = 10 + Math.max(0, -z - 3) * 1.25; for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, k = (j * (nx + 1) + i) * 3; P[k] = 1 + w * u * (0.62 + 0.38 * u * u); P[k + 2] = z; if (j && i) { const a = j * (nx + 1) + i; I.push(a - 1, a - nx - 2, a, a, a - nx - 2, a - nx - 1); } } });
    const g = new T.BufferGeometry(), F = CO.shoal(P, I, nx, -1.3, 1, 10); g.setAttribute('position', new T.BufferAttribute(F, 3)); g.setIndex(I); const rk = []; for (let i = 0; i < 12; i++) rk.push(new T.Vector3(...(foot[i] || [0, 900, 0.1])));
    const m = new T.ShaderMaterial({ uniforms: U(K, { uC: { value: K.coast.chop }, uRk: { value: rk } }), transparent: true, depthWrite: true, fog: false,
      vertexShader: BASE + SEA + `varying vec3 vP, vS;
        void main() { vec2 p = position.xz; float e = 0.05 + 0.012*max(0.0, -p.y - 6.0); vec4 w = water(p); float a = water(p + vec2(e, 0.0)).x, b = water(p + vec2(0.0, e)).x; vS = vec3((w.x - a)/e, w.y, (w.x - b)/e);
          float n = textureLod(uN, p*vec2(0.55, 0.8) + vec2(0.0, uT*0.06), 1.0).g - 0.5, white = smoothstep(-0.2, 0.0, w.w)*exp(-max(w.w, 0.0)/0.6)*smoothstep(OUT - 1.4, OUT, p.y)*smoothstep(0.1, 0.5, w.y);
          vP = vec3(p.x, w.x + n*(0.05 + 0.20*white*smoothstep(-4.0, -8.0, p.y)), p.y); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }`,
      fragmentShader: BASE + SEA + CO.STIR + `uniform sampler2D uC; uniform vec3 uRk[12]; varying vec3 vP, vS;
        void main() {
          vec2 p = vP.xz; float s = edge(p.x) - p.y, l = length(vP - cameraPosition), far = smoothstep(9.0, 45.0, l), open = smoothstep(OUT + 1.0, OUT - 1.0, p.y); vec3 W = (vP - cameraPosition)/l; vec2 sw = s < 1.4 ? swash(p.x) : vec2(-0.3, 0.0);
          float e = s + sw.x + 0.07*(texture2D(uN, p*0.9).g - 0.5), fd = -1.0, fl = 0.0, dry = 1.0; if (uFd.x > 0.0) { vec3 f = flood(p); fd = f.y + 0.30*(texture2D(uN, p*0.7).g - 0.5); fl = f.z*smoothstep(0.0, 0.4, fd); dry = 1.0 - smoothstep(0.0, 0.5, fd); } if (e < 0.0 && fd < 0.0) discard; float th = max(vP.y - bed(s), 0.0), ph = phase(p), vK = floor(ph + 0.5), t = (ph - vK)*PER;
          // the wind's chop on the swells, drawn out by it (it blows from the left and with the waves)
          vec2 q0 = mat2(0.86, 0.5, -0.5, 0.86)*p; vec4 c1 = texture2D(uC, p*vec2(0.27, 0.36) + vec2(-0.03, -0.07)*uT), c2 = texture2D(uC, q0*vec2(0.62, 0.9) + vec2(-0.06, -0.12)*uT), c3 = texture2D(uC, q0*vec2(0.05, 0.085) + vec2(-0.006, -0.012)*uT);
          vec2 q = ((c1.rg - 0.5)*0.95 + (c2.ba - 0.5)*0.6 + (c3.rg - 0.5)*0.9*smoothstep(5.0, 20.0, l))*smoothstep(0.0, 0.12, th)*(0.5 + 0.25*far); vec2 qs = vec2(0.0); float way = th/max(0.12, -W.y), cs = fl > 0.0 && p.y > -3.5 ? stir(p, W, texture2D(uN, p*2.3 - vec2(0.0, uT*0.10)).g, texture2D(uN, p*0.33).b, qs, way)*fl : 0.0; q += qs*fl; vec3 N = normalize(vec3(vS.x + q.x, 1.0, vS.z + q.y));
          // foam: the white water behind the outer reef and its net; the torn crests far out; streaks the wind draws down their backs; round what stands in it; the lip of what runs over the reef
          float ln = texture2D(uN, p*0.33 + vec2(0.0, -uT*0.03)).b, lf = texture2D(uN, p*0.95 + 0.3).b, fine = texture2D(uN, p*2.3 - vec2(0.0, uT*0.10)).g, la = mix(mix(ln, lf, 0.45), 0.45, 0.75*far), cov = 0.0, thick = 0.0, big = texture2D(uN, p*0.031 + vec2(0.0, -uT*0.004)).r;
          float lag = smoothstep(OUT - 1.1 + 1.5*(big - 0.5), OUT + 0.2, p.y), tt = t + 0.35*(ln - 0.5)*(1.0 - 0.8*far), on = smoothstep(-0.22, -0.02, tt);
          thick = lag*on*exp(-max(tt, 0.0)/0.7)*mix(0.55, 1.0, smoothstep(-3.5, -7.5, p.y)); cov = max(cov, lag*(0.30 + 0.62*on*exp(-max(tt, 0.0)/2.6))); cov = max(cov, thick*1.3);
          float crest = env(vK, p.x + 0.12*p.y), torn = smoothstep(0.60, 0.86, crest + 0.55*(big - 0.45) + 0.2*(ln - 0.5)); cov = max(cov, open*torn*smoothstep(-0.34, -0.06, tt)*exp(-max(tt, 0.0)/0.55)*1.25); thick = max(thick, open*torn*smoothstep(-0.26, -0.05, tt)*exp(-max(tt, 0.0)/0.22));
          float str = texture2D(uN, vec2(q0.x*0.035, q0.y*0.34) + vec2(-uT*0.012, 0.0)).g*0.6 + texture2D(uN, vec2(q0.x*0.012, q0.y*0.11)).a*0.4; cov = max(cov, open*smoothstep(0.52, 0.76, str)*(0.62 + 0.3*torn)*(1.0 - 0.4*far));
          if (l < 26.0) for (int i = 0; i < 12; i++) { vec2 r = (p - uRk[i].xy)*vec2(1.0, 1.2); float d = length(r) - uRk[i].z; cov = max(cov, smoothstep(0.9, 0.0, d)*(0.7 + 0.35*exp(-abs(t)))); }
          if (fl > 0.0) { float run = uFd.w; cov *= mix(1.0, 0.56, fl*smoothstep(0.3, -0.8, s)); cov = max(cov, cs); cov = max(cov, (0.25 + 0.85*run)*smoothstep(0.9, 0.0, fd)); cov = max(cov, run*0.62*exp(-max(fd, 0.0)/2.4)); cov = max(cov, 0.45*smoothstep(0.42, 0.72, texture2D(uN, p*0.11 + vec2(0.0, -uT*0.014)).r)*smoothstep(0.6, -0.4, s)); }
          cov = max(cov, dry*(0.40 + 0.6*sw.y)*smoothstep(0.5 + 0.4*sw.y, 0.0, e)); cov = max(cov, dry*(0.3 + 0.7*sw.y)*smoothstep(0.08, 0.015, e)*1.1); cov = max(cov, mix(0.35, 0.6, dry)*smoothstep(1.2, 0.1, s)*max(dry, smoothstep(-1.6, 0.0, s)));
          float foam = smoothstep(1.0 - cov, 1.0 - cov + 0.26 + 0.3*far, la + 0.12*(fine - 0.5)*(1.0 - far))*smoothstep(0.02, 0.1, cov); foam = clamp(max(foam*mix(0.86, 1.0, thick), thick*1.3*(0.65 + 0.6*fine)), 0.0, 1.0);
          float nv = dt(dot(N, -W)), fr = (0.02 + 0.98*pow(1.0 - nv, 5.0))*mix(0.92, 0.6, far); vec3 R = reflect(W, N); R.y = abs(R.y) + 0.03 + 0.1*far; vec3 sk = sky(normalize(R), 0.4 + 0.3*far);
          float clear = exp(-way*mix(2.4, 4.6, fl)), thin = open*smoothstep(0.35, 1.1, vP.y - TIDE - 0.4*fl)*exp(-sq((t + 0.12)/0.42)); vec3 body = mix(vec3(0.010, 0.024, 0.031), vec3(0.050, 0.083, 0.086), clamp(exp(-th*2.4)*0.8 + 0.35*lag, 0.0, 1.0)) + vec3(0.030, 0.082, 0.080)*thin*(0.6 + 0.8*c1.r); body = mix(body, vec3(0.031, 0.043, 0.043)*(0.7 + 0.6*c1.g), 0.8*fl*smoothstep(1.5, -0.8, s));
          float li = 0.56 + 0.32*N.y + 0.34*(fine - 0.5) + 0.26*(la - 0.5) + 0.12*max(0.0, N.z); vec3 fc = vec3(0.47, 0.525, 0.55)*li;
          float a0 = 1.0 - (1.0 - fr)*clear; vec3 col = (sk*fr + body*(1.0 - fr)*(1.0 - clear))/max(a0, 0.001); float A = mix(a0, 1.0, foam); col = mix(col*a0, fc, foam)/max(A, 0.001); A *= smoothstep(0.0, 0.035, max(e, fd));
          gl_FragColor = vec4(haze(col, vP, 0.0125), A);` + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 1; me.name = 'brine:sea'; CO.flooded(K, me); K.add(me, { receive: false });
  }

  // ------------------------------------------------------------------ the bursts: a wave thrown up where it meets rock or hull. sites [[x, z, how high, how wide, seconds after the crest]]
  function bursts(K, S) {
    const T = K.T, each = K.n(130), n = each * S.length, R = rnd(77), A = new Float32Array(n * 4), P = new Float32Array(n * 3), B = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = S[(i / each) | 0]; P[i * 3] = q[0]; P[i * 3 + 1] = q[2]; P[i * 3 + 2] = q[1]; B[i * 2] = q[3]; B[i * 2 + 1] = q[4] || 0; for (let k = 0; k < 4; k++) A[i * 4 + k] = R(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aR', new T.BufferAttribute(A, 4)); g.setAttribute('aB', new T.BufferAttribute(B, 2)); const px = { value: 600 };
    const m = new T.ShaderMaterial({ uniforms: U(K, { uPx: px }), transparent: true, depthWrite: false, fog: false,
      vertexShader: BASE + SEA + `attribute vec4 aR; attribute vec2 aB; uniform float uPx; varying float vA, vSh; varying vec2 vQ; varying vec3 vP; void main() { vec2 c = position.xz; float ph = phase(c), k = floor(ph), t = (ph - k)*PER - aB.y - 0.35*aR.x*aR.x, big = clamp(env(k, c.x) + 0.3, 0.45, 1.15), dur = 1.15 + 1.5*aR.y, u = t/dur; vA = 0.0; vec3 p = vec3(0.0, -50.0, 0.0);
          if (u > 0.0 && u < 1.0) { float H = position.y*1.35*big*(0.25 + 0.75*aR.w), v = sqrt(2.0*1.9*H), w = (aR.z - 0.5)*2.0; p = vec3(c.x + aB.x*w*(0.55 + 0.6*t) + 0.42*t*t*(1.0 - 0.5*aR.y), TIDE + 0.05 + v*t - 0.95*t*t*(1.0 - 0.45*aR.y), c.y + 0.25*(aR.x - 0.4)*t*2.0 + 0.1); vA = smoothstep(0.0, 0.07, u)*(1.0 - u)*(1.0 - 0.35*abs(w))*(0.3 + 0.7*aR.w); if (p.y < TIDE - 0.1) vA = 0.0; }
          vP = p; vQ = aR.xz*7.0; vSh = aR.y; vec4 q = viewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*q; float fine = step(0.62, aR.y); gl_PointSize = clamp(position.y*mix((0.20 + 0.5*u)*(0.5 + 0.8*aR.x), 0.035, fine)*uPx/max(0.4, -q.z), 1.0, 170.0); vA = min(1.0, vA*mix(1.7, 1.5, fine)); }`,
      fragmentShader: BASE + 'varying float vA, vSh; varying vec2 vQ; varying vec3 vP; void main() { vec2 c = gl_PointCoord - 0.5; float r = length(c)*2.0, n = vSh > 0.62 ? 1.0 : smoothstep(0.40, 0.70, texture2D(uN, gl_PointCoord*0.24 + vQ).g*0.7 + texture2D(uN, gl_PointCoord*0.07 + vQ).r*0.3 + 0.12*(1.0 - r)); float a = vA*(1.0 - smoothstep(0.15, 1.0, r))*n; if (a < 0.004) discard; gl_FragColor = vec4(haze(vec3(0.50, 0.555, 0.58)*(0.86 - 0.3*c.y + 0.1*n), vP, 0.0125), a);' + END + '}' });
    const me = new T.Points(g, m); me.frustumCulled = false; me.renderOrder = 2; me.name = 'brine:bursts'; me.onBeforeRender = (r, s, c) => { const h = r.getRenderTarget() ? r.getRenderTarget().height : r.domElement.height; px.value = h / (2 * Math.tan((c.fov || 30) * PI / 360)); }; K.add(me, { receive: false });
  }

  // ------------------------------------------------------------------ the reef's top
  const ROCK = `uniform sampler2D uA, uB;`;
  const RINGS = `
    // rain on still water: rings that widen and are gone
    vec2 rings(vec2 p) { vec2 g = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 q = p*(5.5 + 3.1*float(i)) + 3.7*float(i), c = floor(q); float h = h1(c.x*7.13 + c.y*3.31 + float(i)*5.0), n = uT*(1.1 + 0.6*h) + h*9.0, k = floor(n), t = n - k; vec2 o = 0.28 + 0.44*vec2(h1(c.x + c.y*17.0 + k), h1(c.x*5.0 - c.y + k*3.0)), d = q - c - o; float r = length(d), w = (r - 0.30*t)/0.045; g += d/max(r, 0.01)*w*exp(-w*w)*(1.0 - t)*(1.0 - t)*step(h1(k + h*31.0), 0.8); } return g; }`;
  function* reef(K, A, B) {
    const T = K.T, nx = 170, nz = 120, g = new T.PlaneGeometry(1, 1, nx, nz), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = 0.5 - P.getY(i), x = 1 + 24 * u * (0.45 + 0.55 * u * u), z = v < 0.62 ? mix(-4.2, -1.0, v / 0.62) : -1 + 16 * Math.pow((v - 0.62) / 0.38, 1.7);
      const s = edge(x) - z, off = Math.max(0, z - 2.2, -3.6 - x, x - 7.2), lump = off > 0 ? 0.22 * Math.min(1, off * 0.6) * Math.max(0, fb(x * 0.7, 3, z * 0.7, 3) - 0.42) : 0, drop = s > 0.02 ? 0.42 * (fb(x * 1.9, 7, z * 1.9, 3) - 0.46) * sm(0.02, 0.3, s) : 0; P.setXYZ(i, x, ground(x, z) + lump + drop, z); } g.computeVertexNormals(); g.computeBoundingSphere(); yield;
    const m = lit(K, { key: 'Reef', keep: { brineA: A, brineB: B }, u: { uA: { value: A }, uB: { value: B }, uC: { value: K.coast.chop } }, head: SEA + ROCK + 'uniform sampler2D uC;' + RINGS, frag: `
      vec2 p = vW.xz; float s = edge(p.x) - p.y, big = texture2D(uN, p*0.047 + 0.2).r, md = texture2D(uN, p*0.17 + 0.1).a, fi = texture2D(uN, p*1.7).g, gr = texture2D(uN, p*8.0).g;
      // two layings of the rock, turned, one or the other by patches
      vec2 u1 = mat2(0.94, 0.34, -0.34, 0.94)*p/${SPAN.toFixed(1)}, u2 = mat2(-0.42, 0.91, -0.91, -0.42)*p/${(SPAN * 1.23).toFixed(2)} + 0.37; float pick = smoothstep(0.46, 0.54, texture2D(uN, p*0.09 + 0.6).a + 0.3*(fi - 0.5));
      vec4 a = mix(texture2D(uA, u1), texture2D(uA, u2), pick), b1 = texture2D(uB, u1), b2 = texture2D(uB, u2); vec2 n1 = b1.rg*2.0 - 1.0, n2 = b2.rg*2.0 - 1.0; n1 = vec2(0.94*n1.x + 0.34*n1.y, -0.34*n1.x + 0.94*n1.y); n2 = vec2(-0.42*n2.x + 0.91*n2.y, -0.91*n2.x - 0.42*n2.y); vec2 nn = mix(n1, n2, pick); float ao = mix(b1.b, b2.b, pick), gl = mix(b1.a, b2.a, pick);
      float near = 1.0 - smoothstep(3.0, 9.0, length(vW - cameraPosition)); vec3 st = mix(vec3(dot(a.rgb, vec3(0.4, 0.45, 0.15))), a.rgb, 0.7)*(0.50 + 0.62*md)*(0.78 + 0.44*gr);
      // weed: a thin slippery green on it, thicker toward the sea
      float wd = smoothstep(0.50, 0.66, texture2D(uN, p*0.31 + 0.7).a + 0.22*(fi - 0.5) + 0.16*smoothstep(-1.4, 0.4, s)); st = mix(st, vec3(0.030, 0.030, 0.013)*(0.5 + 1.1*fi)*(0.6 + 0.8*gr), wd*0.6);
      // the water that lies on it: pools in its hollows; what came over the edge, running back in runnels
      float lv = 0.44 + 1.25*(big - 0.52) + 0.36*(md - 0.5) + 0.03*(fi - 0.5) + 0.05*smoothstep(-1.6, -0.2, s), dp = lv - a.a, pool = smoothstep(0.0, 0.035, dp);
      vec2 sw = s > -2.0 ? swash(p.x) : vec2(-0.3, 0.0); float ph = phase(vec2(p.x, edge(p.x))), since = fract(ph)*PER, hk = h1(floor(ph) + 0.7), room = max(0.2, ${HIGH.toFixed(2)} - edge(p.x)), got = room*clamp(0.32 + 0.5*hk + 0.13*sin(p.x*1.45 + hk*30.0) + 0.08*sin(p.x*3.7 + hk*50.0), 0.0, 1.0);
      float film = smoothstep(-0.03, 0.06, s + got + 0.10*(fi - 0.5))*step(1.0, since)*exp(-max(0.0, since - 1.6)/2.4), ch = abs(texture2D(uN, vec2(p.x*0.42 + 0.05*sin(p.y*5.0), p.y*0.11)).a - 0.5), run = smoothstep(0.045, 0.0, ch)*smoothstep(-2.0, -0.7, s)*(0.35 + 0.65*exp(-max(0.0, since - 1.5)/3.0));
      float lace = film; if (uFd.y > 0.0) film = max(film, smoothstep(0.15, 0.8, uFd.y + 0.3*(md - 0.5) + 0.2*(fi - 0.5)));   // (what the flood left)
      float wet = max(pool, max(film*0.8, run)), fleck = smoothstep(0.60, 0.80, texture2D(uN, vec2(p.x*1.4, p.y*0.7 + uT*0.42)).b)*max(run, lace)*step(0.02, s + 2.0);
      float deep = 1.0 - exp(-max(dp, 0.0)*9.0); c = st*mix(1.0, 0.72, wet); c = mix(c, c*vec3(0.46, 0.58, 0.57) + vec3(0.003, 0.007, 0.008), pool*deep); c = mix(c, vec3(0.40, 0.45, 0.46), 0.75*fleck); ao = mix(ao, 1.0, pool*0.6); c *= mix(0.45, 1.0, ao);
      vec2 rip = vec2(0.0); if (wet > 0.05) { rip = (texture2D(uC, p*vec2(1.1, 1.5) + vec2(-0.09, -0.05)*uT).ba - 0.5)*0.10 + rings(p)*0.16*pool; }
      float lay = smoothstep(0.0, 0.45, wet), gloss = smoothstep(0.45, 1.0, wet); vec2 k = mix(nn*mix(0.42, 0.8, near), nn*0.06 + rip, lay); n = normalize(vec3(n.x + k.x, n.y, n.z + k.y)); rough = mix(0.95 - 0.16*gl - 0.05*wd, 0.30, gloss); gSpec = mix(0.7, 0.05, lay);
      vec3 W = normalize(vW - cameraPosition); float fr = 0.022 + 0.978*pow(1.0 - dt(dot(n, -W)), 5.0); vec3 R = reflect(W, n); R.y = abs(R.y) + 0.04; glow = sky(normalize(R), mix(0.75, 0.12, wet))*fr*mix(0.34*ao*ao, 1.6, gloss);` });
    const me = new T.Mesh(g, m); me.name = 'brine:reef'; K.add(me, { receive: true }); yield;
  }

  // ------------------------------------------------------------------ rock that stands up: teeth of the reef, near and far; knobs on its top. a sheet drawn up into peaks
  // peaks [[x, z, how high, how wide, which way it leans] ...]
  function crag(G, x0, x1, z0, z1, peaks, seed, step) {
    const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), g0 = G.P.length / 3, Y = [], fq = 0.5 / Math.max(0.12, (x1 - x0) * 0.2);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * step, z = z0 + j * step; let h = -1; const wx = x + (vn(x * fq * 2.1, seed, z * fq * 2.1) - 0.5) * 0.5 / fq * 0.55, wz = z + (vn(x * fq * 2.1, seed + 9, z * fq * 2.1) - 0.5) * 0.5 / fq * 0.55;
      for (const p of peaks) { const dx = wx - p[0], dz = wz - p[1], a = p[4] || 0, u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a), d = Math.hypot(u > 0 ? u * 1.9 : u * 0.62, v * 1.1) / p[3], q = p[2] * (1.05 - 1.1 * Math.pow(d, 1.45)); if (q > h) h = q; }
      const r = Math.abs(vn(x * fq * 6, seed + 3, z * fq * 6) - 0.5) * 2, r2 = Math.abs(vn(x * fq * 15, seed + 5, z * fq * 15) - 0.5) * 2, k = 0.35 / fq * 0.32; h += (0.35 - r) * k + (0.3 - r2) * k * 0.45; { const e = k * 1.1, m = h / e + 0.8 * vn(x * fq * 2, seed + 1, z * fq * 2), f = m - Math.floor(m); h += e * 0.55 * (sm(0.25, 0.75, f) - f); } h = Math.max(-1, h); Y.push(h); G.pt([x + (vn(x * fq * 9, h * 3, z * 7) - 0.5) * step * 0.8, h, z], [0, 1, 0], [0, 0], [1, 1, 1]); }
    for (let j = 1; j <= nz; j++) for (let i = 1; i <= nx; i++) { const a = j * (nx + 1) + i, L = [a - nx - 2, a - 1, a, a - nx - 1]; if (Math.max(Y[L[0]], Y[L[1]], Y[L[2]], Y[L[3]]) < -0.75) continue; I3(G, g0, L); }
  }
  const I3 = (G, o, L) => G.I.push(o + L[0], o + L[1], o + L[2], o + L[0], o + L[2], o + L[3]);
  // teeth: [x, z, height, width, seed]
  const TEETH = [[-6.6, -4.4, 0.42, 1.0, 2], [8.9, -3.7, 0.45, 1.1, 5], [-3.7, -8.9, 0.62, 1.7, 11], [-8.8, -9.6, 0.85, 2.2, 14], [11.6, -9.6, 0.9, 2.3, 17], [-1.3, -13.5, 0.8, 1.5, 21], [14.5, -17, 1.4, 3.0, 26], [-9.5, -20, 1.6, 3.0, 31], [3.4, -31, 1.9, 3.0, 36], [22, -34, 2.6, 4.6, 41], [-19, -38, 2.4, 4.8, 47]];
  function rockMat(K, A, B) { return lit(K, { key: 'Rock', keep: { brineA: A, brineB: B }, u: { uA: { value: A }, uB: { value: B } }, head: ROCK, frag: `
      vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; float k = 0.42; vec4 ax = texture2D(uA, vW.zy*k), ay = texture2D(uA, vW.xz*k), az = texture2D(uA, vW.xy*k), bx = texture2D(uB, vW.zy*k), by = texture2D(uB, vW.xz*k), bz = texture2D(uB, vW.xy*k);
      vec4 a = ax*w.x + ay*w.y + az*w.z; float ao = bx.b*w.x + by.b*w.y + bz.b*w.z, md = texture2D(uN, vW.xz*0.13 + vW.y*0.2).a, lo = texture2D(uN, vec2(vW.x + vW.z, vW.y*1.7)*0.22).a, up = smoothstep(0.35, 0.8, n.y);
      vec3 q = vec3(0.0); q.yz += (bx.gr*2.0 - 1.0).xy*w.x; q.xz += (by.rg*2.0 - 1.0)*w.y; q.xy += (bz.rg*2.0 - 1.0)*w.z; n = normalize(n + q*0.95);
      c = mix(vec3(dot(a.rgb, vec3(0.4, 0.45, 0.15))), a.rgb, 0.35)*vec3(0.94, 1.0, 1.05)*(0.17 + 0.34*md)*(0.6 + 0.6*lo); float line = smoothstep(0.55, 0.15, vW.y + 0.3*(lo - 0.5)); c = mix(c, vec3(0.034, 0.038, 0.017)*(0.6 + a.a), 0.7*line*smoothstep(0.35, 0.6, lo + 0.2*up)); c *= mix(0.4, 1.0, ao);
      rough = 0.88 - 0.2*line; vec3 W = normalize(vW - cameraPosition); vec3 R = reflect(W, n); R.y = abs(R.y) + 0.04; glow = sky(normalize(R), 0.8)*(0.03 + 0.97*pow(1.0 - dt(dot(n, -W)), 5.0))*0.4*ao*ao;
      // water that the last wave left, running down
      float t = fract(phase(vW.xz))*PER, r = texture2D(uN, vec2((vW.x + vW.z*0.7)*0.9, vW.y*0.16 + uT*0.10)).b; c = mix(c, vec3(0.42, 0.47, 0.49), smoothstep(0.62, 0.85, r + 0.12*n.z)*exp(-max(0.0, t - 0.4)/1.9)*step(0.4, t)*smoothstep(1.3, 0.1, vW.y)*step(vW.z, -3.2)*0.38);` }); }
  function* teeth(K, m) {
    const G = Geo(); G.smooth = true; for (const [x, z, h, w, sd] of TEETH) { const R = rnd(sd * 77), P = [[x, z, h, w * 0.62, 0.3 + 0.4 * R()]]; for (let i = 0; i < 4; i++) P.push([x + (R() - 0.5) * w * 1.5, z + (R() - 0.5) * w * 0.7, h * (0.35 + 0.45 * R()), w * (0.3 + 0.25 * R()), 0.3 + 0.6 * R()]); crag(G, x - w * 1.5, x + w * 1.5, z - w, z + w, P, sd, w / 26); yield; }
    K.add(G.mesh(K.T, m, 'brine:teeth'), { cast: false, receive: false }); yield;
    // knobs on the reef's top, out of the fighters' way
    const N = Geo(); N.smooth = true; const KN = [[-2.35, -2.75, 0.2, 0.42], [-1.35, -3.0, 0.14, 0.34], [0.9, -2.95, 0.12, 0.36], [2.1, -2.72, 0.17, 0.42], [3.5, -3.05, 0.22, 0.5], [5.7, -2.75, 0.2, 0.5], [7.1, -2.2, 0.26, 0.55], [-4.3, -2.3, 0.26, 0.6], [-4.9, -0.6, 0.18, 0.5], [8.4, -0.5, 0.2, 0.6]];
    for (const [x, z, h, w] of KN) { const R = rnd((x * 91 + 700) | 0), P = [[x, z, h, w * 0.7, R() * 3]]; for (let i = 0; i < 4; i++) P.push([x + (R() - 0.5) * w * 1.5, z + (R() - 0.5) * w * 0.8, h * (0.4 + 0.5 * R()), w * (0.3 + 0.25 * R()), R() * 3]); crag(N, x - w * 1.3, x + w * 1.3, z - w * 0.9, z + w * 0.9, P.map((p) => [p[0], p[1], p[2], p[3], p[4]]), (x * 13 + 80) | 0, w / 17); yield; }
    K.add(N.mesh(K.T, m, 'brine:knobs'), { cast: true, receive: true }); yield;
  }

  // ------------------------------------------------------------------ what lives and lies on it: weed, old coral, a gun of the treasure fleet, an anchor, coins
  function* growth(K, rock) {
    const T = K.T, R = rnd(63), G = Geo(); G.smooth = true; const D = [[0.085, 0.062, 0.018], [0.06, 0.043, 0.016], [0.10, 0.082, 0.026], [0.045, 0.052, 0.018], [0.062, 0.078, 0.024]];
    const lane = (x, z) => x > -1.7 && x < 6.2 && z > -1.75 && z < 1.9;
    // a tuft: flat ribbons laid outward from one hold, drawn toward the sea by the water that runs off
    const tuft = (x, z, r, y0) => { const nr = 7 + (R() * 7 | 0), col = D[(R() * 5) | 0]; for (let q = 0; q < nr; q++) { let a = R() * 6.28, px = x, pz = z, was = -1; const l = r * (0.5 + 0.7 * R()), n = 9, w = 0.007 + 0.010 * R(), ph = R() * 6; for (let i = 0; i <= n; i++) { const t = i / n, ww = w * Math.sin(PI * Math.pow(0.07 + 0.9 * t, 0.65)) * (0.75 + 0.35 * Math.sin(t * 25 + ph)), nx = -Math.sin(a), nz = Math.cos(a), y = Math.max(ground(px, pz), TIDE - 0.02) + (y0 || 0) * (1 - t) * (1 - t) + 0.010 + 0.022 * Math.sin(t * PI) * (0.4 + 0.6 * Math.abs(Math.sin(t * 6 + ph))), k = (0.7 + 0.7 * vn(t * 6, ph, 1)) * (0.45 + 0.6 * t), c = col.map((v) => v * k);
      const e = G.pt([px + nx * ww, y + 0.003, pz + nz * ww], [0, 1, 0], [0, t * 3], c); G.pt([px, y + 0.006, pz], [0, 1, 0], [0.5, t * 3], c.map((v) => v * 1.25)); G.pt([px - nx * ww, y + 0.002, pz - nz * ww], [0, 1, 0], [1, t * 3], c); if (was >= 0) G.I.push(was, was + 1, e + 1, was, e + 1, e, was + 1, was + 2, e + 2, was + 1, e + 2, e + 1); was = e; a += (R() - 0.5) * 0.7 + 0.16 * Math.sin(-PI / 2 - a); px += Math.cos(a) * l / n; pz += Math.sin(a) * l / n; } } };
    for (let i = 0; i < K.n(300); i++) { const x = -7 + 17 * R(), z = R() < 0.7 ? edge(x) + 0.55 - 0.9 * R() : -2 + 5.5 * R(); if (lane(x, z) || R() > 0.25 + 1.1 * vn(x * 0.9, 2, z * 0.9)) continue; tuft(x, z, 0.10 + 0.20 * R(), 0.03); if (i % 40 === 39) yield; } yield;
    const wm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); K.add(G.mesh(T, wm, 'brine:weed'), { cast: true }); yield;
    // old coral: broken antlers of it, grown over, in clumps along the edge
    const C = Geo(), tone = () => { const j = 0.75 + 0.5 * R(), p = R() < 0.3; return (q) => { const k = j * (0.55 + 0.9 * fb(q[0] * 9, q[1] * 9, q[2] * 9, 2)) * (0.55 + 3 * Math.max(0, q[1])); return p ? [0.17 * k, 0.165 * k, 0.11 * k] : [0.24 * k, 0.235 * k, 0.20 * k]; }; };
    const limb = (p, d, l, r, dep, c) => { const e = add3(p, d, l), P = []; for (let i = 0; i <= 4; i++) { const t = i / 4; P.push(add3(add3(p, d, l * t), [vn(p[0] * 40 + i, 1, 1) - 0.5, 0, vn(p[2] * 40, i, 2) - 0.5], 0.012 * Math.sin(t * PI))); } spar(C, P, (t) => r * (1 - 0.35 * t) * (dep ? 1 : 1 - 0.25 * t), 6, c, 0.5); if (dep) { const n = 3 + (R() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) limb(add3(p, d, l * (0.55 + 0.42 * R())), nor([d[0] + (R() - 0.5) * 1.5, d[1] + 0.25 * R(), d[2] + (R() - 0.5) * 1.5]), l * (0.45 + 0.35 * R()), r * 0.68, dep - 1, c); } void e; };
    for (const [x, z, n] of [[-2.0, -2.5, 11], [1.55, -2.42, 13], [2.35, -2.5, 10], [6.25, -2.1, 14], [-3.7, -1.9, 12], [7.5, -1.3, 12], [-0.6, -2.5, 9]]) { for (let i = 0; i < n; i++) { const a = R() * 6.28, r = 0.2 * Math.sqrt(R()), c = tone(), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.7; limb([px, ground(px, pz) - 0.02, pz], nor([Math.cos(a) * 0.7, 0.75 + 0.5 * R(), Math.sin(a) * 0.5]), 0.055 + 0.045 * R(), 0.0105 + 0.004 * R(), 2, c); } yield; }
    K.add(wind(C).mesh(T, lit(K, { key: 'Coral', mat: { vertexColors: true }, frag: 'float a = texture2D(uN, vW.xy*1.9 + vW.z).g, b = texture2D(uN, vW.zy*4.0).g; c = vColor*(0.45 + 0.7*a + 0.4*b); rough = 0.55;' }), 'brine:coral'), { cast: true }); yield;
    // the gun: cast iron, crusted over, half sunk among the rock; the anchor behind it
    const Q = Geo(), iron = (q) => { const k = 0.85 + 0.35 * fb(q[0] * 5, q[1] * 5, q[2] * 5, 3); return [0.036 * k, 0.030 * k, 0.027 * k]; };
    { const a = [2.7, 0.045, -2.16], b = [3.55, 0.075, -1.95], PR = [[0, 0.02], [0.015, 0.03], [0.03, 0.03], [0.045, 0.014], [0.06, 0.055], [0.075, 0.108], [0.10, 0.112], [0.115, 0.098], [0.30, 0.092], [0.31, 0.099], [0.335, 0.099], [0.345, 0.086], [0.55, 0.078], [0.56, 0.084], [0.58, 0.084], [0.59, 0.072], [0.90, 0.058], [0.915, 0.064], [0.94, 0.068], [0.975, 0.082], [1, 0.078]]; const PM = []; PR.forEach((e, i) => { if (i) { const o = PR[i - 1], m = Math.ceil((e[0] - o[0]) / 0.03); for (let j = 1; j < m; j++) PM.push([mix(o[0], e[0], j / m), mix(o[1], e[1], j / m)]); } PM.push(e); }); let was = -1; PM.forEach(([t, r]) => { const p = add3(a, sub(b, a), t), d = nor(sub(b, a)), u = nor(cross(d, [0, 1, 0])), v = cross(u, d); let f = -1; for (let j = 0; j <= 18; j++) { const g = j / 18 * 2 * PI, m = add3(add3([0, 0, 0], u, Math.cos(g)), v, Math.sin(g)), q = add3(p, m, r * (1 + 0.09 * (vn(p[0] * 9 + m[0] * 2, m[1] * 2, m[2] * 2) - 0.4))), e = Q.pt(q, m, [0, 0], iron(q)); if (f < 0) f = e; if (was >= 0 && j) Q.I.push(was + j - 1, f + j - 1, f + j, was + j - 1, f + j, was + j); } was = f; });
      const d = nor(sub(b, a)), c = Q.pt(add3(b, d, -0.10), [0, 0, 0].map((_, i) => d[i]), [0, 0], [0.004, 0.004, 0.004]); for (let j = 0; j < 18; j++) { Q.I.push(c, was + j, was + j + 1); } const tr = add3(a, sub(b, a), 0.5); spar(Q, [add3(tr, [0.02, 0, 0.15], 1), tr, add3(tr, [-0.02, 0, -0.15], 1)], () => 0.028, 10, iron, 0.1); }
    { const o = [5.35, -0.06, -2.35], up = nor([-0.42, 1, -0.28]), al = nor([1, 0.42, 0.25]), top = add3(o, up, 1.18), P = []; spar(Q, [o, add3(o, up, 0.6), top], (t) => 0.036 - 0.010 * t, 9, iron, 0.35); for (let i = -7; i <= 7; i++) { const g = i / 7 * 1.12; P.push(add3(add3(o, al, 0.62 * Math.sin(g)), up, 0.50 * (1 - Math.cos(g)))); } spar(Q, P, (t) => 0.040 * (1 - 0.55 * Math.abs(t * 2 - 1)), 9, iron, 0.4);
      for (const s of [0, 14]) { const e = P[s], q = P[s ? 12 : 2], d = nor(sub(e, q)), w = nor(cross(d, al)); board(Q, [{ p: add3(q, d, 0.0), n: nor(cross(d, w)), w }, { p: add3(e, d, -0.02), n: nor(cross(d, w)), w }], 0.17, 0.02, R, iron, true); }
      const rg = []; for (let i = 0; i <= 16; i++) { const g = i / 16 * 2 * PI; rg.push(add3(add3(add3(top, up, 0.07), al, 0.075 * Math.cos(g)), up, 0.075 * Math.sin(g))); } spar(Q, rg, () => 0.011, 6, iron, 0.2); const cz = add3(o, up, 1.05), sw = nor(cross(up, al)); spar(Q, [add3(cz, sw, -0.52), cz, add3(cz, sw, 0.52)], (t) => 0.045 - 0.05 * Math.abs(t - 0.5), 8, () => [0.05, 0.045, 0.038], 0.3); } yield;
    K.add(wind(Q).mesh(T, lit(K, { key: 'Iron', mat: { vertexColors: true, metalness: 0.15 }, frag: 'float a = texture2D(uN, vW.xy*1.3 + vW.z*0.8).g, b = texture2D(uN, vW.xz*3.1 + vW.y).g, w = smoothstep(0.56, 0.72, texture2D(uN, vW.xz*0.9 + vW.y*0.7).a); c = mix(vColor*(0.7 + 0.5*a + 0.3*b), vec3(0.09, 0.092, 0.08)*(0.3 + b), w*0.6); n = normalize(n + 0.22*vec3(a - 0.5, b - 0.5, a - b)); rough = 0.62 + 0.2*w; gSpec = 0.5; vec3 W = normalize(vW - cameraPosition), R = reflect(W, n); R.y = abs(R.y); glow = sky(normalize(R), 0.8)*(0.04 + 0.96*pow(1.0 - dt(dot(n, -W)), 5.0))*0.5;' }), 'brine:relics'), { cast: true }); yield;
    // coins, spilled about the gun
    const L = []; for (let i = 0; i < 70; i++) { const a = R() * 6.28, r = 0.55 * Math.pow(R(), 0.8); L.push([3.45 + Math.cos(a) * r * 1.5, -1.78 + Math.sin(a) * r * 0.42]); } const cg = new T.CylinderGeometry(0.0135, 0.0135, 0.003, 12), cm = new T.MeshStandardMaterial({ color: 0xc89a3c, metalness: 0.85, roughness: 0.34 }), I = new T.InstancedMesh(cg, cm, L.length), M = new T.Matrix4(), E = new T.Euler(), q = new T.Quaternion(), V = new T.Vector3(), one = new T.Vector3(1, 1, 1); L.forEach(([x, z], i) => { E.set((R() - 0.5) * 0.9, R() * 6, (R() - 0.5) * 0.9); q.setFromEuler(E); I.setMatrixAt(i, M.compose(V.set(x, 0.006 + 0.006 * R(), z), q, one)); }); I.name = 'brine:coins'; K.add(I, { cast: false }); yield;
  }

  // ------------------------------------------------------------------ the treasure fleet. a galleon's hull, u -1 the bow .. 1 the stern, v 0 the keel .. 1 the rail; any part of it, torn off where u0, u1 say
  // at [x, y of the keel, z], yaw (0: the stern to the right), heel (its top away from us), trim (the stern up), k its size
  const HULLS = [
    { name: 'stern', at: [8.9, -2.0, -13.6], yaw: PI + 0.5, heel: 0.17, trim: 0.03, k: 1, u0: 0.12, u1: 1, seed: 3, fine: 1, near: -1 },
    { name: 'bow', at: [4.4, -2.75, -24], yaw: 0.66, heel: -0.20, trim: -0.34, k: 1, u0: -1, u1: -0.18, seed: 8, fine: 0.7 },
    { name: 'far', at: [16, -2.5, -38], yaw: -0.5, heel: -0.35, trim: 0.12, k: 1.15, u0: -1, u1: 1, seed: 13, fine: 0.4 },
    { name: 'last', at: [-13, -2.3, -46], yaw: 2.7, heel: 0.2, trim: -0.16, k: 1.2, u0: -1, u1: 0.5, seed: 19, fine: 0.4 }];
  const LEN = 7.2, BEAM = 1.5, NS = 22;
  function form(q) {
    const cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), ch = Math.cos(q.heel), sh = Math.sin(q.heel), ct = Math.cos(q.trim), st = Math.sin(q.trim), k = q.k;
    const put = (X, Y, Z) => { const y1 = Y * ch - Z * sh, z1 = Y * sh + Z * ch, x2 = X * ct - y1 * st, y2 = X * st + y1 * ct; return [q.at[0] + k * (x2 * cy + z1 * sy), q.at[1] + k * y2, q.at[2] + k * (-x2 * sy + z1 * cy)]; };
    const half = (u, v) => { const f = u < 0 ? Math.pow(Math.max(0, 1 - Math.pow(-u, 2.3)), 0.75) : 1 - 0.42 * u * u * u, w = Math.min(1, v / 0.5), full = u < 0 ? 0.42 + 0.8 * u * u : 0.42 + 1.1 * u * u * u; return BEAM * f * Math.pow(w, full) * (v > 0.5 ? 1 - 0.30 * Math.pow((v - 0.5) * 2, 1.4) : 1) + 0.02; };
    const high = (u, v) => { const D = 2.75 + (u > 0 ? 1.35 * u * u : 0.7 * u * u), keel = u > 0 ? 0.55 * Math.pow(u, 4) : 0.5 * Math.pow(-u, 4); return keel * (1 - v) + D * v; };
    const at = (u, v, side, out) => put(LEN * (u + (u < 0 ? -0.10 * u * u * v : 0.05 * v * u * u)), high(u, v), side * (half(u, v) + (out || 0)));
    const frame = (u, v, side, out) => { const e = 0.01, a = sub(at(u + e, v, side), at(u - e, v, side)), b = sub(at(u, Math.min(1, v + e), side), at(u, Math.max(0.002, v - e), side)); let n = nor(cross(a, b)); const o = sub(at(u, v, side, 0.1), at(u, v, side, 0)); if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map((x) => -x); return { p: at(u, v, side, out), n, u: nor(a), v: nor(b) }; };
    return { put, at, frame, half, high };
  }
  const PORTS = [[0.30, 0.535], [0.41, 0.54], [0.63, 0.555], [0.74, 0.565], [0.85, 0.58], [0.68, 0.72], [0.79, 0.73], [0.90, 0.74]];
  function* hulls(K) {
    const T = K.T, S = Geo(), G = Geo(), O = Geo(); S.smooth = true;
    const wood = (R, j) => { j *= 0.7 + 0.6 * R(); return (p) => { const wet = 1 - sm(0.0, 1.3, p[1] - TIDE + 0.5 * (vn(p[0] * 1.5, p[1], p[2] * 1.5) - 0.5)), b = j * mix(0.072, 0.032, wet); return [b * 1.04, b * 0.93, b * 0.78]; }; };
    for (const q of HULLS) {
      const H = form(q), R = rnd(q.seed * 131), nu = Math.round(96 * (q.u1 - q.u0) * 0.5 * (q.fine > 0.8 ? 1.5 : 1)), nv = q.fine > 0.8 ? 44 : 26;
      // the skin: its planks, seams, ports and torn ends are the material's (uv: along the ship in ship's lengths, which strake)
      for (const side of [1, -1]) { const g0 = S.P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = mix(q.u0, q.u1, i / nu), v = mix(0.02, 1, j / nv); S.pt(H.at(u, v, side), [0, 1, 0], [u, v * NS], [q.u0 > -1 ? q.u0 : -9, q.u1 < 1 ? q.u1 : 9, (side === (q.near || 1) ? 0 : 1) + q.seed * 2]); if (i && j) { const a = g0 + j * (nu + 1) + i; S.I.push(a - nu - 2, a - 1, a, a - nu - 2, a, a - nu - 1); } } yield; }
      // ribs, standing out of the break and through the holes; wales and rail; what is left of the decks
      const fine = q.fine > 0.6, rs = fine ? 0.045 : 0.09, big = (fine ? 1 : 1.5) * q.k; for (let u = q.u0 + 0.01, i = 0; u < q.u1 - 0.02; u += rs, i++) { const nearBreak = Math.min(q.u0 > -1 ? u - q.u0 : 9, q.u1 < 1 ? q.u1 - u : 9), inHole = nearBreak < 0.3 || q.near && u > 0.38 && u < 0.62; if (!inHole && i % 3) continue; for (const side of [1, -1]) { const top = nearBreak < 0.25 ? 0.45 + 0.5 * R() : 0.98, Q = [], m = fine ? 14 : 7; for (let j = 0; j <= m; j++) { const v = mix(0.03, top, j / m), f = H.frame(u, v, side, -0.07); Q.push({ p: f.p, n: f.n, w: f.u }); } board(G, Q, 0.105 * big, 0.12 * big, R, wood(R, 0.9)); } if (i % 6 === 5) yield; } yield;
      for (const side of fine ? [1, -1] : [1]) for (const v of [0.42, 0.62, 0.80, 0.995]) { const a = q.u0 > -1 ? q.u0 + 0.10 + 0.14 * R() : -0.97, b = q.u1 < 1 ? q.u1 - 0.10 - 0.14 * R() : 0.995, Q = [], m = fine ? 26 : 12; for (let i = 0; i <= m; i++) { const f = H.frame(mix(a, b, i / m), v, side, 0.03); Q.push({ p: f.p, n: f.n, w: f.v }); } board(G, Q, (v > 0.9 ? 0.16 : 0.10) * big, 0.075 * big, R, wood(R, v > 0.9 ? 1.25 : 0.7)); } yield;
      for (const v of [0.46, 0.66, 0.86]) { const a = q.u0 > -1 ? q.u0 + 0.02 : -0.9, b = q.u1 < 1 ? q.u1 - 0.02 : 0.98, nb = fine ? 11 : 5; for (let s = 0; s < nb; s++) { const z = (s + 0.5) / nb * 2 - 1, a1 = a + (q.u0 > -1 ? 0.14 * R() : 0), b1 = b - (q.u1 < 1 ? 0.14 * R() : 0), Q = []; for (let i = 0; i <= 8; i++) { const u = mix(a1, b1, i / 8), l = H.at(u, v, 1, -0.05), r = H.at(u, v, -1, -0.05), l2 = H.at(u + 0.01, v, 1, -0.05), p = add3(r, sub(l, r), (z + 1) / 2), w = nor(sub(l, r)); Q.push({ p, w, n: nor(cross(w, sub(l2, l))) }); } board(G, Q, 1.9 * BEAM / nb * q.k, 0.05, R, wood(R, 0.8)); } yield; }
      // lids of the ports, some of them gone
      if (q.name === 'stern') for (const [u, v] of PORTS) { if (R() < 0.25) continue; const f = H.frame(u, v + 0.045, q.near, 0.02), d = nor(add3(f.n, f.v, 0.25 + 0.5 * R())), Q = [{ p: f.p, n: nor(cross(d, f.u)), w: f.u }, { p: add3(f.p, d, 0.20), n: nor(cross(d, f.u)), w: f.u }]; board(G, Q, 0.24, 0.035, R, wood(R, 1.1), true); }
      // masts and what hangs from them
      const mast = (u, v, tip, r) => { const l = H.at(u, v, 1), m = H.at(u, v, -1), a = add3(l, sub(m, l), 0.5), P = straight(a, tip, 12, [0, 0, 1], 0.04).map((e) => e.p); spar(G, P, (t) => r * (1 - 0.4 * t), fine ? 11 : 7, wood(R, 1.05), 0.15); return (t) => add3(a, sub(tip, a), t); }, hemp = () => [0.055, 0.050, 0.040], line = (a, b, s, r) => spar(O, rope(a, b, s, 10), () => r || 0.011, 4, hemp, 0);
      if (q.name === 'stern') { // the mainmast gone over the side, its top in the surf; the mizzen standing, its yard aslant, shrouds in rags
        const m0 = mast(0.24, 0.55, [10.6, -0.45, -7.8], 0.13), m1 = mast(0.62, 0.8, [6.0, 4.6, -12.6], 0.10), y = m1(0.62); const y0 = add3(y, [-1.5, 0.75, 0.5], 1), y1 = add3(y, [1.25, -0.6, -0.4], 1); spar(G, straight(y0, y1, 8, [0, 0, 1], 0.04).map((e) => e.p), (t) => 0.03 + 0.03 * Math.sin(t * PI), 8, wood(R, 1), 0.1);
        for (const u of [0.50, 0.56, 0.62, 0.68]) line(m1(0.8), H.at(u, 0.99, -1), 0.04); line(m1(0.97), H.at(0.26, 0.9, -1), 0.3); line(m1(0.97), H.at(0.99, 1, -1), 0.05); line(y0, m1(0.95), 0.03); line(y1, m1(0.95), 0.03); for (const u of [0.22, 0.28, 0.34]) line(m0(0.7), H.at(u, 0.8, -1), 0.12); for (let i = 1; i < 6; i++) { const t = i * 0.13, a = add3(m1(0.8), sub(H.at(0.50, 0.99, -1), m1(0.8)), 1 - t), b = add3(m1(0.8), sub(H.at(0.68, 0.99, -1), m1(0.8)), 1 - t); line(a, b, 0.03, 0.007); } }
      else if (q.name === 'bow') { const a = H.at(-0.99, 0.97, 1), d = nor(sub(H.at(-1, 0.9, 1), H.at(-0.7, 0.8, 1))), b = add3(a, nor(add3(d, [0, 1, 0], 0.35)), 2.6); spar(G, [a, add3(a, sub(b, a), 0.5), b], (t) => 0.09 * (1 - 0.5 * t), 8, wood(R, 1), 0.1); const m = mast(-0.6, 0.85, add3(H.at(-0.6, 0.85, 1), [-0.9, 2.6, -0.3], 1), 0.1); line(m(0.95), b, 0.06, 0.013); line(m(0.95), H.at(-0.35, 0.95, 1), 0.06, 0.013); }
      else { for (const [u, h, lx] of q.name === 'far' ? [[-0.45, 2.0, 0.5], [0.1, 3.6, 1.0], [0.62, 1.7, 0.8]] : [[-0.5, 2.8, -1.0], [0.05, 1.5, -0.5]]) { const p = H.at(u, 0.85, 1), m = mast(u, 0.85, [p[0] + lx * h * 0.35, p[1] + h, p[2]], 0.13), y = m(0.68); spar(G, [add3(y, [-1.3, 0.4, 0], 1), y, add3(y, [1.2, -0.35, 0], 1)], () => 0.05, 6, wood(R, 1), 0); line(m(0.95), H.at(u - 0.25, 1, 1), 0.1, 0.02); line(m(0.95), H.at(u + 0.22, 1, 1), 0.1, 0.02); } } yield;
      // the stern's face: a flat of its own over the end of the hull
      if (q.u1 === 1) { const F = Geo(), n = 12; for (let j = 0; j <= n; j++) { const v = mix(0.30, 1.0, j / n), l = H.at(1, v, 1, 0.03), r = H.at(1, v, -1, 0.03), w = H.half(1, v); for (let i = 0; i <= 8; i++) { const t = i / 8, p = add3(l, sub(r, l), t), o = nor(cross(sub(H.at(1, 1, 1), H.at(1, 0.4, 1)), sub(r, l))); F.pt(add3(p, o, 0.0), [0, 1, 0], [0.5 - (t - 0.5) * w / BEAM / 0.62, (v - 0.30) / 0.70], [1, 1, 1]); if (i && j) { const a = j * 9 + i; F.I.push(a - 10, a - 1, a, a - 10, a, a - 9); } } } F.smooth = true; K.add(F.mesh(T, yield* sternMat(K), 'brine:stern'), { cast: false, receive: false }); yield; }
    }
    const skin = lit(K, { key: 'Skin', mat: { vertexColors: true, side: T.DoubleSide }, frag: `
      float u = vU.x, sv = vU.y, st = floor(sv), fv = sv - st, sd = floor(vColor.z + 0.5), hs = h1(st*3.7 + sd), L = u*${LEN.toFixed(1)} + hs*3.0, pl = floor(L/1.35), fu = L/1.35 - pl, h = h1(pl*5.1 + st*1.7 + sd), v = sv/${NS.toFixed(1)}, near = 1.0 - step(0.5, fract(sd*0.5)*2.0);
      // torn: strake by strake, each at its own length, its end splintered; a hole beaten in the side
      float sp = 0.035*(texture2D(uN, vec2(sv*0.31, u*0.4 + sd)).g - 0.5) + 0.02*(texture2D(uN, vec2(sv*0.9, 0.3)).g - 0.5), tear = 0.02 + 0.13*h1(st + sd*1.3) + 0.12*smoothstep(0.3, 1.0, v); if (u + sp < vColor.x + tear || u + sp > vColor.y - tear) discard;
      float hx = (u - 0.50 + 0.04*(hs - 0.5))/(0.09 + 0.05*h1(st*2.3 + sd)), hy = (v - 0.565)/0.115; if (vColor.x > -2.0 && hx*hx + hy*hy + 10.0*sp < 1.0 && near > 0.5) discard; if (vColor.x < -2.0 && texture2D(uN, vec2(u*0.23 + sd, v*0.31)).r + 1.5*sp > 0.70) discard;
      ${PORTS.map(([u, v]) => `if (vColor.x > -2.0 && near > 0.5 && abs(u - ${u.toFixed(3)}) < 0.0155 && abs(v - ${v.toFixed(3)}) < 0.034) discard;`).join(' ')}
      float g1 = texture2D(uN, vec2(L*0.16 + h*3.0, sv*0.52)).g, g2 = texture2D(uN, vec2(L*0.55, sv*1.7 + h)).g, md = texture2D(uN, vW.xy*0.13 + vW.z*0.07).a, wet = 1.0 - smoothstep(0.1, 1.35, vW.y - TIDE + 0.9*(md - 0.5)), seam = smoothstep(0.0, 0.10, min(fv, 1.0 - fv)), butt = smoothstep(0.0, 0.012, min(fu, 1.0 - fu));
      c = mix(vec3(0.135, 0.122, 0.104), vec3(0.092, 0.075, 0.056), h)*(0.35 + 0.75*g1 + 0.45*g2)*(0.84 + 0.32*h1(h*77.0)); c *= mix(0.32, 1.0, seam)*mix(0.4, 1.0, butt)*mix(1.0, 0.5, wet); c = mix(c, vec3(0.036, 0.042, 0.018)*(0.5 + g2), 0.75*smoothstep(0.75, 0.25, vW.y - TIDE + 0.7*(md - 0.5)));
      // paint, what the salt has left of it: a dull red band over the ports, ochre under the rail
      float paint = smoothstep(0.40, 0.70, g1*0.75 + md*0.4)*smoothstep(0.0, 0.25, fv); c = mix(c, vec3(0.095, 0.036, 0.029)*(0.4 + 0.9*g2), paint*0.62*step(0.625, v)*step(v, 0.79)*step(vColor.x, 5.0)); c = mix(c, vec3(0.135, 0.104, 0.050)*(0.4 + 0.9*g2), paint*0.55*step(0.875, v));
      if (!gl_FrontFacing) c *= 0.30; n = normalize(n + vec3(0.0, 0.35*(0.5 - fv)*(1.0 - seam), 0.0) + 0.16*vec3(g1 - 0.5, g2 - 0.5, 0.0)); rough = mix(0.74, 0.42, wet); vec3 W = normalize(vW - cameraPosition), R = reflect(W, n); R.y = abs(R.y); glow = sky(normalize(R), 0.8)*(0.03 + 0.97*pow(1.0 - dt(dot(n, -W)), 5.0))*(0.15 + 0.5*wet)*(gl_FrontFacing ? 1.0 : 0.0);
      float t = fract(phase(vW.xz + vec2(0.0, 1.0)))*PER, r = texture2D(uN, vec2(u*2.2, vW.y*0.13 + uT*0.12)).b; c = mix(c, vec3(0.42, 0.47, 0.49), smoothstep(0.60, 0.85, r)*exp(-max(0.0, t - 0.5)/1.7)*step(0.5, t)*smoothstep(1.4, 0.2, vW.y)*0.7*step(vW.y, 1.6));` });
    skin.shadowSide = T.DoubleSide; for (let i = 0; i < S.C.length; i++) S.C[i] = S.C[i]; const a = S.mesh(T, skin, 'brine:hulls'); a.frustumCulled = false; K.add(a, { cast: false, receive: false }); yield;
    const tim = lit(K, { key: 'Timber', mat: { vertexColors: true }, frag: 'float g1 = texture2D(uN, vec2(vU.x*0.31, vU.y*0.10)).g, g2 = texture2D(uN, vec2(vU.x*1.1, vU.y*0.23)).g; c = vColor*(0.35 + 0.95*g1 + 0.55*g2); n = normalize(n + 0.25*vec3(g1 - 0.5, g2 - 0.5, 0.0)); rough = 0.62; vec3 W = normalize(vW - cameraPosition), R = reflect(W, n); R.y = abs(R.y); glow = sky(normalize(R), 0.8)*(0.03 + 0.97*pow(1.0 - dt(dot(n, -W)), 5.0))*0.25;' });
    const b = wind(G).mesh(T, tim, 'brine:timbers'); b.frustumCulled = false; K.add(b, { cast: false, receive: false }); yield; const d = wind(O).mesh(T, tim, 'brine:rigging'); d.frustumCulled = false; K.add(d, { cast: false, receive: false }); yield;
  }
  // the galleon's stern: two rows of leaded windows between carved posts, a gallery's rail, a shield and scrolls whose gilding is nearly gone
  function* sternMat(K) {
    const T = K.T, W = 512, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), R = rnd(9); x.fillStyle = '#4a3f33'; x.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { const y = i * 20; x.fillStyle = `rgba(${R() < 0.5 ? '20,14,8' : '110,95,75'},${0.10 + 0.2 * R()})`; x.fillRect(0, y, W, 19); x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, y + 18, W, 2); } yield;
    const gold = '#a8843e', dim = '#6e5730', band = (y, h, c) => { x.fillStyle = c; x.fillRect(0, y, W, h); x.fillStyle = 'rgba(255,240,200,0.18)'; x.fillRect(0, y, W, 2); x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, y + h, W, 4); }; x.fillStyle = 'rgba(96,28,20,0.6)'; x.fillRect(0, 168, W, 60); x.fillRect(0, 340, W, 34);
    for (const [y, h, n] of [[70, 92, 5], [236, 96, 6]]) for (let i = 0; i < n; i++) { const w = 46, cx = W / 2 + (i - (n - 1) / 2) * 68; x.fillStyle = dim; x.fillRect(cx - w / 2 - 6, y - 8, w + 12, h + 14); x.fillStyle = R() < 0.4 ? '#050607' : '#0d1417'; x.beginPath(); x.moveTo(cx - w / 2, y + h); x.lineTo(cx - w / 2, y + 16); x.quadraticCurveTo(cx, y - 10, cx + w / 2, y + 16); x.lineTo(cx + w / 2, y + h); x.fill(); x.strokeStyle = 'rgba(130,120,96,0.6)'; x.lineWidth = 2; if (R() < 0.75) { x.beginPath(); for (let k = -2; k <= 2; k++) { x.moveTo(cx + k * 10, y + 8); x.lineTo(cx + k * 10, y + h); } for (let k = 1; k < 7; k++) { x.moveTo(cx - w / 2, y + 8 + k * 13); x.lineTo(cx + w / 2, y + 8 + k * 13); } x.stroke(); } }
    band(46, 12, gold); band(176, 10, dim); band(214, 12, gold); band(346, 14, gold); band(392, 9, dim); x.strokeStyle = gold; x.lineWidth = 5; for (let i = 0; i < 24; i++) { x.beginPath(); x.moveTo(10 + i * 21.5, 188); x.quadraticCurveTo(18 + i * 21.5, 200, 10 + i * 21.5, 213); x.stroke(); } x.lineWidth = 4; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(W / 2 + s * (60 + i * 46), 22, 13, 0, 5); x.stroke(); }
    x.fillStyle = gold; x.beginPath(); x.moveTo(W / 2 - 24, 4); x.lineTo(W / 2 + 24, 4); x.quadraticCurveTo(W / 2 + 26, 34, W / 2, 44); x.quadraticCurveTo(W / 2 - 26, 34, W / 2 - 24, 4); x.fill(); yield; const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; K.upload(t); yield;
    return lit(K, { key: 'Stern', mat: { side: T.DoubleSide }, keep: { brineC: t }, u: { uS: { value: t } }, head: 'uniform sampler2D uS;', frag: 'vec3 q = texture2D(uS, vU).rgb; float g1 = texture2D(uN, vU*vec2(0.5, 0.9)).g, md = texture2D(uN, vU*0.35 + 0.3).a, wet = 1.0 - smoothstep(0.2, 1.2, vW.y); if (vU.x < 0.0 || vU.x > 1.0 || md > 0.70) discard; c = q*0.62*(0.4 + 0.9*g1)*(0.45 + 0.9*md)*mix(1.0, 0.45, wet); if (!gl_FrontFacing) n = -n; rough = 0.6;' });
  }

  // ------------------------------------------------------------------ rain, drawn aslant by the wind; it splashes on the rock
  function rain(K) {
    const T = K.T, n = K.n(1100), R = rnd(17), P = [], A = [], I = []; for (let i = 0; i < n; i++) { const p = [R(), R(), R()], k = R(); for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(...p); A.push(x, y, k); } const a = i * 4; I.push(a, a + 1, a + 2, a, a + 2, a + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new T.Float32BufferAttribute(A, 3)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: U(K), transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, vertexShader: BASE + `attribute vec3 aC; varying float vA; varying vec2 vQ; void main() { vec3 B0 = vec3(-9.0, 0.0, -9.0), B = vec3(20.0, 5.0, 11.4), v = vec3(2.9 + 0.7*sin(uT*0.5 + position.z*4.0), -8.2 - 1.6*aC.z, 0.9); vec3 w = fract(position + v*vec3(1.0, 1.0, 1.0)*mod(uT, 400.0)/B), p = B0 + w*B; vec3 d = normalize(v), e = normalize(cross(d, p - cameraPosition)); float l = length(p - cameraPosition); p += d*aC.y*(0.22 + 0.16*aC.z) + e*aC.x*max(0.0016, l*0.00075); vA = smoothstep(0.9, 2.2, l)*(0.10 + 0.16*aC.z)*(p.z > -0.9 ? 0.55 : 1.0); vQ = aC.xy; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.0); }`, fragmentShader: 'varying float vA; varying vec2 vQ; void main() { gl_FragColor = vec4(vec3(0.52, 0.58, 0.62), vA*(1.0 - vQ.x*vQ.x)*vQ.y*(1.0 - vQ.y)*4.0);' + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; me.name = 'brine:rain'; K.add(me, { receive: false });
    const s = K.n(520), Q = new Float32Array(s * 3), px = { value: 600 }; for (let i = 0; i < s; i++) { Q[i * 3] = R(); Q[i * 3 + 1] = R(); Q[i * 3 + 2] = R(); } const h = new T.BufferGeometry(); h.setAttribute('position', new T.BufferAttribute(Q, 3));
    const sm2 = new T.ShaderMaterial({ uniforms: U(K, { uPx: px }), transparent: true, depthWrite: false, fog: false, vertexShader: BASE + 'uniform float uPx; varying float vA; void main() { float n = uT*(2.6 + position.z) + position.y*17.0, k = floor(n), t = n - k; vec3 p = vec3(-5.5 + 14.0*fract(position.x + k*0.381), 0.014, -2.3 + 5.0*fract(position.y + k*0.617)); p.y += flood(p.xz).x; vec4 v = viewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*v; vA = (1.0 - t)*0.5; gl_PointSize = (0.022 + 0.04*t)*uPx/max(0.6, -v.z); }',
      fragmentShader: 'varying float vA; void main() { vec2 c = (gl_PointCoord - vec2(0.5, 0.62))*2.0; float r = length(c*vec2(1.0, 1.9)), a = exp(-pow((r - 0.62)/0.22, 2.0))*step(c.y, 0.15) + 0.5*exp(-dot(c*vec2(5.0, 2.2) + vec2(0.0, 0.7), c*vec2(5.0, 2.2) + vec2(0.0, 0.7))); if (a < 0.02) discard; gl_FragColor = vec4(vec3(0.55, 0.61, 0.65), a*vA);' + END + '}' });
    const sp = new T.Points(h, sm2); sp.frustumCulled = false; sp.renderOrder = 2; sp.name = 'brine:splash'; sp.onBeforeRender = (r, q, c) => { const y = r.getRenderTarget() ? r.getRenderTarget().height : r.domElement.height; px.value = y / (2 * Math.tan((c.fov || 30) * PI / 360)); }; K.add(sp, { receive: false });
  }

  // far lightning: one slow glow inside the cloud at a time, never two within 8 seconds; none for who asked for less motion
  let calm = false; try { calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* then with it */ }
  const h1 = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
  function flash(t) { const k = Math.floor(t / 13), a = t - k * 13 - 5 * h1(k + 0.9), on = !calm && h1(k + 0.3) > 0.2 && a > 0 ? sm(0, 0.35, a) * Math.exp(-Math.max(0, a - 0.35) * 2) : 0; FL.value.set(on, -0.45 + 1.25 * h1(k + 0.5), 0.05 + 0.03 * h1(k + 0.6)); return on; }

  SC.REGIONS.afk_brinewrack = {
    name: 'Brinewrack Reach', look: { fog: 0x66747c, near: 14, far: 240 },
    build: function* (K) {
      if (!FL.value) FL.value = new K.T.Vector3(); yield* CO.pictures(K); K.anim(() => flash(CLOCK.value)); const S = yield* rockPix(K), A = texOf(K.T, S.col, S.n, true, 6), B = texOf(K.T, S.nrm, S.n, false, 4); K.upload(A); yield; K.upload(B); yield;
      sky(K); yield; const H = form(HULLS[0]), foot = TEETH.slice(0, 6).map((t) => [t[0], t[1], t[3] * 0.62]), side = []; for (const u of [0.18, 0.4, 0.6, 0.8, 1]) { const p = H.at(u, 0.45, HULLS[0].near, 0); side.push(p); foot.push([p[0], p[2] - 0.35, 0.55]); }
      sea(K, foot); yield; yield* reef(K, A, B); const rock = rockMat(K, A, B); yield* teeth(K, rock); yield* growth(K, rock); yield* hulls(K);
      bursts(K, [...TEETH.slice(0, 7).map((t) => [t[0], t[1] + t[3] * 0.45, t[2] * 1.35, t[3] * 0.8, 0.05]), ...side.map((p, i) => [p[0], p[2] + 0.25, i % 2 ? 1.5 : 1.05, 0.9, 0.1]), [-6, OUT, 0.9, 1.6, 0], [1.6, OUT + 0.2, 0.8, 1.6, 0], [8.6, OUT + 0.6, 1.0, 1.6, 0], [-2.7, -2.5, 0.5, 0.22, 0.25], [4.7, -2.62, 0.42, 0.25, 0.25]]); yield;
    },
    hazard: function* (K) {
      rain(K); yield;
      // spume and mist torn along over the water
      K.haze({ x0: -26, x1: 28, y0: -0.2, y1: 1.7, z: -7.6, col: 0xc4d0d6, col2: 0x6c7a84, opacity: 0.22, vert: true, sc: [0.07, 0.3], v1: [-0.10, 0.004], v2: [-0.17, 0.01], warp: 0.45, edge: [0.1, 0.03, 0.75] }); yield;
      K.haze({ x0: -40, x1: 44, y0: -0.4, y1: 3.2, z: -17, col: 0xaab8c0, col2: 0x5c6a74, opacity: 0.26, vert: true, sc: [0.04, 0.16], v1: [-0.05, 0.004], v2: [-0.08, 0.006], warp: 0.4, edge: [0.1, 0.03, 0.7] }); yield;
    }
  };

  window.AFKBrine = {
    HULLS, TEETH, ground, edge, HIGH,
    info: function () { const t = CLOCK.value, x = 0, z = edge(x), ph = (t + lead(x, z)) / PER, room = Math.max(0.2, HIGH - z); let front = -0.3; for (let i = 0; i < 2; i++) { const k = Math.floor(ph) - i, u = (ph - k) * PER, h = h1(k + 0.7), r = room * clamp(0.32 + 0.5 * h + 0.13 * Math.sin(x * 1.45 + h * 30) + 0.08 * Math.sin(x * 3.7 + h * 50)) + 0.3, q = Math.min(u / 1.3, 1); front = Math.max(front, -0.3 + r * (1 - (1 - q) * (1 - q)) * (1 - sm(1.5, 6, u))); } return { t, front: z + front, high: HIGH, flash: FL.value ? FL.value.x : 0 }; }
  };
})();
