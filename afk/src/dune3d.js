/* ==========================================================================
 * DEPTHCRAWL AFK - dune3d.js  (grey dunes over a buried road: the place of Ashdune Waste)
 * ==========================================================================
 * One classic script; it adds one region to scenery3d.js (loaded before it): DCScenery3D.REGIONS.afk_ashdune. No rules, no art file: everything is made here.
 * The noise picture, the clock and the hand tools are coast3d.js's (AFKCoast.pictures, CLOCK, kit).
 *
 *   AFKDune.DUNES              where the dunes lie: a line each (at: a point of the crest, a: the way the wind goes over it, half: half its length, h, c: how its crest winds)
 *   AFKDune.ground(x, z)       the land's height: 0 all over the fighting ground
 *   AFKDune.ROAD, WAY          the road's middle line; its waystones
 *   AFKDune.gust(t), info()    (tests) the wind's strength at a time, 0..1; { t, gust }
 *   AFKCoast.CLOCK.add         (to look at a moment) seconds the wind is ahead of the scene's clock
 *
 * The scene's units (a man 0.86), +z toward us. The camera's eye is 1.0 over the ground at z 2.9: what is behind a fighter's body is the land from z -1 to -6, what is behind its head all that is further;
 * the picture reaches some 4 degrees over the horizon (a thing at depth z shows up to about 1 + 0.07 x its distance). So the first dune lies near, its slip face toward us and in its own shade:
 * the tone the pale beasts stand out from. The sun (SUN) is low, from the left and behind; scene3d's LIGHT.afk_ashdune.from is the same way, for the shadows. The wind (WIND) blows from the left.
 * All that is of this place is lit by one piece of text (shade in BASE), not by the scene's lights, but for their shadows and the point lights of the fight.
 * A dune is a height over (p, e): p along it, e down the wind from its crest; the mesh has its crest as an edge, so it is sharp from any distance.
 * ========================================================================== */
(function () {
  'use strict';
  const SC = window.DCScenery3D, CO = window.AFKCoast; if (!SC || !CO) return;
  const { END, clamp, sm, mix, rnd, vn, fb, texOf, Geo, board, wind, straight, spar, rope, add3, sub, cross, nor } = CO.kit, CLOCK = CO.CLOCK, PI = Math.PI;
  const SUN = nor([-0.72, 0.42, -0.62]), WIND = [0.93, 0.36], GU = { value: 0 };
  const g2 = (x, w) => Math.exp(-(x / w) * (x / w));

  // ------------------------------------------------------------------ the land
  const DUNES = [
    { at: [-0.6, -5.0], a: 1.12, half: 7.6, h: 1.3, c: [[0.42, 0.62, 0.4], [0.16, 1.7, 2.0]], top: 1.4, near: 1, slump: 0.50 },
    { at: [10.2, -13.2], a: 0.10, half: 9.5, h: 1.75, c: [[1.1, 0.42, 1.3], [0.22, 1.3, 0.2]], top: -1, near: 1 },
    { at: [3.4, -19], a: 0.42, half: 9, h: 2.1, c: [[1.5, 0.36, 2.4], [0.3, 1.1, 1.0]], top: 0, near: 1 },
    { at: [-9, -15], a: 0.75, half: 11, h: 2.5, c: [[1.3, 0.33, 0.5], [0.3, 0.95, 2.0]], top: 0 },
    { at: [19, -25], a: 0.55, half: 15, h: 3.0, c: [[2.2, 0.24, 0.2], [0.5, 0.7, 1.0]], top: 0 },
    { at: [-4, -36], a: 0.62, half: 17, h: 3.5, c: [[2.8, 0.21, 1.9], [0.6, 0.6, 0.3]], top: 0 },
    { at: [-31, -38], a: 0.7, half: 18, h: 4.2, c: [[2.8, 0.19, 0.4], [0.6, 0.55, 1.3]], top: 0 },
    { at: [24, -50], a: 0.5, half: 24, h: 4.8, c: [[4.0, 0.15, 2.6], [0.9, 0.43, 0.3]], top: 0 },
    { at: [-12, -66], a: 0.6, half: 28, h: 5.8, c: [[4.5, 0.13, 0.9], [1.0, 0.38, 2.3]], top: 0 },
    { at: [44, -78], a: 0.5, half: 32, h: 6.6, c: [[5.5, 0.11, 0.1], [1.2, 0.33, 0.3]], top: 0 },
    { at: [-58, -84], a: 0.7, half: 34, h: 7.5, c: [[5.5, 0.10, 1.4], [1.2, 0.30, 0.3]], top: 0 },
    { at: [10, -112], a: 0.55, half: 46, h: 8.6, c: [[7.0, 0.08, 2.0], [1.6, 0.24, 0.3]], top: 0 }];
  DUNES.forEach((D, i) => { D.d = [Math.cos(D.a), Math.sin(D.a)]; D.p = [D.d[1], -D.d[0]]; D.i = i;
    D.crest = (p) => { let q = 0; for (const [a, f, o] of D.c) q += a * Math.sin(p * f + o); return q + 0.05 * D.h * (vn(p * 2.2 / Math.sqrt(D.h), i * 7, 1) - 0.5); };
    D.high = (p) => { const t = clamp(1 - Math.pow(Math.abs(p - (D.top || 0) * D.half * 0.12) / (D.half * (p > 0 ? 1 : 1)), 2)); return D.h * Math.pow(t, 0.8) * (D.slump ? D.slump + (1 - D.slump) * sm(-1.6, 2.0, p) : 1) * (0.82 + 0.36 * vn(p * 1.5 / D.h, i * 5, 3)); };
    D.up = (h) => 5.2 * h + 0.5; D.down = (h) => 2.1 * h + 0.15; });
  const lee = (t) => { const a = 1 - 1.22 * t, k = 0.16; return t >= 1 ? 0 : (0.5 * (a + Math.sqrt(a * a + k)) - 0.1155) / 0.9225; }, luv = (t) => (t >= 1 ? 0 : 0.5 * (1 - t) * (1 - t) * (1 + 2 * t) + 0.5 * (1 - t) * (1 - t));
  const over = (D, p, e) => { const h = D.high(p); return h <= 0 ? -1 : e < 0 ? h * luv(-e / D.up(h)) : h * lee(e / D.down(h)); };
  // sand gathered against what stands here: [x, z, how high, how wide]; it trails off down the wind
  const DRIFT = [];
  const lane = (x, z) => Math.max(0, z - 1.5, -1.25 - z, -2.3 - x, x - 6.0);
  function flat(x, z) {
    const o = lane(x, z); if (o <= 0) return 0; const k = sm(0, 1.4, o); let y = k * (0.30 * (fb(x * 0.33, 4, z * 0.33, 3) - 0.40) + 0.1 * (fb(x * 1.1, 8, z * 1.1, 2) - 0.36)) * (1 + 0.05 * Math.min(40, Math.max(0, -z - 6)));
    for (const [a, b, h, r] of DRIFT) { const dx = x - a, dz = z - b; if (dx * dx + dz * dz > r * r * 30) continue; const u = dx * WIND[0] + dz * WIND[1], v = -dx * WIND[1] + dz * WIND[0], w = u > 0 ? 2.6 : 1.0; y += h * Math.min(1, o * 3) * Math.exp(-(u * u) / (r * r * w * w) - (v * v) / (r * r * (1 + 0.1 * Math.max(0, u)))); }
    return y;
  }
  function ground(x, z) { let y = flat(x, z); if (z > -1.25) return y; for (const D of DUNES) { const dx = x - D.at[0], dz = z - D.at[1], p = dx * D.p[0] + dz * D.p[1]; if (Math.abs(p) >= D.half * 1.13) continue; const e = dx * D.d[0] + dz * D.d[1] - D.crest(p); if (e < -D.up(D.h * 1.2) || e > D.down(D.h * 1.2)) continue; const h = over(D, p, e), H = D.high(p), t = Math.abs(e) / (e < 0 ? D.up(H) : D.down(H)); if (h > 0 && t < 1) y = Math.max(y, h - 0.035 * t * t * t); } return y; }

  // the road: its middle line, smoothed; s along it, t across (to the right of its way)
  const ROAD = [[-12, 1.4], [-6, 0.35], [-3, 0.0], [0, -0.12], [2.4, -0.3], [3.75, -1.05], [4.5, -2.4], [4.55, -4.2], [3.85, -6.1], [3.3, -8.6], [3.6, -11.6], [4.6, -15.5]], WIDE = 0.98;
  const LINE = []; for (let i = 0; i < ROAD.length - 1; i++) { const a = ROAD[Math.max(0, i - 1)], b = ROAD[i], c = ROAD[i + 1], d = ROAD[Math.min(ROAD.length - 1, i + 2)]; for (let k = 0; k < 14; k++) { const t = k / 14, f = (n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); LINE.push([f(0), f(1), 0]); } }
  for (let i = 1; i < LINE.length; i++) LINE[i][2] = LINE[i - 1][2] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]);
  function onRoad(x, z) { let b = 1e9, s = 0, t = 9; for (let i = 1; i < LINE.length; i++) { const A = LINE[i - 1], B = LINE[i], ux = B[0] - A[0], uz = B[1] - A[1], l = B[2] - A[2], k = clamp(((x - A[0]) * ux + (z - A[1]) * uz) / (l * l)), dx = x - A[0] - ux * k, dz = z - A[1] - uz * k, d = dx * dx + dz * dz; if (d < b) { b = d; s = A[2] + l * k; t = (ux * dz - uz * dx) / l; t = Math.sign(t || 1) * Math.sqrt(d); } } return [s, t]; }
  const along = (s, t) => { let i = 1; while (i < LINE.length - 1 && LINE[i][2] < s) i++; const A = LINE[i - 1], B = LINE[i], l = B[2] - A[2], k = (s - A[2]) / l, ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l; return [A[0] + ux * l * k - uz * t, A[1] + uz * l * k + ux * t, Math.atan2(uz, ux)]; };

  // where the things stand; WAY: the waystones [x, z, how high, how wide, lean along x, lean along z, turn]
  const WAY = [[2.75, -2.55, 0.70, 0.17, -0.20, -0.10, -0.35], [-3.2, -1.75, 0.95, 0.19, 0.13, -0.10, 0.25], [2.75, -8.4, 1.05, 0.2, 0.14, 0.04, 0.2], [4.75, -11.6, 1.3, 0.24, -0.12, 0, 0], [3.4, -15.0, 1.5, 0.27, 0.1, 0, 0.2]];
  const WELL = [-1.32, -3.05], CART = [4.15, -4.9], TENT = [5.55, -5.95], BONES = [[-0.9, -12.2], [2.9, -13.8]];
  for (const w of WAY) DRIFT.push([w[0] + 0.1, w[1], 0.17 * w[2], 0.42 * w[2]]);
  DRIFT.push([WELL[0] - 0.42, WELL[1] - 0.1, 0.30, 0.55], [WELL[0] + 0.5, WELL[1] + 0.1, 0.13, 0.6], [CART[0] - 0.3, CART[1] + 0.1, 0.24, 0.6], [CART[0] + 0.7, CART[1] - 0.1, 0.16, 0.7], [TENT[0] - 1.0, TENT[1] + 0.1, 0.34, 0.7], [TENT[0] + 0.3, TENT[1] - 0.6, 0.4, 0.9]);

  // ------------------------------------------------------------------ the wind, from the clock alone: a gust now and then, over some seconds, no two alike
  const h1 = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
  function gust(t) { const P = 19; let g = 0; for (let k = Math.floor(t / P) - 1; k <= Math.floor(t / P); k++) { const a = t - k * P - 9 * h1(k + 0.5); if (a > 0) g = Math.max(g, sm(0, 2.6, a) * (1 - sm(4.2, 9.5, a)) * (0.45 + 0.55 * h1(k + 0.2))); } return g; }

  // ------------------------------------------------------------------ the text all share: the sky, the haze, the light, the wind
  const v3 = (a) => 'vec3(' + a.map((x) => x.toFixed(4)).join(', ') + ')';
  const BASE = `
    uniform float uT, uGu; uniform sampler2D uN; const vec3 SUN = ${v3(SUN)}; const vec2 WIND = vec2(${WIND[0].toFixed(3)}, ${WIND[1].toFixed(3)});
    float sq(float x) { return x*x; } float dt(float x) { return clamp(x, 0.0, 1.0); } float h1(float n) { return fract(sin(n*12.9898 + 4.1)*43758.5453); }
    // the dust in the air, brighter toward the sun
    vec3 air(vec3 d) { float g = dt(dot(normalize(vec3(d.x, 0.10, d.z)), normalize(vec3(SUN.x, 0.10, SUN.z)))); return vec3(0.385, 0.340, 0.280) + vec3(0.48, 0.33, 0.150)*(0.55*pow(g, 3.0) + 0.45*pow(g, 14.0)) + vec3(0.03, 0.022, 0.01)*uGu; }
    vec3 haze(vec3 c, vec3 w) { vec3 v = w - cameraPosition; float l = length(v), low = exp(-max(0.0, w.y)*0.30); return mix(c, air(v/l), 1.0 - exp(-pow(l*(0.0185 + 0.0085*uGu)*(0.55 + 0.45*low), 1.5))); }
    vec3 sky(vec3 d) {
      float y = max(d.y, 0.0), az = atan(d.x, -d.z); vec2 p = d.xz/(y + 0.10)*0.022 + vec2(uT*0.0005, 0.0); float a = texture2D(uN, p*vec2(1.0, 2.6)).r, b = texture2D(uN, p*vec2(2.3, 6.0) + 0.3).a, g = dt(dot(d, SUN));
      vec3 c = mix(vec3(0.43, 0.425, 0.42), vec3(0.15, 0.225, 0.325), smoothstep(0.015, 0.22, y)); c = mix(c, vec3(0.60, 0.56, 0.50), smoothstep(0.42, 0.72, a*0.7 + b*0.3)*0.40*smoothstep(0.015, 0.09, y)); c += vec3(0.42, 0.29, 0.14)*pow(g, 6.0) + vec3(0.7, 0.5, 0.28)*pow(g, 60.0);
      return mix(c, air(d), exp(-y*(30.0 - 14.0*uGu)));
    }
    // the light of the place on a surface: the low sun, the sky, what the lit sand throws back
    vec3 shade(vec3 c, vec3 n, float sh, float ao) { float s = max(0.0, dot(n, SUN))*sh; vec3 up = mix(vec3(0.30, 0.235, 0.165), vec3(0.265, 0.325, 0.43), 0.5 + 0.5*n.y); return c*(vec3(3.35, 2.32, 1.26)*s + up*ao*0.95 + vec3(0.10, 0.072, 0.045)*max(0.0, n.z)*ao); }
    // the wind on what is loose
    float blow(vec3 w) { return 0.55 + 0.25*sin(uT*0.7 + w.x*0.4) + 0.15*sin(uT*1.63 + w.x*0.9 + w.z) + 1.15*uGu; }
    vec3 SAND = vec3(0.415, 0.358, 0.278);
  `;
  const U = (K, o) => Object.assign({ uT: CLOCK, uGu: GU, uN: { value: K.coast.noise } }, o);

  // a material of this place: `frag` works out c (its colour), n (its way, in the world), ao, and may add light of its own (glow) or let the sun through (thru 0..1: thin cloth)
  function lit(K, o) {
    const m = new K.T.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 1, metalness: 0, fog: false }, o.mat)); if (o.keep) Object.assign(m, o.keep);
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U(K, o.u));
      s.vertexShader = 'varying vec3 vW, vNw; varying vec2 vU; ' + BASE + (o.vhead || '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNw = normalize(mat3(modelMatrix)*normal); vU = uv; ' + (o.vert || '') + ' vW = (modelMatrix*vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = 'varying vec3 vW, vNw; varying vec2 vU;\n' + BASE + (o.head || '') + '\nvec3 gN, gGlow; float gAo, gThru, gSh;\n' + s.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
        .replace('#include <map_fragment>', '{ vec3 c = diffuseColor.rgb, n = normalize(vNw), glow = vec3(0.0); float ao = 1.0, thru = 0.0, sun = 1.0; if (!gl_FrontFacing) n = -n;\n' + o.frag + '\n diffuseColor.rgb = c; gN = normalize(n); gAo = ao; gThru = thru; gSh = sun; gGlow = glow; }')
        .replace('#include <color_fragment>', '').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN, 0.0)).xyz);')
        .replace('#include <opaque_fragment>', `{ float sh = getShadowMask()*gSh; outgoingLight = shade(diffuseColor.rgb, gN, sh, gAo) + diffuseColor.rgb*gThru*sh*vec3(1.7, 1.25, 0.78)*max(0.0, -dot(gN, SUN)) + gGlow;
          #if NUM_POINT_LIGHTS > 0
            for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 q = pointLights[i].position + vViewPosition; float l = length(q); outgoingLight += diffuseColor.rgb*pointLights[i].color*getDistanceAttenuation(l, pointLights[i].distance, pointLights[i].decay)*max(0.0, dot(normal, q/max(l, 0.001)))*0.32; }
          #endif
          }\n#include <opaque_fragment>`)
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vW);\n#include <tonemapping_fragment>'); };
    m.customProgramCacheKey = () => 'afkDune' + o.key; return m;
  }

  // ------------------------------------------------------------------ the sky
  function sky(K) {
    const T = K.T, m = new T.ShaderMaterial({ uniforms: U(K), side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.0); gl_Position = p.xyww; }', fragmentShader: BASE + 'varying vec3 vD; void main() { gl_FragColor = vec4(sky(normalize(vD)), 1.0);' + END + '}' });
    const me = new T.Mesh(new T.SphereGeometry(60, 48, 24), m); me.renderOrder = -20; me.frustumCulled = false; me.name = 'dune:sky'; K.add(me, { receive: false });
  }

  // where the dunes throw their shadows: how much of the sun a place on the land has (the land's own heights, looked along toward the sun)
  const MAP = { x: -13, z: -29, w: 34, n: 340 }; let SHADE = null;
  function* shadeMap() {
    if (SHADE) return SHADE; const { x: X, z: Z, w: S, n } = MAP, H = new Float32Array(n * n), d = new Uint8Array(n * n * 4), hx = SUN[0] / Math.hypot(SUN[0], SUN[2]), hz = SUN[2] / Math.hypot(SUN[0], SUN[2]), up = SUN[1] / Math.hypot(SUN[0], SUN[2]); let t0 = performance.now();
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) H[j * n + i] = ground(X + S * i / (n - 1), Z + S * j / (n - 1)); if (performance.now() - t0 > 4) { yield; t0 = performance.now(); } }
    const at = (u, v) => { if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1) return -9; const a = u | 0, b = v | 0, p = u - a, q = v - b, o = b * n + a; return (H[o] * (1 - p) + H[o + 1] * p) * (1 - q) + (H[o + n] * (1 - p) + H[o + n + 1] * p) * q; }, f = (n - 1) / S;
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const o = j * n + i; let l = 1; for (let s = 0.16; s < 7.5; s *= 1.13) { const y = at(i + hx * s * f, j + hz * s * f) - H[o] - s * up, v = 0.5 - y / (0.03 + 0.05 * s); if (v < l) { l = v; if (l <= 0) break; } } d[o * 4] = clamp(l) * 255; d[o * 4 + 3] = 255; } if (performance.now() - t0 > 4) { yield; t0 = performance.now(); } }
    return (SHADE = { n, d });
  }

  // ------------------------------------------------------------------ the sand, and the road under it
  const SLABS = `
    // the paving, worked out in the road's own way (s along, t across): x how high its stone stands (0 the joint), yz its tilt, w which stone
    vec4 slab(vec2 r) {
      float hw = ${WIDE.toFixed(2)}, w = 0.49, k = floor(r.y/w + 0.5*0.0), fy = r.y/w - k, L = 0.62 + 0.20*h1(k + 3.0), o = r.x/L + h1(k*7.0 + 1.0), i = floor(o), fx = o - i, id = h1(k*13.0 + i*3.7); if (abs(k + 0.5) > 2.0) return vec4(0.0, 0.0, 0.0, id);
      // (now and then a stone is split in two)
      if (id > 0.62) { float m = 0.38 + 0.3*h1(id*91.0); if (fx < m) { fx /= m; L *= m; } else { fx = (fx - m)/(1.0 - m); L *= 1.0 - m; id = h1(id*57.0); } }
      vec2 e = vec2(min(fx, 1.0 - fx)*L, min(fy, 1.0 - fy)*w); float wob = 0.020*(texture2D(uN, r*0.9 + id).g - 0.5) + 0.010*(texture2D(uN, r*2.7).g - 0.5), q = 0.045, d = min(min(e.x, e.y), length(max(vec2(q) - e, 0.0)) > 0.0 && e.x < q && e.y < q ? q - length(vec2(q) - e) : 1.0) - 0.010 + wob;
      vec2 tl = (vec2(h1(id*31.0), h1(id*47.0)) - 0.5)*0.16; float h = 0.30 + 0.62*h1(id*17.0) + dot(tl, vec2((fx - 0.5)*L, (fy - 0.5)*w))*16.0;
      return vec4(d > 0.0 ? h*smoothstep(0.0, 0.016, d) : 0.0, tl, id); }
    float level(vec2 p, float s) { return 0.10 + 1.15*texture2D(uN, p*0.115 + vec2(0.37, 0.12)).r + 0.62*(texture2D(uN, p*0.31 + 0.6).a - 0.5) - 0.12*texture2D(uN, p*0.9).g; }
  `;
  function sandMat(K, A) {
    return lit(K, { key: 'Sand', mat: { side: K.T.DoubleSide }, keep: { duneA: A }, u: { uA: { value: A } }, vhead: 'attribute vec4 aG; varying vec4 vG;', vert: 'vG = aG;', head: 'uniform sampler2D uA; varying vec4 vG;' + SLABS, frag: `
      vec2 p = vW.xz; float l = length(vW - cameraPosition), side = vG.z, near = 1.0 - smoothstep(4.0, 13.0, l), big = texture2D(uN, p*0.037 + 0.2).r, md = texture2D(uN, p*0.16 + 0.1).a, fi = texture2D(uN, p*1.9).g, gr = texture2D(uN, p*7.3).g, dx = length(vec2(dFdx(p.x) + dFdy(p.x), dFdx(p.y) + dFdy(p.y)));
      // ripples: they run across the wind, bend round every rise, part and join; three sizes, each gone before the picture can no longer hold it
      vec2 w = WIND, x = vec2(-w.y, w.x); float lay = 1.0 - side, warp = texture2D(uN, p*0.085).r*9.0 + texture2D(uN, p*0.27 + 0.4).a*3.4, warp2 = texture2D(uN, p*0.085 + 0.031).r*9.0 + texture2D(uN, p*0.27 + 0.44).a*3.4; vec2 rp = vec2(0.0); float shy = 0.0, amp = smoothstep(0.25, 0.60, md + 0.25*(big - 0.3));
      float a1 = dot(p, w)*82.0 + dot(p, x)*7.0 + warp*3.1 + vW.y*22.0, a2 = dot(p, w)*82.0 - dot(p, x)*8.0 + warp2*3.1 + 2.0 + vW.y*22.0, pk = smoothstep(0.42, 0.58, texture2D(uN, p*0.6 + 0.7).a), k1 = (1.0 - smoothstep(0.9, 2.6, fwidth(a1)))*lay*(0.40 + 0.60*amp);
      float s1 = mix(cos(a1) + 0.45*cos(2.0*a1 + 0.7), cos(a2) + 0.45*cos(2.0*a2 + 0.7), pk), t1 = mix(sin(a1), sin(a2), pk); rp += w*s1*0.255*k1; shy += t1*0.10*k1;
      float b1 = dot(p, w)*17.0 + dot(p, x)*2.4 + warp*1.5 + vW.y*5.0, kb = (1.0 - smoothstep(0.9, 2.4, fwidth(b1)))*lay*smoothstep(3.0, 9.0, l)*(0.4 + 0.6*amp); rp += w*(cos(b1) + 0.35*cos(2.0*b1 + 0.6))*0.105*kb; float c1 = dot(p, w)*3.7 + dot(p, x)*0.8 + warp*0.8, kc = (1.0 - smoothstep(0.9, 2.4, fwidth(c1)))*lay*smoothstep(7.0, 22.0, l); rp += w*cos(c1)*0.085*kc;
      // grains, and patches where the ash has gathered: darker, greyer
      float ash = smoothstep(0.38, 0.72, big*0.65 + md*0.45); c = SAND*mix(vec3(1.06, 1.02, 0.95), vec3(0.80, 0.82, 0.86), ash)*(0.90 + 0.20*fi*near + 0.16*(gr - 0.5)*near)*(1.0 - shy); n = normalize(n - vec3(rp.x, 0.0, rp.y)*1.0 + 0.05*near*vec3(gr - 0.5, 0.0, fi - 0.5));
      // the slip face: smooth, with the tongues that have run down it
      if (side > 0.5) { float u = vG.x, v = vG.y, tg = texture2D(uN, vec2(u*0.42 + 0.05*sin(v*6.0), v*0.16)).a, t2 = texture2D(uN, vec2(u*1.6 + 0.03*sin(v*11.0), v*0.34 + 0.3)).g, run = smoothstep(0.0, 0.12, v)*(1.0 - smoothstep(0.55, 0.95, v)); n = normalize(n + vec3((tg - 0.5)*0.20 + (t2 - 0.5)*0.11, 0.0, (t2 - 0.5)*0.06)*run); c *= 1.0 + ((tg - 0.5)*0.40 + (t2 - 0.5)*0.24)*run; }
      vec2 q = (p - vec2(${MAP.x.toFixed(1)}, ${MAP.z.toFixed(1)}))/${MAP.w.toFixed(1)}; vec2 qe = min(q, 1.0 - q); if (min(qe.x, qe.y) > 0.0) sun = mix(1.0, texture2D(uA, q*${((MAP.n - 1) / MAP.n).toFixed(5)} + ${(0.5 / MAP.n).toFixed(5)}).r, smoothstep(0.0, 0.04, min(qe.x, qe.y))); if (side > 0.5) sun = 1.0; sun *= side > 0.5 ? smoothstep(0.03, 0.20, dot(normalize(vNw), SUN)) : smoothstep(0.0, 0.10, dot(normalize(vNw), SUN));
      // the road: stones where the sand lies thin
      float hide = 0.0; if (side < 0.5 && abs(vG.y) < ${(WIDE + 0.05).toFixed(2)}) { vec4 S = slab(vG.xy); float lv = level(p, vG.x) + 0.55*smoothstep(${(WIDE - 0.30).toFixed(2)}, ${(WIDE + 0.03).toFixed(2)}, abs(vG.y) + 0.16*(md - 0.5)) + 0.28*smoothstep(3.0, 9.0, -p.y) + vG.w; lv = max(lv - 0.20*exp(-sq((p.x - 1.9)/1.5)), 0.09); float on = smoothstep(-0.015, 0.05, S.x - lv - 0.10*(fi - 0.5));
        // (toward the sun: a stone standing there throws its edge's shade on the sand here)
        vec2 to = vec2(vG.x, vG.y) + vec2(-0.030, -0.022); vec4 S2 = slab(to); float up = max(0.0, S2.x - max(lv, S.x)); sun *= 1.0 - (1.0 - on)*smoothstep(0.02, 0.35, up)*near; ao *= 1.0 - 0.35*(1.0 - on)*smoothstep(0.0, 0.2, up)*near;
        float a = texture2D(uN, vG.xy*0.42 + S.w*5.0).g, b = texture2D(uN, vG.xy*1.6 + S.w*3.0).g, cr = smoothstep(0.80, 0.93, texture2D(uN, vG.xy*0.21 + S.w*7.0).b), rut = exp(-sq((abs(vG.y) - 0.46)/0.10)), pit = smoothstep(0.62, 0.80, b);
        vec3 st = mix(vec3(0.200, 0.176, 0.150), vec3(0.145, 0.140, 0.136), h1(S.w*23.0))*(0.62 + 0.42*a + 0.42*b)*(1.0 - 0.55*cr)*(1.0 - 0.35*pit)*(0.85 + 0.3*h1(S.w*5.0)); float ed = smoothstep(0.0, 0.9, S.x/max(0.05, 0.30 + 0.62*h1(S.w*17.0))); st *= 0.76 + 0.24*ed;
        st = mix(st, c*0.92, 0.55*smoothstep(0.45, 0.70, texture2D(uN, vG.xy*0.7 + 0.2).a + 0.25*(b - 0.5)) + 0.0*rut);
        // (its slope: tilt, worn edges from how the height changes across the picture)
        vec3 px = dFdx(vW), py = dFdy(vW); vec2 g = vec2(0.0); { float e = 0.012, hx = slab(vG.xy + vec2(e, 0.0)).x - S.x, hy = slab(vG.xy + vec2(0.0, e)).x - S.x; g = clamp(vec2(hx, hy)*0.9, -0.55, 0.55); } vec3 m = normalize(vec3(-g.x*0.9 + S.y + 0.24*(a - 0.5), 1.0, -g.y*0.9 + S.z + 0.24*(b - 0.5)));
        c = mix(c, st, on); n = normalize(mix(n, m, on)); hide = on; }
      // sand on the move: low streamers over everything, quick, drawn out along the wind
      vec2 sp = vec2(dot(p, w), dot(p, x)); float str = texture2D(uN, vec2(sp.x*0.055 - uT*0.105, sp.y*0.42 + 0.06*sin(sp.x*0.8 - uT))).r*0.65 + texture2D(uN, vec2(sp.x*0.13 - uT*0.22, sp.y*1.05)).g*0.35, go = smoothstep(0.52 - 0.13*uGu, 0.74 - 0.08*uGu, str)*(0.40 + 0.40*uGu)*lay; c = mix(c, SAND*1.10, go*hide); c *= 1.0 + 0.34*go; n = normalize(mix(n, normalize(vNw), go*0.8)); ao *= 1.0 - 0.0*go;` });
  }
  function* sand(K, m) {
    const T = K.T, fine = K.q.density >= 1, nx = fine ? 190 : 130, Z = []; for (let z = 5.5, d = 0.16; z > -130;) { Z.push(z); if (z < 1.8 && z > -8) d = 0.085; else if (z <= -8) d = 0.085 + (-z - 8) * 0.045; z -= d; } Z.push(-135);
    const n = Z.length * (nx + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), G = new Float32Array(n * 4), I = [], uv = new Float32Array(n * 2); let t0 = performance.now();
    for (let j = 0; j < Z.length; j++) { const z = Z[j], w = 9.5 + Math.max(0, -z - 3) * 1.25; for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, x = 1.2 + w * u * (0.7 + 0.3 * u * u), k = j * (nx + 1) + i, y = flat(x, z), e = 0.05; P.set([x, y, z], k * 3); const q = nor([-(flat(x + e, z) - y) / e, 1, -(flat(x, z + e) - y) / e]); N.set(q, k * 3);
        const r = z > -17 && x > -13 && x < 9 ? onRoad(x, z) : [0, 9]; let ds = 0; if (Math.abs(r[1]) < 1.4) ds = 0.5 * sm(0.03, 0.16, y); G.set([r[0], r[1], 0, ds], k * 4); if (i && j) I.push(k - nx - 2, k, k - 1, k - nx - 2, k - nx - 1, k); } if (performance.now() - t0 > 4) { yield; t0 = performance.now(); } }
    const mk = (name, P, N, G, I) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute('aG', new T.BufferAttribute(new Float32Array(G), 4)); g.setIndex(I); const me = new T.Mesh(g, m); me.name = name; me.frustumCulled = false; K.add(me, { cast: false, receive: true }); }; void uv;
    mk('dune:sand', P, N, G, I); yield;
    // the dunes: two sheets each that meet in the crest
    const dP = [], dN = [], dG = [], dI = []; t0 = performance.now();
    for (const D of DUNES) { const st = D.near ? 0.10 : 0.10 * D.h, L = D.half * 1.12, nu = Math.ceil(2 * L / st);
      for (const s of [0, 1]) { const nv = s ? 18 : 16, b = dP.length / 3; for (let i = 0; i <= nu; i++) { const p = -L + 2 * L * i / nu, h = Math.max(0.0, D.high(p)), W = s ? D.down(h) : -D.up(h), q = D.crest(p); for (let j = 0; j <= nv; j++) { const t = Math.pow(j / nv, s ? 1.25 : 1.5), e = W * t, f = (a, b2) => over(D, a, b2), y = Math.max(-0.4, f(p, s ? e + 1e-5 : e - 1e-5)), o = q + e, X = D.at[0] + D.p[0] * p + D.d[0] * o, Zz = D.at[1] + D.p[1] * p + D.d[1] * o;
            // (its slope at that place on the ground: along the crest's way the crest itself has moved)
            const E = 0.02 * D.h, he = (f(p, e + (s ? E : -E)) - y) / (s ? E : -E), dp = (Math.max(-0.4, f(p + E, clampE(s, e - (D.crest(p + E) - q)))) - y) / E, g = [D.p[0] * dp + D.d[0] * he, D.p[1] * dp + D.d[1] * he]; dP.push(X, y - 0.035 * t * t * t - (h < 0.02 ? 0.05 : 0), Zz); const m3 = nor([-g[0], 1, -g[1]]); dN.push(m3[0], m3[1], m3[2]);
            if (s) dG.push(p, t, 1, 0); else { const r = Zz > -17 && Zz < -1 ? onRoad(X, Zz) : [0, 9]; dG.push(r[0], r[1], 0, 0.5 * sm(0.03, 0.2, y)); }
            if (i && j) { const a = b + i * (nv + 1) + j; if (s) dI.push(a - nv - 2, a, a - 1, a - nv - 2, a - nv - 1, a); else dI.push(a - nv - 2, a - 1, a, a - nv - 2, a, a - nv - 1); } } if (performance.now() - t0 > 4) { yield; t0 = performance.now(); } } } }
    // (every triangle's face up)
    for (let t = 0; t < dI.length; t += 3) { const a = dI[t] * 3, b = dI[t + 1] * 3, c = dI[t + 2] * 3; if ((dP[b + 2] - dP[a + 2]) * (dP[c] - dP[a]) - (dP[b] - dP[a]) * (dP[c + 2] - dP[a + 2]) < 0) { const o = dI[t + 1]; dI[t + 1] = dI[t + 2]; dI[t + 2] = o; } } yield;
    mk('dune:dunes', dP, dN, dG, dI); yield;
  }
  const clampE = (s, e) => (s ? Math.max(1e-5, e) : Math.min(-1e-5, e));

  // ------------------------------------------------------------------ stone, wood, bone, cloth. vertex colour: r its tone, g how much sand lies on it, b how far the wind moves it
  const foot = (p, k) => clamp(1 - (p[1] - ground(p[0], p[2])) / (k || 0.14));
  const STONE = `
    vec3 q3 = vW*0.55 + vColor.r*3.7; vec3 bw = pow(abs(n), vec3(4.0)); bw /= bw.x + bw.y + bw.z; float a = texture2D(uN, q3.zy).g*bw.x + texture2D(uN, q3.xz).g*bw.y + texture2D(uN, q3.xy).g*bw.z, b = texture2D(uN, q3.zy*4.1).g*bw.x + texture2D(uN, q3.xz*4.1).g*bw.y + texture2D(uN, q3.xy*4.1).g*bw.z, md = texture2D(uN, vW.xy*0.21 + vW.z*0.13).a, bed = texture2D(uN, vec2(vW.x*0.10 + vW.z*0.07, vW.y*2.3 + 0.25*md + vColor.r)).r;
    c = mix(vec3(0.245, 0.215, 0.180), vec3(0.170, 0.160, 0.150), fract(vColor.r*7.3))*(0.55 + 0.45*a + 0.40*b)*(0.72 + 0.55*bed); n = normalize(n + 0.55*(a - 0.5)*vec3(1.0, 0.4, -0.7) + 0.45*(b - 0.5)*vec3(-0.6, 0.5, 1.0) + vec3(0.0, 0.55*(bed - 0.5), 0.0)); float pit = smoothstep(0.66, 0.86, b); c *= 1.0 - 0.20*pit; ao *= 1.0 - 0.15*pit;`;
  const DUST = 'float ds = smoothstep(0.30, 0.75, vColor.g + 0.45*(b - 0.5) + 0.55*max(0.0, n.y - 0.55) + 0.25*(md - 0.5)); c = mix(c, SAND*(0.84 + 0.24*b), ds); ao *= mix(1.0, 0.72, vColor.g*(1.0 - ds));';
  // a stone: a box with worn edges, its faces uneven. o middle, X Y Z its ways (unit), S half sizes; bend(q) -> q draws it out (taper)
  function stone(G, o, X, Y, Z, S, seed, col, bend, n, rough) {
    n = n || 5; rough = rough === undefined ? 0.10 : rough; const E = 7; for (let f = 0; f < 6; f++) { const ax = f >> 1, sg = f & 1 ? 1 : -1, b = G.P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { let q = [0, 0, 0]; q[ax] = sg; q[(ax + 1) % 3] = i / n * 2 - 1; q[(ax + 2) % 3] = j / n * 2 - 1; const u = [q[0], q[1], q[2]], l = Math.pow(Math.pow(Math.abs(q[0]), E) + Math.pow(Math.abs(q[1]), E) + Math.pow(Math.abs(q[2]), E), 1 / E); q = q.map((v) => v / l); const m = q.map((v, k) => Math.sign(v) * Math.pow(Math.abs(v), E - 1) / S[k]), ml = Math.hypot(...m), k0 = Math.min(S[0], S[1], S[2]), w = 1.6 / Math.max(0.06, k0 * 2.4), p0 = q.map((v, k) => v * S[k]), dd = rough * k0 * 2.4 * (fb(p0[0] * w + seed, p0[1] * w + seed * 2.3, p0[2] * w, 3) - 0.46); let p = p0.map((v, k) => v + m[k] / ml * dd); if (bend) p = bend(p, S);
        const W = add3(add3(add3(o, X, p[0]), Y, p[1]), Z, p[2]), N = nor(add3(add3(add3([0, 0, 0], X, m[0]), Y, m[1]), Z, m[2])); G.pt(W, N, f === 5 ? [p[0] / S[0], p[1] / S[1]] : [9, 9], col(W)); void u; if (i && j) { const a = b + j * (n + 1) + i; G.I.push(a - n - 2, a - 1, a, a - n - 2, a, a - n - 1); } } } }
  const frame = (yaw, lx, lz) => { const Y = nor([lx, 1, lz]), X = nor(sub([Math.cos(yaw), 0, -Math.sin(yaw)], Y.map((v) => v * (Y[0] * Math.cos(yaw) - Y[2] * Math.sin(yaw))))); return [X, Y, cross(X, Y)]; };

  function* stones(K) {
    const T = K.T, G = Geo(), R = rnd(41); let id = 0; const tone = (mark) => { const t = R(); return (p) => [t, foot(p, 0.15), mark || 0]; };
    // the waystones: tapered, their heads worn round; each has the road's mark cut in it
    for (const [x, z, h, w, lx, lz, yaw] of WAY) { const F = frame(yaw, lx, lz), y = ground(x, z); stone(G, add3([x, y - 0.22, z], F[1], h * 0.5 + 0.1), F[0], F[1], F[2], [w, h * 0.5 + 0.12, w * 0.62], 3 + id++ * 5, tone(1), (p, S) => { const t = p[1] / S[1] * 0.5 + 0.5, k = 1.08 - 0.26 * t - 0.30 * sm(0.80, 1.0, t); return [p[0] * k + 0.02 * Math.sin(t * 5 + id), p[1] - 0.05 * sm(0.7, 1, t) * (p[0] / S[0] + 1), p[2] * k]; }, 12, 0.24); } yield;
    // the well's ring: courses of blocks, the top one broken; earth packed behind them
    const [wx, wz] = WELL, wy = ground(wx, wz) - 0.12, r0 = 0.44; for (let c = 0; c < 5; c++) { const nb = 13, off = c % 2 * 0.5 + 0.13 * R(); for (let i = 0; i < nb; i++) { if (c === 4 && (i === 2 || i === 3 || i === 8 || i === 11)) continue; const a = (i + off) / nb * 2 * PI + 0.05 * (R() - 0.5), r = r0 + 0.02 * (R() - 0.5) - 0.012 * c, rad = [Math.cos(a), 0, Math.sin(a)], tan = [-Math.sin(a), 0, Math.cos(a)], tip = nor([0.06 * (R() - 0.5), 1, 0.06 * (R() - 0.5)]); stone(G, [wx + rad[0] * r, wy + 0.055 + c * 0.106, wz + rad[2] * r], tan, tip, rad, [r * PI / nb * (0.95 - 0.08 * R()), 0.055, 0.075 + 0.012 * R()], id++ * 1.7, tone(), null, 4, 0.16); } if (c === 2) yield; } yield;
    for (const [dx, dz, yaw] of [[-0.62, 0.30, 0.6], [0.55, 0.52, 1.9], [0.78, 0.1, 0.3], [-0.2, 0.68, 2.6]]) { const F = frame(yaw, 0.5 * (R() - 0.5), 0.5 * (R() - 0.5)); stone(G, [wx + dx, ground(wx + dx, wz + dz) + 0.02, wz + dz], F[0], F[1], F[2], [0.10, 0.055, 0.075], id++ * 1.7, tone(), null, 5, 0.18); }
    // slabs of the road heaved up beside it and where it runs off between the dunes
    const len = LINE[LINE.length - 1][2]; for (let i = 0; i < 60; i++) { const s = 7 + (len - 9) * Math.pow(R(), 0.85), t = (R() < 0.5 ? -1 : 1) * (0.25 + 0.95 * R()), [x, z, yaw] = along(s, t); if (lane(x, z) < 0.12 || Math.hypot(x - wx, z - wz) < 0.8) continue; const F = frame(-yaw + 0.5 * (R() - 0.5), 0.55 * (R() - 0.5), 0.45 * (R() - 0.3)), k = 0.75 + 0.5 * R(); stone(G, [x, ground(x, z) - 0.012 + 0.035 * R(), z], F[0], F[1], F[2], [0.27 * k, 0.04, 0.21 * k], id++ * 1.3, tone(), null, 7, 0.22); if (i % 12 === 11) yield; } yield;
    const m = lit(K, { key: 'Stone', mat: { vertexColors: true }, frag: STONE + `
      if (abs(vU.x) < 1.0 && vU.y < 1.0 && vColor.b > 0.5) { vec2 e = vec2(vU.x, (vU.y - 0.42)*2.6); float cut = max(exp(-sq((e.y - 0.55 + 0.75*abs(e.x))/0.07))*step(abs(e.x), 0.48), exp(-sq((abs(e.y + 0.45) - 0.24*step(0.12, abs(e.y + 0.45)))/0.06))*step(abs(e.x + 0.05), 0.34))*smoothstep(0.30, 0.50, a + 0.2*md); c *= 1.0 - 0.62*cut; ao *= 1.0 - 0.4*cut; }` + DUST });
    void m; const me = wind(G).mesh(T, m, 'dune:stones'); K.add(me, { cast: true, receive: true }); yield;
    // the well's black mouth
    const d = new T.Mesh(new T.CircleGeometry(r0 - 0.03, 28), new T.MeshBasicMaterial({ color: 0x0a0806, fog: false })); d.rotation.x = -PI / 2; d.position.set(wx, wy + 0.27, wz); d.name = 'dune:mouth'; K.add(d, { receive: false }); yield;
  }

  // the well's frame, the cart, the tent's poles; ropes; cloth
  function* camp(K) {
    const T = K.T, R = rnd(58), W = Geo(), O = Geo(), C = Geo(), wood = (k) => { const t = (k || 1) * (0.7 + 0.5 * R()); return (p) => [t, 0.9 * foot(p, 0.12), 0]; }, hemp = (p) => [1, foot(p, 0.05), 0];
    // ---- the well: two forked posts, a windlass between them, a rope that still hangs with its bucket; rags travellers have tied there
    const [wx, wz] = WELL, wy = ground(wx, wz), post = (x, z, h, lx, r) => { const P = []; for (let i = 0; i <= 10; i++) { const t = i / 10; P.push([x + lx * t + 0.015 * Math.sin(t * 6 + x), wy - 0.15 + (h + 0.15) * t, z + 0.02 * Math.sin(t * 5)]); } spar(W, P, (t) => r * (1.1 - 0.25 * t), 10, wood(), 0.5); return P[10]; };
    const a = post(wx - 0.56, wz + 0.10, 0.98, 0.05, 0.045), b = post(wx + 0.57, wz - 0.12, 0.90, -0.09, 0.043); for (const [e, s] of [[a, -1], [b, 1]]) { spar(W, [add3(e, [0, -0.12, 0], 1), add3(e, [s * 0.05, 0.02, 0.05], 1), add3(e, [s * 0.09, 0.13, 0.07], 1)], (t) => 0.030 - 0.010 * t, 7, wood(), 0.4); }
    const ba = add3(a, [-0.22, -0.01, 0.03], 1), bb = add3(b, [0.25, 0.02, -0.04], 1); spar(W, straight(ba, bb, 10, [0, 0, 1], -0.03).map((e) => e.p), (t) => 0.036 - 0.006 * t, 10, wood(), 0.35);
    const at = (t) => add3(ba, sub(bb, ba), t); { const q = at(0.47), P = []; for (let i = 0; i <= 90; i++) { const t = i / 90, g = t * 2 * PI * 8; P.push([q[0] - 0.07 + 0.15 * t, q[1] - 0.028 + Math.cos(g) * 0.043, q[2] + Math.sin(g) * 0.043]); } spar(O, P, () => 0.0085, 5, hemp, 0, [0.03, 0.06]);
      const top = [q[0] + 0.08, q[1] - 0.06, q[2] + 0.03], l = 0.17, S = []; for (let i = 0; i <= 14; i++) S.push([top[0], top[1] - l * i / 14, top[2]]); const y0 = top[1], sw = (p) => [1, 0, clamp((y0 - p[1]) / 0.75)]; spar(O, S, () => 0.0085, 5, sw, 0, [0.03, 0.06]);
      // the bucket: staves and two hoops
      const c = [top[0], top[1] - l - 0.22, top[2]]; for (let i = 0; i < 11; i++) { const g = i / 11 * 2 * PI, g1 = (i + 0.5) / 11 * 2 * PI, u = [Math.cos(g1), 0, Math.sin(g1)], w = [-Math.sin(g1), 0, Math.cos(g1)], t = 0.8 + 0.4 * R(); board(W, [0, 0.5, 1].map((k) => ({ p: [c[0] + u[0] * (0.070 + 0.022 * k), c[1] + 0.17 * k, c[2] + u[2] * (0.070 + 0.022 * k)], n: u, w })), 0.052, 0.012, R, (p) => [t, 0, clamp((y0 - p[1]) / 0.75)], true); void g; }
      for (const k of [0.18, 0.8]) { const P = []; for (let i = 0; i <= 18; i++) { const g = i / 18 * 2 * PI, r = 0.079 + 0.022 * k; P.push([c[0] + Math.cos(g) * r, c[1] + 0.17 * k, c[2] + Math.sin(g) * r]); } spar(O, P, () => 0.006, 5, (p) => [0.35, 0, clamp((y0 - p[1]) / 0.75)], 0); } const bl = []; for (let i = 0; i <= 10; i++) { const g = i / 10 * PI; bl.push([c[0] + Math.cos(g) * 0.092, c[1] + 0.155 + Math.sin(g) * 0.065, c[2]]); } spar(O, bl, () => 0.006, 5, (p) => [0.7, 0, clamp((y0 - p[1]) / 0.75)], 0); } yield;
    // cloth: a sheet (u, v) -> place; loose(u, v) how far the wind moves it; kind 0 the awning's stripes, 1.. a rag's dye
    const cloth = (nu, nv, f, loose, kind) => { const b0 = C.P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v), e = 0.01, n = nor(cross(sub(f(u + e, v), p), sub(f(u, v + e), p))); C.pt(p, n, [u, v], [kind, 0, loose(u, v)]); if (i && j) { const q = b0 + j * (nu + 1) + i; C.I.push(q - nu - 2, q - 1, q, q - nu - 2, q, q - nu - 1); } } };
    for (const [t, l, w, k] of [[0.04, 0.42, 0.055, 1], [0.13, 0.30, 0.05, 2], [0.80, 0.50, 0.06, 3], [0.90, 0.34, 0.05, 1], [0.97, 0.26, 0.05, 2]]) { const q = at(t), ph = R() * 6; cloth(5, 14, (u, v) => [q[0] + (u - 0.5) * w * (1 - 0.35 * v) + 0.03 * Math.sin(v * 6 + ph) + 0.05 * v, q[1] - 0.02 - v * l, q[2] + 0.045 + 0.018 * Math.sin(v * 9 + ph)], (u, v) => 0.75 * v, k); }

    // ---- the cart, its back broken: the bed nose down in the sand, one wheel under it, one leaning by
    const [cx, cz] = CART, cy = ground(cx, cz), wheel = (o, X, Y, r) => { const Z = cross(X, Y), ring = (rr, th, n, w) => { const P = []; for (let i = 0; i <= n; i++) { const g = i / n * 2 * PI; P.push(add3(add3(o, X, Math.cos(g) * rr), Y, Math.sin(g) * rr)); } spar(W, P, () => th, 7, wood(w), 0.15); }; ring(r, 0.030, 30, 0.9); ring(r * 0.94, 0.024, 30, 0.8); for (let i = 0; i < 9; i++) { if (i === 5) continue; const g = i / 9 * 2 * PI + 0.2, d = add3(add3([0, 0, 0], X, Math.cos(g)), Y, Math.sin(g)); spar(W, [add3(o, d, 0.05), add3(o, d, r * 0.95)], (t) => 0.019 - 0.004 * t, 7, wood(), 0.2); } spar(W, [add3(o, Z, -0.09), add3(o, Z, -0.03), add3(o, Z, 0.03), add3(o, Z, 0.09)], (t) => 0.045 + 0.022 * Math.sin(t * PI), 10, wood(0.8), 0.1); };
    { const L = nor([0.93, -0.30, 0.22]), S0 = nor(cross(L, [0.12, 1, 0.10])), N = nor(cross(S0, L)), o = [cx, cy + 0.44, cz], P = (l, s, n) => add3(add3(add3(o, L, l), S0, s), N, n || 0);
      for (const s of [-0.27, 0.27]) spar(W, [P(-0.75, s, -0.03), P(0, s, -0.03), P(0.72, s, -0.03), P(1.25, s * 0.85, 0.02)], (t) => 0.034 - 0.010 * t, 8, wood(), 0.2); for (let i = 0; i < 9; i++) { if (i === 3 || i === 6) continue; const l = -0.68 + i * 0.165, k = (R() - 0.5) * 0.05; board(W, straight(P(l, -0.34 + k, 0.02), P(l + 0.02 * (R() - 0.5), 0.34 + k, 0.02 + 0.02 * R()), 4, N), 0.145, 0.022, R, wood()); }
      for (const s of [-0.33, 0.33]) { for (const [l, h] of [[-0.66, 0.36], [-0.1, 0.33], [0.5, 0.22]]) spar(W, [P(l, s, 0), P(l - 0.02, s * 1.08, h)], () => 0.018, 7, wood(), 0.2); for (const [h, e] of [[0.12, 0.55], [0.26, s > 0 ? 0.10 : 0.5]]) board(W, straight(P(-0.76, s * 1.07, h), P(e, s * 1.09, h - 0.03), 6, S0), 0.10, 0.018, R, wood()); }
      wheel(P(-0.12, 0.44, -0.10), nor(L), nor(N), 0.36); const g = [cx - 0.98, ground(cx - 0.98, cz + 0.45), cz + 0.45], Y = nor([-0.16, 1, -0.34]), X = nor(cross(Y, nor([0.35, 0.2, 1]))); wheel(add3(g, Y, 0.27), X, Y, 0.36); } yield;

    // ---- the bandits' awning: a bleached sheet over four poles, one gone, that corner loose in the wind; the back of it sunk in a drift
    const [tx, tz] = TENT, gy = (x, z) => ground(tx + x, tz + z), PO = [[-0.95, 0.62, 1.30, -0.06], [0.95, 0.75, 1.16, 0.10], [-1.05, -0.62, 0.95, -0.05], [0.98, -0.60, 0.62, 0.12]], tops = PO.map(([x, z, h, l]) => { const y = gy(x, z), P = straight([tx + x, y - 0.2, tz + z], [tx + x + l, y + h, tz + z], 8, [0, 0, 1], 0.02).map((e) => e.p); spar(W, P, (t) => 0.030 - 0.006 * t, 8, wood(1.1), 0.35); return add3(P[8], [0, -0.03, 0], 1); });
    for (const [i, x, z] of [[0, -1.75, 1.0], [1, 1.75, 1.15], [2, -1.8, -1.0]]) spar(O, rope(tops[i], [tx + x, gy(x, z) + 0.01, tz + z], 0.03, 8), () => 0.0075, 5, hemp, 0, [0.03, 0.06]);
    cloth(44, 26, (u, v) => { const k = (a, b) => { const p = tops[a], q = tops[b]; return [mix(p[0], q[0], u), mix(p[1], q[1], u) - 0.20 * 4 * u * (1 - u) * 0.55, mix(p[2], q[2], u)]; }, f = k(0, 1), g = k(2, 3), e = [mix(f[0], g[0], v), mix(f[1], g[1], v) - 0.10 * 4 * v * (1 - v), mix(f[2], g[2], v)]; const x = e[0] + (u - 0.5) * 0.16, z = e[2] + (0.5 - v) * 0.14; return [x, e[1] + 0.012 * Math.sin(u * 23 + v * 5) + 0.01 * Math.sin(v * 17), z]; }, (u, v) => 0.16 * Math.sin(u * PI) * Math.sin(v * PI) + 0.22 * Math.pow(u, 3) * v * v, 0);
    // (its front hem hangs down, torn)
    cloth(44, 8, (u, v) => { const p = tops[0], q = tops[1]; return [mix(p[0], q[0], u) + (u - 0.5) * 0.16, mix(p[1], q[1], u) - 0.44 * u * (1 - u) + 0.012 * Math.sin(u * 23) - 0.24 * v, mix(p[2], q[2], u) + 0.07 + 0.02 * Math.sin(u * 19) * v]; }, (u, v) => 0.42 * v, 0.5); yield;
    // sacks and a jar under it, a spear stuck in the sand with a strip of red
    for (const [x, z, r, s] of [[-0.35, 0.1, 0.17, 1], [-0.05, 0.22, 0.15, 2], [-0.22, -0.12, 0.16, 3]]) { const y = gy(x, z), F = frame(s, 0.1, 0.1); stone(C, [tx + x, y + r * 0.55, tz + z], F[0], F[1], F[2], [r, r * 0.72, r * 0.8], s * 7, () => [4, 0, 0], (p, S) => { const t = p[1] / S[1]; return [p[0] * (1 - 0.28 * Math.max(0, t)), p[1], p[2] * (1 - 0.28 * Math.max(0, t))]; }, 8, 0.2); }
    { const x = tx - 1.55, z = tz + 0.9, y = ground(x, z); spar(W, [[x, y - 0.1, z], [x + 0.05, y + 0.6, z], [x + 0.1, y + 1.3, z - 0.02]], () => 0.014, 7, wood(0.9), 0.1); cloth(5, 12, (u, v) => [x + 0.09 + 0.36 * v, y + 1.24 - 0.10 * u - 0.05 * v, z + 0.02 * Math.sin(v * 7)], (u, v) => 0.5 * v, 1); } yield;

    const sway = 'float bl = vColor.b; if (bl > 0.0) { vec3 q = position; float f = blow(q); transformed += vec3(WIND.x, 0.0, WIND.y)*bl*(0.16*f + 0.05*sin(uT*3.1 + q.y*4.0 + q.x*2.0)*f); transformed.y += bl*0.05*f; }';
    const wm = lit(K, { key: 'Wood', mat: { vertexColors: true }, vert: sway, frag: 'float a = texture2D(uN, vec2(vU.x*0.31, vU.y*0.085)).g, b = texture2D(uN, vec2(vU.x*1.25, vU.y*0.21)).g, md = texture2D(uN, vW.xy*0.4 + vW.z*0.3).a; c = mix(vec3(0.180, 0.150, 0.120), vec3(0.235, 0.215, 0.190), md)*vColor.r*(0.40 + 0.75*a + 0.45*b)*(1.0 - 0.5*smoothstep(0.62, 0.80, b)); n = normalize(n + 0.45*vec3(a - 0.5, 0.0, b - 0.5)); ' + DUST });
    K.add(wind(W).mesh(T, wm, 'dune:timber'), { cast: true, receive: true }); yield;
    K.add(wind(O).mesh(T, lit(K, { key: 'Rope', mat: { vertexColors: true }, vert: sway, frag: 'float b = texture2D(uN, vec2(vU.x + vU.y*2.0, vU.y)).g, md = b; c = vec3(0.30, 0.255, 0.185)*vColor.r*(0.5 + b); ' + DUST }), 'dune:rope'), { cast: true, receive: true }); yield;
    const cm = lit(K, { key: 'Cloth', mat: { vertexColors: true, side: T.DoubleSide }, vert: 'float bl = vColor.b; if (bl > 0.0) { vec3 q = position; float f = blow(q), s = uT*6.2 - q.x*7.0 + q.y*5.0; transformed += vec3(WIND.x, 0.0, WIND.y)*bl*(0.42*f + 0.06*sin(s)*f) + vec3(-WIND.y, 0.35, WIND.x)*bl*0.13*sin(s*1.0 + uv.y*3.0)*(0.5 + 0.5*f) + vec3(0.0, bl*bl*0.20*f, 0.0); }', frag: `
      float k = vColor.r, wv = texture2D(uN, vU*vec2(9.0, 7.0)).g, md = texture2D(uN, vU*0.37 + k*0.3).a, b = texture2D(uN, vU*1.3 + k).g, big = texture2D(uN, vU*0.21 + 0.15).r;
      if (k < 0.9) { float hem = k > 0.2 ? smoothstep(0.55, 1.0, vU.y + 0.8*(b - 0.5) + 0.5*(md - 0.5)) : 0.0; if (hem > 0.6 || (k < 0.2 && md*0.65 + b*0.35 > 0.735)) discard; float st = smoothstep(0.42, 0.46, abs(fract(vU.x*6.0) - 0.5)*2.0*0.5 + 0.21) ; c = mix(vec3(0.46, 0.415, 0.335), vec3(0.30, 0.145, 0.105), (1.0 - smoothstep(0.24, 0.27, abs(fract(vU.x*5.0) - 0.5)))*(0.75 - 0.45*big)); c = mix(c, vec3(0.42, 0.385, 0.32), 0.25 + 0.35*big); c *= 0.0*st + 1.0; }
      else if (k < 1.5) c = vec3(0.34, 0.105, 0.075); else if (k < 2.5) c = vec3(0.42, 0.385, 0.32); else if (k < 3.5) c = vec3(0.115, 0.165, 0.205); else c = vec3(0.27, 0.225, 0.165);
      if (k > 0.9 && k < 3.5 && vU.y > 0.80 + 0.5*(b - 0.5)) discard; c = mix(c, SAND, 0.18 + 0.25*md)*(0.72 + 0.42*wv)*(0.75 + 0.5*b); thru = k > 3.5 ? 0.0 : 0.55; n = normalize(n + 0.25*vec3(b - 0.5, 0.0, md - 0.5));` });
    cm.shadowSide = T.DoubleSide; const ce = wind(C).mesh(T, cm, 'dune:cloth'); ce.frustumCulled = false; K.add(ce, { cast: true, receive: true }); yield;
  }

  // ------------------------------------------------------------------ what the worm has left: ribs of a great beast along the first dune's crest, its backbone breaking out of the sand; bones by the road
  function* bones(K) {
    const T = K.T, R = rnd(29), G = Geo(), col = (p) => [0.5 + 0.5 * vn(p[0] * 3, p[1] * 3, p[2] * 3), 0.9 * foot(p, 0.16), 0], [A, B] = BONES, d = nor([B[0] - A[0], 0, B[1] - A[1]]), s = [-d[2], 0, d[0]], n = 8;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), c = [mix(A[0], B[0], t), 0, mix(A[1], B[1], t)], k = 1.12 * (0.55 + 0.62 * Math.sin(PI * (0.18 + 0.66 * t))), y = ground(c[0], c[2]) - 0.10 - 0.16 * t; for (const q of [-1, 1]) { if (q > 0 && (i === 2 || i === 6) || q < 0 && i === 5) continue; const cut = q > 0 && i === 4 ? 0.5 : q < 0 && i === 1 ? 0.62 : 1, P = [], lean = 0.16 + 0.10 * R(), m = 20, w = 0.62 * k; for (let j = 0; j <= m; j++) { const g = j / m * cut, a = -0.35 + g * 2.55, e = Math.cos(a) * w, h = (Math.sin(a) + 0.34) * w * 1.42; P.push([c[0] + s[0] * q * e + d[0] * (lean * h + 0.02 * Math.sin(g * 9 + i)), y + h, c[2] + s[2] * q * e + d[2] * lean * h]); } spar(G, P, (r) => k * 0.062 * (0.78 + 0.35 * Math.sin(PI * (0.15 + r * 0.6))) * (cut < 1 ? 1 : 1 - 0.72 * Math.pow(r, 2.6)), 9, col, 0.28); } if (i % 3 === 2) yield; }
    // the backbone: blocks with a spine each, sinking away
    for (let i = 0; i < 15; i++) { const t = i / 14 * 1.35 - 0.12, x = mix(A[0], B[0], t), z = mix(A[1], B[1], t), y = ground(x, z) - 0.06 - 0.03 * Math.sin(i * 1.7), F = frame(Math.atan2(-d[2], d[0]) + 0.12 * (R() - 0.5), 0.12 * (R() - 0.5), 0.12 * (R() - 0.5)), k = 1 - 0.35 * Math.abs(t - 0.4); stone(G, [x, y, z], F[0], F[1], F[2], [0.15 * k, 0.17 * k, 0.17 * k], i * 3.1, col, null, 6, 0.3); spar(G, [[x, y + 0.06, z], add3([x, y + 0.06, z], add3(F[1], d, 0.55), 0.15 * k), add3([x, y + 0.06, z], add3(F[1], d, 0.9), 0.26 * k)], (r) => 0.034 * k * (1 - 0.6 * r), 7, col, 0.3); } yield;
    // a jackal's leavings by the road: a long bone or two, a few ribs, half sunk
    for (const [x, z, a, l, r] of [[2.15, -1.72, 0.5, 0.26, 0.016], [2.32, -1.60, 2.2, 0.20, 0.013], [-0.85, -1.62, 1.1, 0.24, 0.015], [5.1, -1.95 + 0.3, 0.2, 0.3, 0.017]]) { const y = ground(x, z) + 0.006, e = [Math.cos(a), 0.05, Math.sin(a)], P = []; for (let i = 0; i <= 8; i++) P.push(add3([x, y, z], e, l * i / 8)); spar(G, P, (t) => r * (0.72 + 0.75 * Math.pow(Math.abs(t * 2 - 1), 5)), 8, (p) => [0.8, 0.35, 0], 0.3); } yield;
    K.add(wind(G).mesh(T, lit(K, { key: 'Bone', mat: { vertexColors: true }, frag: 'float a = texture2D(uN, vec2(vU.x*0.5, vU.y*0.16)).g, b = texture2D(uN, vW.xy*2.3 + vW.z*1.7).g, md = texture2D(uN, vW.xy*0.5 + vW.z*0.4).a, cr = smoothstep(0.66, 0.80, texture2D(uN, vec2(vU.x*1.5, vU.y*0.10 + 0.2)).g); c = mix(vec3(0.52, 0.475, 0.395), vec3(0.36, 0.315, 0.25), md)*(0.55 + 0.45*a + 0.35*b)*(1.0 - 0.55*cr); n = normalize(n + 0.35*vec3(a - 0.5, b - 0.5, a - b)); ' + DUST }), 'dune:bones'), { cast: true, receive: true }); yield;
  }

  // ------------------------------------------------------------------ dry grass at the foot of things, small stones
  function* scrub(K) {
    const T = K.T, R = rnd(73), G = Geo(), S = Geo(), SPOT = [[-1.45, -1.75, 9], [-2.0, -2.2, 7], [0.1, -2.55, 6], [2.55, -2.75, 9], [2.95, -2.45, 6], [3.5, -3.3, 8], [-1.95, -3.0, 9], [-0.75, -2.7, 7], [5.2, -3.1, 9], [5.0, -4.6, 7], [6.5, -5.2, 8], [4.5, -6.0, 8], [3.4, -4.7, 8], [-3.1, -1.3, 8], [-3.6, 0.7, 8], [1.6, -3.0, 6], [5.6, -1.75, 5]];
    for (const [x, z, n] of SPOT) { for (let i = 0; i < n * 3; i++) { const a = R() * 6.28, r = 0.13 * Math.sqrt(R()), bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r, y = ground(bx, bz) - 0.01, l = 0.10 + 0.17 * R() * (0.5 + 0.5 * R()), o = 0.35 + 0.8 * R(), dx = Math.cos(a) * o + 0.35, dz = Math.sin(a) * o + 0.13, w = 0.0028 + 0.002 * R(), k = 0.7 + 0.5 * R(), px = -Math.sin(a), pz = Math.cos(a); let was = -1; for (let j = 0; j <= 5; j++) { const t = j / 5, h = l * (t - 0.35 * t * t * o), q = [bx + dx * l * t * t * 0.8, y + h, bz + dz * l * t * t * 0.8], ww = w * (1 - t * 0.85), nn = nor([Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]), e = G.pt([q[0] + px * ww, q[1], q[2] + pz * ww], nn, [0, t], [k, 0, t * t * 0.35]); G.pt([q[0] - px * ww, q[1], q[2] - pz * ww], nn, [1, t], [k, 0, t * t * 0.35]); if (was >= 0) G.I.push(was, was + 1, e + 1, was, e + 1, e); was = e; } } } yield;
    const gm = lit(K, { key: 'Grass', mat: { vertexColors: true, side: T.DoubleSide }, vert: 'float bl = vColor.b; { float f = blow(position); transformed += vec3(WIND.x, -0.25, WIND.y)*bl*(0.16*f + 0.05*sin(uT*5.3 + position.x*9.0 + position.z*5.0)*f); }', frag: 'c = mix(vec3(0.13, 0.105, 0.065), vec3(0.36, 0.29, 0.165), vU.y)*vColor.r; thru = 0.35; ao = 0.45 + 0.55*vU.y;' }); K.add(G.mesh(T, gm, 'dune:grass'), { cast: true, receive: true }); yield;
    for (let i = 0; i < K.n(150); i++) { const w = WAY[(R() * 3) | 0], on = R() < 0.4, x = on ? w[0] + (R() - 0.5) * 1.3 : -4 + 12 * R(), z = on ? w[1] + (R() - 0.4) * 0.7 : -1.3 - 3.2 * R() * R(); if (lane(x, z) < 0.04 || ground(x, z) > 0.4) continue; const r = 0.008 + 0.030 * Math.pow(R(), 3), F = frame(R() * 6, R() - 0.5, R() - 0.5), t = R(); stone(S, [x, ground(x, z) + r * 0.15, z], F[0], F[1], F[2], [r, r * 0.6, r * 0.8], i * 1.1, () => [t, 0.25, 0], null, 3, 0.4); if (i % 50 === 49) yield; }
    K.add(wind(S).mesh(T, lit(K, { key: 'Stone2', mat: { vertexColors: true }, frag: STONE + DUST }), 'dune:pebbles'), { cast: true, receive: true }); yield;
  }

  // ------------------------------------------------------------------ the wind made visible
  // sand smoking off the crests: thrown up at the brink, carried down the wind, thinning
  function smoke(K) {
    const T = K.T, R = rnd(17), P = [], A = [], B = [], n = K.n(760), sum = [0.30, 0.20, 0.16, 0.12, 0.12, 0.10]; for (let i = 0; i < n; i++) { let q = R(), k = 0; while (k < 5 && q > sum[k]) q -= sum[k++]; const D = DUNES[k], p = (R() * 2 - 1) * D.half * 0.86, h = D.high(p); if (h < 0.35 * D.h) continue; const e = D.crest(p); P.push(D.at[0] + D.p[0] * p + D.d[0] * e, h, D.at[1] + D.p[1] * p + D.d[1] * e); A.push(R(), R(), R(), R()); B.push(D.h); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new T.Float32BufferAttribute(A, 4)); g.setAttribute('aH', new T.Float32BufferAttribute(B, 1)); const px = { value: 600 };
    const m = new T.ShaderMaterial({ uniforms: U(K, { uPx: px }), transparent: true, depthWrite: false, fog: false,
      vertexShader: BASE + `attribute vec4 aR; attribute float aH; uniform float uPx; varying float vA; varying vec2 vQ; varying vec3 vP; void main() { float life = 1.3 + 1.3*aR.y, k = uT/life + aR.x*7.0, u = fract(k), c = floor(k); float on = smoothstep(0.50 - 0.20*uGu, 0.72 - 0.15*uGu, texture2D(uN, vec2(position.x*0.045 + position.z*0.03 - uT*0.021, 0.37)).r + 0.25*(h1(c + aR.z*50.0) - 0.5));
          float t = u*life, s = sqrt(aH); vec3 p = position + vec3(WIND.x, 0.0, WIND.y)*t*(0.55 + 0.5*uGu)*s*(0.7 + 0.6*aR.z) + vec3(0.0, s*(0.030 + 0.16*aR.w*u*(1.35 - u)), 0.0); vA = on*smoothstep(0.0, 0.10, u)*(1.0 - u)*(1.0 - u)*(0.42 + 0.45*uGu); vP = p; vQ = aR.xz*7.0 + c*0.13; vec4 q = viewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*q; gl_PointSize = clamp(s*(0.14 + 0.62*u)*(0.7 + 0.6*aR.z)*uPx/max(0.4, -q.z), 1.0, 190.0); if (vA < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: BASE + 'varying float vA; varying vec2 vQ; varying vec3 vP; void main() { vec2 c = gl_PointCoord - 0.5; float r = length(c*vec2(1.0, 1.7))*2.0, n = texture2D(uN, gl_PointCoord*vec2(0.10, 0.26) + vQ).g*0.7 + texture2D(uN, gl_PointCoord*0.06 + vQ).r*0.3; float a = vA*(1.0 - smoothstep(0.10, 1.0, r))*smoothstep(0.34, 0.66, n + 0.10*(1.0 - r)); if (a < 0.003) discard; vec3 d = normalize(vP - cameraPosition); gl_FragColor = vec4(haze(air(d)*1.18 + vec3(0.06, 0.045, 0.02), vP), a);' + END + '}' });
    const me = new T.Points(g, m); me.frustumCulled = false; me.renderOrder = 2; me.name = 'dune:smoke'; me.onBeforeRender = (r, s, c) => { const h = r.getRenderTarget() ? r.getRenderTarget().height : r.domElement.height; px.value = h / (2 * Math.tan((c.fov || 30) * PI / 360)); }; K.add(me, { receive: false });
  }
  // streamers: thin sheets of blown sand close over the ground, one above the other, so that they part from it as one looks along
  function streamers(K) {
    const T = K.T, P = [], I = [], A = [], Y = [0.018, 0.045, 0.085], X = [], Z = []; for (let i = 0; i <= 44; i++) X.push(-8 + 20 * i / 44); for (let j = 0; j <= 26; j++) Z.push(-6.2 + 8.6 * j / 26); Y.forEach((y, k) => { const b = P.length / 3; Z.forEach((z, j) => X.forEach((x, i) => { P.push(x, ground(x, z) + y, z); A.push(k); if (i && j) { const a = b + j * X.length + i; I.push(a - X.length - 1, a - 1, a, a - X.length - 1, a, a - X.length); } })); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(A, 1)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: U(K), transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, vertexShader: 'attribute float aK; varying float vK; varying vec3 vP; void main() { vK = aK; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }',
      fragmentShader: BASE + `varying float vK; varying vec3 vP; void main() { vec2 p = vec2(dot(vP.xz, WIND), dot(vP.xz, vec2(-WIND.y, WIND.x))); float sp = 1.0 + 0.22*vK; p.y += 0.05*sin(p.x*1.1 - uT*1.6 + vK); float a = texture2D(uN, vec2(p.x*0.050 - uT*0.108*sp, p.y*0.40 + vK*0.013)).r, b = texture2D(uN, vec2(p.x*0.115 - uT*0.235*sp, p.y*1.25 + 0.3)).g, f = texture2D(uN, vec2(p.x*0.42 - uT*0.80*sp, p.y*3.9)).g;
        float s = a*0.62 + b*0.38, th = 0.50 + 0.030*vK - 0.10*uGu, k = smoothstep(th, th + 0.20, s)*(0.55 + 0.9*(f - 0.25)); float e = smoothstep(-8.0, -5.5, vP.x)*smoothstep(12.0, 9.0, vP.x)*smoothstep(-6.2, -4.6, vP.z)*smoothstep(2.4, 1.6, vP.z); vec3 v = vP - cameraPosition; float al = clamp(k, 0.0, 1.0)*e*(0.32 + 0.22*uGu)*mix(1.0, 0.72, vK*0.5); if (al < 0.004) discard; gl_FragColor = vec4(haze(vec3(0.56, 0.475, 0.355)*(0.85 + 0.3*f) + 0.20*(air(normalize(v)) - 0.38), vP), al);` + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 2; me.name = 'dune:streamers'; K.add(me, { receive: false });
  }
  // standing dust: behind the fighters, between the dunes; a gust thickens it
  function veils(K) {
    const T = K.T, L = [[-6.8, 9, 2.6, 0.22, 0.34], [-13, 16, 3.4, 0.30, 0.36], [-27, 34, 4.6, 0.32, 0.30], [-2.35, 6.5, 0.9, 0.0, 0.26]]; const P = [], A = [], I = []; for (const [z, w, h, o, g] of L) { const b = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(1 + (u * 2 - 1) * w, -0.12 + v * h, z); A.push(u, v, o, g); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aV', new T.Float32BufferAttribute(A, 4)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: U(K), transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, vertexShader: 'attribute vec4 aV; varying vec4 vV; varying vec3 vP; void main() { vV = aV; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.0); }',
      fragmentShader: BASE + 'varying vec4 vV; varying vec3 vP; void main() { float k = 1.0/sqrt(-vP.z*0.5), a = texture2D(uN, vec2(vP.x*0.042*k - uT*0.020*k, vP.y*0.11*k + vP.z)).r, b = texture2D(uN, vec2(vP.x*0.13*k - uT*0.055*k, vP.y*0.30*k + 0.3)).g, n = a*0.65 + b*0.35; float al = smoothstep(0.30, 0.72, n + 0.12*uGu - 0.22*vV.y)*(vV.z + vV.w*uGu)*smoothstep(0.0, 0.12, vV.x)*smoothstep(1.0, 0.88, vV.x)*smoothstep(0.0, 0.16, vV.y)*pow(max(0.0, 1.0 - vV.y), 1.3); if (al < 0.003) discard; vec3 d = normalize(vP - cameraPosition); gl_FragColor = vec4(air(d)*1.04, al);' + END + '}' });
    const me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 2; me.name = 'dune:dust'; K.add(me, { receive: false });
  }

  SC.REGIONS.afk_ashdune = {
    name: 'Ashdune Waste', look: { fog: 0xb0a48e, near: 14, far: 240 },
    build: function* (K) {
      yield* CO.pictures(K); K.anim(() => { GU.value = gust(CLOCK.value); }); const S = yield* shadeMap(), A = texOf(K.T, S.d, S.n, false, 1); A.generateMipmaps = false; A.minFilter = K.T.LinearFilter; K.upload(A); yield;
      sky(K); yield; yield* sand(K, sandMat(K, A)); yield* stones(K); yield* camp(K); yield* bones(K); yield* scrub(K);
    },
    hazard: function* (K) { veils(K); yield; smoke(K); yield; streamers(K); yield; }
  };

  window.AFKDune = { DUNES, ROAD, WAY, SUN, ground, gust, info: function () { return { t: CLOCK.value, gust: GU.value }; } };
})();
